//! "Kubiku Kart": balap kart 3D real-time (2-8 pemain, bisa lawan bot) dengan karakter, item, dan lintasan orisinal.
//! Server memegang fisika penuh: 80 Hz (4 langkah per tick 50 ms), snapshot 20 Hz.
//! Mekanik: rakit kart (kendaraan + roda + glider menentukan sifat; pembalap hanya tampilan), start turbo, lompat + drift
//! 3 tingkat, tanjakan + trik, terbang dengan glider, slipstream, Kubik (kecepatan puncak), 16 senjata energi yang
//! peluangnya ikut peringkat, rintangan bergerak, dan tumbukan solid antar-kart.
use super::*;
use std::collections::HashSet;
use std::f32::consts::{PI, TAU};
use std::sync::LazyLock;

const TICK_MS: u64 = 50;
const SUBSTEPS: usize = 4;
const DT: f32 = (TICK_MS as f32 / 1000.0) / SUBSTEPS as f32;
const SEG_LEN: f32 = 5.6; // jarak antartitik lintasan
const START_ZONE: usize = 30; // segmen di sekitar garis start (untuk hitung lap)
const BOX_ROWS: usize = 7;
const GEM_ROWS: usize = 10;
const BODY_R: f32 = 1.22; // badan kart = 2 lingkaran (depan & belakang)
const BODY_OFF: f32 = 0.88;
const WALL_PAD: f32 = 1.45;
const SHOULDER: f32 = 5.5;
const OPEN_W: f32 = 2.6; // bahu sempit di tepi tanpa pagar; lewat dari ini = jatuh
const RISE: f32 = 1.4; // skala tinggi lintasan
const PIT: f32 = 60.0; // "tanah" di atas jurang dianggap sedalam ini
const FALL_S: f32 = 2.0; // jatuh 1 detik, lalu 1 detik diturunkan dengan glider
const GRAVITY: f32 = 30.0;
const RAMP_LEN: f32 = 2.2; // panjang tanjakan (dalam segmen)
const RAMP_H: f32 = 3.0;
const FLOW: f32 = 7.5; // dorongan arus samping, unit per detik
const BOX_RESPAWN: f32 = 4.0;
const GEM_RESPAWN: f32 = 9.0;
const MAX_GEMS: u8 = 10;
const ROULETTE_S: f32 = 1.1;
const MAX_HAZARDS: usize = 30;
const WAVE_SPD: f32 = 80.0;
const WAVE_MAX: f32 = 30.0;
const PICK_MS: i64 = 45_000;
const REST_MS: i64 = 15_000; // tur: melihat klasemen sebelum balapan berikutnya
const TOUR: usize = 3; // jumlah balapan dalam satu tur
const PTS: [u32; 8] = [10, 8, 6, 5, 4, 3, 2, 1]; // poin tur per posisi finis
const RARE_S: f32 = 18.0; // jeda antar senjata langka (bola emas & sinar penyusut) untuk seluruh balapan
const MAX_RACE_MS: u64 = 900_000;
const FINISH_WAIT_MS: u64 = 30_000;
const DRIFT_T: [f32; 3] = [0.6, 1.25, 2.2]; // ambang tiap tingkat drift, dipercepat sifat Turbo
const DRIFT_BOOST: [f32; 3] = [0.6, 1.25, 2.1];
const DRIFT_K: f32 = 1.24; // dorongan drift lebih lembut daripada roket dan pelat dorong
const BOOST_K: f32 = 1.34;
const TURN_DRAG: f32 = 0.12; // laju yang hilang saat setir penuh tanpa drift

/// kelas mesin: (cc, laju dasar). Sama dengan CC di kartChars.js
const CCS: [(u32, f32); 5] = [(50, 31.0), (100, 38.0), (150, 45.0), (200, 53.0), (250, 61.0)];

const ITEM_NONE: u8 = 0;
const ROKET: u8 = 1; // dorongan, 1 atau 3 kali pakai
const REAKTOR: u8 = 2; // dorongan tanpa batas selama 7 detik
const SLIME: u8 = 3; // jebakan licin di belakang, 1 atau 3
const BOLA: u8 = 4; // meluncur lurus, memantul di pagar, 1 atau 3
const KEJAR: u8 = 5; // mengejar pembalap di depan, 1 atau 3
const EMAS: u8 = 6; // terbang ke pembalap nomor 1 lalu meledak
const API: u8 = 7; // 8 bola api kecil
const CUMI: u8 = 8; // drone yang menyemprot tinta ke semua yang di depan
const PERISAI: u8 = 9; // menangkis 1 serangan
const NOVA: u8 = 10; // kebal + cepat
const PENYUSUT: u8 = 11; // semua lawan mengecil, melambat, dan kehilangan senjata
const BOM: u8 = 12; // dilempar ke depan (rem: dijatuhkan), ledakan luas
const PULSA: u8 = 13; // gelombang dekat yang juga menghapus proyektil, termasuk bola emas
const METEOR: u8 = 14; // autopilot super cepat untuk yang tertinggal jauh, berhenti begitu rombongan depan tersusul
const CAKRAM: u8 = 15; // meluncur lalu kembali, 3 kali
const SILUMAN: u8 = 16; // tembus pandang + mencuri senjata lawan

fn item_key(id: u8) -> &'static str {
    ["", "roket", "reaktor", "slime", "bola", "kejar", "emas", "api", "cumi", "perisai", "nova", "penyusut", "bom", "pulsa", "meteor", "cakram", "siluman"][id as usize]
}

// bit efek di snapshot (sama dengan FX di kartEngine.js)
const FX_BOOST: u16 = 1;
const FX_NOVA: u16 = 1 << 1;
const FX_PERISAI: u16 = 1 << 2;
const FX_SPIN: u16 = 1 << 3;
const FX_KECIL: u16 = 1 << 4;
const FX_GLIDE: u16 = 1 << 5;
const FX_WRONG: u16 = 1 << 6;
const FX_AIR: u16 = 1 << 7;
const FX_TRICK: u16 = 1 << 8;
const FX_DRAFT: u16 = 1 << 9;
const FX_SILUMAN: u16 = 1 << 10;
const FX_TINTA: u16 = 1 << 11;
const FX_FALL: u16 = 1 << 12;
const FX_METEOR: u16 = 1 << 13;
const FX_INCAR: u16 = 1 << 14; // ada proyektil pemburu yang mengincar
const FX_SERET: u16 = 1 << 15; // senjata ditahan di belakang kart sebagai tameng

const N_CHARS: usize = 8; // pembalap hanya tampilan

/// Komponen kart: nama, keterangan, sifat [laju, akselerasi, kendali, traksi, bobot, turbo]. Kendaraan berisi nilai dasar (3 = netral),
/// roda dan glider menambah atau mengurangi. Klien menerima tabel ini lewat `view` saat fase rakit; modelnya di kartModels.js.
type Part = (&'static str, &'static str, [f32; 6]);
const VEHICLES: [Part; 8] = [
    ("Kubus Klasik", "Mobil serbabisa, cocok untuk semua lintasan", [3.0, 3.0, 3.0, 3.0, 3.0, 3.0]),
    ("Jip Rimba", "Mobil kekar, tak gentar lumpur dan pasir", [2.75, 2.25, 2.25, 4.5, 4.0, 2.25]),
    ("Bemo Kilat", "Mobil roda tiga yang ringan dan lincah", [2.25, 4.0, 4.0, 2.75, 2.25, 3.75]),
    ("Kilat GT", "Mobil ceper dengan laju puncak tinggi", [4.25, 2.0, 2.75, 2.25, 3.75, 2.25]),
    ("Bebek Gesit", "Motor ringan, cepat melesat dari diam", [2.0, 4.75, 4.25, 2.5, 1.5, 4.25]),
    ("Skuter Retro", "Motor santai yang enak dibelokkan", [2.75, 3.5, 4.0, 2.5, 2.25, 3.75]),
    ("Trail Lumpur", "Motor jangkung untuk jalan rusak", [2.5, 3.5, 3.25, 4.25, 1.75, 3.0]),
    ("Moge Baja", "Motor besar, berat, dan paling kencang", [4.5, 1.75, 2.0, 2.5, 4.25, 2.0]),
];
const BIKE_FROM: usize = 4; // mulai indeks ini kendaraannya motor
const WHEELS: [Part; 6] = [
    ("Standar", "Seimbang", [0.0; 6]),
    ("Slik Balap", "Kencang di aspal, licin di tanah", [0.75, -0.25, 0.25, -1.0, 0.25, 0.25]),
    ("Raksasa", "Melindas apa saja, tapi berat", [-0.25, -0.5, -0.75, 1.25, 0.75, -0.5]),
    ("Mungil", "Cepat tancap gas dan gampang belok", [-0.75, 1.0, 0.75, -0.5, -0.5, 0.75]),
    ("Tapak Kasar", "Cengkeraman kuat di luar jalan", [0.0, -0.25, -0.25, 1.0, 0.25, -0.25]),
    ("Donat Empuk", "Ringan dan responsif", [-0.25, 0.5, 0.25, 0.25, -0.5, 0.5]),
];
const GLIDERS: [Part; 5] = [
    ("Layang-Layang", "Seimbang dan ringan", [0.0; 6]),
    ("Parasut", "Tenang di udara, cepat pulih", [-0.25, 0.5, 0.0, 0.25, -0.25, 0.25]),
    ("Sayap Jet", "Menambah laju puncak", [0.5, -0.25, -0.25, -0.25, 0.25, -0.25]),
    ("Sayap Elang", "Menukik dan berbelok tajam", [0.25, -0.25, 0.5, -0.25, 0.0, 0.0]),
    ("Capung Neon", "Kecil dan gesit", [-0.25, 0.25, 0.25, 0.0, -0.5, 0.5]),
];

fn kit_stats(v: usize, w: usize, g: usize) -> [f32; 6] { std::array::from_fn(|i| VEHICLES[v].2[i] + WHEELS[w].2[i] + GLIDERS[g].2[i]) }

#[derive(Clone, Copy)]
struct Pt { x: f32, y: f32, z: f32, hw: f32, tx: f32, tz: f32, rx: f32, rz: f32 }

struct Pad { x: f32, y: f32, z: f32, yaw: f32, seg: usize, lat: f32 }

/// kotak item atau Kubik: `cd` > 0 = sedang diambil
struct Pick { x: f32, y: f32, z: f32, seg: usize, lat: f32, cd: f32 }

/// Rintangan yang mondar-mandir melintang jalan. Posisinya fungsi waktu saja, jadi klien menghitung sendiri tanpa data snapshot.
#[derive(Clone, Copy)]
struct Mover { seg: usize, kind: u8, amp: f32, period: f32, phase: f32, r: f32 }

struct Track {
    id: &'static str,
    name: &'static str,
    grip: f32,
    pts: Vec<Pt>,
    pads: Vec<Pad>,
    boxes: Vec<Pick>,
    gems: Vec<Pick>,
    movers: Vec<Mover>,
    ramps: Vec<usize>,         // tanjakan biasa + peluncur
    gaps: Vec<(usize, usize)>, // jurang biasa + jalur terbang
    glides: Vec<(usize, usize)>, // dari, sampai (bagian tanpa jalan saja)
    rings: Vec<Pad>,           // cincin angin di jalur terbang
    holes: Vec<Pad>, // lubang bundar; yaw = radius
    spec: &'static Spec,
    bend: Vec<f32>, // kelengkungan (radian per unit), untuk bot
}

/// Satu lintasan = satu berkas kart_tracks/<id>.json. Semua angka selain `way` memakai nomor segmen;
/// samping: negatif = kiri, positif = kanan (pecahan setengah lebar)
#[derive(serde::Deserialize)]
struct Spec {
    id: String,
    name: String,
    grip: f32,
    song: String, // lagu latar (nama berkas m-<song>.mp3)
    way: Vec<(f32, f32, f32, f32, f32)>, // sudut lintasan: x, y, z, setengah lebar, radius tikungan. Start di (0, 0) menghadap +z
    ramps: Vec<usize>,
    gaps: Vec<(usize, usize)>,               // jurang: dari, sampai
    pads: Vec<(usize, f32)>,
    movers: Vec<(usize, u8, f32, f32, f32)>, // segmen, jenis (0 mondar-mandir, 1 alu penumbuk), periode, fase, radius
    zones: Vec<(usize, usize, u8, f32, f32)>, // dari, sampai, jenis (1 lengket, 2 licin, 3 arus ke kiri, 4 arus ke kanan, 5 ban berjalan), batas kiri, batas kanan
    isles: Vec<(usize, usize, f32)>,         // pulau pemisah jalur: dari, sampai, setengah lebar
    glides: Vec<(usize, usize)>,             // jalur terbang: tanjakan peluncur, segmen mendarat (jalan putus dari tanjakan + 3)
    open: Vec<(usize, usize, u8)>,           // tepi tanpa pagar: dari, sampai, sisi (1 kiri, 2 kanan, 3 dua-duanya)
    #[serde(default)]
    holes: Vec<(usize, f32, f32)>,           // lubang bundar di jalan: segmen, samping, radius
    #[serde(default)]
    jets: Vec<(usize, f32, f32, f32)>,       // semburan berkala: segmen, samping, periode, fase
    #[serde(default)]
    bumpers: Vec<(usize, f32, f32)>,         // pemantul diam: segmen, samping, radius
    #[serde(default = "satu")]
    grav: f32,                               // pengali gravitasi
}

fn satu() -> f32 { 1.0 }

macro_rules! lintasan { ($($id:ident)*) => { &[$(include_str!(concat!("kart_tracks/", stringify!($id), ".json"))),*] } }
const FILES: &[&str] = lintasan!(
    sirkuit pantai jungle dirt desert salju kue neon langit gua tambang kawah karang bakau apung kota bandara stasiun bulan orbit mars
    teh danau savana keraton benteng angker pabrik meja dapur stadion buah waterpark
);
static SPECS: LazyLock<Vec<Spec>> = LazyLock::new(|| {
    let read = |s: &str| serde_json::from_str::<Spec>(s).unwrap_or_else(|e| panic!("lintasan rusak: {e}\n{}", s.chars().take(80).collect::<String>()));
    #[allow(unused_mut)]
    let mut v: Vec<Spec> = FILES.iter().map(|s| read(s)).collect();
    #[cfg(test)]
    v.extend(lab().iter().map(|p| read(&std::fs::read_to_string(p).unwrap())));
    v
});
/// Tes: KART_LAB=a.json,b.json menguji lintasan yang belum didaftarkan, dan hanya itu
#[cfg(test)]
fn lab() -> Vec<String> { std::env::var("KART_LAB").map(|s| s.split(',').map(String::from).collect()).unwrap_or_default() }
#[cfg(not(test))]
fn track_ids() -> Vec<&'static str> { SPECS.iter().map(|s| s.id.as_str()).collect() }
#[cfg(test)]
fn track_ids() -> Vec<&'static str> { SPECS.iter().skip(if lab().is_empty() { 0 } else { FILES.len() }).map(|s| s.id.as_str()).collect() }

fn wrap_angle(a: f32) -> f32 { (a + PI).rem_euclid(TAU) - PI }
fn r1(v: f32) -> f32 { (v * 10.0).round() / 10.0 }

impl Track {
    fn build(id: &str, items_on: bool) -> Track {
        let s = SPECS.iter().find(|s| s.id == id).unwrap_or(&SPECS[0]);
        // poligon dengan sudut membulat -> titik berjarak sama -> dihaluskan
        let m = s.way.len();
        let (mut line, mut mids): (Vec<[f32; 2]>, Vec<usize>) = (vec![], vec![]);
        for i in 0..m {
            let (a, b, c) = (s.way[(i + m - 1) % m], s.way[i], s.way[(i + 1) % m]);
            let (l1, l2) = ((a.0 - b.0).hypot(a.2 - b.2), (c.0 - b.0).hypot(c.2 - b.2));
            let (ux, uz, vx, vz) = ((a.0 - b.0) / l1, (a.2 - b.2) / l1, (c.0 - b.0) / l2, (c.2 - b.2) / l2);
            let half = (ux * vx + uz * vz).clamp(-1.0, 1.0).acos() / 2.0;
            let t = (b.4 / half.tan()).min(l1 * 0.5).min(l2 * 0.5);
            let r = t * half.tan();
            let bl = (ux + vx).hypot(uz + vz);
            let (cx, cz) = (b.0 + (ux + vx) / bl * r / half.sin(), b.2 + (uz + vz) / bl * r / half.sin());
            let a0 = (b.2 + uz * t - cz).atan2(b.0 + ux * t - cx);
            let da = wrap_angle((b.2 + vz * t - cz).atan2(b.0 + vx * t - cx) - a0);
            mids.push(line.len() + 12);
            line.extend((0..25).map(|k| { let q = a0 + da * k as f32 / 24.0; [cx + q.cos() * r, cz + q.sin() * r] }));
        }
        let mut cum = vec![0.0f32];
        for i in 0..line.len() { let (p, q) = (line[i], line[(i + 1) % line.len()]); cum.push(cum[i] + (q[0] - p[0]).hypot(q[1] - p[1])); }
        let (total, last) = (*cum.last().unwrap(), line[line.len() - 1]);
        let start = cum[line.len() - 1] + last[0].hypot(last[1]); // (0, 0) ada di ruas lurus penutup
        let n = (total / SEG_LEN).round() as usize;
        let mut raw: Vec<[f32; 4]> = (0..n).map(|i| {
            let g = (start + i as f32 / n as f32 * total) % total;
            let j = cum.partition_point(|c| *c <= g) - 1;
            let (p, q, f) = (line[j], line[(j + 1) % line.len()], (g - cum[j]) / (cum[j + 1] - cum[j]).max(1e-5));
            // tinggi & lebar: lurus di antara tengah dua sudut
            let w = (0..m).rev().find(|w| cum[mids[*w]] <= g).unwrap_or(m - 1);
            let (from, to) = (cum[mids[w]], cum[mids[(w + 1) % m]]);
            let h = (g - from).rem_euclid(total) / (to - from).rem_euclid(total);
            let (a, b) = (s.way[w], s.way[(w + 1) % m]);
            [p[0] + (q[0] - p[0]) * f, (a.1 + (b.1 - a.1) * h) * RISE, p[1] + (q[1] - p[1]) * f, a.3 + (b.3 - a.3) * h]
        }).collect();
        for pass in 0..30 {
            raw = (0..n).map(|i| std::array::from_fn(|k| if pass >= 8 && k % 2 == 0 { raw[i][k] } else { (raw[(i + n - 1) % n][k] + 2.0 * raw[i][k] + raw[(i + 1) % n][k]) / 4.0 })).collect();
        }
        let pts: Vec<Pt> = (0..n)
            .map(|i| {
                let (p, q) = (raw[(i + n - 1) % n], raw[(i + 1) % n]);
                let (dx, dz) = (q[0] - p[0], q[2] - p[2]);
                let len = dx.hypot(dz).max(1e-5);
                let (tx, tz) = (dx / len, dz / len);
                Pt { x: raw[i][0], y: raw[i][1], z: raw[i][2], hw: raw[i][3], tx, tz, rx: -tz, rz: tx }
            })
            .collect();

        let mut t = Track { id: &s.id, name: &s.name, grip: s.grip, pts, pads: vec![], boxes: vec![], gems: vec![], movers: vec![], ramps: vec![], gaps: vec![], glides: vec![], rings: vec![], holes: vec![], spec: s, bend: vec![] };
        t.glides = s.glides.iter().map(|&(r, b)| (r + 3, b)).collect();
        t.ramps = s.ramps.iter().copied().chain(s.glides.iter().map(|g| g.0)).collect();
        t.gaps = s.gaps.iter().copied().chain(t.glides.iter().copied()).collect();
        t.bend = (0..n).map(|i| t.curve(i + n - 2, 4).abs() / (4.0 * SEG_LEN)).collect();
        t.holes = s.holes.iter().map(|&(seg, f, rad)| {
            let lat = f * t.pts[seg].hw;
            let (x, y, z, _) = t.world_at(seg, lat);
            Pad { x, y, z, yaw: rad, seg, lat }
        }).collect();
        t.pads = s.pads.iter().map(|&(seg, f)| {
            let lat = f * t.pts[seg].hw;
            let (x, y, z, yaw) = t.world_at(seg, lat);
            Pad { x, y, z, yaw, seg, lat }
        }).collect();
        let pick = |seg: usize, lat: f32| {
            let (x, _, z, _) = t.world_at(seg, lat);
            Pick { x, y: t.ground(seg as f32), z, seg: seg % n, lat, cd: 0.0 }
        };
        // baris kotak item dan barisan Kubik disebar merata, digeser maju kalau tempatnya terpakai
        let spread = |count: usize, off: f32, len: usize| (0..count).map(|i| {
            let want = ((i as f32 + off) / count as f32 * n as f32) as usize;
            (want..want + n / count).find(|&g| (g..g + len).all(|g| t.clear(g % n))).unwrap_or(want) % n
        }).collect::<Vec<_>>();
        let boxes = if items_on { spread(BOX_ROWS, 0.45, 1).into_iter().flat_map(|g| [-0.63f32, -0.21, 0.21, 0.63].map(|f| pick(g, f * t.pts[g].hw))).collect() } else { vec![] };
        // Kubik berjajar di sisi dalam tikungan: jalur rapat dapat hadiah
        let mut gems: Vec<Pick> = spread(GEM_ROWS - (!t.glides.is_empty()) as usize, 0.1, 5).into_iter().flat_map(|g| {
            let side = -t.curve(g, 12).clamp(-0.5, 0.5) * 1.2;
            (0..5).map(|k| pick(g + k, side * t.pts[(g + k) % n].hw)).collect::<Vec<_>>()
        }).collect();
        // jalur terbang pertama dapat sebaris Kubik di ketinggian menukik; cincin angin ada di ketinggian biasa
        if let Some(&(a, b)) = t.glides.first() {
            gems.extend((0..5).map(|k| {
                let u = 0.4 + k as f32 * 0.09;
                let mut p = pick(a + ((b - a) as f32 * u) as usize, 0.0);
                p.y += clearance(u, 1.0);
                p
            }));
        }
        t.rings = t.glides.iter().flat_map(|&(a, b)| [(0.34f32, -0.4f32), (0.68, 0.4)].map(|(u, f)| {
            let seg = a + ((b - a) as f32 * u) as usize;
            let lat = f * t.pts[seg].hw;
            let (x, y, z, yaw) = t.world_at(seg, lat);
            Pad { x, y: y + clearance(u, 0.0) + 1.2, z, yaw, seg, lat }
        })).collect();
        t.movers = s.movers.iter().flat_map(|&(seg, kind, period, phase, r)| {
            let hw = t.pts[seg].hw;
            // satu gawang alu = tiga alu yang menumbuk bergiliran
            if kind == 1 { (0..3).map(|j| Mover { seg, kind, amp: (j as f32 - 1.0) * 0.62 * hw, period, phase: phase + j as f32 / 3.0, r }).collect() }
            else { vec![Mover { seg, kind, amp: hw - r * 0.6, period, phase, r }] }
        }).chain(s.jets.iter().map(|&(seg, f, period, phase)| Mover { seg, kind: 2, amp: f * t.pts[seg].hw, period, phase, r: 1.9 }))
            .chain(s.bumpers.iter().map(|&(seg, f, r)| Mover { seg, kind: 3, amp: f * t.pts[seg].hw, period: 1.0, phase: 0.0, r })).collect();
        (t.boxes, t.gems) = (boxes, gems);
        t
    }

