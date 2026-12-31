// Stadion Juara: arena motokros-aspal malam hari, terang oleh lampu sorot
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus } from '../kartModels.js'
import { PI, INK, WHITE, both, ring } from '../kartProps.js'

const ORG = '#ff7a1f', KUN = '#ffd23d', BIRU = '#2f8bff', MERAH = '#ff4d5a', BAJA = '#8fa3c4', GELAP = '#26345c'
const ORANG = ['#ff8a8f', '#8cc1ff', '#8fe6a8', '#ffe08a', '#d0adff', '#ffb27a', '#fffdf5']

// tumpukan ban berbendera (juga dipakai di pulau pemisah)
const ban = () => bake([
  ...[0, 1, 2, 3].map((i) => [torus(1.35, 0.62, 6, 14), i % 2 ? WHITE : MERAH, [0, 0.6 + i * 1.05, 0], [PI / 2, 0, 0]]),
  [cyl(0.12, 0.12, 5, 5), WHITE, [0, 6, 0]], [box(2.6, 1.5, 0.12), ORG, [1.35, 7.6, 0]], [box(0.65, 0.75, 0.16), INK, [0.4, 7.98, 0]], [box(0.65, 0.75, 0.16), INK, [1.7, 7.98, 0]], [box(0.65, 0.75, 0.16), INK, [1.05, 7.23, 0]], [box(0.65, 0.75, 0.16), INK, [2.32, 7.23, 0]],
])
// tribun kecil penuh penonton, menghadap jalan (+z)
const tribun = () => bake([
  ...[0, 1, 2, 3, 4].map((i) => [box(19, 1.6 + i * 1.5, 1.8), i % 2 ? '#3b5490' : '#4a68ad', [0, (1.6 + i * 1.5) / 2 - 0.4, 3.4 - i * 1.8]]),
  ...[0, 1, 2, 3, 4].flatMap((r) => Array.from({ length: 11 }, (_, i) => ((i * 7 + r * 5) % 9 ? [[box(1, 1.3, 0.9), ORANG[(i * 3 + r * 2) % 7], [-8.5 + i * 1.7, 1.8 + r * 1.5 + ((i * 5 + r) % 3) * 0.2, 3.3 - r * 1.8]]] : [])).flat()),
  ...both((s) => [[cyl(0.3, 0.3, 14, 6), BAJA, [s * 9, 7, -4.6]]]), [box(20.5, 0.5, 9), ORG, [0, 13.6, -1.2], [-0.14, 0, 0]], [box(20.5, 1.1, 0.3), WHITE, [0, 13.9, 3.3]],
])
// menara lampu sorot
const sorot = () => ({
  geo: bake([[rbox(2.4, 1, 2.4, 0.2), BAJA, [0, 0.4, 0]], [cyl(0.35, 0.6, 21, 6), BAJA, [0, 10.5, 0]], [rbox(8.4, 4.8, 0.7, 0.2), GELAP, [0, 22, 0], [0.22, 0, 0]]]),
  glow: bake([0, 1, 2, 3].flatMap((i) => [0, 1].map((j) => [cyl(0.85, 0.85, 0.3, 10), j ? '#fffbe2' : '#fff1b0', [-3 + i * 2, 20.9 + j * 2.1, 0.3 + j * 0.45], [PI / 2 + 0.22, 0, 0]]))),
})
// spanduk panjang bertiang
const spanduk = (a, b) => bake([...both((s) => [[cyl(0.22, 0.28, 7, 6), WHITE, [s * 5, 3.5, 0]], [ball(0.5, 7, 6), KUN, [s * 5, 7.2, 0]]]), [box(10, 3, 0.2), a, [0, 5, 0]], ...Array.from({ length: 10 }, (_, i) => [box(1, 0.5, 0.3), i % 2 ? WHITE : INK, [-4.5 + i, 6.3, 0]]), ...[-3, -1, 1, 3].map((x) => [box(0.8, 1.9, 0.3), b, [x, 4.7, 0], [0, 0, -0.45]])])
const kerucut = () => bake([-1, 0, 1].flatMap((i) => [[box(1.3, 0.2, 1.3), INK, [i * 1.9, 0.3, i % 2]], [cone(0.55, 1.8, 8), ORG, [i * 1.9, 1.2, i % 2]], [cyl(0.32, 0.4, 0.35, 8), WHITE, [i * 1.9, 1.2, i % 2]]]))
// ---------- tengaran ----------
// layar raksasa: gambar piksel Kubik tersenyum
const layar = () => {
  const px = ['..KKKKKKKK..', '.KKKKKKKKKK.', '.KHHKKKKHHK.', '.KHHKKKKHHK.', '.KKKKKKKKKK.', '.KHKKKKKKHK.', '.KKHHHHHHKK.', '..KKKKKKKK..']
  return bake([[box(29, 20, 1.6), GELAP, [0, 22, 0]], [box(30.5, 1.2, 2.4), ORG, [0, 32.4, 0]], [box(30.5, 1.2, 2.4), ORG, [0, 11.6, 0]], ...both((s) => [[box(1.2, 21, 2.4), ORG, [s * 14.8, 22, 0]], [cyl(1, 1.4, 14, 8), BAJA, [s * 9, 5, -0.6]], [box(3.4, 7, 2.6), INK, [s * 17.6, 24, 0]], [cyl(1.2, 1.2, 0.3, 12), BAJA, [s * 17.6, 25.6, 1.4], [PI / 2, 0, 0]], [cyl(0.8, 0.8, 0.3, 12), BAJA, [s * 17.6, 22.4, 1.4], [PI / 2, 0, 0]]]),
    ...both((s) => px.flatMap((l, y) => [...l].map((c, x) => [new THREE.PlaneGeometry(2.1, 2.1), c === 'K' ? KUN : c === 'H' ? INK : (x + y) % 2 ? '#38a4ff' : '#58bcff', [-12.1 + x * 2.2, 29.7 - y * 2.2, s * 0.9], [0, s < 0 ? PI : 0, 0]])))])
}
const piala = () => bake([
  [rbox(15, 4, 15, 0.6), GELAP, [0, 2, 0]], [rbox(11, 3, 11, 0.5), '#3b5490', [0, 5.2, 0]], [rbox(7, 1.6, 0.5, 0.2), KUN, [0, 5.2, 5.5]],
  [new THREE.LatheGeometry([[0, 0], [4, 0], [3.8, 1], [1.2, 2.4], [1, 5], [2.4, 6.4], [5.4, 9], [6.6, 13], [6.9, 18], [6.1, 18], [5.4, 12], [0, 9]].map(([x, y]) => new THREE.Vector2(x, y)), 18), '#ffc21f', [0, 6.6, 0]],
  ...both((s) => [[torus(3.2, 0.7, 7, 14, PI * 1.1), '#ffdf6b', [s * 6.6, 19.4, 0], [0, 0, s > 0 ? -PI * 0.55 : PI * 0.45]]]), [ball(2, 5, 3), WHITE, [0, 18.6, 6.6], [0, 0, 0.3], [1, 1, 0.4]],
])
// tribun raksasa di kejauhan: dinding arena
const arena = () => bake([
  ...[0, 1, 2, 3, 4, 5].map((i) => [box(92, 6 + i * 5, 6), i % 2 ? '#304a86' : '#3d5ca3', [0, (6 + i * 5) / 2 - 3, 14 - i * 6]]),
  ...[0, 1, 2, 3, 4, 5].flatMap((r) => Array.from({ length: 24 }, (_, i) => ((i * 5 + r * 3) % 8 ? [[box(2.4, 2.6, 2), ORANG[(i * 3 + r * 4) % 7], [-43 + i * 3.74, 4.1 + r * 5, 14.6 - r * 6]]] : [])).flat()),
  [box(96, 1.4, 34), ORG, [0, 45, -7], [-0.12, 0, 0]], [box(96, 3, 1), WHITE, [0, 46.6, 10]], ...[-44, -15, 15, 44].map((x) => [cyl(1, 1, 46, 6), BAJA, [x, 22, -19]]),
  ...Array.from({ length: 12 }, (_, i) => [box(4, 1.6, 0.6), '#fff6c9', [-41 + i * 7.45, 44, 10.4]]),
])
// truk mainan beroda raksasa
const truk = () => ({
  geo: bake([[rbox(2.7, 1.3, 5, 0.35), MERAH, [0, 2.7, 0]], [rbox(2.4, 1.3, 2, 0.35), MERAH, [0, 3.8, -0.1]], [rbox(2.46, 0.7, 1.5, 0.15), '#bfeaff', [0, 3.95, -0.05]], [rbox(0.7, 0.12, 5.1, 0.05), KUN, [0, 3.36, 0]], [box(2.8, 0.3, 0.3), BAJA, [0, 4.7, -0.9]],
    ...both((s) => [-1.65, 1.65].flatMap((z) => [[cyl(1.35, 1.35, 1.1, 14), INK, [s * 1.75, 1.35, z], [0, 0, PI / 2]], [cyl(0.7, 0.7, 1.2, 8), KUN, [s * 1.75, 1.35, z], [0, 0, PI / 2]]])), ...both((s) => [[cyl(0.16, 0.16, 1.8, 6), BAJA, [s * 1, 4.3, -1.7], [-0.25, 0, 0]]])]),
  glow: bake(both((s) => [[ball(0.32, 7, 6), '#fff6c9', [s * 0.85, 2.8, 2.5]], [ball(0.28, 7, 6), '#fff1b0', [s * 0.6, 4.95, -0.8]]])),
})

