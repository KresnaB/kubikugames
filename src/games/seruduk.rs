//! "Seruduk!": 2-8 hewan gempal saling dorong sampai jatuh dari arena. Fisika di `seruduk_fisika.rs` (juga dijalankan browser lewat wasm),
//! 60 tick per detik di server. Klien mengirim masukan per tick bernomor; tiap jepretan memuat nomor terakhir yang sudah dipakai, jadi klien
//! mengulang sisanya sendiri dan gerakannya terasa langsung. Item, bantal, poin, dan jatuhnya pemain hanya ditentukan di sini.
use super::seruduk_fisika::{self as f, acak, berdiri, Dunia, Ev as Fe, ARENA};
use super::*;
use std::collections::{HashSet, VecDeque};

const TICK_US: u64 = 16_667;
const HITUNG: f32 = 3.5;
const JEDA_RONDE: f32 = 4.5;
const KREDIT: f32 = 4.0; // sentuhan terakhir dalam sekian detik dihitung menjatuhkan
const BERSAMAAN: f32 = 0.3;
const LAMA_TENGAH: f32 = 60.0;
pub const ZONA: f32 = 2.4;
const MUNCUL_LAGI: f32 = 3.0;
const BANTAL_JEDA: f32 = 8.0;
const BANTAL_TERBANG: f32 = 0.9;
const KARAKTER: u64 = f::SIFAT.len() as u64;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Hitung, Main, Ronde, Usai }

const ITEM: [&str; 5] = ["besar", "lengket", "tinju", "pisang", "klakson"];

/// benda di lantai; koordinat lantai, jadi ikut berputar bersama Piring Putar
struct Benda { id: u32, jenis: usize, x: f32, z: f32 }
struct Pisang { id: u32, x: f32, z: f32, dari: usize, umur: f32 }
struct Bantal { dari: usize, x: f32, z: f32, sisa: f32 }

#[derive(Default)]
struct Otak { pikir: f32, sasaran: Option<usize>, tunda: f32, isi: f32, ralat: f32, siaga: f32, tangkis: bool, keluyur: (f32, f32) }

struct Pem {
    id: u32, nama: String, bot: bool, on: bool, kar: u8, mau: Option<u8>, tim: usize, // mau: karakter pilihan untuk ronde berikutnya
    antre: VecDeque<(u64, f32, f32, u8)>, ack: u64, sela: usize, lihat: u32, akhir: (f32, f32, u8),
    jatuhkan: u32, menang: u32, dapat: i64, // dapat = poin di ronde ini
    sentuh: Option<(usize, f32)>, gugur: Option<f32>, ikut: bool, bantal: f32, lagi: f32,
    otak: Otak,
}

pub struct Seruduk {
    ps: Vec<Pem>, w: Dunia,
    tim: usize, // jumlah tim, 0 = sendiri-sendiri
    poin: Vec<i64>, // per tim (sendiri: per kursi)
    tengah: bool, item: bool, lempar: bool, level: usize, pilih_arena: Option<usize>, terakhir: Vec<usize>, arena_depan: Option<usize>,
    ph: Ph, sisa: f32, jam: f32, ronde: u32, total: u32, tambahan: u32, benih: u32, satu_lagi: f32,
    benda: Vec<Benda>, pisang: Vec<Pisang>, bantal: Vec<Bantal>, muncul: f32, ent: u32,
    diam: Vec<f32>, kuasa: Option<usize>, // mode tengah: pecahan detik per tim dan tim yang sedang menguasai
    hasil: Value, kabar: Vec<Value>, berikut: Option<Instant>, genap: bool,
}

fn r3(v: f32) -> f64 { (v as f64 * 1000.0).round() / 1000.0 }

impl Seruduk {
    pub fn new(ps: Vec<P>, s: &Value) -> Seruduk {
        let bots: HashSet<u64> = s["bot_ids"].as_array().into_iter().flatten().filter_map(Value::as_u64).collect();
        let pilih = |k: &str| s[k].as_str().map(String::from).unwrap_or_else(|| s[k].as_u64().map(|x| x.to_string()).unwrap_or_default());
        let tim = teams(s, ps.len());
        let mut kar: Vec<u8> = (0..KARAKTER as u8).collect();
        fastrand::shuffle(&mut kar);
        let n = ps.len();
        let mut g = Seruduk {
            ps: ps.iter().enumerate().map(|(i, p)| Pem {
                id: p.id, nama: p.name.clone(), bot: bots.contains(&(p.id as u64)), on: true, kar: kar[i % kar.len()], mau: None, tim: team(i, tim),
                antre: VecDeque::new(), ack: 0, sela: usize::MAX, lihat: 0, akhir: (0.0, 0.0, 0), jatuhkan: 0, menang: 0, dapat: 0,
                sentuh: None, gugur: None, ikut: true, bantal: 0.0, lagi: 0.0, otak: Otak::default(),
            }).collect(),
            w: Dunia::baru(0, 1, n, true), tim, poin: vec![0; if tim > 0 { tim } else { n }],
            tengah: pilih("mode") == "tengah", item: pilih("item") != "0", lempar: pilih("bantal") != "0",
            level: s["bot_level"].as_u64().unwrap_or(2).clamp(1, 3) as usize - 1,
            pilih_arena: ARENA.iter().position(|a| *a == pilih("arena")), terakhir: vec![], arena_depan: None,
            ph: Ph::Hitung, sisa: HITUNG, jam: 0.0, ronde: 0, total: pilih("ronde").parse().unwrap_or(5u32).clamp(1, 9), tambahan: 0, benih: 0, satu_lagi: 0.0,
            benda: vec![], pisang: vec![], bantal: vec![], muncul: 0.0, ent: 1, diam: vec![], kuasa: None,
            hasil: Value::Null, kabar: vec![], berikut: Some(Instant::now() + Duration::from_micros(TICK_US)), genap: false,
        };
        g.ronde_baru(None);
        g
    }

    fn undi_arena(&mut self) -> usize {
        self.pilih_arena.unwrap_or_else(|| {
            if self.terakhir.len() >= ARENA.len() { self.terakhir.clear(); }
            let sisa: Vec<usize> = (0..ARENA.len()).filter(|a| !self.terakhir.contains(a)).collect();
            sisa[fastrand::usize(0..sisa.len())]
        })
    }
    /// `hanya` = tim yang ikut ronde penentuan
    fn ronde_baru(&mut self, hanya: Option<Vec<usize>>) {
        self.ronde += 1;
        if hanya.is_some() { self.tambahan += 1; }
        self.benih = fastrand::u32(1..);
        let arena = self.arena_depan.take().unwrap_or_else(|| self.undi_arena());
        self.terakhir.push(arena);
        self.w = Dunia::baru(arena, self.benih, self.ps.len(), self.akhir_bertahan());
        for (i, p) in self.ps.iter_mut().enumerate() {
            p.ikut = hanya.as_ref().is_none_or(|h| h.contains(&p.tim));
            p.gugur = if p.ikut { None } else { Some(-1.0) };
            (p.sentuh, p.bantal, p.lagi, p.dapat, p.otak) = (None, 0.0, 0.0, 0, Otak::default());
            p.kar = p.mau.take().unwrap_or(p.kar);
            self.w.tim[i] = p.tim as u8; self.w.kar[i] = p.kar;
            if !p.ikut { self.w.b[i].mode = f::ABSEN; self.w.b[i].y = -14.0; }
        }
        self.benda.clear(); self.pisang.clear(); self.bantal.clear();
        self.muncul = 6.0; self.satu_lagi = 0.0; self.jam = 0.0; self.kuasa = None;
        self.diam = vec![0.0; self.poin.len()];
        self.hasil = Value::Null;
        (self.ph, self.sisa) = (Ph::Hitung, HITUNG);
    }
    /// ronde penentuan selalu "terakhir bertahan"
    fn akhir_bertahan(&self) -> bool { !self.tengah || self.tambahan > 0 }
    fn hidup(&self, i: usize) -> bool { self.ps[i].ikut && berdiri(&self.w.b[i]) }
    fn tim_hidup(&self) -> Vec<usize> {
        let mut t: Vec<usize> = (0..self.ps.len()).filter(|&i| self.hidup(i)).map(|i| self.ps[i].tim).collect();
        t.sort(); t.dedup(); t
    }
    fn beri(&mut self, i: usize, n: i64) { self.ps[i].dapat += n; self.poin[self.ps[i].tim] += n; }