    fn n(&self) -> usize { self.pts.len() }
    fn ahead(&self, to: usize, from: usize) -> usize { let n = self.n(); (to + n - from % n) % n }
    /// bebas dari tanjakan (beserta pendaratannya), jurang, pulau, dan rintangan: aman untuk kotak item & Kubik
    fn clear(&self, seg: usize) -> bool {
        let s = self.spec;
        !self.ramps.iter().any(|&r| self.ahead(seg + 1, r) < 16) && !self.glides.iter().any(|&(a, b)| self.ahead(seg + 1, a) < b - a + 8) && !s.isles.iter().any(|&(a, b, _)| (a..=b).contains(&seg)) && !s.movers.iter().map(|m| m.0).chain(s.holes.iter().map(|h| h.0)).chain(s.jets.iter().map(|j| j.0)).chain(s.bumpers.iter().map(|b| b.0)).any(|m| self.ahead(seg + 3, m) < 7)
    }
    fn gap(&self, seg_f: f32) -> bool { self.gaps.iter().any(|&(a, b)| seg_f >= a as f32 && seg_f < b as f32) }
    /// posisi di jalur terbang: 0 = lepas landas, 1 = bibir jalan seberang
    fn glide_u(&self, seg_f: f32) -> Option<f32> { self.glides.iter().map(|&(a, b)| (seg_f - a as f32) / (b - a) as f32).find(|u| (-0.1..1.4).contains(u)) }
    /// sisi ini tanpa pagar?
    fn is_open(&self, seg: usize, lat: f32) -> bool {
        let side = if lat < 0.0 { 1 } else { 2 };
        self.gap(seg as f32) || self.spec.open.iter().any(|&(a, b, m)| m & side != 0 && (a..=b).contains(&seg))
    }
    /// tidak ada jalan di bawah titik ini
    fn hole(&self, seg: usize, seg_f: f32, lat: f32) -> bool {
        self.pit(seg_f, lat, 0.0) || self.gap(seg_f) || (lat.abs() > self.pts[seg].hw + OPEN_W && self.is_open(seg, lat))
    }
    /// di dalam lubang bundar (`pad` memperlebar lubangnya)? Jarak dihitung di ruang jalan, sama dengan World.ground di kartWorld.js
    fn pit(&self, seg_f: f32, lat: f32, pad: f32) -> bool {
        self.holes.iter().any(|h| ((seg_f - h.seg as f32) * SEG_LEN).hypot(lat - h.lat) < h.yaw + pad)
    }
    /// jenis 3-5 mendorong kart: (ke samping, pengali laju)
    fn flow(&self, zone: u8) -> (f32, f32) { match zone { 3 => (-1.0, 1.0), 4 => (1.0, 1.0), 5 => (0.0, 1.16), _ => (0.0, 1.0) } }
    /// posisi samping terdekat dari `lat` yang tidak berlubang dari seg sampai seg+6
    fn safe_lat(&self, seg: usize, lat: f32) -> Option<f32> {
        (0..60).map(|i| lat + (i / 2) as f32 * 0.5 * if i % 2 == 0 { 1.0 } else { -1.0 })
            .find(|l| l.abs() < self.pts[seg % self.n()].hw * 0.8 && (0..14).all(|k| !self.pit(seg as f32 + k as f32 * 0.5, *l, 1.4)))
    }
    /// setengah lebar pulau pemisah di sini (0 = tidak ada)
    fn isle(&self, seg_f: f32) -> f32 {
        self.spec.isles.iter().map(|&(a, b, w)| (w, (seg_f - a as f32) / (b - a) as f32)).find(|(_, u)| (0.0..=1.0).contains(u)).map_or(0.0, |(w, u)| w * (PI * u).sin())
    }
    /// jenis permukaan: 0 biasa, 1 lengket, 2 licin
    fn zone(&self, seg_f: f32, lat: f32, hw: f32) -> u8 {
        self.spec.zones.iter().find(|z| seg_f >= z.0 as f32 && seg_f <= z.1 as f32 && lat >= z.3 * hw && lat <= z.4 * hw).map_or(0, |z| z.2)
    }

    fn yaw(&self, seg: usize) -> f32 { let p = &self.pts[seg % self.n()]; p.tx.atan2(p.tz) }
    /// perubahan arah jalan dari seg sampai seg+n (positif = belok kiri)
    fn curve(&self, seg: usize, n: usize) -> f32 { wrap_angle(self.yaw(seg + n) - self.yaw(seg)) }

    /// Tinggi permukaan (jalan + tanjakan) di posisi seg_f
    fn ground(&self, seg_f: f32) -> f32 {
        let i = seg_f.floor();
        let (a, b) = (&self.pts[i as usize % self.n()], &self.pts[(i as usize + 1) % self.n()]);
        a.y + (b.y - a.y) * (seg_f - i) + self.ramp(seg_f).map_or(0.0, |u| u * RAMP_H)
    }
    /// Some(0..1) kalau sedang di atas tanjakan
    fn ramp(&self, seg_f: f32) -> Option<f32> {
        self.ramps.iter().map(|&r| (seg_f - r as f32) / RAMP_LEN).find(|u| (0.0..1.0).contains(u))
    }

    /// Titik terdekat di lintasan: (segmen, posisi pecahan, jarak samping). Mencari di sekitar `hint` dulu supaya jalan
    /// layang yang bersilangan tidak tertukar.
    fn nearest(&self, x: f32, z: f32, hint: usize) -> (usize, f32, f32) {
        let n = self.n();
        let d2 = |i: usize| (x - self.pts[i].x).powi(2) + (z - self.pts[i].z).powi(2);
        let best_of = |it: &mut dyn Iterator<Item = usize>| it.map(|i| (i, d2(i))).fold((hint % n, f32::MAX), |a, b| if b.1 < a.1 { b } else { a });
        let (mut best, d) = best_of(&mut (0..25).map(|k| (hint + n + k - 12) % n));
        if d > 1600.0 { best = best_of(&mut (0..n)).0; }
        let p = &self.pts[best];
        let q = &self.pts[(best + 1) % n];
        let len = (q.x - p.x).hypot(q.z - p.z).max(0.5);
        let (dx, dz) = (x - p.x, z - p.z);
        let along = ((dx * p.tx + dz * p.tz) / len).clamp(-0.5, 0.5);
        (best, (best as f32 + along).rem_euclid(n as f32), dx * p.rx + dz * p.rz)
    }

    fn world_at(&self, seg: usize, lat: f32) -> (f32, f32, f32, f32) {
        let p = &self.pts[seg % self.n()];
        (p.x + p.rx * lat, p.y, p.z + p.rz * lat, self.yaw(seg))
    }
}

/// Tinggi layang di atas garis lintasan pada bagian u jalur terbang. `dive` 0..1 = seberapa dalam menukik. Terikat pada
/// posisi, bukan waktu, jadi semua cc dan semua kombinasi kart pasti sampai ke seberang.
fn clearance(u: f32, dive: f32) -> f32 {
    let h = if u < 0.3 { let t = (u / 0.3).max(0.0); 3.0 + 6.5 * t * (2.0 - t) } else { 9.5 * (1.0 - ((u - 0.3) / 0.8).min(1.0).powf(1.5)) };
    h * (1.0 - 0.62 * dive)
}

impl Mover {
    fn lat(&self, ms: u64) -> f32 { if self.kind != 0 { self.amp } else { self.amp * (TAU * (ms as f32 / 1000.0 / self.period) + self.phase).sin() } }
    /// alu hanya berbahaya saat menumbuk ke bawah (sama dengan World.update di kartWorld.js)
    fn danger(&self, ms: u64) -> bool { matches!(self.kind, 0 | 3) || (0.66..0.86).contains(&(ms as f32 / 1000.0 / self.period + self.phase).rem_euclid(1.0)) }
}

/// Jarak kuadrat titik p ke ruas a..b (proyektil cepat tidak bisa melompati kart)
fn point_seg_dist2(px: f32, pz: f32, ax: f32, az: f32, bx: f32, bz: f32) -> f32 {
    let (abx, abz) = (bx - ax, bz - az);
    let len2 = abx * abx + abz * abz;
    let t = if len2 < 1e-6 { 0.0 } else { (((px - ax) * abx + (pz - az) * abz) / len2).clamp(0.0, 1.0) };
    (px - ax - abx * t).powi(2) + (pz - az - abz * t).powi(2)
}

#[derive(Clone, Copy, Default)]
struct Input { steer: f32, gas: bool, brake: bool, drift: bool }

/// Pengali hasil rakitan (1 = netral); traksi dan turbo tetap berupa selisih dari 3
#[derive(Clone, Copy, Default)]
struct Stat { top: f32, acc: f32, turn: f32, trac: f32, mass: f32, turbo: f32 }

#[derive(Clone, Copy, Default)]
struct Slot { item: u8, cnt: u8, roll_t: f32 }

#[derive(Default)]
struct K {
    id: u32,
    color: usize,
    ch: usize,
    kit: [usize; 3], // kendaraan, roda, glider
    st: Stat,
    ok: bool, // sudah mengunci pilihan, atau siap lanjut ke balapan berikutnya
    pos: Vec<usize>, // posisi finis di balapan yang sudah selesai
    bot: bool,
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    yaw: f32,
    spd: f32,
    gy: f32, // tinggi permukaan di bawah kart
    air: bool,
    jump: bool, // melayang dari tanjakan (boleh trik), bukan lompatan kecil
    trick: bool,
    glide: bool, // glider terbuka
    dive: f32,
    seg: usize,
    seg_f: f32,
    lat: f32,
    lap: u32,
    cp: u8,
    started: bool,
    rank: usize,
    done: bool,
    finish_ms: u64,
    input: Input,
    prev_drift: bool,
    rev_ms: i64, // sisa hitung mundur saat gas mulai ditekan (0 = belum)
    drift_dir: i8,
    drift_t: f32,
    draft_t: f32,
    gems: u8,
    item: u8,
    cnt: u8,
    roll_t: f32,
    next: Slot, // senjata kedua, maju ke depan begitu yang pertama habis
    trail: bool, // senjata pertama ditahan di belakang kart
    boost_t: f32,
    boost_k: f32,
    item_t: f32, // sisa waktu senjata yang boleh dipakai berkali-kali (reaktor, api, cakram)
    use_cd: f32,
    nova_t: f32,
    perisai_t: f32,
    spin_t: f32,
    kecil_t: f32,
    tinta_t: f32,
    siluman_t: f32,
    meteor_t: f32,
    pad_cd: f32,
    invuln_t: f32,
    fall_t: f32, // > 1: sedang jatuh, 0..1: diturunkan dengan glider
    over: bool,  // sedang di atas jurang / di luar tepi
    bump_cd: f32,
    bot_lane: f32,
    bot_use_cd: f32,
    bot_lane_t: f32,
}

impl K {
    /// Kart yang sama (pembalap, rakitan, poin) di petak start ke-`slot`; semua keadaan balapan kembali ke awal
    fn on_grid(&self, track: &Track, slot: usize) -> K {
        let seg = track.n() - 4 - (slot / 2) * 3 - slot % 2;
        let lat = if slot % 2 == 0 { -4.6 } else { 4.6 };
        let (x, y, z, yaw) = track.world_at(seg, lat);
        let mut k = K {
            id: self.id, color: self.color, ch: self.ch, ok: self.ok, bot: self.bot, pos: self.pos.clone(),
            x, y, z, yaw, gy: y, seg, seg_f: seg as f32, lat, lap: 1, rank: slot + 1,
            bot_lane: (fastrand::f32() * 2.0 - 1.0) * 0.45, bot_use_cd: 1.0, bot_lane_t: 2.0, ..Default::default()
        };
        k.set_kit(self.kit);
        k
    }
    fn set_kit(&mut self, kit: [usize; 3]) {
        self.kit = kit;
        let [v, a, h, t, m, turbo] = kit_stats(kit[0], kit[1], kit[2]).map(|x| x - 3.0);
        self.st = Stat { top: 1.0 + v * 0.016, acc: (1.0 + a * 0.075).clamp(0.82, 1.22), turn: (1.0 + h * 0.045).clamp(0.92, 1.13), trac: t, mass: (1.0 + m * 0.18).clamp(0.6, 1.5), turbo };
    }
    fn pts(&self) -> u32 { self.pos.iter().map(|&r| PTS[r.clamp(1, 8) - 1]).sum() }
    fn bike(&self) -> bool { self.kit[0] >= BIKE_FROM }
    /// senjata tidak mempan
    fn immune(&self) -> bool { self.nova_t > 0.0 || self.meteor_t > 0.0 || self.siluman_t > 0.0 }
    fn fx_bits(&self, wrong: bool, incar: bool) -> u16 {
        [
            (self.boost_t > 0.0, FX_BOOST), (self.nova_t > 0.0, FX_NOVA), (self.perisai_t > 0.0, FX_PERISAI), (self.spin_t > 0.0, FX_SPIN),
            (self.kecil_t > 0.0, FX_KECIL), (self.glide, FX_GLIDE), (wrong, FX_WRONG), (self.air, FX_AIR), (self.trick, FX_TRICK), (self.draft_t > 0.35, FX_DRAFT),
            (self.siluman_t > 0.0, FX_SILUMAN), (self.tinta_t > 0.0, FX_TINTA), (self.fall_t > 0.0, FX_FALL), (self.meteor_t > 0.0, FX_METEOR), (incar, FX_INCAR), (self.trail, FX_SERET),
        ].iter().filter(|b| b.0).fold(0, |a, b| a | b.1)
    }
    fn drift_lvl(&self) -> usize { if self.drift_dir == 0 { 0 } else { DRIFT_T.iter().filter(|&&t| self.drift_t * (1.0 + 0.09 * self.st.turbo) >= t).count() } }
    /// senjata yang bisa diseret di belakang: menahan serangan dari belakang dan mengenai yang menempel
    fn can_trail(&self) -> bool { self.cnt == 1 && matches!(self.item, SLIME | BOLA | KEJAR) }
    fn drop_items(&mut self) { (self.item, self.cnt, self.roll_t, self.item_t, self.next, self.trail) = (ITEM_NONE, 0, 0.0, 0.0, Slot::default(), false); }
    /// cengkeraman di lintasan dengan `grip` ini; traksi mengurangi (atau menambah) selipnya
    fn slip(&self, grip: f32) -> f32 { (grip + (1.0 - grip) * self.st.trac * 0.13).clamp(0.35, 1.0) }
    fn progress(&self, n: usize) -> f32 {
        if !self.started && self.seg > n - START_ZONE { self.seg_f - n as f32 } else { (self.lap.max(1) - 1) as f32 * n as f32 + self.seg_f }
    }
    /// setinggi apa kart dari permukaan
    fn up(&self) -> f32 { self.y - self.gy }
    fn circles(&self) -> [(f32, f32); 2] {
        let (fx, fz) = (self.yaw.sin() * BODY_OFF, self.yaw.cos() * BODY_OFF);
        [(self.x + fx, self.z + fz), (self.x - fx, self.z - fz)]
    }
    fn slow(&mut self, f: f32) { self.vx *= f; self.vz *= f; self.spd *= f; }
    fn push_boost(&mut self, t: f32) { self.push(t, BOOST_K); }
    fn push(&mut self, t: f32, k: f32) {
        self.boost_k = if self.boost_t > 0.0 { self.boost_k.max(k) } else { k };
        self.boost_t = self.boost_t.max(t);
    }
}

