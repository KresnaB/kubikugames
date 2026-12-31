// Dunia lintasan Kubiku Kart: medan, jalan, pagar, hiasan, rintangan, kotak item, dan langit.
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, toon } from './kartModels.js'
import { THEMES } from './kartThemes.js'
import { bianglala } from './kartProps.js'

const PI = Math.PI, INK = '#1b1430', WHITE = '#fffdf5'
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), MX = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0)
const EDGE = 5.5 // lebar bahu jalan, sama dengan SHOULDER di server
// warna genangan: [lengket, licin]
const GOO = { sirkuit: ['#8a5a34'], pantai: ['#b98343'], jungle: ['#6a5a2c'], dirt: ['#6b3d1e'], desert: ['#dc9c3c'], salju: ['#8fb4d8', '#d8f6ff'], kue: ['#5a2c17'], neon: ['#b3447f'], langit: ['#8f8ab8'] }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
export const wrap = (a) => a - Math.round(a / (PI * 2)) * PI * 2

function canvasTex(w, h, draw, aniso = 4) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  return t
}

const roadTex = (r, aniso, rnd) => canvasTex(512, 512, (g, w, h) => {
  const px = (n, col, a, sw, sh) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.fillRect(rnd() * w, rnd() * h, sw * (0.4 + rnd()), sh * (0.4 + rnd())) } g.globalAlpha = 1 }
  g.fillStyle = r.a
  g.fillRect(0, 0, w, h)
  if (typeof r.style === 'function') r.style(g, w, h, rnd)
  else if (r.style === 'papan') {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? r.a : r.b; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(70,35,10,.45)'; g.fillRect(0, i * 32, w, 3); g.fillStyle = 'rgba(60,30,10,.55)'; for (const x of [40, 256, 472]) g.fillRect(x + (i % 2) * 14, i * 32 + 14, 5, 5) }
    px(160, '#7a4a22', 0.25, 90, 3)
  } else if (r.style === 'batu') {
    g.fillStyle = 'rgba(40,35,25,.38)'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < 8; y++) for (let x = -1; x < 6; x++) { g.fillStyle = rnd() > 0.45 ? r.a : r.b; g.beginPath(); g.roundRect(x * 96 + (y % 2) * 48 + 4, y * 64 + 4, 88, 56, 12); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x * 96 + (y % 2) * 48 + 14, y * 64 + 9, 66, 6) }
    px(70, r.line, 0.5, 26, 12)
  } else {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) { g.fillStyle = r.b; g.globalAlpha = 0.6; g.fillRect(x * 64, y * 64, 64, 64) } // ubin samar: khas Kubiku
    g.globalAlpha = 1
    if (r.style === 'tanah') { px(420, r.line, 0.45, 26, 9); g.fillStyle = r.line; g.globalAlpha = 0.35; for (const x of [120, 178, 330, 388]) g.fillRect(x, 0, 22, h); g.globalAlpha = 1; px(90, '#d99a62', 0.6, 10, 8) }
    if (r.style === 'es') { px(60, '#ffffff', 0.55, 5, 150); px(40, '#6fa6d6', 0.4, 4, 110); px(50, '#ffffff', 0.7, 40, 14) }
    if (r.style === 'cokelat') { g.fillStyle = 'rgba(40,15,5,.35)'; for (let i = 0; i < 8; i++) { g.fillRect(i * 64, 0, 4, h); g.fillRect(0, i * 64, w, 4) } ;['#ff8ac4', '#ffd23d', '#8ed96f', '#ffffff', '#3fd6f2'].forEach((c) => px(26, c, 1.6, 16, 6)) }
    if (r.style === 'aspal') px(500, '#ffffff', 0.09, 6, 6)
  }
  if (r.style !== 'batu' && r.style !== 'tanah' && r.style !== 'es') { g.fillStyle = r.line; for (const y of [30, 286]) { g.beginPath(); g.roundRect(248, y, 16, 150, 8); g.fill() } }
  g.fillStyle = r.style === 'tanah' ? 'rgba(80,45,20,.35)' : r.line
  g.globalAlpha = r.style === 'batu' ? 0.5 : 0.95
  g.fillRect(8, 0, 9, h); g.fillRect(w - 17, 0, 9, h)
  g.globalAlpha = 1
}, aniso)

const stripeTex = ([a, b], aniso) => canvasTex(16, 128, (g) => { g.fillStyle = a; g.fillRect(0, 0, 16, 64); g.fillStyle = b; g.fillRect(0, 64, 16, 64); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, 16, 3); g.fillRect(0, 64, 16, 3) }, aniso)
const patchTex = (aniso, rnd) => canvasTex(256, 256, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = Math.round(236 + rnd() * 19 - ((x + y) % 2) * 9); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 32, y * 32, 32, 32) } }, aniso)
const chevTex = (bg, fg, n = 1) => canvasTex(128, 128, (g) => {
  g.clearRect(0, 0, 128, 128); g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.fillStyle = fg
  for (let i = 0; i < n; i++) { const o = (i * 128) / n, s = 128 / n; g.beginPath(); g.moveTo(8, o + s * 0.95); g.lineTo(64, o + s * 0.45); g.lineTo(120, o + s * 0.95); g.lineTo(120, o + s * 0.55); g.lineTo(64, o + s * 0.05); g.lineTo(8, o + s * 0.55); g.fill() }
})

export class World {
  constructor(track, { low = false, aniso = 4 } = {}) {
    this.track = track
    this.low = low
    this.holes = track.holes ?? []
    const th = (this.th = THEMES[track.id] ?? THEMES.sirkuit)
    this.rnd = rng(track.id.length * 977 + track.id.charCodeAt(0) * 31)
    this.group = new THREE.Group()
    this.time = { value: 0 }
    const n = (this.n = track.pts.length)
    this.pts = track.pts.map(([x, y, z, hw]) => ({ x, y, z, hw }))
    let len = 0
    this.pts.forEach((p, i) => {
      const a = this.pts[(i + n - 1) % n], b = this.pts[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z)
      p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.rx = -p.tz; p.rz = p.tx
      p.d = len
      p.gap = track.gaps.some(([a, b]) => i >= a && i < b) // ruas i..i+1 tidak ada jalannya
      p.fly = track.glides.some(([a, b]) => i >= a && i <= b)
      const open = (bit) => p.gap || track.gaps.some(([, b]) => i === b) || track.open.some(([a, b, m]) => m & bit && i >= a && i <= b)
      p.openL = open(1); p.openR = open(2)
      len += Math.hypot(b.x - p.x, b.z - p.z)
    })
    this.len = len
    const wl = th.water ? th.water[1] - 2.5 : -99
    // di bawah tepi terbuka dan jurang tanahnya turun jauh (jadi air kalau dekat permukaan air)
    for (const p of this.pts) p.ty = p.openL || p.openR ? Math.max(p.y - (p.fly ? 34 : 16), Math.min(wl, p.y - 5)) : p.y
    this.buildTerrain()
    this.buildRoad(aniso)
    this.buildRails()
    this.buildRamps()
    this.buildZones()
    this.buildHoles()
    this.buildIsles()
    this.buildStart()
    this.buildSigns()
    this.buildProps()
    this.buildSky()
    this.buildPickups()
    this.buildMovers()
    this.buildGlides()
    this.buildAmbient()
  }

