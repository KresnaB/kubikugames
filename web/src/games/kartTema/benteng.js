// Benteng Karang: benteng batu tua di tebing laut
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { palm, boat, both, ring, rock, PI, INK, WHITE } from '../kartProps.js'

const BATU = '#cfc3a8', TUA = '#b3a78f', GELAP = '#8d836f', MERAH = '#e2483f', BESI = '#3d4252', KAYU = '#9a6238'
const gerigi = (n, r, y, s, c = BATU) => ring(n, (a) => [[box(s, s * 1.1, s * 0.8), c, [Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0]]])
const persegi = (w, y, s, k) => both((q) => Array.from({ length: k }, (_, i) => (i / (k - 1) - 0.5) * w).flatMap((t) => [[box(s, s, s), BATU, [t, y, (q * w) / 2]], [box(s, s, s), BATU, [(q * w) / 2, y, t]]]))

const bendera = (c) => bake([
  [cyl(1, 1.25, 1.2, 8), TUA, [0, 0.5, 0]], [cyl(0.13, 0.18, 9.4, 6), '#7a5236', [0, 5, 0]], [ball(0.28, 7, 6), '#ffd23d', [0, 9.8, 0]],
  ...[0, 1, 2, 3].map((i) => [box(0.95, 1.15, 0.14), c, [0.6 + i * 0.86, 8.7 - i * 0.05, Math.sin(i * 1.7) * 0.22], [0, Math.cos(i * 1.7) * 0.4, 0]]), ...[0, 1, 2, 3].map((i) => [box(0.95, 1.1, 0.14), WHITE, [0.6 + i * 0.86, 7.6 - i * 0.05, Math.sin(i * 1.7) * 0.22], [0, Math.cos(i * 1.7) * 0.4, 0]]),
])
// meriam tua dan tumpukan pelurunya
const meriam = () => bake([
  [rbox(2, 0.9, 3.4, 0.2), KAYU, [0, 1.1, -0.4]], ...both((s) => [-1.4, 0.7].flatMap((z) => [[cyl(0.68, 0.68, 0.36, 10), '#6e4527', [s * 1.15, 0.65, z], [0, 0, PI / 2]], [ball(0.2, 6, 5), '#ffd23d', [s * 1.36, 0.65, z]]])),
  [cyl(0.62, 0.85, 4.4, 11), BESI, [0, 2.1, 0.8], [PI / 2 - 0.2, 0, 0]], [torus(0.64, 0.17, 6, 12), '#59607a', [0, 2.53, 2.94], [-0.2, 0, 0]], [ball(0.8, 9, 7), BESI, [0, 1.65, -1.4]], [cyl(0.42, 0.42, 0.1, 10), INK, [0, 2.55, 3], [PI / 2 - 0.2, 0, 0]],
  ...[[2.3, 0.45, 0], [3.2, 0.45, 0.2], [2.7, 0.45, 0.9], [2.75, 1.15, 0.35]].map((p) => [ball(0.5, 8, 6), BESI, p]),
])
const menara = () => bake([
  [cyl(2.5, 3.2, 9, 10), BATU, [0, 4.4, 0]], [cyl(3.3, 3.6, 1, 10), GELAP, [0, 0.4, 0]], [cyl(3.3, 2.6, 1.3, 10), TUA, [0, 9.4, 0]], ...gerigi(8, 2.95, 10.6, 1.1), [cyl(0.12, 0.12, 3, 5), KAYU, [0, 11.5, 0]], [cone(2, 2.2, 8), MERAH, [0, 13.6, 0]],
  [rbox(1.3, 2.3, 0.4, 0.15), '#6e4527', [0, 1.7, 2.95]], ...[4.8, 7].map((y) => [box(0.5, 1.1, 0.4), INK, [0, y, 2.7]]), ...both((s) => [[box(0.9, 0.5, 0.3), GELAP, [s * 1.3, 3.8 + s, 2.45], [0, s * 0.45, 0]]]),
])
const tembok = () => bake([
  [box(9, 4, 1.8), BATU, [0, 1.8, 0]], [box(9.4, 0.5, 2.2), GELAP, [0, 0.1, 0]], ...[-3.8, -1.9, 0, 1.9].map((x) => [box(1.1, 1.2, 1.9), TUA, [x, 4.3, 0]]), [box(1.8, 1.8, 1.8), TUA, [4.2, 0.7, 1.2], [0.2, 0.5, 0.3]],
  ...[[-2.8, 2.4], [0.6, 1.3], [2.6, 2.7], [-0.9, 3]].map(([x, y]) => [box(1.3, 0.6, 0.2), TUA, [x, y, 0.9]]), [box(1.6, 2, 0.3), MERAH, [-0.9, 2, 1]], [cone(0.8, 0.8, 4), MERAH, [-0.9, 0.7, 1], [PI, 0, 0], [1, 1, 0.2]], [ball(0.4, 7, 5), '#ffd23d', [-0.9, 2.2, 1.12], [0, 0, 0], [1, 1, 0.4]],
])
const tong = () => bake([[0, 0, 0], [2, 0, 0.4], [1, 1.9, 0.2]].flatMap(([x, y, z]) => [[cyl(0.8, 0.8, 1.9, 9), '#b5723f', [x, y + 0.9, z]], [cyl(0.88, 0.88, 0.22, 9), BESI, [x, y + 0.45, z]], [cyl(0.88, 0.88, 0.22, 9), BESI, [x, y + 1.4, z]]]))
// karang runcing berbuih di laut
const karang = () => bake([[rock(2.6), '#8d8f9c', [0, 1, 0], [0.3, 0.2, 0], [1, 1.7, 1]], [rock(1.7), '#a5a8b5', [2.6, 0.4, 0.8], [0.8, 0, 0.3], [1, 1.4, 1]], [torus(3.6, 0.5, 5, 14), WHITE, [0.6, 0.25, 0.2], [PI / 2, 0, 0], [1.15, 1, 0.5]]])

