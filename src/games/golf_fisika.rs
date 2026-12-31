//! Fisika Golf Bersama: satu pukulan dihitung sekaligus sampai bolanya berhenti, di atas benda-benda gundu_fisika.rs.
//! Dipakai server (penentu), bot, pemeriksa lubang (web/wasm/golf.mjs), dan browser (pukulan sendiri langsung terlihat).
//! Setelah mengubah berkas ini jalankan `node web/wasm/build.mjs`.
use super::gundu_fisika::*;
use serde_json::{json, Value};
use std::f32::consts::TAU;

pub const RB: f32 = 0.3;
pub const CUP: f32 = 0.62;
pub const VMAX: f32 = 24.0;
const VCUP: f32 = 7.5; // lebih kencang dari ini bolanya melompati lubang
const VTOP: f32 = 36.0;
const SUB: u32 = 4;
const H: f32 = 1.0 / (60.0 * SUB as f32);
const LAMA: u32 = 60 * 18; // batas satu pukulan
const REKAM: u32 = 2; // satu titik lintasan tiap 2 langkah = 30 per detik
pub const MAX: u32 = 12;

/// letak bola diam; `naik` = indeks benda berjalan yang ditumpangi (p = letak saat bendanya di titik awal)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Letak { pub p: V3, pub naik: Option<usize> }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum End { Stop, Masuk, Air, Jatuh, Tajam, Macet }
impl End {
    pub fn key(self) -> &'static str { match self { End::Stop => "stop", End::Masuk => "masuk", End::Air => "air", End::Jatuh => "jatuh", End::Tajam => "tajam", End::Macet => "macet" } }
    /// hilang karena salah sendiri: +1 pukulan
    pub fn hukum(self) -> bool { matches!(self, End::Air | End::Jatuh | End::Tajam) }
}
#[derive(Clone, Copy, Default)]
pub struct Mods { pub magnet: bool, pub hantu: bool, pub licin: bool, pub belok: f32 }
/// jenis kejadian di sepanjang lintasan: [langkah rekam, jenis, kuat]
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Ev { Bentur, Pantul, Pegas, Pipa, Tabrak, Bibir, Meriam }
pub struct Lintas { pub id: usize, pub t0: f32, pub path: Vec<[i32; 3]>, pub kind: End, pub end: Letak, pub secs: f32, pub ev: Vec<[u32; 3]>, pub kotak: Vec<(usize, f32)> }

impl Lintas {
    /// bentuk ringkas untuk klien: titik lintasan dalam cm, tiap titik setelah yang pertama = selisih
    pub fn json(&self, l: &Lap) -> Value {
        let mut a = [0; 3];
        let d: Vec<i32> = self.path.iter().flat_map(|q| { let r = [q[0] - a[0], q[1] - a[1], q[2] - a[2]]; a = *q; r }).collect();
        json!({"id": self.id, "t0": self.t0, "d": d, "akhir": self.kind.key(), "p": [self.end.p.x, self.end.p.y, self.end.p.z], "naik": l.bagian(self.end.naik), "ev": self.ev})
    }
}

/// medan gaya melingkar: menarik (atau menolak) ke pusat dan memutar bola di sekelilingnya
#[derive(Clone)]
struct Medan { p: V3, r: f32, h: f32, tarik: f32, putar: f32, kedip: Option<[f32; 3]> }
/// meriam yang larasnya menoleh: bola masuk, ditahan sebentar, lalu ditembakkan ke arah laras saat itu
#[derive(Clone)]
struct Meriam { p: V3, laju: f32, naik: f32, dari: f32, ke: f32, t: f32, d: f32 }
const MERIAM_R: f32 = 1.0;
const TAHAN: f32 = 0.7;
impl Meriam {
    fn arah(&self, t: f32) -> V3 { arah(self.dari + (self.ke - self.dari) * bolak(t, self.t, self.d), 1.0) }
}

#[derive(Clone)]
pub struct Lap {
    pub w: World,
    pub air: Vec<(V3, V3)>,
    pub kotak: Vec<V3>,
    medan: Vec<Medan>, meriam: Vec<Meriam>, gravitasi: f32,
    pub start: V3,
    goal: V3, gerak: Option<(V3, f32, f32)>,
    rute: Vec<V3>, sisa: Vec<f32>,
}
/// `pipa` = (nomor pipa, sisa detik); nomor setelah pipa terakhir = sedang di dalam meriam
struct Bola { id: usize, p: V3, v: V3, gv: V3, n: V3, udara: f32, on: Option<usize>, diam: f32, jejak: V3, usia: f32, pipa: Option<(usize, f32)>, abai: Vec<usize>, bibir: bool, hidup: bool, usai: Option<End>, l: Lintas }

