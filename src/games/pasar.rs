//! "Pasar Penyamar": tiap pemain diam-diam menyamar jadi salah satu warga pasar.
//! Giliran: lempar dadu -> pindahkan warga antar-distrik yang bersebelahan (dadu warna / bebas),
//! atau serang warga di distrik yang sama (sisi Serang). Pemain terakhir yang penyamarannya selamat menang.
use super::*;
use std::collections::VecDeque;

pub const CHARS: &[(&str, &str)] = &[
    ("bakso", "Tukang Bakso"), ("jamu", "Ibu Jamu"), ("satpam", "Pak Satpam"), ("kasir", "Mbak Kasir"),
    ("ojek", "Abang Ojek"), ("nenek", "Nenek Sayur"), ("pelukis", "Pelukis Jalanan"), ("badut", "Badut Pasar"),
    ("balon", "Penjual Balon"), ("pramuka", "Kak Pramuka"), ("barista", "Mas Barista"), ("parkir", "Tukang Parkir"),
    ("dangdut", "Biduan Dangdut"), ("batik", "Pedagang Batik"), ("fotografer", "Juru Foto"), ("pesulap", "Pesulap"),
    ("kakek", "Kakek Catur"), ("cukur", "Tukang Cukur"), ("sate", "Tukang Sate"), ("cendol", "Penjual Cendol"),
    ("gorengan", "Penjual Gorengan"), ("martabak", "Abang Martabak"), ("kunci", "Tukang Kunci"), ("penjahit", "Penjahit"),
    ("mahasiswa", "Mahasiswa"), ("vlogger", "Vlogger"), ("dokter", "Dokter"), ("nelayan", "Nelayan"),
    ("petani", "Petani"), ("damkar", "Petugas Damkar"), ("koki", "Chef"), ("penari", "Penari"),
    ("pengamen", "Pengamen"), ("buah", "Penjual Buah"), ("pos", "Pak Pos"), ("atlet", "Atlet Bulu Tangkis"),
    ("guru", "Bu Guru"), ("bangunan", "Kuli Bangunan"), ("mainan", "Penjual Mainan"), ("gamer", "Gamer"),
];

/// Papan 12x12 (2 pemain) sampai 20x20 (8 pemain).
pub fn board_size(players: usize) -> i32 { 12 + ((players.max(2) as i32 - 2) * 4 + 1) / 3 }
const ZONES: [&str; 4] = ["Kuliner", "Wahana", "Lapak", "Panggung"];

/// sisi Alun-alun (persegi di tengah): sekitar 1/3 papan, paritasnya sama dengan papan supaya pas di tengah
pub fn plaza(n: i32) -> i32 { let k = n / 3; if (n - k) % 2 == 0 { k } else { k + 1 } }

/// None = Alun-alun di tengah, menutupi sudut dalam keempat distrik.
/// 0 Kuliner (kiri atas), 1 Wahana (kanan atas), 2 Lapak (kiri bawah), 3 Panggung (kanan bawah)
pub fn zone(n: i32, (r, c): (i32, i32)) -> Option<usize> {
    let (k, m) = (plaza(n), n / 2);
    let a = (n - k) / 2;
    if (a..a + k).contains(&r) && (a..a + k).contains(&c) { return None; }
    if n % 2 == 0 { return Some((r >= m) as usize * 2 + (c >= m) as usize); }
    // papan ganjil: baris & kolom tengah dibagi seperti kincir supaya keempat distrik sama besar
    Some(if r < m && c <= m { 0 } else if r <= m && c > m { 1 } else if r > m && c >= m { 3 } else { 2 })
}

#[derive(Clone, Copy, PartialEq)]
enum Face { Zone(usize), Free, Strike }

/// jatah "singkirkan warga acak" per pemain: 2-4 pemain 3x, 5-6 pemain 2x, 7-8 pemain 1x
fn culls_for(n: usize) -> u8 { match n { 0..=4 => 3, 5..=6 => 2, _ => 1 } }

