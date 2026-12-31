//! Ludo 2-10 pemain. Papan segi-S: S = 4 untuk 2-4 pemain, selain itu S = jumlah pemain.
//! Tiap sisi punya 13 petak lintasan, jadi lintasan L = 13*S petak; start warna ke-k ada di petak 13*k.
//! Progres bidak: -1 = kandang, 0..=L-2 = lintasan (relatif dari start sendiri), L-1..=L+3 = jalur pulang, L+4 = finis.
//! Mode 2 dadu: keluar kandang dengan jumlah >= 10, maju sebanyak jumlah kedua dadu, giliran lagi kalau kembar.
//! Masuk finis tidak harus pas di mode 2 dadu (jumlah minimal 2, jadi bidak 1 langkah dari finis bisa macet).
//! Mode tim: bidak kawan tidak bisa dimakan; yang bidaknya sudah finis semua menjalankan bidak kawan.
//! Tim menang kalau semua bidak anggotanya finis.
use super::*;
use std::collections::VecDeque;

/// petak start (13k) dan bintang (13k+8) aman
fn safe(abs: i32) -> bool { abs % 13 == 0 || abs % 13 == 8 }

/// petak lintasan absolut (0..L) untuk progres p milik warna c; None kalau di kandang/jalur pulang
pub fn cell(sides: usize, color: usize, p: i32) -> Option<i32> {
    let l = 13 * sides as i32;
    (0..=l - 2).contains(&p).then(|| (color as i32 * 13 + p) % l)
}

#[derive(PartialEq)]
enum Ph { Roll, Show, Move, Over }

pub struct Ludo {
    ps: Vec<P>,
    color: Vec<usize>,
    tok: Vec<Vec<i32>>,
    cur: usize,
    sides: usize,
    fin: i32,
    two: bool,        // mode 2 dadu
    dice: Vec<i32>,   // hasil tiap dadu
    die: Option<i32>, // jumlahnya
    sixes: u32,       // berapa kali berturut-turut dapat bonus (6 / kembar)
    show_ms: u64,     // jeda setelah melempar supaya semua orang sempat melihat hasil dadu
    roller: Option<usize>, // yang terakhir melempar (dadu tetap terlihat sampai lemparan berikutnya)
    ph: Ph,
    until: Option<Instant>,
    turn_ms: u64,
    log: VecDeque<String>,
    seq: u64,
    winner: Option<usize>,
    captures: Vec<i64>,
    k: usize, // jumlah tim (0 = sendiri-sendiri)
    rig: VecDeque<i32>, // khusus test: urutan dadu yang sudah ditentukan
}

