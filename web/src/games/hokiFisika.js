// Cermin `src/games/hoki_fisika.rs` (ubah keduanya bersamaan): klien menjalankannya untuk menebak keping sampai kabar server berikutnya tiba,
// supaya pukulan terasa langsung. Server tetap yang menentukan. Kesamaannya diperiksa `test/hoki.mjs`.
export const W = 5, L = 9, R = 0.5, RM = 0.85, SUDUT = 1.4, GAWANG = 1.9, GAWANG_LEBAR = 2.9, TICK = 1 / 60, MAKS = 25, MAKS_PEMUKUL = 55
const SUB = 4, LICIN = 0.22, PANTUL = 0.92, PANTUL_PEMUKUL = 0.72, LUNAK = 13, ANGIN = 9, TUMBUH = 0.03
export const arah = (sisi) => (sisi === 0 ? 1 : -1)
const jepit = (v, a, b) => Math.min(b, Math.max(a, v))

export const pemukul = (x, z, r, sisi) => ({ x, z, vx: 0, vz: 0, r, rt: r, sisi, dx: 0, dz: 0 })
export function batasi(x, z, r, sisi) { const s = arah(sisi); return [jepit(x, -W + r, W - r), jepit(z * s, r, L - r) * s] }
export function tuju(p, tx, tz) {
  const [x, z] = batasi(tx, tz, p.r, p.sisi)
  let dx = x - p.x, dz = z - p.z
  const d = Math.hypot(dx, dz), m = MAKS_PEMUKUL * TICK
  if (d > m) { dx *= m / d; dz *= m / d }
  p.dx = dx; p.dz = dz
  p.vx = p.vx * 0.35 + (dx / TICK) * 0.65; p.vz = p.vz * 0.35 + (dz / TICK) * 0.65
}
export function diam(p) { p.vx *= 0.35; p.vz *= 0.35 }

function pantul(k, nx, nz, e) {
  const v = k.vx * nx + k.vz * nz
  if (v < 0) { k.vx -= (1 + e) * v * nx; k.vz -= (1 + e) * v * nz }
  return Math.max(0, -v)
}
function batas(k) { const v = Math.hypot(k.vx, k.vz); if (v > MAKS) { k.vx *= MAKS / v; k.vz *= MAKS / v } }

function langkah(k, ps, g, kena) {
  const dt = TICK / SUB, f = 1 - LICIN * dt
  k.vx *= f; k.vz *= f; k.x += k.vx * dt; k.z += k.vz * dt
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]; if (g.tiup === p.sisi) continue
    const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz), rr = R + p.r
    if (d >= rr) continue
    const nx = d > 1e-4 ? dx / d : 0, nz = d > 1e-4 ? dz / d : -arah(p.sisi)
    k.x = p.x + nx * rr; k.z = p.z + nz * rr
    k.vx -= p.vx; k.vz -= p.vz
    const kuat = pantul(k, nx, nz, PANTUL_PEMUKUL)
    k.vx += p.vx; k.vz += p.vz
    const v = Math.hypot(k.vx, k.vz)
    if (kuat > 0 && v > LUNAK) { const f = (LUNAK + (v - LUNAK) * 0.4) / v; k.vx *= f; k.vz *= f }
    if (kuat > 0.3) kena?.('pemukul', i, kuat, k)
  }
  dinding(k, g, kena)
  // terjepit di antara pemukul dan dinding: pemukulnya yang tertahan, kepingnya diperas perlahan ke samping (tidak meloncat)
  for (const p of ps) {
    if (g.tiup === p.sisi) continue
    const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz), rr = R + p.r
    if (d >= rr - 0.001 || d < 1e-4) continue
    ;[p.x, p.z] = batasi(k.x - (dx / d) * rr, k.z - (dz / d) * rr, p.r, p.sisi)
    if (Math.abs(k.x) > W - R - 0.05) k.vz += dz >= 0 ? 0.7 : -0.7; else k.vx += dx >= 0 ? 0.7 : -0.7
  }
  batas(k)
}

function dinding(k, g, kena) {
  let kuat = 0
  const sz = k.z >= 0 ? 1 : -1, sx = k.x >= 0 ? 1 : -1, sisi = k.z >= 0 ? 0 : 1, ax = Math.abs(k.x), az = Math.abs(k.z)
  if (ax > W - SUDUT && az > L - SUDUT) {
    const dx = ax - (W - SUDUT), dz = az - (L - SUDUT), d = Math.hypot(dx, dz)
    if (d > SUDUT - R) {
      const nx = (-dx / d) * sx, nz = (-dz / d) * sz
      k.x = (W - SUDUT + (dx / d) * (SUDUT - R)) * sx; k.z = (L - SUDUT + (dz / d) * (SUDUT - R)) * sz
      kuat = pantul(k, nx, nz, PANTUL)
    }
  } else {
    if (ax > W - R) { k.x = (W - R) * sx; kuat = pantul(k, -sx, 0, PANTUL) }
    if (az > L - R) {
      const b = g.lebar[sisi]
      if (ax >= b) { k.z = (L - R) * sz; kuat = Math.max(kuat, pantul(k, 0, -sz, PANTUL)) }
      else if (g.tameng[sisi]) { k.z = (L - R) * sz; if (pantul(k, 0, -sz, PANTUL) > 0) kena?.('tameng', sisi, 1, k) }
      else if (az > L) { if (ax > b - R) { k.x = (b - R) * sx; kuat = pantul(k, -sx, 0, 0.5) } if (az > L + R) kena?.('gol', sisi, 1, k) }
      else {
        const dx = k.x - b * sx, dz = k.z - L * sz, d = Math.hypot(dx, dz)
        if (d < R && d > 1e-4) { const nx = dx / d, nz = dz / d; k.x = b * sx + nx * R; k.z = L * sz + nz * R; kuat = pantul(k, nx, nz, PANTUL) }
      }
    }
  }
  if (kuat > 0.8) kena?.('dinding', 0, kuat, k)
}

/** satu tick (1/60 detik); kena(jenis, nomor, kuat, keping) dipanggil untuk tiap benturan */
export function tick(ks, ps, g, kena) {
  for (const p of ps) p.r += jepit(p.rt - p.r, -TUMBUH, TUMBUH)
  if (g.tiup != null) for (const k of ks) { k.vx *= 0.94; k.vz += (-arah(g.tiup) * ANGIN - k.vz) * 0.12 }
  for (let s = 0; s < SUB; s++) {
    for (const p of ps) { p.x += p.dx / SUB; p.z += p.dz / SUB }
    for (const k of ks) langkah(k, ps, g, kena)
    if (ks.length === 2) {
      const [a, b] = ks, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
      if (d < 2 * R && d > 1e-4) {
        const nx = dx / d, nz = dz / d, q = R - d / 2
        a.x -= nx * q; a.z -= nz * q; b.x += nx * q; b.z += nz * q
        const v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz
        if (v < 0) { a.vx += v * nx; a.vz += v * nz; b.vx -= v * nx; b.vz -= v * nz; batas(a); batas(b) }
      }
    }
  }
  for (const p of ps) p.dx = p.dz = 0
}
