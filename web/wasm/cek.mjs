// node web/wasm/cek.mjs [--tulis] <peta.json ...> : pilot otomatis menamatkan tiap peta sendirian dan berdua.
// --tulis menyimpan waktunya sebagai "par" (dasar batas waktu di mode waktu).
import { readFileSync, writeFileSync } from 'node:fs'
import { sim } from '../src/games/gunduSim.js'
const tulis = process.argv.includes('--tulis'), rinci = process.argv.includes('--rinci')
const s = await sim(readFileSync(new URL('../src/assets/gundu/gundu.wasm', import.meta.url)))
let gagal = 0
for (const f of process.argv.slice(2).filter((a) => a.endsWith('.json'))) {
  const src = readFileSync(f, 'utf8'), m = JSON.parse(src)
  const t = []
  for (const n of [1, 2]) {
    const t0 = Date.now(), r = s.uji(m, n)
    t.push(r.t)
    if (!r.ok) gagal++
    console.log(`${r.ok ? 'OK   ' : 'GAGAL'} ${m.id} ${n} pemain: ${r.err ?? `${r.t} dtk, pecah ${r.jatuh}`} (${Date.now() - t0} ms)`)
    if (!r.err && (!r.ok || rinci)) console.log('  berhenti di', JSON.stringify(r.akhir), '\n  mati di [pemain, rute, x, y, z]', JSON.stringify(r.mati_di), '\n  langkah [pemain, rute, detik]', JSON.stringify(r.langkah))
  }
  if (tulis && !gagal) writeFileSync(f, src.replace(/"par": *[\d.]+/, `"par": ${Math.ceil(Math.max(...t))}`))
}
process.exit(gagal ? 1 : 0)
