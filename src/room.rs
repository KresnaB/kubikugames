//! Satu party = satu task tokio (actor). Semua state party hanya disentuh task ini, jadi tanpa lock.
use crate::db::{Db, PartyCfg};
use crate::games::{self, Evs, Game, P, CATALOG};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};

pub type Tx = UnboundedSender<String>;
pub type Registry = Arc<Mutex<HashMap<String, UnboundedSender<Cmd>>>>;

/// ringkasan party yang hidup untuk daftar di beranda (diisi tiap room saat broadcast, dihapus saat room tutup)
pub static BOARD: LazyLock<Mutex<HashMap<String, Value>>> = LazyLock::new(Default::default);

pub enum Cmd {
    Join { token: String, name: String, avatar: String, pin: String, conn: u64, tx: Tx },
    Leave { token: String, conn: u64 },
    Msg { token: String, v: Value },
}

const SEAT_HOLD: Duration = Duration::from_secs(60);
const HOST_HANDOVER: Duration = Duration::from_secs(20);
const EMPTY_CLOSE: Duration = Duration::from_secs(300);
const REQ_COOLDOWN: Duration = Duration::from_secs(3);

struct Player {
    id: u32,
    token: String,
    name: String,
    avatar: String,
    conn: Option<(u64, Tx)>,
    gone: Option<Instant>,
    score: i64,
    bot: bool,
}

const BOT_NAMES: &[&str] = &["Bot Ucup", "Bot Sari", "Bot Joko", "Bot Mira", "Bot Tono", "Bot Lala", "Bot Dimas", "Bot Rina", "Bot Agus", "Bot Wati", "Bot Bayu", "Bot Nina"];

struct Room {
    code: String,
    db: Arc<Db>,
    players: Vec<Player>,
    host: u32,
    next_id: u32,
    banned: HashSet<String>,
    game_id: String,
    settings: Value,
    game: Option<Box<dyn Game>>,
    recorded: bool,
    last_game: Option<i64>,
    chat: VecDeque<Value>,
    empty_since: Option<Instant>,
    low_since: Option<Instant>,
    // isi kursi kosong dengan bot sampai `bot_total` pemain (hanya game yang mendukung)
    bot_on: bool,
    bot_total: usize,
    bot_level: u8,
    bot_at: Option<Instant>,
    // ruang tunggu: pemain menekan "Siap" sebelum game dimulai dan di jeda antar-ronde
    ready: Vec<u32>, // urutan menekan Siap (yang duluan siap duluan dapat kursi)
    // pemain lebih banyak dari kursi game: sisanya menonton
    force: HashMap<u32, bool>, // pilihan host: true = pasti main, false = menonton
    in_game: Option<Vec<u32>>, // yang ikut game terakhir (None = belum pernah main); yang tidak ikut didahulukan berikutnya
    cfg: PartyCfg,
    pin_fail: (u32, Instant), // percobaan PIN salah dalam satu menit terakhir
    team_pick: HashMap<u32, usize>, // mode tim: pilihan tim tiap pemain (yang tidak memilih diacak saat mulai)
    // request game dari anggota ke host: satu per orang (game kosong = dibatalkan, waktunya tetap dipakai untuk jeda)
    requests: HashMap<u32, (String, Instant)>,
}

/// Ambil room yang hidup atau hidupkan ulang (link undangan tetap jalan setelah server restart).
pub fn get(reg: &Registry, db: &Arc<Db>, code: &str) -> UnboundedSender<Cmd> {
    let mut r = reg.lock().unwrap();
    if let Some(tx) = r.get(code).filter(|t| !t.is_closed()) { return tx.clone(); }
    let (tx, rx) = unbounded_channel();
    r.insert(code.to_string(), tx.clone());
    tokio::spawn(run(Room::new(code, db), rx, reg.clone()));
    tx
}

async fn run(mut room: Room, mut rx: UnboundedReceiver<Cmd>, reg: Registry) {
    let mut hk = tokio::time::interval(Duration::from_secs(1));
    loop {
        let dl = room.game.as_ref().and_then(|g| g.deadline());
        let bt = room.bot_at;
        tokio::select! {
            _ = async { match bt { Some(d) => tokio::time::sleep_until(d.into()).await, None => std::future::pending().await } } => room.bot_fire(),
            c = rx.recv() => match c { Some(c) => room.handle(c), None => break },
            _ = async { match dl { Some(d) => tokio::time::sleep_until(d.into()).await, None => std::future::pending().await } } => room.tick(),
            _ = hk.tick() => if room.housekeep() { break },
        }
    }
    // tutup di dalam lock registry supaya join baru pasti membuat room baru
    let mut r = reg.lock().unwrap();
    rx.close();
    if r.get(&room.code).is_some_and(|t| t.is_closed()) { r.remove(&room.code); }
    BOARD.lock().unwrap().remove(&room.code);
}

