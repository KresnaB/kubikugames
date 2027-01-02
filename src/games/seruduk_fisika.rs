//! Fisika "Seruduk!": hewan gempal saling dorong di arena ubin segi enam yang runtuh. Satu sumber untuk server dan browser
//! (dirakit ke `web/src/assets/seruduk/seruduk.wasm` oleh `node web/wasm/build.mjs`), tanpa pustaka luar dan tanpa angka acak bebas:
//! runtuhnya ubin, angin, putaran piring, dan jatuhnya batu dihitung dari benih ronde, jadi semua layar melihat hal yang sama.
pub const TICK: f32 = 1.0 / 60.0;
/// jari-jari badan dan ubin
pub const R: f32 = 0.62;
pub const S: f32 = 1.0;
pub const LAJU: f32 = 5.2;
pub const ISI_PENUH: f32 = 0.9; // detik sampai tenaga penuh
pub const GETAR: f32 = 2.0; // ubin bergetar sebelum jatuh
pub const MULAI_RUNTUH: f32 = 25.0;
pub const SISA_TENGAH: f32 = 75.0;
pub const HABIS: f32 = 90.0;
#[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
pub const BATU_TANDA: f32 = 1.6;
pub const BATU_R: f32 = 2.1;
pub const DENTUM_LAJU: f32 = 9.0;
pub const KUDA_LAMA: f32 = 1.0;
pub const KUDA_JEDA: f32 = 3.0;
const AKAR3: f32 = 1.732_050_8;

pub const JALAN: u8 = 0;
pub const ISI: u8 = 1;
pub const LESAT: u8 = 2;
pub const LIMBUNG: u8 = 3; // terpental, tidak terkendali
pub const KUDA: u8 = 4;
pub const JATUH: u8 = 5;
pub const ABSEN: u8 = 6;
pub const LELAH: u8 = 7; // serudukannya meleset
pub const TURUN: u8 = 8; // muncul lagi dari atas

/// tombol
pub const T_SERUDUK: u8 = 1;
pub const T_KUDA: u8 = 2;

pub const ARENA: [&str; 12] = ["tatami", "es", "atap", "piring", "jembatan", "kawah", "kapal", "permen", "gurun", "jamur", "panggung", "antariksa"];
const ES: usize = 1;
const ATAP: usize = 2;
const PIRING: usize = 3;
const JEMBATAN: usize = 4;
const KAWAH: usize = 5;
const KAPAL: usize = 6; // geladaknya miring bergantian
const PERMEN: usize = 7; // ban berjalan yang berbalik arah
const GURUN: usize = 8; // tiang batu: pelindung, atau penghalang bagi yang melesat
const JAMUR: usize = 9; // jamur memantulkan
const PANGGUNG: usize = 10; // dentuman dari tengah, ditahan dengan kuda-kuda
const ANTARIKSA: usize = 11; // melayang jauh, tetapi masih bisa dikendalikan

/// kelebihan dan kekurangan karakter. 1 = rata-rata; `isi` pengali lama mengisi tenaga (makin kecil makin cepat)
#[derive(Clone, Copy, Debug)]
pub struct Sifat { pub laju: f32, pub tenaga: f32, pub tahan: f32, pub isi: f32, pub besar: f32 }
const fn sf(laju: f32, tenaga: f32, tahan: f32, isi: f32, besar: f32) -> Sifat { Sifat { laju, tenaga, tahan, isi, besar } }
/// urutannya sama dengan HEWAN di serudukHewan.js; keahlian khasnya ditulis di sebelahnya
pub const SIFAT: [Sifat; 16] = [
    sf(0.98, 1.121, 0.975, 1.130, 1.03), // banteng: tenaga penuh memukul lebih keras
    sf(0.96, 0.990, 1.085, 1.200, 1.05), // badak: tahan pukulan selama mengisi dan melesat
    sf(1.02, 0.875, 0.985, 1.010, 1.00), // domba: cepat pulih saat terpental
    sf(0.96, 0.965, 1.080, 1.180, 1.05), // beruang: dorongan badannya berat
    sf(0.94, 0.900, 1.025, 1.100, 1.03), // panda: olengnya pelan-pelan hilang
    sf(1.07, 1.085, 0.960, 0.880, 0.97), // babi: tidak lelah saat meleset
    sf(0.93, 0.988, 1.051, 1.101, 1.05), // kuda nil: tangkisannya melontarkan
    sf(0.90, 1.065, 1.086, 1.229, 1.08), // gajah: pukulannya mengguncang yang di dekat sasaran
    sf(1.17, 0.985, 0.980, 0.600, 0.93), // kelinci: melesat lebih jauh
    sf(0.90, 1.012, 1.138, 1.050, 1.00), // kura-kura: kuda-kudanya menangkis dari segala arah
    sf(0.95, 0.820, 1.015, 1.060, 0.97), // landak: yang menyeruduknya ikut terpental
    sf(1.08, 1.060, 0.960, 0.770, 0.95), // katak: melesat melompati lubang
    sf(1.04, 1.090, 0.895, 1.010, 0.95), // ayam jago: makin oleng makin galak
    sf(1.09, 0.990, 0.940, 0.920, 1.00), // harimau: serudukan kilatnya sudah kuat
    sf(1.01, 1.030, 0.995, 0.870, 0.97), // pinguin: bisa berbelok saat melesat, tidak terpeleset
    sf(0.97, 1.060, 1.000, 1.020, 1.02), // buaya: dari belakang jauh lebih sakit
];
const BANTENG: u8 = 0;
const BADAK: u8 = 1;
const DOMBA: u8 = 2;
const BERUANG: u8 = 3;
const PANDA: u8 = 4;
const BABI: u8 = 5;
const KUDA_NIL: u8 = 6;
const GAJAH: u8 = 7;
pub const KELINCI: u8 = 8;
const KURA: u8 = 9;
const LANDAK: u8 = 10;
const KATAK: u8 = 11;
const JAGO: u8 = 12;
const HARIMAU: u8 = 13;
const PINGUIN: u8 = 14;
const BUAYA: u8 = 15;
pub fn sifat(kar: u8) -> Sifat { SIFAT.get(kar as usize).copied().unwrap_or(sf(1.0, 1.0, 1.0, 1.0, 1.0)) }

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Ev { Lesat, Hantam, Tangkis, Jatuh, Batu, Tabrak, Pantul, Dentum }

#[derive(Clone, Copy, Default, Debug)]
pub struct Badan {
    pub x: f32, pub y: f32, pub z: f32, pub vx: f32, pub vy: f32, pub vz: f32,
    pub hx: f32, pub hz: f32, // arah hadap
    pub mode: u8, pub t: f32, pub isi: f32, pub oleng: f32,
    pub kd: f32, pub jeda: f32, // sisa jeda kuda-kuda dan seruduk
    pub besar: f32, pub lengket: f32, pub tinju: f32, // sisa waktu item
    pub skala: f32, pub ax: f32, pub az: f32, pub tombol: u8,
}
#[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
pub const ANGKA: usize = 21;
#[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
pub const KEPALA: usize = 5;

#[derive(Clone, Copy, Debug)]
pub struct Ubin { pub x: f32, pub z: f32, pub jatuh: f32 }
/// tiang atau jamur; ikut jatuh bersama ubinnya
#[derive(Clone, Copy, Debug)]
pub struct Rintang { pub x: f32, pub z: f32, pub r: f32, pub jatuh: f32 }

