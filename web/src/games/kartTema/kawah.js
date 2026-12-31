// Kawah Lahar: lereng gunung api dengan sungai lava, batu hitam, uap, dan langit jingga gelap
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rock, PI, INK } from '../kartProps.js'

const B1 = '#4d4250', B2 = '#3a313d', B3 = '#645566', L1 = '#ff7a1f', L2 = '#ffc23d', L3 = '#fff0a0'
/** tiang basal segi enam, tinggi berbeda-beda */
const basal = () => bake([[0, 0, 9], [1.7, 0.4, 6.4], [-1.6, 0.6, 7.2], [0.2, 1.7, 4.6], [0.4, -1.7, 5.6], [-1.4, -1.2, 3.8], [1.9, -1.4, 3]].flatMap(([x, z, h], i) => [[cyl(1, 1, h, 6), i % 2 ? B1 : B3, [x, h / 2 - 0.3, z]], [cyl(0.86, 1, 0.3, 6), '#85738a', [x, h - 0.15, z]]]))
const anak = () => bake([ // gunung api mungil yang meleleh
  [new THREE.CylinderGeometry(1.7, 5.4, 6.4, 9), B1, [0, 3, 0]], [torus(1.75, 0.5, 5, 10), B3, [0, 6.2, 0], [PI / 2, 0, 0]], ...[[0.2, 8.6, 0, 1.3], [1.3, 10.4, 0.4, 1.7], [0.3, 12.8, -0.2, 2.1]].map(([x, y, z, r]) => [ball(r, 8, 6), '#b39aa2', [x, y, z]]),
  [cyl(1.6, 1.6, 0.3, 10), L2, [0, 6.35, 0]], ...ring(4, (t, i) => [[box(0.9 - (i % 2) * 0.25, 5.4 - (i % 2) * 1.6, 0.35).rotateX(-0.52), i % 2 ? L2 : L1, [Math.cos(t) * (3.1 - (i % 2) * 0.55), 3.7 + (i % 2) * 0.9, Math.sin(t) * (3.1 - (i % 2) * 0.55)], [0, PI / 2 - t, 0]]])
])
const retak = () => bake([
  [rock(2.6), B1, [0, 1.3, 0], [0.4, 0.2, 0]], [rock(1.5), B3, [2.8, 0.6, 0.8], [0.2, 1, 0.3]], [rock(1.2), B2, [-2.3, 0.5, 1.5], [1, 0.4, 0]],
  [torus(2.36, 0.16, 4, 9), L1, [0, 1.3, 0], [0.5, 0.4, 0]], [torus(2.36, 0.14, 4, 9), L2, [0, 1.3, 0], [1.5, 0.9, 0.5]], [cyl(4.2, 4.2, 0.12, 9), L1, [0.2, 0.3, 0.4]]
])
const hangus = () => bake([[cyl(0.4, 0.9, 6, 6), '#2b2229', [0, 3, 0]], [cyl(0.2, 0.36, 3.6, 5), '#2b2229', [1.2, 6.6, 0], [0, 0, -0.7]], [cyl(0.2, 0.36, 3.2, 5), '#33272f', [-1, 6.4, 0.3], [0.2, 0, 0.65]], [cyl(0.14, 0.24, 2.2, 5), '#33272f', [0.1, 6.8, -0.8], [-0.6, 0, 0]], ...[[2.5, 8.1, 0], [-2.1, 7.9, 0.7], [0.1, 7.9, -1.5]].map(([x, y, z], i) => [rock(0.55), i % 2 ? L2 : L1, [x, y, z]])])
const uap = () => bake([...ring(7, (t, i) => [[rock(1), i % 2 ? B3 : '#c9a06a', [Math.cos(t) * 1.9, 0.4, Math.sin(t) * 1.9], [i, 0, 0]]]), ...[[0, 1.6, 1], [0.5, 3.4, 1.4], [-0.4, 5.6, 1.8], [0.6, 8.2, 2.3]].map(([x, y, r]) => [ball(r, 8, 6), '#f0dcd2', [x, y, 0]])])
const apung = () => bake([[cyl(5, 4, 1.8, 7), B2, [0, 0.4, 0]], [cyl(4.4, 4.9, 0.5, 7), B1, [0, 1.4, 0]], [rock(1.7), B3, [1.4, 2.3, 0.6]], [cyl(2.2, 1.8, 1.5, 6), B2, [6.8, 0.2, 2]], [cyl(5.7, 5.7, 0.2, 14), L3, [0, 0.35, 0]], [cyl(2.7, 2.7, 0.2, 10), L3, [6.8, 0.35, 2]]])
/** raksasa batu yang bangun dari lahar: kepala, dua tangan, mata menyala */
const raksasa = () => bake([
  [rbox(26, 20, 20, 5), B1, [0, 12, 0]], [rbox(28, 6, 21, 2.4), B3, [0, 19.5, 0.6]], [rbox(18, 6, 8, 2), B3, [0, 6, 8.4]], [rbox(12, 1.8, 0.8, 0.3), L2, [0, 7.4, 12.5]], ...[-4, 0, 4].map((x) => [box(1.6, 2, 1), INK, [x, 7.4, 12.6]]),
  ...both((s) => [[rbox(5.4, 4, 1.6, 0.8), L1, [s * 6, 13.6, 10]], [rbox(3, 2.6, 1.2, 0.6), L3, [s * 5.6, 13.6, 10.6]], [rbox(8, 2, 3, 0.8), B2, [s * 6, 17, 10.4], [0, 0, s * 0.24]], [cone(3, 10, 6), B2, [s * 11, 26, 0], [0, 0, -s * 0.5]], [cone(1.4, 4.4, 6), L1, [s * 13, 29.6, 0], [0, 0, -s * 0.5]], [rbox(8, 9, 9, 2.4), B1, [s * 20, 5, 9]], ...[-3, 0, 3].map((z) => [rbox(3, 3.6, 2.6, 0.9), B3, [s * 20 + z, 3, 14.4]])]),
  ...[[-5, 0.5], [3, -0.4], [9, 0.6]].map(([x, r]) => [box(0.8, 5, 0.6), L1, [x, 21, 10.9], [0, 0, r]]), ...ring(5, (t, i) => [[rock(3.4), i % 2 ? B2 : B3, [Math.cos(t) * 8, 23.4, Math.sin(t) * 6 - 1], [i, i, 0]]]),
])
const gunung = () => bake([
  [new THREE.CylinderGeometry(13, 66, 70, 12), '#4a3640', [0, 28, 0]], [new THREE.CylinderGeometry(13.4, 22, 12, 12), '#5f424a', [0, 57.4, 0]], [cyl(12.2, 12.2, 1.4, 12), L3, [0, 63, 0]],
  ...ring(7, (t, i) => { const h = 30 + (i % 3) * 16, y0 = 62, k = Math.atan(53 / 70), m = h / 2; return [[box(4.6 - (i % 2) * 1.4, h, 2.4).rotateX(-k), i % 2 ? L2 : L1, [Math.cos(t) * (13.6 + m * Math.sin(k)), y0 - m * Math.cos(k), Math.sin(t) * (13.6 + m * Math.sin(k))], [0, PI / 2 - t, 0]]] }),
  ...[[0, 74, 0, 11], [9, 86, 4, 14], [20, 101, 2, 18], [6, 98, -8, 13]].map(([x, y, z, r], i) => [ball(r, 9, 7), i % 2 ? '#6b4a50' : '#7d5656', [x, y, z]]),
])
const bola = (r) => ({
  roll: 1, geo: bake([[new THREE.IcosahedronGeometry(r * 0.98, 1), '#54434e'], ...ring(6, (t, i) => [[rock(r * 0.36), '#6b5664', [Math.cos(t) * r * 0.74, Math.sin(i * 2.4) * r * 0.55, Math.sin(t) * r * 0.74], [i, 0, i]]])]),
  glow: bake([[torus(r * 0.93, r * 0.12, 5, 16), L1, [0, 0, 0], [0.4, 0, 0]], [torus(r * 0.93, r * 0.12, 5, 16), L2, [0, 0, 0], [0.4, PI / 2, 0]], [torus(r * 0.93, r * 0.1, 5, 16), L1, [0, 0, 0], [PI / 2, 0.4, 0]]]),
})
const lempeng = (g, w, h, rnd) => { // lantai basal: ubin segi enam
  const R = 42.67, H = R * 1.5, c = Array.from({ length: 72 }, () => `rgba(${rnd() > 0.5 ? '255,240,235' : '40,25,45'},${0.04 + rnd() * 0.1})`)
  for (let y = -1; y < 9; y++) for (let x = -1; x < 8; x++) {
    const cx = x * 73.14 + (y & 1) * 36.57, cy = y * H
    g.fillStyle = c[((y + 8) % 8) * 9 + x + 1]; g.strokeStyle = 'rgba(45,30,45,.34)'; g.lineWidth = 4
    g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(cx + Math.sin((k * PI) / 3) * R, cy + Math.cos((k * PI) / 3) * R); g.closePath(); g.fill(); g.stroke()
  }
}

