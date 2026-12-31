//! Texas Hold'em No-Limit dengan chip mainan (2-10 pemain).
//! Dealer bergilir, small/big blind (naik dua kali lipat tiap `blind_up` tangan), 2 kartu tertutup per pemain,
//! putaran taruhan preflop/flop/turn/river. Min-raise = besar raise sebelumnya (minimal BB); all-in pendek yang tidak
//! mencapai raise penuh tidak membuka taruhan lagi untuk pemain yang sudah beraksi. Side pot sungguhan, pot dibagi
//! kalau seri (chip ganjil ke pemenang pertama di kiri dealer). Semua all-in = kartu dibuka dan papan dijalankan.
//! Chip habis = bangkrut (menonton). Selesai saat satu pemain memegang semua chip atau jumlah tangan tercapai.
use super::cards::*;
use super::*;
use std::collections::VecDeque;

const NAMES: [&str; 9] = [
    "Kartu Tinggi", "Satu Pasang", "Dua Pasang", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush",
];
const RUN_MS: u64 = 1200;
const SHOW_MS: u64 = 5000;
const FOLD_MS: u64 = 3000;

/// kartu tertinggi straight di bitmask rank (bit r = rank r), 0 kalau tidak ada. As juga bernilai 1 (wheel A-2-3-4-5).
fn straight_high(m: u32) -> u32 {
    let m = m | (m >> 13 & 2);
    (5..=14u32).rev().find(|&h| m >> (h - 4) & 0x1f == 0x1f).unwrap_or(0)
}

/// kategori << 20 lalu 5 rank penentu (4 bit tiap rank): `head` dulu, lalu `n` rank tertinggi lain dari `ranks`
fn pack(cat: u32, head: &[u32], ranks: u32, n: usize) -> u32 {
    let mut v = cat;
    let mut k = 0;
    for &h in head {
        v = v << 4 | h;
        k += 1;
    }
    let mut left = n;
    for r in (2..=14u32).rev() {
        if left == 0 { break; }
        if ranks >> r & 1 == 1 && !head.contains(&r) {
            v = v << 4 | r;
            k += 1;
            left -= 1;
        }
    }
    v << (4 * (5 - k))
}

/// Nilai tangan terbaik dari 1-7 kartu (makin besar makin kuat; sama = seri). Tanpa alokasi, dipakai Monte Carlo bot.
pub fn eval(cs: &[Card]) -> u32 {
    let mut cnt = [0u8; 15];
    let mut suit = [0u32; 4];
    let mut all = 0u32;
    for c in cs {
        cnt[c.r as usize] += 1;
        suit[c.s as usize] |= 1 << c.r;
        all |= 1 << c.r;
    }
    let flush = suit.iter().copied().find(|m| m.count_ones() >= 5);
    if let Some(m) = flush {
        let h = straight_high(m);
        if h > 0 { return pack(8, &[h], 0, 0); }
    }
    let (mut quad, mut trips, mut pairs) = (0u32, [0u32; 2], [0u32; 3]);
    let (mut nt, mut np) = (0, 0);
    for r in (2..=14u32).rev() {
        match cnt[r as usize] {
            4 => quad = quad.max(r),
            3 if nt < 2 => { trips[nt] = r; nt += 1; }
            2 if np < 3 => { pairs[np] = r; np += 1; }
            _ => {}
        }
    }
    if quad > 0 { return pack(7, &[quad], all, 1); }
    if nt > 0 && (nt > 1 || np > 0) { return pack(6, &[trips[0], trips[1].max(pairs[0])], 0, 0); }
    if let Some(m) = flush { return pack(5, &[], m, 5); }
    let h = straight_high(all);
    if h > 0 { return pack(4, &[h], 0, 0); }
    if nt > 0 { return pack(3, &[trips[0]], all, 2); }
    if np >= 2 { return pack(2, &[pairs[0], pairs[1]], all, 1); }
    if np == 1 { return pack(1, &[pairs[0]], all, 3); }
    pack(0, &[], all, 5)
}

/// nilai + 5 kartu terbaik (untuk ditampilkan saat showdown)
fn best5(cs: &[Card]) -> (u32, Vec<Card>) {
    let n = cs.len();
    if n <= 5 { return (eval(cs), cs.to_vec()); }
    (0u32..1 << n)
        .filter(|m| m.count_ones() == 5)
        .map(|m| {
            let h: Vec<Card> = (0..n).filter(|k| m >> k & 1 == 1).map(|k| cs[k]).collect();
            (eval(&h), h)
        })
        .max_by_key(|x| x.0)
        .unwrap()
}

pub fn hand_name(v: u32) -> &'static str {
    if v >> 20 == 8 && v >> 16 & 0xf == 14 { return "Royal Flush"; }
    NAMES[(v >> 20) as usize]
}

/// peluang menang (seri dihitung pecahan) melawan `opp` lawan berkartu acak, dari kartu yang terlihat saja
fn equity(hole: &[Card], board: &[Card], opp: usize, sims: usize) -> f64 {
    if hole.len() != 2 || opp == 0 { return 0.5; }
    let mut deck: Vec<Card> = (0..4u8)
        .flat_map(|s| (2..=14u8).map(move |r| Card::new(r, s)))
        .filter(|c| !hole.contains(c) && !board.contains(c))
        .collect();
    let nb = 5 - board.len();
    let need = nb + 2 * opp;
    let mut me = [hole[0]; 7];
    me[1] = hole[1];
    me[2..2 + board.len()].copy_from_slice(board);
    let mut win = 0.0;
    for _ in 0..sims {
        for k in 0..need {
            let j = fastrand::usize(k..deck.len());
            deck.swap(k, j);
        }
        me[2 + board.len()..].copy_from_slice(&deck[..nb]);
        let mine = eval(&me);
        let mut ties = 1;
        let mut lost = false;
        let mut o = me;
        for k in 0..opp {
            o[0] = deck[nb + 2 * k];
            o[1] = deck[nb + 2 * k + 1];
            let v = eval(&o);
            if v > mine { lost = true; break; }
            if v == mine { ties += 1; }
        }
        if !lost { win += 1.0 / ties as f64; }
    }
    win / sims as f64
}