/// bagian yang tidak masuk akal untuk golf: keadaannya bergantung pada bola yang sedang bergulir
const TOLAK: &[&str] = &["pelat", "tombol", "jungkit", "katrol", "batu", "durian", "cek", "permata"];

impl Lap {
    pub fn new(m: &Value) -> Result<Lap, String> {
        let mut m = m.clone();
        let (mut air, mut kotak, mut medan, mut meriam) = (vec![], vec![], vec![], vec![]);
        for (i, o) in m["isi"].as_array_mut().ok_or("isi kosong")?.iter_mut().enumerate() {
            let k = o["k"].as_str().unwrap_or("").to_string();
            if TOLAK.contains(&k.as_str()) || ["on", "off", "rapuh"].iter().any(|q| !o[*q].is_null()) || !o["jalan"]["on"].is_null() { return Err(format!("isi[{i}] {k}: tidak didukung di golf")); }
            if ["lantai", "bundar", "jalur", "bukit", "corong"].contains(&k.as_str()) && !o["putar"].is_null() && !o["jalan"].is_null() { return Err(format!("isi[{i}]: pilih putar atau jalan")); }
            if !o["rel"].is_null() && o["rel_h"].is_null() { o["rel_h"] = json!(0.5); }
            match k.as_str() {
                "air" => { let (a, b, y) = (&o["a"], &o["b"], f(&o["y"], 0.0)); air.push((v3(f(&a[0], 0.0).min(f(&b[0], 0.0)), y, f(&a[1], 0.0).min(f(&b[1], 0.0))), v3(f(&a[0], 0.0).max(f(&b[0], 0.0)), y, f(&a[1], 0.0).max(f(&b[1], 0.0))))); o["k"] = json!("panah"); }
                "kotak" => { kotak.push(p3(&o["p"]) + UP * 0.5); o["k"] = json!("panah"); }
                "medan" => {
                    let k = &o["kedip"];
                    medan.push(Medan { p: p3(&o["p"]), r: f(&o["r"], 4.0), h: f(&o["h"], 2.5), tarik: f(&o["tarik"], 0.0), putar: f(&o["putar"], 0.0), kedip: k.is_array().then(|| [f(&k[0], 2.0), f(&k[1], 2.0), f(&k[2], 0.0)]) });
                    o["k"] = json!("panah");
                }
                "meriam" => {
                    let a = f(&o["arah"][0], f(&o["arah"], 0.0));
                    meriam.push(Meriam { p: p3(&o["p"]), laju: f(&o["laju"], 16.0), naik: f(&o["naik"], 35.0).to_radians(), dari: a.to_radians(), ke: f(&o["arah"][1], a).to_radians(), t: f(&o["t"], 4.0), d: f(&o["d"], 0.0) });
                    o["k"] = json!("panah");
                }
                _ => {}
            }
        }
        let gravitasi = f(&m["gravitasi"], 1.0);
        let mut w = World::new(&m, 0)?;
        // lontaran pegas dihitung untuk gravitasi biasa
        for (q, o) in w.pegas.iter_mut().zip(m["isi"].as_array().unwrap().iter().filter(|o| o["k"] == "pegas")) { if o["ke"].is_array() { q.v.y -= G * (1.0 - gravitasi) * f(&o["t"], 1.2) / 2.0; } }
        let low = w.solids.iter().filter(|s| s.role == "lantai").map(|s| if s.kisi.is_some() || matches!(s.shape, Shape::Cyl(..)) { s.p.y.max(w.kill + 8.0) } else { s.p.y }).fold(f32::MAX, f32::min);
        w.kill = f(&m["kill"], w.kill.max(low - 8.0) + 4.0);
        let (start, goal) = (p3(&m["start"]), p3(&m["goal"]));
        let g = &m["goal_jalan"];
        let mut rute: Vec<V3> = m["rute"].as_array().ok_or("rute wajib")?.iter().map(p3).collect();
        rute.insert(0, start); rute.push(goal);
        let mut sisa = vec![0.0; rute.len()];
        for i in (0..rute.len() - 1).rev() { sisa[i] = sisa[i + 1] + (rute[i + 1] - rute[i]).len(); }
        Ok(Lap { w, air, kotak, medan, meriam, gravitasi, start, goal, gerak: g.is_object().then(|| (p3(&g["ke"]), f(&g["t"], 5.0), f(&g["d"], 0.0))), rute, sisa })
    }
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn panjang(&self) -> f32 { self.sisa[0] }
    pub fn tee(&self) -> Letak { Letak { p: self.start + UP * RB, naik: None } }
    pub fn goal_at(&self, t: f32) -> V3 { self.gerak.map_or(self.goal, |(d, per, dl)| self.goal + d * bolak(t, per, dl)) }
    pub fn di(&self, l: Letak, t: f32) -> V3 {
        match l.naik.map(|k| &self.w.solids[k]) {
            Some(s) => match s.anim { Anim::Jalan(d, per, dl) => l.p + d * bolak(t, per, dl), Anim::Putar(w) => s.piv + putar(l.p - s.piv, t * w), _ => l.p },
            None => l.p,
        }
    }
    /// kebalikan di(): letak menurut benda yang ditumpangi
    fn letak(&self, p: V3, naik: Option<usize>, t: f32) -> Letak {
        let q = match naik.map(|k| &self.w.solids[k]) { Some(s) => match s.anim { Anim::Jalan(d, per, dl) => p - d * bolak(t, per, dl), Anim::Putar(w) => s.piv + putar(p - s.piv, -t * w), _ => p }, None => p };
        Letak { p: q, naik }
    }
    /// bagian peta (indeks isi) yang ditumpangi, untuk klien
    pub fn bagian(&self, naik: Option<usize>) -> Option<usize> { naik.map(|k| self.w.solids[k].part) }
    #[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
    pub fn dari_bagian(&self, part: Option<usize>) -> Option<usize> { part.and_then(|q| self.w.solids.iter().position(|s| s.part == q && s.role != "rel" && matches!(s.anim, Anim::Jalan(..) | Anim::Putar(_)))) }
    /// sisa jarak ke lubang menyusuri rute (makin kecil makin dekat)
    pub fn nilai(&self, p: V3) -> f32 {
        (0..self.rute.len() - 1).map(|i| {
            let (a, e) = (self.rute[i], self.rute[i + 1] - self.rute[i]);
            let u = ((p - a).dot(e) / e.dot(e).max(1e-4)).clamp(0.0, 1.0);
            let d = p - (a + e * u);
            self.sisa[i] - (self.sisa[i] - self.sisa[i + 1]) * u + d.flat().len() * 1.3 + d.y.abs() * 2.5
        }).fold(f32::MAX, f32::min)
    }