/// dadu 6 muka: 2 Serang, 1 Bebas, 3 Warna (warna distriknya diacak dari 4 distrik)
fn roll_face() -> Face {
    match fastrand::usize(..6) { 0 | 1 => Face::Strike, 2 => Face::Free, _ => Face::Zone(fastrand::usize(..4)) }
}

impl Face {
    fn key(self) -> String {
        match self { Face::Zone(z) => format!("z{z}"), Face::Free => "free".into(), Face::Strike => "strike".into() }
    }
}

/// distrik bersebelahan (berbagi sisi): Kuliner-Wahana, Kuliner-Lapak, Wahana-Panggung, Lapak-Panggung.
/// Alun-alun (None) di tengah bersebelahan dengan keempat distrik.
pub fn adjacent(a: Option<usize>, b: Option<usize>) -> bool {
    match (a, b) {
        (Some(x), Some(y)) => matches!((x.min(y), x.max(y)), (0, 1) | (0, 2) | (1, 3) | (2, 3)),
        (None, None) => false,
        _ => true,
    }
}

/// Pindah selalu ke lokasi tetangga, tidak pernah di dalam lokasi yang sama.
/// Dadu warna z: warga dari tetangga z masuk ke z, atau warga di z keluar ke tetangganya. Bebas: tetangga mana saja.
fn can_move(f: Face, from: Option<usize>, to: Option<usize>) -> bool {
    adjacent(from, to) && match f { Face::Zone(z) => from == Some(z) || to == Some(z), Face::Free => true, Face::Strike => false }
}

#[derive(PartialEq)]
enum Ph { Roll, Show, Act, Over }

pub struct Pasar {
    ps: Vec<P>,
    n: i32,
    cast: Vec<usize>, // indeks ke CHARS; indeks warga di game = posisi di vektor ini
    pos: Vec<(i32, i32)>,
    alive_c: Vec<bool>,
    own: Vec<usize>,
    alive_p: Vec<bool>,
    kills: Vec<i64>,
    turn_no: u64,     // jumlah giliran yang sudah lewat (untuk umur jejak tersingkir)
    died: Vec<u64>,   // turn_no saat warga tersingkir (u64::MAX = masih hidup)
    culls: Vec<u8>, // sisa jatah "singkirkan warga acak" per pemain (hanya warga biasa, tidak pernah penyamaran pemain)
    out: Vec<u32>,
    cur: usize,
    face: Option<Face>,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    turn_ms: u64,
    log: VecDeque<String>,
    seq: u64, // nomor aksi, supaya klien bisa memutar animasi
    show_ms: u64,             // jeda setelah melempar supaya hasil dadu terlihat
    resume: Option<Instant>,  // batas waktu giliran yang dilanjutkan setelah jeda
    trail: Option<(usize, Vec<(i32, i32)>, u64)>, // gerakan terakhir: warga, jalur petak, seq
    by: Vec<Option<(u32, bool)>>, // jejak tersingkir per warga: (id penyerang, lewat tuduhan?)
}

