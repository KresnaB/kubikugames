// node web/wasm/golf.mjs [--tulis] [--rinci] <lubang.json ...> : periksa lubang Golf Bersama: bisa ditamatkan, tidak gampang, bolanya selalu berhenti.
// --tulis menyimpan par hasil pemeriksaan ke berkasnya; --rinci mencetak jejak pukulan [akhir, posisi, sudut, tenaga].
import { readFileSync, writeFileSync } from 'node:fs'
import { sim } from '../src/games/gunduSim.js'
const tulis = process.argv.includes('--tulis'), rinci = process.argv.includes('--rinci')
const s = await sim(readFileSync(new URL('../src/assets/gundu/gundu.wasm', import.meta.url)))
let gagal = 0
for (const f of process.argv.slice(2).filter((a) => a.endsWith('.json'))) {
  const src = readFileSync(f, 'utf8'), t0 = Date.now()
  let m, r
  try { m = JSON.parse(src); r = s.ujiGolf(m, rinci) } catch (e) { gagal++; console.log(`GAGAL ${f}: ${e.message}`); continue }
  if (!r.ok) gagal++
  console.log(`${r.ok ? 'OK   ' : 'GAGAL'} ${m.id}: ${r.err ?? `par ${r.par} | sempurna ${r.terbaik}, mahir ${r.mahir}, biasa ${r.biasa} (${r.gagal}/6 gagal) | keluar ${r.keluar}x | ace ${r.ace} ${JSON.stringify(r.ace_di ?? '')} | rute ${r.panjang} | terlama ${r.lama} dtk${r.salah.length ? ' | ' + r.salah.join('; ') : ''}`} (${Date.now() - t0} ms)`)
  if (rinci && !r.err) console.log('  sempurna', JSON.stringify(r.jejak_sempurna), '\n  mahir', JSON.stringify(r.jejak_mahir))
  if (tulis && r.ok) writeFileSync(f, src.replace(/"par": *\d+/, `"par": ${r.par}`))
}
process.exit(gagal ? 1 : 0)
