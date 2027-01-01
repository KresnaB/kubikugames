//! Fisika meja air hockey: keping (lingkaran) di meja licin, dipantulkan dinding, sudut membulat, tiang gawang, dan pemukul.
//! Dicerminkan di `web/src/games/hokiFisika.js` (klien memprediksi keping supaya pukulan terasa langsung): ubah keduanya bersamaan.
//! Meja: x ke samping (-W..W), z memanjang (-L..L). Pihak 0 menjaga gawang di z = +L, pihak 1 di z = -L.

pub const W: f32 = 5.0;
pub const L: f32 = 9.0;
pub const R: f32 = 0.5; // jari-jari keping
pub const RM: f32 = 0.85; // jari-jari pemukul biasa
pub const SUDUT: f32 = 1.4;
pub const GAWANG: f32 = 1.9; // setengah lebar
pub const GAWANG_LEBAR: f32 = 2.9;
pub const TICK: f32 = 1.0 / 60.0; // satu sampel pemukul
pub const SUB: usize = 4;
pub const MAKS: f32 = 25.0;
pub const MAKS_PEMUKUL: f32 = 55.0;
const LICIN: f32 = 0.22; // laju yang hilang per detik
const PANTUL: f32 = 0.92;
const PANTUL_PEMUKUL: f32 = 0.72;
const LUNAK: f32 = 13.0; // di atas laju ini pukulan makin keras hanya menambah sedikit: tetap bisa diikuti mata
const ANGIN: f32 = 9.0; // laju keping yang ditiup ke seberang
const TUMBUH: f32 = 0.03; // pemukul membesar / mengecil per tick

#[derive(Clone, Copy, Debug, Default)]
pub struct Keping { pub x: f32, pub z: f32, pub vx: f32, pub vz: f32 }

#[derive(Clone, Copy, Debug)]
pub struct Pemukul { pub x: f32, pub z: f32, pub vx: f32, pub vz: f32, pub r: f32, pub rt: f32, pub sisi: usize, pub lewat: u8, dx: f32, dz: f32 } // lewat: sekian tick lagi tidak menyentuh keping

#[derive(Clone, Copy, Debug)]
pub struct Gawang { pub lebar: [f32; 2], pub tameng: [bool; 2], pub tiup: Option<usize> }

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kena { Pemukul(usize, f32), Dinding(f32), Tameng(usize), Gol(usize) }

pub fn arah(sisi: usize) -> f32 { if sisi == 0 { 1.0 } else { -1.0 } }

impl Pemukul {
    pub fn baru(x: f32, z: f32, r: f32, sisi: usize) -> Self { Pemukul { x, z, vx: 0.0, vz: 0.0, r, rt: r, sisi, lewat: 0, dx: 0.0, dz: 0.0 } }
    /// batas gerak: setengah meja sendiri
    pub fn batasi(x: f32, z: f32, r: f32, sisi: usize) -> (f32, f32) {
        let s = arah(sisi);
        (x.clamp(-W + r, W - r), (z * s).clamp(r, L - r) * s)
    }
    /// menuju satu sampel; geraknya dibagi rata ke langkah-langkah `tick` berikutnya
    pub fn tuju(&mut self, x: f32, z: f32) {
        let (x, z) = Self::batasi(x, z, self.r, self.sisi);
        let (mut dx, mut dz) = (x - self.x, z - self.z);
        let (d, maks) = (dx.hypot(dz), MAKS_PEMUKUL * TICK);
        if d > maks { dx *= maks / d; dz *= maks / d; }
        (self.dx, self.dz) = (dx, dz);
        // laju pukulan diratakan: kiriman yang datang bergerombol tidak jadi pukulan super
        self.vx = self.vx * 0.35 + dx / TICK * 0.65;
        self.vz = self.vz * 0.35 + dz / TICK * 0.65;
    }
}

fn pantul(k: &mut Keping, nx: f32, nz: f32, e: f32) -> f32 {
    let v = k.vx * nx + k.vz * nz;
    if v < 0.0 { k.vx -= (1.0 + e) * v * nx; k.vz -= (1.0 + e) * v * nz; }
    (-v).max(0.0)
}