    /// true = keadaan berubah (bukan hanya letak)
    fn satu(&mut self, e: &mut Evs) -> bool {
        let dt = f::TICK;
        for i in 0..self.ps.len() {
            let m = if self.ps[i].bot || !self.ps[i].on { self.ps[i].antre.clear(); if self.ph == Ph::Hitung { (0.0, 0.0, 0) } else { self.pikir(i, dt) } } else { self.ambil_masukan(i) };
            self.w.masukan(i, m.0, m.1, m.2);
        }
        if self.ph == Ph::Hitung {
            self.w.n += 1;
            self.sisa -= dt;
            if self.sisa > 0.0 { return false; }
            self.ph = Ph::Main;
            return true;
        }
        self.w.langkah();
        let mut ubah = false;
        for (k, i, j, kuat) in std::mem::take(&mut self.w.ev) {
            let b = self.w.b[if k == Fe::Hantam || k == Fe::Tangkis { j } else { i.min(self.ps.len() - 1) }];
            match k {
                Fe::Hantam => { if self.ps[i].tim != self.ps[j].tim { self.ps[j].sentuh = Some((i, self.jam)); } }
                Fe::Tangkis => self.ps[j].sentuh = Some((i, self.jam)),
                Fe::Jatuh => { ubah = true; self.jatuh(i, e); }
                _ => {}
            }
            if k != Fe::Jatuh { self.kabar.push(json!([k as u8, i, j, r3(kuat), r3(b.x), r3(b.z)])); }
        }
        for (i, j) in std::mem::take(&mut self.w.kena) {
            if self.ps[i].tim == self.ps[j].tim { continue; }
            // yang sedang terpental lalu menabrak orang lain: yang dihitung menjatuhkan adalah pementalnya
            let asal = |s: &Self, a: usize, b: usize| if s.w.b[a].mode == f::LIMBUNG { s.ps[a].sentuh.map(|x| x.0).filter(|&x| x != b && s.ps[x].tim != s.ps[b].tim) } else { Some(a) };
            let (a, b) = (asal(self, i, j), asal(self, j, i));
            if self.w.b[i].mode != f::LIMBUNG { if let Some(b) = b { self.ps[i].sentuh = Some((b, self.jam)); } }
            if self.w.b[j].mode != f::LIMBUNG { if let Some(a) = a { self.ps[j].sentuh = Some((a, self.jam)); } }
        }
        if self.ph == Ph::Ronde {
            self.sisa -= dt;
            if self.sisa <= 0.0 { self.lanjut(); return true; }
            return ubah;
        }
        self.jam += dt;
        ubah |= self.urus_benda(dt, e);
        self.urus_bantal(dt, e);
        if self.akhir_bertahan() {
            // tinggal bot yang tersisa: lantainya runtuh lebih cepat supaya yang menunggu tidak bosan
            let orang = (0..self.ps.len()).any(|i| !self.ps[i].bot && self.ps[i].on && self.hidup(i));
            self.w.cepat = if orang || self.ps.iter().all(|p| p.bot) { 1.0 } else { 2.5 };
            let t = self.tim_hidup();
            if t.len() <= 1 {
                self.satu_lagi += dt;
                if t.is_empty() || self.satu_lagi > BERSAMAAN { self.tutup_ronde(t, e); return true; }
            } else { self.satu_lagi = 0.0; }
        } else {
            ubah |= self.urus_tengah(dt, e);
            if self.jam >= LAMA_TENGAH { self.tutup_ronde(vec![], e); return true; }
        }
        ubah
    }

    fn ambil_masukan(&mut self, i: usize) -> (f32, f32, u8) {
        let p = &mut self.ps[i];
        // antrean kecil meredam kiriman yang tidak teratur; kalau 2,5 detik selalu bersisa, satu sampel dilewati supaya tidak makin tertinggal
        p.sela = p.sela.min(p.antre.len()); p.lihat += 1;
        let mut lompat = p.antre.len() > 10;
        if p.lihat >= 150 { lompat |= p.sela >= 3; p.sela = usize::MAX; p.lihat = 0; }
        while p.antre.len() > 24 { p.antre.pop_front(); }
        if lompat { p.antre.pop_front(); }
        if let Some((n, x, z, t)) = p.antre.pop_front() { p.ack = n; p.akhir = (x, z, t); }
        p.akhir
    }

    fn jatuh(&mut self, i: usize, e: &mut Evs) {
        let b = self.w.b[i];
        let oleh = self.ps[i].sentuh.filter(|s| self.jam - s.1 <= KREDIT).map(|s| s.0);
        if self.ph == Ph::Main {
            self.ps[i].gugur = Some(self.jam);
            self.ps[i].bantal = 2.0;
            self.ps[i].lagi = MUNCUL_LAGI;
            if let Some(o) = oleh { self.ps[o].jatuhkan += 1; self.beri(o, 1); }
        }
        bc(e, "jatuh", json!({"siapa": self.ps[i].id, "oleh": oleh.map(|o| self.ps[o].id), "x": r3(b.x), "z": r3(b.z)}));
        self.ps[i].sentuh = None;
    }

