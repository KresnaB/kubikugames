//! "Jawab atau Dor!": topik diberikan, pemain menjawab bergiliran dengan timer.
//! Waktu habis = penjaga di tengah menembak, nyawa -1. Salah ketik masih dibenarkan asal jawabannya benar.
//! Mulai topik ke-2, yang terakhir kena tembak (walau sudah tersingkir) memilih satu dari tiga topik, dan sebagian topik
//! membawa kejutan. Waktu giliran makin pendek selama topiknya belum ganti.
//! Mode tim: nyawa dipakai bersama satu tim (kawan duduk berselang); tim terakhir yang bertahan menang.
use super::*;
use crate::db::Topic;
use crate::fuzzy::{find, M};
use crate::seen::Seen;

#[derive(PartialEq)]
enum Ph { Choose, Topic, Turn, Shot, Over }

#[derive(PartialEq, Clone, Copy)]
enum Twist { None, Fast, Reverse, Gold, Double }

/// topik sejenis ("Kabupaten dan kota di ...", "Tokoh film ...") dianggap satu keluarga
fn family(t: &str) -> String { t.split_whitespace().take(2).collect::<Vec<_>>().join(" ").to_lowercase() }

pub struct Dor {
    ps: Vec<P>,
    lives: Vec<i64>,
    correct: Vec<i64>,
    cur: usize,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    pool: Vec<Topic>, // antrean topik, yang belum pernah dilihat di depan
    now: Topic,
    opts: Vec<usize>, // pilihan topik berikutnya (indeks pool)
    chooser: usize,
    seen: Seen,
    twist: Twist,
    twists: bool,
    gold: usize, // jawaban emas
    back: bool,  // arah giliran terbalik
    topic_no: usize,
    used: Vec<bool>,
    said: Vec<(u32, String)>,
    fails: u64,
    missed: Vec<String>,
    max_lives: i64,
    turn_ms: u64,
    fail_limit: u64,
    out: Vec<u32>, // urutan tereliminasi
    k: usize,      // jumlah tim (0 = sendiri-sendiri)
}

impl Dor {
    pub fn new(ps: Vec<P>, s: &Value, db: &crate::db::Db) -> Result<Self, String> {
        let (cat, lvl) = (s["cat"].as_str().unwrap_or("campur"), s["level"].as_str().unwrap_or("santai"));
        let mut pool = db.topics();
        if pool.iter().any(|t| t.cat == cat) { pool.retain(|t| t.cat == cat); }
        let want = match lvl { "sulit" => 2, "campur" => 0, _ => 1 };
        if pool.iter().any(|t| t.lvl == want) { pool.retain(|t| t.lvl == want); }
        if pool.is_empty() { return Err("Bank topik kosong".into()); }
        let seen = Seen::new(db, s, "dor");
        seen.order(&mut pool, |t| vec![&t.title]);
        let now = pool.remove(0);
        let max_lives = num(s, "lives", 3, 1, 9) as i64;
        let n = ps.len();
        let mut g = Dor {
            lives: vec![max_lives; n],
            correct: vec![0; n],
            ps, cur: 0, ph: Ph::Topic, until: None, total: 0, pool, now, opts: vec![], chooser: 0, seen, topic_no: 0,
            twist: Twist::None, twists: s["twist"] != "0", gold: 0, back: false,
            used: vec![], said: vec![], fails: 0, missed: vec![], max_lives,
            turn_ms: num(s, "turn", 10, 3, 60) * 1000,
            fail_limit: num(s, "fails", 2, 1, 5),
            out: vec![], k: teams(s, n),
        };
        g.begin_topic();
        Ok(g)
    }

    fn topic(&self) -> &Topic { &self.now }

    /// topik selesai: tawarkan tiga topik yang kategorinya (atau minimal keluarganya) berbeda-beda dan berbeda dari yang barusan
    fn next_topic(&mut self) {
        self.missed = (0..self.now.display.len()).filter(|&i| !self.used[i]).map(|i| self.now.display[i].clone()).take(8).collect();
        self.opts.clear();
        for by_cat in [true, false] {
            for i in 0..self.pool.len() {
                let t = &self.pool[i];
                let mut near = self.opts.iter().map(|&o| &self.pool[o]).chain([&self.now]);
                if self.opts.len() < 3 && !near.any(|o| family(&o.title) == family(&t.title) || (by_cat && o.cat == t.cat)) { self.opts.push(i); }
            }
        }
        if self.opts.is_empty() && !self.pool.is_empty() { self.opts.push(0); }
        if self.opts.len() < 2 { let i = self.opts.first().copied(); self.take(i); } else { self.set(Ph::Choose, 9000); }
    }

