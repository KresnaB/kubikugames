// Tema Kebun Teh: perbukitan teh berkabut pagi, semak berderet, pemetik bercaping, dan teko raksasa
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, PI, INK, WHITE } from '../kartProps.js'

const WOOD = '#8a5a34', REED = '#d8a95a', LEAF = '#4f9f3a', YOUNG = '#a6d84f'

/** tiga larik semak teh membulat dengan pucuk muda di atasnya, sejajar jalan */
const larik = () => bake([-1, 0, 1].flatMap((t) => [
  [new THREE.CapsuleGeometry(1.35, 9.4, 1, 7), t ? '#2f7d3a' : '#378a3f', [t * 0.8, 0.5, t * 3.2], [0, 0, PI / 2], [1.15, 1, 1]],
  [new THREE.CapsuleGeometry(0.85, 9.2, 1, 6), t ? '#7cc142' : YOUNG, [t * 0.8, 1.5, t * 3.2], [0, 0, PI / 2], [0.8, 1, 1]],
]))
/** saung pemetik: panggung kayu, atap ijuk melengkung, nampan pucuk teh */
const saung = () => bake([
  ...both((s) => both((t) => [[cyl(0.2, 0.24, 5, 6), WOOD, [s * 2.6, 2.4, t * 2]]])),
  [rbox(6.4, 0.4, 5.2, 0.12), '#b07a45', [0, 1.6, 0]], [rbox(6.2, 0.9, 0.24, 0.08), REED, [0, 2.4, -2.1]],
  ...both((s) => [[rbox(8, 0.5, 3.6, 0.2), '#c08a3e', [0, 5.6, s * 1.6], [s * 0.6, 0, 0]], [rbox(8.4, 0.4, 1.6, 0.18), '#e3b65c', [0, 4.75, s * 3], [s * 0.3, 0, 0]]]),
  [cyl(0.36, 0.36, 8.6, 7), '#7a4b2a', [0, 6.6, 0], [0, 0, PI / 2]],
  ...both((s) => [[cyl(1.1, 0.9, 0.3, 12), REED, [s * 1.5, 2, 1.2]], [ball(0.85, 8, 5), YOUNG, [s * 1.5, 2.15, 1.2], [0, 0, 0], [1, 0.4, 1]]]),
])
/** keranjang anyaman penuh pucuk teh */
const keranjang = () => bake([
  [cyl(1.7, 1.15, 2.5, 12), REED, [0, 1.2, 0]], ...[0.5, 1.3].map((y) => [torus(1.25 + y * 0.24, 0.12, 5, 14), '#a8733a', [0, y, 0], [PI / 2, 0, 0]]),
  [torus(1.7, 0.2, 5, 14), '#a8733a', [0, 2.4, 0], [PI / 2, 0, 0]], [ball(1.6, 10, 6), LEAF, [0, 2.4, 0], [0, 0, 0], [1, 0.6, 1]],
  ...ring(6, (a, i) => [[cone(0.34, 1.2, 4), i % 2 ? YOUNG : '#7cc142', [Math.cos(a) * 0.8, 3.2, Math.sin(a) * 0.8], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], [1, 1, 0.5]]]),
])
/** pemetik teh bercaping dengan bakul di punggung */
const pemetik = (baju, kain) => bake([
  [cyl(0.75, 0.95, 1.6, 9), kain, [0, 0.8, 0]], [rbox(1.7, 1.6, 1.2, 0.45), baju, [0, 2.2, 0]], [ball(0.78, 10, 8), '#f0c08e', [0, 3.6, 0]],
  [cone(1.7, 1.1, 14), '#f0d089', [0, 4.45, 0]], [torus(0.72, 0.1, 5, 12), '#e9573f', [0, 4.1, 0], [PI / 2, 0, 0]],
  ...both((s) => [[ball(0.1, 5, 4), INK, [s * 0.28, 3.62, 0.74]], [rbox(0.45, 0.45, 1.3, 0.18), baju, [s * 0.95, 2.4, 0.5], [0.4, 0, 0]], [ball(0.26, 6, 5), '#f0c08e', [s * 0.9, 2.1, 1.15]]]),
  [cyl(0.75, 0.5, 1.4, 9), REED, [0, 2.4, -1.1]], [ball(0.7, 8, 5), YOUNG, [0, 3.1, -1.1], [0, 0, 0], [1, 0.55, 1]], [ball(0.3, 6, 5), YOUNG, [0.4, 2.1, 1.4]],
])
/** pohon pelindung ramping bertajuk bertingkat */
const pelindung = () => bake([[cyl(0.3, 0.5, 9, 6), '#9a8a78', [0, 4.5, 0]], [ball(2.5, 8, 6), '#5fae7a', [0, 7, 0], [0, 0, 0], [1, 0.55, 1]], [ball(2, 8, 6), '#79c28c', [0.4, 9, 0.2], [0, 0, 0], [1, 0.6, 1]], [ball(1.3, 7, 5), '#97d69f', [-0.1, 10.7, 0], [0, 0, 0], [1, 0.75, 1]]])
/** teko raksasa di atas tatakan dengan dua cangkir dan kepul uap */
const teko = () => bake([
  [cyl(19, 15, 2, 28), '#fff8e6', [0, 1, 0]], [torus(18.4, 0.7, 6, 32), '#e9573f', [0, 2, 0], [PI / 2, 0, 0]],
  [ball(10, 20, 14), '#fff8e6', [0, 11, 0], [0, 0, 0], [1, 0.86, 1]], [cyl(5.6, 6.6, 1.6, 20), '#e9573f', [0, 3, 0]],
  [torus(9.9, 0.7, 6, 30), '#4f9f3a', [0, 11, 0], [PI / 2, 0, 0]], [torus(9, 0.4, 6, 30), '#ffc845', [0, 14.4, 0], [PI / 2, 0, 0]],
  [cyl(5.2, 6.2, 1.4, 20), '#e9573f', [0, 19.2, 0]], [ball(5, 14, 8), '#fff8e6', [0, 19.6, 0], [0, 0, 0], [1, 0.42, 1]], [ball(1.4, 10, 8), '#ffc845', [0, 22.6, 0]],
  [torus(5, 1.2, 8, 16, PI * 1.1), '#e9573f', [-9.4, 11.5, 0], [0, 0, PI * 0.47]],
  [cyl(1.5, 2.9, 9, 12), '#fff8e6', [11.4, 13, 0], [0, 0, -0.85]], [cyl(2, 1.6, 1.2, 12), '#e9573f', [15, 16.2, 0], [0, 0, -0.85]],
  ...ring(5, (a) => [[cone(1.1, 3, 4), LEAF, [Math.cos(a) * 1.4, 11 + Math.sin(a) * 1.4, 9.9], [0, 0, a - PI / 2], [1, 1, 0.35]]]),
  ...both((s) => [[cyl(3, 1.9, 3.4, 16), '#fff8e6', [s * 8, 3.7, 12]], [cyl(2.7, 2.7, 0.2, 16), '#c9702c', [s * 8, 5.35, 12]], [torus(1.1, 0.3, 6, 10), '#4f9f3a', [s * 11.2, 3.9, 12]]]),
  ...[[17.4, 20, 1.5], [19, 23.4, 2.1], [18, 27.6, 2.8]].map(([x, y, r]) => [ball(r, 8, 6), WHITE, [x, y, 0]]),
])
/** pabrik teh tua: atap seng merah, jendela berderet, cerobong */
const pabrik = () => bake([
  [rbox(26, 9, 12, 0.4), '#fdf3dc', [0, 4.5, 0]], [rbox(26.4, 1.4, 12.4, 0.2), '#4f9f3a', [0, 1, 0]],
  ...both((s) => [[rbox(28, 0.7, 8.4, 0.2), '#d9513c', [0, 11, s * 3.4], [s * 0.52, 0, 0]], ...[-9, -3, 3, 9].flatMap((x) => [[rbox(3, 3.2, 0.3, 0.1), '#7fc7d8', [x, 5.6, s * 6.05]], [box(0.3, 3.2, 0.4), WHITE, [x, 5.6, s * 6.05]]])]),
  [rbox(28.4, 0.8, 1.4, 0.2), '#a83a2b', [0, 13.1, 0]], [cyl(1.1, 1.5, 12, 10), '#c9704e', [8, 14, -3]], [cyl(1.4, 1.4, 0.8, 10), WHITE, [8, 20, -3]],
])
/** punggung gunung hijau berselendang kabut */
const gunung = () => bake([[0, 0, 46, 58, '#5f9f86'], [40, 10, 34, 38, '#74b190'], [-42, 8, 38, 44, '#6aa98a']].flatMap(([x, z, r, h, c], i) => [[cone(r, h, 8), c, [x, h / 2 - 3, z], [0, i, 0]], [torus(r * 0.56, 2.6, 5, 14), '#f4fbf2', [x, h * 0.4, z], [PI / 2, 0, 0], [1, 1, 0.8]]]))

