//! "Air Hockey 3D": dua pihak, 2-8 pemain, bisa lawan bot. Fisika di `hoki_fisika.rs`, 60 tick per detik di server.
//! Klien mengirim sampel letak pemukulnya (60 per detik, dua per kiriman). Tiap snapshot memuat nomor sampel terakhir yang sudah dipakai
//! (`ack`), jadi klien bisa mengulang sisanya sendiri dan kepingnya terasa langsung terpukul walau jaringannya lambat.
use super::hoki_fisika::{self as f, arah, Gawang, Keping, Kena, Pemukul, L, R, RM, W};
use super::*;
use std::collections::{HashSet, VecDeque};

const TICK_US: u64 = 16_667;
const HITUNG: f32 = 3.0;
const RAYA: f32 = 2.0; // jeda setelah gol
const LAMA: f32 = 7.0; // keping paling lama di satu sisi
const MULAI: f32 = 2.6; // letak keping saat diberikan ke satu pihak (jarak dari garis tengah)

#[derive(Clone, Copy, PartialEq)]
enum Ph { Hitung, Main, Gol, Usai }

#[derive(Clone, Copy, PartialEq)]
enum Jenis { Ganda, Lebar, Besar, Tameng }
const JENIS: [(Jenis, &str); 4] = [(Jenis::Ganda, "ganda"), (Jenis::Lebar, "lebar"), (Jenis::Besar, "besar"), (Jenis::Tameng, "tameng")];

struct Benda { id: u32, jenis: usize, x: f32, z: f32, umur: f32 }

struct Pem {
    id: u32, nama: String, sisi: usize, bot: bool, on: bool,
    m: Pemukul,
    antre: VecDeque<(u64, f32, f32)>, ack: u64, klaim: u64, aku: VecDeque<Vec<f64>>, sela: usize, lihat: u32, // antrean terpendek belakangan ini, dan lamanya diamati
    gol: u32, jaga: u32,
    // pikiran bot
    salah: (f32, f32), sasar: f32, pikir: f32,
}

#[derive(Clone, Copy, Default)]
struct Efek { lebar: f32, besar: f32, tameng: f32 }

pub struct Hoki {
    ps: Vec<Pem>,
    aktif: Vec<usize>,
    giliran: [usize; 2], serentak: usize,
    ks: Vec<Keping>, akhir: Vec<Option<usize>>, // pemukul terakhir tiap keping
    ph: Ph, sisa: f32,
    skor: [u32; 2], target: u32,
    jam: f32, berjam: bool, emas: bool,
    efek: [Efek; 2], kejutan: bool, benda: Option<Benda>, muncul: f32, ent: u32,
    lama: f32, tiup: Option<usize>, level: u8,
    no: u32, n: u64, seg: u32, pesan: Value,
    kena: Vec<Value>,
    berikut: Option<Instant>,
}

impl Hoki {
    pub fn new(ps: Vec<P>, s: &Value) -> Hoki {
        let bots: HashSet<u64> = s["bot_ids"].as_array().into_iter().flatten().filter_map(Value::as_u64).collect();
        let pilih = |k: &str| s[k].as_str().map(String::from).unwrap_or_else(|| s[k].as_u64().map(|x| x.to_string()).unwrap_or_default());
        let menit = num(s, "menit", 5, 0, 15);
        let mut h = Hoki {
            ps: ps.iter().enumerate().map(|(i, p)| Pem {
                id: p.id, nama: p.name.clone(), sisi: i % 2, bot: bots.contains(&(p.id as u64)), on: true, m: Pemukul::baru(0.0, arah(i % 2) * (L - 2.5), RM, i % 2),
                antre: VecDeque::new(), ack: 0, klaim: 0, aku: VecDeque::new(), sela: usize::MAX, lihat: 0, gol: 0, jaga: 0, salah: (0.0, 0.0), sasar: 0.0, pikir: 0.0,
            }).collect(),
            aktif: vec![], giliran: [0; 2],
            serentak: match pilih("serentak").as_str() { "1" => 1, "2" => 2, _ => 4 },
            ks: vec![], akhir: vec![], ph: Ph::Hitung, sisa: HITUNG, skor: [0; 2], target: num(s, "target", 7, 1, 15) as u32,
            jam: menit as f32 * 60.0, berjam: menit > 0, emas: false,
            efek: Default::default(), kejutan: pilih("kejutan") != "0", benda: None, muncul: 8.0, ent: 1, lama: 0.0, tiup: None, seg: 0,
            level: s["bot_level"].as_u64().unwrap_or(2).clamp(1, 3) as u8,
            no: 1, n: 0, pesan: Value::Null, kena: vec![], berikut: Some(Instant::now() + Duration::from_micros(TICK_US)),
        };
        h.turunkan();
        h.beri(fastrand::usize(0..2));
        h
    }

