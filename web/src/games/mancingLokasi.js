// Delapan lokasi Mancing Mania: tanah, air, langit, awan, dan hiasan. Bentuk daratnya dari mancing.json (dipakai juga oleh server).
// Cahaya dan bayangan dihitung sekali saat dirakit, jadi satu lokasi cukup beberapa kali gambar. Letak acaknya tetap (berbenih).
import * as THREE from 'three'
import { D, keDarat, keDermaga } from './mancingTarung.js'
import { Rakit, acakan, cahayaTitik, cincin, ico, kerucut, kubus, kusut, lempeng, tabung } from './serudukRupa.js'

const PI = Math.PI, jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), halus = (x) => { x = jepit(x); return x * x * (3 - 2 * x) }
const W = (w, k = 1) => new THREE.Color(w).multiplyScalar(k), bola = (r, d = 1) => ico(r, d), dua = (f) => [...f(-1), ...f(1)], keliling = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i)).flat()
const derau = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
const petak = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = halus(x - i), v = halus(z - j), a = derau(i, j), b = derau(i + 1, j), c = derau(i, j + 1), d = derau(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }

/**
 * langit: [atas, tengah, kaki langit]; sinar: [arah, warna, kuat]; hemi: [langit, tanah, kuat]; kabut: [dari, sampai, pekat]
 * air: dangkal, tengah, dalam, buih, kilau, tinggi ombak, laju, alir, cermin (pantulan langit); luar: dikelilingi daratan
 */
export const TEMA = [
  { nama: 'danau', langit: ['#3f8fe0', '#8fd0f4', '#e6f4ea'], sinar: [[-0.5, 0.75, 0.45], '#fff0cc', 2.5], hemi: ['#cfe8ff', '#7a9a5a', 1.25], kabut: [70, 210, 0.85], air: { dangkal: '#5fd0c0', tengah: '#2f9fc0', dalam: '#1c6aa4', buih: '#f4fffa', kilau: '#ffffff', tinggi: 0.09, laju: 0.9, cermin: 0.34 }, tanah: ['#e0cc94', '#7cc456', '#5fae48', '#9a8a68'], kayu: ['#b98850', '#8f6436'], luar: 1 },
  { nama: 'sungai', langit: ['#3a9ac8', '#a4dcd4', '#e0f0cc'], sinar: [[0.45, 0.8, 0.35], '#fff2c0', 2.3], hemi: ['#d0f0e0', '#4a7a3a', 1.15], kabut: [45, 170, 0.9], air: { dangkal: '#7ccfae', tengah: '#3aa594', dalam: '#1f7580', buih: '#f2fff4', kilau: '#f4ffe8', tinggi: 0.08, laju: 1.3, alir: [0, 2.2], cermin: 0.22 }, tanah: ['#b89a68', '#4f9a3c', '#3a8234', '#7c6a4c'], kayu: ['#a87440', '#7a5028'], luar: 1 },
  { nama: 'pantai', langit: ['#1f86e8', '#6fd0ff', '#dcf6f6'], sinar: [[0.4, 0.85, 0.35], '#fff4d4', 2.7], hemi: ['#d8f2ff', '#d8c088', 1.3], kabut: [90, 260, 0.9], air: { dangkal: '#6ff0dc', tengah: '#22bcd8', dalam: '#1276c0', buih: '#ffffff', kilau: '#ffffff', tinggi: 0.14, laju: 1.1, cermin: 0.24 }, tanah: ['#f8e4b0', '#f0d89a', '#8cc85a', '#c8a878'], kayu: ['#d0a060', '#a07440'] },
  { nama: 'rawa', langit: ['#2f4f74', '#6a9a98', '#b8d0ac'], sinar: [[-0.4, 0.7, 0.4], '#e0f4cc', 2.1], hemi: ['#c8e4dc', '#6a7a50', 1.6], kabut: [20, 105, 0.9], air: { dangkal: '#7c9a68', tengah: '#4a7460', dalam: '#2a4f50', buih: '#c4d8ac', kilau: '#e8f4c8', tinggi: 0.04, laju: 0.6, cermin: 0.34 }, tanah: ['#8a8254', '#74a048', '#5c8a40', '#6a5a44'], kayu: ['#a89070', '#7a6650'], luar: 1 },
  { nama: 'laut', langit: ['#3a4f9a', '#ff9a6a', '#ffe0a0'], sinar: [[-0.75, 0.3, -0.58], '#ffb46a', 2.6], hemi: ['#ffc8b0', '#4a5a8a', 1.15], kabut: [80, 260, 0.9], air: { dangkal: '#5fb8c0', tengah: '#2f6fa8', dalam: '#1c3f80', buih: '#fff0dc', kilau: '#ffd08a', tinggi: 0.24, laju: 1.2, cermin: 0.38 }, tanah: ['#d8c098', '#8aa860', '#749650', '#8a7a78'], kayu: ['#b08458', '#7c5838'] },
  { nama: 'kutub', langit: ['#16204a', '#3f78a8', '#bfe4ec'], sinar: [[0.5, 0.5, -0.6], '#e0ecff', 1.9], hemi: ['#c0dcff', '#8aa8d0', 1.35], kabut: [60, 200, 0.9], air: { dangkal: '#8fe0ec', tengah: '#3a8fbc', dalam: '#1f5590', buih: '#ffffff', kilau: '#d8fff0', tinggi: 0.08, laju: 0.7, cermin: 0.4 }, tanah: ['#dcecf8', '#f4faff', '#e4f0fc', '#8fb0d0'], kayu: ['#a88a70', '#dfeaf4'], luar: 1, aurora: 1, bintang: 0.6 },
  { nama: 'palung', langit: ['#0c0a2c', '#2a1f66', '#5a4aa8'], sinar: [[-0.3, 0.8, 0.5], '#b8b0ff', 1.6], hemi: ['#9a90f0', '#3a5a9a', 1.35], kabut: [50, 190, 0.9], air: { dangkal: '#3fd8e0', tengah: '#2a5ac0', dalam: '#1a1c70', buih: '#a0fff4', kilau: '#8ffff0', tinggi: 0.12, laju: 0.8, cermin: 0.3, nyala: 1 }, tanah: ['#6a5a9a', '#4a3f88', '#5a4a9c', '#3a2f68'], kayu: ['#8a7ac8', '#5f4f9c'], bintang: 1 },
  { nama: 'kawah', langit: ['#3a1c3c', '#b04a3a', '#ffb070'], sinar: [[0.55, 0.5, -0.5], '#ffb070', 2.3], hemi: ['#ffd8c0', '#8a6a50', 1.55], kabut: [55, 190, 0.9], air: { dangkal: '#5fc8a0', tengah: '#2f8c8a', dalam: '#1c5264', buih: '#ffe8c0', kilau: '#ffc078', tinggi: 0.1, laju: 0.9, cermin: 0.4 }, tanah: ['#8a6a50', '#84a446', '#6a8c3c', '#6a4a44'], kayu: ['#e0d0ac', '#a89070'], luar: 1 },
]

const LENGKUNG = { 1: 1 } // jembatan gantung Sungai Rimba: [lokasi] nomor dermaga
export const TINGGI_DEK = 0.62
/** jarak ke tepi air yang terlihat (negatif = darat); danau dan kawah dikelilingi daratan di luar batas jelajah */
const keTepi = (l, t, x, z) => Math.min(keDarat(l, x, z), t.luar ? l.R + 7 - Math.hypot(x, z) : 999)
/** tinggi tanah */
export function tinggiTanah(lok, x, z) {
  const l = D.lokasi[lok], t = TEMA[lok], e = -keTepi(l, t, x, z); if (e <= 0) return Math.max(-1.4, e * 0.5) + 0.06
  return 0.06 + 0.5 * halus(e / 2.6) + Math.max(0, e - 8) * (0.16 + 0.2 * petak(x * 0.09 + 5, z * 0.09)) + (petak(x * 0.4, z * 0.4) - 0.5) * 0.22 * halus((e - 1.5) / 3)
}
const tDermaga = ([a, b, c, d], x, z) => { const dx = c - a, dz = d - b, q = dx * dx + dz * dz; return q ? jepit(((x - a) * dx + (z - b) * dz) / q) : 0 }
const tinggiDek = (lok, i, t) => TINGGI_DEK + (LENGKUNG[lok] === i ? Math.sin(t * PI) * 2.7 : 0)
/** tinggi pijakan: dermaga kalau ada, kalau tidak tanahnya */
export function pijakan(lok, x, z) {
  const l = D.lokasi[lok]; let y = tinggiTanah(lok, x, z)
  l.dermaga.forEach((c, i) => { const t = tDermaga(c, x, z), j = Math.hypot(x - c[0] - t * (c[2] - c[0]), z - c[1] - t * (c[3] - c[1])) - c[4]; if (j < 0.12) y = Math.max(y, tinggiDek(lok, i, t)) })
  return y
}
/** gelombang air, sama dengan hitungan di GPU */
export const ombak = (lok, x, z, jam) => { const a = TEMA[lok].air, s = jam * a.laju; x -= (a.alir?.[0] ?? 0) * jam; z -= (a.alir?.[1] ?? 0) * jam; return (Math.sin(x * 0.35 + s) * 0.5 + Math.sin(z * 0.45 - s * 0.8 + x * 0.15) * 0.5) * a.tinggi }

