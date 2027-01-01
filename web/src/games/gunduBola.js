// Bola lari Bola Hamster: cangkang bening yang menggelinding, dengan hewan kecil buatan sendiri yang berlari tegak di dalamnya.
import * as THREE from 'three'
import { bake, ball, cone, cyl, rbox, torus, toon } from './kartModels.js'

export const SKINS = ['Hamu si hamster', 'Oren si kucing', 'Cila si kancil', 'Jing si bajing', 'Landi si landak', 'Tringgi si trenggiling', 'Kuya si kura-kura', 'Pung si kodok', 'Bebi si bebek', 'Komo si komodo', 'Tarsi si tarsius', 'Cici si kelinci', 'Musa si musang']
/** warna penanda pemain (cangkang, nama, cincin, panah) */
export const TINT = ['#36a9ff', '#4f5dff', '#ff9a3c', '#ffd23d', '#38d46a', '#c98a5a', '#7be04f', '#ff5fb0', '#ff4d4d', '#b06bff', '#16c9c0', '#f4f1ff', '#ff6a3c']

const PI = Math.PI, INK = '#1b1430', WHITE = '#fffdf5'
const titik = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r] })
const arah = (p) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...p))); return [e.x, e.y, e.z] }

// ---------- hewan: jari-jari cangkang = 1, menghadap +z, telapak di y = -0.74 ----------
const dua = (f) => [...f(-1), ...f(1)]
const mata = (x = 0.17, y = 0.26, z = 0.55, r = 0.085) => dua((s) => [[ball(r, 14, 10), INK, [s * x, y, z], [0, s * 0.42, 0], [1, 1.2, 0.42]], [ball(r * 0.36, 8, 6), WHITE, [s * x + r * 0.3, y + r * 0.5, z + r * 0.34]]])
const badan = (c, perut, kepala = c, k = 0.35) => [
  [ball(0.42, 20, 13), c, [0, -0.24, -0.16], [0, 0, 0], [0.92, 0.84, 1.12]], [ball(0.34, 16, 10), perut, [0, -0.33, -0.02], [0, 0, 0], [0.9, 0.8, 1.1]],
  [ball(k, 20, 13), kepala, [0, 0.16, 0.28]],
]
const moncong = (c, hidung = INK, r = 0.17) => [[ball(r, 14, 10), c, [0, 0.06, 0.55], [0, 0, 0], [1.15, 0.8, 0.9]], [ball(0.05, 8, 6), hidung, [0, 0.13, 0.7]]]
const kuping = (c, dalam, x, y, w, h, miring = 0.2) => dua((s) => [[cone(w, h, 4), c, [s * x, y, 0.2], [0, PI / 4, -s * miring]], [cone(w * 0.55, h * 0.62, 4), dalam, [s * x, y - h * 0.04, 0.2 + w * 0.42], [0, PI / 4, -s * miring]]])
const pipi = (c) => dua((s) => [[ball(0.06, 8, 6), c, [s * 0.26, 0.1, 0.52], [0, 0, 0], [1, 0.7, 0.4]]])
// bulatannya rapat supaya terlihat menyatu; belangnya tetap menurut n ruas
const ekor = (c, n, f, r0, r1) => { const m = n * 2 - 1; return Array.from({ length: m }, (_, i) => { const u = i / (m - 1); return [ball(r0 + (r1 - r0) * u, 10, 7), typeof c === 'function' ? c(Math.round(u * (n - 1))) : c, f(u)] }) }
/** loreng melingkar yang menempel di punggung (badan = elips di bawah kepala) */
const loreng = (z, c, t = 0.03) => { const k = Math.sqrt(Math.max(0.05, 1 - ((z + 0.16) / 0.47) ** 2)); return [torus(1, t / 0.37, 6, 18, PI * 0.86), c, [0, -0.24, z], [0, 0, PI * 0.07], [0.386 * k, 0.353 * k, 0.37]] }

