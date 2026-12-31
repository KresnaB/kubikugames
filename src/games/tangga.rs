//! "Tangga Kartu": game kartu rummy 10 tahap (mekanik mengikuti aturan resmi Phase 10, Mattel 2018).
//! 108 kartu: angka 1-12 empat warna x2, 8 Bebas, 4 Lewati. Tiap pemain dapat 10 kartu.
//! Giliran: ambil 1 kartu (tumpukan atau buangan teratas) -> turunkan tahap (sekali per ronde) ->
//! tempel kartu ke tahap yang sudah turun (milik siapa pun, setelah tahap sendiri turun) -> buang 1 kartu.
//! Habis kartu = ronde selesai. Yang sudah menurunkan tahap naik ke tahap berikutnya. Sisa kartu jadi poin
//! penalti (1-9 = 5, 10-12 = 10, Lewati = 15, Bebas = 25). Pertama menyelesaikan tahap terakhir menang
//! (seri tahap: poin terkecil).
use super::*;
use std::collections::VecDeque;

const W: u8 = 0; // Bebas
const S: u8 = 13; // Lewati

#[derive(Clone, Copy, PartialEq, Debug)]
struct Card { n: u8, c: u8 }

impl Card {
    fn wild(self) -> bool { self.n == W }
    fn skip(self) -> bool { self.n == S }
    fn nat(self) -> bool { (1..=12).contains(&self.n) }
    fn pts(self) -> i64 { match self.n { W => 25, S => 15, 10..=12 => 10, _ => 5 } }
    fn json(self) -> Value { json!({"n": self.n, "c": self.c}) }
    fn name(self) -> String {
        match self.n { W => "Bebas".into(), S => "Lewati".into(), n => format!("{n} {}", COLORS[self.c as usize]) }
    }
}

const COLORS: [&str; 4] = ["Merah", "Kuning", "Hijau", "Biru"];

#[derive(Clone, Copy, PartialEq, Debug)]
enum Req { Set(usize), Run(usize), Color(usize) }
use Req::*;

const PHASES: [&[Req]; 10] = [
    &[Set(3), Set(3)], &[Set(3), Run(4)], &[Set(4), Run(4)], &[Run(7)], &[Run(8)],
    &[Run(9)], &[Set(4), Set(4)], &[Color(7)], &[Set(5), Set(2)], &[Set(5), Set(3)],
];

fn new_deck() -> Vec<Card> {
    let mut d = vec![];
    for c in 0..4 { for n in 1..=12 { d.push(Card { n, c }); d.push(Card { n, c }); } }
    for _ in 0..8 { d.push(Card { n: W, c: 0 }); }
    for _ in 0..4 { d.push(Card { n: S, c: 0 }); }
    fastrand::shuffle(&mut d);
    d
}

/// grup yang sudah diturunkan: val = angka (kumpulan) / warna; lo..hi = rentang urutan
#[derive(Clone, Debug)]
struct Group { req: Req, cards: Vec<Card>, val: u8, lo: u8, hi: u8 }

impl Group {
    fn json(&self) -> Value {
        let (k, n) = match self.req { Set(n) => ("set", n), Run(n) => ("run", n), Color(n) => ("color", n) };
        json!({"k": k, "n": n, "val": self.val, "lo": self.lo, "hi": self.hi, "cards": self.cards.iter().map(|c| c.json()).collect::<Vec<_>>()})
    }
    /// Some(true) = ditempel di ujung atas urutan
    fn fits(&self, c: Card) -> Option<bool> {
        if c.skip() { return None; }
        match self.req {
            Set(_) => (c.wild() || c.n == self.val).then_some(true),
            Color(_) => (c.wild() || c.c == self.val).then_some(true),
            Run(_) => {
                if c.wild() { if self.hi < 12 { Some(true) } else if self.lo > 1 { Some(false) } else { None } }
                else if c.n == self.hi + 1 { Some(true) }
                else if c.n + 1 == self.lo { Some(false) }
                else { None }
            }
        }
    }
}

