// Sepuluh dapur Dapur Ngebul: lantai, meja, alat, dan pemandangannya. Denahnya dari server (src/games/dapur_peta.rs), kuncinya sama dengan `id` di sana.
import * as THREE from 'three'
import { ball, box, cone, torus } from './kartModels.js'
import { fase } from './dapurAturan.js'
import { ALAT, daun, geoBahan, grup, karung, pipa, putaran } from './dapurBahan.js'
import { acakan, berbayang, buatRupa, cyl, gelapkanDapur, geoCair, kusut, panggang, rakit, rbox, sisiRata } from './dapurRupa.js'

const PI = Math.PI
export const TINGGI = 0.7 // permukaan meja
const acak = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x) }

// ---------- hiasan: [geometri, warna, letak, putaran, skala] ----------
const TAJUK = (g = 0.5) => ({ g, k: 0.02 })
const pohon = (c = '#4f9a3c', c2 = '#3d8230', n = 1) => [[pipa([[0, -0.05, 0], [0.03, 0.5, 0], [0, 1.1, 0]], [0.2, 0.11, 0.1], { seg: 5, sisi: 7, atas: [1, 0, 0] }), '#7a5230'], [pipa([[0, 0.65, 0], [0.22, 0.95, 0.06]], [0.06, 0.05], { seg: 3, sisi: 5, atas: [1, 0, 0] }), '#7a5230'], ...[[0.62, 0, 1.5, 0, c], [0.44, 0.42, 1.15, 0.18, c2], [0.42, -0.42, 1.2, -0.06, c2], [0.38, -0.1, 1.22, 0.42, c], [0.34, 0.16, 1.95, -0.1, c]].map(([r, x, y, z, w], i) => [kusut(r, w, n + i * 3), TAJUK(), [x, y, z], [0, i + n, 0], [1, 0.92, 1]])]
const kelapa = () => {
  const batang = [[0, -0.05, 0], [0.06, 0.7, 0], [0.22, 1.5, 0], [0.5, 2.25, 0]], k = new THREE.CatmullRomCurve3(batang.map((p) => new THREE.Vector3(...p)))
  return [[pipa(batang, [0.15, 0.1, 0.085, 0.075], { seg: 16, sisi: 10, atas: [0, 0, 1] }), '#a87a48'], ...Array.from({ length: 9 }, (_, i) => { const p = k.getPointAt(0.08 + i * 0.1); return [torus(0.118 - i * 0.0045, 0.016, 5, 14), '#8a5f36', p.toArray(), [PI / 2, 0.16 + i * 0.03, 0]] }),
    ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.698, c = Math.cos(a), d = Math.sin(a), n = i % 2 ? 0.12 : 0; return [daun([[0.5, 2.28, 0], [0.5 + c * 0.45, 2.52 - n, d * 0.45], [0.5 + c * 0.9, 2.34 - n, d * 0.9], [0.5 + c * 1.18, 1.88 - n, d * 1.18]], 0.15, 12), i % 2 ? '#3f9a44' : '#55b54f'] }), ...[[0.4, 2.16, 0.12], [0.6, 2.15, 0.1], [0.5, 2.14, -0.13]].map((p) => [ball(0.1, 12, 9), '#7d9a3a', p])]
}
const cemara = (c = '#2f7350', n = 0) => [[cyl(0.09, 0.14, 0.6, 7), '#6b4a30', [0, 0.28, 0]], ...[0, 1, 2, 3].map((i) => { // tiap tingkat berujung runcing-runcing
  const R = 0.72 - i * 0.145, t = [], N = 8, w = new THREE.Color(c); for (let k = 0; k < N * 2; k++) { const q = (j) => { const a = (j / (N * 2)) * PI * 2 + i * 0.5 + n, r = j % 2 ? R * 0.74 : R; return [Math.cos(a) * r, j % 2 ? 0.07 : -0.05, Math.sin(a) * r] }, h = '#' + w.clone().offsetHSL(0, 0, (k % 2 ? 0.035 : -0.01) + i * 0.022 + (acakan(k + i * 9 + n) - 0.5) * 0.03).getHexString(); t.push([q(k + 1), q(k), [0, 0.72 - i * 0.05, 0], h], [q(k), q(k + 1), [0, 0.12, 0], '#1f4d38']) }
  return [sisiRata(t), TAJUK(0.1 + i * 0.16), [0, 0.42 + i * 0.37, 0]] })]
const kursi = (c) => [[putaran([[0, 0.385], [0.17, 0.385], [0.2, 0.4], [0.205, 0.43], [0.19, 0.445], [0.05, 0.445], [0, 0.435]], 14), c], ...[0, 1, 2, 3].map((i) => { const a = i * PI / 2 + 0.8, x = Math.cos(a), z = Math.sin(a); return [cyl(0.026, 0.035, 0.41, 6), c, [x * 0.165, 0.2, z * 0.165], [z * 0.17, 0, -x * 0.17]] }), [torus(0.165, 0.014, 4, 12), c, [0, 0.2, 0], [PI / 2, 0, 0]]]
const gelas = (c, x, y, z, t = 0.15) => [[putaran([[0, 0], [0.04, 0], [0.052, t], [0.046, t], [0.04, 0.02], [0, 0.02]], 14), '#eaf4f8', [x, y, z]], [cyl(0.045, 0.039, t * 0.7, 12), c, [x, y + t * 0.4, z]]]
const mejaMakan = (c, k) => [[rbox(1.3, 0.06, 0.75, 0.03, 2), c, [0, 0.56, 0]], [rbox(1.16, 0.05, 0.6, 0.01), '#7a5a42', [0, 0.51, 0]], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [cyl(0.035, 0.028, 0.5, 8), '#5a4a42', [a * 0.54, 0.25, b * 0.27]]), ...grup(kursi(k), [-0.33, 0, 0.64]), ...grup(kursi(k), [0.33, 0, -0.64]), ...gelas('#c8702a', 0.08, 0.59, -0.1), ...gelas('#e0482e', -0.5, 0.59, -0.2, 0.19), [putaran([[0, 0], [0.07, 0], [0.13, 0.07], [0.12, 0.075], [0.06, 0.02], [0, 0.02]], 18), '#fff6df', [-0.2, 0.59, 0.08]], [ball(0.1, 12, 8), '#f1c65a', [-0.2, 0.63, 0.08], [0, 0, 0], [1, 0.3, 1]], [rbox(0.16, 0.05, 0.1, 0.012), '#ffffff', [0.38, 0.61, 0.14]]]
const tiang = (t, c) => [[cyl(0.045, 0.055, t, 10), c, [0, t / 2, 0]], [cyl(0.11, 0.13, 0.07, 14), c, [0, 0.03, 0]], [ball(0.06, 10, 8), c, [0, t, 0]]]
const roda = (r, x, y, z) => grup([[torus(r, r * 0.16, 8, 24), '#2c2a33'], [torus(r * 0.84, r * 0.06, 6, 24), '#c9ced6'], [cyl(r * 0.18, r * 0.18, 0.09, 12), '#c9ced6', [0, 0, 0], [PI / 2, 0, 0]], ...[0, 1, 2, 3].map((i) => [cyl(0.011, 0.011, r * 1.7, 5), '#c9ced6', [0, 0, 0], [0, 0, i * PI / 4]])], [x, y, z])
const gerobak = (c, c2) => [[rbox(1.7, 0.55, 0.8, 0.05, 2), c, [0, 0.68, 0]], ...[-1, 1].map((s) => [rbox(1.4, 0.32, 0.02, 0.008), c2, [0, 0.68, s * 0.402]]), [rbox(1.78, 0.07, 0.88, 0.03), '#f4e7cf', [0, 0.98, 0]], ...[-1, 1].flatMap((a) => [-1, 1].map((b) => [cyl(0.028, 0.028, 0.86, 8), '#e8ddc8', [a * 0.78, 1.42, b * 0.33]])),
  [rbox(1.94, 0.07, 1.1, 0.03), c2, [0, 1.86, 0]], ...Array.from({ length: 8 }, (_, i) => [new THREE.CylinderGeometry(0.121, 0.121, 0.03, 12, 1, false, -PI / 2, PI), i % 2 ? '#fff6df' : c, [-0.85 + i * 0.243, 1.83, 0.55], [PI / 2, 0, 0]]), ...[-1, 1].flatMap((s) => roda(0.3, s * 0.52, 0.3, 0.46)), ...roda(0.3, -0.52, 0.3, -0.46), ...roda(0.3, 0.52, 0.3, -0.46), [pipa([[0.85, 0.85, -0.3], [1.12, 0.9, -0.3], [1.12, 0.9, 0.3], [0.85, 0.85, 0.3]], 0.024, { seg: 12, sisi: 7 }), '#8a5a33'],
  ...grup(ALAT.K(), [-0.48, 1.015, 0], [0, 0, 0], 0.75), ...gelas('#b9642a', 0.02, 1.015, 0.15), ...gelas('#4fae3a', 0.17, 1.015, 0.08), ...[0.42, 0.66].map((x, i) => [putaran([[0, 0], [0.095, 0], [0.1, 0.02], [0.1, 0.22], [0.07, 0.25], [0.075, 0.29], [0, 0.29]], 16), i ? '#f2b632' : '#e6745a', [x, 1.015, 0]])]
