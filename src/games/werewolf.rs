//! Peran tambahan: Pemburu (7+ pemain, saat mati menembak satu orang) dan Badut (8+ pemain, menang sendirian kalau diusir desa).
//! "Desa & Serigala": malam (serigala memangsa, peramal mengintip, dokter melindungi), siang (diskusi + voting).
use super::*;

#[derive(Clone, Copy, PartialEq)]
enum Role { Wolf, Seer, Doctor, Hunter, Jester, Villager }

impl Role {
    fn name(self) -> &'static str {
        match self { Role::Wolf => "wolf", Role::Seer => "seer", Role::Doctor => "doctor", Role::Hunter => "hunter", Role::Jester => "jester", Role::Villager => "villager" }
    }
}

#[derive(PartialEq)]
enum Ph { Role, Night, Dawn, Day, Verdict, Shoot, Over }

pub struct Werewolf {
    ps: Vec<P>,
    roles: Vec<Role>,
    alive: Vec<bool>,
    ph: Ph,
    until: Option<Instant>,
    total: u64,
    night_ms: u64,
    day_ms: u64,
    day: u32,
    wolf_pick: Vec<Option<usize>>,
    seer_pick: Option<usize>,
    doc_pick: Option<usize>,
    seer_log: Vec<(u32, bool)>,
    killed: Option<u32>,
    attacked: bool, // diserang tapi diselamatkan dokter
    votes: Vec<Option<Option<usize>>>,
    lynched: Option<u32>,
    winner: Option<&'static str>,
    hunter: Option<usize>, // pemburu yang baru mati dan belum menembak
    shot: Option<(u32, Option<u32>)>, // (pemburu, sasaran)
    after_dawn: bool,
}

impl Werewolf {
    pub fn new(ps: Vec<P>, s: &Value) -> Self {
        let n = ps.len();
        let wolves = (n / 4).max(1); // 6-7: 1, 8-11: 2, 12-15: 3
        let extra = s["extra"] != "0";
        // ps sudah diacak, jadi peran cukup dibagi berdasarkan urutan
        let roles = (0..n).map(|i| match i {
            i if i < wolves => Role::Wolf,
            i if i == wolves => Role::Seer,
            i if i == wolves + 1 => Role::Doctor,
            i if i == wolves + 2 && extra && n >= 7 => Role::Hunter,
            i if i == wolves + 3 && extra && n >= 8 => Role::Jester,
            _ => Role::Villager,
        }).collect();
        Werewolf {
            roles, alive: vec![true; n], ph: Ph::Role, until: after(8000), total: 8000,
            night_ms: num(s, "night", 40, 15, 120) * 1000, day_ms: num(s, "day", 120, 30, 300) * 1000, day: 1,
            wolf_pick: vec![None; n], seer_pick: None, doc_pick: None, seer_log: vec![], killed: None, attacked: false,
            votes: vec![None; n], lynched: None, winner: None, hunter: None, shot: None, after_dawn: false, ps,
        }
    }

