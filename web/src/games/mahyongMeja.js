// Meja mahyong otomatis + ruang lounge malam. Semua bentuk & tekstur dibuat dengan kode.
// Satuan & tata letak: y = 0 permukaan kain, sisi 0 = +z, tiap sisi berikutnya diputar +90 derajat terhadap y.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PI = Math.PI, KAIN = 14.6
const CELAH = { x0: -9.7, x1: 8.5, z0: 9.22, z1: 10.68 } // celah tembok sisi 0
const LUBANG = 2.72 // setengah sisi lubang tengah
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const halus = (k) => k * k * (3 - 2 * k)
const HURUF = '"Plus Jakarta Sans", "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans CJK TC", "Microsoft JhengHei", "PingFang TC", sans-serif'

// ---------- geometri ----------
const mat4 = (p = [0, 0, 0], r = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1))
const putar = (i) => new THREE.Matrix4().makeRotationY((i * PI) / 2)

/** Gabung [geometri, warna | (x,y,z)=>warna, posisi?, rotasi?]; uv dipertahankan. empat = ulangi di keempat sisi */
function gabung(bagian, empat = []) {
  const c = new THREE.Color(), hasil = []
  const pasang = ([geo, warna, p, r], sisi) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    if (p) g.applyMatrix4(mat4(p, r))
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.set(typeof warna === 'function' ? warna(pos.getX(i), pos.getY(i), pos.getZ(i)) : warna).toArray(col, i * 3)
    if (sisi) g.applyMatrix4(putar(sisi))
    const o = new THREE.BufferGeometry()
    o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal)
    o.setAttribute('uv', g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    o.setAttribute('color', new THREE.BufferAttribute(col, 3))
    hasil.push(o)
  }
  for (const b of bagian) pasang(b, 0)
  for (const b of empat) for (let s = 0; s < 4; s++) pasang(b, s)
  const g = mergeGeometries(hasil)
  hasil.forEach((o) => o.dispose()); for (const b of [...bagian, ...empat]) b[0].dispose()
  return g
}

/** Sapuan profil [[d, y], ...] (dalam -> luar lewat atas) mengitari persegi panjang membulat: inti hx*hz di (cx,cz),
 *  d = jarak dari inti = jari-jari sudut. hx = hz = 0 menjadi benda putar. */
function sapu(profil, hx, hz = hx, cx = 0, cz = 0, seg = 8, ulang = 12) {
  const st = [], P = [], N = [], U = [], I = [], dm = (profil[0][0] + profil.at(-1)[0]) / 2
  for (let k = 0; k < 4; k++) for (let j = 0; j <= seg; j++) {
    const a = ((k + j / seg) * PI) / 2, x = Math.round(Math.cos(a) * 1e6) / 1e6, z = Math.round(Math.sin(a) * 1e6) / 1e6
    st.push([k === 0 || k === 3 ? hx : -hx, k < 2 ? hz : -hz, x, z])
  }
  st.push(st[0])
  const nrm = profil.slice(1).map(([d, y], i) => { const dx = d - profil[i][0], dy = y - profil[i][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] })
  const rata = (i, j) => { const a = nrm[i], b = nrm[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.75) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l] }
  let v = 0
  for (let i = 0; i < nrm.length; i++) {
    const awal = P.length / 3, l = Math.hypot(profil[i + 1][0] - profil[i][0], profil[i + 1][1] - profil[i][1])
    let u = 0, px, pz
    for (const [ox, oz, x, z] of st) {
      const qx = ox + x * dm, qz = oz + z * dm
      if (px !== undefined) u += Math.hypot(qx - px, qz - pz)
      px = qx; pz = qz
      for (const [q, n, w] of [[profil[i], rata(i, i - 1), v], [profil[i + 1], rata(i, i + 1), v + l]]) {
        P.push(cx + ox + x * q[0], q[1], cz + oz + z * q[0]); N.push(x * n[0], n[1], z * n[0]); U.push(u / ulang, w / 3)
      }
    }
    for (let s = 0; s < st.length - 1; s++) { const a = awal + s * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    v += l
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  g.setIndex(I)
  return g
}

/** Jalur persegi membulat di bidang shape (x, -z) */
function kotakBulat(P, x0, x1, z0, z1, r) {
  const p = new P(), a = -z1, b = -z0
  p.moveTo(x0 + r, a); p.lineTo(x1 - r, a); if (r) p.absarc(x1 - r, a + r, r, -PI / 2, 0)
  p.lineTo(x1, b - r); if (r) p.absarc(x1 - r, b - r, r, 0, PI / 2)
  p.lineTo(x0 + r, b); if (r) p.absarc(x0 + r, b - r, r, PI / 2, PI)
  p.lineTo(x0, a + r); if (r) p.absarc(x0 + r, a + r, r, PI, PI * 1.5)
  return p
}
const uvDunia = (g, sx, sz, geser = 0) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / sx + geser, -p.getZ(i) / sz + geser); return g }
const datar = (shape, seg, y = 0) => new THREE.ShapeGeometry(shape, seg).rotateX(-PI / 2).translate(0, y, 0)

