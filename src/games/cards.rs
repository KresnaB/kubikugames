//! Kartu remi standar 52 kartu, dipakai Bohong!, Cangkulan, Texas Hold'em, dan Blackjack.
//! JSON ke klien: {"r": 2..=14, "s": 0..=3} (11 J, 12 Q, 13 K, 14 A; 0 ♠ 1 ♥ 2 ♦ 3 ♣), lihat web/src/lib/PlayCard.svelte.
use serde_json::{json, Value};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct Card {
    pub r: u8,
    pub s: u8,
}

pub const SUITS: [&str; 4] = ["♠", "♥", "♦", "♣"];

pub fn rank_str(r: u8) -> &'static str {
    ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][(r.clamp(2, 14) - 2) as usize]
}

impl Card {
    pub fn new(r: u8, s: u8) -> Self { Card { r, s } }
    pub fn json(self) -> Value { json!({"r": self.r, "s": self.s}) }
    /// mis. "10♥", untuk riwayat
    pub fn label(self) -> String { format!("{}{}", rank_str(self.r), SUITS[self.s as usize]) }
}

/// `n` dek 52 kartu, sudah dikocok
pub fn deck(n: usize) -> Vec<Card> {
    let mut d: Vec<Card> = (0..n).flat_map(|_| (0..4u8).flat_map(|s| (2..=14u8).map(move |r| Card { r, s }))).collect();
    fastrand::shuffle(&mut d);
    d
}

pub fn cards_json(cs: &[Card]) -> Value { json!(cs.iter().map(|c| c.json()).collect::<Vec<_>>()) }

#[cfg(test)]
mod t {
    use super::*;
    #[test]
    fn dek() {
        let d = deck(2);
        assert_eq!(d.len(), 104);
        assert_eq!(d.iter().filter(|c| **c == Card::new(14, 0)).count(), 2);
        assert_eq!(Card::new(10, 1).label(), "10♥");
        assert_eq!(Card::new(14, 3).json(), json!({"r": 14, "s": 3}));
    }
}
