// node web/wasm/build.mjs : rakit gundu.wasm dari src/games/gundu_fisika.rs + golf_fisika.rs (butuh rustup target add wasm32-unknown-unknown).
// Hasilnya disimpan di repo karena tahap web di Dockerfile tidak punya Rust; test/audio.mjs memeriksa sidiknya.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
export const sidik = () => createHash('sha256').update(['../../src/games/gundu_fisika.rs', '../../src/games/golf_fisika.rs', 'lib.rs', 'Cargo.toml'].map((p) => readFileSync(here(p), 'utf8').replaceAll('\r', '')).join('\0')).digest('hex').slice(0, 16)
export const tersimpan = () => readFileSync(here('../src/assets/gundu/gundu.sidik'), 'utf8').trim()
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.env.WASM_TARGET_DIR ?? join(tmpdir(), 'gundu-wasm')
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('CARGO_PROFILE')))
  execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', here('Cargo.toml')], { stdio: 'inherit', env: { ...env, CARGO_TARGET_DIR: target } })
  copyFileSync(join(target, 'wasm32-unknown-unknown/release/gundu.wasm'), here('../src/assets/gundu/gundu.wasm'))
  writeFileSync(here('../src/assets/gundu/gundu.sidik'), sidik() + '\n')
}
