// Pasar Terapung: sungai lebar, perahu pedagang buah, dermaga, rumah panggung, payung warna-warni
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, palm, PI, INK, WHITE } from '../kartProps.js'

const BUAH = ['#ff8a2b', '#ff4d5a', '#8fd43f', '#ffd23d', '#c04fd0']
// payung lebar beruas warna
const payungBagian = (a, b, r, y, x = 0, z = 0) => Array.from({ length: 8 }, (_, i) => [new THREE.ConeGeometry(r, r * 0.42, 2, 1, true, (i * PI) / 4, PI / 4), i % 2 ? a : b, [x, y, z]])
const keranjang = (x, y, z, c, s = 1) => [[cyl(0.95 * s, 0.7 * s, 0.7 * s, 8), '#c98f4a', [x, y + 0.35 * s, z]], ...ring(4, (t) => [[ball(0.42 * s, 5, 4), c, [x + Math.cos(t) * 0.42 * s, y + 0.85 * s, z + Math.sin(t) * 0.42 * s]]]), [ball(0.42 * s, 5, 4), c, [x, y + 1.2 * s, z]]]
// perahu pedagang bercaping dengan muatan buah
const perahu = (c, a, b) => bake([
  [rbox(2.8, 1.1, 8, 0.4), c, [0, 0.4, 0]], [box(3.1, 0.3, 8.2), '#f0c98a', [0, 1, 0]], ...both((s) => [[box(1.7, 0.9, 2.4), c, [0, 0.95, s * 4.6], [-s * 0.42, 0, 0]], [cone(0.55, 1.5, 4), '#f0c98a', [0, 1.9, s * 5.8], [s * 0.7, 0, 0]]]),
  ...keranjang(-0.6, 1.1, 2.9, BUAH[0]), ...keranjang(0.6, 1.1, 1.2, BUAH[1]), ...keranjang(-0.6, 1.1, -0.3, BUAH[2]),
  [cyl(0.1, 0.1, 5, 5), WHITE, [0.8, 3.4, -0.9]], ...payungBagian(a, b, 2.9, 5.9, 0.8, -0.9),
  [rbox(1.1, 1.3, 0.9, 0.3), a, [0, 1.8, -2.9]], [ball(0.62, 8, 6), '#e8b98a', [0, 2.9, -2.9]], [cone(1.15, 0.75, 10), '#ffe3a0', [0, 3.5, -2.9]], ...both((s) => [[ball(0.09, 4, 3), INK, [s * 0.24, 2.95, -2.32]]]),
])
const payung = (a, b) => bake([[cyl(0.14, 0.14, 5.4, 6), WHITE, [0, 2.7, 0]], ...payungBagian(a, b, 3.3, 5.6), [ball(0.25, 6, 4), WHITE, [0, 6.4, 0]], [box(3.4, 0.9, 1.6), '#d9a45f', [0, 0.6, 0.4]], ...keranjang(-0.9, 1, 0.4, BUAH[3], 0.8), ...keranjang(0.9, 1, 0.4, BUAH[4], 0.8)])
// rumah panggung beratap curam dengan ujung mencuat
const rumah = (a, b) => bake([...both((s) => [-3, 0, 3].map((z) => [cyl(0.28, 0.32, 6, 6), '#8a5a34', [s * 2.8, 1.4, z]])), [rbox(8, 0.5, 9.4, 0.15), '#c98f4a', [0, 4.2, 0]], [rbox(6, 3.4, 6.6, 0.3), a, [0, 6, -0.6]], [new THREE.CylinderGeometry(4.9, 4.9, 8.6, 3), b, [0, 9.2, -0.4], [-PI / 2, 0, 0], [1, 1, 0.72]], ...both((s) => [[box(0.4, 3.4, 0.3), '#ffd23d', [s * 0.7, 13.4, 3.7], [0, 0, -s * 0.5]], [rbox(1.3, 1.3, 0.2, 0.05), '#fff3b0', [s * 1.8, 6.4, 2.75]]]), [rbox(1.3, 2.4, 0.2, 0.05), '#6e4527', [0, 5.6, 2.75]], ...both((s) => [[box(0.2, 1, 2.2), '#8a5a34', [s * 3.8, 4.9, 3.5]]]), [box(1.6, 0.2, 5), '#b07a45', [0, 2.2, 6.2], [0.75, 0, 0]]])
const tumpukan = () => bake([...keranjang(0, 0, 0, BUAH[1], 1.3), ...keranjang(2, 0, 0.6, BUAH[3], 1.1), ...keranjang(-1.7, 0, 1, BUAH[2], 1.1)])

