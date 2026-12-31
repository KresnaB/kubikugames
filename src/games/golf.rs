//! "Golf Bersama": mini golf 3D. Semua pemain memukul kapan saja.
//! Server menghitung seluruh lintasan pukulan sekaligus (golf_fisika.rs, fisika 3D langkah tetap), mengirim lintasannya
//! (event "shot"), lalu klien memutar animasinya. Hasil pukulan (posisi, masuk, kecebur, item) baru berlaku
//! saat bola tiba (`Pend`), jadi state yang dikirim tidak membocorkan hasil sebelum animasinya selesai.
//! Bola lawan yang sedang diam bisa tersenggol: lintasannya ikut dihitung. Dua bola yang sama-sama bergulir saling tembus.
//! Rintangan bergerak memakai jam lubang (detik sejak lubang dimulai) yang sama di server dan klien.
use super::golf_fisika::{arah, Lap, Letak, Lintas, End, Mods, MAX as MAX_STROKES, VMAX};
use super::gundu_fisika::V3;
use super::*;
use rust_embed::RustEmbed;
use std::collections::VecDeque;
use std::f32::consts::{PI, TAU};
use std::sync::{Arc, LazyLock, Mutex};

#[derive(RustEmbed)]
#[folder = "src/games/golf_peta/"]
struct Berkas;

pub struct Peta { id: String, theme: String, name: String, par: u32, v: Value }
/// semua lubang, urut lapangan lalu nomor (id = "<lapangan>-<nomor dua angka>"), dari yang termudah
static PETA: LazyLock<Vec<Peta>> = LazyLock::new(|| {
    let mut l: Vec<Peta> = Berkas::iter().map(|f| {
        let v: Value = serde_json::from_slice(&Berkas::get(&f).unwrap().data).unwrap_or_else(|e| panic!("{f}: {e}"));
        let s = |k: &str| v[k].as_str().unwrap_or_else(|| panic!("{f}: {k} kosong")).to_string();
        Peta { id: s("id"), theme: s("id").split('-').next().unwrap().into(), name: s("name"), par: v["par"].as_u64().unwrap_or(4) as u32, v }
    }).collect();
    l.sort_by(|a, b| a.id.cmp(&b.id));
    l
});
/// kode lapangan yang bisa dipilih host
fn lapangan() -> Vec<&'static str> { let mut l: Vec<&str> = PETA.iter().map(|p| p.theme.as_str()).collect(); l.dedup(); l }

const INTRO: f32 = 4.5; // kamera terbang menyusuri lubang, belum boleh memukul
const KOTAK_LAGI: f32 = 9.0; // kotak item muncul lagi setelah sekian detik

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Item { Super, Magnet, Hantu, Lompat, Pandu, Hapus, Jaring, Perisai, Lem, Es, Gempa, Balik, Licin, Belok, Kabut, Tukar }
const ITEMS: [Item; 16] = [Item::Super, Item::Magnet, Item::Hantu, Item::Lompat, Item::Pandu, Item::Hapus, Item::Jaring, Item::Perisai, Item::Lem, Item::Es, Item::Gempa, Item::Balik, Item::Licin, Item::Belok, Item::Kabut, Item::Tukar];
const SLOT: usize = 2;
const KABUT: f32 = 8.0;
impl Item {
    fn key(self) -> &'static str {
        self.info().0
    }
    fn name(self) -> &'static str {
        self.info().1
    }
    fn info(self) -> (&'static str, &'static str) {
        match self {
            Item::Super => ("super", "Pukulan Super"), Item::Magnet => ("magnet", "Magnet"), Item::Hantu => ("hantu", "Bola Hantu"), Item::Lompat => ("lompat", "Bola Pegas"),
            Item::Pandu => ("pandu", "Teropong"), Item::Hapus => ("hapus", "Penghapus"), Item::Jaring => ("jaring", "Jaring Pengaman"), Item::Perisai => ("perisai", "Perisai"),
            Item::Lem => ("lem", "Lem"), Item::Es => ("es", "Bekukan"), Item::Gempa => ("gempa", "Gempa"), Item::Balik => ("balik", "Kebalik"),
            Item::Licin => ("licin", "Minyak Licin"), Item::Belok => ("belok", "Bola Oleng"), Item::Kabut => ("kabut", "Kabut"), Item::Tukar => ("tukar", "Tukar Tempat"),
        }
    }
    /// item usil: kena ke semua lawan, bukan ke diri sendiri
    fn prank(self) -> bool { matches!(self, Item::Lem | Item::Es | Item::Gempa | Item::Balik | Item::Licin | Item::Belok | Item::Kabut) }
}

/// hasil pukulan yang berlaku saat bola tiba
struct Pend { at: f32, start: Letak, end: Letak, kind: End, kick: bool, boxes: Vec<(usize, f32)> } // boxes: (indeks, jam lubang saat dilewati)

/// yang mengubah pukulan berikutnya; habis begitu bola dipukul
#[derive(Clone, Copy, PartialEq, Default, Debug)]
struct Efek { sup: bool, magnet: bool, ghost: bool, lompat: bool, pandu: bool, glue: bool, flip: bool, licin: bool, belok: i8 }
impl Efek {
    fn mods(self) -> Mods { Mods { magnet: self.magnet, hantu: self.ghost, licin: self.licin, belok: self.belok as f32 * 5.0 } }
    fn vel(self, ang: f32, pow: f32) -> V3 {
        let mut sp = pow.clamp(0.02, 1.0) * VMAX;
        if self.sup { sp *= 1.45; }
        if self.glue { sp *= 0.5; }
        let mut v = arah(if self.flip { ang + PI } else { ang }, sp);
        if self.lompat { v.y = 10.0; }
        v
    }
}

struct Pl {
    pos: Letak,
    tee: bool, // masih di titik mulai: tembus, supaya bola yang menumpuk di sana tidak saling dorong
    strokes: u32,
    done: bool,
    sunk: bool,
    card: Vec<u32>, // skor tiap lubang
    items: Vec<Item>,
    kantong: Vec<Item>, // item yang belum keluar: diaduk, jadi tidak ada yang berulang sebelum semuanya kebagian
    efek: Efek,
    jaring: bool, // jatuh berikutnya tidak dihukum
    perisai: bool, // menangkal satu item usil
    kabut: f32, // penglihatan tertutup sampai jam lubang ini
    frozen: f32, // tidak bisa memukul sampai jam lubang ini
    pend: Option<Pend>,
}

