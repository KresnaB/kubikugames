//! Mahyong gaya Hong Kong: 4 pemain, 144 ubin termasuk bunga dan musim.
//! Nilai tangan (faan), batas, dan pembayaran mengikuti https://en.wikipedia.org/wiki/Hong_Kong_mahjong_scoring_rules
//! (batas 10 faan, tabel "half-spicy", pembuang membayar penuh, menang ambil sendiri = tiap lawan membayar separuh).
//! Pilihan meja: tembok dimainkan sampai ubin terakhir (tanpa tembok mati), ubin pengganti kong/bunga diambil dari ekor,
//! satu buangan hanya dimenangkan satu orang (yang gilirannya paling dekat dengan pembuang).
//! Bandar bertahan kalau menang atau seri. Kode ubin: 0-8 wan, 9-17 bulatan, 18-26 bambu, 27-30 angin T S B U,
//! 31-33 naga merah hijau putih, 34-37 bunga, 38-41 musim. Kursi i+1 bermain sesudah kursi i (berlawanan jarum jam).
use super::*;

type U = u8;
const BATAS: u32 = 10;
/// faan -> poin
const TABEL: [i64; 11] = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128];
const MODAL: i64 = 500;
const BAGI_MS: u64 = 7600;
const HASIL_MS: u64 = 20_000;
const KLAIM_MS: u64 = 9000;
const YATIM: [usize; 13] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const NAMA_ANGIN: [&str; 4] = ["Timur", "Selatan", "Barat", "Utara"];

#[derive(Clone, Copy, PartialEq, Debug)]
enum Jenis { Chow, Pung, Kong }
#[derive(Clone, Debug)]
struct Meld { k: Jenis, t: U, buka: bool, dari: usize }
impl Meld {
    fn ubin(&self) -> Vec<U> {
        match self.k { Jenis::Chow => vec![self.t, self.t + 1, self.t + 2], Jenis::Pung => vec![self.t; 3], Jenis::Kong => vec![self.t; 4] }
    }
}

fn hitung(h: &[U]) -> [u8; 34] {
    let mut c = [0; 34];
    for &t in h { c[t as usize] += 1; }
    c
}
fn terminal(t: usize) -> bool { t < 27 && (t % 9 == 0 || t % 9 == 8) }

/// semua cara memecah ubin tersisa menjadi set (true = chow, ubin terendah)
fn pecah(c: &mut [u8; 34], i: usize, jadi: &mut Vec<(bool, usize)>, f: &mut dyn FnMut(&[(bool, usize)])) {
    let Some(i) = (i..34).find(|&k| c[k] > 0) else { return f(jadi) };
    if c[i] >= 3 {
        c[i] -= 3; jadi.push((false, i));
        pecah(c, i, jadi, f);
        c[i] += 3; jadi.pop();
    }
    if i < 27 && i % 9 < 7 && c[i + 1] > 0 && c[i + 2] > 0 {
        for k in 0..3 { c[i + k] -= 1; }
        jadi.push((true, i));
        pecah(c, i, jadi, f);
        for k in 0..3 { c[i + k] += 1; }
        jadi.pop();
    }
}

#[derive(Clone, Copy, Default)]
struct Cara { sendiri: bool, akhir: bool, ganti: u8, rampok: bool, awal: bool }

