// Panggung Bual-bualan: set, boneka, dan bahan-bahannya, bergaya sama dengan Dapur Ngebul (dapurRupa.js).
// Latar belakang dipanggang cahayanya lalu disatukan; tirai, konfeti, debu, dan lampu digerakkan kartu grafis.
import * as THREE from 'three'
import { AKHIR, acakan, cyl, keping, kusut, rakit, rbox, sisiRata } from './dapurRupa.js'

const PI = Math.PI, C = new THREE.Color(), V = new THREE.Vector3()
export const KAYU = '#f8cf9c', EMAS = '#ffc928', PUTIH = '#fffdf5', INK = '#1b1430'
export const PW = 2.9, PH = 1 // ukuran papan jawaban
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b), cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n), torus = (r, t, a = 6, b = 20, arc = PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc)
const putar = (titik, n = 24) => new THREE.LatheGeometry(titik.map(([x, y]) => new THREE.Vector2(x, y)), n)
const geser = (w, l, s = 0) => '#' + C.set(w).offsetHSL(0, s, l).getHexString()
const emas = { w: EMAS, k: 0.85 }, tua = { w: '#e0a01c', k: 0.85 }
const kali = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat()

/** gumpalan daun berjari-jari 1, tiga bentuk per warna; dipakai berulang dengan putaran dan ukuran berbeda */
const GUMPAL = new Map(), gumpal = (w, n, detail = 1) => { const k = w + (n % 3) + detail; if (!GUMPAL.has(k)) GUMPAL.set(k, kusut(1, w, (n % 3) * 4 + 1, { detail })); return GUMPAL.get(k) }

// ---------- latar belakang: cahayanya dipanggang, jadi menggambarnya hampir cuma-cuma ----------
const BULAN = new THREE.Vector3(0.5, 0.62, 0.6).normalize(), SENJA = '#e98a9c'
/** bagian: [geometri, warna | null, letak, putaran, skala, { k: kabut 0..1, n: nyala, d: daun dua muka }] -> satu geometri segitiga bersisi rata */
function panggangLatar(parts) {
  const P = [], W = [], m = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Color(), senja = new THREE.Color(SENJA), rot = new THREE.Quaternion(), eul = new THREE.Euler(), uk = new THREE.Vector3()
  for (const [geo, warna, p = [0, 0, 0], r = [0, 0, 0], s = 1, { k = 0, n: nyala = 0, d = 0 } = {}] of parts) {
    m.compose(V.set(...p), rot.setFromEuler(eul.set(...r)), typeof s === 'number' ? uk.setScalar(s) : uk.set(...s))
    const x = geo.index?.array, q = geo.attributes.position, wr = geo.attributes.color, N = x ? x.length : q.count, titik = []
    for (let i = 0; i < q.count; i++) titik.push(new THREE.Vector3().fromBufferAttribute(q, i).applyMatrix4(m))
    for (let i = 0; i < N; i += 3) {
      const j = x ? x[i] : i; a.copy(titik[j]); b.copy(titik[x ? x[i + 1] : i + 1]); c.copy(titik[x ? x[i + 2] : i + 2]); n.copy(b).sub(a).cross(V.copy(c).sub(a)).normalize(); if (d) n.y = Math.abs(n.y)
      if (!d && n.z < -0.25) continue // membelakangi penonton
      if (warna) w.set(warna); else w.fromBufferAttribute(wr, j)
      if (!nyala) { const t = 0.5 + 0.75 * Math.max(0, n.dot(BULAN)) + 0.12 * n.y; w.multiplyScalar(t); w.lerp(senja, k) } else w.multiplyScalar(nyala)
      for (const v of [a, b, c]) { P.push(v.x, v.y, v.z); W.push(Math.min(1, w.r) * 65535, Math.min(1, w.g) * 65535, Math.min(1, w.b) * 65535, 65535) }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(W), 4, true)); return g
}
const LANGIT = [[0, '#f7b06e'], [3.6, '#ee8a70'], [5.6, '#c9598f'], [8, '#8440a2'], [10.6, '#4f2f92'], [14, '#2f1e6c'], [18, '#20144e'], [26, '#150d38']]
function warnaLangit(x, y, c) { let i = 0; while (i < LANGIT.length - 2 && y > LANGIT[i + 1][0]) i++; const [a, p] = LANGIT[i], [b, q] = LANGIT[i + 1]; return c.set(p).lerp(C.set(q), Math.min(1, Math.max(0, (y - a) / (b - a)))) }
/** langit bersegi seperti kertas lipat */
function langit() {
  const t = [], X = 36, nx = 40, ny = 15, c = new THREE.Color(), T = (i, j) => [-X + ((i + (j > 0 && j < ny ? (acakan(i * 7 + j * 31) - 0.5) * 0.75 : 0) + (j % 2) * 0.5) / nx) * X * 2, -1 + ((j + (acakan(i * 13 + j * 17) - 0.5) * 0.7) / ny) * 27, -24]
  for (let i = -1; i < nx; i++) for (let j = 0; j < ny; j++) { const a = T(i, j), b = T(i + 1, j), d = T(i, j + 1), e = T(i + 1, j + 1); for (const s of j % 2 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]) { const y = (s[0][1] + s[1][1] + s[2][1]) / 3, x = (s[0][0] + s[1][0] + s[2][0]) / 3; warnaLangit(x, y - Math.cos(x * 0.09) * 1.1 + (acakan(t.length) - 0.5) * 0.75, c); t.push([...s, '#' + c.getHexString()]) } }
  return sisiRata(t)
}
/** punggung bukit: pita segitiga dari garis atas turun ke kaki, melebar ke arah penonton */
function bukit(z, f, warna, { X = 32, s = 1.1, dasar = -0.5, n = 1, maju = 1.1 } = {}) {
  const t = [], N = Math.round((X * 2) / s), B = [0, 0.26, 0.6, 1], T = (i, j) => { const x = -X + (i + (j % 2) * 0.5 + (j ? (acakan(i * 5 + j * 11 + n) - 0.5) * 0.5 : 0)) * s, y = f(x); return [x, y + (dasar - y) * B[j] + (j ? (acakan(i * 3 + j * 7 + n) - 0.5) * 0.3 : (acakan(i + n) - 0.5) * 0.16), z + j * maju + (acakan(i * 9 + j + n) - 0.5) * 0.7] }
  for (let i = -1; i < N; i++) for (let j = 0; j < 3; j++) { const a = T(i, j), b = T(i + 1, j), c = T(i, j + 1), d = T(i + 1, j + 1); for (const q of j % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) t.push([...q, geser(warna, (acakan(t.length + n) - 0.5) * 0.045 - j * 0.02)]) }
  return sisiRata(t)
}
function kelapa(n, tinggi = 2, w = '#2c6a6a') {
  const t = [], out = [], K = (u) => [Math.sin(u * 1.2 + n) * 0.1 * tinggi * u + u * u * 0.22 * tinggi * (n % 2 ? 1 : -1), u * tinggi, 0]
  for (let i = 0; i < 5; i++) { const a = K(i / 5), b = K((i + 1) / 5), l = Math.hypot(b[0] - a[0], b[1] - a[1]); out.push([cyl(0.045 - i * 0.004, 0.056 - i * 0.004, l * 1.06, 5), i % 2 ? '#5d3c5c' : '#6b4666', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [0, 0, -Math.atan2(b[0] - a[0], b[1] - a[1])]]) }
  const [cx, cy] = K(1)
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + n, c = Math.cos(a), d = Math.sin(a), R = [0, 0.34, 0.66, 0.86], H = [0, 0.16 - (i % 2) * 0.07, 0.02 - (i % 2) * 0.1, -0.3], L = [0.03, 0.1, 0.075, 0]; for (let j = 0; j < 3; j++) { const q = (k, s) => [cx + c * R[k] - d * L[k] * s, cy + H[k] - Math.abs(s) * 0.05, d * R[k] + c * L[k] * s], m = (k) => [cx + c * R[k], cy + H[k], d * R[k]]; for (const s of [-1, 1]) { const g = geser(w, (s > 0 ? 0.05 : -0.02) + (acakan(i * 3 + n) - 0.5) * 0.05); t.push([m(j), q(j, s), q(j + 1, s), g], [m(j), q(j + 1, s), m(j + 1), g]) } } }
  out.push([sisiRata(t), null, undefined, undefined, 1, { d: 1 }]); return out
}
const rumah = (d, a) => [[box(1, 0.5, 0.7), d, [0, 0.25, 0]], [cyl(0.4, 0.86, 0.3, 4), a, [0, 0.62, 0], [0, PI / 4, 0], [1.16, 1, 0.9]], [cyl(0.03, 0.42, 0.42, 4), geser(a, 0.03), [0, 0.94, 0], [0, PI / 4, 0], [1.16, 1, 0.8]], [box(0.2, 0.34, 0.04), '#ffb648', [0, 0.17, 0.35], undefined, 1, { n: 1 }], ...[-1, 1].map((s) => [box(0.2, 0.18, 0.04), '#ffd06a', [s * 0.31, 0.28, 0.35], undefined, 1, { n: 1.1 }])]
const taruh = (parts, p, s = 1, ry = 0) => { const M = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)); return parts.map(([g, w, q = [0, 0, 0], r = [0, 0, 0], k = 1, o]) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(...q), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof k === 'number' ? new THREE.Vector3(k, k, k) : new THREE.Vector3(...k)).premultiply(M); return [(g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m), w, undefined, undefined, 1, o] }) }