/** Empat titik (dalam-kiri, dalam-kanan, luar-kiri, luar-kanan) menjadi bidang miring menghadap sisi 0; uv = petak [u0,v0,u1,v1] dilihat lurus */
function trapesium(rd, yd, rl, yl, uv = [0, 0, 1, 1], tepi = 0) {
  const g = new THREE.BufferGeometry(), m = (yd - yl) / (rl - rd), l = Math.hypot(1, m), wd = rd - tepi, wl = rl - tepi
  const [u0, v0, u1, v1] = uv, U = (x) => u0 + (u1 - u0) * (x / (2 * wl) + 0.5)
  g.setAttribute('position', new THREE.Float32BufferAttribute([-wd, yd, rd, wd, yd, rd, -wl, yl, rl, wl, yl, rl], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(4).fill([0, 1 / l, m / l]).flat(), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([U(-wd), v1, U(wd), v1, U(-wl), v0, U(wl), v0], 2))
  g.setIndex([0, 2, 1, 1, 2, 3])
  return g
}

// ---------- tekstur ----------
const kanvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
let bibit = 7
const acak = () => { bibit = (bibit * 16807) % 2147483647; return bibit / 2147483647 }

/** Kabur kotak 2 arah x3 (ctx.filter tidak ada di Safari) */
function kabur(ctx, w, h, r) {
  const im = ctx.getImageData(0, 0, w, h), a = new Float32Array(im.data), b = new Float32Array(a.length)
  const lewat = (s, d, n, m, st, sl) => {
    for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++) {
      const o = j * sl + c; let jml = 0
      for (let i = -r; i <= r; i++) jml += s[o + clamp(i, 0, n - 1) * st]
      for (let i = 0; i < n; i++) { d[o + i * st] = jml / (2 * r + 1); jml += s[o + Math.min(n - 1, i + r + 1) * st] - s[o + Math.max(0, i - r) * st] }
    }
  }
  for (let k = 0; k < 3; k++) { lewat(a, b, w, h, 4, w * 4); lewat(b, a, h, w, w * 4, 4) }
  for (let i = 0; i < a.length; i += 4) { im.data[i] = a[i]; im.data[i + 1] = a[i + 1]; im.data[i + 2] = a[i + 2] }
  ctx.putImageData(im, 0, 0)
}

/** Kain: simetris 4 arah supaya landasan tembok (instance) menyatu tanpa sambungan */
function gambarKain(S) {
  const [c, x] = kanvas(S), k = S / (KAIN * 2); bibit = 3
  x.setTransform(k, 0, 0, k, S / 2, S / 2)
  const g = x.createRadialGradient(0, 0, 2, 0, 0, 20)
  g.addColorStop(0, '#0f5b53'); g.addColorStop(0.5, '#0b4b46'); g.addColorStop(1, '#062e2e')
  x.fillStyle = g; x.fillRect(-KAIN, -KAIN, KAIN * 2, KAIN * 2)
  // ornamen senada: kisi awan bersudut di empat kuadran
  const motif = (r, w, al) => {
    x.lineWidth = w; x.strokeStyle = `rgba(150,235,210,${al})`
    x.beginPath()
    for (let s = 0; s < 4; s++) { // satu sudut meander di tiap sisi medali
      x.save(); x.rotate((s * PI) / 2)
      x.moveTo(-r, -r * 0.42); x.lineTo(-r, -r); x.lineTo(-r * 0.42, -r); x.lineTo(-r * 0.42, -r * 0.7); x.lineTo(-r * 0.7, -r * 0.7); x.lineTo(-r * 0.7, -r * 0.42); x.lineTo(-r, -r * 0.42)
      x.moveTo(-r * 0.42, -r * 0.88); x.lineTo(r * 0.42, -r * 0.88)
      x.restore()
    }
    for (const q of [0.74, 0.69, 0.16]) { x.moveTo(r * q, 0); x.arc(0, 0, r * q, 0, PI * 2) }
    for (let s = 0; s < 8; s++) { // teratai: kelopak luar & dalam
      x.save(); x.rotate((s * PI) / 4)
      x.moveTo(0, -r * 0.65); x.quadraticCurveTo(r * 0.27, -r * 0.42, r * 0.06, -r * 0.16); x.moveTo(0, -r * 0.65); x.quadraticCurveTo(-r * 0.27, -r * 0.42, -r * 0.06, -r * 0.16)
      x.moveTo(0, -r * 0.5); x.quadraticCurveTo(r * 0.11, -r * 0.36, 0, -r * 0.2); x.quadraticCurveTo(-r * 0.11, -r * 0.36, 0, -r * 0.5)
      x.restore()
    }
    x.stroke()
  }
  for (let s = 0; s < 4; s++) {
    x.save(); x.rotate((s * PI) / 2); x.translate(6.05, 6.05); motif(2.25, 0.05, 0.12); x.restore()
    x.save(); x.rotate((s * PI) / 2); x.translate(12.45, 12.45); motif(1.05, 0.04, 0.1); x.restore()
  }
  // bayangan lembut dekat konsol & bingkai, lalu pantulan lampu garis yang hangat
  const lingkar = (r, sudut, lebar, warna, n = 14) => { x.strokeStyle = warna; for (let i = 1; i <= n; i++) { x.lineWidth = (lebar * 2 * i) / n; x.beginPath(); x.roundRect(-r, -r, r * 2, r * 2, sudut); x.stroke() } }
  lingkar(2.9, 0.6, 0.9, 'rgba(0,16,16,.05)')
  lingkar(KAIN, 1.4, 1.7, 'rgba(0,14,14,.045)')
  lingkar(KAIN, 1.4, 0.5, 'rgba(110,245,215,.022)')
  // tenunan sangat halus: ubin derau kecil diulang
  const [cn, n] = kanvas(256), im = n.createImageData(256, 256), d = im.data
  for (let y = 0, i = 0; y < 256; y++) for (let q = 0; q < 256; q++, i += 4) {
    const v = (((q >> 1) + (y >> 1)) & 1 ? 2.5 : -2.5) + (acak() - 0.5) * 8
    d[i] = d[i + 1] = d[i + 2] = v > 0 ? 200 : 0; d[i + 3] = Math.abs(v) * (v > 0 ? 1.5 : 3)
  }
  n.putImageData(im, 0, 0)
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(cn, 'repeat'); x.fillRect(0, 0, S, S)
  return c
}

function gambarKayu(W, H) {
  const [c, x] = kanvas(W, H); bibit = 11
  x.fillStyle = '#4a2c1b'; x.fillRect(0, 0, W, H)
  for (let i = 0; i < H * 1.1; i++) { // serat memanjang, periodik di x
    const y = acak() * H, a = acak() * 5, f = 1 + Math.floor(acak() * 2), t = acak() * 7, gelap = acak() < 0.62
    x.strokeStyle = gelap ? `rgba(20,9,4,${0.1 + acak() * 0.28})` : `rgba(150,92,52,${0.06 + acak() * 0.16})`
    x.lineWidth = 0.5 + acak() * 1.8
    for (const o of [-H, 0, H]) { x.beginPath(); for (let q = 0; q <= W; q += W / 32) x.lineTo(q, y + o + Math.sin((q / W) * PI * 2 * f + t) * a); x.stroke() }
  }
  return c
}

