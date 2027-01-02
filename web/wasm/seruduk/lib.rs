//! Jembatan tipis ke seruduk_fisika.rs: satu dunia, satu penyangga angka. Tanpa wasm-bindgen dan tanpa serde.
#![allow(static_mut_refs)]
#[path = "../../../src/games/seruduk_fisika.rs"]
#[allow(dead_code)]
mod seruduk_fisika;
use seruduk_fisika::*;

static mut D: Option<Dunia> = None;
static mut BUF: Vec<f32> = vec![];
fn d() -> &'static mut Dunia { unsafe { D.as_mut().unwrap() } }
fn isi(v: impl IntoIterator<Item = f32>) -> usize { unsafe { BUF.clear(); BUF.extend(v); BUF.len() } }

#[no_mangle] pub extern "C" fn buf() -> *const f32 { unsafe { BUF.as_ptr() } }
#[no_mangle] pub extern "C" fn mulai(arena: usize, benih: u32, n: usize, runtuh: u32) { unsafe { D = Some(Dunia::baru(arena, benih, n, runtuh > 0)) } }
#[no_mangle] pub extern "C" fn tim(i: usize, k: u32) { d().tim[i] = k as u8; }
#[no_mangle] pub extern "C" fn masukan(i: usize, x: f32, z: f32, tombol: u32) { d().masukan(i, x, z, tombol as u8); }
#[no_mangle] pub extern "C" fn langkah() { d().langkah(); }
#[no_mangle] pub extern "C" fn simpan() -> usize { unsafe { d().simpan(&mut BUF); BUF.len() } }
/// penyangga seukuran n untuk diisi sebelum muat()
#[no_mangle] pub extern "C" fn ruang(n: usize) -> *mut f32 { unsafe { BUF.resize(n, 0.0); BUF.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn muat() { unsafe { d().muat(&BUF); } }
/// [x, z, saat jatuh]*
#[no_mangle] pub extern "C" fn ubin() -> usize { isi(d().ubin.iter().flat_map(|u| [u.x, u.z, u.jatuh.min(1e6)])) }
/// kejadian langkah terakhir: [jenis, i, j, kuat]*
#[no_mangle] pub extern "C" fn kejadian() -> usize { isi(d().ev.iter().flat_map(|e| [e.0 as u8 as f32, e.1 as f32, e.2 as f32, e.3])) }
#[no_mangle] pub extern "C" fn sudut() -> f32 { d().sudut() }
#[no_mangle] pub extern "C" fn jari() -> f32 { d().rr }
/// [arah x, arah z, kuat, tanda]
#[no_mangle] pub extern "C" fn angin() -> usize { let a = d().angin(); isi([a.0, a.1, a.2, a.3 as u8 as f32]) }
/// batu yang sudah ditandai dan belum mendarat: [nomor, x, z, sisa detik]*
#[no_mangle] pub extern "C" fn batu() -> usize {
    let w = d();
    isi((0..60).filter_map(|k| w.batu(k).map(|b| (k, b))).filter(|(_, b)| b.2 > w.t && b.2 - w.t < BATU_TANDA).flat_map(|(k, b)| [k as f32, b.0, b.1, b.2 - w.t]))
}
#[no_mangle] pub extern "C" fn aman(x: f32, z: f32, dlm: f32) -> u32 { d().aman(x, z, dlm) as u32 }
/// karakter pemain i, dan angkanya untuk papan pilih: [laju, tenaga, tahan, isi, besar]
#[no_mangle] pub extern "C" fn kar(i: usize, k: u32) { d().kar[i] = k as u8; }
#[no_mangle] pub extern "C" fn sifat_kar(k: u32) -> usize { let s = sifat(k as u8); isi([s.laju, s.tenaga, s.tahan, s.isi, s.besar]) }
/// tiang atau jamur: [x, z, jari-jari, saat jatuh]*
#[no_mangle] pub extern "C" fn rintang() -> usize { isi(d().rintang.iter().flat_map(|r| [r.x, r.z, r.r, r.jatuh.min(1e6)])) }
#[no_mangle] pub extern "C" fn ban(z: f32) -> f32 { d().ban(z) }
/// [miring x, miring z, nomor dentuman atau -1, jari-jari gelombang]
#[no_mangle] pub extern "C" fn suasana() -> usize { let (m, g) = (d().miring(), d().dentum()); isi([m.0, m.1, g.map_or(-1.0, |x| x.0 as f32), g.map_or(0.0, |x| x.1)]) }
