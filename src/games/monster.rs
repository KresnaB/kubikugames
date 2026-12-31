//! "Lari dari Monster": semua pemain berlari dari monster lumpur. Tiap ronde semua pemain aktif diam-diam
//! memilih satu kartu (1..K) yang masih tersedia, lalu dibuka bersamaan dan urutan lari dihitung ulang:
//! - semua pemain punya pasangan (angka yang sama dimainkan orang lain) -> urutan tidak berubah;
//! - selain itu: pemain berkartu unik di depan (angka besar lebih depan), lalu kelompok angka kembar
//!   (angka besar lebih depan); angka sama mempertahankan urutan sebelum ronde.
//! Lalu monster menyerang pemain aktif paling belakang (-1 HP dari 5): masih hidup = pindah ke paling depan
//! dan semua kartunya pulih; HP 0 = tertangkap, jadi monster lumpur, keluar dari urutan.
//! Kartu yang dipakai baru bisa dipakai lagi setelah dipulihkan; habis semua = pulih otomatis (sekali per ronde).
//! Pemain aktif terakhir menang.
use super::*;
use std::collections::VecDeque;

pub const HP: u8 = 5;

/// urutan baru setelah kartu dibuka. `order` = pemain aktif depan -> belakang, `pick[i]` = kartu pemain i.
pub fn reorder(order: &[usize], pick: &[u8]) -> Vec<usize> {
    let cnt = |n: u8| order.iter().filter(|&&i| pick[i] == n).count();
    if order.iter().all(|&i| cnt(pick[i]) > 1) { return order.to_vec(); }
    // sort_by_key stabil: angka sama tetap memakai urutan sebelumnya
    let mut uniq: Vec<usize> = order.iter().copied().filter(|&i| cnt(pick[i]) == 1).collect();
    let mut grp: Vec<usize> = order.iter().copied().filter(|&i| cnt(pick[i]) > 1).collect();
    uniq.sort_by_key(|&i| std::cmp::Reverse(pick[i]));
    grp.sort_by_key(|&i| std::cmp::Reverse(pick[i]));
    uniq.extend(grp);
    uniq
}

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Pick, Reveal, Move, Attack, Result, Over }

pub struct Monster {
    ps: Vec<P>,
    k: u8,
    hp: Vec<u8>,
    avail: Vec<Vec<bool>>,  // avail[i][n-1]: kartu n masih bisa dipakai
    order: Vec<usize>,      // pemain aktif, depan -> belakang
    prev: Vec<usize>,       // urutan sebelum kartu dibuka (untuk animasi)
    pick: Vec<Option<u8>>,
    shown: Vec<Option<u8>>, // kartu yang sudah dibuka ronde ini
    target: Option<usize>,
    out: Vec<usize>,        // yang tertangkap, urut waktu
    round: u32,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    pick_ms: u64,
    // durasi animasi (bisa 0 untuk pengujian)
    reveal_ms: u64,
    move_ms: u64,
    attack_ms: u64,
    result_ms: u64,
    log: VecDeque<String>,
    seq: u64,
}

