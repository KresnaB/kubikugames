//! "Siapa Penyusup" (Undercover): Warga dapat kata yang sama, Penyusup dapat kata mirip, Mr. White tidak dapat kata
//! (dan tahu perannya). Ronde: petunjuk satu kata bergiliran -> diskusi di obrolan -> voting wajib.
//! Suara terbanyak tereliminasi; seri = voting ulang di antara yang seri (seri lagi = diundi).
//! Mr. White yang tereliminasi boleh menebak kata Warga; benar = Mr. White langsung menang sendirian.
//! Warga menang kalau semua Penyusup & Mr. White tersingkir; Penyusup/Mr. White yang masih hidup menang
//! kalau Warga tinggal satu. Poin menang: Warga 2, Penyusup 10, Mr. White 6.
use super::*;

#[derive(PartialEq)]
enum Ph { Clue, Discuss, Vote, Guess, Result, Over }

#[derive(PartialEq, Clone, Copy)]
enum Win { Civ, Inf, White }

const CIV: u8 = 0;
const UND: u8 = 1;
const WHITE: u8 = 2;
const ROLE: [&str; 3] = ["civ", "under", "white"];

pub struct Impostor {
    ps: Vec<P>,
    alive: Vec<bool>,
    role: Vec<u8>,
    civ_word: String,
    imp_word: String,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    cur: usize,
    given: usize,
    round: u64,
    clues: Vec<(u32, String, u64)>,
    ready: Vec<bool>,                // siap voting saat diskusi
    cands: Vec<usize>,               // yang boleh dipilih (voting ulang = hanya yang seri)
    revote: bool,
    votes: Vec<Option<u32>>,
    tally: Vec<(u32, usize)>,
    last_out: Option<u32>,
    drawn: bool,                     // seri dua kali, yang tereliminasi diundi
    guess: Option<(String, bool)>,
    win: Option<Win>,
    clue_ms: u64,
    talk_ms: u64,
    vote_ms: u64,
}

