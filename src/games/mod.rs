use crate::db::Db;
use serde_json::{json, Value};
use std::time::{Duration, Instant};

pub mod chain;
pub mod dor;
pub mod guess;
pub mod impostor;
pub mod bluff;
pub mod werewolf;
pub mod tod;
pub mod pasar;
pub mod ludo;
pub mod habis;
pub mod jarah;
pub mod tangga;
pub mod goat;
pub mod monster;
pub mod ular;
pub mod golf;
pub mod golf_fisika;
pub mod cards;
pub mod bohong;
pub mod cangkul;
pub mod poker;
pub mod blackjack;
pub mod sudoku;
pub mod kart;
pub mod gundu;
pub mod gundu_fisika;
pub mod mahyong;
pub mod biliar;
pub mod biliar_fisika;
pub mod hoki;
pub mod hoki_fisika;
pub mod bowling;
pub mod bowling_fisika;
pub mod dapur;
pub mod dapur_peta;
pub mod mancing;
pub mod seruduk;
pub mod seruduk_fisika;
pub mod tarkam;
pub mod tarkam_fisika;

/// Event ke klien: `to` None = semua orang di room.
pub struct Ev {
    pub to: Option<u32>,
    pub msg: Value,
}
pub type Evs = Vec<Ev>;

pub fn ev(k: &str, mut v: Value) -> Value {
    v["t"] = json!("ev");
    v["k"] = json!(k);
    v
}
pub fn bc(e: &mut Evs, k: &str, v: Value) {
    e.push(Ev { to: None, msg: ev(k, v) });
}
pub fn to(e: &mut Evs, id: u32, k: &str, v: Value) {
    e.push(Ev { to: Some(id), msg: ev(k, v) });
}

#[derive(Clone)]
pub struct P {
    pub id: u32,
    pub name: String,
}

/// Logika game sepenuhnya di server. view() per pemain = info rahasia tidak pernah bocor.
pub trait Game: Send {
    /// true = state berubah (room broadcast ulang state)
    fn action(&mut self, from: u32, host: bool, a: &Value, e: &mut Evs) -> bool;
    /// dipanggil saat deadline() lewat
    fn tick(&mut self, e: &mut Evs);
    /// dipanggil oleh room saat deadline() lewat; kembalikan false untuk game real-time yg cukup kirim event ringan
    fn on_tick(&mut self, e: &mut Evs) -> bool { self.tick(e); true }
    fn deadline(&self) -> Option<Instant>;
    fn view(&self, viewer: u32) -> Value;
    /// event tambahan untuk pemain yang (re)connect, mis. coretan kanvas
    fn sync(&self, _viewer: u32) -> Vec<Value> { vec![] }
    /// pemain terputus / tersambung lagi di tengah game
    fn online(&mut self, _id: u32, _on: bool) {}
    /// Some({"scores": [[id, poin]], "album"?: ...}) saat game selesai
    fn result(&self) -> Option<Value>;
    /// aksi yang mau dilakukan bot `id` sekarang (JSON sama seperti kiriman klien). level 1 mudah .. 3 sulit.
    /// Bot hanya boleh memakai info yang juga terlihat di view() miliknya.
    fn bot(&self, _id: u32, _level: u8) -> Option<Value> { None }
    /// game simultan (semua main bersamaan): tiap timer bot berbunyi semua bot yang siap boleh beraksi,
    /// dan timer yang sudah berjalan tidak diundur oleh aksi pemain lain
    fn bots_together(&self) -> bool { false }
    /// false = pemain ini sedang tidak boleh mengobrol (mis. sudah tereliminasi di Siapa Penyusup)
    fn can_chat(&self, _id: u32) -> bool { true }
}