// ---------- pencari susunan tahap (dipakai tombol "Turunkan tahap" dan bot) ----------

/// kandidat satu grup: (indeks kartu, val, lo, hi), yang paling sedikit memakai Bebas lebih dulu
fn candidates(hand: &[Card], r: Req, used: &[bool]) -> Vec<(Vec<usize>, u8, u8, u8)> {
    let free = |f: &dyn Fn(Card) -> bool| (0..hand.len()).filter(|&i| !used[i] && f(hand[i])).collect::<Vec<_>>();
    let wilds = free(&|c| c.wild());
    let mut out = vec![];
    let take = |nats: Vec<usize>, n: usize, val: u8, lo: u8, hi: u8, out: &mut Vec<(Vec<usize>, u8, u8, u8)>| {
        // semua variasi jumlah kartu asli (supaya kartu asli bisa disisakan untuk grup lain)
        for k in (1..=nats.len().min(n)).rev() {
            if k + wilds.len() >= n {
                let mut g = nats[..k].to_vec();
                g.extend_from_slice(&wilds[..n - k]);
                out.push((g, val, lo, hi));
            }
        }
    };
    match r {
        Set(n) => for v in 1..=12 { take(free(&|c| c.n == v), n, v, 0, 0, &mut out) },
        Color(n) => for col in 0..4 { take(free(&|c| c.nat() && c.c == col), n, col, 0, 0, &mut out) },
        Run(n) => for s in 1..=(13 - n) as u8 {
            let (mut g, mut need) = (vec![], 0);
            for v in s..s + n as u8 {
                match (0..hand.len()).find(|&i| !used[i] && hand[i].n == v) { Some(i) => g.push(i), None => need += 1 }
            }
            if !g.is_empty() && need <= wilds.len() {
                g.extend_from_slice(&wilds[..need]);
                out.push((g, 0, s, s + n as u8 - 1));
            }
        },
    }
    out.sort_by_key(|c| c.0.iter().filter(|&&i| hand[i].wild()).count());
    out
}

fn solve(hand: &[Card], reqs: &[Req]) -> Option<Vec<(Req, Vec<usize>, u8, u8, u8)>> {
    fn rec(hand: &[Card], reqs: &[Req], used: &mut Vec<bool>) -> Option<Vec<(Req, Vec<usize>, u8, u8, u8)>> {
        let Some((&r, rest)) = reqs.split_first() else { return Some(vec![]) };
        for (g, val, lo, hi) in candidates(hand, r, used) {
            for &i in &g { used[i] = true; }
            if let Some(mut tail) = rec(hand, rest, used) { tail.insert(0, (r, g, val, lo, hi)); return Some(tail); }
            for &i in &g { used[i] = false; }
        }
        None
    }
    rec(hand, reqs, &mut vec![false; hand.len()])
}

/// berapa kartu lagi yang kurang untuk tahap ini (Bebas mengisi kekurangan); untuk bot
fn missing(hand: &[Card], reqs: &[Req]) -> usize {
    fn rec(hand: &[Card], reqs: &[Req], used: &mut Vec<bool>) -> usize {
        let Some((&r, rest)) = reqs.split_first() else { return 0 };
        let free = |used: &Vec<bool>, f: &dyn Fn(Card) -> bool| (0..hand.len()).filter(|&i| !used[i] && f(hand[i])).collect::<Vec<_>>();
        let mut opts: Vec<(Vec<usize>, usize)> = vec![];
        match r {
            Set(n) => for v in 1..=12 { let g = free(used, &|c| c.n == v); if !g.is_empty() { opts.push((g.into_iter().take(n).collect(), n)); } },
            Color(n) => for col in 0..4 { let g = free(used, &|c| c.nat() && c.c == col); opts.push((g.into_iter().take(n).collect(), n)); },
            Run(n) => for s in 1..=(13 - n) as u8 {
                let g: Vec<usize> = (s..s + n as u8).filter_map(|v| (0..hand.len()).find(|&i| !used[i] && hand[i].n == v)).collect();
                opts.push((g, n));
            },
        }
        opts.push((vec![], match r { Set(n) | Run(n) | Color(n) => n }));
        let mut best = usize::MAX;
        for (g, n) in opts {
            for &i in &g { used[i] = true; }
            best = best.min(n - g.len() + rec(hand, rest, used));
            for &i in &g { used[i] = false; }
        }
        best
    }
    let wilds = hand.iter().filter(|c| c.wild()).count();
    rec(hand, reqs, &mut vec![false; hand.len()]).saturating_sub(wilds)
}

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Deal, Draw, Play, Round, Over }

