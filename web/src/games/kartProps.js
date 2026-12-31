// Hiasan, tengaran, dan rintangan bergerak yang dipakai bersama oleh tema lintasan. Semua dirakit dari bentuk dasar.
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus, driverGeo } from './kartModels.js'

export const PI = Math.PI, INK = '#1b1430', WHITE = '#fffdf5'
export const both = (f) => [...f(-1), ...f(1)]
export const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * PI * 2, i)).flat()
export const rock = (r) => new THREE.DodecahedronGeometry(r)
export const pyr = (r, h) => new THREE.ConeGeometry(r, h, 4)

// ---------- hiasan ----------
export const cubeTree = (a, b, c = '#8a5a34') => bake([[cyl(0.5, 0.7, 4, 7), c, [0, 2, 0]], [rbox(5, 4, 5, 1), a, [0, 5.4, 0]], [rbox(3.6, 3, 3.6, 0.8), b, [0.5, 8.2, -0.3], [0, 0.5, 0]]])
export const roundTree = (a, b) => bake([[cyl(0.45, 0.8, 5, 7), '#7b4a2a', [0, 2.5, 0]], [ball(3, 9, 7), a, [0, 6.8, 0], [0, 0, 0], [1.2, 0.9, 1.2]], [ball(2.1, 8, 6), b, [1.6, 8.4, 0.6]], [ball(1.8, 8, 6), b, [-1.8, 7.9, -0.8]]])
export const flowers = (cs) => bake(cs.flatMap((c, i) => { const x = Math.sin(i * 2.4) * 1.6, z = Math.cos(i * 2.4) * 1.6; return [[cyl(0.08, 0.08, 1, 4), '#4ca33f', [x, 0.5, z]], [rbox(0.7, 0.35, 0.7, 0.15), c, [x, 1.1, z]], [rbox(0.28, 0.42, 0.28, 0.1), '#fff3b0', [x, 1.14, z]]] }))
export const bush = (a, b) => bake([[rbox(3, 1.9, 2.4, 0.7), a, [0, 0.8, 0]], [rbox(2, 1.5, 1.8, 0.6), b, [1.3, 0.7, 0.8]], [rbox(1.7, 1.3, 1.7, 0.5), b, [-1.4, 0.6, 0.5]]])
export const dice = (c, pip) => {
  const s = 5, p = [[rbox(s, s, s, 0.8, 1), c, [0, s / 2 - 0.3, 0]]], h = s / 2 + 0.02, y = s / 2 - 0.3
  for (const [a, b] of [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]]) p.push([cyl(0.5, 0.5, 0.1), pip, [a * 1.3, y + b * 1.3, h], [PI / 2, 0, 0]], [cyl(0.5, 0.5, 0.1), pip, [a * 1.3, y + b * 1.3, -h], [PI / 2, 0, 0]])
  for (const a of [-1, 0, 1]) p.push([cyl(0.5, 0.5, 0.1), pip, [h, y + a * 1.3, a * 1.3], [0, 0, PI / 2]], [cyl(0.5, 0.5, 0.1), pip, [-h, y + a * 1.3, a * 1.3], [0, 0, PI / 2]])
  p.push([cyl(0.7, 0.7, 0.1), pip, [0, s - 0.28, 0]])
  return bake(p)
}
export const blocks = () => bake([[rbox(4, 4, 4, 0.5), '#ff5a5f', [0, 2, 0], [0, 0.2, 0]], [rbox(4, 4, 4, 0.5), '#2f8bff', [4.6, 2, 0.8], [0, -0.3, 0]], [rbox(3.6, 3.6, 3.6, 0.5), '#ffc928', [2, 5.9, 0.3], [0, 0.5, 0]], [cyl(1.6, 1.6, 4, 16), '#2fce6b', [-4, 2, 1]], [cone(2.1, 3, 16), '#a45bff', [-4, 5.5, 1]]])
export const palm = () => bake([
  ...[0, 1, 2, 3, 4].map((i) => [cyl(0.42 - i * 0.03, 0.55 - i * 0.03, 2.1, 7), i % 2 ? '#b07a45' : '#c48f55', [i * i * 0.16, 1 + i * 1.95, 0], [0, 0, -0.08 - i * 0.07]]),
  ...ring(7, (a, i) => [[cone(0.95, 5.2, 4), i % 2 ? '#3fae4c' : '#58c75a', [2.6 + Math.cos(a) * 2.1, 9.9, Math.sin(a) * 2.1], [Math.sin(a) * 1.9, 0, -Math.cos(a) * 1.9], [1, 1, 0.32]]]),
  [ball(0.55, 7, 6), '#7a4b2a', [2.2, 9.3, 0.5]], [ball(0.55, 7, 6), '#7a4b2a', [2.9, 9.2, -0.4]],
])
export const parasol = (a, b) => bake([[cyl(0.12, 0.12, 4.6, 6), WHITE, [0, 2.3, 0]], ...Array.from({ length: 8 }, (_, i) => [new THREE.ConeGeometry(3, 1.4, 2, 1, true, (i * PI) / 4, PI / 4), i % 2 ? a : b, [0, 4.6, 0]]), [rbox(1.5, 0.2, 3.6, 0.08), a, [2, 0.5, 0.4], [-0.1, 0, 0]], [rbox(1.5, 0.2, 1.6, 0.08), b, [2, 1.1, -1.7], [0.8, 0, 0]]])
export const boat = () => bake([[rbox(2.2, 1.2, 9, 0.5), '#e0533d', [0, 0.5, 0]], [rbox(2.4, 0.3, 9.4, 0.1), WHITE, [0, 1.1, 0]], [cyl(0.14, 0.14, 8, 6), '#8a5a34', [0, 5, 0.4]], [new THREE.ConeGeometry(3.4, 6.4, 3), '#ffc928', [0, 5.8, -0.8], [0, PI / 2, 0], [0.9, 1, 0.08]], ...both((s) => [[cyl(0.18, 0.18, 7, 6), WHITE, [s * 3.6, 0.2, 0], [PI / 2, 0, 0]], [cyl(0.1, 0.1, 3.8, 5), '#8a5a34', [s * 1.8, 0.8, 1.6], [0, 0, PI / 2]], [cyl(0.1, 0.1, 3.8, 5), '#8a5a34', [s * 1.8, 0.8, -1.6], [0, 0, PI / 2]]])])
export const fern = (a, b) => bake(ring(7, (t, i) => [[cone(0.55, 3.4, 4), i % 2 ? a : b, [Math.cos(t) * 1.1, 1.1, Math.sin(t) * 1.1], [Math.sin(t) * 0.8, 0, -Math.cos(t) * 0.8], [1, 1, 0.4]]]))
export const totem = () => bake([[rbox(3, 1, 3, 0.2), '#7f8b78', [0, 0.5, 0]], [rbox(2.4, 3.2, 2.2, 0.4), '#96a28d', [0, 2.4, 0]], [rbox(3, 0.8, 2.8, 0.2), '#6f7b69', [0, 4.3, 0]], [pyr(1.6, 1.4), '#7f8b78', [0, 5.3, 0], [0, PI / 4, 0]], ...both((s) => [[rbox(0.6, 0.5, 0.2, 0.08), INK, [s * 0.55, 2.8, 1.1]], [ball(0.2, 6, 5), '#ffc928', [s * 0.55, 2.8, 1.2]]]), [rbox(1.2, 0.3, 0.2, 0.08), INK, [0, 1.8, 1.1]], [rbox(1.4, 0.5, 1.2, 0.2), '#4f9a45', [-0.8, 4.8, 0.7]]])
export const bamboo = () => bake(ring(6, (a, i) => { const x = Math.cos(a) * 1.1, z = Math.sin(a) * 1.1, h = 8 + (i % 3) * 1.6; return [[cyl(0.2, 0.26, h, 6), i % 2 ? '#a8c84a' : '#8fb53b', [x, h / 2, z], [z * 0.08, 0, -x * 0.08]], [cone(1.3, 3, 5), '#5fae3f', [x * 1.8, h, z * 1.8], [z * 0.5, 0, -x * 0.5], [1, 1, 0.6]], [cone(1, 2.4, 5), '#77c24a', [x * 2, h - 2.4, z * 2], [z * 0.9, 0, -x * 0.9], [1, 1, 0.5]]] }))
export const paddy = () => bake(Array.from({ length: 16 }, (_, i) => [cone(0.28, 1.7, 4), i % 3 ? '#c9e265' : '#9fd04b', [((i % 4) - 1.5) * 1.3, 0.8, (Math.floor(i / 4) - 1.5) * 1.3], [0.12 * Math.sin(i), 0, 0.15 * Math.cos(i * 2)]]))
export const hut = () => bake([...both((s) => both((t) => [[cyl(0.18, 0.18, 4, 6), '#8a5a34', [s * 2, 2, t * 1.8]]])), [rbox(5, 0.3, 4.6, 0.1), '#b07a45', [0, 2, 0]], [pyr(4.6, 2.6), '#d9a441', [0, 5.2, 0], [0, PI / 4, 0]], [pyr(3.2, 1.8), '#e9bb5c', [0, 6.2, 0], [0, PI / 4, 0]]])
export const scarecrow = () => bake([[cyl(0.13, 0.13, 4.4, 5), '#8a5a34', [0, 2.2, 0]], [cyl(0.12, 0.12, 3.8, 5), '#8a5a34', [0, 3, 0], [0, 0, PI / 2]], [rbox(1.5, 1.8, 0.8, 0.2), '#e0533d', [0, 2.7, 0]], [ball(0.65, 8, 7), '#f3dcae', [0, 4.2, 0]], [cone(1.3, 1, 8), '#d9a441', [0, 4.9, 0]], ...both((s) => [[rbox(0.9, 0.5, 0.6, 0.15), '#2f8bff', [s * 1.4, 3, 0]]])])
export const cactus = () => bake([[rbox(1.7, 7, 1.7, 0.7), '#3f9a5b', [0, 3.4, 0]], [rbox(1.1, 1.1, 2.4, 0.4), '#3f9a5b', [0, 3, 1.6]], [rbox(1.1, 2.8, 1.1, 0.4), '#4fb06c', [0, 4.2, 2.4]], [rbox(1, 1, 2.2, 0.4), '#3f9a5b', [0, 4, -1.5]], [rbox(1, 2.1, 1, 0.4), '#4fb06c', [0, 4.9, -2.2]], [rbox(0.9, 0.5, 0.9, 0.2), '#ff5fb0', [0, 7.1, 0]]])
export const rocks = (a, b) => bake([[rock(2.2), a, [0, 1, 0], [0.4, 0.2, 0]], [rock(1.4), b, [2.4, 0.6, 0.6], [0.2, 1, 0.3]], [rock(1), a, [-1.9, 0.4, 1.4], [1, 0.4, 0]]])
export const obelisk = () => bake([[rbox(3.4, 1.2, 3.4, 0.2), '#d99a56', [0, 0.6, 0]], [new THREE.CylinderGeometry(0.9, 1.6, 10, 4), '#f0bb76', [0, 6, 0], [0, PI / 4, 0]], [pyr(1.3, 1.6), '#ffd23d', [0, 11.8, 0], [0, PI / 4, 0]], ...[3, 5, 7].map((y) => [rbox(0.9, 0.7, 0.2, 0.05), '#2aa9a1', [0, y, 1.32 - y * 0.06]])])
export const tent = (a, b) => bake([...Array.from({ length: 6 }, (_, i) => [new THREE.ConeGeometry(4, 4.4, 2, 1, true, (i * PI) / 3, PI / 3), i % 2 ? a : b, [0, 3.4, 0]]), [cyl(3.9, 3.9, 1.6, 6), '#f3dcae', [0, 0.6, 0], [0, PI / 6, 0]], [ball(0.4, 6, 5), '#ffd23d', [0, 5.8, 0]]])
export const pine = () => bake([[cyl(0.5, 0.7, 2.4, 6), '#6e4527', [0, 1.2, 0]], [cone(3.2, 4, 7), '#2f7d64', [0, 3.8, 0]], [cone(3.25, 1.5, 7), WHITE, [0, 5.2, 0], [0, 0, 0], [0.68, 1, 0.68]], [cone(2.5, 3.6, 7), '#378c70', [0, 6.4, 0]], [cone(1.7, 1.6, 7), WHITE, [0, 7.6, 0]], [cone(1.6, 3, 7), '#378c70', [0, 8.7, 0]], [cone(1.1, 1.9, 7), WHITE, [0, 9.5, 0]]])
export const snowman = () => bake([[ball(1.7, 10, 8), WHITE, [0, 1.4, 0]], [ball(1.25, 10, 8), WHITE, [0, 3.6, 0]], [rbox(1.5, 1.4, 1.4, 0.4), WHITE, [0, 5.3, 0]], [cone(0.2, 1, 6), '#ff8a2b', [0, 5.2, 1.1], [PI / 2, 0, 0]], ...both((s) => [[ball(0.14, 6, 5), INK, [s * 0.35, 5.5, 0.72]], [cyl(0.08, 0.08, 2, 5), '#6e4527', [s * 1.8, 3.9, 0], [0, 0, -s * 1]]]), [torus(1, 0.28, 6, 12), '#e8506a', [0, 4.5, 0], [PI / 2, 0, 0]], [cyl(0.7, 0.7, 1, 10), '#2f8bff', [0, 6.4, 0]], [cyl(1.1, 1.1, 0.2, 10), '#2f8bff', [0, 6, 0]]])
export const chalet = () => bake([[rbox(6, 4, 5.4, 0.3), '#a9673a', [0, 2, 0]], [new THREE.CylinderGeometry(4.6, 4.6, 7, 3), '#7b4a2a', [0, 4.6, 0], [PI / 2, 0, 0], [1, 1, 0.62]], [new THREE.CylinderGeometry(4.7, 4.7, 7.4, 3), WHITE, [0, 5.1, 0], [PI / 2, 0, 0], [0.98, 1, 0.6]], [rbox(1.3, 2.4, 0.2, 0.05), '#5b3216', [0, 1.2, 2.74]], ...both((s) => [[rbox(1.1, 1.1, 0.2, 0.05), '#ffd23d', [s * 1.9, 2.4, 2.74]]]), [rbox(0.9, 2.4, 0.9, 0.1), '#c8d0e0', [1.7, 7, -1]]])
export const crystal = () => bake([[new THREE.CylinderGeometry(0.2, 1.1, 5, 5), '#9fdcff', [0, 2.2, 0], [0.1, 0, 0.1]], [new THREE.CylinderGeometry(0.15, 0.8, 3.6, 5), '#cbeeff', [1.3, 1.5, 0.3], [0, 0, -0.4]], [new THREE.CylinderGeometry(0.1, 0.7, 3, 5), '#7cc6f7', [-1.1, 1.2, 0.5], [0.2, 0, 0.45]]])
export const lapis = (cs, w = 5, h = 0.8) => bake(cs.map((c, i) => [rbox(w, h, w, 0.12), c, [0, h / 2 + i * h, 0]]))
export const ondeonde = () => bake([[ball(2.2, 12, 9), '#d98a3d', [0, 2, 0]], ...Array.from({ length: 40 }, (_, i) => { const y = 1 - ((i + 0.5) / 40) * 2, r = Math.sqrt(1 - y * y), a = i * 2.4; return [box(0.32, 0.18, 0.18), '#fff0cf', [Math.cos(a) * r * 2.22, 2 + y * 2.22, Math.sin(a) * r * 2.22], [0, a, i]] })])
export const permen = (a, b) => bake([[cyl(0.22, 0.22, 6, 6), WHITE, [0, 3, 0]], [cyl(2.2, 2.2, 0.8, 18), a, [0, 7.4, 0], [PI / 2, 0, 0]], [torus(1.4, 0.32, 6, 18), b, [0, 7.4, 0.3]], [torus(1.4, 0.32, 6, 18), b, [0, 7.4, -0.3]], [cyl(0.5, 0.5, 1, 10), b, [0, 7.4, 0], [PI / 2, 0, 0]]])
export const donut = (c) => bake([[torus(2.2, 1.05, 8, 18), '#e3a55e', [0, 1, 0], [PI / 2, 0, 0]], [torus(2.2, 1.08, 8, 18), c, [0, 1.25, 0], [PI / 2, 0, 0], [1, 1, 0.8]], ...ring(12, (a, i) => [[box(0.6, 0.2, 0.2), ['#fff', '#3fd6f2', '#ffd23d'][i % 3], [Math.cos(a) * 2.2, 2.05, Math.sin(a) * 2.2], [0, i, 0]]])])
export const tumpeng = () => bake([[cyl(7, 7, 0.8, 20), '#4ca33f', [0, 0.4, 0]], [cyl(6.4, 6.8, 0.9, 20), '#d9a441', [0, 1, 0]], [cone(4.4, 9.5, 18), '#ffcf33', [0, 6, 0]], [cone(1, 2.2, 10), '#4ca33f', [0, 10.6, 0]], ...ring(8, (a, i) => [[i % 2 ? ball(1.1, 8, 7) : rbox(1.8, 1.4, 1.8, 0.4), ['#e0533d', WHITE, '#8a4a24', '#ffb52e'][i % 4], [Math.cos(a) * 5.3, 2, Math.sin(a) * 5.3], [0, a, 0]]])])
export const stall = (a, b) => ({
  geo: bake([...both((s) => both((t) => [[cyl(0.14, 0.14, 4.4, 5), '#8d86b5', [s * 2.8, 2.2, t * 1.7]]])), [rbox(5.8, 1.7, 1.4, 0.2), b, [0, 0.9, 1.5]], [rbox(6, 0.3, 1.8, 0.1), WHITE, [0, 1.85, 1.5]], ...[0, 1, 2, 3, 4, 5].map((i) => [rbox(1.12, 0.22, 4.8, 0.06), i % 2 ? WHITE : a, [-2.8 + i * 1.12, 4.7, 0.3], [0.22, 0, 0]]), ...[0, 1, 2, 3].map((i) => [ball(0.4, 7, 6), ['#ff8a2b', '#2fce6b', '#ff5fb0', '#ffd23d'][i], [-1.8 + i * 1.2, 2.3, 1.5]])]),
  glow: bake([...[-2, 0, 2].map((x) => [ball(0.34, 7, 6), '#ffe9a3', [x, 3.8, 2.2]]), [rbox(4, 0.24, 0.16, 0.05), a, [0, 5.4, 2.5]]]),
})
export const lampion = () => ({
  geo: bake([[cyl(0.16, 0.22, 8, 6), '#4a3f7a', [0, 4, 0]], [cyl(0.1, 0.1, 5, 5), '#4a3f7a', [0, 7.6, 0], [0, 0, PI / 2]]]),
  glow: bake(both((s) => [[ball(0.95, 9, 7), s < 0 ? '#ff5a4d' : '#ffc928', [s * 2.3, 6.1, 0], [0, 0, 0], [1, 1.2, 1]], [cyl(0.4, 0.4, 0.3, 8), '#fff3d9', [s * 2.3, 7.2, 0]]])),
})
export const tower = (c, w1, w2) => {
  const h = 16, win = []
  for (let y = 2; y < h - 1; y += 2.4) for (const x of [-2, 0, 2]) for (const [px, pz, r] of [[x, 3.55, 0], [x, -3.55, 0], [3.55, x, PI / 2], [-3.55, x, PI / 2]]) if ((y * 7 + x * 3 + px + pz * 2) % 3 > 0.7) win.push([box(1.1, 1.2, 0.1), (x + y) % 3 < 1 ? w1 : w2, [px, y, pz], [0, r, 0]])
  return { geo: bake([[rbox(7, h, 7, 0.3), c, [0, h / 2, 0]], [rbox(7.6, 0.6, 7.6, 0.2), '#57489a', [0, h, 0]], [rbox(2.4, 1.6, 2.4, 0.2), '#57489a', [1.4, h + 1, 1]]]), glow: bake([...win, [rbox(7.7, 0.24, 7.7, 0.1), w1, [0, h - 0.5, 0]]]) }
}

