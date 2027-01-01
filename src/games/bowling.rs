//! Bowling 3D: 10 pin dengan hitungan resmi, atau Tantangan Spare (susunan pin sulit, satu lemparan).
//! Tiap pemain punya jalur sendiri, jadi semua bisa melempar bersamaan. Server menghitung satu lemparan sekaligus
//! (bowling_fisika.rs) dan mengirim rekamannya (event "lempar"); skor di view baru berubah setelah pinnya berhenti (`Pend`).
//! Desain bola dan arena hanya tampilan: daftarnya ada di klien (bowlingBola.js, bowlingArena.js).
use super::bowling_fisika::{base64, jalur, simulasi, titik, Hasil, Lempar, LEBAR, PIN1};
use super::*;

const AYUN: u64 = 620; // ancang-ancang sebelum bola lepas (ms)
const AYUN_BOT: u64 = 1100;
const JEDA: u64 = 500;
/// (massa kg, laju tertinggi m/dtk)
const BERAT: [(f64, f64); 3] = [(4.6, 10.0), (6.0, 9.3), (7.25, 8.5)];
/// Tantangan Spare: nomor pin yang tersisa dan bonus kalau semuanya jatuh, dari mudah ke sulit
const SUSUNAN: [(&[u8], u32); 14] = [
    (&[1, 2, 3], 5), (&[3, 6], 5), (&[2, 4, 7], 6), (&[10], 7), (&[7], 7), (&[2, 4, 5, 8], 8), (&[3, 6, 9, 10], 8),
    (&[1, 2, 4, 10], 10), (&[3, 10], 10), (&[2, 7], 10), (&[5, 7], 12), (&[4, 5], 12), (&[6, 7, 10], 16), (&[7, 10], 25),
];

type Pin = Vec<(u8, f64, f64)>;
struct Pend { h: Hasil, mulai: Instant, sampai: Instant, ev: Value }

