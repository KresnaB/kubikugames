// Meja biliar, bola, stik, lampu gantung, dan ruangannya. Semua bentuk dan gambar dibuat dengan kode.
// Satuan 1 = 10 cm; y = 0 permukaan kain; sumbu panjang meja = x. Ukurannya sama dengan src/games/biliar_fisika.rs.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PI = Math.PI
export const K = 10, R = 0.28575, PX = 12.7, PZ = 6.35, KEPALA = -6.35, KAKI = 6.35
const SUDUT = 0.88, TENGAH = 0.68, BIBIR = 0.6 // mulut lubang
/** pusat lubang, urut seperti di server */
export const LUBANG = [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([x, z]) => (x ? [x * (PX + 0.3), z * (PZ + 0.3), 0.62] : [0, z * (PZ + 0.52), 0.58]))
const LUAR = { x: PX + 2.05, z: PZ + 2.05 } // tepi luar bingkai
export const WARNA = ['#f6f1e4', '#f2b705', '#1c4fb8', '#d6241f', '#5a2a91', '#ee6a12', '#0c7a45', '#8a1c22', '#141416']

const kanvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
let bibit = 7
const acak = () => { bibit = (bibit * 16807) % 2147483647; return bibit / 2147483647 }
const HURUF = '"Helvetica Neue", Arial, sans-serif'

