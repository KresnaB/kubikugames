//! "Sudoku Balap": semua pemain mengerjakan puzzle 9x9 yang sama bersamaan, tiap orang di papannya sendiri.
//! Mode balap: tiap kotak yang benar diberi poin menurut urutan (1. +10, 2. +6, 3. +3, sisanya +1).
//! Salah isi = -5 dan kotak itu terkunci untukmu (jawabannya dibuka tanpa poin). Game selesai saat ada yang
//! menghabiskan papannya atau waktu habis; poin terbanyak menang.
//! Mode hardcore: tanpa poin dan tanpa tanda salah; yang pertama mengisi papan dengan benar menang.
//! Puzzle selalu punya tepat satu solusi; tingkat kesulitan = jumlah angka awal.
use super::*;
use std::collections::{HashMap, VecDeque};

const PTS: [i64; 4] = [10, 6, 3, 1];
const WRONG: i64 = 5;
const GIVENS: [usize; 3] = [38, 30, 25];

type Grid = [u8; 81];

fn peers_ok(g: &Grid, i: usize, d: u8) -> bool {
    let (r, c) = (i / 9, i % 9);
    let (br, bc) = (r / 3 * 3, c / 3 * 3);
    (0..9).all(|k| g[r * 9 + k] != d && g[k * 9 + c] != d && g[(br + k / 3) * 9 + bc + k % 3] != d)
}

/// kandidat kotak kosong sebagai bitmask (bit d = angka d masih mungkin)
fn cands(g: &Grid, i: usize) -> u16 {
    (1..=9u8).filter(|&d| peers_ok(g, i, d)).fold(0, |m, d| m | 1 << d)
}

/// jumlah solusi (berhenti di `limit`); `rand` mengacak urutan angka untuk membuat papan penuh
fn search(g: &mut Grid, limit: usize, rand: bool) -> usize {
    // kotak kosong dengan kandidat paling sedikit dulu
    let mut best: Option<(usize, u16)> = None;
    for i in 0..81 {
        if g[i] != 0 { continue; }
        let m = cands(g, i);
        if m == 0 { return 0; }
        if best.is_none_or(|(_, b)| m.count_ones() < b.count_ones()) { best = Some((i, m)); }
    }
    let Some((i, m)) = best else { return 1 };
    let mut ds: Vec<u8> = (1..=9).filter(|d| m & 1 << d != 0).collect();
    if rand { fastrand::shuffle(&mut ds); }
    let mut n = 0;
    for d in ds {
        g[i] = d;
        n += search(g, limit - n, rand);
        if n >= limit { break; }
    }
    if n == 0 || !rand { g[i] = 0; }
    n
}

/// (puzzle, solusi). Kotak dikosongkan satu per satu selama solusinya tetap tunggal.
fn generate(givens: usize) -> (Grid, Grid) {
    let mut sol = [0; 81];
    search(&mut sol, 1, true);
    let mut puz = sol;
    let mut order: Vec<usize> = (0..81).collect();
    fastrand::shuffle(&mut order);
    let mut left = 81;
    for i in order {
        if left <= givens { break; }
        let keep = puz[i];
        puz[i] = 0;
        let mut t = puz;
        if search(&mut t, 2, false) == 1 { left -= 1; } else { puz[i] = keep; }
    }
    (puz, sol)
}

pub struct Sudoku {
    ps: Vec<P>,
    sol: Grid,
    puz: Grid,
    hard: bool,
    diff: usize,
    cell: Vec<Grid>,       // isian tiap pemain (mode balap: hanya yang benar / dibuka karena terkunci)
    lock: Vec<[bool; 81]>, // mode balap: salah isi, kotak dikunci
    order: Vec<Vec<usize>>, // mode balap: urutan pemain yang menyelesaikan tiap kotak
    score: Vec<i64>,
    firsts: Vec<u32>,
    miss: Vec<u32>,
    winner: Option<usize>,
    over: bool,
    until: Option<Instant>,
    total: u64,
    pace: HashMap<u32, Instant>, // jeda berpikir bot (kecepatan menurut level & kesulitan)
    log: VecDeque<String>,
    seq: u64,
}

