//! "Awas Dijarah!": tiap ronde semua pemain diam-diam & serentak memilih satu aksi:
//! - lompat ke pulau harta: sendirian = semua koinnya masuk ke koin terbuka; 2+ pemain = bentrok, semua dapat 0,
//!   koin tetap di pulau dan menumpuk ke ronde berikutnya
//! - rampok markas lawan (yang punya koin terbuka): lawan pergi = semua koin terbukanya dicuri;
//!   lawan bertahan = kena bom jebakan, pulang dengan 0; 2+ perampok di markas yang sama = bentrok
//! - bertahan di markas sendiri: semua koin terbuka masuk brankas (aman permanen) + pasang bom jebakan
//! Semua dihitung dari kondisi awal ronde (saling rampok = saling tukar). Waktu habis = bertahan.
//! Skor akhir = brankas + koin terbuka. Pulau harta = round(0.7 x pemain), selalu lebih sedikit dari pemain.
use super::*;

#[derive(Clone, Copy, PartialEq, Debug)]
enum T { Spot(usize), Base(usize) } // Base(i) = markas pemain i (markas sendiri = bertahan)

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Intro, Pick, Act, Over }

pub struct Jarah {
    ps: Vec<P>,
    spots: Vec<i64>,
    added: Vec<i64>,
    open: Vec<i64>,
    safe: Vec<i64>,
    delta: Vec<i64>,
    pick: Vec<Option<T>>,
    moves: Vec<Value>,
    log: Vec<String>,
    round: u32,
    rounds: u32,
    pick_ms: u64,
    intro_ms: u64,
    act_ms: u64,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    seq: u64,
}

const K: i64 = 1000;

