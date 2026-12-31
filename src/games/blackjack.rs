//! "Blackjack": semua pemain melawan bandar komputer sekaligus (taruhan & main bersamaan, tanpa giliran).
//! Shoe 6 dek (dikocok ulang sebelum ronde kalau sisa < 25%). Bandar stand di 17 (termasuk soft 17), peek blackjack
//! kalau kartu terbukanya A atau bernilai 10. Blackjack dibayar 3:2, menang 1:1, seri = taruhan kembali.
//! Double (2 kartu pertama, juga setelah split), split sekali (kartu bernilai sama, A split dapat 1 kartu).
//! Chip dipotong saat taruhan dikunci; saat settle chip menerima taruhan + hasil (kalah = 0).
use super::cards::*;
use super::*;
use std::collections::VecDeque;

const DECKS: usize = 6;
const MIN_BET: i64 = 10;
const DEAL_MS: u64 = 1500;
const DRAW_MS: u64 = 800;
const SETTLE_MS: u64 = 4000;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Bet, Deal, Play, Dealer, Settle, Over }

#[derive(Clone, Copy, PartialEq, Debug)]
enum Res { Win, Lose, Push, Bj }

#[derive(Clone, Default)]
struct Hand {
    cards: Vec<Card>,
    bet: i64,
    done: bool,
    doubled: bool,
    split: bool,
    res: Option<(Res, i64)>,
}

#[derive(Clone, Default)]
struct Pl {
    chips: i64,
    bet: i64,
    confirmed: bool,
    hands: Vec<Hand>,
    active: usize,
    out: bool,
    net: Option<i64>,
}

fn val(c: Card) -> u32 {
    match c.r { 14 => 11, 11..=13 => 10, r => r as u32 }
}
/// (total, soft): A dihitung 11 selama tidak lewat 21
fn value(cs: &[Card]) -> (u32, bool) {
    let hard: u32 = cs.iter().map(|&c| if c.r == 14 { 1 } else { val(c) }).sum();
    if cs.iter().any(|c| c.r == 14) && hard + 10 <= 21 { (hard + 10, true) } else { (hard, false) }
}
fn natural(cs: &[Card]) -> bool { cs.len() == 2 && value(cs).0 == 21 }

impl Hand {
    fn total(&self) -> u32 { value(&self.cards).0 }
    fn bust(&self) -> bool { self.total() > 21 }
    fn bj(&self) -> bool { !self.split && natural(&self.cards) }
}

pub struct Blackjack {
    ps: Vec<P>,
    pl: Vec<Pl>,
    shoe: Vec<Card>,
    dealer: Vec<Card>,
    reveal: bool,
    hide: bool, // opsi: taruhan pemain lain disembunyikan sampai ronde dibayar
    ph: Ph,
    round: u32,
    rounds: u32,
    turn_ms: u64,
    until: Option<Instant>,
    total: u64,
    log: VecDeque<String>,
    seq: u64,
}

impl Blackjack {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let chips = num(s, "chips", 1000, 100, 10000) as i64;
        let mut g = Blackjack {
            pl: vec![Pl { chips, ..Pl::default() }; ps.len()],
            ps, shoe: deck(DECKS), dealer: vec![], reveal: false, hide: s["hide"] == "1" || s["hide"] == 1, ph: Ph::Bet, round: 0,
            rounds: num(s, "rounds", 10, 1, 30) as u32, turn_ms: num(s, "turn", 20, 5, 60) * 1000,
            until: None, total: 0, log: VecDeque::new(), seq: 0,
        };
        g.start_round();
        g
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn draw(&mut self) -> Card {
        // ponytail: shoe habis di tengah ronde (12 pemain + split) = dek baru, komposisi 6 dek sedikit meleset
        if self.shoe.is_empty() { self.shoe = deck(DECKS); }
        self.shoe.pop().unwrap()
    }
    fn up(&self) -> u32 { self.dealer.first().map_or(0, |&c| val(c)) }

    fn start_round(&mut self) {
        for p in &mut self.pl {
            *p = Pl { chips: p.chips, out: p.chips <= 0, ..Pl::default() };
        }
        self.dealer.clear();
        self.reveal = false;
        if self.round >= self.rounds || self.pl.iter().all(|p| p.out) { return self.game_over(); }
        self.round += 1;
        if self.shoe.len() < DECKS * 52 / 4 {
            self.shoe = deck(DECKS);
            self.say("Kartu dikocok ulang".into());
        }
        self.say(format!("Ronde {}/{}", self.round, self.rounds));
        self.set(Ph::Bet, self.turn_ms);
    }

