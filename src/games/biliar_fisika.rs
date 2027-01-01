//! Fisika biliar: bola di bidang meja (x, z) dengan putaran tiga sumbu. Satuan meter, detik, dan radian; y ke atas.
//! Tiap bola meluncur (gesekan kain memutar bola), lalu menggelinding, lalu diam. Di antara dua kejadian percepatannya
//! tetap, jadi lintasan cukup disimpan sebagai kunci (posisi, kecepatan, percepatan, putaran) dan klien menghitung sisanya.
use serde_json::{json, Value};

pub const R: f64 = 0.028575; // jari-jari bola (2 1/4 inci)
pub const PX: f64 = 1.27; // setengah panjang bidang main (meja 9 kaki)
pub const PZ: f64 = 0.635;
pub const KEPALA: f64 = -0.635; // garis kepala: bola putih dipasang di belakangnya saat pecah
pub const KAKI: f64 = 0.635; // titik kaki: puncak segitiga, tempat bola dipasang lagi
pub const VMAX: f64 = 9.0;
const G: f64 = 9.81;
const MU_LUNCUR: f64 = 0.2;
const MU_GULIR: f64 = 0.0105;
const PELAN_PUTAR: f64 = 11.0; // perlambatan putaran samping (rad/s^2)
const E_BOLA: f64 = 0.95;
const MU_BOLA: f64 = 0.018; // kecil, supaya arah bola sasaran cocok dengan garis bantu di klien
const MU_KARET: f64 = 0.16;
const DT: f64 = 0.0005;
const LAMA_MAKS: f64 = 30.0;

type V2 = (f64, f64);
fn panjang(a: V2) -> f64 { a.0.hypot(a.1) }

/// lubang: (pusat x, pusat z, jari-jari). Bola jatuh begitu titik tengahnya melewati bibir.
pub const LUBANG: [(f64, f64, f64); 6] = {
    const S: f64 = 0.03;
    const RS: f64 = 0.062;
    const T: f64 = PZ + 0.052;
    [(-PX - S, -PZ - S, RS), (0.0, -T, 0.058), (PX + S, -PZ - S, RS), (-PX - S, PZ + S, RS), (0.0, T, 0.058), (PX + S, PZ + S, RS)]
};
pub const MULUT_SUDUT: f64 = 0.088; // jarak hidung karet dari sudut, di tiap sisi
pub const MULUT_TENGAH: f64 = 0.068; // setengah lebar mulut lubang tengah
const BIBIR: f64 = 0.06; // panjang bibir karet yang membelok ke dalam lubang
const SUDUT_BIBIR: f64 = 0.66; // 38 derajat dari arah karet
const TENGAH_BIBIR: f64 = 1.31; // 75 derajat

