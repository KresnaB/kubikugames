//! Ular Tangga 2-10 pemain. Ukuran papan & jumlah dadu naik bersama jumlah pemain supaya lama permainan tetap wajar:
//! 2-3 pemain 10x10 + 1 dadu, 4-5: 11x11 + 2 dadu, 6-7: 12x12 + 3 dadu, 8-10: 13x13 + 4 dadu.
//! Letak ular & tangga (sisi-3 masing-masing) diacak tiap permainan (tema gambar dipilih host atau acak).
//! Petak 1 = kiri bawah, berkelok (ular-ularan) ke atas. Pion mulai di luar papan (0). Melewati finis tetap menang.
use super::*;
use std::collections::{HashSet, VecDeque};

pub const THEMES: [&str; 5] = ["hutan", "laut", "permen", "angkasa", "gurun"];
/// ms per petak saat pion berjalan, dan lama meluncur/memanjat (klien memakai nilai yang sama)
const STEP: u64 = 140;
const JUMP: u64 = 1100;

/// (sisi papan, jumlah dadu) menurut jumlah pemain
pub fn scale(n: usize) -> (i32, usize) {
    match n { 0..=3 => (10, 1), 4..=5 => (11, 2), 6..=7 => (12, 3), _ => (13, 4) }
}

/// titik tengah petak c (kolom, baris dari bawah)
fn at(side: i32, c: i32) -> (i32, i32) {
    let (r, k) = ((c - 1) / side, (c - 1) % side);
    (if r % 2 == 1 { side - 1 - k } else { k }, r)
}

/// dua garis lurus saling memotong (ujung yang bersentuhan tidak dihitung)
fn cross(a: (i32, i32), b: (i32, i32), c: (i32, i32), d: (i32, i32)) -> bool {
    let o = |p: (i32, i32), q: (i32, i32), r: (i32, i32)| ((q.0 - p.0) * (r.1 - p.1) - (q.1 - p.1) * (r.0 - p.0)).signum();
    o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}

/// k tangga (bawah, atas) dan k ular (kepala, ekor), panjang 1-3 baris dan agak tegak (geser maks. 3 kolom),
/// tidak saling memotong supaya papan mudah dibaca. Tidak ada di petak 1/finis, tiap petak paling banyak satu ujung
/// (tidak berantai), kepala ular tidak bersebelahan (tidak ada deretan jebakan).
pub fn layout(side: i32, k: usize) -> (Vec<(i32, i32)>, Vec<(i32, i32)>) {
    let last = side * side;
    let mut used: HashSet<i32> = [1, last].into();
    let (mut lad, mut sn): (Vec<(i32, i32)>, Vec<(i32, i32)>) = (vec![], vec![]);
    for _ in 0..50000 {
        if lad.len() >= k && sn.len() >= k { break; }
        let ladder = sn.len() >= k || (lad.len() < k && fastrand::bool());
        let lo = fastrand::i32(2..last - side);
        let hi = lo + fastrand::i32(side - 2..=side * 3);
        if hi >= last || used.contains(&lo) || used.contains(&hi) { continue; }
        let (p, q) = (at(side, lo), at(side, hi));
        if q.1 == p.1 || (q.0 - p.0).abs() > 3 { continue; }
        if !ladder && sn.iter().any(|&(h, _)| (h - hi).abs() <= 1) { continue; }
        if lad.iter().chain(&sn).any(|&(x, y)| cross(p, q, at(side, x), at(side, y))) { continue; }
        used.extend([lo, hi]);
        if ladder { lad.push((lo, hi)) } else { sn.push((hi, lo)) }
    }
    (lad, sn)
}

#[derive(PartialEq)]
enum Ph { Roll, Show, Move, Over }

pub struct Ular {
    ps: Vec<P>,
    pos: Vec<i32>,
    side: i32,
    nd: usize,
    theme: &'static str,
    ladders: Vec<(i32, i32)>,
    snakes: Vec<(i32, i32)>,
    dice: Vec<i32>,
    cur: usize,
    roller: Option<usize>,
    mv: Option<(usize, i32, i32, i32)>, // (pemain, dari, mendarat, akhir) gerakan terakhir untuk animasi
    ph: Ph,
    until: Option<Instant>,
    turn_ms: u64,
    show_ms: u64, // 0 = tanpa jeda animasi (test)
    turns: u32,
    log: VecDeque<String>,
    lid: u64, // jumlah pesan riwayat (kunci animasi di klien)
    seq: u64,
    winner: Option<usize>,
    k: usize, // jumlah tim (0 = sendiri-sendiri): anggota pertama yang finis memenangkan timnya
    rig: VecDeque<i32>,
}