impl Monster {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let k = num(s, "cards", 5, 2, 9) as u8;
        let fast = s["fast"].as_bool().unwrap_or(false);
        let anim = |ms: u64| if fast { 0 } else { ms };
        let mut g = Monster {
            k, hp: vec![HP; n], avail: vec![vec![true; k as usize]; n], order: (0..n).collect(), prev: vec![],
            pick: vec![None; n], shown: vec![None; n], target: None, out: vec![], round: 0, ph: Ph::Pick,
            until: None, total: 0, pick_ms: num(s, "pick", 10, 5, 60) * 1000,
            reveal_ms: anim(3500), move_ms: anim(2600), attack_ms: anim(3000), result_ms: anim(2600),
            log: VecDeque::new(), seq: 0, ps,
        };
        g.say("👹 Monster lumpur bangun! Lari, jangan sampai paling belakang!".into());
        g.next_round();
        g
    }

    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn say(&mut self, s: String) { self.log.push_front(s); self.log.truncate(30); }
    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); self.seq += 1; }
    fn cards(&self, i: usize) -> Vec<u8> { (1..=self.k).filter(|&n| self.avail[i][n as usize - 1]).collect() }

    fn next_round(&mut self) {
        self.round += 1;
        self.pick = vec![None; self.ps.len()];
        self.shown = vec![None; self.ps.len()];
        self.target = None;
        self.set(Ph::Pick, self.pick_ms);
    }

    /// semua kartu dibuka bersamaan; yang belum memilih saat waktu habis dapat kartu acak
    fn reveal(&mut self) {
        for &i in &self.order.clone() {
            let c = self.pick[i].unwrap_or_else(|| { let cs = self.cards(i); cs[fastrand::usize(..cs.len())] });
            self.shown[i] = Some(c);
            self.avail[i][c as usize - 1] = false;
        }
        self.prev = self.order.clone();
        self.set(Ph::Reveal, self.reveal_ms);
        if self.reveal_ms == 0 { self.advance(); }
    }

    /// Reveal -> Move -> Attack -> Result -> ronde berikutnya / selesai
    fn advance(&mut self) {
        match self.ph {
            Ph::Pick => self.reveal(),
            Ph::Reveal => {
                let pick: Vec<u8> = self.shown.iter().map(|c| c.unwrap_or(0)).collect();
                let before = self.order.clone();
                self.order = reorder(&self.order, &pick);
                if self.order == before { self.say("🤝 Semua punya pasangan kartu, urutan tidak berubah.".into()); }
                self.set(Ph::Move, self.move_ms);
                if self.move_ms == 0 { self.advance(); }
            }
            Ph::Move => {
                let t = *self.order.last().unwrap();
                self.target = Some(t);
                self.hp[t] -= 1;
                self.say(format!("👹 Monster menyerang {}! HP tinggal {}.", self.ps[t].name, self.hp[t]));
                self.set(Ph::Attack, self.attack_ms);
                if self.attack_ms == 0 { self.advance(); }
            }
            Ph::Attack => {
                let t = self.target.unwrap();
                self.order.retain(|&i| i != t);
                let mut healed = vec![false; self.ps.len()];
                if self.hp[t] > 0 {
                    // selamat: lari ke paling depan dan semua kartunya pulih
                    self.order.insert(0, t);
                    self.avail[t] = vec![true; self.k as usize];
                    healed[t] = true;
                    self.say(format!("💨 {} kabur ke paling depan, kartunya pulih semua.", self.ps[t].name));
                } else {
                    self.out.push(t);
                    self.say(format!("🟣 {} tertangkap dan berubah jadi monster lumpur!", self.ps[t].name));
                }
                // pulih otomatis untuk yang kartunya habis (tidak dobel dengan pemulihan karena serangan)
                for &i in &self.order {
                    if !healed[i] && self.avail[i].iter().all(|&a| !a) {
                        self.avail[i] = vec![true; self.k as usize];
                        self.log.push_front(format!("🔄 Kartu {} habis, pulih otomatis.", self.ps[i].name));
                    }
                }
                if self.order.len() <= 1 {
                    if let Some(&w) = self.order.first() { self.say(format!("🏆 {} selamat sampai akhir!", self.ps[w].name)); }
                    self.ph = Ph::Over;
                    self.until = None;
                    self.seq += 1;
                    return;
                }
                self.set(Ph::Result, self.result_ms);
                if self.result_ms == 0 { self.advance(); }
            }
            Ph::Result => self.next_round(),
            Ph::Over => {}
        }
    }

    /// bot: pilih kartu yang paling kecil peluangnya membuat dia paling belakang (lawan dianggap memilih acak
    /// dari kartu mereka yang terlihat tersedia). Sulit: lebih banyak simulasi dan lebih hemat kartu besar.
    fn bot_card(&self, i: usize, level: u8) -> u8 {
        let mine = self.cards(i);
        if level <= 1 || mine.len() == 1 { return mine[fastrand::usize(..mine.len())]; }
        let sims = if level >= 3 { 400 } else { 120 };
        let others: Vec<(usize, Vec<u8>)> = self.order.iter().filter(|&&j| j != i).map(|&j| (j, self.cards(j))).collect();
        let mut pick = vec![0u8; self.ps.len()];
        let mut best = (f64::MAX, mine[0]);
        for &c in &mine {
            let mut last = 0;
            for _ in 0..sims {
                pick[i] = c;
                for (j, cs) in &others { pick[*j] = cs[fastrand::usize(..cs.len())]; }
                if *reorder(&self.order, &pick).last().unwrap() == i { last += 1; }
            }
            // kartu besar lebih berharga nanti; sedikit penalti untuk memakainya
            let save = if level >= 3 { c as f64 * 0.015 } else { 0.0 };
            let score = last as f64 / sims as f64 + save;
            if score < best.0 { best = (score, c); }
        }
        best.1
    }
}

