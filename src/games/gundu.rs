//! Gelinding Nekat (id "gundu"): petualangan bola bergulir, sendiri atau kerja sama sampai 8 orang.
//! Fisika di gundu_fisika.rs (60 Hz, dipakai bersama browser). Klien mengirim input bernomor urut; server memakainya satu per
//! langkah dan menyebutkan nomor terakhir yang terpakai di snapshot, jadi klien bisa memutar ulang sisanya di atas snapshot.
use super::gundu_fisika::{World, ABSEN, MAIN, SELESAI};
use super::*;
use rust_embed::RustEmbed;
use std::collections::VecDeque;
use std::sync::LazyLock;

#[derive(RustEmbed)]
#[folder = "src/games/gundu_peta/"]
struct Berkas;

struct Peta { id: String, tier: u8, par: u64, v: Value }
/// semua peta, urut tingkat lalu nomor ("no")
static PETA: LazyLock<Vec<Peta>> = LazyLock::new(|| {
    let mut l: Vec<Peta> = Berkas::iter().map(|f| {
        let mut v: Value = serde_json::from_slice(&Berkas::get(&f).unwrap().data).unwrap_or_else(|e| panic!("{f}: {e}"));
        let o = v.as_object_mut().unwrap();
        // rute hanya untuk pilot otomatis; jangan dikirim ke pemain
        if !cfg!(test) { o.remove("rute"); o.remove("rute2"); }
        Peta { id: v["id"].as_str().unwrap().into(), tier: v["tier"].as_u64().unwrap() as u8, par: v["par"].as_u64().unwrap(), v }
    }).collect();
    l.sort_by_key(|p| (p.tier, p.v["no"].as_u64().unwrap_or(99), p.id.clone()));
    l
});

const TICK_MS: u64 = 50;
const STEP_MS: f32 = 1000.0 / 60.0;
const N_SKIN: u64 = 12;
const REST_MS: u64 = 12_000;
const ANTRE: usize = 10; // input menunggu lebih dari ini = klien mendahului server, buang yang lama

/// jatah waktu satu papan (ms). par = waktu pilot otomatis, yang jauh lebih cepat daripada orang.
fn jatah(p: &Peta) -> f32 { ([4.2, 3.7, 3.3][p.tier as usize - 1] * p.par as f32 + 20.0) * 1000.0 }

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Pick, Count, Main, Rest, Habis, Over }

#[derive(Default)]
struct Pl { skin: u64, ok: bool, on: bool, gems: u32, falls: u32, antre: VecDeque<(u64, [f32; 2])>, ack: u64, kosong: u32, diam: f32 }

pub struct Gundu {
    ps: Vec<P>,
    pl: Vec<Pl>,
    ph: Ph,
    tier: u8,
    timed: bool,
    tur: bool,
    map: usize,
    /// naik tiap papan dimuat, supaya snapshot papan lama tidak salah pakai
    run: u32,
    w: World,
    gems: Vec<bool>,
    /// sisa waktu tim dan lama papan ini (ms)
    clock: f32,
    lama: f32,
    until: Option<Instant>,
    cd: u64,
    last: Instant,
    rem: f32,
    score: i64,
    log: Vec<Value>,
    tamat: bool,
}

impl Gundu {
    pub fn new(ps: Vec<P>, s: &Value) -> Gundu {
        let tier = match s["tingkat"].as_str() { Some("sedang") => 2, Some("sulit") => 3, _ => 1 };
        let map = PETA.iter().position(|p| p.tier == tier).unwrap_or(0);
        let pl = (0..ps.len()).map(|i| Pl { skin: i as u64 % N_SKIN, on: true, ..Pl::default() }).collect();
        let w = World::new(&PETA[map].v, ps.len()).expect("peta");
        Gundu {
            pl, ps, ph: Ph::Pick, tier, timed: s["waktu"].as_str() != Some("santai"), tur: s["main"].as_str() != Some("satu"), map, run: 0, gems: vec![], w,
            clock: 0.0, lama: 0.0, until: None, cd: 0, last: Instant::now(), rem: 0.0, score: 0, log: vec![], tamat: false,
        }
    }
    fn muat(&mut self, map: usize) {
        self.map = map;
        self.run += 1;
        self.w = World::new(&PETA[map].v, self.ps.len()).expect("peta");
        self.gems = vec![false; self.w.permata.len()];
        for (i, p) in self.pl.iter_mut().enumerate() {
            p.antre.clear();
            (p.falls, p.diam, p.kosong) = (0, 0.0, 0);
            if !p.on { self.w.hadir(i, false); }
        }
    }
    /// papan baru: tambah jatah waktu (sisa papan sebelumnya terbawa), lalu hitung mundur
    fn mulai(&mut self, map: usize) {
        self.muat(map);
        self.lama = 0.0;
        self.clock += jatah(&PETA[map]);
        self.ph = Ph::Count;
        self.cd = 3;
        self.until = after(1000);
    }
    fn next_map(&self) -> Option<usize> { (self.tur && PETA.get(self.map + 1).is_some_and(|p| p.tier == self.tier)).then_some(self.map + 1) }