const HEWAN = [
  // hamster: gembul, pipi penuh, kuping bundar, memeluk biji bunga matahari
  { k: '#ffb9a8', g: () => [...badan('#eda84a', '#fff3df', '#eda84a', 0.37), ...dua((s) => [[ball(0.13, 12, 8), '#eda84a', [s * 0.27, 0.46, 0.18], [0, 0, -s * 0.4], [1, 1, 0.5]], [ball(0.085, 10, 8), '#ffb3a6', [s * 0.27, 0.46, 0.235], [0, 0, -s * 0.4], [1, 1, 0.45]], [ball(0.185, 12, 9), '#fff3df', [s * 0.19, 0.03, 0.47], [0, 0, 0], [1.05, 0.9, 0.9]], [ball(0.055, 8, 6), '#ffb9a8', [s * 0.1, -0.2, 0.47]]]), [ball(0.11, 10, 8), '#fff3df', [0, 0.08, 0.6], [0, 0, 0], [1, 0.75, 0.8]], [ball(0.045, 8, 6), '#ff6f91', [0, 0.14, 0.69]], ...[-1, 1].map((s) => [rbox(0.045, 0.075, 0.03, 0.01), WHITE, [s * 0.025, -0.02, 0.66]]), ...mata(0.18, 0.25, 0.56, 0.085), [rbox(0.16, 0.05, 0.3, 0.02), '#a8641f', [0, 0.49, 0.16], [0.35, 0, 0]], [ball(0.2, 12, 8), '#c67f2c', [0, 0.06, -0.3], [0.3, 0, 0], [0.7, 0.5, 1.3]], [ball(0.1, 9, 7), '#3b2f35', [0, -0.25, 0.53], [0.3, 0, 0], [0.75, 1.25, 0.5]], ...[-0.035, 0.035].map((x) => [rbox(0.016, 0.17, 0.02, 0.006), WHITE, [x, -0.25, 0.58], [0.3, 0, 0]]), [ball(0.07, 8, 6), '#fff3df', [0, -0.2, -0.64]]] },
  { k: '#fff1dc', g: () => [...badan('#ff9a3c', '#fff1dc'), ...kuping('#ff9a3c', '#ffc2b0', 0.21, 0.5, 0.14, 0.26), ...moncong('#fff1dc', '#ff6f91'), ...mata(), ...[-0.44, -0.3, -0.16, -0.02].map((z) => loreng(z, '#d9651a')), ...ekor((i) => (i % 2 ? '#d9651a' : '#ff9a3c'), 7, (t) => [Math.sin(t * 3) * 0.1, -0.12 + t * 0.62, -0.6 - Math.sin(t * PI) * 0.12], 0.085, 0.06)] },
  { k: '#5b3216', g: () => [...badan('#b8743f', '#f3dcc0', '#b8743f', 0.31), ...dua((s) => [[ball(0.14, 10, 8), '#b8743f', [s * 0.32, 0.46, 0.18], [0, 0, -s * 0.6], [0.6, 1.5, 0.45]], [ball(0.09, 8, 6), '#ffd0b5', [s * 0.32, 0.46, 0.23], [0, 0, -s * 0.6], [0.6, 1.5, 0.4]], [cone(0.04, 0.16, 6), '#5b3216', [s * 0.1, 0.52, 0.24]]]), ...moncong('#f3dcc0'), ...mata(0.18, 0.24, 0.5), ...[[-0.2, 0.02, -0.3], [0.18, 0.04, -0.2], [0, 0.06, -0.42], [-0.26, -0.06, -0.05], [0.28, -0.08, -0.42]].map((p) => [ball(0.055, 8, 6), '#fff6e3', p]), [ball(0.1, 8, 6), '#fff6e3', [0, -0.12, -0.64]]] },
  { k: '#8a4a1e', g: () => [...badan('#c4682c', '#ffe6c4'), ...dua((s) => [[ball(0.1, 8, 6), '#c4682c', [s * 0.22, 0.46, 0.2]], [ball(0.055, 8, 6), '#ffc8a0', [s * 0.22, 0.46, 0.27]]]), ...moncong('#ffe6c4'), ...mata(), ...[-0.11, 0, 0.11].map((x) => [torus(1, 0.075, 6, 16, PI * 0.62), x ? '#5c2c10' : '#ffe6c4', [x, -0.24, -0.16], [0, PI / 2, 0], [0.47 * Math.sqrt(1 - (x / 0.386) ** 2), 0.353 * Math.sqrt(1 - (x / 0.386) ** 2), 0.35]]).map((b) => [b[0].clone().rotateZ(PI * 0.19), ...b.slice(1)]), ...ekor((i) => (i > 4 ? '#ffd9a0' : '#e08038'), 8, (t) => [0, -0.2 + Math.sin(t * 2.2) * 0.78, -0.52 - Math.sin(t * PI) * 0.16 + t * 0.12], 0.12, 0.17)] },
  { k: '#c99a74', g: () => [...badan('#d9ae86', '#f7e2c8', '#eac8a4', 0.31), ...dua((s) => [[ball(0.09, 8, 6), '#c99a74', [s * 0.25, 0.4, 0.24]]]), ...moncong('#f7e2c8'), ...mata(0.15), ...pipi('#ff9c8a'), ...titik(90).filter((p) => p[1] > -0.25 && p[2] < 0.35).map((p, i) => [cone(0.05, 0.3, 5), i % 3 ? '#5a4638' : '#f3e4cf', [p[0] * 0.44, p[1] * 0.42 - 0.16, p[2] * 0.5 - 0.18], arah(p)])] },
  { k: '#7a5233', g: () => [...badan('#a8703f', '#f0cfa4', '#c08850', 0.26), [cone(0.17, 0.42, 9), '#d29c62', [0, 0.08, 0.58], [PI / 2, 0, 0]], [ball(0.045, 8, 6), INK, [0, 0.08, 0.79]], ...mata(0.15, 0.22, 0.42, 0.07), ...[0, 1, 2, 3, 4].flatMap((r) => Array.from({ length: 5 }, (_, i) => { const a = -1.1 + i * 0.55 + (r % 2) * 0.27; return [cyl(0.15, 0.15, 0.05, 6), (i + r) % 2 ? '#8a5a30' : '#b87c46', [Math.sin(a) * 0.42, -0.2 + Math.cos(a) * 0.38, 0.12 - r * 0.17], [-0.5, 0, -a]] })), ...ekor((i) => (i % 2 ? '#8a5a30' : '#a8703f'), 6, (t) => [t * 0.12, -0.36 - t * 0.12, -0.55 - t * 0.26], 0.2, 0.06)] },
  { k: '#6fbf5a', g: () => [[ball(0.32, 12, 8), '#f4e3a8', [0, -0.42, -0.14], [0, 0, 0], [1.2, 0.5, 1.3]], [new THREE.SphereGeometry(0.5, 16, 8, 0, PI * 2, 0, PI / 2), '#2f8f5b', [0, -0.4, -0.16], [0, 0, 0], [1, 1.02, 1.05]], [torus(0.5, 0.06, 6, 20), '#f0c04a', [0, -0.4, -0.16], [PI / 2, 0, 0], [1, 1.05, 1]], ...[[0, 0.48, -0.16], [0.26, 0.4, -0.16], [-0.26, 0.4, -0.16], [0, 0.4, 0.12], [0, 0.4, -0.44]].map(([x, h, z]) => [cyl(0.12, 0.13, 0.06, 6), '#5fc47c', [x, -0.4 + h * 1.02 + 0.02, z], [(z + 0.16) * 1.6, 0, -x * 1.9]]), [ball(0.27, 12, 9), '#8ed672', [0, 0.02, 0.5]], ...mata(0.15, 0.1, 0.7, 0.075), ...pipi('#ff9c8a')] },
  { k: '#3fae4a', g: () => [...badan('#58c94f', '#eaf7b4', '#58c94f', 0.38), ...dua((s) => [[ball(0.16, 12, 8), '#58c94f', [s * 0.22, 0.46, 0.34]], [ball(0.12, 10, 8), WHITE, [s * 0.23, 0.48, 0.43]], [ball(0.065, 8, 6), INK, [s * 0.23, 0.48, 0.53]]]), [torus(0.2, 0.025, 5, 14, PI), '#20702c', [0, 0.14, 0.6], [0.2, 0, PI]], ...pipi('#ff8fa8'), ...[[-0.18, 0.06, -0.3], [0.2, 0.05, -0.16], [0.04, 0.1, -0.44]].map((p) => [ball(0.075, 8, 6), '#2f9a3a', p])] },
  { k: '#ff9a2f', g: () => [...badan('#fff3b8', '#fffbe6', '#ffe25a', 0.33), [ball(0.18, 12, 8), '#ff9a2f', [0, 0.08, 0.62], [0, 0, 0], [1.15, 0.34, 1]], ...mata(0.17, 0.28, 0.52), ...pipi('#ffb0a0'), ...dua((s) => [[ball(0.24, 10, 8), '#ffe25a', [s * 0.38, -0.2, -0.2], [0.3, 0, s * 0.3], [0.35, 0.75, 1.1]]]), ...[-0.08, 0, 0.08].map((x) => [cone(0.05, 0.22, 5), '#ffe25a', [x, 0.54, 0.18], [-0.4, 0, -x * 5]]), [cone(0.15, 0.3, 6), '#ffe25a', [0, -0.04, -0.64], [-1, 0, 0]]] },
  { k: '#4c8e36', g: () => [...badan('#5fa845', '#f3e6b5', '#6cb850', 0.29), [rbox(0.34, 0.2, 0.42, 0.08), '#76c057', [0, 0.06, 0.56]], [rbox(0.36, 0.05, 0.4, 0.02), '#f3e6b5', [0, -0.03, 0.56]], ...dua((s) => [[ball(0.03, 6, 5), INK, [s * 0.09, 0.14, 0.76]]]), ...mata(0.2, 0.34, 0.42, 0.08), ...[0, 1, 2, 3, 4].map((i) => [cone(0.085, 0.22, 4), '#ffb52e', [0, 0.46 - i * 0.09 - (i > 1 ? 0.16 : 0), 0.14 - i * 0.18], [-0.3 - i * 0.12, PI / 4, 0]]), ...ekor('#4c8e36', 6, (t) => [Math.sin(t * 2.4) * 0.16, -0.34 - t * 0.1, -0.54 - t * 0.28], 0.17, 0.05)] },
  { k: '#a87a4d', g: () => [...badan('#c79a6b', '#f4dfc4', '#c79a6b', 0.34), ...dua((s) => [[ball(0.17, 12, 8), '#c79a6b', [s * 0.36, 0.4, 0.16], [0, 0, 0], [1, 1.1, 0.4]], [ball(0.11, 10, 8), '#ffc8a8', [s * 0.36, 0.4, 0.22], [0, 0, 0], [1, 1.1, 0.4]], [ball(0.16, 14, 10), '#ff9d1f', [s * 0.155, 0.22, 0.52], [0, 0, 0], [1, 1, 0.6]], [ball(0.085, 10, 8), INK, [s * 0.15, 0.22, 0.6], [0, 0, 0], [1, 1, 0.5]], [ball(0.032, 6, 5), WHITE, [s * 0.15 + 0.04, 0.28, 0.64]]]), [ball(0.045, 8, 6), '#7a4b2a', [0, 0.08, 0.63]], ...ekor((i) => (i > 5 ? '#7a4b2a' : '#a87a4d'), 8, (t) => [0.05, -0.3 + t * t * 0.7, -0.6 - Math.sin(t * PI) * 0.12], 0.04, 0.075)] },
  { k: '#e9e4f5', g: () => [...badan('#f6f2ff', '#ffffff', '#ffffff', 0.34), ...dua((s) => [[ball(0.12, 10, 8), '#ffffff', [s * 0.15, 0.6, 0.12], [-0.35, 0, -s * 0.22], [0.75, 2.1, 0.5]], [ball(0.075, 8, 6), '#ffb3cc', [s * 0.15, 0.6, 0.17], [-0.35, 0, -s * 0.22], [0.7, 2.1, 0.5]]]), ...moncong('#ffffff', '#ff7fa8', 0.14), ...mata(), ...pipi('#ffb3cc'), [ball(0.15, 10, 8), '#ffffff', [0, -0.12, -0.66]], [torus(0.27, 0.06, 6, 18), '#e8506a', [0, -0.06, 0.14], [1.2, 0, 0]]] },
  { k: '#3a3140', g: () => [...badan('#8d8492', '#d9d0c8', '#8d8492', 0.33), ...kuping('#5a5062', '#d9b8c0', 0.22, 0.46, 0.13, 0.2, 0.35), [ball(0.3, 12, 8), '#3a3140', [0, 0.22, 0.34], [0, 0, 0], [1.08, 0.5, 0.98]], ...moncong('#f1e8df'), ...mata(0.16, 0.24, 0.6, 0.07), [rbox(0.08, 0.16, 0.05, 0.02), '#f1e8df', [0, 0.36, 0.55], [-0.5, 0, 0]], ...ekor((i) => (i % 2 ? '#3a3140' : '#b9b0bd'), 8, (t) => [Math.sin(t * 2) * 0.12, -0.24 + t * 0.34, -0.56 - Math.sin(t * PI * 0.8) * 0.2], 0.1, 0.09)] },
]
// dua pasang kaki bersilang; tiap pasang digerakkan sendiri
const kaki = (c, q) => [[1, 0.14], [-1, -0.38]].flatMap(([s, z]) => [[cyl(0.085, 0.07, 0.3, 9), c, [s * q * 0.21, -0.58, z]], [ball(0.095, 10, 7), c, [s * q * 0.21, -0.7, z + 0.04], [0, 0, 0], [1, 0.6, 1.3]]])

