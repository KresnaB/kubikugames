// Mesin Air Hockey 3D. Server yang menentukan letak keping dan skor; di sini pemukul sendiri bergerak seketika dan keping ditebak:
// tiap snapshot dijadikan titik awal, lalu sampel pemukul yang belum dipakai server (setelah `ack`) diulang dengan fisika yang sama.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { W, L, R, TICK, GAWANG, GAWANG_LEBAR, arah, batasi, diam, pemukul, tick, tuju } from './hokiFisika.js'
import { JENIS, TEBAL, WARNA, buatKeping, buatMeja, buatPemukul, lambang } from './hokiMeja.js'

const PI = Math.PI, JEJAK = 22, PERCIK = 220
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u
const V = new THREE.Vector3(), V2 = new THREE.Vector2(), M = new THREE.Matrix4(), C = new THREE.Color(), Q = new THREE.Quaternion(), S = new THREE.Vector3()

export class HokiEngine {
  /** cb: sfx(nama, kuat), kirim(nomor, [x,z,...]), avatar(id) */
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
    this.v = null; this.me = 0; this.aku = null; this.ms = new Map(); this.ks = []; this.g = { lebar: [GAWANG, GAWANG], tameng: [false, false] }
    this.no = Date.now() * 8; this.antre = []; this.kirim = []; this.acc = 0; this.nSnap = 0; this.tickLokal = 0; this.kenaSaya = -1e9
    this.mau = null; this.kunci = { x: 0, z: 0 }; this.pakaiKunci = false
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
    this.keping = [0, 1].map(() => { const m = buatKeping(); m.visible = false; this.dunia.add(m); return { m, px: 0, pz: 0, ex: 0, ez: 0, turun: 0, putar: 0 } })
    this.kotak = null
  }

  // ---------- keadaan dari server ----------
  set(v, me) {
    const dulu = this.v, p = v.players.find((x) => x.id === me)
    this.v = v; this.me = me; this.sisi = p?.sisi ?? 0
    this.dunia.rotation.y = this.sisi === 1 ? PI : 0
    this.g.lebar = v.efek.map((e) => (e.lebar > 0 ? GAWANG_LEBAR : GAWANG)); this.g.tameng = v.efek.map((e) => e.tameng > 0)
    for (const [id, m] of this.ms) if (!v.aktif.includes(id)) { this.dunia.remove(m.obj); m.obj.userData.buang(); this.ms.delete(id) }
    for (const id of v.aktif) {
      const q = v.players.find((x) => x.id === id)
      if (!this.ms.has(id)) {
        const obj = buatPemukul(q.sisi, this.cb.avatar(id), id === me); this.dunia.add(obj)
        this.ms.set(id, { id, obj, p: pemukul(q.m[0], q.m[1], v.r[q.sisi], q.sisi), px: q.m[0], pz: q.m[1], ex: 0, ez: 0, n: 0, sx: q.m[0], sz: q.m[1], lx: 0, lz: 0, r: v.r[q.sisi], basi: 0 })
        if (id === me) { this.mau = [q.m[0], q.m[1]]; this.antre = []; this.kirim = [] }
      }
      this.ms.get(id).p.r = v.r[q.sisi]
    }
    this.aku = v.phase !== 'over' ? this.ms.get(me) ?? null : null
    if (!dulu) v.keping.forEach((k, i) => (this.ks[i] = { x: k[0], z: k[1], vx: k[2], vz: k[3] }))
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

  /** snapshot 30 kali per detik */
  snap(e) {
    if (!this.v || e.n <= this.nSnap && this.nSnap - e.n < 600) return
    const jeda = clamp(e.n - this.nSnap, 1, 12); this.nSnap = e.n
    const tampil = this.ks.map((k) => [k.x, k.z])
    for (const [id, x, z, ack] of e.m) {
      const m = this.ms.get(id); if (!m) continue
      if (m === this.aku) {
        while (this.antre.length && this.antre[0].n <= ack) { const s = this.antre.shift(); m.lx = s.vx; m.lz = s.vz }
        m.ox = m.p.x; m.oz = m.p.z
        Object.assign(m.p, { x, z, vx: m.lx, vz: m.lz })
      } else {
        // laju pemukul lain diperkirakan dari dua snapshot terakhir
        const vx = (x - m.sx) / (jeda * TICK), vz = (z - m.sz) / (jeda * TICK)
        m.lx = m.n ? lerp(m.lx, vx, 0.7) : 0; m.lz = m.n ? lerp(m.lz, vz, 0.7) : 0; m.n = 1; m.sx = x; m.sz = z; m.basi = 0
        m.ox = m.p.x; m.oz = m.p.z
        Object.assign(m.p, { x, z, vx: m.lx, vz: m.lz })
      }
    }
    this.ks = e.p.map(([x, z, vx, vz]) => ({ x, z, vx, vz }))
    const ulang = this.aku ? this.antre.length : 0
    for (let i = 0; i < ulang; i++) { const s = this.antre[i]; tuju(this.aku.p, s.x, s.z); s.vx = this.aku.p.vx; s.vz = this.aku.p.vz; this.maju(null) }
    // selisih tebakan lama dan baru diredam, bukan meloncat; loncatan jauh = keping baru
    this.ks.forEach((k, i) => {
      const d = this.keping[i], a = tampil[i]; if (!a) { d.ex = d.ez = 0; d.px = k.x; d.pz = k.z; return }
      const ex = a[0] - k.x, ez = a[1] - k.z
      if (Math.hypot(ex, ez) > 2.6) { d.ex = d.ez = 0; d.px = k.x; d.pz = k.z; this.riwayat[i].length = 0 } else { d.ex += ex; d.ez += ez; d.px -= ex; d.pz -= ez }
    })
    for (const m of this.ms.values()) { if (m.ox === undefined) continue; const ex = m.ox - m.p.x, ez = m.oz - m.p.z; m.ex += ex; m.ez += ez; m.px -= ex; m.pz -= ez; m.ox = undefined }
    for (const [id, x, z, kuat] of e.h ?? []) {
      if (id === this.me && performance.now() - this.kenaSaya < 400) continue // sudah terdengar saat ditebak
      this.benturan(x, z, kuat, this.ms.get(id)?.p.sisi)
    }
  }
  /** satu tick fisika; kena = null saat mengulang (tanpa suara) */
  maju(kena) {
    const ps = []
    for (const m of this.ms.values()) {
      if (m !== this.aku) { m.basi++; const u = m.basi < 9 ? 1 - m.basi / 9 : 0; u ? tuju(m.p, m.p.x + m.lx * TICK * u, m.p.z + m.lz * TICK * u) : diam(m.p) }
      ps.push(m.p)
    }
    const main = this.v?.phase === 'main'
    tick(main ? this.ks : [], ps, this.g, kena)
    // gol ditentukan server: sampai kabarnya tiba, keping berhenti di dalam gawang
    for (const k of this.ks) if (Math.abs(k.z) > L + 0.5) { k.z = Math.sign(k.z) * (L + 0.5); k.vx = k.vz = 0 }
  }
  langkah() {
    this.tickLokal++
    for (const m of this.ms.values()) { m.px = m.p.x; m.pz = m.p.z }
    this.ks.forEach((k, i) => { const d = this.keping[i], h = this.riwayat[i]; d.px = k.x; d.pz = k.z; h.unshift([k.x + d.ex, k.z + d.ez]); if (h.length > JEJAK) h.length = JEJAK })
    const a = this.aku
    if (a) {
      if (this.kunci.x || this.kunci.z) {
        const u = this.sisi === 1 ? -1 : 1, d = Math.hypot(this.kunci.x, this.kunci.z), v = this.kunci.pelan ? 9 : 21
        this.lajuK = Math.min(v, (this.lajuK ?? 0) + 2.2)
        this.mau = batasi(a.p.x + (this.kunci.x / d) * this.lajuK * TICK * u, a.p.z + (this.kunci.z / d) * this.lajuK * TICK * u, a.p.r, a.p.sisi); this.pakaiKunci = true
      } else { this.lajuK = 0; if (this.pakaiKunci) this.mau = [a.p.x, a.p.z] }
      const [x, z] = this.mau.map((q) => Math.round(q * 1000) / 1000)
      tuju(a.p, x, z)
      this.antre.push({ n: ++this.no, x, z, vx: a.p.vx, vz: a.p.vz }); this.kirim.push(x, z)
      if (this.antre.length > 40) this.antre.shift()
    }
    const urut = [...this.ms.values()]
    this.maju((jenis, i, kuat, k) => {
      if (jenis === 'dinding') { this.cb.sfx?.('dinding', clamp(kuat / 22, 0.15, 1)); if (kuat > 7) this.percik(k.x + Math.sign(k.x) * (Math.abs(k.x) > W - 1 ? R : 0), k.z + Math.sign(k.z) * (Math.abs(k.z) > L - 1 ? R : 0), '#cfe0ff', 4, kuat * 0.2) }
      else if (jenis === 'pemukul' && urut[i] === a) { if (performance.now() - this.kenaSaya > 60) this.benturan(k.x, k.z, kuat, a.p.sisi); this.kenaSaya = performance.now() }
    })
  }

  // ---------- efek ----------
  benturan(x, z, kuat, sisi = 0) {
    this.cb.sfx?.('pukul', clamp(kuat / 30, 0.18, 1))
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
  gol(e) {
    const z = arah(1 - e.sisi) * L // gawang yang kebobolan
    for (let i = 0; i < 3; i++) this.percik((i - 1) * 1.3, z, i === 1 ? '#fff2b0' : WARNA[e.sisi], 36, 9)
    this.lingkar(0, z, WARNA[e.sisi], 6); this.lingkar(0, z, '#ffffff', 3.5)
    if (!this.calm) this.goyang = 1
    this.kilat = [1 - e.sisi, 1]
    this.keping.forEach((d, i) => { d.turun = 1; d.ex = d.ez = 0; this.riwayat[i].length = 0 }) // jatuh dari atas di tempat barunya
  }
  ambil(e) { this.percik(e.x, e.z, JENIS[e.jenis], 34, 6); this.lingkar(e.x, e.z, JENIS[e.jenis], 3.4) }
  tameng(e) { const z = arah(e.sisi) * L; for (const x of [-1.2, 0, 1.2]) this.percik(x, z, '#bfe9ff', 14, 5); this.lingkar(0, z, '#bfe9ff', 3) }
  pindah() { this.keping[0].turun = 1; this.keping[0].ex = this.keping[0].ez = 0; this.riwayat[0].length = 0 }

  // ---------- masukan ----------
  /** letak jari atau tetikus (piksel layar). Sentuhan: pemukul sedikit di depan jari supaya terlihat */
  tunjuk(px, py, sentuh) {
    if (!this.aku) return
    const b = this.canvas.getBoundingClientRect()
    if (sentuh) py -= Math.min(58, b.height * 0.085)
    V2.set(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2); this.ray.setFromCamera(V2, this.cam)
    const h = this.ray.ray.intersectPlane(this.bidang, V); if (!h) return
    const u = this.sisi === 1 ? -1 : 1, p = this.aku.p
    this.mau = batasi(h.x * u, h.z * u, p.r, p.sisi); this.pakaiKunci = false
  }

  // ---------- gambar ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.6e6 : 3.6e6) / (w * h)))); this.r.setSize(w, h, false)
    const c = this.cam, tegak = w < h; c.aspect = w / h; c.fov = tegak ? 30 : 34; c.updateProjectionMatrix()
    // sudut kamera tetap, jaraknya dicari supaya seluruh meja muat di antara papan skor dan tepi bawah
    const naik = tegak ? 1.2 : 0.82, atas = 1 - (2 * (h < 480 ? 34 : 84)) / h, bawah = -1 + (2 * (tegak ? 30 : 10)) / h, sudut = []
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
    this.t += dt; this.acc += dt
    while (this.acc >= TICK) { this.acc -= TICK; this.langkah() }
    while (this.kirim.length >= 4) { const n = Math.min(16, this.kirim.length); this.cb.kirim?.(this.no - this.kirim.length / 2 + 1, this.kirim.splice(0, n)) }
    const u = this.acc / TICK, red = damp(14, dt)
    for (const m of this.ms.values()) {
      m.ex -= m.ex * red; m.ez -= m.ez * red; m.r += (m.p.r - m.r) * damp(12, dt)
      m.obj.position.set(lerp(m.px, m.p.x, u) + m.ex, 0, lerp(m.pz, m.p.z, u) + m.ez); m.obj.scale.set(m.r, 0.72 + m.r * 0.2, m.r)
      m.obj.userData.muka.rotation.y = this.sisi === 1 ? PI : 0
    }
    this.keping.forEach((d, i) => {
      const k = this.ks[i], ada = !!k && !(this.v.phase === 'over' && this.v.keping.length === 0)
      d.m.visible = ada; if (!ada) { this.riwayat[i].length = 0; return }
      d.ex -= d.ex * red; d.ez -= d.ez * red; d.turun = Math.max(0, d.turun - dt * 1.6)
      const x = lerp(d.px, k.x, u) + d.ex, z = lerp(d.pz, k.z, u) + d.ez, v = Math.hypot(k.vx, k.vz)
      const y = d.turun > 0.5 ? 9 : d.turun * d.turun * 16; d.putar += dt * (1 + v * 0.35)
      d.m.position.set(x, y + 0.02, z); d.m.rotation.y = d.putar
      if (d.turun || this.v.phase !== 'main') this.riwayat[i].length = 0
      else if (this.riwayat[i].length) this.riwayat[i][0] = [x, z]
      d.laju = v
    })
    this.gambarJejak(); this.gambarEfek(dt)
    this.meja.atur(this.g.lebar, this.g.tameng, damp(9, dt), this.t)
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
    for (const m of this.ms.values()) m.obj.userData.buang()
    for (const d of this.keping) d.m.userData.buang()
    for (const m of [this.jejak, this.percikan, ...this.riak]) { m.geometry.dispose(); m.material.dispose() }
    this.jejak.dispose(); this.meja.dispose(); this.env.dispose(); this.r.dispose(); this.r.forceContextLoss()
  }
}
