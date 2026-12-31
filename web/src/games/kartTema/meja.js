// Meja Belajar: balapan mini di atas meja; pensil, penghapus, buku, penggaris, lampu, klip kertas
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring } from '../kartProps.js'

const T3 = (parts, [dx, dy, dz], k = 1) => parts.map(([g, c, p = [0, 0, 0], r, s = 1]) => [g, c, [p[0] * k + dx, p[1] * k + dy, p[2] * k + dz], r, (Array.isArray(s) ? s : [s, s, s]).map((v) => v * k)])
// pensil berdiri, ujung di atas
const pensil = (c, h = 9, r = 0.8) => [[cyl(r, r, h, 6), c, [0, h / 2 + 1.6, 0]], [cyl(r * 1.04, r * 1.04, 0.9, 8), '#cfd6e2', [0, 1.4, 0]], [cyl(r * 0.95, r * 0.95, 1, 8), '#ff8fae', [0, 0.5, 0]], [cyl(r * 0.34, r, 1.7, 6), '#f3d3a2', [0, h + 2.45, 0]], [cone(r * 0.36, 0.8, 6), INK, [0, h + 3.6, 0]]]
const buku = (cs) => bake(cs.flatMap((c, i) => { const y = i * 2 + 1, a = Math.sin(i * 2.3) * 0.22, w = 9 - i * 0.5; return [[rbox(w, 0.35, 6.6, 0.1), c, [0, y + 0.82, 0], [0, a, 0]], [rbox(w, 0.35, 6.6, 0.1), c, [0, y - 0.82, 0], [0, a, 0]], [box(w - 0.6, 1.4, 6.1), '#fff6e0', [0.1, y, 0], [0, a, 0]], [rbox(0.4, 1.9, 6.6, 0.12), c, [Math.cos(a) * -w / 2, y, Math.sin(a) * w / 2], [0, a, 0]]] }))
// penggaris kuning jadi jembatan di atas dua tumpuk buku
const jembatan = () => bake([...both((s) => ['#e0483f', '#2f7bd9', '#1fa877'].map((c, i) => [rbox(5 - i * 0.4, 1.5, 6, 0.2), c, [s * 7, 0.75 + i * 1.5, 0], [0, s * i * 0.12, 0]])), [box(23, 0.5, 4), '#ffd23d', [0, 4.8, 0]], ...Array.from({ length: 21 }, (_, i) => [box(0.22, 0.08, i % 5 ? 0.9 : 1.7), INK, [i - 10, 5.08, 1.95 - (i % 5 ? 0.45 : 0.85)]])])
const klip = (c) => { const L = (x, y0, y1, z) => [cyl(0.24, 0.24, y1 - y0, 6), c, [x, (y0 + y1) / 2, z]], U = (r, x, y, f) => [torus(r, 0.24, 5, 9, PI), c, [x, y, 0], [0, 0, f ? PI : 0]]; return bake([L(-1.5, 1.8, 7, 0), U(1.5, 0, 7), L(1.5, 1.2, 7, 0), U(1.2, 0.3, 1.2, 1), L(-0.9, 1.2, 5.6, 0), U(0.9, 0, 5.6), L(0.9, 2.4, 5.6, 0)]) }
const cangkir = () => bake([[cyl(4.2, 3.7, 9, 18), '#2f7bd9', [0, 4.5, 0]], [cyl(4.4, 4.4, 0.7, 18), WHITE, [0, 9, 0]], [cyl(3.8, 3.8, 0.2, 14), '#1d3f78', [0, 9.4, 0]], [cyl(4.12, 4.02, 1.6, 18), '#ffd23d', [0, 5, 0]],
  ...['#ff5a5f', '#ffc928', '#2fce6b', '#ff8a2b'].flatMap((c, i) => { const a = i * 1.57 + 0.4, x = Math.cos(a) * 1.9, z = Math.sin(a) * 1.9; return [[cyl(0.75, 0.75, 9, 6), c, [x * 1.3, 12, z * 1.3], [z * 0.09, 0, -x * 0.09]], [cone(0.75, 2, 6), '#f3d3a2', [x * 1.74, 17.4, z * 1.74], [z * 0.09, 0, -x * 0.09]]] }),
  [rbox(1.7, 13, 0.4, 0.1), '#8fe3d6', [0, 13, 0], [0, 0.5, 0.06]]])