// ---------- tengaran ----------
export const candi = () => bake([
  ...[0, 1, 2, 3, 4].map((i) => [rbox(26 - i * 4.4, 3, 26 - i * 4.4, 0.4), i % 2 ? '#8b9785' : '#9ba794', [0, 1.5 + i * 3, 0]]),
  [rbox(6, 6, 6, 0.4), '#a9b5a1', [0, 18, 0]], [pyr(5, 6), '#7f8b78', [0, 24, 0], [0, PI / 4, 0]], [cyl(0.3, 1, 4, 8), '#ffc928', [0, 28, 0]], [rbox(2.6, 4.2, 0.4, 0.1), INK, [0, 17.2, 3]],
  ...[0, 1, 2].flatMap((i) => ring(8, (a) => { const r = 11.2 - i * 2.2, k = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [[cyl(0.5, 1.2, 1.6, 8), '#7f8b78', [(Math.cos(a) / k) * r, 3.8 + i * 3, (Math.sin(a) / k) * r]], [cyl(0.1, 0.24, 1.2, 6), '#7f8b78', [(Math.cos(a) / k) * r, 5 + i * 3, (Math.sin(a) / k) * r]]] })),
  ...Array.from({ length: 10 }, (_, i) => [rbox(4.6, 0.8, 1.4, 0.1), '#b8c3b0', [0, 0.6 + i * 1.5, 13.4 - i * 1.1]]), [rbox(8, 1.2, 5, 0.5), '#4f9a45', [-7, 6.4, 6]], [rbox(5, 1.2, 4, 0.5), '#4f9a45', [6, 9.4, -5]],
])
export const volcano = () => bake([[new THREE.CylinderGeometry(9, 62, 62, 14), '#6d7f8f', [0, 26, 0]], [new THREE.CylinderGeometry(9.4, 19, 11, 14), '#8a5c56', [0, 52, 0]], [cyl(8.6, 8.6, 1, 14), '#ff7a3d', [0, 57, 0]], ...[[0, 64, 0, 8], [7, 71, 3, 9], [15, 80, 2, 11]].map(([x, y, z, r]) => [ball(r, 8, 6), '#eef2f7', [x, y, z]])])
export const pyramids = () => bake([[pyr(30, 28), '#f2be74', [0, 14, 0], [0, PI / 4, 0]], [pyr(6.6, 6.2), '#ffe08a', [0, 25.1, 0], [0, PI / 4, 0]], [pyr(18, 17), '#e6a95c', [34, 8.5, 12], [0, PI / 4, 0]], [pyr(13, 12), '#f2be74', [-28, 6, 16], [0, PI / 4, 0]], ...[4, 9, 14, 19].map((y) => [box(42 * (1 - y / 28) + 0.6, 0.4, 42 * (1 - y / 28) + 0.6), '#d99a56', [0, y, 0]])])
export const icePeaks = () => bake([[[0, 0, 40, 58], [44, 10, 30, 42], [-42, 14, 34, 46]].map(([x, z, r, h]) => [[cone(r, h, 6), '#9fbfe3', [x, h / 2 - 4, z]], [cone(r * 0.46, h * 0.46, 6), WHITE, [x, h * 0.77 - 3.8, z]]]).flat()].flat())
export const lapisTower = () => bake([...['#ff8ac4', WHITE, '#8ed96f', WHITE, '#ff8ac4', WHITE, '#8ed96f'].map((c, i) => [rbox(18, 2.2, 18, 0.5), c, [0, 1.1 + i * 2.2, 0]]), ...['#ffcf33', WHITE, '#ff8ac4', WHITE].map((c, i) => [rbox(11, 2, 11, 0.5), c, [0, 16.4 + i * 2, 0], [0, 0.4, 0]]), [ball(2.6, 12, 9), '#e0334d', [0, 25.8, 0]], [cyl(0.14, 0.14, 2.6, 5), '#4ca33f', [0.4, 28.8, 0], [0, 0, -0.3]]])
export const lighthouse = () => bake([[rbox(14, 3, 14, 1), '#c9a877', [0, 0.5, 0]], ...[0, 1, 2, 3, 4].map((i) => [cyl(3.2 - i * 0.35, 3.5 - i * 0.35, 4, 12), i % 2 ? '#ff5a5f' : WHITE, [0, 4 + i * 4, 0]]), [cyl(2.6, 2.6, 0.6, 12), INK, [0, 22.3, 0]], [cyl(1.5, 1.5, 2.6, 10), '#ffe08a', [0, 23.8, 0]], [cone(2.3, 2.2, 12), '#ff5a5f', [0, 26, 0]]])
export const statue = () => { const g = driverGeo(0, '#ff4d4d'); g.scale(9, 9, 9); g.translate(0, 19, 0); return g }
export const pedestal = () => bake([[rbox(20, 6, 20, 1), '#fff3d9', [0, 3, 0]], [rbox(23, 2, 23, 0.8), '#a45bff', [0, 1, 0]], [rbox(17, 1.4, 17, 0.5), '#ffc928', [0, 6.4, 0]]])
export const bianglala = () => {
  const n = 12, R = 17, geo = [], glow = []
  geo.push([torus(R, 0.35, 5, 40), '#7a6cc4', [0, 0, 1.4]], [torus(R, 0.35, 5, 40), '#7a6cc4', [0, 0, -1.4]], [cyl(1.3, 1.3, 4.4, 10), '#ffc928', [0, 0, 0], [PI / 2, 0, 0]])
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R, c = ['#ff5a5f', '#ffc928', '#3fd6f2', '#ff5fb0'][i % 4]
    geo.push([box(R, 0.24, 0.24), '#7a6cc4', [x / 2, y / 2, 1.4], [0, 0, a]], [box(R, 0.24, 0.24), '#7a6cc4', [x / 2, y / 2, -1.4], [0, 0, a]], [ball(1.7, 9, 7), c, [x, y, 0]])
    glow.push([ball(0.4, 6, 5), c, [x * 0.98, y * 0.98, 1.9]], [ball(0.36, 6, 5), '#fff6c9', [x * 0.62, y * 0.62, 1.7]], [ball(0.4, 6, 5), c, [x * 0.98, y * 0.98, -1.9]])
  }
  return { geo: bake(geo), glow: bake(glow) }
}
export const wheelLegs = () => bake(both((s) => both((t) => [[cyl(0.5, 0.7, 23, 6), '#5b4da6', [s * 5, 10.6, t * 2.6], [0, 0, s * 0.44]]])))