/// `kunci` = (lubang, pukulan ke-, efek, letak) yang dihitung, supaya hasil basi tidak dipakai; hasil = (sudut, tenaga, jam lubang);
/// `kabar` = room sudah dibangunkan setelah hasilnya siap
#[derive(Default)]
struct Bidik { kunci: Option<(usize, u32, Efek, Letak)>, hasil: Option<(f32, f32, f32)>, kabar: bool }
/// membidik itu mahal (ratusan simulasi): semua bot di server ini bergantian memakai paling banyak dua inti
static GILIR: [Mutex<()>; 2] = [Mutex::new(()), Mutex::new(())];

impl Pl {
    fn baru(pos: Letak, card: Vec<u32>, items: Vec<Item>, kantong: Vec<Item>) -> Pl { Pl { pos, tee: true, strokes: 0, done: false, sunk: false, card, items, kantong, efek: Efek::default(), jaring: false, perisai: false, kabut: 0.0, frozen: 0.0, pend: None } }
    fn ambil(&mut self) -> Item {
        if self.kantong.is_empty() {
            self.kantong = ITEMS.to_vec();
            fastrand::shuffle(&mut self.kantong);
            // putaran baru tidak dimulai dengan item yang sedang dipegang
            if self.kantong.last().is_some_and(|k| self.items.contains(k)) { self.kantong.rotate_right(3); }
        }
        let it = self.kantong.pop().unwrap();
        self.items.push(it);
        it
    }
}

#[derive(PartialEq, Clone, Copy)]
enum Ph { Play, Hole, Over }

pub struct Golf {
    ps: Vec<P>,
    pl: Vec<Pl>,
    k: usize,
    holes: Vec<usize>,
    hi: usize,
    lv: Lap,
    ph: Ph,
    start: Instant,
    limit: u64,
    end_at: Instant,
    short: bool,
    until: Option<Instant>,
    items: bool,
    tabrak: bool,
    taken: Vec<f32>, // jam lubang saat kotak item ini muncul lagi (0 = ada)
    fast: bool,
    detak: f32, // jam lubang saat on_tick terakhir
    bidik: Vec<Arc<Mutex<Bidik>>>, // hitungan pukulan tiap bot, di utas lain
    log: VecDeque<String>,
}

/// "acak" = satu lapangan acak, "campur" = dari semua lapangan. Diambil acak, tetap urut kesulitan.
fn pick_holes(course: &str, want: usize) -> Vec<usize> {
    let semua = lapangan();
    let course = if course == "campur" || semua.contains(&course) { course } else { semua[fastrand::usize(..semua.len())] };
    let mut pool: Vec<usize> = (0..PETA.len()).filter(|&i| course == "campur" || PETA[i].theme == course).collect();
    fastrand::shuffle(&mut pool);
    pool.truncate(want);
    // campuran: nomor kecil dulu (tiap lapangan urut dari yang termudah)
    pool.sort_by_key(|&i| (PETA[i].id.rsplit('-').next().unwrap(), i));
    pool
}