    fn take(&mut self, i: Option<usize>) {
        if let Some(i) = i {
            let t = self.pool.remove(i);
            self.pool.push(std::mem::replace(&mut self.now, t)); // topik lama ke belakang antrean
        }
        self.begin_topic();
    }

    fn begin_topic(&mut self) {
        self.seen.mark(&self.now.title);
        self.opts.clear();
        self.topic_no += 1;
        self.used = vec![false; self.now.display.len()];
        self.said.clear();
        self.fails = 0;
        self.back = false;
        self.gold = fastrand::usize(..self.now.display.len());
        let alive = self.lives.iter().filter(|&&l| l > 0).count();
        let hurt = self.lives.iter().any(|&l| l > 0 && l < self.max_lives);
        self.twist = if !self.twists || self.topic_no < 2 { Twist::None } else {
            match fastrand::u8(..7) {
                0 | 1 => Twist::Fast,
                2 if alive > 2 => Twist::Reverse,
                3 | 4 if hurt => Twist::Gold,
                5 => Twist::Double,
                _ => Twist::None,
            }
        };
        self.set(Ph::Topic, if self.twist == Twist::None { 3500 } else { 5000 });
    }

    /// makin banyak jawaban disebut makin cepat gilirannya (paling cepat 55%), babak kilat 60%
    fn turn(&mut self) {
        let f = (1.0 - 0.04 * self.said.len() as f64).max(0.55) * if self.twist == Twist::Fast { 0.6 } else { 1.0 };
        self.set(Ph::Turn, ((self.turn_ms as f64 * f) as u64).max(3000));
    }

    fn set(&mut self, ph: Ph, ms: u64) {
        self.ph = ph;
        self.total = ms;
        self.until = after(ms);
    }

    fn next_alive(&mut self) {
        let n = self.ps.len();
        for k in 1..=n {
            let i = if self.back { (self.cur + n - k) % n } else { (self.cur + k) % n };
            if self.lives[i] > 0 { self.cur = i; return; }
        }
    }

    fn mate(&self, a: usize, b: usize) -> bool { team(a, self.k) == team(b, self.k) }
    /// tinggal satu tim (atau satu pemain) yang masih punya nyawa
    fn last_side(&self) -> bool {
        let alive: Vec<usize> = (0..self.ps.len()).filter(|&j| self.lives[j] > 0).collect();
        alive.iter().all(|&j| self.mate(j, alive[0]))
    }
}

