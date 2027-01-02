// node web/wasm/build.mjs [gundu|seruduk|tarkam] : rakit gundu.wasm (gundu_fisika.rs + golf_fisika.rs) seruduk.wasm (seruduk_fisika.rs), dan tarkam.wasm (tarkam_fisika.rs); butuh rustup target add wasm32-unknown-unknown.
// Hasilnya disimpan di repo karena tahap web di Dockerfile tidak punya Rust; test/audio.mjs memeriksa sidiknya.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
// nama: [folder crate, sumber yang menentukan hasilnya]
export const CRATE = {
  gundu: ['.', ['../../src/games/gundu_fisika.rs', '../../src/games/golf_fisika.rs', 'lib.rs', 'Cargo.toml']],
  seruduk: ['seruduk', ['../../src/games/seruduk_fisika.rs', 'seruduk/lib.rs', 'seruduk/Cargo.toml']],
  tarkam: ['tarkam', ['../../src/games/tarkam_fisika.rs', 'tarkam/lib.rs', 'tarkam/Cargo.toml']],
}
export const sidik = (k = 'gundu') => createHash('sha256').update(CRATE[k][1].map((p) => readFileSync(here(p), 'utf8').replaceAll('\r', '')).join('\0')).digest('hex').slice(0, 16)
export const tersimpan = (k = 'gundu') => readFileSync(here(`../src/assets/${k}/${k}.sidik`), 'utf8').trim()
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.env.WASM_TARGET_DIR ?? join(tmpdir(), 'gundu-wasm')
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('CARGO_PROFILE')))
  for (const k of process.argv[2] ? [process.argv[2]] : Object.keys(CRATE)) {
    execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', here(`${CRATE[k][0]}/Cargo.toml`)], { stdio: 'inherit', env: { ...env, CARGO_TARGET_DIR: target } })
    copyFileSync(join(target, `wasm32-unknown-unknown/release/${k}.wasm`), here(`../src/assets/${k}/${k}.wasm`))
    writeFileSync(here(`../src/assets/${k}/${k}.sidik`), sidik(k) + '\n')
  }
}
