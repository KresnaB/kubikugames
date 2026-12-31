//! "Bisik Gambar": tulis -> gambar -> tebak -> gambar ... berantai, lalu album dibuka bersama.
//! Mode `story` ("Cerita Berantai"): semua ronde teks, tiap pemain hanya melihat kalimat terakhir.
//! Saat album dibuka semua boleh memberi hati ke entri orang lain; jumlah hati = poin. Di mode cerita tiap buku punya genre
//! dan tiap giliran punya kata wajib (terpakai = +1 poin). Yang buntu mendapat tiga ide.
use super::*;
use crate::fuzzy::norm;
use crate::seen::Seen;

#[derive(PartialEq)]
enum Ph { Play, Reveal, Over }

struct Entry { by: u32, img: bool, data: String, likes: Vec<u32>, must: Option<(String, bool)> }

pub struct Chain {
    ps: Vec<P>,
    books: Vec<Vec<Entry>>,
    round: usize,
    sub: Vec<Option<String>>,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    write_ms: u64,
    draw_ms: u64,
    rb: usize, // buku yang sedang dibuka
    rs: usize, // langkah terakhir yang terlihat
    story: bool,
    ideas: Vec<String>, // tiga per pemain di ronde pertama (cerita: genre, satu per buku)
    words: Vec<String>, // cerita: antrean kata wajib
}

const GRACE: u64 = 2500; // klien auto-kirim saat timer habis; server menunggu sebentar

impl Chain {
    pub fn new(ps: Vec<P>, s: &Value, story: bool, db: &crate::db::Db) -> Self {
        let n = ps.len();
        let bank = |topic: &str, kind: &'static str, take: usize| {
            let (mut v, seen) = (db.tod("ide", topic), Seen::new(db, s, kind));
            seen.order(&mut v, |t| vec![t]);
            v.truncate(take);
            v.iter().for_each(|t| seen.mark(t));
            v
        };
        let (ideas, words) = if story { (bank("genre", "genre", n), bank("kata", "kata", n * n)) } else { (bank("chain", "ide", n * 3), vec![]) };
        let mut g = Chain {
            books: (0..n).map(|_| vec![]).collect(), round: 0, sub: vec![None; n], ph: Ph::Play,
            until: None, total: 0, write_ms: num(s, "write", if story { 60 } else { 40 }, 15, 180) * 1000, draw_ms: num(s, "draw", 90, 30, 240) * 1000,
            rb: 0, rs: 0, story, ideas, words, ps,
        };
        g.start_round();
        g
    }

    fn pts(&self) -> Vec<i64> {
        self.ps.iter().map(|p| self.books.iter().flatten().filter(|e| e.by == p.id)
            .map(|e| e.likes.len() as i64 + e.must.as_ref().is_some_and(|m| m.1) as i64).sum()).collect()
    }
    fn img_round(&self) -> bool { !self.story && self.round % 2 == 1 }
    fn book(&self, i: usize) -> usize { let n = self.ps.len(); (i + n - self.round % n) % n }

    fn start_round(&mut self) {
        self.sub = vec![None; self.ps.len()];
        self.total = if self.img_round() { self.draw_ms } else { self.write_ms };
        self.until = after(self.total + GRACE);
    }

    fn finish_round(&mut self) {
        let img = self.img_round();
        for i in 0..self.ps.len() {
            let data = self.sub[i].take().unwrap_or_else(|| if img { String::new() } else { "(tidak menjawab)".into() });
            let b = self.book(i);
            let must = self.must(i).map(|w| { let ok = norm(&data).contains(&norm(&w)); (w, ok) });
            self.books[b].push(Entry { by: self.ps[i].id, img, data, likes: vec![], must });
        }
        self.round += 1;
        if self.round >= self.ps.len() {
            self.ph = Ph::Reveal;
            self.until = None;
        } else {
            self.start_round();
        }
    }

    fn entry(e: &Entry) -> Value {
        json!({"by": e.by, "img": e.img, "data": e.data, "likes": e.likes, "must": e.must.as_ref().map(|m| &m.0), "ok": e.must.as_ref().is_some_and(|m| m.1)})
    }
    /// kata wajib pemain i di ronde ini (hanya mode cerita)
    fn must(&self, i: usize) -> Option<String> {
        if self.words.is_empty() { return None; }
        Some(self.words[(self.round * self.ps.len() + i) % self.words.len()].clone())
    }
    /// genre buku b (hanya mode cerita)
    fn genre(&self, b: usize) -> Value { if self.story { json!(self.ideas.get(b % self.ideas.len().max(1))) } else { Value::Null } }
}

