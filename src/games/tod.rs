//! "Truth or Dare": giliran memilih truth (pertanyaan sesuai topik) atau dare (tantangan aman).
//! Pemain lain menilai sah/tidak. Truth +1, dare +2. Melewati atau dinilai tidak sah = hukuman (bisa dimatikan host).
//! Giliran dipilih "botol berputar": urutan diacak tiap putaran, jadi tiap pemain tetap kebagian sekali per putaran.
//! Sekali per game kartu boleh ditukar. Tiap beberapa giliran muncul kartu bersama "siapa yang paling mungkin ...":
//! semua menunjuk satu orang, yang memilih sama dengan suara terbanyak +1. Putaran terakhir poinnya dobel.
use super::*;
use crate::seen::Seen;

#[derive(PartialEq)]
enum Ph { Spin, Choose, Task, Judge, Punish, Group, Tally, Over }

const SPIN_MS: u64 = 4200;

pub struct Tod {
    ps: Vec<P>,
    pts: Vec<i64>,
    turn: usize,
    turns: usize,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    task_ms: u64,
    truths: Vec<String>,
    dares: Vec<String>,
    dare: bool,
    card: String,
    answer: Option<String>,
    judges: Vec<Option<bool>>,
    last: Option<Value>,
    order: Vec<usize>, // urutan giliran putaran ini (acak)
    punishments: Vec<String>, // kosong = hukuman dimatikan
    punish: Option<String>,
    swapped: Vec<bool>, // jatah tukar kartu sudah dipakai
    group: Vec<String>, // kartu bersama (kosong = dimatikan)
    points: Vec<Option<usize>>, // siapa menunjuk siapa
    top: Vec<u32>,
    seen: [Seen; 4], // truth, dare, hukuman, mungkin
}

/// kartu terdepan dipakai lalu pindah ke belakang antrean
fn take(q: &mut [String], seen: &Seen) -> String {
    seen.mark(&q[0]);
    q.rotate_left(1);
    q[q.len() - 1].clone()
}

impl Tod {
    pub fn new(ps: Vec<P>, s: &Value, db: &crate::db::Db) -> Result<Self, String> {
        let topic = s["topic"].as_str().unwrap_or("semua");
        let mut truths = db.tod("truth", topic);
        let mut dares = db.tod("dare", "semua");
        if truths.is_empty() || dares.is_empty() { return Err("Bank truth/dare kosong".into()); }
        let mut punishments = if s["punish"] == "0" { vec![] } else { db.tod("hukuman", "semua") };
        let n = ps.len();
        let mut group = if s["group"] == "0" || n < 3 { vec![] } else { db.tod("mungkin", "semua") };
        let seen = ["truth", "dare", "hukuman", "mungkin"].map(|k| Seen::new(db, s, k));
        for (q, k) in [&mut truths, &mut dares, &mut punishments, &mut group].into_iter().zip(&seen) { k.order(q, |t| vec![t]); }
        let mut g = Tod {
            pts: vec![0; n], turn: 0, turns: n * num(s, "rounds", 2, 1, 5) as usize, ph: Ph::Choose, until: None, total: 0,
            task_ms: num(s, "task", 90, 30, 300) * 1000, truths, dares, dare: false, card: String::new(),
            answer: None, judges: vec![None; n], last: None, order: vec![], punishments, punish: None,
            swapped: vec![false; n], group, points: vec![], top: vec![], seen, ps,
        };
        g.spin();
        Ok(g)
    }

    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn cur(&self) -> usize { self.order[self.turn % self.ps.len()] }

    /// awal putaran baru: acak urutan (hindari pemain yang sama dua kali berturut-turut), lalu botol berputar
    fn spin(&mut self) {
        let n = self.ps.len();
        if self.turn % n == 0 {
            let prev = self.order.last().copied();
            let mut o: Vec<usize> = (0..n).collect();
            fastrand::shuffle(&mut o);
            if n > 1 && o.first().copied() == prev { o.swap(0, 1); }
            self.order = o;
        }
        self.set(Ph::Spin, SPIN_MS);
    }

