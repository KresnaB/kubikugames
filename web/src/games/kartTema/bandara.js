// Tema "Bandara Kilat": landasan pacu lebar, pesawat parkir, dan terminal
import * as THREE from 'three'
import { cubeTree, both, INK, WHITE, PI } from '../kartProps.js'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'

const KACA = '#8fdcff', ABU = '#8b96ad'
const roda = (x, zs, r = 0.6) => both((s) => zs.flatMap((z) => [[cyl(r, r, 0.4, 9), INK, [s * x, r, z], [0, 0, PI / 2]], [cyl(r * 0.45, r * 0.45, 0.44, 6), WHITE, [s * x, r, z], [0, 0, PI / 2]]]))
const KOPER = ['#ff5a5f', '#2f8bff', '#ffc928', '#2fce6b', '#ff8fc2']
const koper = (c, x, y, z, k = 1, ry = 0) => [[rbox(1.3 * k, 1.5 * k, 0.8 * k, 0.16), c, [x, y + 0.75 * k, z], [0, ry, 0]], [box(1.34 * k, 0.16 * k, 0.84 * k), WHITE, [x, y + 0.75 * k, z], [0, ry, 0]], [box(0.6 * k, 0.3 * k, 0.16 * k), INK, [x, y + 1.6 * k, z], [0, ry, 0]]]

// ---------- hiasan ----------
/** pesawat gemuk menghadap +z, c = warna ekor */
const pesawat = (c) => bake([
  [cyl(2.3, 2.3, 13, 12), WHITE, [0, 4.4, 0], [PI / 2, 0, 0]], [ball(2.3, 12, 8), WHITE, [0, 4.4, 6.5], [0, 0, 0], [1, 1, 1.3]], [cone(2.3, 6, 12), WHITE, [0, 4.9, -9.3], [-PI / 2 - 0.12, 0, 0]],
  [cyl(2.34, 2.34, 1.6, 12), c, [0, 4.4, 3.4], [PI / 2, 0, 0]], [rbox(2.6, 0.8, 0.5, 0.15), INK, [0, 5.5, 8], [-0.55, 0, 0]],
  [rbox(0.6, 5.2, 2.8, 0.2), c, [0, 7.5, -9.6], [-0.4, 0, 0]], [rbox(0.5, 1.6, 4, 0.2), c, [0, 6.2, -8], [0.3, 0, 0]], ...both((s) => [
    [rbox(10, 0.5, 3.4, 0.2), '#dbe3f0', [s * 6.2, 3.8, -0.8], [0, s * 0.42, s * 0.07]], [rbox(0.4, 1.7, 1.8, 0.15), c, [s * 10.7, 4.9, -2.9]], [rbox(4, 0.4, 1.9, 0.15), '#dbe3f0', [s * 2.5, 5.5, -10.2], [0, s * 0.4, 0]],
    [cyl(1.05, 0.85, 3, 10), c, [s * 5, 2.6, 0.6], [PI / 2, 0, 0]], [cyl(0.8, 0.8, 0.1, 10), INK, [s * 5, 2.6, 2.14], [PI / 2, 0, 0]], ...[-3.8, -2.2, -0.6, 1].map((z) => [box(0.14, 0.8, 0.8), '#5bb8ee', [s * 2.28, 5, z]]),
    [cyl(0.7, 0.7, 0.5, 9), INK, [s * 1.6, 0.7, -1.6], [0, 0, PI / 2]], [box(0.3, 2, 0.3), ABU, [s * 1.6, 1.6, -1.6]]]),
  [cyl(0.6, 0.6, 0.5, 9), INK, [0, 0.6, 5.4], [0, 0, PI / 2]], [box(0.3, 2, 0.3), ABU, [0, 1.6, 5.4]],
])
const kantongAngin = () => bake([
  [cyl(0.5, 0.7, 0.5, 8), '#ffc928', [0, 0.25, 0]], [cyl(0.13, 0.18, 7, 6), WHITE, [0, 3.5, 0]], ...[0, 1, 2, 3, 4].map((i) => [cyl(0.8 - i * 0.12, 0.68 - i * 0.12, 1.1, 9), i % 2 ? WHITE : '#ff6a2b', [0.8 + i * 1.02, 6.6 - i * i * 0.07, 0], [0, 0, PI / 2 - i * 0.07]]),
])
const lampuPacu = (c) => bake([[cyl(0.5, 0.6, 0.4, 8), ABU, [0, 0.2, 0]], [ball(0.5, 8, 6), c, [0, 0.7, 0]], [cyl(0.52, 0.52, 0.16, 8), '#ffc928', [0, 0.45, 0]]])
/** traktor + dua gerbong koper, memanjang di sumbu x */
const kereta = () => bake([
  [rbox(2.4, 1.2, 3.4, 0.3), '#ffc928', [0, 1.2, 6]], [rbox(2.2, 0.3, 1.9, 0.1), WHITE, [0, 3.2, 5.6]], ...both((s) => [[cyl(0.08, 0.08, 1.6, 4), INK, [s * 0.9, 2.4, 6.3]], [cyl(0.08, 0.08, 1.6, 4), INK, [s * 0.9, 2.4, 4.9]]]),
  ...[1.4, -3.4].flatMap((z, j) => [[rbox(2.6, 0.4, 4, 0.1), ABU, [0, 1, z]], [box(0.2, 0.2, 1.4), INK, [0, 0.9, z + 2.5]], ...[0, 1, 2].flatMap((i) => koper(KOPER[(i + j * 2) % 5], (i - 1) * 0.5, 1.2, z - 1.2 + i * 1.2, 1, i))]), ...roda(1.2, [7, 5, 2.6, 0.2, -2.2, -4.6], 0.5),
]).rotateY(PI / 2)
const tumpukan = () => bake([...koper(KOPER[0], 0, 0, 0, 2, 0.2), ...koper(KOPER[1], 3, 0, 0.6, 1.6, -0.4), ...koper(KOPER[2], -2.6, 0, 0.5, 1.4, 0.5), ...koper(KOPER[4], 0.3, 3.2, 0, 1.3, -0.3)])
/** ruas terminal kaca dengan garbarata menjulur ke jalan */
const terminal = () => bake([
  [rbox(22, 8, 8, 0.6), WHITE, [0, 4, -3]], [box(20.4, 3.4, 0.3), KACA, [0, 5, 1.1]], [box(20.4, 1.4, 0.3), KACA, [0, 1.6, 1.1]], ...[-8, -4, 0, 4, 8].map((x) => [box(0.4, 7, 0.6), WHITE, [x, 4, 1.15]]),
  ...[-7.4, 0, 7.4].map((x) => [cyl(4.1, 4.1, 9, 12), '#2f8bff', [x, 7, -3], [PI / 2, 0, 0], [1, 1, 0.5]]), [box(22.4, 0.5, 8.4), '#ffc928', [0, 7.4, -3]],
  [rbox(3, 3, 7, 0.3), '#dbe3f0', [5.8, 4.6, 4.4]], [box(3.1, 0.9, 6), KACA, [5.8, 5, 4.4]], [rbox(3.8, 3.8, 2, 0.4), '#ff7a3d', [5.8, 4.6, 8.2]], [cyl(0.5, 0.6, 3.4, 8), ABU, [5.8, 1.7, 7]], [rbox(3, 0.6, 1, 0.2), INK, [5.8, 0.4, 7]],
])
const radar = () => bake([[box(3, 2.4, 3), '#ff7a3d', [0, 1.2, 0]], [box(3.06, 0.7, 3.06), WHITE, [0, 1.3, 0]], [cyl(0.3, 0.4, 3.4, 7), ABU, [0, 4, 0]], [new THREE.SphereGeometry(2.6, 12, 4, 0, PI * 2, 0, 1), WHITE, [0, 6.4, -1.4], [PI / 2 - 0.35, 0, 0]], [cyl(0.1, 0.1, 2, 5), ABU, [0, 6.2, 0.8], [PI / 2 - 0.35, 0, 0]], [ball(0.35, 7, 5), '#ff3b4e', [0, 6.5, 1.7]]])

