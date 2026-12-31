//! Goat Up: balap kambing + taruhan, aturan sama dengan buku aturan resmi permainan balap-taruhan edisi 2 (3-8 pemain).
//! - Lintasan melingkar 16 petak, garis finis di antara petak 16 dan 1. 5 kambing balap maju searah jarum jam,
//!   2 kambing gila (hitam, putih) mundur berlawanan arah. Kambing di petak yang sama selalu bertumpuk;
//!   kambing yang bergerak membawa semua yang ada di atasnya, mendarat di atas tumpukan tujuan.
//! - Bumbung berisi 6 dadu: 5 dadu warna (1-3) + 1 dadu abu (1-3 hitam / 1-3 putih). Satu etape selesai
//!   setelah 5 dari 6 dadu keluar (= 5 tiket bumbung diambil).
//! - Aksi per giliran (pilih satu): ambil tiket taruhan teratas (5,3,2,2) satu warna; pasang/pindah ubin penonton
//!   (sorak +1 / cemooh -1, bukan petak 1, petak kosong, tidak bersebelahan ubin lain); ambil tiket bumbung lalu
//!   keluarkan 1 dadu; taruh kartu tebakan juara/juru kunci akhir (tertutup). 6+ pemain: aksi kemitraan.
//! - Akhir etape: kambing pertama = nilai tiket, kedua = +1, lainnya = -1; tiket bumbung +1; uang tidak bisa < 0.
//! - Begitu satu unit kambing melewati garis finis (ke arah mana pun), balapan selesai: etape dihitung, lalu
//!   tebakan juara & juru kunci akhir (8,5,3,2,1,1.. untuk yang benar sesuai urutan, -1 untuk yang salah).
use super::*;
use std::collections::VecDeque;

pub const RACERS: usize = 5; // 0 merah, 1 biru, 2 hijau, 3 kuning, 4 ungu
pub const BLACK: usize = 5;
pub const WHITE: usize = 6;
const NAMES: [&str; 7] = ["Merah", "Biru", "Hijau", "Kuning", "Ungu", "Hitam", "Putih"];
const TRACK: i32 = 16;
const TICKETS: [i64; 4] = [5, 3, 2, 2]; // urutan diambil (atas ke bawah)
const FINAL_PAY: [i64; 4] = [8, 5, 3, 2]; // selebihnya 1

/// Posisi lintasan: tiap kambing punya (petak, tinggi). Petak > 16 = lewat finis ke depan, < 1 = lewat finis mundur.
#[derive(Clone)]
pub struct Race {
    pub pos: [i32; 7],
    pub h: [u8; 7],
    /// ubin penonton: (petak, sorak?, pemilik)
    pub tiles: Vec<(i32, bool, usize)>,
}

/// hasil satu gerakan, untuk log & animasi
pub struct Step {
    pub who: usize,

    pub tile: Option<(usize, bool)>, // pemilik ubin yang diinjak
    pub over: bool,
}