    fn anggota(&self, sisi: usize) -> Vec<usize> { (0..self.ps.len()).filter(|&i| self.ps[i].sisi == sisi).collect() }
    /// pemain yang turun di reli ini. "Semua sekaligus" boleh timpang (pihak yang lebih sedikit dapat pemukul lebih besar), selain itu sama banyak.
    fn turunkan(&mut self) {
        let (a, b) = (self.anggota(0), self.anggota(1));
        let banyak = |x: usize| if self.serentak == 4 { x } else { self.serentak.min(a.len()).min(b.len()) };
        let pilih = |v: &[usize], g: usize| (0..banyak(v.len())).map(|k| v[(g + k) % v.len()]).collect::<Vec<_>>();
        let baru = [pilih(&a, self.giliran[0]), pilih(&b, self.giliran[1])];
        for s in 0..2 {
            let n = baru[s].len();
            for (k, &i) in baru[s].iter().enumerate() {
                if self.aktif.contains(&i) { continue; }
                let x = if n == 1 { 0.0 } else { (k as f32 / (n - 1) as f32 - 0.5) * 5.4 };
                let p = &mut self.ps[i];
                p.m = Pemukul::baru(x * arah(s), arah(s) * (L - 2.5), RM, s);
                p.antre.clear();
            }
        }
        self.aktif = baru.concat();
        self.ukur();
    }
    fn radius(&self, sisi: usize) -> f32 {
        let n = |s: usize| self.aktif.iter().filter(|&&i| self.ps[i].sisi == s).count();
        let dasar = if n(sisi) > 2 { 0.72 } else if n(sisi) < n(1 - sisi) { 1.0 } else { RM };
        if self.efek[sisi].besar > 0.0 { dasar * 1.45 } else { dasar }
    }
    fn ukur(&mut self) {
        let r = [self.radius(0), self.radius(1)];
        for p in &mut self.ps { p.m.rt = r[p.sisi]; } // ukurannya berubah perlahan di `fisika::tick`
    }
    fn gawang(&self) -> Gawang {
        Gawang { lebar: [0, 1].map(|s| if self.efek[s].lebar > 0.0 { f::GAWANG_LEBAR } else { f::GAWANG }), tameng: [0, 1].map(|s| self.efek[s].tameng > 0.0), tiup: self.tiup }
    }
    /// keping diletakkan diam di sisi `s`
    fn beri(&mut self, s: usize) {
        self.ks = vec![Keping { x: 0.0, z: arah(s) * MULAI, ..Default::default() }];
        self.akhir = vec![None];
        self.lama = 0.0;
        self.tiup = None;
        self.seg += 1; // keping baru: klien tidak menyambungnya dengan letak yang lama
    }

    fn gol(&mut self, kebobolan: usize, k: usize, e: &mut Evs) {
        let s = 1 - kebobolan;
        self.skor[s] += 1;
        let oleh = self.akhir[k].filter(|&i| self.ps[i].sisi == s);
        if let Some(i) = oleh { self.ps[i].gol += 1; }
        self.pesan = json!({"k": "gol", "sisi": s, "oleh": oleh.map(|i| self.ps[i].id), "bunuh": self.akhir[k].filter(|&i| self.ps[i].sisi != s).map(|i| self.ps[i].id)});
        bc(e, "gol", self.pesan.clone());
        self.benda = None;
        self.efek = Default::default();
        self.ukur();
        if self.skor[s] >= self.target || self.emas { self.ph = Ph::Usai; self.berikut = None; return; }
        (self.ph, self.sisa) = (Ph::Gol, RAYA);
        self.muncul = 6.0 + fastrand::f32() * 5.0;
        for s in 0..2 { let n = self.anggota(s).len(); if self.serentak < 4 { self.giliran[s] = (self.giliran[s] + self.serentak) % n; } }
        self.beri(kebobolan);
    }

    fn ambil(&mut self, b: Benda, k: usize, e: &mut Evs) {
        let Some(i) = self.akhir[k] else { return };
        let (s, lawan) = (self.ps[i].sisi, 1 - self.ps[i].sisi);
        match JENIS[b.jenis].0 {
            Jenis::Ganda => if self.ks.len() < 2 {
                let a = self.ks[0];
                self.ks.push(Keping { x: (a.x + if a.x > 0.0 { -1.2 } else { 1.2 }).clamp(-W + R, W - R), z: a.z, vx: -a.vx, vz: a.vz * 0.9 });
                self.akhir.push(Some(i));
            },
            Jenis::Lebar => self.efek[lawan].lebar = 10.0,
            Jenis::Besar => self.efek[s].besar = 10.0,
            Jenis::Tameng => self.efek[s].tameng = 12.0,
        }
        self.ukur();
        bc(e, "ambil", json!({"jenis": JENIS[b.jenis].1, "sisi": s, "oleh": self.ps[i].id, "x": b.x, "z": b.z}));
    }

