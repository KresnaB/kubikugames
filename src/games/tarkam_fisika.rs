//! Fisika dan otak pemain bola "Tarkam", 60 langkah per detik. Dipakai server dan, lewat `web/wasm/tarkam`, browser, supaya ramalan klien sama persis.
//! Satuan meter dan detik; x searah panjang lapangan (tim 0 menyerang ke +x), z melebar, y ke atas. Semua undian berasal dari `acak(benih, ...)`,
//! jadi keadaan yang sama selalu berlanjut sama. Yang dikirim lewat jaringan hanya isi `simpan`.
pub const TICK: f32 = 1.0 / 60.0;
pub const R: f32 = 0.14; // jari-jari bola, sedikit lebih besar dari aslinya supaya terbaca dari jauh
const G: f32 = 9.81;
const SERET: f32 = 0.0115; // hambatan udara per meter
const MAGNUS: f32 = 0.0026;
pub const BADAN: f32 = 0.34;

// ---------- lapangan ----------
/// rol = perlambatan bola menggelinding, pantul = sisa laju saat memantul, gesek = cengkeraman bola, lari = laju pemain, cengkeram = percepatan pemain
#[derive(Clone, Copy)]
pub struct Lap { pub id: &'static str, pub rol: f32, pub pantul: f32, pub gesek: f32, pub lari: f32, pub cengkeram: f32, pub dinding: bool, pub angin: f32, pub becek: bool, pub gelombang: f32 }
pub const LAPANGAN: [Lap; 8] = [
    Lap { id: "kelurahan", rol: 1.45, pantul: 0.60, gesek: 0.50, lari: 1.0, cengkeram: 1.0, dinding: false, angin: 0.0, becek: false, gelombang: 0.03 },
    Lap { id: "sawah", rol: 1.9, pantul: 0.56, gesek: 0.60, lari: 0.97, cengkeram: 1.0, dinding: false, angin: 0.0, becek: false, gelombang: 0.11 },
    Lap { id: "pantai", rol: 3.1, pantul: 0.34, gesek: 0.80, lari: 0.90, cengkeram: 0.82, dinding: false, angin: 0.5, becek: false, gelombang: 0.05 },
    Lap { id: "becek", rol: 1.25, pantul: 0.44, gesek: 0.24, lari: 0.96, cengkeram: 0.68, dinding: false, angin: 0.0, becek: true, gelombang: 0.02 },
    Lap { id: "futsal", rol: 0.95, pantul: 0.58, gesek: 0.55, lari: 1.03, cengkeram: 1.15, dinding: true, angin: 0.0, becek: false, gelombang: 0.0 },
    Lap { id: "stadion", rol: 1.15, pantul: 0.62, gesek: 0.50, lari: 1.03, cengkeram: 1.08, dinding: false, angin: 0.0, becek: false, gelombang: 0.0 },
    Lap { id: "atap", rol: 1.05, pantul: 0.70, gesek: 0.62, lari: 1.02, cengkeram: 1.1, dinding: true, angin: 0.7, becek: false, gelombang: 0.0 },
    Lap { id: "kebun", rol: 1.55, pantul: 0.58, gesek: 0.50, lari: 1.0, cengkeram: 0.97, dinding: false, angin: 2.1, becek: false, gelombang: 0.04 },
];
/// setengah panjang, setengah lebar, setengah lebar gawang, tinggi gawang, dalam kotak penalti, setengah lebar kotak
#[derive(Clone, Copy)]
pub struct Ukuran { pub hp: f32, pub hl: f32, pub gw: f32, pub gh: f32, pub kd: f32, pub kl: f32 }
pub fn ukuran(per: usize) -> Ukuran {
    match per {
        0..=5 => Ukuran { hp: 22.0, hl: 13.5, gw: 2.1, gh: 2.15, kd: 7.0, kl: 7.5 },
        6..=7 => Ukuran { hp: 29.0, hl: 18.5, gw: 2.7, gh: 2.3, kd: 9.0, kl: 10.5 },
        _ => Ukuran { hp: 42.0, hl: 27.0, gw: 3.4, gh: 2.44, kd: 13.0, kl: 16.0 },
    }
}
const DALAM_JARING: f32 = 1.6;
const TIANG: f32 = 0.07;
const LAMA_GOL: f32 = 7.2; // perayaan lalu tayangan ulang di layar

/// (maju 0..1, samping -1..1); urutan 0 selalu kiper
pub fn susunan(per: usize) -> &'static [(f32, f32)] {
    match per {
        0..=5 => &[(0.0, 0.0), (0.27, 0.0), (0.5, -0.66), (0.5, 0.66), (0.74, 0.0)],
        6..=7 => &[(0.0, 0.0), (0.25, -0.42), (0.25, 0.42), (0.5, -0.72), (0.46, 0.0), (0.5, 0.72), (0.75, 0.0)],
        _ => &[(0.0, 0.0), (0.25, -0.76), (0.2, -0.26), (0.2, 0.26), (0.25, 0.76), (0.5, -0.74), (0.43, -0.24), (0.43, 0.24), (0.5, 0.74), (0.74, -0.26), (0.74, 0.26)],
    }
}
/// kubangan di lapangan becek: (x, z, jari-jari) dalam bagian setengah ukuran lapangan
pub const KUBANGAN: [(f32, f32, f32); 6] = [(-0.55, 0.45, 2.6), (-0.2, -0.5, 2.1), (0.12, 0.15, 2.9), (0.42, -0.35, 2.3), (0.68, 0.5, 2.0), (-0.78, -0.25, 1.9)];

// ---------- keadaan ----------
pub const NORMAL: u8 = 0;
pub const TENDANG: u8 = 1;
pub const SUNDUL: u8 = 2;
pub const REBUT: u8 = 3;
pub const SELUNCUR: u8 = 4;
pub const JATUH: u8 = 5;
pub const SELAM: u8 = 6;
pub const PEGANG: u8 = 7;
pub const LEMPAR: u8 = 8;
pub const RAYA: u8 = 9;
pub const ABSEN: u8 = 10;
pub const OLENG: u8 = 11;
pub const TANGKAP: u8 = 12;

pub const OPER: u8 = 1;
pub const TEMBAK: u8 = 2;
pub const UMPAN: u8 = 3;
pub const TEROBOS: u8 = 4;
pub const SAPU: u8 = 5;

pub const T_LARI: u8 = 1;
pub const T_OPER: u8 = 2;
pub const T_TEMBAK: u8 = 4;
pub const T_UMPAN: u8 = 8;
pub const T_TEROBOS: u8 = 16;
pub const T_GANTI: u8 = 32;
pub const TIDUR: u8 = 64; // orangnya terputus: pemainnya dijalankan otak

/// babak permainan: bola sedang ditata, menunggu penendang, hidup, gol, turun minum, selesai, baru saja keluar
pub const F_SIAP: u8 = 0;
pub const F_TUNGGU: u8 = 1;
pub const F_MAIN: u8 = 2;
pub const F_GOL: u8 = 3;
pub const F_JEDA: u8 = 4;
pub const F_TAMAT: u8 = 5;
pub const F_MATI: u8 = 6;

pub const B_MULA: u8 = 0;
pub const B_LEMPAR: u8 = 1;
pub const B_GAWANG: u8 = 2;
pub const B_POJOK: u8 = 3;
pub const B_BEBAS: u8 = 4;
pub const B_PENALTI: u8 = 5;

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Ev { Tendang, Sentuh, Pantul, Tiang, Jaring, Hadang, Rebut, Seluncur, Jatuh, Tangkap, Tepis, Gol, Keluar, Peluit, Kartu, Dinding, Luput, Adu }
pub type Kej = (Ev, i32, i32, f32);

#[derive(Clone, Copy, Default)]
pub struct Bola { pub x: f32, pub y: f32, pub z: f32, pub vx: f32, pub vy: f32, pub vz: f32, pub wx: f32, pub wy: f32, pub wz: f32 }
/// h = arah hadap (rad), t = lama di mode sekarang, niat/nk/na/nt = tendangan yang sudah diniatkan: jenis, kuat, arah, sisa berlakunya
#[derive(Clone, Copy, Default, Debug)]
pub struct Orang { pub x: f32, pub z: f32, pub vx: f32, pub vz: f32, pub h: f32, pub napas: f32, pub mode: u8, pub t: f32, pub niat: u8, pub nk: f32, pub na: f32, pub nt: f32, pub sen: f32, pub kartu: u8, pub lari: bool }
/// satu orang di balik papan ketik: kend = pemain bola yang dikendalikannya
#[derive(Clone, Copy, Default)]
pub struct Kendali { pub tim: u8, pub kend: i32, pub x: f32, pub z: f32, pub b: u8, pub lama: u8, pub isi: f32, pub jk: u8, pub sejak: f32 }
/// kemampuan klub, masing-masing 1..9 dengan jumlah yang sama untuk semua klub
#[derive(Clone, Copy)]
pub struct Klub { pub laju: f32, pub tendang: f32, pub oper: f32, pub tahan: f32 }
/// urutannya sama dengan KLUB di web/src/games/tarkamKlub.js
pub const KLUB: [[u8; 4]; 16] = [
    [5, 5, 5, 5], [4, 7, 4, 5], [5, 4, 7, 4], [7, 5, 4, 4], [4, 5, 5, 6], [5, 6, 5, 4], [6, 6, 3, 5], [5, 4, 6, 5],
    [3, 6, 4, 7], [7, 4, 5, 4], [4, 4, 6, 6], [6, 5, 5, 4], [5, 5, 4, 6], [6, 4, 4, 6], [4, 6, 6, 4], [5, 7, 3, 5],
];
pub fn klub(k: usize) -> Klub { let a = KLUB[k % KLUB.len()]; Klub { laju: a[0] as f32, tendang: a[1] as f32, oper: a[2] as f32, tahan: a[3] as f32 } }

pub struct Laga {
    pub n: u32, pub benih: u32, pub lap: usize, pub per: usize, pub u: Ukuran, pub klub: [Klub; 2], pub level: [u8; 2],
    pub b: Bola, pub o: Vec<Orang>, pub k: Vec<Kendali>,
    pub pem: i32, pub akhir: i32, pub tuju: i32, pub pegang: i32, pub sejak_tendang: f32, pub penembak: i32, pub kuasa: f32, // kuasa = lama pemegang bola sekarang memegangnya
    pub fase: u8, pub ft: f32, pub jam: f32, pub babak: u8, pub paruh: f32, pub skor: [u8; 2],
    pub mati: u8, pub mx: f32, pub mz: f32, pub mt: u8, pub oleh: i32,
    pub adu: u8, pub adu_gol: [u8; 2], pub adu_ke: u8, pub adu_catat: u32, // adu penalti: 1 = berlangsung; catatan 2 bit per tendangan
    pub wajib: bool, pub wasit: bool,
    pub ev: Vec<Kej>,
    ramal: [(f32, f32, f32); 26],
}

pub fn acak(a: u32, b: u32) -> f32 {
    let mut h = a.wrapping_mul(0x9E37_79B9) ^ b.wrapping_mul(0x85EB_CA6B).rotate_left(13);
    h ^= h >> 15; h = h.wrapping_mul(0x2C1B_3C6D); h ^= h >> 12; h = h.wrapping_mul(0x297A_2D39); h ^= h >> 15;
    (h >> 8) as f32 / 16_777_216.0
}
fn batas(x: f32, z: f32, m: f32) -> (f32, f32) { let d = x.hypot(z); if d > m { (x / d * m, z / d * m) } else { (x, z) } }
pub fn beda(a: f32, b: f32) -> f32 { let mut d = (b - a) % std::f32::consts::TAU; if d > std::f32::consts::PI { d -= std::f32::consts::TAU } else if d < -std::f32::consts::PI { d += std::f32::consts::TAU } d }
fn jar(a: (f32, f32), b: (f32, f32)) -> f32 { (a.0 - b.0).hypot(a.1 - b.1) }
/// jarak titik p ke ruas a-b dan letaknya di ruas itu (0..1)
fn ruas(p: (f32, f32), a: (f32, f32), b: (f32, f32)) -> (f32, f32) {
    let (dx, dz) = (b.0 - a.0, b.1 - a.1); let l = (dx * dx + dz * dz).max(1e-6);
    let s = (((p.0 - a.0) * dx + (p.1 - a.1) * dz) / l).clamp(0.0, 1.0);
    (jar(p, (a.0 + dx * s, a.1 + dz * s)), s)
}
/// laju awal supaya menempuh jarak d dalam waktu t melawan hambatan udara
fn awal(d: f32, t: f32) -> f32 { ((SERET * d).exp() - 1.0) / (SERET * t) }

impl Laga {
    /// `orang` = tim tiap pengendali; `wajib` = harus ada pemenang (seri dilanjutkan adu penalti)
    pub fn baru(lap: usize, per: usize, benih: u32, paruh: f32, klub: [Klub; 2], level: [u8; 2], orang: &[u8], wajib: bool, wasit: bool) -> Laga {
        let mut g = Laga {
            n: 0, benih, lap: lap % LAPANGAN.len(), per, u: ukuran(per), klub, level, b: Bola { y: R, ..Default::default() },
            o: vec![Orang { napas: 1.0, ..Default::default() }; per * 2],
            k: orang.iter().map(|t| Kendali { tim: *t, kend: -1, ..Default::default() }).collect(),
            pem: -1, akhir: -1, tuju: -1, pegang: -1, sejak_tendang: 9.0, penembak: -1, kuasa: 0.0, fase: F_SIAP, ft: 0.0, jam: 0.0, babak: 1, paruh, skor: [0; 2],
            mati: B_MULA, mx: 0.0, mz: 0.0, mt: (acak(benih, 1) * 2.0) as u8, oleh: -1, adu: 0, adu_gol: [0; 2], adu_ke: 0, adu_catat: 0, wajib, wasit, ev: vec![], ramal: [(0.0, 0.0, 0.0); 26],
        };
        g.tata_mula(g.mt as usize);
        g
    }
    pub fn tim(&self, i: usize) -> usize { i / self.per }
    fn l(&self) -> &'static Lap { &LAPANGAN[self.lap] }
    pub fn arah(&self, t: usize) -> f32 { if self.adu > 0 { 1.0 } else if t == 0 { 1.0 } else { -1.0 } }
    /// garis gawang yang dijaga tim t
    fn rumah(&self, t: usize) -> f32 { if self.adu > 0 { self.u.hp } else { -self.arah(t) * self.u.hp } }
    fn acak(&self, a: u32) -> f32 { acak(self.benih ^ self.n.wrapping_mul(2_654_435_761), a) }
    fn ngacak(&self, a: u32) -> f32 { self.acak(a) * 2.0 - 1.0 }
    fn bangun(&self, s: usize, t: usize) -> bool { self.k[s].tim as usize == t && self.k[s].b & TIDUR == 0 }
    fn pengendali(&self, i: usize) -> Option<usize> { self.k.iter().position(|k| k.kend == i as i32) }
    fn p(&self, i: usize) -> (f32, f32) { (self.o[i].x, self.o[i].z) }
    fn bp(&self) -> (f32, f32) { (self.b.x, self.b.z) }
    fn ada(&self, i: usize) -> bool { self.o[i].mode != ABSEN }
    fn kiper(&self, i: usize) -> bool { i % self.per == 0 }
    fn sepihak(&self, t: usize) -> std::ops::Range<usize> { t * self.per..(t + 1) * self.per }
    fn sadar(&self, i: usize) -> bool { matches!(self.o[i].mode, NORMAL | TENDANG | PEGANG | LEMPAR) }
    /// laju lari penuh tim ini
    fn laju(&self, i: usize) -> f32 { (6.55 + 0.11 * self.klub[self.tim(i)].laju) * self.l().lari }
    fn di_kotak(&self, t: usize, x: f32, z: f32) -> bool { (x - self.rumah(t)).abs() < self.u.kd && z.abs() < self.u.kl && x.abs() <= self.u.hp + 0.5 }

