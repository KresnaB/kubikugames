// Pabrik Mainan: ban berjalan, roda gigi, lengan robot, tumpukan kado, cerobong, bebek karet
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring } from '../kartProps.js'

const gigi = (r, c, d, at = [0, 0, 0], t = r * 0.34) => {
  const [x, y, z] = at
  return [[cyl(r, r, t, 18), c, at, [PI / 2, 0, 0]], [cyl(r * 0.62, r * 0.62, t * 1.14, 16), d, at, [PI / 2, 0, 0]], [cyl(r * 0.2, r * 0.2, t * 1.4, 8), INK, at, [PI / 2, 0, 0]],
    ...ring(10, (a) => [[box(r * 0.34, r * 0.32, t), c, [x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, z], [0, 0, a]]])]
}
const kado = (s, c, p, x, y, z, a) => [[rbox(s, s, s, 0.35), c, [x, y + s / 2, z], [0, a, 0]], [box(s * 1.03, s * 1.02, s * 0.2), p, [x, y + s / 2, z], [0, a, 0]], [box(s * 0.2, s * 1.02, s * 1.03), p, [x, y + s / 2, z], [0, a, 0]],
  ...both((k) => [[torus(s * 0.17, s * 0.06, 3, 6), p, [x + k * s * 0.17, y + s * 1.1, z], [0, a, k * 0.5]]])]
const bebek = (c = '#ffd21f') => [[ball(2.6, 9, 7), c, [0, 2, 0], [0, 0, 0], [1, 0.8, 1.25]], [cone(1.3, 2.4, 8), c, [0, 3, -3], [-0.9, 0, 0]], [ball(1.7, 9, 7), c, [0, 4.9, 1.4]], [rbox(1.5, 0.5, 1.4, 0.2), '#ff7a1f', [0, 4.6, 3.2]],
  ...both((s) => [[ball(0.3, 6, 5), INK, [s * 0.8, 5.4, 2.75]], [ball(1.3, 6, 5), '#ffb800', [s * 2.3, 2.3, -0.2], [0.2, 0, 0], [0.4, 0.7, 1.2]]])]
const cerobong = (a, b, h = 14) => [[rbox(4.6, 2, 4.6, 0.4), '#6b7490', [0, 1, 0]], ...[0, 1, 2, 3].map((i) => [cyl(1.5 - i * 0.12, 1.62 - i * 0.12, h / 4, 12), i % 2 ? b : a, [0, 2 + (i + 0.5) * (h / 4), 0]]), [cyl(1.5, 1.5, 0.7, 12), '#6b7490', [0, h + 2, 0]],
  [ball(1.6, 6, 5), WHITE, [0.4, h + 4.2, 0]], [ball(2.2, 7, 5), '#ffe9f1', [1.8, h + 6.8, 0.6]], [ball(1.4, 6, 5), WHITE, [3.8, h + 8.6, 0]]]
const lengan = (c) => bake([[cyl(2.2, 2.6, 1.4, 12), '#4a5270', [0, 0.7, 0]], [cyl(1.6, 1.6, 1.4, 12), c, [0, 2, 0]], [ball(1.3, 7, 5), '#4a5270', [0, 3.2, 0]], [rbox(1.4, 6.4, 1.4, 0.4), c, [0, 6, -1], [-0.3, 0, 0]], [ball(1.2, 7, 5), '#4a5270', [0, 9, -2]], [rbox(1.1, 1.1, 6.6, 0.35), c, [0, 9.8, 1], [-0.25, 0, 0]], [ball(0.9, 8, 6), '#4a5270', [0, 10.6, 4.2]], [cyl(0.3, 0.3, 1.8, 6), '#4a5270', [0, 9.6, 4.3]],
  ...both((s) => [[rbox(0.4, 1.8, 0.8, 0.12), '#ffc928', [s * 0.85, 8, 4.3], [0, 0, s * 0.25]]]), [rbox(2, 2, 2, 0.4), '#2fce6b', [0, 6.7, 4.3], [0, 0.4, 0]]])