/** seluruh pemandangan; ukurannya tetap, layar yang lebih lebar hanya melihat lebih banyak. Mengembalikan juga letak jendela yang menyala. */
export function buatLatar() {
  const jauh = (x) => 4.1 + Math.sin(x * 0.31 + 1) * 0.55 + Math.sin(x * 0.83) * 0.3, tengah = (x) => 3.15 + Math.sin(x * 0.27 + 2.4) * 0.6 + Math.sin(x * 0.71 + 1) * 0.25, dekat = (x) => 1.95 + Math.sin(x * 0.42 + 0.4) * 0.38 + Math.sin(x * 1.1) * 0.14
  const p = [[langit(), null, undefined, undefined, 1, { n: 1 }]], jendela = []
  // gunung api di kejauhan, dengan kepulan asap tipis
  const gunung = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, b = ((i + 1) / 12) * PI * 2, R = [0.85, 2.3, 4.6, 8], H = [7.1, 5.5, 3.9, 1.4], q = (j, a) => { const r = R[j] * (1 + (acakan(Math.round(a * 9) % 57 + j * 7) - 0.5) * 0.14); return [Math.cos(a) * r, H[j] + (j ? 0 : (acakan(Math.round(a * 9) % 57) - 0.5) * 0.35), Math.sin(a) * r * 0.5] }; for (let j = 0; j < 3; j++) gunung.push([q(j, a), q(j, b), q(j + 1, b), geser('#6a3b9a', -j * 0.015)], [q(j, a), q(j + 1, b), q(j + 1, a), geser('#6a3b9a', 0.02 - j * 0.015)]) }
  p.push([sisiRata(gunung.map(([a, b, c, w]) => [a, b, c, w])), null, [-3.6, 0, -21], undefined, 1, { k: 0.2 }])
  for (const [x, y, r] of [[-3.4, 7.6, 0.5], [-3, 8.2, 0.66], [-2.3, 8.8, 0.8], [-1.3, 9.2, 0.62]]) p.push([kusut(r, '#c684c4', x * 7), null, [x, y, -20.6], undefined, [1.25, 0.8, 0.5], { k: 0.22 }])
  p.push([bukit(-18.5, jauh, '#7b479f', { n: 3, s: 1.5 }), null, undefined, undefined, 1, { k: 0.3 }], [bukit(-14, tengah, '#56399a', { n: 7, s: 1.25 }), null, undefined, undefined, 1, { k: 0.12 }], [bukit(-9, dekat, '#3a3484', { n: 5, s: 0.95, maju: 1 }), null, undefined, undefined, 1, { k: 0.02 }])
  // pohon di bukit tengah dan dekat
  for (let i = 0; i < 74; i++) { const x = -22 + i * 0.6 + (acakan(i * 3) - 0.5) * 0.7; if (Math.sin(x * 0.9) + acakan(i * 7.7) < 0.55) continue; const h = 0.5 + acakan(i) * 0.5, y = tengah(x) - 0.12, w = geser('#4a3f96', (acakan(i * 9) - 0.5) * 0.05); p.push([cone(0.19 * (0.7 + h * 0.5), h, 5), w, [x, y + h / 2, -13.5 + acakan(i * 2) * 0.6], [0, i, 0], 1, { k: 0.1 }], [cone(0.14 * (0.7 + h * 0.5), h * 0.7, 5), geser(w, 0.03), [x, y + h * 0.82, -13.4 + acakan(i * 2) * 0.6], [0, i + 1, 0], 1, { k: 0.1 }]) }
  for (let i = 0; i < 30; i++) { const x = -16 + i * 1.1 + (acakan(i * 5) - 0.5) * 0.9; if (acakan(i * 4.3) < 0.25) continue; const r = 0.2 + acakan(i * 2) * 0.13, w = ['#2c5f78', '#33578a', '#286a72'][i % 3], z = -7.75 + acakan(i) * 0.5; for (const [a, b, k] of [[0, 0.5, 1], [-0.95, 0.15, 0.75], [0.9, 0.2, 0.8]]) p.push([gumpal(w, i + Math.round(a), a ? 0 : 1), null, [x + a * r, dekat(x) - 0.3 + b * r, z + Math.abs(a) * 0.1], [0, i, 0], r * k]) }
  // kampung kecil berlampu hangat
  ;[[-10.4, 0.86, 0], [-7.3, 0.94, 1], [-4.1, 0.82, 2], [-1.65, 0.96, 0], [1.25, 0.8, 1], [2.95, 0.92, 2], [6.1, 0.9, 0], [9.2, 0.86, 1]].forEach(([x, s, w], i) => { const y = dekat(x) - 0.12, z = -7.9, ry = (acakan(i * 9) - 0.5) * 0.7; p.push(...taruh(rumah(['#b07a8a', '#9a6f9c', '#bb8478'][w], ['#a14a66', '#b05a58', '#7f4890'][w]), [x, y, z], s, ry)); jendela.push([x, y + 0.26 * s, z + 0.45]) })
  for (const [x, t, n] of [[-12, 2, 1], [-8.8, 1.9, 2], [-5.75, 2.3, 3], [-2.85, 1.7, 4], [0.2, 2.1, 5], [4.5, 2.25, 6], [7.7, 1.9, 7], [10.8, 2.2, 8]]) p.push(...taruh(kelapa(n, t), [x, dekat(x) - 0.2, -7.7], 1, n))
  return { geo: panggangLatar(p), jendela }
}
export const geoAwan = () => panggangLatar([[-13, 9.4, 1.2], [-6.4, 11.6, 0.9], [1.8, 10.2, 1.05], [8.2, 12.2, 0.85], [14.6, 9.2, 1.25]].flatMap(([x, y, s], n) => [[-1.5, -0.12, 0.62], [-0.65, 0.1, 0.9], [0.4, 0.16, 1.05], [1.35, -0.04, 0.72], [2.05, -0.2, 0.42]].map(([a, b, r], i) => [kusut(r, '#a86cc8', n * 7 + i, { terang: 0.12, gelap: 0.02 }), null, [x + a * s, y + b * s, -22.6], [0, i, 0], [s * 1.2, s * 0.58, s * 0.4], { k: 0.26 }])))
export const geoBulan = () => panggangLatar([[new THREE.IcosahedronGeometry(1.25, 2), '#ffeec2', undefined, undefined, 1, { n: 1 }], ...[[-0.4, 0.3, 0.26], [0.35, -0.2, 0.34], [0.1, 0.55, 0.16], [-0.25, -0.5, 0.18]].map(([x, y, r]) => [new THREE.CircleGeometry(r, 7), '#f4d59a', [x, y, 1.3], undefined, 1, { n: 1 }])])

