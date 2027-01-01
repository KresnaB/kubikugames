//! "Dapur Ngebul": dapur bersama untuk 1-6 koki (bisa diisi bot). Ambil bahan, potong, masak, tata di piring, sajikan sebelum pembelinya pergi.
//! Letak koki ditentukan browsernya sendiri (server hanya memeriksa kewajarannya), jadi jalannya tidak pernah tersendat atau meloncat.
//! Semua yang dipegang, dimasak, dan dinilai ditentukan server. Isi menu dan denah ada di `dapur_peta.rs`.
use super::dapur_peta::{asal, fase, masak, potong, Dapur as Denah, BAHAN, DAPUR, MENU};
use super::*;
use std::collections::{HashSet, VecDeque};

const TICK: f32 = 0.05;
const SIAP: f32 = 7.0;
const REKAP: f32 = 9.0;
const POTONG: f32 = 2.2; // detik di talenan
const CUCI: f32 = 2.2; // detik per piring
const MATANG: f32 = 9.0; // masakan matang yang ditinggal selama ini jadi gosong dan terbakar
const JATUH: f32 = 2.2;
const JANGKAU: f32 = 1.75; // jarak koki ke tengah petak yang masih terjangkau
const MERAMBAT: f32 = 8.0;
const KOKI: u64 = 13;

type B = &'static str;
#[derive(Clone, PartialEq, Debug)]
enum Benda { Bahan(B), Piring(Vec<B>), Kotor(u32), Apar }
use Benda::*;

#[derive(Clone, Default)]
struct Petak { c: char, buah: Option<B>, isi: Option<Benda>, prog: f32, n: u32, api: f32, ramb: f32, hasil: Option<B>, lama: f32 }

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ke { Petak(usize), Lantai(u32) }
#[derive(Clone, Copy, PartialEq, Debug)]
struct Tugas { ke: Ke, kerja: bool }

#[derive(Default)]
struct Jasa { potong: u32, masak: u32, saji: u32, cuci: u32, padam: u32, usir: u32, jatuh: u32 }

struct Koki {
    id: u32, nama: String, bot: bool, on: bool, rupa: u64,
    x: f32, z: f32, a: f32, lari: bool, tiba: f32, // tiba: waktu kiriman letak terakhir
    bawa: Option<Benda>, kerja: Option<usize>, jatuh: f32,
    jasa: Jasa,
    // bot
    tugas: Option<Tugas>, jalan: Vec<(usize, usize)>, pikir: f32, macet: f32,
}

struct Pesanan { no: u32, m: usize, sisa: f32, total: f32 }
struct Terbang { b: B, x: f32, z: f32, ke: Ke, t: f32, oleh: usize }
struct Jatuhan { id: u32, x: f32, z: f32, b: Benda }

enum Kmau { Datang(usize), Duduk(f32), Kabur }
struct Kucing { x: f32, z: f32, a: f32, mau: Kmau, jalan: Vec<(usize, usize)>, bawa: Option<B> }

#[derive(Clone, Copy, PartialEq)]
enum Ph { Siap, Main, Rekap, Usai }

pub struct Dapur {
    ps: Vec<Koki>,
    urut: Vec<usize>, ronde: usize, // dapur tiap ronde
    d: &'static Denah, w: usize, h: usize, petak: Vec<Petak>, mulai: Vec<(f32, f32)>,
    ph: Ph, sisa: f32, jam: f32, lama: f32, ramai: f32,
    pesanan: Vec<Pesanan>, no: u32, berikut_pesan: f32,
    uang: i64, kombo: u32, disaji: u32, lewat: u32, batas: [i64; 3],
    kembali: Vec<f32>, // piring yang masih dipakai pembeli
    terbang: Vec<Terbang>, lantai: Vec<Jatuhan>, ent: u32,
    kucing: Option<Kucing>, kucing_lagi: f32,
    putaran: i32, sasaran: Option<usize>, // percikan berikutnya
    hasil: Vec<Value>, total: i64, level: u8, n: u64,
    berikut: Option<Instant>,
}

/// lantai tempat orang bisa berdiri dan bekerja
fn injak(c: char) -> bool { matches!(c, '.' | '<' | '>') }
fn letak(b: Option<&Petak>) -> bool { b.is_some_and(|p| matches!(p.c, '-' | 'F')) }

impl Dapur {
    pub fn new(ps: Vec<P>, s: &Value) -> Dapur {
        let bots: HashSet<u64> = s["bot_ids"].as_array().into_iter().flatten().filter_map(Value::as_u64).collect();
        let pilih = |k: &str| s[k].as_str().map(String::from).unwrap_or_else(|| s[k].as_u64().map(|x| x.to_string()).unwrap_or_default());
        let banyak = pilih("ronde").parse().unwrap_or(3).clamp(1, DAPUR.len());
        // dapur pertama pilihan host; sisanya acak tapi makin sulit
        let mut lain: Vec<usize> = (0..DAPUR.len()).filter(|&i| DAPUR[i].id != pilih("dapur")).collect();
        fastrand::shuffle(&mut lain);
        let pertama = DAPUR.iter().position(|d| d.id == pilih("dapur"));
        lain.truncate(banyak - pertama.iter().count());
        lain.sort_by_key(|&i| DAPUR[i].sulit);
        let mut rupa: Vec<u64> = (0..KOKI).collect();
        fastrand::shuffle(&mut rupa);
        let mut g = Dapur {
            ps: ps.iter().enumerate().map(|(i, p)| Koki {
                id: p.id, nama: p.name.clone(), bot: bots.contains(&(p.id as u64)), on: true, rupa: rupa[i % rupa.len()], x: 0.0, z: 0.0, a: 0.0, lari: false, tiba: 0.0,
                bawa: None, kerja: None, jatuh: 0.0, jasa: Jasa::default(), tugas: None, jalan: vec![], pikir: 0.0, macet: 0.0,
            }).collect(),
            urut: pertama.into_iter().chain(lain).collect(), ronde: 0, d: &DAPUR[0], w: 0, h: 0, petak: vec![], mulai: vec![],
            ph: Ph::Siap, sisa: SIAP, jam: 0.0, lama: num(s, "waktu", 180, 60, 420) as f32,
            ramai: match pilih("ramai").as_str() { "0" => 1.35, "2" => 0.78, _ => 1.0 },
            pesanan: vec![], no: 0, berikut_pesan: 0.0, uang: 0, kombo: 0, disaji: 0, lewat: 0, batas: [0; 3], kembali: vec![], terbang: vec![], lantai: vec![], ent: 0,
            kucing: None, kucing_lagi: 14.0, putaran: -1, sasaran: None, hasil: vec![], total: 0,
            level: s["bot_level"].as_u64().unwrap_or(2).clamp(1, 3) as u8, n: 0, berikut: after(50),
        };
        g.buka();
        g.sisa += 4.0; // ronde pertama: sempat membaca resep dan cara mainnya
        g
    }

    // ---------- menyiapkan dapur ----------
    fn buka(&mut self) {
        self.d = &DAPUR[self.urut[self.ronde]];
        let rows: Vec<Vec<char>> = self.d.peta.iter().map(|r| r.chars().collect()).collect();
        (self.w, self.h) = (rows[0].len(), rows.len());
        self.mulai = vec![(0.0, 0.0); 6];
        self.petak = vec![];
        for (z, r) in rows.iter().enumerate() {
            for (x, &c) in r.iter().enumerate() {
                let mut p = Petak { c, ..Default::default() };
                if let Some(k) = c.to_digit(10) { self.mulai[k as usize - 1] = (x as f32, z as f32); p.c = '.'; }
                if c.is_ascii_lowercase() { p.c = 'o'; p.buah = BAHAN.iter().find(|b| b.0 == c).map(|b| b.1); }
                if c == 'F' { p.isi = Some(Apar); }
                if c == 'P' { p.n = 4 + self.ps.len() as u32 / 3; }
                self.petak.push(p);
            }
        }
        let n = self.ps.len();
        for i in 0..n {
            let (x, z) = self.tempat(i);
            let p = &mut self.ps[i];
            (p.x, p.z, p.a, p.bawa, p.kerja, p.jatuh, p.tugas, p.lari, p.pikir) = (x, z, 0.0, None, None, 0.0, None, false, 0.3 + i as f32 * 0.25);
            p.jalan.clear();
        }
        (self.ph, self.sisa, self.jam) = (Ph::Siap, SIAP, 0.0);
        self.pesanan.clear(); self.kembali.clear(); self.terbang.clear(); self.lantai.clear();
        (self.uang, self.kombo, self.disaji, self.lewat, self.berikut_pesan) = (0, 0, 0, 0, 0.0);
        (self.kucing, self.kucing_lagi, self.putaran, self.sasaran) = (None, 14.0, -1, None);
        // bintang: bagian dari yang mungkin didapat kalau semua pesanan tersaji
        let harga = self.d.menu.iter().map(|m| MENU.iter().find(|x| x.0 == *m).unwrap().3 as f32).sum::<f32>() / self.d.menu.len() as f32;
        let mungkin = self.lama / self.jeda() * (harga + 5.0);
        self.batas = [0.28, 0.55, 0.85].map(|k| ((mungkin * k / 5.0).round() * 5.0).max(5.0) as i64);
    }
    /// jarak antar pesanan: makin banyak koki dan makin sulit masakannya, makin rapat atau renggang
    fn jeda(&self) -> f32 {
        let langkah = self.d.menu.iter().map(|m| MENU.iter().find(|x| x.0 == *m).unwrap().2.iter().map(|b| biaya(b)).sum::<f32>()).sum::<f32>() / self.d.menu.len() as f32;
        (5.0 + langkah * 3.1) * self.ramai * self.d.renggang * if self.ps.len() == 1 { 1.3 } else { 1.0 } / (0.45 + 0.55 * self.ps.len() as f32).powf(0.8)
    }
    fn tempat(&self, i: usize) -> (f32, f32) { let p = self.mulai[i % 6]; if p == (0.0, 0.0) { self.mulai[0] } else { p } }
    fn maks_pesanan(&self) -> usize { 3 + self.ps.len().div_ceil(2) }

