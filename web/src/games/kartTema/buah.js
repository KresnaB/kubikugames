// Kebun Buah: jalan daging semangka di antara buah-buah sebesar rumah
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring } from '../kartProps.js'

const DAUN = '#3fae4c', DAUN2 = '#6fd05a', COK = '#8a5a34', JER = '#ff9a2b'
/** n titik merata di permukaan bola: f(arah, i) */
const sebar = (n, f) => Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.4; return f([Math.cos(a) * r, y, Math.sin(a) * r], i) })
/** putaran yang mengarahkan sumbu y ke arah d */
const arah = (d) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize())); return [e.x, e.y, e.z] }
const daun = (p, r, s = 1) => [ball(1, 7, 5), DAUN2, p, r, [0.5 * s, 0.14 * s, 1.2 * s]]

const pohonJeruk = () => bake([[cyl(0.5, 0.75, 4, 7), COK, [0, 2, 0]], [ball(3, 8, 6), DAUN, [0, 6.2, 0], [0, 0, 0], [1.1, 0.95, 1.1]], [ball(2, 7, 5), DAUN2, [1, 8, 0.5]], ...sebar(9, ([x, y, z]) => [ball(0.68, 5, 4), JER, [x * 3.2, 6.2 + y * 2.6, z * 3.2]])])
const semangka = () => bake([...Array.from({ length: 16 }, (_, i) => [new THREE.SphereGeometry(4, 1, 8, (i * PI) / 8, PI / 8), i % 2 ? '#1f7a3f' : '#6fcf5a', [0, 3.5, 0], [0, 0, PI / 2], [1, 1.22, 1]]), [cyl(0.22, 0.32, 1.6, 6), COK, [-5.2, 3.9, 0], [0, 0, 0.9]]])
// potongan semangka berdiri di atas sisi datarnya
const irisan = (r, t) => new THREE.CylinderGeometry(r, r, t, 16, 1, false, -PI / 2, PI)
const potong = () => bake([[irisan(5.4, 1.5), '#2f8f4a', [0, 0.3, 0], [-PI / 2, 0, 0]], [irisan(4.9, 1.6), WHITE, [0, 0.3, 0], [-PI / 2, 0, 0]], [irisan(4.5, 1.7), '#ff5566', [0, 0.3, 0], [-PI / 2, 0, 0]],
  ...both((t) => [[-2.6, 2.4], [-0.9, 3.4], [0.9, 3.4], [2.6, 2.4], [-1.5, 1.6], [0, 2], [1.5, 1.6]].map(([x, y]) => [ball(0.26, 5, 4), INK, [x, y, t * 0.86], [0, 0, 0], [1, 1.5, 0.4]]))])