// ---------- panggung ----------
export const LEBAR = 36 // lantai dan bibir panggung dibuat sekali, cukup untuk layar selebar apa pun
const papanLantai = (w, d, b = 0.02) => { const g = keping(w, d, b), p = g.attributes.position; for (let i = 0; i < 4; i++) p.setXYZ(i, Math.sign(p.getX(i)) * (w / 2 - b), 0, Math.sign(p.getZ(i)) * (d / 2 - b)); return g }
export function geoLantai() {
  const p = [[box(LEBAR, 0.1, 6.3), { w: '#43200f', k: 0.05 }, [0, -0.085, -1.75]], [box(LEBAR, 1.4, 0.2), '#2b1238', [0, -0.8, -4.85]]], W = ['#b9713c', '#c67c44', '#ae6835', '#bf7640'], w = 0.45, n = Math.round(LEBAR / w)
  for (let i = 0; i < n; i++) { const x = -LEBAR / 2 + (i + 0.5) * w; let z = -4.9, j = 0; const potong = [-4.9 + 1.2 + acakan(i * 7) * 1.6, -4.9 + 3.4 + acakan(i * 3 + 1) * 1.9, 1.28]; for (const e of potong) { const d = e - z; p.push([papanLantai(w - 0.016, d - 0.016), { w: geser(W[(i * 7 + j * 3) % 4], (acakan(i * 5 + j * 11) - 0.5) * 0.05), k: 0.55 }, [x, 0, z + d / 2]]); z = e; j++ } }
  return rakit(p, { celah: 0 })
}
export function geoBibir() {
  const n = 30, s = LEBAR / n
  return rakit([[box(LEBAR, 5, 0.24), { w: '#3a0f2a', k: 0.1 }, [0, -2.55, 1.36]], [rbox(LEBAR, 0.1, 0.34, 0.03), emas, [0, -0.045, 1.4]], [rbox(LEBAR, 0.035, 0.27, 0.01), tua, [0, -0.125, 1.39]], ...kali(n, (i) => [[rbox(s - 0.14, 0.62, 0.06, 0.03), { w: '#54183a', k: 0.25 }, [-LEBAR / 2 + (i + 0.5) * s, -0.52, 1.485]]])], { celah: 0 })
}
/** lampu kaki: kerang emas yang menutupi bohlam dari arah penonton */
export function geoKerang() {
  const t = [], n = 8, R = 0.19
  for (let i = 0; i < n; i++) { const a = (i / n) * PI, b = ((i + 1) / n) * PI, c = (a + b) / 2, q = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r * 0.95, z - Math.sin(a) * r * 0.35]; for (const [u, v, w] of [[a, c, '#ffd75a'], [c, b, '#e8a41e']]) { const zu = u === c ? 0.07 : 0, zv = v === c ? 0.07 : 0, ru = u === c ? R * 1.08 : R, rv = v === c ? R * 1.08 : R; t.push([[0, 0, 0.1], q(u, ru, zu + 0.03), q(v, rv, zv + 0.03), w], [[0, 0, 0.1], q(v, rv, zv + 0.03), q(u, ru, zu + 0.03), '#8a5a14']) } }
  return rakit([[sisiRata(t), { k: 0.8 }], [rbox(0.2, 0.05, 0.14, 0.02), tua, [0, 0.02, 0.06]], [ball(0.07), { w: '#fff0b8', n: 1 }, [0, 0.1, -0.06]]], { celah: 0 })
}
/** gunungan wayang: daun besar bersegi berbingkai emas, pohon hayat, dan gapura kecil di kakinya */
export function geoGunungan() {
  const s = new THREE.Shape(); s.moveTo(0, 3.2); s.bezierCurveTo(0.25, 2.5, 1.15, 1.9, 1.05, 1.1); s.bezierCurveTo(1, 0.6, 0.55, 0.5, 0.5, 0); s.lineTo(-0.5, 0); s.bezierCurveTo(-0.55, 0.5, -1, 0.6, -1.05, 1.1); s.bezierCurveTo(-1.15, 1.9, -0.25, 2.5, 0, 3.2)
  const o = s.getPoints(7).slice(0, -1).map((p) => [p.x, p.y]), n = o.length, t = [], e = [], R = (k, z) => o.map(([x, y]) => [x * k, 1.3 + (y - 1.3) * (1 - (1 - k) * 0.6), z]), a = R(1.13, -0.04), b = R(1.07, 0.1), c = R(0.97, 0.05), d = R(0.62, 0.15)
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = (P, Q, w, t) => t.push([P[i], Q[i], Q[j], w], [P[i], Q[j], P[j], w]); L(a, b, i % 2 ? '#ffd24a' : '#f0b42a', e); L(b, c, '#c98a14', e); L(c, d, geser('#4b2686', (acakan(i) - 0.5) * 0.07), t); t.push([d[i], [0, 1.3, 0.2], d[j], geser('#5f35a0', (acakan(i + 40) - 0.5) * 0.08)]) }
  const daun = (w) => { const q = []; for (const k of [-1, 1]) q.push([[0, 0, 0.03], [k * 0.07, 0.11, 0], [0, 0.25, 0.03], geser(w, k * 0.05)]); return sisiRata(q.flatMap(([a, b, c, w]) => [[a, b, c, w], [b, a, c, w]])) }
  const cab = kali(4, (i) => [-1, 1].flatMap((k) => { const y = 0.95 + i * 0.37, l = 0.56 - i * 0.1; return [[rbox(l, 0.045, 0.05, 0.015), emas, [k * l * 0.42, y + l * 0.2, 0.22], [0, 0, k * 0.5]], [daun(['#35c28f', '#ff6a6a', '#35c28f', '#4cc9f0'][i]), { k: 0.5 }, [k * l * 0.86, y + l * 0.42, 0.22], [0, 0, -k * 0.5]], [daun('#2fae84'), { k: 0.5 }, [k * l * 0.5, y + l * 0.24, 0.23], [0, 0, k * 0.2], 0.75]] }))
  return rakit([[sisiRata(e), { k: 0.85 }], [sisiRata(t), { k: 0.35 }], [cyl(0.03, 0.06, 1.75, 6), emas, [0, 1.5, 0.2]], ...cab,
    [torus(0.2, 0.035, 5, 16), emas, [0, 2.5, 0.2]], [ball(0.15, 10, 7), { w: '#ff5a5f', k: 0.8, n: 0.25 }, [0, 2.5, 0.2], undefined, [1, 1, 0.5]],
    [rbox(0.62, 0.1, 0.2, 0.02), tua, [0, 0.16, 0.2]], [rbox(0.5, 0.1, 0.17, 0.02), emas, [0, 0.25, 0.2]], [rbox(0.4, 0.34, 0.1, 0.02), '#b23a55', [0, 0.46, 0.2]], [box(0.15, 0.25, 0.02), { w: '#ffd27a', n: 0.9 }, [0, 0.42, 0.26]], [cyl(0.05, 0.36, 0.2, 4), emas, [0, 0.72, 0.2], [0, PI / 4, 0], [1, 1, 0.5]], ...[-1, 1].map((k) => [cyl(0.03, 0.03, 0.34, 6), emas, [k * 0.21, 0.46, 0.25]])], { sel: 0.09, celah: 0.8 })
}
/** semak di belakang lantai, disinari lampu panggung */
export const geoSemak = () => rakit(kali(34, (i) => { const x = -LEBAR / 2 + (i + 0.5) * (LEBAR / 34), r = 0.42 + acakan(i * 3) * 0.26; return [[gumpal(['#2f7d78', '#3a6a96', '#2c8a6c', '#465a9c'][i % 4], i), { k: 0.05, g: 0.25 }, [x + (acakan(i) - 0.5) * 0.5, r * 0.45 - 0.1, -4.7 + acakan(i * 5) * 0.35], [0, i, 0], [1.1 * r, r, 0.8 * r]], ...(i % 3 ? [] : kali(4, (j) => [[new THREE.OctahedronGeometry(0.05), { w: ['#ff8fb8', '#ffd75a', '#fff3e0'][i % 9 / 3 | 0], n: 0.2 }, [x + (acakan(i + j * 7) - 0.5) * 0.7, r * 0.7 + acakan(i * 2 + j) * 0.25, -4.32 + acakan(j + i) * 0.1]]]))] }), { celah: 0 })
/** bintang gantung bersegi, talinya ikut */
export const geoBintang = (tali = true) => {
  const t = [], q = (i) => { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? 0.46 : 1; return [Math.cos(a) * r, Math.sin(a) * r, 0] }
  for (let i = 0; i < 10; i++) { const w = i % 2 ? '#ffe27a' : '#f5b52e'; t.push([q(i), q((i + 1) % 10), [0, 0, 0.34], w], [q((i + 1) % 10), q(i), [0, 0, -0.34], w]) }
  return rakit([[sisiRata(t), { k: 0.8, n: 0.3 }], ...(tali ? [[cyl(0.028, 0.028, 70, 4), { w: '#8a76b8', k: 0 }, [0, 36, 0]]] : [])], { celah: 0 })
}
export const geoPusing = () => { const b = geoBintang(false); return rakit([0, 1, 2].map((i) => [b, null, [Math.cos((i / 3) * PI * 2) * 0.55, 0, Math.sin((i / 3) * PI * 2) * 0.55], [0, i, 0], 0.11]), { celah: 0 }) }
export const geoBohlam = () => rakit([[cyl(0.032, 0.04, 0.07, 6), '#2b2140', [0, 0.02, 0]], [ball(0.062, 6, 4), { w: '#ffffff', c: 1, n: 0.95 }, [0, -0.055, 0], undefined, [1, 1.2, 1]]], { celah: 0 })
export function geoPodium() {
  const bintang = geoBintang(false)
  return [EMAS, '#d3daea', '#dd8f4e'].map((w) => rakit([[rbox(1.3, 2, 1, 0.05), { w: '#6a2a8c', k: 0.35 }, [0, -1.08, 0]], ...[-1, 1].map((k) => [rbox(0.1, 1.9, 0.08, 0.02), { w, k: 0.85 }, [k * 0.56, -1.1, 0.49]]), [rbox(1.06, 1.6, 0.05, 0.03), { w: '#7f38a4', k: 0.35 }, [0, -1.1, 0.49]], [rbox(1.46, 0.13, 1.14, 0.045), { w, k: 0.85 }, [0, -0.06, 0]], [rbox(1.24, 0.03, 0.94, 0.012), { w: '#c5324f', k: 0.1 }, [0, 0.012, 0]], ...[-1, 1].map((k) => [bintang, null, [k * 0.36, -0.42, 0.53], undefined, 0.075])], { sel: 0.08 }))
}
/** satu lengkung kain di atas panggung (lebar 1, turun 1), berumbai emas */
export function geoLambrekin() {
  const t = [], nx = 10, ny = 7, T = (i, j) => { const u = i / nx, l = Math.sin(u * PI), y = j / ny; return [u, 0.02 - (0.4 + 0.6 * Math.sqrt(l)) * y, (j % 2 ? 0.07 : -0.03) * l + 0.22 * l * Math.sin(y * PI * 0.8)] }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = T(i, j), b = T(i + 1, j), c = T(i, j + 1), d = T(i + 1, j + 1), w = j === ny - 1 ? (i % 2 ? '#ffcf3a' : '#eaa91f') : geser('#d3213f', (j % 2 ? 0.035 : -0.05) + (acakan(i * 7 + j) - 0.5) * 0.02); t.push(...((i < nx / 2) === (j % 2 > 0) ? [[a, c, b, w], [b, c, d, w]] : [[a, c, d, w], [a, d, b, w]])) }
  return rakit([[sisiRata(t), { k: 0.3 }]], { celah: 0 })
}
export const geoJumbai = () => rakit([[ball(0.1, 8, 5), emas, [0, -0.02, 0]], [cyl(0.04, 0.05, 0.3, 6), emas, [0, 0.12, 0]], [cyl(0.05, 0.11, 0.26, 8), tua, [0, -0.2, 0]], [cyl(0.112, 0.118, 0.035, 8), emas, [0, -0.33, 0]]], { celah: 0 })
/** jaring tirai: x = 0..1 dari tepi ke tengah, y = 0..1, z = sisi; bentuknya dihitung di kartu grafis (TIRAI) */
export function geoTirai() {
  const t = [], nx = 36, ny = 12; for (const k of [-1, 1]) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = (a, b) => [a / nx, b === 1 ? 0.035 : b / ny, k], w = j ? '#cf1f3d' : '#f2b52a'; t.push([q(i, j), q(i + 1, j), q(i + 1, j + 1), w], [q(i, j), q(i + 1, j + 1), q(i, j + 1), w]) }
  return rakit([[sisiRata(t), { k: 0.28 }]], { celah: 0 })
}
export const TIRAI = { pars: 'uniform float uBuka; uniform vec4 uKain;', ubah: `
  float sisi = position.z, u = position.x, y = position.y, ikat = exp(-pow((y - .36)*6.5, 2.)), l = sin(6.2832*(u*6. + .09*uAngin*sin(uT*.8 + y*3. + sisi)*(1. - u)));
  float lebar = mix(.512*uKain.x, .06*uKain.x*(1. - .36*ikat + .4*pow(1. - y, 3.)), uBuka);
  p = vec4(sisi*(.5*uKain.x - u*lebar), uKain.z + y*uKain.y, uKain.w + l*mix(.17, .11, uBuka) + uAngin*.05*sin(uT*.9 + u*5.)*(1. - y), 1.); vC.a = .3 + .7*(l*.5 + .5);` }
