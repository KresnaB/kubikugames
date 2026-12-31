// Mesin Gelinding Nekat (id dalam: gundu): menggambar papan (three.js) dan menjalankan fisika yang sama dengan server (gunduSim.js).
// Prediksi: tiap langkah 1/60 dtk input lokal langsung dipakai dan dikirim bernomor urut; saat snapshot datang,
// dunia dimuat dari snapshot lalu input yang belum dipakai server diputar ulang. Selisihnya diluruhkan pelan.
import * as THREE from 'three'
import { Bits, nameTag } from './kartEngine.js'
import { bake, ball, box, cone, cyl, rbox, toon, torus } from './kartModels.js'
import { THEMES } from './kartThemes.js'
import { TEMA, MOTIF, SALURAN } from './gunduTema.js'
import { buatBola, batuGeo, durianGeo, mataGeo, TINT } from './gunduBola.js'
import { sim, BALL, MAIN, PECAH, SELESAI, PIPA } from './gunduSim.js'
import wasmUrl from '../assets/gundu/gundu.wasm?url'

const STEP = 1 / 60, PI = Math.PI, INK = '#1b1430'
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), MX = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0)
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const lerp = (a, b, t) => a + (b - a) * t
const PARTY = ['#ff5a5f', '#ffc928', '#3fd6f2', '#ff5fb0', '#2fce6b', '#fffdf5']
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }

export function kanvasTex(w, h, f, aniso = 4) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  f(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  return t
}
const motifTex = ([dasar, motif], jenis, aniso) => kanvasTex(256, 256, (g) => { g.fillStyle = dasar; g.fillRect(0, 0, 256, 256); g.fillStyle = g.strokeStyle = motif; g.globalAlpha = 0.42; g.lineWidth = 5; MOTIF[jenis](g) }, aniso)

/** apa pun yang berada di antara kamera dan bola dibuat berlubang-lubang, jadi bola tetap terlihat di bawah lintasan bertumpuk */
export const uBola = { value: new THREE.Vector3(0, 0, -1e4) }
/** lubang golf: lantai di lingkaran ini benar-benar bolong (x, y, z, jari-jari; 0 = tidak ada) */
export const uLubang = { value: new THREE.Vector4(0, 0, 0, 0) }
export function tembus(m) {
  const lama = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    lama.call(m, s, r)
    s.uniforms.uBola = uBola
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBola;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 P = -vViewPosition; float t = dot(P, uBola) / dot(uBola, uBola);
        if (t < .85 && dot(P - uBola, viewMatrix[1].xyz) > .45) { float d = length(P - uBola * t); vec2 q = mod(floor(gl_FragCoord.xy), 2.);
          if ((1. - smoothstep(1.1, 2.2, d)) * .97 > (q.x + 2. * mod(q.x + q.y, 2.) + .5) / 4.) discard; } }`)
  }
  m.customProgramCacheKey = () => 'tembus' + lama.toString().length
  return m
}

/** lantai bertekstur dengan garis tepi per petak (vE = posisi & setengah ukuran petak) */
function lantaiMat(map, tepi, o = {}, petak = 1) {
  const m = new THREE.MeshLambertMaterial({ map, ...o })
  m.onBeforeCompile = (s) => {
    s.uniforms.tepi = { value: new THREE.Color(tepi) }; s.uniforms.uPetak = { value: petak }; s.uniforms.uLubang = uLubang
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aE; varying vec4 vE; varying vec3 vDunia;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aE; vDunia = (modelMatrix * vec4(position, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vE; varying vec3 vDunia; uniform vec3 tepi; uniform float uPetak; uniform vec4 uLubang;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (abs(vDunia.y - uLubang.y) < .3 && distance(vDunia.xz, uLubang.xz) < uLubang.w) discard;
float dE = min(vE.z - abs(vE.x), vE.w - abs(vE.y)); vec2 gP = vMapUv * 2., gW = fwidth(gP) * 1.2, gL = abs(fract(gP - .5) - .5);
      diffuseColor.rgb *= 1. - .3 * uPetak * (1. - min(smoothstep(.022, .022 + gW.x, gL.x), smoothstep(.022, .022 + gW.y, gL.y)));
      float wE = max(.02, fwidth(dE) * .75); diffuseColor.rgb = mix(tepi, diffuseColor.rgb, smoothstep(.15 - wE, .15 + wE, dE));`)
  }
  return tembus(m)
}

/** dinding balok: menggelap ke bawah sampai menyatu dengan jurang, bergaris tiap 2 satuan supaya ketinggiannya terbaca (vE.x = tinggi, vE.y = jarak dari puncak) */
function balokMat(warna, jurang, dasar) {
  // sisi lantai berada tepat di bidang yang sama: dinding didorong ke belakang supaya keduanya tidak berebut (berkedip)
  const m = new THREE.MeshLambertMaterial({ color: warna, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })
  m.onBeforeCompile = (s) => {
    // warna jurang dicampur sesudah konversi warna, seperti kabut
    s.uniforms.jurang = { value: new THREE.Color(jurang).convertLinearToSRGB() }; s.uniforms.dasar = { value: dasar }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aE; varying vec4 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aE;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vE; uniform vec3 jurang; uniform float dasar;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float gB = abs(fract(vE.x * .5) - .5) * 2.; diffuseColor.rgb *= (1. - .14 * smoothstep(1. - .06 - fwidth(vE.x) * .7, 1. - .03, gB)) * mix(1., .78, clamp(vE.y / 16., 0., 1.));`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
      gl_FragColor.rgb = mix(jurang, gl_FragColor.rgb, smoothstep(0., 13., vE.x - dasar));`)
  }
  return tembus(m)
}

/** kumpulan segitiga: atas (bertekstur) atau badan (berwarna) */
class Jala {
  constructor() { this.p = []; this.n = []; this.u = []; this.e = []; this.i = [] }
  quad(a, b, c, d, n, uv, e) {
    const o = this.p.length / 3
    this.p.push(...a, ...b, ...c, ...d)
    for (let k = 0; k < 4; k++) this.n.push(...n)
    this.u.push(...uv.flat()); this.e.push(...e.flat())
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  get kosong() { return !this.i.length }
  geo() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aE', new THREE.Float32BufferAttribute(this.e, 4))
    g.setIndex(this.i)
    return g
  }
}
const arr = (v) => [v.x, v.y, v.z]
/** tambahkan satu benda padat ke jala `atas` dan `badan`; m = posisi dunia, arah = arah ban berjalan */
function rakit(s, m, atas, badan, arah = null) {
  const at = (x, y, z) => arr(V.set(x, y, z).applyMatrix4(m)), nm = (x, y, z) => arr(V.set(x, y, z).transformDirection(m))
  const c = new THREE.Vector3().setFromMatrixPosition(m), [hx, hy, hz] = s.h
  // uv mengikuti koordinat dunia supaya motif menyambung antar petak
  const uv = (x, z) => { V2.set(x, 0, z).transformDirection(m); const l = Math.hypot(x, z), a = c.x + (l ? V2.x * l : 0), b = c.z + (l ? V2.z * l : 0); return arah ? [(a * arah[1] - b * arah[0]) / 2, (a * arah[0] + b * arah[1]) / 2] : [a / 4, -b / 4] }
  if (s.k === 'cyl') {
    const K = 40, top = nm(0, 1, 0)
    for (let i = 0; i < K; i++) {
      const [a, b] = [i, i + 1].map((q) => (q / K) * PI * 2), [ax, az, bx, bz] = [Math.cos(a) * hx, Math.sin(a) * hx, Math.cos(b) * hx, Math.sin(b) * hx]
      const o = atas.p.length / 3
      atas.p.push(...at(0, hy, 0), ...at(bx, hy, bz), ...at(ax, hy, az)); atas.n.push(...top, ...top, ...top)
      atas.u.push(...uv(0, 0), ...uv(bx, bz), ...uv(ax, az)); atas.e.push(0, 0, hx, 99, hx, 0, hx, 99, hx, 0, hx, 99); atas.i.push(o, o + 1, o + 2)
      const n = nm(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2))
      badan.quad(at(ax, -hy, az), at(ax, hy, az), at(bx, hy, bz), at(bx, -hy, bz), n, [[0, 0], [0, 1], [1, 1], [1, 0]], Array(4).fill([0, 0, 9, 9]))
    }
    return
  }
  atas.quad(at(-hx, hy, hz), at(hx, hy, hz), at(hx, hy, -hz), at(-hx, hy, -hz), nm(0, 1, 0), [uv(-hx, hz), uv(hx, hz), uv(hx, -hz), uv(-hx, -hz)], [[-hx, hz, hx, hz], [hx, hz, hx, hz], [hx, -hz, hx, hz], [-hx, -hz, hx, hz]])
  const F = [[[-hx, hz], [hx, hz], [0, 0, 1]], [[hx, hz], [hx, -hz], [1, 0, 0]], [[hx, -hz], [-hx, -hz], [0, 0, -1]], [[-hx, -hz], [-hx, hz], [-1, 0, 0]]]
  for (const [[ax, az], [bx, bz], n] of F) badan.quad(at(ax, -hy, az), at(bx, -hy, bz), at(bx, hy, bz), at(ax, hy, az), nm(...n), [[0, 0], [1, 0], [1, 1], [0, 1]], Array(4).fill([0, 0, 9, 9]))
}

