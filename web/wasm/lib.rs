//! Jembatan tipis ke gundu_fisika.rs dan golf_fisika.rs: satu dunia, satu penyangga angka, satu penyangga teks. Tanpa wasm-bindgen.
#![allow(static_mut_refs)]
#[path = "../../src/games/gundu_fisika.rs"]
#[allow(dead_code)]
mod gundu_fisika;
#[path = "../../src/games/golf_fisika.rs"]
#[allow(dead_code)]
mod golf_fisika;
use golf_fisika::{Lap, Letak, Mods};
use gundu_fisika::{self as fisika, World};
use serde_json::{json, Value};

static mut W: Option<World> = None;
static mut L: Option<Lap> = None;
static mut BUF: Vec<f32> = vec![];
static mut TXT: String = String::new();

fn world() -> &'static mut World { unsafe { W.as_mut().unwrap() } }
fn text(p: *const u8, n: usize) -> serde_json::Value { serde_json::from_slice(unsafe { std::slice::from_raw_parts(p, n) }).unwrap_or_default() }
fn put(s: String) -> usize { unsafe { TXT = s; TXT.len() } }

#[no_mangle] pub extern "C" fn alloc(n: usize) -> *mut u8 { Box::leak(vec![0u8; n].into_boxed_slice()).as_mut_ptr() }
/// # Safety
/// `p` harus berasal dari alloc(n)
#[no_mangle] pub unsafe extern "C" fn free(p: *mut u8, n: usize) { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n))) }
#[no_mangle] pub extern "C" fn txt() -> *const u8 { unsafe { TXT.as_ptr() } }
#[no_mangle] pub extern "C" fn buf() -> *const f32 { unsafe { BUF.as_ptr() } }
/// 0 = berhasil, selain itu panjang pesan galat di txt()
#[no_mangle] pub extern "C" fn mulai(p: *const u8, n: usize, players: usize) -> usize {
    match World::new(&text(p, n), players) { Ok(w) => { unsafe { W = Some(w) }; 0 } Err(e) => put(e) }
}
#[no_mangle] pub extern "C" fn meta() -> usize { put(world().meta().to_string()) }
#[no_mangle] pub extern "C" fn step() { let w = world(); w.ev.clear(); w.step(); }
#[no_mangle] pub extern "C" fn input(i: usize, x: f32, z: f32) { world().balls[i].inp = [x, z]; }
#[no_mangle] pub extern "C" fn save() -> usize { unsafe { world().save(&mut BUF); BUF.len() } }
/// penyangga angka seukuran n untuk diisi sebelum load()
#[no_mangle] pub extern "C" fn room(n: usize) -> *mut f32 { unsafe { BUF.resize(n, 0.0); BUF.as_mut_ptr() } }
#[no_mangle] pub extern "C" fn load() { unsafe { world().load(&BUF); } }
/// 13 angka per benda: posisi, matriks putar (kolom), ada/tidak
#[no_mangle] pub extern "C" fn poses() -> usize {
    unsafe {
        BUF.clear();
        for s in &world().solids {
            BUF.extend([s.p.x, s.p.y, s.p.z]);
            for c in s.r { BUF.extend([c.x, c.y, c.z]); }
            BUF.push(s.on as u8 as f32);
        }
        BUF.len()
    }
}
#[no_mangle] pub extern "C" fn bawah(x: f32, y: f32, z: f32) -> f32 { world().bawah(fisika::v3(x, y, z)) }
/// kejadian langkah terakhir: [jenis, bola, kuat]*
#[no_mangle] pub extern "C" fn events() -> usize {
    unsafe { BUF.clear(); for &(e, i, k) in &world().ev { BUF.extend([e as u8 as f32, i as f32, k]); } BUF.len() }
}
#[no_mangle] pub extern "C" fn uji(p: *const u8, n: usize, players: usize) -> usize { put(fisika::uji(&text(p, n), players).to_string()) }

// ---------- Golf Bersama ----------
fn lap() -> &'static Lap { unsafe { L.as_ref().unwrap() } }
/// lubang golf; dunianya juga dipasang sebagai dunia utama supaya meta(), poses(), dan bawah() bisa dipakai
#[no_mangle] pub extern "C" fn golf_mulai(p: *const u8, n: usize) -> usize {
    match Lap::new(&text(p, n)) { Ok(l) => { unsafe { W = Some(l.w.clone()); L = Some(l) }; 0 } Err(e) => put(e) }
}
/// letakkan benda bergerak menurut jam lubang (detik)
#[no_mangle] pub extern "C" fn golf_jam(t: f32) { world().poses(t, false); }
/// {id, p:[x,y,z], naik, v:[x,y,z], t, magnet, hantu, licin, belok, diam:[[id,x,y,z,naik]]} -> daftar lintasan
#[no_mangle] pub extern "C" fn golf_pukul(p: *const u8, n: usize) -> usize {
    let (o, l) = (text(p, n), lap());
    let v = |a: &Value| fisika::v3(fisika::f(&a[0], 0.0), fisika::f(&a[1], 0.0), fisika::f(&a[2], 0.0));
    let naik = |a: &Value| l.dari_bagian(a.as_u64().map(|x| x as usize));
    let diam: Vec<(usize, Letak)> = o["diam"].as_array().into_iter().flatten().map(|d| (d[0].as_u64().unwrap_or(0) as usize, Letak { p: fisika::v3(fisika::f(&d[1], 0.0), fisika::f(&d[2], 0.0), fisika::f(&d[3], 0.0)), naik: naik(&d[4]) })).collect();
    let r = l.sim(o["id"].as_u64().unwrap_or(0) as usize, Letak { p: v(&o["p"]), naik: naik(&o["naik"]) }, v(&o["v"]), fisika::f(&o["t"], 0.0), Mods { magnet: o["magnet"] == true, hantu: o["hantu"] == true, licin: o["licin"] == true, belok: fisika::f(&o["belok"], 0.0) }, &diam, true);
    put(r.iter().map(|q| q.json(l)).collect::<Value>().to_string())
}
#[no_mangle] pub extern "C" fn golf_uji(p: *const u8, n: usize, rinci: usize) -> usize { put(golf_fisika::uji(&text(p, n), rinci > 0).to_string()) }
#[no_mangle] pub extern "C" fn golf_tetapan() -> usize { put(json!({"r": golf_fisika::RB, "cup": golf_fisika::CUP, "vmax": golf_fisika::VMAX}).to_string()) }
