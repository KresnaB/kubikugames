//! Cangkulan: game kartu remi klasik Indonesia (aturan pagat.com). 7 kartu per pemain, sisanya tumpukan cangkulan.
//! Pemimpin meja membuka kartu apa saja, pemain lain wajib mengikuti jenisnya. Tidak punya = mencangkul dari tumpukan
//! satu per satu sampai dapat jenis itu, lalu memainkannya. Tumpukan habis = lewat dan mengambil kartu meja
//! (dibagi bergiliran kalau yang lewat lebih dari satu). Kartu tertinggi jenis yang dibuka memenangkan meja dan
//! membuka meja berikutnya. Kartu habis = selamat. Tujuan "loser": main sampai tersisa satu pemegang kartu (kalah);
//! "winner": selesai saat ada yang habis duluan, sisanya diurutkan dari kartu paling sedikit.
use super::cards::*;
use super::*;
use std::collections::VecDeque;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Play, Trick, Over }

const TRICK_MS: u64 = 1800;
const DRY_MAX: u32 = 100;

pub struct Cangkul {
    ps: Vec<P>,
    winner_goal: bool,
    turn_ms: u64,
    hands: Vec<Vec<Card>>, // selalu urut jenis lalu nilai
    stock: Vec<Card>,      // kartu teratas = terakhir
    trick: Vec<(usize, Card)>,
    passed: Vec<usize>,
    order: Vec<usize>, // urutan giliran meja ini: pemain yang masih pegang kartu saat meja dibuka
    pos: usize,
    leader: usize,
    cur: usize,
    dug: usize,
    win: Option<usize>,
    places: Vec<usize>,      // urutan selamat
    rank: Vec<usize>,        // peringkat akhir per kursi (1 = terbaik), diisi saat selesai
    gone: Vec<Card>,         // kartu meja yang sudah dibuang (publik, untuk bot)
    void: Vec<[bool; 4]>,    // publik: pemain ketahuan tidak punya jenis ini (mencangkul/lewat)
    pts: Vec<i64>,
    dry: u32,             // meja selesai sejak tumpukan habis
    loser: Option<usize>,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    log: VecDeque<String>,
    seq: u64,
}

impl Cangkul {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let mut stock = deck(1);
        let hands = (0..n).map(|_| stock.split_off(stock.len() - 7)).collect();
        let mut g = Cangkul {
            winner_goal: s["goal"] == "winner",
            turn_ms: num(s, "turn", 20, 10, 60) * 1000,
            hands, stock, trick: vec![], passed: vec![], order: vec![], pos: 0, leader: 0, cur: 0, dug: 0, win: None,
            places: vec![], rank: vec![0; n], gone: vec![], void: vec![[false; 4]; n], pts: vec![0; n], dry: 0, loser: None,
            ph: Ph::Play, until: None, total: 0, log: VecDeque::new(), seq: 0, ps,
        };
        for h in &mut g.hands { h.sort_by_key(|c| (c.s, c.r)); }
        g.start_trick(fastrand::usize(..n));
        let nm = g.name(g.leader);
        g.say(format!("Game dimulai. {nm} membuka meja pertama"));
        g
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn lead(&self) -> Option<u8> { self.trick.first().map(|t| t.1.s) }
    fn has(&self, i: usize, s: u8) -> bool { self.hands[i].iter().any(|c| c.s == s) }
    fn holders(&self) -> usize { self.hands.iter().filter(|h| !h.is_empty()).count() }
    fn give(&mut self, i: usize, c: Card) {
        self.hands[i].push(c);
        self.hands[i].sort_by_key(|c| (c.s, c.r));
    }

    /// meja baru, dibuka `from` atau pemain berikutnya searah jarum jam yang masih pegang kartu
    fn start_trick(&mut self, from: usize) {
        let n = self.ps.len();
        self.order = (0..n).map(|k| (from + k) % n).filter(|&i| !self.hands[i].is_empty()).collect();
        self.leader = self.order[0];
        self.cur = self.leader;
        self.pos = 0;
        self.dug = 0;
        self.trick.clear();
        self.passed.clear();
        self.win = None;
        self.set(Ph::Play, self.turn_ms);
    }

