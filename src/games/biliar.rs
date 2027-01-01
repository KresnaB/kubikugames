//! Biliar 3D: Bola 8 (dua pihak), Bola 9, dan Bola 15 (rotasi, poin = angka bola).
//! Server menghitung seluruh pukulan sekaligus (biliar_fisika.rs), mengirim lintasannya (event "pukul"), lalu klien memutarnya.
//! Keputusan wasit baru berlaku saat semua bola berhenti (`Pend`), jadi state yang dikirim tidak membocorkan hasil sebelum animasinya selesai.
use super::biliar_fisika::{muat, pasang, simulasi, Hasil, Pukul, KAKI, KEPALA, LUBANG, R};
use super::*;
use std::collections::VecDeque;
use std::f64::consts::{PI, TAU};

type V2 = (f64, f64);
type Meja = Vec<(u8, V2)>;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Mode { B8, B9, B15 }
#[derive(Clone, Copy, PartialEq, Debug)]
enum Ph { Bidik, Gulir, Ronde, Usai }

/// 0 = polos (1-7), 1 = belang (9-15); bola 8 tidak termasuk keduanya
fn grup(n: u8) -> Option<usize> { match n { 1..=7 => Some(0), 9..=15 => Some(1), _ => None } }

const AYUN: u64 = 450; // stik mengayun dulu sebelum bola putih bergerak (ms)
const AYUN_BOT: u64 = 1300; // bot: stiknya terlihat membidik dulu
const JEDA: u64 = 650;

struct Pend { h: Hasil, mulai: Instant, sampai: Instant, ev: Value }
#[derive(Default, Clone)]
struct Pihak { orang: Vec<usize>, ke: usize, menang: u32, grup: Option<usize>, poin: u32, masuk: Vec<u8> }
struct Pesan { teks: String, buruk: bool }

pub struct Biliar {
    ps: Vec<P>,
    hidup: Vec<bool>,
    jumlah: Vec<u32>, // bola sah yang dimasukkan tiap pemain sepanjang permainan
    pihak: Vec<Pihak>,
    mode: Mode,
    target: u32, // menang sekian ronde = menang permainan
    bantuan: String,
    waktu: u64,
    fast: bool,
    bola: Meja, // bola putih (0) selalu ada di sini
    giliran: usize, // pihak
    pemecah: usize,
    pecah: bool,
    tangan: Option<bool>, // bola putih boleh dipindah; true = hanya di belakang garis kepala
    ditaruh: bool,
    no: u32, // nomor pukulan
    ronde: u32,
    ph: Ph,
    sampai: Instant,
    pend: Option<Pend>,
    pesan: Option<Pesan>,
    juara: Option<usize>, // pemenang ronde (Ronde) atau permainan (Usai)
    diam: u32, // waktu habis beruntun
    log: VecDeque<String>,
}

fn susun(mode: Mode) -> Meja {
    let baris: &[usize] = if mode == Mode::B9 { &[1, 2, 3, 2, 1] } else { &[1, 2, 3, 4, 5] };
    let mut isi: Vec<u8> = (1..=if mode == Mode::B9 { 9 } else { 15 }).collect();
    fastrand::shuffle(&mut isi);
    let mut taruh = |n: u8, k: usize| { let i = isi.iter().position(|&x| x == n).unwrap(); isi.swap(i, k); };
    match mode {
        Mode::B8 => {
            taruh(8, 4);
            // dua sudut belakang: satu polos, satu belang
            if grup(isi[10]) == grup(isi[14]) { let g = grup(isi[10]); let j = (0..15).find(|&j| j != 4 && j != 10 && grup(isi[j]) != g).unwrap(); isi.swap(14, j); }
        }
        Mode::B9 => { taruh(1, 0); let i = isi.iter().position(|&x| x == 9).unwrap(); isi.swap(i, 4); }
        Mode::B15 => { taruh(1, 0); let i = isi.iter().position(|&x| x == 15).unwrap(); isi.swap(i, 4); }
    }
    let (mut m, mut k) = (vec![(0, (KEPALA - 0.12, 0.0))], 0);
    for (b, &n) in baris.iter().enumerate() {
        for i in 0..n {
            let j = || (fastrand::f64() - 0.5) * 0.00012; // susunan tangan tidak pernah sempurna, jadi tiap pecah berbeda
            m.push((isi[k], (KAKI + b as f64 * (R * 3f64.sqrt() + 0.0002) + j(), (i as f64 - (n - 1) as f64 / 2.0) * (2.0 * R + 0.0002) + j())));
            k += 1;
        }
    }
    m
}