    fn tutup_ronde(&mut self, hidup: Vec<usize>, e: &mut Evs) {
        let tambahan = self.tambahan > 0;
        let mut juara: Vec<usize> = hidup; // tim
        if self.akhir_bertahan() {
            let akhir = self.ps.iter().filter(|p| p.ikut && !juara.contains(&p.tim)).filter_map(|p| p.gugur).fold(-1.0f32, f32::max);
            let barengan: Vec<usize> = { let mut t: Vec<usize> = self.ps.iter().filter(|p| p.ikut && p.gugur.is_some_and(|g| g >= akhir - BERSAMAAN)).map(|p| p.tim).collect(); t.sort(); t.dedup(); t };
            if !tambahan {
                // penerima poin tim dicatat pada satu anggotanya supaya tidak berlipat
                let wakil = |s: &Self, t: usize| (0..s.ps.len()).filter(|&i| s.ps[i].tim == t).max_by(|&a, &b| s.ps[a].gugur.unwrap_or(1e9).total_cmp(&s.ps[b].gugur.unwrap_or(1e9))).unwrap();
                if juara.len() == 1 {
                    let w = wakil(self, juara[0]); self.beri(w, 3);
                    if self.tim == 0 && self.ps.len() > 2 { for &t in &barengan { let w = wakil(self, t); self.beri(w, 1); } }
                } else { juara = barengan; for &t in &juara.clone() { let w = wakil(self, t); self.beri(w, 2); } }
            } else if juara.is_empty() { juara = barengan; }
        } else {
            let dapat = |t: usize| self.ps.iter().filter(|p| p.tim == t).map(|p| p.dapat).sum::<i64>();
            let atas = (0..self.poin.len()).map(dapat).max().unwrap_or(0);
            if atas > 0 { juara = (0..self.poin.len()).filter(|&t| dapat(t) == atas).collect(); }
        }
        for p in &mut self.ps { if juara.contains(&p.tim) { p.menang += 1; } }
        self.hasil = json!({"juara": self.ps.iter().filter(|p| juara.contains(&p.tim)).map(|p| p.id).collect::<Vec<_>>(), "dapat": self.ps.iter().map(|p| json!([p.id, p.dapat])).collect::<Vec<_>>()});
        self.w.beku = true;
        self.w.cepat = 1.0;
        self.bantal.clear();
        bc(e, "ronde", self.hasil.clone());
        self.arena_depan = Some(self.undi_arena()); // diundi sekarang supaya klien sempat merakit arenanya selama layar hasil
        (self.ph, self.sisa) = (Ph::Ronde, JEDA_RONDE);
        // ronde penentuan: pemenangnya langsung naik; kalau tetap seri setelah tiga kali, juaranya berbagi
        if tambahan && juara.len() == 1 { self.poin[juara[0]] += 1; }
    }
    fn puncak(&self) -> Vec<usize> { let m = self.poin.iter().max().copied().unwrap_or(0); (0..self.poin.len()).filter(|&t| self.poin[t] == m).collect() }
    fn lanjut(&mut self) {
        if self.ronde < self.total { return self.ronde_baru(None); }
        let atas = self.puncak();
        if atas.len() > 1 && self.tambahan < 3 { return self.ronde_baru(Some(atas)); }
        self.ph = Ph::Usai;
        self.berikut = None;
    }

    // ---------- Rebut Tengah ----------
    fn urus_tengah(&mut self, dt: f32, e: &mut Evs) -> bool {
        let mut ubah = false;
        for i in 0..self.ps.len() {
            if self.hidup(i) || self.w.b[i].mode == f::JATUH { continue; }
            self.ps[i].lagi -= dt;
            if self.ps[i].lagi > 0.0 { continue; }
            let a = fastrand::f32() * std::f32::consts::TAU;
            let (x, z) = self.w.terdekat(a.cos() * self.w.rr * 0.7, a.sin() * self.w.rr * 0.7, 5.0);
            let h = x.hypot(z).max(0.1);
            self.w.b[i] = f::Badan { x, z, y: 7.0, hx: -x / h, hz: -z / h, mode: f::TURUN, skala: 1.0, ..Default::default() };
            self.ps[i].gugur = None;
            bc(e, "muncul", json!({"siapa": self.ps[i].id}));
            ubah = true;
        }
        let mut isi: Vec<usize> = (0..self.ps.len()).filter(|&i| self.hidup(i) && self.w.b[i].mode != f::TURUN && self.w.b[i].x.hypot(self.w.b[i].z) < ZONA).collect();
        let t = isi.first().map(|&i| self.ps[i].tim);
        let kuasa = t.filter(|&t| isi.iter().all(|&i| self.ps[i].tim == t));
        if kuasa != self.kuasa { self.kuasa = kuasa; ubah = true; }
        if let Some(t) = kuasa {
            self.diam[t] += dt;
            if self.diam[t] >= 1.0 {
                self.diam[t] -= 1.0;
                isi.sort_by_key(|&i| self.ps[i].dapat);
                self.beri(isi[0], 1);
                bc(e, "kuasa", json!({"siapa": self.ps[isi[0]].id}));
                ubah = true;
            }
        }
        ubah
    }

    // ---------- item ----------
    fn urus_benda(&mut self, dt: f32, e: &mut Evs) -> bool {
        let mut ubah = false;
        let ada = |w: &Dunia, x: f32, z: f32| { let (x, z) = w.ke_dunia(x, z); w.aman(x, z, 0.0) };
        let (a, b) = (self.benda.len(), self.pisang.len());
        self.benda.retain(|o| ada(&self.w, o.x, o.z));
        self.pisang.retain(|o| ada(&self.w, o.x, o.z));
        ubah |= (a, b) != (self.benda.len(), self.pisang.len());
        for o in &mut self.pisang { o.umur += dt; }
        for i in 0..self.ps.len() {
            if !self.hidup(i) || self.w.b[i].mode == f::TURUN { continue; }
            let (x, z) = self.w.ke_lantai(self.w.b[i].x, self.w.b[i].z);
            let r = f::R * self.w.b[i].skala;
            if let Some(k) = self.benda.iter().position(|o| (o.x - x).hypot(o.z - z) < r + 0.6) { let o = self.benda.remove(k); self.pakai(i, o.jenis, e); ubah = true; }
            if self.w.b[i].mode != f::LIMBUNG {
                if let Some(k) = self.pisang.iter().position(|o| o.umur > 0.7 && (o.x - x).hypot(o.z - z) < r + 0.25) {
                    let o = self.pisang.remove(k);
                    let b = self.w.b[i];
                    let v = b.vx.hypot(b.vz);
                    let (x, z) = if v > 1.0 { (b.vx / v, b.vz / v) } else { (b.hx, b.hz) };
                    let k = (v * 0.5).clamp(3.5, 6.0);
                    self.w.hentak(i, x * k, z * k, 0.06, 0.75);
                    if self.ps[o.dari].tim != self.ps[i].tim { self.ps[i].sentuh = Some((o.dari, self.jam)); }
                    bc(e, "pisang", json!({"siapa": self.ps[i].id, "x": r3(b.x), "z": r3(b.z)}));
                    ubah = true;
                }
            }
        }
        if self.item {
            self.muncul -= dt;
            if self.muncul <= 0.0 {
                self.muncul = 10.0 - (self.ps.len() as f32 - 2.0) * 0.6;
                let calon: Vec<(f32, f32)> = self.w.ubin.iter().filter(|u| u.jatuh > self.w.jam + 7.0).map(|u| (u.x, u.z))
                    .filter(|&(x, z)| { let (x, z) = self.w.ke_dunia(x, z); self.w.rintang.iter().all(|r| (r.x - x).hypot(r.z - z) > 1.2) && self.w.b.iter().all(|b| !berdiri(b) || (b.x - x).hypot(b.z - z) > 1.9) }).collect();
                if self.benda.len() < 3 && !calon.is_empty() {
                    let (x, z) = calon[fastrand::usize(0..calon.len())];
                    self.ent += 1;
                    self.benda.push(Benda { id: self.ent, jenis: fastrand::usize(0..ITEM.len()), x, z });
                    ubah = true;
                }
            }
        }
        ubah
    }
    fn pakai(&mut self, i: usize, jenis: usize, e: &mut Evs) {
        let b = self.w.b[i];
        match jenis {
            0 => self.w.b[i].besar = 6.0,
            1 => self.w.b[i].lengket = 5.0,
            2 => self.w.b[i].tinju = 12.0,
            3 => {
                let (x, z) = self.w.ke_lantai(b.x - b.hx * 1.3, b.z - b.hz * 1.3);
                self.ent += 1;
                if self.pisang.len() >= 6 { self.pisang.remove(0); }
                self.pisang.push(Pisang { id: self.ent, x, z, dari: i, umur: 0.0 });
            }
            _ => for j in 0..self.ps.len() {
                if j == i || !self.hidup(j) || self.ps[j].tim == self.ps[i].tim { continue; }
                let (dx, dz) = (self.w.b[j].x - b.x, self.w.b[j].z - b.z);
                let d = dx.hypot(dz).max(0.1);
                if d > 4.5 { continue; }
                let k = 9.0 - d;
                self.w.hentak(j, dx / d * k, dz / d * k, 0.1, 0.5);
                self.ps[j].sentuh = Some((i, self.jam));
            },
        }
        bc(e, "item", json!({"siapa": self.ps[i].id, "jenis": ITEM[jenis], "x": r3(b.x), "z": r3(b.z)}));
    }