    /// true = keadaan berubah (bukan hanya letak benda)
    fn satu(&mut self, e: &mut Evs) -> bool {
        let dt = f::TICK;
        self.n += 1;
        let mut ubah = false;
        for &i in &self.aktif.clone() {
            if self.ps[i].bot || !self.ps[i].on { self.pikir(i, dt); continue; }
            let p = &mut self.ps[i];
            // antrean kecil meredam kiriman yang datang tidak teratur. Kalau selama 2,5 detik selalu bersisa, satu sampel dilewati supaya tidak makin tertinggal;
            // menumpuk banyak (jaringan baru saja macet): dikejar dua sampel per tick, bukan dibuang sekaligus
            p.sela = p.sela.min(p.antre.len()); p.lihat += 1;
            let mut lompat = p.antre.len() > 10;
            if p.lihat >= 150 { lompat |= p.sela >= 3; p.sela = usize::MAX; p.lihat = 0; }
            while p.antre.len() > 24 { p.antre.pop_front(); }
            if lompat { p.antre.pop_front(); }
            match p.antre.pop_front() { Some((n, x, z)) => { p.ack = n; p.m.tuju(x, z); } None => f::diam(&mut p.m) }
        }
        let mut ms: Vec<Pemukul> = self.aktif.iter().map(|&i| self.ps[i].m).collect();
        let mut kena = vec![];
        let g = self.gawang();
        let mut kosong = vec![];
        let sebelum = self.ks.clone();
        f::tick(if self.ph == Ph::Main { &mut self.ks } else { &mut kosong }, &mut ms, &g, &mut kena);
        for (k, &i) in self.aktif.iter().enumerate() { self.ps[i].m = ms[k]; }
        if self.ph != Ph::Main {
            for p in &mut self.ps { if let Some(k) = p.aku.drain(..).last() { p.klaim = p.klaim.max(k[7] as u64); } }
            self.sisa -= dt;
            if self.sisa > 0.0 { return false; }
            if self.ph == Ph::Gol { self.turunkan(); self.no += 1; }
            (self.ph, self.pesan) = (Ph::Main, Value::Null);
            return true;
        }
        for (k, x) in kena {
            match x {
                Kena::Pemukul(m, v) => {
                    let i = self.aktif[m];
                    let s = self.ps[i].sisi;
                    let a = sebelum[k];
                    if a.vz * arah(s) > 9.0 && a.z * arah(s) > L - 4.5 && self.akhir[k].is_some_and(|j| self.ps[j].sisi != s) { self.ps[i].jaga += 1; }
                    self.akhir[k] = Some(i);
                    self.kena.push(json!([self.ps[i].id, r3(self.ks[k].x), r3(self.ks[k].z), v.round()]));
                }
                Kena::Tameng(s) => { self.efek[s].tameng = 0.0; bc(e, "tameng", json!({"sisi": s})); ubah = true; }
                Kena::Gol(s) => { self.gol(s, k, e); return true; }
                Kena::Dinding(_) => {}
            }
        }
        for i in 0..self.ps.len() {
            while self.ps[i].aku.front().is_some_and(|k| k[1] as i64 <= self.n as i64) { let k = self.ps[i].aku.pop_front().unwrap(); self.klaim(i, &k); }
        }
        // benda kejutan
        if let Some(b) = &mut self.benda {
            b.umur -= dt;
            let (bx, bz, habis) = (b.x, b.z, b.umur <= 0.0);
            let kena = (0..self.ks.len()).find(|&k| self.akhir[k].is_some() && (self.ks[k].x - bx).hypot(self.ks[k].z - bz) < R + 0.75);
            if let Some(k) = kena { let b = self.benda.take().unwrap(); self.ambil(b, k, e); ubah = true; }
            else if habis { self.benda = None; ubah = true; }
            if self.benda.is_none() { self.muncul = 7.0 + fastrand::f32() * 6.0; }
        } else if self.kejutan {
            self.muncul -= dt;
            if self.muncul <= 0.0 {
                self.ent += 1;
                self.benda = Some(Benda { id: self.ent, jenis: fastrand::usize(0..JENIS.len()), x: fastrand::f32() * 6.4 - 3.2, z: fastrand::f32() * 7.0 - 3.5, umur: 12.0 });
                ubah = true;
            }
        }
        for s in 0..2 {
            let x = &mut self.efek[s];
            for w in [&mut x.lebar, &mut x.besar, &mut x.tameng] { if *w > 0.0 { *w -= dt; if *w <= 0.0 { *w = 0.0; ubah = true; } } }
        }
        if ubah { self.ukur(); }
        // keping tidak boleh ditahan: setelah 7 detik di satu sisi, angin meja meniupnya ke pihak lain
        if let Some(s) = self.tiup {
            if self.ks.len() != 1 { self.tiup = None; }
            else if self.ks[0].z * arah(s) < -1.6 { self.tiup = None; self.lama = 0.0; self.ks[0].vx *= 0.5; self.ks[0].vz *= 0.45; self.akhir[0] = None; }
        } else
        if self.ks.len() == 1 {
            let (a, b) = (sebelum[0].z, self.ks[0].z);
            self.lama = if a * b <= 0.0 { 0.0 } else { self.lama + dt };
            if self.lama > LAMA { let s = if b > 0.0 { 0 } else { 1 }; self.tiup = Some(s); self.lama = 0.0; bc(e, "lama", json!({"sisi": s})); }
        } else { self.lama = 0.0; }
        if self.berjam && !self.emas {
            self.jam -= dt;
            if self.jam <= 0.0 {
                self.jam = 0.0; ubah = true;
                if self.skor[0] == self.skor[1] { self.emas = true; bc(e, "emas", json!({})); } else { self.ph = Ph::Usai; self.berikut = None; }
            }
        }
        ubah
    }

