// Mesin Mancing Mania 3D (three.js): berjalan dan berlayar, melempar kail, adu tarik, tangkapan, dan pemain lain.
// Server menentukan ikan dan uang; letak sendiri dihitung di sini lalu dikirim. Adu tarik memakai `Tarung` di mancingTarung.js.
import * as THREE from 'three'
import { D, IKAN, TIER, Tarung, hoki, keDarat, keDermaga, peluang, ukuran, zonaDi } from './mancingTarung.js'
import { Alam, TEMA, ombak, pijakan } from './mancingLokasi.js'
import { PANJANG, WARNA, bahanBiasa, bahanJoran, bahanOrang, buangAlat, dekPerahu, geoBober, geoJoran, geoOrang, geoPerahu, jariPerahu, ujungJoran } from './mancingAlat.js'
import { bahanIkan, buangIkan, geoIkan, kepakIkan, lenturIkan, panjang } from './mancingIkan.js'
import { Rakit, ico, lempeng } from './serudukRupa.js'

const PI = Math.PI, damp = (r, dt) => 1 - Math.exp(-r * dt), jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), campur = (a, b, t) => a + (b - a) * t, halus = (x) => { x = jepit(x); return x * x * (3 - 2 * x) }
const beda = (a, b) => ((((b - a + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI // selisih sudut terdekat dari a ke b
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color(), NOL = new THREE.Matrix4().makeScale(0, 0, 0)
const BUTIR = 170, RIAK = 48, GEROMBOL = 7, RUAS = 14, MAKS = 8, TANGAN = [0.2, 1.09, 0.45]
/** bayangan ikan dari atas, panjang 2, menghadap +z */
const SILUET = [[0, 1], [0.2, 0.72], [0.28, 0.3], [0.2, -0.25], [0.07, -0.66], [0.3, -1], [0, -0.88], [-0.3, -1], [-0.07, -0.66], [-0.2, -0.25], [-0.28, 0.3], [-0.2, 0.72]]
const datar = (q) => { const g = new THREE.ShapeGeometry(new THREE.Shape(q.map(([x, z]) => new THREE.Vector2(x, -z)))); return g.rotateX(-PI / 2) }

class Orang {
  constructor(e, no, id) {
    this.e = e; this.no = no; this.id = id; this.aku = false; this.g = new THREE.Group(); this.badan = new THREE.Mesh(new THREE.BufferGeometry(), bahanOrang(e.alam.kabut)); this.joran = new THREE.Mesh(geoJoran(0), bahanJoran(e.alam.kabut)); this.bober = new THREE.Mesh(geoBober(0), e.biasa); this.perahu = new THREE.Mesh(geoPerahu(0), e.biasa)
    for (const m of [this.badan, this.joran, this.bober, this.perahu]) m.frustumCulled = false
    this.g.add(this.badan, this.joran); this.akar = new THREE.Group(); this.akar.add(this.g, this.bober, this.perahu); e.scene.add(this.akar); this.akar.visible = false
    Object.assign(this, { x: 0, y: 0, z: 0, r: PI, tx: 0, tz: 0, tr: PI, laju: 0, lari: 0, rb: PI, kb: 0, naik: false, f: 'diam', tf: 0, um: [0, 0], bx: 0, by: 0, bz: 0, jp: -0.3, jz: 0, fase: no * 1.7, teg: 0, sudut: 0, maju: 0, arah: 0, dekat: 0, topi: -1, pakai: [-1, -1, -1], ujung: new THREE.Vector3(), ikanP: new THREE.Vector3(), hop: null, skalaP: 0, ubahF: 0, mx: 0, mz: 0 })
  }
  ganti(p) {
    if (p.topi !== this.topi) { this.topi = p.topi; this.badan.geometry.dispose(); this.badan.geometry = geoOrang(this.no, p.topi) }
    if (p.pakai[0] !== this.pakai[0]) this.joran.geometry = geoJoran(p.pakai[0])
    if (p.pakai[1] !== this.pakai[1]) this.bober.geometry = geoBober(p.pakai[1])
    if (p.pakai[2] !== this.pakai[2] && p.pakai[2] >= 0) this.perahu.geometry = geoPerahu(p.pakai[2])
    this.pakai = p.pakai
  }
  ke(f) { this.f = f; this.tf = 0; this.ubahF = this.e.t }
  lepasIkan() { if (this.ikan) { this.akar.remove(this.ikan); this.ikan.material.dispose(); this.ikan = null } }
  pasangIkan(no, kg) { this.lepasIkan(); const f = IKAN[no], m = (this.ikan = new THREE.Mesh(geoIkan(no), bahanIkan(this.e.jam, lenturIkan(no), kepakIkan(no)))); m.frustumCulled = false; this.L = panjang(f.tier, kg); m.scale.setScalar(this.L / 2); m.rotation.order = 'YXZ'; this.fi = f; this.kg = kg; this.akar.add(m); m.visible = false }
  buang() { this.lepasIkan(); this.e.scene.remove(this.akar); this.badan.geometry.dispose(); this.badan.material.dispose(); this.joran.material.dispose(); if (this.label) { this.e.scene.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose() } }
}

export class MancingEngine {
  constructor(canvas, cb) {
    this.canvas = canvas; this.cb = cb
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })); r.debug.checkShaderErrors = !!import.meta.env?.DEV || !!navigator.webdriver; r.toneMapping = THREE.NeutralToneMapping; r.info.autoReset = false
    this.pr = Math.min(devicePixelRatio || 1, 2); this.hemat = 1; this.lambat = 0; this.jam = { value: 0 }; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 1, 0.3, 420)
    this.alam = new Alam(this.jam, this.low); this.scene.add(this.alam.g); this.biasa = bahanBiasa(this.alam.kabut)
    this.orang = new Map(); this.v = null; this.me = null; this.aku = null; this.lok = -1; this.t = 0; this.last = 0; this.masuk = { x: 0, z: 0 }; this.gulung = false; this.miring = 0; this.ky = PI; this.kp = 0.4; this.kd = 7; this.tuju = new THREE.Vector3(0, 1, 0); this.goyang = 0; this.lompat = -1; this.kirimT = 0; this.lalu = [0, 0, 0, 0]; this.antre = []; this.foto = new Map(); this.ray = new THREE.Raycaster(); this.bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); this.hudT = 0; this.cekT = 0
    this.siapkanEfek(); this.resize()
  }
  siapkanEfek() {
    const T = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }), I = (g, m, n, u = 2) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.renderOrder = u; for (let i = 0; i < n; i++) q.setMatrixAt(i, NOL); this.scene.add(q); return q }
    this.butir = I(ico(1, 0), new THREE.MeshBasicMaterial(), BUTIR); this.butir.setColorAt(0, C.set('#fff')); this.butir.count = 0; this.bt = Array.from({ length: BUTIR }, () => ({ u: 1, l: 0 })); this.ib = 0
    this.riak = I(new THREE.RingGeometry(0.86, 1, 26).rotateX(-PI / 2), T({ blending: THREE.AdditiveBlending }), RIAK, 4); this.riak.setColorAt(0, C.set('#fff')); this.riak.count = 0; this.rk = Array.from({ length: RIAK }, () => ({ u: 1, l: 0 })); this.ir = 0
    this.bayangan = I(new THREE.CircleGeometry(0.42, 14).rotateX(-PI / 2), T({ color: '#0c1420', opacity: 0.3 }), MAKS, 4)
    this.gerombol = I(datar(SILUET), T({ color: '#04202e', opacity: 0.42 }), 3 * GEROMBOL + 1, 4)
    const seru = new Rakit({ derau: 0 }); seru.taruh([[lempeng([[-0.09, 0.2], [0.09, 0.2], [0.15, 0.78], [-0.15, 0.78]], 0.1), '#ffd23d', [0, 0, 0], [0, 0, 0], 1, { pijar: 1 }], [ico(0.11, 1), '#ffd23d', [0, 0.04, 0], [0, 0, 0], 1, { pijar: 1 }], [lempeng([[-0.14, 0.15], [0.14, 0.15], [0.21, 0.84], [-0.21, 0.84]], 0.06), '#3a1c10', [0, 0, -0.06], [0, 0, 0], 1, { pijar: 1 }], [ico(0.16, 1), '#3a1c10', [0, 0.04, -0.12], [0, 0, 0], 1, { pijar: 1 }]], 0, 0, 0, 0, 1, null, 0)
    this.seru = I(seru.jadi(), this.biasa, MAKS, 3)
    const ring = (a, b, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40).rotateX(-PI / 2), T({ toneMapped: false, ...o })); m.visible = false; m.renderOrder = 5; this.scene.add(m); return m }
    this.bidik = ring(0.72, 0.9, { color: '#fff', opacity: 0.95 }); this.bidik.add(new THREE.Mesh(new THREE.CircleGeometry(0.16, 14).rotateX(-PI / 2), this.bidik.material))
    // tali: pita tipis selebar tetap di layar, semua pemain satu gambar
    const n = MAKS * RUAS * 6, g = new THREE.BufferGeometry(); this.tali = { p: new Float32Array(n * 3), q: new Float32Array(n * 3), s: new Float32Array(n), n: 0 }; g.setAttribute('position', new THREE.BufferAttribute(this.tali.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('ke', new THREE.BufferAttribute(this.tali.q, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('sisi', new THREE.BufferAttribute(this.tali.s, 1).setUsage(THREE.DynamicDrawUsage))
    this.tali.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { layar: { value: new THREE.Vector3(1, 1, 1.6) } }, vertexShader: `attribute vec3 ke; attribute float sisi; uniform vec3 layar; void main() { vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.0), b = projectionMatrix * viewMatrix * vec4(ke, 1.0); vec2 d = (b.xy / b.w - a.xy / a.w) * layar.xy; d = length(d) > 0.0001 ? normalize(d) : vec2(1.0, 0.0); a.xy += vec2(-d.y, d.x) * sisi * layar.z / layar.xy * a.w; gl_Position = a; }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85); }' })); this.tali.m.frustumCulled = false; this.tali.m.renderOrder = 5; this.scene.add(this.tali.m)
  }
  async init(v, me) { this.v = v; this.me = me; await this.alam.siapkan(v.lok, 14); if (this.mati) return; this.pasangLokasi(v.lok); this.set(v, me) }
  /** semua bahan dikompilasi sebelum mulai: tidak ada yang tersendat di tengah permainan */
  async panaskan() {
    const g = new THREE.Group(), o = this.orang.values().next().value, lama = [this.bidik, this.riak, this.butir].map((m) => [m, m.visible, m.count]); for (const [m] of lama) { m.visible = true; if (m.count != null) m.count = 1 }
    const ikan = new THREE.Mesh(geoIkan(0), bahanIkan(this.jam)); ikan.position.set(0, -60, 0); g.add(ikan); this.scene.add(g); if (!o) g.add(new THREE.Mesh(geoJoran(0), bahanJoran(this.alam.kabut)), new THREE.Mesh(geoOrang(0, 0), bahanOrang(this.alam.kabut)))
    const label = this.buatLabel('.', '#fff'); this.scene.add(label)
    await this.r.compileAsync(this.scene, this.cam); if (this.mati) return
    this.r.render(this.scene, this.cam); for (const [m, a, b] of lama) { m.visible = a; if (b != null) m.count = b } this.scene.remove(g, label); label.material.map.dispose(); label.material.dispose()
    for (const k of ['i0', 'a0-0', 'a1-0', 't0']) this.potretkan(k) // juga bahan untuk gambar di toko dan buku ikan
    this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, c = this.cam; this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.5e6 : 3.2e6) / (w * h))) * this.hemat); this.r.setSize(w, h, false)
    this.tegak = w < h; c.aspect = w / h; c.fov = this.tegak ? 62 : 48; c.updateProjectionMatrix(); this.alam.ukurTitik(this.r.domElement.height / (2 * Math.tan((c.fov * PI) / 360))); this.tali.m.material.uniforms.layar.value.set(this.r.domElement.width / 2, this.r.domElement.height / 2, 0.85 * this.r.getPixelRatio())
  }

  // ---------- keadaan dari server ----------
  pasangLokasi(lok) { this.lok = lok; this.l = D.lokasi[lok]; this.lDek = { ...this.l, dermaga: lok === 1 ? this.l.dermaga.slice(0, 1) : this.l.dermaga }; this.alam.pasang(lok); for (const o of this.orang.values()) { o.ke('diam'); o.lepasIkan(); o.ada = false } this.riak.count = 0; for (const q of this.rk) q.u = 1 }
  async pindah(lok, v, me) {
    this.sedangPindah = lok; this.cb.pindah?.(lok); await this.alam.siapkan(lok, 7); if (this.mati || this.sedangPindah !== lok) return
    this.pasangLokasi(lok); this.sedangPindah = null; this.set(this.v ?? v, me); this.cb.pindah?.(null)
  }
  set(v, me) {
    this.v = v; this.me = me
    if (v.lok !== this.lok) { if (this.sedangPindah !== v.lok) this.pindah(v.lok, v, me); return }
    v.players.forEach((p, i) => {
      let o = this.orang.get(p.id); if (!o) this.orang.set(p.id, (o = new Orang(this, i, p.id)))
      o.aku = p.id === me; if (o.aku) this.aku = o; const ada = p.lok === this.lok && (p.on || p.bot); o.ganti(p); o.hidup = p.on || p.bot
      if (!o.aku && !o.label) { o.label = this.buatLabel(this.cb.nama(p.id), WARNA[i % 8]); this.scene.add(o.label) }
      if (!ada) { o.ada = false; o.akar.visible = false; if (o.label) o.label.visible = false; return }
      const baru = !o.ada; o.ada = true; o.akar.visible = true
      if (baru) { Object.assign(o, { x: p.x, z: p.z, tx: p.x, tz: p.z, r: p.r, tr: p.r, rb: p.r, naik: p.naik, skalaP: p.naik ? 1 : 0, laju: 0, hop: null }); o.y = p.naik ? 0 : pijakan(this.lok, p.x, p.z); o.ke('diam'); if (o.aku) this.ky = p.r; if (p.st > 0 && p.um) { o.um = p.um; o.ke(p.st === 3 ? 'tarung' : 'tunggu'); if (p.st === 3) { if (o.aku) this.cb.kirim({ a: 'b' }); else { o.pasangIkan(p.ik, IKAN[p.ik].min); this.mulaiTarung(o) } } } }
      else if (p.naik !== o.naik) { o.hop = { x: o.x, y: o.y, z: o.z, t: 0 }; o.naik = p.naik; o.x = o.tx = p.x; o.z = o.tz = p.z; o.laju = 0; if (p.naik) { o.rb = o.r; o.skalaP = 0; this.cipratan(p.x, p.z, 10, 1.2) } if (o.aku) this.cb.sfx('lompat') }
      else if (!o.aku) { o.tx = p.x; o.tz = p.z; if (p.st === 0 && o.f !== 'diam' && o.f !== 'angkat' && o.f !== 'terbang' && this.t - o.ubahF > 2) { o.lepasIkan(); o.ke('diam') } }
      else if (p.st === 0 && ['tunggu', 'gigit', 'tarung', 'hasil'].includes(o.f) && this.t - o.ubahF > 2.5) { this.adu = null; o.lepasIkan(); o.ke('diam') }
    })
    for (const [id, o] of this.orang) if (!v.players.some((p) => p.id === id)) { o.buang(); this.orang.delete(id) }
    const s = v.saya; if (s && s.lompat !== this.lompat) { this.lompat = s.lompat; const o = this.aku; if (o && !o.hop) { o.x = s.x; o.z = s.z; if (o.f !== 'diam' && o.f !== 'angkat') { this.adu = null; o.lepasIkan(); o.ke('diam') } } this.kirimT = 0; this.lalu = [0, 0, 0, -1] }
  }
  kejadian(e) {
    const o = this.orang.get(e.id)
    if (e.k === 'p') { for (const [id, x, z, r, l] of e.a) { const q = this.orang.get(id); if (q && !q.aku && q.ada) { q.tx = x; q.tz = z; q.tr = r; q.lari = l } } return }
    if (e.k === 'bayang') { this.cipratan(e.x, e.z, 26, 3); this.cb.sfx('monster'); return }
    if (!o?.ada) return
    const aku = o.aku, jauh = aku ? 1 : jepit(1 - Math.hypot(o.x - (this.aku?.x ?? 0), o.z - (this.aku?.z ?? 0)) / 45) * 0.5
    if (e.k === 'lempar') { o.um = [e.x, e.z]; o.lama = e.ms / 1000; o.lepasIkan(); o.ke('terbang'); o.asal = o.ujung.clone(); this.cb.sfx('lempar', jauh) }
    else if (e.k === 'sentuh') { o.celup = 0.45; this.riakkan(o.um[0], o.um[1], 0.9, 0.8); this.cb.sfx('sentuh', jauh); if (aku) this.cb.getar(12) }
    else if (e.k === 'gigit') { o.pasangIkan(e.f, e.kg); o.ke('gigit'); o.jendela = e.ms / 1000; this.cipratan(o.um[0], o.um[1], 9, 0.9); this.riakkan(o.um[0], o.um[1], 1.6, 0.7); this.cb.sfx('gigit', jauh); if (aku) this.cb.getar([40, 40, 60]) }
    else if (e.k === 'tarik') { if (!aku) this.mulaiTarung(o); else if (o.f !== 'tarung') this.mulaiTarung(o, false) }
    else if (e.k === 'usai') { if (aku) { this.adu = null; this.cb.usai(e.h, o.telat); o.telat = false } o.lepasIkan(); o.ke('diam'); if (e.h === 'putus') this.cb.sfx('putus', jauh); else if (e.h !== 'batal') this.cb.sfx('gagal', jauh) }
    else if (e.k === 'dapat' && e.o === this.lok) { if (!o.ikan || o.fi.no !== e.f) o.pasangIkan(e.f, e.kg); if (o.ikan.visible) o.asal = o.ikan.position.clone(); else o.asal = new THREE.Vector3(o.um[0], 0, o.um[1]); this.adu = aku ? null : this.adu; o.ke('angkat'); this.cb.sfx('angkat', jauh); this.cipratan(o.asal.x, o.asal.z, Math.min(46, 12 + o.L * 5), 0.9 + o.L * 0.24) }
  }
  mulaiTarung(o, sempurna = false) {
    o.ke('tarung'); o.maju = 0.22; o.sudut = 0; o.arah = 0; o.teg = 0.4; o.jarak = Math.hypot(o.um[0] - o.bx, o.um[1] - o.bz); o.lon = 0; o.sisa = 1
    if (o.ikan) { o.ikan.visible = true; o.ikan.position.set(o.um[0], -0.4, o.um[1]) }
    if (o.aku) { const p = this.aku.pakai, j = D.joran[p[0]], b = o.naik && p[2] >= 0 ? D.perahu[p[2]] : null; this.adu = new Tarung({ tier: o.fi.tier, u: ukuran(o.fi, o.kg), kuat: j[4], gulung: j[5], stabil: b ? b[4] : 0, sempurna }); this.adu.sempurna = sempurna }
  }

  // ---------- perintah pemain ----------
  /** jari atau tetikus mulai menekan (px, py: letak penunjuk, kosong untuk tombol) */
  tekan(px, py) {
    const o = this.aku; if (!o?.ada || this.v.phase === 'over' || this.sedangPindah) return
    if (o.f === 'tarung') { this.gulung = true; return }
    if (o.f === 'gigit') return this.sentak()
    if (o.f === 'tunggu') { if (o.tf > 0.5) this.cb.kirim({ a: 't' }); return }
    if (o.f !== 'diam' || this.v.phase !== 'main' || o.hop) return
    o.ke('ayun'); o.daya = 0; this.arahkan(px, py); this.cb.sfx('ayun')
  }
  arahkan(px, py) { this.bidKam = px == null; const o = this.aku, q = px == null ? null : this.titik(px, py); this.bid = q && Math.hypot(q[0] - o.x, q[1] - o.z) > 1.5 ? Math.atan2(q[0] - o.x, q[1] - o.z) : this.ky }
  lepas() {
    this.gulung = false; const o = this.aku; if (o?.f !== 'ayun') return
    const q = this.sasaran(); o.ke('diam'); if (!q.sah) return this.cb.pesan('Arahkan ke air')
    o.ke('terbang'); o.um = [q.x, q.z]; o.lama = 9; o.asal = o.ujung.clone(); o.tr = o.r = Math.atan2(q.x - o.x, q.z - o.z); this.kirimLetak(true); this.cb.kirim({ a: 'l', x: +q.x.toFixed(2), z: +q.z.toFixed(2) })
  }
  urungkan() { const o = this.aku; if (o?.f === 'ayun') o.ke('diam'); this.gulung = false }
  batal() { const o = this.aku; if (o && ['tunggu', 'terbang'].includes(o.f) && !o.minta) { o.minta = 1; this.cb.kirim({ a: 'b' }) } }
  sentak() { const o = this.aku; if (o.tf > o.jendela) return; const s = o.tf < o.jendela * 0.45; this.cb.kirim({ a: 't' }); this.mulaiTarung(o, s); this.gulung = true; this.cb.sfx('sentak'); this.cb.getar(30); if (s) this.cb.pesan('Sempurna! Tenaga ikan berkurang', '#8dff9a') }
  daya(t) { const u = (t * 0.85) % 2; return u < 1 ? u : 2 - u }
  /** titik jatuh kail. Kalau tepat di darat atau dermaga, bergeser sedikit ke air di sampingnya (tetap di sisi yang sama selama mengayun) */
  sasaran() {
    const o = this.aku, j = D.joran[o.pakai[0]][6], r = 3.5 + (j - 3.5) * (o.daya ?? 0), s = o.sisi || 1; let x, z
    for (const a of [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72]) for (const k of a ? [s, -s] : [0]) { x = o.x + Math.sin(this.bid + a * k) * r; z = o.z + Math.cos(this.bid + a * k) * r; if (keDarat(this.l, x, z) > 0.6 && keDermaga(this.lDek, x, z) > 0.3) { if (a) o.sisi = k; return { x, z, sah: true } } }
    return { x: o.x + Math.sin(this.bid) * r, z: o.z + Math.cos(this.bid) * r, sah: false }
  }
  titik(px, py) { const b = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(V.set(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2, 0), this.cam); const q = this.ray.ray.intersectPlane(this.bidang, V2); return q ? [q.x, q.z] : null }
  /** ada air / pijakan cukup dekat untuk naik atau turun perahu? */
  cekPerahu() {
    const o = this.aku, l = this.l; if (!o?.ada || o.f !== 'diam' || o.pakai[2] < 0) return false
    for (let r = 0.8; r <= (o.naik ? 6.8 : 8.8); r += 0.8) for (let i = 0; i < 16; i++) { const a = i * 0.3927, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (o.naik ? keDarat(l, x, z) < -0.8 || keDermaga(l, x, z) < -0.5 : keDarat(l, x, z) > 2.1 && keDermaga(l, x, z) > 1.7) return true }
    return false
  }
  kirimLetak(paksa = false) {
    const o = this.aku, l = this.lalu, b = o.lari; if (!paksa && this.t < this.kirimT) return; if (Math.hypot(o.x - l[0], o.z - l[1]) < 0.02 && Math.abs(beda(o.r, l[2])) < 0.03 && b === l[3]) return
    this.kirimT = this.t + 0.125; this.lalu = [o.x, o.z, o.r, b]; this.cb.kirim({ a: 'g', x: +o.x.toFixed(2), z: +o.z.toFixed(2), r: +o.r.toFixed(2), l: b, o: this.lompat })
  }
  /** pindahkan (x, z) sejauh d ke arah a; kalau terhalang, menyusuri tepinya. Hasil: benar kalau bergerak */
  geser(o, a, d, boleh) { for (const s of [0, 0.45, -0.45, 0.9, -0.9, 1.3, -1.3]) { const k = d * Math.cos(s), x = o.x + Math.sin(a + s) * k, z = o.z + Math.cos(a + s) * k; if (boleh(x, z)) { o.x = x; o.z = z; return s === 0 ? 1 : Math.cos(s) } } return 0 }
  gerakSendiri(dt) {
    const o = this.aku, m = this.masuk, k = Math.min(1, Math.hypot(m.x, m.z)), l = this.l; let w = 0
    if (k > 0.1 && (o.f === 'tunggu' || o.f === 'terbang')) { this.jalanT = (this.jalanT ?? 0) + dt; if (this.jalanT > 0.35) this.batal() } else this.jalanT = 0
    const bisa = o.f === 'diam' && !o.hop && !this.sedangPindah && this.v.phase !== 'over', a = Math.atan2(-Math.cos(this.ky) * m.x + Math.sin(this.ky) * -m.z, Math.sin(this.ky) * m.x + Math.cos(this.ky) * -m.z)
    if (o.naik) {
      const P = D.perahu[Math.max(0, o.pakai[2])], maks = P[3], d = k > 0.1 && bisa ? beda(o.rb, a) : 0; w = k > 0.1 && bisa ? k : 0
      o.belok = campur(o.belok ?? 0, jepit(d, -1, 1), damp(5, dt)); o.rb += jepit(d, -1, 1) * (1.7 + 6 / (maks + 2)) * dt * (w ? 1 : 0); o.laju = campur(o.laju, w * maks * Math.max(0.3, Math.cos(d)), damp(w ? 1.5 : 1.1, dt))
      if (o.laju > 0.05) {
        // haluan tidak boleh masuk darat atau dermaga; kalau terlanjur di sana (habis berbelok), hanya boleh menjauh
        const R = jariPerahu(Math.max(0, o.pakai[2])), jr = Math.min(2, R * 0.5), hx = Math.sin(o.rb) * R * 0.85, hz = Math.cos(o.rb) * R * 0.85, ujung = (x, z) => Math.min(keDarat(l, x + hx, z + hz), keDermaga(this.lDek, x + hx, z + hz)), u0 = ujung(o.x, o.z)
        const g = this.geser(o, o.rb, o.laju * dt, (x, z) => { if (keDarat(l, x, z) <= jr || keDermaga(this.lDek, x, z) <= jr * 0.7 || Math.hypot(x, z) >= l.R) return false; const u = ujung(x, z); return u > 0.25 || u > u0 }); if (g < 1) o.laju *= 1 - (1 - g) * damp(6, dt) }
      for (const q of this.orang.values()) if (q !== o && q.ada && q.naik) { const dx = o.x - q.x, dz = o.z - q.z, j = Math.hypot(dx, dz), min = (jariPerahu(Math.max(0, o.pakai[2])) + jariPerahu(Math.max(0, q.pakai[2]))) * 0.62; if (j < min && j > 0.01) { const s = (min - j) * damp(5, dt), x = o.x + (dx / j) * s, z = o.z + (dz / j) * s; if (keDarat(l, x, z) > 1 && keDermaga(this.lDek, x, z) > 0.8) { o.x = x; o.z = z } } }
      if (w) o.r += beda(o.r, o.rb) * damp(8, dt); o.lari = o.laju > 0.4 ? 1 : 0
      if (w && !this.putarT) this.ky += Math.sin(beda(this.ky, o.rb)) * 0.55 * dt
    } else {
      w = bisa ? k : 0; o.laju = campur(o.laju, w * 4.4, damp(w ? 10 : 14, dt))
      if (w > 0.1) { o.r += beda(o.r, a) * damp(11, dt); const g = this.geser(o, a, o.laju * dt, (x, z) => (keDarat(l, x, z) < 0.1 || keDermaga(l, x, z) < -0.2) && Math.hypot(x, z) < l.R); if (!g) o.laju *= 0.5; if (!this.putarT) this.ky += Math.sin(beda(this.ky, a)) * 0.85 * dt * k
        for (const [x, z, r] of this.alam.halang) { const dx = o.x - x, dz = o.z - z, j = Math.hypot(dx, dz), R = r + 0.3; if (j < R && j > 0.01) { o.x = x + (dx / j) * R; o.z = z + (dz / j) * R } } }
      o.lari = o.laju > 0.6 ? 1 : 0
      if (o.lari) { this.langkahT = (this.langkahT ?? 0) + o.laju * dt; if (this.langkahT > 1.7) { this.langkahT = 0; this.cb.sfx(keDermaga(l, o.x, o.z) < 0 ? 'papan' : 'rumput', 0.7) } }
    }
    this.kirimLetak()
  }

  // ---------- gambar ----------
  gerakOrang(o, dt) {
    const t = this.t, l = this.l; o.tf += dt; const aku = o.aku
    if (aku) this.gerakSendiri(dt)
    else {
      const x = o.x, z = o.z, d = damp(o.naik ? 5 : 8, dt); o.x += (o.tx - x) * d; o.z += (o.tz - z) * d; const v = Math.hypot(o.x - x, o.z - z) / Math.max(dt, 0.001); o.laju = campur(o.laju, v, damp(8, dt)); o.r += beda(o.r, o.tr) * damp(9, dt); if (o.naik && o.lari) { const b = beda(o.rb, o.tr); o.belok = campur(o.belok ?? 0, jepit(b, -1, 1), damp(4, dt)); o.rb += b * damp(4, dt) } else o.belok = (o.belok ?? 0) * (1 - damp(4, dt))
    }
    // perahu dan tempat berdiri
    const [dy, dz] = o.naik ? dekPerahu(Math.max(0, o.pakai[2])) : [0, 0], parkir = aku && !o.naik && o.pakai[2] >= 0
    o.skalaP = campur(o.skalaP, o.naik || parkir ? 1 : 0, damp(6, dt)); o.perahu.visible = o.skalaP > 0.03
    let bx = o.x, bz = o.z, by
    if (o.perahu.visible) {
      const px = o.naik ? o.x : parkir ? l.tambat[0] : o.px, pz = o.naik ? o.z : parkir ? l.tambat[1] : o.pz, rb = o.naik ? o.rb : parkir ? PI * 0.75 : o.rb; o.px = px; o.pz = pz
      const h = (a, b) => ombak(this.lok, px + Math.sin(rb) * b + Math.cos(rb) * a, pz + Math.cos(rb) * b - Math.sin(rb) * a, this.jam.value), y = (h(0, 1.4) + h(0, -1.4)) / 2, lj = o.naik ? o.laju : 0, gg = o.f === 'tarung' ? o.teg * 0.07 : 0
      o.perahu.position.set(px, y + lj * 0.006 - (1 - o.skalaP) * 0.8, pz); o.perahu.rotation.set((h(0, -1.4) - h(0, 1.4)) / 2.8 - Math.min(0.16, lj * 0.012) + gg, rb, (h(1, 0) - h(-1, 0)) / 2 + Math.sin(t * 1.1 + o.no) * 0.02 - (o.belok ?? 0) * Math.min(0.22, lj * 0.035), 'YXZ'); o.perahu.scale.setScalar(o.skalaP)
      if (o.naik) { V.set(0, dy, dz).applyEuler(o.perahu.rotation); bx = px + V.x; by = o.perahu.position.y + V.y; bz = pz + V.z
        o.buih = (o.buih ?? 0) + lj * dt; if (lj > 1.2 && o.buih > 1.1) { o.buih = 0; const R = jariPerahu(Math.max(0, o.pakai[2])); this.riakkan(px - Math.sin(rb) * R * 0.8, pz - Math.cos(rb) * R * 0.8, 0.7 + lj * 0.16, 1.5, 0.55); if (lj > 4) for (const s of [-1, 1]) this.semprot(px + Math.sin(rb) * R * 0.5 + Math.cos(rb) * s * R * 0.35, 0.15, pz + Math.cos(rb) * R * 0.5 - Math.sin(rb) * s * R * 0.35, Math.cos(rb) * s * 1.6, 1.6, -Math.sin(rb) * s * 1.6, 0.09) } }
    }
    if (by == null) { const y = pijakan(this.lok, o.x, o.z); o.y += (y - o.y) * damp(16, dt); by = o.y } else o.y = by
    if (o.hop) { const u = (o.hop.t += dt / 0.55); if (u >= 1) o.hop = null; else { const s = halus(u); bx = campur(o.hop.x, bx, s); bz = campur(o.hop.z, bz, s); by = campur(o.hop.y, by, s) + Math.sin(u * PI) * 1.5 } }
    o.bx = bx; o.by = by; o.bz = bz
    // sikap badan, lengan, dan joran
    const s = o.badan.material.sendi, jalan = !o.naik && o.laju > 0.3 ? Math.min(1, o.laju / 3.6) : 0; o.fase += dt * o.laju * 2.5; const ay = Math.sin(o.fase) * 0.75 * jalan, napas = Math.sin(t * 2 + o.no) * 0.02
    let jp = -0.28 + ay * 0.06, jz = 0.12, kn = 0, kr = 1.25 + ay * 0.7, lean = jalan * 0.1, guling = 0, tek = 0.03, kepala = 0
    const memancing = o.f !== 'diam' && o.f !== 'angkat'; if (memancing && !o.hop) { const a = o.f === 'ayun' ? this.bid : Math.atan2(o.um[0] - bx, o.um[1] - bz); o.tr = a; o.r += beda(o.r, a) * damp(10, dt) }
    if (o.f === 'ayun') { o.daya = this.daya(o.tf); jp = -0.7 - o.daya * 0.5; kn = -0.55; kr = -0.35; lean = -0.1 }
    else if (o.f === 'terbang') { const u = jepit(o.tf / 0.22); jp = campur(-1.1, 1.15, halus(u)); kr = 0.1; lean = 0.16 * (1 - jepit(o.tf - 0.3)); tek = 0.5 * Math.sin(jepit(o.tf / 0.5) * PI) }
    else if (o.f === 'tunggu') { jp = 0.72 + napas; kr = 0.12; kn = 0.05; tek = 0.08 + (o.celup ?? 0) * 0.5 }
    else if (o.f === 'gigit' || o.f === 'hasil') { jp = 0.8; kr = 0.1; tek = 0.75 + Math.sin(t * 30) * 0.12 }
    else if (o.f === 'tarung') { const m = aku ? this.miring : -o.arah * 0.8; o.ml = campur(o.ml ?? 0, m, damp(8, dt)); jp = 0.42 - o.teg * 0.12 + Math.sin(t * 24) * 0.012 * o.teg; jz = -o.ml * 0.75; kr = 0.05 + Math.sin(t * 13) * (aku ? (this.gulung ? 0.16 : 0) : 0.12); kn = -0.05; lean = -0.1 - o.teg * 0.12; guling = -o.ml * 0.12; tek = 0.35 + Math.min(1.1, o.teg) * 1.15 }
    else if (o.f === 'angkat') { if (aku && o.L < 2.1) o.r += beda(o.r, this.ky + (this.gs ?? 0) + PI - 0.35) * damp(7, dt); const u = halus(o.tf / 0.4); kn = campur(0, -0.75, u); kr = campur(0, -0.75, u); jp = -0.5; jz = 0.5; lean = -0.06; kepala = -0.15 }
    const c = damp(o.f === 'terbang' ? 30 : 12, dt); o.jp = campur(o.jp, jp, c); o.jz = campur(o.jz, jz, c); o.kn = campur(o.kn ?? 0, kn, c); o.kr = campur(o.kr ?? 1, kr, c); o.lean = campur(o.lean ?? 0, lean, damp(9, dt)); o.gl = campur(o.gl ?? 0, guling, damp(9, dt))
    s[1].x = ay; s[2].x = -ay; s[3].set(o.kr, 0, 0, 0); s[4].set(o.kn, 0, 0, 0); s[5].x = kepala + napas
    o.g.position.set(bx, by + Math.abs(Math.cos(o.fase)) * 0.05 * jalan, bz); o.g.rotation.set(o.lean, o.r, o.gl, 'YXZ'); o.g.scale.y = 1 + napas * 0.25
    const lr = o.kn, cy = TANGAN[1] - 1.22; o.joran.position.set(TANGAN[0], 1.22 + cy * Math.cos(lr) - TANGAN[2] * Math.sin(lr), cy * Math.sin(lr) + TANGAN[2] * Math.cos(lr)); o.joran.rotation.set(o.jp, 0, o.jz, 'XYZ'); o.g.updateMatrixWorld(true)
    // lengkungan joran ke arah yang menariknya
    const tk = o.joran.material.tekuk; V.set(0, PANJANG, 0).applyMatrix4(o.joran.matrixWorld); const ke = o.f === 'tarung' && o.ikan ? V2.copy(o.ikan.position) : memancing && o.f !== 'ayun' ? V2.set(o.um[0], 0, o.um[1]) : V2.set(V.x, V.y - 3, V.z); ke.sub(V).applyQuaternion(o.joran.getWorldQuaternion(Q).invert()); ke.y = 0; const pj = ke.length() || 1; o.tek = campur(o.tek ?? 0, tek, damp(14, dt)); tk.set((ke.x / pj) * o.tek, 0, (ke.z / pj) * o.tek); ujungJoran(tk, o.ujung).applyMatrix4(o.joran.matrixWorld)
    o.celup = Math.max(0, (o.celup ?? 0) - dt)
    this.gerakKail(o, dt)
  }
  gerakKail(o, dt) {
    const b = o.bober.position, t = this.t, [ux, uz] = o.um, y = ombak(this.lok, ux, uz, this.jam.value); let sk = 1.5; o.bober.visible = true; o.bober.rotation.set(0, o.r + PI, 0); o.sag = 0.1
    if (o.f === 'terbang') { const u = jepit(o.tf / Math.min(o.lama, 0.45 + Math.hypot(ux - o.x, uz - o.z) * 0.028)); b.lerpVectors(o.asal, V.set(ux, y, uz), u); b.y += Math.sin(u * PI) * (1.5 + Math.hypot(ux - o.x, uz - o.z) * 0.13); o.bober.rotation.x = u * 9; sk = 1 + u * 0.5; o.sag = -0.05; if (u >= 1 && !o.minta) { o.ke('tunggu'); this.cipratan(ux, uz, 7, 0.7); this.riakkan(ux, uz, 1.5, 1); this.cb.sfx('cemplung', o.aku ? 1 : 0.3) } }
    else if (o.f === 'tunggu') { b.set(ux, y - 0.02 - Math.sin(Math.min(1, (o.celup ?? 0) / 0.45) * PI) * 0.32, uz); o.bober.rotation.z = Math.sin(t * 1.7 + ux) * 0.14; o.sag = 0.14; o.rt = (o.rt ?? 0) - dt; if (o.rt < 0) { o.rt = 2.4; this.riakkan(ux, uz, 0.8, 1.6, 0.4) } }
    else if (o.f === 'gigit') { b.set(ux + Math.sin(t * 21) * 0.12, y - 0.28 - Math.abs(Math.sin(t * 9)) * 0.3, uz + Math.cos(t * 17) * 0.12); o.sag = 0.03; o.rt = (o.rt ?? 0) - dt; if (o.rt < 0) { o.rt = 0.16; this.cipratan(ux, uz, 2, 0.6); this.riakkan(ux, uz, 1.3, 0.6, 0.8) } if (o.aku && o.tf > o.jendela && !o.telat) { o.telat = true; this.cb.kirim({ a: 'b' }) } }
    else if (o.f === 'tarung') this.gerakTarung(o, dt)
    else if (o.f === 'angkat') { o.bober.visible = false; this.gerakAngkat(o, dt) }
    else if (o.f !== 'hasil') { V.copy(o.ujung); V.y -= 0.75; if (!o.bg || o.bg.distanceTo(V) > 4) o.bg = V.clone(); o.bg.lerp(V, damp(9, dt)); b.copy(o.bg); b.x += Math.sin(t * 2.2 + o.no) * 0.05; sk = 0.72; o.sag = 0 }
    o.bober.scale.setScalar(sk); if (o.f !== 'diam') o.bg = null; if (o.f === 'diam') o.minta = 0
  }
  gerakTarung(o, dt) {
    const T = o.aku ? this.adu : null, m = o.ikan, f = o.fi; if (!m) return; let ronta
    if (T) {
      const h = this.v.phase === 'over' ? 'lepas' : T.langkah(dt, this.gulung, this.miring); o.teg = T.teg; o.maju = campur(o.maju, T.p, damp(6, dt)); o.arah = T.arah; ronta = T.ronta
      if (this.gulung) { this.klik = (this.klik ?? 0) - dt; if (this.klik < 0) { this.klik = 0.085; this.cb.sfx('gulung', 0.5 + T.teg * 0.5) } } if (T.teg > 0.9) { this.krik = (this.krik ?? 0) - dt; if (this.krik < 0) { this.krik = 0.34; this.cb.sfx('tegang'); this.cb.getar(18) } }
      if (h) { this.adu = null; this.gulung = false; o.ke('hasil'); o.bober.visible = false; this.cb.kirim(h === 'dapat' ? { a: 's', ok: true } : { a: 's', ok: false, h }); return }
    } else { o.sisa -= dt; if (o.sisa < 0) { o.sisa = 0.9 + Math.random() * 1.3; o.arah = o.arah ? 0 : Math.random() < 0.5 ? -1 : 1 } ronta = !!o.arah; o.teg = campur(o.teg, ronta ? 0.85 : 0.5, damp(3, dt)); o.maju = Math.min(0.8, o.maju + dt * (ronta ? -0.01 : 0.05)) }
    const r0 = o.jarak ?? 8, dekat = 1.5 + o.L * 0.45, s = jepit((o.maju - 0.22) / 0.78, -0.2, 1), r = Math.max(dekat, campur(r0, dekat, s)), dasar = Math.atan2(o.um[0] - o.bx, o.um[1] - o.bz); o.sudut = campur(o.sudut, o.arah * Math.min(0.6, 3.4 / r), damp(ronta ? 1.8 : 1, dt))
    const a = dasar + o.sudut + Math.sin(this.t * 1.9) * 0.03, x = o.bx + Math.sin(a) * r, z = o.bz + Math.cos(a) * r, lx = m.position.x, lz = m.position.z, y = ombak(this.lok, x, z, this.jam.value)
    if (o.lon > 0) { o.lon -= dt / 0.95; const u = 1 - o.lon; m.position.set(x, y - 0.1 + Math.sin(u * PI) * (0.7 + o.L * 0.42), z); m.rotation.x = -(0.5 - u) * 2; m.rotation.z = Math.sin(u * PI) * 0.7 * (o.arah || 1); if (o.lon <= 0) { this.cipratan(x, z, 12 + o.L * 4, 0.9 + o.L * 0.22); this.cb.sfx('cebur', o.aku ? 1 : 0.3) } }
    else { m.position.set(x, y - o.L * 0.1 - 0.05, z); m.rotation.x = campur(m.rotation.x, ronta ? 0.12 : -0.12, damp(5, dt)); m.rotation.z = campur(m.rotation.z, 0, damp(6, dt)); if (ronta && !o.rl && Math.random() < (f.tier === 0 ? 0.25 : 0.5)) { o.lon = 1; this.cipratan(x, z, 8 + o.L * 3, 0.9 + o.L * 0.2); this.cb.sfx('cebur', o.aku ? 0.8 : 0.25) } }
    o.rl = ronta; const gx = m.position.x - lx, gz = m.position.z - lz, hd = ronta && o.arah ? a + o.arah * 1.35 : a + PI * (T && this.gulung && T.p > 0.6 ? 1 : 0.06) ; m.rotation.y += beda(m.rotation.y, Math.hypot(gx, gz) > 0.3 ? Math.atan2(gx, gz) : hd) * damp(4, dt); m.material.kuat.value = ronta ? 2.6 : 1.3
    o.rt = (o.rt ?? 0) - dt; if (o.rt < 0 && !(o.lon > 0)) { o.rt = ronta ? 0.13 : 0.4; this.cipratan(x, z, ronta ? 2 : 1, 0.55 + o.L * 0.1); this.riakkan(x, z, 0.7 + o.L * 0.35, 0.9, 0.7) }
    V.set(0, 0, 0.95).applyEuler(m.rotation).multiplyScalar(o.L / 2).add(m.position); o.bober.position.copy(V); o.bober.position.y += 0.1; o.bober.visible = o.L < 3; o.sag = (1 - jepit(o.teg)) * 0.1
  }
  gerakAngkat(o) {
    const m = o.ikan, u = o.tf; if (!m) { o.ke('diam'); return } m.visible = true; m.material.kuat.value = 1.5
    if (o.L < 2.1) { const s = halus(u / 0.55), y = o.by + 2.02 + o.L * 0.1; V.set(o.bx + Math.sin(o.r) * 0.35, y, o.bz + Math.cos(o.r) * 0.35); m.position.lerpVectors(o.asal, V, s); m.position.y += Math.sin(Math.min(1, u / 0.55) * PI) * 1.6; m.rotation.set(Math.sin(this.t * 5) * 0.06, o.r + PI / 2 + Math.sin(u * 1.4) * 0.35, s < 1 ? (1 - s) * 5 : Math.sin(this.t * 9) * 0.08); const k = u > 2.25 ? jepit(1 - (u - 2.25) / 0.25) : 1; m.scale.setScalar(Math.max(0.001, (o.L / 2) * k)) }
    else { const T = 1.9, s = Math.min(1, u / T), a = Math.atan2(o.asal.x - o.bx, o.asal.z - o.bz), r = 2.6 + o.L * 0.62; V.set(o.bx + Math.sin(a) * r, 0, o.bz + Math.cos(a) * r); m.position.lerpVectors(o.asal, V, halus(s * 1.6)); m.position.y = -o.L * 0.2 + Math.sin(s * PI) * (1.6 + o.L * 0.62); m.rotation.set((s - 0.42) * 2.3, a + PI / 2 + 0.25, Math.sin(s * PI) * 0.5); if (s >= 1 && !o.cb) { o.cb = 1; this.cipratan(V.x, V.z, 46, 1 + o.L * 0.3); this.riakkan(V.x, V.z, o.L * 1.2, 1.6, 1); this.goyang = this.calm ? 0 : Math.min(0.5, o.L * 0.06); this.cb.sfx('byur', o.aku ? 1 : 0.4) } if (s >= 1) m.visible = false }
    if (u > 2.5) { o.cb = 0; o.lepasIkan(); o.ke('diam') }
  }
  // ---------- efek ----------
  semprot(x, y, z, vx, vy, vz, b = 0.1, w = '#ffffff', l = 0.7) { const q = this.bt[(this.ib = (this.ib + 1) % BUTIR)]; Object.assign(q, { x, y, z, vx, vy, vz, b, l, u: 0 }); C.set(w); q.w = [C.r, C.g, C.b] }
  cipratan(x, z, n, k = 1) { const w = TEMA[this.lok].air; for (let i = 0; i < n * (this.low ? 0.6 : 1); i++) { const a = Math.random() * 2 * PI, v = (0.6 + Math.random() * 1.5) * k; this.semprot(x + Math.cos(a) * 0.2 * k, 0.05, z + Math.sin(a) * 0.2 * k, Math.cos(a) * v, (2 + Math.random() * 2.6) * Math.sqrt(k), Math.sin(a) * v, (0.05 + Math.random() * 0.07) * (0.7 + k * 0.5), Math.random() < 0.6 ? w.buih : w.dangkal, 0.55 + Math.sqrt(k) * 0.35) } }
  riakkan(x, z, r = 1, l = 1, k = 0.8) { Object.assign(this.rk[(this.ir = (this.ir + 1) % RIAK)], { x, z, r, l, k, u: 0 }) }
  gambarEfek(dt) {
    let n = 0; for (const q of this.bt) { if (q.u >= 1) continue; q.u += dt / q.l; if (q.u >= 1) continue; q.vy -= 9.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < -0.15 && q.vy < 0) { q.u = 1; continue } const s = q.b * (1 - q.u * 0.5); this.butir.setMatrixAt(n, M.makeScale(s, s, s).setPosition(q.x, q.y, q.z)); this.butir.setColorAt(n++, C.setRGB(...q.w)) } this.butir.count = n; if (n) { this.butir.instanceMatrix.needsUpdate = true; this.butir.instanceColor.needsUpdate = true }
    n = 0; for (const q of this.rk) { if (q.u >= 1) continue; q.u += dt / q.l; if (q.u >= 1) continue; const s = q.r * (0.25 + 0.75 * (1 - (1 - q.u) ** 2)), k = q.k * (1 - q.u) * 0.55; this.riak.setMatrixAt(n, M.makeScale(s, 1, s).setPosition(q.x, ombak(this.lok, q.x, q.z, this.jam.value) + 0.07, q.z)); this.riak.setColorAt(n++, C.setRGB(k, k, k)) } this.riak.count = n; if (n) { this.riak.instanceMatrix.needsUpdate = true; this.riak.instanceColor.needsUpdate = true }
    // bayangan kaki, tanda gigitan, tali
    let i = 0, j = 0, v = 0; const T = this.tali; this.cam.getWorldQuaternion(Q2)
    for (const o of this.orang.values()) {
      if (!o.ada) continue; const y = o.naik ? o.by + 0.03 : pijakan(this.lok, o.bx, o.bz) + 0.03; this.bayangan.setMatrixAt(i++, M.makeScale(1, 1, 1).setPosition(o.bx, y, o.bz))
      if (o.f === 'gigit') { const s = (1 + Math.sin(this.t * 16) * 0.12) * (o.aku ? 1.15 : 0.8); this.seru.setMatrixAt(j++, M.compose(V.set(o.bx, o.by + 2.25, o.bz), Q2, S.setScalar(s))) }
      if (o.label) { const d = this.cam.position.distanceTo(o.g.position), a = o.label; a.visible = d < 60; a.position.set(o.bx, o.by + 2.45 + (o.f === 'gigit' ? 0.7 : 0), o.bz); const s = 0.03 * Math.max(6, d) * (this.tegak ? 1.25 : 1); a.scale.set(s * 4.6, s, 1) }
      if (o.f === 'angkat' || (o.f === 'hasil' && !o.ikan)) continue
      const A = o.ujung, B = V3.copy(o.f === 'hasil' && o.ikan ? o.ikan.position : o.bober.position); if (o.f !== 'tarung' && o.f !== 'hasil') B.y += o.f === 'diam' ? 0.24 : 0.42; const jr = A.distanceTo(B), g = o.sag * jr, titik = (u, k) => { k[0] = campur(A.x, B.x, u); k[1] = campur(A.y, B.y, u) - Math.sin(u * PI) * g; k[2] = campur(A.z, B.z, u); return k }, a = [0, 0, 0], b = [0, 0, 0], N = o.f === 'diam' ? 1 : RUAS
      for (let r = 0; r < N; r++) { titik(r / N, a); titik((r + 1) / N, b); for (const [p, q, s] of [[a, b, 1], [a, b, -1], [b, a, 1], [b, a, 1], [b, a, -1], [a, b, 1]]) { T.p.set(p, v * 3); T.q.set(q, v * 3); T.s[v++] = s } }
    }
    for (; i < MAKS; i++) this.bayangan.setMatrixAt(i, NOL); this.bayangan.instanceMatrix.needsUpdate = true; if (j || this.jSeru) { this.jSeru = j; for (let k = j; k < MAKS; k++) this.seru.setMatrixAt(k, NOL); this.seru.instanceMatrix.needsUpdate = true } this.seru.visible = j > 0
    const ga = T.m.geometry; ga.setDrawRange(0, v); for (const k of ['position', 'ke', 'sisi']) { const at = ga.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, v * at.itemSize); at.needsUpdate = true }
    // kawanan ikan dan bayangan raksasa di bawah permukaan
    let k = 0; const t = this.t; for (const [id, x, z] of this.v.kawanan.slice(0, 3)) { for (let q = 0; q < GEROMBOL; q++) { const a = t * (0.5 + (q % 3) * 0.14) * (id % 2 ? 1 : -1) + (q / GEROMBOL) * 2 * PI, r = 1.3 + (q % 4) * 0.55, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = 0.42 + (q % 3) * 0.1; this.gerombol.setMatrixAt(k++, M.compose(V.set(px, ombak(this.lok, px, pz, this.jam.value) + 0.09, pz), Q.setFromEuler(E.set(0, -a + (id % 2 ? 0 : PI), 0)), S.set(s, 1, s))) } if (Math.random() < dt * 1.1) { const a = Math.random() * 6.28, r = Math.random() * 2.4; this.cipratan(x + Math.cos(a) * r, z + Math.sin(a) * r, 3, 0.6); this.riakkan(x + Math.cos(a) * r, z + Math.sin(a) * r, 1.1, 1.1, 0.7) } }
    while (k < 3 * GEROMBOL) this.gerombol.setMatrixAt(k++, NOL)
    if (this.v.bayang) { const [x, z] = this.v.bayang, a = t * 0.32, px = x + Math.cos(a) * 3.2, pz = z + Math.sin(a) * 3.2, s = 4.2 + Math.sin(t * 0.8) * 0.2; this.gerombol.setMatrixAt(k, M.compose(V.set(px, ombak(this.lok, px, pz, this.jam.value) + 0.1, pz), Q.setFromEuler(E.set(0, -a, 0)), S.set(s, 1, s))); if (Math.random() < dt * 1.4) { const q = Math.random() * 6.28; this.riakkan(px + Math.cos(q) * 2, pz + Math.sin(q) * 2, 2.4, 1.8, 0.7) } } else this.gerombol.setMatrixAt(k, NOL)
    this.gerombol.instanceMatrix.needsUpdate = true
    // sasaran lemparan
    const o = this.aku; this.bidik.visible = o?.f === 'ayun'; if (this.bidik.visible) { const q = this.sasaran(); this.bidik.position.set(q.x, (q.sah ? ombak(this.lok, q.x, q.z, this.jam.value) : Math.max(0, pijakan(this.lok, q.x, q.z))) + 0.14, q.z); const s = 0.9 + Math.sin(t * 7) * 0.08; this.bidik.scale.set(s, 1, s); this.bidik.material.color.set(q.sah ? '#ffffff' : '#ff5a4a') }
  }
  buatLabel(teks, w) { const c = document.createElement('canvas'); c.width = 368; c.height = 80; const k = c.getContext('2d'); k.font = '700 44px system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineJoin = 'round'; let s = teks; while (k.measureText(s).width > 340 && s.length > 2) s = s.slice(0, -2) + '…'; k.lineWidth = 11; k.strokeStyle = 'rgba(16,14,30,.85)'; k.strokeText(s, 184, 42); k.fillStyle = '#' + C.set(w).lerp(new THREE.Color('#fff'), 0.45).getHexString(); k.fillText(s, 184, 42); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = 6; return m }
  kamera(dt) {
    const o = this.aku ?? [...this.orang.values()].find((q) => q.ada); if (!o) return; const c = this.cam; this.putarT = Math.max(0, (this.putarT ?? 0) - dt)
    const mancing = ['terbang', 'tunggu', 'gigit', 'tarung', 'hasil'].includes(o.f), P = o.naik ? jariPerahu(Math.max(0, o.pakai[2])) : 0; let jarak = (this.tegak ? 7.4 : 6.2) + P * 1.35, maju = 2.2, tinggi = 1.5 + P * 0.12, geser = 0; const pitch = this.kp + jepit(P - 2.2, 0, 3) * 0.06 // perahu berkabin: kamera lebih tinggi
    if (mancing) { const ux = o.f === 'tarung' && o.ikan ? o.ikan.position.x : o.um[0], uz = o.f === 'tarung' && o.ikan ? o.ikan.position.z : o.um[1], d = Math.hypot(ux - o.bx, uz - o.bz), a = Math.atan2(ux - o.bx, uz - o.bz); if (!this.putarT) this.ky += beda(this.ky, a - 0.16) * damp(o.f === 'tarung' ? 1.6 : 2, dt); maju = Math.min(d * 0.42, 9); jarak += Math.min(4.5, d * 0.16) + (o.f === 'tarung' ? o.L * 0.5 : 0); if (this.tegak) maju *= 0.8 }
    else if (o.f === 'ayun') { maju = 4; jarak += 1; if (this.masuk.x) { this.ky -= this.masuk.x * 1.1 * dt; if (!this.bidKam) this.bid -= this.masuk.x * 1.1 * dt } }
    else if (o.f === 'angkat') { jarak += o.L > 2.1 ? o.L * 0.9 : -1.2; maju = o.L > 2.1 ? 2 + o.L * 0.4 : 0.4; tinggi += o.L > 2.1 ? o.L * 0.25 : 0.25; geser = o.L > 2.1 ? 0.35 : 0.85 }
    if (o.f === 'ayun' && this.bidKam) this.bid = this.ky
    this.gs = campur(this.gs ?? 0, geser, damp(3, dt)); this.kd = campur(this.kd, jarak, damp(3, dt)); this.mj = campur(this.mj ?? 2, maju, damp(3, dt)); this.tg = campur(this.tg ?? 1.5, tinggi, damp(3, dt)); const a = this.ky, k = a + this.gs
    V.set(o.bx + Math.sin(a) * this.mj, o.by + this.tg - this.mj * 0.06, o.bz + Math.cos(a) * this.mj); if (this.tuju.distanceTo(V) > 25) this.tuju.copy(V); this.tuju.lerp(V, damp(o.naik ? 9 : 10, dt))
    const g = this.goyang; this.goyang = Math.max(0, g - dt * 0.7); const q = this.kd * Math.cos(pitch) + this.mj; c.position.set(this.tuju.x - Math.sin(k) * q + Math.sin(this.t * 47) * g * 0.3, this.tuju.y + this.kd * Math.sin(pitch) + 0.4 + Math.cos(this.t * 53) * g * 0.3, this.tuju.z - Math.cos(k) * q); const dasar = Math.max(0.6, pijakan(this.lok, c.position.x, c.position.z) + 0.7); if (c.position.y < dasar) c.position.y = dasar; c.lookAt(this.tuju); c.updateMatrixWorld()
    V.set(o.bx, o.by + 1, o.bz).applyMatrix4(c.matrixWorldInverse); this.alam.lihat.value.set(V.x / -V.z, V.y / -V.z, V.length())
    this.alam.langit.position.copy(c.position); this.alam.awan.rotation.y = this.jam.value * 0.004
  }
  /** kamera diputar pemain (radian); ia berhenti mengikuti sebentar */
  putar(dx, dy = 0) { this.ky -= dx; this.kp = jepit(this.kp + dy, 0.12, 1.05); this.putarT = 1.6 }
  /** yang ditampilkan di layar: dipanggil sekitar 30 kali per detik */
  baca() {
    const o = this.aku, T = this.adu; if (!o) return null; let sas = null
    if (o.f === 'ayun') { const q = this.sasaran(); if (q.sah) sas = [q.x, q.z] } else if (['terbang', 'tunggu'].includes(o.f)) sas = o.um
    const zona = sas ? zonaDi(this.l, sas[0], sas[1]) : null
    return { f: o.f, daya: o.daya ?? 0, sah: !!sas, zona, sas, kawanan: !!sas && this.v.kawanan.some((k) => Math.hypot(k[1] - sas[0], k[2] - sas[1]) < 4.8), bayang: !!sas && !!this.v.bayang && Math.hypot(this.v.bayang[0] - sas[0], this.v.bayang[1] - sas[1]) < 8, naik: o.naik, bisaPerahu: this.bisaP, sisa: o.f === 'gigit' ? jepit(1 - o.tf / o.jendela) : 0, adu: T && { p: jepit(T.p), teg: Math.min(1.08, T.teg), st: T.st, arah: T.arah, lawan: T.lawan, enak: T.enak, ronta: T.ronta, tier: o.fi.tier } }
  }
  /** peluang tiap tier untuk sasaran tertentu */
  peluang(h) { const o = this.aku; if (!o || !h?.sas) return null; const w = peluang(hoki({ joran: o.pakai[0], bober: o.pakai[1], perahu: o.pakai[2] }, this.lok, h.zona, o.naik) + (h.kawanan ? D.kawanan : 0), h.zona === 2 || h.bayang); if (h.bayang) { w[7] *= 25; w[6] *= 4; const s = w.reduce((a, b) => a + b); return w.map((x) => x / s) } return w }

  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t)); const mentah = (now - this.last) / 1000, dt = Math.min(0.05, Math.max(0.001, mentah)); this.last = now; if (document.hidden) return
    this.t += dt; this.jam.value += dt; if (!this.v || this.lok < 0) return
    for (const o of this.orang.values()) if (o.ada) this.gerakOrang(o, dt)
    if (this.t > this.cekT) { this.cekT = this.t + 0.25; this.bisaP = this.cekPerahu() }
    this.kamera(dt); this.gambarEfek(dt)
    if (this.antre.length && !(this.ganjil = !this.ganjil)) this.potretkan(this.antre.shift())
    this.r.info.reset(); this.r.render(this.scene, this.cam); this.hudT += dt; if (this.hudT > 0.03) { this.hudT = 0; this.cb.hud(this.baca()) }
    this.jaga(mentah)
  }
  jaga(dt) { if (dt > 0.25 || dt <= 0) return; this.lambat = dt > 1 / 45 ? this.lambat + dt : Math.max(0, this.lambat - dt * 1.5); if (this.lambat > 1.6 && this.hemat > 0.5) { this.hemat *= 0.82; this.lambat = -1; this.resize() } }

  // ---------- gambar kecil untuk toko, buku ikan, dan kartu tangkapan ----------
  /** kunci: 'i<no>' ikan, 'a<jenis>-<no>' alat, 't<no>' tutup kepala. Hasilnya lewat cb.foto(kunci, alamat) */
  minta(kunci) { if (this.foto.has(kunci)) return; if (!this.antre.includes(kunci)) this.antre.push(kunci) }
  potretkan(kunci) {
    if (this.foto.has(kunci) || this.mati) return; const N = 168
    if (!this.studio) { const s = new THREE.Scene(), l = new THREE.DirectionalLight('#fff2dc', 2.7); l.position.set(4, 8, 7); s.add(l, new THREE.HemisphereLight('#e4eeff', '#8a90b8', 1.7)); const k = { w: { value: new THREE.Color('#fff') }, j: { value: new THREE.Vector3(900, 999, 0) } }; this.studio = { s, c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60), rt: new THREE.WebGLRenderTarget(N, N, { samples: 4 }), px: new Uint8Array(N * N * 4), k, biasa: bahanBiasa(k), joran: bahanJoran(k), orang: bahanOrang(k), ikan: bahanIkan({ value: 0.6 }), lut: Uint8ClampedArray.from({ length: 256 }, (_, i) => { const x = i / 255; return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) }) }; this.studio.c.position.z = 20 }
    const u = this.studio, j = kunci[0], [a, b] = kunci.slice(1).split('-').map(Number), g = j === 'i' ? geoIkan(a) : j === 't' ? geoOrang(this.aku?.no ?? 0, a) : [geoJoran, geoBober, geoPerahu][a](b), m = new THREE.Mesh(g, j === 'i' ? u.ikan : j === 't' ? u.orang : a === 0 ? u.joran : u.biasa); g.computeBoundingBox()
    const grup = new THREE.Group(); grup.add(m); if (j === 'i') grup.rotation.set(0.24, 0.95, 0, 'XYZ'); else if (j === 't') { grup.rotation.set(0.1, 0.45, 0); u.orang.sendi[3].x = u.orang.sendi[4].x = 1.25 } else if (a === 0) { grup.rotation.set(0, 0.5, -0.72); u.joran.tekuk.set(0.25, 0, 0) } else grup.rotation.set(0.28, a === 1 ? 0.5 : 0.85, 0, 'XYZ')
    grup.updateMatrixWorld(true); const kt = new THREE.Box3().copy(g.boundingBox).applyMatrix4(m.matrixWorld); if (j === 't') kt.min.y = 1.24 - 0.05; const p = kt.getCenter(V), q = kt.getSize(V2), h = Math.max(q.x, q.y) * (j === 't' ? 0.56 : 0.53); Object.assign(u.c, { left: -h, right: h, top: h, bottom: -h }); u.c.position.set(p.x, p.y, 25); u.c.updateProjectionMatrix(); u.s.add(grup)
    const r = this.r, w = r.getClearColor(new THREE.Color()).getHex(), al = r.getClearAlpha(); r.setRenderTarget(u.rt); r.setClearColor(0, 0); r.clear(); r.render(u.s, u.c); r.readRenderTargetPixels(u.rt, 0, 0, N, N, u.px); r.setRenderTarget(null); r.setClearColor(w, al); u.s.remove(grup); if (j === 't') g.dispose()
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const k = cv.getContext('2d'), im = k.createImageData(N, N), d = im.data, s = u.px; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, o = ((N - 1 - y) * N + x) * 4, al = s[o + 3]; if (!al) continue; const f = 255 / al; d[i] = u.lut[Math.min(255, (s[o] * f) | 0)]; d[i + 1] = u.lut[Math.min(255, (s[o + 1] * f) | 0)]; d[i + 2] = u.lut[Math.min(255, (s[o + 2] * f) | 0)]; d[i + 3] = al }
    k.putImageData(im, 0, 0); this.foto.set(kunci, ''); cv.toBlob((bl) => { if (this.mati || !bl) return; const url = URL.createObjectURL(bl); this.foto.set(kunci, url); this.cb.foto?.(kunci, url) })
  }
  dispose() {
    this.mati = true; cancelAnimationFrame(this.raf); for (const o of this.orang.values()) o.buang(); this.alam.tutup(); for (const u of this.foto.values()) if (u) URL.revokeObjectURL(u)
    for (const m of [this.butir, this.riak, this.bayangan, this.gerombol, this.seru, this.bidik, this.bidik.children[0], this.tali.m]) { m.geometry.dispose(); m.material.dispose(); m.dispose?.() }
    if (this.studio) { const u = this.studio; for (const x of [u.rt, u.biasa, u.joran, u.orang, u.ikan]) x.dispose() } buangAlat(); buangIkan(); this.r.dispose(); this.r.forceContextLoss()
  }
}
export { TIER }