    fn selesai(&mut self, lewat: bool) {
        let p = &PETA[self.map];
        let jatuh: u32 = self.w.balls[..self.ps.len()].iter().map(|b| b.falls).sum();
        let gems = self.gems.iter().filter(|g| **g).count();
        // bonus: sisa jatah papan ini (bukan tabungan), dihitung sama di kedua mode
        let sisa = ((jatah(p) - self.lama) / 1000.0).max(0.0) as i64;
        let pts = if lewat { 0 } else { p.tier as i64 * 500 + gems as i64 * 50 + sisa * 5 };
        self.score += pts;
        self.log.push(json!({"id": p.id, "name": p.v["name"], "t": (self.lama / 100.0).round() / 10.0, "gems": gems, "of": self.gems.len(), "jatuh": jatuh, "pts": pts, "lewat": lewat}));
        if self.next_map().is_some() { self.ph = Ph::Rest; self.until = after(REST_MS); } else { self.tamat = true; self.ph = Ph::Over; self.until = None; }
    }
    fn lanjut(&mut self) { match self.next_map() { Some(m) => self.mulai(m), None => { self.ph = Ph::Over; self.until = None; } } }

    /// satu langkah fisika 1/60 detik
    fn langkah(&mut self, e: &mut Evs) {
        for (i, p) in self.pl.iter_mut().enumerate() {
            if p.antre.len() > ANTRE { while p.antre.len() > 4 { p.antre.pop_front(); } }
            let b = &mut self.w.balls[i];
            match p.antre.pop_front() {
                Some((s, x)) => { p.ack = s; p.kosong = 0; b.inp = x; }
                None => { p.kosong += 1; if p.kosong > 30 { b.inp = [0.0; 2]; } } // paket hilang: teruskan arah terakhir setengah detik
            }
            if b.inp == [0.0; 2] { p.diam += 1.0 / 60.0; } else { p.diam = 0.0; }
        }
        self.w.ev.clear();
        self.w.step();
        self.lama += STEP_MS;
        for i in 0..self.ps.len() {
            let b = &self.w.balls[i];
            self.pl[i].falls = b.falls;
            if b.st != MAIN { continue; }
            for (k, g) in self.w.permata.iter().enumerate() {
                if !self.gems[k] && (b.p - *g).len() < 1.05 { self.gems[k] = true; self.pl[i].gems += 1; bc(e, "gfx", json!({"kind": "gem", "by": self.ps[i].id, "i": k})); }
            }
        }
        // pemain melamun jangan mengunci papan: gundunya disingkirkan kalau yang lain sudah finis (30 dtk),
        // atau kalau lama sekali diam dan tidak sedang menahan pelat (90 dtk)
        let done = self.w.balls[..self.ps.len()].iter().filter(|b| b.st == SELESAI).count();
        if self.ps.len() > 1 {
            for i in 0..self.ps.len() {
                let others = self.w.aktif() - (self.w.balls[i].st != SELESAI && self.w.balls[i].st != ABSEN) as usize;
                if self.w.balls[i].st != ABSEN && (self.pl[i].diam > 30.0 && others == 0 && done > 0 || self.pl[i].diam > 90.0 && others > 0 && !self.w.menahan(i)) { self.w.hadir(i, false); }
            }
        }
    }
    /// n langkah lalu periksa akhir papan; true = keadaan besar berubah
    fn maju(&mut self, n: u32, e: &mut Evs) -> bool {
        let done = |w: &World, k: usize| w.balls[..k].iter().filter(|b| b.st == SELESAI).count();
        let before = done(&self.w, self.ps.len());
        for _ in 0..n {
            self.langkah(e);
            if self.timed { self.clock = (self.clock - STEP_MS).max(0.0); }
            if self.w.aktif() == 0 && done(&self.w, self.ps.len()) > 0 { self.selesai(false); break; }
            if self.timed && self.clock <= 0.0 { self.ph = Ph::Habis; self.until = after(30_000); break; }
        }
        bc(e, "snap", self.snap());
        self.ph != Ph::Main || done(&self.w, self.ps.len()) != before
    }
    fn snap(&self) -> Value {
        let mut s = vec![];
        self.w.save(&mut s);
        json!({
            "run": self.run, "s": s.iter().map(|x| (*x as f64 * 1000.0).round() / 1000.0).collect::<Vec<_>>(), "ack": self.pl.iter().map(|p| p.ack).collect::<Vec<_>>(),
            "c": self.clock as u32, "e": self.lama as u32, "g": self.gems.iter().enumerate().filter(|g| *g.1).map(|g| g.0).collect::<Vec<_>>(),
        })
    }
    fn detak(&mut self, e: &mut Evs) -> bool {
        match self.ph {
            Ph::Main => {
                let now = Instant::now();
                self.rem += (now - self.last).as_secs_f32() * 1000.0;
                self.last = now;
                let n = ((self.rem / STEP_MS) as u32).min(15);
                self.rem = (self.rem - n as f32 * STEP_MS).min(STEP_MS * 15.0);
                self.until = after(TICK_MS);
                self.maju(n, e)
            }
            Ph::Count => {
                self.cd -= 1;
                if self.cd > 0 { bc(e, "gfx", json!({"kind": "cd", "n": self.cd})); self.until = after(1000); return false; }
                bc(e, "gfx", json!({"kind": "go"}));
                (self.ph, self.last, self.rem, self.until) = (Ph::Main, Instant::now(), 0.0, after(TICK_MS));
                true
            }
            Ph::Rest => { self.lanjut(); true }
            Ph::Habis => { self.ph = Ph::Over; self.until = None; true }
            _ => { self.until = None; false }
        }
    }
}