    /// satu pukulan; `diam` = bola lain yang sedang diam dan boleh tersenggol. Hasil pertama selalu milik pemukul.
    pub fn sim(&self, id: usize, dari: Letak, v: V3, t0: f32, m: Mods, diam: &[(usize, Letak)], rekam: bool) -> Vec<Lintas> {
        let mut w = self.w.clone();
        w.poses(t0, true);
        let bola = |id: usize, l: Letak, v: V3, hidup: bool| { let p = self.di(l, t0); Bola { id, p, v, gv: O, n: UP, udara: 0.0, on: None, diam: 0.0, jejak: p, usia: 0.0, pipa: None, abai: vec![], bibir: false, hidup, usai: None, l: Lintas { id, t0, path: vec![], kind: End::Stop, end: l, secs: 0.0, ev: vec![], kotak: vec![] } } };
        let mut bs = vec![bola(id, dari, v, true)];
        bs.extend(diam.iter().filter(|d| d.0 != id).map(|&(i, l)| bola(i, l, O, false)));
        // rintangan yang sedang menimpa bola saat dipukul diabaikan sampai terpisah
        bs[0].abai = (0..w.solids.len()).filter(|&k| { let s = &w.solids[k]; s.on && s.dynamic && !matches!(s.role, "lantai" | "rel") && s.near(bs[0].p, RB) && s.contact(bs[0].p, RB).is_some() }).collect();
        if let Some(k) = dari.naik { let s = &w.solids[k]; bs[0].gv = (s.v + s.w.cross(bs[0].p - s.wc)).flat(); bs[0].v = bs[0].v + bs[0].gv; }
        for k in 0..LAMA {
            for b in bs.iter_mut().filter(|b| b.hidup && b.usai.is_none()) {
                if rekam && k % REKAM == 0 { b.l.path.push(cm(b.p)); }
                b.l.secs += 1.0 / 60.0;
            }
            let dekat: Vec<Vec<usize>> = bs.iter().map(|b| if !b.hidup || b.usai.is_some() || b.pipa.is_some() { vec![] } else {
                let r = RB + 0.35 + b.v.len() / 60.0;
                (0..w.solids.len()).filter(|&k| { let s = &w.solids[k]; s.near(b.p, r) && !(m.hantu && b.id == id && s.dynamic && !matches!(s.role, "lantai" | "rel") || m.hantu && b.id == id && s.role == "bemper") && s.kisi.as_ref().is_none_or(|q| q.dekat(b.p, r).next().is_some()) }).collect()
            }).collect();
            for s in 0..SUB {
                let t = t0 + (k * SUB + s) as f32 * H;
                if s % 2 == 0 { w.poses(t, false); }
                for (b, near) in bs.iter_mut().zip(&dekat) { if b.hidup && b.usai.is_none() { self.gerak(&w, b, near, t, if b.id == id { m } else { Mods::default() }, k / REKAM); } }
                for i in 0..bs.len() { for j in i + 1..bs.len() { let (a, b) = bs.split_at_mut(j); senggol(&mut a[i], &mut b[0], t, k / REKAM); } }
            }
            if bs.iter().all(|b| !b.hidup || b.usai.is_some()) { break; }
        }
        bs.into_iter().filter(|b| b.hidup).map(|mut b| {
            b.l.kind = b.usai.unwrap_or(End::Macet);
            if rekam { b.l.path.push(cm(b.p)); }
            if matches!(b.l.kind, End::Stop | End::Masuk) {
                let naik = b.on.filter(|&k| b.l.kind == End::Stop && !matches!(w.solids[k].anim, Anim::Diam));
                b.l.end = self.letak(b.p, naik, b.l.t0 + b.l.secs);
            }
            b.l
        }).collect()
    }