const karungnya = (c) => grup(karung(c, '#f6ecd2'), [0, 0, 0], [0, 0, 0], 1.5)
const peti = (c, c2) => [[box(0.64, 0.46, 0.64), c2, [0, 0.24, 0]], ...[0.09, 0.25, 0.41].flatMap((y, i) => [-1, 1].flatMap((s) => [[box(0.72, 0.13, 0.05), i % 2 ? c2 : c, [0, y, s * 0.335]], [box(0.05, 0.13, 0.72), i % 2 ? c2 : c, [s * 0.335, y, 0]]])), ...[-0.24, -0.08, 0.08, 0.24].map((x) => [box(0.15, 0.04, 0.7), c, [x, 0.49, 0]]), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => [box(0.08, 0.5, 0.08), c, [a * 0.33, 0.25, b * 0.33]]))]
const drum = (c) => [[putaran([[0, 0], [0.26, 0], [0.275, 0.02], [0.27, 0.05], [0.27, 0.24], [0.285, 0.26], [0.27, 0.28], [0.27, 0.49], [0.285, 0.51], [0.27, 0.53], [0.27, 0.71], [0.28, 0.74], [0.265, 0.76], [0.25, 0.73], [0, 0.73]], 24), c], [cyl(0.04, 0.04, 0.03, 10), '#d5dae0', [0.13, 0.74, 0.06]], [cyl(0.025, 0.025, 0.03, 8), '#d5dae0', [-0.14, 0.74, -0.04]]]
const batu = (c, n = 1) => [[kusut(0.5, c, n, { kasar: 0.34, terang: 0.07 }), { k: 0.1 }, [0, 0.2, 0], [0, n * 2, 0], [1.15, 0.85, 1]], [kusut(0.28, c, n + 4, { kasar: 0.34, terang: 0.07 }), { k: 0.1 }, [0.54, 0.07, 0.2], [0, n, 0]], [kusut(0.17, c, n + 7, { kasar: 0.34, terang: 0.07 }), { k: 0.1 }, [-0.47, 0.04, 0.35], [0, n * 4, 0]]]
const rumah = (d, a, w = 2.2) => [[box(w, 1.5, 1.6), d, [0, 0.75, 0]], [box(w + 0.12, 0.16, 1.72), '#8d8378', [0, 0.08, 0]], [cone(1, 0.95, 4).rotateY(PI / 4), a, [0, 2.0, 0], [0, 0, 0], [w * 0.86, 1, 1.42]], [box(w * 1.2, 0.07, 1.98), a, [0, 1.53, 0]], [rbox(0.34, 0.09, 0.34, 0.02), a, [0, 2.44, 0]],
  [box(0.58, 1.02, 0.04), '#f3e6cc', [0, 0.52, 0.81]], [box(0.46, 0.94, 0.05), '#6b4630', [0, 0.48, 0.82]], [ball(0.03, 8, 6), '#ffd86a', [0.15, 0.48, 0.86]], ...[-1, 1].flatMap((s) => [[box(0.52, 0.52, 0.04), '#f3e6cc', [s * w * 0.31, 0.92, 0.81]], [box(0.42, 0.42, 0.05), '#ffe7a0', [s * w * 0.31, 0.92, 0.82]], [box(0.025, 0.42, 0.06), '#f3e6cc', [s * w * 0.31, 0.92, 0.825]], [box(0.42, 0.025, 0.06), '#f3e6cc', [s * w * 0.31, 0.92, 0.825]]])]
const sampan = (c, buah) => [[pipa([[-1.5, 0.3, 0], [-1, 0.06, 0], [0, 0, 0], [1, 0.06, 0], [1.5, 0.3, 0]], [0.03, 0.3, 0.42, 0.3, 0.03], { seg: 26, sisi: 14, tebal: 0.62 }), c], [pipa([[-1.05, 0.235, 0], [0, 0.2, 0], [1.05, 0.235, 0]], [0.16, 0.34, 0.16], { seg: 18, sisi: 12, tebal: 0.24 }), '#5a3a26'],
  ...buah.flatMap((w, i) => [[0, 0, 0], [0.19, 0.04, 0], [-0.17, 0.05, 0], [0.03, 0.17, 0], [0.02, -0.16, 0], [0.02, 0.01, 1]].map(([x, z, y]) => [ball(0.105, 12, 9), w, [-0.58 + i * 0.56 + x, 0.33 + y * 0.13, z]])), [pipa([[0.7, 0.3, 0.3], [1.3, 0.45, 0.62]], 0.022, { seg: 3, sisi: 6 }), '#c9a06a'], [pipa([[1.25, 0.44, 0.6], [1.6, 0.52, 0.78]], [0.04, 0.09], { seg: 5, sisi: 8, tebal: 0.25 }), '#c9a06a']]
/** penjor: bambu melengkung dengan janur berjuntai */
const janur = () => {
  const t = [[0, 0, 0], [0, 1.4, 0], [0.12, 2.3, 0], [0.55, 2.85, 0], [1.05, 2.75, 0], [1.3, 2.35, 0]], k = new THREE.CatmullRomCurve3(t.map((p) => new THREE.Vector3(...p)))
  return [[pipa(t, [0.06, 0.05, 0.035, 0.016], { seg: 26, sisi: 8, atas: [0, 0, 1] }), '#e3cc7e'], ...Array.from({ length: 11 }, (_, i) => { const p = k.getPointAt(0.5 + i * 0.048); return [daun([p.toArray(), [p.x + 0.02, p.y - 0.18, p.z + 0.05], [p.x, p.y - 0.42 - (i % 2) * 0.12, p.z + 0.02]], 0.045, 6), i % 2 ? '#f6e27a' : '#c9d65a'] }), ...[0, 1, 2].map((i) => [daun([[1.3, 2.35, 0], [1.3 + (i - 1) * 0.1, 2.1, 0.04], [1.3 + (i - 1) * 0.16, 1.78, 0]], 0.055, 6), i % 2 ? '#f6e27a' : '#dfd968']), [ball(0.07, 12, 9), '#e0a03a', [1.3, 2.3, 0]], ...[0.5, 0.9].map((y) => [torus(0.062, 0.02, 6, 14), '#c8432f', [0, y, 0], [PI / 2, 0, 0]])]
}

