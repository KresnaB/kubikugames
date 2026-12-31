//! "Bual-bualan": tiap pemain mengarang jawaban palsu untuk fakta aneh, lalu semua menebak yang asli.
//! +2 kalau menebak benar, +1 tiap orang yang tertipu jawabanmu, +1 tiap hati untuk bualan favorit. Ronde terakhir dobel.
use super::*;
use crate::fuzzy::{norm, osa};
use crate::seen::Seen;

#[derive(PartialEq)]
enum Ph { Write, Vote, Reveal, Over }

const STEP_MS: u64 = 2200;

pub struct Bluff {
    ps: Vec<P>,
    pts: Vec<i64>,
    gained: Vec<i64>,
    qs: Vec<(String, String)>,
    round: usize,
    rounds: usize,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    write_ms: u64,
    vote_ms: u64,
    fakes: Vec<Option<String>>,
    options: Vec<(String, Vec<u32>)>, // (teks, penulis); penulis kosong = jawaban asli
    picks: Vec<Option<usize>>,
    likes: Vec<Option<usize>>, // bualan favorit tiap pemain (saat jawaban dibuka)
    seen: Seen,
}

impl Bluff {
    pub fn new(ps: Vec<P>, s: &Value, db: &crate::db::Db) -> Result<Self, String> {
        let mut qs = db.bluffs();
        if qs.is_empty() { return Err("Bank pertanyaan kosong".into()); }
        let seen = Seen::new(db, s, "bluff");
        seen.order(&mut qs, |q| vec![&q.0]);
        let n = ps.len();
        let rounds = (num(s, "rounds", 5, 1, 10) as usize).min(qs.len());
        let mut g = Bluff {
            pts: vec![0; n], gained: vec![0; n], qs, round: 0, rounds, ph: Ph::Write, until: None, total: 0,
            write_ms: num(s, "write", 45, 15, 120) * 1000, vote_ms: num(s, "vote", 30, 10, 90) * 1000,
            fakes: vec![], options: vec![], picks: vec![], likes: vec![], seen, ps,
        };
        g.start();
        Ok(g)
    }

    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn answer(&self) -> &str { &self.qs[self.round].1 }

    fn start(&mut self) {
        let n = self.ps.len();
        self.fakes = vec![None; n];
        self.seen.mark(&self.qs[self.round].0);
        self.picks = vec![None; n];
        self.likes = vec![None; n];
        self.gained = vec![0; n];
        self.options.clear();
        self.set(Ph::Write, self.write_ms);
    }

    fn to_vote(&mut self) {
        let mut opts: Vec<(String, Vec<u32>)> = vec![];
        for (i, f) in self.fakes.iter().enumerate() {
            let Some(f) = f else { continue };
            // jawaban palsu yang sama digabung, penulisnya berbagi poin
            match opts.iter_mut().find(|o| norm(&o.0) == norm(f)) {
                Some(o) => o.1.push(self.ps[i].id),
                None => opts.push((f.clone(), vec![self.ps[i].id])),
            }
        }
        opts.push((self.answer().to_string(), vec![]));
        fastrand::shuffle(&mut opts);
        self.options = opts;
        self.set(Ph::Vote, self.vote_ms);
    }

    fn reveal(&mut self) {
        for i in 0..self.ps.len() {
            let Some(p) = self.picks[i] else { continue };
            if self.options[p].1.is_empty() {
                self.gained[i] += 2;
            } else {
                for a in self.options[p].1.clone() {
                    if let Some(ai) = self.idx(a) { self.gained[ai] += 1; }
                }
            }
        }
        for i in 0..self.ps.len() { self.gained[i] *= self.mult(); self.pts[i] += self.gained[i]; }
        self.set(Ph::Reveal, 8500 + self.order().len() as u64 * STEP_MS);
    }

    /// urutan buka di layar: bualan tanpa pemilih sekaligus, lalu satu per satu dari yang paling sedikit menipu, jawaban asli terakhir
    fn order(&self) -> Vec<Vec<usize>> {
        let n = |k: usize| self.picks.iter().filter(|p| **p == Some(k)).count();
        let (mut fakes, real): (Vec<usize>, Vec<usize>) = (0..self.options.len()).partition(|&k| !self.options[k].1.is_empty());
        fakes.sort_by_key(|&k| n(k));
        let (quiet, picked): (Vec<usize>, Vec<usize>) = fakes.into_iter().partition(|&k| n(k) == 0);
        std::iter::once(quiet).chain(picked.into_iter().map(|k| vec![k])).chain(std::iter::once(real)).filter(|g| !g.is_empty()).collect()
    }

    fn love(&mut self, opt: usize, d: i64) {
        for a in self.options[opt].1.clone() { if let Some(i) = self.idx(a) { self.gained[i] += d; self.pts[i] += d; } }
    }
    fn mult(&self) -> i64 { if self.rounds > 1 && self.round + 1 == self.rounds { 2 } else { 1 } }

    /// pemain yang belum menulis jawaban palsu tetap boleh memilih
    fn voters_done(&self) -> bool { self.picks.iter().all(Option::is_some) }
}

