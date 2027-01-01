// Bentuk-bentuk Air Hockey 3D: meja neon, gawang, pemukul, keping, benda kejutan. Semua digambar lewat kode, tanpa berkas model.
import * as THREE from 'three'
import { W, L, R, SUDUT, GAWANG, GAWANG_LEBAR } from './hokiFisika.js'

const PI = Math.PI
export const WARNA = ['#ff4f6d', '#2fb8ff'] // pihak 0 dan 1
export const TEBAL = 0.95, TINGGI = 0.62 // pinggiran meja
export const JENIS = { ganda: '#ffd23d', lebar: '#ff9340', besar: '#7dff8a', tameng: '#8fd3ff' }

function kanvas(w, h, f) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  f(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
/** bulatan cahaya lembut, dipakai untuk pendar, jejak, dan percikan */
export const pendar = () => kanvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) })

function permukaan() {
  const S = 100, w = W * 2 * S, h = L * 2 * S
  return kanvas(w, h, (c) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#0d3566'); g.addColorStop(0.5, '#171a4a'); g.addColorStop(1, '#571a44')
    c.fillStyle = g; c.fillRect(0, 0, w, h)
    c.fillStyle = 'rgba(190,210,255,.17)' // lubang angin
    for (let y = 25; y < h; y += 50) for (let x = 25; x < w; x += 50) { c.beginPath(); c.arc(x, y, 3.4, 0, 7); c.fill() }
    const garis = (warna, tebal, f) => { for (const [t, a] of [[tebal * 3.6, 0.14], [tebal * 2, 0.25], [tebal, 1]]) { c.globalAlpha = a; c.strokeStyle = warna; c.lineWidth = t; c.beginPath(); f(); c.stroke() } c.globalAlpha = 1 }
    const putih = '#eaf2ff', cy = h / 2, cx = w / 2
    garis(putih, 9, () => { c.moveTo(0, cy); c.lineTo(w, cy) })
    garis(putih, 9, () => c.arc(cx, cy, 190, 0, 7))
    c.fillStyle = putih; c.beginPath(); c.arc(cx, cy, 20, 0, 7); c.fill()
    for (const s of [0, 1]) {
      const y = s ? 0 : h, a = s ? 1 : -1
      garis(WARNA[s], 10, () => c.arc(cx, y, 290, s ? 0 : PI, s ? PI : 2 * PI))
      garis(WARNA[s], 7, () => { c.moveTo(0, cy - a * 390 * 0.8); c.lineTo(w, cy - a * 390 * 0.8) })
      for (const k of [-1, 1]) { garis(WARNA[s], 7, () => c.arc(cx + k * 290, cy - a * 540, 70, 0, 7)); c.fillStyle = WARNA[s]; c.beginPath(); c.arc(cx + k * 290, cy - a * 540, 13, 0, 7); c.fill() }
    }
  })
}

