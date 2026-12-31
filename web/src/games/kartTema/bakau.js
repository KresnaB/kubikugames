// Rawa Kunang: rawa bakau saat senja, jalan papan, teratai, kunang-kunang, buaya bulat
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, PI, INK, WHITE } from '../kartProps.js'

const AKAR = '#7a5040'
// pohon bakau: akar tunjang melengkung menyangga batang
const akar = (n, r, h, t) => ring(n, (a) => { const x = Math.cos(a), z = Math.sin(a); return [[cyl(t, t, h * 0.75, 5), AKAR, [x * r, h * 0.3, z * r], [-z * 0.16, 0, x * 0.16]], [cyl(t, t, r * 1.15, 5), AKAR, [x * r * 0.5, h * 0.84, z * r * 0.5], [z * 1.05, 0, -x * 1.05]]] })
const bakau = (a, b) => bake([...akar(6, 2.5, 3.6, 0.24), [cyl(0.5, 0.8, 4.6, 7), '#8a5c48', [0, 5.2, 0]], [ball(3.4, 9, 6), a, [0, 9, 0], [0, 0, 0], [1.15, 0.7, 1.15]], [ball(2.2, 8, 5), b, [1.9, 10.4, 0.8], [0, 0, 0], [1, 0.75, 1]], [ball(2, 8, 5), b, [-2.1, 10, -0.9], [0, 0, 0], [1, 0.75, 1]]])
const teratai = () => bake([...[[0, 0, 2], [2.9, 1.2, 1.4], [-2, 2.3, 1.2]].flatMap(([x, z, r], i) => [[cyl(r, r, 0.2, 11), i ? '#5fc07a' : '#3fa565', [x, 0.2, z]], [cyl(r * 0.82, r * 0.82, 0.22, 11), i ? '#7fd68f' : '#58bd78', [x, 0.23, z]]]), ...ring(7, (t, i) => [[cone(0.42, 1.5, 4), i % 2 ? '#ff7fb8' : '#ffb0d4', [Math.cos(t) * 0.62, 0.95, Math.sin(t) * 0.62], [Math.sin(t) * 0.6, 0, -Math.cos(t) * 0.6], [1, 1, 0.6]]]), [ball(0.4, 7, 5), '#ffe06a', [0, 0.9, 0]]])
const lembang = () => bake(ring(6, (t, i) => { const x = Math.cos(t) * 0.9, z = Math.sin(t) * 0.9, h = 3.6 + (i % 3) * 0.9; return [[cyl(0.09, 0.12, h, 4), '#8fae4f', [x, h / 2, z], [z * 0.09, 0, -x * 0.09]], i % 2 ? [cyl(0.3, 0.3, 1.3, 6), '#7a4630', [x * 1.25, h, z * 1.25]] : [cone(0.32, 3, 4), '#a9c85f', [x * 1.4, 1.6, z * 1.4], [z * 0.3, 0, -x * 0.3], [1, 1, 0.4]]] }))
// lentera kunang-kunang di tiang miring
const lentera = () => ({
  geo: bake([[cyl(0.2, 0.3, 7, 6), '#6b4635', [0, 3.5, 0], [0, 0, 0.05]], [cyl(0.13, 0.13, 2.6, 5), '#6b4635', [1, 6.8, 0], [0, 0, PI / 2 - 0.15]], [cone(1, 0.8, 6), '#3f2f45', [2, 6.5, 0]], [cyl(0.8, 0.8, 0.2, 6), '#3f2f45', [2, 4.6, 0]]]),
  glow: bake([[cyl(0.7, 0.62, 1.5, 8), '#ffe27a', [2, 5.4, 0]], ...[[3.3, 7, 1], [0.8, 8, -1], [2.8, 4, -1.1]].map((p) => [ball(0.17, 5, 4), '#f6ff9a', p])]),
})
const buayaBagian = (c, d) => [
  [ball(2, 12, 8), c, [0, 2, -0.4], [0, 0, 0], [1.1, 0.86, 1.15]], [ball(1.72, 10, 7), '#f6eab0', [0, 1.62, -0.1], [0, 0, 0], [1.05, 0.8, 1.15]],
  [rbox(2, 0.72, 2.3, 0.34), c, [0, 2.35, 2.3]], [rbox(1.8, 0.5, 2, 0.24), '#f6eab0', [0, 1.74, 2.1]],
  ...both((s) => [[ball(0.56, 6, 5), c, [s * 0.72, 3.5, 0.95]], [ball(0.44, 8, 6), WHITE, [s * 0.74, 3.6, 1.2]], [ball(0.24, 6, 5), INK, [s * 0.74, 3.62, 1.54]], [ball(0.15, 5, 4), d, [s * 0.42, 2.78, 3.2]], [ball(0.3, 6, 4), '#ff9cae', [s * 1.35, 2.55, 1.5], [0, 0, 0], [0.6, 0.7, 1]], ...[0, 1, 2].map((i) => [cone(0.16, 0.4, 4), WHITE, [s * 0.82, 1.94, 1.8 + i * 0.6], [PI, 0, 0]]), ...[-1.4, 0.8].map((z) => [rbox(0.9, 0.8, 1.1, 0.3), d, [s * 1.3, 0.4, z]])]),
  ...[0, 1, 2, 3].map((i) => [cone(0.42 - i * 0.05, 0.8, 4), '#ffb84a', [0, 3.75 - i * i * 0.2, 0 - i * 0.8], [-0.2 * i, PI / 4, 0]]),
  [cone(0.95, 3, 7), c, [0, 1.6, -3.3], [-1.75, 0, 0]],
]
// buaya berendam: hanya setengah badan di atas air
const berendam = () => bake(buayaBagian('#5fa562', '#3f7f52').map(([g, c, [x, y, z], r, s]) => [g, c, [x, y - 1.9, z], r, s]))

