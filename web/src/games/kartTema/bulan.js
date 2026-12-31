// Pangkalan Bulan: dataran kawah abu-abu, langit hitam, kubah hunian, roket
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rock, rocks, INK, WHITE, PI } from '../kartProps.js'

const ORANYE = '#ff7a3d', BIRU = '#5fd8ff'
const kawah = () => bake([
  [cyl(4.4, 4.4, 0.3, 12), '#565c74', [0, 0.3, 0]],
  ...ring(11, (a, i) => [[rock(1.5), i % 2 ? '#d3d6e0' : '#bcc0ce', [Math.cos(a) * 5, 0.3, Math.sin(a) * 5], [0.3, a, 0], [1, 0.75 + (i % 3) * 0.16, 1.1]]]),
])
const kubah = () => ({
  geo: bake([[ball(5, 14, 8), '#f1f4fb', [0, 0.4, 0], [0, 0, 0], [1, 0.92, 1]], [cyl(5.4, 5.7, 1.2, 14), '#8e96b0', [0, 0.6, 0]], [torus(4.35, 0.24, 5, 18), ORANYE, [0, 2.7, 0], [PI / 2, 0, 0]],
    [cyl(1.7, 1.7, 4.4, 10), '#dfe4f0', [0, 1.5, 4.4], [PI / 2, 0, 0]], [torus(1.7, 0.26, 5, 12), ORANYE, [0, 1.5, 6.6]], [cyl(0.1, 0.1, 3, 5), '#8e96b0', [0, 6.2, 0]]]),
  glow: bake([...ring(7, (a, i) => (i === 0 ? [] : [[ball(0.72, 8, 6), '#ffe9a3', [Math.sin(a) * 3.95, 3.35, Math.cos(a) * 3.95]]])), [cyl(1.25, 1.25, 0.2, 10), BIRU, [0, 1.5, 6.6], [PI / 2, 0, 0]], [ball(0.35, 6, 5), '#ff5a5f', [0, 7.8, 0]]]),
})
const parabola = () => bake([
  [cyl(0.9, 1.5, 1, 8), '#8e96b0', [0, 0.5, 0]], [cyl(0.28, 0.36, 4, 6), '#dfe4f0', [0, 2.6, 0]],
  [cone(2.9, 1.5, 14), WHITE, [0, 5.4, 0.7], [-PI / 2 - 0.6, 0, 0]], [cyl(2.95, 2.95, 0.2, 14), '#b9c3da', [0, 5.8, 1.4], [PI / 2 - 0.6, 0, 0]],
  [cyl(0.09, 0.09, 2.2, 5), INK, [0, 6.4, 2.3], [PI / 2 - 0.6, 0, 0]], [ball(0.4, 7, 6), ORANYE, [0, 7, 3.2]],
])
const bendera = () => bake([[cyl(0.1, 0.1, 5.4, 5), WHITE, [0, 2.7, 0]], [rbox(3, 1.8, 0.14, 0.06), '#2f8bff', [1.5, 4.4, 0]], [rbox(0.9, 0.9, 0.24, 0.08), '#ffd23d', [1.5, 4.4, 0], [0, 0, 0.3]], [ball(0.2, 6, 5), ORANYE, [0, 5.5, 0]]])
const roket = () => bake([
  [cyl(11, 12, 1.6, 16), '#6f7690', [0, 0.8, 0]], [torus(9, 0.4, 4, 24), '#ffd23d', [0, 1.7, 0], [PI / 2, 0, 0]],
  [cyl(4, 4.4, 17, 14), WHITE, [0, 14, 0]], [cyl(4.12, 4.12, 1.7, 14), ORANYE, [0, 9, 0]], [cyl(4.06, 4.06, 0.9, 14), ORANYE, [0, 20.4, 0]],
  [ball(4, 14, 9), ORANYE, [0, 22.4, 0], [0, 0, 0], [1, 1.9, 1]], [cone(2.8, 3.6, 12), '#8e96b0', [0, 5, 0]],
  [cyl(1.8, 1.8, 0.4, 14), '#8e96b0', [0, 17, 3.9], [PI / 2, 0, 0]], [cyl(1.3, 1.3, 0.5, 14), BIRU, [0, 17, 4], [PI / 2, 0, 0]],
  ...ring(4, (a) => [[rbox(1, 7.4, 4, 0.4), ORANYE, [Math.sin(a) * 5, 6.4, Math.cos(a) * 5], [0, a, 0]], [cyl(0.5, 0.5, 4, 6), '#8e96b0', [Math.sin(a + 0.78) * 4, 3, Math.cos(a + 0.78) * 4]]]),
  ...[-1, 1].map((s) => [box(0.7, 27, 0.7), '#c23b3b', [10 + s, 14, 0]]), ...[0, 1, 2, 3, 4, 5].map((i) => [box(2.6, 0.5, 0.9), '#e85a4a', [10, 3.4 + i * 4.6, 0]]), [box(5.4, 0.8, 1.6), '#e85a4a', [6.6, 21, 0]],
])
const bumi = () => bake([
  [ball(30, 22, 16), '#2f8bff', [0, 175, 0]],
  ...[[0.2, 0.3, 11], [1, -0.35, 9], [2.1, 0.5, 12], [3.2, -0.1, 13], [4.3, 0.35, 10], [5.2, -0.45, 11]].map(([a, y, r]) => { const q = Math.cos(y) * 23.5; return [ball(r, 9, 7), '#4fc26a', [Math.cos(a) * q, 175 + Math.sin(y) * 23.5, Math.sin(a) * q]] }),
  ...ring(7, (a, i) => [[rbox(17, 3.4, 5, 1.6), WHITE, [Math.sin(a) * 28.6, 175 + ((i % 3) - 1) * 10, Math.cos(a) * 28.6], [0, a, 0]]]),
])
// penjelajah enam roda dengan kepala kamera
const penjelajah = () => ({
  geo: bake([[rbox(2.9, 1.1, 4, 0.35), WHITE, [0, 1.9, 0]], [rbox(3.7, 0.18, 2.5, 0.06), '#2456b8', [0, 2.7, -0.9], [0.1, 0, 0]], [box(0.1, 0.24, 2.5), WHITE, [0, 2.74, -0.9], [0.1, 0, 0]], [rbox(3, 0.35, 0.4, 0.12), ORANYE, [0, 1.8, 2]],
    [cyl(0.16, 0.2, 1.7, 6), '#8e96b0', [0, 3.2, 1.2]], [rbox(1.9, 1, 0.9, 0.3), ORANYE, [0, 4.3, 1.3]],
    ...both((s) => [[ball(0.36, 8, 6), INK, [s * 0.45, 4.3, 1.76]], ...[-1.5, 0, 1.5].map((z) => [cyl(0.8, 0.8, 0.6, 10), INK, [s * 1.7, 0.8, z], [0, 0, PI / 2]]), ...[-1.5, 0, 1.5].map((z) => [cyl(0.35, 0.35, 0.66, 8), '#b9c3da', [s * 1.7, 0.8, z], [0, 0, PI / 2]])])]),
  glow: bake(both((s) => [[ball(0.2, 6, 5), BIRU, [s * 0.45, 4.3, 2.08]], [ball(0.22, 6, 5), '#ffe9a3', [s * 1, 1.95, 2.2]]])),
})
// lempeng landasan: panel besar bersudut bulat dengan debu
const landasan = (g, w, h, rnd) => {
  g.fillStyle = '#333c5a'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#465174' : '#404a6b'; g.beginPath(); g.roundRect(x * 128 + 3, y * 128 + 3, 122, 122, 14); g.fill() }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(214,219,235,${rnd() * 0.16})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 3 + rnd() * 13, 0, 7); g.fill() }
}