// tema: alas tanah, ubin lantai, badan & permukaan meja, langit; malam = lampu hangat; hias(h) menaruh pemandangan di luar dapur
const T = {
  tenda: {
    alas: '#4b4a57', ubin: ['#c9a27a', '#bd946a'], badan: '#2f6fb0', atas: '#f4e7cf', langit: '#1c1b3a', sinar: ['#ffe2b0', 2.3], hemi: ['#8d8ed0', '#5a4636', 1.5],
    hias: (h) => { h.kain(['#f28c28', '#1f63b5'], 'PECEL & NASGOR'); h.bohlam('#ffd98a'); h.p(gerobak('#e0452f', '#ffd23d'), -3, 2, PI / 2); h.p(mejaMakan('#e9c46a', '#2fa36b'), h.w + 1.2, 1.5, PI / 2); h.p(mejaMakan('#e9c46a', '#d8432f'), h.w + 1.2, 5, PI / 2); h.p(pohon(), -3.4, -2.5); h.p(pohon('#3f8a4c'), h.w + 2, -3); for (let i = -4; i < h.w / 2 + 3; i++) h.p([[box(1.1, 0.02, 0.16), '#f2efe2', [0, 0.01, 0]]], i * 2, h.h + 2) },
  },
  angkringan: {
    alas: '#6f5a4a', ubin: ['#a9735a', '#9c674f'], badan: '#7b4a2b', atas: '#e7c38f', langit: '#241a33', sinar: ['#ffd69a', 2.2], hemi: ['#9a82c0', '#5a3c2a', 1.4],
    hias: (h) => { h.bohlam('#ffc864'); h.p(tugu(), h.w / 2 - 0.5, -5.2, 0, 1.15); h.p(gerobak('#8a5a33', '#d9a864'), -3, 3, PI / 2); for (const [x, z] of [[-3, 6], [h.w + 1.3, 2], [h.w + 1.3, 5.4]]) h.p([[box(1.9, 0.03, 1.5), '#c9483a', [0, 0.02, 0]], [box(1.6, 0.032, 1.2), '#e6b45a', [0, 0.022, 0]], [cyl(0.34, 0.34, 0.2, 12), '#7b4a2b', [0, 0.13, 0]], [cyl(0.05, 0.04, 0.12, 8), '#a8502a', [0.1, 0.29, 0]], [cyl(0.05, 0.04, 0.12, 8), '#a8502a', [-0.12, 0.29, 0.06]]], x, z); h.p(rumah('#d9c6a4', '#8a4030'), -3, -3.6); h.p(rumah('#c9d4c4', '#7a3a2a'), h.w + 1.6, -3.6) },
  },
  kantin: {
    alas: '#7fb069', ubin: ['#dfe9f0', '#c9dae6'], badan: '#e0a03a', atas: '#fdf6e6', langit: '#9fd6f2', sinar: ['#fff4dc', 2.9], hemi: ['#dff2ff', '#8a9a6a', 1.7],
    hias: (h) => { h.p([[box(h.w + 3, 2.1, 0.3), '#f6e7b8', [0, 1.05, 0]], [box(h.w + 3.4, 0.25, 0.9), '#c8503a', [0, 2.2, 0.1]], ...[-2, -1, 1, 2].map((i) => [box(1.3, 0.8, 0.06), '#7cc4e8', [i * h.w * 0.21, 1.25, 0.18]]), [box(1.9, 1, 0.06), '#2f6b52', [0, 1.2, 0.18]], [box(1.1, 0.05, 0.02), '#ffffff', [-0.2, 1.4, 0.22]], [box(0.8, 0.05, 0.02), '#ffffff', [-0.3, 1.2, 0.22]]], h.w / 2 - 0.5, -2.4); h.p([...tiang(3.4, '#e6edf2'), [box(0.9, 0.28, 0.02), '#e0302c', [0.48, 3.2, 0]], [box(0.9, 0.28, 0.02), '#ffffff', [0.48, 2.92, 0]]], -2.4, -1.2); for (const z of [1.5, 4.8]) { h.p(mejaMakan('#f3d9a4', '#3f86c8'), h.w + 1.2, z, PI / 2); h.p(mejaMakan('#f3d9a4', '#e06a3a'), -2.4, z + 1, PI / 2) } },
  },
  stasiun: {
    alas: '#8a8078', ubin: ['#d8c6a8', '#c9b492'], badan: '#3f7a5a', atas: '#f1e6cc', langit: '#e8b98a', sinar: ['#ffe0b4', 2.8], hemi: ['#ffe6cc', '#7a6a58', 1.5], rel: true,
    hias: (h) => { const t = h.D.c.indexOf('|') % h.D.w; for (const s of [-1, 1]) { h.p([[box(5, 1.9, 0.5), '#efe2c2', [0, 0.95, 0]], [box(5.4, 0.2, 1.6), '#9a4632', [0, 2.05, 0.4]], ...[-1, 0, 1].map((i) => [box(0.7, 1.1, 0.06), '#5a8a9a', [i * 1.5, 0.8, 0.27]])], t + s * 4.6, -2.6) } h.p([...tiang(1.9, '#e8e4da'), [box(0.3, 0.55, 0.16), '#2a2a33', [0, 1.9, 0]], [ball(0.09), '#ff4a3a', [0, 2.02, 0.09]], [ball(0.09), '#4ade80', [0, 1.78, 0.09]]], t - 1.1, -1.4); h.p(peti('#a9774a', '#8a5a33'), -2.2, 2); h.p(peti('#b5834f', '#8a5a33'), -2.5, 3); h.p(karungnya('#d8c49a'), -2.1, 5); h.p(pohon('#8a9a3c', '#a9b04a'), h.w + 2, -2); h.p(mejaMakan('#c9a06a', '#3f7a5a'), h.w + 1.3, 4, PI / 2) },
  },
  kapal: {
    alas: null, cair: ['#1c6f96', '#3aa0c0'], ubin: ['#c08a52', '#b17c46'], badan: '#e9eef2', atas: '#c9935a', langit: '#8fcbe6', sinar: ['#fff6e0', 3], hemi: ['#e2f4ff', '#3a7a9a', 1.6], goyang: true,
    hias: (h) => { h.p([[rbox(h.w + 1.6, 0.9, h.h + 1.6, 0.3), '#2f6fb0', [0, -0.55, 0]], [rbox(h.w + 1.9, 0.16, h.h + 1.9, 0.06), '#f4f0e4', [0, -0.13, 0]]], h.w / 2 - 0.5, h.h / 2 - 0.5); h.p([...tiang(4.2, '#8a5a33'), [cyl(0.035, 0.035, 3.4, 8), '#8a5a33', [0, 3.25, 0.06], [0, 0, PI / 2]], [cyl(0.03, 0.03, 3.2, 8), '#8a5a33', [0, 1.72, 0.06], [0, 0, PI / 2]], ...[['#fff6e2', 2.99], ['#fff6e2', 2.73], ['#e0482e', 2.48], ['#fff6e2', 2.23], ['#fff6e2', 1.97]].map(([w, y], i) => [rbox(3, 0.285, 0.03, 0.008), w, [0, y, 0.1 + Math.sin(((i + 0.5) / 5) * PI) * 0.16], [(i - 2) * 0.3, 0, 0]])], h.w / 2 - 0.5, -1.1); h.p(drum('#c8763a'), -1, -1, 0, 0.8); h.p(drum('#3f86a8'), h.w, -1, 0, 0.8); h.p([[torus(0.3, 0.1, 7, 14), '#ffffff', [0, 0.35, 0]], [torus(0.3, 0.105, 7, 5, 0.8), '#e0302c', [0, 0.35, 0]]], -1.05, 4, PI / 2); for (const [x, z, s] of [[-6, -5, 1.4], [h.w + 5, -6, 1.8]]) h.p([[ball(1.9, 20, 12), '#ecd9a2', [0.2, -0.12, 0.1], [0, 0, 0], [1.15, 0.2, 0.95]], [kusut(1.4, '#4f9a5c', 3), TAJUK(0.05), [0, 0, 0], [0, 0, 0], [1, 0.55, 0.8]], [kusut(0.9, '#68b06a', 6), TAJUK(0.05), [0.95, 0, 0.3], [0, 0, 0], [1, 0.5, 0.8]], ...grup(kelapa(), [-0.5, 0.55, 0.3], [0, 0.6, 0], 0.5), ...grup(kelapa(), [0.5, 0.45, 0.5], [0, 2.6, 0], 0.4)], x, z, 0, s, -0.75) },
  },
  terapung: {
    alas: null, cair: ['#3a7a62', '#5aa37e'], ubin: ['#c99a62', '#ba8a54'], badan: '#8a5230', atas: '#efd9ae', langit: '#f4c98e', sinar: ['#ffe2b0', 2.8], hemi: ['#fff0d6', '#4a7a5a', 1.6],
    hias: (h) => { const t = 7; for (const [a, b] of [[-0.5, t - 0.5], [t + 0.5, h.w - 0.5]]) h.p([[rbox(b - a + 0.5, 0.8, h.h + 1, 0.25), '#7a4526', [0, -0.5, 0]], [rbox(b - a + 0.6, 0.12, h.h + 1.1, 0.05), '#d9a25a', [0, -0.11, 0]]], (a + b) / 2, h.h / 2 - 0.5); h.p(sampan('#9a5a30', ['#ff8a2a', '#e0302c', '#7cc44a']), -3, 1.5, 0.5, 1, -0.5); h.p(sampan('#6b4a78', ['#ffd23d', '#8e5ad0', '#ff8a2a']), h.w + 2, 5.6, 1.2, 1, -0.5); h.p(sampan('#3f7a8a', ['#7cc44a', '#ffd23d', '#e0302c']), h.w + 2.4, 1, -0.4, 1, -0.5); for (const x of [-2.5, 3, h.w - 4, h.w + 2]) h.p([...rumah(['#d9b27a', '#c9836a', '#8ab0a0'][Math.abs(Math.round(x)) % 3], '#7a4030'), ...[-0.8, 0.8].map((k) => [cyl(0.07, 0.07, 1, 5), '#5a3a26', [k, -0.45, 0.6]])], x, -3.4, 0, 0.9, 0.1); h.p(kelapa(), -4, -2.4) },
  },
  pabrik: {
    alas: '#7d8590', ubin: ['#b9c0c8', '#aab2bb'], badan: '#d8603a', atas: '#eef1f4', langit: '#c3ccd6', sinar: ['#fff6ea', 2.7], hemi: ['#eef4fa', '#6a7078', 1.6],
    hias: (h) => { h.p([[box(h.w + 3, 2.3, 0.3), '#a8523a', [0, 1.15, 0]], ...Array.from({ length: 5 }, (_, i) => [box(1.5, 0.8, 0.06), '#ffe7a8', [(i - 2) * h.w * 0.2, 1.5, 0.18]])], h.w / 2 - 0.5, -2.4); for (const x of [1, h.w - 2]) h.p([[cyl(0.4, 0.5, 4, 12), '#9a9fa8', [0, 2, 0]], [cyl(0.42, 0.42, 0.3, 12), '#d8432f', [0, 3.6, 0]]], x, -3.6); for (let i = 0; i < 3; i++) { h.p(drum(['#3f86a8', '#e0a03a', '#58a05a'][i]), -2, 1 + i * 1.1); h.p(peti('#c99a5a', '#9a6a3a'), h.w + 1, 1.5 + i * 1.5) } for (let i = 0; i < 4; i++) h.p(geoParts('kerupuk_g'), h.w + 1 + (i % 2) * 0.2, 1.5 + Math.floor(i / 2) * 1.5, i, 1.1, 0.5) },
  },
  puncak: {
    alas: '#5f9a52', ubin: ['#d6e4e8', '#c2d6dd'], badan: '#8a6a4a', atas: '#f2e4c6', langit: '#cfe0e4', sinar: ['#f4faff', 2.4], hemi: ['#f0f8fa', '#5a8a5a', 1.9], kabut: [14, 40],
    hias: (h) => { for (let b = 0; b < 3; b++) { h.p([[rbox(40, 0.5, 1.5, 0.12), b % 2 ? '#7a5a3c' : '#86643f', [0, -0.16, 0]], [rbox(40, 0.1, 1.5, 0.05), b % 2 ? '#6fae58' : '#67a552', [0, 0.1, 0]]], h.w / 2, -2.6 - b * 1.3, 0, 1, b * 0.42 - 0.05); for (let i = 0; i < 15; i++) h.p([[kusut(0.52, (b + i) % 2 ? '#3f8a38' : '#4b9a42', b * 9 + i), TAJUK(0.12), [0, 0.14, 0], [0, i, 0], [1.4, 0.8, 1]], [kusut(0.3, '#6cbb54', b + i * 3), TAJUK(0.2), [0.3, 0.4, 0.06], [0, 0, 0], [1.3, 0.7, 0.9]]], -7 + i * 1.85 + (b % 2) * 0.6, -2.6 - b * 1.3, 0, 0.9, b * 0.42) } for (const [x, z, s] of [[-2.4, 0, 1], [-3.2, 3, 1.2], [-2.3, 6, 0.9], [h.w + 1.6, -1.4, 1.2]]) h.p(cemara(), x, z, 0, s); h.p(mejaMakan('#c9a06a', '#d8603a'), h.w + 1.3, 3.5, PI / 2); h.p([[cone(6.5, 5.4, 22), '#7fa4a0', [0, 2, 0]], [cone(4.6, 3.6, 18), '#8fb2aa', [4, 1.2, 1]], [putaran([[1.9, 0], [1.6, 0.42], [1.4, 0.2], [0.8, 1.1], [0, 1.72]], 22), '#eef6f6', [0, 3.05, 0]]], h.w / 2 + 3, -13) },
  },
  hajatan: {
    alas: '#8fae62', ubin: ['#e6cfa6', '#dabd8c'], badan: '#8e2f5a', atas: '#fbeccb', langit: '#ffd9a8', sinar: ['#fff0cc', 2.8], hemi: ['#fff2dc', '#8a8a5a', 1.6],
    hias: (h) => { h.kain(['#e0529a', '#ffe27a', '#ffffff'], 'SELAMAT BERBAHAGIA'); h.p(janur(), -2.1, -0.5, PI); h.p(janur(), h.w + 1.1, -0.5); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { h.p(kursi('#d8432f'), h.w + 1 + a * 0.8, 1 + b * 1.3); h.p(kursi('#2f86c8'), -2.2 - a * 0.8, 1.2 + b * 1.3) } for (const s of [-2.8, h.w + 1.8]) h.p([[box(0.8, 1.9, 0.7), '#2a2a33', [0, 0.95, 0]], ...[0.5, 1.3].map((y) => [cyl(0.27, 0.27, 0.06, 14), '#55555f', [0, y, 0.36], [PI / 2, 0, 0]])], s, -2.2); h.p(kelapa(), -4.4, -3) },
  },
  kawah: {
    alas: null, cair: ['#ff5a1a', '#ffb43a'], menyala: true, ubin: ['#6d5f66', '#62555c'], badan: '#8a3a2a', atas: '#e2cdb4', langit: '#3a1a22', sinar: ['#ffc89a', 2.3], hemi: ['#ff9a6a', '#7a2a1a', 1.5],
    hias: (h) => { h.p([[rbox(h.w + 1.4, 1, 4.2, 0.3), '#4a3e44', [0, -0.56, 0]]], h.w / 2 - 0.5, 1); h.p([[rbox(h.w + 1.4, 1, 4, 0.3), '#4a3e44', [0, -0.56, 0]]], h.w / 2 - 0.5, 7.4); h.p([[rbox(5.2, 1, 4, 0.2), '#4a3e44', [0, -0.57, 0]]], 1.2, 4); h.p([[rbox(5.2, 1, 4, 0.2), '#4a3e44', [0, -0.57, 0]]], h.w - 2.2, 4); h.p([[putaran([[7.4, -1.4], [5.4, 0.1], [3.9, 1.6], [2.7, 3.1], [2, 4.3], [1.75, 4.55], [1.45, 4.4], [1.3, 4]], 34), '#4a2a30', [0, 0, 0]]], h.w / 2 - 0.5, -12); h.nyala([[cyl(1.5, 1.5, 0.1, 26), '#ff8a2a', [0, 4.3, 0]], [cyl(0.9, 0.9, 0.11, 22), '#ffd257', [0, 4.31, 0]], ...[[-0.75, 0], [-0.1, 1], [0.62, 2]].map(([q, n]) => [pipa([[1.7, 4.5], [2.03, 4.3], [2.72, 3.1], [3.92, 1.6], [5.42, 0.1]].slice(0, n === 1 ? 5 : 4).map(([r, y], i) => { const t = q + Math.sin(i * 1.7 + n) * 0.09; return [Math.sin(t) * r, y, Math.cos(t) * r] }), [0.2, 0.26, 0.2, 0.12], { seg: 24, sisi: 8, tebal: 0.4, atas: [0, 0.6, 0.8] }), n === 1 ? '#ff7a1f' : '#ff5f16'])], h.w / 2 - 0.5, -12); for (const [x, z, s] of [[-2.6, 0, 1.3], [-3, 4, 1], [-2.4, 7.5, 1.4], [h.w + 2, 1, 1.2], [h.w + 2, 6, 1.1], [3, -3, 1.3], [h.w - 3, -3.4, 1.6]]) h.p(batu('#54464c', x + z), x, z, x, s, -0.5) },
  },
}
function tugu() { return [[box(1.6, 0.3, 1.6), '#e8e2d2', [0, 0.15, 0]], [box(1.1, 0.9, 1.1), '#fdfaf0', [0, 0.75, 0]], [box(1.25, 0.12, 1.25), '#d9a72e', [0, 1.22, 0]], [cyl(0.28, 0.45, 2, 8), '#fdfaf0', [0, 2.25, 0]], [cyl(0.36, 0.36, 0.1, 8), '#d9a72e', [0, 3.2, 0]], [cone(0.26, 0.8, 8), '#d9a72e', [0, 3.6, 0]]] }
function geoParts(id) { return [[geoBahan(id), null, [0, 0, 0]]] }
export const TEMA = T