// ---------- gambar ----------
/** kulit bola: peta silinder; angka di dua sisi berlawanan, belang mengitari khatulistiwa */
function kulitBola(n, W) {
  const H = W / 2, [c, x] = kanvas(W, H), w = WARNA[n > 8 ? n - 8 : n], gading = '#f6f1e4'
  x.fillStyle = n > 8 ? gading : w; x.fillRect(0, 0, W, H)
  if (n > 8) { x.fillStyle = w; x.fillRect(0, H * 0.235, W, H * 0.53) }
  if (!n) { // titik ukur merah bola putih: putarannya terbaca
    x.fillStyle = '#c8201c'
    for (const [u, v] of [[0.25, 0.5], [0.75, 0.5], [0, 0.5], [0.5, 0.5], [1, 0.5]]) { x.beginPath(); x.ellipse(u * W, v * H, W * 0.013, W * 0.013, 0, 0, 7); x.fill() }
    for (const v of [0, 1]) x.fillRect(0, v * H - H * 0.022, W, H * 0.044)
    return c
  }
  for (const u of [0.25, 0.75]) {
    x.fillStyle = gading; x.beginPath(); x.arc(u * W, H / 2, H * 0.165, 0, 7); x.fill()
    x.fillStyle = '#17161a'; x.font = `700 ${H * (n > 9 ? 0.19 : 0.23)}px ${HURUF}`; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.fillText(n, u * W, H * 0.508)
    if (n === 6 || n === 9) x.fillRect(u * W - H * 0.05, H * 0.6, H * 0.1, H * 0.014)
  }
  return c
}
/** gambar bola datar untuk papan skor */
const ikon = new Map()
export function ikonBola(n) {
  if (!ikon.has(n)) {
    const S = 96, [c, x] = kanvas(S), m = S / 2, r = m - 3, w = WARNA[n > 8 ? n - 8 : n]
    x.save(); x.beginPath(); x.arc(m, m, r, 0, 7); x.clip()
    x.fillStyle = n > 8 || !n ? '#f6f1e4' : w; x.fillRect(0, 0, S, S)
    if (n > 8) { x.fillStyle = w; x.fillRect(0, S * 0.24, S, S * 0.52) }
    if (n) { x.fillStyle = '#f6f1e4'; x.beginPath(); x.arc(m, m, S * 0.235, 0, 7); x.fill(); x.fillStyle = '#17161a'; x.font = `800 ${S * (n > 9 ? 0.3 : 0.36)}px ${HURUF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, m, m + S * 0.02) }
    const g = x.createRadialGradient(S * 0.36, S * 0.28, 2, m, m, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.28, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)')
    x.fillStyle = g; x.fillRect(0, 0, S, S); x.restore()
    ikon.set(n, c.toDataURL())
  }
  return ikon.get(n)
}
function gambarKain(W) {
  const LX = PX + 1.2, LZ = PZ + 1.2, H = Math.round((W * LZ) / LX), [c, x] = kanvas(W, H), k = W / (LX * 2); bibit = 3
  x.setTransform(k, 0, 0, k, W / 2, H / 2)
  x.fillStyle = '#12704f'; x.fillRect(-LX, -LZ, LX * 2, LZ * 2)
  for (const s of [-1, 1]) { const g = x.createRadialGradient(s * 5.6, 0, 0.5, s * 5.6, 0, 11); g.addColorStop(0, 'rgba(70,190,135,.28)'); g.addColorStop(1, 'rgba(0,40,30,.18)'); x.fillStyle = g; x.fillRect(-LX, -LZ, LX * 2, LZ * 2) }
  // garis kepala, titik kepala, titik kaki, dan bekas kapur tipis
  x.strokeStyle = 'rgba(232,255,244,.34)'; x.lineWidth = 0.045; x.beginPath(); x.moveTo(KEPALA, -PZ); x.lineTo(KEPALA, PZ); x.stroke()
  for (const q of [KEPALA, 0, KAKI]) { x.fillStyle = q ? 'rgba(10,20,18,.85)' : 'rgba(10,20,18,.4)'; x.beginPath(); x.arc(q, 0, 0.1, 0, 7); x.fill() }
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(215,240,255,${0.015 + acak() * 0.035})`; x.lineWidth = 0.03 + acak() * 0.05; const a = (acak() - 0.5) * 20, b = (acak() - 0.5) * 10, t = acak() * 7, l = 0.3 + acak() * 1.3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke() }
  const [cn, n] = kanvas(256), im = n.createImageData(256, 256), d = im.data
  for (let i = 0; i < d.length; i += 4) { const v = acak() - 0.5; d[i] = d[i + 1] = d[i + 2] = v > 0 ? 210 : 0; d[i + 3] = Math.abs(v) * 34 }
  n.putImageData(im, 0, 0)
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(cn, 'repeat'); x.fillRect(0, 0, W, H)
  return c
}
function gambarKayu(W, H, dasar = '#4b2616', terang = '168,98,54') {
  const [c, x] = kanvas(W, H); bibit = 11
  x.fillStyle = dasar; x.fillRect(0, 0, W, H)
  for (let i = 0; i < H * 1.2; i++) {
    const y = acak() * H, a = acak() * 6, f = 1 + Math.floor(acak() * 2), t = acak() * 7
    x.strokeStyle = acak() < 0.6 ? `rgba(18,7,3,${0.08 + acak() * 0.26})` : `rgba(${terang},${0.05 + acak() * 0.17})`; x.lineWidth = 0.5 + acak() * 1.8
    for (const o of [-H, 0, H]) { x.beginPath(); for (let q = 0; q <= W; q += W / 32) x.lineTo(q, y + o + Math.sin((q / W) * PI * 2 * f + t) * a); x.stroke() }
  }
  return c
}
function gambarLantai(S) {
  const [c, x] = kanvas(S); bibit = 23
  const k = S / 120; x.setTransform(k, 0, 0, k, S / 2, S / 2); x.fillStyle = '#1b100b'; x.fillRect(-60, -60, 120, 120)
  for (let i = -60, n = 0; i < 60; i += 3, n++) for (let j = -66 + (n % 4) * 5; j < 60; j += 18) { x.fillStyle = `rgba(${acak() < 0.55 ? '150,84,44' : '4,2,1'},${0.06 + acak() * 0.2})`; x.fillRect(j, i, 17.9, 2.92) }
  // permadani di bawah meja
  const p = (r, w) => { x.fillStyle = w; x.fillRect(-26 - r, -17 - r, 52 + r * 2, 34 + r * 2) }
  p(0, '#8d6a35'); p(-0.5, '#3a0f17'); p(-2.4, '#8d6a35'); p(-2.7, '#24090f'); x.strokeStyle = 'rgba(190,140,70,.4)'; x.lineWidth = 0.18
  for (let i = -23; i <= 23; i += 2) for (const z of [-15.7, 15.7]) { x.save(); x.translate(i, z); x.rotate(PI / 4); x.strokeRect(-0.55, -0.55, 1.1, 1.1); x.restore() }
  const g = x.createRadialGradient(0, 0, 8, 0, 0, 62); g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(0.24, 'rgba(0,0,0,.3)'); g.addColorStop(0.42, 'rgba(0,0,0,.18)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(-60, -60, 120, 120)
  return c
}
/** dinding bar: bata, rak botol berlampu, papan skor kapur, dan neon orisinal */
function gambarDinding(W, H, jenis) {
  const [c, x] = kanvas(W, H); bibit = 41 + jenis
  x.fillStyle = '#150b09'; x.fillRect(0, 0, W, H)
  const bh = H / 34, bw = W / 46
  for (let i = 0; i < 34; i++) for (let j = -1; j < 47; j++) { const a = acak(); x.fillStyle = `rgba(${a < 0.5 ? '120,52,34' : a < 0.8 ? '84,36,26' : '150,76,48'},${0.2 + acak() * 0.28})`; x.fillRect((j + (i % 2) / 2) * bw + 1, i * bh + 1, bw - 2, bh - 2) }
  x.fillStyle = '#1d0f0a'; x.fillRect(0, H * 0.72, W, H * 0.28); x.fillStyle = '#3a2114'; x.fillRect(0, H * 0.71, W, H * 0.018)
  for (let j = 0; j < 14; j++) { x.strokeStyle = 'rgba(120,70,38,.4)'; x.lineWidth = 2; x.strokeRect((j + 0.1) * W / 14, H * 0.76, W * 0.8 / 14, H * 0.19) }
  const sinar = (a, b, r, w) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, w); g.addColorStop(1, w.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2) }
  const neon = (f, w, l) => { x.save(); x.lineCap = x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter'; for (const [lw, a] of [[l * 7, 0.07], [l * 4, 0.14], [l * 2, 0.35]]) { x.strokeStyle = w; x.globalAlpha = a; x.lineWidth = lw; x.beginPath(); f(); x.stroke() } x.globalAlpha = 1; x.strokeStyle = '#fff6ee'; x.lineWidth = l * 0.8; x.beginPath(); f(); x.stroke(); x.restore() }
  if (jenis === 0) { // rak botol
    x.globalCompositeOperation = 'lighter'; sinar(W / 2, H * 0.42, W * 0.34, 'rgba(255,150,60,.5)'); x.globalCompositeOperation = 'source-over'
    for (let r = 0; r < 3; r++) {
      const y = H * (0.3 + r * 0.14)
      for (let i = 0; i < 34; i++) { const px = W * 0.2 + (i * W * 0.6) / 34, h = H * (0.07 + acak() * 0.035), w = W * 0.0085; x.fillStyle = `hsla(${[28, 42, 12, 140, 200][Math.floor(acak() * 5)]},${50 + acak() * 40}%,${24 + acak() * 30}%,.92)`; x.beginPath(); x.roundRect(px, y - h * 0.7, w, h * 0.7, 3); x.roundRect(px + w * 0.32, y - h, w * 0.36, h * 0.4, 2); x.fill(); x.fillStyle = 'rgba(255,235,200,.35)'; x.fillRect(px + w * 0.18, y - h * 0.62, w * 0.14, h * 0.5) }
      x.fillStyle = '#5b341e'; x.fillRect(W * 0.18, y, W * 0.64, H * 0.012)
    }
  } else if (jenis === 1) { // neon bola dan stik bersilang
    const a = W / 2, b = H * 0.36, r = H * 0.13
    x.globalCompositeOperation = 'lighter'; sinar(a, b, H * 0.6, 'rgba(255,60,90,.3)'); x.globalCompositeOperation = 'source-over'
    neon(() => { for (const s of [-1, 1]) { x.moveTo(a - s * r * 2.6, b + r * 1.5); x.lineTo(a - s * r * 0.9, b + r * 0.5); x.moveTo(a + s * r * 0.95, b - r * 0.55); x.lineTo(a + s * r * 2.6, b - r * 1.5) } }, '#ffb13c', H / 90)
    neon(() => { x.arc(a, b, r, 0, 7); x.moveTo(a + r * 0.42, b); x.arc(a, b, r * 0.42, 0, 7) }, '#ff3d6e', H / 80)
  } else { // dua papan kapur dan lampu dinding
    for (const q of [0.3, 0.7]) { x.fillStyle = '#4a2a18'; x.fillRect(W * q - W * 0.1, H * 0.2, W * 0.2, H * 0.34); x.fillStyle = '#1d2b28'; x.fillRect(W * q - W * 0.093, H * 0.215, W * 0.186, H * 0.31); x.strokeStyle = 'rgba(235,240,230,.55)'; x.lineWidth = 2.5; for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const u = W * (q - 0.08 + j * 0.033), v = H * (0.26 + i * 0.06); x.beginPath(); for (let k = 0; k < 4; k++) { x.moveTo(u + k * 5, v); x.lineTo(u + k * 5, v + H * 0.034) } x.moveTo(u - 3, v + H * 0.03); x.lineTo(u + 19, v + 4); x.stroke() } }
    x.globalCompositeOperation = 'lighter'; for (const q of [0.12, 0.5, 0.88]) sinar(W * q, H * 0.3, H * 0.4, 'rgba(255,160,80,.5)'); x.globalCompositeOperation = 'source-over'
  }
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(4,2,2,.75)'); g.addColorStop(0.3, 'rgba(4,2,2,.1)'); g.addColorStop(0.7, 'rgba(4,2,2,.15)'); g.addColorStop(1, 'rgba(4,2,2,.5)'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  return c
}