    fn playable(&self, i: usize) -> Vec<usize> {
        if self.ph != Ph::Play || self.cur != i { return vec![]; }
        let h = &self.hands[i];
        match self.lead() {
            None => (0..h.len()).collect(),
            Some(s) => (0..h.len()).filter(|&k| h[k].s == s).collect(),
        }
    }
    fn must_dig(&self, i: usize) -> bool {
        self.ph == Ph::Play && self.cur == i && !self.stock.is_empty() && self.lead().is_some_and(|s| !self.has(i, s))
    }

    fn play(&mut self, i: usize, k: usize) -> bool {
        if !self.playable(i).contains(&k) { return false; }
        let c = self.hands[i].remove(k);
        let nm = self.name(i);
        self.say(if self.trick.is_empty() { format!("{nm} membuka {}", c.label()) } else { format!("{nm} main {}", c.label()) });
        self.trick.push((i, c));
        if self.hands[i].is_empty() {
            self.places.push(i);
            self.dry = 0;
            let k = self.places.len();
            self.say(format!("{nm} selamat! (urutan {k})"));
            if self.winner_goal || self.holders() <= 1 {
                self.finish();
                return true;
            }
        }
        self.next();
        true
    }

    fn dig(&mut self, i: usize) -> bool {
        if !self.must_dig(i) { return false; }
        let s = self.lead().unwrap();
        let c = self.stock.pop().unwrap();
        self.give(i, c);
        self.dug += 1;
        // yang ikut terambil jenis lain: info "tidak punya jenis X" yang lain tidak berlaku lagi
        if c.s != s { self.void[i] = [false; 4]; }
        self.void[i][s as usize] = true;
        let nm = self.name(i);
        if c.s == s {
            self.say(format!("{nm} mencangkul {} kartu", self.dug));
            self.set(Ph::Play, self.turn_ms);
        } else if self.stock.is_empty() {
            self.say(format!("{nm} mencangkul {} kartu, tumpukan habis", self.dug));
            self.pass();
            self.next();
        }
        true
    }

    fn pass(&mut self) {
        let i = self.cur;
        self.passed.push(i);
        let s = self.lead().unwrap() as usize;
        self.void[i][s] = true;
        let nm = self.name(i);
        self.say(format!("{nm} lewat (tumpukan habis)"));
    }

    /// giliran berikutnya di meja ini; yang tidak bisa mengikuti saat tumpukan habis otomatis lewat
    fn next(&mut self) {
        loop {
            self.pos += 1;
            if self.pos >= self.order.len() { return self.end_trick(); }
            self.cur = self.order[self.pos];
            self.dug = 0;
            if self.stock.is_empty() && !self.has(self.cur, self.lead().unwrap()) {
                self.pass();
                continue;
            }
            return self.set(Ph::Play, self.turn_ms);
        }
    }

    fn end_trick(&mut self) {
        let &(w, c) = self.trick.iter().max_by_key(|t| t.1.r).unwrap();
        self.win = Some(w);
        let nm = self.name(w);
        self.say(format!("{nm} memenangkan meja dengan {}", c.label()));
        self.set(Ph::Trick, TRICK_MS);
    }

    /// jeda meja selesai: kartu meja dibuang, atau dibagi bergiliran ke yang lewat; pemenang membuka meja berikutnya
    fn collect(&mut self) {
        let trick = std::mem::take(&mut self.trick);
        if self.passed.is_empty() {
            self.gone.extend(trick.iter().map(|t| t.1));
        } else {
            let ps = self.passed.clone();
            for (k, &(_, c)) in trick.iter().enumerate() {
                let p = ps[k % ps.len()];
                self.give(p, c);
                self.void[p][c.s as usize] = false;
            }
            for (x, &p) in ps.iter().enumerate() {
                let got = (x..trick.len()).step_by(ps.len()).count();
                if got > 0 {
                    let nm = self.name(p);
                    self.say(format!("{nm} mengambil {got} kartu dari meja"));
                }
            }
        }
        if self.stock.is_empty() {
            self.dry += 1;
            // ponytail: tanpa tumpukan kartu meja bisa berputar terus di antara yang lewat; batas meja lalu yang
            // kartunya paling banyak kalah. Naikkan DRY_MAX kalau terasa terlalu cepat.
            if self.dry >= DRY_MAX {
                self.say("Tumpukan sudah lama habis, permainan dihentikan: diurutkan dari sisa kartu paling sedikit".into());
                return self.finish();
            }
        }
        self.start_trick(self.win.unwrap_or(self.leader));
    }