    fn gerak(&self, w: &World, b: &mut Bola, near: &[usize], t: f32, m: Mods, ke: u32) {
        if let Some((k, sisa)) = b.pipa {
            let s = sisa - H;
            if k >= w.pipa.len() {
                let q = &self.meriam[k - w.pipa.len()];
                (b.p, b.pipa) = (q.p + UP * 0.6, Some((k, s)));
                if s <= 0.0 { let a = q.arah(t); (b.p, b.v, b.pipa, b.udara) = (b.p + a * (MERIAM_R + 0.4) + UP * 0.2, a * (q.laju * q.naik.cos()) + UP * (q.laju * q.naik.sin()), None, 1.0); b.l.ev.push([ke, Ev::Meriam as u32, 1]); }
                return;
            }
            let q = &w.pipa[k];
            if q.l.len() > 1 { let u = (1.0 - s / q.t).clamp(0.0, 0.999) * (q.l.len() - 1) as f32; let i = u as usize; b.p = q.l[i] + (q.l[i + 1] - q.l[i]) * (u - i as f32) + UP * RB; }
            b.pipa = Some((k, s));
            if s <= 0.0 { (b.p, b.v, b.pipa, b.udara) = (q.b + UP * RB, q.v, None, 1.0); b.l.ev.push([ke, Ev::Pipa as u32, 1]); }
            return;
        }
        b.v.y -= G * self.gravitasi * H;
        for z in &w.angin {
            if b.p.x > z.a.x && b.p.x < z.b.x && b.p.y > z.a.y && b.p.y < z.b.y && b.p.z > z.a.z && b.p.z < z.b.z && z.kedip.is_none_or(|k| nyala(k, t)) { b.v = b.v + z.v * H; }
        }
        for q in &self.medan {
            let d = (q.p - b.p).flat();
            let l = d.len();
            if l < q.r && (b.p.y - q.p.y).abs() < q.h && q.kedip.is_none_or(|k| nyala(k, t)) {
                let k = ((1.0 - l / q.r) * 2.5).min(1.0) * (l / 0.7).min(1.0) * H / l.max(0.05);
                b.v = b.v + d * (q.tarik * k) + UP.cross(d) * (q.putar * k);
            }
        }
        if m.belok != 0.0 && b.udara < 0.03 { let u = b.v.flat(); if u.len() > 1.5 { b.v = b.v + UP.cross(u) * (m.belok * H / u.len()); } }
        let goal = self.goal_at(t);
        if m.magnet { let d = goal - b.p; if d.flat().len() < 8.0 && d.y.abs() < 3.0 { b.v = b.v + d.flat() * (16.0 * H / d.flat().len().max(0.1)); } }
        let l = b.v.len();
        if l > VTOP { b.v = b.v * (VTOP / l); }
        b.p = b.p + b.v * H;
        let menapak = b.udara < 0.03;
        b.udara += H;
        if b.udara > 0.08 { b.gv = O; b.on = None; }
        b.abai.retain(|&k| w.solids[k].contact(b.p, RB).is_some());
        // gerbang searah dilewati bebas dari sisi belakangnya
        for &k in near { if let Some(d) = w.solids[k].searah { if !b.abai.contains(&k) && (b.p - w.solids[k].p).dot(d) < 0.0 && w.solids[k].contact(b.p, RB).is_some() { b.abai.push(k); } } }
        let mut lantai = None;
        for it in 0..5 {
            let Some((k, n, d)) = near.iter().filter(|k| !b.abai.contains(k) && w.solids[**k].on).filter_map(|&k| w.solids[k].contact(b.p, RB).map(|(n, d)| (k, n, d))).max_by(|a, b| a.2.total_cmp(&b.2)) else { break };
            let s = &w.solids[k];
            if s.kill { b.usai = Some(End::Tajam); return; }
            if it == 4 && d > 0.2 { b.usai = Some(End::Macet); return; }
            b.p = b.p + n * d;
            let sv = s.v + s.w.cross(b.p - n * RB - s.wc);
            let u = b.v - sv;
            let vn = u.dot(n);
            let dasar = n.y > 0.45;
            let alur = s.kisi.is_some() && s.role == "lantai" && b.udara < 0.12; // lengkung jalur, setengah pipa, dan loop
            if vn < 0.0 {
                let hit = -vn;
                let bal = s.surf == Surf::Mental && dasar;
                let out = if bal { hit.clamp(9.0, 14.0) } else if s.knock > 0.0 { s.knock.max(hit * 0.85) }
                    else if dasar || alur { if menapak || hit < 1.6 { 0.0 } else { hit * 0.36 } } else if hit > 0.4 { hit * 0.74 } else { 0.0 };
                let mut q = u + n * hit;
                // bola yang sedang menggelinding mengikuti lekuk lantai tanpa kehilangan laju
                if (dasar && menapak || alur) && out == 0.0 && hit < u.len() * 0.6 { q = q * ((u + n * hit.min(G * H * 1.05)).len() / q.len().max(1e-4)); } // tanpa bagian gravitasi, supaya tidak menambah laju
                b.v = sv + q + n * out;
                if s.knock > 0.0 || bal { b.l.ev.push([ke, Ev::Pantul as u32, (hit * 10.0) as u32]); }
                else if hit > 1.6 && !(dasar && menapak || alur) { b.l.ev.push([ke, Ev::Bentur as u32, (hit * 10.0) as u32]); }
            }
            if n.y > 0.45 && !(s.surf == Surf::Mental) && s.knock <= 0.0 { lantai = Some((k, n, sv)); }
            else if menapak && n.y < -0.2 || s.knock > 0.0 { b.diam = 0.0; }
            // dinding jalur melingkar (loop) tetap dianggap jalan
            if alur && n.y <= 0.45 { b.udara = b.udara.min(0.02); }
        }
        if let Some((k, n, sv)) = lantai {
            let s = &w.solids[k];
            let mut want = sv.flat();
            let mut rate = 70.0;
            if let Surf::Ban(x, z) = s.surf { want = want + v3(x, 0.0, z); rate = 14.0; }
            let dv = want - b.gv;
            let dv = dv * (rate * H / dv.len().max(rate * H));
            b.gv = b.gv + dv;
            b.v = b.v + dv;
            let u = b.v - b.gv;
            let tang = u - n * u.dot(n);
            let l = tang.len();
            let (tahan, seret) = match s.surf { Surf::Lem => (13.0, 1.2), Surf::Es => (0.7, 0.03), _ if m.licin => (0.9, 0.05), _ => (2.9, 0.26) };
            let l2 = (l - (tahan + seret * l) * H).max(0.0);
            b.v = b.v - tang * ((l - l2) / l.max(1e-4));
            (b.udara, b.n, b.on) = (0.0, n, Some(k));
            let bisa = s.kedip.is_none() && matches!(s.anim, Anim::Diam | Anim::Jalan(..) | Anim::Putar(_));
            b.diam = if bisa && l2 < 0.06 && !matches!(s.surf, Surf::Ban(..)) { b.diam + H } else { 0.0 };
            if b.diam > 0.15 { b.usai = Some(End::Stop); return; }
        } else { b.diam = 0.0; }
        // tertahan di tempat (misalnya didorong ban ke tembok) juga berarti berhenti
        b.usia += H;
        if b.usia > 1.2 {
            b.usia = 0.0;
            let bisa = b.on.is_some_and(|k| w.solids[k].kedip.is_none() && matches!(w.solids[k].anim, Anim::Diam));
            if bisa && (b.p - b.jejak).len() < 0.05 { b.usai = Some(End::Stop); return; }
            b.jejak = b.p;
        }
        for (i, q) in self.kotak.iter().enumerate() { if (b.p - *q).len() < 0.95 && !b.l.kotak.iter().any(|x| x.0 == i) { b.l.kotak.push((i, b.l.secs)); } }
        let d = goal - (b.p - UP * RB);
        let r = d.flat().len();
        if r < CUP && d.y.abs() < 0.4 {
            let laju = (b.v - b.gv).flat().len();
            if laju < VCUP * if m.magnet { 1.7 } else { 1.0 } { b.usai = Some(End::Masuk); b.p = goal + UP * RB; return; }
            if !b.bibir { b.bibir = true; b.v = b.v * 0.86; b.v.y += 2.2; b.l.ev.push([ke, Ev::Bibir as u32, (laju * 10.0) as u32]); }
        } else if r > CUP * 1.6 { b.bibir = false; if r > 0.0 && r < CUP * 2.2 && b.udara < 0.02 && b.v.len() < 2.5 { b.v = b.v + d.flat() * (3.4 * H / r); } }
        if self.air.iter().any(|(a, z)| b.p.x > a.x && b.p.x < z.x && b.p.z > a.z && b.p.z < z.z && b.p.y - RB < a.y && b.p.y > a.y - 3.0) { b.usai = Some(End::Air); return; }
        if b.p.y < w.kill { b.usai = Some(End::Jatuh); return; }
        for q in &w.pegas {
            let d = b.p - q.p;
            if d.flat().len() < q.r && d.y > -0.2 && d.y < RB + 0.25 && b.v.y < 3.0 { (b.v, b.p, b.udara, b.on, b.gv) = (q.v, v3(q.p.x, b.p.y + 0.1, q.p.z), 1.0, None, O); b.l.ev.push([ke, Ev::Pegas as u32, 1]); }
        }
        for (k, q) in w.pipa.iter().enumerate() {
            if (b.p - q.a - UP * 0.4).len() < 0.85 { (b.pipa, b.v, b.on, b.gv) = (Some((k, q.t)), O, None, O); b.l.ev.push([ke, Ev::Pipa as u32, 0]); break; }
        }
        for (k, q) in self.meriam.iter().enumerate() {
            let d = b.p - q.p;
            if b.pipa.is_none() && d.flat().len() < MERIAM_R && d.y > -0.2 && d.y < 1.4 { (b.pipa, b.v, b.on, b.gv) = (Some((w.pipa.len() + k, TAHAN)), O, None, O); b.l.ev.push([ke, Ev::Meriam as u32, 0]); }
        }
    }