const lampu = () => bake([
  [cyl(10, 11, 2.4, 22), '#ff5a4d', [0, 1.2, 0]], [cyl(8, 8, 0.8, 20), '#ff8273', [0, 2.7, 0]], [ball(2, 10, 8), '#ffd23d', [0, 3.6, 0]], [cyl(0.9, 0.9, 22, 8), '#dfe6f0', [0, 13, -4.2], [-0.4, 0, 0]], [ball(2.2, 10, 8), '#ffd23d', [0, 23, -8.4]],
  [cyl(0.9, 0.9, 22, 8), '#dfe6f0', [0, 29.4, 0], [0.92, 0, 0]], [ball(2, 10, 8), '#ffd23d', [0, 36, 8.6]], [cyl(3, 8.6, 9, 20), '#ff5a4d', [0, 32.4, 12], [-0.45, 0, 0]], [cyl(8.8, 8.8, 0.8, 20), WHITE, [0, 28.2, 14], [-0.45, 0, 0]], [ball(5, 14, 10), '#fff2a8', [0, 27.6, 14.3]],
])
const beker = () => { const ps = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; ps.push([box(0.7, i % 3 ? 1.2 : 2.2, 0.5), INK, [Math.sin(a) * 7.2, 13 + Math.cos(a) * 7.2, 3.3], [0, 0, -a]]) } return bake([[cyl(10, 10, 5.4, 26), '#19b5a5', [0, 13, 0], [PI / 2, 0, 0]], [cyl(8.8, 8.8, 5.9, 26), '#fffaf0', [0, 13, 0], [PI / 2, 0, 0]], ...ps, [rbox(1, 6.4, 0.5, 0.2), INK, [-1.7, 15, 3.5], [0, 0, 0.7]], [rbox(0.8, 7.6, 0.5, 0.2), '#ff5a4d', [2.4, 15, 3.6], [0, 0, -0.8]], [cyl(0.9, 0.9, 1, 10), INK, [0, 13, 3.6], [PI / 2, 0, 0]], ...both((s) => [[ball(4, 12, 8), '#ffd23d', [s * 6.6, 24, 0], [0, 0, -s * 0.5], [1, 0.75, 1]], [cyl(0.8, 0.5, 5, 8), '#ffd23d', [s * 6, 2.4, 0], [0, 0, s * 0.5]]]), [cyl(0.5, 0.5, 4, 6), INK, [0, 24.6, 0]], [rbox(3, 2, 2, 0.4), INK, [0, 26.6, 0]]]) }
const kertas = (r) => { const g = new THREE.IcosahedronGeometry(r, 1); return bake([[g, '#fffaf0'], ...ring(7, (a, i) => [[new THREE.IcosahedronGeometry(r * 0.5, 0), i % 2 ? '#dfe8f7' : '#ffffff', [Math.cos(a) * r * 0.62, Math.sin(i * 2.4) * r * 0.58, Math.sin(a) * r * 0.62], [i, a, i * 2]]]), ...[0, 1, 2].map((i) => [torus(r * 0.99, 0.09, 4, 14), '#5a8be0', [0, 0, 0], [i * 1.1, i * 0.8, 0]])]) }
const hapus = (r) => bake([[rbox(r * 1.8, r * 1.5, r * 1.8, r * 0.35), '#ff86a8', [0, r * 0.75, 0]], [rbox(r * 1.88, r * 0.8, r * 1.88, r * 0.15), '#2f7bd9', [0, r * 0.4, 0]], [box(r * 1.9, r * 0.16, r * 1.9), WHITE, [0, r * 0.72, 0]], ...both((s) => [[ball(r * 0.13, 6, 5), INK, [s * r * 0.34, r * 1.12, -r * 0.9]]])])
const tempel = (cs) => bake(cs.map((c, i) => [box(4.6, 0.5, 4.6), c, [0, 0.4 + i * 0.5, 0], [0, i * 0.17, 0]]))