export default {
  night: 1,
  sky: ['#06102e', '#123a72', '#3f8fc0'], hemi: ['#f2f6ff', '#5f8f86', 2.5], sun: ['#fff4d6', 2.3, [50, 90, 30]], fog: ['#1f4d80', 190, 660],
  ground: ['#2f9a5c', '#26864e', '#45b56b'], hill: 7, base: 0, maxY: 99, water: null, goo: ['#8a5a34', '#9fe4ff'],
  road: { a: '#5b627c', b: '#525973', line: '#fff3d9', style: (g, w, h, rnd) => {
    g.fillStyle = '#525973'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64)
    g.fillStyle = '#c98a4e'; for (let i = 0; i < 260; i++) { g.globalAlpha = 0.35 * rnd(); const s = rnd() < 0.5 ? rnd() * 70 : w - rnd() * 70; g.fillRect(s, rnd() * h, 12, 6) } // tanah tercecer di tepi
    g.fillStyle = '#23283c'; g.globalAlpha = 0.28; for (const x of [112, 152, 336, 376]) for (let y = 0; y < h; y += 16) g.fillRect(x + Math.sin((y / h) * PI * 2) * 12, y, 18, 11) // bekas ban
    g.globalAlpha = 1
  } },
  kerb: [ORG, '#fffdf5'], side: '#c98a4e', slab: '#7a5638',
  rail: [ORG, WHITE, BIRU, WHITE], cloud: '#28497c', amb: { n: 80, color: '#fff1b0', size: 16, vel: [0.6, -0.8, 0.5] },
  railGeo: () => bake([[box(0.5, 1.5, 0.98), '#ffffff', [0, 0.75, 0]], [box(0.7, 0.24, 1), '#d8d8e2', [0, 1.55, 0]], [box(0.6, 0.3, 1), '#b9bfd0', [0, 0.1, 0]]]),
  hole: ['#8a5a34', '#2a1a10'], holeRim: ORG, jet: ['#ffa51f', '#fff6c0'], arrow: KUN,
  bumper: (r) => bake([0, 1].map((i) => [torus(r * 0.68, r * 0.36, 7, 16), i ? WHITE : MERAH, [0, r * (0.36 + i * 0.66), 0], [PI / 2, 0, 0]])),
  mover: () => truk(),
  props: () => [[ban(), 46, 1.5, 10, 0.8, 1.1, 2], [tribun(), 34, 2.5, 10, 0.95, 1.15, 10], [sorot(), 34, 2, 20, 0.95, 1.25, 2.6], [spanduk(MERAH, KUN), 26, 1.5, 9, 0.9, 1.1, 5], [spanduk(BIRU, WHITE), 26, 1.5, 9, 0.9, 1.1, 5], [kerucut(), 60, 1, 14, 0.8, 1.1, 2.4]],
  land: () => [[layar(), 18, 1.15], [piala(), 11, 1.35], [layar(), 18, 1], ...[0, 1, 2, 3, 4, 5].map(() => [arena(), 40, 1, 0, 'jauh'])],
}