/// Nilai tangan menang (`c` = ubin tertutup termasuk ubin kemenangan). None = belum lengkap.
/// Semua pemecahan dicoba dan yang faan-nya tertinggi dipakai.
fn nilai(c: &[u8; 34], melds: &[Meld], bunga: &[U], menang: U, kursi: usize, ronde: usize, cara: Cara) -> Option<(u32, Vec<(&'static str, u32)>)> {
    if c.iter().map(|&x| x as usize).sum::<usize>() + 3 * melds.len() != 14 { return None; }
    let mut semua = *c;
    for m in melds { for t in m.ubin() { semua[t as usize] += 1; } }
    let ada = |r: std::ops::Range<usize>| semua[r].iter().any(|&x| x > 0);
    let suku = [ada(0..9), ada(9..18), ada(18..27)].iter().filter(|x| **x).count();
    let honor = ada(27..34);
    let tepi = (0..27).all(|t| semua[t] == 0 || terminal(t));
    let tertutup = melds.iter().all(|m| !m.buka);

    let mut tambah: Vec<(&'static str, u32)> = vec![];
    if cara.ganti >= 2 { tambah.push(("Kong beruntun", 8)); } else if cara.ganti == 1 { tambah.push(("Menang dari ubin pengganti kong", 2)); } else if cara.sendiri { tambah.push(("Ambil sendiri", 1)); }
    if cara.rampok { tambah.push(("Merampok kong", 1)); }
    if cara.akhir { tambah.push(("Ubin terakhir", 1)); }
    if bunga.is_empty() { tambah.push(("Tanpa bunga", 1)); }
    for (a, semuanya, satu) in [(34u8, "Empat bunga lengkap", "Bunga kursi sendiri"), (38, "Empat musim lengkap", "Musim kursi sendiri")] {
        if (a..a + 4).all(|t| bunga.contains(&t)) { tambah.push((semuanya, 2)); } else if bunga.contains(&(a + kursi as u8)) { tambah.push((satu, 1)); }
    }
    let mut baik: Option<(u32, Vec<(&'static str, u32)>)> = None;
    let mut coba = |mut l: Vec<(&'static str, u32)>, plus: bool| {
        if plus { l.extend(&tambah); }
        // tangan batas: cukup namanya saja, nilainya sudah mentok
        if l.iter().any(|x| x.1 >= BATAS) { l.retain(|x| x.1 >= BATAS); }
        let n = l.iter().map(|x| x.1).sum::<u32>().min(BATAS);
        if baik.as_ref().is_none_or(|b| n > b.0) { baik = Some((n, l)); }
    };
    let warna = |l: &mut Vec<(&'static str, u32)>| if suku == 1 { l.push(if honor { ("Satu jenis campur kehormatan", 3) } else { ("Satu jenis murni", 7) }) };
    if melds.is_empty() {
        if YATIM.iter().all(|&t| c[t] > 0) && c.iter().enumerate().all(|(t, &x)| x == 0 || YATIM.contains(&t)) { coba(vec![("Tiga belas yatim", BATAS)], false); }
        if c.iter().all(|x| x % 2 == 0) {
            let mut l = vec![("Tujuh pasang", 4)];
            if suku == 0 { l = vec![("Semua kehormatan", BATAS)]; } else { warna(&mut l); }
            if tepi { l.push(("Hanya ujung dan kehormatan", 1)); }
            if cara.awal { l = vec![(if cara.sendiri { "Tangan surga" } else { "Tangan bumi" }, BATAS)]; }
            coba(l, true);
        }
    }
    for p in 0..34 {
        if c[p] < 2 { continue; }
        let mut s = *c;
        s[p] -= 2;
        pecah(&mut s, 0, &mut vec![], &mut |set| {
            let chow = set.iter().filter(|x| x.0).count() + melds.iter().filter(|m| m.k == Jenis::Chow).count();
            let kong = melds.iter().filter(|m| m.k == Jenis::Kong).count();
            let pung = |t: usize| set.contains(&(false, t)) || melds.iter().any(|m| m.k != Jenis::Chow && m.t as usize == t);
            let naga = (31..34).filter(|&t| pung(t)).count();
            let angin = (27..31).filter(|&t| pung(t)).count();
            // pung yang lengkap karena buangan orang lain tidak dihitung tertutup, kecuali ubinnya juga dipakai di pasangan / chow
            let w = menang as usize;
            let bebas = cara.sendiri || p == w || set.iter().any(|&(ch, t)| ch && (t..t + 3).contains(&w));
            let gelap = set.iter().filter(|&&(ch, t)| !ch && (bebas || t != w)).count() + melds.iter().filter(|m| !m.buka && m.k == Jenis::Kong).count();
            let mut l = vec![];
            if cara.awal { l.push((if cara.sendiri { "Tangan surga" } else { "Tangan bumi" }, BATAS)); }
            if angin == 4 { l.push(("Empat angin besar", BATAS)); }
            if kong == 4 { l.push(("Empat kong", BATAS)); }
            if suku == 0 { l.push(("Semua kehormatan", BATAS)); }
            if tepi && !honor { l.push(("Semua ujung", BATAS)); }
            if gelap == 4 { l.push(("Empat pung tertutup", BATAS)); }
            if melds.is_empty() && suku == 1 && !honor {
                let a = c.iter().position(|&x| x > 0).unwrap() / 9 * 9;
                if (0..9).all(|k| c[a + k] >= if k % 8 == 0 { 3 } else { 1 }) { l.push(("Sembilan gerbang", BATAS)); }
            }
            if naga == 3 { l.push(("Tiga naga besar", 8)); }
            else if naga == 2 && p >= 31 { l.push(("Tiga naga kecil", 5)); }
            else { for (t, n) in [(31, "Pung naga merah"), (32, "Pung naga hijau"), (33, "Pung naga putih")] { if pung(t) { l.push((n, 1)); } } }
            if angin == 3 && (27..31).contains(&p) { l.push(("Empat angin kecil", 6)); }
            if pung(27 + kursi) { l.push(("Pung angin kursi", 1)); }
            if pung(27 + ronde) { l.push(("Pung angin ronde", 1)); }
            if chow == 4 { l.push(("Semua chow", 1)); }
            if chow == 0 { l.push(("Semua pung", 3)); }
            if chow == 0 && tepi { l.push(("Hanya ujung dan kehormatan", 1)); }
            warna(&mut l);
            if tertutup { l.push(("Tangan tertutup", 1)); }
            coba(l, true);
        });
    }
    baik
}

// ---------- jarak ke siap (untuk bot) ----------
fn jarak_set(c: &mut [u8; 34], i: usize, set: i32, sebagian: i32, pasang: bool, best: &mut i32) {
    let ruang = 4 - set;
    let nilai = 8 - 2 * set - sebagian.min(ruang) - pasang as i32;
    if nilai < *best { *best = nilai; }
    let Some(i) = (i..34).find(|&k| c[k] > 0) else { return };
    let urut = i < 27;
    if set < 4 {
        if c[i] >= 3 { c[i] -= 3; jarak_set(c, i, set + 1, sebagian, pasang, best); c[i] += 3; }
        if urut && i % 9 < 7 && c[i + 1] > 0 && c[i + 2] > 0 {
            for k in 0..3 { c[i + k] -= 1; }
            jarak_set(c, i, set + 1, sebagian, pasang, best);
            for k in 0..3 { c[i + k] += 1; }
        }
    }
    if c[i] >= 2 {
        c[i] -= 2;
        if !pasang { jarak_set(c, i, set, sebagian, true, best); }
        if set + sebagian < 4 { jarak_set(c, i, set, sebagian + 1, pasang, best); }
        c[i] += 2;
    }
    if urut && set + sebagian < 4 {
        for d in 1..=2 {
            if i % 9 + d < 9 && c[i + d] > 0 {
                c[i] -= 1; c[i + d] -= 1;
                jarak_set(c, i, set, sebagian + 1, pasang, best);
                c[i] += 1; c[i + d] += 1;
            }
        }
    }
    let n = c[i];
    c[i] = 0;
    jarak_set(c, i + 1, set, sebagian, pasang, best);
    c[i] = n;
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Rencana { Umum, Warna(usize), Pung, Tujuh, Yatim }
const RENCANA: [Rencana; 7] = [Rencana::Umum, Rencana::Warna(0), Rencana::Warna(1), Rencana::Warna(2), Rencana::Pung, Rencana::Tujuh, Rencana::Yatim];
/// berapa ubin lagi sampai siap menang menurut satu rencana (0 = tinggal satu ubin); 99 = rencana tidak mungkin
fn jarak(c: &[u8; 34], melds: &[Meld], r: Rencana) -> i32 {
    let mut c = *c;
    let m = melds.len() as i32;
    let mut b = 99;
    match r {
        Rencana::Umum => jarak_set(&mut c, 0, m, 0, false, &mut b),
        Rencana::Warna(s) => {
            if melds.iter().any(|q| q.t < 27 && q.t as usize / 9 != s) { return 99; }
            for t in 0..27 { if t / 9 != s { c[t] = 0; } }
            jarak_set(&mut c, 0, m, 0, false, &mut b)
        }
        Rencana::Pung => {
            if melds.iter().any(|q| q.k == Jenis::Chow) { return 99; }
            let t = m + c.iter().filter(|x| **x >= 3).count() as i32;
            b = 8 - 2 * t - (c.iter().filter(|x| **x == 2).count() as i32).min(5 - t)
        }
        Rencana::Tujuh if m == 0 => b = 6 - c.iter().map(|x| (x / 2) as i32).sum::<i32>().min(7),
        Rencana::Yatim if m == 0 => b = 13 - YATIM.iter().filter(|&&t| c[t] > 0).count() as i32 - YATIM.iter().any(|&t| c[t] > 1) as i32,
        _ => {}
    }
    b
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Bagi, Giliran, Klaim, Hasil, Selesai }
#[derive(Clone, Default, Debug)]
struct Hak { menang: bool, pung: bool, kong: bool, chow: Vec<U> }
impl Hak { fn ada(&self) -> bool { self.menang || self.pung || self.kong || !self.chow.is_empty() } }
#[derive(Clone, Copy, PartialEq, Debug)]
enum Jawab { Lewat, Menang, Pung, Kong, Chow(U) }
struct Klaim { dari: usize, t: U, rampok: bool, hak: [Hak; 4], jawab: [Option<Jawab>; 4] }

pub struct Mahyong {
    ps: Vec<P>,
    bot: [bool; 4],
    pts: [i64; 4],
    /// jumlah ronde angin; 0 = satu tangan saja
    ronde_max: usize,
    min: u32,
    detik: u64,
    bantu: bool,
    ronde: usize,
    bandar: usize,
    lanjut: u32,
    no: u32,
    tembok: std::collections::VecDeque<U>,
    /// ubin yang sudah diambil dari ekor (pengganti bunga & kong), supaya klien tahu ujung mana yang berkurang
    ekor: u8,
    dadu: [u8; 3],
    tangan: [Vec<U>; 4],
    baru: Option<U>,
    melds: [Vec<Meld>; 4],
    bunga: [Vec<U>; 4],
    buang: [Vec<U>; 4],
    /// kong berturut-turut yang ubin penggantinya baru saja diambil
    ganti: u8,
    gerak: u32,
    ph: Ph,
    cur: usize,
    klaim: Option<Klaim>,
    until: Option<Instant>,
    total: u64,
    aktif: [bool; 4],
    diam: [u8; 4],
    siap: [bool; 4],
    aksi: Value,
    n_aksi: u32,
    hasil: Value,
    log: Vec<Value>,
}

impl Mahyong {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let bots: Vec<u64> = s["bot_ids"].as_array().map(|a| a.iter().filter_map(Value::as_u64).collect()).unwrap_or_default();
        let mut bot = [false; 4];
        for (i, p) in ps.iter().enumerate().take(4) { bot[i] = bots.contains(&(p.id as u64)); }
        let mut g = Mahyong {
            bot, ps, pts: [MODAL; 4],
            ronde_max: match s["panjang"].as_str() { Some("satu") => 0, Some("dua") => 2, Some("penuh") => 4, _ => 1 },
            min: s["min"].as_str().and_then(|x| x.parse().ok()).unwrap_or(1u32).min(3),
            detik: num(s, "waktu", 20, 5, 60),
            bantu: s["bantu"].as_str() != Some("0"),
            ronde: 0, bandar: 0, lanjut: 0, no: 0, tembok: Default::default(), ekor: 0, dadu: [1; 3], tangan: Default::default(), baru: None,
            melds: Default::default(), bunga: Default::default(), buang: Default::default(), ganti: 0, gerak: 0, ph: Ph::Bagi, cur: 0, klaim: None,
            until: None, total: 0, aktif: [true; 4], diam: [0; 4], siap: [false; 4], aksi: Value::Null, n_aksi: 0, hasil: Value::Null, log: vec![],
        };
        let mut w: Vec<U> = (0..34u8).flat_map(|t| [t; 4]).chain(34..42).collect();
        fastrand::shuffle(&mut w);
        g.mulai(w);
        g
    }
    fn mulai(&mut self, tembok: Vec<U>) {
        self.no += 1;
        self.tembok = tembok.into();
        self.ekor = 0;
        self.dadu = std::array::from_fn(|_| fastrand::u8(1..=6));
        for i in 0..4 { self.tangan[i].clear(); self.melds[i].clear(); self.bunga[i].clear(); self.buang[i].clear(); }
        (self.baru, self.ganti, self.gerak, self.klaim, self.siap, self.hasil, self.aksi) = (None, 0, 0, None, [false; 4], Value::Null, Value::Null);
        for k in 0..53 { let i = (self.bandar + k) % 4; let t = self.tembok.pop_front().unwrap(); self.tangan[i].push(t); }
        // bunga ditukar urut giliran dari bandar, sampai tidak ada bunga di tangan
        for k in 0..4 {
            let i = (self.bandar + k) % 4;
            while let Some(p) = self.tangan[i].iter().position(|&t| t >= 34) {
                let f = self.tangan[i].remove(p);
                self.bunga[i].push(f);
                let t = self.tembok.pop_back().unwrap();
                self.ekor += 1;
                self.tangan[i].push(t);
            }
            if k == 0 { self.baru = self.tangan[i].last().copied(); }
            self.tangan[i].sort_unstable();
        }
        self.cur = self.bandar;
        self.fase(Ph::Bagi, BAGI_MS);
    }
    fn fase(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn seru(&mut self, i: usize, k: &str, t: U) { self.n_aksi += 1; self.aksi = json!({"n": self.n_aksi, "s": i, "k": k, "t": t}); }
    fn angin(&self, i: usize) -> usize { (i + 4 - self.bandar) % 4 }
    /// waktu berpikir; yang terputus atau berkali-kali diam tidak menahan meja
    fn jatah(&self, i: usize, ms: u64) -> u64 { if !self.aktif[i] { 1200 } else if self.diam[i] >= 2 { ms.min(4000) } else { ms } }
    fn giliran(&mut self) { let ms = self.jatah(self.cur, self.detik * 1000); self.fase(Ph::Giliran, ms); }

    fn cek(&self, i: usize, t: U, cara: Cara) -> Option<(u32, Vec<(&'static str, u32)>)> {
        let mut c = hitung(&self.tangan[i]);
        if !cara.sendiri { c[t as usize] += 1; }
        nilai(&c, &self.melds[i], &self.bunga[i], t, self.angin(i), self.ronde, cara)
    }
    fn cara_ambil(&self) -> Cara {
        Cara { sendiri: true, akhir: self.tembok.is_empty(), ganti: self.ganti, rampok: false, awal: self.gerak == 0 && self.melds[self.cur].is_empty() }
    }
    fn cara_buang(&self, i: usize, dari: usize, rampok: bool) -> Cara {
        Cara { sendiri: false, akhir: self.tembok.is_empty() && !rampok, ganti: 0, rampok, awal: !rampok && self.gerak == 1 && dari == self.bandar && self.melds[i].is_empty() && self.melds[dari].is_empty() }
    }

    fn ambil(&mut self, i: usize, ekor: bool) {
        self.cur = i;
        let mut ekor = ekor;
        loop {
            let Some(t) = (if ekor { self.tembok.pop_back() } else { self.tembok.pop_front() }) else { return self.seri() };
            self.ekor += ekor as u8;
            if t < 34 {
                self.tangan[i].push(t);
                self.tangan[i].sort_unstable();
                self.baru = Some(t);
                return self.giliran();
            }
            self.bunga[i].push(t);
            self.seru(i, "bunga", t);
            ekor = true;
        }
    }
    fn lepas(&mut self, i: usize, t: U, n: usize) { for _ in 0..n { let p = self.tangan[i].iter().position(|&x| x == t).unwrap(); self.tangan[i].remove(p); } }
    fn buang(&mut self, t: U) {
        let i = self.cur;
        self.lepas(i, t, 1);
        self.buang[i].push(t);
        (self.baru, self.ganti) = (None, 0);
        self.gerak += 1;
        if !self.tawarkan(i, t, false) { self.ambil((i + 1) % 4, false); }
    }
    /// buka kesempatan klaim; false kalau tidak ada yang bisa mengklaim
    fn tawarkan(&mut self, dari: usize, t: U, rampok: bool) -> bool {
        let mut hak: [Hak; 4] = Default::default();
        for i in 0..4 {
            if i == dari { continue; }
            let c = hitung(&self.tangan[i]);
            hak[i].menang = self.cek(i, t, self.cara_buang(i, dari, rampok)).is_some_and(|x| x.0 >= self.min);
            // buangan sesudah ubin tembok habis hanya boleh dipakai untuk menang
            if rampok || self.tembok.is_empty() { continue; }
            let n = t as usize;
            hak[i].pung = c[n] >= 2;
            hak[i].kong = c[n] >= 3;
            if i == (dari + 1) % 4 && n < 27 {
                for a in n.saturating_sub(2)..=n {
                    if a / 9 == n / 9 && a % 9 < 7 && (a..a + 3).all(|k| k == n || c[k] > 0) { hak[i].chow.push(a as U); }
                }
            }
        }
        if !hak.iter().any(Hak::ada) { return false; }
        let ms = (0..4).filter(|&i| hak[i].ada()).map(|i| self.jatah(i, KLAIM_MS)).max().unwrap();
        self.klaim = Some(Klaim { dari, t, rampok, hak, jawab: [None; 4] });
        self.fase(Ph::Klaim, ms);
        true
    }
    /// putuskan klaim begitu jawaban yang tersisa tidak bisa lagi mengalahkan yang terbaik
    fn putus(&mut self, paksa: bool) {
        let Some(k) = &self.klaim else { return };
        let dekat = |i: usize| 4 - (i + 4 - k.dari) as i32 % 4;
        let kuat = |i: usize, j: Jawab| match j { Jawab::Lewat => 0, Jawab::Menang => 100 + dekat(i), Jawab::Pung | Jawab::Kong => 50, Jawab::Chow(_) => 10 };
        let best = (0..4).filter_map(|i| k.jawab[i].map(|j| (kuat(i, j), i, j))).max_by_key(|x| x.0).filter(|x| x.0 > 0);
        if !paksa {
            let bisa = (0..4).filter(|&i| k.hak[i].ada() && k.jawab[i].is_none())
                .map(|i| if k.hak[i].menang { 100 + dekat(i) } else if k.hak[i].pung { 50 } else { 10 }).max().unwrap_or(0);
            if bisa > best.map_or(0, |b| b.0) { return; }
        }
        let k = self.klaim.take().unwrap();
        let Some((_, i, j)) = best else {
            if k.rampok { self.ganti += 1; self.ambil(k.dari, true); } else { self.ambil((k.dari + 1) % 4, false); }
            return;
        };
        if j == Jawab::Menang { return self.menang(i, Some(k.dari), k.t, k.rampok); }
        self.buang[k.dari].pop();
        self.cur = i;
        self.baru = None;
        match j {
            Jawab::Chow(a) => {
                for x in a..a + 3 { if x != k.t { self.lepas(i, x, 1); } }
                self.melds[i].push(Meld { k: Jenis::Chow, t: a, buka: true, dari: k.dari });
                self.seru(i, "chow", k.t);
                self.giliran();
            }
            Jawab::Pung => {
                self.lepas(i, k.t, 2);
                self.melds[i].push(Meld { k: Jenis::Pung, t: k.t, buka: true, dari: k.dari });
                self.seru(i, "pung", k.t);
                self.giliran();
            }
            _ => {
                self.lepas(i, k.t, 3);
                self.melds[i].push(Meld { k: Jenis::Kong, t: k.t, buka: true, dari: k.dari });
                self.seru(i, "kong", k.t);
                self.ganti = 1;
                self.ambil(i, true);
            }
        }
    }
    /// kong yang boleh diumumkan di giliran sendiri (sesudah mengambil ubin)
    fn kong_sendiri(&self) -> Vec<U> {
        if self.baru.is_none() || self.tembok.is_empty() { return vec![]; }
        let c = hitung(&self.tangan[self.cur]);
        (0..34u8).filter(|&t| c[t as usize] == 4 || c[t as usize] > 0 && self.melds[self.cur].iter().any(|m| m.k == Jenis::Pung && m.t == t)).collect()
    }
    fn kong(&mut self, t: U) {
        let i = self.cur;
        self.gerak += 1;
        self.baru = None;
        self.seru(i, "kong", t);
        if hitung(&self.tangan[i])[t as usize] == 4 {
            self.lepas(i, t, 4);
            self.melds[i].push(Meld { k: Jenis::Kong, t, buka: false, dari: i });
        } else {
            self.lepas(i, t, 1);
            self.melds[i].iter_mut().find(|m| m.k == Jenis::Pung && m.t == t).unwrap().k = Jenis::Kong;
            if self.tawarkan(i, t, true) { return; }
        }
        self.ganti += 1;
        self.ambil(i, true);
    }
    fn menang(&mut self, i: usize, dari: Option<usize>, t: U, rampok: bool) {
        let cara = match dari { None => self.cara_ambil(), Some(d) => self.cara_buang(i, d, rampok) };
        let (fan, pola) = self.cek(i, t, cara).unwrap();
        let p = TABEL[fan as usize];
        let mut d = [0i64; 4];
        match dari {
            Some(x) => { d[x] = -p; d[i] = p; }
            None => for j in 0..4 { if j != i { d[j] = -(p / 2).max(1); d[i] -= d[j]; } },
        }
        if let Some(x) = dari {
            // ubin kemenangan pindah ke tangan pemenang; kong yang dirampok kembali jadi pung
            if rampok { self.melds[x].iter_mut().find(|m| m.k == Jenis::Kong && m.t == t && m.buka).unwrap().k = Jenis::Pung; } else { self.buang[x].pop(); }
            self.tangan[i].push(t);
            self.tangan[i].sort_unstable();
        }
        self.cur = i;
        self.baru = Some(t);
        self.seru(i, "menang", t);
        self.tutup(json!({"menang": i, "dari": dari, "t": t, "fan": fan, "poin": p, "pola": pola}), d);
    }
    fn seri(&mut self) { self.baru = None; self.tutup(json!({"menang": null}), [0; 4]); }
    fn tutup(&mut self, mut h: Value, d: [i64; 4]) {
        for i in 0..4 { self.pts[i] += d[i]; }
        h["delta"] = json!(d);
        h["ronde"] = json!(self.nama_ronde());
        self.log.push(json!({"ronde": h["ronde"], "menang": h["menang"], "dari": h["dari"], "fan": h["fan"], "delta": d}));
        self.hasil = h;
        self.fase(Ph::Hasil, HASIL_MS);
    }
    fn nama_ronde(&self) -> String { format!("{} {}", NAMA_ANGIN[self.ronde], self.bandar + 1) }
    /// tangan berikutnya: bandar bertahan kalau menang atau seri
    fn berikut(&mut self) {
        let m = self.hasil["menang"].as_u64().map(|x| x as usize);
        if self.ronde_max == 0 { return self.selesai(); }
        if m.is_none() || m == Some(self.bandar) { self.lanjut += 1; } else {
            self.lanjut = 0;
            self.bandar = (self.bandar + 1) % 4;
            if self.bandar == 0 {
                if self.ronde + 1 == self.ronde_max { self.bandar = 3; return self.selesai(); }
                self.ronde += 1;
            }
        }
        let mut w: Vec<U> = (0..34u8).flat_map(|t| [t; 4]).chain(34..42).collect();
        fastrand::shuffle(&mut w);
        self.mulai(w);
    }
    fn selesai(&mut self) { self.ph = Ph::Selesai; self.until = None; self.total = 0; }
    fn cek_siap(&mut self) -> bool {
        let ok = (0..4).all(|i| self.siap[i] || self.bot[i] || !self.aktif[i]);
        if ok { self.berikut(); }
        ok
    }

    /// ubin yang belum kelihatan dari kursi i (untuk hitungan "sisa" dan bot)
    fn sisa(&self, i: usize) -> [u8; 34] {
        let mut s = [4u8; 34];
        let mut lihat = |t: U| s[t as usize] = s[t as usize].saturating_sub(1);
        self.tangan[i].iter().for_each(|&t| lihat(t));
        for j in 0..4 {
            self.buang[j].iter().for_each(|&t| lihat(t));
            // kong tertutup lawan ditaruh telungkup, tapi keempat ubinnya pasti sama; pemain lain tidak tahu yang mana
            for m in &self.melds[j] { if m.buka || j == i { m.ubin().into_iter().for_each(&mut lihat); } }
        }
        s
    }
    /// ubin yang membuat tangan `h` menang: [ubin, sisa, faan kalau dari buangan]
    fn tunggu(&self, i: usize, c: &[u8; 34], sisa: &[u8; 34]) -> Vec<(U, u8, u32)> {
        let cara = Cara::default();
        (0..34).filter(|&t| c[t] < 4).filter_map(|t| {
            let mut c = *c;
            c[t] += 1;
            nilai(&c, &self.melds[i], &self.bunga[i], t as U, self.angin(i), self.ronde, cara).map(|x| (t as U, sisa[t], x.0))
        }).collect()
    }

    // ---------- bot ----------
    /// biaya posisi (makin kecil makin baik) untuk rencana terbaik; faan yang kurang dari minimum menambah biaya
    fn biaya(&self, i: usize, c: &[u8; 34], melds: &[Meld]) -> (f64, Rencana) {
        let tutup = melds.iter().all(|m| !m.buka) as u32;
        let fb = if self.bunga[i].is_empty() { 1 } else { self.bunga[i].iter().filter(|&&t| (t - 34) as usize % 4 == self.angin(i)).count() as u32 };
        let harga = |t: usize| (t >= 31) as u32 + (t == 27 + self.angin(i)) as u32 + (t == 27 + self.ronde) as u32;
        let hon: u32 = (27..34).map(|t| if c[t] >= 3 || melds.iter().any(|m| m.t as usize == t) { harga(t) } else { 0 }).sum();
        RENCANA.iter().map(|&r| {
            let f = match r { Rencana::Umum => hon + tutup, Rencana::Warna(_) => 3 + hon + tutup, Rencana::Pung => 3 + hon + tutup, Rencana::Tujuh => 4, Rencana::Yatim => 10 } + fb;
            // yatim & tujuh pasang jarang berhasil: hanya dikejar kalau sudah dekat
            let rugi = match r { Rencana::Yatim => 1.2, Rencana::Tujuh => 0.6, Rencana::Pung => 0.4, _ => 0.0 };
            (jarak(c, melds, r) as f64 + rugi + 1.6 * self.min.saturating_sub(f) as f64 - 0.08 * f.min(6) as f64, r)
        }).min_by(|a, b| a.0.total_cmp(&b.0)).unwrap()
    }
    fn pilih_buang(&self, i: usize, c: &[u8; 34], melds: &[Meld], level: u8) -> (f64, U) {
        let sisa = self.sisa(i);
        let bahaya = level >= 3 && (self.tembok.len() < 30 || (0..4).any(|j| j != i && self.melds[j].iter().filter(|m| m.buka).count() >= 3));
        let mut best = (f64::MAX, 0);
        for t in 0..34 {
            if c[t] == 0 { continue; }
            let mut d = *c;
            d[t] -= 1;
            let (b, r) = self.biaya(i, &d, melds);
            let j0 = jarak(&d, melds, r);
            let mut maju = 0u32;
            for w in 0..34 {
                if sisa[w] == 0 || d[w] == 4 { continue; }
                d[w] += 1;
                if jarak(&d, melds, r) < j0 { maju += sisa[w] as u32; }
                d[w] -= 1;
            }
            let mut v = b - maju as f64 * 0.012;
            // ubin yang masih banyak belum kelihatan lebih berisiko dibuang di akhir; kalau tangan sendiri jauh, bertahan
            if bahaya && j0 > 0 { v += sisa[t] as f64 * if j0 >= 2 { 0.5 } else { 0.12 }; }
            if level == 1 { v += fastrand::f64() * 1.6; }
            if v < best.0 { best = (v, t as U); }
        }
        best
    }
    fn bot_klaim(&self, i: usize, h: &Hak, t: U, level: u8) -> Value {
        if h.menang { return json!({"a": "menang"}); }
        let c = hitung(&self.tangan[i]);
        let kini = self.biaya(i, &c, &self.melds[i]).0 - 0.05 - if level == 1 { fastrand::f64() * 0.8 - 0.8 } else { 0.0 };
        let mut best = (kini, json!({"a": "lewat"}));
        let mut coba = |k: Jenis, a: U, pakai: &[U], v: Value| {
            let mut d = c;
            for &x in pakai { d[x as usize] -= 1; }
            let mut m = self.melds[i].clone();
            m.push(Meld { k, t: a, buka: true, dari: i });
            let b = if k == Jenis::Kong { self.biaya(i, &d, &m).0 } else {
                (0..34).filter(|&x| d[x] > 0).map(|x| { let mut e = d; e[x] -= 1; self.biaya(i, &e, &m).0 }).fold(f64::MAX, f64::min)
            };
            if b < best.0 { best = (b, v); }
        };
        if h.pung { coba(Jenis::Pung, t, &[t, t], json!({"a": "pung"})); }
        if h.kong { coba(Jenis::Kong, t, &[t, t, t], json!({"a": "kong"})); }
        for &a in &h.chow { let p: Vec<U> = (a..a + 3).filter(|&x| x != t).collect(); coba(Jenis::Chow, a, &p, json!({"a": "chow", "u": a})); }
        best.1
    }
    fn kursi(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }

    fn jalan(&mut self, i: usize, a: &Value) -> bool {
        let t = a["u"].as_u64().filter(|&t| t < 34).map(|t| t as U);
        match (self.ph, a["a"].as_str().unwrap_or("")) {
            (Ph::Giliran, k) if i == self.cur => match (k, t) {
                ("buang", Some(t)) if self.tangan[i].contains(&t) => self.buang(t),
                ("kong", Some(t)) if self.kong_sendiri().contains(&t) => self.kong(t),
                ("menang", _) => {
                    let Some(b) = self.baru else { return false };
                    if self.cek(i, b, self.cara_ambil()).is_none_or(|x| x.0 < self.min) { return false; }
                    self.menang(i, None, b, false);
                }
                _ => return false,
            },
            (Ph::Klaim, k) => {
                let q = self.klaim.as_mut().unwrap();
                let h = &q.hak[i];
                if !h.ada() || q.jawab[i].is_some() { return false; }
                q.jawab[i] = Some(match k {
                    "lewat" => Jawab::Lewat,
                    "menang" if h.menang => Jawab::Menang,
                    "pung" if h.pung => Jawab::Pung,
                    "kong" if h.kong => Jawab::Kong,
                    "chow" if t.is_some_and(|t| h.chow.contains(&t)) => Jawab::Chow(t.unwrap()),
                    _ => return false,
                });
                self.putus(false);
            }
            (Ph::Hasil, "lanjut") if !self.siap[i] => { self.siap[i] = true; self.cek_siap(); }
            _ => return false,
        }
        true
    }
}

impl Game for Mahyong {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.kursi(from) else { return false };
        let ok = self.jalan(i, a);
        if ok { self.diam[i] = 0; }
        ok
    }
    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Bagi => self.giliran(),
            Ph::Giliran => {
                let i = self.cur;
                self.diam[i] = self.diam[i].saturating_add(1);
                let t = self.baru.unwrap_or_else(|| self.pilih_buang(i, &hitung(&self.tangan[i]), &self.melds[i], 2).1);
                self.buang(t);
            }
            Ph::Klaim => {
                if let Some(k) = &self.klaim { for i in 0..4 { if k.hak[i].ada() && k.jawab[i].is_none() { self.diam[i] = self.diam[i].saturating_add(1); } } }
                self.putus(true);
            }
            Ph::Hasil => self.berikut(),
            Ph::Selesai => {}
        }
    }
    fn deadline(&self) -> Option<Instant> { self.until }
    fn online(&mut self, id: u32, on: bool) {
        let Some(i) = self.kursi(id) else { return };
        (self.aktif[i], self.diam[i]) = (on, 0);
        if on { return; }
        // yang keluar tidak menahan meja: waktunya dipendekkan sekarang juga
        let tunggu = match self.ph {
            Ph::Giliran => self.cur == i,
            Ph::Klaim => self.klaim.as_ref().is_some_and(|k| k.hak[i].ada() && k.jawab[i].is_none() && (0..4).all(|j| j == i || !k.hak[j].ada() || k.jawab[j].is_some())),
            Ph::Hasil => { self.cek_siap(); false }
            _ => false,
        };
        if tunggu && left(self.until) > 1200 { self.until = after(1200); }
    }
    fn view(&self, me: u32) -> Value {
        let saya = self.kursi(me);
        let buka = matches!(self.ph, Ph::Hasil | Ph::Selesai);
        let pemenang = self.hasil["menang"].as_u64().map(|x| x as usize);
        let pemain: Vec<Value> = (0..self.ps.len()).map(|i| {
            let mut p = json!({
                "id": self.ps[i].id, "name": self.ps[i].name, "score": self.pts[i], "angin": self.angin(i), "n": self.tangan[i].len(),
                "melds": self.melds[i].iter().map(|m| {
                    let gelap = !m.buka && saya != Some(i) && !buka;
                    json!({"k": match m.k { Jenis::Chow => "chow", Jenis::Pung => "pung", Jenis::Kong => "kong" }, "t": if gelap { Value::Null } else { json!(m.t) }, "buka": m.buka, "dari": m.dari})
                }).collect::<Vec<_>>(),
                "bunga": self.bunga[i], "buang": self.buang[i], "siap": self.siap[i] || self.bot[i] || !self.aktif[i], "otomatis": !self.aktif[i] || self.diam[i] >= 2,
            });
            // tangan lawan baru dibuka saat hasil (pemenang; kalau seri semua)
            if saya == Some(i) || buka && (pemenang.is_none() || pemenang == Some(i)) { p["tangan"] = json!(self.tangan[i]); }
            p
        }).collect();
        let mut v = json!({
            "phase": match self.ph { Ph::Bagi => "deal", Ph::Giliran => "turn", Ph::Klaim => "claim", Ph::Hasil => "show", Ph::Selesai => "over" },
            "no": self.no, "ronde": self.nama_ronde(), "angin": self.ronde, "bandar": self.bandar, "lanjut": self.lanjut, "sisa": self.tembok.len(), "ekor": self.ekor, "dadu": self.dadu, "min": self.min,
            "cur": if self.ph == Ph::Giliran { json!(self.ps[self.cur].id) } else { Value::Null },
            "giliran": self.cur, "players": pemain, "aksi": self.aksi, "hasil": self.hasil, "log": self.log,
            "terakhir": self.klaim.as_ref().map(|k| json!({"s": k.dari, "t": k.t, "rampok": k.rampok})),
            "left_ms": left(self.until), "total_ms": self.total,
        });
        let Some(i) = saya else { return v };
        let sisa = self.sisa(i);
        let c = hitung(&self.tangan[i]);
        let jt = |l: Vec<(U, u8, u32)>| json!(l.iter().map(|x| json!([x.0, x.1, x.2])).collect::<Vec<_>>());
        if self.ph == Ph::Giliran && self.cur == i {
            v["baru"] = json!(self.baru);
            let m = self.baru.and_then(|b| self.cek(i, b, self.cara_ambil()));
            v["hak"] = json!({"buang": true, "kong": self.kong_sendiri(), "menang": m.as_ref().is_some_and(|x| x.0 >= self.min)});
            if let Some(x) = m { v["lengkap"] = json!(x.0); }
            if self.bantu {
                // ubin mana yang kalau dibuang membuat tangan siap, dan menunggu apa
                let mut o = serde_json::Map::new();
                for t in 0..34 { if c[t] > 0 { let mut d = c; d[t] -= 1; let l = self.tunggu(i, &d, &sisa); if !l.is_empty() { o.insert(t.to_string(), jt(l)); } } }
                v["siap"] = json!(o);
            }
        } else if self.ph != Ph::Bagi && !buka {
            if let Some(k) = self.klaim.as_ref().filter(|k| k.hak[i].ada() && k.jawab[i].is_none()) {
                v["hak"] = json!({"menang": k.hak[i].menang, "pung": k.hak[i].pung, "kong": if k.hak[i].kong { vec![k.t] } else { vec![] }, "chow": k.hak[i].chow});
            }
            if let Some(k) = self.klaim.as_ref().filter(|k| k.dari != i) { if let Some(x) = self.cek(i, k.t, self.cara_buang(i, k.dari, k.rampok)) { v["lengkap"] = json!(x.0); } }
            if self.bantu { v["tunggu"] = jt(self.tunggu(i, &c, &sisa)); }
        }
        v
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Selesai).then(|| json!({"scores": scores(&self.ps, &self.pts)}))
    }
    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.kursi(id)?;
        match self.ph {
            Ph::Giliran if self.cur == i => {
                if self.baru.is_some_and(|b| self.cek(i, b, self.cara_ambil()).is_some_and(|x| x.0 >= self.min)) { return Some(json!({"a": "menang"})); }
                let c = hitung(&self.tangan[i]);
                let (b, t) = self.pilih_buang(i, &c, &self.melds[i], level);
                for k in self.kong_sendiri() {
                    let mut d = c;
                    let mut m = self.melds[i].clone();
                    if d[k as usize] == 4 { m.push(Meld { k: Jenis::Kong, t: k, buka: false, dari: i }); }
                    d[k as usize] = 0;
                    if self.biaya(i, &d, &m).0 <= b + 0.35 { return Some(json!({"a": "kong", "u": k})); }
                }
                Some(json!({"a": "buang", "u": t}))
            }
            Ph::Klaim => {
                let k = self.klaim.as_ref()?;
                (k.hak[i].ada() && k.jawab[i].is_none()).then(|| self.bot_klaim(i, &k.hak[i], k.t, level))
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod t {
    use super::*;
    /// "123m 55z": m wan, p bulatan, s bambu, z = 1-4 angin T S B U, 5-7 naga merah hijau putih
    fn u(s: &str) -> Vec<U> {
        s.split_whitespace().flat_map(|g| {
            let a = match g.chars().last().unwrap() { 'm' => 0, 'p' => 9, 's' => 18, _ => 27 };
            g[..g.len() - 1].bytes().map(move |b| a + b - b'1').collect::<Vec<_>>()
        }).collect()
    }
    fn m(k: Jenis, s: &str, buka: bool) -> Meld { Meld { k, t: u(s)[0], buka, dari: 1 } }
    const S: Cara = Cara { sendiri: true, akhir: false, ganti: 0, rampok: false, awal: false };
    const B: Cara = Cara { sendiri: false, akhir: false, ganti: 0, rampok: false, awal: false };
    /// kursi Selatan di ronde Timur, satu bunga bukan milik sendiri (jadi bunga = 0 faan)
    fn f(h: &str, md: &[Meld], w: &str, c: Cara) -> Option<u32> { nilai(&hitung(&u(h)), md, &[36], u(w)[0], 1, 0, c).map(|x| x.0) }

    #[test]
    fn nilai_tangan() {
        use Jenis::*;
        let ch = || vec![m(Chow, "1p", true)];
        let cek = |h: &str, md: &[Meld], w: &str, c: Cara, n: u32| assert_eq!(f(h, md, w, c), Some(n), "{h} {md:?} {:?}", nilai(&hitung(&u(h)), md, &[36], u(w)[0], 1, 0, c));
        cek("234m 567s 888s 33z", &ch(), "8s", B, 0); // tangan ayam
        cek("234m 567s 678p 33z", &ch(), "8p", B, 1); // semua chow
        cek("234m 567s 678p 123p 33z", &[], "8p", B, 2); // + tertutup
        cek("234m 567s 678p 123p 33z", &[], "8p", S, 3); // + ambil sendiri
        cek("222m 555s 888p 33z", &[m(Pung, "9p", true)], "8p", B, 3); // semua pung
        cek("234m 678m 222z 33z", &[m(Chow, "1m", true)], "8m", B, 4); // campur 3 + angin kursi 1
        cek("234m 678m 111z 33z", &[m(Chow, "1m", true)], "8m", B, 4); // campur 3 + angin ronde 1
        cek("234m 678m 999m 55m", &[m(Chow, "1m", true)], "8m", B, 7); // murni
        cek("234m 678p 555z 33s", &[m(Pung, "6z", true)], "8p", B, 2); // dua pung naga
        cek("234m 555z 77z 678p", &[m(Pung, "6z", true)], "8p", B, 5); // tiga naga kecil, pung naga tidak dihitung lagi
        cek("234m 555z 777z 33p", &[m(Pung, "6z", true)], "4m", B, 8); // tiga naga besar
        cek("111z 222z 333z 44z 234m", &[], "4m", B, 10); // 6 + campur 3 + kursi 1 + ronde 1 + tertutup 1, mentok 10
        cek("111z 222z 333z 444z 55m", &[], "5m", B, 10);
        cek("19m 19p 19s 1234567z 1m", &[], "1m", B, 10);
        cek("1112345678999m 5m", &[], "5m", B, 10);
        cek("111m 999m 111p 999s 11s", &[], "1s", B, 10);
        cek("111m 999p 555z 666z 11s", &[], "1s", B, 10); // empat pung tertutup: ubin menang di pasangan
        cek("111m 999p 555z 666z 11s", &[], "1m", B, 7); // buangan melengkapi pung: 3 + ujung 1 + naga 2 + tertutup 1
        cek("1122m 3344p 5566s 77z", &[], "7z", B, 4);
        cek("1122334455667m 7m", &[], "7m", B, 11.min(BATAS)); // tujuh pasang murni
        cek("11m 99m 11p 99p 11s 1122z", &[], "2z", B, 5); // + ujung & kehormatan
        // pemecahan terbaik: 111222333 lebih tinggi sebagai tiga pung
        cek("111222333m 555z 44z", &[], "4z", B, 10);
        cek("111222333m 555z 44z", &[], "3m", B, 3 + 3 + 1 + 1);
        cek("55z 234m 678p", &[m(Kong, "2p", true), m(Kong, "3p", true)], "8p", Cara { sendiri: true, ganti: 1, ..B }, 2);
        cek("55z", &[m(Kong, "2p", true), m(Kong, "3p", true), m(Kong, "4p", false), m(Kong, "5s", true)], "5z", B, 10);
        assert_eq!(f("234m 567s 678p 34z", &ch(), "4z", B), None);
        assert_eq!(f("1122m 3344p 5566s 67z", &[], "7z", B), None);
        // bunga: tanpa bunga 1; milik sendiri 1; lengkap empat 2 dan tidak ditumpuk
        let b = |fl: &[U]| nilai(&hitung(&u("234m 567s 888s 33z")), &ch(), fl, 25, 1, 0, B).unwrap().0;
        assert_eq!((b(&[]), b(&[35]), b(&[35, 39]), b(&[34, 35, 36, 37]), b(&[34])), (1, 1, 2, 2, 0));
        // tangan surga & bumi
        assert_eq!(f("234m 567s 888s 33z 123p", &[], "3z", Cara { sendiri: true, awal: true, ..B }), Some(10));
    }
    #[test]
    fn jarak_ke_siap() {
        let j = |s: &str, r| jarak(&hitung(&u(s)), &[], r);
        assert_eq!(j("123m 456p 789s 11z 55z", Rencana::Umum), 0);
        assert_eq!(j("123m 456p 789s 1155z 3m", Rencana::Umum), 0);
        assert_eq!(j("123m 456p 789s 111z 55z", Rencana::Umum), -1);
        assert_eq!(j("147m 258p 369s 1234z", Rencana::Umum), 8);
        assert_eq!(j("1122m 3344p 5566s 7z", Rencana::Tujuh), 0);
        assert_eq!(j("19m 19p 19s 1234567z", Rencana::Yatim), 0);
        assert_eq!(j("111m 222p 33s 44s 555z", Rencana::Pung), 0);
    }

    fn meja(s: Value) -> Mahyong {
        let mut g = Mahyong::new((1..=4).map(|id| P { id, name: format!("p{id}") }).collect(), &s);
        g.tick(&mut vec![]);
        g
    }
    fn tata(g: &mut Mahyong, h: [&str; 4]) {
        for i in 0..4 { g.tangan[i] = u(h[i]); g.tangan[i].sort_unstable(); g.melds[i].clear(); g.bunga[i] = vec![34 + ((g.angin(i) + 1) % 4) as U]; g.buang[i].clear(); }
        g.baru = g.tangan[g.cur].last().copied();
        g.gerak = 9;
    }
    fn semua(g: &Mahyong) -> usize { g.tembok.len() + (0..4).map(|i| g.tangan[i].len() + g.bunga[i].len() + g.buang[i].len() + g.melds[i].iter().map(|m| m.ubin().len()).sum::<usize>()).sum::<usize>() }
    fn main(g: &mut Mahyong, i: usize, a: Value) -> bool { g.action(i as u32 + 1, false, &a, &mut vec![]) }

    #[test]
    fn urutan_klaim() {
        let isi = ["5m 19p 19s 1234567z 1m", "46m 159p 159s 12345z", "55m 147p 147s 12345z", "46m 555p 222s 111z 99s"];
        // chow hanya untuk pemain berikutnya, dan pung mengalahkannya
        let mut g = meja(json!({"min": "0"}));
        tata(&mut g, isi);
        assert!(main(&mut g, 0, json!({"a": "buang", "u": 4})));
        assert_eq!(g.ph, Ph::Klaim);
        assert!(!main(&mut g, 3, json!({"a": "chow", "u": 3})), "bukan pemain berikutnya");
        assert!(main(&mut g, 1, json!({"a": "chow", "u": 3})));
        assert_eq!(g.ph, Ph::Klaim, "menunggu pemain yang bisa pung / menang");
        assert!(main(&mut g, 2, json!({"a": "pung"})));
        assert_eq!(g.ph, Ph::Klaim, "kursi 3 masih bisa menang");
        assert!(main(&mut g, 3, json!({"a": "lewat"})));
        assert_eq!((g.ph, g.cur, g.melds[2].len(), g.melds[1].len(), g.buang[0].len()), (Ph::Giliran, 2, 1, 0, 0));
        assert!(g.view(3)["hak"]["kong"].as_array().unwrap().is_empty(), "sesudah pung wajib membuang");
        // menang mengalahkan segalanya dan langsung diputus
        let mut g = meja(json!({"min": "0"}));
        tata(&mut g, isi);
        main(&mut g, 0, json!({"a": "buang", "u": 4}));
        assert!(main(&mut g, 3, json!({"a": "menang"})));
        assert_eq!(g.ph, Ph::Hasil);
        assert_eq!(g.pts.iter().sum::<i64>(), 4 * MODAL);
        assert!(g.pts[0] < MODAL && g.pts[1] == MODAL && g.pts[2] == MODAL, "hanya pembuang yang membayar");
        // dua orang bisa menang: yang gilirannya lebih dekat
        let mut g = meja(json!({"min": "0"}));
        tata(&mut g, [isi[0], isi[3], isi[2], isi[3]]);
        main(&mut g, 0, json!({"a": "buang", "u": 4}));
        main(&mut g, 3, json!({"a": "menang"}));
        assert_eq!(g.ph, Ph::Klaim, "kursi 1 lebih berhak");
        main(&mut g, 1, json!({"a": "menang"}));
        assert_eq!(g.hasil["menang"], 1);
        // faan kurang dari minimum: tidak boleh menang, tapi diberi tahu
        let mut g = meja(json!({"min": "3"}));
        tata(&mut g, [isi[0], isi[1], isi[2], "46m 123p 222s 789s 99p"]);
        main(&mut g, 0, json!({"a": "buang", "u": 4}));
        assert!(!main(&mut g, 3, json!({"a": "menang"})));
        assert_eq!(g.view(4)["lengkap"], 1, "tertutup saja");
        // waktu habis: klaim yang sudah masuk tetap dipakai
        main(&mut g, 1, json!({"a": "chow", "u": 3}));
        g.tick(&mut vec![]);
        assert_eq!((g.ph, g.cur, g.melds[1].len()), (Ph::Giliran, 1, 1));
    }
    #[test]
    fn kong_dan_rampok() {
        let mut g = meja(json!({"min": "0"}));
        tata(&mut g, ["1111m 19p 19s 123456z", "159m 159p 159s 1234z", "23m 456p 789s 11z 222z", "159m 159p 159s 1234z"]);
        g.tembok.push_back(5);
        let n = g.tembok.len();
        assert!(main(&mut g, 0, json!({"a": "kong", "u": 0})));
        assert_eq!((g.tembok.len(), g.tangan[0].len(), g.baru, g.ganti), (n - 1, 11, Some(5), 1), "pengganti dari ekor");
        assert_eq!(g.view(2)["players"][0]["melds"][0]["t"], Value::Null, "kong tertutup dirahasiakan");
        assert_eq!(g.view(1)["players"][0]["melds"][0]["t"], 0);
        // kong tambahan bisa dirampok
        tata(&mut g, ["1m 19p 19s 123456z", "159m 159p 159s 1234z", "23m 456p 789s 11z 222z", "159m 159p 159s 1234z"]);
        g.melds[0].push(m(Jenis::Pung, "1m", true));
        g.baru = Some(0);
        assert!(main(&mut g, 0, json!({"a": "kong", "u": 0})));
        assert_eq!(g.ph, Ph::Klaim);
        assert!(!main(&mut g, 1, json!({"a": "chow", "u": 0})), "hanya boleh menang");
        assert!(main(&mut g, 2, json!({"a": "menang"})));
        assert!(g.hasil["pola"].to_string().contains("Merampok kong"));
        assert_eq!((g.melds[0][0].k, g.pts.iter().sum::<i64>()), (Jenis::Pung, 4 * MODAL));
        assert!(g.pts[0] < MODAL && g.pts[1] == MODAL);
    }
    #[test]
    fn ambil_sendiri_bandar_dan_seri() {
        let mut g = meja(json!({"min": "1"}));
        tata(&mut g, ["123m 456p 789s 11z 222z", "159m 159p 159s 1234z", "159m 159p 159s 1234z", "159m 159p 159s 1234z"]);
        g.baru = Some(27);
        assert!(main(&mut g, 0, json!({"a": "menang"})));
        let d = g.hasil["delta"].as_array().unwrap().iter().map(|x| x.as_i64().unwrap()).collect::<Vec<_>>();
        assert_eq!(d, [6, -2, -2, -2], "2 faan = 4 poin, tiap lawan membayar separuh");
        for i in 0..4 { main(&mut g, i, json!({"a": "lanjut"})); }
        assert_eq!((g.bandar, g.lanjut, g.no, g.ph), (0, 1, 2, Ph::Bagi), "bandar menang: bertahan");
        g.tick(&mut vec![]);
        // tembok habis = seri, bandar bertahan
        tata(&mut g, ["19m 19p 19s 1234567z 1m", "159m 159p 159s 1234z", "159m 159p 159s 1234z", "159m 159p 159s 1234z"]);
        g.tembok.clear();
        main(&mut g, 0, json!({"a": "buang", "u": 33}));
        assert_eq!((g.ph, &g.hasil["menang"]), (Ph::Hasil, &Value::Null));
        g.tick(&mut vec![]);
        assert_eq!((g.bandar, g.lanjut), (0, 2));
        // bandar kalah: pindah, dan sesudah kursi terakhir ronde selesai
        for k in 0..4 {
            g.tick(&mut vec![]);
            assert_eq!(g.bandar, k);
            let i = (k + 1) % 4;
            g.menang_paksa(i);
            g.tick(&mut vec![]);
        }
        assert_eq!(g.ph, Ph::Selesai);
        assert!(g.result().is_some());
    }
    impl Mahyong {
        fn menang_paksa(&mut self, i: usize) { self.hasil = json!({"menang": i}); self.ph = Ph::Hasil; }
    }
    #[test]
    fn tidak_bocor() {
        for _ in 0..30 {
            let mut g = meja(json!({}));
            for _ in 0..fastrand::u32(0..80) { langkah(&mut g, 2); }
            for id in [1, 2, 3, 4, 99] {
                let v = g.view(id);
                let buka = matches!(g.ph, Ph::Hasil | Ph::Selesai);
                for p in v["players"].as_array().unwrap() {
                    if p["id"] != id && !buka {
                        assert!(p.get("tangan").is_none());
                        for m in p["melds"].as_array().unwrap() { assert!(m["buka"] == true || m["t"].is_null()); }
                    }
                }
                assert!(v.get("tembok").is_none());
                if g.ph == Ph::Giliran && g.ps[g.cur].id != id { assert!(v.get("baru").is_none() && v.get("hak").is_none() && v.get("siap").is_none()); }
            }
        }
    }
    /// satu langkah: bot yang bisa beraksi, atau waktu habis
    fn langkah(g: &mut Mahyong, level: u8) {
        for id in 1..=4 {
            if let Some(a) = g.bot(id, level) { assert!(g.action(id, false, &a, &mut vec![]), "aksi bot ditolak: {a}"); return; }
        }
        g.tick(&mut vec![]);
    }
    #[test]
    fn bot_main_sampai_selesai() {
        let (mut menang, mut seri, mut fan) = (0, 0, 0u64);
        for ulang in 0..12u32 {
            let min = ["0", "1", "3"][ulang as usize % 3];
            let mut g = Mahyong::new((1..=4).map(|id| P { id, name: format!("p{id}") }).collect(), &json!({"min": min, "panjang": "timur"}));
            let mut n = 0;
            while g.ph != Ph::Selesai {
                langkah(&mut g, 1 + (ulang % 3) as u8);
                assert_eq!(semua(&g), 144, "ubin tidak boleh hilang");
                assert_eq!(g.pts.iter().sum::<i64>(), 4 * MODAL);
                if g.ph == Ph::Giliran { for i in 0..4 { assert_eq!(g.tangan[i].len() + 3 * g.melds[i].len(), if i == g.cur { 14 } else { 13 }); } }
                n += 1;
                assert!(n < 60_000);
            }
            for l in &g.log { if l["menang"].is_null() { seri += 1; } else { menang += 1; fan += l["fan"].as_u64().unwrap(); assert!(l["fan"].as_u64().unwrap() >= min.parse().unwrap()); } }
        }
        println!("menang {menang}, seri {seri}, rata-rata faan {:.1}", fan as f64 / menang as f64);
        assert!(menang > seri, "bot harus lebih sering menang daripada seri: {menang} / {seri}");
    }
    #[test]
    fn terputus_tidak_menahan() {
        let mut g = meja(json!({"waktu": 60}));
        let id = g.ps[g.cur].id;
        g.online(id, false);
        assert!(left(g.until) <= 1200);
        g.tick(&mut vec![]);
        for _ in 0..400 { if matches!(g.ph, Ph::Hasil) { break; } g.tick(&mut vec![]); }
        assert_eq!(g.ph, Ph::Hasil, "tanpa pemain aktif tangan tetap berakhir");
    }
}