// dermaga kayu menjorok ke air, dengan tangga, tiang tambat, dan muatan
const dermaga = () => bake([...[-4, -2, 0, 2, 4].map((z, i) => [box(4, 0.4, 1.9), i % 2 ? '#c98f4a' : '#b97f40', [0, 1.9, z]]), ...both((s) => [-4, 0, 4].map((z) => [cyl(0.28, 0.32, 5, 6), '#8a5a34', [s * 1.9, 0.9, z]])), ...both((s) => [[cyl(0.34, 0.34, 0.3, 6), '#ff5a5f', [s * 1.9, 3.4, -4]]]), ...[-3, -1, 1, 3].map((x) => [box(1.9, 0.4, 2.4), '#c98f4a', [x, 1.95, 6]]), ...keranjang(-1, 2.1, 1.4, BUAH[0]), ...keranjang(1, 2.1, -1, BUAH[2]), [box(1.4, 1.2, 1.4), '#e0b06a', [2.8, 2.7, 6]]])

// tengaran: jembatan lengkung beratap
const jembatan = () => bake([...Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * 2 - 1, y = 9 * (1 - t * t); return [[rbox(4.2, 1.2, 7, 0.2), i % 2 ? '#e8604a' : '#f07a5a', [t * 22, y + 1.6, 0], [0, 0, -t * 0.72]], ...both((s) => [[cyl(0.24, 0.24, 3, 5), WHITE, [t * 22, y + 3.2, s * 3.3]], [box(4.1, 0.4, 0.4), '#ffd23d', [t * 22, y + 4.7, s * 3.3], [0, 0, -t * 0.72]]])] }).flat(), ...both((s) => [[rbox(3, 12, 6, 0.4), '#c9a27a', [s * 10, 2.4, 0]]]), ...both((s) => both((q) => [[cyl(0.4, 0.4, 9, 6), '#b8443a', [s * 4.6, 15, q * 2.8]]])), [cone(10, 4, 4), '#2f9a8a', [0, 21, 0], [0, PI / 4, 0], [1, 1, 0.75]], [cone(6, 4, 4), '#3fb8a4', [0, 24, 0], [0, PI / 4, 0], [1, 1, 0.75]], [ball(0.9, 8, 6), '#ffd23d', [0, 26.6, 0]], ...[-2.6, 0, 2.6].map((x) => [ball(0.8, 8, 6), '#ff5a5f', [x, 17.6, 3.2], [0, 0, 0], [1, 1.2, 1]])])
// tengaran: perahu raya bermuatan buah raksasa
const perahuRaya = () => bake([[rbox(13, 5, 30, 2), '#2f7fd0', [0, 2, 0]], [rbox(14, 1.2, 31, 0.5), '#ffd23d', [0, 4.8, 0]], ...both((s) => [[rbox(8, 4.6, 8, 1.4), '#2f7fd0', [0, 4.4, s * 17], [-s * 0.45, 0, 0]], [cone(2, 6, 5), '#ffd23d', [0, 9.6, s * 21.4], [s * 0.6, 0, 0]]]),
  [ball(5, 12, 9), '#3f9a45', [-1, 9.6, 7], [0, 0, 0], [1.1, 1, 1.25]], ...[-1, 0, 1].map((k) => [torus(5.05, 0.4, 5, 16), '#2a6f35', [-1, 9.6, 7], [0, k * 1.05 + PI / 2, 0], [1.1, 1, 1.12]]),
  [ball(3.4, 10, 8), '#ff8a2b', [2.4, 8.4, -1.6]], [ball(3.2, 10, 8), '#ff4d5a', [-3.2, 8.2, -2.4]], [ball(3, 10, 8), '#ffd23d', [0.2, 12.4, -2.4]], [cyl(0.2, 0.2, 2, 5), '#6e4527', [0.2, 15.8, -2.4]],
  [ball(3, 9, 7), '#e8a53a', [0, 8.6, -10], [0, 0, 0], [1, 1.3, 1]], ...ring(6, (t) => [[cone(0.8, 4.4, 4), '#4fb94a', [Math.cos(t) * 1.1, 14, -10 + Math.sin(t) * 1.1], [Math.sin(t) * 0.5, 0, -Math.cos(t) * 0.5]]]),
  [cyl(0.4, 0.4, 16, 6), WHITE, [4.6, 13, -6]], ...payungBagian('#ff5a5f', '#fffdf5', 8, 22, 4.6, -6)])

