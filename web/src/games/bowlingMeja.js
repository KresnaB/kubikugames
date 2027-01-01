// Jalur bowling: papan kayu, selokan, lampu tepi, kotak pin, mural, papan nama, mesin penyusun, dan pin. Warnanya mengikuti arena.
// Satuan meter; ukurannya sama dengan src/games/bowling_fisika.rs. Jalur pemain i ada di x = i * JARAK.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LEBAR, TEPI, SELOKAN, DALAM, UJUNG, titik } from './bowlingFisika.js'

const PI = Math.PI
export const JARAK = 1.9, DEPAN = 5.4, PANEL = -17.72
const kanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
let bibit = 1
const acak = (a = 0, b = 1) => { bibit = (bibit * 16807) % 2147483647; return a + (b - a) * (bibit / 2147483647) }

/** papan kayu 39 bilah dengan titik, panah bidik, dan tempat pin; atas kanvas = ujung pin */
function gambarPapan(a, W, H) {
  const [c, x] = kanvas(W, H), b = 39, w = W / b, m = H / -UJUNG; bibit = 9
  const A = new THREE.Color(a.papan[0]), B = new THREE.Color(a.papan[1]), C = new THREE.Color()
  for (let i = 0; i < b; i++) {
    for (let y = -acak(0, H * 0.2); y < H; ) { const l = acak(H * 0.1, H * 0.24); x.fillStyle = `#${C.copy(A).lerp(B, acak(0, 0.55)).getHexString()}`; x.fillRect(i * w, y, w + 1, l); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i * w, y, w, 1.5); y += l }
    for (let k = 0; k < 7; k++) { x.strokeStyle = `rgba(${acak() < 0.5 ? '255,255,255' : '0,0,0'},.05)`; x.lineWidth = 1; const u = i * w + acak(0, w); x.beginPath(); x.moveTo(u, 0); x.lineTo(u + acak(-1, 1), H); x.stroke() }
    x.fillStyle = 'rgba(0,0,0,.13)'; x.fillRect(i * w, 0, 1, H)
  }
  const gelap = new THREE.Color(a.papan[1]).multiplyScalar(0.28).getStyle(), letak = (z) => H + z * m
  x.fillStyle = gelap
  for (let i = -3; i <= 3; i++) { const u = W / 2 + i * 5 * w, v = letak(-4.6 + Math.abs(i) * 0.32); x.beginPath(); x.moveTo(u, v - m * 0.17); x.lineTo(u + w * 0.62, v); x.lineTo(u - w * 0.62, v); x.fill() }
  for (const i of [-14, -11, -8, -5, -2, 2, 5, 8, 11, 14]) { x.beginPath(); x.ellipse(W / 2 + i * w, letak(-2.1), w * 0.3, m * 0.02, 0, 0, 7); x.fill() }
  for (let i = 0; i < 10; i++) { const [p, z] = titik(i); x.beginPath(); x.ellipse(W / 2 + (p / (LEBAR * 2)) * W, letak(z), W * 0.027, m * 0.028, 0, 0, 7); x.globalAlpha = 0.4; x.fill(); x.globalAlpha = 1 }
  // kilap di tengah (lapisan minyak)
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(0.3, 'rgba(255,255,255,.05)'); g.addColorStop(0.7, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,.16)'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  return c
}
const PROFIL = [[0, 2.58], [1.9, 3.59], [5.7, 4.96], [8.57, 5.73], [11.43, 6.05], [14.9, 5.8], [18.4, 4.7], [20.4, 3.72], [21.9, 3.14], [22.5, 2.9], [23.1, 2.72], [23.8, 2.5], [24.5, 2.38], [25.1, 2.3], [25.8, 2.3], [27.6, 2.37], [29.8, 2.66], [32.1, 3.06], [34.3, 3.23], [36.2, 2.95], [37.4, 2.05], [38, 0.8], [38.1, 0]]
/** pin: titik nolnya di titik berat (14,7 cm dari dasar) seperti di server */
function bentukPin(a, n) {
  const g = new THREE.LatheGeometry([[0, 0], ...PROFIL].map(([h, r], i) => new THREE.Vector2(i ? r / 100 : 0, h / 100 - 0.147)), n).toNonIndexed()
  const p = g.attributes.position, c = new Float32Array(p.count * 3), W = new THREE.Color(a.pin[0]), G = new THREE.Color(a.pin[1])
  for (let i = 0; i < p.count; i += 3) { const h = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 + 0.147, w = (h > 0.219 && h < 0.2315) || (h > 0.2445 && h < 0.2585) ? G : W; for (let k = 0; k < 3; k++) w.toArray(c, (i + k) * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g
}

export function buatMeja({ n, arena: a, low }) {
  const group = new THREE.Group(), buang = [], punya = (o) => (buang.push(o), o)
  const tekstur = (c, an = 4) => { const t = punya(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = an; return t }
  const std = (o) => punya(new THREE.MeshStandardMaterial(o)), dasar = (o) => punya(new THREE.MeshBasicMaterial(o))
  const jala = (g, m, ke = group) => { const o = new THREE.Mesh(punya(g), m); ke.add(o); return o }
  const semua = (buat) => { const l = Array.from({ length: n }, (_, i) => buat(i * JARAK, i)).flat(), g = mergeGeometries(l); l.forEach((o) => o.dispose()); return g }
  const lebar = n * JARAK, tengah = ((n - 1) * JARAK) / 2, P = -UJUNG, seg = low ? 14 : 22

  // ----- papan: agak tembus supaya pantulan pin, bola, dan mural di bawahnya terlihat -----
  const mPapan = std({ map: tekstur(gambarPapan(a, low ? 512 : 1024, low ? 2048 : 4096), 16), roughness: 0.3, envMapIntensity: 0.35, transparent: true, opacity: 0.8 })
  const papan = jala(semua((x) => new THREE.PlaneGeometry(LEBAR * 2, P).rotateX(-PI / 2).translate(x, 0, -P / 2)), mPapan); papan.receiveShadow = true; papan.renderOrder = 1
  // ----- lantai ancang-ancang -----
  const t = tekstur(gambarPapan(a, 512, 1024), 8); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(lebar / 1.05 + 1, 0.22); t.offset.y = 0.4
  const depan = jala(new THREE.PlaneGeometry(lebar + 1.6, DEPAN).rotateX(-PI / 2).translate(tengah, -0.002, DEPAN / 2), std({ map: t, color: '#d8d2cc', roughness: 0.4, envMapIntensity: 0.3 })); depan.receiveShadow = true
  jala(new THREE.BoxGeometry(lebar + 1.6, 0.5, 0.05).translate(tengah, -0.253, 0), std({ color: a.pembatas, roughness: 0.7 }))
  jala(new THREE.PlaneGeometry(lebar + 1.6, 0.035).rotateX(-PI / 2).translate(tengah, 0.002, 0.03), dasar({ color: a.led[1] }))
  // ----- selokan, pembatas, lampu tepi -----
  const mBatas = std({ color: a.pembatas, roughness: 0.55, envMapIntensity: 0.5 })
  jala(semua((x) => [-1, 1].map((s) => new THREE.CylinderGeometry(0.1195, 0.1195, P, low ? 7 : 11, 1, true, PI / 2, PI).rotateX(-PI / 2).scale(1, DALAM / 0.1195 + 0.25, 1).translate(x + s * SELOKAN, 0, -P / 2))), std({ color: new THREE.Color(a.pembatas).multiplyScalar(0.55), roughness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.6 }))
  const b = JARAK - TEPI * 2
  const tiang = []; for (let i = 0; i <= n; i++) tiang.push(new RoundedBoxGeometry(b, 0.34, P + 0.9, 2, 0.03).translate((i - 0.5) * JARAK, -0.12, -(P + 0.9) / 2 - 0.01))
  jala(mergeGeometries(tiang), mBatas); tiang.forEach((g) => g.dispose())
  for (const s of [0, 1]) jala(semua((x) => new THREE.BoxGeometry(0.022, 0.012, P - 1.6).translate(x + (s ? 1 : -1) * (TEPI + 0.035), 0.053, -(P - 1.6) / 2)), dasar({ color: new THREE.Color(a.led[s]).multiplyScalar(1.25) }))
  // ----- kotak pin -----
  const mKotak = std({ color: '#191a22', roughness: 0.6, envMapIntensity: 0.3 })
  jala(semua((x) => [new THREE.BoxGeometry(0.04, 0.66, 2.5).translate(x - TEPI - 0.011, 0.3, -18.97), new THREE.BoxGeometry(0.04, 0.66, 2.5).translate(x + TEPI + 0.011, 0.3, -18.97)]), mKotak)
  const [cb, xb] = kanvas(64, 128), gb = xb.createLinearGradient(0, 0, 0, 128); gb.addColorStop(0, '#050509'); gb.addColorStop(0.55, '#23263a'); gb.addColorStop(1, '#0a0a10'); xb.fillStyle = gb; xb.fillRect(0, 0, 64, 128)
  jala(semua((x) => new THREE.PlaneGeometry(TEPI * 2, 1.05).translate(x, 0.14, -20.2)), dasar({ map: tekstur(cb), color: '#ffffff' }))
  jala(semua((x) => new THREE.PlaneGeometry(TEPI * 2, 1.1).rotateX(-PI / 2).translate(x, -0.33, -19.75)), dasar({ color: '#08080c' }))
  jala(new THREE.BoxGeometry(lebar, 0.03, 2.5).translate(tengah, 0.64, -18.97), mKotak)
  jala(semua((x) => new THREE.BoxGeometry(TEPI * 2 - 0.1, 0.02, 0.05).translate(x, 0.615, PANEL - 0.1)), dasar({ color: '#fff7e6' }))
  // ----- mural dan bingkainya -----
  // satu gambar utuh per beberapa jalur, jadi tulisannya tidak pernah terpotong
  const TM = 1.72, kali = Math.max(1, Math.round(lebar / 4.75)), tm0 = low ? 384 : 640, [cm, xm] = kanvas(Math.round((tm0 * lebar) / kali / TM), tm0); a.mural(xm, cm.width, cm.height)
  const tm = tekstur(cm, 8); tm.wrapS = THREE.RepeatWrapping; tm.repeat.x = kali
  const mMural = dasar({ map: tm, color: '#e9e9e9' }); jala(new THREE.PlaneGeometry(lebar, TM).translate(tengah, 0.64 + TM / 2, PANEL), mMural)
  jala(mergeGeometries([new THREE.BoxGeometry(lebar + 0.1, 0.05, 0.08).translate(tengah, 0.64, PANEL + 0.02), new THREE.BoxGeometry(lebar + 0.1, 0.05, 0.08).translate(tengah, 0.64 + TM, PANEL + 0.02)]), dasar({ color: new THREE.Color(a.led[0]).multiplyScalar(1.2) }))
  jala(new THREE.BoxGeometry(lebar + 0.3, TM + 0.5, 2.5).translate(tengah, 0.66 + (TM + 0.5) / 2, PANEL - 1.27), mBatas)
  // pantulan mural di papan
  const gPantul = new THREE.PlaneGeometry(lebar, TM), pudar = [0, 1, 2, 3].flatMap((i) => [1, 1, 1, gPantul.attributes.position.getY(i) < 0 ? 0.5 : 0]); gPantul.setAttribute('color', new THREE.Float32BufferAttribute(pudar, 4)) // makin jauh makin pudar
  jala(gPantul.scale(1, -1, 1).translate(tengah, -0.64 - TM / 2, PANEL), dasar({ map: tm, color: '#8a8a8a', side: THREE.BackSide, transparent: true, vertexColors: true, depthWrite: false })).renderOrder = -1
  // ----- papan nama -----
  const nama = Array.from({ length: n }, (_, i) => { const [c, x] = kanvas(512, 112), tx = tekstur(c, 4); jala(new RoundedBoxGeometry(1.62, 0.4, 0.06, 2, 0.03).translate(i * JARAK, 2.62, PANEL + 0.06), mKotak); jala(new THREE.PlaneGeometry(1.54, 0.337).translate(i * JARAK, 2.62, PANEL + 0.094), dasar({ map: tx })); return { c, x, tx, isi: '' } })
  const tulisNama = (i, ikon, teks, nilai, aktif) => {
    const o = nama[i], k = `${ikon}|${teks}|${nilai}|${aktif}`; if (o.isi === k) return; o.isi = k
    const { x } = o; x.fillStyle = aktif ? '#2a2352' : '#0d0e18'; x.fillRect(0, 0, 512, 112); x.fillStyle = aktif ? '#ffd23d' : '#4a4f70'; x.fillRect(0, 104, 512, 8)
    x.textBaseline = 'middle'; x.font = '62px sans-serif'; x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText(ikon, 14, 56)
    x.font = '800 50px "Helvetica Neue", Arial, sans-serif'; x.fillText(teks, 96, 56, 280); x.textAlign = 'right'; x.fillStyle = '#ffd23d'; x.font = '900 62px "Helvetica Neue", Arial, sans-serif'; x.fillText(nilai, 498, 56); o.tx.needsUpdate = true
  }
  // ----- mesin penyusun -----
  const gBar = mergeGeometries([new RoundedBoxGeometry(TEPI * 2 - 0.04, 0.16, 0.05, 2, 0.02).translate(0, 0.1, 0), new THREE.BoxGeometry(0.03, 0.62, 0.03).translate(-0.6, 0.46, 0), new THREE.BoxGeometry(0.03, 0.62, 0.03).translate(0.6, 0.46, 0)].map((g) => g.index ? g.toNonIndexed() : g)); punya(gBar)
  const mBar = std({ color: a.led[0], roughness: 0.35, metalness: 0.3 }), gRak = mergeGeometries([new THREE.BoxGeometry(1.3, 0.05, 1.1).toNonIndexed(), ...Array.from({ length: 10 }, (_, i) => { const [x, z] = titik(i); return new THREE.CylinderGeometry(0.062, 0.05, 0.08, 10, 1, true).toNonIndexed().translate(x, -0.05, z + 18.684) })]); punya(gRak)
  const mRak = std({ color: '#5b6074', roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide })
  const mesin = Array.from({ length: n }, (_, i) => { const bar = new THREE.Mesh(gBar, mBar), rak = new THREE.Mesh(gRak, mRak); bar.position.set(i * JARAK, 0.7, -17.9); rak.position.set(i * JARAK, 1, -18.684); bar.visible = rak.visible = false; group.add(bar, rak); return { bar, rak } })
  // ----- pin dan pantulannya -----
  const gPin = punya(bentukPin(a, seg)), mPin = std({ vertexColors: true, roughness: 0.22, envMapIntensity: 0.75, emissive: a.pinNyala ?? '#ffffff', emissiveIntensity: a.pinNyala ? 0.45 : 0.08 })
  const pin = new THREE.InstancedMesh(gPin, mPin, n * 10); pin.frustumCulled = false; pin.castShadow = true; pin.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(pin)
  const cermin = new THREE.InstancedMesh(gPin, dasar({ vertexColors: true, color: '#b9b9b9' }), n * 10); cermin.scale.y = -1; cermin.frustumCulled = false; group.add(cermin)
  const [cs, xs] = kanvas(64, 64), gs = xs.createRadialGradient(32, 32, 3, 32, 32, 31); gs.addColorStop(0, 'rgba(0,0,0,.75)'); gs.addColorStop(0.4, 'rgba(0,0,0,.4)'); gs.addColorStop(1, 'rgba(0,0,0,0)'); xs.fillStyle = gs; xs.fillRect(0, 0, 64, 64)
  const teduh = new THREE.InstancedMesh(punya(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), dasar({ map: tekstur(cs), transparent: true, depthWrite: false }), n * 11); teduh.frustumCulled = false; teduh.renderOrder = 2; group.add(teduh)

  // ----- cahaya -----
  const langit = new THREE.HemisphereLight(...a.hemi), sun = new THREE.DirectionalLight(...a.sinar); group.add(langit, sun, sun.target)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 512 : 1024); Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.6, near: 1, far: 16 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01; sun.shadow.radius = 3
  const sorot = (x) => { sun.position.set(x - 1.6, 6.4, -13.2); sun.target.position.set(x, 0, -18.7); sun.target.updateMatrixWorld() }
  sorot(0)
  return { group, pin, cermin, teduh, mesin, tulisNama, sorot, lebar, tengah, dispose() { buang.forEach((o) => o.dispose()); pin.dispose(); cermin.dispose(); teduh.dispose(); sun.shadow.map?.dispose(); sun.dispose() } }
}
