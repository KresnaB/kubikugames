// Gua Kristal: gua gelap luas dengan stalagmit, kristal bercahaya, jamur menyala, dan kelelawar
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rock, PI, INK, WHITE } from '../kartProps.js'

const A = ['#3fe6e0', '#8ffbf0', '#1fb3c9'], P = ['#ff6fd0', '#ffb3ea', '#d0409f'], K = ['#ffd35a', '#fff0ae', '#f0a52e']
/** satu batang kristal segi enam berujung runcing: jari-jari, panjang, warna, alas, miring */
const batang = (r, h, [a, b, c], [x, y, z] = [0, 0, 0], rx = 0, rz = 0) => {
  const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(rx, 0, rz)), at = (d) => [x + up.x * d, y + up.y * d, z + up.z * d]
  return [[cyl(r, r * 0.72, h, 6), a, at(h / 2), [rx, 0, rz]], [cone(r, r * 1.9, 6), b, at(h + r * 0.95), [rx, 0, rz]], [box(r * 0.5, h * 0.9, r * 1.86), c, at(h / 2), [rx, 0, rz], [1, 1, 0.94]]]
}
const kristal = (c) => ({
  geo: bake([[rock(1.7), '#5a5288', [0.3, 0.3, 0], [0.3, 0.4, 0], [1.5, 0.6, 1.3]], [rock(1), '#6a619c', [-1.9, 0.2, 1], [1, 0.2, 0]]]),
  glow: bake([...batang(0.85, 4.2, c, [0, 0.4, 0], 0.05, 0.08), ...batang(0.6, 2.7, c, [1, 0.3, 0.3], 0.15, -0.55), ...batang(0.55, 2.4, c, [-1, 0.3, 0.2], 0.2, 0.6), ...batang(0.42, 1.5, c, [0.2, 0.3, 1.1], 0.75, 0)]),
})
const topi = (r, a, b, y) => [[new THREE.SphereGeometry(r, 12, 5, 0, PI * 2, 0, PI / 2), a, [0, y, 0], [0, 0, 0], [1, 0.8, 1]], ...ring(5, (t) => [[ball(r * 0.17, 6, 4), b, [Math.cos(t) * r * 0.72, y + r * 0.52, Math.sin(t) * r * 0.72]]]), [ball(r * 0.22, 6, 4), b, [0, y + r * 0.76, 0]]]
const jamur = (a, b) => ({
  geo: bake([[cyl(0.55, 0.85, 4.4, 8), '#e9dff5', [0, 2.2, 0]], [torus(0.85, 0.2, 5, 10), '#cbbbe2', [0, 3.3, 0], [PI / 2, 0, 0]], [cyl(0.3, 0.45, 1.9, 7), '#e9dff5', [1.9, 0.9, 0.5]]]),
  glow: bake([...topi(2.6, a, b, 4.3), [cyl(2.5, 0.7, 0.35, 12), b, [0, 4.2, 0]], [new THREE.SphereGeometry(1.2, 9, 4, 0, PI * 2, 0, PI / 2), a, [1.9, 1.8, 0.5]]]),
})
const stalagmit = () => bake([[[0, 0, 2, 11], [2.6, 0.8, 1.3, 6.5], [-2.1, 1.3, 1.1, 5]].flatMap(([x, z, r, h], i) => [[cone(r, h, 7), i ? '#7468ad' : '#675c9e', [x, h / 2 - 0.2, z]], [torus(r * 0.72, r * 0.2, 5, 9), '#8579bf', [x, h * 0.24, z], [PI / 2, 0, 0]], [torus(r * 0.46, r * 0.15, 5, 8), '#8579bf', [x, h * 0.5, z], [PI / 2, 0, 0]]])].flat())
/** tiang gua: stalagmit yang sudah menyatu dengan stalaktit, menghilang ke langit-langit gelap */
const tiang = () => bake([[cone(8, 22, 8), '#574d8c', [0, 10, 0]], [cyl(2.6, 3.4, 40, 8), '#4b4280', [0, 26, 0]], [cone(9, 30, 8), '#3c346b', [0, 50, 0], [PI, 0, 0]], [cyl(13, 9, 16, 8), '#2c2652', [0, 71, 0]], [cyl(13, 13, 80, 8), '#231f45', [0, 119, 0]], ...[7, 13, 34, 42].map((y, i) => [torus([6, 4.2, 4.2, 6.2][i], 0.9, 5, 10), '#6f64a8', [0, y, 0], [PI / 2, 0, 0]]), ...ring(5, (t, i) => [[cone(1.5, 9 + (i % 3) * 4, 6), '#4b4280', [Math.cos(t) * 9.5, 59 - (i % 3) * 2, Math.sin(t) * 9.5], [PI, 0, 0]]])])
/** langit-langit gua: lembar batu bergelombang menghadap ke bawah, bergantung stalaktit dan kristal */
const atap = () => {
  const g = new THREE.PlaneGeometry(3400, 3400, 40, 40).rotateX(PI / 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, 150 + Math.sin(p.getX(i) * 0.021 + i) * 11 + Math.cos(p.getZ(i) * 0.017 + i * 1.7) * 11)
  const f = g.toNonIndexed()
  f.computeVertexNormals()
  return bake([[f, '#4a4088'], ...Array.from({ length: 90 }, (_, i) => { const r = 60 + Math.sqrt(i / 90) * 480, a = i * 2.4, h = 34 + ((i * 7) % 5) * 9, c = i % 6 === 0; return [cone(c ? 5 : 8 + (i % 3) * 3, h, c ? 5 : 7), c ? (i % 12 ? '#5ff5e8' : '#ff8ad8') : i % 2 ? '#5b50a0' : '#4d4390', [Math.cos(a) * r, 156 - h / 2, Math.sin(a) * r], [PI, 0, 0]] })])
}
/** geode raksasa: cangkang batu terbelah, penuh kristal */
const geode = () => bake([
  ...Array.from({ length: 11 }, (_, i) => { const t = -0.35 + (i / 10) * (PI + 0.7), x = Math.cos(t) * 15, y = 11 + Math.sin(t) * 14; return [[rock(5.4), i % 2 ? '#6a5fa5' : '#584d90', [x, y, -3], [i, i * 2, 0]], [rock(2.6), '#ffd35a', [x * 0.78, 11 + (y - 11) * 0.78, 0.6], [i, 0, i]]] }).flat(),
  [cyl(13.5, 13.5, 3, 14), '#a02f86', [0, 11, -6], [PI / 2, 0, 0]], [rbox(34, 5, 18, 2), '#4b4280', [0, 1, -1]],
  ...batang(3, 17, P, [0, 2, 0], 0.08, 0), ...batang(2.2, 12, A, [4.6, 2, 1], 0.1, -0.35), ...batang(2.2, 13, A, [-4.6, 2, 0.6], 0.1, 0.32), ...batang(1.6, 8, P, [8, 2, 2], 0.2, -0.62), ...batang(1.6, 8, P, [-8, 2, 2], 0.2, 0.62), ...batang(1.4, 5, K, [2, 2, 5], 0.55, -0.1), ...batang(1.4, 5, K, [-2.4, 2, 5], 0.55, 0.15),
])
const kelelawar = () => ({
  geo: bake([[ball(1.5, 12, 9), '#8a5fd0', [0, 3, 0], [0, 0, 0], [1, 1.05, 0.95]], [ball(1, 9, 7), '#c9a8f5', [0, 2.6, 0.75], [0, 0, 0], [1, 0.95, 0.7]], ...both((s) => [
    [cone(0.55, 1.5, 5), '#8a5fd0', [s * 0.85, 4.7, 0], [0, 0, -s * 0.3]], [cone(0.3, 0.9, 5), '#ff9ad5', [s * 0.85, 4.6, 0.25], [0, 0, -s * 0.3]], [ball(0.17, 6, 5), INK, [s * 0.55, 3.55, 1.6]], [cone(0.13, 0.4, 4), WHITE, [s * 0.28, 2.85, 1.45], [PI, 0, 0]],
    [rbox(2.4, 0.28, 1.7, 0.1), '#6a42b0', [s * 2.3, 3.7, 0], [0, 0, s * 0.35]], [rbox(1.9, 0.24, 1.3, 0.1), '#7d52c4', [s * 4, 3.9, -0.1], [0, 0, -s * 0.35]], ...[1.7, 2.8, 3.9].map((x, i) => [cone(0.55, 1.4, 3), '#6a42b0', [s * x, 3 - (i === 1 ? 0 : 0.1), 0], [PI, 0, 0], [1, 1, 0.25]]), [cyl(0.1, 0.1, 0.8, 5), '#5a3a96', [s * 0.45, 1.3, 0.1]],
  ])]),
  glow: bake(both((s) => [[ball(0.4, 8, 6), '#fff27a', [s * 0.55, 3.5, 1.25]]])),
})
const lantai = (g, w, h, rnd) => { // batu alir: lempeng tak beraturan dengan urat kristal
  for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.09)' : 'rgba(50,35,100,.12)'; const x = rnd() * w, y = rnd() * h, a = 20 + rnd() * 46, b = 12 + rnd() * 26, q = rnd() * 3; for (const d of [-h, 0, h]) { g.beginPath(); g.ellipse(x, y + d, a, b, q, 0, 7); g.fill() } }
  g.lineWidth = 3
  for (let i = 0; i < 12; i++) { let x = rnd() * w, y = rnd() * (h - 160); g.strokeStyle = i % 3 ? 'rgba(60,45,110,.35)' : 'rgba(140,255,245,.6)'; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo((x += rnd() * 60 - 30), (y += rnd() * 50 - 10)); g.stroke() }
}

