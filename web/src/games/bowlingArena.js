// Arena bowling: hanya tampilan, jadi tiap pemain boleh memakai arena yang berbeda dalam permainan yang sama.
// Menambah arena = menambah satu isian di ARENA: warna, langit (kanvas), mural di atas pin, dekor kiri-kanan, dan partikel.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PI = Math.PI
let bibit = 1
const acak = (a = 0, b = 1) => { bibit = (bibit * 16807) % 2147483647; return a + (b - a) * (bibit / 2147483647) }
const pilih = (l) => l[Math.floor(acak(0, l.length))]
const kanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }

// ---------- kuas ----------
const turun = (x, W, H, l, y0 = 0, y1 = H) => { const g = x.createLinearGradient(0, y0, 0, y1); l.forEach((w, i) => g.addColorStop(i / (l.length - 1), w)); x.fillStyle = g; x.fillRect(0, y0, W, y1 - y0 + 1) }
const pijar = (x, a, b, r, w, t = 0) => { const g = x.createRadialGradient(a, b, r * t, a, b, r); g.addColorStop(0, w); g.addColorStop(1, 'rgba(0,0,0,0)'); x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); x.restore() }
const bundar = (x, a, b, r, w, s = r) => { x.fillStyle = w; x.beginPath(); x.ellipse(a, b, r, s, 0, 0, 7); x.fill() }
const bintang = (x, W, H, n, y1, w = '255,255,255') => { for (let i = 0; i < n; i++) bundar(x, acak(0, W), acak(0, y1), acak(0.5, 1.9), `rgba(${w},${acak(0.3, 1)})`) }
/** barisan bukit atau puncak: tinggi acak halus */
const bukit = (x, W, H, y, t, w, n = 9, runcing = false) => { x.fillStyle = w; x.beginPath(); x.moveTo(0, H); let a = acak(0.2, 1); x.lineTo(0, y - a * t); for (let i = 1; i <= n; i++) { const b = acak(0.15, 1), p = (i * W) / n; if (runcing) { x.lineTo(p - (W / n) * acak(0.3, 0.6), y - b * t); x.lineTo(p, y - acak(0, 0.3) * t) } else { const q = p - W / n / 2; x.bezierCurveTo(q, y - a * t, q, y - b * t, p, y - b * t) } a = b } x.lineTo(W, H); x.fill() }
const awan = (x, a, b, s, w) => { for (const [p, q, r] of [[-1.3, 0.1, 0.6], [-0.5, -0.25, 0.85], [0.4, -0.1, 0.75], [1.2, 0.15, 0.5], [0, 0.25, 0.9]]) bundar(x, a + p * s, b + q * s, r * s, w, r * s * 0.55) }
const tulis = (x, W, H, t, w, garis, s = 0.34, y = 0.5) => { x.font = `900 ${H * s}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const k = Math.min(1, (W * 0.84) / x.measureText(t).width); if (k < 1) x.font = x.font.replace(/[\d.]+px/, `${H * s * k}px`); x.lineWidth = H * 0.07 * Math.max(0.6, k); x.strokeStyle = garis; x.strokeText(t, W / 2, H * y); x.fillStyle = w; x.fillText(t, W / 2, H * y) }
/** pin besar hiasan mural */
const pinBesar = (x, a, b, s, w = '#fffdf5', g = '#e0263c') => { x.save(); x.translate(a, b); x.scale(s, s); x.fillStyle = w; x.beginPath(); x.moveTo(-0.13, 0.5); x.bezierCurveTo(-0.3, 0.1, -0.05, -0.05, -0.08, -0.22); x.bezierCurveTo(-0.16, -0.56, 0.16, -0.56, 0.08, -0.22); x.bezierCurveTo(0.05, -0.05, 0.3, 0.1, 0.13, 0.5); x.closePath(); x.fill(); x.fillStyle = g; x.fillRect(-0.075, -0.2, 0.15, 0.035); x.fillRect(-0.07, -0.13, 0.14, 0.035); x.restore() }

// ---------- bentuk ----------
const geo = {
  kotak: (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0),
  tabung: (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0),
  kerucut: (r, h, n = 8) => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0),
  bola: (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)),
  batu: (r) => new THREE.DodecahedronGeometry(r, 0),
  kristal: (r, h) => new THREE.OctahedronGeometry(r).scale(1, h / r / 2, 1).translate(0, h / 2, 0),
  cincin: (r, t, a = PI * 2) => new THREE.TorusGeometry(r, t, 6, 24, a),
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color()
const letak = ([x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(a, b, c)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))
/** gabungkan bagian [geometri, warna, posisi, putaran, skala] jadi satu bentuk berwarna */
function gabung(l) {
  const g = l.map(([b, w, p, r, s, induk]) => {
    const o = b.index ? b.toNonIndexed() : b.clone(), n = o.attributes.position.count, c = new Float32Array(n * 3), m = letak(p, r, s)
    if (induk) m.premultiply(induk)
    o.applyMatrix4(m); o.deleteAttribute('uv'); C.set(w); for (let i = 0; i < n; i++) C.toArray(c, i * 3)
    o.setAttribute('color', new THREE.BufferAttribute(c, 3)); b.dispose(); return o
  })
  const r = mergeGeometries(g); g.forEach((o) => o.dispose()); return r
}

// ---------- dekor ----------
const D = {
  kelapa() { const l = [], b = acak(0.1, 0.3); let x = 0; for (let i = 0; i < 7; i++) { l.push([geo.tabung(0.1 - i * 0.006, 0.12 - i * 0.006, 0.55, 7), i % 2 ? '#7a5534' : '#8c643f', [x, i * 0.52, 0], [0, 0, -b * 0.4]]); x += b * 0.22 * (1 + i * 0.3) } for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; for (let k = 0; k < 3; k++) l.push([geo.kerucut(0.2 - k * 0.04, 0.8, 4), pilih(['#2f7d3a', '#3f9a45', '#256b33']), [x + Math.cos(a) * k * 0.55, 3.7 + 0.15 - k * k * 0.12, Math.sin(a) * k * 0.55], [0, -a, -PI / 2 - 0.15 - k * 0.3], [0.5, 1, 1.6]]) } for (let i = 0; i < 3; i++) l.push([geo.bola(0.12, 8), '#5b3a1e', [x + Math.cos(i * 2) * 0.15, 3.55, Math.sin(i * 2) * 0.15]]); return l },
  batu: (w = ['#57534f', '#6d6862']) => () => [[geo.batu(0.6), pilih(w), [0, 0.15, 0], [acak(0, 3), acak(0, 3), 0], [1.2, 0.8, 1]], [geo.batu(0.35), pilih(w), [0.6, 0.05, 0.2], [acak(0, 3), 0, 0]]],
  kristal: (w) => () => Array.from({ length: 5 }, (_, i) => [geo.kristal(acak(0.12, 0.28), acak(0.7, 2.2)), pilih(w), [acak(-0.5, 0.5), -0.1, acak(-0.5, 0.5)], [acak(-0.35, 0.35), i, acak(-0.35, 0.35)]]),
  stupa() { const l = [[geo.kotak(2.1, 0.35, 2.1), '#5d574f'], [geo.kotak(1.7, 0.3, 1.7), '#6a645b', [0, 0.35, 0]], [geo.tabung(0.75, 0.85, 0.25, 16), '#57514a', [0, 0.65, 0]]]; l.push([new THREE.SphereGeometry(0.72, 16, 10, 0, PI * 2, 0, PI * 0.55).scale(1, 1.25, 1).translate(0, 0.55, 0), '#726b61', [0, 0.45, 0]]); for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) { const a = ((i + (j % 2) / 2) / 12) * PI * 2, r = 0.74 - j * j * 0.05; l.push([geo.kotak(0.12, 0.12, 0.06), '#2c2824', [Math.sin(a) * r, 1.05 + j * 0.24, Math.cos(a) * r], [0, a, PI / 4]]) } l.push([geo.kotak(0.3, 0.2, 0.3), '#5d574f', [0, 1.83, 0]], [geo.kerucut(0.14, 0.75, 8), '#6a645b', [0, 2.03, 0]]); return l },
  candi() { const l = []; let y = 0; for (let i = 0; i < 5; i++) { const s = 3.4 - i * 0.62; l.push([geo.kotak(s, 0.55, s), i % 2 ? '#665e54' : '#574f47', [0, y, 0]]); y += 0.55; for (const a of [-1, 1]) for (const b of [-1, 1]) l.push([geo.kerucut(0.16, 0.5, 6), '#4b443d', [a * s * 0.42, y, b * s * 0.42]]) } l.push([geo.tabung(0.35, 0.5, 0.5, 8), '#665e54', [0, y, 0]], [geo.kerucut(0.3, 1.1, 8), '#574f47', [0, y + 0.5, 0]], [geo.kotak(0.8, 1.2, 0.3), '#15100c', [0, 0.1, 1.6]]); return l },
  permen() { const w = pilih(['#ff5d8f', '#5dc7ff', '#8be36b', '#ffb13d', '#b07bff']), l = [[geo.tabung(0.06, 0.06, 2.1, 8), '#ffffff']]; for (let i = 0; i < 4; i++) l.push([new THREE.CylinderGeometry(0.78 - i * 0.19, 0.78 - i * 0.19, 0.2 + i * 0.03, 24).rotateX(PI / 2), i % 2 ? '#fffaf5' : w, [0, 2.6, 0]]); return l },
  tongkat() { const l = [], n = 11; for (let i = 0; i < n; i++) l.push([geo.tabung(0.13, 0.13, 0.22, 10), i % 2 ? '#fff' : '#e5263f', [0, i * 0.2, 0]]); for (let i = 0; i < 9; i++) { const a = PI - (i / 8) * PI; l.push([geo.bola(0.14, 10), i % 2 ? '#e5263f' : '#fff', [0.45 + Math.cos(a) * 0.45, n * 0.2 + Math.sin(a) * 0.45, 0]]) } return l },
  permenKaret() { const w = pilih(['#ff8fc0', '#9be8ff', '#ffe27a', '#b6f58a']); return [[new THREE.SphereGeometry(0.7, 16, 8, 0, PI * 2, 0, PI / 2), w], [geo.cincin(0.68, 0.07), '#ffffff', [0, 0.04, 0], [PI / 2, 0, 0]]] },
  sakura() { const l = [[geo.tabung(0.12, 0.22, 1.9, 7), '#4a2c26', [0, 0, 0], [0, 0, 0.1]], [geo.tabung(0.06, 0.1, 1.2, 6), '#4a2c26', [-0.15, 1.6, 0], [0, 0, 0.7]], [geo.tabung(0.06, 0.1, 1.2, 6), '#4a2c26', [-0.15, 1.6, 0], [0.4, 0, -0.7]]]; for (let i = 0; i < 11; i++) l.push([new THREE.IcosahedronGeometry(acak(0.45, 0.85), 1), pilih(['#ffb7d1', '#ff9dc2', '#ffd3e2', '#f784b0']), [acak(-1.2, 1), acak(2.2, 3.5), acak(-0.9, 0.9)]]); return l },
  bambu() { const l = []; for (let i = 0; i < 6; i++) { const x = acak(-0.5, 0.5), z = acak(-0.5, 0.5), t = acak(-0.06, 0.06), w = pilih(['#5f9a3e', '#77b04b', '#4d8637']); for (let j = 0; j < 6; j++) l.push([geo.tabung(0.05, 0.055, 0.66, 7), w, [x - t * j * 0.68, j * 0.68, z], [0, 0, t]], [geo.tabung(0.065, 0.065, 0.04, 7), '#39622a', [x - t * j * 0.68, j * 0.68, z]]); for (let j = 0; j < 5; j++) l.push([geo.kerucut(0.07, 0.6, 4), '#6fb34a', [x + acak(-0.2, 0.2), acak(2.3, 4), z + acak(-0.2, 0.2)], [acak(1, 2), acak(0, 6), 0]]) } return l },
  torii: () => [[geo.tabung(0.14, 0.17, 3, 10), '#d5342b', [-1.3, 0, 0]], [geo.tabung(0.14, 0.17, 3, 10), '#d5342b', [1.3, 0, 0]], [geo.kotak(3.1, 0.2, 0.22), '#d5342b', [0, 2.35, 0]], [geo.kotak(3.9, 0.26, 0.34), '#1e1a20', [0, 3, 0]], [geo.kotak(0.3, 0.5, 0.12), '#1e1a20', [0, 2.5, 0]]],
  kaktus: () => [[geo.tabung(0.24, 0.27, 2, 9), '#3f7d43'], [geo.bola(0.24, 9), '#3f7d43', [0, 2, 0]], [geo.tabung(0.14, 0.14, 0.5, 8), '#478a4a', [0, 0.95, 0], [0, 0, -PI / 2]], [geo.tabung(0.14, 0.14, 0.75, 8), '#478a4a', [0.5, 0.9, 0]], [geo.tabung(0.13, 0.13, 0.45, 8), '#478a4a', [0, 1.2, 0], [0, 0, PI / 2]], [geo.tabung(0.13, 0.13, 0.55, 8), '#478a4a', [-0.45, 1.15, 0]], [geo.bola(0.1, 7), '#ff7aa8', [0, 2.25, 0]]],
  karang() { const w = pilih(['#ff6f7d', '#ff9f45', '#c86bff', '#ffd166', '#4fd1c5']), l = []; const c = (x, y, z, r, a, b, n) => { l.push([geo.tabung(r * 0.7, r, 0.5, 6), w, [x, y, z], [a, 0, b]]); if (n) for (const k of [-1, 1]) c(x - Math.sin(b) * 0.46, y + Math.cos(b) * 0.46, z + Math.sin(a) * 0.4, r * 0.7, a + acak(-0.5, 0.5), b + k * acak(0.3, 0.7), n - 1) }; c(0, -0.1, 0, 0.14, 0, 0, 3); return l },
  rumputLaut: () => Array.from({ length: 6 }, () => [geo.kerucut(0.09, acak(1.2, 2.8), 5), pilih(['#1f8a5b', '#2fae6f', '#14704d']), [acak(-0.4, 0.4), -0.1, acak(-0.4, 0.4)], [acak(-0.15, 0.15), 0, acak(-0.2, 0.2)], [1, 1, 0.4]]),
  gedung: (malam = true) => () => { const w = acak(1.4, 2.6), h = acak(3, 9), l = [[geo.kotak(w, h, w), pilih(malam ? ['#141a33', '#1b2140', '#10152b'] : ['#8b95a8', '#a3adbf']), [0, -3, 0]]]; return l },
  piramida: () => [[new THREE.ConeGeometry(3.2, 3.6, 4).rotateY(PI / 4).translate(0, 1.8, 0), '#d9a55b']],
  gunungApi: () => [[new THREE.CylinderGeometry(0.9, 3.6, 4, 9).translate(0, 2, 0), '#2a1a18'], [new THREE.CylinderGeometry(0.75, 0.85, 0.2, 9), '#ff7a1a', [0, 4, 0]]],
  asteroid: () => [[new THREE.IcosahedronGeometry(acak(0.3, 0.9), 1).scale(1, acak(0.6, 0.9), 1), pilih(['#6a6478', '#57506a', '#7d7488'])]],
  obor: () => [[geo.tabung(0.05, 0.05, 1.3, 7), '#3d2a1a'], [geo.tabung(0.14, 0.07, 0.2, 8), '#23170e', [0, 1.25, 0]]],
  apiObor: () => [[geo.kerucut(0.1, 0.34, 7), '#ffb13d', [0, 1.42, 0]], [geo.kerucut(0.055, 0.2, 7), '#fff1b0', [0, 1.44, 0]]],
  lampion: (w = '#ff5a3c') => () => [[new THREE.SphereGeometry(0.26, 12, 8).scale(1, 1.15, 1), w], [geo.tabung(0.12, 0.12, 0.06, 8), '#2b1a14', [0, 0.27, 0]], [geo.tabung(0.12, 0.12, 0.06, 8), '#2b1a14', [0, -0.33, 0]]],
  ikan: (w) => () => [[new THREE.SphereGeometry(0.22, 10, 7).scale(1.5, 0.8, 0.45), w], [new THREE.ConeGeometry(0.17, 0.24, 4).rotateZ(-PI / 2).scale(1, 1, 0.3), w, [-0.4, 0, 0]], [geo.bola(0.035, 6), '#101018', [0.2, 0.05, 0.085]], [geo.bola(0.035, 6), '#101018', [0.2, 0.05, -0.085]]],
  cemara: () => [[geo.tabung(0.1, 0.13, 0.5, 7), '#4a3526'], ...[0, 1, 2].flatMap((i) => [[geo.kerucut(0.85 - i * 0.22, 1, 9), '#1f5a4a', [0, 0.4 + i * 0.6, 0]], [geo.kerucut(0.6 - i * 0.17, 0.45, 9), '#f4fbff', [0, 0.97 + i * 0.6, 0]]])],
  papanNeon: (w) => () => { const b = pilih(['bulat', 'segitiga', 'kotak', 'petir']), c = pilih(w), l = []; if (b === 'bulat') l.push([geo.cincin(0.6, 0.05), c, [0, 1.6, 0]], [geo.cincin(0.38, 0.035), pilih(w), [0, 1.6, 0]]); else { const p = b === 'segitiga' ? [[-0.7, 1], [0.7, 1], [0, 2.2]] : b === 'kotak' ? [[-0.55, 1], [0.55, 1], [0.55, 2.1], [-0.55, 2.1]] : [[0.25, 2.4], [-0.4, 1.55], [0.05, 1.55], [-0.25, 0.8], [0.45, 1.75], [0, 1.75]]; p.forEach((a, i) => { const q = p[(i + 1) % p.length], d = Math.hypot(q[0] - a[0], q[1] - a[1]); l.push([geo.tabung(0.045, 0.045, d, 6), c, [a[0], a[1], 0], [0, 0, Math.atan2(-(q[0] - a[0]), q[1] - a[1])]]) }) } return l },
}

const LED = (a, b = a) => [a, b]
/** pola mural: latar gradasi, bentuk besar, lalu tulisan */
const mural = (w, f, t, tw, tg) => (x, W, H) => { turun(x, W, H, w); f?.(x, W, H); tulis(x, W, H, t, tw, tg) }
const sinarMatahari = (x, W, H, w, n = 18) => { x.fillStyle = w; for (let i = 0; i < n; i += 2) { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2; x.beginPath(); x.moveTo(W / 2, H * 0.6); x.lineTo(W / 2 + Math.cos(a) * W, H * 0.6 + Math.sin(a) * W); x.lineTo(W / 2 + Math.cos(b) * W, H * 0.6 + Math.sin(b) * W); x.fill() } }

// h (alat untuk dekor): h.sisi(buat, n, {dekat, jauh, z0, z1, y, s, nyala}) menebar di kiri dan kanan jalur; h.taruh(...) satu benda; h.hidup(...) benda bergerak
// hz = garis cakrawala di kanvas langit
export const ARENA = {
  klasik: {
    nama: 'Retro 70-an', papan: ['#e9b872', '#c98d48'], lantai: ['#4a1f1a', '#6b2e22'], pembatas: '#7c3b22', led: LED('#ffb347', '#ff7a3c'), pin: ['#fffaf0', '#d3202f'], kabut: ['#2a1210', 24, 70],
    hemi: ['#ffe2b8', '#6b3a20', 1.5], sinar: ['#fff0d6', 2], lingkungan: ['#ffd9a0', '#a8552e', '#4a2214'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#3a1a14', '#7a3a22', '#4a2016']); const w = ['#e8842c', '#f2c14e', '#c8452b', '#f6e3b4', '#7d2e1f']; for (let k = 0; k < 2; k++) w.forEach((c, i) => { x.strokeStyle = c; x.lineWidth = H * 0.035; x.beginPath(); const y = hz - H * (0.1 + i * 0.036), s = k ? -1 : 1, m = W / 2 - s * W * 0.02; x.moveTo(m - s * W, y); x.lineTo(m - s * W * 0.16, y); x.bezierCurveTo(m - s * W * 0.06, y, m - s * W * 0.07, y - H * 0.22 - i * H * 0.01, m + s * W * 0.05, y - H * 0.24); x.lineTo(m + s * W, y - H * 0.24); x.stroke() }); turun(x, W, H, ['#2c120d', '#1a0a08'], hz, H) },
    mural: mural(['#f2c14e', '#e8842c', '#c8452b'], (x, W, H) => { sinarMatahari(x, W, H, 'rgba(255,240,190,.35)'); pinBesar(x, W * 0.1, H * 0.55, H * 0.85); pinBesar(x, W * 0.9, H * 0.55, H * 0.85) }, 'KUBIKU BOWL', '#fff6dd', '#5a1f14'),
    hias: (h) => { h.sisi(() => [[geo.kotak(1.3, 0.3, 0.6), '#b5402c', [0, 0.1, 0]], [geo.kotak(1.3, 0.6, 0.16), '#cf5136', [0, 0.3, -0.3]], [geo.kotak(0.16, 0.45, 0.62), '#8f2f20', [-0.68, 0.1, 0]], [geo.kotak(0.16, 0.45, 0.62), '#8f2f20', [0.68, 0.1, 0]]], 4, { dekat: 1.8, jauh: 3.6, z0: -15, z1: -7, s: 0.8 }); h.sisi(() => [[geo.tabung(0.03, 0.03, 5, 6), '#d9a441', [0, 2.9, 0]], [new THREE.SphereGeometry(0.34, 16, 10, 0, PI * 2, 0, PI / 2), '#e8842c', [0, 2.6, 0]]], 6, { dekat: 0.8, jauh: 3.5, z0: -16, z1: -3, tanpaPutar: true }) },
    partikel: { n: 60, warna: '#ffd9a0', arah: [0, 0.03, 0], ukuran: 0.03 },
  },
  neon: {
    nama: 'Neon Malam', papan: ['#3b2a78', '#271a58'], lantai: ['#0a0718', '#150d30'], pembatas: '#120b28', led: LED('#ff2fd0', '#21e6ff'), pin: ['#e9f4ff', '#ff2fa8'], pinNyala: '#3a4cff', kabut: ['#0a0618', 20, 62],
    hemi: ['#8f7bff', '#2a0f55', 1.3], sinar: ['#cfd6ff', 1.3], lingkungan: ['#5a3cff', '#ff2fd0', '#0a2a55'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#05030f', '#150a38', '#3a0f5e']); x.strokeStyle = 'rgba(255,60,210,.5)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = hz + (i / 9) ** 2 * (H - hz); x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke() } const m = W / 2, r = H * 0.12; pijar(x, m, hz - r * 0.7, r * 2.4, 'rgba(255,60,170,.55)'); const g = x.createLinearGradient(0, hz - r * 1.9, 0, hz); g.addColorStop(0, '#ffe45c'); g.addColorStop(1, '#ff2f9a'); x.fillStyle = g; x.beginPath(); x.arc(m, hz - r * 0.75, r, 0, 7); x.fill(); x.fillStyle = '#260b4a'; for (let i = 0; i < 6; i++) x.fillRect(m - r, hz - r * 0.75 + r * (0.05 + i * 0.16), r * 2, r * (0.025 + i * 0.012)); bintang(x, W, H, 240, hz * 0.8, '190,210,255'); bukit(x, W, H, hz, H * 0.11, '#1a0a3a', 14, true) },
    mural: mural(['#12062e', '#3b0f6a'], (x, W, H) => { for (const [a, b, w] of [[0.12, 0.45, '#21e6ff'], [0.88, 0.5, '#ffe14d']]) { pijar(x, W * a, H * b, H * 0.6, w + '66'); x.strokeStyle = w; x.lineWidth = H * 0.03; x.beginPath(); x.arc(W * a, H * b, H * 0.28, 0, 7); x.stroke(); pinBesar(x, W * a, H * b, H * 0.42, '#ffffff', '#ff2fd0') } }, 'KUBIKU BOWL', '#ffffff', '#ff2fd0'),
    hias: (h) => { h.sisi(D.papanNeon(['#ff2fd0', '#21e6ff', '#ffe14d', '#7dff6a']), 7, { dekat: 1.7, jauh: 5, z0: -19, z1: -8, nyala: true, tanpaPutar: true }); h.sisi(() => [[geo.kotak(0.5, acak(0.6, 2.4), 0.5), '#1c1140']], 9, { dekat: 1.4, jauh: 6, z0: -20, z1: -5 }) },
    partikel: { n: 120, warna: '#ff8af0', arah: [0, 0.12, 0], ukuran: 0.035 },
  },
  pantai: {
    nama: 'Dermaga Senja', papan: ['#dca96c', '#b67c43'], lantai: ['#1c6f86', '#2fa3b0'], air: true, pembatas: '#8a6239', led: LED('#ffd27a', '#ff8e6b'), pin: ['#fffaf2', '#ff5b4a'], kabut: ['#ff9f7a', 30, 95],
    hemi: ['#ffd0a8', '#3c6f86', 1.5], sinar: ['#ffcf9a', 2.4], lingkungan: ['#ffb98a', '#ff7f6b', '#2f8aa0'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#3a2a72', '#a8467f', '#ff7f5c', '#ffc873'], 0, hz); pijar(x, W / 2, hz - H * 0.06, H * 0.55, 'rgba(255,220,130,.8)'); bundar(x, W / 2, hz - H * 0.055, H * 0.085, '#fff3c4'); for (let i = 0; i < 12; i++) awan(x, acak(0, W), acak(hz * 0.25, hz * 0.85), acak(20, 60), `rgba(255,${Math.round(acak(150, 210))},170,.32)`); turun(x, W, H, ['#ffb673', '#2f8aa0', '#145569'], hz, H); for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,240,190,${acak(0.1, 0.5)})`; const y = acak(hz, hz + H * 0.09); x.fillRect(W / 2 + acak(-1, 1) * (30 + (y - hz) * 2), y, acak(12, 60), 2.5) } bukit(x, W, H, hz + 2, H * 0.03, 'rgba(90,50,100,.7)', 7); turun(x, W, H, ['rgba(20,85,105,0)', '#145569'], hz + H * 0.06, H) },
    mural: mural(['#ff8e6b', '#ffc873'], (x, W, H) => { bundar(x, W / 2, H * 0.62, H * 0.5, '#fff0b8'); turun(x, W, H, ['#2fa3b0', '#145f78'], H * 0.68, H); for (const a of [0.08, 0.92]) { x.strokeStyle = '#4a2c1c'; x.lineWidth = H * 0.05; x.beginPath(); x.moveTo(W * a, H); x.quadraticCurveTo(W * a + 8, H * 0.6, W * a + 16, H * 0.3); x.stroke(); for (let i = 0; i < 6; i++) { x.save(); x.translate(W * a + 16, H * 0.3); x.rotate(i * 1.05); x.fillStyle = '#1f6b45'; x.beginPath(); x.ellipse(H * 0.17, 0, H * 0.18, H * 0.05, 0.3, 0, 7); x.fill(); x.restore() } } }, 'KUBIKU BOWL', '#ffffff', '#8f2f4a'),
    hias: (h) => { h.sisi(D.kelapa, 5, { dekat: 1.6, jauh: 7, z0: -24, z1: -4, y: -0.5 }); h.sisi(() => [[geo.batu(1.3), '#e6c48c', [0, -0.35, 0], [0, acak(0, 3), 0], [1.6, 0.35, 1.3]]], 5, { dekat: 1.8, jauh: 7, z0: -24, z1: -4, y: -0.45 }); h.sisi(() => [[geo.tabung(0.09, 0.1, 1.5, 8), '#6f4a2a', [0, -0.5, 0]]], 9, { dekat: 0.15, jauh: 0.16, z0: -18, z1: 1, rata: true }) },
    partikel: { n: 50, warna: '#fff0c0', arah: [0.1, 0.04, 0], ukuran: 0.035 },
  },
  angkasa: {
    nama: 'Stasiun Orbit', papan: ['#c9d3e6', '#8f9dbb'], lantai: ['#04050f', '#04050f'], kosong: true, pembatas: '#2c3550', led: LED('#5ad1ff', '#8f7bff'), pin: ['#f6f9ff', '#2f7bff'], kabut: ['#05060f', 40, 130],
    hemi: ['#cfe2ff', '#1a1f45', 1.3], sinar: ['#ffffff', 2.3], lingkungan: ['#9fc4ff', '#5a3cff', '#080a1c'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#02030a', '#070a22', '#0b0720', '#03040c']); for (let i = 0; i < 9; i++) pijar(x, W * (0.2 + i * 0.075), hz * (0.9 - i * 0.07), acak(90, 220), pilih(['rgba(110,60,220,.35)', 'rgba(40,110,230,.3)', 'rgba(230,70,160,.25)'])); bintang(x, W, H, 1500, H); const a = W * 0.6, b = hz * 0.55, r = H * 0.15; const g = x.createRadialGradient(a - r * 0.4, b - r * 0.4, r * 0.1, a, b, r); g.addColorStop(0, '#ffe3b0'); g.addColorStop(0.6, '#d98a4e'); g.addColorStop(1, '#3a1a2a'); x.fillStyle = g; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.save(); x.beginPath(); x.arc(a, b, r, 0, 7); x.clip(); for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(120,60,40,${0.12 + acak() * 0.2})`; x.fillRect(a - r, b - r + i * r * 0.3, r * 2, r * acak(0.06, 0.16)) } x.restore(); x.strokeStyle = 'rgba(255,225,180,.75)'; x.lineWidth = H * 0.013; x.beginPath(); x.ellipse(a, b, r * 1.75, r * 0.34, -0.22, 0.15, PI - 0.15); x.stroke(); bundar(x, W * 0.36, hz * 0.75, H * 0.045, '#b9c8dd') },
    mural: mural(['#0a1030', '#1c2a66'], (x, W, H) => { bintang(x, W, H, 160, H); for (const [a, w] of [[0.1, '#ff8a5c'], [0.9, '#5ad1ff']]) { bundar(x, W * a, H * 0.5, H * 0.27, w); x.strokeStyle = '#fff'; x.lineWidth = H * 0.03; x.beginPath(); x.ellipse(W * a, H * 0.5, H * 0.42, H * 0.09, -0.3, 0, 7); x.stroke() } }, 'KUBIKU BOWL', '#dff2ff', '#2a3fa0'),
    hias: (h) => { h.hidup(D.asteroid, 9, { dekat: 1.5, jauh: 9, z0: -28, z1: -6, y0: -1.5, y1: 4.5, putar: 0.25 }); h.sisi(() => [[geo.tabung(0.07, 0.07, 0.9, 8), '#8f9dbb'], [geo.kotak(0.5, 0.06, 20), '#3b4668', [0, -0.15, 0]]], 2, { dekat: 0.4, jauh: 0.5, z0: -12, z1: -6, tanpaPutar: true }) },
    partikel: { n: 160, warna: '#bfe0ff', arah: [0, 0, 0.5], ukuran: 0.03 },
  },
  candi: {
    nama: 'Pelataran Candi', papan: ['#c58d55', '#96602f'], lantai: ['#3b352f', '#544c43'], pembatas: '#4b433b', led: LED('#ffae45', '#ff7a2c'), pin: ['#fff6e2', '#8a3b12'], kabut: ['#2b2140', 26, 85],
    hemi: ['#c7b4ff', '#4a3320', 1.2], sinar: ['#ffd7a0', 2], lingkungan: ['#8a78c0', '#ff9a4a', '#3a2a20'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#0d1030', '#2c2358', '#7a3f6a', '#e58a5a'], 0, hz); bintang(x, W, H, 320, hz * 0.6); bundar(x, W * 0.57, hz * 0.42, H * 0.055, '#fff3d0'); pijar(x, W * 0.57, hz * 0.42, H * 0.25, 'rgba(255,235,190,.4)'); bukit(x, W, H, hz, H * 0.2, '#3a2a55', 5, true); bukit(x, W, H, hz, H * 0.08, '#231a38', 12); turun(x, W, H, ['#1f1728', '#120d16'], hz, H) },
    mural: mural(['#5b2a12', '#8a4518'], (x, W, H) => { const s = H / 3.2; for (let i = 0; i < W / s + 1; i++) for (let j = 0; j < 4; j++) { x.save(); x.translate(i * s, j * s); for (let q = 0; q < 4; q++) { x.rotate(PI / 2); x.fillStyle = 'rgba(240,200,130,.55)'; x.beginPath(); x.ellipse(s * 0.24, s * 0.24, s * 0.26, s * 0.13, PI / 4, 0, 7); x.fill() } x.restore() } x.fillStyle = 'rgba(70,28,10,.55)'; x.fillRect(W * 0.16, H * 0.22, W * 0.68, H * 0.56) }, 'KUBIKU BOWL', '#ffe2a6', '#3b1607'),
    hias: (h) => { h.sisi(D.stupa, 4, { dekat: 1.9, jauh: 6, z0: -20, z1: -5 }); h.sisi(D.candi, 1, { dekat: 6, jauh: 7.5, z0: -28, z1: -24, s: 1.6 }); h.obor(6); h.sisi(D.batu(['#57504a', '#6a6259']), 6, { dekat: 1.2, jauh: 8, z0: -22, z1: -3, s: 0.6 }) },
    partikel: { n: 70, warna: '#ffb85c', arah: [0, 0.22, 0], ukuran: 0.035 },
  },
  laut: {
    nama: 'Terowongan Laut', bidik: '#c2102e', papan: ['#7fd0d6', '#3f97ab'], lantai: ['#c9b98a', '#a8976a'], pembatas: '#1d5c74', led: LED('#4dffe0', '#4db8ff'), pin: ['#f6ffff', '#ff6a5a'], kabut: ['#0b4f7c', 12, 46],
    hemi: ['#a8f0ff', '#0e4a66', 1.7], sinar: ['#d8fbff', 1.8], lingkungan: ['#7fe8ff', '#1f8fc0', '#0b3f5c'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#8ff3ff', '#2fb4dc', '#0f6fa6', '#083e63']); x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 16; i++) { const a = acak(0.15, 0.85) * W, w = acak(14, 60), g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, 'rgba(200,255,255,.3)'); g.addColorStop(1, 'rgba(120,230,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + w, 0); x.lineTo(a + w * 2 + (a - W / 2) * 0.3, hz); x.lineTo(a - w + (a - W / 2) * 0.3, hz); x.fill() } x.restore(); bukit(x, W, H, hz + H * 0.02, H * 0.12, 'rgba(6,58,96,.75)', 11); bukit(x, W, H, hz + H * 0.05, H * 0.07, 'rgba(5,46,78,.9)', 16); for (let i = 0; i < 40; i++) { const a = acak(0, W), b = acak(hz * 0.3, hz), s = acak(4, 9); bundar(x, a, b, s, 'rgba(6,60,100,.6)', s * 0.45); x.beginPath(); x.moveTo(a - s, b); x.lineTo(a - s * 1.8, b - s * 0.5); x.lineTo(a - s * 1.8, b + s * 0.5); x.fill() } },
    mural: mural(['#1fa6c9', '#0b5a8a'], (x, W, H) => { for (let i = 0; i < 30; i++) { x.strokeStyle = 'rgba(220,255,255,.6)'; x.lineWidth = 3; x.beginPath(); x.arc(acak(0, W), acak(0, H), acak(4, 20), 0, 7); x.stroke() } for (const [a, s, w] of [[0.1, 1, '#ffb13d'], [0.9, -1, '#ff6a8a']]) { bundar(x, W * a, H * 0.5, H * 0.26, w, H * 0.18); x.fillStyle = w; x.beginPath(); x.moveTo(W * a - s * H * 0.22, H * 0.5); x.lineTo(W * a - s * H * 0.42, H * 0.34); x.lineTo(W * a - s * H * 0.42, H * 0.66); x.fill(); bundar(x, W * a + s * H * 0.13, H * 0.45, H * 0.03, '#101018') } }, 'KUBIKU BOWL', '#ffffff', '#0a4f78'),
    hias: (h) => { h.sisi(D.karang, 9, { dekat: 1, jauh: 6, z0: -22, z1: -3, s: 1.2 }); h.sisi(D.rumputLaut, 8, { dekat: 1, jauh: 6, z0: -22, z1: -3 }); h.sisi(D.batu(['#3f5a66', '#56737d']), 5, { dekat: 1.4, jauh: 7, z0: -22, z1: -4 }); for (const w of ['#ffb13d', '#ff6a8a', '#ffe45c', '#7df0ff']) h.renang(D.ikan(w), 5) },
    partikel: { n: 160, warna: '#e6ffff', arah: [0, 0.45, 0], ukuran: 0.045 },
  },
  salju: {
    nama: 'Gua Aurora', bidik: '#d4145a', papan: ['#dff2fb', '#a9cfe2'], lantai: ['#dcecf5', '#b9d6e6'], pembatas: '#6b9ab5', led: LED('#7dffd4', '#8fb4ff'), pin: ['#ffffff', '#1f8fd0'], kabut: ['#14304f', 22, 78],
    hemi: ['#c9f2ff', '#5a7fa0', 1.35], sinar: ['#e4f6ff', 1.8], lingkungan: ['#8ff0e0', '#5a7cff', '#c0dcec'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#020817', '#0a1c3d', '#1b4666'], 0, hz); bintang(x, W, H, 500, hz * 0.9); x.save(); x.globalCompositeOperation = 'lighter'; for (let k = 0; k < 4; k++) { const w = ['80,255,190', '90,210,255', '180,110,255', '90,255,210'][k], f = acak(1.5, 3), p = acak(0, 6); for (let i = 0; i < 260; i++) { const a = (i / 260) * W, y = hz * (0.42 + k * 0.09) + Math.sin(i * 0.02 * f + p) * H * 0.07, t = H * (0.16 + 0.07 * Math.sin(i * 0.11 + p)), g = x.createLinearGradient(0, y - t, 0, y + 12); g.addColorStop(0, `rgba(${w},0)`); g.addColorStop(0.85, `rgba(${w},.26)`); g.addColorStop(1, `rgba(${w},0)`); x.fillStyle = g; x.fillRect(a, y - t, W / 260 + 1.5, t + 12) } } x.restore(); bukit(x, W, H, hz, H * 0.2, '#31597a', 9, true); bukit(x, W, H, hz, H * 0.1, '#5b8cab', 15, true); turun(x, W, H, ['#bcd9e8', '#8fb6cb'], hz, H) },
    mural: mural(['#0f2b52', '#2b6f96'], (x, W, H) => { for (let i = 0; i < 26; i++) { const a = acak(0, W), b = acak(0, H), s = acak(8, 26); x.strokeStyle = 'rgba(230,250,255,.75)'; x.lineWidth = 2.5; for (let k = 0; k < 3; k++) { const q = (k * PI) / 3; x.beginPath(); x.moveTo(a - Math.cos(q) * s, b - Math.sin(q) * s); x.lineTo(a + Math.cos(q) * s, b + Math.sin(q) * s); x.stroke() } } }, 'KUBIKU BOWL', '#ffffff', '#0e3c66'),
    hias: (h) => { h.sisi(D.kristal(['#a8e6ff', '#d4f6ff', '#7fc4ee', '#b9b4ff']), 8, { dekat: 1, jauh: 6, z0: -22, z1: -3, s: 1.2, kaca: true }); h.sisi(D.cemara, 8, { dekat: 1.8, jauh: 9, z0: -26, z1: -6, s: 1.2 }); h.sisi(() => [[geo.bola(0.9, 12), '#f4fbff', [0, -0.35, 0], [0, 0, 0], [1.5, 0.6, 1.2]]], 8, { dekat: 1, jauh: 7, z0: -22, z1: -3 }) },
    partikel: { n: 260, warna: '#ffffff', arah: [0.06, -0.4, 0], ukuran: 0.045 },
  },
  permen: {
    nama: 'Negeri Permen', papan: ['#ffd9ea', '#ffaccd'], lantai: ['#a8ecd2', '#86dcc0'], pembatas: '#ff8dbb', led: LED('#fff27a', '#7fe3ff'), pin: ['#fffdfa', '#ff3f7f'], kabut: ['#ffd6ec', 30, 95],
    hemi: ['#ffffff', '#ffb3d4', 1.7], sinar: ['#fff6e0', 2], lingkungan: ['#ffe6f4', '#a8ecff', '#ffc4de'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#8fd3ff', '#c9ecff', '#ffe3f3'], 0, hz); for (const [i, w] of ['#ff8fb1', '#ffc56b', '#fff08a', '#9be8a0', '#8fd0ff', '#c9a5ff'].entries()) { x.strokeStyle = w; x.globalAlpha = 0.75; x.lineWidth = H * 0.022; x.beginPath(); x.arc(W / 2, hz + H * 0.05, H * (0.52 - i * 0.022), PI, 0); x.stroke() } x.globalAlpha = 1; for (let i = 0; i < 16; i++) awan(x, acak(0, W), acak(hz * 0.15, hz * 0.8), acak(24, 64), pilih(['rgba(255,255,255,.9)', 'rgba(255,214,236,.9)'])); bukit(x, W, H, hz, H * 0.12, '#ffb3d6', 8); bukit(x, W, H, hz, H * 0.07, '#b6f0d6', 11); turun(x, W, H, ['#9ae6cb', '#7fd8ba'], hz, H) },
    mural: mural(['#ff9ecb', '#ffd1e6'], (x, W, H) => { for (let i = -2; i < 26; i += 2) { x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.moveTo(i * H * 0.25, 0); x.lineTo((i + 1) * H * 0.25, 0); x.lineTo((i + 2) * H * 0.25, H); x.lineTo((i + 1) * H * 0.25, H); x.fill() } for (const a of [0.1, 0.9]) for (let k = 5; k > 0; k--) bundar(x, W * a, H * 0.5, H * 0.07 * k, k % 2 ? '#ff4f8f' : '#ffffff') }, 'KUBIKU BOWL', '#ffffff', '#d12a72'),
    hias: (h) => { h.sisi(D.permen, 7, { dekat: 1, jauh: 6, z0: -22, z1: -4, tanpaPutar: true }); h.sisi(D.tongkat, 5, { dekat: 1, jauh: 5, z0: -20, z1: -4 }); h.sisi(D.permenKaret, 11, { dekat: 0.9, jauh: 7, z0: -22, z1: -2 }) },
    partikel: { n: 90, warna: '#ffffff', arah: [0.05, -0.12, 0], ukuran: 0.05 },
  },
  lahar: {
    nama: 'Kawah Lahar', papan: ['#6d6470', '#453d49'], lantai: ['#ff6a14', '#ffc23d'], lava: true, pembatas: '#2a2126', led: LED('#ff7a1a', '#ff3b1a'), pin: ['#fff3e6', '#ff3b1a'], kabut: ['#3a0f0a', 20, 75],
    hemi: ['#ff9a5a', '#a32a0a', 1.35], sinar: ['#ffd0a0', 1.9], lingkungan: ['#5a1c14', '#ff6a1a', '#ff7a1a'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#0c0407', '#35100f', '#8a2410', '#ff7a2a'], 0, hz); for (let i = 0; i < 22; i++) awan(x, acak(0, W), acak(0, hz * 0.6), acak(40, 110), 'rgba(20,8,10,.35)'); pijar(x, W * 0.5, hz * 0.62, H * 0.4, 'rgba(255,120,30,.75)'); x.fillStyle = '#1c0c0c'; x.beginPath(); x.moveTo(W * 0.34, hz); x.lineTo(W * 0.47, hz * 0.62); x.lineTo(W * 0.53, hz * 0.62); x.lineTo(W * 0.66, hz); x.fill(); x.strokeStyle = '#ff9a2a'; x.lineWidth = 5; for (const s of [-1, 0.3, 1]) { x.beginPath(); x.moveTo(W * (0.5 + s * 0.02), hz * 0.62); x.quadraticCurveTo(W * (0.5 + s * 0.05), hz * 0.8, W * (0.5 + s * 0.09), hz); x.stroke() } bukit(x, W, H, hz, H * 0.12, '#160a0b', 15, true); turun(x, W, H, ['#ff8a2a', '#b52c08'], hz, H) },
    mural: mural(['#1a0a0a', '#5a140a'], (x, W, H) => { for (let i = 0; i < 24; i++) { const a = (i / 23) * W, t = acak(0.3, 0.8) * H, g = x.createLinearGradient(0, H, 0, H - t); g.addColorStop(0, '#ffd23d'); g.addColorStop(0.5, '#ff6a14'); g.addColorStop(1, 'rgba(255,40,10,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(a - H * 0.18, H); x.quadraticCurveTo(a - H * 0.1, H - t * 0.5, a + acak(-20, 20), H - t); x.quadraticCurveTo(a + H * 0.12, H - t * 0.4, a + H * 0.18, H); x.fill() } }, 'KUBIKU BOWL', '#fff1c4', '#8a1606'),
    hias: (h) => { h.sisi(D.batu(['#2b2023', '#3a2c2e', '#201719']), 12, { dekat: 0.9, jauh: 7, z0: -22, z1: -2, y: -0.4, s: 1.3 }); h.sisi(D.gunungApi, 2, { dekat: 6, jauh: 9, z0: -30, z1: -22 }); h.sisi(D.kristal(['#ff8a2a', '#ffb54a']), 3, { dekat: 1.2, jauh: 5, z0: -20, z1: -5, y: -0.3, s: 0.6, nyala: true }) },
    partikel: { n: 170, warna: '#ffb04a', arah: [0.05, 0.55, 0], ukuran: 0.045 },
  },
  sakura: {
    nama: 'Taman Sakura', papan: ['#e2bd8a', '#bd8f58'], lantai: ['#7fae62', '#6a9a50'], pembatas: '#6b4430', led: LED('#ffd1e0', '#ffe9a8'), pin: ['#fffafa', '#d5342b'], kabut: ['#ffdfe6', 28, 90],
    hemi: ['#fff2f5', '#8aa870', 1.6], sinar: ['#fff2dc', 2.2], lingkungan: ['#ffe9ef', '#ffc2d6', '#8fb573'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#8cc8ec', '#cfe6f2', '#ffe6ea'], 0, hz); bukit(x, W, H, hz, H * 0.1, '#c5d3e2', 9); x.fillStyle = '#8fa9c8'; x.beginPath(); x.moveTo(W * 0.3, hz); x.quadraticCurveTo(W * 0.44, hz - H * 0.13, W * 0.48, hz - H * 0.36); x.lineTo(W * 0.52, hz - H * 0.36); x.quadraticCurveTo(W * 0.56, hz - H * 0.13, W * 0.7, hz); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(W * 0.48, hz - H * 0.36); x.lineTo(W * 0.52, hz - H * 0.36); x.lineTo(W * 0.538, hz - H * 0.25); for (let i = 0; i < 6; i++) x.lineTo(W * (0.538 - (i + 0.5) * 0.0127), hz - H * (i % 2 ? 0.26 : 0.225)); x.lineTo(W * 0.462, hz - H * 0.25); x.fill(); for (let i = 0; i < 90; i++) bundar(x, acak(0, W), hz - acak(0, H * 0.05), acak(12, 34), pilih(['#ffc2d6', '#ffaecb', '#ffd9e4'])); turun(x, W, H, ['#8fbc70', '#5f8f48'], hz, H) },
    mural: mural(['#fff0f4', '#ffd0de'], (x, W, H) => { bundar(x, W / 2, H * 0.5, H * 0.44, '#e04b45'); for (let i = 0; i < 36; i++) { const a = acak() < 0.5 ? acak(0, W * 0.26) : acak(W * 0.74, W), b = acak(0, H), s = acak(7, 15); for (let k = 0; k < 5; k++) bundar(x, a + Math.cos(k * 1.257) * s * 0.7, b + Math.sin(k * 1.257) * s * 0.7, s * 0.55, '#ff9dbd'); bundar(x, a, b, s * 0.25, '#ffe27a') } }, 'KUBIKU BOWL', '#ffffff', '#8a1f2a'),
    hias: (h) => { h.sisi(D.sakura, 5, { dekat: 1.6, jauh: 6, z0: -22, z1: -5 }); h.sisi(D.bambu, 4, { dekat: 1.5, jauh: 7, z0: -24, z1: -8 }); h.sisi(D.torii, 1, { dekat: 3.4, jauh: 4, z0: -14, z1: -11, tanpaPutar: true }); h.hidup(D.lampion('#ff6a4a'), 5, { dekat: 0.7, jauh: 2.2, z0: -17, z1: -4, y0: 1.9, y1: 2.5, ayun: true, nyala: true }) },
    partikel: { n: 170, warna: '#ffb7cf', arah: [0.16, -0.22, 0], ukuran: 0.055 },
  },
  kota: {
    nama: 'Atap Kota', papan: ['#d8a86a', '#a9763c'], lantai: ['#23283c', '#2d3349'], pembatas: '#39415e', led: LED('#ffd23d', '#4da3ff'), pin: ['#fffdf7', '#f0a500'], kabut: ['#1a1f44', 24, 90],
    hemi: ['#a9b8ff', '#3a3550', 1.25], sinar: ['#fff0d0', 1.9], lingkungan: ['#3a4aa0', '#ffb04a', '#1a1f38'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#070a20', '#1a1f4e', '#5a3a7a', '#f08a5a'], 0, hz); bintang(x, W, H, 260, hz * 0.6); bundar(x, W * 0.4, hz * 0.3, H * 0.045, '#fff6d8'); for (const [k, w, t] of [[0, '#2c2a5c', 0.34], [1, '#1b1c44', 0.25], [2, '#101230', 0.15]]) for (let a = -20; a < W; ) { const l = acak(34, 92), h = H * t * acak(0.45, 1.1); x.fillStyle = w; x.fillRect(a, hz - h, l, h + 4); if (acak() < 0.25) x.fillRect(a + l / 2 - 2, hz - h - 22, 4, 22); for (let i = a + 6; i < a + l - 7; i += 9) for (let j = hz - h + 8; j < hz - 6; j += 12) if (acak() < 0.42) { x.fillStyle = pilih(['#ffd98a', '#ffefc2', '#8fc8ff', '#ffb86b']); x.globalAlpha = 0.35 + k * 0.28; x.fillRect(i, j, 4.5, 6.5); x.globalAlpha = 1 } a += l + acak(0, 8) } turun(x, W, H, ['#12142c', '#0a0b1a'], hz, H) },
    mural: mural(['#10142e', '#26306a'], (x, W, H) => { for (let a = 0; a < W; a += H * 0.22) { const t = acak(0.3, 0.85) * H; x.fillStyle = '#070a1c'; x.fillRect(a, H - t, H * 0.2, t); for (let i = 0; i < 3; i++) for (let j = 0; j < t / (H * 0.1) - 1; j++) if (acak() < 0.55) { x.fillStyle = pilih(['#ffd23d', '#ffe9a8', '#4da3ff']); x.fillRect(a + H * (0.03 + i * 0.055), H - t + H * (0.04 + j * 0.1), H * 0.03, H * 0.05) } } }, 'KUBIKU BOWL', '#ffd23d', '#0a0d24'),
    hias: (h) => { h.sisi(D.gedung(), 9, { dekat: 4, jauh: 14, z0: -32, z1: -12, y: -0.2, jendela: true, tanpaPutar: true }); h.sisi(() => [[geo.kotak(0.9, 0.7, 0.7), '#4b5470'], [geo.tabung(0.25, 0.25, 0.08, 12), '#20253a', [0, 0.7, 0]]], 3, { dekat: 1.2, jauh: 2.6, z0: -15, z1: -4 }); h.hidup(() => [[geo.bola(0.075, 8), pilih(['#ffd98a', '#ffe9c0', '#ffb86b'])]], 16, { dekat: 0.5, jauh: 1.6, z0: -17, z1: -2, y0: 2, y1: 2.35, nyala: true, ayun: true }) },
    partikel: { n: 40, warna: '#ffe0a0', arah: [0.05, 0.05, 0], ukuran: 0.03 },
  },
  gurun: {
    nama: 'Oase Gurun', papan: ['#e8c084', '#c4924f'], lantai: ['#e3b46c', '#cf9a50'], pembatas: '#a06a36', led: LED('#5fe0d0', '#ffcf5a'), pin: ['#fffaf0', '#17877a'], kabut: ['#f6cf94', 30, 100],
    hemi: ['#fff0cf', '#c98f4a', 1.6], sinar: ['#fff0cc', 2.5], lingkungan: ['#ffe8bd', '#8fd8ea', '#d9a760'],
    langit: (x, W, H, hz) => { turun(x, W, H, ['#3fa4d8', '#9fd9ea', '#ffe6b8'], 0, hz); pijar(x, W * 0.62, hz * 0.35, H * 0.35, 'rgba(255,245,200,.7)'); bundar(x, W * 0.62, hz * 0.35, H * 0.05, '#fffbe0'); for (const [a, s] of [[0.43, 0.24], [0.52, 0.16], [0.36, 0.12]]) { const b = W * a, t = H * s; x.fillStyle = '#e0ae66'; x.beginPath(); x.moveTo(b - t * 1.1, hz); x.lineTo(b, hz - t); x.lineTo(b + t * 1.1, hz); x.fill(); x.fillStyle = 'rgba(130,76,34,.4)'; x.beginPath(); x.moveTo(b - t * 0.2, hz); x.lineTo(b, hz - t); x.lineTo(b - t * 1.1, hz); x.fill() } bukit(x, W, H, hz + H * 0.01, H * 0.06, '#dca862', 6); turun(x, W, H, ['#e6b872', '#c68f48'], hz + H * 0.01, H) },
    mural: mural(['#17877a', '#0f5f5a'], (x, W, H) => { sinarMatahari(x, W, H, 'rgba(255,214,120,.25)'); for (const a of [0.1, 0.9]) { x.fillStyle = '#f2c46a'; x.beginPath(); x.moveTo(W * a - H * 0.4, H * 0.9); x.lineTo(W * a, H * 0.2); x.lineTo(W * a + H * 0.4, H * 0.9); x.fill(); x.fillStyle = 'rgba(90,50,20,.4)'; x.beginPath(); x.moveTo(W * a, H * 0.9); x.lineTo(W * a, H * 0.2); x.lineTo(W * a + H * 0.4, H * 0.9); x.fill() } }, 'KUBIKU BOWL', '#fff0c4', '#0a3f3c'),
    hias: (h) => { h.sisi(D.kaktus, 7, { dekat: 1.1, jauh: 7, z0: -23, z1: -4 }); h.sisi(D.kelapa, 2, { dekat: 2.5, jauh: 6, z0: -22, z1: -10 }); h.sisi(D.piramida, 1, { dekat: 9, jauh: 11, z0: -34, z1: -28, s: 1.6, tanpaPutar: true }); h.sisi(D.batu(['#c08a4e', '#a87440']), 6, { dekat: 1, jauh: 7, z0: -22, z1: -3, s: 0.7 }) },
    partikel: { n: 70, warna: '#fff0c8', arah: [0.3, 0.03, 0], ukuran: 0.03 },
  },
}
export const DAFTAR = Object.keys(ARENA)
/** "acak" dari host diselesaikan dengan bibit permainan, jadi semua orang mendapat arena yang sama */
export const arenaJadi = (a, bibit = 0) => (ARENA[a] ? a : DAFTAR[bibit % DAFTAR.length])

const mini = new Map()
/** gambar kecil untuk pemilih arena */
export function gambarMini(id) {
  if (!mini.has(id)) {
    const a = ARENA[id], W = 240, H = 150, [c, x] = kanvas(W, H), [s, y] = kanvas(1024, 512); bibit = 77 + DAFTAR.indexOf(id)
    a.langit(y, 1024, 512, 512 * 0.775)
    x.drawImage(s, 262, 110, 500, 312, 0, 0, W, H)
    const hz = H * 0.66; turun(x, W, H, [a.lantai[0], a.lantai[1]], hz + 4, H)
    const [m, k] = kanvas(512, 200); a.mural(k, 512, 200); x.drawImage(m, 96, 0, 320, 200, W / 2 - 34, hz - 34, 68, 27)
    const g = x.createLinearGradient(0, hz - 7, 0, H); g.addColorStop(0, a.papan[1]); g.addColorStop(1, a.papan[0]); x.fillStyle = g; x.beginPath(); x.moveTo(W / 2 - 14, hz - 7); x.lineTo(W / 2 + 14, hz - 7); x.lineTo(W / 2 + 62, H); x.lineTo(W / 2 - 62, H); x.fill()
    for (const q of [-1, 1]) { x.strokeStyle = a.led[q < 0 ? 0 : 1]; x.lineWidth = 3; x.beginPath(); x.moveTo(W / 2 + q * 16, hz - 7); x.lineTo(W / 2 + q * 68, H); x.stroke() }
    for (const [i, j] of [[-9, -2], [-3, -2], [3, -2], [9, -2], [-6, 0], [0, 0], [6, 0], [-3, 2], [3, 2], [0, 4]]) pinBesar(x, W / 2 + i, hz - 11 + j, 13, a.pin[0], a.pin[1])
    mini.set(id, c.toDataURL('image/jpeg', 0.85))
  }
  return mini.get(id)
}

/** bangun arena di sekitar `n` jalur yang berpusat di x = tengah. Mengembalikan { group, langkah(t, dt), dispose() } */
export function buatArena(id, { tengah, lebar, low, renderer }) {
  const a = ARENA[id], group = new THREE.Group(), buang = [], gerak = [], punya = (o) => (buang.push(o), o)
  bibit = 1000 + DAFTAR.indexOf(id) * 31
  const tekstur = (c, ulangi) => { const t = punya(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (ulangi) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t }

  // langit: setengah tabung di depan, lantai tidak menulis kedalaman supaya pantulan di bawah papan tetap terlihat
  const W = low ? 1024 : 2048, H = W / 2, [cl, xl] = kanvas(W, H); a.langit(xl, W, H, H * 0.775)
  const langit = new THREE.Mesh(punya(new THREE.CylinderGeometry(62, 62, 60, 40, 1, true, PI / 2, PI)), punya(new THREE.MeshBasicMaterial({ map: tekstur(cl), side: THREE.BackSide, fog: false, depthWrite: false })))
  langit.position.set(tengah, 18, 0); langit.renderOrder = -20; langit.material.map.wrapS = THREE.RepeatWrapping; langit.material.map.repeat.x = -1; group.add(langit)
  if (!a.kosong) {
    const [c, x] = kanvas(512, 512), C2 = new THREE.Color(a.lantai[0]), D2 = new THREE.Color(a.lantai[1])
    x.fillStyle = a.lantai[0]; x.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 260; i++) { const r = a.air || a.lava ? acak(8, 34) : acak(3, 22), p = acak(0, 512), q = acak(0, 512); x.fillStyle = `#${C.copy(C2).lerp(D2, acak()).getHexString()}`; x.globalAlpha = a.lava ? 0.7 : 0.4; for (const o of [-512, 0, 512]) for (const u of [-512, 0, 512]) { x.beginPath(); x.ellipse(p + o, q + u, r, r * (a.air ? 0.16 : 0.7), a.air ? 0 : p, 0, 7); x.fill() } }
    x.globalAlpha = 1
    if (a.lava) { x.strokeStyle = '#3a0f08'; x.lineWidth = 12; for (let i = 0; i < 26; i++) { const p = acak(0, 512), q = acak(0, 512), r = acak(20, 60); x.fillStyle = '#2a0d0a'; for (const o of [-512, 0, 512]) for (const u of [-512, 0, 512]) { x.beginPath(); for (let k = 0; k < 7; k++) x.lineTo(p + o + Math.cos(k * 0.9) * r * (0.7 + (k % 3) * 0.2), q + u + Math.sin(k * 0.9) * r * (0.7 + (k % 2) * 0.3)); x.fill() } } }
    const t = tekstur(c, true); t.repeat.set(22, 22)
    const bahan = a.lava ? punya(new THREE.MeshBasicMaterial({ map: t, depthWrite: false })) : punya(new THREE.MeshStandardMaterial({ map: t, roughness: a.air ? 0.25 : 0.95, depthWrite: false }))
    const l = new THREE.Mesh(punya(new THREE.PlaneGeometry(130, 90).rotateX(-PI / 2)), bahan); l.position.set(tengah, -0.5, -22); l.renderOrder = -10; group.add(l)
    if (a.air || a.lava) gerak.push((w) => { t.offset.y = w * (a.lava ? 0.012 : 0.02); t.offset.x = Math.sin(w * 0.2) * 0.03 })
  }

  const biasa = [], nyala = [], kaca = []
  const tebar = (o) => { const s = (o.s ?? 1) * acak(0.85, 1.15); return { s, r: o.tanpaPutar ? 0 : acak(0, PI * 2) } }
  const hidup = (buat, o, atur) => { const m = new THREE.Mesh(punya(gabung(buat())), o.nyala ? mNyala : mBiasa); group.add(m); atur(m); return m }
  const mBiasa = punya(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.5, flatShading: true })), mNyala = punya(new THREE.MeshBasicMaterial({ vertexColors: true }))
  const h = {
    sisi(buat, n, o) {
      for (const q of [-1, 1]) for (let i = 0; i < n; i++) {
        const z = o.rata ? o.z0 + ((o.z1 - o.z0) * (i + 0.5)) / n : o.z0 + ((o.z1 - o.z0) * (i + acak(0.1, 0.9))) / n, { s, r } = tebar(o)
        const induk = letak([tengah + q * (lebar / 2 + acak(o.dekat, o.jauh)), o.y ?? -0.5, z], [0, r, 0], s), l = buat()
        if (o.jendela) { const g = l[0][0]; g.computeBoundingBox(); const t = g.boundingBox.max; for (let k = 0; k < 26; k++) nyala.push([geo.kotak(0.12, 0.16, 0.02), pilih(['#ffd98a', '#ffefc2', '#8fc8ff']), [acak(-t.x, t.x) * 0.85, acak(0.4, t.y - 3.3), t.z + 0.01], undefined, undefined, induk]) }
        for (const e of l) (o.nyala ? nyala : o.kaca ? kaca : biasa).push([...e, ...Array(5 - e.length).fill(undefined), induk])
      }
    },
    /** benda yang berputar atau berayun di tempat */
    hidup(buat, n, o) {
      for (let i = 0; i < (low ? Math.ceil(n * 0.6) : n); i++) for (const q of [-1, 1]) hidup(buat, o, (m) => {
        const y = acak(o.y0, o.y1), f = acak(0, 6), k = acak(0.5, 1.2)
        m.position.set(tengah + q * (lebar / 2 + acak(o.dekat, o.jauh)), y, acak(o.z0, o.z1)); m.rotation.set(0, o.ayun ? 0 : f, 0)
        gerak.push((t) => { if (o.ayun) { m.rotation.z = Math.sin(t * 1.1 + f) * 0.12; m.position.y = y + Math.sin(t * 0.8 + f) * 0.03 } else { m.rotation.x = t * o.putar * k + f; m.rotation.y = t * o.putar * 0.7 * k; m.position.y = y + Math.sin(t * 0.4 + f) * 0.2 } })
      })
    },
    /** ikan berenang melintas */
    renang(buat, n) {
      for (let i = 0; i < (low ? 3 : n); i++) hidup(buat, {}, (m) => {
        const y = acak(0.9, 4.2), z = acak(-21, -7), f = acak(0, 40), v = acak(0.5, 1.3) * (acak() < 0.5 ? -1 : 1), s = acak(0.7, 1.5), L = lebar / 2 + 12
        m.scale.setScalar(s); gerak.push((t) => { const u = (((t * v + f) % (L * 2)) + L * 2) % (L * 2) - L; m.position.set(tengah + u, y + Math.sin(t * 1.3 + f) * 0.12, z); m.rotation.y = (v < 0 ? PI : 0) + Math.sin(t * 7 + f) * 0.18 })
      })
    },
    obor(n) {
      for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const p = [tengah + q * (lebar / 2 + 0.55), -0.5, -1.5 - i * 3.1]; for (const e of D.obor()) biasa.push([...e, ...Array(5 - e.length).fill(undefined), letak(p)]); hidup(D.apiObor, { nyala: true }, (m) => { m.position.set(...p); const f = acak(0, 6); gerak.push((t) => m.scale.set(1, 1 + Math.sin(t * 11 + f) * 0.09 + Math.sin(t * 17 + f) * 0.06, 1)) }) }
    },
  }
  a.hias(h)
  if (biasa.length) group.add(new THREE.Mesh(punya(gabung(biasa)), mBiasa))
  if (nyala.length) group.add(new THREE.Mesh(punya(gabung(nyala)), mNyala))
  if (kaca.length) group.add(new THREE.Mesh(punya(gabung(kaca)), punya(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.3, flatShading: true, emissive: '#2b6f96', emissiveIntensity: 0.25 }))))

  // partikel melayang
  const p = a.partikel, n = low ? Math.ceil(p.n / 2) : p.n, L = lebar + 10, P = new Float32Array(n * 3), F = Float32Array.from({ length: n }, () => acak(0, 6))
  for (let i = 0; i < n; i++) { P[i * 3] = tengah + acak(-L / 2, L / 2); P[i * 3 + 1] = acak(-0.4, 5); P[i * 3 + 2] = acak(-22, 0) }
  const gp = punya(new THREE.BufferGeometry()); gp.setAttribute('position', new THREE.BufferAttribute(P, 3))
  const [ct, xt] = kanvas(32, 32), g = xt.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); xt.fillStyle = g; xt.fillRect(0, 0, 32, 32)
  const titik = new THREE.Points(gp, punya(new THREE.PointsMaterial({ color: p.warna, size: p.ukuran * 2, map: tekstur(ct), transparent: true, depthWrite: false, opacity: 0.85 }))); titik.frustumCulled = false; group.add(titik)
  const bungkus = (v, a, b) => (v < a ? v + (b - a) : v > b ? v - (b - a) : v)
  gerak.push((t, dt) => { for (let i = 0; i < n; i++) { P[i * 3] = bungkus(P[i * 3] + (p.arah[0] + Math.sin(t * 0.7 + F[i]) * 0.1) * dt, tengah - L / 2, tengah + L / 2); P[i * 3 + 1] = bungkus(P[i * 3 + 1] + p.arah[1] * dt, -0.4, 5); P[i * 3 + 2] = bungkus(P[i * 3 + 2] + p.arah[2] * dt, -22, 0) } gp.attributes.position.needsUpdate = true })

  // pantulan lingkungan untuk bola dan pin
  const st = new THREE.Scene(), tmp = [], papan = (w, hh, warna, k, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: new THREE.Color(warna).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); st.add(m); tmp.push(m) }
  const [atas, samping, bawah] = a.lingkungan; st.background = new THREE.Color(atas).multiplyScalar(0.35)
  papan(14, 3, '#ffffff', 5, [0, 9, 2]); papan(3, 9, '#ffffff', 2.4, [-8, 5, 5]); papan(26, 8, samping, 1.6, [0, 1, -14]); papan(10, 8, a.led[0], 1.2, [14, 1, 0]); papan(10, 8, a.led[1], 1.2, [-14, 1, 0]); papan(40, 40, bawah, 0.7, [0, -6, 0])
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(st, 0.02); pm.dispose(); tmp.forEach((m) => { m.geometry.dispose(); m.material.dispose() })
  return { a, group, env: env.texture, langkah: (t, dt) => gerak.forEach((f) => f(t, dt)), dispose() { buang.forEach((o) => o.dispose()); env.dispose() } }
}
