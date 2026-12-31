//! "Habisin!": game kartu warna-angka. Buang kartu yang cocok warna atau angka/simbolnya, habiskan kartu duluan.
//! Klasik (108 kartu): Lewati, Balik, +2, Bebas, Bebas +4 (boleh ditantang), opsi tumpuk kartu tambah.
//! Tanpa Ampun (168 kartu): kartu tambah selalu bisa ditumpuk (nilai sama/lebih besar), +4 berwarna, Buang Semua,
//! Lewati Semua, Bebas Balik +4, Bebas +6, Bebas +10, Rolet Warna; tidak punya kartu = ambil terus sampai bisa main;
//! 0 = semua tangan dioper searah giliran; 7 = tukar tangan; pegang 25 kartu = gugur dari ronde.
//! Lupa bilang "Tinggal satu!" dan ketahuan sebelum pemain berikutnya bergerak = ambil 2 kartu.
//! Satu ronde = satu game: yang pertama menghabiskan kartu (atau tersisa sendiri) menang, poinnya dari sisa kartu
//! lawan (+250 per pemain yang gugur di Tanpa Ampun). Aturan kartu mengikuti buku aturan resmi Mattel.
use super::*;
use std::collections::VecDeque;

#[derive(Clone, Copy, PartialEq, Debug)]
enum K { N(u8), Skip, Rev, D2, D4, All, SkipAll, W, WD4, WRD4, WD6, WD10, Roul }

#[derive(Clone, Copy, PartialEq, Debug)]
struct Card { c: Option<u8>, k: K }

impl Card {
    fn wild(self) -> bool { self.c.is_none() }
    fn draw(self) -> u32 {
        match self.k { K::D2 => 2, K::D4 | K::WD4 | K::WRD4 => 4, K::WD6 => 6, K::WD10 => 10, _ => 0 }
    }
    fn pts(self) -> i64 {
        match self.k { K::N(n) => n as i64, _ if self.wild() => 50, _ => 20 }
    }
    fn key(self) -> String {
        match self.k {
            K::N(n) => n.to_string(),
            K::Skip => "skip".into(), K::Rev => "rev".into(), K::D2 => "d2".into(), K::D4 => "d4".into(),
            K::All => "all".into(), K::SkipAll => "skipall".into(), K::W => "w".into(), K::WD4 => "wd4".into(),
            K::WRD4 => "wrd4".into(), K::WD6 => "wd6".into(), K::WD10 => "wd10".into(), K::Roul => "roul".into(),
        }
    }
    fn name(self) -> String {
        let col = self.c.map_or("", |c| COLORS[c as usize]);
        let k = match self.k {
            K::N(n) => n.to_string(), K::Skip => "Lewati".into(), K::Rev => "Balik".into(), K::D2 => "+2".into(),
            K::D4 => "+4".into(), K::All => "Buang Semua".into(), K::SkipAll => "Lewati Semua".into(), K::W => "Bebas".into(),
            K::WD4 => "Bebas +4".into(), K::WRD4 => "Bebas Balik +4".into(), K::WD6 => "Bebas +6".into(),
            K::WD10 => "Bebas +10".into(), K::Roul => "Rolet Warna".into(),
        };
        if col.is_empty() { k } else { format!("{k} {col}") }
    }
    fn json(self) -> Value { json!({"c": self.c, "k": self.key()}) }
}

const COLORS: [&str; 4] = ["Merah", "Kuning", "Hijau", "Biru"];
const MERCY: usize = 25;

fn same_kind(a: K, b: K) -> bool {
    match (a, b) { (K::N(x), K::N(y)) => x == y, _ => std::mem::discriminant(&a) == std::mem::discriminant(&b) }
}

fn new_deck(nm: bool) -> Vec<Card> {
    let mut d = vec![];
    let mut put = |c: Option<u8>, k: K, n: usize| (0..n).for_each(|_| d.push(Card { c, k }));
    for c in (0..4).map(Some) {
        put(c, K::N(0), if nm { 2 } else { 1 });
        for n in 1..=9 { put(c, K::N(n), 2); }
        let a = if nm { 3 } else { 2 };
        put(c, K::Skip, a);
        put(c, K::Rev, a);
        put(c, K::D2, a);
        if nm {
            put(c, K::D4, 2);
            put(c, K::All, 3);
            put(c, K::SkipAll, 2);
        }
    }
    if nm {
        put(None, K::WRD4, 8);
        put(None, K::WD6, 4);
        put(None, K::WD10, 4);
        put(None, K::Roul, 8);
    } else {
        put(None, K::W, 4);
        put(None, K::WD4, 4);
    }
    fastrand::shuffle(&mut d);
    d
}

#[derive(PartialEq, Clone, Copy)]
/// Deal: kartu sedang dibagikan (animasi di klien), lalu masuk ke fase `after_deal`
enum Ph { Deal, Play, Pick, Challenge, Swap, Roulette, Over }

pub struct Habis {
    ps: Vec<P>,
    nm: bool,
    stacking: bool,
    multi: bool, // opsi: kartu angka kembar boleh dibuang sekaligus
    turn_ms: u64,
    hands: Vec<Vec<Card>>,
    deck: Vec<Card>,
    pile: Vec<Card>,
    color: u8,
    dir: i32,
    cur: usize,
    dealer: usize,
    out: Vec<bool>,
    pts: Vec<i64>,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    stack: u32,
    stack_v: u32,
    drew: Option<usize>,          // kartu yang baru diambil: hanya kartu ini yang boleh dimainkan
    called: Vec<bool>,            // sudah bilang "Tinggal satu!"
    open: Option<usize>,          // lupa bilang dan masih bisa ditangkap
    wd4: Option<(usize, bool)>,   // (pelaku, ilegal?) untuk tantangan Bebas +4
    peek: Option<(usize, u32, Vec<Card>)>, // penantang +4 boleh melihat kartu pelaku: (penantang, id pelaku, kartu)
    aside: Vec<Card>,             // kartu pemain gugur, dikembalikan saat dek dikocok ulang
    round_win: Option<Value>,
    after_deal: Ph,
    winner: Option<usize>,
    k: usize, // jumlah tim (0 = sendiri-sendiri): satu anggota habis kartu = timnya menang
    log: VecDeque<String>,
    seq: u64,
}