    /// ada yang berubah menurut waktu, jadi saat memukul ikut menentukan
    fn dinamis(&self) -> bool { self.gerak.is_some() || self.w.solids.iter().any(|s| s.dynamic) || self.w.angin.iter().any(|z| z.kedip.is_some()) || self.medan.iter().any(|z| z.kedip.is_some()) || self.meriam.iter().any(|q| q.dari != q.ke) }
    /// pukulan pilihan bot: (sudut, tenaga 0..1, tunggu dulu berapa detik). `laju` = kecepatan awal dari sudut & tenaga.
    /// `hemat` = kira-kira seperempat hitungan, untuk bot di dalam permainan (server rumah prosesornya lambat).
    pub fn bidik(&self, dari: Letak, t0: f32, m: Mods, level: u8, hemat: bool, laju: impl Fn(f32, f32) -> V3) -> (f32, f32, f32) {
        let (na, np, goyang) = match level { 1 => (28, 4, 0.10), 2 => (36, 5, 0.05), 3 => (48, 6, 0.022), _ => (72, 8, 0.0) };
        let tunda: &[f32] = if self.dinamis() { &[0.0, 0.9, 2.1] } else { &[0.0] };
        let (na, np, tahap, ulang) = if hemat { (if tunda.len() > 1 { na / 2 } else { na * 3 / 4 }, np.min(5), 2, 4) } else { (na, np, 3, 9) };
        let awal = self.nilai(self.di(dari, t0));
        let uji = |a: f32, p: f32, d: f32| -> f32 {
            let l = &self.sim(0, dari, laju(a, p), t0 + d, m, &[], false)[0];
            match l.kind {
                End::Masuk => -1000.0 + p + d,
                End::Stop => self.nilai(self.di(l.end, t0 + d + l.secs)) + d * 0.2,
                End::Macet => awal + 12.0,
                _ => awal + 30.0,
            }
        };
        let mut c: Vec<(f32, f32, f32, f32)> = vec![];
        for (k, &d) in tunda.iter().enumerate() {
            for i in 0..na * np {
                // jam yang berbeda memakai sudut yang berselang supaya jaringnya lebih rapat
                let (a, p) = (((i / np) as f32 + k as f32 / 3.0) * TAU / na as f32, ((i % np + 1) as f32 / np as f32).powf(1.2));
                c.push((uji(a, p, d), a, p, d));
            }
        }
        c.sort_by(|x, y| x.0.total_cmp(&y.0));
        if level >= 3 {
            for (_, a0, p0, d) in c[..tahap].to_vec() { for da in -2..=2 { for dp in -1..=1 { let (a, p) = (a0 + da as f32 * TAU / na as f32 / 5.0, (p0 + dp as f32 * 0.07).clamp(0.04, 1.0)); c.push((uji(a, p, d), a, p, d)); } } }
            c.sort_by(|x, y| x.0.total_cmp(&y.0));
        }
        let mut best = c[0];
        if goyang > 0.0 {
            // nilai ulang dengan sedikit meleset supaya tidak memilih pukulan yang hanya berhasil kalau sempurna
            let kokoh = |&(s, a, p, d): &(f32, f32, f32, f32)| (s.max(-60.0) * 2.0 + [(a + goyang, p), (a - goyang, p), (a, (p * (1.0 + goyang * 2.0)).min(1.0)), (a, p * (1.0 - goyang * 2.0))].iter().map(|&(a, p)| uji(a, p, d).max(-60.0)).sum::<f32>()) / 6.0;
            best = c.iter().take(ulang).map(|q| (kokoh(q), q.1, q.2, q.3)).min_by(|x, y| x.0.total_cmp(&y.0)).unwrap();
        }
        (best.1, best.2, best.3)
    }
}
fn putar(v: V3, a: f32) -> V3 { let (s, c) = a.sin_cos(); v3(v.x * c + v.z * s, v.y, v.z * c - v.x * s) }
fn cm(p: V3) -> [i32; 3] { [p.x, p.y, p.z].map(|x| (x * 100.0).round() as i32) }
/// bola menyenggol bola lain; yang tadinya diam ikut hidup
fn senggol(a: &mut Bola, b: &mut Bola, t: f32, ke: u32) {
    if !a.hidup && !b.hidup || a.usai.is_some() || b.usai.is_some() || a.pipa.is_some() || b.pipa.is_some() { return; }
    let d = b.p - a.p;
    let m = d.len();
    if m >= RB * 2.0 || m < 1e-4 { return; }
    let n = d * (1.0 / m);
    let vn = (b.v - a.v).dot(n);
    if vn > -0.05 && !(a.hidup && b.hidup) { return; }
    for q in [&mut *a, &mut *b] { if !q.hidup { q.hidup = true; q.l.t0 = t; q.jejak = q.p; q.usia = 0.0; } q.diam = 0.0; }
    a.p = a.p - n * ((RB * 2.0 - m) / 2.0);
    b.p = b.p + n * ((RB * 2.0 - m) / 2.0);
    if vn >= 0.0 { return; }
    let j = -vn * 0.95;
    a.v = a.v - n * j;
    b.v = b.v + n * j;
    a.l.ev.push([ke, Ev::Tabrak as u32, (-vn * 10.0) as u32]);
}
pub fn arah(sudut: f32, laju: f32) -> V3 { v3(sudut.cos() * laju, 0.0, sudut.sin() * laju) }

