// Tema Padang Savana: rumput keemasan, akasia berpayung, banteng, merak, dan gundukan rayap
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, PI, INK, WHITE } from '../kartProps.js'

const TANAH = '#c4643c'

/** gundukan rayap: menara tanah merah berlubang-lubang */
const rayap = () => bake([[new THREE.CylinderGeometry(0.9, 2.1, 5, 8), TANAH, [0, 2.4, 0]], [ball(0.95, 8, 6), '#d67a4c', [0, 5, 0], [0, 0, 0], [1, 1.3, 1]], [new THREE.CylinderGeometry(0.5, 1.2, 3.2, 7), '#d67a4c', [1.5, 1.5, 0.5], [0, 0, -0.14]], [new THREE.CylinderGeometry(0.4, 1, 2.4, 7), '#b35632', [-1.4, 1.1, 0.7], [0, 0, 0.16]], ...[[0, 3.4, 1.35], [0.5, 2, 1.75], [-0.6, 1.2, 1.95]].map(([x, y, z]) => [ball(0.3, 6, 5), '#5e2b1c', [x, y, z], [0, 0, 0], [1, 1.2, 0.5]])])
/** akasia berpayung datar */
const akasia = () => bake([
  [cyl(0.4, 0.75, 5, 7), '#8a5f41', [0, 2.4, 0], [0, 0, 0.06]], ...both((s) => [[cyl(0.22, 0.38, 4.4, 6), '#8a5f41', [s * 1.4, 6, s * 0.4], [0, 0, -s * 0.7]]]),
  [ball(5, 12, 6), '#7f9f3a', [0, 8.2, 0], [0, 0, 0], [1.1, 0.2, 1]], [ball(3.5, 10, 6), '#9dbb48', [1.8, 9.2, 0.6], [0, 0, 0], [1, 0.24, 1]], [ball(2.7, 10, 6), '#8fae40', [-2.8, 9, -0.8], [0, 0, 0], [1, 0.24, 1]],
])
/** merak memekarkan ekor */
const merak = () => bake([
  [ball(0.95, 10, 8), '#1f7fd0', [0, 1.6, 0], [0, 0, 0], [0.9, 0.9, 1.25]], [cyl(0.24, 0.42, 1.9, 7), '#2a94e6', [0, 2.8, 0.85], [0.2, 0, 0]], [ball(0.45, 8, 6), '#2a94e6', [0, 3.9, 1.05]], [cone(0.16, 0.5, 5), '#ffc928', [0, 3.85, 1.6], [PI / 2, 0, 0]],
  ...[-1, 0, 1].map((i) => [ball(0.13, 5, 4), '#3fe0c8', [i * 0.24, 4.6, 0.95]]), ...both((s) => [[ball(0.09, 5, 4), WHITE, [s * 0.32, 4, 1.35]], [cyl(0.08, 0.08, 0.9, 4), '#8a6248', [s * 0.35, 0.45, 0.1]]]),
  ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 2.7, x = Math.sin(a), y = Math.cos(a); return [[box(0.95, 3.4, 0.14), i % 2 ? '#1fa67a' : '#2fc08c', [x * 2, 1.7 + y * 2, -0.7 - (i % 2) * 0.1], [0, 0, -a]], [cyl(0.55, 0.55, 0.14, 7), '#ffc928', [x * 3.5, 1.7 + y * 3.5, -0.6], [PI / 2, 0, 0]], [cyl(0.32, 0.32, 0.14, 6), '#2447b8', [x * 3.5, 1.7 + y * 3.5, -0.5], [PI / 2, 0, 0]]] }).flat(),
])
/** rumpun rumput tinggi keemasan */
const rumput = () => bake(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.35 * Math.sqrt(i) * 1.3; return [cone(0.32, 2.2 + (i % 3) * 0.7, 3), ['#f0cf5c', '#d9a93a', '#fbe38a'][i % 3], [Math.cos(a) * r, 1.1, Math.sin(a) * r], [Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3]] }))
/** badan banteng: cokelat tua, kaus kaki dan pantat putih, tanduk melengkung */
const banteng = (c = '#6b3524', c2 = '#7f432e') => [
  [rbox(2.7, 2.5, 4.8, 0.8), c, [0, 2.8, -0.4]], [rbox(2.2, 1.3, 1.9, 0.6), c2, [0, 4.1, 0.9]], [rbox(1.7, 1.7, 1.8, 0.5), c2, [0, 3.4, 2.8]], [rbox(1.4, 0.9, 0.8, 0.35), '#f0d9c4', [0, 2.9, 3.7]], [rbox(2.2, 1.8, 0.3, 0.14), WHITE, [0, 2.8, -2.8]],
  ...both((s) => [[torus(0.95, 0.23, 5, 8, PI * 0.62), '#fff1d0', [s * 1.05, 5, 2.7], [0, 0, s > 0 ? -PI * 0.5 : PI * 0.88]], [ball(0.24, 7, 5), WHITE, [s * 0.75, 3.7, 3.62]], [ball(0.14, 6, 4), INK, [s * 0.75, 3.7, 3.82]], [ball(0.13, 5, 4), INK, [s * 0.32, 3, 4.1]], [rbox(0.9, 0.35, 0.5, 0.14), c, [s * 1.3, 3.9, 2.5], [0, 0, -s * 0.2]],
    ...[-1.9, 1.2].flatMap((z) => [[rbox(0.8, 1.2, 0.8, 0.24), c, [s * 0.85, 1.4, z]], [rbox(0.82, 0.9, 0.82, 0.22), WHITE, [s * 0.85, 0.5, z]]])]),
]
/** menara pandang kayu beratap ilalang */
const menara = () => bake([
  ...both((s) => both((t) => [[cyl(0.5, 0.7, 19, 6), '#8a5f41', [s * 4, 9, t * 4], [t * 0.09, 0, -s * 0.09]]])), ...[5, 11].flatMap((y) => [0, 1, 2, 3].map((k) => [box(9 - y * 0.18, 0.5, 0.5), '#a9764e', [k % 2 ? 0 : (k - 1) * (4.5 - y * 0.09), y, k % 2 ? (k - 2) * (4.5 - y * 0.09) : 0], [0, k % 2 ? 0 : PI / 2, 0]])),
  [rbox(11, 0.8, 11, 0.2), '#b98455', [0, 17, 0]], ...[0, 1, 2, 3].map((k) => [rbox(11, 1.8, 0.4, 0.1), k % 2 ? '#e0533d' : '#fff3d9', [Math.sin((k * PI) / 2) * 5.3, 18.3, Math.cos((k * PI) / 2) * 5.3], [0, (k * PI) / 2, 0]]),
  ...both((s) => both((t) => [[cyl(0.3, 0.3, 6, 6), '#8a5f41', [s * 4.4, 20, t * 4.4]]])), [cone(9.4, 5, 8), '#d9a441', [0, 25, 0]], [cone(6, 3.6, 8), '#f0c55c', [0, 26.8, 0]], [cyl(0.14, 0.14, 5, 5), WHITE, [0, 30.4, 0]], [rbox(3.4, 1.8, 0.2, 0.08), '#e0533d', [1.8, 31.8, 0]],
])
/** gunung api tua berpuncak rompal, ungu di kejauhan */
const gunung = () => bake([[new THREE.CylinderGeometry(20, 74, 46, 11), '#a5789a', [0, 20, 0]], [new THREE.CylinderGeometry(20.4, 33, 11, 11), '#c096a8', [0, 38, 0]], [cone(12, 15, 6), '#c096a8', [-12, 46, 2]], [cone(9, 10, 6), '#a5789a', [11, 45, -4]], [cone(34, 24, 8), '#b98a9c', [52, 9, 12]], [cone(28, 18, 8), '#c79aa0', [-56, 7, 14]]])