    fn game_over(&mut self) {
        self.ph = Ph::Over;
        self.until = None;
        self.total = 0;
        self.say("Permainan selesai!".into());
    }

    fn place(&mut self, i: usize, amount: i64) -> bool {
        let p = &mut self.pl[i];
        if p.out || amount < MIN_BET.min(p.chips) || amount > p.chips { return false; }
        p.bet = amount;
        p.confirmed = true;
        true
    }

    /// taruhan dikunci (semua konfirmasi atau waktu habis), lalu kartu dibagikan
    fn deal(&mut self) {
        for i in 0..self.pl.len() {
            let p = &mut self.pl[i];
            if p.out { continue; }
            if !p.confirmed { p.bet = MIN_BET.min(p.chips); p.confirmed = true; }
            p.chips -= p.bet;
            p.hands = vec![Hand { bet: p.bet, ..Hand::default() }];
        }
        for _ in 0..2 {
            for i in 0..self.pl.len() {
                if self.pl[i].out { continue; }
                let c = self.draw();
                self.pl[i].hands[0].cards.push(c);
            }
            let c = self.draw();
            self.dealer.push(c);
        }
        self.set(Ph::Deal, DEAL_MS);
    }

    /// selesai animasi bagi kartu: peek bandar, lalu fase main
    fn after_deal(&mut self) {
        if self.up() >= 10 && natural(&self.dealer) {
            self.reveal = true;
            self.say("Bandar Blackjack!".into());
            return self.settle();
        }
        for i in 0..self.pl.len() {
            if self.pl[i].out { continue; }
            if self.pl[i].hands[0].bj() { self.pl[i].hands[0].done = true; }
            self.advance(i);
        }
        self.set(Ph::Play, self.turn_ms);
        self.check_play();
    }

    /// tangan aktif berikutnya yang belum selesai
    fn advance(&mut self, i: usize) {
        let p = &mut self.pl[i];
        while p.active < p.hands.len() && p.hands[p.active].done { p.active += 1; }
    }
    fn done(&self, i: usize) -> bool { let p = &self.pl[i]; p.out || p.active >= p.hands.len() }
    fn check_play(&mut self) {
        if self.ph == Ph::Play && (0..self.pl.len()).all(|i| self.done(i)) { self.start_dealer(); }
    }

