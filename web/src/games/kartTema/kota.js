// Tema "Kota Layang": simpang susun di tengah kota siang hari
import * as THREE from 'three'
import { both, INK, WHITE, PI } from '../kartProps.js'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'

const KACA = '#9fe3ff'
const putar = (g) => g.rotateY(PI / 2) // model hadap +z -> memanjang di sumbu x (sejajar jalan)
const roda = (x, zs, r = 0.75) => both((s) => zs.flatMap((z) => [[cyl(r, r, 0.4, 9), INK, [s * x, r, z], [0, 0, PI / 2]], [cyl(r * 0.45, r * 0.45, 0.44, 6), '#dfe5ee', [s * x, r, z], [0, 0, PI / 2]]]))

// ---------- kendaraan ----------
const angkot = (c, strip) => bake([
  [rbox(2.9, 1.5, 5.4, 0.45), c, [0, 1.5, 0]], [rbox(2.7, 1.5, 4.3, 0.45), c, [0, 2.8, -0.45]], [rbox(2.96, 0.4, 5.46, 0.12), strip, [0, 1.75, 0]],
  [rbox(2.2, 0.95, 0.2, 0.08), KACA, [0, 2.85, 1.68], [-0.12, 0, 0]], [rbox(2.1, 0.8, 0.2, 0.08), KACA, [0, 2.9, -2.58]],
  ...both((s) => [[rbox(0.16, 0.9, 1.5, 0.06), KACA, [s * 1.33, 2.9, 0.4]], [rbox(0.16, 0.9, 1.4, 0.06), KACA, [s * 1.33, 2.9, -1.4]], [ball(0.32, 8, 6), '#fff3b0', [s * 0.95, 1.6, 2.65]], [ball(0.13, 6, 5), INK, [s * 0.95, 1.6, 2.95]], [rbox(0.5, 0.35, 0.16, 0.06), '#ff3b4e', [s * 1, 1.5, -2.7]]]),
  [rbox(1.2, 0.2, 0.2, 0.08), INK, [0, 1.15, 2.7]], [rbox(1.7, 0.6, 0.5, 0.15), WHITE, [0, 3.8, 0.9]], [rbox(2.2, 0.16, 2, 0.06), '#8d95a8', [0, 3.62, -1]],
  ...roda(1.35, [1.6, -1.6]),
])
const bus = (c) => putar(bake([
  [rbox(3.6, 3.9, 13, 0.6), c, [0, 2.9, 0]], [rbox(3.7, 0.5, 13.06, 0.1), WHITE, [0, 1.7, 0]], [rbox(2.9, 1.7, 0.2, 0.08), KACA, [0, 3.4, 6.46]], [rbox(2.4, 0.5, 0.3, 0.1), '#ffd23d', [0, 4.6, 6.4]],
  ...both((s) => [...[-4.4, -2.2, 0, 2.2, 4.4].map((z) => [box(0.12, 1.4, 1.8), KACA, [s * 1.8, 3.5, z]]), [ball(0.34, 8, 6), '#fff3b0', [s * 1.2, 1.7, 6.5]]]),
  [rbox(2.4, 0.5, 4, 0.2), '#dfe5ee', [0, 5, -1.5]], ...roda(1.7, [4.2, -3.8], 0.9),
]))