#[derive(PartialEq, Clone, Copy)]
enum Hz { Slime = 1, Bom }
/// `arm` > 0 = belum aktif (bom masih melayang); `grace` = pemiliknya sendiri masih aman
struct Hazard { id: u32, kind: Hz, owner: u32, x: f32, y: f32, z: f32, seg: usize, lat: f32, grace: f32, arm: f32, ttl: f32 }

#[derive(PartialEq, Clone, Copy)]
enum Pj { Bola = 1, Kejar, Emas, Api, Cakram }
struct Proj { id: u32, kind: Pj, owner: u32, x: f32, y: f32, z: f32, yaw: f32, spd: f32, seg: usize, bounces: u8, age: f32, ttl: f32, target: Option<u32> }

/// Gelombang pulsa: lingkaran yang membesar; `hit` = kart yang sudah dilewati
struct Wave { owner: u32, x: f32, y: f32, z: f32, r: f32, hit: HashSet<u32> }

#[derive(PartialEq, Clone, Copy, Debug)]
enum Ph { Pick, Count, Race, Rest, Over }

pub struct Kart {
    ps: Vec<P>,
    track: Track,
    tracks: Vec<&'static str>, // lintasan yang dimainkan berurutan: 1, atau 3 untuk tur
    race_no: usize,
    laps: u32,
    cc: u32,
    base: f32,
    items_on: bool,
    bot_level: u8,
    ph: Ph,
    cd_ms: i64,
    race_ms: u64,
    finish_ms: Option<u64>,
    karts: Vec<K>,
    hazards: Vec<Hazard>,
    projs: Vec<Proj>,
    waves: Vec<Wave>,
    next_ent: u32,
    rare_t: f32,
    winner: Option<u32>,
    next_tick: Option<Instant>,
}

impl Kart {
    pub fn new(ps: Vec<P>, s: &Value) -> Kart {
        // tur: lintasan pilihan host jadi pembuka, sisanya acak tanpa kembar
        let mut tracks = track_ids();
        fastrand::shuffle(&mut tracks);
        if let Some(i) = s["track"].as_str().and_then(|t| tracks.iter().position(|x| *x == t)) { tracks.swap(0, i); }
        tracks.truncate(if s["mode"].as_str() == Some("tur") { TOUR } else { 1 });
        let cc = s["speed"].as_str().and_then(|c| c.parse().ok()).filter(|c| CCS.iter().any(|x| x.0 == *c)).unwrap_or(150);
        let items_on = s["items"].as_str() != Some("0");
        let bots: HashSet<u32> = s["bot_ids"].as_array().into_iter().flatten().filter_map(|v| v.as_u64().map(|x| x as u32)).collect();
        let skip = s["show"].as_u64() == Some(0); // dipakai tes: tanpa pilih pembalap & hitung mundur
        let track = Track::build(tracks[0], items_on);
        let mut chars: Vec<usize> = (0..N_CHARS).collect();
        fastrand::shuffle(&mut chars);
        let karts = ps.iter().enumerate().map(|(i, p)| {
            let bot = bots.contains(&p.id);
            let kit = [fastrand::usize(..VEHICLES.len()), fastrand::usize(..WHEELS.len()), fastrand::usize(..GLIDERS.len())];
            K { id: p.id, color: i, ch: chars[i % 8], kit, ok: bot, bot, ..Default::default() }.on_grid(&track, i)
        }).collect();
        Kart {
            ps, track, tracks, race_no: 0, laps: num(s, "laps", 3, 1, 5) as u32, cc,
            base: CCS.iter().find(|c| c.0 == cc).unwrap().1,
            items_on,
            bot_level: s["bot_level"].as_u64().unwrap_or(2).clamp(1, 3) as u8,
            ph: if skip { Ph::Race } else { Ph::Pick },
            cd_ms: PICK_MS, race_ms: 0, finish_ms: None, karts,
            hazards: vec![], projs: vec![], waves: vec![], next_ent: 1, rare_t: RARE_S, winner: None, next_tick: after(TICK_MS),
        }
    }

    /// Ketinggalan dari pemimpin dalam detik (jarak dibagi laju dasar cc ini)
    fn gap_s(&self, i: usize) -> f32 {
        let n = self.track.n();
        let at = |k: &K| if k.done { (self.laps as usize * n) as f32 } else { k.progress(n) };
        let lead = self.karts.iter().map(at).fold(f32::MIN, f32::max);
        (lead - at(&self.karts[i])) * SEG_LEN / self.base
    }

    /// Isi kotak ditentukan jarak dari pemimpin, bukan cuma peringkat: yang memimpin mendapat alat bertahan, yang tertinggal
    /// jauh mendapat alat mengejar. Meteor baru mungkin mulai 6 detik di belakang dan tidak pernah pasti.
    fn roll_item(&mut self, i: usize) -> (u8, u8) {
        let (gap, k) = (self.gap_s(i), &self.karts[i]);
        let other = [k.item, k.next.item];
        let table: &[(u8, u8, u32)] = if k.rank == 1 {
            &[(SLIME, 1, 26), (BOLA, 1, 22), (PERISAI, 1, 22), (PULSA, 1, 10), (CAKRAM, 3, 7), (SLIME, 3, 7), (ROKET, 1, 6)]
        } else if gap < 2.5 {
            &[(ROKET, 1, 20), (KEJAR, 1, 18), (API, 8, 12), (BOLA, 3, 12), (BOM, 1, 10), (PERISAI, 1, 8), (CAKRAM, 3, 8), (CUMI, 1, 6), (SLIME, 1, 6)]
        } else if gap < 6.0 {
            &[(ROKET, 3, 22), (KEJAR, 3, 12), (KEJAR, 1, 10), (BOM, 1, 10), (API, 8, 8), (REAKTOR, 1, 8), (NOVA, 1, 8), (CUMI, 1, 8), (SILUMAN, 1, 8), (EMAS, 1, 6)]
        } else if gap < 11.0 {
            &[(ROKET, 3, 22), (NOVA, 1, 18), (REAKTOR, 1, 16), (METEOR, 1, 15), (KEJAR, 3, 9), (EMAS, 1, 7), (PENYUSUT, 1, 7), (SILUMAN, 1, 6)]
        } else {
            &[(METEOR, 1, 34), (REAKTOR, 1, 20), (NOVA, 1, 20), (ROKET, 3, 14), (PENYUSUT, 1, 7), (EMAS, 1, 5)]
        };
        let rare = |item: u8| item == EMAS || item == PENYUSUT;
        // dua slot tidak pernah berisi senjata istimewa yang sama
        let table: Vec<_> = table.iter().filter(|x| (!rare(x.0) || self.rare_t <= 0.0) && (matches!(x.0, ROKET | SLIME | BOLA | KEJAR) || !other.contains(&x.0))).collect();
        let mut r = fastrand::u32(0..table.iter().map(|x| x.2).sum());
        for &&(item, cnt, w) in &table {
            if r < w {
                if rare(item) { self.rare_t = RARE_S; }
                return (item, cnt);
            }
            r -= w;
        }
        (ROKET, 1)
    }

    /// Indeks kart menurut klasemen: poin terbanyak dulu; poin sama = yang finis lebih depan di balapan terakhir
    fn standings(&self) -> Vec<usize> {
        let mut v: Vec<usize> = (0..self.karts.len()).collect();
        v.sort_by_key(|&i| (std::cmp::Reverse(self.karts[i].pts()), self.karts[i].rank));
        v
    }

    fn end_race(&mut self) {
        for k in &mut self.karts { k.pos.push(k.rank); k.ok = k.bot; }
        if self.race_no + 1 < self.tracks.len() {
            (self.ph, self.cd_ms) = (Ph::Rest, REST_MS);
        } else {
            self.ph = Ph::Over;
            self.next_tick = None;
            self.winner = Some(self.karts[self.standings()[0]].id);
        }
    }

    /// Tur: lintasan berikutnya, rakitan tetap, urutan start mengikuti klasemen
    fn next_race(&mut self) {
        self.race_no += 1;
        self.track = Track::build(self.tracks[self.race_no], self.items_on);
        for (slot, i) in self.standings().into_iter().enumerate() { self.karts[i] = self.karts[i].on_grid(&self.track, slot); }
        (self.hazards, self.projs, self.waves) = (vec![], vec![], vec![]);
        (self.race_ms, self.finish_ms, self.winner, self.rare_t) = (0, None, None, RARE_S);
        (self.ph, self.cd_ms) = (Ph::Count, 6000); // lebih lama dari biasanya: klien memuat lintasan baru
    }

    fn ent(&mut self) -> u32 { self.next_ent += 1; self.next_ent - 1 }

    fn drop_hazard(&mut self, kind: Hz, owner: u32, x: f32, z: f32, hint: usize, arm: f32, ttl: f32) {
        let (seg, seg_f, lat) = self.track.nearest(x, z, hint);
        if lat.abs() > self.track.pts[seg].hw + SHOULDER - 1.0 || self.track.hole(seg, seg_f, lat) { return; }
        let id = self.ent();
        if self.hazards.len() >= MAX_HAZARDS { self.hazards.remove(0); }
        self.hazards.push(Hazard { id, kind, owner, x, y: self.track.ground(seg_f), z, seg, lat, grace: 0.7, arm, ttl });
    }

    fn use_item(&mut self, i: usize, e: &mut Evs) {
        let gap = self.gap_s(i);
        let k = &mut self.karts[i];
        if self.ph != Ph::Race || k.done || k.item == ITEM_NONE || k.spin_t > 0.0 || k.fall_t > 0.0 || k.meteor_t > 0.0 || k.use_cd > 0.0 { return; }
        let item = k.item;
        k.trail = false;
        if matches!(item, REAKTOR | API | CAKRAM) && k.item_t <= 0.0 { k.item_t = if item == REAKTOR { 7.0 } else { 9.0 }; }
        k.use_cd = match item { REAKTOR => 0.35, CAKRAM => 0.6, _ => 0.12 };
        if item != REAKTOR { k.cnt = k.cnt.saturating_sub(1); }
        if k.cnt == 0 { (k.item, k.item_t) = (ITEM_NONE, 0.0); }
        let (uid, kx, ky, kz, yaw, seg, lat, rank, spd, back) = (k.id, k.x, k.y, k.z, k.yaw, k.seg, k.lat, k.rank, k.spd, k.input.brake);
        let (fx, fz) = (yaw.sin(), yaw.cos());
        bc(e, "kfx", json!({ "kind": "use", "by": uid, "item": item_key(item), "x": r1(kx), "y": r1(ky), "z": r1(kz) }));
        match item {
            ROKET => k.push_boost(1.35),
            REAKTOR => k.push_boost(1.1),
            NOVA => (k.nova_t, k.spin_t, k.tinta_t, k.kecil_t) = (7.0, 0.0, 0.0, 0.0),
            PERISAI => k.perisai_t = 12.0,
            METEOR => (k.meteor_t, k.glide, k.drift_dir, k.drift_t, k.kecil_t, k.tinta_t) = ((3.0 + gap * 0.5).clamp(3.5, 8.0), false, 0, 0.0, 0.0, 0.0), // makin jauh tertinggal makin lama
            SLIME => self.drop_hazard(Hz::Slime, uid, kx - fx * 4.2, kz - fz * 4.2, seg, 0.0, 60.0),
            BOM if back => self.drop_hazard(Hz::Bom, uid, kx - fx * 5.0, kz - fz * 5.0, seg, 0.0, 2.6),
            BOM => {
                // jatuh di jalan jauh di depan, mengikuti belokan
                let to = seg + ((20.0 + spd.max(0.0) * 1.1) / SEG_LEN) as usize;
                let (x, _, z, _) = self.track.world_at(to, lat);
                self.drop_hazard(Hz::Bom, uid, x, z, to % self.track.n(), 0.55, 1.05);
            }
            PULSA => self.waves.push(Wave { owner: uid, x: kx, y: ky, z: kz, r: 0.0, hit: HashSet::from([uid]) }),
            SILUMAN => {
                k.siluman_t = 5.0;
                let from: Vec<usize> = (0..self.karts.len()).filter(|&j| j != i && !self.karts[j].done && self.karts[j].item != ITEM_NONE && !self.karts[j].immune()).collect();
                if let Some(&j) = from.get(fastrand::usize(..from.len().max(1))) {
                    let o = &mut self.karts[j];
                    let (got, cnt, to) = (o.item, o.cnt, o.id);
                    (o.item, o.cnt, o.item_t, o.trail) = (ITEM_NONE, 0, 0.0, false);
                    (self.karts[i].item, self.karts[i].cnt) = (got, cnt);
                    bc(e, "kfx", json!({ "kind": "steal", "by": uid, "to": to, "item": item_key(got) }));
                }
            }
            // semua yang di depan; kalau sudah memimpin, semua yang di belakang
            CUMI => for o in self.karts.iter_mut().filter(|o| o.id != uid && !o.done && (rank == 1 || o.rank < rank) && !o.immune()) {
                o.tinta_t = 5.5;
                bc(e, "kfx", json!({ "kind": "ink", "by": uid, "to": o.id }));
            },
            PENYUSUT => for j in 0..self.karts.len() {
                if j == i || !self.hit(j, uid, "penyusut", 0.55, e) || self.karts[j].spin_t <= 0.0 { continue; }
                let n = self.karts.len() as f32;
                let o = &mut self.karts[j];
                // yang memimpin mengecil paling lama
                o.kecil_t = 3.0 + 3.0 * (n - o.rank as f32) / n;
                o.drop_items();
            },
            _ => {
                let (kind, mul, bounces, ttl) = match item { KEJAR => (Pj::Kejar, 1.75, 4, 7.0), EMAS => (Pj::Emas, 2.7, 0, 30.0), API => (Pj::Api, 1.9, 3, 1.6), CAKRAM => (Pj::Cakram, 2.1, 9, 4.0), _ => (Pj::Bola, 1.7, 5, 7.0) };
                let dir = if back && matches!(kind, Pj::Bola | Pj::Api) { -1.0 } else { 1.0 }; // tahan rem = tembak ke belakang
                let ahead = self.karts.iter().filter(|o| !o.done && o.id != uid);
                let target = match kind {
                    Pj::Kejar => ahead.filter(|o| o.fall_t <= 0.0 && o.rank < rank).max_by_key(|o| o.rank),
                    Pj::Emas => ahead.min_by_key(|o| o.rank),
                    _ => None,
                }.map(|o| o.id);
                let id = self.ent();
                self.projs.push(Proj {
                    id, kind, owner: uid, x: kx + fx * 3.6 * dir, y: ky, z: kz + fz * 3.6 * dir, yaw: if dir < 0.0 { wrap_angle(yaw + PI) } else { yaw },
                    spd: self.base * mul, seg, bounces, age: 0.0, ttl, target,
                });
            }
        }
    }

    /// Serangan mengenai kart. true = serangan habis terpakai (kena, ditangkis, atau dilawan Inti Nova).
    fn hit(&mut self, i: usize, by: u32, item: &str, spin: f32, e: &mut Evs) -> bool {
        let k = &mut self.karts[i];
        if k.done || k.invuln_t > 0.0 || k.fall_t > 0.0 || k.siluman_t > 0.0 { return false; }
        if k.immune() { return true; }
        // senjata yang mengorbit (3x) ikut melindungi dari jebakan dan tembakan
        let orbit = k.cnt > 1 && matches!(k.item, SLIME | BOLA | KEJAR) && matches!(item, "slime" | "bola" | "kejar" | "api" | "cakram");
        if k.perisai_t > 0.0 || orbit {
            k.invuln_t = 0.8;
            if k.perisai_t > 0.0 { k.perisai_t = 0.0; } else { k.cnt -= 1; }
            bc(e, "kfx", json!({ "kind": "block", "by": by, "to": k.id, "item": item }));
            return true;
        }
        if k.trail { (k.item, k.cnt, k.trail) = (ITEM_NONE, 0, false); } // senjata yang sedang diseret terlepas
        k.spin_t = spin;
        k.invuln_t = spin + 1.2; // tidak bisa dihajar beruntun
        k.slow(if item == "api" { 0.55 } else { 0.35 });
        (k.boost_t, k.drift_dir, k.drift_t, k.glide, k.trick) = (0.0, 0, 0.0, false, false);
        k.gems = k.gems.saturating_sub(if item == "api" { 1 } else { 3 });
        bc(e, "kfx", json!({ "kind": "hit", "by": by, "to": k.id, "item": item, "x": r1(k.x), "y": r1(k.y), "z": r1(k.z) }));
        true
    }

    /// Senjata yang diseret menahan tembakan yang datang dari belakang (arah tembakan searah hidung kart)
    fn guard(&mut self, i: usize, by: u32, item: &str, yaw: f32, e: &mut Evs) -> bool {
        let k = &mut self.karts[i];
        if !k.trail || k.done || k.invuln_t > 0.0 || k.fall_t > 0.0 || k.immune() || (yaw - k.yaw).cos() < 0.2 { return false; }
        (k.item, k.cnt, k.trail, k.invuln_t) = (ITEM_NONE, 0, false, 0.5);
        bc(e, "kfx", json!({ "kind": "block", "by": by, "to": k.id, "item": item }));
        true
    }

    /// Ledakan: semua yang ada di dalam radius terpental
    fn explode(&mut self, x: f32, y: f32, z: f32, by: u32, item: &str, e: &mut Evs) {
        const R: f32 = 9.5;
        bc(e, "kfx", json!({ "kind": "boom", "by": by, "item": item, "x": r1(x), "y": r1(y), "z": r1(z), "r": R }));
        for i in 0..self.karts.len() {
            let k = &self.karts[i];
            if (k.x - x).hypot(k.z - z) < R && (k.y - y).abs() < 9.0 { self.hit(i, by, item, 1.6, e); }
        }
    }

    /// Perbarui posisi terhadap lintasan; di luar pagar atau menabrak pulau = dikembalikan + memantul
    fn clamp_to_track(&mut self, i: usize, e: &mut Evs) {
        let k = &mut self.karts[i];
        let (seg, seg_f, lat) = self.track.nearest(k.x, k.z, k.seg);
        let pt = self.track.pts[seg];
        // saat terbang batasnya dinding angin yang longgar, menyempit menjelang mendarat supaya pasti jatuh di jalan
        let limit = if k.glide { pt.hw - 0.8 + 10.0 * ((0.95 - self.track.glide_u(seg_f).unwrap_or(1.0)) * 3.0).clamp(0.0, 1.0) } else { pt.hw + SHOULDER - WALL_PAD };
        let isle = self.track.isle(seg_f);
        let (s, isle) = (lat.signum(), if isle > 0.0 { isle + 1.3 * (isle / 2.0).min(1.0) } else { 0.0 });
        // (batas samping, arah normal)
        let hit = if lat.abs() < isle { Some((s * isle, s)) } else if lat.abs() > limit && (k.glide || !self.track.is_open(seg, lat)) { Some((s * limit, -s)) } else { None };
        (k.seg, k.seg_f, k.lat) = (seg, seg_f, hit.map_or(lat, |h| h.0));
        k.over = self.track.hole(seg, seg_f, k.lat);
        k.gy = self.track.ground(seg_f) - if k.over { PIT } else { 0.0 };
        let Some((to, dir)) = hit else { return };
        k.x -= pt.rx * (lat - to);
        k.z -= pt.rz * (lat - to);
        let (nx, nz) = (dir * pt.rx, dir * pt.rz);
        let vn = k.vx * nx + k.vz * nz;
        if vn >= 0.0 { return; }
        let vt = (k.vx * pt.tx + k.vz * pt.tz) * (1.0 - (-vn / 160.0).min(0.2));
        k.vx = pt.tx * vt - nx * vn * 0.35;
        k.vz = pt.tz * vt - nz * vn * 0.35;
        // luruskan hidung kart sejajar pagar supaya tidak tersangkut
        let along = if vt >= 0.0 { pt.tx.atan2(pt.tz) } else { (-pt.tx).atan2(-pt.tz) };
        k.yaw = wrap_angle(k.yaw + wrap_angle(along - k.yaw) * (0.03 + (-vn / 90.0).min(0.25)));
        k.spd = k.vx * k.yaw.sin() + k.vz * k.yaw.cos();
        if -vn > 9.0 && k.bump_cd <= 0.0 && !k.glide {
            (k.bump_cd, k.drift_dir, k.drift_t) = (0.3, 0, 0.0); // benturan keras memutus drift
            bc(e, "kfx", json!({ "kind": "wall", "by": k.id, "x": r1(k.x), "y": r1(k.y), "z": r1(k.z) }));
        }
    }

