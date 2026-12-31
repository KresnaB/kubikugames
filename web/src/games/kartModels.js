// Model 3D prosedural: semua dirakit dari kubus membulat & bentuk dasar, warna disimpan di verteks
// sehingga satu model = satu draw call.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COLORS } from './kartChars.js'

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color()

/** Gabungkan bagian [geometri, warna, posisi, rotasi?, skala?] menjadi satu geometri berwarna */
export function bake(parts) {
  const out = parts.map(([geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    const sc = typeof s === 'number' ? [s, s, s] : s
    g.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...sc)))
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    C.set(color)
    for (let i = 0; i < n; i++) C.toArray(col, i * 3)
    const res = new THREE.BufferGeometry()
    res.setAttribute('position', g.attributes.position)
    res.setAttribute('normal', g.attributes.normal)
    res.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return res
  })
  return mergeGeometries(out)
}

export const rbox = (w, h, d, r = 0.12, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
export const ball = (r, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b)
export const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n)
export const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n)
export const torus = (r, t, a = 6, b = 14, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc)

const INK = '#1b1430', WHITE = '#fffdf5'
const PI = Math.PI
const both = (f) => [...f(-1), ...f(1)]

const eyes = (x, y, z, r, iris = INK) => both((s) => [
  [ball(r, 12, 10), WHITE, [s * x, y, z], [0, 0, 0], [1, 1.15, 0.45]],
  [ball(r * 0.62), iris, [s * x * 0.94, y, z + r * 0.36], [0, 0, 0], [1, 1.15, 0.4]],
  [ball(r * 0.34), INK, [s * x * 0.94, y, z + r * 0.52], [0, 0, 0], [1, 1.2, 0.5]],
  [ball(r * 0.18, 6, 5), WHITE, [s * x * 0.94 + r * 0.2, y + r * 0.3, z + r * 0.68]],
])
const head = (c, w = 1.3, h = 1.12, d = 1.14) => [rbox(w, h, d, 0.3, 2), c, [0, 0, 0]]
const limbs = (c, hand = c) => both((s) => [
  [rbox(0.24, 0.24, 0.66, 0.1), c, [s * 0.5, -0.86, 0.36], [0.25, -s * 0.35, 0]],
  [ball(0.17), hand, [s * 0.36, -0.78, 0.68]],
])
const torso = (c, belly, w = 0.92) => [
  [rbox(w, 0.86, 0.7, 0.24), c, [0, -0.92, -0.02]],
  [rbox(w * 0.66, 0.6, 0.12, 0.06), belly, [0, -0.95, 0.33]],
]

