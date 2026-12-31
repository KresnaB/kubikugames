// Kebun Mars: ngarai merah bertingkat, rumah kaca bercahaya, kebun sayur dalam kubah
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rocks, INK, WHITE, PI } from '../kartProps.js'

const HIJAU = '#5fd06a', DAUN = '#2f9a4c', TERANG = '#c9ffd2'
const wortel = (x, z, s = 1) => [[cone(0.5 * s, 1.5 * s, 7), '#ff8a2b', [x, 0.9 * s, z], [PI, 0, 0]], [cone(0.42 * s, 1.1 * s, 5), HIJAU, [x, 2 * s, z]]]
const kol = (x, z, s = 1) => [[ball(0.9 * s, 8, 6), '#8ee07a', [x, 0.9 * s, z]], ...ring(4, (a) => [[ball(0.66 * s, 5, 4), DAUN, [x + Math.cos(a) * 0.75 * s, 0.7 * s, z + Math.sin(a) * 0.75 * s], [0, 0, 0], [1, 0.8, 1]]])]
// rumah kaca setengah tabung: isinya bercahaya, rangka putih, bayangan tanaman di kaca
const rumahKaca = () => ({
  geo: bake([[box(8, 4, 12.2), '#8a4a3a', [0, -1.9, 0]], [rbox(8.4, 1.1, 12.6, 0.3), '#e9e2dc', [0, 0.5, 0]], ...[-6, -3, 0, 3, 6].map((z) => [torus(3.75, 0.2, 5, 12, PI), WHITE, [0, 1, z]]), ...[0.5, 1.05, 1.57, 2.1, 2.64].map((a) => [box(0.22, 0.22, 12), WHITE, [Math.cos(a) * 3.75, 1 + Math.sin(a) * 3.75, 0]]),
    ...both((s) => [-4.5, -1.5, 1.5, 4.5].flatMap((z, i) => [[ball(0.95, 7, 5), i % 2 ? DAUN : HIJAU, [s * 3.1, 2.1, z], [0, 0, 0], [0.7, 1, 1]], [ball(0.32, 6, 5), i % 2 ? '#ff5a4d' : '#ffb52e', [s * 3.75, 2.4, z + 0.3]]])), [rbox(2, 2.7, 0.3, 0.1), '#7a8aa0', [0, 2.2, 6.15]], [rbox(1.4, 2, 0.4, 0.1), '#d7f3ff', [0, 2.3, 6.2]]]),
  glow: bake([[cyl(3.6, 3.6, 12, 14), TERANG, [0, 1, 0], [PI / 2, 0, 0]]]),
})
// kebun dalam kubah rangka: sayurnya kelihatan dari luar
const kubahKebun = () => ({
  geo: bake([[cyl(5.5, 5.5, 4, 12), '#8a4a3a', [0, -1.9, 0]], [cyl(5.6, 5.9, 1.2, 14), '#e9e2dc', [0, 0.5, 0]], [cyl(5, 5, 0.4, 14), '#5c3a30', [0, 1.1, 0]], ...[0, 1, 2].map((i) => [torus(5.2, 0.17, 5, 18, PI), WHITE, [0, 1, 0], [0, (i * PI) / 3, 0]]), [torus(4.4, 0.15, 5, 18), WHITE, [0, 3.8, 0], [PI / 2, 0, 0]],
    ...[...kol(0, 0, 1.5), ...wortel(2.7, 0.6, 1.2), ...wortel(-1.4, 2.6, 1.2), ...wortel(-2.4, -1.6, 1.2), ...kol(1.4, -2.9, 0.9), ...kol(1.6, 2.7, 0.8)].map(([g, c, p, ...r]) => [g, c, [p[0], p[1] + 1.1, p[2]], ...r])]),
  glow: bake([[ball(0.6, 8, 6), '#ffe9a3', [0, 6.2, 0]], [torus(5.5, 0.16, 5, 20), TERANG, [0, 1.15, 0], [PI / 2, 0, 0]]]),
})
const petak = () => bake([[box(6.6, 3.4, 3.6), '#8a4a3a', [0, -1.6, 0]], [rbox(7, 0.9, 4, 0.25), '#e9e2dc', [0, 0.4, 0]], [box(6.4, 0.3, 3.4), '#5c3a30', [0, 0.8, 0]], ...[-2.4, -0.8, 0.8, 2.4].flatMap((x, i) => (i % 2 ? kol(x, 0, 0.95) : [...wortel(x, -0.9, 1.1), ...wortel(x, 0.9, 1.1)])).map(([g, c, p, ...r]) => [g, c, [p[0], p[1] + 0.7, p[2]], ...r])])
const antena = () => ({
  geo: bake([[cyl(1.6, 2, 0.8, 8), '#8a7f8c', [0, 0.4, 0]], ...ring(3, (a) => [[cyl(0.16, 0.2, 14.4, 5), WHITE, [Math.cos(a) * 0.75, 7.4, Math.sin(a) * 0.75], [Math.sin(a) * -0.06, 0, Math.cos(a) * 0.06]]]), ...[2, 4.4, 6.8, 9.2, 11.6].map((y, i) => [cyl(1.05 - y * 0.04, 1.05 - y * 0.04, 0.3, 6), i % 2 ? WHITE : '#ff5a4d', [0, y, 0]]),
    ...[[9.6, 0.6], [12, 3.6]].map(([y, a]) => [cone(1.6, 1, 12).rotateX(-PI / 2).rotateY(a), '#dfe7f2', [Math.sin(a) * 1.5, y, Math.cos(a) * 1.5]])]),
  glow: bake([[ball(0.42, 7, 6), '#ff4d5e', [0, 15.2, 0]]]),
})
// tengaran: tiga kubah kebun raksasa di atas panggung, dan gerbang batu ngarai
const kebunRaya = () => bake([
  [cyl(19, 20, 2.4, 22), '#e9e2dc', [0, 1, 0]], [torus(18.4, 0.5, 5, 30), HIJAU, [0, 2.4, 0], [PI / 2, 0, 0]],
  ...[[0, -2, 11], [-10.5, 9, 6], [11, 8, 6.4]].flatMap(([x, z, r]) => [[ball(r, 16, 10), '#b6f5c4', [x, 2, z]], ...[0, 1, 2, 3].map((i) => [torus(r * 1.01, 0.28, 4, 22, PI), WHITE, [x, 2, z], [0, (i * PI) / 4, 0]]), [torus(r * 0.82, 0.26, 4, 24), WHITE, [x, 2 + r * 0.6, z], [PI / 2, 0, 0]], [cyl(r * 0.2, r * 0.24, 1, 10), '#ff5a4d', [x, 2.2 + r, z]], ...ring(9, (a, i) => [[ball(r * 0.2, 7, 5), i % 2 ? DAUN : HIJAU, [x + Math.cos(a) * r * 0.86, 2 + r * 0.2, z + Math.sin(a) * r * 0.86]]])]),
])
const gerbang = () => bake([
  ...both((s) => [0, 1, 2, 3].map((i) => [rbox(10 - i * 1.1, 6.4, 11 - i, 1.4), ['#a83f26', '#c4512f', '#d9683c', '#e5824f'][i], [s * (15 - i * 1.1), 2.6 + i * 5.6, 0], [0, i * 0.12 * s, 0]])),
  [rbox(33, 5.6, 9.4, 1.8), '#c4512f', [0, 25.6, 0]], [rbox(24, 3.6, 8, 1.4), '#e5824f', [1, 29.4, 0]], [rbox(9, 3, 6, 1.2), '#d9683c', [-9, 30.4, 0]],
])
// robot kebun: bak berisi wortel, kaleng penyiram sebagai belalai
const robotKebun = () => ({
  geo: bake([[rbox(3, 1.7, 3.6, 0.45), HIJAU, [0, 1.9, -0.2]], [rbox(2.4, 0.4, 2, 0.12), '#5c3a30', [0, 2.8, -0.8]], [rbox(2, 1.5, 1.4, 0.45), WHITE, [0, 3.6, 1.1]], [cyl(0.24, 0.34, 1.8, 8), '#dfe7f2', [0, 2.7, 2.5], [1.1, 0, 0]], [cyl(0.62, 0.4, 0.4, 10), '#ff5a4d', [0, 2.2, 3.4], [1.1, 0, 0]],
    ...[-0.7, 0, 0.7].flatMap((x) => wortel(x, -0.8, 0.8).map(([g, c, p, r]) => [g, c, [p[0], p[1] + 2.5, p[2]], r])),
    ...both((s) => [[ball(0.3, 8, 6), INK, [s * 0.45, 3.75, 1.78]], ...[-1.4, 1.1].map((z) => [cyl(0.95, 0.95, 0.6, 12), INK, [s * 1.6, 0.95, z], [0, 0, PI / 2]]), ...[-1.4, 1.1].map((z) => [cyl(0.42, 0.42, 0.66, 8), '#ffb52e', [s * 1.6, 0.95, z], [0, 0, PI / 2]])])]),
  glow: bake(both((s) => [[ball(0.13, 6, 5), WHITE, [s * 0.4, 3.85, 2.04]]])),
})
const pipa = () => bake([...[0.55, 1.35].map((y) => [cyl(0.24, 0.24, 1, 6), '#ffffff', [0, y, 0], [PI / 2, 0, 0]]), [box(0.5, 1.8, 0.16), '#d8d8e2', [0, 0.7, 0]]])
const tanahPadat = (g, w, h, rnd) => {
  g.fillStyle = '#5a4552'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 46; i++) { g.fillStyle = i % 2 ? 'rgba(120,92,104,.35)' : 'rgba(62,44,58,.35)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 46, 12 + rnd() * 20, 0, 0, 7); g.fill() }
  g.fillStyle = 'rgba(232,130,82,.28)'; for (const x of [96, 150, 346, 400]) for (let y = 0; y < h; y += 32) g.fillRect(x, y, 26, 16)
}