    fn set(&mut self, ph: Ph, ms: u64) { self.ph = ph; self.total = ms; self.until = after(ms); }
    fn idx(&self, id: u32) -> Option<usize> { self.ps.iter().position(|p| p.id == id) }
    fn living(&self, r: Role) -> impl Iterator<Item = usize> + '_ {
        (0..self.ps.len()).filter(move |&i| self.alive[i] && self.roles[i] == r)
    }

    fn night_done(&self) -> bool {
        self.living(Role::Wolf).all(|i| self.wolf_pick[i].is_some())
            && (self.living(Role::Seer).count() == 0 || self.seer_pick.is_some())
            && (self.living(Role::Doctor).count() == 0 || self.doc_pick.is_some())
    }

    fn start_night(&mut self) {
        self.wolf_pick = vec![None; self.ps.len()];
        self.seer_pick = None;
        self.doc_pick = None;
        self.set(Ph::Night, self.night_ms);
    }

    fn resolve_night(&mut self) {
        // korban = pilihan terbanyak serigala, seri diundi
        let mut count = vec![0; self.ps.len()];
        for i in self.living(Role::Wolf).collect::<Vec<_>>() {
            if let Some(t) = self.wolf_pick[i] { count[t] += 1; }
        }
        let max = *count.iter().max().unwrap_or(&0);
        let top: Vec<usize> = (0..count.len()).filter(|&i| max > 0 && count[i] == max).collect();
        let victim = (!top.is_empty()).then(|| top[fastrand::usize(..top.len())]);
        self.attacked = false;
        self.killed = None;
        if let Some(v) = victim {
            if self.doc_pick == Some(v) { self.attacked = true; } else { self.die(v); self.killed = Some(self.ps[v].id); }
        }
        if let Some(t) = self.seer_pick {
            self.seer_log.push((self.ps[t].id, self.roles[t] == Role::Wolf));
        }
        self.set(Ph::Dawn, 7000);
    }

    fn resolve_day(&mut self) {
        let mut count = vec![0; self.ps.len()];
        let mut skip = 0;
        for v in self.votes.iter().flatten() {
            match v { Some(t) => count[*t] += 1, None => skip += 1 }
        }
        let max = *count.iter().max().unwrap_or(&0);
        let top: Vec<usize> = (0..count.len()).filter(|&i| count[i] == max).collect();
        self.lynched = None;
        if max > 0 && top.len() == 1 && max > skip {
            self.die(top[0]);
            self.lynched = Some(self.ps[top[0]].id);
        }
        self.set(Ph::Verdict, 7000);
    }

    fn die(&mut self, i: usize) {
        self.alive[i] = false;
        if self.roles[i] == Role::Hunter { self.hunter = Some(i); }
    }

    /// setelah pengumuman pagi / putusan desa: badut, pemburu, cek menang, lalu fase berikutnya
    fn go_on(&mut self, after_dawn: bool) {
        if !after_dawn && self.lynched.and_then(|l| self.idx(l)).is_some_and(|i| self.roles[i] == Role::Jester) {
            self.winner = Some("jester");
            self.ph = Ph::Over;
            self.until = None;
            return;
        }
        if self.hunter.is_some() { self.after_dawn = after_dawn; self.shot = None; return self.set(Ph::Shoot, 20_000); }
        if self.check_win() { return; }
        if after_dawn {
            self.votes = vec![None; self.ps.len()];
            self.set(Ph::Day, self.day_ms);
        } else { self.day += 1; self.lynched = None; self.start_night(); }
    }

    fn shoot(&mut self, t: Option<usize>) {
        let Some(h) = self.hunter.take() else { return };
        if let Some(t) = t { self.die(t); }
        self.shot = Some((self.ps[h].id, t.map(|t| self.ps[t].id)));
        self.set(Ph::Shoot, 5000); // tampilkan hasil tembakan
    }

    fn check_win(&mut self) -> bool {
        let wolves = self.living(Role::Wolf).count();
        let others = self.alive.iter().filter(|&&a| a).count() - wolves;
        self.winner = if wolves == 0 { Some("village") } else if wolves >= others { Some("wolves") } else { None };
        if self.winner.is_some() { self.ph = Ph::Over; self.until = None; }
        self.winner.is_some()
    }
}

