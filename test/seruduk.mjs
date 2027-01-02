// node test/seruduk.mjs : peredam jaringan Seruduk! (web/src/games/serudukSim.js) melawan server tiruan yang memakai wasm yang sama.
// Gerakan sendiri harus terasa langsung, tidak meloncat, dan berakhir di tempat yang sama dengan server walau jaringannya lambat dan tersendat.
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { ANGKA, KEPALA, SerudukSim, TICK, muatFisika } from '../web/src/games/serudukSim.js'
const wasm = readFileSync(new URL('../web/src/assets/seruduk/seruduk.wasm', import.meta.url))
const KAR = { 0: 11, 1: 14, 6: 8, 7: 5, 8: 10, 9: 12, 10: 9, 11: 4 } // hewan dengan keahlian berbeda di tiap arena
const bulat = (s) => Array.from(s, (v) => Math.round(v * 1000) / 1000)
for (const [nama, lambat, goyah] of [['lokal', 2, 0], ['wifi', 30, 12], ['internet', 70, 30], ['buruk', 130, 70]]) for (const arena of [0, 1, 3, 6, 7, 8, 9, 10, 11]) {
  const server = await muatFisika(wasm), fis = await muatFisika(wasm), v = { ronde: 1, benih: 99, no_arena: arena, mode: 'akhir', phase: 'main', players: [{ id: 1, team: 0, kar: KAR[arena] ?? 0 }, { id: 2, team: 1, kar: 1 }, { id: 3, team: 2, kar: 7 }] }
  let bibit = 7; const acak = () => (bibit = (bibit * 16807) % 2147483647) / 2147483647
  let t = 0, ack = 0, akhir = [0, 0, 0], efek = 0, loncat = 0, tunda = 0
  const keServer = [], keKlien = [], antre = [], kirim = (q, isi) => { const s = Math.max(t + lambat + acak() * goyah, q.at(-1)?.[0] ?? 0); q.push([s, isi]) } // TCP: tidak saling menyalip
  const sim = new SerudukSim(fis, { kirim: (n, p) => kirim(keServer, [n, p.slice()]), efek: () => efek++ })
  sim.set(v, 1); server.mulai(arena, 99, 3, true); v.players.forEach((p, i) => server.kar(i, p.kar))
  const masuk = (d) => { const a = d * 1.9; return d > 9 ? { x: 0, z: 0, b: 0 } : { x: Math.cos(a) * 0.8, z: Math.sin(a) * 0.8, b: d % 2.5 > 1.9 ? 1 : 0 } }
  let px = sim.b[0].px, pz = sim.b[0].pz, mulaiGerak = null
  for (let f = 0; f < 60 * 10.5; f++) {
    t += TICK * 1000
    while (keServer[0]?.[0] <= t) { const [, [n, p]] = keServer.shift(); for (let k = 0; k < p.length; k += 3) antre.push([n + k / 3, p[k], p[k + 1], p[k + 2]]) }
    if (antre.length) { const a = antre.shift(); ack = a[0]; akhir = a.slice(1) }
    server.masukan(0, ...akhir)
    for (const i of [1, 2]) server.masukan(i, Math.sin(f * 0.02 * i), Math.cos(f * 0.017 * i), f % (90 * i) > 60 ? 1 : 0)
    server.langkah(); for (let e = server.kejadian().slice(), o = 0; o < e.length; o += 4) kirim(keKlien, { r: 1, s: [], a: [], e: [[...e.slice(o, o + 4), 0, 0]] })
    if (f % 2) kirim(keKlien, { r: 1, s: bulat(server.simpan()), a: [ack, 0, 0] })
    while (keKlien[0]?.[0] <= t) sim.snap(keKlien.shift()[1], t)
    sim.masuk = masuk(f / 60); sim.frame(TICK + 1e-6, t)
    const b = sim.b[0], d = Math.hypot(b.px - px, b.pz - pz); px = b.px; pz = b.pz
    if (mulaiGerak === null && Math.hypot(b.vx, b.vz) > 0.1) mulaiGerak = f
    if (b.mode < 5) loncat = Math.max(loncat, d)
    const s = server.simpan(); tunda = Math.max(tunda, Math.hypot(b.px - s[KEPALA], b.pz - s[KEPALA + 2]))
  }
  const s = server.simpan(), b = sim.b[0], beda = Math.hypot(b.px - s[KEPALA], b.pz - s[KEPALA + 2])
  assert(mulaiGerak <= 3, `${nama}: gerak baru terasa setelah ${mulaiGerak} bingkai`)
  assert(loncat < 0.62, `${nama} arena ${arena}: meloncat ${loncat.toFixed(2)}`)
  // layar sendiri lebih dulu beberapa tick daripada server, jadi di lantai yang bergerak selisihnya sebesar gerakan selama perjalanan kiriman
  assert(beda < 0.25 + Math.hypot(b.vx, b.vz) * (2 * lambat + 2 * goyah + 50) / 1000 || s[KEPALA + 8] >= 5, `${nama} arena ${arena}: berakhir ${beda.toFixed(2)} dari server`)
  assert(s.length === KEPALA + 3 * ANGKA && efek > 3)
  console.log(`ok seruduk ${nama} arena ${arena}: gerak di bingkai ${mulaiGerak}, lompatan terbesar ${loncat.toFixed(2)}, akhirnya selisih ${beda.toFixed(3)}, ${efek} efek`)
}