// ---------- hiasan (kaki di y = 0) ----------
const tajuk = (r, w, x, y, z, i = 0, s = [1, 0.85, 1]) => [kusut(bola(r, 1), r * 0.12, i), w, [x, y, z], [0, i, 0], s, { ke: [i, 0.03, 0, 0] }]
const PO = {
  rindang: (a, w = ['#3f9a3c', '#8fdc58'], s = 1) => [[tabung(0.16 * s, 0.3 * s, 2.2 * s, 6), '#7a5230', [0, 1.1 * s, 0]], tajuk(1.35 * s, w, 0, 3 * s, 0, a(0, 9)), tajuk(0.95 * s, w, 0.95 * s, 2.5 * s, 0.3 * s, a(0, 9)), tajuk(0.9 * s, w, -0.8 * s, 2.6 * s, -0.4 * s, a(0, 9)), ...(a() < 0.5 ? [tajuk(0.75 * s, w, 0.1, 3.8 * s, 0.2, a(0, 9))] : [])],
  rimba: (a) => { const h = a(5, 8), w = [['#1f6a34', '#4fae48'], ['#2a7a3a', '#74c44c'], ['#1f5f40', '#3f9a5c']][Math.floor(a(0, 2.99))]; return [[tabung(0.24, 0.5, h, 7), '#6a4a30', [0, h / 2, 0]], ...keliling(4, (q) => [[lempeng([[0, 0], [0.9, 0], [0, 1.3]], 0.14), '#5f4028', [0, 0, 0], [0, q, 0]]]), tajuk(2, w, 0, h + 0.5, 0, a(0, 9), [1.1, 0.6, 1.1]), tajuk(1.5, w, 1.4, h - 0.5, 0.4, a(0, 9), [1, 0.55, 1]), tajuk(1.4, w, -1.2, h - 0.2, -0.7, a(0, 9), [1, 0.55, 1]), ...Array.from({ length: 2 }, (_, i) => [tabung(0.03, 0.03, h * 0.55, 4), '#4f8a3a', [1 - i * 2.1, h * 0.66, 0.5], [0, 0, 0], 1, { ke: [i * 2, 0.12, 0, 0] }])] },
  palem: (a, w = ['#3f9a3a', '#a4dc50']) => { const h = a(3.6, 5.4), c = a(-0.24, 0.24), n = 5, q = []; let x = 0, y = 0, m = c; for (let i = 0; i < n; i++) { const s = h / n; q.push([tabung(0.13 - i * 0.008, 0.16 - i * 0.008, s * 1.06, 6), i % 2 ? '#a07a4c' : '#8a6438', [x + Math.sin(m) * s * 0.5, y + Math.cos(m) * s * 0.5, 0], [0, 0, -m]]); x += Math.sin(m) * s; y += Math.cos(m) * s; m *= 1.25 }
    return [...q, ...keliling(7, (b, i) => [[lempeng([[0, 0], [0.5, 0.26], [1.5, 0.05], [2, -0.55], [1.2, -0.28], [0.4, -0.12]], 0.16), w, [x, y, 0], [0, b + i * 0.2, 0], 1, { ke: [b, 0.05, 0.02, 0] }]]), ...keliling(3, (b) => [[bola(0.15, 0), '#7a4f2a', [x + Math.cos(b) * 0.2, y - 0.16, Math.sin(b) * 0.2]]])] },
  pisang: (a) => [[tabung(0.11, 0.16, 1.5, 6), '#9ab05a', [0, 0.75, 0]], ...keliling(6, (b) => [[lempeng([[0, 0], [0.45, 0.32], [1.15, 0.3], [1.6, -0.1], [1, -0.16], [0.4, -0.08]], 0.05), ['#4fa83c', '#9fdc54'], [0, 1.45, 0], [0.3, b + a(0, 0.4), 0], 1, { ke: [b, 0.05, 0, 0] }]])],
  pinus: (a, salju = 1) => { const s = a(0.8, 1.35); return [[tabung(0.13 * s, 0.2 * s, 0.9 * s, 6), '#6a4a34', [0, 0.45 * s, 0]], ...[0, 1, 2].map((i) => [kusut(kerucut((1.25 - i * 0.3) * s, (1.5 - i * 0.14) * s, 7), 0.05, i), salju ? { w: '#2f6f6a', atas: '#f4fbff', n: 0.42 } : ['#1f6a4a', '#4fa864'], [0, (1.4 + i * 0.82) * s, 0], [0, i, 0]])] },
  mati: (a) => { const s = a(0.8, 1.3); return [[tabung(0.1 * s, 0.28 * s, 3.4 * s, 6), '#5f5246', [0, 1.7 * s, 0], [0, 0, 0.06]], ...Array.from({ length: 5 }, (_, i) => [tabung(0.02, 0.07 * s, 1.3 * s, 4), '#5f5246', [Math.sin(i * 2.4) * 0.5 * s, (1.8 + i * 0.36) * s, Math.cos(i * 2.4) * 0.5 * s], [Math.cos(i * 2.4) * 0.9, 0, -Math.sin(i * 2.4) * 0.9]]), ...Array.from({ length: 3 }, (_, i) => [lempeng([[-0.14, 0], [0.14, 0], [0.04, -0.9]], 0.03), '#7c9a5c', [Math.sin(i * 2.4) * 0.8 * s, (2.1 + i * 0.36) * s, Math.cos(i * 2.4) * 0.8 * s], [0, i, 0], 1, { ke: [i, 0.07, 0, 0] }])] },
  bakau: (a) => { const s = a(0.85, 1.25); return [...keliling(6, (b) => [[tabung(0.045, 0.06, 1.7 * s, 4), '#6a5440', [Math.sin(b) * 0.55 * s, 0.55 * s, Math.cos(b) * 0.55 * s], [-Math.cos(b) * 0.7, 0, Math.sin(b) * 0.7]]]), [tabung(0.13 * s, 0.17 * s, 1.5 * s, 6), '#6a5440', [0, 1.7 * s, 0]], tajuk(1.15 * s, ['#3a6a34', '#7ca84c'], 0, 2.8 * s, 0, a(0, 9), [1.25, 0.62, 1.25]), tajuk(0.8 * s, ['#3a6a34', '#8ab854'], 0.9 * s, 2.4 * s, 0.3, a(0, 9), [1.1, 0.6, 1.1])] },
  sikas: (a) => { const h = a(1, 2.6); return [...Array.from({ length: 4 }, (_, i) => [tabung(0.2, 0.28, h / 4 * 1.05, 6), i % 2 ? '#7c5c3c' : '#5f4430', [0, (i + 0.5) * h / 4, 0]]), ...keliling(9, (b, i) => [[lempeng([[0, 0], [0.5, 0.42], [1.3, 0.4], [1.9, -0.2], [1.1, 0.14], [0.4, 0.05]], 0.13), ['#3a7a34', '#9ac84a'], [0, h, 0], [0, b + i * 0.13, 0], 1, { ke: [b, 0.04, 0, 0] }]]), [bola(0.24, 0), '#e0803a', [0, h + 0.14, 0]]] },
}
const batu = (a, w = ['#7c828c', '#b4bac0'], s = 1) => [[kusut(bola(0.6 * s, 1), 0.13 * s, a(0, 9)), w, [0, 0.16 * s, 0], [0, a(0, 6), 0], [a(0.9, 1.4), a(0.6, 0.95), a(0.8, 1.2)]], ...(a() < 0.6 ? [[kusut(bola(0.32 * s, 0), 0.06 * s, a(0, 9)), w, [0.7 * s, 0.05, 0.2 * s], [0, a(0, 6), 0]]] : [])]
const semak = (a, w = ['#3f9440', '#84cc50'], bunga = null) => [tajuk(0.5, w, 0, 0.3, 0, a(0, 9), [1.2, 0.8, 1]), tajuk(0.36, w, 0.45, 0.22, 0.16, a(0, 9)), ...(bunga ? Array.from({ length: 5 }, () => [bola(0.07, 0), bunga, [a(-0.5, 0.6), a(0.45, 0.68), a(-0.35, 0.45)]]) : [])]
const rumput = (a, w = ['#4fa03c', '#a0dc5c']) => Array.from({ length: 4 }, (_, i) => [lempeng([[-0.05, 0], [0.05, 0], [a(-0.1, 0.1), a(0.3, 0.6)]], 0.02), w, [a(-0.22, 0.22), 0, a(-0.22, 0.22)], [0, a(0, 3), 0], 1, { ke: [i, 0.03, 0, 0] }])
const pakis = (a, w = ['#2f8a3c', '#84d054']) => keliling(6, (b, i) => [[lempeng([[0, 0], [0.32, 0.34], [0.8, 0.3], [1.05, 0], [0.7, 0.14], [0.3, 0.1]], 0.1), w, [0, 0, 0], [0, b + a(0, 0.5), 0], a(0.8, 1.15), { ke: [b, 0.03, 0, 0] }]])
const buluh = (a) => Array.from({ length: 6 }, (_, i) => { const h = a(1, 1.9), x = a(-0.5, 0.5), z = a(-0.4, 0.4); return [[tabung(0.018, 0.028, h, 4), '#8aa84c', [x, h / 2 - 0.2, z], [0, 0, 0], 1, { ke: [i, 0.05, 0, 0] }], ...(i % 2 ? [[tabung(0.05, 0.05, 0.26, 5), '#7a4a28', [x, h - 0.22, z], [0, 0, 0], 1, { ke: [i, 0.05, 0, 0] }]] : [])] }).flat()
const teratai = (a) => Array.from({ length: 4 }, (_, i) => { const x = a(-1.1, 1.1), z = a(-1.1, 1.1), r = a(0.26, 0.48); return [[new THREE.CylinderGeometry(r, r, 0.03, 9, 1, false, a(0, 6), 5.6), ['#3f8f46', '#7cc858'], [x, 0.11, z], [0, 0, 0], 1, { ke: [i + x, 0, 0.03, 0] }], ...(i === 0 ? keliling(6, (b) => [[kerucut(0.06, 0.24, 4), ['#ff8ac0', '#ffe0f0'], [x + Math.sin(b) * 0.09, 0.24, z + Math.cos(b) * 0.09], [Math.cos(b) * 0.5, 0, -Math.sin(b) * 0.5], 1, { ke: [i + x, 0, 0.03, 0] }]]) : [])] }).flat()
const lentera = (w = '#ffd070', kayu = '#7a5430', t = 1.7) => [[tabung(0.05, 0.07, t, 5), kayu, [0, t / 2, 0]], [kubus(0.5, 0.05, 0.06), kayu, [0.2, t - 0.06, 0]], [tabung(0.1, 0.1, 0.24, 6), w, [0.38, t - 0.28, 0], [0, 0, 0], 1, { pijar: 1.7, ke: [0, 0.02, 0, 0.08] }], [kerucut(0.14, 0.12, 6), kayu, [0.38, t - 0.11, 0]]]
const atapRumbai = (r, h, y, w = ['#b08040', '#e0b868'], n = 8) => [[kerucut(r, h, n), w, [0, y + h / 2, 0]], [kerucut(r * 1.1, h * 0.35, n), w, [0, y + h * 0.1, 0]]]
const tembok = (w, h, d, c, y = 0) => [kubus(w, h, d), c, [0, y + h / 2, 0]]
const GEDUNG = {
  joglo: () => [tembok(5.4, 0.35, 4.4, '#b0a898'), tembok(4, 2, 3, ['#e8c890', '#f8e4b8'], 0.35), ...dua((s) => dua((q) => [[tabung(0.1, 0.1, 2.2, 6), '#7a4a26', [s * 2.45, 1.4, q * 1.95]]])), [new THREE.CylinderGeometry(1.5, 4.3, 1, 4, 1), ['#a84428', '#e87848'], [0, 2.95, 0], [0, PI / 4, 0], [1, 1, 0.82]], [new THREE.CylinderGeometry(0.5, 1.5, 1.25, 4, 1), ['#b84c2c', '#f08c54'], [0, 4.05, 0], [0, PI / 4, 0], [1.5, 1, 0.75]], [kubus(0.9, 1.5, 0.08), '#7a4a26', [0, 1.1, 1.5]], ...dua((s) => [[kubus(0.7, 0.7, 0.08), '#ffe09a', [s * 1.25, 1.45, 1.5], [0, 0, 0], 1, { pijar: 1.05 }]])],
  warung: () => [tembok(3.4, 0.25, 2.6, '#a07444'), ...dua((s) => dua((q) => [[tabung(0.07, 0.07, 2.3, 5), '#8a5c30', [s * 1.55, 1.4, q * 1.15]]])), tembok(2.9, 0.95, 0.3, ['#e8594a', '#ff8a6a'], 0.25), [kubus(3.2, 0.1, 0.6), '#ffe8c0', [0, 1.24, 0.1]], ...atapRumbai(2.7, 1.3, 2.45), ...[-1, -0.4, 0.3, 0.9].map((x, i) => [i % 2 ? bola(0.13, 0) : tabung(0.07, 0.09, 0.28, 6), ['#ffc928', '#35cf6c', '#ff8a2b', '#4fc8ff'][i], [x, 1.42, 0.1]]), ...Array.from({ length: 7 }, (_, i) => [lempeng([[-0.16, 0], [0.16, 0], [0, -0.3]], 0.02), ['#ff4f5e', '#ffc928', '#2f9bff', '#35cf6c'][i % 4], [-1.5 + i * 0.5, 2.4, 1.3], [0, 0, 0], 1, { ke: [i, 0.03, 0, 0] }])],
  panggung: () => [...dua((s) => dua((q) => [[tabung(0.09, 0.12, 2.6, 5), '#5f4c38', [s * 1.5, 0.9, q * 1.2]]])), tembok(3.8, 0.16, 3.2, '#7a6248', 1.3), tembok(2.7, 1.7, 2.1, ['#7a6248', '#9a7c58'], 1.46), ...atapRumbai(2.7, 1.5, 3, ['#6a6a3c', '#9c9c58'], 6), [kubus(0.6, 0.55, 0.06), '#ffcf6a', [0.65, 2.3, 1.06], [0, 0, 0], 1, { pijar: 1.5 }], [kubus(0.6, 1.1, 0.06), '#4a3a2a', [-0.5, 2, 1.06]], ...Array.from({ length: 4 }, (_, i) => [kubus(0.8, 0.07, 0.2), '#7a6248', [-0.5, 0.3 + i * 0.3, 2.6 - i * 0.28]])],
  mercusuar: () => [[tabung(2, 2.4, 0.9, 9), ['#8a8080', '#b0a49c'], [0, 0.45, 0]], ...[0, 1, 2, 3, 4].map((i) => [tabung(1.42 - i * 0.16, 1.58 - i * 0.16, 1.7, 10), i % 2 ? '#e8432f' : '#fff6ea', [0, 1.7 + i * 1.7, 0]]), [tabung(1.15, 1.15, 0.16, 10), '#3a3a4a', [0, 9.45, 0]], [tabung(0.55, 0.55, 1.1, 8), '#fff0a0', [0, 10.05, 0], [0, 0, 0], 1, { pijar: 2.2, ke: [0, 0, 0, 0.14] }], ...keliling(6, (b) => [[tabung(0.04, 0.04, 1.1, 4), '#3a3a4a', [Math.sin(b) * 0.72, 10.05, Math.cos(b) * 0.72]], [tabung(0.03, 0.03, 0.5, 4), '#3a3a4a', [Math.sin(b) * 1.08, 9.75, Math.cos(b) * 1.08]]]), [kerucut(0.95, 0.9, 9), '#e8432f', [0, 11.05, 0]], [kubus(0.8, 1.4, 0.2), '#5a3420', [0, 1.5, 1.52]], ...[0, 1, 2].map((i) => [kubus(0.34, 0.44, 0.1), '#ffe09a', [0, 3.7 + i * 1.9, 1.34 - i * 0.18], [0, 0, 0], 1, { pijar: 1.5 }])],
  pondokLaut: () => [tembok(3.4, 2, 2.6, ['#4f8ab0', '#7ab4d0']), [lempeng([[-2.1, 0], [2.1, 0], [0, 1.4]], 3), '#e8f0f4', [0, 2, 0]], [kubus(0.8, 1.4, 0.08), '#fff6ea', [-0.7, 0.7, 1.32]], [kubus(0.8, 0.7, 0.08), '#ffe09a', [0.75, 1.2, 1.32], [0, 0, 0], 1, { pijar: 1.3 }]],
  iglo: () => [[new THREE.SphereGeometry(1.9, 10, 5, 0, 2 * PI, 0, PI / 2), { w: '#cfe4f8', atas: '#ffffff', n: 0.5 }, [0, -0.05, 0]], [cincin(0.72, 0.28, 5, 9, PI), '#e8f4ff', [0, 0, 1.95]], [cincin(0.72, 0.28, 5, 9, PI), '#dceafa', [0, 0, 1.6]], [new THREE.CircleGeometry(0.66, 8, 0, PI), '#ffb85a', [0, 0, 1.97], [0, 0, 0], 1, { pijar: 1 }]],
}
const penguin = () => [[bola(0.26, 1), '#1c2436', [0, 0.36, 0], [0, 0, 0], [0.9, 1.35, 0.85]], [bola(0.22, 1), '#ffffff', [0, 0.33, 0.07], [0, 0, 0], [0.85, 1.3, 0.8]], [bola(0.17, 1), '#1c2436', [0, 0.76, 0]], [kerucut(0.05, 0.14, 4), '#ffa52e', [0, 0.74, 0.19], [PI / 2, 0, 0]], ...dua((s) => [[bola(0.03, 0), '#ffffff', [s * 0.07, 0.8, 0.14]], [lempeng([[0, 0], [0.1, -0.3], [-0.03, -0.3]], 0.05), '#1c2436', [s * 0.23, 0.56, 0], [0, 0, s * 0.35]], [bola(0.08, 0), '#ffa52e', [s * 0.1, 0.03, 0.08], [0, 0, 0], [1, 0.4, 1.4]]])]
const gunungEs = (a, s = 1) => [[kusut(kerucut(1.6 * s, 3.4 * s, 6), 0.3 * s, a(0, 9)), ['#7cc0e4', '#f8feff'], [0, 1.2 * s, 0], [0, a(0, 6), 0]], [kusut(kerucut(1 * s, 2 * s, 5), 0.2 * s, a(0, 9)), ['#8fd0ec', '#ffffff'], [1.2 * s, 0.6 * s, 0.4 * s], [0, a(0, 6), 0.1]]]
const kristal = (a, w = '#8ff0ff', s = 1) => Array.from({ length: 4 }, (_, i) => { const h = a(0.8, 2) * s; return [new THREE.CylinderGeometry(0.02, 0.2 * s, h, 5), [w, '#ffffff'], [a(-0.45, 0.45) * s, h * 0.42, a(-0.45, 0.45) * s], [a(-0.4, 0.4), i, a(-0.4, 0.4)], 1, { pijar: 1.05, ke: [i * 2, 0, 0, 0.16] }] })
const jamurNyala = (a, w = '#6ff0d0') => Array.from({ length: 3 }, (_, i) => { const h = a(0.5, 1.5), x = a(-0.6, 0.6), z = a(-0.5, 0.5); return [[tabung(0.07, 0.11, h, 5), '#cfc4f0', [x, h / 2, z]], [new THREE.SphereGeometry(a(0.28, 0.5), 8, 3, 0, 2 * PI, 0, PI / 2), [w, '#ffffff'], [x, h - 0.05, z], [0, 0, 0], [1, 0.8, 1], { pijar: 1.05, ke: [i + x, 0, 0, 0.12] }]] }).flat()
const reruntuhan = (a) => { const h = a(1.6, 4); return [[tabung(0.5, 0.55, 0.3, 8), '#8a7cc0', [0, 0.15, 0]], ...Array.from({ length: Math.ceil(h / 0.8) }, (_, i) => [tabung(0.36, 0.38, 0.76, 8), i % 2 ? '#9a8cd0' : '#8478ba', [a(-0.05, 0.05), 0.68 + i * 0.8, a(-0.05, 0.05)], [0, a(0, 1), 0]]), [cincin(0.39, 0.035, 4, 8), '#6ffff0', [0, 1.1, 0], [PI / 2, 0, 0], 1, { pijar: 1.5, ke: [0, 0, 0, 0.2] }]] }
const rusuk = (n = 6) => [...Array.from({ length: n }, (_, i) => dua((s) => [[cincin(1.5 - Math.abs(i - n / 2 + 0.5) * 0.14, 0.1, 5, 7, PI * 0.72), ['#d0bc94', '#fff4dc'], [s * 0.25, 0.1, i * 0.9], [0, s > 0 ? 0 : PI, 0.25]]])).flat(), [tabung(0.16, 0.16, n * 0.95, 6), '#e8d8b4', [0, 1.72, n * 0.42], [PI / 2, 0, 0]]]
const tengkorak = () => [[kusut(bola(0.8, 1), 0.06), ['#d0bc94', '#fff4dc'], [0, 0.9, 0], [0, 0, 0], [0.9, 0.8, 1.2]], [kubus(0.8, 0.45, 1.4), ['#d0bc94', '#f4e4c4'], [0, 0.6, 1.2], [0.1, 0, 0]], [kubus(0.7, 0.2, 1.5), '#d8c49c', [0, 0.16, 1.1], [-0.06, 0, 0]], ...dua((s) => [[bola(0.24, 1), '#3a2a28', [s * 0.56, 1.05, 0.34], [0, 0, 0], [0.5, 1, 1]], ...[0, 1, 2, 3].map((i) => [kerucut(0.06, 0.24, 4), '#fffaf0', [s * 0.34, 0.34, 0.8 + i * 0.32], [PI, 0, 0]])])]
const gunungApi = (r, h, lava = 1, w = ['#3a2830', '#7a4a44']) => [[kusut(new THREE.CylinderGeometry(r * 0.2, r, h, 11, 4), r * 0.045, 3), w, [0, h / 2 - 1, 0]], ...(lava ? [[tabung(r * 0.17, r * 0.17, 0.5, 9), '#ffb03a', [0, h - 1.1, 0], [0, 0, 0], 1, { pijar: 2, ke: [0, 0, 0, 0.1] }], ...[0.2, 1.3, -0.9].map((b, i) => [lempeng([[-r * 0.05, 0], [r * 0.04, 0], [r * 0.08, -h * 0.34], [r * 0.02, -h * 0.5], [r * 0.07, -h * 0.72], [-r * 0.03, -h * 0.74], [-r * 0.06, -h * 0.4]], 0.5), ['#ff4a1a', '#ffc04a'], [Math.sin(b) * r * 0.21, h - 0.9, Math.cos(b) * r * 0.21], [-Math.atan2(r * 0.8, h) * 1, b, 0, 'YXZ'], [1, 1.02, 1], { pijar: 1.6, ke: [i, 0, 0, 0.12] }])] : [])]
const payung = (w, w2) => [[tabung(0.04, 0.05, 2.3, 5), '#f4ead8', [0, 1.1, 0], [0, 0, 0.1]], ...keliling(8, (b, i) => [[new THREE.ConeGeometry(1.35, 0.55, 1, 1, true, b, PI / 4), i % 2 ? w : w2, [-0.2, 2.3, 0], [0, 0, 0.1]]])]
const kursi = (w) => [[kubus(0.6, 0.07, 1.1), w, [0, 0.34, 0]], [kubus(0.6, 0.07, 0.8), w, [0, 0.6, -0.78], [0.85, 0, 0]], ...dua((s) => [[kubus(0.06, 0.34, 1), '#fff6ea', [s * 0.27, 0.17, 0]]])]
const karang = (a) => { const w = ['#ff7a8a', '#ffb04f', '#c07aff', '#ff8ac8'][Math.floor(a(0, 3.99))]; return [...batu(a, ['#a08a78', '#d8c0a0'], 1.1), ...Array.from({ length: 5 }, (_, i) => [tabung(0.06, 0.09, a(0.5, 0.95), 5), w, [Math.sin(i * 1.3) * 0.5, 0.6, Math.cos(i * 1.3) * 0.45], [Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4]])] }
const sawah = (a) => [[kubus(4.6, 0.18, 3.4), '#8a6a40', [0, 0.05, 0]], [kubus(4.2, 0.18, 3), '#8fd0d8', [0, 0.09, 0]], ...Array.from({ length: 30 }, (_, i) => [lempeng([[-0.16, 0], [0.16, 0], [0.1, 0.42], [0, 0.5], [-0.1, 0.42]], 0.05), ['#5fb040', '#c8e860'], [-1.8 + (i % 6) * 0.72, 0.16, -1.2 + Math.floor(i / 6) * 0.6], [0, a(-0.4, 0.4), 0], 1, { ke: [i * 0.3, 0.03, 0, 0] }])]
const pagar = (n) => [...Array.from({ length: n + 1 }, (_, i) => [tabung(0.05, 0.06, 0.9, 5), '#9a7444', [i * 1.3, 0.42, 0]]), ...[0.35, 0.68].map((y) => [kubus(n * 1.3, 0.07, 0.05), '#b88c54', [n * 0.65, y, 0]])]
const jatuhAir = () => [...Array.from({ length: 5 }, (_, i) => [kubus(1.5, 15, 0.5), ['#dffcff', '#8fe4f0'], [(i - 2) * 1.35, 6.5, 0.2 * (i % 2)], [0, 0, 0], 1, { pijar: 0.95, ke: [i * 1.4, 0, 0.35, 0.05] }]), ...Array.from({ length: 9 }, (_, i) => [bola(0.9, 0), '#ffffff', [(i - 4) * 0.95, 0.1, 1.2 + (i % 3) * 0.4], [i, i, 0], 1, { pijar: 0.98, ke: [i * 2, 0.1, 0.25, 0.04] }])]
const awanBentuk = (a, w, s = 1) => Array.from({ length: 5 }, (_, i) => [kusut(bola(a(2.4, 4.2) * s, 1), 0.3 * s, i), w, [(i - 2) * 3 * s + a(-1, 1), a(-0.6, 0.9) * s, a(-1.5, 1.5) * s], [0, i, 0], [1.25, 0.6, 1], { pijar: 1 }])
const burung = (w = '#ffffff', s = 1) => dua((q) => [[lempeng([[0, 0], [0.7, 0.22], [1.3, 0.02], [0.7, 0.06]], 0.1), w, [0, 0, 0], [0.5, q > 0 ? 0 : PI, 0], s]])