    /// Tumbukan solid antar-kart: badan 2 lingkaran, 3 iterasi pemisahan, impuls menurut bobot
    fn collide(&mut self, e: &mut Evs) {
        let min_d = BODY_R * 2.0;
        for iter in 0..3 {
            let mut any = false;
            for i in 0..self.karts.len() {
                for j in i + 1..self.karts.len() {
                    let (a, b) = (&self.karts[i], &self.karts[j]);
                    if a.done || b.done || a.fall_t > 0.0 || b.fall_t > 0.0 || a.siluman_t > 0.0 || b.siluman_t > 0.0 || (a.y - b.y).abs() > 2.0 { continue; }
                    if (a.x - b.x).hypot(a.z - b.z) > min_d + BODY_OFF * 2.0 { continue; }
                    let mut deep = (0.0f32, 0.0, 0.0, 0.0, 0.0); // kedalaman, normal, titik
                    for (ax, az) in a.circles() {
                        for (bx, bz) in b.circles() {
                            let (dx, dz) = (bx - ax, bz - az);
                            let d = dx.hypot(dz);
                            if min_d - d > deep.0 {
                                let pt = &self.track.pts[a.seg];
                                let (nx, nz) = if d > 1e-4 { (dx / d, dz / d) } else { (pt.rx, pt.rz) };
                                deep = (min_d - d, nx, nz, (ax + bx) / 2.0, (az + bz) / 2.0);
                            }
                        }
                    }
                    let (pen, nx, nz, hx, hz) = deep;
                    if pen <= 0.0 { continue; }
                    any = true;
                    let mass = |k: &K| k.st.mass * if k.kecil_t > 0.0 { 0.4 } else { 1.0 };
                    let (ma, mb) = (mass(a), mass(b));
                    let (mut wa, mut wb) = (2.0 * mb / (ma + mb), 2.0 * ma / (ma + mb)); // yang ringan lebih terpental
                    let (sa, sb) = (a.immune(), b.immune());
                    let how = if a.meteor_t.max(b.meteor_t) > 0.0 { "meteor" } else { "nova" };
                    if sa && !sb { (wa, wb) = (0.1, 1.9) } else if sb && !sa { (wa, wb) = (1.9, 0.1) }
                    let rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
                    let (ida, idb, y, cd) = (a.id, b.id, (a.y + b.y) / 2.0, a.bump_cd.max(b.bump_cd));
                    let imp = if iter == 0 && rel < 0.0 { (-rel * 0.78f32).max(3.0) } else { 0.0 };
                    for (k, s, w) in [(i, -1.0, wa), (j, 1.0, wb)] {
                        let k = &mut self.karts[k];
                        k.x += nx * pen * 0.52 * s;
                        k.z += nz * pen * 0.52 * s;
                        k.vx += nx * imp * w * s;
                        k.vz += nz * imp * w * s;
                        k.spd = k.vx * k.yaw.sin() + k.vz * k.yaw.cos();
                    }
                    if imp > 0.0 {
                        if sa && !sb { self.hit(j, ida, how, 1.3, e); }
                        else if sb && !sa { self.hit(i, idb, how, 1.3, e); }
                        else if -rel > 5.0 && cd <= 0.0 {
                            self.karts[i].bump_cd = 0.25;
                            self.karts[j].bump_cd = 0.25;
                            bc(e, "kfx", json!({ "kind": "bump", "a": ida, "b": idb, "x": r1(hx), "y": r1(y), "z": r1(hz) }));
                        }
                    }
                    self.clamp_to_track(i, e);
                    self.clamp_to_track(j, e);
                }
            }
            if !any { break; }
        }
    }

    /// Kemudi bot, juga dipakai untuk kart yang sudah finis (keliling santai)
    fn bots(&mut self, dt: f32, e: &mut Evs) {
        let mut uses = vec![];
        for i in 0..self.karts.len() {
            if !self.karts[i].bot && !self.karts[i].done { continue; }
            let k = &mut self.karts[i];
            k.bot_lane_t -= dt;
            if k.bot_lane_t <= 0.0 {
                k.bot_lane_t = 2.2 + fastrand::f32() * 2.5;
                k.bot_lane = (fastrand::f32() * 2.0 - 1.0) * 0.5;
            }
            let k = &self.karts[i];
            let (t, n) = (&self.track, self.track.n());
            // makin kencang makin jauh memandang, tapi pendek di tikungan sempit supaya tidak memotong ke pagar
            let tight = (0..5).map(|j| t.bend[(k.seg + j) % n]).fold(0.0, f32::max);
            let look = (k.seg + ((k.spd * 0.125) as usize).clamp(4, if tight > 0.017 { 5 } else { 8 })) % n;
            let pt = t.pts[look];
            let mut lat = k.bot_lane * pt.hw;
            // terlalu kencang untuk tikungan di depan: rem
            let slip = k.slip(t.grip);
            let rate = if self.bot_level > 1 { 1.7 } else { 1.2 } * k.st.turn * if slip < 0.7 { 0.7 + 0.3 * slip } else { 1.0 };
            let slow = !k.air && (1..16).any(|j| k.spd > ((rate / t.bend[(k.seg + j) % n].max(1e-4)).powi(2) + 1.8 * self.base * j as f32 * SEG_LEN).sqrt());
            if let Some(p) = self.track.pads.iter().chain(&t.rings).find(|p| (2..=10).contains(&t.ahead(p.seg, k.seg))) { lat = p.lat; }
            if (k.item == ITEM_NONE && k.roll_t <= 0.0) || (k.next.item == ITEM_NONE && k.next.roll_t <= 0.0) {
                let near = self.track.boxes.iter().filter(|b| b.cd <= 0.0 && (2..=10).contains(&t.ahead(b.seg, k.seg)));
                if let Some(b) = near.min_by(|a, b| (a.lat - k.lat).abs().total_cmp(&(b.lat - k.lat).abs())) { lat = b.lat; }
            }
            // hindari kart lambat, jebakan, lubang, dan rintangan di depan: pilih posisi samping bebas yang terdekat (bot mudah lebih sering lengah)
            let block: Vec<(f32, f32)> = self.karts.iter().filter(|o| o.id != k.id && !o.done && o.fall_t <= 0.0 && o.spd < k.spd).map(|o| (o.seg, o.lat, 3.4))
                .chain(self.hazards.iter().map(|h| (h.seg, h.lat, 3.6)))
                .chain(t.movers.iter().filter(|m| matches!(m.kind, 0 | 3) || m.danger(self.race_ms + (t.ahead(m.seg, k.seg) as f32 * SEG_LEN * 1000.0 / k.spd.max(10.0)) as u64)).map(|m| (m.seg, m.lat(self.race_ms + 500), m.r + 2.2)))
                .filter(|_| self.bot_level > 1)
                .chain(t.holes.iter().map(|h| (h.seg, h.lat, h.yaw + 1.9)))
                .filter(|o| (1..=8).contains(&t.ahead(o.0, k.seg))).map(|o| (o.1, o.2)).collect();
            if !block.is_empty() {
                let free = |l: f32| l.abs() < pt.hw * 0.92 && block.iter().all(|(o, gap)| (o - l).abs() > *gap);
                if let Some(l) = (0..80).map(|j| lat + (j / 2) as f32 * 0.6 * if j % 2 == 0 { 1.0 } else { -1.0 }).find(|l| free(*l)) { lat = l; }
            }
            let dodge = !block.is_empty();
            // hindari permukaan lengket, pilih satu sisi pulau, jauhi tepi tanpa pagar
            if let Some(z) = t.spec.zones.iter().find(|z| z.2 == 1 && (look >= z.0 && look <= z.1) && lat > z.3 * pt.hw - 1.5 && lat < z.4 * pt.hw + 1.5) {
                if self.bot_level > 1 { lat = if z.3 + 1.0 > 1.0 - z.4 { z.3 * pt.hw - 3.0 } else { z.4 * pt.hw + 3.0 }; }
            }
            let mut lim = 0.8;
            if let Some(&(a, b, w)) = t.spec.isles.iter().find(|i| t.ahead(i.0, k.seg) < 14 || (i.0..=i.1).contains(&k.seg)) {
                let side = if (a..=b).contains(&k.seg) || k.lat.abs() > 2.5 { k.lat.signum() } else { k.bot_lane.signum() };
                let w = if look >= a && look <= b { t.isle(look as f32) } else { w };
                lat = side * lat.abs().clamp(w + 2.8, (pt.hw * 0.85).max(w + 3.0));
                lim = 1.0;
            } else if t.is_open(look, lat) || t.is_open((look + 5) % n, lat) { lim = if dodge { 0.75 } else { 0.5 }; }
            let lat = lat.clamp(-pt.hw * lim, pt.hw * lim);
            let want = (pt.x + pt.rx * lat - k.x).atan2(pt.z + pt.rz * lat - k.z);
            let err = wrap_angle(want - k.yaw);
            let blind = if k.tinta_t > 0.0 { (self.race_ms as f32 * 0.004 + i as f32).sin() * 0.3 } else { 0.0 }; // tinta: bot juga oleng
            let steer = (-err / 0.4 + blind).clamp(-1.0, 1.0);
            // drift di tikungan panjang, lepas saat jalan mulai lurus
            let curve = t.curve(k.seg + 3, 9);
            let drifting = k.drift_dir != 0;
            // di jalan tanpa pagar, tikungan yang lebih landai daripada lengkung drift terlebar akan melempar kart ke tepi dalam
            let wide = (t.is_open(look, 99.0) || t.is_open(look, -99.0)) && tight * k.spd < 0.5 * k.st.turn;
            let drift = self.bot_level > 1 && !(wide && !(k.air && k.jump)) && !k.done && !(dodge && !t.holes.is_empty() && !drifting) && if k.air && k.jump { fastrand::f32() < 0.1 } else if drifting { curve.abs() > 0.22 && curve * k.drift_dir as f32 <= 0.0 } else { curve.abs() > 0.42 && curve * err > 0.0 };
            let ready = k.item != ITEM_NONE && !k.done;
            let near_back = self.karts.iter().any(|o| o.id != k.id && !o.done && (1..=6).contains(&t.ahead(k.seg, o.seg)));
            let should = match k.item {
                SLIME => near_back || fastrand::f32() < 0.1,
                BOLA | API | CAKRAM => err.abs() < 0.2,
                KEJAR | CUMI | BOM => k.rank > 1,
                ROKET | REAKTOR | NOVA => curve.abs() < 0.5,
                PERISAI => near_back,
                PULSA => near_back || self.projs.iter().any(|p| p.target == Some(k.id)),
                _ => true,
            };
            let k = &mut self.karts[i];
            k.input = Input { steer, gas: true, brake: slow, drift };
            k.trail = ready && self.bot_level > 1 && k.can_trail() && k.spin_t <= 0.0 && k.fall_t <= 0.0;
            if ready {
                k.bot_use_cd -= dt;
                if k.bot_use_cd <= 0.0 {
                    k.bot_use_cd = if should { uses.push(i); if k.item_t > 0.0 { 0.4 } else { [2.6, 1.6, 0.9][self.bot_level as usize - 1] } } else { 0.5 };
                }
            }
        }
        for i in uses { self.use_item(i, e); }
    }

    /// Satu langkah fisika kart ke-i
    fn drive(&mut self, i: usize, dt: f32, e: &mut Evs) {
        // hal yang bergantung pada kart lain: slipstream, karet gelang bot
        let me = &self.karts[i];
        let (fx, fz) = (me.yaw.sin(), me.yaw.cos());
        let mut draft = false;
        for o in self.karts.iter().filter(|o| o.id != me.id && !o.done && o.fall_t <= 0.0 && (o.y - me.y).abs() < 3.0) {
            let (dx, dz) = (o.x - me.x, o.z - me.z);
            let (f, l) = (dx * fx + dz * fz, (dx * -fz + dz * fx).abs());
            draft |= f > 3.0 && f < 24.0 && l < 2.4 && me.spd > self.base * 0.7 && o.spd > self.base * 0.6;
        }
        let mut band = 1.0;
        if me.bot {
            band = [0.88, 0.95, 1.0][self.bot_level as usize - 1];
            if let Some(best) = self.karts.iter().filter(|o| !o.bot).map(|o| o.progress(self.track.n())).reduce(f32::max) {
                band -= ((me.progress(self.track.n()) - best) * 0.0016).clamp(-0.07, 0.07);
            }
        }
        let (base, grip, items_on) = (self.base, self.track.grip, self.items_on);
        let k = &mut self.karts[i];
        let (Stat { top, acc, turn, trac, .. }, slip) = (k.st, k.slip(grip));
        if k.boost_t > 0.0 { k.tinta_t -= dt * 1.5; } // melesat mengibaskan tinta
        let window = k.item_t > 0.0;
        for t in [&mut k.boost_t, &mut k.item_t, &mut k.use_cd, &mut k.nova_t, &mut k.perisai_t, &mut k.spin_t, &mut k.kecil_t, &mut k.tinta_t, &mut k.siluman_t, &mut k.pad_cd, &mut k.invuln_t, &mut k.bump_cd] {
            *t = (*t - dt).max(0.0);
        }
        if window && k.item_t <= 0.0 { (k.item, k.cnt) = (ITEM_NONE, 0); }
        if k.item == ITEM_NONE {
            k.trail = false;
            if k.roll_t <= 0.0 { (k.item, k.cnt, k.roll_t) = (k.next.item, k.next.cnt, k.next.roll_t); k.next = Slot::default(); }
        }
        if k.fall_t > 0.0 { return self.falling(i, dt); }
        if k.meteor_t > 0.0 { return self.meteor(i, dt, e); }
        if draft && k.boost_t <= 0.0 {
            k.draft_t += dt;
            if k.draft_t > 1.3 {
                k.draft_t = -2.5; // jeda sebelum bisa selancar lagi
                k.push_boost(1.0);
                bc(e, "kfx", json!({ "kind": "draft", "by": k.id }));
            }
        } else { k.draft_t = if k.draft_t > 0.0 { (k.draft_t - dt * 2.0).max(0.0) } else { (k.draft_t + dt).min(0.0) }; }

        let fast = k.boost_t > 0.0 || k.nova_t > 0.0;
        let mut max = base * top * band * (1.0 + 0.006 * k.gems as f32);
        if k.nova_t > 0.0 { max *= 1.26 } else if k.boost_t > 0.0 { max *= k.boost_k }
        if k.kecil_t > 0.0 { max *= 0.8; }
        if k.done { max *= 0.7; }
        // belok biasa menggerus laju; drift tidak. Itulah alasan utama untuk drift di setiap tikungan
        if k.drift_dir == 0 && !k.air && !fast { max *= 1.0 - TURN_DRAG * k.input.steer.powi(2); }
        let off = !k.air && !fast && k.lat.abs() > self.track.pts[k.seg].hw + 0.6;
        let zone = if k.air { 0 } else { self.track.zone(k.seg_f, k.lat, self.track.pts[k.seg].hw) };
        let (push, belt) = self.track.flow(zone);
        max *= belt;
        if off || (zone == 1 && !fast) { max *= (0.62 + 0.05 * trac).clamp(0.5, 0.76); }

        let (mut vf, mut vl) = (k.vx * fx + k.vz * fz, k.vx * -fz + k.vz * fx);
        let accel = base * 0.62 * acc;
        if k.spin_t > 0.0 {
            vf *= 1.0 - 2.6 * dt;
        } else if k.glide {
            // glider: laju dijaga, menukik (rem) sedikit lebih kencang
            k.dive = (k.dive + if k.input.brake { 2.6 } else { -2.0 } * dt).clamp(0.0, 1.0);
            vf += ((max * (1.0 + 0.09 * k.dive) - vf) * 3.0 * dt).clamp(-base * 0.5 * dt, base * 1.4 * dt);
        } else if k.air {
            // di udara laju tetap
        } else if fast {
            vf += ((max - vf) * 5.0 * dt).clamp(-base * dt, base * 3.0 * dt);
        } else if k.input.brake {
            vf = if vf > 1.5 { (vf - base * 1.7 * dt).max(0.0) } else { (vf - base * 0.7 * dt).max(-13.0) };
        } else if vf > max {
            vf += (max - vf) * if off || zone == 1 { 3.2 } else { 1.6 } * dt; // sisa dorongan luruh pelan
        } else if k.input.gas {
            vf = (vf + accel * (1.15 - 0.75 * (vf / max).max(0.0)) * dt).min(max);
        } else {
            vf *= 1.0 - 0.9 * dt;
        }

        // lompat kecil / trik saat tombol drift baru ditekan
        let press = k.input.drift && !k.prev_drift;
        k.prev_drift = k.input.drift;
        if press && k.spin_t <= 0.0 && !k.done {
            if k.air && k.jump && !k.trick && k.up() > 0.3 {
                k.trick = true;
                bc(e, "kfx", json!({ "kind": "trick", "by": k.id }));
            } else if !k.air && vf > base * 0.2 {
                k.air = true;
                k.jump = false;
                k.vy = 5.2;
            }
        }

        let steer = k.input.steer;
        // drift baru bisa dimulai di atas 55% laju dan putus di bawah 45%
        let holding = k.input.drift && vf > base * if k.drift_dir == 0 { 0.55 } else { 0.45 } && !k.input.brake && k.spin_t <= 0.0;
        if !holding {
            let lvl = k.drift_lvl();
            if lvl > 0 && k.spin_t <= 0.0 && !k.input.drift {
                k.push(DRIFT_BOOST[lvl - 1] * (1.0 + 0.12 * k.st.turbo), DRIFT_K);
                bc(e, "kfx", json!({ "kind": "drift_boost", "by": k.id, "lvl": lvl }));
            }
            k.drift_dir = 0;
            k.drift_t = 0.0;
        } else if k.drift_dir == 0 && steer.abs() > 0.2 && !k.jump {
            k.drift_dir = steer.signum() as i8;
        }
        if k.spin_t > 0.0 {
        } else if k.drift_dir != 0 {
            let d = k.drift_dir as f32;
            let (bike, s) = (k.bike(), steer * d); // s > 0 = setir ke dalam tikungan
            // setir ke dalam mengisi percikan 2,5x lebih cepat daripada membuang ke luar; motor menikung lebih rapat tapi mengisi
            // sedikit lebih lambat (rumus belok sama dengan driftRate di kartEngine.js)
            if !k.air || !k.jump { k.drift_t += dt * (1.05 + 0.45 * s) * if bike { 0.92 } else { 1.0 }; }
            k.yaw -= d * (if bike { 1.02 } else { 0.94 } + if s > 0.0 { 0.92 } else { 0.62 } * s) * turn * dt;
        } else {
            let f = (vf.abs() / (base * 0.3)).min(1.0) * vf.signum() * if k.glide { 0.7 } else if k.air { 0.45 } else { 1.0 };
            k.yaw -= steer * (1.75 - 0.55 * (vf / base).clamp(0.0, 1.0)) * turn * f * dt;
        }
        k.yaw = wrap_angle(k.yaw);

        // cengkeraman samping: kecil saat drift, di es, atau melayang -> kart meluncur
        let slip = if zone == 2 { slip * 0.45 } else { slip };
        let grip = if k.glide { 2.6 } else if k.air { 0.6 } else if k.drift_dir != 0 { (if k.bike() { 5.6f32 } else { 4.2 }) * slip.max(0.7) } else { 9.0 * slip };
        let (nfx, nfz) = (k.yaw.sin(), k.yaw.cos());
        // arah laju lama diurai ke arah hadap baru: inilah yang membuat drift benar-benar menyamping
        let (ovx, ovz) = (fx * vf - fz * vl, fz * vf + fx * vl);
        let sp = vf;
        vf = ovx * nfx + ovz * nfz;
        vl = (ovx * -nfz + ovz * nfx) * (1.0 - grip * dt).max(0.0);
        if !k.air && sp > 0.0 { vf = (sp * sp - vl * vl).max(vf * vf).sqrt().min(sp); } // belok tidak memakan laju
        k.vx = nfx * vf - nfz * vl;
        k.vz = nfz * vf + nfx * vl;
        k.spd = vf;

        let was_ramp = self.track.ramp(k.seg_f).is_some();
        let (old_gy, old_over) = (k.gy, k.over);
        let pt = self.track.pts[k.seg];
        k.x += (k.vx + pt.rx * push * FLOW) * dt;
        k.z += (k.vz + pt.rz * push * FLOW) * dt;
        self.clamp_to_track(i, e);
        let k = &mut self.karts[i];

        // vertikal: menempel di jalan, terbang di ujung tanjakan
        if !k.air && was_ramp && k.gy < old_gy - 0.8 && k.spd > base * 0.4 {
            k.air = true;
            k.jump = true;
            k.vy = 12.5 * (k.spd / base).clamp(0.6, 1.25);
            if self.track.glide_u(k.seg_f + 1.0).is_some_and(|u| u < 0.2) {
                (k.glide, k.dive) = (true, 0.0);
                bc(e, "kfx", json!({ "kind": "glide", "by": k.id }));
            }
        }
        if !k.air && k.over { (k.air, k.jump, k.vy) = (true, false, 0.0); }
        if k.air {
            match self.track.glide_u(k.seg_f).filter(|_| k.glide) {
                Some(u) => {
                    let to = k.gy + if k.over { PIT } else { 0.0 } + clearance(u, k.dive) - (u - 1.0).max(0.0) * 14.0;
                    k.vy = (to - k.y) * 7.0;
                }
                None => k.vy -= GRAVITY * self.track.spec.grav * dt,
            }
            k.y += k.vy * dt;
            // di bawah bibir jalan: jatuh ke jurang, atau membentur dinding seberang
            if k.y < k.gy + if k.over { PIT } else { 0.0 } - 1.6 && (k.over || old_over) {
                (k.fall_t, k.boost_t, k.drift_dir, k.drift_t, k.trick, k.jump) = (FALL_S, 0.0, 0, 0.0, false, false);
                k.glide = false;
                k.gems = k.gems.saturating_sub(3);
                bc(e, "kfx", json!({ "kind": "fall", "by": k.id }));
                return;
            }
            if k.y <= k.gy { // termasuk saat masih naik: tanjakan bisa menyusul lompatan kecil
                k.air = false;
                if k.jump { bc(e, "kfx", json!({ "kind": "land", "by": k.id, "trick": k.trick })); }
                if k.trick { k.push_boost(0.95); }
                (k.trick, k.jump, k.glide) = (false, false, false);
            }
        }
        if !k.air { k.y = k.gy; k.vy = 0.0; }

        // boost pad, kotak item, Kubik
        let up = k.up();
        if up < 1.2 && k.pad_cd <= 0.0 && k.spin_t <= 0.0 && self.track.pads.iter().any(|p| (k.x - p.x).hypot(k.z - p.z) < 3.9 && self.track.ahead(p.seg + 3, k.seg) < 7) {
            k.push_boost(1.0);
            k.pad_cd = 0.9;
            bc(e, "kfx", json!({ "kind": "pad", "by": k.id }));
        }
        if k.glide && k.pad_cd <= 0.0 && self.track.rings.iter().any(|p| (k.x - p.x).hypot(k.z - p.z) < 5.0 && (k.y + 1.2 - p.y).abs() < 4.2) {
            k.push_boost(1.0);
            k.pad_cd = 0.6;
            bc(e, "kfx", json!({ "kind": "ring", "by": k.id }));
        }
        if k.done { return; }
        // undian tiap slot berputar sendiri
        for second in [false, true] {
            let k = &mut self.karts[i];
            let t = if second { &mut k.next.roll_t } else { &mut k.roll_t };
            if !items_on || *t <= 0.0 { continue; }
            *t = (*t - dt).max(0.0);
            if *t > 0.0 { continue; }
            let (item, cnt) = self.roll_item(i);
            let k = &mut self.karts[i];
            if second { (k.next.item, k.next.cnt) = (item, cnt); } else { (k.item, k.cnt) = (item, cnt); }
            bc(e, "kfx", json!({ "kind": "got", "by": k.id, "item": item_key(item), "n": cnt }));
        }
        let k = &mut self.karts[i];
        if let Some(b) = self.track.boxes.iter_mut().find(|b| b.cd <= 0.0 && (k.x - b.x).hypot(k.z - b.z) < 3.2 && (k.y - b.y).abs() < 4.0) {
            b.cd = BOX_RESPAWN;
            if k.item == ITEM_NONE && k.roll_t <= 0.0 { k.roll_t = ROULETTE_S; } else if k.next.item == ITEM_NONE && k.next.roll_t <= 0.0 { k.next.roll_t = ROULETTE_S; }
            bc(e, "kfx", json!({ "kind": "box", "by": k.id, "x": r1(b.x), "y": r1(b.y), "z": r1(b.z) }));
        }
        for g in self.track.gems.iter_mut().filter(|g| g.cd <= 0.0 && (k.x - g.x).hypot(k.z - g.z) < 2.7 && (k.y - g.y).abs() < 4.0) {
            g.cd = GEM_RESPAWN;
            k.gems = (k.gems + 1).min(MAX_GEMS);
            bc(e, "kfx", json!({ "kind": "gem", "by": k.id }));
        }
    }