impl Golf {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let mut holes = pick_holes(s["course"].as_str().unwrap_or("acak"), num(s, "holes", 9, 3, 18) as usize);
        // "maps": daftar id lubang tertentu (untuk pengujian, tidak ada di UI)
        let pick: Vec<usize> = s["maps"].as_array().into_iter().flatten().filter_map(|x| PETA.iter().position(|p| x == p.id.as_str())).take(PETA.len()).collect();
        if !pick.is_empty() { holes = pick; }
        let ya = |v: &Value| match v { Value::String(x) => x != "0", Value::Bool(b) => *b, Value::Number(x) => x.as_u64() != Some(0), _ => true };
        let lv = Lap::new(&PETA[holes[0]].v).unwrap();
        let mut g = Golf {
            k: teams(s, n), pl: (0..n).map(|_| Pl::baru(lv.tee(), vec![], vec![], vec![])).collect(), ps, lv, holes, hi: 0, ph: Ph::Play,
            start: Instant::now(), limit: num(s, "time", 150, 60, 300), end_at: Instant::now(), short: false, until: None,
            items: ya(&s["items"]), tabrak: ya(&s["tabrak"]), taken: vec![], fast: s["fast"].as_bool().unwrap_or(false), detak: 0.0, bidik: (0..n).map(|_| Arc::default()).collect(), log: VecDeque::new(),
        };
        g.start_hole();
        g
    }

    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn say(&mut self, s: String) { self.log.push_front(s); self.log.truncate(30); }
    fn clock(&self) -> f32 { self.start.elapsed().as_secs_f32() }
    fn inst(&self, secs: f32) -> Instant { self.start + Duration::from_secs_f32(secs.max(0.0)) + Duration::from_millis(1) }
    fn mate(&self, i: usize, j: usize) -> bool { team(i, self.k) == team(j, self.k) }

    fn start_hole(&mut self) {
        self.lv = Lap::new(&self.peta().v).unwrap();
        self.taken = vec![0.0; self.lv.kotak.len()];
        let tee = self.lv.tee();
        for p in &mut self.pl { *p = Pl::baru(tee, std::mem::take(&mut p.card), std::mem::take(&mut p.items), std::mem::take(&mut p.kantong)); }
        self.start = Instant::now();
        self.detak = 0.0;
        self.end_at = self.start + Duration::from_secs(self.limit) + Duration::from_secs_f32(self.intro());
        self.short = false;
        self.ph = Ph::Play;
        self.until = None;
        let m = self.peta();
        self.say(format!("⛳ Lubang {}/{}: {} (par {})", self.hi + 1, self.holes.len(), m.name, m.par));
    }

    fn peta(&self) -> &'static Peta { &PETA[self.holes[self.hi]] }
    fn intro(&self) -> f32 { if self.fast { 0.0 } else { INTRO } }

    /// hitung pukulan lalu umumkan lintasannya; `kick` = bola terlempar bukan karena pukulan pemiliknya
    fn launch(&mut self, i: usize, v: V3, t0: f32, m: Mods, kick: bool, e: &mut Evs) {
        let diam: Vec<(usize, Letak)> = if self.tabrak { (0..self.pl.len()).filter(|&j| j != i && !self.pl[j].done && !self.pl[j].tee && self.pl[j].pend.is_none()).map(|j| (j, self.pl[j].pos)).collect() } else { vec![] };
        let l: Vec<Lintas> = self.lv.sim(i, self.pl[i].pos, v, t0, m, &diam, true);
        bc(e, "shot", json!({"l": l.iter().map(|q| q.json(&self.lv)).collect::<Vec<_>>(), "kick": kick, "by": self.ps[i].id, "hole": self.hi + 1}));
        let (now, fast) = (self.clock(), self.fast);
        for q in l {
            let p = &mut self.pl[q.id];
            p.tee = false;
            let jam = |dt: f32| if fast { now } else { q.t0 + dt };
            p.pend = Some(Pend { at: jam(q.secs + 0.15), start: p.pos, end: q.end, kind: q.kind, kick: kick || q.id != i, boxes: q.kotak.iter().map(|&(b, dt)| (b, jam(dt))).collect() });
        }
    }

    /// terapkan hasil pukulan yang bolanya sudah tiba (`all` = semuanya, mis. waktu habis)
    fn settle(&mut self, all: bool) {
        let now = self.clock();
        // kotak item diambil saat bola melewatinya: yang duluan dapat, lalu kotaknya hilang sampai lubang berikutnya
        let mut grabs: Vec<(f32, usize, usize)> = vec![];
        for (i, p) in self.pl.iter_mut().enumerate() {
            if let Some(x) = &mut p.pend {
                x.boxes.retain(|&(b, at)| if all || at <= now { grabs.push((at, i, b)); false } else { true });
            }
        }
        grabs.sort_by(|a, b| a.0.total_cmp(&b.0));
        for (_, i, b) in grabs {
            if !self.items || self.taken[b] > now || self.pl[i].items.len() >= SLOT { continue; }
            let it = self.pl[i].ambil();
            self.taken[b] = now + KOTAK_LAGI;
            let name = self.ps[i].name.clone();
            self.say(format!("🎁 {name} dapat {}", it.name()));
        }
        for i in 0..self.pl.len() {
            if !self.pl[i].pend.as_ref().is_some_and(|x| all || x.at <= now) { continue; }
            let x = self.pl[i].pend.take().unwrap();
            let name = self.ps[i].name.clone();
            let par = self.peta().par;
            let p = &mut self.pl[i];
            let msg = match x.kind {
                End::Stop => { p.pos = x.end; None }
                End::Masuk => {
                    p.pos = x.end;
                    p.done = true;
                    p.sunk = true;
                    p.strokes = p.strokes.max(1); // masuk karena terdorong sebelum memukul
                    let s = p.strokes;
                    let how = match s as i64 - par as i64 {
                        _ if s == 1 => "HOLE IN ONE! 🤯".to_string(),
                        -3 => "albatros! 🦅".into(),
                        -2 => "eagle! 🦅".into(),
                        -1 => "birdie! 🐦".into(),
                        0 => "par 👍".into(),
                        1 => "bogey".into(),
                        d => format!("+{d}"),
                    };
                    Some(format!("⛳ {name} masuk dalam {s} pukulan, {how}"))
                }
                k => {
                    p.pos = x.start;
                    let jaring = k.hukum() && !x.kick && std::mem::take(&mut p.jaring);
                    let hukum = k.hukum() && !x.kick && !jaring;
                    if hukum { p.strokes += 1; }
                    let apa = match k { End::Air => "💦 {} kecebur", End::Jatuh => "🕳️ {} jatuh dari lintasan", End::Tajam => "🪚 {} kena benda tajam", _ => "🌀 {} tersangkut" }.replace("{}", &name);
                    Some(if hukum { format!("{apa}! +1 pukulan") } else if jaring { format!("{apa}, tapi ditangkap jaring: tidak dihukum") } else { format!("{apa}, balik ke posisi semula") })
                }
            };
            let cap = !p.done && p.strokes >= MAX_STROKES;
            if cap { p.done = true; }
            for m in [msg, cap.then(|| format!("🛑 {name} mencapai batas {MAX_STROKES} pukulan"))].into_iter().flatten() { self.say(m); }
        }
        // setengah pemain sudah selesai: sisa waktu dipendekkan supaya tidak menunggu lama
        let n = self.pl.len();
        let done = self.pl.iter().filter(|p| p.done).count();
        if self.ph == Ph::Play && !self.short && n > 1 && done * 2 >= n && done < n {
            self.short = true;
            let secs = (self.limit / 3).max(30);
            let cut = Instant::now() + Duration::from_secs(secs);
            if cut < self.end_at {
                self.end_at = cut;
                self.say(format!("⏳ Setengah pemain sudah selesai, sisa waktu {secs} detik!"));
            }
        }
    }

    fn finish_hole(&mut self, timeout: bool) {
        if timeout {
            self.settle(true);
            self.say("⏰ Waktu habis!".into());
        }
        let par = self.peta().par;
        for p in &mut self.pl {
            // belum masuk: minimal par+3 (yang diam saja tidak untung), maksimal batas+2
            let s = if p.sunk { p.strokes } else { (p.strokes + 2).clamp(par + 3, MAX_STROKES + 2) };
            p.card.push(s);
        }
        self.ph = Ph::Hole;
        self.until = Some(Instant::now() + Duration::from_millis(if self.fast { 0 } else { 7000 }));
    }

    fn advance(&mut self) {
        match self.ph {
            Ph::Play => {
                self.settle(false);
                if Instant::now() >= self.end_at { self.finish_hole(true); }
                else if self.pl.iter().all(|p| p.done && p.pend.is_none()) { self.finish_hole(false); }
            }
            Ph::Hole => {
                if self.until.is_some_and(|u| Instant::now() >= u) {
                    if self.hi + 1 < self.holes.len() { self.hi += 1; self.start_hole(); } else { self.game_over(); }
                }
            }
            Ph::Over => {}
        }
    }

    fn totals(&self) -> Vec<i64> { self.pl.iter().map(|p| p.card.iter().sum::<u32>() as i64).collect() }

    fn game_over(&mut self) {
        self.ph = Ph::Over;
        self.until = None;
        let raw: Vec<i64> = team_sum(&self.totals(), self.k);
        let best = raw.iter().min().copied().unwrap_or(0);
        let win: Vec<String> = (0..self.ps.len()).filter(|&i| raw[i] == best).map(|i| self.ps[i].name.clone()).collect();
        self.say(format!("🏆 {} menang dengan {} pukulan!", win.join(" & "), best));
    }

    /// lawan yang bolanya diam dan paling dekat ke lubang, kalau memang lebih dekat dari bola sendiri
    fn sasaran_tukar(&self, i: usize) -> Option<usize> {
        let nilai = |j: usize| self.lv.nilai(self.lv.di(self.pl[j].pos, self.clock()));
        (0..self.pl.len()).filter(|&j| !self.mate(i, j) && !self.pl[j].done && self.pl[j].pend.is_none()).map(|j| (nilai(j), j)).min_by(|a, b| a.0.total_cmp(&b.0)).filter(|q| q.0 + 1.0 < nilai(i)).map(|q| q.1)
    }
    /// item ini ada gunanya dipakai sekarang?
    fn bisa_pakai(&self, i: usize, it: Item) -> bool {
        let p = &self.pl[i];
        match it {
            Item::Hapus => !p.done && p.strokes > 0,
            Item::Tukar => !p.done && p.pend.is_none() && self.sasaran_tukar(i).is_some(),
            _ => it.prank() || !p.done,
        }
    }

    fn use_item(&mut self, i: usize, slot: usize, e: &mut Evs) -> bool {
        let Some(&it) = self.pl[i].items.get(slot) else { return false };
        let now = self.clock();
        if !self.bisa_pakai(i, it) { return false; }
        let mut foes: Vec<usize> = if it.prank() { (0..self.pl.len()).filter(|&j| !self.mate(i, j) && !self.pl[j].done).collect() } else if it == Item::Tukar { self.sasaran_tukar(i).into_iter().collect() } else { vec![] };
        let tangkis: Vec<u32> = foes.iter().filter(|&&j| self.pl[j].perisai).map(|&j| self.ps[j].id).collect();
        foes.retain(|&j| !std::mem::take(&mut self.pl[j].perisai));
        match it {
            Item::Super => self.pl[i].efek.sup = true,
            Item::Magnet => self.pl[i].efek.magnet = true,
            Item::Hantu => self.pl[i].efek.ghost = true,
            Item::Lompat => self.pl[i].efek.lompat = true,
            Item::Pandu => self.pl[i].efek.pandu = true,
            Item::Hapus => self.pl[i].strokes -= 1,
            Item::Jaring => self.pl[i].jaring = true,
            Item::Perisai => self.pl[i].perisai = true,
            Item::Lem => for &j in &foes { self.pl[j].efek.glue = true },
            Item::Balik => for &j in &foes { self.pl[j].efek.flip = true },
            Item::Licin => for &j in &foes { self.pl[j].efek.licin = true },
            Item::Belok => for &j in &foes { self.pl[j].efek.belok = if fastrand::bool() { 1 } else { -1 } },
            Item::Kabut => for &j in &foes { self.pl[j].kabut = now + KABUT },
            Item::Tukar => for &j in &foes {
                let (a, b) = ((self.pl[i].pos, self.pl[i].tee), (self.pl[j].pos, self.pl[j].tee));
                (self.pl[i].pos, self.pl[i].tee) = b;
                (self.pl[j].pos, self.pl[j].tee) = a;
            },
            Item::Es => { let d = if self.fast { 0.0 } else { 4.0 }; for &j in &foes { self.pl[j].frozen = now + d } }
            Item::Gempa => {
                for &j in &foes {
                    if self.pl[j].pend.is_some() { continue; }
                    self.launch(j, arah(fastrand::f32() * TAU, 5.0 + fastrand::f32() * 5.0), now, Mods::default(), true, e);
                }
            }
        }
        self.pl[i].items.remove(slot);
        let kena: Vec<u32> = foes.iter().map(|&j| self.ps[j].id).collect();
        bc(e, "item", json!({"id": self.ps[i].id, "item": it.key(), "prank": it.prank(), "kena": kena, "tangkis": tangkis}));
        let name = self.ps[i].name.clone();
        for id in tangkis { let q = self.idx(id).unwrap(); self.say(format!("🛡️ Perisai {} menangkis {}", self.ps[q].name, it.name())); }
        self.say(if it == Item::Tukar { foes.first().map_or(format!("🔀 {name} gagal bertukar tempat"), |&j| format!("🔀 {name} bertukar tempat dengan {}", self.ps[j].name)) } else if it.prank() { format!("😜 {name} memakai {} ke semua lawan!", it.name()) } else { format!("✨ {name} memakai {}", it.name()) });
        true
    }

    fn menunggu_bot(&self) -> bool { self.ph == Ph::Play && self.bidik.iter().any(|b| b.lock().is_ok_and(|b| b.kunci.is_some() && !b.kabar)) }
    fn deadline_inti(&self) -> Option<Instant> {
        match self.ph {
            Ph::Play => {
                let now = self.clock();
                let mut d = self.end_at;
                for p in &self.pl {
                    if let Some(x) = &p.pend {
                        d = d.min(self.inst(x.at));
                        if let Some(&(_, b)) = x.boxes.first() { d = d.min(self.inst(b)); }
                    }
                    for t in [p.frozen, p.kabut] { if t > now { d = d.min(self.inst(t)); } }
                }
                // kotak item yang muncul lagi, dan akhir pratinjau
                for &t in self.taken.iter().chain(&[self.intro()]) { if t > now { d = d.min(self.inst(t)); } }
                if self.pl.iter().all(|p| p.done && p.pend.is_none()) { d = Instant::now(); }
                Some(d)
            }
            Ph::Hole => self.until,
            Ph::Over => None,
        }
    }

    fn can_shoot(&self, i: usize) -> bool {
        let p = &self.pl[i];
        self.ph == Ph::Play && !p.done && p.pend.is_none() && self.clock() >= p.frozen.max(self.intro()) && p.strokes < MAX_STROKES
    }
}

