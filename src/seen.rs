//! Ingatan soal: setiap pertanyaan/kata/topik yang TAMPIL dicatat untuk semua orang yang melihatnya, lalu bank diurutkan
//! dari yang belum pernah mereka lihat. Disimpan per pemain (bukan per party), jadi party baru, "main lagi", game yang
//! diakhiri di tengah, dan server restart tidak mengulang soal lama. Bank habis = yang paling lama tidak muncul keluar duluan.
use crate::db::Db;
use serde_json::Value;
use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};

fn hash(s: &str) -> i64 {
    let mut h = DefaultHasher::new(); // kunci tetap, hasilnya sama setelah restart
    s.hash(&mut h);
    h.finish() as i64
}
/// pengenal pemain di tabel seen: hash token (token aslinya tidak pernah disimpan)
pub fn who(token: &str) -> i64 { hash(token) }

#[derive(Clone)]
pub struct Seen { db: Db, who: Vec<i64>, kind: &'static str }

impl Seen {
    /// `s["who"]` diisi room: orang yang online saat game dimulai (pemain dan penonton)
    pub fn new(db: &Db, s: &Value, kind: &'static str) -> Seen {
        Seen { db: db.clone(), who: s["who"].as_array().into_iter().flatten().filter_map(Value::as_i64).collect(), kind }
    }
    pub fn mark(&self, key: &str) { self.db.seen_add(&self.who, self.kind, hash(key)); }

    /// acak, lalu yang paling sedikit & paling lama dilihat di depan. `keys` = pengenal item (boleh lebih dari satu)
    pub fn order<T>(&self, items: &mut [T], keys: impl Fn(&T) -> Vec<&str>) {
        fastrand::shuffle(items);
        let old: HashMap<i64, (i64, i64)> = self.db.seen_of(&self.who, self.kind);
        if old.is_empty() { return; }
        items.sort_by_cached_key(|t| keys(t).iter().filter_map(|k| old.get(&hash(k))).fold((0, 0), |a, b| (a.0 + b.0, a.1.max(b.1))));
    }
}

#[cfg(test)]
mod t {
    use super::*;
    use crate::games::{create, P};
    use serde_json::json;

    fn ps(n: u32) -> Vec<P> { (1..=n).map(|id| P { id, name: format!("p{id}") }).collect() }

    /// beberapa game berturut-turut (semua ditinggal di tengah jalan): tidak ada soal yang tampil dua kali sampai bank habis
    #[test]
    fn tidak_mengulang_antar_game() {
        let db = Db::open(":memory:");
        let s = json!({"who": [11, 22]});
        let mut qs = std::collections::HashSet::new();
        for _ in 0..40 {
            let g = create("bluff", ps(3), &s, &db).unwrap();
            assert!(qs.insert(g.view(1)["question"].to_string()), "pertanyaan berulang");
        }
        let mut ws = std::collections::HashSet::new();
        for _ in 0..40 {
            let g = create("impostor", ps(5), &json!({"who": [11, 22], "white": "0"}), &db).unwrap();
            let two: std::collections::HashSet<String> = (1..=5).map(|p| g.view(p)["word"].to_string()).collect();
            for w in two { assert!(ws.insert(w.clone()), "kata berulang: {w}"); }
        }
        // orang lain sama sekali tidak terpengaruh, dan tanpa `who` tidak ada yang dicatat
        assert!(db.seen_of(&[33], "guess").is_empty());
        create("bluff", ps(3), &json!({}), &db).unwrap();
        assert!(db.seen_of(&[], "bluff").is_empty());
    }

    #[test]
    fn bank_habis_mulai_dari_yang_terlama() {
        let db = Db::open(":memory:");
        let a = Seen::new(&db, &json!({"who": [1]}), "x");
        let ab = Seen::new(&db, &json!({"who": [1, 2]}), "x");
        for (k, at) in [("satu", 10), ("dua", 30), ("tiga", 20)] { db.seen_at(&[1], "x", hash(k), at); }
        let mut v = vec!["satu", "dua", "tiga", "baru"];
        a.order(&mut v, |t| vec![t]);
        assert_eq!(v, ["baru", "satu", "tiga", "dua"]);
        // yang sudah dilihat dua orang kalah dari yang baru dilihat satu orang
        db.seen_at(&[2], "x", hash("satu"), 5);
        ab.order(&mut v, |t| vec![t]);
        assert_eq!(v, ["baru", "tiga", "dua", "satu"]);
    }
}