export default {
  sky: ['#2f8fd8', '#a5d9ea', '#ffe9b4'], hemi: ['#fff6dc', '#d9b050', 1.9], sun: ['#ffdf9e', 2.6, [-80, 55, 40]], fog: ['#fbe9bd', 190, 680],
  ground: ['#e8c352', '#d9ae40', '#f6de83'], hill: 13, base: 0, maxY: 99, water: ['#4bb9c4', -3],
  road: {
    a: '#6b6472', b: '#625b69', line: '#fff6df',
    // aspal kering berdebu: retak halus dan sapuan pasir di tepi
    style: (g, w, h, rnd) => {
      g.fillStyle = '#625b69'
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64)
      for (let i = 0; i < 130; i++) { const s = rnd() < 0.5; g.fillStyle = '#e8c352'; g.globalAlpha = 0.12 + rnd() * 0.25; g.fillRect(s ? rnd() * 80 : w - rnd() * 80 - 30, rnd() * h, 30, 6 + rnd() * 22) }
      g.globalAlpha = 0.35; g.strokeStyle = '#3f3947'; g.lineWidth = 2
      for (let i = 0; i < 12; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo((x += rnd() * 40 - 20), (y += rnd() * 30)); g.stroke() }
      g.globalAlpha = 1
    },
  },
  kerb: ['#e0533d', '#fff3d9'], side: '#d99a4e', slab: '#a8603c', goo: ['#b5763c', '#e9d9a0'], arrow: '#fff3d9',
  rail: ['#b98455', '#a06f45', '#d9a066'], cloud: '#fff6e6', amb: { n: 110, color: '#fff0b8', size: 16, vel: [9, 0.4, 4] },
  // pagar dahan bersilang
  railGeo: () => bake([[cyl(0.2, 0.2, 1, 5), '#ffffff', [0, 1.2, 0], [PI / 2, 0, 0]], [box(0.26, 1.7, 0.26), '#ececec', [0.14, 0.65, 0], [0.7, 0, 0]], [box(0.26, 1.7, 0.26), '#d8d8d8', [-0.14, 0.65, 0], [-0.7, 0, 0]]]),
  mover: () => ({ geo: bake(banteng()) }),
  // gundukan rayap kenyal berwajah
  bumper: (r) => bake([[new THREE.CylinderGeometry(r * 0.72, r, r * 0.9, 12), TANAH, [0, r * 0.42, 0]], [ball(r * 0.74, 12, 8), '#e08a55', [0, r * 0.9, 0], [0, 0, 0], [1, 0.95, 1]], [torus(r * 0.95, r * 0.12, 6, 18), '#fff3d9', [0, r * 0.16, 0], [PI / 2, 0, 0]], ...[0, PI].flatMap((t) => both((s) => [[ball(r * 0.15, 7, 6), WHITE, [s * r * 0.27, r * 1.05, Math.cos(t) * r * 0.68]], [ball(r * 0.09, 6, 5), INK, [s * r * 0.27, r * 1.05, Math.cos(t) * r * 0.8]]])), ...both((s) => [[cyl(r * 0.05, r * 0.05, r * 0.6, 5), '#5e2b1c', [s * r * 0.25, r * 1.75, 0], [0, 0, -s * 0.4]], [ball(r * 0.12, 6, 5), '#ffc928', [s * r * 0.37, r * 2, 0]]])]),
  props: () => [[rayap(), 42, 2, 50, 0.9, 1.6, 2.4], [akasia(), 54, 6, 100, 1, 1.9, 4], [rumput(), 420, 0.8, 50, 0.9, 1.6, 1.1], [merak(), 22, 2, 16, 0.9, 1.25, 2.6], [bake(banteng('#8a4a2e', '#9c5838')), 10, 8, 50, 0.9, 1.1, 3]],
  land: () => [[menara(), 9, 1.4], [akasia(), 6, 3.6], [gunung(), 60, 1, 0, 'jauh'], [menara(), 9, 1.1]],
}