#[derive(PartialEq, Clone, Copy, Debug)]
/// Run: semua (kecuali satu) all-in, papan dibuka bertahap; Show: hasil tangan ditampilkan sebentar
enum Ph { Bet, Run, Show, Over }

pub struct Poker {
    ps: Vec<P>,
    chips: Vec<i64>,
    bet: Vec<i64>,    // taruhan di putaran ini
    put: Vec<i64>,    // total chip masuk pot tangan ini (termasuk `bet`)
    folded: Vec<bool>,
    allin: Vec<bool>,
    inh: Vec<bool>,   // ikut tangan ini (punya chip saat tangan dimulai)
    acted: Vec<bool>, // sudah beraksi sejak raise penuh terakhir
    last: Vec<String>,
    hole: Vec<Vec<Card>>,
    won: Vec<i64>,
    board: Vec<Card>,
    deck: Vec<Card>,
    dealer: usize,
    sbi: usize,
    bbi: usize,
    hand: u32,
    max_hands: u32,
    blind_up: u32,
    base: i64,
    sb: i64,
    bb: i64,
    cur: Option<usize>,
    high: i64,      // taruhan tertinggi putaran ini
    min_raise: i64, // besar raise penuh terakhir
    ph: Ph,
    reveal: bool, // kartu pemain yang masih ikut dibuka (run-out all-in / showdown)
    show_all: bool, // opsi: buka kartu semua pemain (termasuk yang fold) saat tangan selesai
    res: Option<Value>,
    turn_ms: u64,
    until: Option<Instant>,
    total: u64,
    log: VecDeque<String>,
    seq: u64,
}