fn batas(k: &mut Keping) { let v = k.vx.hypot(k.vz); if v > MAKS { k.vx *= MAKS / v; k.vz *= MAKS / v; } }

fn langkah(k: &mut Keping, ps: &mut [Pemukul], g: &Gawang, e: &mut Vec<Kena>) {
    let dt = TICK / SUB as f32;
    let f = 1.0 - LICIN * dt;
    k.vx *= f; k.vz *= f;
    k.x += k.vx * dt; k.z += k.vz * dt;
    for (i, p) in ps.iter().enumerate() {
        if g.tiup == Some(p.sisi) || p.lewat > 0 { continue; }
        let (dx, dz) = (k.x - p.x, k.z - p.z);
        let (d, rr) = (dx.hypot(dz), R + p.r);
        if d >= rr { continue; }
        let (nx, nz) = if d > 1e-4 { (dx / d, dz / d) } else { (0.0, -arah(p.sisi)) };
        k.x = p.x + nx * rr; k.z = p.z + nz * rr;
        k.vx -= p.vx; k.vz -= p.vz;
        let kuat = pantul(k, nx, nz, PANTUL_PEMUKUL);
        k.vx += p.vx; k.vz += p.vz;
        let v = k.vx.hypot(k.vz);
        if kuat > 0.0 && v > LUNAK { let f = (LUNAK + (v - LUNAK) * 0.4) / v; k.vx *= f; k.vz *= f; }
        if kuat > 0.3 { e.push(Kena::Pemukul(i, kuat)); }
    }
    dinding(k, g, e);
    // terjepit di antara pemukul dan dinding: pemukulnya yang tertahan, kepingnya diperas perlahan ke samping (tidak meloncat)
    for p in ps.iter_mut() {
        if g.tiup == Some(p.sisi) || p.lewat > 0 { continue; }
        let (dx, dz) = (k.x - p.x, k.z - p.z);
        let (d, rr) = (dx.hypot(dz), R + p.r);
        if d >= rr - 0.001 || d < 1e-4 { continue; }
        (p.x, p.z) = Pemukul::batasi(k.x - dx / d * rr, k.z - dz / d * rr, p.r, p.sisi);
        if k.x.abs() > W - R - 0.05 { k.vz += if dz >= 0.0 { 0.7 } else { -0.7 }; } else { k.vx += if dx >= 0.0 { 0.7 } else { -0.7 }; }
    }
    batas(k);
}

fn dinding(k: &mut Keping, g: &Gawang, e: &mut Vec<Kena>) {
    let mut kuat = 0.0f32;
    let sz = if k.z >= 0.0 { 1.0 } else { -1.0 };
    let sx = if k.x >= 0.0 { 1.0 } else { -1.0 };
    let sisi = if k.z >= 0.0 { 0 } else { 1 };
    let (ax, az) = (k.x.abs(), k.z.abs());
    if ax > W - SUDUT && az > L - SUDUT {
        let (dx, dz) = (ax - (W - SUDUT), az - (L - SUDUT));
        let d = dx.hypot(dz);
        if d > SUDUT - R {
            let (nx, nz) = (-dx / d * sx, -dz / d * sz);
            k.x = (W - SUDUT + dx / d * (SUDUT - R)) * sx; k.z = (L - SUDUT + dz / d * (SUDUT - R)) * sz;
            kuat = pantul(k, nx, nz, PANTUL);
        }
    } else {
        if ax > W - R { k.x = (W - R) * sx; kuat = pantul(k, -sx, 0.0, PANTUL); }
        if az > L - R {
            let b = g.lebar[sisi];
            if ax >= b { k.z = (L - R) * sz; kuat = kuat.max(pantul(k, 0.0, -sz, PANTUL)); }
            else if g.tameng[sisi] { k.z = (L - R) * sz; if pantul(k, 0.0, -sz, PANTUL) > 0.0 { e.push(Kena::Tameng(sisi)); } }
            else if az > L { if ax > b - R { k.x = (b - R) * sx; kuat = pantul(k, -sx, 0.0, 0.5); } if az > L + R { e.push(Kena::Gol(sisi)); } }
            else {
                let (dx, dz) = (k.x - b * sx, k.z - L * sz);
                let d = dx.hypot(dz);
                if d < R && d > 1e-4 { let (nx, nz) = (dx / d, dz / d); k.x = b * sx + nx * R; k.z = L * sz + nz * R; kuat = pantul(k, nx, nz, PANTUL); }
            }
        }
    }
    if kuat > 0.8 { e.push(Kena::Dinding(kuat)); }
}