/** setengah pinggiran (kanan): sisi panjang, dua sudut membulat, sampai ke tiang gawang terlebar */
function bingkai() {
  const o = TEBAL, s = new THREE.Shape(), g = GAWANG_LEBAR, q = SUDUT + o * 0.8
  s.moveTo(g, -L - o); s.lineTo(W + o - q, -L - o); s.absarc(W + o - q, -L - o + q, q, -PI / 2, 0, false)
  s.lineTo(W + o, L + o - q); s.absarc(W + o - q, L + o - q, q, 0, PI / 2, false); s.lineTo(g, L + o)
  s.lineTo(g, L); s.lineTo(W - SUDUT, L); s.absarc(W - SUDUT, L - SUDUT, SUDUT, PI / 2, 0, true)
  s.lineTo(W, -L + SUDUT); s.absarc(W - SUDUT, -L + SUDUT, SUDUT, 0, -PI / 2, true); s.lineTo(g, -L); s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: TINGGI - 0.16, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.08, bevelOffset: -0.07, bevelSegments: 3, curveSegments: 20 })
  return geo.rotateX(-PI / 2).translate(0, 0.08, 0)
}
/** pita cahaya mengikuti tepi dalam pinggiran, setengah meja (kanan) untuk satu pihak */
function pita(z) {
  const p = new THREE.Path(), a = W + 0.1, q = SUDUT + 0.1, b = L + 0.1
  p.moveTo(a, 0.06); p.lineTo(a, b - q); p.absarc(a - q, b - q, q, 0, PI / 2, false); p.lineTo(GAWANG_LEBAR + 0.05, b)
  const t = p.getSpacedPoints(70), v = [], idx = []
  t.forEach((c, i) => {
    const d = t[Math.min(i + 1, t.length - 1)].clone().sub(t[Math.max(i - 1, 0)]).normalize(), n = [d.y * 0.055, -d.x * 0.055]
    v.push(c.x - n[0], 0, (c.y - n[1]) * z, c.x + n[0], 0, (c.y + n[1]) * z)
    if (i) { const k = i * 2; idx.push(...(z > 0 ? [k - 2, k, k - 1, k - 1, k, k + 1] : [k - 2, k - 1, k, k - 1, k + 1, k])) }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

export function buatMeja({ low }) {
  const grup = new THREE.Group(), buang = []
  const mesh = (geo, mat, x = 0, y = 0, z = 0, induk = grup) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); induk.add(m); buang.push(geo, mat); return m }
  const nyala = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, side: THREE.DoubleSide })
  const atas = mesh(new THREE.PlaneGeometry(W * 2, L * 2).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: permukaan(), roughness: 0.28, metalness: 0.1, envMapIntensity: 0.55 }))
  atas.receiveShadow = true; buang.push(atas.material.map)
  const badan = new THREE.MeshStandardMaterial({ color: '#242a4d', roughness: 0.38, metalness: 0.35 })
  const geo = bingkai()
  for (const s of [0, 1]) { const m = mesh(geo, badan); m.rotation.y = s * PI; m.castShadow = true; m.receiveShadow = true }
  for (const s of [0, 1]) for (const x of [1, -1]) { const m = mesh(pita(s ? -1 : 1), nyala(WARNA[s]), 0, TINGGI + 0.012, 0); m.scale.x = x }
  // badan meja di bawah pinggiran, dengan garis lampu
  const bw = W + TEBAL - 0.25, bl = L + TEBAL - 0.25
  mesh(new THREE.BoxGeometry(bw * 2, 1.9, bl * 2), new THREE.MeshStandardMaterial({ color: '#171a33', roughness: 0.6 }), 0, -1.0, 0)
  for (const s of [0, 1]) { const a = s ? -1 : 1; mesh(new THREE.BoxGeometry(bw * 2 + 0.06, 0.1, bl), nyala(WARNA[s]), 0, -0.55, (a * bl) / 2 + a * 0.03) }
  for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(new THREE.BoxGeometry(1.3, 3.2, 1.3), badan, x * (bw - 1), -3.4, z * (bl - 1.2))

  // gawang: celah gelap, palang di atasnya, isian dinding yang bergeser saat gawang dilebarkan, dan tameng
  const gawang = [0, 1].map((s) => {
    const a = s ? -1 : 1, g = new THREE.Group(); grup.add(g)
    mesh(new THREE.PlaneGeometry(GAWANG_LEBAR * 2, TEBAL).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#05060f' }), 0, 0.005, a * (L + TEBAL / 2), g)
    mesh(new THREE.BoxGeometry(GAWANG_LEBAR * 2, TINGGI, 0.1), badan, 0, TINGGI / 2, a * (L + TEBAL), g)
    const palang = mesh(new THREE.BoxGeometry(GAWANG_LEBAR * 2 + 0.3, 0.16, TEBAL * 0.62), badan, 0, TINGGI + 0.06, a * (L + TEBAL * 0.66), g); palang.castShadow = true
    const lampu = mesh(new THREE.BoxGeometry(GAWANG * 2, 0.05, 0.16), nyala(WARNA[s]), 0, TINGGI + 0.16, a * (L + TEBAL * 0.66), g)
    const isian = [-1, 1].map((k) => { const m = mesh(new THREE.BoxGeometry(1, TINGGI, TEBAL).translate(0.5, 0, 0), badan, k * GAWANG_LEBAR, TINGGI / 2, a * (L + TEBAL / 2), g); m.castShadow = true; m.userData.k = k; return m })
    const bibir = mesh(new THREE.PlaneGeometry(2, 0.12).rotateX(-PI / 2), nyala(WARNA[s]), 0, 0.012, a * L, g)
    const tameng = mesh(new THREE.BoxGeometry(2, 0.5, 0.12), new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0.27, a * (L - 0.02), g)
    return { lampu, isian, bibir, tameng, lebar: GAWANG, tampil: 0 }
  })

  // ruangan: lantai gelap dengan pantulan lampu dari bawah meja
  const peng = pendar(); buang.push(peng)
  mesh(new THREE.PlaneGeometry(120, 120).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: '#0d0c1f', roughness: 0.85 }), 0, -5, 0)
  for (const s of [0, 1]) mesh(new THREE.PlaneGeometry(36, 30).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: WARNA[s], map: peng, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }), 0, -4.95, (s ? -1 : 1) * 8)
  if (!low) { // kotak-kotak lampu arkade di kejauhan
    const n = 46, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), n), M = new THREE.Matrix4(), C = new THREE.Color(), Q = new THREE.Quaternion()
    for (let i = 0; i < n; i++) {
      const k = i % 2 ? 1 : -1, u = Math.sin(i * 12.9898) * 43758.5453, r = u - Math.floor(u)
      M.compose(new THREE.Vector3(k * (13 + r * 13), -4.4 + r * 1.2, -26 + i * 1.15), Q, new THREE.Vector3(0.14, 0.14, 1 + r * 2.6))
      im.setMatrixAt(i, M); im.setColorAt(i, C.set(['#7a3cff', '#ff4f9a', '#2fb8ff', '#ffb23d'][i % 4]).multiplyScalar(0.55))
    }
    grup.add(im); buang.push(im.geometry, im.material, im)
  }
  return {
    grup, gawang, pendar: peng,
    /** geser gawang dan tameng menuju keadaannya; u = porsi gerak 0..1 */
    atur(lebar, tameng, u, t) {
      gawang.forEach((g, s) => {
        g.lebar += (lebar[s] - g.lebar) * u; g.tampil += ((tameng[s] ? 1 : 0) - g.tampil) * u
        for (const m of g.isian) m.scale.x = -m.userData.k * Math.max(0.001, GAWANG_LEBAR - g.lebar)
        g.bibir.scale.x = g.lampu.scale.x = g.lebar; g.lampu.scale.x = g.lebar / GAWANG; g.tameng.scale.x = g.lebar
        g.tameng.visible = g.tampil > 0.01; g.tameng.material.opacity = g.tampil * (0.72 + Math.sin(t * 6) * 0.12)
      })
    },
    dispose() { for (const x of buang) x.dispose?.() },
  }
}