    // ---------- denah ----------
    fn di(&self, x: f32, z: f32) -> Option<usize> {
        let (i, j) = (x.round(), z.round());
        (i >= 0.0 && j >= 0.0 && (i as usize) < self.w && (j as usize) < self.h).then(|| j as usize * self.w + i as usize)
    }
    fn pusat(&self, t: usize) -> (f32, f32) { ((t % self.w) as f32, (t / self.w) as f32) }
    fn aktif(&self) -> (bool, bool, i32) { fase(&self.d.acara, self.jam) }
    fn lantai_padat(c: char) -> bool { matches!(c, '.' | '<' | '>' | '|' | '=') }
    fn jurang(&self, t: usize) -> bool { let c = self.petak[t].c; c == ' ' || c == '=' && self.aktif().0 }
    /// petak yang boleh diinjak bot sekarang
    fn aman(&self, t: usize) -> bool {
        match self.petak[t].c {
            '=' => { let (a, w, _) = self.aktif(); !a && !w }
            '|' => { let (a, w, _) = self.aktif(); !a && !w }
            c => Self::lantai_padat(c),
        }
    }
    /// jalan terpendek dari petak `dari` ke petak yang memenuhi `cocok`
    fn cari(&self, dari: usize, cocok: impl Fn(usize) -> bool) -> Option<Vec<(usize, usize)>> {
        let (mut asal, mut q) = (vec![usize::MAX; self.petak.len()], VecDeque::from([dari]));
        asal[dari] = dari;
        while let Some(t) = q.pop_front() {
            if cocok(t) {
                let (mut v, mut k) = (vec![], t);
                while k != dari { v.push((k % self.w, k / self.w)); k = asal[k]; }
                v.reverse();
                return Some(v);
            }
            for u in self.sebelah(t) { if asal[u] == usize::MAX && self.aman(u) { asal[u] = t; q.push_back(u); } }
        }
        None
    }
    fn sebelah(&self, t: usize) -> Vec<usize> {
        let (x, z) = (t % self.w, t / self.w);
        let mut v = vec![];
        if x > 0 { v.push(t - 1); } if x + 1 < self.w { v.push(t + 1); }
        if z > 0 { v.push(t - self.w); } if z + 1 < self.h { v.push(t + self.w); }
        v
    }

    // ---------- memegang dan menaruh ----------
    /// isi piring ini masih bagian dari salah satu menu dapur ini
    fn muat(&self, isi: &[B], b: B) -> bool {
        self.d.menu.iter().any(|m| {
            let mut r: Vec<B> = MENU.iter().find(|x| x.0 == *m).unwrap().2.to_vec();
            isi.iter().chain([&b]).all(|i| r.iter().position(|x| x == i).map(|k| r.remove(k)).is_some())
        })
    }
    fn taruh_bahan(&mut self, t: usize, b: B) -> bool {
        let p = &self.petak[t];
        if p.api > 0.0 { return false; }
        match p.c {
            '-' | 'F' => match &p.isi {
                None => { self.petak[t].isi = Some(Bahan(b)); true }
                Some(Piring(v)) if self.muat(v, b) => { if let Some(Piring(v)) = &mut self.petak[t].isi { v.push(b); } true }
                _ => false,
            },
            'T' if p.isi.is_none() && potong(b).is_some() => { self.petak[t].isi = Some(Bahan(b)); self.petak[t].prog = 0.0; true }
            'K' | 'W' | 'B' if p.isi.is_none() => match masak(b, p.c) {
                Some((h, d)) => { let p = &mut self.petak[t]; (p.isi, p.hasil, p.prog, p.lama) = (Some(Bahan(b)), Some(h), 0.0, d); true }
                None => false,
            },
            'X' => true,
            _ => false,
        }
    }
    fn sentuh(&mut self, i: usize, t: usize, e: &mut Evs) -> bool {
        let tangan = self.ps[i].bawa.take();
        let id = self.ps[i].id;
        let (baru, bunyi) = self.tukar(i, t, tangan, e);
        self.ps[i].bawa = baru;
        if !bunyi.is_empty() { bc(e, "b", json!({"b": bunyi, "id": id, "u": t})); }
        !matches!(bunyi, "" | "tolak")
    }
    /// (yang dipegang sesudahnya, nama bunyi); "tolak" = tidak terjadi apa-apa
    fn tukar(&mut self, i: usize, t: usize, tangan: Option<Benda>, e: &mut Evs) -> (Option<Benda>, &'static str) {
        let c = self.petak[t].c;
        if self.petak[t].api > 0.0 { return (tangan, "tolak"); }
        match (c, tangan) {
            ('o', None) => (self.petak[t].buah.map(Bahan), "ambil"),
            ('o', Some(Bahan(b))) if self.petak[t].buah == Some(b) => (None, "taruh"),
            ('P', None) if self.petak[t].n > 0 => { self.petak[t].n -= 1; (Some(Piring(vec![])), "piring") }
            ('P', Some(Piring(v))) if v.is_empty() => { self.petak[t].n += 1; (None, "piring") }
            ('D', None) if self.petak[t].n > 0 => { let n = std::mem::take(&mut self.petak[t].n); (Some(Kotor(n)), "piring") }
            ('D', Some(Kotor(n))) => { self.petak[t].n += n; (None, "piring") }
            ('C', Some(Kotor(n))) => { self.petak[t].n += n; (None, "air") }
            ('X', Some(Bahan(_))) => (None, "buang"),
            ('X', Some(Piring(v))) if !v.is_empty() => (Some(Piring(vec![])), "buang"),
            ('S', Some(Piring(v))) if !v.is_empty() => if self.saji(i, &v, t, e) { (None, "saji") } else { (Some(Piring(v)), "tolak") },
            ('T', None) if self.petak[t].isi.is_some() => { self.petak[t].prog = 0.0; (self.petak[t].isi.take(), "ambil") }
            ('K' | 'W' | 'B', g) if self.petak[t].isi.is_some() => {
                let p = &self.petak[t];
                if p.prog < 1.0 { return (g, "tolak"); }
                let Some(h) = p.hasil else { return (g, "tolak") };
                let gosong = p.prog >= 2.0;
                let baru = match g {
                    None => Bahan(if gosong { "gosong" } else { h }),
                    Some(Piring(mut v)) if !gosong && self.muat(&v, h) => { v.push(h); Piring(v) }
                    g => return (g, "tolak"),
                };
                let p = &mut self.petak[t];
                (p.isi, p.hasil, p.prog) = (None, None, 0.0);
                if !gosong { self.ps[i].jasa.masak += 1; }
                (Some(baru), "angkat")
            }
            (_, Some(Bahan(b))) => {
                if self.taruh_bahan(t, b) { return (None, if matches!(c, 'K' | 'W' | 'B') { "cemplung" } else { "taruh" }); }
                if matches!(c, '-' | 'F') && matches!(self.petak[t].isi, Some(Bahan(_)) | Some(Apar)) { return (self.petak[t].isi.replace(Bahan(b)), "taruh"); }
                (Some(Bahan(b)), "tolak")
            }
            ('T', Some(Piring(mut v))) => match &self.petak[t].isi {
                Some(Bahan(b)) if self.muat(&v, b) => { v.push(b); self.petak[t].isi = None; self.petak[t].prog = 0.0; (Some(Piring(v)), "angkat") }
                _ => (Some(Piring(v)), "tolak"),
            },
            ('-' | 'F', None) => match self.petak[t].isi.take() { Some(b) => { let s = if matches!(b, Piring(_)) { "piring" } else { "ambil" }; (Some(b), s) } None => (None, "") },
            ('-' | 'F', Some(b)) => {
                // piring + bahan di meja, atau dua piring: isinya digabung kalau masih cocok
                match (&b, &self.petak[t].isi) {
                    (_, None) => { let s = if matches!(b, Piring(_)) { "piring" } else { "taruh" }; self.petak[t].isi = Some(b); (None, s) }
                    (Piring(v), Some(Bahan(x))) if self.muat(v, x) => { let mut v = v.clone(); v.push(x); self.petak[t].isi = None; (Some(Piring(v)), "angkat") }
                    (Piring(v), Some(Piring(u))) if !v.is_empty() && v.iter().try_fold(u.clone(), |mut u, x| self.muat(&u, x).then(|| { u.push(x); u })).is_some() => {
                        let mut u = u.clone(); u.extend(v.iter().copied());
                        self.petak[t].isi = Some(Piring(u)); (Some(Piring(vec![])), "angkat")
                    }
                    _ => (self.petak[t].isi.replace(b), "taruh"),
                }
            }
            (_, g) => (g, "tolak"),
        }
    }
    fn saji(&mut self, i: usize, v: &[B], t: usize, e: &mut Evs) -> bool {
        let sama = |m: usize| { let mut r = MENU[m].2.to_vec(); r.len() == v.len() && v.iter().all(|i| r.iter().position(|x| x == i).map(|k| r.remove(k)).is_some()) };
        let Some(k) = self.pesanan.iter().position(|p| sama(p.m)) else { bc(e, "salah", json!({"id": self.ps[i].id, "u": t})); return false };
        let p = self.pesanan.remove(k);
        self.kombo = if k == 0 { (self.kombo + 1).min(5) } else { 1 };
        let tip = (MENU[p.m].3 as f32 * 0.4 * p.sisa / p.total).round() as i64 + 2 * (self.kombo as i64 - 1);
        self.uang += MENU[p.m].3 + tip;
        self.disaji += 1;
        self.ps[i].jasa.saji += 1;
        self.kembali.push(6.0);
        if self.pesanan.is_empty() { self.berikut_pesan = self.berikut_pesan.min(2.0); }
        bc(e, "saji", json!({"id": self.ps[i].id, "u": t, "no": p.no, "m": MENU[p.m].0, "uang": MENU[p.m].3, "tip": tip, "kombo": self.kombo}));
        true
    }
    /// benda yang dibawa koki yang jatuh: bahan hilang, piring dan alat pemadam kembali ke tempatnya
    fn kembalikan(&mut self, b: Benda) {
        let cari = |s: &Self, c: char| s.petak.iter().position(|p| p.c == c);
        match b {
            Bahan(_) => {}
            Piring(_) => { if let Some(t) = cari(self, 'D').or(cari(self, 'P')) { self.petak[t].n += 1; } }
            Kotor(n) => { if let Some(t) = cari(self, 'D').or(cari(self, 'P')) { self.petak[t].n += n; } }
            Apar => {
                let t = self.petak.iter().position(|p| p.c == 'F' && p.isi.is_none()).or_else(|| self.petak.iter().position(|p| letak(Some(p)) && p.isi.is_none()));
                if let Some(t) = t { self.petak[t].isi = Some(Apar); } else { self.ent += 1; let (x, z) = self.mulai[0]; self.lantai.push(Jatuhan { id: self.ent, x, z, b: Apar }); }
            }
        }
    }
    fn letakkan(&mut self, x: f32, z: f32, b: Benda) {
        let t = self.di(x, z);
        if t.is_none_or(|t| !Self::lantai_padat(self.petak[t].c) || self.jurang(t)) { return self.kembalikan(b); }
        self.ent += 1;
        self.lantai.push(Jatuhan { id: self.ent, x, z, b });
    }
    fn celaka(&mut self, i: usize, kenapa: &str, e: &mut Evs) {
        if let Some(b) = self.ps[i].bawa.take() { self.kembalikan(b); }
        let p = &mut self.ps[i];
        (p.jatuh, p.kerja, p.tugas) = (JATUH, None, None);
        p.jalan.clear(); p.jasa.jatuh += 1;
        bc(e, "celaka", json!({"id": p.id, "apa": kenapa}));
    }

