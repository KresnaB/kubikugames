// Delapan lapangan Tarkam, low poly. Cahaya dihitung sekali saat dirakit (serudukRupa.js), jadi satu lapangan penuh hanya beberapa gambar.
// Sisi kamera (z positif) dan ujung kiri (x negatif) sengaja rendah supaya tidak menutupi permainan.
import * as THREE from 'three'
import { Rakit, acakan, bahanLatar, cahayaTitik, cincin, ico, kerucut, kubus, kusut, lempeng, permukaan, putar, tabung } from './serudukRupa.js'

const PI = Math.PI, C = new THREE.Color(), D = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), halus = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const acak2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s) }
/** derau halus 0..1 untuk bercak rumput dan tanah */
const bercak = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = halus(0, 1, x - i), v = halus(0, 1, z - j); return (acak2(i, j) * (1 - u) + acak2(i + 1, j) * u) * (1 - v) + (acak2(i, j + 1) * (1 - u) + acak2(i + 1, j + 1) * u) * v }

// Urutannya sama dengan LAPANGAN di src/games/tarkam_fisika.rs.
// lampu: [arah, matahari, langit, tanah]; rumput: [terang, gelap, tanah gundul, seberapa gundul]
export const TEMA = [
  { nama: 'Lapangan Kelurahan', ket: 'Rumput tipis dan gundul di depan gawang: bola sedikit cepat', lampu: [[-0.55, 0.72, 0.42], '#ffd9a0', '#9fb6d8', '#6f6a48', 0.78], langit: ['#ffe2b0', '#8fc3ee', '#4a90d8'], jauh: '#dfe3cf', rumput: ['#7fae45', '#6d9f3c', '#c79a5e', 0.55], luar: '#b98f5a', garis: '#fbf7e6', tepi: '#ffe7b8' },
  { nama: 'Sawah Kering', ket: 'Tanah retak dan bergelombang: pantulan bola susah ditebak', lampu: [[0.5, 0.78, 0.36], '#fff0c4', '#a9c8e4', '#8a7a4c', 0.8], langit: ['#fff0cc', '#9fd4f4', '#4a9ce0'], jauh: '#e4e6cc', rumput: ['#d3b36a', '#c8a65c', '#b98c4c', 0.7], luar: '#a8c04c', garis: '#fffdf0', tepi: '#fff0c8' },
  { nama: 'Pantai Nelayan', ket: 'Pasir empuk: bola cepat berhenti, lari lebih berat', lampu: [[-0.4, 0.82, 0.4], '#fff3d2', '#aee0f4', '#c8a870', 0.78], langit: ['#fff4da', '#86dcf2', '#2f9fe0'], jauh: '#c9eef2', rumput: ['#f2d79a', '#ebcd8c', '#e0bd78', 0.5], luar: '#f0d596', garis: '#2a7fd0', tepi: '#fff6da' },
  { nama: 'Lapangan Becek', ket: 'Habis hujan: licin, dan genangan menahan bola', lampu: [[0.3, 0.86, 0.4], '#dbe4ee', '#a9bccc', '#5c665a', 0.72], langit: ['#aebccb', '#8395a8', '#64788e'], jauh: '#a3b2bf', rumput: ['#5f8a42', '#547d3a', '#7a5a3a', 0.85], luar: '#6a7a46', garis: '#eef2ee', tepi: '#d8e8f8' },
  { nama: 'Kandang Futsal', ket: 'Berdinding, bola tidak pernah keluar: pantulkan ke tembok', lampu: [[-0.3, 0.9, 0.32], '#fff4e2', '#9aa6d6', '#4a4f78', 0.86], langit: ['#3a3f78', '#1e2350', '#121638'], jauh: '#262a58', rumput: ['#2f7fd6', '#2b76ca', '#2b76ca', 0], luar: '#3d4468', garis: '#ffffff', tepi: '#b8ccff', malam: true },
  { nama: 'Stadion Kecamatan', ket: 'Rumput rata dan penonton penuh: lapangan paling adil', lampu: [[0.35, 0.86, 0.38], '#fff8ea', '#9dabd4', '#4a5f60', 0.88], langit: ['#33417e', '#182250', '#0d1434'], jauh: '#222d5e', rumput: ['#46a83e', '#3a9636', '#3a9636', 0], luar: '#a8503a', garis: '#ffffff', tepi: '#cfe0ff', malam: true },
  { nama: 'Atap Ruko', ket: 'Semen licin berpagar jaring: cepat dan banyak pantulan', lampu: [[-0.72, 0.52, 0.42], '#ffb27a', '#a99ad8', '#6a5074', 0.95], langit: ['#ffb37a', '#e88aa0', '#6a62b8'], jauh: '#e0a3a0', rumput: ['#4fb89a', '#47ab8e', '#47ab8e', 0], luar: '#a39a96', garis: '#fff6dc', tepi: '#ffc9a0' },
  { nama: 'Kebun Teh', ket: 'Angin bukit membelokkan bola tinggi: lihat kibaran bendera', lampu: [[0.55, 0.72, 0.4], '#fff6d8', '#b4d8dc', '#4f7a4a', 0.75], langit: ['#f4f8e4', '#bfe4ea', '#6fb8dc'], jauh: '#d8ecdf', rumput: ['#86c84e', '#77ba46', '#9a8a50', 0.25], luar: '#5f9e42', garis: '#fffef4', tepi: '#fbffe0' },
]
const IKLAN = [['WARUNG BU TINI', '#d8232a', '#fff'], ['BAKSO PAK KUMIS', '#ffd23d', '#7a1a10'], ['ES TEH JUMBO 3000', '#0f8a5a', '#fff'], ['TAMBAL BAN 24 JAM', '#1c1f2b', '#ffd23d'], ['KERUPUK CAP GAJAH', '#f07a13', '#fff'], ['PULSA & TOKEN LISTRIK', '#2457d6', '#fff'], ['PECEL LELE CAK MAN', '#fff', '#c81e2b'], ['LAUNDRY KILAT', '#3fc1e8', '#0c2a5c'], ['KOPI SAMBUNG NYAWA', '#4a2a16', '#f3e2c0'], ['SALON MBAK YANTI', '#ff6fa5', '#fff'], ['KARANG TARUNA RW 05', '#c81e2b', '#fff'], ['SERVIS KIPAS ANGIN', '#e9f0f7', '#1463c4'], ['SEWA TENDA & SOUND', '#5b2a86', '#ffe28a'], ['JUAL PASIR DAN BATA', '#b9532a', '#fff'], ['GORENGAN ANGET', '#f5c518', '#3a1a08'], ['KUBIKU GAMES', '#12152b', '#5fe3ff']]
let papanTek = null
function teksturIklan() {
  if (papanTek) return papanTek
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'
  IKLAN.forEach(([t, l, w], i) => { const X = (i % 2) * 512, Y = (i >> 1) * 64; x.fillStyle = l; x.fillRect(X, Y, 512, 64); x.fillStyle = w; x.globalAlpha = 0.9; x.fillRect(X + 6, Y + 5, 500, 3); x.fillRect(X + 6, Y + 56, 500, 3); x.globalAlpha = 1; let s = 42; do x.font = `900 ${s}px "Arial Black", Arial, sans-serif`; while (x.measureText(t).width > 470 && --s > 18); x.fillText(t, X + 256, Y + 34) })
  papanTek = new THREE.CanvasTexture(c); papanTek.colorSpace = THREE.SRGBColorSpace; papanTek.anisotropy = 4; return papanTek
}