/// (id, min, max pemain, bisa diisi bot)
pub const CATALOG: &[(&str, usize, usize, bool)] = &[
    ("dor", 2, 12, true), ("guess", 2, 12, false), ("chain", 3, 12, false), ("impostor", 4, 12, false),
    ("story", 3, 10, false), ("bluff", 3, 8, false), ("werewolf", 6, 15, false), ("tod", 2, 12, false),
    ("pasar", 2, 8, true), ("ludo", 2, 10, true), ("habis", 2, 10, true),
    ("jarah", 3, 8, true), ("tangga", 2, 6, true), ("goat", 3, 8, true), ("monster", 2, 8, true),
    ("ular", 2, 10, true), ("golf", 2, 12, true),
    ("bohong", 3, 12, true), ("cangkul", 2, 7, true), ("poker", 2, 10, true), ("blackjack", 1, 12, true),
    ("sudoku", 1, 15, true), ("kart", 2, 8, true), ("gundu", 1, 8, false),
    ("mahyong", 4, 4, true), ("biliar", 2, 8, true), ("hoki", 2, 8, true), ("bowling", 1, 8, true),
    ("dapur", 1, 6, true), ("seruduk", 2, 8, true), ("mancing", 1, 8, true),
    ("tarkam", 1, 8, true),
];

/// game yang punya mode tim (pengaturan "teams")
pub const TEAM_GAMES: &[&str] = &["ludo", "habis", "dor", "ular", "guess", "golf", "seruduk", "tarkam"];

/// jumlah tim yang diminta host (0 = sendiri-sendiri). Dropdown lobby mengirim string.
fn team_setting(s: &Value) -> usize {
    s["teams"].as_u64().or_else(|| s["teams"].as_str()?.parse().ok()).unwrap_or(0) as usize
}
/// Mode tim: k tim, kursi i masuk tim i % k (urutan pemain sudah diacak, jadi tim acak dan kawan duduk berselang).
/// 0 kalau sendiri-sendiri atau jumlah pemain tidak bisa dibagi rata (minimal 2 per tim).
pub fn teams(s: &Value, n: usize) -> usize {
    let k = team_setting(s);
    if k >= 2 && n % k == 0 && n / k >= 2 { k } else { 0 }
}
/// tim kursi i; tanpa tim tiap pemain jadi "tim" sendiri, jadi `team(a) == team(b)` selalu berarti kawan
pub fn team(i: usize, k: usize) -> usize { if k == 0 { i } else { i % k } }
/// skor tim: tiap anggota mendapat jumlah skor timnya (tanpa tim: apa adanya), jadi poin party kawan setim sama
pub fn team_sum(pts: &[i64], k: usize) -> Vec<i64> {
    (0..pts.len()).map(|i| (0..pts.len()).filter(|&j| team(j, k) == team(i, k)).map(|j| pts[j]).sum()).collect()
}
/// Susun kursi supaya kursi i = tim i % k. Pilihan pemain (`picks`: id -> tim) dihormati selama timnya belum penuh;
/// sisanya (belum memilih, bot, kelebihan) mengisi tim yang paling sedikit anggotanya. `ps` sudah diacak.
pub fn seat_teams(ps: Vec<P>, k: usize, picks: &Value) -> Vec<P> {
    let size = ps.len() / k;
    let mut groups: Vec<Vec<P>> = vec![vec![]; k];
    let mut rest = vec![];
    for p in ps {
        match picks.get(p.id.to_string()).and_then(Value::as_u64).map(|t| t as usize) {
            Some(t) if t < k && groups[t].len() < size => groups[t].push(p),
            _ => rest.push(p),
        }
    }
    for p in rest {
        let t = (0..k).min_by_key(|&t| groups[t].len()).unwrap();
        groups[t].push(p);
    }
    (0..size).flat_map(|r| groups.iter().map(move |g| g[r].clone()).collect::<Vec<_>>()).collect()
}