// berdiri di atas pulau karang tinggi supaya terlihat dari seluruh lintasan
const benteng = () => { const g = bake([
  [new THREE.CylinderGeometry(25, 33, 13, 9), '#8fb765', [0, -7.4, 0]], [new THREE.CylinderGeometry(31, 38, 24, 9), '#9c927e', [0, -21, 0], [0, 0.3, 0]], [torus(37, 2, 5, 26), WHITE, [0, -31, 0], [PI / 2, 0, 0], [1, 1, 0.4]],
  [box(34, 5, 34), GELAP, [0, 1.5, 0]], [box(31, 10, 31), BATU, [0, 7.5, 0]], [box(32, 1, 32), TUA, [0, 12.6, 0]], ...persegi(30.5, 14, 1.9, 8),
  ...both((s) => both((t) => [[cyl(4.4, 5.4, 19, 12), BATU, [s * 15, 8.5, t * 15]], [cyl(5.4, 4.5, 2, 12), TUA, [s * 15, 18.6, t * 15]], ...ring(8, (a) => [[box(1.6, 1.8, 1.3), BATU, [s * 15 + Math.sin(a) * 4.8, 20.3, t * 15 + Math.cos(a) * 4.8], [0, a, 0]]]), [box(0.9, 2, 0.5), INK, [s * 15, 12, t * 15 + (t > 0 ? 4.8 : -4.8)]]])),
  [box(13, 15, 13), '#ddd2b8', [0, 18, 0]], [box(14.4, 1, 14.4), TUA, [0, 25.5, 0]], ...persegi(13, 26.8, 1.7, 5), [cyl(0.25, 0.3, 11, 6), '#7a5236', [0, 31, 0]], [box(6.4, 2, 0.3), MERAH, [3.3, 35.4, 0]], [box(6.4, 2, 0.3), WHITE, [3.3, 33.4, 0]],
  [cyl(3.4, 3.4, 0.8, 14), '#6e4527', [0, 6.6, 15.6], [PI / 2, 0, 0]], [box(6.8, 5.6, 0.8), '#6e4527', [0, 3.8, 15.6]], ...[-2, 0, 2].map((x) => [box(0.4, 8.6, 0.3), BESI, [x, 5, 16.1]]),
  ...both((s) => [[box(3, 6.5, 0.4), MERAH, [s * 7.6, 8, 15.7]], [cone(1.5, 1.6, 4), MERAH, [s * 7.6, 4.2, 15.7], [PI, 0, 0], [1.4, 1, 0.14]], [box(1.6, 2.4, 0.4), INK, [s * 3, 20, 6.5]], [cyl(0.7, 0.8, 3.4, 8), BESI, [s * 11, 10.4, 16.4], [PI / 2, 0, 0]]]),
]); g.translate(0, 32, 0); return g }
// kelomang bercangkang menara benteng
const kelomang = () => ({
  geo: bake([
    [rbox(2.8, 1.2, 2.8, 0.5), '#ff8a4d', [0, 1.1, 0.5]], [cyl(1.35, 1.7, 2.6, 10), '#e8dcc0', [0, 2.6, -0.7]], [cyl(1.75, 1.4, 0.6, 10), TUA, [0, 4, -0.7]], ...ring(6, (a) => [[box(0.7, 0.7, 0.5), '#e8dcc0', [Math.sin(a) * 1.5, 4.6, -0.7 + Math.cos(a) * 1.5], [0, a, 0]]]), [box(0.5, 0.9, 0.3), INK, [0, 2.9, 0.78]],
    [cyl(0.07, 0.07, 2, 5), '#7a5236', [0, 5.2, -0.7]], [box(1.1, 0.7, 0.1), MERAH, [0.55, 5.9, -0.7]],
    ...both((s) => [[cyl(0.1, 0.1, 0.9, 5), '#ff8a4d', [s * 0.55, 1.9, 1.7]], [ball(0.36, 8, 7), WHITE, [s * 0.55, 2.4, 1.75]], [ball(0.19, 6, 5), INK, [s * 0.52, 2.42, 2]], [rbox(1.2, 1, 1.1, 0.35), '#f0603a', [s * 1.9, 1.3, 1.9]], [rbox(0.45, 0.9, 0.5, 0.15), '#ffb07a', [s * 2.2, 2, 2.2], [0, 0, -s * 0.3]], ...[-0.6, 0.3, 1.1].map((z) => [cyl(0.15, 0.1, 1.5, 5), '#f0603a', [s * 1.7, 0.6, z], [0, 0, s * 0.8]])]),
  ]),
})
// balok batu besar dengan lumut tipis
const paving = (g, w, h, rnd) => {
  g.fillStyle = '#5c6478'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const X = x * 128 + (y % 2) * 64; g.fillStyle = ['#7b8399', '#727a90', '#848ca1'][(rnd() * 3) | 0]; g.beginPath(); g.roundRect(X + 3, y * 64 + 3, 122, 58, 8); g.fill(); if (rnd() < 0.2) { g.fillStyle = 'rgba(120,170,110,.4)'; g.fillRect(X + 12, y * 64 + 48, 60, 9) } }
}