impl Race {
    fn stack(&self, at: i32) -> Vec<usize> {
        let mut s: Vec<usize> = (0..7).filter(|&c| self.pos[c] == at).collect();
        s.sort_by_key(|&c| self.h[c]);
        s
    }
    fn put(&mut self, unit: &[usize], at: i32, under: bool) {
        // unit bisa memantul kembali ke petak asalnya (cemooh setelah maju 1): jangan dihitung dua kali
        let mut rest = self.stack(at);
        rest.retain(|c| !unit.contains(c));
        let order: Vec<usize> = if under { unit.iter().chain(rest.iter()).copied().collect() } else { rest.iter().chain(unit.iter()).copied().collect() };
        for (i, &c) in order.iter().enumerate() { self.pos[c] = at; self.h[c] = i as u8; }
    }
    /// kambing gila mana yang bergerak untuk dadu abu warna `col` (BLACK/WHITE)
    pub fn crazy_pick(&self, col: usize) -> usize {
        let carries = |c: usize| (0..RACERS).any(|r| self.pos[r] == self.pos[c] && self.h[r] > self.h[c]);
        match (carries(BLACK), carries(WHITE)) {
            (true, false) => return BLACK,
            (false, true) => return WHITE,
            _ => {}
        }
        // satu kambing gila tepat di atas yang lain (tanpa kambing balap di antaranya): yang di atas bergerak
        if self.pos[BLACK] == self.pos[WHITE] {
            let (lo, hi) = if self.h[BLACK] < self.h[WHITE] { (BLACK, WHITE) } else { (WHITE, BLACK) };
            if self.h[hi] == self.h[lo] + 1 { return hi; }
        }
        col
    }
    /// gerakkan kambing `c` sejauh n (kambing gila mundur). Pemilik ubin dapat 1 koin (dicatat di Step).
    pub fn walk(&mut self, c: usize, n: i32) -> Step {
        let dir = if c >= RACERS { -1 } else { 1 };
        let from = self.pos[c];
        let unit: Vec<usize> = self.stack(from).into_iter().filter(|&x| self.h[x] >= self.h[c]).collect();
        let mut at = from + dir * n;
        let mut tile = None;
        let mut under = false;
        if let Some(&(_, cheer, owner)) = self.tiles.iter().find(|t| t.0 == at) {
            tile = Some((owner, cheer));
            // sorak = 1 petak lagi searah gerak kambing itu; cemooh = mundur 1 dan masuk ke bawah tumpukan
            if cheer { at += dir } else { at -= dir; under = true; }
        }
        let over = !(1..=TRACK).contains(&at);
        self.put(&unit, at, under);
        Step { who: c, tile, over }
    }
    /// urutan kambing balap dari terdepan (kambing gila diabaikan)
    pub fn rank(&self) -> Vec<usize> {
        let mut r: Vec<usize> = (0..RACERS).collect();
        r.sort_by_key(|&c| std::cmp::Reverse((self.pos[c], self.h[c])));
        r
    }
    pub fn tile_ok(&self, at: i32, owner: usize) -> bool {
        (2..=TRACK).contains(&at)
            && !(0..7).any(|c| self.pos[c] == at)
            && !self.tiles.iter().any(|t| if t.2 == owner { t.0 == at } else { (t.0 - at).abs() <= 1 })
    }
}

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Turn, Show, Leg, Over }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Die { Color(usize), Grey }

pub struct Goat {
    ps: Vec<P>,
    race: Race,
    money: Vec<i64>,
    bets: Vec<Vec<(usize, i64)>>, // tiket taruhan etape ini per pemain
    stacks: [usize; RACERS],      // berapa tiket sudah diambil per warna (0..=4)
    pyr: Vec<i64>,                // tiket bumbung per pemain etape ini
    shaker: Vec<Die>,             // dadu yang masih di bumbung
    out: Vec<(Die, i32, usize, Option<usize>)>, // dadu yang sudah keluar etape ini: (dadu, angka, kambing yang bergerak, warna angka dadu abu)
    cards: Vec<[bool; RACERS]>,   // kartu tebakan akhir yang masih dipegang
    win_pile: Vec<(usize, usize)>, // (pemain, kambing), urutan ditaruh
    lose_pile: Vec<(usize, usize)>,
    partner: Vec<Option<usize>>,  // kemitraan etape ini (6+ pemain)
    cur: usize,
    leg: u32,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    turn_ms: u64,
    show_ms: u64,
    leg_ms: u64,
    last: Option<Value>,  // dadu terakhir, untuk animasi
    leg_res: Option<Value>,
    final_res: Option<Value>,
    over_pending: bool,
    log: VecDeque<String>,
    seq: u64,
}