const semangka = (r) => ({ roll: 1, geo: bake([[ball(r, 16, 12), '#58b84a'], ...[0, 1, 2, 3].map((k) => [torus(r * 0.985, r * 0.09, 5, 20), '#1f6b38', [0, 0, 0], [0, (k * PI) / 4, 0]]), [cyl(r * 0.62, r * 0.62, 0.1, 14), '#f3ffe0', [r * 0.79, 0, 0], [0, 0, PI / 2]], [cyl(r * 0.54, r * 0.5, 0.2, 14), '#ff4d5a', [r * 0.8, 0, 0], [0, 0, PI / 2]], ...ring(5, (t) => [[ball(r * 0.07, 5, 4), INK, [r * 0.88, Math.cos(t) * r * 0.3, Math.sin(t) * r * 0.3]]]), [cyl(0.1, 0.16, r * 0.5, 5), '#7a5a2a', [0, r * 1.15, 0], [0, 0, 0.3]]]) })

export default {
  sky: ['#2a9fe6', '#9fe2f6', '#fff0cc'], hemi: ['#ffffff', '#bfe0a8', 1.9], sun: ['#fff0c8', 2.4, [60, 80, -50]], fog: ['#d4f1ec', 180, 640],
  ground: ['#92d45c', '#78c04e', '#c9e070'], hill: 6, base: -6, maxY: 5, water: ['#2fb0a8', 2.4],
  road: { a: '#b9674e', b: '#a95b45', line: '#fff3d9', style: (g, w, h, rnd) => {
    // bata sirip ikan
    g.fillStyle = 'rgba(80,30,25,.35)'; g.fillRect(0, 0, w, h)
    const c = ['#c0705a', '#b2614a', '#c97c62', '#ab5a45']
    for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { g.fillStyle = c[(rnd() * 4) | 0]; g.beginPath(); g.roundRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28, 5); g.fill() }
  } },
  kerb: ['#2f8bff', '#fffdf5'], side: '#e6c48a', slab: '#9a6a44', rail: ['#ff5a5f', '#ffc928', '#fffdf5', '#2fce9b'],
  railGeo: () => bake([[cyl(0.62, 0.62, 0.62, 8), '#ffffff', [0, 0.95, 0], [PI / 2, 0, 0]], [cyl(0.2, 0.2, 1, 5), '#d8d8e2', [0, 0.95, 0], [PI / 2, 0, 0]], [box(0.3, 1.1, 0.3), '#d8d8e2', [0, 0.2, 0]]]),
  cloud: '#ffffff', amb: null,
  arrow: '#3fe0ff', hole: ['#7a4a30', '#1f7f80'], holeRim: '#ffd23d', jet: ['#d8f8ff', '#ffffff'], goo: ['#8a6a3a', '#bff0ff'],
  bumper: (r) => bake([[cyl(r, r, r * 0.5, 14), '#ff5a5f', [0, r * 0.25, 0]], [cyl(r * 0.78, r * 0.95, r * 0.45, 14), WHITE, [0, r * 0.7, 0]], [cyl(r * 0.55, r * 0.76, r * 0.4, 14), '#ff5a5f', [0, r * 1.1, 0]], [ball(r * 0.36, 9, 7), '#3fd6f2', [0, r * 1.45, 0]]]),
  mover: semangka,
  props: () => [[payung('#ff5a5f', '#ffd23d'), 28, 1, 14, 0.9, 1.2, 3.3], [payung('#2f8bff', '#fffdf5'), 24, 1, 14, 0.9, 1.2, 3.3], [perahu('#c9573a', '#ff5fb0', '#fffdf5'), 22, 14, 55, 1, 1.5, 5.6, 'air'], [perahu('#2f8f7a', '#ffb52e', '#ff5a5f'), 20, 14, 70, 1, 1.5, 5.6, 'air'], [rumah('#e8a86a', '#c0503f'), 20, 18, 90, 1, 1.5, 7, 'air'], [rumah('#7fc4c0', '#7a4bb0'), 16, 18, 90, 1, 1.5, 7, 'air'], [dermaga(), 24, 13, 40, 1, 1.4, 5.5, 'air'], [tumpukan(), 34, 1, 9, 0.9, 1.3, 2.7], [palm(), 36, 3, 20, 0.8, 1.25, 1.6]],
  land: () => [[jembatan(), 23, 1.2], [perahuRaya(), 20, 1.2], [jembatan(), 23, 0.9], [perahuRaya(), 20, 0.9]],
}