    /// aksi sah di tangan aktif pemain i (urutan tetap: hit, stand, double, split)
    fn legal(&self, i: usize) -> Vec<&'static str> {
        if self.ph != Ph::Play || self.done(i) { return vec![]; }
        let p = &self.pl[i];
        let h = &p.hands[p.active];
        let mut v = vec!["hit", "stand"];
        let two = h.cards.len() == 2;
        if two && p.chips >= h.bet { v.push("double"); }
        if two && p.hands.len() == 1 && val(h.cards[0]) == val(h.cards[1]) && p.chips >= h.bet { v.push("split"); }
        v
    }

    fn play(&mut self, i: usize, a: &str) -> bool {
        if !self.legal(i).contains(&a) { return false; }
        let nm = self.name(i);
        let k = self.pl[i].active;
        match a {
            "hit" => {
                let c = self.draw();
                self.pl[i].hands[k].cards.push(c);
            }
            "stand" => self.pl[i].hands[k].done = true,
            "double" => {
                let c = self.draw();
                let p = &mut self.pl[i];
                let h = &mut p.hands[k];
                p.chips -= h.bet;
                h.bet *= 2;
                h.doubled = true;
                h.cards.push(c);
                h.done = true;
                self.say(format!("{nm} double"));
            }
            "split" => {
                let (c1, c2) = (self.draw(), self.draw());
                let p = &mut self.pl[i];
                let bet = p.hands[0].bet;
                p.chips -= bet;
                let second = p.hands[0].cards.pop().unwrap();
                p.hands[0].split = true;
                p.hands[0].cards.push(c1);
                p.hands.push(Hand { cards: vec![second, c2], bet, split: true, ..Hand::default() });
                // A split: masing-masing hanya dapat 1 kartu
                if second.r == 14 { for h in &mut p.hands { h.done = true; } }
                self.say(format!("{nm} split"));
            }
            _ => return false,
        }
        // bust atau 21 = tangan selesai
        for h in self.pl[i].hands.iter_mut() {
            if h.total() >= 21 { h.done = true; }
        }
        let t = self.pl[i].hands[k].total();
        if t > 21 { self.say(format!("{nm} bust ({t})")); }
        self.advance(i);
        self.check_play();
        true
    }

    fn start_dealer(&mut self) {
        self.reveal = true;
        let (t, _) = value(&self.dealer);
        self.say(format!("Bandar membuka kartu: {t}"));
        self.set(Ph::Dealer, DRAW_MS);
    }
    /// bandar masih perlu ambil kartu? Tidak kalau semua tangan bust/blackjack.
    fn dealer_needs(&self) -> bool {
        value(&self.dealer).0 < 17 && self.pl.iter().flat_map(|p| &p.hands).any(|h| !h.bust() && !h.bj())
    }

    fn settle(&mut self) {
        let (d, _) = value(&self.dealer);
        let dbj = natural(&self.dealer);
        if !dbj { self.say(if d > 21 { format!("Bandar bust ({d})") } else { format!("Bandar {d}") }); }
        for i in 0..self.pl.len() {
            if self.pl[i].out { continue; }
            let p = &mut self.pl[i];
            let mut net = 0;
            let mut bj = false;
            for h in &mut p.hands {
                let t = h.total();
                let r = if dbj {
                    if h.bj() { Res::Push } else { Res::Lose }
                } else if h.bust() {
                    Res::Lose
                } else if h.bj() {
                    Res::Bj
                } else if d > 21 || t > d {
                    Res::Win
                } else if t == d { Res::Push } else { Res::Lose };
                let n = match r { Res::Win => h.bet, Res::Bj => h.bet * 3 / 2, Res::Push => 0, Res::Lose => -h.bet };
                bj |= r == Res::Bj;
                h.res = Some((r, n));
                p.chips += h.bet + n;
                net += n;
            }
            p.net = Some(net);
            let nm = self.name(i);
            let msg = match net {
                n if bj => format!("{nm} Blackjack! +{n}"),
                n if n > 0 => format!("{nm} menang +{n}"),
                n if n < 0 => format!("{nm} kalah {n}"),
                _ => format!("{nm} seri"),
            };
            self.say(msg);
        }
        self.set(Ph::Settle, SETTLE_MS);
    }

    fn hand_json(h: &Hand) -> Value {
        let (t, soft) = value(&h.cards);
        json!({
            "cards": cards_json(&h.cards), "value": t, "soft": soft && t < 21, "bet": h.bet, "done": h.done,
            "bust": t > 21, "blackjack": h.bj(), "doubled": h.doubled, "split": h.split,
            "result": h.res.map(|(r, _)| match r { Res::Win => "win", Res::Lose => "lose", Res::Push => "push", Res::Bj => "blackjack" }),
            "net": h.res.map(|(_, n)| n),
        })
    }

    /// strategi dasar S17 multi-dek (double setelah split boleh). `up` = nilai kartu terbuka bandar (A = 11).
    fn basic(cards: &[Card], up: u32, can_double: bool, can_split: bool) -> &'static str {
        let (t, soft) = value(cards);
        let dbl = |or: &'static str| if can_double { "double" } else { or };
        if can_split {
            let r = val(cards[0]);
            let split = match r {
                11 | 8 => true,
                9 => matches!(up, 2..=6 | 8 | 9),
                7 | 3 | 2 => up <= 7,
                6 => up <= 6,
                4 => matches!(up, 5 | 6),
                _ => false,
            };
            if split { return "split"; }
        }
        if soft {
            return match t {
                19.. => "stand",
                18 => if (3..=6).contains(&up) { dbl("stand") } else if up <= 8 { "stand" } else { "hit" },
                17 => if (3..=6).contains(&up) { dbl("hit") } else { "hit" },
                15 | 16 => if (4..=6).contains(&up) { dbl("hit") } else { "hit" },
                _ => if (5..=6).contains(&up) { dbl("hit") } else { "hit" },
            };
        }
        match t {
            17.. => "stand",
            13..=16 => if up <= 6 { "stand" } else { "hit" },
            12 => if (4..=6).contains(&up) { "stand" } else { "hit" },
            11 => if up <= 10 { dbl("hit") } else { "hit" },
            10 => if up <= 9 { dbl("hit") } else { "hit" },
            9 => if (3..=6).contains(&up) { dbl("hit") } else { "hit" },
            _ => "hit",
        }
    }
}

