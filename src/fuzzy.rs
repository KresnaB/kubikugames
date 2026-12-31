//! Toleransi typo untuk jawaban berbatas waktu, tanpa membenarkan jawaban yang salah.

/// huruf kecil, hanya a-z0-9 ("Guinea-Bissau" -> "guineabissau")
pub fn norm(s: &str) -> String {
    s.to_lowercase().chars().filter(|c| c.is_ascii_alphanumeric()).collect()
}

/// Jarak Damerau-Levenshtein (optimal string alignment) pada byte ASCII.
pub fn osa(a: &str, b: &str) -> usize {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    let w = b.len() + 1;
    let mut d = vec![0usize; (a.len() + 1) * w];
    for i in 0..=a.len() { d[i * w] = i; }
    for j in 0..=b.len() { d[j] = j; }
    for i in 1..=a.len() {
        for j in 1..=b.len() {
            let c = (a[i - 1] != b[j - 1]) as usize;
            let mut v = (d[(i - 1) * w + j] + 1).min(d[i * w + j - 1] + 1).min(d[(i - 1) * w + j - 1] + c);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                v = v.min(d[(i - 2) * w + j - 2] + 1);
            }
            d[i * w + j] = v;
        }
    }
    d[a.len() * w + b.len()]
}

/// Biaya kecocokan (lebih kecil lebih baik), None = tidak cocok.
/// 0 exact, 2 = 1 typo, 3 = awalan (malay -> malaysia), 4 = 2 typo.
fn cost(n: &str, a: &str) -> Option<u32> {
    if n == a { return Some(0); }
    let short = n.len().min(a.len());
    let th = match short { 0..=4 => 0, 5..=6 => 1, _ => 2 }; // kata pendek wajib exact (Iran/Irak, Mali/Bali)
    let d = osa(n, a);
    // 2 typo hanya kalau panjangnya hampir sama (malasya->malaysia ok, austria->australia tidak)
    if d <= th && (d < 2 || n.len().abs_diff(a.len()) <= 1) { return Some(d as u32 * 2); }
    if n.len() >= 4 && a.starts_with(n) && n.len() * 10 >= a.len() * 6 { return Some(3); }
    None
}

#[derive(Debug, PartialEq)]
pub enum M { Hit(usize), Used(usize), Miss }

/// `answers[i]` = alias jawaban ke-i (sudah dinormalisasi). `decoys` = jawaban salah yang mirip
/// (mis. Niger utk "negara Afrika berpantai") supaya tidak "dibenarkan" ke Nigeria.
/// Fuzzy hanya diterima jika kandidat terbaik unik & lebih baik dari yang lain.
pub fn find(input: &str, answers: &[Vec<String>], decoys: &[String], used: &[bool]) -> M {
    let n = norm(input);
    if n.len() < 2 { return M::Miss; }
    // (cost, Some(i) jawaban | None decoy)
    let mut c: Vec<(u32, Option<usize>)> = Vec::new();
    for (i, al) in answers.iter().enumerate() {
        if let Some(x) = al.iter().filter_map(|a| cost(&n, a)).min() { c.push((x, Some(i))); }
    }
    for d in decoys {
        if let Some(x) = cost(&n, d) { c.push((x, None)); }
    }
    c.sort_by_key(|x| x.0);
    match c.as_slice() {
        [] => M::Miss,
        [(b, best), rest @ ..] => {
            if rest.first().is_some_and(|(s, _)| s == b) { return M::Miss; } // ambigu
            match best {
                Some(i) if used[*i] => M::Used(*i),
                Some(i) => M::Hit(*i),
                None => M::Miss,
            }
        }
    }
}

#[cfg(test)]
mod t {
    use super::*;
    fn l(v: &[&[&str]]) -> Vec<Vec<String>> { v.iter().map(|a| a.iter().map(|s| norm(s)).collect()).collect() }
    #[test]
    fn adversarial() {
        let ans = l(&[&["Nigeria"], &["Guinea"], &["Guinea-Bissau"], &["Malaysia", "Malay"], &["Australia"], &["Iran"], &["Malawi"]]);
        let dec: Vec<String> = ["Niger", "Mali", "Austria", "Irak", "Bali"].iter().map(|s| norm(s)).collect();
        let u = vec![false; ans.len()];
        let f = |s| find(s, &ans, &dec, &u);
        assert_eq!(f("Nigeria"), M::Hit(0));
        assert_eq!(f("nigeira"), M::Hit(0));
        assert_eq!(f("Niger"), M::Miss);
        assert_eq!(f("guinea"), M::Hit(1));
        assert_eq!(f("guinea bisau"), M::Hit(2));
        assert_eq!(f("malay"), M::Hit(3));
        assert_eq!(f("mayalsia"), M::Hit(3));
        assert_eq!(f("malasya"), M::Hit(3));
        assert_eq!(f("Austria"), M::Miss);
        assert_eq!(f("australi"), M::Hit(4));
        assert_eq!(f("Irak"), M::Miss);
        assert_eq!(f("iran"), M::Hit(5));
        assert_eq!(f("Mali"), M::Miss);
        assert_eq!(f("Bali"), M::Miss);
        assert_eq!(f("malawi"), M::Hit(6));
        assert_eq!(f("xx"), M::Miss);
        let mut u2 = u.clone();
        u2[3] = true;
        assert_eq!(find("malaysia", &ans, &dec, &u2), M::Used(3));
        // tanpa decoy pun kata pendek tidak di-fuzzy
        assert_eq!(find("bali", &l(&[&["Mali"]]), &[], &[false]), M::Miss);
    }
}