impl Game for Gundu {
    fn action(&mut self, from: u32, host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
        match (a["a"].as_str().unwrap_or(""), self.ph) {
            ("in", Ph::Main) => {
                let (Some(s0), Some(l)) = (a["s"].as_u64(), a["i"].as_array()) else { return false };
                if a["run"].as_u64() != Some(self.run as u64) { return false; }
                for (k, x) in l.chunks_exact(2).take(20).enumerate() {
                    let (s, p) = (s0.saturating_add(k as u64), &mut self.pl[i]);
                    if s <= p.antre.back().map_or(p.ack, |q| q.0) { continue; }
                    let v = [&x[0], &x[1]].map(|n| (n.as_f64().unwrap_or(0.0) / 100.0).clamp(-1.0, 1.0) as f32);
                    p.antre.push_back((s, v));
                    if v != [0.0; 2] { p.diam = 0.0; if self.w.balls[i].st == ABSEN { self.w.hadir(i, true); } }
                }
                false
            }
            // terjebak: pecahkan gundu sendiri
            ("ulang", Ph::Main) => { self.w.ulang(i); false }
            ("pick", Ph::Pick) => {
                let p = &mut self.pl[i];
                if let Some(s) = a["skin"].as_u64().filter(|s| *s < N_SKIN) { p.skin = s; }
                p.ok = a["ok"].as_u64() == Some(1);
                true
            }
            ("set", Ph::Pick) if host => {
                if let Some(t) = a["tier"].as_u64().filter(|t| (1..=3).contains(t)) {
                    if t as u8 != self.tier { self.tier = t as u8; self.map = PETA.iter().position(|p| p.tier == self.tier).unwrap_or(self.map); }
                }
                if let Some(m) = a["map"].as_u64().map(|m| m as usize).filter(|m| *m < PETA.len()) { self.map = m; self.tier = PETA[m].tier; }
                if let Some(t) = a["timed"].as_bool() { self.timed = t; }
                if let Some(t) = a["tur"].as_bool() { self.tur = t; }
                true
            }
            ("go", Ph::Pick) if host => { self.mulai(self.map); bc(e, "gfx", json!({"kind": "cd", "n": 3})); true }
            ("next", Ph::Rest) if host => { self.lanjut(); true }
            // host: ulangi papan dari awal (waktu tim tetap berjalan); lewati hanya di mode santai
            ("reset", Ph::Main) if host => { let m = self.map; self.muat(m); true }
            ("skip", Ph::Main) if host && !self.timed => { self.selesai(true); true }
            // waktu habis: ulangi papan terakhir dengan jatah penuh, skor kembali ke nol
            ("retry", Ph::Habis) if host => { self.score = 0; self.clock = 0.0; self.log.clear(); let m = self.map; self.mulai(m); true }
            ("stop", Ph::Habis | Ph::Rest) if host => { self.ph = Ph::Over; self.until = None; true }
            _ => false,
        }
    }
    fn tick(&mut self, e: &mut Evs) { self.detak(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool { self.detak(e) }
    fn deadline(&self) -> Option<Instant> { self.until }
    fn online(&mut self, id: u32, on: bool) {
        if let Some(i) = self.ps.iter().position(|p| p.id == id) { self.pl[i].on = on; self.pl[i].diam = 0.0; self.w.hadir(i, on); }
    }
    fn view(&self, _viewer: u32) -> Value {
        json!({
            "phase": match self.ph { Ph::Pick => "pick", Ph::Count => "count", Ph::Main => "main", Ph::Rest => "rest", Ph::Habis => "habis", Ph::Over => "over" },
            "tier": self.tier, "timed": self.timed, "tur": self.tur, "run": self.run, "cd": self.cd, "left": left(self.until),
            "map": self.map, "peta": PETA[self.map].v,
            "maps": matches!(self.ph, Ph::Pick).then(|| PETA.iter().map(|p| json!({"name": p.v["name"], "tier": p.tier, "desc": p.v["desc"], "theme": p.v["theme"], "limit": (jatah(p) / 1000.0) as u32})).collect::<Vec<_>>()),
            "next": self.next_map().map(|m| PETA[m].v["name"].clone()),
            "no": PETA[..=self.map].iter().filter(|p| p.tier == self.tier).count(), "of": PETA.iter().filter(|p| p.tier == self.tier).count(),
            "players": self.ps.iter().zip(&self.pl).enumerate().map(|(i, (p, q))| json!({"id": p.id, "name": p.name, "skin": q.skin, "ok": q.ok, "gems": q.gems, "falls": q.falls, "done": self.w.balls[i].st == SELESAI})).collect::<Vec<_>>(),
            "score": self.score, "log": self.log, "tamat": self.tamat,
            // kerja sama: menang atau kalah bareng
            "winners": if self.tamat { self.ps.iter().map(|p| p.id).collect() } else { vec![] },
            "snap": self.snap(),
        })
    }
    fn sync(&self, _viewer: u32) -> Vec<Value> { vec![ev("snap", self.snap())] }
    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| json!({"scores": scores(&self.ps, &vec![self.score; self.ps.len()])}))
    }
}