    fn draw(&mut self, dare: bool) {
        self.dare = dare;
        let card = if dare { take(&mut self.dares, &self.seen[1]) } else { take(&mut self.truths, &self.seen[0]) };
        self.card = self.fill(&card);
        self.answer = None;
        self.set(Ph::Task, self.task_ms);
    }

    /// {pemain} -> nama pemain lain secara acak
    fn fill(&self, text: &str) -> String {
        let others: Vec<&P> = self.ps.iter().enumerate().filter(|(i, _)| *i != self.cur()).map(|(_, p)| p).collect();
        text.replace("{pemain}", &others[fastrand::usize(..others.len())].name)
    }

    fn next(&mut self, ok: bool, skipped: bool) {
        let c = self.cur();
        let gain = if self.dare { 2 } else { 1 } * self.mult();
        if ok { self.pts[c] += gain; }
        self.last = Some(json!({"id": self.ps[c].id, "ok": ok, "skipped": skipped, "dare": self.dare, "gain": gain}));
        // gagal / melewati: jalani hukuman dulu sebelum giliran berikutnya
        if !ok && !self.punishments.is_empty() {
            let p = take(&mut self.punishments, &self.seen[2]);
            self.punish = Some(self.fill(&p));
            self.set(Ph::Punish, 45_000);
            return;
        }
        self.advance();
    }

    fn advance(&mut self) {
        self.punish = None;
        self.turn += 1;
        if self.turn >= self.turns { self.ph = Ph::Over; self.until = None; return; }
        // kartu bersama tiap 3 giliran (dan tidak pernah di ujung game)
        if !self.group.is_empty() && self.turn % 3 == 2 {
            self.card = take(&mut self.group, &self.seen[3]);
            self.points = vec![None; self.ps.len()];
            return self.set(Ph::Group, 20_000);
        }
        self.spin();
    }

    fn mult(&self) -> i64 { if self.turns > self.ps.len() && self.turn + self.ps.len() >= self.turns { 2 } else { 1 } }

    fn tally(&mut self) {
        let count = |j: usize| self.points.iter().filter(|p| **p == Some(j)).count();
        let max = (0..self.ps.len()).map(count).max().unwrap_or(0);
        let top: Vec<usize> = (0..self.ps.len()).filter(|&j| max > 0 && count(j) == max).collect();
        for i in 0..self.ps.len() { if self.points[i].is_some_and(|j| top.contains(&j)) { self.pts[i] += 1; } }
        self.top = top.iter().map(|&j| self.ps[j].id).collect();
        self.set(Ph::Tally, 7000);
    }

    fn judge(&mut self) {
        let yes = self.judges.iter().filter(|j| **j == Some(true)).count();
        let no = self.judges.iter().filter(|j| **j == Some(false)).count();
        self.next(yes >= no, false);
    }
}

