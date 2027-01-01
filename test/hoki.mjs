// node test/hoki.mjs : fisika klien Air Hockey (web/src/games/hokiFisika.js) harus sama dengan servernya (src/games/hoki_fisika.rs, lintasan di hoki.json)
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { GAWANG, GAWANG_LEBAR, RM, pemukul, tick, tuju } from '../web/src/games/hokiFisika.js'
const { sin, cos } = Math, baku = JSON.parse(readFileSync(new URL('hoki.json', import.meta.url)))
let n = 0, maks = 0
baku.forEach((titik, b) => {
  const ks = [{ x: sin(b * 1.7) * 3, z: cos(b * 2.3) * 2, vx: cos(b * 0.9) * 18, vz: sin(b * 1.3) * 22 }]
  if (b % 4 === 3) ks.push({ x: 0.5, z: -1, vx: 5, vz: -9 })
  const ps = [pemukul(0, 6, RM, 0), pemukul(0, -6, 1.2, 1)], g = { lebar: [GAWANG, b % 2 ? GAWANG_LEBAR : GAWANG], tameng: [b % 3 === 0, false], tiup: b === 5 ? 0 : null }
  for (let t = 0; t < 40; t++) {
    tuju(ps[0], sin(t * 0.13 + b) * 3.5, 4.5 + cos(t * 0.17 + b) * 4)
    tuju(ps[1], sin(t * 0.11 - b) * 3.5, -4.5 + cos(t * 0.19 + b) * 4)
    tick(ks, ps, g)
    if (t % 10 === 9) ks.forEach((k, i) => [k.x, k.z, k.vx, k.vz].forEach((v, j) => { const d = Math.abs(v - titik[(t - 9) / 10][i][j]); n++; maks = Math.max(maks, d); assert(d < 0.05, `skenario ${b} tick ${t} keping ${i}: ${v} bukan ${titik[(t - 9) / 10][i][j]}`) }))
  }
})
console.log(`ok hoki: ${n} nilai sama (selisih terbesar ${maks.toFixed(4)})`)