export const geoIkat = () => rakit([[rbox(1, 0.11, 0.3, 0.04), emas], [rbox(1.04, 0.035, 0.33, 0.012), tua, [0, 0.075, 0]], [rbox(1.04, 0.035, 0.33, 0.012), tua, [0, -0.075, 0]]], { celah: 0 })

// ---------- papan jawaban dan koin ----------
export function geoPapan() {
  const x = PW / 2, y = PH / 2
  const bingkai = rakit([[rbox(PW + 0.115, PH + 0.13, 0.1, 0.03), { w: '#8a4a24', k: 0.4 }], [rbox(PW + 0.03, PH + 0.03, 0.126, 0.012), { w: '#4d2410', k: 0.2 }], ...[-1, 1].flatMap((a) => [...[-1, 1].flatMap((b) => [[rbox(0.17, 0.17, 0.15, 0.03), emas, [a * (x - 0.02), b * (y - 0.008), 0]], [new THREE.OctahedronGeometry(0.036), tua, [a * (x - 0.02), b * (y - 0.008), 0.08]]])])], { sel: 0.06, celah: 0.7 })
  return rakit([[bingkai, null], ...[-1, 1].flatMap((k) => [[torus(0.06, 0.02, 4, 9), emas, [k * PW * 0.36, y + 0.125, 0]], [cyl(0.017, 0.017, 14, 5), { w: '#d9b98a', k: 0 }, [k * PW * 0.36, y + 7.2, 0]]])], { celah: 0 })
}
export const geoKoin = () => rakit([[new THREE.CylinderGeometry(0.205, 0.205, 0.045, 24).rotateX(PI / 2), emas], [torus(0.196, 0.018, 6, 24), emas, [0, 0, 0.02]]], { celah: 0 })