// ---------- cangkang: bening, bergaris sambungan dan berlubang napas ----------
const W = 512, H = 256
function cangkangTex(warna) {
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = W; c.height = H
  g.fillStyle = '#e8f7ff'; g.globalAlpha = 0.13; g.fillRect(0, 0, W, H)
  g.globalAlpha = 0.92
  // tutup di kedua kutub dan sabuk zigzag di tengah: putarannya terbaca dari arah mana pun
  g.fillStyle = warna; g.fillRect(0, 0, W, 26); g.fillRect(0, H - 26, W, 26)
  g.fillStyle = '#ffffff'; g.fillRect(0, 26, W, 6); g.fillRect(0, H - 32, W, 6)
  g.strokeStyle = warna; g.lineWidth = 8; g.lineJoin = 'round'
  g.beginPath(); for (let i = -1; i <= 17; i++) g.lineTo((i * W) / 16, H / 2 + (i % 2 ? 15 : -15)); g.stroke()
  g.strokeStyle = '#ffffff'
  // lubang napas
  g.globalAlpha = 0.45; g.lineWidth = 3
  for (let i = 0; i < 8; i++) for (const y of [70, H - 70]) { g.beginPath(); g.ellipse(((i + 0.5) * W) / 8, y, 11, 8, 0, 0, 7); g.stroke() }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4
  return t
}
const bolaGeo = new THREE.SphereGeometry(1, 32, 22)
/** root = posisi; putar = cangkang yang menggelinding; hewan = tetap tegak, menghadap arah lari; lari(fase, kuat) = ayunan kaki */
export function buatBola(skin, r = 0.5) {
  const root = new THREE.Group(), hewan = new THREE.Group(), h = HEWAN[skin % HEWAN.length], toonMat = toon()
  const map = cangkangTex(TINT[skin % TINT.length]), kaca = new THREE.MeshPhongMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, shininess: 140, specular: '#ffffff' })
  const putar = new THREE.Mesh(bolaGeo, kaca)
  putar.scale.setScalar(r); putar.renderOrder = 3; putar.rotation.z = 0.5
  const own = [map, kaca, toonMat], bagian = [h.g(), kaki(h.k, 1), kaki(h.k, -1)].map((p) => { const m = new THREE.Mesh(bake(p), toonMat); m.castShadow = true; own.push(m.geometry); hewan.add(m); return m })
  hewan.scale.setScalar(r)
  root.add(hewan, putar)
  const lari = (f, k) => [1, 2].forEach((i) => { const a = f + i * PI; bagian[i].position.set(0, Math.max(0, Math.cos(a)) * 0.1 * k, Math.sin(a) * 0.13 * k); if (i === 1) bagian[0].position.y = Math.abs(Math.sin(f)) * 0.05 * k })
  return { root, putar, hewan, lari, free: () => own.forEach((x) => x.dispose()) }
}