impl Game for Golf {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        // peta dikirim sekali atas permintaan klien, bukan di setiap view()
        if a["a"] == "peta" { to(e, from, "peta", json!({"hole": self.hi + 1, "peta": self.peta().v})); return false; }
        let Some(i) = self.idx(from) else { return false };
        if self.ph != Ph::Play { return false; }
        self.settle(false);
        let ok = match a["a"].as_str() {
            Some("shot") => {
                let (Some(ang), Some(pow)) = (a["ang"].as_f64(), a["pow"].as_f64()) else { return false };
                if !ang.is_finite() || !pow.is_finite() || !self.can_shoot(i) { return false; }
                if a["hole"].as_u64().is_some_and(|h| h as usize != self.hi + 1) { return false; }
                // jam yang dilihat pemain saat melepas pukulan, supaya kincir dan feri cocok dengan layarnya; boleh sedikit ke depan (bot menunggu saat yang tepat)
                let now = self.clock();
                let t0 = a["jam"].as_f64().filter(|t| t.is_finite()).map_or(now, |t| (t as f32).clamp(now - 0.35, now + 2.5)).max(0.0);
                let p = &mut self.pl[i];
                p.strokes += 1;
                let q = std::mem::take(&mut p.efek);
                self.launch(i, q.vel(ang as f32, pow as f32), t0, q.mods(), false, e);
                true
            }
            Some("use") => self.use_item(i, num(a, "slot", 0, 0, SLOT as u64 - 1) as usize, e),
            _ => false,
        };
        if ok && self.fast { self.advance(); }
        ok
    }

    fn tick(&mut self, _e: &mut Evs) { self.advance(); }
    fn on_tick(&mut self, _e: &mut Evs) -> bool {
        let sibuk = self.deadline_inti().is_some_and(|d| d <= Instant::now());
        // pratinjau selesai, es mencair, atau kotak item muncul lagi: siarkan, sekaligus membangunkan bot
        let now = self.clock();
        let lalu = std::mem::replace(&mut self.detak, now);
        let sibuk = sibuk || self.ph == Ph::Play && self.taken.iter().copied().chain(self.pl.iter().flat_map(|p| [p.frozen, p.kabut])).chain([self.intro()]).any(|t| t > lalu && t <= now);
        if sibuk { self.advance(); }
        // bidikan bot baru siap: siarkan supaya timer bot dipasang lagi; selama menunggu jangan menyiarkan keadaan yang sama
        let siap = self.bidik.iter().any(|b| b.lock().is_ok_and(|mut b| b.hasil.is_some() && !std::mem::replace(&mut b.kabar, true)));
        sibuk || siap
    }

    fn deadline(&self) -> Option<Instant> {
        let d = self.deadline_inti()?;
        Some(if self.menunggu_bot() { d.min(Instant::now() + Duration::from_millis(150)) } else { d })
    }

    fn view(&self, _viewer: u32) -> Value {
        let now = self.clock();
        let totals = self.totals();
        let r3 = |x: f32| (x as f64 * 1000.0).round() / 1000.0;
        json!({
            "phase": match self.ph { Ph::Play => "play", Ph::Hole => "hole", Ph::Over => "over" },
            "hole": self.hi + 1, "holes": self.holes.len(), "map": {"id": self.peta().id, "name": self.peta().name, "par": self.peta().par, "theme": self.peta().theme, "desc": self.peta().v["desc"]},
            "pars": self.holes.iter().map(|&h| PETA[h].par).collect::<Vec<_>>(), "intro_ms": ((self.intro() - now).max(0.0) * 1000.0) as u64,
            "clock": (now * 1000.0) as u64,
            "left_ms": if self.ph == Ph::Play { left(Some(self.end_at)) } else { left(self.until) },
            "total_ms": if self.ph == Ph::Play { self.limit * 1000 } else { 7000 },
            "items": self.items, "tabrak": self.tabrak, "taken": self.taken.iter().map(|&t| t > now).collect::<Vec<_>>(), "teams": self.k, "max": MAX_STROKES,
            "players": self.ps.iter().enumerate().map(|(i, ps)| {
                let p = &self.pl[i];
                let fx = json!({"super": p.efek.sup, "magnet": p.efek.magnet, "ghost": p.efek.ghost, "lompat": p.efek.lompat, "pandu": p.efek.pandu, "glue": p.efek.glue, "flip": p.efek.flip, "licin": p.efek.licin, "belok": p.efek.belok,
                           "jaring": p.jaring, "perisai": p.perisai, "kabut_ms": ((p.kabut - now).max(0.0) * 1000.0) as u64,
                           "frozen_ms": ((p.frozen - now).max(0.0) * 1000.0) as u64});
                json!({
                    "id": ps.id, "name": ps.name, "color": i, "team": (self.k > 0).then(|| team(i, self.k)),
                    "p": [r3(p.pos.p.x), r3(p.pos.p.y), r3(p.pos.p.z)], "naik": self.lv.bagian(p.pos.naik), "tee": p.tee, "moving": p.pend.is_some(), "strokes": p.strokes,
                    "done": p.done, "sunk": p.sunk, "card": p.card, "total": totals[i], "items": p.items.iter().map(|it| it.key()).collect::<Vec<_>>(),
                    "fx": fx,
                })
            }).collect::<Vec<_>>(),
            "log": self.log,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| {
            // skor mentah: makin sedikit pukulan makin baik (tim: jumlah pukulan tim)
            let pts: Vec<i64> = team_sum(&self.totals(), self.k).iter().map(|t| -t).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        if self.ph != Ph::Play { return None; }
        let p = &self.pl[i];
        if let Some(s) = p.items.iter().position(|&it| self.bisa_pakai(i, it)) { return Some(json!({"a": "use", "slot": s})); }
        if !self.can_shoot(i) { return None; }
        // efek yang sedang menempel ikut dihitung, jadi bot mengimbanginya seperti pemain yang jeli
        let (dari, efek, kunci) = (p.pos, p.efek, (self.hi, p.strokes, p.efek, p.pos));
        let hitung = move |lv: &Lap, t: f32| { let (a, w, d) = lv.bidik(dari, t, efek.mods(), level.min(3), true, |a, w| efek.vel(a, w)); (a, w, t + d) };
        let (ang, pow, t) = if self.fast { hitung(&self.lv, self.clock()) } else {
            let mut b = self.bidik[i].lock().unwrap();
            if b.kunci != Some(kunci) {
                *b = Bidik { kunci: Some(kunci), ..Bidik::default() };
                let (slot, lv, start) = (self.bidik[i].clone(), self.lv.clone(), self.start);
                // bot lain di letak yang sama (biasanya semua di titik mulai) memakai hitungan yang sudah ada
                let teman: Vec<_> = (0..self.pl.len()).filter(|&j| j != i).map(|j| self.bidik[j].clone()).collect();
                std::thread::spawn(move || {
                    let _giliran = GILIR[i % 2].lock();
                    let now = start.elapsed().as_secs_f32();
                    let sama = teman.iter().find_map(|b| { let b = b.lock().ok()?; b.hasil.filter(|h| b.kunci == Some(kunci) && h.2 > now + 1.0) });
                    let h = sama.unwrap_or_else(|| hitung(&lv, now + 1.8)); // dibidik untuk saat timer bot berbunyi lagi
                    let mut b = slot.lock().unwrap();
                    if b.kunci == Some(kunci) { b.hasil = Some(h); }
                });
                return None;
            }
            b.hasil?
        };
        let meleset = [0.09, 0.045, 0.018][(level.clamp(1, 3) - 1) as usize] * if p.kabut > self.clock() { 2.5 } else if p.efek.pandu { 0.4 } else { 1.0 };
        let acak = |x: f32| (fastrand::f32() * 2.0 - 1.0) * x;
        Some(json!({"a": "shot", "ang": ang + acak(meleset), "pow": (pow * (1.0 + acak(meleset * 2.5))).clamp(0.02, 1.0), "jam": t}))
    }

    fn bots_together(&self) -> bool { true }
}

#[cfg(test)]
mod t {
    use super::super::gundu_fisika::v3;
    use super::*;

    /// jalankan `f` untuk semua lubang di beberapa utas; kembalikan keluhan
    fn semua(f: impl Fn(&'static Peta) -> Option<String> + Sync) -> Vec<String> {
        let (next, bad) = (std::sync::atomic::AtomicUsize::new(0), std::sync::Mutex::new(vec![]));
        std::thread::scope(|s| for _ in 0..8 { s.spawn(|| while let Some(p) = PETA.get(next.fetch_add(1, std::sync::atomic::Ordering::Relaxed)) { if let Some(x) = f(p) { bad.lock().unwrap().push(format!("{}: {x}", p.id)); } }); });
        bad.into_inner().unwrap()
    }

    #[test]
    fn daftar_lubang() {
        for c in lapangan() {
            let l: Vec<_> = PETA.iter().filter(|p| p.theme == c).collect();
            assert_eq!(l.len(), 10, "{c}");
            for (i, p) in l.iter().enumerate() { assert_eq!(p.id, format!("{c}-{:02}", i + 1)); assert!((2..=7).contains(&p.par), "{}: par", p.id); }
        }
        let mut nama: Vec<_> = PETA.iter().map(|p| &p.name).collect(); nama.sort(); nama.dedup();
        assert_eq!(nama.len(), PETA.len(), "nama lubang kembar");
        assert_eq!(PETA.len(), 200);
        assert_eq!(pick_holes("campur", 18).len(), 18);
        assert_eq!(pick_holes("ngawur", 9).len(), 9);
        let h = pick_holes("taman", 4);
        assert!(h.len() == 4 && h.windows(2).all(|w| w[0] < w[1]) && h.iter().all(|&i| PETA[i].theme == "taman"));
    }

    /// tiap lubang terbaca, punya kotak item, tidak bisa dimasukkan sekali pukul lurus, dan semua pukulan berhenti
    #[test]
    fn lubang_valid() {
        let bad = semua(|p| {
            let l = match Lap::new(&p.v) { Ok(l) => l, Err(e) => return Some(e) };
            if l.kotak.is_empty() { return Some("tanpa kotak item".into()); }
            let (mut ace, mut n) = (0, 0);
            for a in 0..120 { for w in 1..=6 {
                let s = &l.sim(0, l.tee(), arah(a as f32 * TAU / 120.0, w as f32 / 6.0 * VMAX), a as f32 * 0.07, Mods::default(), &[], false)[0];
                n += 1;
                if s.kind == End::Masuk { ace += 1; }
                if s.secs > 17.9 { return Some(format!("pukulan {a}/{w} tidak berhenti")); }
                if s.kind == End::Stop && [(0.0, 0.0), (0.2, 0.0), (-0.2, 0.0), (0.0, 0.2), (0.0, -0.2)].iter().all(|&(x, z)| l.w.bawah(l.di(s.end, 0.0) + v3(x, 0.2, z)) < -900.0) && s.end.naik.is_none() && l.w.solids.iter().all(|s| !s.dynamic) { return Some(format!("berhenti di udara: {:?}", s.end)); }
            } }
            (ace * 500 > n).then(|| format!("{ace} dari {n} pukulan langsung masuk"))
        });
        assert!(bad.is_empty(), "{bad:#?}");
    }

    /// jarak gelinding di lantai datar tidak bergantung pada jam saat memukul
    #[test]
    fn jarak_sama_di_segala_jam() {
        let l = Lap::new(&json!({"id":"x","name":"x","theme":"taman","par":2,"desc":"","start":[0,0,0],"goal":[8,0,-38],"rute":[[0,0,-20]],"isi":[{"k":"lantai","a":[-10,-40],"b":[10,2],"y":0}]})).unwrap();
        for i in 0..300 { let p = l.sim(0, l.tee(), v3(0.0, 0.0, -10.0), i as f32 * 0.1, Mods::default(), &[], false)[0].end.p; assert!((-13.0..-9.0).contains(&p.z), "jam {i}: {p:?}"); }
    }

    /// bot tanpa meleset menamatkan tiap lubang di bawah batas pukulan
    #[test]
    fn semua_lubang_bisa_dimasukkan() {
        let bad = semua(|p| {
            let l = Lap::new(&p.v).unwrap();
            let (mut q, mut n, mut t) = (l.tee(), 0, 1.0);
            while n < MAX_STROKES {
                let (a, w, d) = l.bidik(q, t, Mods::default(), 4, false, |a, w| arah(a, w * VMAX));
                let s = &l.sim(0, q, arah(a, w * VMAX), t + d, Mods::default(), &[], false)[0];
                t += d + s.secs + 0.5;
                n += 1 + s.kind.hukum() as u32;
                match s.kind { End::Masuk => return (n > p.par + 4).then(|| format!("butuh {n} pukulan, par {}", p.par)), End::Stop => q = s.end, _ => {} }
            }
            Some("tidak selesai".into())
        });
        assert!(bad.is_empty(), "{bad:#?}");
    }

    #[test]
    #[ignore]
    fn waktu_bidik() {
        for (level, meleset) in [(1, 0.09), (2, 0.045), (3, 0.018)] { for hemat in [false, true] {
            let hasil = Mutex::new((0u32, 0u32, 0u32, 0u128, 0u128)); // pukulan, lubang masuk, bidikan, total mdtk, terlama
            semua(|p| {
                let (l, r) = (Lap::new(&p.v).unwrap(), fastrand::Rng::with_seed(p.name.len() as u64 * 7 + p.par as u64));
                let (mut r, mut q, mut n, mut t) = (r, l.tee(), 0, 1.0);
                while n < MAX_STROKES {
                    let mulai = Instant::now();
                    let (a, w, d) = l.bidik(q, t, Mods::default(), level, hemat, |a, w| arah(a, w * VMAX));
                    let ms = mulai.elapsed().as_millis();
                    let mut x = |b: f32| (r.f32() * 2.0 - 1.0) * b;
                    let s = &l.sim(0, q, arah(a + x(meleset), (w * (1.0 + x(meleset * 2.5))).clamp(0.02, 1.0) * VMAX), t + d, Mods::default(), &[], false)[0];
                    t += d + s.secs + 1.5;
                    n += 1 + s.kind.hukum() as u32;
                    let mut h = hasil.lock().unwrap(); h.2 += 1; h.3 += ms; h.4 = h.4.max(ms);
                    match s.kind { End::Masuk => { h.1 += 1; break } End::Stop => q = s.end, _ => {} }
                }
                hasil.lock().unwrap().0 += n;
                None
            });
            let h = hasil.lock().unwrap();
            println!("tingkat {level} hemat {hemat}: {:.2} pukulan, {} masuk, {:.0} ms per bidikan (terlama {})", h.0 as f32 / PETA.len() as f32, h.1, h.3 as f32 / h.2 as f32, h.4);
        } }
    }

    fn game(n: u32, s: Value) -> Golf {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Golf::new(ps, &s)
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, s) in [
            (2, 1, json!({"fast": true, "holes": 3})),
            (4, 2, json!({"fast": true, "holes": 3, "items": "1"})),
            (4, 3, json!({"fast": true, "holes": 3, "teams": "2", "tabrak": "0"})),
        ] {
            let mut g = game(n, s);
            let mut steps = 0;
            while g.result().is_none() {
                for id in 1..=n { if let Some(a) = g.bot(id, level) { g.action(id, false, &a, &mut vec![]); } }
                g.advance();
                steps += 1;
                assert!(steps < 3000, "game harus selesai");
            }
            assert_eq!(g.result().unwrap()["scores"].as_array().unwrap().len(), n as usize);
            assert!(g.pl.iter().all(|p| p.card.len() == g.holes.len()));
        }
    }

    /// bidikan bot dihitung di utas lain: room dibangunkan sekali saat siap, lalu bot memukul
    /// akhir pratinjau dan akhir efek beku membangunkan room, kalau tidak bot diam sampai ada manusia yang memukul
    #[test]
    fn room_bangun_setelah_pratinjau() {
        let mut g = game(3, json!({"maps": ["taman-01"]}));
        assert!(!g.on_tick(&mut vec![]));
        g.start -= Duration::from_secs_f32(INTRO + 0.05);
        assert!(g.on_tick(&mut vec![]) && !g.on_tick(&mut vec![]));
        g.pl[1].frozen = g.clock() + 1.0;
        assert!(!g.on_tick(&mut vec![]));
        g.start -= Duration::from_secs(2);
        assert!(g.on_tick(&mut vec![]) && !g.on_tick(&mut vec![]));
    }

    #[test]
    fn bidikan_bot_di_utas_lain() {
        let mut g = game(2, json!({"holes": 3, "course": "taman"}));
        g.start = Instant::now() - Duration::from_secs(6);
        g.on_tick(&mut vec![]); // akhir pratinjau
        assert!(g.bot(1, 2).is_none() && g.menunggu_bot());
        assert!(g.deadline().unwrap() <= Instant::now() + Duration::from_millis(200));
        let t = Instant::now();
        while !g.on_tick(&mut vec![]) { assert!(t.elapsed().as_secs() < 20); std::thread::sleep(Duration::from_millis(20)); }
        assert!(!g.menunggu_bot() && !g.on_tick(&mut vec![]));
        let a = g.bot(1, 2).unwrap();
        assert!(g.action(1, false, &a, &mut vec![]) && g.pl[0].pend.is_some());
    }

    /// lapangan uji: lantai rata 40 x 40 dengan satu kotak
    fn rata() -> Golf {
        let mut g = game(2, json!({"fast": true, "holes": 3}));
        g.lv = Lap::new(&json!({"start": [0, 0, 0], "goal": [15, 0, 0], "rute": [], "isi": [{"k": "lantai", "a": [-20, -20], "b": [20, 20], "y": 0, "rel": "nsew"}, {"k": "kotak", "p": [0, 0, 8]}]})).unwrap();
        g.taken = vec![0.0];
        for p in &mut g.pl { p.pos = g.lv.tee(); }
        g
    }
    fn di(x: f32, z: f32) -> Letak { Letak { p: v3(x, 0.3, z), naik: None } }

    #[test]
    fn kotak_item_hilang_setelah_diambil() {
        let mut g = rata();
        for i in 0..2 { g.pl[i].pos = di(-3.0, 8.0); }
        assert!(g.action(1, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.4}), &mut vec![]));
        assert!(g.pl[0].items.len() == 1 && g.taken[0] > 0.0);
        g.action(2, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.4}), &mut vec![]);
        assert!(g.pl[1].items.is_empty());
    }

    /// setiap pemain mendapat semua jenis item sebelum ada yang berulang
    #[test]
    fn item_beragam() {
        let mut g = rata();
        for _ in 0..3 {
            let mut l: Vec<&str> = (0..ITEMS.len()).map(|_| { g.pl[0].items.clear(); g.pl[0].ambil().key() }).collect();
            l.sort(); l.dedup();
            assert_eq!(l.len(), ITEMS.len());
        }
        // yang pertama didapat juga acak antar permainan
        let mut awal: Vec<&str> = (0..200).map(|_| rata().pl[0].ambil().key()).collect(); awal.sort(); awal.dedup();
        assert!(awal.len() > 10, "{awal:?}");
    }

    #[test]
    fn item_baru() {
        let mut g = rata();
        let mut e = vec![];
        let mut pakai = |g: &mut Golf, i: usize, it: Item| { g.pl[i].items = vec![it]; g.action(i as u32 + 1, false, &json!({"a": "use", "slot": 0}), &mut e) };
        // penghapus: hanya kalau sudah memukul
        assert!(!pakai(&mut g, 0, Item::Hapus));
        g.pl[0].strokes = 3;
        assert!(pakai(&mut g, 0, Item::Hapus) && g.pl[0].strokes == 2);
        // perisai menangkal satu kali
        assert!(pakai(&mut g, 1, Item::Perisai) && pakai(&mut g, 0, Item::Balik));
        assert!(!g.pl[1].efek.flip && !g.pl[1].perisai);
        assert!(pakai(&mut g, 0, Item::Balik) && g.pl[1].efek.flip);
        // tukar: hanya dengan yang lebih dekat ke lubang
        (g.pl[0].pos, g.pl[1].pos, g.pl[0].tee, g.pl[1].tee) = (di(-9.0, 0.0), di(9.0, 0.0), false, false);
        assert!(!pakai(&mut g, 1, Item::Tukar) && pakai(&mut g, 0, Item::Tukar));
        assert_eq!((g.pl[0].pos, g.pl[1].pos), (di(9.0, 0.0), di(-9.0, 0.0)));
        // bola pegas melompati pagar; jaring menghapus hukumannya, sekali saja
        assert!(pakai(&mut g, 0, Item::Jaring) && pakai(&mut g, 0, Item::Lompat));
        g.lv = Lap::new(&json!({"start": [0, 0, 0], "goal": [15, 0, 0], "rute": [], "isi": [{"k": "lantai", "a": [-3, -3], "b": [16, 3], "y": 0, "rel": "ns"}]})).unwrap();
        for (n, tambah) in [(3, "jaring"), (5, "dihukum")] {
            g.pl[0].pos = di(5.0, 1.0);
            if tambah == "dihukum" { g.pl[0].efek.lompat = true; }
            g.action(1, false, &json!({"a": "shot", "ang": PI / 2.0, "pow": 0.4}), &mut vec![]);
            assert_eq!((g.pl[0].strokes, g.pl[0].pos), (n, di(5.0, 1.0)), "{tambah}");
        }
    }

    /// medan, meriam, sapu, gerbang searah, dan gravitasi rendah
    #[test]
    fn rintangan_baru() {
        let lap = |isi: Value, g: f32| Lap::new(&json!({"gravitasi": g, "start": [0, 0, 0], "goal": [18, 0, 18], "rute": [], "isi": [{"k": "lantai", "a": [-20, -20], "b": [20, 20], "y": 0, "rel": "nsew"}, isi]})).unwrap();
        let pukul = |l: &Lap, v: V3, t: f32| { let mut r = l.sim(0, di(0.0, 0.0), v, t, Mods::default(), &[], true); r.remove(0) };
        let polos = pukul(&lap(json!({"k": "panah"}), 1.0), v3(8.0, 0.0, 0.0), 0.0).end.p;
        assert!(polos.z.abs() < 0.01 && polos.x > 4.0);
        // lubang hitam menahan bola di dekat pusatnya, pusaran membelokkannya
        let p = pukul(&lap(json!({"k": "medan", "p": [4, 0, 2], "r": 4, "tarik": 14}), 1.0), v3(8.0, 0.0, 0.0), 0.0).end.p;
        assert!((p - v3(4.0, 0.3, 2.0)).len() < 1.6, "{p:?}");
        let p = pukul(&lap(json!({"k": "medan", "p": [4, 0, 0], "r": 4, "putar": 14}), 1.0), v3(8.0, 0.0, 0.0), 0.0).end.p;
        assert!(p.z.abs() > 0.8, "{p:?}");
        // meriam menembak ke arah larasnya
        let q = pukul(&lap(json!({"k": "meriam", "p": [3, 0, 0], "arah": 90, "laju": 12, "naik": 40}), 1.0), v3(9.0, 0.0, 0.0), 0.0);
        assert!(q.kind == End::Stop && q.end.p.z > 6.0 && (q.end.p.x - 3.0).abs() < 0.5, "{:?}", q.end);
        // gerbang searah: lewat dari belakang, tertahan dari depan
        let g = lap(json!({"k": "tembok", "a": [2, -5], "b": [2.4, 5], "y": 0, "h": 1, "searah": [1, 0]}), 1.0);
        assert!((pukul(&g, v3(8.0, 0.0, 0.0), 0.0).end.p - polos).len() < 0.1);
        let balik = g.sim(0, di(6.0, 0.0), v3(-12.0, 0.0, 0.0), 0.0, Mods::default(), &[], false)[0].end.p;
        assert!(balik.x > 2.5, "{balik:?}");
        // sapu yang sedang mengayun mendorong bola yang lewat
        let s = lap(json!({"k": "sapu", "p": [4, -3], "y": 0, "len": 3.4, "arah": 90, "amp": 50, "t": 1.6}), 1.0);
        assert!((0..8).any(|k| (pukul(&s, v3(8.0, 0.0, 0.0), k as f32 * 0.2).end.p - polos).len() > 1.0));
        // di bulan bola melambung lebih jauh
        let jauh = |g: f32| pukul(&lap(json!({"k": "panah"}), g), v3(6.0, 8.0, 0.0), 0.0).end.p.x;
        assert!(jauh(0.4) > jauh(1.0) + 3.0);
        // bola oleng membelok
        let o = lap(json!({"k": "panah"}), 1.0).sim(0, di(0.0, 0.0), v3(10.0, 0.0, 0.0), 0.0, Mods { belok: 5.0, ..Mods::default() }, &[], false)[0].end.p;
        assert!(o.z.abs() > 1.0, "{o:?}");
    }

    #[test]
    fn bola_lawan_bisa_tersenggol() {
        let mut g = rata();
        for tabrak in [true, false] {
            g.tabrak = tabrak;
            (g.pl[0].pos, g.pl[1].pos, g.pl[1].tee) = (di(-6.0, -5.0), di(0.0, -5.0), false);
            g.action(1, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.5}), &mut vec![]);
            assert_eq!((g.pl[1].pos.p.x > 1.0, g.pl[1].strokes), (tabrak, 0));
        }
        // bola yang masih di titik mulai tidak ikut terdorong
        (g.tabrak, g.pl[0].pos, g.pl[1].pos, g.pl[1].tee) = (true, di(-6.0, 0.0), g.lv.tee(), true);
        g.action(1, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.5}), &mut vec![]);
        assert_eq!(g.pl[1].pos, g.lv.tee());
        // terdorong masuk lubang
        (g.pl[0].pos, g.pl[1].pos, g.pl[1].tee) = (di(11.0, 0.0), di(13.0, 0.0), false);
        g.action(1, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.32}), &mut vec![]);
        assert!(g.pl[1].sunk && g.pl[1].strokes == 1);
    }

    #[test]
    fn aturan_pukulan_dan_item() {
        let mut g = rata();
        let mut e = vec![];
        assert!(g.action(1, false, &json!({"a": "shot", "ang": -PI / 2.0, "pow": 0.2}), &mut e));
        assert_eq!(g.pl[0].strokes, 1);
        assert!(g.pl[0].pos != g.lv.tee());
        assert!(e.iter().any(|x| x.msg["k"] == "shot"));
        assert!(!g.action(1, false, &json!({"a": "shot", "ang": "x", "pow": 0.2}), &mut e), "input rusak ditolak");
        assert!(!g.action(1, false, &json!({"a": "shot", "ang": 0.0, "pow": 0.2, "hole": 9}), &mut e), "pukulan untuk lubang lain ditolak");
        // siapa pun, termasuk penonton, bisa meminta peta
        g.action(99, false, &json!({"a": "peta"}), &mut e);
        assert!(e.last().is_some_and(|x| x.to == Some(99) && x.msg["peta"]["isi"].is_array()));
        // item usil kena lawan, bukan pemakai
        g.pl[0].items = vec![Item::Lem];
        assert!(g.action(1, false, &json!({"a": "use"}), &mut e));
        assert!(g.pl[1].efek.glue && !g.pl[0].efek.glue && g.pl[0].items.is_empty());
        // keluar lintasan: +1 dan kembali; terlempar karena gempa: tidak dihukum
        g.lv = Lap::new(&json!({"start": [0, 0, 0], "goal": [15, 0, 0], "rute": [], "isi": [{"k": "lantai", "a": [-1, -1], "b": [16, 1], "y": 0}]})).unwrap();
        (g.pl[0].pos, g.pl[0].strokes) = (g.lv.tee(), 1);
        g.action(1, false, &json!({"a": "shot", "ang": PI / 2.0, "pow": 0.6}), &mut e);
        assert_eq!((g.pl[0].strokes, g.pl[0].pos), (3, g.lv.tee()));
        g.launch(0, arah(PI / 2.0, 12.0), 0.0, Mods::default(), true, &mut e);
        g.settle(true);
        assert_eq!((g.pl[0].strokes, g.pl[0].pos), (3, g.lv.tee()));
        g.pl[0].items = vec![Item::Es];
        g.fast = false;
        g.start = Instant::now() - Duration::from_secs(10);
        g.action(1, false, &json!({"a": "use"}), &mut e);
        assert!(!g.can_shoot(1), "lawan beku");
        g.pl[0].strokes = MAX_STROKES;
        assert!(!g.can_shoot(0));
        // waktu habis: yang belum masuk dapat penalti >= par+3
        let par = g.peta().par;
        g.finish_hole(true);
        assert!(g.pl[1].card[0] >= par + 3);
    }
}