// ---------- boneka kayu; tiap potongan dipakai semua pemain, warna bajunya dari warna instance ----------
const baju = { w: '#ececec', k: 0.22, c: 1 }, celana = { w: '#6d6690', k: 0.15, c: 1 }, kulit = { w: KAYU, k: 0.38 }
export const BAGIAN = {
  badan: () => rakit([
    [putar([[0, 0.33], [0.4, 0.315], [0.43, 0.335], [0.418, 0.42], [0.405, 0.52], [0.388, 0.63], [0.342, 0.77], [0.27, 0.9], [0.17, 0.985], [0, 0.99]], 24), baju, undefined, undefined, [1, 1, 0.84]],
    [torus(0.42, 0.022, 4, 24), emas, [0, 0.345, 0], [PI / 2, 0, 0], [1, 0.84, 1]], [ball(0.35, 12, 7), celana, [0, 0.36, 0], undefined, [1, 0.62, 0.84]],
    ...[-1, 1].flatMap((s) => [[cyl(0.1, 0.09, 0.2, 8), celana, [s * 0.17, 0.18, 0.02]], [ball(0.165, 11, 7), { w: '#5b3020', k: 0.75 }, [s * 0.18, 0.12, 0.08], undefined, [1, 0.72, 1.4]], [rbox(0.3, 0.05, 0.46, 0.025), { w: '#2a1710', k: 0.3 }, [s * 0.18, 0.03, 0.08]], [new THREE.OctahedronGeometry(0.06), emas, [s * 0.18, 0.225, 0.2]]]),
    ...kali(12, (i) => { const a = (i / 12) * PI * 2; return [[new THREE.IcosahedronGeometry(0.085), { w: i % 2 ? '#fffdf5' : '#ece4ee', k: 0.1 }, [Math.sin(a) * 0.215, 0.965, Math.cos(a) * 0.19], [0, a, 0], [0.95, 0.66, 1.2]]] }),
    [torus(0.196, 0.022, 4, 20), emas, [0, 0.62, 0.334], [-0.08, 0, 0]], [ball(0.03, 8, 6), emas, [0, 0.39, 0.362]],
  ], { sel: 0.055, besar: 0.3 }),
  kepala: () => rakit([
    [ball(0.44, 22, 15), kulit, [0, 0.4, 0], undefined, [1, 0.96, 0.95]],
    ...[-1, 1].flatMap((s) => [[ball(0.1, 10, 7), { w: '#ff9880', k: 0.2 }, [s * 0.265, 0.27, 0.308], [0, s * 0.68, 0], [1, 0.72, 0.28]], [ball(0.1, 9, 7), kulit, [s * 0.44, 0.38, 0], undefined, [0.5, 1, 0.8]], [ball(0.055, 8, 6), { w: '#dd9f72', k: 0.1 }, [s * 0.468, 0.38, 0.03], undefined, [0.5, 1, 0.8]]]),
  ], { sel: 0.06, celah: 0.5 }),
  lengan: () => rakit([[ball(0.105, 10, 6), baju, [0, -0.01, 0]], [cyl(0.088, 0.112, 0.27, 12), baju, [0, -0.15, 0]], [torus(0.1, 0.03, 5, 12), { w: PUTIH, k: 0.1 }, [0, -0.295, 0], [PI / 2, 0, 0]], [ball(0.115, 10, 7), kulit, [0, -0.41, 0]], [ball(0.046, 8, 6), kulit, [0, -0.375, 0.105]]], { sel: 0.045 }),
  mata: () => rakit([-1, 1].flatMap((k) => [[ball(0.1, 14, 9), { w: PUTIH, k: 0.9 }, [k * 0.155, 0, 0], [0, k * 0.3, 0], [0.95, 1.22, 0.5]], [ball(0.056, 11, 7), { w: '#241a3c', k: 1 }, [k * 0.15, -0.005, 0.038], undefined, [0.95, 1.22, 0.45]], [ball(0.019, 6, 5), { w: '#ffffff', n: 0.6 }, [k * 0.15 + 0.018, 0.034, 0.064]]]), { celah: 0 }),
  alis: () => rakit([[rbox(0.16, 0.042, 0.05, 0.018), { w: '#5f3820', k: 0.1 }]], { celah: 0 }),
  mulut: () => rakit([[ball(0.1, 16, 10), { w: '#6d142c', k: 0.5 }, undefined, undefined, [1, 1, 0.35]], [ball(0.055, 10, 7), { w: '#ff6b7a', k: 0.6 }, [0, -0.045, 0.012], undefined, [1, 0.6, 0.45]], [rbox(0.1, 0.035, 0.03, 0.01), { w: PUTIH, k: 0.6 }, [0, 0.062, 0.02]]], { celah: 0 }),
  batang: () => rakit([[new THREE.CylinderGeometry(0.052, 0.068, 1, 12).rotateX(PI / 2).translate(0, 0, 0.5), { w: '#e5a468', k: 0.35 }], ...[0.3, 0.55, 0.8].map((z, i) => [new THREE.CylinderGeometry(0.06 - i * 0.003, 0.0625 - i * 0.003, 0.03, 12).rotateX(PI / 2), { w: '#c98548', k: 0.3 }, [0, 0, z]])], { celah: 0 }),
  ujung: () => rakit([[ball(0.082, 16, 12), { w: '#ff5f4a', k: 0.95 }]], { celah: 0 }),
  pensil: () => rakit([[cyl(0.03, 0.03, 0.34, 6), '#ffb52e', [0, 0.1, 0]], [cone(0.03, 0.09, 6), '#f1d2a4', [0, -0.11, 0], [PI, 0, 0]], [cone(0.012, 0.036, 6), INK, [0, -0.14, 0], [PI, 0, 0]], [cyl(0.032, 0.032, 0.035, 6), { w: '#d5dae0', k: 0.9 }, [0, 0.265, 0]], [cyl(0.032, 0.032, 0.06, 6), '#ff5fb0', [0, 0.31, 0]]], { celah: 0 }),
  kertas: () => rakit([[rbox(0.45, 0.55, 0.03, 0.012), { w: '#8a5a34', k: 0.3 }, [0, 0, -0.016]], [box(0.4, 0.5, 0.014), { w: PUTIH, k: 0.02 }, [0, 0, 0.006]], [rbox(0.16, 0.06, 0.05, 0.015), { w: '#d5dae0', k: 0.9 }, [0, 0.25, 0.01]], ...[0, 1, 2, 3].map((j) => [box(j === 3 ? 0.16 : 0.28, 0.02, 0.016), '#8d86b5', [j === 3 ? -0.06 : 0, 0.13 - j * 0.1, 0.008]])], { celah: 0 }),
}
/** rambut dan topi; letaknya di kepala */
const rambut = (w, n) => [-1, 1].flatMap((s) => [[gumpal(w, n + 1 + s, 0), { k: 0.1 }, [s * 0.37, 0.52, -0.1], [0, n, 0], [0.11, 0.17, 0.2]]]).concat([[gumpal(w, n), { k: 0.1 }, [0, 0.42, -0.24], undefined, [0.37, 0.3, 0.22]]])
const TOPI = [
  () => { const t = [], n = 16, q = (i, r, y) => { const a = (i / n) * PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r] }; for (let i = 0; i < n; i++) { const w = i % 2 ? '#e6c078' : '#d3a655', j = i + 1; for (const [r, y, R, Y, l] of [[0.03, 1.1, 0.36, 0.89, 0.02], [0.36, 0.89, 0.68, 0.68, 0]]) t.push([q(i, r, y), q(i, R, Y), q(j, R, Y), geser(w, l)], [q(i, r, y), q(j, R, Y), q(j, r, y), geser(w, l + 0.012)]); t.push([q(i, 0.68, 0.68), [0, 0.78, 0], q(j, 0.68, 0.68), '#8a6230']) } return [[sisiRata(t), { k: 0.1 }], [torus(0.675, 0.026, 5, 16), '#9c6c30', [0, 0.68, 0], [PI / 2, 0, 0]], [torus(0.36, 0.012, 4, 16), '#9c6c30', [0, 0.895, 0], [PI / 2, 0, 0]], [ball(0.05, 8, 6), '#9c6c30', [0, 1.1, 0]]] }, // caping
  () => [[cyl(0.37, 0.42, 0.3, 24), { w: '#29253f', k: 0.25 }, [0, 0.83, -0.02]], [cyl(0.355, 0.37, 0.03, 24), { w: '#3c3658', k: 0.25 }, [0, 0.995, -0.02]], [cyl(0.424, 0.428, 0.05, 24), { w: '#433c66', k: 0.3 }, [0, 0.7, -0.02]], [rbox(0.09, 0.11, 0.04, 0.02), emas, [0, 0.84, 0.375], [-0.15, 0, 0]]], // peci
  () => [[putar([[0, 0.69], [0.56, 0.7], [0.6, 0.735], [0.59, 0.76], [0.36, 0.735], [0.335, 0.95], [0.375, 1.24], [0.35, 1.26], [0, 1.25]], 24), { w: '#3a2b66', k: 0.45 }], [cyl(0.352, 0.366, 0.12, 24), { w: '#ff5a5f', k: 0.25 }, [0, 0.805, 0]], [rbox(0.13, 0.1, 0.04, 0.02), emas, [0.1, 0.81, 0.355]], ...[0, 1, 2].map((i) => [cone(0.045, 0.4, 5), ['#35c28f', '#ffd75a', '#4cc9f0'][i], [-0.34 - i * 0.03, 1, 0.1 - i * 0.06], [0, 0, 0.35 + i * 0.16]])], // topi sulap berbulu
  () => [[new THREE.SphereGeometry(0.47, 20, 9, 0, PI * 2, 0, PI / 2), { w: '#ffcf33', k: 0.6 }, [0, 0.52, 0]], [cyl(0.52, 0.53, 0.05, 24), { w: '#f0b000', k: 0.6 }, [0, 0.53, 0.05]], ...[-1, 0, 1].map((k) => [torus(0.475 - Math.abs(k) * 0.045, 0.032, 5, 14, PI), { w: '#f0b000', k: 0.6 }, [k * 0.17, 0.53, 0], [0, PI / 2, 0]]), [cyl(0.09, 0.1, 0.08, 12), { w: '#59616e', k: 0.6 }, [0, 0.76, 0.43], [PI / 2 - 0.25, 0, 0]], [cyl(0.072, 0.072, 0.02, 12), { w: '#fff3b0', n: 0.9 }, [0, 0.772, 0.475], [PI / 2 - 0.25, 0, 0]]], // helm proyek berlampu
  () => [[cone(0.3, 0.64, 12), { w: '#ff5fb0', k: 0.3 }, [0, 1.02, 0]], ...[[0.235, 0.86], [0.155, 1.03], [0.08, 1.19]].map(([r, y], i) => [torus(r, 0.03, 5, 12), { w: ['#fffdf5', '#ffd75a', '#8fe8ff'][i], k: 0.2 }, [0, y, 0], [PI / 2, 0, 0]]), [kusut(0.12, EMAS, 3), { k: 0.2 }, [0, 1.37, 0]], ...kali(10, (i) => [[ball(0.05, 7, 5), i % 2 ? '#fffdf5' : '#8fe8ff', [Math.sin(i * 0.628) * 0.3, 0.71, Math.cos(i * 0.628) * 0.3]]])], // topi pesta
  () => [[cyl(0.385, 0.36, 0.17, 24), emas, [0, 0.77, 0]], [torus(0.37, 0.03, 5, 24), tua, [0, 0.69, 0], [PI / 2, 0, 0]], ...kali(8, (i) => { const a = (i / 8) * PI * 2, x = Math.sin(a) * 0.35, z = Math.cos(a) * 0.35; return [[cone(0.115, 0.28, 4), emas, [x, 0.97, z], [0, a, 0], [1, 1, 0.45]], [ball(0.036, 7, 5), { w: PUTIH, k: 0.8 }, [x, 1.13, z]], [ball(0.05, 7, 5), { w: ['#ff4d4d', '#35b8ff', '#35c28f'][i % 3], k: 1 }, [x * 1.1, 0.77, z * 1.1]]] }), [ball(0.33, 14, 9), { w: '#b8325a', k: 0.15 }, [0, 0.8, 0], undefined, [1, 0.75, 1]]], // mahkota
  () => { const p = [[0, 0.7], [0.66, 0.7], [0.69, 0.725], [0.66, 0.745], [0.33, 0.73], [0.325, 0.92], [0.28, 1.05], [0.14, 1.06], [0, 1.0]], g = putar(p, 24), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), r = Math.hypot(x, q.getZ(i)); if (r > 0.34) q.setY(i, q.getY(i) + Math.pow(Math.abs(x), 2) * 0.42 - 0.04) } g.computeVertexNormals(); return [[g, { w: '#ad6a3a', k: 0.2 }, undefined, undefined, [1, 1, 0.84]], [cyl(0.336, 0.342, 0.075, 24), { w: '#552d16', k: 0.3 }, [0, 0.775, 0], undefined, [1, 1, 0.84]], [new THREE.OctahedronGeometry(0.06), emas, [0, 0.78, 0.29]]] }, // topi koboi
  () => [[ball(0.5, 20, 12), { w: '#17a39c', k: 0.1 }, [0.08, 0.77, 0], [0, 0, -0.18], [1, 0.36, 1]], [torus(0.37, 0.045, 6, 20), { w: '#0f7f7a', k: 0.1 }, [0.02, 0.7, 0], [PI / 2, -0.06, 0]], [cyl(0.03, 0.04, 0.13, 6), '#0f7a78', [0.13, 0.97, 0]], [new THREE.OctahedronGeometry(0.07), emas, [-0.2, 0.8, 0.36]]], // baret
]
const RAMBUT = ['#3b2420', '#211a2b', '#6b3a22', '#3b2420', '#b8622c', '#2b1e2c', '#d9a04a', '#4a2c3c']
export const geoTopi = (i) => rakit([...TOPI[i % 8](), ...rambut(RAMBUT[i % 8], i)], { sel: 0.07, celah: 0.8 })

