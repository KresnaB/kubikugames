//! "Mancing Mania": memancing santai sekaligus lomba, 1-8 pemain di 8 lokasi. Data ikan, alat, perahu, dan peta ada di `web/src/games/mancing.json`
//! (dipakai server dan browser). Server menentukan ikan, gigitan, uang, dan toko; adu tariknya dihitung browser pemain (`mancingTarung.js`) supaya
//! terasa langsung, dan server hanya menolak yang terlalu cepat. Uang, alat, dan buku ikan tersimpan per pemain (tabel `tabungan`).
use super::*;
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::sync::LazyLock;

#[derive(Deserialize)]
struct Tier(#[allow(dead_code)] String, #[allow(dead_code)] String, f64, f64); // nama, warna, peluang dasar, harga dasar (ribuan rupiah)
#[derive(Deserialize)]
struct Joran(#[allow(dead_code)] String, usize, i64, f64, f64, f64, f32); // nama, tier, harga, hoki, kuat, gulung, jauh
#[derive(Deserialize)]
struct Bober(#[allow(dead_code)] String, #[allow(dead_code)] usize, i64, f64, f64, f64); // nama, tier, harga, hoki, umpan, peka
#[derive(Deserialize)]
struct Perahu(#[allow(dead_code)] String, #[allow(dead_code)] usize, i64, f32, f64, f64); // nama, tier, harga, laju, stabil, hoki
#[derive(Deserialize)]
struct Ikan(#[allow(dead_code)] String, usize, f64, f64); // nama, tier, kg terkecil, kg terbesar
type Ruas = [f32; 5]; // x1, z1, x2, z2, setengah lebar
#[derive(Deserialize)]
struct Lokasi { harga: i64, hoki: f64, #[serde(rename = "R")] r: f32, batas: [f32; 2], lahir: [f32; 2], darat: Vec<Ruas>, dermaga: Vec<Ruas>, ikan: Vec<Ikan> }
#[derive(Deserialize)]
struct Data { tier: Vec<Tier>, zona: Vec<(String, f64)>, kawanan: f64, joran: Vec<Joran>, bober: Vec<Bober>, perahu: Vec<Perahu>, lokasi: Vec<Lokasi> }

static D: LazyLock<Data> = LazyLock::new(|| serde_json::from_str(include_str!("../../web/src/games/mancing.json")).expect("mancing.json rusak"));
/// kg terkecil dan terbesar tiap tier, untuk harga
static RENTANG: LazyLock<Vec<(f64, f64)>> = LazyLock::new(|| (0..D.tier.len()).map(|t| {
    let q = || D.lokasi.iter().flat_map(|l| &l.ikan).filter(|f| f.1 == t);
    (q().map(|f| f.2).fold(f64::MAX, f64::min), q().map(|f| f.3).fold(0.0, f64::max))
}).collect());
const PER_LOKASI: usize = 18;
const MONSTER: usize = 7;

fn ikan(no: usize) -> &'static Ikan { &D.lokasi[no / PER_LOKASI].ikan[no % PER_LOKASI] }
/// ribuan rupiah: tier dulu, lalu berat. Yang terberat 2,5 kali yang teringan; jarak antartier selalu lebih dari itu
pub fn harga(tier: usize, kg: f64) -> i64 {
    let (a, b) = RENTANG[tier];
    (D.tier[tier].3 * (1.0 + 1.5 * ((kg / a).ln() / (b / a).ln()).clamp(0.0, 1.0))).round() as i64
}
fn ruas(x: f32, z: f32, [a, b, c, d, r]: Ruas) -> f32 {
    let (dx, dz) = (c - a, d - b);
    let q = dx * dx + dz * dz;
    let t = if q > 0.0 { (((x - a) * dx + (z - b) * dz) / q).clamp(0.0, 1.0) } else { 0.0 };
    (x - a - t * dx).hypot(z - b - t * dz) - r
}
impl Lokasi {
    fn darat(&self, x: f32, z: f32) -> f32 { self.darat.iter().map(|&c| ruas(x, z, c)).fold(f32::MAX, f32::min) }
    fn dermaga(&self, x: f32, z: f32) -> f32 { self.dermaga.iter().map(|&c| ruas(x, z, c)).fold(f32::MAX, f32::min) }
    fn zona(&self, x: f32, z: f32) -> usize { let d = self.darat(x, z); if d < self.batas[0] { 0 } else if d < self.batas[1] { 1 } else { 2 } }
    /// boleh dipijak / boleh dilayari (sedikit longgar: browser yang menghitung geraknya)
    fn pijak(&self, x: f32, z: f32) -> bool { self.darat(x, z) < 0.4 || self.dermaga(x, z) < 0.5 }
    fn layar(&self, x: f32, z: f32) -> bool { self.darat(x, z) > 0.3 && x.hypot(z) < self.r + 1.0 }
    /// titik terdekat dari (x, z) yang memenuhi syarat, paling jauh `jauh`
    fn dekat(&self, x: f32, z: f32, jauh: f32, ok: impl Fn(f32, f32) -> bool) -> Option<(f32, f32)> {
        let mut r = 0.8;
        while r <= jauh {
            for i in 0..24 { let a = i as f32 * 0.2618; let q = (x + a.cos() * r, z + a.sin() * r); if ok(q.0, q.1) { return Some(q); } }
            r += 0.4;
        }
        None
    }
}
/// peluang tiap tier sebelum dijumlahkan. bayang: lempar di dekat bayangan raksasa
fn bobot(h: f64, dalam: bool, bayang: bool) -> Vec<f64> {
    D.tier.iter().enumerate().map(|(i, t)| {
        if i == MONSTER && !dalam && !bayang { return 0.0; }
        t.2 * (h * i as f64).exp() * if !bayang { 1.0 } else if i == MONSTER { 25.0 } else if i == MONSTER - 1 { 4.0 } else { 1.0 }
    }).collect()
}
fn tenaga(tier: usize, u: f64) -> f64 { let t = tier as f64; 1.0 + t * 0.9 + t * t * 0.06 + u * 0.6 }
/// detik menggulung tanpa henti (sama dengan `lama` di mancingTarung.js)
fn lama(tier: usize) -> f64 { 3.2 + 2.4 * (tier as f64).powf(1.28) }

#[derive(Clone, PartialEq, Debug)]
enum F {
    Diam,
    Tunggu { x: f32, z: f32, sentuh: Vec<f64>, at: f64, ikan: usize, kg: f64 },
    Gigit { x: f32, z: f32, ikan: usize, kg: f64, sampai: f64 },
    Tarung { x: f32, z: f32, ikan: usize, kg: f64, mulai: f64, beres: f64 }, // beres: kapan bot selesai
}
struct Orang {
    id: u32, nama: String, bot: bool, on: bool, who: Option<i64>,
    lok: usize, x: f32, z: f32, r: f32, lari: u8, naik: bool, lompat: u32, terakhir: f64, // lompat bertambah tiap kali server yang memindahkan
    uang: i64, punya: [u32; 4], pakai: [i32; 3], topi: u8, buku: BTreeMap<usize, (u32, f64)>, // punya: bit per barang [joran, bober, perahu, lokasi]
    nilai: i64, n: u32, top: Option<(usize, f64)>, ragam: BTreeSet<usize>, seri: u32,
    f: F, gerak: bool, kotor: bool, nanti: f64, tuju: (f32, f32),
}
struct Kawanan { id: u32, x: f32, z: f32, sampai: f64 }
#[derive(Default)]
struct Suasana { kawanan: Vec<Kawanan>, bayang: Option<(f32, f32, f64)>, bayang_lagi: f64 }
#[derive(Clone, Copy, PartialEq)]
enum Ph { Main, Tutup, Usai }
#[derive(Clone, Copy, PartialEq)]
enum Nilai { Harga, Berat, Ragam }

pub struct Mancing {
    ps: Vec<Orang>, db: Db, simpan: bool, kali: i64, cara: Nilai, level: u8,
    mulai: Instant, jam: f64, akhir: f64, ph: Ph, kirim: f64, lok: Vec<Suasana>, ent: u32, simpan_lagi: f64,
}

fn acak(a: f64, b: f64) -> f64 { a + (b - a) * fastrand::f64() }
fn r2(v: f32) -> f64 { (v as f64 * 100.0).round() / 100.0 }
fn bulat(kg: f64) -> f64 { let p = if kg < 1.0 { 1000.0 } else if kg < 100.0 { 100.0 } else { 1.0 }; (kg * p).round() / p }
const GAME: &str = "mancing";
const RAWAT: f64 = 15.0; // jeda menyimpan ke database

impl Mancing {
    pub fn new(ps: Vec<P>, s: &Value, db: &Db) -> Mancing {
        let bots: HashSet<u64> = s["bot_ids"].as_array().into_iter().flatten().filter_map(Value::as_u64).collect();
        let angka = |k: &str, def: u64| s[k].as_u64().or_else(|| s[k].as_str()?.parse().ok()).unwrap_or(def);
        let simpan = s["modal"].as_str() != Some("nol");
        let level = angka("bot_level", 2).clamp(1, 3) as u8;
        let mut m = Mancing {
            ps: ps.into_iter().enumerate().map(|(i, p)| {
                let bot = bots.contains(&(p.id as u64));
                Orang {
                    who: if bot || !simpan { None } else { s["who_id"][p.id.to_string()].as_i64() }, id: p.id, nama: p.name, bot, on: true,
                    lok: 0, x: 0.0, z: 0.0, r: std::f32::consts::PI, lari: 0, naik: false, lompat: 1, terakhir: 0.0,
                    uang: 0, punya: [1, 1, 0, 1], pakai: [0, 0, -1], topi: (i % 8) as u8, buku: BTreeMap::new(),
                    nilai: 0, n: 0, top: None, ragam: BTreeSet::new(), seri: 0, f: F::Diam, gerak: false, kotor: false, nanti: acak(3.0, 7.0), tuju: (0.0, 0.0),
                }
            }).collect(),
            db: db.clone(), simpan, kali: if simpan { 1 } else { 4 }, level,
            cara: match s["cara"].as_str() { Some("berat") => Nilai::Berat, Some("ragam") => Nilai::Ragam, _ => Nilai::Harga },
            mulai: Instant::now(), jam: 0.0, akhir: angka("waktu", 15).clamp(3, 120) as f64 * 60.0, ph: Ph::Main, kirim: 0.0,
            lok: D.lokasi.iter().map(|_| Suasana { bayang_lagi: acak(60.0, 150.0), ..Default::default() }).collect(), ent: 0, simpan_lagi: RAWAT,
        };
        for i in 0..m.ps.len() {
            if let Some(v) = m.ps[i].who.and_then(|w| m.db.tabungan(w, GAME)) { m.ps[i].muat(&v); }
            m.taruh(i, 0);
        }
        // bot memakai alat setara manusia (sulit: satu tier di atasnya), supaya lombanya tetap seru
        let man: Vec<usize> = m.ps.iter().filter(|p| !p.bot).map(|p| D.joran[p.pakai[0] as usize].1).collect();
        let setara = if man.is_empty() { 0 } else { man.iter().sum::<usize>() / man.len() };
        let t = match level { 1 => setara.saturating_sub(1), 2 => setara, _ => (setara + 1).min(MONSTER) };
        for p in m.ps.iter_mut().filter(|p| p.bot) {
            if simpan { p.pakai = [(t * 2 + fastrand::usize(..2)) as i32, (t * 2 + fastrand::usize(..2)) as i32, if fastrand::bool() { t as i32 } else { -1 }]; }
        }
        for i in 0..m.ps.len() { if m.ps[i].bot && m.ps[i].pakai[2] >= 0 { m.naik(i); } }
        m
    }
    fn taruh(&mut self, i: usize, lok: usize) {
        let l = &D.lokasi[lok];
        let (mut x, mut z) = (l.lahir[0], l.lahir[1]);
        for _ in 0..40 { let q = (l.lahir[0] + acak(-4.0, 4.0) as f32, l.lahir[1] + acak(-2.0, 4.0) as f32); if l.darat(q.0, q.1) < -0.8 && self.lega(i, false, q.0, q.1) { (x, z) = q; break; } }
        let p = &mut self.ps[i];
        (p.lok, p.x, p.z, p.r, p.naik, p.f, p.tuju) = (lok, x, z, std::f32::consts::PI, false, F::Diam, (x, z));
        p.lompat += 1;
    }
    /// tidak ada pemain lain (di darat atau di perahu, sama seperti i) yang berdiri atau menuju ke dekat titik ini
    fn lega(&self, i: usize, naik: bool, x: f32, z: f32) -> bool {
        let j = if naik { 5.5 } else { 1.3 };
        self.ps.iter().enumerate().all(|(k, p)| k == i || p.lok != self.ps[i].lok || p.naik != naik || ((p.x - x).hypot(p.z - z) > j && (p.tuju.0 - x).hypot(p.tuju.1 - z) > j))
    }
    fn naik(&mut self, i: usize) -> bool {
        let p = &self.ps[i];
        let l = &D.lokasi[p.lok];
        let q = if p.naik { l.dekat(p.x, p.z, 7.0, |x, z| l.darat(x, z) < -0.7 || l.dermaga(x, z) < -0.4) }
            else if p.pakai[2] >= 0 {
                // kalau bisa tidak menumpuk di perahu pemain lain, dan perahu besar tidak menembus dermaga
                let (jauh, r) = (if p.bot { 40.0 } else { 9.0 }, if p.pakai[2] >= 3 { 1.8 } else { 1.0 });
                let air = |x, z, k: f32| l.darat(x, z) > 2.0 * k && l.dermaga(x, z) > 1.6 * k;
                l.dekat(p.x, p.z, jauh, |x, z| air(x, z, r) && self.lega(i, true, x, z)).or_else(|| l.dekat(p.x, p.z, jauh, |x, z| air(x, z, 1.0)))
            } else { None };
        let Some((x, z)) = q else { return false };
        let p = &mut self.ps[i];
        (p.x, p.z, p.naik, p.tuju) = (x, z, !p.naik, (x, z));
        p.lompat += 1;
        true
    }
    fn hoki(&self, i: usize, x: f32, z: f32) -> f64 {
        let p = &self.ps[i];
        D.joran[p.pakai[0] as usize].3 + D.bober[p.pakai[1] as usize].3 + D.lokasi[p.lok].hoki + D.zona[D.lokasi[p.lok].zona(x, z)].1
            + if p.naik && p.pakai[2] >= 0 { D.perahu[p.pakai[2] as usize].5 } else { 0.0 }
    }
    /// kabar untuk semua yang berada di lokasi itu
    fn sekitar(&self, lok: usize, e: &mut Evs, k: &str, v: Value) { for p in self.ps.iter().filter(|p| !p.bot && p.lok == lok) { to(e, p.id, k, v.clone()); } }

    fn lempar(&mut self, i: usize, x: f32, z: f32, e: &mut Evs) -> bool {
        let p = &self.ps[i];
        let l = &D.lokasi[p.lok];
        let jauh = (x - p.x).hypot(z - p.z);
        if self.ph != Ph::Main || p.f != F::Diam || !x.is_finite() || !z.is_finite() || jauh > D.joran[p.pakai[0] as usize].6 * 1.1 + 3.0 || l.darat(x, z) < 0.3 || x.hypot(z) > l.r + 12.0 { return false; }
        let q = &self.lok[p.lok];
        let kawanan = q.kawanan.iter().any(|k| (k.x - x).hypot(k.z - z) < 4.8);
        let bayang = q.bayang.is_some_and(|b| (b.0 - x).hypot(b.1 - z) < 8.0);
        let w = bobot(self.hoki(i, x, z) + if kawanan { D.kawanan } else { 0.0 }, l.zona(x, z) == 2, bayang);
        let mut u = fastrand::f64() * w.iter().sum::<f64>();
        let tier = w.iter().position(|b| { u -= b; u < 0.0 }).unwrap_or(0);
        let pilih: Vec<usize> = (0..PER_LOKASI).filter(|&k| l.ikan[k].1 == tier).collect();
        let no = p.lok * PER_LOKASI + pilih[fastrand::usize(..pilih.len())];
        let f = ikan(no);
        // kebanyakan berukuran sedang ke bawah; yang raksasa untuk jenisnya jarang
        let kg = bulat(f.2 * (f.3 / f.2).powf(fastrand::f64().powf(1.5)));
        let terbang = 0.45 + jauh as f64 * 0.028;
        let tunggu = acak(3.2, 10.0) / D.bober[p.pakai[1] as usize].4 * if kawanan { 0.6 } else { 1.0 };
        let at = self.jam + terbang + tunggu.max(1.4);
        let n = fastrand::usize(..3);
        let mut sentuh: Vec<f64> = (0..n).map(|_| self.jam + terbang + 0.7 + acak(0.0, (tunggu - 1.5).max(0.1))).filter(|t| at - t > 0.7).collect();
        sentuh.sort_by(|a, b| b.total_cmp(a)); // diambil dari belakang
        let (id, lok) = (p.id, p.lok);
        self.ps[i].f = F::Tunggu { x, z, sentuh, at, ikan: no, kg };
        self.sekitar(lok, e, "lempar", json!({"id": id, "x": r2(x), "z": r2(z), "ms": (terbang * 1000.0) as u32}));
        true
    }
    fn usai(&mut self, i: usize, sebab: &str, e: &mut Evs) {
        self.ps[i].f = F::Diam;
        if sebab != "batal" { self.ps[i].seri = 0; }
        self.sekitar(self.ps[i].lok, e, "usai", json!({"id": self.ps[i].id, "h": sebab}));
    }
    fn sentak(&mut self, i: usize, e: &mut Evs) {
        match self.ps[i].f.clone() {
            F::Gigit { x, z, ikan: no, kg, .. } => {
                let f = ikan(no);
                let joran = &D.joran[self.ps[i].pakai[0] as usize];
                let tercepat = lama(f.1) / (joran.5 * 1.35) * 0.78 * 0.8;
                self.ps[i].f = F::Tarung { x, z, ikan: no, kg, mulai: self.jam, beres: self.jam + tercepat * acak(1.6, 2.6) };
                self.sekitar(self.ps[i].lok, e, "tarik", json!({"id": self.ps[i].id}));
            }
            F::Tunggu { .. } => self.usai(i, "kecepatan", e),
            _ => {}
        }
    }
    fn dapat(&mut self, i: usize, no: usize, kg: f64, e: &mut Evs) {
        let f = ikan(no);
        let h = harga(f.1, kg) * self.kali;
        let p = &mut self.ps[i];
        let b = p.buku.entry(no).or_insert((0, 0.0));
        let (baru, rekor) = (b.0 == 0, b.0 > 0 && kg > b.1);
        b.0 += 1;
        b.1 = b.1.max(kg);
        p.uang += h;
        p.nilai += h;
        p.n += 1;
        p.seri += 1;
        p.ragam.insert(no);
        if p.top.is_none_or(|t| kg > t.1) { p.top = Some((no, kg)); }
        p.kotor = true;
        p.f = F::Diam;
        // semua orang mendengar kabarnya, di lokasi mana pun
        bc(e, "dapat", json!({"id": p.id, "o": p.lok, "f": no, "kg": kg, "h": h, "baru": baru, "rekor": rekor, "seri": p.seri}));
    }
    fn beli(&mut self, i: usize, j: usize, k: usize) -> bool {
        let Some(h) = (match j { 0 => D.joran.get(k).map(|x| x.2), 1 => D.bober.get(k).map(|x| x.2), 2 => D.perahu.get(k).map(|x| x.2), 3 => D.lokasi.get(k).map(|x| x.harga), _ => None }) else { return false };
        let p = &mut self.ps[i];
        if p.punya[j] >> k & 1 == 1 || p.uang < h || (j < 2 && p.f != F::Diam) { return false; }
        p.uang -= h;
        p.punya[j] |= 1 << k;
        p.kotor = true;
        if j < 3 { p.pakai[j] = k as i32; }
        true
    }
    fn simpan(&mut self) {
        for p in self.ps.iter_mut().filter(|p| p.kotor) { p.kotor = false; if let Some(w) = p.who { self.db.tabung(w, GAME, &p.catat()); } }
    }

    /// bot: berjalan atau berlayar sedikit, melempar, menunggu, lalu menarik. Berhasil tidaknya menurut level dan alatnya
    fn bot_jalan(&mut self, i: usize, e: &mut Evs) -> bool {
        let t = self.jam;
        let (lok, x, z, naik) = { let p = &self.ps[i]; (p.lok, p.x, p.z, p.naik) };
        let l = &D.lokasi[lok];
        if self.ps[i].f != F::Diam { self.ps[i].nanti = t + 0.5; return false; }
        // pindah ke tempat manusia berada
        let manusia: Vec<usize> = self.ps.iter().filter(|p| !p.bot && p.on).map(|p| p.lok).collect();
        if !manusia.is_empty() && !manusia.contains(&lok) {
            self.taruh(i, manusia[fastrand::usize(..manusia.len())]);
            if self.ps[i].pakai[2] >= 0 { self.naik(i); }
            self.ps[i].nanti = t + acak(1.0, 3.0);
            return true;
        }
        let (dx, dz) = (self.ps[i].tuju.0 - x, self.ps[i].tuju.1 - z);
        let sisa = dx.hypot(dz);
        if sisa > 0.4 {
            let langkah = (if naik { D.perahu[self.ps[i].pakai[2].max(0) as usize].3 * 0.7 } else { 3.2 } * 0.25).min(sisa);
            let (nx, nz) = (x + dx / sisa * langkah, z + dz / sisa * langkah);
            let p = &mut self.ps[i];
            if (naik && l.darat(nx, nz) < 1.6) || (!naik && l.darat(nx, nz) > -0.5 && l.dermaga(nx, nz) > -0.3) { p.tuju = (x, z); p.lari = 0; } else { (p.x, p.z, p.r, p.lari) = (nx, nz, dx.atan2(dz), 1); }
            p.gerak = true;
            p.nanti = t + 0.25;
            return false;
        }
        if self.ps[i].lari > 0 { self.ps[i].lari = 0; self.ps[i].gerak = true; self.ps[i].nanti = t + acak(0.4, 1.2); return false; }
        if fastrand::f64() < 0.3 || l.dermaga(x, z) > 0.0 && !naik {
            let tuju = if naik { let a = acak(0.0, 6.28) as f32; let r = acak(4.0, 16.0) as f32; (x + a.cos() * r, z + a.sin() * r) }
                else { let d = l.dermaga[fastrand::usize(..l.dermaga.len())]; let q = fastrand::f32(); (d[0] + (d[2] - d[0]) * q, d[1] + (d[3] - d[1]) * q) };
            if (!naik || l.layar(tuju.0, tuju.1)) && self.lega(i, naik, tuju.0, tuju.1) { self.ps[i].tuju = tuju; }
            self.ps[i].nanti = t + 0.1;
            // di darat, jalan lurusnya bisa terhalang air: setelah beberapa kali gagal ia memancing dari tempatnya saja
            if fastrand::f64() < 0.75 { return false; }
        }
        let jauh = D.joran[self.ps[i].pakai[0] as usize].6;
        for _ in 0..14 {
            let (a, r) = (acak(0.0, 6.283) as f32, jauh * acak(0.45, 1.0) as f32);
            let q = (x + a.sin() * r, z + a.cos() * r);
            if l.darat(q.0, q.1) > 2.0 && l.dermaga(q.0, q.1) > 1.5 && q.0.hypot(q.1) < l.r {
                let p = &mut self.ps[i];
                p.r = a; p.gerak = true;
                self.lempar(i, q.0, q.1, e);
                break;
            }
        }
        self.ps[i].nanti = t + acak(1.0, 2.0);
        false
    }
    fn bot_mampu(&self, i: usize, no: usize, kg: f64) -> f64 {
        let (f, p) = (ikan(no), &self.ps[i]);
        let u = (kg / f.2).ln() / (f.3 / f.2).ln();
        let q = tenaga(f.1, u) / D.joran[p.pakai[0] as usize].4 * if p.naik && p.pakai[2] >= 0 { 1.0 - 0.4 * D.perahu[p.pakai[2] as usize].4 } else { 1.0 };
        1.0 / (1.0 + ((q - [0.95, 1.2, 1.5][self.level as usize - 1]) * 7.0).exp())
    }
    fn bot_belanja(&mut self, i: usize) {
        if self.simpan { return; }
        for j in [0usize, 1, 2] {
            let t = self.ps[i].pakai[j].max(-1);
            let k = if j == 2 { t + 1 } else { (t / 2 + 1) * 2 } as usize;
            self.beli(i, j, k);
        }
    }

    /// majukan keadaan sampai waktu `t`. benar = tampilan berubah
    fn jalan(&mut self, t: f64, e: &mut Evs) -> bool {
        self.jam = t;
        let mut ubah = false;
        for i in 0..self.ps.len() {
            let id = self.ps[i].id;
            match self.ps[i].f.clone() {
                F::Tunggu { x, z, mut sentuh, at, ikan: no, kg } => {
                    if t >= at {
                        // jendela menyentak diukur browser; server memberi kelonggaran untuk jaringan
                        let ms = (1050.0 - 55.0 * ikan(no).1 as f64) * D.bober[self.ps[i].pakai[1] as usize].5;
                        self.ps[i].f = F::Gigit { x, z, ikan: no, kg, sampai: t + ms / 1000.0 + 1.5 };
                        self.sekitar(self.ps[i].lok, e, "gigit", json!({"id": id, "f": no, "kg": kg, "ms": ms as u32}));
                        if self.ps[i].bot { self.sentak(i, e); }
                    } else if sentuh.last().is_some_and(|s| t >= *s) {
                        sentuh.pop();
                        self.ps[i].f = F::Tunggu { x, z, sentuh, at, ikan: no, kg };
                        self.sekitar(self.ps[i].lok, e, "sentuh", json!({"id": id}));
                    }
                }
                F::Gigit { sampai, .. } if t >= sampai => self.usai(i, "telat", e),
                F::Tarung { ikan: no, kg, beres, .. } if self.ps[i].bot && t >= beres => {
                    if fastrand::f64() < self.bot_mampu(i, no, kg) { self.dapat(i, no, kg, e); self.bot_belanja(i); ubah = true; } else { self.usai(i, "putus", e); }
                    self.ps[i].nanti = t + acak(2.0, 4.5);
                }
                // browsernya diam terlalu lama (tab ditutup, galat)
                F::Tarung { mulai, .. } if t > mulai + 240.0 => self.usai(i, "lepas", e),
                _ => {}
            }
            if self.ps[i].bot && self.ph == Ph::Main && t >= self.ps[i].nanti { ubah |= self.bot_jalan(i, e); }
        }
        ubah |= self.suasana(e);
        if self.ps.iter().any(|p| p.gerak) && t >= self.kirim {
            self.kirim = t + 0.12;
            for o in 0..D.lokasi.len() {
                let a: Vec<Value> = self.ps.iter().filter(|p| p.gerak && p.lok == o).map(|p| json!([p.id, r2(p.x), r2(p.z), r2(p.r), p.lari])).collect();
                if !a.is_empty() { self.sekitar(o, e, "p", json!({"a": a})); }
            }
            for p in &mut self.ps { p.gerak = false; }
        }
        if t >= self.simpan_lagi { self.simpan_lagi = t + RAWAT; self.simpan(); }
        if self.ph == Ph::Main && t >= self.akhir {
            self.ph = Ph::Tutup;
            for i in 0..self.ps.len() { if matches!(self.ps[i].f, F::Tunggu { .. }) { self.usai(i, "batal", e); } }
            ubah = true;
        }
        // yang sedang menarik ikan boleh menyelesaikan tarikan terakhirnya
        if self.ph == Ph::Tutup && (t >= self.akhir + 40.0 || self.ps.iter().all(|p| !p.on || !matches!(p.f, F::Gigit { .. } | F::Tarung { .. }))) {
            self.ph = Ph::Usai;
            self.simpan();
            ubah = true;
        }
        ubah
    }
    /// kawanan ikan (lebih cepat digigit, lebih beruntung) dan bayangan raksasa, hanya di lokasi yang sedang dikunjungi
    fn suasana(&mut self, e: &mut Evs) -> bool {
        let t = self.jam;
        let mut ubah = false;
        if self.ph != Ph::Main { return false; }
        for o in 0..D.lokasi.len() {
            if !self.ps.iter().any(|p| !p.bot && p.lok == o) { continue; }
            let l = &D.lokasi[o];
            let titik = |min: f32, maks: f32| (0..60).map(|_| { let (a, r) = (acak(0.0, 6.283) as f32, (l.r - 7.0) * fastrand::f32().sqrt()); (a.cos() * r, a.sin() * r) })
                .find(|q| { let d = l.darat(q.0, q.1); d > min && d < maks && l.dermaga(q.0, q.1) > 4.0 });
            let n = self.lok[o].kawanan.len();
            self.lok[o].kawanan.retain(|k| k.sampai > t);
            ubah |= self.lok[o].kawanan.len() != n;
            while self.lok[o].kawanan.len() < 3 {
                // satu selalu cukup dekat ke darat supaya yang tanpa perahu pun kebagian
                let dekat = !self.lok[o].kawanan.iter().any(|k| l.darat(k.x, k.z).min(l.dermaga(k.x, k.z)) < 11.0);
                let Some((x, z)) = (if dekat { (0..8).find_map(|_| titik(3.0, 30.0).filter(|q| l.dermaga(q.0, q.1) < 11.0)).or_else(|| titik(3.0, 12.0)) } else { titik(6.0, 99.0) }) else { break };
                self.ent += 1;
                self.lok[o].kawanan.push(Kawanan { id: self.ent, x, z, sampai: t + acak(70.0, 120.0) });
                ubah = true;
            }
            let s = &mut self.lok[o];
            if s.bayang.is_some_and(|b| t >= b.2) { s.bayang = None; ubah = true; }
            if t >= s.bayang_lagi {
                s.bayang_lagi = t + acak(150.0, 280.0);
                if let Some((x, z)) = titik(l.batas[0], 99.0) {
                    s.bayang = Some((x, z, t + 50.0));
                    self.sekitar(o, e, "bayang", json!({"x": r2(x), "z": r2(z)}));
                    ubah = true;
                }
            }
        }
        ubah
    }
    fn berikut(&self) -> f64 {
        let mut m = match self.ph { Ph::Main => self.akhir, _ => self.jam + 0.5 }.min(self.simpan_lagi);
        if self.ps.iter().any(|p| p.gerak) { m = m.min(self.kirim); }
        for p in &self.ps {
            m = m.min(match &p.f { F::Tunggu { sentuh, at, .. } => sentuh.last().copied().unwrap_or(*at).min(*at), F::Gigit { sampai, .. } => *sampai, F::Tarung { beres, .. } if p.bot => *beres, _ => f64::MAX });
            if p.bot && self.ph == Ph::Main { m = m.min(p.nanti); }
        }
        for (o, s) in self.lok.iter().enumerate() {
            if !self.ps.iter().any(|p| !p.bot && p.lok == o) { continue; }
            m = m.min(s.bayang_lagi).min(s.bayang.map_or(f64::MAX, |b| b.2)).min(s.kawanan.iter().map(|k| k.sampai).fold(f64::MAX, f64::min));
            if s.kawanan.len() < 3 { m = m.min(self.jam + 1.0); }
        }
        m.max(self.jam)
    }
    fn skor(&self, p: &Orang) -> i64 {
        match self.cara { Nilai::Harga => p.nilai, Nilai::Berat => p.top.map_or(0, |t| (t.1 * 1000.0) as i64), Nilai::Ragam => p.ragam.len() as i64 }
    }
}
impl Orang {
    fn catat(&self) -> Value {
        json!({"v": 1, "u": self.uang, "p": self.punya, "k": self.pakai, "t": self.topi, "l": self.lok, "b": self.buku.iter().map(|(k, v)| (k.to_string(), json!([v.0, v.1]))).collect::<serde_json::Map<_, _>>()})
    }
    fn muat(&mut self, v: &Value) {
        self.uang = v["u"].as_i64().unwrap_or(0).max(0);
        let banyak = [D.joran.len(), D.bober.len(), D.perahu.len(), D.lokasi.len()];
        for j in 0..4 { self.punya[j] |= v["p"][j].as_u64().unwrap_or(0) as u32 & ((1u32 << banyak[j]) - 1); }
        for j in 0..3 { if let Some(k) = v["k"][j].as_i64().filter(|k| *k >= 0 && (*k as usize) < banyak[j] && self.punya[j] >> k & 1 == 1) { self.pakai[j] = k as i32; } }
        self.topi = (v["t"].as_u64().unwrap_or(0) % 8) as u8;
        for (k, b) in v["b"].as_object().into_iter().flatten() {
            if let Some(k) = k.parse().ok().filter(|k: &usize| *k < D.lokasi.len() * PER_LOKASI) { self.buku.insert(k, (b[0].as_u64().unwrap_or(1) as u32, b[1].as_f64().unwrap_or(0.0))); }
        }
    }
}
impl Drop for Mancing { fn drop(&mut self) { self.simpan(); } } // host mengakhiri di tengah jalan: tangkapan tetap tersimpan

impl Game for Mancing {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from && !p.bot) else { return false };
        if self.ph == Ph::Usai { return false; }
        let t = self.mulai.elapsed().as_secs_f64();
        self.jam = self.jam.max(t);
        let f = |k: &str| a[k].as_f64().unwrap_or(f64::NAN) as f32;
        let n = |k: &str| a[k].as_u64().unwrap_or(999) as usize;
        match a["a"].as_str() {
            Some("g") => {
                let (x, z, r) = (f("x"), f("z"), f("r"));
                let p = &mut self.ps[i];
                let l = &D.lokasi[p.lok];
                if !x.is_finite() || !z.is_finite() || !r.is_finite() || n("o") != p.lompat as usize { return false; }
                let laju = if p.naik { D.perahu[p.pakai[2].max(0) as usize].3 } else { 4.6 };
                let jauh = (laju * 1.3) as f64 * (self.jam - p.terakhir).min(2.0) + 1.2;
                if ((x - p.x).hypot(z - p.z) as f64) > jauh || !(if p.naik { l.layar(x, z) } else { l.pijak(x, z) }) { return false; }
                (p.x, p.z, p.r, p.lari, p.gerak, p.terakhir) = (x, z, r.rem_euclid(std::f32::consts::TAU), (n("l") == 1) as u8, true, self.jam);
                false
            }
            Some("l") => { if !self.lempar(i, f("x"), f("z"), e) { to(e, from, "usai", json!({"id": from, "h": "batal"})); } false }
            Some("t") => { self.sentak(i, e); false }
            Some("b") => { if self.ps[i].f != F::Diam { self.usai(i, "batal", e); } false }
            // adu tarik selesai di browser pemain
            Some("s") => {
                let F::Tarung { ikan: no, kg, mulai, .. } = self.ps[i].f else { return false };
                let tercepat = lama(ikan(no).1) / (D.joran[self.ps[i].pakai[0] as usize].5 * 1.35 * 1.7) * 0.78 * 0.8;
                if a["ok"] == true && self.jam - mulai >= tercepat { self.dapat(i, no, kg, e); return true; }
                let h = match a["h"].as_str() { Some("putus") => "putus", _ => "lepas" };
                self.usai(i, h, e);
                false
            }
            Some("beli") => self.beli(i, n("j"), n("i")),
            Some("pakai") => {
                let (j, k) = (n("j"), n("i"));
                let p = &mut self.ps[i];
                if j > 2 || k > 31 || p.punya[j] >> k & 1 == 0 || (j < 2 && p.f != F::Diam) { return false; }
                p.pakai[j] = k as i32;
                p.kotor = true;
                true
            }
            Some("topi") => { self.ps[i].topi = (n("i") % 8) as u8; self.ps[i].kotor = true; true }
            Some("n") => self.ps[i].f == F::Diam && self.naik(i),
            Some("pergi") => {
                let k = n("i");
                if k >= D.lokasi.len() || self.ps[i].punya[3] >> k & 1 == 0 || self.ps[i].lok == k || self.ps[i].f != F::Diam { return false; }
                self.taruh(i, k);
                self.suasana(e);
                true
            }
            _ => false,
        }
    }
    fn tick(&mut self, e: &mut Evs) { self.on_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool {
        if self.ph == Ph::Usai { return false; }
        let t = self.mulai.elapsed().as_secs_f64().max(self.jam);
        self.jalan(t, e)
    }
    fn deadline(&self) -> Option<Instant> { (self.ph != Ph::Usai).then(|| self.mulai + Duration::from_secs_f64(self.berikut() + 0.002)) }

    fn view(&self, viewer: u32) -> Value {
        let ms = |t: f64| ((t - self.jam).max(0.0) * 1000.0) as u64;
        let atas = self.ps.iter().map(|p| self.skor(p)).max().unwrap_or(0);
        let saya = self.ps.iter().find(|p| p.id == viewer);
        // penonton melihat lokasi pemain pertama
        let lok = saya.or(self.ps.first()).map_or(0, |p| p.lok);
        let s = &self.lok[lok];
        json!({
            "phase": match self.ph { Ph::Main => "main", Ph::Tutup => "tutup", Ph::Usai => "over" }, "left_ms": ms(self.akhir), "lok": lok, "simpan": self.simpan, "kali": self.kali,
            "cara": match self.cara { Nilai::Harga => "harga", Nilai::Berat => "berat", Nilai::Ragam => "ragam" },
            "kawanan": s.kawanan.iter().map(|k| json!([k.id, r2(k.x), r2(k.z)])).collect::<Vec<_>>(), "bayang": s.bayang.map(|b| json!([r2(b.0), r2(b.1), ms(b.2)])),
            "winners": if self.ph == Ph::Usai && atas > 0 { self.ps.iter().filter(|p| self.skor(p) == atas).map(|p| p.id).collect() } else { vec![] },
            "players": self.ps.iter().map(|p| {
                let (st, um, ik) = match &p.f { F::Diam => (0, None, None), F::Tunggu { x, z, .. } => (1, Some((*x, *z)), None), F::Gigit { x, z, ikan, .. } => (2, Some((*x, *z)), Some(*ikan)), F::Tarung { x, z, ikan, .. } => (3, Some((*x, *z)), Some(*ikan)) };
                json!({"id": p.id, "name": p.nama, "bot": p.bot, "on": p.on, "lok": p.lok, "x": r2(p.x), "z": r2(p.z), "r": r2(p.r), "naik": p.naik, "pakai": p.pakai, "topi": p.topi,
                    "nilai": p.nilai, "n": p.n, "ragam": p.ragam.len(), "top": p.top, "st": st, "um": um.map(|q| json!([r2(q.0), r2(q.1)])), "ik": ik})
            }).collect::<Vec<_>>(),
            "saya": saya.map(|p| json!({"uang": p.uang, "punya": p.punya, "lompat": p.lompat, "x": r2(p.x), "z": r2(p.z), "r": r2(p.r), "buku": p.buku.iter().map(|(k, v)| (k.to_string(), json!([v.0, v.1]))).collect::<serde_json::Map<_, _>>()})),
        })
    }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(p) = self.ps.iter_mut().find(|p| p.id == id) { p.on = on; p.lari = 0; p.f = F::Diam; }
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| json!({"scores": self.ps.iter().map(|p| json!([p.id, self.skor(p)])).collect::<Vec<_>>()}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn buat(n: u32, s: Value) -> (Mancing, Db) {
        let db = Db::open(":memory:");
        let ps = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
        (Mancing::new(ps, &s, &db), db)
    }
    fn maju(m: &mut Mancing, t: f64, e: &mut Evs) { let sampai = m.jam + t; while m.jam < sampai && m.ph != Ph::Usai { let b = m.berikut().min(sampai).max(m.jam + 1e-4); m.jalan(b, e); } }
    fn ada(e: &Evs, k: &str) -> usize { e.iter().filter(|x| x.msg["k"] == k).count() }

    #[test]
    fn data_lengkap() {
        assert!((D.tier.iter().map(|t| t.2).sum::<f64>() - 1.0).abs() < 1e-9);
        for l in &D.lokasi {
            assert_eq!(l.ikan.len(), PER_LOKASI);
            for t in 0..D.tier.len() { assert!(l.ikan.iter().filter(|f| f.1 == t).count() >= 2, "tiap tier punya beberapa jenis di tiap lokasi"); }
            assert!(l.ikan.iter().all(|f| f.2 > 0.0 && f.3 > f.2));
            assert!(l.darat(l.lahir[0], l.lahir[1]) < -0.8);
            // tiap dermaga bisa dicapai berjalan kaki, atau menyambung ke dermaga lain / darat
            for d in &l.dermaga { assert!(l.darat(d[0], d[1]) < 0.0 || l.darat(d[2], d[3]) < 0.0 || l.dermaga.iter().any(|o| o != d && ruas((d[0] + d[2]) / 2.0, (d[1] + d[3]) / 2.0, *o) < 0.0)); }
            // naik perahu bisa dilakukan dari ujung suatu dermaga, dan ada air dalam untuk monster
            assert!(l.dermaga.iter().any(|d| l.dekat(d[2], d[3], 9.0, |x, z| l.darat(x, z) > 2.0 && l.dermaga(x, z) > 1.6).is_some()));
            let dalam = (-60..60).flat_map(|x| (-60..60).map(move |z| (x as f32, z as f32))).filter(|q| q.0.hypot(q.1) < l.r && l.zona(q.0, q.1) == 2).count();
            assert!(dalam > 400, "air dalam {dalam}");
        }
        for w in D.joran.windows(3) { assert!(w[2].1 >= w[0].1 && w[2].2 > w[0].2); }
        // alat yang tiernya lebih tinggi selalu lebih beruntung dan lebih kuat
        for a in &D.joran { for b in &D.joran { if b.1 > a.1 { assert!(b.3 >= a.3 - 0.001 && b.4 > a.4 && b.2 > a.2); } } }
        for a in &D.bober { for b in &D.bober { if b.1 > a.1 { assert!(b.3 > a.3 - 0.011 && b.2 > a.2); } } }
    }
    #[test]
    fn harga_menurut_rarity_lalu_berat() {
        let semua: Vec<&Ikan> = D.lokasi.iter().flat_map(|l| &l.ikan).collect();
        for a in &semua { for b in &semua {
            if b.1 > a.1 { assert!(harga(b.1, b.2) > harga(a.1, a.3), "{} ringan harus lebih mahal dari {} berat", b.0, a.0); }
            if b.1 == a.1 && b.2 > a.3 { assert!(harga(b.1, b.2) >= harga(a.1, a.3)); }
        } }
        for f in &semua { assert!(harga(f.1, f.3) > harga(f.1, f.2), "{}: yang berat lebih mahal", f.0); }
    }
    #[test]
    fn peluang_naik_dengan_alat() {
        let p = |h: f64| { let w = bobot(h, true, false); let s: f64 = w.iter().sum(); w.iter().map(|x| x / s).collect::<Vec<_>>() };
        let (a, b) = (p(0.0), p(0.3));
        for w in a.windows(2) { assert!(w[0] > w[1], "makin langka makin kecil"); }
        assert!(b[0] < a[0] && (2..8).all(|t| b[t] > a[t]));
        assert_eq!(bobot(0.5, false, false)[MONSTER], 0.0, "monster hanya di air dalam");
    }
    #[test]
    fn memancing_sampai_dapat_lalu_belanja() {
        let (mut m, _db) = buat(1, json!({"modal": "nol"}));
        let mut e = vec![];
        m.ps[0].x = 0.0; m.ps[0].z = 7.0;
        assert!(!m.lempar(0, 0.0, 30.0, &mut e), "ke darat ditolak");
        assert!(!m.lempar(0, 0.0, -40.0, &mut e), "terlalu jauh ditolak");
        assert!(m.lempar(0, 0.0, -4.0, &mut e));
        let t0 = m.jam;
        while !matches!(m.ps[0].f, F::Gigit { .. }) { let b = m.berikut().max(m.jam + 1e-4); m.jalan(b, &mut e); assert!(m.jam - t0 < 20.0); }
        m.sentak(0, &mut e);
        let F::Tarung { ikan: no, kg, .. } = m.ps[0].f else { panic!() };
        // selesai seketika = mustahil
        m.mulai = Instant::now() - Duration::from_secs_f64(m.jam);
        assert!(!m.action(1, false, &json!({"a": "s", "ok": true}), &mut e));
        assert_eq!(m.ps[0].uang, 0);
        m.ps[0].f = F::Tarung { x: 0.0, z: 0.0, ikan: no, kg, mulai: m.jam - 60.0, beres: 0.0 };
        assert!(m.action(1, false, &json!({"a": "s", "ok": true}), &mut e));
        assert_eq!((m.ps[0].uang, m.ps[0].n, ada(&e, "dapat")), (harga(ikan(no).1, kg) * 4, 1, 1));
        m.ps[0].uang = 250;
        assert!(!m.beli(0, 0, 4), "uang kurang");
        assert!(m.beli(0, 0, 2) && !m.beli(0, 0, 2) && !m.beli(0, 9, 0) && !m.beli(0, 0, 99));
        assert_eq!((m.ps[0].uang, m.ps[0].pakai[0]), (250 - D.joran[2].2, 2));
        // menyentak sebelum digigit
        m.ps[0].x = 0.0; m.ps[0].z = 7.0;
        assert!(m.lempar(0, 0.0, -4.0, &mut e)); m.sentak(0, &mut e); assert_eq!(m.ps[0].f, F::Diam);
    }
    #[test]
    fn gerak_dan_perahu_masuk_akal() {
        let (mut m, _db) = buat(1, json!({}));
        let mut e = vec![];
        m.mulai = Instant::now() - Duration::from_secs(10);
        let (x, z, o) = (m.ps[0].x, m.ps[0].z, m.ps[0].lompat);
        m.action(1, false, &json!({"a": "g", "x": x + 0.5, "z": z, "r": 1.0, "l": 1, "o": o}), &mut e); assert_eq!(m.ps[0].x, x + 0.5);
        for (q, w) in [(x + 40.0, z), (0.0, -20.0)] { m.action(1, false, &json!({"a": "g", "x": q, "z": w, "r": 1.0, "l": 1, "o": o}), &mut e); assert_eq!(m.ps[0].x, x + 0.5, "lompatan ditolak"); }
        for v in [json!({"a": "g"}), json!({"a": "l", "x": "a"}), json!({"a": "beli", "j": -1, "i": 1e9}), json!({"a": "pakai", "j": 2, "i": 31}), json!({"a": "pergi", "i": 7}), json!({"a": "n"}), json!({})] { assert!(!m.action(1, false, &v, &mut e), "{v}"); }
        for lok in 0..D.lokasi.len() {
            m.taruh(0, lok);
            let d = D.lokasi[lok].dermaga[0];
            (m.ps[0].x, m.ps[0].z) = (d[2], d[3]);
            m.ps[0].punya[2] = 1; m.ps[0].pakai[2] = 0;
            assert!(m.naik(0) && m.ps[0].naik && D.lokasi[lok].layar(m.ps[0].x, m.ps[0].z), "naik di lokasi {lok}");
            assert!(m.naik(0) && !m.ps[0].naik && D.lokasi[lok].pijak(m.ps[0].x, m.ps[0].z), "turun di lokasi {lok}");
        }
    }
    #[test]
    fn tabungan_tersimpan() {
        let db = Db::open(":memory:");
        let baru = |s: Value| Mancing::new(vec![P { id: 7, name: "a".into() }], &s, &db);
        let s = json!({"who_id": {"7": -123456789012345i64}});
        let mut m = baru(s.clone());
        m.ps[0].uang = 5000; m.beli(0, 0, 4); m.dapat(0, 20, 0.3, &mut vec![]);
        let uang = m.ps[0].uang;
        drop(m);
        let m = baru(s.clone());
        assert_eq!((m.ps[0].uang, m.ps[0].pakai[0], m.ps[0].buku[&20]), (uang, 4, (1, 0.3)));
        // lomba adil: mulai dari nol, dan tidak menyentuh tabungan
        let mut n = baru(json!({"who_id": {"7": -123456789012345i64}, "modal": "nol"}));
        assert_eq!((n.ps[0].uang, n.ps[0].pakai[0]), (0, 0));
        n.dapat(0, 21, 0.3, &mut vec![]); drop(n);
        assert_eq!(baru(s).ps[0].uang, uang);
        // data rusak tidak membuat panik
        db.tabung(-123456789012345i64, GAME, &json!({"u": "x", "p": [9999999999u64, null], "k": [31, -5, 7], "b": {"999": [1, 2], "x": 1}}));
        let m = baru(json!({"who_id": {"7": -123456789012345i64}})); m.view(7);
    }
    #[test]
    fn bot_sampai_selesai() {
        for lv in 1..=3 {
            let (mut m, _db) = buat(8, json!({"bot_ids": [2, 3, 4, 5, 6, 7, 8], "bot_level": lv, "waktu": "10", "modal": "nol"}));
            let mut e = vec![];
            maju(&mut m, 9999.0, &mut e);
            assert!(m.result().is_some());
            let n: Vec<u32> = m.ps.iter().map(|p| p.n).collect();
            assert!(n[1..].iter().all(|&x| x > 5), "level {lv}: {n:?}");
            for p in &m.ps { assert!(if p.naik { D.lokasi[p.lok].layar(p.x, p.z) } else { D.lokasi[p.lok].pijak(p.x, p.z) }, "bot di tempat yang benar"); }
            eprintln!("level {lv}: tangkapan {n:?}, nilai {:?}, joran {:?}, pesan {}", m.ps.iter().map(|p| p.nilai).collect::<Vec<_>>(), m.ps.iter().map(|p| p.pakai[0]).collect::<Vec<_>>(), e.len());
        }
    }
    /// berapa lama sampai tiap tier joran terbeli, untuk pemain yang belanja begitu uangnya cukup. `LV=2 cargo test --release ukur_mancing -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn ukur_mancing() {
        let lv = std::env::var("LV").ok().and_then(|x| x.parse().ok()).unwrap_or(2);
        let n = 24;
        let mut kapan = vec![vec![]; 8];
        let mut per_tier = vec![[0u32; 8]; 8]; // tangkapan menurut tier joran yang dipakai
        for _ in 0..n {
            let (mut m, _db) = buat(1, json!({}));
            m.level = lv;
            m.akhir = 1e12;
            m.ps[0].bot = true; m.ps[0].lok = 0;
            let mut e = vec![];
            while m.jam < 3600.0 * 40.0 && m.ps[0].pakai[0] < 14 {
                let sblm = m.ps[0].n;
                maju(&mut m, 5.0, &mut e);
                if m.ps[0].n > sblm { let t = D.joran[m.ps[0].pakai[0] as usize].1; for x in e.iter().filter(|x| x.msg["k"] == "dapat") { per_tier[t][ikan(x.msg["f"].as_u64().unwrap() as usize).1] += 1; } }
                e.clear();
                // belanja seperti orang: joran, lalu bober, perahu, lokasi berikutnya
                let p = &m.ps[0];
                let (j, b, k) = (p.pakai[0] / 2, p.pakai[1] / 2, p.pakai[2]);
                let lok = (0..8).filter(|l| p.punya[3] >> l & 1 == 1).max().unwrap();
                let calon = [(0, (j + 1) * 2, j), (1, (b + 1) * 2, b), (2, k + 1, k), (3, lok + 1, lok)];
                let &(jenis, mau, _) = calon.iter().filter(|c| c.1 < [16, 16, 8, 8][c.0]).min_by_key(|c| c.2 * 4 + c.0 as i32).unwrap();
                if m.beli(0, jenis, mau as usize) { if jenis == 3 { m.ps[0].f = F::Diam; m.taruh(0, mau as usize); } if jenis == 2 || jenis == 3 { m.ps[0].f = F::Diam; if !m.ps[0].naik { m.naik(0); } } if jenis == 0 { kapan[D.joran[mau as usize].1].push(m.jam / 60.0); } }
            }
        }
        for t in 1..8 { let v = &mut kapan[t]; v.sort_by(f64::total_cmp); if !v.is_empty() { println!("joran {}: {}/{n} orang, menit ke {:.0} (cepat {:.0}, lambat {:.0})", D.tier[t].0, v.len(), v[v.len() / 2], v[v.len() / 10], v[v.len() * 9 / 10]); } }
        for t in 0..7 { let s: u32 = per_tier[t].iter().sum(); println!("joran {}: tangkapan per tier % {:?}", D.tier[t].0, per_tier[t].iter().map(|x| (1000 * x / s.max(1)) as f64 / 10.0).collect::<Vec<_>>()); }
    }
}