pub struct Tangga {
    ps: Vec<P>,
    goal: usize,
    turn_ms: u64,
    hands: Vec<Vec<Card>>,
    deck: Vec<Card>,
    pile: Vec<Card>,
    tahap: Vec<usize>, // tahap yang sedang dikerjakan (1..=goal, goal+1 = selesai)
    laid: Vec<Vec<Group>>,
    score: Vec<i64>,
    pending: Vec<bool>, // akan dilewati di giliran berikutnya
    blocked: Vec<bool>, // baru saja dilewati: belum boleh dilewati lagi sebelum main normal
    cur: usize,
    dealer: usize,
    round: u32,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    round_ms: u64,
    round_res: Option<Value>,
    winners: Vec<usize>,
    log: VecDeque<String>,
    seq: u64,
}

impl Tangga {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let mut g = Tangga {
            goal: num(s, "goal", 10, 1, 10) as usize,
            turn_ms: num(s, "turn", 45, 15, 120) * 1000,
            round_ms: num(s, "round_ms", 9000, 0, 20000),
            hands: vec![vec![]; n], deck: vec![], pile: vec![], tahap: vec![1; n], laid: vec![vec![]; n],
            score: vec![0; n], pending: vec![false; n], blocked: vec![false; n], cur: 0, dealer: fastrand::usize(..n),
            round: 0, ph: Ph::Deal, until: None, total: 0, round_res: None, winners: vec![], log: VecDeque::new(), seq: 0, ps,
        };
        g.deal();
        g
    }

    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn say(&mut self, s: String) { self.log.push_front(s); self.log.truncate(30); self.seq += 1; }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); self.seq += 1; }
    fn reqs(&self, i: usize) -> &'static [Req] { PHASES[self.tahap[i].min(10) - 1] }

    fn deal(&mut self) {
        let n = self.ps.len();
        self.deck = new_deck();
        self.hands = (0..n).map(|_| self.deck.split_off(self.deck.len() - 10)).collect();
        self.pile = vec![self.deck.pop().unwrap()];
        self.laid = vec![vec![]; n];
        self.pending = vec![false; n];
        self.blocked = vec![false; n];
        self.round += 1;
        self.round_res = None;
        self.dealer = (self.dealer + 1) % n;
        self.cur = (self.dealer + 1) % n;
        let top = self.pile[0];
        self.say(format!("Ronde {} dimulai. Kartu buangan pertama: {}", self.round, top.name()));
        if top.skip() {
            self.pending[self.cur] = true;
        }
        // tahan dulu selama animasi pembagian kartu di klien
        self.ph = Ph::Deal;
        self.until = after(1200 + 160 * n as u64);
        self.total = 0;
    }

    /// mulai giliran pemain `i`, melewati yang terkena Lewati
    fn begin(&mut self, mut i: usize) {
        let n = self.ps.len();
        for _ in 0..n {
            if !self.pending[i] { break; }
            self.pending[i] = false;
            self.blocked[i] = true;
            let nm = self.name(i);
            self.say(format!("{nm} dilewati"));
            i = (i + 1) % n;
        }
        self.blocked[i] = false; // main normal: boleh dilewati lagi nanti
        self.cur = i;
        self.set(Ph::Draw, self.turn_ms);
    }

    fn draw(&mut self, i: usize, from_pile: bool) -> bool {
        if from_pile {
            let Some(&top) = self.pile.last() else { return false };
            if top.skip() { return false; }
            self.hands[i].push(self.pile.pop().unwrap());
            let nm = self.name(i);
            self.say(format!("{nm} mengambil {} dari buangan", top.name()));
        } else {
            if self.deck.is_empty() {
                let top = self.pile.pop();
                self.deck = std::mem::take(&mut self.pile);
                fastrand::shuffle(&mut self.deck);
                self.pile.extend(top);
            }
            if let Some(c) = self.deck.pop() { self.hands[i].push(c); }
            let nm = self.name(i);
            self.say(format!("{nm} mengambil kartu dari tumpukan"));
        }
        self.set(Ph::Play, left(self.until).max(5000));
        true
    }

    fn lay(&mut self, i: usize) -> bool {
        if !self.laid[i].is_empty() || self.tahap[i] > self.goal { return false; }
        let Some(sol) = solve(&self.hands[i], self.reqs(i)) else { return false };
        let mut take: Vec<usize> = sol.iter().flat_map(|g| g.1.iter().copied()).collect();
        let groups: Vec<Group> = sol.iter().map(|(r, g, val, lo, hi)| {
            let mut cards: Vec<Card> = g.iter().map(|&k| self.hands[i][k]).collect();
            if let Run(_) = r { // urutkan sesuai posisi, Bebas mengisi celah
                let mut wild: Vec<Card> = cards.iter().copied().filter(|c| c.wild()).collect();
                cards = (*lo..=*hi).map(|v| cards.iter().copied().find(|c| c.n == v).unwrap_or_else(|| wild.pop().unwrap())).collect();
            }
            Group { req: *r, cards, val: *val, lo: *lo, hi: *hi }
        }).collect();
        take.sort_unstable_by(|a, b| b.cmp(a));
        for k in take { self.hands[i].remove(k); }
        self.laid[i] = groups;
        let nm = self.name(i);
        self.say(format!("{nm} menurunkan tahap {}!", self.tahap[i]));
        if self.hands[i].is_empty() { self.round_end(i); }
        true
    }

    fn hit(&mut self, i: usize, k: usize, owner: usize, gi: usize) -> bool {
        if self.laid[i].is_empty() || k >= self.hands[i].len() || owner >= self.ps.len() || gi >= self.laid[owner].len() { return false; }
        let c = self.hands[i][k];
        let Some(high) = self.laid[owner][gi].fits(c) else { return false };
        self.hands[i].remove(k);
        let g = &mut self.laid[owner][gi];
        if let Run(_) = g.req {
            if high { g.hi += 1; g.cards.push(c); } else { g.lo -= 1; g.cards.insert(0, c); }
        } else { g.cards.push(c); }
        let (nm, on) = (self.name(i), self.name(owner));
        self.say(format!("{nm} menempel {} ke tahap {on}", c.name()));
        if self.hands[i].is_empty() { self.round_end(i); } else { self.seq += 1; }
        true
    }

    /// target Lewati yang sah: bukan diri sendiri, belum akan dilewati, dan tidak baru saja dilewati
    fn can_skip(&self, i: usize, t: usize) -> bool { t != i && !self.pending[t] && !self.blocked[t] }

    fn discard(&mut self, i: usize, k: usize, to: Option<usize>) -> bool {
        if k >= self.hands[i].len() { return false; }
        let c = self.hands[i][k];
        let nm = self.name(i);
        if c.skip() {
            let any = (0..self.ps.len()).any(|t| self.can_skip(i, t));
            match to {
                Some(t) if t < self.ps.len() && self.can_skip(i, t) => {
                    self.pending[t] = true;
                    let tn = self.name(t);
                    self.say(format!("{nm} memainkan Lewati ke {tn}"));
                }
                None if !any => self.say(format!("{nm} membuang Lewati")),
                _ => return false,
            }
        } else {
            self.say(format!("{nm} membuang {}", c.name()));
        }
        self.hands[i].remove(k);
        self.pile.push(c);
        if self.hands[i].is_empty() { self.round_end(i); } else { self.begin((i + 1) % self.ps.len()); }
        true
    }

    fn round_end(&mut self, w: usize) {
        let n = self.ps.len();
        let mut res = vec![];
        for i in 0..n {
            let pts: i64 = self.hands[i].iter().map(|c| c.pts()).sum();
            self.score[i] += pts;
            let up = !self.laid[i].is_empty();
            if up { self.tahap[i] += 1; }
            res.push(json!({"id": self.ps[i].id, "pts": pts, "up": up, "cards": self.hands[i].iter().map(|c| c.json()).collect::<Vec<_>>()}));
        }
        let nm = self.name(w);
        self.say(format!("{nm} menghabiskan kartu dan memenangkan ronde {}!", self.round));
        self.round_res = Some(json!({"id": self.ps[w].id, "players": res}));
        let done: Vec<usize> = (0..n).filter(|&i| self.tahap[i] > self.goal).collect();
        if done.is_empty() {
            self.set(Ph::Round, self.round_ms);
        } else {
            let best = done.iter().map(|&i| self.score[i]).min().unwrap();
            self.winners = done.into_iter().filter(|&i| self.score[i] == best).collect();
            self.ph = Ph::Over;
            self.until = None;
            self.seq += 1;
        }
    }

    /// kartu tangan yang bisa ditempel: (indeks kartu, pemilik, grup)
    fn hits(&self, i: usize) -> Vec<(usize, usize, usize)> {
        if self.laid[i].is_empty() { return vec![]; }
        let mut out = vec![];
        for (k, &c) in self.hands[i].iter().enumerate() {
            for (o, gs) in self.laid.iter().enumerate() {
                for (gi, g) in gs.iter().enumerate() { if g.fits(c).is_some() { out.push((k, o, gi)); } }
            }
        }
        out
    }

    /// kartu yang paling layak dibuang (untuk bot dan waktu habis)
    fn worst(&self, i: usize, lv: usize) -> usize {
        let h = &self.hands[i];
        let pool: Vec<usize> = (0..h.len()).filter(|&k| !h[k].wild() && !h[k].skip()).collect();
        if pool.is_empty() { return (0..h.len()).find(|&k| !h[k].wild()).unwrap_or(0); }
        if lv == 0 && fastrand::f64() < 0.35 { return pool[fastrand::usize(..pool.len())]; }
        if !self.laid[i].is_empty() || self.tahap[i] > self.goal {
            return *pool.iter().max_by_key(|&&k| h[k].pts()).unwrap();
        }
        let reqs = self.reqs(i);
        *pool.iter().min_by_key(|&&k| {
            let mut rest = h.clone();
            rest.remove(k);
            (missing(&rest, reqs), -h[k].pts())
        }).unwrap()
    }

    fn auto_turn(&mut self) {
        let i = self.cur;
        let nm = self.name(i);
        match self.ph {
            Ph::Draw => { self.say(format!("Waktu {nm} habis")); self.draw(i, false); self.auto_turn(); }
            Ph::Play => {
                let k = self.worst(i, 1);
                let to = (1..self.ps.len()).map(|d| (i + d) % self.ps.len()).find(|&t| self.can_skip(i, t));
                self.discard(i, k, if self.hands[i][k].skip() { to } else { None });
            }
            _ => {}
        }
    }
}