/** Lantai & perabot dilukis buram (seperti di luar fokus lensa). Bidang 150x150 satuan */
function gambarLantai(S) {
  const [c, x] = kanvas(S); bibit = 23
  const k = S / 150
  x.setTransform(k, 0, 0, k, S / 2, S / 2)
  x.fillStyle = '#2a170d'; x.fillRect(-75, -75, 150, 150)
  for (let i = -75, n = 0; i < 75; i += 5, n++) for (let j = -80 + (n % 3) * 9; j < 75; j += 26) { x.fillStyle = `rgba(${acak() < 0.5 ? '150,88,46' : '8,4,2'},${0.05 + acak() * 0.2})`; x.fillRect(j, i, 25.6, 4.7) }
  // permadani
  const cakram = (r, w) => { x.fillStyle = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill() }, cincin = (r, l, w) => { x.strokeStyle = w; x.lineWidth = l; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke() }
  cakram(45, '#0b2b2b'); cincin(43.4, 0.9, '#a97b3c'); cincin(39.5, 4.4, '#0f3f3d'); cincin(36, 0.5, '#8a6431'); cincin(33.5, 0.25, '#2f6a62')
  for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2; x.save(); x.rotate(a); x.translate(0, -39.5); x.rotate(PI / 4); x.strokeStyle = '#8f6a36'; x.lineWidth = 0.35; x.strokeRect(-1.1, -1.1, 2.2, 2.2); x.restore() }
  // cahaya bulan lewat jendela kisi
  x.save(); x.rotate(-0.42); x.translate(-38, -50)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { x.fillStyle = 'rgba(110,165,215,.2)'; x.fillRect(i * 9, j * 11, 8, 10); x.fillStyle = 'rgba(12,8,8,.35)'; x.fillRect(i * 9 + 2.4, j * 11, 0.6, 10); x.fillRect(i * 9 + 5, j * 11, 0.6, 10); x.fillRect(i * 9, j * 11 + 4.7, 8, 0.6) }
  x.restore()
  // kursi berlengan di empat sisi + bayangannya
  for (let s = 0; s < 4; s++) {
    x.save(); x.rotate((s * PI) / 2); x.translate(0, 29.5)
    x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.roundRect(-10, -9, 22, 22, 7); x.fill()
    x.fillStyle = '#2a1812'; x.beginPath(); x.roundRect(-9.6, -9.6, 19.2, 19.4, 6.5); x.fill()
    x.fillStyle = '#4b2d20'; x.beginPath(); x.roundRect(-6.8, -9.4, 13.6, 14.6, 3); x.fill()
    x.strokeStyle = 'rgba(12,6,4,.55)'; x.lineWidth = 0.35; x.beginPath(); for (const q of [-2.3, 2.3]) { x.moveTo(q, -9); x.lineTo(q, 5) } for (const q of [-4.6, 0.2]) { x.moveTo(-6.6, q); x.lineTo(6.6, q) } x.stroke()
    x.strokeStyle = '#7d4d35'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(-8.2, -6); x.lineTo(-8.2, 3); x.quadraticCurveTo(-8.2, 8, -3, 8); x.lineTo(3, 8); x.quadraticCurveTo(8.2, 8, 8.2, 3); x.lineTo(8.2, -6); x.stroke()
    x.restore()
  }
  // bayangan meja, kolam cahaya hangat, lalu gelap ke tepi
  const nyala = (px, pz, r, w) => { const g = x.createRadialGradient(px, pz, 0, px, pz, r); g.addColorStop(0, w); g.addColorStop(1, w.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(-75, -75, 150, 150) }
  nyala(0, 0, 30, 'rgba(0,0,0,.95)')
  x.globalCompositeOperation = 'lighter'
  for (const [a, b, r, w] of [[-52, 34, 24, 'rgba(210,125,50,.4)'], [54, -36, 26, 'rgba(210,125,50,.42)'], [48, 46, 18, 'rgba(180,100,42,.25)'], [0, 0, 62, 'rgba(120,76,42,.16)']]) nyala(a, b, r, w)
  x.globalCompositeOperation = 'source-over'
  x.fillStyle = 'rgba(6,3,2,.26)'; x.fillRect(-75, -75, 150, 150)
  const v = x.createRadialGradient(0, 0, 34, 0, 0, 82); v.addColorStop(0, 'rgba(6,3,2,0)'); v.addColorStop(1, 'rgba(6,3,2,.9)'); x.fillStyle = v; x.fillRect(-75, -75, 150, 150)
  x.setTransform(1, 0, 0, 1, 0, 0)
  kabur(x, S, S, Math.max(1, Math.round(S / 700)))
  return c
}

