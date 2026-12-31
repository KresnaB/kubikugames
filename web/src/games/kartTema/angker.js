// Hutan Angker: hutan malam berkabut yang lucu-seram
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, PI, INK } from '../kartProps.js'

const ORANYE = '#ff8a2b', KULIT = '#6d5a78', TUA = '#574766', KUNING = '#ffd86b', KAIN = '#f2f0ff'

// pohon gundul bermuka kaget, dahannya seperti tangan
const pohon = () => ({
  geo: bake([
    [cyl(0.75, 1.35, 6, 8), KULIT, [0, 2.9, 0]], ...ring(5, (a) => [[cone(0.55, 2, 5), TUA, [Math.cos(a) * 1.3, 0.4, Math.sin(a) * 1.3], [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]]]),
    ...both((s) => [[cyl(0.26, 0.48, 3.6, 6), KULIT, [s * 1.5, 6.3, 0], [0, 0, -s * 0.85]], [cyl(0.16, 0.26, 2.2, 5), TUA, [s * 2.9, 8.3, 0], [0, 0, -s * 0.1]], ...[-0.7, 0.1, 0.8].map((q) => [cone(0.16, 1.5, 4), TUA, [s * 2.9 - Math.sin(q) * 0.8, 9.6, 0], [0, 0, q]]), [cyl(0.12, 0.2, 1.7, 5), TUA, [s * 1.9, 5.9, 0.6], [0.7, 0, -s * 1.2]]]),
    [cyl(0.32, 0.7, 2.6, 6), KULIT, [0.15, 7, -0.1], [0, 0, -0.12]], [cone(0.3, 2, 5), TUA, [0.5, 8.9, -0.1], [0, 0, -0.3]], [cone(0.26, 0.9, 5), TUA, [0, 3.6, 1.3], [PI / 2, 0, 0]],
  ]),
  glow: bake([...both((s) => [[ball(0.34, 8, 6), KUNING, [s * 0.46, 4.5, 0.82], [0, 0, 0], [1, 1.35, 0.5]], [ball(0.13, 6, 5), INK, [s * 0.4, 4.45, 1.03]]]), [ball(0.42, 8, 6), '#ffb04a', [0, 2.5, 1.02], [0.1, 0, 0], [0.8, 1.2, 0.4]]]),
})
// hantu jemuran: seprai tertiup, bertambal, dijepit penjepit jemuran, kakinya kelihatan
// muka = arah wajah; rintangan bermuka di dua sisi supaya pembalap yang datang selalu ditatap
const seprai = (s = 1, muka = [0], maju = 0) => [
  [rbox(2.3 * s, 1.9 * s, 1.9 * s, 0.7 * s), KAIN, [0, 3.7 * s, 0]], [new THREE.CylinderGeometry(1.15 * s, 1.85 * s, 2.4 * s, 9), KAIN, [0, 2.1 * s, 0], [0, 0, 0], [1.1, 1, 0.85]],
  ...ring(8, (a) => [[cone(0.62 * s, 1.1 * s, 4), '#d9d3f5', [Math.cos(a) * 1.65 * s, 0.75 * s, Math.sin(a) * 1.25 * s], [PI, a, 0]]]),
  ...both((q) => [[cone(0.42 * s, 1.5 * s, 4), KAIN, [q * 1.8 * s, 2.9 * s, 0.25 * s], [0, 0, -q * 1.9]], [rbox(0.6 * s, 0.4 * s, 0.95 * s, 0.15 * s), '#e0533d', [q * 0.6 * s, 0.2 * s, 0.2 * s]], [box(0.18 * s, 0.7 * s, 0.24 * s), '#d9a066', [q * 0.7 * s, 4.75 * s, 0], [0, 0, -q * 0.2]]]),
  ...muka.flatMap((r) => [[-0.46, 3.8, 0.3, INK, 1.35], [0.46, 3.8, 0.3, INK, 1.35], [0, 3.2, 0.2, INK, 1], [-0.7, 3.3, 0.17, '#ffa9c4', 0.7], [0.7, 3.3, 0.17, '#ffa9c4', 0.7]].map(([x, y, q, c, t]) => { const z = 0.93 + maju; return [ball(q * s, 8, 6), c, [(x * Math.cos(r) + z * Math.sin(r)) * s, y * s, (z * Math.cos(r) - x * Math.sin(r)) * s], [0, r, 0], [1, t, 0.4]] })),
  [box(0.8 * s, 0.7 * s, 0.1), '#7fd6c2', [0.5 * s, 2 * s, 1.36 * s], [-0.2, 0.2, 0.2]],
]
const hantu = () => bake([...seprai(0.85), [cyl(0.05, 0.05, 1.4, 4), INK, [-1.75, 1.9, 0.3]]])
// labu bertumpuk dengan wajah menyala
const labuBuah = (x, y, z, r, c = ORANYE) => [...ring(6, (a) => [[ball(r * 0.62, 6, 5), c, [x + Math.cos(a) * r * 0.48, y + r * 0.72, z + Math.sin(a) * r * 0.48], [0, 0, 0], [1, 1.2, 1]]]), [cyl(r * 0.1, r * 0.18, r * 0.6, 5), '#5f8a3f', [x, y + r * 1.6, z], [0.2, 0, 0.25]]]
const wajah = (x, y, z, r) => [...both((s) => [[cone(r * 0.2, r * 0.32, 3), '#ffe98a', [x + s * r * 0.36, y + r * 0.95, z + r * 1.02], [0, 0, 0], [1, 1, 0.4]]]), [box(r * 0.72, r * 0.16, r * 0.12), '#ffe98a', [x, y + r * 0.5, z + r * 1.08]], ...both((s) => [[box(r * 0.16, r * 0.2, r * 0.12), '#ffe98a', [x + s * r * 0.34, y + r * 0.62, z + r * 1.04]]])]
const labu = () => ({ geo: bake([...labuBuah(0, 0, 0, 1.7), ...labuBuah(2.5, 0, -0.5, 1, '#ffa53d'), ...labuBuah(-2.1, 0, 0.4, 0.8, '#f0762a')]), glow: bake([...wajah(0, 0, 0, 1.7), ...wajah(2.5, 0, -0.5, 1)]) })
const lentera = () => ({
  geo: bake([[cyl(0.17, 0.26, 6.6, 6), '#4a3b58', [0, 3.2, 0], [0, 0, 0.07]], [cyl(0.12, 0.15, 2.2, 5), '#4a3b58', [0.7, 6.5, 0], [0, 0, 1.35]], [cone(0.85, 0.7, 6), '#4a3b58', [1.65, 6.2, 0]], [cyl(0.55, 0.55, 0.18, 6), '#4a3b58', [1.65, 4.6, 0]]]),
  glow: bake([[cyl(0.56, 0.44, 1.2, 6), '#ffc65a', [1.65, 5.3, 0]], [ball(0.3, 6, 5), '#fff6d0', [1.65, 5.3, 0.36]]]),
})
const nisan = () => bake([[-2, 0, 0.12, '#a9b0c4'], [0.2, 0.5, -0.1, '#949cb4'], [2.3, -0.2, 0.18, '#b7bdd0']].flatMap(([x, z, m, c], i) => [[rbox(1.4, 2 + i * 0.3, 0.5, 0.2), c, [x, 0.9, z], [0, 0, m]], [cyl(0.7, 0.7, 0.5, 10), c, [x - m * 1.9, 1.9 + i * 0.15, z], [PI / 2, 0, m]], [box(0.8, 0.14, 0.1), '#6a7088', [x, 1.5, z + 0.27], [0, 0, m]], [box(0.5, 0.14, 0.1), '#6a7088', [x, 1.1, z + 0.27], [0, 0, m]], [rbox(1.5, 0.5, 2, 0.2), '#7a5f48', [x, 0.05, z + 1.2]]]))
// cemara gelap penebal hutan di kejauhan (murah)
const cemara = () => bake([[cyl(0.4, 0.6, 2, 5), TUA, [0, 0.8, 0]], [cone(3, 6, 6), '#24493f', [0, 4.4, 0], [0, 0, 0.05]], [cone(2.1, 5, 6), '#2e5a4a', [0.2, 7.8, 0], [0, 0, -0.08]], [cone(0.9, 3, 5), '#24493f', [0.7, 10.6, 0], [0, 0, -0.5]]])
// rumah tua yang miring ke mana-mana
const rumah = () => bake([
  [box(17, 1.6, 14), '#4a3f5c', [0, 0.4, 0]], [box(13, 9, 10.5), '#8a78a8', [0, 5.6, 0], [0, 0, 0.06]], [box(9.4, 7.5, 8.4), '#9a88b8', [-1.1, 13.4, 0], [0, 0, -0.09]], [box(4.6, 11, 4.6), '#8a78a8', [6.2, 15, -1], [0, 0, -0.14]],
  [cone(10.6, 3.4, 4), '#3f3358', [-0.3, 11.2, 0], [0, PI / 4, 0.06], [1, 1, 0.84]], [cone(8, 6.4, 4), '#4a3b68', [-0.6, 20, 0], [0, PI / 4, -0.12], [1, 1, 0.92]], [cone(4.4, 7.4, 4), '#3f3358', [7.8, 23.8, -1], [0, PI / 4, -0.2]], [ball(0.6, 7, 6), KUNING, [8.6, 27.6, -1]],
  ...both((s) => [[box(2.3, 2.7, 0.4), '#ffd86b', [s * 4, 6.6, 5.35], [0, 0, 0.06 + s * 0.08]], [box(0.24, 2.8, 0.5), '#3f3358', [s * 4, 6.6, 5.4]], [box(2.4, 0.24, 0.5), '#3f3358', [s * 4, 6.6, 5.4]], [box(1.9, 2.3, 0.4), '#ffb04a', [-1.1 + s * 2.3, 14, 4.3], [0, 0, s * 0.14 - 0.09]], [cyl(0.25, 0.3, 5.4, 6), '#4a3f5c', [s * 3.2, 3.6, 7.6], [0, 0, s * 0.08]]]),
  [box(2.6, 4.6, 0.4), '#3a2c48', [0, 3.6, 5.4], [0, 0, 0.06]], [ball(0.24, 6, 5), KUNING, [0.8, 3.6, 5.7]], [box(8.4, 0.6, 3.6), '#3f3358', [0, 6.5, 7], [0.2, 0, 0.05]], [box(1.6, 2.2, 0.4), KUNING, [6, 16.6, 1.5], [0, 0, -0.14]],
  [box(1.8, 5, 1.8), '#7a5f6a', [-4.6, 20.6, -1.6], [0, 0, 0.16]], ...[0, 1, 2].map((i) => [box(5 - i * 0.6, 0.6, 1.4), '#6a5b80', [0, 0.3 + i * 0.5, 9.6 - i * 1.1]]),
])
// jalan tanah pucat dengan batu pijakan dan daun gugur
const setapak = (g, w, h, rnd) => {
  g.fillStyle = '#a3917f'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 46; i++) { g.fillStyle = ['#b3a08c', '#94826f', '#9d8c80'][i % 3]; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 24 + rnd() * 30, 14 + rnd() * 16, rnd() * 3, 0, 7); g.fill() }
  for (let i = 0; i < 40; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * 6); g.fillStyle = ['#d9772f', '#8a5a6a', '#c9a13a'][i % 3]; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(0, 0, 8, 4, 0, 0, 7); g.fill(); g.restore() }
}