impl Habis {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let nm = s["mode"] == "nm";
        let mut g = Habis {
            nm,
            stacking: nm || s["stack"] == "1" || s["stack"] == 1,
            multi: s["multi"] == "1" || s["multi"] == 1,
            turn_ms: num(s, "turn", 20, 10, 60) * 1000,
            hands: vec![vec![]; n], deck: vec![], pile: vec![], color: 0, dir: 1, cur: 0, dealer: fastrand::usize(..n),
            out: vec![false; n], pts: vec![0; n], ph: Ph::Play, until: None, total: 0, stack: 0, stack_v: 0,
            drew: None, called: vec![false; n], open: None, wd4: None, peek: None, aside: vec![], round_win: None, after_deal: Ph::Play, winner: None,
            log: VecDeque::new(), seq: 0, k: teams(s, n), ps,
        };
        g.deal();
        g
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn name(&self, i: usize) -> String { self.ps[i].name.clone() }
    fn top(&self) -> Card { *self.pile.last().unwrap() }
    fn active(&self) -> usize { self.out.iter().filter(|o| !**o).count() }
    fn mate(&self, a: usize, b: usize) -> bool { team(a, self.k) == team(b, self.k) }
    /// tinggal satu tim (atau satu pemain) yang belum gugur
    fn last_side(&self) -> bool {
        let alive: Vec<usize> = (0..self.ps.len()).filter(|&j| !self.out[j]).collect();
        alive.iter().all(|&j| self.mate(j, alive[0]))
    }

    fn deal(&mut self) {
        let n = self.ps.len();
        self.deck = new_deck(self.nm);
        self.hands = (0..n).map(|_| self.deck.split_off(self.deck.len() - 7)).collect();
        self.aside.clear();
        self.out = vec![false; n];
        self.called = vec![false; n];
        self.dir = 1;
        self.stack = 0;
        self.stack_v = 0;
        self.drew = None;
        self.open = None;
        self.wd4 = None;
        self.peek = None;
        self.round_win = None;
        // kartu pembuka. Klasik: Bebas +4 dikembalikan ke dek; Tanpa Ampun: kartu aksi dilewati sampai dapat angka
        self.pile = vec![];
        let first = loop {
            let c = self.deck.pop().unwrap();
            if !self.nm && c.k == K::WD4 {
                let at = fastrand::usize(..=self.deck.len());
                self.deck.insert(at, c);
                continue;
            }
            self.pile.push(c);
            if self.nm && !matches!(c.k, K::N(_)) { continue; }
            break c;
        };
        self.color = first.c.unwrap_or(0);
        // bandar bergilir tiap ronde; pemain di sebelah bandar mulai duluan
        let d = self.dealer % n;
        self.dealer += 1;
        self.cur = d;
        self.say(format!("Game dimulai. Kartu pembuka: {}", first.name()));
        self.set(Ph::Play, self.turn_ms);
        // efek kartu pembuka (klasik)
        match first.k {
            K::Skip => {
                self.cur = self.next_of(d, 2);
                let s = self.name(self.next_of(d, 1));
                self.say(format!("Kartu pembuka Lewati: {s} dilewati"));
            }
            K::Rev => {
                self.dir = -1;
                self.say("Kartu pembuka Balik: bandar mulai duluan, arah berlawanan".into());
            }
            K::D2 => {
                let t = self.next_of(d, 1);
                self.take(t, 2);
                self.cur = self.next_of(d, 2);
                let s = self.name(t);
                self.say(format!("Kartu pembuka +2: {s} mengambil 2 kartu dan dilewati"));
            }
            K::W => {
                self.cur = self.next_of(d, 1);
                self.set(Ph::Pick, self.turn_ms);
            }
            _ => self.cur = self.next_of(d, 1),
        }
        // giliran pertama (dan bot) menunggu animasi pembagian kartu di klien selesai
        self.after_deal = self.ph;
        self.ph = Ph::Deal;
        self.until = after(1200 + 160 * n as u64);
        self.total = 0;
    }

    /// pemain ke-`steps` berikutnya searah giliran (melewati yang gugur)
    fn next_of(&self, mut i: usize, steps: usize) -> usize {
        let n = self.ps.len() as i32;
        for _ in 0..steps {
            loop {
                i = ((i as i32 + self.dir + n) % n) as usize;
                if !self.out[i] { break; }
            }
        }
        i
    }

    /// ambil k kartu; tumpukan buangan dikocok ulang kalau dek habis. Mengembalikan jumlah yang terambil.
    fn take(&mut self, i: usize, k: u32) -> usize {
        let mut got = 0;
        for _ in 0..k {
            if !self.pull(i) { break; }
            got += 1;
            if self.out[i] { break; }
        }
        got
    }

    fn pull(&mut self, i: usize) -> bool {
        if self.deck.is_empty() && (self.pile.len() > 1 || !self.aside.is_empty()) {
            let top = self.pile.pop().unwrap();
            self.deck = std::mem::replace(&mut self.pile, vec![top]);
            self.deck.append(&mut self.aside);
            fastrand::shuffle(&mut self.deck);
        }
        let Some(c) = self.deck.pop() else { return false };
        self.hands[i].push(c);
        if self.hands[i].len() > 2 { self.called[i] = false; }
        if self.open == Some(i) && self.hands[i].len() > 1 { self.open = None; }
        if self.nm && self.hands[i].len() >= MERCY {
            self.out[i] = true;
            let mut h = std::mem::take(&mut self.hands[i]);
            self.aside.append(&mut h);
            let nm = self.name(i);
            self.say(format!("{nm} memegang {MERCY} kartu dan gugur dari ronde ini!"));
        }
        true
    }

    fn can_play(&self, c: Card) -> bool {
        if self.stack > 0 { return c.draw() >= self.stack_v; }
        c.wild() || c.c == Some(self.color) || same_kind(c.k, self.top().k)
    }