impl Ular {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let (side, nd) = scale(n);
        let (ladders, snakes) = layout(side, side as usize - 3);
        let theme = THEMES.iter().find(|&&t| s["map"] == t).copied().unwrap_or_else(|| THEMES[fastrand::usize(..THEMES.len())]);
        let turn_ms = num(s, "turn", 10, 3, 60) * 1000;
        #[cfg(test)]
        let rig = s["rig"].as_array().map(|a| a.iter().filter_map(|x| x.as_i64()).map(|x| x as i32).collect()).unwrap_or_default();
        #[cfg(not(test))]
        let rig = VecDeque::new();
        Ular {
            pos: vec![0; n], side, nd, theme, ladders, snakes, dice: vec![], cur: 0, roller: None, mv: None, ph: Ph::Roll,
            until: after(turn_ms), turn_ms, show_ms: num(s, "show", 900, 0, 3000), turns: 0, log: VecDeque::new(), lid: 0, seq: 0,
            winner: None, k: teams(s, n), rig, ps,
        }
    }

    fn last(&self) -> i32 { self.side * self.side }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(30);
        self.lid += 1;
    }

    fn roll(&mut self) {
        self.dice = (0..self.nd).map(|_| self.rig.pop_front().unwrap_or_else(|| fastrand::i32(1..=6))).collect();
        self.roller = Some(self.cur);
        self.seq += 1;
        self.turns += 1;
        let name = self.ps[self.cur].name.clone();
        let d: i32 = self.dice.iter().sum();
        let txt = if self.nd > 1 { format!("{} = {d}", self.dice.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(" + ")) } else { d.to_string() };
        self.say(format!("🎲 {name} melempar {txt}"));
        if self.show_ms > 0 {
            self.ph = Ph::Show;
            self.until = after(self.show_ms);
        } else {
            self.walk();
        }
    }

    /// jalan sebanyak jumlah dadu, lalu naik tangga / turun lewat ular di petak tempat mendarat
    fn walk(&mut self) {
        let c = self.cur;
        let (from, last) = (self.pos[c], self.last());
        let land = (from + self.dice.iter().sum::<i32>()).min(last);
        let name = self.ps[c].name.clone();
        let to = if let Some(&(_, b)) = self.ladders.iter().find(|l| l.0 == land) {
            self.say(format!("🪜 {name} naik tangga {land} → {b}"));
            b
        } else if let Some(&(_, t)) = self.snakes.iter().find(|s| s.0 == land) {
            self.say(format!("🐍 {name} dimakan ular {land} → {t}"));
            t
        } else { land };
        self.pos[c] = to;
        self.mv = Some((c, from, land, to));
        if to == last { self.winner = Some(c); }
        if self.show_ms > 0 {
            self.ph = Ph::Move;
            self.until = after((land - from) as u64 * STEP + if to != land { JUMP } else { 0 } + 400);
        } else {
            self.settle();
        }
    }

    /// animasi selesai: menang atau giliran berikutnya
    fn settle(&mut self) {
        if let Some(w) = self.winner {
            self.ph = Ph::Over;
            self.until = None;
            let tim = if self.k > 0 { ", timnya menang" } else { "" };
            self.say(format!("🏆 {} sampai di petak {} duluan{tim}!", self.ps[w].name, self.last()));
            return;
        }
        self.cur = (self.cur + 1) % self.ps.len();
        self.ph = Ph::Roll;
        self.until = after(self.turn_ms);
    }
}