// ---------- tengaran ----------
const menara = () => bake([
  [rbox(20, 5, 14, 0.8), WHITE, [0, 2.4, 0]], [box(18, 1.8, 14.2), KACA, [0, 3, 0]], ...[0, 1, 2, 3, 4, 5].map((i) => [cyl(3.2 - i * 0.1, 3.3 - i * 0.1, 5, 12), i % 2 ? '#ff5a5f' : WHITE, [0, 7.4 + i * 5, 0]]),
  [cyl(7, 3, 3.4, 12), WHITE, [0, 37.4, 0]], [cyl(7.6, 6.4, 4.4, 12), '#3fa9e8', [0, 41.2, 0]], ...Array.from({ length: 12 }, (_, i) => [box(0.4, 4.6, 0.4), WHITE, [Math.cos((i * PI) / 6) * 7, 41.2, Math.sin((i * PI) / 6) * 7], [0, 0, 0]]), [cyl(8.2, 8.2, 1, 12), '#ffc928', [0, 43.8, 0]], [cyl(3, 6, 2, 12), WHITE, [0, 45.2, 0]],
  [cyl(0.2, 0.2, 8, 5), '#ff5a5f', [0, 50, 0]], [ball(0.8, 8, 6), '#ff3b4e', [0, 54, 0]], [rbox(4.6, 0.8, 0.8, 0.2), '#ff5a5f', [0, 48, 0], [0, 0.6, 0]],
])
const hanggar = () => bake([
  [new THREE.CylinderGeometry(15, 15, 26, 18, 1, false, PI / 2, PI), '#5bb8ee', [0, 0, -2], [PI / 2, 0, 0]], [new THREE.CylinderGeometry(15.5, 15.5, 2, 18, 1, false, PI / 2, PI), WHITE, [0, 0, 11], [PI / 2, 0, 0]], [new THREE.CircleGeometry(12.6, 18, 0, PI), '#2a3558', [0, 0, 12.1]], [new THREE.CircleGeometry(15, 18, 0, PI), '#4aa0d8', [0, 0, -15], [0, PI, 0]], [box(9, 2.4, 0.4), '#ffc928', [0, 17.4, 11.4]],
])

