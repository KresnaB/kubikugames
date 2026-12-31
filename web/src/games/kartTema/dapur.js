// Dapur Raksasa: panci, wajan, brokoli, cabai, talenan, botol kecap, uap, dan kuah sup
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring } from '../kartProps.js'

const uap = (x, y, z, k = 1) => [[ball(1.3 * k, 8, 6), WHITE, [x, y, z]], [ball(1.7 * k, 8, 6), '#f0f7ff', [x + 1.2 * k, y + 2.6 * k, z + 0.4]], [ball(1.1 * k, 8, 6), WHITE, [x + 0.2 * k, y + 4.8 * k, z]]]
const brokoli = () => bake([[cyl(0.8, 1.1, 3.6, 8), '#a9d46a', [0, 1.8, 0]], ...both((s) => [[cyl(0.4, 0.5, 2.4, 6), '#a9d46a', [s * 1.1, 3.6, 0], [0, 0, -s * 0.7]]]), [ball(2.3, 7, 5), '#2f9b48', [0, 5.8, 0]], ...ring(5, (a, i) => [[ball(1.6, 7, 5), i % 2 ? '#3fb457' : '#38a54e', [Math.cos(a) * 1.9, 5, Math.sin(a) * 1.9]]])])
const cabai = (c, x = 0, z = 0) => [[cyl(1.2, 1, 2, 9), c, [0, 7.4, 0]], [cyl(1, 0.66, 2.8, 9), c, [0.24, 5.1, 0], [0, 0, 0.18]], [cyl(0.66, 0.1, 3.8, 9), c, [1.1, 2, 0], [0, 0, 0.36]], [ball(1.2, 9, 6), c, [0, 8.3, 0], [0, 0, 0], [1, 0.5, 1]], [cone(1.1, 0.9, 6), '#3fae4c', [0, 9, 0]], [cyl(0.2, 0.26, 1.8, 6), '#3fae4c', [-0.2, 9.9, 0], [0, 0, 0.3]]].map(([g, w, p, r, s]) => [g, w, [p[0] + x, p[1], p[2] + z], r, s])
const panci = (c, d) => [[cyl(3.6, 3.4, 4.6, 16), c, [0, 2.5, 0]], [cyl(3.8, 3.8, 0.5, 16), d, [0, 4.9, 0]], [ball(3.6, 14, 6), d, [0, 5, 0], [0, 0, 0], [1, 0.34, 1]], [ball(0.7, 8, 6), INK, [0, 6.6, 0]], ...both((s) => [[torus(0.9, 0.28, 5, 9), INK, [s * 3.9, 3.8, 0], [PI / 2, 0, 0]]])]
const talenan = () => bake([[rbox(8.4, 11, 0.9, 0.35), '#d99a56', [0, 5.6, 0], [-0.16, 0, 0]], [box(7, 0.3, 1), '#b97a3e', [0, 2.6, 0.5], [-0.16, 0, 0]], [rbox(2.6, 3, 0.9, 0.35), '#d99a56', [0, 12, -1.05], [-0.16, 0, 0]], [cyl(0.55, 0.55, 1.1, 10), '#8a5a2c', [0, 12.4, -1.1], [PI / 2 - 0.16, 0, 0]], [rbox(5, 1.4, 3, 0.3), '#b97a3e', [0, 0.6, -0.6]], [cyl(1.3, 1.1, 5, 9), '#ff8a2b', [1.6, 1.3, 2.4], [0, 0, 1.4]], [cone(0.8, 1.8, 6), '#3fae4c', [-1.5, 1.8, 2.4], [0, 0, 1.4]]])
const kecap = (c, tutup) => bake([[cyl(2, 2.1, 7, 12), c, [0, 3.5, 0]], [cyl(0.8, 2, 2, 12), c, [0, 8, 0]], [cyl(0.75, 0.75, 1.6, 10), c, [0, 9.6, 0]], [cyl(0.95, 0.95, 1.2, 10), tutup, [0, 10.8, 0]], [cyl(2.16, 2.16, 3.2, 12), '#fff3d9', [0, 3.6, 0]], [cyl(2.2, 2.2, 0.7, 12), tutup, [0, 4.6, 0]], [ball(0.8, 8, 6), tutup, [0, 3, 1.75], [0, 0, 0], [1, 1, 0.6]]])
const bawang = (x = 0, z = 0) => [[ball(2.2, 8, 6), '#c2417c', [0, 1.8, 0], [0, 0, 0], [1, 0.9, 1]], [cone(1, 2.6, 8), '#d9649a', [0, 4.2, 0]], ...ring(6, (a) => [[torus(2.02, 0.1, 4, 8, PI), '#e58ab4', [0, 1.8, 0], [0, a, 0]]]), [ball(1.2, 6, 5), '#fff3e0', [2.7, 0.9, 1]], [cone(0.6, 1.6, 7), '#fff3e0', [2.7, 2.4, 1]]].map(([g, w, p, r, k]) => [g, w, [p[0] + x, p[1], p[2] + z], r, k])
// tengaran: wajan raksasa di atas kompor
const kompor = () => bake([
  [rbox(44, 9, 34, 1.4), '#f4f7fb', [0, 4.5, 0]], [rbox(45, 1.4, 35, 0.6), '#5d6a80', [0, 9.4, 0]], ...[-14, -5, 5, 14].flatMap((x, i) => [[cyl(2, 2, 1.6, 12), i % 2 ? '#ff5a4d' : '#ffc928', [x, 5, 17.4], [PI / 2, 0, 0]], [box(0.5, 1.8, 0.5), WHITE, [x, 5.4, 18.4]]]),
  ...ring(12, (a, i) => [[cone(1.5, 4.4, 6), i % 2 ? '#ff8a2b' : '#ffd23d', [-6 + Math.cos(a) * 9, 12, Math.sin(a) * 9]]]), [torus(10.5, 0.6, 5, 20), INK, [-6, 13.6, 0], [PI / 2, 0, 0]],
  [cyl(17, 11, 7, 24), '#3f4a5e', [-6, 17.8, 0]], [torus(17, 0.8, 6, 26), '#6b7890', [-6, 21.3, 0], [PI / 2, 0, 0]], [cyl(15.8, 15.8, 0.8, 24), '#ffb03a', [-6, 21, 0]], [rbox(22, 1.8, 3.2, 0.8), '#e0483f', [20, 22, 0], [0, 0, 0.12]],
  ...ring(7, (a, i) => [[ball(2.4, 9, 7), ['#ff5a4d', '#4fbf5b', '#fff3e0'][i % 3], [-6 + Math.cos(a) * 9.4, 22, Math.sin(a) * 9.4]]]), [ball(5.4, 14, 8), WHITE, [-6, 21, 0], [0, 0, 0], [1, 0.3, 1]], [ball(2.4, 12, 8), '#ffc21f', [-6, 22.6, 0], [0, 0, 0], [1, 0.6, 1]], ...uap(-12, 29, -4, 2.2), ...uap(2, 30, 3, 2),
])
const pancijalan = () => ({ geo: bake([...panci('#ff6b57', '#ffd9c9').map(([g, c, p, r, s = 1]) => [g, c, [p[0] * 0.66, p[1] * 0.66 + 0.9, p[2] * 0.66], r, (Array.isArray(s) ? s : [s, s, s]).map((v) => v * 0.66)]), ...both((s) => [[ball(0.5, 9, 7), WHITE, [s * 0.8, 3, 2.1]], [ball(0.26, 7, 5), INK, [s * 0.8, 3, 2.52]], [rbox(0.4, 0.2, 0.3, 0.08), '#ff9d8a', [s * 1.4, 2.2, 2]], [rbox(1.1, 0.9, 1.6, 0.3), '#3f4a5e', [s * 0.95, 0.45, 0.2]]]), [box(0.9, 0.2, 0.2), INK, [0, 2.2, 2.35]], ...uap(0, 6.4, 0, 0.42)]) })

