//! "Tarkam": sepak bola antarkampung. Tiap orang memegang satu klub (lebih dari dua orang = turnamen gugur atau liga, semua laga satu ronde
//! berjalan bersamaan), atau beberapa orang berbagi satu klub. Permainannya sendiri ada di `tarkam_fisika.rs`, yang juga dijalankan browser
//! lewat wasm: klien mengirim masukan bernomor per tick, tiap jepretan memuat nomor terakhir yang sudah dipakai, dan klien mengulang sisanya.
use super::tarkam_fisika::{self as f, Ev as Fe, Laga, KLUB, LAPANGAN};
use super::*;
use std::collections::{HashMap, HashSet, VecDeque};

const TICK_US: u64 = 16_667;
const LAMA_PILIH: u64 = 35_000;
const LAMA_JEDA: u64 = 12_000;
const USAI_LAGA: f32 = 4.5; // papan skor akhir tampil dulu sebelum ronde ditutup
const TIAP: u32 = 3; // jepretan tiap sekian tick

#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Pilih, Main, Jeda, Usai }
#[derive(Clone, Copy, PartialEq, Debug)]
enum Mode { Satu, Gugur, Liga, Bareng }

struct Pem { id: u32, nama: String, bot: bool, on: bool, siap: bool, antre: VecDeque<(u64, f32, f32, u8)>, ack: u64, sela: usize, lihat: u32, akhir: (f32, f32, u8) }
/// satu klub di kejuaraan; `orang` = pemain yang memegangnya (kosong: dijalankan otak saja)
struct Peserta { nama: String, klub: usize, orang: Vec<usize>, main: u32, menang: u32, seri: u32, kalah: u32, gol: u32, masuk: u32 }
struct Tanding {
    a: usize, b: usize, label: String, w: Laga, slot: Vec<usize>, kabar: Vec<Value>,
    gol: Vec<Value>, tembak: [u32; 2], kuasa: [f32; 2], usai: f32,
}
struct Catatan { a: usize, b: usize, skor: [u8; 2], adu: [u8; 2], label: String }

pub struct Tarkam {
    ps: Vec<Pem>, pe: Vec<Peserta>, mode: Mode, level: usize, per: usize, paruh: f32, wasit: bool, pilih_lap: Option<usize>, lap: usize, lap_dulu: Vec<usize>,
    ph: Ph, ronde: usize, total: usize, urut: Vec<usize>, laga: Vec<Tanding>, riwayat: Vec<Vec<Catatan>>, tonton: HashMap<u32, usize>,
    hitung: u32, berikut: Option<Instant>,
}