impl Game for Tangga {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if i != self.cur { return false; }
        let id = |k: &str| a[k].as_u64().and_then(|x| self.idx(x as u32));
        let k = a["i"].as_u64().map_or(usize::MAX, |x| x as usize);
        match (a["a"].as_str(), self.ph) {
            (Some("draw"), Ph::Draw) => self.draw(i, a["from"] == "pile"),
            (Some("lay"), Ph::Play) => self.lay(i),
            (Some("hit"), Ph::Play) => match (id("p"), a["g"].as_u64()) {
                (Some(o), Some(g)) => self.hit(i, k, o, g as usize),
                _ => false,
            },
            (Some("discard"), Ph::Play) => self.discard(i, k, id("to")),
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Deal => { let c = self.cur; self.begin(c); }
            Ph::Draw | Ph::Play => self.auto_turn(),
            Ph::Round => self.deal(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.idx(me);
        let mine = mi == Some(self.cur);
        let top = self.pile.last().copied();
        json!({
            "phase": match self.ph { Ph::Deal => "deal", Ph::Draw => "draw", Ph::Play => "play", Ph::Round => "round", Ph::Over => "over" },
            "cur": self.ps[self.cur].id, "round": self.round, "goal": self.goal,
            "top": top.map(|c| c.json()), "deck": self.deck.len(), "pile": self.pile.len(),
            "hand": mi.map(|i| self.hands[i].iter().map(|c| c.json()).collect::<Vec<_>>()),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "count": self.hands[i].len(), "tahap": self.tahap[i], "score": self.score[i],
                "laid": self.laid[i].iter().map(Group::json).collect::<Vec<_>>(),
                "pending": self.pending[i], "blocked": self.blocked[i],
            })).collect::<Vec<_>>(),
            "can_pile": mine && self.ph == Ph::Draw && top.is_some_and(|c| !c.skip()),
            "can_lay": mine && self.ph == Ph::Play && mi.is_some_and(|i| self.laid[i].is_empty() && self.tahap[i] <= self.goal && solve(&self.hands[i], self.reqs(i)).is_some()),
            "hits": if mine && self.ph == Ph::Play { mi.map_or(vec![], |i| self.hits(i).into_iter().map(|(k, o, g)| json!([k, self.ps[o].id, g])).collect()) } else { vec![] },
            "skip_to": mi.map_or(vec![], |i| (0..self.ps.len()).filter(|&t| self.can_skip(i, t)).map(|t| self.ps[t].id).collect::<Vec<_>>()),
            "round_res": self.round_res,
            "winners": self.winners.iter().map(|&w| self.ps[w].id).collect::<Vec<_>>(),
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        // skor party: jumlah tahap yang selesai (+5 untuk pemenang)
        (self.ph == Ph::Over).then(|| {
            let pts: Vec<i64> = (0..self.ps.len()).map(|i| (self.tahap[i] - 1) as i64 + if self.winners.contains(&i) { 5 } else { 0 }).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        if i != self.cur { return None; }
        let lv = level.clamp(1, 3) as usize - 1;
        let h = &self.hands[i];
        match self.ph {
            Ph::Draw => {
                let take = self.pile.last().is_some_and(|&top| {
                    if top.skip() { return false; }
                    if top.wild() { return lv > 0 || fastrand::bool(); }
                    if lv == 0 && fastrand::f64() < 0.5 { return false; }
                    if !self.laid[i].is_empty() { return self.laid.iter().flatten().any(|g| g.fits(top).is_some()); }
                    if self.tahap[i] > self.goal { return false; }
                    let reqs = self.reqs(i);
                    let now = missing(h, reqs);
                    let mut more = h.clone();
                    more.push(top);
                    // ambil kalau setelah membuang kartu terburuk, kekurangannya berkurang
                    (0..more.len()).filter(|&k| k != more.len() - 1).any(|k| { let mut r = more.clone(); r.remove(k); missing(&r, reqs) < now })
                });
                Some(json!({"a": "draw", "from": if take { "pile" } else { "deck" }}))
            }
            Ph::Play => {
                if self.laid[i].is_empty() && self.tahap[i] <= self.goal && solve(h, self.reqs(i)).is_some() { return Some(json!({"a": "lay"})); }
                let hits = self.hits(i);
                // tempel kartu biasa dulu; Bebas ditempel kalau tinggal sedikit kartu
                if let Some(&(k, o, g)) = hits.iter().find(|x| !h[x.0].wild()).or_else(|| hits.iter().find(|_| h.len() <= 3 || lv == 2)) {
                    return Some(json!({"a": "hit", "i": k, "p": self.ps[o].id, "g": g}));
                }
                // Lewati: sasar pemain yang paling dekat menang
                if let Some(k) = h.iter().position(|c| c.skip()) {
                    let ts: Vec<usize> = (0..self.ps.len()).filter(|&t| self.can_skip(i, t)).collect();
                    let t = match lv {
                        0 => ts.get(fastrand::usize(..ts.len().max(1))).copied(),
                        1 => ts.iter().copied().min_by_key(|&t| (t + self.ps.len() - i) % self.ps.len()),
                        _ => ts.iter().copied().max_by_key(|&t| (self.tahap[t] * 100) as i64 + if self.laid[t].is_empty() { 0 } else { 50 } - self.hands[t].len() as i64),
                    };
                    return Some(json!({"a": "discard", "i": k, "to": t.map(|t| self.ps[t].id)}));
                }
                Some(json!({"a": "discard", "i": self.worst(i, lv)}))
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn c(n: u8, col: u8) -> Card { Card { n, c: col } }
    fn wild() -> Card { Card { n: W, c: 0 } }
    fn game(n: u32, s: Value) -> Tangga {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Tangga::new(ps, &s);
        assert_eq!(g.ph, Ph::Deal);
        g.tick(&mut vec![]);
        g
    }

    #[test]
    fn dek_dan_bagi() {
        let g = game(4, json!({}));
        let all = g.hands.iter().map(Vec::len).sum::<usize>() + g.deck.len() + g.pile.len();
        assert_eq!(all, 108);
        assert!(g.hands.iter().all(|h| h.len() == 10));
    }

    #[test]
    fn pencari_tahap() {
        // tahap 1: dua kumpulan 3, boleh angka sama
        let h = vec![c(10, 0), c(10, 1), c(10, 2), c(10, 3), c(10, 0), c(10, 1), c(2, 0)];
        assert!(solve(&h, PHASES[0]).is_some());
        // tahap 2: kumpulan 3 + urutan 4, kartu 5 dibutuhkan keduanya -> Bebas mengisi
        let h = vec![c(5, 0), c(5, 1), wild(), c(3, 0), c(4, 1), c(5, 2), c(6, 3)];
        assert!(solve(&h, PHASES[1]).is_some());
        let h = vec![c(5, 0), c(5, 1), c(3, 0), c(4, 1), c(5, 2), c(6, 3)];
        assert!(solve(&h, PHASES[1]).is_none());
        // urutan 9 dengan dua Bebas, tidak boleh lewat 12
        let h = vec![c(4, 0), c(5, 0), c(6, 1), wild(), c(8, 2), c(9, 0), c(10, 3), wild(), c(12, 1)];
        let s = solve(&h, PHASES[5]).unwrap();
        assert_eq!((s[0].3, s[0].4), (4, 12));
        // tahap 8: 7 kartu satu warna
        let h = vec![c(1, 2), c(5, 2), c(5, 2), c(9, 2), c(11, 2), wild(), c(3, 2), c(3, 1)];
        assert!(solve(&h, PHASES[7]).is_some());
        // grup tidak boleh semuanya Bebas
        assert!(solve(&[wild(), wild(), wild(), c(1, 0), c(1, 1), c(1, 2)], PHASES[0]).is_some());
        assert!(solve(&[wild(), wild(), wild(), wild(), wild(), c(1, 0)], PHASES[0]).is_none());
        assert_eq!(missing(&[c(7, 0), c(7, 1), c(9, 0)], PHASES[0]), 3);
    }

    #[test]
    fn giliran_tempel_lewati() {
        let mut g = game(3, json!({}));
        let (a, b, cc) = (g.cur, (g.cur + 1) % 3, (g.cur + 2) % 3);
        let id = |i: usize| (i + 1) as u32;
        // a punya tahap 1 + kartu untuk ditempel + Lewati
        g.hands[a] = vec![c(3, 0), c(3, 1), c(3, 2), c(8, 0), c(8, 1), wild(), c(3, 3), c(9, 1), Card { n: S, c: 0 }];
        g.pile.push(c(1, 1));
        assert!(!g.action(id(b), false, &json!({"a": "draw"}), &mut vec![]), "bukan gilirannya");
        assert!(g.action(id(a), false, &json!({"a": "draw", "from": "pile"}), &mut vec![]));
        assert!(!g.action(id(a), false, &json!({"a": "draw"}), &mut vec![]), "hanya sekali ambil");
        assert!(g.action(id(a), false, &json!({"a": "lay"}), &mut vec![]));
        assert_eq!(g.laid[a].len(), 2);
        // tempel 3 sisa ke kumpulan 3 miliknya sendiri
        let k = g.hands[a].iter().position(|x| x.n == 3).unwrap();
        let gi = g.laid[a].iter().position(|x| x.val == 3).unwrap();
        assert!(!g.action(id(a), false, &json!({"a": "hit", "i": g.hands[a].iter().position(|x| x.n == 9).unwrap(), "p": id(a), "g": gi}), &mut vec![]));
        assert!(g.action(id(a), false, &json!({"a": "hit", "i": k, "p": id(a), "g": gi}), &mut vec![]));
        // Lewati ke b: b dilewati, lalu c yang main; b tidak bisa dilewati lagi sebelum main normal
        let k = g.hands[a].iter().position(|x| x.skip()).unwrap();
        assert!(!g.action(id(a), false, &json!({"a": "discard", "i": k}), &mut vec![]), "Lewati butuh sasaran");
        assert!(g.action(id(a), false, &json!({"a": "discard", "i": k, "to": id(b)}), &mut vec![]));
        assert_eq!(g.cur, cc);
        assert!(g.blocked[b] && !g.can_skip(cc, b));
        assert!(!g.action(id(cc), false, &json!({"a": "draw", "from": "pile"}), &mut vec![]), "Lewati di buangan tidak bisa diambil");
    }

    #[test]
    fn habis_kartu_naik_tahap_dan_poin() {
        let mut g = game(2, json!({"round_ms": 0}));
        let (a, b) = (g.cur, 1 - g.cur);
        g.hands[a] = vec![c(4, 0), c(4, 1), c(4, 2), c(6, 0), c(6, 1), c(6, 2), c(1, 3)];
        g.hands[b] = vec![c(11, 0), wild(), Card { n: S, c: 0 }, c(2, 2)];
        g.action((a + 1) as u32, false, &json!({"a": "draw"}), &mut vec![]);
        g.hands[a].truncate(7);
        assert!(g.action((a + 1) as u32, false, &json!({"a": "lay"}), &mut vec![]));
        assert!(g.action((a + 1) as u32, false, &json!({"a": "discard", "i": 0}), &mut vec![]));
        assert_eq!(g.ph, Ph::Round);
        assert_eq!(g.tahap, if a == 0 { vec![2, 1] } else { vec![1, 2] });
        assert_eq!(g.score[b], 10 + 25 + 15 + 5);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.round), (Ph::Deal, 2));
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, goal) in [(2, 1, 2), (4, 2, 3), (6, 3, 3), (3, 3, 10)] {
            let mut g = game(n, json!({"goal": goal, "round_ms": 0}));
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 100_000, "game bot harus selesai");
                if matches!(g.ph, Ph::Deal | Ph::Round) { g.tick(&mut vec![]); continue; }
                let id = g.ps[g.cur].id;
                let a = g.bot(id, level).expect("bot selalu punya aksi di gilirannya");
                assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
                let laid: usize = g.laid.iter().flatten().map(|x| x.cards.len()).sum();
                let total = g.hands.iter().map(Vec::len).sum::<usize>() + g.deck.len() + g.pile.len() + laid;
                assert_eq!(total, 108, "jumlah kartu tetap");
            }
            assert!(!g.winners.is_empty());
            if goal == 10 { println!("10 tahap, 3 bot: {} ronde, {steps} langkah", g.round); }
        }
    }
}