    /// Kapsul Meteor: terbang rendah mengikuti jalan dengan sendirinya, menerobos jurang dan siapa pun di depannya
    fn meteor(&mut self, i: usize, dt: f32, e: &mut Evs) {
        let base = self.base;
        let back = self.karts[i].rank <= self.karts.len().div_ceil(3) || self.gap_s(i) < 1.5;
        let k = &mut self.karts[i];
        let t = &self.track;
        k.meteor_t -= dt;
        // sudah kembali ke rombongan depan: selesai, sisanya harus diperjuangkan sendiri; masih di atas jurang: teruskan dulu
        if back { k.meteor_t = k.meteor_t.min(0.6); }
        if t.gap(k.seg_f) || t.gap((k.seg_f + 3.0) % t.n() as f32) || (0..8).any(|j| t.pit(k.seg_f + j as f32 * 0.5, k.lat, 1.0)) { k.meteor_t = k.meteor_t.max(0.1); }
        let isle = t.spec.isles.iter().find(|s| t.ahead(s.0, k.seg) < 14 || (s.0..=s.1).contains(&k.seg));
        let side = (k.lat * 0.8 + k.input.steer * 5.0).clamp(-0.6 * t.pts[k.seg].hw, 0.6 * t.pts[k.seg].hw); // masih bisa digeser untuk menabrak lawan
        let lat = isle.map_or(side, |s| if k.lat < 0.0 { -1.0 } else { 1.0 } * (s.2 + 3.4));
        let (tx, _, tz, _) = t.world_at(k.seg + 4, lat);
        k.yaw = wrap_angle(k.yaw + wrap_angle((tx - k.x).atan2(tz - k.z) - k.yaw).clamp(-7.0 * dt, 7.0 * dt));
        k.spd += (base * 1.75 - k.spd) * (5.0 * dt).min(1.0);
        (k.vx, k.vz) = (k.yaw.sin() * k.spd, k.yaw.cos() * k.spd);
        k.x += k.vx * dt;
        k.z += k.vz * dt;
        self.clamp_to_track(i, e);
        let k = &mut self.karts[i];
        if k.over { k.gy += PIT; }
        k.y += (k.gy + 0.5 - k.y) * (12.0 * dt).min(1.0);
        k.y = k.y.max(k.gy);
        (k.air, k.jump, k.trick, k.vy, k.spin_t) = (false, false, false, 0.0, 0.0);
        if k.meteor_t <= 0.0 { (k.meteor_t, k.y, k.over) = (0.0, k.gy, false); k.push_boost(0.7); k.invuln_t = 1.0; }
    }

    /// Jatuh sebentar, lalu diturunkan kembali ke tengah jalan. Segmen dibekukan supaya lap tidak kacau.
    fn falling(&mut self, i: usize, dt: f32) {
        let k = &mut self.karts[i];
        let was = k.fall_t;
        k.fall_t -= dt;
        if k.fall_t > 1.0 {
            k.vy -= GRAVITY * dt;
            k.slow(1.0 - 1.5 * dt);
            k.x += k.vx * dt;
            k.y += k.vy * dt;
            k.z += k.vz * dt;
            return;
        }
        if was > 1.0 {
            // jurang yang tidak mungkin dilompati dari posisi diam dilewati sekalian
            let gap = self.track.gaps.iter().find(|g| self.track.ahead(g.1, k.seg) < (g.1 - g.0 + 6).max(18));
            let mut seg = gap.map_or(k.seg, |g| g.1 + 2);
            let lat = (0..20).find_map(|_| self.track.safe_lat(seg, 0.0).or_else(|| { seg = (seg + 1) % self.track.n(); None })).unwrap_or(0.0);
            let (x, y, z, yaw) = self.track.world_at(seg, lat);
            (k.x, k.z, k.yaw, k.seg, k.seg_f, k.lat, k.gy, k.over) = (x, z, yaw, seg, seg as f32, lat, y, false);
            (k.vx, k.vy, k.vz, k.spd) = (0.0, 0.0, 0.0, 0.0);
        }
        k.y = k.gy + k.fall_t.max(0.0) * 8.0;
        if k.fall_t <= 0.0 { (k.fall_t, k.air, k.invuln_t) = (0.0, false, 1.5); }
    }

    fn step_sub(&mut self, e: &mut Evs) {
        let dt = DT;
        for p in self.track.boxes.iter_mut().chain(self.track.gems.iter_mut()) { p.cd = (p.cd - dt).max(0.0); }
        self.rare_t -= dt;
        self.bots(dt, e);
        let mut finished = vec![];
        let n = self.track.n();
        for i in 0..self.karts.len() {
            let prev = self.karts[i].seg;
            self.drive(i, dt, e);
            let k = &mut self.karts[i];
            if k.done { continue; }
            // lap sah hanya kalau tiga perempat lintasan lain sudah dilewati
            if k.seg < START_ZONE { k.started = true; }
            if k.started && k.seg * 4 >= n { k.cp |= 1 << (k.seg * 4 / n - 1); }
            if prev >= n - START_ZONE && k.seg < START_ZONE && k.cp == 7 {
                k.cp = 0;
                if k.lap >= self.laps {
                    k.done = true;
                    k.finish_ms = self.race_ms;
                    k.drop_items();
                    (k.kecil_t, k.tinta_t) = (0.0, 0.0);
                    finished.push(k.id);
                } else {
                    k.lap += 1;
                    bc(e, "kfx", json!({ "kind": "lap", "by": k.id, "lap": k.lap, "total": self.laps }));
                }
            }
        }
        self.collide(e);
        self.step_hazards(dt, e);
        self.step_projs(dt, e);

        // rintangan bergerak
        for m in 0..self.track.movers.len() {
            let mv = self.track.movers[m];
            if !mv.danger(self.race_ms) { continue; }
            let (mx, my, mz, _) = self.track.world_at(mv.seg, mv.lat(self.race_ms));
            for i in 0..self.karts.len() {
                let k = &mut self.karts[i];
                if mv.kind == 3 {
                    // pemantul: mendorong keluar dan membalik laju ke arahnya, tanpa membuat terpelanting
                    let (dx, dz) = (k.x - mx, k.z - mz);
                    let d = dx.hypot(dz).max(0.01);
                    if d > mv.r + 1.3 || (k.y - my).abs() > mv.r * 1.6 || k.fall_t > 0.0 || k.meteor_t > 0.0 { continue; }
                    let (nx, nz) = (dx / d, dz / d);
                    (k.x, k.z) = (mx + nx * (mv.r + 1.3), mz + nz * (mv.r + 1.3));
                    let vn = k.vx * nx + k.vz * nz;
                    if vn >= 0.0 { continue; }
                    let out = -vn * 1.55 + 6.0;
                    (k.vx, k.vz) = (k.vx + nx * out, k.vz + nz * out);
                    k.spd = k.vx * k.yaw.sin() + k.vz * k.yaw.cos();
                    let id = k.id;
                    if k.bump_cd <= 0.0 { k.bump_cd = 0.25; bc(e, "kfx", json!({ "kind": "pantul", "by": id, "m": m, "x": r1(mx), "y": r1(my), "z": r1(mz) })); }
                    continue;
                }
                if (k.x - mx).hypot(k.z - mz) < mv.r + 1.0 && (k.y - my).abs() < mv.r * 1.6 && k.spin_t <= 0.0 && k.meteor_t <= 0.0 { self.hit(i, 0, "rintang", 1.1, e); }
            }
        }
        // gelombang pulsa: menyapu jebakan & proyektil, yang sedang melompat selamat
        for w in 0..self.waves.len() {
            let wv = &mut self.waves[w];
            wv.r += WAVE_SPD * dt;
            let (by, x, y, z, r) = (wv.owner, wv.x, wv.y, wv.z, wv.r);
            self.hazards.retain(|h| (h.x - x).hypot(h.z - z) > r || (h.y - y).abs() > 8.0);
            self.projs.retain(|p| p.owner == by || (p.x - x).hypot(p.z - z) > r + 2.0 || (p.y - y).abs() > 12.0);
            for i in 0..self.karts.len() {
                let k = &self.karts[i];
                if k.done || (k.y - y).abs() > 8.0 || (k.x - x).hypot(k.z - z) > r || !self.waves[w].hit.insert(k.id) { continue; }
                if k.up() > 0.25 && k.up() < PIT / 2.0 { bc(e, "kfx", json!({ "kind": "dodge", "by": k.id })); } else { self.hit(i, by, "pulsa", 0.9, e); }
            }
        }
        self.waves.retain(|w| w.r < WAVE_MAX);

        let mut order: Vec<usize> = (0..self.karts.len()).collect();
        order.sort_by(|&a, &b| {
            let (a, b) = (&self.karts[a], &self.karts[b]);
            b.done.cmp(&a.done).then(if a.done { a.finish_ms.cmp(&b.finish_ms).then(a.rank.cmp(&b.rank)) } else { b.progress(n).total_cmp(&a.progress(n)) })
        });
        for (pos, i) in order.into_iter().enumerate() { self.karts[i].rank = pos + 1; }
        for id in finished {
            let rank = self.karts.iter().find(|k| k.id == id).map_or(1, |k| k.rank);
            if self.winner.is_none() {
                self.winner = Some(id);
                self.finish_ms = Some(FINISH_WAIT_MS);
            }
            bc(e, "kfx", json!({ "kind": "finish", "by": id, "rank": rank, "ms": self.race_ms }));
        }
    }

    fn step_hazards(&mut self, dt: f32, e: &mut Evs) {
        let mut h = 0;
        while h < self.hazards.len() {
            let z = &mut self.hazards[h];
            (z.grace, z.arm, z.ttl) = (z.grace - dt, z.arm - dt, z.ttl - dt);
            let (kind, owner, x, y, zz, own_safe) = (z.kind, z.owner, z.x, z.y, z.z, z.grace > 0.0);
            let mut gone = z.ttl <= 0.0;
            if z.arm <= 0.0 {
                let r = if kind == Hz::Slime { 2.1 } else { 3.0 };
                for i in 0..self.karts.len() {
                    let k = &self.karts[i];
                    if gone || k.done || k.fall_t > 0.0 || k.siluman_t > 0.0 || (own_safe && k.id == owner) || (k.x - x).hypot(k.z - zz) > r || (k.y - y).abs() > 1.3 { continue; }
                    gone = kind == Hz::Bom || self.hit(i, owner, "slime", 1.1, e);
                }
            }
            if !gone { h += 1; continue; }
            self.hazards.remove(h);
            if kind == Hz::Bom { self.explode(x, y, zz, owner, "bom", e); }
        }
        // yang menempel di belakang penyeret senjata ikut kena
        for i in 0..self.karts.len() {
            let k = &self.karts[i];
            if !k.trail || k.done { continue; }
            let (id, item, y, x, z) = (k.id, item_key(k.item), k.y, k.x - k.yaw.sin() * 3.3, k.z - k.yaw.cos() * 3.3);
            let near = self.karts.iter().position(|o| o.id != id && !o.done && o.fall_t <= 0.0 && (o.y - y).abs() < 1.3 && (o.x - x).hypot(o.z - z) < 1.9);
            if near.is_some_and(|j| self.hit(j, id, item, 1.1, e)) {
                let k = &mut self.karts[i];
                (k.item, k.cnt, k.trail) = (ITEM_NONE, 0, false);
            }
        }
    }