    /// bot (dan pemain yang sedang terputus): menjaga gawang, memotong keping yang datang, lalu memukul ke gawang lawan
    fn pikir(&mut self, i: usize, dt: f32) {
        let lv = if self.ps[i].bot { self.level as usize - 1 } else { 0 };
        let (laju, ralat) = ([11.0, 17.0, 26.0][lv], [2.3, 1.9, 1.45][lv]);
        let s = self.ps[i].sisi;
        let a = arah(s); // semua dihitung dari sudut pandangnya sendiri: gawangnya di +z
        let lokal = |k: &Keping| Keping { x: k.x * a, z: k.z * a, vx: k.vx * a, vz: k.vz * a };
        let k = self.ks.iter().map(lokal).max_by(|p, q| (p.z + p.vz * 0.35).total_cmp(&(q.z + q.vz * 0.35))).unwrap_or_default();
        // kawan: yang terdekat menyerang, yang lain berjaga
        let jarak = |j: usize| (self.ps[j].m.x * a - k.x).hypot(self.ps[j].m.z * a - k.z);
        let kawan: Vec<usize> = self.aktif.iter().copied().filter(|&j| self.ps[j].sisi == s).collect();
        let depan = kawan.iter().all(|&j| j == i || jarak(j) >= jarak(i));
        let urut = kawan.iter().position(|&j| j == i).unwrap_or(0) as f32 - (kawan.len() as f32 - 1.0) / 2.0;
        let main = self.ph == Ph::Main;
        let p = &mut self.ps[i];
        p.pikir -= dt;
        if p.pikir <= 0.0 {
            p.pikir = 0.25 + fastrand::f32() * 0.35;
            p.salah = ((fastrand::f32() * 2.0 - 1.0) * ralat, (fastrand::f32() * 2.0 - 1.0) * ralat * 0.5);
            // sasaran: langsung ke gawang atau lewat pantulan dinding
            p.sasar = (fastrand::f32() * 2.0 - 1.0) * 1.2;
            if fastrand::f32() < [0.15, 0.3, 0.4][lv] { p.sasar = (2.0 * W - 1.0) * if fastrand::bool() { 1.0 } else { -1.0 } - p.sasar; }
        }
        let (x, z, rr) = (p.m.x * a, p.m.z * a, R + p.m.r);
        let lipat = |x: f32| { let (b, mut x) = (W - R, x); for _ in 0..4 { if x > b { x = 2.0 * b - x } else if x < -b { x = -2.0 * b - x } } x };
        let jaga_z = L - 2.0;
        let (mut tx, mut tz, mut v) = (k.x * 0.3 + urut * 2.4, jaga_z - urut.abs() * 0.3, laju * 0.7);
        if main && depan {
            if k.vz > 7.0 && k.z < jaga_z {
                // keping datang: hadang di garis jaga
                tx = (lipat(k.x + k.vx * (jaga_z - k.z) / k.vz) + p.salah.0).clamp(-3.0, 3.0); tz = jaga_z; v = laju;
            } else if k.z > -0.2 {
                let (dx, dz) = (p.sasar - k.x, -L - k.z);
                let d = dx.hypot(dz);
                let (dx, dz) = (dx / d, dz / d);
                let (kx, kz) = (k.x + k.vx * 0.07, k.z + k.vz * 0.07);
                let (ex, ez) = (kx - x, kz - z);
                let e = ex.hypot(ez).max(0.01);
                if (ex * dx + ez * dz) / e > 0.9 && e < 3.0 { tx = kx + dx * 0.8 + p.salah.0 * 0.2; tz = kz + dz * 0.8; v = laju * 1.35; }
                else if z < k.z + 0.3 { tx = k.x + if x > k.x { rr + 0.5 } else { -rr - 0.5 }; tz = (k.z + 1.6).min(L - 1.0); v = laju; } // keping di belakangnya: memutar dulu
                else { tx = kx - dx * (rr + 0.7); tz = kz - dz * (rr + 0.7); v = laju; }
            }
        }
        let (dx, dz) = (tx - x, tz - z);
        let (d, maks) = (dx.hypot(dz), v * dt);
        let u = if d > maks { maks / d } else { 1.0 };
        p.m.tuju((x + dx * u) * a, (z + dz * u) * a);
    }