    /// melempar bahan: mendarat di meja, talenan, kompor, atau tangan kosong pertama di arahnya; kalau tidak ada, di lantai
    fn lempar(&mut self, i: usize, a: f32, e: &mut Evs) -> bool {
        let Some(Bahan(b)) = self.ps[i].bawa else { return false };
        let (x, z) = (self.ps[i].x, self.ps[i].z);
        let (dx, dz) = (a.sin(), a.cos());
        let (mut ke, mut akhir) = (None, (x, z));
        let mut r = 0.5;
        while r < 5.6 {
            r += 0.2;
            let (px, pz) = (x + dx * r, z + dz * r);
            let Some(t) = self.di(px, pz) else { break };
            if r > 1.0 && self.ps.iter().enumerate().any(|(j, p)| j != i && p.bawa.is_none() && p.jatuh <= 0.0 && (p.x - px).hypot(p.z - pz) < 0.6) { akhir = (px, pz); break; }
            let p = &self.petak[t];
            if p.c == '#' { break; }
            if Self::lantai_padat(p.c) || p.c == ' ' { if r < 4.6 { akhir = (px, pz); } continue; }
            let cocok = p.api <= 0.0 && match p.c { '-' | 'F' => match &p.isi { None => true, Some(Piring(v)) => self.muat(v, b), _ => false }, 'T' => p.isi.is_none() && potong(b).is_some(), 'K' | 'W' | 'B' => p.isi.is_none() && masak(b, p.c).is_some(), 'X' => b == "gosong", _ => false };
            if cocok && r > 1.3 { ke = Some(Ke::Petak(t)); akhir = self.pusat(t); break; }
        }
        if akhir == (x, z) { akhir = (x + dx * 0.5, z + dz * 0.5); }
        self.ps[i].bawa = None;
        let t = (akhir.0 - x).hypot(akhir.1 - z) / 10.0 + 0.12;
        self.terbang.push(Terbang { b, x: akhir.0, z: akhir.1, ke: ke.unwrap_or(Ke::Lantai(0)), t, oleh: i });
        bc(e, "lempar", json!({"id": self.ps[i].id, "b": b, "x": r2(x), "z": r2(z), "kx": r2(akhir.0), "kz": r2(akhir.1), "meja": ke.is_some(), "ms": (t * 1000.0) as u32}));
        true
    }

    // ---------- satu langkah waktu ----------
    fn satu(&mut self, e: &mut Evs) -> bool {
        self.n += 1;
        if self.ph != Ph::Main {
            self.sisa -= TICK;
            if self.sisa > 0.0 { return false; }
            match self.ph {
                Ph::Siap => { self.ph = Ph::Main; self.sisa = self.lama; bc(e, "mulai", json!({})); }
                Ph::Rekap if self.ronde + 1 < self.urut.len() => { self.ronde += 1; self.buka(); }
                _ => { self.ph = Ph::Usai; self.berikut = None; }
            }
            return true;
        }
        self.jam += TICK;
        self.sisa -= TICK;
        if self.sisa <= 0.0 { self.tutup(e); return true; }
        let mut ubah = self.pesan(e);
        ubah |= self.masakan(e);
        ubah |= self.udara(e);
        ubah |= self.acara(e);
        if self.petak.iter().any(|p| p.c == 'G') { ubah |= self.meong(e); }
        for i in 0..self.ps.len() {
            if self.ps[i].jatuh > 0.0 {
                self.ps[i].jatuh -= TICK;
                if self.ps[i].jatuh <= 0.0 {
                    let (x, z) = self.tempat(i);
                    let p = &mut self.ps[i];
                    (p.x, p.z, p.jatuh, p.tiba) = (x, z, 0.0, self.jam);
                    to(e, p.id, "balik", json!({"x": x, "z": z}));
                    ubah = true;
                }
                continue;
            }
            if self.ps[i].bot || !self.ps[i].on { ubah |= self.bot_main(i, e); }
            let (x, z) = (self.ps[i].x, self.ps[i].z);
            let Some(t) = self.di(x, z) else { continue };
            if self.jurang(t) { self.celaka(i, "jatuh", e); ubah = true; continue; }
            if self.petak[t].c == '|' && self.aktif().0 && fase(&self.d.acara, self.jam - 0.2).0 { self.celaka(i, "kereta", e); ubah = true; continue; }
            ubah |= self.bekerja(i, e);
        }
        ubah
    }
    fn tutup(&mut self, e: &mut Evs) {
        let bintang = self.batas.iter().filter(|&&b| self.uang >= b).count();
        self.total += self.uang;
        let r = json!({"dapur": self.d.id, "nama": self.d.nama, "uang": self.uang, "bintang": bintang, "batas": self.batas, "disaji": self.disaji, "lewat": self.lewat});
        self.hasil.push(r.clone());
        bc(e, "tutup", r);
        for p in &mut self.ps { p.kerja = None; }
        (self.ph, self.sisa) = if self.ronde + 1 < self.urut.len() { (Ph::Rekap, REKAP) } else { (Ph::Usai, 0.0) };
        if self.ph == Ph::Usai { self.berikut = None; }
    }
    fn pesan(&mut self, e: &mut Evs) -> bool {
        let mut ubah = false;
        for p in &mut self.pesanan { p.sisa -= TICK; }
        while let Some(k) = self.pesanan.iter().position(|p| p.sisa <= 0.0) {
            let p = self.pesanan.remove(k);
            self.uang = (self.uang - 4).max(0); self.kombo = 0; self.lewat += 1; ubah = true;
            bc(e, "pergi", json!({"no": p.no, "m": MENU[p.m].0}));
        }
        self.berikut_pesan -= TICK;
        if self.berikut_pesan <= 0.0 && self.pesanan.len() < self.maks_pesanan() && self.sisa > 12.0 {
            // menu dibuka bertahap: yang paling rumit baru muncul setelah beberapa pesanan
            let buka = (2 + self.no as usize / 3).min(self.d.menu.len()).max(1);
            let mut k = fastrand::usize(0..buka);
            if self.pesanan.len() >= 2 && self.pesanan.iter().rev().take(2).all(|p| MENU[p.m].0 == self.d.menu[k]) { k = fastrand::usize(0..buka); }
            let m = MENU.iter().position(|x| x.0 == self.d.menu[k]).unwrap();
            let total = (44.0 + MENU[m].2.iter().map(|b| biaya(b)).sum::<f32>() * 5.5) * self.ramai.max(0.85) * [1.5, 1.2, 1.08, 1.0][self.ps.len().min(4) - 1];
            self.no += 1;
            self.pesanan.push(Pesanan { no: self.no, m, sisa: total, total });
            self.berikut_pesan = self.jeda() * (0.85 + fastrand::f32() * 0.3) * if self.no == 1 { 0.45 } else { 1.0 };
            bc(e, "pesan", json!({"no": self.no, "m": MENU[m].0}));
            ubah = true;
        }
        ubah
    }
    fn masakan(&mut self, e: &mut Evs) -> bool {
        let mut ubah = false;
        for t in 0..self.petak.len() {
            let p = &mut self.petak[t];
            if p.api > 0.0 {
                p.ramb += TICK;
                p.api = (p.api + TICK * 0.25).min(1.0);
                if p.ramb > MERAMBAT {
                    p.ramb = 0.0;
                    let v: Vec<usize> = self.sebelah(t).into_iter().filter(|&u| self.petak[u].api <= 0.0 && matches!(self.petak[u].c, '-' | 'F' | 'T' | 'K' | 'W' | 'B')).collect();
                    if !v.is_empty() && self.petak.iter().filter(|p| p.api > 0.0).count() < 7 { let u = v[fastrand::usize(0..v.len())]; self.nyalakan(u, e); ubah = true; }
                }
                continue;
            }
            if p.hasil.is_none() { continue; }
            let dulu = p.prog;
            p.prog += TICK / if p.prog < 1.0 { p.lama } else { MATANG };
            if dulu < 1.0 && p.prog >= 1.0 { ubah = true; bc(e, "matang", json!({"u": t})); }
            if dulu < 2.0 && p.prog >= 2.0 { ubah = true; self.nyalakan(t, e); }
        }
        let n = self.kembali.len();
        for k in &mut self.kembali { *k -= TICK; }
        self.kembali.retain(|k| *k > 0.0);
        if self.kembali.len() < n {
            let t = self.petak.iter().position(|p| p.c == 'D').or_else(|| self.petak.iter().position(|p| p.c == 'P'));
            if let Some(t) = t { self.petak[t].n += (n - self.kembali.len()) as u32; }
            ubah = true;
        }
        ubah
    }
    fn nyalakan(&mut self, t: usize, e: &mut Evs) {
        let p = &mut self.petak[t];
        (p.api, p.ramb) = (1.0, 0.0);
        if let Some(Bahan(b)) = &mut p.isi { if p.hasil.is_none() { *b = "gosong"; } else { p.prog = 2.0; } }
        bc(e, "api", json!({"u": t}));
    }
    fn udara(&mut self, e: &mut Evs) -> bool {
        for x in &mut self.terbang { x.t -= TICK; }
        let (turun, masih): (Vec<_>, Vec<_>) = std::mem::take(&mut self.terbang).into_iter().partition(|x| x.t <= 0.0);
        self.terbang = masih;
        let ubah = !turun.is_empty();
        for x in turun {
            let tangkap = (0..self.ps.len()).find(|&j| j != x.oleh && self.ps[j].bawa.is_none() && self.ps[j].jatuh <= 0.0 && (self.ps[j].x - x.x).hypot(self.ps[j].z - x.z) < 0.95);
            if let Ke::Petak(t) = x.ke { if self.taruh_bahan(t, x.b) { bc(e, "b", json!({"b": if matches!(self.petak[t].c, 'K' | 'W' | 'B') { "cemplung" } else { "taruh" }, "u": t, "id": self.ps[x.oleh].id})); continue; } }
            else if let Some(j) = tangkap { self.ps[j].bawa = Some(Bahan(x.b)); self.ps[j].tugas = None; bc(e, "tangkap", json!({"id": self.ps[j].id})); continue; }
            // meja keburu terisi: jatuh di lantai terdekat
            let (mut px, mut pz) = (x.x, x.z);
            if let Ke::Petak(t) = x.ke { if let Some(u) = self.sebelah(t).into_iter().find(|&u| injak(self.petak[u].c)) { (px, pz) = self.pusat(u); } }
            self.letakkan(px, pz, Bahan(x.b));
            bc(e, "b", json!({"b": "taruh", "id": self.ps[x.oleh].id}));
        }
        ubah
    }
    fn acara(&mut self, e: &mut Evs) -> bool {
        let (aktif, awas, n) = self.aktif();
        let k = self.d.acara.k;
        let mut ubah = false;
        if awas && self.putaran != n + 1 {
            self.putaran = n + 1;
            if k == "percik" && (self.ps.len() > 2 || n % 2 != 0) { // satu-dua koki: separuhnya saja
                let v: Vec<usize> = (0..self.petak.len()).filter(|&t| letak(self.petak.get(t)) && self.petak[t].api <= 0.0 && !matches!(self.petak[t].isi, Some(Piring(_)) | Some(Apar)) && self.sebelah(t).iter().any(|&u| injak(self.petak[u].c))).collect();
                if !v.is_empty() { self.sasaran = Some(v[fastrand::usize(0..v.len())]); }
            }
            if k != "percik" || self.sasaran.is_some() { bc(e, "awas", json!({"apa": k, "u": self.sasaran})); }
        }
        if aktif && k == "percik" { if let Some(t) = self.sasaran.take() { if !matches!(self.petak[t].isi, Some(Piring(_)) | Some(Apar)) { self.nyalakan(t, e); ubah = true; } } }
        if aktif && matches!(k, "kereta" | "jembatan") {
            // barang di rel atau jembatan hilang; piringnya kembali
            let c = if k == "kereta" { '|' } else { '=' };
            let (hilang, sisa): (Vec<_>, Vec<_>) = std::mem::take(&mut self.lantai).into_iter().partition(|l| self.di(l.x, l.z).is_some_and(|t| self.petak[t].c == c));
            self.lantai = sisa;
            for l in hilang { self.kembalikan(l.b); ubah = true; }
        }
        ubah
    }
    fn bekerja(&mut self, i: usize, e: &mut Evs) -> bool {
        let Some(t) = self.ps[i].kerja else { return false };
        let (px, pz) = self.pusat(t);
        let jarak = (self.ps[i].x - px).hypot(self.ps[i].z - pz);
        if self.ps[i].bawa == Some(Apar) {
            // semprotan mengenai semua api di depannya
            let (a, mut ubah, mut kena) = (self.ps[i].a, false, false);
            for u in 0..self.petak.len() {
                if self.petak[u].api <= 0.0 { continue; }
                let (ux, uz) = self.pusat(u);
                let (dx, dz) = (ux - self.ps[i].x, uz - self.ps[i].z);
                let d = dx.hypot(dz);
                if d > 2.6 || (dx * a.sin() + dz * a.cos()) / d.max(0.01) < 0.6 { continue; }
                kena = true;
                self.petak[u].api -= TICK * 1.3; self.petak[u].ramb = 0.0;
                if self.petak[u].api <= 0.0 { self.petak[u].api = 0.0; self.ps[i].jasa.padam += 1; ubah = true; bc(e, "padam", json!({"u": u})); }
            }
            if self.petak.iter().all(|p| p.api <= 0.0) || !kena && (self.ps[i].bot || !self.ps[i].on) { self.ps[i].kerja = None; ubah = true; }
            return ubah;
        }
        let p = &mut self.petak[t];
        if jarak > JANGKAU || p.api > 0.0 || self.ps[i].bawa.is_some() { self.ps[i].kerja = None; return true; }
        match (p.c, &p.isi) {
            ('T', Some(Bahan(b))) => if let Some(h) = potong(b) {
                p.prog += TICK / POTONG;
                if p.prog < 1.0 { return false; }
                (p.isi, p.prog) = (Some(Bahan(h)), 0.0);
                self.ps[i].jasa.potong += 1;
                bc(e, "terpotong", json!({"u": t}));
            },
            ('C', _) if p.n > 0 => {
                p.prog += TICK / CUCI;
                if p.prog < 1.0 { return false; }
                (p.prog, p.n) = (0.0, p.n - 1);
                let habis = p.n == 0;
                self.ps[i].jasa.cuci += 1;
                if let Some(r) = self.petak.iter_mut().find(|p| p.c == 'P') { r.n += 1; }
                bc(e, "bersih", json!({"u": t}));
                if !habis { return true; }
            }
            _ => {}
        }
        for q in &mut self.ps { if q.kerja == Some(t) { q.kerja = None; } }
        true
    }