impl Tarkam {
    pub fn new(ps: Vec<P>, s: &Value) -> Tarkam {
        let bots: HashSet<u64> = s["bot_ids"].as_array().into_iter().flatten().filter_map(Value::as_u64).collect();
        let pilih = |k: &str| s[k].as_str().map(String::from).unwrap_or_else(|| s[k].as_u64().map(|x| x.to_string()).unwrap_or_default());
        let n = ps.len(); let tim = teams(s, n); let keroyok = pilih("teams") == "1" && n > 1;
        let ps: Vec<Pem> = ps.into_iter().map(|p| Pem { id: p.id, bot: bots.contains(&(p.id as u64)), nama: p.name, on: true, siap: false, antre: VecDeque::new(), ack: 0, sela: usize::MAX, lihat: 0, akhir: (0.0, 0.0, 0) }).collect();
        let mut acak: Vec<usize> = (0..KLUB.len()).collect(); fastrand::shuffle(&mut acak);
        let baru = |nama: String, orang: Vec<usize>, k: usize| Peserta { nama, klub: acak[k % acak.len()], orang, main: 0, menang: 0, seri: 0, kalah: 0, gol: 0, masuk: 0 };
        let mut pe: Vec<Peserta> = vec![];
        let orang = |v: Vec<usize>| v.into_iter().filter(|&i| !ps[i].bot).collect::<Vec<_>>();
        let mode = if tim == 2 {
            for t in 0..2 { pe.push(baru(format!("Tim {}", if t == 0 { "A" } else { "B" }), orang((0..n).filter(|i| i % 2 == t).collect()), t)); }
            Mode::Bareng
        } else if keroyok {
            pe.push(baru("Kalian".into(), orang((0..n).collect()), 0)); pe.push(baru("Komputer".into(), vec![], 1));
            Mode::Bareng
        } else {
            for (i, p) in ps.iter().enumerate() { pe.push(baru(p.nama.clone(), if p.bot { vec![] } else { vec![i] }, i)); }
            let liga = pilih("format") == "liga" && n > 2;
            // bagan gugur harus 2, 4, atau 8 peserta: sisanya diisi klub komputer
            if !liga { while !pe.len().is_power_of_two() || pe.len() < 2 { let k = pe.len(); pe.push(baru(format!("Komputer {}", k - n + 1), vec![], k)); } }
            if liga { Mode::Liga } else if pe.len() > 2 { Mode::Gugur } else { Mode::Satu }
        };
        let m = pe.len(); let mut urut: Vec<usize> = (0..m).collect();
        // klub komputer tambahan disebar supaya tidak saling bertemu di laga pertama selama masih ada orang
        if mode == Mode::Gugur { fastrand::shuffle(&mut urut); urut.sort_by_key(|&i| pe[i].orang.is_empty()); let (a, b) = urut.split_at(m / 2); urut = a.iter().zip(b).flat_map(|(x, y)| [*x, *y]).collect(); }
        let menit = pilih("menit").parse().unwrap_or(4u32).clamp(1, 12);
        let mut g = Tarkam {
            ps, pe, mode, level: s["bot_level"].as_u64().unwrap_or(2).clamp(1, 3) as usize - 1, per: match pilih("per").as_str() { "5" => 5, "11" => 11, _ => 7 }, paruh: menit as f32 * 30.0, wasit: pilih("wasit") != "0",
            pilih_lap: LAPANGAN.iter().position(|l| l.id == pilih("lapangan")), lap: 0, lap_dulu: vec![], ph: Ph::Pilih, ronde: 0,
            total: match mode { Mode::Liga => if m % 2 == 0 { m - 1 } else { m }, Mode::Gugur => m.trailing_zeros() as usize, _ => 1 },
            urut, laga: vec![], riwayat: vec![], tonton: HashMap::new(), hitung: 0, berikut: after(LAMA_PILIH),
        };
        g.lap = g.undi_lap();
        if g.ps.iter().all(|p| p.bot) { g.ronde_baru(); }
        g
    }
    fn undi_lap(&mut self) -> usize {
        let l = self.pilih_lap.unwrap_or_else(|| {
            if self.lap_dulu.len() >= LAPANGAN.len() { self.lap_dulu.clear(); }
            let v: Vec<usize> = (0..LAPANGAN.len()).filter(|l| !self.lap_dulu.contains(l)).collect(); v[fastrand::usize(0..v.len())]
        });
        self.lap_dulu.push(l); l
    }
    fn komputer(&self, p: usize) -> bool { self.pe[p].orang.iter().all(|&i| !self.ps[i].on) }
    /// pasangan ronde berikutnya: (peserta, peserta, nama laga)
    fn pasangan(&self) -> Vec<(usize, usize, String)> {
        let n = self.pe.len(); let r = self.ronde;
        match self.mode {
            Mode::Liga => {
                // metode lingkaran: peserta pertama diam, lainnya berputar; jumlah ganjil berarti satu libur
                let m = n + n % 2; let di = |k: usize| if k == 0 { 0 } else { (k - 1 + r) % (m - 1) + 1 };
                (0..m / 2).map(|k| (di(k), di(m - 1 - k))).filter(|&(a, b)| a < n && b < n).map(|(a, b)| if r % 2 == 1 { (b, a, format!("Pekan {}", r + 1)) } else { (a, b, format!("Pekan {}", r + 1)) }).collect()
            }
            Mode::Gugur => {
                let g = n >> r;
                (0..n / 2).map(|k| {
                    let s = k * 2 / g * g;
                    let label = match (s, g) { (0, 2) => "Final".into(), (0, 4) => "Semifinal".into(), (0, _) => "Perempat final".into(), (_, 2) => format!("Perebutan tempat {}", s + 1), _ => format!("Penentuan tempat {}-{}", s + 1, s + g) };
                    (self.urut[k * 2], self.urut[k * 2 + 1], label)
                }).collect()
            }
            _ => vec![(0, 1, if self.mode == Mode::Satu { "Laga tunggal".into() } else { "Main bareng".into() })],
        }
    }
    fn ronde_baru(&mut self) {
        let wajib = self.mode != Mode::Liga;
        self.laga = self.pasangan().into_iter().map(|(a, b, label)| {
            let (mut slot, mut orang) = (vec![], vec![]);
            for (t, p) in [(0u8, a), (1, b)] { for &i in &self.pe[p].orang { slot.push(i); orang.push(t); } }
            // kawan satu tim orang minimal setara tingkat sedang; klub komputer memakai tingkat bot
            let lv = [a, b].map(|p| if self.pe[p].orang.is_empty() { self.level } else { self.level.max(1) } as u8);
            let lv = if !self.pe[a].orang.is_empty() && !self.pe[b].orang.is_empty() { [1, 1] } else { lv };
            let w = Laga::baru(self.lap, self.per, fastrand::u32(1..1 << 30), self.paruh, [f::klub(self.pe[a].klub), f::klub(self.pe[b].klub)], lv, &orang, wajib, self.wasit);
            Tanding { a, b, label, w, slot, kabar: vec![], gol: vec![], tembak: [0; 2], kuasa: [0.0; 2], usai: 0.0 }
        }).collect();
        for p in &mut self.ps { p.antre.clear(); p.akhir = (0.0, 0.0, 0); p.ack = 0; }
        self.tonton.clear();
        self.ph = Ph::Main; self.berikut = Some(Instant::now() + Duration::from_micros(TICK_US));
    }
    fn laganya(&self, id: u32) -> Option<(usize, usize)> { self.laga.iter().enumerate().find_map(|(m, l)| l.slot.iter().position(|&i| self.ps[i].id == id).map(|s| (m, s))) }
    fn dilihat(&self, id: u32) -> usize { self.tonton.get(&id).copied().or_else(|| self.laganya(id).map(|x| x.0)).unwrap_or(0).min(self.laga.len().saturating_sub(1)) }

