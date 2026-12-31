// Tema Danau Tiga Warna: puncak gunung, danau toska dan dua kawah berwarna, dermaga kayu, balon udara
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { both, ring, rock, balon, PI, INK, WHITE } from '../kartProps.js'

const TOSKA = '#22cdbb', PLANK = '#b88a63'

/** pinus gunung ramping yang condong ditiup angin */
const pinus = (a, b) => bake([[cyl(0.32, 0.55, 4, 6), '#7a5138', [0, 2, 0]], ...[0, 1, 2, 3].map((i) => [cone(2.7 - i * 0.55, 3.2, 7), i % 2 ? b : a, [i * i * 0.07, 3.9 + i * 2, 0], [0, i, -0.05 * i]])])
/** dermaga kecil dengan perahu dayung tertambat; alasnya di muka air */
const dermaga = () => bake([
  ...[0, 1, 2, 3, 4, 5].map((i) => [rbox(4, 0.4, 1.75, 0.08), i % 2 ? PLANK : '#cda077', [0, 1.5, -5 + i * 1.9]]), ...both((s) => [-5, 0, 4.6].map((z) => [cyl(0.3, 0.34, 4.4, 6), '#8a6248', [s * 2.1, 0.8, z]])),
  ...both((s) => [[ball(0.42, 7, 5), WHITE, [s * 2.1, 3.1, 4.6]]]),
  [rbox(2.4, 1.1, 6, 0.5), '#ff7a59', [4.6, 0.4, 0.6]], [rbox(1.9, 0.3, 5.2, 0.1), '#fff3d9', [4.6, 0.95, 0.6]], [rbox(2, 0.25, 0.8, 0.08), '#8a6248', [4.6, 1.2, 0.2]], [cyl(0.09, 0.09, 5, 5), WHITE, [4.6, 1.5, 1.6], [0, 0.3, 1.45]],
])
/** gundukan belerang kuning beruap */
const belerang = () => bake([[rock(2), '#cfc7b4', [0, 0.8, 0], [0.3, 0.4, 0]], [rock(1.2), '#e7dfca', [2, 0.5, 0.8], [1, 0.2, 0]], ...ring(6, (a, i) => [[new THREE.ConeGeometry(0.5, 2 + (i % 3) * 0.7, 5), i % 2 ? '#ffe14d' : '#f5c92e', [Math.cos(a) * 1.3, 1.8, Math.sin(a) * 1.3], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]]]), [ball(0.7, 7, 5), WHITE, [0.2, 4.2, 0]], [ball(1, 7, 5), WHITE, [0.7, 5.6, 0.2]]])
/** rumpun edelweis */
const edelweis = () => bake([[ball(1.3, 8, 5), '#9fbfa0', [0, 0.3, 0], [0, 0, 0], [1.2, 0.6, 1]], ...ring(6, (a, i) => { const x = Math.cos(a) * (0.6 + (i % 2) * 0.5), z = Math.sin(a) * (0.6 + (i % 2) * 0.5), y = 1.2 + (i % 3) * 0.35; return [[cyl(0.07, 0.07, 1.2, 4), '#7da183', [x, y - 0.5, z]], [cyl(0.55, 0.2, 0.25, 6), WHITE, [x, y, z]], [ball(0.22, 6, 4), '#ffd23d', [x, y + 0.16, z]]] })])
/** kawah berisi danau berwarna yang tumpah jadi air terjun di sisi depan */
const kawah = (c, c2) => bake([
  [new THREE.CylinderGeometry(17, 30, 17, 16, 1, true), '#cdbfa4', [0, 8.5, 0]], [new THREE.CylinderGeometry(17, 14, 3, 16, 1, true), '#e9e0cc', [0, 15.6, 0], [0, 0, 0], [0.999, -1, 0.999]],
  [torus(16.6, 1.5, 6, 18), '#efe7d4', [0, 17, 0], [PI / 2, 0, 0]], [cyl(16, 16, 0.6, 20), c, [0, 16.4, 0]], [cyl(8, 8, 0.2, 16), c2, [2, 16.8, -1]],
  ...ring(9, (a, i) => Math.abs(a - PI / 2) < 0.4 ? [] : [[rock(2 + (i % 3)), i % 2 ? '#b8a98d' : '#d9ccb2', [Math.cos(a) * 17, 17.4, Math.sin(a) * 17], [i, a, 0]]]),
  [rbox(13, 1.4, 5, 0.5), c, [0, 17.2, 16]], [rbox(12.6, 21.4, 1.2, 0.5), c, [0, 8.6, 24.4], [-0.65, 0, 0]], ...[-4.4, -1.4, 1.5, 4.6].map((x) => [rbox(0.8, 20.6, 1.4, 0.3), c2, [x, 8.7, 24.5], [-0.65, 0, 0]]),
  [cyl(8, 9, 0.8, 16), c, [0, 0.9, 32]], ...[-5, -1.5, 2, 5].map((x, i) => [ball(1.5 + (i % 2) * 0.6, 7, 5), WHITE, [x, 1.6, 30.6]]),
])
/** puncak berbatu di cakrawala */
const puncak = () => bake([[0, 0, 44, 66], [42, 10, 32, 44], [-40, 12, 34, 50]].flatMap(([x, z, r, h], i) => [[cone(r, h, 6), '#8f9fc4', [x, h / 2 - 4, z], [0, i, 0]], [cone(r * 0.4, h * 0.4, 6), '#fff6e6', [x, h * 0.8 - 3.8, z], [0, i, 0]]]))

