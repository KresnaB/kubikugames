// Mesin Seruduk! 3D (three.js): arena ubin yang runtuh, hewan, item, bantal, dan efek. Letak semuanya dihitung `serudukSim.js`.
import * as THREE from 'three'
import wasmUrl from '../assets/seruduk/seruduk.wasm?url'
import { ABSEN, ISI, JATUH, KUDA, LELAH, LESAT, LIMBUNG, SerudukSim, muatFisika } from './serudukSim.js'
import { TEMA, bahanUbin, buatLatar, buatUbin, susunLatar } from './serudukArena.js'
import { WARNA, WARNA_ITEM, siapkanModel } from './serudukHewan.js'
import { contohBahan, ico } from './serudukRupa.js'

const PI = Math.PI, GETAR = 2, SERPIH = 150, GARIS = 34, BAN = 60
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sudutDekat = (a, b) => a + ((((b - a + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI
const V = new THREE.Vector3(), V2 = new THREE.Vector2(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color(), NOL = new THREE.Matrix4().makeScale(0, 0, 0)
const datar = (g) => g.rotateX(-PI / 2)
/** lempeng datar berwarna tembus dari segitiga [[x, z, w, alfa] x3]: cincin, bayangan, dan jejak cukup satu gambar */
const lapis = (seg, tegak = false) => { const p = [], c = []; for (const t of seg) for (const [x, z, w, a] of t) { tegak ? p.push(x, z, 0) : p.push(x, 0, z); C.set(w); c.push(C.r, C.g, C.b, a) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 4)); return g }
const pita = (n, a, b) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * PI, u = ((i + 1) / n) * 2 * PI, q = ([r, w, al], s) => [Math.cos(s) * r, Math.sin(s) * r, w, al]; return [[q(a, t), q(b, u), q(b, t)], [q(a, t), q(a, u), q(b, u)]] }).flat()
const tembus = (o = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o })

export class SerudukEngine {
  /** cb: sfx(nama, kuat), kirim(nomor, masukan), getar(ms), nama(id), avatar(id) */
  constructor(canvas, cb) {
    this.canvas = canvas; this.cb = cb
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.debug.checkShaderErrors = !!import.meta.env?.DEV || !!navigator.webdriver
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.04
    this.pr = Math.min(devicePixelRatio || 1, 2); this.hemat = 1; this.lambat = 0; this.jamLatar = { value: 0 }; this.tepi = { value: new THREE.Color('#fff') }; this.simpanan = new Map(); this.bahan = bahanUbin()
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color('#1b1533')
    this.cam = new THREE.PerspectiveCamera(32, 1, 1, 220)
    const sun = (this.sun = new THREE.DirectionalLight('#fff', 2.5)); sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 4, far: 48 }); sun.shadow.mapSize.setScalar(this.low ? 1024 : 1536); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1.3); sc.add(sun, this.hemi)
    this.model = siapkanModel(this.tepi); this.orang = []; this.lantai = new THREE.Group(); sc.add(this.lantai) // lantai: ikut berputar di Piring Putar
    this.benda = new Map(); this.pisang = new Map(); this.bantal = []; this.batu = new Map()
    this.siapkanEfek()
    this.v = null; this.t = 0; this.last = 0; this.goyang = 0; this.luas = 8; this.ray = new THREE.Raycaster(); this.bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); this.angin = [0, 0, 0, 0]; this.fokus = [0, 0, 1]
    this.resize()
  }
  async init() {
    this.fis = await muatFisika(await (await fetch(wasmUrl)).arrayBuffer())
    this.sim = new SerudukSim(this.fis, { kirim: this.cb.kirim, efek: (...a) => this.efek(...a) })
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  /** semua bentuk digambar sekali: shader yang baru dikompilasi di tengah ronde membuat gambar tersendat */
  async panaskan() {
    this.contoh = contohBahan(this.jamLatar); const hias = new THREE.InstancedMesh(this.contoh.children[0].geometry.clone(), this.bahan.hias, 1); hias.setMatrixAt(0, NOL); hias.geometry.setAttribute('color', hias.geometry.attributes.position); this.contoh.add(hias)
    const contoh = [this.riak[0], this.zona, this.tandaBatu[0], this.garis, this.kilat[0]], g = new THREE.Group(); g.add(this.model.bantal(), this.model.batu(), this.buatItem({ jenis: 'besar', x: 0, z: 0 }, true), this.contoh); this.scene.add(g)
    const dulu = contoh.map((m) => m.visible), o = this.orang[0], bagian = o ? [o.tameng, o.panah, o.bintang, o.jejak, o.h.tinju, o.h.lendir] : [], dulu2 = bagian.map((m) => m.visible)
    for (const m of [...contoh, ...bagian]) m.visible = true
    const sembunyi = [this.ban, this.gelombang, this.pusat].map((m) => [m, m.visible]); for (const [m] of sembunyi) m.visible = true
    this.serpih.count = 1; await this.r.compileAsync(this.scene, this.cam); this.r.render(this.scene, this.cam)
    contoh.forEach((m, i) => (m.visible = dulu[i])); for (const [m, d] of sembunyi) m.visible = d; bagian.forEach((m, i) => (m.visible = dulu2[i])); this.scene.remove(g)
  }

  siapkanEfek() {
    // serpihan dan kepulan: benda padat bersisi dalam satu gambar; yang dihitung hanya yang sedang hidup
    this.serpih = new THREE.InstancedMesh(ico(1, 0), new THREE.MeshLambertMaterial(), SERPIH); this.serpih.setColorAt(0, C.set('#fff')); this.serpih.count = 0; this.serpih.frustumCulled = false
    this.butir = Array.from({ length: SERPIH }, () => ({ umur: 1, lama: 0, r: 1, g: 1, b: 1 })); this.ib = 0
    const sudut = (i, r) => [Math.cos((i / 9) * PI) * r, Math.sin((i / 9) * PI) * r], bintang = (r, w, s = 1) => Array.from({ length: 18 }, (_, i) => [[0, 0, w, 1], [...sudut(i, i % 2 ? r * 0.5 : r * (i % 4 ? 0.82 : 1) * s), w, 1], [...sudut(i + 1, i % 2 ? r * ((i + 1) % 4 ? 0.82 : 1) * s : r * 0.5), w, 1]])
    const gk = lapis([...bintang(1, '#ffb52e'), ...bintang(0.66, '#fff6c8')], true); this.matKilat = tembus({ depthTest: false }); this.kilat = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(gk, this.matKilat); m.visible = false; m.renderOrder = 6; m.userData.u = 1; this.scene.add(m); return m }); this.ik = 0
    this.geoJejak = lapis([[-0.42, 0.9], [-0.14, 1.35], [0.14, 1.35], [0.42, 0.9]].flatMap(([x, p]) => [[[x - 0.1, -0.35, '#ffffff', 0.75], [x + 0.1, -0.35, '#ffffff', 0.75], [x, -0.5 - p * 1.5, '#ffffff', 0]]])); this.matJejak = tembus()
    this.geoGelembung = ico(0.62, 1); this.geoSorot = new THREE.BufferGeometry()
    { const p = [], w = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI, b = ((i + 1) / 8) * 2 * PI, q = (t, y) => { p.push(Math.cos(t) * (y ? 0.72 : 0.55), y * 2.1, Math.sin(t) * (y ? 0.72 : 0.55)); w.push(1, 1, 1, y ? 0 : 0.5) }; q(a, 0); q(b, 0); q(a, 1); q(a, 1); q(b, 0); q(b, 1) } this.geoSorot.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); this.geoSorot.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w), 4)) }
    this.bahanItem = new Map()
    const pipih = (geo, o) => { const m = new THREE.Mesh(datar(geo), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o })); m.visible = false; m.renderOrder = 2; this.scene.add(m); return m }
    this.riak = Array.from({ length: 8 }, () => { const m = pipih(new THREE.RingGeometry(0.82, 1, 18), { opacity: 0 }); m.userData.u = 1; return m }); this.ir = 0
    this.zona = pipih(new THREE.RingGeometry(2.22, 2.4, 64), { color: '#fff', opacity: 0.9 }); this.zona.position.y = 0.03
    const isiZona = new THREE.Mesh(datar(new THREE.CircleGeometry(2.22, 48)), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.2, depthWrite: false })); this.zona.add(isiZona)
    this.tandaBatu = Array.from({ length: 3 }, () => { const m = pipih(new THREE.RingGeometry(0.9, 1, 40), { color: '#ff2f1f', opacity: 0.95 }); m.add(new THREE.Mesh(datar(new THREE.CircleGeometry(0.9, 32)), new THREE.MeshBasicMaterial({ color: '#ff2f1f', transparent: true, opacity: 0.3, depthWrite: false }))); return m })
    this.garis = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 0.05), new THREE.MeshBasicMaterial({ color: '#eaf4ff', transparent: true, opacity: 0.55, depthWrite: false }), GARIS); this.garis.frustumCulled = false; this.garis.visible = false
    this.tiupan = Array.from({ length: GARIS }, () => [Math.random() * 26 - 13, 0.3 + Math.random() * 2.4, Math.random() * 22 - 11, 0.7 + Math.random()])
    this.scene.add(this.serpih, this.garis)
    // panah ban berjalan (satu gambar), gelombang dentuman, dan pengeras suara yang bersiap
    this.ban = new THREE.InstancedMesh(datar(new THREE.ShapeGeometry(new THREE.Shape([[-0.5, -0.62], [0.05, -0.62], [0.55, 0], [0.05, 0.62], [-0.5, 0.62], [0, 0]].map((q) => new THREE.Vector2(...q))))), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }), BAN); this.ban.frustumCulled = false; this.ban.visible = false; this.ban.renderOrder = 1; this.scene.add(this.ban)
    this.gelombang = pipih(new THREE.RingGeometry(0.9, 1, 48), { color: '#ff7fd0', opacity: 0.9 }); this.gelombang.position.y = 0.08; this.pusat = pipih(new THREE.CircleGeometry(1, 32), { color: '#ff4fa8', opacity: 0.5 }); this.pusat.position.y = 0.04
  }

  // ---------- keadaan dari server ----------
  set(v, me) {
    this.v = v; this.me = me
    const baru = this.sim.set(v, me)
    if (baru) this.arena(v)
    v.players.forEach((p, i) => { const o = this.orang[i]; if (!o || o.kar !== p.kar || o.id !== p.id || o.w !== this.warna(i)) this.buatOrang(p, i, baru); else if (baru) Object.assign(o, { putar: null, remas: 0, jatuh: 0, mode: -1 }) })
    this.selaras(this.benda, v.benda, (b) => this.buatItem(b), baru); this.selaras(this.pisang, v.pisang, () => { const m = this.model.pisang(); m.scale.setScalar(1.25); return m }, baru)
    this.zona.visible = v.mode === 'tengah'
    C.set(v.kuasa == null ? '#ffffff' : this.warna(v.players.findIndex((p) => p.team === v.kuasa))); this.zona.material.color.copy(C); this.zona.children[0].material.color.copy(C)
  }
  warna(i) { const p = this.v.players[i]; return WARNA[(this.v.teams ? p.team : i) % WARNA.length] }
  selaras(peta, daftar, buat, bersih) {
    const ada = new Set(daftar.map((b) => b.id))
    for (const [id, m] of peta) if (bersih || !ada.has(id)) { this.lantai.remove(m); m.userData.buang?.(); peta.delete(id) }
    for (const b of daftar) if (!peta.has(b.id)) { const m = buat(b); m.position.set(b.x, 0, b.z); m.userData.lahir = this.t; this.lantai.add(m); peta.set(b.id, m) }
  }
  buatItem(b, diam) {
    const g = this.model.item(b.jenis), c = WARNA_ITEM[b.jenis]
    if (!this.bahanItem.has(c)) this.bahanItem.set(c, [new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.2, depthWrite: false }), tembus({ color: c, blending: THREE.AdditiveBlending })])
    const [m1, m2] = this.bahanItem.get(c), b1 = new THREE.Mesh(this.geoGelembung, m1), s = new THREE.Mesh(this.geoSorot, m2); g.add(b1, s); g.userData.gelembung = b1
    if (!diam) { this.riakkan(...this.keDunia(b.x, b.z), c, 1.5); this.cb.sfx?.('muncul') }
    return g
  }
  keDunia(x, z) { const a = this.fis.sudut(), s = Math.sin(a), c = Math.cos(a); return [x * c - z * s, x * s + z * c] }

  simpan(no, l) { const q = { no, ...l }; this.simpanan.set(no, q); return q }
  /** selama layar hasil ronde, arena berikutnya dirakit sedikit demi sedikit: paling lama 2 ms tiap gambar */
  cicil() {
    const no = this.v.berikut; if (this.v.phase !== 'ronde' || no == null || this.simpanan.has(no)) return
    if (this.cicilan?.no !== no) this.cicilan = { no, s: susunLatar(no, this.low, this.jamLatar) }
    else if (this.cicilan.s.kerja(2)) { this.simpan(no, this.cicilan.s.selesai()); this.cicilan = null }
  }
  arena(v) {
    if (this.latar?.no !== v.no_arena) {
      if (this.latar) this.scene.remove(this.latar.grup)
      // arena yang sudah pernah dibuat disimpan: ronde acak tidak merakit ulang
      const l = this.simpanan.get(v.no_arena) ?? this.simpan(v.no_arena, this.cicilan?.no === v.no_arena ? this.cicilan.s.selesai() : buatLatar(v.no_arena, this.low, this.jamLatar)); this.cicilan = null
      this.latar = l; this.scene.add(l.grup); l.skala(this.skalaTitik)
      const T = l.T, [a, k, b, c, h] = T.lampu; this.sun.color.set(a); this.sun.intensity = k; this.sun.position.copy(l.arah).multiplyScalar(26); this.hemi.color.set(b); this.hemi.groundColor.set(c); this.hemi.intensity = h; this.tepi.value.set(T.tepi); this.scene.background.copy(l.jauh)
    }
    if (this.ubin) { this.lantai.remove(this.ubin.mesh); for (const l of this.ubin.lekat) this.lantai.remove(l.mesh); this.ubin.buang() }
    const u = this.fis.ubin(); this.rr = this.fis.jari()
    this.ubin = { ...buatUbin(v.no_arena, u, this.rr, this.low, this.bahan, this.fis.rintang()), data: u, habis: new Uint8Array(u.length / 3) }
    for (let i = 0; i < u.length / 3; i++) this.ubin.mesh.setMatrixAt(i, M.makeTranslation(u[i * 3], 0, u[i * 3 + 1]))
    this.lantai.add(this.ubin.mesh); for (const l of this.ubin.lekat) { l.di.forEach(([i, m], k) => l.mesh.setMatrixAt(k, M.makeTranslation(u[i * 3], 0, u[i * 3 + 1]).multiply(m))); this.lantai.add(l.mesh) }
    this.mental = new Map(); this.banGeser = 0; this.ban.visible = !!this.latar.T.ban; this.gelombang.visible = this.pusat.visible = false
    const q = Math.hypot(this.ubin.luas, 2), sc = this.sun.shadow.camera; Object.assign(sc, { left: -q, right: q, top: q, bottom: -q }); sc.updateProjectionMatrix(); this.luas = this.batasUbin(); this.bunyiRuntuh = 0
    for (const b of this.bantal) this.scene.remove(b.m, b.tanda); this.bantal = []
    for (const m of this.batu.values()) this.scene.remove(m); this.batu.clear()
  }

  buatOrang(p, i, baru) {
    const dulu = this.orang[i]; if (dulu) { this.scene.remove(dulu.root); dulu.buang() }
    const w = this.warna(i), root = new THREE.Group(), h = this.model.hewan(p.kar, w), saya = p.id === this.me, milik = []
    const mesh = (geo, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o })); milik.push(geo, m.material); m.renderOrder = 1; return m }
    const cincin = new THREE.Mesh(lapis([...pita(20, [0, '#140a24', 0.5], [0.52, '#140a24', 0.42]), ...pita(20, [0.52, '#140a24', 0.42], [0.74, '#140a24', 0]), ...pita(28, [0.74, w, 1], [saya ? 0.93 : 0.85, w, 1]), ...(saya ? pita(28, [0.93, '#ffffff', 1], [0.975, '#ffffff', 1]) : [])]), tembus()); milik.push(cincin.geometry, cincin.material); cincin.renderOrder = 1; cincin.position.y = 0.025
    const oleng = mesh(datar(new THREE.RingGeometry(1.0, 1.14, 60)), { color: '#ffd23d', opacity: 0.95 }); oleng.position.y = 0.03; oleng.geometry.setDrawRange(0, 0)
    const bentuk = new THREE.Shape([[-0.17, 0], [-0.17, 0.62], [-0.4, 0.62], [0, 1], [0.4, 0.62], [0.17, 0.62], [0.17, 0]].map((q) => new THREE.Vector2(...q)))
    const panah = mesh(new THREE.ShapeGeometry(bentuk).rotateX(PI / 2), { color: saya ? '#ffffff' : w, opacity: 0.85, side: THREE.DoubleSide }); panah.position.set(0, 0.04, 0.95); panah.visible = false
    const tameng = mesh(new THREE.SphereGeometry(1.14, 7, 4, 0.35, PI - 0.7, 0.35, PI / 2 - 0.3), { color: '#7fdcff', opacity: 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); tameng.visible = false; const rangka = new THREE.LineSegments(new THREE.WireframeGeometry(tameng.geometry), new THREE.LineBasicMaterial({ color: '#e6fbff', transparent: true, opacity: 0.8, toneMapped: false })); tameng.add(rangka); milik.push(rangka.geometry, rangka.material)
    const jejak = new THREE.Mesh(this.geoJejak, this.matJejak); jejak.position.y = 0.5; jejak.visible = false; jejak.renderOrder = 2
    const bintang = this.model.bintang(); bintang.position.y = 1.62; bintang.visible = false
    const arah = new THREE.Group(); arah.add(h.grup, panah, tameng, jejak); root.add(arah, cincin, oleng, bintang)
    const label = this.label(p, w, saya); root.add(label); milik.push(label.material.map, label.material)
    this.scene.add(root)
    this.orang[i] = { id: p.id, kar: p.kar, w, root, arah, h, cincin, oleng, panah, tameng, bintang, jejak, label, kedip: 1 + Math.random() * 3, putar: dulu && !baru ? dulu.putar : null, langkah: Math.random() * 6, remas: 0, jatuh: 0, mode: -1, buang: () => milik.forEach((m) => m.dispose()) }
  }
  label(p, w, saya) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = '700 34px "Baloo 2", "Nunito", system-ui, sans-serif', teks = `${p.bot ? '' : this.cb.avatar(p.id) + ' '}${saya ? 'Kamu' : this.cb.nama(p.id)}`
    x.font = f; let t = teks; while (x.measureText(t).width > 250 && t.length > 4) t = t.slice(0, -2) + '…'
    const lw = Math.ceil(x.measureText(t).width) + 34; c.width = lw; c.height = 74; x.font = f; x.textBaseline = 'middle'; x.textAlign = 'center'
    x.fillStyle = saya ? w : 'rgba(20,16,38,.82)'; x.beginPath(); x.roundRect(2, 2, lw - 4, 52, 22); x.fill(); if (saya) { x.beginPath(); x.moveTo(lw / 2 - 14, 52); x.lineTo(lw / 2 + 14, 52); x.lineTo(lw / 2, 72); x.fill() } else { x.strokeStyle = w; x.lineWidth = 4; x.stroke() }
    x.fillStyle = saya ? '#17122b' : '#fff'; x.fillText(t, lw / 2, 30)
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, sizeAttenuation: false })); s.userData.rasio = lw / 74; s.center.set(0.5, 0); s.position.y = 1.95; s.renderOrder = saya ? 9 : 8
    return s
  }
  snap(e) { this.sim?.snap(e) }

  // ---------- efek ----------
  efek(k, i, j, kuat, x, z) {
    const b = this.sim.b, dekat = (n) => n === this.sim.saya
    if (k === 'lesat') { this.cb.sfx?.('lesat', dekat(i) ? 1 : 0.5); const a = b[i]; if (a) this.asap(a.px - a.hx * 0.6, 0.15, a.pz - a.hz * 0.6, 6, 0.26, 2.4) }
    else if (k === 'hantam') {
      const u = clamp(kuat / 14, 0.2, 1), a = b[i], c = b[j], px = a && c ? (a.px + c.px) / 2 : x, pz = a && c ? (a.pz + c.pz) / 2 : z
      this.cb.sfx?.(kuat > 9 ? 'keras' : 'hantam', 0.5 + u * 0.5); this.percik(px, 0.8, pz, '#ffe27a', 4 + u * 9, 3 + u * 5); this.riakkan(px, pz, '#ffffff', 1.1 + u * 1.6, 0.6); this.kilatkan(px, 0.95, pz, 0.7 + u * 1.1); if (u > 0.5) this.asap(px, 0.2, pz, 6, 0.24, 3)
      if (this.orang[j]) this.orang[j].remas = 1
      if (dekat(i) || dekat(j)) { this.goyang = Math.max(this.goyang, u * (dekat(j) ? 1 : 0.6)); this.cb.getar?.(dekat(j) ? 20 + u * 50 : 15) }
    } else if (k === 'tangkis') {
      const a = b[i]; this.cb.sfx?.('tangkis'); const px = a ? a.px + a.hx * 0.9 : x, pz = a ? a.pz + a.hz * 0.9 : z
      this.percik(px, 0.9, pz, '#9fe3ff', 13, 6); this.kilatkan(px, 1, pz, 1.3); this.riakkan(px, pz, '#9fe3ff', 2.2, 0.8); if (this.orang[j]) this.orang[j].remas = 1
      if (dekat(i) || dekat(j)) { this.goyang = Math.max(this.goyang, 0.5); this.cb.getar?.(25) }
    } else if (k === 'pantul') {
      this.cb.sfx?.('pantul', dekat(i) ? 1 : 0.5); this.mental.set(j, this.t); const a = b[i]; if (a) { this.percik(a.px, 0.7, a.pz, '#ffd0d8', 8, 5); this.riakkan(a.px, a.pz, '#ffb8c4', 1.8, 0.1) } if (this.orang[i]) this.orang[i].remas = 1; if (dekat(i)) this.goyang = Math.max(this.goyang, 0.3)
    } else if (k === 'tabrak') {
      const a = b[i], px = a?.px ?? x, pz = a?.pz ?? z; this.cb.sfx?.('tabrak', dekat(i) ? 1 : 0.6); this.percik(px, 0.9, pz, '#f0cd8a', 10, 4); this.asap(px, 0.3, pz, 5, 0.3, 2.4, '#e6bd76'); this.kilatkan(px, 1, pz, 1.1); if (this.orang[i]) this.orang[i].remas = 1
      if (dekat(i)) { this.goyang = Math.max(this.goyang, 0.55); this.cb.getar?.(40) }
    } else if (k === 'dentum') { this.cb.sfx?.('dentum'); this.goyang = Math.max(this.goyang, 0.35); this.percik(0, 0.3, 0, '#ff9fe0', 14, 6)
    } else if (k === 'batu') {
      const m = this.batu.get(i); const px = m?.position.x ?? 0, pz = m?.position.z ?? 0; if (m) { this.scene.remove(m); this.batu.delete(i) } else return
      this.cb.sfx?.('batu'); this.percik(px, 0.4, pz, '#ff9a2e', 12, 7); this.percik(px, 0.4, pz, '#57404c', 12, 5); this.asap(px, 0.2, pz, 8, 0.4, 3.4, '#7a5f68'); this.kilatkan(px, 0.8, pz, 1.9); this.riakkan(px, pz, '#ff8a2b', 2.6); this.goyang = Math.max(this.goyang, 0.45)
    }
  }
  item(e) { this.percik(e.x, 0.8, e.z, WARNA_ITEM[e.jenis], 14, 4.5); this.riakkan(e.x, e.z, WARNA_ITEM[e.jenis], e.jenis === 'klakson' ? 4.5 : 1.8); if (e.jenis === 'klakson') this.riakkan(e.x, e.z, '#ffffff', 3.4) }
  kepleset(e) { this.percik(e.x, 0.3, e.z, '#ffd93d', 14, 4) }
  lempar(e) {
    const i = this.v.players.findIndex((p) => p.id === e.siapa), a = (i / this.v.players.length) * PI * 2, m = this.model.bantal(), tanda = this.riakTetap(e.x, e.z); this.scene.add(m)
    this.bantal.push({ m, tanda, u: 0, lama: e.ms / 1000, dari: [Math.cos(a) * (this.rr + 5), 5, Math.sin(a) * (this.rr + 5)], ke: [e.x, 0.25, e.z] })
  }
  riakTetap(x, z) { this.geoTanda ??= datar(new THREE.RingGeometry(1.45, 1.6, 40)); this.matTanda ??= new THREE.MeshBasicMaterial({ color: '#6fb4ff', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }); const m = new THREE.Mesh(this.geoTanda, this.matTanda); m.position.set(x, 0.035, z); this.scene.add(m); return m }
  buk(e) { this.percik(e.x, 0.5, e.z, '#ffffff', 8, 4); this.asap(e.x, 0.3, e.z, 9, 0.34, 3.2); this.riakkan(e.x, e.z, '#bcdcff', 1.7) }
  lahir(o) { Object.assign(this.butir[(this.ib = (this.ib + 1) % SERPIH)], { umur: 0, putar: Math.random() * 6, asap: false, r: C.r, g: C.g, b: C.b }, o) }
  /** bahaya khas arena: panah ban, gelombang dentuman, dan jamur yang mengempis lalu kembali setelah memantulkan */
  gambarArena(dt) {
    const s = this.fis.suasana(), T = this.latar.T; this.miring = [s[0], s[1]]; const no = s[2], jari = s[3]
    if (T.ban) {
      const laju = this.fis.ban(0); this.banGeser += laju * dt; let n = 0
      for (let j = -2; j <= 2; j++) { const z = j * 4.5, arah = (j % 2 ? -1 : 1) * (Math.abs(laju) < 0.02 ? 0 : Math.sign(laju)), g = (((j % 2 ? -1 : 1) * this.banGeser) % 2.2 + 2.2) % 2.2, q = Math.abs(laju) / 2.1; for (let i = -6; i < 6 && arah; i++) { const x = i * 2.2 + g; if (Math.hypot(x, z) < 2.3 || !this.fis.aman(x, z) || !this.fis.aman(x + arah * 0.6, z)) continue; this.ban.setMatrixAt(n++, M.makeRotationY(arah > 0 ? 0 : PI).scale(S.set(0.9 * q, 1, 0.9)).setPosition(x, 0.03, z)) } }
      this.ban.count = n; this.ban.instanceMatrix.needsUpdate = true
    }
    if (T.dentum) {
      const jalan = no >= 0 && this.v.phase === 'main'; this.gelombang.visible = jalan && jari > 0; this.pusat.visible = jalan && jari < 0
      if (jalan && jari > 0) { const q = jari / (this.rr * 1.3); this.gelombang.scale.set(jari, 1, jari); this.gelombang.material.opacity = 1 - q * 0.75 }
      if (jalan && jari < 0) { const q = clamp(1 + jari / 2, 0, 1); this.pusat.scale.setScalar(0.8 + q * 1.5 + Math.sin(this.t * (16 + q * 26)) * 0.09); this.pusat.material.opacity = 0.2 + q * 0.6 }
    }
    const l = this.ubin.tonggak
    if (l && this.mental.size) { for (const [k, t] of this.mental) { const u = (this.t - t) / 0.45, [i, m] = l.di[k] ?? []; if (u >= 1 || !m) this.mental.delete(k); if (!m || this.ubin.habis[i]) continue; const a = u >= 1 ? 0 : Math.sin(u * PI * 3) * (1 - u) * 0.3; l.mesh.setMatrixAt(k, M.makeTranslation(this.ubin.data[i * 3], 0, this.ubin.data[i * 3 + 1]).multiply(m).scale(S.set(1 + a, 1 - a * 0.9, 1 + a))) } l.mesh.instanceMatrix.needsUpdate = true }
  }
  percik(x, y, z, warna, n, laju) {
    C.set(warna)
    for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, v = laju * (0.35 + Math.random() * 0.8); this.lahir({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1.5 + Math.random() * laju * 0.8, lama: 0.4 + Math.random() * 0.45, besar: 0.06 + Math.random() * 0.09 }) }
  }
  /** kepulan: membesar lalu mengecil, jadi tidak perlu tembus pandang */
  asap(x, y, z, n, besar, laju, warna = '#ffffff') {
    C.set(warna)
    for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, v = laju * (0.3 + Math.random() * 0.7); this.lahir({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.5 + Math.random() * 1.2, lama: 0.35 + Math.random() * 0.35, besar: besar * (0.6 + Math.random() * 0.7), asap: true }) }
  }
  kilatkan(x, y, z, besar) { const m = this.kilat[(this.ik = (this.ik + 1) % 3)]; m.position.set(x, y, z); m.userData.u = 0; m.userData.besar = besar; m.userData.putar = Math.random() * 6; m.visible = true }
  riakkan(x, z, warna, besar, y = 0.05) { const m = this.riak[(this.ir = (this.ir + 1) % this.riak.length)]; m.position.set(x, y, z); m.material.color.set(warna); m.userData.u = 0; m.userData.besar = besar; m.visible = true }

  // ---------- masukan ----------
  /** letak di lantai di bawah titik layar itu */
  titik(px, py) { const b = this.canvas.getBoundingClientRect(); V2.set(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2); this.ray.setFromCamera(V2, this.cam); const h = this.ray.ray.intersectPlane(this.bidang, V); return h && [h.x, h.z] }
  set masuk(m) { if (this.sim) this.sim.masuk = m }
  /** angka untuk papan di layar: oleng tiap pemain, dan keadaan hewan sendiri */
  baca() {
    if (!this.sim?.b.length) return null
    const s = this.sim.b[this.sim.saya], [ax, az, k, tanda] = this.angin
    return { oleng: this.sim.b.map((b) => (b.mode === ABSEN ? 0 : Math.round(b.oleng * 100))), isi: s?.mode === ISI ? s.isi : 0, kd: s ? (s.mode === KUDA ? 1 : s.kd / 3) : 0, kuda: s?.mode === KUDA, hidup: !!s && s.mode !== ABSEN && s.mode !== JATUH, angin: tanda || k > 0.2 ? [ax, az, k > 0.2] : null, miring: this.miring && Math.hypot(...this.miring) > 1.2 ? this.miring : null, dentum: this.pusat.visible || this.gelombang.visible, runtuh: this.v.mode === 'akhir' && this.sim.jam > 23.5 && this.sim.jam < 27 }
  }

  // ---------- gambar ----------
  batasUbin() {
    const u = this.ubin.data, jam = (this.sim.jam ?? 0) + 0.6; let m = 0
    for (let i = 0; i < u.length; i += 3) if (u[i + 2] > jam) m = Math.max(m, Math.hypot(u[i] * 0.97, u[i + 1]))
    return Math.max(4.6, m + 1.1)
  }
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.5e6 : 3.4e6) / (w * h))) * this.hemat); this.r.setSize(w, h, false)
    const c = this.cam, tegak = w < h; this.tegak = tegak; c.aspect = w / h; c.fov = tegak ? 34 : 32; c.updateProjectionMatrix()
    // jarak dan geseran kamera untuk lantai berjari-jari 1: dipakai berbanding lurus dengan luas lantai yang tersisa
    const naik = tegak ? 1.02 : 0.88, atas = 1 - (2 * (tegak ? 128 : 74)) / h, bawah = -1 + (2 * (tegak ? 150 : 16)) / h
    let lo = 1.5, hi = 14, geser = 0
    const coba = (d) => { c.position.set(0, Math.sin(naik) * d, Math.cos(naik) * d + geser); c.lookAt(0, 0, geser); c.updateMatrixWorld(); let a = -9, b = 9, x = 0; for (let i = 0; i < 24; i++) for (const y of [0, 0.22]) { V.set(Math.cos((i / 24) * 2 * PI), y, Math.sin((i / 24) * 2 * PI)).project(c); a = Math.max(a, V.y); b = Math.min(b, V.y); x = Math.max(x, Math.abs(V.x)) } return { a, b, x } }
    c.near = 0.1; c.updateProjectionMatrix()
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2, q = coba(d); if (q.a - q.b > atas - bawah || q.x > 0.97) lo = d; else hi = d
      for (let j = 0; j < 3; j++) { const s = coba(hi), e = (s.a + s.b) / 2 - (atas + bawah) / 2, g0 = geser; geser += 0.05; const s2 = coba(hi), dd = (s2.a + s2.b) / 2 - (s.a + s.b) / 2; geser = g0 - (e / (dd || 1)) * 0.05 }
    }
    c.near = 1; c.updateProjectionMatrix(); this.k = [Math.sin(naik) * hi, Math.cos(naik) * hi + geser, geser]
    this.skalaTitik = this.r.domElement.height / (2 * Math.tan((c.fov * PI) / 360)); this.latar?.skala(this.skalaTitik)
    this.skalaLabel = ((tegak ? 25 : 29) * 2 * Math.tan((c.fov * PI) / 360)) / h // tinggi label dalam piksel layar
  }
  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const asli = (now - this.last) / 1000 || 0, dt = Math.min(0.1, asli); this.last = now
    if (document.visibilityState !== 'visible' || !this.v || !this.ubin) return
    this.jaga(asli); this.cicil(); this.t += dt; this.jamLatar.value = this.t; const sim = this.sim; sim.frame(dt)
    this.angin = Array.from(this.fis.angin()); this.lantai.rotation.y = -this.fis.sudut()
    this.latar.gerak(dt, this.angin); this.gambarArena(dt)
    this.gambarUbin(); sim.b.forEach((b, i) => this.orang[i] && this.gambarOrang(b, this.orang[i], dt, i === sim.saya))
    this.gambarBenda(dt); this.gambarEfek(dt)
    // kamera mendekat mengikuti lantai yang tersisa
    this.luas += (this.batasUbin() - this.luas) * damp(1.6, dt)
    // di akhir ronde kamera condong ke yang bertahan
    const j = !this.calm && this.v.phase === 'ronde' ? sim.b.find((b, i) => b.mode < JATUH && this.v.hasil?.juara.includes(this.v.players[i].id)) : null, q = damp(2.4, dt), F = this.fokus
    F[0] += ((j ? j.px * 0.7 : 0) - F[0]) * q; F[1] += ((j ? j.pz * 0.7 : 0) - F[1]) * q; F[2] += ((j ? 0.72 : 1) - F[2]) * q
    this.goyang = Math.max(0, this.goyang - dt * 2.6); const L = this.luas * F[2], g = this.calm ? 0 : this.goyang * this.goyang * 0.32, c = this.cam
    c.position.set(F[0] + Math.sin(this.t * 53) * g, this.k[0] * L + Math.sin(this.t * 67) * g, F[1] + this.k[1] * L); if (this.miring && !this.calm) { const [mx, mz] = this.miring, a = mz * 0.022, y = c.position.y, z = c.position.z - F[1]; c.position.y = y * Math.cos(a) - z * Math.sin(a); c.position.z = F[1] + z * Math.cos(a) + y * Math.sin(a); c.up.set(-mx * 0.05 - mz * 0.012, 1, 0) } // geladak miring: kamera ikut menempel ke kapal
    else c.up.set(0, 1, 0)
    c.lookAt(F[0] + Math.sin(this.t * 53) * g * 0.5, 0, F[1] + this.k[2] * L)
    this.r.render(this.scene, c)
  }
  /** performa nomor satu: kalau perangkat tidak sanggup, ketajaman turun bertahap, lalu bayangan diperbarui selang-seling */
  jaga(dt) {
    if (dt > 0.25 || dt <= 0) return
    this.lambat = dt > 1 / 45 ? this.lambat + dt : Math.max(0, this.lambat - dt * 1.5)
    if (this.hemat < 0.7) this.r.shadowMap.needsUpdate = (this.ganjil = !this.ganjil)
    if (this.lambat > 1.6 && this.hemat > 0.5) { this.hemat *= 0.82; this.lambat = -1; if (this.hemat < 0.7) this.r.shadowMap.autoUpdate = false; this.resize() }
  }
  gambarUbin() {
    const { mesh, lekat, bahaya, data: u, habis } = this.ubin, jam = this.sim.jam; let ubah = false, baru = 0
    for (let i = 0; i < habis.length; i++) {
      const s = jam - (u[i * 3 + 2] - GETAR); if (s < 0 || habis[i] === 2) continue
      ubah = true
      if (s < GETAR) { // bergetar dan memerah
        const q = s / GETAR, a = 0.035 + q * 0.05; M.makeTranslation(u[i * 3] + Math.sin(this.t * 61 + i) * a, -q * 0.07 + Math.sin(this.t * 47 + i * 2) * a * 0.5, u[i * 3 + 1] + Math.cos(this.t * 57 + i) * a)
        bahaya.array[i] = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * (9 + q * 12))) * (0.5 + q * 0.5)
      } else {
        if (!habis[i]) { habis[i] = 1; baru++; const p = this.diLantai(u[i * 3], -0.3, u[i * 3 + 1]); this.percik(...p, this.latar.T.serpih, 3, 2.4); if (baru < 5) this.asap(...p, 2, 0.34, 1.6) }
        const d = s - GETAR; if (d > 1.3) { habis[i] = 2; mesh.setMatrixAt(i, NOL); for (const l of lekat) for (const k of l.milik[i]) l.mesh.setMatrixAt(k, NOL); continue }
        M.compose(V.set(u[i * 3], -11 * d * d - 0.07, u[i * 3 + 1]), Q.setFromEuler(E.set(Math.sin(i) * d * 1.3, 0, Math.cos(i * 1.7) * d * 1.3)), S.setScalar(1))
      }
      mesh.setMatrixAt(i, M); for (const l of lekat) for (const k of l.milik[i]) l.mesh.setMatrixAt(k, M2.multiplyMatrices(M, l.di[k][1]))
    }
    if (baru && this.t - this.bunyiRuntuh > 0.22) { this.bunyiRuntuh = this.t; this.cb.sfx?.('runtuh', 0.6) }
    if (ubah) { mesh.instanceMatrix.needsUpdate = bahaya.needsUpdate = true; for (const l of lekat) l.mesh.instanceMatrix.needsUpdate = true }
  }
  diLantai(x, y, z) { const [a, b] = this.keDunia(x, z); return [a, y, b] }

  gambarOrang(b, o, dt, saya) {
    const ada = b.mode !== ABSEN, h = o.h; o.root.visible = ada
    if (o.mode !== b.mode) {
      if (b.mode === ABSEN && o.mode === JATUH) { this.percik(b.px, -11, b.pz, this.latar.T.percik, 16, 10); this.asap(b.px, -11, b.pz, 9, 0.9, 5, this.latar.T.percik); this.riakkan(b.px, b.pz, this.latar.T.percik, 3.5, -11.8); this.cb.sfx?.('cebur', saya ? 1 : 0.6) }
      if (b.mode === KUDA) this.cb.sfx?.('kuda', saya ? 1 : 0.4); if (b.mode === ISI && saya) this.cb.sfx?.('isi')
      o.mode = b.mode; o.sejak = this.t
    }
    if (!ada) return
    o.root.position.set(b.px, b.py, b.pz); o.root.scale.setScalar(b.skala)
    const ke = Math.atan2(b.hx, b.hz); o.putar = o.putar === null ? ke : o.putar + (sudutDekat(o.putar, ke) - o.putar) * damp(22, dt)
    const v = Math.hypot(b.vx, b.vz), lari = b.mode <= LESAT ? clamp(v / 5, 0, 1.3) : 0, jatuh = b.mode === JATUH
    o.langkah += dt * (5 + v * 2.6); o.remas = Math.max(0, o.remas - dt * 4)
    const t = this.t, tubuh = h.tubuh, f = o.langkah, olah = Math.sin(o.remas * PI * 2) * o.remas * 0.22
    let sy = 1 + olah, sz = 1 - olah, rx = 0, rz = 0, ry = 0, y = Math.abs(Math.sin(f)) * 0.07 * lari, mz = 0
    if (b.mode === ISI) { const q = b.isi; rx = 0.2 + q * 0.16; mz = -0.2 * q; sz *= 1 - q * 0.14; sy *= 1 - q * 0.05; rz = Math.sin(t * 46) * 0.035 * q; y *= 0.5 } // kepala merunduk, ancang-ancang
    else if (b.mode === LESAT) { rx = 0.34; sz *= 1.2; sy *= 0.9; y = 0.05 }
    else if (b.mode === KUDA) { sy *= 0.84; sz *= 1.05; rx = -0.06 }
    else if (b.mode === LIMBUNG) { rx = -0.3; rz = Math.sin(t * 19) * 0.24; ry = Math.sin(t * 13) * 0.35; y = 0.1 }
    else if (b.mode === LELAH) { rx = 0.16; rz = Math.sin(t * 7) * 0.16; sy *= 0.94 }
    else if (jatuh) { o.jatuh += dt; rx = -o.jatuh * 5.5; rz = o.jatuh * 2.4 }
    else if (!lari) sy *= 1 + Math.sin(t * 3.2 + o.id) * 0.018
    const girang = this.v.phase === 'ronde' && b.mode === 0 && !lari && this.v.hasil?.juara.includes(o.id)
    if (girang) { const l = Math.abs(Math.sin(t * 6.5 + o.id)); y = l * 0.55; sy *= 0.92 + l * 0.14; sz *= 1.05 - l * 0.08; rz = Math.sin(t * 6.5 + o.id) * 0.14; if (Math.random() < dt * 14) this.percik(b.px, 2.2, b.pz, WARNA[(Math.random() * 8) | 0], 2, 3.4) }
    o.kedip -= dt; if (o.kedip < -0.12) o.kedip = 1.4 + Math.random() * 3.4
    h.ekspresi(jatuh ? 'takut' : b.mode === LIMBUNG ? 'pusing' : b.mode === LELAH ? 'lelah' : girang ? 'senang' : o.kedip < 0 ? 'kedip' : b.mode === ISI || b.mode === LESAT || b.mode === KUDA ? 'garang' : 'biasa')
    o.jejak.visible = b.mode === LESAT; if (o.jejak.visible) o.jejak.scale.set(1, 1, Math.min(1, (t - o.sejak) * 9))
    if (!jatuh) o.jatuh = 0
    o.arah.rotation.y = o.putar + ry
    tubuh.position.set(0, y + (jatuh ? 0.6 : 0), mz); tubuh.rotation.set(rx, 0, rz); tubuh.scale.set(b.mode === KUDA ? 1.1 : 1, sy, sz); if (jatuh) tubuh.position.y -= 0.6
    h.kaki.forEach((k, i) => { const a = f + i * PI, g = jatuh ? 1 : lari; k.position.set(0, Math.max(0, Math.cos(a)) * 0.13 * g + (b.mode === LIMBUNG ? 0.08 : 0), Math.sin(a) * 0.2 * g); k.scale.set(b.mode === KUDA ? 1.25 : 1, 1, 1); if (girang) k.position.y += y * 0.9; k.rotation.copy(tubuh.rotation); if (!jatuh) k.rotation.set(0, 0, 0) })
    h.tinju.visible = b.tinju > 0; if (b.tinju > 0) h.tinju.position.z = 1.12 + Math.sin(t * 9) * 0.04; h.lendir.visible = b.lengket > 0
    const q = clamp(b.oleng / 1.5, 0, 1); o.cincin.visible = !jatuh && b.y < 0.3; o.oleng.visible = o.cincin.visible && q > 0.02; o.oleng.geometry.setDrawRange(0, Math.round(q * 60) * 6); o.oleng.material.color.set(q < 0.35 ? '#ffe27a' : q < 0.7 ? '#ff9a3c' : '#ff3b2f')
    o.panah.visible = b.mode === ISI; if (o.panah.visible) { const p = 0.9 + b.isi * 3; o.panah.scale.set(0.8 + b.isi * 0.45, 1, p); o.panah.material.opacity = b.isi >= 1 ? 0.65 + Math.sin(t * 24) * 0.3 : 0.75 }
    o.tameng.visible = b.mode === KUDA; if (o.tameng.visible) { o.tameng.material.opacity = 0.34 + Math.sin(t * 20) * 0.1; o.tameng.scale.setScalar(Math.min(1, 0.6 + (t - o.sejak) * 5)) }
    o.bintang.visible = b.mode === LIMBUNG || b.mode === LELAH; o.bintang.rotation.y = t * 7
    o.label.visible = !jatuh; const l = this.skalaLabel * (saya ? 1.25 : 1); o.label.scale.set(l * o.label.userData.rasio / b.skala, l / b.skala, 1)
    if (b.mode === LESAT && Math.random() < dt * 40) this.asap(b.px - b.hx * 0.5, 0.12, b.pz - b.hz * 0.5, 1, 0.24, 0.9)
    else if (lari > 0.75 && b.mode === 0 && Math.random() < dt * 5) this.asap(b.px - b.hx * 0.4, 0.06, b.pz - b.hz * 0.4, 1, 0.13, 0.5)
  }

  gambarBenda(dt) {
    for (const m of this.benda.values()) { const u = Math.min(1, (this.t - m.userData.lahir) * 3), i = m.userData.isi; i.position.y = 0.78 + Math.sin(this.t * 2.6 + m.position.x) * 0.09; i.rotation.y = this.t * 1.7; m.userData.gelembung.position.y = i.position.y; m.scale.setScalar(u * (1 + Math.sin(u * PI) * 0.3)) }
    for (const m of this.pisang.values()) { const u = Math.min(1, (this.t - m.userData.lahir) * 4); m.scale.setScalar(1.25 * u); m.rotation.y = m.position.x * 3 }
    this.bantal = this.bantal.filter((b) => {
      b.u += dt / b.lama; if (b.u >= 1) { this.scene.remove(b.m, b.tanda); return false }
      b.m.position.set(...[0, 1, 2].map((k) => b.dari[k] + (b.ke[k] - b.dari[k]) * b.u)); b.m.position.y += Math.sin(b.u * PI) * 4; b.m.rotation.set(b.u * 9, b.u * 5, 0); b.tanda.scale.setScalar(1.25 - b.u * 0.25); return true
    })
    // batu: ditandai dulu, lalu jatuh tepat di tandanya
    const jalan = this.v.phase === 'main', d = jalan ? this.fis.batu() : [], ada = new Set(); let n = 0 // di luar ronde server tidak lagi mengabarkan batu yang mendarat
    for (let i = 0; i < d.length; i += 4) {
      const [no, x, z, sisa] = [d[i], d[i + 1], d[i + 2], d[i + 3]], r = this.tandaBatu[n++]; ada.add(no); if (!r) break
      let m = this.batu.get(no); if (!m) { m = this.model.batu(); this.scene.add(m); this.batu.set(no, m); this.cb.sfx?.('tanda', 0.7) }
      m.position.set(x, 0.6 + sisa * sisa * 20, z); m.rotation.set(this.t * 4, this.t * 3, 0)
      r.visible = true; r.position.set(x, 0.045, z); r.scale.setScalar(2.1 * (1 + Math.sin(this.t * 16) * 0.03)); r.children[0].scale.setScalar(clamp(1 - sisa / 1.6, 0.05, 1) * 1.1)
    }
    for (; n < this.tandaBatu.length; n++) this.tandaBatu[n].visible = false
    for (const [no, m] of this.batu) if (!ada.has(no) && !(jalan && no > this.sim.batuKe)) { this.scene.remove(m); this.batu.delete(no) }
    const [ax, az, k] = this.angin; this.garis.visible = k > 0.02
    if (this.garis.visible) { Q.setFromEuler(E.set(0, -Math.atan2(az, ax), 0)); this.tiupan.forEach((g, i) => { g[0] += ax * k * 24 * dt; g[2] += az * k * 24 * dt; if (g[0] > 13) g[0] -= 26; else if (g[0] < -13) g[0] += 26; if (g[2] > 11) g[2] -= 22; else if (g[2] < -11) g[2] += 22; this.garis.setMatrixAt(i, M.compose(V.set(g[0], g[1], g[2]), Q, S.set(1.9 * g[3] * k, 1, 1))) }); this.garis.instanceMatrix.needsUpdate = true }
    if (this.zona.visible) this.zona.children[0].material.opacity = (this.v.kuasa == null ? 0.16 : 0.34) + Math.sin(this.t * 4) * 0.05
  }
  gambarEfek(dt) {
    let n = 0; const P = this.serpih
    for (const b of this.butir) {
      if (b.umur >= b.lama) continue; b.umur += dt; if (b.umur >= b.lama) continue
      const u = b.umur / b.lama; let s
      if (b.asap) { const k = Math.exp(-4 * dt); b.vx *= k; b.vz *= k; s = b.besar * Math.sin(Math.min(1, u * 1.15 + 0.12) * PI * 0.94) } else { b.vy -= 15 * dt; s = b.besar * (1 - u * u) }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
      M.compose(V.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.putar + b.umur * (b.asap ? 1 : 9), b.putar * 2, b.umur * (b.asap ? 0.5 : 7))), S.setScalar(Math.max(0.001, s))); P.setMatrixAt(n, M); P.setColorAt(n++, C.setRGB(b.r, b.g, b.b))
    }
    P.count = n; P.visible = n > 0; if (n) P.instanceMatrix.needsUpdate = P.instanceColor.needsUpdate = true
    for (const m of this.kilat) { if (!m.visible) continue; const u = (m.userData.u += dt * 6.5); if (u >= 1) { m.visible = false; continue } m.quaternion.copy(this.cam.quaternion); m.rotateZ(m.userData.putar); m.scale.setScalar(m.userData.besar * (u < 0.35 ? 0.45 + u * 1.9 : (1 - u) * 1.7)) }
    for (const m of this.riak) { if (!m.visible) continue; const u = (m.userData.u += dt * 2.5); if (u >= 1) { m.visible = false; continue } m.scale.setScalar(0.25 + m.userData.besar * (1 - (1 - u) ** 3)); m.material.opacity = (1 - u) * 0.85 }
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    for (const o of this.orang) o.buang(); for (const a of this.bahanItem.values()) a.forEach((m) => m.dispose())
    this.ubin?.buang(); for (const l of this.simpanan.values()) l.buang(); this.bahan.buang(); this.contoh?.traverse((m) => { m.geometry?.dispose(); if (m.material !== this.bahan.hias) m.material?.dispose() }); this.model.buang()
    for (const m of [this.serpih, this.garis, this.kilat[0], this.zona, this.zona.children[0], this.ban, this.gelombang, this.pusat, ...this.riak, ...this.tandaBatu, ...this.tandaBatu.map((t) => t.children[0])]) { m.geometry.dispose(); m.material.dispose() }
    this.garis.dispose(); this.serpih.dispose(); this.ban.dispose(); for (const x of [this.geoJejak, this.matJejak, this.geoGelembung, this.geoSorot]) x.dispose(); this.geoTanda?.dispose(); this.matTanda?.dispose(); this.r.dispose(); this.r.forceContextLoss()
  }
}
export { TEMA }