const pabrik = () => bake([
  [rbox(34, 14, 24, 0.8), '#ff7d6b', [0, 7, 0]], [rbox(35, 1.4, 25, 0.4), WHITE, [0, 14, 0]], [rbox(35, 2, 25, 0.4), '#4a5270', [0, 1, 0]],
  ...[-11.3, 0, 11.3].flatMap((x, i) => [[new THREE.CylinderGeometry(6.6, 6.6, 23.6, 3), ['#2fb5e8', '#ffc928', '#2fce6b'][i], [x, 17.4, 0], [PI / 2, 0, 0], [1, 1, 0.9]], [box(4, 3.4, 0.3), '#fff3b0', [x, 17, 11.9]]]),
  [rbox(10, 9, 0.8, 0.3), '#4a5270', [0, 4.5, 12]], ...[0, 1, 2].map((i) => [box(9, 1.3, 0.3), i % 2 ? '#4a5270' : '#ffc928', [0, 7.8 - i * 1.3, 12.5]]), [rbox(5, 1.2, 12, 0.3), '#5d6680', [0, 1.4, 17]],
  ...kado(3, '#ff5a5f', WHITE, 0, 2, 20, 0.2), ...both((s) => [[rbox(5.4, 5, 0.6, 0.3), '#bfefff', [s * 11, 8.4, 12]], [box(0.5, 5, 0.8), WHITE, [s * 11, 8.4, 12.1]], [box(5.4, 0.5, 0.8), WHITE, [s * 11, 8.4, 12.1]]]),
  ...both((s) => cerobong(s < 0 ? '#ff5a5f' : '#a86bff', WHITE, 17).map(([g, c, p = [0, 0, 0], r, k]) => [g, c, [p[0] + s * 13, p[1] + 13, p[2] - 6], r, k])),
  ...gigi(6.6, '#ffc928', '#ff8a2b', [-20, 11, 6]), ...gigi(4.4, '#2fb5e8', '#1c86c4', [-20.4, 21, 3]),
  ...bebek().map(([g, c, p, r, k]) => [g, c, [p[0] * 2, p[1] * 2 + 22.4, p[2] * 2], r, (Array.isArray(k) ? k : [1, 1, 1]).map((v) => v * 2)]),
])
const robot = () => ({ geo: bake([[rbox(3, 2.6, 2.4, 0.4), '#ff5a5f', [0, 2.4, 0]], [rbox(1.7, 1.2, 0.3, 0.12), '#fff3b0', [0, 2.6, 1.2]], [cyl(0.42, 0.42, 0.2, 10), '#2fb5e8', [0, 2.6, 1.4], [PI / 2, 0, 0]], [rbox(2.6, 1.9, 2.1, 0.4), '#c9d3e6', [0, 4.8, 0]], [cyl(0.1, 0.1, 1, 5), '#4a5270', [0, 6.2, 0]], [ball(0.36, 8, 6), '#ffc928', [0, 6.8, 0]], [box(1.3, 0.24, 0.1), INK, [0, 4.25, 1.06]],
  ...both((s) => [[ball(0.42, 8, 6), WHITE, [s * 0.62, 5.05, 1]], [ball(0.22, 6, 5), INK, [s * 0.62, 5.05, 1.36]], [rbox(0.7, 2, 0.8, 0.25), '#c9d3e6', [s * 1.95, 2.6, 0.3], [-0.5, 0, 0]], [rbox(1.1, 1.2, 1.7, 0.3), '#4a5270', [s * 0.8, 0.6, 0.1]], [torus(0.55, 0.18, 5, 10), '#ffc928', [s * 0.55, 3, -2.3]]]), [cyl(0.16, 0.16, 1.2, 6), '#ffc928', [0, 3, -1.7], [PI / 2, 0, 0]]]) })