    fn finish(&mut self) {
        let n = self.ps.len();
        let cnt: Vec<usize> = self.hands.iter().map(Vec::len).collect();
        for i in 0..n {
            self.rank[i] = match self.places.iter().position(|&p| p == i) {
                Some(k) => k + 1,
                // belum habis: diurutkan dari kartu paling sedikit (seri = peringkat sama)
                None => self.places.len() + 1 + (0..n).filter(|&j| cnt[j] > 0 && cnt[j] < cnt[i]).count(),
            };
            self.pts[i] = (n - self.rank[i]) as i64;
        }
        if self.winner_goal {
            let w = (0..n).min_by_key(|&i| self.rank[i]).unwrap();
            let nm = self.name(w);
            self.say(format!("{nm} menang!"));
        } else if let Some(l) = (0..n).filter(|&i| cnt[i] > 0).max_by_key(|&i| (self.rank[i], std::cmp::Reverse(i))) {
            self.loser = Some(l);
            let nm = self.name(l);
            self.say(format!("{nm} kalah! Masih memegang {} kartu", cnt[l]));
        }
        self.ph = Ph::Over;
        self.until = None;
        self.total = 0;
    }

    /// waktu habis: selesaikan giliran sekaligus (cangkul sampai dapat, lalu main kartu terendah; atau lewat)
    fn auto(&mut self) {
        let i = self.cur;
        while self.must_dig(i) { self.dig(i); }
        if self.ph != Ph::Play || self.cur != i { return; }
        let h = &self.hands[i];
        let k = match self.lead() {
            Some(s) => h.iter().position(|c| c.s == s),
            // membuka: kartu terendah dari jenis terbanyak
            None => {
                let s = (0..4u8).max_by_key(|&s| (h.iter().filter(|c| c.s == s).count(), 4 - s)).unwrap();
                h.iter().position(|c| c.s == s)
            }
        };
        if let Some(k) = k { self.play(i, k); }
    }

    /// kartu jenis `s` bernilai di atas `r` yang belum terlihat (bukan di tanganku, di meja, atau sudah dibuang)
    fn unseen_above(&self, i: usize, s: u8, r: u8) -> usize {
        (r + 1..=14).map(|r| Card { r, s })
            .filter(|c| !self.gone.contains(c) && !self.hands[i].contains(c) && !self.trick.iter().any(|t| t.1 == *c))
            .count()
    }
}