#[derive(Clone)]
pub struct Dunia {
    pub arena: usize, pub benih: u32, pub rr: f32, pub n: u32,
    /// t = jam bahaya (angin, batu, putaran); jam = jam runtuh, bisa dipercepat lewat `cepat`
    pub t: f32, pub jam: f32, pub cepat: f32, pub beku: bool,
    pub ubin: Vec<Ubin>, pub rintang: Vec<Rintang>, pub b: Vec<Badan>, pub tim: Vec<u8>, pub kar: Vec<u8>,
    pub ev: Vec<(Ev, usize, usize, f32)>, pub kena: Vec<(usize, usize)>,
}

/// 0..1 dari benih dan nomor
pub fn acak(benih: u32, i: u32) -> f32 {
    let mut h = benih.wrapping_mul(0x9E37_79B1) ^ i.wrapping_mul(0x85EB_CA77);
    h ^= h >> 15; h = h.wrapping_mul(0x2C1B_3C6D); h ^= h >> 12; h = h.wrapping_mul(0x297A_2D39); h ^= h >> 15;
    (h >> 8) as f32 / 16_777_216.0
}
fn dalam_hex(dx: f32, dz: f32, lebih: f32) -> bool {
    let (dx, dz) = (dx.abs(), dz.abs());
    dx.max(dx * 0.5 + dz * AKAR3 / 2.0) <= AKAR3 / 2.0 * S + lebih
}
fn menuju(v: &mut f32, w: &mut f32, tx: f32, tz: f32, maks: f32) {
    let (dx, dz) = (tx - *v, tz - *w);
    let d = dx.hypot(dz);
    let k = if d > maks { maks / d } else { 1.0 };
    *v += dx * k; *w += dz * k;
}

impl Dunia {
    /// `runtuh` = false untuk mode Rebut Tengah: lantainya utuh terus
    pub fn baru(arena: usize, benih: u32, n: usize, runtuh: bool) -> Dunia {
        let arena = arena.min(ARENA.len() - 1);
        let rr = match n { 0..=2 => 6.3, 3..=4 => 7.3, 5..=6 => 8.5, _ => 9.5 } * if arena == JEMBATAN { 1.2 } else { 1.0 };
        let ada = |x: f32, z: f32| match arena {
            ATAP => x.abs() <= rr * 1.14 && z.abs() <= rr * 0.8,
            JEMBATAN => (x.abs() - rr * 0.62).hypot(z) <= rr * 0.5 || (z.abs() <= 1.6 && x.abs() < rr * 0.62),
            KAPAL => x.abs() <= rr * 1.3 && z.abs() <= rr * 0.8 * (1.0 - (x / (rr * 1.42)).powi(2)).max(0.0).sqrt(),
            PERMEN => x.abs() <= rr * 1.06 && z.abs() <= rr * 0.86,
            PANGGUNG => { let (x, z) = (x.abs(), z.abs()); z.max(z * 0.5 + x * AKAR3 / 2.0) <= rr * 0.92 }
            JAMUR => x.hypot(z) <= rr * (0.95 + 0.13 * (3.0 * z.atan2(x)).cos()),
            ANTARIKSA => x.hypot(z) <= rr * (0.92 + 0.2 * (5.0 * z.atan2(x)).sin()),
            _ => x.hypot(z) <= rr,
        };
        let mut ubin = vec![];
        for r in -9i32..=9 { for q in -14i32..=14 {
            let (x, z) = (AKAR3 * S * (q as f32 + r as f32 / 2.0), 1.5 * S * r as f32);
            if ada(x, z) { ubin.push(Ubin { x, z, jatuh: f32::MAX }); }
        } }
        if arena == KAWAH { // beberapa lubang tetap, tidak di tengah dan tidak berdempetan
            let mut lubang: Vec<(f32, f32)> = vec![];
            for i in 0..40 {
                if lubang.len() >= 3 + n / 3 { break; }
                let u = ubin[(acak(benih, 900 + i) * ubin.len() as f32) as usize % ubin.len()];
                let d = u.x.hypot(u.z);
                if d > 2.9 && d < rr - 1.2 && lubang.iter().all(|l| (l.0 - u.x).hypot(l.1 - u.z) > 3.2) { lubang.push((u.x, u.z)); ubin.retain(|v| (v.x, v.z) != (u.x, u.z)); }
            }
        }
        if runtuh {
            let mut urut: Vec<(f32, usize)> = ubin.iter().enumerate().map(|(i, u)| (u.x.hypot(u.z) / rr + acak(benih, i as u32) * 0.24, i)).collect();
            urut.sort_by(|a, b| b.0.total_cmp(&a.0));
            // tujuh ubin terdekat dari tengah bertahan paling akhir
            let mut dekat: Vec<usize> = (0..ubin.len()).collect();
            dekat.sort_by(|&a, &b| ubin[a].x.hypot(ubin[a].z).total_cmp(&ubin[b].x.hypot(ubin[b].z)));
            dekat.truncate(7);
            let luar: Vec<usize> = urut.iter().map(|u| u.1).filter(|i| !dekat.contains(i)).collect();
            for (k, &i) in luar.iter().enumerate() { ubin[i].jatuh = MULAI_RUNTUH + GETAR + (SISA_TENGAH - MULAI_RUNTUH - GETAR) * k as f32 / luar.len() as f32; }
            for (k, &i) in dekat.iter().rev().enumerate() { ubin[i].jatuh = HABIS + k as f32 * 0.25; }
        }
        let mut d = Dunia { arena, benih, rr, n: 0, t: 0.0, jam: 0.0, cepat: 1.0, beku: false, ubin, rintang: vec![], b: vec![], tim: (0..n).map(|i| i as u8).collect(), kar: vec![u8::MAX; n], ev: vec![], kena: vec![] };
        let putar = acak(benih, 77) * std::f32::consts::TAU;
        for i in 0..n {
            let (s, c) = (putar + i as f32 / n as f32 * std::f32::consts::TAU).sin_cos();
            let (mut x, mut z) = (c * rr * 0.62, s * rr * 0.62);
            if arena == JEMBATAN { // berselang di kedua pulau
                let k = if i % 2 == 0 { 1.0 } else { -1.0 };
                let m = n.div_ceil(2).max(1);
                let (s, c) = (putar + (i / 2) as f32 / m as f32 * std::f32::consts::TAU).sin_cos();
                let q = if m == 1 { 0.0 } else { rr * 0.27 };
                (x, z) = (k * rr * 0.62 + c * q, s * q);
            }
            let (x, z) = d.terdekat(x, z, 0.0);
            let h = x.hypot(z).max(0.1);
            d.b.push(Badan { x, z, hx: -x / h, hz: -z / h, skala: 1.0, ..Default::default() });
        }
        if arena == GURUN || arena == JAMUR { // di luar lingkaran tengah, berjauhan, dan tidak menempel pada tempat mulai
            let r = if arena == GURUN { 0.62 } else { 0.78 };
            for i in 0..90 {
                if d.rintang.len() >= 3 + n / 2 { break; }
                let u = d.ubin[(acak(benih, 1200 + i) * d.ubin.len() as f32) as usize % d.ubin.len()];
                let q = u.x.hypot(u.z);
                if q > 3.1 && q < rr - 1.0 && d.rintang.iter().all(|l| (l.x - u.x).hypot(l.z - u.z) > 3.0) && d.b.iter().all(|b| (b.x - u.x).hypot(b.z - u.z) > 1.7) { d.rintang.push(Rintang { x: u.x, z: u.z, r, jatuh: u.jatuh }); }
            }
        }
        d
    }