// ---------- merakit ----------
/** kumpulkan hiasan satu lokasi: taruh(bagian, x, y, z, putar, ukuran, jari-jari penghalang, jari-jari bayangan) */
function hias(lok, l, t, A) {
  const a = acakan(1009 + lok * 77), isi = [], halang = [], teduh = []
  const H = (x, z) => tinggiTanah(lok, x, z), put = (b, x, z, { y = H(x, z), r = a(0, 6.28), s = 1, h = 0, b: by = 0, redup } = {}) => { isi.push([b, x, y, z, r, s, redup]); if (h) halang.push([x, z, h]); if (by) teduh.push([x, z, by]) }
  /** sebar di darat; e: [terdekat, terjauh] dari tepi air */
  const darat = (n, e0, e1, f, jarak = 1.8, luar = false) => { const sudah = []; for (let c = 0, k = 0; c < n && k < n * 60; k++) { const q = luar ? a(0, 6.28) : 0, rr = luar ? l.R + a(8, 34) : 0, x = luar ? Math.cos(q) * rr : a(-l.R - 6, l.R + 6), z = luar ? Math.sin(q) * rr : a(-l.R - 6, l.R + 6), e = -(luar ? keTepi(l, t, x, z) : keDarat(l, x, z)); if (e < e0 || e > e1 || keDermaga(l, x, z) < 1.6 || Math.hypot(x - l.lahir[0], z - l.lahir[1]) < 5.5 || sudah.some((s) => Math.hypot(s[0] - x, s[1] - z) < jarak)) continue; sudah.push([x, z]); f(x, z); c++ } }
  /** sebar di air; d: [terdekat, terjauh] dari tepi */
  const air = (n, d0, d1, f, jarak = 3) => { const sudah = []; for (let c = 0, k = 0; c < n && k < n * 80; k++) { const x = a(-l.R, l.R), z = a(-l.R, l.R), d = keTepi(l, t, x, z); if (d < d0 || d > d1 || keDermaga(l, x, z) < 2.4 || sudah.some((s) => Math.hypot(s[0] - x, s[1] - z) < jarak)) continue; sudah.push([x, z]); f(x, z); c++ } }
  const kecil = (n, w) => darat(n, 0.9, 14, (x, z) => put(rumput(a, w), x, z), 0.9)
  const jauh = (b, x, z, s, r = 0, y = -1) => put(b, x, z, { y, s, r })
  if (lok === 0) {
    put(GEDUNG.joglo(), 14, 31, { r: PI + 0.25, h: 3.2, b: 4 }); put(GEDUNG.warung(), -9.5, 25, { r: PI - 0.35, h: 2, b: 2.4 })
    for (const [x, z] of [[-22, 29], [-27, 29.4], [-22, 33.2], [-27, 33.6], [30, 31]]) put(sawah(a), x, z, { r: 0, h: 0 })
    put(pagar(5), -19, 24.4, { r: 0.1 }); put(pagar(4), 20.5, 25.5, { r: -0.1 })
    darat(34, 3.6, 17, (x, z) => { if (x > -31 && x < -18 && z > 26 && z < 36) return; if (Math.hypot(x - 14, z - 31) < 5 || Math.hypot(x - 30, z - 31) < 4) return; put(PO.rindang(a, a() < 0.25 ? ['#d06a9a', '#ffb8d8'] : undefined, a(0.75, 1.15)), x, z, { h: 0.5, b: 1.9 }) }, 3.4)
    darat(70, 3, 30, (x, z) => put(PO.rindang(a, ['#2f8a4a', '#6cc060'], a(1.1, 1.9)), x, z, {}), 4, true)
    darat(26, 1.2, 9, (x, z) => put(semak(a, undefined, a() < 0.5 ? '#ffe04a' : '#ff7aa8'), x, z), 1.8); kecil(110)
    air(13, 1, 5, (x, z) => put(teratai(a), x, z, { y: 0 }), 4); air(18, 0.1, 1.2, (x, z) => put(buluh(a), x, z, { y: 0 }), 3.4); darat(12, -0.5, 1, (x, z) => put(batu(a), x, z, { s: a(0.5, 0.95) }), 3)
    jauh(gunungApi(46, 42, 0, ['#3f8f5c', '#8fb4d8']), -62, -135, 1); jauh(gunungApi(38, 31, 0, ['#4a9a62', '#9cc0dc']), 30, -150, 1); jauh(gunungApi(34, 24, 0, ['#4a9a62', '#9cc0dc']), 120, -70, 1)
  } else if (lok === 1) {
    darat(64, 4, 20, (x, z) => put(a() < 0.22 ? PO.pisang(a) : a() < 0.3 ? PO.palem(a) : PO.rimba(a), x, z, { h: 0.6, b: 2.4 }), 3.3)
    darat(44, 6, 30, (x, z) => put(PO.rimba(a), x, z, { s: a(1, 1.5) }), 5, true)
    darat(50, 1.1, 10, (x, z) => put(a() < 0.6 ? pakis(a) : semak(a, ['#2f8a3c', '#6cc44c'], a() < 0.5 ? '#ff5a4a' : null), x, z, { s: a(0.9, 1.4) }), 1.6); kecil(70, ['#3a8a34', '#84cc4c'])
    darat(22, -0.9, 0.9, (x, z) => put(batu(a, ['#5f6a60', '#94a488']), x, z, { s: a(0.7, 1.3) }), 2.6)
    for (const x of [-10, -5, 0, 5, 10]) put([[kusut(bola(6, 1), 1, x), { w: '#6a6a58', atas: '#5a9a44', n: 0.6 }, [0, 4, 0], [0, x, 0], [0.9, 1.7, 0.7]]], x * 1.7, -69 - Math.abs(x) * 0.2, { y: -2, r: 0 })
    put(jatuhAir(), 0, -61.5, { y: 0, r: 0 }); put(GEDUNG.panggung(), -27, 12, { r: 1.7, h: 2.2, b: 3 })
  } else if (lok === 2) {
    put(GEDUNG.warung(), 1, 31.5, { r: PI - 0.1, h: 2, b: 2.6 }); put(payung('#ff4f5e', '#fff6ea'), -6, 28.5, { h: 0.3, b: 1.6 }); put(kursi('#35b8e8'), -7.2, 28, { r: 0.2, h: 0.6 }); put(kursi('#ffb03a'), -4.6, 28.2, { r: -0.1, h: 0.6 }); put(payung('#2f9bff', '#ffe27a'), 17, 28.6, { h: 0.3, b: 1.6 }); put(kursi('#ff6fb5'), 15.8, 28.2, { h: 0.6, r: 0 })
    for (let i = 0; i < 4; i++) put([[bola(0.5, 1), [['#ff4f5e', '#fff'], ['#2f9bff', '#ffe27a'], ['#35cf6c', '#fff'], ['#b56bff', '#ffd0f0']][i], [0, 1, 0], [0, 0, 0], [0.5, 2.3, 0.16]]], 21.5 + i * 0.9, 31, { r: 0.1 })
    put([[tabung(0.5, 0.6, 0.5, 7), '#f0d090', [0, 0.25, 0]], ...dua((s) => [[tabung(0.16, 0.2, 0.7, 6), '#f8dca0', [s * 0.5, 0.35, 0.2]], [kerucut(0.2, 0.3, 6), '#e8c080', [s * 0.5, 0.85, 0.2]]])], -1.5, 26.6)
    darat(30, 4, 16, (x, z) => put(PO.palem(a), x, z, { h: 0.35, b: 1.5, s: a(0.9, 1.25) }), 3.4); darat(16, 5, 15, (x, z) => put(semak(a, ['#3f9a4a', '#9ad860'], '#ff6a9a'), x, z), 2.4); kecil(34, ['#6fae48', '#c8e070'])
    air(14, 1.6, 8, (x, z) => put(karang(a), x, z, { y: -0.25, s: a(0.8, 1.3) }), 5); darat(14, -0.8, 1, (x, z) => put(batu(a, ['#a08c78', '#e0ccb0']), x, z, { s: a(0.5, 1.1) }), 3)
    darat(22, 1, 7, (x, z) => put(a() < 0.5 ? [[lempeng(Array.from({ length: 10 }, (_, i) => { const q = (i / 10) * 2 * PI, r = i % 2 ? 0.1 : 0.24; return [Math.cos(q) * r, Math.sin(q) * r] }), 0.07), '#ff8a5a', [0, 0.05, 0], [-PI / 2, 0, 0]]] : [[bola(0.12, 0), '#ffe0e8', [0, 0.05, 0], [0, 0, 0], [1.2, 0.6, 1]]], x, z), 1.6)
    for (const [x, z, s] of [[-85, -95, 1.5], [70, -115, 2], [125, 10, 1.3]]) jauh([[kusut(bola(14, 1), 2, x), { w: '#8a9a6c', atas: '#5fae58', n: 0.45 }, [0, 0, 0], [0, 0, 0], [1.4, 0.75, 1]], [kusut(bola(8, 1), 1.4, z), { w: '#8a9a6c', atas: '#6abc5c', n: 0.45 }, [13, -1, 2], [0, 0, 0], [1.2, 0.8, 1]]], x, z, s)
  } else if (lok === 3) {
    put(GEDUNG.panggung(), -4, 31, { r: PI - 0.3, h: 2.2, b: 3 }); put(GEDUNG.panggung(), 20, 8, { r: -2.2, h: 2 })
    darat(40, 2, 12, (x, z) => put(a() < 0.45 ? PO.mati(a) : PO.bakau(a), x, z, { h: 0.5, b: 2 }), 3.2); darat(50, 3, 26, (x, z) => put(a() < 0.4 ? PO.mati(a) : PO.bakau(a), x, z, { s: a(1.2, 1.9) }), 4.4, true)
    air(24, 0.6, 4.5, (x, z) => put(PO.bakau(a), x, z, { y: -0.5, s: a(0.8, 1.15) }), 4.5); air(16, 1.5, 9, (x, z) => put(teratai(a), x, z, { y: 0 }), 4)
    darat(22, 0.8, 9, (x, z) => put(jamurNyala(a, a() < 0.5 ? '#9cff7a' : '#ffb04a'), x, z, { s: 0.55 }), 2.4); darat(34, -0.3, 1.4, (x, z) => put(buluh(a), x, z), 1.8); kecil(70, ['#5a7a34', '#a0b854'])
  } else if (lok === 4) {
    put(GEDUNG.mercusuar(), -3.4, 21.5, { r: PI + 0.2, h: 2.5, b: 3 }); put(GEDUNG.pondokLaut(), 4.2, 22.3, { r: PI - 0.35, h: 2, b: 2.6 })
    darat(9, 2.4, 9, (x, z) => { if (Math.hypot(x + 3.4, z - 21.5) < 4 || Math.hypot(x - 4.2, z - 22.3) < 3.6) return; put(PO.pinus(a, 0), x, z, { h: 0.4, b: 1.2, s: 0.9 }) }, 2.2)
    darat(36, -0.6, 1.1, (x, z) => put(batu(a, ['#6a6470', '#b0a0a0']), x, z, { s: a(0.8, 1.7) }), 2); kecil(40, ['#7a9a4c', '#c0cc70']); darat(10, 1.5, 5, (x, z) => put(semak(a, ['#5f8a4a', '#a0bc60'], '#ffb0c0'), x, z), 2)
    for (const [x, z] of [[20, -22], [-22, 2], [16, 34]]) put([[tabung(0.5, 0.7, 0.9, 8), '#e8432f', [0, 0.3, 0], [0, 0, 0], 1, { ke: [x, 0.05, 0.12, 0] }], [kerucut(0.45, 1.3, 6), '#fff6ea', [0, 1.3, 0], [0, 0, 0], 1, { ke: [x, 0.05, 0.12, 0] }], [bola(0.16, 0), '#ffe27a', [0, 2.05, 0], [0, 0, 0], 1, { pijar: 2, ke: [x, 0.05, 0.12, 0.4] }]], x, z, { y: 0 })
    jauh([[lempeng([[-9, 0], [9, 0], [11, 3], [-11, 3]], 5), '#4a3f5a', [0, 0, 0]], [kubus(5, 5, 4), '#6a5a70', [-6, 5, 0]], ...[0, 1, 2].map((i) => [kubus(4, 2.6, 4), ['#c85a4a', '#4a7a9a', '#d8a04a'][i], [0.6 + i * 4.1 - 1, 4.2, 0]])], -90, -130, 1.3, 0.3)
    for (const [x, z, s] of [[110, -100, 1.6], [60, -150, 1]]) jauh([[kusut(kerucut(12, 16, 7), 1.8, x), ['#6a5068', '#c08a80'], [0, 5, 0]]], x, z, s)
  } else if (lok === 5) {
    put(GEDUNG.iglo(), -6, 30.5, { r: PI - 0.5, h: 2.2, b: 2.4 }); put(GEDUNG.iglo(), 13, 32, { r: PI + 0.4, h: 2.2, b: 2.4 })
    darat(30, 4.5, 16, (x, z) => put(PO.pinus(a), x, z, { h: 0.5, b: 1.5 }), 3.2); darat(56, 4, 28, (x, z) => put(a() < 0.75 ? PO.pinus(a) : gunungEs(a, 1.4), x, z, { s: a(1.1, 1.8) }), 4.4, true)
    darat(18, 0.7, 6, (x, z) => put(penguin(), x, z, { h: 0.35, b: 0.5, s: a(0.8, 1.15) }), 1.5); darat(18, -0.6, 3, (x, z) => put(gunungEs(a, 0.42), x, z), 3)
    air(30, 2, 24, (x, z) => { const n = 6, r = a(0.7, 1.9); put([[lempeng(Array.from({ length: n }, (_, i) => { const q = (i / n) * 2 * PI, k = r * a(0.75, 1.1); return [Math.cos(q) * k, Math.sin(q) * k] }), 0.22), { w: '#9ad4ec', atas: '#ffffff', n: 0.5 }, [0, 0.06, 0], [-PI / 2, 0, 0], 1, { ke: [x + z, 0, 0.05, 0] }]], x, z, { y: 0 }) }, 5)
    air(6, 10, 30, (x, z) => { if (Math.hypot(x, z) > 40) put(gunungEs(a, 1.3), x, z, { y: -0.5 }) }, 12); for (const [x, z, s] of [[-80, -110, 9], [30, -140, 12], [110, -60, 8]]) jauh(gunungEs(a, s), x, z, 1, 0, -4)
    put([[kubus(0.16, 1.5, 0.16), '#a88a70', [0, 0.75, 0]], [kubus(1.3, 0.34, 0.08), '#c8a888', [0.3, 1.3, 0.06]], [kubus(1.1, 0.3, 0.08), '#b89878', [-0.2, 0.9, 0.06], [0, 0, 0.06]]], 7.4, 26.4, { r: PI })
  } else if (lok === 6) {
    darat(13, 2.2, 13, (x, z) => put(reruntuhan(a), x, z, { h: 0.6, b: 1 }), 3.6); darat(26, 1.4, 13, (x, z) => put(kristal(a, a() < 0.5 ? '#8ff0ff' : '#ff9af0'), x, z, { h: 0.5 }), 2.4)
    darat(30, 1.2, 13, (x, z) => put(jamurNyala(a, a() < 0.5 ? '#6ff0d0' : '#ff8ae0'), x, z), 2); darat(40, 0.9, 13, (x, z) => put(rumput(a, ['#4a7ac8', '#7af0e0']), x, z), 1.2); darat(18, -0.7, 1, (x, z) => put(batu(a, ['#4a3f80', '#8a7ac8']), x, z, { s: a(0.7, 1.5) }), 2.6)
    for (let i = 0; i < 15; i++) { const q = a(0, 6.28), r = a(52, 105), s = a(1.6, 5), y = a(4, 24); put([[kusut(kerucut(1.5, 2.6, 6), 0.3, i), ['#8a7ac8', '#3a2f68'], [0, -1, 0], [PI, 0, 0], 1, { ke: [i, 0, 0.5, 0] }], [kusut(bola(1.5, 1), 0.2, i), { w: '#4a3f80', atas: '#5ac8c0', n: 0.5 }, [0, 0.3, 0], [0, 0, 0], [1, 0.34, 1], { ke: [i, 0, 0.5, 0] }], ...kristal(a, i % 2 ? '#8ff0ff' : '#ff9af0', 0.8).map(([g, w, p, rr, k, o]) => [g, w, [p[0], p[1] + 0.6, p[2]], rr, k, { ...o, ke: [i, 0, 0.5, 0.1] }])], Math.cos(q) * r, Math.sin(q) * r, { y, s }) }
    put([[cincin(3.4, 0.34, 6, 18), ['#8478ba', '#c8bcf8'], [0, 3.2, 0]], [cincin(3.05, 0.07, 4, 18), '#7ffff0', [0, 3.2, 0], [0, 0, 0], 1, { pijar: 1.7, ke: [0, 0, 0, 0.15] }], ...dua((s) => [[tabung(0.6, 0.8, 1, 7), '#6a5fa0', [s * 2.6, 0.5, 0]]])], 0, 32, { r: 0, b: 2 })
    for (let i = 0; i < 9; i++) { const q = (i / 9) * 6.28 + 0.3, r = a(90, 130); jauh([[kusut(kerucut(9, 26, 6), 1.8, i), ['#2a2060', '#6a5ab8'], [0, 8, 0]]], Math.cos(q) * r, Math.sin(q) * r, a(0.8, 1.5)) }
  } else {
    put(rusuk(6), -18, 23.5, { r: 1.9, h: 0 }); put(tengkorak(), -12.5, 26.5, { r: 2.6, h: 1.2, b: 1.5 }); put(tengkorak(), 29, -17, { r: 2.2, h: 1.2, s: 1.3 })
    darat(34, 3.4, 15, (x, z) => { if (Math.hypot(x + 16, z - 24) < 6) return; put(a() < 0.55 ? PO.sikas(a) : PO.palem(a, ['#4f8a34', '#c0c848']), x, z, { h: 0.45, b: 1.6, s: a(0.95, 1.4) }) }, 3.2)
    darat(48, 4, 26, (x, z) => put(a() < 0.6 ? PO.sikas(a) : PO.rimba(a), x, z, { s: a(1.3, 2) }), 5, true)
    darat(44, 1, 11, (x, z) => put(pakis(a, ['#4f7a30', '#b8cc50']), x, z, { s: a(0.9, 1.7) }), 1.8); darat(26, -0.7, 1.4, (x, z) => put(batu(a, ['#4a3438', '#8a6a5c']), x, z, { s: a(0.7, 1.5) }), 2.6)
    darat(9, 2, 9, (x, z) => put([[kusut(new THREE.CylinderGeometry(0.35, 0.95, 0.8, 7), 0.1, x), ['#4a3438', '#7a5448'], [0, 0.3, 0]], [tabung(0.27, 0.27, 0.12, 7), '#ff9a2a', [0, 0.7, 0], [0, 0, 0], 1, { pijar: 1.9, ke: [x, 0, 0, 0.16] }]], x, z, { h: 0.8 }), 4)
    for (const [b, r] of [[-2, 72], [-1.05, 74], [0.1, 71], [-2.9, 72]]) put([[lempeng([[-1.4, 0], [1.4, 0], [1, 6], [1.8, 11], [-0.6, 11], [-0.9, 6]], 0.8), ['#ff3f14', '#ffc24a'], [0, 0, 0], [-0.9, 0, 0], 1, { pijar: 1.6, ke: [b, 0, 0, 0.1] }]], Math.cos(b) * r, Math.sin(b) * r, { y: 0.4, r: PI / 2 - b + PI })
    jauh(gunungApi(44, 46), 8, -138, 1); jauh(gunungApi(30, 26), -105, -80, 1, 0.8); jauh(gunungApi(28, 22, 0), 112, -60, 1)
  }
  // dermaga: papan, tiang, lentera di ujung
  l.dermaga.forEach((c, i) => {
    const [x1, z1, x2, z2, r] = c, p = Math.hypot(x2 - x1, z2 - z1), n = Math.round(p / 0.46), ry = Math.atan2(x2 - x1, z2 - z1), b = [], gantung = LENGKUNG[lok] === i, y0 = i * 0.012
    for (let k = 0; k <= n; k++) { const q = k / n, y = tinggiDek(lok, i, q) - 0.07 + y0, m = gantung ? Math.cos(q * PI) * 2.7 * PI / p : 0; b.push([kubus(r * 2 + a(-0.06, 0.1), 0.1, 0.4), a() < 0.35 ? t.kayu[1] : t.kayu[0], [a(-0.03, 0.03), y, (q - 0.5) * p], [-m, a(-0.03, 0.03), 0]]) }
    if (gantung) { for (const s of [-1, 1]) for (let k = 0; k < 16; k++) { const q = k / 16, q2 = (k + 1) / 16, y = tinggiDek(lok, i, q) + 0.85, y2 = tinggiDek(lok, i, q2) + 0.85, L = Math.hypot(p / 16, y2 - y); b.push([tabung(0.035, 0.035, L, 4), '#d8c08c', [s * r, (y + y2) / 2, ((q + q2) / 2 - 0.5) * p], [PI / 2 - Math.atan2(y2 - y, p / 16), 0, 0]], [tabung(0.025, 0.025, 0.85, 4), '#d8c08c', [s * r, y - 0.43, (q - 0.5) * p]]) } for (const q of [0, 1]) for (const s of [-1, 1]) b.push([tabung(0.13, 0.16, 3, 6), t.kayu[1], [s * (r + 0.1), 1.2, (q - 0.5) * p]]) }
    else {
      for (const s of [-1, 1]) { b.push([kubus(0.12, 0.14, p), t.kayu[1], [s * (r - 0.15), TINGGI_DEK - 0.18, 0]]); const m = Math.max(2, Math.round(p / 3.4)); for (let k = 0; k <= m; k++) { const q = (k / m - 0.5) * p, e = keDarat(l, x1 + (x2 - x1) * (k / m), z1 + (z2 - z1) * (k / m)); if (e > -1.5) b.push([tabung(0.1, 0.12, 2.3, 6), t.kayu[1], [s * (r + 0.04), -0.28, q]], [tabung(0.125, 0.125, 0.07, 6), lok === 5 ? '#ffffff' : t.kayu[0], [s * (r + 0.04), 0.9, q]]) } }
      const w = ['#ffd070', '#ffd070', '#ffe08a', '#b8ff8a', '#ffc060', '#8fe8ff', '#ff9af0', '#ff9a3a'][lok]; for (const [q, s] of [[0.5, 1], [0.5, -1]]) if (keDarat(l, x2, z2) > 2) { const k = lentera(w, t.kayu[1]); b.push(...k.map(([g, c2, pp, rr = [0, 0, 0], sk, o]) => [g, c2, [s * (r - 0.1) + pp[0] * -s, pp[1] + TINGGI_DEK - 0.1, pp[2] + q * p - 0.12], rr, sk, o])); break }
      for (const [q, s, j] of [[0.2, 1, 0], [0.36, -1, 1]]) if (i === 0) b.push(...(j ? [[tabung(0.2, 0.17, 0.36, 7), '#4f8ab0', [s * (r - 0.34), 0.8, q * p]], [tabung(0.17, 0.17, 0.04, 7), '#a8e0f0', [s * (r - 0.34), 0.95, q * p]]] : [[kubus(0.5, 0.4, 0.5), t.kayu[1], [s * (r - 0.35), 0.82, q * p], [0, 0.3, 0]], [kubus(0.54, 0.06, 0.54), t.kayu[0], [s * (r - 0.35), 1.04, q * p], [0, 0.3, 0]]]))
    }
    isi.push([b, (x1 + x2) / 2, 0, (z1 + z2) / 2, ry, 1, 0])
  })
  const langit = []
  if (A) { const wa = { 0: ['#dcecf8', '#ffffff'], 1: ['#dcece4', '#ffffff'], 2: ['#dcf0fc', '#ffffff'], 3: ['#7c9a98', '#a8c0b0'], 4: ['#c86a78', '#ffc8a0'], 5: ['#5f86ac', '#b8d8ec'], 6: ['#3a2f80', '#6a5ac0'], 7: ['#5a2c38', '#c05a48'] }[lok], n = [9, 7, 9, 10, 10, 7, 7, 10][lok]; for (let i = 0; i < n; i++) { const q = (i / n) * 6.28 + a(-0.2, 0.2), r = a(125, 175); langit.push([awanBentuk(a, wa, a(1.2, 2.1)), Math.cos(q) * r, a(26, 58), Math.sin(q) * r, a(0, 6)]) } if ([0, 2, 4, 7].includes(lok)) for (let i = 0; i < 9; i++) { const q = 4.2 + i * 0.07, r = 62 + (i % 3) * 3; langit.push([burung(lok === 7 ? '#4a2c34' : lok === 4 ? '#3a3050' : '#ffffff', lok === 7 ? 2.2 : 0.8), Math.cos(q) * r, 17 + (i % 4) * 1.1, Math.sin(q) * r, -q]) } }
  return { isi, halang, teduh, langit }
}