/// Pemeriksa lubang: bisa ditamatkan, tidak gampang, dan par yang pantas. Pemain tiruan memilih pukulan seperti bot lalu tangannya meleset.
#[cfg(target_arch = "wasm32")]
pub fn uji(m: &Value, rinci: bool) -> Value {
    let l = match Lap::new(m) { Ok(l) => l, Err(e) => return json!({"err": e}) };
    let mut acak = 0x2545_f491u32;
    let mut r = move || { acak ^= acak << 13; acak ^= acak >> 17; acak ^= acak << 5; (acak % 20001) as f32 / 10000.0 - 1.0 };
    let bulat = |x: f32| (x as f64 * 10.0).round() / 10.0;
    // tee dan jalur di sekitarnya harus kosong
    let diam = &l.sim(0, l.tee(), O, 0.0, Mods::default(), &[], false)[0];
    if diam.kind != End::Stop || (diam.end.p - l.tee().p).len() > 0.1 { return json!({"err": format!("bola tidak diam di start: {:?}", diam.kind)}); }
    if l.nilai(l.goal_at(0.0) + UP * RB) > 1.5 { return json!({"err": "rute tidak berakhir di goal"}); }
    // pukulan langsung masuk
    let (mut n, mut ace, mut contoh, mut lama) = (0, 0, vec![], 0.0f32);
    for a in 0..180 { for p in 1..=9 { for t in 0..2 {
        let (a, p, t) = (a as f32 * TAU / 180.0, p as f32 / 9.0, t as f32 * 1.7 + 1.0);
        let s = &l.sim(0, l.tee(), arah(a, p * VMAX), t, Mods::default(), &[], false)[0];
        n += 1; lama = lama.max(s.secs);
        if s.kind == End::Masuk { ace += 1; if contoh.len() < 4 { contoh.push(json!([bulat(a.to_degrees()), bulat(p)])); } }
    } } }
    let mut main = |level: u8, meleset: f32, t0: f32, jejak: &mut Vec<Value>| -> (u32, u32) {
        let (mut q, mut n, mut keluar, mut t) = (l.tee(), 0, 0, t0);
        while n < MAX {
            let (a, p, d) = l.bidik(q, t, Mods::default(), level, false, |a, p| arah(a, p * VMAX));
            t += d;
            let (a, p) = (a + r() * meleset, (p * (1.0 + r() * meleset * 2.5)).clamp(0.02, 1.0));
            let s = &l.sim(0, q, arah(a, p * VMAX), t, Mods::default(), &[], false)[0];
            n += 1;
            let e = l.di(s.end, t + s.secs);
            if rinci { jejak.push(json!([format!("{:?}", s.kind), [bulat(e.x), bulat(e.y), bulat(e.z)], a.to_degrees().round(), bulat(p)])); }
            t += s.secs + 1.3;
            match s.kind { End::Masuk => return (n, keluar), End::Stop => q = s.end, End::Macet => {} _ => { n += 1; keluar += 1; } }
        }
        (MAX + 2, keluar)
    };
    let mut j = vec![];
    let terbaik = (0..3).map(|k| main(4, 0.0, 1.0 + k as f32 * 1.3, &mut j).0).min().unwrap();
    let mut j3 = vec![];
    let mahir: Vec<(u32, u32)> = (0..6).map(|k| main(3, 0.02, k as f32 * 0.9, &mut j3)).collect();
    let biasa: Vec<(u32, u32)> = (0..6).map(|k| main(2, 0.05, k as f32 * 0.7, &mut vec![])).collect();
    let rata = |v: &[(u32, u32)]| v.iter().map(|x| x.0 as f32).sum::<f32>() / v.len() as f32;
    let (am, ab) = (rata(&mahir), rata(&biasa));
    let ob = biasa.iter().chain(&mahir).map(|x| x.1).sum::<u32>() as f32 / 12.0;
    let gagal = biasa.iter().filter(|x| x.0 > MAX).count();
    let par = (am * 0.6 + terbaik as f32 * 0.4).round().clamp(2.0, 7.0) as u32;
    let mut salah = vec![];
    if terbaik > 7 { salah.push("terlalu susah: pukulan sempurna pun lebih dari 7"); }
    if terbaik < 2 || ace as f32 / n as f32 > 0.0013 { salah.push("terlalu gampang: bisa sekali pukul"); }
    if ab < 3.6 { salah.push("terlalu gampang: pemain biasa rata-rata di bawah 3,6"); }
    if mahir.iter().filter(|x| x.0 > MAX).count() > 1 { salah.push("pemain mahir sering gagal"); }
    if gagal > 3 { salah.push("pemain biasa kebanyakan gagal"); }
    if lama > 17.5 { salah.push("ada pukulan yang tidak berhenti (bola berputar terus)"); }
    let mut o = json!({"ok": salah.is_empty(), "salah": salah, "par": par, "terbaik": terbaik, "mahir": bulat(am), "biasa": bulat(ab), "keluar": bulat(ob), "ace": ace, "panjang": bulat(l.panjang()), "lama": bulat(lama), "gagal": gagal});
    if ace > 0 { o["ace_di"] = json!(contoh); }
    if rinci { o["jejak_sempurna"] = json!(j); o["jejak_mahir"] = json!(j3); }
    o
}
