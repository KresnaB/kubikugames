//! Fisika Bola Hamster: bola bergulir di atas balok, tanjakan, dan cakram, ditambah logika pelat/gerbang.
//! Satu sumber untuk dua tempat: server (penentu) dan browser (prediksi, lewat web/wasm -> gundu.wasm).
//! Setelah mengubah berkas ini jalankan `node web/wasm/build.mjs`; test/audio.mjs menolak wasm yang usang.
use serde_json::{json, Value};
use std::ops::{Add, Mul, Neg, Sub};
use std::sync::Arc;

pub const HZ: f32 = 60.0;
const SUB: u32 = 2;
const H: f32 = 1.0 / (HZ * SUB as f32);
pub const R: f32 = 0.5; // jari-jari gundu pemain
pub const G: f32 = 22.0;
const ACC: f32 = 13.0;
const DRAG: f32 = 1.15; // batu dan durian: kalau ikut licin, batu lolos dari pelat
// bola pemain licin: dari 8 m/dtk meluncur hampir 10 m sebelum berhenti (cengkeram, gesek, gesek tambahan dan rem saat dilepas)
const LICIN: (f32, f32, f32, f32) = (0.92, 0.55, 0.15, 0.25);
const PUSING: f32 = 10.5; // laju jatuh (tegak lurus lantai) yang membuat pusing, setara jatuh 2,5
const PECAH: f32 = 15.5; // setara jatuh 5,5
pub const PECAH_T: f32 = 1.5;

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }
pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
pub const O: V3 = v3(0.0, 0.0, 0.0);
pub const UP: V3 = v3(0.0, 1.0, 0.0);
impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, k: f32) -> V3 { v3(self.x * k, self.y * k, self.z * k) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { self * -1.0 } }
impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn flat(self) -> V3 { v3(self.x, 0.0, self.z) }
}
/// tiga kolom
type M3 = [V3; 3];
const ID: M3 = [v3(1.0, 0.0, 0.0), UP, v3(0.0, 0.0, 1.0)];
fn mv(m: &M3, v: V3) -> V3 { m[0] * v.x + m[1] * v.y + m[2] * v.z }
fn tmv(m: &M3, v: V3) -> V3 { v3(m[0].dot(v), m[1].dot(v), m[2].dot(v)) }
fn rot(ax: V3, a: f32) -> M3 {
    let (s, c) = a.sin_cos();
    ID.map(|e| e * c + ax.cross(e) * s + ax * (ax.dot(e) * (1.0 - c)))
}

#[derive(Clone, Copy, Debug)]
pub enum Shape {
    Box(V3), Cyl(f32, f32), Ball(f32),
    /// permukaan melengkung (jalur, talang, corong): segitiganya di Solid::kisi
    Pita,
}
pub struct Tri { a: V3, b: V3, c: V3, n: V3, lo: V3, hi: V3 }
/// permukaan bergaris-garis: `m` titik per baris, urut dari kanan ke kiri dilihat searah jalan
/// `blok` = kotak pembatas tiap 16 segitiga supaya jalur panjang tetap murah
pub struct Kisi { m: usize, p: Vec<V3>, tri: Vec<Tri>, blok: Vec<(V3, V3)> }
impl Kisi {
    fn new(m: usize, p: Vec<V3>) -> Kisi {
        let mut tri = vec![];
        for i in 0..p.len() / m - 1 {
            for j in 0..m - 1 {
                let q = [p[i * m + j], p[(i + 1) * m + j], p[(i + 1) * m + j + 1], p[i * m + j + 1]];
                for [a, b, c] in [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] {
                    let n = (b - a).cross(c - a);
                    if n.len() < 1e-6 { continue; }
                    let e = |f: fn(f32, f32) -> f32| v3(f(f(a.x, b.x), c.x), f(f(a.y, b.y), c.y), f(f(a.z, b.z), c.z));
                    tri.push(Tri { a, b, c, n: n * (1.0 / n.len()), lo: e(f32::min), hi: e(f32::max) });
                }
            }
        }
        let blok = tri.chunks(16).map(|l| l.iter().fold((l[0].lo, l[0].hi), |(a, b), t| (v3(a.x.min(t.lo.x), a.y.min(t.lo.y), a.z.min(t.lo.z)), v3(b.x.max(t.hi.x), b.y.max(t.hi.y), b.z.max(t.hi.z))))).collect();
        Kisi { m, p, tri, blok }
    }
    pub fn dekat(&self, p: V3, r: f32) -> impl Iterator<Item = &Tri> {
        self.blok.iter().enumerate().filter(move |(_, (a, b))| p.x + r > a.x && p.x - r < b.x && p.y + r > a.y && p.y - r < b.y && p.z + r > a.z && p.z - r < b.z)
            .flat_map(|(i, _)| self.tri[i * 16..(i * 16 + 16).min(self.tri.len())].iter())
    }
}
impl Tri {
    fn dalam(&self, q: V3) -> bool { [(self.a, self.b), (self.b, self.c), (self.c, self.a)].iter().all(|&(u, v)| (v - u).cross(q - u).dot(self.n) >= 0.0) }
    fn contact(&self, p: V3, r: f32) -> Option<(V3, f32)> {
        if p.x + r < self.lo.x || p.x - r > self.hi.x || p.y + r < self.lo.y || p.y - r > self.hi.y || p.z + r < self.lo.z || p.z - r > self.hi.z { return None; }
        let s = (p - self.a).dot(self.n);
        if s.abs() >= r { return None; }
        // sedikit di balik permukaan tetap didorong ke sisi depan
        if self.dalam(p - self.n * s) { return if s > -0.3 { Some((self.n, r - s)) } else { None }; }
        let q = [(self.a, self.b), (self.b, self.c), (self.c, self.a)].map(|(u, v)| { let e = v - u; u + e * ((p - u).dot(e) / e.dot(e)).clamp(0.0, 1.0) }).into_iter().min_by(|x, y| (p - *x).len().total_cmp(&(p - *y).len()))?;
        let (e, m) = (p - q, (p - q).len());
        (m < r && m > 1e-6).then(|| (e * (1.0 / m), r - m))
    }
}
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Surf { Biasa, Lem, Es, Ban(f32, f32), Mental }
#[derive(Clone, Copy, Debug)]
pub enum Anim {
    Diam,
    /// bolak-balik menurut waktu: geser, periode, jeda awal (bagian periode)
    Jalan(V3, f32, f32),
    /// maju saat salurannya hidup: geser, indeks kemajuan
    Maju(V3, usize),
    Putar(f32),
    /// ayunan: sumbu, simpangan, periode, jeda awal
    Ayun(V3, f32, f32, f32),
    Jungkit(V3, usize),
    Katrol(f32, usize),
}
#[derive(Clone)]
pub struct Solid {
    pub shape: Shape,
    pub kisi: Option<Arc<Kisi>>,
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub part: usize,
    pub role: &'static str,
    pub surf: Surf,
    pub c0: V3, r0: M3, pub piv: V3, pub anim: Anim,
    pub kill: bool, pub knock: f32,
    /// gerbang searah (hanya golf): menahan bola yang sudah berada di sisi ini
    pub searah: Option<V3>,
    gate: Option<(usize, bool)>, pub kedip: Option<[f32; 3]>, rapuh: Option<usize>,
    pub p: V3, pub r: M3, pub on: bool, pub v: V3, pub w: V3, pub wc: V3,
    pub dynamic: bool, lo: V3, hi: V3,
}
impl Solid {
    /// titik terdekat -> (normal, kedalaman)
    pub fn contact(&self, p: V3, r: f32) -> Option<(V3, f32)> {
        let d = p - self.p;
        let l = tmv(&self.r, d);
        let (q, inside): (V3, Option<(V3, f32)>) = match self.shape {
            Shape::Box(h) => {
                let q = v3(l.x.clamp(-h.x, h.x), l.y.clamp(-h.y, h.y), l.z.clamp(-h.z, h.z));
                let g = [h.x - l.x.abs(), h.y - l.y.abs(), h.z - l.z.abs()];
                let i = if g[1] <= g[0] && g[1] <= g[2] { 1 } else if g[0] <= g[2] { 0 } else { 2 };
                let n = [v3(l.x.signum(), 0.0, 0.0), v3(0.0, l.y.signum(), 0.0), v3(0.0, 0.0, l.z.signum())][i];
                (q, (g[0] > 0.0 && g[1] > 0.0 && g[2] > 0.0).then_some((n, g[i])))
            }
            Shape::Cyl(cr, hh) => {
                let m = l.x.hypot(l.z);
                let k = if m > cr { cr / m } else { 1.0 };
                let (a, b) = (cr - m, hh - l.y.abs());
                let n = if b <= a || m < 1e-4 { v3(0.0, l.y.signum(), 0.0) } else { v3(l.x / m, 0.0, l.z / m) };
                (v3(l.x * k, l.y.clamp(-hh, hh), l.z * k), (a > 0.0 && b > 0.0).then_some((n, a.min(b))))
            }
            Shape::Pita => return self.kisi.as_ref()?.dekat(p, r).filter_map(|t| t.contact(p, r)).max_by(|a, b| a.1.total_cmp(&b.1)),
            Shape::Ball(br) => {
                let m = l.len().max(1e-4);
                return (m < br + r).then(|| (d * (1.0 / m), br + r - m));
            }
        };
        if let Some((n, g)) = inside { return Some((mv(&self.r, n), r + g)); }
        let e = l - q;
        let m = e.len();
        (m < r && m > 1e-6).then(|| (mv(&self.r, e * (1.0 / m)), r - m))
    }
    fn aabb(&mut self) {
        let e = match self.shape {
            Shape::Box(h) => { let f = |g: fn(V3) -> f32| (g(self.r[0]) * h.x).abs() + (g(self.r[1]) * h.y).abs() + (g(self.r[2]) * h.z).abs(); v3(f(|v| v.x), f(|v| v.y), f(|v| v.z)) }
            Shape::Cyl(r, h) => v3(r, h, r),
            Shape::Ball(r) => v3(r, r, r),
            Shape::Pita => {
                let q = &self.kisi.as_ref().unwrap().p;
                let e = |f: fn(f32, f32) -> f32| q.iter().skip(1).fold(q[0], |a, b| v3(f(a.x, b.x), f(a.y, b.y), f(a.z, b.z)));
                (self.lo, self.hi) = (e(f32::min), e(f32::max));
                return;
            }
        };
        (self.lo, self.hi) = (self.p - e, self.p + e);
    }
    /// tinggi permukaan benda ini tepat di bawah titik p
    fn atas(&self, p: V3) -> Option<f32> {
        match self.shape {
            Shape::Box(h) => {
                // bidang atas balok, dilihat dari sumbu setempat
                let (o, d) = (tmv(&self.r, p - self.p), tmv(&self.r, -UP));
                let k = (h.y - o.y) / d.y;
                let q = o + d * k;
                (k >= -0.3 && q.x.abs() <= h.x && q.z.abs() <= h.z).then_some(p.y - k)
            }
            Shape::Cyl(r, h) => ((p - self.p).flat().len() <= r && self.p.y + h < p.y + 0.3).then_some(self.p.y + h),
            Shape::Ball(_) => None,
            Shape::Pita => self.kisi.as_ref()?.tri.iter().filter(|t| t.n.y > 0.1 && p.x >= t.lo.x && p.x <= t.hi.x && p.z >= t.lo.z && p.z <= t.hi.z).filter_map(|t| {
                let y = t.a.y - ((p.x - t.a.x) * t.n.x + (p.z - t.a.z) * t.n.z) / t.n.y;
                (y < p.y + 0.3 && t.dalam(v3(p.x, y, p.z))).then_some(y)
            }).reduce(f32::max),
        }
    }
    pub fn near(&self, p: V3, r: f32) -> bool {
        p.x + r > self.lo.x && p.x - r < self.hi.x && p.y + r > self.lo.y && p.y - r < self.hi.y && p.z + r > self.lo.z && p.z - r < self.hi.z
    }
}