pub fn create(id: &str, mut ps: Vec<P>, s: &Value, db: &Db) -> Result<Box<dyn Game>, String> {
    let &(_, min, max, _) = CATALOG.iter().find(|g| g.0 == id).ok_or("Game tidak dikenal")?;
    if ps.len() < min { return Err(format!("Butuh minimal {min} pemain online")); }
    if ps.len() > max { return Err(format!("Maksimal {max} pemain untuk game ini")); }
    let k = team_setting(s);
    if TEAM_GAMES.contains(&id) && k >= 2 && teams(s, ps.len()) == 0 {
        return Err(format!("Mode {k} tim butuh jumlah pemain kelipatan {k} (minimal {}), sekarang {} pemain", 2 * k, ps.len()));
    }
    fastrand::shuffle(&mut ps);
    if TEAM_GAMES.contains(&id) && k >= 2 { ps = seat_teams(ps, k, &s["picks"]); }
    Ok(match id {
        "dor" => Box::new(dor::Dor::new(ps, s, db)?),
        "guess" => Box::new(guess::Guess::new(ps, s, db)?),
        "chain" => Box::new(chain::Chain::new(ps, s, false, db)),
        "story" => Box::new(chain::Chain::new(ps, s, true, db)),
        "impostor" => Box::new(impostor::Impostor::new(ps, s, db)?),
        "bluff" => Box::new(bluff::Bluff::new(ps, s, db)?),
        "werewolf" => Box::new(werewolf::Werewolf::new(ps, s)),
        "pasar" => Box::new(pasar::Pasar::new(ps, s)),
        "ludo" => Box::new(ludo::Ludo::new(ps, s)),
        "habis" => Box::new(habis::Habis::new(ps, s)),
        "jarah" => Box::new(jarah::Jarah::new(ps, s)),
        "tangga" => Box::new(tangga::Tangga::new(ps, s)),
        "goat" => Box::new(goat::Goat::new(ps, s)),
        "monster" => Box::new(monster::Monster::new(ps, s)),
        "ular" => Box::new(ular::Ular::new(ps, s)),
        "golf" => Box::new(golf::Golf::new(ps, s)),
        "bohong" => Box::new(bohong::Bohong::new(ps, s)),
        "cangkul" => Box::new(cangkul::Cangkul::new(ps, s)),
        "poker" => Box::new(poker::Poker::new(ps, s)),
        "blackjack" => Box::new(blackjack::Blackjack::new(ps, s)),
        "sudoku" => Box::new(sudoku::Sudoku::new(ps, s)),
        "kart" => Box::new(kart::Kart::new(ps, s)),
        "gundu" => Box::new(gundu::Gundu::new(ps, s)),
        "mahyong" => Box::new(mahyong::Mahyong::new(ps, s)),
        "biliar" => Box::new(biliar::Biliar::new(ps, s)),
        "hoki" => Box::new(hoki::Hoki::new(ps, s)),
        "bowling" => Box::new(bowling::Bowling::new(ps, s)),
        "dapur" => Box::new(dapur::Dapur::new(ps, s)),
        "mancing" => Box::new(mancing::Mancing::new(ps, s, db)),
        "seruduk" => Box::new(seruduk::Seruduk::new(ps, s)),
        "tarkam" => Box::new(tarkam::Tarkam::new(ps, s)),
        _ => Box::new(tod::Tod::new(ps, s, db)?),
    })
}