impl Poker {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let mut g = Self::setup(ps, s);
        g.start_hand();
        g
    }

    fn setup(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let start = num(s, "chips", 1000, 100, 1_000_000) as i64;
        Poker {
            chips: vec![start; n], bet: vec![0; n], put: vec![0; n], folded: vec![false; n], allin: vec![false; n],
            inh: vec![false; n], acted: vec![false; n], last: vec![String::new(); n], hole: vec![vec![]; n], won: vec![0; n],
            board: vec![], deck: vec![], dealer: fastrand::usize(..n.max(1)), sbi: 0, bbi: 0,
            hand: 0, max_hands: num(s, "hands", 30, 1, 1000) as u32, blind_up: num(s, "blind_up", 6, 1, 100) as u32,
            base: (start / 100).max(1), sb: 0, bb: 0, cur: None, high: 0, min_raise: 0,
            ph: Ph::Bet, reveal: false, show_all: s["show"] == "1" || s["show"] == 1, res: None,
            turn_ms: num(s, "turn", 30, 5, 120) * 1000, until: None, total: 0,
            log: VecDeque::new(), seq: 0, ps,
        }
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn n(&self) -> usize { self.ps.len() }
    fn live(&self, j: usize) -> bool { self.inh[j] && !self.folded[j] }
    fn actor(&self, j: usize) -> bool { self.live(j) && !self.allin[j] }
    fn next_in(&self, i: usize) -> usize {
        let n = self.n();
        (1..=n).map(|k| (i + k) % n).find(|&j| self.inh[j]).unwrap_or(i)
    }
    fn max_to(&self, i: usize) -> i64 { self.bet[i] + self.chips[i] }
    fn min_to(&self) -> i64 { self.high + self.min_raise }
    fn to_call(&self, i: usize) -> i64 { (self.high - self.bet[i]).clamp(0, self.chips[i]) }
    /// boleh menaikkan: belum beraksi sejak raise penuh terakhir, chip cukup melebihi taruhan tertinggi, dan masih ada lawan yang bisa menjawab
    fn can_raise(&self, i: usize) -> bool {
        !self.acted[i] && self.max_to(i) > self.high && (0..self.n()).any(|j| j != i && self.actor(j))
    }
    /// aksi sah pemain `i` sekarang (kosong kalau bukan gilirannya)
    fn legal(&self, i: usize) -> Vec<&'static str> {
        if self.ph != Ph::Bet || self.cur != Some(i) { return vec![]; }
        let mut l = if self.high > self.bet[i] { vec!["fold", "call"] } else { vec!["check"] };
        if self.can_raise(i) {
            if self.max_to(i) > self.min_to() { l.push("raise"); }
            l.push("allin");
        }
        l
    }

    fn start_hand(&mut self) {
        let n = self.n();
        let alive = (0..n).filter(|&j| self.chips[j] > 0).count();
        if alive <= 1 || self.hand >= self.max_hands { return self.finish(); }
        self.hand += 1;
        let lvl = ((self.hand - 1) / self.blind_up).min(30);
        let sb = self.base << lvl;
        if self.sb > 0 && sb != self.sb { self.say(format!("Blind naik jadi {}/{}!", sb, 2 * sb)); }
        self.sb = sb;
        self.bb = 2 * sb;
        for j in 0..n {
            self.inh[j] = self.chips[j] > 0;
            self.bet[j] = 0;
            self.put[j] = 0;
            self.folded[j] = false;
            self.allin[j] = false;
            self.acted[j] = false;
            self.won[j] = 0;
            self.last[j].clear();
            self.hole[j].clear();
        }
        self.board.clear();
        self.deck = deck(1);
        self.res = None;
        self.reveal = false;
        self.dealer = self.next_in(self.dealer);
        // berdua: dealer = small blind dan beraksi duluan preflop
        let (s, b) = if alive == 2 { (self.dealer, self.next_in(self.dealer)) } else { let s = self.next_in(self.dealer); (s, self.next_in(s)) };
        self.sbi = s;
        self.bbi = b;
        self.say(format!("Tangan #{} · Blind {}/{}", self.hand, self.sb, self.bb));
        self.post(s, self.sb, "SB");
        self.post(b, self.bb, "BB");
        for _ in 0..2 {
            let mut j = s;
            for _ in 0..alive {
                let c = self.deck.pop().unwrap();
                self.hole[j].push(c);
                j = self.next_in(j);
            }
        }
        self.high = self.bb;
        self.min_raise = self.bb;
        self.ph = Ph::Bet;
        self.advance(b);
    }

    fn post(&mut self, j: usize, amt: i64, label: &str) {
        let a = amt.min(self.chips[j]);
        self.chips[j] -= a;
        self.bet[j] += a;
        self.put[j] += a;
        self.allin[j] = self.chips[j] == 0;
        self.last[j] = format!("{label} {a}");
    }

    /// pasang chip sampai taruhan putaran ini = `to`
    fn bet_to(&mut self, i: usize, to: i64) {
        let add = to - self.bet[i];
        self.chips[i] -= add;
        self.bet[i] = to;
        self.put[i] += add;
        if self.chips[i] == 0 { self.allin[i] = true; }
        if to > self.high {
            let r = to - self.high;
            // raise penuh membuka taruhan lagi; all-in pendek tidak
            if r >= self.min_raise {
                self.min_raise = r;
                for j in 0..self.n() { if j != i { self.acted[j] = false; } }
            }
            self.high = to;
        }
    }

    /// cari pemain berikutnya yang harus beraksi setelah `from`, atau tutup putaran
    fn advance(&mut self, from: usize) {
        let n = self.n();
        let live: Vec<usize> = (0..n).filter(|&j| self.live(j)).collect();
        if live.len() == 1 { return self.fold_win(live[0]); }
        let actors: Vec<usize> = live.iter().copied().filter(|&j| !self.allin[j]).collect();
        let need = |j: usize| !self.acted[j] || self.bet[j] < self.high;
        // tinggal satu yang bisa beraksi: selesai kalau taruhannya sudah menutup taruhan semua lawan (mis. BB all-in pendek)
        let lone = actors.len() == 1 && self.bet[actors[0]] >= live.iter().filter(|&&j| j != actors[0]).map(|&j| self.bet[j]).max().unwrap_or(0);
        let done = actors.is_empty() || lone || !actors.iter().any(|&j| need(j));
        if done { return self.end_street(); }
        let nx = (1..=n).map(|k| (from + k) % n).find(|&j| self.actor(j) && need(j)).unwrap();
        self.cur = Some(nx);
        self.set(Ph::Bet, self.turn_ms);
    }

    fn end_street(&mut self) {
        let n = self.n();
        self.cur = None;
        // taruhan yang tidak terbalas dikembalikan
        let top = *self.bet.iter().max().unwrap_or(&0);
        if top > 0 && self.bet.iter().filter(|&&b| b == top).count() == 1 {
            let i = self.bet.iter().position(|&b| b == top).unwrap();
            let second = (0..n).filter(|&j| j != i).map(|j| self.bet[j]).max().unwrap_or(0);
            let d = top - second;
            self.chips[i] += d;
            self.put[i] -= d;
            self.allin[i] = false;
        }
        for j in 0..n {
            self.bet[j] = 0;
            self.acted[j] = false;
            if self.actor(j) { self.last[j].clear(); }
        }
        self.high = 0;
        self.min_raise = self.bb;
        if self.board.len() == 5 { return self.showdown(); }
        if (0..n).filter(|&j| self.actor(j)).count() <= 1 {
            if !self.reveal {
                self.reveal = true;
                self.say("All-in! Kartu semua pemain dibuka".into());
            }
            return self.set(Ph::Run, RUN_MS);
        }
        self.deal_street();
        self.advance(self.dealer);
    }

    fn deal_street(&mut self) {
        self.deck.pop(); // kartu bakar
        let k = if self.board.is_empty() { 3 } else { 1 };
        for _ in 0..k { let c = self.deck.pop().unwrap(); self.board.push(c); }
        let st = match self.board.len() { 3 => "Flop", 4 => "Turn", _ => "River" };
        let cs: Vec<String> = self.board[self.board.len() - k..].iter().map(|c| c.label()).collect();
        self.say(format!("{st}: {}", cs.join(" ")));
    }

    /// pot utama + side pot dari kontribusi `c`: lapisan di total pemain all-in dan total tertinggi
    fn pots(&self, c: &[i64]) -> Vec<(i64, Vec<usize>)> {
        let n = self.n();
        let live: Vec<usize> = (0..n).filter(|&j| self.live(j)).collect();
        let top = live.iter().map(|&j| c[j]).max().unwrap_or(0);
        let mut lv: Vec<i64> = live.iter().filter(|&&j| self.allin[j]).map(|&j| c[j]).filter(|&x| x > 0 && x < top).collect();
        lv.push(top);
        lv.sort();
        lv.dedup();
        let mut out = vec![];
        let mut prev = 0;
        for (k, &l) in lv.iter().enumerate() {
            let mut amt: i64 = c.iter().map(|&x| x.min(l) - x.min(prev)).sum();
            if k + 1 == lv.len() { amt += c.iter().map(|&x| (x - l).max(0)).sum::<i64>(); }
            if amt > 0 { out.push((amt, live.iter().copied().filter(|&j| c[j] >= l).collect())); }
            prev = l;
        }
        out
    }

    fn fold_win(&mut self, w: usize) {
        let total: i64 = self.put.iter().sum();
        self.chips[w] += total;
        self.won[w] = total;
        self.put.iter_mut().for_each(|x| *x = 0);
        self.bet.iter_mut().for_each(|x| *x = 0);
        self.cur = None;
        let nm = self.name(w);
        self.say(format!("{nm} menang {total} (semua lawan fold)"));
        self.res = Some(json!({"fold": true, "pots": [{"amount": total, "winners": [self.ps[w].id], "hand": null, "cards": []}], "hands": []}));
        self.end_hand(FOLD_MS);
    }

    fn showdown(&mut self) {
        let n = self.n();
        self.reveal = true;
        self.cur = None;
        let best: Vec<Option<(u32, Vec<Card>)>> = (0..n)
            .map(|j| self.live(j).then(|| best5(&[&self.hole[j][..], &self.board[..]].concat())))
            .collect();
        let val = |j: usize| best[j].as_ref().map_or(0, |b| b.0);
        let put = self.put.clone();
        let pots = self.pots(&put);
        let multi = pots.len() > 1;
        let mut out = vec![];
        for (k, (amt, elig)) in pots.into_iter().enumerate() {
            let top = elig.iter().map(|&j| val(j)).max().unwrap_or(0);
            let mut w: Vec<usize> = elig.into_iter().filter(|&j| val(j) == top).collect();
            // chip ganjil ke pemenang pertama di kiri dealer
            w.sort_by_key(|&j| (j + n - self.dealer - 1) % n);
            let share = amt / w.len() as i64;
            let rem = amt % w.len() as i64;
            for (x, &j) in w.iter().enumerate() {
                let g = share + if x == 0 { rem } else { 0 };
                self.chips[j] += g;
                self.won[j] += g;
            }
            let hn = hand_name(top);
            let names: Vec<String> = w.iter().map(|&j| self.name(j)).collect();
            let tag = if !multi { String::new() } else if k == 0 { " (pot utama)".into() } else { format!(" (side pot {k})") };
            if w.len() == 1 {
                self.say(format!("{} menang {amt} dengan {hn}{tag}", names[0]));
            } else {
                self.say(format!("{} berbagi {amt} dengan {hn}{tag}", names.join(" & ")));
            }
            let cards = best[w[0]].as_ref().map_or(json!([]), |b| cards_json(&b.1));
            out.push(json!({"amount": amt, "winners": w.iter().map(|&j| self.ps[j].id).collect::<Vec<_>>(), "hand": hn, "cards": cards}));
        }
        self.put.iter_mut().for_each(|x| *x = 0);
        let hands: Vec<Value> = (0..n)
            .filter_map(|j| best[j].as_ref().map(|b| json!({"id": self.ps[j].id, "hand": hand_name(b.0), "cards": cards_json(&b.1)})))
            .collect();
        self.res = Some(json!({"fold": false, "pots": out, "hands": hands}));
        self.end_hand(SHOW_MS);
    }

    fn end_hand(&mut self, ms: u64) {
        for j in 0..self.n() {
            if self.inh[j] && self.chips[j] == 0 {
                let nm = self.name(j);
                self.say(format!("{nm} bangkrut!"));
            }
        }
        self.set(Ph::Show, ms);
    }

    fn finish(&mut self) {
        self.ph = Ph::Over;
        self.cur = None;
        self.until = None;
        self.total = 0;
        let top = *self.chips.iter().max().unwrap_or(&0);
        let w: Vec<String> = (0..self.n()).filter(|&j| self.chips[j] == top).map(|j| self.name(j)).collect();
        self.say(format!("Game selesai! {} juara dengan {top} chip", w.join(" & ")));
    }

    fn act(&mut self, i: usize, a: &Value) -> bool {
        let l = self.legal(i);
        let nm = self.name(i);
        let call = self.to_call(i);
        match a["a"].as_str() {
            Some("fold") if l.contains(&"fold") => {
                self.folded[i] = true;
                self.last[i] = "Fold".into();
                self.say(format!("{nm} fold"));
            }
            Some("check") if l.contains(&"check") => {
                self.last[i] = "Check".into();
                self.say(format!("{nm} check"));
            }
            Some("call") if l.contains(&"call") => self.call(i, call),
            // all-in yang tidak melebihi taruhan tertinggi = call
            Some("allin") if self.max_to(i) <= self.high && l.contains(&"call") => self.call(i, call),
            Some("raise" | "allin") if l.contains(&"allin") => {
                let max = self.max_to(i);
                let to = if a["a"] == "allin" { max } else {
                    let Some(to) = a["to"].as_u64().map(|x| x as i64) else { return false };
                    if to > max || (to < self.min_to() && to != max) { return false; }
                    to
                };
                let opened = self.high == 0;
                self.bet_to(i, to);
                let (lab, txt) = if self.allin[i] { ("All-in", "all-in") } else if opened { ("Bet", "bet") } else { ("Raise", "raise ke") };
                self.last[i] = format!("{lab} {to}");
                self.say(format!("{nm} {txt} {to}"));
            }
            _ => return false,
        }
        self.acted[i] = true;
        self.advance(i);
        true
    }

    fn call(&mut self, i: usize, amt: i64) {
        let to = self.bet[i] + amt;
        self.bet_to(i, to);
        let nm = self.name(i);
        if self.allin[i] {
            self.last[i] = format!("All-in {to}");
            self.say(format!("{nm} call all-in {amt}"));
        } else {
            self.last[i] = format!("Call {amt}");
            self.say(format!("{nm} call {amt}"));
        }
    }
}