impl Game for Werewolf {
    fn action(&mut self, from: u32, _host: bool, a: &Value, _e: &mut Evs) -> bool {
        let Some(i) = self.idx(from) else { return false };
        if self.ph == Ph::Shoot && self.hunter == Some(i) && a["a"] == "shoot" {
            let t = a["id"].as_u64().and_then(|t| self.idx(t as u32)).filter(|&t| self.alive[t]);
            if t.is_none() && !a["id"].is_null() { return false; }
            self.shoot(t);
            return true;
        }
        if !self.alive[i] { return false; }
        let target = a["id"].as_u64().and_then(|t| self.idx(t as u32));
        match (a["a"].as_str(), &self.ph) {
            (Some("night"), Ph::Night) => {
                let Some(t) = target.filter(|&t| self.alive[t]) else { return false };
                match self.roles[i] {
                    Role::Wolf if self.roles[t] != Role::Wolf => self.wolf_pick[i] = Some(t),
                    Role::Seer if self.seer_pick.is_none() && t != i => self.seer_pick = Some(t),
                    Role::Doctor => self.doc_pick = Some(t),
                    _ => return false,
                }
                if self.night_done() { self.resolve_night(); }
                true
            }
            (Some("vote"), Ph::Day) => {
                if a["id"].is_null() {
                    self.votes[i] = Some(None);
                } else {
                    let Some(t) = target.filter(|&t| self.alive[t] && t != i) else { return false };
                    self.votes[i] = Some(Some(t));
                }
                if (0..self.ps.len()).all(|k| !self.alive[k] || self.votes[k].is_some()) { self.resolve_day(); }
                true
            }
            _ => false,
        }
    }

    fn tick(&mut self, _e: &mut Evs) {
        match self.ph {
            Ph::Role => self.start_night(),
            Ph::Night => self.resolve_night(),
            Ph::Dawn => self.go_on(true),
            Ph::Day => self.resolve_day(),
            Ph::Verdict => self.go_on(false),
            Ph::Shoot => if self.hunter.is_some() { self.shoot(None) } else { self.go_on(self.after_dawn) },
            Ph::Over => {}
        }
    }

    fn deadline(&self) -> Option<Instant> { self.until }

    /// yang sudah mati tidak boleh membocorkan apa pun lewat obrolan
    fn can_chat(&self, id: u32) -> bool { self.ph == Ph::Over || self.idx(id).is_none_or(|i| self.alive[i]) }

    fn view(&self, me: u32) -> Value {
        let mi = self.idx(me);
        let my_role = mi.map(|i| self.roles[i]);
        let over = self.ph == Ph::Over;
        let is = |r| my_role == Some(r);
        json!({
            "phase": match self.ph { Ph::Role => "role", Ph::Night => "night", Ph::Dawn => "dawn", Ph::Day => "day", Ph::Verdict => "verdict", Ph::Shoot => "shoot", Ph::Over => "over" },
            "day": self.day,
            "role": my_role.map(Role::name),
            "alive_me": mi.is_some_and(|i| self.alive[i]),
            // peran pemain yang sudah mati dibuka; semua dibuka saat game selesai
            "players": self.ps.iter().enumerate().map(|(i, p)| json!({
                "id": p.id, "name": p.name, "alive": self.alive[i],
                "role": if over || !self.alive[i] || (is(Role::Wolf) && self.roles[i] == Role::Wolf) { json!(self.roles[i].name()) } else { Value::Null },
            })).collect::<Vec<_>>(),
            "my_target": mi.and_then(|i| match self.roles[i] {
                Role::Wolf => self.wolf_pick[i], Role::Seer => self.seer_pick, Role::Doctor => self.doc_pick, _ => None,
            }).map(|t| self.ps[t].id),
            "wolf_picks": if is(Role::Wolf) {
                json!(self.living(Role::Wolf).filter_map(|w| self.wolf_pick[w].map(|t| [self.ps[w].id, self.ps[t].id])).collect::<Vec<_>>())
            } else { json!([]) },
            "seer_log": if is(Role::Seer) { json!(self.seer_log) } else { json!([]) },
            "killed": self.killed, "attacked": self.attacked,
            "votes": if matches!(self.ph, Ph::Day | Ph::Verdict) {
                json!(self.ps.iter().zip(&self.votes).filter_map(|(p, v)| v.map(|t| json!([p.id, t.map(|t| self.ps[t].id)]))).collect::<Vec<_>>())
            } else { json!([]) },
            "hunter": self.hunter.map(|h| self.ps[h].id), "shot": self.shot, "lynched": self.lynched,
            "kinds": (["wolf", "seer", "doctor", "hunter", "jester", "villager"].iter().map(|k| json!([k, self.roles.iter().filter(|r| r.name() == *k).count()])).filter(|x| x[1] != 0).collect::<Vec<_>>()), "winner": self.winner,
            "left_ms": left(self.until), "total_ms": self.total,
        })
    }