// titik (0,0,0) = pusat kepala; +z = depan. Kamera melihat dari belakang, jadi ciri khas juga ada di punggung.
const HEADS = [
  // Kubi: maskot dadu, atas biru muda, sisi kuning, mata dadu di belakang
  () => [
    head('#fbfaff', 1.34, 1.24, 1.24),
    [rbox(1.18, 0.12, 1.06, 0.06), '#3fd6f2', [0, 0.6, 0]],
    ...both((s) => [[rbox(0.12, 1.02, 1.04, 0.06), '#ffd83d', [s * 0.65, 0, 0]], [cyl(0.12, 0.12, 0.04), INK, [s * 0.72, 0.24, 0.24], [0, 0, PI / 2]], [cyl(0.12, 0.12, 0.04), INK, [s * 0.72, -0.24, -0.24], [0, 0, PI / 2]]]),
    ...[[-0.32, 0.28], [0.32, 0.28], [0, 0], [-0.32, -0.28], [0.32, -0.28]].map(([x, y]) => [cyl(0.12, 0.12, 0.05), INK, [x, y, -0.62], [PI / 2, 0, 0]]),
    ...eyes(0.27, 0.06, 0.6, 0.18), [torus(0.17, 0.045, 5, 10, PI), '#ff5fa2', [0, -0.2, 0.63], [0, 0, PI]],
    ...both((s) => [[ball(0.1), '#ff9cc6', [s * 0.46, -0.16, 0.6], [0, 0, 0], [1, 0.7, 0.3]]]),
    ...torso('#8b5cf6', '#c4b5fd'), ...limbs('#8b5cf6', '#fbfaff'),
  ],
  // Oren: kucing oranye bergaris, ekor melengkung
  () => [
    head('#ff9a3c'),
    ...both((s) => [[cone(0.3, 0.52, 4), '#ff9a3c', [s * 0.42, 0.72, -0.05], [0, PI / 4, -s * 0.16]], [cone(0.17, 0.34, 4), '#ffc2b0', [s * 0.42, 0.68, 0.06], [0, PI / 4, -s * 0.16]]]),
    ...[-0.3, 0, 0.3].map((x) => [rbox(0.13, 0.5, 0.1, 0.04), '#d9651a', [x, 0.32, -0.56]]),
    ...both((s) => [[rbox(0.08, 0.1, 0.44, 0.03), '#d9651a', [s * 0.64, 0.12, -0.1]], [rbox(0.08, 0.1, 0.36, 0.03), '#d9651a', [s * 0.64, -0.12, -0.12]]]),
    [rbox(0.6, 0.34, 0.2, 0.12), '#fff1dc', [0, -0.26, 0.54]], [ball(0.08), '#ff6f91', [0, -0.14, 0.66]],
    ...eyes(0.31, 0.1, 0.55, 0.17, '#3fae5a'),
    ...torso('#ff9a3c', '#fff1dc'), ...limbs('#ff9a3c', '#fff1dc'),
    [torus(0.42, 0.11, 6, 10, PI * 1.1), '#d9651a', [0, -0.62, -0.72], [0, PI / 2, 0.5]],
  ],
  // Komo: komodo, moncong panjang, sirip punggung
  () => [
    head('#5fa845', 1.24, 0.98, 1.1),
    [rbox(0.92, 0.5, 0.78, 0.18), '#76c057', [0, -0.16, 0.72]], [rbox(0.94, 0.12, 0.74, 0.05), '#f3e6b5', [0, -0.38, 0.7]],
    ...both((s) => [[ball(0.05), INK, [s * 0.2, 0.02, 1.1]]]),
    [rbox(0.1, 0.04, 0.4, 0.02), '#ff4d6d', [0, -0.3, 1.2]],
    ...[0, 1, 2, 3].map((i) => [cone(0.17 - i * 0.015, 0.42 - i * 0.04, 4), '#ffb52e', [0, 0.56 - i * 0.26, -0.2 - i * 0.2], [-0.5 - i * 0.3, PI / 4, 0]]),
    ...both((s) => [[ball(0.24), '#5fa845', [s * 0.38, 0.42, 0.28]]]), ...eyes(0.38, 0.46, 0.42, 0.18, '#ffb52e'),
    ...torso('#5fa845', '#f3e6b5', 1.08), ...limbs('#5fa845', '#76c057'),
    [cone(0.3, 1.2, 6), '#4c8e36', [0, -1.0, -0.86], [-1.9, 0, 0]],
  ],
  // Cila: kancil, kuping tegak, totol putih
  () => [
    head('#b8743f', 1.14, 1.08, 1.02),
    ...both((s) => [[rbox(0.26, 0.66, 0.16, 0.08), '#b8743f', [s * 0.44, 0.76, -0.08], [0, 0, -s * 0.38]], [rbox(0.14, 0.46, 0.08, 0.04), '#ffd0b5', [s * 0.45, 0.76, 0.02], [0, 0, -s * 0.38]]]),
    ...both((s) => [[cone(0.07, 0.3, 6), '#5b3216', [s * 0.16, 0.66, 0.1]]]),
    [rbox(0.5, 0.42, 0.42, 0.14), '#f3dcc0', [0, -0.24, 0.6]], [ball(0.1), INK, [0, -0.12, 0.8]],
    ...[[-0.3, 0.2], [0.25, 0.3], [0, -0.05], [0.32, -0.2], [-0.28, -0.25]].map(([x, y]) => [cyl(0.09, 0.09, 0.05, 8), '#fff6e3', [x, y, -0.52], [PI / 2, 0, 0]]),
    ...eyes(0.33, 0.1, 0.48, 0.19, '#5b3216'),
    ...torso('#b8743f', '#f3dcc0', 0.82), ...limbs('#b8743f', '#5b3216'), [ball(0.18), '#fff6e3', [0, -0.95, -0.44]],
  ],
  // Baba: badak bercula satu, lipatan kulit seperti zirah
  () => [
    head('#8d97a8', 1.42, 1.14, 1.16),
    [rbox(1.06, 0.62, 0.5, 0.2), '#a5afbe', [0, -0.22, 0.68]], [cone(0.2, 0.68, 8), '#fff1d0', [0, 0.26, 0.92], [0.45, 0, 0]],
    ...both((s) => [[cyl(0.2, 0.15, 0.3, 8), '#8d97a8', [s * 0.52, 0.66, -0.12], [0, 0, -s * 0.35]], [cyl(0.13, 0.1, 0.05, 8), '#ffb3b8', [s * 0.57, 0.81, -0.12], [0, 0, -s * 0.35]], [ball(0.07), '#5d6675', [s * 0.24, -0.18, 0.94]]]),
    [rbox(1.5, 0.16, 0.9, 0.07), '#717c8f', [0, 0.18, -0.22]], [rbox(1.5, 0.16, 0.9, 0.07), '#717c8f', [0, -0.26, -0.22]],
    ...eyes(0.42, 0.2, 0.56, 0.15),
    ...torso('#8d97a8', '#a5afbe', 1.24), ...limbs('#8d97a8', '#717c8f'),
  ],
  // Jali: jalak bali putih, topeng biru, jambul
  () => [
    head('#fbfdff', 1.12, 1.08, 1.04),
    ...both((s) => [[rbox(0.42, 0.42, 0.3, 0.14), '#2a7bff', [s * 0.36, 0.1, 0.42], [0, s * 0.2, 0]]]),
    [cone(0.17, 0.5, 4), '#ffb52e', [0, -0.12, 0.72], [PI / 2, PI / 4, 0]],
    ...[0, 1, 2, 3].map((i) => [cone(0.12, 0.72 - i * 0.08, 5), '#fbfdff', [0, 0.72 - i * 0.1, -0.12 - i * 0.18], [-0.5 - i * 0.32, 0, 0]]),
    ...eyes(0.34, 0.12, 0.56, 0.15),
    ...torso('#fbfdff', '#e3ecfb', 0.8),
    ...both((s) => [[rbox(0.16, 0.62, 0.62, 0.08), '#fbfdff', [s * 0.5, -0.85, 0.02], [0.3, 0, s * 0.25]], [rbox(0.17, 0.26, 0.4, 0.07), INK, [s * 0.58, -1.08, -0.12], [0.3, 0, s * 0.25]]]),
    [rbox(0.4, 0.1, 0.7, 0.05), INK, [0, -1.02, -0.62], [0.35, 0, 0]],
  ],
  // Tarsi: tarsius, mata raksasa
  () => [
    head('#c79a6b', 1.2, 1.02, 1.0),
    ...both((s) => [[ball(0.32), '#c79a6b', [s * 0.66, 0.44, -0.06], [0, 0, 0], [1, 1.1, 0.5]], [ball(0.21), '#ffc8a8', [s * 0.67, 0.44, 0.04], [0, 0, 0], [1, 1.1, 0.5]]]),
    ...eyes(0.31, 0.06, 0.46, 0.31, '#ff9d1f'), [ball(0.08), '#7a4b2a', [0, -0.18, 0.56]],
    [rbox(0.5, 0.5, 0.08, 0.04), '#a87a4d', [0, 0.1, -0.5]],
    ...torso('#c79a6b', '#f4dfc4', 0.76), ...limbs('#c79a6b', '#f4dfc4'),
    [cyl(0.05, 0.05, 1.1, 6), '#a87a4d', [0, -0.5, -0.68], [-0.5, 0, 0]], [ball(0.17), '#7a4b2a', [0, 0.02, -0.96]],
  ],
  // Uwa: orangutan, pipi lebar, rambut jabrik
  () => [
    head('#d9572b', 1.34, 1.14, 1.08),
    [rbox(1.16, 0.84, 0.24, 0.12), '#8a5a48', [0, -0.08, 0.5]], [rbox(0.62, 0.4, 0.3, 0.15), '#b98870', [0, -0.28, 0.62]],
    ...both((s) => [[ball(0.05), INK, [s * 0.09, -0.18, 0.78]], [ball(0.22), '#8a5a48', [s * 0.6, -0.1, 0.42], [0, 0, 0], [0.9, 1.4, 0.6]]]),
    ...[-0.3, 0, 0.3].map((x) => [cone(0.2, 0.46, 5), '#f0713f', [x, 0.7 - Math.abs(x) * 0.3, -0.05], [-0.15, 0, -x * 1.3]]),
    ...[-0.36, 0, 0.36].map((x) => [cone(0.2, 0.6, 5), '#b8431c', [x, -0.36, -0.52], [PI + 0.25, 0, 0]]),
    ...eyes(0.26, 0.12, 0.6, 0.14),
    ...torso('#d9572b', '#8a5a48', 1.16), ...limbs('#d9572b', '#8a5a48'),
  ],
]
const SIZE = [1, 1, 1, 0.9, 1.08, 0.9, 0.9, 1] // ukuran badan pembalap (tampilan saja)

export const driverGeo = (ch, color) => bake([...HEADS[ch](), [torus(0.4, 0.13, 6, 12), color, [0, -0.6, 0], [PI / 2, 0, 0]], [rbox(0.2, 0.44, 0.1, 0.04), color, [0.2, -0.76, -0.42], [0.35, 0, 0.25]]])