impl Jarah {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let m = ((n as f64 * 0.7).round() as usize).clamp(2, 6);
        let auto_rounds = match n { 0..=3 => 8, 4..=6 => 9, _ => 10 };
        let auto_pick = match n { 0..=3 => 10, 4 | 5 => 12, 6 => 13, 7 => 14, _ => 15 };
        let mut g = Jarah {
            spots: vec![0; m], added: vec![0; m], open: vec![0; n], safe: vec![0; n], delta: vec![0; n],
            pick: vec![None; n], moves: vec![], log: vec![], round: 0,
            rounds: num(s, "rounds", auto_rounds, 3, 15) as u32,
            pick_ms: num(s, "pick", auto_pick, 5, 60) * 1000,
            // jeda animasi (bisa 0 untuk pengujian)
            intro_ms: num(s, "intro", 2200, 0, 5000),
            act_ms: num(s, "act", 6500, 0, 10000),
            ph: Ph::Intro, until: None, total: 0, seq: 0, ps,
        };
        g.next_round();
        g
    }

    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); self.seq += 1; }

    /// koin baru per pulau: kelipatan 1.000, makin besar menjelang akhir, selalu timpang (ada umpan & jackpot)
    fn inject(&mut self) {
        let n = self.ps.len();
        let stage = if self.round <= self.rounds / 3 { 0 } else if self.round <= self.rounds * 2 / 3 { 1 } else { 2 };
        let r: [(i64, i64); 3] = match n {
            0..=3 => [(2, 4), (3, 5), (4, 7)],
            4 | 5 => [(2, 4), (3, 5), (4, 9)],
            6 => [(2, 5), (3, 6), (5, 9)],
            7 => [(2, 5), (3, 6), (5, 10)],
            _ => [(2, 5), (4, 7), (5, 10)],
        };
        let (lo, hi) = r[stage];
        let mut add: Vec<i64> = self.spots.iter().map(|_| fastrand::i64(lo..=hi)).collect();
        let (mx, mn) = (*add.iter().max().unwrap(), *add.iter().min().unwrap());
        if mx * 2 < mn * 3 {
            let a = fastrand::usize(..add.len());
            let mut b = fastrand::usize(..add.len() - 1);
            if b >= a { b += 1; }
            add[a] = hi;
            add[b] = lo;
        }
        for (k, a) in add.iter().enumerate() { self.spots[k] += a * K; self.added[k] = a * K; }
    }

    fn next_round(&mut self) {
        self.round += 1;
        self.inject();
        self.pick = vec![None; self.ps.len()];
        self.set(Ph::Intro, self.intro_ms);
    }

    fn valid(&self, i: usize, t: T) -> bool {
        match t {
            T::Spot(k) => k < self.spots.len(),
            T::Base(j) => j == i || (j < self.ps.len() && self.open[j] > 0),
        }
    }

    fn resolve(&mut self) {
        let n = self.ps.len();
        let open0 = self.open.clone();
        let ch: Vec<T> = (0..n).map(|i| self.pick[i].unwrap_or(T::Base(i))).collect();
        let defends = |i: usize| ch[i] == T::Base(i);
        let (mut gain, mut lost) = (vec![0i64; n], vec![0i64; n]);
        let mut res: Vec<(&str, i64)> = vec![("", 0); n];
        let mut log = vec![];
        let name = |i: usize| self.ps[i].name.clone();
        for k in 0..self.spots.len() {
            let who: Vec<usize> = (0..n).filter(|&i| ch[i] == T::Spot(k)).collect();
            match who.len() {
                0 => {}
                1 => {
                    let i = who[0];
                    gain[i] += self.spots[k];
                    res[i] = ("win", self.spots[k]);
                    log.push(format!("{} mengambil {} koin dari pulau {}", name(i), fmt(self.spots[k]), k + 1));
                    self.spots[k] = 0;
                }
                _ => {
                    for &i in &who { res[i] = ("clash", self.spots[k]); }
                    log.push(format!("{} bentrok di pulau {}, tidak ada yang dapat", who.iter().map(|&i| name(i)).collect::<Vec<_>>().join(" & "), k + 1));
                }
            }
        }
        for j in 0..n {
            let who: Vec<usize> = (0..n).filter(|&i| i != j && ch[i] == T::Base(j)).collect();
            if who.is_empty() { continue; }
            let names = who.iter().map(|&i| name(i)).collect::<Vec<_>>().join(" & ");
            if defends(j) {
                for &i in &who { res[i] = ("bomb", 0); }
                log.push(format!("{names} merampok markas {} dan kena bom jebakan!", name(j)));
            } else if who.len() == 1 {
                let i = who[0];
                gain[i] += open0[j];
                lost[j] += open0[j];
                res[i] = ("steal", open0[j]);
                log.push(format!("{} mencuri {} koin dari markas {}", name(i), fmt(open0[j]), name(j)));
            } else {
                for &i in &who { res[i] = ("clash", open0[j]); }
                log.push(format!("{names} bentrok di markas {}, koinnya selamat", name(j)));
            }
        }
        for i in 0..n {
            if defends(i) {
                self.safe[i] += open0[i];
                self.open[i] = 0;
                res[i] = ("defend", open0[i]);
                if open0[i] > 0 { log.push(format!("{} mengamankan {} koin ke brankas", name(i), fmt(open0[i]))); }
            } else {
                self.open[i] = open0[i] - lost[i] + gain[i];
            }
            self.delta[i] = gain[i] - lost[i];
        }
        self.moves = (0..n).map(|i| json!({
            "id": self.ps[i].id,
            "to": match ch[i] { T::Spot(k) => json!({"spot": k}), T::Base(j) => json!({"base": self.ps[j].id}) },
            "r": res[i].0, "amt": res[i].1, "lost": lost[i], "afk": self.pick[i].is_none(),
        })).collect();
        if log.is_empty() { log.push("Semua pemain bertahan di markas".into()); }
        self.log = log;
        self.set(Ph::Act, self.act_ms);
    }

    fn rate_bot(&self, i: usize, level: u8) -> T {
        let n = self.ps.len();
        let lv = level.clamp(1, 3) as usize - 1;
        let others = (n - 1) as f64;
        let mut opts: Vec<(T, f64)> = vec![];
        let sum: i64 = self.spots.iter().sum::<i64>().max(1);
        for (k, &v) in self.spots.iter().enumerate() {
            // makin besar pulau, makin banyak yang mengincar
            let c = others * 0.75 * v as f64 / sum as f64;
            let alone = if lv == 0 { 0.7 } else { (-c).exp() };
            opts.push((T::Spot(k), v as f64 * alone));
        }
        let max_open = *self.open.iter().max().unwrap_or(&0) as f64;
        let avg_spot = sum as f64 / self.spots.len() as f64;
        for j in (0..n).filter(|&j| j != i && self.open[j] > 0) {
            let o = self.open[j] as f64;
            // pemegang koin terbuka besar cenderung bertahan
            let pdef = [0.2, 0.35, if o > avg_spot * 1.5 { 0.6 } else { 0.3 }][lv];
            let rivals = (-(others - 1.0) * 0.2 * o / max_open.max(1.0)).exp();
            opts.push((T::Base(j), o * (1.0 - pdef) * rivals));
        }
        let mine = self.open[i] as f64;
        let biggest = mine > 0.0 && mine >= max_open;
        let raided = [0.25, (0.12 * others).min(0.7), if biggest { (0.25 * others).min(0.85) } else { (0.12 * others).min(0.6) }][lv];
        opts.push((T::Base(i), (mine * raided).max(1.0)));
        if lv == 0 && fastrand::f64() < 0.25 { return opts[fastrand::usize(..opts.len())].0; }
        let noise = [0.6, 0.3, 0.12][lv];
        opts.into_iter()
            .map(|(t, v)| (t, v * (1.0 + noise * (fastrand::f64() * 2.0 - 1.0))))
            .max_by(|a, b| a.1.total_cmp(&b.1)).unwrap().0
    }
}