    // ---------- kucing ----------
    fn meong(&mut self, e: &mut Evs) -> bool {
        let g = self.petak.iter().position(|p| p.c == 'G').unwrap();
        let pintu = self.sebelah(g).into_iter().find(|&u| injak(self.petak[u].c)).unwrap();
        let amis = |b: &Benda| matches!(b, Bahan(x) if *x != "gosong" && *x != "beras" && *x != "cabai" && *x != "sambal");
        let Some(mut k) = self.kucing.take() else {
            self.kucing_lagi -= TICK;
            if self.kucing_lagi > 0.0 { return false; }
            let (x, z) = self.pusat(pintu);
            self.kucing = Some(Kucing { x, z, a: 0.0, mau: Kmau::Duduk(0.6), jalan: vec![], bawa: None });
            bc(e, "kucing", json!({"apa": "datang"}));
            return true;
        };
        let mut ubah = false;
        let takut = (0..self.ps.len()).find(|&i| self.ps[i].jatuh <= 0.0 && (self.ps[i].x - k.x).hypot(self.ps[i].z - k.z) < 1.15);
        if let (Some(i), false) = (takut, matches!(k.mau, Kmau::Kabur)) {
            k.mau = Kmau::Kabur; k.jalan.clear();
            self.ps[i].jasa.usir += 1;
            if let Some(b) = k.bawa.take() { self.letakkan(k.x, k.z, Bahan(b)); }
            bc(e, "kucing", json!({"apa": "usir", "id": self.ps[i].id}));
            ubah = true;
        }
        let sini = self.di(k.x, k.z).unwrap_or(pintu);
        if k.jalan.is_empty() {
            match k.mau {
                Kmau::Duduk(ref mut s) => {
                    *s -= TICK;
                    if *s <= 0.0 {
                        let v: Vec<usize> = (0..self.petak.len()).filter(|&t| letak(self.petak.get(t)) && self.petak[t].isi.as_ref().is_some_and(amis)).collect();
                        if !v.is_empty() {
                            let t = v[fastrand::usize(0..v.len())];
                            if let Some(j) = self.cari(sini, |u| self.sebelah(u).contains(&t)) { k.jalan = j; k.mau = Kmau::Datang(t); }
                            else { k.mau = Kmau::Kabur; }
                        } else if fastrand::f32() < 0.3 { k.mau = Kmau::Kabur; }
                        else {
                            let v: Vec<usize> = (0..self.petak.len()).filter(|&t| self.petak[t].c == '.').collect();
                            let t = v[fastrand::usize(0..v.len())];
                            k.jalan = self.cari(sini, |u| u == t).unwrap_or_default();
                            k.mau = Kmau::Duduk(1.5 + fastrand::f32() * 2.0);
                        }
                    }
                }
                Kmau::Datang(t) => {
                    if self.petak[t].isi.as_ref().is_some_and(amis) {
                        if let Some(Bahan(b)) = self.petak[t].isi.take() { k.bawa = Some(b); bc(e, "kucing", json!({"apa": "curi", "b": b, "u": t})); ubah = true; }
                        k.mau = Kmau::Kabur;
                    } else { k.mau = Kmau::Duduk(0.5); }
                }
                Kmau::Kabur => {
                    if sini == pintu { self.kucing_lagi = 15.0 + fastrand::f32() * 12.0; return true; }
                    k.jalan = self.cari(sini, |u| u == pintu).unwrap_or_else(|| vec![(pintu % self.w, pintu / self.w)]);
                }
            }
        }
        let laju = if matches!(k.mau, Kmau::Kabur) { 4.6 } else { 2.2 };
        melangkah(&mut k.x, &mut k.z, &mut k.a, &mut k.jalan, laju * TICK);
        self.kucing = Some(k);
        ubah
    }

