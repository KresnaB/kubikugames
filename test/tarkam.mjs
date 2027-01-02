// node test/tarkam.mjs : peredam jaringan Tarkam (web/src/games/tarkamSim.js) melawan server tiruan yang memakai wasm yang sama.
// Lari sendiri harus terasa langsung, pemain dan bola tidak meloncat, dan semuanya berakhir di tempat yang sama dengan server.
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { ANGKA, EV, GOL, JEDA, KENDALI, KEPALA, TICK, TarkamSim, muatFisika } from '../web/src/games/tarkamSim.js'
const wasm = readFileSync(new URL('../web/src/assets/tarkam/tarkam.wasm', import.meta.url))
for (const [nama, lambat, goyah] of [['lokal', 2, 0], ['wifi', 30, 12], ['internet', 70, 30], ['buruk', 130, 70]]) for (const [per, lap] of [[5, 4], [7, 0], [11, 3]]) for (const nonton of [false, true]) {
  const server = await muatFisika(wasm), fis = await muatFisika(wasm)
  const v = { ronde: 0, per, lap, paruh: 60, wajib: true, wasit: true, tonton: 0, peserta: [{ klub: 1 }, { klub: 9 }], laga: [{ a: 0, b: 1, benih: 77, level: [1, 1], orang: [[1, 0], [2, 1]] }] }
  let bibit = 7; const acak = () => (bibit = (bibit * 16807) % 2147483647) / 2147483647
  let t = 0, ack = 0, akhir = [0, 0, 0], loncat = 0, loncatBola = 0, lain = 0, jumlah = 0, selisih = 0
  const keServer = [], keKlien = [], antre = [], efek = {}, kirim = (q, isi) => { const s = Math.max(t + lambat + acak() * goyah, q.at(-1)?.[0] ?? 0); q.push([s, isi]) } // TCP: tidak saling menyalip
  const sim = new TarkamSim(fis, { kirim: (n, p) => kirim(keServer, [n, p.slice()]), efek: (k) => (efek[k] = (efek[k] ?? 0) + 1) })
  sim.set(v, nonton ? 9 : 1); server.mulai({ lap, per, benih: 77, paruh: 60, klub: [1, 9], level: [1, 1], tim: [0, 1], wajib: true, wasit: true })
  let lama = null, kend = -1, kejadian = [], fase = 0, mulaiGerak = null, tekan = 0
  for (let f = 0; f < 60 * 45; f++) {
    t += TICK * 1000
    while (keServer[0]?.[0] <= t) { const [, [n, p]] = keServer.shift(); for (let k = 0; k < p.length; k += 3) antre.push([n + k / 3, p[k], p[k + 1], p[k + 2]]) }
    if (antre.length) { const a = antre.shift(); ack = a[0]; akhir = a.slice(1) }
    server.masukan(0, ...akhir); server.masukan(1, Math.sin(f * 0.013), Math.cos(f * 0.009), f % 140 > 125 ? 2 : f % 300 > 280 ? 4 : 1)
    server.langkah(); const e = server.kejadian().slice(); for (let o = 0; o < e.length; o += 4) if (!(EV[e[o]] === 'sentuh' && e[o + 2] === 1)) kejadian.push([e[o], e[o + 1], e[o + 2], Math.round(e[o + 3] * 100)])
    if (f % 3 === 2) { kirim(keKlien, { r: 0, m: 0, s: Array.from(server.simpan()), a: [ack, 0], e: kejadian }); kejadian = [] }
    while (keKlien[0]?.[0] <= t) sim.snap(keKlien.shift()[1], t)
    // lari berputar, sesekali mengoper atau menembak
    const d = f / 60; if (sim.fase === 2 && mulaiGerak === null && !tekan) tekan = f
    sim.masuk = { x: Math.cos(d * 0.9), z: Math.sin(d * 0.9), b: d % 3 > 2.7 ? 2 : d % 7 > 6.6 ? 4 : d % 5 > 3 ? 1 : 0 }
    sim.frame(TICK + 1e-6, t)
    const pindah = fase !== sim.fase && (fase === GOL || fase === JEDA); fase = sim.fase
    const kini = sim.o.map((o) => [o.px, o.pz]), bola = [sim.bola.px, sim.bola.pz], k = sim.k[0].kend
    if (lama && !pindah && f > 30) {
      if (k === kend) { const j = Math.hypot(kini[k][0] - lama.o[k][0], kini[k][1] - lama.o[k][1]); loncat = Math.max(loncat, j) }
      for (let i = 0; i < kini.length; i++) lain = Math.max(lain, Math.hypot(kini[i][0] - lama.o[i][0], kini[i][1] - lama.o[i][1]))
      const b = Math.hypot(bola[0] - lama.b[0], bola[1] - lama.b[1]); if (b > 0.75) jumlah++; loncatBola = Math.max(loncatBola, b)
      if (mulaiGerak === null && tekan && Math.hypot(sim.o[k].vx, sim.o[k].vz) > 0.5) mulaiGerak = f - tekan
    }
    lama = { o: kini, b: bola }; kend = k
    if (f > 600) { const s = server.simpan(); selisih += Math.hypot(sim.o[3].x - s[KEPALA + 3 * ANGKA] / 100, sim.o[3].z - s[KEPALA + 3 * ANGKA + 1] / 100) / 2100 }
  }
  const s = server.simpan(); assert.equal(s.length, KEPALA + per * 2 * ANGKA + 2 * KENDALI); assert.deepEqual(sim.skor.length, 2)
  assert(mulaiGerak <= 6 || nonton, `${nama}: lari baru terasa setelah ${mulaiGerak} bingkai`)
  // lari tercepat 0,13 m per bingkai, bola terkencang 0,6 m; sisanya koreksi yang dilebur
  assert(loncat < (nama === 'buruk' ? 1 : 0.62), `${nama} ${per}: pemain sendiri meloncat ${loncat.toFixed(2)}`)
  assert(jumlah < 30, `${nama} ${per}: bola ${jumlah} kali bergeser lebih dari 0,75 m sebingkai`)
  assert(Math.abs(sim.n - s[0]) < 40 && selisih < 2.2, `${nama} ${per}: rata-rata ${selisih.toFixed(2)} m dari server`)
  assert((efek.tendang >= 3 || nonton) && efek.peluit >= 1, JSON.stringify(efek))
  console.log(`ok tarkam ${nama} ${per} lawan ${per}${nonton ? ' menonton' : ''}: lari di bingkai ${mulaiGerak}, geser terbesar sendiri ${loncat.toFixed(2)} semua ${lain.toFixed(2)} bola ${loncatBola.toFixed(2)} (${jumlah}x), rata-rata ${selisih.toFixed(2)} m, tendangan ${efek.tendang}`)
}
