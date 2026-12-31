// Taman Karang: dasar laut dangkal, terumbu warna-warni, gelembung, bangkai kapal
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, PI, INK, WHITE } from '../kartProps.js'

// karang bercabang berujung bulat
const cabang = (a, b) => bake([[cyl(0.7, 1.1, 2.2, 6), a, [0, 1, 0]], ...ring(5, (t, i) => {
  const x = Math.cos(t), z = Math.sin(t), h = 3 + (i % 3) * 1.1
  return [[cyl(0.38, 0.6, h, 5), a, [x * 1.2, 1.4 + h / 2, z * 1.2], [z * 0.42, 0, -x * 0.42]], [ball(0.62, 6, 4), b, [x * (1.2 + h * 0.22), 1.6 + h * 0.96, z * (1.2 + h * 0.22)]]]
}), [cyl(0.4, 0.6, 4.6, 6), a, [0, 4, 0]], [ball(0.75, 6, 4), b, [0, 6.4, 0]]])
// karang kipas: cakram tipis bertulang
const kipas = (a, b) => bake([[cyl(0.3, 0.5, 1.8, 6), b, [0, 0.8, 0]], [cyl(3, 3, 0.35, 14), a, [0, 4.1, 0], [PI / 2, 0, 0], [1, 1, 0.92]], ...[-1, -0.5, 0, 0.5, 1].map((t) => [box(0.24, 4.6, 0.6), b, [Math.sin(t) * 2.1, 1.5 + Math.cos(t) * 2.3, 0], [0, 0, -t]]), [cyl(1.7, 1.7, 0.35, 12), a, [2, 2.3, 1], [PI / 2, 0.5, 0]]])
const rumput = (a, b) => bake(ring(5, (t, i) => [0, 1, 2, 3].map((k) => [box(0.75 - k * 0.12, 2, 0.24), (i + k) % 2 ? a : b, [Math.cos(t) * 1 + Math.sin(k * 1.7 + i) * 0.35, 0.9 + k * 1.75, Math.sin(t) * 1], [0, t, Math.cos(k * 1.7 + i) * 0.3]])))
const spons = (a, b) => bake([[0, 0, 5, 1], [1.7, 0.5, 3.6, 0.8], [-1.5, 0.7, 4.2, 0.8], [0.3, -1.6, 3, 0.75]].flatMap(([x, z, h, r]) => [[cyl(r * 1.15, r * 0.8, h, 7), a, [x, h / 2 - 0.2, z]], [torus(r, 0.24, 3, 8), b, [x, h - 0.2, z], [PI / 2, 0, 0]], [cyl(r * 0.8, r * 0.8, 0.1, 7), '#5a3a7a', [x, h - 0.12, z]]]))
// kawanan ikan berenang di atas karang
const ikan = (a, b) => bake([[0, 9, 0], [2.6, 10.6, -1.6], [-2.4, 10.2, 1.2], [0.6, 12, 2.6], [-1.6, 7.6, -2.2]].flatMap(([x, y, z], i) => { const c = i % 2 ? b : a; return [[ball(0.9, 6, 5), c, [x, y, z], [0, 0, 0], [1.35, 0.95, 0.5]], [cone(0.75, 1.1, 4), i % 2 ? a : b, [x - 1.55, y, z], [0, 0, -PI / 2], [1, 1, 0.35]], [box(0.34, 1.5, 0.94), WHITE, [x + 0.25, y, z], [0, 0, 0], [1, 0.95, 0.95]], ...both((s) => [[ball(0.17, 5, 4), INK, [x + 0.85, y + 0.2, z + s * 0.34]]])] }))

// kerang raksasa bermutiara
const cangkang = (c, d, ry) => ring(9, (t, i) => { const a = -1.2 + (i / 8) * 2.4; return [[ball(1, 7, 5), i % 2 ? c : d, [Math.sin(a) * 6.2, 0, Math.cos(a) * 5.4 - 2], [0, a, 0], [1.6, ry, 5.6]]] })
const kerang = () => bake([...cangkang('#b06be0', '#d59af5', 2.1).map(([g, c, p, r, s]) => [g, c, [p[0], 1.8, p[2]], r, s]), ...cangkang('#b06be0', '#d59af5', 1.8).map(([g, c, [x, , z], r, s]) => [g, c, [x, 7.4 + z * 0.62, z * 0.72 - 2.2], [-0.72, r[1], 0], s]), [ball(6.4, 14, 8), '#ff9cc6', [0, 3, 1], [0, 0, 0], [1.05, 0.34, 0.9]], [ball(2.5, 14, 10), '#fffdf5', [0, 6.2, 2.4]], [ball(0.7, 7, 5), '#ffffff', [-0.9, 7.6, 4]]])
// bangkai kapal miring di pasir
const kapal = () => bake([
  ...[-4, -3, -2, -1, 0, 1, 2, 3].flatMap((k) => { const w = 7.4 - Math.max(0, k) ** 1.7 * 0.85; return k === -1 ? [[torus(w * 0.8, 0.5, 5, 10, PI), '#6b4630', [0, 6, k * 4.4], [0, 0, PI], [1, 1.1, 1]]] : [[rbox(w * 1.5, 3, 4.5, 0.6), '#7a4f36', [0, 2, k * 4.4]], [rbox(w * 2, 4.2, 4.5, 0.5), k % 2 ? '#96643f' : '#a8744a', [0, 5.2, k * 4.4]], [rbox(w * 2.1, 0.7, 4.6, 0.2), '#d9a45f', [0, 7.4, k * 4.4]]] }),
  [rbox(13, 5.4, 8, 0.6), '#a8744a', [0, 10, -15]], [rbox(14, 0.9, 9, 0.3), '#d9a45f', [0, 13, -15]],
  ...[-4, 0, 4].map((x) => [cyl(1.1, 1.1, 0.5, 10), '#2b4a6b', [x, 10, -10.9], [PI / 2, 0, 0]]),
  [cyl(0.6, 0.8, 22, 7), '#7a4f36', [0, 17, 2], [0.08, 0, 0.1]], [cyl(0.35, 0.35, 14, 6), '#7a4f36', [-1.1, 22, 2.8], [0, 0, PI / 2 + 0.1]], [rbox(9, 7.6, 0.3, 0.1), '#f3e6c8', [-0.9, 18, 2.8], [0.1, 0, 0.1]], [rbox(4, 3, 0.35, 0.1), '#e8506a', [0.6, 16.6, 2.95], [0.1, 0, 0.5]],
  [cyl(0.4, 0.6, 9, 6), '#7a4f36', [0, 9.5, 17], [1.1, 0, 0]],
  ...[[6.4, 4, 6], [-6.6, 5, -8], [5, 8, -4]].flatMap(([x, y, z]) => [[ball(1.7, 7, 5), '#ff7fae', [x, y, z]], [ball(1.2, 7, 5), '#ffb347', [x * 1.06, y + 1.5, z + 1.5]]]),
].map(([g, c, p, r = [0, 0, 0], s]) => [g, c, p, r, s]))