#[cfg(test)]
mod t {
    use super::super::gundu_fisika::uji;
    use super::*;

    fn main_di(id: &str, n: usize) -> Gundu {
        let ps = (1..=n as u32).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Gundu::new(ps, &json!({"waktu": "waktu", "main": "tur"}));
        g.map = PETA.iter().position(|p| p.id == id).unwrap();
        g.tier = PETA[g.map].tier;
        assert!(g.action(1, true, &json!({"a": "go"}), &mut vec![]));
        for _ in 0..3 { g.detak(&mut vec![]); }
        assert_eq!(g.ph, Ph::Main);
        g
    }

    /// tiap papan harus bisa ditamatkan sendirian maupun berdua dengan fisika yang sebenarnya
    #[test]
    fn semua_papan_bisa_ditamatkan() {
        let next = std::sync::atomic::AtomicUsize::new(0);
        let bad = std::sync::Mutex::new(vec![]);
        std::thread::scope(|s| for _ in 0..8 {
            s.spawn(|| loop {
                let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some(p) = PETA.get(k / 2) else { break };
                let r = uji(&p.v, k % 2 + 1);
                if r["ok"] != true { bad.lock().unwrap().push(format!("{} {} pemain: {r}", p.id, k % 2 + 1)); }
                else if r["t"].as_f64().unwrap() > p.par as f64 * 1.25 + 4.0 { bad.lock().unwrap().push(format!("{}: par {} terlalu ketat, pilot {}", p.id, p.par, r["t"])); }
            });
        });
        assert!(bad.lock().unwrap().is_empty(), "{:#?}", bad.lock().unwrap());
    }
    #[test]
    fn waktu_terbawa_dan_ulang() {
        let mut g = main_di("pekarangan", 2);
        let awal = g.clock;
        assert_eq!(awal, jatah(&PETA[g.map]));
        // dua-duanya di garis finis
        for i in 0..2 { g.w.balls[i].p = g.w.goal + gundu_fisika::v3(i as f32 * 1.1 - 0.5, 0.5, 0.0); }
        assert!(g.maju(30, &mut vec![]));
        if g.next_map().is_some() {
            assert_eq!(g.ph, Ph::Rest);
            let sisa = g.clock;
            g.action(1, true, &json!({"a": "next"}), &mut vec![]);
            assert!((g.clock - sisa - jatah(&PETA[g.map])).abs() < 1.0, "sisa waktu terbawa");
            for _ in 0..3 { g.detak(&mut vec![]); }
        }
        let m = g.map;
        g.muat(m);
        g.clock = 20.0;
        g.ph = Ph::Main;
        g.maju(3, &mut vec![]);
        assert_eq!(g.ph, Ph::Habis);
        assert!(!g.action(2, false, &json!({"a": "retry"}), &mut vec![]), "hanya host");
        g.action(1, true, &json!({"a": "retry"}), &mut vec![]);
        assert_eq!((g.ph, g.score, g.clock), (Ph::Count, 0, jatah(&PETA[g.map])));
    }
    #[test]
    fn terputus_tidak_mengunci() {
        let mut g = main_di("pekarangan", 3);
        g.w.balls[0].p = g.w.goal + gundu_fisika::v3(0.0, 0.5, 0.0);
        g.maju(6, &mut vec![]);
        assert_eq!(g.ph, Ph::Main, "masih menunggu dua pemain");
        g.online(2, false);
        g.maju(6, &mut vec![]);
        assert_eq!(g.ph, Ph::Main);
        // pemain 3 melamun
        g.maju(60 * 31, &mut vec![]);
        assert_ne!(g.ph, Ph::Main, "papan selesai tanpa yang absen");
    }
    #[test]
    fn durian_mundur_sehabis_menyeruduk() {
        let mut g = main_di("kebun-durian", 1);
        let d = g.w.balls.iter().position(|b| b.kind == 2).unwrap();
        let p = g.w.balls[d].p;
        let jarak = |g: &Gundu| (g.w.balls[0].p - g.w.balls[d].p).len();
        g.w.balls[0].p = p + gundu_fisika::v3(1.6, 0.0, 0.0);
        for _ in 0..180 { g.maju(1, &mut vec![]); if g.w.balls[d].pusing > 0.0 { break; } }
        assert!(g.w.balls[d].pusing > 0.0, "durian harus mengenai bola");
        let kena = jarak(&g);
        // bola yang ditahan di tempat (terpojok) tetap mendapat ruang untuk lolos
        let diam = g.w.balls[0].p;
        for _ in 0..70 { g.maju(1, &mut vec![]); g.w.balls[0].p = diam; g.w.balls[0].v = gundu_fisika::v3(0.0, 0.0, 0.0); }
        assert!(jarak(&g) > kena + 0.8, "{} -> {}", kena, jarak(&g));
    }
    #[test]
    fn input_berurut() {
        let mut g = main_di("pekarangan", 1);
        let run = g.run;
        let kirim = |g: &mut Gundu, s: u64, run: u32| { g.action(1, true, &json!({"a": "in", "run": run, "s": s, "i": [0, -100, 0, -100, 900, "x"]}), &mut vec![]); };
        kirim(&mut g, 1, run);
        kirim(&mut g, 2, run); // tumpang tindih: hanya nomor 4 yang baru
        kirim(&mut g, 9, run + 1); // papan lain
        assert_eq!(g.pl[0].antre.iter().map(|q| q.0).collect::<Vec<_>>(), [1, 2, 3, 4]);
        assert_eq!(g.pl[0].antre[2].1, [1.0, 0.0]);
        g.maju(3, &mut vec![]);
        assert_eq!(g.pl[0].ack, 3);
        assert!(g.w.balls[0].v.z < 0.0);
        for s in 0..20 { kirim(&mut g, 10 + s * 3, run); }
        g.maju(1, &mut vec![]);
        assert!(g.pl[0].antre.len() <= 4, "antrean dipangkas");
    }
    /// save -> load -> langkah yang sama harus menghasilkan keadaan yang sama (dasar prediksi klien)
    #[test]
    fn simpan_muat_setara() {
        for p in PETA.iter() {
            let (mut a, mut b) = (World::new(&p.v, 2).unwrap(), World::new(&p.v, 2).unwrap());
            let (mut s, mut s2) = (vec![], vec![]);
            for k in 0..600 {
                a.balls[0].inp = [(k as f32 / 40.0).sin(), -0.7];
                a.balls[1].inp = [(k as f32 / 25.0).cos(), -0.5];
                a.step();
                if k % 60 == 0 { a.save(&mut s); b.load(&s); for x in 0..2 { b.balls[x].inp = a.balls[x].inp; } let sebelum = a.tick; a.step(); b.step(); assert_eq!(a.tick, sebelum + 1); a.save(&mut s); b.save(&mut s2); for (x, y) in s.iter().zip(&s2) { assert!((x - y).abs() < 0.02, "{} langkah {k}: {x} {y}", p.id); } }
            }
        }
    }
}