    /// titik tengah ubin yang masih aman paling dekat (koordinat dunia)
    pub fn terdekat(&self, x: f32, z: f32, dlm: f32) -> (f32, f32) {
        let (lx, lz) = self.ke_lantai(x, z);
        let u = self.ubin.iter().filter(|u| u.jatuh > self.jam + dlm).min_by(|a, b| (a.x - lx).hypot(a.z - lz).total_cmp(&(b.x - lx).hypot(b.z - lz)));
        u.map_or((0.0, 0.0), |u| self.ke_dunia(u.x, u.z))
    }
    /// sudut piring putar: berayun bolak-balik
    pub fn sudut(&self) -> f32 { if self.arena == PIRING { 1.5 * (1.0 - (self.t * std::f32::consts::TAU / 24.0).cos()) } else { 0.0 } }
    fn putaran(&self) -> f32 { if self.arena == PIRING { 1.5 * std::f32::consts::TAU / 24.0 * (self.t * std::f32::consts::TAU / 24.0).sin() } else { 0.0 } }
    pub fn ke_lantai(&self, x: f32, z: f32) -> (f32, f32) { let (s, c) = self.sudut().sin_cos(); (x * c + z * s, -x * s + z * c) }
    pub fn ke_dunia(&self, x: f32, z: f32) -> (f32, f32) { let (s, c) = self.sudut().sin_cos(); (x * c - z * s, x * s + z * c) }
    /// ada lantai di titik ini, dan masih ada `dlm` detik lagi
    pub fn aman(&self, x: f32, z: f32, dlm: f32) -> bool {
        let (lx, lz) = self.ke_lantai(x, z);
        self.ubin.iter().any(|u| u.jatuh > self.jam + dlm && dalam_hex(lx - u.x, lz - u.z, 0.16))
    }
    /// (arah x, arah z, kuat 0..1, tanda akan bertiup)
    pub fn angin(&self) -> (f32, f32, f32, bool) {
        if self.arena != ATAP { return (0.0, 0.0, 0.0, false); }
        let (k, u) = ((self.t / 9.0).floor(), self.t % 9.0);
        let (s, c) = (acak(self.benih, 500 + k as u32) * std::f32::consts::TAU).sin_cos();
        let kuat = if u > 5.0 { ((u - 5.0) * 2.5).min((9.0 - u) * 2.5).clamp(0.0, 1.0) } else { 0.0 };
        (c, s, kuat, u > 3.3 && u <= 5.0)
    }
    /// geladak miring: semua meluncur ke sisi yang rendah. Berayun teratur, jadi bisa dibaca
    pub fn miring(&self) -> (f32, f32) {
        if self.arena != KAPAL { return (0.0, 0.0); }
        let (a, b) = (self.t * std::f32::consts::TAU / 9.0, self.t * std::f32::consts::TAU / 23.0);
        (b.sin() * 0.9, a.sin() * 2.3)
    }
    /// laju ban berjalan di baris z; lajur bersebelahan berlawanan arah dan semuanya berbalik tiap 9 detik
    pub fn ban(&self, z: f32) -> f32 {
        if self.arena != PERMEN { return 0.0; }
        let k = ((z + 2.25) / 4.5).floor() as i32;
        (if k % 2 == 0 { 1.0 } else { -1.0 }) * 2.1 * (3.0 * (self.t * std::f32::consts::TAU / 18.0).sin()).clamp(-1.0, 1.0)
    }
    /// dentuman pengeras suara: (nomor, jari-jari gelombang sekarang; negatif = detik sampai berbunyi)
    pub fn dentum(&self) -> Option<(u32, f32)> {
        if self.arena != PANGGUNG { return None; }
        let k = ((self.t - 4.0) / 7.0).floor().max(0.0);
        let u = self.t - 6.0 - k * 7.0;
        if u < 0.0 { Some((k as u32, u)) } else if u * DENTUM_LAJU < self.rr * 1.3 { Some((k as u32, u * DENTUM_LAJU)) } else { None }
    }
    /// batu ke-k: (x, z, saat mendarat)
    pub fn batu(&self, k: u32) -> Option<(f32, f32, f32)> {
        if self.arena != KAWAH { return None; }
        let saat = if k < 12 { 5.0 + k as f32 * 2.6 } else { 36.2 + (k - 12) as f32 * 1.8 };
        // makin lama makin ke tengah, mengikuti lantai yang tersisa
        let jauh = self.rr * (1.0 - ((saat - MULAI_RUNTUH) / (SISA_TENGAH - MULAI_RUNTUH)).clamp(0.0, 1.0) * 0.72);
        let (s, c) = (acak(self.benih, 2000 + k * 2) * std::f32::consts::TAU).sin_cos();
        let q = acak(self.benih, 2001 + k * 2).sqrt() * jauh;
        Some((c * q, s * q, saat))
    }

    pub fn masukan(&mut self, i: usize, ax: f32, az: f32, tombol: u8) {
        let Some(b) = self.b.get_mut(i) else { return };
        let (ax, az) = if ax.is_finite() && az.is_finite() { (ax, az) } else { (0.0, 0.0) };
        let d = ax.hypot(az).max(1.0);
        (b.ax, b.az, b.tombol) = (ax / d, az / d, tombol & 3);
    }
    /// hentakan dari luar (bantal, klakson, batu, kulit pisang)
    pub fn hentak(&mut self, i: usize, vx: f32, vz: f32, oleng: f32, lama: f32) {
        let (licin, kar) = (self.licin(), self.kar[i]);
        let b = &mut self.b[i];
        if !berdiri(b) { return; }
        let k = (1.0 + b.oleng * 0.6) * licin / tahan(b, kar) * if b.mode == KUDA { 0.35 } else { 1.0 };
        b.vx += vx * k; b.vz += vz * k;
        b.oleng = (b.oleng + oleng).min(2.0);
        if b.mode != KUDA { b.mode = LIMBUNG; b.t = lama * bila(kar == DOMBA, PULIH); b.isi = 0.0; }
    }
    fn licin(&self) -> f32 { match self.arena { ES => 0.78, ANTARIKSA => 0.86, _ => 1.0 } }