impl Game for Blackjack {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        match (self.ph, a["a"].as_str()) {
            (Ph::Bet, Some("bet")) => {
                let Some(n) = a["amount"].as_i64() else { return false };
                if !self.place(i, n) { return false; }
                if self.pl.iter().all(|p| p.out || p.confirmed) { self.deal(); }
                true
            }
            (Ph::Play, Some(x)) => self.play(i, x),
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Bet => self.deal(),
            Ph::Deal => self.after_deal(),
            Ph::Play => {
                // waktu habis: semua tangan yang tersisa stand
                for p in &mut self.pl { for h in &mut p.hands { h.done = true; } }
                for i in 0..self.pl.len() { self.advance(i); }
                self.check_play();
            }
            Ph::Dealer => {
                if self.dealer_needs() {
                    let c = self.draw();
                    self.dealer.push(c);
                    self.set(Ph::Dealer, DRAW_MS);
                } else {
                    self.settle();
                }
            }
            Ph::Settle => self.start_round(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        // kartu tertutup bandar tidak pernah dikirim sebelum dibuka (nilai & blackjack juga dari kartu terbuka saja)
        let shown: Vec<Card> = if self.reveal { self.dealer.clone() } else { self.dealer.iter().take(1).copied().collect() };
        let mut dcards: Vec<Value> = shown.iter().map(|c| c.json()).collect();
        if !self.reveal && self.dealer.len() > 1 { dcards.push(Value::Null); }
        let (dt, dsoft) = value(&shown);
        json!({
            "phase": match self.ph { Ph::Bet => "bet", Ph::Deal => "deal", Ph::Play => "play", Ph::Dealer => "dealer", Ph::Settle => "settle", Ph::Over => "over" },
            "round": self.round, "rounds": self.rounds, "min_bet": MIN_BET,
            "dealer": {
                "cards": dcards, "value": (!shown.is_empty()).then_some(dt), "soft": dsoft && dt < 21, "hidden": !self.reveal && self.dealer.len() > 1,
                "bust": dt > 21, "blackjack": self.reveal && natural(&self.dealer),
            },
            "shoe": self.shoe.len(), "shoe_total": DECKS * 52,
            "players": self.ps.iter().zip(&self.pl).map(|(ps, p)| {
                let bet: i64 = if p.hands.is_empty() { p.bet } else { p.hands.iter().map(|h| h.bet).sum() };
                // chip ditampilkan sebelum dipotong taruhan, supaya taruhan tak bisa ditebak dari selisihnya
                let hide = self.hide && ps.id != me && !matches!(self.ph, Ph::Settle | Ph::Over);
                let mut hands: Vec<Value> = p.hands.iter().map(Self::hand_json).collect();
                if hide { hands.iter_mut().for_each(|h| h["bet"] = Value::Null); }
                json!({
                    "id": ps.id, "name": ps.name,
                    "chips": if hide && !p.hands.is_empty() { p.chips + bet } else { p.chips },
                    "bet": if hide { Value::Null } else { bet.into() }, "bet_hidden": hide && bet > 0,
                    "confirmed": p.confirmed, "out": p.out, "net": p.net,
                    "hands": hands,
                    "active_hand": (self.ph == Ph::Play && p.active < p.hands.len()).then_some(p.active),
                })
            }).collect::<Vec<_>>(),
            "actions": mi.map_or(vec![], |i| self.legal(i)),
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| {
            let pts: Vec<i64> = self.pl.iter().map(|p| p.chips).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.ps.iter().position(|p| p.id == id)?;
        let p = &self.pl[i];
        match self.ph {
            Ph::Bet if !p.out && !p.confirmed => {
                let c = p.chips;
                let want = match level {
                    1 => fastrand::i64(1..=10) * 10,
                    2 => c / 20,
                    _ => {
                        let best = self.pl.iter().map(|q| q.chips).max().unwrap_or(0);
                        let pct = if self.round + 2 >= self.rounds && c < best { fastrand::i64(15..=30) } else { fastrand::i64(5..=10) };
                        c * pct / 100
                    }
                };
                // dibulatkan ke 5 terdekat, minimal 10 (atau semua chip kalau kurang dari 10)
                let want = (want + 2) / 5 * 5;
                Some(json!({"a": "bet", "amount": want.clamp(MIN_BET.min(c), c)}))
            }
            Ph::Play => {
                let legal = self.legal(i);
                if legal.is_empty() { return None; }
                let h = &p.hands[p.active];
                let (t, _) = value(&h.cards);
                let up = self.up();
                let can = |a| legal.contains(&a);
                let a = match level {
                    1 => if t < fastrand::u32(13..=16) { "hit" } else { "stand" },
                    2 => {
                        if can("split") && matches!(val(h.cards[0]), 11 | 8) { "split" }
                        else if can("double") && ((t == 11 && up <= 10) || (t == 10 && up <= 9)) { "double" }
                        else if t >= 17 { "stand" }
                        else if t <= 11 { "hit" }
                        else if up <= 6 { "stand" } else { "hit" }
                    }
                    _ => Self::basic(&h.cards, up, can("double"), can("split")),
                };
                Some(json!({"a": a}))
            }
            _ => None,
        }
    }

    fn bots_together(&self) -> bool { true }
}

#[cfg(test)]
mod t {
    use super::*;

    fn game(n: u32, s: Value) -> Blackjack {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Blackjack::new(ps, &s)
    }
    fn c(r: u8) -> Card { Card::new(r, 0) }
    /// kartu berikutnya diambil sesuai urutan `cs` (shoe diambil dari belakang), ditambah cadangan
    fn stack(g: &mut Blackjack, cs: &[u8]) {
        let mut v = vec![c(2); 100];
        v.extend(cs.iter().rev().map(|&r| c(r)));
        g.shoe = v;
    }
    fn act(g: &mut Blackjack, id: u32, a: Value) -> bool { g.action(id, false, &a, &mut vec![]) }
    fn bet(g: &mut Blackjack, id: u32, n: i64) -> bool { act(g, id, json!({"a": "bet", "amount": n})) }
    /// satu pemain: urutan bagi = p1, bandar terbuka, p2, bandar tertutup, lalu kartu tambahan
    fn dealt(cs: &[u8], amount: i64) -> Blackjack {
        let mut g = game(1, json!({"chips": 1000}));
        stack(&mut g, cs);
        assert!(bet(&mut g, 1, amount));
        assert_eq!(g.ph, Ph::Deal);
        g.tick(&mut vec![]);
        g
    }
    fn finish(g: &mut Blackjack) {
        for _ in 0..30 {
            if matches!(g.ph, Ph::Settle | Ph::Over) { return; }
            g.tick(&mut vec![]);
        }
        panic!("tidak selesai");
    }
    fn on_table(g: &Blackjack) -> i64 { g.pl.iter().map(|p| p.chips + p.hands.iter().map(|h| h.bet).sum::<i64>()).sum() }

    #[test]
    fn taruhan_disembunyikan() {
        let mut g = game(2, json!({"chips": 1000, "hide": "1"}));
        stack(&mut g, &[10, 9, 7, 10, 8, 6]);
        assert!(bet(&mut g, 1, 300) && bet(&mut g, 2, 50));
        g.tick(&mut vec![]);
        let v = g.view(2);
        let (p1, p2) = (&v["players"][0], &v["players"][1]);
        assert!(p1["bet"].is_null() && p1["bet_hidden"] == true && p1["hands"][0]["bet"].is_null());
        assert_eq!(p1["chips"], 1000, "chip lawan belum terlihat terpotong");
        assert_eq!((p2["bet"].as_i64(), p2["chips"].as_i64()), (Some(50), Some(950)), "taruhan sendiri tetap terlihat");
        finish(&mut g);
        assert_eq!(g.view(2)["players"][0]["bet"], 300, "dibuka saat ronde dibayar");
        // tanpa opsi: aturan asli, semua terlihat
        let mut g = game(2, json!({}));
        assert!(bet(&mut g, 1, 300));
        assert_eq!(g.view(2)["players"][0]["bet"], 300);
    }

    #[test]
    fn nilai_tangan() {
        let v = |rs: &[u8]| value(&rs.iter().map(|&r| c(r)).collect::<Vec<_>>());
        assert_eq!(v(&[14, 6]), (17, true));
        assert_eq!(v(&[14, 6, 10]), (17, false));
        assert_eq!(v(&[14, 14, 9]), (21, true));
        assert_eq!(v(&[14, 14, 14, 14]), (14, true));
        assert_eq!(v(&[13, 12, 2]), (22, false));
        assert_eq!(v(&[14, 13]), (21, true));
        assert!(natural(&[c(14), c(11)]) && !natural(&[c(7), c(7), c(7)]));
    }

    #[test]
    fn blackjack_3_banding_2() {
        // p: A K (blackjack), bandar 9 + 7
        let mut g = dealt(&[14, 9, 13, 7], 50);
        assert_eq!(g.ph, Ph::Dealer, "blackjack otomatis stand, langsung ke bandar");
        assert!(g.pl[0].hands[0].done);
        finish(&mut g);
        assert_eq!(g.pl[0].hands[0].res, Some((Res::Bj, 75)));
        assert_eq!(g.pl[0].chips, 1075);
        assert_eq!(g.dealer.len(), 2, "semua tangan blackjack: bandar tidak perlu ambil kartu");
        // taruhan ganjil dibulatkan ke bawah
        let mut g = dealt(&[14, 9, 13, 7], 25);
        finish(&mut g);
        assert_eq!(g.pl[0].chips, 1000 + 37);
    }

    #[test]
    fn seri() {
        let mut g = dealt(&[10, 10, 8, 8], 100);
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        finish(&mut g);
        assert_eq!(g.pl[0].hands[0].res, Some((Res::Push, 0)));
        assert_eq!(g.pl[0].chips, 1000);
        assert_eq!(g.pl[0].net, Some(0));
    }

    #[test]
    fn bandar_s17() {
        // bandar A + 6 = soft 17: stand
        let mut g = dealt(&[10, 14, 9, 6], 100);
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        finish(&mut g);
        assert_eq!(g.dealer.len(), 2);
        assert_eq!(g.pl[0].hands[0].res, Some((Res::Win, 100)), "19 vs 17");
        // bandar A + 5 = soft 16: hit (dapat 10 -> hard 16, hit lagi dapat 5 -> 21)
        let mut g = dealt(&[10, 14, 9, 5, 10, 5], 100);
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        finish(&mut g);
        assert_eq!(g.dealer.len(), 4);
        assert_eq!(value(&g.dealer), (21, false));
        assert_eq!(g.pl[0].chips, 900);
    }

    #[test]
    fn bandar_peek_blackjack() {
        // bandar A + K, pemain 10 + 9: langsung kalah tanpa fase main
        let g = dealt(&[10, 14, 9, 13], 100);
        assert_eq!(g.ph, Ph::Settle);
        assert_eq!(g.pl[0].chips, 900);
        // kartu tertutup terlihat sekarang
        assert_eq!(g.view(1)["dealer"]["cards"].as_array().unwrap().len(), 2);
        assert_eq!(g.view(1)["dealer"]["blackjack"], true);
        // pemain blackjack juga: seri
        let g = dealt(&[14, 10, 13, 14], 100);
        assert_eq!(g.ph, Ph::Settle);
        assert_eq!(g.pl[0].chips, 1000);
        // kartu terbuka 9: tidak ada peek, kartu tertutup (A) tetap tersembunyi
        let g = dealt(&[10, 9, 9, 14], 100);
        assert_eq!(g.ph, Ph::Play);
        let d = &g.view(1)["dealer"];
        assert_eq!(d["cards"][1], Value::Null);
        assert_eq!(d["value"], 9);
        assert_eq!(g.view(1)["dealer"]["blackjack"], false);
    }

    #[test]
    fn double() {
        // 6 + 5 = 11, double dapat 10 = 21; bandar 10 + 7
        let mut g = dealt(&[6, 10, 5, 7, 10], 100);
        assert_eq!(g.view(1)["actions"], json!(["hit", "stand", "double"]));
        assert!(act(&mut g, 1, json!({"a": "double"})));
        assert_eq!(g.pl[0].hands[0].cards.len(), 3);
        assert_eq!(g.pl[0].chips, 800);
        assert_eq!(g.ph, Ph::Dealer, "double = tepat satu kartu lalu stand");
        finish(&mut g);
        assert_eq!(g.pl[0].chips, 1200);
        // tidak boleh double setelah 3 kartu
        let mut g = dealt(&[2, 10, 3, 7, 2], 100);
        assert!(act(&mut g, 1, json!({"a": "hit"})));
        assert!(!act(&mut g, 1, json!({"a": "double"})));
    }

    #[test]
    fn split() {
        // 8 8 vs bandar 10+7: split, tangan 1 dapat 3 (11), tangan 2 dapat 10 (18)
        let mut g = dealt(&[8, 10, 8, 7, 3, 10], 100);
        assert!(g.legal(0).contains(&"split"));
        assert!(act(&mut g, 1, json!({"a": "split"})));
        assert_eq!(g.pl[0].hands.len(), 2);
        assert_eq!(g.pl[0].chips, 800);
        assert_eq!(g.pl[0].active, 0);
        assert!(!g.legal(0).contains(&"split"), "tidak ada resplit");
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        assert_eq!(g.pl[0].active, 1, "tangan split dimainkan berurutan");
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        finish(&mut g);
        // 11 kalah (-100), 18 menang (+100)
        assert_eq!(g.pl[0].net, Some(0));
        assert_eq!(g.pl[0].chips, 1000);
        // 10 + K boleh split (nilai sama)
        let g = dealt(&[10, 9, 13, 7], 100);
        assert!(g.legal(0).contains(&"split"));
        // A split: masing-masing 1 kartu dan langsung stand; A + 10 setelah split = 21 biasa (1:1)
        let mut g = dealt(&[14, 9, 14, 8, 13, 12], 100);
        assert!(act(&mut g, 1, json!({"a": "split"})));
        assert!(g.pl[0].hands.iter().all(|h| h.done && h.cards.len() == 2));
        assert_eq!(g.ph, Ph::Dealer);
        finish(&mut g);
        assert_eq!(g.pl[0].hands[0].res, Some((Res::Win, 100)), "bukan blackjack");
        assert_eq!(g.pl[0].chips, 1200);
        // chip kurang: tidak bisa split/double
        let mut g = game(1, json!({"chips": 150}));
        stack(&mut g, &[8, 10, 8, 7]);
        assert!(bet(&mut g, 1, 100));
        g.tick(&mut vec![]);
        assert_eq!(g.legal(0), vec!["hit", "stand"]);
        assert!(!act(&mut g, 1, json!({"a": "split"})));
    }

    #[test]
    fn taruhan() {
        let mut g = game(3, json!({"chips": 1000}));
        assert!(!bet(&mut g, 1, 5), "di bawah minimum");
        assert!(!bet(&mut g, 1, 1001));
        assert!(bet(&mut g, 1, 300));
        assert!(bet(&mut g, 1, 200), "boleh diubah sebelum semua siap");
        assert_eq!(g.ph, Ph::Bet);
        // waktu habis: yang belum memasang = minimum
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Deal);
        assert_eq!(g.pl.iter().map(|p| p.hands[0].bet).collect::<Vec<_>>(), vec![200, 10, 10]);
        assert_eq!(g.pl[0].chips, 800);
        // semua konfirmasi = langsung dibagi
        let mut g = game(2, json!({}));
        assert!(bet(&mut g, 1, 10));
        assert_eq!(g.ph, Ph::Bet);
        assert!(bet(&mut g, 2, 10));
        assert_eq!(g.ph, Ph::Deal);
        assert!(!bet(&mut g, 2, 20));
        // chip < 10: semua chip
        let mut g = game(1, json!({}));
        g.pl[0].chips = 7;
        assert!(!bet(&mut g, 1, 10));
        g.tick(&mut vec![]);
        assert_eq!(g.pl[0].hands[0].bet, 7);
    }

    #[test]
    fn main_waktu_habis_stand() {
        let mut g = game(2, json!({}));
        stack(&mut g, &[10, 10, 10, 2, 9, 9]);
        g.tick(&mut vec![]);
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Play);
        assert!(act(&mut g, 1, json!({"a": "stand"})));
        assert_eq!(g.ph, Ph::Play, "pemain 2 belum selesai");
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Dealer);
        assert!(g.pl[1].hands[0].done && g.pl[1].hands[0].cards.len() == 2);
    }

