use crate::fuzzy::norm;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

// ponytail: satu koneksi di balik Mutex; query-nya mikro (buat party, simpan hasil). Pool kalau trafik besar.
#[derive(Clone)]
pub struct Db(Arc<Mutex<Connection>>);

pub struct Topic {
    pub title: String,
    pub display: Vec<String>,     // nama tampil tiap jawaban
    pub answers: Vec<Vec<String>>, // alias ternormalisasi
    pub decoys: Vec<String>,
    pub cat: String,
    pub lvl: u8, // 1 = santai (semua orang bisa ikut), 2 = sulit
}

pub struct Word { pub word: String, pub cat: String, pub lvl: u8 }

/// pengaturan party: vis = "public" | "locked" (publik dengan PIN) | "private" (hanya lewat kode/link)
#[derive(Clone, Debug, PartialEq)]
pub struct PartyCfg { pub vis: String, pub pin: Option<String>, pub cap: usize, pub game: Option<String> }

impl Default for PartyCfg {
    fn default() -> Self { PartyCfg { vis: "private".into(), pin: None, cap: 15, game: None } }
}

impl PartyCfg {
    /// dari input klien; nilai tidak sah dijadikan aman (PIN 4-6 angka wajib untuk "locked")
    pub fn parse(v: &Value) -> Result<PartyCfg, &'static str> {
        let vis = match v["vis"].as_str() { Some(x @ ("public" | "locked" | "private")) => x.to_string(), _ => "private".into() };
        let pin = v["pin"].as_str().map(str::trim).filter(|p| !p.is_empty()).map(String::from);
        if vis == "locked" && !pin.as_ref().is_some_and(|p| (4..=6).contains(&p.len()) && p.bytes().all(|b| b.is_ascii_digit())) {
            return Err("PIN harus 4-6 angka");
        }
        let cap = v["cap"].as_u64().unwrap_or(15).clamp(2, 15) as usize;
        let game = v["game"].as_str().filter(|g| crate::games::CATALOG.iter().any(|c| c.0 == *g)).map(String::from);
        Ok(PartyCfg { pin: if vis == "locked" { pin } else { None }, vis, cap, game })
    }
}

// tanpa I, L, O, 0, 1 supaya tidak tertukar saat diketik
const ALPHA: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";

pub fn valid_code(c: &str) -> bool {
    c.len() == 6 && c.bytes().all(|b| ALPHA.contains(&b))
}