export default {
  sky: ['#2f7fe0', '#93d3f7', '#fff0dc'], hemi: ['#ffffff', '#b7d3a4', 1.9], sun: ['#fff0cf', 2.4, [60, 80, -50]], fog: ['#d3ecf5', 170, 640],
  ground: ['#93bd74', '#7dab66', '#e6dcc4'], hill: 40, base: -13, maxY: 99, water: [TOSKA, -1.5],
  road: {
    a: '#a98a80', b: '#9c7d74', line: '#fff6e0',
    // papan dermaga: bilah melintang selang-seling dengan celah gelap dan paku
    style: (g, w, h, rnd) => {
      for (let i = 0; i < 12; i++) {
        const y = (i * h) / 12, t = h / 12
        g.fillStyle = ['#a98a80', '#9c7d74', '#b3958a'][i % 3]; g.fillRect(0, y, w, t)
        g.fillStyle = 'rgba(60,30,35,.5)'; g.fillRect(0, y, w, 3); g.fillRect(((i * 197) % 5) * 100 + 40, y, 3, t)
        g.fillStyle = 'rgba(255,240,220,.14)'; for (let k = 0; k < 5; k++) g.fillRect(rnd() * w, y + 8 + rnd() * (t - 14), 40 + rnd() * 90, 2)
      }
    },
  },
  kerb: ['#ff7a59', '#fffdf5'], side: '#e4d9bd', slab: '#8a6248', goo: ['#c9b23a', '#9ff0e4'],
  hole: ['#6e4a3a', '#149a8d'], holeRim: '#ff7a59', jet: ['#fff2a0', '#fffdf0'], arrow: WHITE,
  rail: ['#ffffff', '#ffb08f', '#ffffff', '#a5e8dd'], cloud: '#ffffff', amb: null,
  // tonggak dermaga dan tali
  railGeo: () => bake([[cyl(0.34, 0.38, 1.7, 7), '#ffffff', [0, 0.7, 0]], [cyl(0.42, 0.42, 0.2, 7), '#d8d8e2', [0, 1.55, 0]], [cyl(0.13, 0.13, 1, 5), '#f0e4d0', [0, 1.15, 0], [PI / 2, 0, 0]], [cyl(0.13, 0.13, 1, 5), '#f0e4d0', [0, 0.55, 0], [PI / 2, 0, 0]]]),
  // anak bebek raksasa berpelampung
  mover: () => ({ geo: bake([
    [rbox(3.4, 2.6, 4, 1.1), '#ffd84a', [0, 2, -0.2]], [ball(1.45, 12, 9), '#ffe06a', [0, 4.2, 0.9]], [rbox(1.5, 0.5, 1.1, 0.2), '#ff8a2b', [0, 3.9, 2.5]], [cone(0.8, 1.6, 6), '#ffd84a', [0, 2.9, -2.4], [-0.9, 0, 0]],
    [torus(2, 0.55, 7, 16), '#ff5a5f', [0, 1.7, -0.1], [PI / 2, 0, 0], [1, 1.1, 1]], ...ring(4, (a) => [[box(0.9, 1.2, 1.2), WHITE, [Math.cos(a + 0.8) * 2.05, 1.7, Math.sin(a + 0.8) * 2.2 - 0.1], [0, -a - 0.8, 0]]]),
    ...both((s) => [[ball(0.24, 7, 6), INK, [s * 0.65, 4.6, 2.12]], [rbox(0.5, 1.4, 2.2, 0.24), '#f5c22e', [s * 1.8, 2.7, -0.3], [0, 0, s * 0.3]], [rbox(0.9, 0.3, 1.3, 0.12), '#ff8a2b', [s * 0.8, 0.2, 0.4]]]),
    [cone(0.3, 0.9, 5), '#ffd84a', [0, 5.8, 0.7], [-0.4, 0, 0]],
  ]) }),
  props: () => [[pinus('#2f8a6b', '#43a680'), 130, 3, 90, 0.9, 1.8, 2.4], [pinus('#4aa06a', '#6bbd7c'), 60, 3, 70, 0.8, 1.5, 2.4], [edelweis(), 90, 1.5, 24, 0.9, 1.5, 1.5], [belerang(), 44, 2.5, 40, 0.8, 1.5, 2.6], [dermaga(), 26, 8, 110, 1.1, 1.6, 6, 'air'], [balon('#ff7a59', '#fff3d9'), 9, 14, 100, 1, 1.7, 7, 'air'], [balon('#7b6cf0', '#ffd23d'), 8, 14, 100, 1, 1.7, 7, 'air']],
  land: () => [[kawah('#a5314f', '#d9566d'), 41, 1.25], [kawah('#7ac943', '#c5ee6a'), 41, 1.05], [puncak(), 44, 1.2, 0, 'jauh'], [puncak(), 44, 1, 0, 'jauh']],
}
