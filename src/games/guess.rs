//! "Tebak Coretan": satu menggambar, sisanya menebak.
//! Tiga pilihan kata: mudah x1, sedang x1.5, sulit x2 poin. Sebagian giliran membawa kejutan (kilat, satu warna, hemat goresan, dobel).
//! Mode tim: aturan sama, poin anggota dijumlah jadi poin tim.
use super::*;
use crate::db::Word;
use crate::fuzzy::{norm, osa};
use crate::seen::Seen;

#[derive(PartialEq)]
enum Ph { Pick, Draw, Reveal, Over }

#[derive(PartialEq, Clone, Copy)]
enum Twist { None, Fast, Color, Ink, Double }

const INK: usize = 8; // jumlah goresan di babak hemat goresan

pub struct Guess {
    ps: Vec<P>,
    pts: Vec<i64>,
    turn: usize,
    turns: usize,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    draw_ms: u64,
    words: Vec<Word>, // antrean kata, yang belum pernah dilihat di depan
    choices: Vec<Word>,
    word: Word,
    seen: Seen,
    twist: Twist,
    twists: bool,
    hints: Vec<usize>, // posisi huruf yang dibuka bertahap
    guessed: Vec<u32>,
    strokes: Vec<Value>,
    k: usize, // jumlah tim (0 = sendiri-sendiri)
}

impl Guess {
    pub fn new(ps: Vec<P>, s: &Value, db: &crate::db::Db) -> Result<Self, String> {
        let mut words = db.words();
        if words.len() < 3 { return Err("Bank kata kosong".into()); }
        let seen = Seen::new(db, s, "guess");
        seen.order(&mut words, |w| vec![&w.word]);
        let n = ps.len();
        let mut g = Guess {
            pts: vec![0; n], turn: 0, turns: n * num(s, "rounds", 2, 1, 5) as usize,
            ph: Ph::Pick, until: None, total: 0, draw_ms: num(s, "draw", 80, 30, 180) * 1000,
            words, choices: vec![], word: Word { word: String::new(), cat: String::new(), lvl: 1 }, seen, twist: Twist::None, twists: s["twist"] != "0", hints: vec![], guessed: vec![], strokes: vec![], k: teams(s, n), ps,
        };
        g.begin(&mut vec![]);
        Ok(g)
    }

    fn drawer(&self) -> &P { &self.ps[self.turn % self.ps.len()] }

    fn set(&mut self, ph: Ph, ms: u64) {
        self.ph = ph;
        self.total = ms;
        self.until = after(ms);
    }

    fn begin(&mut self, e: &mut Evs) {
        if self.turn >= self.turns {
            self.ph = Ph::Over;
            self.until = None;
            return;
        }
        // satu kata per tingkat; yang ditawarkan pindah ke belakang antrean supaya tidak ditawarkan lagi di game ini
        self.choices.clear();
        for lvl in 1..=3 {
            let i = self.words.iter().position(|w| w.lvl == lvl).unwrap_or(0);
            let w = self.words.remove(i);
            self.words.push(Word { word: w.word.clone(), cat: w.cat.clone(), lvl: w.lvl });
            self.choices.push(w);
        }
        self.twist = if !self.twists || self.turn == 0 { Twist::None } else {
            [Twist::None, Twist::None, Twist::None, Twist::Fast, Twist::Color, Twist::Ink, Twist::Double][fastrand::usize(..7)]
        };
        self.guessed.clear();
        self.strokes.clear();
        bc(e, "strokes", json!({"s": []}));
        self.set(Ph::Pick, 12_000);
    }

    fn pick(&mut self, i: usize) {
        self.word = self.choices.swap_remove(i.min(2));
        self.seen.mark(&self.word.word);
        let mut pos: Vec<usize> = self.word.word.char_indices().filter(|(_, c)| c.is_alphanumeric()).map(|(i, _)| i).collect();
        fastrand::shuffle(&mut pos);
        pos.truncate((pos.len() / 3).min(3));
        self.hints = pos;
        self.set(Ph::Draw, if self.twist == Twist::Fast { (self.draw_ms / 2).max(20_000) } else { self.draw_ms });
    }

    /// pengali poin x10 (kata sulit dan babak kejutan)
    fn mult(&self) -> i64 {
        [10, 15, 20][self.word.lvl.clamp(1, 3) as usize - 1] * match self.twist { Twist::Double => 20, Twist::None => 10, _ => 13 } / 10
    }