    pub fn langkah(&mut self) {
        let dt = TICK;
        self.n += 1;
        self.ev.clear(); self.kena.clear();
        let lalu = self.t;
        if !self.beku { self.t += dt; self.jam += dt * self.cepat; }
        let (cengkeram, gesek): (f32, f32) = match self.arena { ES => (8.5, 6.5), ANTARIKSA => (26.0, 6.5), _ => (40.0, 12.0) };
        let melayang = self.arena == ANTARIKSA;
        let w = if self.beku { 0.0 } else { self.putaran() };
        let (wx, wz, wk, _) = self.angin();
        let tiup = if self.beku { 0.0 } else { wk * 2.5 };
        let (gx, gz) = if self.beku { (0.0, 0.0) } else { self.miring() };
        for i in 0..self.b.len() {
            let ban = if self.beku { 0.0 } else { self.ban(self.b[i].z) };
            let (kar, sf) = (self.kar[i], sifat(self.kar[i]));
            let cengkeram = if kar == PINGUIN { cengkeram.max(20.0) } else { cengkeram };
            let b = &mut self.b[i];
            for v in [&mut b.kd, &mut b.jeda, &mut b.besar, &mut b.lengket, &mut b.tinju] { *v = (*v - dt).max(0.0); }
            if kar == PANDA && b.mode != LIMBUNG { b.oleng = (b.oleng - 0.014 * dt).max(0.0); }
            b.skala += (sf.besar * (if b.besar > 0.0 { 1.38 } else { 1.0 }) - b.skala).clamp(-2.5 * dt, 2.5 * dt);
            match b.mode {
                ABSEN => continue,
                JATUH => {
                    b.vy -= if melayang { 11.0 } else { 24.0 } * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
                    b.vx *= 0.985; b.vz *= 0.985;
                    if b.y < -14.0 { b.mode = ABSEN; b.y = -14.0; }
                    continue;
                }
                TURUN => { b.y -= 11.0 * dt; if b.y <= 0.0 { b.y = 0.0; b.mode = JALAN; } }
                _ => {}
            }
            // hadap
            let putar = match b.mode { JALAN | TURUN => 15.0, ISI => 7.0, KUDA => 5.0, LESAT => if kar == PINGUIN { 6.0 } else { 1.5 }, _ => 0.0 } / if b.mode == LESAT { 1.0 } else { sf.isi };
            if putar > 0.0 && b.ax.hypot(b.az) > 0.15 {
                let (k, d) = (b.hx * b.az - b.hz * b.ax, b.hx * b.ax + b.hz * b.az);
                let (s, c) = k.atan2(d).clamp(-putar * dt, putar * dt).sin_cos();
                let (x, z) = (b.hx * c - b.hz * s, b.hx * s + b.hz * c);
                let p = x.hypot(z).max(1e-4);
                (b.hx, b.hz) = (x / p, z / p);
            }
            // pindah keadaan
            b.t = (b.t - dt).max(0.0);
            match b.mode {
                JALAN | ISI if b.tombol & T_KUDA != 0 && b.kd <= 0.0 => { b.mode = KUDA; b.t = KUDA_LAMA; b.isi = 0.0; }
                JALAN if b.tombol & T_SERUDUK != 0 && b.jeda <= 0.0 => { b.mode = ISI; b.isi = 0.0; }
                ISI => {
                    b.isi = (b.isi + dt / (ISI_PENUH * sf.isi)).min(1.0);
                    if b.tombol & T_SERUDUK == 0 && b.isi >= 0.12 { b.mode = LESAT; b.t = (0.2 + 0.16 * b.isi) * bila(kar == KELINCI, 1.25); self.ev.push((Ev::Lesat, i, i, b.isi)); }
                }
                LESAT if b.t <= 0.0 => { b.mode = LELAH; b.t = if kar == BABI { 0.18 } else { 0.6 }; b.isi = 0.0; b.vx *= 0.45; b.vz *= 0.45; }
                KUDA if b.t <= 0.0 || (b.tombol & T_KUDA == 0 && b.t < KUDA_LAMA - 0.2) => { b.mode = JALAN; b.kd = KUDA_JEDA; }
                LIMBUNG | LELAH if b.t <= 0.0 => b.mode = JALAN,
                _ => {}
            }
            // laju
            let laju = LAJU * sf.laju * if b.besar > 0.0 { 0.8 } else { 1.0 };
            let (k, tarik) = match b.mode { JALAN | TURUN => (laju, cengkeram), ISI => (laju * 0.45, cengkeram), KUDA => (0.0, cengkeram * 0.8), LELAH => (laju * 0.2, cengkeram * 0.35), LIMBUNG => (laju * if melayang { 0.75 } else { 0.3 }, gesek), _ => (0.0, gesek) };
            let bawa = if b.mode == KUDA { 0.25 } else { 1.0 } / if b.lengket > 0.0 { 2.0 } else { 1.0 };
            let (lx, lz) = (-w * b.z + (wx * tiup + gx) * bawa + ban, w * b.x + (wz * tiup + gz) * bawa); // lantai yang berputar, ban, kemiringan, dan angin ikut membawa
            if b.mode == LESAT { let v = 9.0 + 5.5 * b.isi; b.vx = b.hx * v + lx; b.vz = b.hz * v + lz; }
            else { menuju(&mut b.vx, &mut b.vz, b.ax * k + lx, b.az * k + lz, tarik * dt); }
            b.x += b.vx * dt; b.z += b.vz * dt;
        }
        self.urus_rintang();
        for i in 0..self.b.len() { for j in i + 1..self.b.len() { self.bentur(i, j); } }
        for i in 0..self.b.len() {
            if !berdiri(&self.b[i]) || self.b[i].mode == TURUN || (self.kar[i] == KATAK && self.b[i].mode == LESAT) { continue; }
            if !self.aman(self.b[i].x, self.b[i].z, 0.0) {
                let b = &mut self.b[i];
                b.mode = JATUH; b.vy = 0.0; b.isi = 0.0; b.vx *= 0.8; b.vz *= 0.8;
                self.ev.push((Ev::Jatuh, i, i, 0.0));
            }
        }
        if let Some((k, r)) = self.dentum().filter(|d| !self.beku && d.1 >= 0.0) {
            let dulu = r - DENTUM_LAJU * dt;
            if dulu < 0.0 { self.ev.push((Ev::Dentum, k as usize, 0, 1.0)); }
            for i in 0..self.b.len() {
                let (x, z) = (self.b[i].x, self.b[i].z);
                let d = x.hypot(z);
                if d > dulu && d <= r && !matches!(self.b[i].mode, TURUN | KUDA) { let q = d.max(0.3); self.hentak(i, x / q * 5.4, z / q * 5.4, 0.05, 0.4); }
            }
        }
        if self.arena == KAWAH && !self.beku {
            for k in 0..60 {
                let Some((x, z, saat)) = self.batu(k) else { break };
                if saat > self.t { break; }
                if saat <= lalu { continue; }
                self.ev.push((Ev::Batu, k as usize, 0, 1.0));
                for i in 0..self.b.len() {
                    let (dx, dz) = (self.b[i].x - x, self.b[i].z - z);
                    let d = dx.hypot(dz);
                    if d < BATU_R + R * 0.5 && self.b[i].mode != TURUN { let (k, p) = (8.5 * (1.0 - d / 5.0), d.max(0.2)); self.hentak(i, dx / p * k, dz / p * k, 0.16, 0.5); }
                }
            }
        }
    }

