//! "Bohong!" (Cheat / BS): buang 1-4 kartu tertutup sambil mengaku angka wajib (A, 2, 3, ... K, lalu A lagi).
//! Setelah buangan, pemain lain punya beberapa detik untuk teriak "Bohong!": kartu dibuka, kalau ada yang bukan
//! angka itu pembuang mengambil seluruh tumpukan, kalau jujur penuduh yang mengambilnya.
//! Kartu habis dan lolos dari tuduhan (tidak dituduh, atau terbukti jujur) = menang.
use super::cards::*;
use super::*;
use std::collections::VecDeque;

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Play, Call, Reveal, Over }

struct Reveal { caller: usize, cards: Vec<Card>, lie: bool, taker: usize, took: usize }

const REVEAL_MS: u64 = 3000;

/// urutan angka wajib: A, 2, 3, ..., K, A, ...
fn next_rank(r: u8) -> u8 { if r == 14 { 2 } else { r + 1 } }
/// berapa giliran lagi angka `r` diminta kalau sekarang wajib `now` (0 = sekarang)
fn dist(now: u8, r: u8) -> u8 { (r + 13 - now) % 13 }
fn sort(h: &mut [Card]) { h.sort_by_key(|c| (c.r, c.s)); }

pub struct Bohong {
    ps: Vec<P>,
    decks: usize,
    turn_ms: u64,
    call_ms: u64,
    /// selalu terurut menurut angka: indeks dari klien = indeks di `hand` view
    hands: Vec<Vec<Card>>,
    pile: Vec<Card>,
    /// angka wajib untuk buangan berikutnya
    rank: u8,
    /// buangan terakhir: (pemain, jumlah kartu = kartu teratas tumpukan, angka yang diaku)
    last: Option<(usize, usize, u8)>,
    reveal: Option<Reveal>,
    cur: usize,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    winner: Option<usize>,
    log: VecDeque<String>,
    seq: u64,
}

impl Bohong {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let decks = if n <= 6 { 1 } else { 2 };
        let mut hands = vec![vec![]; n];
        for (k, c) in deck(decks).into_iter().enumerate() { hands[k % n].push(c); }
        for h in &mut hands { sort(h); }
        let mut g = Bohong {
            ps, decks, hands,
            turn_ms: num(s, "turn", 25, 10, 60) * 1000,
            call_ms: num(s, "call", 6, 3, 15) * 1000,
            pile: vec![], rank: 14, last: None, reveal: None, cur: 0, ph: Ph::Play, until: None, total: 0,
            winner: None, log: VecDeque::new(), seq: 0,
        };
        g.say(format!("Game dimulai dengan {decks} dek. Angka wajib pertama: A"));
        g.set(Ph::Play, g.turn_ms);
        g
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }

    fn play(&mut self, i: usize, idx: &[usize]) -> bool {
        if self.ph != Ph::Play || i != self.cur { return false; }
        let mut k = idx.to_vec();
        k.sort_unstable();
        k.dedup();
        if k.is_empty() || k.len() > 4 || k.len() != idx.len() || k.iter().any(|&x| x >= self.hands[i].len()) { return false; }
        for &x in k.iter().rev() {
            let c = self.hands[i].remove(x);
            self.pile.push(c);
        }
        let n = k.len();
        self.last = Some((i, n, self.rank));
        self.reveal = None;
        let nm = self.name(i);
        self.say(format!("{nm} membuang {n} kartu, mengaku {}", rank_str(self.rank)));
        self.rank = next_rank(self.rank);
        self.set(Ph::Call, self.call_ms);
        true
    }

    fn call(&mut self, j: usize) -> bool {
        let Some((by, n, r)) = self.last else { return false };
        if self.ph != Ph::Call || j == by { return false; }
        let cards = self.pile[self.pile.len() - n..].to_vec();
        let lie = cards.iter().any(|c| c.r != r);
        let taker = if lie { by } else { j };
        let took = self.pile.len();
        let mut pile = std::mem::take(&mut self.pile);
        self.hands[taker].append(&mut pile);
        sort(&mut self.hands[taker]);
        let (cn, bn) = (self.name(j), self.name(by));
        self.say(format!("{cn} menuduh {bn} bohong!"));
        if lie { self.say(format!("{bn} ketahuan bohong, ambil {took} kartu")); }
        else { self.say(format!("{bn} ternyata jujur! {cn} ambil {took} kartu")); }
        self.reveal = Some(Reveal { caller: j, cards, lie, taker, took });
        self.set(Ph::Reveal, REVEAL_MS);
        true
    }

    /// jendela tuduhan / pembukaan kartu selesai: pembuang menang kalau kartunya habis, kalau tidak giliran berikutnya
    fn advance(&mut self) {
        let Some((by, _, _)) = self.last else { return };
        if self.hands[by].is_empty() {
            self.winner = Some(by);
            self.ph = Ph::Over;
            self.until = None;
            self.total = 0;
            let nm = self.name(by);
            self.say(format!("{nm} menghabiskan kartu dan menang!"));
        } else {
            self.reveal = None;
            self.cur = (by + 1) % self.ps.len();
            self.set(Ph::Play, self.turn_ms);
        }
    }
}