impl Game for Cangkul {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        match a["a"].as_str() {
            Some("play") => a["i"].as_u64().is_some_and(|k| self.play(i, k as usize)),
            Some("dig") => self.dig(i),
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Play => {
                let nm = self.name(self.cur);
                self.say(format!("Waktu {nm} habis"));
                self.auto();
            }
            Ph::Trick => self.collect(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        let over = self.ph == Ph::Over;
        let id = |i: usize| self.ps[i].id;
        let place = |i: usize| if over { Some(self.rank[i]) } else { self.places.iter().position(|&p| p == i).map(|k| k + 1) };
        json!({
            "phase": match self.ph { Ph::Play => "play", Ph::Trick => "trick", Ph::Over => "over" },
            "goal": if self.winner_goal { "winner" } else { "loser" },
            "cur": (!over).then(|| id(self.cur)), "leader": id(self.leader), "lead": self.lead(),
            "trick": self.trick.iter().map(|&(i, c)| json!({"by": id(i), "card": c.json()})).collect::<Vec<_>>(),
            "passed": self.passed.iter().map(|&i| id(i)).collect::<Vec<_>>(),
            "win": self.win.map(id),
            "stock": self.stock.len(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "count": self.hands[i].len(), "place": place(i),
            })).collect::<Vec<_>>(),
            "hand": mi.map(|i| cards_json(&self.hands[i])),
            "playable": mi.map_or(vec![], |i| self.playable(i)),
            "must_dig": mi.is_some_and(|i| self.must_dig(i)),
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
            "ranking": over.then(|| {
                let mut r: Vec<usize> = (0..self.ps.len()).collect();
                r.sort_by_key(|&i| self.rank[i]);
                r.iter().map(|&i| json!({"id": id(i), "place": self.rank[i], "count": self.hands[i].len(), "pts": self.pts[i]})).collect::<Vec<_>>()
            }),
            "loser": self.loser.map(id),
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &self.pts)}))
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.ps.iter().position(|p| p.id == id)?;
        if self.ph != Ph::Play || self.cur != i { return None; }
        if self.must_dig(i) { return Some(json!({"a": "dig"})); }
        let pl = self.playable(i);
        if pl.is_empty() { return None; }
        let h = &self.hands[i];
        let play = |k: usize| Some(json!({"a": "play", "i": k}));
        // kartu berputar lama tanpa ada yang selamat: sesekali main acak supaya tidak terjebak pola yang sama
        if level <= 1 || (self.dry >= 8 && fastrand::f32() < 0.3) { return play(pl[fastrand::usize(..pl.len())]); }
        let Some(s) = self.lead() else {
            // membuka: jenis terpanjang, kartu terendah. Level 3: jenis yang kemungkinan tidak dimiliki lawan
            // (ketahuan mencangkul/lewat, atau tinggal sedikit kartunya yang belum terlihat) supaya mereka mencangkul
            let mine = |s: u8| h.iter().filter(|c| c.s == s).count() as i32;
            let score = |s: u8| {
                if level < 3 { return mine(s) * 10; }
                let voids = self.order.iter().filter(|&&j| j != i && self.void[j][s as usize]).count() as i32;
                let unseen = self.unseen_above(i, s, 1) as i32;
                voids * 8 + (6 - unseen).max(0) * 3 + mine(s) * 2
            };
            let s = (0..4u8).filter(|&s| mine(s) > 0).max_by_key(|&s| (score(s), fastrand::u8(..)))?;
            return play(h.iter().position(|c| c.s == s)?);
        };
        let best = self.trick.iter().map(|t| t.1.r).max().unwrap_or(0);
        let win: Vec<usize> = pl.iter().copied().filter(|&k| h[k].r > best).collect();
        let (lo, hi) = (pl[0], *pl.last().unwrap());
        if win.is_empty() { return play(hi); } // tidak bisa menang: buang kartu tertinggi
        if self.pos + 1 == self.order.len() { return play(hi); } // terakhir: ambil alih meja
        // level 3: kartu yang pasti menang (tidak ada kartu lebih tinggi yang belum terlihat) dimainkan
        if level >= 3 {
            if let Some(&k) = win.iter().find(|&&k| self.unseen_above(i, s, h[k].r) == 0) { return play(k); }
        }
        play(lo)
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32, s: Value) -> Cangkul {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Cangkul::new(ps, &s)
    }
    fn c(r: u8, s: u8) -> Card { Card { r, s } }
    /// tangan & tumpukan tertentu, meja baru dibuka kursi `lead`
    fn setup(g: &mut Cangkul, hands: Vec<Vec<Card>>, stock: Vec<Card>, lead: usize) {
        g.hands = hands;
        for h in &mut g.hands { h.sort_by_key(|c| (c.s, c.r)); }
        g.stock = stock;
        g.gone.clear();
        g.places.clear();
        g.start_trick(lead);
    }
    fn play(g: &mut Cangkul, i: usize, card: Card) -> bool {
        let k = g.hands[i].iter().position(|&x| x == card).expect("kartu ada di tangan");
        let id = g.ps[i].id;
        g.action(id, false, &json!({"a": "play", "i": k}), &mut vec![])
    }
    fn dig(g: &mut Cangkul, i: usize) -> bool {
        let id = g.ps[i].id;
        g.action(id, false, &json!({"a": "dig"}), &mut vec![])
    }
    fn total(g: &Cangkul) -> usize {
        g.hands.iter().map(Vec::len).sum::<usize>() + g.stock.len() + g.gone.len() + g.trick.len()
    }

    #[test]
    fn bagi_tujuh() {
        for n in 2..=7 {
            let g = game(n, json!({}));
            assert!(g.hands.iter().all(|h| h.len() == 7));
            assert_eq!(g.stock.len(), 52 - 7 * n as usize);
            assert_eq!(total(&g), 52);
            assert_eq!(g.ph, Ph::Play);
            assert_eq!(g.cur, g.leader);
            assert_eq!(g.playable(g.cur).len(), 7, "pembuka boleh kartu apa saja");
            assert!(g.hands.iter().all(|h| h.windows(2).all(|w| (w[0].s, w[0].r) < (w[1].s, w[1].r))), "urut");
        }
        assert_eq!(game(2, json!({"turn": 45})).turn_ms, 45_000);
        assert!(game(2, json!({"goal": "winner"})).winner_goal);
    }

    #[test]
    fn wajib_ikut_jenis() {
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 1), c(14, 0)], vec![c(3, 2), c(4, 1)]], vec![c(7, 3)], 0);
        assert!(!play(&mut g, 1, c(5, 1)), "bukan giliran");
        assert!(play(&mut g, 0, c(9, 1)));
        assert_eq!(g.lead(), Some(1));
        assert!(!play(&mut g, 1, c(14, 0)), "punya hati, wajib hati");
        assert!(!dig(&mut g, 1), "tidak boleh mencangkul kalau bisa mengikuti");
        assert_eq!(g.playable(1), vec![1]);
        assert!(play(&mut g, 1, c(5, 1)));
        assert!(!play(&mut g, 2, c(3, 2)));
        assert!(play(&mut g, 2, c(4, 1)));
        assert_eq!(g.ph, Ph::Trick);
        assert_eq!(g.win, Some(0), "9♥ tertinggi");
        assert_eq!(g.log[0], "p1 memenangkan meja dengan 9♥");
    }

    #[test]
    fn mencangkul_sampai_dapat() {
        let mut g = game(2, json!({}));
        // tumpukan: atas = terakhir. p2 tidak punya hati, mencangkul 2♣ lalu J♠ lalu 8♥
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3), c(14, 0)]], vec![c(3, 2), c(8, 1), c(11, 0), c(2, 3)], 0);
        assert!(play(&mut g, 0, c(9, 1)));
        assert!(g.must_dig(1) && g.playable(1).is_empty());
        assert!(!play(&mut g, 1, c(5, 3)));
        assert!(dig(&mut g, 1) && dig(&mut g, 1));
        assert!(g.must_dig(1), "belum dapat hati");
        assert!(dig(&mut g, 1));
        assert!(!g.must_dig(1) && !dig(&mut g, 1), "sudah dapat 8♥");
        assert_eq!(g.hands[1].len(), 5);
        assert_eq!(g.stock, vec![c(3, 2)]);
        assert_eq!(g.log[0], "p2 mencangkul 3 kartu");
        assert!(g.void[1][1]);
        assert!(play(&mut g, 1, c(8, 1)));
        assert_eq!(g.win, Some(0));
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.leader, g.cur), (Ph::Play, 0, 0), "pemenang membuka meja berikutnya");
        assert_eq!(g.gone, vec![c(9, 1), c(8, 1)]);
    }

    #[test]
    fn tumpukan_habis_lewat_ambil_meja() {
        // satu yang lewat: semua kartu meja ke dia
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3), c(14, 0)], vec![c(12, 1), c(3, 0)]], vec![], 0);
        assert!(play(&mut g, 0, c(9, 1)));
        assert_eq!(g.cur, 2, "p2 otomatis lewat");
        assert_eq!(g.passed, vec![1]);
        assert!(g.log.iter().any(|l| l == "p2 lewat (tumpukan habis)"));
        assert!(play(&mut g, 2, c(12, 1)));
        assert_eq!((g.ph, g.win), (Ph::Trick, Some(2)));
        assert_eq!(g.hands[1].len(), 2, "kartu meja baru pindah setelah jeda");
        g.tick(&mut vec![]);
        assert_eq!(g.hands[1], vec![c(14, 0), c(9, 1), c(12, 1), c(5, 3)]);
        assert!(g.gone.is_empty());
        assert_eq!(g.leader, 2);

        // dua yang lewat: dibagi bergiliran mulai dari yang lewat pertama
        let mut g = game(4, json!({}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3)], vec![c(12, 1), c(3, 0)], vec![c(4, 2)]], vec![], 0);
        assert!(play(&mut g, 0, c(9, 1)));
        assert!(play(&mut g, 2, c(12, 1)));
        assert_eq!(g.passed, vec![1, 3]);
        g.tick(&mut vec![]);
        assert_eq!(g.hands[1], vec![c(9, 1), c(5, 3)], "kartu ke-1 ke p2");
        assert_eq!(g.hands[3], vec![c(12, 1), c(4, 2)], "kartu ke-2 ke p4");

        // mencangkul sampai tumpukan habis tanpa dapat = lewat
        let mut g = game(2, json!({}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3)]], vec![c(3, 2)], 0);
        assert!(play(&mut g, 0, c(9, 1)));
        assert!(dig(&mut g, 1));
        assert_eq!((g.ph, g.passed.clone()), (Ph::Trick, vec![1]));
        g.tick(&mut vec![]);
        assert_eq!(g.hands[1].len(), 3);
    }

    #[test]
    fn tertinggi_menang_dan_membuka() {
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(5, 2), c(2, 0)], vec![c(14, 2), c(3, 0)], vec![c(13, 2), c(4, 0)]], vec![c(6, 3)], 1);
        assert_eq!(g.order, vec![1, 2, 0]);
        assert!(play(&mut g, 1, c(3, 0)));
        assert!(play(&mut g, 2, c(4, 0)));
        assert!(play(&mut g, 0, c(2, 0)));
        assert_eq!(g.win, Some(2), "4♠ tertinggi, bukan A♦ yang tidak dimainkan");
        g.tick(&mut vec![]);
        assert_eq!((g.leader, g.cur, g.order.clone()), (2, 2, vec![2, 0, 1]));
    }

    #[test]
    fn selamat_di_tengah_meja() {
        // p1 membuka kartu terakhirnya: selamat, meja tetap jalan dan kartunya tetap dihitung
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(14, 1)], vec![c(5, 1), c(2, 0)], vec![c(3, 1), c(4, 0)]], vec![c(6, 3)], 0);
        assert!(play(&mut g, 0, c(14, 1)));
        assert_eq!((g.ph, g.places.clone()), (Ph::Play, vec![0]));
        assert!(g.log[0].contains("selamat! (urutan 1)"));
        assert_eq!(g.view(1)["players"][0]["place"], 1);
        assert!(play(&mut g, 1, c(5, 1)));
        assert!(play(&mut g, 2, c(3, 1)));
        assert_eq!(g.win, Some(0), "A♥ milik yang sudah selamat tetap menang");
        g.tick(&mut vec![]);
        assert_eq!(g.leader, 1, "pemenang sudah habis: giliran membuka pindah ke kiri");
        assert_eq!(g.order, vec![1, 2]);
    }

    #[test]
    fn tujuan_kalah_dan_menang() {
        // loser: main terus sampai tersisa satu pemegang kartu
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(14, 1)], vec![c(5, 1), c(2, 0)], vec![c(3, 1), c(4, 0)]], vec![c(6, 3)], 0);
        play(&mut g, 0, c(14, 1));
        play(&mut g, 1, c(5, 1));
        play(&mut g, 2, c(3, 1));
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Play);
        assert!(play(&mut g, 1, c(2, 0)));
        assert_eq!(g.ph, Ph::Over, "tinggal p3 yang pegang kartu");
        assert!(g.result().is_some());
        assert_eq!(g.pts, vec![2, 1, 0]);
        let v = g.view(1);
        assert_eq!(v["loser"], 3);
        assert_eq!(v["ranking"][2]["id"], 3);
        assert_eq!(v["trick"].as_array().unwrap().len(), 1, "meja terakhir tetap tampil");
        assert_eq!(total(&g), 6, "p3 4♠ + tumpukan 1 + buangan 3 + meja 1");
        g.tick(&mut vec![]);
        assert!(g.deadline().is_none() && g.ph == Ph::Over);

        // winner: selesai saat ada yang habis pertama, sisanya urut kartu paling sedikit (seri sama)
        let mut g = game(4, json!({"goal": "winner"}));
        setup(&mut g, vec![vec![c(14, 1)], vec![c(5, 1), c(2, 0)], vec![c(3, 1), c(4, 0), c(5, 0)], vec![c(6, 1), c(7, 0)]], vec![c(6, 3)], 0);
        assert!(play(&mut g, 0, c(14, 1)));
        assert_eq!(g.ph, Ph::Over);
        assert_eq!(g.pts, vec![3, 2, 0, 2]);
        assert_eq!(g.rank, vec![1, 2, 4, 2]);
        assert!(g.view(1)["loser"].is_null());
    }

    #[test]
    fn batas_meja_tanpa_tumpukan() {
        // kartu berputar terlalu lama tanpa ada yang selamat: dihentikan, kartu terbanyak kalah
        let mut g = game(3, json!({}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3), c(14, 0), c(3, 3)], vec![c(12, 1), c(3, 0)]], vec![], 0);
        g.dry = DRY_MAX - 1;
        play(&mut g, 0, c(9, 1));
        play(&mut g, 2, c(12, 1));
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Over);
        assert_eq!(g.hands[1].len(), 5);
        assert_eq!(g.rank, vec![1, 3, 1]);
        assert_eq!(g.view(1)["loser"], 2);
        // tujuan cari pemenang: belum ada yang selamat, kartu paling sedikit menang
        let mut g = game(3, json!({"goal": "winner"}));
        setup(&mut g, vec![vec![c(9, 1), c(2, 0)], vec![c(5, 3), c(14, 0), c(3, 3)], vec![c(12, 1), c(3, 0), c(4, 0)]], vec![], 0);
        g.dry = DRY_MAX - 1;
        play(&mut g, 0, c(9, 1));
        play(&mut g, 2, c(12, 1));
        g.tick(&mut vec![]);
        assert_eq!(g.ph, Ph::Over);
        assert!(g.result().is_some());
        assert_eq!(g.rank, vec![1, 3, 2]);
        assert!(g.view(1)["loser"].is_null());
        assert_eq!(g.log[0], "p1 menang!");
    }

    #[test]
    fn waktu_habis_main_otomatis() {
        let mut g = game(3, json!({}));
        // membuka: kartu terendah dari jenis terbanyak (wajik)
        setup(&mut g, vec![vec![c(9, 2), c(4, 2), c(2, 0)], vec![c(13, 2), c(6, 2), c(3, 0)], vec![c(5, 3), c(6, 0)]], vec![c(2, 1), c(8, 2), c(10, 3)], 0);
        g.tick(&mut vec![]);
        assert_eq!(g.trick, vec![(0, c(4, 2))]);
        assert!(g.log.iter().any(|l| l == "Waktu p1 habis"));
        // mengikuti: kartu terendah jenis itu
        g.tick(&mut vec![]);
        assert_eq!(g.trick[1], (1, c(6, 2)));
        // harus mencangkul: cangkul sampai dapat lalu main
        g.tick(&mut vec![]);
        assert_eq!(g.trick[2], (2, c(8, 2)));
        assert_eq!(g.hands[2], vec![c(6, 0), c(5, 3), c(10, 3)]);
        assert_eq!(g.stock, vec![c(2, 1)]);
        assert_eq!(g.ph, Ph::Trick);
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.leader), (Ph::Play, 2));
    }

    #[test]
    fn tidak_bocor() {
        let g = game(4, json!({}));
        let me = g.ps[0].id;
        let s = g.view(me).to_string();
        assert_eq!(s.matches("\"r\":").count(), 7, "hanya kartuku");
        let v = g.view(999);
        assert!(v["hand"].is_null() && !v["must_dig"].as_bool().unwrap());
        assert_eq!(v.to_string().matches("\"r\":").count(), 0, "penonton tidak melihat kartu");
        let mut g = g;
        let l = g.leader;
        g.auto();
        let viewer = g.ps[(l + 1) % 4].id;
        let k = g.view(viewer).to_string().matches("\"r\":").count();
        assert_eq!(k, 7 + 1, "tanganku + kartu meja");
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, goal) in [(2, 1, "loser"), (2, 3, "loser"), (7, 1, "loser"), (7, 3, "loser"), (4, 2, "loser"), (5, 3, "winner"), (3, 2, "winner")] {
            for _ in 0..30 {
                let mut g = game(n, json!({"goal": goal}));
                let mut steps = 0;
                while g.result().is_none() {
                    steps += 1;
                    assert!(steps < 50_000, "game bot harus selesai");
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
                    assert_eq!(total(&g), 52, "jumlah kartu tetap");
                }
                let holders = g.holders();
                if goal == "loser" { assert!(holders == 1 || g.dry >= DRY_MAX); } else { assert_eq!(g.places.len(), 1); }
                let mut p = g.pts.clone();
                p.sort();
                assert_eq!(*p.last().unwrap(), n as i64 - 1);
                if goal == "loser" && holders == 1 { assert_eq!(p, (0..n as i64).collect::<Vec<_>>()); }
                assert!(g.view(g.ps[0].id)["ranking"].as_array().unwrap().len() == n as usize);
            }
        }
    }
}