/** tanah: kisi segitiga langsung ke dalam pengumpul, dengan bayangan pohon yang sudah dipanggang */
function* tanah(rk, lok, l, t, teduh) {
  const sel = 1.55, B = l.R + 4, n = Math.ceil((2 * B) / sel), P = new Float32Array((n + 1) * (n + 1) * 5), [psr, rmp, rm2, tbg] = t.tanah.map((w) => W(w)), q = rk.c, A = new THREE.Vector3(), E = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Color(), L = new THREE.Color()
  const geserX = -q.arah.x / q.arah.y, geserZ = -q.arah.z / q.arah.y
  const isi = (o, x, z) => { let g = 1; const d = keTepi(l, t, x, z); if (d < 1) for (const [a, b, r] of teduh) { const u = Math.hypot(x - a - geserX * 0.8, z - b - geserZ * 0.8) / (r * 1.25); if (u < 1) g = Math.min(g, 0.62 + 0.38 * halus(u * 1.15)) } P.set([x, tinggiTanah(lok, x, z), z, d, g], o * 5) }
  const segi = (a, b, c) => {
    a *= 5; b *= 5; c *= 5; A.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); E.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]); N.crossVectors(A, E).normalize(); if (N.y < 0) { const s = b; b = c; c = s; N.negate() }
    const x = (P[a] + P[b] + P[c]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3, e = -(P[a + 3] + P[b + 3] + P[c + 3]) / 3, k = petak(x * 0.16 + lok, z * 0.16)
    if (N.y < 0.8) C.copy(tbg); else if (e < (lok === 2 ? 5.5 : 1.5) + k) C.copy(psr); else C.copy(rmp).lerp(rm2, k > 0.52 ? 0.85 : k * 0.5)
    C.multiplyScalar((e < 0.1 ? 0.84 : 1) * (0.95 + derau(x, z) * 0.1)); const T = Math.max(0, N.dot(q.arah)); L.copy(q.tanah).lerp(q.langit, N.y * 0.5 + 0.5); L.r += q.matahari.r * T; L.g += q.matahari.g * T; L.b += q.matahari.b * T; C.multiply(L)
    for (const v of [a, b, c]) { rk.pos.push(P[v], P[v + 1], P[v + 2]); rk.nor.push(0, 1, 0); const g = P[v + 4]; rk.war.push(C.r * g, C.g * g, C.b * (g * 0.9 + 0.1)); rk.ger.push(0, 0, 0, 0) } rk.n += 3
  }
  for (let i = 0; i <= n; i++) { for (let j = 0; j <= n; j++) { const x = -B + (j + (i % 2 ? 0.5 : 0)) * sel, z = -B + i * sel; isi(i * (n + 1) + j, x + (derau(x, z) - 0.5) * 0.5, z + (derau(z, x) - 0.5) * 0.5) } if (i % 12 === 0) yield }
  const pakai = (a) => P[a * 5 + 3] < 2.9 && Math.hypot(P[a * 5], P[a * 5 + 2]) < l.R + 10
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1; for (const s of i % 2 ? [[a, c, d], [a, d, b]] : [[a, c, b], [b, c, d]]) if (s.some((v) => P[v * 5 + 3] < 1.6) && s.every(pakai)) segi(...s) } if (i % 12 === 0) yield }
  if (t.luar) { const m = 72, r = [l.R + 4, l.R + 7.5, l.R + 11, l.R + 16, l.R + 24, l.R + 36, l.R + 52]; r.forEach((R, i) => { for (let j = 0; j < m; j++) { const b = ((j + (i % 2) * 0.5) / m) * 2 * PI, x = Math.cos(b) * R, z = Math.sin(b) * R; isi(i * m + j, x, z) } }); for (let i = 0; i < r.length - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m), c = a + m, d = b + m; if (i % 2) { segi(a, b, d); segi(a, d, c) } else { segi(a, b, c); segi(b, d, c) } } }
}