    // ---------- bola ----------
    fn becek(&self, x: f32, z: f32) -> bool { self.l().becek && KUBANGAN.iter().any(|k| jar((k.0 * self.u.hp, k.1 * self.u.hl), (x, z)) < k.2) }
    fn angin(&self) -> f32 { let a = self.l().angin; if a == 0.0 { 0.0 } else { let t = self.n as f32 * TICK; a * (0.55 + 0.45 * (t * 0.37 + acak(self.benih, 9) * 6.0).sin()) * if acak(self.benih, 10) < 0.5 { 1.0 } else { -1.0 } } }
    fn langkah_bola(&mut self) {
        let v = (self.b.vx * self.b.vx + self.b.vy * self.b.vy + self.b.vz * self.b.vz).sqrt();
        let n = ((v * TICK / 0.13).ceil() as usize).clamp(1, 5);
        let dt = TICK / n as f32;
        for _ in 0..n {
            self.terbang(dt);
            if self.fase == F_MAIN { self.badan(); }
            self.gawang();
            if self.l().dinding { self.pagar(); }
        }
    }
    fn terbang(&mut self, dt: f32) {
        let l = *self.l(); let angin = self.angin();
        let kubangan = self.becek(self.b.x, self.b.z);
        let (n, benih) = (self.n, self.benih);
        let b = &mut self.b;
        let v = (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz).sqrt();
        let tanah = b.y <= R + 0.01 && b.vy.abs() < 0.5;
        let k = SERET * v;
        let (mx, my, mz) = (MAGNUS * (b.wy * b.vz - b.wz * b.vy), MAGNUS * (b.wz * b.vx - b.wx * b.vz), MAGNUS * (b.wx * b.vy - b.wy * b.vx));
        b.vx += (mx - k * b.vx) * dt; b.vz += (mz - k * b.vz + if tanah { 0.0 } else { angin }) * dt;
        if tanah {
            b.y = R; b.vy = 0.0;
            // bola menggeser dulu, lalu gesekan memutarnya sampai menggelinding
            let (sx, sz) = (b.vx + R * b.wz, b.vz - R * b.wx);
            let s = sx.hypot(sz);
            if s > 0.02 {
                let j = (l.gesek * G * dt).min(s * 0.4) / s;
                let (jx, jz) = (-sx * j, -sz * j);
                b.vx += jx; b.vz += jz; b.wx -= 1.5 * jz / R; b.wz += 1.5 * jx / R;
            }
            let h = b.vx.hypot(b.vz);
            let a = (l.rol * (if kubangan { 4.5 } else { 1.0 }) + h * 0.045) * dt;
            let s = if h > a { 1.0 - a / h } else { 0.0 };
            b.vx *= s; b.vz *= s; b.wx *= s; b.wz *= s; b.wy *= 1.0 - 2.5 * dt;
        } else { b.vy += (my - k * b.vy - G) * dt; b.wy *= 1.0 - 0.15 * dt; }
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if b.y < R && b.vy < 0.0 {
            b.y = R;
            let jatuh = -b.vy;
            if jatuh > 0.55 {
                let e = l.pantul * (1.0 - (jatuh * 0.012).min(0.25)) * if kubangan { 0.35 } else { 1.0 };
                let jn = jatuh * (1.0 + e);
                b.vy = jatuh * e;
                let (sx, sz) = (b.vx + R * b.wz, b.vz - R * b.wx);
                let s = sx.hypot(sz).max(1e-4);
                let j = (l.gesek * jn).min(s * 0.4) / s;
                let (jx, jz) = (-sx * j, -sz * j);
                b.vx += jx; b.vz += jz; b.wx -= 1.5 * jz / R; b.wz += 1.5 * jx / R;
                // tanah bergelombang membelokkan pantulan
                if l.gelombang > 0.0 { let g = l.gelombang * jatuh; b.vx += (acak(benih ^ n, 31) * 2.0 - 1.0) * g; b.vz += (acak(benih ^ n, 32) * 2.0 - 1.0) * g; }
                if jatuh > 1.3 { self.ev.push((Ev::Pantul, kubangan as i32, 0, (jatuh / 9.0).min(1.0))); }
            } else { b.vy = 0.0; }
        }
    }
    /// pantulkan bola dari permukaan dengan normal (nx, ny, nz) yang mengarah ke bola
    fn pantulkan(b: &mut Bola, nx: f32, ny: f32, nz: f32, e: f32, licin: f32) -> f32 {
        let v = b.vx * nx + b.vy * ny + b.vz * nz;
        if v >= 0.0 { return 0.0; }
        let (tx, ty, tz) = (b.vx - nx * v, b.vy - ny * v, b.vz - nz * v);
        b.vx = tx * licin - nx * v * e; b.vy = ty * licin - ny * v * e; b.vz = tz * licin - nz * v * e;
        b.wy *= 0.5;
        -v
    }
    fn gawang(&mut self) {
        let u = self.u; let b = &mut self.b; let s = b.x.signum(); let mut ev = None;
        if b.x.abs() < u.hp - 1.0 { return; }
        // dua tiang dan mistar
        for z in [-u.gw, u.gw] {
            let (dx, dz) = (b.x - s * u.hp, b.z - z); let d = dx.hypot(dz);
            if d < R + TIANG && b.y < u.gh + TIANG && d > 1e-4 { let p = R + TIANG - d; b.x += dx / d * p; b.z += dz / d * p; let k = Self::pantulkan(b, dx / d, 0.0, dz / d, 0.62, 0.95); if k > 1.0 { ev = Some((Ev::Tiang, 0, 0, (k / 20.0).min(1.0))); } }
        }
        if b.z.abs() < u.gw + TIANG {
            let (dx, dy) = (b.x - s * u.hp, b.y - u.gh); let d = dx.hypot(dy);
            if d < R + TIANG && d > 1e-4 { let p = R + TIANG - d; b.x += dx / d * p; b.y += dy / d * p; let k = Self::pantulkan(b, dx / d, dy / d, 0.0, 0.62, 0.95); if k > 1.0 { ev = Some((Ev::Tiang, 1, 0, (k / 20.0).min(1.0))); } }
        }
        // jaring: kotak sedalam DALAM_JARING yang meredam hampir semua laju
        let dlm = b.x * s - u.hp;
        if dlm > R && dlm < DALAM_JARING + R * 2.0 && b.y < u.gh + R {
            if b.z.abs() < u.gw {
                let mut k = 0.0f32;
                if dlm > DALAM_JARING - R { b.x = s * (u.hp + DALAM_JARING - R); k = k.max(Self::pantulkan(b, -s, 0.0, 0.0, 0.03, 0.35)); }
                if b.z.abs() > u.gw - R { let t = b.z.signum(); b.z = t * (u.gw - R); k = k.max(Self::pantulkan(b, 0.0, 0.0, -t, 0.12, 0.6)); }
                if b.y > u.gh - R { b.y = u.gh - R; k = k.max(Self::pantulkan(b, 0.0, -1.0, 0.0, 0.1, 0.6)); }
                b.vx *= 0.985; b.vz *= 0.985;
                if k > 1.5 { ev = Some((Ev::Jaring, (s > 0.0) as i32, 0, (k / 18.0).min(1.0))); }
            } else if b.z.abs() < u.gw + R { let t = b.z.signum(); b.z = t * (u.gw + R); let k = Self::pantulkan(b, 0.0, 0.0, t, 0.15, 0.6); if k > 1.5 { ev = Some((Ev::Jaring, (s > 0.0) as i32, 1, (k / 18.0).min(1.0))); } }
        }
        if let Some(e) = ev { self.ev.push(e); }
    }
    fn pagar(&mut self) {
        let u = self.u; let b = &mut self.b; let mut k = 0.0f32;
        let e = if b.y < 1.3 { 0.66 } else { 0.4 };
        if b.z.abs() > u.hl - R { let t = b.z.signum(); b.z = t * (u.hl - R); k = k.max(Self::pantulkan(b, 0.0, 0.0, -t, e, 0.92)); }
        if b.x.abs() > u.hp - R && b.x.abs() < u.hp + R && (b.z.abs() > u.gw || b.y > u.gh) { let t = b.x.signum(); b.x = t * (u.hp - R); k = k.max(Self::pantulkan(b, -t, 0.0, 0.0, e, 0.92)); }
        if b.y > 7.5 { b.y = 7.5; b.vy = -b.vy.abs() * 0.3; }
        if k > 1.0 { let t = (b.y < 1.3) as i32; self.ev.push((Ev::Dinding, t, 0, (k / 18.0).min(1.0))); }
    }
    /// bola kencang membentur badan pemain
    fn badan(&mut self) {
        if self.pegang >= 0 { return; }
        let b = self.b;
        for i in 0..self.o.len() {
            let o = self.o[i];
            if o.sen > 0.0 && i as i32 == self.akhir || !self.ada(i) || b.y > 1.85 || i as i32 == self.pem { continue; }
            let rebah = matches!(o.mode, JATUH | SELUNCUR | SELAM);
            if rebah && b.y > 0.55 { continue; }
            let (dx, dz) = (b.x - o.x, b.z - o.z); let d = dx.hypot(dz);
            if d > BADAN * 0.85 + R || d < 1e-3 { continue; }
            let (rx, rz) = (b.vx - o.vx, b.vz - o.vz);
            let v = rx.hypot(rz);
            let hadap = (o.h.cos() * dx + o.h.sin() * dz) / d;
            if (v < if self.tuju == i as i32 { 24.0 } else { 13.5 } && hadap > -0.2 && self.sadar(i)) || v < 6.5 || rx * dx + rz * dz >= 0.0 { continue; } // pelan: dikontrol, bukan dipantulkan
            let (nx, nz) = (dx / d, dz / d); let p = BADAN * 0.85 + R - d;
            let bb = &mut self.b; bb.x += nx * p; bb.z += nz * p;
            Self::pantulkan(bb, nx, 0.0, nz, 0.32, 0.7); bb.vx += o.vx * 0.3; bb.vz += o.vz * 0.3; bb.vy += v * 0.06;
            self.akhir = i as i32; self.pem = -1; self.tuju = -1; self.penembak = -1;
            self.ev.push((Ev::Hadang, i as i32, 0, (v / 25.0).min(1.0)));
            return;
        }
    }
    /// jalur bola 2,5 detik ke depan per 0,1 detik; dipakai semua pemain untuk memotong atau menjemputnya
    fn ramalkan(&mut self) {
        let (l, mut b) = (*self.l(), self.b);
        self.ramal[0] = (b.x, b.y, b.z);
        for k in 1..26 {
            let h = b.vx.hypot(b.vz);
            let d = 0.1;
            if b.y <= R + 0.02 && b.vy.abs() < 1.2 { let a = (l.rol + h * 0.045 + SERET * h * h) * d; let s = if h > a { 1.0 - a / h } else { 0.0 }; b.vx *= s; b.vz *= s; b.y = R; b.vy = 0.0; }
            else { let s = 1.0 - SERET * h * d; b.vx *= s; b.vz *= s; b.y += b.vy * d - 0.5 * G * d * d; b.vy -= G * d; if b.y < R { b.y = R; b.vy = -b.vy * l.pantul; b.vx *= 0.85; b.vz *= 0.85; } }
            b.x += b.vx * d; b.z += b.vz * d;
            self.ramal[k] = (b.x, b.y, b.z);
        }
    }
    /// (waktu tercepat, titik) pemain i menjangkau bola lepas
    pub fn jemput(&self, i: usize) -> (f32, f32, f32) {
        let o = self.o[i]; let v = self.laju(i) * 0.94;
        for (k, r) in self.ramal.iter().enumerate() {
            let t = k as f32 * 0.1;
            if r.1 > 1.5 { continue; }
            if jar((o.x + o.vx * 0.2, o.z + o.vz * 0.2), (r.0, r.2)) < v * t + 0.55 { return (t, r.0, r.2); }
        }
        let r = self.ramal[25]; (2.5 + jar(self.p(i), (r.0, r.2)) / v, r.0, r.2)
    }

