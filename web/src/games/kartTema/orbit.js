// Stasiun Orbit: jalan melayang di antariksa, planet biru jauh di bawah
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rock, INK, WHITE, PI } from '../kartProps.js'

const TOSKA = '#19d3e6', EMAS = '#ffb52e', PANEL = '#2456d8', LOGAM = '#b9c6e2'
// hiasan 'air' berdiri di y = -99, jadi bentuknya dinaikkan ke ketinggian h
const naik = (o, h) => { for (const g of o.geo ? [o.geo, o.glow] : [o]) g.translate(0, 99 + h, 0); return o }
const sayap = (s, x, n, w = 3.4, d = 5) => Array.from({ length: n }, (_, i) => [[box(w, 0.2, d), PANEL, [s * (x + i * (w + 0.3)), 0, 0]], [box(w, 0.26, 0.16), '#8fc4ff', [s * (x + i * (w + 0.3)), 0, 0]], [box(0.16, 0.26, d), '#8fc4ff', [s * (x + i * (w + 0.3)), 0, 0]]]).flat()
const panel = () => bake([[cyl(0.4, 0.4, 34, 6), WHITE, [0, 0, 0], [0, 0, PI / 2]], [rbox(3, 3, 3, 0.7), LOGAM], [cyl(1.2, 1.2, 4, 10), EMAS, [0, 0, 0], [PI / 2, 0, 0]], ...both((s) => sayap(s, 4, 4, 3.2, 8))].map(([g, c, p = [0, 0, 0], r = [0, 0, 0]]) => [g, c, p, r]))
const modul = () => ({
  geo: bake([[cyl(3, 3, 11, 14), WHITE, [0, 0, 0], [0, 0, PI / 2]], ...both((s) => [[cyl(3.2, 3.2, 1, 14), TOSKA, [s * 3.6, 0, 0], [0, 0, PI / 2]], [cyl(1.8, 3, 1.6, 14), LOGAM, [s * 6.3, 0, 0], [0, 0, -s * PI / 2]], [ball(2.4, 10, 8), WHITE, [s * 8.6, 0, 0]]]), [cyl(1.6, 1.6, 4, 10), LOGAM, [0, 3.6, 0]], [cone(2.2, 1.6, 12), EMAS, [0, 6.4, 0], [PI, 0, 0]]]),
  glow: bake([-1.8, 0, 1.8].flatMap((x) => [-1, 1].map((s) => [ball(0.62, 8, 6), '#ffe9a3', [x, 0.5, s * 2.75]]))),
})
const satelit = () => ({
  geo: bake([[rbox(2.6, 3.2, 2.6, 0.5), EMAS], [cyl(0.2, 0.2, 13, 6), WHITE, [0, 0, 0], [0, 0, PI / 2]], ...both((s) => sayap(s, 3.6, 2, 2.6, 3.2)), [cone(1.9, 1.2, 12), WHITE, [0, 2.6, 0], [PI, 0, 0]], [cyl(0.08, 0.08, 1.8, 5), INK, [0, 3.6, 0]]]),
  glow: bake([[ball(0.32, 7, 6), '#ff5a5f', [0, 4.6, 0]], [ball(0.5, 8, 6), TOSKA, [0, 0, 1.3]]]),
})
const asteroid = () => bake([[rock(4), '#8f7f96', [0, 0, 0], [0.4, 0.3, 0], [1.25, 0.9, 1]], [rock(2.6), '#a593a8', [3, 1, 0.8], [1, 0.4, 0]], [rock(2.1), '#7b6c84', [-2.8, -1.2, 1], [0, 1, 0.5]], ...[[0.6, 2.9, 2], [-1.8, 1.6, 3]].map(([x, y, z]) => [ball(0.95, 7, 5), '#5f5269', [x, y, z], [0, 0, 0], [1, 0.6, 1]])])
// tengaran: stasiun cincin berputar dengan empat lorong
const cincin = () => bake([
  [torus(27, 2.6, 8, 40), WHITE], [torus(27, 2.75, 6, 40, 0.5), TOSKA], [torus(27, 2.75, 6, 40, 0.5), TOSKA, [0, 0, 0], [0, 0, PI]], [torus(23.9, 0.5, 5, 40), EMAS],
  [cyl(5, 5, 15, 16), LOGAM, [0, 0, 0], [PI / 2, 0, 0]], [cyl(5.3, 5.3, 2, 16), TOSKA, [0, 0, 4], [PI / 2, 0, 0]], [ball(5, 14, 9), WHITE, [0, 0, 7.6], [0, 0, 0], [1, 1, 0.6]], [ball(5, 14, 9), WHITE, [0, 0, -7.6], [0, 0, 0], [1, 1, 0.6]],
  ...ring(4, (a) => [[cyl(1.3, 1.3, 20, 8), LOGAM, [Math.cos(a) * 14.6, Math.sin(a) * 14.6, 0], [0, 0, a - PI / 2]]]),
  ...ring(8, (a) => [[rbox(5, 6, 6.6, 1), LOGAM, [Math.cos(a + 0.39) * 27, Math.sin(a + 0.39) * 27, 0], [0, 0, a + 0.39]], [rbox(0.6, 2.6, 3.4, 0.2), '#ffe9a3', [Math.cos(a + 0.39) * 24.5, Math.sin(a + 0.39) * 24.5, 0], [0, 0, a + 0.39]]]),
])
const ulangAlik = () => bake([
  [rbox(6, 5, 20, 2.2), WHITE], [ball(3, 12, 9), WHITE, [0, -0.3, 10], [0, 0, 0], [1, 0.82, 1.7]], [rbox(4, 1.4, 2.6, 0.5), '#3a4a78', [0, 2, 8.6], [0.35, 0, 0]], [rbox(6.2, 1, 18, 0.4), INK, [0, -2.2, 0]],
  ...both((s) => [[rbox(8, 0.8, 9, 0.3), WHITE, [s * 6, -1.6, -4], [0, -s * 0.5, 0]], [rbox(1.4, 0.9, 8, 0.3), TOSKA, [s * 9.4, -1.6, -6]], [cone(1.7, 3, 10), LOGAM, [s * 1.7, 0, -11], [PI / 2, 0, 0]]]), [rbox(0.8, 6.5, 5, 0.3), TOSKA, [0, 5, -7.4], [-0.35, 0, 0]],
])
// robot tukang stasiun: kepala helm, ransel jet, lengan penjepit
const tukang = () => ({
  geo: bake([[rbox(2.6, 2.4, 2, 0.6), WHITE, [0, 2.2, 0]], [ball(1.5, 12, 9), WHITE, [0, 4.4, 0]], [ball(1.25, 12, 9), '#22305c', [0, 4.45, 0.5], [0, 0, 0], [1, 0.8, 0.95]], [rbox(2.2, 2.4, 1.1, 0.35), EMAS, [0, 2.6, -1.4]], [rbox(1.3, 0.8, 0.3, 0.1), TOSKA, [0, 2.4, 1]],
    ...both((s) => [[cyl(0.3, 0.3, 2.2, 7), LOGAM, [s * 1.9, 2.5, 0.7], [0.9, 0, 0]], [torus(0.55, 0.2, 5, 9, 4.4), EMAS, [s * 1.9, 1.9, 1.9], [PI / 2, 0, 0.9]], [cone(0.55, 1, 8), LOGAM, [s * 0.65, 1, -1.4]]]), [cyl(0.07, 0.07, 1.3, 5), LOGAM, [0, 6.3, 0]]]),
  glow: bake([...both((s) => [[ball(0.24, 7, 6), '#7af5df', [s * 0.5, 4.6, 1.68]], [cone(0.42, 1.2, 7), '#7ad8ff', [s * 0.65, 0.2, -1.4], [PI, 0, 0]]]), [ball(0.26, 6, 5), '#ff5a5f', [0, 7, 0]]]),
})
const suar = () => bake([[cyl(1.3, 1.6, 0.8, 10), '#22305c', [0, 0.4, 0]], [cyl(0.4, 0.6, 5, 8), WHITE, [0, 3, 0]], [torus(1, 0.24, 5, 14), TOSKA, [0, 4, 0], [PI / 2, 0, 0]], [ball(1, 10, 8), EMAS, [0, 6.2, 0]]])
const pelampung = (r) => bake([[cyl(r * 0.8, r, r * 0.4, 12), '#22305c', [0, r * 0.2, 0]], [ball(r * 0.88, 12, 9), WHITE, [0, r * 0.85, 0]], [torus(r * 0.86, r * 0.2, 6, 16), '#ff5fb0', [0, r * 0.85, 0], [PI / 2, 0, 0]], [cyl(r * 0.2, r * 0.3, r * 0.35, 8), '#ff5fb0', [0, r * 1.75, 0]]])
const lambung = (g, w, h, rnd) => {
  g.fillStyle = '#7f90bd'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#98a8d2' : '#8e9eca'; g.fillRect(x * 256 + 3, y * 128 + 3, 250, 122); g.fillStyle = 'rgba(40,55,105,.45)'; for (const [a, b] of [[14, 14], [236, 14], [14, 108], [236, 108]]) g.fillRect(x * 256 + a, y * 128 + b, 7, 7) }
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.14})`; g.fillRect(rnd() * w, rnd() * h, 60 * rnd(), 5) }
}

export default {
  night: 1,
  sky: ['#02030c', '#081038', '#1f5aa8'], hemi: ['#eaf1ff', '#5f7fc8', 2.1], sun: ['#fff6e0', 2.3, [60, 80, -40]], fog: ['#1f5aa8', 260, 860],
  ground: ['#1e6cc0', '#2a80d4', '#57b878'], hill: 34, base: -168, maxY: -160, water: null,
  road: { a: '#98a8d2', b: '#8e9eca', line: WHITE, style: lambung }, kerb: [TOSKA, WHITE], side: '#dfe7f7', slab: '#2b6cbd',
  rail: [WHITE, TOSKA], railGeo: 'post', cloud: '#6f6380', pillars: false, amb: { n: 80, color: '#cfe4ff', size: 9, vel: [0.4, 0.2, -0.6] },
  hole: ['#26407c', '#02030c'], holeRim: TOSKA, jet: ['#bfeaff', WHITE], arrow: '#1261d6',
  bumper: pelampung, mover: () => tukang(),
  // yang pertama menghiasi pulau pemisah jalur (jumlah 0 = hanya di sana)
  props: () => [
    [suar(), 0, 0, 0, 1, 1, 1],
    [naik(panel(), 16), 12, 4, 60, 1, 1, 17, 'air'], [naik(panel(), 46), 10, 4, 60, 1, 1, 17, 'air'],
    [naik(modul(), 8), 14, 3, 40, 1, 1, 11, 'air'], [naik(modul(), 34), 14, 3, 40, 1, 1, 11, 'air'],
    [naik(satelit(), 20), 18, 3, 50, 1, 1, 8, 'air'], [naik(satelit(), 52), 18, 3, 50, 1, 1, 8, 'air'],
    [naik(asteroid(), 4), 26, 5, 110, 1, 1, 6, 'air'], [naik(asteroid(), 28), 26, 5, 110, 1, 1, 6, 'air'], [naik(asteroid(), 60), 22, 5, 120, 1, 1, 6, 'air'],
  ],
  land: () => [[naik(cincin(), 42), 32, 1], [naik(cincin(), 30), 32, 1], [naik(ulangAlik(), 26), 14, 1], [naik(ulangAlik(), 50), 14, 1]],
}