    fn step_projs(&mut self, dt: f32, e: &mut Evs) {
        let mut n = 0;
        while n < self.projs.len() {
            let p = &mut self.projs[n];
            p.age += dt;
            let homing = matches!(p.kind, Pj::Kejar | Pj::Emas);
            let back = p.kind == Pj::Cakram && p.age > 0.7;
            if p.kind == Pj::Emas && p.target.is_none_or(|id| self.karts.iter().any(|k| k.id == id && k.done)) { p.ttl = 0.0; }
            let tgt = if back { Some(p.owner) } else { p.target }.and_then(|id| self.karts.iter().find(|k| k.id == id && !k.done && k.fall_t <= 0.0));
            let near = tgt.filter(|t| (t.x - p.x).hypot(t.z - p.z) < if back { 400.0 } else { 34.0 } && (t.y - p.y).abs() < 16.0);
            if homing || back {
                let (tx, tz) = near.map_or_else(|| { let q = &self.track.pts[(p.seg + 5) % self.track.n()]; (q.x, q.z) }, |t| (t.x, t.z));
                let d = wrap_angle((tx - p.x).atan2(tz - p.z) - p.yaw);
                let rate = match p.kind { Pj::Kejar => 5.0, Pj::Emas => 9.0, _ => 14.0 } * dt;
                p.yaw = wrap_angle(p.yaw + d.clamp(-rate, rate));
            }
            let (ax, az) = (p.x, p.z);
            p.x += p.yaw.sin() * p.spd * dt;
            p.z += p.yaw.cos() * p.spd * dt;
            let (seg, seg_f, lat) = self.track.nearest(p.x, p.z, p.seg);
            p.seg = seg;
            // yang mengejar ikut naik ke sasaran yang sedang terbang; bola emas melayang di atas kepala yang lain
            let mut y = self.track.ground(seg_f) + if p.kind == Pj::Emas { 6.0 } else { 0.0 };
            if let Some(t) = near { y = y.max(t.y); }
            p.y = if homing { p.y + (y - p.y) * (10.0 * dt).min(1.0) } else { y };
            let pt = self.track.pts[seg];
            let limit = pt.hw + SHOULDER - 0.9;
            // tembakan pecah di pulau dan jatuh di tepi tanpa pagar
            let mut dead = p.age > p.ttl || (!homing && !back && (lat.abs() < self.track.isle(seg_f) || (lat.abs() > pt.hw + OPEN_W && self.track.is_open(seg, lat) && !self.track.gap(seg_f))));
            if lat.abs() > limit && !back && p.kind != Pj::Emas {
                dead |= p.bounces == 0;
                p.bounces = p.bounces.saturating_sub(1);
                p.x -= pt.rx * (lat - lat.signum() * limit);
                p.z -= pt.rz * (lat - lat.signum() * limit);
                let (vx, vz) = (p.yaw.sin(), p.yaw.cos());
                let vn = vx * pt.rx + vz * pt.rz;
                if vn * lat > 0.0 { p.yaw = (vx - 2.0 * vn * pt.rx).atan2(vz - 2.0 * vn * pt.rz); }
            }
            let (bx, bz, y, yaw, kind, owner, fresh) = (p.x, p.z, p.y, p.yaw, p.kind, p.owner, p.age < 0.5);
            if back && near.is_some_and(|t| point_seg_dist2(t.x, t.z, ax, az, bx, bz) < 16.0) { dead = true; } // cakram kembali ke pemiliknya
            if kind == Pj::Emas {
                if !dead && near.is_some_and(|t| point_seg_dist2(t.x, t.z, ax, az, bx, bz) < 9.0) {
                    let t = near.unwrap();
                    let (x, y, z) = (t.x, t.y, t.z);
                    self.explode(x, y, z, owner, "emas", e);
                    dead = true;
                }
            } else {
                // tembakan menyapu jebakan di jalan
                if !homing && !dead {
                    if let Some(h) = self.hazards.iter().position(|h| h.arm <= 0.0 && point_seg_dist2(h.x, h.z, ax, az, bx, bz) < 4.8 && (h.y - y).abs() < 2.0) {
                        let h = self.hazards.remove(h);
                        dead = kind != Pj::Cakram;
                        if h.kind == Hz::Bom { self.explode(h.x, h.y, h.z, owner, "bom", e); }
                    }
                }
                let (name, r, spin) = match kind { Pj::Kejar => ("kejar", 0.95f32, 1.35), Pj::Api => ("api", 0.7, 0.75), Pj::Cakram => ("cakram", 1.2, 1.1), _ => ("bola", 0.95, 1.35) };
                for i in 0..self.karts.len() {
                    let k = &self.karts[i];
                    if dead || ((fresh || kind == Pj::Cakram) && k.id == owner) || (k.y - y).abs() > if homing { 5.0 } else { 1.8 } { continue; }
                    if k.circles().iter().any(|c| point_seg_dist2(c.0, c.1, ax, az, bx, bz) < (BODY_R + r).powi(2)) {
                        dead = (self.guard(i, owner, name, yaw, e) || self.hit(i, owner, name, spin, e)) && kind != Pj::Cakram;
                    }
                }
            }
            if dead { self.projs.remove(n); } else { n += 1; }
        }
    }

    fn snap_json(&self) -> Value {
        let c = |v: f32| (v * 100.0).round() as i32;
        let mask = |v: &[Pick]| v.iter().enumerate().filter(|(_, p)| p.cd <= 0.0).fold(0u64, |a, (i, _)| a | 1 << i); // <= 52 bit: aman di angka JS
        let karts: Vec<Value> = self.karts.iter().map(|k| {
            let pt = &self.track.pts[k.seg];
            let wrong = !k.done && k.fall_t <= 0.0 && k.spd > 6.0 && k.yaw.sin() * pt.tx + k.yaw.cos() * pt.tz < -0.35;
            json!([
                k.id, c(k.x), c(k.y), c(k.z), (k.yaw * 1000.0).round() as i32, c(k.spd), k.lap, k.rank, k.item, (k.roll_t * 1000.0) as i32,
                k.fx_bits(wrong, self.projs.iter().any(|p| p.target == Some(k.id))), k.drift_lvl(), k.drift_dir, (k.input.steer * 10.0).round() as i32, k.done as u8,
                k.cnt, k.gems, c(k.gy), c(k.vx), c(k.vz), k.next.item, k.next.cnt, (k.next.roll_t > 0.0) as u8
            ])
        }).collect();
        json!({
            "ms": self.race_ms, "f": self.finish_ms.unwrap_or(0), "ks": karts, "b": mask(&self.track.boxes), "g": mask(&self.track.gems),
            "h": self.hazards.iter().map(|h| json!([h.id, h.kind as u8, c(h.x), c(h.y), c(h.z), h.owner, (h.arm.max(0.0) * 1000.0) as i32])).collect::<Vec<_>>(),
            "p": self.projs.iter().map(|p| json!([p.id, p.kind as u8, c(p.x), c(p.y), c(p.z), (p.yaw * 1000.0).round() as i32, c(p.spd)])).collect::<Vec<_>>(),
        })
    }

    /// Hitung mundur habis: gas yang mulai ditekan pada saat yang pas memberi start turbo
    fn go(&mut self, e: &mut Evs) {
        self.ph = Ph::Race;
        self.cd_ms = 0;
        for k in &mut self.karts {
            if k.bot { k.rev_ms = if fastrand::u8(0..4) < self.bot_level { 700 } else { 0 }; }
            let lvl = match k.rev_ms { 450..=950 => 2, 150..=1350 => 1, _ => 0 };
            if lvl > 0 && (k.bot || k.input.gas) {
                k.push_boost(if lvl == 2 { 1.4 } else { 0.7 });
                bc(e, "kfx", json!({ "kind": "launch", "by": k.id, "lvl": lvl }));
            }
        }
        bc(e, "kfx", json!({ "kind": "go" }));
        bc(e, "snap", self.snap_json());
    }

    fn step_tick(&mut self, e: &mut Evs) -> bool {
        if self.ph == Ph::Over {
            self.next_tick = None;
            return false;
        }
        // jadwal tetap 20 Hz (tidak melenceng), kecuali server sempat tertinggal
        let (now, step) = (Instant::now(), Duration::from_millis(TICK_MS));
        self.next_tick = Some(self.next_tick.map(|t| t + step).filter(|t| *t > now).unwrap_or(now + step));
        match self.ph {
            Ph::Pick => {
                self.cd_ms -= TICK_MS as i64;
                if self.cd_ms > 0 && !self.karts.iter().all(|k| k.ok) { return false; }
                self.ph = Ph::Count;
                self.cd_ms = 4000;
                true
            }
            Ph::Rest => {
                self.cd_ms -= TICK_MS as i64;
                let skip = self.karts.iter().any(|k| !k.bot) && self.karts.iter().all(|k| k.ok);
                if self.cd_ms > 0 && !skip { return false; }
                self.next_race();
                true
            }
            Ph::Count => {
                let prev = (self.cd_ms + 999) / 1000;
                self.cd_ms -= TICK_MS as i64;
                if self.cd_ms <= 0 {
                    self.go(e);
                    return true;
                }
                let cur = (self.cd_ms + 999) / 1000;
                if cur != prev && cur <= 3 { bc(e, "kfx", json!({ "kind": "cd", "n": cur })); }
                cur != prev
            }
            _ => {
                let done = self.karts.iter().filter(|k| k.done).count();
                self.race_ms += TICK_MS;
                for _ in 0..SUBSTEPS { self.step_sub(e); }
                if let Some(rem) = self.finish_ms.as_mut() { *rem = rem.saturating_sub(TICK_MS); }
                let humans = self.karts.iter().any(|k| !k.bot);
                let waiting = self.karts.iter().any(|k| !k.done && (!k.bot || !humans));
                if (self.winner.is_some() && (!waiting || self.finish_ms == Some(0))) || self.race_ms >= MAX_RACE_MS {
                    self.end_race();
                }
                bc(e, "snap", self.snap_json());
                self.ph != Ph::Race || self.karts.iter().filter(|k| k.done).count() != done
            }
        }
    }
}