    // ---------- bot ----------
    fn bot_main(&mut self, i: usize, e: &mut Evs) -> bool {
        let lv = if self.ps[i].bot { self.level as usize - 1 } else { 0 };
        let (laju, jeda) = ([2.7, 3.5, 4.3][lv], [0.75, 0.38, 0.14][lv]);
        // jangan berdiri di rel atau jembatan saat ada peringatan
        let sini = self.di(self.ps[i].x, self.ps[i].z).unwrap_or(0);
        if matches!(self.petak[sini].c, '|' | '=') && !self.aman(sini) && self.ps[i].jalan.is_empty() {
            if let Some(u) = self.sebelah(sini).into_iter().find(|&u| injak(self.petak[u].c)) { self.ps[i].jalan = vec![(u % self.w, u / self.w)]; }
            self.ps[i].tugas = None;
        }
        if let Some(t) = self.ps[i].kerja {
            // jangan terus memotong kalau ada api dan alat pemadamnya menganggur
            if self.petak[t].api <= 0.0 || self.ps[i].bawa == Some(Apar) {
                if self.ps[i].bawa == Some(Apar) { self.menghadap(i, t); }
                return false;
            }
            self.ps[i].kerja = None;
        }
        self.ps[i].pikir -= TICK;
        if self.ps[i].pikir <= 0.0 && self.ps[i].jalan.is_empty() || self.ps[i].tugas.is_some_and(|g| !self.masih(i, g)) {
            let g = self.rencana(i);
            self.ps[i].tugas = g;
            self.ps[i].pikir = 0.3;
            self.ps[i].jalan.clear();
            if let Some(g) = g { self.ps[i].jalan = self.rute(i, g).unwrap_or_default(); }
        }
        // langkah berikutnya jadi tidak aman (jembatan atau kereta): tunggu di tempat
        if let Some(&(x, z)) = self.ps[i].jalan.first() {
            let t = z * self.w + x;
            if !self.aman(t) && !matches!(self.petak[sini].c, '|' | '=') {
                self.ps[i].macet += TICK;
                if self.ps[i].macet > 0.5 { self.ps[i].jalan.clear(); self.ps[i].tugas = None; self.ps[i].macet = 0.0; }
                return false;
            }
            let p = &mut self.ps[i];
            melangkah(&mut p.x, &mut p.z, &mut p.a, &mut p.jalan, laju * TICK);
            if !p.jalan.is_empty() { return false; }
            p.pikir = jeda * (0.7 + fastrand::f32() * 0.6);
            return false;
        }
        let Some(g) = self.ps[i].tugas else { return false };
        if !self.sampai(i, g) { if self.ps[i].pikir <= 0.05 { self.ps[i].tugas = None; } return false; }
        if let Ke::Petak(t) = g.ke { self.menghadap(i, t); }
        if self.ps[i].pikir > 0.06 { return false; }
        self.ps[i].tugas = None;
        self.ps[i].pikir = jeda * (0.5 + fastrand::f32() * 0.5);
        match g {
            Tugas { ke: Ke::Petak(t), kerja: true } => { self.ps[i].kerja = Some(t); true }
            Tugas { ke: Ke::Petak(t), .. } => self.sentuh(i, t, e),
            Tugas { ke: Ke::Lantai(id), .. } => self.pungut(i, id, e),
        }
    }
    fn menghadap(&mut self, i: usize, t: usize) { let (x, z) = self.pusat(t); let p = &mut self.ps[i]; p.a = (x - p.x).atan2(z - p.z); }
    fn sampai(&self, i: usize, g: Tugas) -> bool {
        let (x, z) = match g.ke { Ke::Petak(t) => self.pusat(t), Ke::Lantai(id) => match self.lantai.iter().find(|l| l.id == id) { Some(l) => (l.x, l.z), None => return false } };
        let batas = if self.ps[i].bawa == Some(Apar) && g.kerja { 2.3 } else { 1.3 };
        (self.ps[i].x - x).hypot(self.ps[i].z - z) < batas
    }
    fn rute(&self, i: usize, g: Tugas) -> Option<Vec<(usize, usize)>> {
        let dari = self.di(self.ps[i].x, self.ps[i].z)?;
        match g.ke {
            Ke::Petak(t) => self.cari(dari, |u| injak(self.petak[u].c) && self.sebelah(u).contains(&t)).or_else(|| (g.kerja && self.ps[i].bawa == Some(Apar)).then(|| self.cari(dari, |u| { let (a, b) = (self.pusat(u), self.pusat(t)); (a.0 - b.0).hypot(a.1 - b.1) < 2.2 }))?),
            Ke::Lantai(id) => { let l = self.lantai.iter().find(|l| l.id == id)?; let t = self.di(l.x, l.z)?; self.cari(dari, |u| u == t || self.sebelah(u).contains(&t)) }
        }
    }
    /// tugas ini masih masuk akal selagi berjalan ke sana?
    fn masih(&self, i: usize, g: Tugas) -> bool {
        let Ke::Petak(t) = g.ke else { let Ke::Lantai(id) = g.ke else { return false }; return self.lantai.iter().any(|l| l.id == id) };
        let p = &self.petak[t];
        if p.api > 0.0 { return self.ps[i].bawa == Some(Apar); }
        match (&self.ps[i].bawa, p.c) {
            (None, '-' | 'F') => p.isi.is_some(),
            (None, 'T') => p.isi.is_some() && (!g.kerja || !self.ps.iter().enumerate().any(|(j, q)| j != i && q.kerja == Some(t))),
            (None, 'K' | 'W' | 'B') => p.prog >= 0.7,
            (None, 'P' | 'D') => p.n > 0,
            (Some(Bahan(b)), 'T' | 'K' | 'W' | 'B') => p.isi.is_none() && (p.c == 'T' && potong(b).is_some() || masak(b, p.c).is_some()),
            (Some(Bahan(b)), '-' | 'F') => match &p.isi { None => true, Some(Piring(v)) => self.muat(v, b), _ => false },
            (Some(Piring(v)), '-' | 'F') => match &p.isi { None => true, Some(Bahan(b)) => self.muat(v, b), _ => false },
            (Some(Apar), _) => !g.kerja,
            _ => true,
        }
    }
    fn pungut(&mut self, i: usize, id: u32, e: &mut Evs) -> bool {
        let Some(k) = self.lantai.iter().position(|l| l.id == id) else { return false };
        if self.ps[i].bawa.is_some() || (self.lantai[k].x - self.ps[i].x).hypot(self.lantai[k].z - self.ps[i].z) > JANGKAU { return false; }
        self.ps[i].bawa = Some(self.lantai.remove(k).b);
        bc(e, "b", json!({"b": "ambil", "id": self.ps[i].id}));
        true
    }