// ---------- bahan ----------
const AKHIR = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'
const KABUT = 'uniform vec3 kabutW, kabutJ;\n'
/** hiasan dan tanah: warnanya sudah jadi. Yang menghalangi pandangan ke pemain dilubangi berbintik */
const bahanAlam = (jam, kabut, lihat) => new THREE.ShaderMaterial({ uniforms: { jam, kabutW: kabut.w, kabutJ: kabut.j, lihat }, vertexShader: `
  attribute vec3 color; attribute vec4 gerak; uniform float jam; varying vec3 w; varying vec3 q;
  void main() { vec3 p = position; float f = gerak.x; w = color * 4.0 * (1.0 + gerak.w * sin(jam * 2.2 + f * 1.7));
    p.x += sin(jam * 1.3 + f + p.z * 0.15) * gerak.y; p.z += cos(jam * 1.1 + f) * gerak.y * 0.6; p.y += sin(jam * 1.5 + f) * gerak.z;
    vec4 m = modelViewMatrix * vec4(p, 1.0); q = m.xyz; gl_Position = projectionMatrix * m; }`, fragmentShader: `
  ${KABUT} uniform vec3 lihat; varying vec3 w; varying vec3 q;
  void main() { float j = length(q); vec2 s = q.xy / -q.z - lihat.xy; float k = (1.0 - smoothstep(0.1, 0.24, length(s))) * step(j, lihat.z - 1.2); k = max(k, 1.0 - smoothstep(1.2, 2.6, j));
    if (k > 0.02) { vec2 g = mod(floor(gl_FragCoord.xy), 4.0); float b = mod(g.x * 5.0 + g.y * 11.0 + step(2.0, g.x) * 3.0, 16.0) / 16.0; if (b < k * 0.92) discard; }
    gl_FragColor = vec4(mix(w, kabutW, clamp((j - kabutJ.x) / (kabutJ.y - kabutJ.x), 0.0, 1.0) * kabutJ.z), 1.0); ${AKHIR} }` })
