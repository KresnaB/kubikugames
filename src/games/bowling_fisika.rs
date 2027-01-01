//! Fisika bowling: bola meluncur lalu menggelinding (papan berminyak lalu kering = kait), pin = benda tegar 3D sungguhan.
//! Satuan meter dan detik. x = kanan, y = atas, pemain melempar ke arah -z; garis lempar di z = 0.
//! Pin didekati tumpukan bola (`PROFIL`) dengan cincin dasar; tumbukan diselesaikan dengan impuls berulang tiap `DT`.
//! Jalur bola sebelum kena pin dicerminkan di web/src/games/bowlingFisika.js untuk garis bantu: ubah keduanya.

pub const LEBAR: f64 = 0.527; // setengah lebar papan
pub const R: f64 = 0.1085; // jari-jari bola
const TEPI: f64 = 0.765; // dinding samping selokan
const SELOKAN: f64 = 0.646; // poros selokan
const DALAM: f64 = 0.075; // dalamnya selokan
pub const PIN1: f64 = -18.288; // pin depan
const UJUNG: f64 = -19.24; // papan habis, mulai bak penampung
const BAK: f64 = -0.32;
const TIRAI: f64 = -20.15;
const KERING: f64 = -12.2; // akhir lapisan minyak
const MU_MINYAK: f64 = 0.04;
const MU_KERING: f64 = 0.2;
const G: f64 = 9.81;
const DT: f64 = 1.0 / 600.0;
pub const REKAM: f64 = 40.0; // bingkai rekaman per detik
const PUTAR: f64 = 30.0; // putaran samping (rad/dtk) saat spin = 1

const MP: f64 = 1.55; // massa pin
const TB: f64 = 0.147; // titik berat dari dasar
const IT: f64 = 0.0150; // kelembaman melintang
const IA: f64 = 0.0023; // kelembaman poros
/// (tinggi dari dasar, jari-jari)
const PROFIL: [(f64, f64); 9] = [(0.042, 0.041), (0.078, 0.054), (0.1143, 0.0605), (0.150, 0.0575), (0.184, 0.0465), (0.219, 0.031), (0.254, 0.0228), (0.292, 0.0258), (0.3475, 0.0325)];
const DASAR: f64 = 0.0258;

type V = [f64; 3];
fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn kali(a: V, k: f64) -> V { [a[0] * k, a[1] * k, a[2] * k] }
fn dot(a: V, b: V) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn panjang(a: V) -> f64 { dot(a, a).sqrt() }

/// letak pin i (0 = pin 1) di susunan segitiga
pub fn titik(i: usize) -> (f64, f64) {
    let (b, k) = match i { 0 => (0, 0), 1..=2 => (1, i - 1), 3..=5 => (2, i - 3), _ => (3, i - 6) };
    ((k as f64 - b as f64 / 2.0) * 0.3048, PIN1 - b as f64 * 0.3048 * 0.75f64.sqrt())
}

#[derive(Clone, Copy, Debug)]
pub struct Lempar {
    pub x: f64,     // letak bola di garis lempar
    pub ang: f64,   // arah (rad), positif = ke kanan
    pub laju: f64,  // m/dtk
    pub spin: f64,  // -1..1, positif = melengkung ke kanan
    pub massa: f64, // kg
    pub pagar: bool,
}

#[derive(Clone, Copy)]
struct Badan { p: V, q: [f64; 4], v: V, w: V, tidur: bool, diam: f64, keluar: bool, m: f64 }

impl Badan {
    fn poros(&self) -> V { // sumbu tegak pin di dunia
        let [x, y, z, w] = self.q;
        [2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)]
    }
    fn geser(&mut self, dt: f64) {
        self.p = add(self.p, kali(self.v, dt));
        let ([x, y, z, w], o) = (self.q, kali(self.w, dt * 0.5));
        let q = [x + o[0] * w + o[1] * z - o[2] * y, y + o[1] * w + o[2] * x - o[0] * z, z + o[2] * w + o[0] * y - o[1] * x, w - o[0] * x - o[1] * y - o[2] * z];
        let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
        self.q = q.map(|a| a / l);
    }
}

/// satu titik sentuh: a selalu benda bergerak, b = None berarti lantai/dinding
struct Sentuh { a: usize, b: Option<usize>, n: V, ra: V, rb: V, t1: V, t2: V, mn: f64, m1: f64, m2: f64, tuju: f64, mu: f64, j: f64, j1: f64, j2: f64 }