impl Pasar {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let size = board_size(n);
        // tiap pemain "setara" `crowd` warga (default 5), dipilih acak dari semua potret
        let count = (n * num(s, "crowd", 5, 3, 5) as usize).clamp(n + 2, CHARS.len());
        let mut cast: Vec<usize> = (0..CHARS.len()).collect();
        fastrand::shuffle(&mut cast);
        cast.truncate(count);
        // warga disebar acak di distrik (bukan di Alun-alun), merata per distrik
        let mut cells: Vec<Vec<(i32, i32)>> = vec![vec![]; 4];
        for r in 0..size { for c in 0..size { if let Some(z) = zone(size, (r, c)) { cells[z].push((r, c)); } } }
        cells.iter_mut().for_each(|v| fastrand::shuffle(v));
        let pos: Vec<(i32, i32)> = (0..count).map(|i| cells[i % 4].pop().unwrap()).collect();
        let mut ids: Vec<usize> = (0..count).collect();
        fastrand::shuffle(&mut ids);
        let turn_ms = num(s, "turn", 45, 15, 120) * 1000;
        Pasar {
            n: size, cast, alive_c: vec![true; count], own: ids[..n].to_vec(), alive_p: vec![true; n], kills: vec![0; n], culls: vec![culls_for(n); n], turn_no: 0, died: vec![u64::MAX; count], out: vec![], cur: 0, face: None, ph: Ph::Roll,
            until: after(turn_ms), total: turn_ms, turn_ms, log: VecDeque::new(), seq: 0, show_ms: num(s, "show", 1500, 0, 3000), resume: None, trail: None, by: vec![None; count], pos, ps,
        }
    }

    fn say(&mut self, s: String) {
        self.log.push_front(s);
        self.log.truncate(40);
        self.seq += 1;
    }
    fn cname(&self, c: usize) -> &'static str { CHARS[self.cast[c]].1 }
    fn zname(&self, p: (i32, i32)) -> &'static str { zone(self.n, p).map_or("Alun-alun", |z| ZONES[z]) }

    fn next_turn(&mut self) {
        if self.alive_p.iter().filter(|a| **a).count() <= 1 {
            self.ph = Ph::Over;
            self.until = None;
            return;
        }
        self.turn_no += 1;
        let n = self.ps.len();
        for k in 1..=n {
            let i = (self.cur + k) % n;
            if self.alive_p[i] { self.cur = i; break; }
        }
        self.face = None;
        self.ph = Ph::Roll;
        self.until = after(self.turn_ms);
        self.total = self.turn_ms;
    }

    /// petak kosong tujuan yang sah untuk warga c dengan dadu f (langsung pindah, tanpa batas langkah)
    fn dests(&self, f: Face, c: usize) -> Vec<(i32, i32)> {
        let from = zone(self.n, self.pos[c]);
        let busy: std::collections::HashSet<(i32, i32)> = self.pos.iter().zip(&self.alive_c).filter(|(_, a)| **a).map(|(p, _)| *p).collect();
        (0..self.n).flat_map(|r| (0..self.n).map(move |c| (r, c)))
            .filter(|p| !busy.contains(p) && can_move(f, from, zone(self.n, *p))).collect()
    }

    /// warga lain yang bisa diserang penyamaran `mine`: di lokasi yang sama (Alun-alun juga, sama seperti distrik)
    fn targets(&self, mine: usize) -> Vec<usize> {
        let z = zone(self.n, self.pos[mine]);
        (0..self.cast.len()).filter(|&c| c != mine && self.alive_c[c] && zone(self.n, self.pos[c]) == z).collect()
    }

    /// Masuk fase aksi. Tidak ada tombol lewati: hasil yang tidak butuh pilihan langsung dijalankan.
    /// Serang tapi sendirian di lokasinya (distrik atau Alun-alun) = bunuh diri (penyamaranmu tersingkir).
    fn enter_act(&mut self) {
        self.ph = Ph::Act;
        let (me, f) = (self.cur, self.face.unwrap_or(Face::Free));
        let name = self.ps[me].name.clone();
        let mine = self.own[me];
        if f == Face::Strike {
            if self.targets(mine).is_empty() {
                let (c, zn) = (self.cname(mine), self.zname(self.pos[mine]));
                self.eliminate(mine, false);
                self.say(format!("💀 {name} dapat Serang! tapi sendirian di {zn}, jadi bunuh diri. Ternyata dia {c}!"));
                return self.next_turn();
            }
        } else if (0..self.cast.len()).all(|c| !self.alive_c[c] || self.dests(f, c).is_empty()) {
            self.say(format!("😶 Tidak ada warga yang bisa dipindahkan {name}"));
            self.next_turn();
        }
    }

    /// karakter c disingkirkan; kalau milik pemain, pemain itu tersingkir
    fn eliminate(&mut self, c: usize, accuse: bool) -> Option<usize> {
        self.alive_c[c] = false;
        self.died[c] = self.turn_no;
        self.by[c] = Some((self.ps[self.cur].id, accuse));
        let j = self.own.iter().position(|&o| o == c)?;
        self.alive_p[j] = false;
        self.out.push(self.ps[j].id);
        Some(j)
    }
}