/** Dinding: panel kayu, jendela kisi, lampu kota bokeh di baliknya */
function gambarDinding(W, H) {
  const [c, x] = kanvas(W, H); bibit = 5
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c0807'); g.addColorStop(0.55, '#22150d'); g.addColorStop(1, '#0d0806'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const n = 8, w = W / n
  for (let i = 0; i < n; i++) {
    const X = i * w + w * 0.14, Y = H * 0.16, L = w * 0.72, T = H * 0.62
    x.save(); x.beginPath(); x.rect(X, Y, L, T); x.clip()
    const m = x.createLinearGradient(0, Y, 0, Y + T); m.addColorStop(0, '#081424'); m.addColorStop(1, '#1c2436'); x.fillStyle = m; x.fillRect(X, Y, L, T)
    for (let j = 0; j < 26; j++) { const r = 2 + acak() * W / 130; x.fillStyle = `rgba(${['255,190,105', '255,140,80', '120,190,235', '255,225,180'][Math.floor(acak() * 4)]},${0.1 + acak() * 0.3})`; x.beginPath(); x.arc(X + acak() * L, Y + T * (0.4 + acak() * 0.6), r, 0, 7); x.fill() }
    x.restore()
    x.strokeStyle = '#120a06'; x.lineWidth = W / 220; x.strokeRect(X, Y, L, T); x.lineWidth = W / 480; x.beginPath()
    for (let j = 1; j < 4; j++) { x.moveTo(X + (L * j) / 4, Y); x.lineTo(X + (L * j) / 4, Y + T) }
    for (let j = 1; j < 6; j++) { x.moveTo(X, Y + (T * j) / 6); x.lineTo(X + L, Y + (T * j) / 6) }
    x.stroke()
    const q = x.createRadialGradient(i * w, H * 0.4, 0, i * w, H * 0.4, w * 0.5); q.addColorStop(0, 'rgba(255,170,85,.5)'); q.addColorStop(1, 'rgba(255,150,70,0)'); x.fillStyle = q; x.fillRect(i * w - w / 2, 0, w, H)
  }
  kabur(x, W, H, Math.max(1, Math.round(W / 700)))
  return c
}

function gambarDadu(S) { // 6 petak berjajar: mata 1..6
  const [c, x] = kanvas(S * 6, S), t = [0.26, 0.5, 0.74]
  const letak = [[[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]]
  x.fillStyle = '#fbf8ef'; x.fillRect(0, 0, S * 6, S)
  letak.forEach((m, i) => m.forEach(([a, b]) => {
    const r = S * (i ? 0.1 : 0.19), X = (i + t[a]) * S, Y = t[b] * S
    x.fillStyle = i ? '#15161c' : '#d8202c'; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill()
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = S * 0.015; x.stroke()
  }))
  return c
}

function gambarPendar() { // cahaya batang giliran yang tumpah ke kain
  const [c, x] = kanvas(128, 64), im = x.createImageData(128, 64)
  for (let y = 0, i = 0; y < 64; y++) for (let q = 0; q < 128; q++, i += 4) { const u = Math.abs(q / 63.5 - 1), v = y / 63, k = (1 - halus(clamp((u - 0.35) / 0.65))) * (1 - v) ** 2.2; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * k; im.data[i + 3] = 255 }
  x.putImageData(im, 0, 0)
  return c
}

// ---------- dadu ----------
// urutan muka RoundedBox: +x -x +y -y +z -z, mata yang dilukis di tiap muka
const MUKA = [2, 5, 1, 6, 3, 4]
const ARAH = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Vector3(...v))
const ATAS = new THREE.Vector3(0, 1, 0)
const LAMA = 1.25, UKUR = 0.6 // lama gulir (detik), rusuk dadu