impl Room {
    fn new(code: &str, db: &Arc<Db>) -> Room {
        let cfg = db.party_cfg(code);
        Room {
        code: code.to_string(), db: db.clone(), players: vec![], host: 0, next_id: 1, banned: HashSet::new(),
        game_id: cfg.game.clone().unwrap_or("dor".into()), cfg, pin_fail: (0, Instant::now()), settings: json!({}), game: None, recorded: false, last_game: None,
        chat: VecDeque::new(), empty_since: Some(Instant::now()), low_since: None,
        bot_on: false, bot_total: 4, bot_level: 2, bot_at: None, ready: vec![], force: HashMap::new(), in_game: None, team_pick: HashMap::new(), requests: HashMap::new(),
        }
    }

    fn find(&self, token: &str) -> Option<usize> { self.players.iter().position(|p| p.token == token) }

    fn send(p: &Player, s: &str) {
        if let Some((_, tx)) = &p.conn { let _ = tx.send(s.to_string()); }
    }

    fn sys(&mut self, text: String) {
        let m = json!({"t": "chat", "by": 0, "name": "", "text": text});
        self.push_chat(m);
    }

    fn push_chat(&mut self, m: Value) {
        let s = m.to_string();
        for p in &self.players { Self::send(p, &s); }
        self.chat.push_back(m);
        if self.chat.len() > 50 { self.chat.pop_front(); }
    }

    fn state(&self, p: &Player) -> String {
        json!({
            "t": "state", "me": p.id, "code": self.code, "host": self.host,
            "players": self.players.iter().map(|q| json!({"id": q.id, "name": q.name, "avatar": q.avatar, "on": q.conn.is_some() || q.bot, "bot": q.bot, "score": q.score})).collect::<Vec<_>>(),
            "bots": {"on": self.bot_on, "total": self.bot_total, "level": self.bot_level},
            "ready": self.players.iter().filter(|q| q.bot || self.ready.contains(&q.id)).map(|q| q.id).collect::<Vec<_>>(),
            "in_game": self.in_game, "force": self.force.iter().map(|(k, v)| (k.to_string(), json!(v))).collect::<serde_json::Map<_, _>>(),
            "lineup": if self.game.is_none() || self.game.as_ref().is_some_and(|g| g.result().is_some()) { let (a, b) = self.lineup(); json!({"play": a, "watch": b}) } else { Value::Null },
            "game": self.game_id, "settings": self.settings,
            "team_pick": self.team_pick.iter().map(|(k, v)| (k.to_string(), json!(v))).collect::<serde_json::Map<_, _>>(),
            // PIN hanya untuk host (supaya bisa dibagikan); pemain lain cukup tahu party-nya terkunci
            // request yang masih berlaku: pemainnya masih ada dan bukan host (host tinggal memilih sendiri)
            "requests": self.requests.iter().filter(|(id, r)| !r.0.is_empty() && **id != self.host && self.players.iter().any(|q| q.id == **id))
                .map(|(k, r)| (k.to_string(), json!(r.0))).collect::<serde_json::Map<_, _>>(),
            "party": {"vis": self.cfg.vis, "cap": self.cfg.cap, "pin": if p.id == self.host { json!(self.cfg.pin) } else { Value::Null }},
            "view": self.game.as_ref().map(|g| g.view(p.id)),
            "last_game": self.last_game,
        })
        .to_string()
    }

    fn broadcast(&self) {
        for p in &self.players { if p.conn.is_some() { Self::send(p, &self.state(p)); } }
        self.publish();
    }