impl Game for Tod {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        let me_cur = i == self.cur();
        match (a["a"].as_str(), &self.ph) {
            (Some("choose"), Ph::Choose) if me_cur => { self.draw(a["kind"] == "dare"); true }
            (Some("done"), Ph::Task) if me_cur => {
                if !self.dare {
                    match text(a, "text", 300) { Some(t) => self.answer = Some(t), None => return false }
                }
                self.judges = vec![None; self.ps.len()];
                self.set(Ph::Judge, 20_000);
                true
            }
            (Some("swap"), Ph::Task) if me_cur && !self.swapped[i] => { self.swapped[i] = true; self.draw(self.dare); true }
            (Some("point"), Ph::Group) => {
                let Some(j) = a["id"].as_u64().and_then(|x| self.ps.iter().position(|p| p.id as u64 == x)) else { return false };
                self.points[i] = Some(j); // boleh menunjuk diri sendiri, boleh ganti sebelum semua memilih
                if self.points.iter().all(Option::is_some) { self.tally(); }
                true
            }
            (Some("skip"), Ph::Task) if me_cur => { self.next(false, true); true }
            (Some("punished"), Ph::Punish) if me_cur => { self.advance(); true }
            (Some("judge"), Ph::Judge) if !me_cur && self.judges[i].is_none() => {
                self.judges[i] = Some(a["ok"].as_bool().unwrap_or(true));
                let c = self.cur();
                if (0..self.ps.len()).all(|k| k == c || self.judges[k].is_some()) { self.judge(); }
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Spin => self.set(Ph::Choose, 20_000),
            Ph::Choose => self.draw(fastrand::bool()),
            Ph::Task => self.next(false, true),
            Ph::Judge => self.judge(),
            Ph::Punish => self.advance(),
            Ph::Group => self.tally(),
            Ph::Tally => self.spin(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        json!({
            "phase": match self.ph { Ph::Spin => "spin", Ph::Choose => "choose", Ph::Task => "task", Ph::Judge => "judge", Ph::Punish => "punish", Ph::Group => "group", Ph::Tally => "tally", Ph::Over => "over" },
            "punish": self.punish, "punish_on": !self.punishments.is_empty(),
            "turn": self.turn + 1, "turns": self.turns, "cur": self.ps[self.cur()].id,
            "dare": self.dare, "mult": self.mult(), "can_swap": mi.is_some_and(|i| !self.swapped[i]),
            "pointed": self.ps.iter().zip(&self.points).filter(|(_, j)| j.is_some()).map(|(p, _)| p.id).collect::<Vec<_>>(),
            "my_point": mi.and_then(|i| *self.points.get(i)?).map(|j| self.ps[j].id),
            "points": if self.ph == Ph::Tally { json!(self.ps.iter().zip(&self.points).filter_map(|(p, j)| j.map(|j| [p.id, self.ps[j].id])).collect::<Vec<_>>()) } else { json!([]) },
            "top": if self.ph == Ph::Tally { json!(self.top) } else { json!([]) },
            "card": if matches!(self.ph, Ph::Task | Ph::Judge | Ph::Group | Ph::Tally) { json!(self.card) } else { Value::Null },
            "answer": self.answer,
            "judged": self.ps.iter().zip(&self.judges).filter(|(_, j)| j.is_some()).map(|(p, _)| p.id).collect::<Vec<_>>(),
            "my_judge": if self.ph == Ph::Judge { json!(mi.and_then(|i| self.judges[i])) } else { Value::Null },
            "last": self.last,
            "players": self.ps.iter().zip(&self.pts).map(|(p, s)| json!({"id": p.id, "name": p.name, "score": s})).collect::<Vec<_>>(),
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &self.pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn botol_adil() {
        let db = crate::db::Db::open(":memory:");
        let ps: Vec<P> = (1..=4).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Tod::new(ps, &json!({"rounds": 3, "punish": "0", "group": "0"}), &db).unwrap();
        let mut picked = vec![];
        let mut prev = None;
        for _ in 0..12 {
            assert!(g.ph == Ph::Spin, "tiap giliran diawali botol berputar");
            assert!(!g.action(g.ps[g.cur()].id, false, &json!({"a": "choose", "kind": "truth"}), &mut vec![]), "tidak bisa memilih saat botol berputar");
            g.tick(&mut vec![]);
            assert!(g.ph == Ph::Choose);
            let c = g.cur();
            assert_ne!(Some(c), prev, "pemain yang sama tidak dipilih dua kali berturut-turut");
            prev = Some(c);
            picked.push(c);
            assert!(g.action(g.ps[c].id, false, &json!({"a": "skip"}), &mut vec![]) || { g.draw(false); g.action(g.ps[c].id, false, &json!({"a": "skip"}), &mut vec![]) });
        }
        // tiap putaran (4 giliran) semua pemain kebagian tepat sekali
        for r in picked.chunks(4) {
            let mut x = r.to_vec();
            x.sort();
            assert_eq!(x, vec![0, 1, 2, 3]);
        }
        assert!(g.ph == Ph::Over);
    }

    #[test]
    fn hukuman() {
        let db = crate::db::Db::open(":memory:");
        let ps: Vec<P> = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Tod::new(ps, &json!({"rounds": 1, "group": "0"}), &db).unwrap();
        assert!(g.punishments.len() >= 20, "bank hukuman terisi");
        g.tick(&mut vec![]);
        let c = g.cur();
        let id = g.ps[c].id;
        assert!(g.action(id, false, &json!({"a": "choose", "kind": "dare"}), &mut vec![]));
        assert!(g.action(id, false, &json!({"a": "skip"}), &mut vec![]));
        assert!(g.ph == Ph::Punish && g.punish.is_some(), "melewati = hukuman");
        assert!(!g.punish.as_ref().unwrap().contains("{pemain}"));
        let other = g.ps[(c + 1) % 3].id;
        assert!(!g.action(other, false, &json!({"a": "punished"}), &mut vec![]), "hanya yang dihukum yang menekan selesai");
        assert!(g.action(id, false, &json!({"a": "punished"}), &mut vec![]));
        assert!(g.ph == Ph::Spin && g.punish.is_none() && g.turn == 1);
        // dinilai tidak sah juga dihukum; sah tidak
        g.tick(&mut vec![]);
        let c = g.cur();
        let id = g.ps[c].id;
        g.action(id, false, &json!({"a": "choose", "kind": "dare"}), &mut vec![]);
        g.action(id, false, &json!({"a": "done"}), &mut vec![]);
        for k in 0..3 { if k != c { g.action(g.ps[k].id, false, &json!({"a": "judge", "ok": false}), &mut vec![]); } }
        assert!(g.ph == Ph::Punish);
        g.tick(&mut vec![]); // waktu habis -> lanjut
        assert!(g.ph == Ph::Spin);
        // dimatikan host
        let ps: Vec<P> = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Tod::new(ps, &json!({"punish": "0", "group": "0"}), &db).unwrap();
        g.tick(&mut vec![]);
        let id = g.ps[g.cur()].id;
        g.action(id, false, &json!({"a": "choose", "kind": "truth"}), &mut vec![]);
        g.action(id, false, &json!({"a": "skip"}), &mut vec![]);
        assert!(g.ph == Ph::Spin, "tanpa hukuman langsung giliran berikutnya");
    }

    #[test]
    fn kartu_bersama_tukar_dan_tidak_berulang() {
        let db = crate::db::Db::open(":memory:");
        let mut seen = std::collections::HashSet::new();
        for _ in 0..4 {
            let ps: Vec<P> = (1..=4).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Tod::new(ps, &json!({"who": [5], "rounds": 2, "punish": "0"}), &db).unwrap();
            let (mut groups, mut steps) = (0, 0);
            while g.ph != Ph::Over {
                steps += 1;
                assert!(steps < 200);
                let id = g.ps[g.cur()].id;
                match g.ph {
                    Ph::Choose => { g.action(id, false, &json!({"a": "choose", "kind": "truth"}), &mut vec![]); assert!(seen.insert(g.card.clone()), "{}", g.card); }
                    Ph::Task => {
                        if g.view(id)["can_swap"] == true {
                            assert!(g.action(id, false, &json!({"a": "swap"}), &mut vec![]) && seen.insert(g.card.clone()));
                            assert!(!g.action(id, false, &json!({"a": "swap"}), &mut vec![]), "tukar cuma sekali");
                        }
                        g.action(id, false, &json!({"a": "skip"}), &mut vec![]);
                    }
                    Ph::Group => {
                        groups += 1;
                        assert!(seen.insert(g.card.clone()));
                        let before = g.pts.clone();
                        for (p, t) in [(1, 2), (2, 2), (3, 2), (4, 1)] { g.action(p, false, &json!({"a": "point", "id": t}), &mut vec![]); }
                        assert!(g.ph == Ph::Tally && g.top == [2]);
                        let gain: i64 = g.pts.iter().sum::<i64>() - before.iter().sum::<i64>();
                        assert_eq!(gain, 3);
                    }
                    _ => g.tick(&mut vec![]),
                }
            }
            assert_eq!(groups, 2);
        }
    }
}