export default {
  night: 1,
  sky: ['#04050d', '#090d20', '#39425f'], hemi: ['#f3f6ff', '#8b91a8', 2.0], sun: ['#ffffff', 2.4, [70, 70, 40]], fog: ['#39425f', 200, 760],
  ground: ['#a7abba', '#9398aa', '#cdd0da'], hill: 24, base: 1, maxY: 99, water: null,
  road: { a: '#465174', b: '#404a6b', line: '#e9eefc', style: landasan }, kerb: [ORANYE, WHITE], side: '#c6cad6', slab: '#6f7690',
  rail: [WHITE, WHITE, ORANYE], railGeo: 'post', cloud: null, amb: { n: 70, color: '#dfe4f0', size: 9, vel: [0.5, 0.3, 0.4] },
  hole: ['#262c48', '#070a16'], holeRim: '#e6e9f2', jet: ['#dfe4f0', WHITE], arrow: BIRU,
  mover: () => penjelajah(),
  // yang pertama menghiasi pulau pemisah jalur (jumlah 0 = hanya di sana)
  props: () => [[bendera(), 0, 0, 0, 1, 1, 1], [kawah(), 90, 2, 80, 0.7, 2.2, 6.4], [kubah(), 26, 4, 46, 0.9, 1.6, 7], [parabola(), 26, 3, 30, 0.9, 1.5, 3], [bendera(), 34, 1.5, 14, 0.9, 1.2, 1.5], [roket(), 9, 8, 60, 0.45, 0.8, 13], [rocks('#8a8fa2', '#b4b8c6'), 100, 2, 90, 0.7, 2.4, 3]],
  land: () => [[roket(), 13, 1.5], [roket(), 13, 1], [kubah().geo, 7, 3], [bumi(), 20, 1, 0, 'jauh']],
}