impl Game for Monster {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if self.ph != Ph::Pick || !self.order.contains(&i) || a["a"] != "pick" { return false; }
        let Some(c) = a["card"].as_u64().map(|c| c as u8).filter(|&c| (1..=self.k).contains(&c) && self.avail[i][c as usize - 1]) else { return false };
        // boleh ganti pilihan selama masih fase memilih
        self.pick[i] = Some(c);
        if self.order.iter().all(|&j| self.pick[j].is_some()) { self.reveal(); }
        true
    }

    fn tick(&mut self, _e: &mut Evs) { self.advance(); }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, viewer: u32) -> Value {
        let me = self.idx(viewer);
        let rank = |i: usize| self.order.iter().position(|&j| j == i);
        json!({
            "phase": match self.ph { Ph::Pick => "pick", Ph::Reveal => "reveal", Ph::Move => "move", Ph::Attack => "attack", Ph::Result => "result", Ph::Over => "over" },
            "round": self.round, "seq": self.seq, "k": self.k, "hp_max": HP,
            "order": self.order.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(),
            "prev": self.prev.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(),
            "out": self.out.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(),
            "target": self.target.map(|t| self.ps[t].id),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "color": i, "hp": self.hp[i], "alive": self.hp[i] > 0,
                "pos": rank(i).map(|r| r + 1), "cards": self.cards(i),
                // kartu pilihan orang lain tetap rahasia sampai dibuka bersamaan
                "picked": self.pick[i].is_some(), "card": self.shown[i],
            })).collect::<Vec<_>>(),
            "mine": me.and_then(|i| self.pick[i]),
            "winner": (self.ph == Ph::Over).then(|| self.order.first().map(|&w| self.ps[w].id)).flatten(),
            "log": self.log,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| {
            // poin = berapa pemain yang tertangkap lebih dulu (pemenang dapat paling banyak)
            let n = self.ps.len() as i64;
            let pts: Vec<i64> = (0..self.ps.len()).map(|i| match self.out.iter().position(|&o| o == i) {
                Some(r) => r as i64,
                None => n,
            }).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        (self.ph == Ph::Pick && self.order.contains(&i) && self.pick[i].is_none())
            .then(|| json!({"a": "pick", "card": self.bot_card(i, level)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(n: u32, k: u64) -> Monster {
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        Monster::new(ps, &json!({"cards": k, "fast": true}))
    }
    #[test]
    fn contoh_dari_aturan() {
        // urutan awal A B C D = 0 1 2 3; hasil dari tabel contoh
        let cases: [([u8; 4], [usize; 4]); 9] = [
            ([2, 2, 2, 1], [3, 0, 1, 2]),
            ([2, 3, 2, 5], [3, 1, 0, 2]),
            ([1, 3, 2, 4], [3, 1, 2, 0]),
            ([1, 1, 2, 3], [3, 2, 0, 1]),
            ([3, 3, 1, 1], [0, 1, 2, 3]),
            ([3, 3, 2, 2], [0, 1, 2, 3]),
            ([1, 1, 3, 3], [0, 1, 2, 3]),
            ([2, 3, 4, 3], [2, 0, 1, 3]),
            ([1, 2, 2, 4], [3, 0, 1, 2]),
        ];
        for (pick, want) in cases {
            assert_eq!(reorder(&[0, 1, 2, 3], &pick), want, "kartu {pick:?}");
        }
        // seri mengikuti urutan sebelum ronde, bukan urutan indeks pemain
        assert_eq!(reorder(&[1, 0, 2], &[1, 1, 3]), vec![2, 1, 0]);
    }
    fn play(g: &mut Monster, cards: &[u8]) {
        for (k, &i) in g.order.clone().iter().enumerate() {
            let id = g.ps[i].id;
            assert!(g.action(id, false, &json!({"a": "pick", "card": cards[k]}), &mut vec![]), "kartu {} pemain {i}", cards[k]);
        }
    }
    #[test]
    fn serangan_dan_pemulihan() {
        let mut g = game(3, 3);
        // semua unik: urutan 2-1-0 menurut kartu (3,2,1 dari urutan 0,1,2) -> pemain 0 paling belakang, kena serang
        play(&mut g, &[1, 2, 3]);
        assert_eq!(g.hp, vec![4, 5, 5]);
        assert_eq!(g.order, vec![0, 2, 1], "yang diserang pindah ke depan");
        assert_eq!(g.cards(0), vec![1, 2, 3], "kartunya pulih");
        assert_eq!(g.cards(1), vec![1, 3]);
        assert_eq!(g.round, 2);
        // kartu yang sudah dipakai tidak bisa dipilih lagi
        assert!(!g.action(2, false, &json!({"a": "pick", "card": 2}), &mut vec![]));
        // pulih otomatis saat semua kartu habis
        let mut g = game(2, 2);
        play(&mut g, &[1, 1]); // berpasangan: urutan tetap, pemain 1 diserang lalu pindah ke depan
        assert_eq!(g.order, vec![1, 0]);
        play(&mut g, &[1, 2]); // pemain 0 memakai 2: kartunya (1, 2) habis -> pulih otomatis
        assert_eq!(g.cards(0), vec![1, 2]);
    }
    #[test]
    fn tertangkap_dan_menang() {
        let mut g = game(3, 3);
        g.hp = vec![5, 5, 1];
        play(&mut g, &[3, 2, 1]); // pemain 2 paling belakang, HP habis
        assert_eq!((g.order.clone(), g.out.clone()), (vec![0, 1], vec![2]));
        assert!(!g.action(3, false, &json!({"a": "pick", "card": 3}), &mut vec![]), "yang tertangkap tidak ikut memilih");
        g.hp = vec![5, 1, 0];
        play(&mut g, &[2, 1]);
        assert_eq!(g.ph, Ph::Over);
        assert_eq!(g.result().unwrap()["scores"], json!([[1, 3], [2, 1], [3, 0]]));
    }
    #[test]
    fn waktu_habis_kartu_acak() {
        let mut g = game(3, 4);
        g.action(1, false, &json!({"a": "pick", "card": 4}), &mut vec![]);
        g.tick(&mut vec![]);
        assert_eq!(g.round, 2);
        assert!((0..3).all(|i| g.avail[i].iter().filter(|&&a| !a).count() <= 1));
    }
    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level, k) in [(2, 1, 3), (4, 2, 5), (8, 3, 5), (6, 3, 2)] {
            let mut g = game(n, k);
            let mut steps = 0;
            while g.result().is_none() {
                for &i in &g.order.clone() {
                    let id = g.ps[i].id;
                    if let Some(a) = g.bot(id, level) { assert!(g.action(id, false, &a, &mut vec![]), "{a}"); }
                }
                steps += 1;
                assert!(steps < 2000, "game harus selesai");
            }
        }
    }
}