export default {
  night: 1,
  sky: ['#0c1636', '#23506b', '#8fd0a8'], hemi: ['#dcecff', '#5f8a80', 2.2], sun: ['#d6ecff', 1.8, [50, 80, 50]], fog: ['#5a9490', 85, 430],
  ground: ['#38604f', '#2f5348', '#4f7f58'], hill: 20, base: 1, maxY: 99, water: ['#3f9a86', -4],
  road: { a: '#a3917f', b: '#94826f', line: '#ffeccb', style: setapak }, kerb: [ORANYE, '#3a2c55'], side: '#4a6a52', slab: '#5a4a6a', goo: ['#6fae4a', '#bff5e0'],
  rail: ['#8a78a8', '#75658f', '#9a88b8'], cloud: '#6fa8a4', amb: { n: 150, color: '#c8ffd8', size: 22, vel: [1, 0.7, 0.8] },
  railGeo: () => bake([[box(0.3, 0.3, 1), '#c8c8d6', [0, 0.8, 0]], ...[[-0.38, 2], [-0.13, 1.6], [0.12, 2.2], [0.37, 1.7]].map(([z, h], i) => [box(0.36, h, 0.13), i % 2 ? '#e0e0ea' : '#ffffff', [0, h / 2 - 0.2, z], [i % 2 ? 0.02 : -0.015, 0, i % 2 ? 0.08 : -0.06]])]),
  mover: () => ({ geo: bake(seprai(1.1, [PI / 2, -PI / 2], 0.2)) }), hole: ['#4a3426', '#140e1e'], holeRim: '#c08a58', arrow: '#c8ffe8', jet: ['#c8ffd8', '#6fe0a0'],
  props: () => [[pohon(), 76, 3, 45, 0.9, 1.7, 3], [labu(), 22, 2.8, 14, 0.9, 1.3, 1.9], [lentera(), 34, 1, 7, 0.95, 1.2, 1.4], [hantu(), 20, 2, 18, 0.9, 1.3, 1.9], [nisan(), 16, 3.5, 26, 0.9, 1.3, 1.9], [cemara(), 140, 9, 110, 1, 2, 1.9]],
  land: () => [[rumah(), 11, 2], [rumah(), 11, 1.4], [pohon().geo, 4, 3.6], [rumah(), 11, 1.1]],
}
