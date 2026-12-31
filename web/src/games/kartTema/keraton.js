// Keraton Senja: halaman istana Jawa saat matahari terbenam
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { cubeTree, bush, both, ring, PI, INK, WHITE } from '../kartProps.js'

const EMAS = '#ffc23d', MERAH = '#c93a3a', HIJAU = '#1f7a5f', KAYU = '#8a4a2a', BATA = '#c8643c'
const limas = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 4)
const Q = [0, PI / 4, 0]

// umbul-umbul: tiang melengkung dengan kain meruncing bertumpuk
const umbul = (a, b) => bake([
  [cyl(0.13, 0.2, 7.4, 6), KAYU, [0, 3.7, 0]], [cyl(0.08, 0.13, 2.2, 5), KAYU, [0.36, 8.3, 0], [0, 0, -0.35]], [cyl(0.05, 0.08, 1.6, 5), KAYU, [1.3, 9.3, 0], [0, 0, -1.15]], [ball(0.24, 6, 5), EMAS, [2.05, 9.6, 0]],
  ...[0, 1, 2, 3, 4, 5].map((i) => [box(1.75 - i * 0.16, 1.02, 0.12), i % 2 ? b : a, [0.98 - i * 0.08, 8 - i * 1.02, 0], [0, 0, 0.03 * i]]),
  [rbox(1.1, 0.7, 1.1, 0.2), '#e9d3b0', [0, 0.3, 0]],
])
// gong besar pada gayor (gawang ukir)
const gong = () => bake([
  [box(6.4, 0.5, 2.4), KAYU, [0, 0.3, 0]], ...both((s) => [[cyl(0.24, 0.32, 5.6, 7), MERAH, [s * 2.7, 3.1, 0]], [ball(0.42, 7, 6), EMAS, [s * 2.7, 6.2, 0]], [cone(0.5, 1.6, 5), EMAS, [s * 3.5, 5.7, 0], [0, 0, -s * 1.2]]]),
  [rbox(6.2, 0.55, 0.6, 0.15), MERAH, [0, 5.6, 0]], [cone(1.1, 1.5, 4), EMAS, [0, 6.5, 0], [0, 0, 0], [1, 1, 0.4]],
  [cyl(1.9, 1.75, 0.5, 18), '#e0a22e', [0, 3, 0], [PI / 2, 0, 0]], [torus(1.75, 0.16, 5, 18), '#a86d1c', [0, 3, 0.26]], [ball(0.55, 9, 7), '#ffe08a', [0, 3, 0.3]],
])
// bonang: dua baris pencon di atas rak
const bonang = () => bake([
  [rbox(5.6, 0.9, 2.6, 0.2), MERAH, [0, 0.8, 0]], [box(5.8, 0.2, 2.8), EMAS, [0, 1.28, 0]], ...both((s) => [[box(0.4, 0.8, 2.4), KAYU, [s * 2.3, 0.3, 0]]]),
  ...[-2, -1, 0, 1, 2].flatMap((x) => [-0.65, 0.65].flatMap((z) => [[cyl(0.36, 0.48, 0.5, 9), '#e0a22e', [x * 1.05, 1.62, z]], [ball(0.17, 6, 5), '#ffe08a', [x * 1.05, 1.92, z]]])),
])
const payung = () => bake([
  [cyl(0.13, 0.16, 8, 6), KAYU, [0, 4, 0]], ...[[2.3, 4.2], [1.75, 5.9], [1.2, 7.3]].flatMap(([r, y], i) => [[new THREE.ConeGeometry(r, 1, 12), i % 2 ? HIJAU : EMAS, [0, y + 0.5, 0]], [cyl(r, r * 0.97, 0.34, 12), i % 2 ? EMAS : HIJAU, [0, y - 0.12, 0]]]), [ball(0.25, 7, 6), EMAS, [0, 8.4, 0]], [cyl(0.8, 1, 0.5, 8), '#e9d3b0', [0, 0.2, 0]],
])
// gapura belah dari bata merah bertingkat
const gapura = () => bake(both((s) => [
  ...[0, 1, 2, 3, 4].flatMap((i) => [[box(3.4 - i * 0.55, 2, 3 - i * 0.36), i % 2 ? '#b5552f' : BATA, [s * (3.3 - i * 0.275), 1 + i * 2.15, 0]], [box(3.7 - i * 0.55, 0.3, 3.3 - i * 0.36), '#f0d2a0', [s * (3.4 - i * 0.275), 2.1 + i * 2.15, 0]]]),
  [cone(0.5, 1.7, 4), EMAS, [s * 2.05, 11.6, 0], Q], [box(0.9, 1.1, 0.2), EMAS, [s * 3.3, 1.1, 1.5]],
]))
// pendopo joglo
const pendopo = () => bake([
  [box(27, 1.2, 27), '#e9d3b0', [0, 0.6, 0]], [box(23.5, 1.2, 23.5), '#fff0d2', [0, 1.6, 0]], ...[0, 1, 2].map((i) => [box(8, 0.7, 1.4), '#f7dfb4', [0, 0.4 + i * 0.6, 14.4 - i * 1]]),
  ...[-9.5, -3.4, 3.4, 9.5].flatMap((x) => [-9.5, -3.4, 3.4, 9.5].flatMap((z) => { const h = Math.abs(x) < 5 && Math.abs(z) < 5 ? 11 : 6.6; return [[cyl(0.5, 0.55, h, 7), HIJAU, [x, 2 + h / 2, z]], [box(1.5, 0.9, 1.5), EMAS, [x, 2.5, z]]] })),
  [box(20.5, 0.8, 20.5), MERAH, [0, 8.4, 0]], [limas(10.4, 19.6, 3.6), '#b0522f', [0, 10.4, 0], Q], [box(15, 0.5, 15), EMAS, [0, 12.2, 0]],
  [limas(4.2, 10.2, 6.4), '#c96238', [0, 15.5, 0], Q], [box(6.6, 0.7, 6.6), EMAS, [0, 18.9, 0]], [limas(1.2, 4, 1.8), '#b0522f', [0, 20, 0], Q],
  [ball(0.9, 9, 7), EMAS, [0, 21.4, 0]], [cone(0.5, 2.2, 7), EMAS, [0, 23, 0]], ...both((s) => both((t) => [[cone(0.7, 2.4, 4), EMAS, [s * 13.6, 9.6, t * 13.6], [t * 0.5, 0, -s * 0.5]]])),
  [cyl(2, 2, 0.5, 18), '#e0a22e', [0, 5.6, 2.6], [PI / 2, 0, 0]], [ball(0.6, 9, 7), '#ffe08a', [0, 5.6, 2.9]],
])
// kereta kencana bermuka ramah
const kereta = () => ({
  geo: bake([
    [rbox(2.7, 1.9, 3.4, 0.5), HIJAU, [0, 2.1, -0.2]], [box(2.8, 0.22, 3.5), EMAS, [0, 2.3, -0.2]], [rbox(2.2, 0.8, 1.2, 0.3), MERAH, [0, 1.7, 1.9]],
    ...both((s) => both((t) => [[cyl(0.09, 0.09, 1.7, 5), EMAS, [s * 1.1, 3.8, t * 1.3 - 0.2]]])), [rbox(3, 0.4, 3.8, 0.15), MERAH, [0, 4.7, -0.2]], [limas(0.7, 1.9, 0.9), EMAS, [0, 5.3, -0.2], Q], [ball(0.34, 7, 6), WHITE, [0, 6, -0.2]],
    ...both((s) => [...[-1.4, 1.2].flatMap((z) => [[torus(0.85, 0.15, 5, 14), EMAS, [s * 1.6, 0.95, z], [0, PI / 2, 0]], [cyl(0.7, 0.7, 0.12, 8), '#7a2f2a', [s * 1.6, 0.95, z], [0, 0, PI / 2]], [ball(0.24, 6, 5), EMAS, [s * 1.7, 0.95, z]]]), [ball(0.36, 9, 7), WHITE, [s * 0.5, 2.7, 1.5], [0, 0, 0], [1, 1.2, 0.5]], [ball(0.19, 7, 6), INK, [s * 0.47, 2.7, 1.68]], [cone(0.4, 1.8, 5), EMAS, [s * 1.7, 3.1, -1.6], [-0.5, 0, -s * 0.7], [1, 1, 0.4]]]),
    [torus(0.3, 0.08, 5, 9, PI), EMAS, [0, 1.85, 2.52], [0, 0, PI]],
  ]),
})
// lantai tegel berhias kembang kawung
const kawung = (g, w, h) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const cx = x * 128 + 64, cy = y * 128 + 64
    g.fillStyle = (x + y) % 2 ? '#74404f' : '#7f4958'; g.fillRect(x * 128, y * 128, 128, 128)
    g.fillStyle = 'rgba(255,205,140,.2)'
    for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, 30, 15, a, 0, 7); g.fill() }
    g.fillStyle = 'rgba(40,10,25,.35)'; g.fillRect(x * 128, y * 128, 128, 3); g.fillRect(x * 128, y * 128, 3, 128)
  }
}