const profil = [[0, 0.02], [0.93, 0.02], [1, 0.08], [1, 0.25], [0.95, 0.33], [0.8, 0.36], [0.62, 0.3], [0.5, 0.31], [0.44, 0.42], [0.41, 0.72], [0.43, 0.86], [0.38, 0.97], [0.26, 1.02], [0, 1.03]]
let geoPemukul
/** pemukul (jari-jari 1, diskalakan) dengan avatar di puncak gagangnya */
export function buatPemukul(sisi, avatar, saya) {
  geoPemukul ??= new THREE.LatheGeometry(profil.map((p) => new THREE.Vector2(...p)), 40)
  const g = new THREE.Group(), c = new THREE.Color(['#d4082c', '#0068c9'][sisi]) // lebih pekat dari warna timnya: lampu meja membuatnya pudar
  const m = new THREE.Mesh(geoPemukul, new THREE.MeshStandardMaterial({ color: c, roughness: 0.34, metalness: 0, emissive: c, emissiveIntensity: 0.1, envMapIntensity: 0.7 })); m.castShadow = true
  const cincin = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 8, 48).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: saya ? '#ffffff' : c.clone().lerp(new THREE.Color('#fff'), 0.35), toneMapped: false })); cincin.position.y = 0.345
  const peta = kanvas(128, 128, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.font = '78px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#111'; x.fillText(avatar, 64, 70) })
  const muka = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: peta, transparent: true, toneMapped: false })); muka.position.y = 1.045
  g.add(m, cincin, muka)
  g.userData = { muka, buang: () => { peta.dispose(); for (const x of [m, cincin, muka]) x.material.dispose(); cincin.geometry.dispose(); muka.geometry.dispose() } }
  return g
}

export function buatKeping() {
  const g = new THREE.Group()
  const badan = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.97, 0.2, 40).translate(0, 0.13, 0), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffcf33', emissiveIntensity: 0.55, roughness: 0.35 })); badan.castShadow = true
  const cincin = new THREE.Mesh(new THREE.RingGeometry(R * 0.56, R * 0.72, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d98200' })); cincin.position.y = 0.235
  const tanda = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.7, 0.07).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d98200' })); tanda.position.y = 0.236
  g.add(badan, cincin, tanda)
  g.userData.buang = () => { for (const x of g.children) if (x.isMesh) { x.geometry.dispose(); x.material.dispose() } }
  return g
}

/** keping kejutan: lambang putih di atas warna jenisnya */
export function lambang(jenis) {
  return kanvas(256, 256, (c) => {
    c.fillStyle = JENIS[jenis]; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.fill()
    c.lineWidth = 12; c.strokeStyle = '#fff'; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke()
    c.strokeStyle = c.fillStyle = '#141a33'; c.lineWidth = 18; c.lineCap = c.lineJoin = 'round'
    c.beginPath()
    if (jenis === 'ganda') { c.arc(98, 142, 36, 0, 7); c.fill(); c.beginPath(); c.arc(160, 108, 36, 0, 7); c.fill() }
    else if (jenis === 'lebar') { c.moveTo(58, 128); c.lineTo(198, 128); c.moveTo(86, 98); c.lineTo(56, 128); c.lineTo(86, 158); c.moveTo(170, 98); c.lineTo(200, 128); c.lineTo(170, 158); c.stroke() }
    else if (jenis === 'besar') { c.arc(128, 128, 62, 0, 7); c.stroke(); c.beginPath(); c.arc(128, 128, 26, 0, 7); c.fill() }
    else { c.moveTo(128, 60); c.lineTo(184, 82); c.lineTo(184, 128); c.quadraticCurveTo(180, 176, 128, 200); c.quadraticCurveTo(76, 176, 72, 128); c.lineTo(72, 82); c.closePath(); c.fill() }
  })
}