// ---------- benda ----------
const pilih = (q, a) => a[Math.floor(q(0, a.length - 1e-6))]
const pohon = (q, w = ['#2f7a34', '#7cc04a']) => { const t = q(2.6, 3.6), r = q(1.5, 2.1); return [[tabung(0.16, 0.3, t, 6), ['#5f4028', '#85603c'], [0, t / 2, 0]], [kusut(ico(r, 1), 0.16, q(0, 9)), w, [0, t + r * 0.55, 0], [0, q(0, 3), 0], [1, 0.82, 1]], [kusut(ico(r * 0.68, 1), 0.12, q(0, 9)), w, [r * 0.7, t + r * 0.15, 0.3]], [kusut(ico(r * 0.6, 1), 0.12, q(0, 9)), w, [-r * 0.66, t + r * 0.3, -0.3]]] }
const kelapa = (q) => { const b = [], m = q(-0.1, 0.16), h = q(5, 7); for (let i = 0; i < 5; i++) b.push([tabung(0.13 - i * 0.01, 0.16 - i * 0.01, h / 5 + 0.06, 6), i % 2 ? '#8b6b48' : '#9c7c56', [m * i * i * 0.35, h / 10 + (i * h) / 5, 0], [0, 0, -m * i * 0.34]]); const x = m * 7, daun = () => { const g = new THREE.BufferGeometry(), p = []; const t = [[0, 0, 0], [0.9, 0.32, 0.34], [1.9, 0.12, 0.34], [2.9, -0.8, 0]]; for (let k = 0; k < 3; k++) { const [a, b, c] = t[k], [d, e, f] = t[k + 1]; p.push(a, b, 0, d, e - 0.14, f, d, e, 0, a, b - (c ? 0.14 : 0), c, d, e - 0.14, f, a, b, 0, a, b, 0, d, e, 0, d, e - 0.14, -f, a, b, 0, d, e - 0.14, -f, a, b - (c ? 0.14 : 0), -c) } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); return g }; for (let i = 0; i < 8; i++) b.push([daun(), i % 2 ? '#3f9a3c' : '#5cb848', [x, h, 0], [0, (i / 8) * 2 * PI + q(-0.2, 0.2), q(-0.15, 0.2)], q(0.85, 1.1), { ke: [i, 0.1, 0.05, 0] }]); for (let i = 0; i < 4; i++) b.push([ico(0.17, 0), '#7a5a2a', [x + Math.cos(i * 1.6) * 0.2, h - 0.2, Math.sin(i * 1.6) * 0.2]]); return b }
const cemara = (q) => { const h = q(4, 7), b = [[tabung(0.12, 0.2, 1, 5), '#5a4030', [0, 0.5, 0]]]; for (let i = 0; i < 4; i++) b.push([kerucut(1.35 - i * 0.28, h * 0.36, 7), ['#1f5c40', '#3f8f58'], [0, 0.9 + h * (0.12 + i * 0.2), 0], [0, i, 0]]); return b }
const pisang = (q) => { const b = [[tabung(0.13, 0.2, 1.7, 6), ['#8aa84c', '#b6cc6a'], [0, 0.85, 0]]]; for (let i = 0; i < 7; i++) b.push([lempeng([[0, 0], [0.6, 0.3], [1.5, 0.22], [1.9, 0], [1.5, -0.22], [0.6, -0.3]], 0.02), ['#4a9a3a', '#86cc52'], [0, 1.65, 0], [PI / 2 - 0.2, (i / 7) * 2 * PI, q(0.25, 0.9), ], 1, { ke: [i, 0.07, 0.04, 0] }]); return b }
const atapRumah = (w, d, t, c) => [lempeng([[-w / 2, 0], [w / 2, 0], [0, t]], d), c]
const rumah = (q, tembok, atap = ['#a8432a', '#d0643c']) => { const w = q(6, 8), d = 5, b = [[kubus(w, 2.7, d), [tembok, tembok], [0, 1.35, 0]], [...atapRumah(w + 1.3, d + 1.2, 1.9, atap), [0, 2.65, 0]], [kubus(w + 0.05, 0.4, d + 0.05), '#7a6a58', [0, 0.2, 0]], [kubus(1.1, 2, 0.1), '#6a4226', [-w * 0.2, 1, d / 2 + 0.03]], [kubus(1.4, 1, 0.08), '#bfe2f0', [w * 0.2, 1.5, d / 2 + 0.03]], [kubus(1.56, 1.16, 0.06), '#f4efe2', [w * 0.2, 1.5, d / 2 + 0.01]], [kubus(w * 0.7, 0.1, 1.5), atap[0], [-w * 0.1, 2.4, d / 2 + 0.75], [0.16, 0, 0]], [tabung(0.06, 0.06, 2.3, 5), '#f4efe2', [-w * 0.42, 1.15, d / 2 + 1.35]], [tabung(0.06, 0.06, 2.3, 5), '#f4efe2', [w * 0.22, 1.15, d / 2 + 1.35]]]; return b }
const warung = (w1, w2) => { const b = [[kubus(3.4, 1, 1.6), ['#8a5a34', '#a8713f'], [0, 0.5, 0]], [kubus(3.6, 0.1, 1.9), '#d8a868', [0, 1.05, 0]]]; for (const x of [-1.6, 1.6]) for (const z of [-0.8, 0.9]) b.push([tabung(0.05, 0.05, 2.5, 5), '#6a4226', [x, 1.25, z]]); for (let i = 0; i < 6; i++) b.push([kubus(0.62, 0.06, 2.6), i % 2 ? w1 : w2, [-1.55 + i * 0.62, 2.5, 0.15], [0.2, 0, 0]]); for (let i = 0; i < 6; i++) b.push([tabung(0.07, 0.08, 0.28, 6), pilih(acakan(i * 77 + 5), ['#ff5a3c', '#ffd23d', '#4fc06a', '#5fb8f0', '#f4f4f4']), [-1.3 + i * 0.5, 1.24, 0.45]]); return b }
const gerobak = (w) => [[kubus(1.7, 0.8, 0.8), [w, w], [0, 0.95, 0]], [kubus(1.6, 0.7, 0.7), '#cfeaf4', [0, 1.7, 0]], [kubus(1.9, 0.08, 1.1), '#f4f4f4', [0, 2.1, 0]], [cincin(0.34, 0.05, 4, 10), '#2a2a2a', [-0.45, 0.36, 0.45]], [cincin(0.34, 0.05, 4, 10), '#2a2a2a', [-0.45, 0.36, -0.45]], [kubus(0.9, 0.05, 0.05), '#7a5a3a', [1.2, 0.95, 0.3]], [tabung(0.16, 0.16, 0.26, 7), '#b8bcc4', [0.4, 1.47, 0]]]
const motor = (w) => [[cincin(0.27, 0.07, 5, 10), '#1c1c20', [-0.62, 0.32, 0]], [cincin(0.27, 0.07, 5, 10), '#1c1c20', [0.62, 0.32, 0]], [kubus(0.9, 0.28, 0.24), w, [-0.1, 0.62, 0], [0, 0, 0.06]], [kubus(0.72, 0.1, 0.27), '#26262c', [-0.3, 0.83, 0]], [kubus(0.16, 0.62, 0.3), w, [0.46, 0.66, 0], [0, 0, 0.36]], [kubus(0.06, 0.06, 0.62), '#3a3a40', [0.38, 1.04, 0]], [ico(0.1, 0), '#fff6d0', [0.56, 0.92, 0]]]
const umbul = (w, h = 3.6) => [[tabung(0.035, 0.06, h, 5), '#c8a468', [0, h / 2, 0], [0, 0, -0.05]], [lempeng([[0, 0], [0.62, -0.25], [0.5, -0.9], [0.62, -1.5], [0.46, -2.1], [0, -2.3]], 0.03), w, [0.12, h - 0.1, 0], [0, 0, 0], 1, { ke: [h * 9, 0.09, 0, 0] }]]
const lampu = (h, n = 1, w = '#fff6d8') => { const b = [[tabung(0.1, 0.17, h, 6), ['#5a6272', '#8c96a8'], [0, h / 2, 0]], [kubus(0.5 + n * 0.75, 0.1, 0.1), '#8c96a8', [0, h, 0.1]]]; for (let i = 0; i < n; i++) b.push([kubus(0.6, 0.42, 0.14), w, [(i - (n - 1) / 2) * 0.75, h + 0.2, 0.2], [0.55, 0, 0], 1, { pijar: 2.4, tepi: false }]); return b }
const bukit = (r, t, w, bibit) => [kusut(kerucut(r, t, 11), Math.min(r, t) * 0.09, bibit), w, [0, t / 2 - 0.6, 0]]
const awan = (q, w = '#ffffff') => { const b = []; for (let i = 0; i < 4; i++) b.push([kusut(ico(q(2.4, 4), 1), 0.3, q(0, 50)), w, [(i - 1.5) * 3.4, q(-0.5, 0.9), q(-1, 1)], [0, 0, 0], [1, 0.52, 0.8], { pijar: 0.96, tepi: false }]); return b }
const ayam = (w) => [[kusut(ico(0.19, 1), 0.01), w, [0, 0.27, 0], [0, 0, 0.2], [1.2, 0.95, 0.85]], [ico(0.09, 0), w, [0.2, 0.47, 0]], [kerucut(0.03, 0.08, 4), '#f0a020', [0.31, 0.46, 0], [0, 0, -PI / 2]], [kubus(0.09, 0.07, 0.02), '#e02a2a', [0.2, 0.58, 0]], [lempeng([[0, 0], [-0.2, 0.26], [-0.28, 0.14], [-0.2, -0.04]], 0.05), '#2a3a34', [-0.16, 0.32, 0]], [tabung(0.015, 0.015, 0.16, 3), '#f0a020', [0.02, 0.08, 0.06]], [tabung(0.015, 0.015, 0.16, 3), '#f0a020', [0.02, 0.08, -0.06]]]
const saung = () => { const b = [[kubus(3, 0.14, 2.4), '#b98a52', [0, 0.8, 0]], [putar([[2.5, 0], [1.3, 0.75], [0.05, 1.5]], 4), ['#a9863f', '#d8b866'], [0, 2.4, 0], [0, PI / 4, 0]]]; for (const x of [-1.35, 1.35]) for (const z of [-1, 1]) b.push([tabung(0.06, 0.08, 2.6, 5), '#7a5630', [x, 1.3, z]]); return b }
const perahu = (w, w2) => [[lempeng([[-2.4, 0.9], [-1.7, 0], [1.6, 0], [2.8, 1.15], [2.1, 0.85], [-2, 0.72]], 1.1), [w, w2], [0, 0.1, 0]], [kubus(3.4, 0.07, 0.95), '#a8713f', [-0.1, 0.78, 0]], [tabung(0.05, 0.06, 3.4, 5), '#8a5a34', [0.2, 2.3, 0]], [lempeng([[0, 0], [1.7, 0.2], [0, 2.4]], 0.04), '#fff2d8', [0.25, 1.4, 0], [0, 0, 0], 1, { ke: [3, 0.08, 0, 0] }], [tabung(0.06, 0.06, 4.6, 5), '#c8a468', [0, 0.5, 1.6], [0, 0, PI / 2]], [kubus(0.08, 0.08, 2), '#c8a468', [-0.9, 0.8, 0.8]], [kubus(0.08, 0.08, 2), '#c8a468', [0.9, 0.8, 0.8]]]
const payung = (w1, w2) => { const b = [[tabung(0.04, 0.04, 2.3, 5), '#f4f4f4', [0, 1.15, 0]]]; for (let i = 0; i < 8; i++) { const g = new THREE.BufferGeometry(), a = (i / 8) * 2 * PI, c = ((i + 1) / 8) * 2 * PI; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.5, 0, Math.cos(c) * 1.4, 0, Math.sin(c) * 1.4, Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4, 0, 0.47, 0, Math.cos(a) * 1.4, -0.03, Math.sin(a) * 1.4, Math.cos(c) * 1.4, -0.03, Math.sin(c) * 1.4]), 3)); g.computeVertexNormals(); b.push([g, i % 2 ? w1 : w2, [0, 2.1, 0]]) } return b }
const gedung = (q, w, h, lw, ld, nyala) => { const b = [[kubus(lw, h, ld), [w, w], [0, h / 2, 0]], [kubus(lw + 0.3, 0.3, ld + 0.3), '#d8cdc6', [0, h, 0]]]; for (let y = 1.6; y < h - 1; y += 1.9) for (let x = -lw / 2 + 1; x < lw / 2 - 0.5; x += 1.6) { const n = q() < nyala; b.push([kubus(0.85, 1, 0.06), n ? '#ffe09a' : '#4a5478', [x, y, ld / 2 + 0.03], [0, 0, 0], 1, n ? { pijar: 1.2, tepi: false } : {}]) } return b }
const toren = (w) => [[tabung(0.7, 0.7, 1.5, 10), w, [0, 2, 0]], [kerucut(0.74, 0.35, 10), w, [0, 2.9, 0]], ...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z]) => [kubus(0.1, 1.3, 0.1), '#6a7080', [x, 0.65, z]])]