/** bagian model hewannya saja, tanpa cangkang: [badan, kaki, kaki]. Dipakai koki Dapur Ngebul */
export const bagianHewan = (i) => { const h = HEWAN[i % HEWAN.length]; return [h.g(), kaki(h.k, 1), kaki(h.k, -1)] }
export const warnaKaki = (i) => HEWAN[i % HEWAN.length].k

// batu dorong dan durian galak
export const batuGeo = (r) => bake([[new THREE.IcosahedronGeometry(r, 1), '#a9b0bd', [0, 0, 0]], ...titik(9).map((p) => [ball(r * 0.2, 6, 5), '#878f9e', p.map((x) => x * r * 0.9)])])
export const durianGeo = (r) => bake([[ball(r * 0.86, 14, 10), '#8fae3a', [0, 0, 0]], ...titik(64).map((p, i) => [cone(r * 0.13, r * 0.34, 5), i % 2 ? '#b9cf55' : '#a2bf45', p.map((x) => x * r * 0.9), arah(p)])])
// mata durian: selalu menghadap arah kejaran, tidak ikut berputar
export const mataGeo = (r) => bake([-1, 1].flatMap((s) => [[ball(r * 0.27, 10, 8), '#fffdf5', [s * r * 0.36, r * 0.42, r * 0.82]], [ball(r * 0.13, 8, 6), '#1b1430', [s * r * 0.32, r * 0.42, r * 1.05]], [rbox(r * 0.55, r * 0.14, r * 0.14, 0.02), '#1b1430', [s * r * 0.36, r * 0.74, r * 0.9], [0, 0, s * 0.45]]]))