    // ---------- bantal dari yang sudah jatuh ----------
    fn boleh_lempar(&self, i: usize) -> bool { self.lempar && self.ph == Ph::Main && self.akhir_bertahan() && self.tambahan == 0 && self.ps[i].gugur.is_some() && self.ps[i].bantal <= 0.0 }
    fn lempar(&mut self, i: usize, x: f32, z: f32, e: &mut Evs) {
        if !self.boleh_lempar(i) || !x.is_finite() || !z.is_finite() { return; }
        let d = x.hypot(z).max(0.01);
        let k = (self.w.rr * 1.2 / d).min(1.0);
        let (x, z) = (x * k, z * k);
        self.ps[i].bantal = BANTAL_JEDA;
        self.bantal.push(Bantal { dari: i, x, z, sisa: BANTAL_TERBANG });
        bc(e, "bantal", json!({"siapa": self.ps[i].id, "x": r3(x), "z": r3(z), "ms": (BANTAL_TERBANG * 1000.0) as u32}));
    }
    fn urus_bantal(&mut self, dt: f32, e: &mut Evs) {
        for i in 0..self.ps.len() {
            self.ps[i].bantal = (self.ps[i].bantal - dt).max(0.0);
            if (self.ps[i].bot || !self.ps[i].on) && self.boleh_lempar(i) && fastrand::f32() < 0.01 {
                let lawan: Vec<usize> = (0..self.ps.len()).filter(|&j| self.hidup(j) && self.ps[j].tim != self.ps[i].tim).collect();
                if lawan.is_empty() { continue; }
                let b = self.w.b[lawan[fastrand::usize(0..lawan.len())]];
                let r = [2.6, 1.7, 1.0][self.level];
                self.lempar(i, b.x + b.vx * 0.5 + (fastrand::f32() * 2.0 - 1.0) * r, b.z + b.vz * 0.5 + (fastrand::f32() * 2.0 - 1.0) * r, e);
            }
        }
        for b in &mut self.bantal { b.sisa -= dt; }
        let (jadi, sisa): (Vec<Bantal>, Vec<Bantal>) = std::mem::take(&mut self.bantal).into_iter().partition(|b| b.sisa <= 0.0);
        self.bantal = sisa;
        for b in jadi {
            for j in 0..self.ps.len() {
                let (dx, dz) = (self.w.b[j].x - b.x, self.w.b[j].z - b.z);
                let d = dx.hypot(dz);
                if !self.hidup(j) || d > 1.7 { continue; }
                let (k, d) = (4.6 * (1.0 - d / 3.4), d.max(0.1));
                self.w.hentak(j, dx / d * k, dz / d * k, 0.05, 0.28);
            }
            bc(e, "buk", json!({"x": r3(b.x), "z": r3(b.z), "siapa": self.ps[b.dari].id}));
        }
    }