// bunga ringan
const bunga = () => bake([0, 1, 2, 3].flatMap((i) => { const x = Math.sin(i * 1.8) * 1.5, z = Math.cos(i * 1.8) * 1.5; return [[cone(0.12, 1.1, 3), DAUN, [x, 0.5, z]], [cyl(0.55, 0.3, 0.3, 6), ['#ff5fb0', WHITE, '#ff8a2b', '#ffe14d'][i], [x, 1.1, z]], [cyl(0.2, 0.2, 0.4, 5), '#fff3b0', [x, 1.14, z]]] }))
const mahkota = (y, k = 1) => [0, 1, 2].flatMap((l) => ring(7 - l * 2, (a) => [[cone(0.75 * k, (3.6 + l) * k, 4), l % 2 ? DAUN2 : DAUN, [Math.cos(a) * (1.5 - l * 0.5) * k, y + (1.2 + l * 0.9) * k, Math.sin(a) * (1.5 - l * 0.5) * k], [Math.sin(a) * (0.75 - l * 0.25), 0, -Math.cos(a) * (0.75 - l * 0.25)], [1, 1, 1]]]))
const nanas = () => bake([[ball(3, 12, 9), '#ffb52e', [0, 4, 0], [0, 0, 0], [1, 1.36, 1]], ...sebar(40, (d) => [cone(0.55, 0.7, 3), '#e58a1f', [d[0] * 3.05, 4 + d[1] * 4.15, d[2] * 3.05], arah([d[0], d[1] * 0.7, d[2]])]), ...mahkota(7.6)])
const durian = () => bake([[ball(3.4, 12, 9), '#a9b83a', [0, 3.5, 0], [0, 0, 0], [1, 1.15, 1]], ...sebar(60, (d) => [cone(0.74, 1.4, 3), '#c9d454', [d[0] * 3.75, 3.5 + d[1] * 4.3, d[2] * 3.75], arah(d)]), [cyl(0.35, 0.5, 2, 6), COK, [0, 8, 0]]])
const pisang = () => bake([...[-1.5, -0.5, 0.5, 1.5].flatMap((i) => { const x = i * 1.45, t = i * 0.16; return [[torus(4.2, 0.95, 6, 9, 2), i % 1.5 ? '#ffd02e' : '#ffe14d', [0, 5, x], [t, 0, -PI / 2 - 1]], [ball(0.7, 6, 5), COK, [3.5, 2.75, x - t * 2.2]], [cyl(0.4, 0.8, 1.8, 5), '#c9b030', [-3.7, 3.4, x * 0.8], [i * -0.3, 0, 0.45]]] }), [rbox(1.3, 1.3, 2.8, 0.5), '#b9a83a', [-4.1, 4.3, 0]]])
const jeruk = () => bake([[ball(3, 14, 10), JER, [0, 2.8, 0], [0, 0, 0], [1, 0.94, 1]], [cyl(0.25, 0.3, 0.9, 6), COK, [0, 5.9, 0]], daun([0.9, 6, 0.7], [0.2, 0.9, 0], 1.5)])
const keranjang = () => bake([[cyl(4, 3.2, 3.4, 14), '#d9a45a', [0, 1.7, 0]], ...[0.7, 1.8, 2.9].map((y) => [torus(3.35 + y * 0.23, 0.2, 4, 12), '#a9713a', [0, y, 0], [PI / 2, 0, 0]]), [torus(4, 0.4, 5, 14), '#a9713a', [0, 3.5, 0], [PI / 2, 0, 0]], [torus(3.9, 0.3, 4, 10, PI), '#a9713a', [0, 3.5, 0]],
  ...ring(6, (a, i) => [[ball(1.4, 7, 5), ['#e8384f', JER, '#8ed14a'][i % 3], [Math.cos(a) * 2.2, 4, Math.sin(a) * 2.2]]]), [ball(1.6, 9, 7), '#e8384f', [0, 5, 0]]])
// ---------- tengaran ----------
// kios jus di kaki nanas raksasa
const kiosNanas = () => bake([[cyl(13, 14, 1.6, 20), '#d9a45a', [0, 0.8, 0]], [ball(11, 18, 14), '#ffb52e', [0, 15, 0], [0, 0, 0], [1, 1.38, 1]], ...sebar(90, (d) => [cone(1.35, 1.8, 4), '#e58a1f', [d[0] * 11.1, 15 + d[1] * 15.3, d[2] * 11.1], arah([d[0], d[1] * 0.7, d[2]])]), ...mahkota(28.6, 3),
  // meja saji, atap belang, dan gelas jus raksasa
  [rbox(15, 5, 5, 0.6), '#b5622f', [0, 3.4, 13]], [rbox(16.4, 0.9, 6.4, 0.3), WHITE, [0, 6.2, 13.2]], ...both((s) => [[cyl(0.35, 0.35, 8, 6), WHITE, [s * 7.4, 9.6, 15.4]]]),
  ...Array.from({ length: 8 }, (_, i) => [box(2.1, 0.5, 8), i % 2 ? WHITE : '#e8384f', [-7.35 + i * 2.1, 14.2, 13], [0.28, 0, 0]]),
  ...[[-4.6, '#ff5566'], [0, JER], [4.6, '#8ed14a']].flatMap(([x, c]) => [[cyl(1.2, 0.85, 2.8, 10), c, [x, 8, 14.2]], [cyl(0.14, 0.14, 2.6, 5), WHITE, [x + 0.4, 10, 14.2], [0, 0, -0.25]]])])