    fn urus_rintang(&mut self) {
        for i in 0..self.b.len() { for k in 0..self.rintang.len() {
            let (q, b) = (self.rintang[k], &mut self.b[i]);
            if q.jatuh <= self.jam || !berdiri(b) || b.mode == TURUN { continue; }
            let (dx, dz) = (b.x - q.x, b.z - q.z);
            let (d, rr) = (dx.hypot(dz), R * b.skala + q.r);
            if d >= rr { continue; }
            let (nx, nz) = if d > 1e-4 { (dx / d, dz / d) } else { (1.0, 0.0) };
            (b.x, b.z) = (q.x + nx * rr, q.z + nz * rr);
            let v = b.vx * nx + b.vz * nz;
            if v >= 0.0 { continue; }
            if self.arena == JAMUR {
                let u = b.hx * nx + b.hz * nz;
                if b.mode == KUDA { b.vx -= v * nx; b.vz -= v * nz; continue; }
                let kuat = (-v).max(7.0);
                b.vx += (kuat - v) * nx; b.vz += (kuat - v) * nz;
                if b.mode == LESAT { // memantul tetap melesat: serudukan bisa dibelokkan lewat jamur
                    if u < 0.0 { b.hx -= 2.0 * u * nx; b.hz -= 2.0 * u * nz; }
                    b.t = b.t.max(0.16);
                } else { b.mode = LIMBUNG; b.t = 0.28; b.isi = 0.0; }
                self.ev.push((Ev::Pantul, i, k, kuat));
            } else if b.mode == LESAT && b.hx * nx + b.hz * nz < -0.5 {
                (b.vx, b.vz, b.mode, b.t, b.isi) = (nx * 3.5, nz * 3.5, LIMBUNG, 0.7, 0.0);
                b.oleng = (b.oleng + 0.08).min(2.0);
                self.ev.push((Ev::Tabrak, i, k, 6.0));
            } else {
                let e = if b.mode == LIMBUNG && v < -3.5 { 1.5 } else { 1.0 };
                b.vx -= e * v * nx; b.vz -= e * v * nz;
                if e > 1.0 { b.oleng = (b.oleng + 0.04).min(2.0); self.ev.push((Ev::Tabrak, i, k, -v)); }
            }
        } }
    }

    fn bentur(&mut self, i: usize, j: usize) {
        let (a, b) = (self.b[i], self.b[j]);
        if !berdiri(&a) || !berdiri(&b) || a.mode == TURUN || b.mode == TURUN { return; }
        let (dx, dz) = (b.x - a.x, b.z - a.z);
        let (d, rr) = (dx.hypot(dz), R * (a.skala + b.skala));
        if d >= rr { return; }
        let (nx, nz) = if d > 1e-4 { (dx / d, dz / d) } else { (1.0, 0.0) };
        self.kena.push((i, j));
        let (ma, mb) = (massa(&a, self.kar[i]), massa(&b, self.kar[j]));
        let (pa, pb) = (mb / (ma + mb), ma / (ma + mb));
        let q = rr - d;
        self.b[i].x -= nx * q * pa; self.b[i].z -= nz * q * pa;
        self.b[j].x += nx * q * pb; self.b[j].z += nz * q * pb;
        let (ia, ib) = (a.mode == LESAT && a.hx * nx + a.hz * nz > 0.3, b.mode == LESAT && -(b.hx * nx + b.hz * nz) > 0.3);
        if ia { self.hantam(i, j, a, b, nx, nz, if ib { 0.8 } else { 1.0 }); }
        if ib { self.hantam(j, i, b, a, -nx, -nz, if ia { 0.8 } else { 1.0 }); }
        if ia || ib { return; }
        let v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if v < 0.0 {
            let e = if a.mode == LIMBUNG || b.mode == LIMBUNG { 1.45 } else { 1.1 }; // yang terpental menular ke yang ditabraknya
            self.b[i].vx += e * v * nx * pa; self.b[i].vz += e * v * nz * pa;
            self.b[j].vx -= e * v * nx * pb; self.b[j].vz -= e * v * nz * pb;
        }
    }
    /// i menyeruduk j; n = arah dari i ke j. `a` dan `b` adalah keadaan sebelum benturan
    fn hantam(&mut self, i: usize, j: usize, a: Badan, b: Badan, nx: f32, nz: f32, kali: f32) {
        let (licin, ka, kb) = (self.licin(), self.kar[i], self.kar[j]);
        if b.mode == KUDA && (kb == KURA || -(b.hx * nx + b.hz * nz) > 0.3) {
            let p = (7.0 + 2.5 * a.isi) * (1.0 + a.oleng * 0.9) * licin / tahan(&a, ka) * bila(kb == KUDA_NIL, 1.4);
            let x = &mut self.b[i];
            x.vx = -nx * p; x.vz = -nz * p; x.mode = LIMBUNG; x.t = 0.55 * bila(ka == DOMBA, PULIH); x.isi = 0.0; x.tinju = 0.0; x.oleng = (x.oleng + 0.15).min(2.0);
            let y = &mut self.b[j];
            y.mode = JALAN; y.kd = 1.2; y.vx = nx * 0.8; y.vz = nz * 0.8;
            self.ev.push((Ev::Tangkis, j, i, p));
            return;
        }
        let kawan = self.tim[i] == self.tim[j];
        let setengah = if kawan { 0.5 } else { 1.0 };
        let isi = if ka == HARIMAU { 0.3 + 0.7 * a.isi } else { a.isi };
        let belakang = b.hx * nx + b.hz * nz > 0.3;
        let ahli = bila(ka == BANTENG && a.isi > 0.99, 1.15) * bila(ka == BUAYA && belakang, 1.3) * bila(ka == JAGO, 1.0 + 0.3 * a.oleng);
        let p = (3.8 + 4.0 * isi) * sifat(ka).tenaga * ahli * if a.tinju > 0.0 { 1.7 } else { 1.0 } * if a.besar > 0.0 { 1.25 } else { 1.0 } * setengah * kali * licin;
        let (x, z) = (a.hx * 0.65 + nx * 0.35, a.hz * 0.65 + nz * 0.35);
        let u = x.hypot(z).max(0.01);
        let v = (p * (1.0 + b.oleng * 0.85) / tahan(&b, kb)).min(24.0);
        let y = &mut self.b[j];
        y.vx = x / u * v; y.vz = z / u * v; y.mode = LIMBUNG; y.t = (0.35 + 0.3 * a.isi) * bila(kb == DOMBA, PULIH); y.isi = 0.0;
        y.oleng = (y.oleng + (0.1 + 0.12 * a.isi) * setengah).min(2.0);
        let k = &mut self.b[i];
        if k.mode == LESAT { k.mode = JALAN; k.vx = a.hx * 1.5; k.vz = a.hz * 1.5; k.isi = 0.0; }
        k.jeda = 0.3; k.tinju = 0.0;
        if kb == LANDAK && !kawan {
            let (q, k) = (1.7 * licin / tahan(&a, ka), &mut self.b[i]);
            (k.vx, k.vz, k.mode, k.t) = (-nx * q, -nz * q, LIMBUNG, 0.3); k.oleng = (k.oleng + 0.05).min(2.0);
        }
        if ka == GAJAH {
            for m in 0..self.b.len() {
                let (dx, dz) = (self.b[m].x - b.x, self.b[m].z - b.z);
                let d = dx.hypot(dz).max(0.2);
                if m != i && m != j && d < 2.3 && self.tim[m] != self.tim[i] && self.b[m].mode != TURUN { self.hentak(m, dx / d * p * 0.5, dz / d * p * 0.5, 0.04, 0.3); self.kena.push((i, m)); }
            }
        }
        self.ev.push((Ev::Hantam, i, j, v));
    }