#[derive(Default, Clone, Debug)]
pub struct Hasil {
    pub lama: f64,
    /// pin yang masih berdiri beserta letaknya (bisa bergeser)
    pub berdiri: Vec<(u8, f64, f64)>,
    pub selokan: bool,
    /// rekaman: (nomor benda 0..9 pin atau 10 bola, bingkai pertama, [x,y,z (mm), qx,qy,qz (x 32000)] tiap bingkai)
    pub rekam: Vec<(u8, u32, Vec<i16>)>,
    /// (detik, jenis, kuat): 0 bola kena pin, 1 pin kena pin, 2 pin jatuh, 3 masuk selokan, 4 masuk bak
    pub bunyi: Vec<(f64, u8, f64)>,
}

fn invi(b: &Badan, poros: V, bola: bool, t: V) -> V {
    if bola { return kali(t, 1.0 / (0.4 * b.m * R * R)); }
    add(kali(t, 1.0 / IT), kali(poros, dot(poros, t) * (1.0 / IA - 1.0 / IT)))
}
fn lantai(x: f64, z: f64) -> f64 { if z < UJUNG { BAK } else if x.abs() <= LEBAR { 0.0 } else { -DALAM } }

/// satu langkah bola di papan: gesekan menyeret titik sentuh sampai bola menggelinding murni
fn gesek(v: &mut V, w: &mut V, z: f64, dt: f64) {
    let (ux, uz) = (v[0] + w[2] * R, v[2] - w[0] * R);
    let u = (ux * ux + uz * uz).sqrt();
    if u < 1e-9 { return; }
    let mu = if z > KERING { MU_MINYAK } else { MU_KERING };
    let d = (mu * G * dt).min(u / 3.5) / u;
    let (ax, az) = (-ux * d, -uz * d);
    v[0] += ax; v[2] += az;
    w[0] -= 2.5 * az / R; w[2] += 2.5 * ax / R;
}