    #[test]
    fn bangkrut_dan_selesai() {
        let mut g = game(2, json!({"rounds": 3, "chips": 100}));
        // p1 all-in dan kalah: bangkrut di ronde berikutnya
        stack(&mut g, &[10, 12, 10, 7, 10, 8]);
        assert!(bet(&mut g, 1, 100));
        assert!(bet(&mut g, 2, 10));
        g.tick(&mut vec![]);
        act(&mut g, 1, json!({"a": "stand"}));
        act(&mut g, 2, json!({"a": "stand"}));
        finish(&mut g);
        assert_eq!(g.pl[0].chips, 0);
        g.tick(&mut vec![]);
        assert_eq!(g.round, 2);
        assert!(g.pl[0].out && !g.pl[1].out);
        assert!(g.bot(1, 3).is_none());
        assert!(!bet(&mut g, 1, 10));
        assert!(bet(&mut g, 2, 10), "satu-satunya yang masih main: langsung dibagi");
        assert_eq!(g.ph, Ph::Deal);
        assert!(g.pl[0].hands.is_empty());
        // selesai setelah `rounds` ronde
        for _ in 0..100 { if g.ph == Ph::Over { break; } g.tick(&mut vec![]); }
        assert_eq!(g.ph, Ph::Over);
        assert_eq!(g.round, 3);
        let r = g.result().unwrap();
        assert_eq!(r["scores"][0], json!([1, 0]));
        assert_eq!(r["scores"][1][1], g.pl[1].chips);
        // semua bangkrut = selesai lebih awal
        let mut g = game(1, json!({"rounds": 10}));
        g.pl[0].chips = 0;
        g.tick(&mut vec![]);
        for _ in 0..10 { g.tick(&mut vec![]); }
        assert_eq!(g.ph, Ph::Over);
    }