// rupa tiap dapur. sinar & langit & pantul = [warna, kuat]; hangat = cahaya lampu; lantai: ubin | papan | batu | bata; atas: teraso | kayu;
// tanah: rumput | paving | aspal; udara = [jenis, warna, banyak, cepat] (0 debu/kunang-kunang, 1 daun, 2 bara)
const RUPA = {
  tenda: { sinar: ['#b4bff0', 0.46], langit: ['#8c93cc', 0.44], pantul: ['#a8703c', 0.3], hangat: ['#ffc27a', 1.15], malam: true, lantai: 'ubin', atas: 'teraso', tanah: 'paving', tanahan: ['#56556a', '#605d72', '#4d4c60'], udara: [0, '#ffc874', 26, 0.6] },
  angkringan: { sinar: ['#bdb6ea', 0.42], langit: ['#9a98c0', 0.42], pantul: ['#9a5530', 0.32], hangat: ['#ffbe6c', 1.15], malam: true, lantai: 'bata', atas: 'kayu', tanah: 'paving', tanahan: ['#6f5c66', '#7c666c', '#61505d'], udara: [0, '#ffcf70', 30, 0.5] },
  kantin: { sinar: ['#fff3da', 1.0], langit: ['#c6dcf6', 0.54], pantul: ['#a8b088', 0.34], awan: 0.3, lantai: 'ubin', atas: 'teraso', tanah: 'rumput', tanahan: ['#93b573', '#86a968', '#a1c181'], bunga: ['#ffffff', '#ffd23d', '#ff8fb0'], udara: [1, '#a9cc6a', 14, 0.9] },
  stasiun: { sinar: ['#ffe0b8', 1.0], langit: ['#d4c6e0', 0.5], pantul: ['#a8805c', 0.38], awan: 0.25, lantai: 'ubin', atas: 'teraso', tanah: 'paving', tanahan: ['#a59686', '#b0a190', '#998a7a'], udara: [1, '#e0a33c', 18, 1] },
  kapal: { sinar: ['#fff4da', 1.06], langit: ['#bcdff6', 0.54], pantul: ['#6a9ab0', 0.38], awan: 0.28, lantai: 'papan', atas: 'kayu' },
  terapung: { sinar: ['#ffe0b2', 1.0], langit: ['#f2dfca', 0.5], pantul: ['#869a74', 0.38], awan: 0.26, lantai: 'papan', atas: 'kayu', udara: [1, '#f2a6c0', 18, 0.8] },
  pabrik: { sinar: ['#fff3e2', 0.96], langit: ['#cbd8ec', 0.54], pantul: ['#90909a', 0.36], awan: 0.3, lantai: 'ubin', atas: 'teraso', tanah: 'paving', tanahan: ['#8b929d', '#959ca7', '#808792'] },
  puncak: { sinar: ['#fff4de', 0.96], langit: ['#d2e4f6', 0.58], pantul: ['#84a878', 0.36], awan: 0.4, lantai: 'batu', atas: 'kayu', tanah: 'rumput', tanahan: ['#7fa868', '#729c5e', '#8db676'], bunga: ['#ffffff', '#c79bff', '#ffd23d'], udara: [1, '#a2c980', 16, 0.9] },
  hajatan: { sinar: ['#ffebc8', 1.02], langit: ['#f6e0d2', 0.5], pantul: ['#a8ac70', 0.36], awan: 0.24, lantai: 'ubin', atas: 'teraso', tanah: 'rumput', tanahan: ['#a3b876', '#96ac6a', '#b1c485'], bunga: ['#ff8fc4', '#ffffff', '#ffb52e'], udara: [1, '#ff9ccb', 26, 0.9] },
  kawah: { sinar: ['#ffd6b8', 0.8], langit: ['#b49aa6', 0.46], pantul: ['#ff7a3a', 0.36], hangat: ['#ff8c40', 0.62], lantai: 'batu', atas: 'teraso', udara: [2, '#ffa040', 46, 1] },
}

function tekstur(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
const geser = (w, l, s = 0) => '#' + C.set(w).offsetHSL(0, s, l).getHexString(), C = new THREE.Color()
/** keping lantai bersudut miring, permukaannya di y = 0: 8 verteks, 10 segitiga */
function keping(w, d, b = 0.022, sudut = null) {
  const a = sudut ?? [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], n = a.length, cx = a.reduce((t, p) => t + p[0], 0) / n, cz = a.reduce((t, p) => t + p[1], 0) / n, p = [], m = [], ix = []
  for (const [x, z] of a) { const l = Math.hypot(x - cx, z - cz), k = (l - b * 1.45) / l; p.push(cx + (x - cx) * k, 0, cz + (z - cz) * k); m.push(0, 1, 0) }
  for (const [x, z] of a) { const l = Math.hypot(x - cx, z - cz); p.push(x, -b * 0.9, z); m.push(((x - cx) / l) * 0.75, 0.66, ((z - cz) / l) * 0.75) }
  for (let i = 1; i < n - 1; i++) ix.push(0, i + 1, i); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i, j, j + n, i, j + n, i + n) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); g.setIndex(ix); return g
}
const KEPING = new Map(), kp = (w, d, b) => { const k = w + '_' + d + '_' + b; if (!KEPING.has(k)) KEPING.set(k, keping(w, d, b)); return KEPING.get(k) }

// ---------- isi halaman: kecil-kecil, banyak, dan sangat murah ----------
const TEGAK = (g) => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g }
const rumput = (w, n) => { const t = []; for (let i = 0; i < 5; i++) { const a = i * 1.26 + n, r = 0.05 + acakan(i + n) * 0.06, h = 0.13 + acakan(i * 3 + n) * 0.13, x = Math.cos(a) * r, z = Math.sin(a) * r, c = Math.cos(a + 1.57) * 0.024, d = Math.sin(a + 1.57) * 0.024; t.push([[x + c, -0.02, z + d], [x - c, -0.02, z - d], [x * 2.2, h, z * 2.2], geser(w, -0.05 + acakan(i * 7 + n) * 0.13)]) } return TEGAK(sisiRata(t.flatMap(([a, b, c, w]) => [[a, b, c, w], [b, a, c, w]]))) }
const bunga = (w, n) => { const t = [], r = 0.065; for (let i = 0; i < 6; i++) { const a = (i * PI) / 3 + n, b = a + PI / 3; t.push([[Math.cos(b) * r, 0.17, Math.sin(b) * r], [Math.cos(a) * r, 0.17, Math.sin(a) * r], [0, 0.15, 0], i % 2 ? w : geser(w, -0.06)], [[Math.cos(b) * r * 0.42, 0.182, Math.sin(b) * r * 0.42], [Math.cos(a) * r * 0.42, 0.182, Math.sin(a) * r * 0.42], [0, 0.19, 0], w === '#ffd23d' || w === '#ffb52e' ? '#c8702a' : '#ffc832']) } t.push([[-0.01, 0, 0], [0.01, 0, 0], [0, 0.16, 0], '#4a8a3a']); return TEGAK(sisiRata(t)) }
const semak = (w, n, bintik) => [[kusut(0.36, w, n), TAJUK(0.15), [0, 0.18, 0], [0, n, 0], [1.1, 0.85, 1]], [kusut(0.25, geser(w, 0.04), n + 2), TAJUK(0.18), [0.3, 0.13, 0.1]], [kusut(0.22, geser(w, -0.02), n + 5), TAJUK(0.15), [-0.27, 0.12, 0.14]], ...(bintik ? Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + n, r = 0.16 + 0.14 * acakan(i + n); return [new THREE.OctahedronGeometry(0.035, 0), bintik, [Math.cos(a) * r, 0.43 - r * 0.45, Math.sin(a) * r]] }) : [])]
const pot = (c, n) => [[putaran([[0, 0], [0.14, 0], [0.19, 0.26], [0.215, 0.27], [0.215, 0.32], [0.17, 0.32], [0.16, 0.27], [0, 0.27]], 10), c], [kusut(0.24, '#4f9a3c', n), TAJUK(0.25), [0, 0.5, 0], [0, n, 0], [1, 1.1, 1]], [kusut(0.15, '#68b44c', n + 3), TAJUK(0.3), [0.12, 0.68, 0.05]]]
const genangan = (n) => { const s = Array.from({ length: 9 }, (_, i) => { const a = (-i / 9) * PI * 2, r = 0.42 + acakan(i + n) * 0.3; return [Math.cos(a) * r * 1.3, Math.sin(a) * r] }); return keping(0, 0, 0.03, s) }