pub fn simulasi(pin: &[(u8, f64, f64)], l: Lempar) -> Hasil {
    const B: usize = 10;
    let mut h = Hasil::default();
    let mut b: Vec<Badan> = (0..11).map(|_| Badan { p: [0.0, -9.0, 0.0], q: [0.0, 0.0, 0.0, 1.0], v: [0.0; 3], w: [0.0; 3], tidur: true, diam: 0.0, keluar: true, m: MP }).collect();
    for &(i, x, z) in pin { let k = &mut b[i as usize]; k.p = [x, TB, z]; k.keluar = false; }
    b[B] = Badan { p: [l.x, R, 0.0], q: [0.0, 0.0, 0.0, 1.0], v: [l.ang.sin() * l.laju, 0.0, -l.ang.cos() * l.laju], w: [-0.35 * l.laju / R, 0.0, -l.spin * PUTAR], tidur: false, diam: 0.0, keluar: false, m: l.massa };
    let mut rek: Vec<Option<(u32, Vec<i16>)>> = vec![None; 11];
    let (mut t, mut selokan, mut kena, mut bingkai) = (0.0f64, false, None::<f64>, 0u32);
    let mut terakhir = [-1.0f64; 5];
    let mut bunyi = |h: &mut Hasil, t: f64, j: u8, k: f64| { if t - terakhir[j as usize] > [0.02, 0.03, 0.05, 9.0, 9.0][j as usize] && h.bunyi.len() < 60 { terakhir[j as usize] = t; h.bunyi.push((t, j, k)); } };
    let bingkaikan = |b: &Badan| {
        let s = if b.q[3] < 0.0 { -32000.0 } else { 32000.0 };
        [b.p[0] * 1000.0, b.p[1] * 1000.0, b.p[2] * 1000.0, b.q[0] * s, b.q[1] * s, b.q[2] * s].map(|x| x.round().clamp(-32767.0, 32767.0) as i16)
    };
    let mut c: Vec<Sentuh> = vec![];
    loop {
        // ---------- rekam ----------
        if t * REKAM >= bingkai as f64 - 1e-9 {
            for i in 0..11 {
                if b[i].keluar && rek[i].is_none() { continue; }
                if i != B && b[i].tidur && rek[i].is_none() { continue; }
                // benda yang sudah diam atau hilang tidak direkam lagi, kecuali bergerak lagi nanti
                let f = bingkaikan(&b[i]);
                let (awal, d) = rek[i].get_or_insert_with(|| (bingkai, vec![]));
                while (*awal as usize + d.len() / 6) < bingkai as usize { let n = d.len(); let s: Vec<i16> = d[n - 6..].to_vec(); d.extend(s); }
                if (b[i].tidur || b[i].keluar) && d.len() >= 6 && d[d.len() - 6..] == f { continue; }
                d.extend(f);
            }
            bingkai += 1;
        }
        let bangun = (0..B).any(|i| !b[i].tidur && !b[i].keluar);
        // selesai kalau tak ada lagi yang bisa berubah: pin tegak sudah tenang, pin rebah di papan tinggal berguling pelan
        let tenang = || (0..B).all(|i| { let k = &b[i]; k.tidur || k.keluar || if k.poros()[1] > 0.6 { panjang(k.v) < 0.05 && panjang(k.w) < 0.3 } else { panjang(k.v) < 0.3 || k.p[2] < UJUNG || k.p[1] < 0.03 } });
        if (b[B].keluar && (!bangun || kena.is_some_and(|k| t > k + 1.5) && tenang())) || t > kena.map_or(14.0, |k| k + 4.8) { break; }

        // ---------- gaya ----------
        for i in 0..11 {
            let k = &mut b[i];
            if k.tidur || k.keluar { continue; }
            k.v[1] -= G * DT;
            if i != B {
                let (d, r) = ((1.0 - 0.15 * DT), (1.0 - 0.9 * DT));
                k.v = kali(k.v, d); k.w = kali(k.w, r);
            }
        }
        let z = b[B].p[2];
        if !b[B].keluar {
            let k = &mut b[B];
            if selokan {
                if z > UJUNG { k.p[0] += (SELOKAN * k.p[0].signum() - k.p[0]) * 12.0 * DT; k.v[0] *= 1.0 - 8.0 * DT; k.w[0] = k.v[2] / R; k.w[2] *= 1.0 - 4.0 * DT; }
            } else if k.p[1] < R + 0.002 && z > UJUNG { gesek(&mut k.v, &mut k.w, z, DT); }
            if !selokan && z > UJUNG {
                if l.pagar && z > PIN1 + 0.6 { if k.p[0].abs() > LEBAR - 0.07 && k.v[0] * k.p[0] > 0.0 { k.v[0] *= -0.7; k.w[2] *= 0.6; bunyi(&mut h, t, 2, 0.3); } }
                else if k.p[0].abs() > LEBAR + 0.015 { selokan = true; bunyi(&mut h, t, 3, (k.v[2].abs() / 9.0).min(1.0)); }
            }
            let dasar = if z < UJUNG { BAK } else if selokan { -DALAM } else { 0.0 };
            if k.p[1] < dasar + R && k.v[1] < 0.0 { k.v[1] *= if k.v[1] < -0.6 { -0.15 } else { 0.0 }; if k.p[1] < dasar + R - 0.03 && z < UJUNG { bunyi(&mut h, t, 4, 1.0); } k.p[1] += (dasar + R - k.p[1]) * if z < UJUNG { 0.3 } else { 1.0 }; }
            if z < TIRAI + R { k.keluar = true; k.v = [0.0; 3]; bunyi(&mut h, t, 4, 1.0); }
        }

        // ---------- sentuhan ----------
        c.clear();
        let (por, pos): (Vec<V>, Vec<V>) = b.iter().map(|k| (k.poros(), k.p)).unzip();
        let dekat = b[B].p[2] < PIN1 + 1.2 && !b[B].keluar;
        for i in 0..B {
            if b[i].keluar { continue; }
            let buat = |a: usize, o: Option<usize>, n: V, titik: V, dalam: f64, e: f64, mu: f64, b: &[Badan]| {
                let ra = sub(titik, b[a].p);
                let rb = o.map_or([0.0; 3], |j| sub(titik, b[j].p));
                let t1 = { let c = if n[1].abs() > 0.7 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }; let t = cross(n, c); kali(t, 1.0 / panjang(t)) };
                let t2 = cross(n, t1);
                let lawan = |d: V| {
                    let x = cross(ra, d);
                    let mut k = 1.0 / b[a].m + dot(x, invi(&b[a], por[a], a == B, x));
                    if let Some(j) = o { let y = cross(rb, d); k += 1.0 / b[j].m + dot(y, invi(&b[j], por[j], j == B, y)); }
                    1.0 / k
                };
                let mut vr = add(b[a].v, cross(b[a].w, ra));
                if let Some(j) = o { vr = sub(vr, add(b[j].v, cross(b[j].w, rb))); }
                let vn = dot(vr, n);
                let pantul = if vn < -0.12 { -e * vn } else { 0.0 };
                (Sentuh { a, b: o, n, ra, rb, t1, t2, mn: lawan(n), m1: lawan(t1), m2: lawan(t2), tuju: pantul.max(((dalam - 0.0006).max(0.0) * 60.0).min(0.7)), mu, j: 0.0, j1: 0.0, j2: 0.0 }, vn)
            };
            let bulat = |k: usize, s: (f64, f64)| add(pos[k], kali(por[k], s.0 - TB));
            // bola kena pin: cukup titik terdalam
            if dekat && panjang(sub(b[i].p, b[B].p)) < 0.36 {
                let mut best = (0.0, [0.0; 3], [0.0; 3]);
                for s in PROFIL { let p = bulat(i, s); let d = sub(p, b[B].p); let l = panjang(d); let dl = R + s.1 - l; if dl > best.0 { let n = kali(d, 1.0 / l); best = (dl, n, sub(p, kali(n, s.1))); } }
                if best.0 > 0.0 {
                    let (s, vn) = buat(i, Some(B), best.1, best.2, best.0, 0.62, 0.12, &b);
                    if vn < -0.3 { bunyi(&mut h, t, 0, (-vn / 8.0).min(1.0)); }
                    if kena.is_none() { kena = Some(t); }
                    c.push(s);
                    b[i].tidur = false; b[i].diam = 0.0;
                }
            }
            for j in i + 1..B {
                if b[j].keluar || (b[i].tidur && b[j].tidur) || panjang(sub(b[i].p, b[j].p)) > 0.5 { continue; }
                // dua titik terdalam: pin yang rebah berdampingan tetap stabil
                let mut best = [(0.0, [0.0; 3], [0.0; 3], 99usize); 2];
                for (k, s) in PROFIL.iter().enumerate() {
                    let p = bulat(i, *s);
                    if (dot(sub(p, b[j].p), sub(p, b[j].p))).sqrt() > 0.33 { continue; }
                    for r in PROFIL { let q = bulat(j, r); let d = sub(p, q); let l = panjang(d); let dl = s.1 + r.1 - l;
                        if dl > 0.0 && l > 1e-6 { let n = kali(d, 1.0 / l); let x = (dl, n, sub(p, kali(n, s.1)), k);
                            if dl > best[0].0 { if best[0].3.abs_diff(k) > 1 { best[1] = best[0]; } best[0] = x; } else if dl > best[1].0 && best[0].3.abs_diff(k) > 1 { best[1] = x; } } }
                }
                for s in best.iter().filter(|s| s.0 > 0.0) {
                    let (s, vn) = buat(i, Some(j), s.1, s.2, s.0, 0.65, 0.16, &b);
                    if vn < -0.3 { bunyi(&mut h, t, 1, (-vn / 7.0).min(1.0)); }
                    c.push(s);
                    for k in [i, j] { if b[k].tidur { b[k].tidur = false; } if vn < -0.05 { b[k].diam = 0.0; } }
                }
            }
            if b[i].tidur { continue; }
            let a = por[i];
            // lantai: cincin dasar, lalu badan
            if b[i].p[1] < 0.28 {
                let kaki = sub(b[i].p, kali(a, TB));
                let u = { let t = cross(a, [1.0, 0.0, 0.0]); let t = if panjang(t) < 0.2 { cross(a, [0.0, 0.0, 1.0]) } else { t }; kali(t, 1.0 / panjang(t)) };
                let w = cross(a, u);
                for k in 0..8 {
                    let (s, co) = (k as f64 * std::f64::consts::FRAC_PI_4).sin_cos();
                    let p = add(kaki, add(kali(u, co * DASAR), kali(w, s * DASAR)));
                    let d = lantai(p[0], p[2]) - p[1];
                    if d > -0.0004 { c.push(buat(i, None, [0.0, 1.0, 0.0], p, d, 0.25, 0.28, &b).0); }
                }
                for s in PROFIL {
                    let p = bulat(i, s);
                    let d = lantai(p[0], p[2]) + s.1 - p[1];
                    if d > 0.0 {
                        let (x, vn) = buat(i, None, [0.0, 1.0, 0.0], [p[0], p[1] - s.1, p[2]], d, 0.42, 0.25, &b);
                        if vn < -0.5 { bunyi(&mut h, t, 2, (-vn / 4.0).min(1.0)); }
                        c.push(x);
                    }
                }
            }
            if b[i].p[0].abs() > TEPI - 0.3 || b[i].p[2] < TIRAI + 0.3 {
                for s in PROFIL {
                    let p = bulat(i, s);
                    let d = p[0].abs() + s.1 - TEPI;
                    if d > 0.0 { let n = -p[0].signum(); let (x, vn) = buat(i, None, [n, 0.0, 0.0], [p[0] - n * s.1, p[1], p[2]], d, 0.6, 0.2, &b); if vn < -0.5 { bunyi(&mut h, t, 2, (-vn / 4.0).min(1.0)); } c.push(x); }
                    let d = TIRAI + s.1 - p[2];
                    if d > 0.0 { c.push(buat(i, None, [0.0, 0.0, 1.0], [p[0], p[1], p[2] - s.1], d, 0.08, 0.3, &b).0); }
                }
            }
        }

        // ---------- selesaikan ----------
        for _ in 0..8 {
            for s in c.iter_mut() {
                let vr = |b: &[Badan], s: &Sentuh| { let v = add(b[s.a].v, cross(b[s.a].w, s.ra)); s.b.map_or(v, |j| sub(v, add(b[j].v, cross(b[j].w, s.rb)))) };
                let pakai = |b: &mut [Badan], s: &Sentuh, d: V, j: f64| {
                    let f = kali(d, j);
                    let k = &mut b[s.a]; k.v = add(k.v, kali(f, 1.0 / k.m)); let x = invi(k, por[s.a], s.a == B, cross(s.ra, f)); k.w = add(k.w, x);
                    if let Some(o) = s.b { let k = &mut b[o]; k.v = sub(k.v, kali(f, 1.0 / k.m)); let x = invi(k, por[o], o == B, cross(s.rb, f)); k.w = sub(k.w, x); }
                };
                let dj = (s.j + (s.tuju - dot(vr(&b, s), s.n)) * s.mn).max(0.0) - s.j;
                s.j += dj; pakai(&mut b, s, s.n, dj);
                let m = s.mu * s.j;
                let v = vr(&b, s);
                let d1 = (s.j1 - dot(v, s.t1) * s.m1).clamp(-m, m) - s.j1;
                s.j1 += d1; pakai(&mut b, s, s.t1, d1);
                let d2 = (s.j2 - dot(v, s.t2) * s.m2).clamp(-m, m) - s.j2;
                s.j2 += d2; pakai(&mut b, s, s.t2, d2);
            }
        }
        for i in 0..11 {
            let k = &mut b[i];
            if k.tidur || k.keluar { continue; }
            k.geser(DT);
            if i == B { continue; }
            if k.p[1] < BAK + 0.12 && k.p[2] < UJUNG + 0.1 && panjang(k.v) < 1.2 { k.keluar = true; continue; }
            if panjang(k.v) < 0.035 && panjang(k.w) < 0.25 { k.diam += DT; if k.diam > 0.25 { k.tidur = true; k.v = [0.0; 3]; k.w = [0.0; 3]; } } else { k.diam = 0.0; }
        }
        t += DT;
    }
    h.lama = t;
    h.selokan = selokan;
    for i in 0..B {
        if b[i].keluar { continue; }
        let kaki = sub(b[i].p, kali(b[i].poros(), TB));
        if b[i].poros()[1] > 0.94 && kaki[1] > -0.02 && kaki[1] < 0.05 && kaki[0].abs() < LEBAR && kaki[2] > UJUNG { h.berdiri.push((i as u8, kaki[0], kaki[2])); }
    }
    h.rekam = rek.into_iter().enumerate().filter_map(|(i, r)| r.map(|(a, d)| (i as u8, a, d))).collect();
    h
}