pub const MAIN: u8 = 0;
pub const PECAHAN: u8 = 1;
pub const SELESAI: u8 = 2;
pub const PIPA: u8 = 3;
pub const ABSEN: u8 = 4;
#[derive(Clone, Debug)]
pub struct Ball {
    pub kind: u8, // 0 pemain, 1 batu dorong, 2 durian
    pub r: f32, m: f32, home: V3, jaga: f32,
    pub p: V3, pub v: V3, gv: V3, n: V3, pub inp: [f32; 2],
    pub st: u8, pub t: f32, pub pusing: f32, pub cp: i32, air: f32, on: i32, safe: bool, prot: f32, idx: usize, pub falls: u32, lama: u32,
}
#[derive(Clone)]
struct Pelat { p: V3, r: f32, need: usize, tahan: f32, solo: f32, ch: usize }
#[derive(Clone)]
struct Tombol { p: V3, t: f32, ch: usize }
#[derive(Clone)]
pub struct Pegas { pub p: V3, pub r: f32, pub v: V3 }
#[derive(Clone)]
pub struct Angin { pub a: V3, pub b: V3, pub v: V3, gate: Option<(usize, bool)>, pub kedip: Option<[f32; 3]> }
/// gentong pemindah; dengan `l` (titik-titik lintasan) bolanya meluncur terlihat di dalam pipa kaca
#[derive(Clone)]
pub struct Pipa { pub a: V3, pub b: V3, pub v: V3, pub t: f32, pub l: Vec<V3> }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Ej { Bentur, Pusing, Pecah, Jatuh, Pegas, Pantul, Tabrak, Pipa, Tombol, Pelat, Cek, Finis, Hidup, Rapuh }

#[derive(Clone)]
pub struct World {
    pub tick: u32,
    pub solids: Vec<Solid>,
    pub balls: Vec<Ball>,
    pub np: usize,
    pelat: Vec<Pelat>, tombol: Vec<Tombol>, pub pegas: Vec<Pegas>, pub angin: Vec<Angin>, pub pipa: Vec<Pipa>,
    /// titik simpan (posisi lantai, jari-jari)
    pub cek: Vec<(V3, f32)>,
    pub permata: Vec<V3>,
    pub start: V3, pub goal: V3, goal_r: f32, pub kill: f32,
    chn: Vec<String>, dan: Vec<bool>, pub ch: Vec<bool>,
    // keadaan yang berubah, semuanya ikut save()/load()
    pelat_t: Vec<f32>, tombol_t: Vec<f32>, maju: Vec<[f32; 2]>, maju_cfg: Vec<(usize, f32)>, rapuh: Vec<f32>, rapuh_cfg: Vec<f32>,
    jungkit: Vec<[f32; 2]>, jungkit_max: Vec<f32>, katrol: Vec<[f32; 2]>,
    pub ev: Vec<(Ej, usize, f32)>,
}

pub fn f(v: &Value, d: f32) -> f32 { v.as_f64().map_or(d, |x| x as f32) }
pub fn p3(v: &Value) -> V3 { v3(f(&v[0], 0.0), f(&v[1], 0.0), f(&v[2], 0.0)) }
fn kedip(v: &Value) -> Option<[f32; 3]> { v.is_array().then(|| [f(&v[0], 2.0), f(&v[1], 2.0), f(&v[2], 0.0)]) }
pub fn nyala(k: [f32; 3], t: f32) -> bool { (t + k[2]).rem_euclid(k[0] + k[1]) < k[0] }
fn halus(u: f32) -> f32 { let u = u.clamp(0.0, 1.0); u * u * (3.0 - 2.0 * u) }
/// 0..1..0 dengan berhenti sebentar di kedua ujung
pub fn bolak(t: f32, per: f32, d: f32) -> f32 {
    let u = (t / per + d).rem_euclid(1.0);
    if u < 0.5 { halus((u - 0.08) / 0.38) } else { 1.0 - halus((u - 0.58) / 0.38) }
}

/// titik-titik rapat (jarak sekitar 0,8) sepanjang lengkung sebuah jalur; "ulir" menambah titik spiral:
/// {"p":[cx,cz],"r":jari,"dari":derajat,"ke":derajat,"y":[awal,akhir]}
pub fn garis(o: &Value) -> Vec<V3> {
    let mut t: Vec<V3> = o["t"].as_array().into_iter().flatten().map(p3).collect();
    let u = &o["ulir"];
    if u.is_object() {
        let (a, b, r) = (f(&u["dari"], 0.0).to_radians(), f(&u["ke"], 360.0).to_radians(), f(&u["r"], 5.0));
        let r2 = f(&u["r2"], r);
        let n = ((b - a).abs() / 0.35).ceil().max(2.0) as usize;
        let l: Vec<V3> = (0..=n).map(|i| { let k = i as f32 / n as f32; let (s, c) = (a + (b - a) * k).sin_cos(); let r = r + (r2 - r) * k; v3(f(&u["p"][0], 0.0) + c * r, f(&u["y"][0], 0.0) + (f(&u["y"][1], 0.0) - f(&u["y"][0], 0.0)) * k, f(&u["p"][1], 0.0) + s * r) }).collect();
        // "t" sebelum ulir, "lanjut" sesudahnya
        t.extend(l);
        t.extend(o["lanjut"].as_array().into_iter().flatten().map(p3));
    }
    let n = t.len();
    if n < 2 { return t; }
    let at = |i: isize| if i < 0 { t[0] * 2.0 - t[1] } else if i as usize >= n { t[n - 1] * 2.0 - t[n - 2] } else { t[i as usize] };
    let mut l = vec![t[0]];
    for i in 0..n as isize - 1 {
        let (a, b, c, d) = (at(i - 1), at(i), at(i + 1), at(i + 2));
        // singgungnya ditimbang jarak supaya jarak titik yang tidak rata tidak membuat lekukan
        let (l0, l1, l2) = ((b - a).len().max(0.01), (c - b).len().max(0.01), (d - c).len().max(0.01));
        let m1 = ((b - a) * (l1 / l0) + (c - b) * (l0 / l1)) * (1.0 / (l0 + l1)) * l1;
        let m2 = ((c - b) * (l2 / l1) + (d - c) * (l1 / l2)) * (1.0 / (l1 + l2)) * l1;
        let k = (l1 / 0.8).ceil() as usize;
        for j in 1..=k {
            let u = j as f32 / k as f32;
            let (u2, u3) = (u * u, u * u * u);
            l.push(b * (2.0 * u3 - 3.0 * u2 + 1.0) + m1 * (u3 - 2.0 * u2 + u) + c * (3.0 * u2 - 2.0 * u3) + m2 * (u3 - u2));
        }
    }
    l
}