impl Db {
    pub fn open(path: &str) -> Db {
        let c = Connection::open(path).expect("gagal membuka database");
        c.execute_batch(
            "PRAGMA journal_mode=WAL;
             CREATE TABLE IF NOT EXISTS parties(code TEXT PRIMARY KEY, created_at INTEGER NOT NULL DEFAULT (unixepoch()));
             CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY, code TEXT NOT NULL, game TEXT NOT NULL,
                 scores TEXT NOT NULL, album TEXT, ended_at INTEGER NOT NULL DEFAULT (unixepoch()));
             CREATE INDEX IF NOT EXISTS games_code ON games(code);
             CREATE TABLE IF NOT EXISTS topics(id INTEGER PRIMARY KEY, title TEXT NOT NULL, answers TEXT NOT NULL, decoys TEXT NOT NULL DEFAULT '[]');
             CREATE TABLE IF NOT EXISTS words(id INTEGER PRIMARY KEY, word TEXT NOT NULL UNIQUE);
             CREATE TABLE IF NOT EXISTS pairs(id INTEGER PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS bluffs(id INTEGER PRIMARY KEY, q TEXT NOT NULL, a TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS tod(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, topic TEXT NOT NULL, text TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS seen(who INTEGER NOT NULL, kind TEXT NOT NULL, item INTEGER NOT NULL, at INTEGER NOT NULL,
                 PRIMARY KEY(who, kind, item)) WITHOUT ROWID;
             CREATE TABLE IF NOT EXISTS tabungan(who INTEGER NOT NULL, game TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL DEFAULT (unixepoch()),
                 PRIMARY KEY(who, game)) WITHOUT ROWID;
             DELETE FROM seen WHERE at < unixepoch() - 15552000;",
        )
        .expect("gagal membuat tabel");
        // migrasi: pengaturan party. Party lama (dibuat sebelum ada pilihan) tetap privat.
        for col in ["vis TEXT NOT NULL DEFAULT 'private'", "pin TEXT", "cap INTEGER NOT NULL DEFAULT 15", "game TEXT"] {
            let _ = c.execute(&format!("ALTER TABLE parties ADD COLUMN {col}"), []); // error = kolom sudah ada
        }
        for (t, col) in [("topics", "cat TEXT NOT NULL DEFAULT 'umum'"), ("topics", "lvl INTEGER NOT NULL DEFAULT 1"),
            ("words", "cat TEXT NOT NULL DEFAULT 'umum'"), ("words", "lvl INTEGER NOT NULL DEFAULT 2")] {
            let _ = c.execute(&format!("ALTER TABLE {t} ADD COLUMN {col}"), []);
        }
        seed(&c);
        Db(Arc::new(Mutex::new(c)))
    }

    /// Kode unik selamanya: UNIQUE di SQLite + ulangi kalau bentrok.
    pub fn create_party(&self, cfg: &PartyCfg) -> String {
        let c = self.0.lock().unwrap();
        loop {
            let code: String = (0..6).map(|_| ALPHA[fastrand::usize(..ALPHA.len())] as char).collect();
            if c.execute("INSERT OR IGNORE INTO parties(code, vis, pin, cap, game) VALUES (?, ?, ?, ?, ?)",
                rusqlite::params![&code, cfg.vis, cfg.pin, cfg.cap as i64, cfg.game]).unwrap_or(0) == 1 {
                return code;
            }
        }
    }

    pub fn party_cfg(&self, code: &str) -> PartyCfg {
        let c = self.0.lock().unwrap();
        c.query_row("SELECT vis, pin, cap, game FROM parties WHERE code=?", [code], |r| {
            Ok(PartyCfg { vis: r.get(0)?, pin: r.get(1)?, cap: r.get::<_, i64>(2)? as usize, game: r.get(3)? })
        }).unwrap_or_default()
    }

    pub fn set_party_cfg(&self, code: &str, cfg: &PartyCfg) {
        let c = self.0.lock().unwrap();
        let _ = c.execute("UPDATE parties SET vis=?, pin=?, cap=? WHERE code=?", rusqlite::params![cfg.vis, cfg.pin, cfg.cap as i64, code]);
    }

    pub fn party_exists(&self, code: &str) -> bool {
        let c = self.0.lock().unwrap();
        c.query_row("SELECT 1 FROM parties WHERE code=?", [code], |_| Ok(())).optional().ok().flatten().is_some()
    }

    pub fn save_game(&self, code: &str, game: &str, result: &Value) -> i64 {
        let c = self.0.lock().unwrap();
        let album = result.get("album").map(|a| a.to_string());
        c.execute(
            "INSERT INTO games(code, game, scores, album) VALUES (?,?,?,?)",
            params![code, game, result["scores"].to_string(), album],
        )
        .ok();
        c.last_insert_rowid()
    }

    /// jumlah game selesai per jenis game: {"dor": 12, ...}
    pub fn plays(&self) -> Value {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT game, COUNT(*) FROM games GROUP BY game").unwrap();
        let m = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))).unwrap()
            .filter_map(Result::ok).map(|(g, n)| (g, json!(n))).collect();
        Value::Object(m)
    }

    pub fn history(&self, code: &str) -> Value {
        let c = self.0.lock().unwrap();
        let mut st = c
            .prepare("SELECT id, game, scores, album IS NOT NULL, ended_at FROM games WHERE code=? ORDER BY id DESC LIMIT 30")
            .unwrap();
        let rows = st
            .query_map([code], |r| {
                Ok(json!({"id": r.get::<_, i64>(0)?, "game": r.get::<_, String>(1)?,
                    "scores": serde_json::from_str::<Value>(&r.get::<_, String>(2)?).unwrap_or_default(),
                    "album": r.get::<_, bool>(3)?, "ended_at": r.get::<_, i64>(4)?}))
            })
            .unwrap();
        Value::Array(rows.filter_map(Result::ok).collect())
    }

    pub fn game(&self, code: &str, id: i64) -> Option<Value> {
        let c = self.0.lock().unwrap();
        c.query_row("SELECT game, scores, album FROM games WHERE id=? AND code=?", params![id, code], |r| {
            Ok(json!({"game": r.get::<_, String>(0)?,
                "scores": serde_json::from_str::<Value>(&r.get::<_, String>(1)?).unwrap_or_default(),
                "album": r.get::<_, Option<String>>(2)?.and_then(|a| serde_json::from_str::<Value>(&a).ok())}))
        })
        .optional()
        .ok()
        .flatten()
    }

    pub fn seen_add(&self, who: &[i64], kind: &str, item: i64) {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64);
        self.seen_at(who, kind, item, now);
    }
    pub fn seen_at(&self, who: &[i64], kind: &str, item: i64, at: i64) {
        if who.is_empty() { return; }
        let c = self.0.lock().unwrap();
        let Ok(tx) = c.unchecked_transaction() else { return };
        for w in who { let _ = tx.execute("INSERT OR REPLACE INTO seen(who, kind, item, at) VALUES (?,?,?,?)", params![w, kind, item, at]); }
        let _ = tx.commit();
    }
    /// item -> (dilihat berapa orang dari `who`, terakhir kapan)
    pub fn seen_of(&self, who: &[i64], kind: &str) -> HashMap<i64, (i64, i64)> {
        if who.is_empty() { return HashMap::new(); }
        let list = who.iter().map(i64::to_string).collect::<Vec<_>>().join(","); // angka semua, aman disisipkan
        let c = self.0.lock().unwrap();
        let mut st = c.prepare(&format!("SELECT item, COUNT(*), MAX(at) FROM seen WHERE kind=? AND who IN ({list}) GROUP BY item")).unwrap();
        let r = st.query_map([kind], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?)))).unwrap().filter_map(Result::ok).collect();
        r
    }

    /// kemajuan pemain yang bertahan antarparty (uang, alat, buku ikan). `who` = hash token, lihat seen::who
    pub fn tabungan(&self, who: i64, game: &str) -> Option<Value> {
        let c = self.0.lock().unwrap();
        let s: String = c.query_row("SELECT data FROM tabungan WHERE who=? AND game=?", params![who, game], |r| r.get(0)).optional().ok().flatten()?;
        serde_json::from_str(&s).ok()
    }
    pub fn tabung(&self, who: i64, game: &str, data: &Value) {
        let c = self.0.lock().unwrap();
        let _ = c.execute("INSERT INTO tabungan(who, game, data) VALUES (?, ?, ?) ON CONFLICT(who, game) DO UPDATE SET data=excluded.data, at=unixepoch()", params![who, game, data.to_string()]);
    }

    pub fn topics(&self) -> Vec<Topic> {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT title, answers, decoys, cat, lvl FROM topics").unwrap();
        let rows = st
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?, r.get::<_, u8>(4)?)))
            .unwrap();
        rows.filter_map(Result::ok)
            .filter_map(|(title, a, d, cat, lvl)| {
                // tiap jawaban: "Nama" atau ["Nama", "alias", ...]
                let a: Vec<Value> = serde_json::from_str(&a).ok()?;
                let mut display = vec![];
                let mut answers = vec![];
                for v in a {
                    let al: Vec<String> = match v {
                        Value::String(s) => vec![s],
                        Value::Array(x) => x.into_iter().filter_map(|s| s.as_str().map(String::from)).collect(),
                        _ => continue,
                    };
                    if al.is_empty() { continue; }
                    display.push(al[0].clone());
                    answers.push(al.iter().map(|s| norm(s)).filter(|s| !s.is_empty()).collect());
                }
                let decoys = serde_json::from_str::<Vec<String>>(&d).unwrap_or_default().iter().map(|s| norm(s)).collect();
                (!display.is_empty()).then_some(Topic { title, display, answers, decoys, cat, lvl })
            })
            .collect()
    }

    pub fn words(&self) -> Vec<Word> {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT word, cat, lvl FROM words").unwrap();
        let r = st.query_map([], |r| Ok(Word { word: r.get(0)?, cat: r.get(1)?, lvl: r.get(2)? })).unwrap().filter_map(Result::ok).collect();
        r
    }

    pub fn bluffs(&self) -> Vec<(String, String)> {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT q, a FROM bluffs").unwrap();
        let r = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().filter_map(Result::ok).collect();
        r
    }

    /// topic "semua" = semua topik
    pub fn tod(&self, kind: &str, topic: &str) -> Vec<String> {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT text FROM tod WHERE kind=?1 AND (?2='semua' OR topic=?2)").unwrap();
        let r = st.query_map([kind, topic], |r| r.get(0)).unwrap().filter_map(Result::ok).collect();
        r
    }

    pub fn pairs(&self) -> Vec<(String, String)> {
        let c = self.0.lock().unwrap();
        let mut st = c.prepare("SELECT a, b FROM pairs").unwrap();
        let r = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().filter_map(Result::ok).collect();
        r
    }
}