/** kumpulan bidang datar bersisi dari fungsi tinggi dan warna; masuk ke gambar yang sama dengan dekor */
function bentang(R, x0, x1, z0, z1, nx, nz, tinggi, warna, lewati, goyang = 0) {
  const L = R.c, t = (i, j) => { let x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; if (goyang && i && j && i < nx && j < nz) { x += (acak2(i, j) - 0.5) * goyang; z += (acak2(j, i + 7) - 0.5) * goyang } return [x, tinggi(x, z), z] }
  const seg = (a, b, c) => { A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); A.cross(B).normalize(); const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[2] + b[2] + c[2]) / 3; C.set(warna(cx, cz)).multiplyScalar(0.97 + acak2(cx * 3, cz * 3) * 0.06); const k = Math.max(0, A.dot(L.arah)), u = A.y * 0.5 + 0.5; D.copy(L.tanah).lerp(L.langit, u); D.r += L.matahari.r * k; D.g += L.matahari.g * k; D.b += L.matahari.b * k; C.multiply(D); const e = (Math.hypot(cx, cz) - R.k.dari) / (R.k.sampai - R.k.dari); if (e > 0) C.lerp(R.k.warna, Math.min(1, e)); for (const v of [a, b, c]) { R.pos.push(...v); R.nor.push(A.x, A.y, A.z); R.war.push(C.r, C.g, C.b); R.ger.push(0, 0, 0, 0) } R.n += 3 }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = t(i, j), b = t(i + 1, j), c = t(i, j + 1), d = t(i + 1, j + 1); if (lewati?.((a[0] + d[0]) / 2, (a[2] + d[2]) / 2, (x1 - x0) / nx, (z1 - z0) / nz)) continue; if ((i + j) % 2) { seg(a, c, b); seg(b, c, d) } else { seg(a, c, d); seg(a, d, b) } }
}
/** garis lapangan, dua sisi gawang sekaligus */
function garisLapangan(u, futsal) {
  const { hp, hl, kd, kl } = u, L = 0.06, p = [], kotak = (x0, z0, x1, z1) => p.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0), busur = (x, z, r, a, b, n) => { for (let i = 0; i < n; i++) { const t = a + ((b - a) * i) / n, s = a + ((b - a) * (i + 1)) / n, q = (w, k) => [x + Math.cos(w) * (r + k), 0, z + Math.sin(w) * (r + k)]; p.push(...q(t, -L), ...q(s, L), ...q(t, L), ...q(t, -L), ...q(s, -L), ...q(s, L)) } }
  kotak(-hp - L, -hl - L, hp + L, -hl + L); kotak(-hp - L, hl - L, hp + L, hl + L); for (const x of [-hp, 0, hp]) kotak(x - L, -hl, x + L, hl)
  const r = Math.min(hl * 0.33, 7); busur(0, 0, r, 0, 2 * PI, 40); busur(0, 0, 0.1, 0, 2 * PI, 8)
  for (const s of [-1, 1]) {
    const x = s * hp, xk = s * (hp - kd), a = Math.min(x, xk), b = Math.max(x, xk)
    if (futsal) { const g = kl - kd * 0.9; busur(x, g > 0 ? g : 0, kd * 0.94, s > 0 ? PI / 2 : 0, s > 0 ? PI : PI / 2, 14); busur(x, g > 0 ? -g : 0, kd * 0.94, s > 0 ? PI : -PI / 2, s > 0 ? PI * 1.5 : 0, 14) } else { kotak(a, -kl - L, b, -kl + L); kotak(a, kl - L, b, kl + L); kotak(xk - L, -kl - L, xk + L, kl + L); const kd2 = kd * 0.38, kl2 = kl * 0.55, x2 = s * (hp - kd2); kotak(Math.min(x, x2), -kl2 - L, Math.max(x, x2), -kl2 + L); kotak(Math.min(x, x2), kl2 - L, Math.max(x, x2), kl2 + L); kotak(x2 - L, -kl2 - L, x2 + L, kl2 + L) }
    busur(s * (hp - kd * 0.82), 0, 0.1, 0, 2 * PI, 8)
    for (const z of [-1, 1]) { const m = s > 0 ? (z > 0 ? PI : PI / 2) : z > 0 ? -PI / 2 : 0; busur(x, z * hl, 0.9, m, m + PI / 2, 5) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return g
}
const gawang = (u) => { const { gw, gh } = u, t = 0.07, w = '#ffffff', b = []; for (const z of [-gw, gw]) { b.push([tabung(t, t, gh + t, 8), w, [0, gh / 2, z]], [tabung(0.03, 0.03, Math.hypot(1.6, 0), 5), '#d4dae2', [0.8, 0.04, z], [0, 0, PI / 2]], [tabung(0.03, 0.03, Math.hypot(gh, 0.9), 5), '#d4dae2', [1.15, gh / 2, z], [0, 0, Math.atan2(0.9, gh)]], [tabung(0.03, 0.03, 0.72, 5), '#d4dae2', [0.36, gh, z], [0, 0, PI / 2]]) } b.push([tabung(t, t, gw * 2 + t * 2, 8), w, [0, gh, 0], [PI / 2, 0, 0]], [tabung(0.03, 0.03, gw * 2, 5), '#d4dae2', [1.6, 0.04, 0], [PI / 2, 0, 0]]); return b }

/** jaring kedua gawang dalam satu gambar: berlubang lewat shader, dan menggembung di titik bola mengenainya */
export class Jaring {
  constructor(jam) {
    this.u = { jam, kena: { value: new THREE.Vector4(0, 0, 0, -9) }, kuat: { value: 0 }, pekat: { value: 1 }, w: { value: new THREE.Color('#fff') } }
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, side: THREE.DoubleSide, depthWrite: false, vertexShader: `
      attribute vec2 kisi; attribute vec4 lentur; uniform float jam, kuat; uniform vec4 kena; varying vec2 k; varying float t;
      void main() { vec3 p = position; float s = max(0.0, jam - kena.w), d = distance(position, kena.xyz); k = kisi;
        float g = kuat * exp(-d * d * 0.55) * (exp(-s * 2.2) * cos(s * 13.0 - d * 1.5) * 0.7 + exp(-s * 1.1) * 0.5) * min(1.0, s * 14.0);
        p += lentur.xyz * lentur.w * (g + sin(jam * 1.4 + position.z * 1.3 + position.y) * 0.018); t = lentur.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: `
      uniform vec3 w; uniform float pekat; varying vec2 k; varying float t; void main() { vec2 f = fwidth(k), d = abs(fract(k - 0.5) - 0.5), l = smoothstep(f * 0.7 + 0.055, f * 0.2 + 0.03, d); float a = max(l.x, l.y); float jauh = clamp(max(f.x, f.y) * 1.6, 0.0, 1.0); gl_FragColor = vec4(w, mix(a * 0.85, 0.3, jauh) * pekat); ${'\n#include <colorspace_fragment>\n'} }` })
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3
  }
  ukur({ hp, gw, gh }) {
    const p = [], k = [], l = [], S = 7 // tujuh lubang per meter
    const bidang = (f, a, b, na, nb, arah) => { for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const q = (s, t) => { const v = f(s / na, t / nb); p.push(...v); k.push((s / na) * a * S, (t / nb) * b * S); const e = Math.min(1, 4 * (s / na) * (1 - s / na)) * Math.min(1, 4 * (t / nb) * (1 - t / nb)); l.push(...arah, e) }; q(i, j); q(i + 1, j); q(i, j + 1); q(i, j + 1); q(i + 1, j); q(i + 1, j + 1) } }
    for (const s of [-1, 1]) {
      const X = (d) => s * (hp + d), miring = Math.hypot(0.88, gh)
      bidang((a, b) => [X(1.6 - 0.88 * b), gh * b, -gw + 2 * gw * a], gw * 2, miring, 14, 7, [s, 0.15, 0]) // belakang
      bidang((a, b) => [X(0.72 * b), gh, -gw + 2 * gw * a], gw * 2, 0.72, 10, 3, [0, 1, 0]) // atas
      for (const z of [-1, 1]) bidang((a, b) => [X((1.6 - 0.88 * b) * a), gh * b, z * gw], 1.6, gh, 6, 6, [0, 0, z])
    }
    const g = new THREE.BufferGeometry(); for (const [n, d, u] of [['position', p, 3], ['kisi', k, 2], ['lentur', l, 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), u)); this.mesh.geometry.dispose(); this.mesh.geometry = g
  }
  kena(x, y, z, kuat, jam) { this.u.kena.value.set(x, y, z, jam); this.u.kuat.value = clamp(kuat, 0.15, 1) * 1.1 }
}

// ---------- penonton ----------
const WARNA_ORANG = ['#e85d4a', '#4a90e2', '#f5c542', '#54b86a', '#f2f2f2', '#2f3646', '#f08a3c', '#9a62c8', '#e884b0', '#58c4c4', '#8a5a3c', '#c8d8e8']
function geoPenonton() {
  const p = [], n = [], z = []; const b = (g, k, x, y, zz) => { const q = g.index ? g.toNonIndexed() : g, a = q.attributes.position, m = q.attributes.normal; for (let i = 0; i < a.count; i++) { p.push(a.getX(i) + x, a.getY(i) + y, a.getZ(i) + zz); n.push(m.getX(i), m.getY(i), m.getZ(i)); z.push(k) } }
  b(kubus(0.3, 0.75, 0.2), 0, 0, 0.375, 0); b(kubus(0.42, 0.62, 0.25), 1, 0, 1.05, 0); b(ico(0.15, 0), 2, 0, 1.52, 0.01); b(kubus(0.27, 0.13, 0.28), 3, 0, 1.63, -0.02); for (const s of [-1, 1]) b(kubus(0.11, 0.52, 0.12), s < 0 ? 4 : 5, s * 0.28, 1.06, 0)
  return [p, n, z]
}
export class Penonton {
  constructor(maks, jam) {
    this.maks = maks; this.u = { jam, ramai: { value: 0.1 }, arah: { value: new THREE.Vector3(0, 1, 0) }, matahari: { value: new THREE.Color() }, langit: { value: new THREE.Color() }, tanah: { value: new THREE.Color() } }
    const g = (this.geo = new THREE.InstancedBufferGeometry()), [p, n, z] = geoPenonton(); for (const [k, d, s] of [['position', p, 3], ['normal', n, 3], ['bag', z, 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(d), s))
    this.di = new THREE.InstancedBufferAttribute(new Float32Array(maks * 4), 4); this.baju = new THREE.InstancedBufferAttribute(new Float32Array(maks * 4), 4); g.setAttribute('di', this.di); g.setAttribute('baju', this.baju)
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `
      attribute float bag; attribute vec4 di, baju; uniform float jam, ramai; uniform vec3 arah, matahari, langit, tanah; flat varying vec3 w;
      void main() { float f = baju.w, r = clamp(ramai * 1.4 - fract(f * 3.7) * 0.4, 0.0, 1.0); vec3 p = position, n = normal;
        if (bag > 3.5) { float s = bag > 4.5 ? 1.0 : -1.0, a = (2.5 + 0.35 * sin(jam * 9.0 + f * 20.0 + s)) * smoothstep(0.15, 0.7, r) + step(0.8, fract(f * 7.3)) * 0.9, c = cos(a), e = sin(a); vec3 q = p - vec3(s * 0.28, 1.28, 0.0); q = vec3(q.x + s * max(0.0, -q.y) * 0.25 * r, q.y * c - q.z * e, -(q.y * e + q.z * c) * 1.0); p = q * vec3(1.0, 1.0, -1.0) * vec3(1.0, 1.0, -1.0) + vec3(s * 0.28, 1.28, 0.0); }
        float lompat = abs(sin(jam * (5.0 + fract(f * 5.1) * 2.5) + f * 30.0)) * r * 0.32, goyang = sin(jam * 1.6 + f * 40.0) * 0.03;
        p.y += lompat * step(0.3, r); p.x += goyang * p.y; p *= 0.92 + fract(f * 11.0) * 0.16;
        float c = cos(di.w), s2 = sin(di.w); p = vec3(c * p.x + s2 * p.z, p.y, -s2 * p.x + c * p.z); n = vec3(c * n.x + s2 * n.z, n.y, -s2 * n.x + c * n.z);
        vec3 k = bag < 0.5 ? mix(vec3(0.05, 0.06, 0.1), vec3(0.16, 0.12, 0.08), fract(f * 13.0)) : bag < 1.5 || bag > 3.5 ? baju.rgb : bag < 2.5 ? mix(vec3(0.66, 0.38, 0.21), vec3(0.28, 0.14, 0.07), fract(f * 17.0)) : fract(f * 19.0) > 0.75 ? baju.bgr * 0.8 : vec3(0.02, 0.016, 0.014);
        w = k * (mix(tanah, langit, n.y * 0.5 + 0.5) + matahari * max(0.0, dot(n, arah))); gl_Position = projectionMatrix * modelViewMatrix * vec4(p + di.xyz, 1.0); }`, fragmentShader: `flat varying vec3 w; void main() { gl_FragColor = vec4(w, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.ada = []
  }
  /** daftar [x, y, z, hadap]; warna kedua klub membuat tribun berkelompok */
  isi(daftar, a, b, hp) {
    const q = acakan(4242), n = Math.min(this.maks, daftar.length), langkah = daftar.length / n
    for (let i = 0; i < n; i++) { const d = daftar[Math.floor(i * langkah)]; this.di.array.set(d, i * 4); const s = d[0] / hp + q(-0.5, 0.5), k = q() < 0.5 ? (s < -0.1 ? a : s > 0.1 ? b : pilih(q, WARNA_ORANG)) : pilih(q, WARNA_ORANG); C.set(k).multiplyScalar(0.85); this.baju.array.set([C.r, C.g, C.b, q(0.01, 0.99)], i * 4) }
    this.geo.instanceCount = n; this.di.needsUpdate = this.baju.needsUpdate = true
  }
}

// ---------- perakit ----------
export function buatLapangan(no, u, rendah, jam, kubangan) {
  const T = TEMA[no], { hp, hl } = u, q = acakan(no * 991 + 37), [a, m, l, t, k] = T.lampu, W = (w, s = 1) => new THREE.Color(w).multiplyScalar(s)
  const arah = new THREE.Vector3(...a).normalize(), cahaya = { arah, matahari: W(m, k * 0.92), langit: W(l, 0.95), tanah: W(t, 0.8) }, jauh = W(T.jauh)
  const R = new Rakit({ cahaya, kabut: { warna: jauh, dari: hp + 30, sampai: hp + 120 }, derau: 0.05 }), grup = new THREE.Group(), orang = [], bayang = [], titik = [], papan = []
  const dinding = no === 4 || no === 6, tepiX = hp + (dinding ? 0 : 3.2), tepiZ = hl + (dinding ? 0 : 3)
  const B_ = (x, z, r, r2 = r, al = 0.34) => bayang.push([x, z, r, r2, al]), taruh = (b, x, z, ry = 0, s = 1, y = 0, bay = 0) => { R.taruh(b, x, y, z, ry, s); if (bay) B_(x - arah.x * bay * 0.8, z - arah.z * bay * 0.8, bay * s) }
  const jajar = (x0, x1, jarak, f) => { const n = Math.max(1, Math.round((x1 - x0) / jarak)); for (let i = 0; i <= n; i++) f(x0 + ((x1 - x0) * i) / n, i) }
  /** barisan penonton di pinggir lapangan */
  const barisan = (x0, z0, x1, z1, ry, rapat = 0.62, y = 0) => { const d = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s < d; s += rapat) if (q() < 0.82) orang.push([x0 + ((x1 - x0) * s) / d + q(-0.15, 0.15), y, z0 + ((z1 - z0) * s) / d + q(-0.25, 0.25), ry + q(-0.3, 0.3)]) }

  // rumput bergaris, gundul di depan gawang dan tengah
  const [r1, r2, gundul, kg] = T.rumput, lajur = (hp * 2) / (Math.round(hp / 3.4) * 2), cr1 = W(r1), cr2 = W(r2), cg = W(gundul), X = new THREE.Color()
  const nx = Math.round(hp * 2 / lajur) * (rendah ? 2 : 3), nz = Math.round(hl * (rendah ? 0.9 : 1.3))
  const padang = (x, z) => {
    X.copy(Math.floor((x + hp) / lajur) % 2 ? cr2 : cr1); const d = Math.min(Math.hypot((hp - Math.abs(x)) * 0.75, z * 0.8) / (u.gw + 3), Math.hypot(x, z) / 3.2), b = bercak(x * 0.22 + 40, z * 0.22 + 40), b2 = bercak(x * 0.5 + 9, z * 0.5)
    const g = clamp((1 - halus(0.45, 1.25, d + (b2 - 0.5) * 0.5)) * 1.1 + halus(0.58, 0.82, b) * 0.75, 0, 1) * Math.min(1, kg * 1.3); X.lerp(cg, g); if (kg > 0) X.multiplyScalar(0.94 + b2 * 0.12); return X
  }
  bentang(R, -hp, hp, -hl, hl, nx, nz, () => 0, padang)
  const datar = no === 6 ? 0 : 1, tL = W(T.luar), luarP = (x, z) => Math.max(Math.abs(x) - hp, Math.abs(z) - hl)
  const dalam = (x, z, lx, lz) => Math.abs(x) + lx / 2 <= hp + 0.01 && Math.abs(z) + lz / 2 <= hl + 0.01
  // pinggir lapangan: petak rapat selebar 3 meter, lalu hamparan luar yang lebih kasar
  const pinggir = (x, z) => { const d = luarP(x, z); X.copy(no === 5 ? (d > 1.6 ? tL : cr2) : no === 4 || no === 6 ? tL : cg).lerp(tL, halus(0.5, 3, d + bercak(x * 0.4, z * 0.4) * 1.5)); return X }
  const P = 4; for (const [x0, x1, z0, z1, a1, b1] of [[-hp - P, hp + P, -hl - P, -hl, nx, 3], [-hp - P, hp + P, hl, hl + P, nx, 3], [-hp - P, -hp, -hl, hl, 3, nz], [hp, hp + P, -hl, hl, 3, nz]]) bentang(R, x0, x1, z0, z1, a1, b1, () => -0.01, pinggir, null, 0)
  const luar = (tinggi, warna, S = 140, sel = 5) => bentang(R, -S, S, -S, S, Math.round(S * 2 / sel), Math.round(S * 2 / sel), (x, z) => (luarP(x, z) < P ? -0.12 : tinggi(x, z)), warna, (x, z, lx, lz) => Math.abs(x) + lx / 2 < hp + P - 0.5 && Math.abs(z) + lz / 2 < hl + P - 0.5, sel * 0.45)

  // langit
  { const g = new THREE.SphereGeometry(200, 18, 9, 0, 2 * PI, 0, PI * 0.56).toNonIndexed(); g.scale(-1, 1, 1); const p = g.attributes.position, [c0, c1, c2] = T.langit.map((w) => W(w)); for (let i = 0; i < p.count; i += 3) { for (let j = 0; j < 3; j++) { const y = p.getY(i + j) / 200; X.copy(c0).lerp(c1, halus(0, 0.3, y)).lerp(c2, halus(0.2, 0.8, y)); R.pos.push(p.getX(i + j), p.getY(i + j) - 12, p.getZ(i + j)); R.nor.push(0, 1, 0); R.war.push(X.r, X.g, X.b); R.ger.push(0, 0, 0, 0) } R.n += 3 } }
  if (!T.malam && no !== 3) for (let i = 0; i < 7; i++) { const s = -0.3 - i * 0.42 + q(-0.1, 0.1); R.taruh(awan(q, no === 6 ? '#ffd9c8' : '#ffffff'), Math.cos(s) * 120, q(24, 48), Math.sin(s) * 120, -s + PI / 2, q(1.5, 2.6), null, 0) }

  // gawang, bendera sudut
  for (const s of [-1, 1]) { R.taruh(gawang(u), s * hp, 0, 0, s > 0 ? 0 : PI, 1, null, 0); B_(s * (hp + 0.8), 0, 1.1, u.gw + 0.5, 0.2) }
  if (!dinding) for (const x of [-1, 1]) for (const z of [-1, 1]) R.taruh([[tabung(0.025, 0.025, 1.4, 5), '#fff6d0', [0, 0.7, 0]], [lempeng([[0, 0], [0.42, -0.14], [0, -0.3]], 0.02), '#e8352c', [0, 1.38, 0], [0, 0, 0], 1, { ke: [x + z * 2, no === 7 ? 0.1 : 0.04, 0, 0] }]], x * hp, 0, z * hl, 0, 1, null, 0)
  const ruas = (x0, z0, ry, n, mulai) => { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 6.1; papan.push([x0 + c * d, z0 - s * d, ry, (mulai + i) % 16]) } }
  const nIk = Math.floor((hp * 2) / 6.1), nIkE = Math.floor((hl - u.gw - 1) / 6.1)
  if (!dinding) { ruas(0, -tepiZ, 0, nIk, no * 3); for (const s of [-1, 1]) for (const z of [-1, 1]) if (nIkE) ruas(s * tepiX, z * (u.gw + 1.4 + nIkE * 3.05), -s * PI / 2, nIkE, no * 3 + 5 + (s + 1) * 2 + z) }

  // dinding kandang: papan 1,3 meter yang memantulkan bola dan jaring di atasnya
  let pagar = null
  if (dinding) {
    const w = no === 4 ? ['#22306a', '#3350a8'] : ['#8a4a5a', '#c8707a'], tb = 0.14, tiangP = (x, z) => R.taruh([[tabung(0.07, 0.07, 5.4, 6), no === 4 ? '#8fa4e0' : '#f0e0d8', [0, 2.7, 0]]], x, 0, z, 0, 1, null, 0)
    for (const z of [-1, 1]) { R.taruh([[kubus(hp * 2 + 0.3, 1.3, tb), w, [0, 0.65, 0]], [kubus(hp * 2 + 0.3, 0.07, tb + 0.06), '#ffffff', [0, 1.32, 0]]], 0, 0, z * (hl + tb / 2 + 0.02), 0, 1, null, 0.15); if (z < 0) jajar(-hp, hp, 4.5, (x) => tiangP(x, z * (hl + 0.2))) }
    for (const x of [-1, 1]) { for (const z of [-1, 1]) { const p = hl - u.gw - 0.1; R.taruh([[kubus(tb, 1.3, p), w, [0, 0.65, 0]], [kubus(tb + 0.06, 0.07, p), '#ffffff', [0, 1.32, 0]]], x * (hp + tb / 2 + 0.02), 0, z * (u.gw + 0.1 + p / 2), 0, 1, null, 0.15) } jajar(-hl, hl, 4.5, (z) => { if (Math.abs(z) > u.gw + 0.4) tiangP(x * (hp + 0.2), z) }) }
    ruas(0, -hl + 0.005, 0, nIk, no); const G = [], K = [], kotak = (x0, z0, x1, z1, y0, y1) => { const d = Math.hypot(x1 - x0, z1 - z0) * 4; for (const [s, y] of [[0, y0], [1, y0], [1, y1], [0, y0], [1, y1], [0, y1]]) { G.push(x0 + (x1 - x0) * s, y, z0 + (z1 - z0) * s); K.push(d * s, y * 4) } }
    kotak(-hp, -hl - 0.15, hp, -hl - 0.15, 1.35, 5.4); for (const x of [-1, 1]) { kotak(x * (hp + 0.15), -hl, x * (hp + 0.15), -u.gw - 0.1, 1.35, 5.4); kotak(x * (hp + 0.15), u.gw + 0.1, x * (hp + 0.15), hl, 1.35, 5.4); kotak(x * (hp + 0.15), -u.gw - 0.1, x * (hp + 0.15), u.gw + 0.1, u.gh + 0.1, 5.4) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G), 3)); g.setAttribute('kisi', new THREE.BufferAttribute(new Float32Array(K), 2)); g.setAttribute('lentur', new THREE.BufferAttribute(new Float32Array((G.length / 3) * 4), 4)); pagar = g
  }

  // ---------- dekor menurut tema ----------
  const H = hl + 5, E = hp + 6, pinggirLapangan = (rapat = 0.62) => { barisan(-hp * 0.96, -tepiZ - 1.1, hp * 0.96, -tepiZ - 1.1, 0, rapat); barisan(-hp * 0.9, -tepiZ - 1.9, hp * 0.9, -tepiZ - 1.9, 0, rapat * 1.3) }
  if (no === 0) { // kelurahan: kampung sore hari
    luar((x, z) => -0.05 + bercak(x * 0.06, z * 0.06) * 0.5 * halus(8, 30, luarP(x, z)), (x, z) => X.set('#a9854f').lerp(D.set('#8fb04c'), halus(0.35, 0.65, bercak(x * 0.09, z * 0.09)) * halus(5, 16, luarP(x, z))))
    jajar(-hp - 8, hp + 12, 11, (x, i) => { taruh(rumah(q, pilih(q, ['#f4e2bc', '#bfe0d0', '#f6c9a8', '#cfd8f0', '#f2f0e4'])), x + q(-1, 1), -H - q(9, 11), q(-0.06, 0.06), 1, 0, 4); if (i % 2) taruh(pohon(q), x + 5.5, -H - q(4.5, 6), 0, q(0.9, 1.2), 0, 2.4) })
    jajar(-hp - 20, hp + 24, 9, (x) => taruh(pohon(q), x, -H - q(17, 24), 0, q(1.3, 1.9)))
    taruh(warung('#d8232a', '#ffffff'), -hp * 0.55, -H - 3.2, 0, 1.15, 0, 1.8); taruh(gerobak('#2f7fd6'), hp * 0.28, -H - 2.8, 0.2, 1, 0, 1); taruh(gerobak('#e8352c'), hp * 0.28 + 3.4, -H - 2.6, -0.2, 1, 0, 1)
    for (let i = 0; i < 6; i++) taruh(motor(pilih(q, ['#d8232a', '#2457d6', '#1f9a4d', '#f5c518', '#f2f2f2'])), hp * 0.62 + i * 1.1, -H - 3.2, 1.25, 1, 0, 0.6)
    jajar(-hp, hp, 5.5, (x, i) => R.taruh(umbul(['#e8352c', '#ffd23d', '#2f9fe0', '#3fb55a', '#f07a13'][i % 5]), x + 2, 0, -tepiZ - 2.9))
    for (const s of [-1, 1]) jajar(-hl, hl, 6, (z, i) => { if (s > 0) taruh(pohon(q), E + q(4, 9), z, 0, q(1, 1.4), 0, 2.4); else if (i % 2) taruh(pisang(q), -E - q(1, 4), z, 0, 1, 0, 1) }); barisan(tepiX + 1.2, -hl * 0.9, tepiX + 1.2, -u.gw - 2, -PI / 2, 0.9); barisan(tepiX + 1.2, u.gw + 2, tepiX + 1.2, hl * 0.9, -PI / 2, 0.9)
    pinggirLapangan(); barisan(-hp * 0.7, tepiZ + 1.5, hp * 0.7, tepiZ + 1.5, PI, 1.7); for (let i = 0; i < 4; i++) taruh(ayam(pilih(q, ['#f4efe2', '#a8502a', '#2c2420'])), -hp * 0.9 + i * 1.5, tepiZ + q(1.6, 4), q(0, 6), 1, 0, 0.25)
  } else if (no === 1) { // sawah
    const petak = (x, z) => { const i = Math.floor((x + 300) / 13), j = Math.floor((z + 300) / 9); return [acak2(i, j), Math.min((x + 300) % 13, 13 - ((x + 300) % 13), (z + 300) % 9, 9 - ((z + 300) % 9))] }
    luar((x, z) => -0.15 - halus(4, 9, luarP(x, z)) * 0.35, (x, z) => { const [c] = petak(x, z); return X.set(luarP(x, z) < 7 ? '#b9924e' : c < 0.35 ? '#a8cc4a' : c < 0.6 ? '#7fb53c' : c < 0.8 ? '#d8c25a' : '#6fb8b0') }, 140, 4.5)
    for (let i = -7; i <= 7; i++) R.taruh([[kubus(0.9, 0.5, 190), '#8a6a3a', [0, 0, 0]]], i * 13 - 300 % 13 + 0, -0.3, -hl - 9 - 95, 0, 1, null, 0); for (let j = 0; j < 9; j++) R.taruh([[kubus(230, 0.5, 0.8), '#96743e', [0, 0, 0]]], 0, -0.3, -hl - 9 - j * 9, 0, 1, null, 0)
    const padi = []; for (let i = 0; i < (rendah ? 90 : 200); i++) { const x = q(-hp - 34, hp + 34), z = -hl - q(10, 34); padi.push([kerucut(0.34, 0.95, 4), [pilih(q, ['#6fae34', '#9cc63e']), '#e2dc6a'], [x, 0.1, z], [q(-0.15, 0.15), q(0, 3), 0], 1, { ke: [x * 0.4, 0.07, 0, 0] }]) } R.taruh(padi)
    R.taruh([bukit(46, 46, ['#5f8a6a', '#8fa8b8'], 3)], -52, 0, -128, 0, 1, null, 0); R.taruh([bukit(36, 30, ['#6a9a62', '#9cb8b4'], 5)], 26, 0, -122, 0, 1, null, 0); R.taruh([bukit(30, 22, ['#74a466', '#a8c4b0'], 8)], 82, 0, -104, 0, 1, null, 0)
    taruh(saung(), -hp * 0.66, -H - 5, 0.3, 1.1, 0, 2); taruh(saung(), hp + 15, -hl * 0.3, -0.9, 1.1, 0, 2); jajar(-hp - 14, hp + 20, 12, (x) => taruh(kelapa(q), x + q(-3, 3), -H - q(4, 8), q(0, 6), q(0.9, 1.15), 0, 1.2)); jajar(-hl - 4, hl, 9, (z) => taruh(kelapa(q), E + q(4, 8), z, q(0, 6), 1, 0, 1.2)); jajar(-hl, hl, 7, (z) => taruh(pisang(q), -E - q(1, 3), z, q(0, 6), 1, 0, 1))
    const orangan = [[tabung(0.05, 0.05, 2, 5), '#8a5a34', [0, 1, 0]], [kubus(1.7, 0.08, 0.08), '#8a5a34', [0, 1.4, 0]], [kubus(0.7, 0.8, 0.3), '#c84a3a', [0, 1.2, 0]], [ico(0.24, 1), '#ecd08a', [0, 1.85, 0]], [kerucut(0.5, 0.35, 8), '#d8b866', [0, 2.1, 0]]]; for (const x of [-0.25, 0.5]) taruh(orangan, x * hp, -H - 9, 0.2, 1, -0.2)
    pinggirLapangan(0.75); barisan(-hp * 0.6, tepiZ + 1.5, hp * 0.6, tepiZ + 1.5, PI, 2); for (let i = 0; i < 5; i++) taruh(ayam('#f6f2e6'), hp * 0.5 + i * 0.9, tepiZ + q(1.6, 3.4), q(0, 6), 1, 0, 0.25)
  } else if (no === 2) { // pantai
    luar((x, z) => 0.05 + bercak(x * 0.1, z * 0.1) * 0.35 - halus(-hl - 9, -hl - 26, z) * 2.6, (x, z) => X.set(z < -hl - 13 ? '#d8b878' : '#f0d596'))
    jajar(-hp - 10, hp + 14, 10, (x, i) => taruh(kelapa(q), x + q(-2, 2), -H - q(1.5, 4), q(0, 6), q(0.95, 1.2), 0, 1.3)); [['#e8352c', '#ffffff'], ['#1463c4', '#ffd23d'], ['#0f8a5a', '#ffffff'], ['#f07a13', '#fff2d8']].forEach(([w, w2], i) => taruh(perahu(w, w2), -hp * 0.8 + i * hp * 0.56, -H - 9 - (i % 2) * 2, q(-0.5, 0.5), 1.25, i % 2 ? -0.5 : 0.1, 2.4))
    for (let i = 0; i < 6; i++) taruh(payung(pilih(q, ['#e8352c', '#2f9fe0', '#ffb02e', '#3fb55a']), '#ffffff'), -hp + i * hp * 0.4 + q(-1, 1), -H - q(3, 5), 0, 1, 0, 1.3); taruh(warung('#1463c4', '#ffffff'), hp * 0.9, -H - 3, -0.2, 1.1, 0, 1.8)
    for (let i = 0; i < 3; i++) R.taruh([bukit(16 + i * 5, 9 + i * 3, ['#4f9a6a', '#8cc49a'], i)], -70 + i * 62, -1, -118 + i * 6, 0, 1, null, 0); jajar(-hl, hl, 7, (z) => taruh(kelapa(q), E + q(3, 7), z, q(0, 6), 1, 0, 1.2))
    pinggirLapangan(0.7); barisan(-hp * 0.6, tepiZ + 1.5, hp * 0.6, tepiZ + 1.5, PI, 1.9); jajar(-hp, hp, 7, (x, i) => R.taruh(umbul(['#2f9fe0', '#ffffff', '#ffb02e'][i % 3]), x + 3, 0, -tepiZ - 2.9))
    const laut = permukaan(jam, { dalam: '#1583c0', dangkal: '#46cfe0', buih: '#ffffff', jauh: T.jauh, luas: rendah ? 130 : 180, sel: rendah ? 4 : 3, tinggi: 0.35, dari: 55, sampai: 95, y: -0.75, arah }); laut.position.z = -hl - 16 - (rendah ? 65 : 90); laut.userData.sendiri = true; grup.add(laut)
  } else if (no === 3) { // becek
    luar((x, z) => -0.1 + bercak(x * 0.08, z * 0.08) * 0.5 * halus(8, 24, luarP(x, z)), (x, z) => X.set('#6a5638').lerp(D.set('#5f8242'), halus(0.3, 0.55, bercak(x * 0.1, z * 0.1) + halus(6, 26, luarP(x, z)) * 0.3)))
    jajar(-hp - 16, hp + 20, 7, (x) => taruh(pohon(q, ['#2b5c38', '#5a9250']), x, -H - q(7, 16), 0, q(1, 1.6), 0, 2.2)); jajar(-hp, hp, 13, (x) => taruh(rumah(q, pilih(q, ['#c8cfc4', '#b8c4cc', '#d4c4a8']), ['#5f6672', '#7f8894']), x, -H - 21, 0, 1))
    taruh(warung('#2457d6', '#e9f0f7'), hp * 0.5, -H - 3, 0, 1.15); for (let i = 0; i < 4; i++) taruh(motor(pilih(q, ['#d8232a', '#2457d6', '#2c2c34'])), -hp * 0.6 + i * 1.1, -H - 3, 1.25)
    for (let i = 0; i < (rendah ? 7 : 12); i++) { const x = q(-hp * 0.9, hp * 0.9); taruh(payung(pilih(q, ['#e8352c', '#2f6fd0', '#f5c518', '#3a3f52']), pilih(q, ['#e8352c', '#2f6fd0', '#ffffff'])), x, -tepiZ - q(1, 1.8), 0, 0.72, 0.4) }
    jajar(-hl, hl, 6, (z, i) => { taruh(pohon(q, ['#2b5c38', '#5a9250']), E + q(4, 9), z, 0, q(1, 1.4)); if (i % 2) taruh(pisang(q), -E - q(1, 3), z, 0, 1) }); pinggirLapangan(0.8)
  } else if (no === 4) { // kandang futsal
    luar(() => -0.05, (x, z) => X.set((Math.floor(x / 5) + Math.floor(z / 5)) % 2 ? '#3a4166' : '#434a72'))
    for (const x of [-0.62, 0, 0.62]) R.taruh(lampu(8.4, 3), x * hp, 0, -hl - 1.6); for (const s of [-1, 1]) R.taruh(lampu(7.4, 2), s * (hp + 1.8), 0, -hl * 0.4, s > 0 ? -PI / 2 : PI / 2)
    for (let b = 0; b < 4; b++) { R.taruh([[kubus(hp * 1.7, 0.5, 1), b % 2 ? '#4a5590' : '#56639f', [0, 0.25 + b * 0.5, 0]], [kubus(hp * 1.7, b * 0.5 + 0.02, 1), '#2c3460', [0, b * 0.25, 0]]], 0, 0, -hl - 4 - b, 0, 1, null, 0); barisan(-hp * 0.83, -hl - 4 - b, hp * 0.83, -hl - 4 - b, 0, 0.66, 0.5 + b * 0.5) }
    R.taruh([[kubus(hp * 2.6, 9, 0.6), ['#262c58', '#343c74'], [0, 4.5, 0]], [kubus(hp * 2.6, 0.5, 8), '#465090', [0, 9, 3.4]]], 0, 0, -hl - 9.5, 0, 1, null, 0); jajar(-hp, hp, 6, (x, i) => R.taruh([[kubus(3.4, 1.5, 0.12), ['#5fe3ff', '#ff6fa5', '#ffd23d', '#8cff8a'][i % 4], [0, 6, 0], [0, 0, 0], 1, { pijar: 0.85, tepi: false }], [kubus(3.1, 1.2, 0.14), '#1a1f48', [0, 6, 0.02]]], x, 0, -hl - 9.1))
    for (const s of [-1, 1]) { R.taruh([[kubus(0.6, s > 0 ? 9 : 2.6, hl * 3), ['#262c58', '#343c74'], [0, s > 0 ? 4.5 : 1.3, 0]]], s * (hp + 7), 0, 0, 0, 1, null, 0); barisan(s * (hp + 2.6), -hl * 0.9, s * (hp + 2.6), hl * 0.9, -s * PI / 2, 1.1) } barisan(-hp * 0.8, hl + 1.6, hp * 0.8, hl + 1.6, PI, 1.8)
    for (const x of [-0.62, 0, 0.62]) titik.push({ p: [x * hp, 8.6, -hl - 1.2], w: '#dfe8ff', b: 4.2, kuat: 0.5 })
  } else if (no === 5) { // stadion
    luar(() => -0.05, (x, z) => { const d = luarP(x, z); return X.set(d < 9 ? (Math.floor(d / 1.4) % 2 ? '#a8503a' : '#b35a42') : '#2c3550') }, 140, 4)
    const tribun = (L, bar, hadap, x, z, warna) => { const b = [], c = Math.cos(hadap), s = Math.sin(hadap); for (let i = 0; i < bar; i++) { b.push([kubus(L, 0.62, 1.05), i % 2 ? warna[0] : warna[1], [0, 0.75 + i * 0.62, -i * 1.05]]); for (let d = -L / 2 + 0.5; d < L / 2 - 0.4; d += 0.74) if (q() < 0.8 && Math.abs(((d + L) % 11) - 5.5) > 0.6) { const lx = d, lz = -i * 1.05 + 0.1; orang.push([x + c * lx + s * lz, 1.06 + i * 0.62, z - s * lx + c * lz, hadap + q(-0.2, 0.2)]) } } b.push([kubus(L, 1.1, 0.25), '#dfe6f4', [0, 0.55, 0.7]], [kubus(L, bar * 0.62 + 5, 0.4), ['#2a3568', '#3c4a88'], [0, bar * 0.31 + 2.5, -bar * 1.05 - 0.2]], [kubus(L + 1, 0.25, bar * 1.05 + 2.4), ['#c8d2ea', '#eef2fb'], [0, bar * 0.62 + 5.2, -bar * 0.5 + 0.4], [0.1, 0, 0]]); for (let d = -L / 2 + 1; d <= L / 2; d += (L - 2) / 4) b.push([tabung(0.1, 0.1, 5, 6), '#aab6d4', [d, bar * 0.62 + 2.7, -bar * 1.05 + 1]]); R.taruh(b, x, 0, z, hadap, 1, null, 0) }
    tribun(hp * 2 + 6, rendah ? 7 : 9, 0, 0, -hl - 10.5, ['#d23c4a', '#e85a5a']); tribun(hl * 2 - 4, 6, -PI / 2, hp + 11, 0, ['#2f6fd0', '#4a8ae8'])
    for (let i = 0; i < 2; i++) R.taruh([[kubus(0.9, 0.5, hl * 1.5), i ? '#4a8ae8' : '#2f6fd0', [0, 0.25 + i * 0.5, 0]]], -hp - 10 - i * 0.9, 0, 0, 0, 1, null, 0), barisan(-hp - 10 - i * 0.9, -hl * 0.7, -hp - 10 - i * 0.9, hl * 0.7, PI / 2, 0.8, 0.5 + i * 0.5)
    for (const [x, z, r] of [[-hp - 7, -hl - 9, 0.7], [hp + 8, -hl - 9, -0.7]]) { R.taruh(lampu(19, 4), x, 0, z, r, 1, null, 0); R.taruh(lampu(20.2, 4), x, 0, z, r, 1, null, 0); titik.push({ p: [x, 20, z + 0.6], w: '#eaf1ff', b: 11, kuat: 0.55 }) }
    for (const x of [-1, 1]) { taruh([[kubus(6, 0.14, 1.5), '#e9f0fb', [0, 2.1, 0]], [kubus(6, 2, 0.1), ['#9fb4d8', '#c8d6f0'], [0, 1.05, -0.7]], [kubus(5.4, 0.42, 0.5), x < 0 ? '#d23c4a' : '#2f6fd0', [0, 0.3, 0]]], x * hp * 0.34, -hl - 5.4, 0, 1, 0, 1); barisan(x * hp * 0.34 - 2.3, -hl - 5.2, x * hp * 0.34 + 2.3, -hl - 5.2, 0, 0.9) }
    for (let i = 0; i < 90; i++) { const a2 = q(PI, 2 * PI), e = q(0.24, 1); titik.push({ p: [Math.cos(a2) * 185 * Math.cos(e), Math.sin(e) * 185, Math.sin(a2) * 185 * Math.cos(e)], w: '#cfe0ff', b: q(0.5, 1.1), kedip: 0.6 }) }
  } else if (no === 6) { // atap ruko
    const S = [hp + 8, hl + 8]; bentang(R, -S[0], S[0], -S[1], S[1], 22, 16, () => -0.06, (x, z) => X.set((Math.floor(x / 4) + Math.floor(z / 4)) % 2 ? '#a39a96' : '#aca39e'), (x, z, lx, lz) => Math.abs(x) + lx / 2 < hp + 2 && Math.abs(z) + lz / 2 < hl + 2)
    for (const z of [-1, 1]) R.taruh([[kubus(S[0] * 2, 1, 0.3), '#cfc4bc', [0, 0.44, 0]]], 0, 0, z * S[1], 0, 1, null, 0); for (const x of [-1, 1]) R.taruh([[kubus(0.3, 1, S[1] * 2), '#cfc4bc', [0, 0.44, 0]]], x * S[0], 0, 0, 0, 1, null, 0); R.taruh([[kubus(S[0] * 2 + 0.3, 26, S[1] * 2 + 0.3), ['#7a6a70', '#b8a49c'], [0, -13.1, 0]]], 0, 0, 0, 0, 1, null, 0)
    for (let i = 0; i < 34; i++) { const s = q(0, 2 * PI), d = q(0, 1), x = Math.cos(s) * (S[0] + 12 + d * 62), z = Math.sin(s) * (S[1] + 12 + d * 62), t2 = z > S[1] || x < -S[0] ? q(12, 20) : q(17, 44); R.taruh(gedung(q, pilih(q, ['#c8a89c', '#b898a8', '#9a8cb0', '#d8b8a0', '#a8b0c8']), t2, q(7, 13), q(7, 11), 0.45), x, -26, z, z > 0 ? PI : 0, 1, null, 0) }
    bentang(R, -130, 130, -130, 130, 20, 20, () => -26, () => X.set('#6a5a6a'))
    taruh(toren('#f07a13'), -hp * 0.75, -hl - 5.5, 0, 1.15, 0, 1); taruh(toren('#2f9fe0'), -hp * 0.75 + 2.4, -hl - 5.5, 0, 1.15, 0, 1); for (let i = 0; i < 3; i++) R.taruh([[kubus(1.1, 0.9, 0.7), '#e4e4e4', [0, 0.45, 0]], [tabung(0.32, 0.32, 0.06, 9), '#6a7080', [0, 0.47, 0.36], [PI / 2, 0, 0]]], hp * 0.2 + i * 1.5, 0, -hl - 5.6)
    { const x = hp * 0.66, b = [[tabung(0.04, 0.04, 2.2, 5), '#8a8f9c', [-2.6, 1.1, 0]], [tabung(0.04, 0.04, 2.2, 5), '#8a8f9c', [2.6, 1.1, 0]], [kubus(5.2, 0.025, 0.025), '#f4f4f4', [0, 2.1, 0]]]; ['#e8352c', '#f4f4f4', '#2f9fe0', '#ffd23d', '#8ad06a', '#ff8ab0'].forEach((w, i) => b.push([kubus(0.62, i % 2 ? 0.9 : 0.66, 0.03), w, [-2.1 + i * 0.84, 2.08 - (i % 2 ? 0.45 : 0.33), 0], [0, 0, 0], 1, { ke: [i, 0.08, 0, 0] }])); taruh(b, x, -hl - 5.4) }
    R.taruh([[kubus(4, 3, 3), ['#b09a94', '#c8b4aa'], [0, 1.5, 0]], [kubus(1, 2, 0.1), '#4a6a8a', [0, 1, 1.52]], [kubus(4.4, 0.25, 3.4), '#8a7a78', [0, 3.1, 0]]], -hp * 0.2, 0, -hl - 6); R.taruh([[tabung(0.04, 0.06, 6, 5), '#6a7080', [0, 3, 0]], [kubus(1.6, 0.05, 0.05), '#6a7080', [0, 5.6, 0]], [kubus(1.1, 0.05, 0.05), '#6a7080', [0, 5.1, 0]]], hp + 5, 0, -hl - 5)
    barisan(-hp * 0.95, -hl - 1.3, hp * 0.95, -hl - 1.3, 0, 0.75); barisan(-hp * 0.9, -hl - 2.1, hp * 0.9, -hl - 2.1, 0, 1); barisan(hp + 1.6, -hl * 0.9, hp + 1.6, hl * 0.9, -PI / 2, 1.1); barisan(-hp * 0.7, hl + 1.6, hp * 0.7, hl + 1.6, PI, 2); for (const s of [-1, 1]) jajar(-hp, hp, hp, (x) => R.taruh(lampu(6.4, 2, '#ffe6b8'), x, 0, s < 0 ? -hl - 0.6 : -hl - 0.6))
  } else { // kebun teh
    const tinggi = (x, z) => { const d = luarP(x, z); return -0.1 + halus(6, 60, d) * (z < 0 ? 19 : 2.4) * (0.65 + bercak(x * 0.035 + 5, z * 0.035) * 0.7) }
    luar(tinggi, (x, z) => X.set('#6a9a48').lerp(D.set('#4d8a3c'), bercak(x * 0.12, z * 0.12)))
    const teh = []; for (let d = 9; d < (rendah ? 36 : 48); d += 3.1) for (let x = -hp - 32; x < hp + 34; x += 4.9) { const z = -hl - d - Math.sin(x * 0.05) * 2, X2 = x + q(-0.3, 0.3); if (Math.abs(((x + 400) % 31) - 15) < 1.6) continue; teh.push([kubus(4.7, 1.05, 1.5), { w: '#2f7a34', atas: d % 2 > 1 ? '#7cc84a' : '#6fbe44' }, [X2, tinggi(X2, z) + 0.45, z], [0, -Math.cos(x * 0.05) * 0.1, 0]]) } R.taruh(teh, 0, 0, 0, 0, 1, null, 0)
    for (let i = 0; i < (rendah ? 12 : 22); i++) { const x = q(-hp - 40, hp + 40), z = -hl - q(26, 62); taruh(cemara(q), x, z, 0, q(1, 1.5), tinggi(x, z) - 0.3) } jajar(-hl - 3, hl, 6, (z) => { const x = E + q(4, 10); taruh(cemara(q), x, z, 0, 1, tinggi(x, z) - 0.2, 1.2) })
    R.taruh([bukit(60, 44, ['#7fae94', '#b8d4cc'], 2)], -46, 0, -150, 0, 1, null, 0); R.taruh([bukit(48, 34, ['#8ab89a', '#c4dcd2'], 7)], 48, 0, -146, 0, 1, null, 0)
    taruh(saung(), -hp * 0.5, -H - 3.4, 0.1, 1.05, 0, 2); taruh(warung('#1f9a4d', '#ffffff'), hp * 0.42, -H - 3, 0, 1.1, 0, 1.8); const pemetik = [[kerucut(0.5, 0.3, 8), '#e2c478', [0, 1.72, 0]], [kubus(0.5, 0.7, 0.4), '#d84a6a', [0, 1.1, 0]], [tabung(0.3, 0.24, 0.6, 7), '#b98a52', [0, 1.1, -0.35]]]; for (let i = 0; i < 6; i++) { const x = q(-hp, hp), z = -hl - 10.4 - (i % 3) * 3.1; R.taruh(pemetik, x, tinggi(x, z), z) }
    R.taruh([[tabung(0.05, 0.07, 5, 5), '#f4f4f4', [0, 2.5, 0]], [new THREE.CylinderGeometry(0.16, 0.34, 1.8, 8, 1).rotateZ(PI / 2).translate(-0.9, 0, 0), '#ff6a2a', [0, 4.9, 0], [0, 0, 0], 1, { ke: [1, 0.16, 0.05, 0] }]], hp * 0.05, 0, -tepiZ - 2.6); jajar(-hp, hp, 6.5, (x, i) => R.taruh(umbul(['#3fb55a', '#ffffff', '#ffd23d'][i % 3]), x + 3, 0, -tepiZ - 2.8))
    pinggirLapangan(0.75); barisan(-hp * 0.6, tepiZ + 1.5, hp * 0.6, tepiZ + 1.5, PI, 2)
  }

  // ---------- gambar ----------
  const mat = bahanLatar(jam), dekor = new THREE.Mesh(R.jadi({ normal: false, gerak: true }), mat); dekor.frustumCulled = false; grup.add(dekor)
  const putih = W(T.garis).multiply(new THREE.Color().copy(cahaya.langit).add(C.copy(cahaya.matahari).multiplyScalar(arah.y))), garis = new THREE.Mesh(garisLapangan(u, no === 4), new THREE.MeshBasicMaterial({ color: putih, transparent: true, opacity: no < 4 ? 0.86 : 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false })); garis.position.y = 0.006; garis.renderOrder = 0; grup.add(garis)
  { const p = [], w = [], n = 14; C.set(T.malam ? '#060a1c' : '#1c2a18'); for (const [x, z, r, r2, al] of bayang) for (let i = 0; i < n; i++) { const s1 = (i / n) * 2 * PI, s2 = ((i + 1) / n) * 2 * PI, t1 = (s, k2, v) => { p.push(x + Math.cos(s) * r * k2, 0, z + Math.sin(s) * r2 * k2); w.push(C.r, C.g, C.b, v) }; t1(0, 0, al); t1(s2, 0.55, al * 0.8); t1(s1, 0.55, al * 0.8); t1(s1, 0.55, al * 0.8); t1(s2, 0.55, al * 0.8); t1(s2, 1, 0); t1(s1, 0.55, al * 0.8); t1(s2, 1, 0); t1(s1, 1, 0) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w), 4)); const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); b.position.y = 0.012; b.renderOrder = 0; grup.add(b) }
  if (papan.length) {
    const p = [], uv = [], w = [], n = no === 4 || no === 6 ? 0.86 : 0.95; for (const [x, z, ry, i] of papan) { const c = Math.cos(ry), s = Math.sin(ry), y0 = dinding ? 0.25 : 0.06, L = 2.98, u0 = (i % 2) / 2 + 0.002, v0 = 1 - ((i >> 1) + 1) / 8 + 0.002; for (const [a2, b2] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const d = (a2 * 2 - 1) * L; p.push(x + c * d, y0 + b2 * n, z - s * d); uv.push(u0 + a2 * 0.496, v0 + b2 * 0.121) } D.copy(cahaya.langit).multiplyScalar(0.6).add(C.copy(cahaya.matahari).multiplyScalar(Math.max(0, arah.x * s + arah.z * c))); D.lerp(X.set('#fff'), 0.35); for (let k2 = 0; k2 < 6; k2++) w.push(D.r, D.g, D.b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w), 3)); const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: teksturIklan(), vertexColors: true, side: THREE.DoubleSide })); grup.add(b)
  }
  if (titik.length) { const m2 = cahayaTitik(jam, { value: new THREE.Vector2() }, titik, true); m2.userData.titik = true; grup.add(m2) }
  // genangan tidak ikut diputar: letaknya dipakai fisika
  let genangan = null
  if (no === 3) { const p = [], w = []; for (let i = 0; i < kubangan.length; i += 3) { const x = kubangan[i] * hp, z = kubangan[i + 1] * hl, r = kubangan[i + 2], n = 18, rr = (s) => r * (0.9 + 0.13 * Math.sin(s * 3 + i) + 0.07 * Math.sin(s * 5 + i * 2)); for (let j = 0; j < n; j++) { const a1 = (j / n) * 2 * PI, a2 = ((j + 1) / n) * 2 * PI, t1 = (s, f, v) => { p.push(x + Math.cos(s) * rr(s) * f, 0, z + Math.sin(s) * rr(s) * f); w.push(v) }; t1(0, 0, 1); t1(a2, 0.86, 1); t1(a1, 0.86, 1); t1(a1, 0.86, 1); t1(a2, 0.86, 1); t1(a2, 1.08, 0); t1(a1, 0.86, 1); t1(a2, 1.08, 0); t1(a1, 1.08, 0) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('isi', new THREE.BufferAttribute(new Float32Array(w), 1))
    genangan = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { jam, a: { value: W('#5c5340') }, b: { value: W('#c4d4e2') } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float isi; varying float i; varying vec3 q; void main() { i = isi; q = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }', fragmentShader: `uniform vec3 a, b; uniform float jam; varying float i; varying vec3 q; float r(vec2 c, float f) { vec2 g = floor(c), d = fract(c) - 0.5; float h = fract(sin(dot(g, vec2(12.9, 78.2))) * 43758.5); float t = fract(jam * 0.9 + h); return smoothstep(0.06, 0.0, abs(length(d) - t * 0.45)) * (1.0 - t); } void main() { vec3 v = normalize(cameraPosition - q); float f = pow(1.0 - v.y, 2.0); vec3 w = mix(a, b, 0.08 + f * 0.75) + (r(q.xz * 1.4, 0.0) + r(q.xz * 1.1 + 5.0, 0.0)) * 0.16; gl_FragColor = vec4(w, smoothstep(0.0, 0.5, i) * 0.78);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` })); genangan.position.y = 0.014; genangan.renderOrder = 0 }
  return { no, T, grup, arah, cahaya, jauh, orang, pagar, genangan, segitiga: R.n / 3, skala(k2) { for (const o of grup.children) if (o.userData.titik) o.material.uniforms.skala.value = k2 }, buang() { grup.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose() } }); genangan?.geometry.dispose(); genangan?.material.dispose(); pagar?.dispose() } }
}

/** hujan: garis-garis jatuh yang dibungkus di sekitar kamera, semuanya dihitung GPU */
export function buatHujan(n, jam) {
  const p = [], e = [], q = acakan(99); for (let i = 0; i < n; i++) { const a = [q(), q(), q()]; p.push(...a, ...a); e.push(0, 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('ujung', new THREE.BufferAttribute(new Float32Array(e), 1))
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: { jam, pusat: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, vertexShader: 'attribute float ujung; uniform float jam; uniform vec3 pusat; varying float a; void main() { vec3 s = vec3(44.0, 17.0, 34.0), p = position * s; p.y -= jam * 21.0; p = mod(p - pusat, s) + pusat - s * vec3(0.5, 0.0, 0.5); p.y = mod(p.y, 17.0); p.xy += vec2(0.05, 0.62) * ujung; a = ujung * 0.34; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(0.84, 0.92, 1.0, a); }' })); m.frustumCulled = false; m.renderOrder = 5; return m
}