    /// Pukulan yang terjadi di layar pemain diakui persis seperti yang ia lihat, tepat pada tick-nya. Kalau kabarnya terlambat (jaringan macet) sehingga
    /// di server keping sudah lewat, keping dihitung ulang dari saat dipukul.
    /// k = [nomor keping, tick, seg, x, z, vx, vz, nomor klaim]; keadaan keping sesaat setelah dipukul. Yang tidak masuk akal diabaikan.
    fn klaim(&mut self, i: usize, k: &[f64]) {
        let &[ke, tick, seg, x, z, vx, vz, no] = k else { return };
        self.ps[i].klaim = self.ps[i].klaim.max(no as u64);
        let (ke, telat, s) = (ke as usize, self.n as i64 - tick as i64, self.ps[i].sisi);
        let b = Keping { x: x as f32, z: z as f32, vx: vx as f32, vz: vz as f32 };
        if self.ph != Ph::Main || seg as u32 != self.seg || ke >= self.ks.len() || !(0..=30).contains(&telat) { return; }
        let wajar = b.x.abs() <= W - R + 0.05 && (-0.6..=L - R + 0.05).contains(&(b.z * arah(s))) && b.vx.hypot(b.vz) <= f::MAKS + 0.1;
        let jarak = (b.x - self.ks[ke].x).hypot(b.z - self.ks[ke].z);
        if !wajar || jarak > 1.5 + telat as f32 * f::TICK * f::MAKS * 2.0 { return; }
        let (g, mut ks) = (self.gawang(), [b]);
        for _ in 0..telat { f::tick(&mut ks, &mut [], &g, &mut vec![]); }
        self.ks[ke] = ks[0];
        self.ps[i].m.lewat = 10; // gerakannya yang menyusul tidak memukul dua kali; pukulan berikutnya datang sebagai klaim baru
        if self.akhir[ke] != Some(i) { self.kena.push(json!([self.ps[i].id, r3(b.x), r3(b.z), b.vx.hypot(b.vz).round()])); }
        self.akhir[ke] = Some(i);
        if b.z * arah(s) * (ks[0].z * arah(s)) <= 0.0 { self.lama = 0.0; }
    }

    fn jepret(&mut self, e: &mut Evs) {
        let m: Vec<Value> = self.aktif.iter().map(|&i| { let p = &self.ps[i]; json!([p.id, r3(p.m.x), r3(p.m.z), p.ack, r3(p.m.vx), r3(p.m.vz), p.klaim]) }).collect();
        let mut v = json!({"n": self.n, "s": self.seg, "f": (self.ph == Ph::Main) as u8, "p": self.ks.iter().map(|k| json!([r3(k.x), r3(k.z), r3(k.vx), r3(k.vz)])).collect::<Vec<_>>(), "m": m});
        if !self.kena.is_empty() { v["h"] = json!(std::mem::take(&mut self.kena)); }
        if let Some(s) = self.tiup { v["b"] = json!(s); }
        if self.lama > 3.5 { v["l"] = json!((LAMA - self.lama).ceil()); }
        bc(e, "h", v);
    }
}

fn r3(v: f32) -> f64 { (v as f64 * 1000.0).round() / 1000.0 }