/// Bank soal diisi dari seed.json saat tabelnya masih kosong. Setelah itu edit langsung di SQLite.
/// Sinkronkan bank soal dari seed.json setiap server jalan: yang baru disisipkan, yang sudah ada tidak digandakan
/// (topik dengan judul sama diperbarui jawabannya). Database lama ikut mendapat soal baru.
fn seed(c: &Connection) {
    let s: Value = serde_json::from_str(include_str!("../seed.json")).expect("seed.json rusak");
    let tx = c.unchecked_transaction().unwrap();
    for t in s["topics"].as_array().unwrap() {
        let (title, ans, dec) = (t["title"].as_str().unwrap(), t["answers"].to_string(), t.get("decoys").unwrap_or(&json!([])).to_string());
        let (cat, lvl) = (t["cat"].as_str().unwrap(), t["lvl"].as_i64().unwrap());
        if tx.execute("UPDATE topics SET answers=?2, decoys=?3, cat=?4, lvl=?5 WHERE title=?1", params![title, ans, dec, cat, lvl]).unwrap() == 0 {
            tx.execute("INSERT INTO topics(title, answers, decoys, cat, lvl) VALUES (?,?,?,?,?)", params![title, ans, dec, cat, lvl]).unwrap();
        }
    }
    for (cat, levels) in s["words"].as_object().unwrap() {
        for (l, list) in levels.as_array().unwrap().iter().enumerate() {
            for w in list.as_array().unwrap() {
                tx.execute("INSERT INTO words(word, cat, lvl) VALUES (?1,?2,?3) ON CONFLICT(word) DO UPDATE SET cat=?2, lvl=?3", params![w.as_str().unwrap(), cat, l as i64 + 1]).unwrap();
            }
        }
    }
    // soal kembar yang sudah dipensiunkan (database lama masih menyimpannya); soal tambahan buatan sendiri tidak disentuh
    for t in s["retired"].as_array().unwrap() { tx.execute("DELETE FROM tod WHERE text=?", [t.as_str().unwrap()]).unwrap(); }
    for b in s["bluffs"].as_array().unwrap() {
        tx.execute("INSERT INTO bluffs(q, a) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM bluffs WHERE q=?1)", [b[0].as_str().unwrap(), b[1].as_str().unwrap()]).unwrap();
    }
    for (kind, groups) in [("truth", &s["truths"]), ("dare", &s["dares"]), ("hukuman", &s["punishments"]), ("mungkin", &s["mostlikely"]), ("ide", &s["ideas"])] {
        for (topic, list) in groups.as_object().unwrap() {
            for t in list.as_array().unwrap() {
                tx.execute("INSERT INTO tod(kind, topic, text) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM tod WHERE kind=?1 AND topic=?2 AND text=?3)",
                    [kind, topic, t.as_str().unwrap()]).unwrap();
            }
        }
    }
    for p in s["pairs"].as_array().unwrap() {
        tx.execute("INSERT INTO pairs(a, b) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM pairs WHERE a=?1 AND b=?2)", [p[0].as_str().unwrap(), p[1].as_str().unwrap()]).unwrap();
    }
    tx.commit().unwrap();
}