// tengaran: pohon kunang raksasa dengan rumah pohon & lampu
const pohonKunang = () => bake([...akar(9, 10, 13, 0.9), ...akar(6, 6, 11, 0.7), [cyl(2.4, 3.6, 18, 9), '#8a5c48', [0, 18, 0]], ...[[0, 31, 0, 11], [8, 27, 4, 7.5], [-8, 28, -3, 7.5], [2, 27, -8, 7], [-3, 26, 8, 7]].map(([x, y, z, r], i) => [ball(r, 11, 7), i % 2 ? '#4f9a72' : '#3b8066', [x, y, z], [0, 0, 0], [1.1, 0.62, 1.1]]), ...Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, r = 6 + (i % 7) * 1.5; return [ball(0.55, 6, 4), i % 3 ? '#fff28a' : '#ffd0f0', [Math.cos(a) * r, 21 + (i % 5) * 1.1, Math.sin(a) * r]] }), [cyl(6, 6, 0.7, 9), '#c08a5a', [0, 14.5, 0]], [rbox(5.4, 4, 5, 0.4), '#d9a066', [0, 16.8, 4.2]], [cone(4.8, 3.4, 4), '#e8506a', [0, 20.4, 4.2], [0, PI / 4, 0]], [rbox(1.6, 1.6, 0.3, 0.1), '#ffe98a', [0, 17, 6.8]]])
// jembatan akar + menara pandang
const menara = () => bake([...both((s) => both((t) => [[cyl(0.35, 0.45, 17, 6), '#7a5040', [s * 3, 8, t * 3], [-t * 0.07, 0, s * 0.07]]])), ...[5, 10].map((y) => [torus(4, 0.22, 4, 4), '#8a5c48', [0, y, 0], [PI / 2, 0, PI / 4]]), [rbox(8, 0.6, 8, 0.2), '#c08a5a', [0, 16, 0]], ...both((s) => [[box(0.3, 1.8, 7.6), '#d9a066', [s * 3.8, 17.2, 0]], [box(7.6, 1.8, 0.3), '#d9a066', [0, 17.2, s * 3.8]]]), ...both((s) => both((t) => [[cyl(0.2, 0.2, 4.6, 5), '#7a5040', [s * 3.5, 18.6, t * 3.5]]])), [cone(6.6, 4, 4), '#6d5aa8', [0, 22.8, 0], [0, PI / 4, 0]], [ball(1.1, 8, 6), '#ffe98a', [0, 19.6, 0]]])