    /// seluruh keadaan sebagai deretan angka, untuk dikirim dan dimuat di browser
    pub fn simpan(&self, o: &mut Vec<f32>) {
        o.clear();
        o.extend([self.n as f32, self.t, self.jam, self.cepat, self.beku as u8 as f32]);
        for b in &self.b {
            o.extend([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.hx, b.hz, b.mode as f32, b.t, b.isi, b.oleng, b.kd, b.jeda, b.besar, b.lengket, b.tinju, b.skala, b.ax, b.az, b.tombol as f32]);
        }
    }
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn muat(&mut self, o: &[f32]) {
        if o.len() != KEPALA + self.b.len() * ANGKA { return; }
        (self.n, self.t, self.jam, self.cepat, self.beku) = (o[0] as u32, o[1], o[2], o[3], o[4] > 0.5);
        for (b, v) in self.b.iter_mut().zip(o[KEPALA..].chunks_exact(ANGKA)) {
            *b = Badan { x: v[0], y: v[1], z: v[2], vx: v[3], vy: v[4], vz: v[5], hx: v[6], hz: v[7], mode: v[8] as u8, t: v[9], isi: v[10], oleng: v[11], kd: v[12], jeda: v[13], besar: v[14], lengket: v[15], tinju: v[16], skala: v[17], ax: v[18], az: v[19], tombol: v[20] as u8 };
        }
    }
}

/// masih di arena (bukan sedang jatuh atau absen)
pub fn berdiri(b: &Badan) -> bool { b.mode != JATUH && b.mode != ABSEN }
fn bila(c: bool, v: f32) -> f32 { if c { v } else { 1.0 } }
const PULIH: f32 = 0.6;
fn massa(b: &Badan, kar: u8) -> f32 { bila(b.mode == KUDA, 10.0) * bila(b.besar > 0.0, 2.2) * bila(b.lengket > 0.0, 1.8) * bila(kar == BERUANG && b.mode == JALAN, 1.5) * sifat(kar).besar.powi(2) }
fn tahan(b: &Badan, kar: u8) -> f32 { bila(b.besar > 0.0, 1.5) * bila(b.lengket > 0.0, 1.7) * bila(kar == BADAK && matches!(b.mode, ISI | LESAT), 1.45) * sifat(kar).tahan }