const tepiPita = (s) => { const n = s.p.length / 3 / s.m, l = []; for (const j of [0, s.m - 1]) for (let i = 0; i < n - 1; i++) for (const q of [i, i + 1]) l.push(...s.p.slice((q * s.m + j) * 3, (q * s.m + j) * 3 + 3)); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l, 3)) }
/** permukaan melengkung dari kisi titik fisika: atas bertekstur, badan setebal `tebal` di bawahnya; pagar = kisi 4 kolom */
function rakitPita(s, atas, badan, tebal = 0.5, bukit = null) {
  const m = s.m, n = s.p.length / 3 / m, P = (i, j) => new THREE.Vector3().fromArray(s.p, (i * m + j) * 3)
  const nol = Array(4).fill([0, 0, 9, 9]), datar = [[0, 0], [1, 0], [1, 1], [0, 1]]
  const sisi = (j, a, b, c, d) => { const N = V.copy(b).sub(a).cross(V2.copy(c).sub(a)).normalize(); j.quad(arr(a), arr(b), arr(c), arr(d), arr(N), datar, nol) }
  if (s.role === 'rel') {
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) sisi(j === 1 ? atas : badan, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1))
    sisi(badan, P(0, 0), P(0, 1), P(0, 2), P(0, 3)); sisi(badan, P(n - 1, 3), P(n - 1, 2), P(n - 1, 1), P(n - 1, 0))
    return
  }
  const N = [], tutup = P(0, 0).distanceTo(P(n - 1, 0)) < 0.01 // corong: baris awal = baris akhir
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = P(tutup && i === n - 1 ? 1 : Math.min(n - 1, i + 1), j).sub(P(tutup && i === 0 ? n - 2 : Math.max(0, i - 1), j)), b = P(i, Math.min(m - 1, j + 1)).sub(P(i, Math.max(0, j - 1)))
    N.push(a.cross(b).normalize())
  }
  if (bukit) {
    // bukit: motif mengikuti koordinat dunia; "tajam" = tiap bidang punya arah sendiri
    const w = (m && P(0, m - 1).x - P(0, 0).x) / 2, l = (P(n - 1, 0).z - P(0, 0).z) / 2, cx = P(0, 0).x + w, cz = P(0, 0).z + l
    const uv = (p) => [p.x / 4, -p.z / 4], e = (p) => [p.x - cx, p.z - cz, w, l]
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) for (const t of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) {
      const o = atas.p.length / 3, q = t.map(([a, b]) => P(a, b)), f = new THREE.Vector3().subVectors(q[1], q[0]).cross(V2.subVectors(q[2], q[0])).normalize()
      t.forEach(([a, b], k) => { atas.p.push(...arr(q[k])); atas.n.push(...arr(bukit.tajam ? f : N[a * m + b])); atas.u.push(...uv(q[k])); atas.e.push(...e(q[k])) })
      atas.i.push(o, o + 1, o + 2)
    }
    return
  }
  // titik bersama supaya lengkungnya halus
  const o = atas.p.length / 3, B = (i, j) => P(i, j).addScaledVector(N[i * m + j], -tebal)
  let jauh = 0
  for (let i = 0; i < n; i++) {
    if (i) jauh += P(i, m >> 1).distanceTo(P(i - 1, m >> 1))
    const lebar = [0]
    for (let j = 1; j < m; j++) lebar.push(lebar[j - 1] + P(i, j).distanceTo(P(i, j - 1)))
    const w = lebar[m - 1] / 2
    for (let j = 0; j < m; j++) { atas.p.push(...arr(P(i, j))); atas.n.push(...arr(N[i * m + j])); atas.u.push((w - lebar[j]) / 4, jauh / 4); atas.e.push(w - lebar[j], 0, w, 99) }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) { const a = o + i * m + j; atas.i.push(a, a + m, a + m + 1, a, a + m + 1, a + 1); sisi(badan, B(i, j + 1), B(i + 1, j + 1), B(i + 1, j), B(i, j)) }
    sisi(badan, B(i, 0), B(i + 1, 0), P(i + 1, 0), P(i, 0)); sisi(badan, P(i, m - 1), P(i + 1, m - 1), B(i + 1, m - 1), B(i, m - 1))
  }
  if (!tutup) for (let j = 0; j < m - 1; j++) { sisi(badan, B(0, j), P(0, j), P(0, j + 1), B(0, j + 1)); sisi(badan, B(n - 1, j + 1), P(n - 1, j + 1), P(n - 1, j), B(n - 1, j)) }
}

/** dinding keliling dari fisika: pasangan titik bawah-atas */
function rakitBadan(s, j) {
  const n = s.p.length / 6, P = (i, k) => [s.p[(i * 2 + k) * 3], s.p[(i * 2 + k) * 3 + 1] + k * 0.09, s.p[(i * 2 + k) * 3 + 2]] // dinding fisika sedikit di bawah tepi
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1)], x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z)
    if (l < 1e-3) continue
    j.quad(a, b, c, d, [-z / l, 0, x / l], [[0, 0], [1, 0], [1, 1], [0, 1]], [[a[1], d[1] - a[1], 0, 0], [b[1], c[1] - b[1], 0, 0], [c[1], 0, 0, 0], [d[1], 0, 0, 0]])
  }
}
const MIRING = PI / 4 // kamera melihat papan dari sudut (+x, +z): lintasan menurun mendekati kamera

export class GunduEngine {
  constructor(canvas, myId, cb = {}) {
    this.canvas = canvas
    this.myId = myId
    this.cb = cb // kirim(seq, daftar), hud(objek), sfx(nama, laju), kejadian(nama)
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = !this.low
    this.maxPr = Math.min(devicePixelRatio || 1, this.low ? 1.6 : 2)
    this.pr = Math.min(this.maxPr, this.low ? 1.3 : 1.75)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(30, 1, 2, 420)
    this.hemi = new THREE.HemisphereLight()
    this.sun = new THREE.DirectionalLight()
    if (!this.low) {
      this.sun.castShadow = true
      this.sun.shadow.mapSize.set(2048, 2048)
      const c = this.sun.shadow.camera
      c.left = c.bottom = -30; c.right = c.top = 30; c.near = 5; c.far = 130
      this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.04
    }
    this.bits = new Bits(this.low ? 160 : 360)
    this.scene.add(this.hemi, this.sun, this.sun.target, this.bits.im)
    this.input = [0, 0]
    this.yaw = this.yawWant = MIRING; this.zoom = 1; this.jauh = 1
    this.phase = 'pick'; this.t = 0; this.acc = 0; this.shake = 0
    this.look = new THREE.Vector3(); this.last = performance.now(); this.accT = 0; this.frames = 0
    this.balls = []; this.world = null; this.ready = false
    this.seq = 1; this.antre = []; this.out = []
    this.resize()
    r.setAnimationLoop(() => this.frame())
  }
  async init() { this.sim = await sim(await (await fetch(wasmUrl)).arrayBuffer()); this.ready = true }