function halaman(D, k, tema, isi, rintang) {
  const [x0, x1, z0, z1] = [-11, D.w + 10, -12, D.h + 5], Y = -0.11, tris = [], W = k.tanahan, dekat = (x, z, r) => x > -1.1 - r && x < D.w + 0.1 + r && z > -1.1 - r && z < D.h + 0.1 + r, bebas = (x, z, r = 0.5) => !dekat(x, z, r) && !rintang.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r)
  const gel = (x, z) => sinus(x * 0.35) * sinus(z * 0.42 + 1) * 0.5 + 0.5, sinus = Math.sin
  if (k.tanah === 'rumput') {
    const S = 1.05, nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S), T = (i, j) => { const x = x0 + (i + (acakan(i * 7 + j * 31) - 0.5) * 0.62) * S, z = z0 + (j + (acakan(i * 13 + j * 17) - 0.5) * 0.62) * S; return [x, Y + (dekat(x, z, 1) ? 0 : (acakan(i * 3 + j * 41) - 0.35) * 0.17), z] }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = T(i, j), b = T(i + 1, j), c = T(i, j + 1), d = T(i + 1, j + 1); for (const t of (i + j) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) { const g = gel(t[0][0], t[0][2]) + (acakan(i * 5 + j * 11 + tris.length) - 0.5) * 0.7; tris.push([...t, geser(g > 0.72 ? W[2] : g > 0.32 ? W[0] : W[1], (acakan(tris.length) - 0.5) * 0.022)]) } }
    isi.push([sisiRata(tris), { k: 0 }])
    let n = 0; for (let i = 0; i < 900 && n < k.banyak; i++) { const x = x0 + 4 + acakan(i * 1.7) * (x1 - x0 - 8), z = z0 + 5 + acakan(i * 2.3 + 4) * (z1 - z0 - 6), g = gel(x * 2.3, z * 2.1); if (!bebas(x, z, 0.1)) continue; const q = acakan(i * 3.1)
      if (q < 0.7 && g > 0.25) { isi.push([rumput(geser(W[q < 0.35 ? 1 : 2], 0, 0.05), i), { g: 0.5, t: 0.25, k: 0 }, [x, Y, z], [0, i, 0], 1.1 + q * 1.1]); n++ } else if (q < 0.9 && g > 0.5) { const w = k.bunga[Math.floor(gel(x, z) * 2.99)]; for (let j = 0; j < 3; j++) isi.push([bunga(w, i + j), { g: 0.35, t: 0.2, k: 0 }, [x + (acakan(i + j) - 0.5) * 0.5, Y, z + (acakan(i + j * 5) - 0.5) * 0.5], [0, j, 0], 1.25 + acakan(j + i) * 0.6]); n += 2 } else if (q > 0.965) isi.push([kusut(0.09 + acakan(i) * 0.07, '#b9b4a6', i, { detail: 0 }), { k: 0.1 }, [x, Y + 0.02, z]]) }
    for (let i = 0, n = 0; i < 90 && n < 11; i++) { const x = x0 + 4.5 + acakan(i * 5.7 + 2) * (x1 - x0 - 9), z = z0 + 6.5 + acakan(i * 3.9 + 1) * (z1 - z0 - 8.5); if (!bebas(x, z, 0.55)) continue; rintang.push([x, z, 0.5]); n++; isi.push([rakit(semak(geser(W[1], -0.1, 0.02), i, n % 2 ? k.bunga[n % 3] : null), { celah: 0.9 }), null, [x, Y, z], [0, i, 0], 0.85 + acakan(i) * 0.45]) }
    // jalan setapak dari batu pijakan
    const celah = [0.3, 0.42, 0.55, 0.68, 0.8].map((q) => q * D.h).sort((a, b) => rintang.filter(([x, z, r]) => x > D.w && Math.abs(z - a) < r + 0.3).length - rintang.filter(([x, z, r]) => x > D.w && Math.abs(z - b) < r + 0.3).length)[0]
    for (let i = 0; i < 9; i++) { const x = D.w + 0.9 + i * 0.62, z = celah + Math.sin(i * 0.9) * 0.3; if (!rintang.some(([a, b, q]) => Math.hypot(a - x, b - z) < q)) isi.push([kp(0.52, 0.42, 0.04), '#cfc8b8', [x, Y + 0.05, z], [0, i * 1.3, 0]]) }
  } else if (k.tanah === 'paving') {
    isi.push([new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), { w: geser(W[2], -0.07), k: 0 }, [(x0 + x1) / 2, Y - 0.02, (z0 + z1) / 2]])
    const P = 1.24, L = 0.62, lihat = (x, z) => x > x0 + 2 && x < x1 - 2 && z > z0 + 5
    for (let j = 0, z = z0; z < z1; z += L, j++) for (let x = x0 + (j % 2) * P * 0.5; x < x1; x += P) { if (x > 0 && x < D.w - 1 && z > 0 && z < D.h - 1 || !lihat(x, z)) continue; const a = acakan(x * 3.3 + z * 7.1); isi.push([kp(P - 0.035, L - 0.035, 0.02), { w: geser(W[a > 0.66 ? 2 : a > 0.3 ? 0 : 1], (acakan(x * 9 + z) - 0.5) * 0.025), k: k.malam ? 0.34 : 0.12 }, [x, Y + (acakan(x + z * 5) - 0.5) * 0.012, z]]) }
    for (let i = 0, n = 0; i < 260 && n < k.banyak * 0.3; i++) { const x = x0 + 4 + acakan(i * 1.7) * (x1 - x0 - 8), z = z0 + 6 + acakan(i * 2.3 + 4) * (z1 - z0 - 7); if (!bebas(x, z, 0)) continue; n++; isi.push(i % 3 ? [new THREE.CircleGeometry(0.07, 4).rotateX(-PI / 2), { w: ['#d98a35', '#b5742c', '#8a9a3c'][i % 3], k: 0 }, [x, Y + 0.02, z], [0.1, i, 0.1], [1, 1, 0.55]] : [rumput('#6f9a48', i), { g: 0.4, t: 0.25, k: 0 }, [x, Y, z], [0, i, 0], 0.8]) }
    for (let i = 0, n = 0; i < 40 && n < 3; i++) { const x = -6 + acakan(i * 4.1) * (D.w + 11), z = -3.5 + acakan(i * 2.9 + 1) * (D.h + 6); if (!bebas(x, z, 0.6)) continue; n++; rintang.push([x, z, 0.8]); isi.push([genangan(i), { w: geser(W[2], 0.05), k: 1 }, [x, Y + 0.018, z], [0, i, 0]]) }
  }
  const gp = ['#c8603a', '#e0a03a', '#4f86b0']; if (k.tanah) [[-1.25, D.h + 0.2], [D.w + 0.3, D.h + 0.2], [-1.25, -1.05], [D.w + 0.3, -1.05]].forEach(([x, z], i) => { if (!rintang.some(([a, b, q]) => Math.hypot(a - x, b - z) < q * 0.8)) isi.push([rakit(pot(gp[i % 3], i * 5 + 1)), null, [x, Y, z], [0, i, 0], 1.1]) })
}