#[cfg(test)]
mod t {
    use super::*;
    fn dua(jarak: f32) -> Dunia {
        let mut d = Dunia::baru(0, 7, 2, true);
        for (i, k) in [-1.0f32, 1.0].into_iter().enumerate() { d.b[i] = Badan { x: k * jarak / 2.0, hx: -k, skala: 1.0, ..Default::default() }; }
        d
    }
    fn jalan(d: &mut Dunia, n: usize, mut f: impl FnMut(&mut Dunia, usize)) -> Vec<(Ev, usize, usize, f32)> {
        let mut e = vec![];
        for k in 0..n { f(d, k); d.langkah(); e.extend(d.ev.iter().copied()); }
        e
    }
    #[test]
    fn seruduk_makin_lama_makin_jauh_dan_oleng_menumpuk() {
        let pukul = |tahan: usize, oleng: f32| {
            let mut d = dua(2.4);
            d.b[1].oleng = oleng;
            let e = jalan(&mut d, 150, |d, k| d.masukan(0, 0.0, 0.0, (k < tahan) as u8));
            assert_eq!(e.iter().filter(|x| x.0 == Ev::Hantam).count(), 1);
            (d.b[1].x, d.b[1].oleng)
        };
        let (a, b, c) = (pukul(8, 0.0), pukul(60, 0.0), pukul(8, 1.0));
        assert!(a.0 > 1.6 && b.0 > a.0 + 1.2 && c.0 > a.0 + 0.8, "{a:?} {b:?} {c:?}");
        assert!(a.1 > 0.1 && b.1 > a.1);
    }
    #[test]
    fn kuda_kuda_menangkis_depan_saja() {
        let mut d = dua(2.4);
        let e = jalan(&mut d, 90, |d, k| { d.masukan(0, 0.0, 0.0, (k < 30) as u8); d.masukan(1, 0.0, 0.0, if k > 10 { T_KUDA } else { 0 }); });
        assert!(e.iter().any(|x| x.0 == Ev::Tangkis && x.1 == 1) && d.b[0].x < -2.0 && d.b[1].x.abs() < 1.6, "{:?}", d.b[0].x);
        let mut d = dua(2.4);
        d.b[1].hx = 1.0; // membelakangi
        let e = jalan(&mut d, 90, |d, k| { d.masukan(0, 0.0, 0.0, (k < 30) as u8); d.masukan(1, 0.0, 0.0, if k > 10 { T_KUDA } else { 0 }); });
        assert!(e.iter().any(|x| x.0 == Ev::Hantam), "{e:?}");
        // paling lama satu detik, lalu jeda tiga detik
        let mut d = dua(4.0);
        let mut lama = 0;
        jalan(&mut d, 230, |d, _| { d.masukan(1, 0.0, 0.0, T_KUDA); lama += (d.b[1].mode == KUDA) as usize; });
        assert!((58..=62).contains(&lama), "{lama}");
    }
    #[test]
    fn meleset_membuat_lelah_dan_keluar_arena_jatuh() {
        let mut d = dua(4.0);
        d.b[0].hx = 0.0; d.b[0].hz = 1.0;
        let mut lelah = 0;
        jalan(&mut d, 120, |d, k| { d.masukan(0, 0.0, 0.0, (k < 20) as u8); lelah += (d.b[0].mode == LELAH) as usize; });
        assert!((34..=38).contains(&lelah), "{lelah}");
        let mut d = dua(4.0);
        let e = jalan(&mut d, 300, |d, _| d.masukan(0, -1.0, 0.0, 0));
        assert!(e.iter().any(|x| x.0 == Ev::Jatuh && x.1 == 0) && d.b[0].mode == ABSEN);
    }
    #[test]
    fn berjalan_mendorong_yang_diam() {
        let mut d = dua(1.4);
        jalan(&mut d, 60, |d, _| d.masukan(0, 1.0, 0.0, 0));
        assert!(d.b[1].x > 1.6, "{}", d.b[1].x);
        let mut d = dua(1.4);
        jalan(&mut d, 50, |d, _| { d.masukan(0, 1.0, 0.0, 0); d.masukan(1, 0.0, 0.0, T_KUDA); });
        assert!(d.b[1].x < 1.2, "kuda-kuda menahan dorongan: {}", d.b[1].x);
    }
    #[test]
    fn kawan_terdorong_setengah() {
        let v = |tim: u8| { let mut d = dua(2.0); d.tim[1] = tim; jalan(&mut d, 120, |d, k| d.masukan(0, 0.0, 0.0, (k < 40) as u8)); d.b[1].x };
        assert!(v(0) < v(1) - 0.7);
    }
    /// semua arena: lantai cukup, pemain mulai di tempat aman dan berjauhan, ubin runtuh dari luar dan habis tepat waktu
    #[test]
    fn arena_sah() {
        for a in 0..ARENA.len() { for n in 2..=8 { for benih in 0..12 {
            let d = Dunia::baru(a, benih * 7919 + 1, n, true);
            assert!((35..=180).contains(&d.ubin.len()), "{} {n}: {}", ARENA[a], d.ubin.len());
            for i in 0..n {
                assert!(d.aman(d.b[i].x, d.b[i].z, 26.0) && (d.b[i].hx.hypot(d.b[i].hz) - 1.0).abs() < 0.01);
                for j in 0..i { assert!((d.b[i].x - d.b[j].x).hypot(d.b[i].z - d.b[j].z) > 1.6, "{} {n} benih {benih}", ARENA[a]); }
            }
            let sisa = |t: f32| d.ubin.iter().filter(|u| u.jatuh > t).count();
            assert_eq!((sisa(26.9), sisa(75.1), sisa(92.0)), (d.ubin.len(), 7, 0));
        } } }
    }
    #[test]
    fn simpan_dan_muat_sama_persis() {
        for a in 0..ARENA.len() {
            let mut d = Dunia::baru(a, 42, 6, true); d.kar = (0..6).map(|i| ((a * 5 + i * 3) % SIFAT.len()) as u8).collect();
            let isi = |d: &mut Dunia, k: usize| for i in 0..6 { d.masukan(i, acak(i as u32, k as u32 / 20) * 2.0 - 1.0, acak(i as u32 + 9, k as u32 / 20) * 2.0 - 1.0, (acak(i as u32 + 50, k as u32 / 25) * 4.0) as u8) };
            jalan(&mut d, 400, isi);
            let (mut v, mut s, mut akhir) = (vec![], Dunia::baru(a, 42, 6, true), vec![]);
            s.kar.clone_from(&d.kar);
            d.simpan(&mut v); s.muat(&v);
            jalan(&mut d, 300, isi); jalan(&mut s, 300, isi);
            d.simpan(&mut v); s.simpan(&mut akhir);
            assert_eq!(v, akhir, "{}", ARENA[a]);
        }
    }
    #[test]
    fn piring_membawa_dan_angin_mendorong() {
        let mut d = Dunia::baru(PIRING, 3, 2, true);
        let (x, z) = (d.b[0].x, d.b[0].z); let awal = d.ke_lantai(x, z);
        jalan(&mut d, 360, |_, _| {});
        let kini = d.ke_lantai(d.b[0].x, d.b[0].z);
        assert!((d.b[0].x - x).hypot(d.b[0].z - z) > 2.0 && (kini.0 - awal.0).hypot(kini.1 - awal.1) < 0.8);
        let mut d = Dunia::baru(ATAP, 3, 2, true);
        let (x, z) = (d.b[0].x, d.b[0].z);
        jalan(&mut d, 60 * 7, |_, _| {});
        assert!((d.b[0].x - x).hypot(d.b[0].z - z) > 2.0);
    }
    /// 0 menyeruduk 1 setelah mengisi `isi` tick; `atur` mengubah keadaan awal, `b` = tombol yang ditahan 1
    fn adu(ka: u8, kb: u8, isi: usize, b: u8, atur: impl Fn(&mut Dunia)) -> (Dunia, Vec<(Ev, usize, usize, f32)>) {
        let mut d = dua(2.4);
        (d.kar[0], d.kar[1]) = (ka, kb); atur(&mut d);
        let e = jalan(&mut d, 110, |d, k| { d.masukan(0, 0.0, 0.0, (k < isi) as u8); d.masukan(1, 0.0, 0.0, if k > 10 { b } else { 0 }); });
        (d, e)
    }
    #[test]
    fn keahlian_bekerja() {
        const N: u8 = u8::MAX; // tanpa keahlian
        let kuat = |ka: u8, kb: u8, isi: usize, atur: &dyn Fn(&mut Dunia)| adu(ka, kb, isi, 0, atur).1.iter().find(|x| x.0 == Ev::Hantam).expect("kena").3 / sifat(ka).tenaga * sifat(kb).tahan;
        let biasa = |_: &mut Dunia| {};
        let (kilat, penuh) = (kuat(N, N, 8, &biasa), kuat(N, N, 66, &biasa));
        assert!(kuat(BANTENG, N, 75, &biasa) > penuh * 1.12 && kuat(BANTENG, N, 8, &biasa) < kilat * 1.02);
        assert!(kuat(HARIMAU, N, 8, &biasa) > kilat * 1.12 && kuat(HARIMAU, N, 75, &biasa) < penuh * 1.02);
        let dari_belakang = |d: &mut Dunia| d.b[1].hx = 1.0;
        assert!(kuat(BUAYA, N, 75, &dari_belakang) > penuh * 1.25 && kuat(BUAYA, N, 75, &biasa) < penuh * 1.02);
        let oleng = |d: &mut Dunia| d.b[0].oleng = 1.0;
        assert!(kuat(JAGO, N, 75, &oleng) > penuh * 1.25 && kuat(JAGO, N, 75, &biasa) < penuh * 1.02);
        // landak: penyeruduknya ikut terpental
        let (a, b) = (adu(N, LANDAK, 40, 0, biasa).0.b[0], adu(N, N, 40, 0, biasa).0.b[0]);
        assert!(a.x < b.x - 0.08 && a.oleng > b.oleng, "{} {}", a.x, b.x);
        // kura-kura menangkis dari belakang, kuda nil melontarkan lebih jauh
        assert!(adu(N, KURA, 30, T_KUDA, dari_belakang).1.iter().any(|x| x.0 == Ev::Tangkis) && adu(N, N, 30, T_KUDA, dari_belakang).1.iter().all(|x| x.0 != Ev::Tangkis));
        assert!(adu(N, KUDA_NIL, 30, T_KUDA, biasa).0.b[0].x < adu(N, N, 30, T_KUDA, biasa).0.b[0].x - 0.5);
        // panda pulih dari oleng, yang lain tidak
        let sisa = |k: u8| { let mut d = dua(4.0); d.kar[0] = k; d.b[0].oleng = 1.0; jalan(&mut d, 600, |_, _| {}); d.b[0].oleng };
        assert!(sisa(PANDA) < 0.9 && sisa(N) == 1.0);
        // domba cepat berdiri lagi, babi tidak lelah, kelinci melesat lebih jauh, badak kukuh selama mengisi
        let lama = |k: u8, mode: u8| { let mut d = dua(3.0); d.kar[1] = k; d.kar[0] = k; if mode == LELAH { d.b[0].hx = 0.0; d.b[0].hz = 1.0; } let mut n = 0; jalan(&mut d, 130, |d, t| { d.masukan(0, 0.0, 0.0, (t < 30) as u8); n += (d.b[(mode == LIMBUNG) as usize].mode == mode) as u32; }); n };
        assert!(lama(DOMBA, LIMBUNG) * 3 < lama(N, LIMBUNG) * 2 && lama(BABI, LELAH) * 2 < lama(N, LELAH));
        let jauh = |k: u8| { let mut d = dua(4.0); d.kar[0] = k; d.b[0].hx = 0.0; d.b[0].hz = 1.0; let mut z = 0.0f32; jalan(&mut d, 60, |d, t| { d.masukan(0, 0.0, 0.0, (t < 20) as u8); if d.b[0].mode == LESAT { z = d.b[0].z; } }); z };
        assert!(jauh(KELINCI) > jauh(N) * 1.15);
        let dorong = |k: u8, mode: u8| { let mut d = dua(3.0); d.kar[1] = k; d.b[1].mode = mode; d.hentak(1, 5.0, 0.0, 0.0, 0.5); d.b[1].vx * sifat(k).tahan };
        assert!(dorong(BADAK, ISI) < dorong(BADAK, JALAN) * 0.75 && dorong(N, ISI) == dorong(N, JALAN));
        // beruang: berjalan menempel saja sudah mendorong
        let geser = |k: u8| { let mut d = dua(1.4); d.kar[0] = k; jalan(&mut d, 40, |d, _| { d.masukan(0, 1.0, 0.0, 0); d.masukan(1, -1.0, 0.0, 0); }); d.b[1].x };
        assert!(geser(BERUANG) > geser(N) + 0.15, "{} {}", geser(BERUANG), geser(N));
        // gajah: yang di dekat sasaran ikut terpental
        let dekat = |k: u8| { let mut d = Dunia::baru(0, 7, 3, true); d.kar[0] = k; for (i, x, z) in [(0, -1.2, 0.0), (1, 1.2, 0.0), (2, 1.2, 1.6)] { d.b[i] = Badan { x, z, hx: if i == 0 { 1.0 } else { -1.0 }, skala: 1.0, ..Default::default() }; } jalan(&mut d, 60, |d, t| d.masukan(0, 0.0, 0.0, (t < 30) as u8)); d.b[2].z };
        assert!(dekat(GAJAH) > dekat(N) + 0.25, "{} {}", dekat(GAJAH), dekat(N));
    }
    #[test]
    fn katak_melompati_lubang_dan_pinguin_tidak_terpeleset() {
        let lompat = |k: u8| { let mut d = dua(4.0); d.kar[0] = k; d.b[0].x = 0.0; d.b[1].x = 50.0; let u = d.ubin.iter().position(|u| (u.x - AKAR3).abs() < 0.01 && u.z.abs() < 0.01).unwrap(); d.ubin.remove(u); d.b[0].hx = 1.0; jalan(&mut d, 150, |d, t| d.masukan(0, 0.0, 0.0, (t < 25) as u8)); d.b[0].mode };
        assert!(lompat(KATAK) != JATUH && lompat(KATAK) != ABSEN && lompat(u8::MAX) == ABSEN);
        let es = |k: u8| { let mut d = Dunia::baru(ES, 7, 2, true); d.kar[0] = k; d.b[0] = Badan { x: 0.0, hx: 1.0, skala: 1.0, ..Default::default() }; jalan(&mut d, 20, |d, _| d.masukan(0, 1.0, 0.0, 0)); d.b[0].x };
        assert!(es(PINGUIN) > es(u8::MAX) * 1.3);
    }
    /// tidak ada hewan yang unggul di semua angka, dan tiap hewan punya sisi kuat dan sisi lemah
    #[test]
    fn angka_hewan_berimbang() {
        for (k, a) in SIFAT.iter().enumerate() {
            let v = [a.laju, a.tenaga, a.tahan, 1.0 / a.isi];
            assert!(v.iter().any(|x| *x > 1.0) && v.iter().any(|x| *x < 1.0), "{k}: {v:?}");
            assert!(SIFAT.iter().enumerate().all(|(j, b)| j == k || [b.laju, b.tenaga, b.tahan, 1.0 / b.isi].iter().zip(v).any(|(x, y)| *x < y)), "{k} kalah di semua angka");
            assert!((0.75..1.35).contains(&a.isi) && v[..3].iter().all(|x| (0.8..1.25).contains(x)) || k == KELINCI as usize);
        }
    }
    #[test]
    fn arena_baru_bekerja() {
        // kapal: geladak miring menggeser yang diam, kuda-kuda hampir tidak bergeser
        let geser = |t: u8| { let mut d = Dunia::baru(KAPAL, 3, 2, true); let z = d.b[0].z; let mut n = 0.0f32; jalan(&mut d, 150, |d, k| { d.masukan(0, 0.0, 0.0, if k > 90 { t } else { 0 }); if k == 90 { n = d.b[0].z; } }); (n - z, d.b[0].z - n) };
        assert!(geser(0).0 > 0.8 && geser(T_KUDA).1 < geser(0).1 * 0.6, "{:?} {:?}", geser(0), geser(T_KUDA));
        // permen: lajur tengah dan lajur samping berlawanan, lalu berbalik
        let mut d = Dunia::baru(PERMEN, 3, 2, true);
        d.t = 4.5; let (a, b) = (d.ban(0.0), d.ban(4.0)); d.t = 13.5;
        assert!(a * b < 0.0 && d.ban(0.0) == -a);
        d.t = 3.0; d.b[0].x = 0.0; d.b[0].z = 0.0; jalan(&mut d, 60, |_, _| {});
        assert!(d.b[0].x * a > 1.0);
        // gurun dan jamur: rintangannya di luar tengah, tidak menutupi tempat mulai, dan jatuh bersama ubinnya
        for a in [GURUN, JAMUR] { for n in 2..=8 { for benih in 1..20 {
            let d = Dunia::baru(a, benih * 991, n, true);
            assert!(d.rintang.len() >= 2, "{} {n}", ARENA[a]);
            for q in &d.rintang { assert!(q.x.hypot(q.z) > 3.0 && d.ubin.iter().any(|u| (u.x, u.z, u.jatuh) == (q.x, q.z, q.jatuh)) && d.b.iter().all(|b| (b.x - q.x).hypot(b.z - q.z) > q.r + R)); }
        } } }
        let ke_tiang = |a: usize, tombol: bool| {
            let mut d = Dunia::baru(a, 5, 2, true); let q = d.rintang[0]; d.b[1].x = 50.0;
            d.b[0] = Badan { x: q.x - 3.2, z: q.z, hx: 1.0, skala: 1.0, ..Default::default() }; d.ubin.push(Ubin { x: q.x - 3.2, z: q.z, jatuh: 99.0 }); d.ubin.push(Ubin { x: q.x - 1.8, z: q.z, jatuh: 99.0 });
            let e = jalan(&mut d, 50, |d, k| d.masukan(0, 1.0, 0.0, (tombol && k < 20) as u8));
            (d, e, q)
        };
        let (d, e, q) = ke_tiang(GURUN, true); assert!(e.iter().any(|x| x.0 == Ev::Tabrak) && d.b[0].x < q.x);
        let (d, e, q) = ke_tiang(GURUN, false); assert!(e.iter().all(|x| x.0 != Ev::Tabrak) && (d.b[0].x - q.x).hypot(d.b[0].z - q.z) > q.r + R - 0.01);
        let (d, e, _) = ke_tiang(JAMUR, true); assert!(e.iter().any(|x| x.0 == Ev::Pantul) && d.b[0].hx < 0.0, "serudukan dibelokkan jamur");
        // panggung: dentuman mementalkan yang berdiri, kuda-kuda menahannya
        let dentum = |t: u8| { let mut d = Dunia::baru(PANGGUNG, 3, 2, true); let r = d.b[0].x.hypot(d.b[0].z); let mut e = vec![]; while d.t < 7.0 { let p = if d.t > 6.0 { t } else { 0 }; d.masukan(0, 0.0, 0.0, p); d.langkah(); e.extend(d.ev.iter().copied()); } assert_eq!(e.iter().filter(|x| x.0 == Ev::Dentum).count(), 1); d.b[0].x.hypot(d.b[0].z) - r };
        assert!(dentum(0) > 0.8 && dentum(T_KUDA) < 0.1, "{} {}", dentum(0), dentum(T_KUDA));
        // antariksa: terpental lebih jauh daripada di tatami
        let lontar = |a: usize| { let mut d = Dunia::baru(a, 3, 8, true); d.b[0] = Badan { x: 0.0, z: 0.0, hx: 1.0, skala: 1.0, ..Default::default() }; for i in 1..8 { d.b[i].mode = ABSEN; } d.hentak(0, 7.0, 0.0, 0.0, 0.9); jalan(&mut d, 60, |_, _| {}); d.b[0].x };
        assert!(lontar(ANTARIKSA) > lontar(0) * 1.25);
    }
}