export function buatMeja({ low = false } = {}) {
  const group = new THREE.Group(), konsolG = new THREE.Group(), buang = []
  const punya = (o) => (buang.push(o), o)
  const tekstur = (c, aniso = 1) => { const t = punya(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? Math.min(aniso, 4) : aniso; return t }
  const jala = (geo, mat, { ke = group, teduh = false, terima = false } = {}) => { const m = new THREE.Mesh(punya(geo), mat); m.castShadow = teduh && !low; m.receiveShadow = terima && !low; ke.add(m); return m }
  const seg = low ? 6 : 14

  // ----- bahan -----
  const petaKain = tekstur(gambarKain(low ? 1024 : 2048), 8)
  const petaKayu = tekstur(gambarKayu(low ? 512 : 1024, 256), 8); petaKayu.wrapS = petaKayu.wrapT = THREE.RepeatWrapping
  const bahan = [], std = (o) => { const m = punya(new THREE.MeshStandardMaterial(o)); bahan.push(m); return m }
  const mKain = std({ map: petaKain, roughness: 0.95, envMapIntensity: 0.62 })
  const mRak = std({ map: petaKain, roughness: 0.95, envMapIntensity: 0.62, vertexColors: true })
  const mKayu = std({ map: petaKayu, roughness: 0.34, envMapIntensity: 0.75 })
  const mLogam = std({ vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1 })
  const mGelap = std({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.5 })
  const mKilap = std({ vertexColors: true, roughness: 0.16, metalness: 0.2, envMapIntensity: 0.6 })
  const mLed = punya(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  const KUNINGAN = '#d2a55c', BAJA = '#4d5a5c'

  // ----- kain dengan lubang sungguhan -----
  const bentuk = kotakBulat(THREE.Shape, -KAIN - 0.02, KAIN + 0.02, -KAIN - 0.02, KAIN + 0.02, 1.4)
  const { x0, x1, z0, z1 } = CELAH
  bentuk.holes.push(kotakBulat(THREE.Path, -LUBANG, LUBANG, -LUBANG, LUBANG, 0.5), kotakBulat(THREE.Path, x0, x1, z0, z1, 0), kotakBulat(THREE.Path, z0, z1, -x1, -x0, 0), kotakBulat(THREE.Path, -x1, -x0, -z1, -z0, 0), kotakBulat(THREE.Path, -z1, -z0, x0, x1, 0))
  jala(uvDunia(datar(bentuk, seg), KAIN * 2, KAIN * 2, 0.5), mKain, { terima: true })

  // ----- landasan tembok (4 instance) -----
  const L = 0.035, landas = new THREE.BoxGeometry(x1 - x0 - L * 2, 0.3, z1 - z0 - L * 2).translate((x0 + x1) / 2, -0.15, (z0 + z1) / 2)
  uvDunia(landas, KAIN * 2, KAIN * 2, 0.5)
  const gLandas = gabung([[landas, (x, y) => (y > -0.01 ? '#ffffff' : '#20302f')]])
  const rakM = new THREE.InstancedMesh(punya(gLandas), mRak, 4), M = new THREE.Matrix4(), rakK = [-1, -1, -1, -1]
  rakM.receiveShadow = !low; rakM.frustumCulled = false; group.add(rakM)
  const rak = (sisi, k) => { k = clamp(k); if (rakK[sisi] === k) return; rakK[sisi] = k; M.makeRotationY((sisi * PI) / 2); M.elements[13] = -2.2 * k; rakM.setMatrixAt(sisi, M); rakM.instanceMatrix.needsUpdate = true }
  for (let s = 0; s < 4; s++) rak(s, 0)

  // ----- bingkai: inti sudut c, d = 1.4 di tepi kain sampai 3.8 di tepi luar (17.0) -----
  const c = 13.2, ya = 0.5, cangkir = [12.35, 15.86, 0.76], laci = [-13.2, -9.2, 15.28, 16.44]
  const atas = new THREE.Shape(), sr = Math.SQRT1_2, dl = 1.72, dr = 3.6 // bidang atas satu sisi (trapesium bersudut lengkung)
  atas.moveTo(-c - dl * sr, -c - dl * sr); atas.absarc(-c, -c, dl, PI * 1.25, PI * 1.5); atas.lineTo(c, -c - dl); atas.absarc(c, -c, dl, PI * 1.5, PI * 1.75)
  atas.lineTo(c + dr * sr, -c - dr * sr); atas.absarc(c, -c, dr, PI * 1.75, PI * 1.5, true); atas.lineTo(-c, -c - dr); atas.absarc(-c, -c, dr, PI * 1.5, PI * 1.25, true)
  const bulat = new THREE.Path(); bulat.absarc(cangkir[0], -cangkir[1], cangkir[2], 0, PI * 2)
  atas.holes.push(bulat, kotakBulat(THREE.Path, ...laci, 0.16))
  const gAtas = uvDunia(datar(atas, low ? 8 : 16, ya), 12, 3)
  jala(gabung([
    [sapu([[1.6, 0], [1.6, ya - 0.12], [1.635, ya - 0.035], [1.72, ya]], c, c, 0, 0, seg), '#fff'],
    [sapu([[3.6, ya], [3.72, ya - 0.03], [3.78, ya - 0.1], [3.8, ya - 0.22], [3.8, -1.5]], c, c, 0, 0, seg), '#fff'],
    [sapu([[3.7, -1.72], [3.7, -3.4], [2.2, -3.8]], c, c, 0, 0, seg), '#fff'],
  ], [[gAtas, '#fff']]), mKayu, { teduh: true, terima: true })

  const garis = (hx, hz, cx, cz, r, l) => sapu([[r, 0.007], [r + l, 0.007]], hx - r, hz - r, cx, cz, r > 0.5 ? seg : 4)
  const zb = 3.1, ze = 9.0 // kotak buangan
  jala(gabung([
    [sapu([[1.38, 0], [1.4, 0.07], [1.5, 0.09], [1.5, 0.02]], c, c, 0, 0, seg), KUNINGAN], // bibir kain
    [sapu([[3.7, -1.5], [3.86, -1.5], [3.88, -1.6], [3.86, -1.72], [3.7, -1.72]], c, c, 0, 0, seg), KUNINGAN], // sabuk luar
    [garis(14.12, 14.12, 0, 0, 0.95, 0.035), KUNINGAN],
  ], [
    [garis(zb, (ze - zb) / 2, 0, (ze + zb) / 2, 0.22, 0.05), KUNINGAN],
    [sapu([[-0.012, -0.03], [0, 0.014], [0.05, 0.014], [0.06, 0]], (x1 - x0) / 2, (z1 - z0) / 2, (x0 + x1) / 2, (z0 + z1) / 2, 1), BAJA],
    [sapu([[cangkir[2] - 0.05, ya - 0.05], [cangkir[2] - 0.02, ya + 0.05], [cangkir[2] + 0.05, ya + 0.05], [cangkir[2] + 0.1, ya]], 0, 0, cangkir[0], cangkir[1], low ? 6 : 10), KUNINGAN],
    [sapu([[0.13, ya - 0.05], [0.14, ya + 0.03], [0.2, ya + 0.03], [0.22, ya]], (laci[1] - laci[0]) / 2 - 0.16, (laci[3] - laci[2]) / 2 - 0.16, (laci[0] + laci[1]) / 2, (laci[2] + laci[3]) / 2, 3), KUNINGAN],
  ]), mLogam, { terima: true })

  // ----- sumur, bantalan lengan, isi laci -----
  const redup = (dasar, bawah, atasY) => { const a = new THREE.Color(dasar), b = new THREE.Color('#020303'), t = new THREE.Color(); return (x, y) => t.copy(b).lerp(a, clamp((y - bawah) / (atasY - bawah)) ** 1.6) }
  const KULIT = '#2b1d17', keping = []
  const nk = low ? 10 : 20, WK = ['#9c2f34', '#c49a4a', '#27577f', '#d9d2c2']
  for (const dz of [-0.28, 0.28]) for (let i = 0; i < nk; i++) { // jajaran keping di laci
    const w = (laci[1] - laci[0] - 0.36) / nk, s = new THREE.Color(WK[Math.floor((i / nk) * 4)]).multiplyScalar(i % 2 ? 0.55 : 0.95)
    keping.push([new THREE.CylinderGeometry(0.26, 0.26, w, low ? 6 : 10, 1, i !== nk - 1 && i !== 0), s, [laci[0] + 0.18 + w * (i + 0.5), ya - 0.2, (laci[2] + laci[3]) / 2 + dz], [0, 0, PI / 2]])
  }
  const bantal = new RoundedBoxGeometry(17, 1.5, 1.5, low ? 3 : 6, 0.7).scale(1, 0.44, 1), jahit = (x) => [new THREE.CylinderGeometry(0.778, 0.778, 0.05, low ? 16 : 28, 1, true).rotateZ(PI / 2).scale(1, 0.44, 1), '#0d0806', [x, ya + 0.1, 16.1]]
  jala(gabung([
    [sapu([[0.5, -2.6], [0.5, 0]], LUBANG - 0.5, LUBANG - 0.5, 0, 0, 5), redup('#31474a', -2.6, 0)],
    [new THREE.PlaneGeometry(6, 6).rotateX(-PI / 2), '#020303', [0, -2.6, 0]],
    [new THREE.BoxGeometry(17, 20, 17), '#0c0a0a', [0, -13.6, 0]], // kaki meja
  ], [
    [sapu([[0, -3], [0, 0]], (x1 - x0) / 2, (z1 - z0) / 2, (x0 + x1) / 2, (z0 + z1) / 2, 1), redup('#2c4346', -2.9, 0)],
    [new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), '#010202', [(x0 + x1) / 2, -3, (z0 + z1) / 2]],
    [bantal, KULIT, [-0.1, ya + 0.1, 16.1]], jahit(-3.1), jahit(-2.95), jahit(2.75), jahit(2.9),
    [sapu([[0, ya - 0.95], [cangkir[2] - 0.08, ya - 0.95], [cangkir[2] - 0.03, ya - 0.85], [cangkir[2] - 0.03, ya]], 0, 0, cangkir[0], cangkir[1], low ? 6 : 10), redup('#2b2523', ya - 1.6, ya)],
    [sapu([[0.14, ya - 0.5], [0.14, ya]], (laci[1] - laci[0]) / 2 - 0.16, (laci[3] - laci[2]) / 2 - 0.16, (laci[0] + laci[1]) / 2, (laci[2] + laci[3]) / 2, 3), redup('#3a2a20', ya - 0.6, ya)],
    [new THREE.PlaneGeometry(laci[1] - laci[0], laci[3] - laci[2]).rotateX(-PI / 2), '#0a0706', [(laci[0] + laci[1]) / 2, ya - 0.5, (laci[2] + laci[3]) / 2]],
    ...keping,
  ]), mGelap, { terima: true })

  // garis LED tepi dalam + bibir lubang tengah (terlihat saat konsol naik)
  jala(gabung([
    [sapu([[1.5, 0.045], [1.6, 0.075]], c, c, 0, 0, seg), '#8ffbe2'],
    [sapu([[0.49, -0.2], [0.49, -0.12]], LUBANG - 0.5, LUBANG - 0.5, 0, 0, 5), '#5fe8cc'],
  ]), mLed)

  // ----- konsol -----
  group.add(konsolG)
  const HITAM = '#0b0d10', rd = 1.36, yd = 0.66, rl = 2.5, yl = 0.42, RK = 1.28 // RK = jari-jari kubah
  const tutup = kotakBulat(THREE.Shape, -rd, rd, -rd, rd, 0), bolong = new THREE.Path(); bolong.absarc(0, 0, RK, 0, PI * 2); tutup.holes.push(bolong)
  jala(gabung([
    [sapu([[0.18, yl], [0.24, yl - 0.012], [0.245, yl - 0.05], [0.42, yl - 0.075], [0.425, yl - 0.05], [0.5, yl - 0.07], [0.575, yl - 0.13], [0.6, yl - 0.2], [0.6, 0.06], [0.56, 0.015]], 2.3, 2.3, 0, 0, seg), HITAM],
    [datar(tutup, low ? 10 : 20, yd), HITAM],
    [sapu([[RK, 0.4], [RK, yd]], 0, 0, 0, 0, low ? 6 : 12), '#15181c'],
    [new THREE.ShapeGeometry(kotakBulat(THREE.Shape, -2.87, 2.87, -2.87, 2.87, 0.57), 5).rotateX(PI / 2), '#121417', [0, 0.015, 0]],
    [new THREE.CylinderGeometry(0.95, 0.95, 4, low ? 16 : 28), '#23282d', [0, -1.98, 0]],
  ], [[trapesium(rd, yd, rl, yl), HITAM]]), mKilap, { ke: konsolG, teduh: true })
  jala(gabung([
    [sapu([[RK - 0.03, yd - 0.06], [RK - 0.02, yd + 0.035], [RK + 0.05, yd + 0.035], [RK + 0.08, yd]], 0, 0, 0, 0, low ? 8 : 14), KUNINGAN],
    [sapu([[0.5, yl - 0.068], [0.515, yl - 0.055], [0.545, yl - 0.075], [0.56, yl - 0.112]], 2.3, 2.3, 0, 0, seg), KUNINGAN],
    [new THREE.CylinderGeometry(1.05, 1.15, 0.12, low ? 16 : 28), KUNINGAN, [0, -0.05, 0]],
  ]), mLogam, { ke: konsolG })

  // layar: 4 panel sisi dalam satu atlas, layar tengah sendiri (lebih sering berubah)
  const WP = low ? 512 : 1024, HP = WP / 4, [kP, xP] = kanvas(WP, HP * 4), tP = tekstur(kP, 8)
  const WT = low ? 256 : 512, [kT, xT] = kanvas(WT), tT = tekstur(kT, 8)
  const layar = (map) => punya(new THREE.MeshBasicMaterial({ map, toneMapped: false }))
  const gP = [0, 1, 2, 3].map((s) => trapesium(rd + 0.03, yd + 0.004, rl - 0.02, yl + 0.014, [0, 1 - (s + 1) / 4, 1, 1 - s / 4], 0.035).applyMatrix4(putar(s)))
  jala(mergeGeometries(gP), layar(tP), { ke: konsolG }); gP.forEach((g) => g.dispose())
  const mTengah = layar(tT), yLantai = 0.47
  jala(new THREE.CircleGeometry(RK, low ? 24 : 48).rotateX(-PI / 2).translate(0, yLantai, 0), mTengah, { ke: konsolG })

  const tulis = (x, teks, px, py, tinggi, lebar, berat = 800) => { // teks rata tengah, diciutkan bila melebihi lebar
    x.font = `${berat} ${tinggi}px ${HURUF}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'
    const m = x.measureText(teks), s = Math.min(1, lebar / (m.width || 1)), h = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    x.save(); x.translate(px, py); x.scale(s, s); x.fillText(teks, 0, h); x.restore()
  }
  const kunciP = ['', '', '', '']
  const papan = (sisi, { nama = '', poin = 0, angin = '', dealer = false } = {}) => {
    const kunci = `${nama}|${poin}|${angin}|${dealer}`
    if (kunciP[sisi] === kunci) return
    kunciP[sisi] = kunci
    const x = xP, u = WP / 5, cx = WP / 2 // u = piksel per satuan
    x.setTransform(1, 0, 0, 1, 0, sisi * HP)
    x.save(); x.beginPath(); x.rect(0, 0, WP, HP); x.clip()
    const g = x.createLinearGradient(0, 0, 0, HP); g.addColorStop(0, '#04110f'); g.addColorStop(1, '#0a2523'); x.fillStyle = g; x.fillRect(0, 0, WP, HP)
    const adaNama = !!nama, y0 = adaNama ? HP * 0.6 : HP * 0.54
    if (adaNama) { x.fillStyle = '#8fd3c4'; tulis(x, String(nama), cx, HP * 0.13, HP * 0.19, u * 2.4, 700) }
    const k = u * 0.86, kx = cx - u * 1.32, ky = HP * 0.96 - k // kotak angin
    x.fillStyle = dealer ? '#d92c35' : '#e2b765'; x.beginPath(); x.roundRect(kx - k / 2, ky, k, k, k * 0.16); x.fill()
    x.fillStyle = dealer ? '#fff6e6' : '#1b1206'; tulis(x, String(angin), kx, ky + k / 2, k * 0.86, k * 0.86, 900)
    x.fillStyle = poin < 0 ? '#ff7a6b' : '#f7fff9'; tulis(x, String(poin), cx + u * 0.62, y0, HP * 0.86, u * 2.55)
    if (dealer) { const r = u * 0.165, X = cx + u * 2.06, Y = HP - r * 1.2; x.fillStyle = '#d92c35'; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.fillStyle = '#fff6e6'; tulis(x, 'D', X, Y, r * 1.5, r * 1.5) }
    x.restore()
    tP.needsUpdate = true
  }
  let kunciT = ''
  const tengah = ({ ronde = '', sisa = '' } = {}) => {
    const kunci = `${ronde}|${sisa}`
    if (kunciT === kunci) return
    kunciT = kunci
    const x = xT, S = WT
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, '#0c2f2c'); g.addColorStop(1, '#04100f'); x.fillStyle = g; x.fillRect(0, 0, S, S)
    x.fillStyle = '#efc67a'; tulis(x, String(ronde), S / 2, S * 0.27, S * 0.2, S * 0.7, 800)
    x.fillStyle = '#f7fff9'; tulis(x, String(sisa), S / 2, S * 0.62, S * 0.46, S * 0.78, 800)
    tT.needsUpdate = true
  }
  for (let s = 0; s < 4; s++) papan(s)
  tengah()

  // batang giliran: satu batang berputar ke sisi aktif + pendarnya di panel & kain
  const bar = new THREE.Group(), sorot = new THREE.Group(), pendar = new THREE.Group()
  const mBar = punya(new THREE.MeshBasicMaterial({ toneMapped: false })), mPendar = punya(new THREE.MeshBasicMaterial({ map: tekstur(gambarPendar()), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }))
  jala(new RoundedBoxGeometry(4.7, 0.12, 0.23, 2, 0.05).translate(0, yl - 0.02, 2.63), mBar, { ke: bar })
  jala(trapesium(rd + 0.03, yd + 0.012, rl - 0.02, yl + 0.022, [0, 1, 1, 0], 0.035), mPendar, { ke: sorot })
  jala(new THREE.PlaneGeometry(7.4, 2.4).rotateX(-PI / 2).translate(0, 0.012, 4.06), mPendar, { ke: pendar })
  konsolG.add(bar, sorot); group.add(pendar); bar.visible = sorot.visible = pendar.visible = false
  const HIJAU = new THREE.Color('#3dffcf'), KUNING = new THREE.Color('#ffc23d'), MERAH = new THREE.Color('#ff2f2f')
  let sisaWaktu = 1
  const giliran = (sisi, frac = 1) => {
    const nyala = sisi !== null && sisi !== undefined
    bar.visible = sorot.visible = pendar.visible = nyala
    if (!nyala) return
    sisaWaktu = frac = clamp(frac)
    bar.rotation.y = sorot.rotation.y = pendar.rotation.y = (sisi * PI) / 2
    bar.scale.x = Math.max(0.001, frac); pendar.scale.x = 0.45 + 0.55 * frac
    if (frac > 0.25) mBar.color.copy(KUNING).lerp(HIJAU, clamp((frac - 0.3) / 0.2))
    else mBar.color.copy(MERAH).lerp(KUNING, clamp((frac - 0.17) / 0.08))
    mPendar.color.copy(mBar.color)
  }

  // ----- dadu -----
  const gDadu = new RoundedBoxGeometry(UKUR, UKUR, UKUR, low ? 2 : 4, UKUR * 0.16), uvD = gDadu.attributes.uv, per = uvD.count / 6
  for (let i = 0; i < uvD.count; i++) uvD.setX(i, (MUKA[Math.floor(i / per)] - 1 + clamp(uvD.getX(i), 0.02, 0.98)) / 6)
  const daduM = new THREE.InstancedMesh(punya(gDadu), std({ map: tekstur(gambarDadu(low ? 64 : 128), 4), roughness: 0.28, envMapIntensity: 0.8 }), 3)
  daduM.castShadow = !low; daduM.frustumCulled = false; daduM.visible = false; konsolG.add(daduM)
  const Q = new THREE.Quaternion(), P = new THREE.Vector3(), SK = new THREE.Vector3(), YAW = new THREE.Quaternion()
  const butir = [0, 1, 2].map(() => ({ q: new THREE.Quaternion(), poros: new THREE.Vector3(), putar: 0, sudut: 0, r: 0.5, tinggi: 0 }))
  let tD = -1, tahanD = 0, putarD = 0
  /** Gulir 3 dadu; sesudah `tahan` detik dadu turun ke dalam konsol dan layar tengah menyala lagi */
  const dadu = (a, b, c3, tahan = 2.6) => {
    putarD = Math.random() * PI * 2
    ;[a, b, c3].forEach((n, i) => {
      const d = butir[i]
      d.q.setFromUnitVectors(ARAH[MUKA.indexOf(clamp(Math.round(n) || 1, 1, 6))], ATAS).premultiply(YAW.setFromAxisAngle(ATAS, Math.random() * PI * 2))
      d.poros.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).normalize()
      d.putar = (3.4 + Math.random() * 1.6) * PI * 2; d.sudut = (i * PI * 2) / 3; d.r = 0.53 + Math.random() * 0.05; d.tinggi = 0.7 + Math.random() * 0.3
    })
    tD = 0; tahanD = tahan; daduM.visible = true
    taruhDadu()
  }
  function taruhDadu() {
    const s = clamp(tD / LAMA), lepas = (1 - s) ** 2.3, turun = halus(clamp((tD - LAMA - tahanD) / 0.35)), muncul = halus(clamp(tD / 0.12))
    for (let i = 0; i < 3; i++) {
      const d = butir[i], a = putarD + d.sudut + lepas * 9
      Q.setFromAxisAngle(d.poros, d.putar * lepas).multiply(d.q)
      // tinggi tumpu persis: titik terendah kubus miring menyentuh lantai, ditambah pantulan yang meluruh
      M.makeRotationFromQuaternion(Q); const e = M.elements, tumpu = (UKUR / 2) * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) * 0.93 + UKUR * 0.035
      const pantul = Math.abs(Math.sin(s ** 0.75 * PI * 3.5 + 0.35 * (1 - s) + i * 0.5 * (1 - s))) * 0.42 * d.tinggi * (1 - s) ** 1.3
      P.set(Math.cos(a) * d.r, yLantai + tumpu + pantul - turun * 0.7, Math.sin(a) * d.r)
      daduM.setMatrixAt(i, M.compose(P, Q, SK.setScalar(Math.max(0.001, muncul * (1 - turun * 0.6)))))
    }
    daduM.instanceMatrix.needsUpdate = true
    mTengah.color.setScalar(1 - 0.985 * muncul * (1 - turun)) // layar meredup selama dadu tampil
    if (turun === 1) { tD = -1; daduM.visible = false }
  }

  // kubah kaca: hanya pantulan (aditif), tidak menutupi layar
  const mKaca = std({ color: '#000000', roughness: 0.04, metalness: 0, envMapIntensity: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  jala(new THREE.SphereGeometry(RK - 0.02, low ? 20 : 36, low ? 8 : 14, 0, PI * 2, 0, PI / 2).scale(1, 0.82, 1).translate(0, yd, 0), mKaca, { ke: konsolG }).renderOrder = 5

  const konsol = (k) => { konsolG.position.y = 1.3 * clamp(k) }

  // ----- ruang -----
  const latar = new THREE.Color('#080504')
  jala(new THREE.PlaneGeometry(150, 150).rotateX(-PI / 2).translate(0, -24, 0), punya(new THREE.MeshBasicMaterial({ map: tekstur(gambarLantai(low ? 512 : 1024), 4) })))
  jala(new THREE.CylinderGeometry(74, 74, 76, 32, 1, true).translate(0, 14, 0), punya(new THREE.MeshBasicMaterial({ map: tekstur(gambarDinding(low ? 512 : 1024, 256)), side: THREE.BackSide })))

  let adegan = null, env = null, sun = null
  const lampu = (scene, renderer) => {
    adegan = scene
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1
    renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFShadowMap
    // studio kecil untuk pantulan: langit-langit redup hangat, lampu cincin, dua jendela sejuk
    const st = new THREE.Scene(), tmp = [], cahaya = (geo, w, i, p, tuju = true) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(w).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); if (tuju) m.lookAt(0, 0, 0); st.add(m); tmp.push(m) }
    cahaya(new THREE.SphereGeometry(30, 16, 12), '#7a746c', 0.62, [0, 0, 0], false)
    cahaya(new THREE.PlaneGeometry(60, 60), '#1b2a28', 0.5, [0, -6, 0])
    cahaya(new THREE.TorusGeometry(7, 0.9, 8, 40), '#fff4e4', 16, [0, 14, 0])
    cahaya(new THREE.PlaneGeometry(12, 5), '#ffe2ba', 5, [0, 12, -17])
    cahaya(new THREE.PlaneGeometry(5, 9), '#bcd8ff', 4, [-19, 7, 2]); cahaya(new THREE.PlaneGeometry(5, 9), '#ffd2a0', 3.5, [19, 7, 2])
    const pm = new THREE.PMREMGenerator(renderer)
    env = pm.fromScene(st, 0.02); pm.dispose(); tmp.forEach((m) => { m.geometry.dispose(); m.material.dispose() })
    scene.environment = env.texture; scene.environmentIntensity = 0.75;
    for (const m of bahan) m.envMap = env.texture // envMapIntensity hanya berlaku pada envMap milik bahan
    scene.background = latar
    sun = new THREE.DirectionalLight('#fff3e2', 1.8)
    sun.position.set(-14, 34, 11); sun.castShadow = !low
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -18.5, right: 18.5, top: 18.5, bottom: -18.5, near: 10, far: 60 })
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3
    scene.add(sun, sun.target)
    return { sun }
  }

  return {
    group, latar, lampu, papan, tengah, giliran, dadu, konsol, rak,
    update(dt, t) {
      if (tD >= 0) { tD += dt; taruhDadu() }
      if (bar.visible) mPendar.opacity = sisaWaktu < 0.25 ? 0.6 + 0.35 * Math.sin(t * 9) : 0.7 + 0.12 * Math.sin(t * 2.4)
    },
    dispose() {
      group.removeFromParent(); rakM.dispose(); daduM.dispose()
      for (const o of buang) o.dispose()
      if (sun) { sun.removeFromParent(); sun.target.removeFromParent(); sun.dispose() }
      if (env) { if (adegan.environment === env.texture) adegan.environment = null; env.dispose() }
    },
  }
}
