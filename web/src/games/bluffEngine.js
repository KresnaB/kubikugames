// Panggung 3D Bual-bualan. Semua pose dihitung dari keadaan server + `buka` (berapa kelompok jawaban yang sudah dibuka),
// jadi yang baru masuk di tengah ronde langsung melihat posisi akhir tanpa memutar ulang adegannya.
// Tata letak dihitung dalam piksel layar lalu diterjemahkan ke dunia, supaya papan & boneka pas di HP maupun desktop.
import * as THREE from 'three'
import { bake, rbox, box, ball, cyl, cone, torus, toon, outlineMat } from './kartModels.js'
import { COLORS } from './kartChars.js'

const PI = Math.PI, INK = '#1b1430', KAYU = '#f3c899', EMAS = '#ffc928', PUTIH = '#fffdf5'
const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color()
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const halus = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
const PW = 2.9, PH = 1 // ukuran papan jawaban
const FOV = 30, TAN = Math.tan((FOV * PI) / 360)
const Z_PAPAN = -1, Z_FOKUS = 2.2, Z_TIRAI = 1.5
const TINGGI = 2.05 // tinggi boneka berikut topinya

// ---------- boneka ----------
const TOPI = [
  () => [[cone(0.66, 0.36, 22), '#dfb766', [0, 0.88, 0]], [torus(0.6, 0.035, 5, 22), '#a9793a', [0, 0.72, 0], [PI / 2, 0, 0]]], // caping
  () => [[cyl(0.36, 0.41, 0.32, 22), '#26233a', [0, 0.84, -0.02]], [cyl(0.37, 0.37, 0.03, 22), '#3b3658', [0, 1, -0.02]]], // peci
  () => [[cyl(0.58, 0.58, 0.05, 22), '#3a2b63', [0, 0.72, 0]], [cyl(0.36, 0.32, 0.5, 22), '#3a2b63', [0, 0.97, 0]], [cyl(0.335, 0.335, 0.11, 22), '#ff5a5f', [0, 0.8, 0]]], // topi sulap
  () => [[new THREE.SphereGeometry(0.47, 18, 8, 0, PI * 2, 0, PI / 2), '#ffcf33', [0, 0.5, 0]], [cyl(0.53, 0.53, 0.05, 22), '#f0b400', [0, 0.52, 0.05]], [rbox(0.12, 0.12, 0.8, 0.05), '#f0b400', [0, 0.95, 0]]], // helm proyek
  () => [[cone(0.29, 0.62, 18), '#ff5fb0', [0, 1.02, 0]], [torus(0.2, 0.035, 5, 18), PUTIH, [0, 0.93, 0], [PI / 2, 0, 0]], [torus(0.11, 0.03, 5, 14), PUTIH, [0, 1.12, 0], [PI / 2, 0, 0]], [ball(0.1, 10, 8), EMAS, [0, 1.34, 0]]], // topi pesta
  () => [[cyl(0.37, 0.35, 0.18, 22), EMAS, [0, 0.78, 0]], ...Array.from({ length: 7 }, (_, i) => [cone(0.1, 0.26, 6), EMAS, [Math.cos((i / 7) * PI * 2) * 0.31, 0.98, Math.sin((i / 7) * PI * 2) * 0.31]]), [ball(0.06, 8, 6), '#ff4d4d', [0, 0.79, 0.36]]], // mahkota
  () => [[cyl(0.68, 0.68, 0.05, 24), '#a8673a', [0, 0.72, 0], [0, 0, 0], [1, 1, 0.8]], [rbox(0.62, 0.38, 0.52, 0.16, 3), '#a8673a', [0, 0.9, 0]], [cyl(0.33, 0.33, 0.07, 20), '#5b3218', [0, 0.77, 0], [0, 0, 0], [1, 1, 0.86]]], // topi koboi
  () => [[ball(0.5, 18, 10), '#19a5a0', [0.08, 0.76, 0], [0, 0, -0.18], [1, 0.36, 1]], [cyl(0.03, 0.04, 0.14, 6), '#0f7a78', [0.12, 0.98, 0]]], // baret
]
const geoBadan = (w) => bake([
  [ball(0.4, 20, 14), w, [0, 0.58, 0], [0, 0, 0], [1, 1.08, 0.84]],
  [torus(0.2, 0.07, 6, 16), PUTIH, [0, 0.98, 0.01], [PI / 2, 0, 0]],
  ...[-1, 1].map((s) => [ball(0.17, 12, 8), '#4a2f22', [s * 0.18, 0.11, 0.07], [0, 0, 0], [1, 0.72, 1.4]]),
])
const geoKepala = (k) => bake([
  [ball(0.44, 24, 18), KAYU, [0, 0.4, 0], [0, 0, 0], [1, 0.96, 0.95]],
  ...[-1, 1].flatMap((s) => [
    [ball(0.1, 10, 8), '#ff9c86', [s * 0.27, 0.27, 0.3], [0, s * 0.6, 0], [1, 0.7, 0.35]],
    [ball(0.1, 10, 8), KAYU, [s * 0.44, 0.38, 0], [0, 0, 0], [0.5, 1, 0.8]],
  ]),
  ...TOPI[k % TOPI.length](),
])
const geoLengan = (w) => bake([[new THREE.CapsuleGeometry(0.085, 0.26, 4, 10), w, [0, -0.18, 0]], [ball(0.115, 12, 9), KAYU, [0, -0.41, 0]]])

/** kanvas -> tekstur yang ikut tajam di layar */
function tekstur(w, h, f) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  f(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function bagiBaris(g, teks, lebar) {
  const out = ['']
  for (let kata of teks.split(/\s+/)) {
    while (g.measureText(kata).width > lebar && kata.length > 1) { // kata tanpa spasi yang kepanjangan
      let n = kata.length - 1
      while (n > 1 && g.measureText(kata.slice(0, n)).width > lebar) n--
      if (out.at(-1)) out.push('')
      out[out.length - 1] = kata.slice(0, n); out.push(''); kata = kata.slice(n)
    }
    const c = out.at(-1) ? out.at(-1) + ' ' + kata : kata
    if (g.measureText(c).width <= lebar) out[out.length - 1] = c
    else out.push(kata)
  }
  return out
}
/** ukuran huruf terbesar yang masih muat, lalu tulis; (x, y) = tengah-kiri kotak */
function tulis(g, teks, x, y, lebar, tinggi, font, max, min = 26, tengah = false) {
  let px = max, baris
  for (; ; px -= 4) { g.font = `700 ${px}px ${font}`; baris = bagiBaris(g, teks, lebar); if (px <= min || baris.length * px * 1.06 <= tinggi) break }
  g.textAlign = tengah ? 'center' : 'left'; g.textBaseline = 'middle'
  baris.forEach((b, i) => g.fillText(b, tengah ? x + lebar / 2 : x, y + (i - (baris.length - 1) / 2) * px * 1.06))
}
const kotak = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r) }