    fn playable(&self, i: usize) -> Vec<usize> {
        if i != self.cur || self.ph != Ph::Play || self.out[i] { return vec![]; }
        match self.drew {
            Some(d) => if self.can_play(self.hands[i][d]) { vec![d] } else { vec![] },
            None => (0..self.hands[i].len()).filter(|&k| self.can_play(self.hands[i][k])).collect(),
        }
    }

    /// kartu angka kembar terbanyak di tangan (untuk boleh bilang "Tinggal satu!" sebelum membuang kembar)
    fn twins(&self, i: usize) -> usize {
        (0..=9).map(|n| self.hands[i].iter().filter(|c| c.k == K::N(n)).count()).max().unwrap_or(0)
    }

    fn end_turn(&mut self, steps: usize) {
        if self.last_side() {
            let w = self.out.iter().position(|o| !o).unwrap();
            return self.round_end(w);
        }
        self.drew = None;
        self.cur = self.next_of(self.cur, steps);
        self.set(Ph::Play, self.turn_ms);
    }

    /// warna terbanyak di tangan (untuk pilihan otomatis)
    fn best_color(&self, i: usize, skip: Option<usize>) -> u8 {
        let mut cnt = [0; 4];
        for (k, c) in self.hands[i].iter().enumerate() {
            if Some(k) != skip { if let Some(x) = c.c { cnt[x as usize] += 1; } }
        }
        (0..4).max_by_key(|&x| (cnt[x], fastrand::u8(..))).unwrap() as u8
    }

    fn round_end(&mut self, w: usize) {
        // poin dari kartu lawan (bukan kawan setim) + bonus tiap lawan yang gugur; seluruh tim mendapat poinnya
        let ko = (0..self.ps.len()).filter(|&j| self.out[j] && !self.mate(j, w)).count() as i64 * 250;
        let pts: i64 = (0..self.ps.len()).filter(|&j| !self.mate(j, w)).flat_map(|j| self.hands[j].iter().map(|c| c.pts())).sum::<i64>() + ko;
        for j in 0..self.ps.len() { if self.mate(j, w) { self.pts[j] += pts; } }
        self.drew = None;
        self.open = None;
        self.peek = None;
        let nm = self.name(w);
        let bonus = if ko > 0 { format!(" (termasuk bonus {ko} dari pemain yang gugur)") } else { String::new() };
        if self.k > 0 {
            let tim: Vec<String> = (0..self.ps.len()).filter(|&j| self.mate(j, w)).map(|j| self.name(j)).collect();
            self.say(format!("{nm} habis kartu! Tim {} menang dan tiap anggota mendapat {pts} poin{bonus}!", tim.join(" & ")));
        } else {
            self.say(format!("{nm} menang dan mendapat {pts} poin{bonus}!"));
        }
        self.round_win = Some(json!({
            "id": self.ps[w].id, "pts": pts,
            "hands": self.ps.iter().zip(&self.hands).map(|(p, h)| json!({"id": p.id, "cards": h.iter().map(|c| c.json()).collect::<Vec<_>>()})).collect::<Vec<_>>(),
        }));
        self.winner = Some(w);
        self.ph = Ph::Over;
        self.until = None;
    }

    fn close_window(&mut self, i: usize) {
        if self.open.is_some_and(|j| j != i) { self.open = None; }
    }

    fn play(&mut self, i: usize, idx: usize, color: Option<u8>) -> bool { self.play_many(i, idx, &[], color) }