    // ---------- tendangan ----------
    /// kawan terbaik ke arah sudut a: (indeks, titik sasaran)
    fn cari_teman(&self, i: usize, a: f32, jenis: u8, kuat: f32) -> Option<(usize, f32, f32)> {
        let t = self.tim(i); let o = self.p(i); let maju = self.arah(t); let mut ada: Option<(f32, usize, f32, f32)> = None;
        for j in self.sepihak(t) {
            if j == i || !self.ada(j) || matches!(self.o[j].mode, JATUH | SELUNCUR) || (self.kiper(j) && jenis != OPER) { continue; }
            let q = self.o[j]; let d0 = jar(o, (q.x, q.z));
            let (tx, tz) = match jenis {
                TEROBOS => { let m = 3.5 + 5.0 * kuat + d0 * 0.12; let sp = batas(q.vx, q.vz, 6.0); (q.x + sp.0 * 0.5 + maju * m * (1.0 - (sp.1.abs() / 9.0)), q.z + sp.1 * 0.7) }
                UMPAN => (q.x + q.vx * 0.9, q.z + q.vz * 0.9),
                _ => { let w = d0 / 13.0; (q.x + q.vx * w, q.z + q.vz * w) }
            };
            let (tx, tz) = (tx.clamp(-self.u.hp + 0.8, self.u.hp - 0.8), tz.clamp(-self.u.hl + 0.8, self.u.hl - 0.8));
            let d = jar(o, (tx, tz));
            if d < 1.5 { continue; }
            let s = beda(a, (tz - o.1).atan2(tx - o.0)).abs();
            if s > 1.0 { continue; }
            let ideal = if jenis == UMPAN { 10.0 + 22.0 * kuat } else { 7.0 + 20.0 * kuat };
            let n = s * 2.4 + (d - ideal).abs() * 0.028 + if d < 3.0 { 0.5 } else { 0.0 } + if self.kiper(j) { 0.5 } else { 0.0 };
            if ada.is_none_or(|x| n < x.0) { ada = Some((n, j, tx, tz)); }
        }
        ada.map(|x| (x.1, x.2, x.3))
    }
    fn gelinding(&mut self, dx: f32, dz: f32, v: f32) { let b = &mut self.b; b.vx = dx * v; b.vz = dz * v; b.vy = 0.0; b.wx = b.vz / R; b.wz = -b.vx / R; b.wy = 0.0; }
    fn lambung(&mut self, tx: f32, tz: f32, t: f32, ty: f32, putar: f32) {
        let b = &mut self.b; let (dx, dz) = (tx - b.x, tz - b.z); let d = dx.hypot(dz).max(0.3); let v = awal(d, t);
        // belokan karena putaran samping ditebus dari arah awalnya
        let g = 0.5 * MAGNUS * putar * v * t * t / d;
        let (ux, uz) = (dx / d, dz / d);
        b.vx = (ux - uz * g) * v; b.vz = (uz + ux * g) * v; b.vy = (ty - b.y) / t + 0.5 * G * t * 1.02;
        b.wy = putar; b.wx = -uz * 14.0; b.wz = ux * 14.0; // sedikit putaran ke belakang
    }
    /// jarak lawan terdekat dari pemain i
    fn tekan(&self, i: usize) -> f32 { let t = 1 - self.tim(i); self.sepihak(t).filter(|&j| self.ada(j) && self.o[j].mode != JATUH).map(|j| jar(self.p(i), self.p(j))).fold(99.0, f32::min) }
    fn sepak(&mut self, i: usize, jenis: u8, kuat: f32, a: f32, kepala: bool) {
        let t = self.tim(i); let s = self.klub[t]; let o = self.o[i]; let lempar = o.mode == LEMPAR;
        let tek = self.tekan(i);
        let miring = beda(o.h, a).abs();
        let galat = (0.012 + 0.018 * (1.0 - s.oper / 9.0) + if tek < 1.6 { 0.03 } else { 0.0 } + miring * 0.014 + if o.lari { 0.012 } else { 0.0 } + if kepala { 0.06 } else { 0.0 }) * if self.pengendali(i).is_some() { 0.8 } else { [1.9, 1.25, 0.9][self.level[t] as usize % 3] };
        let (r1, r2, r3) = (self.ngacak(41 + i as u32), self.ngacak(81 + i as u32), self.ngacak(121 + i as u32));
        let jenis = if lempar && jenis != OPER && jenis != UMPAN { UMPAN } else { jenis };
        self.tuju = -1; self.penembak = -1;
        match jenis {
            TEMBAK => {
                let gx = self.rumah(1 - t); let b = self.b; let d = (gx - b.x).abs().max(0.6);
                // sasaran mendatar dari arah stik; tanpa arah, ke tempat badan menghadap
                let lurus = (b.z + (gx - b.x) * (a.sin() / (a.cos() * (gx - b.x).signum()).max(0.25)) * (gx - b.x).signum()).clamp(-self.u.gw * 0.86, self.u.gw * 0.86);
                let d3 = jar((b.x, b.z), (gx, lurus));
                let gal = 0.018 + 0.030 * (1.0 - s.tendang / 9.0) + if tek < 1.5 { 0.022 } else { 0.0 } + if o.lari { 0.014 } else { 0.0 } + (kuat - 0.7).max(0.0) * 0.06 + if b.y > 0.5 { 0.03 } else { 0.0 };
                let gal = gal * if self.pengendali(i).is_some() { 1.0 } else { [1.7, 1.15, 0.85][self.level[t] as usize % 3] };
                let tz = lurus + r1 * r1.abs().sqrt() * gal * d3 * 1.45;
                let (v, ty) = if kepala { (10.5 + 4.5 * kuat + s.tendang * 0.15, 0.5 + 1.1 * kuat) } else { (14.5 + 14.5 * kuat + s.tendang * 0.28, 0.25 + 2.75 * (kuat - 0.12).max(0.0).powf(1.5)) };
                let ty = ty + r2 * gal * d3 * 0.7;
                let w = ((SERET * d3).exp() - 1.0) / (SERET * v);
                let putar = if kepala { 0.0 } else { (if tz > b.z { 1.0 } else { -1.0 }) * (1.0 - kuat * 0.6) * (d / 16.0).min(1.0) * 46.0 * (gx - b.x).signum() };
                self.lambung(gx, tz, w.max(0.12), ty.max(0.1), putar);
                self.penembak = i as i32;
            }
            UMPAN | SAPU => {
                let c = if jenis == UMPAN { self.cari_teman(i, a, UMPAN, kuat) } else { None };
                let jauh = (9.0 + 24.0 * kuat) * if lempar { 0.5 } else { 1.0 } * if kepala { 0.45 } else { 1.0 };
                let (tx, tz) = match c { Some((j, x, z)) => { self.tuju = j as i32; (x, z) } None => (o.x + a.cos() * jauh, o.z + a.sin() * jauh) };
                let maks = if lempar { 15.0 } else if kepala { 14.0 } else { 45.0 };
                let (dx, dz) = batas(tx - o.x, tz - o.z, maks); let d = dx.hypot(dz);
                let g = galat * d * 1.5;
                let w = (if lempar { 0.45 } else { 0.72 }) + d * 0.032;
                self.lambung(o.x + dx + r1 * g, o.z + dz + r2 * g, w, if c.is_some() && !lempar { 1.1 } else { 0.4 }, r3 * 6.0);
            }
            _ => {
                let c = self.cari_teman(i, a, jenis, kuat);
                let (tx, tz) = match c { Some((j, x, z)) => { self.tuju = j as i32; (x, z) } None => (o.x + a.cos() * (6.0 + 16.0 * kuat), o.z + a.sin() * (6.0 + 16.0 * kuat)) };
                let b = self.b; let (dx, dz) = (tx - b.x, tz - b.z); let d = dx.hypot(dz).max(0.5);
                if lempar || kepala { let (dx, dz) = batas(dx, dz, 12.0); let d = dx.hypot(dz); self.lambung(b.x + dx, b.z + dz, 0.38 + d * 0.028, 0.35, 0.0); }
                else {
                    // operan diangkat sedikit kalau ada lawan tepat di jalurnya, selebihnya menyusur tanah
                    let tiba: f32 = if jenis == TEROBOS { 3.2 } else { 5.2 };
                    let a = self.l().rol + 0.6; let v = (tiba * tiba + 2.0 * a * d).sqrt() * (1.0 + SERET * d * 0.45);
                    let g = r1 * galat * 1.6; let (c, s) = (g.cos(), g.sin()); let (ux, uz) = (dx / d, dz / d);
                    self.gelinding(ux * c - uz * s, ux * s + uz * c, v.clamp(6.0, 23.0));
                    if jenis == TEROBOS && d > 9.0 && self.sepihak(1 - t).any(|j| self.ada(j) && { let (r, q) = ruas(self.p(j), (b.x, b.z), (tx, tz)); r < 1.1 && q > 0.12 && q < 0.8 }) { self.lambung(tx, tz, 0.6 + d * 0.026, R, 0.0); }
                }
            }
        }
        self.pem = -1; self.pegang = -1; self.akhir = i as i32; self.sejak_tendang = 0.0;
        self.o[i].sen = 0.3; self.o[i].niat = 0;
        if let Some(k) = self.pengendali(i) {
            // kendali ikut ke penerima operan kalau belum dipegang orang lain
            if self.tuju >= 0 && self.adu == 0 && self.pengendali(self.tuju as usize).is_none() && !self.kiper(self.tuju as usize) { self.k[k].kend = self.tuju; self.k[k].sejak = 0.0; }
        }
        let v = self.b.vx.hypot(self.b.vz);
        self.ev.push((Ev::Tendang, i as i32, jenis as i32 + if kepala { 10 } else if lempar { 20 } else { 0 }, (v / 30.0).min(1.0)));
        if matches!(self.fase, F_TUNGGU | F_SIAP) { self.fase = F_MAIN; self.ft = 0.0; }
    }
    /// jalankan niat menendang begitu bolanya terjangkau
    fn laksanakan(&mut self, i: usize) {
        let o = self.o[i];
        if o.mode == TENDANG {
            let ayun = if o.niat == TEMBAK || o.niat == SAPU { 0.13 } else { 0.07 };
            if o.niat > 0 && o.t >= ayun {
                let dekat = jar(self.p(i), self.bp()) < 1.5 && self.b.y < 1.25 && (self.pem == i as i32 || self.pem < 0) && self.pegang < 0;
                let (j, k, a) = (o.niat, o.nk, o.na);
                self.o[i].niat = 0;
                if dekat { self.sepak(i, j, k, a, false); } else { self.ev.push((Ev::Luput, i as i32, 0, 0.3)); }
            }
            if self.o[i].t > 0.36 { self.o[i].mode = NORMAL; self.o[i].t = 0.0; }
            return;
        }
        if o.niat == 0 { return; }
        if self.pegang == i as i32 || o.mode == LEMPAR || (self.fase == F_TUNGGU && self.oleh == i as i32) {
            if o.mode == PEGANG && o.t < 0.45 { return; }
            if o.mode == LEMPAR || self.pegang == i as i32 {
                let (j, k, a) = (if o.niat == TEMBAK { SAPU } else { o.niat }, o.nk, o.na);
                let (c, s) = (o.h.cos(), o.h.sin());
                if j == OPER && o.mode != LEMPAR { self.b.x = o.x + c * 0.6; self.b.z = o.z + s * 0.6; self.b.y = R; } else { self.b.y = if o.mode == LEMPAR { 2.1 } else { 0.7 }; }
                self.sepak(i, j, k, a, false);
                self.o[i].mode = TENDANG; self.o[i].t = 0.13;
            } else if jar(self.p(i), self.bp()) < 1.0 { self.o[i].mode = TENDANG; self.o[i].t = 0.0; }
            return;
        }
        if !matches!(o.mode, NORMAL) || self.pegang >= 0 { return; }
        let d = jar(self.p(i), self.bp());
        let depan = jar((o.x + o.h.cos() * 0.35, o.z + o.h.sin() * 0.35), self.bp());
        if self.b.y < 0.95 && (d < 0.95 || depan < 0.75) && (self.pem == i as i32 || self.pem < 0) && !(o.sen > 0.15 && self.akhir == i as i32 && self.pem < 0) {
            self.pem = i as i32; self.akhir = i as i32; self.tuju = -1;
            // bola dibawa ke laju pemain supaya kakinya tepat waktu
            let b = &mut self.b; b.vx += (o.vx - b.vx) * 0.8; b.vz += (o.vz - b.vz) * 0.8; b.vy *= 0.3;
            self.o[i].mode = TENDANG; self.o[i].t = 0.0;
        } else if self.b.y >= 0.95 && self.b.y < 2.45 && d < 1.0 && self.b.vy < 2.5 && self.pem != i as i32 {
            self.o[i].mode = SUNDUL; self.o[i].t = 0.0;
            let (j, k, a) = (o.niat, o.nk, o.na);
            self.sepak(i, j, k, a, true);
        }
    }

    // ---------- menguasai bola ----------
    fn sentuh(&mut self, mau: &[(f32, f32, bool)]) {
        if self.fase != F_MAIN || self.pegang >= 0 { return; }
        let b = self.b; let mut ada: Option<(f32, usize)> = None;
        if b.y < 1.3 {
            for i in 0..self.o.len() {
                let o = self.o[i];
                let punya = self.pem == i as i32;
                if o.mode != NORMAL || (o.sen > 0.0 && !punya) { continue; }
                if self.kiper(i) && !punya && self.di_kotak(self.tim(i), b.x, b.z) && self.penembak >= 0 { continue; } // itu urusan tangkapan
                let d = jar((o.x + o.h.cos() * 0.33, o.z + o.h.sin() * 0.33), (b.x, b.z)).min(jar((o.x, o.z), (b.x, b.z)) + 0.1);
                let lawan = self.pem >= 0 && self.tim(self.pem as usize) != self.tim(i);
                let kawan = self.pem >= 0 && !lawan && !punya;
                let g = if punya { 0.85 } else if lawan { 0.36 } else if kawan { 0.2 } else if self.tuju == i as i32 { 0.85 } else { 0.66 } - (b.y - 0.5).max(0.0) * 0.3;
                if d < g { let n = d - if punya { 0.2 } else { 0.0 }; if ada.is_none_or(|x| n < x.0) { ada = Some((n, i)); } }
            }
        }
        if let Some((_, i)) = ada {
            let o = self.o[i]; let (mx, mz, lari) = mau[i];
            let m = mx.hypot(mz);
            if self.pem != i as i32 {
                // menerima: laju bola diredam, sisanya tergantung mutu kontrol
                let (rx, rz) = (b.vx - o.vx, b.vz - o.vz); let v = rx.hypot(rz);
                let sisa = (0.07 + 0.13 * (1.0 - self.klub[self.tim(i)].oper / 9.0)) * if b.y > 0.5 { 1.3 } else { 1.0 } * (0.6 + 0.8 * self.acak(7 + i as u32));
                let bb = &mut self.b; bb.vx = o.vx * 0.9 + rx * sisa; bb.vz = o.vz * 0.9 + rz * sisa; bb.vy = bb.vy.clamp(-1.0, 0.6) * 0.4; bb.wx = bb.vz / R; bb.wz = -bb.vx / R; bb.wy = 0.0;
                let rebutan = self.pem >= 0 && self.tim(self.pem as usize) != self.tim(i);
                self.pem = i as i32; self.akhir = i as i32; self.tuju = -1; self.penembak = -1; self.kuasa = 0.0; self.o[i].sen = 0.14;
                self.ev.push((if rebutan { Ev::Rebut } else { Ev::Sentuh }, i as i32, 0, (v / 20.0).min(1.0)));
                self.pindah_kendali(i);
            } else {
                let w = if lari { 0.3 } else { 0.22 };
                let arah = if m > 0.15 { (mx / m, mz / m) } else { (o.h.cos(), o.h.sin()) };
                let bv = b.vx.hypot(b.vz);
                let (dx, dz) = (b.x - o.x, b.z - o.z);
                let (muka, sisi) = (dx * arah.0 + dz * arah.1, dz * arah.0 - dx * arah.1);
                let belok = m > 0.15 && bv > 0.8 && (b.vx * arah.0 + b.vz * arah.1) / bv < 0.85;
                if (o.sen <= 0.0 && (muka < 0.46 || sisi.abs() > 0.2 || m <= 0.15)) || (belok && o.sen < w * 0.55) {
                    // dorong bola sedikit lebih cepat dari larinya; gesekan membuatnya kembali ke kaki untuk sentuhan berikutnya
                    let vm = if m > 0.15 { self.laju(i) * if lari { 0.93 } else { 0.62 } * m.min(1.0) } else { 0.0 };
                    let (ex, ez) = batas(arah.0 * vm - o.vx, arah.1 * vm - o.vz, 10.0 * w);
                    let (ax, az) = (o.vx + ex * 0.75, o.vz + ez * 0.75);
                    let (vx, vz) = if m > 0.15 {
                        let d = if lari { 1.35 } else { 0.75 } * m.min(1.0);
                        let (maju, geser) = (ax * arah.0 + az * arah.1 + d + (0.44 - muka).max(0.0) / w, az * arah.0 - ax * arah.1 - sisi / w);
                        (arah.0 * maju - arah.1 * geser, arah.1 * maju + arah.0 * geser)
                    } else { ((o.x + ax * w + arah.0 * 0.44 - b.x) / w, (o.z + az * w + arah.1 * 0.44 - b.z) / w) };
                    let (vx, vz) = batas(vx, vz, 11.5);
                    let v = vx.hypot(vz);
                    if v > 0.25 || bv > 0.4 {
                        let bb = &mut self.b; bb.vx = vx; bb.vz = vz; bb.wx = bb.vz / R; bb.wz = -bb.vx / R; bb.vy = bb.vy.min(0.2);
                        self.o[i].sen = w * 0.8;
                        if v > 2.0 { self.ev.push((Ev::Sentuh, i as i32, 1, 0.12)); }
                    }
                }
            }
        }
        if self.pem >= 0 { let i = self.pem as usize; if jar(self.p(i), self.bp()) > 2.3 || !self.sadar(i) { self.pem = -1; } }
    }
    /// pemain i mendapat bola: pengendali terdekat di timnya pindah ke dia
    fn pindah_kendali(&mut self, i: usize) {
        if self.pengendali(i).is_some() || (self.kiper(i) && self.pegang != i as i32) { return; }
        let t = self.tim(i); let p = self.p(i);
        let c = (0..self.k.len()).filter(|&s| self.bangun(s, t) && !(self.k[s].kend >= 0 && self.k[s].kend == self.pem && self.pem != i as i32))
            .min_by(|&a, &b| { let d = |s: usize| if self.k[s].kend < 0 { 99.0 } else { jar(self.p(self.k[s].kend as usize), p) }; d(a).total_cmp(&d(b)) });
        if let Some(s) = c { self.k[s].kend = i as i32; self.k[s].sejak = 0.0; }
    }

    // ---------- merebut ----------
    pub fn rebut(&mut self, i: usize) {
        if self.o[i].mode != NORMAL || self.o[i].sen > 0.0 { return; }
        let (o, b) = (self.o[i], self.bp()); let d = jar((o.x, o.z), b);
        let (dx, dz) = if d < 3.5 { ((b.0 - o.x) / d.max(0.1), (b.1 - o.z) / d.max(0.1)) } else { (o.h.cos(), o.h.sin()) };
        let q = &mut self.o[i]; q.mode = REBUT; q.t = 0.0; q.vx += dx * 2.2; q.vz += dz * 2.2; q.h = dz.atan2(dx); q.niat = 0;
    }
    pub fn seluncur(&mut self, i: usize) {
        if self.o[i].mode != NORMAL || self.o[i].sen > 0.0 || self.fase != F_MAIN { return; }
        let (o, b) = (self.o[i], self.b); let d = jar((o.x, o.z), (b.x, b.z));
        let (tx, tz) = (b.x + b.vx * 0.25 - o.x, b.z + b.vz * 0.25 - o.z); let m = tx.hypot(tz).max(0.1);
        let a = if d < 6.0 { (tz / m, tx / m) } else { (o.h.sin(), o.h.cos()) };
        let v = (o.vx.hypot(o.vz) + 2.0).clamp(6.5, 9.2);
        let q = &mut self.o[i]; q.mode = SELUNCUR; q.t = 0.0; q.vx = a.1 * v; q.vz = a.0 * v; q.h = a.0.atan2(a.1); q.niat = 0; q.nk = 0.0; // nk: 1 = sudah mengenai bola
        self.ev.push((Ev::Seluncur, i as i32, 0, 0.6));
    }
    fn urus_rebutan(&mut self, i: usize) {
        let o = self.o[i]; let b = self.b; let t = self.tim(i);
        let d = jar((o.x + o.h.cos() * 0.4, o.z + o.h.sin() * 0.4), (b.x, b.z));
        if o.mode == REBUT {
            if o.t > 0.02 && o.t < 0.26 && d < 0.78 && b.y < 0.7 && self.fase == F_MAIN && self.pegang < 0 && self.pem != i as i32 {
                let q = self.pem;
                if q >= 0 && self.tim(q as usize) != t {
                    let q = q as usize;
                    // badan pembawa bola menutupi jalur kaki
                    let tutup = ruas(self.p(q), (o.x, o.z), (b.x, b.z)).0 < 0.3;
                    let s = self.klub[t].tahan - self.klub[1 - t].oper;
                    if tutup || self.acak(301 + i as u32) > 0.62 + s * 0.03 { self.o[i].mode = OLENG; self.o[i].t = 0.1; return; }
                    self.o[q].mode = OLENG; self.o[q].t = 0.12; self.o[q].niat = 0; self.o[q].sen = 0.35;
                }
                let bersih = self.acak(331 + i as u32) < 0.6;
                let (c, s) = (o.h.cos(), o.h.sin()); let p = self.ngacak(341) * if bersih { 0.5 } else { 1.3 };
                let (dx, dz) = (c * p.cos() - s * p.sin(), c * p.sin() + s * p.cos());
                self.gelinding(dx, dz, if bersih { o.vx.hypot(o.vz) * 0.7 + 1.4 } else { 5.5 });
                self.pem = if bersih { i as i32 } else { -1 }; self.kuasa = 0.0; self.akhir = i as i32; self.tuju = -1; self.penembak = -1;
                self.o[i].mode = NORMAL; self.o[i].t = 0.0; self.o[i].sen = 0.12;
                self.ev.push((Ev::Rebut, i as i32, q, 0.6));
                if bersih { self.pindah_kendali(i); }
            } else if o.t > 0.3 { self.o[i].mode = OLENG; self.o[i].t = 0.05; }
            return;
        }
        // seluncur
        if o.t < 0.62 && self.fase == F_MAIN && self.pegang < 0 {
            if o.nk < 0.5 && d < 0.82 && b.y < 0.6 {
                let v = o.vx.hypot(o.vz).max(4.0); let p = self.ngacak(351) * 0.5; let a = o.h + p;
                self.gelinding(a.cos(), a.sin(), v * 0.95 + 1.0); self.b.vy = 1.2;
                let q = self.pem;
                self.pem = -1; self.akhir = i as i32; self.tuju = -1; self.penembak = -1; self.o[i].nk = 1.0;
                self.ev.push((Ev::Rebut, i as i32, q, 0.9));
            }
            for j in self.sepihak(1 - t) {
                let q = self.o[j];
                if matches!(q.mode, JATUH | ABSEN | SELUNCUR | SELAM | OLENG) || jar((o.x + o.h.cos() * 0.45, o.z + o.h.sin() * 0.45), (q.x, q.z)) > 0.62 { continue; }
                if o.vx.hypot(o.vz) < 2.5 { continue; }
                let bawa = self.pem == j as i32 || jar(self.p(j), (b.x, b.z)) < 1.8;
                let kena = self.o[i].nk > 0.5;
                let p = &mut self.o[j]; p.mode = if kena { OLENG } else { JATUH }; p.t = 0.0; p.vx = p.vx * 0.5 + o.vx * 0.35; p.vz = p.vz * 0.5 + o.vz * 0.35; p.niat = 0;
                self.ev.push((Ev::Jatuh, j as i32, i as i32, if kena { 0.4 } else { 0.9 }));
                if !kena && self.wasit && (bawa || self.acak(361) < 0.5) { self.langgar(i, j); return; }
                if self.pem == j as i32 { self.pem = -1; }
            }
        }
        if o.t > 0.62 { let q = &mut self.o[i]; q.vx *= 0.88; q.vz *= 0.88; }
        if o.t > 1.05 { self.o[i].mode = NORMAL; self.o[i].t = 0.0; self.o[i].nk = 0.0; self.o[i].sen = 0.1; }
    }
    fn langgar(&mut self, i: usize, j: usize) {
        let t = self.tim(j); let (o, q) = (self.o[i], self.o[j]);
        let belakang = (o.vx * q.h.cos() + o.vz * q.h.sin()) / o.vx.hypot(o.vz).max(0.1) > 0.5;
        if belakang || self.acak(371) < 0.25 {
            self.o[i].kartu += 1;
            self.ev.push((Ev::Kartu, i as i32, self.o[i].kartu as i32, 1.0));
        }
        let kotak = self.di_kotak(1 - t, q.x, q.z);
        let g = self.rumah(1 - t);
        let (x, z) = if kotak { (g - self.arah(t) * self.titik_penalti(), 0.0) } else { (q.x.clamp(-self.u.hp + 1.0, self.u.hp - 1.0), q.z.clamp(-self.u.hl + 0.6, self.u.hl - 0.6)) };
        self.ev.push((Ev::Peluit, 1, if kotak { B_PENALTI } else { B_BEBAS } as i32, 1.0));
        self.henti(if kotak { B_PENALTI } else { B_BEBAS }, x, z, t);
    }
    fn titik_penalti(&self) -> f32 { self.u.kd * 0.82 }