    /// Kebutuhan semua pesanan teratas, lalu pekerjaan paling berguna untuk koki `i`. Hanya memakai yang terlihat di dapur.
    fn rencana(&self, i: usize) -> Option<Tugas> {
        let n = self.ps.len();
        let dari = self.di(self.ps[i].x, self.ps[i].z)?;
        // jarak berjalan dari koki ini ke setiap petak lantai
        let mut jauh = vec![u32::MAX; self.petak.len()];
        let mut q = VecDeque::from([dari]);
        jauh[dari] = 0;
        while let Some(t) = q.pop_front() { for u in self.sebelah(t) { if jauh[u] == u32::MAX && self.aman(u) { jauh[u] = jauh[t] + 1; q.push_back(u); } } }
        let jt = |t: usize| self.sebelah(t).into_iter().filter(|&u| injak(self.petak[u].c)).map(|u| jauh[u]).min().unwrap_or(u32::MAX);
        let jl = |id: u32| self.lantai.iter().find(|l| l.id == id).and_then(|l| self.di(l.x, l.z)).map_or(u32::MAX, |t| jauh[t]);
        let jk = |k: Ke| match k { Ke::Petak(t) => jt(t), Ke::Lantai(id) => jl(id) };
        let dituju = |k: Ke, kerja: bool| self.ps.iter().enumerate().any(|(j, p)| j != i && p.tugas == Some(Tugas { ke: k, kerja }));
        let ditempati = |t: usize| self.ps.iter().enumerate().any(|(j, p)| j != i && p.bawa.is_some() && p.tugas.is_some_and(|g| g.ke == Ke::Petak(t)));
        let dekat = |v: Vec<usize>| v.into_iter().filter(|&t| jt(t) < u32::MAX).min_by_key(|&t| jt(t));
        let petak = |f: &dyn Fn(usize, &Petak) -> bool| -> Vec<usize> { (0..self.petak.len()).filter(|&t| self.petak[t].api <= 0.0 && f(t, &self.petak[t])).collect() };
        let ke = |t: usize| Some(Tugas { ke: Ke::Petak(t), kerja: false });
        let kerja = |t: usize| Some(Tugas { ke: Ke::Petak(t), kerja: true });
        let bawa = self.ps[i].bawa.as_ref();
        let meja = || dekat(petak(&|t, p| letak(Some(p)) && p.isi.is_none() && !ditempati(t)));

        // ----- api didahulukan -----
        let api: Vec<usize> = (0..self.petak.len()).filter(|&t| self.petak[t].api > 0.0 && (jt(t) < u32::MAX || bawa == Some(&Apar))).collect();
        if bawa == Some(&Apar) {
            if let Some(&t) = api.iter().min_by_key(|&&t| { let (x, z) = self.pusat(t); ((x - self.ps[i].x).hypot(z - self.ps[i].z) * 10.0) as u32 }) { return kerja(t); }
            return dekat(petak(&|_, p| p.c == 'F' && p.isi.is_none())).or_else(meja).and_then(ke);
        }
        if !api.is_empty() && !self.ps.iter().enumerate().any(|(j, p)| j != i && (p.bawa == Some(Apar) || p.tugas.is_some_and(|g| self.adalah_apar(g.ke)))) {
            if bawa.is_some() { if let Some(t) = meja() { return ke(t); } }
            else if let Some(t) = dekat(petak(&|_, p| p.isi == Some(Apar))) { return ke(t); }
            else if let Some(l) = self.lantai.iter().find(|l| l.b == Apar && jl(l.id) < u32::MAX) { return Some(Tugas { ke: Ke::Lantai(l.id), kerja: false }); }
        }

        // ----- apa saja yang ada di dapur -----
        #[derive(Clone, Copy, PartialEq)]
        enum Di { Ke(Ke), Tangan(usize), Niat }
        let mut ada: Vec<(B, Di, bool)> = vec![]; // (bahan, letak, siap diambil)
        let mut piring: Vec<(Vec<B>, Di)> = vec![];
        for (t, p) in self.petak.iter().enumerate() {
            if p.api > 0.0 { continue; }
            match &p.isi {
                Some(Bahan(b)) => match p.hasil { Some(h) => if p.prog < 2.0 { ada.push((h, Di::Ke(Ke::Petak(t)), p.prog >= 1.0)) }, None => ada.push((b, Di::Ke(Ke::Petak(t)), true)) },
                Some(Piring(v)) => piring.push((v.clone(), Di::Ke(Ke::Petak(t)))),
                _ => {}
            }
        }
        for l in &self.lantai { match &l.b { Bahan(b) => ada.push((b, Di::Ke(Ke::Lantai(l.id)), true)), Piring(v) => piring.push((v.clone(), Di::Ke(Ke::Lantai(l.id)))), _ => {} } }
        for (j, p) in self.ps.iter().enumerate() {
            match &p.bawa { Some(Bahan(b)) => ada.push((b, Di::Tangan(j), true)), Some(Piring(v)) => piring.push((v.clone(), Di::Tangan(j))), _ => {} }
            if j != i && p.bawa.is_none() { if let Some(Tugas { ke: Ke::Petak(t), kerja: false }) = p.tugas { if let Some(b) = self.petak[t].buah { ada.push((b, Di::Niat, false)); } } }
        }
        for t in &self.terbang { ada.push((t.b, Di::Niat, false)); }

        // ----- pasangkan dengan pesanan teratas -----
        struct Butuh { f: B, b: B, di: Option<Di>, siap: bool, pesanan: usize }
        let mut butuh: Vec<Butuh> = vec![];
        let mut wadah: Vec<Option<(Vec<B>, Di)>> = vec![];
        let atas = self.pesanan.len().min(1 + n);
        let mut sisa: Vec<Vec<B>> = vec![];
        // piring yang paling penuh dipasangkan lebih dulu, ke pesanan terlama yang cocok
        piring.sort_by_key(|p| std::cmp::Reverse(p.0.len()));
        let mut pakai = vec![None; atas];
        for (k, (v, _)) in piring.iter().enumerate() {
            let o = (0..atas).find(|&o| pakai[o].is_none() && { let mut r = MENU[self.pesanan[o].m].2.to_vec(); v.iter().all(|x| r.iter().position(|y| y == x).map(|k| r.remove(k)).is_some()) });
            if let Some(o) = o { pakai[o] = Some(k); }
        }
        for o in 0..atas {
            let mut r = MENU[self.pesanan[o].m].2.to_vec();
            if let Some(k) = pakai[o] { for x in &piring[k].0 { if let Some(y) = r.iter().position(|y| y == x) { r.remove(y); } } }
            wadah.push(pakai[o].map(|k| piring[k].clone()));
            sisa.push(r);
        }
        for (o, r) in sisa.iter().enumerate() {
            for &f in r {
                // dari tahap paling jadi ke bahan mentahnya
                let (mut b, mut dapat) = (f, None);
                loop {
                    if let Some(k) = ada.iter().enumerate().filter(|(_, a)| a.0 == b).max_by_key(|(_, a)| (a.2, a.1 == Di::Tangan(i))).map(|(k, _)| k) { dapat = Some(ada.remove(k)); break; }
                    match asal(b) { Some((a, _)) => b = a, None => break }
                }
                butuh.push(Butuh { f, b, di: dapat.map(|d| d.1), siap: dapat.is_some_and(|d| d.2), pesanan: o });
            }
        }
        // petak tujuan untuk langkah berikut dari bahan `b` menuju `f`
        let langkah = |b: B, f: B| -> Option<char> { let mut x = f; loop { let (a, c) = asal(x)?; if a == b { return Some(c); } x = a; } };

        match bawa {
            Some(Kotor(_)) => dekat(petak(&|_, p| p.c == 'C')).and_then(ke),
            Some(Piring(v)) => {
                let o = (0..atas).find(|&o| matches!(&wadah[o], Some((_, Di::Tangan(j))) if *j == i));
                if let Some(o) = o {
                    if sisa[o].is_empty() { return dekat(petak(&|_, p| p.c == 'S')).and_then(ke).or_else(|| meja().filter(|_| false).and_then(ke)); }
                    let mut siap: Vec<Ke> = butuh.iter().filter(|b| b.pesanan == o && b.b == b.f && b.siap).filter_map(|b| match b.di { Some(Di::Ke(k @ Ke::Petak(_))) => Some(k), _ => None }).collect();
                    siap.retain(|&k| jk(k) < u32::MAX);
                    if let Some(k) = siap.into_iter().min_by_key(|&k| jk(k)) { return Some(Tugas { ke: k, kerja: false }); }
                    // sebentar lagi matang: tunggu di dekatnya
                    if butuh.iter().any(|b| b.pesanan == o && b.b == b.f && matches!(b.di, Some(Di::Ke(Ke::Petak(t))) if { let p = &self.petak[t]; p.hasil.is_some() && (1.0 - p.prog) * p.lama < 1.6 })) { return None; }
                }
                if let Some(t) = meja() { return ke(t); }
                if !v.is_empty() && o.is_none() { return dekat(petak(&|_, p| p.c == 'X')).and_then(ke); }
                if v.is_empty() { return dekat(petak(&|_, p| p.c == 'P')).and_then(ke); }
                None
            }
            Some(Bahan(b)) => {
                let b = *b;
                let buang = || dekat(petak(&|_, p| p.c == 'X')).and_then(ke);
                if b == "gosong" { return buang(); }
                if let Some(k) = butuh.iter().find(|k| k.di == Some(Di::Tangan(i))) {
                    if k.f == b {
                        if let Some((_, Di::Ke(Ke::Petak(t)))) = &wadah[k.pesanan] { if jt(*t) < u32::MAX { return ke(*t); } }
                    } else if let Some(c) = langkah(b, k.f) {
                        if let Some(t) = dekat(petak(&|t, p| p.c == c && p.isi.is_none() && !ditempati(t))) { return ke(t); }
                    }
                    return meja().and_then(ke);
                }
                // tidak dibutuhkan sekarang: simpan kalau mejanya masih longgar
                if petak(&|_, p| letak(Some(p)) && p.isi.is_none()).len() > 4 { meja().and_then(ke) } else { buang() }
            }
            Some(Apar) => None,
            None => {
                let mut calon: Vec<(f32, Tugas)> = vec![];
                let mut usul = |nilai: f32, k: Ke, kerja: bool| {
                    let j = jk(k);
                    if j == u32::MAX || dituju(k, kerja) { return; }
                    calon.push((nilai - j as f32 * 1.1, Tugas { ke: k, kerja }));
                };
                for (t, p) in self.petak.iter().enumerate() {
                    if p.api > 0.0 { continue; }
                    if p.hasil.is_some() && p.prog >= 2.0 { usul(70.0, Ke::Petak(t), false); } // bersihkan yang gosong
                    if p.hasil.is_some() && p.prog >= 1.45 && p.prog < 2.0 { usul(92.0, Ke::Petak(t), false); } // selamatkan sebelum gosong
                    if p.c == 'C' && p.n > 0 && !self.ps.iter().any(|q| q.kerja == Some(t)) { usul(if self.petak.iter().filter(|p| p.c == 'P').map(|p| p.n).sum::<u32>() < 2 { 66.0 } else { 34.0 }, Ke::Petak(t), true); }
                    if p.c == 'D' && p.n > 0 && !self.ps.iter().any(|q| matches!(q.bawa, Some(Kotor(_)))) { usul(if self.petak.iter().filter(|p| p.c == 'P').map(|p| p.n).sum::<u32>() < 2 { 62.0 } else { 28.0 } + p.n as f32 * 2.0, Ke::Petak(t), false); }
                }
                let bersih = petak(&|_, p| p.c == 'P' && p.n > 0);
                for o in 0..atas {
                    let u = 10.0 * (1.0 - o as f32 / atas as f32);
                    match &wadah[o] {
                        Some((_, Di::Ke(k))) => {
                            if sisa[o].is_empty() { usul(90.0 + u, *k, false); }
                            else if butuh.iter().any(|b| b.pesanan == o && b.f == b.b && b.siap && matches!(b.di, Some(Di::Ke(k)) if jk(k) < u32::MAX)) { usul(74.0 + u, *k, false); }
                        }
                        None if butuh.iter().any(|b| b.pesanan == o && b.f == b.b && b.siap) => { for &t in &bersih { usul(72.0 + u, Ke::Petak(t), false); } }
                        _ => {}
                    }
                }
                for b in &butuh {
                    let u = 10.0 * (1.0 - b.pesanan as f32 / atas as f32);
                    match b.di {
                        None => { for t in petak(&|_, p| p.buah == Some(b.b)) {
                            // jangan mengambil bahan kalau alat berikutnya penuh semua
                            let c = langkah(b.b, b.f);
                            let longgar = c.is_none_or(|c| self.petak.iter().enumerate().any(|(t, p)| p.c == c && p.isi.is_none() && !ditempati(t)));
                            usul(if longgar { 50.0 } else { 18.0 } + u + b.f.len() as f32 * 0.01 + lama(b.b, b.f) * 0.8, Ke::Petak(t), false);
                        } }
                        Some(Di::Ke(k)) if b.b != b.f => {
                            let Some(c) = langkah(b.b, b.f) else { continue };
                            if let Ke::Petak(t) = k {
                                if self.petak[t].hasil.is_some() && self.petak[t].prog < 1.0 { continue; } // masih dimasak
                                if c == 'T' && self.petak[t].c == 'T' { if !self.ps.iter().any(|q| q.kerja == Some(t)) { usul(64.0 + u, k, true); } continue; }
                            }
                            if self.petak.iter().enumerate().any(|(t, p)| p.c == c && p.isi.is_none() && p.api <= 0.0 && !ditempati(t) && jt(t) < u32::MAX) { usul(60.0 + u, k, false); }
                        }
                        // sudah jadi di talenan atau lantai dan piringnya menunggu di meja
                        Some(Di::Ke(k)) if b.siap => { if matches!(&wadah[b.pesanan], Some((_, Di::Ke(w @ Ke::Petak(_)))) if jk(*w) < u32::MAX) { usul(56.0 + u, k, false); } else if matches!(k, Ke::Petak(t) if self.petak[t].c == 'T') { usul(40.0 + u, k, false); } }
                        _ => {}
                    }
                }
                // talenan yang terisi bahan tak terpakai dikosongkan
                for a in &ada { if let Di::Ke(k @ Ke::Petak(t)) = a.1 { if self.petak[t].c == 'T' { usul(24.0, k, false); } } if let Di::Ke(k @ Ke::Lantai(_)) = a.1 { usul(8.0, k, false); } }
                for p in piring { if let Di::Ke(k @ Ke::Lantai(_)) = p.1 { usul(58.0, k, false); } }
                calon.into_iter().max_by(|a, b| a.0.total_cmp(&b.0)).map(|c| c.1)
            }
        }
    }
    fn adalah_apar(&self, k: Ke) -> bool { match k { Ke::Petak(t) => self.petak[t].isi == Some(Apar), Ke::Lantai(id) => self.lantai.iter().any(|l| l.id == id && l.b == Apar) } }

    /// kunci "t" dan "k" sudah dipakai amplopnya (lihat `ev`): jam = j, petak = u, kucing = c
    fn jepret(&self, e: &mut Evs) {
        let mut v = json!({"j": (self.jam * 1000.0) as u64, "p": self.ps.iter().map(|p| json!([p.id, r2(p.x), r2(p.z), r2(p.a), p.kerja.is_some() as u8 | (p.lari as u8) << 1 | ((p.jatuh > 0.0) as u8) << 2])).collect::<Vec<_>>()});
        if let Some(k) = &self.kucing { v["c"] = json!([r2(k.x), r2(k.z), r2(k.a), k.bawa]); }
        bc(e, "d", v);
    }
}

/// kira-kira berapa langkah kerja untuk satu isian piring
fn biaya(b: &str) -> f32 { asal(b).map_or(0.0, |(a, c)| if c == 'T' { 1.0 } else { 1.3 } + biaya(a)).max(0.6) }
/// detik yang dibutuhkan dari `b` sampai jadi `f`: yang lama dimulai dulu
fn lama(b: &str, f: &str) -> f32 {
    let (mut x, mut s) = (f, 0.0);
    while x != b { let Some((a, c)) = asal(x) else { break }; s += if c == 'T' { POTONG } else { masak(a, c).map_or(0.0, |m| m.1) }; x = a; }
    s
}
fn melangkah(x: &mut f32, z: &mut f32, a: &mut f32, jalan: &mut Vec<(usize, usize)>, mut sisa: f32) {
    while sisa > 0.0 {
        let Some(&(tx, tz)) = jalan.first() else { return };
        let (dx, dz) = (tx as f32 - *x, tz as f32 - *z);
        let d = dx.hypot(dz);
        if d > 0.01 { *a = dx.atan2(dz); }
        if d <= sisa { *x = tx as f32; *z = tz as f32; sisa -= d; jalan.remove(0); } else { *x += dx / d * sisa; *z += dz / d * sisa; return; }
    }
}
fn r2(v: f32) -> f64 { (v as f64 * 100.0).round() / 100.0 }
fn jb(b: &Benda) -> Value { match b { Bahan(b) => json!(b), Piring(v) => json!({"p": v}), Kotor(n) => json!({"k": n}), Apar => json!({"a": 1}) } }