    // ---------- bot (juga menggantikan pemain yang terputus) ----------
    fn pikir(&mut self, i: usize, dt: f32) -> (f32, f32, u8) {
        let lv = if self.ps[i].bot { self.level } else { 0 };
        let b = self.w.b[i];
        if !self.hidup(i) || self.ph == Ph::Ronde { return (0.0, 0.0, 0); }
        let w = &self.w;
        let lawan: Vec<usize> = (0..self.ps.len()).filter(|&j| self.hidup(j) && self.ps[j].tim != self.ps[i].tim && w.b[j].mode != f::TURUN).collect();
        let jarak = |j: usize| (w.b[j].x - b.x).hypot(w.b[j].z - b.z);
        // tempat aman: dekat, tetapi condong ke tengah
        let (lx, lz) = w.ke_lantai(b.x, b.z);
        let rumah = w.ubin.iter().filter(|u| u.jatuh > w.jam + 5.0).min_by(|p, q| { let n = |u: &f::Ubin| (u.x - lx).hypot(u.z - lz) + 0.6 * u.x.hypot(u.z); n(p).total_cmp(&n(q)) })
            .or_else(|| w.ubin.iter().max_by(|p, q| p.jatuh.total_cmp(&q.jatuh))).map_or((0.0, 0.0), |u| w.ke_dunia(u.x, u.z));
        let akhir = self.akhir_bertahan();
        let (jauh, lebih) = if self.ps[i].kar == f::KELINCI { (1.2, 1.2) } else { (1.0, 0.5) }; // kelinci melesat lebih jauh: kalau meleset bisa terlempar keluar
        let o = &mut self.ps[i].otak;
        o.pikir -= dt; o.tunda -= dt; o.siaga -= dt;
        if o.pikir <= 0.0 {
            o.pikir = [0.7, 0.45, 0.25][lv] * (0.7 + fastrand::f32() * 0.6);
            o.ralat = (fastrand::f32() * 2.0 - 1.0) * [0.5, 0.25, 0.1][lv];
            // yang dekat, yang di tepi, dan yang sudah oleng lebih menarik
            o.sasaran = lawan.iter().copied().min_by(|&p, &q| { let n = |j: usize| jarak(j) - w.b[j].x.hypot(w.b[j].z) * 0.25 - w.b[j].oleng * 1.2 + acak(w.n, j as u32) * 1.5; n(p).total_cmp(&n(q)) });
            o.keluyur = (fastrand::f32() * 2.0 - 1.0, fastrand::f32() * 2.0 - 1.0);
        }
        // menjauh dari tepi dan ubin yang akan jatuh
        let (mut tx, mut tz) = (0.0, 0.0);
        for k in 0..12 {
            let (s, c) = (k as f32 * std::f32::consts::TAU / 12.0).sin_cos();
            for (r, n) in [(0.9, 0.3), (1.8, 0.14)] { if !w.aman(b.x + c * r + b.vx * 0.18, b.z + s * r + b.vz * 0.18, 1.3) { tx -= c * n; tz -= s * n; } }
        }
        for q in w.rintang.iter().filter(|q| q.jatuh > w.jam) { let (dx, dz) = (b.x - q.x, b.z - q.z); let d = dx.hypot(dz).max(0.1); if d < q.r + 1.3 { tx += dx / d * 0.6; tz += dz / d * 0.6; } }
        // gelombang dentuman hampir sampai: pasang kuda-kuda
        if let Some((k, r)) = w.dentum() { let sisa = if r < 0.0 { -r + b.x.hypot(b.z) / f::DENTUM_LAJU } else { (b.x.hypot(b.z) - r) / f::DENTUM_LAJU }; if (0.0..0.3).contains(&sisa) && acak(w.benih ^ i as u32, 7000 + k) < [0.25, 0.6, 0.9][lv] { return (0.0, 0.0, f::T_KUDA); } }
        let gawat = !w.aman(b.x, b.z, [0.9, 1.4, 1.9][lv]) || !w.aman(b.x + b.vx * 0.3, b.z + b.vz * 0.3, 0.5);
        let ke = |x: f32, z: f32| { let (dx, dz) = (x - b.x, z - b.z); let d = dx.hypot(dz).max(0.01); (dx / d, dz / d, d) };
        let pulang = ke(rumah.0, rumah.1);
        if gawat { return (pulang.0, pulang.1, 0); } // sedang mengisi pun dilepas ke arah aman
        // ancaman: lawan yang mengisi atau melesat ke arahnya
        let ancam = lawan.iter().copied().filter(|&j| { let q = &w.b[j]; let (dx, dz, d) = ke(q.x, q.z); d < 4.6 && -(q.hx * dx + q.hz * dz) > 0.86 && (q.mode == f::LESAT || (q.mode == f::ISI && q.isi > 0.45)) }).min_by(|&p, &q| jarak(p).total_cmp(&jarak(q)));
        if let Some(j) = ancam {
            if o.siaga <= 0.0 { o.siaga = 1.1; o.tangkis = fastrand::f32() < [0.12, 0.42, 0.75][lv]; }
            let (dx, dz, _) = ke(w.b[j].x, w.b[j].z);
            if o.tangkis && (b.kd <= 0.0 || b.mode == f::KUDA) { return (dx, dz, if b.hx * dx + b.hz * dz > 0.3 { f::T_KUDA } else { 0 }); }
            if o.tangkis && b.mode != f::ISI { let s = if dx * pulang.1 - dz * pulang.0 > 0.0 { 1.0 } else { -1.0 }; return (-dz * s + tx, dx * s + tz, 0); } // mengelak ke samping, condong ke arah aman
        }
        let Some(j) = o.sasaran.filter(|j| lawan.contains(j)) else { o.pikir = o.pikir.min(0.1); return (tx, tz, 0) };
        let q = w.b[j];
        let duluan = [0.0, 0.12, 0.2][lv];
        let (dx, dz, d) = ke(q.x + q.vx * duluan, q.z + q.vz * duluan);
        let (s, c) = o.ralat.sin_cos();
        let (ax, az) = (dx * c - dz * s, dx * s + dz * c);
        let jalur = (1..=8).all(|k| { let u = (d + lebih) * k as f32 / 8.0; let (x, z) = (b.x + dx * u, b.z + dz * u); w.aman(x, z, 0.9) && w.rintang.iter().all(|q| q.jatuh <= w.jam || (q.x - x).hypot(q.z - z) > q.r + 0.4) });
        let bertahan = q.mode == f::KUDA && -(q.hx * dx + q.hz * dz) > 0.2;
        if b.mode == f::ISI {
            if d > 6.5 || !jalur { return (pulang.0 * 0.6 + tx, pulang.1 * 0.6 + tz, if b.isi > 0.9 { 0 } else { f::T_SERUDUK }); }
            let lepas = b.isi >= o.isi && b.hx * ax + b.hz * az > [0.94, 0.97, 0.985][lv] && !bertahan && d < (1.9 + b.isi * 3.0) * jauh;
            if lepas { o.tunda = [2.6, 1.8, 1.3][lv] * (0.6 + fastrand::f32()); }
            return (ax, az, if lepas { 0 } else { f::T_SERUDUK });
        }
        let luar = { let r = q.x.hypot(q.z).max(0.1); (q.x * dx + q.z * dz) / r }; // mendorong ke arah luar?
        if o.tunda <= 0.0 && b.jeda <= 0.0 && jalur && !bertahan && d < 4.4 && (luar > -0.4 || d < 2.6 || lv == 0) {
            o.isi = ((d - 1.3) / 3.4).clamp(0.12, 0.9) + fastrand::f32() * 0.35;
            return (ax, az, f::T_SERUDUK);
        }
        // ke item terdekat, ke zona, atau ke sisi dalam lawan
        let item = self.benda.iter().map(|x| w.ke_dunia(x.x, x.z)).map(|(x, z)| ke(x, z)).filter(|x| x.2 < 5.5 && x.2 < d + 1.0).min_by(|p, q| p.2.total_cmp(&q.2));
        let (gx, gz) = if let Some(x) = item { (x.0, x.1) }
            else if !akhir && b.x.hypot(b.z) > ZONA * 0.5 { let p = ke(0.0, 0.0); (p.0, p.1) }
            else { let r = q.x.hypot(q.z).max(0.1); let k = [0.5, 0.9, 0.5][lv]; /* makin jauh dari lawan makin lemah: 2.2 kalah dari bot mudah yang terus menempel */ let p = ke(q.x - q.x / r * k, q.z - q.z / r * k); let m = (p.2 / 1.2).min(1.0); (p.0 * m, p.1 * m) };
        let a = [0.35, 0.2, 0.1][lv];
        (gx + tx + o.keluyur.0 * a, gz + tz + o.keluyur.1 * a, 0)
    }

    fn jepret(&mut self, e: &mut Evs) {
        let mut v = vec![];
        self.w.simpan(&mut v);
        let mut m = json!({"s": v.iter().map(|x| json!(r3(*x))).collect::<Vec<_>>(), "r": self.ronde, "a": self.ps.iter().map(|p| p.ack).collect::<Vec<_>>()});
        if !self.kabar.is_empty() { m["e"] = json!(std::mem::take(&mut self.kabar)); }
        bc(e, "s", m);
    }
}