/// 12000 -> "12.000"
fn fmt(v: i64) -> String {
    let s = v.abs().to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 { out.push('.'); }
        out.push(c);
    }
    if v < 0 { format!("-{out}") } else { out }
}

impl Game for Jarah {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if self.ph != Ph::Pick || self.pick[i].is_some() || a["a"] != "go" { return false; }
        let t = if let Some(k) = a["spot"].as_u64() { T::Spot(k as usize) } else {
            let Some(j) = a["base"].as_u64().and_then(|b| self.idx(b as u32)) else { return false };
            T::Base(j)
        };
        if !self.valid(i, t) { return false; }
        self.pick[i] = Some(t); // sekali pilih langsung terkunci
        self.seq += 1;
        if self.pick.iter().all(Option::is_some) { self.resolve(); }
        true
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Intro => self.set(Ph::Pick, self.pick_ms),
            Ph::Pick => self.resolve(),
            Ph::Act => {
                if self.round >= self.rounds { self.ph = Ph::Over; self.until = None; self.seq += 1; } else { self.next_round(); }
            }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.idx(me);
        json!({
            "phase": match self.ph { Ph::Intro => "intro", Ph::Pick => "pick", Ph::Act => "act", Ph::Over => "over" },
            "round": self.round, "rounds": self.rounds,
            "spots": self.spots.iter().zip(&self.added).map(|(v, a)| json!({"v": v, "add": a})).collect::<Vec<_>>(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "open": self.open[i], "safe": self.safe[i], "delta": self.delta[i],
                "locked": self.pick[i].is_some(),
            })).collect::<Vec<_>>(),
            // pilihan orang lain rahasia sampai fase aksi
            "mine": mi.and_then(|i| self.pick[i]).map(|t| match t { T::Spot(k) => json!({"spot": k}), T::Base(j) => json!({"base": self.ps[j].id}) }),
            "moves": if matches!(self.ph, Ph::Act | Ph::Over) { json!(self.moves) } else { json!([]) },
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| {
            // skor party dalam ribuan koin, supaya sebanding dengan game lain
            let pts: Vec<i64> = (0..self.ps.len()).map(|i| (self.safe[i] + self.open[i]) / K).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        if self.ph != Ph::Pick || self.pick[i].is_some() { return None; }
        Some(match self.rate_bot(i, level) {
            T::Spot(k) => json!({"a": "go", "spot": k}),
            T::Base(j) => json!({"a": "go", "base": self.ps[j].id}),
        })
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn game(n: u32) -> Jarah {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Jarah::new(ps, &json!({"intro": 0, "act": 0}));
        g.tick(&mut vec![]); // intro -> pilih
        assert_eq!(g.ph, Ph::Pick);
        g
    }
    fn go(g: &mut Jarah, id: u32, a: Value) -> bool {
        let mut a = a;
        a["a"] = json!("go");
        g.action(id, false, &a, &mut vec![])
    }

    #[test]
    fn skala_pulau() {
        for (n, m, r) in [(3, 2, 8), (4, 3, 9), (5, 4, 9), (6, 4, 9), (7, 5, 10), (8, 6, 10)] {
            let g = game(n);
            assert_eq!((g.spots.len(), g.rounds), (m, r), "{n} pemain");
            let (mx, mn) = (*g.added.iter().max().unwrap(), *g.added.iter().min().unwrap());
            assert!(mx * 2 >= mn * 3 && mn >= K && g.added.iter().all(|a| a % K == 0), "pulau harus timpang: {:?}", g.added);
        }
    }

    #[test]
    fn aturan() {
        let mut g = game(4);
        g.spots = vec![2000, 3000, 9000];
        // p1 sendirian di pulau 0; p2 & p3 bentrok di pulau 2; p4 bertahan
        assert!(go(&mut g, 1, json!({"spot": 0})));
        assert!(!go(&mut g, 1, json!({"spot": 1})), "pilihan langsung terkunci");
        assert!(!go(&mut g, 2, json!({"base": 4})), "markas tanpa koin terbuka tidak bisa dirampok");
        go(&mut g, 2, json!({"spot": 2}));
        go(&mut g, 3, json!({"spot": 2}));
        go(&mut g, 4, json!({"base": 4}));
        assert_eq!(g.ph, Ph::Act, "semua sudah memilih -> langsung dibuka");
        assert_eq!(g.open, vec![2000, 0, 0, 0]);
        assert_eq!(g.spots[2], 9000, "koin pulau yang direbutkan tetap");
        assert_eq!(g.spots[0], 0);
        g.tick(&mut vec![]);
        g.tick(&mut vec![]);
        // ronde 2
        g.open = vec![5000, 4000, 7000, 0];
        let s0 = g.spots[0];
        go(&mut g, 2, json!({"base": 1})); // p1 pergi -> dicuri
        go(&mut g, 1, json!({"spot": 0})); // p1 tetap dapat jarahan barunya
        go(&mut g, 4, json!({"base": 3})); // p3 bertahan -> bom
        go(&mut g, 3, json!({"base": 3}));
        assert_eq!(g.open, vec![s0, 9000, 0, 0]);
        assert_eq!(g.safe[2], 7000, "bertahan = koin terbuka masuk brankas");
        assert_eq!(g.delta[0], s0 - 5000);
        let r: Vec<&str> = g.moves.iter().map(|m| m["r"].as_str().unwrap()).collect();
        assert_eq!(r, vec!["win", "steal", "defend", "bomb"]);
    }

    #[test]
    fn saling_rampok_dan_bentrok_markas() {
        let mut g = game(4);
        g.open = vec![1000, 2000, 3000, 0];
        go(&mut g, 1, json!({"base": 2}));
        go(&mut g, 2, json!({"base": 1}));
        go(&mut g, 3, json!({"base": 1}));
        // p4 waktu habis -> bertahan
        g.tick(&mut vec![]);
        // p1 diserang 2 orang -> bentrok, koin p1 selamat; p1 mencuri koin p2 (p2 pergi)
        assert_eq!(g.open, vec![1000 + 2000, 0, 3000, 0]);
        assert_eq!(g.moves[3]["afk"], true);
        assert_eq!(g.moves[3]["r"], "defend");
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level) in [(3, 1), (5, 2), (8, 3)] {
            let mut g = game(n);
            let mut injected: i64 = g.added.iter().sum();
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 10_000);
                if g.ph == Ph::Pick {
                    for id in 1..=n { if let Some(a) = g.bot(id, level) { assert!(g.action(id, false, &a, &mut vec![]), "aksi bot sah: {a}"); } }
                } else {
                    let r = g.round;
                    g.tick(&mut vec![]);
                    if g.round != r { injected += g.added.iter().sum::<i64>(); }
                }
                let held: i64 = g.spots.iter().sum::<i64>() + g.open.iter().sum::<i64>() + g.safe.iter().sum::<i64>();
                assert_eq!(held, injected, "koin tidak boleh muncul/hilang");
            }
            assert_eq!(g.round, g.rounds);
        }
    }
}