const warnaU = () => ({ value: new THREE.Color() })
/** air: warna menurut kedalaman (tepi, tengah, dalam), buih di tepi, kilau matahari, pantulan langit */
const bahanAir = (jam, kabut) => new THREE.ShaderMaterial({ uniforms: { jam, kabutW: kabut.w, kabutJ: kabut.j, dangkal: warnaU(), tengah: warnaU(), dalam: warnaU(), buih: warnaU(), kilau: warnaU(), langit: warnaU(), arah: { value: new THREE.Vector3() }, ombak: { value: new THREE.Vector4() }, batas: { value: new THREE.Vector4() } }, vertexShader: `
  attribute vec2 tepi; uniform float jam; uniform vec4 ombak; varying vec3 q; varying vec2 d; varying vec3 v;
  void main() { vec3 p = position; vec2 a = p.xz - ombak.zw * jam; float s = jam * ombak.y; p.y += (sin(a.x * 0.35 + s) * 0.5 + sin(a.y * 0.45 - s * 0.8 + a.x * 0.15) * 0.5) * ombak.x + sin(a.x * 1.7 + a.y * 1.1 + s * 1.9) * 0.035; q = p; d = tepi;
    vec4 m = modelViewMatrix * vec4(p, 1.0); v = m.xyz; gl_Position = projectionMatrix * m; }`, fragmentShader: `
  ${KABUT} uniform vec3 dangkal, tengah, dalam, buih, kilau, langit, arah; uniform vec4 batas, ombak; uniform float jam; varying vec3 q; varying vec2 d; varying vec3 v;
  void main() { vec3 n = normalize(cross(dFdx(q), dFdy(q))); if (n.y < 0.0) n = -n; vec3 e = normalize(cameraPosition - q); float j = length(v), g = sin(q.x * 0.9 + q.z * 0.5 + jam * 0.8) * 0.35;
    vec3 w = mix(mix(dangkal * 1.12, dangkal, smoothstep(0.0, 3.0, d.y)), tengah, smoothstep(batas.x - 1.1, batas.x + 0.9, d.y + g)); w = mix(w, dalam, smoothstep(batas.y - 1.6, batas.y + 1.2, d.y + g));
    float c = clamp((n.x * arah.x + n.z * arah.z) * 3.2, -0.5, 0.6); w *= 1.0 + c * 0.75; float f = pow(1.0 - max(0.0, dot(vec3(0.0, 1.0, 0.0), e)), 3.0); w = mix(w, langit, f * batas.z);
    vec3 h = normalize(arah + e); w += kilau * pow(max(0.0, dot(normalize(n * vec3(1.6, 1.0, 1.6)), h)), 90.0) * 0.75 * (1.0 - smoothstep(60.0, 130.0, j));
    if (batas.w > 0.5) { vec2 k = floor(q.xz * 1.1), u = fract(q.xz * 1.1) - 0.5; float r = fract(sin(dot(k, vec2(12.98, 78.23))) * 43758.5); u += vec2(sin(r * 40.0), cos(r * 50.0)) * 0.28; w += kilau * step(0.72, r) * smoothstep(0.17, 0.02, length(u)) * (0.5 + 0.5 * sin(jam * 1.7 + r * 60.0)) * (1.0 - smoothstep(20.0, 55.0, j)); }
    float b = d.x + sin(q.x * 1.3 + q.z * 1.7 + jam * 1.2) * 0.16 + sin(jam * 0.8 + q.x * 0.2) * 0.16; w = mix(w, buih, max(1.0 - smoothstep(0.42, 0.5, b), 0.55 * smoothstep(0.84, 0.92, b) * (1.0 - smoothstep(1.06, 1.14, b))));
    gl_FragColor = vec4(mix(w, kabutW, clamp((j - kabutJ.x) / (kabutJ.y - kabutJ.x), 0.0, 1.0) * kabutJ.z), 1.0); ${AKHIR} }` })
