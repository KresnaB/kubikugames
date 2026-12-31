// node web/wasm/lontar.mjs <id lubang ...>: seberapa sering bola selamat setelah masuk meriam atau menginjak pegas.
// golf.mjs tidak melihat ini: bot menghindari jalan yang selalu membuang bola, jadi lubangnya tetap OK. BURUK = di bawah 35%.
import { readFileSync } from 'node:fs'
import { sim } from '../src/games/gunduSim.js'
const D = new URL('../../src/games/golf_peta/', import.meta.url)
const s = await sim(readFileSync(new URL('../src/assets/gundu/gundu.wasm', import.meta.url)))
for (const f of process.argv.slice(2)) {
  const m = JSON.parse(readFileSync(new URL(f + '.json', D), 'utf8')), L = m.isi.filter((o) => (o.k === 'meriam' || o.k === 'pegas') && o.p); if (!L.length) continue
  s.golf(m)
  L.forEach((o, n) => {
    const p = o.p, R = {}, A = {}; let N = 0, ok = 0
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + .1, x = p[0] - Math.cos(a) * 1.9, z = p[2] - Math.sin(a) * 1.9, y = s.bawah(x, p[1] + 1, z); if (y < p[1] - 0.6) continue
      for (const v of [6, 10, 14]) for (let t = 1; t < 25; t += .473) { const r = s.pukul({ id: 0, p: [x, y + 0.32, z], naik: null, v: [Math.cos(a) * v, 0, Math.sin(a) * v], t })[0]; if (!r.ev?.some((e) => e[1] === (o.k === 'pegas' ? 2 : 6))) continue; N++; R[r.akhir] = (R[r.akhir] ?? 0) + 1
        if (r.akhir === 'stop' || r.akhir === 'masuk') { ok++; const q = r.p.map((c) => Math.round(c / 4) * 4).join(','); A[q] = (A[q] ?? 0) + 1 } } }
    ok /= N; console.log(!N ? 'KOSONG' : ok < 0.35 ? 'BURUK ' : 'ok    ', m.id, o.k, n, N, ok.toFixed(2), JSON.stringify(R), Object.entries(A).sort((x, y) => y[1] - x[1]).slice(0, 4).map((e) => e.join('x')).join(' '))
  })
}