impl World {
    /// `m` = isi berkas peta, `np` = jumlah pemain
    pub fn new(m: &Value, np: usize) -> Result<World, String> {
        let mut w = World {
            tick: 0, solids: vec![], balls: vec![], np, pelat: vec![], tombol: vec![], pegas: vec![], angin: vec![], pipa: vec![], cek: vec![], permata: vec![],
            start: p3(&m["start"]), goal: p3(&m["goal"]), goal_r: f(&m["goal_r"], 1.5), kill: 0.0, chn: vec![], dan: vec![], ch: vec![],
            pelat_t: vec![], tombol_t: vec![], maju: vec![], maju_cfg: vec![], rapuh: vec![], rapuh_cfg: vec![], jungkit: vec![], jungkit_max: vec![], katrol: vec![], ev: vec![],
        };
        for i in 0..np {
            w.balls.push(Ball { kind: 0, r: R, m: 1.0, home: O, jaga: 0.0, p: O, v: O, gv: O, n: UP, inp: [0.0; 2], st: MAIN, t: 0.0, pusing: 0.0, cp: -1, air: 0.0, on: -1, safe: true, prot: 0.0, idx: i, falls: 0, lama: 0 });
            w.balls[i].p = w.spawn(i);
        }
        let list = m["isi"].as_array().ok_or("isi kosong")?;
        for (i, o) in list.iter().enumerate() { w.part(i, o).map_err(|e| format!("isi[{i}] {}: {e}", o["k"]))?; }
        w.dan = w.chn.iter().map(|c| m["dan"].as_array().is_some_and(|d| d.iter().any(|x| x == c.as_str()))).collect();
        w.ch = vec![false; w.chn.len()];
        // garis mati: 8 di bawah lantai terendah
        let low = w.solids.iter().map(|s| if s.kisi.is_some() { s.lo.y } else { s.p.y }).fold(f32::MAX, f32::min);
        w.kill = f(&m["kill"], low - 8.0);
        w.logic(0.0, false);
        w.poses(0.0, true);
        w.badan(list, low - 12.0);
        Ok(w)
    }
    /// lintasan = puncak balok padat: di bawah tiap lantai diam dibuat dinding sampai ke dasar jurang, kecuali di bagian yang
    /// melintas di atas lantai lain (jadi jembatan tipis). "alas":true = selalu padat, false = selalu tipis.
    fn badan(&mut self, list: &[Value], dasar: f32) {
        let mut baru = vec![];
        for i in 0..self.solids.len() {
            let (s, o) = (&self.solids[i], &list[self.solids[i].part]);
            if s.dynamic || s.role != "lantai" || o["k"] == "corong" || o["k"] == "lingkar" || o["alas"] == false || o["tebal"].is_number() { continue; }
            let lewat = |p: V3| o["alas"] != true && self.solids.iter().enumerate().any(|(j, q)| {
                if i == j && q.kisi.is_none() { return false; } // spiral boleh melintas di atas dirinya sendiri
                let d = &list[q.part]["jalan"]["ke"];
                matches!(q.role, "lantai" | "jungkit" | "katrol") && [O, if d.is_array() { p3(d) } else { O }].iter().any(|&d| q.atas(p - d - UP * 1.2).is_some_and(|y| y > dasar))
            });
            if let Shape::Cyl(r, h) = s.shape {
                let top = s.p + UP * h;
                if (0..9).any(|k| lewat(if k == 8 { top } else { let a = k as f32 * 0.785; top + v3(a.cos(), 0.0, a.sin()) * (r - 0.4) })) { continue; }
                let hh = (top.y - dasar) / 2.0;
                baru.push((i, Solid { shape: Shape::Cyl(r, hh), c0: top - UP * hh, ..s.clone() }));
                continue;
            }
            // kisi puncak: baris searah jalan, kolom pertama di kanan
            let (m, p) = match (&s.kisi, s.shape) {
                (Some(k), _) => (k.m, k.p.clone()),
                (_, Shape::Box(h)) => {
                    let (c, x, z) = (s.p + s.r[1] * h.y, s.r[0] * h.x, s.r[2] * h.z);
                    let (d, l) = if h.x > h.z { (x, h.x) } else { (z, h.z) };
                    let k = if h.x > h.z { z } else { -x };
                    let n = (l * 2.0 / 1.5).ceil() as usize;
                    (3, (0..=n).flat_map(|i| [1.0, 0.0, -1.0].map(|u| c + d * (2.0 * i as f32 / n as f32 - 1.0) + k * u)).collect())
                }
                _ => continue,
            };
            let n = p.len() / m;
            let at = |i: usize, j: usize| p[i * m + j];
            let dalam: Vec<bool> = (0..n).map(|i| {
                let (a, b, c) = (at(i, 0), at(i, m / 2), at(i, m - 1));
                let k = 0.4 / (a - c).len().max(0.8);
                // baris ujung dinilai sedikit di dalam supaya lantai sebelah yang lebih rendah tidak terhitung
                let maju = if i == 0 { (at(1, m / 2) - b) * 0.4 } else if i == n - 1 { (at(n - 2, m / 2) - b) * 0.4 } else { O };
                ![a + (c - a) * k, b, c + (a - c) * k].iter().any(|&q| lewat(q + maju))
            }).collect();
            let mut i0 = 0;
            while i0 < n {
                if !dalam[i0] { i0 += 1; continue; }
                let mut i1 = i0;
                while i1 + 1 < n && dalam[i1 + 1] { i1 += 1; }
                if i1 > i0 {
                    let keliling = (i0..=i1).map(|i| at(i, 0)).chain((1..m).map(|j| at(i1, j))).chain((i0..i1).rev().map(|i| at(i, m - 1))).chain((0..m - 1).rev().map(|j| at(i0, j)));
                    let q = keliling.flat_map(|e| [v3(e.x, dasar, e.z), e - UP * 0.1]).collect();
                    baru.push((usize::MAX, Solid { role: "badan", surf: Surf::Biasa, shape: Shape::Pita, kisi: Some(Arc::new(Kisi::new(2, q))), c0: O, r0: ID, ..s.clone() }));
                }
                i0 = i1 + 1;
            }
        }
        for (i, s) in baru { if i == usize::MAX { self.add(s); } else { let mut s = s; (s.p, s.r) = (s.c0, s.r0); s.aabb(); self.solids[i] = s; } }
    }
    fn chan(&mut self, v: &Value) -> Option<usize> {
        let c = v.as_str()?;
        Some(self.chn.iter().position(|x| x == c).unwrap_or_else(|| { self.chn.push(c.into()); self.chn.len() - 1 }))
    }
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn chan_on(&self, c: &str) -> bool { self.chn.iter().position(|x| x == c).is_some_and(|i| self.ch[i]) }