/// ruas karet: enam sisi lurus dan dua belas bibir lubang
pub fn ruas() -> Vec<(V2, V2)> {
    let mut l = vec![];
    let (cs, ss) = (BIBIR * SUDUT_BIBIR.cos(), BIBIR * SUDUT_BIBIR.sin());
    let (ct, st) = (BIBIR * TENGAH_BIBIR.cos(), BIBIR * TENGAH_BIBIR.sin());
    for sz in [-1.0, 1.0] {
        for sx in [-1.0, 1.0] {
            let (a, b) = ((sx * MULUT_TENGAH, sz * PZ), (sx * (PX - MULUT_SUDUT), sz * PZ));
            l.push((a, b));
            l.push((a, (a.0 - sx * ct, a.1 + sz * st)));
            l.push((b, (b.0 + sx * cs, b.1 + sz * ss)));
        }
    }
    for sx in [-1.0, 1.0] {
        let (a, b) = ((sx * PX, -(PZ - MULUT_SUDUT)), (sx * PX, PZ - MULUT_SUDUT));
        l.push((a, b));
        l.push((a, (a.0 + sx * ss, a.1 - cs)));
        l.push((b, (b.0 + sx * ss, b.1 + cs)));
    }
    l
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Gerak { Diam, Luncur, Gulir }

#[derive(Clone, Copy, Debug)]
struct Bola { n: u8, p: V2, v: V2, a: V2, w: [f64; 3], g: Gerak, ada: bool }

/// titik belok lintasan satu bola. `lubang` terisi pada kunci terakhir bola yang masuk.
#[derive(Clone, Copy, Debug)]
pub struct Kunci { pub t: f64, pub p: V2, pub v: V2, pub a: V2, pub w: [f64; 3] }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Apa { Bola, Karet, Masuk }
#[derive(Clone, Copy, Debug)]
pub struct Kejadian { pub t: f64, pub apa: Apa, pub n: u8, pub m: u8, pub kuat: f64 }

/// satu pukulan: sudut arah (atan2(z, x)), tenaga 0..1, titik pukul pada bola putih (-1..1, kanan & atas)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Pukul { pub sudut: f64, pub tenaga: f64, pub sx: f64, pub sy: f64 }

#[derive(Debug, Default)]
pub struct Hasil {
    pub jalur: Vec<(u8, Vec<Kunci>)>,
    pub kejadian: Vec<Kejadian>,
    pub masuk: Vec<(u8, usize)>, // urut waktu: (bola, lubang)
    pub pertama: Option<u8>, // bola pertama yang disentuh bola putih
    pub karet: bool, // ada bola menyentuh karet setelah sentuhan pertama
    pub ke_karet: usize, // berapa bola bernomor yang menyentuh karet
    pub akhir: Vec<(u8, V2)>, // bola yang masih di meja
    pub lama: f64,
}

pub fn laju(tenaga: f64) -> f64 { 0.12 + (VMAX - 0.12) * tenaga.clamp(0.0, 1.0).powf(1.7) }

impl Bola {
    /// kecepatan titik sentuh bola dengan kain
    fn geser(&self) -> V2 { (self.v.0 + R * self.w[2], self.v.1 - R * self.w[0]) }
    fn samakan(&mut self) {
        let u = self.geser();
        if panjang(u) > 0.006 { self.g = Gerak::Luncur; let l = panjang(u); self.a = (-MU_LUNCUR * G * u.0 / l, -MU_LUNCUR * G * u.1 / l); return; }
        let v = panjang(self.v);
        if v > 0.004 {
            self.g = Gerak::Gulir;
            self.a = (-MU_GULIR * G * self.v.0 / v, -MU_GULIR * G * self.v.1 / v);
            self.w[0] = self.v.1 / R; self.w[2] = -self.v.0 / R;
        } else { self.g = Gerak::Diam; self.v = (0.0, 0.0); self.a = (0.0, 0.0); self.w = [0.0; 3]; }
    }
    fn maju(&mut self, dt: f64) {
        self.p.0 += self.v.0 * dt + 0.5 * self.a.0 * dt * dt;
        self.p.1 += self.v.1 * dt + 0.5 * self.a.1 * dt * dt;
        self.v.0 += self.a.0 * dt; self.v.1 += self.a.1 * dt;
        // gesekan yang sama memutar bola; rumus ini juga benar untuk bola yang sudah menggelinding
        if self.g == Gerak::Luncur { self.w[0] -= 2.5 / R * self.a.1 * dt; self.w[2] += 2.5 / R * self.a.0 * dt; } else { self.w[0] = self.v.1 / R; self.w[2] = -self.v.0 / R; }
        self.w[1] -= self.w[1].signum() * (PELAN_PUTAR * dt).min(self.w[1].abs());
    }
    /// fase gerak berakhir pada langkah ini?
    fn habis(&self) -> bool {
        match self.g {
            Gerak::Luncur => { let u = self.geser(); u.0 * self.a.0 + u.1 * self.a.1 >= -1e-9 || panjang(u) < 3.5 * MU_LUNCUR * G * DT }
            Gerak::Gulir => self.v.0 * self.a.0 + self.v.1 * self.a.1 >= 0.0 || panjang(self.v) < 0.004,
            Gerak::Diam => false,
        }
    }
    fn kunci(&self, t: f64) -> Kunci { Kunci { t, p: self.p, v: self.v, a: self.a, w: self.w } }
}

/// tumbukan dua bola dengan sedikit gesekan: putaran bola putih menular dan melempar bola sasaran sedikit
fn tumbuk(a: &mut Bola, b: &mut Bola) -> f64 {
    let d = (b.p.0 - a.p.0, b.p.1 - a.p.1);
    let l = panjang(d).max(1e-9);
    let n = (d.0 / l, d.1 / l);
    let rel = (a.v.0 - b.v.0, a.v.1 - b.v.1);
    let vn = rel.0 * n.0 + rel.1 * n.1;
    if vn <= 0.0 { return 0.0; }
    let j = 0.5 * (1.0 + E_BOLA) * vn;
    // kecepatan relatif permukaan di titik sentuh: mendatar (searah t) dan tegak
    let t = (-n.1, n.0);
    let putar = |q: &Bola| (q.w[0] * n.0 + q.w[2] * n.1, q.w[1]); // (komponen sepanjang n, tidak dipakai; sumbu tegak)
    let (_, wa) = putar(a);
    let (_, wb) = putar(b);
    // w x r dengan r = +-R n: mendatar = -R wy (di kedua bola), tegak = R (w x n).y
    let st = rel.0 * t.0 + rel.1 * t.1 - R * (wa + wb);
    let tegak = |q: &Bola| R * (q.w[2] * n.0 - q.w[0] * n.1);
    let sy = tegak(a) + tegak(b);
    let s = st.hypot(sy);
    if s > 1e-9 {
        let f = (MU_BOLA * j).min(s / 7.0);
        let (ft, fy) = (-f * st / s, -f * sy / s);
        a.v.0 += ft * t.0; a.v.1 += ft * t.1;
        b.v.0 -= ft * t.0; b.v.1 -= ft * t.1;
        let k = 2.5 / R;
        a.w[1] -= k * ft; b.w[1] -= k * ft;
        for q in [&mut *a, &mut *b] { q.w[2] += k * fy * n.0; q.w[0] -= k * fy * n.1; }
    }
    a.v.0 -= j * n.0; a.v.1 -= j * n.1;
    b.v.0 += j * n.0; b.v.1 += j * n.1;
    a.samakan(); b.samakan();
    vn
}

/// pantulan karet; n = arah normal dari karet ke bola
fn pantul(b: &mut Bola, n: V2) -> f64 {
    let vn = -(b.v.0 * n.0 + b.v.1 * n.1);
    if vn <= 0.0 { return 0.0; }
    let e = (0.9 - 0.035 * vn).max(0.6);
    let t = (-n.1, n.0);
    let jn = (1.0 + e) * vn;
    // titik sentuh r = -R n: kecepatan mendatarnya = vt + R wy
    let st = b.v.0 * t.0 + b.v.1 * t.1 + R * b.w[1];
    let f = -st.signum() * (MU_KARET * jn).min(st.abs() * 2.0 / 7.0);
    b.v.0 += jn * n.0 + f * t.0;
    b.v.1 += jn * n.1 + f * t.1;
    b.w[1] += 2.5 / R * f;
    // karet menyentuh di atas titik tengah: putaran maju sebagian besar ikut berbalik
    let maju = -R * (b.w[2] * n.0 - b.w[0] * n.1); // kecepatan gulir searah n
    let baru = 0.22 * maju + 0.78 * e * vn;
    let d = (baru - maju) / R;
    b.w[2] -= d * n.0; b.w[0] += d * n.1;
    b.samakan();
    vn
}

/// hitung satu pukulan sampai semua bola diam. `bola[0]` harus bola putih. `cepat` = tanpa menyimpan lintasan (untuk bot).
pub fn simulasi(bola: &[(u8, V2)], q: Pukul, cepat: bool) -> Hasil {
    thread_local! { static RUAS: Vec<(V2, V2)> = ruas(); }
    RUAS.with(|ruas| jalankan(ruas, bola, q, cepat))
}

fn jalankan(ruas: &[(V2, V2)], bola: &[(u8, V2)], q: Pukul, cepat: bool) -> Hasil {
    let mut b: Vec<Bola> = bola.iter().map(|&(n, p)| Bola { n, p, v: (0.0, 0.0), a: (0.0, 0.0), w: [0.0; 3], g: Gerak::Diam, ada: true }).collect();
    let n = b.len();
    let (dx, dz) = (q.sudut.cos(), q.sudut.sin());
    let v0 = laju(q.tenaga);
    let l = q.sx.hypot(q.sy).max(1.0);
    let (sx, sy) = (0.5 * q.sx / l, 0.5 * q.sy / l); // paling jauh setengah jari-jari dari tengah
    {
        let c = &mut b[0];
        c.v = (v0 * dx, v0 * dz);
        let k = 2.5 * v0 / R;
        c.w = [k * sy * dz, k * sx, -k * sy * dx];
        c.samakan();
    }
    let mut h = Hasil::default();
    let mut jalur: Vec<Vec<Kunci>> = vec![vec![]; n];
    jalur[0].push(b[0].kunci(0.0));
    let mut t = 0.0;
    let mut kena_karet = [false; 16];
    while t < LAMA_MAKS {
        let mut jalan = false;
        for i in 0..n {
            if !b[i].ada || b[i].g == Gerak::Diam { continue; }
            jalan = true;
            b[i].maju(DT);
            if b[i].habis() {
                // akhir meluncur: samakan putaran dengan laju supaya tidak berganti-ganti fase
                if b[i].g == Gerak::Luncur { let v = b[i].v; b[i].w[0] = v.1 / R; b[i].w[2] = -v.0 / R; } else { b[i].v = (0.0, 0.0); b[i].w[0] = 0.0; b[i].w[2] = 0.0; }
                b[i].samakan();
                if !cepat { let k = b[i].kunci(t + DT); jalur[i].push(k); }
            }
        }
        if !jalan { break; }
        t += DT;
        // bola dengan bola
        for i in 0..n {
            for j in i + 1..n {
                if !b[i].ada || !b[j].ada || (b[i].g == Gerak::Diam && b[j].g == Gerak::Diam) { continue; }
                let d = (b[j].p.0 - b[i].p.0, b[j].p.1 - b[i].p.1);
                let jj = d.0 * d.0 + d.1 * d.1;
                if jj >= 4.0 * R * R { continue; }
                let rel = (b[i].v.0 - b[j].v.0, b[i].v.1 - b[j].v.1);
                let dekat = d.0 * rel.0 + d.1 * rel.1;
                if dekat <= 0.0 { continue; }
                // mundur ke saat tepat bersentuhan
                let vv = (rel.0 * rel.0 + rel.1 * rel.1).max(1e-12);
                let sisa = dekat * dekat - vv * (jj - 4.0 * R * R);
                let mundur = ((-dekat + sisa.max(0.0).sqrt()) / vv).clamp(0.0, DT);
                let (kiri, kanan) = b.split_at_mut(j);
                let (p, r) = (&mut kiri[i], &mut kanan[0]);
                for q in [&mut *p, &mut *r] { q.p.0 -= q.v.0 * mundur; q.p.1 -= q.v.1 * mundur; }
                let kuat = tumbuk(p, r);
                let ts = t - mundur;
                if !cepat { jalur[i].push(p.kunci(ts)); jalur[j].push(r.kunci(ts)); }
                for q in [&mut *p, &mut *r] { q.p.0 += q.v.0 * mundur; q.p.1 += q.v.1 * mundur; }
                if h.pertama.is_none() && i == 0 { h.pertama = Some(r.n); h.karet = false; }
                h.kejadian.push(Kejadian { t: ts, apa: Apa::Bola, n: p.n, m: r.n, kuat });
            }
        }
        for i in 0..n {
            if !b[i].ada || b[i].g == Gerak::Diam { continue; }
            let p = b[i].p;
            // masih jauh dari karet: tidak ada yang perlu diperiksa
            if p.0.abs() < PX - R && p.1.abs() < PZ - R { continue; }
            let dalam = LUBANG.iter().position(|l| (p.0 - l.0).hypot(p.1 - l.1) < l.2)
                .or_else(|| (p.0.abs() > PX + 0.05 || p.1.abs() > PZ + 0.05).then(|| (0..6).min_by(|&x, &y| (p.0 - LUBANG[x].0).hypot(p.1 - LUBANG[x].1).total_cmp(&(p.0 - LUBANG[y].0).hypot(p.1 - LUBANG[y].1))).unwrap()));
            if let Some(k) = dalam {
                if !cepat { jalur[i].push(b[i].kunci(t)); }
                h.kejadian.push(Kejadian { t, apa: Apa::Masuk, n: b[i].n, m: k as u8, kuat: panjang(b[i].v) });
                h.masuk.push((b[i].n, k));
                b[i].ada = false;
                continue;
            }
            for (s, e) in ruas {
                let (ex, ez) = (e.0 - s.0, e.1 - s.1);
                let u = (((p.0 - s.0) * ex + (p.1 - s.1) * ez) / (ex * ex + ez * ez)).clamp(0.0, 1.0);
                let d = (b[i].p.0 - s.0 - u * ex, b[i].p.1 - s.1 - u * ez);
                let jarak = panjang(d);
                if jarak >= R || jarak < 1e-9 { continue; }
                let nn = (d.0 / jarak, d.1 / jarak);
                let vn = -(b[i].v.0 * nn.0 + b[i].v.1 * nn.1);
                if vn <= 0.0 { continue; }
                let mundur = ((R - jarak) / vn).min(DT);
                let v = b[i].v;
                b[i].p.0 -= v.0 * mundur; b[i].p.1 -= v.1 * mundur;
                let kuat = pantul(&mut b[i], nn);
                let ts = t - mundur;
                if !cepat { let k = b[i].kunci(ts); jalur[i].push(k); }
                let v = b[i].v;
                b[i].p.0 += v.0 * mundur; b[i].p.1 += v.1 * mundur;
                if h.pertama.is_some() { h.karet = true; }
                if b[i].n > 0 { kena_karet[b[i].n as usize] = true; }
                h.kejadian.push(Kejadian { t: ts, apa: Apa::Karet, n: b[i].n, m: 0, kuat });
            }
        }
    }
    h.lama = t;
    h.ke_karet = kena_karet.iter().filter(|x| **x).count();
    h.akhir = b.iter().filter(|q| q.ada).map(|q| (q.n, q.p)).collect();
    if !cepat {
        // kunci penutup: bola yang masih di meja berhenti tepat di tempat yang dicatat server
        for (i, q) in b.iter().enumerate() {
            let Some(akhir) = jalur[i].last().map(|k| k.t) else { continue };
            if q.ada { jalur[i].push(Kunci { t: if q.g == Gerak::Diam { akhir } else { t }, p: q.p, v: (0.0, 0.0), a: (0.0, 0.0), w: [0.0; 3] }); }
        }
        h.jalur = jalur.into_iter().enumerate().filter(|(_, k)| !k.is_empty()).map(|(i, k)| (b[i].n, k)).collect();
    }
    h
}

fn bulat(x: f64, d: f64) -> f64 { let y = (x * d).round() / d; if y == 0.0 { 0.0 } else { y } }

impl Hasil {
    /// bentuk ringkas untuk klien: kunci datar [t, x, z, vx, vz, ax, az, wx, wy, wz, ...] per bola
    pub fn json(&self) -> Value {
        let j: Vec<Value> = self.jalur.iter().map(|(n, k)| {
            let rata: Vec<f64> = k.iter().flat_map(|k| [bulat(k.t, 1e4), bulat(k.p.0, 1e5), bulat(k.p.1, 1e5), bulat(k.v.0, 1e4), bulat(k.v.1, 1e4), bulat(k.a.0, 1e3), bulat(k.a.1, 1e3), bulat(k.w[0], 10.0), bulat(k.w[1], 10.0), bulat(k.w[2], 10.0)]).collect();
            json!([n, rata])
        }).collect();
        let bunyi: Vec<Value> = self.kejadian.iter().filter(|k| k.apa == Apa::Masuk || k.kuat > 0.05)
            .map(|k| json!([bulat(k.t, 1e3), match k.apa { Apa::Bola => 0, Apa::Karet => 1, Apa::Masuk => 2 }, k.n, k.m, bulat(k.kuat, 100.0)])).collect();
        json!({"jalur": j, "bunyi": bunyi, "lama": bulat(self.lama, 1e3)})
    }
}

/// tempat bola putih boleh ditaruh: di dalam meja, tidak menyentuh bola lain
pub fn muat(bola: &[(u8, V2)], p: V2, kecuali: u8) -> bool {
    p.0.abs() <= PX - R && p.1.abs() <= PZ - R && bola.iter().all(|&(n, q)| n == kecuali || (p.0 - q.0).hypot(p.1 - q.1) >= 2.0 * R + 1e-4)
}
/// titik kosong terdekat dari `p`, pertama ke arah kaki meja (aturan memasang bola lagi), lalu ke arah kepala
pub fn pasang(bola: &[(u8, V2)], p: V2, kecuali: u8) -> V2 {
    for arah in [1.0, -1.0] {
        for i in 0..1000 { let q = (p.0 + arah * i as f64 * 0.002, p.1); if q.0.abs() > PX - R { break; } if muat(bola, q, kecuali) { return q; } }
    }
    for i in 0..4000 { let (a, r) = (i as f64 * 2.4, i as f64 * 0.0004); let q = (p.0 + r * a.cos(), p.1 + r * a.sin()); if muat(bola, q, kecuali) { return q; } }
    p
}

#[cfg(test)]
mod t {
    use super::*;
    fn satu(p: V2, q: Pukul) -> Hasil { simulasi(&[(0, p)], q, false) }

    #[test]
    fn gulir_lurus_lalu_berhenti() {
        let h = satu((-1.0, 0.0), Pukul { sudut: 0.0, tenaga: 0.3, ..Default::default() });
        let v = laju(0.3);
        // meluncur kehilangan 2/7 laju, lalu menggelinding sampai diam
        let luncur = 12.0 * v * v / (49.0 * MU_LUNCUR * G);
        let gulir = (5.0 * v / 7.0).powi(2) / (2.0 * MU_GULIR * G);
        let jarak = luncur + gulir;
        assert!(h.akhir[0].1 .1.abs() < 1e-6, "tetap lurus");
        if jarak < 2.0 { assert!((h.akhir[0].1 .0 + 1.0 - jarak).abs() < 0.02, "{} vs {jarak}", h.akhir[0].1 .0 + 1.0); }
        assert!(h.masuk.is_empty());
    }
    #[test]
    fn mundur_maju_dan_berhenti() {
        // tabrakan lurus: bola putih berputar mundur kembali, berputar maju ikut, dipukul tengah hampir diam di tempat
        let akhir = |sy: f64, tenaga: f64| { let h = simulasi(&[(0, (-0.3, 0.0)), (1, (0.0, 0.0))], Pukul { sudut: 0.0, tenaga, sx: 0.0, sy }, true); h.akhir.iter().find(|b| b.0 == 0).unwrap().1 .0 };
        let (m, b, d) = (akhir(-1.0, 0.42), akhir(-0.12, 0.27), akhir(1.0, 0.27));
        assert!(m < -0.2, "mundur {m}");
        assert!(d > 0.1, "maju {d}");
        assert!(m < b && b < d, "{m} {b} {d}");
    }
    #[test]
    fn putaran_samping_membelokkan_pantulan() {
        let x = |sx: f64| { let h = satu((0.3, 0.0), Pukul { sudut: std::f64::consts::FRAC_PI_2, tenaga: 0.3, sx, sy: 0.0 }); h.jalur[0].1.iter().map(|k| k.p.0 - 0.3).fold(0.0, |a: f64, b| if b.abs() > a.abs() { b } else { a }) };
        let (ki, ka) = (x(-1.0), x(1.0));
        assert!(ki * ka < 0.0 && ki.abs() > 0.05 && ka.abs() > 0.05, "{ki} {ka}");
        // memukul ke +z: kanan pemain = -x
        assert!(ka < 0.0, "efek kanan memantul ke kanan: {ka}");
        assert!(x(0.0).abs() < 1e-6);
    }
    #[test]
    fn potongan_menuju_lubang() {
        // bola hantu: bola sasaran lari sepanjang garis pusat
        for &(ox, oz) in &[(0.7, 0.2), (0.5, -0.1), (0.9, 0.3)] {
            let l = LUBANG[5];
            let d = (l.0 - ox, l.1 - oz);
            let s = panjang(d);
            let hantu = (ox - 2.0 * R * d.0 / s, oz - 2.0 * R * d.1 / s);
            let c = (-0.2, 0.0);
            let h = simulasi(&[(0, c), (3, (ox, oz))], Pukul { sudut: (hantu.1 - c.1).atan2(hantu.0 - c.0), tenaga: 0.45, sx: 0.0, sy: 0.0 }, true);
            assert_eq!(h.masuk.first(), Some(&(3, 5)), "{ox} {oz}");
            assert_eq!(h.pertama, Some(3));
        }
    }
    #[test]
    fn energi_dan_batas_meja() {
        let mut g = fastrand::Rng::with_seed(4);
        for _ in 0..60 {
            let mut bola: Vec<(u8, V2)> = vec![];
            for n in 0..16u8 { loop { let p = ((g.f64() * 2.0 - 1.0) * (PX - R), (g.f64() * 2.0 - 1.0) * (PZ - R)); if muat(&bola, p, 99) { bola.push((n, p)); break; } } }
            let h = simulasi(&bola, Pukul { sudut: g.f64() * 6.3, tenaga: g.f64(), sx: g.f64() * 2.0 - 1.0, sy: g.f64() * 2.0 - 1.0 }, false);
            assert!(h.lama < LAMA_MAKS - 1.0, "tidak pernah diam");
            assert_eq!(h.akhir.len() + h.masuk.len(), 16);
            for (i, a) in h.akhir.iter().enumerate() {
                assert!(a.1 .0.abs() < PX + 0.06 && a.1 .1.abs() < PZ + 0.06, "keluar meja {a:?}");
                for c in &h.akhir[i + 1..] { assert!((a.1 .0 - c.1 .0).hypot(a.1 .1 - c.1 .1) > 2.0 * R - 1e-3, "bola menumpuk {a:?} {c:?}"); }
            }
            // kunci berurutan, dan menghitung ulang dari kunci sampai ke kunci berikutnya
            for (n, k) in &h.jalur {
                for q in k.windows(2) {
                    let d = q[1].t - q[0].t;
                    assert!(d > -1e-9, "waktu mundur");
                    let x = (q[0].p.0 + q[0].v.0 * d + 0.5 * q[0].a.0 * d * d, q[0].p.1 + q[0].v.1 * d + 0.5 * q[0].a.1 * d * d);
                    assert!((x.0 - q[1].p.0).hypot(x.1 - q[1].p.1) < 0.004, "bola {n}: {x:?} vs {:?} setelah {d}", q[1].p);
                }
            }
        }
    }
}