const bahanLangit = (jam) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { jam, atas: warnaU(), tengah: warnaU(), kaki: warnaU(), surya: warnaU(), arah: { value: new THREE.Vector3() }, sifat: { value: new THREE.Vector2() } }, vertexShader: `
  varying vec3 a; void main() { a = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }`, fragmentShader: `
  uniform vec3 atas, tengah, kaki, surya, arah; uniform vec2 sifat; uniform float jam; varying vec3 a;
  void main() { vec3 n = normalize(a); float h = max(0.0, n.y), c = max(0.0, dot(n, arah)); vec3 w = mix(mix(kaki, tengah, smoothstep(0.0, 0.2, h)), atas, smoothstep(0.14, 0.75, h));
    w += surya * (pow(c, 14.0) * 0.22 + smoothstep(0.9972, 0.9978, c) * 1.5);
    if (sifat.x > 0.0) { vec3 s = n * 60.0, k = floor(s); float r = fract(sin(dot(k, vec3(12.98, 78.23, 37.7))) * 43758.5); w += step(0.965, r) * smoothstep(0.34, 0.05, length(fract(s) - 0.5)) * (0.6 + 0.4 * sin(jam * 2.0 + r * 900.0)) * sifat.x * smoothstep(0.06, 0.3, h); }
    if (sifat.y > 0.0) { float u = atan(n.x, -n.z), g = 0.0; for (int i = 0; i < 2; i++) { float o = float(i), y = 0.2 + o * 0.15 + sin(u * 3.0 + jam * 0.16 + o * 2.0) * 0.07 + sin(u * 7.0 - jam * 0.1) * 0.025; g = smoothstep(y - 0.015, y, h) * smoothstep(y + 0.24, y, h) * (0.55 + 0.45 * sin(u * 26.0 + jam * 0.5 + o * 4.0)); w += mix(vec3(0.15, 1.0, 0.6), vec3(0.6, 0.3, 1.0), smoothstep(y, y + 0.22, h)) * g * 0.5; } }
    gl_FragColor = vec4(w, 1.0); ${AKHIR} }` })