export default {
  night: 1,
  sky: ['#090a1f', '#171a42', '#33407c'], hemi: ['#ccd4ff', '#5a4a9c', 2.2], sun: ['#bfeaff', 1.7, [-8, 150, 14]], fog: ['#27306a', 110, 480],
  ground: ['#453c74', '#3a3266', '#574c8a'], hill: 36, base: 0, maxY: 99, water: ['#1f8fb0', -2.5],
  road: { a: '#a59cc6', b: '#978db9', line: '#fff6d8', style: lantai }, kerb: ['#22cfc4', '#fdf4ff'], side: '#5d5294', slab: '#4a4182',
  rail: ['#8f84c4', '#7a6fb0', '#59e0d8'], cloud: null, amb: { n: 120, color: '#8ffbe8', size: 18, vel: [0.5, 0.8, 0.4] },
  railGeo: () => bake([[box(1.1, 1.1, 0.96), '#ffffff', [0, 0.45, 0]], [cone(0.42, 1.5, 5), '#ffffff', [0, 1.6, 0.2], [0.15, 0, 0]], [cone(0.28, 0.9, 5), '#d8d8e2', [0.1, 1.3, -0.3], [-0.3, 0, 0]]]),
  hole: ['#4a3f86', '#0b0820'], holeRim: '#59f0e4', jet: ['#8ffbf0', '#ffffff'], arrow: '#59f0e4',
  bumper: (r) => bake([[cyl(r * 0.5, r * 0.66, r * 0.9, 10), '#59d8d0', [0, r * 0.45, 0]], ...topi(r, '#ffb52e', '#7a3fd0', r * 0.8), [cyl(r * 0.98, r * 0.5, r * 0.2, 12), '#7a3fd0', [0, r * 0.72, 0]]]),
  mover: () => kelelawar(),
  props: () => [[jamur('#38d8c4', '#c8fff2'), 34, 2, 24, 0.9, 1.7, 3], [jamur('#ff70b8', '#ffe0f2'), 26, 2, 24, 0.8, 1.5, 3], [kristal(A), 54, 2, 38, 1, 3, 2.6], [kristal(P), 40, 2, 34, 1, 3, 2.6], [stalagmit(), 100, 3, 56, 0.7, 1.6, 3.4], [tiang(), 26, 14, 90, 0.8, 1.3, 9]],
  land: () => [[atap(), 5, 1], [geode(), 20, 1.4], [geode(), 20, 0.9]],
}