impl Game for Bohong {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        match a["a"].as_str() {
            Some("play") => {
                let Some(v) = a["idx"].as_array() else { return false };
                let idx: Vec<usize> = v.iter().filter_map(|x| x.as_u64().map(|x| x as usize)).collect();
                idx.len() == v.len() && self.play(i, &idx)
            }
            Some("call") => self.call(i),
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Play => {
                let i = self.cur;
                let nm = self.name(i);
                self.say(format!("Waktu {nm} habis"));
                let h = &self.hands[i];
                let k = h.iter().position(|c| c.r == self.rank).unwrap_or_else(|| fastrand::usize(..h.len()));
                self.play(i, &[k]);
            }
            Ph::Call => {
                self.say("Tidak ada yang menuduh".into());
                self.advance();
            }
            Ph::Reveal => self.advance(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        let id = |i: usize| self.ps[i].id;
        json!({
            "phase": match self.ph { Ph::Play => "play", Ph::Call => "call", Ph::Reveal => "reveal", Ph::Over => "over" },
            "cur": id(self.cur), "rank": self.rank, "decks": self.decks,
            "last": self.last.map(|(by, n, r)| json!({"by": id(by), "count": n, "rank": r})),
            "pile": self.pile.len(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "count": self.hands[i].len(), "done": self.winner == Some(i),
            })).collect::<Vec<_>>(),
            "hand": mi.map(|i| cards_json(&self.hands[i])),
            "reveal": self.reveal.as_ref().map(|r| json!({
                "by": id(r.caller), "of": self.last.map(|l| id(l.0)), "cards": cards_json(&r.cards),
                "lie": r.lie, "taker": id(r.taker), "took": r.took,
            })),
            "winner": self.winner.map(id),
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        let w = self.winner?;
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| if i == w { 30 } else { (20 - self.hands[i].len() as i64).max(0) }).collect();
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.ps.iter().position(|p| p.id == id)?;
        let lv = level.clamp(1, 3) as usize - 1;
        let h = &self.hands[i];
        match self.ph {
            Ph::Call => {
                let (by, n, r) = self.last?;
                if by == i { return None; }
                let k = h.iter().filter(|c| c.r == r).count();
                let all = 4 * self.decks;
                // mustahil: kartu angka itu tidak sebanyak ini
                if n + k > all { return Some(json!({"a": "call"})); }
                let s = (n + k) as f64 / all as f64;
                let rest = self.hands[by].len();
                let mut p = if rest == 0 {
                    [0.35, 0.7, 0.9][lv]
                } else {
                    [0.06 + 0.1 * s, 0.03 + 0.4 * s * s, 0.02 + 0.7 * s * s][lv] + if lv > 0 { 0.3 / (rest as f64 + 1.0) } else { 0.0 }
                };
                // room memanggil bot satu per satu: makin banyak calon penuduh, makin kecil peluang tiap bot
                // (kecuali buangan terakhir yang menentukan kemenangan)
                if rest > 0 { p *= (3.0 / (self.ps.len() - 1) as f64).min(1.0); }
                (fastrand::f64() < p).then(|| json!({"a": "call"}))
            }
            Ph::Play if i == self.cur => {
                let mut idx: Vec<usize> = (0..h.len()).filter(|&k| h[k].r == self.rank).take(4).collect();
                // kartu untuk bohong: yang angkanya paling lama lagi diminta (level 1: acak)
                let mut far: Vec<usize> = (0..h.len()).filter(|&k| h[k].r != self.rank).collect();
                if lv == 0 { fastrand::shuffle(&mut far); } else { far.sort_by_key(|&k| std::cmp::Reverse(dist(self.rank, h[k].r))); }
                if idx.is_empty() {
                    let k = if lv > 0 && far.len() > 2 && fastrand::f64() < 0.15 { 2 } else { 1 };
                    idx = far[..k].to_vec();
                } else if lv > 0 && idx.len() < 4 && far.len() > 1 && fastrand::f64() < 0.25 {
                    // selipkan satu kartu bohong (tidak pernah di buangan terakhir)
                    idx.push(far[0]);
                }
                Some(json!({"a": "play", "idx": idx}))
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32) -> Bohong {
        Bohong::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &json!({}))
    }
    fn c(r: u8) -> Card { Card::new(r, 0) }
    fn act(g: &mut Bohong, id: u32, a: Value) -> bool { g.action(id, false, &a, &mut vec![]) }
    fn cards(g: &Bohong) -> usize { g.hands.iter().map(Vec::len).sum::<usize>() + g.pile.len() }