export default {
  sky: ['#4a3a8c', '#e8708f', '#ffcf86'], hemi: ['#ffe3d6', '#7a6a9a', 2], sun: ['#ffc28a', 2.3, [-80, 34, 60]], fog: ['#e79a94', 130, 500],
  ground: ['#6d9455', '#587f50', '#94a85a'], hill: 6, base: -5.5, maxY: 5, water: ['#4a7f95', 1.7],
  road: { a: '#b37c50', b: '#a57045', line: '#fff0c4', style: (g, w, h, rnd) => {
    // papan melintang dengan panjang & warna acak, sela gelap, paku
    const c = ['#b98256', '#a57045', '#c08c60', '#ad784c']
    for (let i = 0; i < 16; i++) { g.fillStyle = c[(i * 7) % 4]; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(50,25,35,.5)'; g.fillRect(0, i * 32, w, 4); const x = 90 + rnd() * 330; g.fillRect(x, i * 32, 4, 32); g.fillStyle = 'rgba(60,30,30,.55)'; for (const q of [30, x - 10, x + 12, 478]) g.fillRect(q, i * 32 + 15, 5, 5) }
    g.fillStyle = 'rgba(96,140,84,.4)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 22, 5 + rnd() * 6, 0, 0, 7); g.fill() }
  } },
  kerb: ['#ffb84a', '#6b4060'], side: '#7f9a58', slab: '#7a5444', rail: ['#a8714f', '#925f45'],
  railGeo: () => bake([[cyl(0.32, 0.36, 2.1, 6), '#ffffff', [0, 0.8, 0]], [cyl(0.18, 0.18, 1, 5), '#e8d8c0', [0, 1.35, 0], [PI / 2, 0, 0]], [cyl(0.18, 0.18, 1, 5), '#d8d8e2', [0, 0.6, 0], [PI / 2, 0, 0]]]),
  cloud: '#ffb3a8', amb: { n: 230, color: '#f4ff7a', size: 30, vel: [0.7, 0.5, 0.6] },
  hole: ['#6b4535', '#2b4a5c'], holeRim: '#ffd98a', jet: ['#c8f0a0', '#f6ffd0'], arrow: '#ffe98a', goo: ['#5f6a3a', '#a8d8d0'],
  bumper: (r) => bake([[cyl(r * 0.5, r * 0.62, r * 0.9, 9), '#fff0d0', [0, r * 0.45, 0]], [ball(r, 12, 7), '#e8506a', [0, r * 0.85, 0], [0, 0, 0], [1, 0.75, 1]], ...ring(5, (t) => [[ball(r * 0.2, 6, 4), WHITE, [Math.cos(t) * r * 0.62, r * 1.36, Math.sin(t) * r * 0.62]]])]),
  mover: () => ({ geo: bake(buayaBagian('#58b368', '#3a8a55')) }),
  props: () => [[bakau('#3f8a5f', '#5fae6a'), 56, 2, 24, 0.8, 1.3, 3.2], [bakau('#4a7f6a', '#6fae78'), 66, 14, 75, 0.9, 1.7, 3.4, 'air'], [teratai(), 70, 12, 80, 0.9, 1.7, 3.2, 'air'], [lembang(), 100, 1, 14, 0.9, 1.4, 1.4], [lentera(), 44, 1, 7, 0.95, 1.15, 1.9], [berendam(), 9, 14, 60, 0.9, 1.4, 4, 'air']],
  land: () => [[pohonKunang(), 15, 1.35], [pohonKunang(), 15, 1], [menara(), 6, 1.3], [menara(), 6, 1.1]],
}