    fn result(&self) -> Option<Value> {
        let w = self.winner?;
        let pts: Vec<i64> = (0..self.ps.len()).map(|i| {
            let won = match self.roles[i] { Role::Wolf => w == "wolves", Role::Jester => w == "jester", _ => w == "village" };
            match (won, self.alive[i] || w == "jester") { (true, true) => 3, (true, false) => 2, _ => 0 }
        }).collect();
        Some(json!({"scores": scores(&self.ps, &pts)}))
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn game(roles: &[Role]) -> Werewolf {
        let ps: Vec<P> = (1..=roles.len() as u32).map(|id| P { id, name: format!("p{id}") }).collect();
        let mut g = Werewolf::new(ps, &json!({}));
        g.roles = roles.to_vec();
        g
    }
    fn lynch(g: &mut Werewolf, t: usize) {
        g.votes = vec![None; g.ps.len()];
        g.set(Ph::Day, 9000);
        for i in 0..g.ps.len() { if g.alive[i] { let v = if i == t { Value::Null } else { json!(g.ps[t].id) }; g.action(g.ps[i].id, false, &json!({"a": "vote", "id": v}), &mut vec![]); } }
        assert!(g.ph == Ph::Verdict && !g.alive[t]);
    }
    const R: [Role; 8] = [Role::Wolf, Role::Wolf, Role::Seer, Role::Doctor, Role::Hunter, Role::Jester, Role::Villager, Role::Villager];

    #[test]
    fn peran_sesuai_jumlah() {
        let count = |n: u32, s: Value, r: Role| { let ps = (1..=n).map(|id| P { id, name: String::new() }).collect(); Werewolf::new(ps, &s).roles.iter().filter(|x| **x == r).count() };
        for (n, h, j) in [(6, 0, 0), (7, 1, 0), (8, 1, 1), (15, 1, 1)] {
            assert_eq!((count(n, json!({}), Role::Hunter), count(n, json!({}), Role::Jester)), (h, j), "{n} pemain");
            assert_eq!(count(n, json!({"extra": "0"}), Role::Hunter), 0);
        }
    }
    #[test]
    fn badut_menang_kalau_diusir() {
        let mut g = game(&R);
        lynch(&mut g, 5);
        g.tick(&mut vec![]);
        assert_eq!(g.winner, Some("jester"));
        let sc = g.result().unwrap()["scores"].clone();
        assert!(sc[5][1] == 3 && (0..8).filter(|&i| i != 5).all(|i| sc[i][1] == 0));
    }
    #[test]
    fn pemburu_menembak() {
        let mut g = game(&R);
        lynch(&mut g, 4);
        g.tick(&mut vec![]);
        assert!(g.ph == Ph::Shoot && g.hunter == Some(4));
        assert!(!g.action(1, false, &json!({"a": "shoot", "id": 3}), &mut vec![]), "hanya pemburu");
        assert!(!g.action(5, false, &json!({"a": "shoot", "id": 5}), &mut vec![]), "sasaran harus hidup");
        assert!(g.action(5, false, &json!({"a": "shoot", "id": 1}), &mut vec![]) && !g.alive[0]);
        g.tick(&mut vec![]);
        assert!(g.ph == Ph::Night && g.day == 2);
        // mati di malam hari, tidak menembak: siang tetap berjalan
        let mut g = game(&R);
        g.die(4);
        g.set(Ph::Dawn, 1);
        g.tick(&mut vec![]); g.tick(&mut vec![]);
        assert!(g.ph == Ph::Shoot && g.shot == Some((5, None)));
        g.tick(&mut vec![]);
        assert!(g.ph == Ph::Day && !g.can_chat(5) && g.can_chat(1));
    }
}