impl Sudoku {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let diff = match s["diff"].as_str() { Some("easy") => 0, Some("hard") => 2, _ => 1 };
        let (puz, sol) = generate(GIVENS[diff]);
        Self::with(ps, s, diff, puz, sol)
    }

    fn with(ps: Vec<P>, s: &Value, diff: usize, puz: Grid, sol: Grid) -> Self {
        let n = ps.len();
        let total = num(s, "time", 20, 3, 90) * 60_000;
        let mut g = Sudoku {
            ps, sol, puz, hard: s["mode"] == "hard", diff,
            cell: vec![puz; n], lock: vec![[false; 81]; n], order: vec![vec![]; 81],
            score: vec![0; n], firsts: vec![0; n], miss: vec![0; n],
            winner: None, over: false, until: after(total), total, pace: HashMap::new(), log: VecDeque::new(), seq: 0,
        };
        g.say(format!("Puzzle {} dimulai, {} kotak kosong", ["mudah", "sedang", "sulit"][diff], g.open_total()));
        g
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(20);
        self.seq += 1;
    }

    fn open_total(&self) -> usize { self.puz.iter().filter(|&&d| d == 0).count() }
    fn filled(&self, j: usize) -> usize { (0..81).filter(|&i| self.puz[i] == 0 && self.cell[j][i] != 0).count() }
    fn correct(&self, j: usize) -> usize { (0..81).filter(|&i| self.puz[i] == 0 && self.cell[j][i] == self.sol[i]).count() }

    fn finish(&mut self) {
        self.over = true;
        self.until = None;
        self.pace.clear();
        let msg = match self.winner {
            Some(w) if self.hard => format!("{} menyelesaikan puzzle paling dulu!", self.ps[w].name),
            Some(w) => format!("{} menghabiskan papannya, game selesai", self.ps[w].name),
            None => "Waktu habis!".into(),
        };
        self.say(msg);
    }

    /// angka akhir untuk peringkat: poin (balap) atau kotak benar + bonus juara (hardcore)
    fn final_pts(&self) -> Vec<i64> {
        (0..self.ps.len()).map(|j| if self.hard {
            self.correct(j) as i64 + if self.winner == Some(j) { 100 } else { 0 }
        } else { self.score[j] }).collect()
    }

    fn put(&mut self, j: usize, i: usize, d: u8, e: &mut Evs) -> bool {
        if i >= 81 || d > 9 || self.puz[i] != 0 { return false; }
        if self.hard {
            if self.cell[j][i] == d { return false; }
            self.cell[j][i] = d;
            if self.cell[j] == self.sol {
                self.winner = Some(j);
                self.finish();
            }
            return true;
        }
        if d == 0 || self.cell[j][i] != 0 { return false; }
        let id = self.ps[j].id;
        if d == self.sol[i] {
            let rank = self.order[i].len();
            let pts = PTS[rank.min(3)];
            self.order[i].push(j);
            self.score[j] += pts;
            if rank == 0 { self.firsts[j] += 1; }
            to(e, id, "solved", json!({"i": i, "pts": pts, "rank": rank + 1}));
        } else {
            self.miss[j] += 1;
            self.score[j] -= WRONG;
            self.lock[j][i] = true;
            to(e, id, "wrong", json!({"i": i, "pts": -WRONG}));
        }
        self.cell[j][i] = self.sol[i];
        if self.filled(j) == self.open_total() {
            self.winner = Some(j);
            self.finish();
        }
        true
    }

    fn bot_delay(&self, lv: u64) -> u64 {
        let base = match lv { 1 => 16_000.0, 3 => 6_000.0, _ => 10_000.0 };
        (base * [0.6, 1.0, 1.5][self.diff] * (0.5 + fastrand::f64())) as u64
    }
}