// ---------- bentuk ----------
function gabung(bagian) {
  const c = new THREE.Color(), l = bagian.map(([geo, w, p = [0, 0, 0], r = [0, 0, 0]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, col = new Float32Array(n * 3)
    c.set(w); for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1)))
    const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]); o.setAttribute('color', new THREE.BufferAttribute(col, 3)); return o
  })
  const g = mergeGeometries(l); l.forEach((o) => o.dispose()); return g
}
/** karet: penampang miring dengan hidung tipis, kedua ujungnya membelok masuk lubang. Digambar untuk sisi +z lalu diputar */
function karetGeo(x0, x1, b0, b1) {
  // titik atas: hidung (tepi main) dan belakang; b = geseran ujung hidung ke belakang (bibir lubang)
  const d = 0.95, h1 = 0.36, h0 = 0.2, T = [[x0, 0], [x1, 0], [x1 + b1[0], b1[1]], [x0 - b0[0], b0[1]]]
  const P = [], tri = (...q) => P.push(...q.flat()), A = (p, y) => [p[0], y, p[1]]
  const [n0, n1, r1, r0] = T, bel = [[x1 + b1[0], d], [x0 - b0[0], d]], naik = 0.07
  const quad = (a, b, c, e) => { tri(a, b, c); tri(a, c, e) }
  quad(A(n0, h1), A(r0, h1 + naik), A(r1, h1 + naik), A(n1, h1)) // atas depan
  quad(A(r0, h1 + naik), A(bel[1], h1 + naik), A(bel[0], h1 + naik), A(r1, h1 + naik))
  const kaki = (p, k) => [p[0], 0, p[1] + k]
  quad(A(n1, h1), A(n1, h0), A(n0, h0), A(n0, h1)) // hidung
  quad(A(n1, h0), kaki(n1, 0.2), kaki(n0, 0.2), A(n0, h0))
  quad(A(r1, h1 + naik), kaki(r1, 0), kaki(n1, 0.2), A(n1, h1)); tri(A(n1, h1), kaki(n1, 0.2), A(n1, h0))
  quad(A(n0, h1), kaki(n0, 0.2), kaki(r0, 0), A(r0, h1 + naik)); tri(A(n0, h1), A(n0, h0), kaki(n0, 0.2))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals()
  const u = new Float32Array((P.length / 3) * 2); for (let i = 0; i < P.length / 3; i++) { u[i * 2] = P[i * 3] / 27; u[i * 2 + 1] = P[i * 3 + 2] / 14 + 0.5 } g.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return g
}