/// angin meja mendorong keping yang terlalu lama di sisi `s` ke seberang, melewati pemukul di sisi itu
fn angin(k: &mut Keping, s: usize) { k.vx *= 0.94; k.vz += (-arah(s) * ANGIN - k.vz) * 0.12; }

/// satu tick (1/60 detik): pemukul bergerak ke sampelnya sambil keping meluncur
pub fn tick(ks: &mut [Keping], ps: &mut [Pemukul], g: &Gawang, e: &mut Vec<(usize, Kena)>) {
    let mut kena = vec![];
    for p in ps.iter_mut() { p.r += (p.rt - p.r).clamp(-TUMBUH, TUMBUH); }
    if let Some(s) = g.tiup { for k in ks.iter_mut() { angin(k, s); } }
    for _ in 0..SUB {
        for p in ps.iter_mut() { p.x += p.dx / SUB as f32; p.z += p.dz / SUB as f32; }
        for (i, k) in ks.iter_mut().enumerate() {
            langkah(k, ps, g, &mut kena);
            e.extend(kena.drain(..).map(|x| (i, x)));
        }
        if let [a, b] = ks { // dua keping saling memantul
            let (dx, dz) = (b.x - a.x, b.z - a.z);
            let d = dx.hypot(dz);
            if d < 2.0 * R && d > 1e-4 {
                let (nx, nz, q) = (dx / d, dz / d, R - d / 2.0);
                a.x -= nx * q; a.z -= nz * q; b.x += nx * q; b.z += nz * q;
                let v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
                if v < 0.0 { a.vx += v * nx; a.vz += v * nz; b.vx -= v * nx; b.vz -= v * nz; batas(a); batas(b); }
            }
        }
    }
    for p in ps.iter_mut() { (p.dx, p.dz) = (0.0, 0.0); p.lewat = p.lewat.saturating_sub(1); }
}
/// pemukul yang tidak mendapat sampel baru: berhenti di tempat
pub fn diam(p: &mut Pemukul) { p.vx *= 0.35; p.vz *= 0.35; }