    #[test]
    fn bagi_kartu() {
        for (n, decks, most) in [(3, 1, 18), (6, 1, 9), (7, 2, 15), (12, 2, 9)] {
            let g = game(n);
            assert_eq!(g.decks, decks);
            assert_eq!(cards(&g), 52 * decks);
            let sizes: Vec<usize> = g.hands.iter().map(Vec::len).collect();
            assert_eq!(*sizes.iter().max().unwrap(), most);
            assert!(sizes.iter().max().unwrap() - sizes.iter().min().unwrap() <= 1);
            assert!(g.hands.iter().all(|h| h.windows(2).all(|w| (w[0].r, w[0].s) <= (w[1].r, w[1].s))), "tangan terurut");
            assert_eq!((g.rank, g.ph, g.cur), (14, Ph::Play, 0));
        }
    }

    #[test]
    fn urutan_angka() {
        let mut r = 14;
        let mut seq = vec![];
        for _ in 0..14 { r = next_rank(r); seq.push(r); }
        assert_eq!(seq, vec![2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 2]);
        assert_eq!((dist(14, 2), dist(2, 14), dist(13, 14)), (1, 12, 1));
        // tiap buangan menaikkan angka wajib, apa pun hasil tuduhannya
        let mut g = game(3);
        for (k, want) in [(0, 2), (1, 3), (2, 4)] {
            assert_eq!(g.cur, k);
            assert!(act(&mut g, k as u32 + 1, json!({"a": "play", "idx": [0]})));
            assert_eq!((g.rank, g.ph), (want, Ph::Call));
            if k == 1 { assert!(act(&mut g, 1, json!({"a": "call"}))); }
            g.tick(&mut vec![]);
            assert_eq!(g.ph, Ph::Play);
        }
        assert_eq!(g.last.unwrap().2, 3);
    }

    #[test]
    fn aksi_tidak_sah() {
        let mut g = game(3);
        assert!(!act(&mut g, 2, json!({"a": "play", "idx": [0]})), "bukan gilirannya");
        assert!(!act(&mut g, 1, json!({"a": "play", "idx": []})));
        assert!(!act(&mut g, 1, json!({"a": "play", "idx": [0, 1, 2, 3, 4]})));
        assert!(!act(&mut g, 1, json!({"a": "play", "idx": [0, 0]})));
        assert!(!act(&mut g, 1, json!({"a": "play", "idx": [99]})));
        assert!(!act(&mut g, 1, json!({"a": "play", "idx": ["x"]})));
        assert!(!act(&mut g, 2, json!({"a": "call"})), "belum ada buangan");
        assert!(act(&mut g, 1, json!({"a": "play", "idx": [0, 1]})));
        assert!(!act(&mut g, 1, json!({"a": "call"})), "tidak bisa menuduh diri sendiri");
        assert!(!act(&mut g, 2, json!({"a": "play", "idx": [0]})), "masih jendela tuduhan");
        assert!(!act(&mut g, 999, json!({"a": "call"})), "penonton");
    }