export default {
  sky: ['#6f7fe0', '#bcc3f7', '#fff0d4'], hemi: ['#ffffff', '#ffd9a8', 1.9], sun: ['#ffeec4', 2.4, [-55, 90, 40]], fog: ['#f3e6e2', 190, 660],
  ground: ['#d99b62', '#d2935a', '#dda168'], hill: 1.2, base: 0, maxY: 3, water: null,
  road: { a: '#2f8578', b: '#2a7a6e', line: '#fff6d8', style: (g, w, h) => { // alas potong: kotak-kotak kecil dan angka ukur
    g.fillStyle = 'rgba(210,255,235,.2)'; for (let i = 0; i <= 16; i++) { const t = i % 4 ? 2 : 5; g.fillRect(i * 32 - 1, 0, t, h); g.fillRect(0, i * 32 - 1, w, t) }
    g.strokeStyle = 'rgba(210,255,235,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 0); g.lineTo(w - 64, h); g.moveTo(w - 64, 0); g.lineTo(64, h); g.stroke()
    g.fillStyle = 'rgba(230,255,240,.75)'; for (let i = 0; i < 32; i++) { const l = i % 4 ? 9 : 20; g.fillRect(24, i * 16, l, 3); g.fillRect(w - 24 - l, i * 16, l, 3) }
  } },
  kerb: ['#ffd23d', '#ff6b57'], side: '#f8dcae', slab: '#b97a44', rail: ['#ff5a5f', '#ffc928', '#2f9bff', '#2fce6b', '#ff8a2b'],
  railGeo: () => bake([[cyl(0.55, 0.55, 0.8, 6), '#ffffff', [0, 0.85, -0.1], [PI / 2, 0, 0]], [cone(0.55, 0.16, 6), '#f0dcc0', [0, 0.85, 0.38], [PI / 2, 0, 0]], [box(0.6, 0.8, 0.1), '#d8d8e2', [0, 0.25, -0.2]]]),
  cloud: '#ffffff', amb: { n: 70, color: '#fff3c4', size: 12, vel: [0.8, 0.4, 0.5] }, goo: ['#3a4bb0', '#5a6be0'], hole: ['#8a5228', '#3d210e'], holeRim: '#fffdf5', jet: ['#ffffff', '#ffe9a3'], arrow: '#fff6d8',
  bumper: (r) => hapus(r),
  mover: (r) => ({ roll: 1, geo: kertas(r) }),
  props: () => [
    [bake(pensil('#ffc928')), 40, 2, 40, 0.8, 1.5, 1.4], [bake([...pensil('#ff5a5f'), ...T3(pensil('#2f9bff', 7), [2.2, 0, 0.6]), ...T3(pensil('#2fce6b', 5.4), [0.6, 0, 2.2])]), 50, 2.5, 60, 1, 2.1, 3],
    [buku(['#e0483f', '#2f7bd9', '#ffc02e', '#1fa877']), 40, 4, 80, 1, 2.4, 6], [jembatan(), 34, 1.5, 22, 1, 1.4, 8.5],
    [klip('#ff5fa8'), 40, 2, 30, 0.8, 1.4, 2], [klip('#2f9bff'), 34, 2, 30, 0.8, 1.4, 2],
    [hapus(3), 30, 3, 40, 0.7, 1.4, 4], [tempel(['#ffe14d', '#ff9ac7', '#8fe3a0', '#8fd0ff']), 34, 2.5, 40, 0.8, 1.4, 3.4]],
  land: () => [[lampu(), 15, 1.6], [cangkir(), 5, 3], [beker(), 12, 1.5]],
}