impl Biliar {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let mode = match s["mode"].as_str() { Some("9") => Mode::B9, Some("15") => Mode::B15, _ => Mode::B8 };
        let np = if mode == Mode::B8 { 2 } else { n };
        let angka = |k: &str, def: u64, lo: u64, hi: u64| s[k].as_str().and_then(|x| x.parse().ok()).unwrap_or_else(|| num(s, k, def, lo, hi)).clamp(lo, hi);
        let pihak = (0..np).map(|k| Pihak { orang: (0..n).filter(|i| i % np == k).collect(), ..Pihak::default() }).collect();
        let bantuan = s["bantuan"].as_str().filter(|b| ["penuh", "pendek", "mati"].contains(b)).unwrap_or("penuh").to_string();
        let mut g = Biliar {
            hidup: vec![true; n], jumlah: vec![0; n], ps, pihak, mode, target: angka("menang", 1, 1, 7) as u32, bantuan, waktu: angka("waktu", 45, 15, 120), fast: s["fast"].as_bool().unwrap_or(false),
            bola: vec![], giliran: 0, pemecah: 0, pecah: true, tangan: None, ditaruh: false, no: 0, ronde: 0, ph: Ph::Bidik, sampai: Instant::now(), pend: None, pesan: None, juara: None, diam: 0, log: VecDeque::new(),
        };
        g.mulai_ronde();
        g
    }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn say(&mut self, s: String) { self.log.push_front(s); self.log.truncate(30); }
    fn kini(&self) -> usize { let p = &self.pihak[self.giliran]; p.orang[p.ke % p.orang.len()] }
    fn nama_pihak(&self, k: usize) -> String { self.pihak[k].orang.iter().map(|&i| self.ps[i].name.clone()).collect::<Vec<_>>().join(" & ") }
    fn ada(&self, n: u8) -> bool { self.bola.iter().any(|b| b.0 == n) }
    fn putih(&self) -> V2 { self.bola[0].1 }
    fn terendah(&self) -> u8 { self.bola.iter().map(|b| b.0).filter(|&n| n > 0).min().unwrap_or(0) }

    fn mulai_ronde(&mut self) {
        self.ronde += 1;
        self.bola = susun(self.mode);
        for p in &mut self.pihak { (p.grup, p.poin, p.masuk) = (None, 0, vec![]); }
        self.giliran = self.pemecah;
        (self.pecah, self.juara) = (true, None);
        let n = self.ronde;
        self.say(format!("🎱 Ronde {n} dimulai"));
        self.bidik(Some(true));
    }
    /// giliran (pihak yang sedang memegang) mulai membidik
    fn bidik(&mut self, tangan: Option<bool>) {
        self.ph = Ph::Bidik;
        (self.tangan, self.ditaruh) = (tangan, false);
        // kawan yang sedang terputus dilewati
        let p = &mut self.pihak[self.giliran];
        if let Some(d) = (0..p.orang.len()).find(|d| self.hidup[p.orang[(p.ke + d) % p.orang.len()]]) { p.ke = (p.ke + d) % p.orang.len(); }
        self.pasang_waktu();
    }
    fn pasang_waktu(&mut self) {
        let detik = if self.hidup[self.kini()] { self.waktu } else { 6.min(self.waktu) };
        self.sampai = Instant::now() + Duration::from_secs(detik);
    }
    fn ganti(&mut self, tangan: Option<bool>) {
        let n = self.pihak.len();
        let p = &mut self.pihak[self.giliran];
        p.ke = (p.ke + 1) % p.orang.len();
        // pihak yang semua orangnya terputus dilewati, kecuali lawannya memang tinggal itu
        let hidup = |k: usize| self.pihak[k].orang.iter().any(|&i| self.hidup[i]);
        self.giliran = (1..n).map(|d| (self.giliran + d) % n).find(|&k| n == 2 || hidup(k)).unwrap_or((self.giliran + 1) % n);
        self.bidik(tangan);
    }
    /// bola putih di tempat yang sah untuk bola di tangan
    fn taruh_awal(&mut self) {
        let p = (0..400).map(|i| (KEPALA - 0.002 * (i % 200) as f64, if i < 200 { 0.0 } else { 0.2 })).find(|&p| muat(&self.bola, p, 0)).unwrap_or_else(|| pasang(&self.bola, (KEPALA, 0.0), 0));
        self.bola[0].1 = p;
    }
    fn pasang_lagi(&mut self, n: u8) { let p = pasang(&self.bola, (KAKI, 0.0), 99); self.bola.push((n, p)); }

    /// bola yang boleh disentuh pertama
    fn sasaran(&self) -> Vec<u8> {
        let semua = self.bola.iter().map(|b| b.0).filter(|&n| n > 0);
        match self.mode {
            Mode::B8 if self.pecah => semua.collect(),
            Mode::B8 => match self.pihak[self.giliran].grup {
                None => semua.filter(|&n| n != 8).collect(),
                g => { let l: Vec<u8> = semua.filter(|&n| grup(n) == g).collect(); if l.is_empty() { vec![8] } else { l } }
            },
            _ => vec![self.terendah()],
        }
    }
    /// alasan pelanggaran, kalau ada
    fn salah(&self, h: &Hasil) -> Option<&'static str> {
        let bernomor = h.masuk.iter().any(|m| m.0 > 0);
        if h.masuk.iter().any(|m| m.0 == 0) { return Some("bola putih masuk lubang"); }
        let Some(p) = h.pertama else { return Some("tidak menyentuh bola apa pun") };
        if !self.sasaran().contains(&p) { return Some(if p == 8 && self.mode == Mode::B8 { "bola 8 tersentuh duluan" } else if self.mode == Mode::B8 { "menyentuh bola lawan duluan" } else { "bukan bola terendah yang disentuh duluan" }); }
        if self.pecah { return (!bernomor && h.ke_karet < 4).then_some("pecah terlalu pelan"); }
        (!bernomor && !h.karet).then_some("tidak ada bola yang mengenai karet")
    }

    /// semua bola berhenti: wasit memutuskan
    fn putus(&mut self, h: Hasil) {
        let (i, s) = (self.kini(), self.giliran);
        let (nama, salah, pecah, sasaran) = (self.ps[i].name.clone(), self.salah(&h), self.pecah, self.sasaran());
        let masuk: Vec<u8> = h.masuk.iter().map(|m| m.0).filter(|&n| n > 0).collect();
        self.bola = h.akhir;
        if !self.ada(0) { self.bola.insert(0, (0, (99.0, 99.0))); self.taruh_awal(); }
        let putih = self.bola.iter().position(|b| b.0 == 0).unwrap();
        self.bola.swap(0, putih);
        self.pecah = false;
        let mut lanjut = false;
        let mut usai = None; // pihak pemenang ronde
        let mut kredit: Vec<u8> = vec![];
        let mut tambah = String::new();
        match self.mode {
            Mode::B8 => {
                if salah.is_none() && !pecah && self.pihak[s].grup.is_none() {
                    if let Some(g) = masuk.iter().find_map(|&n| grup(n)) {
                        self.pihak[s].grup = Some(g);
                        self.pihak[1 - s].grup = Some(1 - g);
                        tambah = format!(". {} memegang bola {}", self.nama_pihak(s), ["polos (1-7)", "belang (9-15)"][g]);
                    }
                }
                let g = self.pihak[s].grup;
                lanjut = salah.is_none() && masuk.iter().any(|&n| n != 8 && (g.is_none() || grup(n) == g));
                if masuk.contains(&8) {
                    if pecah { self.pasang_lagi(8); tambah = ", bola 8 dipasang lagi".into(); lanjut = salah.is_none(); }
                    else { usai = Some(if salah.is_none() && sasaran == [8] { s } else { 1 - s }); }
                }
                // tiap bola tercatat untuk pemilik kelompoknya; sebelum kelompok ada, untuk yang memasukkan
                for &n in masuk.iter().filter(|&&n| n != 8) {
                    let k = (0..2).find(|&k| self.pihak[k].grup.is_some() && self.pihak[k].grup == grup(n)).unwrap_or(s);
                    self.pihak[k].masuk.push(n);
                    if k == s && salah.is_none() { kredit.push(n); }
                }
                if !tambah.is_empty() && self.pihak[s].grup.is_some() {
                    // bola saat pecah dibagi ke pemilik kelompok yang baru ditentukan
                    let semua: Vec<u8> = self.pihak.iter_mut().flat_map(|p| std::mem::take(&mut p.masuk)).collect();
                    for p in &mut self.pihak { p.masuk = semua.iter().copied().filter(|&n| grup(n) == p.grup).collect(); }
                }
                for p in &mut self.pihak { p.poin = p.masuk.len() as u32; }
            }
            Mode::B9 => {
                if masuk.contains(&9) { if salah.is_none() { usai = Some(s); } else { self.pasang_lagi(9); tambah = ", bola 9 dipasang lagi".into(); } }
                lanjut = salah.is_none() && !masuk.is_empty();
                if salah.is_none() { kredit = masuk.clone(); self.pihak[s].masuk.extend(&masuk); self.pihak[s].poin += masuk.len() as u32; }
            }
            Mode::B15 => {
                if salah.is_none() {
                    lanjut = !masuk.is_empty();
                    kredit = masuk.clone();
                    self.pihak[s].masuk.extend(&masuk);
                    self.pihak[s].poin += masuk.iter().map(|&n| n as u32).sum::<u32>();
                } else if !masuk.is_empty() {
                    let mut l = masuk.clone(); l.sort_by(|a, b| b.cmp(a));
                    for n in l { self.pasang_lagi(n); }
                    tambah = ", bola yang masuk dipasang lagi".into();
                }
                let sisa: u32 = self.bola.iter().map(|b| b.0 as u32).sum();
                let mut urut: Vec<(u32, usize)> = self.pihak.iter().enumerate().map(|(k, p)| (p.poin, k)).collect();
                urut.sort_by(|a, b| b.cmp(a));
                // tak terkejar lagi; kalau seri sampai meja kosong, pemasuk bola terakhir yang menang
                if urut[0].0 > urut[1].0 + sisa { usai = Some(urut[0].1); } else if sisa == 0 { usai = Some(s); }
            }
        }
        self.jumlah[i] += kredit.len() as u32;
        let daftar = |l: &[u8]| l.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(", ");
        if let Some(k) = usai {
            self.pihak[k].menang += 1;
            let teks = match (k == s, self.mode) {
                (true, Mode::B8) => format!("{nama} memasukkan bola 8! {} menang", self.nama_pihak(k)),
                (true, Mode::B9) => format!("{nama} memasukkan bola 9 dan menang!"),
                (_, Mode::B15) => format!("{} menang dengan {} poin!", self.nama_pihak(k), self.pihak[k].poin),
                _ => format!("Bola 8 masuk {}. {} menang", if salah.is_some() { "disertai pelanggaran" } else { "terlalu cepat" }, self.nama_pihak(k)),
            };
            return self.selesai_ronde(k, teks, k != s && self.mode != Mode::B15);
        }
        let (teks, buruk) = match salah {
            Some(x) => (format!("Pelanggaran: {x}{tambah}"), true),
            None if !kredit.is_empty() => (format!("{nama} memasukkan bola {}{tambah}", daftar(&kredit)), false),
            None if !masuk.is_empty() => (format!("Bola {} masuk, milik lawan{tambah}", daftar(&masuk)), true),
            None => (if pecah { format!("{nama} memecah bola") } else { format!("{nama} tidak memasukkan bola") }, false),
        };
        self.say(format!("{} {teks}", if buruk { "⚠️" } else if kredit.is_empty() { "·" } else { "✅" }));
        self.pesan = Some(Pesan { teks, buruk });
        if lanjut { self.bidik(None); } else { self.ganti(salah.map(|_| pecah)); }
    }
    fn selesai_ronde(&mut self, k: usize, teks: String, buruk: bool) {
        self.say(format!("🏁 {teks}"));
        self.pesan = Some(Pesan { teks, buruk });
        self.juara = Some(k);
        self.tangan = None;
        if self.pihak[k].menang >= self.target { return self.usai(k); }
        self.ph = Ph::Ronde;
        self.sampai = Instant::now() + Duration::from_millis(if self.fast { 0 } else { 6500 });
    }
    fn usai(&mut self, k: usize) {
        self.ph = Ph::Usai;
        self.juara = Some(k);
        let n = self.nama_pihak(k);
        self.say(format!("🏆 {n} memenangkan permainan!"));
    }

    fn maju(&mut self) {
        let now = Instant::now();
        match self.ph {
            Ph::Gulir => if self.pend.as_ref().is_some_and(|p| now >= p.sampai) { let p = self.pend.take().unwrap(); self.putus(p.h); },
            Ph::Bidik if now >= self.sampai => {
                self.diam += 1;
                if self.diam as usize >= (self.ps.len() * 2).max(6) {
                    // semua orang meninggalkan meja: jangan berputar selamanya
                    let k = (0..self.pihak.len()).max_by_key(|&k| (self.pihak[k].menang, self.pihak[k].poin)).unwrap();
                    self.say("💤 Tidak ada yang memukul lagi, permainan dihentikan".into());
                    return self.usai(k);
                }
                let teks = format!("Pelanggaran: waktu {} habis", self.ps[self.kini()].name);
                self.say(format!("⏰ {teks}"));
                self.pesan = Some(Pesan { teks, buruk: true });
                let t = self.pecah;
                self.ganti(Some(t));
            }
            Ph::Ronde if now >= self.sampai => { self.pemecah = (self.pemecah + 1) % self.pihak.len(); self.pesan = None; self.mulai_ronde(); }
            _ => {}
        }
    }

    fn pukul(&mut self, q: Pukul, bot: bool, e: &mut Evs) {
        self.no += 1;
        self.diam = 0;
        let h = simulasi(&self.bola, q, false);
        let ayun = if self.fast { 0 } else if bot { AYUN_BOT } else { AYUN };
        let ev = json!({"no": self.no, "by": self.ps[self.kini()].id, "ang": q.sudut, "pow": q.tenaga, "sx": q.sx, "sy": q.sy, "putih": [self.putih().0, self.putih().1], "ayun": ayun, "l": h.json()});
        bc(e, "pukul", ev.clone());
        let mulai = Instant::now();
        let sampai = mulai + if self.fast { Duration::ZERO } else { Duration::from_millis(ayun + JEDA) + Duration::from_secs_f64(h.lama) };
        (self.ph, self.pesan, self.pend) = (Ph::Gulir, None, Some(Pend { h, mulai, sampai, ev }));
        if self.fast { self.maju(); }
    }

    fn boleh(&self, p: V2) -> bool { self.tangan.is_some_and(|k| !k || p.0 <= KEPALA + 1e-6) && muat(&self.bola, p, 0) }

    // ---------- bot ----------
    /// jalur lurus a→b bebas dari bola lain?
    fn bebas(m: &Meja, a: V2, b: V2, kecuali: [u8; 2]) -> bool {
        let (dx, dz) = (b.0 - a.0, b.1 - a.1);
        let l2 = (dx * dx + dz * dz).max(1e-9);
        m.iter().all(|&(n, q)| {
            if kecuali.contains(&n) { return true; }
            let u = (((q.0 - a.0) * dx + (q.1 - a.1) * dz) / l2).clamp(0.0, 1.0);
            (a.0 + dx * u - q.0).hypot(a.1 + dz * u - q.1) > 2.0 * R * 0.995
        })
    }
    /// cara memasukkan bola `n` ke lubang `l` dari `c`: (mutu 0..1, sudut, jarak tempuh bola putih, jarak bola sasaran)
    fn potong(m: &Meja, c: V2, n: u8, l: usize) -> Option<(f64, f64, f64, f64)> {
        let o = m.iter().find(|b| b.0 == n)?.1;
        let tuju = (LUBANG[l].0 * 0.985, LUBANG[l].1 * 0.975);
        let d2 = (tuju.0 - o.0).hypot(tuju.1 - o.1).max(1e-6);
        let u = ((tuju.0 - o.0) / d2, (tuju.1 - o.1) / d2);
        if l % 3 == 1 && u.1.abs() < 0.5 { return None; } // lubang tengah tidak menerima dari samping
        let h = (o.0 - u.0 * 2.0 * R, o.1 - u.1 * 2.0 * R);
        let d1 = (h.0 - c.0).hypot(h.1 - c.1);
        let w = if d1 < 1e-4 { u } else { ((h.0 - c.0) / d1, (h.1 - c.1) / d1) };
        let pot = w.0 * u.0 + w.1 * u.1;
        if pot < 0.2 || !Self::bebas(m, o, tuju, [0, n]) || !Self::bebas(m, c, h, [0, n]) { return None; }
        Some((pot.powf(1.3) / (1.0 + 0.55 * d1) / (1.0 + 0.9 * d2), w.1.atan2(w.0), d1, d2))
    }
    fn peluang(m: &Meja, c: V2, sasaran: &[u8]) -> Vec<(f64, f64, f64, f64, u8)> {
        let mut v: Vec<_> = sasaran.iter().flat_map(|&n| (0..6).filter_map(move |l| Self::potong(m, c, n, l).map(|(q, a, d1, d2)| (q, a, d1, d2, n)))).collect();
        v.sort_by(|a, b| b.0.total_cmp(&a.0));
        v
    }
    /// nilai akhir sebuah pukulan dari sisi pemukul
    fn untung(&self, h: &Hasil, level: u8) -> f64 {
        if self.salah(h).is_some() { return if self.mode == Mode::B8 && h.masuk.iter().any(|m| m.0 == 8) { -20.0 } else { -5.0 }; }
        let sas = self.sasaran();
        let m8 = h.masuk.iter().any(|m| m.0 == 8);
        let g = self.pihak[self.giliran].grup;
        let (menang, bagus) = match self.mode {
            Mode::B8 => { if m8 && sas != [8] { return -20.0; } (m8, h.masuk.iter().filter(|m| g.is_none() || grup(m.0) == g).count() as f64) }
            Mode::B9 => (h.masuk.iter().any(|m| m.0 == 9), h.masuk.len() as f64),
            Mode::B15 => (false, h.masuk.iter().map(|m| m.0 as f64).sum::<f64>() / 8.0),
        };
        if menang { return 30.0; }
        let c = h.akhir.iter().find(|b| b.0 == 0).map_or((0.0, 0.0), |b| b.1);
        let sisa: Vec<u8> = h.akhir.iter().map(|b| b.0).filter(|&n| n > 0).collect();
        let buka = |l: &[u8]| Self::peluang(&h.akhir, c, l).first().map_or(0.0, |p| p.0);
        let rendah = [sisa.iter().min().copied().unwrap_or(0)];
        if bagus > 0.0 {
            // posisi untuk pukulan berikutnya
            let lanjut: Vec<u8> = if self.mode == Mode::B8 { let g = g.or_else(|| h.masuk.iter().find_map(|m| grup(m.0))); let l: Vec<u8> = sisa.iter().copied().filter(|&n| grup(n) == g).collect(); if l.is_empty() { vec![8] } else { l } } else { rendah.to_vec() };
            4.0 + bagus.min(3.0) * 0.3 + if level > 1 { buka(&lanjut) * 3.0 } else { 0.0 }
        } else if level > 1 {
            let lawan: Vec<u8> = if self.mode == Mode::B8 { sisa.iter().copied().filter(|&n| n != 8 && (g.is_none() || grup(n) != g)).collect() } else { rendah.to_vec() };
            1.0 - buka(&lawan)
        } else { 0.0 }
    }
    /// pukulan terbaik dari letak bola putih sekarang
    fn rencana(&self, level: u8) -> Pukul {
        if self.pecah {
            let (c, o) = (self.putih(), (KAKI, 0.0));
            return Pukul { sudut: (o.1 - c.1).atan2(o.0 - c.0), tenaga: [0.82, 0.93, 1.0][level as usize - 1], sx: 0.0, sy: 0.0 };
        }
        // dihitung sambil memegang kunci room: paling lama sekitar 0,1 detik
        let t0 = Instant::now();
        let habis = |b: f64| { let t = t0.elapsed().as_millis(); t > 60 && b > -4.0 || t > 110 };
        let sas = self.sasaran();
        let mut best = (f64::MIN, Pukul::default());
        let coba = |q: Pukul, geser: f64, best: &mut (f64, Pukul)| {
            let mut n = self.untung(&simulasi(&self.bola, q, true), level);
            // yang sulit dan hanya jalan kalau sempurna dinilai lebih rendah
            if n > 3.0 && level > 1 { for d in [-geser, geser] { if self.untung(&simulasi(&self.bola, Pukul { sudut: q.sudut + d, ..q }, true), 1) < 3.0 { n -= 1.5; } } }
            if n > best.0 { *best = (n, q); }
        };
        for (_, a, d1, d2, _) in Self::peluang(&self.bola, self.putih(), &sas).into_iter().take([3, 5, 7][level as usize - 1]) {
            let dasar = (0.2 + 0.13 * d1 + 0.17 * d2).min(0.75);
            let gaya: &[(f64, f64)] = [&[(1.1, 0.0)][..], &[(1.0, 0.0), (1.5, 0.0)], &[(1.0, 0.0), (1.05, -0.55), (1.0, 0.5), (1.55, 0.0)]][level as usize - 1];
            for &(t, sy) in gaya { if habis(best.0) { break; } coba(Pukul { sudut: a, tenaga: (dasar * t).min(0.9), sx: 0.0, sy }, 0.0022, &mut best); }
        }
        if best.0 < 3.0 {
            // tidak ada yang bisa dimasukkan: cari pukulan sah, langsung atau lewat pantulan
            let n = [24, 48, 72][level as usize - 1];
            let awal = fastrand::f64() * TAU;
            let c = self.putih();
            for &n in &sas { let o = self.bola.iter().find(|b| b.0 == n).unwrap().1; for d in [0.0, -0.03, 0.03] { if habis(best.0) { break; } coba(Pukul { sudut: (o.1 - c.1).atan2(o.0 - c.0) + d, tenaga: 0.42, sx: 0.0, sy: 0.0 }, 0.0, &mut best); } }
            for k in 0..n {
                // langkah 7: sebaran arah merata walau dihentikan di tengah jalan (n tidak habis dibagi 7)
                let k = k * 7 % n;
                if habis(best.0) { break; }
                for t in [0.34, 0.55] { coba(Pukul { sudut: (awal + k as f64 / n as f64 * TAU + PI) % TAU - PI, tenaga: t, sx: 0.0, sy: 0.0 }, 0.0, &mut best); }
            }
        }
        best.1
    }
    /// bola di tangan: letakkan segaris dengan peluang termudah
    fn letak(&self, level: u8) -> V2 {
        if self.pecah { return (KEPALA - 0.1, if self.mode == Mode::B9 { 0.16 } else { 0.05 } * if fastrand::bool() { 1.0 } else { -1.0 }); }
        let mut best = (f64::MIN, self.putih());
        for n in self.sasaran() {
            let o = self.bola.iter().find(|b| b.0 == n).unwrap().1;
            for l in &LUBANG {
                let a = (o.1 - l.1).atan2(o.0 - l.0);
                for (j, d) in [(0.22, 0.12), (0.32, -0.2), (0.45, 0.25), (0.3, 0.0)] {
                    let c = (o.0 + (a + d).cos() * j, o.1 + (a + d).sin() * j);
                    if !self.boleh(c) { continue; }
                    let q = Self::peluang(&self.bola, c, &[n]).first().map_or(0.0, |p| p.0) * if level == 1 { 0.6 + 0.4 * fastrand::f64() } else { 1.0 };
                    if q > best.0 { best = (q, c); }
                }
            }
        }
        best.1
    }
}