const buntal = (r) => ({ roll: 1, geo: bake([
  [ball(r, 16, 11), '#ff8f3a'], [ball(r * 0.97, 12, 8), '#fff3d9', [0, -r * 0.1, 0]],
  ...Array.from({ length: 30 }, (_, i) => { const y = 1 - ((i + 0.5) / 30) * 2, q = Math.sqrt(1 - y * y), a = i * 2.4, v = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); return [cone(r * 0.11, r * 0.36, 4), '#c9502a', [v.x * r * 1.08, v.y * r * 1.08, v.z * r * 1.08], [e.x, e.y, e.z]] }),
  ...both((s) => both((t) => [[ball(r * 0.27, 9, 7), WHITE, [s * r * 0.42, r * 0.36, t * r * 0.8]], [ball(r * 0.15, 7, 5), INK, [s * r * 0.44, r * 0.38, t * r * 1.0]]])),
  ...both((s) => [[cone(r * 0.42, r * 0.7, 4), '#ffd0a0', [s * r * 1.15, 0, 0], [0, 0, s * PI / 2], [1, 1, 0.3]]]),
]) })

export default {
  sky: ['#0b4fa8', '#1f9fdc', '#7fe6ee'], hemi: ['#d8f6ff', '#5fb0c8', 1.9], sun: ['#e6fbff', 2.1, [40, 100, 30]], fog: ['#4fc3e2', 90, 430],
  ground: ['#f3dfa6', '#e4cd92', '#7fd8c0'], hill: 20, base: 1, maxY: 99, water: null,
  road: { a: '#3d5f9a', b: '#365589', line: '#fff3d9', style: (g, w, h) => {
    // sisik ombak samar
    g.lineWidth = 5; g.strokeStyle = 'rgba(150,215,255,.26)'
    for (let y = 0; y <= 8; y++) for (let x = -1; x <= 8; x++) { g.beginPath(); g.arc(x * 64 + (y % 2) * 32 + 32, y * 64, 30, 0, PI); g.stroke() }
  } },
  kerb: ['#ff6fa5', '#fffdf5'], side: '#f7e8bb', slab: '#c98a7a',
  rail: ['#ff7fae', '#ffb347', '#fffdf5', '#4fe0cf'],
  railGeo: () => bake([[ball(0.62, 6, 4), '#ffffff', [0, 0.95, 0]], [cyl(0.3, 0.55, 1, 4), '#d8d8e2', [0, 0.3, 0]], [box(0.34, 0.3, 1), '#e8e8f0', [0, 0.8, 0]]]),
  cloud: '#57c4ea', amb: { n: 240, color: '#e6fbff', size: 26, vel: [0.5, 6, 0.4] },
  jet: ['#bff4ff', '#ffffff'], arrow: '#8ff0ff', hole: ['#2b4a7a', '#0b2550'], holeRim: '#ffb347', goo: ['#4f8f6a', '#bff4ff'],
  bumper: (r) => bake([...both((s) => [[ball(r, 12, 7), s < 0 ? '#ff6fa5' : '#ff9cc6', [0, r * (s < 0 ? 0.45 : 0.85), 0], [0, 0, 0], [1, 0.6, 1]]]), ...ring(8, (t) => [[ball(r * 0.24, 6, 5), WHITE, [Math.cos(t) * r * 0.86, r * 0.66, Math.sin(t) * r * 0.86]]]), [ball(r * 0.3, 8, 6), '#fff3b0', [0, r * 1.42, 0]]]),
  mover: buntal,
  props: () => [[cabang('#ff5f8f', '#ffc0d4'), 56, 2, 40, 1.1, 2.2, 2.6], [cabang('#ff8a3c', '#ffd9a0'), 46, 4, 40, 1, 2, 1.9], [kipas('#a45be0', '#6f35ad'), 56, 3.5, 40, 0.9, 2, 1.9], [rumput('#2fae7a', '#5fd08a'), 76, 2, 60, 0.8, 1.7, 1.6], [spons('#ffd04a', '#fff0a8'), 24, 4, 36, 0.9, 1.6, 1.9], [ikan('#ff8a2b', '#2f8bff'), 22, 7, 40, 0.8, 1.3, 1.9]],
  land: () => [[kapal(), 21, 1.25], [kerang(), 12, 1.5], [kerang(), 12, 1.1]],
}