    /// perbarui ringkasan di daftar party beranda (privat / tanpa orang online = tidak tampil)
    fn publish(&self) {
        let online = self.players.iter().filter(|p| p.conn.is_some()).count();
        let mut b = BOARD.lock().unwrap();
        match self.players.iter().find(|p| p.id == self.host) {
            Some(h) if self.cfg.vis != "private" && online > 0 => {
                let max = CATALOG.iter().find(|c| c.0 == self.game_id).map_or(15, |c| c.2);
                // n = manusia yang sedang tersambung (yang tampil); seats = termasuk kursi yang masih ditahan (untuk cek penuh)
                b.insert(self.code.clone(), json!({
                    "code": self.code, "game": self.game_id, "host": h.name, "avatar": h.avatar,
                    "n": self.players.iter().filter(|p| !p.bot && p.conn.is_some()).count(),
                    "seats": self.players.iter().filter(|p| !p.bot).count(), "online": online, "cap": self.cfg.cap, "max": max,
                    "locked": self.cfg.vis == "locked",
                    "playing": self.game.as_ref().is_some_and(|g| g.result().is_none()),
                }));
            }
            _ => { b.remove(&self.code); }
        }
    }

    fn flush(&self, evs: Evs) {
        for e in evs {
            let s = e.msg.to_string();
            for p in self.players.iter().filter(|p| e.to.is_none_or(|t| t == p.id)) { Self::send(p, &s); }
        }
    }

    fn err(p: &Player, msg: &str) { Self::send(p, &json!({"t": "error", "msg": msg}).to_string()); }

    fn handle(&mut self, c: Cmd) {
        match c {
            Cmd::Join { token, name, avatar, pin, conn, tx } => {
                if self.banned.contains(&token) {
                    let _ = tx.send(json!({"t": "kicked"}).to_string());
                    return; // tx di-drop -> socket ditutup
                }
                let i = match self.find(&token) {
                    Some(i) => {
                        let p = &mut self.players[i];
                        // tab/perangkat lain dengan token sama mengambil alih; tab lama berhenti reconnect
                        if let Some((_, old)) = p.conn.take() { let _ = old.send(json!({"t": "replaced"}).to_string()); }
                        p.conn = Some((conn, tx));
                        p.gone = None;
                        let id = p.id;
                        if let Some(g) = self.game.as_mut() { g.online(id, true); }
                        p.name = name;
                        p.avatar = avatar;
                        i
                    }
                    None => {
                        let fatal = |msg: &str, pin: bool| { let _ = tx.send(json!({"t": "error", "msg": msg, "fatal": true, "pin": pin}).to_string()); };
                        if self.players.iter().filter(|p| !p.bot).count() >= self.cfg.cap {
                            return fatal("Party penuh", false);
                        }
                        // pemain baru di party terkunci wajib PIN (yang sudah di dalam bebas sambung ulang)
                        if self.cfg.vis == "locked" && self.cfg.pin.as_deref() != Some(pin.as_str()) {
                            let now = Instant::now();
                            if now - self.pin_fail.1 > Duration::from_secs(60) { self.pin_fail = (0, now); }
                            if self.pin_fail.0 >= 5 { return fatal("Terlalu banyak PIN salah. Coba lagi sebentar lagi.", true); }
                            if !pin.is_empty() { self.pin_fail.0 += 1; }
                            return fatal(if pin.is_empty() { "Party ini terkunci. Masukkan PIN dari host." } else { "PIN salah" }, true);
                        }
                        let id = self.next_id;
                        self.next_id += 1;
                        if self.host == 0 { self.host = id; }
                        self.players.push(Player { id, token, name: name.clone(), avatar, conn: Some((conn, tx)), gone: None, score: 0, bot: false });
                        self.sys(format!("{name} bergabung"));
                        self.players.len() - 1
                    }
                };
                self.empty_since = None;
                let p = &self.players[i];
                Self::send(p, &json!({"t": "chat_log", "items": self.chat}).to_string());
                self.broadcast();
                if let Some(g) = &self.game {
                    for m in g.sync(p.id) { Self::send(p, &m.to_string()); }
                }
            }
            Cmd::Leave { token, conn } => {
                if let Some(i) = self.find(&token) {
                    if self.players[i].conn.as_ref().is_some_and(|c| c.0 == conn) {
                        self.players[i].conn = None;
                        self.players[i].gone = Some(Instant::now());
                        let id = self.players[i].id;
                        if let Some(g) = self.game.as_mut() { g.online(id, false); }
                        self.broadcast();
                    }
                }
            }
            Cmd::Msg { token, v } => {
                let Some(i) = self.find(&token) else { return };
                self.msg(i, &v);
            }
        }
    }