const DARK = '#2b2440', CREAM = '#fff3d9', METAL = '#c8d0e0', LAMP = '#fff6b8', STOP = '#ff3b4e', GOLD = '#ffb52e'
const pipe = (x, y, z, r = 0.13, l = 0.6, tilt = 0.3) => [[cyl(r, r * 1.2, l, 10), METAL, [x, y, z], [PI / 2 - tilt, 0, 0]], [cyl(r * 0.7, r * 0.7, l + 0.03, 8), INK, [x, y, z - 0.02], [PI / 2 - tilt, 0, 0]]]
const wheelIn = (y, z) => [[torus(0.26, 0.06, 6, 12), DARK, [0, y, z], [-0.6, 0, 0]], [cyl(0.05, 0.05, 0.5, 6), DARK, [0, y - 0.16, z + 0.16], [0.9, 0, 0]]]
const bars = (y, z, w = 0.62) => [[cyl(0.05, 0.05, w * 2, 6), DARK, [0, y, z], [0, 0, PI / 2]], ...both((s) => [[cyl(0.085, 0.085, 0.3, 8), INK, [s * w, y, z - 0.03], [0, 0.25 * s, PI / 2]], [ball(0.13, 8, 6), METAL, [s * (w - 0.08), y + 0.3, z], [0, 0, 0], [1, 1, 0.4]], [cyl(0.03, 0.03, 0.3, 5), DARK, [s * (w - 0.08), y + 0.14, z]]])]
const fork = (z, top, x = 0.17) => both((s) => [[cyl(0.06, 0.06, top - 0.45, 6), METAL, [s * x, (top + 0.5) / 2, z - 0.16], [-0.28, 0, 0]]])

/** Kendaraan, urutan sama dengan VEHICLES di kart.rs. body(warna) = bagian; wheels: [x, z, jari-jari, lebar]; roda pertama
 *  (atau dua pertama) = depan; seat: [tinggi kepala, z]; pipes: letak api knalpot; up = tinggi pangkal glider */