  add(geo, mat, shadow = false, recv = false) {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = shadow; m.receiveShadow = recv
    this.group.add(m)
    return m
  }
  yaw(i) { const p = this.pts[((i % this.n) + this.n) % this.n]; return Math.atan2(p.tx, p.tz) }
  curve(i, k) { return wrap(this.yaw(i + k) - this.yaw(i)) }
  /** titik di jalan: segmen pecahan + jarak samping */
  at(sf, lat = 0, out = {}) {
    const i = Math.floor(sf), f = sf - i, a = this.pts[((i % this.n) + this.n) % this.n], b = this.pts[(((i + 1) % this.n) + this.n) % this.n]
    out.x = a.x + (b.x - a.x) * f + (a.rx + (b.rx - a.rx) * f) * lat
    out.z = a.z + (b.z - a.z) * f + (a.rz + (b.rz - a.rz) * f) * lat
    out.y = a.y + (b.y - a.y) * f
    out.hw = a.hw + (b.hw - a.hw) * f
    out.yaw = Math.atan2(a.tx + (b.tx - a.tx) * f, a.tz + (b.tz - a.tz) * f)
    out.slope = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
    return out
  }

  /** lebar bahu di sisi s (-1 kiri, 1 kanan) */
  edge(p, s) { return (s < 0 ? p.openL : p.openR) ? this.track.open_w : EDGE }
  isle(sf) { for (const [a, b, w] of this.track.isles) if (sf >= a && sf <= b) return w * Math.sin((PI * (sf - a)) / (b - a)); return 0 }
  /** tinggi permukaan di segmen i + pecahan a, jarak samping lat. null = tidak ada jalan di bawahnya */
  ground(i, a, lat) {
    const n = this.n, p = this.pts[i], sf = i + a, o = this.pts[(a < 0 ? i - 1 + n : i + 1) % n]
    if (this.holes.some((h) => Math.hypot((sf - h[0]) * 5.6, lat - h[1]) < h[2])) return null // 5.6 = SEG_LEN di server
    if ((a < 0 ? o : p).gap || ((lat < 0 ? p.openL : p.openR) && Math.abs(lat) > p.hw + this.track.open_w)) return null
    let y = p.y + (o.y - p.y) * Math.abs(a)
    const [len, h] = this.track.ramp
    for (const r of this.track.ramps) { const u = (sf - r) / len; if (u >= 0 && u < 1) y += u * h }
    return y
  }