/** kisi air sampai kaki langit: rapat di tengah, lebar di luar */
function kisiAir(l, t) {
  const p = [], d = [], sel = 2.5, B = l.R + 18, n = Math.ceil((2 * B) / sel), q = []
  const titik = (x, z) => [x, z, keTepi(l, t, x, z), keDarat(l, x, z)], s = (a) => { p.push(a[0], 0, a[1]); d.push(a[2], a[3]) }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const tp = !i || !j || i === n || j === n, x = -B + (j + (tp ? 0 : i % 2 ? 0.25 : -0.25)) * ((2 * B) / n), z = -B + i * ((2 * B) / n); q.push(titik(x + (tp ? 0 : (derau(x, z) - 0.5) * 0.7), z + (tp ? 0 : (derau(z, x) - 0.5) * 0.7))) }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = q[i * (n + 1) + j], b = q[i * (n + 1) + j + 1], c = q[(i + 1) * (n + 1) + j], e = q[(i + 1) * (n + 1) + j + 1]; if (Math.min(a[2], b[2], c[2], e[2]) < -4.5) continue; if (i % 2) { s(a); s(c); s(b); s(b); s(c); s(e) } else { s(a); s(c); s(e); s(a); s(e); s(b) } }
  const J = 300; for (const [x1, z1, x2, z2] of [[-J, -J, J, -B], [-J, B, J, J], [-J, -B, -B, B], [B, -B, J, B]]) { const a = [x1, z1, 99, 99], b = [x2, z1, 99, 99], c = [x1, z2, 99, 99], e = [x2, z2, 99, 99]; if (!t.luar) { s(a); s(c); s(b); s(b); s(c); s(e) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('tepi', new THREE.BufferAttribute(new Float32Array(d), 2)); return g
}
const butir = (lok, jam, angin, hemat) => {
  const a = acakan(31 + lok), n = (k) => Math.round(k * (hemat ? 0.6 : 1)), di = (y = 12) => [a(-50, 50), a(-11, y - 11), a(-50, 50)], J = (k, f) => Array.from({ length: n(k) }, f), K = [50, 0, 50]
  return [
    () => [J(60, () => ({ p: di(), w: '#fff8c0', b: 0.09, v: [0.4, 0.06, 0.2], kotak: [50, 12, 50] })), true], () => [J(90, () => ({ p: di(), w: '#d8ffa0', b: 0.1, v: [0.2, 0.12, 0.1], kotak: [50, 12, 50], kedip: 0.5 })), true],
    () => [J(40, () => ({ p: di(), w: '#ffffff', b: 0.07, v: [0.6, 0.05, 0.1], kotak: [50, 12, 50] })), true], () => [J(150, () => ({ p: di(6), w: '#d8ff6a', b: 0.2, v: [0.3, 0.1, 0.25], kotak: [50, 6, 50], kedip: 0.95, kuat: 1.6 })), true],
    () => [J(40, () => ({ p: di(), w: '#ffd0a0', b: 0.08, v: [0.7, 0.05, 0.2], kotak: K.with(1, 12) })), true], () => [J(420, () => ({ p: di(26), w: '#ffffff', b: 0.13, v: [0.9, -1.5, 0.5], kotak: [50, 26, 50] })), false],
    () => [J(190, () => ({ p: di(14), w: a() < 0.5 ? '#7ffff0' : '#d8a0ff', b: 0.16, v: [0.15, 0.35, 0.1], kotak: [50, 14, 50], kedip: 0.8, kuat: 1.3 })), true], () => [J(190, () => ({ p: di(20), w: a() < 0.6 ? '#ff8a2a' : '#ffd060', b: 0.13, v: [0.5, 0.9, 0.3], kotak: [50, 20, 50], kedip: 0.6, kuat: 1.5 })), true],
  ][lok]()
}

/** semua yang terlihat di satu lokasi. Bahannya dipakai bersama; lokasi yang pernah dikunjungi disimpan */
export class Alam {
  constructor(jam, hemat = false) {
    this.jam = jam; this.hemat = hemat; this.kabut = { w: { value: new THREE.Color() }, j: { value: new THREE.Vector3(60, 200, 0.9) } }; this.lihat = { value: new THREE.Vector3(9, 9, 0) }; this.angin = { value: new THREE.Vector2() }
    this.g = new THREE.Group(); this.bAlam = bahanAlam(jam, this.kabut, this.lihat); this.bAwan = bahanAlam(jam, { w: this.kabut.w, j: { value: new THREE.Vector3(60, 260, 0.45) } }, { value: new THREE.Vector3(9, 9, 0) }); this.bAir = bahanAir(jam, this.kabut); this.bLangit = bahanLangit(jam)
    const kosong = new THREE.BufferGeometry(), m = (b, u = 0) => { const q = new THREE.Mesh(kosong, b); q.frustumCulled = false; q.renderOrder = u; this.g.add(q); return q }
    this.alam = m(this.bAlam); this.air = m(this.bAir, 1); this.awan = m(this.bAwan, 2); this.langit = m(this.bLangit, 3); this.langit.geometry = new THREE.IcosahedronGeometry(100, 3)
    this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.g.add(this.sun, this.sun.target, this.hemi); this.simpanan = new Map(); this.lok = -1
  }
  /** rakit sedikit demi sedikit (paling lama `ms` tiap potong) supaya layar tidak tersendat */
  async siapkan(lok, ms = 7, jeda = () => new Promise((r) => setTimeout(r))) {
    if (this.simpanan.has(lok)) return this.simpanan.get(lok)
    const kerja = this.rakit(lok); let t = performance.now(), h
    while (!(h = kerja.next()).done) if (performance.now() - t > ms) { await jeda(); if (this.mati) return null; t = performance.now() }
    this.simpanan.set(lok, h.value)
    if (this.simpanan.size > 3) { const k = [...this.simpanan.keys()].find((k) => k !== lok && k !== this.lok); this.buang(this.simpanan.get(k)); this.simpanan.delete(k) }
    return h.value
  }
  *rakit(lok) {
    const l = D.lokasi[lok], t = TEMA[lok], arah = new THREE.Vector3(...t.sinar[0]).normalize(), cahaya = { arah, matahari: W(t.sinar[1], t.sinar[2] / PI * 1.05), langit: W(t.hemi[0], t.hemi[2] / PI * 1.12), tanah: W(t.hemi[1], t.hemi[2] / PI * 0.95) }
    const { isi, halang, teduh, langit } = hias(lok, l, t, true); yield
    const rk = new Rakit({ cahaya }); yield* tanah(rk, lok, l, t, teduh)
    for (const [b, x, y, z, r, s, redup = 0.26] of isi) { rk.taruh(b, x, y, z, r, s, null, redup); for (const q of b) q[0].dispose(); yield }
    const alam = rk.jadi({ normal: false, gerak: true }); yield
    const ra = new Rakit({ cahaya }); for (const [b, x, y, z, r] of langit) { ra.taruh(b, x, y, z, r, 1, null, 0); for (const q of b) q[0].dispose(); yield } const awan = ra.jadi({ normal: false, gerak: true }); yield
    const air = kisiAir(l, t); yield
    const [daftar, tambah] = butir(lok, this.jam, this.angin, this.hemat)
    return { alam, awan, air, halang, butir: cahayaTitik(this.jam, this.angin, daftar, tambah) }
  }
  pasang(lok) {
    const s = this.simpanan.get(lok), t = TEMA[lok], l = D.lokasi[lok]; if (!s) return; this.lok = lok; this.halang = s.halang; this.alam.geometry = s.alam; this.air.geometry = s.air; this.awan.geometry = s.awan; this.awan.rotation.y = 0
    if (this.butir) this.g.remove(this.butir); this.butir = s.butir; this.g.add(s.butir); s.butir.material.uniforms.skala.value = this.skala ?? 600
    const a = t.air, u = this.bAir.uniforms, arah = V.set(...t.sinar[0]).normalize(); for (const k of ['dangkal', 'tengah', 'dalam', 'buih', 'kilau']) u[k].value.set(a[k]); u.langit.value.set(t.langit[1]); u.arah.value.copy(arah); u.ombak.value.set(a.tinggi, a.laju, ...(a.alir ?? [0, 0])); u.batas.value.set(l.batas[0], l.batas[1], a.cermin, a.nyala ?? 0)
    const q = this.bLangit.uniforms; q.atas.value.set(t.langit[0]); q.tengah.value.set(t.langit[1]); q.kaki.value.set(t.langit[2]); q.surya.value.set(t.sinar[1]); q.arah.value.copy(arah); q.sifat.value.set(t.bintang ?? 0, t.aurora ?? 0)
    this.kabut.w.value.set(t.langit[2]); this.kabut.j.value.set(...t.kabut); this.sun.color.set(t.sinar[1]); this.sun.intensity = t.sinar[2]; this.sun.position.copy(arah).multiplyScalar(40); this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2]
  }
  ukurTitik(s) { this.skala = s; if (this.butir) this.butir.material.uniforms.skala.value = s }
  buang(s) { s.alam.dispose(); s.awan.dispose(); s.air.dispose(); s.butir.geometry.dispose(); s.butir.material.dispose() }
  tutup() { this.mati = true; for (const s of this.simpanan.values()) this.buang(s); for (const b of [this.bAlam, this.bAwan, this.bAir, this.bLangit, this.langit.geometry]) b.dispose() }
}
const V = new THREE.Vector3()