export default {
  sky: ['#6fb6d6', '#c4e6dc', '#fff3d2'], hemi: ['#fffbe8', '#7fb46a', 1.9], sun: ['#ffe7b0', 2.3, [-70, 60, 50]], fog: ['#dcf0e2', 95, 470],
  ground: ['#79bd4c', '#64aa42', '#9bd163'], hill: 34, base: 0, maxY: 99, steps: 3.4, water: null,
  road: {
    a: '#7b7f95', b: '#70748b', line: '#fff6d8',
    // aspal lembap bertabur daun teh
    style: (g, w, h, rnd) => {
      g.fillStyle = '#70748b'
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64)
      for (let i = 0; i < 46; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * 6.3); g.fillStyle = i % 3 ? '#8fc255' : '#5f9f45'; g.globalAlpha = 0.75; g.beginPath(); g.ellipse(0, 0, 9, 4, 0, 0, 7); g.fill(); g.restore() }
    },
  },
  kerb: ['#e9573f', '#fff8e6'], side: '#93c765', slab: '#a5764a', goo: ['#7a5a35', '#a5804f'],
  rail: ['#e2c65c', '#c9aa45'], cloud: '#ffffff', amb: { n: 120, color: '#ffffff', size: 30, vel: [2.4, 0.2, 1] },
  // pagar bambu dua batang
  railGeo: () => bake([[cyl(0.26, 0.26, 1, 6), '#ffffff', [0, 1.25, 0], [PI / 2, 0, 0]], [box(0.36, 0.36, 1), '#e4e4e4', [0, 0.6, 0]], [cyl(0.24, 0.26, 1.8, 5), '#cfc6b4', [0, 0.75, 0]]]),
  // bakul bundar menggelinding, pucuk teh menyembul
  mover: (r) => ({ roll: 1, geo: bake([[ball(r, 12, 9), '#ecd9a0'], ...[-0.5, -0.17, 0.17, 0.5].map((y, i) => [torus(r * Math.sqrt(1 - y * y), r * 0.1, 4, 16), i % 2 ? '#8a5a34' : '#b98a4c', [0, y * r, 0], [PI / 2, 0, 0]]), ...both((s) => [[ball(r * 0.68, 8, 6), LEAF, [0, s * r * 0.5, 0]], ...ring(6, (a) => [[cone(r * 0.24, r * 0.7, 4), YOUNG, [Math.cos(a) * r * 0.42, s * r * 1.05, Math.sin(a) * r * 0.42], [s < 0 ? PI : 0, a, 0], [1, 1, 0.5]]])])]) }),
  props: () => [[larik(), 400, 0.8, 95, 0.85, 1.3, 5], [pemetik('#ff7a59', '#5a4fb0'), 21, 1.5, 16, 1, 1.3, 1.6], [pemetik('#3fb6d8', '#c9423f'), 18, 1.5, 16, 1, 1.3, 1.6], [keranjang(), 24, 1.5, 12, 0.9, 1.4, 1.8], [saung(), 13, 4, 40, 1, 1.4, 4.6], [pelindung(), 60, 4, 90, 0.9, 1.6, 2.4]],
  land: () => [[teko(), 20, 1.3], [pabrik(), 16, 1.2], [gunung(), 44, 1.1, 0, 'jauh'], [gunung(), 44, 0.9, 0, 'jauh']],
}