impl Game for Dor {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        if self.ph == Ph::Choose && self.ps[self.chooser].id == from && a["a"] == "topic" {
            let Some(&i) = a["i"].as_u64().and_then(|i| self.opts.get(i as usize)) else { return false };
            self.take(Some(i));
            return true;
        }
        if self.ph != Ph::Turn || self.ps[self.cur].id != from { return false; }
        match a["a"].as_str() {
            Some("typing") => {
                bc(e, "typing", json!({"by": from, "text": text(a, "text", 40).unwrap_or_default()}));
                false
            }
            Some("answer") => {
                let Some(raw) = text(a, "text", 60) else { return false };
                let t = &self.now;
                match find(&raw, &t.answers, &t.decoys, &self.used) {
                    M::Hit(i) => {
                        self.used[i] = true;
                        let name = t.display[i].clone();
                        let gold = self.twist == Twist::Gold && i == self.gold;
                        bc(e, "ok", json!({"by": from, "text": name, "raw": raw, "gold": gold}));
                        self.said.push((from, name));
                        self.correct[self.cur] += 1;
                        if gold { for j in 0..self.ps.len() { if self.mate(j, self.cur) { self.lives[j] = (self.lives[j] + 1).min(self.max_lives); } } }
                        self.chooser = self.cur;
                        if self.twist == Twist::Reverse { self.back = !self.back; }
                        self.next_alive();
                        if self.used.iter().all(|&u| u) { self.next_topic(); } else { self.turn(); }
                        true
                    }
                    M::Used(i) => { bc(e, "used", json!({"by": from, "text": t.display[i], "raw": raw})); false }
                    M::Miss => { bc(e, "wrong", json!({"by": from, "raw": raw})); false }
                }
            }
            _ => false,
        }
    }

    fn tick(&mut self, e: &mut Evs) {
        match self.ph {
            Ph::Choose => { let i = self.opts[fastrand::usize(..self.opts.len())]; self.take(Some(i)); }
            Ph::Topic => self.turn(),
            Ph::Turn => {
                // DOR!
                let hit = if self.twist == Twist::Double { 2 } else { 1 };
                self.chooser = self.cur;
                // nyawa tim: semua anggota berkurang bersama
                for j in 0..self.ps.len() { if self.mate(j, self.cur) { self.lives[j] = (self.lives[j] - hit).max(0); } }
                self.fails += 1;
                bc(e, "dor", json!({"target": self.ps[self.cur].id, "lives": self.lives[self.cur]}));
                self.set(Ph::Shot, 2200);
            }
            Ph::Shot => {
                if self.lives[self.cur] <= 0 {
                    for j in 0..self.ps.len() { if self.mate(j, self.cur) { self.out.push(self.ps[j].id); } }
                }
                if self.last_side() {
                    self.ph = Ph::Over;
                    self.until = None;
                    return;
                }
                self.next_alive();
                if self.fails >= self.fail_limit { self.next_topic(); } else { self.turn(); }
            }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    /// bot "tahu" jawaban dengan peluang sesuai level; kalau tidak tahu kadang menebak salah, lalu diam sampai ditembak
    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        if self.ph == Ph::Choose && self.ps[self.chooser].id == id { return Some(json!({"a": "topic", "i": fastrand::usize(..self.opts.len())})); }
        if self.ph != Ph::Turn || self.ps[self.cur].id != id { return None; }
        let t = self.topic();
        let know = match level { 1 => 0.55, 3 => 0.93, _ => 0.78 };
        if fastrand::f64() < know {
            let free: Vec<usize> = (0..self.used.len()).filter(|&i| !self.used[i]).collect();
            let i = *free.get(fastrand::usize(..free.len().max(1)))?;
            Some(json!({"a": "answer", "text": t.display[i]}))
        } else if !t.decoys.is_empty() && fastrand::bool() {
            Some(json!({"a": "answer", "text": t.decoys[fastrand::usize(..t.decoys.len())]}))
        } else {
            None
        }
    }

    fn view(&self, _viewer: u32) -> Value {
        let winner = (self.ph == Ph::Over).then(|| self.lives.iter().position(|&l| l > 0).map(|i| self.ps[i].id)).flatten();
        json!({
            "phase": match self.ph { Ph::Choose => "choose", Ph::Topic => "topic", Ph::Turn => "turn", Ph::Shot => "shot", Ph::Over => "over" },
            "topic": self.topic().title, "topic_no": self.topic_no, "cat": self.now.cat,
            "opts": self.opts.iter().map(|&i| json!({"title": self.pool[i].title, "cat": self.pool[i].cat, "n": self.pool[i].display.len()})).collect::<Vec<_>>(),
            "chooser": self.ps[self.chooser].id, "back": self.back,
            "twist": match self.twist { Twist::None => Value::Null, Twist::Fast => json!("fast"), Twist::Reverse => json!("reverse"), Twist::Gold => json!("gold"), Twist::Double => json!("double") },
            "remaining": self.used.iter().filter(|u| !**u).count(),
            "said": self.said.iter().map(|(b, t)| json!({"by": b, "text": t})).collect::<Vec<_>>(),
            "players": self.ps.iter().zip(&self.lives).zip(&self.correct)
                .enumerate().map(|(i, ((p, l), c))| json!({"id": p.id, "name": p.name, "lives": l, "correct": c, "team": team(i, self.k)})).collect::<Vec<_>>(),
            "teams": self.k,
            "cur": self.ps[self.cur].id,
            "left_ms": left(self.until), "total_ms": self.total,
            "fails": self.fails, "fail_limit": self.fail_limit, "max_lives": self.max_lives,
            "missed": self.missed, "winner": winner, "out": self.out,
        })
    }

    fn result(&self) -> Option<Value> {
        if self.ph != Ph::Over { return None; }
        // poin = jawaban benar + bonus bertahan (makin lama bertahan makin besar)
        let n = self.ps.len() as i64;
        let rank = |i: usize| self.out.iter().position(|&o| o == self.ps[i].id).map_or(n, |r| r as i64 + 1);
        let pts: Vec<i64> = if self.k == 0 {
            (0..self.ps.len()).map(|i| self.correct[i] + rank(i) * 2).collect()
        } else {
            // tim: jumlah jawaban benar tim + bonus urutan tersingkir tim; tim yang bertahan selalu paling atas
            let c = team_sum(&self.correct, self.k);
            (0..self.ps.len()).map(|i| {
                let r = (0..self.ps.len()).filter(|&j| self.mate(i, j)).map(rank).min().unwrap();
                c[i] + r * 2 + if self.lives[i] > 0 { 1000 } else { 0 }
            }).collect()
        };
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn bot_main_sampai_selesai() {
        let db = crate::db::Db::open(":memory:");
        for level in 1..=3 {
            let ps: Vec<P> = (1..=4).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Dor::new(ps, &json!({"lives": 2}), &db).unwrap();
            let (mut hits, mut steps) = (0, 0);
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 5000);
                let id = g.ps[g.cur].id;
                match g.bot(id, level) {
                    // jawaban yang "diketahui" bot selalu diterima
                    Some(a) if !t_decoy(&g, &a) => { assert!(g.action(id, false, &a, &mut vec![]), "{a}"); hits += 1 }
                    Some(a) => { assert!(!g.action(id, false, &a, &mut vec![])); g.tick(&mut vec![]) }
                    None => g.tick(&mut vec![]),
                }
            }
            assert!(hits > 0);
        }
    }
    #[test]
    fn jawaban_bot_selalu_cocok() {
        // bot mengirim nama tampil; untuk semua topik & sisa jawaban berapa pun, harus tepat kena jawaban itu
        let db = crate::db::Db::open(":memory:");
        for t in db.topics() {
            let n = t.display.len();
            for i in 0..n {
                let mut used = vec![false; n];
                assert!(matches!(find(&t.display[i], &t.answers, &t.decoys, &used), M::Hit(k) if k == i), "{}: {}", t.title, t.display[i]);
                // jawaban lain sudah terpakai
                used.iter_mut().enumerate().for_each(|(k, u)| *u = k != i);
                assert!(matches!(find(&t.display[i], &t.answers, &t.decoys, &used), M::Hit(k) if k == i), "{}: {} (sisa 1)", t.title, t.display[i]);
            }
        }
    }
    fn t_decoy(g: &Dor, a: &Value) -> bool {
        let s = crate::fuzzy::norm(a["text"].as_str().unwrap());
        g.topic().decoys.contains(&s)
    }
    fn topic(title: &str, ans: &[&str]) -> Topic {
        Topic {
            title: title.into(),
            display: ans.iter().map(|s| s.to_string()).collect(),
            answers: ans.iter().map(|s| vec![crate::fuzzy::norm(s)]).collect(),
            decoys: vec![], cat: "umum".into(), lvl: 1,
        }
    }
    #[test]
    fn jawaban_habis_ganti_topik() {
        let db = crate::db::Db::open(":memory:");
        let ps = vec![P { id: 1, name: "a".into() }, P { id: 2, name: "b".into() }];
        let mut g = Dor::new(ps, &json!({}), &db).unwrap();
        g.now = topic("Tiga warna", &["Merah", "Kuning", "Hijau"]);
        g.pool = vec![topic("Topik dua", &["Satu"])];
        g.topic_no = 0;
        g.begin_topic();
        g.tick(&mut vec![]); // fase Topic -> Turn
        for (i, ans) in ["merah", "kuning"].iter().enumerate() {
            let id = g.ps[g.cur].id;
            assert!(g.action(id, false, &json!({"a": "answer", "text": ans}), &mut vec![]));
            assert_eq!(g.topic_no, 1, "masih ada jawaban -> topik tetap (jawaban ke-{i})");
            assert_eq!(g.view(1)["remaining"], 2 - i as u64);
        }
        let id = g.ps[g.cur].id;
        assert!(g.action(id, false, &json!({"a": "answer", "text": "hijau"}), &mut vec![]));
        assert_eq!(g.topic_no, 2, "semua jawaban sudah disebut -> langsung ganti topik");
        assert!(g.ph == Ph::Topic && g.said.is_empty() && g.used == vec![false]);
        assert_eq!(g.view(1)["topic"], "Topik dua");
    }
    #[test]
    fn pilih_topik_dan_kejutan() {
        let db = crate::db::Db::open(":memory:");
        let ps: Vec<P> = (1..=4).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Dor::new(ps, &json!({"lives": 9, "fails": 1}), &db).unwrap();
        let (mut titles, mut kinds) = (std::collections::HashSet::new(), 0);
        for _ in 0..25 {
            assert!(titles.insert(g.now.title.clone()), "topik berulang dalam satu game");
            assert_eq!(g.now.lvl, 1, "bawaan: topik santai");
            g.tick(&mut vec![]); // Topic -> Turn
            let (victim, before) = (g.cur, g.lives[g.cur]);
            g.tick(&mut vec![]); // DOR
            assert_eq!(before - g.lives[victim], if g.twist == Twist::Double { before.min(2) } else { 1 });
            if g.twist != Twist::None { kinds += 1; }
            g.tick(&mut vec![]); // Shot -> Choose
            if g.result().is_some() { break; }
            assert!(g.ph == Ph::Choose && g.chooser == victim, "yang tertembak memilih topik");
            let v = g.view(1);
            let o = v["opts"].as_array().unwrap();
            let cats: std::collections::HashSet<_> = o.iter().map(|x| x["cat"].as_str().unwrap()).chain([g.now.cat.as_str()]).collect();
            assert_eq!((o.len(), cats.len()), (3, 4), "tiga kategori berbeda, beda juga dari yang barusan");
            let (id, other) = (g.ps[victim].id, g.ps[(victim + 1) % 4].id);
            assert!(!g.action(other, false, &json!({"a": "topic", "i": 0}), &mut vec![]) && !g.action(id, false, &json!({"a": "topic", "i": 3}), &mut vec![]));
            let want = o[1]["title"].clone();
            assert!(g.action(id, false, &json!({"a": "topic", "i": 1}), &mut vec![]));
            assert_eq!(g.view(1)["topic"], want);
        }
        assert!(kinds > 0, "kejutan muncul");
        // jawaban emas menambah nyawa, babak balik membalik arah
        g.lives = vec![2; 4]; g.max_lives = 3; g.cur = 0; g.ph = Ph::Turn; g.twist = Twist::Gold; g.gold = 0; g.back = false;
        g.now = topic("x", &["Satu", "Dua", "Tiga"]); g.used = vec![false; 3];
        let id = g.ps[0].id;
        assert!(g.action(id, false, &json!({"a": "answer", "text": "satu"}), &mut vec![]));
        assert_eq!((g.lives.clone(), g.cur), (vec![3, 2, 2, 2], 1));
        g.twist = Twist::Reverse;
        let id = g.ps[1].id;
        assert!(g.action(id, false, &json!({"a": "answer", "text": "dua"}), &mut vec![]));
        assert_eq!(g.cur, 0, "arah berbalik");
        // kategori & tingkat dari pengaturan host
        let ps: Vec<P> = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect();
        let g = Dor::new(ps, &json!({"cat": "hewan", "level": "sulit"}), &db).unwrap();
        assert!(g.now.cat == "hewan" && g.pool.iter().all(|t| t.cat == "hewan" && t.lvl == 2));
    }
    #[test]
    fn mode_tim() {
        let db = crate::db::Db::open(":memory:");
        for (n, k) in [(4u32, 2usize), (6, 3), (6, 2), (12, 6)] {
            let ps: Vec<P> = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Dor::new(ps, &json!({"lives": 2, "teams": k.to_string()}), &db).unwrap();
            assert_eq!(g.k, k);
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 20_000);
                let id = g.ps[g.cur].id;
                match g.bot(id, 2) {
                    Some(a) if !t_decoy(&g, &a) => { g.action(id, false, &a, &mut vec![]); }
                    _ => g.tick(&mut vec![]),
                }
                // nyawa kawan setim selalu sama
                for i in 0..n as usize { for j in 0..n as usize { if g.mate(i, j) { assert_eq!(g.lives[i], g.lives[j]); } } }
            }
            let w = g.lives.iter().position(|&l| l > 0).unwrap();
            assert_eq!(g.view(1)["winner"], g.ps[w].id);
            let sc: Vec<i64> = g.result().unwrap()["scores"].as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).collect();
            for i in 0..n as usize {
                for j in 0..n as usize {
                    if g.mate(i, j) { assert_eq!(sc[i], sc[j]); } else if g.mate(i, w) { assert!(sc[i] > sc[j]); }
                }
            }
        }
    }
}