    #[test]
    fn ketahuan_bohong() {
        let mut g = game(3);
        g.hands[0] = vec![c(5), c(7)];
        g.pile = vec![c(2), c(3)];
        assert!(act(&mut g, 1, json!({"a": "play", "idx": [0]})));
        assert!(act(&mut g, 3, json!({"a": "call"})));
        assert!(!act(&mut g, 2, json!({"a": "call"})), "tuduhan pertama yang dihitung");
        assert_eq!(g.ph, Ph::Reveal);
        assert_eq!(g.hands[0].len(), 4);
        assert!(g.pile.is_empty());
        let v = g.view(2);
        assert_eq!(v["reveal"]["lie"], true);
        assert_eq!(v["reveal"]["taker"], 1);
        assert_eq!(v["reveal"]["by"], 3);
        assert_eq!(v["reveal"]["took"], 3);
        assert_eq!(v["reveal"]["cards"], json!([{"r": 5, "s": 0}]));
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.cur), (Ph::Play, 1));
        assert!(g.view(2)["reveal"].is_null());
    }

    #[test]
    fn jujur_penuduh_ambil() {
        let mut g = game(3);
        g.hands[0] = vec![c(3), c(14), Card::new(14, 2)];
        g.pile = vec![c(9)];
        let n1 = g.hands[1].len();
        assert!(act(&mut g, 1, json!({"a": "play", "idx": [1, 2]})));
        assert!(act(&mut g, 2, json!({"a": "call"})), "pemain berikutnya juga boleh menuduh");
        assert_eq!(g.view(1)["reveal"]["lie"], false);
        assert_eq!(g.hands[1].len(), n1 + 3);
        assert_eq!(g.hands[0], vec![c(3)]);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.cur, g.rank), (Ph::Play, 1, 2));
    }

    #[test]
    fn menang_setelah_lolos() {
        // tidak dituduh: menang saat jendela ditutup
        let mut g = game(3);
        g.hands[0] = vec![c(9)];
        assert!(act(&mut g, 1, json!({"a": "play", "idx": [0]})));
        assert!(g.winner.is_none() && g.result().is_none() && g.ph == Ph::Call);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.winner), (Ph::Over, Some(0)));
        let sc = g.result().unwrap()["scores"].clone();
        assert_eq!(sc[0], json!([1, 30]));
        assert_eq!(sc[1][1].as_i64().unwrap(), (20 - g.hands[1].len() as i64).max(0));
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Over);
        assert!(g.bot(2, 3).is_none() && g.deadline().is_none());
        // bohong di kartu terakhir dan ketahuan: ambil tumpukan, lanjut
        let mut g = game(3);
        g.hands[0] = vec![c(9)];
        act(&mut g, 1, json!({"a": "play", "idx": [0]}));
        act(&mut g, 2, json!({"a": "call"}));
        g.tick(&mut vec![]);
        assert!(g.winner.is_none() && g.ph == Ph::Play && !g.hands[0].is_empty());
        // jujur di kartu terakhir dan dituduh: menang setelah kartu dibuka
        let mut g = game(3);
        g.hands[0] = vec![c(14)];
        act(&mut g, 1, json!({"a": "play", "idx": [0]}));
        act(&mut g, 3, json!({"a": "call"}));
        assert!(g.winner.is_none() && g.ph == Ph::Reveal);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.winner), (Ph::Over, Some(0)));
        assert_eq!(g.view(2)["winner"], 1);
        assert_eq!(g.view(2)["players"][0]["done"], true);
    }

    #[test]
    fn waktu_habis_main_otomatis() {
        let mut g = game(3);
        g.hands[0] = vec![c(3), c(14), c(9)];
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Call);
        assert_eq!(g.pile.last(), Some(&c(14)), "kartu jujur dipilih kalau ada");
        assert_eq!(g.hands[0], vec![c(3), c(9)]);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.cur), (Ph::Play, 1));
        g.hands[1] = vec![c(5), c(6)];
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.hands[1].len(), g.pile.len()), (Ph::Call, 1, 2));
    }

    #[test]
    fn tampilan_tidak_bocor() {
        let mut g = game(4);
        let ranks = |v: &Value| v.to_string().matches("\"r\":").count();
        for _ in 0..2 {
            let v = g.view(999);
            assert!(v["hand"].is_null());
            assert_eq!(ranks(&v), 0, "penonton tidak melihat kartu apa pun");
            let v = g.view(2);
            assert_eq!(v["hand"].as_array().unwrap().len(), g.hands[1].len());
            assert_eq!(ranks(&v), g.hands[1].len(), "hanya tanganku");
            assert!(v["players"].as_array().unwrap().iter().all(|p| p.get("hand").is_none() && p.get("cards").is_none()));
            assert!(v["pile"].is_u64());
            act(&mut g, 1, json!({"a": "play", "idx": [0, 1]}));
        }
        assert_eq!(g.view(999)["last"], json!({"by": 1, "count": 2, "rank": 14}));
        assert_eq!(g.view(999)["phase"], "call");
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for level in [1, 3, 2] {
            for _ in 0..20 {
                let mut g = game(5);
                let mut steps = 0;
                while g.result().is_none() {
                    steps += 1;
                    assert!(steps < 20_000, "game bot harus selesai (level {level})");
                    let mut acted = false;
                    for p in 0..g.ps.len() {
                        let id = g.ps[p].id;
                        if let Some(a) = g.bot(id, level) {
                            assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
                            acted = true;
                            break;
                        }
                    }
                    if !acted { g.tick(&mut vec![]); }
                    assert_eq!(cards(&g), 52, "jumlah kartu tetap");
                }
                assert!(g.winner.is_some_and(|w| g.hands[w].is_empty()));
            }
        }
        // 12 pemain, 2 dek
        let mut g = game(12);
        let mut steps = 0;
        while g.result().is_none() {
            steps += 1;
            assert!(steps < 50_000);
            if !(0..12).any(|p| { let id = g.ps[p].id; g.bot(id, 3).is_some_and(|a| g.action(id, false, &a, &mut vec![])) }) { g.tick(&mut vec![]); }
            assert_eq!(cards(&g), 104);
        }
    }
}