#[cfg(test)]
mod t {
    use super::*;
    /// database lama (sebelum ada kategori): kolom ditambah, soal kembar hilang, soal buatan sendiri tetap ada, tidak ada yang dobel
    #[test]
    fn migrasi_database_lama() {
        let f = std::env::temp_dir().join(format!("kubiku_migrasi_{}.db", std::process::id()));
        let path = f.to_str().unwrap();
        let _ = std::fs::remove_file(&f);
        {
            let c = Connection::open(path).unwrap();
            c.execute_batch("CREATE TABLE topics(id INTEGER PRIMARY KEY, title TEXT NOT NULL, answers TEXT NOT NULL, decoys TEXT NOT NULL DEFAULT '[]');
                CREATE TABLE words(id INTEGER PRIMARY KEY, word TEXT NOT NULL UNIQUE);
                CREATE TABLE tod(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, topic TEXT NOT NULL, text TEXT NOT NULL);
                INSERT INTO words(word) VALUES ('kucing'), ('kata buatan sendiri');
                INSERT INTO tod(kind, topic, text) VALUES ('truth', 'andai', 'Andai bisa punya satu kekuatan super, kamu pilih apa?'), ('truth', 'umum', 'Soal buatan sendiri?');").unwrap();
        }
        drop(Db::open(path));
        let db = Db::open(path); // jalan kedua kali pun aman
        let w = db.words();
        assert_eq!(w.iter().filter(|w| w.word == "kucing").count(), 1);
        assert!(w.iter().any(|w| w.word == "kucing" && w.cat == "hewan" && w.lvl == 1) && w.iter().any(|w| w.word == "kata buatan sendiri"));
        let t = db.tod("truth", "semua");
        assert!(t.iter().any(|x| x == "Soal buatan sendiri?") && !t.iter().any(|x| x.starts_with("Andai bisa punya satu")));
        let mut u = t.clone(); u.sort(); u.dedup();
        assert_eq!(u.len(), t.len(), "tidak ada pertanyaan dobel");
        drop(db);
        for e in ["", "-wal", "-shm"] { let _ = std::fs::remove_file(format!("{path}{e}")); }
    }
    /// alias tidak boleh dobel antar jawaban / bentrok dengan decoy (fuzzy jadi ambigu)
    #[test]
    fn seed_bersih() {
        let db = Db::open(":memory:");
        for t in db.topics() {
            // topik pola: semua jawaban wajib memenuhi polanya
            if let Some(suf) = t.title.split("berakhiran -").nth(1) {
                for a in &t.display { assert!(norm(a).ends_with(&norm(suf)), "{}: '{a}' salah", t.title); }
            }
            if let Some(pre) = t.title.split("diawali ").nth(1).and_then(|s| s.strip_suffix('-')) {
                for a in &t.display { assert!(norm(a).starts_with(&norm(pre)), "{}: '{a}' salah", t.title); }
            }
            let mut seen = std::collections::HashMap::new();
            for (i, al) in t.answers.iter().enumerate() {
                for a in al {
                    if let Some(j) = seen.insert(a.clone(), i) { assert_eq!(i, j, "{}: alias '{a}' dobel", t.title); }
                    assert!(!t.decoys.contains(a), "{}: '{a}' juga decoy", t.title);
                }
            }
        }
        assert!(db.words().len() > 700 && (1..=3).all(|l| db.words().iter().filter(|w| w.lvl == l).count() > 100) && db.pairs().len() > 50);
        assert!(db.bluffs().len() >= 40 && db.bluffs().iter().all(|(q, _)| q.contains("____")));
        assert!(db.tod("truth", "semua").len() >= 50 && db.tod("dare", "semua").len() >= 30);
        assert!(db.tod("truth", "masa_kecil").len() >= 8 && db.tod("truth", "tidak_ada").is_empty());
        db.save_game("ABCDEF", "ludo", &json!({"scores": []}));
        db.save_game("ABCDEF", "ludo", &json!({"scores": []}));
        assert_eq!(db.plays(), json!({"ludo": 2}));
        let a = db.create_party(&PartyCfg::default());
        assert!(valid_code(&a) && db.party_exists(&a) && !db.party_exists("ZZZZZZ"));
        assert_eq!(db.party_cfg(&a), PartyCfg::default(), "default privat");
        let cfg = PartyCfg::parse(&json!({"vis": "locked", "pin": "1234", "cap": 40, "game": "ludo"})).unwrap();
        assert_eq!((cfg.cap, cfg.game.as_deref()), (15, Some("ludo")), "maks 15 orang");
        let b = db.create_party(&cfg);
        assert_eq!(db.party_cfg(&b), cfg);
        assert!(PartyCfg::parse(&json!({"vis": "locked", "pin": "12a4"})).is_err());
        assert_eq!(PartyCfg::parse(&json!({"vis": "public", "pin": "1234", "cap": 1})).unwrap(), PartyCfg { vis: "public".into(), pin: None, cap: 2, game: None });
    }
}