impl Game for Bluff {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        match (a["a"].as_str(), &self.ph) {
            (Some("fake"), Ph::Write) if self.fakes[i].is_none() => {
                let Some(t) = text(a, "text", 40) else { return false };
                let (n, real) = (norm(&t), norm(self.answer()));
                if n.is_empty() { return false; }
                if n == real || (real.len() >= 5 && osa(&n, &real) <= 1) {
                    to(e, from, "too_real", json!({}));
                    return false;
                }
                self.fakes[i] = Some(t);
                if self.fakes.iter().all(Option::is_some) { self.to_vote(); }
                true
            }
            (Some("pick"), Ph::Vote) if self.picks[i].is_none() => {
                let Some(p) = a["i"].as_u64().map(|x| x as usize).filter(|&p| p < self.options.len()) else { return false };
                if self.options[p].1.contains(&from) { return false; } // tidak boleh memilih bualan sendiri
                self.picks[i] = Some(p);
                if self.voters_done() { self.reveal(); }
                true
            }
            (Some("like"), Ph::Reveal) => {
                let Some(p) = a["i"].as_u64().map(|x| x as usize).filter(|&p| p < self.options.len()) else { return false };
                if self.options[p].1.is_empty() || self.options[p].1.contains(&from) { return false; } // hanya bualan orang lain
                // boleh pindah pilihan; poinnya ikut pindah
                if let Some(old) = self.likes[i].replace(p) { self.love(old, -1); }
                self.love(p, 1);
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Write => self.to_vote(),
            Ph::Vote => self.reveal(),
            Ph::Reveal => {
                self.round += 1;
                if self.round >= self.rounds { self.ph = Ph::Over; self.until = None; } else { self.start(); }
            }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.idx(me);
        let reveal = matches!(self.ph, Ph::Reveal | Ph::Over);
        let q = &self.qs[self.round.min(self.rounds - 1)];
        let done: Vec<u32> = match self.ph {
            Ph::Write => self.ps.iter().zip(&self.fakes).filter(|(_, f)| f.is_some()).map(|(p, _)| p.id).collect(),
            _ => self.ps.iter().zip(&self.picks).filter(|(_, f)| f.is_some()).map(|(p, _)| p.id).collect(),
        };
        json!({
            "phase": match self.ph { Ph::Write => "write", Ph::Vote => "vote", Ph::Reveal => "reveal", Ph::Over => "over" },
            "round": self.round + 1, "rounds": self.rounds, "question": q.0,
            "answer": if reveal { json!(q.1) } else { Value::Null },
            "playing": mi.is_some(),
            "my_fake": mi.and_then(|i| self.fakes[i].clone()),
            "my_like": mi.and_then(|i| self.likes[i]), "mult": self.mult(), "step_ms": STEP_MS, "order": if reveal { self.order() } else { vec![] },
            "my_pick": mi.and_then(|i| self.picks[i]),
            "done": done,
            "options": self.options.iter().enumerate().map(|(k, (t, by))| {
                let mut o = json!({"text": t, "mine": by.contains(&me)});
                if reveal {
                    o["by"] = json!(by);
                    o["real"] = json!(by.is_empty());
                    o["likes"] = json!(self.likes.iter().filter(|l| **l == Some(k)).count());
                    o["pickers"] = json!(self.ps.iter().zip(&self.picks).filter(|(_, p)| **p == Some(k)).map(|(p, _)| p.id).collect::<Vec<_>>());
                }
                o
            }).collect::<Vec<_>>(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({"id": p.id, "name": p.name, "score": self.pts[i], "gained": if reveal { self.gained[i] } else { 0 }})).collect::<Vec<_>>(),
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
    fn hati_dan_ronde_dobel() {
        let db = crate::db::Db::open(":memory:");
        let ps = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Bluff::new(ps, &json!({"rounds": 2}), &db).unwrap();
        for round in 0..2 {
            for id in 1..=3 { assert!(g.action(id, false, &json!({"a": "fake", "text": format!("bualan {id}")}), &mut vec![])); }
            let at = |g: &Bluff, by: &[u32]| g.options.iter().position(|o| o.1 == by).unwrap();
            let (real, one) = (at(&g, &[]), at(&g, &[1]));
            for (id, p) in [(1, real), (2, one), (3, one)] { assert!(g.action(id, false, &json!({"a": "pick", "i": p}), &mut vec![])); }
            assert!(g.ph == Ph::Reveal);
            assert_eq!(g.order(), vec![{ let mut q = vec![at(&g, &[2]), at(&g, &[3])]; q.sort(); q }, vec![one], vec![real]]);
            assert!(g.view(1)["order"].as_array().unwrap().len() == 3);
            assert_eq!(g.gained, if round == 0 { vec![4, 0, 0] } else { vec![8, 0, 0] });
            assert!(!g.action(1, false, &json!({"a": "like", "i": one}), &mut vec![]), "bualan sendiri");
            assert!(!g.action(2, false, &json!({"a": "like", "i": real}), &mut vec![]), "jawaban asli");
            assert!(g.action(2, false, &json!({"a": "like", "i": one}), &mut vec![]));
            let three = at(&g, &[3]);
            assert!(g.action(2, false, &json!({"a": "like", "i": three}), &mut vec![]), "pindah hati");
            assert_eq!(g.gained[0], if round == 0 { 4 } else { 8 });
            g.tick(&mut vec![]);
        }
        assert!(g.ph == Ph::Over);
        assert_eq!(g.pts, vec![12, 0, 2]);
    }
}