#[derive(Default)]
struct Orang {
    frames: Vec<Vec<u8>>,
    pin: Pin,
    pend: Option<Pend>,
    sampai: Option<Instant>, // batas waktu melempar
    usai: bool,              // babak ini sudah selesai
    no: u32,
    diam: bool, // lemparan terakhirnya habis waktu: berikutnya tidak ditunggu selama itu
    akhir: Option<(u32, u8, &'static str)>, // (no, pin jatuh, sebutan) lemparan terakhir
    desain: Option<String>,
    berat: usize,
    strike: u32,
    spare: u32,
    bonus: u32,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Main, Jeda, Usai }

pub struct Bowling {
    ps: Vec<P>,
    hidup: Vec<bool>,
    o: Vec<Orang>,
    n: usize, // jumlah babak
    babak: usize,
    serentak: bool,
    spare: bool,
    soal: Vec<usize>,
    pagar: bool,
    bantuan: String,
    arena: String,
    bibit: u32,
    waktu: u64,
    fast: bool,
    giliran: usize,
    ph: Ph,
    sampai: Instant,
}

fn rak() -> Pin { (0..10).map(|i| { let (x, z) = titik(i); (i as u8, x, z) }).collect() }

/// skor kumulatif tiap babak; None = masih menunggu lemparan berikutnya
pub fn hitung(f: &[Vec<u8>], n: usize) -> Vec<Option<u32>> {
    let (mut total, mut r, mut buntu) = (0, vec![], false);
    for (i, b) in f.iter().enumerate() {
        let lanjut: Vec<u8> = f[i + 1..].iter().flatten().copied().collect();
        let jum = b.iter().map(|&x| x as u32).sum::<u32>();
        let perlu = if i + 1 >= n { 0 } else if b.first() == Some(&10) { 2 } else if jum == 10 { 1 } else { 0 };
        let lengkap = if i + 1 >= n { b.len() == 3 || (b.len() == 2 && jum < 10) } else { perlu > 0 || b.len() == 2 };
        if buntu || !lengkap || lanjut.len() < perlu { buntu = true; r.push(None); continue; }
        total += jum + lanjut[..perlu].iter().map(|&x| x as u32).sum::<u32>();
        r.push(Some(total));
    }
    r
}
/// pin depan jatuh dan sisanya terpisah
fn split(p: &Pin) -> bool {
    if p.len() < 2 || p.iter().any(|k| k.0 == 0) { return false; }
    let mut kena = vec![0usize];
    let mut i = 0;
    while i < kena.len() {
        let a = p[kena[i]];
        for (j, b) in p.iter().enumerate() {
            let d = (a.1 - b.1).hypot(a.2 - b.2);
            if !kena.contains(&j) && (d < 0.36 || ((a.1 - b.1).abs() < 0.06 && d < 0.6)) { kena.push(j); }
        }
        i += 1;
    }
    kena.len() < p.len()
}

impl Bowling {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let k = ps.len();
        let teks = |x: &str, l: &[&'static str]| s[x].as_str().and_then(|v| l.iter().copied().find(|a| *a == v)).unwrap_or(l[0]).to_string();
        let n = s["babak"].as_str().and_then(|x| x.parse().ok()).unwrap_or_else(|| num(s, "babak", 5, 1, 10) as usize).clamp(1, 10);
        let spare = s["jenis"].as_str() == Some("spare");
        // soal menanjak: dari mudah ke sulit, sama untuk semua pemain
        let mut soal: Vec<usize> = (0..SUSUNAN.len()).collect();
        fastrand::shuffle(&mut soal);
        soal.truncate(n);
        soal.sort();
        let mut g = Bowling {
            hidup: vec![true; k], o: (0..k).map(|_| Orang { berat: 1, ..Orang::default() }).collect(), ps, n, babak: 0,
            serentak: s["serentak"].as_str() != Some("0"), spare, soal, pagar: s["pagar"].as_str() == Some("1"), bantuan: teks("bantuan", &["sedang", "penuh", "mati"]),
            arena: s["arena"].as_str().filter(|a| a.len() <= 12 && a.bytes().all(|c| c.is_ascii_lowercase())).unwrap_or("acak").to_string(), bibit: fastrand::u32(0..1_000_000),
            waktu: num(s, "waktu", 30, 10, 90), fast: s["fast"].as_bool().unwrap_or(false), giliran: 0, ph: Ph::Main, sampai: Instant::now(),
        };
        g.mulai_babak();
        g
    }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn aktif(&self, i: usize) -> bool { self.ph == Ph::Main && !self.o[i].usai && self.o[i].pend.is_none() && (self.serentak || i == self.giliran) }
    fn mulai_babak(&mut self) {
        self.ph = Ph::Main;
        self.giliran = 0;
        let pin = if self.spare { rak().into_iter().filter(|p| SUSUNAN[self.soal[self.babak]].0.contains(&(p.0 + 1))).collect() } else { rak() };
        for o in &mut self.o { o.frames.push(vec![]); o.usai = false; o.pin = pin.clone(); o.sampai = None; }
        for i in 0..self.o.len() { if self.aktif(i) { self.bidik(i); } }
    }
    fn bidik(&mut self, i: usize) {
        let d = if !self.hidup[i] { 5.min(self.waktu) } else if self.o[i].diam { 12.min(self.waktu) } else { self.waktu };
        self.o[i].sampai = Some(Instant::now() + Duration::from_secs(d));
    }