impl Game for Seruduk {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from && !p.bot) else { return false };
        match a["a"].as_str() {
            // {a:"g", n: nomor sampel pertama, p: [arah x, arah z, tombol, ...]}
            Some("g") => {
                let n = a["n"].as_u64().unwrap_or(0);
                let v: Vec<f32> = a["p"].as_array().into_iter().flatten().take(24).map(|x| x.as_f64().unwrap_or(0.0).clamp(-1.0, 1.0e3) as f32).collect();
                for (k, c) in v.chunks_exact(3).enumerate() { self.ps[i].antre.push_back((n.saturating_add(k as u64), c[0].min(1.0), c[1].min(1.0), c[2].max(0.0) as u8 & 3)); }
                false
            }
            Some("b") => { self.lempar(i, a["x"].as_f64().unwrap_or(f64::NAN) as f32, a["z"].as_f64().unwrap_or(f64::NAN) as f32, e); false }
            Some("k") => {
                let Some(k) = a["n"].as_u64().filter(|k| *k < KARAKTER) else { return false };
                let (k, dulu) = (k as u8, (self.ps[i].kar, self.ps[i].mau));
                // kemampuannya berbeda-beda, jadi di tengah ronde pilihannya baru berlaku ronde berikutnya
                if self.ph == Ph::Hitung { self.ps[i].kar = k; self.ps[i].mau = None; self.w.kar[i] = k; } else { self.ps[i].mau = (k != self.ps[i].kar).then_some(k); }
                dulu != (self.ps[i].kar, self.ps[i].mau)
            }
            _ => false,
        }
    }
    fn tick(&mut self, e: &mut Evs) { self.on_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool {
        let Some(t) = self.berikut else { return false };
        // jadwal tetap 60 per detik; yang terlambat dikejar, tertinggal jauh dilewati. Jepretan dikirim tiap dua tick
        let kini = Instant::now();
        let mut jadwal = t;
        let mut ubah = false;
        for _ in 0..6 {
            ubah |= self.satu(e);
            jadwal += Duration::from_micros(TICK_US);
            if self.ph == Ph::Usai { self.berikut = None; return true; }
            self.genap = !self.genap;
            if self.genap { self.jepret(e); }
            if jadwal > kini { break; }
        }
        if jadwal < kini { jadwal = kini + Duration::from_micros(TICK_US); }
        self.berikut = Some(jadwal);
        ubah
    }
    fn deadline(&self) -> Option<Instant> { self.berikut }

    fn view(&self, _viewer: u32) -> Value {
        let ms = |s: f32| (s.max(0.0) * 1000.0) as u64;
        let over = self.ph == Ph::Usai;
        let atas = self.puncak();
        json!({
            "phase": match self.ph { Ph::Hitung => "hitung", Ph::Main => "main", Ph::Ronde => "ronde", Ph::Usai => "over" },
            "left_ms": match self.ph { Ph::Main if !self.akhir_bertahan() => ms(LAMA_TENGAH - self.jam), Ph::Main | Ph::Usai => 0, _ => ms(self.sisa) },
            "ronde": self.ronde, "total": self.total, "penentuan": self.tambahan > 0, "arena": ARENA[self.w.arena], "no_arena": self.w.arena, "berikut": self.arena_depan, "benih": self.benih,
            "mode": if self.akhir_bertahan() { "akhir" } else { "tengah" }, "zona": ZONA, "kuasa": self.kuasa, "teams": self.tim,
            "bantal": self.lempar && self.akhir_bertahan() && self.tambahan == 0, "hasil": self.hasil,
            "benda": self.benda.iter().map(|b| json!({"id": b.id, "jenis": ITEM[b.jenis], "x": r3(b.x), "z": r3(b.z)})).collect::<Vec<_>>(),
            "pisang": self.pisang.iter().map(|b| json!({"id": b.id, "x": r3(b.x), "z": r3(b.z)})).collect::<Vec<_>>(),
            "winners": if over { self.ps.iter().filter(|p| atas.contains(&p.tim)).map(|p| p.id).collect() } else { vec![] },
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({"id": p.id, "name": p.nama, "team": p.tim, "kar": p.kar, "mau": p.mau, "poin": self.poin[p.tim], "jatuhkan": p.jatuhkan, "menang": p.menang,
                "hidup": self.hidup(i), "ikut": p.ikut, "bot": p.bot, "on": p.on, "bantal_ms": if p.gugur.is_some() { ms(p.bantal) } else { 0 }, "lagi_ms": if self.hidup(i) { 0 } else { ms(p.lagi) }})).collect::<Vec<_>>(),
        })
    }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(p) = self.ps.iter_mut().find(|p| p.id == id) { p.on = on; p.antre.clear(); p.akhir = (0.0, 0.0, 0); }
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| json!({"scores": self.ps.iter().map(|p| json!([p.id, self.poin[p.tim]])).collect::<Vec<_>>()}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn buat(n: u32, s: Value) -> Seruduk { Seruduk::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s) }
    fn bot(n: u32, lv: u8, mut s: Value) -> Seruduk { s["bot_ids"] = json!((1..=n).collect::<Vec<_>>()); s["bot_level"] = json!(lv); buat(n, s) }
    fn jalan(g: &mut Seruduk, detik: f32) -> Vec<Value> {
        let mut e = vec![];
        for _ in 0..(detik * 60.0) as usize { if g.ph == Ph::Usai { break; } g.satu(&mut e); }
        e.into_iter().map(|x| x.msg).collect()
    }
    fn mulai(n: u32, s: Value) -> Seruduk { let mut g = buat(n, s); jalan(&mut g, HITUNG + 0.1); assert!(g.ph == Ph::Main); g }

    /// bot bermain sampai selesai di semua arena, mode, dan susunan
    #[test]
    fn bot_sampai_selesai() {
        for a in ARENA { for (n, tim) in [(2, "0"), (5, "0"), (8, "0"), (6, "3"), (8, "2")] { for mode in ["akhir", "tengah"] {
            let mut g = bot(n, (n % 3 + 1) as u8, json!({"arena": a, "mode": mode, "teams": tim, "ronde": "3"}));
            jalan(&mut g, 900.0);
            assert!(g.ph == Ph::Usai, "{a} {n} tim {tim} {mode}: ronde {}", g.ronde);
            let v = g.view(1);
            assert!(!v["winners"].as_array().unwrap().is_empty());
            assert_eq!(g.result().unwrap()["scores"].as_array().unwrap().len(), n as usize);
            if g.tambahan < 3 { assert_eq!(g.puncak().len(), 1); }
        } } }
    }
    #[test]
    #[ignore] // ukur: lama ronde, asal poin, dan seberapa sering jatuh sendiri
    fn ukur_bot() {
        for lv in 1..=3 { for n in [2, 4, 8] { for a in ARENA {
            let (mut lama, mut ronde, mut jatuh, mut sendiri, mut hantam, mut tangkis, mut pendek) = (0.0, 0, 0, 0, 0, 0, 0);
            for _ in 0..3 {
                let mut g = bot(n, lv, json!({"arena": a, "ronde": "5"}));
                let mut e = vec![];
                let mut dulu = Ph::Hitung;
                while g.ph != Ph::Usai {
                    let t = g.jam; g.satu(&mut e);
                    for k in g.kabar.drain(..) { hantam += (k[0] == 1) as u32; tangkis += (k[0] == 2) as u32; }
                    if dulu == Ph::Main && g.ph == Ph::Ronde { lama += t; ronde += 1; pendek += (t < 12.0) as u32; }
                    dulu = g.ph;
                }
                for m in &e { if m.msg["k"] == "jatuh" { jatuh += 1; sendiri += m.msg["oleh"].is_null() as u32; } }
            }
            println!("lv {lv} n {n} {a:9}: {:4.0} dtk, <12 dtk {:2}%, jatuh sendiri {:2}%, hantam {:4.1} tangkis {:4.1} per ronde", lama / ronde as f32, pendek * 100 / ronde, sendiri * 100 / jatuh.max(1), hantam as f32 / ronde as f32, tangkis as f32 / ronde as f32);
        } } }
    }
    #[test]
    #[ignore] // ukur: bagian kemenangan dan poin tiap karakter; 1.00 = persis seimbang
    fn ukur_karakter() {
        let (orang, tugas) = (std::env::var("N").ok().and_then(|x| x.parse().ok()).unwrap_or(6u32), 10);
        let lv = std::env::var("LV").ok().and_then(|x| x.parse().ok()).unwrap_or(3u8);
        let h: Vec<_> = (0..tugas).map(|_| std::thread::spawn(move || {
            let mut a = vec![[0.0f64; 4]; KARAKTER as usize];
            let mut per = vec![vec![[0.0f64; 2]; KARAKTER as usize]; ARENA.len()];
            for _ in 0..std::env::var("K").ok().and_then(|x| x.parse().ok()).unwrap_or(120) {
                let mut g = bot(orang, lv, json!({"ronde": "1"}));
                jalan(&mut g, 200.0);
                let n = g.ps.len() as f64; let total: i64 = g.ps.iter().map(|p| p.dapat).sum();
                let juara: f64 = g.ps.iter().filter(|p| p.menang > 0).count() as f64;
                for p in &g.ps { let q = &mut a[p.kar as usize]; q[0] += 1.0; q[1] += if p.menang > 0 { n / juara } else { 0.0 }; q[2] += p.dapat as f64 / total.max(1) as f64 * n; q[3] += p.jatuhkan as f64; let r = &mut per[g.terakhir[0]][p.kar as usize]; r[0] += 1.0; r[1] += if p.menang > 0 { n / juara } else { 0.0 }; }
            }
            (a, per)
        })).collect();
        let mut a = vec![[0.0f64; 4]; KARAKTER as usize];
        for t in h { for (x, y) in a.iter_mut().zip(t.join().unwrap().0) { for k in 0..4 { x[k] += y[k]; } } }
        let nama = ["banteng", "badak", "domba", "beruang", "panda", "babi", "kuda nil", "gajah", "kelinci", "kura-kura", "landak", "katak", "jago", "harimau", "pinguin", "buaya"];
        for (k, q) in a.iter().enumerate() { println!("{:10} main {:5} menang {:.2} poin {:.2} jatuhkan {:.2}", nama[k], q[0], q[1] / q[0], q[2] / q[0], q[3] / q[0]); }
    }
    #[test]
    fn bot_sulit_lebih_kuat() {
        for (lv, minimal) in [(3, 72), (2, 55)] { // terukur sekitar 89% dan 68%
            let mut menang = 0;
            for k in 0..300 {
                let mut g = bot(2, lv, json!({"ronde": "1", "item": "0"}));
                let m = k % 2; g.ps[m].bot = false; g.ps[m].on = false; // digantikan bot mudah
                jalan(&mut g, 400.0);
                menang += (g.puncak()[0] != m) as usize;
            }
            assert!(menang * 100 / 300 >= minimal, "tingkat {lv}: {menang} dari 300");
        }
    }
    #[test]
    fn poin_terakhir_bertahan() {
        let mut g = mulai(4, json!({"arena": "tatami", "item": "0", "bantal": "0"}));
        // 1 menjatuhkan 2; 3 jatuh sendiri; 4 urutan kedua; 1 juara
        g.ps[1].sentuh = Some((0, g.jam)); g.w.b[1].x = 50.0; jalan(&mut g, 0.5);
        g.w.b[2].x = 50.0; jalan(&mut g, 0.5);
        assert_eq!((g.ps[0].dapat, g.ps[2].dapat, g.ph), (1, 0, Ph::Main));
        g.w.b[3].x = 50.0; let e = jalan(&mut g, 0.5);
        assert_eq!(g.ph, Ph::Ronde);
        assert_eq!(g.poin, vec![4, 0, 0, 1]);
        assert!(e.iter().any(|m| m["k"] == "ronde" && m["juara"] == json!([g.ps[0].id])));
        jalan(&mut g, JEDA_RONDE); assert_eq!((g.ph, g.ronde), (Ph::Hitung, 2));
        // sentuhan yang sudah lama tidak dihitung
        jalan(&mut g, HITUNG); g.jam = 10.0; g.ps[1].sentuh = Some((0, 5.0)); g.w.b[1].x = 50.0; jalan(&mut g, 0.1);
        assert_eq!(g.poin[0], 4);
    }
    #[test]
    fn jatuh_bersamaan_berbagi_dan_seri_ditentukan_ronde_tambahan() {
        let mut g = mulai(3, json!({"arena": "tatami", "ronde": "1", "item": "0"}));
        g.w.b[2].x = 50.0; jalan(&mut g, 0.5);
        g.w.b[0].x = 50.0; jalan(&mut g, 0.1); g.w.b[1].x = -50.0; jalan(&mut g, 0.1);
        assert_eq!((g.ph, g.poin.clone()), (Ph::Ronde, vec![2, 2, 0]));
        jalan(&mut g, JEDA_RONDE);
        assert!(g.tambahan == 1 && !g.ps[2].ikut && !g.hidup(2) && g.hidup(0), "hanya yang seri ikut penentuan");
        jalan(&mut g, HITUNG + 0.1);
        assert!(!g.boleh_lempar(2), "tanpa bantal di ronde penentuan");
        g.w.b[0].x = 50.0; jalan(&mut g, 0.5 + JEDA_RONDE);
        assert!(g.ph == Ph::Usai && g.view(9)["winners"] == json!([g.ps[1].id]));
    }
    #[test]
    fn tim_menang_bersama() {
        let mut g = mulai(4, json!({"arena": "tatami", "teams": "2", "ronde": "1", "item": "0"}));
        for i in [1, 3] { g.w.b[i].x = 50.0; } jalan(&mut g, 0.5);
        assert_eq!((g.ph, g.poin.clone()), (Ph::Ronde, vec![3, 0]));
        jalan(&mut g, JEDA_RONDE);
        assert_eq!(g.view(0)["winners"].as_array().unwrap().len(), 2);
    }
    #[test]
    fn rebut_tengah() {
        let mut g = mulai(3, json!({"arena": "tatami", "mode": "tengah", "item": "0", "ronde": "1"}));
        g.w.b[0].x = 0.3; g.w.b[0].z = 0.0; jalan(&mut g, 2.1);
        assert_eq!((g.poin[0], g.kuasa), (2, Some(0)));
        g.w.b[1].x = -1.4; g.w.b[1].z = 0.0; jalan(&mut g, 2.0);
        assert_eq!((g.poin[0], g.kuasa), (2, None), "rebutan: tidak ada yang dapat");
        g.w.b[1].x = 50.0; g.ps[1].sentuh = None; jalan(&mut g, 1.0);
        assert!(!g.hidup(1)); let e = jalan(&mut g, 4.0);
        assert!(g.hidup(1) && e.iter().any(|m| m["k"] == "muncul"));
        jalan(&mut g, LAMA_TENGAH); assert!(g.ph != Ph::Main && g.w.ubin.iter().all(|u| u.jatuh > 1e6));
    }
    #[test]
    fn item_bekerja() {
        let siap = || { let mut g = mulai(2, json!({"arena": "tatami", "item": "0"})); for (i, x) in [(0, -1.0), (1, 1.0)] { g.w.b[i].x = x; g.w.b[i].z = 0.0; g.w.b[i].hx = -x; g.w.b[i].hz = 0.0; } g };
        let mut g = siap(); g.benda.push(Benda { id: 9, jenis: 0, x: -1.0, z: 0.0 }); let e = jalan(&mut g, 0.6);
        assert!(g.benda.is_empty() && g.w.b[0].besar > 5.0 && g.w.b[0].skala > 1.3 && e.iter().any(|m| m["k"] == "item" && m["jenis"] == "besar"));
        let mut g = siap(); g.pakai(0, 4, &mut vec![]); jalan(&mut g, 0.5);
        assert!(g.w.b[1].x > 2.0 && g.ps[1].sentuh.unwrap().0 == 0);
        let mut g = siap(); g.pakai(0, 3, &mut vec![]); assert_eq!(g.pisang.len(), 1);
        jalan(&mut g, 0.8); let (x, z) = (g.pisang[0].x, g.pisang[0].z); g.w.b[1].x = x; g.w.b[1].z = z; jalan(&mut g, 0.05);
        assert!(g.pisang.is_empty() && g.w.b[1].mode == f::LIMBUNG);
        for (j, lebih) in [(2, true), (1, false)] { // tinju memperkuat pemukul, sepatu lengket menahan yang dipukul
            let geser = |pakai: bool| { let mut g = siap(); if pakai { g.pakai(if j == 2 { 0 } else { 1 }, j, &mut vec![]); } g.ps[0].akhir.2 = 1; jalan(&mut g, 0.4); g.ps[0].akhir.2 = 0; jalan(&mut g, 1.0); g.w.b[1].x };
            assert!((geser(true) > geser(false) + 0.5) == lebih, "{j}");
        }
    }
    #[test]
    fn bantal_hanya_dari_yang_jatuh() {
        let mut g = mulai(3, json!({"arena": "tatami", "item": "0"}));
        let id = g.ps[2].id;
        let lempar = |g: &mut Seruduk, x: f32, z: f32| { let mut e = vec![]; g.action(id, false, &json!({"a": "b", "x": x, "z": z}), &mut e); e.len() };
        assert_eq!(lempar(&mut g, 0.0, 0.0), 0);
        g.w.b[2].x = 50.0; jalan(&mut g, 2.3);
        let (x, z) = (g.w.b[0].x, g.w.b[0].z);
        assert_eq!(lempar(&mut g, x - 0.5, z), 1);
        assert_eq!(lempar(&mut g, x, z), 0, "ada jedanya");
        let e = jalan(&mut g, 1.2);
        assert!(e.iter().any(|m| m["k"] == "buk") && g.w.b[0].x > x + 0.2 && g.ps[0].sentuh.is_none());
    }
    #[test]
    fn masukan_rusak_dan_menumpuk() {
        let mut g = mulai(2, json!({"arena": "tatami"}));
        let id = g.ps[0].id;
        for a in [json!({"a": "g", "n": 5, "p": ["x", null, 9999, 1, 2]}), json!({"a": "g", "p": {}}), json!({"a": "b"}), json!({"a": "k", "n": 99}), json!({"a": 1}), json!([])] { assert!(!g.action(id, false, &a, &mut vec![])); }
        assert!(!g.action(77, false, &json!({"a": "g", "n": 1, "p": [0, 0, 0]}), &mut vec![]));
        assert!(g.action(id, false, &json!({"a": "k", "n": (g.ps[0].kar + 1) % 16}), &mut vec![]));
        for k in 0..30 { g.action(id, false, &json!({"a": "g", "n": 100 + 2 * k, "p": [0.0, 1.0, 0, 0.0, 1.0, 0]}), &mut vec![]); }
        jalan(&mut g, 0.5);
        assert!(g.ps[0].antre.len() <= 2 && g.ps[0].ack == 159 && g.w.b[0].hz > 0.9, "{} {}", g.ps[0].antre.len(), g.ps[0].ack);
        assert!(g.w.b.iter().all(|b| b.x.is_finite()));
    }
    #[test]
    fn ganti_karakter_di_tengah_ronde_berlaku_ronde_berikutnya() {
        let mut g = buat(3, json!({"arena": "tatami", "item": "0", "ronde": "2"}));
        let id = g.ps[0].id;
        let pilih = |g: &mut Seruduk, n: u8| g.action(id, false, &json!({"a": "k", "n": n}), &mut vec![]);
        let awal = (g.ps[0].kar + 1) % KARAKTER as u8; pilih(&mut g, awal);
        assert!(g.ps[0].kar == awal && g.w.kar[0] == awal && g.ps[0].mau.is_none(), "saat hitungan langsung berlaku");
        jalan(&mut g, HITUNG + 0.1);
        let lain = (awal + 1) % KARAKTER as u8; assert!(pilih(&mut g, lain));
        assert!(g.w.kar[0] == awal && g.view(id)["players"][0]["mau"] == json!(lain));
        assert!(pilih(&mut g, awal) && g.ps[0].mau.is_none(), "batal ganti"); pilih(&mut g, lain);
        for i in [1, 2] { g.w.b[i].x = 50.0; } jalan(&mut g, 1.0);
        assert!(g.ph == Ph::Ronde && g.view(id)["berikut"] == json!(0));
        jalan(&mut g, JEDA_RONDE);
        assert!(g.ph == Ph::Hitung && g.w.kar[0] == lain && g.ps[0].mau.is_none());
    }
    /// semua arena muncul sekali sebelum ada yang berulang
    #[test]
    fn arena_acak_bergilir() {
        let mut g = bot(2, 1, json!({"ronde": "9", "item": "0"}));
        let mut ada = vec![];
        for _ in 0..ARENA.len() { ada.push(g.w.arena); g.ronde_baru(None); }
        ada.sort(); assert_eq!(ada, (0..ARENA.len()).collect::<Vec<_>>());
    }
    /// penjaga kasar: tidak ada hewan yang jauh lebih kuat atau lemah. Ukuran telitinya: `ukur_karakter`
    #[test]
    fn hewan_seimbang() {
        let h: Vec<_> = (0..8).map(|_| std::thread::spawn(|| {
            let mut a = [[0.0f64; 2]; KARAKTER as usize];
            for _ in 0..60 { let mut g = bot(8, 3, json!({"ronde": "1"})); jalan(&mut g, 200.0); let t: i64 = g.ps.iter().map(|p| p.dapat).sum(); for p in &g.ps { a[p.kar as usize][0] += 1.0; a[p.kar as usize][1] += p.dapat as f64 * 8.0 / t.max(1) as f64; } }
            a
        })).collect();
        let mut a = [[0.0f64; 2]; KARAKTER as usize];
        for t in h { for (x, y) in a.iter_mut().zip(t.join().unwrap()) { x[0] += y[0]; x[1] += y[1]; } }
        for (k, q) in a.iter().enumerate() { let r = q[1] / q[0]; assert!((0.6..1.45).contains(&r), "hewan {k}: {r:.2}"); }
    }
}