export const balon = (a, b) => bake([...Array.from({ length: 12 }, (_, i) => [new THREE.SphereGeometry(6, 2, 12, (i * PI) / 6, PI / 6), i % 2 ? a : b, [0, 30, 0], [0, 0, 0], [1, 1.12, 1]]), [cone(4.4, 5, 12), a, [0, 23, 0], [PI, 0, 0]], [rbox(2.8, 2, 2.8, 0.3), '#a9673a', [0, 17.6, 0]], [rbox(3.1, 0.4, 3.1, 0.15), '#ffc928', [0, 18.7, 0]], ...both((s) => both((t) => [[cyl(0.08, 0.08, 4, 4), WHITE, [s * 1.4, 20.4, t * 1.4]]]))])
export const kincir = (a, b) => bake([[cyl(0.18, 0.24, 6, 6), WHITE, [0, 3, 0]], ...ring(6, (t, i) => [[cone(0.9, 2.2, 3), i % 2 ? a : b, [Math.cos(t) * 1.2, 6 + Math.sin(t) * 1.2, 0.3], [0, 0, t - PI / 2 + 0.5], [1, 1, 0.3]]]), [ball(0.4, 8, 6), '#ffd23d', [0, 6, 0.6]]])
export const gumpalan = () => bake([[rbox(9, 4, 6, 1.6), WHITE, [0, 0.6, 0]], [rbox(6, 3.6, 5, 1.5), '#f3f0ff', [4.6, 0, 1.4]], [rbox(5, 3, 5, 1.3), '#f3f0ff', [-4.8, 0, -1]], [rbox(4.4, 3.4, 4.4, 1.5), WHITE, [0.6, 3, 0]]])
export const istana = () => bake([[rbox(26, 5, 26, 2.2), WHITE, [0, 1, 0]], [rbox(20, 4, 20, 1.6), '#efe9ff', [0, 4.6, 0]], [rbox(11, 12, 11, 0.8), '#fff3d9', [0, 12, 0]], [pyr(8.6, 7), '#ff7fae', [0, 21.5, 0], [0, PI / 4, 0]], [rbox(3, 5, 0.6, 0.3), '#6d3fe0', [0, 9, 5.6]], ...both((s) => both((t) => [[cyl(2.4, 2.8, 15, 10), '#fffdf5', [s * 7.6, 13, t * 7.6]], [cone(3.4, 5.6, 10), '#8f7bff', [s * 7.6, 23.2, t * 7.6]], [ball(0.6, 8, 6), '#ffd23d', [s * 7.6, 26.2, t * 7.6]], [rbox(1, 1.8, 0.3, 0.1), '#ffd23d', [s * 7.6, 15, t * 7.6 + 2.5]]]))])