    /// pin sudah berhenti (atau waktu habis: berdiri = None)
    fn catat(&mut self, i: usize, h: Option<Hasil>) {
        let (akhir_babak, spare, bonus) = (self.babak + 1 == self.n, self.spare, SUSUNAN[self.soal.get(self.babak).copied().unwrap_or(0)].1);
        let o = &mut self.o[i];
        let (sebelum, selokan, lewat) = (o.pin.len(), h.as_ref().is_some_and(|h| h.selokan), h.is_none());
        if let Some(h) = h { o.pin = h.berdiri; }
        let jatuh = (sebelum - o.pin.len()) as u8;
        let (bersih, penuh) = (o.pin.is_empty(), sebelum == 10);
        let f = o.frames.last_mut().unwrap();
        f.push(jatuh);
        let mut apa = if lewat { "lewat" } else if selokan && jatuh == 0 { "selokan" } else if jatuh == 0 { "meleset" } else { "" };
        if spare {
            if bersih { o.spare += 1; o.bonus += bonus; apa = "bersih"; }
            o.usai = true;
        } else {
            if bersih && penuh {
                o.strike += 1;
                // beruntun dihitung mundur lintas babak
                let semua: Vec<u8> = o.frames.iter().flatten().copied().collect();
                apa = match semua.iter().rev().take_while(|&&x| x == 10).count() { 1 => "strike", 2 => "double", 3 => "turkey", _ => "beruntun" };
            } else if bersih { o.spare += 1; apa = "spare"; }
            else if penuh && split(&o.pin) { apa = "split"; }
            let f = o.frames.last().unwrap();
            o.usai = if akhir_babak { f.len() == 3 || (f.len() == 2 && f[0] as u32 + (f[1] as u32) < 10) } else { bersih || f.len() == 2 };
            if !o.usai && bersih { o.pin = rak(); } // bonus di babak terakhir
        }
        o.akhir = Some((o.no, jatuh, apa));
        o.no += 1;
        o.diam = lewat;
        o.sampai = None;
        if !self.o[i].usai { return self.bidik(i); }
        let beres = self.o.iter().all(|o| o.usai);
        if self.serentak && !beres { return; }
        self.ph = Ph::Jeda;
        self.sampai = Instant::now() + Duration::from_millis(if self.fast { 0 } else if beres && akhir_babak { 2600 } else { 1500 });
    }
    fn maju(&mut self) {
        let now = Instant::now();
        for i in 0..self.o.len() {
            if self.o[i].pend.as_ref().is_some_and(|p| now >= p.sampai) { let p = self.o[i].pend.take().unwrap(); self.catat(i, Some(p.h)); }
            else if self.aktif(i) && self.o[i].sampai.is_some_and(|s| now >= s) { self.catat(i, None); }
        }
        if self.ph == Ph::Jeda && now >= self.sampai {
            if !self.o.iter().all(|o| o.usai) {
                self.ph = Ph::Main;
                self.giliran = self.o.iter().position(|o| !o.usai).unwrap();
                self.bidik(self.giliran);
            } else if self.babak + 1 < self.n { self.babak += 1; self.mulai_babak(); }
            else { self.ph = Ph::Usai; }
        }
    }
    fn total(&self, i: usize) -> u32 {
        if self.spare { return self.o[i].frames.iter().flatten().map(|&x| x as u32).sum::<u32>() + self.o[i].bonus; }
        // selama menunggu bonus, tampilkan pin yang sudah pasti
        let s = hitung(&self.o[i].frames, self.n);
        let k = s.iter().take_while(|x| x.is_some()).count();
        s[..k].last().copied().flatten().unwrap_or(0) + self.o[i].frames[k..].iter().flatten().map(|&x| x as u32).sum::<u32>()
    }

    fn lempar(&mut self, i: usize, mut l: Lempar, bot: bool, e: &mut Evs) {
        // tangan manusia: dua lemparan yang sama persis tidak pernah ada
        let acak = |x: f64| (fastrand::f64() + fastrand::f64() - 1.0) * x;
        l.ang += acak(0.0016); l.laju *= 1.0 + acak(0.012);
        let h = simulasi(&self.o[i].pin, l);
        let ayun = if self.fast { 0 } else if bot { AYUN_BOT } else { AYUN };
        let r3 = |x: f64| (x * 1e3).round() / 1e3;
        let ev = json!({"id": self.ps[i].id, "no": self.o[i].no, "x": r3(l.x), "ang": (l.ang * 1e5).round() / 1e5, "laju": r3(l.laju), "spin": r3(l.spin), "ayun": ayun, "lama": r3(h.lama),
            "rekam": h.rekam.iter().map(|(k, a, d)| json!([k, a, base64(d)])).collect::<Vec<_>>(), "bunyi": h.bunyi.iter().map(|b| json!([r3(b.0), b.1, (b.2 * 100.0).round() / 100.0])).collect::<Vec<_>>()});
        bc(e, "lempar", ev.clone());
        let mulai = Instant::now();
        let sampai = mulai + if self.fast { Duration::ZERO } else { Duration::from_millis(ayun + JEDA) + Duration::from_secs_f64(h.lama) };
        self.o[i].pend = Some(Pend { h, mulai, sampai, ev });
        if self.fast { self.maju(); }
    }