    fn ambil_masukan(p: &mut Pem) -> (f32, f32, u8) {
        // antrean kecil meredam kiriman yang tidak teratur; kalau 2,5 detik selalu bersisa, satu sampel dilewati supaya tidak makin tertinggal
        p.sela = p.sela.min(p.antre.len()); p.lihat += 1;
        let mut lompat = p.antre.len() > 12;
        if p.lihat >= 150 { lompat |= p.sela >= 4; p.sela = usize::MAX; p.lihat = 0; }
        while p.antre.len() > 24 { p.antre.pop_front(); }
        if lompat { if let Some(x) = p.antre.pop_front() { p.ack = x.0; if x.3 != p.akhir.2 { p.antre.push_front(x); } } } // tekanan tombol jangan sampai hilang
        if let Some((n, x, z, t)) = p.antre.pop_front() { p.ack = n; p.akhir = (x, z, t); }
        p.akhir
    }
    fn langkah_laga(&mut self, m: usize) -> bool {
        let l = &mut self.laga[m];
        for (s, &i) in l.slot.iter().enumerate() {
            let p = &mut self.ps[i];
            if p.on { let (x, z, b) = Self::ambil_masukan(p); l.w.masukan(s, x, z, b); } else { p.antre.clear(); l.w.masukan(s, 0.0, 0.0, f::TIDUR); }
        }
        let (fase, adu) = (l.w.fase, l.w.adu_ke);
        l.w.langkah();
        if l.w.fase == f::F_MAIN { let q = if l.w.pegang >= 0 { l.w.pegang } else { l.w.pem }; if q >= 0 { l.kuasa[q as usize / self.per] += f::TICK; } }
        let mut ubah = fase != l.w.fase && matches!(l.w.fase, f::F_TAMAT | f::F_JEDA | f::F_GOL) || adu != l.w.adu_ke;
        for &(k, i, j, kuat) in &l.w.ev {
            if k == Fe::Tendang && j % 10 == f::TEMBAK as i32 && l.w.adu == 0 { l.tembak[(i as usize / self.per).min(1)] += 1; }
            if k == Fe::Gol { ubah = true; l.gol.push(json!({"menit": (l.w.jam / self.paruh * 45.0).ceil().max(1.0) as u32, "siapa": i, "tim": j, "bunuh": kuat > 0.5, "oleh": l.w.k.iter().position(|q| q.kend == i).map(|s| self.ps[l.slot[s]].id)})); }
            if k == Fe::Sentuh && j == 1 { continue; } // sentuhan menggiring diramal klien sendiri
            l.kabar.push(json!([k as u8, i, j, (kuat * 100.0).round() as i32]));
        }
        if l.w.fase == f::F_TAMAT { l.usai += f::TICK; }
        ubah
    }
    fn satu(&mut self, e: &mut Evs) -> bool {
        let mut ubah = false;
        let hidup = |l: &Tanding| l.w.fase != f::F_TAMAT;
        let orang: Vec<bool> = self.laga.iter().map(|l| l.slot.iter().any(|&i| self.ps[i].on)).collect();
        let ada_orang = self.laga.iter().zip(&orang).any(|(l, o)| *o && hidup(l));
        for m in 0..self.laga.len() {
            // kalau tinggal laga antarkomputer, jalannya dipercepat supaya tidak ada yang menunggu
            let kali = if !orang[m] && !ada_orang { 12 } else { 1 };
            for _ in 0..kali { if hidup(&self.laga[m]) || self.laga[m].usai < USAI_LAGA { ubah |= self.langkah_laga(m); } }
        }
        self.hitung += 1;
        if self.hitung % TIAP == 0 { self.jepret(e); }
        if self.laga.iter().all(|l| l.usai >= USAI_LAGA) { self.tutup_ronde(); return true; }
        ubah
    }
    fn jepret(&mut self, e: &mut Evs) {
        let mut siapa: Vec<u32> = self.ps.iter().filter(|p| !p.bot && p.on).map(|p| p.id).collect();
        siapa.extend(self.tonton.keys().filter(|id| !self.ps.iter().any(|p| p.id == **id)));
        let lihat: Vec<(u32, usize)> = siapa.into_iter().map(|id| (id, self.dilihat(id))).collect();
        let mut v = vec![];
        for m in 0..self.laga.len() {
            let l = &mut self.laga[m]; let kabar = std::mem::take(&mut l.kabar);
            if !lihat.iter().any(|x| x.1 == m) { continue; }
            l.w.simpan(&mut v);
            let mut j = json!({"m": m, "r": self.ronde, "s": v.iter().map(|x| *x as i32).collect::<Vec<_>>(), "a": l.slot.iter().map(|&i| self.ps[i].ack).collect::<Vec<_>>()});
            if !kabar.is_empty() { j["e"] = json!(kabar); }
            for &(id, n) in &lihat { if n == m { to(e, id, "s", j.clone()); } }
        }
    }
    fn tutup_ronde(&mut self) {
        let mut catat = vec![];
        for l in std::mem::take(&mut self.laga) {
            let s = l.w.skor; let j = l.w.juara();
            for (p, kita, mereka, t) in [(l.a, s[0], s[1], 0), (l.b, s[1], s[0], 1)] {
                let q = &mut self.pe[p]; q.main += 1; q.gol += kita as u32; q.masuk += mereka as u32;
                match j { Some(x) if x == t => q.menang += 1, Some(_) => q.kalah += 1, None => q.seri += 1 }
            }
            catat.push((j, Catatan { a: l.a, b: l.b, skor: s, adu: l.w.adu_gol, label: l.label }));
        }
        match self.mode {
            Mode::Gugur => {
                // di tiap kelompok, para pemenang naik ke separuh atas
                let g = self.pe.len() >> self.ronde; let mut baru = vec![];
                for k in catat.chunks(g / 2) { for menang in [true, false] { for (j, c) in k { let a = *j != Some(1); baru.push(if a == menang { c.a } else { c.b }); } } }
                self.urut = baru;
            }
            Mode::Liga => { let pe = &self.pe; self.urut.sort_by_key(|&i| { let p = &pe[i]; std::cmp::Reverse((p.menang * 3 + p.seri, p.gol as i32 - p.masuk as i32, p.gol)) }); }
            _ => if catat[0].0 == Some(1) { self.urut = vec![1, 0]; },
        }
        self.riwayat.push(catat.into_iter().map(|x| x.1).collect());
        self.ronde += 1; for p in &mut self.ps { p.siap = false; }
        if self.ronde >= self.total { self.ph = Ph::Usai; self.berikut = None; } else { self.ph = Ph::Jeda; self.lap = self.undi_lap(); self.berikut = after(LAMA_JEDA); }
    }
    fn semua_siap(&self) -> bool { self.ps.iter().any(|p| p.siap) && self.ps.iter().all(|p| p.bot || !p.on || p.siap) }
    fn nilai(&self, i: usize) -> i64 {
        let Some(p) = self.pe.iter().position(|q| q.orang.contains(&i)).or((self.mode != Mode::Bareng).then_some(i)) else { return if i % 2 == self.urut[0] { 1 } else { 0 } };
        let di = self.urut.iter().position(|&x| x == p).unwrap_or(0);
        if self.mode == Mode::Liga { let n = |p: usize| (self.pe[p].menang * 3 + self.pe[p].seri) as i64 * 10_000 + (self.pe[p].gol as i64 - self.pe[p].masuk as i64) * 100 + self.pe[p].gol as i64; return (self.urut.iter().filter(|&&q| n(q) < n(p)).count()) as i64; }
        (self.pe.len() - 1 - di) as i64
    }
}