    /// `more`: kartu angka yang sama dibuang sekaligus di atas kartu `idx` (opsi "multi"); kartu terakhir menentukan warna
    fn play_many(&mut self, i: usize, idx: usize, more: &[usize], color: Option<u8>) -> bool {
        if !self.playable(i).contains(&idx) { return false; }
        if !more.is_empty() {
            let h = &self.hands[i];
            let K::N(_) = h[idx].k else { return false };
            let mut all = more.to_vec();
            all.push(idx);
            all.sort();
            all.dedup();
            if !self.multi || all.len() != more.len() + 1 || all.iter().any(|&k| k >= h.len() || h[k].k != h[idx].k) { return false; }
        }
        self.close_window(i);
        self.peek = None;
        let had_match = self.hands[i].iter().enumerate().any(|(k, c)| k != idx && c.c == Some(self.color));
        let order: Vec<Card> = std::iter::once(idx).chain(more.iter().copied()).map(|k| self.hands[i][k]).collect();
        let mut drop: Vec<usize> = std::iter::once(idx).chain(more.iter().copied()).collect();
        drop.sort_unstable_by(|a, b| b.cmp(a));
        for k in drop { self.hands[i].remove(k); }
        let card = *order.last().unwrap();
        self.drew = None;
        self.pile.extend(&order);
        let nm = self.name(i);
        if order.len() > 1 {
            self.color = card.c.unwrap();
            let cols: Vec<&str> = order.iter().map(|c| COLORS[c.c.unwrap() as usize]).collect();
            self.say(format!("{nm} membuang {} kartu {} sekaligus ({}), warna sekarang {}", order.len(), card.key(), cols.join(", "), cols.last().unwrap()));
        } else if card.wild() {
            if card.k != K::Roul { self.color = color.filter(|&c| c < 4).unwrap_or_else(|| self.best_color(i, None)); }
            let col = if card.k == K::Roul { String::new() } else { format!(", pilih warna {}", COLORS[self.color as usize]) };
            self.say(format!("{nm} memainkan {}{col}", card.name()));
        } else {
            self.color = card.c.unwrap();
            self.say(format!("{nm} memainkan {}", card.name()));
        }
        if self.hands[i].len() == 1 && !self.called[i] { self.open = Some(i); }
        if self.hands[i].is_empty() {
            // klasik: kartu terakhir +2 / Bebas +4 tetap berlaku, dan kartunya ikut dihitung poin
            if !self.nm && card.draw() > 0 {
                let t = self.next_of(i, 1);
                let got = self.take(t, card.draw());
                let tn = self.name(t);
                self.say(format!("{tn} tetap mengambil {got} kartu dari kartu terakhir"));
            }
            self.round_end(i);
            return true;
        }
        let n_act = self.active();
        match card.k {
            K::N(0) if self.nm => {
                // semua tangan dioper ke pemain berikutnya searah giliran
                let old = self.hands.clone();
                for j in (0..self.ps.len()).filter(|&j| !self.out[j]) { let t = self.next_of(j, 1); self.hands[t] = old[j].clone(); }
                self.open = None;
                for j in 0..self.ps.len() { self.called[j] = self.hands[j].len() <= 1; }
                self.say("Semua tangan dioper ke pemain berikutnya!".into());
                self.end_turn(1);
            }
            K::N(7) if self.nm && n_act > 1 => self.set(Ph::Swap, self.turn_ms),
            K::Skip => self.end_turn(2),
            K::Rev => {
                self.dir = -self.dir;
                self.end_turn(if n_act == 2 { 2 } else { 1 });
            }
            K::SkipAll => self.end_turn(0),
            K::All => {
                let col = card.c;
                let (gone, keep): (Vec<Card>, Vec<Card>) = self.hands[i].iter().partition(|c| c.c == col);
                self.hands[i] = keep;
                let at = self.pile.len() - 1;
                let k = gone.len();
                self.pile.splice(at..at, gone);
                if k > 0 { self.say(format!("{nm} ikut membuang {k} kartu {} lainnya", COLORS[col.unwrap() as usize])); }
                if self.hands[i].len() == 1 && !self.called[i] { self.open = Some(i); }
                if self.hands[i].is_empty() { self.round_end(i); } else { self.end_turn(1); }
            }
            K::Roul => {
                self.drew = None;
                self.cur = self.next_of(i, 1);
                self.set(Ph::Roulette, self.turn_ms);
            }
            _ if card.draw() > 0 => {
                let v = card.draw();
                if card.k == K::WRD4 { self.dir = -self.dir; }
                if self.stacking {
                    self.stack += v;
                    self.stack_v = v;
                    if card.k == K::WRD4 && n_act == 2 {
                        // aturan resmi: berdua, kartu ini melewati lawan dan KAMU yang kena +4 (boleh ditumpuk balik)
                        self.say(format!("Berdua: {nm} sendiri yang kena +4, kecuali bisa menumpuk"));
                        self.end_turn(0);
                    } else {
                        self.end_turn(1);
                    }
                } else if card.k == K::WD4 {
                    self.wd4 = Some((i, had_match));
                    self.cur = self.next_of(i, 1);
                    self.set(Ph::Challenge, self.turn_ms);
                } else {
                    let t = self.next_of(i, 1);
                    self.take(t, v);
                    let tn = self.name(t);
                    self.say(format!("{tn} mengambil {v} kartu dan dilewati"));
                    self.end_turn(2);
                }
            }
            _ => self.end_turn(1),
        }
        true
    }

    fn draw_action(&mut self, i: usize) -> bool {
        if i != self.cur || self.ph != Ph::Play || self.drew.is_some() { return false; }
        self.close_window(i);
        self.peek = None;
        let nm = self.name(i);
        if self.stack > 0 {
            let k = self.stack;
            self.stack = 0;
            self.stack_v = 0;
            let got = self.take(i, k);
            self.say(format!("{nm} mengambil {got} kartu tumpukan dan dilewati"));
            self.end_turn(1);
        } else if self.nm {
            // ambil terus sampai dapat kartu yang bisa dimainkan
            let mut got = 0;
            while self.pull(i) {
                got += 1;
                if self.out[i] { break; }
                let last = self.hands[i].len() - 1;
                if self.can_play(self.hands[i][last]) { self.drew = Some(last); break; }
            }
            self.say(format!("{nm} mengambil {got} kartu"));
            if self.drew.is_some() { self.set(Ph::Play, self.turn_ms); } else { self.end_turn(1); }
        } else {
            let got = self.take(i, 1);
            self.say(format!("{nm} mengambil {got} kartu"));
            let last = self.hands[i].len().wrapping_sub(1);
            if got == 1 && self.can_play(self.hands[i][last]) { self.drew = Some(last); self.set(Ph::Play, self.turn_ms); } else { self.end_turn(1); }
        }
        true
    }

    fn challenge(&mut self, i: usize, yes: bool) -> bool {
        if self.ph != Ph::Challenge || i != self.cur { return false; }
        let Some((off, illegal)) = self.wd4.take() else { return false };
        if yes { self.peek = Some((i, self.ps[off].id, self.hands[off].clone())); }
        let (vn, on) = (self.name(i), self.name(off));
        if !yes {
            let got = self.take(i, 4);
            self.say(format!("{vn} menerima +4, mengambil {got} kartu dan dilewati"));
            self.end_turn(1);
        } else if illegal {
            self.take(off, 4);
            self.say(format!("{vn} menantang dan BENAR: {on} sebenarnya masih punya warna yang cocok! {on} mengambil 4 kartu."));
            self.set(Ph::Play, self.turn_ms);
        } else {
            let got = self.take(i, 6);
            self.say(format!("{vn} menantang tapi SALAH. {vn} mengambil {got} kartu dan dilewati."));
            self.end_turn(1);
        }
        true
    }

    fn swap(&mut self, i: usize, j: usize) -> bool {
        if self.ph != Ph::Swap || i != self.cur || j == i || j >= self.ps.len() || self.out[j] { return false; }
        self.hands.swap(i, j);
        self.open = None;
        for k in [i, j] { self.called[k] = self.hands[k].len() <= 1; }
        let (a, b) = (self.name(i), self.name(j));
        self.say(format!("{a} menukar kartu dengan {b}"));
        self.end_turn(1);
        true
    }