const VEH = [
  { // Kubus Klasik
    wheels: [[-1.08, 1.06, 0.46, 0.44], [1.08, 1.06, 0.46, 0.44], [-1.14, -1, 0.56, 0.53], [1.14, -1, 0.56, 0.53]], front: 2, seat: [2.22, -0.12], pipes: [[-0.44, 0.98, -1.86], [0.44, 0.98, -1.86]],
    body: (c) => [
      [rbox(1.7, 0.46, 2.7, 0.2, 2), c, [0, 0.58, -0.05]], [rbox(1.22, 0.38, 1.1, 0.18, 2), c, [0, 0.62, 1.5], [0.12, 0, 0]], [rbox(0.34, 0.08, 2, 0.03), CREAM, [0, 0.83, 1.1], [0.08, 0, 0]],
      [rbox(1.66, 0.24, 0.32, 0.12), CREAM, [0, 0.42, 2.02]], [rbox(1.73, 0.24, 0.3, 0.12), CREAM, [0, 0.46, -1.48]], [rbox(1.12, 0.74, 0.24, 0.12), DARK, [0, 1.1, -0.72], [-0.12, 0, 0]], ...wheelIn(1.16, 0.72), [rbox(0.94, 0.4, 0.44, 0.1), DARK, [0, 0.98, -1.16]],
      ...both((s) => [[ball(0.17), LAMP, [s * 0.48, 0.66, 2.04], [0, 0, 0], [1, 1, 0.5]], [rbox(0.3, 0.16, 0.08, 0.03), STOP, [s * 0.61, 0.7, -1.44]], ...pipe(s * 0.44, 0.92, -1.56), [rbox(0.34, 0.16, 0.92, 0.08), c, [s * 1.05, 0.98, 1.06]], [rbox(0.38, 0.16, 1, 0.08), c, [s * 1.09, 1.06, -1]], [rbox(0.1, 0.42, 0.24, 0.04), DARK, [s * 0.6, 1.3, -1.3]]]),
      [rbox(1.86, 0.12, 0.5, 0.05), c, [0, 1.52, -1.38], [0.14, 0, 0]],
    ],
  },
  { // Jip Rimba: kotak tinggi, rangka pelindung, ban serep di belakang
    wheels: [[-1.16, 1.14, 0.56, 0.52], [1.16, 1.14, 0.56, 0.52], [-1.16, -1.06, 0.6, 0.56], [1.16, -1.06, 0.6, 0.56]], front: 2, seat: [2.6, -0.22], pipes: [[-0.72, 0.72, -1.9], [0.72, 0.72, -1.9]],
    body: (c) => [
      [rbox(1.86, 0.78, 3, 0.16), c, [0, 0.98, -0.05]], [rbox(1.62, 0.34, 1.1, 0.12), c, [0, 1.44, 0.98]], [rbox(1.5, 0.56, 0.12, 0.05), DARK, [0, 1.1, 1.5]], ...[-0.45, -0.15, 0.15, 0.45].map((x) => [rbox(0.13, 0.42, 0.1, 0.03), CREAM, [x, 1.1, 1.55]]),
      [rbox(2.1, 0.26, 0.26, 0.08), DARK, [0, 0.72, 1.7]], [torus(0.62, 0.07, 6, 12, PI), METAL, [0, 0.78, 1.78]], ...wheelIn(1.62, 0.5), [rbox(1.2, 0.8, 0.24, 0.1), DARK, [0, 1.6, -0.84], [-0.1, 0, 0]],
      ...both((s) => [[cyl(0.19, 0.19, 0.12, 12), LAMP, [s * 0.66, 1.14, 1.54], [PI / 2, 0, 0]], [cyl(0.075, 0.075, 1.5, 6), DARK, [s * 0.84, 1.95, -1.14]], [rbox(0.4, 0.14, 1.12, 0.05), DARK, [s * 1.12, 1.3, 1.1]], [rbox(0.4, 0.14, 1.12, 0.05), DARK, [s * 1.12, 1.34, -1.06]], [rbox(0.2, 0.3, 0.08, 0.03), STOP, [s * 0.76, 1.1, -1.56]], ...pipe(s * 0.72, 0.68, -1.56, 0.11)]),
      [cyl(0.075, 0.075, 1.76, 6), DARK, [0, 2.7, -1.14], [0, 0, PI / 2]], ...[-0.5, 0, 0.5].map((x) => [ball(0.15, 8, 6), LAMP, [x, 2.84, -1.1], [0, 0, 0], [1, 1, 0.7]]),
      [cyl(0.5, 0.5, 0.3, 14), '#2a2438', [0, 1.35, -1.68], [PI / 2, 0, 0]], [cyl(0.24, 0.24, 0.34, 8), CREAM, [0, 1.35, -1.7], [PI / 2, 0, 0]],
    ],
  },
  { // Bemo Kilat: roda tiga, moncong bulat, bak belakang berjeruji
    wheels: [[0, 1.42, 0.46, 0.4], [-1.02, -0.95, 0.5, 0.44], [1.02, -0.95, 0.5, 0.44]], front: 1, seat: [2.3, 0.02], pipes: [[0.5, 0.6, -1.95]],
    body: (c) => [
      [rbox(1.1, 0.72, 1.5, 0.34, 2), c, [0, 0.92, 1.12]], [ball(0.62, 14, 10), c, [0, 0.98, 1.5], [0, 0, 0], [0.96, 0.7, 0.92]], [rbox(1.84, 0.62, 2, 0.2, 2), c, [0, 0.82, -0.62]], [rbox(1.88, 0.14, 2.04, 0.06), CREAM, [0, 0.72, -0.62]], [rbox(0.86, 0.3, 0.9, 0.14), CREAM, [0, 0.52, 1.5]],
      ...both((s) => [[ball(0.2, 10, 8), LAMP, [s * 0.36, 1.12, 1.92], [0, 0, 0], [1, 1, 0.6]], [torus(0.2, 0.04, 5, 14), METAL, [s * 0.36, 1.12, 1.96]], [rbox(0.1, 0.52, 1.1, 0.04), CREAM, [s * 0.86, 1.36, -1.08]], [rbox(0.44, 0.14, 1.06, 0.06), c, [s * 1.02, 1.12, -0.95]], [ball(0.12, 8, 6), STOP, [s * 0.7, 0.9, -1.62]]]),
      ...[-0.5, 0, 0.5].map((x) => [rbox(0.12, 0.44, 0.1, 0.03), GOLD, [x, 1.34, -1.6]]), [rbox(1.8, 0.1, 0.12, 0.04), GOLD, [0, 1.6, -1.6]], [rbox(1, 0.7, 0.22, 0.1), DARK, [0, 1.4, -0.58], [-0.1, 0, 0]], ...wheelIn(1.36, 0.72), ...pipe(0.5, 0.56, -1.62, 0.12),
    ],
  },
  { // Kilat GT: ceper, moncong tajam, sirip belakang lebar
    wheels: [[-1.16, 1.3, 0.44, 0.5], [1.16, 1.3, 0.44, 0.5], [-1.2, -1.12, 0.56, 0.66], [1.2, -1.12, 0.56, 0.66]], front: 2, seat: [1.98, -0.3], pipes: [[-0.3, 0.76, -2], [0.3, 0.76, -2]],
    body: (c) => [
      [rbox(1.72, 0.36, 2.5, 0.16, 2), c, [0, 0.52, -0.3]], [rbox(0.92, 0.3, 2.1, 0.14, 2), c, [0, 0.5, 1.5], [0.07, 0, 0]], [rbox(2.36, 0.09, 0.5, 0.04), DARK, [0, 0.3, 2.42]], [rbox(0.22, 0.06, 3.4, 0.02), CREAM, [0, 0.7, 0.9], [0.05, 0, 0]],
      ...both((s) => [[rbox(0.12, 0.34, 0.6, 0.04), c, [s * 1.16, 0.42, 2.42]], [rbox(0.44, 0.4, 1.5, 0.16), c, [s * 0.86, 0.66, -0.28]], [rbox(0.3, 0.26, 0.12, 0.04), INK, [s * 0.86, 0.68, 0.48]], [rbox(0.3, 0.08, 0.1, 0.03), LAMP, [s * 0.3, 0.6, 2.5]], [rbox(0.1, 0.66, 0.4, 0.04), DARK, [s * 0.72, 1.08, -1.6]], [rbox(0.1, 0.42, 0.7, 0.04), c, [s * 1.14, 1.42, -1.66]], ...pipe(s * 0.3, 0.72, -1.7, 0.14, 0.6, 0.1)]),
      [rbox(2.36, 0.1, 0.62, 0.04), CREAM, [0, 1.42, -1.66], [0.12, 0, 0]], [rbox(1, 0.62, 0.3, 0.12), DARK, [0, 0.92, -0.92], [-0.2, 0, 0]], [rbox(0.5, 0.5, 0.9, 0.18), c, [0, 1, -1.3]], [rbox(1.4, 0.1, 0.08, 0.03), STOP, [0, 0.7, -1.58]], ...wheelIn(1.02, 0.5),
    ],
  },
  { // Bebek Gesit: motor kecil bertebeng
    wheels: [[0, 1.3, 0.56, 0.26], [0, -1.2, 0.56, 0.28]], front: 1, seat: [2.5, -0.3], pipes: [[0.42, 0.66, -1.85]],
    body: (c) => [
      [rbox(0.46, 0.4, 1.9, 0.16, 2), c, [0, 1.02, -0.5], [0.12, 0, 0]], [rbox(0.56, 0.22, 1.36, 0.1), DARK, [0, 1.3, -0.56], [0.06, 0, 0]], ...both((s) => [[rbox(0.14, 1.02, 0.52, 0.07), c, [s * 0.36, 0.94, 0.64], [-0.3, -s * 0.25, 0]], [rbox(0.08, 0.7, 0.1, 0.03), CREAM, [s * 0.44, 0.98, 0.66], [-0.3, 0, 0]], [rbox(0.4, 0.1, 0.26, 0.04), INK, [s * 0.46, 0.5, 0.1]]]),
      [rbox(0.44, 0.44, 0.44, 0.16), c, [0, 1.6, 0.92]], [ball(0.19, 10, 8), LAMP, [0, 1.6, 1.14], [0, 0, 0], [1, 1, 0.5]], ...bars(1.74, 0.7, 0.56), ...fork(1.3, 1.5), [rbox(0.34, 0.1, 0.8, 0.05), c, [0, 1.18, 1.36], [0.15, 0, 0]], [rbox(0.34, 0.1, 0.7, 0.05), c, [0, 1.2, -1.4], [-0.25, 0, 0]],
      [rbox(0.44, 0.4, 0.5, 0.12), METAL, [0, 0.62, 0]], [rbox(0.26, 0.16, 0.08, 0.03), STOP, [0, 1.24, -1.6]], ...pipe(0.42, 0.6, -1.3, 0.11, 1, 0.12),
    ],
  },
  { // Skuter Retro: tameng depan lebar, pantat bulat, bagasi
    wheels: [[0, 1.28, 0.48, 0.32], [0, -1.12, 0.48, 0.34]], front: 1, seat: [2.44, -0.38], pipes: [[-0.5, 0.52, -1.75]],
    body: (c) => [
      [rbox(1.02, 1.2, 0.16, 0.08, 2), c, [0, 1.06, 0.78], [-0.22, 0, 0]], [rbox(0.84, 0.94, 0.06, 0.03), CREAM, [0, 1.04, 0.66], [-0.22, 0, 0]], [rbox(0.8, 0.12, 1.2, 0.05), CREAM, [0, 0.46, 0.2]], [ball(0.66, 14, 10), c, [0, 0.9, -0.88], [0, 0, 0], [0.92, 0.72, 1.14]], [rbox(0.6, 0.2, 1.24, 0.1), '#8a4b2a', [0, 1.42, -0.66]],
      [ball(0.36, 12, 8), c, [0, 0.94, 1.32], [0, 0, 0], [0.8, 0.62, 1.15]], [ball(0.24, 10, 8), c, [0, 1.76, 0.6]], [ball(0.17, 10, 8), LAMP, [0, 1.78, 0.76], [0, 0, 0], [1, 1, 0.6]], ...bars(1.8, 0.5, 0.56), ...both((s) => [[torus(0.28, 0.04, 5, 14), CREAM, [s * 0.56, 0.9, -0.86], [0, PI / 2, 0]]]),
      [rbox(0.7, 0.44, 0.44, 0.08), '#b9773f', [0, 1.7, -1.5]], [rbox(0.74, 0.08, 0.48, 0.03), GOLD, [0, 1.74, -1.5]], [rbox(0.28, 0.16, 0.08, 0.03), STOP, [0, 1.1, -1.62]], ...pipe(-0.5, 0.48, -1.3, 0.1, 0.7, 0.1),
    ],
  },
  { // Trail Lumpur: jangkung, spatbor tinggi, pelat nomor
    wheels: [[0, 1.42, 0.64, 0.28], [0, -1.26, 0.62, 0.32]], front: 1, seat: [2.86, -0.3], pipes: [[0.36, 1.36, -1.7]],
    body: (c) => [
      [rbox(0.4, 0.5, 1, 0.14), c, [0, 1.52, 0.18], [0.1, 0, 0]], [rbox(0.4, 0.18, 1.7, 0.08), DARK, [0, 1.72, -0.7], [-0.05, 0, 0]], [rbox(0.36, 0.09, 1.1, 0.04), c, [0, 1.74, 1.5], [-0.14, 0, 0]], [rbox(0.36, 0.09, 0.9, 0.04), c, [0, 1.78, -1.72], [0.22, 0, 0]],
      [rbox(0.62, 0.66, 0.1, 0.05), CREAM, [0, 1.96, 0.96], [-0.2, 0, 0]], [rbox(0.12, 0.4, 0.06, 0.02), INK, [0, 1.96, 1.03], [-0.2, 0, 0]], ...bars(2.2, 0.62, 0.7), ...fork(1.42, 2, 0.19), [rbox(0.46, 0.5, 0.6, 0.12), METAL, [0, 1, 0.1]], [cyl(0.07, 0.07, 1.3, 6), DARK, [0, 0.8, -0.66], [1.25, 0, 0]],
      ...both((s) => [[rbox(0.1, 0.44, 0.7, 0.04), c, [s * 0.28, 1.38, 0.5], [0.3, 0, 0]], [rbox(0.4, 0.08, 0.2, 0.03), INK, [s * 0.4, 0.74, 0]], [cyl(0.05, 0.05, 0.8, 6), GOLD, [s * 0.12, 1.2, -0.7], [0.5, 0, 0]]]), [rbox(0.24, 0.12, 0.08, 0.03), STOP, [0, 1.72, -1.96]], ...pipe(0.36, 1.3, -1.1, 0.11, 1, 0.12),
    ],
  },
  { // Moge Baja: tangki besar, kaca depan, sepasang knalpot dan tas samping
    wheels: [[0, 1.56, 0.6, 0.42], [0, -1.24, 0.62, 0.56]], front: 1, seat: [2.42, -0.5], pipes: [[-0.5, 0.56, -2.05], [0.5, 0.56, -2.05]],
    body: (c) => [
      [rbox(0.72, 0.56, 1.3, 0.26, 2), c, [0, 1.36, 0.36], [0.1, 0, 0]], [rbox(0.2, 0.06, 1.2, 0.02), CREAM, [0, 1.66, 0.38], [0.1, 0, 0]], [rbox(0.8, 0.22, 1.2, 0.1), DARK, [0, 1.2, -0.66]], [rbox(0.66, 0.4, 0.2, 0.1), DARK, [0, 1.44, -1.24], [-0.25, 0, 0]],
      [rbox(0.62, 0.62, 0.8, 0.12), METAL, [0, 0.82, 0.18]], ...[0, 1, 2].map((i) => [rbox(0.94, 0.07, 0.6, 0.03), DARK, [0, 0.72 + i * 0.16, 0.2]]), [rbox(0.62, 0.14, 1.06, 0.06), c, [0, 1.26, 1.56], [0.1, 0, 0]], [rbox(0.72, 0.16, 1.1, 0.07), c, [0, 1.3, -1.42], [-0.12, 0, 0]],
      [ball(0.27, 12, 9), LAMP, [0, 1.62, 1.22], [0, 0, 0], [1, 1, 0.6]], [torus(0.27, 0.05, 6, 16), METAL, [0, 1.62, 1.26]], [rbox(0.84, 0.6, 0.06, 0.03), '#bfeaff', [0, 2.02, 0.98], [-0.45, 0, 0]], ...bars(1.86, 0.62, 0.78), ...fork(1.56, 1.7, 0.27),
      ...both((s) => [[rbox(0.34, 0.5, 0.84, 0.1), DARK, [s * 0.56, 1.02, -1.2]], [rbox(0.36, 0.08, 0.86, 0.03), GOLD, [s * 0.56, 1.12, -1.2]], [ball(0.12, 8, 6), GOLD, [s * 0.36, 1.5, 1.2]], ...pipe(s * 0.5, 0.52, -1.3, 0.13, 1.4, 0.04)]), [rbox(0.4, 0.16, 0.08, 0.03), STOP, [0, 1.24, -1.98]],
    ],
  },
]
const chassisGeo = (v, color) => bake(VEH[v].body(color))

