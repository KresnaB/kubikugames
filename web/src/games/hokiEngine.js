// Mesin Air Hockey 3D: menggambar meja dan menerima masukan. Letak keping dan pemukul yang terlihat dihitung `hokiSim.js`.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { W, L, R, TICK, arah, batasi } from './hokiFisika.js'
import { HokiSim } from './hokiSim.js'
import { JENIS, TEBAL, WARNA, buatKeping, buatMeja, buatPemukul, lambang } from './hokiMeja.js'

const PI = Math.PI, JEJAK = 22, PERCIK = 220
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const V = new THREE.Vector3(), V2 = new THREE.Vector2(), M = new THREE.Matrix4(), C = new THREE.Color(), Q = new THREE.Quaternion(), S = new THREE.Vector3()

export class HokiEngine {
  /** cb: sfx(nama, kuat), kirim(nomor, [x,z,...], klaim), avatar(id) */
  constructor(canvas, cb) {
    this.canvas = canvas; this.cb = cb
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.debug.checkShaderErrors = !!import.meta.env?.DEV // memeriksa galat shader memaksa browser menunggu kompilasinya
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1
    this.pr = Math.min(devicePixelRatio || 1, 2)
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color('#0a0918'); sc.fog = new THREE.Fog('#0a0918', 42, 78)
    const pm = new THREE.PMREMGenerator(r), ruang = new RoomEnvironment(); this.env = pm.fromScene(ruang, 0.05); sc.environment = this.env.texture; sc.environmentIntensity = 0.42; pm.dispose(); ruang.dispose()
    this.cam = new THREE.PerspectiveCamera(36, 1, 1, 160)
    const sun = new THREE.DirectionalLight('#fff4e6', 2.1); sun.position.set(-5, 18, 5); sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 4, far: 36 }); sun.shadow.mapSize.setScalar(this.low ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03
    sc.add(sun, new THREE.HemisphereLight('#b9c8ff', '#2a1840', 0.7))
    // pihak 1 duduk di seberang: seluruh meja yang diputar, kamera dan lampu tetap
    this.dunia = new THREE.Group(); sc.add(this.dunia)
    this.meja = buatMeja({ low: this.low }); this.dunia.add(this.meja.grup)
    this.lampu = [0, 1].map((s) => { const p = new THREE.PointLight(WARNA[s], 9, 11, 1.8); p.position.set(0, 2.4, arah(s) * (L - 0.5)); this.dunia.add(p); return p })
    // riak dan percikan tidak boleh terlihat di luar permukaan meja
    r.localClippingEnabled = true; this.potong = [[1, 0, W], [-1, 0, W], [0, 1, L], [0, -1, L]].map(([x, z, d]) => new THREE.Plane(new THREE.Vector3(x, 0, z), d))
    this.siapkanEfek()
    this.v = null; this.me = 0; this.obj = new Map()
    this.sim = new HokiSim({
      kirim: cb.kirim, kena: (x, z, kuat, sisi, saya) => this.benturan(x, z, kuat, sisi, saya),
      dinding: (x, z, laju) => { this.cb.sfx?.('dinding', clamp(laju / 20, 0.15, 1)); if (laju > 6) this.percik(x, z, '#cfe0ff', 4, laju * 0.2) },
      pindah: (i) => { this.keping[i].turun = 1; this.riwayat[i].length = 0 }, // jatuh dari atas di tempat barunya
    })
    this.t = 0; this.last = 0; this.goyang = 0; this.ray = new THREE.Raycaster(); this.bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3)
    this.resize()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  /** semua efek digambar sekali saat memuat: shader yang baru dikompilasi di tengah reli membuat gambar tersendat */
  async init() {
    const contoh = [buatPemukul(0, '🙂', true), ...this.keping.map((d) => d.m), ...this.riak, ...this.meja.gawang.map((g) => g.tameng)]
    this.dunia.add(contoh[0]); this.gantiBenda({ id: 0, jenis: 'ganda', x: 0, z: 0 }, true)
    contoh.forEach((m) => (m.visible = true))
    await this.r.compileAsync(this.scene, this.cam)
    this.r.render(this.scene, this.cam)
    contoh.forEach((m) => (m.visible = false)); this.dunia.remove(contoh[0]); contoh[0].userData.buang(); this.gantiBenda(null)
  }

  siapkanEfek() {
    const tambah = (o) => ({ map: this.meja.pendar, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...o })
    const jejak = (this.jejak = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial(tambah({ opacity: 0.8 })), JEJAK * 2))
    jejak.frustumCulled = false; jejak.renderOrder = 2; for (let i = 0; i < JEJAK * 2; i++) jejak.setColorAt(i, C.set(0))
    this.riwayat = [[], []]
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PERCIK * 3).fill(-50), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PERCIK * 3), 3))
    this.percikan = new THREE.Points(g, new THREE.PointsMaterial(tambah({ size: 0.5, vertexColors: true }))); this.percikan.frustumCulled = false
    this.butir = Array.from({ length: PERCIK }, () => ({ umur: 0, lama: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0 })); this.ib = 0
    this.riak = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, clippingPlanes: this.potong })); m.position.y = 0.03; m.renderOrder = 2; m.visible = false; m.userData.u = 1; this.dunia.add(m); return m }); this.ir = 0
    this.dunia.add(jejak, this.percikan)
    this.keping = [0, 1].map(() => { const m = buatKeping(); m.visible = false; this.dunia.add(m); return { m, turun: 0, putar: 0 } })
    this.kotak = null
  }

  get sisi() { return this.sim.sisi }
  get aku() { return this.sim.aku }
  set kunci(k) { this.sim.kunci = k }

  // ---------- keadaan dari server ----------
  set(v, me) {
    this.v = v; this.me = me
    const { masuk, keluar } = this.sim.set(v, me)
    this.dunia.rotation.y = this.sisi === 1 ? PI : 0
    for (const m of keluar) { const o = this.obj.get(m.id); this.dunia.remove(o); o.userData.buang(); this.obj.delete(m.id) }
    for (const m of masuk) { const o = buatPemukul(m.sisi, this.cb.avatar(m.id), m.id === me); this.dunia.add(o); this.obj.set(m.id, o) }
    if (v.benda?.id !== this.kotak?.id) this.gantiBenda(v.benda)
  }
  gantiBenda(b, diam = false) {
    if (this.kotak) { const k = this.kotak; this.dunia.remove(k.m); k.buang(); this.kotak = null }
    if (!b) return
    const peta = lambang(b.jenis), m = new THREE.Group()
    const bahan = new THREE.MeshStandardMaterial({ color: JENIS[b.jenis], emissive: JENIS[b.jenis], emissiveIntensity: 0.5, roughness: 0.4 }), muka = new THREE.MeshBasicMaterial({ map: peta, transparent: true, toneMapped: false }), sinar = new THREE.MeshBasicMaterial({ map: this.meja.pendar, color: JENIS[b.jenis], transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 36), bahan), c = new THREE.Mesh(new THREE.CircleGeometry(0.74, 36).rotateX(-PI / 2), muka), d = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-PI / 2), sinar)
    c.position.y = 0.085; d.position.y = -0.2; m.add(a, c, d); m.position.set(b.x, 0.25, b.z); c.rotation.y = this.sisi === 1 ? PI : 0
    this.dunia.add(m)
    this.kotak = { id: b.id, m, lahir: this.t, buang: () => { peta.dispose(); for (const x of [a, c, d]) { x.geometry.dispose(); x.material.dispose() } } }
    if (diam) return
    this.lingkar(b.x, b.z, JENIS[b.jenis], 2.4)
    this.cb.sfx?.('muncul')
  }

  /** kabar letak 60 kali per detik */
  snap(e) { if (this.v) this.sim.snap(e, performance.now()) }

  // ---------- efek ----------
  benturan(x, z, kuat, sisi = 0, saya = false) {
    this.cb.sfx?.('pukul', clamp(kuat / 30, 0.18, 1))
    if (saya && kuat > 4) { this.cb.getar?.(Math.min(18, 5 + kuat * 0.5)); this.tekan = 1 }
    if (kuat > 5) { this.percik(x, z, WARNA[sisi], Math.min(16, 3 + kuat * 0.4), 2 + kuat * 0.18); this.lingkar(x, z, WARNA[sisi], 0.7 + kuat * 0.035) }
  }
  percik(x, z, warna, n, laju) {
    C.set(warna)
    for (let i = 0; i < n; i++) {
      const b = this.butir[(this.ib = (this.ib + 1) % PERCIK)], a = Math.random() * 2 * PI, v = laju * (0.4 + Math.random())
      Object.assign(b, { x, y: 0.3, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random() * laju * 0.7, umur: 0, lama: 0.3 + Math.random() * 0.45, r: C.r, g: C.g, b: C.b })
    }
  }
  lingkar(x, z, warna, besar) { const m = this.riak[(this.ir = (this.ir + 1) % this.riak.length)]; m.position.x = x; m.position.z = z; m.material.color.set(warna); m.userData.u = 0; m.userData.besar = besar; m.visible = true }
  /** kebobolan terlihat seketika; gol di gawang lawan menunggu sampai kepingnya terlihat masuk */
  gol(e, f) { this.sim.nanti(() => { f?.(); this.rayakan(e) }, !this.aku || e.sisi !== this.sisi) }
  rayakan(e) {
    const z = arah(1 - e.sisi) * L // gawang yang kebobolan
    for (let i = 0; i < 3; i++) this.percik((i - 1) * 1.3, z, i === 1 ? '#fff2b0' : WARNA[e.sisi], 36, 9)
    this.lingkar(0, z, WARNA[e.sisi], 6); this.lingkar(0, z, '#ffffff', 3.5)
    if (!this.calm) this.goyang = 1
    this.kilat = [1 - e.sisi, 1]
  }
  ambil(e) { this.percik(e.x, e.z, JENIS[e.jenis], 34, 6); this.lingkar(e.x, e.z, JENIS[e.jenis], 3.4) }
  tameng(e) { const z = arah(e.sisi) * L; for (const x of [-1.2, 0, 1.2]) this.percik(x, z, '#bfe9ff', 14, 5); this.lingkar(0, z, '#bfe9ff', 3) }

  // ---------- masukan ----------
  /** titik di meja (sudut pandang server) di bawah letak layar itu */
  titik(px, py) {
    const b = this.canvas.getBoundingClientRect()
    V2.set(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2); this.ray.setFromCamera(V2, this.cam)
    const h = this.ray.ray.intersectPlane(this.bidang, V), u = this.sisi === 1 ? -1 : 1
    return h && [h.x * u, h.z * u]
  }
  tunjuk(px, py) {
    const q = this.aku && this.titik(px, py); if (!q) return
    const p = this.aku.p; this.sim.mau = batasi(q[0], q[1], p.r, p.sisi); this.sim.pakaiKunci = false
  }
  /** Sentuhan: pemukul tidak meloncat ke jari. Jaraknya saat disentuh dipertahankan, lalu selama jari bergerak perlahan menjadi "sedikit di depan jari". */
  sentuh(px, py, mulai) {
    if (!this.aku) return
    const h = this.canvas.getBoundingClientRect().height, depan = -Math.min(62, h * 0.09)
    if (mulai || !this.jari) {
      V.set(this.aku.x, 0.3, this.aku.z).applyMatrix4(this.dunia.matrixWorld).project(this.cam)
      const b = this.canvas.getBoundingClientRect(); this.jari = { x: px, y: py, dx: b.left + ((V.x + 1) / 2) * b.width - px, dy: b.top + ((1 - V.y) / 2) * b.height - py }
      if (Math.hypot(this.jari.dx, this.jari.dy) < 6) this.tunjuk(px, py)
      return
    }
    const j = this.jari, u = 1 - Math.exp(-Math.hypot(px - j.x, py - j.y) / 110)
    j.dx -= j.dx * u; j.dy += (depan - j.dy) * u; j.x = px; j.y = py
    this.tunjuk(px + j.dx, py + j.dy)
  }

  // ---------- gambar ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.6e6 : 3.6e6) / (w * h)))); this.r.setSize(w, h, false)
    const c = this.cam, tegak = w < h; c.aspect = w / h; c.fov = tegak ? 30 : 34; c.updateProjectionMatrix()
    // sudut kamera tetap, jaraknya dicari supaya seluruh meja muat di antara papan skor dan tepi bawah
    const naik = tegak ? 1.22 : 0.86, atas = 1 - (2 * (tegak ? 84 : 12)) / h, bawah = -1 + (2 * (tegak ? 30 : 10)) / h, sudut = []
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-0.3, 0.8]) sudut.push([x * (W + TEBAL), y, z * (L + TEBAL)])
    let lo = 10, hi = 120, geser = 0
    const coba = (d) => {
      c.position.set(0, Math.sin(naik) * d, Math.cos(naik) * d + geser); c.lookAt(0, 0, geser); c.updateMatrixWorld()
      let a = -9, b = 9, x = 0; for (const s of sudut) { V.set(...s).project(c); a = Math.max(a, V.y); b = Math.min(b, V.y); x = Math.max(x, Math.abs(V.x)) }
      return { a, b, x }
    }
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2, q = coba(d)
      if (q.a - q.b > atas - bawah || q.x > 0.985) lo = d; else hi = d
      for (let j = 0; j < 3; j++) { const s = coba(hi), e = (s.a + s.b) / 2 - (atas + bawah) / 2, g0 = geser; geser += 0.5; const s2 = coba(hi), dd = (s2.a + s2.b) / 2 - (s.a + s.b) / 2; geser = g0 - (e / (dd || 1)) * 0.5 }
    }
    coba(hi); this.posisi = c.position.clone()
  }
  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now
    if (document.visibilityState !== 'visible' || !this.v) return
    this.t += dt
    const sim = this.sim; sim.frame(performance.now(), dt)
    this.tekan = Math.max(0, (this.tekan ?? 0) - dt * 7)
    for (const m of sim.ms.values()) {
      const o = this.obj.get(m.id), k = m === sim.aku ? 1 + this.tekan * 0.09 : 1
      o.position.set(m.x, 0, m.z); o.scale.set(m.r * k, (0.72 + m.r * 0.2) / k, m.r * k); o.userData.muka.rotation.y = this.sisi === 1 ? PI : 0
    }
    this.keping.forEach((d, i) => {
      const k = sim.keping[i]; d.m.visible = k.ada; d.laju = k.laju
      if (!k.ada) { this.riwayat[i].length = 0; return }
      d.turun = Math.max(0, d.turun - dt * 1.6); d.putar += dt * (1 + k.laju * 0.35)
      d.m.position.set(k.x, (d.turun > 0.5 ? 9 : d.turun * d.turun * 16) + 0.02, k.z); d.m.rotation.y = d.putar
      const h = this.riwayat[i]; if (d.turun || this.v.phase !== 'main') { h.length = 0; return }
      this.sejak ??= [0, 0]; if (!h.length || this.t - this.sejak[i] >= TICK * 0.9) { h.unshift([k.x, k.z]); this.sejak[i] = this.t; if (h.length > JEJAK) h.length = JEJAK } else h[0] = [k.x, k.z]
    })
    this.gambarJejak(); this.gambarEfek(dt)
    this.meja.atur(sim.g.lebar, sim.g.tameng, damp(9, dt), this.t)
    if (this.kilat) { this.kilat[1] -= dt * 0.8; if (this.kilat[1] <= 0) this.kilat = null }
    this.lampu.forEach((p, s) => (p.intensity = 9 + (this.kilat?.[0] === s ? this.kilat[1] * 160 * (this.calm ? 0.3 : 0.6 + 0.4 * Math.sin(this.t * 22)) : 0)))
    if (this.kotak) { const k = this.kotak, a = Math.min(1, (this.t - k.lahir) * 3); k.m.position.y = 0.34 + Math.sin(this.t * 3) * 0.08; k.m.scale.setScalar(a * (1 + Math.sin(this.t * 4) * 0.04)) }
    this.goyang = Math.max(0, this.goyang - dt * 2.2)
    const g = this.goyang * this.goyang * 0.35; this.cam.position.set(this.posisi.x + Math.sin(this.t * 47) * g, this.posisi.y + Math.sin(this.t * 61) * g, this.posisi.z)
    this.r.render(this.scene, this.cam)
  }
  gambarJejak() {
    let i = 0
    this.riwayat.forEach((h, k) => {
      const terang = clamp(((this.keping[k].laju ?? 0) - 3) / 16, 0, 1)
      for (let j = 0; j < JEJAK; j++, i++) {
        const p = h[j], a = p ? (1 - j / JEJAK) : 0, s = p ? R * 2.5 * (0.35 + 0.65 * a) : 0
        M.compose(V.set(p?.[0] ?? 0, 0.02, p?.[1] ?? 0), Q.identity(), S.set(s, 1, s)); this.jejak.setMatrixAt(i, M)
        this.jejak.setColorAt(i, C.set('#ffb52e').multiplyScalar(a * a * (j ? terang * 0.55 : 0.5)))
      }
    })
    this.jejak.instanceMatrix.needsUpdate = this.jejak.instanceColor.needsUpdate = true
  }
  gambarEfek(dt) {
    const p = this.percikan.geometry.attributes.position, c = this.percikan.geometry.attributes.color
    this.butir.forEach((b, i) => {
      if (b.y < -40) return
      b.umur += dt; const a = 1 - b.umur / b.lama
      if (a <= 0) { b.y = -50; p.setXYZ(i, 0, -50, 0); return }
      b.vy -= 14 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt
      p.setXYZ(i, b.x, b.y, b.z); c.setXYZ(i, b.r * a, b.g * a, b.b * a)
    })
    p.needsUpdate = c.needsUpdate = true
    for (const m of this.riak) { if (!m.visible) continue; const u = (m.userData.u += dt * 2.4); if (u >= 1) { m.visible = false; continue } m.scale.setScalar(0.3 + m.userData.besar * (1 - (1 - u) ** 3)); m.material.opacity = (1 - u) * 0.7 }
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.gantiBenda(null)
    for (const o of this.obj.values()) o.userData.buang()
    for (const d of this.keping) d.m.userData.buang()
    for (const m of [this.jejak, this.percikan, ...this.riak]) { m.geometry.dispose(); m.material.dispose() }
    this.jejak.dispose(); this.meja.dispose(); this.env.dispose(); this.r.dispose(); this.r.forceContextLoss()
  }
}