impl Game for Sudoku {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(j) = self.ps.iter().position(|p| p.id == from) else { return false };
        if self.over { return false; }
        let ok = match a["a"].as_str() {
            Some("put") => {
                let (Some(i), Some(d)) = (a["i"].as_u64(), a["d"].as_u64()) else { return false };
                self.put(j, i as usize, d.min(10) as u8, e)
            }
            Some("pace") => true,
            _ => false,
        };
        // hanya bot yang mengirim `lv`: jeda sebelum langkah berikutnya
        if let (true, false, Some(lv)) = (ok, self.over, a["lv"].as_u64()) {
            let ms = self.bot_delay(lv);
            self.pace.insert(from, Instant::now() + Duration::from_millis(ms));
        }
        ok
    }

    fn tick(&mut self, _e: &mut Evs) {
        if !self.over && self.until.is_some_and(|u| Instant::now() >= u) { self.finish(); }
        // selain itu: bangun untuk jadwal bot (room menjadwalkan ulang bot setelah tick)
    }

    fn deadline(&self) -> Option<Instant> {
        if self.over { return None; }
        let now = Instant::now();
        self.pace.values().filter(|&&t| t > now).copied().chain(self.until).min()
    }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        let open = self.open_total();
        let top = self.final_pts().into_iter().max().unwrap_or(0);
        let fin = self.final_pts();
        json!({
            "phase": if self.over { "over" } else { "play" },
            "mode": if self.hard { "hard" } else { "race" }, "diff": (["easy", "medium", "hard"][self.diff]),
            "given": self.puz.to_vec(),
            "mine": mi.map(|j| self.cell[j].to_vec()),
            "lock": mi.filter(|_| !self.hard).map(|j| (0..81).filter(|&i| self.lock[j][i]).collect::<Vec<_>>()),
            // id penyelesai pertama tiap kotak (warna di papan), tanpa angkanya
            "first": if self.hard { Value::Null } else { json!(self.order.iter().map(|o| o.first().map(|&j| self.ps[j].id)).collect::<Vec<_>>()) },
            "open": open,
            "players": self.ps.iter().enumerate().map(|(j, p)| json!({
                "id": p.id, "name": p.name, "score": self.score[j], "firsts": self.firsts[j], "miss": self.miss[j],
                "filled": self.filled(j),
                // posisi kotak yang sudah diselesaikan (1) / terkunci (2), tanpa angka. Hardcore: tidak dikirim.
                "mask": (!self.hard).then(|| (0..81).map(|i| if self.puz[i] != 0 || self.cell[j][i] == 0 { '0' } else if self.lock[j][i] { '2' } else { '1' }).collect::<String>()),
                "correct": self.over.then(|| self.correct(j)),
                "final": self.over.then_some(fin[j]),
            })).collect::<Vec<_>>(),
            "sol": self.over.then(|| self.sol.to_vec()),
            "winner": self.winner.map(|w| self.ps[w].id),
            "winners": if self.over { (0..self.ps.len()).filter(|&j| fin[j] == top).map(|j| self.ps[j].id).collect::<Vec<_>>() } else { vec![] },
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        self.over.then(|| json!({"scores": scores(&self.ps, &self.final_pts())}))
    }

    fn bots_together(&self) -> bool { true }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        if self.over { return None; }
        let j = self.ps.iter().position(|p| p.id == id)?;
        let lv = level as u64;
        match self.pace.get(&id) {
            None => return Some(json!({"a": "pace", "lv": lv})),
            Some(&t) if t > Instant::now() => return None,
            _ => {}
        }
        let g = &self.cell[j];
        let open: Vec<usize> = (0..81).filter(|&i| g[i] == 0).collect();
        if open.is_empty() {
            // hardcore: papan penuh tapi ada yang salah -> perbaiki satu
            let bad: Vec<usize> = (0..81).filter(|&i| g[i] != self.sol[i]).collect();
            let &i = bad.get(fastrand::usize(..bad.len().max(1)))?;
            return Some(json!({"a": "put", "i": i, "d": self.sol[i], "lv": lv}));
        }
        // kotak dengan kandidat paling sedikit (dari papannya sendiri) dikerjakan dulu, seperti manusia
        let cs: Vec<(usize, u16)> = open.iter().map(|&i| (i, cands(g, i))).collect();
        let few = cs.iter().map(|c| c.1.count_ones()).min()?;
        let pick: Vec<&(usize, u16)> = cs.iter().filter(|c| c.1.count_ones() == few).collect();
        let &(i, m) = pick[fastrand::usize(..pick.len())];
        let err = match level { 1 => 0.12, 3 => 0.02, _ => 0.06 };
        let mut d = self.sol[i];
        if fastrand::f64() < err {
            let wrong: Vec<u8> = (1..=9).filter(|&x| x != d && (m & 1 << x != 0 || m.count_ones() == 1)).collect();
            if let Some(&w) = wrong.get(fastrand::usize(..wrong.len().max(1))) { d = w; }
        }
        Some(json!({"a": "put", "i": i, "d": d, "lv": lv}))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game(n: u32, s: Value) -> Sudoku {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Sudoku::new(ps, &s)
    }
    fn put(g: &mut Sudoku, id: u32, i: usize, d: u8) -> bool { g.action(id, false, &json!({"a": "put", "i": i, "d": d}), &mut vec![]) }
    fn empties(g: &Sudoku) -> Vec<usize> { (0..81).filter(|&i| g.puz[i] == 0).collect() }

    #[test]
    fn puzzle_unik_dan_cepat() {
        for (k, &n) in GIVENS.iter().enumerate() {
            let t = Instant::now();
            let (puz, sol) = generate(n);
            let ms = t.elapsed().as_millis();
            assert!(ms < 1500, "generate {k} terlalu lambat: {ms} ms");
            assert!(sol.iter().all(|&d| (1..=9).contains(&d)));
            for i in 0..81 {
                let mut g = sol;
                g[i] = 0;
                assert!(peers_ok(&g, i, sol[i]), "solusi tidak sah");
                if puz[i] != 0 { assert_eq!(puz[i], sol[i]); }
            }
            let mut t = puz;
            assert_eq!(search(&mut t, 2, false), 1, "solusi harus tunggal");
            let gv = puz.iter().filter(|&&d| d != 0).count();
            assert!(gv >= n && gv <= n + 8, "jumlah angka awal {gv} untuk target {n}");
        }
    }

    #[test]
    fn poin_balap_dan_salah() {
        let mut g = game(4, json!({}));
        let e = empties(&g);
        let (sol, puz) = (g.sol, g.puz);
        let (i, d) = (e[0], sol[e[0]]);
        for id in 1..=4 { assert!(put(&mut g, id, i, d)); }
        assert_eq!(g.score, vec![10, 6, 3, 1]);
        assert_eq!(g.firsts, vec![1, 0, 0, 0]);
        assert!(!put(&mut g, 1, i, d), "sudah selesai");
        assert!(!put(&mut g, 1, (0..81).find(|&k| puz[k] != 0).unwrap(), 1), "angka awal");
        // salah: -5, terkunci, jawaban dibuka tanpa poin
        let k = e[1];
        let w = if sol[k] == 9 { 1 } else { sol[k] + 1 };
        assert!(put(&mut g, 1, k, w));
        assert_eq!((g.score[0], g.miss[0], g.lock[0][k], g.cell[0][k]), (5, 1, true, sol[k]));
        assert!(!put(&mut g, 1, k, sol[k]), "terkunci");
        // yang pertama menghabiskan papan mengakhiri game
        for &k in &e { put(&mut g, 2, k, sol[k]); }
        assert!(g.over && g.winner == Some(1));
        assert_eq!(g.view(1)["winners"], json!([2]));
        assert!(g.result().is_some());
    }

    #[test]
    fn rahasia_tidak_bocor() {
        let mut g = game(2, json!({}));
        let e = empties(&g);
        let sol = g.sol;
        put(&mut g, 1, e[0], sol[e[0]]);
        let v = g.view(2);
        assert!(v["sol"].is_null());
        assert_eq!(v["mine"][e[0]], 0, "angka pemain lain tidak terlihat");
        assert_eq!(v["first"][e[0]], 1, "hanya warna penyelesai pertama");
        assert_eq!(&v["players"][0]["mask"].as_str().unwrap()[e[0]..e[0] + 1], "1");
        for &k in &e[1..] { assert_eq!(v["mine"][k], 0); }
        // hardcore: tanpa mask/first/lock, isian salah tidak ditandai
        let mut g = game(2, json!({"mode": "hard"}));
        let e = empties(&g);
        let sol = g.sol;
        let w = if sol[e[0]] == 9 { 1 } else { sol[e[0]] + 1 };
        assert!(put(&mut g, 1, e[0], w));
        let v = g.view(2);
        assert!(v["first"].is_null() && v["players"][0]["mask"].is_null() && v["lock"].is_null());
        assert_eq!(v["players"][0]["filled"], 1);
        assert_eq!(g.view(1)["mine"][e[0]], w, "isian sendiri apa adanya");
    }

    #[test]
    fn hardcore_benar_semua_menang() {
        let mut g = game(2, json!({"mode": "hard"}));
        let e = empties(&g);
        let sol = g.sol;
        let w = if sol[e[0]] == 9 { 1 } else { sol[e[0]] + 1 };
        assert!(put(&mut g, 1, e[0], w));
        for &k in &e[1..] { put(&mut g, 1, k, sol[k]); }
        assert!(!g.over, "papan penuh tapi salah satu");
        assert!(put(&mut g, 1, e[0], 0), "boleh dihapus");
        assert!(put(&mut g, 1, e[0], sol[e[0]]));
        assert!(g.over && g.winner == Some(0));
        assert_eq!(g.view(2)["winners"], json!([1]));
    }

    #[test]
    fn bot_saja_sampai_selesai() {
        for mode in ["race", "hard"] {
            let mut g = game(4, json!({"mode": mode}));
            for _ in 0..5000 {
                if g.over { break; }
                g.pace.values_mut().for_each(|t| *t = Instant::now());
                for id in 1..=4 {
                    if let Some(a) = g.bot(id, 1) { g.action(id, false, &a, &mut vec![]); }
                }
            }
            assert!(g.over, "mode {mode} tidak selesai");
            assert!(g.deadline().is_none());
        }
    }

    #[test]
    fn waktu_habis() {
        let mut g = game(2, json!({}));
        g.until = Some(Instant::now());
        g.tick(&mut vec![]);
        assert!(g.over && g.winner.is_none());
    }
}