// ---------- hiasan ----------
const gedungKaca = (c, k, h, w = 9) => {
  const p = [[rbox(w, h, w, 0.5), c, [0, h / 2, 0]], [box(w + 3, 2.6, w + 3), WHITE, [0, 1.2, 0]], [box(w - 2.4, 2, w - 2.4), WHITE, [0, h + 0.8, 0]], [cyl(0.12, 0.12, 5, 5), '#8d95a8', [1.6, h + 4, 1]], [ball(0.4, 6, 5), '#ff3b4e', [1.6, h + 6.5, 1]]]
  for (let y = 4.6; y < h - 1.2; y += 3) p.push([box(w + 0.16, 1.9, w - 1.4), k, [0, y, 0]], [box(w - 1.4, 1.9, w + 0.16), k, [0, y, 0]])
  for (const o of [-w / 4, w / 4]) p.push([box(0.3, h - 5, w + 0.3), c, [o, h / 2 + 1, 0]], [box(w + 0.3, h - 5, 0.3), c, [0, h / 2 + 1, o]])
  return bake(p)
}
const pohonPot = () => bake([[box(3.2, 1.3, 3.2), WHITE, [0, 0.6, 0]], [box(2.6, 0.3, 2.6), '#7b4a2a', [0, 1.25, 0]], [cyl(0.28, 0.36, 3.4, 6), '#8a5a34', [0, 2.8, 0]], [rbox(3.7, 3.3, 3.7, 0.9), '#35b56a', [0, 5.5, 0]], [rbox(2.4, 2, 2.4, 0.6), '#6fdc7f', [0.5, 7.4, 0.2], [0, 0.5, 0]]])
const halte = () => bake([
  [rbox(9, 0.5, 3.6, 0.1), '#eef1f6', [0, 0.35, 0]], [box(8, 2.7, 0.14), KACA, [0, 2.4, -1.4]], [rbox(9.4, 0.4, 4.2, 0.15), '#ff5a5f', [0, 4.3, 0]], [rbox(9.5, 0.2, 4.3, 0.08), WHITE, [0, 4.05, 0]],
  ...both((s) => [[cyl(0.14, 0.14, 3.8, 6), '#5d6680', [s * 4, 2.3, -1.4]], [cyl(0.14, 0.14, 3.8, 6), '#5d6680', [s * 4, 2.3, 1.4]]]), [rbox(5, 0.3, 1, 0.1), '#ffc928', [-0.8, 1.35, -0.7]], ...[-2.6, 1].map((x) => [box(0.2, 0.8, 0.8), '#5d6680', [x, 0.9, -0.7]]), [rbox(1.4, 2.4, 0.3, 0.1), '#2f8bff', [3, 2, -0.9]],
  [cyl(0.12, 0.12, 5.6, 6), '#5d6680', [5.4, 2.8, 1]], [cyl(1, 1, 0.24, 16), '#2f8bff', [5.4, 5.6, 1], [PI / 2, 0, 0]], [rbox(1, 0.7, 0.34, 0.1), WHITE, [5.4, 5.65, 1]],
])
const lampuLalin = () => bake([
  [cyl(0.5, 0.6, 0.6, 8), '#ffc928', [0, 0.3, 0]], [cyl(0.2, 0.26, 7.6, 7), '#4a5270', [0, 3.8, 0]], [box(3.2, 0.26, 0.26), '#4a5270', [1.5, 7.3, 0]],
  ...[[0, 5.2], [3, 6.9]].flatMap(([x, y]) => [[rbox(1.4, 3.6, 1, 0.3), '#2b3048', [x, y, 0.2]], ...['#ff3b4e', '#ffd23d', '#3dff8a'].flatMap((c, i) => [[ball(0.44, 7, 5), c, [x, y + 1.1 - i * 1.1, 0.68], [0, 0, 0], [1, 1, 0.5]], [box(1, 0.12, 0.5), '#2b3048', [x, y + 1.6 - i * 1.1, 0.9]]])]),
])
const proyek = () => bake([
  ...both((s) => [[box(0.3, 2, 0.3), WHITE, [s * 2, 1, 0]], [box(0.3, 0.2, 1.6), WHITE, [s * 2, 0.1, 0]], [ball(0.34, 7, 6), '#ffc928', [s * 2, 2.3, 0]]]), ...[0, 1, 2, 3, 4].flatMap((i) => [0.8, 1.6].map((y) => [box(1, 0.6, 0.2), (i + (y > 1)) % 2 ? WHITE : '#ff7a1f', [-2 + i, y, 0.1]])),
  ...[[-3.7, 1], [3.6, 1.2]].flatMap(([x, z]) => [[box(1.4, 0.16, 1.4), '#ff7a1f', [x, 0.1, z]], [cone(0.6, 1.9, 9), '#ff7a1f', [x, 1.1, z]], [cyl(0.32, 0.42, 0.4, 9), WHITE, [x, 1.1, z]]]),
  [cone(1.9, 1.5, 7), '#b98a5a', [0.6, 0.5, -2.4]], [cone(1.3, 1, 7), '#a3764a', [-1.4, 0.4, -2.2]],
])
const papanIklan = (a, b) => bake([
  ...both((s) => [[cyl(0.3, 0.36, 7, 6), '#5d6680', [s * 3.4, 3.5, 0]]]), [rbox(12, 6, 0.7, 0.2), WHITE, [0, 9, 0]], [box(11.2, 5.2, 0.2), a, [0, 9, 0.32]], [box(11.2, 5.2, 0.2), a, [0, 9, -0.32]],
  [rbox(2.8, 2.8, 0.7, 0.5), b, [-3, 9, 0.5], [0, 0, 0.2]], ...[[-0.6, 0.6], [0.6, -0.6], [0, 0]].map(([x, y]) => [cyl(0.24, 0.24, 0.2, 8), INK, [-3 + x, 9 + y, 0.9], [PI / 2, 0, 0]]), [rbox(5, 1, 0.3, 0.2), WHITE, [2, 10, 0.45]], [rbox(3.6, 0.8, 0.3, 0.2), b, [1.3, 8.3, 0.45]],
])