impl Goat {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let mut race = Race { pos: [0; 7], h: [0; 7], tiles: vec![] };
        // posisi awal: lempar 5 dadu warna sekali (petak 1-3), lalu dadu abu dua kali untuk kambing gila (1=16, 2=15, 3=14)
        let mut start: Vec<usize> = (0..RACERS).collect();
        fastrand::shuffle(&mut start); // kambing di petak yang sama ditumpuk dengan urutan bebas
        for c in start { let d = fastrand::i32(1..=3); race.put(&[c], d, false); }
        let first = if fastrand::bool() { BLACK } else { WHITE };
        for c in [first, BLACK + WHITE - first] { let d = fastrand::i32(1..=3); race.put(&[c], TRACK + 1 - d, false); }
        let turn_ms = num(s, "turn", 30, 10, 120) * 1000;
        let mut g = Goat {
            race, money: vec![3; n], bets: vec![vec![]; n], stacks: [0; RACERS], pyr: vec![0; n], shaker: vec![],
            out: vec![], cards: vec![[true; RACERS]; n], win_pile: vec![], lose_pile: vec![], partner: vec![None; n],
            cur: 0, leg: 1, ph: Ph::Turn, until: None, total: 0, turn_ms,
            show_ms: num(s, "show", 2600, 0, 5000), leg_ms: num(s, "legms", 7000, 0, 15000),
            last: None, leg_res: None, final_res: None, over_pending: false, log: VecDeque::new(), seq: 0, ps,
        };
        g.refill();
        g.say("🐐 Balapan dimulai! Kambing balap maju, kambing gila hitam & putih berlari mundur.".into());
        g.set(Ph::Turn, g.turn_ms);
        g
    }

    fn refill(&mut self) {
        self.shaker = (0..RACERS).map(Die::Color).chain([Die::Grey]).collect();
        self.out.clear();
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); self.seq += 1; }
    fn say(&mut self, s: String) { self.log.push_front(s); self.log.truncate(40); }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn nm(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn duo(&self) -> bool { self.ps.len() >= 6 }

    fn next_turn(&mut self) {
        self.cur = (self.cur + 1) % self.ps.len();
        self.set(Ph::Turn, self.turn_ms);
    }

    // ---------- aksi ----------
    fn bet(&mut self, i: usize, c: usize) -> bool {
        if c >= RACERS || self.stacks[c] >= TICKETS.len() { return false; }
        let v = TICKETS[self.stacks[c]];
        self.stacks[c] += 1;
        self.bets[i].push((c, v));
        self.say(format!("🎫 {} bertaruh {} untuk kambing {}", self.nm(i), v, NAMES[c]));
        self.next_turn();
        true
    }
    fn tile(&mut self, i: usize, at: i32, cheer: bool) -> bool {
        if !self.race.tile_ok(at, i) { return false; }
        self.race.tiles.retain(|t| t.2 != i);
        self.race.tiles.push((at, cheer, i));
        self.say(format!("{} {} memasang penonton {} di petak {at}", if cheer { "📣" } else { "👎" }, self.nm(i), if cheer { "bersorak (+1)" } else { "mencemooh (-1)" }));
        self.next_turn();
        true
    }
    fn final_bet(&mut self, i: usize, c: usize, win: bool) -> bool {
        if c >= RACERS || !self.cards[i][c] { return false; }
        self.cards[i][c] = false;
        if win { self.win_pile.push((i, c)) } else { self.lose_pile.push((i, c)) }
        self.say(format!("🃏 {} menaruh kartu tebakan {} akhir (tertutup)", self.nm(i), if win { "juara" } else { "juru kunci" }));
        self.next_turn();
        true
    }
    fn partner_with(&mut self, i: usize, j: usize) -> bool {
        if !self.duo() || i == j || j >= self.ps.len() || self.partner[i].is_some() || self.partner[j].is_some() { return false; }
        self.partner[i] = Some(j);
        self.partner[j] = Some(i);
        self.say(format!("🤝 {} bermitra dengan {} untuk etape ini", self.nm(i), self.nm(j)));
        self.next_turn();
        true
    }
    fn roll(&mut self, i: usize) {
        self.pyr[i] += 1;
        let d = self.shaker.remove(fastrand::usize(..self.shaker.len()));
        let n = fastrand::i32(1..=3);
        let (c, grey) = match d {
            Die::Color(c) => (c, None),
            Die::Grey => { let col = if fastrand::bool() { BLACK } else { WHITE }; (self.race.crazy_pick(col), Some(col)) }
        };
        let st = self.race.walk(c, n);
        self.out.push((d, n, c, grey));
        let mut msg = format!("🎲 {} mengocok bumbung: {} {n}", self.nm(i), match grey { Some(g) => format!("dadu abu {}", NAMES[g].to_lowercase()), None => format!("dadu {}", NAMES[c].to_lowercase()) });
        if grey.is_some_and(|g| g != c) { msg += &format!(", tapi kambing {} yang wajib bergerak", NAMES[c].to_lowercase()); }
        self.say(msg);
        if let Some((o, cheer)) = st.tile {
            self.money[o] += 1;
            self.say(format!("{} Kambing mendarat di penonton {} (+1 koin), lalu {}", if cheer { "📣" } else { "👎" }, self.nm(o), if cheer { "maju 1 petak" } else { "mundur 1 petak ke bawah tumpukan" }));
        }
        self.last = Some(json!({"die": match d { Die::Color(c) => json!(c), Die::Grey => json!("grey") }, "grey": grey, "n": n, "who": c, "by": self.ps[i].id}));
        if st.over { self.say("🏁 Satu kambing melewati garis finis! Balapan selesai.".into()); }
        self.over_pending = st.over;
        if self.show_ms > 0 { self.set(Ph::Show, self.show_ms) } else { self.resolve() }
    }

    // ---------- skor ----------
    fn pay(&mut self, i: usize, d: i64) { self.money[i] = (self.money[i] + d).max(0); }

    fn score_leg(&mut self) -> Value {
        let r = self.race.rank();
        let n = self.ps.len();
        let reward = |c: usize, v: i64| if c == r[0] { v } else if c == r[1] { 1 } else { -1 };
        // semua tiket tiap pemain (taruhan & bumbung) dengan hadiahnya, untuk kemitraan
        let own: Vec<Vec<i64>> = (0..n).map(|i| self.bets[i].iter().map(|&(c, v)| reward(c, v)).chain(std::iter::repeat_n(1, self.pyr[i] as usize)).collect()).collect();
        let mut rows = vec![];
        for i in 0..n {
            let base: i64 = own[i].iter().sum();
            // mitra: boleh menyalin satu hadiah tiket mitra (dipilih yang terbaik, tidak wajib kalau semuanya rugi)
            let copy = self.partner[i].and_then(|j| own[j].iter().copied().max()).filter(|&x| x > 0).unwrap_or(0);
            let before = self.money[i];
            self.pay(i, base + copy);
            rows.push(json!({"id": self.ps[i].id, "bets": self.bets[i], "pyr": self.pyr[i], "copy": copy, "delta": self.money[i] - before}));
        }
        let res = json!({"leg": self.leg, "first": r[0], "second": r[1], "rows": rows});
        // bersih-bersih untuk etape berikutnya
        for b in &mut self.bets { b.clear(); }
        self.stacks = [0; RACERS];
        self.pyr = vec![0; n];
        self.race.tiles.clear();
        self.partner = vec![None; n];
        self.refill();
        res
    }

    fn score_final(&mut self) -> Value {
        let r = self.race.rank();
        let (w, l) = (r[0], r[RACERS - 1]);
        let mut out = vec![];
        for (pile, target, kind) in [(self.win_pile.clone(), w, "win"), (self.lose_pile.clone(), l, "lose")] {
            let mut k = 0;
            for (i, c) in pile {
                let d = if c == target { k += 1; *FINAL_PAY.get(k - 1).unwrap_or(&1) } else { -1 };
                let before = self.money[i];
                self.pay(i, d);
                out.push(json!({"kind": kind, "id": self.ps[i].id, "c": c, "delta": self.money[i] - before}));
            }
        }
        json!({"winner": w, "loser": l, "cards": out})
    }

    /// setelah jeda dadu: lanjut giliran / hitung etape / selesai
    fn resolve(&mut self) {
        let last = self.cur;
        if self.over_pending || self.shaker.len() <= 1 {
            let res = self.score_leg();
            let r = self.race.rank();
            self.say(format!("📊 Etape {} selesai: juara etape {}, kedua {}", self.leg, NAMES[r[0]], NAMES[r[1]]));
            self.leg_res = Some(res);
            if self.over_pending {
                self.final_res = Some(self.score_final());
                let best = *self.money.iter().max().unwrap();
                let w: Vec<String> = (0..self.ps.len()).filter(|&i| self.money[i] == best).map(|i| self.nm(i)).collect();
                self.say(format!("🏆 {} menang dengan {best} koin!", w.join(" & ")));
                self.ph = Ph::Over;
                self.until = None;
                self.seq += 1;
                return;
            }
            // pemain di kiri yang mengambil tiket bumbung terakhir memulai etape berikutnya
            self.cur = (last + 1) % self.ps.len();
            self.leg += 1;
            if self.leg_ms > 0 { self.set(Ph::Leg, self.leg_ms) } else { self.set(Ph::Turn, self.turn_ms) }
            return;
        }
        self.next_turn();
    }
}