export function buatDapur(D, id, low, rupa = buatRupa(low)) {
  const a = T[id] ?? T.tenda, k = { banyak: low ? 90 : 190, ...(RUPA[id] ?? RUPA.tenda) }, root = new THREE.Group(), kapal = new THREE.Group(), buang = [], mat = rupa.utama, U = rupa.U
  root.add(kapal); rupa.bersihkan()
  const punya = (x) => (buang.push(x), x)
  const jala = (g, m = mat, ke = kapal, bayang = true) => { const o = new THREE.Mesh(punya(g), m); if (bayang) berbayang(o); ke.add(o); return o }
  const padat = [], lantai = [], lampu = [], sumber = [], rintang = []

  // ----- lantai -----
  const jembatan = [], ban = [], nat = geser(a.ubin[1], -0.13), LK = { ubin: 0.5, papan: 0.22, batu: 0.16, bata: 0.14 }[k.lantai] + (D.acara.k === 'licin' ? 0.4 : 0)
  const simpang = (i, j) => [i * 0.5 + (i % 2 ? (acakan(i * 5 + j * 9) - 0.5) * 0.26 : 0), j * 0.5 + (j % 2 ? (acakan(i * 11 + j * 3) - 0.5) * 0.26 : 0)] // sudut batu alam
  D.c.forEach((c, t) => {
    const [x, z] = D.pusat(t); if (c === ' ') return
    if (c === '=') { jembatan.push([x, z]); return }
    if (c === '|') { lantai.push([box(1, 0.1, 1), '#6a5f58', [x, -0.09, z]], ...Array.from({ length: 16 }, (_, i) => [new THREE.IcosahedronGeometry(0.05 + acak(i + z) * 0.03, 0), ['#8d837a', '#7a7068', '#9c9288'][i % 3], [x + (acak(i * 3 + z * 7) - 0.5) * 0.94, -0.035, z + (acak(i * 5 + z * 3) - 0.5) * 0.94], [i, i, 0]]), ...[-0.25, 0.25].map((q) => [rbox(0.92, 0.07, 0.2, 0.015), '#7a5230', [x, -0.015, z + q]]), ...[-1, 1].flatMap((s) => [[box(0.11, 0.03, 1), '#8b929b', [x + s * 0.3, 0.025, z]], [box(0.05, 0.06, 1), '#a9b1ba', [x + s * 0.3, 0.055, z]], [box(0.085, 0.022, 1), '#dde3ea', [x + s * 0.3, 0.085, z]]])); return }
    lantai.push([box(1, 0.1, 1), { w: nat, k: 0.05 }, [x, -0.066, z]])
    if (c === '<' || c === '>') { ban.push([x, z, c]); return }
    if (!D.lantai(t) && c !== 'X') return
    const w = (n, l = 0.022) => ({ w: geser(a.ubin[(x + z) % 2], (acakan(x * 7.3 + z * 3.9 + n) - 0.5) * l), k: LK })
    if (k.lantai === 'papan') for (let i = 0; i < 3; i++) { const q = (x + i * 2 + z) % 3 === 0 ? 0.25 : 0; lantai.push(...(q ? [[kp(0.49, 0.322, 0.014), w(i, 0.05), [x - 0.25, 0, z - 0.333 + i * 0.333]], [kp(0.49, 0.322, 0.014), w(i + 4, 0.05), [x + 0.25, 0, z - 0.333 + i * 0.333]]] : [[kp(0.99, 0.322, 0.014), w(i, 0.05), [x, 0, z - 0.333 + i * 0.333]]])) }
    else if (k.lantai === 'bata') for (let i = 0; i < 4; i++) for (const s of [-1, 1]) lantai.push([kp(0.482, 0.234, 0.016), w(i * 3 + s, 0.05), [x + s * 0.25, 0, z - 0.375 + i * 0.25]])
    else if (k.lantai === 'batu') for (const i of [-1, 0]) for (const j of [-1, 0]) { const s = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([p, q]) => simpang(x * 2 + i + p, z * 2 + j + q)), cx = s.reduce((t, p) => t + p[0], 0) / 4, cz = s.reduce((t, p) => t + p[1], 0) / 4; lantai.push([keping(0, 0, 0.022, s.map(([p, q]) => [cx + (p - cx) * 0.955 - cx, cz + (q - cz) * 0.955 - cz])), w(i * 3 + j, 0.05), [cx, 0, cz]]) }
    else { lantai.push([kp(0.985, 0.985, 0.018), w(0), [x, 0, z]]); if (id === 'kantin' || id === 'hajatan' || id === 'stasiun') lantai.push([kp(0.2, 0.2, 0.01), { w: { kantin: '#6f9fd0', hajatan: '#c86a8c', stasiun: '#4f8a6c' }[id], k: LK }, [x + 0.5, 0.006, z + 0.5], [0, PI / 4, 0]]) }
  })
  // jembatan papan, bergoyang sebelum putus
  const gJ = jembatan.length ? punya(rakit([0, 1, 2, 3].map((i) => [rbox(0.225, 0.07, 0.94, 0.02), i % 2 ? '#d9a25a' : '#c98f48', [-0.375 + i * 0.25, -0.03, 0]]).concat([-1, 1].map((s) => [rbox(1, 0.05, 0.07, 0.02), '#8a5a30', [0, 0.01, s * 0.42]])))) : null
  const mJ = jembatan.map(([x, z]) => { const o = berbayang(new THREE.Mesh(gJ, mat)); o.position.set(x, 0, z); kapal.add(o); return o })
  // lantai berjalan: alasnya diam, tanda panahnya yang bergeser dan mengecil di kedua ujung
  const jalur = []
  for (const [x, z, c] of ban) {
    lantai.push([box(1, 0.02, 0.94), { w: '#3f4655', k: 0.3 }, [x, 0, z]], ...[-1, 1].map((s) => [rbox(1, 0.05, 0.06, 0.02), '#e8b62c', [x, 0.01, z + s * 0.47]]))
    const j = jalur.find((q) => q.z === z && q.c === c); if (j) { j.a = Math.min(j.a, x); j.b = Math.max(j.b, x) } else jalur.push({ z, c, a: x, b: x })
  }
  let mBan = null
  if (ban.length) { const n = jalur.reduce((t, j) => t + (j.b - j.a + 1) * 2, 0); mBan = new THREE.InstancedMesh(punya(rakit([...[-1, 1].map((s) => [rbox(0.34, 0.02, 0.09, 0.008), { w: '#ffd23d', k: 0.3 }, [0, 0.016, s * 0.115], [0, s * 0.74, 0]]), ...[-0.25].map((x) => [box(0.02, 0.012, 0.86), '#2c313c', [x, 0.012, 0]])], { celah: 0 })), mat, n); mBan.frustumCulled = false; kapal.add(mBan); buang.push(mBan) }

  // ----- meja dan alat -----
  const H = TINGGI, MO = new THREE.Matrix4(), nos = geser(a.badan, -0.13)
  const atasnya = (x, z, w, n = 0) => {
    const g = (q, l = 0.02) => ({ w: geser(w, (acakan(x * 3.7 + z * 8.3 + q) - 0.5) * l), k: k.atas === 'kayu' ? 0.22 : 0.42 })
    if (k.atas === 'kayu' && !n) return [-1, 0, 1].map((i) => [rbox(1.02, 0.1, 0.338, 0.022), g(i, 0.045), [x, H - 0.05, z + i * 0.34]])
    const t = [[rbox(1.015, 0.1, 1.015, 0.035), g(0), [x, H - 0.05, z]]]; if (!n && !low) for (let i = 0; i < 7; i++) t.push([new THREE.CircleGeometry(0.018 + acakan(i + x) * 0.022, 4).rotateX(-PI / 2), { w: geser(w, i % 3 ? -0.11 : 0.05), k: 0.42 }, [x + (acakan(i * 5 + x * 3 + z) - 0.5) * 0.86, H + 0.0012, z + (acakan(i * 7 + z * 5 + x) - 0.5) * 0.86], [0, i * 2, 0], [1, 1, 0.7]])
    return t
  }
  const badan = (x, z, c = a.badan, atas = a.atas, n = 0) => padat.push([box(1, H - 0.08, 1), c, [x, (H - 0.08) / 2, z]], [box(1.006, 0.03, 1.006), n ? geser(c, -0.12) : nos, [x, H - 0.112, z]], ...atasnya(x, z, atas, n))
  const sumbu = new THREE.Vector3(0, 1, 0)
  const taruh = (bagian, x, y, z, r = 0, s = 1) => bagian.forEach(([g, c, p = [0, 0, 0], q = [0, 0, 0], k = 1]) => { const v = new THREE.Vector3(...p).multiplyScalar(s).applyAxisAngle(sumbu, r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(sumbu, r).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...q)))); padat.push([g, c, [x + v.x, y + v.y, z + v.z], [e.x, e.y, e.z], typeof k === 'number' ? k * s : k.map((n) => n * s)]) })
  // sisi petak tempat orang berdiri: alat dihadapkan ke sana
  const hadap = (t) => { const [x, z] = D.pusat(t); for (const [dx, dz, r] of [[0, 1, 0], [1, 0, PI / 2], [-1, 0, -PI / 2], [0, -1, PI]]) { const u = (z + dz) * D.w + x + dx; if (x + dx >= 0 && x + dx < D.w && z + dz >= 0 && z + dz < D.h && '.<>'.includes(D.c[u])) return r } return 0 }
  // pintu lemari di tiap sisi yang menghadap lantai
  const muda = '#' + new THREE.Color(a.badan).offsetHSL(0, -0.03, 0.06).getHexString(), tua = '#' + new THREE.Color(a.badan).offsetHSL(0, 0, -0.1).getHexString()
  const sisi = (x, z) => [[0, 1, 0], [1, 0, PI / 2], [-1, 0, -PI / 2], [0, -1, PI]].filter(([dx, dz]) => x + dx >= 0 && x + dx < D.w && z + dz >= 0 && z + dz < D.h && '.<>|='.includes(D.c[(z + dz) * D.w + x + dx]))
  const pintu = (x, z) => { for (const [, , r] of sisi(x, z)) taruh([[rbox(0.84, 0.4, 0.035, 0.014), muda, [0, 0.345, 0.5]], [box(0.24, 0.032, 0.035), '#e9dcc0', [0, 0.47, 0.528]], [box(0.98, 0.09, 0.02), tua, [0, 0.055, 0.5]]], x, 0, z, r) }
  const luarnya = (x, z) => [[0, 1, 0, z === D.h - 1], [1, 0, PI / 2, x === D.w - 1]].filter((q) => q[3]) // sisi luar yang terlihat kamera
  const panel = (x, z) => { for (const [, , r] of luarnya(x, z)) taruh([[rbox(0.86, 0.4, 0.03, 0.014), muda, [0, 0.33, 0.5]], [box(1, 0.1, 0.02), tua, [0, 0.05, 0.5]]], x, 0, z, r) }
  D.c.forEach((c, t) => {
    const [x, z] = D.pusat(t); if (D.lantai(t) || c === ' ') return
    const r = hadap(t); if (!'#GXoKWBS'.includes(c)) panel(x, z)
    if (c === '#') return badan(x, z, a.badan, a.badan, 1)
    if (c === 'G') { badan(x, z); taruh([[cyl(0.27, 0.27, 0.01, 24), '#120d1c', [0, 0.27, 0.51], [PI / 2, 0, 0]], [box(0.54, 0.27, 0.01), '#120d1c', [0, 0.135, 0.51]], [torus(0.285, 0.035, 8, 20, PI), '#ffd23d', [0, 0.27, 0.515]], ...[-1, 1].flatMap((s) => [[cyl(0.035, 0.035, 0.27, 8), '#ffd23d', [s * 0.285, 0.135, 0.515]], [ball(0.032, 10, 8), '#c8ff6a', [s * 0.09, 0.27, 0.52], [0, 0, 0], [1, 1.25, 0.3]], [ball(0.016, 8, 6), '#120d1c', [s * 0.09, 0.27, 0.53], [0, 0, 0], [0.6, 1.8, 0.3]]])], x, 0, z, r); return }
    if (c === 'X') {
      padat.push([putaran([[0, 0], [0.31, 0], [0.33, 0.02], [0.4, 0.68], [0.43, 0.7], [0.43, 0.74], [0.385, 0.74], [0.37, 0.66], [0.33, 0.34], [0, 0.34]], 28), '#5d6b7a', [x, 0, z]], [putaran([[0.405, 0.6], [0.45, 0.69], [0.455, 0.755], [0.39, 0.765], [0.36, 0.7]], 28), '#2b3038', [x, 0, z]], [putaran([[0.3535, 0.24], [0.3655, 0.35]], 28), '#ffd23d', [x, 0, z]])
      taruh([[ball(0.33, 16, 10), '#2b3038', [0, 0.36, 0], [0, 0, 0], [1, 0.35, 1]], [new THREE.IcosahedronGeometry(0.1, 1), '#f3efe4', [0.12, 0.5, 0.08], [1, 2, 0]], [new THREE.IcosahedronGeometry(0.08, 0), '#dfe6ee', [-0.16, 0.5, -0.06], [0, 1, 2]], [pipa([[-0.1, 0.5, 0.17], [0, 0.56, 0.1], [0.06, 0.5, 0.0]], [0.02, 0.05, 0.015], { seg: 8, sisi: 7, tebal: 0.5 }), '#ffd93b'], [pipa([[0.0, 0.56, 0.1], [-0.08, 0.53, 0.02], [-0.1, 0.47, -0.02]], [0.045, 0.035, 0.01], { seg: 8, sisi: 7, tebal: 0.5 }), '#f2c52c'], [ball(0.05, 10, 8), '#c8432f', [0.06, 0.49, -0.17]]], x, 0, z, r); return
    }
    if (c === 'o') {
      padat.push([box(0.9, 0.5, 0.9), '#8a5a30', [x, 0.25, z]], ...[-1, 1].flatMap((s) => [[box(0.98, 0.15, 0.05), '#b87f46', [x, 0.1, z + s * 0.47]], [box(0.05, 0.15, 0.98), '#b87f46', [x + s * 0.47, 0.1, z]], ...[-1, 1].map((q) => [box(0.09, 0.66, 0.09), '#a8713d', [x + s * 0.445, 0.33, z + q * 0.445]])]), ...[-1, 1].flatMap((s) => [[box(1, 0.16, 0.08), '#c98f50', [x, 0.6, z + s * 0.46]], [box(0.08, 0.16, 1), '#c98f50', [x + s * 0.46, 0.6, z]], [box(1, 0.1, 0.05), '#c98f50', [x, 0.28, z + s * 0.48]], [box(0.05, 0.1, 1), '#c98f50', [x + s * 0.48, 0.28, z]]]), [box(0.86, 0.05, 0.86), '#7a4d28', [x, 0.52, z]])
      const b = D.buah[t]; padat.push([geoBahan(b), null, [x, 0.54, z], [0, r + 0.4, 0], 1.45]); return
    }
    if ('KWB'.includes(c)) {
      badan(x, z, '#59616e', '#3b414c', 1)
      if (c === 'B') taruh(ALAT.B(), x, H, z, r)
      else {
        padat.push([cyl(0.2, 0.22, 0.02, 20), '#1b1e25', [x, H + 0.01, z]], [torus(0.15, 0.02, 7, 20), '#4aa8ff', [x, H + 0.022, z], [PI / 2, 0, 0]], ...[0, PI / 2].map((q) => [box(0.74, 0.022, 0.03), '#14161c', [x, H + 0.038, z], [0, q, 0]]), [torus(0.3, 0.014, 6, 24), '#14161c', [x, H + 0.036, z], [PI / 2, 0, 0]])
        taruh(ALAT[c](), x, H + 0.05, z, r)
      }
      // kenop dan pintu oven
      taruh([...[-0.3, -0.1, 0.1, 0.3].map((p, i) => [cyl(0.042, 0.048, 0.035, 10), i === 1 || i === 2 ? '#e8432f' : '#c2c9d2', [p, 0.555, 0.512], [PI / 2, 0, 0]]), [rbox(0.78, 0.36, 0.03, 0.014), '#434a55', [0, 0.27, 0.5]], [box(0.54, 0.2, 0.02), '#1d2028', [0, 0.235, 0.513]], [box(0.46, 0.012, 0.012), '#ff8a3a', [0, 0.16, 0.522]], [cyl(0.014, 0.014, 0.58, 8), '#c2c9d2', [0, 0.4, 0.545], [0, 0, PI / 2]], ...[-1, 1].map((s) => [box(0.02, 0.02, 0.05), '#c2c9d2', [s * 0.26, 0.4, 0.525]])], x, 0, z, r)
      return
    }
    if (c === 'S') {
      badan(x, z, '#d8432f', '#ffd23d', 1)
      const panah = (q) => [-1, 1].map((s) => [rbox(0.26, 0.016, 0.075, 0.006), '#d8432f', [0.08 + s * 0.083, 0.032, q], [0, s * -0.72, 0]])
      taruh([[rbox(0.84, 0.03, 0.84, 0.014, 2), '#fff3c4', [0, 0.012, 0]], ...panah(-0.16), ...panah(0.06), ...panah(0.28), [cyl(0.15, 0.165, 0.035, 24), '#3a2a22', [-0.27, 0.042, -0.25]], [putaran([[0.14, 0], [0.138, 0.03], [0.115, 0.085], [0.06, 0.122], [0, 0.13]], 24), '#ffb81f', [-0.27, 0.06, -0.25]], [cyl(0.012, 0.012, 0.05, 8), '#c9ced6', [-0.27, 0.2, -0.25]], [ball(0.026, 10, 8), '#fff0b8', [-0.27, 0.225, -0.25]]], x, H, z, r)
      for (const [, , q] of sisi(x, z)) taruh([[rbox(0.84, 0.4, 0.035, 0.014), '#e8624c', [0, 0.345, 0.5]], [box(0.98, 0.09, 0.02), '#a52c1d', [0, 0.055, 0.5]]], x, 0, z, q)
      return
    }
    badan(x, z); pintu(x, z)
    if (c === 'T') taruh(ALAT.T(), x, H, z, r)
    else if (c === 'C') taruh([...[-1, 1].flatMap((s) => [[rbox(0.84, 0.09, 0.08, 0.02, 2), '#d3dde7', [0, 0.03, s * 0.345 - 0.03]], [rbox(0.08, 0.09, 0.76, 0.02, 2), '#d3dde7', [s * 0.385, 0.03, -0.03]]]), [box(0.7, 0.02, 0.62), '#58b8e0', [0, 0.035, -0.03]], [cyl(0.05, 0.06, 0.03, 14), '#e2eaf2', [0, 0.085, -0.375]], [pipa([[0, 0.08, -0.375], [0, 0.34, -0.375], [0, 0.44, -0.28], [0, 0.38, -0.17], [0, 0.31, -0.16]], 0.027, { seg: 18, sisi: 10, atas: [1, 0, 0] }), '#e2eaf2'], ...[-1, 1].map((s) => [cyl(0.03, 0.035, 0.06, 10), s > 0 ? '#3f8fe0' : '#e0482e', [s * 0.14, 0.1, -0.375]]),
      ...[[-0.24, 0.12], [-0.16, 0.17], [-0.23, 0.2], [0.24, -0.15], [0.18, -0.2], [0.26, -0.22], [0.25, 0.16], [-0.12, 0.08]].map(([p, q], i) => [ball(0.045 + acak(i) * 0.03, 10, 8), '#ffffff', [p, 0.05, q], [0, 0, 0], [1, 0.62, 1]]), [rbox(0.15, 0.05, 0.1, 0.018, 2), '#ffd23d', [0.3, 0.1, 0.335], [0, 0.2, 0]], [rbox(0.15, 0.018, 0.1, 0.006), '#3f9a5a', [0.3, 0.132, 0.335], [0, 0.2, 0]]], x, H, z, r)
    else if (c === 'P') taruh([[rbox(0.86, 0.045, 0.86, 0.02, 2), '#58c08a', [0, 0.02, 0]], [rbox(0.74, 0.01, 0.74, 0.004), '#7bd6a6', [0, 0.042, 0]], ...[-1, 1].flatMap((s) => [-1, 1].map((q) => [cyl(0.022, 0.026, 0.3, 10), '#f4e7cf', [s * 0.36, 0.17, q * 0.36]])), ...[-1, 1].map((s) => [cyl(0.016, 0.016, 0.72, 8), '#f4e7cf', [s * 0.36, 0.3, 0], [PI / 2, 0, 0]])], x, H, z, r)
    else if (c === 'D') taruh([[rbox(0.84, 0.035, 0.84, 0.014), '#9a6f38', [0, 0.018, 0]], ...[-1, 1].flatMap((s) => [[rbox(0.9, 0.1, 0.06, 0.02, 2), '#c3934f', [0, 0.045, s * 0.42]], [rbox(0.06, 0.1, 0.9, 0.02, 2), '#c3934f', [s * 0.42, 0.045, 0]]])], x, H, z, r)
    else if (c === 'F') taruh([[rbox(0.64, 0.024, 0.64, 0.01, 2), '#e0302c', [0, 0.01, 0]], [rbox(0.5, 0.028, 0.5, 0.01), '#ffffff', [0, 0.012, 0]], [putaran([[0.17, 0], [0.17, 0.006], [0.135, 0.006], [0.135, 0]], 24), '#e0302c', [0, 0.027, 0]]], x, H, z, r)
  })

  // ----- pemandangan -----
  const luar = new THREE.Group(), ng = [], dekat = []; root.add(luar)
  // tiap hiasan dirakit dulu (celahnya digelapkan sendiri), lalu digabung dengan yang lain
  const h = {
    D, w: D.w, h: D.h,
    p: (b, x, z, r = 0, s = 1, y = 0) => { const g = rakit(b); g.computeBoundingSphere(); const q = g.boundingSphere; if (q.radius * s < 3.2 && y > -0.3) rintang.push([x, z, Math.min(1.5, q.radius * s * 0.72)]); (a.goyang && x >= -2 && x <= D.w + 2 ? dekat : ng).push([g, null, [x, y - (k.tanah ? 0.1 : 0), z], [0, r, 0], s]) },
    nyala: (b, x, z, r = 0, s = 1, y = 0) => ng.push([rakit(b.map(([g, w, ...o]) => [g, { w, n: 1 }, ...o]), { celah: 0 }), null, [x, y, z], [0, r, 0], s]),
    bohlam: (w) => {
      const N = Math.ceil((D.w + 2) / 6) * 6, y = (x) => 2.02 + Math.abs(((((x % 6) + 6) % 6) - 3) / 3) ** 2 * 0.42, L = (D.w + 2) / N, kx = (i) => i * L - 1.5
      for (let i = 0; i <= N; i++) { if (i % 6) { ng.push([ball(0.085, 10, 7), { w, n: 1 }, [kx(i), y(i) - 0.11, -1.3]], [cyl(0.03, 0.035, 0.06, 7), '#4a4048', [kx(i), y(i) - 0.02, -1.3]]); lampu.push([kx(i), y(i) - 0.11, -1.3]); sumber.push([kx(i), -1.1, 1.5, 0.26]) } else ng.push([cyl(0.04, 0.05, 2.6, 8), '#5a4a42', [kx(i), 1.2, -1.3]], [ball(0.06, 8, 6), '#5a4a42', [kx(i), 2.5, -1.3]]) }
      for (let i = 0; i < N; i += 6) ng.push([pipa(Array.from({ length: 13 }, (_, k) => [kx(i + k / 2), y(i + Math.min(5.999, k / 2)), -1.3]), 0.013, { seg: 20, sisi: 4 }), '#2a2430'])
    },
    kain: (ws, tulis) => { const n = Math.ceil(D.w + 2), L = D.w + 2; for (let i = 0; i < n; i++) ng.push([box(L / n, 0.06, 1.5), ws[i % ws.length], [-1.5 + (i + 0.5) * (L / n), 2.55, -1.75], [0.35, 0, 0]], [new THREE.CylinderGeometry(L / n / 2, L / n / 2, 0.035, 16, 1, false, -PI / 2, PI), ws[i % ws.length], [-1.5 + (i + 0.5) * (L / n), 2.28, -1.045], [PI / 2, 0, 0], [1, 1, 0.7]]); const t = punya(tekstur(1024, 128, (x, w, q) => { x.fillStyle = ws[0]; x.fillRect(0, 0, w, q); x.strokeStyle = '#fff6df'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, q - 16); x.fillStyle = '#fff6df'; x.font = '800 78px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(tulis, w / 2, q / 2 + 6, w - 60) })); const o = new THREE.Mesh(punya(new THREE.PlaneGeometry(Math.min(8, D.w * 0.62), Math.min(8, D.w * 0.62) / 8)), punya(new THREE.MeshBasicMaterial({ map: t }))); o.position.set(D.w / 2 - 0.5, 1.5, -0.98); root.add(o); const pl = Math.min(8, D.w * 0.62); ng.push([rbox(pl + 0.1, pl / 8 + 0.1, 0.05, 0.02), '#fff6df', [D.w / 2 - 0.5, 1.5, -1.02]]); for (const q of [-1, 1]) ng.push([cyl(0.016, 0.016, 0.5, 6), '#6b5a4a', [D.w / 2 - 0.5 + q * pl * 0.42, 1.5 + pl / 16 + 0.24, -1.02]]); for (const x of [-1.5, D.w + 0.5]) ng.push([cyl(0.045, 0.055, 2.3, 10), '#e8e4da', [x, 1.15, -1.1]], [cyl(0.045, 0.055, 2.85, 10), '#e8e4da', [x, 1.42, -2.4]]) },
  }
  a.hias(h)
  // lentera di tiang: malam jadi hangat
  if (k.malam) {
    const tl = [[-1.35, D.h * 0.38], [D.w + 0.35, D.h * 0.62], [-1.35, D.h + 0.35], [D.w + 0.35, D.h + 0.35]], g = rakit([[cyl(0.035, 0.05, 1.75, 8), '#3a3038', [0, 0.87, 0]], [cyl(0.1, 0.13, 0.08, 10), '#3a3038', [0, 0.04, 0]], [cyl(0.13, 0.1, 0.24, 6), { w: '#ffc766', n: 1 }, [0, 1.86, 0]], [cone(0.2, 0.15, 6), '#3a3038', [0, 2.05, 0]], [cyl(0.11, 0.11, 0.03, 6), '#3a3038', [0, 1.73, 0]]])
    for (const [x, z] of tl) { ng.push([g, null, [x, -0.1, z]]); lampu.push([x, 1.76, z]); rintang.push([x, z, 0.3]); sumber.push([x, z, 1.9, 0.95]) }
    for (const q of [0.22, 0.5, 0.78]) sumber.push([D.w * q - 0.5, D.h * 0.5 - 0.5, 3.5, 0.5])
  }
  if (a.menyala) D.c.forEach((c, t) => { if (c === ' ' || c === '=') { const [x, z] = D.pusat(t); sumber.push([x, z, 1.15, 0.22]) } })
  if (a.menyala) [0, 0.25, 0.5, 0.75, 1].forEach((q) => sumber.push([-1.2, q * D.h, 1.3, 0.2], [D.w + 0.2, q * D.h, 1.3, 0.2], [q * D.w, -1.2, 1.3, 0.2], [q * D.w, D.h + 0.2, 1.2, 0.2]))
  const tanah = []; if (k.tanah) { halaman(D, k, id, tanah, rintang); tanah.push([rbox(D.w + 0.42, 0.14, D.h + 0.42, 0.04), geser(a.ubin[1], -0.2), [D.w / 2 - 0.5, -0.1, D.h / 2 - 0.5]]) }

  const gD = rakit([...padat, ...dekat], { celah: 0 }); gelapkanDapur(gD, D); jala(gD)
  const gL = rakit(lantai, { celah: 0 }); jala(gL, mat, kapal, false)
  const gN = ng.length ? rakit(ng, { celah: 0 }) : null; if (gN) jala(gN, mat, luar)
  const gT = tanah.length ? rakit(tanah, { celah: 0 }) : null; if (gT) jala(gT, mat, luar, false)
  const pg = panggang([gD, gL, ...(gN ? [gN] : [])], D, sumber); punya(pg.t); U.uPeta.value = pg.t; U.uKotak.value.copy(pg.kotak)
  if (a.cair) { const o = jala(geoCair(D, low ? 1.15 : 0.95), rupa.cairan(a.cair[0], a.cair[1], a.menyala), root, false); o.position.y = -0.72; o.frustumCulled = false }
  const isiUdara = k.udara && rupa.udara(D, k.udara[0], k.udara[1], Math.round(k.udara[2] * (low ? 0.6 : 1)), k.udara[3]); if (isiUdara) root.add(isiUdara)
  if (lampu.length) root.add(rupa.pendar(lampu, k.hangat[0]))

  // ----- kereta -----
  let kereta = null, sinyal = null
  if (a.rel) {
    const x = D.c.indexOf('|') % D.w
    const rd = (z, r = 0.17) => [-1, 1].flatMap((s) => [[cyl(r, r, 0.07, 18), '#2b2b33', [s * 0.33, r + 0.09, z], [0, 0, PI / 2]], [cyl(r * 0.5, r * 0.5, 0.085, 12), '#c8432f', [s * 0.335, r + 0.09, z], [0, 0, PI / 2]]])
    kereta = jala(rakit([[rbox(0.78, 0.16, 2.9, 0.04), '#26323a', [0, 0.34, 3.35]], [putaran([[0, 0], [0.33, 0], [0.345, 0.03], [0.345, 1.75], [0.3, 1.82], [0, 1.84]], 22), '#2f6b4a', [0, 0.78, 2.95], [PI / 2, 0, 0]], ...[3.2, 3.8, 4.4].map((z) => [torus(0.348, 0.018, 6, 24), '#e8c04a', [0, 0.78, z]]), [cyl(0.29, 0.29, 0.03, 20), '#1d262c', [0, 0.78, 4.8], [PI / 2, 0, 0]], [putaran([[0.1, 0], [0.09, 0.26], [0.16, 0.38], [0.15, 0.42], [0.1, 0.4]], 18), '#1d262c', [0, 1.08, 4.45]], [ball(0.13, 14, 9), '#e8c04a', [0, 1.13, 3.75]], [cyl(0.12, 0.1, 0.1, 16), '#26323a', [0, 1.2, 4.72], [PI / 2, 0, 0]], [cyl(0.1, 0.1, 0.03, 16), '#fff3b0', [0, 1.2, 4.78], [PI / 2, 0, 0]], ...[-1, 0, 1].map((i) => [rbox(0.1, 0.26, 0.3, 0.02), '#c8432f', [i * 0.24, 0.22, 4.9 - Math.abs(i) * 0.1], [0.5, -i * 0.5, 0]]),
      [rbox(0.9, 1.05, 0.85, 0.06, 2), '#c8432f', [0, 0.93, 2.45]], [rbox(1.02, 0.09, 1.02, 0.04, 2), '#26323a', [0, 1.49, 2.45]], ...[-1, 1].map((s) => [box(0.02, 0.36, 0.46), '#ffe9a8', [s * 0.455, 1.14, 2.45]]), ...[-1, 1].map((s) => [box(0.24, 0.26, 0.02), '#ffe9a8', [s * 0.22, 1.22, 2.885]]), ...rd(4.35), ...rd(3.75), ...rd(3.1, 0.2), ...rd(2.45, 0.2), ...[-1, 1].map((s) => [rbox(0.03, 0.05, 1.5, 0.012), '#c9ced6', [s * 0.39, 0.3, 3.3]]),
      ...[0, -3, -6].flatMap((z) => [[rbox(0.9, 0.9, 2.7, 0.08, 2), z % 2 ? '#e8a03a' : '#c8432f', [0, 0.78, z]], [rbox(0.915, 0.12, 2.72, 0.03), '#f4ead2', [0, 0.52, z]], [rbox(0.98, 0.1, 2.84, 0.05, 2), '#f4ead2', [0, 1.26, z]], [cyl(0.03, 0.03, 0.34, 8), '#26323a', [0, 0.4, z + 1.5], [PI / 2, 0, 0]], ...rd(z + 0.95), ...rd(z + 0.55), ...rd(z - 0.55), ...rd(z - 0.95), ...[-0.95, -0.32, 0.32, 0.95].flatMap((k) => [-1, 1].flatMap((s) => [[box(0.015, 0.38, 0.46), '#f4ead2', [s * 0.45, 0.93, z + k]], [box(0.02, 0.3, 0.38), '#ffe9a8', [s * 0.455, 0.93, z + k]]]))])]), mat)
    kereta.position.x = x; kereta.visible = false
    sinyal = jala(new THREE.PlaneGeometry(1, D.h).rotateX(-PI / 2), punya(new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0, depthWrite: false })), kapal, false); sinyal.position.set(x, 0.06, D.h / 2 - 0.5)
  }
  const [lx, lz] = [D.w / 2 - 0.5, D.h / 2 - 0.5], matahari = new THREE.DirectionalLight('#ffffff', 1)
  matahari.position.set(lx - 5, 13, lz + 6); matahari.target.position.set(lx, 0, lz); matahari.castShadow = true; matahari.shadow.mapSize.setScalar(low ? 1024 : 2048); matahari.shadow.bias = -0.0008; matahari.shadow.normalBias = 0.035
  const s = Math.max(D.w, D.h) / 2 + 2; Object.assign(matahari.shadow.camera, { left: -s, right: s, top: s * 0.86, bottom: -s * 0.86, near: 1, far: 34 }); root.add(matahari, matahari.target)
  const warna = (u, [w, n]) => u.value.set(w).multiplyScalar(n); warna(U.uSinar, k.sinar); warna(U.uLangit, k.langit); warna(U.uTanah, k.pantul); warna(U.uHangat, k.hangat ?? ['#000000', 0]); U.uAwan.value = k.awan ?? 0; U.uArah.value.set(-5, 13, 6).normalize()
  const asli = [U.uSinar, U.uLangit, U.uTanah, U.uHangat].map((u) => u.value.clone())

  let gelap = 0
  return {
    root, kapal, langit: k.tanah ? geser(k.tanahan[0], -0.03) : a.menyala ? '#3a1a22' : a.cair[0], kabut: a.kabut ?? [30, 62], malam: !!k.malam,
    langkah(t, jam, dt, calm) {
      const k = D.acara.k, f = fase(D.acara, jam)
      U.uT.value = t % 3600; U.uAngin.value = calm ? 0 : 1
      if (mBan) { let i = 0; for (const j of jalur) { const n = (j.b - j.a + 1) * 2, L = n / 2, arah = j.c === '<' ? -1 : 1; for (let q = 0; q < n; q++) { const u = ((q * 0.5 + t * 1.9 * 0.5) % L + L) % L, x = arah > 0 ? j.a - 0.5 + u : j.b + 0.5 - u, s = Math.min(1, u * 4, (L - u) * 4); MO.makeRotationY(arah > 0 ? 0 : PI).scale(new THREE.Vector3(Math.max(0.01, s), 1, 1)).setPosition(x, 0, j.z); mBan.setMatrixAt(i++, MO) } } mBan.instanceMatrix.needsUpdate = true }
      if (a.goyang) { const r = f.aktif && k === 'oleng' ? Math.sin((f.r / D.acara.d) * PI) * (f.n % 2 ? 1 : -1) : 0; kapal.rotation.z += ((calm ? 0 : r * -0.085 + Math.sin(t * 0.9) * 0.008) - kapal.rotation.z) * Math.min(1, dt * 7); kapal.position.y = Math.sin(t * 1.1) * 0.03 }
      if (kereta) { kereta.visible = f.aktif; if (f.aktif) kereta.position.z = -9 + (f.r / D.acara.d) * (D.h + 21); sinyal.material.opacity = f.awas || f.aktif ? 0.28 + 0.24 * Math.sin(t * 14) : 0 }
      mJ.forEach((o, i) => { const turun = k === 'jembatan' && f.aktif; o.position.y += ((turun ? -1.3 : 0) - o.position.y) * Math.min(1, dt * 9); o.rotation.z = k === 'jembatan' && f.awas && !calm ? Math.sin(t * 26 + i) * 0.07 : 0; o.visible = o.position.y > -1.1 })
      const mau = k === 'lampu' && f.aktif ? 1 : k === 'lampu' && f.awas ? (Math.sin(t * 31) > 0.1 ? 0.85 : 0.1) : 0
      gelap += (mau - gelap) * Math.min(1, dt * (mau ? 22 : 9)); if (gelap < 0.001) gelap = 0
      U.uSinar.value.copy(asli[0]).multiplyScalar(1 - gelap * 0.95); U.uLangit.value.copy(asli[1]).multiplyScalar(1 - gelap * 0.84); U.uTanah.value.copy(asli[2]).multiplyScalar(1 - gelap * 0.84); U.uHangat.value.copy(asli[3]).multiplyScalar(1 - gelap)
      return gelap
    },
    dispose() { buang.forEach((o) => o.dispose()); rupa.bersihkan(); U.uPeta.value = rupa.kosong; matahari.shadow.map?.dispose(); matahari.dispose() },
  }
}