    fn part(&mut self, part: usize, o: &Value) -> Result<(), String> {
        let kind = o["k"].as_str().unwrap_or("");
        let (a, b, p) = (&o["a"], &o["b"], &o["p"]);
        let y = f(&o["y"], 0.0);
        let gate = match (self.chan(&o["on"]), self.chan(&o["off"])) { (Some(c), _) => Some((c, true)), (_, Some(c)) => Some((c, false)), _ => None };
        let surf = match o["s"].as_str() {
            None => Surf::Biasa, Some("lem") => Surf::Lem, Some("es") => Surf::Es, Some("mental") => Surf::Mental,
            Some("ban") => Surf::Ban(f(&o["v"][0], 0.0), f(&o["v"][1], 0.0)),
            Some(x) => return Err(format!("permukaan {x}")),
        };
        let mut s = Solid {
            shape: Shape::Ball(1.0), kisi: None, part, role: "lantai", surf, c0: O, r0: ID, piv: O, anim: Anim::Diam, kill: false, knock: 0.0, searah: None, gate, kedip: kedip(&o["kedip"]), rapuh: None,
            p: O, r: ID, on: true, v: O, w: O, wc: O, dynamic: false, lo: O, hi: O,
        };
        let (x0, x1) = (f(&a[0], 0.0).min(f(&b[0], 0.0)), f(&a[0], 0.0).max(f(&b[0], 0.0)));
        let (z0, z1) = (f(&a[1], 0.0).min(f(&b[1], 0.0)), f(&a[1], 0.0).max(f(&b[1], 0.0)));
        let (cx, cz, hx, hz) = ((x0 + x1) / 2.0, (z0 + z1) / 2.0, (x1 - x0) / 2.0, (z1 - z0) / 2.0);
        let mut rel: Vec<(V3, V3)> = vec![]; // (pusat setempat, setengah ukuran), relatif pusat benda induk
        const RT: f32 = 0.15;
        match kind {
            "lantai" => {
                let t = f(&o["tebal"], 0.6) / 2.0;
                s.shape = Shape::Box(v3(hx, t, hz));
                s.c0 = v3(cx, y - t, cz);
                let rh = f(&o["rel_h"], 0.7) / 2.0;
                for c in o["rel"].as_str().unwrap_or("").chars() {
                    rel.push(match c {
                        'n' => (v3(0.0, t + rh, -hz + RT), v3(hx, rh, RT)), 's' => (v3(0.0, t + rh, hz - RT), v3(hx, rh, RT)),
                        'w' => (v3(-hx + RT, t + rh, 0.0), v3(RT, rh, hz)), 'e' => (v3(hx - RT, t + rh, 0.0), v3(RT, rh, hz)),
                        _ => return Err("rel hanya huruf n s w e".into()),
                    });
                }
            }
            "tanjakan" => {
                let (ya, yb) = (f(&o["y"][0], 0.0), f(&o["y"][1], 0.0));
                let alongx = o["arah"] == "x";
                // tinggi di sisi koordinat kecil dan besar
                let fwd = if alongx { f(&a[0], 0.0) < f(&b[0], 0.0) } else { f(&a[1], 0.0) < f(&b[1], 0.0) };
                let (lo, hi) = if fwd { (ya, yb) } else { (yb, ya) };
                let run = if alongx { hx } else { hz } * 2.0;
                let ang = ((hi - lo) / run).atan();
                let t = f(&o["tebal"], 0.6) / 2.0;
                let half = run.hypot(hi - lo) / 2.0;
                (s.shape, s.r0) = if alongx { (Shape::Box(v3(half, t, hz)), rot(v3(0.0, 0.0, 1.0), ang)) } else { (Shape::Box(v3(hx, t, half)), rot(v3(1.0, 0.0, 0.0), -ang)) };
                s.c0 = v3(cx, (lo + hi) / 2.0, cz) - s.r0[1] * t;
                if o["rel"].as_bool() == Some(true) {
                    let rh = f(&o["rel_h"], 0.7) / 2.0;
                    for k in [-1.0, 1.0] {
                        rel.push(if alongx { (v3(0.0, t + rh, k * (hz - RT)), v3(half, rh, RT)) } else { (v3(k * (hx - RT), t + rh, 0.0), v3(RT, rh, half)) });
                    }
                }
            }
            "jalur" => {
                // pita melengkung lewat titik-titik "t"; "talang" = penampang setengah pipa, "miring" = kemiringan di tikungan
                let c = garis(o);
                if c.len() < 2 { return Err("t butuh minimal 2 titik".into()); }
                let n = c.len();
                let (talang, miring) = (o["talang"].as_bool() == Some(true), f(&o["miring"], 0.0));
                let (w0, w1) = if o["w"].is_array() { (f(&o["w"][0], 4.0), f(&o["w"][1], 4.0)) } else { (f(&o["w"], 4.0), f(&o["w"], 4.0)) };
                let arah: Vec<V3> = (0..n).map(|i| { let d = (c[(i + 1).min(n - 1)] - c[i.max(1) - 1]).flat(); d * (1.0 / d.len().max(1e-4)) }).collect();
                let mut jauh = vec![0.0f32; n];
                for i in 1..n { jauh[i] = jauh[i - 1] + (c[i] - c[i - 1]).len(); }
                let ujung = |i: usize| halus(jauh[i].min(jauh[n - 1] - jauh[i]) / 3.0);
                // belokan dihaluskan supaya kemiringan berubah pelan
                let bank: Vec<f32> = (0..n).map(|i| {
                    let (a, b) = (i.max(3) - 3, (i + 3).min(n - 1));
                    let k = arah[a].cross(arah[b]).y / (jauh[b] - jauh[a]).max(0.1);
                    (k * 7.0).clamp(-1.0, 1.0) * miring * ujung(i)
                }).collect();
                // titik pada penampang: u = geser ke kanan, h = tinggi
                let di = |i: usize, u: f32, h: f32| { let r = arah[i].cross(UP); c[i] + r * (u * bank[i].cos()) + UP * (h + u * bank[i].sin()) };
                let lebar = |i: usize| (w0 + (w1 - w0) * jauh[i] / jauh[n - 1]) / 2.0;
                const T: usize = 10;
                let mut p = vec![];
                for i in 0..n {
                    let w = lebar(i);
                    if talang { for j in 0..=T { let u = 1.0 - 2.0 * j as f32 / T as f32; let a = u * 1.25; p.push(di(i, w * a.sin() / 1.25f32.sin(), w * 1.05 * (1.0 - a.cos()) * ujung(i))); } }
                    else { for u in [w, 0.0, -w] { p.push(di(i, u, 0.0)); } }
                }
                let sisi = match &o["rel"] { Value::Bool(true) => "lr", v => v.as_str().unwrap_or("") };
                for k in sisi.chars() {
                    let rh = f(&o["rel_h"], 0.7);
                    let q = (0..n).flat_map(|i| { let w = lebar(i); let u = if k == 'r' { [w, w, w - 0.3, w - 0.3] } else { [0.3 - w, 0.3 - w, -w, -w] }; [0.0, rh, rh, 0.0].into_iter().zip(u).map(|(h, u)| di(i, u, h)).collect::<Vec<_>>() }).collect();
                    self.add(Solid { role: "rel", surf: Surf::Biasa, shape: Shape::Pita, kisi: Some(Arc::new(Kisi::new(4, q))), ..s.clone() });
                }
                (s.shape, s.kisi) = (Shape::Pita, Some(Arc::new(Kisi::new(if talang { T + 1 } else { 3 }, p))));
            }
            "bukit" => {
                // permukaan bergelombang dari kisi tinggi: "h" = baris-baris searah z (dari z kecil), tiap baris searah x (dari x kecil).
                // "tajam":true = bidang datar bersudut antar titik, selain itu dihaluskan
                let h: Vec<Vec<f32>> = o["h"].as_array().into_iter().flatten().map(|l| l.as_array().into_iter().flatten().map(|v| f(v, 0.0)).collect()).collect();
                let (nz, nx) = (h.len(), h.first().map_or(0, Vec::len));
                if nz < 2 || nx < 2 || h.iter().any(|l| l.len() != nx) { return Err("h butuh minimal 2 x 2 dan sama panjang".into()); }
                let tajam = o["tajam"].as_bool() == Some(true);
                let (kx, kz) = if tajam { (nx - 1, nz - 1) } else { ((hx * 2.0 / 0.9).ceil() as usize, (hz * 2.0 / 0.9).ceil() as usize) };
                let cr = |a: f32, b: f32, c: f32, d: f32, t: f32| b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)));
                let at = |i: isize, j: isize| h[i.clamp(0, nz as isize - 1) as usize][j.clamp(0, nx as isize - 1) as usize];
                let tinggi = |u: f32, v: f32| {
                    let (i, j) = ((v as usize).min(nz - 2) as isize, (u as usize).min(nx - 2) as isize);
                    let (tv, tu) = (v - i as f32, u - j as f32);
                    let b = |i: isize| cr(at(i, j - 1), at(i, j), at(i, j + 1), at(i, j + 2), tu);
                    cr(b(i - 1), b(i), b(i + 1), b(i + 2), tv)
                };
                let di = |i: usize, j: usize| { let (u, v) = (j as f32 / kx as f32, i as f32 / kz as f32); v3(x0 + (x1 - x0) * u, tinggi(u * (nx - 1) as f32, v * (nz - 1) as f32), z0 + (z1 - z0) * v) };
                for c in o["rel"].as_str().unwrap_or("").chars() {
                    let rh = f(&o["rel_h"], 0.7);
                    // urutan titik sama dengan pagar jalur: sisi luar di kanan arah jalan
                    let (tepi, luar): (Vec<V3>, V3) = match c {
                        'w' => ((0..=kz).map(|i| di(i, 0)).collect(), v3(-1.0, 0.0, 0.0)), 'e' => ((0..=kz).rev().map(|i| di(i, kx)).collect(), v3(1.0, 0.0, 0.0)),
                        's' => ((0..=kx).map(|j| di(kz, j)).collect(), v3(0.0, 0.0, 1.0)), 'n' => ((0..=kx).rev().map(|j| di(0, j)).collect(), v3(0.0, 0.0, -1.0)),
                        _ => return Err("rel hanya huruf n s w e".into()),
                    };
                    let q = tepi.iter().flat_map(|&e| [e, e + UP * rh, e + UP * rh - luar * 0.3, e - luar * 0.3]).collect();
                    self.add(Solid { role: "rel", surf: Surf::Biasa, shape: Shape::Pita, kisi: Some(Arc::new(Kisi::new(4, q))), ..s.clone() });
                }
                let q = (0..=kz).flat_map(|i| (0..=kx).map(move |j| (i, j))).map(|(i, j)| di(i, j)).collect();
                (s.shape, s.kisi) = (Shape::Pita, Some(Arc::new(Kisi::new(kx + 1, q))));
            }
            "corong" => {
                // corong: bola berputar turun lalu jatuh lewat lubang di tengah; p = pusat di ketinggian bibir lubang
                let (c, r0, r1, h) = (p3(p), f(&o["r"][0], 1.2), f(&o["r"][1], 6.0), f(&o["h"], 2.0));
                const N: usize = 40;
                let di = |a: f32, r: f32, y: f32| c + v3(a.cos() * r, y, a.sin() * r);
                let sudut = |i: usize| i as f32 / N as f32 * std::f32::consts::TAU;
                let q = (0..=N).flat_map(|i| (0..=6).map(move |j| (i, j as f32 / 6.0))).map(|(i, t)| di(sudut(i), r0 + (r1 - r0) * t, h * (1.0 - (1.0 - t).powf(1.9)))).collect();
                // pagar bibir, dengan bukaan "buka" (derajat, 0 = kanan, 90 = ke arah kamera)
                let (b0, b1) = (f(&o["buka"][0], 0.0).to_radians(), f(&o["buka"][1], 0.0).to_radians());
                let q2 = (0..=N).flat_map(|i| { let a = b1 + (std::f32::consts::TAU - (b1 - b0)) * i as f32 / N as f32; [di(a, r1 - 0.3, h), di(a, r1 - 0.3, h + 0.8), di(a, r1, h + 0.8), di(a, r1, h)] }).collect();
                self.add(Solid { role: "rel", surf: Surf::Biasa, shape: Shape::Pita, kisi: Some(Arc::new(Kisi::new(4, q2))), ..s.clone() });
                (s.shape, s.kisi) = (Shape::Pita, Some(Arc::new(Kisi::new(7, q))));
            }
            "lingkar" => {
                // jalan melingkar tegak (loop): masuk di dasar searah "arah" (derajat, 0 = +x, 90 = +z), keluar di dasar tergeser ke kanan
                let (c, r, w) = (p3(p), f(&o["r"], 1.8), f(&o["w"], 2.0));
                let (geser, th) = (f(&o["geser"], w * 1.35 + 0.3), f(&o["arah"], 0.0).to_radians());
                let (maju, kanan) = (v3(th.cos(), 0.0, th.sin()), v3(-th.sin(), 0.0, th.cos()));
                const N: usize = 72;
                let q = (0..=N).flat_map(|i| { let k = i as f32 / N as f32; let a = k * std::f32::consts::TAU; let m = c + maju * (a.sin() * r) + UP * (r - a.cos() * r) + kanan * (geser * halus(k)); let dalam = maju * -a.sin() + UP * a.cos(); let lekuk = w * 0.24 * halus(k.min(1.0 - k) / 0.12); [1.0f32, 0.67, 0.33, 0.0, -0.33, -0.67, -1.0].map(|u| m + kanan * (u * w / 2.0) + dalam * (lekuk * u * u)) }).collect(); // cekung supaya bolanya ikut bergeser
                (s.shape, s.kisi) = (Shape::Pita, Some(Arc::new(Kisi::new(7, q))));
            }
            "bundar" => { let t = f(&o["tebal"], 0.6) / 2.0; s.shape = Shape::Cyl(f(&o["r"], 2.0), t); s.c0 = v3(f(&p[0], 0.0), y - t, f(&p[1], 0.0)); }
            "tembok" => { let h = f(&o["h"], 1.4) / 2.0; s.role = "tembok"; s.shape = Shape::Box(v3(hx, h, hz)); s.c0 = v3(cx, y + h, cz); if o["searah"].is_array() { s.searah = Some(v3(f(&o["searah"][0], 0.0), 0.0, f(&o["searah"][1], 0.0))); } }
            "bemper" => { s.role = "bemper"; s.shape = Shape::Cyl(f(&o["r"], 0.7), 0.55); s.c0 = v3(f(&p[0], 0.0), y + 0.55, f(&p[1], 0.0)); s.knock = 9.0; }
            "baling" => {
                let (len, n, v) = (f(&o["len"], 3.0), o["n"].as_u64().unwrap_or(2), f(&o["v"], 1.5));
                let c = v3(f(&p[0], 0.0), y + 0.5, f(&p[1], 0.0));
                (s.role, s.anim, s.piv, s.knock) = ("baling", Anim::Putar(v), c, 3.0);
                s.shape = Shape::Box(v3(len / 2.0, 0.3, 0.2));
                for i in 0..n {
                    let r0 = rot(UP, i as f32 / n as f32 * std::f32::consts::TAU);
                    self.add(Solid { c0: c + r0[0] * (len / 2.0), r0, ..s.clone() });
                }
                return Ok(());
            }
            "sapu" => {
                // palang yang mengibas bolak-balik di atas lantai, seperti pemukul di meja pinball
                let (len, c) = (f(&o["len"], 3.0), v3(f(&p[0], 0.0), y + 0.5, f(&p[1], 0.0)));
                s.r0 = rot(UP, -f(&o["arah"], 0.0).to_radians());
                (s.role, s.piv, s.knock, s.c0) = ("sapu", c, 2.5, c + s.r0[0] * (len / 2.0));
                s.shape = Shape::Box(v3(len / 2.0, 0.32, 0.22));
                s.anim = Anim::Ayun(UP, f(&o["amp"], 40.0).to_radians(), f(&o["t"], 2.4), f(&o["d"], 0.0));
            }
            "palu" => {
                let (c, len, r) = (p3(p), f(&o["len"], 4.0), f(&o["r"], 0.9));
                let c = c + UP * r;
                let ax = if o["arah"] == "z" { v3(1.0, 0.0, 0.0) } else { v3(0.0, 0.0, 1.0) };
                (s.role, s.shape, s.c0, s.piv, s.knock) = ("palu", Shape::Ball(r), c, c + UP * len, 7.0);
                s.anim = Anim::Ayun(ax, f(&o["amp"], 1.1), f(&o["t"], 2.6), f(&o["d"], 0.0));
            }
            "gergaji" => {
                let r = f(&o["r"], 0.8);
                (s.role, s.shape, s.c0, s.kill) = ("gergaji", Shape::Ball(r), p3(p) + UP * (r * 0.3), true);
                if o["ke"].is_array() { s.anim = Anim::Jalan(p3(&o["ke"]), f(&o["t"], 3.0), f(&o["d"], 0.0)); }
            }
            "paku" => { (s.role, s.shape, s.c0, s.kill) = ("paku", Shape::Box(v3(hx, 0.25, hz)), v3(cx, y + 0.2, cz), true); }
            "jungkit" => {
                let (c, l, w) = (p3(p), f(&o["len"], 8.0) / 2.0, f(&o["lebar"], 3.0) / 2.0);
                let alongx = o["arah"] == "x";
                s.shape = Shape::Box(if alongx { v3(l, 0.2, w) } else { v3(w, 0.2, l) });
                (s.role, s.c0, s.piv) = ("jungkit", c - UP * 0.2, c - UP * 0.2);
                s.anim = Anim::Jungkit(if alongx { v3(0.0, 0.0, 1.0) } else { v3(1.0, 0.0, 0.0) }, self.jungkit.len());
                self.jungkit.push([0.0; 2]);
                self.jungkit_max.push(f(&o["maks"], 0.32));
            }
            "katrol" => {
                let (q, r, up) = (&o["q"], f(&o["r"], 1.6), f(&o["naik"], 3.0));
                let i = self.katrol.len();
                self.katrol.push([0.0; 2]);
                for (c, k) in [(p, 1.0), (q, -1.0)] {
                    self.add(Solid { role: "katrol", shape: Shape::Box(v3(r, 0.2, r)), c0: v3(f(&c[0], 0.0), y - 0.2, f(&c[1], 0.0)), anim: Anim::Katrol(k * up, i), ..s.clone() });
                }
                return Ok(());
            }
            "pelat" => {
                let ch = self.chan(&o["ch"]).ok_or("ch wajib")?;
                self.pelat.push(Pelat { p: v3(f(&p[0], 0.0), y, f(&p[1], 0.0)), r: f(&o["r"], 1.0), need: o["n"].as_u64().unwrap_or(1) as usize, tahan: f(&o["tahan"], 0.0), solo: f(&o["solo"], 6.0), ch });
                self.pelat_t.push(0.0);
                return Ok(());
            }
            "tombol" => {
                let ch = self.chan(&o["ch"]).ok_or("ch wajib")?;
                self.tombol.push(Tombol { p: v3(f(&p[0], 0.0), y, f(&p[1], 0.0)), t: f(&o["t"], 0.0), ch });
                self.tombol_t.push(0.0);
                return Ok(());
            }
            "pegas" => {
                let c = p3(p);
                // "ke" + "t": lontaran dihitung supaya mendarat tepat di sasaran
                let v = if o["ke"].is_array() { let t = f(&o["t"], 1.2); (p3(&o["ke"]) - c) * (1.0 / t) + UP * (G * t / 2.0) } else { p3(&o["v"]) };
                self.pegas.push(Pegas { p: c, r: f(&o["r"], 0.9), v });
                return Ok(());
            }
            "angin" => {
                let (a, b) = (p3(a), p3(b));
                self.angin.push(Angin { a: v3(a.x.min(b.x), a.y.min(b.y), a.z.min(b.z)), b: v3(a.x.max(b.x), a.y.max(b.y), a.z.max(b.z)), v: p3(&o["v"]), gate, kedip: kedip(&o["kedip"]) });
                return Ok(());
            }
            "pipa" => {
                let (a, b) = (p3(p), p3(&o["ke"]));
                let l = if o["lewat"].is_array() { garis(&json!({"t": std::iter::once(p.clone()).chain(o["lewat"].as_array().unwrap().iter().cloned()).chain([o["ke"].clone()]).collect::<Vec<_>>()})) } else { vec![] };
                let far: f32 = l.windows(2).map(|w| (w[1] - w[0]).len()).sum();
                let (mut v, mut t) = (p3(&o["v"]), f(&o["t"], 0.8));
                if let [.., x, y] = l[..] {
                    if !o["v"].is_array() { let d = (y - x).flat(); v = d * (7.0 / d.len().max(0.01)); }
                    if !o["t"].is_number() { t = far / 13.0; }
                }
                self.pipa.push(Pipa { a, b, v, t, l });
                return Ok(());
            }
            // petunjuk arah di lantai: hanya gambar
            "panah" => return Ok(()),
            "batu" | "durian" => {
                let (kind, r, m) = if kind == "batu" { (1, f(&o["r"], 0.62), 2.2) } else { (2, 0.75, 2.5) };
                let home = p3(p) + UP * (r + 0.05);
                self.balls.push(Ball { kind, r, m, home, jaga: f(&o["jaga"], 7.0), p: home, v: O, gv: O, n: UP, inp: [0.0; 2], st: MAIN, t: 0.0, pusing: 0.0, cp: -1, air: 0.0, on: -1, safe: true, prot: 0.0, idx: self.balls.len(), falls: 0, lama: 0 });
                return Ok(());
            }
            "cek" => { self.cek.push((p3(p), f(&o["r"], 1.8))); return Ok(()); }
            "permata" => { self.permata.extend(p.as_array().ok_or("p harus daftar titik")?.iter().map(|q| p3(q) + UP * 0.6)); return Ok(()); }
            _ => return Err("jenis tidak dikenal".into()),
        }
        if matches!(s.shape, Shape::Box(h) if h.x < 0.05 || h.y < 0.05 || h.z < 0.05) { return Err("ukuran nol".into()); }
        if let Some(j) = o["jalan"].as_object() {
            let (d, t) = (p3(&j["ke"]), f(j.get("t").unwrap_or(&Value::Null), 4.0));
            s.anim = match self.chan(j.get("on").unwrap_or(&Value::Null)) {
                Some(c) => { self.maju.push([0.0; 2]); self.maju_cfg.push((c, t)); Anim::Maju(d, self.maju.len() - 1) }
                None => Anim::Jalan(d, t, f(j.get("d").unwrap_or(&Value::Null), 0.0)),
            };
        } else if let Some(v) = o["putar"].as_f64() { (s.anim, s.piv) = (Anim::Putar(v as f32), s.c0); }
        if let Some(t) = o["rapuh"].as_f64() { s.rapuh = Some(self.rapuh.len()); self.rapuh.push(0.0); self.rapuh_cfg.push(t as f32); }
        for (c, h) in rel { let r = Solid { role: "rel", surf: Surf::Biasa, shape: Shape::Box(h), c0: s.c0 + mv(&s.r0, c), ..s.clone() }; self.add(r); }
        self.add(s);
        Ok(())
    }
    fn add(&mut self, mut s: Solid) {
        s.dynamic = !matches!(s.anim, Anim::Diam) || s.gate.is_some() || s.kedip.is_some() || s.rapuh.is_some();
        (s.p, s.r) = (s.c0, s.r0);
        s.aabb();
        self.solids.push(s);
    }

    fn spawn(&self, i: usize) -> V3 {
        let cp = self.balls.get(i).map_or(-1, |b| b.cp);
        if cp < 0 { return self.start + v3(((i % 4) as f32 - (self.np.min(4) - 1) as f32 / 2.0) * 1.15, R + 0.05, (i / 4) as f32 * 1.15); }
        let a = i as f32 / self.np as f32 * std::f32::consts::TAU;
        self.cek[cp as usize].0 + if self.np > 1 { v3(a.cos(), 0.0, a.sin()) * 0.8 } else { O } + UP * (R + 0.4)
    }
    /// pemain yang masih harus menyelesaikan papan
    pub fn aktif(&self) -> usize { self.balls[..self.np].iter().filter(|b| b.st != SELESAI && b.st != ABSEN).count() }
    /// pemain terputus: gundunya diangkat dari papan; kembali di titik simpannya sendiri
    pub fn hadir(&mut self, i: usize, on: bool) {
        if on == (self.balls[i].st != ABSEN) || self.balls[i].st == SELESAI { return; }
        if on { self.hidup(i); } else { let b = &mut self.balls[i]; b.st = ABSEN; b.on = -1; b.v = O; b.inp = [0.0; 2]; }
    }
    /// sedang berdiri di atas pelat (jangan disingkirkan walau diam lama)
    pub fn menahan(&self, i: usize) -> bool { let b = &self.balls[i]; self.pelat.iter().any(|q| (b.p - q.p).flat().len() < q.r + 0.15 && (b.p.y - b.r - q.p.y).abs() < 0.45) }
    /// kembali ke titik simpan atas permintaan sendiri (terjebak)
    pub fn ulang(&mut self, i: usize) { if self.balls[i].st == MAIN { self.pecah(i, Ej::Pecah); } }
    fn hidup(&mut self, i: usize) {
        let p = if self.balls[i].kind == 0 { self.spawn(i) } else { self.balls[i].home };
        let b = &mut self.balls[i];
        (b.p, b.v, b.gv, b.st, b.t, b.pusing, b.on, b.safe, b.prot, b.air) = (p, O, O, MAIN, 0.0, 0.0, -1, true, 1.0, 1.0);
        self.ev.push((Ej::Hidup, i, 0.0));
    }
    fn pecah(&mut self, i: usize, why: Ej) {
        let far = self.balls[..self.np].iter().filter(|b| b.st != ABSEN).map(|b| b.cp).max().unwrap_or(-1);
        let b = &mut self.balls[i];
        b.st = PECAHAN; b.on = -1; b.v = O; b.gv = O;
        b.t = if b.kind == 0 { PECAH_T } else { 3.0 };
        if b.kind == 0 {
            b.falls += 1; b.lama += 1;
            // tiga kali gagal di ruas yang sama: susul titik simpan teman yang paling depan
            if b.lama >= 3 && far > b.cp { b.cp = far; b.lama = 0; }
        }
        self.ev.push((why, i, 0.0));
    }

    pub fn step(&mut self) {
        for s in 0..SUB {
            let t = (self.tick * SUB + s) as f64 / (HZ as f64 * SUB as f64);
            self.sub(t as f32);
        }
        self.tick += 1;
    }
    fn count_on(&self, p: V3, r: f32) -> usize {
        self.balls.iter().filter(|b| b.st == MAIN && b.kind != 2 && (b.p - p).flat().len() < r + 0.15 && (b.p.y - b.r - p.y).abs() < 0.45).count()
    }
    fn logic(&mut self, h: f32, emit: bool) {
        let n = self.aktif().max(1);
        let mut any = vec![false; self.chn.len()];
        let mut all = vec![true; self.chn.len()];
        for i in 0..self.pelat.len() {
            let q = &self.pelat[i];
            let on = self.count_on(q.p, q.r) >= q.need.min(n);
            let was = self.pelat_t[i] > 0.0;
            // main sendiri tidak ada yang menahan pelat, jadi pelat tetap hidup beberapa detik
            self.pelat_t[i] = if on { (if n == 1 { q.tahan.max(q.solo) } else { q.tahan }).max(0.05) } else { (self.pelat_t[i] - h).max(0.0) };
            let a = self.pelat_t[i] > 0.0;
            if a && !was && emit { self.ev.push((Ej::Pelat, i, 1.0)); }
            any[q.ch] |= a; all[q.ch] &= a;
        }
        for i in 0..self.tombol.len() {
            let q = &self.tombol[i];
            if self.balls.iter().any(|b| b.st == MAIN && b.kind == 0 && (b.p - q.p).flat().len() < 0.95 && (b.p.y - b.r - q.p.y).abs() < 0.6) {
                if self.tombol_t[i] <= 0.0 && emit { self.ev.push((Ej::Tombol, i, 1.0)); }
                self.tombol_t[i] = if q.t > 0.0 { q.t } else { 1.0 };
            } else if q.t > 0.0 { self.tombol_t[i] = (self.tombol_t[i] - h).max(0.0); }
            let a = self.tombol_t[i] > 0.0;
            any[q.ch] |= a; all[q.ch] &= a;
        }
        for c in 0..self.ch.len() { self.ch[c] = any[c] && (!self.dan[c] || all[c]); }
        for (m, &(c, t)) in self.maju.iter_mut().zip(&self.maju_cfg) {
            let was = m[0];
            m[0] = (m[0] + if self.ch[c] { h } else { -h } / t).clamp(0.0, 1.0);
            m[1] = if h > 0.0 { (halus(m[0]) - halus(was)) / h } else { 0.0 };
        }
        for t in &mut self.rapuh { if *t > 0.0 { *t += h; } }
        for (i, t) in self.rapuh.iter_mut().enumerate() { if *t > self.rapuh_cfg[i] + 3.5 { *t = 0.0; } }
        // jungkat-jungkit & katrol: digerakkan bobot gundu di atasnya
        let mut jt = vec![0.0; self.jungkit.len()];
        let mut kt = vec![0.0; self.katrol.len()];
        for b in self.balls.iter().filter(|b| b.st == MAIN && b.on >= 0) {
            let Some(s) = self.solids.get(b.on as usize) else { continue };
            match s.anim {
                Anim::Jungkit(ax, i) => jt[i] += (b.p - s.piv).cross(-UP).dot(ax) * b.m,
                Anim::Katrol(k, i) => kt[i] -= k.signum() * b.m,
                _ => {}
            }
        }
        for (i, j) in self.jungkit.iter_mut().enumerate() {
            j[1] += (jt[i] * 0.9 - j[0] * 3.0 - j[1] * 2.6) * h;
            let a = j[0] + j[1] * h;
            j[0] = a.clamp(-self.jungkit_max[i], self.jungkit_max[i]);
            if a != j[0] { j[1] = 0.0; }
        }
        for (i, k) in self.katrol.iter_mut().enumerate() {
            k[1] += (kt[i].clamp(-3.0, 3.0) * 1.6 - k[0] * 0.8 - k[1] * 3.0) * h;
            let a = k[0] + k[1] * h;
            k[0] = a.clamp(-1.0, 1.0);
            if a != k[0] { k[1] = 0.0; }
        }
    }
    pub fn poses(&mut self, t: f32, all: bool) {
        for s in self.solids.iter_mut().filter(|s| all || s.dynamic) {
            let mut shift = O;
            let mut turn: Option<(V3, f32, f32)> = None;
            match s.anim {
                Anim::Diam => {}
                Anim::Jalan(d, per, dl) => { let u = bolak(t, per, dl); shift = d * u; s.v = d * ((u - bolak(t - H, per, dl)) / H); }
                Anim::Maju(d, i) => { shift = d * halus(self.maju[i][0]); s.v = d * self.maju[i][1]; }
                Anim::Putar(w) => turn = Some((UP, (t * w) % std::f32::consts::TAU, w)),
                Anim::Ayun(ax, amp, per, d) => { let k = std::f32::consts::TAU / per; let u = t * k + d * std::f32::consts::TAU; turn = Some((ax, amp * u.sin(), amp * k * u.cos())); }
                Anim::Jungkit(ax, i) => turn = Some((ax, self.jungkit[i][0], self.jungkit[i][1])),
                Anim::Katrol(k, i) => { shift = UP * (k * self.katrol[i][0]); s.v = UP * (k * self.katrol[i][1]); }
            }
            s.p = s.c0 + shift;
            if let Some((ax, a, w)) = turn {
                let m = rot(ax, a);
                s.p = s.piv + mv(&m, s.c0 - s.piv);
                s.r = s.r0.map(|c| mv(&m, c));
                (s.w, s.wc) = (ax * w, s.piv);
            }
            s.on = s.gate.is_none_or(|(c, want)| self.ch[c] == want) && s.kedip.is_none_or(|k| nyala(k, t)) && s.rapuh.is_none_or(|i| self.rapuh[i] <= self.rapuh_cfg[i]);
            s.aabb();
        }
    }
    fn sub(&mut self, t: f32) {
        self.logic(H, true);
        self.poses(t, false);
        for i in 0..self.balls.len() { self.ball(i, t); }
        self.pairs();
    }
    fn ball(&mut self, i: usize, t: f32) {
        // dipinjam keluar supaya self bebas dibaca
        let mut b = self.balls[i].clone();
        match b.st {
            SELESAI | ABSEN => return,
            PECAHAN => { b.t -= H; let up = b.t <= 0.0; self.balls[i] = b; if up { self.hidup(i); } return; }
            PIPA => {
                b.t -= H;
                let l = &self.pipa[b.idx].l;
                if l.len() > 1 { let u = (1.0 - b.t / self.pipa[b.idx].t).clamp(0.0, 0.999) * (l.len() - 1) as f32; let k = u as usize; b.p = l[k] + (l[k + 1] - l[k]) * (u - k as f32) + UP * b.r; }
                if b.t <= 0.0 { let q = &self.pipa[b.idx]; (b.st, b.p, b.v, b.safe, b.prot, b.idx) = (MAIN, q.b + UP * b.r, q.v, true, 0.3, i); self.ev.push((Ej::Pipa, i, 1.0)); }
                self.balls[i] = b;
                return;
            }
            _ => {}
        }
        b.prot = (b.prot - H).max(0.0);
        b.pusing = (b.pusing - H).max(0.0);
        let ground = b.air < 0.08;
        let mut dir = v3(b.inp[0], 0.0, b.inp[1]);
        if b.kind == 2 {
            // durian galak: mengejar gundu terdekat di wilayahnya, lalu pulang
            let prey = self.balls[..self.np].iter().filter(|q| q.st == MAIN && (q.p - b.home).len() < b.jaga).min_by(|x, y| (x.p - b.p).len().total_cmp(&(y.p - b.p).len()));
            let d = (prey.map_or(b.home, |q| q.p) - b.p).flat();
            // sehabis menyeruduk ia mundur sebentar, supaya bola yang terpojok selalu sempat lolos
            dir = if prey.is_some() { d * (if b.pusing > 0.0 { -0.45 } else { 0.62 } / d.len().max(0.01)) } else { d * (0.4 / d.len().max(1.0)) };
        }
        let m = dir.len();
        if m > 1.0 { dir = dir * (1.0 / m); }
        if b.pusing > 0.0 && b.kind == 0 { let a = (t * 7.0 + i as f32).sin() * 1.1; dir = mv(&rot(UP, a), dir) * 0.35; }
        let surf = if ground && b.on >= 0 { self.solids[b.on as usize].surf } else { Surf::Biasa };
        let (grip, drag) = match surf { Surf::Lem => (0.75, 4.2), Surf::Es => (0.34, 0.12), _ if b.kind == 0 => (LICIN.0, LICIN.1), _ => (1.0, DRAG) };
        let (diam, rem) = if b.kind == 0 && surf != Surf::Lem { (LICIN.2, LICIN.3) } else { (0.6, 0.7) };
        if ground {
            let d = dir - b.n * dir.dot(b.n);
            let u = b.v - b.gv;
            // membalik arah lebih bertenaga supaya gundu terasa menurut
            let back = if u.len() > 0.5 && m > 0.05 { (-u.dot(d) / (u.len() * d.len().max(0.01))).max(0.0) } else { 0.0 };
            b.v = b.v + d * (ACC * grip * (1.0 + 0.7 * back) * H);
            let dr = if m < 0.05 && surf != Surf::Es { drag + diam } else { drag };
            let u = b.v - b.gv;
            let l = u.len();
            let k = ((l * (-dr * H).exp() - if m < 0.05 && surf != Surf::Es { rem * H } else { 0.0 }).max(0.0)) / l.max(1e-4);
            b.v = b.gv + u * k;
        } else { b.v = b.v + dir * (ACC * 0.3 * H); }
        b.v.y -= G * H;
        for z in &self.angin {
            if b.p.x > z.a.x && b.p.x < z.b.x && b.p.y > z.a.y && b.p.y < z.b.y && b.p.z > z.a.z && b.p.z < z.b.z
                && z.gate.is_none_or(|(c, w)| self.ch[c] == w) && z.kedip.is_none_or(|k| nyala(k, t)) { b.v = b.v + z.v * (H / b.m.sqrt()); }
        }
        let l = b.v.len();
        if l > 34.0 { b.v = b.v * (34.0 / l); }
        b.p = b.p + b.v * H;
        b.air += H;
        if b.air > 0.08 { b.gv = O; b.on = -1; }

        let mut dead = None;
        let near: Vec<usize> = (0..self.solids.len()).filter(|&k| self.solids[k].on && self.solids[k].near(b.p, b.r + 0.1) && self.solids[k].kisi.as_ref().is_none_or(|q| q.dekat(b.p, b.r + 0.1).next().is_some())).collect();
        for it in 0..5 {
            // terdalam dulu: sambungan antar lantai yang rata jadi tidak terasa
            let Some((k, n, d)) = near.iter().filter_map(|&k| self.solids[k].contact(b.p, b.r).map(|(n, d)| (k, n, d))).max_by(|a, b| a.2.total_cmp(&b.2)) else { break };
            let s = &self.solids[k];
            if s.kill { if b.prot <= 0.0 && b.kind != 1 { dead = Some(Ej::Pecah); } break; }
            if it == 4 && d > 0.22 { dead = Some(Ej::Pecah); break; } // terjepit
            b.p = b.p + n * d;
            let c = b.p - n * b.r;
            let sv = s.v + s.w.cross(c - s.wc);
            let vn = (b.v - sv).dot(n);
            let floor = n.y > 0.45;
            if vn < 0.0 {
                let hit = -vn;
                let out = if s.surf == Surf::Mental && floor { b.safe = true; hit.clamp(9.0, 14.0) }
                    else if s.knock > 0.0 { b.safe = true; s.knock.max(hit * 0.8) }
                    else if hit > 2.5 { hit * if floor { 0.3 } else { 0.5 } } else { 0.0 };
                b.v = b.v + n * (hit + out);
                if s.knock > 0.0 || s.surf == Surf::Mental && floor { self.ev.push((Ej::Pantul, i, hit)); }
                else {
                    if hit > 1.6 { self.ev.push((Ej::Bentur, i, hit)); }
                    if floor && b.kind == 0 && !b.safe {
                        if hit > PECAH { dead = Some(Ej::Pecah); break; }
                        if hit > PUSING { b.pusing = 1.1 + (hit - PUSING) * 0.2; self.ev.push((Ej::Pusing, i, hit)); }
                    }
                }
            }
            if floor && !(s.surf == Surf::Mental) && s.knock <= 0.0 {
                let mut want = sv.flat();
                let mut rate = 60.0;
                if let Surf::Ban(x, z) = s.surf { want = want + v3(x, 0.0, z); rate = 16.0; }
                if b.air > 0.08 { let l2 = want.dot(want); b.gv = if l2 > 0.01 { want * (b.v.dot(want) / l2).clamp(0.0, 1.0) } else { O }; }
                let dv = want - b.gv;
                let dv = dv * (rate * H / dv.len().max(rate * H));
                b.gv = b.gv + dv;
                b.v = b.v + dv;
                (b.air, b.n, b.on, b.safe) = (0.0, n, k as i32, false);
                if let Some(r) = s.rapuh { if b.kind == 0 && self.rapuh[r] == 0.0 { self.rapuh[r] = H; self.ev.push((Ej::Rapuh, i, 0.0)); } }
            }
        }
        if dead.is_none() && b.p.y < self.kill { dead = Some(Ej::Jatuh); }
        if dead.is_none() {
            for q in &self.pegas {
                let d = b.p - q.p;
                if d.flat().len() < q.r && d.y > -0.2 && d.y < b.r + 0.25 && b.v.y < 3.0 { (b.v, b.p, b.safe, b.air, b.on, b.gv) = (q.v, v3(b.p.x + (q.p.x - b.p.x) * 0.5, b.p.y + 0.1, b.p.z + (q.p.z - b.p.z) * 0.5), true, 1.0, -1, O); self.ev.push((Ej::Pegas, i, 0.0)); }
            }
            if b.kind == 0 {
                for (k, q) in self.pipa.iter().enumerate() {
                    if (b.p - q.a - UP * 0.5).len() < 1.0 { (b.st, b.t, b.idx, b.v, b.on, b.gv) = (PIPA, q.t, k, O, -1, O); self.ev.push((Ej::Pipa, i, 0.0)); break; }
                }
                for (k, q) in self.cek.iter().enumerate() {
                    if k as i32 > b.cp && (b.p - q.0).flat().len() < q.1 && (b.p.y - b.r - q.0.y).abs() < 1.0 { b.cp = k as i32; b.lama = 0; self.ev.push((Ej::Cek, i, k as f32)); }
                }
                if (b.p - self.goal).flat().len() < self.goal_r && (b.p.y - b.r - self.goal.y).abs() < 1.0 { b.st = SELESAI; b.on = -1; b.v = O; self.ev.push((Ej::Finis, i, 0.0)); }
            }
        }
        self.balls[i] = b;
        if let Some(w) = dead { self.pecah(i, w); }
    }
    fn pairs(&mut self) {
        for i in 0..self.balls.len() {
            for j in i + 1..self.balls.len() {
                let (l, r) = self.balls.split_at_mut(j);
                let (a, b) = (&mut l[i], &mut r[0]);
                if a.st != MAIN || b.st != MAIN || a.prot > 0.0 && b.kind == 0 || b.prot > 0.0 && a.kind == 0 { continue; }
                let d = b.p - a.p;
                let (m, rr) = (d.len(), a.r + b.r);
                if m >= rr || m < 1e-4 { continue; }
                let n = d * (1.0 / m);
                let (wa, wb) = (1.0 / a.m, 1.0 / b.m);
                a.p = a.p - n * ((rr - m) * wa / (wa + wb));
                b.p = b.p + n * ((rr - m) * wb / (wa + wb));
                for q in [&mut *a, &mut *b] { if q.kind == 2 { q.pusing = 1.4; } }
                let vn = (b.v - a.v).dot(n);
                if vn >= 0.0 { continue; }
                let durian = a.kind == 2 || b.kind == 2;
                let j = -(if vn < -0.8 { 1.0 + if durian { 1.3 } else { 0.8 } } else { 1.0 }) * vn / (wa + wb);
                a.v = a.v - n * (j * wa);
                b.v = b.v + n * (j * wb);
                if vn < -1.2 {
                    self.ev.push((Ej::Tabrak, i, -vn));
                    if durian { for q in [a, b] { if q.kind == 0 && q.pusing <= 0.0 { q.pusing = 0.8; } } }
                }
            }
        }
    }

    /// tinggi lantai tepat di bawah titik ini (untuk bayangan di klien); -999 = kosong
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn bawah(&self, p: V3) -> f32 {
        let mut best = -999.0f32;
        for s in self.solids.iter().filter(|s| s.on && matches!(s.role, "lantai" | "jungkit" | "katrol" | "tembok") && p.x > s.lo.x && p.x < s.hi.x && p.z > s.lo.z && p.z < s.hi.z && s.lo.y < p.y) {
            let Some(y) = s.atas(p) else { continue };
            if y < p.y + 0.3 { best = best.max(y); }
        }
        best
    }

    /// seluruh keadaan yang berubah, sebagai deret angka
    pub fn save(&self, o: &mut Vec<f32>) {
        o.clear();
        o.push(self.tick as f32);
        for b in &self.balls {
            o.extend([b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z, b.gv.x, b.gv.z, b.inp[0], b.inp[1], b.st as f32, b.t, b.pusing, b.cp as f32, b.air.min(1.0), b.on as f32, b.safe as u8 as f32, b.prot, b.idx as f32, b.falls as f32, b.lama as f32, b.n.x, b.n.y, b.n.z]);
        }
        o.extend(&self.pelat_t); o.extend(&self.tombol_t); o.extend(&self.rapuh);
        for l in [&self.maju, &self.jungkit, &self.katrol] { o.extend(l.iter().flatten()); }
    }
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn load(&mut self, s: &[f32]) {
        let mut it = s.iter().copied();
        let mut g = || it.next().unwrap_or(0.0);
        self.tick = g() as u32;
        for b in &mut self.balls {
            b.p = v3(g(), g(), g()); b.v = v3(g(), g(), g()); b.gv = v3(g(), 0.0, g()); b.inp = [g(), g()];
            b.st = g() as u8; b.t = g(); b.pusing = g(); b.cp = g() as i32; b.air = g(); b.on = g() as i32; b.safe = g() > 0.5; b.prot = g(); b.idx = g() as usize; b.falls = g() as u32; b.lama = g() as u32; b.n = v3(g(), g(), g());
        }
        for l in [&mut self.pelat_t, &mut self.tombol_t, &mut self.rapuh] { for x in l { *x = g(); } }
        for l in [&mut self.maju, &mut self.jungkit, &mut self.katrol] { for x in l { *x = [g(), g()]; } }
        self.logic(0.0, false);
        self.poses((self.tick as f64 / HZ as f64) as f32, false);
    }
    /// bentuk benda padat untuk digambar klien, urutannya sama dengan `solids`
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn meta(&self) -> Value {
        json!({
            "solids": self.solids.iter().map(|s| {
                let (k, h) = match s.shape { Shape::Box(h) => ("box", [h.x, h.y, h.z]), Shape::Cyl(r, h) => ("cyl", [r, h, r]), Shape::Ball(r) => ("ball", [r, r, r]), Shape::Pita => ("pita", [0.0; 3]) };
                let surf = match s.surf { Surf::Biasa => "", Surf::Lem => "lem", Surf::Es => "es", Surf::Ban(..) => "ban", Surf::Mental => "mental" };
                let mut o = json!({"k": k, "h": h, "role": s.role, "s": surf, "part": s.part, "dyn": s.dynamic});
                if let Some(q) = &s.kisi { o["m"] = json!(q.m); o["p"] = q.p.iter().flat_map(|p| [p.x, p.y, p.z]).collect(); }
                o
            }).collect::<Vec<_>>(),
            "balls": self.balls.iter().map(|b| json!([b.kind, b.r])).collect::<Vec<_>>(),
            "kill": self.kill, "ch": self.chn, "maju": self.maju.len(), "pelat": self.pelat.len(), "tombol": self.tombol.len(), "rapuh": self.rapuh.len(),
            "permata": self.permata.iter().map(|p| [p.x, p.y, p.z]).collect::<Vec<_>>(),
            "pipa": self.pipa.iter().map(|q| q.l.iter().map(|p| [p.x, p.y, p.z]).collect::<Vec<_>>()).collect::<Vec<_>>(),
            "pegas": self.pegas.iter().map(|q| [q.v.x, q.v.y, q.v.z]).collect::<Vec<_>>(),
        })
    }
}