impl Game for Ular {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        if self.ph != Ph::Roll || self.ps[self.cur].id != from || a["a"] != "roll" { return false; }
        self.roll();
        true
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Roll => self.roll(), // waktu habis: dadu dilempar otomatis
            Ph::Show => self.walk(),
            Ph::Move => self.settle(),
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, _me: u32) -> Value {
        json!({
            "phase": match self.ph { Ph::Roll => "roll", Ph::Show => "show", Ph::Move => "move", Ph::Over => "over" },
            "cur": self.ps[self.cur].id, "roller": self.roller.map(|r| self.ps[r].id), "dice": self.dice, "nd": self.nd,
            "side": self.side, "theme": self.theme, "ladders": self.ladders, "snakes": self.snakes, "seq": self.seq,
            "mv": self.mv.map(|(c, f, l, t)| json!({"id": self.ps[c].id, "from": f, "land": l, "to": t})),
            "step_ms": STEP, "jump_ms": JUMP,
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({"id": p.id, "name": p.name, "color": i, "pos": self.pos[i], "team": team(i, self.k)})).collect::<Vec<_>>(),
            "teams": self.k,
            "log": self.log, "lid": self.lid, "winner": self.winner.map(|w| self.ps[w].id),
            "left_ms": left(self.until), "total_ms": self.turn_ms,
        })
    }

    fn bot(&self, id: u32, _level: u8) -> Option<Value> {
        (self.ph == Ph::Roll && self.ps[self.cur].id == id).then(|| json!({"a": "roll"}))
    }

    fn result(&self) -> Option<Value> {
        self.winner?;
        // skor = petak terjauh di timnya (tanpa tim: petak sendiri); tim pemenang pasti paling atas karena hanya ia yang finis
        let k = self.k;
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| (0..self.ps.len()).filter(|&j| team(j, k) == team(i, k)).map(|j| self.pos[j] as i64).max().unwrap()).collect();
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32, rig: &[i32]) -> Ular {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Ular::new(ps, &json!({"rig": rig, "show": 0}))
    }

    #[test]
    fn susunan_papan() {
        for n in 2..=10 {
            let (side, _) = scale(n);
            for _ in 0..300 {
                let (lad, sn) = layout(side, side as usize - 3);
                assert_eq!((lad.len(), sn.len()), (side as usize - 3, side as usize - 3));
                let ends: Vec<i32> = lad.iter().chain(&sn).flat_map(|&(a, b)| [a, b]).collect();
                assert_eq!(ends.iter().collect::<HashSet<_>>().len(), ends.len(), "ujung tidak boleh dipakai dua kali");
                assert!(ends.iter().all(|&c| c > 1 && c < side * side));
                assert!(lad.iter().all(|&(a, b)| (b - 1) / side > (a - 1) / side), "tangga naik minimal satu baris");
                assert!(sn.iter().all(|&(h, t)| (h - 1) / side > (t - 1) / side));
            }
        }
    }

    #[test]
    fn jalan_tangga_ular_finis() {
        let mut g = game(2, &[3, 4]);
        g.ladders = vec![(3, 40)];
        g.snakes = vec![(44, 10)];
        g.roll();
        assert_eq!((g.pos[0], g.cur), (40, 1), "naik tangga, giliran pindah");
        g.roll();
        assert_eq!(g.pos[1], 4);
        g.rig = [4].into();
        g.roll();
        assert_eq!(g.pos[0], 10, "dimakan ular");
        // lewat finis tetap menang
        g.pos[1] = 98;
        g.rig = [6].into();
        g.roll();
        assert_eq!((g.pos[1], g.winner, g.ph == Ph::Over), (100, Some(1), true));
        assert_eq!(g.result().unwrap()["scores"], json!([[1, 10], [2, 100]]));
        // 4-5 pemain: 2 dadu dijumlah
        let mut g = game(4, &[2, 5]);
        g.ladders.clear();
        g.snakes.clear();
        g.roll();
        assert_eq!((g.dice.len(), g.pos[0]), (2, 7));
    }

    #[test]
    fn mode_tim() {
        for (n, k) in [(4u32, 2usize), (6, 3), (10, 5), (10, 2)] {
            let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Ular::new(ps, &json!({"show": 0, "teams": k.to_string()}));
            while g.winner.is_none() { g.roll(); }
            let w = g.winner.unwrap();
            let sc: Vec<i64> = g.result().unwrap()["scores"].as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).collect();
            for i in 0..n as usize {
                for j in 0..n as usize {
                    if team(i, k) == team(j, k) { assert_eq!(sc[i], sc[j]); } else if team(i, k) == team(w, k) { assert!(sc[i] > sc[j]); }
                }
            }
        }
    }

    /// banyak permainan acak per jumlah pemain: selalu selesai, giliran per pemain dalam batas wajar
    #[test]
    fn simulasi_lama_main() {
        for n in 2..=10u32 {
            let mut tot = 0;
            for _ in 0..300 {
                let mut g = game(n, &[]);
                while g.winner.is_none() { g.roll(); assert!(g.turns < 5000); }
                tot += g.turns;
            }
            let per = tot as f64 / 300.0 / n as f64;
            println!("{n} pemain: rata-rata {:.1} lemparan per pemain, {:.0} total", per, tot as f64 / 300.0);
            assert!((5.0..=30.0).contains(&per), "{n} pemain: {per}");
        }
    }
}