    fn roulette(&mut self, i: usize, col: u8) -> bool {
        if self.ph != Ph::Roulette || i != self.cur || col > 3 { return false; }
        let mut got = 0;
        while self.pull(i) {
            got += 1;
            if self.out[i] || self.hands[i].last().unwrap().c == Some(col) { break; }
        }
        self.color = col;
        let nm = self.name(i);
        self.say(format!("{nm} memilih {} dan membuka {got} kartu sampai warnanya keluar", COLORS[col as usize]));
        self.end_turn(1);
        true
    }

    /// nilai kartu untuk bot (makin besar makin ingin dimainkan)
    fn rate(&self, i: usize, k: usize, level: u8) -> i32 {
        let c = self.hands[i][k];
        let next = self.next_of(i, 1);
        let next_n = self.hands[next].len() as i32;
        let mine = self.hands[i].len() as i32;
        let same_col = |col: Option<u8>| self.hands[i].iter().filter(|x| x.c.is_some() && x.c == col).count() as i32;
        let mut s = c.pts() as i32 / 5;
        if c.wild() { s -= if mine <= 2 { 0 } else { 25 }; }
        if (c.draw() > 0 || matches!(c.k, K::Skip | K::SkipAll)) && !self.mate(i, next) { s += if next_n <= 3 { 20 } else { 4 }; }
        if level >= 3 {
            s += same_col(c.c) * 2;
            match c.k {
                K::All => s += same_col(c.c) * 4,
                K::N(7) if self.nm => {
                    let least = (0..self.ps.len()).filter(|&j| j != i && !self.out[j]).map(|j| self.hands[j].len() as i32).min().unwrap_or(mine);
                    s += (mine - 1 - least) * 4;
                }
                K::N(0) if self.nm => {
                    let prev = (0..self.ps.len()).find(|&j| !self.out[j] && j != i && self.next_of(j, 1) == i).unwrap_or(i);
                    s += (mine - 1 - self.hands[prev].len() as i32) * 3;
                }
                _ => {}
            }
        }
        s
    }
}

impl Game for Habis {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        if self.out[i] || matches!(self.ph, Ph::Over | Ph::Deal) { return false; }
        let col = a["color"].as_u64().map(|c| c as u8);
        let idx = |k: &str| a[k].as_u64().map(|x| x as usize);
        match a["a"].as_str() {
            Some("play") => {
                let more: Vec<usize> = a["more"].as_array().map_or(vec![], |v| v.iter().filter_map(|x| x.as_u64().map(|x| x as usize)).collect());
                idx("i").is_some_and(|k| self.play_many(i, k, &more, col))
            }
            Some("draw") => self.draw_action(i),
            Some("pass") if !self.nm && self.drew.is_some() && i == self.cur && self.ph == Ph::Play => {
                let nm = self.name(i);
                self.say(format!("{nm} menyimpan kartunya"));
                self.end_turn(1);
                true
            }
            Some("color") if self.ph == Ph::Pick && i == self.cur && col.is_some_and(|c| c < 4) => {
                self.color = col.unwrap();
                let nm = self.name(i);
                self.say(format!("{nm} memilih warna {} untuk kartu pembuka", COLORS[self.color as usize]));
                self.set(Ph::Play, self.turn_ms);
                true
            }
            Some("challenge") => self.challenge(i, a["yes"].as_bool().unwrap_or(false)),
            Some("swap") => {
                let Some(j) = a["id"].as_u64().and_then(|id| self.ps.iter().position(|p| p.id == id as u32)) else { return false };
                self.swap(i, j)
            }
            Some("roulette") => col.is_some_and(|c| self.roulette(i, c)),
            Some("uno") if (self.hands[i].len() <= 2 || (self.multi && self.twins(i) + 1 == self.hands[i].len())) && !self.called[i] => {
                self.called[i] = true;
                if self.open == Some(i) { self.open = None; }
                let nm = self.name(i);
                self.say(format!("{nm}: \"Tinggal satu!\""));
                true
            }
            Some("catch") => {
                let Some(j) = self.open.filter(|&j| j != i && a["id"].as_u64() == Some(self.ps[j].id as u64)) else { return false };
                self.open = None;
                self.take(j, 2);
                let (a, b) = (self.name(i), self.name(j));
                self.say(format!("{a} menangkap {b} lupa bilang \"Tinggal satu!\" {b} mengambil 2 kartu."));
                // bisa gugur (Tanpa Ampun) karena hukuman ini
                if self.out[j] && (j == self.cur || self.last_side()) {
                    if j == self.cur { self.ph = Ph::Play; }
                    self.end_turn(1);
                }
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        let i = self.cur;
        match self.ph {
            Ph::Deal => { let ph = self.after_deal; self.set(ph, self.turn_ms); }
            Ph::Play => {
                let nm = self.name(i);
                self.say(format!("Waktu {nm} habis"));
                if self.drew.is_none() { self.draw_action(i); }
                if self.ph == Ph::Play && self.cur == i {
                    if let Some(d) = self.drew {
                        if self.nm { self.play(i, d, None); } else { self.end_turn(1); }
                    }
                }
            }
            Ph::Pick => {
                self.color = self.best_color(i, None);
                self.set(Ph::Play, self.turn_ms);
            }
            Ph::Challenge => { self.challenge(i, false); }
            Ph::Swap => {
                // mode tim: tukar dengan lawan (kalau masih ada) supaya tidak merugikan kawan
                let j = (0..self.ps.len()).filter(|&j| j != i && !self.out[j]).min_by_key(|&j| (self.mate(i, j), self.hands[j].len())).unwrap();
                self.swap(i, j);
            }
            Ph::Roulette => { self.roulette(i, fastrand::u8(..4)); }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        json!({
            "phase": match self.ph { Ph::Deal => "deal", Ph::Play => "play", Ph::Pick => "pick", Ph::Challenge => "challenge", Ph::Swap => "swap", Ph::Roulette => "roulette", Ph::Over => "over" },
            "mode": if self.nm { "nm" } else { "classic" }, "stacking": self.stacking, "multi": self.multi,
            "cur": self.ps[self.cur].id, "dir": self.dir, "color": self.color, "top": self.top().json(),
            "stack": self.stack, "deck": self.deck.len(),
            "hand": mi.map(|i| self.hands[i].iter().map(|c| c.json()).collect::<Vec<_>>()),
            "playable": mi.map_or(vec![], |i| self.playable(i)),
            "drew": if mi == Some(self.cur) { json!(self.drew) } else { Value::Null },
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "count": self.hands[i].len(), "score": self.pts[i], "out": self.out[i], "called": self.called[i], "team": team(i, self.k),
            })).collect::<Vec<_>>(),
            "open": self.open.map(|j| self.ps[j].id),
            "challenger_of": self.wd4.map(|(o, _)| self.ps[o].id),
            "peek": match &self.peek { Some((v, id, cards)) if Some(*v) == mi => json!({"id": id, "cards": cards.iter().map(|c| c.json()).collect::<Vec<_>>()}), _ => Value::Null },
            "round_win": self.round_win,
            "winner": self.winner.map(|w| self.ps[w].id), "teams": self.k,
            "log": self.log, "seq": self.seq,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &self.pts)}))
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.ps.iter().position(|p| p.id == id)?;
        if self.out[i] || matches!(self.ph, Ph::Over | Ph::Deal) { return None; }
        let lv = level.clamp(1, 3) as usize - 1;
        // tangkap pemain yang lupa bilang
        if let Some(j) = self.open {
            if !self.mate(i, j) && fastrand::f64() < [0.25, 0.6, 0.9][lv] { return Some(json!({"a": "catch", "id": self.ps[j].id})); }
        }
        if i != self.cur { return None; }
        match self.ph {
            Ph::Play => {
                let pl = self.playable(i);
                if pl.is_empty() { return Some(json!({"a": "draw"})); }
                if (self.hands[i].len() == 2 || (self.multi && self.twins(i) + 1 == self.hands[i].len() && self.twins(i) > 1)) && !self.called[i] && fastrand::f64() < [0.5, 0.85, 1.0][lv] { return Some(json!({"a": "uno"})); }
                let k = if lv == 0 { pl[fastrand::usize(..pl.len())] } else { *pl.iter().max_by_key(|&&k| (self.rate(i, k, level), fastrand::u8(..)))? };
                let color = if lv == 0 { fastrand::u8(..4) } else { self.best_color(i, Some(k)) };
                let h = &self.hands[i];
                if self.multi && matches!(h[k].k, K::N(_)) && self.drew.is_none() {
                    // buang semua kembarannya; yang warnanya paling banyak tersisa di tangan ditaruh paling atas
                    let mut more: Vec<usize> = (0..h.len()).filter(|&x| x != k && h[x].k == h[k].k).collect();
                    let left = |c: Option<u8>| h.iter().filter(|x| x.k != h[k].k && x.c == c).count();
                    more.sort_by_key(|&x| left(h[x].c));
                    if !more.is_empty() && (lv > 0 || fastrand::bool()) { return Some(json!({"a": "play", "i": k, "more": more})); }
                }
                Some(json!({"a": "play", "i": k, "color": color}))
            }
            Ph::Pick => Some(json!({"a": "color", "color": if lv == 0 { fastrand::u8(..4) } else { self.best_color(i, None) }})),
            Ph::Challenge => {
                let off = self.wd4?.0;
                let yes = lv == 2 && self.hands[off].len() >= 5 && fastrand::bool();
                Some(json!({"a": "challenge", "yes": yes}))
            }
            Ph::Swap => {
                let others: Vec<usize> = (0..self.ps.len()).filter(|&j| j != i && !self.out[j]).collect();
                let j = if lv == 0 { others[fastrand::usize(..others.len())] } else { *others.iter().min_by_key(|&&j| (self.mate(i, j), self.hands[j].len()))? };
                Some(json!({"a": "swap", "id": self.ps[j].id}))
            }
            Ph::Roulette => Some(json!({"a": "roulette", "color": fastrand::u8(..4)})),
            _ => None,
        }
    }
}