impl Game for Tarkam {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let i = self.ps.iter().position(|p| p.id == from && !p.bot);
        match (a["a"].as_str(), i) {
            // {a:"g", n: nomor sampel pertama, p: [arah x, arah z, tombol, ...]}
            (Some("g"), Some(i)) => {
                let n = a["n"].as_u64().unwrap_or(0);
                let v: Vec<f32> = a["p"].as_array().into_iter().flatten().take(24).map(|x| x.as_f64().unwrap_or(0.0).clamp(-1.0, 1.0e3) as f32).collect();
                for (k, c) in v.chunks_exact(3).enumerate() { self.ps[i].antre.push_back((n.saturating_add(k as u64), c[0].min(1.0), c[1].min(1.0), c[2].max(0.0) as u8 & 63)); }
                while self.ps[i].antre.len() > 60 { self.ps[i].antre.pop_front(); }
                false
            }
            (Some("k"), Some(i)) if self.ph == Ph::Pilih => {
                let Some(k) = a["n"].as_u64().map(|k| k as usize).filter(|k| *k < KLUB.len()) else { return false };
                let Some(p) = self.pe.iter().position(|q| q.orang.contains(&i)) else { return false };
                if self.pe[p].klub == k { return false; }
                if let Some(q) = self.pe.iter().position(|q| q.klub == k) { if !self.pe[q].orang.is_empty() { return false; } self.pe[q].klub = self.pe[p].klub; } // klub komputer mengalah
                self.pe[p].klub = k; true
            }
            (Some("s"), Some(i)) if matches!(self.ph, Ph::Pilih | Ph::Jeda) => {
                self.ps[i].siap = a["on"].as_bool().unwrap_or(true);
                if self.semua_siap() { self.berikut = Some(Instant::now()); }
                true
            }
            // pilih laga yang ditonton; penonton dari luar juga mendaftar lewat sini
            (Some("t"), _) if self.ph == Ph::Main => {
                let m = (a["n"].as_u64().unwrap_or(0) as usize).min(self.laga.len() - 1);
                if let Some((n, _)) = self.laganya(from) { if self.laga[n].w.fase != f::F_TAMAT { self.tonton.remove(&from); return false; } }
                if self.tonton.len() > 40 && !self.tonton.contains_key(&from) { return false; }
                self.tonton.insert(from, m) != Some(m)
            }
            _ => false,
        }
    }
    fn tick(&mut self, e: &mut Evs) { self.on_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool {
        let Some(t) = self.berikut else { return false };
        if matches!(self.ph, Ph::Pilih | Ph::Jeda) { self.ronde_baru(); return true; }
        let kini = Instant::now(); let (mut jadwal, mut ubah) = (t, false);
        for _ in 0..6 {
            ubah |= self.satu(e);
            jadwal += Duration::from_micros(TICK_US);
            if self.ph != Ph::Main { return true; }
            if jadwal > kini { break; }
        }
        if jadwal < kini { jadwal = kini + Duration::from_micros(TICK_US); }
        self.berikut = Some(jadwal);
        ubah
    }
    fn deadline(&self) -> Option<Instant> { self.berikut }

    fn view(&self, viewer: u32) -> Value {
        let over = self.ph == Ph::Usai;
        let m = self.dilihat(viewer);
        let atas = (0..self.ps.len()).map(|i| self.nilai(i)).max().unwrap_or(0);
        json!({
            "phase": match self.ph { Ph::Pilih => "pilih", Ph::Main => "main", Ph::Jeda => "jeda", Ph::Usai => "over" },
            "left_ms": if matches!(self.ph, Ph::Pilih | Ph::Jeda) { left(self.berikut) } else { 0 },
            "mode": match self.mode { Mode::Satu => "satu", Mode::Gugur => "gugur", Mode::Liga => "liga", Mode::Bareng => "bareng" },
            "per": self.per, "paruh": self.paruh, "wasit": self.wasit, "lap": self.lap, "ronde": self.ronde, "total": self.total, "urut": self.urut,
            "peserta": self.pe.iter().enumerate().map(|(k, p)| json!({"nama": p.nama, "klub": p.klub, "orang": p.orang.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(), "komputer": self.komputer(k), "main": p.main, "menang": p.menang, "seri": p.seri, "kalah": p.kalah, "gol": p.gol, "masuk": p.masuk})).collect::<Vec<_>>(),
            "depan": if self.ph == Ph::Jeda || self.ph == Ph::Pilih { json!(self.pasangan().iter().map(|x| json!([x.0, x.1, x.2])).collect::<Vec<_>>()) } else { json!([]) },
            "laga": self.laga.iter().map(|l| json!({"a": l.a, "b": l.b, "label": l.label, "benih": l.w.benih, "level": l.w.level, "orang": l.slot.iter().zip(&l.w.k).map(|(&i, k)| json!([self.ps[i].id, k.tim])).collect::<Vec<_>>(),
                "skor": l.w.skor, "adu": l.w.adu_gol, "tamat": l.w.fase == f::F_TAMAT, "juara": if l.w.fase == f::F_TAMAT { l.w.juara() } else { None }, "gol": l.gol, "tembak": l.tembak, "kuasa": [l.kuasa[0].round(), l.kuasa[1].round()]})).collect::<Vec<_>>(),
            "riwayat": self.riwayat.iter().map(|r| r.iter().map(|c| json!({"a": c.a, "b": c.b, "skor": c.skor, "adu": c.adu, "label": c.label})).collect::<Vec<_>>()).collect::<Vec<_>>(),
            "tonton": m, "wajib": self.mode != Mode::Liga,
            "winners": if over { self.ps.iter().enumerate().filter(|(i, _)| self.nilai(*i) == atas).map(|(_, p)| p.id).collect() } else { vec![] },
            "players": self.ps.iter().map(|p| json!({"id": p.id, "name": p.nama, "bot": p.bot, "on": p.on, "siap": p.siap})).collect::<Vec<_>>(),
        })
    }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(p) = self.ps.iter_mut().find(|p| p.id == id) { p.on = on; p.antre.clear(); p.akhir = (0.0, 0.0, 0); }
        if !on { self.tonton.remove(&id); if matches!(self.ph, Ph::Pilih | Ph::Jeda) && self.semua_siap() { self.berikut = Some(Instant::now()); } }
    }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| json!({"scores": self.ps.iter().enumerate().map(|(i, p)| json!([p.id, self.nilai(i)])).collect::<Vec<_>>()}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn buat(n: u32, bot: u32, mut s: Value) -> Tarkam { s["bot_ids"] = json!((n - bot + 1..=n).collect::<Vec<_>>()); if s["menit"].is_null() { s["menit"] = json!("1"); } if s["per"].is_null() { s["per"] = json!("5"); } Tarkam::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s) }
    /// mainkan satu ronde penuh tanpa menunggu jam dinding
    fn ronde(g: &mut Tarkam) { if matches!(g.ph, Ph::Pilih | Ph::Jeda) { g.on_tick(&mut vec![]); } assert_eq!(g.ph, Ph::Main); let mut n = 0; while g.ph == Ph::Main { g.satu(&mut vec![]); n += 1; assert!(n < 60 * 1200, "laga macet: {:?}", g.laga.iter().map(|l| (l.w.fase, l.w.mati, l.w.ft, l.w.adu_ke)).collect::<Vec<_>>()); } }

    #[test]
    fn turnamen_gugur_sampai_juara() {
        for n in [1, 2, 3, 4, 5, 8] {
            let mut g = buat(n, 0, json!({}));
            let m = (n as usize).max(2).next_power_of_two();
            assert!(g.pe.len() == m && g.total == m.trailing_zeros() as usize && g.ph == Ph::Pilih);
            if m > 2 { for (a, b, _) in g.pasangan() { assert!(n as usize * 2 <= m || !g.pe[a].orang.is_empty() || !g.pe[b].orang.is_empty(), "dua klub komputer bertemu padahal masih ada orang"); } }
            let mut kata = vec![];
            while g.ph != Ph::Usai { kata = g.pasangan().into_iter().map(|x| x.2).collect(); let v = g.view(1); assert!(v["depan"].as_array().unwrap().len() == m / 2); ronde(&mut g); }
            if m == 8 { assert_eq!(kata, ["Final", "Perebutan tempat 3", "Perebutan tempat 5", "Perebutan tempat 7"]); }
            let juara = g.urut[0]; assert_eq!(g.pe[juara].menang as usize, g.total, "juara memenangkan semua laganya");
            let mut u = g.urut.clone(); u.sort(); assert_eq!(u, (0..m).collect::<Vec<_>>());
            let r = g.result().unwrap(); assert_eq!(r["scores"].as_array().unwrap().len(), n as usize); assert!(!g.view(1)["winners"].as_array().unwrap().is_empty());
        }
    }
    #[test]
    fn liga_semua_bertemu_sekali() {
        for n in [3u32, 4, 5, 6] {
            let mut g = buat(n, 1, json!({"format": "liga"})); let mut temu = vec![];
            while g.ph != Ph::Usai { for (a, b, _) in g.pasangan() { temu.push((a.min(b), a.max(b))); } ronde(&mut g); }
            temu.sort(); let semua = temu.len(); temu.dedup(); assert!(semua == temu.len() && semua == (n * (n - 1) / 2) as usize, "{n}: {temu:?}");
            let p = |i: usize| g.pe[i].menang * 3 + g.pe[i].seri; assert!(g.urut.windows(2).all(|w| p(w[0]) >= p(w[1])));
        }
    }
    #[test]
    fn main_bareng_dan_lawan_komputer() {
        let mut g = buat(6, 0, json!({"teams": "2"})); assert!(g.mode == Mode::Bareng && g.pe[0].orang.len() == 3);
        g.on_tick(&mut vec![]); let v = g.view(1); assert_eq!(v["laga"][0]["orang"].as_array().unwrap().len(), 6);
        for _ in 0..600 { g.satu(&mut vec![]); } let k: HashSet<i32> = g.laga[0].w.k.iter().map(|k| k.kend).collect(); assert!(k.len() >= 5, "tiap orang memegang pemain yang berbeda: {k:?}");
        // semuanya putus: pemainnya dijalankan otak dan laga tetap selesai
        for id in 1..=6 { g.online(id, false); } ronde(&mut g); let s = g.result().unwrap(); let t: Vec<i64> = s["scores"].as_array().unwrap().iter().map(|x| x[1].as_i64().unwrap()).collect(); assert!(t.iter().filter(|x| **x == 1).count() == 3);
        let g = buat(3, 0, json!({"teams": "1"})); assert!(g.pe.len() == 2 && g.pe[0].orang.len() == 3 && g.pe[1].orang.is_empty());
        let mut g = buat(4, 2, json!({"teams": "2"})); ronde(&mut g); assert_eq!(g.result().unwrap()["scores"].as_array().unwrap().iter().filter(|x| x[1] == 1).count(), 2, "bot ikut menang bersama timnya");
    }
    #[test]
    fn pilih_klub_dan_siap() {
        let mut g = buat(3, 1, json!({})); let e = &mut vec![];
        let (k1, k2, k3) = (g.pe[0].klub, g.pe[1].klub, g.pe[2].klub);
        assert!(!g.action(1, false, &json!({"a": "k", "n": k2}), e), "sudah dipegang orang lain"); assert!(!g.action(1, false, &json!({"a": "k", "n": 99}), e)); assert!(!g.action(3, false, &json!({"a": "k", "n": k1}), e), "bot tidak bisa diperintah");
        assert!(g.action(1, false, &json!({"a": "k", "n": k3}), e) && g.pe[0].klub == k3 && g.pe[2].klub == k1);
        g.action(1, false, &json!({"a": "s"}), e); assert!(left(g.berikut) > 5000); g.action(2, false, &json!({"a": "s"}), e); assert!(left(g.berikut) == 0);
        assert!(g.on_tick(e) && g.ph == Ph::Main);
    }
    #[test]
    fn jepretan_ke_penontonnya_saja() {
        let mut g = buat(4, 0, json!({})); g.on_tick(&mut vec![]); let mut e = vec![];
        for _ in 0..6 { g.satu(&mut e); }
        for id in 1..=4 { let m = g.laganya(id).unwrap().0; let v: Vec<_> = e.iter().filter(|x| x.to == Some(id)).collect(); assert!(v.len() == 2 && v.iter().all(|x| x.msg["m"] == json!(m))); }
        assert!(e.iter().all(|x| x.to.is_some()) && e[0].msg.to_string().len() < 1800, "{}", e[0].msg.to_string().len());
        g.action(77, false, &json!({"a": "t", "n": 1}), &mut e); let mut e = vec![]; for _ in 0..3 { g.satu(&mut e); } assert!(e.iter().any(|x| x.to == Some(77) && x.msg["m"] == 1));
        assert!(!g.action(1, false, &json!({"a": "t", "n": 1 - g.laganya(1).unwrap().0}), &mut e) && g.dilihat(1) == g.laganya(1).unwrap().0, "yang masih bermain tidak bisa pindah");
    }
    #[test]
    fn masukan_rusak_dan_menumpuk() {
        let mut g = buat(2, 0, json!({})); g.on_tick(&mut vec![]);
        for a in [json!({"a": "g", "n": 5, "p": ["x", null, 9999, 1, 2]}), json!({"a": "g", "p": {}}), json!({"a": "k"}), json!({"a": 1}), json!([])] { assert!(!g.action(1, false, &a, &mut vec![])); }
        for k in 0..40 { g.action(1, false, &json!({"a": "g", "n": 100 + 3 * k, "p": [1.0, 0.0, 1, 1.0, 0.0, 1, 1.0, 0.0, 1]}), &mut vec![]); }
        for _ in 0..60 { g.satu(&mut vec![]); }
        let p = g.ps.iter().find(|p| p.id == 1).unwrap(); assert!(p.antre.len() <= 2 && p.ack == 219, "{} {}", p.antre.len(), p.ack);
    }
    #[test]
    #[ignore] // ukur: bagian kemenangan tiap klub, 1.00 = persis seimbang
    fn ukur_klub() {
        let h: Vec<_> = (0..3u32).map(|w| std::thread::spawn(move || { let mut a = [[0.0f32; 3]; 16];
            for k in 0..1200u32 { let (p, q) = ((k % 16) as usize, ((k / 16 * 5 + k * 3 + 1 + w) % 16) as usize); if p == q { continue; }
                let mut g = Laga::baru((k % 8) as usize, 7, 1 + k * 31 + w * 100_003, 90.0, [f::klub(p), f::klub(q)], [1, 1], &[], false, true); while g.fase != f::F_TAMAT { g.langkah(); }
                let (x, y) = (g.skor[0] as f32, g.skor[1] as f32); for (i, s) in [(p, x - y), (q, y - x)] { a[i][0] += 1.0; a[i][1] += if s > 0.0 { 2.0 } else if s == 0.0 { 1.0 } else { 0.0 }; a[i][2] += s; } }
            a })).collect();
        let mut a = [[0.0f32; 3]; 16]; for t in h { let b = t.join().unwrap(); for i in 0..16 { for j in 0..3 { a[i][j] += b[i][j]; } } }
        for i in 0..16 { println!("klub {i:2} {:?} main {:4} nilai {:.2} selisih gol {:+.2}", KLUB[i], a[i][0], a[i][1] / a[i][0], a[i][2] / a[i][0]); }
    }
}