/** Roda, urutan sama dengan WHEELS di kart.rs: [skala jari-jari, skala lebar, (r, w) => bagian]. Sumbu putar = x */
const TIRE = '#2a2438'
const round = (r, w, c = TIRE) => [[cyl(r, r, w, 18), c, [0, 0, 0], [0, 0, PI / 2]], ...both((s) => [[torus(r * 0.86, r * 0.2, 6, 18), c, [s * w * 0.36, 0, 0], [0, PI / 2, 0]]])]
const spokes = (r, w, n, c) => Array.from({ length: n }, (_, i) => [box(w, r * 1.05, r * 0.18), c, [0, 0, 0], [(i / n) * PI, 0, 0]])
const lugs = (r, w, n, h, c = TIRE) => Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2; return [box(w * (i % 2 ? 1.06 : 0.7), h, r * 0.26), c, [0, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02], [a, 0, 0]] })
const WHL = [
  [1, 1, (r, w) => [...round(r, w), [cyl(r * 0.52, r * 0.52, w + 0.1, 8), CREAM, [0, 0, 0], [0, 0, PI / 2]], [box(w + 0.13, r * 0.26, r * 0.86), GOLD], [box(w + 0.13, r * 0.86, r * 0.26), GOLD]]],
  [0.96, 1.22, (r, w) => [[cyl(r, r, w, 24), TIRE, [0, 0, 0], [0, 0, PI / 2]], ...both((s) => [[torus(r * 0.84, r * 0.06, 5, 22), '#ff4d4d', [s * w * 0.5, 0, 0], [0, PI / 2, 0]]]), [cyl(r * 0.66, r * 0.66, w + 0.04, 14), METAL, [0, 0, 0], [0, 0, PI / 2]], ...spokes(r, w + 0.1, 5, '#59627a')]],
  [1.3, 1.16, (r, w) => [[cyl(r * 0.96, r * 0.96, w, 14), TIRE, [0, 0, 0], [0, 0, PI / 2]], ...lugs(r * 0.96, w, 11, r * 0.2, '#3a3350'), [cyl(r * 0.44, r * 0.5, w + 0.12, 8), '#ffd23d', [0, 0, 0], [0, 0, PI / 2]], [cyl(r * 0.18, r * 0.18, w + 0.22, 8), INK, [0, 0, 0], [0, 0, PI / 2]]]],
  [0.78, 0.86, (r, w) => [...round(r, w, '#19c9e0'), [cyl(r * 0.6, r * 0.6, w + 0.12, 14), WHITE, [0, 0, 0], [0, 0, PI / 2]], [cyl(r * 0.26, r * 0.26, w + 0.2, 10), '#ff5fb0', [0, 0, 0], [0, 0, PI / 2]]]],
  [1.08, 0.94, (r, w) => [[cyl(r * 0.94, r * 0.94, w, 16), '#4a3325', [0, 0, 0], [0, 0, PI / 2]], ...lugs(r * 0.93, w, 15, r * 0.13, '#2f2018'), [cyl(r * 0.5, r * 0.5, w + 0.06, 10), '#8ed96f', [0, 0, 0], [0, 0, PI / 2]], ...spokes(r * 0.86, w + 0.12, 3, '#3c7a35')]],
  [1.02, 1.1, (r, w) => [[torus(r * 0.64, r * 0.36, 10, 20), '#e2a35c', [0, 0, 0], [0, PI / 2, 0], [1, 1, (w / r) * 1.36]], ...both((s) => [[torus(r * 0.64, r * 0.3, 8, 20), '#ff8ac4', [s * w * 0.13, 0, 0], [0, PI / 2, 0], [1, 1, (w / r) * 1.36]], ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.7; return [box(0.06, 0.05, 0.16), ['#ffd23d', '#3fd6f2', WHITE][i % 3], [s * w * 0.6, Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64], [i, 0, 0]] })]), [cyl(r * 0.2, r * 0.2, w + 0.06, 8), WHITE, [0, 0, 0], [0, 0, PI / 2]]]],
]
const wheelGeo = (style, r, w) => bake(WHL[style][2](r, w))