    // ---------- bola mati ----------
    fn henti(&mut self, jenis: u8, x: f32, z: f32, t: usize) {
        self.mati = jenis; self.mx = x; self.mz = z; self.mt = t as u8; self.oleh = -1;
        self.fase = F_MATI; self.ft = 0.0; self.pem = -1; self.tuju = -1; self.penembak = -1; self.pegang = -1;
        for o in &mut self.o { o.niat = 0; }
        for k in &mut self.k { k.jk = 0; k.isi = 0.0; }
    }
    fn tunjuk(&mut self) {
        let t = self.mt as usize;
        self.oleh = match self.mati {
            B_GAWANG => (t * self.per) as i32,
            _ => {
                let pen = self.mati == B_PENALTI;
                self.sepihak(t).filter(|&i| self.ada(i) && !self.kiper(i)).min_by(|&a, &b| { let d = |i: usize| if pen { -(i as f32) } else { jar(self.p(i), (self.mx, self.mz)) + if self.pengendali(i).is_some() { -2.0 } else { 0.0 } }; d(a).total_cmp(&d(b)) }).unwrap_or(t * self.per) as i32
            }
        };
        let i = self.oleh as usize;
        // pengambilnya dikendalikan orang terdekat di timnya
        if self.pengendali(i).is_none() && !self.k.is_empty() {
            let p = (self.mx, self.mz);
            let c = (0..self.k.len()).filter(|&s| self.bangun(s, t)).min_by(|&a, &b| { let d = |s: usize| if self.k[s].kend < 0 { 99.0 } else { jar(self.p(self.k[s].kend as usize), p) }; d(a).total_cmp(&d(b)) });
            if let Some(s) = c { self.k[s].kend = i as i32; self.k[s].sejak = 0.0; }
        }
    }
    /// tempat berdiri pemain i selama bola mati
    fn tempat(&self, i: usize) -> (f32, f32) {
        let t = self.tim(i); let k = i % self.per; let (f, s) = susunan(self.per)[k]; let m = self.arah(t); let u = self.u; let punya = t == self.mt as usize;
        if i as i32 == self.oleh {
            let (ax, az) = match self.mati { B_LEMPAR => (0.0, self.mz.signum() * 0.35), B_POJOK => (self.mx.signum() * 0.5, self.mz.signum() * 0.35), B_PENALTI => (-m * 1.9, 0.5), _ => (-m * 0.75, 0.0) };
            return (self.mx + ax, self.mz + az);
        }
        if self.adu > 0 { return if k == 0 && !punya { (u.hp - 0.15, 0.0) } else { (-3.0 + t as f32 * 3.0 - (k % 2) as f32 * 0.9, (k as f32 - self.per as f32 / 2.0) * 1.1 + if t == 0 { -0.3 } else { 0.3 }) }; }
        if k == 0 { let g = self.rumah(t); return if self.mati == B_PENALTI && !punya { (g + m * 0.15, 0.0) } else { (g + m * if (self.mx - g).abs() < u.hp * 0.7 { 1.2 } else { 4.0 }, (self.mz * 0.12).clamp(-u.gw * 0.6, u.gw * 0.6)) }; }
        let (mut x, mut z) = match self.mati {
            B_MULA => (m * (-u.hp + f * 1.18 * u.hp).min(-1.0), if punya && f > 0.7 && self.per > 5 && s >= 0.0 { 3.0 } else { s * u.hl * 0.8 }),
            B_PENALTI => { let g = self.rumah(1 - self.mt as usize); (g - self.arah(self.mt as usize) * (u.kd + 1.6 + (k % 3) as f32), s * u.hl * 0.8 + if punya { 0.5 } else { -0.5 }) }
            B_POJOK => {
                let g = self.mx.signum() * (u.hp - 1.8 - ((k * 7) % 4) as f32 * u.kd * 0.17);
                let sz = ((k * 5) % 7) as f32 / 6.0 * 2.0 - 1.0;
                if punya && f < 0.3 { self.zona(i, self.mx, self.mz, true) } else { (g - if punya { 0.0 } else { -self.mx.signum() * 0.9 }, sz * u.gw * 1.5 + if punya { 0.5 } else { 0.0 }) }
            }
            _ => self.zona(i, self.mx, self.mz, punya),
        };
        // pagar betis di tendangan bebas dekat gawang
        if self.mati == B_BEBAS && !punya {
            let g = self.rumah(t); let d = jar((self.mx, self.mz), (g, 0.0));
            if d < u.kd * 2.6 && k <= if self.per > 7 { 4 } else { 2 } { let (ux, uz) = ((g - self.mx) / d, -self.mz / d); let j = k as f32 - if self.per > 7 { 2.5 } else { 1.5 }; return (self.mx + ux * 5.0 - uz * j * 0.72, self.mz + uz * 5.0 + ux * j * 0.72); }
        }
        if !punya { let (dx, dz) = (x - self.mx, z - self.mz); let d = dx.hypot(dz).max(0.1); let r = if self.mati == B_LEMPAR { 3.0 } else { 5.2 }; if d < r { x = self.mx + dx / d * r; z = self.mz + dz / d * r; } if self.mati == B_MULA { x = if m > 0.0 { x.min(-0.8) } else { x.max(0.8) }; } }
        (x.clamp(-u.hp + 0.4, u.hp - 0.4), z.clamp(-u.hl + 0.4, u.hl - 0.4))
    }
    /// sepak mula: semua langsung di tempatnya (klien menutupnya dengan sapuan layar)
    fn tata_mula(&mut self, t: usize) {
        self.henti(B_MULA, 0.0, 0.0, t); self.fase = F_SIAP;
        self.b = Bola { y: R, ..Default::default() };
        for i in 0..self.o.len() { let o = &mut self.o[i]; if o.mode != ABSEN { if o.kartu >= 2 { o.mode = ABSEN; o.x = 0.0; o.z = self.u.hl + 4.0; } else { o.mode = NORMAL; } } o.t = 0.0; o.vx = 0.0; o.vz = 0.0; o.sen = 0.0; }
        self.tunjuk();
        for i in 0..self.o.len() { if self.ada(i) { let (x, z) = self.tempat(i); let m = self.arah(self.tim(i)); let o = &mut self.o[i]; o.x = x; o.z = z; o.h = if m > 0.0 { 0.0 } else { std::f32::consts::PI }; } }
        for s in 0..self.k.len() { let k = self.k[s].kend; if k < 0 || !self.ada(k as usize) || self.tim(k as usize) != self.k[s].tim as usize { self.k[s].kend = -1; self.ganti(s); } }
    }
    /// tendangan berikutnya di adu penalti
    fn tata_adu(&mut self) {
        let t = (self.adu_ke % 2) as usize;
        self.adu = 1; self.mati = B_PENALTI; self.mt = t as u8; self.mx = self.u.hp - self.titik_penalti(); self.mz = 0.0;
        self.fase = F_SIAP; self.ft = 0.0; self.pem = -1; self.tuju = -1; self.pegang = -1; self.penembak = -1;
        let ada: Vec<usize> = self.sepihak(t).rev().filter(|&i| self.ada(i) && !self.kiper(i)).collect();
        self.oleh = if ada.is_empty() { (t * self.per) as i32 } else { ada[(self.adu_ke / 2) as usize % ada.len()] as i32 };
        for o in &mut self.o { o.niat = 0; if o.mode != ABSEN { o.mode = NORMAL; o.t = 0.0; } }
        // tiap orang bergiliran menendang, dan lawannya bergiliran menjadi kiper
        for t2 in 0..2 {
            let v: Vec<usize> = (0..self.k.len()).filter(|&s| self.bangun(s, t2)).collect();
            if v.is_empty() { continue; }
            let g = v[(self.adu_ke / 2) as usize % v.len()];
            for &s in &v { self.k[s].kend = -1; self.k[s].jk = 0; self.k[s].isi = 0.0; }
            self.k[g].kend = if t2 == t { self.oleh } else { (t2 * self.per) as i32 };
        }
        self.b = Bola { x: self.mx, y: R, z: 0.0, ..Default::default() };
        // semua langsung di tempatnya; klien menutupnya dengan sapuan layar
        for i in 0..self.o.len() { if self.ada(i) { let (x, z) = self.tempat(i); let jaga = self.kiper(i) && self.tim(i) != t; let o = &mut self.o[i]; o.x = x; o.z = z; o.vx = 0.0; o.vz = 0.0; o.h = if jaga { std::f32::consts::PI } else { 0.0 }; } }
    }

    // ---------- kendali orang ----------
    pub fn masukan(&mut self, s: usize, x: f32, z: f32, b: u8) {
        if s >= self.k.len() || !x.is_finite() || !z.is_finite() { return; }
        let (x, z) = batas(x, z, 1.0);
        let k = &mut self.k[s]; k.x = x; k.z = z; k.b = b;
    }
    /// pindah ke kawan lain yang paling dekat dengan bola
    pub fn ganti(&mut self, s: usize) {
        if self.k[s].b & TIDUR != 0 { self.k[s].kend = -1; return; }
        let t = self.k[s].tim as usize; let kini = self.k[s].kend;
        let c = self.sepihak(t).filter(|&i| i as i32 != kini && self.ada(i) && !self.kiper(i) && self.pengendali(i).is_none() && self.o[i].mode != JATUH)
            .min_by(|&a, &b| { let d = |i: usize| self.jemput(i).0 * 6.0 + jar(self.p(i), self.bp()) * 0.4 + if (self.o[i].x - self.b.x) * self.arah(t) > 0.5 { 2.5 } else { 0.0 }; d(a).total_cmp(&d(b)) });
        if let Some(i) = c { self.k[s].kend = i as i32; self.k[s].sejak = 0.0; }
    }
    fn urus_kendali(&mut self) -> [bool; 2] {
        let mut bantu = [false; 2];
        for s in 0..self.k.len() {
            let k = self.k[s]; self.k[s].sejak += TICK; self.k[s].lama = k.b;
            let baru = k.b & !k.lama; let t = k.tim as usize;
            if k.b & TIDUR != 0 { self.k[s].kend = -1; self.k[s].jk = 0; continue; }
            if k.kend < 0 { continue; }
            let i = k.kend as usize;
            let bolanya = if self.pegang >= 0 { self.pegang } else { self.pem };
            let bertahan = (bolanya >= 0 && self.tim(bolanya as usize) != t) || (self.fase != F_MAIN && self.mt as usize != t);
            if bertahan {
                self.k[s].jk = 0; self.k[s].isi = 0.0;
                if self.fase != F_MAIN || self.kiper(i) { continue; }
                if baru & T_OPER != 0 { self.rebut(i); }
                if baru & T_TEMBAK != 0 { self.seluncur(i); }
                if k.b & T_TEROBOS != 0 { bantu[t] = true; }
                if baru & (T_GANTI | T_UMPAN) != 0 { self.ganti(s); }
                continue;
            }
            for (bit, jenis) in [(T_OPER, OPER), (T_TEMBAK, TEMBAK), (T_UMPAN, UMPAN), (T_TEROBOS, TEROBOS)] {
                if baru & bit != 0 { self.k[s].jk = jenis; self.k[s].isi = 0.0; }
                if self.k[s].jk == jenis {
                    if k.b & bit != 0 { self.k[s].isi = (self.k[s].isi + TICK / 0.8).min(1.0); }
                    else {
                        let isi = self.k[s].isi; self.k[s].jk = 0; self.k[s].isi = 0.0;
                        let boleh = self.fase == F_MAIN || (self.fase == F_TUNGGU && self.oleh == i as i32);
                        if boleh { let o = &mut self.o[i]; if o.niat == 0 || o.mode != TENDANG { o.niat = jenis; o.nk = isi; o.na = if k.x.hypot(k.z) > 0.25 { k.z.atan2(k.x) } else { o.h }; o.nt = if self.fase == F_TUNGGU { 3.0 } else { 0.75 }; } }
                    }
                }
            }
            if baru & T_GANTI != 0 && self.fase == F_MAIN && self.pem != i as i32 { self.ganti(s); continue; }
            // arah stik boleh diubah sampai bola benar-benar ditendang
            if self.o[i].niat > 0 && k.x.hypot(k.z) > 0.25 { self.o[i].na = k.z.atan2(k.x); }
        }
        // bola lepas atau dikuasai lawan: kendali pindah sendiri ke yang jauh lebih cepat sampai
        if self.fase == F_MAIN && self.adu == 0 {
            for s in 0..self.k.len() {
                let k = self.k[s]; let t = k.tim as usize;
                if k.kend >= 0 && (!self.ada(k.kend as usize) || (self.kiper(k.kend as usize) && self.pegang != k.kend)) { self.ganti(s); continue; }
                let kita = self.pem >= 0 && self.tim(self.pem as usize) == t || self.pegang >= 0 || (self.tuju >= 0 && self.tim(self.tuju as usize) == t);
                if k.kend < 0 { self.ganti(s); continue; }
                if kita || k.sejak < 0.9 || k.jk > 0 || self.o[k.kend as usize].niat > 0 || (self.n + s as u32 * 5) % 10 != 0 { continue; }
                let ku = self.jemput(k.kend as usize).0 + if self.o[k.kend as usize].mode == JATUH { 1.0 } else { 0.0 };
                let c = self.sepihak(t).filter(|&i| self.ada(i) && !self.kiper(i) && self.pengendali(i).is_none() && self.sadar(i)).map(|i| (self.jemput(i).0, i)).min_by(|a, b| a.0.total_cmp(&b.0));
                if let Some((w, i)) = c { if w + 0.55 < ku { self.k[s].kend = i as i32; self.k[s].sejak = 0.0; } }
            }
        }
        bantu
    }
    /// keinginan gerak pemain yang dikendalikan orang
    fn gerak_orang(&self, s: usize, i: usize) -> (f32, f32, bool) {
        let k = self.k[s]; let m = k.x.hypot(k.z); let lari = k.b & T_LARI != 0;
        if m > 0.15 {
            // operan yang ditujukan kepadanya: arah stik dibantu sedikit ke titik jemput
            if self.tuju == i as i32 && self.pem < 0 { let (w, x, z) = self.jemput(i); let (dx, dz) = (x - self.o[i].x, z - self.o[i].z); let d = dx.hypot(dz); if w < 1.4 && d > 0.3 && (dx * k.x + dz * k.z) / d / m > 0.1 { return (k.x * 0.45 + dx / d * 0.55 * m, k.z * 0.45 + dz / d * 0.55 * m, lari); } }
            return (k.x, k.z, lari);
        }
        if self.pem < 0 && (self.tuju == i as i32 || self.o[i].niat > 0) { let (_, x, z) = self.jemput(i); return self.ke(i, x, z, true); }
        (0.0, 0.0, false)
    }