// ---------- bot: simulasi Monte Carlo dari posisi yang terlihat semua orang ----------
struct Odds {
    leg: [[f64; 2]; RACERS], // peluang juara 1 / 2 etape ini
    land: [f64; 17],         // rata-rata unit yang mendarat per petak sampai etape selesai
    win: [f64; RACERS],      // peluang juara / juru kunci akhir balapan
    lose: [f64; RACERS],
}

impl Goat {
    fn sim_roll(race: &mut Race, shaker: &mut Vec<Die>) -> Step {
        let d = shaker.remove(fastrand::usize(..shaker.len()));
        let n = fastrand::i32(1..=3);
        let c = match d { Die::Color(c) => c, Die::Grey => race.crazy_pick(if fastrand::bool() { BLACK } else { WHITE }) };
        race.walk(c, n)
    }
    fn odds(&self, sims: usize) -> Odds {
        let mut o = Odds { leg: [[0.0; 2]; RACERS], land: [0.0; 17], win: [0.0; RACERS], lose: [0.0; RACERS] };
        let f = 1.0 / sims as f64;
        for _ in 0..sims {
            let mut race = self.race.clone();
            let mut sh = self.shaker.clone();
            let mut over = false;
            while sh.len() > 1 && !over {
                let st = Self::sim_roll(&mut race, &mut sh);
                let at = race.pos[st.who];
                if (1..=TRACK).contains(&at) { o.land[at as usize] += f; }
                over = st.over;
            }
            let r = race.rank();
            o.leg[r[0]][0] += f;
            o.leg[r[1]][1] += f;
            // lanjutkan sampai finis untuk tebakan akhir (dibatasi supaya pasti berhenti)
            race.tiles.clear();
            let mut legs = 0;
            while !over && legs < 12 {
                let mut sh: Vec<Die> = (0..RACERS).map(Die::Color).chain([Die::Grey]).collect();
                while sh.len() > 1 && !over { over = Self::sim_roll(&mut race, &mut sh).over; }
                legs += 1;
            }
            let r = race.rank();
            o.win[r[0]] += f;
            o.lose[r[RACERS - 1]] += f;
        }
        o
    }
    fn bet_ev(o: &Odds, c: usize, v: i64) -> f64 {
        let [p1, p2] = o.leg[c];
        p1 * v as f64 + p2 - (1.0 - p1 - p2)
    }
    fn rate_bot(&self, i: usize, level: u8) -> Value {
        let roll = json!({"a": "roll"});
        let open: Vec<usize> = (0..RACERS).filter(|&c| self.stacks[c] < TICKETS.len()).collect();
        if level <= 1 {
            return if fastrand::u8(..10) < 5 || open.is_empty() { roll } else { json!({"a": "bet", "c": open[fastrand::usize(..open.len())]}) };
        }
        let o = self.odds(if level >= 3 { 400 } else { 150 });
        let mut best = (1.0, roll); // tiket bumbung = +1 pasti
        for &c in &open {
            let ev = Self::bet_ev(&o, c, TICKETS[self.stacks[c]]);
            if ev > best.0 { best = (ev, json!({"a": "bet", "c": c})); }
        }
        if level >= 3 {
            // ubin penonton: perkiraan berapa kali kambing mendarat di sana
            if self.race.tiles.iter().all(|t| t.2 != i) {
                for at in 2..=TRACK {
                    if !self.race.tile_ok(at, i) { continue; }
                    let ev = o.land[at as usize] * 0.9;
                    if ev > best.0 { best = (ev, json!({"a": "tile", "at": at, "cheer": fastrand::bool()})); }
                }
            }
            // tebakan akhir menjelang finis: yang lebih dulu menaruh kartu benar dapat lebih banyak
            if (0..RACERS).map(|c| self.race.pos[c]).max().unwrap_or(0) >= 10 {
                for c in (0..RACERS).filter(|&c| self.cards[i][c]) {
                    let ev = o.win[c] * FINAL_PAY[self.win_pile.len().min(3)] as f64 - (1.0 - o.win[c]);
                    if ev > best.0 { best = (ev, json!({"a": "final", "c": c, "win": true})); }
                    let ev = o.lose[c] * FINAL_PAY[self.lose_pile.len().min(3)] as f64 - (1.0 - o.lose[c]);
                    if ev > best.0 { best = (ev, json!({"a": "final", "c": c, "win": false})); }
                }
            }
            // kemitraan: salin tiket terbaik pemain lain yang sudah punya taruhan bagus
            if self.duo() && self.partner[i].is_none() {
                for j in (0..self.ps.len()).filter(|&j| j != i && self.partner[j].is_none()) {
                    let ev = self.bets[j].iter().map(|&(c, v)| Self::bet_ev(&o, c, v)).fold(0.0, f64::max) * 0.8;
                    if ev > best.0 { best = (ev, json!({"a": "partner", "id": self.ps[j].id})); }
                }
            }
        }
        best.1
    }
}