impl Game for Chain {
    fn action(&mut self, from: u32, host: bool, a: &Value, _e: &mut Evs) -> bool {
        match (a["a"].as_str(), &self.ph) {
            (Some("submit"), Ph::Play) => {
                let Some(i) = self.ps.iter().position(|p| p.id == from) else { return false };
                if self.sub[i].is_some() { return false; }
                let data = if self.img_round() {
                    match a["data"].as_str() {
                        Some(d) if d.starts_with("data:image/") && d.len() <= 300_000 => d.to_string(),
                        _ => return false,
                    }
                } else {
                    match text(a, "data", if self.story { 200 } else { 100 }) { Some(t) => t, None => return false }
                };
                self.sub[i] = Some(data);
                if self.sub.iter().all(Option::is_some) { self.finish_round(); }
                true
            }
            (Some("like"), Ph::Reveal) => {
                if !self.ps.iter().any(|p| p.id == from) { return false; }
                let shown = self.rs;
                let Some(en) = a["i"].as_u64().map(|i| i as usize).filter(|&i| i <= shown).and_then(|i| self.books[self.rb].get_mut(i)) else { return false };
                if en.by == from { return false; }
                if let Some(k) = en.likes.iter().position(|&x| x == from) { en.likes.remove(k); } else { en.likes.push(from); }
                true
            }
            (Some("next"), Ph::Reveal) if host => {
                self.rs += 1;
                if self.rs >= self.books[self.rb].len() {
                    self.rs = 0;
                    self.rb += 1;
                    if self.rb >= self.books.len() { self.ph = Ph::Over; }
                }
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        if self.ph == Ph::Play { self.finish_round(); }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    fn view(&self, me: u32) -> Value {
        match self.ph {
            Ph::Play => {
                let i = self.ps.iter().position(|p| p.id == me);
                // hanya entri terakhir di buku milik pemain ini (info rahasia per pemain)
                let prompt = i.and_then(|i| self.books[self.book(i)].last()).map(Self::entry);
                json!({
                    "phase": match (self.story, self.round, self.img_round()) {
                        (true, 0, _) => "start", (true, ..) => "continue",
                        (_, 0, _) => "write", (_, _, true) => "draw", _ => "guess",
                    },
                    "round": self.round + 1, "rounds": self.ps.len(),
                    "prompt": prompt, "playing": i.is_some(),
                    "ideas": if !self.story && self.round == 0 { json!(i.map(|i| self.ideas.iter().skip(i * 3).take(3).collect::<Vec<_>>())) } else { json!([]) },
                    "genre": i.map_or(Value::Null, |i| self.genre(self.book(i))), "must": i.and_then(|i| self.must(i)),
                    "submitted": i.is_some_and(|i| self.sub[i].is_some()),
                    "done": self.ps.iter().zip(&self.sub).filter(|(_, s)| s.is_some()).map(|(p, _)| p.id).collect::<Vec<_>>(),
                    "left_ms": left(self.until).saturating_sub(GRACE), "total_ms": self.total,
                })
            }
            Ph::Reveal => json!({
                "phase": "reveal", "book": self.rb + 1, "books": self.books.len(), "owner": self.ps[self.rb].id, "genre": self.genre(self.rb),
                "entries": self.books[self.rb][..=self.rs].iter().map(Self::entry).collect::<Vec<_>>(),
                "last": self.rs + 1 >= self.books[self.rb].len(),
            }),
            Ph::Over => json!({"phase": "over", "players": self.ps.iter().zip(self.pts()).map(|(p, s)| json!({"id": p.id, "name": p.name, "score": s})).collect::<Vec<_>>()}),
        }
    }

    fn result(&self) -> Option<Value> {
        (self.ph == Ph::Over).then(|| {
            let names: Value = self.ps.iter().map(|p| (p.id.to_string(), json!(p.name))).collect::<serde_json::Map<_, _>>().into();
            json!({
                // tidak ada yang memberi hati = tidak ada poin party yang dibagikan
                "scores": if self.books.iter().flatten().all(|e| e.likes.is_empty()) { json!([]) } else { scores(&self.ps, &self.pts()) },
                "album": {"names": names, "books": self.books.iter().map(|b| b.iter().map(Self::entry).collect::<Vec<_>>()).collect::<Vec<_>>()},
            })
        })
    }
}

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn hati_genre_dan_kata_wajib() {
        let db = crate::db::Db::open(":memory:");
        let ps: Vec<P> = (1..=3).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Chain::new(ps.clone(), &json!({}), true, &db);
        for r in 0..3 {
            for id in 1..=3u32 {
                let v = g.view(id);
                let (must, genre) = (v["must"].as_str().unwrap().to_string(), v["genre"].as_str().unwrap());
                assert!(!genre.is_empty());
                let t = if id == 1 { format!("Lalu {} datang", must.to_uppercase()) } else { format!("lanjut {r}") };
                assert!(g.action(id, false, &json!({"a": "submit", "data": t}), &mut vec![]));
            }
        }
        assert!(g.ph == Ph::Reveal);
        assert_eq!(g.pts(), vec![3, 0, 0], "tiga kata wajib terpakai");
        let by = g.books[0][0].by;
        let other = 1 + by % 3;
        assert!(!g.action(by, false, &json!({"a": "like", "i": 0}), &mut vec![]), "entri sendiri");
        assert!(!g.action(other, false, &json!({"a": "like", "i": 1}), &mut vec![]), "belum dibuka");
        assert!(g.action(other, false, &json!({"a": "like", "i": 0}), &mut vec![]));
        assert_eq!(g.pts().iter().sum::<i64>(), 4);
        while g.ph != Ph::Over { assert!(g.action(1, true, &json!({"a": "next"}), &mut vec![])); }
        assert_eq!(g.result().unwrap()["scores"].as_array().unwrap().len(), 3);
        let g = Chain::new(ps, &json!({}), false, &db);
        assert_eq!(g.view(2)["ideas"].as_array().unwrap().len(), 3);
        assert_ne!(g.view(1)["ideas"], g.view(2)["ideas"]);
    }
}