/// Pilot otomatis: membuktikan papan bisa ditamatkan dengan fisika yang sebenarnya. Tiap keputusan mencoba banyak arah
/// di salinan dunia lalu memilih yang paling maju di sepanjang rute tanpa pecah.
/// "canggung": benih = meniru orang (bereaksi 0,2 detik terlambat, arah dan tekanannya meleset) untuk mengukur sulitnya papan.
#[cfg(any(test, target_arch = "wasm32"))]
pub fn uji(m: &Value, n: usize) -> Value {
    // {"ikut":"id"} = susuri jalur ber-"id" itu (tambah "balik":true untuk arah sebaliknya); "mitra" boleh berupa "nama" titik teman
    let urai = |v: &Value| -> Vec<Value> {
        v.as_array().into_iter().flatten().flat_map(|w| match w["ikut"].as_str() {
            Some(id) => {
                let mut g = m["isi"].as_array().unwrap().iter().find(|o| o["id"] == id).map(garis).unwrap_or_default();
                if w["balik"].as_bool() == Some(true) { g.reverse(); }
                let n = g.len();
                g.into_iter().enumerate().filter(|(i, _)| i % 4 == 2 || i + 1 == n).map(|(_, p)| json!({"p": [p.x, p.y, p.z], "r": 1.4})).collect()
            }
            None => vec![w.clone()],
        }).collect()
    };
    struct Wp { p: V3, r: f32, on: Option<(String, bool)>, diam: f32, mitra: Option<usize> }
    let baca = |v: &[Value], teman: &[Value]| -> Vec<Wp> {
        v.iter().map(|w| {
            let q = if w.is_array() { w } else { &w["p"] };
            Wp { p: p3(q), r: f(&w["r"], 1.0), diam: f(&w["diam"], 0.0), mitra: w["mitra"].as_u64().map(|x| x as usize).or_else(|| { let s = w["mitra"].as_str()?; Some(teman.iter().position(|t| t["nama"] == s).map_or(9999, |i| i + 1)) }),
                on: w["tunggu"].as_str().map(|c| (c.into(), true)).or(w["lepas"].as_str().map(|c| (c.into(), false))) }
        }).collect()
    };
    let mut w = match World::new(m, n) { Ok(w) => w, Err(e) => return json!({"ok": false, "err": e}) };
    let mut rute: Vec<Vec<Wp>> = if n == 1 { vec![baca(&urai(&m["rute"]), &[])] } else { let d = [urai(&m["rute2"][0]), urai(&m["rute2"][1])]; (0..n).map(|i| baca(&d[i % 2], &d[1 - i % 2])).collect() };
    for r in &mut rute { r.push(Wp { p: w.goal, r: 0.5, on: None, diam: 0.0, mitra: None }); }
    let mut at = vec![0usize; n];
    let mut wait = vec![0.0f32; n];
    let mut buntu = vec![(0usize, 0.0f32); n];
    let mut jatuh = vec![0u32; n];
    let canggung = m["canggung"].as_u64();
    let mut acak = canggung.unwrap_or(0).wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    let mut acak = move || { acak ^= acak << 13; acak ^= acak >> 7; acak ^= acak << 17; (acak >> 40) as f32 / (1u64 << 23) as f32 - 1.0 };
    let mut antre: Vec<std::collections::VecDeque<[f32; 2]>> = vec![Default::default(); n];
    let (selang, telat) = if canggung.is_some() { (14, 12) } else { (8, 0) };
    let mut st = vec![];
    let mut log = vec![];
    let mut dead_at: Vec<Value> = vec![];
    let cands: Vec<[f32; 2]> = std::iter::once([0.0; 2]).chain((0..16).flat_map(|k| { let a = k as f32 / 16.0 * std::f32::consts::TAU; [1.0f32, 0.4].map(|m| [a.cos() * m, a.sin() * m]) })).collect();
    const LIMIT: u32 = 60 * 200;
    while w.tick < LIMIT && w.aktif() > 0 {
        if w.tick % selang == 0 {
            w.save(&mut st);
            for i in 0..n {
                if w.balls[i].st != MAIN { continue; }
                let kini = w.balls[i].inp;
                let mut best = (f32::MIN, [0.0; 2]);
                for c in &cands {
                    w.load(&st);
                    let (mut k, mut s, f0) = (at[i], 0.0, w.balls[i].falls);
                    let mut left = 0.0;
                    for q in 0..100 {
                        // setelah 0,8 detik gundu direm; yang masih di udara ditunggu mendarat
                        let b = &w.balls[i];
                        let brake = if b.air < 0.08 { let l = b.v.flat().len().max(3.0); [-b.v.x / l, -b.v.z / l] } else { [0.0; 2] };
                        w.balls[i].inp = if q < 14 { *c } else if q < 48 { c.map(|x| x * 0.5) } else { brake };
                        w.step();
                        let b = &w.balls[i];
                        if b.falls > f0 { s -= 900.0 - q as f32; break; }
                        if b.st == SELESAI { s += 500.0 - q as f32; break; }
                        if b.pusing > 0.0 { s -= 0.15; }
                        let wp = &rute[i][k];
                        // masuk gentong = titik di mulut gentong tercapai
                        if b.st == PIPA && k + 1 < rute[i].len() && (w.pipa[b.idx].a - wp.p).len() < 1.5 { k += 1; s += 60.0 - q as f32 * 0.1; left = (w.pipa[b.idx].b - rute[i][k].p).len(); break; }
                        if q <= 48 || b.air >= 0.08 { left = (b.p - UP * R - wp.p).len(); }
                        if (b.p - UP * R - wp.p).len() < wp.r && wp.on.is_none() && wp.diam == 0.0 && wp.mitra.is_none() && k + 1 < rute[i].len() { k += 1; s += 60.0 - q as f32 * 0.1; left = (b.p - UP * R - rute[i][k].p).len(); }
                        if q >= 48 && b.air < 0.08 && b.v.len() < 1.0 { break; }
                    }
                    s -= left;
                    if s > best.0 { best = (s, *c); }
                }
                w.load(&st);
                if telat > 0 {
                    let (a, k) = ((acak() + acak()) * 0.22, 1.0 + acak() * 0.25);
                    let [x, z] = best.1;
                    best.1 = [(x * a.cos() - z * a.sin()) * k, (x * a.sin() + z * a.cos()) * k];
                    antre[i].resize(telat, kini);
                    antre[i].resize(telat + selang as usize, best.1);
                    best.1 = kini;
                }
                w.balls[i].inp = best.1;
                w.save(&mut st);
            }
            w.load(&st);
        }
        for i in 0..n { if let Some(x) = antre[i].pop_front() { w.balls[i].inp = x; } }
        w.ev.clear();
        w.step();
        for &(e, i, _) in &w.ev { if matches!(e, Ej::Pecah | Ej::Jatuh) && i < n && dead_at.len() < 12 { let p = w.balls[i].p; dead_at.push(json!([i, at[i], (p.x * 10.0).round() / 10.0, (p.y * 10.0).round() / 10.0, (p.z * 10.0).round() / 10.0])); } }
        for i in 0..n {
            let b = &w.balls[i];
            let wp = &rute[i][at[i]];
            if b.st == PIPA && at[i] + 1 < rute[i].len() && (w.pipa[b.idx].a - wp.p).len() < 1.5 { at[i] += 1; wait[i] = 0.0; }
            if b.st != MAIN { continue; }
            if b.falls != jatuh[i] {
                let p = w.spawn(i);
                jatuh[i] = b.falls;
                at[i] = (0..=at[i]).min_by(|&x, &y| (rute[i][x].p - p).len().total_cmp(&(rute[i][y].p - p).len())).unwrap();
                buntu[i] = (at[i], 0.0);
                antre[i].clear();
                continue;
            }
            // terpental keluar rute dan 12 detik tidak maju: tekan R seperti pemain, lalu ulang dari bendera
            if buntu[i].0 != at[i] || wait[i] > 0.0 { buntu[i] = (at[i], 0.0); }
            buntu[i].1 += 1.0 / HZ;
            if buntu[i].1 > 12.0 { w.ulang(i); continue; }
            if at[i] + 1 < rute[i].len() && (b.p - UP * R - wp.p).len() < wp.r + 0.1 {
                wait[i] += 1.0 / HZ;
                if wp.on.as_ref().is_none_or(|(c, x)| w.chan_on(c) == *x) && wait[i] >= wp.diam && wp.mitra.is_none_or(|k| at[(i + 1) % n] >= k || w.balls[(i + 1) % n].st == SELESAI) {
                    at[i] += 1; wait[i] = 0.0;
                    log.push(json!([i, at[i], (w.tick as f32 / 6.0).round() / 10.0]));
                }
            }
        }
    }
    let ok = w.aktif() == 0;
    json!({"ok": ok, "t": (w.tick as f32 / 6.0).round() / 10.0, "jatuh": w.balls[..n].iter().map(|b| b.falls).collect::<Vec<_>>(), "mati_di": dead_at, "langkah": log,
        "akhir": w.balls[..n].iter().zip(&at).map(|(b, k)| json!({"rute_ke": k, "p": [b.p.x, b.p.y, b.p.z], "st": b.st})).collect::<Vec<_>>()})
}