fn norm(s: &str) -> String { s.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ") }

/// komposisi: "auto" = saran (4-7 pemain: 1 Penyusup + 1 Mr. White, 8+: 2 Penyusup + 1 Mr. White).
/// Penyusup + Mr. White maksimal separuh pemain, Penyusup minimal 1.
fn comp(n: usize, s: &Value) -> (usize, usize) {
    let pick = |k: &str, auto: usize, hi: usize| s.get(k).and_then(|v| v.as_str()?.parse().ok().or(v.as_u64().map(|x| x as usize))).unwrap_or(auto).min(hi);
    let cap = (n / 2).max(1);
    let under = pick("under", if n >= 8 { 2 } else { 1 }, 3).clamp(1, cap);
    let white = pick("white", 1, 2).min(cap - under);
    (under, white)
}

impl Impostor {
    pub fn new(ps: Vec<P>, s: &Value, db: &crate::db::Db) -> Result<Self, String> {
        let mut pairs = db.pairs();
        if pairs.is_empty() { return Err("Bank pasangan kata kosong".into()); }
        // tiap kata dihitung sendiri: "bakso/mie ayam" lalu "bakso/siomay" juga terasa mengulang
        let seen = crate::seen::Seen::new(db, s, "impostor");
        seen.order(&mut pairs, |p| vec![&p.0, &p.1]);
        let (mut a, mut b) = pairs.swap_remove(0);
        seen.mark(&a);
        seen.mark(&b);
        if fastrand::bool() { std::mem::swap(&mut a, &mut b); }
        let n = ps.len();
        let (under, white) = comp(n, s);
        let mut order: Vec<usize> = (0..n).collect();
        fastrand::shuffle(&mut order);
        let mut role = vec![CIV; n];
        for &i in &order[..under] { role[i] = UND; }
        for &i in &order[under..under + white] { role[i] = WHITE; }
        let clue_ms = num(s, "clue", 30, 10, 90) * 1000;
        let mut g = Impostor {
            alive: vec![true; n], role, civ_word: a, imp_word: b,
            ph: Ph::Clue, until: after(clue_ms), total: clue_ms, cur: 0, given: 0, round: 1,
            clues: vec![], ready: vec![false; n], cands: vec![], revote: false, votes: vec![None; n], tally: vec![],
            last_out: None, drawn: false, guess: None, win: None,
            clue_ms, talk_ms: num(s, "talk", 60, 15, 300) * 1000, vote_ms: num(s, "vote", 45, 15, 180) * 1000, ps,
        };
        g.cur = (0..n).find(|&i| g.role[i] != WHITE).unwrap_or(0); // Mr. White tidak membuka ronde pertama
        Ok(g)
    }

    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn alive_n(&self) -> usize { self.alive.iter().filter(|&&a| a).count() }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn word(&self, i: usize) -> Option<&String> {
        match self.role[i] { CIV => Some(&self.civ_word), UND => Some(&self.imp_word), _ => None }
    }

    fn next_alive(&mut self) {
        let n = self.ps.len();
        for k in 1..=n {
            let i = (self.cur + k) % n;
            if self.alive[i] { self.cur = i; return; }
        }
    }

    /// satu kata, minimal 2 huruf tanpa angka (bukan huruf awal / jumlah huruf), belum dipakai di ronde ini,
    /// dan tidak menyebut atau mengeja (sebagian) kata rahasianya sendiri
    fn clue_ok(&self, i: usize, t: &str) -> bool {
        let low = t.to_lowercase();
        if t.contains(char::is_whitespace) || low.chars().count() < 2 || low.chars().any(|c| c.is_numeric()) { return false; }
        if self.clues.iter().any(|c| c.2 == self.round && c.1.to_lowercase() == low) { return false; }
        self.word(i).is_none_or(|w| !w.to_lowercase().split_whitespace()
            .any(|x| x.contains(low.as_str()) || (x.chars().count() >= 3 && low.contains(x))))
    }

    fn give(&mut self, clue: String) {
        self.clues.push((self.ps[self.cur].id, clue, self.round));
        self.given += 1;
        if self.given >= self.alive_n() {
            self.ready = vec![false; self.ps.len()];
            self.set(Ph::Discuss, self.talk_ms);
        } else {
            self.next_alive();
            self.set(Ph::Clue, self.clue_ms);
        }
    }

    fn start_vote(&mut self, cands: Vec<usize>, revote: bool) {
        self.cands = cands;
        self.revote = revote;
        self.votes = vec![None; self.ps.len()];
        self.set(Ph::Vote, self.vote_ms);
    }

    fn can_vote(&self, i: usize, t: usize) -> bool { self.alive[i] && t != i && self.cands.contains(&t) }

    fn count(&mut self) {
        // voting wajib: yang belum memilih saat waktu habis dipilihkan acak
        for i in 0..self.ps.len() {
            if self.alive[i] && self.votes[i].is_none() {
                let ok: Vec<usize> = self.cands.iter().copied().filter(|&t| self.can_vote(i, t)).collect();
                if !ok.is_empty() { self.votes[i] = Some(self.ps[ok[fastrand::usize(..ok.len())]].id); }
            }
        }
        let mut t: Vec<(u32, usize)> = vec![];
        for v in self.votes.iter().flatten() {
            match t.iter_mut().find(|x| x.0 == *v) { Some(x) => x.1 += 1, None => t.push((*v, 1)) }
        }
        t.sort_by(|a, b| b.1.cmp(&a.1));
        let top: Vec<usize> = t.iter().filter(|x| x.1 == t[0].1).map(|x| self.idx(x.0).unwrap()).collect();
        self.tally = t;
        self.drawn = false;
        if top.len() > 1 && !self.revote { return self.start_vote(top, true); }
        self.drawn = top.len() > 1;
        let out = top[fastrand::usize(..top.len())];
        self.alive[out] = false;
        self.last_out = Some(self.ps[out].id);
        self.guess = None;
        if self.role[out] == WHITE { return self.set(Ph::Guess, 30000); }
        self.settle();
    }

    fn settle(&mut self) {
        if self.win.is_none() {
            let inf = (0..self.ps.len()).filter(|&i| self.alive[i] && self.role[i] != CIV).count();
            let civ = self.alive_n() - inf;
            if inf == 0 { self.win = Some(Win::Civ); } else if civ <= 1 { self.win = Some(Win::Inf); }
        }
        self.set(Ph::Result, 6000);
    }

    fn next_round(&mut self) {
        self.round += 1;
        self.given = 0;
        self.next_alive();
        self.set(Ph::Clue, self.clue_ms);
    }

    fn winner(&self, i: usize) -> bool {
        match self.win {
            Some(Win::Civ) => self.role[i] == CIV,
            Some(Win::Inf) => self.role[i] != CIV && self.alive[i],
            Some(Win::White) => Some(self.ps[i].id) == self.last_out,
            None => false,
        }
    }
}

impl Game for Impostor {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        match (a["a"].as_str(), &self.ph) {
            (Some("clue"), Ph::Clue) if i == self.cur => match text(a, "text", 20) {
                Some(t) if self.clue_ok(i, &t) => { self.give(t); true }
                _ => false,
            },
            (Some("ready"), Ph::Discuss) if self.alive[i] && !self.ready[i] => {
                self.ready[i] = true;
                if (0..self.ps.len()).all(|k| !self.alive[k] || self.ready[k]) {
                    self.start_vote((0..self.ps.len()).filter(|&k| self.alive[k]).collect(), false);
                }
                true
            }
            (Some("vote"), Ph::Vote) if self.votes[i].is_none() => {
                let Some(t) = a["id"].as_u64().and_then(|x| self.idx(x as u32)) else { return false };
                if !self.can_vote(i, t) { return false; }
                self.votes[i] = Some(self.ps[t].id);
                if (0..self.ps.len()).all(|k| !self.alive[k] || self.votes[k].is_some()) { self.count(); }
                true
            }
            (Some("guess"), Ph::Guess) if self.last_out == Some(from) => match text(a, "text", 40) {
                Some(t) => {
                    let ok = norm(&t) == norm(&self.civ_word);
                    if ok { self.win = Some(Win::White); }
                    self.guess = Some((t, ok));
                    self.settle();
                    true
                }
                None => false,
            },
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Clue => self.give("(diam saja)".into()),
            Ph::Discuss => self.start_vote((0..self.ps.len()).filter(|&k| self.alive[k]).collect(), false),
            Ph::Vote => self.count(),
            Ph::Guess => self.settle(),
            Ph::Result => {
                if self.win.is_some() { self.ph = Ph::Over; self.until = None; } else { self.next_round(); }
            }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    /// pemain yang tereliminasi tidak boleh ikut diskusi (obrolan) sampai game selesai
    fn can_chat(&self, id: u32) -> bool { self.ph == Ph::Over || self.idx(id).is_none_or(|i| self.alive[i]) }

    fn view(&self, me: u32) -> Value {
        let over = self.ph == Ph::Over;
        let mi = self.idx(me);
        let n_role = |r: u8| self.role.iter().filter(|&&x| x == r).count();
        let ids = |f: &dyn Fn(usize) -> bool| (0..self.ps.len()).filter(|&i| f(i)).map(|i| self.ps[i].id).collect::<Vec<_>>();
        json!({
            "phase": match self.ph { Ph::Clue => "clue", Ph::Discuss => "discuss", Ph::Vote => "vote", Ph::Guess => "guess", Ph::Result => "result", Ph::Over => "over" },
            "word": mi.and_then(|i| self.word(i)), "white": mi.is_some_and(|i| self.role[i] == WHITE),
            "n_under": n_role(UND), "n_white": n_role(WHITE),
            "round": self.round, "cur": self.ps[self.cur].id,
            "players": self.ps.iter().zip(&self.alive).map(|(p, a)| json!({"id": p.id, "name": p.name, "alive": a})).collect::<Vec<_>>(),
            "clues": self.clues.iter().map(|(b, t, r)| json!({"by": b, "text": t, "round": r})).collect::<Vec<_>>(),
            "ready": ids(&|i| self.ready[i]),
            "cands": ids(&|i| self.cands.contains(&i)), "revote": self.revote,
            "voted": ids(&|i| self.votes[i].is_some()),
            "my_vote": mi.and_then(|i| self.votes[i]),
            "tally": if matches!(self.ph, Ph::Result | Ph::Over) || (self.ph == Ph::Vote && self.revote) { json!(self.tally) } else { json!([]) },
            "last_out": self.last_out, "drawn": self.drawn,
            "last_role": self.last_out.and_then(|o| self.idx(o)).map(|i| ROLE[self.role[i] as usize]),
            "guess": self.guess.as_ref().map(|(t, ok)| json!({"text": t, "ok": ok})),
            "win": if over { json!(self.win.map(|w| match w { Win::Civ => "civ", Win::Inf => "inf", Win::White => "white" })) } else { Value::Null },
            "winners": if over { json!(ids(&|i| self.winner(i))) } else { Value::Null },
            "roles": if over { json!(self.ps.iter().zip(&self.role).map(|(p, r)| json!([p.id, ROLE[*r as usize]])).collect::<Vec<_>>()) } else { Value::Null },
            "words": if over { json!([self.civ_word, self.imp_word]) } else { Value::Null },
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        if self.ph != Ph::Over { return None; }
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| if !self.winner(i) { 0 } else { [2, 10, 6][self.role[i] as usize] }).collect();
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn game(n: u32, s: Value) -> Impostor {
        let db = crate::db::Db::open(":memory:");
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Impostor::new(ps, &s, &db).unwrap()
    }
    /// semua beri petunjuk lalu siap voting
    fn to_vote(g: &mut Impostor, e: &mut Evs) {
        while g.ph == Ph::Clue {
            let id = g.ps[g.cur].id;
            assert!(g.action(id, false, &json!({"a": "clue", "text": format!("zzyz{}", (b'a' + g.given as u8) as char)}), e));
        }
        for i in 0..g.ps.len() { if g.alive[i] { g.action(g.ps[i].id, false, &json!({"a": "ready"}), e); } }
        assert!(g.ph == Ph::Vote);
    }
    fn role_ids(g: &Impostor, r: u8) -> Vec<u32> { (0..g.ps.len()).filter(|&i| g.role[i] == r).map(|i| g.ps[i].id).collect() }
    /// semua yang hidup memilih `t` (t sendiri memilih orang lain yang masih boleh dipilih)
    fn vote_all(g: &mut Impostor, t: u32, e: &mut Evs) {
        for i in 0..g.ps.len() {
            if !g.alive[i] { continue; }
            let id = g.ps[i].id;
            let pick = if id == t { g.cands.iter().map(|&c| g.ps[c].id).find(|&c| c != t).unwrap() } else { t };
            g.action(id, false, &json!({"a": "vote", "id": pick}), e);
        }
    }

    #[test]
    fn komposisi() {
        let c = |n, s: Value| comp(n, &s);
        assert_eq!(c(4, json!({})), (1, 1));
        assert_eq!(c(7, json!({})), (1, 1));
        assert_eq!(c(8, json!({})), (2, 1));
        assert_eq!(c(8, json!({"under": "3", "white": "2"})), (3, 1));
        assert_eq!(c(5, json!({"under": "1", "white": "0"})), (1, 0));
        assert_eq!(c(4, json!({"under": "3", "white": "2"})), (2, 0));
        let g = game(6, json!({}));
        assert_ne!(g.role[g.cur], WHITE);
    }

    #[test]
    fn aturan_petunjuk() {
        let mut e = Evs::default();
        let mut g = game(5, json!({}));
        let id = g.ps[g.cur].id;
        let w = g.word(g.cur).unwrap().split_whitespace().next().unwrap().to_uppercase();
        for bad in ["dua kata", "K", "5huruf", w.as_str(), &w[..2.min(w.len())]] {
            assert!(!g.action(id, false, &json!({"a": "clue", "text": bad}), &mut e), "{bad} harusnya ditolak");
        }
        assert!(g.action(id, false, &json!({"a": "clue", "text": "Zzyzx"}), &mut e));
        let id = g.ps[g.cur].id;
        assert!(!g.action(id, false, &json!({"a": "clue", "text": "zzyzx"}), &mut e), "ulang di ronde yang sama");
    }

    #[test]
    fn seri_lalu_voting_ulang() {
        let mut e = Evs::default();
        let mut g = game(4, json!({"white": "0"}));
        to_vote(&mut g, &mut e);
        // 1&2 saling pilih, 3 pilih 1, 4 pilih 2 -> seri 2-2
        for (v, t) in [(1, 2), (2, 1), (3, 1), (4, 2)] { assert!(g.action(v, false, &json!({"a": "vote", "id": t}), &mut e)); }
        assert!(g.ph == Ph::Vote && g.revote && g.alive.iter().all(|&a| a));
        assert!(!g.action(3, false, &json!({"a": "vote", "id": 4}), &mut e), "hanya yang seri yang boleh dipilih");
        for (v, t) in [(1, 2), (2, 1), (3, 1), (4, 1)] { g.action(v, false, &json!({"a": "vote", "id": t}), &mut e); }
        assert_eq!(g.last_out, Some(1));
    }

    #[test]
    fn mr_white_menebak_benar_menang_sendiri() {
        let mut e = Evs::default();
        let mut g = game(5, json!({}));
        let wid = role_ids(&g, WHITE)[0];
        to_vote(&mut g, &mut e);
        vote_all(&mut g, wid, &mut e);
        assert!(g.ph == Ph::Guess && !g.can_chat(wid));
        let cw = g.civ_word.to_uppercase();
        assert!(g.action(wid, false, &json!({"a": "guess", "text": format!("  {cw} ")}), &mut e));
        g.tick(&mut e);
        let r = g.result().unwrap();
        let pts: Vec<(u32, i64)> = serde_json::from_value(r["scores"].clone()).unwrap();
        assert!(pts.iter().all(|&(id, p)| p == if id == wid { 6 } else { 0 }));
    }

    #[test]
    fn kondisi_menang() {
        let mut e = Evs::default();
        // 5 pemain: 1 penyusup, 1 Mr. White, 3 warga. Singkirkan warga sampai tersisa 1 -> penyusup & Mr. White menang bersama
        let mut g = game(5, json!({}));
        let civ = role_ids(&g, CIV);
        for (k, &c) in civ[..2].iter().enumerate() {
            to_vote(&mut g, &mut e);
            vote_all(&mut g, c, &mut e);
            assert!(g.ph == Ph::Result);
            if k == 0 { assert!(g.win.is_none(), "2 warga + penyusup + Mr. White: lanjut"); g.tick(&mut e); }
        }
        g.tick(&mut e);
        let r = g.result().unwrap();
        let pts: Vec<(u32, i64)> = serde_json::from_value(r["scores"].clone()).unwrap();
        let p = |id| pts.iter().find(|x| x.0 == id).unwrap().1;
        assert_eq!((p(role_ids(&g, UND)[0]), p(role_ids(&g, WHITE)[0]), p(civ[2])), (10, 6, 0));

        // Warga menang kalau penyusup tersingkir (Mr. White tidak ada)
        let mut g = game(4, json!({"white": "0"}));
        let u = role_ids(&g, UND)[0];
        to_vote(&mut g, &mut e);
        vote_all(&mut g, u, &mut e);
        g.tick(&mut e);
        let pts: Vec<(u32, i64)> = serde_json::from_value(g.result().unwrap()["scores"].clone()).unwrap();
        assert!(pts.iter().all(|&(id, p)| p == if id == u { 0 } else { 2 }));
    }

    #[test]
    fn penyusup_tersingkir_game_lanjut() {
        let mut e = Evs::default();
        // 8 pemain: 2 penyusup + 1 Mr. White. Penyusup pertama tersingkir -> terungkap, game lanjut
        let mut g = game(8, json!({}));
        let und = role_ids(&g, UND);
        to_vote(&mut g, &mut e);
        vote_all(&mut g, und[0], &mut e);
        assert!(g.ph == Ph::Result && g.win.is_none());
        assert_eq!(g.view(1)["last_role"], json!("under"));
        g.tick(&mut e);
        assert!(g.ph == Ph::Clue);
        // penyusup kedua & Mr. White tersingkir -> Warga menang
        for t in [und[1], role_ids(&g, WHITE)[0]] {
            if g.ph == Ph::Result { g.tick(&mut e); }
            to_vote(&mut g, &mut e);
            vote_all(&mut g, t, &mut e);
            if g.ph == Ph::Guess { g.action(t, false, &json!({"a": "guess", "text": "pasti salah"}), &mut e); }
        }
        assert!(g.win == Some(Win::Civ));
    }

    #[test]
    fn voting_wajib_saat_waktu_habis() {
        let mut e = Evs::default();
        let mut g = game(6, json!({}));
        to_vote(&mut g, &mut e);
        g.tick(&mut e); // tidak ada yang memilih: semua dipilihkan acak, tetap ada yang tersingkir
        if g.ph == Ph::Vote { g.tick(&mut e); } // seri -> voting ulang -> diundi kalau seri lagi
        assert_eq!(g.alive_n(), 5);
    }
}