    // ---------- otak ----------
    fn ke(&self, i: usize, x: f32, z: f32, lari: bool) -> (f32, f32, bool) { let (dx, dz) = (x - self.o[i].x, z - self.o[i].z); let d = dx.hypot(dz); if d < 0.18 { return (0.0, 0.0, false); } let m = (d / 1.1).min(1.0); (dx / d * m, dz / d * m, lari && d > 1.6) }
    /// tempat dalam susunan tim, bergeser mengikuti bola
    fn zona(&self, i: usize, bx: f32, bz: f32, serang: bool) -> (f32, f32) {
        let t = self.tim(i); let (f, s) = susunan(self.per)[i % self.per]; let m = self.arah(t); let u = self.u;
        let b = (bx * m / u.hp + 1.0) * 0.5;
        let x = (f + (b - 0.5) * 0.62 + if serang { 0.09 } else { -0.07 }).clamp(0.07, 0.93);
        let z = s * if serang { 0.86 } else { 0.66 } + bz / u.hl * if serang { 0.16 } else { 0.34 };
        ((x * 2.0 - 1.0) * u.hp * m, z.clamp(-0.94, 0.94) * u.hl)
    }
    /// peluang mencetak gol dari titik ini, 0..1
    fn peluang(&self, t: usize, x: f32, z: f32) -> f32 {
        let g = self.rumah(1 - t); let dx = (g - x).abs(); let d = dx.hypot(z); let j = self.u.kd * 2.4;
        let sudut = (dx / d.max(0.1)).clamp(0.0, 1.0);
        ((1.0 - d / j).clamp(0.0, 1.0)).powf(1.2) * (0.25 + 0.75 * sudut * sudut)
    }
    /// seberapa aman jalur operan: sela terkecil antara jalur dan lawan
    fn sela(&self, t: usize, a: (f32, f32), b: (f32, f32)) -> f32 {
        let d = jar(a, b); let mut m = 3.0f32;
        for j in self.sepihak(1 - t) { if !self.ada(j) || self.o[j].mode == JATUH { continue; } let q = (self.o[j].x + self.o[j].vx * 0.2, self.o[j].z + self.o[j].vz * 0.2); let (r, s) = ruas(q, a, b); if s > 0.04 { m = m.min(r - 0.55 - s * d * 0.14); } }
        m
    }
    /// pembawa bola yang tidak dikendalikan orang
    fn otak_bola(&mut self, i: usize) -> (f32, f32, bool) {
        let t = self.tim(i); let lv = self.level[t] as usize % 3; let o = self.o[i]; let m = self.arah(t); let tek = self.tekan(i);
        let g = (self.rumah(1 - t), 0.0);
        let kiper = self.kiper(i);
        let tiap = [26, 16, 10][lv];
        if (self.n + i as u32 * 7) % tiap == 0 && o.niat == 0 && o.mode == NORMAL {
            let p = self.peluang(t, o.x, o.z);
            let buka = self.sela(t, self.bp(), (g.0, 0.0));
            let gal = [0.3, 0.14, 0.05][lv];
            let sabar = self.kuasa < [0.9, 0.6, 0.4][lv] + 0.5 * acak(self.benih ^ i as u32, (self.akhir as u32) ^ (self.n - (self.kuasa / TICK) as u32) / 8);
            let tembak = p * 2.6 + buka.clamp(-1.0, 1.0) * 0.16 + self.ngacak(501) * gal - if kiper { 9.0 } else { 0.0 };
            let mut oper: Option<(f32, usize, bool)> = None;
            for j in self.sepihak(t) {
                if j == i || !self.ada(j) || !matches!(self.o[j].mode, NORMAL) { continue; }
                let q = self.o[j]; let w = (q.x + q.vx * 0.5, q.z + q.vz * 0.5); let d = jar(self.p(i), w);
                if d < 4.0 || d > self.u.hp * 1.15 { continue; }
                let sela = self.sela(t, self.bp(), w);
                let ruang = self.sepihak(1 - t).filter(|&k| self.ada(k)).map(|k| jar(self.p(k), w)).fold(7.0, f32::min);
                let maju = (w.0 - o.x) * m / self.u.hp;
                let lambung = sela < -0.2 && d > 12.0;
                let n = maju * 0.75 + ruang * 0.07 + if lambung { -0.25 } else { sela.clamp(-1.2, 1.2) * 0.5 } + self.peluang(t, w.0, w.1) * 1.1 - (8.0 - d).max(0.0) * 0.06 - if sela < 0.0 && !lambung { 0.35 } else { 0.0 } - if self.kiper(j) { 0.7 } else { 0.0 } + self.ngacak(520 + j as u32) * gal;
                if oper.is_none_or(|x| n > x.0) { oper = Some((n, j, lambung)); }
            }
            let depan = self.sepihak(1 - t).filter(|&j| self.ada(j) && !self.kiper(j)).map(|j| { let q = self.p(j); let (dx, dz) = (q.0 - o.x, q.1 - o.z); if dx * m > -0.5 { dx.hypot(dz) } else { 9.0 } }).fold(9.0, f32::min);
            let giring = 0.55 + (depan - 3.0) * 0.08 - if tek < 2.0 { 0.28 } else { 0.0 } - if kiper { 1.5 } else { 0.0 };
            let bahaya = self.di_kotak(t, o.x, o.z) && tek < 2.6;
            let pilih = oper.map_or(-9.0, |x| x.0);
            let oper = if sabar && tek > [1.0, 1.5, 1.9][lv] { None } else { oper };
            if tembak > giring.max(pilih * 0.9) && p > 0.12 {
                // pojok yang paling jauh dari kiper
                let k = self.o[(1 - t) * self.per]; let sisi = if k.z.abs() > 0.25 { -k.z.signum() } else if self.acak(503) < 0.5 { 1.0 } else { -1.0 };
                let tz = sisi * self.u.gw * (0.45 + 0.4 * self.acak(504)); let d = jar(self.p(i), g);
                let q = &mut self.o[i]; q.niat = TEMBAK; q.nk = (0.22 + d / self.u.kd * 0.22).min(0.72); q.na = (tz - q.z).atan2(g.0 - q.x); q.nt = 0.4;
            } else if let Some((n, j, lambung)) = oper.filter(|x| x.0 > giring || (tek < 1.7 && x.0 > giring - 0.35)) {
                let _ = n; let q = self.o[j]; let d = jar(self.p(i), (q.x, q.z));
                let lepas = !lambung && q.vx * m > 2.5 && self.sela(t, self.bp(), (q.x + m * 6.0, q.z)) > 0.4 && self.acak(505) < 0.6;
                let o = &mut self.o[i]; o.niat = if lambung { UMPAN } else if lepas { TEROBOS } else { OPER };
                o.nk = if lambung { ((d - 10.0) / 22.0).clamp(0.0, 1.0) } else { ((d - 7.0) / 20.0).clamp(0.0, 1.0) };
                o.na = (q.z + q.vz * 0.4 - o.z).atan2(q.x + q.vx * 0.4 - o.x); o.nt = 0.4;
            } else if bahaya || (kiper && o.t > 1.5) { let q = &mut self.o[i]; q.niat = SAPU; q.nk = 0.8; q.na = (q.z.signum() * 0.35 * m).atan2(m); if m < 0.0 { q.na = (q.z.signum() * 0.35).atan2(-1.0); } q.nt = 0.4; }
        }
        // menggiring: ke gawang, menghindari lawan dan garis tepi
        let (dx, dz) = (g.0 - m * 2.0 - o.x, g.1 + o.z * 0.45 - o.z); let d = dx.hypot(dz).max(0.1);
        let (mut vx, mut vz) = (dx / d, dz / d);
        for j in self.sepihak(1 - t) { if !self.ada(j) { continue; } let (ex, ez) = (o.x - self.o[j].x, o.z - self.o[j].z); let e = ex.hypot(ez).max(0.2); if e < 4.5 { let k = (4.5 - e) / 4.5 * 1.5; let sisi = if (ez * vx - ex * vz) >= 0.0 { 1.0 } else { -1.0 }; vx += ex / e * k * 0.55 - vz * sisi * k * 0.7; vz += ez / e * k * 0.55 + vx * sisi * k * 0.7; } }
        if o.z.abs() > self.u.hl - 2.5 { vz -= o.z.signum() * (o.z.abs() - self.u.hl + 2.5) * 0.5; }
        if o.x.abs() > self.u.hp - 1.5 { vx -= o.x.signum() * 0.8; }
        let (vx, vz) = { let d = vx.hypot(vz).max(0.1); (vx / d, vz / d) };
        (vx, vz, tek > 3.2 && o.napas > 0.3)
    }
    fn otak(&mut self, i: usize, kejar: &[Option<usize>; 2], dua: &[Option<usize>; 2], bantu: [bool; 2]) -> (f32, f32, bool) {
        let t = self.tim(i); let lv = self.level[t] as usize % 3; let m = self.arah(t); let o = self.o[i];
        if self.kiper(i) { return self.otak_kiper(i); }
        if self.pem == i as i32 { return self.otak_bola(i); }
        let milik = self.pem >= 0 && self.tim(self.pem as usize) == t || (self.pem < 0 && self.akhir >= 0 && self.tim(self.akhir as usize) == t && self.tuju >= 0);
        let (bx, bz) = self.bp();
        if self.pem < 0 && self.pegang < 0 {
            if self.tuju == i as i32 || kejar[t] == Some(i) {
                let (w, x, z) = self.jemput(i);
                // sundulan dan tendangan langsung di depan gawang
                if o.niat == 0 && w < 0.5 && self.b.y > 0.9 && (self.n + i as u32) % 6 == 0 {
                    let (p, kotak) = (self.peluang(t, o.x, o.z), self.di_kotak(t, o.x, o.z)); let q = &mut self.o[i];
                    if p > 0.25 { q.niat = TEMBAK; q.nk = 0.5; q.na = (-q.z * 0.5).atan2(m * 3.0); q.nt = 0.4; }
                    else if kotak { q.niat = SAPU; q.nk = 0.7; q.na = if m > 0.0 { 0.2 } else { std::f32::consts::PI - 0.2 }; q.nt = 0.4; }
                }
                return self.ke(i, x, z, true);
            }
        }
        if milik || self.pegang >= 0 && self.tim(self.pegang as usize) == t {
            let (mut x, mut z) = self.zona(i, bx, bz, true);
            let f = susunan(self.per)[i % self.per].0;
            // lari mencari ruang, berganti tiap beberapa detik
            let giliran = (self.n / 150) + i as u32 * 13; let a = acak(self.benih ^ 77, giliran);
            z += (acak(self.benih ^ 78, giliran) * 2.0 - 1.0) * 3.5;
            let mut lari = false;
            if f > 0.45 && a < [0.25, 0.4, 0.5][lv] { x += m * (4.0 + 5.0 * a); lari = (self.n % 150) < 80; }
            // mendukung pembawa bola yang tertekan
            if self.pem >= 0 { let p = self.pem as usize; if dua[t] == Some(i) && self.tekan(p) < 2.5 { let q = self.o[p]; let s = if o.z > q.z { 1.0 } else { -1.0 }; x = x * 0.4 + (q.x - m * 2.0) * 0.6; z = z * 0.4 + (q.z + s * 5.5) * 0.6; } }
            for j in self.sepihak(t) { if j != i { let (dx, dz) = (o.x - self.o[j].x, o.z - self.o[j].z); let d = dx.hypot(dz).max(0.2); if d < 4.0 { x += dx / d * (4.0 - d) * 0.7; z += dz / d * (4.0 - d) * 0.7; } } }
            let u = self.u; x = x.clamp(-u.hp + 1.0, u.hp - 1.5); z = z.clamp(-u.hl + 1.0, u.hl - 1.0);
            let j = jar(self.p(i), (x, z)); return self.ke(i, x, z, lari || j > 7.0);
        }
        // bertahan
        let lawan = if self.pem >= 0 { Some(self.pem as usize) } else { None };
        let gx = self.rumah(t);
        if let Some(q) = lawan {
            let p = self.o[q];
            if kejar[t] == Some(i) || (bantu[t] && dua[t] == Some(i)) {
                let d = jar(self.p(i), (bx, bz)); let w = (d / 9.0).min(0.5);
                let (px, pz) = (p.x + p.vx * w, p.z + p.vz * w);
                let (ex, ez) = (gx - px, -pz); let e = ex.hypot(ez).max(0.1);
                let jaga = if d > 2.5 { 1.2 } else { [1.6, 1.15, 0.8][lv] };
                if d < 1.55 && o.mode == NORMAL && o.sen <= 0.0 && self.acak(601 + i as u32) < [0.012, 0.034, 0.07][lv] { self.rebut(i); return (0.0, 0.0, false); }
                if d < 2.6 && d > 1.2 && !self.di_kotak(t, o.x, o.z) && self.acak(651 + i as u32) < [0.0006, 0.0012, 0.0016][lv] && p.vx.hypot(p.vz) > 4.0 { self.seluncur(i); return (0.0, 0.0, false); }
                return self.ke(i, px + ex / e * jaga, pz + ez / e * jaga, d > 2.2);
            }
            if dua[t] == Some(i) { let (ex, ez) = (gx - p.x, -p.z); let e = ex.hypot(ez).max(0.1); let r = (e * 0.3).clamp(2.5, 6.0); return self.ke(i, p.x + ex / e * r, p.z + ez / e * r, true); }
        }
        let (zx, zz) = self.zona(i, bx, bz, false);
        // jaga lawan terdekat dari sisi gawang sendiri
        let c = self.sepihak(1 - t).filter(|&j| self.ada(j) && !self.kiper(j) && Some(j) != lawan).map(|j| (jar(self.p(j), (zx, zz)), j)).min_by(|a, b| a.0.total_cmp(&b.0));
        let (x, z) = match c { Some((d, j)) if d < 8.0 => { let q = self.o[j]; let (ex, ez) = (gx - q.x, -q.z); let e = ex.hypot(ez).max(0.1); let k = [0.15, 0.4, 0.6][lv]; (zx + (q.x + ex / e * 1.6 - zx) * k, zz + (q.z + ez / e * 1.6 - zz) * k) } _ => (zx, zz) };
        let d = jar(self.p(i), (x, z)); self.ke(i, x, z, d > 5.0)
    }
    /// bola yang mengarah ke gawang: (detik sampai garis kiper, tinggi, z)
    fn ancaman(&self, t: usize, gx: f32) -> Option<(f32, f32, f32)> {
        let b = self.b; let s = gx.signum(); let dx = gx - b.x;
        if b.vx * s < 3.0 || dx * s < -0.1 { return None; }
        let w = ((SERET * dx.abs()).exp() - 1.0) / (SERET * b.vx.abs());
        if w > 1.6 { return None; }
        let z = b.z + b.vz * w * 0.97 + 0.5 * MAGNUS * -b.wy * b.vx * w * w;
        let mut y = b.y + b.vy * w - 0.5 * G * w * w;
        if y < R { y = (-y * 0.5).clamp(R, 0.9); if b.y <= R + 0.02 { y = R; } }
        let _ = t; Some((w, y, z))
    }
    fn otak_kiper(&mut self, i: usize) -> (f32, f32, bool) {
        let t = self.tim(i); let lv = self.level[t] as usize % 3; let u = self.u; let gx = self.rumah(t); let m = -gx.signum(); let o = self.o[i]; let tahan = self.klub[t].tahan;
        if self.pegang == i as i32 {
            // membagikan bola; orang yang mengendalikan kiper punya 5 detik
            let w = if self.pengendali(i).is_some() { 5.0 } else { 1.3 };
            if o.t > w && o.niat == 0 { let j = self.sepihak(t).filter(|&j| j != i && self.ada(j)).map(|j| (self.sela(t, self.p(i), self.p(j)) + self.tekan(j) * 0.25 - (jar(self.p(i), self.p(j)) - 13.0).abs() * 0.05, j)).max_by(|a, b| a.0.total_cmp(&b.0)); if let Some((n, j)) = j { let q = self.p(j); let d = jar(self.p(i), q); let p = &mut self.o[i]; p.niat = if n > 1.2 && d < 20.0 { OPER } else { UMPAN }; p.nk = ((d - 8.0) / 21.0).clamp(0.1, 1.0); p.na = (q.1 - p.z).atan2(q.0 - p.x); p.nt = 1.0; } }
            return (0.0, 0.0, false);
        }
        if self.pem == i as i32 { return self.otak_bola(i); }
        if self.adu > 0 && self.mt as usize == t { return self.ke(i, self.tempat(i).0, self.tempat(i).1, false); }
        if self.mati == B_PENALTI && self.penembak >= 0 && self.sejak_tendang < 1.0 && self.fase == F_MAIN {
            // penalti terlalu cepat untuk ditunggu: kiper menebak
            if self.sejak_tendang > 0.1 { let benar = self.acakan_tembak(5) < [0.3, 0.42, 0.5][lv]; let z = if self.b.vz * benar as i32 as f32 > 0.0 || (self.b.vz < 0.0 && !benar) { 1.0 } else { -1.0 }; self.selam_tebak(i, if self.acakan_tembak(6) < 0.12 { 0.0 } else { z }); }
            return (0.0, 0.0, false);
        }
        if o.mode == NORMAL && self.fase == F_MAIN {
            if let Some((w, y, z)) = self.ancaman(t, o.x) {
                let reaksi = [0.40, 0.31, 0.24][lv] - tahan * 0.008 + 0.06 * self.acakan_tembak(3);
                let perlu = z - o.z;
                if z.abs() < u.gw + 0.7 && y < u.gh + 0.5 && self.sejak_tendang > reaksi {
                    if perlu.abs() > 0.55 && w < 0.16 + perlu.abs() * 0.17 {
                        let v = (perlu / w.max(0.12)).clamp(-1.0, 1.0) * (perlu.abs() / w.max(0.12)).min(4.7 + tahan * 0.13);
                        let p = &mut self.o[i]; p.mode = SELAM; p.t = 0.0; p.vz = v; p.vx *= 0.3; p.nk = y.clamp(0.25, 2.3); p.na = perlu.signum();
                        return (0.0, 0.0, false);
                    }
                    if perlu.abs() <= 0.75 && w < 0.3 { let p = &mut self.o[i]; p.mode = TANGKAP; p.t = 0.0; p.nk = y.clamp(0.1, 2.3); p.vz = (perlu / w.max(0.1)).clamp(-4.0, 4.0); return (0.0, 0.0, false); }
                    return (0.0, (perlu * 2.2).clamp(-1.0, 1.0), false);
                }
            }
            // bola lepas di kotaknya: maju menyergap
            if self.pem < 0 && self.penembak < 0 || (self.pem >= 0 && self.tim(self.pem as usize) != t && self.kiper_maju(i)) {
                let (w, x, z) = self.jemput(i);
                if self.di_kotak(t, x, z) && self.tim(self.akhir.max(0) as usize) != t {
                    let lain = self.sepihak(1 - t).filter(|&j| self.ada(j)).map(|j| self.jemput(j).0).fold(9.0, f32::min);
                    if w < lain + 0.1 || self.pem >= 0 {
                        if jar(self.p(i), self.bp()) < 1.6 && self.pem >= 0 { let d = self.b.z - o.z; let p = &mut self.o[i]; p.mode = SELAM; p.t = 0.0; p.nk = 0.25; p.na = d.signum(); p.vz = d.clamp(-1.0, 1.0) * 4.5; p.vx += m * 2.5; return (0.0, 0.0, false); }
                        return self.ke(i, x, z, true);
                    }
                }
            }
        }
        // berdiri di garis antara bola dan tengah gawang
        let (bx, bz) = self.bp(); let d = jar((gx, 0.0), (bx, bz)); let keluar = (0.5 + (d - 6.0) * 0.1).clamp(0.45, u.kd * 0.55);
        let dx = (bx - gx).abs().max(1.0); let z = (bz / dx * keluar * 0.9).clamp(-u.gw * 0.82, u.gw * 0.82);
        let (x, z) = if self.mati == B_PENALTI && (self.fase != F_MAIN || self.sejak_tendang < 0.3 && self.penembak >= 0) { (gx + m * 0.15, 0.0) } else { (gx + m * keluar, z) };
        let j = jar(self.p(i), (x, z)); self.ke(i, x, z, j > 4.0)
    }
    fn kiper_maju(&self, i: usize) -> bool { let b = self.bp(); let t = self.tim(i); self.di_kotak(t, b.0, b.1) && jar(self.p(i), b) < 3.4 && self.sepihak(t).filter(|&j| j != i && self.ada(j)).all(|j| jar(self.p(j), b) > 2.4) }
    /// undian yang tetap selama satu tembakan
    fn acakan_tembak(&self, a: u32) -> f32 { let mulai = self.n.saturating_sub((self.sejak_tendang / TICK).round() as u32); acak(self.benih ^ mulai, 900 + a) }