// lebah: melayang rendah menyeberang jalan
const lebah = () => ({
  geo: bake([[ball(1.7, 12, 9), '#ffcf2e', [0, 2.3, -0.2], [0, 0, 0], [1, 0.95, 1.4]], ...[-1.3, -0.3, 0.7].map((z) => [torus(1.72 * Math.sqrt(1 - ((z + 0.2) / 2.5) ** 2) - 0.06, 0.24, 5, 16), INK, [0, 2.3, z]]), [cone(0.35, 1, 6), INK, [0, 2.2, -2.9], [-PI / 2, 0, 0]],
    ...both((s) => [[ball(0.42, 8, 6), WHITE, [s * 0.7, 2.75, 1.65]], [ball(0.24, 6, 5), INK, [s * 0.72, 2.78, 2]], [cyl(0.07, 0.07, 1.2, 4), INK, [s * 0.5, 4, 1.4], [0.4, 0, -s * 0.3]], [ball(0.2, 6, 5), INK, [s * 0.68, 4.6, 1.65]], [ball(1, 8, 6), '#dff6ff', [s * 1.7, 4, -0.5], [0.2, s * 0.5, s * 0.5], [1.4, 0.16, 0.8]], [ball(0.2, 6, 5), '#ff8aa0', [s * 1.2, 2.2, 1.5]]])]),
})

export default {
  sky: ['#1fa9ee', '#9be8f7', '#fff8d4'], hemi: ['#ffffff', '#b5dc78', 1.9], sun: ['#fff0c4', 2.4, [60, 90, 50]], fog: ['#d3f3ea', 180, 640],
  ground: ['#94d84a', '#7bc63d', '#d6ef70'], hill: 20, base: 0, maxY: 99, water: ['#5fd0ee', -3], goo: ['#c2255c', '#ffc6d6'],
  road: { a: '#e9636f', b: '#df5766', line: '#fff3e0', style: (g, w, h, rnd) => {
    g.fillStyle = '#df5766'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64)
    g.fillStyle = '#ffb3b0'; for (let i = 0; i < 130; i++) { g.globalAlpha = 0.3 * rnd(); g.fillRect(rnd() * w, rnd() * h, 14, 5) }
    g.globalAlpha = 0.85; g.fillStyle = '#8e2b3c'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(40 + ((i * 167) % 432), 12 + i * 19, 5, 9, (rnd() - 0.5) * 0.9, 0, 7); g.fill() } // biji
    g.globalAlpha = 1
  } },
  kerb: ['#2f8f4a', '#e9ffd2'], side: '#d9f5b0', slab: '#2f8f4a', rail: ['#8fd45a', '#4fae4c', '#d6f29a'], cloud: '#ffffff', amb: { n: 80, color: '#fff3b0', size: 16, vel: [1.5, 0.6, 1] },
  railGeo: () => bake([[new THREE.CylinderGeometry(0.62, 0.62, 1, 7, 1, true), '#ffffff', [0, 1, 0], [PI / 2, 0, 0]], [new THREE.CylinderGeometry(0.74, 0.74, 0.16, 7, 1, true), '#d8d8e2', [0, 1, 0.42], [PI / 2, 0, 0]], [box(0.4, 1.1, 0.2), '#d8d8e2', [0, 0.35, 0]]]),
  hole: ['#8a4a2a', '#2a120a'], holeRim: '#ffd9a0', jet: ['#ffb52e', '#fff6c9'], arrow: WHITE,
  // setengah jeruk kenyal
  bumper: (r) => bake([[new THREE.SphereGeometry(r, 16, 8, 0, PI * 2, PI / 2, PI / 2), JER, [0, r, 0]], [cyl(r, r * 0.98, r * 0.3, 16), JER, [0, r * 1.12, 0]], [cyl(r * 0.92, r * 0.92, 0.12, 16), WHITE, [0, r * 1.3, 0]], ...ring(8, (a) => [[new THREE.CylinderGeometry(r * 0.76, r * 0.76, 0.14, 3, 1, false, -0.32, 0.64), '#ffc04d', [Math.sin(a) * r * 0.07, r * 1.36, Math.cos(a) * r * 0.07], [0, a, 0]]])]),
  mover: () => lebah(),
  props: () => [[pohonJeruk(), 66, 4, 70, 0.8, 1.4, 3], [semangka(), 22, 3, 40, 0.8, 2.2, 5.2], [nanas(), 24, 3, 40, 0.9, 2, 4], [jeruk(), 30, 3, 44, 0.7, 2.2, 3.2], [durian(), 15, 3, 40, 0.8, 2, 4.8], [pisang(), 17, 3, 36, 0.8, 1.7, 5], [potong(), 22, 2.5, 26, 0.8, 1.5, 5], [keranjang(), 15, 2.5, 24, 0.8, 1.3, 4.6], [bunga(), 60, 1.5, 24, 0.9, 1.5, 1.5]],
  land: () => [[kiosNanas(), 16, 1.25], [semangka(), 5.6, 4.4], [durian(), 5, 4], [jeruk(), 3.2, 5.5]],
}