impl Game for Pasar {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        if self.ps[self.cur].id != from || self.ph == Ph::Over { return false; }
        let me = self.cur;
        let name = self.ps[me].name.clone();
        let count = self.cast.len();
        let ci = |k: &str| a[k].as_u64().map(|x| x as usize).filter(|&x| x < count);
        match (a["a"].as_str(), &self.ph) {
            (Some("roll"), Ph::Roll) => {
                let f = roll_face();
                self.face = Some(f);
                if self.show_ms > 0 {
                    // waktu giliran tidak berkurang selama jeda
                    self.resume = self.until.map(|u| u + std::time::Duration::from_millis(self.show_ms));
                    self.ph = Ph::Show;
                    self.until = after(self.show_ms);
                }
                self.say(format!("🎲 {name} melempar dadu: {}", match f {
                    Face::Zone(z) => format!("Warna, terpilih distrik {}", ZONES[z]), Face::Free => "Bebas".into(), Face::Strike => "Serang!".into(),
                }));
                if self.show_ms == 0 { self.enter_act(); }
                true
            }
            (Some("move"), Ph::Act) => {
                let (Some(c), Some(f)) = (ci("c"), self.face) else { return false };
                let to = (a["to"][0].as_i64().unwrap_or(-1) as i32, a["to"][1].as_i64().unwrap_or(-1) as i32);
                if !self.alive_c[c] || !self.dests(f, c).contains(&to) { return false; }
                let path = vec![self.pos[c], to];
                self.pos[c] = to;
                self.trail = Some((c, path, self.seq + 1));
                self.say(format!("🚶 {name} memindahkan {} ke {}", self.cname(c), self.zname(to)));
                self.next_turn();
                true
            }
            // Serang hanya lewat sisi "Serang" (dadu warna = pindah saja)
            // pengganti lewati: singkirkan 1 warga biasa acak (jatah per pemain, tidak pernah mengenai penyamaran pemain)
            (Some("cull"), Ph::Act) if self.culls[me] > 0 => {
                let npc: Vec<usize> = (0..count).filter(|&c| self.alive_c[c] && !self.own.contains(&c)).collect();
                if npc.is_empty() { return false; }
                let c = npc[fastrand::usize(..npc.len())];
                self.culls[me] -= 1;
                self.alive_c[c] = false;
                self.died[c] = self.turn_no;
                self.by[c] = Some((self.ps[me].id, false));
                let left = self.culls[me];
                self.say(format!("🎯 {name} menyingkirkan warga acak: {} di {} (warga biasa). Sisa jatahnya {left}x.", self.cname(c), self.zname(self.pos[c])));
                self.next_turn();
                true
            }
            (Some("strike"), Ph::Act) => {
                let Some(t) = ci("c") else { return false };
                let mine = self.own[me];
                let z = zone(self.n, self.pos[mine]);
                if self.face != Some(Face::Strike) || t == mine || !self.alive_c[t] || zone(self.n, self.pos[t]) != z { return false; }
                match self.eliminate(t, false) {
                    Some(j) => {
                        self.kills[me] += 1;
                        let v = self.ps[j].name.clone();
                        self.say(format!("🗡️ {name} menyerang {} di {}, ternyata itu {v}! {v} tersingkir.", self.cname(t), self.zname(self.pos[t])));
                    }
                    None => self.say(format!("🗡️ {name} menyerang {} di {}, ternyata cuma warga biasa.", self.cname(t), self.zname(self.pos[t]))),
                }
                self.next_turn();
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        if self.ph == Ph::Over { return; }
        if self.ph == Ph::Show {
            self.until = self.resume.take().or_else(|| after(self.turn_ms));
            return self.enter_act();
        }
        // waktu habis: tidak ada skip, aksi dipilihkan acak (lempar dadu / pindah / serang)
        let (id, name) = (self.ps[self.cur].id, self.ps[self.cur].name.clone());
        self.say(format!("⏰ Waktu {name} habis, aksinya dipilihkan acak"));
        if let Some(a) = self.bot(id, 1) { self.action(id, false, &a, &mut vec![]); }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    /// Bot hanya memakai info publik + penyamarannya sendiri (sama seperti view() miliknya).
    fn bot(&self, id: u32, level: u8) -> Option<Value> {
        let me = self.cur;
        if self.ps[me].id != id || self.ph == Ph::Over { return None; }
        let mine = self.own[me];
        let pick = |v: &[usize]| v[fastrand::usize(..v.len())];
        match self.ph {
            Ph::Roll => Some(json!({"a": "roll"})),
            Ph::Act => {
                let f = self.face?;
                // serang wajib (kasus sendirian sudah ditangani enter_act)
                if f == Face::Strike {
                    let targets = self.targets(mine);
                    return (!targets.is_empty()).then(|| json!({"a": "strike", "c": pick(&targets)}));
                }
                let movable: Vec<usize> = (0..self.cast.len()).filter(|&c| self.alive_c[c] && !self.dests(f, c).is_empty()).collect();
                if movable.is_empty() { return None; }
                // tidak selalu menggerakkan penyamaran sendiri, supaya tidak ketahuan
                let own_p = match level { 1 => 0.0, 2 => 0.35, _ => 0.5 };
                let c = if movable.contains(&mine) && fastrand::f64() < own_p { mine } else { pick(&movable) };
                let dests = self.dests(f, c);
                let to = if c == mine && level >= 3 {
                    // sulit: lokasi sepi tapi jangan sendirian (bisa bunuh diri saat Serang)
                    let crowd = |p: (i32, i32)| {
                        let z = zone(self.n, p);
                        match (0..self.cast.len()).filter(|&k| k != c && self.alive_c[k] && zone(self.n, self.pos[k]) == z).count() as i32 { 0 => 99, n => n }
                    };
                    *dests.iter().min_by_key(|&&p| crowd(p))?
                } else {
                    dests[fastrand::usize(..dests.len())]
                };
                Some(json!({"a": "move", "c": c, "to": [to.0, to.1]}))
            }
            Ph::Show | Ph::Over => None,
        }
    }

    fn view(&self, me: u32) -> Value {
        let mi = self.ps.iter().position(|p| p.id == me);
        let round = self.alive_p.iter().filter(|a| **a).count().max(1) as u64;
        let mark = |c: usize| !self.alive_c[c] && self.turn_no.saturating_sub(self.died[c]) < 2 * round;
        let over = self.ph == Ph::Over;
        // pemilik karakter hanya dibuka kalau: milik sendiri, terbongkar, tersingkir, atau game selesai
        let owner = |c: usize| -> Value {
            match self.own.iter().position(|&o| o == c) {
                Some(j) if over || Some(j) == mi || !self.alive_p[j] => json!(self.ps[j].id),
                _ => Value::Null,
            }
        };
        json!({
            "phase": match self.ph { Ph::Roll => "roll", Ph::Show => "show", Ph::Act => "act", Ph::Over => "over" },
            "cur": self.ps[self.cur].id,
            "face": self.face.map(Face::key),
            "size": self.n, "culls": mi.map(|i| self.culls[i]),
            "my_char": mi.map(|i| self.own[i]),
            "chars": self.cast.iter().map(|&ci| CHARS[ci]).enumerate().map(|(i, (k, n))| json!({
                "i": i, "key": k, "name": n, "r": self.pos[i].0, "c": self.pos[i].1, "alive": self.alive_c[i], "owner": owner(i),
                "by": self.by[i].map(|b| b.0), "mark": mark(i), "tuduh": self.by[i].is_some_and(|b| b.1),
            })).collect::<Vec<_>>(),
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "alive": self.alive_p[i], "culls": self.culls[i],
            })).collect::<Vec<_>>(),
            "log": self.log, "seq": self.seq,
            "trail": self.trail.as_ref().map(|(c, p, s)| json!({"c": c, "path": p, "seq": s})),
            "winner": if over { json!(self.alive_p.iter().position(|a| *a).map(|i| self.ps[i].id)) } else { Value::Null },
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        if self.ph != Ph::Over { return None; }
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| self.kills[i] * 2 + if self.alive_p[i] { 5 } else { 0 }).collect();
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn bot_main_sampai_selesai() {
        for (n, level) in [(2, 1), (4, 2), (8, 3), (5, 3)] {
            let ps: Vec<P> = (1..=n).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = Pasar::new(ps, &json!({"show": 0}));
            let mut steps = 0;
            while g.result().is_none() {
                steps += 1;
                assert!(steps < 20000, "game bot harus selesai");
                let id = g.ps[g.cur].id;
                let a = g.bot(id, level).expect("giliran bot selalu punya aksi");
                assert!(g.action(id, false, &a, &mut vec![]), "aksi bot harus sah: {a}");
            }
        }
    }
    #[test]
    fn papan() {
        assert_eq!((2..=8).map(board_size).collect::<Vec<_>>(), [12, 13, 15, 16, 17, 19, 20]);
        assert_eq!((12..=20).map(plaza).collect::<Vec<_>>(), [4, 5, 4, 5, 6, 5, 6, 7, 6]);
        // papan genap 12x12: Alun-alun 4x4 di baris/kolom 4-7, distrik bersentuhan langsung di luarnya
        assert_eq!(zone(12, (0, 0)), Some(0));
        assert_eq!(zone(12, (0, 11)), Some(1));
        assert_eq!(zone(12, (11, 0)), Some(2));
        assert_eq!(zone(12, (11, 11)), Some(3));
        assert_eq!(zone(12, (5, 2)), Some(0));
        assert_eq!(zone(12, (6, 2)), Some(2));
        assert_eq!(zone(12, (4, 4)), None);
        assert_eq!(zone(12, (7, 7)), None);
        assert_eq!(zone(12, (3, 7)), Some(1));
        // papan ganjil 13x13: Alun-alun 5x5, baris/kolom tengah dibagi kincir
        assert_eq!(zone(13, (6, 0)), Some(2));
        assert_eq!(zone(13, (0, 6)), Some(0));
        assert_eq!(zone(13, (6, 12)), Some(1));
        assert_eq!(zone(13, (12, 6)), Some(3));
        assert_eq!(zone(13, (5, 7)), None);
        // setiap distrik sama besar
        for n in 12..=20 {
            let mut cnt = [0; 4];
            for r in 0..n { for c in 0..n { if let Some(z) = zone(n, (r, c)) { cnt[z] += 1; } } }
            assert!(cnt.iter().all(|&x| x == cnt[0] && x > 0), "n={n} {cnt:?}");
        }
        assert_eq!(CHARS.len(), 40);
    }

    #[test]
    fn skala() {
        let ps = |n: u32| (1..=n).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        for (n, size, count) in [(2, 12, 10), (4, 15, 20), (8, 20, 40)] {
            let g = Pasar::new(ps(n), &json!({"show": 0}));
            assert_eq!((g.n, g.cast.len()), (size, count));
            assert!(g.pos.iter().all(|&p| zone(g.n, p).is_some()), "awal tidak ada di Alun-alun");
            let mut u = g.pos.clone();
            u.sort();
            u.dedup();
            assert_eq!(u.len(), count, "tidak ada petak dobel");
        }
        assert_eq!(Pasar::new(ps(3), &json!({"crowd": 3})).cast.len(), 9);
    }

    #[test]
    fn aturan_pindah_dan_serang() {
        // tetangga: Lapak (2) bersebelahan dengan Kuliner (0), Panggung (3), dan Alun-alun; tidak dengan Wahana (1)
        assert!(adjacent(Some(2), Some(0)) && adjacent(Some(2), Some(3)) && adjacent(Some(2), None) && adjacent(None, Some(1)));
        assert!(!adjacent(Some(2), Some(1)) && !adjacent(Some(0), Some(3)) && !adjacent(Some(2), Some(2)) && !adjacent(None, None));
        let ps = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        let mut g = Pasar::new(ps, &json!({"show": 0}));
        // 12x12: Kuliner (0,0), Wahana (0,11), Lapak (11,0), Panggung (11,11), Alun-alun (5,5)
        g.pos = vec![(0, 0), (0, 11), (11, 0), (11, 11), (5, 5), (0, 1), (0, 2), (0, 3), (1, 1), (1, 2)];
        let mv = |g: &mut Pasar, id: u32, f: Face, c: usize, to: (i32, i32)| {
            g.ph = Ph::Act;
            g.cur = (id - 1) as usize;
            g.face = Some(f);
            g.action(id, false, &json!({"a": "move", "c": c, "to": [to.0, to.1]}), &mut vec![])
        };
        let lapak = Face::Zone(2);
        assert!(!mv(&mut g, 1, lapak, 1, (10, 0)), "Wahana tidak bersebelahan dengan Lapak");
        assert!(!mv(&mut g, 1, lapak, 2, (10, 1)), "tidak boleh pindah di dalam Lapak");
        assert!(!mv(&mut g, 1, lapak, 3, (0, 10)), "dadu Lapak: Panggung ke Wahana tidak menyentuh Lapak");
        assert!(mv(&mut g, 1, lapak, 0, (10, 1)), "Kuliner langsung pindah ke petak mana saja di Lapak");
        assert!(mv(&mut g, 2, lapak, 2, (11, 7)), "dari Lapak keluar ke Panggung");
        assert!(mv(&mut g, 1, lapak, 4, (9, 2)), "dari Alun-alun masuk ke Lapak");
        assert!(mv(&mut g, 2, Face::Free, 3, (5, 6)), "dadu bebas: ke tetangga mana saja (Panggung -> Alun-alun)");
        assert!(!mv(&mut g, 1, Face::Free, 5, (1, 3)), "dadu bebas juga tidak boleh di distrik yang sama");
        assert!(!mv(&mut g, 1, Face::Strike, 5, (0, 6)), "sisi Serang tidak bisa dipakai pindah");
        // serang hanya lewat sisi Serang, ke warga sedistrik
        let mine = g.own[0];
        let t = (0..g.cast.len()).find(|&c| c != mine && c != g.own[1]).unwrap();
        g.pos[mine] = (3, 0);
        g.pos[t] = (3, 1); // sama-sama di Kuliner
        let hit = |g: &mut Pasar, f: Face| { g.ph = Ph::Act; g.cur = 0; g.face = Some(f); g.action(1, false, &json!({"a": "strike", "c": t}), &mut vec![]) };
        assert!(!hit(&mut g, Face::Zone(0)), "dadu warna distrik sendiri tidak bisa menyerang");
        assert!(hit(&mut g, Face::Strike), "sisi Serang menyerang warga sedistrik");
        assert_eq!(g.view(1)["chars"][t]["by"], json!(1), "jejak serangan mencatat penyerang");
        assert!(!g.action(1, false, &json!({"a": "accuse", "id": 2, "c": 0}), &mut vec![]), "tidak ada tuduhan");
        assert!(!mv(&mut g, 1, lapak, 5, (0, 0)) && !g.action(1, false, &json!({"a": "pass"}), &mut vec![]), "tidak ada lewati");
    }

    #[test]
    fn jejak_hilang_setelah_2_ronde() {
        let ps = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        let mut g = Pasar::new(ps, &json!({"show": 0}));
        g.ph = Ph::Act;
        g.cur = 0;
        g.face = Some(Face::Zone(0));
        assert!(g.action(1, false, &json!({"a": "cull"}), &mut vec![]));
        let c = (0..g.cast.len()).find(|&c| !g.alive_c[c]).unwrap();
        // 3 pemain hidup: 1 ronde = 3 giliran; jejak tampil sampai 2 ronde (6 giliran) lewat
        for k in 1..6 { assert_eq!(g.view(1)["chars"][c]["mark"], json!(true), "giliran ke-{k}"); g.next_turn(); }
        g.next_turn();
        assert_eq!(g.view(1)["chars"][c]["mark"], json!(false), "jejak hilang setelah 2 ronde");
    }

    #[test]
    fn dadu_enam_muka() {
        let mut k = [0usize; 3]; // serang, bebas, warna
        for _ in 0..60_000 { k[match roll_face() { Face::Strike => 0, Face::Free => 1, Face::Zone(_) => 2 }] += 1; }
        // 2/6, 1/6, 3/6
        assert!((19_000..21_000).contains(&k[0]) && (9_000..11_000).contains(&k[1]) && (29_000..31_000).contains(&k[2]), "{k:?}");
    }

    #[test]
    fn singkirkan_warga_acak() {
        let ps = (1..=2).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        let mut g = Pasar::new(ps, &json!({"show": 0}));
        let cull = |g: &mut Pasar, id: u32| { g.ph = Ph::Act; g.cur = (id - 1) as usize; g.face = Some(Face::Zone(0)); g.action(id, false, &json!({"a": "cull"}), &mut vec![]) };
        for k in 0..3 {
            let before = g.alive_c.iter().filter(|a| **a).count();
            assert!(cull(&mut g, 1), "jatah p1 ke-{}", k + 1);
            assert_eq!(g.alive_c.iter().filter(|a| **a).count(), before - 1);
            assert!(g.alive_p.iter().all(|a| *a), "tidak pernah mengenai penyamaran pemain");
            assert!(g.own.iter().all(|&o| g.alive_c[o]));
        }
        assert!(!cull(&mut g, 1), "jatah p1 habis setelah 3x");
        assert_eq!(g.view(1)["culls"], json!(0));
        assert_eq!(g.view(2)["culls"], json!(3), "jatah per pemain, p2 masih utuh");
        assert!(cull(&mut g, 2));
        assert_eq!((culls_for(2), culls_for(4), culls_for(5), culls_for(6), culls_for(7), culls_for(8)), (3, 3, 2, 2, 1, 1));
        // warga biasa habis -> tidak bisa, walau masih ada jatah
        let n = g.cast.len();
        for c in 0..n { if !g.own.contains(&c) { g.alive_c[c] = false; } }
        assert!(!cull(&mut g, 2));
    }

    #[test]
    fn serang_sendirian_bunuh_diri() {
        let ps = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        let mut g = Pasar::new(ps, &json!({"show": 0}));
        let n = g.cast.len();
        let mine = g.own[0];
        // semua warga lain di Panggung, penyamaran p1 sendirian di Kuliner
        let mut k = 0;
        for c in 0..n { if c != mine { g.pos[c] = (11 - (k / 5) as i32, 11 - (k % 5) as i32); k += 1; } }
        g.pos[mine] = (0, 0);
        g.cur = 0;
        g.face = Some(Face::Strike);
        g.enter_act();
        assert!(!g.alive_p[0] && !g.alive_c[mine], "sendirian saat Serang = bunuh diri");
        assert!(g.log[0].contains("bunuh diri"));
        assert_eq!(g.cur, 1, "giliran lanjut");
        // Alun-alun sama seperti distrik: ada warga lain di sana -> wajib menyerangnya
        let mine2 = g.own[1];
        let other = (0..n).find(|&c| c != mine2 && g.alive_c[c] && !g.own.contains(&c)).unwrap();
        g.pos[mine2] = (5, 5);
        g.pos[other] = (5, 6);
        g.face = Some(Face::Strike);
        g.enter_act();
        assert!(g.ph == Ph::Act && g.cur == 1 && g.targets(mine2) == vec![other], "di Alun-alun tetap menyerang");
        assert!(g.action(2, false, &json!({"a": "strike", "c": other}), &mut vec![]));
        assert!(!g.alive_c[other] && g.cur == 2);
        // waktu habis saat harus menyerang: dipilihkan otomatis, tidak dilewati
        let mine3 = g.own[2];
        let t = (0..n).find(|&c| c != mine3 && g.alive_c[c] && zone(g.n, g.pos[c]) == Some(3)).unwrap();
        g.pos[mine3] = (10, 6);
        g.face = Some(Face::Strike);
        g.ph = Ph::Act;
        let before = g.alive_c.iter().filter(|a| **a).count();
        g.tick(&mut vec![]);
        assert_eq!(g.alive_c.iter().filter(|a| **a).count(), before - 1, "serangan otomatis saat waktu habis (target contoh {t})");
    }
}