impl Game for Goat {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if self.ph != Ph::Turn || i != self.cur { return false; }
        let c = a["c"].as_u64().map_or(99, |x| x as usize);
        match a["a"].as_str() {
            Some("roll") => { self.roll(i); true }
            Some("bet") => self.bet(i, c),
            Some("tile") => self.tile(i, a["at"].as_i64().unwrap_or(0) as i32, a["cheer"].as_bool().unwrap_or(true)),
            Some("final") => self.final_bet(i, c, a["win"].as_bool().unwrap_or(true)),
            Some("partner") => match a["id"].as_u64().and_then(|id| self.idx(id as u32)) { Some(j) => self.partner_with(i, j), None => false },
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            // diam terlalu lama: otomatis ambil tiket bumbung
            Ph::Turn => { let i = self.cur; self.roll(i) }
            Ph::Show => self.resolve(),
            Ph::Leg => self.set(Ph::Turn, self.turn_ms),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, viewer: u32) -> Value {
        let me = self.idx(viewer);
        let over = self.ph == Ph::Over;
        // kartu tebakan akhir tertutup: warnanya hanya terlihat oleh pemiliknya sampai balapan selesai
        let pile = |p: &Vec<(usize, usize)>| p.iter().map(|&(i, c)| json!({"id": self.ps[i].id, "c": (over || Some(i) == me).then_some(c)})).collect::<Vec<_>>();
        json!({
            "phase": match self.ph { Ph::Turn => "turn", Ph::Show => "show", Ph::Leg => "leg", Ph::Over => "over" },
            "cur": self.ps[self.cur].id, "seq": self.seq, "leg": self.leg, "duo": self.duo(),
            "pos": self.race.pos, "h": self.race.h,
            "tiles": self.race.tiles.iter().map(|&(at, cheer, o)| json!({"at": at, "cheer": cheer, "id": self.ps[o].id})).collect::<Vec<_>>(),
            "spots": me.map(|i| (2..=TRACK).filter(|&at| self.race.tile_ok(at, i)).collect::<Vec<_>>()).unwrap_or_default(),
            "tickets": (0..RACERS).map(|c| TICKETS.get(self.stacks[c]).copied()).collect::<Vec<_>>(),
            "pyr_left": self.shaker.len() - 1,
            "out": self.out.iter().map(|&(d, n, c, grey)| json!({"die": match d { Die::Color(c) => json!(c), Die::Grey => json!("grey") }, "n": n, "who": c, "grey": grey})).collect::<Vec<_>>(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "money": self.money[i], "bets": self.bets[i], "pyr": self.pyr[i],
                "cards": self.cards[i].iter().filter(|&&x| x).count(),
                "partner": self.partner[i].map(|j| self.ps[j].id),
            })).collect::<Vec<_>>(),
            "mine": me.map(|i| self.cards[i]),
            "win_pile": pile(&self.win_pile), "lose_pile": pile(&self.lose_pile),
            "last": self.last, "leg_res": self.leg_res, "final_res": self.final_res,
            "rank": self.race.rank(),
            "log": self.log,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &self.money)}))
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        (self.ph == Ph::Turn && i == self.cur).then(|| self.rate_bot(i, level))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32) -> Goat {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Goat::new(ps, &json!({"show": 0, "legms": 0}))
    }
    fn race(stacks: &[(i32, &[usize])]) -> Race {
        let mut r = Race { pos: [99; 7], h: [0; 7], tiles: vec![] };
        for &(at, s) in stacks { for (k, &c) in s.iter().enumerate() { r.pos[c] = at; r.h[c] = k as u8; } }
        r
    }
    #[test]
    fn tumpukan_dan_peringkat() {
        // merah membawa kuning (di atasnya), biru di bawah merah tertinggal
        let mut r = race(&[(2, &[1, 0, 3]), (4, &[2]), (5, &[4]), (15, &[BLACK]), (16, &[WHITE])]);
        r.walk(0, 2);
        assert_eq!((r.pos[0], r.pos[3], r.pos[1]), (4, 4, 2));
        assert_eq!(r.stack(4), vec![2, 0, 3], "unit mendarat di atas");
        assert_eq!(r.rank(), vec![4, 3, 0, 2, 1]);
    }
    #[test]
    fn ubin_penonton() {
        // sorak: maju 1 lagi, di atas tumpukan; pemilik dicatat
        let mut r = race(&[(1, &[0]), (4, &[1])]);
        r.tiles.push((3, true, 2));
        let st = r.walk(0, 2);
        assert_eq!(st.tile, Some((2, true)));
        assert_eq!(r.stack(4), vec![1, 0]);
        // cemooh: mundur 1, masuk ke bawah tumpukan
        let mut r = race(&[(1, &[0]), (2, &[1])]);
        r.tiles.push((3, false, 0));
        r.walk(0, 2);
        assert_eq!(r.stack(2), vec![0, 1]);
        // kambing gila: arah efeknya kebalikan (sorak = mundur lagi)
        let mut r = race(&[(10, &[BLACK])]);
        r.tiles.push((8, true, 0));
        r.walk(BLACK, 2);
        assert_eq!(r.pos[BLACK], 7);
        // penempatan: bukan petak 1, petak kosong, tidak bersebelahan ubin orang lain (ubin sendiri boleh dipindah)
        let mut r = race(&[(5, &[0])]);
        r.tiles.push((8, true, 1));
        assert!(!r.tile_ok(1, 0) && !r.tile_ok(5, 0) && !r.tile_ok(7, 0) && !r.tile_ok(9, 0) && !r.tile_ok(8, 0));
        assert!(r.tile_ok(10, 0) && r.tile_ok(9, 1) && r.tile_ok(2, 0));
        assert!(!r.tile_ok(8, 1), "ubin sendiri hanya bisa dipindah ke petak lain");
        // cemooh setelah maju 1: memantul ke petak asal dan masuk ke bawah tumpukan di sana
        let mut r = race(&[(3, &[1, 0]), (9, &[BLACK])]);
        r.tiles.push((4, false, 2));
        r.walk(0, 1);
        assert_eq!((r.stack(3), r.h[1], r.h[0]), (vec![0, 1], 1, 0));
        let mut r = race(&[(3, &[0])]);
        r.tiles.push((4, false, 2));
        r.walk(0, 1);
        assert_eq!((r.pos[0], r.h[0]), (3, 0));
        let mut r = race(&[(9, &[2, WHITE])]);
        r.tiles.push((8, false, 2));
        r.walk(WHITE, 1);
        assert_eq!(r.stack(9), vec![WHITE, 2]);
    }
    #[test]
    fn kambing_gila() {
        // dadu putih, tapi hanya hitam yang membawa kambing balap -> hitam bergerak
        let r = race(&[(10, &[BLACK, 0]), (14, &[WHITE])]);
        assert_eq!(r.crazy_pick(WHITE), BLACK);
        // putih tepat di atas hitam -> putih yang bergerak walau dadu hitam
        let r = race(&[(14, &[BLACK, WHITE])]);
        assert_eq!(r.crazy_pick(BLACK), WHITE);
        // merah di antara keduanya: hanya hitam yang membawa kambing balap -> hitam
        let r = race(&[(14, &[BLACK, 0, WHITE])]);
        assert_eq!(r.crazy_pick(WHITE), BLACK);
        // dua-duanya membawa kambing balap: ikut warna dadu
        let r = race(&[(14, &[BLACK, 0]), (12, &[WHITE, 1])]);
        assert_eq!(r.crazy_pick(WHITE), WHITE);
        // kambing gila mundur membawa merah melewati garis finis -> balapan selesai, merah jadi juru kunci
        let mut r = race(&[(2, &[BLACK, 0]), (5, &[1, 2, 3, 4])]);
        let st = r.walk(BLACK, 3);
        assert!(st.over);
        assert_eq!(*r.rank().last().unwrap(), 0);
    }
    #[test]
    fn skor_etape_dan_akhir() {
        let mut g = game(3);
        // urutan: merah, biru, hijau, ungu, kuning
        g.race = race(&[(6, &[1, 0]), (3, &[2]), (2, &[3, 4]), (14, &[BLACK]), (16, &[WHITE])]);
        g.money = vec![3, 3, 0];
        g.bets = vec![vec![(0, 5), (1, 3)], vec![(2, 2)], vec![(4, 5)]];
        g.pyr = vec![1, 0, 2];
        g.score_leg();
        assert_eq!(g.money, vec![3 + 5 + 1 + 1, 3 - 1, 0 - 1 + 2]);
        // tebakan akhir: juara merah, juru kunci kuning
        g.win_pile = vec![(1, 0), (0, 2), (2, 0)];
        g.lose_pile = vec![(2, 3)];
        g.money = vec![10, 10, 10];
        g.score_final();
        assert_eq!(g.money, vec![9, 18, 10 + 5 + 8]);
        // uang tidak bisa di bawah 0
        g.money = vec![0, 0, 0];
        g.bets = vec![vec![(3, 5)], vec![], vec![]];
        g.score_leg();
        assert_eq!(g.money[0], 0);
    }
    #[test]
    fn kemitraan_dan_etape() {
        let mut g = game(6);
        g.race = race(&[(6, &[0]), (5, &[1]), (3, &[2, 3, 4]), (14, &[BLACK]), (16, &[WHITE])]);
        g.bets[1] = vec![(0, 5)];
        assert!(g.partner_with(0, 1));
        assert!(!g.partner_with(2, 1), "sudah bermitra");
        g.score_leg();
        assert_eq!(g.money[0], 3 + 5, "menyalin tiket terbaik mitra");
        assert_eq!(g.money[1], 3 + 5);
        assert!(g.partner.iter().all(|p| p.is_none()) && g.shaker.len() == 6 && g.stacks == [0; RACERS]);
        assert!(!game(5).partner_with(0, 1), "kemitraan hanya 6+ pemain");
    }
    #[test]
    fn etape_selesai_setelah_lima_dadu() {
        let mut g = game(3);
        for k in 0..5 {
            assert_eq!(g.leg, 1, "lemparan {k}");
            if g.ph == Ph::Over { return; }
            let id = g.ps[g.cur].id;
            assert!(g.action(id, false, &json!({"a": "roll"}), &mut vec![]));
        }
        if g.ph != Ph::Over { assert_eq!((g.leg, g.shaker.len(), g.cur), (2, 6, 5 % 3)); }
    }
    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level) in [(3, 1), (5, 2), (8, 3), (6, 3)] {
            let mut g = game(n);
            let mut steps = 0;
            while g.result().is_none() {
                let id = g.ps[g.cur].id;
                let a = g.bot(id, level).expect("giliran bot selalu punya aksi");
                assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
                steps += 1;
                assert!(steps < 5_000, "game harus selesai");
            }
            assert!(g.money.iter().all(|&m| m >= 0));
        }
    }
}