#[cfg(test)]
mod t {
    use super::*;
    const G: Gawang = Gawang { lebar: [GAWANG; 2], tameng: [false; 2], tiup: None };
    fn main(k: Keping, n: usize, g: &Gawang) -> (Keping, Vec<Kena>) {
        let (mut ks, mut e) = ([k], vec![]);
        for _ in 0..n { tick(&mut ks, &mut [], g, &mut e); if e.iter().any(|x| matches!(x.1, Kena::Gol(_))) { break; } }
        (ks[0], e.into_iter().map(|x| x.1).collect())
    }
    #[test]
    fn gol_dan_tameng() {
        let k = Keping { x: 0.3, z: 0.0, vx: 0.0, vz: 20.0 };
        assert!(main(k, 60, &G).1.contains(&Kena::Gol(0)));
        assert!(main(Keping { vz: -20.0, ..k }, 60, &G).1.contains(&Kena::Gol(1)));
        let (a, e) = main(k, 40, &Gawang { tameng: [true, false], ..G });
        assert!(e.contains(&Kena::Tameng(0)) && !e.contains(&Kena::Gol(0)) && a.vz < 0.0);
        // di luar mulut gawang memantul; gawang lebar menerimanya
        let s = Keping { x: 2.3, ..k };
        assert!(!main(s, 60, &G).1.iter().any(|x| matches!(x, Kena::Gol(_))));
        assert!(main(s, 60, &Gawang { lebar: [GAWANG_LEBAR, GAWANG], ..G }).1.contains(&Kena::Gol(0)));
    }
    /// keping tidak pernah keluar meja dan tidak pernah menjadi lebih cepat dari batas, sekeras apa pun pemukulnya
    #[test]
    fn tetap_di_meja() {
        for benih in 0..40u64 {
            let mut a = fastrand::Rng::with_seed(benih);
            let mut ks = [Keping { x: a.f32() * 6.0 - 3.0, z: a.f32() * 10.0 - 5.0, vx: a.f32() * 40.0 - 20.0, vz: a.f32() * 40.0 - 20.0 }, Keping { x: 1.0, z: 0.0, vx: 3.0, vz: 9.0 }];
            let mut ps = [Pemukul::baru(0.0, 6.0, RM, 0), Pemukul::baru(0.0, -6.0, 1.25, 1)];
            let g = Gawang { lebar: [GAWANG; 2], tameng: [true; 2], tiup: None };
            for _ in 0..1800 {
                for (i, p) in ps.iter_mut().enumerate() { let k = ks[i]; p.tuju(k.x + a.f32() * 3.0 - 1.5, k.z + a.f32() * 3.0 - 1.5); }
                tick(&mut ks, &mut ps, &g, &mut vec![]);
                for k in &ks {
                    assert!(k.x.abs() <= W + 0.01 && k.z.abs() <= L + 0.01, "{k:?} benih {benih}");
                    assert!(k.vx.hypot(k.vz) < MAKS + 0.1, "{k:?}");
                }
                for p in &ps { assert!(p.z * arah(p.sisi) >= p.r - 0.001 && p.x.abs() <= W - p.r + 0.001); }
            }
        }
    }
    #[test]
    fn pukulan() {
        let (mut ks, mut ps, mut e) = ([Keping { x: 0.0, z: 3.0, ..Default::default() }], [Pemukul::baru(0.0, 6.0, RM, 0)], vec![]);
        for i in 0..30 { ps[0].tuju(0.0, 6.0 - i as f32 * 0.25); tick(&mut ks, &mut ps, &G, &mut e); }
        assert!(e.iter().any(|x| matches!(x.1, Kena::Pemukul(0, _))) && ks[0].vz < -12.0, "{:?}", ks[0]);
    }
    /// lintasan baku untuk `test/hoki.mjs` (kesamaan dengan hokiFisika.js). Setelah mengubah fisika: `HOKI_TULIS=1 cargo test lintasan_baku`
    #[test]
    fn lintasan_baku() {
        let mut semua = vec![];
        for b in 0..16 {
            let c = b as f32;
            let mut ks = vec![Keping { x: (c * 1.7).sin() * 3.0, z: (c * 2.3).cos() * 2.0, vx: (c * 0.9).cos() * 18.0, vz: (c * 1.3).sin() * 22.0 }];
            if b % 4 == 3 { ks.push(Keping { x: 0.5, z: -1.0, vx: 5.0, vz: -9.0 }); }
            let mut ps = [Pemukul::baru(0.0, 6.0, RM, 0), Pemukul::baru(0.0, -6.0, 1.2, 1)];
            let g = Gawang { lebar: [GAWANG, if b % 2 == 0 { GAWANG } else { GAWANG_LEBAR }], tameng: [b % 3 == 0, false], tiup: (b == 5).then_some(0) };
            let mut titik = vec![];
            for i in 0..40 {
                let t = i as f32;
                ps[0].tuju((t * 0.13 + c).sin() * 3.5, 4.5 + (t * 0.17 + c).cos() * 4.0);
                ps[1].tuju((t * 0.11 - c).sin() * 3.5, -4.5 + (t * 0.19 + c).cos() * 4.0);
                tick(&mut ks, &mut ps, &g, &mut vec![]);
                if i % 10 == 9 { titik.push(ks.iter().map(|k| [k.x, k.z, k.vx, k.vz].map(|v| (v * 1000.0).round() / 1000.0)).collect::<Vec<_>>()); }
            }
            semua.push(titik);
        }
        let berkas = concat!(env!("CARGO_MANIFEST_DIR"), "/test/hoki.json");
        if std::env::var("HOKI_TULIS").is_ok() { std::fs::write(berkas, serde_json::to_string(&semua).unwrap() + "\n").unwrap(); }
        let baku: Vec<Vec<Vec<[f32; 4]>>> = serde_json::from_str(&std::fs::read_to_string(berkas).unwrap()).unwrap();
        for (a, b) in semua.iter().flatten().flatten().flatten().zip(baku.iter().flatten().flatten().flatten()) { assert!((a - b).abs() < 0.05, "{a} {b}"); }
    }
}