    /// tangan kiper: menangkap atau menepis
    fn tangan(&mut self) {
        if self.fase != F_MAIN || self.pegang >= 0 { return; }
        for t in 0..2 {
            let i = t * self.per; let o = self.o[i]; let b = self.b;
            if !self.ada(i) || o.sen > 0.0 || matches!(o.mode, JATUH | OLENG | TENDANG) || !self.di_kotak(t, b.x, b.z) || self.pem == i as i32 { continue; }
            if self.adu > 0 && self.mt as usize == t { continue; }
            // kawan sengaja mengoper pelan: dimainkan dengan kaki
            if self.akhir >= 0 && self.tim(self.akhir as usize) == t && self.akhir != i as i32 && self.penembak < 0 && b.y < 0.5 { continue; }
            if self.pem >= 0 && !matches!(o.mode, SELAM | TANGKAP) { continue; }
            let (d, v) = {
                let v = ((b.vx - o.vx).powi(2) + b.vy * b.vy + (b.vz - o.vz).powi(2)).sqrt();
                let d = if o.mode == SELAM {
                    let p = (o.t / 0.28).min(1.0); let j = 0.35 + 0.75 * p; // lengan terjulur seiring menyelam
                    let (r, s) = ruas((b.z, b.y), (o.z, 0.75), (o.z + o.na * j, 0.75 + (o.nk - 0.75) * p));
                    let _ = s; r.hypot((b.x - o.x).abs() * 0.8)
                } else { let dy = (b.y - 2.25).max(0.0); jar((o.x, o.z), (b.x, b.z)).hypot(dy) };
                (d, v)
            };
            let g = if o.mode == SELAM { 0.5 } else if o.mode == TANGKAP { 0.62 } else { 0.5 };
            if d > g { continue; }
            let s = self.klub[t].tahan; let lv = self.level[t] as usize % 3;
            let lengket = 14.0 + s * 0.5 + lv as f32 * 1.0 - if o.mode == SELAM { 3.0 + d * 4.0 } else { 0.0 } + self.ngacak(701) * 4.0;
            if v < lengket {
                self.pegang = i as i32; self.pem = -1; self.akhir = i as i32; self.tuju = -1; self.penembak = -1;
                self.o[i].t = if o.mode == SELAM { -0.75 } else { 0.0 }; self.o[i].mode = PEGANG; self.o[i].niat = 0;
                self.ev.push((Ev::Tangkap, i as i32, 0, (v / 25.0).min(1.0)));
                if self.adu == 0 { self.pindah_kendali(i); }
            } else {
                let (r1, r2) = (self.ngacak(711), self.acak(712));
                let sisi = if o.mode == SELAM { o.na } else if r1 > 0.0 { 1.0 } else { -1.0 };
                let bb = &mut self.b; bb.vx = -bb.vx * (0.12 + 0.2 * r2); bb.vz = sisi * (2.5 + v * 0.22 * (0.5 + r2)); bb.vy = 1.5 + 2.8 * r2; bb.wy *= 0.2;
                self.akhir = i as i32; self.pem = -1; self.tuju = -1; self.penembak = -1; self.o[i].sen = 0.35;
                self.ev.push((Ev::Tepis, i as i32, 0, (v / 28.0).min(1.0)));
            }
        }
    }

    // ---------- gerak badan ----------
    fn gerak(&mut self, i: usize, (mx, mz, lari): (f32, f32, bool)) {
        let l = *self.l(); let penuh = self.laju(i); let punya = self.pem == i as i32; let (bx, bz) = self.bp();
        let (orang, tingkat) = (self.pengendali(i).is_some(), self.level[self.tim(i)] as usize % 3);
        let becek = self.becek(self.o[i].x, self.o[i].z); let bebas = self.fase != F_MAIN;
        let o = &mut self.o[i]; o.t += TICK; o.sen = (o.sen - TICK).max(0.0);
        if o.nt > 0.0 { o.nt -= TICK; if o.nt <= 0.0 && o.mode != TENDANG { o.niat = 0; } }
        let m = mx.hypot(mz); let lari = lari && m > 0.3;
        o.lari = lari;
        let boros = lari && !bebas; let lambat = if orang { 1.0 } else { [0.88, 0.95, 1.0][tingkat] }; o.napas = (o.napas + if boros { -TICK / 11.0 } else { TICK / if m < 0.2 { 9.0 } else { 15.0 } }).clamp(0.0, 1.0);
        let (mut mx, mut mz) = (mx, mz); let mut a = 10.5;
        let mut v = if lari { let p = (o.napas * 5.0).min(1.0); penuh * (0.8 + 0.2 * p) } else { penuh * 0.67 };
        v *= lambat; if punya { v *= 0.93; } if becek { v *= 0.84; }
        match o.mode {
            TENDANG => { v *= 0.62; a = 7.0; }
            SUNDUL => { a = 1.5; if o.t > 0.55 { o.mode = NORMAL; o.t = 0.0; } }
            REBUT => { mx = o.h.cos(); mz = o.h.sin(); v = 5.5; a = 5.0; }
            SELUNCUR | SELAM => { mx = 0.0; mz = 0.0; a = if o.mode == SELAM { if o.t < 0.35 { 0.5 } else { 11.0 } } else if o.t < 0.5 { 5.0 * l.cengkeram } else { 13.0 }; if o.mode == SELAM && o.t > 1.0 { o.mode = NORMAL; o.t = 0.0; } }
            JATUH => { mx = 0.0; mz = 0.0; a = 9.0; if o.t > 1.25 { o.mode = NORMAL; o.t = 0.0; } }
            OLENG => { v *= 0.35; a = 7.0; if o.t > 0.5 { o.mode = NORMAL; o.t = 0.0; } }
            TANGKAP => { mx = 0.0; mz = 0.0; a = 3.0; if o.t > 0.5 { o.mode = NORMAL; o.t = 0.0; } }
            PEGANG | LEMPAR => { mx = 0.0; mz = 0.0; a = 14.0; }
            RAYA => { v = penuh * 0.9; }
            _ => {}
        }
        let (wx, wz) = (mx * v, mz * v);
        let sv = o.vx.hypot(o.vz); let rem = sv > 0.5 && (wx * o.vx + wz * o.vz) / sv < sv - 0.3;
        let (dx, dz) = batas(wx - o.vx, wz - o.vz, a * if rem { 1.45 } else { 1.0 } * l.cengkeram * TICK);
        o.vx += dx; o.vz += dz; o.x += o.vx * TICK; o.z += o.vz * TICK;
        // badan berputar ke arah lari; kalau pelan, menghadap bola
        if matches!(o.mode, NORMAL | TENDANG | RAYA | OLENG) {
            let sv = o.vx.hypot(o.vz);
            let tuju = if o.mode == TENDANG && o.niat > 0 { o.na } else if sv > 1.6 || (punya && m > 0.15) { if m > 0.15 { (o.vz * 0.5 + mz * sv.max(1.0) * 0.5).atan2(o.vx * 0.5 + mx * sv.max(1.0) * 0.5) } else { o.vz.atan2(o.vx) } } else if punya { o.h } else { (bz - o.z).atan2(bx - o.x) };
            let r = (if sv > 5.5 { 7.0 } else { 11.0 }) * TICK; let d = beda(o.h, tuju); o.h += d.clamp(-r, r);
            if o.h > std::f32::consts::PI { o.h -= std::f32::consts::TAU } else if o.h < -std::f32::consts::PI { o.h += std::f32::consts::TAU }
        } else if o.mode == PEGANG && m > 0.2 { let d = beda(o.h, mz.atan2(mx)); o.h += d.clamp(-0.12, 0.12); }
        let (bhp, bhl) = if l.dinding { (self.u.hp - BADAN, self.u.hl - BADAN) } else { (self.u.hp + 2.5, self.u.hl + 2.2) };
        if o.x.abs() > bhp && !(o.z.abs() < self.u.gw - BADAN && o.x.abs() < self.u.hp + 1.2) { o.x = o.x.signum() * bhp; o.vx = 0.0; }
        if o.z.abs() > bhl { o.z = o.z.signum() * bhl; o.vz = 0.0; }
    }
    fn senggol(&mut self) {
        let n = self.o.len();
        for i in 0..n { if matches!(self.o[i].mode, ABSEN | JATUH | SELUNCUR) { continue; } for j in i + 1..n {
            if matches!(self.o[j].mode, ABSEN | JATUH | SELUNCUR) { continue; }
            let (dx, dz) = (self.o[j].x - self.o[i].x, self.o[j].z - self.o[i].z);
            if dx.abs() > 0.7 || dz.abs() > 0.7 { continue; }
            let d = dx.hypot(dz); if d >= BADAN * 2.0 || d < 1e-4 { continue; }
            let (nx, nz) = (dx / d, dz / d); let p = (BADAN * 2.0 - d) * 0.5;
            // yang sedang melindungi bola lebih kokoh
            let (bi, bj) = (if self.pem == i as i32 { 0.35 } else { 0.5 }, if self.pem == j as i32 { 0.35 } else { 0.5 }); let s = bi + bj;
            let rel = (self.o[i].vx - self.o[j].vx) * nx + (self.o[i].vz - self.o[j].vz) * nz;
            let k = if rel > 0.0 { rel * 0.8 } else { 0.0 };
            let (a, b) = (bi / s, bj / s);
            self.o[i].x -= nx * p * 2.0 * a; self.o[i].z -= nz * p * 2.0 * a; self.o[j].x += nx * p * 2.0 * b; self.o[j].z += nz * p * 2.0 * b;
            self.o[i].vx -= nx * k * a; self.o[i].vz -= nz * k * a; self.o[j].vx += nx * k * b; self.o[j].vz += nz * k * b;
        } }
    }

