//! Jembatan tipis ke tarkam_fisika.rs: satu laga, satu penyangga angka. Tanpa wasm-bindgen dan tanpa serde.
#![allow(static_mut_refs)]
#[path = "../../../src/games/tarkam_fisika.rs"]
#[allow(dead_code)]
mod tarkam_fisika;
use tarkam_fisika::*;

static mut D: Option<Laga> = None;
static mut BUF: Vec<f32> = vec![];
fn d() -> &'static mut Laga { unsafe { D.as_mut().unwrap() } }
fn isi(v: impl IntoIterator<Item = f32>) -> usize { unsafe { BUF.clear(); BUF.extend(v); BUF.len() } }

#[no_mangle] pub extern "C" fn buf() -> *const f32 { unsafe { BUF.as_ptr() } }
/// tim: bit ke-s = tim pengendali s (sebanyak n orang); aturan: bit 0 harus ada pemenang, bit 1 pakai wasit
#[no_mangle] pub extern "C" fn mulai(lap: usize, per: usize, benih: u32, paruh: f32, ka: usize, kb: usize, la: u32, lb: u32, n: usize, tim: u32, aturan: u32) {
    let orang: Vec<u8> = (0..n).map(|s| (tim >> s & 1) as u8).collect();
    unsafe { D = Some(Laga::baru(lap, per, benih, paruh, [klub(ka), klub(kb)], [la as u8, lb as u8], &orang, aturan & 1 > 0, aturan & 2 > 0)) }
}
#[no_mangle] pub extern "C" fn masukan(s: usize, x: f32, z: f32, b: u32) { d().masukan(s, x, z, b as u8); }
#[no_mangle] pub extern "C" fn langkah() { d().langkah(); }
#[no_mangle] pub extern "C" fn simpan() -> usize { unsafe { d().simpan(&mut BUF); BUF.len() } }
/// penyangga seukuran n untuk diisi sebelum muat()
#[no_mangle] pub extern "C" fn ruang(n: usize) -> *mut f32 { unsafe { BUF.resize(n, 0.0); BUF.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn muat() { unsafe { d().muat(&BUF); } }
/// kejadian langkah terakhir: [jenis, i, j, kuat]*
#[no_mangle] pub extern "C" fn kejadian() -> usize { isi(d().ev.iter().flat_map(|e| [e.0 as u8 as f32, e.1 as f32, e.2 as f32, e.3])) }
/// [setengah panjang, setengah lebar, setengah lebar gawang, tinggi gawang, dalam kotak, setengah lebar kotak]
#[no_mangle] pub extern "C" fn ukuran_lapangan(per: usize) -> usize { let u = ukuran(per); isi([u.hp, u.hl, u.gw, u.gh, u.kd, u.kl]) }
#[no_mangle] pub extern "C" fn sifat_klub(k: usize) -> usize { let s = klub(k); isi([s.laju, s.tendang, s.oper, s.tahan]) }
#[no_mangle] pub extern "C" fn jumlah_klub() -> usize { KLUB.len() }
/// kubangan: [x, z, jari-jari]* dalam bagian setengah ukuran lapangan
#[no_mangle] pub extern "C" fn kubangan() -> usize { isi(KUBANGAN.iter().flat_map(|k| [k.0, k.1, k.2])) }