// ---------- tengaran ----------
/** Menara Layang: tumpukan kubus kaca berpilin dengan cincin melayang */
const menara = () => bake([
  [rbox(26, 3, 26, 0.8), WHITE, [0, 1.4, 0]], ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => { const w = 15 - i * 1.3, y = 7 + i * 8.4, r = [0, i * 0.26, 0]; return [[rbox(w, 7.8, w, 0.7), i % 2 ? '#2f9fe8' : '#5fd0f5', [0, y, 0], r], [rbox(w + 0.9, 0.7, w + 0.9, 0.2), WHITE, [0, y + 4.1, 0], r], ...[-0.25, 0.25].flatMap((k) => [[box(0.4, 7.4, w + 0.3), WHITE, [Math.cos(r[1]) * k * w, y, -Math.sin(r[1]) * k * w], r], [box(w + 0.3, 7.4, 0.4), WHITE, [Math.sin(r[1]) * k * w, y, Math.cos(r[1]) * k * w], r]])] }),
  [torus(12, 1.1, 8, 32), '#ffc928', [0, 47, 0], [PI / 2 - 0.16, 0, 0]], ...[0, 1, 2, 3].map((i) => [box(12, 0.4, 0.4), WHITE, [Math.cos((i * PI) / 2) * 6, 47, Math.sin((i * PI) / 2) * 6], [0, (i * PI) / 2, 0]]), [cone(2.4, 9, 8), '#ff5a5f', [0, 70, 0]], [ball(1, 8, 6), '#ffd23d', [0, 75, 0]],
])
const derek = () => {
  const p = [[rbox(7, 2, 7, 0.4), '#aeb6c4', [0, 0.8, 0]], [box(34, 1.4, 1.4), '#ffc928', [8, 42, 0]], [box(34, 0.5, 0.5), '#ff8a2b', [8, 44, 0]], [rbox(4, 4, 3, 0.4), '#8d95a8', [-8, 41, 0]], [rbox(3.4, 3.4, 3.4, 0.5), WHITE, [1.6, 39.6, 2]], [box(2.6, 1.6, 0.2), KACA, [1.6, 40, 3.7]], [cyl(0.14, 0.14, 16, 4), INK, [20, 33.4, 0]], [rbox(7, 1.2, 2, 0.2), '#ff5a5f', [20, 25, 0]], [cone(1.8, 6, 4), '#ffc928', [0, 46.4, 0]]]
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) p.push([box(0.5, 42, 0.5), '#ffc928', [x, 21, z]])
  for (let i = 0; i < 12; i++) p.push([box(0.3, 4.4, 0.3), '#ff8a2b', [0, 4 + i * 3.2, i % 2 ? 1.5 : -1.5], [0, 0, i % 4 < 2 ? 0.75 : -0.75]], [box(0.3, 4.4, 0.3), '#ff8a2b', [i % 2 ? 1.5 : -1.5, 4 + i * 3.2, 0], [i % 4 < 2 ? 0.75 : -0.75, 0, 0]])
  return bake(p)
}

export default {
  sky: ['#2a8ff0', '#8fd4ff', '#f2fbff'], hemi: ['#ffffff', '#b9c6d8', 1.9], sun: ['#fff3d6', 2.4, [60, 90, 40]], fog: ['#d3ecfb', 190, 640],
  ground: ['#a6d977', '#d3d9e2', '#c3cbd8'], hill: 6, base: 0, maxY: 4, water: null, goo: ['#8a5a34', '#cfe9ff'],
  road: { a: '#565d78', b: '#4d546e', line: '#ffffff', style: (g, w, h, rnd) => {
    for (let i = 0; i < 420; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.09)'; g.fillRect(rnd() * w, rnd() * h, 5, 5) }
    g.fillStyle = 'rgba(20,24,45,.07)'; for (const [x, y, a, b] of [[60, 60, 90, 130], [330, 300, 110, 90]]) { g.beginPath(); g.roundRect(x, y, a, b, 8); g.fill() } // tambalan aspal
    g.fillStyle = 'rgba(255,214,61,.85)'; for (const x of [130, 376]) for (const y of [0, 128, 256, 384]) g.fillRect(x, y + 20, 6, 60)
  } },
  kerb: ['#ffc928', '#3a4060'], side: '#e3e8f0', slab: '#a9b3c6', rail: ['#f4f7fb', '#f4f7fb', '#ff7a1f'], cloud: '#ffffff', amb: null,
  railGeo: () => bake([[box(1.1, 0.7, 0.98), '#dfe4ee', [0, 0.25, 0]], [box(0.6, 1.4, 0.98), '#ffffff', [0, 0.8, 0]]]),
  hole: ['#a9713f', '#3a2415'], holeRim: '#ff7a1f', arrow: '#ffd23d',
  mover: () => ({ geo: angkot('#19a86b', '#ffd23d') }),
  props: () => [
    [pohonPot(), 74, 1.5, 34, 0.9, 1.2, 1.9], [lampuLalin(), 26, 1, 4, 0.95, 1.15, 1.4], [halte(), 16, 1.5, 7, 0.95, 1.1, 5], [proyek(), 26, 1, 7, 0.9, 1.2, 3.4],
    [bus('#ff5a5f'), 15, 2, 7, 0.95, 1.1, 7], [putar(angkot('#2f8bff', WHITE)), 9, 1.5, 9, 0.95, 1.1, 3], [papanIklan('#ff8fc2', '#ffd23d'), 14, 4, 14, 0.9, 1.2, 6],
    [gedungKaca('#f4f7fb', '#4fb8ee', 26), 32, 10, 75, 0.9, 1.7, 7.5], [gedungKaca('#ffd9a8', '#3f9fd8', 18, 11), 26, 9, 65, 0.9, 1.5, 8.5], [gedungKaca('#8fb4e8', '#d5f4ff', 34, 8), 22, 16, 85, 0.9, 1.6, 7],
  ],
  land: () => [[menara(), 14, 1.2], [derek(), 7, 1]],
}