impl Game for Dapur {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from && !p.bot) else { return false };
        let f = |k: &str| a[k].as_f64().filter(|x| x.is_finite()).map(|x| x as f32);
        if a["a"] == "koki" {
            let k = num(a, "k", 0, 0, KOKI - 1);
            if self.ps[i].rupa == k { return false; }
            self.ps[i].rupa = k;
            return true;
        }
        if self.ph != Ph::Main || self.ps[i].jatuh > 0.0 { return false; }
        // tiap aksi boleh membawa letak terbaru, supaya petak yang disentuh dinilai dari tempat yang sama dengan yang dilihat pemain
        if let (Some(x), Some(z)) = (f("x"), f("z")) {
            let p = &self.ps[i];
            let boleh = 1.2 + (self.jam - p.tiba).clamp(0.0, 0.4) * 13.0;
            let t = self.di(x, z);
            if (x - p.x).hypot(z - p.z) > boleh || t.is_none_or(|t| !Self::lantai_padat(self.petak[t].c) && self.petak[t].c != ' ') {
                to(e, from, "balik", json!({"x": r2(p.x), "z": r2(p.z)}));
                return false;
            }
            let p = &mut self.ps[i];
            (p.x, p.z, p.tiba) = (x, z, self.jam);
            if let Some(r) = f("r") { p.a = r; }
            p.lari = a["l"] == 1;
        }
        let petak = a["p"].as_u64().map(|t| t as usize).filter(|&t| t < self.petak.len() && { let (x, z) = self.pusat(t); (x - self.ps[i].x).hypot(z - self.ps[i].z) <= JANGKAU });
        match a["a"].as_str() {
            Some("ambil") => {
                self.ps[i].kerja = None;
                if let Some(t) = petak { return self.sentuh(i, t, e); }
                if let Some(id) = a["n"].as_u64() { return self.pungut(i, id as u32, e); }
                // menaruh di lantai di depannya
                let Some(b) = self.ps[i].bawa.take() else { return false };
                let p = &self.ps[i];
                let (x, z) = (p.x + p.a.sin() * 0.55, p.z + p.a.cos() * 0.55);
                let (x, z) = if self.di(x, z).is_some_and(|t| Self::lantai_padat(self.petak[t].c) && !self.jurang(t)) { (x, z) } else { (p.x, p.z) };
                self.letakkan(x, z, b);
                bc(e, "b", json!({"b": "taruh", "id": from}));
                true
            }
            Some("kerja") => {
                if self.ps[i].bawa == Some(Apar) { self.ps[i].kerja = Some(petak.unwrap_or(0)); return true; }
                let Some(t) = petak else { return false };
                let p = &self.petak[t];
                let bisa = self.ps[i].bawa.is_none() && p.api <= 0.0 && match p.c { 'T' => matches!(&p.isi, Some(Bahan(b)) if potong(b).is_some()), 'C' => p.n > 0, _ => false };
                if bisa { self.ps[i].kerja = Some(t); }
                bisa
            }
            Some("henti") => self.ps[i].kerja.take().is_some(),
            Some("lempar") => { let r = f("r").unwrap_or(self.ps[i].a); self.lempar(i, r, e) }
            Some("sapa") => { bc(e, "sapa", json!({"id": from, "n": num(a, "n", 0, 0, 5)})); false }
            _ => false,
        }
    }
    fn tick(&mut self, e: &mut Evs) { self.on_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool {
        let Some(t) = self.berikut else { return false };
        let kini = Instant::now();
        let (mut jadwal, mut ubah) = (t, false);
        for _ in 0..4 {
            ubah |= self.satu(e);
            jadwal += Duration::from_millis(50);
            if self.berikut.is_none() { return true; }
            if jadwal > kini { break; }
        }
        self.jepret(e);
        if jadwal < kini { jadwal = kini + Duration::from_millis(50); }
        self.berikut = Some(jadwal);
        ubah
    }
    fn deadline(&self) -> Option<Instant> { self.berikut }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(p) = self.ps.iter_mut().find(|p| p.id == id) { p.on = on; p.tugas = None; p.jalan.clear(); p.kerja = None; p.tiba = self.jam - 1.5; }
    }
    fn sync(&self, viewer: u32) -> Vec<Value> {
        self.ps.iter().filter(|p| p.id == viewer).map(|p| ev("balik", json!({"x": r2(p.x), "z": r2(p.z)}))).collect()
    }
    fn view(&self, _viewer: u32) -> Value {
        let ms = |s: f32| (s.max(0.0) * 1000.0) as u64;
        let sel: Vec<Value> = self.petak.iter().enumerate().filter_map(|(t, p)| {
            let mut v = json!({"t": t});
            let o = v.as_object_mut().unwrap();
            if let Some(b) = &p.isi { o.insert("b".into(), jb(b)); }
            if let Some(h) = p.hasil { o.insert("h".into(), json!(h)); o.insert("g".into(), json!(r2(p.prog))); o.insert("d".into(), json!(p.lama)); }
            else if p.prog > 0.0 { o.insert("g".into(), json!(r2(p.prog))); }
            if p.n > 0 || p.c == 'P' { o.insert("n".into(), json!(p.n)); }
            if p.api > 0.0 { o.insert("f".into(), json!(1)); }
            (o.len() > 1).then_some(v)
        }).collect();
        let rata = self.hasil.len().max(1) as i64;
        let a = &self.d.acara;
        let pemain: Vec<Value> = self.ps.iter().map(|p| {
            let j = &p.jasa;
            let jasa = json!({"potong": j.potong, "masak": j.masak, "saji": j.saji, "cuci": j.cuci, "padam": j.padam, "usir": j.usir, "jatuh": j.jatuh});
            json!({"id": p.id, "name": p.nama, "bot": p.bot, "on": p.on, "koki": p.rupa, "bawa": p.bawa.as_ref().map(jb), "kerja": p.kerja, "jatuh": p.jatuh > 0.0, "x": r2(p.x), "z": r2(p.z), "jasa": jasa})
        }).collect();
        json!({
            "phase": match self.ph { Ph::Siap => "siap", Ph::Main => "main", Ph::Rekap => "rekap", Ph::Usai => "over" },
            "left_ms": ms(self.sisa), "total_ms": ms(self.lama), "jam_ms": ms(self.jam), "ronde": self.ronde + 1, "ronde_total": self.urut.len(),
            "dapur": {"id": self.d.id, "nama": self.d.nama, "sulit": self.d.sulit, "tips": self.d.tips, "peta": self.d.peta, "acara": {"k": a.k, "p": a.p, "m": a.m.min(1e6), "d": a.d, "w": a.w}},
            "menu": self.d.menu.iter().map(|m| { let x = MENU.iter().find(|x| x.0 == *m).unwrap(); json!({"id": x.0, "nama": x.1, "isi": x.2, "harga": x.3}) }).collect::<Vec<_>>(),
            "pesanan": self.pesanan.iter().map(|p| json!({"no": p.no, "m": MENU[p.m].0, "sisa": ms(p.sisa), "total": ms(p.total)})).collect::<Vec<_>>(),
            "uang": self.uang, "kombo": self.kombo, "batas": self.batas, "disaji": self.disaji, "lewat": self.lewat, "total": self.total, "hasil": self.hasil,
            "sel": sel, "lantai": self.lantai.iter().map(|l| json!({"id": l.id, "x": r2(l.x), "z": r2(l.z), "b": jb(&l.b)})).collect::<Vec<_>>(),
            "sasaran": self.sasaran, "bintang": self.hasil.iter().filter_map(|h| h["bintang"].as_i64()).sum::<i64>(), "rata": self.total / rata,
            "winners": if self.ph == Ph::Usai { self.ps.iter().map(|p| p.id).collect::<Vec<_>>() } else { vec![] },
            "players": pemain,
        })
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| json!({"scores": self.ps.iter().map(|p| json!([p.id, self.total])).collect::<Vec<_>>()}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn buat(n: u32, dapur: &str, s: Value) -> Dapur { let mut s = s; s["dapur"] = json!(dapur); if s["ronde"].is_null() { s["ronde"] = json!("1"); } Dapur::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s) }
    fn bot(n: u32, dapur: &str, lv: u8, s: Value) -> Dapur { let mut s = s; s["bot_ids"] = json!((1..=n).collect::<Vec<_>>()); s["bot_level"] = json!(lv); buat(n, dapur, s) }
    fn sampai_usai(g: &mut Dapur) -> Evs { let mut e = vec![]; for _ in 0..200_000 { if g.ph == Ph::Usai { return e; } g.satu(&mut e); } panic!("tidak selesai") }
    fn piring(g: &Dapur) -> u32 {
        let b = |b: &Benda| match b { Piring(_) => 1, Kotor(n) => *n, _ => 0 };
        g.petak.iter().map(|p| p.isi.as_ref().map_or(0, b) + if matches!(p.c, 'P' | 'D' | 'C') { p.n } else { 0 }).sum::<u32>() + g.ps.iter().filter_map(|p| p.bawa.as_ref()).map(b).sum::<u32>() + g.lantai.iter().map(|l| b(&l.b)).sum::<u32>() + g.kembali.len() as u32
    }

    /// tiap denah utuh: semua alat dan bahan untuk menunya ada dan terjangkau dari semua tempat mulai
    #[test]
    fn denah_lengkap() {
        for d in DAPUR {
            let g = buat(6, d.id, json!({}));
            assert!(d.peta.iter().all(|r| r.chars().count() == g.w), "{}", d.id);
            assert!(g.mulai.iter().all(|m| *m != (0.0, 0.0)), "{} kurang tempat mulai", d.id);
            let jangkau = |t: usize| (0..6).all(|i| { let (x, z) = g.tempat(i); g.cari(g.di(x, z).unwrap(), |u| injak(g.petak[u].c) && g.sebelah(u).contains(&t)).is_some() });
            for (t, p) in g.petak.iter().enumerate() {
                assert!(p.c != 'o' || p.buah.is_some(), "{}: kotak tak dikenal", d.id);
                if !matches!(p.c, '-' | '#' | 'o' | '.' | ' ' | '=' | '|' | '<' | '>') { assert!(jangkau(t), "{}: {} di {:?} tak terjangkau", d.id, p.c, g.pusat(t)); }
            }
            let ada = |c: char| g.petak.iter().any(|p| p.c == c);
            for c in ['P', 'S', 'X', 'F'] { assert!(ada(c), "{} tanpa {c}", d.id); }
            assert_eq!(ada('D'), ada('C'), "{}", d.id);
            for m in d.menu {
                for b in MENU.iter().find(|x| x.0 == *m).expect(m).2 {
                    let mut x = *b;
                    while let Some((a, c)) = asal(x) { assert!(ada(c), "{}: {m} butuh {c}", d.id); x = a; }
                    assert!(g.petak.iter().enumerate().any(|(t, p)| p.buah == Some(x) && jangkau(t)), "{}: {m} butuh {x}", d.id);
                }
            }
        }
    }

    /// bot memasak dan menyajikan di semua dapur, dengan jumlah piring yang tetap
    #[test]
    fn bot_memasak_di_semua_dapur() {
        std::thread::scope(|s| for d in DAPUR { s.spawn(move || for n in [1, 2, 4, 6] {
            let mut g = bot(n, d.id, 3, json!({}));
            let awal = piring(&g);
            let mut e = vec![];
            while g.ph != Ph::Usai { g.satu(&mut e); if g.ph == Ph::Main { assert_eq!(piring(&g), awal, "{} {n}", d.id); } }
            let paling = match (d.sulit, n) { (4.., 1 | 2) => 0, (4.., _) => 2, (_, 1) => 1, _ => 1 + n }; // dapur tersulit memang bukan untuk tim kecil
            assert!(g.disaji >= paling, "{} {n} koki: cuma {} tersaji, {} lewat, Rp{} batas {:?}", d.id, g.disaji, g.lewat, g.uang, g.batas);
        }); });
    }
    /// angka untuk menyetel bintang dan kesulitan: cargo test -- --ignored ukur_dapur --nocapture
    #[test]
    #[ignore]
    fn jejak_dapur() {
        // D dapur, N koki, L tingkat bot; M = cari permainan yang tersajinya paling banyak segitu (bot macet)
        let env = |k: &str, d: &str| std::env::var(k).unwrap_or(d.into());
        let (d, n, lv, m) = (env("D", "tenda"), env("N", "2").parse().unwrap(), env("L", "2").parse().unwrap(), env("M", "999").parse::<u32>().unwrap());
        for _ in 0..200 {
            let mut g = bot(n, &d, lv, json!({}));
            let (mut e, mut o) = (vec![], String::new());
            while g.ph != Ph::Usai {
                let dulu: Vec<_> = g.ps.iter().map(|p| p.tugas).collect();
                g.satu(&mut e);
                for (i, p) in g.ps.iter().enumerate() { if p.tugas != dulu[i] { if let Some(t) = p.tugas { o += &format!("{:6.1} k{i} {:?} di({:.0},{:.0}) -> {} bawa {:?}\n", g.jam, g.pesanan.iter().map(|p| MENU[p.m].0).collect::<Vec<_>>(), p.x, p.z, match t.ke { Ke::Petak(t) => format!("{} {:?} {:?} {:?}", g.petak[t].c, g.pusat(t), g.petak[t].buah, g.petak[t].isi), k => format!("{k:?}") } + if t.kerja { " KERJA" } else { "" }, p.bawa); } } }
                for x in e.drain(..) { if ["saji", "pergi", "api", "salah"].contains(&x.msg["k"].as_str().unwrap()) { o += &format!("   {}\n", x.msg); } }
            }
            if g.disaji > m { continue; }
            println!("{o}");
            for (t, p) in g.petak.iter().enumerate() { if p.isi.is_some() || p.n > 0 { println!("{} {:?} {:?} {:?} n{}", p.c, g.pusat(t), p.isi, p.hasil, p.n); } }
            for p in &g.ps { println!("({:.1},{:.1}) bawa {:?} tugas {:?}", p.x, p.z, p.bawa, p.tugas); }
            return;
        }
    }
    #[test]
    #[ignore]
    fn ukur_dapur() {
        for d in DAPUR {
            let mut s = format!("{:11}", d.id);
            for n in [1, 2, 3, 4, 6] { for lv in [1, 2, 3] {
                let (mut u, mut b, mut l, mut k) = (0.0, [0; 3], 0, 0);
                for _ in 0..8 { let mut g = bot(n, d.id, lv, json!({})); sampai_usai(&mut g); u += g.uang as f32 / g.batas[2] as f32 / 8.0; for (k, x) in b.iter_mut().enumerate() { *x += (g.uang >= g.batas[k]) as u32; } l += g.lewat; k += g.disaji; }
                s += &format!(" | {n}k{lv} {u:.2} {}{}{} {k}/{l}", b[0].min(9), b[1].min(9), b[2].min(9));
            } }
            println!("{s}");
        }
    }

    /// satu pesanan dikerjakan tangan demi tangan lewat aksi pemain
    #[test]
    fn memasak_sampai_saji() {
        let mut g = buat(1, "tenda", json!({}));
        let mut e = vec![];
        while g.ph == Ph::Siap { g.satu(&mut e); }
        g.satu(&mut e);
        g.pesanan = vec![Pesanan { no: 1, m: MENU.iter().position(|m| m.0 == "nasi_ayam").unwrap(), sisa: 99.0, total: 99.0 }];
        g.berikut_pesan = 999.0;
        let c = |g: &Dapur, f: &dyn Fn(&Petak) -> bool| g.petak.iter().position(f).unwrap();
        let ke = |g: &mut Dapur, t: usize, a: &str| {
            let u = g.sebelah(t).into_iter().find(|&u| injak(g.petak[u].c)).unwrap();
            let (x, z) = g.pusat(u);
            (g.ps[0].x, g.ps[0].z) = (x, z);
            g.action(1, false, &json!({"a": a, "x": x, "z": z, "p": t}), &mut vec![])
        };
        let tunggu = |g: &mut Dapur, d: f32| for _ in 0..(d / TICK) as usize { g.satu(&mut vec![]); };
        let (beras, ayam, panci, wajan, talenan, rak, saji, meja) = (c(&g, &|p| p.buah == Some("beras")), c(&g, &|p| p.buah == Some("ayam")), c(&g, &|p| p.c == 'K'), c(&g, &|p| p.c == 'W'), c(&g, &|p| p.c == 'T'), c(&g, &|p| p.c == 'P'), c(&g, &|p| p.c == 'S'), c(&g, &|p| p.c == '-' && p.isi.is_none()));
        let _ = meja;
        assert!(ke(&mut g, beras, "ambil") && !ke(&mut g, wajan, "ambil") && ke(&mut g, panci, "ambil"), "beras hanya untuk panci");
        assert!(ke(&mut g, ayam, "ambil") && !ke(&mut g, wajan, "ambil") && ke(&mut g, talenan, "ambil") && ke(&mut g, talenan, "kerja"), "ayam dipotong dulu");
        tunggu(&mut g, 2.5);
        assert_eq!(g.petak[talenan].isi, Some(Bahan("ayam_p")));
        assert!(ke(&mut g, talenan, "ambil") && ke(&mut g, wajan, "ambil") && !ke(&mut g, wajan, "ambil"), "belum matang");
        tunggu(&mut g, 8.2);
        assert!(ke(&mut g, rak, "ambil") && ke(&mut g, wajan, "ambil") && !ke(&mut g, saji, "ambil") && ke(&mut g, panci, "ambil"), "{:?}", g.ps[0].bawa);
        assert_eq!(g.ps[0].bawa, Some(Piring(vec!["ayam_g", "nasi"])));
        assert!(ke(&mut g, saji, "ambil") && g.uang >= 16 && g.pesanan.is_empty() && g.ps[0].bawa.is_none());
    }

    #[test]
    fn gosong_api_lalu_padam() {
        let mut g = buat(1, "kapal", json!({}));
        let mut e = vec![];
        while g.ph == Ph::Siap { g.satu(&mut e); }
        let w = g.petak.iter().position(|p| p.c == 'W').unwrap();
        assert!(g.taruh_bahan(w, "telur") && !g.taruh_bahan(w, "telur"));
        for _ in 0..(20.0 / TICK) as usize { g.satu(&mut e); }
        assert!(g.petak[w].api > 0.0 && e.iter().any(|x| x.msg["k"] == "matang"));
        for _ in 0..(40.0 / TICK) as usize { g.satu(&mut e); }
        let menyala = g.petak.iter().filter(|p| p.api > 0.0).count();
        assert!((2..=7).contains(&menyala), "api merambat: {menyala}");
        g.ps[0].bawa = Some(Apar);
        for _ in 0..40 { let Some(t) = g.petak.iter().position(|p| p.api > 0.0) else { break }; let (x, z) = g.pusat(t); let p = &mut g.ps[0]; (p.x, p.z, p.a, p.kerja) = (x, 1.0_f32.max(z - 1.0), 0.0, Some(t)); p.a = (x - p.x).atan2(z - p.z); for _ in 0..30 { g.satu(&mut e); } }
        assert!(g.petak.iter().all(|p| p.api <= 0.0) && g.ps[0].jasa.padam > 0);
    }

    #[test]
    fn lempar_jatuh_dan_aksi_aneh() {
        let mut g = buat(2, "terapung", json!({}));
        let mut e = vec![];
        while g.ph == Ph::Siap { g.satu(&mut e); }
        // melempar menyeberangi air ke tangan kawan
        (g.ps[0].x, g.ps[0].z, g.ps[0].bawa) = (6.0, 3.0, Some(Bahan("telur")));
        (g.ps[1].x, g.ps[1].z) = (9.0, 3.0);
        assert!(g.action(1, false, &json!({"a": "lempar", "r": std::f32::consts::FRAC_PI_2}), &mut e));
        for _ in 0..12 { g.satu(&mut e); }
        assert!(g.ps[1].bawa == Some(Bahan("telur")) && g.ps[0].bawa.is_none(), "{:?}", g.ps[1].bawa);
        // masuk air: bawaan hilang, lalu muncul lagi di tempat mulai
        g.ps[1].bawa = Some(Piring(vec!["tahu_g"]));
        let d = g.petak.iter().position(|p| p.c == 'D').unwrap();
        g.action(2, false, &json!({"a": "g", "x": 7.0, "z": 3.0}), &mut e);
        g.satu(&mut e);
        g.action(2, false, &json!({"a": "g", "x": 7.0, "z": 3.0}), &mut e);
        g.ps[1].x = 7.0; g.satu(&mut e);
        assert!(g.ps[1].jatuh > 0.0 && g.ps[1].bawa.is_none() && g.petak[d].n == 1);
        for _ in 0..50 { g.satu(&mut e); }
        assert!(g.ps[1].jatuh == 0.0 && (g.ps[1].x, g.ps[1].z) == g.tempat(1));
        // teleport, menembus meja, petak jauh, angka aneh
        let (x, z) = (g.ps[0].x, g.ps[0].z);
        for a in [json!({"a": "g", "x": 13.0, "z": 7.0}), json!({"a": "g", "x": 0.0, "z": 0.0}), json!({"a": "g", "x": 1e30, "z": -5.0}), json!({"a": "ambil", "p": 9999}), json!({"a": "ambil", "p": 14}), json!({"a": "kerja", "p": null}), json!({"a": "lempar", "r": "x"}), json!({"a": "koki", "k": -4}), json!({"a": 5}), json!(null)] { g.action(1, false, &a, &mut e); }
        assert!((g.ps[0].x, g.ps[0].z) == (x, z) && g.ps[0].bawa.is_none());
        assert!(!g.action(99, false, &json!({"a": "ambil"}), &mut e));
    }

    /// tiga dapur berturut-turut, makin sulit, lalu selesai dengan nilai yang sama untuk semua
    #[test]
    fn beberapa_ronde() {
        let mut g = bot(3, "kawah", 3, json!({"ronde": "3", "waktu": 60}));
        assert!(g.urut.len() == 3 && DAPUR[g.urut[0]].id == "kawah" && g.urut.iter().collect::<HashSet<_>>().len() == 3);
        sampai_usai(&mut g);
        assert!(g.hasil.len() == 3 && g.total == g.hasil.iter().map(|h| h["uang"].as_i64().unwrap()).sum::<i64>());
        let r = g.result().unwrap();
        assert!(r["scores"].as_array().unwrap().iter().all(|s| s[1] == json!(g.total)));
    }
}