pub fn num(s: &Value, k: &str, def: u64, lo: u64, hi: u64) -> u64 {
    s.get(k).and_then(Value::as_u64).unwrap_or(def).clamp(lo, hi)
}
pub fn after(ms: u64) -> Option<Instant> {
    Some(Instant::now() + Duration::from_millis(ms))
}
/// sisa waktu dalam ms (bukan timestamp, supaya jam HP yang meleset tidak masalah)
pub fn left(d: Option<Instant>) -> u64 {
    d.map_or(0, |d| d.saturating_duration_since(Instant::now()).as_millis() as u64)
}
/// teks pendek dari input pemain
pub fn text(a: &Value, k: &str, max: usize) -> Option<String> {
    let s: String = a.get(k)?.as_str()?.trim().chars().filter(|c| !c.is_control()).take(max).collect();
    (!s.is_empty()).then_some(s)
}
/// Poin kompetisi party dari skor mentah game: juara 1 = 1000, sisanya turun rata menurut jumlah pemain
/// (n pemain: peringkat r dapat 1000*(n-r)/n, mis. 4 pemain = 1000/750/500/250). Skor sama = peringkat sama.
pub const TOP: i64 = 1000;
pub fn party_points(raw: &[(u32, i64)]) -> Vec<(u32, i64)> {
    let n = raw.len() as i64;
    raw.iter().map(|&(id, s)| {
        let rank = raw.iter().filter(|o| o.1 > s).count() as i64;
        (id, (TOP * (n - rank) + n / 2) / n)
    }).collect()
}
pub fn scores(ps: &[P], pts: &[i64]) -> Value {
    json!(ps.iter().zip(pts).map(|(p, s)| json!([p.id, s])).collect::<Vec<_>>())
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn tim() {
        assert_eq!(teams(&json!({"teams": "2"}), 6), 2);
        assert_eq!(teams(&json!({"teams": 3}), 6), 3);
        assert_eq!(teams(&json!({"teams": "2"}), 5), 0, "tidak rata");
        assert_eq!(teams(&json!({"teams": "3"}), 3), 0, "minimal 2 per tim");
        assert_eq!(teams(&json!({}), 4), 0);
        assert_eq!(team_sum(&[1, 2, 3, 4], 2), vec![4, 6, 4, 6]);
        assert_eq!(team_sum(&[1, 2], 0), vec![1, 2]);
        let db = Db::open(":memory:");
        let ps = |n: u32| (1..=n).map(|id| P { id, name: format!("p{id}") }).collect::<Vec<_>>();
        assert!(create("ludo", ps(5), &json!({"teams": "2"}), &db).is_err());
        assert!(create("ludo", ps(6), &json!({"teams": "3"}), &db).is_ok());
        assert!(create("jarah", ps(5), &json!({"teams": "2"}), &db).is_ok(), "game tanpa mode tim mengabaikannya");
        // pilihan tim: 1,2,3 ingin tim 0 (hanya muat 2), 6 ingin tim 2; sisanya diisi acak
        for _ in 0..50 {
            let mut v = ps(6);
            fastrand::shuffle(&mut v);
            let s = seat_teams(v, 3, &json!({"1": 0, "2": 0, "3": 0, "6": 2, "5": 9}));
            let t = |id: u32| s.iter().position(|p| p.id == id).unwrap() % 3;
            assert_eq!(s.len(), 6);
            assert_eq!((0..6).filter(|&i| i % 3 == 0).filter(|&i| [1, 2, 3].contains(&s[i].id)).count(), 2, "tim 0 penuh dengan pemilihnya");
            assert_eq!(t(6), 2);
            for g in 0..3 { assert_eq!((0..6).filter(|&i| i % 3 == g).count(), 2); }
        }
    }
    #[test]
    fn poin_party() {
        assert_eq!(party_points(&[(1, 7), (2, 30), (3, 12), (4, 0)]), vec![(1, 500), (2, 1000), (3, 750), (4, 250)]);
        // seri berbagi peringkat; 3 pemain dibulatkan
        assert_eq!(party_points(&[(1, 5), (2, 5), (3, 1)]), vec![(1, 1000), (2, 1000), (3, 333)]);
        assert_eq!(party_points(&[(1, 0), (2, 9)]), vec![(1, 500), (2, 1000)]);
        assert!(party_points(&[]).is_empty());
    }
    /// party publik bisa dimasuki saat game berjalan: tampilan untuk penonton (bukan pemain) tidak boleh panik
    #[test]
    fn tampilan_penonton() {
        let db = Db::open(":memory:");
        for &(id, min, _, _) in CATALOG {
            let n = min.max(4);
            let ps: Vec<P> = (1..=n as u32).map(|id| P { id, name: format!("p{id}") }).collect();
            let mut g = create(id, ps, &json!({"show": 0}), &db).unwrap();
            for _ in 0..6 {
                let v = g.view(999);
                assert!(v.is_object(), "{id}");
                for p in 1..=n as u32 { if let Some(a) = g.bot(p, 2) { g.action(p, false, &a, &mut vec![]); } }
                g.tick(&mut vec![]);
            }
            let _ = g.sync(999);
        }
    }
}