  // ---------- papan ----------
  setMap(peta, run, players) {
    const sig = `${peta.id}:${run}:${players.map((p) => p.id + '.' + p.skin).join()}`
    if (!this.ready || sig === this.sig) return
    const same = this.mapId === peta.id && this.world
    this.sig = sig; this.run = run; this.peta = peta
    this.meta = this.sim.mulai(peta, players.length)
    if (!same) { this.bongkar(); this.bangun(peta) }
    this.mapId = peta.id
    this.poses = this.sim.poses().slice(); this.posesOld = this.poses.slice()
    this.setBalls(players)
    this.antre = []; this.out = []; this.acc = 0
    this.gemOn = this.meta.permata.map(() => 1)
    this.baca(); this.prev = this.cur.slice()
    for (const b of this.balls) { b.err.set(0, 0, 0); b.st = MAIN; b.dia = 0 }
    this.kamera(1, true)
  }
  own(x) { this.sampah.push(x); return x }
  mesh(geo, mat, shadow = true, parent = this.world) {
    const m = new THREE.Mesh(this.own(geo), mat)
    m.castShadow = shadow && !this.low; m.receiveShadow = true
    parent.add(m)
    return m
  }
  bongkar() {
    if (!this.world) return
    this.scene.remove(this.world)
    this.sampah.forEach((x) => x.dispose())
    this.world = null
  }
  warnaCh(c) { return SALURAN[(c?.charCodeAt(0) ?? 97) % SALURAN.length] }
  cariTema(peta) { return TEMA[peta.theme] ?? TEMA.pekarangan }
  bangun(peta) {
    this.sampah = []
    const W = (this.world = new THREE.Group())
    this.scene.add(W)
    const T = (this.tema = this.cariTema(peta)), th = THEMES[T.latar], own = (x) => this.own(x), aniso = this.low ? 2 : 8
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2] * (th.night ? 1.05 : 0.95)
    this.sun.color.set(th.sun[0]); this.sun.intensity = th.sun[1] * (th.night ? 1 : 0.85)
    this.sunDir = new THREE.Vector3(-0.45, 1, 0.35).normalize()
    const jurang = (this.jurang = T.kabut ? new THREE.Color(T.kabut) : new THREE.Color(th.sky[0]).lerp(new THREE.Color(T.sisi), 0.18).multiplyScalar(th.night ? 0.5 : 0.72)), dasar = this.meta.kill - 4
    this.scene.background = jurang
    this.scene.fog = new THREE.Fog(jurang, 42, 130)
    const mBalok = (this.mBalok = own(balokMat(new THREE.Color(T.sisi).multiplyScalar(th.night ? 1.5 : 1.12), jurang, dasar)))
    const mBadan = own(tembus(new THREE.MeshLambertMaterial({ color: T.sisi, polygonOffset: true, polygonOffsetFactor: 0.25, polygonOffsetUnits: 1 }))), mRel = own(tembus(new THREE.MeshLambertMaterial({ color: T.rel, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 }))), mTembok = own(tembus(new THREE.MeshLambertMaterial({ color: T.tembok })))
    const mTopTembok = own(tembus(new THREE.MeshLambertMaterial({ color: new THREE.Color(T.tembok).lerp(new THREE.Color('#ffffff'), 0.35) })))
    const tex = own(motifTex(T.lantai, T.motif, aniso))
    const esTex = own(kanvasTex(256, 256, (g) => { g.fillStyle = '#c8efff'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.lineCap = 'round'; for (const [x, y, l] of [[30, 60, 60], [140, 40, 80], [80, 150, 90], [190, 190, 40], [20, 230, 50]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.5); g.stroke() } }, aniso))
    const lemTex = own(kanvasTex(256, 256, T.pasir ? (g) => { g.fillStyle = T.pasir[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = T.pasir[1]; for (let i = 0; i < 420; i++) g.fillRect((i * 97.3) % 256, (i * 151.7) % 256, 2 + (i % 3), 2 + (i % 3)) } : (g) => { g.fillStyle = '#5a3a1c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#7a5228' : '#442a12'; g.beginPath(); g.ellipse((i * 97) % 256, (i * 61) % 256, 26 + (i % 4) * 8, 14 + (i % 3) * 6, 0, 0, 7); g.fill() } }, aniso))
    this.banTex = own(kanvasTex(128, 128, (g) => { g.fillStyle = '#3b4252'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffd23d'; g.beginPath(); g.moveTo(16, 92); g.lineTo(64, 40); g.lineTo(112, 92); g.lineTo(112, 64); g.lineTo(64, 12); g.lineTo(16, 64); g.fill() }, aniso))
    const mentalTex = own(kanvasTex(256, 256, (g) => { g.fillStyle = '#ff5fb0'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#ffd0ea'; g.lineWidth = 12; for (const x of [64, 192]) for (const y of [64, 192]) for (const q of [16, 42]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke() } }, aniso))
    const mAtas = { '': own(lantaiMat(tex, T.lantai[2], {}, T.petak ?? 1)), es: own(lantaiMat(esTex, '#5fb4e0')), lem: own(lantaiMat(lemTex, T.pasir?.[2] ?? '#2e1a08', {}, T.pasir ? 0 : 1)), ban: own(lantaiMat(this.banTex, '#ffd23d', {}, 0)), mental: own(lantaiMat(mentalTex, '#b01f70', {}, 0)) }
    const salTop = (c, o) => own(lantaiMat(tex, c, o, T.petak ?? 1))
    const poses = this.sim.poses().slice(), mat4 = (i) => { const q = i * 13; return new THREE.Matrix4().set(poses[q + 3], poses[q + 6], poses[q + 9], poses[q], poses[q + 4], poses[q + 7], poses[q + 10], poses[q + 1], poses[q + 5], poses[q + 8], poses[q + 11], poses[q + 2], 0, 0, 0, 1) }
    const balok = new Jala(), stat = {}, jala = (k) => (stat[k] ??= new Jala()), badan = { lantai: mBadan, rel: mRel, tembok: mTembok }
    this.bemper = []
    this.dyn = [] // benda yang posenya berubah: {i, g, ...}
    this.kotak = [] // jejak papan di bidang xz, untuk menjauhkan hiasan
    this.meta.solids.forEach((s, i) => {
      if (s.role === 'badan') return rakitBadan(s, balok)
      const o = peta.isi[s.part], role = s.role, m = mat4(i)
      const p = new THREE.Vector3().setFromMatrixPosition(m), rad = Math.hypot(s.h[0], s.h[2])
      if (s.k === 'pita') { if (role !== 'rel') { const c = s.m, n = s.p.length / 3 / c; for (let q = 0; q < n - 1; q += 2) { const l = [0, c - 1].flatMap((j) => [q, Math.min(n - 1, q + 2)].map((w) => (w * c + j) * 3)), X = l.map((w) => s.p[w]), Y = l.map((w) => s.p[w + 1]), Z = l.map((w) => s.p[w + 2]); this.kotak.push([Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), 1, Math.min(...Y)]) } } }
      else if (role !== 'rel') this.kotak.push([p.x - s.h[0], p.z - s.h[2], p.x + s.h[0], p.z + s.h[2], rad, p.y])
      if (!badan[role]) return this.benda(role, s, i, o, m)
      if (o.searah) return this.gerbang(s, o, m, i)
      const arah = s.s === 'ban' ? ((l) => [o.v[0] / l, o.v[1] / l])(Math.hypot(...o.v)) : null
      const susun = (m, a, b) => (s.k === 'pita' ? rakitPita(s, a, b, 0.5, o.k === 'bukit' && role !== 'rel' ? o : null) : rakit(s, m, a, b, arah))
      if (!s.dyn && s.k === 'cyl' && s.h[1] > 1) {
        // menara bundar: hiasan bibir tipis, sisanya dinding balok
        const y = p.y + s.h[1], K = 40, l = []
        for (let q = 0; q <= K; q++) { const a = (-q / K) * PI * 2, x = p.x + Math.cos(a) * s.h[0], z = p.z + Math.sin(a) * s.h[0]; l.push(x, p.y - s.h[1], z, x, y - 0.5, z) }
        rakitBadan({ p: l }, balok)
        const b = { ...s, h: [s.h[0], 0.3, s.h[2]] }
        return rakit(b, m.clone().setPosition(p.x, y - 0.3, p.z), jala('a:' + s.s), jala('b:' + role))
      }
      if (!s.dyn) return susun(m, role === 'lantai' ? jala('a:' + s.s) : jala('t:' + role), jala('b:' + role))
      const a = new Jala(), b = new Jala(), g = new THREE.Group(), ch = o.on ?? o.off ?? o.jalan?.on, warna = ch ? this.warnaCh(ch) : null
      susun(new THREE.Matrix4(), a, b)
      const bening = !!(o.on || o.kedip || o.rapuh)
      const top = role === 'lantai' ? (s.s ? mAtas[s.s] : salTop(warna ?? (o.rapuh ? '#7a4a2a' : o.kedip ? '#ffffff' : '#ffb52e'), o.rapuh ? { color: '#f0c49a' } : {})) : warna ? own(tembus(new THREE.MeshLambertMaterial({ color: new THREE.Color(warna).lerp(new THREE.Color('#ffffff'), 0.4) }))) : mTopTembok
      this.mesh(a.geo(), top, true, g); this.mesh(b.geo(), warna ? own(tembus(new THREE.MeshLambertMaterial({ color: warna }))) : badan[role], true, g)
      W.add(g)
      let hantu = null
      if (bening && role === 'lantai') { hantu = new THREE.LineSegments(own(s.k === 'pita' ? tepiPita(s) : new THREE.EdgesGeometry(s.k === 'cyl' ? cyl(s.h[0], s.h[0], s.h[1] * 2, 28) : box(s.h[0] * 2, s.h[1] * 2, s.h[2] * 2))), own(new THREE.LineBasicMaterial({ color: warna ?? '#ffffff', transparent: true, opacity: 0.55 }))); W.add(hantu) }
      this.dyn.push({ i, g, hantu, pita: s.k === 'pita', turun: role === 'lantai' || s.k === 'pita' ? 0 : s.h[1] * 2 + 0.1, k: 1, rapuh: o.rapuh ? this.meta.solids.slice(0, i).filter((q) => peta.isi[q.part].rapuh && q.role === 'lantai').length : -1 })
    })
    for (const [k, j] of Object.entries(stat)) { const [a, b] = k.split(':'); this.mesh(j.geo(), a === 'a' ? mAtas[b] : a === 't' ? (b === 'rel' ? mRel : mTopTembok) : badan[b]) }
    if (!balok.kosong) this.mesh(balok.geo(), mBalok)
    this.pernik(peta)
    this.panah(peta, T)
    this.latar(th, peta, T)
    this.tiang(T, peta)
  }
  /** tiang penyangga dari lantai diam sampai ke tanah: ketinggian papan jadi terbaca */
  tiang(T, peta) {
    const dasar = this.meta.kill - 1.5, at = []
    const pasang = (x, y, z) => {
      if (at.some((q) => Math.hypot(q[0] - x, q[2] - z) < 3.2) || y - dasar < 1) return
      if (this.kotak.some(([a, b, c, d, , h]) => h < y - 0.9 && x > a - 0.8 && x < c + 0.8 && z > b - 0.8 && z < d + 0.8)) return
      at.push([x, y, z])
    }
    this.meta.solids.forEach((s, i) => {
      if (s.dyn || s.role !== 'lantai' || peta.isi[s.part].k !== 'corong') return
      if (s.k === 'pita') { const c = s.m, n = s.p.length / 3 / c, corong = c === 7; for (let q = 5; q < n - 3; q += corong ? 10 : 9) { const w = (q * c + (corong ? 5 : c >> 1)) * 3; pasang(s.p[w], s.p[w + 1] - 0.45, s.p[w + 2]) } return }
      const q = i * 13, P = this.sim.poses(), [x, y, z] = [P[q], P[q + 1], P[q + 2]], [hx, hy, hz] = s.h, k = s.k === 'cyl' ? 0.55 : 1
      const l = (h) => (h > 2.4 ? [-1, 1].map((v) => v * (h * k - 0.7)) : [0])
      const sx = [P[q + 3], P[q + 4]], sz = [P[q + 10], P[q + 11]] // kolom sumbu x dan z benda: ikut miring di tanjakan
      for (const a of l(hx)) for (const b of l(hz)) pasang(x + a * sx[0], y + a * sx[1] + b * sz[0] - hy * 1.2, z + b * sz[1])
    })
    if (!at.length) return
    const mat = this.own(tembus(toon()))
    const gelap = new THREE.Color(T.sisi).multiplyScalar(0.8).getStyle()
    const bikin = (geo, f) => { const im = new THREE.InstancedMesh(this.own(geo), mat, at.length); at.forEach((q, i) => im.setMatrixAt(i, f(...q))); im.castShadow = !this.low; im.computeBoundingSphere(); this.world.add(im) }
    bikin(bake([[cyl(0.2, 0.24, 1, 8), gelap, [0, 0.5, 0]]]), (x, y, z) => MX.compose(V.set(x, dasar, z), Q.identity(), S.set(1, y - dasar, 1)))
    bikin(bake([[cyl(0.55, 0.24, 0.5, 8), T.rel, [0, -0.24, 0]], [cyl(0.3, 0.3, 0.2, 8), T.rel, [0, -1.5, 0]]]), (x, y, z) => MX.makeTranslation(x, y, z))
  }
  /** benda berbahaya dan benda khusus yang posenya datang dari fisika */
  benda(role, s, i, o, m) {
    const mat = (this.mToon ??= toon()), g = new THREE.Group(), W = this.world, p = new THREE.Vector3().setFromMatrixPosition(m)
    const [r] = s.h
    const d = { i, g, k: 1, turun: 0, rapuh: -1 }
    if (role === 'palu') {
      // bandul gong: kepala emas, tali, dan gawang kayu
      const len = o.len ?? 4
      this.mesh(bake([[ball(r, 16, 12), '#ffb52e'], [torus(r, 0.12, 6, 20), '#a8432a', [0, 0, 0], [PI / 2, 0, 0]], [ball(r * 0.3, 8, 6), '#a8432a', [0, 0, r * 0.82]], [ball(r * 0.3, 8, 6), '#a8432a', [0, 0, -r * 0.82]], [cyl(0.09, 0.09, len, 6), '#6b3a22', [0, len / 2, 0]]]), mat, true, g)
      // gantungannya melayang di atas papan supaya tidak menutupi jalur
      const f = this.mesh(bake([[rbox(0.9, 0.34, 0.9, 0.1), '#c9423f', [0, 0.1, 0]], [cone(0.75, 0.6, 4), '#7a2c1c', [0, 0.55, 0], [0, PI / 4, 0]], [ball(0.16, 8, 6), '#ffd23d', [0, 0.92, 0]]]), mat)
      f.position.set(o.p[0], o.p[1] + r + len, o.p[2])
    } else if (role === 'baling') {
      const [hx, hy, hz] = s.h
      this.mesh(bake([0, 1, 2, 3].map((q) => [rbox((hx * 2) / 4, hy * 2, hz * 2, 0.06), q % 2 ? '#fffdf5' : '#ff4d5e', [-hx + (hx / 4) * (2 * q + 1), 0, 0]])), mat, true, g)
      const h = this.mesh(bake([[cyl(0.42, 0.5, 1.1, 14), '#3b2a6b', [0, 0.05, 0]], [ball(0.34, 10, 8), '#ffd23d', [0, 0.62, 0]]]), mat)
      h.position.set(o.p[0], (o.y ?? 0) + 0.5, o.p[1])
    } else if (role === 'sapu') {
      const [hx, hy, hz] = s.h
      this.mesh(bake([[rbox(hx * 2, hy * 1.7, hz * 2, 0.16), '#19c9d8'], [rbox(hx * 2 - 0.3, hy * 0.7, hz * 2 + 0.04, 0.05), '#ffffff'], [cyl(hz * 1.25, hz * 1.25, hy * 2, 14), '#ffd23d', [hx - 0.1, 0, 0]], [cyl(hz * 1.25, hz * 1.25, hy * 2, 14), '#ffd23d', [0.1 - hx, 0, 0]]]), mat, true, g)
      const h = this.mesh(bake([[cyl(0.4, 0.48, 1.1, 14), '#0f5f78', [0, 0.05, 0]], [ball(0.32, 10, 8), '#ffd23d', [0, 0.62, 0]]]), mat)
      h.position.set(o.p[0], (o.y ?? 0) + 0.5, o.p[1])
    } else if (role === 'gergaji') {
      const t = [], K = 14
      for (let q = 0; q < K; q++) { const a = (q / K) * PI * 2; t.push([cone(0.17, 0.34, 3), '#f4f7fb', [Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 0], [0, 0, a - PI / 2], [1, 1, 0.35]]) }
      const b = this.mesh(bake([[cyl(r * 0.92, r * 0.92, 0.12, 26), '#c3ccd9', [0, 0, 0], [PI / 2, 0, 0]], [cyl(r * 0.35, r * 0.35, 0.2, 14), '#ff4d5e', [0, 0, 0], [PI / 2, 0, 0]], ...t]), mat, true, g)
      d.putar = b
      const ke = o.ke ?? [0, 0, 0], L = Math.hypot(ke[0], ke[2])
      if (L) {
        b.parent.rotation.y = d.arahY = Math.atan2(-ke[2], ke[0])
        const jalur = this.mesh(new THREE.PlaneGeometry(L + 0.4, 0.22).rotateX(-PI / 2), this.own(new THREE.MeshBasicMaterial({ color: INK, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), false)
        jalur.position.set(o.p[0] + ke[0] / 2, o.p[1] + ke[1] / 2 + 0.02, o.p[2] + ke[2] / 2); jalur.rotation.y = d.arahY
      }
    } else if (role === 'paku') {
      const [hx, , hz] = s.h, l = [], nx = Math.max(1, Math.round(hx * 2 / 0.55)), nz = Math.max(1, Math.round(hz * 2 / 0.55))
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) l.push([cone(0.16, 0.8, 6), '#dfe6f0', [-hx + ((a + 0.5) / nx) * hx * 2, 0.15, -hz + ((b + 0.5) / nz) * hz * 2]])
      this.mesh(bake(l), mat, true, g)
      const al = this.mesh(new THREE.PlaneGeometry(hx * 2, hz * 2).rotateX(-PI / 2), this.own(new THREE.MeshLambertMaterial({ color: '#8a3148', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), false)
      al.position.set(p.x, p.y - 0.18, p.z)
      d.turun = 0.62
    } else if (role === 'bemper') {
      d.karet = this.mesh(bake([[cyl(r * 0.92, r, 1.0, 18), '#c9423f', [0, -0.05, 0]], [cyl(r * 1.02, r * 1.02, 0.18, 18), '#ffd23d', [0, 0.28, 0]], [cyl(r * 0.86, r * 0.86, 0.12, 18), '#fff3dc', [0, 0.5, 0]], [cyl(r * 1.04, r * 1.04, 0.14, 18), '#ffd23d', [0, -0.42, 0]]]), mat, true, g)
      this.bemper.push(d)
    } else if (role === 'jungkit') {
      const [hx, hy, hz] = s.h, pj = hx > hz
      this.mesh(bake([[rbox(hx * 2, hy * 2, hz * 2, 0.08), '#e8a552'], ...[-1, 1].map((q) => [rbox(pj ? 0.3 : hx * 2 + 0.02, hy * 2 + 0.03, pj ? hz * 2 + 0.02 : 0.3, 0.05), '#ff4d5e', [pj ? q * (hx - 0.5) : 0, 0, pj ? 0 : q * (hz - 0.5)]]), [rbox(pj ? 0.24 : hx * 2 + 0.02, hy * 2 + 0.03, pj ? hz * 2 + 0.02 : 0.24, 0.05), '#fffdf5']]), mat, true, g)
      const f = this.mesh(bake([[new THREE.CylinderGeometry(0.05, 1.1, 1.8, 4), '#7a4526', [0, -1.1, 0], [0, PI / 4, 0], pj ? [1, 1, hz * 0.9] : [hx * 0.9, 1, 1]]]), mat)
      f.position.copy(p)
    } else if (role === 'katrol') {
      this.mesh(bake([[rbox(r * 2, 0.4, r * 2, 0.08), '#ffb52e'], [rbox(r * 1.5, 0.42, r * 1.5, 0.06), '#fff0c8'], ...[-1, 1].flatMap((a) => [-1, 1].map((b) => [cyl(0.05, 0.05, 9, 5), '#6b3a22', [a * (r - 0.15), 4.6, b * (r - 0.15)]]))]), mat, true, g)
      if (!this.meta.solids.slice(0, i).some((q) => q.part === s.part)) {
        const [a, b] = [o.p, o.q], L = Math.hypot(b[0] - a[0], b[1] - a[1]), top = (o.y ?? 0) + (o.naik ?? 3) + 5.2
        const f = this.mesh(bake([[cyl(0.22, 0.22, L, 8), '#7a4526', [0, 0, 0], [0, 0, PI / 2]], ...[-1, 1].map((q) => [cyl(0.8, 0.8, 0.3, 16), '#ff4d5e', [(q * L) / 2, 0, 0], [PI / 2, 0, 0]])]), mat)
        f.position.set((a[0] + b[0]) / 2, top, (a[1] + b[1]) / 2); f.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
      }
    }
    W.add(g)
    this.dyn.push(d)
  }
  /** pelat, tombol, pegas, angin, gentong, titik simpan, permata, dan lubang finis */
  pernik(peta) {
    const mat = (this.mToon ??= toon()), at = (m, x, y, z) => { m.position.set(x, y, z); return m }
    this.pelat = []; this.tombol = []; this.angin = []; this.cek = []; this.pegas = []
    let np = 0, nq = 0
    for (const o of peta.isi) {
      if (o.k === 'pelat' || o.k === 'tombol') {
        const c = this.warnaCh(o.ch), r = o.k === 'pelat' ? (o.r ?? 1) : 0.8, y = o.y ?? 0
        const nyala = this.own(new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 }))
        at(this.mesh(cyl(r + 0.18, r + 0.22, 0.08, 30), this.own(new THREE.MeshLambertMaterial({ color: INK })), false), o.p[0], y + 0.03, o.p[1])
        const m = at(this.mesh(o.k === 'pelat' ? cyl(r, r, 0.16, 30) : cyl(0.55, 0.7, 0.34, 6), nyala), o.p[0], y + 0.1, o.p[1])
        // titik di atas pelat = jumlah bola yang dibutuhkan
        const n = o.k === 'pelat' ? Math.min(o.n ?? 1, 8) : 0
        if (n) this.mesh(bake(Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2 - PI / 2, q = n > 1 ? r * 0.45 : 0; return [cyl(0.16, 0.16, 0.05, 12), '#fffdf5', [Math.cos(a) * q, 0.1, Math.sin(a) * q]] })), mat, false, m)
        const cincin = at(this.mesh(new THREE.RingGeometry(r + 0.24, r + 0.42, 40, 1, 0, PI * 2).rotateX(-PI / 2), this.own(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false })), false), o.p[0], y + 0.06, o.p[1])
        cincin.visible = false;
        (o.k === 'pelat' ? this.pelat : this.tombol).push({ m, nyala, y: y + 0.1, cincin, solo: o.solo ?? 6, t: o.t ?? 0, on: false })
      } else if (o.k === 'pegas') {
        const v = this.meta.pegas[np++], g = new THREE.Group(), r = o.r ?? 0.9
        this.mesh(bake([[cyl(r, r + 0.1, 0.14, 24), INK, [0, 0.05, 0]], ...[0, 1, 2].map((i) => [torus(r * 0.6, 0.07, 6, 18), '#aeb7c6', [0, 0.14 + i * 0.09, 0], [PI / 2, 0, 0]])]), mat, false, g)
        const top = this.mesh(bake([[cyl(r * 0.94, r * 0.94, 0.16, 24), '#38d46a', [0, 0, 0]], [cone(r * 0.42, r * 0.7, 3), '#fffdf5', [0, 0.1, -r * 0.16], [-PI / 2, 0, 0], [1, 1, 0.12]], [box(r * 0.26, 0.04, r * 0.5), '#fffdf5', [0, 0.1, r * 0.36]]]), mat, true, g)
        top.position.y = 0.42
        g.position.set(...o.p); g.rotation.y = Math.atan2(-v[0], -v[2])
        this.world.add(g); this.pegas.push({ top, p: o.p, k: 0 })
      } else if (o.k === 'angin') this.angin.push({ o, a: o.a.map((x, i) => Math.min(x, o.b[i])), b: o.b.map((x, i) => Math.max(x, o.a[i])), warna: o.on ? this.warnaCh(o.on) : ['salju', 'langit', 'dapur', 'kue'].includes(peta.theme) ? '#1f6fd0' : '#ffffff' })
      else if (o.k === 'pipa' && o.lewat) {
        const l = this.meta.pipa[nq++].map((q) => new THREE.Vector3(q[0], q[1] + 0.5, q[2])), c = new THREE.CatmullRomCurve3(l.filter((_, i) => i % 3 === 0 || i === l.length - 1))
        const g = this.mesh(new THREE.TubeGeometry(c, l.length, 0.74, 12), this.own(tembus(new THREE.MeshPhongMaterial({ color: '#bfeaff', transparent: true, opacity: 0.3, shininess: 90, side: THREE.DoubleSide, depthWrite: false }))), false)
        g.receiveShadow = false
        const cin = [], K = Math.max(2, Math.round(c.getLength() / 3))
        for (let q = 0; q <= K; q++) { const u = q / K, t = c.getTangentAt(u), e = new THREE.Euler().setFromQuaternion(Q.setFromUnitVectors(V.set(0, 0, 1), t)); cin.push([torus(0.76, q % K ? 0.07 : 0.16, 6, 20), q % K ? this.tema.rel : '#ff4d5e', arr(c.getPointAt(u)), [e.x, e.y, e.z]]) }
        this.mesh(bake(cin), mat)
      } else if (o.k === 'pipa') {
        nq++
        // gentong tanah liat: masuk dari satu, keluar di yang lain
        const gen = (w) => bake([[new THREE.SphereGeometry(1.05, 18, 12, 0, PI * 2, 0.75, 1.75), w, [0, 0.62, 0]], [torus(0.78, 0.15, 8, 22), '#ffd9a8', [0, 1.4, 0], [PI / 2, 0, 0]], [cyl(0.7, 0.6, 0.1, 18), INK, [0, 1.2, 0]], [torus(1.05, 0.06, 6, 24), '#ffd9a8', [0, 0.62, 0], [PI / 2, 0, 0]]])
        at(this.mesh(gen('#c9603a'), mat), ...o.p); at(this.mesh(gen('#3f8fc0'), mat), ...o.ke)
      } else if (o.k === 'cek') {
        const kain = this.own(new THREE.MeshToonMaterial({ color: '#cfc9dd', side: THREE.DoubleSide })), r = o.r ?? 1.8, g = new THREE.Group()
        this.mesh(bake([[cyl(0.08, 0.1, 3.4, 8), '#fffdf5', [0, 1.7, 0]], [ball(0.18, 8, 6), '#ffd23d', [0, 3.45, 0]], [cyl(0.3, 0.36, 0.2, 12), INK, [0, 0.1, 0]]]), mat, true, g)
        const b = this.mesh(new THREE.PlaneGeometry(1.3, 0.85, 5, 1).translate(0.68, 0, 0), kain, true, g)
        b.position.y = 2.9
        g.position.set(o.p[0] - r * 0.85, o.p[1], o.p[2] - r * 0.85)
        const ring = at(this.mesh(new THREE.RingGeometry(r - 0.12, r, 48).rotateX(-PI / 2), this.own(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })), false), o.p[0], o.p[1] + 0.03, o.p[2])
        this.world.add(g); this.cek.push({ kain, b, ring, on: false })
      }
    }
    this.finis(peta)
    // permata
    const l = this.meta.permata
    this.gem = new THREE.InstancedMesh(this.own(bake([[new THREE.OctahedronGeometry(0.36), '#36d6ff', [0, 0, 0], [0, 0, 0], [1, 1.25, 1]], [new THREE.OctahedronGeometry(0.2), '#eafcff', [0, 0.1, 0.1]]])), this.own(toon({ emissive: '#36d6ff', emissiveIntensity: 0.25 })), Math.max(1, l.length))
    this.gem.count = l.length; this.gem.frustumCulled = false; this.gemOn = l.map(() => 1); this.gemWant = l.map(() => 1)
    this.world.add(this.gem)
  }
  finis(peta) {
    const mat = this.mToon, at = (m, x, y, z) => { m.position.set(x, y, z); return m }
    // lubang finis: sumur gelap bercincin emas dengan gapura
    const [gx, gy, gz] = peta.goal, r = peta.goal_r ?? 1.5
    at(this.mesh(new THREE.CircleGeometry(r * 0.8, 36).rotateX(-PI / 2), this.own(new THREE.MeshBasicMaterial({ color: '#150d2b' })), false), gx, gy + 0.04, gz)
    this.goalRing = at(this.mesh(bake([[torus(r * 0.88, 0.16, 8, 40), '#ffc21f', [0, 0, 0], [PI / 2, 0, 0]]]), this.own(toon({ emissive: '#ffb000', emissiveIntensity: 0.35 }))), gx, gy + 0.08, gz)
    at(this.mesh(bake([...[-1, 1].flatMap((s) => [[rbox(0.7, 3.4, 0.7, 0.1), '#c9423f', [s * (r + 0.9), 1.7, 0]], [rbox(0.95, 0.3, 0.95, 0.06), '#ffd23d', [s * (r + 0.9), 3.2, 0]], [cone(0.62, 1, 4), '#8a2a28', [s * (r + 0.9), 4, 0], [0, PI / 4, 0]]]), [rbox(r * 2 + 1.4, 0.55, 0.4, 0.1), '#ffd23d', [0, 3.1, 0]]]), mat), gx, gy, gz - r - 0.3)
  }
  /** panah besar di lantai: {"k":"panah","p":[x,y,z],"ke":[dx,dz]}, rebah mengikuti kemiringan */
  panah(peta, T) {
    const l = peta.isi.filter((o) => o.k === 'panah')
    if (!l.length) return
    const f = new THREE.Shape([[-0.42, 1.3], [-0.42, -0.1], [-1, -0.1], [0, -1.4], [1, -0.1], [0.42, -0.1], [0.42, 1.3]].map(([x, y]) => new THREE.Vector2(x, y)))
    const g = new THREE.ShapeGeometry(f).rotateX(PI / 2).applyMatrix4(new THREE.Matrix4().makeScale(1, -1, 1)), mat = this.own(new THREE.MeshBasicMaterial({ color: T.panah ?? T.lantai[2], transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    const im = new THREE.InstancedMesh(this.own(g), mat, l.length)
    l.forEach((o, i) => {
      const [x, y, z] = o.p, [dx, dz] = o.ke, h = Math.hypot(dx, dz), a = dx / h, b = dz / h, t = (u, v) => { const q = this.sim.bawah(x + u, y + 1.2, z + v); return q < y - 3 ? y : q }
      const maju = new THREE.Vector3(a * 1.6, t(a * 0.8, b * 0.8) - t(-a * 0.8, -b * 0.8), b * 1.6).normalize(), kanan = new THREE.Vector3(-b * 1.2, t(-b * 0.6, a * 0.6) - t(b * 0.6, -a * 0.6), a * 1.2).normalize(), atas = kanan.clone().cross(maju).normalize()
      im.setMatrixAt(i, MX.makeBasis(kanan, atas, maju.negate()).setPosition(x, t(0, 0) + 0.04, z))
    })
    im.computeBoundingSphere(); this.world.add(im)
  }
  /** sekeliling papan: balok-balok menjulang dari jurang, sebagian memangku hiasan tema (dari Kubiku Kart) */
  latar(th, peta, T) {
    const rnd = rng(peta.id.length * 977 + peta.id.charCodeAt(1) * 31), dasar = this.meta.kill - 4, K = [...this.kotak, ...this.meta.pipa.flat().map(([x, y, z]) => [x - 0.8, z - 0.8, x + 0.8, z + 0.8, 1, y])], own = (x) => this.own(x)
    let [x0, z0, x1, z1] = [1e9, 1e9, -1e9, -1e9]
    for (const [a, b, c, d] of K) { x0 = Math.min(x0, a); z0 = Math.min(z0, b); x1 = Math.max(x1, c); z1 = Math.max(z1, d) }
    this.batas = [x0, z0, x1, z1]
    const alas = this.mesh(new THREE.PlaneGeometry(900, 900).rotateX(-PI / 2), own(new THREE.MeshBasicMaterial({ color: this.jurang })), false)
    alas.position.set((x0 + x1) / 2, dasar, (z0 + z1) / 2); alas.receiveShadow = false
    const G = 7.5, M = 24, dinding = new Jala(), puncak = [], q = Math.SQRT1_2
    for (let x = x0 - M; x < x1 + M; x += G) for (let z = z0 - M; z < z1 + M; z += G) {
      if (rnd() < 0.42) continue
      const w = 1.3 + rnd() * 1.8, d = 1.3 + rnd() * 1.8, X = x + rnd() * 3, Z = z + rnd() * 3, r = Math.max(w, d)
      let atas = 1e9, dekat = 1e9, depan = 1e9
      for (const [a, b, c, e, , h] of K) {
        const px = Math.max(a, Math.min(c, X)), pz = Math.max(b, Math.min(e, Z)), D = Math.hypot(px - X, pz - Z)
        if (D > 26) continue
        dekat = Math.min(dekat, D)
        // di depan lintasan (arah kamera) harus jauh lebih rendah; di belakangnya boleh menjulang sedikit
        const muka = this.bebas || (X - px + Z - pz) * q > -r
        atas = Math.min(atas, muka ? h - 3.5 : h + 1.5 + D * 0.25)
        if (muka) depan = Math.min(depan, h - 0.5 + D * 0.5) // hiasan di atasnya juga tidak boleh menutupi lintasan
      }
      if (dekat < r + 2.2 || dekat > 26) continue
      const y = atas - rnd() * rnd() * 9
      if (y < dasar + 3) continue
      const s = [[X - w, Z + d], [X + w, Z + d], [X + w, Z - d], [X - w, Z - d], [X - w, Z + d]]
      rakitBadan({ p: s.flatMap(([a, b]) => [a, dasar, b, a, y, b]) }, dinding)
      puncak.push([X, y, Z, w, d, depan - y])
    }
    if (!puncak.length) return
    this.mesh(dinding.geo(), this.mBalok)
    const tutup = new THREE.InstancedMesh(own(rbox(2, 0.4, 2, 0.05)), own(tembus(new THREE.MeshLambertMaterial({ color: new THREE.Color(T.sisi).lerp(new THREE.Color(T.lantai[1]), 0.55) }))), puncak.length)
    puncak.forEach(([x, y, z, w, d], i) => tutup.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.identity(), S.set(w + 0.12, 1, d + 0.12))))
    tutup.receiveShadow = true; tutup.computeBoundingSphere(); this.world.add(tutup)
    // hiasan tema di sebagian puncak
    const mat = own(tembus(toon())), glow = own(new THREE.MeshBasicMaterial({ vertexColors: true })), jenis = th.props().filter((p, i) => (p[6] ?? 3) <= 4 && !T.tanpa?.includes(i)).slice(0, 5), isi = jenis.map(() => []), tinggi = jenis.map(([g]) => { const b = g.geo ?? g; b.computeBoundingBox(); return b.boundingBox.max.y })
    for (const [x, y, z, w, d, ruang] of puncak) if (rnd() < 0.62) { const k = Math.floor(rnd() * jenis.length), p = jenis[k], muat = Math.min(w, d) / Math.max(1, (p[6] ?? 3) * 0.75); isi[k].push([x, y + 0.2, z, Math.min(lerp(p[4], p[5], rnd()) * 0.8, muat * 1.5, ruang / tinggi[k]), rnd() * 6.28]) }
    jenis.forEach(([geo], k) => {
      if (!isi[k].length) return
      for (const [g, m] of geo.geo ? [[geo.geo, mat], [geo.glow, glow]] : [[geo, mat]]) {
        if (!g) continue
        const im = new THREE.InstancedMesh(own(g), m, isi[k].length)
        isi[k].forEach(([x, y, z, s, a], i) => im.setMatrixAt(i, MX.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, a), S.setScalar(s))))
        im.castShadow = !this.low; im.computeBoundingSphere(); this.world.add(im)
      }
    })
  }

  // ---------- bola ----------
  setBalls(players) {
    const g = (this.gBola ??= { geo: new THREE.CircleGeometry(1, 24).rotateX(-PI / 2), mat: new THREE.MeshBasicMaterial({ color: '#150d2b', transparent: true, opacity: this.low ? 0.42 : 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), ring: new THREE.RingGeometry(0.6, 0.68, 36).rotateX(-PI / 2) })
    for (const b of this.balls) { this.scene.remove(b.root, b.bay, b.cin); b.tag && this.scene.remove(b.tag); b.free() }
    this.balls = this.meta.balls.map(([kind, r], i) => {
      const p = players[i], b = { kind, r, p, err: new THREE.Vector3(), pos: new THREE.Vector3(), last: new THREE.Vector3(), st: MAIN, dia: 0, cp: -1, free: () => {} }
      if (kind === 0) { const m = buatBola(p.skin, r); b.root = m.root; b.free = m.free; b.putar = m.putar; b.hewan = m.hewan; b.lari = m.lari; b.fase = 0; b.hewan.rotation.y = PI } else {
        b.root = new THREE.Group()
        const m = new THREE.Mesh((kind === 1 ? batuGeo : durianGeo)(r), (this.mToon ??= toon()))
        m.castShadow = !this.low; b.root.add(m); b.putar = m
        if (kind === 2) { b.mata = new THREE.Mesh(mataGeo(r), this.mToon); b.root.add(b.mata) }
        b.free = () => { m.geometry.dispose(); b.mata?.geometry.dispose() }
      }
      b.bay = new THREE.Mesh(g.geo, g.mat)
      const me = p?.id === this.myId
      // cincin berwarna di lantai menandai tiap pemain; cincin sendiri terlihat walau terhalang papan di atasnya
      b.cin = new THREE.Mesh(g.ring, new THREE.MeshBasicMaterial({ color: p ? TINT[p.skin] : '#000', transparent: true, opacity: me ? 0.95 : 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }))
      b.cin.visible = kind === 0
      if (p && !me) { b.tag = nameTag(p.name, TINT[p.skin]); b.tag.scale.set(2.5, 0.62, 1); this.scene.add(b.tag) }
      this.scene.add(b.root, b.bay, b.cin)
      return b
    })
    this.me = players.findIndex((p) => p.id === this.myId)
  }
  baca() { this.cur = this.sim.save().slice(); this.posesOld = this.poses; this.poses = this.sim.poses().slice() }
  langkah(k) { // satu langkah baru: pakai input lokal, catat untuk dikirim dan diputar ulang
    const q = this.input.map((x) => Math.round(x * 100))
    if (this.me >= 0) { this.sim.input(this.me, q[0] / 100, q[1] / 100); this.antre.push([this.seq, q[0] / 100, q[1] / 100]); this.out.push(...q); this.seq++ }
    this.sim.step()
    for (const e of this.sim.events()) this.kejadian(e)
    if (this.out.length >= 6) { this.cb.kirim?.(this.run, this.seq - this.out.length / 2, this.out); this.out = [] }
  }
  snap(s) {
    if (!this.ready || !this.world || s.run !== this.run) return
    this.jam = s
    for (let i = 0; i < this.gemWant.length; i++) this.gemWant[i] = 1
    for (const i of s.g) this.gemWant[i] = 0
    if (this.phase !== 'main') { this.sim.load(s.s); this.baca(); this.prev = this.cur.slice(); return }
    const old = this.cur
    const ack = this.me >= 0 ? s.ack[this.me] : 0
    this.antre = this.antre.filter((q) => q[0] > ack)
    if (this.antre.length > 45) this.antre = this.antre.slice(-3) // sempat macet lama: jangan memutar ulang terlalu jauh
    this.sim.load(s.s)
    for (const [, x, z] of this.antre) { this.sim.input(this.me, x, z); this.sim.step() }
    this.cur = this.sim.save().slice()
    this.poses = this.sim.poses().slice()
    this.balls.forEach((b, i) => {
      const o = 1 + i * BALL
      V.set(old[o] - this.cur[o], old[o + 1] - this.cur[o + 1], old[o + 2] - this.cur[o + 2])
      this.selisih = i === this.me ? V.length() : this.selisih // dibaca skrip uji
      if (V.length() > 4 || old[o + 10] !== this.cur[o + 10]) b.err.set(0, 0, 0); else b.err.add(V)
      for (let k = 0; k < 3; k++) this.prev[o + k] += this.cur[o + k] - old[o + k]
    })
  }
  kejadian([k, i, kuat]) {
    const b = this.balls[i], me = i === this.me, sfx = (n, r) => this.cb.sfx?.(n, r, me ? 1 : 0.45)
    const o = 1 + i * BALL, [x, y, z] = [0, 1, 2].map((q) => this.sim_(o + q))
    if (k === 'bentur') { if (me || kuat > 5) sfx(kuat > 7 ? 'land' : 'wall'); if (kuat > 4) this.bits.burst(x, y - 0.4, z, 5, ['#ffffff', '#e8dcc8'], kuat * 0.35, 0.16, 0.35); if (me && kuat > 7) this.shake = 0.12 }
    else if (k === 'pusing') { sfx('spin'); if (me) this.cb.kejadian?.('pusing') }
    else if (k === 'tabrak') { sfx('bump'); this.bits.burst(x, y, z, 7, ['#ffd23d', '#ffffff'], 4, 0.18, 0.35); if (me) this.shake = 0.1 }
    else if (k === 'pantul') { sfx('pantul'); let d = 9, n; for (const q of this.bemper) { const j = q.g.position.distanceTo(V.set(x, y, z)); if (j < d) { d = j; n = q } } if (n && d < 2.2) n.hit = 1 }
    else if (k === 'pegas') { sfx('pegas'); for (const q of this.pegas) if (Math.hypot(q.p[0] - x, q.p[2] - z) < 1.6) q.k = 1 }
    else if (k === 'pipa') { sfx('pipa', kuat ? 1.3 : 0.9); this.bits.burst(x, y + 1, z, 10, ['#ffd9a8', '#c9603a'], 4, 0.2, 0.5) }
    else if (k === 'cek' && me) { sfx('cek'); this.cb.kejadian?.('cek') }
    else if (k === 'rapuh') sfx('retak')
    void b
  }
  sim_(i) { return this.sim.save()[i] }
  /** posisi tergambar bola i pada pecahan langkah a */
  posisi(i, a, out) { const o = 1 + i * BALL, p = this.prev, c = this.cur; return out.set(lerp(p[o], c[o], a), lerp(p[o + 1], c[o + 1], a), lerp(p[o + 2], c[o + 2], a)).add(this.balls[i].err) }

  frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now; this.t += dt
    if (!this.world) return
    this.adapt(raw)
    if (this.phase === 'main' || this.phase === 'pick') {
      this.acc += dt
      let n = 0
      while (this.acc >= STEP && n++ < 7) {
        this.acc -= STEP
        if (this.phase === 'main') this.langkah(); else this.sim.step()
        this.prev = this.cur; this.baca()
      }
      if (n > 6) this.acc = 0
    }
    const a = this.phase === 'main' || this.phase === 'pick' ? this.acc / STEP : 1
    this.gambarBola(a, dt); this.gambarBenda(a, dt); this.kamera(dt)
    this.bits.update(dt, this.cam.position)
    this.r.render(this.scene, this.cam)
    if (now - (this.hudT ?? 0) > 90) { this.hudT = now; this.hud() }
  }
  hud() {
    const o = 1 + Math.max(0, this.me) * BALL, c = this.cur
    this.cb.hud?.({ st: c[o + 10], pusing: c[o + 12] > 0, laju: this.phase === 'main' && this.me >= 0 && c[o + 10] === MAIN && c[o + 14] < 0.08 ? Math.hypot(c[o + 3], c[o + 5]) : 0, jam: this.jam ?? null, tonton: this.fokus !== this.me ? this.balls[this.fokus]?.p?.name : null })
  }
  gambarBola(a, dt) {
    const c = this.cur, k = damp(11, dt)
    this.balls.forEach((b, i) => {
      const o = 1 + i * BALL, st = c[o + 10]
      b.err.multiplyScalar(1 - k)
      this.posisi(i, a, b.pos)
      const [x, y, z] = [b.pos.x, b.pos.y, b.pos.z]
      if (st !== b.st) {
        if (st === PECAH) {
          const w = b.kind === 0 ? [TINT[b.p.skin], '#ffffff', '#bfe9ff'] : ['#a9b0bd', '#878f9e']
          this.bits.burst(b.last.x, b.last.y, b.last.z, 26, w, 7, 0.26, 0.8)
          if (b.kind === 0) this.cb.sfx?.('pecah', 1, i === this.me ? 1 : 0.5)
          if (i === this.me) { this.shake = 0.3; this.cb.kejadian?.(c[o + 1] < this.meta.kill + 1 ? 'jatuh' : 'pecah') }
        } else if (st === SELESAI) { this.bits.burst(b.last.x, b.last.y + 0.5, b.last.z, 40, PARTY, 8, 0.28, 1.2); this.cb.sfx?.('finis', 1, 1) } else if (st === MAIN && b.st === PECAH) { b.muncul = 1; b.err.set(0, 0, 0); if (i === this.me) this.cb.sfx?.('muncul', 1, 1) }
        b.st = st
      }
      b.muncul = Math.max(0, (b.muncul ?? 0) - dt * 3)
      const kaca = st === PIPA && this.meta.pipa[c[o + 18]]?.length > 1, tampak = (st === MAIN || kaca) && this.phase !== 'pick'
      b.root.visible = b.bay.visible = tampak
      b.cin.visible = tampak && b.kind === 0
      if (b.tag) b.tag.visible = tampak
      if (!tampak) { b.last.copy(b.pos); return }
      // bola berputar sesuai jarak tempuhnya di lantai; di udara putarannya diteruskan pelan
      V.copy(b.pos).sub(b.last)
      const d = Math.hypot(V.x, V.z)
      if (d > 1e-4 && d < 3) { V2.set(V.z, 0, -V.x).multiplyScalar(1 / d); b.putar.quaternion.premultiply(Q.setFromAxisAngle(V2, (d / b.r) * (c[o + 14] < 0.12 ? 1 : 0.6))) }
      if (b.hewan) {
        // hewannya tegak, berpaling ke arah laju, dan berlari secepat putaran bola; pusing = oleng
        const l = Math.min(1, d / dt / 5)
        if (d > 0.012) { const w = Math.atan2(V.x, V.z) - b.hewan.rotation.y; b.hewan.rotation.y += Math.atan2(Math.sin(w), Math.cos(w)) * damp(10, dt) }
        b.fase += Math.min(dt * 26, d * 5.5); b.lari(b.fase, l)
        const goyang = c[o + 12] > 0 ? Math.sin(this.t * 14) * 0.35 : 0
        b.hewan.rotation.z += (goyang - b.hewan.rotation.z) * damp(12, dt)
        b.hewan.rotation.x += (l * 0.12 - b.hewan.rotation.x) * damp(8, dt)
      }
      if (b.mata) b.mata.rotation.y += Math.atan2(Math.sin(Math.atan2(V.x, V.z) - b.mata.rotation.y), Math.cos(Math.atan2(V.x, V.z) - b.mata.rotation.y)) * (d > 0.01 ? damp(6, dt) : 0)
      b.last.copy(b.pos)
      b.root.position.copy(b.pos)
      b.root.scale.setScalar(1 - b.muncul * 0.8)
      const f = this.sim.bawah(x, y, z), h = Math.max(0, y - b.r - f), s = b.r * (1 + Math.min(1.2, h * 0.09))
      b.bay.visible = f > -900
      b.bay.position.set(x, f + 0.03, z); b.bay.scale.setScalar(s)
      b.cin.visible = b.cin.visible && f > -900
      // bayangan dan cincin rebah mengikuti kemiringan lintasan
      if (h < 0.25) V2.set(c[o + 21], Math.max(0.3, c[o + 22]), c[o + 23]).normalize(); else V2.copy(UP)
      b.bay.quaternion.slerp(Q.setFromUnitVectors(UP, V2), damp(14, dt)); b.cin.quaternion.copy(b.bay.quaternion)
      b.cin.position.set(x, f + 0.04, z); b.cin.scale.setScalar(1 + Math.min(1.6, h * 0.16))
      if (b.tag) b.tag.position.set(x, y + 1.25, z)
      if (c[o + 12] > 0 && b.kind === 0) { b.dia += dt * 7; for (const q of [0, 2.1, 4.2]) if (Math.random() < 0.5) this.bits.emit(x + Math.cos(b.dia + q) * 0.55, y + 0.75, z + Math.sin(b.dia + q) * 0.55, 0, 0.4, 0, 0.2, 0.25, '#ffd23d', 0) }
      else if (Math.hypot(c[o + 3], c[o + 5]) > 8.5 && c[o + 14] < 0.08 && Math.random() < 0.35) this.bits.emit(x, y - b.r + 0.1, z, 0, 0.8, 0, 0.16, 0.35, '#ffffff', 2)
    })
  }
  gambarBenda(a, dt) {
    const P = this.posesOld, C = this.poses, c = this.cur, nb = this.balls.length * BALL + 1, M = this.meta, t = this.t
    for (const d of this.dyn) {
      const q = d.i * 13, on = C[q + 12] > 0.5, e = MX.elements
      d.k += ((on ? 1 : 0) - d.k) * damp(on ? 16 : 12, dt)
      const f = (j) => (Math.abs(C[q + j] - P[q + j]) > 1.5 && j < 3 ? C[q + j] : lerp(P[q + j], C[q + j], a))
      for (let j = 0; j < 3; j++) { e[j] = f(3 + j); e[4 + j] = f(6 + j); e[8 + j] = f(9 + j); e[12 + j] = f(j); e[3 + j * 4] = 0 }
      e[15] = 1
      MX.decompose(d.g.position, d.g.quaternion, S)
      if (d.hantu) { d.hantu.visible = d.k < 0.95; d.hantu.position.copy(d.g.position); d.hantu.quaternion.copy(d.g.quaternion) }
      if (d.turun) { d.g.position.y -= d.turun * (1 - d.k); d.g.visible = d.k > 0.03 || d.turun < 0.7 } else if (d.pita) { d.g.visible = d.k > 0.04; d.g.position.y -= (1 - d.k) * 3 } else { d.g.visible = d.k > 0.04; d.g.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * d.k)) }
      if (d.rapuh >= 0) { const w = c[nb + M.pelat + M.tombol + d.rapuh]; if (w > 0 && on) { d.g.position.x += Math.sin(t * 60) * 0.05; d.g.position.z += Math.cos(t * 53) * 0.05 } }
      if (d.putar) { d.g.rotation.set(0, d.arahY ?? 0, 0); d.putar.rotation.z -= dt * 11 }
      if (d.karet) { d.hit = Math.max(0, (d.hit ?? 0) - dt * 4); d.karet.scale.set(1 + d.hit * 0.25, 1 - d.hit * 0.2, 1 + d.hit * 0.25) }
    }
    const nyala = (l, at, durasi) => l.forEach((p, i) => {
      const v = c[at + i], on = v > 0
      if (on !== p.on) { p.on = on; if (this.phase === 'main') this.cb.sfx?.(on ? 'klik' : 'lepas', 1, 1) }
      p.m.position.y += (p.y - (on ? 0.09 : 0) - p.m.position.y) * damp(18, dt)
      p.nyala.emissiveIntensity += ((on ? 0.75 : 0.1 + Math.max(0, Math.sin(t * 3)) * 0.12) - p.nyala.emissiveIntensity) * damp(10, dt)
      // cincin menyusut = sisa waktu pelat/tombol berjangka
      const total = durasi(p), sisa = total ? v / total : 0
      p.cincin.visible = on && total > 0.2
      if (p.cincin.visible) p.cincin.geometry.setDrawRange(0, Math.ceil(Math.min(1, sisa) * 40) * 6)
    })
    nyala(this.pelat, nb, (p) => (this.balls.filter((b, i) => b.kind === 0 && [MAIN, PECAH, PIPA].includes(c[1 + i * BALL + 10])).length === 1 ? p.solo : 0))
    nyala(this.tombol, nb + M.pelat, (p) => p.t)
    this.banTex.offset.y = -(t * 1.4) % 1
    for (const p of this.pegas) { p.k = Math.max(0, p.k - dt * 3); p.top.position.y = 0.42 + Math.sin(p.k * PI) * 0.5 }
    const cp = this.me >= 0 ? c[1 + this.me * BALL + 13] : -1
    this.cek.forEach((q, i) => {
      if (cp >= i !== q.on) { q.on = cp >= i; q.kain.color.set(q.on ? '#ff4d6d' : '#cfc9dd'); q.ring.material.color.set(q.on ? '#3dff8a' : '#ffffff') }
      const p = q.b.geometry.attributes.position
      for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(t * 5 + p.getX(j) * 3) * 0.12 * p.getX(j))
      p.needsUpdate = true
    })
    this.goalRing.scale.setScalar(1 + Math.sin(t * 3) * 0.04)
    M.permata.forEach(([x, y, z], i) => {
      if (!this.gemWant[i] && this.gemOn[i] === 1) this.bits.burst(x, y, z, 8, ['#36d6ff', '#eafcff'], 4, 0.18, 0.5)
      this.gemOn[i] = this.gemWant[i] ? 1 : Math.max(0, this.gemOn[i] - dt * 5)
      this.gem.setMatrixAt(i, MX.compose(V.set(x, y + Math.sin(t * 2.6 + i) * 0.1, z), Q.setFromAxisAngle(UP, t * 2 + i), S.setScalar(Math.max(0.001, this.gemOn[i]))))
    })
    this.gem.instanceMatrix.needsUpdate = true
    for (const { o, a: lo, b: hi, warna } of this.angin) {
      const on = (!o.kedip || (((c[0] * STEP + (o.kedip[2] ?? 0)) % (o.kedip[0] + o.kedip[1])) + o.kedip[0] + o.kedip[1]) % (o.kedip[0] + o.kedip[1]) < o.kedip[0]) && (!o.on || this.salNyala(o.on)) && (!o.off || !this.salNyala(o.off))
      if (!on) continue
      const vol = (hi[0] - lo[0]) * (hi[2] - lo[2]) * dt * (this.low ? 0.5 : 1.1)
      for (let q = 0; q < vol || Math.random() < vol - q; q++) this.bits.emit(lerp(lo[0], hi[0], Math.random()), lerp(lo[1], hi[1], Math.random() * 0.8), lerp(lo[2], hi[2], Math.random()), o.v[0] * 0.5, o.v[1] * 0.4, o.v[2] * 0.5, 0.14, 0.6, warna, 0)
    }
  }
  salNyala(ch) { let i = 0, j = 0; const l = []; for (const o of this.peta.isi) { const q = o.k === 'pelat' ? this.pelat[i++] : o.k === 'tombol' ? this.tombol[j++] : null; if (q && o.ch === ch) l.push(q.on) } return this.peta.dan?.includes(ch) ? l.every(Boolean) : l.some(Boolean) }

  kamera(dt, langsung = false) {
    const cam = this.cam, tegak = this.canvas.clientHeight > this.canvas.clientWidth
    let jarak = (tegak ? 33 : 25) * this.zoom
    if (this.phase === 'pick') {
      // pratinjau: melayang pelan menyusuri papan
      const [x0, z0, x1, z1] = this.batas, s = this.peta.start, g = this.peta.goal, u = 0.5 - 0.5 * Math.cos(this.t * 0.16)
      V.set(lerp(s[0], g[0], u) * 0.6 + ((x0 + x1) / 2) * 0.4, lerp(s[1], g[1], u), lerp(s[2], g[2], u) * 0.75 + ((z0 + z1) / 2) * 0.25)
      this.look.lerp(V, langsung ? 1 : damp(2, dt)); jarak = tegak ? 80 : 62
    } else {
      const main = (i) => this.balls[i]?.kind === 0 && [MAIN, PECAH, PIPA].includes(this.cur[1 + i * BALL + 10])
      // sudah finis atau menonton: ikuti pemain yang masih bermain
      if (this.me >= 0 && (main(this.me) || this.phase !== 'main')) this.fokus = this.me
      else if (!main(this.fokus)) { const i = this.balls.findIndex((_, i) => main(i)); this.fokus = i >= 0 ? i : Math.max(0, this.me) }
      const i = this.fokus, o = 1 + i * BALL, c = this.cur
      this.posisi(i, 1, V)
      if (c[o + 10] === PECAH) V.copy(this.look) // diam di tempat pecah, lalu meluncur ke titik simpan
      else V.add(V2.set(c[o + 3] * 0.32, 0, c[o + 5] * 0.32))
      const jauh = this.look.distanceTo(V)
      this.look.x += (V.x - this.look.x) * (langsung ? 1 : damp(jauh > 12 ? 4 : 7, dt)); this.look.z += (V.z - this.look.z) * (langsung ? 1 : damp(jauh > 12 ? 4 : 7, dt)); this.look.y += (V.y - this.look.y) * (langsung ? 1 : damp(4, dt))
      jarak *= this.phase === 'count' ? 1.6 : 1
    }
    this.jauh = langsung ? jarak : this.jauh + (jarak - this.jauh) * damp(2.4, dt)
    this.yaw += (this.yawWant - this.yaw) * damp(8, dt)
    const e = this.sudut ?? 0.72, h = Math.cos(e) * this.jauh
    cam.position.set(this.look.x + Math.sin(this.yaw) * h, this.look.y + Math.sin(e) * this.jauh, this.look.z + Math.cos(this.yaw) * h)
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.2); cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake }
    if (this.phase !== 'pick') { const m = this.jauh * 0.05, x = Math.sin(this.yaw) * m, z = Math.cos(this.yaw) * m; cam.position.x += x; cam.position.z += z; V.set(this.look.x + x, this.look.y, this.look.z + z) } else V.copy(this.look) // lintasan menurun ke arah kamera: sisakan pandangan ke bawah layar
    cam.lookAt(V)
    cam.updateMatrixWorld()
    if (this.phase === 'pick') uBola.value.set(0, 0, -1e-3); else uBola.value.copy(this.balls[this.fokus ?? 0]?.pos ?? this.look).applyMatrix4(cam.matrixWorldInverse)
    const g = 60 / 1024
    this.sun.target.position.set(Math.round(this.look.x / g) * g, Math.round(this.look.y / g) * g, Math.round((this.look.z - 4) / g) * g)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 60)
  }
  /** arah layar (kanan, atas) -> arah dunia */
  setInput(x, y) { const c = Math.cos(this.yawWant), s = Math.sin(this.yawWant); this.input = [x * c - y * s, -x * s - y * c] }
  setPhase(p) { this.phase = p; if (p === 'main') { this.acc = 0; this.antre = []; this.out = [] } }

  adapt(raw) {
    if (raw > 0.4) { this.accT = this.frames = 0; return }
    this.accT += raw
    if (++this.frames < 50) return
    const avg = this.accT / this.frames
    this.accT = this.frames = 0
    let pr = this.pr
    if (avg > 0.0225) pr = Math.max(0.7, pr * 0.85)
    else if (avg < 0.0172 && pr < this.maxPr && (this.calm = (this.calm ?? 0) + 1) > 5) { this.calm = 0; pr = Math.min(this.maxPr, pr * 1.1) }
    if (avg > 0.03 && pr <= 0.75 && this.r.shadowMap.enabled) { this.r.shadowMap.enabled = false; this.sun.castShadow = false }
    if (Math.abs(pr - this.pr) > 0.02) { this.pr = pr; this.resize() }
  }
  resize() {
    const w = this.canvas.parentElement?.clientWidth || 640, h = this.canvas.parentElement?.clientHeight || 400
    this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false)
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
  }
  dispose() {
    this.r.setAnimationLoop(null)
    this.bongkar()
    for (const b of this.balls) { b.free(); b.cin.material.dispose(); b.tag?.material.map.dispose(); b.tag?.material.dispose() }
    this.gBola?.geo.dispose(); this.gBola?.mat.dispose(); this.gBola?.ring.dispose()
    this.bits.im.geometry.dispose(); this.bits.im.dispose()
    this.sun.shadow.map?.dispose()
    this.r.dispose()
    this.r.forceContextLoss()
  }
}

/** gambar kecil tiap hewan untuk layar persiapan */
export function potret(px = 128) {
  const c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true })
  r.setSize(px, px, false)
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10), sun = new THREE.DirectionalLight('#fff', 2.6)
  sun.position.set(-2, 3, 3); cam.position.set(0, 0.45, 2.1); cam.lookAt(0, 0, 0)
  s.add(sun, new THREE.HemisphereLight('#fff', '#c8b8e8', 1.9))
  const out = TINT.map((_, i) => { const b = buatBola(i); b.hewan.rotation.set(0.12, -0.5, 0); b.hewan.scale.setScalar(0.56); Object.assign(b.putar.material, { map: null, opacity: 0.3 }); b.putar.material.color.set(TINT[i]); s.add(b.root); r.render(s, cam); s.remove(b.root); b.free(); return c.toDataURL() })
  r.dispose(); r.forceContextLoss()
  return out
}