// ---------- bahan khusus panggung ----------
/** bahan ringan di luar bahan padat bersama; semuanya memakai U yang sama */
export function buatBahan(U) {
  const v = (value) => ({ value }), semua = [], buat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, toneMapped: false, uniforms: { ...U, ...uniforms }, ...o }); semua.push(m); return m }
  const aditif = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, derau = 'float derau(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }'
  return {
    uLatar: (U.uLatar = v(1)),
    latar: buat('varying vec3 vC; void main(){ vC = color.rgb; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', `uniform float uLatar; varying vec3 vC; ${AKHIR}\nvoid main(){ gl_FragColor = vec4(akhir(vC*uLatar, 0.), 1.);\n#include <colorspace_fragment>\n}`, {}, { vertexColors: true, side: THREE.DoubleSide }),
    /** semua cahaya kecil sekaligus: bintang, jendela, bohlam, lampu kaki, debu. benih = [ukuran, gerak, kedip, acak] */
    cahaya: buat('attribute vec4 benih; attribute vec3 rona; uniform float uT, uSkala, uAngin; varying vec3 vC; void main(){ vec3 p = position; float a = benih.w*6.283, t = uT*(.25 + .2*benih.w); p += benih.y*uAngin*vec3(sin(t + a)*.9 + sin(t*.6 + a*3.)*.5, sin(t*.8 + a*2.)*.7, cos(t*.7 + a)*.4); vC = rona*(1. - benih.z*(.5 + .5*sin(uT*(.8 + benih.w*1.6) + a*7.))); vec4 m = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*m; gl_PointSize = max(1.5, uSkala*benih.x/-m.z); }', 'uniform vec3 uHangat; varying vec3 vC; void main(){ float d = max(0., 1. - length(gl_PointCoord - .5)*2.); gl_FragColor = vec4(vC*(.35 + .65*min(1., uHangat.r)), d*d*(.3 + .7*d*d));\n#include <colorspace_fragment>\n}', {}, aditif),
    /** berkas lampu sorot: lembut di tepi, beralur debu tipis */
    berkas: (kuat) => buat('varying vec2 q; void main(){ q = position.xy; vec3 p = position; p.x *= mix(.09, 1., -p.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }', `uniform float uT, uKuat; varying vec2 q; ${derau}\nvoid main(){ float t = -q.y, u = 1. - q.x*q.x, a = u*u*(.25 + .75*u*u)*smoothstep(0., .05, t)*pow(1. - t, 1.25); a *= .86 + .14*sin(q.x*9. + uT*.35 + sin(t*5. - uT*.3)*1.4); gl_FragColor = vec4(vec3(1., .84, .5), max(0., a*uKuat + (derau(gl_FragCoord.xy) - .5)*.008)); }`, { uKuat: v(kuat) }, { ...aditif, side: THREE.DoubleSide }),
    kolam: buat('varying vec2 q; void main(){ q = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', 'uniform float uKuat; varying vec2 q; void main(){ float d = length(q); gl_FragColor = vec4(1., .8, .48, uKuat*(smoothstep(1., .72, d)*.5 + smoothstep(1., .0, d)*.35)); }', { uKuat: v(0) }, aditif),
    noda: buat('varying vec2 q; void main(){ q = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position, 1.); }', 'varying vec2 q; void main(){ float d = max(0., 1. - length(q)); gl_FragColor = vec4(.1, .03, .06, d*d*(3. - 2.*d)*.8); }', {}, { transparent: true, depthWrite: false }),
    /** bingkai bercahaya di belakang papan; warna sudah sRGB dan prakali */
    bingkai: (warna, garis, kuat = 1) => buat('varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', `uniform vec3 uWarna; uniform float uT, uGaris, uKuat; varying vec2 q; void main(){ vec2 d = abs(q) - vec2(${(PW / 2 + 0.03).toFixed(3)}, ${(PH / 2 + 0.03).toFixed(3)}); float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .05, g = 1. - smoothstep(.0, .6, s), a = uGaris*(1. - smoothstep(.095, .115, s)); gl_FragColor = vec4(uWarna*(a + (1. - a)*g*g*(.62 + .1*sin(uT*3.))), a)*uKuat; }`, { uWarna: v(new THREE.Color().setStyle(warna, THREE.LinearSRGBColorSpace)), uGaris: v(garis), uKuat: v(kuat) }, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending }),
    /** lencana dan koin: satu gambar berisi 4 × 4 kotak */
    stiker: (peta) => buat('attribute vec2 petak; varying vec2 q; varying float s; void main(){ q = (uv + petak)*.25; vec4 w = modelMatrix*instanceMatrix*vec4(position, 1.); s = normalize(mat3(instanceMatrix)*normal).z; gl_Position = projectionMatrix*viewMatrix*w; }', 'uniform sampler2D uGambar; uniform float uLencana; varying vec2 q; varying float s; void main(){ gl_FragColor = vec4(texture2D(uGambar, q).rgb*uLencana*(.55 + .45*abs(s)), 1.);\n#include <colorspace_fragment>\n}', { uGambar: v(peta), uLencana: v(1) }),
    /** hujan kertas dari kedua sisi; seluruh lintasannya rumus waktu */
    konfeti: buat('attribute vec4 benih; attribute vec3 rona; uniform float uLama, uTinggi, uLebar; varying vec3 vC; varying vec3 vP; mat3 R(vec3 a){ vec3 c = cos(a), s = sin(a); return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z - c.x*s.z, s.x*s.y*s.z + c.x*c.z, s.x*c.y, c.x*s.y*c.z + s.x*s.z, c.x*s.y*s.z - s.x*c.z, c.x*c.y); } void main(){ float e = uLama, k = benih.x < .5 ? -1. : 1., a = .6 + benih.y*.62, v = uTinggi*(.55 + benih.z*.5); vec3 o = vec3(k*(uLebar*.5 - cos(a)*v*.75*(1. - exp(-e*1.5))) + sin(e*2.3 + benih.w*20.)*.22*min(1., e), .6 + sin(a)*v*e*1.5 - 2.1*e*e, 1.6 + benih.w*.9); vec3 p = R(vec3(e*5. + benih.y*40., e*4. + benih.z*60., benih.w*30.))*(position*clamp((3.4 - e)*1.5, 0., 1.)*(.75 + benih.w*.6)); vC = rona; vec4 w = vec4(o + p, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }', 'varying vec3 vC; varying vec3 vP; void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); gl_FragColor = vec4(vC*(.55 + .6*abs(n.z) + .35*pow(abs(n.y), 6.)), 1.);\n#include <colorspace_fragment>\n}', { uLama: v(9), uTinggi: v(8), uLebar: v(10) }, { side: THREE.DoubleSide }),
    buang() { semua.forEach((m) => m.dispose()) },
  }
}
/** titik-titik cahaya: [x, y, z, warna, ukuran, gerak, kedip] */
export function geoCahaya(titik) {
  const n = titik.length, p = new Float32Array(n * 3), w = new Float32Array(n * 3), b = new Float32Array(n * 4); titik.forEach(([x, y, z, c, u, g = 0, k = 0.12], i) => { p.set([x, y, z], i * 3); C.set(c).toArray(w, i * 3); b.set([u, g, k, acakan(i * 1.7 + 3)], i * 4) })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('rona', new THREE.BufferAttribute(w, 3)); g.setAttribute('benih', new THREE.BufferAttribute(b, 4)); return g
}
export function geoKonfeti(n, warna) {
  const q = new THREE.PlaneGeometry(0.17, 0.1), g = new THREE.InstancedBufferGeometry(), b = new Float32Array(n * 4), w = new Float32Array(n * 3); g.index = q.index; g.setAttribute('position', q.attributes.position)
  for (let i = 0; i < n; i++) { b.set([i % 2, acakan(i * 3.1), acakan(i * 5.7 + 2), acakan(i * 7.3 + 1)], i * 4); C.set(warna[i % warna.length]).toArray(w, i * 3) }
  g.setAttribute('benih', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('rona', new THREE.InstancedBufferAttribute(w, 3)); g.instanceCount = n; return g
}
/** cahaya hangat di lantai (B) dan gelap di belakang panggung (R), menurut lebar panggung 0..1 dan kedalaman z -5..1.6 */
export const PETA = [-5, 6.6]
export function petaPanggung(lampu) {
  const w = 128, h = 32, d = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const z = PETA[0] + ((y + 0.5) / h) * PETA[1], u = (x + 0.5) / w; let b = 0; for (const l of lampu) b += Math.exp(-(((u - l) * 15) ** 2) - ((1.15 - z) / 0.75) ** 2); b = b * 0.62 + 0.3 * Math.exp(-(((u - 0.5) * 2.6) ** 2) - ((z + 0.4) / 1.9) ** 2); d.set([255 * (0.25 + 0.75 * Math.min(1, Math.max(0, (z + 4.9) / 2.6))), 255, 255 * Math.min(1, b), 0], (y * w + x) * 4) }
  const t = new THREE.DataTexture(d, w, h); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
/** banyak benda sebentuk dalam satu panggilan gambar; letaknya diambil dari simpul-simpul yang sedang tampak */
export class Kawanan {
  constructor(geo, bahan, max, { warna = null, petak = false } = {}) {
    const m = (this.m = new THREE.InstancedMesh(geo, bahan, max)); m.frustumCulled = false; this.simpul = []
    if (warna) for (let i = 0; i < max; i++) m.setColorAt(i, C.set(warna[i % warna.length]))
    if (petak) { this.petak = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); geo.setAttribute('petak', this.petak) }
    m.count = 0; m.visible = false
  }
  isi() {
    const a = this.m.instanceMatrix.array, max = a.length / 16; let n = 0
    for (const s of this.simpul) if (s.visible && n < max) { s.matrixWorld.toArray(a, n * 16); if (this.petak) this.petak.array.set(s.userData.petak, n * 2); n++ }
    this.m.count = n; this.m.visible = n > 0; if (n) { this.m.instanceMatrix.needsUpdate = true; if (this.petak) this.petak.needsUpdate = true }
  }
}