    #[test]
    fn penonton_dan_rahasia() {
        let g = dealt(&[10, 9, 9, 14], 100);
        let v = g.view(999);
        assert_eq!(v["actions"], json!([]));
        assert_eq!(v["players"].as_array().unwrap().len(), 1);
        assert!(v.get("shoe_order").is_none() && v["shoe"].is_u64());
    }

    #[test]
    fn strategi_dasar() {
        let h = |rs: &[u8]| rs.iter().map(|&r| c(r)).collect::<Vec<_>>();
        assert_eq!(Blackjack::basic(&h(&[8, 8]), 10, true, true), "split");
        assert_eq!(Blackjack::basic(&h(&[10, 10]), 6, true, true), "stand");
        assert_eq!(Blackjack::basic(&h(&[6, 5]), 10, true, false), "double");
        assert_eq!(Blackjack::basic(&h(&[6, 5]), 11, true, false), "hit");
        assert_eq!(Blackjack::basic(&h(&[10, 2]), 3, true, false), "hit");
        assert_eq!(Blackjack::basic(&h(&[10, 2]), 4, true, false), "stand");
        assert_eq!(Blackjack::basic(&h(&[14, 7]), 4, true, false), "double");
        assert_eq!(Blackjack::basic(&h(&[14, 7]), 4, false, false), "stand");
        assert_eq!(Blackjack::basic(&h(&[14, 7]), 9, true, false), "hit");
        assert_eq!(Blackjack::basic(&h(&[9, 9]), 7, true, true), "stand");
    }