    fn msg(&mut self, i: usize, v: &Value) {
        let me = self.players[i].id;
        let host = me == self.host;
        let lobby = self.game.is_none();
        let over = self.game.as_ref().is_some_and(|g| g.result().is_some());
        match v["t"].as_str().unwrap_or("") {
            // heartbeat klien: balasan membuktikan koneksi masih hidup (kalau tidak dibalas, klien menyambung ulang)
            "ping" => Self::send(&self.players[i], r#"{"t":"pong"}"#),
            "chat" if self.game.as_ref().is_some_and(|g| !g.can_chat(me)) => Self::err(&self.players[i], "Pemain yang tereliminasi tidak boleh ikut mengobrol sampai game selesai"),
            "chat" => {
                if let Some(text) = games::text(v, "text", 200) {
                    let m = json!({"t": "chat", "by": me, "name": self.players[i].name, "text": text});
                    self.push_chat(m);
                }
            }
            "pick" if host && lobby => {
                if let Some(g) = v["game"].as_str().filter(|g| CATALOG.iter().any(|c| c.0 == *g)) {
                    self.game_id = g.into();
                    self.settings = json!({});
                    self.ready.clear();
                    // request untuk game ini terpenuhi
                    let host_id = self.host;
                    let n = self.requests.len();
                    self.requests.retain(|id, r| r.0 != g || *id == host_id);
                    if self.requests.len() < n { self.push_chat(json!({"t": "chat", "by": 0, "name": "", "acc": g, "text": format!("Host menerima request main {g}")})); }
                    self.broadcast();
                }
            }
            // anggota me-request game ke host: satu request per orang, yang baru menggantikan yang lama;
            // game null = batal. Request yang sama (ketuk dobel), id tak dikenal, dan game yang sedang dipilih diabaikan.
            // Nama game diisi klien dari katalog (server hanya tahu id).
            "request" if !host && (lobby || over) => {
                if v["game"].is_null() {
                    if let Some(o) = self.requests.get_mut(&me) { o.0.clear(); }
                } else {
                    let Some(g) = v["game"].as_str().filter(|g| *g != self.game_id && CATALOG.iter().any(|c| c.0 == *g)) else { return };
                    let old = self.requests.get(&me);
                    if old.is_some_and(|o| o.0 == g) { return; }
                    if old.is_some_and(|o| o.1.elapsed() < REQ_COOLDOWN) { return Self::err(&self.players[i], "Tunggu sebentar sebelum request game lagi"); }
                    self.requests.insert(me, (g.into(), Instant::now()));
                    let name = self.players[i].name.clone();
                    self.push_chat(json!({"t": "chat", "by": 0, "name": name, "req": g, "text": format!("{name} request main {g}")}));
                }
                self.broadcast();
            }
            "settings" if host && lobby => {
                if v["s"].is_object() && v["s"].to_string().len() < 1000 {
                    self.settings = v["s"].clone();
                    self.broadcast();
                }
            }
            // pengaturan party (tipe, PIN, maks orang) boleh diubah host kapan saja; yang sudah di dalam tidak dikeluarkan
            "party" if host => {
                match PartyCfg::parse(v) {
                    Ok(mut c) => {
                        c.game = self.cfg.game.clone();
                        self.db.set_party_cfg(&self.code, &c);
                        self.cfg = c;
                        let kind = match self.cfg.vis.as_str() { "public" => "publik", "locked" => "publik dengan PIN", _ => "privat" };
                        self.sys(format!("Host mengubah party jadi {kind} (maks {} orang)", self.cfg.cap));
                        self.broadcast();
                    }
                    Err(e) => Self::err(&self.players[i], e),
                }
            }
            // host mengatur siapa yang main / menonton: play = true | false, null = kembali otomatis
            "seat" if host && (lobby || over) => {
                let id = v["id"].as_u64().unwrap_or(0) as u32;
                if self.players.iter().any(|p| p.id == id && !p.bot) {
                    match v["play"].as_bool() { Some(b) => { self.force.insert(id, b); } None => { self.force.remove(&id); } }
                    self.broadcast();
                }
            }
            // pilih tim: pemain untuk dirinya sendiri, host untuk siapa saja (id). team null = kembali acak
            "team" if lobby || over => {
                let id = if host { v["id"].as_u64().map_or(me, |x| x as u32) } else { me };
                if self.players.iter().any(|p| p.id == id && !p.bot) {
                    match v["team"].as_u64().filter(|&t| t < 6) { Some(t) => { self.team_pick.insert(id, t as usize); } None => { self.team_pick.remove(&id); } }
                    self.broadcast();
                }
            }
            "team_reset" if host && (lobby || over) => {
                self.team_pick.clear();
                self.broadcast();
            }
            "bots" if host && lobby => {
                self.bot_on = v["on"].as_bool().unwrap_or(self.bot_on);
                self.bot_total = v["total"].as_u64().map_or(self.bot_total, |x| x.clamp(2, 15) as usize);
                self.bot_level = v["level"].as_u64().map_or(self.bot_level, |x| x.clamp(1, 3) as u8);
                self.broadcast();
            }
            // siap di lobby, atau siap main lagi setelah game selesai
            "ready" if lobby || over => {
                self.ready.retain(|&x| x != me);
                if v["on"].as_bool().unwrap_or(true) { self.ready.push(me); }
                self.broadcast();
            }
            // "again": main lagi game yang sama (pengaturan sama) setelah game selesai
            "start" if host && lobby => self.start(me),
            "again" if host && over => self.start(me),
            "lobby" if host => {
                self.end_game();
                self.broadcast();
            }
            "kick" if host => {
                let target = v["id"].as_u64().unwrap_or(0) as u32;
                if let Some(t) = self.players.iter().position(|p| p.id == target && p.id != me && !p.bot) {
                    let p = self.players.remove(t);
                    Self::send(&p, &json!({"t": "kicked"}).to_string());
                    self.banned.insert(p.token);
                    self.sys(format!("{} dikeluarkan oleh host", p.name));
                    self.broadcast();
                }
            }
            "host" if host => {
                let target = v["id"].as_u64().unwrap_or(0) as u32;
                if self.players.iter().any(|p| p.id == target && p.conn.is_some()) {
                    self.host = target;
                    self.broadcast();
                }
            }
            "act" => {
                let mut evs = vec![];
                let changed = self.game.as_mut().is_some_and(|g| g.action(me, host, v, &mut evs));
                self.flush(evs);
                if changed { self.after_change(); }
            }
            _ => {}
        }
    }

    fn after_change(&mut self) {
        if !self.recorded {
            if let Some(r) = self.game.as_ref().and_then(|g| g.result()) {
                self.recorded = true;
                // riwayat disimpan dengan nama (id pemain tidak bertahan setelah server restart)
                // skor mentah tiap game diubah jadi poin kompetisi party yang seragam (juara 1 = 1000)
                let raw: Vec<(u32, i64)> = r["scores"].as_array().into_iter().flatten()
                    .map(|s| (s[0].as_u64().unwrap_or(0) as u32, s[1].as_i64().unwrap_or(0))).collect();
                let mut named = vec![];
                for (id, pts) in games::party_points(&raw) {
                    match self.players.iter_mut().find(|p| p.id == id) {
                        Some(p) => { p.score += pts; named.push(json!([p.name, pts])); }
                        None => named.push(json!(["???", pts])),
                    }
                }
                let mut saved = r.clone();
                saved["scores"] = json!(named);
                self.last_game = Some(self.db.save_game(&self.code, &self.game_id, &saved));
            }
        }
        self.broadcast();
        self.schedule_bots();
    }

    /// siapa yang main dan siapa yang menonton kalau orang online lebih banyak dari kursi game.
    /// Urutan: host dan yang dipaksa main oleh host, lalu yang siap. Di antara yang siap, yang tidak ikut
    /// game sebelumnya didahulukan, lalu urutan menekan Siap. Yang tidak siap paling akhir.
    fn lineup(&self) -> (Vec<u32>, Vec<u32>) {
        let max = CATALOG.iter().find(|c| c.0 == self.game_id).map_or(15, |c| c.2);
        let pos = |id: u32| if id == self.host { Some(0) } else { self.ready.iter().position(|&x| x == id).map(|i| i + 1) };
        let mut humans: Vec<u32> = self.players.iter().filter(|p| p.conn.is_some() && !p.bot).map(|p| p.id).collect();
        let (mut play, mut watch): (Vec<u32>, Vec<u32>) = humans.drain(..).partition(|id| self.force.get(id) != Some(&false));
        play.sort_by_key(|&id| (
            id != self.host && self.force.get(&id) != Some(&true), // host selalu ikut, kecuali memilih menonton
            pos(id).is_none(),
            self.in_game.as_ref().is_some_and(|g| g.contains(&id)),
            pos(id).unwrap_or(usize::MAX),
        ));
        if play.len() > max { watch.extend(play.drain(max..)); }
        (play, watch)
    }

    /// mulai game (dari lobby, atau main lagi setelah game selesai): yang terpilih main (selain host) harus siap
    fn start(&mut self, me: u32) {
        let (play, _) = self.lineup();
        let waiting: Vec<&str> = self.players.iter()
            .filter(|p| play.contains(&p.id) && p.id != me && !self.ready.contains(&p.id))
            .map(|p| p.name.as_str()).collect();
        if !waiting.is_empty() {
            let msg = format!("Menunggu pemain siap: {}", waiting.join(", "));
            if let Some(p) = self.players.iter().find(|p| p.id == me) { Self::err(p, &msg); }
            return;
        }
        self.add_bots(play.len()); // bot game sebelumnya diganti bot baru
        let ps: Vec<P> = self.players.iter().filter(|p| play.contains(&p.id) || p.bot).map(|p| P { id: p.id, name: p.name.clone() }).collect();
        let ids: Vec<u32> = ps.iter().map(|p| p.id).collect();
        let mut s = self.settings.clone();
        s["picks"] = json!(self.team_pick.iter().map(|(k, v)| (k.to_string(), json!(v))).collect::<serde_json::Map<_, _>>());
        s["bot_ids"] = json!(self.players.iter().filter(|p| p.bot).map(|p| p.id).collect::<Vec<_>>());
        s["bot_level"] = json!(self.bot_level);
        s["who"] = json!(self.players.iter().filter(|p| !p.bot && p.conn.is_some()).map(|p| crate::seen::who(&p.token)).collect::<Vec<_>>());
        // pengenal tetap tiap pemain, untuk game yang menyimpan kemajuan
        s["who_id"] = json!(self.players.iter().filter(|p| !p.bot).map(|p| (p.id.to_string(), json!(crate::seen::who(&p.token)))).collect::<serde_json::Map<_, _>>());
        match games::create(&self.game_id, ps, &s, &self.db) {
            Ok(g) => {
                self.game = Some(g);
                self.in_game = Some(ids);
                self.ready.clear();
                self.requests.clear();
                self.recorded = false;
                self.low_since = None;
                self.broadcast();
                let s = json!({"t": "ev", "k": "start"}).to_string();
                for p in &self.players { Self::send(p, &s); }
                self.schedule_bots();
            }
            Err(e) => {
                self.players.retain(|p| !p.bot);
                if let Some(p) = self.players.iter().find(|p| p.id == me) { Self::err(p, &e); }
                self.broadcast();
            }
        }
    }

    /// kembali ke lobby: bot ikut pergi
    fn end_game(&mut self) {
        self.ready.clear();
        self.game = None;
        self.bot_at = None;
        self.players.retain(|p| !p.bot);
    }

    fn add_bots(&mut self, humans: usize) {
        self.players.retain(|p| !p.bot);
        let Some(&(_, min, max, ok)) = CATALOG.iter().find(|c| c.0 == self.game_id) else { return };
        if !ok || !self.bot_on { return; }
        let want = self.bot_total.clamp(min, max).saturating_sub(humans);
        let mut names: Vec<&str> = BOT_NAMES.iter().copied().filter(|n| !self.players.iter().any(|p| p.name == *n)).collect();
        fastrand::shuffle(&mut names);
        for name in names.into_iter().take(want) {
            let id = self.next_id;
            self.next_id += 1;
            // token < 16 karakter: tidak mungkin diambil alih lewat websocket
            self.players.push(Player { id, token: format!("bot-{id}"), name: name.into(), avatar: "🤖".into(), conn: None, gone: None, score: 0, bot: true });
        }
    }

    /// satu timer untuk semua bot; jeda acak (bot mudah lebih lambat), selalu sebelum deadline giliran
    fn schedule_bots(&mut self) {
        let together = self.game.as_ref().is_some_and(|g| g.bots_together());
        if together && self.bot_at.is_some_and(|b| b > Instant::now()) { return; }
        self.bot_at = None;
        let Some(g) = &self.game else { return };
        if !self.players.iter().any(|p| p.bot) { return; }
        let (lo, hi) = match self.bot_level { 1 => (1500, 3500), 3 => (700, 1800), _ => (1000, 2500) };
        let mut ms = fastrand::u64(lo..hi);
        if let Some(d) = g.deadline() { ms = ms.min(games::left(Some(d)).saturating_sub(400)); }
        self.bot_at = Some(Instant::now() + Duration::from_millis(ms));
    }

    /// bot pertama (urutan acak) yang punya aksi sah menjalankannya. Aksi ditolak -> tidak dijadwalkan ulang
    /// sampai state berubah, jadi tidak ada loop.
    fn bot_fire(&mut self) {
        self.bot_at = None;
        let mut ids: Vec<u32> = self.players.iter().filter(|p| p.bot).map(|p| p.id).collect();
        fastrand::shuffle(&mut ids);
        let mut any = false;
        for id in ids {
            let Some(g) = self.game.as_mut() else { return };
            let Some(a) = g.bot(id, self.bot_level) else { continue };
            let mut evs = vec![];
            let changed = g.action(id, false, &a, &mut evs);
            let together = g.bots_together();
            self.flush(evs);
            if changed && !together { return self.after_change(); }
            any |= changed;
        }
        if any { self.after_change(); }
    }

    fn tick(&mut self) {
        let mut evs = vec![];
        let bcast = self.game.as_mut().is_some_and(|g| g.on_tick(&mut evs));
        self.flush(evs);
        if bcast { self.after_change(); }
    }

    /// tiap detik: lepas kursi kosong, pindah host, tutup room kosong. true = room selesai.
    fn housekeep(&mut self) -> bool {
        let now = Instant::now();
        let mut changed = false;
        if self.game.is_none() {
            let before = self.players.len();
            self.players.retain(|p| p.gone.is_none_or(|g| now - g < SEAT_HOLD));
            changed |= before != self.players.len();
        }
        let host_ok = self.players.iter().any(|p| p.id == self.host && p.gone.is_none_or(|g| now - g < HOST_HANDOVER));
        if !host_ok {
            if let Some(p) = self.players.iter().find(|p| p.conn.is_some()) {
                self.host = p.id;
                let name = p.name.clone();
                self.sys(format!("{name} sekarang host"));
                changed = true;
            }
        }
        let online = self.players.iter().filter(|p| p.conn.is_some()).count();
        let bots = self.players.iter().filter(|p| p.bot).count();
        // game berjalan tapi tidak ada manusia / pemain kurang dari 2 (kecuali game yang bisa dimainkan sendiri) selama 30 dtk -> kembali ke lobby
        if self.game.is_some() && !self.recorded && (online == 0 || online + bots < CATALOG.iter().find(|c| c.0 == self.game_id).map_or(2, |c| c.1.min(2))) {
            let since = *self.low_since.get_or_insert(now);
            if now - since > Duration::from_secs(30) {
                self.end_game();
                self.sys("Game dihentikan karena pemain kurang".into());
                changed = true;
            }
        } else {
            self.low_since = None;
        }
        if changed { self.broadcast(); }
        if online == 0 {
            let since = *self.empty_since.get_or_insert(now);
            return now - since > EMPTY_CLOSE;
        }
        self.empty_since = None;
        false
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn join(r: &mut Room, name: &str) -> UnboundedReceiver<String> {
        let (tx, rx) = unbounded_channel();
        r.handle(Cmd::Join { token: name.into(), name: name.into(), avatar: "🙂".into(), pin: String::new(), conn: 1, tx });
        rx
    }
    fn say(r: &mut Room, who: &str, v: Value) { r.handle(Cmd::Msg { token: who.into(), v }); }
    /// semua pesan yang belum dibaca; state terakhir + baris chat request/terima
    fn drain(rx: &mut UnboundedReceiver<String>) -> Vec<Value> {
        std::iter::from_fn(|| rx.try_recv().ok()).map(|s| serde_json::from_str(&s).unwrap()).collect()
    }
    fn reqs(msgs: &[Value]) -> Value { msgs.iter().rev().find(|m| m["t"] == "state").unwrap()["requests"].clone() }

    #[test]
    fn request_game() {
        let mut r = Room::new("TEST01", &Arc::new(Db::open(":memory:")));
        let (mut host, mut budi, _sari) = (join(&mut r, "host"), join(&mut r, "budi"), join(&mut r, "sari"));
        drain(&mut host);
        // anggota request -> tercatat, ada baris chat berisi nama + id game
        say(&mut r, "budi", json!({"t": "request", "game": "blackjack"}));
        let m = drain(&mut host);
        assert_eq!(reqs(&m), json!({"2": "blackjack"}));
        assert!(m.iter().any(|x| x["t"] == "chat" && x["by"] == 0 && x["name"] == "budi" && x["req"] == "blackjack"));
        // host tidak bisa request; id ngawur & game yang sedang dipilih diabaikan
        say(&mut r, "host", json!({"t": "request", "game": "poker"}));
        say(&mut r, "sari", json!({"t": "request", "game": "<b>bukan game</b>"}));
        say(&mut r, "sari", json!({"t": "request", "game": "dor"}));
        // request yang sama diulang (ketuk dobel) tidak membatalkan dan tidak menambah baris chat
        say(&mut r, "budi", json!({"t": "request", "game": "blackjack"}));
        assert!(drain(&mut host).is_empty());
        assert_eq!(r.requests[&2].0, "blackjack");
        // ganti request terlalu cepat ditolak (anti-spam), setelah jeda boleh
        drain(&mut budi);
        say(&mut r, "budi", json!({"t": "request", "game": "poker"}));
        assert!(drain(&mut budi).iter().any(|x| x["t"] == "error"));
        r.requests.get_mut(&2).unwrap().1 -= REQ_COOLDOWN;
        say(&mut r, "budi", json!({"t": "request", "game": "poker"}));
        say(&mut r, "sari", json!({"t": "request", "game": "poker"}));
        assert_eq!(reqs(&drain(&mut host)), json!({"2": "poker", "3": "poker"}));
        // game null = batal, tanpa baris chat; batal lalu request lagi tetap kena jeda
        say(&mut r, "sari", json!({"t": "request", "game": null}));
        say(&mut r, "sari", json!({"t": "request", "game": "ludo"}));
        let m = drain(&mut host);
        assert_eq!(reqs(&m), json!({"2": "poker"}));
        assert!(!m.iter().any(|x| x["t"] == "chat"));
        // yang jadi host tidak lagi terhitung me-request; pemain yang dikeluarkan juga hilang
        r.requests.get_mut(&3).unwrap().1 -= REQ_COOLDOWN;
        say(&mut r, "sari", json!({"t": "request", "game": "ludo"}));
        say(&mut r, "host", json!({"t": "kick", "id": 3}));
        assert_eq!(reqs(&drain(&mut host)), json!({"2": "poker"}));
        // host memilih game yang di-request -> request terpenuhi + baris chat
        say(&mut r, "host", json!({"t": "pick", "game": "poker"}));
        let m = drain(&mut host);
        assert_eq!(reqs(&m), json!({}));
        assert!(m.iter().any(|x| x["t"] == "chat" && x["acc"] == "poker"));
        // request tersisa dibersihkan saat game dimulai
        say(&mut r, "budi", json!({"t": "request", "game": "ludo"}));
        say(&mut r, "budi", json!({"t": "ready"}));
        say(&mut r, "host", json!({"t": "start"}));
        let m = drain(&mut host);
        assert!(m.iter().rev().find(|x| x["t"] == "state").unwrap()["view"].is_object());
        assert_eq!(reqs(&m), json!({}));
    }

    /// game yang bisa dimainkan sendiri tidak dihentikan karena "pemain kurang"; game minimal 2 orang tetap dihentikan
    #[test]
    fn main_sendirian_tidak_dihentikan() {
        for (game, tetap) in [("gundu", true), ("sudoku", true), ("ludo", false)] {
            let mut r = Room::new("TEST02", &Arc::new(Db::open(":memory:")));
            let _rx = join(&mut r, "host");
            r.game_id = game.into();
            let ps = (1..=2).map(|id| P { id, name: "p".into() }).take(if tetap { 1 } else { 2 }).collect();
            r.game = Some(games::create(game, ps, &json!({}), &r.db).unwrap());
            r.housekeep();
            if let Some(t) = r.low_since.as_mut() { *t -= Duration::from_secs(31); }
            r.housekeep();
            assert_eq!(r.game.is_some(), tetap, "{game}");
        }
    }
}