/// rekaman dikirim sebagai base64 dari i16 little-endian: seperempat ukuran angka JSON
pub fn base64(d: &[i16]) -> String {
    const H: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let y: Vec<u8> = d.iter().flat_map(|x| x.to_le_bytes()).collect();
    let mut s = String::with_capacity(y.len() * 4 / 3 + 4);
    for k in y.chunks(3) {
        let n = (k[0] as u32) << 16 | (*k.get(1).unwrap_or(&0) as u32) << 8 | *k.get(2).unwrap_or(&0) as u32;
        for j in 0..4 { s.push(if j <= k.len() { H[(n >> (18 - 6 * j)) as usize & 63] as char } else { '=' }); }
    }
    s
}

/// letak x bola saat mencapai `z`, tanpa pin (dipakai bot dan disamakan dengan garis bantu di klien)
pub fn jalur(l: Lempar, z: f64) -> f64 {
    let (mut x, mut pz) = (l.x, 0.0);
    let (mut v, mut w) = ([l.ang.sin() * l.laju, 0.0, -l.ang.cos() * l.laju], [-0.35 * l.laju / R, 0.0, -l.spin * PUTAR]);
    while pz > z && x.abs() < 2.0 {
        gesek(&mut v, &mut w, pz, DT);
        if l.pagar && x.abs() > LEBAR - 0.07 && v[0] * x > 0.0 { v[0] *= -0.7; w[2] *= 0.6; }
        x += v[0] * DT; pz += v[2] * DT;
    }
    x
}