/** Glider, urutan sama dengan GLIDERS di kart.rs. Titik nol = sambungan di punggung kursi; terbentang ke kiri-kanan (x) */
const strings = (y, x, z) => both((s) => [-1, 1].map((q) => { const L = Math.hypot(x, y, z); return [cyl(0.03, 0.03, L, 4), WHITE, [(s * x) / 2, y / 2, (q * z) / 2], [Math.atan2(q * z, y), 0, -Math.asin((s * x) / L)]] }))
const kiteHalf = (s, pts, c, y0, t = 0.09) => { // lembaran segitiga tebal: pts = [x, z][] di sisi kanan
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x * s, z)))
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false })
  g.rotateX(PI / 2)
  return [g, c, [0, y0, 0], [0, 0, s * 0.16]]
}
const GLD = [
  (c) => [...both((s) => [kiteHalf(s, [[0, 1.5], [3.3, 0.2], [0, -1.9]], c, 1.7), kiteHalf(s, [[0.3, 0.9], [1.9, 0.15], [0.3, -0.8]], CREAM, 1.75, 0.16)]), [box(0.12, 0.14, 3.6), GOLD, [0, 1.72, -0.2]], [cyl(0.05, 0.05, 6.4, 5), GOLD, [0, 1.95, 0.2], [0, 0, PI / 2]], ...[0, 1, 2, 3].map((i) => [rbox(0.5, 0.08, 0.3, 0.03), [c, GOLD, CREAM][i % 3], [Math.sin(i * 1.7) * 0.3, 1.5 - i * 0.1, -2.4 - i * 0.6], [0, i, 0]]), ...strings(1.7, 1, 0.5)],
  (c) => [...Array.from({ length: 10 }, (_, i) => [new THREE.SphereGeometry(2.7, 3, 6, (i * PI) / 5, PI / 5, 0, PI * 0.42), i % 2 ? c : CREAM, [0, 0.7, 0], [0, 0, 0], [1, 0.72, 1]]), [torus(2.62, 0.06, 5, 26), GOLD, [0, 1.2, 0], [PI / 2, 0, 0]], [ball(0.16, 8, 6), GOLD, [0, 2.66, 0]], ...strings(1.2, 1.8, 1.8)],
  (c) => [...both((s) => [kiteHalf(s, [[0.2, 0.9], [3.2, -0.9], [3.2, -1.5], [0.2, -0.9]], c, 0.7, 0.14), kiteHalf(s, [[0.3, 0.62], [3, -0.96], [3, -1.16], [0.3, 0.3]], CREAM, 0.73, 0.2), [rbox(0.1, 0.7, 0.8, 0.04), GOLD, [s * 3.2, 1.35, -1.25]], [cyl(0.32, 0.36, 1.3, 12), METAL, [s * 1.4, 0.55, -0.4], [PI / 2, 0, 0]], [cyl(0.24, 0.24, 1.34, 10), '#3fd6f2', [s * 1.4, 0.55, -0.42], [PI / 2, 0, 0]]]), [rbox(0.6, 0.3, 1.7, 0.12), DARK, [0, 0.6, 0]]],
  (c) => [...both((s) => [0, 1, 2, 3, 4].flatMap((i) => [[rbox(1.5 + i * 0.1, 0.1, 0.56, 0.05), i % 2 ? CREAM : c, [s * (0.9 + i * 0.52), 0.9 + Math.sin(i * 0.6) * 0.5, 0.3 - i * 0.34], [0, s * (0.35 + i * 0.16), s * (0.36 - i * 0.12)]]])), ...both((s) => [[cyl(0.09, 0.05, 2.7, 6), GOLD, [s * 1.4, 1.2, 0.5], [0, s * 0.3, PI / 2 + s * 0.3]]]), [rbox(0.5, 0.26, 1.2, 0.12), c, [0, 0.8, 0.2]], ...[-0.25, 0, 0.25].map((x) => [rbox(0.24, 0.08, 1.1, 0.04), x ? c : CREAM, [x, 0.8, -0.9], [0, x * 1.2, 0]])],
  (c) => [...both((s) => [[rbox(2.9, 0.06, 0.72, 0.03), '#7af5df', [s * 1.7, 1, 0.45], [0, s * 0.2, s * 0.2]], [rbox(2.3, 0.06, 0.6, 0.03), '#c9b4ff', [s * 1.4, 0.9, -0.45], [0, -s * 0.28, s * 0.14]], [rbox(0.4, 0.09, 0.3, 0.03), c, [s * 2.86, 1.24, 0.2], [0, s * 0.2, s * 0.2]], [ball(0.24, 8, 6), '#ff5fb0', [s * 0.2, 0.95, 1.05]]]), [cyl(0.16, 0.09, 2.6, 8), c, [0, 0.85, -0.5], [PI / 2, 0, 0]], ...[0, 1, 2].map((i) => [torus(0.15 - i * 0.015, 0.05, 5, 10), GOLD, [0, 0.85, -0.7 - i * 0.4]])],
]
const gliderGeo = (g, color) => bake(GLD[g](color))