export default {
  night: 1,
  sky: ['#3a1d47', '#b04a45', '#ffb07c'], hemi: ['#fff0e4', '#c06a4c', 2.0], sun: ['#ffd9b0', 2.4, [-70, 60, 50]], fog: ['#f0966a', 190, 700],
  ground: ['#c4502e', '#ae4326', '#e88752'], hill: 38, base: 0, maxY: 99, steps: 4.5, water: null,
  road: { a: '#5a4552', b: '#523e4b', line: '#fff0d8', style: tanahPadat }, kerb: [HIJAU, WHITE], side: '#9c3a24', slab: '#7f3324',
  rail: [WHITE, HIJAU, WHITE], railGeo: pipa, cloud: '#ffb58c', amb: { n: 130, color: '#ffc79a', size: 14, vel: [10, 0.3, 4] },
  hole: ['#7f3324', '#2a1220'], holeRim: '#e88752', jet: ['#ffc48f', WHITE], arrow: '#ffe6c4',
  mover: () => robotKebun(),
  // yang pertama menghiasi pulau pemisah jalur (jumlah 0 = hanya di sana)
  props: () => [[bake(wortel(0, 0, 3)), 0, 0, 0, 1, 1, 1], [rumahKaca(), 28, 4, 40, 0.9, 1.4, 7], [kubahKebun(), 18, 3, 26, 0.9, 1.4, 6], [petak(), 34, 2, 20, 0.9, 1.2, 4], [antena(), 30, 3, 60, 0.9, 1.6, 2.4], [rocks('#a83f26', '#d9683c'), 110, 2, 90, 0.8, 2.6, 3]],
  land: () => [[kebunRaya(), 20, 1.3], [gerbang(), 21, 1.5], [kebunRaya(), 20, 0.8], [gerbang(), 21, 1]],
}