export default {
  sky: ['#3fb58a', '#aee8c4', '#fcffe6'], hemi: ['#ffffff', '#ffe0c0', 1.9], sun: ['#fff1d0', 2.3, [65, 85, -40]], fog: ['#e6f7df', 180, 640],
  ground: ['#f7f8f2', '#e2ece6', '#ffffff'], hill: 3, base: -1.5, maxY: 6, water: ['#ffae3b', -4],
  road: { a: '#3f93b5', b: '#3787a9', line: '#fff6e0', style: (g, w, h, rnd) => { // ubin dapur dengan nat terang dan motif belah ketupat
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ['#3f93b5', '#3787a9', '#479cbd'][(rnd() * 3) | 0]; g.fillRect(x * 64, y * 64, 64, 64); if ((x + y) % 2) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x * 64 + 32, y * 64 + 14); g.lineTo(x * 64 + 50, y * 64 + 32); g.lineTo(x * 64 + 32, y * 64 + 50); g.lineTo(x * 64 + 14, y * 64 + 32); g.fill() } }
    g.fillStyle = 'rgba(225,245,250,.55)'; for (let i = 0; i < 8; i++) { g.fillRect(i * 64 - 2, 0, 4, h); g.fillRect(0, i * 64 - 2, w, 4) }
  } },
  kerb: ['#ff5a4d', '#fffdf5'], side: '#ffe9cf', slab: '#c98a5c', rail: ['#fffdf5', '#fffdf5', '#ff6b57', '#ffc928', '#5fc36a', '#ff6b57'],
  railGeo: () => bake([[box(1, 1.1, 0.96), '#ffffff', [0, 0.5, 0]], [cyl(0.5, 0.5, 0.96, 8), '#e4e4ec', [0, 1.1, 0], [PI / 2, 0, 0]]]),
  cloud: '#ffffff', amb: { n: 80, color: '#ffffff', size: 22, vel: [0.8, 3, 0.6] }, goo: ['#7a3f1c', '#ffd95e'], hole: ['#5b6878', '#232b36'], holeRim: '#eef3f8', jet: ['#ff7a2f', '#ffe680'], arrow: '#fff6e0',
  bumper: (r) => bake([[ball(r, 12, 9), '#ff4d3f', [0, r * 0.8, 0], [0, 0, 0], [1, 0.85, 1]], [cone(r * 0.5, r * 0.3, 5), '#3fae4c', [0, r * 1.7, 0]]]),
  mover: () => pancijalan(),
  props: () => [
    [brokoli(), 88, 3, 70, 1, 2.2, 3.4], [bake([...cabai('#f0402f'), ...cabai('#ffb01f', 2.7, 1.2), ...bawang(-3.8, 0.8)]), 58, 2.5, 45, 0.8, 1.6, 5],
    [bake([...panci('#2f9bd6', '#bfe3f5'), ...uap(0, 9, 0, 0.8)]), 34, 4, 60, 1, 2, 5], [talenan(), 32, 3, 40, 0.9, 1.6, 5], [kecap('#4a2517', '#ff5a4d'), 40, 3, 50, 1, 1.9, 2.4]],
  land: () => [[kompor(), 26, 1.4], [bake([...panci('#ffc928', '#fff3d9'), ...uap(0, 9, 0)]), 5, 4], [kecap('#4a2517', '#3fae4c'), 3, 4]],
}
