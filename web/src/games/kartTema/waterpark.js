// Taman Air: seluncuran warna-warni, ember tumpah, dan bebek pelampung di atas kolam
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring, palm, parasol } from '../kartProps.js'

const PINK = '#ff5a8a', KUN = '#ffd23d', TOS = '#19c9a5', BIRU = '#2f8bff', AIR = '#a8efff', ORG = '#ff8a2b'
/** pipa seluncuran lewat titik-titik */
const pipa = (pts, r, seg) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8)
/** titik spiral turun dari y0 ke y1 */
const spiral = (R, y0, y1, putar, a0 = 0, cx = 0, n = Math.round(putar * 8)) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = a0 + u * putar * PI * 2; return [cx + Math.cos(a) * R, y0 + (y1 - y0) * u, Math.sin(a) * R] })

// jamur pancuran (juga dipakai di pulau pemisah)
const jamur = () => bake([[cyl(0.5, 0.7, 6.4, 8), WHITE, [0, 3.2, 0]], ...Array.from({ length: 10 }, (_, i) => [new THREE.SphereGeometry(3.4, 2, 5, (i * PI) / 5, PI / 5, 0, PI / 2), i % 2 ? WHITE : PINK, [0, 5.8, 0], [0, 0, 0], [1, 0.62, 1]]), ...ring(10, (a, i) => [[cyl(0.1, 0.16, 3.6 + (i % 3) * 0.7, 4), AIR, [Math.cos(a) * 3.1, 3.8, Math.sin(a) * 3.1]]]), [ball(0.5, 7, 6), KUN, [0, 8, 0]], [cyl(3.6, 3.8, 0.4, 14), '#5fd6f4', [0, 0.3, 0]]])
const seluncur = (a, b) => bake([...both((s) => both((t) => [[cyl(0.3, 0.3, 13, 6), WHITE, [s * 2, 6.5, t * 2 - 4]]])), [rbox(5.4, 0.6, 5.4, 0.2), KUN, [0, 12.4, -4]], [cone(4.4, 3, 4), b, [0, 18, -4], [0, PI / 4, 0]], ...both((s) => both((t) => [[cyl(0.16, 0.16, 4, 5), WHITE, [s * 2, 14.6, t * 2 - 4]]])),
  [pipa([[0, 13.4, -2], [0, 12.6, 1], [3, 10.6, 4], [0, 8.4, 6.6], [-3, 6.2, 4], [0, 4, 1.6], [3, 2.4, 4], [3, 1.4, 8]], 1.15, 34), a], [cyl(2.8, 2.8, 0.5, 14), '#5fd6f4', [3, 0.4, 9]]])
// ember raksasa di tiang, sedang menumpahkan air
const ember = (k = PINK) => bake([...both((s) => [[cyl(0.4, 0.55, 12, 7), KUN, [s * 4, 6, 0]], [ball(0.8, 8, 6), WHITE, [s * 4, 12, 0]]]), [cyl(0.25, 0.25, 8, 6), WHITE, [0, 10, 0], [0, 0, PI / 2]], [cyl(2.9, 2.1, 4.6, 14), k, [0, 9.8, 0.6], [0.95, 0, 0]], [torus(2.9, 0.3, 6, 16), WHITE, [0, 11.1, 2.5], [0.95 + PI / 2, 0, 0]], [cyl(2.6, 2.6, 0.2, 14), AIR, [0, 11.1, 2.5], [0.95, 0, 0]],
  [rbox(3.6, 8.6, 0.9, 0.4), AIR, [0, 5, 4.7]], [rbox(1.1, 8, 1, 0.4), WHITE, [-0.7, 4.8, 4.8]], ...ring(7, (a) => [[ball(0.9, 6, 5), WHITE, [Math.cos(a) * 2.4, 0.7, 4.7 + Math.sin(a) * 1.6]]])])
const bebek = (k = KUN) => bake([[torus(2.6, 1.05, 7, 14), k, [0, 0.7, 0], [PI / 2, 0, 0]], [ball(1.5, 10, 8), k, [0, 3, 2]], [cyl(0.8, 1.1, 1.6, 8), k, [0, 1.7, 2.2]], [rbox(1.5, 0.45, 1.1, 0.2), ORG, [0, 2.75, 3.6]], ...both((s) => [[ball(0.24, 6, 5), INK, [s * 0.75, 3.4, 3.15]], [rbox(0.6, 1, 2.2, 0.28), WHITE, [s * 3.1, 1.6, -0.3], [0.3, 0, 0]]]), [cone(0.8, 1.7, 5), k, [0, 1.8, -3.2], [-0.7, 0, 0]]])
const ban = (a) => bake([...Array.from({ length: 8 }, (_, i) => [torus(2.2, 0.85, 7, 4, PI / 4), i % 2 ? WHITE : a, [0, 0.5, 0], [PI / 2, 0, (i * PI) / 4]])])
// ---------- tengaran: menara seluncuran tiga pipa ----------
const menara = () => bake([
  ...both((s) => both((t) => [[cyl(0.8, 1, 40, 8), WHITE, [s * 4.4, 20, t * 4.4]]])), ...[0, 1, 2, 3].map((i) => [rbox(11, 1, 11, 0.3), [KUN, PINK, TOS, BIRU][i], [0, 9.6 + i * 10, 0]]),
  ...both((s) => both((t) => [[cyl(0.4, 0.4, 7, 6), WHITE, [s * 4.4, 43, t * 4.4]]])), ...Array.from({ length: 8 }, (_, i) => [new THREE.ConeGeometry(9.4, 7, 2, 1, true, (i * PI) / 4, PI / 4), i % 2 ? WHITE : PINK, [0, 49.8, 0]]), [ball(1.2, 8, 6), KUN, [0, 53.6, 0]],
  [pipa([[4, 41, 4], ...spiral(12, 38, 5, 2.5, 0.8), [2, 2.6, 17]], 2, 90), PINK], [pipa([[-4, 31, -4], ...spiral(8.6, 29, 6, 2, 3.9), [-14, 2.4, 10]], 1.7, 70), KUN], [pipa([[0, 41, 5], [0, 39, 10], [0, 27, 14], [0, 20, 15.5], [0, 13, 17], [0, 4, 19], [0, 2.4, 22]], 2.1, 30), TOS],
  [cyl(19, 19, 1.6, 26), WHITE, [0, 0.6, 5]], [cyl(17.8, 17.8, 1.7, 26), '#4fd2f2', [0, 0.8, 5]], ...ring(9, (a, i) => [[ball(1.3, 7, 5), WHITE, [Math.cos(a) * 3, 1.8, 20 + Math.sin(a) * 2]]]),
])