const grad = new THREE.DataTexture(new Uint8Array([130, 205, 255]), 3, 1, THREE.RedFormat)
grad.minFilter = grad.magFilter = THREE.NearestFilter
grad.needsUpdate = true
export const toon = (o = {}) => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, ...o })

// garis tepi ala stiker: lambung terbalik yang digembungkan sepanjang normal
export const outlineMat = (t = 0.045) => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${t.toFixed(3)};`) }
  return m
}
let outline, FXG
function fxGeos() {
  return (FXG ??= {
    flame: bake([[cone(0.3, 1.3, 8), '#ffd23d', [0, 0.65, 0]], [cone(0.18, 0.8, 8), '#fffbe0', [0, 0.42, 0]]]),
    // kapsul meteor: badan api lonjong berjendela, bersirip tiga
    capsule: bake([[ball(1.9, 18, 14), '#ff7a1f', [0, 1.7, 0.2], [0, 0, 0], [0.92, 0.92, 1.55]], [ball(1.3, 14, 10), '#ffd23d', [0, 1.7, 2.1], [0, 0, 0], [0.9, 0.9, 1]], [torus(1.72, 0.2, 6, 24), '#6d3fe0', [0, 1.7, -0.3]], ...both((s) => [[ball(0.52, 12, 10), '#bfeaff', [s * 1.5, 2.2, 0.9], [0, 0, 0], [0.5, 1, 1]], [rbox(0.2, 1.3, 1.5, 0.08), '#6d3fe0', [s * 1.7, 1.5, -1.9], [-0.4, 0, s * 0.9]]]), [rbox(0.2, 1.4, 1.5, 0.08), '#6d3fe0', [0, 3.2, -1.9], [-0.5, 0, 0]], ...[0, 1, 2, 3, 4].map((i) => [cone(0.6, 2.6, 6), i % 2 ? '#ffd23d' : '#ff5a2e', [Math.cos(i * 1.26) * 0.8, 1.7 + Math.sin(i * 1.26) * 0.8, -3.4], [-PI / 2, 0, 0]])]),
    shield: new THREE.IcosahedronGeometry(2.75, 2),
    // drone cumi: helm logam bervisor dengan baling-baling dan kabel sebagai lengan
    squid: bake([[ball(0.95, 16, 12), '#7a5cf0', [0, 0.5, 0], [0, 0, 0], [1, 1.15, 1]], [cone(0.62, 0.9, 10), '#5b3fd0', [0, 1.75, 0]], [rbox(1.3, 0.36, 0.5, 0.14), INK, [0, 0.5, 0.72]], ...both((s) => [[ball(0.13, 8, 6), '#7af5df', [s * 0.3, 0.5, 0.98]], [torus(0.55, 0.07, 5, 16), METAL, [s * 1.4, 1.2, 0], [PI / 2, 0, 0]], [cyl(0.05, 0.05, 0.9, 5), METAL, [s * 0.95, 1, 0], [0, 0, s * 1.2]], [box(1, 0.04, 0.12), CREAM, [s * 1.4, 1.2, 0]]]), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * PI * 2; return [[cyl(0.13, 0.08, 1.1, 6), '#a48cff', [Math.cos(a) * 0.6, -0.85, Math.sin(a) * 0.6], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]], [ball(0.14, 6, 5), INK, [Math.cos(a) * 0.76, -1.4, Math.sin(a) * 0.76]]] }).flat()]),
    dizzy: bake([0, 1, 2, 3].map((i) => [rbox(0.24, 0.24, 0.24, 0.06), ['#ffd23d', '#ff5fb0', '#3fd6f2', '#fffdf5'][i], [Math.cos((i * PI) / 2) * 0.85, 0, Math.sin((i * PI) / 2) * 0.85], [0.5, i, 0.5]])),
  })
}

/** Kart lengkap dari pembalap + rakitan [kendaraan, roda, glider]. own = geometri milik kart ini (dibuang saat diganti) */
export function makeKart(ch, colorIdx, [v, w, g]) {
  const color = COLORS[colorIdx % 8], V = VEH[v], [wr, ww] = WHL[w], bike = V.wheels.length === 2
  outline ??= outlineMat()
  const mat = toon(), own = [], lines = []
  const root = new THREE.Group(), body = new THREE.Group(), hull = new THREE.Group(), driver = new THREE.Group()
  const add = (to, geo, line = true) => {
    const o = new THREE.Mesh(geo, mat)
    o.castShadow = true
    to.add(o)
    if (line) { const l = new THREE.Mesh(geo, outline); to.add(l); lines.push(l) }
    return o
  }
  const mine = (geo) => (own.push(geo), geo)
  add(hull, mine(chassisGeo(v, color)))
  add(driver, mine(driverGeo(ch, color)))
  driver.position.set(0, ...V.seat)
  driver.scale.setScalar(SIZE[ch])
  hull.add(driver)
  hull.position.y = (wr - 1) * V.wheels[0][2] // roda besar mengangkat badan
  const spin = [], fronts = []
  V.wheels.forEach(([x, z, r, wd], i) => {
    const piv = new THREE.Group()
    piv.position.set(x, r * wr, z)
    add(piv, mine(wheelGeo(w, r * wr, wd * (bike ? 0.5 + ww * 0.5 : ww))))
    spin.push(piv)
    if (i < V.front) fronts.push(piv)
    body.add(piv)
  })
  const glider = new THREE.Group()
  glider.position.set(0, V.seat[0] + 0.5, V.seat[1] - 0.75)
  add(glider, mine(gliderGeo(g, color)))
  glider.visible = false
  hull.add(glider)
  const G = fxGeos(), flameMat = new THREE.MeshBasicMaterial({ vertexColors: true })
  const flames = V.pipes.map((p) => {
    const f = new THREE.Mesh(G.flame, flameMat)
    f.position.set(...p)
    f.rotation.x = -PI / 2 - 0.25
    f.visible = false
    hull.add(f)
    return f
  })
  body.add(hull)
  const inner = new THREE.Group() // yang disembunyikan kapsul meteor
  inner.add(...body.children)
  body.add(inner)
  root.add(body)
  const extra = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.visible = false; body.add(o); return o }
  const shieldMat = new THREE.MeshBasicMaterial({ color: '#5fe9ff', transparent: true, opacity: 0.26, depthWrite: false })
  const capsule = extra(G.capsule, mat, 0), squid = extra(G.squid, mat, 6.2), dizzy = extra(G.dizzy, mat, V.seat[0] + 1.3), shield = extra(G.shield, shieldMat, 1.6)
  // senjata yang mengorbit: diisi mesin sesuai jenisnya
  const orbit = new THREE.Group()
  for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(G.dizzy, mat); o.position.set(Math.cos((i * PI * 2) / 3) * 3.1, 0.9, Math.sin((i * PI * 2) / 3) * 3.1); orbit.add(o) }
  orbit.visible = false
  root.add(orbit)
  const free = () => { own.forEach((x) => x.dispose()); mat.dispose(); flameMat.dispose(); shieldMat.dispose() }
  return { root, body, inner, hull, driver, mat, flames, spin, fronts, glider, capsule, squid, dizzy, shield, orbit, lines, bike, top: V.seat[0], free }
}

const orb = (r, core, glow, light) => [[ball(r, 18, 14), core], [ball(r * 0.6, 12, 10), light, [r * 0.18, r * 0.34, r * 0.34]], [torus(r * 1.28, r * 0.1, 6, 26), glow, [0, 0, 0], [PI / 2 - 0.35, 0, 0]]]
/** Benda di lintasan: h1 slime, h2 bom plasma; proyektil: p1 bola energi, p2 bola pemburu, p3 bola emas, p4 api, p5 cakram.
 *  `glow` = digambar tanpa bayangan supaya tampak menyala */
export function propGeos() {
  return {
    h1: bake([[ball(1.9, 18, 8), '#2fce6b', [0, 0, 0], [0, 0, 0], [1, 0.14, 1]], [ball(0.7, 10, 6), '#2fce6b', [1.6, 0, 1.1], [0, 0, 0], [1, 0.24, 1]], [ball(0.55, 10, 6), '#2fce6b', [-1.7, 0, 0.9], [0, 0, 0], [1, 0.24, 1]], [ball(1.15, 16, 12), '#5cf08c', [0, 0.62, 0], [0, 0, 0], [1, 0.86, 1]], [ball(0.3, 8, 6), '#e9ffd9', [-0.42, 1.24, 0.5]], ...both((s) => [[ball(0.17, 8, 6), INK, [s * 0.36, 0.78, 1.02], [0, 0, 0], [1, 1.5, 0.5]], [ball(0.17, 8, 6), INK, [s * 0.36, 0.78, -1.02], [0, 0, 0], [1, 1.5, 0.5]]])]),
    h2: bake([[ball(1.15, 16, 12), '#352a55', [0, 1.15, 0]], [torus(1.1, 0.2, 6, 22), '#ff4fd8', [0, 1.15, 0], [PI / 2, 0, 0]], [cyl(0.34, 0.44, 0.34, 10), METAL, [0, 2.3, 0]], [cyl(0.05, 0.05, 0.6, 5), METAL, [0, 2.7, 0]], [ball(0.22, 8, 6), '#ff3b4e', [0, 3.05, 0]], ...both((s) => [[ball(0.26, 8, 6), '#ffb8f0', [s * 0.4, 1.75, 0.72], [0, 0, 0], [1, 1, 0.5]]])]),
    p1: bake(orb(1, '#14b8d8', '#b9f7ff', '#8af0ff')),
    p2: bake([...orb(1, '#e2307c', '#ffd0e4', '#ff86b8'), [cone(0.42, 1, 4), '#fff1a8', [0, 0, 1.35], [PI / 2, PI / 4, 0]], ...both((s) => [[cone(0.3, 1, 4), '#ffd0e4', [s * 0.86, 0, -0.9], [-PI / 2, 0, s * 0.3]]])]),
    p3: bake([[new THREE.IcosahedronGeometry(1.35, 1), '#ffc21f'], [ball(0.9, 12, 10), '#fff2b0', [0.2, 0.42, 0.5]], ...[0, 1, 2].map((i) => [torus(2, 0.12, 6, 30), i ? '#ffe27a' : '#ff8a1f', [0, 0, 0], [PI / 2 + (i - 1) * 0.75, (i - 1) * 0.5, 0]])]),
    p4: bake([[ball(0.62, 10, 8), '#ff6a1f'], [cone(0.56, 1.5, 8), '#ff9d1f', [0, 0, -0.8], [-PI / 2, 0, 0]], [ball(0.36, 8, 6), '#fff2b0', [0, 0.1, 0.3]]]),
    p5: bake([[torus(1.35, 0.17, 6, 28), '#7af5df', [0, 0, 0], [PI / 2, 0, 0]], [cyl(0.5, 0.5, 0.2, 14), '#6d3fe0'], ...[0, 1, 2].map((i) => [box(0.24, 0.12, 2.6), '#fffdf5', [0, 0, 0], [0, (i * PI) / 3, 0]])]),
  }
}
export const GLOWS = ['p1', 'p2', 'p3', 'p4', 'p5']

/** Potret untuk layar rakit, dirender dari model yang sama: { chars, v, w, g } berisi dataURL */
export function portraits(renderer) {
  const S = 200, scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a6ff, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
  sun.position.set(3, 5, 6)
  scene.add(sun)
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace })
  const px = new Uint8Array(S * S * 4), cv = document.createElement('canvas')
  cv.width = cv.height = S
  const ctx = cv.getContext('2d'), line = outlineMat(0.03), mat = toon()
  const snap = (geo, eye, look) => {
    const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, line)
    cam.position.set(...eye); cam.lookAt(...look)
    scene.add(a, b)
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam)
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, px)
    scene.remove(a, b)
    geo.dispose()
    const img = ctx.createImageData(S, S)
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4)
    ctx.putImageData(img, 0, 0)
    return cv.toDataURL('image/webp', 0.9)
  }
  const whole = (v) => mergeGeometries([chassisGeo(v, '#a45bff'), ...VEH[v].wheels.map(([x, z, r, w]) => wheelGeo(0, r, w).translate(x, r, z))])
  const out = {
    chars: HEADS.map((_, ch) => snap(driverGeo(ch, COLORS[ch]), [1.7, 0.75, 4.6], [0, -0.02, 0])),
    v: VEH.map((_, v) => snap(whole(v), [6.2, 3.8, 6.6], [0, 0.95, 0])),
    w: WHL.map((_, w) => snap(wheelGeo(w, 0.6 * (0.8 + WHL[w][0] * 0.3), 0.6 * WHL[w][1]), [3, 0.9, 1.7], [0, 0, 0])),
    g: GLD.map((_, g) => snap(gliderGeo(g, '#a45bff'), [3.6, 6.4, 11.5], [0, 1.1, -0.2])),
  }
  renderer.setRenderTarget(null)
  rt.dispose(); line.dispose(); mat.dispose()
  return out
}
