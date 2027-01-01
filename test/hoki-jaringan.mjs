// node test/hoki-jaringan.mjs [profil] [detik] [port] [jumlah pemain, sisanya bot] : Air Hockey lewat jaringan buruk tiruan (butuh target/debug/kubiku-games).
// Dua pemain tiruan bermain memakai hokiSim.js; yang dinilai adalah keping yang TERLIHAT di layar mereka: tidak boleh meloncat.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { HokiSim } from '../web/src/games/hokiSim.js'
const [, , profil = 'wifi', detik = 20, port = 4200, orang = 2] = process.argv, R = fileURLToPath(new URL('..', import.meta.url))
const JAR = { bagus: [2, 1, 0, 0], wifi: [4, 5, 0.9, 90], internet: [30, 8, 0.4, 120], buruk: [45, 20, 1, 160] }[profil] // jeda dasar, goyangan rata-rata (ms), macet per detik, lama macet (ms)
const dir = mkdtempSync(`${tmpdir()}/hoki-`), srv = spawn(`${R}target/debug/kubiku-games`, [], { cwd: R, env: { ...process.env, ADDR: `127.0.0.1:${port}`, DB_PATH: `${dir}/a.db` }, stdio: 'ignore' })
process.on('exit', () => { srv.kill(); rmSync(dir, { recursive: true, force: true }) })
const tidur = (ms) => new Promise((r) => setTimeout(r, ms)), base = `127.0.0.1:${port}`
setTimeout(() => { console.error('kehabisan waktu'); process.exit(1) }, detik * 1000 + 20000)
for (let i = 0; i < 80; i++) { try { await fetch(`http://${base}/`); break } catch { await tidur(50) } }
const { code } = await (await fetch(`http://${base}/api/party`, { method: 'POST' })).json()
// urut seperti TCP: yang macet menahan semua di belakangnya
function pipa(f) { const A = []; let akhir = 0, macet = 0, cek = performance.now(); return (x) => { const t = performance.now(); if (Math.random() < JAR[2] * (t - cek) / 1000) macet = t + JAR[3] * (0.5 + Math.random()); cek = t; akhir = Math.max(akhir, macet, t + JAR[0] - JAR[1] * Math.log(1 - Math.random())); A.push(x); setTimeout(() => f(A.shift()), akhir - t) } }
const ps = ['A', 'B'].map((nama) => {
  const ws = new WebSocket(`ws://${base}/ws/${code}?token=${crypto.randomUUID()}&name=${nama}&avatar=x`), c = { st: null, T: [0, 6.5], seg: null, lalu: null, kirim: (o) => ws.send(JSON.stringify(o)) }
  const naik = pipa((s) => ws.readyState === 1 && ws.send(s)), turun = pipa((d) => { const e = JSON.parse(d); if (e.t === 'state') { c.st = e; if (e.view) { c.sim.set(e.view, e.me); if (e.view.phase !== 'main') c.lalu = null } } else if (e.k === 'h') c.sim.snap(e, performance.now()) })
  c.sim = new HokiSim({ kirim: (n, p, k) => naik(JSON.stringify({ t: 'act', a: 'g', n, p, ...(k && { k }) })) }); ws.onmessage = (m) => turun(m.data)
  return c
})
while (!ps.every((c) => c.st?.players.length === 2)) await tidur(20)
await tidur(300); if (ps[0].st.host !== ps[0].st.me) ps.reverse()
ps[0].kirim({ t: 'pick', game: 'hoki' }); ps[0].kirim({ t: 'settings', s: { target: 15, menit: 0, kejutan: '0' } }); if (orang > 2) ps[0].kirim({ t: 'bots', on: true, total: +orang, level: 2 })
await tidur(500); ps[1].kirim({ t: 'ready', on: true }); await tidur(400); ps[0].kirim({ t: 'start' })
while (!ps.every((c) => c.st.view?.phase === 'main')) await tidur(10)
const u = { bingkai: 0, loncat: 0, teleport: 0, hantu: 0 }, t0 = performance.now(); let l = t0
while (performance.now() - t0 < detik * 1000) {
  const t = performance.now(), dt = (t - l) / 1000, f = dt * 60; l = t
  for (const [i, c] of ps.entries()) {
    const s = c.sim; s.frame(t, dt); const aku = s.aku, k = s.keping[0], a = s.sisi ? -1 : 1; if (!aku) continue
    // berjaga, lalu mendekat dari belakang keping dan memukul, seperti orang yang bereaksi terhadap layarnya
    const kz = k.ada ? k.z * a : -3, kx = k.ada ? k.x * a : 0; let T = [kx * 0.45, 7], v = 16
    if (kz > 0.4) { if (aku.z * a > kz + 0.4) { T = [kx + Math.sin(t / 480 + i) * 0.35, kz - 0.8]; v = 26 } else { T = [kx + (kx > 0 ? -2 : 2), kz + 2]; v = 24 } }
    const dx = T[0] - c.T[0], dz = T[1] - c.T[1], m = Math.min(1, (v * dt) / (Math.hypot(dx, dz) || 1)); c.T = [c.T[0] + dx * m, c.T[1] + dz * m]; s.mau = [c.T[0] * a, c.T[1] * a]
    if (!k.ada || c.st.view.phase !== 'main' || k.seg !== c.seg) { c.seg = k.seg; c.lalu = null; continue }
    const q = c.lalu, n = { x: k.x, z: k.z }; c.lalu = n; u.bingkai++; if (!q) continue
    const gerak = Math.hypot(k.x - q.x, k.z - q.z); if (gerak > 0.95 * f) u.loncat++; if (gerak > 2 * f) u.teleport++
    n.v = [(k.x - q.x) / dt, (k.z - q.z) / dt]
    // berbelok tajam jauh dari dinding dan pemukul mana pun
    if (q.v && Math.hypot(...q.v) > 5 && Math.hypot(...n.v) > 3 && (q.v[0] * n.v[0] + q.v[1] * n.v[1]) / Math.hypot(...q.v) / Math.hypot(...n.v) < 0.7 && Math.abs(k.x) < 3.9 && Math.abs(k.z) < 7.9 && [...s.ms.values()].every((m) => Math.hypot(m.x - k.x, m.z - k.z) > m.r + 1.2)) u.hantu++
  }
  await tidur(Math.max(0, 1000 / 60 - (performance.now() - t)))
}
const mnt = u.bingkai / 3600, per = (x) => +(x / mnt).toFixed(1)
console.log(`${profil}, ${orang} pemain: per menit ${per(u.loncat)} loncatan kecil, ${u.teleport} teleport, ${per(u.hantu)} belokan tanpa sebab (${mnt.toFixed(1)} menit)`)
assert.equal(u.teleport, 0, 'keping tidak boleh teleport')
if (profil === 'wifi' || profil === 'bagus') assert(per(u.loncat) <= 12 && per(u.hantu) <= 20, 'terlalu banyak loncatan')
process.exit()