export default {
  sky: ['#6a3fa6', '#ff8f6b', '#ffdc8f'], hemi: ['#fff0e0', '#c98a6a', 1.9], sun: ['#ffcf8f', 2.5, [-70, 42, 60]], fog: ['#ffc296', 170, 620],
  ground: ['#8fb04a', '#7a9e42', '#c3c25c'], hill: 12, base: 0, maxY: 99, water: ['#4aa7a8', -4],
  road: { a: '#7f4958', b: '#74404f', line: '#ffe3ae', style: kawung }, kerb: [HIJAU, EMAS], side: '#d9a066', slab: '#b5552f', goo: ['#8a5a34', '#ffe3ae'],
  rail: ['#fff3dc', '#fff3dc', EMAS], cloud: '#ffc9b0', amb: { n: 100, color: '#ffe08a', size: 16, vel: [2, -1.2, 1.4] },
  railGeo: () => bake([[box(0.9, 0.9, 1), '#ffffff', [0, 0.4, 0]], [box(1.2, 0.22, 1), '#d8d8e2', [0, 0.95, 0]], [box(1.1, 1.9, 0.2), '#ffffff', [0, 0.75, 0]], [box(0.6, 0.5, 0.1), '#d8d8e2', [0, 1.9, 0]]]),
  mover: () => kereta(), arrow: '#fff3b0', hole: ['#8a4a3a', '#2a1524'], holeRim: EMAS, jet: ['#fff3dc', EMAS],
  // kendang tegak dengan pencon gong di atasnya
  bumper: (r) => bake([[cyl(r * 0.86, r * 0.7, r * 1.1, 14), MERAH, [0, r * 0.55, 0]], [torus(r * 0.84, r * 0.12, 6, 16), EMAS, [0, r * 0.2, 0], [PI / 2, 0, 0]], [cyl(r, r, r * 0.24, 16), '#e0a22e', [0, r * 1.16, 0]], [ball(r * 0.42, 10, 7), '#ffe08a', [0, r * 1.3, 0]], ...ring(8, (a) => [[box(r * 0.1, r * 0.8, r * 0.1), WHITE, [Math.cos(a) * r * 0.82, r * 0.62, Math.sin(a) * r * 0.82]]])]),
  props: () => [[umbul(MERAH, EMAS), 80, 1.5, 9, 0.95, 1.25, 1.3], [umbul(HIJAU, WHITE), 60, 1.5, 9, 0.95, 1.25, 1.3], [gong(), 26, 2.5, 12, 1, 1.5, 3.8], [bonang(), 18, 2, 14, 0.9, 1.2, 3.2], [payung(), 40, 2, 20, 0.9, 1.3, 2.2], [gapura(), 18, 4, 30, 1, 1.5, 5.5], [pendopo(), 12, 5, 40, 0.36, 0.5, 19], [cubeTree('#4f8f45', '#79b04a'), 60, 8, 80, 0.9, 1.5, 3], [bush('#4a8a48', '#86b850'), 50, 3, 40, 0.8, 1.3, 2]],
  land: () => [[pendopo(), 20, 1.5], [pendopo(), 20, 1], [gapura(), 6, 2.6]],
}
