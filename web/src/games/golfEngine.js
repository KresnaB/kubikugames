// Mesin Golf Bersama: lubang 3D (three.js). Dunianya digambar oleh GunduEngine, fisikanya dari gundu.wasm (golf_fisika.rs).
// Server menghitung lintasan pukulan; di sini hanya diputar menurut jam lubang. Pukulan sendiri dihitung lokal dulu supaya terasa seketika.
import * as THREE from 'three'
import { nameTag } from './kartEngine.js'
import { ball, bake, cyl, rbox, toon, torus } from './kartModels.js'
import { THEMES } from './kartThemes.js'
import { GunduEngine, kanvasTex, uBola, uLubang } from './gunduEngine.js'
import { temaGolf, WARNA } from './golfTema.js'

const PI = Math.PI, INK = '#1b1430'
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), MX = new THREE.Matrix4(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
const damp = (r, dt) => 1 - Math.exp(-r * dt), lerp = (a, b, t) => a + (b - a) * t, jepit = (x, a, b) => Math.max(a, Math.min(b, x))
const PARTY = ['#ff5a5f', '#ffc928', '#3fd6f2', '#ff5fb0', '#2fce6b', '#fffdf5']
const EV = ['bentur', 'pantul', 'pegas', 'pipa', 'tabrak', 'bibir', 'meriam']
// sama dengan bolak() di gundu_fisika.rs: 0..1..0 dengan berhenti sebentar di kedua ujung
const halus = (u) => { u = jepit(u, 0, 1); return u * u * (3 - 2 * u) }
const bolak = (t, per, d = 0) => { const u = (((t / per + d) % 1) + 1) % 1; return u < 0.5 ? halus((u - 0.08) / 0.38) : 1 - halus((u - 0.58) / 0.38) }

function bolaTex(warna) {
  const terang = new THREE.Color(warna).getHSL({}).l > 0.85
  return kanvasTex(256, 128, (g) => {
    g.fillStyle = warna; g.fillRect(0, 0, 256, 128)
    g.fillStyle = terang ? '#ff4d5e' : '#ffffff'; g.fillRect(0, 52, 256, 24)
    g.fillStyle = 'rgba(0,0,0,.13)'
    for (let y = 0; y < 9; y++) for (let x = 0; x < 18; x++) { g.beginPath(); g.arc(x * 14.22 + (y % 2) * 7, y * 14.2 + 7, 3.6, 0, 7); g.fill() }
  })
}

export class GolfEngine extends GunduEngine {
  constructor(canvas, myId, cb) {
    super(canvas, myId, cb)
    this.bebas = true // kamera bebas berputar: hiasan latar selalu lebih rendah dari lintasan
    Object.assign(this.cam, { fov: 52, near: 0.5, far: 520 })
    this.yaw = this.yawWant = 0; this.pitch = this.pitchWant = 0.5; this.jarak = this.jarakWant = 9.5
    this.bola = []; this.lubang = 0; this.dasarJam = 0; this.peta3 = false
    this.gBola = { geo: new THREE.SphereGeometry(1, 26, 18), bay: new THREE.CircleGeometry(1, 24).rotateX(-PI / 2), mbay: new THREE.MeshBasicMaterial({ color: '#0d0820', transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) }
    const s = this.sun.shadow.camera
    if (s) { s.left = s.bottom = -24; s.right = s.top = 24 }
    this.bidikan(); this.jari = new Map(); this.kendali()
    this.resize()
  }
  async init() { await super.init(); this.K = this.sim.tetapan() }
  cariTema(peta) { const t = temaGolf(peta.theme), [a, b, c] = t.lantai; return { ...t, lantai: [a, b, new THREE.Color(c).lerp(new THREE.Color(a), 0.4)] } }
  jam() { return (performance.now() - this.dasarJam) / 1000 }

  // ---------- lubang ----------
  setPeta(peta, lubang) {
    this.lubang = lubang; this.peta = peta
    this.meta = this.sim.golf(peta)
    this.balls = []; this.cur = new Float32Array(400)
    this.bongkar(); this.bangun(peta)
    this.poses = this.posesOld = this.sim.poses().slice()
    this.rute = [peta.start, ...peta.rute, peta.goal].map((p) => new THREE.Vector3(...p))
    const a = this.rute.find((p, i) => i && V.copy(p).sub(this.rute[0]).setY(0).length() > 2) ?? this.rute.at(-1)
    this.yaw = this.yawWant = Math.atan2(this.rute[0].x - a.x, this.rute[0].z - a.z)
    this.pitch = this.pitchWant = 0.5; this.jarak = this.jarakWant = this.canvas.clientHeight > this.canvas.clientWidth ? 11.5 : 9.5
    this.kurva = new THREE.CatmullRomCurve3(this.rute.filter((p, i) => !i || p.distanceTo(this.rute[i - 1]) > 0.3), false, 'catmullrom', 0.2)
    this.fokus = null; this.look.copy(this.rute[0]); this.peta3 = false
    for (const b of this.bola) { b.anim = null; b.muncul = 0; b.usai = 0; b.err.set(0, 0, 0); b.gol = 0 }
  }
  bangun(peta) {
    super.bangun(peta)
    const T = this.tema, th = THEMES[T.latar], W = this.world, own = (x) => this.own(x), mat = (this.mToon ??= toon())
    // langit: kubah bergradasi yang menyambung dengan kabut di cakrawala
    const kabut = new THREE.Color(T.kabut)
    this.scene.background = kabut; this.scene.fog.color.copy(kabut); this.scene.fog.near = 70; this.scene.fog.far = 230
    const kubah = new THREE.SphereGeometry(400, 24, 14), c = new Float32Array(kubah.attributes.position.count * 3), atas = new THREE.Color(th.sky[0]), tengah = new THREE.Color(th.sky[1]), C = new THREE.Color()
    for (let i = 0; i < c.length / 3; i++) { const h = kubah.attributes.position.getY(i) / 400; C.copy(kabut).lerp(tengah, halus(h / 0.3)).lerp(atas, halus((h - 0.2) / 0.6)); C.toArray(c, i * 3) }
    kubah.setAttribute('color', new THREE.BufferAttribute(c, 3))
    this.kubah = this.mesh(kubah, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })), false)
    this.kubah.renderOrder = -1; this.kubah.receiveShadow = false
    // awan rendah di sekeliling supaya cakrawalanya tidak kosong
    const awan = bake([[ball(1, 9, 7), '#ffffff', [0, 0, 0], [0, 0, 0], [1.5, 0.75, 1]], [ball(0.8, 8, 6), '#ffffff', [1.3, -0.12, 0.2], [0, 0, 0], [1.2, 0.7, 1]], [ball(0.75, 8, 6), '#ffffff', [-1.3, -0.14, -0.1], [0, 0, 0], [1.2, 0.7, 1]]])
    const nA = T.latar === 'gua' ? 0 : this.low ? 14 : 24, im = new THREE.InstancedMesh(own(awan), own(new THREE.MeshBasicMaterial({ color: new THREE.Color(th.cloud ?? '#ffffff').lerp(kabut, th.night ? 0.55 : 0.3), fog: false, transparent: true, opacity: 0.85 })), nA)
    const [bx0, bz0, bx1, bz1] = this.batas, ax = (bx0 + bx1) / 2, az = (bz0 + bz1) / 2, luas = Math.hypot(bx1 - bx0, bz1 - bz0) / 2
    for (let i = 0; i < nA; i++) { const a = i * 2.4 + 0.6, d = luas + 45 + ((i * 37) % 60), s = 5 + ((i * 7) % 6); im.setMatrixAt(i, MX.compose(V.set(ax + Math.cos(a) * d, peta.goal[1] - 16 + ((i * 13) % 34), az + Math.sin(a) * d), Q.setFromAxisAngle(UP, -a + PI / 2), S.setScalar(s))) }
    if (nA) { im.computeBoundingSphere(); W.add(im) }
    // air (atau lahar, kopi, ...) di antara lintasan
    this.airTex = own(kanvasTex(256, 256, (g) => { g.fillStyle = T.air[0]; g.fillRect(0, 0, 256, 256); g.strokeStyle = T.air[1]; g.globalAlpha = 0.55; g.lineWidth = 5; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i * 101) % 230, y = 14 + i * 28; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 16, y - 10, x + 32, y); g.quadraticCurveTo(x + 48, y + 10, x + 62, y); g.stroke() } }))
    const mAir = own(new THREE.MeshLambertMaterial({ map: this.airTex, transparent: true, opacity: 0.9, emissive: T.air[0], emissiveIntensity: T.latar === 'kawah' ? 0.75 : 0.22 }))
    for (const o of peta.isi) if (o.k === 'air') {
      const w = Math.abs(o.b[0] - o.a[0]), d = Math.abs(o.b[1] - o.a[1]), g = new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 5, (uv.getY(i) * d) / 5)
      this.mesh(g, mAir, false).position.set((o.a[0] + o.b[0]) / 2, (o.y ?? 0) - 0.02, (o.a[1] + o.b[1]) / 2)
    }
    // angin: garis-garis yang meluncur searah tiupan; saat jeda tetap terlihat samar supaya daerahnya terbaca
    const wA = ['malam', 'kawah', 'gua', 'pantai', 'bulan', 'angker', 'pantul', 'karang'].includes(peta.theme) ? '#ffffff' : '#2f7fe0', gA = own(new THREE.BoxGeometry(0.11, 0.11, 1))
    this.hembus = this.angin.map(({ o, a, b }) => {
      const u = b.map((x, i) => x - a[i]), arah = new THREE.Vector3(...o.v).normalize(), L = Math.abs(arah.x) * u[0] + Math.abs(arah.y) * u[1] + Math.abs(arah.z) * u[2]
      const n = jepit(Math.round(u[0] * u[1] * u[2] / L * 1.1), 12, 40), m = own(new THREE.MeshBasicMaterial({ color: wA, transparent: true, opacity: 0.6, depthWrite: false })), im = new THREE.InstancedMesh(gA, m, n)
      const isi = Array.from({ length: n }, (_, i) => { const q = u.map((d, k) => a[k] + d * (0.06 + 0.88 * (((i + 1) * [0.7549, 0.5698, 0.3247][k]) % 1))), p = new THREE.Vector3(...q); return { p: p.addScaledVector(arah, -arah.dot(V.set(...a.map((x, k) => (x + b[k]) / 2)).sub(p).negate())), u: (i * 0.618) % 1 } })
      im.frustumCulled = false; im.renderOrder = 3; W.add(im)
      return { o, im, m, isi, arah, L, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), arah), laju: 3 + Math.hypot(...o.v) * 0.35, k: 1 }
    })
    // medan: cakram pusaran di lantai; ungu = menarik, jingga = menolak, biru = memutar
    this.medan = peta.isi.filter((o) => o.k === 'medan').map((o) => {
      const r = o.r ?? 4, tarik = o.tarik ?? 0, putar = o.putar ?? 0, c = tarik < 0 ? '#ff8a2b' : Math.abs(putar) > tarik ? '#2f9bff' : '#a24bff', arah = putar ? -Math.sign(putar) : -Math.sign(tarik)
      const tex = own(kanvasTex(256, 256, (g) => {
        g.translate(128, 128); g.lineCap = 'round'
        for (let k = 0; k < 5; k++) { g.rotate((PI * 2) / 5); g.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 24, a = arah * u * 2.2, d = 14 + u * 104; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d) } g.lineWidth = 11; g.strokeStyle = c; g.stroke(); g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke() }
        g.lineWidth = 6; g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.stroke()
        if (tarik) { g.fillStyle = tarik > 0 ? '#1a0b33' : '#fff3c4'; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill() }
      }))
      const m = own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
      const q = this.mesh(new THREE.CircleGeometry(r, 48).rotateX(-PI / 2), m, false); q.position.set(o.p[0], o.p[1] + 0.04, o.p[2]); q.receiveShadow = false
      return { o, m, q, laju: arah * (0.8 + (Math.abs(tarik) + Math.abs(putar)) * 0.09), k: 1 }
    })
    // meriam: larasnya menoleh menurut jam lubang
    this.meriam = peta.isi.filter((o) => o.k === 'meriam').map((o) => {
      const g = new THREE.Group(), e = ((o.naik ?? 35) * PI) / 180, laras = new THREE.Group()
      this.mesh(bake([[cyl(1, 1.12, 0.12, 28), INK, [0, 0.05, 0]], [torus(0.92, 0.07, 6, 28), '#ffd23d', [0, 0.12, 0], [PI / 2, 0, 0]]]), mat, false, g)
      this.mesh(bake([[ball(0.78, 18, 14), '#3a3560', [0, 0, 0]], [cyl(0.5, 0.62, 1.5, 18), '#4b4580', [0.95, 0, 0], [0, 0, -PI / 2]], [torus(0.52, 0.11, 8, 20), '#ffd23d', [1.68, 0, 0], [0, PI / 2, 0]], [torus(0.62, 0.08, 8, 20), '#ff4d5e', [0.5, 0, 0], [0, PI / 2, 0]], [cyl(0.42, 0.42, 0.06, 18), '#0c0916', [1.72, 0, 0], [0, 0, -PI / 2]]]), mat, true, laras)
      laras.rotation.z = e; laras.position.y = 0.72
      const poros = new THREE.Group(); poros.add(laras); g.add(poros); g.position.set(...o.p); W.add(g)
      const a = [].concat(o.arah ?? 0)
      return { o, poros, laras, a: (a[0] * PI) / 180, b: ((a[1] ?? a[0]) * PI) / 180, k: 0 }
    })
    // kotak item
    const tanya = own(kanvasTex(128, 128, (g) => { g.fillStyle = '#ffb81f'; g.fillRect(0, 0, 128, 128); g.lineWidth = 12; g.strokeStyle = '#fff3c4'; g.strokeRect(6, 6, 116, 116); g.fillStyle = '#4a1f8a'; g.font = '900 92px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 64, 70) }))
    const gk = own(new THREE.BoxGeometry(0.85, 0.85, 0.85)), mk = own(new THREE.MeshLambertMaterial({ map: tanya, emissive: '#ffb81f', emissiveIntensity: 0.25 }))
    this.kotak3 = peta.isi.filter((o) => o.k === 'kotak').map((o) => { const m = new THREE.Mesh(gk, mk); m.castShadow = !this.low; m.position.set(o.p[0], o.p[1] + 0.72, o.p[2]); W.add(m); return { m, y: o.p[1] + 0.72, ada: true, k: 1 } })
    // tanda titik mulai
    const [sx, sy, sz] = peta.start
    const tee = this.mesh(bake([[rbox(1.7, 0.05, 1.7, 0.02), '#fffdf5', [0, 0.02, 0]], [rbox(1.5, 0.06, 1.5, 0.02), T.rel, [0, 0.025, 0]], [cyl(0.2, 0.2, 0.07, 20), '#fffdf5', [0, 0.03, 0]]]), mat, false)
    tee.position.set(sx, sy, sz)
  }
  /** gerbang searah: tirai bening berpanah, tiang di kedua ujungnya */
  gerbang(s, o, m, i) {
    const [hx, hy, hz] = s.h, x = hx > hz, L = (x ? hx : hz) * 2, H = hy * 2, g = new THREE.Group(), ke = x ? Math.sign(o.searah[1]) : Math.sign(o.searah[0]), own = (q) => this.own(q)
    const tex = own(kanvasTex(128, 128, (q) => { q.clearRect(0, 0, 128, 128); q.fillStyle = 'rgba(46,214,110,.38)'; q.fillRect(0, 0, 128, 128); q.strokeStyle = '#ffffff'; q.lineWidth = 13; q.lineCap = q.lineJoin = 'round'; for (const y of [44, 82]) { q.beginPath(); q.moveTo(34, y + 18); q.lineTo(64, y - 12); q.lineTo(94, y + 18); q.stroke() } }))
    tex.repeat.set(Math.max(1, Math.round(L / Math.max(H, 0.8))), 1)
    const bidang = new THREE.PlaneGeometry(L, H)
    this.mesh(bidang, own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })), false, g)
    // panah di lantai menunjukkan arah lewatnya
    const f = new THREE.Shape([[-0.45, 0], [0, 0.7], [0.45, 0], [0, 0.2]].map(([a, b]) => new THREE.Vector2(a, b))), p = this.mesh(new THREE.ShapeGeometry(f).rotateX(PI / 2), own(new THREE.MeshBasicMaterial({ color: '#2ed66e', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), false, g)
    p.position.set(0, 0.03 - hy, 0.45)
    this.mesh(bake([-1, 1].flatMap((q) => [[cyl(0.13, 0.15, H + 0.25, 10), '#159a4c', [(q * L) / 2, 0.08, 0]], [ball(0.19, 10, 8), '#ffd23d', [(q * L) / 2, hy + 0.28, 0]]])), (this.mToon ??= toon()), true, g)
    // sumbu +z setempat = arah lewat
    g.rotation.y = x ? (ke > 0 ? 0 : PI) : (ke > 0 ? PI / 2 : -PI / 2); g.position.setFromMatrixPosition(m); this.world.add(g)
    if (s.dyn) this.dyn.push({ i, g: this.bungkus(g), k: 1, turun: 0, rapuh: -1 })
  }
  /** benda bergerak ditata ulang tiap bingkai dari pose fisika: putarannya sendiri disimpan di dalam */
  bungkus(g) { const w = new THREE.Group(); g.position.set(0, 0, 0); this.world.remove(g); w.add(g); this.world.add(w); return w }
  /** lubang sungguhan (lantainya dibolongi di shader) dengan tiang bendera */
  finis(peta) {
    const T = this.tema, own = (x) => this.own(x), r = this.K.cup, g = (this.cup = new THREE.Group())
    const dalam = new THREE.CylinderGeometry(r, r, 0.9, 32, 1, true).translate(0, -0.45, 0), c = []
    for (let i = 0; i < dalam.attributes.position.count; i++) { const k = dalam.attributes.position.getY(i) > -0.2 ? 0.5 : 0.08; c.push(k, k, k * 1.1) }
    dalam.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    this.mesh(dalam, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })), false, g)
    this.mesh(new THREE.CircleGeometry(r, 32).rotateX(-PI / 2).translate(0, -0.88, 0), own(new THREE.MeshBasicMaterial({ color: '#0c0916' })), false, g)
    this.mesh(new THREE.RingGeometry(r - 0.02, r + 0.09, 40).rotateX(-PI / 2).translate(0, 0.025, 0), own(new THREE.MeshBasicMaterial({ color: '#ffffff' })), false, g)
    this.mTiang = own(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }))
    this.mesh(bake([[cyl(0.045, 0.06, 4.2, 8), '#ffffff', [0, 1.25, 0]], [ball(0.12, 10, 8), '#ffd23d', [0, 3.4, 0]]]), this.mTiang, true, g)
    this.kain = this.mesh(new THREE.PlaneGeometry(1.35, 0.85, 7, 1).translate(0.7, 0, 0), own(new THREE.MeshToonMaterial({ color: '#ff3d55', side: THREE.DoubleSide, transparent: true })), true, g)
    this.kain.position.y = 2.88
    this.goalRing = this.mesh(new THREE.RingGeometry(r + 0.2, r + 0.34, 44).rotateX(-PI / 2).translate(0, 0.03, 0), own(new THREE.MeshBasicMaterial({ color: T.lantai[2], transparent: true, opacity: 0.6, depthWrite: false })), false, g)
    // penunjuk yang tembus pandang: lubangnya selalu bisa dicari dari jauh
    const tex = own(kanvasTex(96, 120, (q) => { q.fillStyle = '#ff3d55'; q.strokeStyle = '#ffffff'; q.lineWidth = 8; q.beginPath(); q.arc(48, 44, 36, 0.75 * PI - 0.35, 0.25 * PI + 0.35); q.lineTo(48, 112); q.closePath(); q.stroke(); q.fill(); q.fillStyle = '#fff'; q.fillRect(37, 22, 6, 44); q.beginPath(); q.moveTo(43, 22); q.lineTo(68, 33); q.lineTo(43, 44); q.fill() }))
    this.pin = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, opacity: 0.92, sizeAttenuation: false, fog: false })))
    this.pin.center.set(0.5, 0); this.pin.scale.set(0.036, 0.045, 1); this.pin.renderOrder = 9
    this.world.add(g, this.pin)
  }
  goalDi(t) { const p = this.peta, j = p.goal_jalan, k = j ? bolak(t, j.t ?? 5, j.d ?? 0) : 0; return V.set(...p.goal.map((x, i) => x + (j ? j.ke[i] * k : 0))) }
  /** bola yang menumpang benda bergerak: letaknya ikut geseran atau putaran benda itu */
  geser(naik, t, out) {
    const o = naik == null ? null : this.peta.isi[naik], j = o?.jalan
    if (o?.putar) { const [x, z] = o.a ? [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2] : o.p, s = Math.sin(t * o.putar), c = Math.cos(t * o.putar), u = out.x - x, w = out.z - z; out.x = x + u * c + w * s; out.z = z + w * c - u * s; return out }
    if (!j) return out; const k = bolak(t, j.t ?? 4, j.d ?? 0); out.x += j.ke[0] * k; out.y += j.ke[1] * k; out.z += j.ke[2] * k
    return out
  }

  // ---------- pemain ----------
  set(v, me) {
    this.v = v
    const b = performance.now() - v.clock
    // jam yang paling jauh = paket yang paling cepat sampai
    if (v.hole !== this.jamLubang || b < this.dasarJam || b - this.dasarJam > 400) { this.dasarJam = b; this.jamLubang = v.hole }
    if (this.bola.length !== v.players.length) {
      this.bola.forEach((q) => this.buang(q))
      this.bola = v.players.map((p, i) => {
        const q = { i, root: new THREE.Mesh(this.gBola.geo, new THREE.MeshPhongMaterial({ map: bolaTex(WARNA[p.color % 12]), shininess: 70, specular: '#555555' })), bay: new THREE.Mesh(this.gBola.bay, this.gBola.mbay), pos: new THREE.Vector3(), last: new THREE.Vector3(), err: new THREE.Vector3(), gol: 0, muncul: 0, usai: 0, laju: 0 }
        q.root.scale.setScalar(0.3); q.root.castShadow = !this.low
        if (p.id !== me) { q.tag = nameTag(p.name, WARNA[p.color % 12]); q.tag.scale.set(1.9, 0.475, 1) }
        this.scene.add(q.root, q.bay); q.tag && this.scene.add(q.tag)
        return q
      })
    }
    this.me = v.players.findIndex((p) => p.id === me)
    v.players.forEach((p, i) => { this.bola[i].p = p })
  }
  buang(q) { this.scene.remove(q.root, q.bay); q.root.material.map.dispose(); q.root.material.dispose(); if (q.tag) { this.scene.remove(q.tag); q.tag.material.map.dispose(); q.tag.material.dispose() } }
  /** lintasan dari server (atau hitungan sendiri): titik cm yang diringkas sebagai selisih */
  mainkan(l, lokal = false) {
    for (const o of l) {
      const b = this.bola[o.id]
      if (!b) continue
      const n = o.d.length / 3, P = new Float32Array(o.d.length)
      for (let i = 0; i < n * 3; i++) P[i] = (i > 2 ? P[i - 3] : 0) + o.d[i] / 100
      const lama = b.anim, baru = { t0: o.t0, n, P, akhir: o.akhir, ev: o.ev, evI: 0, lokal, saat: performance.now(), kick: this.me !== undefined && o.kick }
      if (lama) { while (baru.evI < o.ev.length && o.t0 + o.ev[baru.evI][0] / 30 < this.jam()) baru.evI++ }
      const dulu = V2.copy(b.pos)
      b.anim = baru; b.usai = 0
      if (this.titik(baru, this.jam(), V)) { b.err.copy(dulu).sub(V); if (b.err.length() > 3) b.err.set(0, 0, 0) }
      if (!lama || !lama.lokal) this.cb.mulai?.(o.id, lokal)
    }
  }
  /** letak di lintasan pada jam t; false kalau belum mulai */
  titik(a, t, out) {
    const f = (t - a.t0) * 30
    if (f < 0) return false
    const i = Math.min(a.n - 1, Math.floor(f)), j = Math.min(a.n - 1, i + 1), P = a.P
    let k = i === j ? 0 : f - i
    if (Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]) > 1.6) k = 0
    out.set(lerp(P[i * 3], P[j * 3], k), lerp(P[i * 3 + 1], P[j * 3 + 1], k), lerp(P[i * 3 + 2], P[j * 3 + 2], k))
    return true
  }
  /** rumus yang sama dengan Efek::vel dan Efek::mods di golf.rs */
  hitung(ang, pow, t) {
    const p = this.v.players[this.me], f = p.fx, laju = Math.max(0.02, pow) * this.K.vmax * (f.super ? 1.45 : 1) * (f.glue ? 0.5 : 1), a = ang + (f.flip ? PI : 0)
    const diam = !this.v.tabrak ? [] : this.v.players.flatMap((q, i) => (i === this.me || q.done || q.tee || q.moving ? [] : [[i, ...q.p, q.naik]]))
    return this.sim.pukul({ id: this.me, p: p.p, naik: p.naik, v: [Math.cos(a) * laju, f.lompat ? 10 : 0, Math.sin(a) * laju], t, magnet: f.magnet, hantu: f.ghost, licin: f.licin, belok: f.belok * 5, diam })
  }
  /** percikan di bola pemain-pemain ini (tukar tempat) */
  kilat(ids) { this.v.players.forEach((p, i) => { if (ids.includes(p.id)) { const { x, y, z } = this.bola[i].pos; this.bits.burst(x, y + 0.3, z, 30, ['#b45cff', '#3fd6f2', '#ffffff'], 6, 0.2, 0.9); this.bola[i].muncul = 1 } }) }
  /** pukulan sendiri: langsung dihitung di sini, lalu dikirim beserta jam lubangnya */
  tembak(ang, pow) {
    const t = this.jam()
    this.mainkan(this.hitung(ang, pow, t), true)
    this.cb.pukul?.(pow)
    this.cb.kirim?.({ a: 'shot', ang, pow, jam: t, hole: this.v.hole })
  }
  bisa() { return this.cb.bisa?.() && this.me >= 0 && !this.bola[this.me]?.anim }

  frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now; this.t += dt
    if (!this.world || !this.v) return
    this.adapt(raw)
    const t = this.jam()
    this.sim.jam(t); this.poses = this.posesOld = this.sim.poses().slice(); this.cur[0] = t * 60
    const G = this.goalDi(t).clone()
    this.cup.position.copy(G); uLubang.value.set(G.x, G.y, G.z, this.K.cup)
    this.gambarBenda(1, dt)
    this.gambarBola3(t, dt, G)
    this.kendaliTombol(dt)
    this.kameraGolf(dt, G)
    this.gambarBidik()
    // item Kabut: hanya sekitar bola yang terlihat
    const kabut = this.me >= 0 && this.v.phase === 'play' && this.v.players[this.me].fx.kabut_ms > 0
    this.tebal = (this.tebal ?? 0) + ((kabut ? 1 : 0) - (this.tebal ?? 0)) * damp(5, dt)
    this.scene.fog.near = lerp(70, 2, this.tebal); this.scene.fog.far = lerp(230, 15, this.tebal); if (kabut) this.pin.visible = false
    this.airTex.offset.set(t * 0.03, Math.sin(t * 0.5) * 0.05)
    this.kotak3.forEach((k, i) => {
      const ada = this.v.items && !this.v.taken[i]
      if (k.ada && !ada) this.bits.burst(k.m.position.x, k.y, k.m.position.z, 16, PARTY, 5, 0.16, 0.6)
      k.ada = ada; k.k += ((ada ? 1 : 0) - k.k) * damp(9, dt)
      k.m.visible = k.k > 0.02; k.m.scale.setScalar(k.k); k.m.rotation.set(0.35, this.t * 1.6, 0); k.m.position.y = k.y + Math.sin(this.t * 2.4 + i) * 0.1
    })
    for (const q of this.medan) {
      const [a, b, c] = q.o.kedip ?? [1, 0, 0], on = (((t + (c ?? 0)) % (a + b)) + a + b) % (a + b) < a
      q.k += ((on ? 1 : 0.22) - q.k) * damp(12, dt); q.m.opacity = 0.85 * q.k; q.q.rotation.y = (q.q.rotation.y + q.laju * q.k * dt) % (PI * 2)
    }
    for (const q of this.meriam) { q.k = Math.max(0, q.k - dt * 3); q.poros.rotation.y = -(q.a + (q.b - q.a) * bolak(t, q.o.t ?? 4, q.o.d ?? 0)); q.laras.scale.set(1 - q.k * 0.25, 1 + q.k * 0.18, 1 + q.k * 0.18) }
    for (const h of this.hembus) {
      const [a, b, c] = h.o.kedip ?? [1, 0, 0], on = (((t + (c ?? 0)) % (a + b)) + a + b) % (a + b) < a
      h.k += ((on ? 1 : 0.3) - h.k) * damp(on ? 14 : 7, dt); h.m.opacity = 0.75 * h.k
      h.isi.forEach((g, i) => { g.u = (g.u + (dt * h.laju * h.k) / h.L) % 1; const s = Math.sin(g.u * PI); h.im.setMatrixAt(i, MX.compose(V.copy(g.p).addScaledVector(h.arah, (g.u - 0.5) * h.L), h.q, S.set(0.4 + s * 0.6, 0.4 + s * 0.6, 0.15 + s * 1.7))) })
      h.im.instanceMatrix.needsUpdate = true
    }
    const w = this.kain.geometry.attributes.position
    for (let j = 0; j < w.count; j++) w.setZ(j, Math.sin(this.t * 6 - w.getX(j) * 3.4) * 0.13 * w.getX(j))
    w.needsUpdate = true
    this.bits.update(dt, this.cam.position)
    this.r.render(this.scene, this.cam)
    if (now - (this.hudT ?? 0) > 100) { this.hudT = now; this.hudGolf(G) }
  }
  hudGolf(G) {
    const b = this.bola[this.fokus ?? 0]
    this.cb.hud?.({ jauh: b ? Math.round(b.pos.distanceTo(G)) : 0, tonton: this.fokus !== this.me ? this.v.players[this.fokus]?.name : null, gerak: !!this.bola[this.me]?.anim })
  }
  gambarBola3(t, dt, G) {
    const R = this.K.r
    for (const b of this.bola) {
      const p = b.p, a = b.anim, aku = b.i === this.me
      let tampak = !p.sunk && (!!a || !p.tee || b.i === this.fokus || b.i === this.me) // bola yang belum dipukul bertumpuk di titik mulai: cukup satu
      if (a) {
        const usai = a.t0 + (a.n - 1) / 30
        if (this.titik(a, t, b.pos)) { b.err.multiplyScalar(1 - damp(14, dt)); b.pos.add(b.err) } else this.geser(p.naik, t, b.pos.set(...p.p))
        while (a.evI < a.ev.length && t >= a.t0 + a.ev[a.evI][0] / 30) this.bunyi(b, a.ev[a.evI++], aku)
        if (t >= usai) {
          if (!b.usai) {
            b.usai = this.t
            const { x, y, z } = b.pos
            if (a.akhir === 'masuk') { b.gol = 1e-6; this.bits.burst(x, y + 0.6, z, aku ? 60 : 26, PARTY, 7, 0.2, 1.3); this.cb.sfx?.('masuk', 1, aku ? 1 : 0.5) }
            else if (a.akhir === 'air') { this.bits.burst(x, y, z, 26, [this.tema.air[0], this.tema.air[1], '#ffffff'], 6, 0.2, 0.8); this.cb.sfx?.('air', 1, aku ? 1 : 0.4) }
            else if (a.akhir === 'tajam') { this.bits.burst(x, y, z, 22, [WARNA[p.color % 12], '#ffffff'], 6, 0.2, 0.7); this.cb.sfx?.('pecah', 1, aku ? 1 : 0.4) }
            else if (a.akhir === 'jatuh') this.cb.sfx?.('fall', 1, aku ? 1 : 0.35)
            this.cb.akhir?.(b.i, a.akhir)
          }
          if (a.akhir === 'masuk') {
            // jatuh ke dalam lubang
            b.gol += dt; b.pos.set(G.x, G.y + R - Math.min(0.85, 9 * b.gol * b.gol), G.z); tampak = b.gol < 0.8
          } else if (a.akhir !== 'stop') tampak = false
          const tunggu = a.akhir === 'stop' ? 0.05 : a.akhir === 'masuk' ? 0.9 : 0.7
          // tunggu keadaan server menyusul; hitungan lokal yang tidak pernah disahkan dibuang
          if (this.t - b.usai > tunggu && !p.moving && (!a.lokal || performance.now() - a.saat > 1500)) { b.anim = null; b.gol = 0; if (a.akhir !== 'stop' && a.akhir !== 'masuk') { b.muncul = 1; if (aku) this.cb.sfx?.('muncul', 1, 1) } }
        }
      } else this.geser(p.naik, t, b.pos.set(...p.p))
      V.copy(b.pos).sub(b.last)
      const d = V.length()
      if (d > 1e-4 && d < 2) { V2.set(V.z, 0, -V.x); const h = V2.length(); if (h > 1e-5) b.root.quaternion.premultiply(Q.setFromAxisAngle(V2.divideScalar(h), h / R)) }
      b.laju += (Math.min(40, d / Math.max(dt, 1e-3)) - b.laju) * damp(16, dt)
      if (a && tampak && b.laju > 9 && !b.usai) this.bits.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0.2, 0, 0.2, 0.4, WARNA[p.color % 12], 0)
      b.last.copy(b.pos)
      b.muncul = Math.max(0, b.muncul - dt * 3)
      b.root.visible = tampak; b.root.position.copy(b.pos); b.root.scale.setScalar(R * (1 - b.muncul * 0.9))
      const f = tampak ? this.sim.bawah(b.pos.x, b.pos.y, b.pos.z) : -999, h = b.pos.y - R - f
      b.bay.visible = f > -900 && h > -0.2; b.bay.position.set(b.pos.x, f + 0.025, b.pos.z); b.bay.scale.setScalar(R * (1 + jepit(h * 0.12, 0, 1.3)))
      if (b.tag) { b.tag.visible = tampak && (!p.tee || !!a) && this.cam.position.distanceTo(b.pos) < 60; b.tag.position.set(b.pos.x, b.pos.y + 0.85, b.pos.z); b.tag.material.opacity = b.i === this.fokus ? 0 : 1 }
    }
    const m = this.bola[this.me]
    this.cb.gulir?.(m?.anim && !m.usai && m.pos.y - R - this.sim.bawah(m.pos.x, m.pos.y, m.pos.z) < 0.1 ? m.laju : 0)
  }
  bunyi(b, [, j, k], aku) {
    const nama = EV[j], v = aku ? 1 : 0.35, kuat = k / 10, { x, y, z } = b.pos
    if (nama === 'bentur') { this.cb.sfx?.('dinding', 0.9 + kuat * 0.012, v * jepit(kuat / 9, 0.25, 1)); if (kuat > 5) this.bits.burst(x, y, z, 5, ['#ffffff', this.tema.rel], kuat * 0.25, 0.1, 0.35) }
    else if (nama === 'pantul') { this.cb.sfx?.('pantul', 1, v); let d = 9, n; for (const q of this.bemper) { const s = q.g.position.distanceTo(b.pos); if (s < d) { d = s; n = q } } if (n && d < 2.2) n.hit = 1; this.bits.burst(x, y, z, 7, ['#ffd23d', '#ffffff'], 4, 0.14, 0.4) }
    else if (nama === 'pegas') { this.cb.sfx?.('pegas', 1, v); for (const q of this.pegas) if (Math.hypot(q.p[0] - x, q.p[2] - z) < 1.6) q.k = 1 }
    else if (nama === 'pipa') this.cb.sfx?.('pipa', k ? 1.3 : 0.9, v)
    else if (nama === 'meriam') { this.cb.sfx?.(k ? 'pegas' : 'pipa', k ? 0.8 : 0.9, v); if (k) { for (const q of this.meriam) if (Math.hypot(q.o.p[0] - x, q.o.p[2] - z) < 2.6) q.k = 1; this.bits.burst(x, y, z, 18, ['#ffd23d', '#ffffff', '#ff8a3c'], 6, 0.2, 0.6) } }
    else if (nama === 'tabrak') { this.cb.sfx?.('tabrak', 1.2, v); this.bits.burst(x, y, z, 10, ['#ffd23d', '#ffffff'], 4, 0.14, 0.4) }
    else if (nama === 'bibir') { this.cb.sfx?.('lepas', 1, v); if (aku) this.cb.bibir?.() }
  }

  // ---------- kamera ----------
  kamera() {} // milik Gelinding Nekat, tidak dipakai
  kameraGolf(dt, G) {
    const cam = this.cam, intro = this.v.intro_ms > 0 ? jepit(1 - (this.jamIntro() / 4.2), 0, 1) : 1
    const main = (i) => this.v.players[i] && (!this.v.players[i].done || this.bola[i].anim)
    if (this.pilihTonton != null && this.v.players[this.pilihTonton]) this.fokus = this.pilihTonton
    else if (this.me >= 0 && (main(this.me) || this.v.phase !== 'play')) this.fokus = this.me
    else if (this.fokus == null || !main(this.fokus)) { const i = this.v.players.findIndex((_, i) => main(i)); this.fokus = i >= 0 ? i : Math.max(0, this.me) }
    const b = this.bola[this.fokus]
    this.yaw += Math.atan2(Math.sin(this.yawWant - this.yaw), Math.cos(this.yawWant - this.yaw)) * damp(18, dt)
    this.pitch += (this.pitchWant - this.pitch) * damp(18, dt)
    this.jarak += (this.jarakWant - this.jarak) * damp(10, dt)
    let jarak = this.jarak, pitch = this.pitch
    if (intro < 1) {
      // terbang dari lubang mundur ke titik mulai
      const u = 1 - halus(jepit((intro - 0.12) / 0.8, 0, 1)), k = halus((intro - 0.7) / 0.3)
      this.kurva.getPointAt(u, V2)
      this.look.copy(V2); jarak = lerp(15, this.jarak, k); pitch = lerp(0.72, this.pitch, k)
    } else if (this.peta3) {
      const [x0, z0, x1, z1] = this.batas, L = Math.max(x1 - x0, (z1 - z0) * 0.9, 16)
      this.look.lerp(V2.set((x0 + x1) / 2, (this.rute[0].y + this.rute.at(-1).y) / 2, (z0 + z1) / 2), damp(6, dt)); jarak = L * (cam.aspect < 1 ? 1.15 / cam.aspect : 0.95) * 0.82 + 6; pitch = 1.05
    } else {
      const lompat = b.gol > 0 || (b.anim && b.usai && b.anim.akhir !== 'stop')
      if (!lompat) this.look.lerp(V2.copy(b.pos).add(V.set(0, 0.7, 0)), damp(this.look.distanceTo(b.pos) > 9 ? 4 : 13, dt))
    }
    this.jauh += (jarak - this.jauh) * (intro < 1 ? 1 : damp(8, dt)); this.angkat = lerp(this.angkat ?? pitch, pitch, intro < 1 ? 1 : damp(8, dt))
    const h = Math.cos(this.angkat) * this.jauh
    cam.position.set(this.look.x + Math.sin(this.yaw) * h, this.look.y + Math.sin(this.angkat) * this.jauh, this.look.z + Math.cos(this.yaw) * h)
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); cam.position.y += (Math.random() - 0.5) * this.shake }
    cam.lookAt(this.look); cam.updateMatrixWorld()
    this.kubah.position.set(cam.position.x, cam.position.y - 30, cam.position.z)
    if (this.peta3 || intro < 1) uBola.value.set(0, 0, -1e-3); else uBola.value.copy(b.pos).applyMatrix4(cam.matrixWorldInverse)
    this.pin.position.copy(G).y += 3.75
    const dekat = cam.position.distanceTo(G), bening = jepit((dekat - 3) / 5, 0.15, 1)
    this.pin.visible = dekat > 16; this.mTiang.opacity = this.kain.material.opacity = bening
    // bayangan digeser per texel penuh menurut sumbu matahari, jadi tepinya tidak bergetar saat kamera mengikuti bola
    const g = 48 / 2048, x = V.crossVectors(UP, this.sunDir).normalize(), y = V2.crossVectors(this.sunDir, x), a = Math.round(this.look.dot(x) / g) * g, c = Math.round(this.look.dot(y) / g) * g
    this.sun.target.position.copy(this.sunDir).multiplyScalar(Math.round(this.look.dot(this.sunDir))).addScaledVector(x, a).addScaledVector(y, c)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 60)
  }
  jamIntro() { return Math.max(0, 4.5 - this.jam()) }
  tonton(arah) {
    const n = this.v.players.length
    for (let k = 1; k <= n; k++) { const i = ((this.fokus ?? 0) + arah * k + n * k) % n; if (!this.v.players[i].done || this.bola[i].anim) { this.pilihTonton = i; return } }
  }
  hadapLubang() { const b = this.bola[this.fokus ?? 0]; if (!b) return; const G = this.goalDi(this.jam()); this.yawWant = Math.atan2(b.pos.x - G.x, b.pos.z - G.z); this.peta3 = false }

  // ---------- membidik ----------
  bidikan() {
    const n = (this.nTitik = 22), g = new THREE.CircleGeometry(0.11, 14).rotateX(-PI / 2)
    this.titikIm = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ depthWrite: false, transparent: true, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), n)
    this.titikIm.frustumCulled = false; this.titikIm.visible = false
    const f = new THREE.Shape([[-0.3, 0], [0, 0.62], [0.3, 0], [0, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)))
    this.mata = new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }))
    this.cincin = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }))
    this.mata.visible = this.cincin.visible = false
    // teropong: titik-titik di seluruh lintasan
    this.panduIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }), 120)
    this.panduIm.frustumCulled = false; this.panduIm.visible = false
    this.scene.add(this.titikIm, this.mata, this.cincin, this.panduIm)
  }
  gambarBidik() {
    const b = this.bola[this.me], boleh = b && this.bisa(), a = boleh ? this.bidik : null
    if (!boleh && this.bidik) { this.bidik = null; this.cb.bidik?.(null) }
    let f = boleh ? this.sim.bawah(b.pos.x, b.pos.y, b.pos.z) : -999
    if (boleh && f < b.pos.y - 1) f = b.pos.y - this.K.r // bola di bibir lantai: titik tengahnya sudah lewat tepi
    this.cincin.visible = f > -900 && !this.peta3
    if (this.cincin.visible) { this.cincin.position.set(b.pos.x, f + 0.03, b.pos.z); this.cincin.scale.setScalar(1 + Math.sin(this.t * 5) * 0.07) }
    this.titikIm.visible = this.mata.visible = !!a && a.pow > 0.02
    this.panduIm.visible = this.titikIm.visible && this.v.players[this.me].fx.pandu
    if (this.panduIm.visible && this.t - (this.panduT ?? 0) > 0.07) {
      this.panduT = this.t
      const d = this.hitung(a.ang, a.pow, this.jam())[0].d, p = [0, 0, 0], jarak = 0.55; let n = 0, sisa = 0
      for (let i = 0; i < d.length && n < 120; i += 3) { const l = i ? Math.hypot(d[i], d[i + 1], d[i + 2]) / 100 : 0; for (let k = 0; k < 3; k++) p[k] += d[i + k] / 100; sisa += l; if (sisa > jarak || i === d.length - 3) { sisa = 0; const s = i === d.length - 3 ? 2 : 1; this.panduIm.setMatrixAt(n++, MX.makeScale(s, s, s).setPosition(...p)) } }
      this.panduIm.count = n; this.panduIm.instanceMatrix.needsUpdate = true
    }
    if (!this.titikIm.visible) return
    const warna = new THREE.Color().setHSL((1 - a.pow) * 0.33, 0.95, 0.55), L = 1.6 + a.pow * 5.4, dx = Math.cos(a.ang), dz = Math.sin(a.ang)
    this.titikIm.material.color.copy(warna); this.mata.material.color.copy(warna)
    let y = f, n = 0, ux = 0
    // garis bantu pendek mengikuti lantai; pantulannya harus dikira-kira sendiri
    for (let i = 0; i < this.nTitik; i++) {
      const s = 0.55 + i * 0.36
      if (s > L) break
      const x = b.pos.x + dx * s, z = b.pos.z + dz * s, q = this.sim.bawah(x, y + 0.7, z)
      if (q < y - 1.2 || q > y + 0.62) break
      y = q; ux = s; this.titikIm.setMatrixAt(n++, MX.makeTranslation(x, y + 0.035, z))
    }
    this.titikIm.count = n; this.titikIm.instanceMatrix.needsUpdate = true
    this.mata.position.set(b.pos.x + dx * (ux + 0.25), y + 0.04, b.pos.z + dz * (ux + 0.25)); this.mata.rotation.y = Math.atan2(-dx, -dz)
  }
  setBidik(q) { this.bidik = q; this.cb.bidik?.(q) }
  layarBola() { const b = this.bola[this.me]; V.copy(b.pos).project(this.cam); return [(V.x + 1) / 2 * this.canvas.clientWidth, (1 - V.y) / 2 * this.canvas.clientHeight] }
  /** tarik dari dekat bola = membidik, tarik di tempat lain = memutar kamera, cubit/roda = jarak */
  kendali() {
    const c = this.canvas, J = this.jari, at = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const kuat = () => Math.min(250, Math.max(110, Math.min(c.clientHeight, c.clientWidth) * 0.42))
    const h = (this.pendengar = {
      pointerdown: (e) => {
        e.preventDefault(); this.cb.sentuh?.()
        try { c.setPointerCapture(e.pointerId) } catch { /* penunjuk sudah lepas */ }
        const [x, y] = at(e)
        let mode = 'kamera'
        if (J.size === 0 && e.button === 0 && this.v && this.world && !this.peta3 && this.bisa()) {
          const [bx, by] = this.layarBola()
          if (Math.hypot(x - bx, y - by) < (e.pointerType === 'mouse' ? 70 : 84)) mode = 'bidik'
        }
        if (J.size) { this.setBidik(null); for (const q of J.values()) q.mode = 'cubit'; mode = 'cubit' }
        J.set(e.pointerId, { x, y, x0: x, y0: y, mode })
      },
      pointermove: (e) => {
        const q = J.get(e.pointerId)
        if (!q) return
        const [x, y] = at(e), dx = x - q.x, dy = y - q.y
        if (q.mode === 'cubit' && J.size >= 2) {
          const l = [...J.values()], d0 = Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y); q.x = x; q.y = y
          const d1 = Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y)
          this.jarakWant = jepit(this.jarakWant * (d0 / Math.max(20, d1)), 4, 26)
          return
        }
        q.x = x; q.y = y
        if (q.mode === 'bidik') {
          const X = x - q.x0, Y = y - q.y0, p = Math.min(1, Math.hypot(X, Y) / kuat())
          // arah pukulan = kebalikan tarikan, dilihat dari kamera
          const maju = [-Math.sin(this.yaw), -Math.cos(this.yaw)], kanan = [Math.cos(this.yaw), -Math.sin(this.yaw)]
          this.setBidik({ ang: Math.atan2(maju[1] * Y - kanan[1] * X, maju[0] * Y - kanan[0] * X), pow: p < 0.06 ? 0 : Math.pow((p - 0.06) / 0.94, 1.35) })
        } else { this.yawWant -= dx * 0.0062; this.pitchWant = jepit(this.pitchWant + dy * 0.005, 0.12, 1.42) }
      },
      pointerup: (e) => {
        const q = J.get(e.pointerId); J.delete(e.pointerId)
        if (q?.mode === 'bidik') { const b = this.bidik; this.setBidik(null); if (b?.pow > 0 && this.bisa()) this.tembak(b.ang, b.pow) }
      },
      pointercancel: (e) => { J.delete(e.pointerId); this.setBidik(null) },
      wheel: (e) => { e.preventDefault(); this.jarakWant = jepit(this.jarakWant * Math.exp(e.deltaY * 0.0011), 4, 26) },
      contextmenu: (e) => e.preventDefault(),
    })
    for (const [k, f] of Object.entries(h)) c.addEventListener(k, f, { passive: false })
  }
  /** papan ketik: panah memutar kamera, tahan spasi mengisi tenaga (searah pandangan) */
  papanKetik(kode, turun) {
    if (kode === 'Space') {
      if (turun && !this.isi && this.bisa()) this.isi = { t: this.t }
      else if (!turun && this.isi) { const b = this.bidik; this.isi = null; this.setBidik(null); if (b?.pow > 0 && this.bisa()) this.tembak(b.ang, b.pow) }
    } else (this.tekan ??= {})[kode] = turun
  }
  kendaliTombol(dt) {
    const k = this.tekan ?? {}, pelan = this.isi ? 0.4 : 1
    this.yawWant += ((k.ArrowLeft ? 1 : 0) - (k.ArrowRight ? 1 : 0)) * dt * 1.7 * pelan
    this.pitchWant = jepit(this.pitchWant + ((k.ArrowUp ? 1 : 0) - (k.ArrowDown ? 1 : 0)) * dt * pelan, 0.12, 1.42)
    if (this.isi) { const u = ((this.t - this.isi.t) / 1.5) % 2; this.setBidik({ ang: Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)), pow: Math.max(0.02, Math.pow(u < 1 ? u : 2 - u, 1.35)) }) }
  }
  dispose() {
    for (const [k, f] of Object.entries(this.pendengar)) this.canvas.removeEventListener(k, f)
    uLubang.value.w = 0
    this.bola.forEach((q) => this.buang(q)); this.balls = []
    for (const m of [this.titikIm, this.mata, this.cincin, this.panduIm]) { m.geometry.dispose(); m.material.dispose() }
    const g = this.gBola; g.geo.dispose(); g.bay.dispose(); g.mbay.dispose(); this.gBola = null
    super.dispose()
  }
}