    /// sudut supaya bola lewat `tuju` di `z`
    fn cari(mut l: Lempar, tuju: f64, z: f64) -> f64 {
        let (mut a, mut b) = (-0.12, 0.12);
        for _ in 0..16 { l.ang = (a + b) / 2.0; if jalur(l, z) > tuju { b = l.ang } else { a = l.ang } }
        l.ang
    }
}

impl Game for Bowling {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        let f = |k: &str| a[k].as_f64().filter(|x| x.is_finite());
        match a["a"].as_str() {
            // ganti bola boleh kapan saja selain saat bolanya sendiri bergulir
            Some("bola") => {
                if self.o[i].pend.is_some() || self.ph == Ph::Usai { return false; }
                let Some(d) = a["desain"].as_str().filter(|d| !d.is_empty() && d.len() <= 12 && d.bytes().all(|c| c.is_ascii_lowercase())) else { return false };
                let b = a["berat"].as_u64().unwrap_or(1).min(2) as usize;
                if self.o[i].desain.as_deref() == Some(d) && self.o[i].berat == b { return false; }
                self.o[i].desain = Some(d.to_string());
                self.o[i].berat = b;
                true
            }
            // gerak membidik terlihat oleh semua orang
            Some("bidik") => {
                if !self.aktif(i) { return false; }
                let (Some(x), Some(ang)) = (f("x"), f("ang")) else { return false };
                bc(e, "bidik", json!({"id": from, "x": x.clamp(-1.0, 1.0), "ang": ang.clamp(-0.2, 0.2), "spin": f("spin").unwrap_or(0.0).clamp(-1.0, 1.0)}));
                false
            }
            Some("lempar") => {
                if !self.aktif(i) || a["no"].as_u64().is_some_and(|n| n != self.o[i].no as u64) { return false; }
                let (Some(x), Some(ang), Some(pow)) = (f("x"), f("ang"), f("pow")) else { return false };
                let (massa, maks) = BERAT[self.o[i].berat];
                let l = Lempar { x: x.clamp(-LEBAR + 0.1, LEBAR - 0.1), ang: ang.clamp(-0.12, 0.12), laju: 5.5 + pow.clamp(0.0, 1.0) * (maks - 5.5), spin: f("spin").unwrap_or(0.0).clamp(-1.0, 1.0), massa, pagar: self.pagar };
                self.lempar(i, l, a["bot"].as_bool().unwrap_or(false), e);
                true
            }
            _ => false,
        }
    }
    fn tick(&mut self, _e: &mut Evs) { self.maju(); }
    fn deadline(&self) -> Option<Instant> {
        if self.ph == Ph::Usai { return None; }
        let jeda = (self.ph == Ph::Jeda).then_some(self.sampai);
        (0..self.o.len()).filter_map(|i| self.o[i].pend.as_ref().map(|p| p.sampai).or(if self.aktif(i) { self.o[i].sampai } else { None })).chain(jeda).min()
    }
    fn online(&mut self, id: u32, on: bool) {
        let Some(i) = self.idx(id) else { return };
        self.hidup[i] = on;
        if !self.aktif(i) { return; }
        // yang terputus tidak ditunggu lama; yang kembali mendapat waktunya lagi
        if on { self.o[i].diam = false; self.bidik(i); } else { let s = Instant::now() + Duration::from_secs(8.min(self.waktu)); self.o[i].sampai = self.o[i].sampai.map(|x| x.min(s)); }
    }
    /// yang baru tersambung di tengah lemparan tetap melihat bolanya
    fn sync(&self, _viewer: u32) -> Vec<Value> {
        self.o.iter().filter_map(|o| o.pend.as_ref()).map(|p| { let mut v = p.ev.clone(); v["lewat"] = json!(p.mulai.elapsed().as_millis() as u64); ev("lempar", v) }).collect()
    }