impl Game for Poker {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        self.act(i, a)
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Bet => {
                let Some(i) = self.cur else { return };
                let nm = self.name(i);
                self.say(format!("Waktu {nm} habis"));
                let a = if self.high > self.bet[i] { "fold" } else { "check" };
                self.act(i, &json!({"a": a}));
            }
            Ph::Run => {
                if self.board.len() == 5 { return self.showdown(); }
                self.deal_street();
                self.set(Ph::Run, RUN_MS);
            }
            Ph::Show => self.start_hand(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        let id = |j: usize| self.ps[j].id;
        let prev: Vec<i64> = (0..self.n()).map(|j| self.put[j] - self.bet[j]).collect();
        let pots: Vec<Value> = self.pots(&prev).into_iter()
            .map(|(a, e)| json!({"amount": a, "ids": e.into_iter().map(id).collect::<Vec<_>>()}))
            .collect();
        let over = self.ph == Ph::Over;
        let top = *self.chips.iter().max().unwrap_or(&0);
        let mine = mi.filter(|&i| self.inh[i] && !self.hole[i].is_empty());
        json!({
            "phase": match self.ph { Ph::Bet | Ph::Run => "bet", Ph::Show => "showdown", Ph::Over => "over" },
            "runout": self.ph == Ph::Run,
            "hand": self.hand, "hands": self.max_hands, "blind_up": self.blind_up,
            "sb": self.sb, "bb": self.bb, "blind_next": self.hand.saturating_sub(1) / self.blind_up * self.blind_up + self.blind_up + 1,
            "dealer": id(self.dealer), "sb_id": id(self.sbi), "bb_id": id(self.bbi),
            "board": cards_json(&self.board),
            "pots": pots, "pot_total": self.put.iter().sum::<i64>(),
            "cur": self.cur.map(id), "high": self.high,
            "min_to": self.min_to(), "max_to": self.cur.map_or(0, |c| self.max_to(c)),
            "to_call": mi.map_or(0, |i| self.to_call(i)),
            "legal": mi.map_or(vec![], |i| self.legal(i)),
            "hole": mine.map(|i| cards_json(&self.hole[i])),
            "my_hand": mine.map(|i| hand_name(eval(&[&self.hole[i][..], &self.board[..]].concat()))),
            "players": self.ps.iter().enumerate().map(|(j, p)| json!({
                "id": p.id, "name": p.name, "chips": self.chips[j], "bet": self.bet[j], "total": self.put[j],
                "folded": self.inh[j] && self.folded[j], "allin": self.live(j) && self.allin[j],
                "out": !self.inh[j] || (matches!(self.ph, Ph::Show | Ph::Over) && self.chips[j] == 0),
                "last": self.last[j], "won": self.won[j],
                "cards": if (self.reveal && self.live(j)) || (self.show_all && self.ph != Ph::Bet && self.ph != Ph::Run && self.inh[j]) { cards_json(&self.hole[j]) } else { Value::Null },
            })).collect::<Vec<_>>(),
            "result": self.res,
            "winners": if over { (0..self.n()).filter(|&j| self.chips[j] == top).map(id).collect::<Vec<_>>() } else { vec![] },
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &self.chips)}))
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.ps.iter().position(|p| p.id == id)?;
        let legal = self.legal(i);
        if legal.is_empty() { return None; }
        let lv = level.clamp(1, 3) as usize - 1;
        let opp = (0..self.n()).filter(|&j| j != i && self.live(j)).count().max(1);
        let sims = [60, 200, 500][lv];
        let mut eq = equity(&self.hole[i], &self.board, opp, sims);
        if lv == 0 { eq += (fastrand::f64() - 0.5) * 0.3; }
        let tc = self.to_call(i);
        let pot = self.put.iter().sum::<i64>() as f64;
        let odds = tc as f64 / (pot + tc as f64).max(1.0);
        let strength = eq * (opp + 1) as f64; // 1.0 = bagian adil
        let can_raise = legal.contains(&"allin");
        let raise = |frac: f64| -> Value {
            let max = self.max_to(i);
            let unit = self.sb.max(1);
            let to = ((self.high as f64 + frac * (pot + tc as f64)) as i64 / unit * unit).max(self.min_to());
            if !legal.contains(&"raise") || to * 10 >= max * 8 { json!({"a": "allin"}) } else { json!({"a": "raise", "to": to}) }
        };
        if can_raise && eq > odds + 0.1 && strength >= [1.6, 1.45, 1.35][lv] && fastrand::f64() < [0.5, 0.75, 0.85][lv] {
            let big = if strength > 1.8 { 0.3 } else { 0.0 };
            return Some(raise(0.5 + fastrand::f64() * 0.5 + big));
        }
        if tc == 0 {
            // gertakan sesekali
            if can_raise && opp <= 2 && fastrand::f64() < [0.0, 0.08, 0.12][lv] { return Some(raise(0.5 + fastrand::f64() * 0.25)); }
            return Some(json!({"a": "check"}));
        }
        let all_in_call = tc >= self.chips[i];
        let need = odds - [0.12, 0.05, 0.03][lv] + if all_in_call { [0.0, 0.05, 0.08][lv] } else { 0.0 };
        let loose = lv == 0 && tc * 4 <= self.chips[i] && fastrand::f64() < 0.3;
        if eq < need && !loose { return Some(json!({"a": "fold"})); }
        Some(json!({"a": "call"}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn c(s: &str) -> Vec<Card> {
        s.split_whitespace()
            .map(|t| {
                let (r, su) = t.split_at(t.len() - 1);
                let r = match r { "A" => 14, "K" => 13, "Q" => 12, "J" => 11, "T" => 10, x => x.parse().unwrap() };
                Card::new(r, "shdc".find(su).unwrap() as u8)
            })
            .collect()
    }
    fn ev(s: &str) -> u32 { eval(&c(s)) }
    /// game dengan stack tertentu, dealer di kursi 0, blind 10/20
    fn game(chips: &[i64], s: Value) -> Poker {
        let ps = (1..=chips.len() as u32).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Poker::setup(ps, &s);
        g.chips = chips.to_vec();
        g.dealer = chips.len() - 1;
        g.start_hand();
        g
    }
    fn sum(g: &Poker) -> i64 { g.chips.iter().sum::<i64>() + g.put.iter().sum::<i64>() }
    fn act(g: &mut Poker, i: usize, a: Value) -> bool { let id = g.ps[i].id; g.action(id, false, &a, &mut vec![]) }

    #[test]
    fn evaluator() {
        let order = [
            "2s 4h 6d 8c Ts Qh 3d",  // kartu tinggi
            "2s 2h 6d 8c Ts Qh 3d",  // pasang
            "2s 2h 6d 6c Ts Qh 3d",  // dua pasang
            "2s 2h 2d 6c Ts Qh 3d",  // trips
            "As 2h 3d 4c 5s Qh 9d",  // wheel
            "6s 2h 3d 4c 5s Qh 9d",  // straight 6
            "2h 4h 6h 8h Th Qs 3d",  // flush
            "2s 2h 2d 6c 6s Qh 3d",  // full house
            "2s 2h 2d 2c Ts Qh 3d",  // quads
            "As 2s 3s 4s 5s Qh 9d",  // straight flush (wheel)
            "Ts Js Qs Ks As 2h 3d",  // royal
        ];
        let v: Vec<u32> = order.iter().map(|s| ev(s)).collect();
        for k in 1..v.len() { assert!(v[k] > v[k - 1], "{} > {}", order[k], order[k - 1]); }
        let names: Vec<&str> = v.iter().map(|&x| hand_name(x)).collect();
        assert_eq!(names, ["Kartu Tinggi", "Satu Pasang", "Dua Pasang", "Three of a Kind", "Straight", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush", "Royal Flush"]);
        // kicker
        assert!(ev("As Ah Kd 7c 5s 3h 2d") > ev("As Ah Qd 7c 5s 3h 2d"));
        assert!(ev("Ks Kh 9d 9c As 3h 2d") > ev("Ks Kh 9d 9c Qs 3h 2d"), "kicker dua pasang");
        // tiga pasang: kicker terbaik boleh dari pasangan ketiga
        assert_eq!(ev("Ks Kh 9d 9c 5s 5h Qd"), ev("Ks Kh 9d 9c Qs 2h 3d"));
        // dua trips = full house dengan trips terbesar
        assert!(ev("Ks Kh Kd 9c 9s 9h 2d") > ev("Qs Qh Qd Ac As 3h 2d"));
        // kicker di luar 5 kartu terbaik tidak dihitung
        assert_eq!(ev("As Ah Kd Qc Js 3h 2d"), ev("As Ah Kd Qc Js 5h 4d"));
        // papan main: seri
        let board = "Ts Js Qs Ks As";
        assert_eq!(ev(&format!("{board} 2h 3d")), ev(&format!("{board} 9h 8d")));
        assert_eq!(ev("5s 6h 7d 8c 9s 2h 2d"), ev("5s 6h 7d 8c 9s Ah Kd"));
        assert!(ev("5s 6h 7d 8c 9s Th 2d") > ev("5s 6h 7d 8c 9s Ah Kd"), "straight lebih tinggi");
        // flush terbaik dari 6 kartu sejenis
        assert!(ev("2h 4h 6h 8h Th Qh 3d") > ev("2h 4h 6h 8h Th Jc 3d"));
        // eval 7 kartu = 5 kartu terbaik dari 21 kombinasi
        for _ in 0..3000 {
            let d = deck(1);
            assert_eq!(eval(&d[..7]), best5(&d[..7]).0);
        }
        let (_, b) = best5(&c("As Ks Qs Js Ts 2h 3d"));
        assert!(b.iter().all(|x| x.s == 0));
    }

    #[test]
    fn blind_dan_urutan() {
        // 3 pemain: dealer 0, SB 1, BB 2, preflop mulai dari 0, postflop dari 1
        let mut g = game(&[1000, 1000, 1000], json!({}));
        assert_eq!((g.dealer, g.sbi, g.bbi, g.cur), (0, 1, 2, Some(0)));
        assert_eq!((g.bet.clone(), g.sb, g.bb), (vec![0, 10, 20], 10, 20));
        assert!(act(&mut g, 0, json!({"a": "call"})));
        assert!(act(&mut g, 1, json!({"a": "call"})));
        assert_eq!(g.cur, Some(2), "BB punya opsi");
        assert!(act(&mut g, 2, json!({"a": "check"})));
        assert_eq!((g.board.len(), g.cur), (3, Some(1)));
        // berdua: dealer = SB dan beraksi duluan preflop, lawannya duluan postflop
        let mut g = game(&[1000, 1000], json!({}));
        assert_eq!((g.dealer, g.sbi, g.bbi, g.cur), (0, 0, 1, Some(0)));
        assert!(!act(&mut g, 1, json!({"a": "check"})), "bukan gilirannya");
        assert!(act(&mut g, 0, json!({"a": "call"})));
        assert!(act(&mut g, 1, json!({"a": "check"})));
        assert_eq!((g.board.len(), g.cur), (3, Some(1)));
        // dealer bergilir ke pemain yang masih punya chip
        let mut g = game(&[1000, 0, 1000, 1000], json!({}));
        assert!(!g.inh[1] && g.hole[1].is_empty());
        assert_eq!((g.sbi, g.bbi), (2, 3));
        g.ph = Ph::Show;
        g.tick(&mut vec![]);
        assert_eq!((g.dealer, g.sbi, g.bbi), (2, 3, 0));
    }

    #[test]
    fn min_raise_dan_allin_pendek() {
        let mut g = game(&[1000, 80, 1000], json!({}));
        assert!(!act(&mut g, 0, json!({"a": "raise", "to": 30})), "min raise ke 40");
        assert!(!act(&mut g, 0, json!({"a": "check"})));
        assert!(act(&mut g, 0, json!({"a": "raise", "to": 60})));
        assert_eq!((g.high, g.min_raise, g.min_to()), (60, 40, 100));
        // SB tinggal 70 chip: all-in ke 80 = raise 20 < 40, tidak membuka taruhan lagi
        assert_eq!(g.legal(1), vec!["fold", "call", "allin"]);
        assert!(!act(&mut g, 1, json!({"a": "raise", "to": 79})));
        assert!(act(&mut g, 1, json!({"a": "allin"})));
        assert_eq!((g.high, g.min_raise), (80, 40));
        // BB belum beraksi: boleh raise
        assert!(g.legal(2).contains(&"raise"));
        assert!(act(&mut g, 2, json!({"a": "call"})));
        // pemain 0 sudah beraksi: hanya call/fold
        assert_eq!(g.cur, Some(0));
        assert_eq!(g.legal(0), vec!["fold", "call"]);
        assert!(!act(&mut g, 0, json!({"a": "raise", "to": 200})));
        assert!(!act(&mut g, 0, json!({"a": "allin"})));
        assert!(act(&mut g, 0, json!({"a": "call"})));
        assert_eq!(g.board.len(), 3);
        assert_eq!(sum(&g), 2080);
        // BB all-in pendek (5 < 20): SB sudah menutupnya, tidak perlu call/fold, kelebihan dikembalikan
        let g = game(&[1000, 5], json!({}));
        assert_eq!((g.ph, g.cur, g.put.clone()), (Ph::Run, None, vec![5, 5]));
        assert_eq!(sum(&g), 1005);
        // raise penuh membuka lagi
        let mut g = game(&[1000, 1000, 1000], json!({}));
        act(&mut g, 0, json!({"a": "call"}));
        act(&mut g, 1, json!({"a": "call"}));
        act(&mut g, 2, json!({"a": "raise", "to": 100}));
        assert!(g.legal(0).contains(&"raise"));
        // jumlah raise tidak sah
        assert!(!act(&mut g, 0, json!({"a": "raise", "to": 5000})));
        assert!(!act(&mut g, 0, json!({"a": "raise", "to": "abc"})));
    }

    #[test]
    fn side_pot_dan_split() {
        let mut g = game(&[100, 300, 600], json!({}));
        assert!(act(&mut g, 0, json!({"a": "allin"})));
        assert!(act(&mut g, 1, json!({"a": "allin"})));
        assert!(act(&mut g, 2, json!({"a": "call"})));
        assert_eq!(g.ph, Ph::Run);
        assert!(g.reveal && g.cur.is_none());
        let v = g.view(3);
        assert_eq!(v["pots"], json!([{"amount": 300, "ids": [1, 2, 3]}, {"amount": 400, "ids": [2, 3]}]));
        assert_eq!(v["players"][0]["cards"].as_array().unwrap().len(), 2, "run-out membuka kartu");
        // 0 terbaik, 1 kedua, 2 terburuk
        g.hole = vec![c("As Ah"), c("Ks Kh"), c("2c 7d")];
        g.board = c("Ad Kd 9s 5c 3h");
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Show);
        assert_eq!(g.chips, vec![300, 400, 300]);
        assert_eq!(g.res.as_ref().unwrap()["pots"][0]["hand"], "Three of a Kind");
        // pemain 1 menang side pot, 0 menang pot utama; 2 tidak bangkrut
        g.tick(&mut vec![]);
        assert_eq!(g.hand, 2);
        assert_eq!(sum(&g), 1000);

        // split: papan royal flush, pot ganjil (25 + 25 + 5 dari pemain yang fold)
        let mut g = game(&[1000, 1000, 1000], json!({}));
        g.put = vec![25, 25, 5];
        g.chips = vec![975, 975, 995];
        g.folded[2] = true;
        g.bet = vec![0; 3];
        g.hole = vec![c("2h 3h"), c("4d 5d"), c("Ac Ad")];
        g.board = c("Ts Js Qs Ks As");
        g.showdown();
        // dealer 0: pemenang pertama di kiri dealer (kursi 1) dapat chip ganjil
        assert_eq!(g.chips, vec![975 + 27, 975 + 28, 995]);
        assert_eq!(g.res.as_ref().unwrap()["pots"][0]["hand"], "Royal Flush");
        assert_eq!(g.res.as_ref().unwrap()["pots"][0]["winners"], json!([2, 1]));
    }

    #[test]
    fn fold_sampai_satu() {
        let mut g = game(&[1000, 1000, 1000], json!({}));
        act(&mut g, 0, json!({"a": "raise", "to": 60}));
        act(&mut g, 1, json!({"a": "fold"}));
        act(&mut g, 2, json!({"a": "fold"}));
        assert_eq!(g.ph, Ph::Show);
        assert_eq!(g.chips, vec![1030, 990, 980]);
        assert!(!g.reveal);
        let v = g.view(2);
        assert!(v["players"].as_array().unwrap().iter().all(|p| p["cards"].is_null()));
        assert_eq!(v["result"]["fold"], true);
        assert_eq!(sum(&g), 3000);
        // opsi "show": semua kartu dibuka setelah tangan selesai, tidak selama taruhan
        let mut g = game(&[1000, 1000, 1000], json!({"show": "1"}));
        assert!(g.view(2)["players"].as_array().unwrap().iter().all(|p| p["cards"].is_null()));
        act(&mut g, 0, json!({"a": "raise", "to": 60}));
        act(&mut g, 1, json!({"a": "fold"}));
        act(&mut g, 2, json!({"a": "fold"}));
        let v = g.view(2);
        assert!(v["players"].as_array().unwrap().iter().all(|p| p["cards"].as_array().is_some_and(|c| c.len() == 2)));
    }

    #[test]
    fn waktu_habis() {
        // ada yang harus dibayar = fold
        let mut g = game(&[1000, 1000, 1000], json!({}));
        g.tick(&mut vec![]);
        assert!(g.folded[0]);
        assert_eq!(g.cur, Some(1));
        // tidak ada yang harus dibayar = check
        let mut g = game(&[1000, 1000], json!({}));
        act(&mut g, 0, json!({"a": "call"}));
        g.tick(&mut vec![]);
        assert!(!g.folded[1]);
        assert_eq!(g.board.len(), 3);
        // spektator & tick kapan saja aman
        for _ in 0..50 { g.tick(&mut vec![]); assert!(g.view(99).is_object()); }
    }

    #[test]
    fn tidak_bocor() {
        let mut g = game(&[1000, 1000, 1000], json!({}));
        act(&mut g, 0, json!({"a": "call"}));
        for me in 1..=3u32 {
            let v = g.view(me);
            assert_eq!(v["hole"], cards_json(&g.hole[me as usize - 1]));
            for (j, p) in v["players"].as_array().unwrap().iter().enumerate() {
                assert!(p["cards"].is_null());
                if j + 1 != me as usize {
                    let s = v.to_string();
                    for card in &g.hole[j] {
                        // kartu lawan tidak muncul di mana pun (papan masih kosong)
                        assert!(!s.contains(&card.json().to_string()), "kartu {j} bocor ke {me}");
                    }
                }
            }
            assert!(v.get("deck").is_none());
        }
        let v = g.view(999);
        assert!(v["hole"].is_null() && v["legal"].as_array().unwrap().is_empty());
    }

    #[test]
    fn blind_naik() {
        let mut g = game(&[1000, 1000, 1000], json!({"blind_up": 2}));
        let mut seen = vec![];
        while g.hand <= 5 && g.ph != Ph::Over {
            if seen.last() != Some(&(g.hand, g.sb)) { seen.push((g.hand, g.sb)); }
            g.tick(&mut vec![]);
        }
        assert_eq!(seen, vec![(1, 10), (2, 10), (3, 20), (4, 20), (5, 40)]);
        assert_eq!(g.view(1)["blind_next"], 7);
    }

    #[test]
    fn selesai() {
        // batas jumlah tangan
        let mut g = game(&[1000, 1000, 1000], json!({"hands": 3}));
        let mut steps = 0;
        while g.result().is_none() {
            g.tick(&mut vec![]);
            steps += 1;
            assert!(steps < 1000);
            assert_eq!(sum(&g), 3000);
        }
        assert_eq!(g.hand, 3);
        let s = g.result().unwrap()["scores"].clone();
        assert_eq!(s.as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).sum::<i64>(), 3000);
        // satu pemain memegang semua chip
        let mut g = game(&[1000, 1000], json!({}));
        act(&mut g, 0, json!({"a": "allin"}));
        act(&mut g, 1, json!({"a": "call"}));
        assert_eq!(g.ph, Ph::Run);
        g.hole = vec![c("As Ah"), c("2c 7d")];
        g.board = c("Ad Kd 9s 5c 3h");
        g.tick(&mut vec![]);
        assert_eq!(g.chips, vec![2000, 0]);
        assert_eq!(g.view(2)["players"][1]["out"], true);
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Over);
        assert_eq!(g.result().unwrap()["scores"], json!([[1, 2000], [2, 0]]));
        assert_eq!(g.view(1)["winners"], json!([1]));
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level) in [(3, 1), (3, 3), (6, 1), (6, 3), (2, 2), (10, 2)] {
            let ps = (1..=n as u32).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Poker::new(ps, &json!({"hands": 8}));
            let total = 1000 * n as i64;
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 20_000, "game bot harus selesai");
                let mut acted = false;
                for p in 0..n {
                    let id = g.ps[p].id;
                    if let Some(a) = g.bot(id, level) {
                        assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
                        acted = true;
                        break;
                    }
                }
                if !acted { g.tick(&mut vec![]); }
                assert_eq!(sum(&g), total, "chip tetap");
                assert!(g.chips.iter().all(|&x| x >= 0));
            }
            assert!(g.hand <= 8);
        }
    }

    #[test]
    fn bot_cepat() {
        let ps = (1..=10u32).map(|id| P { id, name: format!("p{id}") }).collect();
        let g = Poker::new(ps, &json!({}));
        let id = g.ps[g.cur.unwrap()].id;
        let t = std::time::Instant::now();
        for _ in 0..10 { g.bot(id, 3).unwrap(); }
        let ms = t.elapsed().as_secs_f64() * 100.0;
        println!("bot level 3 vs 9 lawan: {ms:.2} ms");
        assert!(ms < 60.0, "bot terlalu lambat: {ms} ms");
    }
}