export default {
  sky: ['#3a1426', '#a83a24', '#ffa04a'], hemi: ['#ffe6d2', '#c25a3a', 1.9], sun: ['#ffc890', 2.3, [60, 150, -50]], fog: ['#b8492c', 150, 560],
  ground: ['#4a3d48', '#3b303a', '#6a5058'], hill: 34, base: -13, maxY: 99, water: ['#ff6a14', -2],
  road: { a: '#a2959f', b: '#968993', line: '#fff3d9', style: lempeng }, kerb: ['#e8402a', '#fff3d9'], side: '#574650', slab: '#3f343f',
  rail: ['#6a5866', '#57475a', '#ff8a2e'], cloud: '#5a2a2c', amb: { n: 170, color: '#ffc04a', size: 15, vel: [1.4, 5, 0.8] },
  railGeo: () => bake([[cyl(0.62, 0.7, 1.5, 6), '#ffffff', [0, 0.55, 0.24]], [cyl(0.56, 0.66, 1.05, 6), '#d8d8e2', [0, 0.4, -0.27]]]),
  goo: ['#c23a12', '#ffd9a0'], hole: ['#8a2a14', '#ff8a1f'], holeRim: '#ffc23d', jet: ['#ff7a1f', '#fff3a8'], arrow: '#ffd23d',
  bumper: (r) => bake([[cyl(r * 0.8, r, r * 1.5, 6), B3, [0, r * 0.75, 0]], [cyl(r * 0.6, r * 0.7, r * 0.2, 6), L1, [0, r * 1.55, 0]]]),
  mover: (r) => bola(r),
  props: () => [[basal(), 80, 2.5, 46, 0.8, 1.9, 3], [anak(), 20, 4, 32, 0.9, 1.8, 5.4], [retak(), 26, 2.5, 26, 0.8, 1.6, 4.2], [hangus(), 46, 2.5, 34, 0.8, 1.5, 2], [uap(), 20, 3, 30, 0.8, 1.4, 3], [apung(), 36, 14, 70, 0.9, 1.8, 8, 'air']],
  land: () => [[gunung(), 44, 1.15, 0, 'jauh'], [raksasa(), 24, 1], [raksasa(), 24, 0.7]],
}