export default {
  sky: ['#1c62b8', '#7cc9ea', '#fff0d0'], hemi: ['#ffffff', '#a8c0a8', 1.9], sun: ['#fff0cc', 2.5, [60, 70, -60]], fog: ['#cfeaf2', 190, 660],
  ground: ['#86bf5c', '#74ad52', '#a9cf6c'], hill: 9, base: -19, maxY: 99, steps: 4.4, water: ['#1f8fc4', -2.4],
  road: { a: '#7b8399', b: '#727a90', line: '#fff3d9', style: paving }, kerb: [MERAH, '#fffdf5'], side: '#b8a98c', slab: '#94886f', goo: ['#5a5348', '#bfeaf7'],
  rail: ['#d6cbb2', '#c3b79c', '#cdc1a6'], cloud: '#ffffff', amb: { n: 90, color: '#ffffff', size: 15, vel: [5, 1.4, 2] },
  railGeo: () => bake([[box(1.3, 1.1, 1), '#ffffff', [0, 0.45, 0]], [box(1.3, 0.75, 0.5), '#e4e4ea', [0, 1.35, 0]]]),
  mover: () => kelomang(), hole: ['#5b5248', '#16202e'], holeRim: '#e6dcc2', jet: ['#e6f8ff', '#8fdcf7'], arrow: '#ffffff',
  props: () => [[bendera(MERAH), 76, 1.5, 9, 0.9, 1.2, 1.5], [meriam(), 46, 1.5, 12, 0.95, 1.3, 3], [menara(), 24, 4, 30, 0.9, 1.4, 3.8], [tembok(), 20, 3, 28, 0.9, 1.3, 5], [tong(), 26, 1.6, 14, 0.9, 1.2, 1.9], [palm(), 22, 5, 40, 0.8, 1.2, 1.8], [karang(), 36, 26, 150, 1, 2.6, 4, 'air'], [boat(), 8, 40, 150, 1.3, 2, 9, 'air']],
  land: () => [[benteng(), 38, 1.6, 0, 'jauh'], [benteng(), 38, 1.15], [menara(), 4, 2.6]],
}