// ---------- rintangan bergerak: roll = menggelinding, selain itu berjalan menghadap arah gerak ----------
export const M = {
  bola: (r) => ({ roll: 1, geo: bake([[ball(r, 16, 12), '#d98f4e'], [torus(r * 0.98, r * 0.1, 6, 22), '#ff5a5f'], [torus(r * 0.98, r * 0.1, 6, 22), WHITE, [0, 0, 0], [PI / 2, 0, 0]], [cyl(r * 0.3, r * 0.3, r * 2.04, 12), '#7b4a2a']]) }),
  kepiting: () => ({ geo: bake([[rbox(3.4, 1.5, 2.6, 0.6), '#ff5a4d', [0, 1.5, 0]], [rbox(2.4, 0.6, 1.8, 0.25), '#ff8a75', [0, 2.2, 0]], ...both((s) => [[cyl(0.12, 0.12, 0.9, 5), '#ff5a4d', [s * 0.6, 2.6, 1]], [ball(0.38, 8, 7), WHITE, [s * 0.6, 3.1, 1.05]], [ball(0.2, 6, 5), INK, [s * 0.6, 3.15, 1.32]], [rbox(1.3, 1.1, 1, 0.4), '#e03a35', [s * 2.3, 2.1, 1.6]], [rbox(0.4, 0.9, 0.5, 0.15), '#ff8a75', [s * 2.6, 3, 1.9], [0, 0, s * 0.3]], [rbox(0.4, 0.9, 0.5, 0.15), '#ff8a75', [s * 1.9, 3, 1.9], [0, 0, -s * 0.3]], ...[-0.9, 0, 0.9].map((z) => [cyl(0.16, 0.12, 1.7, 5), '#e03a35', [s * 2, 0.7, z], [0, 0, s * 0.8]])])]) }),
  batu: (r) => ({ roll: 1, geo: bake([[new THREE.IcosahedronGeometry(r, 1), '#8b9785'], [rock(r * 0.86), '#76836f', [0.25, 0.2, 0.1]], [ball(r * 0.6, 7, 5), '#4f9a45', [0, r * 0.52, 0], [0, 0, 0], [1.1, 0.75, 1.1]]]) }),
  kerbau: () => ({ geo: bake([[rbox(2.5, 2.4, 4.6, 0.7), '#5d5566', [0, 2.5, -0.3]], [rbox(1.7, 1.6, 1.8, 0.4), '#6d6478', [0, 3.2, 2.6]], [rbox(1.3, 0.8, 0.8, 0.3), '#d9b8a8', [0, 2.7, 3.5]], ...both((s) => [[torus(1.15, 0.22, 6, 10, PI * 0.6), '#fff1d0', [s * 1, 3.9, 2.4], [0, 0, s > 0 ? -0.5 : PI * 0.9]], [ball(0.2, 6, 5), INK, [s * 0.72, 3.5, 3.4]], [rbox(0.8, 0.3, 0.5, 0.1), '#5d5566', [s * 1.3, 3.5, 2.2]], ...[-1.7, 1.3].map((z) => [rbox(0.7, 1.7, 0.7, 0.2), '#4c4556', [s * 0.8, 0.8, z]])]), [rbox(2.7, 0.3, 1.8, 0.1), '#e0533d', [0, 3.75, -0.3]]]) }),
  semak: (r) => ({ roll: 1, geo: bake(ring(9, (a, i) => [[torus(r * (0.7 + (i % 3) * 0.13), r * 0.09, 4, 12), i % 2 ? '#b98446' : '#d6a55d', [0, 0, 0], [a, a * 2.1, i]]])) }),
  salju: (r) => ({ roll: 1, geo: bake([[ball(r, 14, 11), WHITE], ...ring(9, (a, i) => [[ball(r * 0.34, 7, 6), i % 2 ? '#d5e8fb' : '#eaf5ff', [Math.cos(a) * r * 0.78, Math.sin(i * 2.4) * r * 0.6, Math.sin(a) * r * 0.78]]]), [cyl(0.12, 0.12, r * 2.7, 5), '#6e4527', [0, 0, 0], [0.4, 0, 1.1]]]) }),
  klepon: (r) => ({ roll: 1, geo: bake([[ball(r, 16, 12), '#5cba4c'], ...Array.from({ length: 46 }, (_, i) => { const y = 1 - ((i + 0.5) / 46) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4; return [box(0.75, 0.16, 0.16), WHITE, [Math.cos(a) * q * r, y * r, Math.sin(a) * q * r], [i, a, i * 2]] })]) }),
  mendung: () => ({ geo: bake([[rbox(4.6, 2, 3, 0.9), '#6f6a9c', [0, 2.2, 0]], [rbox(3, 1.8, 2.6, 0.8), '#8a84ba', [0.5, 3.3, 0]], [rbox(2, 1.4, 2.4, 0.6), '#6f6a9c', [-1.7, 2.7, 0.2]], ...both((s) => [[ball(0.3, 8, 6), WHITE, [s * 0.7, 2.5, 1.5], [0, 0, 0], [1, 1.2, 0.5]], [ball(0.16, 6, 5), INK, [s * 0.66, 2.45, 1.66]], [rbox(0.8, 0.16, 0.12, 0.04), INK, [s * 0.75, 2.92, 1.56], [0, 0, s * 0.4]]])]), glow: bake([-1.1, 0.1, 1.3].flatMap((x) => [[box(0.3, 0.9, 0.2), '#ffe14d', [x, 0.95, 0], [0, 0, 0.45]], [box(0.3, 0.9, 0.2), '#ffe14d', [x + 0.1, 0.4, 0], [0, 0, 0.45]]])) }),
  gerobak: () => ({ geo: bake([[rbox(2.6, 1.6, 4.2, 0.3), '#2f8bff', [0, 1.7, 0]], [rbox(2.8, 0.3, 4.5, 0.1), WHITE, [0, 2.6, 0]], ...both((s) => [...[-1.7, 1.7].map((z) => [cyl(0.09, 0.09, 2.2, 5), WHITE, [s * 1.1, 3.6, z]]), [cyl(0.8, 0.8, 0.3, 12), INK, [s * 1.4, 0.8, -0.8], [0, 0, PI / 2]], [cyl(0.8, 0.8, 0.3, 12), INK, [s * 1.4, 0.8, 1], [0, 0, PI / 2]]]), ...[0, 1, 2, 3].map((i) => [rbox(3.4, 0.24, 1.25, 0.08), i % 2 ? WHITE : '#ff5a5f', [0, 4.8, -1.9 + i * 1.25]]), [cyl(0.7, 0.55, 0.7, 10), '#c8d0e0', [0, 3.1, 0.9]], [cyl(0.5, 0.5, 0.6, 10), '#ff8a2b', [0, 3, -0.9]]]), glow: bake([[ball(0.3, 7, 6), '#ffe9a3', [0, 4.2, 2.1]], [ball(0.3, 7, 6), '#ffe9a3', [0, 4.2, -2.1]]]) }),
}