    fn view(&self, viewer: u32) -> Value {
        let r3 = |x: f64| (x * 1e3).round() / 1e3;
        let saya = self.idx(viewer);
        let juara = (0..self.ps.len()).map(|i| self.total(i)).max().unwrap_or(0);
        json!({
            "phase": if self.ph == Ph::Usai { "over" } else { "main" },
            "jeda": self.ph == Ph::Jeda, "babak": self.babak + 1, "n": self.n, "serentak": self.serentak, "jenis": if self.spare { "spare" } else { "klasik" },
            "soal": self.soal[..if self.spare { self.babak + 1 } else { 0 }].iter().map(|&k| SUSUNAN[k].0.len()).collect::<Vec<_>>(), "bonus": self.spare.then(|| SUSUNAN[self.soal[self.babak]].1), "pagar": self.pagar, "bantuan": self.bantuan, "arena": self.arena, "bibit": self.bibit,
            "turn": (!self.serentak && self.ph != Ph::Usai).then(|| self.ps[self.giliran].id),
            "left_ms": saya.filter(|&i| self.aktif(i)).or((!self.serentak && self.aktif(self.giliran)).then_some(self.giliran)).map_or(0, |i| left(self.o[i].sampai)), "total_ms": self.waktu * 1000,
            "players": self.ps.iter().enumerate().map(|(i, p)| { let o = &self.o[i]; json!({
                "id": p.id, "name": p.name, "on": self.hidup[i], "status": if o.pend.is_some() { "gulir" } else if self.aktif(i) { "bidik" } else { "tunggu" }, "usai": o.usai,
                "no": o.no, "frames": o.frames, "skor": if self.spare { vec![] } else { hitung(&o.frames, self.n) }, "total": self.total(i), "strike": o.strike, "spare": o.spare,
                "pin": o.pin.iter().map(|&(k, x, z)| json!([k, r3(x), r3(z)])).collect::<Vec<_>>(), "akhir": o.akhir.map(|(no, n, apa)| json!({"no": no, "n": n, "apa": apa})), "desain": o.desain, "berat": o.berat,
            }) }).collect::<Vec<_>>(),
            "winners": if self.ph == Ph::Usai { (0..self.ps.len()).filter(|&i| self.total(i) == juara).map(|i| self.ps[i].id).collect() } else { vec![] },
        })
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| json!({"scores": scores(&self.ps, &(0..self.ps.len()).map(|i| self.total(i) as i64).collect::<Vec<_>>())}))
    }

    fn bots_together(&self) -> bool { self.serentak }
    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        if !self.aktif(i) { return None; }
        let (o, lv) = (&self.o[i], level.clamp(1, 3) as usize - 1);
        let mut l = Lempar { x: 0.0, ang: 0.0, laju: 7.8, spin: 0.0, massa: BERAT[o.berat].0, pagar: self.pagar };
        let tuju;
        if o.pin.len() == 10 {
            // ke kantong: melengkung masuk di samping pin depan
            let s = if (id + self.bibit) % 3 == 0 { -1.0 } else { 1.0 };
            l.spin = s * [0.0, 0.35, 0.5][lv]; l.x = -s * [0.0, 0.15, 0.25][lv];
            tuju = (s * 0.078, PIN1 + 0.15);
        } else {
            // lurus ke titik yang menyentuh paling banyak pin, sedekat mungkin ke tengahnya
            let nilai = |x: f64| o.pin.iter().map(|p| { let d = (p.1 - x).abs(); if d < 0.155 { 1.0 - d } else { 0.0 } }).sum::<f64>();
            let x = (-50..=50).map(|k| k as f64 * 0.01).max_by(|a, b| nilai(*a).total_cmp(&nilai(*b))).unwrap();
            let z = o.pin.iter().filter(|p| (p.1 - x).abs() < 0.16).map(|p| p.2).fold(f64::MIN, f64::max).clamp(PIN1 - 1.0, PIN1);
            l.x = -x * 0.4;
            tuju = (x, z + 0.1);
        }
        let acak = |x: f64| (fastrand::f64() + fastrand::f64() - 1.0) * x;
        l.ang = Self::cari(l, tuju.0, tuju.1) + acak([0.022, 0.0095, 0.004][lv]);
        let pow = (7.8 - 5.5) / (BERAT[o.berat].1 - 5.5) + acak([0.2, 0.1, 0.05][lv]);
        Some(json!({"a": "lempar", "x": l.x, "ang": l.ang, "pow": pow, "spin": l.spin, "no": o.no, "bot": true}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn baru(n: u32, mut s: Value) -> Bowling { s["fast"] = json!(true); Bowling::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s) }
    fn hasil(sisa: &[u8]) -> Option<Hasil> { Some(Hasil { berdiri: rak().into_iter().filter(|p| sisa.contains(&(p.0 + 1))).collect(), ..Hasil::default() }) }
    const P10: [u8; 10] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    #[test]
    fn hitungan_resmi() {
        let f = |l: &[&[u8]]| l.iter().map(|x| x.to_vec()).collect::<Vec<_>>();
        let mut p: Vec<&[u8]> = vec![&[10]; 9]; p.push(&[10, 10, 10]);
        assert_eq!(hitung(&f(&p), 10).last().unwrap(), &Some(300));
        let mut p: Vec<&[u8]> = vec![&[5, 5]; 9]; p.push(&[5, 5, 5]);
        assert_eq!(hitung(&f(&p), 10).last().unwrap(), &Some(150));
        // contoh di buku aturan: X, 7/, 9-, X, -8, 8/, -6, X, X, X81
        let p = f(&[&[10], &[7, 3], &[9, 0], &[10], &[0, 8], &[8, 2], &[0, 6], &[10], &[10], &[10, 8, 1]]);
        assert_eq!(hitung(&p, 10), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167].map(Some).to_vec());
        // strike menunggu dua lemparan, spare menunggu satu
        assert_eq!(hitung(&f(&[&[10], &[3]]), 10), vec![None, None]);
        assert_eq!(hitung(&f(&[&[6, 4], &[3]]), 10), vec![Some(13), None]);
        assert_eq!(hitung(&f(&[&[3, 4], &[]]), 10), vec![Some(7), None]);
        // permainan pendek: babak terakhir tetap punya lemparan bonus
        assert_eq!(hitung(&f(&[&[10], &[10], &[10, 10, 10]]), 3), vec![Some(30), Some(60), Some(90)]);
    }

    #[test]
    fn jalannya_babak() {
        let mut g = baru(2, json!({"babak": "3"}));
        assert!(g.aktif(0) && g.aktif(1));
        g.catat(0, hasil(&[7, 10]));
        assert_eq!(g.o[0].akhir.unwrap(), (0, 8, "split"));
        assert!(g.aktif(0) && g.o[0].pin.len() == 2);
        g.catat(0, hasil(&[]));
        assert!(g.o[0].usai && g.o[0].spare == 1 && g.ph == Ph::Main, "menunggu pemain lain");
        g.catat(1, hasil(&[]));
        assert!(g.ph == Ph::Jeda && g.o[1].strike == 1);
        g.maju();
        assert!(g.babak == 1 && g.o[1].pin.len() == 10);
        g.catat(1, hasil(&[])); g.catat(0, None); g.catat(0, hasil(&P10)); g.maju();
        assert_eq!((g.o[1].akhir.unwrap().2, g.o[0].akhir.unwrap().2), ("double", "meleset"));
        // babak terakhir: strike memberi dua lemparan bonus dengan pin baru
        for k in 0..3 { assert!(!g.o[1].usai, "{k}"); g.catat(1, hasil(&[])); }
        assert_eq!((g.o[1].akhir.unwrap().2, g.total(1)), ("beruntun", 90));
        g.catat(0, hasil(&[1])); g.catat(0, hasil(&[1])); g.maju();
        assert!(g.ph == Ph::Usai && g.total(0) == 10 + 0 + 9 && g.view(1)["winners"] == json!([2]));
    }

    #[test]
    fn bergiliran_dan_ditolak() {
        let mut g = baru(3, json!({"serentak": "0", "babak": "3"}));
        let l = json!({"a": "lempar", "x": 0.0, "ang": 0.0, "pow": 0.7, "no": 0});
        assert!(!g.action(2, false, &l, &mut vec![]), "bukan giliran");
        for a in [json!({"a": "lempar", "x": null, "ang": 0.0, "pow": 0.7}), json!({"a": "lempar", "x": 0.0, "ang": 0.0, "pow": 0.7, "no": 9}), json!({"a": "bola", "desain": "<b>"}), json!({"a": "bola", "desain": ""})] { assert!(!g.action(1, false, &a, &mut vec![]), "{a}"); }
        assert!(g.action(3, false, &json!({"a": "bola", "desain": "lava", "berat": 9}), &mut vec![]) && g.o[2].berat == 2);
        assert!(g.action(1, false, &l, &mut vec![]));
        while !g.o[0].usai { g.catat(0, hasil(&[1])); }
        g.ph = Ph::Jeda; g.maju();
        assert!(g.giliran == 1 && g.aktif(1) && !g.aktif(0) && !g.aktif(2));
        // yang terputus tidak ditunggu lama
        g.online(2, false);
        assert!(g.deadline().unwrap() < Instant::now() + Duration::from_secs(9));
    }

    /// rekaman dikirim, tapi skor dan pin di view baru berubah setelah semuanya berhenti
    #[test]
    fn tidak_bocor() {
        let mut g = baru(2, json!({})); g.fast = false;
        let sebelum = g.view(1)["players"][0]["pin"].clone();
        let mut e = vec![];
        assert!(g.action(1, false, &json!({"a": "lempar", "x": 0.0, "ang": 0.0, "pow": 0.7, "no": 0}), &mut e));
        assert!(e[0].msg["k"] == "lempar" && e[0].msg["rekam"].as_array().unwrap().len() > 4);
        let besar = e[0].msg.to_string().len();
        assert!(besar < 40_000, "{besar} byte");
        let v = g.view(1);
        assert!(v["players"][0]["status"] == "gulir" && v["players"][0]["pin"] == sebelum && v["players"][0]["frames"] == json!([[]]) && v["players"][1]["status"] == "bidik");
        g.tick(&mut vec![]);
        assert_eq!(g.view(1)["players"][0]["status"], "gulir");
        assert_eq!(g.sync(9)[0]["id"], 1);
        assert!(!g.action(1, false, &json!({"a": "lempar", "x": 0.0, "ang": 0.0, "pow": 0.7}), &mut vec![]), "bola masih bergulir");
    }

    #[test]
    fn fisika_wajar() {
        let l = |x: f64, ang: f64, spin: f64| Lempar { x, ang, laju: 7.8, spin, massa: 6.0, pagar: false };
        let p = rak();
        // diam kalau tak tersentuh; bola di selokan tidak menjatuhkan apa pun
        let h = simulasi(&p, l(0.4, 0.05, 0.0));
        assert!(h.selokan && h.berdiri.len() == 10 && h.berdiri.iter().zip(&p).all(|(a, b)| a == b));
        // pagar mengembalikan bola ke papan
        let h = simulasi(&p, Lempar { pagar: true, ..l(0.4, 0.05, 0.0) });
        assert!(!h.selokan && h.berdiri.len() < 10);
        // putaran melengkungkan bola, simetris
        let (a, b) = (jalur(l(0.0, 0.0, 0.6), PIN1), jalur(l(0.0, 0.0, -0.6), PIN1));
        assert!(a > 0.15 && (a + b).abs() < 1e-9, "{a} {b}");
        // kantong jauh lebih sering strike daripada pukulan tipis
        let coba = |tuju: f64| { let ang = Bowling::cari(l(-0.25, 0.0, 0.5), tuju, PIN1 + 0.15); (0..12).filter(|k| simulasi(&p, l(-0.25, ang + (*k as f64 - 6.0) * 1e-4, 0.5)).berdiri.is_empty()).count() };
        let (k, t) = (coba(0.08), coba(0.18));
        assert!(k >= 7 && t <= 2, "kantong {k}/12, tipis {t}/12");
    }

    /// bot menamatkan semua mode; makin tinggi levelnya makin tinggi skornya
    #[test]
    fn bot_menamatkan() {
        let r: Vec<(bool, u8, f64)> = std::thread::scope(|s| {
            let h: Vec<_> = [false, true].into_iter().flat_map(|m| (1..=3u8).map(move |l| (m, l))).map(|(spare, lv)| s.spawn(move || {
                let (mut jum, main) = (0, if cfg!(debug_assertions) { 2 } else { 40 });
                for k in 0..main {
                    let mut g = baru(3, json!({"babak": "10", "jenis": if spare { "spare" } else { "klasik" }, "serentak": if k % 2 == 0 { "1" } else { "0" }}));
                    let mut n = 0;
                    while g.ph != Ph::Usai {
                        for id in 1..=3 { if let Some(a) = g.bot(id, lv) { assert!(g.action(id, false, &a, &mut vec![]), "ditolak {a}"); } }
                        g.maju();
                        n += 1; assert!(n < 400, "tidak tamat");
                    }
                    jum += (0..3).map(|i| g.total(i)).sum::<u32>();
                    assert!(g.result().is_some());
                }
                (spare, lv, jum as f64 / main as f64 / 3.0)
            })).collect();
            h.into_iter().map(|x| x.join().unwrap()).collect()
        });
        for x in &r { println!("spare {} level {}: rata {:.0}", x.0, x.1, x.2); }
        assert!(r[2].2 > r[0].2 && r[5].2 > r[3].2);
    }
}