export function buatMeja({ low = false } = {}) {
  const group = new THREE.Group(), buang = []
  const punya = (o) => (buang.push(o), o)
  const tekstur = (c, aniso = 4) => { const t = punya(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t }
  const std = (o) => punya(new THREE.MeshStandardMaterial(o))
  const jala = (geo, mat, teduh = false, terima = false, ke = group) => { const m = new THREE.Mesh(punya(geo), mat); m.castShadow = teduh; m.receiveShadow = terima; ke.add(m); return m }
  const seg = low ? 20 : 36

  // ----- kain berlubang -----
  const kain = tekstur(gambarKain(low ? 1024 : 2048), 8), LX = PX + 1.2, LZ = PZ + 1.2
  const mKain = std({ map: kain, roughness: 0.96, envMapIntensity: 0.35 }), mKaret = std({ color: '#0f6a49', roughness: 0.92, envMapIntensity: 0.35, side: THREE.DoubleSide })
  const s = new THREE.Shape(); s.moveTo(-LX, -LZ); s.lineTo(LX, -LZ); s.lineTo(LX, LZ); s.lineTo(-LX, LZ)
  for (const [x, z, r] of LUBANG) { const h = new THREE.Path(); h.absarc(x, -z, r, 0, PI * 2, true); s.holes.push(h) }
  const gk = new THREE.ShapeGeometry(s, seg).rotateX(-PI / 2), pk = gk.attributes.position; for (let i = 0; i < pk.count; i++) gk.attributes.uv.setXY(i, pk.getX(i) / (LX * 2) + 0.5, 0.5 - pk.getZ(i) / (LZ * 2))
  jala(gk, mKain, false, true)
  // ----- karet -----
  const bs = [BIBIR * Math.cos(0.66), BIBIR * Math.sin(0.66)], bt = [BIBIR * Math.cos(1.31), BIBIR * Math.sin(1.31)], krt = []
  for (const sz of [0, PI]) for (const k of [0, 1]) { const a = k ? TENGAH : -(PX - SUDUT), b = k ? PX - SUDUT : -TENGAH; krt.push(karetGeo(a, b, k ? bt : bs, k ? bs : bt).translate(0, 0, PZ).rotateY(sz)) }
  for (const sx of [1, -1]) krt.push(karetGeo(-(PZ - SUDUT), PZ - SUDUT, bs, bs).translate(0, 0, PX).rotateY((sx * PI) / 2))
  jala(mergeGeometries(krt), mKaret, true, true); krt.forEach((g) => g.dispose())

  // ----- bingkai kayu: satu bentuk dengan enam cekungan lubang -----
  const kayu = tekstur(gambarKayu(1024, 512), 8); kayu.wrapS = kayu.wrapT = THREE.RepeatWrapping
  const mKayu = punya(new THREE.MeshPhysicalMaterial({ map: kayu, roughness: 0.38, envMapIntensity: 0.9, clearcoat: low ? 0 : 0.5, clearcoatRoughness: 0.18 }))
  const b = new THREE.Shape(), rs = 1.05; b.moveTo(-LUAR.x + rs, -LUAR.z); b.lineTo(LUAR.x - rs, -LUAR.z); b.absarc(LUAR.x - rs, -LUAR.z + rs, rs, -PI / 2, 0); b.lineTo(LUAR.x, LUAR.z - rs); b.absarc(LUAR.x - rs, LUAR.z - rs, rs, 0, PI / 2); b.lineTo(-LUAR.x + rs, LUAR.z); b.absarc(-LUAR.x + rs, LUAR.z - rs, rs, PI / 2, PI); b.lineTo(-LUAR.x, -LUAR.z + rs); b.absarc(-LUAR.x + rs, -LUAR.z + rs, rs, PI, PI * 1.5)
  // tepi dalam: lurus di belakang karet, melengkung mengitari tiap lubang
  const q = new THREE.Path(), dx = PX + 0.93, dz = PZ + 0.93, t = [], busur = (x, z, r, a0, a1) => { const n = low ? 8 : 16; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; t.push([x + Math.cos(a) * r, z + Math.sin(a) * r]) } }
  const rl = 0.72, potong = (d, p) => Math.acos(Math.min(1, Math.max(-1, (d - p) / rl)))
  const [cx, cz] = [PX + 0.3, PZ + 0.3], ux = potong(dx, cx), uz = potong(dz, cz), ut = potong(dz, PZ + 0.52)
  // koordinat bentuk (x, y=-z); berjalan melawan arah jarum jam
  busur(cx, cz, rl, -ux, PI / 2 + uz); busur(0, PZ + 0.52, rl, PI / 2 - ut, PI / 2 + ut); busur(-cx, cz, rl, PI / 2 - uz, PI + ux)
  busur(-cx, -cz, rl, PI - ux, PI * 1.5 + uz); busur(0, -PZ - 0.52, rl, PI * 1.5 - ut, PI * 1.5 + ut); busur(cx, -cz, rl, PI * 1.5 - uz, PI * 2 + ux)
  t.forEach(([x, z], i) => (i ? q.lineTo(x, z) : q.moveTo(x, z))); b.holes.push(q)
  const gb = new THREE.ExtrudeGeometry(b, { depth: 0.5, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: low ? 2 : 4, curveSegments: low ? 8 : 16 }).rotateX(-PI / 2).translate(0, -0.13, 0)
  const pb = gb.attributes.position; for (let i = 0; i < pb.count; i++) { const x = pb.getX(i), z = pb.getZ(i), pendek = Math.abs(x) > PX + 0.9 && Math.abs(z) < PZ + 1.1; gb.attributes.uv.setXY(i, pendek ? z / 9 : x / 9, (pendek ? x : z) / 4.5 + pb.getY(i) * 0.3) }
  jala(gb, mKayu, true, true)
  // ----- lubang: kantong kulit, cincin logam -----
  const mKulit = std({ color: '#0b0808', roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.3 }), mLogam = std({ color: '#d9b26a', metalness: 1, roughness: 0.24 })
  const kantong = [], dasar = [], cincin = []
  for (const [x, z, r] of LUBANG) {
    kantong.push(new THREE.CylinderGeometry(r + 0.1, r * 0.72, 1.5, seg, 1, true).translate(x, -0.75, z))
    dasar.push(new THREE.CircleGeometry(r, seg).rotateX(-PI / 2).translate(x, -1.45, z))
    const a = Math.atan2(z, x || 0), b2 = x ? 1.9 : 1.15
    cincin.push(new THREE.TorusGeometry(rl + 0.02, 0.075, low ? 6 : 10, seg, b2 * 2).rotateX(PI / 2).rotateY(-(a - b2)).translate(x, 0.47, z))
  }
  jala(mergeGeometries(kantong), mKulit, false, true); jala(mergeGeometries(dasar), punya(new THREE.MeshBasicMaterial({ color: '#050303' }))); jala(mergeGeometries(cincin), mLogam, true); [...kantong, ...dasar, ...cincin].forEach((g) => g.dispose())
  // ----- titik bidik di bingkai -----
  const gi = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 4).rotateY(PI / 4), sisi = []
  for (const z of [-1, 1]) for (const i of [-3, -2, -1, 1, 2, 3]) sisi.push([(i * PX) / 4, z * (PZ + 1.5)])
  for (const x of [-1, 1]) for (const i of [-1, 0, 1]) sisi.push([x * (PX + 1.5), (i * PZ) / 2])
  jala(mergeGeometries(sisi.map(([x, z]) => gi.clone().translate(x, 0.475, z))), std({ color: '#fff4d8', roughness: 0.2, metalness: 0.1, emissive: '#3a3020' })); gi.dispose()
  // ----- badan & kaki -----
  const badan = [[new RoundedBoxGeometry(LUAR.x * 2 - 2.4, 1, LUAR.z * 2 - 2.4, 2, 0.15), '#9a8d84', [0, -2.2, 0]]]
  // papan samping saja: bagian dalamnya terbuka supaya lubang terlihat dalam
  for (const q of [-1, 1]) badan.push([new RoundedBoxGeometry(LUAR.x * 2 - 0.5, 1.6, 0.5, 2, 0.12), '#ffffff', [0, -1.02, q * (LUAR.z - 0.5)]], [new RoundedBoxGeometry(0.6, 1.6, LUAR.z * 2 - 0.6, 2, 0.12), '#ffffff', [q * (LUAR.x - 0.55), -1.02, 0]])
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = [x * (PX - 1.1), 0, z * (PZ - 0.6)]; badan.push([new RoundedBoxGeometry(2.1, 1, 2.1, 2, 0.15), '#ffffff', [p[0], -2.6, p[2]]], [new THREE.CylinderGeometry(0.85, 0.55, 4, low ? 12 : 24), '#ffffff', [p[0], -5, p[2]]], [new THREE.SphereGeometry(0.75, 16, 10), '#ffffff', [p[0], -7.2, p[2]]]) }
  const mBadan = std({ map: kayu, vertexColors: true, roughness: 0.45, envMapIntensity: 0.7 }); jala(gabung(badan), mBadan, false, true)

  // ----- ruangan -----
  const y0 = -7.9, lantai = jala(new THREE.PlaneGeometry(120, 120).rotateX(-PI / 2).translate(0, y0, 0), std({ map: tekstur(gambarLantai(low ? 1024 : 2048), 8), roughness: 0.55, envMapIntensity: 0.3 }))
  lantai.receiveShadow = false
  const dw = low ? 1024 : 2048
  ;[[0, 0], [PI / 2, 1], [PI, 2], [-PI / 2, 1]].forEach(([a, j], i) => { const jarak = i % 2 ? 46 : 38, w = i % 2 ? 76 : 92; const m = jala(new THREE.PlaneGeometry(w, 34), punya(new THREE.MeshBasicMaterial({ map: tekstur(gambarDinding(dw, dw / 2, j), 2), color: new THREE.Color(1.9, 1.75, 1.6) }))); m.position.set(-Math.sin(a) * jarak, y0 + 17, -Math.cos(a) * jarak); m.rotation.y = a })
  // ----- lampu gantung tiga kap -----
  const lampu = new THREE.Group(), kap = [], mKap = punya(new THREE.MeshStandardMaterial({ color: '#0d5138', roughness: 0.25, metalness: 0.2, side: THREE.DoubleSide, envMapIntensity: 1.1 }))
  const pipa = [[new THREE.CylinderGeometry(0.09, 0.09, 15, 10).rotateZ(PI / 2), '#d9b26a', [0, 12.6, 0]], ...[-4, 4].map((x) => [new THREE.CylinderGeometry(0.05, 0.05, 14, 8), '#d9b26a', [x, 19.5, 0]])]
  for (const x of [-6.6, 0, 6.6]) { kap.push(new THREE.CylinderGeometry(0.45, 2.1, 1.5, seg, 1, true).translate(x, 11.4, 0)); pipa.push([new THREE.SphereGeometry(0.42, 16, 10), '#d9b26a', [x, 12.25, 0]], [new THREE.TorusGeometry(2.1, 0.05, 6, seg).rotateX(PI / 2), '#d9b26a', [x, 10.65, 0]]) }
  jala(mergeGeometries(kap), mKap, false, false, lampu); kap.forEach((g) => g.dispose())
  jala(gabung(pipa), std({ vertexColors: true, metalness: 1, roughness: 0.25 }), false, false, lampu)
  jala(mergeGeometries([-6.6, 0, 6.6].map((x) => new THREE.SphereGeometry(0.62, 16, 12).translate(x, 11, 0))), punya(new THREE.MeshBasicMaterial({ color: '#fff3d6' })), false, false, lampu)
  group.add(lampu)

  // ----- bola -----
  const gBola = punya(new THREE.SphereGeometry(R, low ? 24 : 40, low ? 16 : 28)), bola = []
  for (let n = 0; n < 16; n++) {
    const m = new THREE.Mesh(gBola, punya(new THREE.MeshPhysicalMaterial({ map: tekstur(kulitBola(n, low ? 256 : 512), 4), roughness: 0.09, envMapIntensity: 0.85, clearcoat: low ? 0 : 0.6, clearcoatRoughness: 0.04 })))
    m.castShadow = true; m.receiveShadow = !low; m.visible = false; bola.push(m); group.add(m)
  }
  // bayangan sentuh di bawah tiap bola
  const [cb, xb] = kanvas(64), gr = xb.createRadialGradient(32, 32, 3, 32, 32, 31); gr.addColorStop(0, 'rgba(0,12,8,.85)'); gr.addColorStop(0.35, 'rgba(0,12,8,.5)'); gr.addColorStop(1, 'rgba(0,12,8,0)'); xb.fillStyle = gr; xb.fillRect(0, 0, 64, 64)
  const teduh = new THREE.InstancedMesh(punya(new THREE.PlaneGeometry(R * 3.1, R * 3.1).rotateX(-PI / 2)), punya(new THREE.MeshBasicMaterial({ map: tekstur(cb), transparent: true, depthWrite: false })), 16); teduh.frustumCulled = false; teduh.renderOrder = 1; group.add(teduh)

  // ----- stik: ujung di titik nol, memanjang ke -x -----
  const stik = new THREE.Group(), L = 14.5, jari = (d) => 0.062 + (0.15 - 0.062) * (d / L)
  const ruas = (d0, d1, w) => [new THREE.CylinderGeometry(jari(d1), jari(d0), d1 - d0, low ? 10 : 18).rotateZ(PI / 2), w, [-(d0 + d1) / 2, 0, 0]]
  jala(gabung([ruas(0, 0.09, '#2f6fb0'), ruas(0.09, 0.32, '#f7f3ea'), ruas(0.32, 7.3, '#d9b27c'), ruas(7.3, 7.42, '#e8c46a'), ruas(7.42, 9.4, '#2a1410'), ruas(9.4, 9.5, '#e8c46a'), ruas(9.5, 12.4, '#1b1b22'), ruas(12.4, 12.5, '#e8c46a'), ruas(12.5, 14.3, '#5a1620'), ruas(14.3, L, '#0c0c0e')]), std({ vertexColors: true, roughness: 0.28, envMapIntensity: 0.9 }), true, false, stik)
  group.add(stik)

  let env = null
  const pasangLampu = (scene, renderer) => {
    const st = new THREE.Scene(), tmp = [], papan = (w, h, warna, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(warna).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); st.add(m); tmp.push(m) }
    st.background = new THREE.Color('#1a1210')
    for (const x of [-6, 0, 6]) papan(3, 3, '#fff0d0', 16, [x, 9, 0]) // pantulan tiga lampu di bola
    papan(30, 5, '#ff9a50', 1.3, [0, 2, -24]); papan(20, 4, '#ff5a7a', 0.8, [24, 3, 0]); papan(20, 4, '#5aa0ff', 0.5, [-24, 3, 0]); papan(40, 40, '#0d4a36', 0.7, [0, -6, 0])
    const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(st, 0.01); pm.dispose(); tmp.forEach((m) => { m.geometry.dispose(); m.material.dispose() })
    scene.environment = env.texture; scene.environmentIntensity = 0.6
    scene.add(new THREE.HemisphereLight('#ffe9cc', '#12382b', 0.5))
    const sun = new THREE.DirectionalLight('#fff0d8', 2.3); sun.position.set(-2.5, 24, 3); sun.castShadow = true
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -15.5, right: 15.5, top: 9, bottom: -9, near: 5, far: 32 }); sun.shadow.radius = 3; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02
    scene.add(sun)
    for (const x of [-6.6, 6.6]) { const p = new THREE.PointLight('#ffdca6', 60, 26, 2); p.position.set(x, 9.6, 0); scene.add(p) }
  }
  return { group, bola, teduh, stik, lampu, pasangLampu, dispose() { buang.forEach((o) => o.dispose()); teduh.dispose(); env?.dispose() } }
}