impl Game for Kart {
    fn action(&mut self, from: u32, _host: bool, a: &Value, e: &mut Evs) -> bool {
        let Some(i) = self.karts.iter().position(|k| k.id == from && !k.bot) else { return false };
        let on = |key: &str| a[key].as_bool().unwrap_or(a[key].as_u64() == Some(1));
        match a["a"].as_str().unwrap_or("") {
            "in" => {
                let (ph, cd) = (self.ph, self.cd_ms);
                let k = &mut self.karts[i];
                let new = Input { steer: a["st"].as_f64().unwrap_or(0.0).clamp(-1.0, 1.0) as f32, gas: on("gas"), brake: on("brk"), drift: on("dr") };
                if ph == Ph::Count && new.gas != k.input.gas { k.rev_ms = if new.gas { cd } else { 0 }; }
                k.input = new;
                false
            }
            "use" => { self.use_item(i, e); false }
            // tombol senjata ditahan = diseret sebagai tameng, dilepas = dipakai; yang tidak bisa diseret langsung dipakai
            "hold" => {
                let k = &mut self.karts[i];
                if self.ph != Ph::Race || k.done || k.spin_t > 0.0 || k.fall_t > 0.0 || k.meteor_t > 0.0 { return false; }
                if k.can_trail() { k.trail = true; } else { self.use_item(i, e); }
                false
            }
            "rel" => { if self.karts[i].trail { self.use_item(i, e); self.karts[i].trail = false; } false } // tetap terlepas walau sedang jatuh atau terpelanting
            "next" if self.ph == Ph::Rest => !std::mem::replace(&mut self.karts[i].ok, true),
            "pick" if self.ph == Ph::Pick => {
                let k = &mut self.karts[i];
                let part = |key: &str, len: usize, old: usize| a[key].as_u64().map(|x| x as usize).filter(|x| *x < len).unwrap_or(old);
                k.ch = part("c", N_CHARS, k.ch);
                k.set_kit([part("v", VEHICLES.len(), k.kit[0]), part("w", WHEELS.len(), k.kit[1]), part("g", GLIDERS.len(), k.kit[2])]);
                k.ok = on("ok");
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, e: &mut Evs) { self.step_tick(e); }
    fn on_tick(&mut self, e: &mut Evs) -> bool { self.step_tick(e) }
    fn deadline(&self) -> Option<Instant> { self.next_tick }

    fn view(&self, _viewer: u32) -> Value {
        let t = &self.track;
        let r2 = |v: f32| (v * 100.0).round() / 100.0;
        let table = self.standings();
        let pos = |v: &[Pick]| v.iter().map(|b| json!([r1(b.x), r1(b.y), r1(b.z)])).collect::<Vec<_>>();
        json!({
            "phase": match self.ph { Ph::Pick => "pick", Ph::Count => "count", Ph::Race => "race", Ph::Rest => "rest", Ph::Over => "over" },
            "cd": (self.cd_ms + 999) / 1000,
            "race_no": self.race_no + 1, "tour": self.tracks.iter().map(|id| SPECS.iter().find(|s| s.id == *id).map(|s| s.name.as_str())).collect::<Vec<_>>(),
            "laps": self.laps, "cc": self.cc, "items_on": self.items_on,
            "track": {
                "id": t.id, "name": t.name, "grip": t.grip, "song": t.spec.song,
                "pts": t.pts.iter().map(|p| json!([r2(p.x), r2(p.y), r2(p.z), r1(p.hw)])).collect::<Vec<_>>(),
                "pads": t.pads.iter().map(|p| json!([r1(p.x), r1(p.y), r1(p.z), r2(p.yaw)])).collect::<Vec<_>>(),
                "boxes": pos(&t.boxes), "gems": pos(&t.gems), "ramps": t.ramps, "gaps": t.gaps, "glides": t.glides,
                "rings": t.rings.iter().map(|p| json!([r1(p.x), r1(p.y), r1(p.z), r2(p.yaw)])).collect::<Vec<_>>(), "zones": t.spec.zones, "isles": t.spec.isles, "open": t.spec.open, "holes": t.holes.iter().map(|h| json!([h.seg, r2(h.lat), h.yaw, r2(h.x), r2(h.y), r2(h.z)])).collect::<Vec<_>>(), "open_w": OPEN_W, "ramp": [RAMP_LEN, RAMP_H],
                "movers": t.movers.iter().map(|m| json!([m.seg, r2(m.amp), m.period, m.phase, m.r, m.kind])).collect::<Vec<_>>(),
            },
            // tabel komponen hanya perlu saat merakit
            "parts": (self.ph == Ph::Pick).then(|| json!({ "v": VEHICLES, "w": WHEELS, "g": GLIDERS, "bike": BIKE_FROM })),
            // place = posisi klasemen; pos = posisi finis tiap balapan yang sudah selesai
            "players": self.karts.iter().zip(&self.ps).enumerate().map(|(i, (k, p))| json!({
                "place": table.iter().position(|&j| j == i).unwrap_or(0) + 1, "pos": k.pos, "pts": k.pts(),
                "id": k.id, "name": p.name, "color": k.color, "char": k.ch, "kit": k.kit, "bike": k.bike(), "turn": k.st.turn, "ok": k.ok, "bot": k.bot, "rank": k.rank, "lap": k.lap, "done": k.done, "time_ms": k.finish_ms,
            })).collect::<Vec<_>>(),
            "snap": self.snap_json(),
            "winner": self.winner,
        })
    }

    fn sync(&self, _viewer: u32) -> Vec<Value> { vec![ev("snap", self.snap_json())] }

    fn result(&self) -> Option<Value> {
        if self.ph != Ph::Over { return None; }
        let n = self.karts.len() as i64;
        let mut pts = vec![0; self.karts.len()];
        for (place, i) in self.standings().into_iter().enumerate() { pts[i] = (n - place as i64) * 100; }
        Some(json!({ "scores": scores(&self.ps, &pts) }))
    }
}

#[cfg(test)]
mod t {
    use super::*;

    fn ps(n: u32) -> Vec<P> { (1..=n).map(|id| P { id, name: format!("p{id}") }).collect() }
    fn race(n: u32, track: &str) -> Kart {
        let mut g = Kart::new(ps(n), &json!({"track": track, "laps": 2, "show": 0}));
        for k in &mut g.karts { k.set_kit([0, 0, 0]); }
        g
    }
    fn put(g: &mut Kart, i: usize, seg: usize, lat: f32, spd: f32) {
        let (x, _, z, yaw) = g.track.world_at(seg, lat);
        let y = g.track.ground(seg as f32);
        let k = &mut g.karts[i];
        (k.x, k.y, k.gy, k.z, k.yaw, k.seg, k.seg_f, k.lat) = (x, y, y, z, yaw, seg, seg as f32, lat);
        (k.vx, k.vz, k.spd, k.air) = (yaw.sin() * spd, yaw.cos() * spd, spd, false);
        (k.glide, k.jump, k.boost_t, k.vy) = (false, false, 0.0, 0.0);
    }
    fn has(e: &Evs, kind: &str) -> bool { e.iter().any(|v| v.msg["kind"] == kind) }
    fn ticks(g: &mut Kart, n: usize, e: &mut Evs) { for _ in 0..n { g.tick(e); } }

    #[test]
    fn tur_tiga_balapan() {
        let mut g = Kart::new(ps(4), &json!({"track": "kue", "mode": "tur", "laps": 1, "show": 0, "speed": "250", "bot_ids": [2, 3, 4]}));
        assert!(g.tracks.len() == 3 && g.tracks[0] == "kue" && g.tracks.iter().collect::<HashSet<_>>().len() == 3);
        let (mut e, kit, mut races) = (vec![], g.karts[0].kit, 0);
        g.karts[0].bot = true; // bot menyetir untuk pemain 1
        loop {
            while g.ph == Ph::Race || g.ph == Ph::Count { g.tick(&mut e); }
            races += 1;
            assert!(g.karts.iter().all(|k| k.pos.len() == races) && g.result().is_some() == (races == 3));
            let sum: u32 = g.karts.iter().map(|k| k.pts()).sum();
            assert_eq!(sum, races as u32 * (10 + 8 + 6 + 5));
            if g.ph == Ph::Over { break; }
            // jeda: tidak lanjut sendiri sebelum semua pemain siap
            g.karts[0].bot = false;
            g.karts[0].ok = false;
            ticks(&mut g, 3, &mut e);
            assert!(g.ph == Ph::Rest);
            let lead = g.standings()[0];
            assert!(g.action(1, true, &json!({"a": "next"}), &mut e) && !g.action(1, true, &json!({"a": "next"}), &mut e));
            g.tick(&mut e);
            assert!(g.ph == Ph::Count && g.track.id == g.tracks[races] && g.karts[lead].rank == 1 && g.karts[0].kit == kit);
            assert!(g.race_ms == 0 && g.winner.is_none() && g.karts.iter().all(|k| !k.done && k.item == 0 && k.gems == 0));
            g.karts[0].bot = true;
        }
        // juara = poin terbanyak, dan skor akhir mengikuti klasemen tur (bukan balapan terakhir)
        let best = g.karts.iter().map(|k| k.pts()).max().unwrap();
        assert_eq!(g.karts.iter().find(|k| Some(k.id) == g.winner).unwrap().pts(), best);
        g.karts[0].pos = vec![1, 1, 4];
        for (i, p) in [(1, vec![2, 3, 1]), (2, vec![3, 2, 2]), (3, vec![4, 4, 3])] { g.karts[i].pos = p; }
        for k in &mut g.karts { k.rank = k.pos[2]; }
        assert_eq!(g.standings(), [0, 1, 2, 3]); // 25, 24, 22, 16
        g.karts[1].pos = vec![2, 2, 2];
        g.karts[2].pos = vec![3, 1, 2]; // seri 24: penentunya balapan terakhir
        (g.karts[1].rank, g.karts[2].rank) = (3, 2);
        assert_eq!(g.standings(), [0, 2, 1, 3]);
        assert_eq!(g.result().unwrap()["scores"][0], json!([1, 400]));
        assert_eq!(race(2, "kue").tracks, ["kue"]);
    }

    #[test]
    fn semua_lintasan_valid() {
        let mut salah = vec![];
        for id in track_ids() {
            let t = Track::build(id, true);
            let (n, sp) = (t.n(), t.spec);
            println!("{id}: {n} titik, {:.0} unit", n as f32 * SEG_LEN);
            assert_eq!((t.boxes.len(), t.gems.len(), t.id), (BOX_ROWS * 4, GEM_ROWS * 5, id));
            assert!(t.gems.len() <= 52 && n > 400, "{id}");
            let mut cek = |ok: bool, s: String| if !ok { salah.push(format!("{id}: {s}")) };
            for i in 0..n {
                let (p, q) = (t.pts[i], t.pts[(i + 1) % n]);
                let len = (q.x - p.x).hypot(q.z - p.z);
                let r = len / wrap_angle(t.yaw(i + 1) - t.yaw(i)).abs().max(1e-4);
                cek(r > p.hw + SHOULDER + 4.0, format!("tikungan {i} terlalu tajam ({r})"));
                cek((q.y - p.y).abs() / len < 0.3, format!("terlalu curam di {i}"));
                for j in i + 20..n {
                    if i + n - j < 20 { continue; }
                    let o = t.pts[j];
                    let d = (p.x - o.x).hypot(p.z - o.z);
                    cek(d > p.hw + o.hw + 14.0 || (p.y - o.y).abs() > 14.0, format!("jalan {i} dan {j} berhimpit ({d}, beda tinggi {})", (p.y - o.y).abs()));
                }
            }
            let lurus = |r: usize, len: usize| (1..=len).all(|k| t.curve(r, k).abs() < 0.5);
            for &r in &t.ramps {
                cek(lurus(r, 14) || sp.glides.iter().any(|g| g.0 == r), format!("tanjakan {r} mendarat di tikungan"));
                for s in t.boxes.iter().map(|b| b.seg).chain(t.movers.iter().map(|m| m.seg)) { cek(t.ahead(s, r) > 11, format!("{s} menempel di tanjakan {r}")); }
                for z in &sp.zones { cek(z.2 != 1 || t.ahead(r, z.1) > 8, format!("lengket {} sebelum tanjakan {r}", z.1)); }
            }
            for &(a, b) in &sp.gaps {
                let r = sp.ramps.iter().find(|&&r| a >= r && a - r == 3);
                cek(r.is_some_and(|&r| lurus(r, 18)) && b - a <= 4, format!("jurang {a} tanpa tanjakan / pendaratan"));
                cek(sp.pads.iter().any(|p| (4..=9).contains(&t.ahead(a, p.0))), format!("jurang {a} tanpa pelat dorong"));
            }
            for &(a, b, w) in &sp.isles { for i in a..=b { cek(t.pts[i].hw + SHOULDER - w > 13.0, format!("jalur pulau sempit di {i}")); } }
            // yang jatuh tidak boleh menimpa jalan lain di bawahnya
            for i in 0..n {
                for side in [-1.0f32, 1.0] {
                    if !t.is_open(i, side) || t.glides.iter().any(|g| (g.0..=g.1).contains(&i)) { continue; } // jalur terbang boleh melintas di atas jalan lain
                    let (x, y, z, _) = t.world_at(i, side * (t.pts[i].hw + OPEN_W + 4.0));
                    for j in (0..n).filter(|&j| t.ahead(j, i).min(t.ahead(i, j)) > 20) {
                        let o = t.pts[j];
                        cek(o.y > y || (x - o.x).hypot(z - o.z) > o.hw + SHOULDER + 5.0, format!("tepi terbuka {i} di atas jalan {j}"));
                    }
                }
            }
            for (g, &(a, b)) in sp.glides.iter().zip(&t.glides) {
                cek((18..=34).contains(&(b - a)) && b + 24 < n - 14 && a > 40, format!("jalur terbang {g:?} terlalu pendek/panjang atau dekat garis start"));
                cek(t.curve(b - 6, 16).abs() < 0.75, format!("jalur terbang {a} mendarat di tikungan"));
                cek(sp.pads.iter().any(|p| (4..=9).contains(&t.ahead(a, p.0))), format!("jalur terbang {a} tanpa pelat dorong"));
                for s in sp.movers.iter().map(|m| m.0).chain(sp.isles.iter().map(|i| i.0)).chain(sp.ramps.iter().copied()).chain(sp.pads.iter().map(|p| p.0).filter(|p| *p > a)) { cek(!(a - 8..b + 6).contains(&s), format!("{s} di dalam jalur terbang {a}")); }
            }
            for g in t.gems.iter().filter(|g| t.glides.is_empty() || !t.gap(g.seg as f32)) { cek(!t.gap(g.seg as f32) && t.isle(g.seg as f32) == 0.0, format!("kubik {} di jurang/pulau", g.seg)); }
            // lubang & pemantul: tiap baris menyisakan celah >= 6.5 unit, jauh dari pendaratan, pulau, dan jalur terbang
            let solid: Vec<(usize, f32, f32)> = t.holes.iter().map(|h| (h.seg, h.lat, h.yaw)).chain(t.movers.iter().filter(|m| m.kind == 3).map(|m| (m.seg, m.amp, m.r))).collect();
            for &(seg, lat, rad) in &solid {
                let hw = t.pts[seg].hw;
                cek(lat.abs() + rad < hw + 1.0 && (1.2..=3.6).contains(&rad), format!("lubang/pemantul {seg} keluar jalan"));
                cek(!t.ramps.iter().any(|&r| t.ahead(seg + 2, r) < 17), format!("lubang/pemantul {seg} di dekat tanjakan"));
                cek(t.isle(seg as f32) == 0.0 && !t.glides.iter().any(|&(a, b)| (a - 8..b + 8).contains(&seg)), format!("lubang/pemantul {seg} di pulau/jalur terbang"));
                cek(t.ahead(seg, 0) > 12 && t.ahead(0, seg) > 24, format!("lubang/pemantul {seg} di dekat garis start"));
                let row: Vec<_> = solid.iter().filter(|o| o.0.abs_diff(seg) as f32 * SEG_LEN < rad + o.2).collect();
                let (mut run, mut best) = (0.0f32, 0.0f32);
                for j in 0..(hw * 4.0) as usize { let l = -hw + j as f32 * 0.5; if row.iter().any(|o| (o.1 - l).abs() < o.2) { run = 0.0 } else { run += 0.5 } best = best.max(run); }
                cek(best >= 6.5, format!("baris lubang/pemantul {seg} menyisakan celah {best} saja"));
            }
            for m in &t.movers { cek(t.isle(m.seg as f32) == 0.0, format!("rintangan {} di pulau", m.seg)); }
        }
        assert!(salah.is_empty(), "{} masalah:\n{}", salah.len(), salah.iter().take(40).cloned().collect::<Vec<_>>().join("\n"));
    }

    /// Jalan lambat ke jurang = jatuh lalu kembali di seberang; laju normal = selamat di semua cc
    #[test]
    fn jurang_dan_tepi_terbuka() {
        for id in track_ids() {
            for (cc, base) in CCS {
                let mut g = Kart::new(ps(1), &json!({"track": id, "show": 0, "speed": cc.to_string()}));
                g.karts[0].set_kit([0, 0, 0]);
                for (a, b) in g.track.gaps.clone() {
                    let glide = g.track.glides.contains(&(a, b));
                    let mut e = vec![];
                    put(&mut g, 0, a - 6, 0.0, base * 0.9);
                    g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
                    for _ in 0..200 { if g.karts[0].seg <= b + 1 && g.karts[0].seg + 9 > a { g.tick(&mut e); } }
                    assert!(!has(&e, "fall") && has(&e, "glide") == glide && g.karts[0].seg > b, "{id} {cc}cc: jatuh di jurang {a}");
                    let mut e = vec![];
                    put(&mut g, 0, a - 1, 0.0, base * 0.36);
                    g.karts[0].gems = 5;
                    g.action(1, true, &json!({"a": "in", "gas": 0}), &mut e);
                    for _ in 0..200 { if !has(&e, "fall") { g.tick(&mut e); } }
                    ticks(&mut g, 45, &mut e);
                    let k = &g.karts[0];
                    assert!(has(&e, "fall") && k.fall_t == 0.0 && k.gems <= 2 && k.seg > b && !k.over, "{id} {cc}cc: jatuh {} seg {} {} kubik {} over {}", has(&e, "fall"), k.seg, k.fall_t, k.gems, k.over);
                }
            }
            let mut g = race(1, id);
            for &(a, b, m) in &g.track.spec.open {
                let (mut e, seg, side) = (vec![], (a + b) / 2, if m & 1 != 0 { -1.0 } else { 1.0 });
                if g.track.gap(seg as f32) { continue; }
                let p = g.track.pts[seg];
                put(&mut g, 0, seg, side * (p.hw + 1.0), 0.0);
                (g.karts[0].vx, g.karts[0].vz) = (p.rx * side * 14.0, p.rz * side * 14.0);
                g.karts[0].yaw = (p.rx * side).atan2(p.rz * side);
                ticks(&mut g, 50, &mut e);
                let k = &g.karts[0];
                assert!(has(&e, "fall") && k.fall_t == 0.0 && k.lat.abs() < 1.0 && (k.y - k.gy).abs() < 0.1, "{id}: tepi {a}");
            }
        }
    }

    #[test]
    fn pulau_padat_dan_permukaan() {
        for id in track_ids() {
            let mut g = race(1, id);
            for &(a, b, w) in &g.track.spec.isles {
                let mut e = vec![];
                put(&mut g, 0, a - 2, 0.5, 50.0);
                g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
                for _ in 0..160 {
                    g.step_sub(&mut e);
                    let k = &g.karts[0];
                    if k.seg > a + 4 && k.seg + 4 < b { assert!(k.lat.abs() >= g.track.isle(k.seg_f) + 1.0, "{id}: menembus pulau {w}"); }
                }
                assert!(g.karts[0].seg > (a + b) / 2, "{id}: tersangkut di pulau");
            }
        }
        let mut g = race(1, "dirt");
        let mut e = vec![];
        put(&mut g, 0, 143, 8.0, 45.0);
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        ticks(&mut g, 12, &mut e);
        assert!(g.karts[0].spd < 36.0, "lumpur memperlambat");
    }

    #[test]
    fn tumbukan_solid() {
        let mut g = race(2, "desert");
        let mut e = vec![];
        put(&mut g, 0, 5, 0.0, 52.0);
        put(&mut g, 1, 8, 0.0, 0.0);
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        for _ in 0..25 {
            g.tick(&mut e);
            let d = (g.karts[1].x - g.karts[0].x).hypot(g.karts[1].z - g.karts[0].z);
            assert!(d >= BODY_R * 1.9, "kart saling menembus: {d}");
        }
        assert!(has(&e, "bump") && g.karts[1].spd > 5.0, "yang ditabrak terdorong");
        // di jalan layang yang bersilangan (beda tinggi) tidak bertabrakan
        put(&mut g, 0, 40, 0.0, 0.0);
        let k = &g.karts[0];
        let (x, y, z) = (k.x, k.y, k.z);
        put(&mut g, 1, 40, 0.0, 0.0);
        (g.karts[1].x, g.karts[1].y, g.karts[1].z) = (x, y + 12.0, z);
        g.collide(&mut e);
        assert_eq!(g.karts[0].x, x);
    }

    #[test]
    fn drift_tiga_tingkat_dan_kubik() {
        let mut g = race(1, "sirkuit");
        let mut e = vec![];
        // setir ke dalam mengisi 2,5x lebih cepat daripada membuang ke luar, dan tingkatnya naik satu per satu
        let mut charge = |st: f32| {
            put(&mut g, 0, 90, 0.0, 44.0);
            (g.karts[0].drift_dir, g.karts[0].input) = (1, Input { steer: st, gas: true, brake: false, drift: true });
            (g.karts[0].prev_drift, g.karts[0].drift_t) = (true, 0.0);
            for _ in 0..10 { g.step_sub(&mut vec![]); }
            g.karts[0].drift_t
        };
        assert!((charge(1.0) / charge(-1.0) - 2.5).abs() < 0.05);
        let (k, mut seen) = (&mut g.karts[0], vec![]);
        for t in [0.4, 0.8, 1.6, 2.7] { k.drift_t = t; seen.push(k.drift_lvl()); }
        assert_eq!(seen, [0, 1, 2, 3]);
        let seg = (0..g.track.n()).filter(|&s| g.track.ramps.iter().all(|&r| g.track.ahead(r, s) > 60)).max_by(|&a, &b| g.track.curve(a, 22).total_cmp(&g.track.curve(b, 22))).unwrap(); // tikungan kiri terpanjang
        put(&mut g, 0, seg, 6.0, 44.0);
        (g.karts[0].input, g.karts[0].prev_drift, g.karts[0].drift_dir, g.karts[0].drift_t) = (Input::default(), false, 0, 0.0);
        let mut best = 0;
        for t in 0..60 {
            // counter-steer: hidung sedikit ke dalam tikungan, kart tetap di tengah jalan
            let k = &g.karts[0];
            if t > 10 && g.track.curve(k.seg, 6) < 0.1 { break; } // tikungan selesai: lepas
            let off = wrap_angle(k.yaw - g.track.yaw(k.seg));
            let st = if k.drift_dir == 0 { -1.0 } else { ((off - 0.12 - k.lat * 0.02) * 3.0).clamp(-1.0, 1.0) };
            g.action(1, true, &json!({"a": "in", "gas": 1, "st": st, "dr": 1}), &mut e);
            g.tick(&mut e);
            best = best.max(g.karts[0].drift_lvl());
        }
        assert!(best >= 2, "tikungan harus cukup untuk percikan, dapat {best}");
        assert!(!has(&e, "wall"), "drift dengan counter-steer tidak menabrak pagar");
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        g.tick(&mut e);
        assert!(has(&e, "drift_boost") && g.karts[0].boost_t > 0.5);
        let lat = g.track.gems[0].lat;
        let seg = g.track.gems[0].seg;
        put(&mut g, 0, seg, lat, 40.0);
        g.track.gems.iter_mut().for_each(|x| x.cd = 0.0);
        g.karts[0].gems = 0;
        ticks(&mut g, 8, &mut e);
        assert!(g.karts[0].gems >= 2);
    }

    #[test]
    fn tanjakan_dan_trik() {
        let mut g = race(1, "sirkuit");
        let mut e = vec![];
        let r = g.track.ramps[0];
        put(&mut g, 0, r - 2, 0.0, 44.0);
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        let mut top = 0.0f32;
        let mut air = 0;
        for _ in 0..40 {
            g.tick(&mut e);
            let k = &g.karts[0];
            top = top.max(k.up());
            if k.air { air += 1; }
            if k.up() > 2.0 { g.action(1, true, &json!({"a": "in", "gas": 1, "dr": 1}), &mut e); }
        }
        assert!(top > 3.0 && air > 12, "harus terbang (tinggi {top}, {air} tick)");
        assert!(has(&e, "trick") && e.iter().any(|v| v.msg["kind"] == "land" && v.msg["trick"] == true));
    }

    /// Lompat kecil saat menanjak lebih lambat naiknya daripada jalan: kart tidak boleh terbenam
    #[test]
    fn tidak_pernah_di_bawah_jalan() {
        for id in track_ids() {
            let mut g = race(1, id);
            for r in g.track.ramps.clone() {
                for back in [0.2f32, 0.8, 1.6] {
                    let mut e = vec![];
                    put(&mut g, 0, r - 2, 0.0, 60.0);
                    g.karts[0].boost_t = 2.0;
                    g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
                    while g.karts[0].seg_f < r as f32 - 1.0 + back { g.step_sub(&mut e); }
                    g.action(1, true, &json!({"a": "in", "gas": 1, "dr": 1}), &mut e);
                    for _ in 0..200 {
                        g.step_sub(&mut e);
                        let k = &g.karts[0];
                        assert!(k.y >= k.gy - 0.01, "{id}: terbenam {} di segmen {}", k.gy - k.y, k.seg_f);
                    }
                }
            }
        }
    }

    /// Kombinasi terburuk di 50cc sampai terbaik di 250cc, lurus / menukik / menyamping: selalu mendarat di jalan
    #[test]
    fn terbang_selalu_sampai() {
        for id in track_ids() {
            for (cc, base) in CCS {
                for kit in [[4, 3, 1], [7, 1, 2], [1, 2, 0]] {
                    for (st, brk) in [(0.0, 0), (0.0, 1), (1.0, 0), (-1.0, 1)] {
                        let mut g = Kart::new(ps(1), &json!({"track": id, "show": 0, "speed": cc.to_string()}));
                        g.karts[0].set_kit(kit);
                        for (a, b) in g.track.glides.clone() {
                            let mut e = vec![];
                            put(&mut g, 0, a - 6, 0.0, base * 0.8);
                            let mut low = f32::MAX;
                            for _ in 0..400 {
                                let k = &g.karts[0];
                                if k.seg > b + 7 || has(&e, "fall") { break; }
                                // setir penuh ke satu sisi selama terbang, dibatasi supaya tidak berputar balik
                                let off = wrap_angle(k.yaw - g.track.yaw(k.seg));
                                let s = if k.glide && off.abs() < 0.8 { st } else { (off * 2.0 + k.lat * 0.02).clamp(-1.0, 1.0) };
                                g.action(1, true, &json!({"a": "in", "gas": 1, "st": s, "brk": if k.glide { brk } else { 0 }}), &mut e);
                                g.tick(&mut e);
                                let k = &g.karts[0];
                                if k.glide { low = low.min(k.y - g.track.ground(k.seg_f)); }
                            }
                            let k = &g.karts[0];
                            assert!(has(&e, "glide") && !has(&e, "fall") && k.seg > b && !k.glide && !k.air, "{id} {cc}cc kit {kit:?} setir {st} rem {brk}: segmen {} dari {a}..{b}, terendah {low}", k.seg);
                        }
                    }
                }
            }
        }
    }

    /// Waktu (detik) satu putaran sendirian tanpa senjata; pengemudinya otak bot, tapi drift bisa dimatikan
    fn putaran(id: &str, kit: [usize; 3], drift: bool) -> f32 {
        let mut g = Kart::new(ps(1), &json!({"track": id, "show": 0, "laps": 1, "items": "0", "bot_level": 3}));
        g.karts[0].set_kit(kit);
        g.track.movers.clear();
        (g.karts[0].bot_lane, g.karts[0].bot_lane_t) = (0.0, 1e9);
        let mut e = vec![];
        while !g.karts[0].done && g.race_ms < 400_000 {
            g.race_ms += TICK_MS;
            for _ in 0..SUBSTEPS {
                g.karts[0].bot = true;
                g.bots(DT, &mut e);
                g.karts[0].bot = false; // tanpa karet gelang bot
                if !drift && !g.karts[0].jump { g.karts[0].input.drift = false; }
                g.step_sub(&mut e);
            }
        }
        g.karts[0].finish_ms as f32 / 1000.0
    }

    /// Yang rajin drift menang jelas dari yang tidak, dan rakitan bagus menang dari rakitan buruk
    #[test]
    fn drift_dan_rakitan_menentukan() {
        let (mut plain, mut drifted, mut spread) = (0.0, 0.0, vec![]);
        for id in FILES.iter().map(|f| serde_json::from_str::<Value>(f).unwrap()["id"].as_str().unwrap().to_string()).take(9) {
            let (a, b) = (putaran(&id, [0, 0, 0], false), putaran(&id, [0, 0, 0], true));
            (plain, drifted) = (plain + a, drifted + b);
            let mut t: Vec<([usize; 3], f32)> = vec![];
            for v in 0..8 { for (w, g) in [(0, 0), (1, 2), (3, 4), (5, 4), (2, 1), (4, 3)] { t.push(([v, w, g], putaran(&id, [v, w, g], true))); } }
            t.sort_by(|a, b| a.1.total_cmp(&b.1));
            println!("{id}: tanpa drift {a:.1}, drift {b:.1}; terbaik {:?} {:.1}, terburuk {:?} {:.1}", t[0].0, t[0].1, t[t.len() - 1].0, t[t.len() - 1].1);
            spread.push(t[t.len() - 1].1 / t[0].1 - 1.0);
        }
        println!("drift menghemat {:.1}%, selisih rakitan rata-rata {:.1}%", (plain / drifted - 1.0) * 100.0, spread.iter().sum::<f32>() / spread.len() as f32 * 100.0);
        assert!(drifted < plain * 0.97);
        let mean = spread.iter().sum::<f32>() / spread.len() as f32;
        assert!((0.03..0.12).contains(&mean), "{spread:?}");
    }

    /// Tidak ada komponen yang mengalahkan semuanya, dan pembalap tidak memengaruhi laju
    #[test]
    fn rakitan_seimbang() {
        for v in 0..VEHICLES.len() { for w in 0..WHEELS.len() { for g in 0..GLIDERS.len() {
            let s = kit_stats(v, w, g);
            assert!(s.iter().all(|x| (0.5..=6.3).contains(x)), "{v} {w} {g}: {s:?}");
            assert!((16.5..=20.5).contains(&s.iter().sum::<f32>()), "{v} {w} {g}: {s:?}");
        } } }
        let laju = |ch: usize, kit| {
            let mut g = race(1, "desert");
            g.karts[0].ch = ch;
            g.karts[0].set_kit(kit);
            g.action(1, true, &json!({"a": "in", "gas": 1}), &mut vec![]);
            put(&mut g, 0, 490, 0.0, 0.0);
            ticks(&mut g, 60, &mut vec![]);
            g.karts[0].spd
        };
        assert_eq!(laju(0, [0, 0, 0]), laju(4, [0, 0, 0]));
        assert!(laju(0, [7, 1, 2]) != laju(0, [4, 3, 1]));
    }

    /// Kotak kedua mengisi slot belakang; slot depan kosong = yang belakang maju
    #[test]
    fn dua_slot() {
        let mut g = race(2, "sirkuit");
        g.items_on = true;
        let e = &mut vec![];
        let at: Vec<_> = g.track.boxes.iter().step_by(4).map(|b| (b.seg, b.lat)).collect();
        for b in &at[..3] { put(&mut g, 0, b.0, b.1, 0.0); ticks(&mut g, 30, e); }
        let k = &g.karts[0];
        assert!(k.item != ITEM_NONE && k.next.item != ITEM_NONE, "{} {}", k.item, k.next.item);
        assert_eq!(e.iter().filter(|v| v.msg["kind"] == "got" && v.msg["by"] == 1).count(), 2, "kotak ketiga tidak menambah apa-apa");
        (g.karts[0].item, g.karts[0].cnt, g.karts[0].next) = (ROKET, 1, Slot { item: BOLA, cnt: 3, roll_t: 0.0 });
        g.action(1, true, &json!({"a": "hold"}), e); // roket tidak bisa diseret: langsung dipakai
        ticks(&mut g, 1, e);
        let k = &g.karts[0];
        assert!(k.boost_t > 0.0 && (k.item, k.cnt, k.next.item) == (BOLA, 3, ITEM_NONE));
    }

    /// Tahan = tameng belakang: menahan tembakan dari belakang, bukan dari depan; penguntit yang menempel tergelincir; lepas = dipakai
    #[test]
    fn seret_menahan_tembakan() {
        let shot = |hold: bool, front: bool| {
            let mut g = race(2, "sirkuit");
            let e = &mut vec![];
            put(&mut g, 0, 25, 0.0, 0.0);
            put(&mut g, 1, if front { 30 } else { 20 }, 0.0, 0.0);
            (g.karts[0].item, g.karts[0].cnt) = (SLIME, 1);
            (g.karts[1].item, g.karts[1].cnt) = (BOLA, 1);
            g.karts[1].input.brake = front; // tembak ke belakang
            if hold { g.action(1, true, &json!({"a": "hold"}), e); }
            g.use_item(1, e);
            ticks(&mut g, 14, e);
            (has(e, "block"), has(e, "hit"), g.karts[0].item)
        };
        assert_eq!(shot(true, false), (true, false, ITEM_NONE));
        assert_eq!(shot(false, false), (false, true, SLIME));
        assert_eq!(shot(true, true), (false, true, ITEM_NONE));
        let mut g = race(2, "sirkuit");
        let e = &mut vec![];
        put(&mut g, 0, 25, 0.0, 0.0);
        put(&mut g, 1, 24, 0.0, 14.0);
        (g.karts[0].item, g.karts[0].cnt) = (KEJAR, 1);
        g.action(1, true, &json!({"a": "hold"}), e);
        for _ in 0..12 { g.karts[1].input.gas = true; g.tick(e); }
        assert!(e.iter().any(|v| v.msg["kind"] == "hit" && v.msg["to"] == 2) && g.karts[0].item == ITEM_NONE, "penguntit harus kena");
        (g.karts[0].item, g.karts[0].cnt) = (SLIME, 1);
        g.action(1, true, &json!({"a": "hold"}), e);
        assert!(g.karts[0].trail && g.hazards.is_empty());
        g.action(1, true, &json!({"a": "rel"}), e);
        assert!(!g.karts[0].trail && g.hazards.len() == 1);
        (g.karts[0].item, g.karts[0].cnt, g.karts[0].use_cd) = (SLIME, 1, 0.0);
        g.action(1, true, &json!({"a": "hold"}), e);
        g.karts[0].fall_t = 1.0;
        g.action(1, true, &json!({"a": "rel"}), e);
        assert!(!g.karts[0].trail && g.karts[0].item == SLIME, "dilepas saat jatuh: tidak terus terseret");
    }

    /// Meteor hanya untuk yang tertinggal jauh, makin jauh makin mungkin, tapi tidak pernah pasti
    #[test]
    fn meteor_menurut_jarak() {
        let odds = |secs: f32| {
            let mut g = race(4, "sirkuit");
            for k in &mut g.karts { (k.started, k.lap) = (true, 1); }
            let ahead = (secs * g.base / SEG_LEN) as usize;
            put(&mut g, 0, 40 + ahead, 0.0, 0.0);
            for i in 1..4 { put(&mut g, i, 40, i as f32 * 3.0 - 6.0, 0.0); g.karts[i].rank = i + 1; }
            g.karts[0].rank = 1;
            (0..4000).filter(|_| g.roll_item(3).0 == METEOR).count() as f32 / 4000.0
        };
        let p = [1.0, 4.0, 8.0, 14.0].map(odds);
        println!("peluang Meteor per kotak: {p:?}");
        assert!(p[0] == 0.0 && p[1] == 0.0 && (0.08..0.25).contains(&p[2]) && (0.25..0.5).contains(&p[3]));
    }

    #[test]
    fn senjata_dan_pertahanan() {
        let give = |g: &mut Kart, item: u8, cnt: u8| { for k in &mut g.karts { (k.invuln_t, k.spin_t, k.use_cd, k.item, k.cnt, k.item_t) = (0.0, 0.0, 0.0, 0, 0, 0.0); } (g.karts[0].item, g.karts[0].cnt) = (item, cnt); };
        let use_it = |g: &mut Kart, e: &mut Evs| { g.action(1, true, &json!({"a": "use"}), e); };
        let mut g = race(3, "sirkuit");
        let e = &mut vec![];
        // pulsa: perisai menahan, lompatan menghindar, yang jauh selamat, jebakan tersapu
        put(&mut g, 0, 20, 0.0, 0.0);
        put(&mut g, 1, 22, -6.0, 0.0);
        put(&mut g, 2, 22, 6.0, 0.0);
        g.karts[1].perisai_t = 5.0;
        give(&mut g, PULSA, 1);
        let (x, _, z, _) = g.track.world_at(18, 0.0);
        g.drop_hazard(Hz::Slime, 2, x, z, 18, 0.0, 60.0);
        use_it(&mut g, e);
        ticks(&mut g, 10, e);
        assert!(g.karts[1].perisai_t == 0.0 && g.karts[1].spin_t == 0.0 && g.karts[2].invuln_t > 0.0 && g.hazards.is_empty() && g.waves.is_empty());
        (g.karts[1].air, g.karts[1].y, g.karts[1].vy) = (true, g.karts[1].gy + 2.0, 6.0);
        give(&mut g, PULSA, 1);
        use_it(&mut g, e);
        ticks(&mut g, 6, e);
        assert!(has(e, "dodge") && g.karts[1].spin_t == 0.0);

        // roket 3x habis satu per satu, reaktor habis menurut waktu
        give(&mut g, ROKET, 3);
        use_it(&mut g, e);
        assert!(g.karts[0].boost_t > 1.0 && (g.karts[0].item, g.karts[0].cnt) == (ROKET, 2));
        give(&mut g, REAKTOR, 1);
        for _ in 0..3 { use_it(&mut g, e); ticks(&mut g, 8, e); }
        assert_eq!(g.karts[0].item, REAKTOR);
        ticks(&mut g, 140, e);
        assert_eq!(g.karts[0].item, ITEM_NONE);

        // bola energi mengenai kart di depan: hilang 3 Kubik; bola 3x yang mengorbit menahan satu serangan
        put(&mut g, 0, 20, 0.0, 0.0);
        put(&mut g, 1, 25, 0.0, 0.0);
        put(&mut g, 2, 60, 0.0, 0.0);
        give(&mut g, BOLA, 1);
        (g.karts[1].gems, g.karts[1].air) = (5, false);
        use_it(&mut g, e);
        ticks(&mut g, 12, e);
        assert!(g.projs.is_empty() && g.karts[1].gems == 2);
        give(&mut g, BOLA, 1);
        (g.karts[1].item, g.karts[1].cnt) = (KEJAR, 3);
        use_it(&mut g, e);
        ticks(&mut g, 12, e);
        assert!(g.karts[1].gems == 2 && g.karts[1].cnt == 2);

        // bola emas: melewati nomor 2, meledak di nomor 1
        for k in &mut g.karts { (k.started, k.lap) = (true, 1); }
        put(&mut g, 0, 20, 0.0, 0.0);
        put(&mut g, 1, 30, 0.0, 0.0);
        put(&mut g, 2, 90, 0.0, 0.0);
        ticks(&mut g, 1, e);
        give(&mut g, EMAS, 1);
        (g.karts[1].gems, g.karts[2].gems) = (5, 5);
        use_it(&mut g, e);
        assert_eq!(g.projs[0].target, Some(3));
        ticks(&mut g, 70, e);
        assert!(has(e, "boom") && (g.karts[1].gems, g.karts[2].gems) == (5, 2) && g.projs.is_empty(), "{} {}", g.karts[1].gems, g.karts[2].gems);

        // tinta hanya untuk yang di depan; penyusut untuk semua lawan dan merampas senjata
        ticks(&mut g, 60, e);
        put(&mut g, 0, 50, 0.0, 0.0);
        ticks(&mut g, 1, e);
        give(&mut g, CUMI, 1);
        use_it(&mut g, e);
        assert!(g.karts[0].tinta_t == 0.0 && g.karts[1].tinta_t == 0.0 && g.karts[2].tinta_t > 5.0);
        give(&mut g, PENYUSUT, 1);
        g.karts[2].item = NOVA;
        use_it(&mut g, e);
        assert!(g.karts[0].kecil_t == 0.0 && g.karts[1].kecil_t > 2.0 && g.karts[2].kecil_t > g.karts[1].kecil_t && g.karts[2].item == ITEM_NONE);

        // siluman mencuri dan tak tersentuh
        ticks(&mut g, 60, e);
        give(&mut g, SILUMAN, 1);
        (g.karts[2].item, g.karts[2].cnt) = (ROKET, 3);
        use_it(&mut g, e);
        assert!((g.karts[0].item, g.karts[0].cnt, g.karts[2].item) == (ROKET, 3, ITEM_NONE) && !g.hit(0, 2, "bola", 1.0, e));

        // api, cakram (kembali), bom (ledakan)
        let mut g = race(2, "desert");
        put(&mut g, 0, 40, 0.0, 0.0);
        put(&mut g, 1, 44, 0.0, 0.0);
        give(&mut g, API, 8);
        g.karts[1].gems = 9;
        for _ in 0..8 { use_it(&mut g, e); ticks(&mut g, 4, e); }
        assert!(g.karts[0].item == ITEM_NONE && g.karts[1].gems <= 8 && g.karts[1].gems > 4, "senjata {} kubik {}", g.karts[0].item, g.karts[1].gems);
        ticks(&mut g, 60, e);
        give(&mut g, CAKRAM, 3);
        use_it(&mut g, e);
        ticks(&mut g, 60, e);
        assert!(g.projs.is_empty() && g.karts[0].spin_t == 0.0 && g.karts[1].gems <= 6);
        put(&mut g, 0, 40, 0.0, 0.0);
        put(&mut g, 1, 44, 2.0, 0.0);
        give(&mut g, BOM, 1);
        g.karts[1].gems = 9;
        use_it(&mut g, e);
        ticks(&mut g, 30, e);
        assert!(g.karts[1].gems == 6 && g.hazards.is_empty() && g.karts[0].invuln_t == 0.0);
    }

    /// Kapsul Meteor menyusuri seluruh lintasan (jurang, pulau, jalur terbang) tanpa jatuh, dan berhenti di atas jalan
    #[test]
    fn meteor_aman() {
        for id in track_ids() {
            let mut g = Kart::new(ps(2), &json!({"track": id, "show": 0, "speed": "250"}));
            let mut e = vec![];
            for seg in (0..g.track.n()).step_by(9).filter(|&s| !g.track.gap(s as f32)).collect::<Vec<_>>() {
                put(&mut g, 0, seg, 6.0, 30.0);
                let far = if g.track.gap(((seg + 200) % g.track.n()) as f32) { 0 } else { (seg + 200) % g.track.n() };
                put(&mut g, 1, far, 0.0, 0.0);
                (g.karts[0].item, g.karts[0].cnt, g.karts[0].use_cd, g.karts[0].invuln_t, g.karts[0].spin_t) = (METEOR, 1, 0.0, 0.0, 0.0);
                g.action(1, true, &json!({"a": "use"}), &mut e);
                while g.karts[0].meteor_t > 0.0 { g.tick(&mut e); }
                let k = &g.karts[0];
                assert!(!g.track.gap(k.seg_f) && k.fall_t == 0.0 && k.y >= k.gy - 0.1, "{id}: mulai {seg}, berhenti {}", k.seg_f);
            }
            assert!(!has(&e, "fall"), "{id}: jatuh");
        }
    }

    #[test]
    fn pilih_pembalap_dan_start_turbo() {
        let mut g = Kart::new(ps(2), &json!({"track": "kue", "bot_ids": [2]}));
        let mut e = vec![];
        let glider = g.karts[0].kit[2];
        assert!(g.view(1)["parts"]["v"][7][0] == "Moge Baja" && g.action(1, true, &json!({"a": "pick", "c": 5, "v": 6, "w": 2, "g": 99, "ok": 1}), &mut e));
        assert_eq!(g.karts[0].kit, [6, 2, glider], "komponen di luar daftar diabaikan");
        assert!(!g.action(2, false, &json!({"a": "pick", "c": 5, "ok": 1}), &mut e), "bot tidak bisa dikendalikan");
        g.tick(&mut e);
        assert_eq!((g.ph, g.karts[0].ch), (Ph::Count, 5), "semua siap = langsung hitung mundur");
        while g.cd_ms > 700 { g.tick(&mut e); }
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        ticks(&mut g, 15, &mut e);
        assert!(g.ph == Ph::Race && e.iter().any(|v| v.msg["kind"] == "launch" && v.msg["by"] == 1 && v.msg["lvl"] == 2));
        // gas ditahan sejak awal = tanpa turbo
        let mut g = Kart::new(ps(1), &json!({"track": "kue"}));
        let mut e = vec![];
        g.action(1, true, &json!({"a": "pick", "ok": 1}), &mut e);
        g.tick(&mut e);
        g.action(1, true, &json!({"a": "in", "gas": 1}), &mut e);
        ticks(&mut g, 90, &mut e);
        assert!(g.ph == Ph::Race && !has(&e, "launch"));
    }

    fn bot_finis(id: &str) {
        for (lvl, cc, items) in [(1, "150", "1"), (3, "50", "1"), (3, "100", "1"), (3, "150", "1"), (3, "200", "0"), (3, "250", "1")] {
            let mut g = Kart::new(ps(8), &json!({"track": id, "laps": 2, "show": 0, "speed": cc, "items": items, "bot_ids": [1, 2, 3, 4, 5, 6, 7, 8], "bot_level": lvl}));
            // separuh uji memakai rakitan ekstrem
            if cc == "250" || cc == "50" { for (i, k) in g.karts.iter_mut().enumerate() { k.set_kit([[7, 1, 2], [4, 3, 1], [1, 2, 0], [3, 1, 3]][i % 4]); } }
            let mut e = vec![];
            while g.ph != Ph::Over { g.tick(&mut e); }
            let count = |k: &str| e.iter().filter(|v| v.msg["kind"] == k).count();
            let done = g.karts.iter().filter(|k| k.done).count();
            let first = g.karts.iter().filter(|k| k.done).map(|k| k.finish_ms).min().unwrap_or(0) as f32 / 1000.0;
            let lv = |l: u64| e.iter().filter(|v| v.msg["kind"] == "drift_boost" && v.msg["lvl"] == l).count();
            println!("{id} lvl{lvl} {cc}cc item{items}: tingkat {}/{}/{} juara {first:.0}s, finis {done}/8, terbang {} ledak {} jatuh {}, pagar {}, drift {}, trik {}, kena {}", lv(1), lv(2), lv(3), count("glide"), count("boom"), count("fall"), count("wall"), count("drift_boost"), count("trick"), count("hit"));
            for k in g.karts.iter().filter(|k| !k.done) { println!("   belum finis: lap {} segmen {} laju {:.0} jatuh {}", k.lap, k.seg, k.spd, k.fall_t); }
            assert!(g.winner.is_some() && done >= 6, "{id} lvl{lvl} {cc}cc: hanya {done} bot finis");
        }
    }
    /// Semua lintasan, dibagi ke semua inti prosesor
    #[test]
    fn bot_finis_di_semua() {
        let ids = std::sync::Mutex::new(track_ids());
        std::thread::scope(|s| for _ in 0..std::thread::available_parallelism().map_or(4, |n| n.get()) {
            s.spawn(|| loop { let Some(id) = ids.lock().unwrap().pop() else { break }; bot_finis(id); });
        });
    }

    /// KART_LAB=x.json <exe tes> kart::t::zz_lab --ignored --nocapture : peta segmen untuk perancang lintasan + x.json.view untuk pratinjau
    #[test]
    #[ignore]
    fn zz_lab() {
        for (id, path) in track_ids().into_iter().zip(lab()) {
            let g = Kart::new(ps(8), &json!({"track": id}));
            let (t, n) = (&g.track, g.track.n());
            println!("== {id}: {n} segmen (0..{}), {:.0} unit", n - 1, n as f32 * SEG_LEN);
            let near = |x: f32, z: f32| (0..n).min_by(|&a, &b| (t.pts[a].x - x).hypot(t.pts[a].z - z).total_cmp(&(t.pts[b].x - x).hypot(t.pts[b].z - z))).unwrap();
            for (i, w) in t.spec.way.iter().enumerate() { println!("sudut {i} ({}, {}) y {} -> segmen {}", w.0, w.2, w.1, near(w.0, w.2)); }
            // ruas lurus: arah berubah < 0.12 rad per 5 segmen
            let (mut a, mut runs) = (0, vec![]);
            for i in 0..n { if t.curve(i, 5).abs() > 0.12 { if i - a >= 8 { runs.push((a, i)); } a = i + 1; } }
            if n - a >= 8 { runs.push((a, n)); }
            println!("ruas lurus (dari, sampai): {runs:?}");
            let turns: Vec<String> = (0..n).step_by(10).filter(|&i| t.curve(i, 10).abs() > 0.35).map(|i| format!("{i}:{}{:.0}°", if t.curve(i, 10) > 0.0 { "kiri" } else { "kanan" }, t.curve(i, 10).abs().to_degrees())).collect();
            println!("tikungan per 10 segmen: {}", turns.join(" "));
            println!("kotak senjata otomatis di: {:?}", t.boxes.iter().step_by(4).map(|b| b.seg).collect::<Vec<_>>());
            std::fs::write(format!("{path}.view"), g.view(1).to_string()).unwrap();
        }
    }
}