    // ---------- satu langkah ----------
    pub fn langkah(&mut self) {
        self.ev.clear();
        if self.fase == F_TAMAT { self.ft += TICK; return; }
        self.n += 1; self.ft += TICK; self.sejak_tendang = (self.sejak_tendang + TICK).min(99.0); self.kuasa = (self.kuasa + TICK).min(99.0);
        self.ramalkan();
        if self.adu == 0 && !matches!(self.fase, F_GOL | F_JEDA) && (self.fase == F_MAIN || self.ft < 12.0) { self.jam += TICK; }
        let bantu = self.urus_kendali();
        let mut mau = [(0.0f32, 0.0f32, false); 22];
        match self.fase {
            F_MAIN => {
                let (mut kejar, mut dua) = ([None; 2], [None; 2]);
                if self.adu == 0 { for t in 0..2 {
                    let orang = self.k.iter().filter(|k| k.tim as usize == t && k.kend >= 0).map(|k| self.jemput(k.kend as usize).0).fold(99.0, f32::min);
                    let mut v: Vec<(f32, usize)> = self.sepihak(t).filter(|&i| !self.kiper(i) && self.sadar(i) && self.pengendali(i).is_none()).map(|i| (self.jemput(i).0 + jar(self.p(i), self.bp()) * 0.02, i)).collect();
                    v.sort_by(|a, b| a.0.total_cmp(&b.0));
                    // kalau orangnya sudah dekat dengan bola, kawannya menutup ruang, bukan ikut mengerubung
                    let serah = orang < 0.9 && v.first().is_some_and(|x| x.0 > orang - 0.35);
                    if serah { dua[t] = v.first().map(|x| x.1); } else { kejar[t] = v.first().map(|x| x.1); dua[t] = v.get(1).map(|x| x.1); }
                } }
                for i in 0..self.o.len() {
                    if !self.ada(i) { continue; }
                    mau[i] = match self.pengendali(i) {
                        Some(s) if !self.kiper(i) || self.pem == i as i32 => self.gerak_orang(s, i),
                        Some(s) if self.pegang == i as i32 => { self.otak_kiper(i); let k = self.k[s]; (k.x, k.z, false) }
                        Some(s) if self.adu > 0 || (self.mati == B_PENALTI && self.sejak_tendang < 1.0) => { self.pilih_sisi(i, s); (0.0, 0.0, false) }
                        _ => if self.adu > 0 && !self.kiper(i) && self.oleh != i as i32 { (0.0, 0.0, false) } else { self.otak(i, &kejar, &dua, bantu) },
                    };
                }
            }
            F_GOL => { let t = self.mt as usize; let c = self.oleh; for i in 0..self.o.len() { if !self.ada(i) { continue; } mau[i] = if c >= 0 && self.tim(i) == t && !self.kiper(i) { if i as i32 == c { let g = self.b.x.signum(); self.ke(i, g * (self.u.hp - 2.5), self.o[i].z.signum() * (self.u.hl - 1.5), true) } else { let q = self.o[c as usize]; let a = i as f32 * 1.1; self.ke(i, q.x + a.cos() * 1.5, q.z + a.sin() * 1.5, true) } } else { let (x, z) = self.zona(i, 0.0, 0.0, false); let m = self.ke(i, x, z, false); (m.0 * 0.5, m.1 * 0.5, false) }; } }
            F_JEDA => for i in 0..self.o.len() { if self.ada(i) { let m = self.ke(i, (i as f32 - self.per as f32) * 0.8, self.u.hl - 1.0, false); mau[i] = (m.0 * 0.6, m.1 * 0.6, false); } },
            F_MATI => for i in 0..self.o.len() { if self.ada(i) { let (x, z) = self.zona(i, self.mx, self.mz, self.tim(i) == self.mt as usize); mau[i] = self.ke(i, x, z, false); } },
            _ => for i in 0..self.o.len() {
                if !self.ada(i) { continue; }
                let (x, z) = self.tempat(i); let j = jar(self.p(i), (x, z));
                mau[i] = self.ke(i, x, z, j > 3.0);
                // ancang-ancang: yang sudah berniat menendang berlari ke bolanya
                if self.fase == F_TUNGGU && self.oleh == i as i32 && self.o[i].niat > 0 && self.o[i].mode == NORMAL && self.mati != B_LEMPAR { let d = jar(self.p(i), self.bp()).max(0.1); mau[i] = ((self.b.x - self.o[i].x) / d, (self.b.z - self.o[i].z) / d, false); }
                if self.fase == F_TUNGGU && self.oleh != i as i32 { if let Some(s) = self.pengendali(i) { let k = self.k[s]; if k.x.hypot(k.z) > 0.15 && self.adu == 0 && !self.kiper(i) && jar((self.o[i].x + k.x, self.o[i].z + k.z), (self.mx, self.mz)) > if self.tim(i) == self.mt as usize { 1.5 } else { 4.6 } { mau[i] = (k.x, k.z, false); } } }
            },
        }
        for i in 0..self.o.len() { if self.ada(i) { self.gerak(i, mau[i]); if matches!(self.o[i].mode, REBUT | SELUNCUR) { self.urus_rebutan(i); } } }
        self.senggol();
        if matches!(self.fase, F_MAIN | F_TUNGGU) { for i in 0..self.o.len() { if self.ada(i) { self.laksanakan(i); } } }
        self.sentuh(&mau);
        if self.pegang >= 0 {
            let o = self.o[self.pegang as usize]; let (c, s) = (o.h.cos(), o.h.sin()); let b = &mut self.b;
            let (tx, ty, tz) = if o.t < 0.0 { (o.x + c * 0.2, 0.3, o.z + o.na * 0.75) } else { (o.x + c * 0.32, 1.05, o.z + s * 0.32) };
            b.x += (tx - b.x) * 0.3; b.y += (ty - b.y) * 0.3; b.z += (tz - b.z) * 0.3; b.vx = 0.0; b.vy = 0.0; b.vz = 0.0; b.wx = 0.0; b.wy = 0.0; b.wz = 0.0;
        } else if matches!(self.fase, F_SIAP | F_TUNGGU) { self.tata_bola(); }
        else { self.langkah_bola(); self.tangan(); }
        self.aturan();
    }
    /// bola melayang ke titik bola mati, lalu menunggu di kaki (atau di tangan untuk lemparan)
    fn tata_bola(&mut self) {
        let (mut x, mut y, mut z) = (self.mx, R, self.mz);
        if self.mati == B_LEMPAR && self.oleh >= 0 { let o = self.o[self.oleh as usize]; if jar((o.x, o.z), (self.mx, self.mz)) < 1.2 { x = o.x + o.h.cos() * 0.12; z = o.z + o.h.sin() * 0.12; y = 1.95; } }
        let b = &mut self.b; let k = if self.fase == F_TUNGGU { 0.35 } else { 0.11 };
        let d = jar((b.x, b.z), (x, z)); let lengkung = if y < 1.0 { (d * 0.16).min(1.6) } else { y };
        let (gx, gz) = batas((x - b.x) * k, (z - b.z) * k, 0.42); b.x += gx; b.z += gz; b.y += (y.max(lengkung) - b.y) * k.max(0.16); b.vx = 0.0; b.vy = 0.0; b.vz = 0.0; b.wx = 0.0; b.wz = 0.0; b.wy = 0.0;
    }
    /// kiper yang dikendalikan orang memilih sisi saat penalti ditendang
    fn pilih_sisi(&mut self, i: usize, s: usize) {
        if self.o[i].mode != NORMAL || self.sejak_tendang < 0.05 { return; }
        if self.penembak < 0 { self.otak_kiper(i); return; }
        let z = self.k[s].z; self.selam_tebak(i, if z.abs() > 0.3 { z.signum() } else { 0.0 });
    }
    fn selam_tebak(&mut self, i: usize, sisi: f32) {
        let o = self.o[i]; if o.mode != NORMAL { return; }
        let Some((w, y, z)) = self.ancaman(self.tim(i), o.x) else { return };
        let p = &mut self.o[i];
        if sisi == 0.0 { p.mode = TANGKAP; p.t = 0.0; p.nk = y.clamp(0.1, 2.3); return; }
        // menebak sisi yang benar: lompatan mengejar bola; salah sisi: tetap terbang ke sana
        let benar = z * sisi > 0.0; let v = if benar { (z.abs() / w.max(0.15)).min(5.6) } else { 5.0 };
        p.mode = SELAM; p.t = 0.0; p.vz = sisi * v; p.nk = if benar { y.clamp(0.25, 2.3) } else { 1.0 }; p.na = sisi;
    }

    fn aturan(&mut self) {
        let u = self.u;
        match self.fase {
            F_MATI => if self.ft > if matches!(self.mati, B_BEBAS | B_PENALTI) { 1.1 } else { 0.75 } {
                self.fase = F_SIAP; self.ft = 0.0;
                for i in 0..self.o.len() { if self.o[i].kartu >= 2 && self.o[i].mode != ABSEN { self.o[i].mode = ABSEN; self.o[i].x = 0.0; self.o[i].z = u.hl + 4.0; for s in 0..self.k.len() { if self.k[s].kend == i as i32 { self.ganti(s); } } } }
                self.tunjuk();
            },
            F_SIAP => {
                let i = self.oleh.max(0) as usize; let (x, z) = self.tempat(i); let d = jar(self.p(i), (x, z));
                let tahan = match self.mati { B_MULA => if self.n < 200 { 2.6 } else { 1.3 }, B_PENALTI => 1.9, B_BEBAS => 1.5, _ => 0.8 };
                if self.ft > tahan && (d < 0.45 || self.ft > 5.5) {
                    // setelah waktu berjalan penuh, yang tertinggal tidak ditunggu lagi
                    self.fase = F_TUNGGU; self.ft = 0.0;
                    if self.mati == B_LEMPAR { self.o[i].mode = LEMPAR; self.o[i].t = 0.0; self.o[i].vx = 0.0; self.o[i].vz = 0.0; }
                    if matches!(self.mati, B_MULA | B_PENALTI | B_BEBAS) { self.ev.push((Ev::Peluit, 0, self.mati as i32, 0.8)); }
                }
                let o = &mut self.o[i]; if d < 0.5 { let a = (self.mz - o.z).atan2(self.mx - o.x); let a = if self.mati == B_LEMPAR { (-self.mz.signum()).atan2(0.0) } else { a }; let k = beda(o.h, a); o.h += k * 0.2; }
            }
            F_TUNGGU => {
                let i = self.oleh.max(0) as usize; let t = self.tim(i);
                let (orang, kx, kz) = match self.pengendali(i) { Some(s) => (true, self.k[s].x, self.k[s].z), None => (false, 0.0, 0.0) };
                if orang && kx.hypot(kz) > 0.25 && self.o[i].mode != TENDANG { let a = kz.atan2(kx); let o = &mut self.o[i]; o.h += beda(o.h, a) * 0.15; }
                let w = if orang { if self.adu > 0 { 6.0 } else { 9.0 } } else { 0.7 + acak(self.benih, self.n - (self.ft / TICK) as u32) * 0.9 };
                if self.ft > w && self.o[i].niat == 0 && self.o[i].mode != TENDANG { self.ambil_otomatis(i, t); }
            }
            F_MAIN => {
                if self.adu > 0 { self.aturan_adu(); return; }
                let b = self.b; let s = b.x.signum();
                if b.x.abs() > u.hp + R && b.z.abs() < u.gw && b.y < u.gh && self.pegang < 0 {
                    // gawang di sisi +x dijaga tim 1
                    let t = if s > 0.0 { 0 } else { 1 };
                    self.skor[t] += 1;
                    let c = self.akhir; let sendiri = c >= 0 && self.tim(c as usize) != t;
                    self.ev.push((Ev::Gol, c, t as i32, if sendiri { 1.0 } else { 0.0 })); self.ev.push((Ev::Peluit, 2, 0, 1.0));
                    self.fase = F_GOL; self.ft = 0.0; self.mt = t as u8; self.pem = -1; self.tuju = -1; self.penembak = -1; self.oleh = if sendiri { -1 } else { c };
                    for i in 0..self.o.len() { self.o[i].niat = 0; if self.tim(i) == t && self.o[i].mode == NORMAL && c >= 0 && !sendiri { self.o[i].mode = RAYA; self.o[i].t = 0.0; } }
                    return;
                }
                if !self.l().dinding {
                    if b.x.abs() > u.hp + R {
                        let serang = if s > 0.0 { 0 } else { 1 }; // tim yang menyerang gawang ini
                        let oleh = if self.akhir >= 0 { self.tim(self.akhir as usize) } else { serang };
                        if b.z.abs() < u.gw * 2.2 && b.y < 6.0 && self.penembak >= 0 { self.ev.push((Ev::Luput, self.penembak, 1, 1.0)); }
                        if oleh == serang { self.ev.push((Ev::Keluar, B_GAWANG as i32, 0, 0.5)); self.henti(B_GAWANG, s * (u.hp - u.kd * 0.42), b.z.signum() * u.gw * 0.8, 1 - serang); }
                        else { self.ev.push((Ev::Keluar, B_POJOK as i32, 0, 0.6)); self.henti(B_POJOK, s * (u.hp - 0.25), b.z.signum() * (u.hl - 0.25), serang); }
                        return;
                    }
                    if b.z.abs() > u.hl + R {
                        let t = if self.akhir >= 0 { 1 - self.tim(self.akhir as usize) } else { 0 };
                        self.ev.push((Ev::Keluar, B_LEMPAR as i32, 0, 0.3));
                        self.henti(B_LEMPAR, b.x.clamp(-u.hp + 0.8, u.hp - 0.8), b.z.signum() * u.hl, t); return;
                    }
                }
                let habis = self.paruh * self.babak as f32; let lewat = self.jam - habis;
                if lewat > 0.0 {
                    // peluit menunggu serangan selesai, paling lama 6 detik
                    let gawat = self.penembak >= 0 || (b.x.abs() > u.hp - u.kd * 1.3 && self.pegang < 0);
                    if !gawat || lewat > 6.0 {
                        self.jam = habis; self.pem = -1; self.tuju = -1; self.pegang = -1; self.ft = 0.0;
                        for o in &mut self.o { o.niat = 0; if matches!(o.mode, PEGANG | TENDANG) { o.mode = NORMAL; } }
                        self.ev.push((Ev::Peluit, 3, self.babak as i32, 1.0));
                        self.fase = F_JEDA;
                    }
                }
            }
            F_GOL => if self.ft > LAMA_GOL { let t = 1 - self.mt as usize; self.tata_mula(t); },
            F_JEDA => if self.ft > 4.5 {
                if self.babak == 1 { self.babak = 2; for o in &mut self.o { o.napas = 1.0; } let t = 1 - (acak(self.benih, 1) * 2.0) as usize; self.tata_mula(t); }
                else if self.skor[0] == self.skor[1] && self.wajib { self.adu_ke = 0; self.tata_adu(); }
                else { self.fase = F_TAMAT; self.ft = 0.0; }
            },
            _ => {}
        }
    }
    /// bola mati diambil otak: pengambilnya bot, atau orangnya terlalu lama
    fn ambil_otomatis(&mut self, i: usize, t: usize) {
        let m = self.arah(t); let p = (self.mx, self.mz); let g = self.rumah(1 - t); let d = jar(p, (g, 0.0)); let u = self.u;
        let (jenis, kuat, a) = match self.mati {
            B_PENALTI => { let tz = (self.ngacak(801)).signum() * u.gw * (0.35 + 0.45 * self.acak(802)); (TEMBAK, 0.3 + 0.32 * self.acak(803), (tz - p.1).atan2(g - p.0)) }
            B_BEBAS if d < u.kd * 2.2 => { let tz = self.ngacak(801).signum() * u.gw * 0.7; (TEMBAK, 0.66, (tz - p.1).atan2(g - p.0)) }
            B_POJOK => (UMPAN, 0.35, (-p.1).atan2(g - m * u.kd * 0.4 - p.0)),
            _ => {
                let c = self.sepihak(t).filter(|&j| j != i && self.ada(j) && !self.kiper(j)).map(|j| { let q = self.p(j); let d = jar(p, q); (self.sela(t, p, q).min(1.5) + self.tekan(j).min(6.0) * 0.16 + (q.0 - p.0) * m * 0.012 - if d > 16.0 { (d - 16.0) * 0.08 } else { 0.0 } - if d < 3.0 { 1.0 } else { 0.0 } + self.acak(810 + j as u32) * 0.3, j, d) }).max_by(|a, b| a.0.total_cmp(&b.0));
                match c { Some((n, j, d)) => { let q = self.p(j); (if n < 0.6 && self.mati != B_MULA { UMPAN } else { OPER }, ((d - 7.0) / 20.0).clamp(0.05, 1.0), (q.1 - p.1).atan2(q.0 - p.0)) } None => (SAPU, 0.7, if m > 0.0 { 0.1 } else { 3.0 }) }
            }
        };
        let o = &mut self.o[i]; o.niat = jenis; o.nk = kuat; o.na = a; o.nt = 3.0;
    }
    fn aturan_adu(&mut self) {
        let b = self.b; let u = self.u; let t = self.mt as usize;
        if self.ft < 90.0 {
            let gol = b.x > u.hp + R && b.z.abs() < u.gw && b.y < u.gh && self.pegang < 0;
            let gagal = self.pegang >= 0 || (b.x > u.hp + R && !gol) || (self.sejak_tendang > 1.0 && (b.vx < 0.5 || self.sejak_tendang > 3.0)) || (self.penembak < 0 && self.sejak_tendang > 0.9);
            if !gol && !gagal { return; }
            self.adu_catat |= (if gol { 2 } else { 1 }) << (self.adu_ke as u32 % 16 * 2);
            if gol { self.adu_gol[t] += 1; }
            self.ev.push((Ev::Adu, self.oleh, gol as i32, 1.0)); self.ft = 100.0;
        } else if self.ft > 102.2 {
            self.adu_ke += 1; let k = self.adu_ke as i32; let (a, c) = (self.adu_gol[0] as i32, self.adu_gol[1] as i32);
            // tiga tendangan masing-masing, lalu satu-satu sampai berbeda
            let (sa, sc) = ((3 - (k + 1) / 2).max(0), (3 - k / 2).max(0));
            let usai = if k <= 6 { a > c + sc || c > a + sa || (k == 6 && a != c) } else { k % 2 == 0 && a != c };
            if usai || k >= 30 { self.fase = F_TAMAT; self.ft = 0.0; } else { if k % 16 == 0 { self.adu_catat = 0; } self.tata_adu(); }
        }
    }
    /// tim pemenang, kalau ada
    pub fn juara(&self) -> Option<usize> {
        let (a, b) = (self.skor[0] as i32 * 100 + self.adu_gol[0] as i32, self.skor[1] as i32 * 100 + self.adu_gol[1] as i32);
        if a > b { Some(0) } else if b > a { Some(1) } else if self.wajib { Some((acak(self.benih, 5) * 2.0) as usize) } else { None }
    }