export default {
  sky: ['#0f8fea', '#77d8ff', '#f3fdff'], hemi: ['#ffffff', '#bfe9ef', 1.9], sun: ['#fff3cf', 2.4, [-60, 90, 40]], fog: ['#cff2fb', 190, 660],
  ground: ['#ffeec2', '#f6dfa6', '#9fe07c'], hill: 9, base: -6, maxY: 5, water: ['#25c4ec', -0.4], goo: ['#e8b45a', '#c9f7ff'],
  road: { a: '#4a7fd8', b: '#4176ce', line: '#fffdf5', style: (g, w, h, rnd) => {
    g.fillStyle = '#4176ce'; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32) // ubin kolam
    g.strokeStyle = '#8fc2ff'; g.lineWidth = 5; g.lineCap = 'round'; g.globalAlpha = 0.45
    for (let i = 0; i < 30; i++) { const x = 30 + rnd() * 400, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 13, y - 11, x + 26, y); g.quadraticCurveTo(x + 39, y + 11, x + 52, y); g.stroke() }
    g.globalAlpha = 1
  } },
  kerb: [PINK, '#fffdf5'], side: '#ffe9b8', slab: '#f29a4e', rail: [KUN, PINK, TOS, WHITE], cloud: '#ffffff', amb: { n: 90, color: '#ffffff', size: 14, vel: [0.5, 2.2, 0.4] },
  // pagar pelampung gemuk
  railGeo: () => bake([[new THREE.CylinderGeometry(0.72, 0.72, 1, 7, 1, true), '#ffffff', [0, 0.95, 0], [PI / 2, 0, 0]], [new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1, true), '#e4e8f2', [0, 0.35, 0], [PI / 2, 0, 0]]]),
  hole: ['#2fb4e0', '#0c4f8f'], holeRim: WHITE, jet: ['#e4fbff', '#ffffff'], arrow: '#fffdf5',
  bumper: (r) => bake([...[0, 1].flatMap((l) => Array.from({ length: 8 }, (_, i) => [torus(r * 0.68, r * 0.34, 7, 3, PI / 4), (i + l) % 2 ? WHITE : ORG, [0, r * (0.34 + l * 0.62), 0], [PI / 2, 0, (i * PI) / 4]])), [ball(r * 0.5, 9, 7), KUN, [0, r * 1.2, 0]]]),
  mover: () => ({ geo: bake([[torus(2, 0.85, 8, 18), KUN, [0, 1, 0], [PI / 2, 0, 0]], [cyl(1.6, 1.6, 0.5, 14), '#4fd2f2', [0, 1, 0]], [ball(1.3, 10, 8), KUN, [0, 3.6, 1.6]], [cyl(0.7, 1, 1.6, 8), KUN, [0, 2.2, 1.8]], [rbox(1.4, 0.4, 1, 0.18), ORG, [0, 3.4, 3]], ...both((s) => [[ball(0.34, 7, 6), WHITE, [s * 0.6, 4, 2.55]], [ball(0.2, 6, 5), INK, [s * 0.62, 4.02, 2.82]], [rbox(0.5, 0.9, 1.9, 0.24), '#ffe98a', [s * 2.5, 1.9, -0.2], [0.3, 0, 0]]]), [cone(0.7, 1.5, 5), KUN, [0, 2.2, -2.4], [-0.7, 0, 0]], [torus(1.05, 0.2, 5, 14), PINK, [0, 2.6, 1.7], [PI / 2, 0, 0]]]) }),
  props: () => [[jamur(), 46, 2, 26, 0.8, 1.3, 3.9], [seluncur(TOS, ORG), 24, 3, 30, 0.95, 1.4, 8], [ember(), 18, 2.5, 20, 0.85, 1.2, 5.6], [palm(), 60, 3, 50, 0.8, 1.2, 1.6], [parasol(KUN, WHITE), 34, 1.5, 18, 0.9, 1.2, 3.4], [bebek(), 28, 16, 80, 0.9, 2.4, 4.4, 'air'], [ban(PINK), 34, 14, 64, 0.9, 1.6, 3.2, 'air']],
  land: () => [[menara(), 25, 1.2], [ember(BIRU), 6, 3], [menara(), 25, 0.85], [bebek(), 4.4, 4]],
}