export class BluffEngine {
  constructor(canvas, cb = {}) {
    this.canvas = canvas; this.cb = cb // sfx(nama), tata({ papan, orang })
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.font = getComputedStyle(canvas).fontFamily
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#1c1140')
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120)
    this.umum = new THREE.HemisphereLight('#fff1dc', '#6a4aa8', 2.1)
    this.utama = new THREE.DirectionalLight('#fff4dc', 1.9)
    this.utama.position.set(-3, 8, 9)
    this.scene.add(this.umum, this.utama)
    this.toon = toon()
    this.tepi = outlineMat(0.022)
    this.orang = []; this.papan = []; this.koin = []; this.lencana = new Map()
    this.t = 0; this.last = 0; this.redup = 0; this.tirai = 1; this.tutupSampai = 0.5; this.v = null; this.buka = 0; this.sorot = null; this.konf = 9; this.atas = 0; this.acara = []
    this.bangun()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  async init() { await this.r.compileAsync(this.scene, this.cam) }

  // ---------- panggung ----------
  bangun() {
    const s = this.scene, basic = (o) => new THREE.MeshBasicMaterial(o), tambah = (g, m, p) => { const x = new THREE.Mesh(g, m); if (p) x.position.set(...p); s.add(x); return x }
    // layar belakang: langit malam dengan bulan
    const langit = tekstur(512, 512, (g, w, h) => {
      const a = g.createLinearGradient(0, 0, 0, h)
      a.addColorStop(0, '#241457'); a.addColorStop(0.5, '#5a2d92'); a.addColorStop(0.8, '#d0568f'); a.addColorStop(1, '#ff9e5e')
      g.fillStyle = a; g.fillRect(0, 0, w, h)
      const b = g.createRadialGradient(w / 2, h * 0.62, 10, w / 2, h * 0.62, h * 0.55)
      b.addColorStop(0, 'rgba(255,214,140,.55)'); b.addColorStop(1, 'rgba(255,214,140,0)')
      g.fillStyle = b; g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'
      for (let i = 0; i < 70; i++) { g.globalAlpha = 0.25 + ((i * 37) % 60) / 100; g.beginPath(); g.arc((i * 193) % w, (i * 71) % (h * 0.6), 0.8 + (i % 3) * 0.6, 0, 7); g.fill() }
    })
    this.langit = tambah(new THREE.PlaneGeometry(1, 1), basic({ map: langit }), [0, 0, -6])
    // bukit potongan karton, berlapis
    const bukit = (warna, f) => { const b = new THREE.Shape(); b.moveTo(-1, -0.3); for (let i = 0; i <= 40; i++) b.lineTo(-1 + i / 20, f(i / 40)); b.lineTo(1, -0.3); return new THREE.Mesh(new THREE.ShapeGeometry(b), basic({ color: warna })) }
    this.bukit = [bukit('#7c3a8f', (u) => 0.75 + Math.sin(u * 9) * 0.22 + Math.sin(u * 21) * 0.06), bukit('#532a7d', (u) => 0.45 + Math.sin(u * 7 + 2) * 0.2 + Math.sin(u * 17) * 0.05)]
    this.bukit.forEach((b, i) => { b.position.z = -5.4 + i * 0.6; s.add(b) })
    // gunungan di kiri dan kanan
    const daun = new THREE.Shape()
    daun.moveTo(0, 3.2); daun.bezierCurveTo(0.25, 2.5, 1.15, 1.9, 1.05, 1.1); daun.bezierCurveTo(1, 0.6, 0.55, 0.5, 0.5, 0); daun.lineTo(-0.5, 0); daun.bezierCurveTo(-0.55, 0.5, -1, 0.6, -1.05, 1.1); daun.bezierCurveTo(-1.15, 1.9, -0.25, 2.5, 0, 3.2)
    const g1 = new THREE.ExtrudeGeometry(daun, { depth: 0.08, bevelEnabled: false }), g2 = g1.clone().translate(0, 0, 0.06)
    const pohon = [[box(0.09, 1.9, 0.05), EMAS, [0, 1.05, 0.17]], ...[-1, 1].flatMap((k) => [0.7, 1.15, 1.6].map((y, i) => [box(0.62 - i * 0.14, 0.07, 0.05), EMAS, [k * (0.27 - i * 0.05), y, 0.17], [0, 0, k * 0.6]])), [ball(0.15, 12, 8), '#ff5a5f', [0, 2.2, 0.17], [0, 0, 0], [1, 1, 0.4]], [torus(0.24, 0.035, 5, 20), EMAS, [0, 2.2, 0.17]]]
    const gg = bake([[g1, EMAS, [0, -0.06, 0], [0, 0, 0], [1.08, 1.05, 1]], [g2, '#3f1f6e'], ...pohon])
    this.gunungan = [-1, 1].map(() => tambah(gg, this.toon, [0, 0, -3.4]))
    // lantai papan kayu + bibir panggung
    const lantai = tekstur(512, 256, (g, w, h) => {
      for (let i = 0; i < 16; i++) { g.fillStyle = ['#b9713c', '#c67c44', '#ae6835', '#bf7640'][(i * 7) % 4]; g.fillRect((i * w) / 16, 0, w / 16, h); g.fillStyle = 'rgba(60,25,10,.55)'; g.fillRect((i * w) / 16, 0, 2, h); g.fillStyle = 'rgba(60,25,10,.35)'; g.fillRect((i * w) / 16, ((i * 97) % h), w / 16, 2) }
    })
    lantai.wrapS = THREE.RepeatWrapping; lantai.repeat.set(2, 1)
    this.lantai = tambah(new THREE.PlaneGeometry(1, 7.5).rotateX(-PI / 2), basic({ map: lantai }), [0, 0, -2.4])
    this.bibir = tambah(box(1, 6, 0.3), basic({ color: '#4c1430' }), [0, -3.02, 1.35])
    this.garis = tambah(box(1, 0.09, 0.34), basic({ color: EMAS }), [0, -0.03, 1.36])
    // lampu kaki
    this.kaki = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 6), basic({ color: '#ffe9a8' }), 11)
    s.add(this.kaki)
    // tirai: lipatan sudah diberi terang-gelap di warna verteks
    const kain = (nx, ny, f) => { const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const [z, w] = f(p.getX(i) + 0.5, p.getY(i) + 0.5, i, p); p.setZ(i, z); w.toArray(c, i * 3) } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g }
    const merah = (k) => new THREE.Color('#d5243f').lerp(new THREE.Color('#5c0a24'), 1 - k)
    const gt = kain(90, 24, (u, y) => { const l = Math.sin(u * PI * 2 * 8 + Math.sin(y * 3) * 0.5); return [l * 0.14, y < 0.045 ? new THREE.Color(EMAS).multiplyScalar(0.75 + l * 0.25) : merah(0.5 + l * 0.5)] }).translate(0.5, 0.5, 0)
    this.mTirai = basic({ vertexColors: true, side: THREE.DoubleSide })
    this.kain = [1, -1].map((k) => { const m = tambah(gt, this.mTirai, [0, 0, Z_TIRAI]); m.userData.k = k; return m })
    const gv = kain(120, 10, (u, y, i, p) => { const l = Math.abs(Math.sin(u * PI * 7)), b = 0.35 + 0.65 * Math.sqrt(l); p.setY(i, 0.5 - (1 - y) * b); return [0.1 * l, y < 0.16 ? new THREE.Color(EMAS) : merah(0.45 + 0.55 * l * (0.6 + 0.4 * Math.abs(Math.sin(u * PI * 35))))] })
    this.lambrekin = tambah(gv, this.mTirai, [0, 0, Z_TIRAI + 0.2])
    // bintang gantung
    const bt = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + PI / 2, q = i % 2 ? 0.45 : 1; bt[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) }
    this.gBintang = new THREE.ExtrudeGeometry(bt, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.12)
    this.bintang = new THREE.InstancedMesh(this.gBintang, new THREE.MeshToonMaterial({ color: '#ffd75a', gradientMap: this.toon.gradientMap }), 9)
    s.add(this.bintang)
    this.gPusing = bake([0, 1, 2].map((i) => [this.gBintang, EMAS, [Math.cos((i / 3) * PI * 2) * 0.55, 0, Math.sin((i / 3) * PI * 2) * 0.55], [0, i, 0], 0.1]))
    // sorot lampu: kerucut yang memudar ke bawah
    const gs = new THREE.CylinderGeometry(0.12, 1, 1, 28, 1, true).translate(0, -0.5, 0), n = gs.attributes.position.count, cs = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) C.set('#ffe7a6').multiplyScalar(gs.attributes.position.getY(i) > -0.5 ? 0.5 : 0.07).toArray(cs, i * 3)
    gs.setAttribute('color', new THREE.BufferAttribute(cs, 3))
    this.mSorot = basic({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    this.lampu = [0, 1, 2].map((i) => tambah(gs, i ? this.mSorot : this.mSorot.clone(), [0, 0, 0]))
    this.lampu[0].visible = false
    // podium akhir
    this.podium = [0, 1, 2].map((i) => {
      const p = new THREE.Group(), w = [EMAS, '#cfd6e6', '#d98a4a'][i]
      p.add(new THREE.Mesh(bake([[rbox(1.3, 2, 1, 0.08), '#7a2f8f', [0, -1, 0]], [rbox(1.4, 0.14, 1.1, 0.05), w, [0, -0.05, 0]]]), this.toon))
      const a = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), basic({ transparent: true, map: tekstur(128, 128, (g) => { g.fillStyle = w; tulis(g, String(i + 1), 0, 70, 128, 128, this.font, 116, 26, true) }) }))
      a.position.set(0, -0.36, 0.52); p.add(a); p.position.set(0, -0.02, -0.4); p.visible = false; s.add(p)
      return p
    })
    // konfeti & bayangan
    this.konfeti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), basic({ side: THREE.DoubleSide }), 140)
    this.konfeti.frustumCulled = false; this.konfeti.visible = false; s.add(this.konfeti)
    for (let i = 0; i < 140; i++) this.konfeti.setColorAt(i, C.set(COLORS[i % 8]))
    this.mBayang = basic({ color: '#2a0f1c', transparent: true, opacity: 0.35, depthWrite: false }); this.gBayang = new THREE.CircleGeometry(0.44, 24).rotateX(-PI / 2)
    // bahan papan jawaban
    this.gPapan = bake([[rbox(PW + 0.14, PH + 0.14, 0.09, 0.08, 2), '#8a4b24'], [rbox(PW + 0.02, PH + 0.02, 0.12, 0.06, 2), '#5b2d14'], ...[-1, 1].flatMap((k) => [[ball(0.055, 8, 6), EMAS, [k * PW * 0.36, PH / 2 + 0.07, 0]], [cyl(0.016, 0.016, 14, 5), '#d9b98a', [k * PW * 0.36, PH / 2 + 7.1, 0]]])])
    this.gMuka = new THREE.PlaneGeometry(PW, PH)
    this.gPilih = rbox(PW + 0.32, PH + 0.32, 0.06, 0.03, 3)
    this.mPilih = basic({ color: '#ff4fa3' })
    this.gKoin = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24).rotateX(PI / 2)
    this.gKoinMuka = new THREE.CircleGeometry(0.185, 28)
    this.mKoin = basic({ color: PUTIH })
  }

  // ---------- pemain ----------
  gambarLencana(emoji) {
    if (!this.lencana.has(emoji)) this.lencana.set(emoji, new THREE.MeshBasicMaterial({ transparent: true, map: tekstur(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.font = '84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(emoji, 64, 71) }) }))
    return this.lencana.get(emoji)
  }
  buatOrang(ps, info) {
    for (const o of this.orang) { this.scene.remove(o.akar, o.bayang); for (const g of o.geo) g.dispose() }
    this.orang = ps.map((p, i) => {
      const w = COLORS[i % 8], o = { id: p.id, i, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, hidung: 0, vh: 0, mauHidung: 0, laku: null, pose: { hy: 0, hx: 0, hz: 0, lx: 0, lz: -0.2, rx: 0, rz: 0.2, m: 0.25, r: 0 }, kedip: i * 0.7, geo: [] }
      const pasang = (g, induk, garis = true) => { o.geo.push(g); const m = new THREE.Mesh(g, this.toon); induk.add(m); if (garis) m.add(new THREE.Mesh(g, this.tepi)); return m }
      o.akar = new THREE.Group()
      pasang(geoBadan(w), o.akar)
      const l = new THREE.Mesh(this.gKoinMuka, this.gambarLencana(info(p.id).avatar)); l.position.set(0, 0.62, 0.352); l.rotation.x = -0.08; o.akar.add(l)
      o.kepala = new THREE.Group(); o.kepala.position.y = 0.98; o.akar.add(o.kepala)
      pasang(geoKepala(i), o.kepala)
      // mata, alis, mulut, hidung
      const mata = bake([-1, 1].flatMap((k) => [[ball(0.095, 14, 10), PUTIH, [k * 0.155, 0, 0], [0, k * 0.3, 0], [0.95, 1.2, 0.5]], [ball(0.05, 10, 8), INK, [k * 0.15, -0.005, 0.04], [0, 0, 0], [0.95, 1.2, 0.5]], [ball(0.016, 6, 5), PUTIH, [k * 0.15 + 0.015, 0.03, 0.068]]]))
      o.mata = pasang(mata, o.kepala, false); o.mata.position.set(0, 0.47, 0.385)
      const alis = [-1, 1].map((k) => { const a = pasang(rbox1(0.15, 0.035, 0.04, '#6b3f22'), o.kepala, false); a.position.set(k * 0.16, 0.63, 0.385); return a }); o.alis = alis
      o.mulut = pasang(bake([[ball(0.1, 14, 8), '#7a1730', [0, 0, 0], [0, 0, 0], [1, 1, 0.35]], [ball(0.055, 10, 6), '#ff6b7a', [0, -0.045, 0.012], [0, 0, 0], [1, 0.6, 0.45]]]), o.kepala, false); o.mulut.position.set(0, 0.175, 0.372); o.mulut.rotation.x = 0.35
      o.batang = pasang(bake([[new THREE.CylinderGeometry(0.052, 0.068, 1, 12).rotateX(PI / 2).translate(0, 0, 0.5), '#e8ac74']]), o.kepala); o.batang.position.set(0, 0.35, 0.38)
      o.ujung = pasang(bake([[ball(0.075, 12, 9), '#ff7a5c']]), o.kepala)
      o.tangan = [-1, 1].map((k) => { const g = new THREE.Group(); g.position.set(k * 0.36, 0.84, 0); pasang(geoLengan(w), g); o.akar.add(g); return g })
      o.pensil = pasang(bake([[cyl(0.03, 0.03, 0.34, 6), '#ffb52e', [0, 0.1, 0]], [cone(0.03, 0.09, 6), INK, [0, -0.11, 0], [PI, 0, 0]], [cyl(0.032, 0.032, 0.06, 6), '#ff5fb0', [0, 0.29, 0]]]), o.tangan[1], false); o.pensil.position.set(-0.02, -0.45, 0.1); o.pensil.rotation.set(1.3, 0, 0.3)
      o.kertas = pasang(bake([[box(0.4, 0.5, 0.02), PUTIH], ...[0, 1, 2, 3].map((j) => [box(0.28, 0.02, 0.025), '#8d86b5', [0, 0.15 - j * 0.1, 0]])]), o.akar, false); o.kertas.position.set(0.02, 0.62, 0.62); o.kertas.rotation.x = -0.9
      o.pusing = new THREE.Mesh(this.gPusing, this.toon); o.pusing.position.y = 1.95; o.pusing.visible = false; o.akar.add(o.pusing)
      o.bayang = new THREE.Mesh(this.gBayang, this.mBayang)
      this.scene.add(o.akar, o.bayang)
      return o
    })
  }

  // ---------- papan jawaban ----------
  buatPapan(v) {
    this.buangPapan()
    this.papan = v.options.map((o, i) => {
      const g = new THREE.Group(), muka = new THREE.MeshBasicMaterial({ map: tekstur(768, 264, (c, w, h) => {
        this.kertas(c, w, h, '#fff3d6', '#f3dfb4')
        c.fillStyle = '#7c4dff'; c.beginPath(); c.arc(84, h / 2, 54, 0, 7); c.fill()
        c.fillStyle = '#fff'; tulis(c, String.fromCharCode(65 + i), 30, h / 2 + 5, 108, 110, this.font, 76, 26, true)
        c.fillStyle = INK; tulis(c, o.text, 160, h / 2 + 3, w - 184, h - 34, this.font, 92)
      }) })
      g.add(new THREE.Mesh(this.gPapan, this.toon))
      const a = new THREE.Mesh(this.gMuka, muka); a.position.z = 0.064; g.add(a)
      const pilih = new THREE.Mesh(this.gPilih, this.mPilih); pilih.visible = false; g.add(pilih)
      g.position.set(0, 40, Z_PAPAN)
      this.scene.add(g)
      return { i, g, muka, pilih, punggung: null, p: new THREE.Vector3(0, 40, Z_PAPAN), vp: new THREE.Vector3(), s: 1, vs: 0, r: 0, vr: 0, mulai: this.t + 0.15 + i * 0.09, fokusT: 0, jatuh: false }
    })
  }
  kertas(c, w, h, a, b) {
    c.fillStyle = a; c.fillRect(0, 0, w, h)
    c.strokeStyle = b; c.lineWidth = 3
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(0, k * 32 + 10); c.bezierCurveTo(w * 0.3, k * 32 - 6, w * 0.6, k * 32 + 26, w, k * 32 + 8); c.stroke() }
  }
  /** sisi belakang: siapa pengarangnya dan siapa yang memilih; tepi bawah disisakan untuk koin avatar */
  buatPunggung(p, o, info) {
    if (p.punggung) return
    const nama = (l) => l.map((id) => info(id).name).join(', ')
    const m = new THREE.MeshBasicMaterial({ map: tekstur(768, 264, (c, w, h) => {
      this.kertas(c, w, h, o.real ? '#3ddc97' : '#ffc65c', o.real ? '#33c586' : '#f5b544')
      c.fillStyle = INK; tulis(c, o.text, 90, 62, w - 180, 104, this.font, 72, 26, true)
      c.fillStyle = o.real ? '#07573a' : '#8a2b0a'; tulis(c, o.real ? '✔ JAWABAN ASLI' : `Bualan ${nama(o.by)}`, 24, 140, w - 48, 40, this.font, 38, 18, true)
      c.fillStyle = INK; tulis(c, o.pickers.length ? `${o.real ? 'Benar' : 'Tertipu'}: ${nama(o.pickers)}` : 'Tidak ada yang memilih', 24, 184, w - 48, 40, this.font, 36, 18, true)
    }) })
    const b = new THREE.Mesh(this.gMuka, m); b.rotation.y = PI; b.position.z = -0.064; p.g.add(b); p.punggung = m
  }
  buangPapan() {
    for (const p of this.papan) { this.scene.remove(p.g); for (const m of [p.muka, p.punggung]) if (m) { m.map.dispose(); m.dispose() } }
    for (const k of this.koin) this.scene.remove(k.g)
    this.papan = []; this.koin = []
  }

  // ---------- keadaan ----------
  /** x: { buka, me, atas (px bawah papan pertanyaan), info(id) => { name, avatar } } */
  set(v, x) {
    const awal = !this.v, lama = this.v, bukaLama = this.buka
    this.v = v; this.buka = x.buka; this.info = x.info; this.me = x.me
    const kunci = v.players.map((p) => p.id + x.info(p.id).avatar).join()
    if (kunci !== this.kunci) { this.kunci = kunci; this.buatOrang(v.players, x.info); this.baru = true }
    const ronde = !awal && v.phase === 'write' && (lama.phase !== 'write' || lama.round !== v.round)
    if (ronde) { this.tutupSampai = this.t + 0.75; this.cb.sfx?.('tirai') }
    const ada = v.phase === 'vote' || v.phase === 'reveal', kp = v.round + v.options.map((o) => o.text).join('|')
    if (ada && kp !== this.kp) { this.kp = kp; this.buatPapan(v); this.baru = true }
    this.atas = x.atas
    if (this.baru || awal || this.n !== v.players.length || this.atasLama !== x.atas) this.resize()
    this.baru = false; this.atasLama = x.atas
    // langsung ke pose akhir kalau baru masuk / tab baru dibuka / lebih dari satu langkah terlewat
    const lompat = awal || (v.phase === 'reveal' && (this.buka - bukaLama > 1 || lama?.phase === 'write')) || v.phase === 'over'
    const dibuka = v.phase === 'reveal' ? v.order.slice(0, this.buka) : []
    if (v.phase === 'reveal') {
      for (const k of dibuka) for (const i of k) if (this.papan[i]) { this.buatPunggung(this.papan[i], v.options[i], x.info); this.buatKoin(i, v.options[i], lompat, k.length > 1) }
      if (!lompat && this.buka > bukaLama && this.buka <= v.order.length) this.adegan(v, v.order[this.buka - 1])
      if (!lompat && lama?.phase === 'vote') this.nanti((v.step_ms - 1230) / 1000, () => this.cb.sfx?.('drum')) // pukulan akhirnya (1,23 dtk) jatuh tepat saat papan pertama dibuka
    }
    for (const o of this.orang) {
      o.mauHidung = v.phase === 'reveal' ? dibuka.flat().reduce((a, i) => a + (v.options[i].by.includes(o.id) ? v.options[i].pickers.length : 0), 0) : 0
      if (lompat) { o.hidung = o.mauHidung; o.vh = 0 }
    }
    if (v.phase === 'over') {
      const urut = [...v.players].sort((a, b) => b.score - a.score)
      urut.forEach((p, i) => { this.orang.find((o) => o.id === p.id).juara = i })
      if (lama?.phase !== 'over') { this.pesta = 0; if (lama) this.cb.sfx?.('tepuk') }
    } else for (const o of this.orang) o.juara = null
    this.tempatOrang(awal || this.kunciLama !== kunci); this.kunciLama = kunci
    if (awal) for (const p of this.papan) { const h = this.tuju(p); p.p.copy(h.p); p.s = h.s; p.r = h.r; p.jatuh = true }
  }
  nanti(d, f) { this.acara.push([this.t + d, f]) }
  laku(id, k, d) { const o = this.orang.find((q) => q.id === id); if (o) o.laku = { k, t: this.t, d } }
  adegan(v, grup) {
    const os = grup.map((i) => v.options[i]), o = os[0]
    this.cb.sfx?.('card')
    if (os.every((q) => !q.real && !q.pickers.length)) { for (const q of os) for (const id of q.by) this.laku(id, 'malu', 1.8); return }
    if (o.real) this.nanti(0.55, () => { if (o.pickers.length) { for (const id of o.pickers) this.laku(id, 'lompat', 2.2); this.cb.sfx?.('tepuk'); this.konf = 0 } else { for (const q of this.orang) this.laku(q.id, 'kaget', 1.8); this.cb.sfx?.('tawa') } })
    else this.nanti(0.95, () => { for (const id of o.pickers) this.laku(id, 'kaget', 1.7); for (const id of o.by) this.laku(id, 'tawa', 1.9); this.cb.sfx?.('boing'); this.cb.sfx?.('tawa') })
  }
  buatKoin(i, o, langsung, diam) {
    if (this.koin.some((k) => k.i === i)) return
    o.pickers.forEach((id, j) => {
      const g = new THREE.Group(), n = o.pickers.length
      g.add(new THREE.Mesh(this.gKoin, this.mKoin)); const m = new THREE.Mesh(this.gKoinMuka, this.gambarLencana(this.info(id).avatar)); m.position.z = 0.027; g.add(m)
      this.scene.add(g)
      const jarak = Math.min(0.42, (PW - 0.3) / n)
      this.koin.push({ i, id, g, x: (j - (n - 1) / 2) * jarak, z: 0.1 + (j % 2) * 0.02, t0: langsung || diam || this.calm ? -9 : this.t + 0.45 + j * 0.08, bunyi: langsung })
    })
  }

  // ---------- tata letak ----------
  /** titik dunia di bidang z yang tampak di piksel (px, py) */
  titik(px, py, z) { const H = 2 * (this.d - z) * TAN; return V.set((px / this.w - 0.5) * H * (this.w / this.h), this.cy + (0.5 - py / this.h) * H, z) }
  layar(x, y, z) { V.set(x, y, z).project(this.cam); return [((V.x + 1) / 2) * this.w, ((1 - V.y) / 2) * this.h] }
  resize() {
    const w = (this.w = this.canvas.clientWidth || 1), h = (this.h = this.canvas.clientHeight || 1), n = (this.n = this.v?.players.length ?? 4), c = this.cam
    this.r.setSize(w, h, false)
    const rapat = w / n < 74, pendek = h < 460, kakiPx = rapat ? 58 : pendek ? 32 : 40 // nama dua tingkat kalau berdesakan; layar pendek: ruang diutamakan untuk papan
    const u = Math.min(w / (Math.max(n * 1.08, 4.4) + 0.7), (h * (pendek ? 0.23 : 0.29)) / TINGGI)
    const H = h / u, W = w / u, d = (this.d = H / (2 * TAN))
    this.cy = H * (0.5 - kakiPx / h) * ((d - 0.6) / d)
    c.aspect = w / h; c.position.set(0, this.cy, d); c.updateProjectionMatrix(); c.updateMatrixWorld()
    this.jarak = Math.min((W * 0.88) / n, 1.75)
    // set panggung mengikuti ukuran layar
    const lebar = (z) => ((d - z) / d) * W, tinggi = (z) => ((d - z) / d) * H
    this.langit.scale.set(lebar(-6) * 1.05, tinggi(-6) * 1.05, 1); this.langit.position.y = this.cy
    this.bukit.forEach((b, i) => { b.scale.set(lebar(-5.4) * 0.52, Math.min(3.4, H * 0.3), 1); b.position.y = i * -0.2 })
    this.gunungan.forEach((g, i) => { const k = i ? 1 : -1, s = Math.min(1.25, H * 0.13); g.scale.setScalar(s); g.position.x = k * (lebar(-3.4) / 2 - 1.25 * s - W * 0.05); g.rotation.y = -k * 0.25 })
    for (const m of [this.lantai, this.bibir, this.garis]) m.scale.x = lebar(-6) * 1.1
    for (let i = 0; i < 11; i++) this.kaki.setMatrixAt(i, M.makeTranslation(((i + 0.5) / 11 - 0.5) * W * 0.98, 0.04, 1.3))
    this.kaki.instanceMatrix.needsUpdate = true
    const lt = (this.lebarTirai = lebar(Z_TIRAI) * 1.02), tt = tinggi(Z_TIRAI)
    for (const k of this.kain) { k.position.set((-k.userData.k * lt) / 2, -0.12, Z_TIRAI); k.scale.y = tt }
    const hl = Math.min(1.1, H * 0.11); this.lambrekin.scale.set(lebar(Z_TIRAI + 0.2) * 1.03, hl, 1); this.lambrekin.position.y = this.titik(0, 0, Z_TIRAI + 0.2).y - hl / 2 + 0.02
    this.gantung = Array.from({ length: 9 }, (_, i) => { const p = this.titik(((i + 0.5) / 9) * w, h * (0.16 + ((i * 5) % 4) * 0.075), -3); return [p.x, p.y, 0.1 + (i % 3) * 0.05] })
    // sorot dekor dari sudut atas
    ;[1, 2].forEach((j) => { const l = this.lampu[j], k = j === 1 ? -1 : 1; l.position.copy(this.titik(k < 0 ? w * 0.04 : w * 0.96, -10, -2)); l.scale.set(1.6, H * 1.15, 0.7); l.rotation.z = k * -0.42 })
    // papan: pilih jumlah kolom yang membuat papannya paling besar
    const m = this.papan.length, y0 = this.atas + (pendek ? 6 : 10), y1 = h - kakiPx - TINGGI * u - 6, aw = w * 0.885, ah = Math.max(60, y1 - y0)
    let best = { bw: 0 }
    for (let k = 1; k <= 5 && m; k++) { const b = Math.ceil(m / k), bw = Math.min((aw / k) * 0.93, (ah / b) * (pendek ? 0.86 : 0.83) * PW, 330); if (bw > best.bw) best = { bw, k, b } }
    const bh = best.bw / PW, sel = Math.min(ah / (best.b || 1), bh * 1.45), kol = Math.min(aw / (best.k || 1), best.bw * 1.12), tengah = (y0 + y1) / 2
    const rects = this.papan.map((p, i) => {
      const b = Math.floor(i / best.k), isi = Math.min(best.k, m - b * best.k), px = w / 2 + ((i % best.k) - (isi - 1) / 2) * kol, py = tengah + (b - (best.b - 1) / 2) * sel - bh * 0.06
      p.rumah = this.titik(px, py, Z_PAPAN).clone(); p.sr = (best.bw / PW) * (tinggi(Z_PAPAN) / h)
      return { x: px - best.bw / 2, y: py - bh / 2, w: best.bw, h: bh }
    })
    const fw = Math.min(w * 0.88, 560, ah * 0.78 * PW)
    this.fokus = { p: this.titik(w / 2, tengah - (fw / PW) * 0.08, Z_FOKUS).clone(), s: (fw / PW) * (tinggi(Z_FOKUS) / h) }
    if (this.v) this.tempatOrang(true)
    this.rects = rects; this.rapat = rapat
    this.lapor()
  }
  tempatOrang(langsung) {
    const over = this.v?.phase === 'over', n = this.orang.length
    for (const o of this.orang) {
      if (over && o.juara !== null) {
        const j = o.juara, jr = Math.min(1.5, (this.jarak * n) / Math.max(3, Math.min(n, 5)))
        if (j < 3) { o.tx = [0, -1, 1][j] * jr; o.ty = this.tp(j); o.tz = -0.4 } else { const q = j - 3, k = q % 2 ? 1 : -1; o.tx = k * (jr * 1.75 + Math.floor(q / 2) * this.jarak * 0.75); o.ty = 0; o.tz = 0.5 + (Math.floor(q / 2) % 2) * 0.3 }
        const batas = (this.jarak * n) / 2 - 0.2; o.tx = Math.max(-batas, Math.min(batas, o.tx))
      } else { o.tx = (o.i - (n - 1) / 2) * this.jarak; o.ty = 0; o.tz = o.i % 2 ? 0.45 : 0 }
      if (langsung) { o.x = o.tx; o.y = o.ty; o.z = o.tz }
    }
    this.podium.forEach((p, j) => { p.position.x = [0, -1, 1][j] * Math.min(1.5, (this.jarak * n) / Math.max(3, Math.min(n, 5))) })
    if (this.rects) this.lapor()
  }
  tp(j) { return [1.35, 0.95, 0.65][j] * (this.rapat ? 1.2 : 1) }
  lapor() {
    const over = this.v?.phase === 'over', n = this.orang.length
    this.cb.tata?.({ papan: this.rects, orang: Object.fromEntries(this.orang.filter((o) => !over || o.juara < 3).map((o) => { const [x] = this.layar(o.tx, 0, over ? 0 : o.tz); return [o.id, { x, y: this.rapat ? (over ? (o.juara ? 26 : 2) : o.i % 2 ? 26 : 2) : 6, w: this.rapat ? Math.min(92, (this.w / n) * 1.9) : Math.min(150, this.w / n) }] })), rapat: this.rapat })
  }
  tuju(p) {
    const v = this.v, aktif = v.phase === 'vote' || v.phase === 'reveal'
    if (!aktif) return { p: V.set(p.rumah?.x ?? 0, (p.rumah?.y ?? 0) + 14, Z_PAPAN), s: p.sr ?? 1, r: p.r }
    const k = v.phase === 'reveal' ? v.order.findIndex((g) => g.includes(p.i)) : 99, terbuka = k < this.buka
    if (terbuka && k === this.buka - 1 && v.order[k].length === 1 && !(v.options[p.i].pickers.length === 0 && !v.options[p.i].real)) return { p: this.fokus.p, s: this.fokus.s, r: PI, fokus: true }
    return { p: p.rumah, s: p.sr * (this.sorot === p.i ? 1.05 : 1), r: terbuka ? PI : 0 }
  }

  // ---------- gerak ----------
  gerakOrang(o, dt) {
    const v = this.v, t = this.t + o.i * 1.7, kelar = v.done.includes(o.id), P = { hy: 0, hx: 0, hz: 0, lx: 0, lz: -0.2, rx: 0, rz: 0.2, m: 0.25, r: 0, a: 0 }
    let naik = 0, pusing = false
    const tulisan = v.phase === 'write' && !kelar
    if (tulisan) Object.assign(P, { hx: 0.3, hy: Math.sin(t * 0.8) * 0.12, rx: -1.15 + Math.sin(t * 15) * 0.09, rz: -0.35 + Math.sin(t * 7) * 0.08, lx: -1.05, lz: 0.3, m: 0.2, a: 0.25 })
    else if (v.phase === 'write') Object.assign(P, { hx: -0.12, hy: Math.sin(t * 0.9) * 0.65, r: Math.sin(t * 1.8) * 0.05, rx: 0.5, lx: 0.5, m: 0.12, a: -0.2 }) // bersiul pura-pura polos
    else if (v.phase === 'vote' && !kelar) Object.assign(P, { hx: -0.3, hy: Math.sin(t * 0.7) * 0.5, hz: 0.12, rx: -2.1, rz: -0.55, m: 0.14, a: 0.3 })
    else if (v.phase === 'vote') Object.assign(P, { hx: -0.05, rz: 2.75 + Math.sin(t * 3) * 0.08, m: 0.45 })
    else if (v.phase === 'reveal') Object.assign(P, { hx: -0.26, hy: -o.x * 0.09, m: 0.18 })
    else if (o.juara < 3) { Object.assign(P, { rz: 2.6 + Math.sin(t * 6) * 0.2, lz: -2.6 - Math.sin(t * 6 + 1) * 0.2, m: 0.8 }); if (!o.juara) naik = Math.abs(Math.sin(t * 4)) * 0.16 }
    else Object.assign(P, { rx: -1.3, lx: -1.3, rz: -0.25 - Math.max(0, Math.sin(t * 11)) * 0.25, lz: 0.25 + Math.max(0, Math.sin(t * 11)) * 0.25, hy: -o.x * 0.15, m: 0.5 }) // tepuk tangan
    if (o.hidung > 0.05 && v.phase === 'reveal') { P.hy = (o.x < 0 ? 1 : -1) * 0.95; P.hx = -0.2 }
    if (o.laku) {
      const e = this.t - o.laku.t, k = o.laku.k
      if (e > o.laku.d) o.laku = null
      else if (k === 'tawa') { Object.assign(P, { hx: -0.34 + Math.sin(e * 22) * 0.06, rx: -0.9, rz: -0.35, lx: -0.9, lz: 0.35, m: 1, a: -0.3 }); naik = Math.abs(Math.sin(e * 11)) * 0.07 }
      else if (k === 'kaget') { Object.assign(P, { hx: -0.05, hz: Math.sin(e * 9) * 0.26, rz: 1.35 + Math.sin(e * 14) * 0.2, lz: -1.35 + Math.sin(e * 14) * 0.2, m: 0.95, a: 0.5 }); naik = e < 0.35 ? Math.sin((e / 0.35) * PI) * 0.35 : 0; pusing = e > 0.3 }
      else if (k === 'lompat') { Object.assign(P, { hx: -0.15, rz: 2.7, lz: -2.7, m: 1, a: -0.3 }); naik = Math.abs(Math.sin(e * 6.5)) * 0.42 * (1 - e / o.laku.d) }
      else Object.assign(P, { hx: 0.42, hz: Math.sin(e * 5) * 0.08, m: 0.1, a: 0.5 })
    }
    if (this.calm) naik = 0
    const p = o.pose, q = damp(11, dt)
    for (const k in P) p[k] = (p[k] ?? 0) + (P[k] - (p[k] ?? 0)) * q
    const j = damp(4.5, dt), jx = o.tx - o.x, jalan = Math.min(1, Math.abs(jx) * 2)
    o.x += jx * j; o.y += (o.ty - o.y) * j; o.z += (o.tz - o.z) * j
    o.akar.position.set(o.x, o.y + naik + jalan * Math.abs(Math.sin(this.t * 13)) * 0.12, o.z)
    o.akar.rotation.z = p.r; o.akar.scale.y = 1 + Math.sin(t * 2.2) * 0.012
    o.bayang.position.set(o.x, o.y + 0.012, o.z); o.bayang.scale.setScalar(1 - naik * 0.7)
    o.kepala.rotation.set(p.hx, p.hy, p.hz)
    o.tangan[0].rotation.set(p.lx, 0, p.lz); o.tangan[1].rotation.set(p.rx, 0, p.rz)
    o.mulut.scale.set(0.7 + p.m * 0.45, 0.2 + p.m * 0.8, 1)
    o.alis[0].rotation.z = p.a; o.alis[1].rotation.z = -p.a
    o.kedip -= dt; if (o.kedip < 0) o.kedip = 2 + ((this.t * 7.3 + o.i) % 3)
    o.mata.scale.y = o.kedip < 0.11 ? 0.1 : o.laku?.k === 'tawa' ? 0.35 : 1
    // hidung memanjang dengan pegas
    const mau = Math.min(4, o.mauHidung); o.vh += ((mau - o.hidung) * 130 - o.vh * 11) * dt; o.hidung += o.vh * dt
    const L = 0.13 + Math.max(-0.05, o.hidung) * 0.4; o.batang.scale.z = L; o.ujung.position.set(0, 0.35, 0.38 + L)
    o.pensil.visible = o.kertas.visible = tulisan
    o.pusing.visible = pusing; if (pusing) o.pusing.rotation.y = this.t * 6
  }
  loop(ms) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const nyata = Math.min(1, (ms - this.last) / 1000), dt = Math.min(0.05, nyata)
    this.last = ms; this.t += nyata
    const t = this.t, v = this.v
    if (!v) return
    for (let i = 0; i < this.acara.length; i++) if (this.acara[i][0] <= t) this.acara.splice(i--, 1)[0][1]()
    // tirai & redup lampu
    const tutup = t < this.tutupSampai ? 1 : 0, terang = v.phase === 'reveal' && this.buka <= v.order.length ? 1 : 0
    this.tirai += (tutup - this.tirai) * damp(this.calm ? 40 : tutup ? 9 : 3.6, dt)
    for (const k of this.kain) k.scale.x = k.userData.k * this.lebarTirai * (0.055 + 0.455 * this.tirai)
    this.redup += (terang - this.redup) * damp(4, dt)
    const L = 1 - this.redup * 0.42
    this.umum.intensity = 2.1 * L; this.utama.intensity = 1.9 * L
    this.langit.material.color.setScalar(1 - this.redup * 0.5); this.lantai.material.color.setScalar(L); this.mTirai.color.setScalar(L)
    this.bukit.forEach((b, i) => b.material.color.set(i ? '#532a7d' : '#7c3a8f').multiplyScalar(1 - this.redup * 0.5))
    this.mSorot.color.setScalar(0.2 - this.redup * 0.08)
    for (let i = 0; i < 9; i++) { const [x, y, s] = this.gantung[i]; this.bintang.setMatrixAt(i, M.compose(V.set(x, y + Math.sin(t * 0.9 + i) * 0.06, -3), Q.setFromEuler(E.set(0, Math.sin(t * 0.7 + i * 2) * 0.9, Math.sin(t + i) * 0.1)), S.setScalar(s * 1.5))) }
    this.bintang.instanceMatrix.needsUpdate = true
    for (const o of this.orang) this.gerakOrang(o, dt)
    // lampu sorot ke pengarang bualan yang sedang dibuka (atau juara)
    const grup = v.phase === 'reveal' ? v.order[this.buka - 1] : null, op = grup?.length === 1 ? v.options[grup[0]] : null
    const bintang = v.phase === 'over' ? this.orang.find((o) => o.juara === 0) : op && !op.real && op.pickers.length ? this.orang.find((o) => o.id === op.by[0]) : null
    const l0 = this.lampu[0]; l0.visible = !!bintang
    if (bintang) { const top = this.titik(this.w / 2, -20, 0).y; l0.position.set(bintang.x * 0.4, top, -1.5); V.set(bintang.x, bintang.y, -1.5).sub(l0.position); const len = V.length(); l0.scale.set(0.95, len, 0.35); l0.quaternion.setFromUnitVectors(S.set(0, -1, 0), V.normalize()); l0.material.color.setScalar(0.62) }
    // papan
    const sub = dt > 0.025 ? 2 : 1, h = dt / sub
    for (const p of this.papan) {
      if (t < p.mulai && !p.jatuh) continue
      if (!p.jatuh) { p.jatuh = true; p.p.copy(p.rumah); p.p.y += 9; p.s = p.sr; this.cb.sfx?.('move') }
      const q = this.tuju(p), tx = q.p.x, ty = q.p.y, tz = q.p.z
      if (this.calm) { p.p.set(tx, ty, tz); p.s = q.s; p.r = q.r }
      else for (let k = 0; k < sub; k++) {
        p.vp.x += ((tx - p.p.x) * 95 - p.vp.x * 15) * h; p.vp.y += ((ty - p.p.y) * 95 - p.vp.y * 13) * h; p.vp.z += ((tz - p.p.z) * 95 - p.vp.z * 18) * h
        p.p.addScaledVector(p.vp, h)
        p.vs += ((q.s - p.s) * 95 - p.vs * 16) * h; p.s += p.vs * h
        p.vr += ((q.r - p.r) * 46 - p.vr * 9.5) * h; p.r += p.vr * h
      }
      p.g.position.copy(p.p); p.g.scale.setScalar(p.s); p.g.rotation.set(0, p.r, Math.sin(t * 1.2 + p.i) * (q.fokus ? 0.006 : 0.014))
      p.g.visible = p.p.y < this.cy + this.d
      const o = v.options[p.i], samar = v.phase === 'vote' ? (o?.mine ? 0.62 : v.my_pick !== null && v.my_pick !== p.i ? 0.8 : 1) : this.redup && !q.fokus ? 1 - this.redup * 0.35 : 1
      p.muka.color.setScalar(samar); p.punggung?.color.setScalar(samar)
      p.pilih.visible = !q.fokus && (v.my_pick === p.i || this.sorot === p.i)
    }
    // koin avatar terbang dari boneka ke papan pilihannya
    for (const k of this.koin) {
      const p = this.papan[k.i], o = this.orang.find((q) => q.id === k.id), e = Math.min(1, (t - k.t0) / 0.6)
      k.g.visible = e > 0 && p.g.visible
      if (e <= 0) continue
      V.set(k.x, -PH / 2 + 0.02, 0).applyAxisAngle(S.set(0, 1, 0), 0).multiplyScalar(p.s).add(p.p); V.z += k.z * p.s + 0.02
      const s = p.s * 1.12
      if (e < 1 && o) { const h = halus(e); k.g.position.set(o.x, o.y + 0.65, o.z + 0.6).lerp(V, h); k.g.position.y += Math.sin(PI * e) * 0.9; k.g.rotation.y = e * PI * 4; k.g.scale.setScalar(1 + (s - 1) * h) }
      else { if (!k.bunyi) { k.bunyi = true; this.cb.sfx?.('chip') } k.g.position.copy(V); k.g.rotation.y = 0; k.g.scale.setScalar(s) }
    }
    // podium
    this.podium.forEach((p, j) => { const o = this.orang.find((q) => q.juara === j), a = v.phase === 'over' && !!o; p.visible = a; if (a) p.position.y = o.y })
    // konfeti
    if (v.phase === 'over' && !this.calm && (this.pesta ??= 0) < 3 && this.konf > 2.6) { this.konf = 0; this.pesta++ }
    if (this.konf < 3.4 && !this.calm) {
      const e = (this.konf += dt), H = 2 * this.d * TAN
      this.konfeti.visible = true
      for (let i = 0; i < 140; i++) {
        const k = i % 2 ? 1 : -1, a = 0.6 + ((i * 37) % 60) / 100, vv = H * (0.55 + ((i * 53) % 40) / 90), x = k * (this.lebarTirai / 2) - k * Math.cos(a) * vv * 0.75 * (1 - Math.exp(-e * 1.5)), y = 0.6 + Math.sin(a) * vv * e * 1.5 - 2.1 * e * e
        this.konfeti.setMatrixAt(i, M.compose(V.set(x, y, 1.6 + (i % 5) * 0.2), Q.setFromEuler(E.set(e * 5 + i, e * 4 + i * 2, i)), S.setScalar(Math.max(0.001, Math.min(1, (3.4 - e) * 1.5)))))
      }
      this.konfeti.instanceMatrix.needsUpdate = true
    } else this.konfeti.visible = false
    this.r.render(this.scene, this.cam)
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m) { if (m.map) m.map.dispose(); m.dispose() } })
    this.r.dispose()
  }
}
const rbox1 = (w, h, d, c) => bake([[rbox(w, h, d, 0.015), c]])