impl Ludo {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        // 2 pemain duduk berseberangan (merah vs kuning); 5+ pemain: papan segi-n
        let sides = n.max(4);
        let color = match n { 2 => vec![0, 2], 3 => vec![0, 1, 2], _ => (0..n).collect() };
        // dropdown lobby mengirim string
        let two = s["dice"] == 2 || s["dice"] == "2";
        let k = num(s, "tokens", 4, 1, 4) as usize;
        let turn_ms = num(s, "turn", 15, 5, 60) * 1000;
        // dadu yang diatur hanya bisa dipakai di unit test, bukan lewat pengaturan host
        #[cfg(test)]
        let rig = s["rig"].as_array().map(|a| a.iter().filter_map(|x| x.as_i64()).map(|x| x.clamp(1, 6) as i32).collect()).unwrap_or_default();
        #[cfg(not(test))]
        let rig = VecDeque::new();
        Ludo {
            color, tok: vec![vec![-1; k]; n], cur: 0, sides, fin: 13 * sides as i32 + 4, two, dice: vec![], die: None,
            sixes: 0, show_ms: num(s, "show", 2200, 0, 3000), roller: None, ph: Ph::Roll, until: after(turn_ms), turn_ms,
            log: VecDeque::new(), seq: 0, winner: None, captures: vec![0; n], k: teams(s, n), rig, ps,
        }
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.seq += 1;
    }

    fn mate(&self, a: usize, b: usize) -> bool { team(a, self.k) == team(b, self.k) }
    fn done(&self, i: usize) -> bool { self.tok[i].iter().all(|&q| q == self.fin) }

    /// pemilik bidak yang dijalankan giliran ini: sendiri, atau kawan pertama yang belum finis kalau bidak sendiri sudah finis semua
    fn side(&self) -> usize {
        let (c, n) = (self.cur, self.ps.len());
        if !self.done(c) { return c; }
        (1..n).map(|d| (c + d) % n).find(|&j| self.mate(j, c) && !self.done(j)).unwrap_or(c)
    }

    fn movable(&self) -> Vec<usize> {
        let Some(d) = self.die else { return vec![] };
        let out = if self.two { d >= 10 } else { d == 6 };
        self.tok[self.side()].iter().enumerate()
            .filter(|(_, &p)| if p < 0 { out } else { p < self.fin && (self.two || p + d <= self.fin) })
            .map(|(i, _)| i).collect()
    }

    /// dapat giliran lagi: 6 (1 dadu) atau kembar (2 dadu)
    fn bonus(&self) -> bool {
        if self.two { self.dice.len() == 2 && self.dice[0] == self.dice[1] } else { self.die == Some(6) }
    }

    /// nilai langkah bidak t untuk bot. Sedang: makan > finis > keluar kandang > masuk jalur pulang > paling jauh.
    /// Sulit: juga menghindari petak yang bisa dijangkau lawan dan kabur dari ancaman.
    fn rate(&self, t: usize, level: u8) -> i32 {
        let (c, s0, d, sides) = (self.cur, self.side(), self.die.unwrap_or(0), self.sides);
        let l = 13 * sides as i32;
        let p = self.tok[s0][t];
        let np = if p < 0 { 0 } else { (p + d).min(self.fin) };
        let me = self.color[s0];
        let reach = if self.two { 12 } else { 6 };
        let foes = || (0..self.ps.len()).filter(move |&o| !self.mate(o, c)).flat_map(move |o| self.tok[o].iter().filter_map(move |&q| cell(sides, self.color[o], q)));
        let threat = |a: i32| foes().any(|q| (1..=reach).contains(&((a - q + l) % l)));
        let mut s = np;
        let to = cell(sides, me, np);
        if let Some(a) = to.filter(|&a| !safe(a)) { if foes().any(|q| q == a) { s += 200; } }
        if np == self.fin { s += 150; }
        if p < 0 { s += 120; }
        if np > l - 2 && p <= l - 2 { s += 60; }
        if level >= 3 {
            match to {
                Some(a) if safe(a) => s += 40,
                Some(a) if threat(a) => s -= 90,
                _ => {}
            }
            if cell(sides, me, p).is_some_and(|a| !safe(a) && threat(a)) { s += 70; }
        }
        s
    }

    fn next_turn(&mut self, again: bool) {
        self.die = None;
        if !again {
            self.sixes = 0;
            self.cur = (self.cur + 1) % self.ps.len();
        }
        self.ph = Ph::Roll;
        self.until = after(self.turn_ms);
    }

    fn roll(&mut self) {
        let k = if self.two { 2 } else { 1 };
        self.dice = (0..k).map(|_| self.rig.pop_front().unwrap_or_else(|| fastrand::i32(1..=6))).collect();
        let d: i32 = self.dice.iter().sum();
        self.die = Some(d);
        let name = self.ps[self.cur].name.clone();
        self.roller = Some(self.cur);
        if self.bonus() { self.sixes += 1; }
        if self.two {
            self.say(format!("🎲 {name} melempar {} + {} = {d}", self.dice[0], self.dice[1]));
        } else {
            self.say(format!("🎲 {name} melempar {d}"));
        }
        if self.show_ms > 0 {
            self.ph = Ph::Show;
            self.until = after(self.show_ms);
        } else {
            self.resolve();
        }
    }

    /// setelah hasil dadu terlihat: hangus / tidak bisa jalan / jalan otomatis / pilih bidak
    fn resolve(&mut self) {
        let name = self.ps[self.cur].name.clone();
        if self.sixes >= 3 {
            let what = if self.two { "kembar" } else { "6" };
            self.say(format!("🎲 {name} dapat {what} tiga kali berturut-turut, giliran hangus!"));
            return self.next_turn(false);
        }
        let m = self.movable();
        match m.len() {
            0 => {
                self.say(format!("😶 {name} tidak bisa bergerak"));
                self.next_turn(false);
            }
            1 => self.move_token(m[0]), // cuma satu pilihan: langsung jalan
            _ => {
                self.ph = Ph::Move;
                self.until = after(self.turn_ms);
            }
        }
    }

    fn move_token(&mut self, t: usize) {
        let (c, s0, d, fin, sides) = (self.cur, self.side(), self.die.unwrap_or(0), self.fin, self.sides);
        let me = self.color[s0];
        let name = self.ps[c].name.clone();
        let mut again = self.bonus();
        let p = &mut self.tok[s0][t];
        *p = if *p < 0 { 0 } else { (*p + d).min(fin) };
        let np = *p;
        if s0 != c {
            let mate = self.ps[s0].name.clone();
            self.say(format!("🤝 {name} menjalankan bidak {mate}"));
        }
        if np == 0 {
            self.say(format!("🚀 {name} mengeluarkan bidak dari kandang"));
        } else if np == fin {
            again = true;
            self.say(format!("🏁 Bidak {name} sampai di finis!"));
        } else {
            self.say(format!("🚶 {name} maju {d} langkah"));
        }
        // makan bidak lawan di petak yang sama (kecuali petak aman)
        if let Some(abs) = cell(sides, me, np).filter(|&a| !safe(a)) {
            let mut eaten = vec![];
            for o in 0..self.ps.len() {
                if self.mate(o, c) { continue; }
                for q in self.tok[o].iter_mut() {
                    if cell(sides, self.color[o], *q) == Some(abs) { *q = -1; eaten.push(o); }
                }
            }
            if !eaten.is_empty() {
                again = true;
                self.captures[c] += eaten.len() as i64;
                let who: Vec<String> = eaten.iter().map(|&o| self.ps[o].name.clone()).collect();
                self.say(format!("💥 {name} memakan bidak {}! Kembali ke kandang.", who.join(", ")));
            }
        }
        if (0..self.ps.len()).all(|j| !self.mate(j, c) || self.done(j)) {
            self.winner = Some(c);
            self.ph = Ph::Over;
            self.until = None;
            let tim: Vec<String> = (0..self.ps.len()).filter(|&j| self.mate(j, c)).map(|j| self.ps[j].name.clone()).collect();
            self.say(if self.k > 0 { format!("🏆 Tim {} menang!", tim.join(" & ")) } else { format!("🏆 {name} menang!") });
            return;
        }
        self.next_turn(again);
    }
}