    // ---------- jepretan ----------
    /// bilangan bulat semua supaya kirimannya kecil: letak dan laju pemain per cm, bola per mm
    pub fn simpan(&self, v: &mut Vec<f32>) {
        v.clear();
        let c = |x: f32| (x * 100.0).round(); let m = |x: f32| (x * 1000.0).round();
        v.extend([self.n as f32, self.fase as f32, c(self.ft), c(self.jam), self.babak as f32, self.skor[0] as f32, self.skor[1] as f32, self.pem as f32, self.akhir as f32, self.tuju as f32, self.pegang as f32, c(self.sejak_tendang), self.penembak as f32,
            c(self.kuasa), self.mati as f32, c(self.mx), c(self.mz), self.mt as f32, self.oleh as f32, self.adu as f32, self.adu_gol[0] as f32, self.adu_gol[1] as f32, self.adu_ke as f32, (self.adu_catat & 0xffff) as f32, (self.adu_catat >> 16) as f32]);
        let b = self.b; v.extend([m(b.x), m(b.y), m(b.z), m(b.vx), m(b.vy), m(b.vz), c(b.wx), c(b.wy), c(b.wz)]);
        for o in &self.o { v.extend([c(o.x), c(o.z), c(o.vx), c(o.vz), m(o.h), c(o.napas), o.mode as f32, c(o.t), o.niat as f32, c(o.nk), c(o.na), c(o.nt), c(o.sen), o.kartu as f32 + if o.lari { 10.0 } else { 0.0 }]); }
        for k in &self.k { v.extend([k.kend as f32, c(k.x), c(k.z), k.b as f32, k.lama as f32, c(k.isi), k.jk as f32, c(k.sejak.min(9.0))]); }
    }
    pub fn muat(&mut self, s: &[f32]) {
        if s.len() != KEPALA + ANGKA * self.o.len() + 8 * self.k.len() { return; }
        let c = |x: f32| x * 0.01; let m = |x: f32| x * 0.001;
        self.n = s[0] as u32; self.fase = s[1] as u8; self.ft = c(s[2]); self.jam = c(s[3]); self.babak = s[4] as u8; self.skor = [s[5] as u8, s[6] as u8]; self.pem = s[7] as i32; self.akhir = s[8] as i32; self.tuju = s[9] as i32; self.pegang = s[10] as i32; self.sejak_tendang = c(s[11]); self.penembak = s[12] as i32;
        self.kuasa = c(s[13]); self.mati = s[14] as u8; self.mx = c(s[15]); self.mz = c(s[16]); self.mt = s[17] as u8; self.oleh = s[18] as i32; self.adu = s[19] as u8; self.adu_gol = [s[20] as u8, s[21] as u8]; self.adu_ke = s[22] as u8; self.adu_catat = s[23] as u32 | (s[24] as u32) << 16;
        self.b = Bola { x: m(s[25]), y: m(s[26]), z: m(s[27]), vx: m(s[28]), vy: m(s[29]), vz: m(s[30]), wx: c(s[31]), wy: c(s[32]), wz: c(s[33]) };
        for (i, o) in self.o.iter_mut().enumerate() { let q = &s[KEPALA + i * ANGKA..]; *o = Orang { x: c(q[0]), z: c(q[1]), vx: c(q[2]), vz: c(q[3]), h: m(q[4]), napas: c(q[5]), mode: q[6] as u8, t: c(q[7]), niat: q[8] as u8, nk: c(q[9]), na: c(q[10]), nt: c(q[11]), sen: c(q[12]), kartu: q[13] as u8 % 10, lari: q[13] >= 10.0 }; }
        let d = KEPALA + self.o.len() * ANGKA;
        for (i, k) in self.k.iter_mut().enumerate() { let q = &s[d + i * 8..]; k.kend = q[0] as i32; k.x = c(q[1]); k.z = c(q[2]); k.b = q[3] as u8; k.lama = q[4] as u8; k.isi = c(q[5]); k.jk = q[6] as u8; k.sejak = c(q[7]); }
    }
}
pub const KEPALA: usize = 34;
pub const ANGKA: usize = 14;

#[cfg(test)]
mod t {
    use super::*;
    const RATA: Klub = Klub { laju: 5.0, tendang: 5.0, oper: 5.0, tahan: 5.0 };
    fn laga(lap: usize, per: usize, benih: u32, orang: &[u8]) -> Laga { Laga::baru(lap, per, benih, 60.0, [RATA; 2], [1, 1], orang, true, true) }
    /// lapangan kosong: semua pemain disingkirkan, tinggal bolanya
    fn bola(lap: usize) -> Laga { let mut g = laga(lap, 5, 1, &[]); for o in &mut g.o { o.mode = ABSEN; } g.fase = F_MAIN; g }
    fn jalan(g: &mut Laga, detik: f32) -> Vec<Kej> { let mut e = vec![]; for _ in 0..(detik * 60.0) as usize { g.langkah(); e.extend(g.ev.iter().copied()); } e }

    #[test]
    fn bola_memantul_makin_rendah_lalu_diam() {
        let mut g = bola(5); g.b = Bola { y: 3.0, ..Default::default() };
        let mut puncak = vec![]; let (mut naik, mut y) = (false, 3.0);
        for _ in 0..600 { g.langkah(); if g.b.y < y && naik { puncak.push(y); } naik = g.b.y > y; y = g.b.y; }
        assert!(puncak.len() >= 3 && puncak.windows(2).all(|p| p[1] < p[0]), "{puncak:?}");
        assert!((0.9..1.4).contains(&puncak[0]), "pantulan pertama dari 3 m: {}", puncak[0]);
        assert!(g.b.y == R && g.b.vy == 0.0);
    }
    #[test]
    fn bola_geser_berubah_menggelinding_dan_berhenti() {
        let mut g = bola(5); g.b = Bola { x: -20.0, y: R, vx: 10.0, ..Default::default() };
        jalan(&mut g, 0.8);
        assert!((g.b.vx + R * g.b.wz).abs() < 0.1, "tidak selip lagi"); assert!(g.b.vx < 7.0, "gesekan memakan laju: {}", g.b.vx);
        let jauh = |lap| { let mut g = bola(lap); g.b = Bola { x: -20.0, y: R, vx: 9.0, wz: -9.0 / R, ..Default::default() }; jalan(&mut g, 12.0); assert!(g.b.vx.abs() < 0.01); g.b.x + 20.0 };
        assert!(jauh(5) > jauh(1) && jauh(1) > jauh(2), "stadion licin, pasir berat: {} {} {}", jauh(5), jauh(1), jauh(2));
    }
    #[test]
    fn putaran_samping_membelokkan_bola() {
        let z = |wy| { let mut g = bola(5); g.b = Bola { x: -15.0, y: 1.0, vx: 22.0, vy: 4.0, wy, ..Default::default() }; jalan(&mut g, 0.8); g.b.z };
        assert!(z(40.0) < -0.5 && z(-40.0) > 0.5 && z(0.0).abs() < 0.01, "{} {}", z(40.0), z(-40.0));
    }
    #[test]
    fn tiang_mistar_dan_jaring() {
        let tembak = |y: f32, z: f32| { let mut g = bola(5); let u = g.u; g.b = Bola { x: u.hp - 4.0, y, z, vx: 24.0, vy: 0.8, ..Default::default() }; let e = jalan(&mut g, 0.5); (g, e) };
        let (g, e) = tembak(1.0, ukuran(5).gw); assert!(e.iter().any(|x| x.0 == Ev::Tiang) && g.b.vx < 0.0);
        let (g, e) = tembak(ukuran(5).gh, 0.5); assert!(e.iter().any(|x| x.0 == Ev::Tiang && x.1 == 1) && g.skor == [0, 0]);
        let (g, e) = tembak(1.0, 0.5); assert!(e.iter().any(|x| x.0 == Ev::Gol) && g.skor == [1, 0]);
        let (mut g, e2) = (g, e); assert!(e2.iter().any(|x| x.0 == Ev::Jaring)); jalan(&mut g, 1.0); assert!(g.b.x < g.u.hp + DALAM_JARING && g.b.x > g.u.hp, "bola tertahan di jaring");
    }
    #[test]
    fn keluar_lapangan_dan_kandang() {
        let mut g = bola(0); for i in [1, 6] { g.o[i].mode = NORMAL; g.o[i].x = -20.0; g.o[i].z = -12.0; }
        g.akhir = 1; g.b = Bola { y: R, z: 12.0, vz: 9.0, ..Default::default() }; jalan(&mut g, 0.5);
        assert!(g.mati == B_LEMPAR && g.mt == 1 && g.fase == F_MATI);
        let mut g = bola(4); g.b = Bola { y: R, z: 12.0, vz: 9.0, ..Default::default() }; let e = jalan(&mut g, 0.6);
        assert!(g.fase == F_MAIN && g.b.vz < 0.0 && e.iter().any(|x| x.0 == Ev::Dinding), "di kandang bola memantul dari dinding");
    }
    /// bot bermain sampai ada pemenang di semua lapangan dan jumlah pemain
    #[test]
    fn selesai_di_semua_lapangan() {
        for lap in 0..LAPANGAN.len() { for per in [5, 7, 11] {
            let mut g = laga(lap, per, 7 + lap as u32, &[]); let mut n = 0;
            while g.fase != F_TAMAT { g.langkah(); n += 1; assert!(n < 60 * 400, "{lap} {per} macet: fase {} mati {} ft {}", g.fase, g.mati, g.ft); assert!(g.b.x.is_finite() && g.o.iter().all(|o| o.x.is_finite() && o.x.abs() < g.u.hp + 5.0)); }
            assert!(g.juara().is_some());
        } }
    }
    #[test]
    fn adu_penalti_selesai() {
        let (mut gol, mut tendang) = (0, 0);
        for b in 0..40 {
            let mut g = laga(5, 5, b, &[]); g.adu_ke = 0; g.tata_adu(); let mut n = 0;
            while g.fase != F_TAMAT { g.langkah(); n += 1; assert!(n < 60 * 300, "macet di tendangan {} fase {} ft {}", g.adu_ke, g.fase, g.ft); for e in &g.ev { if e.0 == Ev::Adu { tendang += 1; gol += e.2; } } }
            assert!(g.adu_gol[0] != g.adu_gol[1], "{:?}", g.adu_gol);
        }
        let p = gol * 100 / tendang; println!("penalti masuk {p}%"); assert!((55..90).contains(&p), "penalti masuk {p}% dari {tendang}");
    }
    #[test]
    fn jepretan_bolak_balik_dan_ramalan_sama() {
        let mut a = laga(3, 7, 11, &[0, 1, 0]); a.masukan(0, 1.0, 0.2, 1); jalan(&mut a, 9.0);
        let mut v = vec![]; a.simpan(&mut v); assert_eq!(v.len(), KEPALA + ANGKA * 14 + 8 * 3);
        let mut b = laga(3, 7, 11, &[0, 1, 0]); b.muat(&v); let mut w = vec![]; b.simpan(&mut w); assert_eq!(v, w);
        for g in [&mut a, &mut b] { jalan(g, 0.3); }
        assert!((a.b.x - b.b.x).hypot(a.b.z - b.b.z) < 0.35, "ramalan 0,3 detik meleset {} m", (a.b.x - b.b.x).hypot(a.b.z - b.b.z));
    }
    fn siap() -> Laga { let mut g = laga(5, 7, 3, &[0]); g.fase = F_MAIN; g.ft = 0.0; for (i, o) in g.o.iter_mut().enumerate() { o.x = -25.0 + i as f32 * 0.9; o.z = 15.0; } g.k[0].kend = 6; g.o[6].x = 0.0; g.o[6].z = 0.0; g.o[6].h = 0.0; g.b = Bola { x: 0.5, y: R, ..Default::default() }; g }
    /// menggiring: bola selalu dekat kaki, tetapi bergerak sendiri (tidak menempel)
    #[test]
    fn giring_bola() {
        for (lari, batas, cepat) in [(0, 1.5, 3.8), (1, 2.2, 5.2)] {
            let mut g = siap(); g.masukan(0, 1.0, 0.0, lari); let mut jauh = vec![];
            for _ in 0..150 { g.langkah(); jauh.push(jar(g.p(6), g.bp())); }
            let (a, b) = (jauh[30..].iter().cloned().fold(0.0, f32::max), jauh[30..].iter().cloned().fold(9.0, f32::min));
            assert!(g.pem == 6 && a < batas && a - b > 0.05, "jarak bola {b}..{a}"); assert!(g.o[6].vx > cepat, "laju {}", g.o[6].vx);
            g.masukan(0, 0.0, 1.0, lari); jalan(&mut g, 1.0); assert!(g.pem == 6 && g.o[6].vz > cepat * 0.8, "belok tajam tetap menguasai: pem {} vz {}", g.pem, g.o[6].vz);
        }
    }
    #[test]
    fn oper_ke_arah_stik_dan_kendali_pindah() {
        let mut g = siap(); g.o[5].x = 10.0; g.o[5].z = 5.0; g.o[4].x = 9.0; g.o[4].z = -6.0; jalan(&mut g, 0.3);
        g.masukan(0, 0.88, 0.47, T_OPER); jalan(&mut g, 0.1); g.masukan(0, 0.88, 0.47, 0); let e = jalan(&mut g, 0.3);
        assert!(e.iter().any(|x| x.0 == Ev::Tendang && x.1 == 6 && x.2 == OPER as i32) && g.k[0].kend == 5, "kendali {}", g.k[0].kend);
        g.masukan(0, 0.0, 0.0, 0); jalan(&mut g, 1.5); assert_eq!(g.pem, 5, "operan sampai");
    }
    #[test]
    fn tembakan_orang_bisa_gol_dan_kalau_kepenuhan_melambung() {
        let tembak = |tahan: f32, benih: u32| { let mut g = siap(); g.benih = benih; g.o[7].mode = ABSEN; g.o[6].x = 20.0; g.b.x = 20.5; g.masukan(0, 0.9, 0.3, T_TEMBAK); jalan(&mut g, tahan); g.masukan(0, 0.9, 0.3, 0); let e = jalan(&mut g, 1.6); (e.iter().any(|x| x.0 == Ev::Gol), e.iter().any(|x| x.0 == Ev::Keluar)) };
        let n = |tahan| (0..40).filter(|&b| tembak(tahan, b).0).count();
        assert!(n(0.3) >= 33, "tanpa kiper dari 9 m: {} dari 40", n(0.3)); assert!(n(0.85) <= 15, "tenaga penuh mestinya melambung: {}", n(0.85));
    }
    #[test]
    fn seluncur_kena_orang_pelanggaran() {
        let mut g = siap(); g.o[8].x = 2.4; g.o[8].z = 0.3; g.o[8].h = std::f32::consts::PI; g.b.z = -3.0; g.b.x = -2.0; g.pem = 6; g.seluncur(8); g.o[8].vx = -8.0; g.o[8].vz = 0.0; g.o[8].h = std::f32::consts::PI; g.b.x = -1.6; g.b.z = 0.0;
        let e = jalan(&mut g, 0.6); assert!(e.iter().any(|x| x.0 == Ev::Jatuh) && g.mati == B_BEBAS && g.mt == 0, "{e:?}");
    }
    #[test]
    fn masukan_rusak_dan_semua_tombol() {
        for per in [5, 7, 11] { let mut g = laga(6, per, 5, &[0, 1, 0, 1]); let mut h = 1u32;
            for n in 0..60 * 150 { for s in 0..4 { h = h.wrapping_mul(1_103_515_245).wrapping_add(12345 + n); if h >> 28 == 0 { g.masukan(s, f32::NAN, 1.0, 63); } if h >> 27 == 3 { g.masukan(s, (h & 255) as f32 / 99.0 - 1.3, (h >> 8 & 255) as f32 / 99.0 - 1.3, (h >> 16) as u8 & 63); } } g.masukan(99, 0.0, 0.0, 1); g.langkah();
                assert!(g.b.x.is_finite() && g.b.y < 60.0 && g.o.iter().all(|o| o.x.is_finite() && o.h.is_finite())); if g.fase == F_TAMAT { break; } }
            let mut v: Vec<i32> = g.k.iter().map(|k| k.kend).filter(|k| *k >= 0).collect(); v.sort(); let n = v.len(); v.dedup(); assert_eq!(n, v.len(), "dua orang mengendalikan pemain yang sama"); }
    }
}