    fn mask(&self) -> String {
        let frac = 1.0 - left(self.until) as f64 / self.total.max(1) as f64;
        let open = [0.45, 0.65, 0.8].iter().filter(|&&f| frac >= f).count().min(self.hints.len());
        self.word.word.char_indices()
            .map(|(i, c)| if !c.is_alphanumeric() || self.hints[..open].contains(&i) { c } else { '_' })
            .collect()
    }

    fn end_turn(&mut self) {
        self.set(Ph::Reveal, 5000);
    }
}

impl Game for Guess {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let drawer = self.drawer().id;
        match (a["a"].as_str(), &self.ph) {
            (Some("pick"), Ph::Pick) if from == drawer => {
                self.pick(a["i"].as_u64().unwrap_or(0) as usize);
                true
            }
            (Some("stroke"), Ph::Draw) if from == drawer => {
                let s = &a["s"];
                let ok = s["c"].as_str().is_some_and(|c| c.len() <= 9)
                    && s["w"].as_f64().is_some_and(|w| (1.0..=60.0).contains(&w))
                    && s["p"].as_array().is_some_and(|p| p.len() <= 1000 && p.iter().all(Value::is_number));
                // babak kejutan: satu warna saja / jumlah goresan dibatasi (satu goresan dikirim berpotongan dengan id sama)
                let ok = ok && match self.twist {
                    Twist::Color => self.strokes.first().is_none_or(|x| x["c"] == s["c"]),
                    Twist::Ink => { let mut ids: Vec<u64> = self.strokes.iter().chain([s]).map(|x| x["id"].as_u64().unwrap_or(0)).collect(); ids.sort(); ids.dedup(); ids.len() <= INK }
                    _ => true,
                };
                if !ok { to(e, from, "strokes", json!({"s": self.strokes})); }
                if ok && self.strokes.len() < 3000 {
                    let s = json!({"id": s["id"].as_u64().unwrap_or(0), "c": s["c"], "w": s["w"], "p": s["p"]});
                    bc(e, "stroke", json!({"by": from, "s": s}));
                    self.strokes.push(s);
                }
                false
            }
            (Some(k @ ("undo" | "clear")), Ph::Draw) if from == drawer => {
                if k == "undo" {
                    // satu goresan dikirim berpotongan (id sama); undo hapus semuanya
                    let id = self.strokes.last().map(|x| x["id"].clone());
                    while self.strokes.last().is_some_and(|x| Some(&x["id"]) == id.as_ref()) { self.strokes.pop(); }
                } else { self.strokes.clear(); }
                bc(e, "strokes", json!({"s": self.strokes}));
                false
            }
            (Some("guess"), Ph::Draw) if from != drawer => {
                let Some(t) = text(a, "text", 60) else { return false };
                let Some(gi) = self.ps.iter().position(|p| p.id == from) else { return false };
                if self.guessed.contains(&from) { return false; }
                let (n, w) = (norm(&t), norm(&self.word.word));
                // harus persis (abaikan huruf besar/kecil, spasi, tanda baca). Toleransi typo hanya di "Jawab atau Dor!"
                let d = osa(&n, &w);
                if n == w {
                    let bonus = 50 + 50 * left(self.until) as i64 / self.total.max(1) as i64;
                    self.pts[gi] += bonus * self.mult() / 10;
                    let di = self.turn % self.ps.len();
                    self.pts[di] += 25 * self.mult() / 10;
                    self.guessed.push(from);
                    bc(e, "got", json!({"by": from}));
                    if self.guessed.len() + 1 >= self.ps.len() { self.end_turn(); }
                    true
                } else {
                    if w.len() >= 4 && d <= 2 { to(e, from, "close", json!({"text": t})); } else { bc(e, "guess", json!({"by": from, "text": t})); }
                    false
                }
            }
            _ => false,
        }
    }

    fn tick(&mut self, e: &mut Evs) {
        if self.until.is_some_and(|u| u > Instant::now()) { return; } // tick petunjuk huruf saja
        match self.ph {
            Ph::Pick => self.pick(fastrand::usize(..3)),
            Ph::Draw => self.end_turn(),
            Ph::Reveal => { self.turn += 1; self.begin(e); }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> {
        // tick tambahan saat petunjuk huruf terbuka, supaya mask ikut ter-update
        if self.ph == Ph::Draw {
            let start = self.until? - Duration::from_millis(self.total);
            for f in [0.45, 0.65, 0.8] {
                let t = start + Duration::from_millis((self.total as f64 * f) as u64);
                if t > Instant::now() { return Some(t.min(self.until?)); }
            }
        }
        self.until
    }

    fn view(&self, me: u32) -> Value {
        let drawer = self.drawer().id;
        let show = me == drawer || self.guessed.contains(&me) || matches!(self.ph, Ph::Reveal | Ph::Over);
        json!({
            "phase": match self.ph { Ph::Pick => "pick", Ph::Draw => "draw", Ph::Reveal => "reveal", Ph::Over => "over" },
            "drawer": drawer, "turn": self.turn + 1, "turns": self.turns,
            "choices": if me == drawer && self.ph == Ph::Pick { json!(self.choices.iter().map(|w| json!({"word": w.word, "cat": w.cat, "lvl": w.lvl})).collect::<Vec<_>>()) } else { json!([]) },
            "word": if show && self.ph != Ph::Pick { json!(self.word.word) } else { Value::Null },
            "cat": if self.ph == Ph::Pick { Value::Null } else { json!(self.word.cat) }, "lvl": self.word.lvl, "mult": self.mult(), "ink": INK,
            "twist": match self.twist { Twist::None => Value::Null, Twist::Fast => json!("fast"), Twist::Color => json!("color"), Twist::Ink => json!("ink"), Twist::Double => json!("double") },
            "mask": if self.ph == Ph::Draw { self.mask() } else { String::new() },
            "guessed": self.guessed,
            "players": self.ps.iter().zip(&self.pts).enumerate().map(|(i, (p, s))| json!({"id": p.id, "name": p.name, "score": s, "team": team(i, self.k)})).collect::<Vec<_>>(),
            "teams": self.k, "team_pts": team_sum(&self.pts, self.k),
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn sync(&self, _me: u32) -> Vec<Value> { vec![ev("strokes", json!({"s": self.strokes}))] }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &team_sum(&self.pts, self.k))}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn mode_tim() {
        let db = crate::db::Db::open(":memory:");
        let ps = (1..=4).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Guess::new(ps, &json!({"teams": "2", "rounds": 1}), &db).unwrap();
        g.pts = vec![10, 20, 30, 5];
        g.ph = Ph::Over;
        let sc: Vec<i64> = g.result().unwrap()["scores"].as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).collect();
        assert_eq!(sc, vec![40, 25, 40, 25]);
    }
    /// game demi game yang ditinggal di tengah jalan: kata yang sudah tampil tidak keluar lagi, pilihan selalu mudah/sedang/sulit
    #[test]
    fn kata_tidak_berulang() {
        let db = crate::db::Db::open(":memory:");
        let mut seen = std::collections::HashSet::new();
        for _ in 0..40 {
            let ps = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Guess::new(ps, &json!({"who": [7, 8]}), &db).unwrap();
            for turn in 0..4 {
                assert_eq!(g.choices.iter().map(|w| w.lvl).collect::<Vec<_>>(), [1, 2, 3]);
                assert!(g.choices.iter().all(|w| !seen.contains(&w.word)), "kata lama ditawarkan lagi");
                g.pick(turn % 3);
                assert!(seen.insert(g.word.word.clone()));
                g.turn += 1;
                g.begin(&mut vec![]);
            }
        }
    }
    #[test]
    fn kejutan_menggambar() {
        let db = crate::db::Db::open(":memory:");
        let ps = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Guess::new(ps, &json!({}), &db).unwrap();
        g.pick(0);
        let d = g.drawer().id;
        let mut e = vec![];
        let st = |id: u64, c: &str| json!({"a": "stroke", "s": {"id": id, "c": c, "w": 4, "p": [0.1, 0.1]}});
        g.twist = Twist::Color;
        g.action(d, false, &st(1, "#111111"), &mut e);
        g.action(d, false, &st(2, "#222222"), &mut e);
        assert_eq!(g.strokes.len(), 1, "warna kedua ditolak");
        g.twist = Twist::Ink;
        for i in 1..20 { g.action(d, false, &st(i, "#111111"), &mut e); g.action(d, false, &st(i, "#111111"), &mut e); }
        assert_eq!(g.strokes.last().unwrap()["id"], INK as u64);
        g.twist = Twist::Double; g.word.lvl = 3;
        let (o, w) = (g.ps.iter().find(|p| p.id != d).unwrap().id, g.word.word.clone());
        g.action(o, false, &json!({"a": "guess", "text": w}), &mut e);
        assert!((490..=500).contains(&g.pts.iter().sum::<i64>()), "100 + 25 poin dikali 4: {:?}", g.pts);
    }
}