    /// shoe habis di tengah ronde = diisi ulang; sisa < 25% sebelum ronde = dikocok ulang
    #[test]
    fn shoe() {
        let mut g = game(1, json!({"rounds": 3}));
        g.shoe = vec![c(10), c(9)];
        assert!(bet(&mut g, 1, 10));
        assert_eq!(g.pl[0].hands[0].cards.len() + g.dealer.len(), 4, "kartu tetap terbagi walau shoe habis");
        assert!(g.shoe.len() > 300, "dek baru");
        finish(&mut g);
        g.shoe.truncate(50);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.shoe.len()), (Ph::Bet, DECKS * 52));
    }

    /// bot level 1 & 3, 1/4/12 pemain: game selesai, tiap aksi bot sah, chip tidak bocor
    #[test]
    fn bot_main_sampai_selesai() {
        for lv in [1u8, 3] {
            for n in [1u32, 4, 12] {
                let mut g = game(n, json!({"rounds": 5, "chips": 500}));
                let mut steps = 0;
                while g.ph != Ph::Over {
                    steps += 1;
                    assert!(steps < 5000, "macet lv{lv} n{n}");
                    let mut any = false;
                    for id in 1..=n {
                        if let Some(a) = g.bot(id, lv) {
                            assert!(g.action(id, false, &a, &mut vec![]), "aksi bot ditolak: {a}");
                            any = true;
                        }
                    }
                    if !any { g.tick(&mut vec![]); }
                    let _ = (g.view(1), g.view(999));
                }
                assert!(g.round <= 5);
                let r = g.result().unwrap();
                assert_eq!(r["scores"].as_array().unwrap().len(), n as usize);
                assert!(g.pl.iter().all(|p| p.chips >= 0));
            }
        }
    }

    /// chip + taruhan di meja tetap selama ronde; saat settle bertambah tepat sebesar total net
    #[test]
    fn akuntansi_chip() {
        for _ in 0..200 {
            let mut g = game(6, json!({"rounds": 1, "chips": 1000}));
            let before = on_table(&g);
            for id in 1..=6 { let a = g.bot(id, 3).unwrap(); assert!(g.action(id, false, &a, &mut vec![])); }
            while g.ph != Ph::Settle {
                assert_eq!(on_table(&g), before);
                let mut any = false;
                for id in 1..=6 { if let Some(a) = g.bot(id, 2) { assert!(g.action(id, false, &a, &mut vec![])); any = true; } }
                if !any { g.tick(&mut vec![]); }
            }
            let net: i64 = g.pl.iter().map(|p| p.net.unwrap()).sum();
            let hands: i64 = g.pl.iter().flat_map(|p| &p.hands).map(|h| h.res.unwrap().1).sum();
            assert_eq!(net, hands);
            assert_eq!(g.pl.iter().map(|p| p.chips).sum::<i64>(), before + net);
        }
    }
}