impl Game for Ludo {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        if self.ps[self.cur].id != from { return false; }
        match (a["a"].as_str(), &self.ph) {
            (Some("roll"), Ph::Roll) => { self.roll(); true }
            (Some("move"), Ph::Move) => {
                let Some(t) = a["tok"].as_u64().map(|x| x as usize).filter(|t| self.movable().contains(t)) else { return false };
                self.move_token(t);
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        // pemain diam: dadu dilempar / bidak pertama yang bisa jalan digerakkan otomatis
        match self.ph {
            Ph::Roll => self.roll(),
            Ph::Show => self.resolve(),
            Ph::Move => { let m = self.movable(); self.move_token(m[0]); }
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, _me: u32) -> Value {
        json!({
            "phase": match self.ph { Ph::Roll => "roll", Ph::Show => "show", Ph::Move => "move", Ph::Over => "over" },
            "roller": self.roller.map(|r| self.ps[r].id),
            "cur": self.ps[self.cur].id, "die": self.die, "dice": self.dice, "two": self.two, "seq": self.seq,
            "sides": self.sides, "finish": self.fin, "teams": self.k, "side": self.ps[self.side()].id,
            "movable": if self.ph == Ph::Move { json!(self.movable()) } else { json!([]) },
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "color": self.color[i], "tokens": self.tok[i], "team": team(i, self.k),
                "home": self.tok[i].iter().filter(|&&q| q == self.fin).count(),
            })).collect::<Vec<_>>(),
            "log": self.log,
            "winner": self.winner.map(|w| self.ps[w].id),
            "left_ms": left(self.until), "total_ms": self.turn_ms,
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        if self.ps[self.cur].id != id { return None; }
        match self.ph {
            Ph::Roll => Some(json!({"a": "roll"})),
            Ph::Move => {
                let m = self.movable();
                let t = if level <= 1 { m[fastrand::usize(..m.len())] } else { *m.iter().max_by_key(|&&t| self.rate(t, level))? };
                Some(json!({"a": "move", "tok": t}))
            }
            Ph::Show | Ph::Over => None,
        }
    }

    fn result(&self) -> Option<Value> {
        let w = self.winner?;
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| {
            let home = self.tok[i].iter().filter(|&&q| q == self.fin).count() as i64;
            (if i == w { 5 } else { 0 }) + home + self.captures[i]
        }).collect();
        // tim pemenang selalu di atas: bonusnya lebih besar dari total skor tim mana pun
        let mut pts = team_sum(&pts, self.k);
        if self.k > 0 { for (i, x) in pts.iter_mut().enumerate() { if self.mate(i, w) { *x += 1000; } } }
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32, rig: &[i32], tokens: u64) -> Ludo { game2(n, rig, tokens, 1) }
    fn game2(n: u32, rig: &[i32], tokens: u64, dice: u64) -> Ludo {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Ludo::new(ps, &json!({"rig": rig, "tokens": tokens, "dice": dice, "show": 0}))
    }
    #[test]
    fn aturan() {
        assert_eq!(cell(4, 0, 0), Some(0));
        assert_eq!(cell(4, 1, 0), Some(13));
        assert_eq!(cell(4, 3, 50), Some(37));
        assert_eq!(cell(4, 0, 51), None);
        // butuh 6 untuk keluar kandang; selain itu giliran pindah
        let mut g = game(2, &[3], 4);
        g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, -1));
        // 6 -> satu-satunya pilihan (semua di kandang tapi 4 bidak = 4 pilihan) -> fase Move, lalu dapat giliran lagi
        let mut g = game(2, &[6, 4], 4);
        g.roll();
        assert!(g.ph == Ph::Move && g.movable().len() == 4);
        g.move_token(0);
        assert_eq!((g.cur, g.tok[0][0]), (0, 0));
        g.roll(); // 4: satu-satunya bidak di lintasan langsung jalan
        assert_eq!((g.cur, g.tok[0][0]), (1, 4));
        // tiga kali 6 berturut-turut: hangus
        let mut g = game(2, &[6, 6, 6], 1);
        g.roll(); g.roll(); g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, 6), "6 ketiga hangus sebelum bergerak");
        // finis harus pas
        let mut g = game(2, &[5, 2], 1);
        g.tok[0][0] = 53;
        g.roll(); // 53+5 = 58 > 56: tidak bisa
        assert_eq!((g.cur, g.tok[0][0]), (1, 53));
        g.cur = 0;
        g.roll(); // 53+2 = 55
        assert_eq!(g.tok[0][0], 55);
    }
    #[test]
    fn makan_dan_aman() {
        // merah (warna 0) di progres 10 = petak 10; kuning (warna 2) progres 36 = petak (26+36)%52 = 10
        let mut g = game(2, &[2], 1);
        g.tok[0][0] = 8;
        g.tok[1][0] = 36;
        g.roll();
        assert_eq!(g.tok[1][0], -1, "bidak kuning dimakan");
        assert_eq!(g.cur, 0, "makan = giliran lagi");
        // petak bintang (8) aman
        let mut g = game(2, &[2], 1);
        g.tok[0][0] = 6;
        g.tok[1][0] = 34; // (26+34)%52 = 8
        g.roll();
        assert_eq!(g.tok[1][0], 34, "petak aman tidak bisa dimakan");
        // menang
        let mut g = game(2, &[1], 1);
        g.tok[0][0] = 55;
        g.roll();
        assert!(g.ph == Ph::Over && g.winner == Some(0));
    }
    #[test]
    fn papan_segi_n() {
        for n in 2..=10u32 {
            let g = game(n, &[], 1);
            let s = (n as usize).max(4);
            assert_eq!((g.sides, g.fin), (s, 13 * s as i32 + 4));
            let mut cs = g.color.clone();
            cs.sort();
            cs.dedup();
            assert_eq!(cs.len(), n as usize, "warna unik");
            assert!(g.color.iter().all(|&c| c < s));
        }
        // 10 pemain: lintasan 130 petak, warna 9 start di 117, progres 128 = petak terakhir sebelum jalur pulang
        assert_eq!(cell(10, 9, 0), Some(117));
        assert_eq!(cell(10, 9, 128), Some(115));
        assert_eq!(cell(10, 9, 129), None);
        // makan lintas warna di papan segi-6 (L = 78): warna 0 progres 20 = warna 5 progres 33
        let mut g = game(6, &[2], 1);
        g.tok[0][0] = 18;
        g.tok[5][0] = 33;
        g.roll();
        assert_eq!(g.tok[5][0], -1);
        // finis harus pas di papan segi-7 (finis = 95)
        let mut g = game(7, &[3], 1);
        g.tok[0][0] = 94;
        g.roll();
        assert_eq!(g.tok[0][0], 94);
    }
    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, dice) in [(4, 1, 1), (6, 2, 2), (10, 3, 1), (2, 3, 2)] {
            let mut g = game2(n, &[], 2, dice);
            let mut steps = 0;
            while g.result().is_none() {
                let id = g.ps[g.cur].id;
                let a = g.bot(id, level).expect("giliran bot selalu punya aksi");
                assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
                steps += 1;
                assert!(steps < 50_000, "game bot harus selesai");
            }
        }
        // bot sulit memilih makan bidak lawan
        let mut g = game(2, &[], 2);
        g.tok[0] = vec![8, 30];
        g.tok[1] = vec![36, -1]; // petak 10
        g.die = Some(2);
        g.ph = Ph::Move;
        assert_eq!(g.bot(g.ps[0].id, 3), Some(json!({"a": "move", "tok": 0})));
    }
    #[test]
    fn mode_tim() {
        let tg = |n: u32, rig: &[i32], k: u32| {
            let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
            Ludo::new(ps, &json!({"rig": rig, "tokens": 1, "show": 0, "teams": k.to_string()}))
        };
        // 4 pemain 2 tim: kursi 0 & 2 kawan. Bidak kawan (kursi 2) tidak dimakan, bidak lawan (kursi 1) dimakan
        let mut g = tg(4, &[2], 2);
        g.tok[0][0] = 8; // petak 10
        g.tok[2][0] = 36; // warna 2: (26+36)%52 = 10
        g.roll();
        assert_eq!(g.tok[2][0], 36, "kawan aman");
        let mut g = tg(4, &[2], 2);
        g.tok[0][0] = 8;
        g.tok[1][0] = 49; // warna 1: (13+49)%52 = 10
        g.roll();
        assert_eq!(g.tok[1][0], -1, "lawan dimakan");
        // bidak sendiri finis tapi kawan belum: belum menang, giliran berikut menjalankan bidak kawan
        let mut g = tg(4, &[1, 3], 2);
        g.tok[0][0] = 55;
        g.tok[2][0] = 10;
        g.roll();
        assert!(g.ph != Ph::Over && g.cur == 0, "finis = giliran lagi, belum menang");
        assert_eq!(g.side(), 2);
        g.roll();
        assert_eq!(g.tok[2][0], 13, "menjalankan bidak kawan");
        // bot sampai selesai: kawan setim skornya sama, tim pemenang paling tinggi
        for (n, k) in [(4, 2), (6, 3), (6, 2), (10, 5)] {
            let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Ludo::new(ps, &json!({"tokens": 2, "show": 0, "teams": k}));
            let mut steps = 0;
            while g.result().is_none() {
                let id = g.ps[g.cur].id;
                let a = g.bot(id, 3).unwrap();
                assert!(g.action(id, false, &a, &mut vec![]));
                steps += 1;
                assert!(steps < 50_000);
            }
            let w = g.winner.unwrap();
            assert!((0..n as usize).filter(|&j| g.mate(j, w)).all(|j| g.done(j)), "semua anggota tim pemenang finis");
            let sc: Vec<i64> = g.result().unwrap()["scores"].as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).collect();
            for i in 0..n as usize {
                for j in 0..n as usize {
                    if g.mate(i, j) { assert_eq!(sc[i], sc[j]); } else if g.mate(i, w) { assert!(sc[i] > sc[j]); }
                }
            }
        }
    }
    #[test]
    fn jeda_hasil_dadu() {
        // dengan jeda: hasil dadu tampil dulu (fase show), bidak baru jalan setelah jeda habis
        let ps = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Ludo::new(ps, &json!({"rig": [6], "tokens": 1}));
        g.roll();
        assert!(g.ph == Ph::Show && g.tok[0][0] == -1 && g.dice == vec![6]);
        assert!(g.bot(g.ps[0].id, 3).is_none(), "bot menunggu jeda");
        assert!(!g.action(g.ps[0].id, false, &json!({"a": "roll"}), &mut vec![]));
        g.tick(&mut vec![]);
        assert_eq!(g.tok[0][0], 0);
        assert_eq!(g.dice, vec![6], "dadu terakhir tetap terlihat");
    }
    #[test]
    fn dua_dadu() {
        // 4+5 = 9 belum cukup keluar kandang
        let mut g = game2(2, &[4, 5], 1, 2);
        g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, -1));
        // 4+6 = 10 keluar (bukan kembar -> giliran pindah)
        let mut g = game2(2, &[4, 6], 1, 2);
        g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, 0));
        // 5+5 keluar dan kembar -> giliran lagi, lalu maju 3+4 = 7
        let mut g = game2(2, &[5, 5, 3, 4], 1, 2);
        g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (0, 0));
        g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, 7));
        // tiga kali kembar berturut-turut: hangus
        let mut g = game2(2, &[6, 6, 1, 1, 2, 2], 1, 2);
        g.roll(); g.roll(); g.roll();
        assert_eq!((g.cur, g.tok[0][0]), (1, 2));
        // 2 dadu: bidak 1 langkah dari finis tetap bisa masuk dengan jumlah berapa pun
        let mut g = game2(2, &[3, 4], 1, 2);
        g.tok[0][0] = 55;
        g.roll();
        assert!(g.ph == Ph::Over && g.tok[0][0] == 56);
        // pengaturan dari dropdown lobby datang sebagai string
        let ps = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect();
        assert!(Ludo::new(ps, &json!({"dice": "2"})).two);
    }
}