#[cfg(test)]
mod t {
    use super::*;
    /// game dengan kartu pembuka acak sungguhan
    fn raw(n: u32, s: Value) -> Habis {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Habis::new(ps, &s);
        // game baru menunggu animasi pembagian kartu: semua aksi & bot ditahan sampai tick
        assert!(g.ph == Ph::Deal && g.deadline().is_some());
        assert!(!g.action(g.ps[g.cur].id, false, &json!({"a": "draw"}), &mut vec![]) && g.bot(g.ps[g.cur].id, 3).is_none());
        g.tick(&mut vec![]);
        assert!(g.ph != Ph::Deal);
        g
    }
    /// untuk skenario: efek kartu pembuka dinetralkan (arah normal, fase main)
    fn game(n: u32, s: Value) -> Habis {
        let mut g = raw(n, s);
        g.dir = 1;
        g.ph = Ph::Play;
        g
    }
    fn c(col: u8, k: K) -> Card { Card { c: Some(col), k } }
    fn w(k: K) -> Card { Card { c: None, k } }

    #[test]
    fn buang_angka_kembar() {
        let mut g = game(3, json!({"multi": "1"}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(1, K::N(7)), c(0, K::N(7)), c(2, K::Skip), c(3, K::N(7)), c(1, K::N(2))];
        // kartu pertama harus cocok (7 Biru tidak cocok dengan 5 Merah), kartu lain harus angka yang sama
        assert!(!g.play_many(0, 0, &[1], None));
        assert!(!g.play_many(0, 1, &[2], None));
        assert!(!g.play_many(0, 1, &[1], None), "kartu dobel");
        // boleh bilang "Tinggal satu!" sebelum membuang 3 kembar dari 5 kartu? tidak (sisa 2)
        assert!(!g.action(1, false, &json!({"a": "uno"}), &mut vec![]));
        assert!(g.action(1, false, &json!({"a": "play", "i": 1, "more": [3, 0]}), &mut vec![]));
        assert_eq!(g.hands[0], vec![c(2, K::Skip), c(1, K::N(2))]);
        assert_eq!((g.color, g.pile.len(), g.cur), (1, 4, 1), "warna dari kartu terakhir, giliran lanjut");
        // tanpa opsi: ditolak
        let mut g = game(3, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(0, K::N(7)), c(3, K::N(7)), c(1, K::N(1))];
        assert!(!g.play_many(0, 0, &[1], None));
        // dengan opsi: 3 kartu (dua kembar + satu) boleh bilang dulu, lalu habis tanpa kena tangkap
        g.multi = true;
        assert!(g.action(1, false, &json!({"a": "uno"}), &mut vec![]));
        assert!(g.play_many(0, 0, &[1], None));
        assert_eq!(g.open, None);
        // langsung habis dengan kembar = menang
        g.cur = 1;
        g.ph = Ph::Play;
        g.color = 2;
        g.hands[1] = vec![c(2, K::N(4)), c(0, K::N(4))];
        assert!(g.play_many(1, 0, &[1], None));
        assert_eq!(g.winner, Some(1));
    }

    #[test]
    fn dek() {
        assert_eq!(new_deck(false).len(), 108);
        assert_eq!(new_deck(true).len(), 168);
        let g = raw(4, json!({}));
        // kartu pembuka +2 membuat pemain pertama memegang 9 kartu
        let extra = if g.top().k == K::D2 { 2 } else { 0 };
        assert_eq!(g.hands.iter().map(Vec::len).sum::<usize>(), 28 + extra);
        assert!(g.top().k != K::WD4);
        assert_eq!(g.deck.len() + g.pile.len() + g.hands.iter().map(Vec::len).sum::<usize>(), 108);
    }

    #[test]
    fn aturan_klasik() {
        let mut g = game(3, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(1, K::N(5)), c(2, K::N(3)), c(0, K::Skip), w(K::WD4)];
        // cocok angka, cocok warna, kartu bebas; warna lain angka lain tidak boleh
        assert_eq!(g.playable(0), vec![0, 2, 3]);
        assert!(!g.play(0, 1, None));
        // Lewati: pemain 1 dilewati
        assert!(g.play(0, 2, None));
        assert_eq!(g.cur, 2);
        // Balik dengan 3 pemain: arah berubah
        g.hands[2] = vec![c(0, K::Rev), c(3, K::N(1)), c(3, K::N(2))];
        g.play(2, 0, None);
        assert_eq!((g.dir, g.cur), (-1, 1));
        // +2 klasik: pemain berikutnya ambil 2 dan dilewati
        g.hands[1] = vec![c(0, K::D2), c(3, K::N(4)), c(3, K::N(4))];
        let before = g.hands[0].len();
        g.play(1, 0, None);
        assert_eq!(g.hands[0].len(), before + 2);
        assert_eq!(g.cur, 2);
    }

    #[test]
    fn tantang_plus4() {
        // pelaku masih punya warna yang cocok -> tantangan benar, pelaku ambil 4, korban tetap main
        let mut g = game(2, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![w(K::WD4), c(0, K::N(1)), c(1, K::N(1))];
        g.hands[1] = vec![c(2, K::N(2)), c(2, K::N(3))];
        g.play(0, 0, Some(3));
        assert!(g.ph == Ph::Challenge && g.cur == 1 && g.color == 3);
        g.challenge(1, true);
        assert_eq!((g.hands[0].len(), g.hands[1].len(), g.cur), (6, 2, 1));
        // tidak punya warna cocok -> penantang ambil 6
        let mut g = game(2, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![w(K::WD4), c(1, K::N(1)), c(1, K::N(2))];
        g.hands[1] = vec![c(2, K::N(2))];
        g.play(0, 0, Some(1));
        g.challenge(1, true);
        assert_eq!((g.hands[1].len(), g.cur), (7, 0));
    }

    #[test]
    fn lupa_bilang_dan_tangkap() {
        let mut g = game(3, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(0, K::N(1)), c(1, K::N(1))];
        g.play(0, 0, None);
        assert_eq!(g.open, Some(0));
        assert!(g.action(2, false, &json!({"a": "catch", "id": 1}), &mut vec![]));
        assert_eq!(g.hands[0].len(), 3);
        // sudah bilang -> aman
        let mut g = game(3, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(0, K::N(1)), c(1, K::N(1))];
        assert!(g.action(1, false, &json!({"a": "uno"}), &mut vec![]));
        g.play(0, 0, None);
        assert_eq!(g.open, None);
    }

    #[test]
    fn tanpa_ampun() {
        let mut g = game(3, json!({"mode": "nm"}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        // tumpuk: +2 -> +4 berwarna (lebih besar) -> +2 tidak boleh di atas +4
        g.hands[0] = vec![c(0, K::D2), c(1, K::N(1)), c(1, K::N(2))];
        g.hands[1] = vec![c(2, K::D4), c(2, K::D2), c(3, K::N(9))];
        g.hands[2] = vec![c(3, K::D2), c(3, K::N(8)), c(3, K::N(7))];
        g.play(0, 0, None);
        assert_eq!((g.stack, g.cur), (2, 1));
        assert_eq!(g.playable(1), vec![0, 1]);
        g.play(1, 0, None);
        assert_eq!((g.stack, g.cur), (6, 2));
        assert!(g.playable(2).is_empty(), "+2 tidak bisa ditumpuk di atas +4");
        g.draw_action(2);
        assert_eq!((g.hands[2].len(), g.cur, g.stack), (9, 0, 0));
        // Buang Semua: semua kartu warna itu ikut terbuang
        g.color = 1;
        g.hands[0] = vec![c(1, K::All), c(1, K::N(3)), c(1, K::N(4)), c(2, K::N(4))];
        g.play(0, 0, None);
        assert_eq!(g.hands[0], vec![c(2, K::N(4))]);
        // gugur di 25 kartu
        g.cur = 1;
        g.hands[1] = vec![c(3, K::N(1)); 20];
        g.stack = 10;
        g.stack_v = 10;
        g.draw_action(1);
        assert!(g.out[1] && g.hands[1].is_empty());
        assert_eq!(g.active(), 2);
        // 7: tukar tangan
        let mut g = game(3, json!({"mode": "nm"}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(0, K::N(7)), c(1, K::N(1)), c(1, K::N(2)), c(1, K::N(3))];
        g.hands[2] = vec![c(2, K::N(9))];
        g.play(0, 0, None);
        assert!(g.ph == Ph::Swap);
        g.swap(0, 2);
        assert_eq!(g.hands[0], vec![c(2, K::N(9))]);
        assert_eq!(g.hands[2].len(), 3);
        // ambil terus sampai bisa main
        let mut g = game(2, json!({"mode": "nm"}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(3, K::N(1))];
        g.deck = vec![c(0, K::N(2)), c(3, K::N(6)), c(2, K::N(8))]; // diambil dari belakang
        g.draw_action(0);
        assert_eq!(g.hands[0].len(), 4);
        assert_eq!(g.drew, Some(3));
        assert_eq!(g.playable(0), vec![3]);
    }

    #[test]
    fn aturan_resmi() {
        // klasik: kartu terakhir +2 tetap membuat pemain berikutnya ambil 2, dan dihitung poin (2 x 20 + sisa)
        let mut g = game(2, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![c(0, K::D2)];
        g.hands[1] = vec![c(1, K::N(3))];
        g.deck = vec![c(2, K::Skip), c(3, K::N(9))];
        g.play(0, 0, None);
        assert_eq!(g.hands[1].len(), 3);
        assert_eq!(g.pts[0], 3 + 9 + 20);
        // Tanpa Ampun berdua: Bebas Balik +4 membuat pemainnya sendiri kena +4
        let mut g = game(2, json!({"mode": "nm"}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![w(K::WRD4), c(1, K::N(1)), c(1, K::N(2))];
        g.play(0, 0, Some(1));
        assert_eq!((g.cur, g.stack), (0, 4));
        // bonus 250 per pemain yang gugur, kartu gugur disisihkan sampai dek dikocok ulang
        let mut g = game(3, json!({"mode": "nm"}));
        g.cur = 1;
        g.hands[1] = vec![c(3, K::N(1)); 24];
        g.stack = 2;
        g.stack_v = 2;
        g.draw_action(1);
        assert!(g.out[1] && g.aside.len() == 25);
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 2;
        g.hands[2] = vec![c(0, K::N(4))];
        g.hands[0] = vec![c(1, K::N(6))];
        g.play(2, 0, None);
        assert_eq!(g.pts[2], 6 + 250);
        // tantangan: penantang melihat kartu pelaku
        let mut g = game(2, json!({}));
        g.pile = vec![c(0, K::N(5))];
        g.color = 0;
        g.cur = 0;
        g.hands[0] = vec![w(K::WD4), c(0, K::N(1)), c(1, K::N(1))];
        g.play(0, 0, Some(3));
        g.challenge(1, true);
        assert_eq!(g.view(2)["peek"]["cards"].as_array().unwrap().len(), 2);
        assert!(g.view(1)["peek"].is_null());
        // kartu pembuka Bebas: pemain pertama memilih warna
        for _ in 0..200 {
            let g = raw(3, json!({}));
            assert!(g.top().k != K::WD4);
            if g.top().k == K::W { assert!(g.ph == Ph::Pick); }
            let g = raw(3, json!({"mode": "nm"}));
            assert!(matches!(g.top().k, K::N(_)));
        }
    }

    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, s) in [(2, 1, json!({})), (3, 1, json!({"multi": "1"})), (4, 2, json!({"stack": "1", "multi": "1"})), (6, 3, json!({"mode": "nm", "multi": "1"})), (5, 3, json!({"mode": "nm"})), (10, 3, json!({"mode": "nm"}))] {
            let mut g = raw(n, s);
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 200_000, "game bot harus selesai");
                let mut acted = false;
                for p in 0..g.ps.len() {
                    let id = g.ps[p].id;
                    if let Some(a) = g.bot(id, level) {
                        let ok = g.action(id, false, &a, &mut vec![]);
                        assert!(ok || a["a"] == "catch", "aksi bot harus sah: {a}");
                        if ok { acted = true; break; }
                    }
                }
                assert!(acted, "selalu ada bot yang bisa bergerak");
                let total: usize = g.hands.iter().map(Vec::len).sum::<usize>() + g.deck.len() + g.pile.len() + g.aside.len();
                assert_eq!(total, if g.nm { 168 } else { 108 }, "jumlah kartu tetap");
            }
        }
    }

    #[test]
    fn mode_tim() {
        for (n, s) in [(4, json!({"teams": "2"})), (6, json!({"teams": "3", "mode": "nm"})), (6, json!({"teams": "2", "mode": "nm", "multi": "1"})), (10, json!({"teams": 5, "stack": "1"}))] {
            for _ in 0..10 {
                let mut g = raw(n, s.clone());
                assert!(g.k > 0);
                let mut steps = 0;
                while g.result().is_none() {
                    steps += 1;
                    assert!(steps < 200_000);
                    let acted = (0..g.ps.len()).any(|p| { let id = g.ps[p].id; g.bot(id, 3).is_some_and(|a| g.action(id, false, &a, &mut vec![])) });
                    assert!(acted);
                }
                let w = g.winner.unwrap();
                for i in 0..n as usize {
                    for j in 0..n as usize {
                        if g.mate(i, j) { assert_eq!(g.pts[i], g.pts[j], "kawan setim poinnya sama"); }
                        else if g.mate(i, w) { assert!(g.pts[i] >= g.pts[j]); }
                    }
                }
                assert!(g.pts[w] > 0 || g.hands.iter().enumerate().all(|(j, h)| g.mate(j, w) || h.iter().all(|c| c.pts() == 0)));
            }
        }
        // satu anggota habis kartu: poin dari kartu lawan saja, kawan ikut dapat
        let mut g = game(4, json!({"teams": "2"}));
        g.hands = vec![vec![c(0, K::N(5))], vec![c(1, K::N(9))], vec![c(2, K::N(7))], vec![c(3, K::N(3))]];
        g.round_end(0);
        assert_eq!(g.pts, vec![12, 0, 12, 0]);
    }
}