impl Game for Hoki {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from && !p.bot) else { return false };
        if a["a"] != "g" || !self.aktif.contains(&i) { return false; }
        // {a:"g", n: nomor sampel pertama, p: [x,z, x,z, ...]}
        let n = a["n"].as_u64().unwrap_or(0);
        let v: Vec<f32> = a["p"].as_array().into_iter().flatten().take(16).filter_map(|x| x.as_f64().map(|x| x.clamp(-20.0, 20.0) as f32)).collect();
        for (k, c) in v.chunks_exact(2).enumerate() { self.ps[i].antre.push_back((n.saturating_add(k as u64), c[0], c[1])); }
        if let Some(k) = a["k"].as_array() { let k: Vec<f64> = k.iter().take(8).filter_map(Value::as_f64).collect(); if k.len() == 8 && self.ps[i].aku.len() < 40 { self.ps[i].aku.push_back(k); } }
        false
    }
    fn tick(&mut self, e: &mut Evs) { self.on_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool {
        let Some(t) = self.berikut else { return false };
        // jadwal tetap 60 per detik; yang terlambat dikejar, tertinggal jauh dilewati
        let kini = Instant::now();
        let mut jadwal = t;
        let mut ubah = false;
        for _ in 0..6 {
            ubah |= self.satu(e);
            jadwal += Duration::from_micros(TICK_US);
            if self.ph == Ph::Usai { self.berikut = None; return true; }
            self.jepret(e);
            if jadwal > kini { break; }
        }
        if jadwal < kini { jadwal = kini + Duration::from_micros(TICK_US); }
        self.berikut = Some(jadwal);
        ubah
    }
    fn deadline(&self) -> Option<Instant> { self.berikut }

    fn view(&self, _viewer: u32) -> Value {
        let ms = |s: f32| (s * 1000.0) as u64;
        let sisi = |s: usize| self.anggota(s).iter().map(|&i| self.ps[i].id).collect::<Vec<_>>();
        let juara = (self.ph == Ph::Usai).then(|| if self.skor[0] > self.skor[1] { 0 } else { 1 });
        json!({
            "phase": match self.ph { Ph::Hitung => "hitung", Ph::Main => "main", Ph::Gol => "gol", Ph::Usai => "over" },
            "no": self.no, "left_ms": if matches!(self.ph, Ph::Hitung | Ph::Gol) { ms(self.sisa) } else { 0 },
            "skor": self.skor, "target": self.target, "jam_ms": self.berjam.then(|| ms(self.jam)), "emas": self.emas,
            "sisi": [sisi(0), sisi(1)], "aktif": self.aktif.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(), "bergilir": self.serentak < 4 && self.ps.len() > 2,
            "r": [self.radius(0), self.radius(1)],
            "efek": self.efek.iter().map(|x| json!({"lebar": ms(x.lebar), "besar": ms(x.besar), "tameng": ms(x.tameng)})).collect::<Vec<_>>(),
            "benda": self.benda.as_ref().map(|b| json!({"id": b.id, "jenis": JENIS[b.jenis].1, "x": r3(b.x), "z": r3(b.z)})),
            "keping": self.ks.iter().map(|k| json!([r3(k.x), r3(k.z), r3(k.vx), r3(k.vz)])).collect::<Vec<_>>(),
            "pesan": self.pesan, "juara": juara, "winners": juara.map(sisi).unwrap_or_default(),
            "players": self.ps.iter().map(|p| json!({"id": p.id, "name": p.nama, "sisi": p.sisi, "gol": p.gol, "jaga": p.jaga, "bot": p.bot, "on": p.on, "m": [r3(p.m.x), r3(p.m.z)]})).collect::<Vec<_>>(),
        })
    }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(p) = self.ps.iter_mut().find(|p| p.id == id) { p.on = on; p.antre.clear(); }
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| {
            let juara = if self.skor[0] > self.skor[1] { 0 } else { 1 };
            json!({"scores": self.ps.iter().map(|p| json!([p.id, self.skor[p.sisi] as i64 + if p.sisi == juara { 100 } else { 0 }])).collect::<Vec<_>>()})
        })
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn buat(n: u32, s: Value) -> Hoki { Hoki::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s) }
    /// menjalankan `detik` waktu permainan tanpa menunggu jam; berhenti kalau selesai
    fn main(h: &mut Hoki, detik: f32) -> Vec<String> {
        let mut e = vec![];
        for _ in 0..(detik * 60.0) as usize { if h.ph == Ph::Usai { break; } h.satu(&mut e); }
        e.iter().map(|x| x.msg["k"].as_str().unwrap().to_string()).collect()
    }
    fn lawan_bot(n: u32, lv: u8, s: Value) -> Hoki { let mut s = s; s["bot_ids"] = json!((1..=n).collect::<Vec<_>>()); s["bot_level"] = json!(lv); buat(n, s) }

    /// bot bermain sampai selesai di semua susunan dan tingkat, tanpa keping tertahan terus-menerus
    #[test]
    fn bot_sampai_selesai() {
        for lv in 1..=3 { for n in 2..=8 { for serentak in ["1", "2", "semua"] {
            let mut h = lawan_bot(n, lv, json!({"serentak": serentak, "menit": 0, "target": 5}));
            let k = main(&mut h, 900.0);
            assert!(h.ph == Ph::Usai, "lv {lv} n {n} {serentak}: skor {:?}", h.skor);
            let lama = k.iter().filter(|x| *x == "lama").count();
            assert!(lama <= 12, "lv {lv} n {n} {serentak}: keping ditahan {lama}x");
            assert_eq!(h.skor.iter().max(), Some(&5));
            let r = h.result().unwrap();
            assert_eq!(r["scores"].as_array().unwrap().len(), n as usize);
        }}}
    }
    #[test]
    #[ignore] // ukur: lama pertandingan dan jumlah gol
    fn ukur_bot() {
        for lv in 1..=3 { for (n, s) in [(2, "semua"), (4, "semua"), (8, "semua"), (4, "1")] {
            let (mut t, mut l) = (0u64, 0);
            for _ in 0..8 { let mut h = lawan_bot(n, lv, json!({"serentak": s, "menit": 0, "target": 7})); l += main(&mut h, 3000.0).iter().filter(|x| *x == "lama").count(); t += h.n; }
            println!("lv {lv} n {n} {s}: {} dtk per pertandingan, {:.1} kali ditahan", t / 480, l as f32 / 8.0);
        }}
    }
    #[test]
    fn bot_sulit_lebih_kuat() {
        let mut beda = 0i32;
        for _ in 0..12 {
            let mut h = lawan_bot(2, 3, json!({"menit": 0, "target": 7, "kejutan": "0"}));
            // pihak 1 dimainkan bot yang "terputus" = tingkat mudah
            h.ps[1].bot = false; h.ps[1].on = false;
            main(&mut h, 900.0);
            beda += h.skor[0] as i32 - h.skor[1] as i32;
        }
        assert!(beda > 24, "selisih gol 12 pertandingan: {beda}");
    }
    #[test]
    fn bergantian_dan_timpang() {
        let mut h = buat(5, json!({"serentak": "1"}));
        assert_eq!(h.aktif.len(), 2);
        let awal = h.aktif.clone();
        h.ph = Ph::Main; h.gol(0, 0, &mut vec![]); main(&mut h, RAYA + 0.1);
        assert!(h.aktif.iter().all(|i| !awal.contains(i)), "pemain berganti setelah gol");
        let h = buat(3, json!({}));
        assert_eq!(h.aktif.len(), 3);
        assert!(h.radius(1) > h.radius(0), "yang sendirian dapat pemukul lebih besar");
        assert_eq!(buat(8, json!({"serentak": "2"})).aktif.len(), 4);
    }
    #[test]
    fn gerak_dan_ack() {
        let mut h = buat(2, json!({}));
        let id = h.ps[0].id;
        assert!(!h.action(id, true, &json!({"a": "g", "n": 10, "p": [0.5, 6.0, 1.0, 5.8]}), &mut vec![]));
        h.satu(&mut vec![]); assert_eq!(h.ps[0].ack, 10);
        h.satu(&mut vec![]); assert_eq!(h.ps[0].ack, 11);
        // tidak bisa menyeberang garis tengah atau melompat jauh
        for k in 0..60 { h.action(id, true, &json!({"a": "g", "n": 12 + k, "p": [0.0, -9.0]}), &mut vec![]); h.satu(&mut vec![]); }
        assert!((h.ps[0].m.z - h.ps[0].m.r).abs() < 0.01);
        h.action(id, true, &json!({"a": "g", "n": 99, "p": ["x", null, 3]}), &mut vec![]);
        h.action(99, false, &json!({"a": "g", "n": 1, "p": [0, 0]}), &mut vec![]);
        // kiriman menumpuk dikejar, tidak membuat pemukul tertinggal
        for k in 0..20 { h.action(id, true, &json!({"a": "g", "n": 200 + 2 * k, "p": [0.0, 5.0, 0.0, 5.0]}), &mut vec![]); }
        for _ in 0..30 { h.satu(&mut vec![]); } assert!(h.ps[0].antre.len() <= 2, "{}", h.ps[0].antre.len());
    }
    /// pukulan yang terlambat sampai diakui; yang mengada-ada tidak
    #[test]
    fn klaim_pukulan() {
        let siap = || { let mut h = buat(2, json!({"kejutan": "0"})); h.ph = Ph::Main; h.ks = vec![Keping { x: 3.0, z: 6.0, vx: 0.0, vz: 2.0 }]; h.n = 1000; h };
        let kirim = |h: &mut Hoki, k: Value| { let id = h.ps[0].id; h.action(id, true, &json!({"a": "g", "n": 1, "p": [], "k": k}), &mut vec![]); h.satu(&mut vec![]); };
        let mut h = siap(); let s = h.seg;
        kirim(&mut h, json!([0, 990, s, 0.5, 4.0, 2.0, -18.0, 7]));
        assert!(h.ks[0].vz < -15.0 && (h.ks[0].z - 0.7).abs() < 0.3 && h.akhir[0] == Some(0) && h.ps[0].klaim == 7, "{:?}", h.ks[0]);
        // terlalu lama, belum terjadi, keping lama, di sisi lawan, terlalu cepat, terlalu jauh, bukan angka
        for k in [json!([0, 900, s, 0.5, 4.0, 2.0, -18.0, 8]), json!([0, 1009, s, 0.5, 4.0, 2.0, -18.0, 8]), json!([0, 990, s + 1, 0.5, 4.0, 2.0, -18.0, 8]), json!([0, 990, s, 0.5, -4.0, 2.0, -18.0, 8]),
            json!([0, 990, s, 0.5, 4.0, 2.0, -80.0, 8]), json!([0, 1001, s, 0.0, 1.0, 2.0, -18.0, 8]), json!([3, 990, s, 0.5, 4.0, 2.0, -18.0, 8]), json!(["x", null]), json!([-1, -1, -1, 0, 0, 0, 0, -1])] {
            let mut h = siap(); kirim(&mut h, k.clone()); assert!(h.ks[0].vz > 1.5 && h.ks[0].z > 6.0, "{k}");
        }
    }
    #[test]
    fn waktu_habis_dan_gol_emas() {
        let mut h = buat(2, json!({"menit": 1, "kejutan": "0"}));
        h.ph = Ph::Main; h.jam = 0.01; main(&mut h, 0.1);
        assert!(h.emas && h.ph == Ph::Main);
        h.gol(1, 0, &mut vec![]);
        assert!(h.ph == Ph::Usai && h.view(1)["winners"] == json!([h.ps[0].id]));
        let mut h = buat(2, json!({"menit": 1}));
        h.skor = [2, 1]; h.ph = Ph::Main; h.jam = 0.01; main(&mut h, 0.1);
        assert!(h.ph == Ph::Usai);
    }
    #[test]
    fn kejutan_bekerja() {
        for j in 0..4 {
            let mut h = buat(2, json!({}));
            h.ph = Ph::Main; h.akhir = vec![Some(0)]; h.muncul = 99.0; // tanpa kejutan acak yang ikut terambil
            let mut e = vec![];
            h.ambil(Benda { id: 1, jenis: j, x: 0.0, z: 0.0, umur: 1.0 }, 0, &mut e);
            assert_eq!(e[0].msg["k"], "ambil");
            match JENIS[j].0 {
                Jenis::Ganda => assert_eq!(h.ks.len(), 2),
                Jenis::Lebar => assert!(h.gawang().lebar[1] > 2.0 && h.gawang().lebar[0] < 2.0),
                Jenis::Besar => assert!(h.ps[0].m.rt > 1.2 && h.ps[1].m.r < 1.0),
                Jenis::Tameng => assert!(h.gawang().tameng[0]),
            }
            main(&mut h, 13.0);
            assert!(h.gawang().lebar[1] < 2.0 && !h.gawang().tameng[0]);
        }
    }
    #[test]
    fn keping_tidak_boleh_ditahan() {
        let mut h = buat(2, json!({"kejutan": "0"}));
        h.ph = Ph::Main; h.beri(0);
        // ditiup ke seberang melewati pemukul yang menghalangi, tanpa meloncat
        h.ps[0].m = Pemukul::baru(0.0, 1.2, RM, 0);
        let (mut e, mut z) = (vec![], h.ks[0].z);
        for _ in 0..(10 * 60) { h.satu(&mut e); assert!((h.ks[0].z - z).abs() < 0.3, "{z} -> {}", h.ks[0].z); z = h.ks[0].z; }
        assert!(e.iter().any(|x| x.msg["k"] == "lama") && h.ks[0].z < -1.5 && h.ks[0].vz.abs() < 5.0 && h.tiup.is_none(), "{:?}", h.ks[0]);
    }
}