export default {
  sky: ['#2b86f5', '#86ccff', '#fff6e2'], hemi: ['#ffffff', '#a8d08f', 1.9], sun: ['#fff1cf', 2.5, [-60, 85, 50]], fog: ['#d6eefc', 210, 700],
  ground: ['#86d65f', '#73c653', '#a9e47a'], hill: 7, base: 0, maxY: 10, water: null, goo: ['#8a5a34', '#cfe9ff'],
  road: { a: '#6a7288', b: '#626a80', line: '#ffffff', style: (g, w, h, rnd) => {
    g.fillStyle = 'rgba(30,35,60,.13)'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * 128, w, 4); g.fillRect(i * 128 + 60, 0, 4, h) } // lempeng beton
    for (let i = 0; i < 46; i++) { g.fillStyle = 'rgba(20,22,40,.12)'; g.fillRect(150 + rnd() * 212, rnd() * h, 7, 60 + rnd() * 120) } // bekas ban
    g.fillStyle = 'rgba(255,255,255,.75)'; for (const x of [52, 78, 104, 398, 424, 450]) g.fillRect(x, 60, 12, 130)
  } },
  kerb: ['#ff5a5f', '#ffffff'], side: '#cfd6e2', slab: '#9aa4b8', rail: ['#ffc928', '#ffc928', '#39435f', '#39435f'], cloud: '#ffffff', amb: null,
  railGeo: () => bake([[box(0.9, 0.9, 0.98), '#ffffff', [0, 0.4, 0]], [box(0.5, 0.5, 0.5), '#ffffff', [0, 1.05, 0]]]),
  hole: ['#8b96ad', '#2a3558'], holeRim: '#ffc928', arrow: '#ffd23d',
  // koper raksasa bermata yang kabur dari ban berjalan
  mover: (r) => ({ geo: bake([
    [rbox(r * 1.7, r * 1.9, r * 1, 0.5), '#ff5a5f', [0, r * 1.25, 0]], ...[-0.42, 0.42].map((x) => [rbox(r * 0.2, r * 1.96, r * 1.05, 0.1), '#ffd23d', [x * r * 1.2, r * 1.25, 0]]), [torus(r * 0.36, r * 0.09, 6, 10, PI), INK, [0, r * 2.2, 0]],
    ...both((s) => [[ball(r * 0.2, 9, 7), WHITE, [s * r * 0.26, r * 1.6, r * 0.5], [0, 0, 0], [1, 1.2, 0.5]], [ball(r * 0.1, 7, 5), INK, [s * r * 0.24, r * 1.58, r * 0.6]], [cyl(r * 0.17, r * 0.17, r * 0.2, 9), INK, [s * r * 0.6, r * 0.17, r * 0.3], [0, 0, PI / 2]], [cyl(r * 0.17, r * 0.17, r * 0.2, 9), INK, [s * r * 0.6, r * 0.17, -r * 0.3], [0, 0, PI / 2]]]),
    [torus(r * 0.2, r * 0.05, 5, 10, PI), INK, [0, r * 1.25, r * 0.52], [0, 0, PI]], [cyl(r * 0.3, r * 0.3, 0.1, 10), '#2f8bff', [r * 0.4, r * 0.75, r * 0.5], [PI / 2, 0, 0]],
  ]) }),
  props: () => [
    [kantongAngin(), 46, 1.5, 10, 0.95, 1.3, 1.9], [lampuPacu('#4fd8ff'), 120, 0.5, 5, 0.9, 1.2, 0.8],
    [pesawat('#ff5a5f'), 18, 2, 22, 1, 1.35, 11], [pesawat('#2f8bff'), 17, 2, 22, 1, 1.35, 11],
    [terminal(), 20, 2, 14, 1, 1.25, 12], [kereta(), 18, 1.5, 9, 0.95, 1.1, 7], [tumpukan(), 26, 1.5, 9, 0.8, 1.1, 3.4], [radar(), 14, 4, 40, 1, 1.4, 3], [cubeTree('#3fae5c', '#6fd46f'), 60, 12, 90, 0.9, 1.4, 1.9],
  ],
  land: () => [[menara(), 11, 1.3], [hanggar(), 18, 1.1], [hanggar(), 18, 0.9], [pesawat('#a45bff'), 11, 2.6]],
}