impl Game for Biliar {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if self.ph != Ph::Bidik || i != self.kini() { return false; }
        let f = |k: &str| a[k].as_f64().filter(|x| x.is_finite());
        let titik = || Some((f("x")?, f("z")?));
        match a["a"].as_str() {
            // stik pemukul terlihat bergerak di layar semua orang
            Some("bidik") => {
                let (Some(ang), Some(pow)) = (f("ang"), f("pow")) else { return false };
                let b = |k: &str| f(k).unwrap_or(0.0).clamp(-1.0, 1.0);
                bc(e, "bidik", json!({"id": from, "ang": ang, "pow": pow.clamp(0.0, 1.0), "sx": b("sx"), "sy": b("sy")}));
                false
            }
            Some("taruh") => {
                let Some(p) = titik().filter(|&p| self.boleh(p)) else { return false };
                self.bola[0].1 = p;
                self.ditaruh = true;
                let akhir = a["akhir"].as_bool().unwrap_or(false);
                if !akhir { bc(e, "taruh", json!({"id": from, "x": p.0, "z": p.1})); }
                akhir
            }
            Some("pukul") => {
                let (Some(ang), Some(pow)) = (f("ang"), f("pow")) else { return false };
                if a["no"].as_u64().is_some_and(|n| n != self.no as u64) || Instant::now() >= self.sampai { return false; }
                // letak bola di tangan ikut dikirim supaya pukulan cocok dengan layar pemukul
                if let Some(p) = titik().filter(|_| self.tangan.is_some()) { if self.boleh(p) { self.bola[0].1 = p; } }
                let (mut sx, mut sy) = (f("sx").unwrap_or(0.0), f("sy").unwrap_or(0.0));
                let l = sx.hypot(sy);
                if l > 1.0 { sx /= l; sy /= l; }
                self.pukul(Pukul { sudut: ang % TAU, tenaga: pow.clamp(0.0, 1.0), sx, sy }, a["bot"].as_bool().unwrap_or(false), e);
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) { self.maju(); }
    fn deadline(&self) -> Option<Instant> {
        match self.ph { Ph::Gulir => self.pend.as_ref().map(|p| p.sampai), Ph::Usai => None, _ => Some(self.sampai) }
    }
    fn online(&mut self, id: u32, on: bool) {
        let Some(i) = self.idx(id) else { return };
        self.hidup[i] = on;
        if self.ph == Ph::Bidik && self.kini() == i {
            // yang terputus tidak ditunggu lama; yang kembali mendapat waktunya lagi
            let sisa = Instant::now() + Duration::from_secs(if on { self.waktu } else { 10.min(self.waktu) });
            self.sampai = if on { sisa } else { self.sampai.min(sisa) };
        }
    }
    /// yang baru tersambung di tengah pukulan tetap melihat bolanya bergulir
    fn sync(&self, _viewer: u32) -> Vec<Value> {
        self.pend.iter().map(|p| { let mut v = p.ev.clone(); v["lewat"] = json!(p.mulai.elapsed().as_millis() as u64); ev("pukul", v) }).collect()
    }

    fn view(&self, _viewer: u32) -> Value {
        let b5 = |x: f64| (x * 1e5).round() / 1e5;
        json!({
            "phase": match self.ph { Ph::Bidik => "aim", Ph::Gulir => "roll", Ph::Ronde => "ronde", Ph::Usai => "over" },
            "mode": match self.mode { Mode::B8 => 8, Mode::B9 => 9, Mode::B15 => 15 },
            "no": self.no, "ronde": self.ronde, "target": self.target, "bantuan": self.bantuan,
            "turn": matches!(self.ph, Ph::Bidik | Ph::Gulir).then(|| self.ps[self.kini()].id), "giliran": self.giliran,
            "pecah": self.pecah, "tangan": if self.ph == Ph::Bidik { self.tangan.map(|k| if k { "kepala" } else { "bebas" }) } else { None },
            "sasaran": if self.ph == Ph::Bidik { self.sasaran() } else { vec![] },
            "bola": self.bola.iter().map(|&(n, p)| json!([n, b5(p.0), b5(p.1)])).collect::<Vec<_>>(),
            "left_ms": if matches!(self.ph, Ph::Bidik | Ph::Ronde) { left(Some(self.sampai)) } else { 0 }, "total_ms": self.waktu * 1000,
            "pihak": self.pihak.iter().map(|p| json!({"ids": p.orang.iter().map(|&i| self.ps[i].id).collect::<Vec<_>>(), "menang": p.menang, "grup": p.grup, "poin": p.poin, "masuk": p.masuk, "next": self.ps[p.orang[p.ke % p.orang.len()]].id})).collect::<Vec<_>>(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({"id": p.id, "name": p.name, "pihak": i % self.pihak.len(), "on": self.hidup[i], "bola": self.jumlah[i]})).collect::<Vec<_>>(),
            "pesan": self.pesan.as_ref().map(|p| json!({"teks": p.teks, "buruk": p.buruk})),
            "juara": self.juara, "winners": if self.ph == Ph::Usai { self.juara.map_or(vec![], |k| self.pihak[k].orang.iter().map(|&i| self.ps[i].id).collect()) } else { vec![] }, "log": self.log,
        })
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Usai).then(|| {
            // kemenangan ronde menentukan; bola/poin ronde terakhir hanya pembeda
            let pts: Vec<i64> = (0..self.ps.len()).map(|i| { let p = &self.pihak[i % self.pihak.len()]; p.menang as i64 * 1000 + p.poin as i64 }).collect();
            json!({"scores": scores(&self.ps, &pts)})
        })
    }

    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let i = self.idx(id)?;
        if self.ph != Ph::Bidik || i != self.kini() { return None; }
        let level = level.clamp(1, 3);
        if self.tangan.is_some() && !self.ditaruh {
            let p = self.letak(level);
            if self.boleh(p) { return Some(json!({"a": "taruh", "x": p.0, "z": p.1, "akhir": true})); }
        }
        let q = self.rencana(level);
        // tangan yang tidak sempurna: dua angka acak dijumlah supaya meleset jauh lebih jarang
        let acak = |x: f64| (fastrand::f64() + fastrand::f64() - 1.0) * x;
        let goyang = [0.03, 0.011, 0.0028][level as usize - 1] * if self.pecah { 0.4 } else { 1.0 };
        Some(json!({"a": "pukul", "ang": q.sudut + acak(goyang), "pow": (q.tenaga * (1.0 + acak(goyang * 6.0))).clamp(0.05, 1.0), "sx": q.sx, "sy": q.sy, "no": self.no, "bot": true}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn baru(n: u32, s: Value) -> Biliar {
        let mut s = s; s["fast"] = json!(true);
        Biliar::new((1..=n).map(|id| P { id, name: format!("p{id}") }).collect(), &s)
    }
    /// meja tiruan setelah pecah: bola putih lalu bola lain
    fn meja(g: &mut Biliar, putih: V2, l: &[(u8, V2)]) { g.bola = std::iter::once((0, putih)).chain(l.iter().copied()).collect(); g.pecah = false; g.tangan = None; }
    fn hasil(g: &Biliar, masuk: &[u8], pertama: u8) -> Hasil {
        Hasil { masuk: masuk.iter().map(|&n| (n, 0)).collect(), pertama: (pertama > 0).then_some(pertama), karet: true, ke_karet: 5, akhir: g.bola.iter().copied().filter(|b| !masuk.contains(&b.0)).collect(), ..Hasil::default() }
    }
    const A: V2 = (0.0, 0.0);
    fn isi(l: &[u8]) -> Vec<(u8, V2)> { l.iter().enumerate().map(|(i, &n)| (n, (0.2 + i as f64 * 0.07, 0.3))).collect() }

    #[test]
    fn susunan() {
        for _ in 0..50 {
            for (m, n) in [(Mode::B8, 15), (Mode::B9, 9), (Mode::B15, 15)] {
                let s = susun(m);
                assert_eq!(s.len(), n + 1);
                let mut a: Vec<u8> = s.iter().map(|b| b.0).collect(); a.sort(); assert!(a.iter().enumerate().all(|(i, &x)| i == x as usize));
                for i in 0..s.len() { for j in 0..i { assert!((s[i].1.0 - s[j].1.0).hypot(s[i].1.1 - s[j].1.1) >= 2.0 * R - 1e-9, "bertumpuk"); } }
                match m { Mode::B8 => { assert_eq!(s[5].0, 8); assert_ne!(grup(s[11].0), grup(s[15].0)); } Mode::B9 => assert!(s[1].0 == 1 && s[5].0 == 9), Mode::B15 => assert_eq!(s[1].0, 1) }
            }
        }
    }

    #[test]
    fn aturan_bola_8() {
        let mut g = baru(2, json!({"menang": 3}));
        // pecah: bola masuk = lanjut, kelompok belum ditentukan; bola 8 dipasang lagi
        let h = hasil(&g, &[3, 8], 1); g.putus(h);
        assert!(g.giliran == 0 && g.pihak[0].grup.is_none() && g.ada(8) && !g.ada(3) && g.ph == Ph::Bidik);
        // bola belang masuk: kelompok ditentukan, bola 3 milik lawan
        let h = hasil(&g, &[10], 10); g.putus(h);
        assert!(g.pihak[0].grup == Some(1) && g.pihak[1].grup == Some(0) && g.giliran == 0);
        assert_eq!((g.pihak[0].masuk.clone(), g.pihak[1].masuk.clone()), (vec![10], vec![3]));
        // hanya memasukkan bola lawan: ganti giliran tanpa bola di tangan
        let h = hasil(&g, &[1], 9); g.putus(h);
        assert!(g.giliran == 1 && g.tangan.is_none());
        // menyentuh bola lawan dulu: pelanggaran
        let h = hasil(&g, &[2], 9); g.putus(h);
        assert!(g.giliran == 0 && g.tangan == Some(false));
        // bola putih masuk: tetap ada di meja, lawan bebas menaruh
        let h = hasil(&g, &[0], 9); g.putus(h);
        assert!(g.giliran == 1 && g.ada(0) && g.tangan == Some(false) && g.boleh((0.9, -0.5)));
        // bola 8 terlalu cepat = kalah
        let h = hasil(&g, &[8], 4); g.putus(h);
        assert!(g.ph == Ph::Ronde && g.juara == Some(0) && g.pihak[0].menang == 1);
        g.maju();
        assert!(g.ph == Ph::Bidik && g.giliran == 1 && g.ronde == 2 && g.pecah && g.tangan == Some(true) && !g.boleh((0.0, 0.0)));
        // kelompok habis: bola 8 sah = menang
        meja(&mut g, A, &isi(&[8, 9]));
        g.pihak[1].grup = Some(0); g.pihak[0].grup = Some(1);
        assert_eq!(g.sasaran(), vec![8]);
        let h = hasil(&g, &[8], 8); g.putus(h);
        assert!(g.juara == Some(1) && g.pihak[1].menang == 1);
        g.maju();
        // bola 8 sah tapi bola putih ikut masuk = kalah
        meja(&mut g, A, &isi(&[8, 9]));
        g.pihak[0].grup = Some(0); g.pihak[1].grup = Some(1);
        let h = hasil(&g, &[8, 0], 8); g.putus(h);
        assert!(g.juara == Some(1) && g.pihak[1].menang == 2);
        g.maju();
        meja(&mut g, A, &isi(&[8, 1]));
        g.pihak[0].grup = Some(0); g.pihak[1].grup = Some(1); g.giliran = 1;
        let h = hasil(&g, &[8], 8); g.putus(h);
        assert!(g.ph == Ph::Usai && g.result().unwrap()["scores"][1][1].as_i64().unwrap() >= 3000);
    }

    #[test]
    fn aturan_rotasi() {
        let mut g = baru(3, json!({"mode": "9"}));
        meja(&mut g, A, &isi(&[2, 5, 9]));
        let h = hasil(&g, &[9], 5); g.putus(h);
        assert!(g.giliran == 1 && g.ada(9) && g.tangan == Some(false), "9 masuk saat pelanggaran dipasang lagi");
        let h = hasil(&g, &[5], 2); g.putus(h);
        assert!(g.giliran == 1 && g.pihak[1].poin == 1);
        let h = hasil(&g, &[9], 2); g.putus(h);
        assert!(g.ph == Ph::Usai && g.juara == Some(1), "9 lewat kombinasi sah");

        let mut g = baru(3, json!({"mode": "15"}));
        meja(&mut g, A, &isi(&[3, 14, 15]));
        let h = hasil(&g, &[15], 14); g.putus(h);
        assert!(g.ada(15) && g.pihak[0].poin == 0 && g.giliran == 1);
        let h = hasil(&g, &[15], 3); g.putus(h);
        assert!(g.pihak[1].poin == 15 && g.ph == Ph::Bidik);
        let h = hasil(&g, &[14], 3); g.putus(h);
        assert!(g.ph == Ph::Usai && g.juara == Some(1) && g.pihak[1].poin == 29, "sisa 3 poin tidak bisa mengejar");
    }

    #[test]
    fn giliran_dan_waktu() {
        let mut g = baru(5, json!({}));
        assert_eq!(g.pihak[0].orang, vec![0, 2, 4]);
        let mut urut = vec![];
        for _ in 0..6 { urut.push(g.ps[g.kini()].id); g.pecah = false; let h = hasil(&g, &[], 1); g.putus(h); }
        assert_eq!(urut, vec![1, 2, 3, 4, 5, 2]);
        // terputus: kawan setim menggantikan
        g.online(3, false); g.online(1, true);
        let k = g.kini(); assert_ne!(g.ps[k].id, 3);
        // bukan giliranmu, tenaga ngawur, dan nomor basi ditolak
        let id = g.ps[g.kini()].id;
        assert!(!g.action(id % 5 + 1, false, &json!({"a": "pukul", "ang": 0.0, "pow": 0.5}), &mut vec![]));
        assert!(!g.action(id, false, &json!({"a": "pukul", "ang": null, "pow": 0.5}), &mut vec![]));
        assert!(!g.action(id, false, &json!({"a": "pukul", "ang": 0.0, "pow": 0.5, "no": 99}), &mut vec![]));
        // semua diam: pelanggaran bergantian, lalu permainan berhenti sendiri
        let mut n = 0;
        while g.ph != Ph::Usai { g.sampai = Instant::now(); g.maju(); n += 1; assert!(n < 50); }
        assert!(n >= 6);
    }

    /// lintasan dikirim, tapi meja dan skor di view baru berubah setelah bolanya berhenti
    #[test]
    fn tidak_bocor() {
        let mut g = baru(2, json!({})); g.fast = false;
        let sebelum = g.view(1)["bola"].clone();
        let mut e = vec![];
        assert!(g.action(1, false, &json!({"a": "pukul", "ang": 0.0, "pow": 1.0, "no": 0}), &mut e));
        assert!(e[0].msg["k"] == "pukul" && e[0].msg["l"]["jalur"].as_array().unwrap().len() > 5);
        let v = g.view(1);
        assert!(v["phase"] == "roll" && v["bola"] == sebelum && v["pesan"].is_null());
        assert_eq!(g.sync(9)[0]["no"], 1);
        g.tick(&mut vec![]);
        assert_eq!(g.view(1)["phase"], "roll");
        assert!(g.deadline().unwrap() > Instant::now() + Duration::from_millis(1500));
    }

    /// bot menamatkan semua mode, dan makin tinggi levelnya makin sering memasukkan bola
    #[test]
    fn bot_menamatkan() {
        let hasil: Vec<(String, u8, f64, u128)> = std::thread::scope(|s| {
            let mut h = vec![];
            for m in ["8", "9", "15"] { for l in 1..=3u8 { h.push(s.spawn(move || {
                let (mut pukulan, mut masuk, mut lama) = (0, 0, 0);
                for _ in 0..if cfg!(debug_assertions) { 2 } else { 12 } {
                    let mut g = baru(if m == "8" { 2 } else { 3 }, json!({"mode": m}));
                    let mut n = 0;
                    while g.ph != Ph::Usai {
                        let id = g.ps[g.kini()].id;
                        let t = Instant::now();
                        let a = g.bot(id, l).expect("bot diam");
                        lama = lama.max(t.elapsed().as_millis());
                        assert!(g.action(id, false, &a, &mut vec![]), "{m}: aksi bot ditolak {a}");
                        n += 1; assert!(n < 900, "bola {m} level {l} tidak tamat");
                    }
                    pukulan += g.no; masuk += g.jumlah.iter().sum::<u32>();
                }
                (m.to_string(), l, masuk as f64 / pukulan as f64, lama)
            })); } }
            h.into_iter().map(|x| x.join().unwrap()).collect()
        });
        for (m, l, r, t) in &hasil { println!("bola {m} level {l}: {r:.2} bola/pukulan, bot paling lama {t} ms"); }
        for k in 0..3 { assert!(hasil[k * 3 + 2].2 > hasil[k * 3].2, "level 3 harus lebih jago"); }
    }
}