export default {
  sky: ['#ff8fa8', '#ffc9bd', '#fff2d6'], hemi: ['#ffffff', '#b6e0cc', 1.9], sun: ['#fff0d2', 2.3, [60, 85, 45]], fog: ['#ffe3d6', 180, 640],
  ground: ['#9fe3c0', '#86d6ac', '#ffe59a'], hill: 9, base: 0, maxY: 99, steps: 2.5, water: null,
  road: { a: '#59617c', b: '#4d5570', line: '#ffd23d', style: (g, w, h, rnd) => { // karet ban berjalan: bilah melintang + paku pinggir
    for (let y = 0; y < 16; y++) { g.fillStyle = y % 2 ? '#59617c' : '#505872'; g.fillRect(0, y * 32, w, 32); g.fillStyle = 'rgba(15,18,40,.4)'; g.fillRect(0, y * 32, w, 4); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, y * 32 + 4, w, 3); g.fillStyle = '#aab4cf'; for (const x of [34, w - 44]) g.fillRect(x, y * 32 + 13, 10, 10) }
    g.fillStyle = '#ffffff'; for (let i = 0; i < 90; i++) { g.globalAlpha = rnd() * 0.08; g.fillRect(rnd() * w, rnd() * h, 60, 3) } g.globalAlpha = 1
  } },
  kerb: ['#ffc928', '#3b4260'], side: '#e8eefb', slab: '#7f8bb0', rail: ['#ff5a5f', '#ff5a5f', '#fffdf5', '#2fb5e8', '#2fb5e8', '#fffdf5'],
  railGeo: () => bake([[box(0.5, 0.5, 1), '#ffffff', [0, 1.3, 0]], [box(0.6, 0.95, 0.5), '#d8d8e2', [0, 0.55, 0]], [box(0.8, 0.25, 1), '#ffffff', [0, 0.1, 0]]]),
  cloud: '#fff6f0', amb: null, goo: ['#7a5bb0', '#bfefff'], hole: ['#3b4260', '#1b1f38'], holeRim: '#ffc928', jet: ['#ffffff', '#bfefff'], arrow: '#ffd23d',
  bumper: (r) => bake([[cyl(r * 0.95, r * 1.05, r * 0.3, 14), '#3b4260', [0, r * 0.15, 0]], [ball(r * 0.95, 14, 10), '#ff5fa8', [0, r * 0.95, 0]], [torus(r * 0.95, r * 0.12, 6, 20), WHITE, [0, r * 0.95, 0], [PI / 2, 0, 0]], [cyl(r * 0.4, r * 0.4, r * 0.1, 10), '#ffc928', [0, r * 1.88, 0]]]),
  mover: () => robot(),
  props: () => [
    [bake([...kado(4, '#ff5a5f', WHITE, 0, 0, 0, 0.1), ...kado(3, '#2fce6b', '#fff3b0', 0.2, 4, 0, 0.6), ...kado(2.1, '#2f9bff', WHITE, 0, 7, 0.1, 0.2)]), 38, 3, 45, 0.9, 1.6, 3],
    [bake([...kado(4.4, '#2f9bff', '#fff3b0', -2, 0, 0, 0.2), ...kado(3.4, '#ff8a2b', WHITE, 2.4, 0, 0.8, 0.7), ...kado(3, '#ff5fa8', WHITE, 0, 4.4, 0.2, 0.4)]), 28, 3, 50, 0.9, 1.6, 4.6],
    [bake([...gigi(4, '#ffc928', '#ff8a2b', [0, 3.8, 0]), ...gigi(2.4, '#2fce6b', '#1f9e52', [5.4, 2.4, 0.6])]), 30, 3, 60, 0.9, 1.9, 6],
    [lengan('#ff7a3d'), 30, 2.5, 20, 0.9, 1.3, 3.4], [bake(cerobong('#ff5a5f', WHITE)), 22, 8, 90, 0.9, 1.7, 3], [bake(cerobong('#2fb5e8', '#ffc928')), 20, 8, 90, 0.9, 1.7, 3],
    [bake(bebek()), 34, 3, 45, 0.8, 1.7, 3.6]],
  land: () => [[pabrik(), 24, 1.25], [bake(bebek()), 4, 4.5], [bake([...gigi(10, '#ff8a2b', '#ffc928', [0, 9.5, 0], 3), ...gigi(6, '#2fb5e8', '#1c86c4', [13.6, 6.4, 1], 3)]), 17, 1.3]],
}