  // ---------- medan ----------
  noise(x, z) {
    return Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.019 + 0.4) * 0.55 + Math.sin(x * 0.047 + z * 0.031) * 0.28 + Math.cos(z * 0.067 - x * 0.023) * 0.17
  }
  buildTerrain() {
    const th = this.th, cell = 6.5, mg = 175
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const p of this.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) }
    x0 -= mg; z0 -= mg
    const nx = Math.ceil((x1 + mg - x0) / cell) + 1, nz = Math.ceil((z1 + mg - z0) / cell) + 1
    const H = new Float32Array(nx * nz), D = new Float32Array(nx * nz)
    this.grid = { x0, z0, nx, nz, cell, H, D }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, z = z0 + j * cell
      let best = 1e9, yb = 0, ceil = 1e9, wy = 0, ws = 0
      for (const p of this.pts) {
        const ex = x - p.x, ez = z - p.z, d = Math.sqrt(ex * ex + ez * ez) - p.hw - EDGE - 1
        if (d < best) { best = d; yb = p.ty }
        const c = p.ty - 1.1 + Math.max(0, d - cell * 0.9) * 0.8
        if (c < ceil) ceil = c
        if (d < 90) { const w = 1 / (Math.max(0, d) + 4) ** 2; wy += p.ty * w; ws += w }
      }
      const near = Math.min(ws ? wy / ws : yb, th.maxY)
      const nse = this.noise(x, z)
      let hill = th.base + (nse * 0.5 + 0.5) ** 1.5 * th.hill + smooth(70, 170, best) * th.hill * (0.35 + 0.6 * nse)
      if (th.steps) hill = Math.floor(hill / th.steps) * th.steps
      let h = near - 1.1 + (hill - near + 1.1) * smooth(4, 62, best)
      if (th.steps && best > 14) h = h + (Math.round(h / th.steps) * th.steps - h) * smooth(14, 26, best)
      H[j * nx + i] = Math.min(h, ceil)
      D[j * nx + i] = best
    }
    // muka rata per segitiga (low poly) + warna menurut tinggi, lereng, dan derau
    const tri = (nx - 1) * (nz - 1) * 6
    const pos = new Float32Array(tri * 3), col = new Float32Array(tri * 3), uv = new Float32Array(tri * 2), nor = new Float32Array(tri * 3)
    const C = th.ground.map((c) => new THREE.Color(c)), cs = new THREE.Color(th.side), c = new THREE.Color()
    let k = 0
    const put = (ids) => {
      const P = ids.map(([i, j]) => [x0 + i * cell, H[j * nx + i], z0 + j * cell])
      const ax = P[1][0] - P[0][0], ay = P[1][1] - P[0][1], az = P[1][2] - P[0][2], bx = P[2][0] - P[0][0], by = P[2][1] - P[0][1], bz = P[2][2] - P[0][2]
      let nxx = ay * bz - az * by, nyy = az * bx - ax * bz, nzz = ax * by - ay * bx
      const l = Math.hypot(nxx, nyy, nzz)
      nxx /= l; nyy /= l; nzz /= l
      const mx = (P[0][0] + P[1][0] + P[2][0]) / 3, mz = (P[0][2] + P[1][2] + P[2][2]) / 3, my = (P[0][1] + P[1][1] + P[2][1]) / 3
      const v = Math.sin(mx * 0.05 + mz * 0.02) + Math.cos(mz * 0.06 - mx * 0.03) + (this.rnd() - 0.5) * 0.7
      c.copy(C[0]).lerp(C[1], smooth(-0.4, 1, v))
      c.lerp(C[2], smooth(th.base + th.hill * 0.35, th.base + th.hill * 0.95, my) * 0.85)
      if (nyy < 0.86) c.lerp(cs, smooth(0.86, 0.62, nyy))
      for (const [px, py, pz] of P) {
        pos[k * 3] = px; pos[k * 3 + 1] = py; pos[k * 3 + 2] = pz
        nor[k * 3] = nxx; nor[k * 3 + 1] = nyy; nor[k * 3 + 2] = nzz
        uv[k * 2] = px / 52; uv[k * 2 + 1] = pz / 52
        c.toArray(col, k * 3)
        k++
      }
    }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if ((i + j) % 2) { put([[i, j], [i, j + 1], [i + 1, j]]); put([[i + 1, j], [i, j + 1], [i + 1, j + 1]]) } else { put([[i, j], [i, j + 1], [i + 1, j + 1]]); put([[i, j], [i + 1, j + 1], [i + 1, j]]) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    this.add(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: patchTex(4, this.rnd) }), false, true)
    if (th.water) {
      const w = canvasTex(256, 256, (q) => { q.fillStyle = '#ffffff'; q.fillRect(0, 0, 256, 256); q.fillStyle = 'rgba(0,60,120,.10)'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) q.fillRect(x * 64, y * 64, 64, 64); q.strokeStyle = 'rgba(255,255,255,1)'; q.fillStyle = 'rgba(255,255,255,1)'; for (let i = 0; i < 14; i++) { q.beginPath(); q.roundRect(this.rnd() * 220, this.rnd() * 250, 24 + this.rnd() * 30, 5, 3); q.fill() } })
      w.repeat.set(26, 26)
      this.waterTex = w
      const m = this.add(new THREE.PlaneGeometry(1500, 1500), new THREE.MeshLambertMaterial({ color: th.water[0], map: w, emissive: th.water[0], emissiveIntensity: 0.25 }))
      m.rotation.x = -PI / 2
      m.position.set(x0 + (nx * cell) / 2, th.water[1], z0 + (nz * cell) / 2)
    }
    this.center = [x0 + (nx * cell) / 2, z0 + (nz * cell) / 2]
  }
  height(x, z, arr = this.grid.H) {
    const { x0, z0, nx, nz, cell } = this.grid
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), fz = Math.min(nz - 1.001, Math.max(0, (z - z0) / cell)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * nx + i
    return (arr[o] * (1 - u) + arr[o + 1] * u) * (1 - v) + (arr[o + nx] * (1 - u) + arr[o + nx + 1] * u) * v
  }

  // ---------- jalan ----------
  /** pita sepanjang lintasan. f(p) = [[samping, tinggi], [samping, tinggi]]; samping menaik = menghadap ke atas */
  strip(f, vLen) {
    const n = this.n, pos = [], uv = [], idx = [], rep = Math.max(1, Math.round(this.len / vLen))
    for (let i = 0; i <= n; i++) {
      const p = this.pts[i % n], d = ((i === n ? this.len : p.d) / this.len) * rep
      f(p).forEach(([l, y], k) => { pos.push(p.x + p.rx * l, p.y + y, p.z + p.rz * l); uv.push(k, d) })
      if (i < n && !p.gap) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  buildRoad(aniso) {
    const th = this.th, night = !!th.night
    const lam = (o) => new THREE.MeshLambertMaterial(o)
    this.add(this.strip((p) => [[-p.hw, 0], [p.hw, 0]], 30), lam({ map: roadTex(th.road, aniso, this.rnd) }), false, true)
    const kt = stripeTex(th.kerb, aniso)
    const kerb = lam({ map: kt, ...(night && { emissive: '#ffffff', emissiveMap: kt, emissiveIntensity: 0.7 }) })
    const side = lam({ color: th.side, map: patchTex(aniso, this.rnd) })
    const slab = lam({ color: th.slab, side: THREE.DoubleSide })
    for (const s of [-1, 1]) {
      const w = (p, a) => (typeof a === 'function' ? a(this.edge(p, s)) : a)
      const o = (a, ya, b, yb) => (p) => (s < 0 ? [[-p.hw - w(p, b), yb], [-p.hw - w(p, a), ya]] : [[p.hw + w(p, a), ya], [p.hw + w(p, b), yb]])
      this.add(this.strip(o(0, 0, 1.5, 0.12), 6), kerb, false, true)
      this.add(this.strip(o(1.5, 0.12, (e) => e + 1, 0.02), 9), side, false, true)
      this.add(this.strip(o((e) => e + 1, 0.02, (e) => e + 1.01, -2.3), 9), slab)
    }
    this.add(this.strip((p) => [[-p.hw - this.edge(p, -1) - 1, -2.3], [p.hw + this.edge(p, 1) + 1, -2.3]], 9), slab)
    // muka potongan di kedua bibir jurang
    for (const i of this.track.gaps.flat()) {
      const p = this.pts[i % this.n], w = p.hw + this.track.open_w + 1, g = new THREE.PlaneGeometry(w * 2, 2.35)
      const m = this.add(g, slab)
      m.position.set(p.x, p.y - 1.15, p.z)
      m.rotation.y = this.yaw(i)
    }
    // tiang penyangga untuk jalan layang
    const spots = []
    for (let i = 0; i < this.n; i += 7) {
      const p = this.pts[i]
      if (p.gap) continue
      for (const s of [-1, 1]) {
        const x = p.x + p.rx * s * p.hw * 0.7, z = p.z + p.rz * s * p.hw * 0.7, h = this.height(x, z)
        if (p.y - h < 5.5) continue
        if (this.pts.some((q) => q.y < p.y - 6 && Math.hypot(q.x - x, q.z - z) < q.hw + EDGE + 3)) continue
        spots.push([x, p.y - 2.2, z, p.y - h])
      }
    }
    if (spots.length && th.pillars !== false) {
      const g = cyl(1.3, 1.6, 1, 8)
      g.translate(0, -0.5, 0)
      const im = new THREE.InstancedMesh(g, lam({ color: th.slab }), spots.length)
      spots.forEach(([x, y, z, h], i) => im.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.identity(), S.set(1, h, 1))))
      this.group.add(im)
    }
    // pelat dorong
    this.padTex = chevTex('#ff7a1f', '#fff3b0', 2)
    const pm = new THREE.MeshBasicMaterial({ map: this.padTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const frame = lam({ color: '#fffdf5', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    for (const [x, y, z, yaw] of this.track.pads) {
      let sl = 0, bd = 1e9
      this.pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; sl = this.at(i).slope } })
      for (const [w, h, m, dy] of [[7.6, 8.6, frame, 0.05], [6.8, 7.8, pm, 0.09]]) {
        const g = new THREE.PlaneGeometry(w, h)
        g.rotateX(-PI / 2); g.rotateY(PI)
        const o = this.add(g, m)
        o.rotation.set(-sl, yaw, 0, 'YXZ')
        o.position.set(x, y + dy, z)
      }
    }
  }
  /** instance sepanjang jalan yang mengikuti arah & kemiringan */
  orient(a, b, out) {
    V.set(b.x - a.x, b.y - a.y, b.z - a.z)
    const l = V.length()
    V.divideScalar(l); V2.crossVectors(UP, V).normalize(); V3.crossVectors(V, V2)
    out.makeBasis(V2, V3, V.clone())
    return l
  }
  buildRails() {
    const th = this.th, n = this.n, k = th.railGeo
    const W = '#ffffff', G = '#d8d8e2'
    const geo = {
      block: () => bake([[box(1, 1.3, 0.96), W, [0, 0.5, 0]], [box(0.8, 0.22, 0.8), G, [0, 1.2, 0]]]),
      stone: () => bake([[box(1.2, 1.3, 0.94), W, [0, 0.55, 0]], [box(0.9, 0.5, 0.5), G, [0, 1.3, 0]]]),
      log: () => bake([[cyl(0.55, 0.55, 0.96, 8), W, [0, 0.9, 0], [PI / 2, 0, 0]], [cyl(0.4, 0.4, 0.06, 8), G, [0, 0.9, 0.48], [PI / 2, 0, 0]], [box(0.5, 1.2, 0.1), G, [0, 0.3, 0]]]),
      post: () => bake([[box(0.5, 0.42, 1), W, [0, 1.15, 0]], [box(0.4, 0.3, 1), G, [0, 0.45, 0]], [box(0.7, 1.7, 0.12), W, [0, 0.7, 0]]]),
    }
    const railGeo = (geo[k] ?? k)()
    const mat = toon(th.night ? { emissive: '#ffffff', emissiveIntensity: 0.12 } : {})
    const c = new THREE.Color(), a = {}, b = {}, bas = new THREE.Matrix4(), PART = 40
    let im, q = 0
    const posts = []
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      if (s < 0 && i % PART === 0) { // dipecah supaya bagian di luar layar tidak digambar
        if (im) im.count = q
        im = new THREE.InstancedMesh(railGeo, mat, PART * 2)
        im.castShadow = !this.low
        this.group.add(im)
        q = 0
      }
      const p = this.pts[i], r = this.pts[(i + 1) % n], w = EDGE + 0.45
      if (this.edge(p, s) < EDGE || this.edge(r, s) < EDGE) { // tepi terbuka: hanya patok rendah
        if (i % 2 === 0 && !p.gap) posts.push([p.x + p.rx * s * (p.hw + this.track.open_w + 0.4), p.y + 0.45, p.z + p.rz * s * (p.hw + this.track.open_w + 0.4), i])
        continue
      }
      a.x = p.x + p.rx * s * (p.hw + w); a.z = p.z + p.rz * s * (p.hw + w); a.y = p.y
      b.x = r.x + r.rx * s * (r.hw + w); b.z = r.z + r.rz * s * (r.hw + w); b.y = r.y
      const l = this.orient(a, b, bas)
      bas.scale(S.set(1, 1, l * 1.01))
      bas.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      im.setMatrixAt(q, bas)
      im.setColorAt(q++, c.set(th.rail[i % th.rail.length]))
    }
    im.count = q
    if (posts.length) {
      const pm = new THREE.InstancedMesh(box(0.7, 1.1, 0.7), new THREE.MeshLambertMaterial(th.night ? { emissive: '#ffffff', emissiveIntensity: 0.25 } : {}), posts.length)
      posts.forEach(([x, y, z, i], j) => { pm.setMatrixAt(j, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, this.yaw(i)), S.setScalar(1))); pm.setColorAt(j, c.set(th.kerb[(i / 2) % 2])) })
      this.group.add(pm)
    }
  }
  /** lubang di jalan: sumur digambar lebih dulu, lalu ditutup topeng kedalaman supaya jalan di atasnya tidak ikut tergambar */
  buildHoles() {
    if (!this.holes.length) return
    const [wall, deep] = this.th.hole ?? [this.th.slab, '#120b24'], rim = this.th.holeRim ?? this.th.kerb[0], D = 9
    const well = new THREE.CylinderGeometry(1, 0.8, D, 20, 1, true).translate(0, -D / 2, 0), n = well.attributes.position.count, col = new Float32Array(n * 3), a = new THREE.Color(wall), b = new THREE.Color(deep)
    for (let i = 0; i < n; i++) (well.attributes.position.getY(i) > -1 ? a : b).toArray(col, i * 3)
    well.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const parts = [
      [well, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), -3],
      [new THREE.CircleGeometry(0.82, 20).rotateX(-PI / 2).translate(0, -D, 0), new THREE.MeshBasicMaterial({ color: deep }), -3],
      [new THREE.CircleGeometry(1, 24).rotateX(-PI / 2).translate(0, 0.13, 0), new THREE.MeshBasicMaterial({ colorWrite: false }), -2],
      [new THREE.TorusGeometry(1.07, 0.1, 6, 24).rotateX(PI / 2).translate(0, 0.08, 0), new THREE.MeshLambertMaterial({ color: rim, emissive: rim, emissiveIntensity: this.th.night ? 0.6 : 0.15 }), 0],
    ]
    for (const [g, m, order] of parts) {
      const im = new THREE.InstancedMesh(g, m, this.holes.length)
      this.holes.forEach(([seg, lat, r], i) => { const p = this.at(seg, lat); im.setMatrixAt(i, MX.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(new THREE.Euler(-p.slope, p.yaw, 0, 'YXZ')), S.set(r, 1, r))) })
      im.renderOrder = order
      this.group.add(im)
    }
  }
  /** permukaan khusus di atas jalan: genangan lengket / licin, arus samping, dan ban berjalan */
  buildZones() {
    this.flows = []
    for (const [a, b, kind, lo, hi] of this.track.zones) {
      const col = (this.th.goo ?? GOO[this.track.id])?.[kind - 1] ?? '#6b4326', pos = [], uv = [], idx = [], K = (b - a) * 2
      for (let k = 0; k <= K; k++) {
        const sf = a + k / 2, hw = this.at(sf).hw, end = Math.min(1, k / 3, (K - k) / 3) ** 0.5, mid = (lo + hi) / 2
        for (const f of [lo, hi]) {
          const wob = Math.abs(f) === 1 || kind > 2 ? 0 : Math.sin(sf * 1.7 + f * 9) * 0.5 + Math.sin(sf * 0.9) * 0.4
          const p = this.at(sf, (mid + (f - mid) * end) * hw + wob)
          pos.push(p.x, p.y + 0.07, p.z); uv.push(((f - lo) / (hi - lo)) * Math.max(1, Math.round((hi - lo) * 1.6)), sf / 3)
        }
        if (k < K) { const q = k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setIndex(idx); g.computeVertexNormals()
      if (kind > 2) {
        const tex = chevTex('rgba(255,255,255,.10)', this.th.arrow ?? '#7af5df')
        tex.center.set(0.5, 0.5); tex.rotation = kind === 3 ? -PI / 2 : kind === 4 ? PI / 2 : 0
        this.flows.push([tex, kind === 5 ? 1.7 : 0.9])
        this.add(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
        continue
      }
      const tex = canvasTex(256, 256, (q) => {
        q.fillStyle = col; q.fillRect(0, 0, 256, 256)
        for (let i = 0; i < 26; i++) {
          q.fillStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(20,8,0,.16)'
          if (kind === 2) { q.fillStyle = 'rgba(255,255,255,.55)'; q.save(); q.translate(this.rnd() * 256, this.rnd() * 256); q.rotate(-0.6); q.fillRect(0, 0, 20 + this.rnd() * 60, 4); q.restore() } else { q.beginPath(); q.ellipse(this.rnd() * 256, this.rnd() * 256, 12 + this.rnd() * 26, 6 + this.rnd() * 10, 0, 0, 7); q.fill() }
        }
      })
      this.add(g, new THREE.MeshLambertMaterial({ map: tex, transparent: kind === 2, opacity: kind === 2 ? 0.86 : 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), false, true)
    }
  }
  /** pulau pemisah jalur: gundukan lonjong berpinggir belang dengan pohon di atasnya */
  buildIsles() {
    this.propList = this.th.props()
    const tree = this.propList[0][0], mat = toon()
    const sign = canvasTex(256, 128, (q) => { q.fillStyle = '#ffd23d'; q.fillRect(0, 0, 256, 128); q.fillStyle = INK; for (const s of [-1, 1]) for (const o of [26, 72]) { q.beginPath(); q.moveTo(128 + s * (o + 38), 64); q.lineTo(128 + s * o, 18); q.lineTo(128 + s * (o - 16), 18); q.lineTo(128 + s * (o + 18), 64); q.lineTo(128 + s * (o - 16), 110); q.lineTo(128 + s * o, 110); q.fill() } })
    for (const [a, b] of this.track.isles) {
      const H = 1.5, K = (b - a) * 2, top = [], ti = [], wall = [], wu = [], wi = []
      for (let k = 0; k <= K; k++) {
        const sf = a + k / 2, w = this.isle(sf), l = this.at(sf, -w, {}), r = this.at(sf, w, {})
        top.push(l.x, l.y + H, l.z, r.x, r.y + H, r.z)
        wall.push(l.x, l.y, l.z, l.x, l.y + H, l.z, r.x, r.y, r.z, r.x, r.y + H, r.z); wu.push(0, k / 2, 1, k / 2, 0, k / 2, 1, k / 2)
        if (k < K) { const q = k * 2, z = k * 4; ti.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); for (const o of [0, 2]) wi.push(z + o, z + o + 1, z + o + 4, z + o + 1, z + o + 5, z + o + 4) }
      }
      const mk = (p, i, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); g.computeVertexNormals(); return g }
      this.add(mk(top, ti), new THREE.MeshLambertMaterial({ color: this.th.side }), false, true)
      this.add(mk(wall, wi, wu), new THREE.MeshLambertMaterial({ map: stripeTex(this.th.kerb, 4), side: THREE.DoubleSide }))
      for (let sf = a + 5; sf <= b - 4; sf += 4) {
        const p = this.at(sf), m = this.add(tree.geo ?? tree, mat, !this.low)
        if (tree.glow) this.add(tree.glow, new THREE.MeshBasicMaterial({ vertexColors: true })).position.set(p.x, p.y + H - 0.2, p.z)
        m.position.set(p.x, p.y + H - 0.2, p.z); m.scale.setScalar(tree.glow ? 1 : 0.62); m.rotation.y = sf
      }
      const p = this.at(a + 2.4), s = this.add(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshLambertMaterial({ map: sign, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.25 }))
      s.position.set(p.x, p.y + 3.1, p.z); s.rotation.y = p.yaw + PI
    }
  }
  buildRamps() {
    const [len, rh] = this.track.ramp
    const tex = chevTex(this.th.kerb[0], WHITE, 1)
    tex.repeat.set(4, 1)
    const top = new THREE.MeshLambertMaterial({ map: tex, ...(this.th.night && { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.4 }) }), sideM = new THREE.MeshLambertMaterial({ color: this.th.rail[0], side: THREE.DoubleSide })
    const fly = chevTex('#19c9e0', WHITE, 1)
    fly.repeat.set(4, 1)
    const launch = new THREE.MeshBasicMaterial({ map: fly })
    for (const r of this.track.ramps) {
      const pos = [], uv = [], idx = [], sp = [], si = [], K = 6
      for (let k = 0; k <= K; k++) for (const s of [-1, 1]) {
        const p = this.at(r + (k / K) * len), q = this.at(r + (k / K) * len, s * (p.hw + EDGE))
        pos.push(q.x, q.y + (k / K) * rh + 0.05, q.z); uv.push((s + 1) / 2, k / K)
        sp.push(q.x, q.y, q.z, q.x, q.y + (k / K) * rh + 0.05, q.z)
      }
      for (let k = 0; k < K; k++) {
        const a = k * 2, b = k * 4
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        for (const o of [0, 2]) si.push(b + o, b + o + 1, b + o + 4, b + o + 1, b + o + 5, b + o + 4)
      }
      const e = K * 4
      si.push(e, e + 1, e + 2, e + 1, e + 3, e + 2)
      const mk = (p, i, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); g.computeVertexNormals(); return g }
      this.add(mk(pos, idx, uv), this.track.glides.some(([a]) => a === r + 3) ? launch : top, false, true)
      this.add(mk(sp, si), sideM)
    }
  }
  /** jalur terbang: gapura di tanjakan peluncur dan cincin angin yang memberi dorongan */
  buildGlides() {
    const sign = canvasTex(512, 96, (q) => { q.fillStyle = '#0f6f9e'; q.fillRect(0, 0, 512, 96); q.font = '900 72px Fredoka, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 14; q.lineJoin = 'round'; q.strokeStyle = INK; q.strokeText('TERBANG!', 256, 52); q.fillStyle = '#fffdf5'; q.fillText('TERBANG!', 256, 52) })
    const face = new THREE.MeshBasicMaterial({ map: sign }), mat = toon()
    for (const [a] of this.track.glides) {
      const p = this.at(a - 3), w = p.hw + EDGE + 1.6, g = new THREE.Group()
      g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw
      const m = new THREE.Mesh(bake([
        ...[-1, 1].flatMap((s) => [...[0, 1, 2, 3, 4].map((i) => [rbox(2.2, 2.6, 2.2, 0.4), i % 2 ? WHITE : '#19c9e0', [s * w, 0.6 + i * 2.6, 0]]), [new THREE.ConeGeometry(2, 5.4, 3), '#ffd23d', [s * (w + 2.4), 13.6, 0], [0, 0, -s * 1.15], [1, 1, 0.24]], [new THREE.ConeGeometry(1.5, 4, 3), WHITE, [s * (w + 2), 11.6, 0], [0, 0, -s * 1.4], [1, 1, 0.24]]]),
        [rbox(w * 2 + 3, 3.4, 1.4, 0.5), '#0f6f9e', [0, 14.4, 0]], [rbox(w * 2 + 3.4, 0.5, 1.7, 0.2), '#ffd23d', [0, 16.2, 0]],
      ]), mat)
      m.castShadow = !this.low
      const t = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.8), face)
      t.position.set(0, 14.4, -0.72); t.rotation.y = PI
      g.add(m, t)
      this.group.add(g)
    }
    const ring = new THREE.Mesh(bake([[new THREE.TorusGeometry(3.9, 0.34, 8, 34), '#7af5df'], [new THREE.TorusGeometry(3.3, 0.12, 6, 30), '#fffdf5'], ...[0, 1, 2, 3].map((i) => [box(0.7, 0.7, 0.9), '#ffd23d', [Math.cos((i * PI) / 2) * 3.9, Math.sin((i * PI) / 2) * 3.9, 0]])]), new THREE.MeshBasicMaterial({ vertexColors: true }))
    this.rings = this.track.rings.map(([x, y, z, yaw]) => { const m = ring.clone(); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = yaw; this.group.add(m); return m })
  }
  buildStart() {
    const p = this.at(0), g = new THREE.Group()
    g.position.set(p.x, p.y, p.z)
    g.rotation.y = p.yaw
    this.group.add(g)
    const line = canvasTex(256, 64, (q) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { q.fillStyle = (x + y) % 2 ? INK : WHITE; q.fillRect(x * 16, y * 16, 16, 16) } })
    const lg = new THREE.PlaneGeometry(p.hw * 2, 5)
    lg.rotateX(-PI / 2)
    const lm = new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ map: line, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    lm.position.y = 0.05
    g.add(lm)
    const w = p.hw + EDGE + 1.6, cs = ['#ff5a5f', '#ffc928', '#2f8bff', '#2fce6b']
    const parts = []
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) parts.push([rbox(3.2, 3.2, 3.2, 0.4), cs[(i + (s > 0 ? 2 : 0)) % 4], [s * w, 1.2 + i * 3.1, 0], [0, i * 0.12 * s, 0]])
    parts.push([rbox(w * 2 + 5, 4.6, 1.6, 0.5), '#6d3fe0', [0, 14.6, 0]], [rbox(w * 2 + 5.4, 0.7, 2, 0.3), '#ffc928', [0, 17, 0]], [rbox(10.4, 2.6, 1.2, 0.5), INK, [0, 11.2, 0]])
    const gm = new THREE.Mesh(bake(parts), toon())
    gm.castShadow = !this.low
    g.add(gm)
    const sign = canvasTex(1024, 128, (q) => { q.fillStyle = '#6d3fe0'; q.fillRect(0, 0, 1024, 128); q.font = '900 100px Fredoka, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 16; q.strokeStyle = INK; q.lineJoin = 'round'; q.strokeText('KUBIKU KART', 512, 70); q.fillStyle = '#ffd23d'; q.fillText('KUBIKU KART', 512, 70) })
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(29, 3.6), new THREE.MeshBasicMaterial({ map: sign }))
      m.position.set(0, 14.6, s * 0.84)
      if (s < 0) m.rotation.y = PI
      g.add(m)
    }
    this.lamps = [3, 0, -3].map((x) => {
      const m = new THREE.Mesh(ball(0.95, 14, 10), new THREE.MeshBasicMaterial({ color: '#4a4163' }))
      m.position.set(x, 11.2, -0.7)
      g.add(m)
      return m
    })
    // penonton kubus yang melompat-lompat di dekat garis start
    const body = bake([[rbox(1.1, 1.2, 1, 0.24), '#ffffff', [0, 0.6, 0]], [box(0.18, 0.26, 0.06), INK, [0.24, 0.8, 0.5]], [box(0.18, 0.26, 0.06), INK, [-0.24, 0.8, 0.5]], [box(0.3, 0.08, 0.06), INK, [0, 0.5, 0.51]]])
    const mat = toon()
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += abs(sin(uT * 5. + instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 2.3)) * .7;')
    }
    const seats = [], stand = []
    for (let i = -26; i <= 12; i += 1) for (const s of [-1, 1]) {
      const c = this.at(i, s * (p.hw + EDGE + 6.5))
      if (this.height(c.x, c.z, this.grid.D) < 4) continue
      for (let r = 0; r < 3; r++) {
        const q = this.at(i, s * (p.hw + EDGE + 5 + r * 2.2)), l = this.at(i + 1, s * (p.hw + EDGE + 5 + r * 2.2))
        stand.push([(q.x + l.x) / 2, q.y - 1.2 + r * 1.1, (q.z + l.z) / 2, q.yaw, Math.hypot(l.x - q.x, l.z - q.z)])
        for (let k = 0; k < 3; k++) if (this.rnd() < (this.low ? 0.4 : 0.72)) { const f = this.at(i + (k + 0.5) / 3, s * (p.hw + EDGE + 5 + r * 2.2)); seats.push([f.x, f.y + 0.4 + r * 1.1, f.z, f.yaw - (s * PI) / 2]) }
      }
    }
    const sm = new THREE.InstancedMesh(box(2.3, 3.2, 1.02), toon({ vertexColors: false, color: '#ffffff' }), stand.length), cm = new THREE.InstancedMesh(body, mat, seats.length), c = new THREE.Color()
    stand.forEach(([x, y, z, yaw, l], i) => { sm.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(1, 1, l))); sm.setColorAt(i, c.set(this.th.night ? '#7a6cc4' : i % 2 ? '#fff3d9' : '#cdb7ff')) })
    seats.forEach(([x, y, z, yaw], i) => { cm.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.setScalar(0.85 + this.rnd() * 0.4))); cm.setColorAt(i, c.set(['#ff8a8f', '#8cc1ff', '#8fe6a8', '#ffe08a', '#d0adff', '#ffb27a', '#ffa8d3', '#fffdf5'][(this.rnd() * 8) | 0])) })
    this.group.add(sm, cm)
  }
  /** lampu start: n = 3,2,1 menyala bertahap, 0 = hijau semua, -1 = padam */
  setLights(n) { this.lamps.forEach((l, i) => l.material.color.set(n === 0 ? '#3dff8a' : n > 0 && i <= 3 - n ? '#ff3b4e' : '#4a4163')) }

  buildSigns() {
    const tex = canvasTex(256, 128, (q) => { q.fillStyle = INK; q.fillRect(0, 0, 256, 128); q.fillStyle = '#ffd23d'; q.fillRect(7, 7, 242, 114); q.fillStyle = INK; for (const x of [22, 96, 170]) { q.beginPath(); q.moveTo(x + 50, 18); q.lineTo(x + 8, 64); q.lineTo(x + 50, 110); q.lineTo(x + 68, 110); q.lineTo(x + 30, 64); q.lineTo(x + 68, 18); q.fill() } })
    const L = []
    for (let i = 4; i < this.n; i += 4) {
      const c = this.curve(i - 4, 8)
      if (Math.abs(c) < 0.62) continue
      const s = c > 0 ? 1 : -1, p0 = this.pts[i], p = this.at(i), q = this.at(i, s * (p.hw + this.edge(p0, s) + 1.6))
      L.push([q.x, q.y + 2.6, q.z, p.yaw + PI - s * 0.75, s])
    }
    if (!L.length) return
    // kiri = panah tekstur apa adanya, kanan = dicerminkan lewat uv
    for (const s of [1, -1]) {
      const list = L.filter((x) => x[4] === s)
      if (!list.length) continue
      const g = new THREE.PlaneGeometry(6, 3)
      if (s < 0) g.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = 1 - v })
      const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, ...(this.th.night && { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.5 }) }), list.length)
      list.forEach(([x, y, z, yaw], i) => im.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.setScalar(1))))
      this.group.add(im)
    }
  }

  // ---------- hiasan ----------
  buildProps() {
    const th = this.th, rnd = this.rnd, D = this.grid.D, used = []
    const mat = toon(), glow = new THREE.MeshBasicMaterial({ vertexColors: true })
    const wy = th.water ? th.water[1] : -99
    // tengaran dulu supaya hiasan kecil tidak menembusnya
    let last = null
    for (const [geo, rad, sc, same, far] of th.land()) {
      let spot = same && last
      if (!spot) {
        let best = null, score = 1e9
        for (let t = 0; t < 500; t++) {
          const p = this.pts[(rnd() * this.n) | 0], s = rnd() < 0.5 ? -1 : 1, d = p.hw + EDGE + rad * sc + (far ? 60 + rnd() * 70 : 4 + rnd() * 40)
          const x = p.x + p.rx * s * d, z = p.z + p.rz * s * d, cl = this.height(x, z, D)
          if (cl < rad * sc + 2 || used.some((u) => Math.hypot(u[0] - x, u[1] - z) < u[2] + rad * sc + 20)) continue
          const mid = Math.hypot(x - this.center[0], z - this.center[1])
          const v = far ? -mid : cl + mid * 0.05
          if (v < score) { score = v; best = [x, z, p] }
        }
        if (!best) continue
        const [x, z, p] = best
        let y = 1e9
        for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.min(y, this.height(x + a * rad * sc * 0.7, z + b * rad * sc * 0.7))
        spot = last = [x, Math.max(y, wy - 1), z, Math.atan2(p.x - x, p.z - z)]
        used.push([x, z, rad * sc])
      }
      const [x, y, z, yaw] = spot, g = new THREE.Group()
      g.position.set(x, y - 0.6, z)
      g.rotation.y = yaw
      g.scale.setScalar(sc)
      if (geo === 'bianglala') {
        const b = bianglala()
        this.wheel = new THREE.Group()
        this.wheel.add(new THREE.Mesh(b.geo, mat), new THREE.Mesh(b.glow, glow))
        this.wheel.position.y = 20.5
        g.add(this.wheel)
      } else g.add(new THREE.Mesh(geo, mat))
      this.group.add(g)
    }
    for (const [pg, cnt, d0, d1, s0, s1, rad, mode] of this.propList) {
      const list = [], want = Math.round(cnt * (this.low ? 0.55 : 1))
      for (let t = 0; t < want * 7 && list.length < want; t++) {
        const p = this.pts[(rnd() * this.n) | 0], s = rnd() < 0.5 ? -1 : 1, sc = s0 + rnd() * (s1 - s0), r = rad * sc
        const d = p.hw + EDGE + 1 + r + d0 + rnd() ** 1.7 * (d1 - d0), x = p.x + p.rx * s * d, z = p.z + p.rz * s * d
        if (this.height(x, z, D) < r + 0.5 || used.some((u) => Math.hypot(u[0] - x, u[1] - z) < u[2] + r)) continue
        const y = this.height(x, z)
        if (mode === 'air' ? y > wy - 1.5 : y < wy + 0.3) continue
        used.push([x, z, r * 0.8])
        list.push([x, mode === 'air' ? wy : y - 0.25, z, d < p.hw + EDGE + 22 ? Math.atan2(p.x - x, p.z - z) + (rnd() - 0.5) * 0.5 : rnd() * 6.28, sc])
      }
      if (!list.length) continue
      // dibagi per petak 150 unit supaya yang di luar layar tidak ikut digambar
      const cells = {}
      for (const p of list) (cells[`${Math.floor(p[0] / 150)},${Math.floor(p[2] / 150)}`] ??= []).push(p)
      for (const part of Object.values(cells)) for (const [g, m] of pg.glow ? [[pg.geo, mat], [pg.glow, glow]] : [[pg, mat]]) {
        const im = new THREE.InstancedMesh(g, m, part.length)
        part.forEach(([x, y, z, yaw, sc], i) => im.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.setScalar(sc))))
        im.castShadow = !this.low && m === mat && rad >= 2
        this.group.add(im)
      }
    }
    // awan kubus
    const cg = bake([[rbox(16, 7, 11, 2), '#ffffff'], [rbox(11, 6, 9, 2), '#ffffff', [10, -0.6, 2]], [rbox(9, 5, 8, 1.8), '#ffffff', [-10, -1, -1]], [rbox(8, 6, 8, 2), '#ffffff', [2, 4.6, 0]]])
    const cm = (this.clouds = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color: th.cloud ?? WHITE, emissive: th.cloud ?? WHITE, emissiveIntensity: 0.35, fog: false }), 26))
    if (!th.cloud) cm.visible = false
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = 120 + rnd() * 330; cm.setMatrixAt(i, MX.compose(V.set(Math.cos(a) * r, 82 + rnd() * 60, Math.sin(a) * r), Q.setFromAxisAngle(UP, rnd() * 6.28), S.setScalar(0.8 + rnd() * 1.3))) }
    cm.position.set(this.center[0], 0, this.center[1])
    this.group.add(cm)
  }
  buildSky() {
    const [top, mid, low] = this.th.sky.map((c) => new THREE.Color(c))
    const sun = new THREE.Vector3(...this.th.sun[2]).normalize()
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: top }, b: { value: mid }, c: { value: low }, s: { value: sun }, n: { value: this.th.night ? 1 : 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 a, b, c, s; uniform float n;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec3 v = normalize(d); float y = v.y;
          vec3 col = mix(c, b, smoothstep(-.02, .22, y)); col = mix(col, a, smoothstep(.18, .75, y));
          float k = dot(v, normalize(vec3(s.x, s.y * .45, s.z)));
          col = mix(col, vec3(1., .97, .85), smoothstep(.9945, .9955, k) * (1. - n * .1)); col += vec3(1., .85, .6) * pow(max(k, 0.), 40.) * .22;
          vec2 g = floor(vec2(atan(v.z, v.x) * 150., y * 230.)); col += n * step(.993, h(g)) * step(.12, y) * h(g + 3.) * .9;
          gl_FragColor = vec4(col, 1.); #include <colorspace_fragment>
        }`.replace('#include', '\n#include').replace('<colorspace_fragment>', '<colorspace_fragment>\n'),
    }))
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    this.group.add(this.sky)
  }

  // ---------- kotak item, Kubik, rintangan ----------
  buildPickups() {
    const gift = bake([[rbox(2.5, 2.5, 2.5, 0.36, 1), '#7c3aed'], [rbox(2.58, 2.3, 0.62, 0.1), '#ffd23d'], [rbox(0.62, 2.3, 2.58, 0.1), '#ffd23d'], [rbox(2.3, 0.62, 2.58, 0.1), '#ffd23d', [0, 0.2, 0]], [rbox(2.58, 0.62, 2.3, 0.1), '#ffd23d', [0, 0.2, 0]], [rbox(1.1, 0.5, 0.6, 0.2), '#ff5fb0', [0.55, 1.45, 0], [0, 0, 0.5]], [rbox(1.1, 0.5, 0.6, 0.2), '#ff5fb0', [-0.55, 1.45, 0], [0, 0, -0.5]], [ball(0.32, 8, 6), '#fffdf5', [0, 1.4, 0]]])
    const gem = bake([[rbox(1.15, 1.15, 1.15, 0.2, 1), '#ffc928'], [rbox(0.62, 0.62, 1.24, 0.1), '#fff3b0'], [rbox(1.24, 0.62, 0.62, 0.1), '#fff3b0'], [rbox(0.62, 1.24, 0.62, 0.1), '#ff9d1f']])
    const mk = (geo, list) => {
      const im = new THREE.InstancedMesh(geo, toon({ emissive: '#ffffff', emissiveIntensity: 0.08 }), Math.max(1, list.length))
      im.frustumCulled = false
      im.count = list.length
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.group.add(im)
      return { im, list, s: list.map(() => 1), on: list.map(() => true) }
    }
    this.boxes = mk(gift, this.track.boxes)
    this.gems = mk(gem, this.track.gems)
  }
  setMask(o, mask) { let m = mask; for (let i = 0; i < o.list.length; i++) { o.on[i] = m % 2 >= 1; m = Math.floor(m / 2) } } // sampai 52 bit: jangan pakai geser 32-bit
  buildMovers() {
    const mat = toon(), glow = new THREE.MeshBasicMaterial({ vertexColors: true })
    const wood = toon()
    this.spots = []
    this.movers = this.track.movers.map(([seg, amp, period, phase, r, kind]) => {
      if (kind === 1) {
        // alu penumbuk padi: jatuh bergiliran dari gawang kayu, lingkaran di jalan memberi tahu sasarannya
        const p = this.pts[seg], yaw = this.yaw(seg), g = new THREE.Mesh((this.aluGeo ??= bake([[cyl(1, 1, 7.4, 12), '#a8693a', [0, 4.4, 0]], [cyl(1.16, 1.24, 1.5, 12), '#7a4526', [0, 0.75, 0]], [cyl(1.1, 1.1, 0.5, 12), '#ffc928', [0, 2.4, 0]], [cyl(1.1, 1.1, 0.5, 12), '#ffc928', [0, 6.2, 0]], [cyl(0.5, 0.5, 5, 8), '#7a4526', [0, 10, 0]]])), wood)
        g.castShadow = true
        g.scale.set(r, 1, r)
        const spot = new THREE.Mesh(new THREE.CircleGeometry(r * 1.45, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3b4e', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
        spot.position.set(p.x + p.rx * amp, p.y + 0.1, p.z + p.rz * amp)
        this.group.add(g, spot)
        if (Math.abs(amp) < 0.01) {
          const w = p.hw + EDGE + 1.6
          const f = this.add(bake([...[-1, 1].flatMap((s) => [[box(1.5, 14.5, 1.5), '#8a5a34', [s * w, 5.8, 0]], [box(2.2, 1, 2.2), '#6e4527', [s * w, 0.3, 0]]]), [box(w * 2 + 4, 1.4, 1.8), '#8a5a34', [0, 13, 0]], [box(w * 2 + 5, 0.6, 3), '#c9423f', [0, 14, 0]]]), wood, !this.low)
          f.position.set(p.x, p.y, p.z); f.rotation.y = yaw
        }
        return { g, seg, amp, period, phase, r, kind, spot }
      }
      const p = this.pts[seg]
      if (kind === 2) {
        // semburan: lingkaran peringatan, lalu tiang uap / api / air setinggi 7 unit
        const [c0, c1] = this.th.jet ?? ['#ffffff', '#bff3ff'], g = new THREE.Group()
        const mk = (geo, color, opacity) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); g.add(m); return m }
        const spot = mk(new THREE.CircleGeometry(r * 1.2, 22).rotateX(-PI / 2).translate(0, 0.1, 0), c0, 0.4), vent = mk(new THREE.RingGeometry(r * 0.3, r * 0.5, 16).rotateX(-PI / 2).translate(0, 0.14, 0), INK, 0.8)
        const out = mk(new THREE.CylinderGeometry(r * 1.05, r * 0.55, 7, 12, 1, true).translate(0, 3.5, 0), c0, 0.5), core = mk(new THREE.CylinderGeometry(r * 0.6, r * 0.35, 6.2, 10).translate(0, 3.1, 0), c1, 0.85)
        spot.material.polygonOffset = vent.material.polygonOffset = true
        spot.material.polygonOffsetFactor = -3; vent.material.polygonOffsetFactor = -4
        const puff = [0, 1, 2].map(() => mk(ball(r * 0.7, 8, 6), c0, 0.55))
        g.position.set(p.x + p.rx * amp, p.y, p.z + p.rz * amp); this.group.add(g)
        return { g, seg, amp, period, phase, r, kind, spot, out, core, puff }
      }
      if (kind === 3) {
        const make = this.th.bumper ?? ((r) => bake([[cyl(r * 0.8, r, r * 1.1, 14), this.th.kerb[0], [0, r * 0.55, 0]], [ball(r * 0.95, 14, 10), this.th.kerb[1], [0, r * 1.2, 0], [0, 0, 0], [1, 0.6, 1]]]))
        const g = new THREE.Mesh(((this.bumpGeo ??= {})[r] ??= make(r)), mat)
        g.castShadow = !this.low
        g.position.set(p.x + p.rx * amp, p.y, p.z + p.rz * amp); g.rotation.y = this.yaw(seg)
        this.group.add(g)
        return { g, seg, amp, r, kind, hit: 0 }
      }
      const m = this.th.mover(r), g = new THREE.Group(), a = new THREE.Mesh(m.geo, mat)
      a.castShadow = true
      g.add(a)
      if (m.glow) g.add(new THREE.Mesh(m.glow, glow))
      this.group.add(g)
      return { g, seg, amp, period, phase, r, roll: m.roll }
    })
  }
  buildAmbient() {
    const a = this.th.amb
    if (!a) return
    const n = Math.round(a.n * (this.low ? 0.5 : 1)), p = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i++) p[i] = this.rnd() * 90
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    this.ambient = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: this.time, cam: { value: new THREE.Vector3() }, col: { value: new THREE.Color(a.color) }, vel: { value: new THREE.Vector3(...a.vel) }, sz: { value: a.size } },
      vertexShader: 'uniform float t, sz; uniform vec3 cam, vel; void main(){ vec3 p = position + vel * t + vec3(sin(t + position.y), 0., cos(t * .8 + position.x)) * 1.2; p = mod(p - cam + 45., 90.) - 45. + cam; vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(sz * 14. / -m.z, 1., 16.); }',
      fragmentShader: 'uniform vec3 col; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(col, .85 * smoothstep(.5, .25, d)); \n#include <colorspace_fragment>\n }',
    }))
    this.ambient.frustumCulled = false
    this.group.add(this.ambient)
  }

  /** ms = waktu balapan (rintangan bergerak = fungsi waktu, sama dengan Mover::lat di server) */
  update(ms, dt, cam) {
    const t = (this.time.value += dt)
    this.sky.position.copy(cam)
    this.clouds.rotation.y = t * 0.004
    this.padTex.offset.y = -t * 1.6
    if (this.waterTex) this.waterTex.offset.set(t * 0.008, t * 0.012)
    for (const m of this.rings) { m.rotation.z = t * 0.9; m.scale.setScalar(1 + Math.sin(t * 4) * 0.05) }
    if (this.wheel) this.wheel.rotation.z = t * 0.18
    if (this.ambient) this.ambient.material.uniforms.cam.value.copy(cam)
    for (const [o, y, spin, bob] of [[this.boxes, 2.1, 1.3, 0.22], [this.gems, 1.35, 2.6, 0.14]]) {
      for (let i = 0; i < o.list.length; i++) {
        const want = o.on[i] ? 1 : 0
        o.s[i] += (want - o.s[i]) * Math.min(1, dt * (want ? 6 : 22))
        const [x, py, z] = o.list[i], a = t * spin + i * 0.7
        o.im.setMatrixAt(i, MX.compose(V.set(x, py + y + Math.sin(t * 2.4 + i) * bob, z), Q.setFromAxisAngle(V2.set(0.25, 1, 0.1).normalize(), a), S.setScalar(Math.max(0.001, o.s[i]))))
      }
      o.im.instanceMatrix.needsUpdate = true
    }
    for (const [tex, v] of this.flows) tex.offset.y = -t * v
    for (const m of this.movers) {
      if (m.kind === 3) {
        m.hit = Math.max(0, m.hit - dt * 2.6)
        const q = Math.sin(m.hit * 18) * m.hit * 0.35
        m.g.scale.set(1 + q, 1 - q, 1 + q)
        continue
      }
      if (m.kind === 2) {
        // sama dengan Mover::danger: berbahaya pada 0.66-0.86 dari satu putaran
        const u = (((ms / 1000 / m.period + m.phase) % 1) + 1) % 1, on = smooth(0.62, 0.68, u) * (1 - smooth(0.84, 0.92, u))
        m.spot.material.opacity = 0.18 + 0.5 * smooth(0.35, 0.64, u) * (1 - smooth(0.86, 0.95, u))
        m.out.visible = m.core.visible = on > 0.02
        m.out.scale.set(1 + Math.sin(t * 31) * 0.06, on, 1 + Math.sin(t * 27) * 0.06); m.core.scale.set(1, on, 1)
        m.puff.forEach((b, i) => { const q = (t * 1.9 + i / 3) % 1; b.visible = on > 0.02 || u > 0.45; const h = on > 0.02 ? 5.6 + q * 3 : q * 1.1; b.position.set(Math.sin(i * 2.1 + t) * 0.8, h * (on > 0.02 ? on : 1), Math.cos(i * 2.1 + t) * 0.8); b.scale.setScalar((on > 0.02 ? 1.3 : 0.35) * (1 - q * 0.6)) })
        continue
      }
      if (m.kind === 1) {
        // 0-.5 terangkat, .5-.6 gemetar, .6-.67 jatuh, sampai .86 di bawah (berbahaya), lalu naik. Sama dengan Mover::danger
        const u = (((ms / 1000 / m.period + m.phase) % 1) + 1) % 1, p = this.pts[m.seg]
        const h = u < 0.6 ? 1 : u < 0.67 ? 1 - ((u - 0.6) / 0.07) ** 2 : u < 0.86 ? 0 : smooth(0.86, 1, u)
        m.g.position.set(p.x + p.rx * m.amp + (u > 0.5 && u < 0.6 ? Math.sin(t * 60) * 0.14 : 0), p.y + h * 7, p.z + p.rz * m.amp)
        m.spot.material.opacity = u > 0.3 && u < 0.86 ? 0.25 + smooth(0.3, 0.6, u) * 0.45 : 0.12
        continue
      }
      const w = (PI * 2 * ms) / 1000 / m.period + m.phase, lat = m.amp * Math.sin(w), p = this.pts[m.seg]
      m.g.position.set(p.x + p.rx * lat, p.y + (m.roll ? m.r : Math.abs(Math.sin(t * 9)) * 0.22), p.z + p.rz * lat)
      if (m.roll) m.g.setRotationFromAxisAngle(V.set(p.rz, 0, -p.rx), lat / m.r)
      else m.g.rotation.set(0, Math.atan2(p.rx, p.rz) + ((1 - Math.max(-1, Math.min(1, Math.cos(w) * 4))) / 2) * PI, Math.sin(t * 9) * 0.06)
    }
  }
  dispose() {
    this.group.traverse((o) => {
      o.geometry?.dispose()
      if (o.isInstancedMesh) o.dispose()
      for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose() }
    })
  }
}
