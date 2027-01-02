// Mesin Tarkam (three.js): kamera siaran, bola, pemain, penonton, efek, tayangan ulang gol, dan radar. Letak semuanya dari `tarkamSim.js`.
import * as THREE from 'three'
import wasmUrl from '../assets/tarkam/tarkam.wasm?url'
import { ABSEN, GOL, JEDA, LEMPAR, MAIN, MATI, PEGANG, SELUNCUR, SIAP, TAMAT, TUNGGU, TarkamSim, muatFisika } from './tarkamSim.js'
import { Pemain } from './tarkamOrang.js'
import { Jaring, Penonton, TEMA, buatHujan, buatLapangan } from './tarkamLapangan.js'
import { cahayaTitik } from './serudukRupa.js'
import { KLUB, pemain, seragam } from './tarkamKlub.js'

const PI = Math.PI, SERPIH = 180, JEJAK = 16, REKAM = 170, ISI_REKAM = 10
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, halus = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), NOL = new THREE.Matrix4().makeScale(0, 0, 0)
// tanda pemain yang dipegang orang: kamu, kawan, lawan
export const TANDA = ['#ffe23d', '#4fe0ff', '#ff6a4d']
const B_PENALTI = 5, B_POJOK = 3

export class TarkamEngine {
  /** cb: sfx(nama, kuat), riuh(0..1), kirim(nomor, masukan), kabar(jenis, i, j), nama(id), getar(ms) */
  constructor(canvas, cb) {
    this.canvas = canvas; this.cb = cb
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }))
    r.debug.checkShaderErrors = !!import.meta.env?.DEV || !!navigator.webdriver; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05
    this.pr = Math.min(devicePixelRatio || 1, 2); this.hemat = 1; this.lambat = 0; this.jam = { value: 0 }; this.t = 0; this.last = 0
    const sc = (this.scene = new THREE.Scene()); this.cam = new THREE.PerspectiveCamera(30, 1, 0.5, 420); this.cam.position.set(0, 20, 34)
    this.sun = new THREE.DirectionalLight('#fff', 2); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1.2); sc.add(this.sun, this.hemi)
    const u = (w) => ({ value: w }); this.lampu = { arah: u(new THREE.Vector3(0, 1, 0)), matahari: u(new THREE.Color()), langit: u(new THREE.Color()), tanah: u(new THREE.Color()), tepi: u(new THREE.Color()) }
    this.penonton = new Penonton(this.low ? 220 : 460, this.jam); this.jaring = new Jaring(this.jam); sc.add(this.jaring.mesh)
    this.pagar = new THREE.Mesh(new THREE.BufferGeometry(), this.jaring.mat.clone()); this.pagar.material.uniforms.jam = this.jam; this.pagar.material.uniforms.w.value = new THREE.Color('#dfe6ff'); this.pagar.material.uniforms.pekat.value = 0.5; this.pagar.visible = false; this.pagar.frustumCulled = false; this.pagar.renderOrder = 3; sc.add(this.pagar)
    this.hujan = buatHujan(this.low ? 420 : 900, this.jam); this.hujan.visible = false; sc.add(this.hujan)
    this.siapkan()
    this.sisi = 1; this.dasar = [[1, 0], [0, 1]]; this.ramai = 0.1; this.lihat = new THREE.Vector3(); this.pos = new THREE.Vector3(0, 20, 34); this.fov = 30; this.goyang = 0; this.jarum = { x: 0, y: 0, b: 0 }; this.ulang = null; this.sapuan = -1; this.rekam = []; this.rekamT = 0; this.bolaPutar = new THREE.Quaternion(); this.faseLama = -1
    this.resize()
  }
  async init() {
    this.fis = await muatFisika(await (await fetch(wasmUrl)).arrayBuffer())
    this.sim = new TarkamSim(this.fis, { kirim: this.cb.kirim, efek: (...a) => this.efek(...a) })
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  /** semua bahan dikompilasi sebelum laga: shader yang muncul di tengah permainan membuat gambar tersendat */
  async panaskan() {
    const c = new THREE.Group(); c.add(cahayaTitik(this.jam, { value: new THREE.Vector2() }, [{ p: [0, -60, 0], w: '#000', b: 0.1 }], true)); this.scene.add(c)
    const semua = [this.hujan, this.pagar, this.isi, this.sapu, this.serpih, this.segitiga, this.cincin, this.jejak, this.bayangBola], d = semua.map((m) => m.visible); for (const m of semua) m.visible = true
    this.sapu.material.uniforms.t.value = 2; this.serpih.count = 1; this.serpih.setMatrixAt(0, NOL)
    await this.r.compileAsync(this.scene, this.cam); this.r.render(this.scene, this.cam); semua.forEach((m, i) => (m.visible = d[i])); this.scene.remove(c)
  }
  siapkan() {
    const sc = this.scene, tembus = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o })
    // bola: segi lima hitam dan segi enam putih dari bola bersisi 180
    { const g = new THREE.IcosahedronGeometry(0.14, 2), p = g.attributes.position, w = [], sudut = new THREE.IcosahedronGeometry(0.14, 0).attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i += 3) { let hitam = false; for (let j = 0; j < 3; j++) { P.fromBufferAttribute(p, i + j); for (let k = 0; k < sudut.count && !hitam; k++) hitam = P.distanceTo(v.fromBufferAttribute(sudut, k)) < 0.01 } C.set(hitam ? '#20222e' : '#ffffff'); for (let j = 0; j < 3; j++) w.push(C.r, C.g, C.b) } g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w), 3)); this.bola = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#3a3d48' })); this.bola.renderOrder = 2; sc.add(this.bola) }
    this.bayangBola = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-PI / 2), tembus({ color: '#06110a', opacity: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.bayangBola.renderOrder = 1; sc.add(this.bayangBola)
    // jejak bola cepat: pita yang selalu menghadap kamera
    { const g = new THREE.BufferGeometry(), a = new Float32Array(JEJAK * 2), ix = []; for (let i = 0; i < JEJAK; i++) { a[i * 2] = a[i * 2 + 1] = 1 - i / (JEJAK - 1); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) } this.posJejak = new THREE.BufferAttribute(new Float32Array(JEJAK * 6), 3); this.posJejak.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.posJejak); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setIndex(ix)
      this.jejak = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { kuat: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float a; varying float k; void main() { k = a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float kuat; varying float k; void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, k * k * 0.5 * kuat); }' })); this.jejak.frustumCulled = false; this.jejak.renderOrder = 4; sc.add(this.jejak); this.titikJejak = Array.from({ length: JEJAK }, () => new THREE.Vector3()) }
    // serpihan rumput, percikan air, dan kertas perayaan
    this.serpih = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ emissive: '#222' }), SERPIH); this.serpih.setColorAt(0, C.set('#fff')); this.serpih.count = 0; this.serpih.frustumCulled = false; this.butir = Array.from({ length: SERPIH }, () => ({ sisa: 0 })); this.ib = 0; sc.add(this.serpih)
    // tanda di atas kepala dan lingkaran di kaki pemain yang dipegang orang
    const kotak = (g, m) => { const q = new THREE.InstancedMesh(g, m, 8); q.setColorAt(0, C.set('#fff')); q.count = 0; q.frustumCulled = false; sc.add(q); return q }
    this.segitiga = kotak(new THREE.ShapeGeometry(new THREE.Shape([[-0.3, 0.22], [0.3, 0.22], [0, -0.24]].map((q) => new THREE.Vector2(...q)))), tembus({ depthTest: false })); this.segitiga.renderOrder = 6; this.cincin = kotak(new THREE.RingGeometry(0.46, 0.58, 28).rotateX(-PI / 2), tembus({ opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.cincin.renderOrder = 1
    // batang tenaga tendangan di atas kepala
    this.isi = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.17), new THREE.ShaderMaterial({ uniforms: { p: { value: 0 } }, transparent: true, depthTest: false, vertexShader: 'varying vec2 k; void main() { k = uv; vec4 q = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); q.xy += position.xy; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform float p; varying vec2 k; void main() { vec2 d = abs(k - 0.5) * vec2(1.3, 0.17); float tepi = step(0.625, d.x) + step(0.06, d.y); vec3 w = mix(vec3(0.35, 0.95, 0.4), vec3(1.0, 0.85, 0.2), smoothstep(0.3, 0.6, k.x)); w = mix(w, vec3(1.0, 0.25, 0.15), smoothstep(0.68, 0.85, k.x)); gl_FragColor = vec4(tepi > 0.0 || k.x > p ? vec3(0.05, 0.06, 0.1) : w, tepi > 0.0 ? 0.9 : k.x > p ? 0.62 : 1.0); }' })); this.isi.visible = false; this.isi.renderOrder = 8; this.isi.frustumCulled = false; sc.add(this.isi)
    // sapuan layar berwarna kedua klub: menutup perpindahan ke tayangan ulang dan sepak mula
    this.sapu = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: 2 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 k; void main() { k = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform float t; uniform vec3 a, b; varying vec2 k; void main() { float x = k.x + (k.y - 0.5) * 0.35; float d = x - mix(-0.4, 1.4, clamp(t * 2.6, 0.0, 1.0)), e = x - mix(-0.4, 1.4, clamp((t - 0.62) * 2.64, 0.0, 1.0)); if (d > 0.0 || e < 0.0) discard; vec3 w = d > -0.07 || e < 0.07 ? vec3(1.0) : fract(x * 3.0) > 0.5 ? a : b; gl_FragColor = vec4(w, 1.0);\n#include <colorspace_fragment>\n }' })); this.sapu.visible = false; this.sapu.renderOrder = 99; this.sapu.frustumCulled = false; sc.add(this.sapu)
    this.label = new Map()
  }

  // ---------- keadaan dari server ----------
  set(v, me, m = v.tonton) {
    this.v = v; const baru = this.sim.set(v, me, m); if (!v.laga[m]) { this.lapangan(v.lap, v.per, 1); this.kosong = true; return }
    this.kosong = false
    if (baru) this.laga(v, v.laga[m])
  }
  laga(v, l) {
    const s = this.sim, n = v.per * 2, ka = v.peserta[l.a].klub, kb = v.peserta[l.b].klub; this.klub = [ka, kb]; this.kaus = seragam(ka, kb)
    const sisi = s.saya >= 0 && s.tim[s.saya] === 1 ? -1 : 1; this.sisi = sisi
    this.lapangan(v.lap, v.per, sisi); const L = this.latar
    if (!this.pemain || this.pemain.maks < n) { if (this.pemain) { this.scene.remove(this.pemain.mesh, ...this.bayang); this.pemain.buang() } this.pemain = new Pemain(n, this.lampu); this.pemain.mesh.renderOrder = 2; this.scene.add(this.pemain.mesh); this.bayang = [] }
    for (const b of this.bayang) { this.scene.remove(b); b.material.dispose() }
    const A = this.lampu.arah.value, lain = new THREE.Vector3(-A.x, A.y, A.z * 0.6).normalize(); this.bayang = L.T.malam ? [this.pemain.bayangan(A, '#050818', 0.3, 1), this.pemain.bayangan(lain, '#050818', 0.22, 2)] : [this.pemain.bayangan(A, '#0c1a10', L.no === 3 ? 0.26 : 0.42, 1)]; this.scene.add(...this.bayang)
    this.orang = Array.from({ length: n }, (_, i) => { const t = i < v.per ? 0 : 1, k = this.klub[t], o = pemain(k, i % v.per, v.per); this.pemain.dandan(i, this.kaus[t], o.nomor, i % v.per === 0, k * 31 + (i % v.per) * 7 + 1); return o })
    this.penonton.isi(L.orang, this.kaus[sisi > 0 ? 0 : 1].baju, this.kaus[sisi > 0 ? 1 : 0].baju, s.u.hp)
    for (const u of ['a', 'b']) this.sapu.material.uniforms[u].value.set(this.kaus[u === 'a' ? 0 : 1].baju)
    for (const s2 of this.label.values()) { this.scene.remove(s2); s2.material.map.dispose(); s2.material.dispose() } this.label.clear(); for (const id of s.siapa) if (id !== s.siapa[s.saya]) this.buatLabel(id, s.tim[s.siapa.indexOf(id)])
    this.rekam = []; this.ulang = null; this.sapuan = -1; this.sapu.visible = false; this.faseLama = s.fase; this.cetak = null; this.ramai = 0.3; this.kamera(1, true); this.titikJejak.forEach((p) => p.set(s.bola.px, s.bola.py, s.bola.pz))
  }
  /** lapangan dirakit sejak layar pilih klub, jadi laga tidak tersendat saat dimulai */
  lapangan(lap, per, sisi) {
    const kunci = `${lap}:${per}`
    const u = this.fis.ukuran(per)
    if (this.latar?.kunci !== kunci) {
      if (this.latar) { this.scene.remove(this.latar.grup); if (this.latar.genangan) this.scene.remove(this.latar.genangan); this.latar.buang() }
      const L = (this.latar = buatLapangan(lap, u, this.low, this.jam, this.fis.kubangan())); L.kunci = kunci; this.scene.add(L.grup); if (L.genangan) this.scene.add(L.genangan); this.scene.background = L.jauh; this.jaring.ukur(u); L.grup.add(this.penonton.mesh)
      if (L.pagar) this.pagar.geometry = L.pagar; this.pagar.visible = !!L.pagar; this.hujan.visible = L.no === 3; const q = L.cahaya, p = this.penonton.u; p.arah.value.copy(q.arah); p.matahari.value.copy(q.matahari); p.langit.value.copy(q.langit); p.tanah.value.copy(q.tanah)
      L.skala(this.skalaTitik)
    }
    const L = this.latar, q = L.cahaya, a = L.arah; L.grup.rotation.y = this.pagar.rotation.y = sisi < 0 ? PI : 0
    this.lampu.arah.value.set(a.x * sisi, a.y, a.z * sisi); this.lampu.matahari.value.copy(q.matahari); this.lampu.langit.value.copy(q.langit); this.lampu.tanah.value.copy(q.tanah); this.lampu.tepi.value.set(L.T.tepi)
    this.sun.position.copy(this.lampu.arah.value).multiplyScalar(50); this.sun.color.copy(q.matahari); this.sun.intensity = PI; this.hemi.color.copy(q.langit); this.hemi.groundColor.copy(q.tanah); this.hemi.intensity = PI
  }
  buatLabel(id, tim) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = '700 32px "Baloo 2", "Nunito", system-ui, sans-serif', w = this.warnaOrang(tim); x.font = f; let t = this.cb.nama(id); while (x.measureText(t).width > 210 && t.length > 4) t = t.slice(0, -2) + '…'
    const lw = Math.ceil(x.measureText(t).width) + 30; c.width = lw; c.height = 48; x.font = f; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = 'rgba(12,16,30,.82)'; x.beginPath(); x.roundRect(2, 2, lw - 4, 44, 20); x.fill(); x.strokeStyle = w; x.lineWidth = 3; x.stroke(); x.fillStyle = '#fff'; x.fillText(t, lw / 2, 26)
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, sizeAttenuation: false })); s.userData.rasio = lw / 48; s.renderOrder = 7; s.visible = false; this.scene.add(s); this.label.set(id, s)
  }
  warnaOrang(tim) { const s = this.sim, kita = s.saya >= 0 ? s.tim[s.saya] : 0; return TANDA[tim === kita ? 1 : 2] }
  snap(e) { this.sim?.snap(e) }

  // ---------- masukan ----------
  /** stik menurut layar (x kanan, y bawah) menjadi arah di lapangan. Arah baru dipakai setelah stik dilepas supaya pemain tidak berbelok sendiri saat kamera berganti */
  stik(x, y, b) { this.jarum = { x, y, b } }
  terapkan(dt) {
    const j = this.jarum, d = this.mata.dasar; if (d !== this.dasar && (Math.hypot(j.x, j.y) < 0.15 || (this.tundaDasar = (this.tundaDasar ?? 0) + dt) > 0.8)) { this.dasar = d; this.tundaDasar = 0 }
    const [k, b] = this.dasar; this.sim.masuk = { x: clamp(k[0] * j.x + b[0] * j.y, -1, 1), z: clamp(k[1] * j.x + b[1] * j.y, -1, 1), b: this.ulang ? 0 : j.b }
  }

  // ---------- kejadian ----------
  efek(k, i, j, kuat) {
    const s = this.sim, b = s.bola, f = (n, q) => !this.ulang && this.cb.sfx?.(n, q), saya = s.saya >= 0 && s.k[s.saya]?.kend === i
    if (k === 'tendang') { if (j >= 20) return f('hantam', 0.35); f(j >= 10 ? 'hantam' : 'tendang', clamp(0.35 + kuat * 0.65, 0, 1)); if (saya) this.cb.getar?.(kuat > 0.6 ? 18 : 8); if (j === 2 && kuat > 0.4) this.tabur(b.px, 0.1, b.pz, 5, this.warnaTanah(), 2.4, 0.06); this.ramai = Math.max(this.ramai, j === 2 ? 0.45 : 0.12) }
    else if (k === 'pantul') { f('pantul', clamp(kuat, 0.1, 1)); if (this.latar.no === 3) this.tabur(b.px, 0.05, b.pz, 4 + kuat * 8, '#cfe0ee', 2 + kuat * 2, 0.035); else if (this.latar.no < 3 && kuat > 0.3) this.tabur(b.px, 0.05, b.pz, 4, this.warnaTanah(), 1.5, 0.05) }
    else if (k === 'tiang') { f('tiang', clamp(0.5 + kuat * 0.5, 0, 1)); f('uuh', 1); this.goyang = Math.max(this.goyang, 0.25); this.ramai = 0.8 }
    else if (k === 'jaring') { f('jaring', clamp(0.4 + kuat * 0.6, 0, 1)); this.jaring.kena(b.px, b.py, b.pz, kuat, this.t) }
    else if (k === 'hadang') f('hantam', clamp(kuat, 0.2, 1))
    else if (k === 'rebut') { f('hantam', 0.7); if (saya) this.cb.getar?.(14) }
    else if (k === 'seluncur') { f('seluncur', 1); const o = s.o[i]; if (o) this.tabur(o.px, 0.1, o.pz, 7, this.warnaTanah(), 2.2, 0.06) }
    else if (k === 'jatuh') { f('jatuh', 0.9); if (saya) this.cb.getar?.(40) }
    else if (k === 'tangkap') f('hantam', 0.6)
    else if (k === 'tepis') { f('hantam', 0.9); f('uuh', 0.8); this.ramai = 0.75 }
    else if (k === 'dinding') f('pagar', clamp(kuat, 0.15, 1))
    else if (k === 'luput') { if (j === 1) { f('uuh', 1); this.ramai = 0.75 } }
    else if (k === 'gol') {
      const kita = s.saya >= 0 ? s.tim[s.saya] === j : true; f('peluit2', 0.8); f('gol', 1); f(kita ? 'sorak' : 'tepuk', 1); if (kita) f('vuvuzela', 0.9); this.ramai = 1.3; this.goyang = 0.5; this.cb.getar?.(kita ? [60, 40, 90] : 50); this.cetak = { i, tim: j, bunuh: kuat > 0.5, t: this.t }
      const g = Math.sign(b.px) || 1, u = s.u; for (const z of [-1, 1]) this.kertas(g * (u.hp + 1), z * (u.gw + 1.6), this.kaus[j])
    } else if (k === 'adu') { f(j ? 'gol' : 'uuh', 1); f(j ? 'sorak' : 'huu', 0.9); this.ramai = 1.1 }
    else if (k === 'peluit') f(i === 3 ? 'peluit3' : i === 2 ? 'peluit2' : 'peluit1', 1)
    else if (k === 'kartu') { f('huu', 1); this.ramai = 0.6 }
    if (['gol', 'keluar', 'peluit', 'kartu', 'adu', 'tepis', 'tiang', 'luput'].includes(k)) this.cb.kabar?.(k, i, j, kuat)
  }
  warnaTanah() { const L = this.latar; return L.no === 3 ? '#6b4d30' : L.T.rumput[3] > 0.4 ? L.T.rumput[2] : L.T.rumput[1] }
  tabur(x, y, z, n, w, laju, besar) { if (this.calm) n *= 0.5; C.set(w); for (let i = 0; i < n; i++) { const b = this.butir[(this.ib = (this.ib + 1) % SERPIH)], a = Math.random() * 2 * PI, v = laju * (0.3 + Math.random() * 0.7); Object.assign(b, { x, y, z, vx: Math.cos(a) * v * 0.6, vy: v * (0.6 + Math.random() * 0.6), vz: Math.sin(a) * v * 0.6, sisa: 0.5 + Math.random() * 0.3, lama: 0.8, s: besar * (0.6 + Math.random() * 0.8), r: C.r, g: C.g, b: C.b, kertas: 0, f: Math.random() * 9 }) } }
  kertas(x, z, k) { const n = this.calm ? 14 : this.low ? 34 : 60; for (let i = 0; i < n; i++) { const b = this.butir[(this.ib = (this.ib + 1) % SERPIH)]; C.set([k.baju, k.dua, '#ffe23d', '#ffffff'][i % 4]); Object.assign(b, { x, y: 0.4, z, vx: (Math.random() - 0.5) * 5, vy: 7 + Math.random() * 6, vz: (Math.random() - 0.5) * 5, sisa: 3.4 + Math.random() * 1.6, lama: 1, s: 0.09 + Math.random() * 0.05, r: C.r, g: C.g, b: C.b, kertas: 1, f: Math.random() * 9 }) } }

  // ---------- rekaman untuk tayangan ulang ----------
  catat() {
    const s = this.sim, n = s.o.length, u = 4 + n * ISI_REKAM; let a = this.rekam.length >= REKAM ? this.rekam.shift() : null; if (!a || a.length !== u) a = new Float32Array(u)
    a[0] = this.t; a[1] = s.bola.px; a[2] = s.bola.py; a[3] = s.bola.pz
    for (let i = 0, p = 4; i < n; i++, p += ISI_REKAM) { const o = s.o[i]; a[p] = o.px; a[p + 1] = o.pz; a[p + 2] = o.vx; a[p + 3] = o.vz; a[p + 4] = o.h; a[p + 5] = o.mode; a[p + 6] = o.t; a[p + 7] = o.niat; a[p + 8] = o.nk; a[p + 9] = o.na }
    this.rekam.push(a)
  }
  /** keadaan pada waktu t dari rekaman; letak dan arah di antara dua catatan dihaluskan */
  putarUlang(t) {
    const r = this.rekam, U = this.ulang; while (U.k < r.length - 2 && r[U.k + 1][0] <= t) U.k++
    const a = r[U.k], b = r[U.k + 1], f = clamp((t - a[0]) / Math.max(1e-3, b[0] - a[0]), 0, 1), q = U.s
    q.bola.vx = (b[1] - a[1]) / Math.max(1e-3, b[0] - a[0]); q.bola.vz = (b[3] - a[3]) / Math.max(1e-3, b[0] - a[0]); q.bola.px = lerp(a[1], b[1], f); q.bola.py = lerp(a[2], b[2], f); q.bola.pz = lerp(a[3], b[3], f); q.bola.wx = q.bola.vz / 0.14; q.bola.wz = -q.bola.vx / 0.14; q.bola.wy = 0
    q.o.forEach((o, i) => { const p = 4 + i * ISI_REKAM; o.px = lerp(a[p], b[p], f); o.pz = lerp(a[p + 1], b[p + 1], f); o.vx = lerp(a[p + 2], b[p + 2], f); o.vz = lerp(a[p + 3], b[p + 3], f); let d = b[p + 4] - a[p + 4]; d = ((d + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; o.h = a[p + 4] + d * f; o.mode = a[p + 5]; o.t = a[p + 6] + (t - a[0]); o.niat = a[p + 7]; o.nk = a[p + 8]; o.na = a[p + 9] })
    return q
  }
  /** gol: rayakan, tayangkan ulang, lalu sapuan layar menutup pemain yang kembali ke tempatnya */
  urusSapuan(dt) {
    const s = this.sim, ft = s.ft
    if (s.fase === GOL && this.cetak) {
      const c = this.cetak
      if (!c.a && ft > 2.35 && ft < 4 && this.rekam.length > 40) { c.a = 1; this.mulaiSapu() }
      if (c.a === 1 && ft > 2.78) { c.a = 2; const akhir = c.t + 0.75, mulai = Math.max(this.rekam[0][0], akhir - 3.4); this.ulang = { t: mulai, akhir, k: 0, sudut: (s.skor[0] + s.skor[1]) % 3, g: Math.sign(s.bola.px) || 1, s: { o: s.o.map(() => ({})), bola: {}, pem: -1 } }; this.potong = true; this.bersihkanJejak = true }
      if (c.a === 2 && ft > 6.8) { c.a = 3; this.mulaiSapu() }
    } else if (s.fase === GOL && ft > 6.8 && this.sapuan < 0) this.mulaiSapu()
    if (s.fase === JEDA && ft > 4.12 && this.sapuan < 0) this.mulaiSapu()
    if (s.adu && s.fase === MAIN && ft > 101.8 && ft < 103 && this.sapuan < 0) this.mulaiSapu()
    if (s.fase !== this.faseLama) { if (s.fase === SIAP && [GOL, JEDA, MAIN].includes(this.faseLama) && (s.adu || s.mati === 0)) { this.potong = true; this.ulang = null; this.cetak = null; this.rekam = []; this.bersihkanJejak = true; if (this.sapuan < 0) { this.sapuan = 0.4; this.sapu.visible = true } } if (s.fase === TAMAT) { this.ulang = null; this.ramai = 1.2 } this.faseLama = s.fase }
    if (this.sapuan >= 0) { this.sapuan += dt / 0.95; this.sapu.material.uniforms.t.value = this.sapuan; if (this.sapuan >= 1) { this.sapuan = -1; this.sapu.visible = false } }
  }
  mulaiSapu() { this.sapuan = 0; this.sapu.visible = true }

  // ---------- kamera ----------
  /** letak kamera yang diinginkan: [titik pandang, letak, sudut pandang, kelembutan], beserta arah stik */
  mataKamera() {
    const s = this.sim, b = (this.ulang?.s ?? s).bola, u = s.u, tegak = this.aspek < 0.95, g = this.sisi, m = this.mata ?? (this.mata = { l: new THREE.Vector3(), p: new THREE.Vector3(), fov: 30, r: 4, dasar: this.dasar }), D = this.arahStik ?? (this.arahStik = new Map()), dasar = (k, f) => { if (!D.has(k)) D.set(k, f); m.dasar = D.get(k) }
    if (this.ulang) {
      const U = this.ulang, G = U.g; m.r = 7
      if (U.sudut === 0) { m.p.set(G * (u.hp + 5.5), 3.4, clamp(b.pz * 0.4, -3, 3) + 3.2); m.l.set(lerp(b.px, G * u.hp, 0.25), 0.9, b.pz); m.fov = tegak ? 62 : 44 }
      else if (U.sudut === 1) { m.p.set(G * (u.hp - u.kd * 0.9), 2.3, this.sisi * (u.hl + 1.2)); m.l.set(lerp(b.px, G * (u.hp - 2), 0.35), 1, b.pz * 0.8); m.fov = tegak ? 62 : 40 }
      else { m.p.set(b.px - G * 8.5, 4.6, b.pz * 0.9 + this.sisi * 2.5); m.l.set(G * u.hp, 0.9, b.pz * 0.3); m.fov = tegak ? 60 : 42 }
      return m
    }
    const pen = s.mati === B_PENALTI && (s.adu || [MATI, SIAP, TUNGGU].includes(s.fase) || (s.fase === MAIN && this.sejakPen < 1.3)) && s.fase !== TAMAT && s.fase !== GOL
    if (pen) { const G = s.adu ? 1 : Math.sign(s.mx) || 1; m.p.set(s.mx - G * (tegak ? 8.5 : 7.4), 3.3, -2.1); m.l.set(G * u.hp, tegak ? -1.2 : 0.9, clamp(b.pz, -u.gw, u.gw) * 0.25); m.fov = tegak ? 50 : 38; m.r = 5; dasar(`p${G}`, [[0, G], [-G, 0]]); return m }
    if (s.fase === TAMAT || (s.fase === GOL && this.cetak && !this.cetak.bunuh && s.ft > 0.75 && s.ft < 2.9)) {
      const menang = s.fase === TAMAT ? (s.skor[0] * 99 + s.aduGol[0] > s.skor[1] * 99 + s.aduGol[1] ? 0 : 1) : this.cetak.tim, i = s.fase === GOL && this.cetak.i >= 0 ? this.cetak.i : s.per * menang + s.per - 1, o = s.o[i]
      if (o && o.mode !== ABSEN) { const a = s.fase === TAMAT ? this.t * 0.22 : PI / 2 * g + 0.5, d = tegak ? 10 : 8; m.l.set(o.px, 1.75, o.pz); m.p.set(o.px + Math.cos(a) * d, s.fase === TAMAT ? 3.2 : 2.5, o.pz + Math.sin(a) * d); m.fov = tegak ? 46 : 32; m.r = 3.2; return m }
    }
    const pj = [9.9, 11, 13][s.per > 7 ? 2 : s.per > 5 ? 1 : 0], ax = clamp(b.vx * 0.42, -4, 4), fx = clamp(b.px + ax, -u.hp * 0.9, u.hp * 0.9), pojok = s.mati === B_POJOK && s.fase !== MAIN
    if (tegak) { const d = pj * 2.75; m.l.set(clamp(fx + g * 3.2, -u.hp, u.hp), 0, clamp(b.pz, -u.hl + 3, u.hl - 3) * 0.82); m.p.set(m.l.x - g * d * 0.66, d * 0.75, m.l.z); m.fov = 48; m.r = 3.4; dasar(`t${g}`, [[0, g], [-g, 0]]) }
    else { const d = pj * (this.pendek ? 2.9 : 3.15); m.l.set(fx * 0.96 + (pojok ? -Math.sign(s.mx) * 4 : 0), 0.4, clamp(b.pz, -u.hl, u.hl) * 0.62 - g * 0.6); m.p.set(m.l.x - fx * 0.05, d * 0.53, m.l.z + g * d * 0.85); m.fov = 31; m.r = 3.6; dasar(`s${g}`, [[g, 0], [0, g]]) }
    return m
  }
  kamera(dt, potong) {
    const s = this.sim; this.sejakPen = s.mati === B_PENALTI && s.fase !== MAIN ? 0 : (this.sejakPen ?? 9) + dt
    const m = this.mataKamera(), k = potong || this.potong ? 1 : damp(m.r, dt); this.potong = false
    this.lihat.lerp(m.l, k); this.pos.lerp(m.p, k); this.fov = lerp(this.fov, m.fov, k); const c = this.cam; c.position.copy(this.pos)
    this.goyang = Math.max(0, this.goyang - dt * 1.3); if (this.goyang > 0 && !this.calm) { const q = this.goyang * 0.16; c.position.x += Math.sin(this.t * 47) * q; c.position.y += Math.sin(this.t * 61) * q }
    c.lookAt(this.lihat); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); this.ukurTitik() }
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300; this.aspek = w / h; this.pendek = h < 430; this.cam.aspect = this.aspek
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.5e6 : 3.4e6) / (w * h))) * this.hemat); this.r.setSize(w, h, false); this.cam.updateProjectionMatrix(); this.ukurTitik(); if (this.v && this.sim?.kunci) this.potong = true
  }
  ukurTitik() { this.skalaTitik = this.r.domElement.height / (2 * Math.tan((this.cam.fov * PI) / 360)); this.latar?.skala(this.skalaTitik) }

  // ---------- tiap gambar ----------
  loop(t) {
    this.raf = requestAnimationFrame((q) => this.loop(q))
    const mentah = this.last ? (t - this.last) / 1000 : 0.016; this.last = t; if (this.kosong && this.latar) return this.keliling(Math.min(mentah, 0.1)); if (!this.sim?.kunci) return
    const dt = Math.min(mentah, 0.1); this.t += dt; this.jam.value = this.t
    this.terapkanAman(dt); this.sim.frame(Math.min(mentah, 0.25), t); this.urusSapuan(dt)
    const s = this.sim
    if (!this.ulang && (s.fase === MAIN || (s.fase === GOL && s.ft < 1) || s.fase === TUNGGU)) { this.rekamT += dt; if (this.rekamT >= 0.027) { this.rekamT = 0; this.catat() } }
    let g = s, d = dt
    if (this.ulang) { const U = this.ulang, akhir = U.akhir; d = U.t < akhir ? dt * (U.t > akhir - 1.5 ? 0.72 : 1) : 0; U.t = Math.min(akhir, U.t + d); g = this.putarUlang(U.t); if (!U.kena && U.t > this.cetak?.t - 0.05) { U.kena = true; this.jaring.kena(g.bola.px, g.bola.py, g.bola.pz, 0.9, this.t) } }
    this.pemain.perbarui(g, d, this.t, (i, k) => this.langkah(g, i, k))
    this.gambarBola(g, d); this.gambarTanda(g); this.gambarSerpih(dt); this.kamera(dt)
    if (this.hujan.visible) this.hujan.material.uniforms.pusat.value.copy(this.lihat)
    // penonton: makin dekat bola ke gawang, makin riuh
    const dekat = s.fase === MAIN ? halus(0.45, 1, Math.abs(s.bola.px) / s.u.hp) * 0.34 : 0.05; this.ramai += (0.1 + dekat - this.ramai) * damp(this.ramai > 0.5 ? 0.42 : 1.2, dt); this.penonton.u.ramai.value = clamp(this.ramai, 0, 1); this.cb.riuh?.(clamp(this.ramai, 0, 1))
    // suara kampung sesekali saat bola mati: ayam di desa, motor lewat di kota
    if (s.fase === SIAP && this.t > (this.kampung ?? 6)) { this.kampung = this.t + 14 + Math.random() * 16; const n = this.latar.no; if (n === 0 || n === 1) this.cb.sfx?.('ayam', 1); else if (n === 3 || n === 6) this.cb.sfx?.('motor', 1) }
    if (this.radar && (this.radarT = (this.radarT ?? 0) + dt) > 0.06) { this.radarT = 0; this.gambarRadar() }
    this.r.render(this.scene, this.cam)
    // perangkat kewalahan: turunkan kerapatan gambar sedikit demi sedikit
    this.lambat = mentah > 1 / 45 && mentah < 0.25 ? this.lambat + dt : Math.max(0, this.lambat - dt * 1.5); if (this.lambat > 1.6 && this.hemat > 0.5) { this.hemat *= 0.82; this.lambat = -1; this.resize(); this.potong = false }
  }
  /** di luar laga: kamera berkeliling pelan di atas lapangan berikutnya */
  keliling(dt) {
    this.t += dt; this.jam.value = this.t; const u = this.fis.ukuran(this.v.per), a = PI / 2 + Math.sin(this.t * 0.06) * 0.7, tegak = this.aspek < 0.95, d = u.hp * (tegak ? 1.5 : 1.15), benda = [this.pemain?.mesh, ...(this.bayang ?? []), this.bola, this.bayangBola, this.jejak, this.serpih, this.segitiga, this.cincin, this.isi, this.sapu, ...this.label.values()].filter(Boolean)
    for (const m of benda) m.visible = false
    this.cam.position.set(Math.cos(a) * d, u.hp * 0.5, Math.sin(a) * d * 0.95); this.cam.lookAt(0, 1.5, -u.hl * 0.35); if (this.cam.fov !== 42) { this.cam.fov = this.fov = 42; this.cam.updateProjectionMatrix(); this.ukurTitik() }
    if (this.hujan.visible) this.hujan.material.uniforms.pusat.value.set(0, 0, 0)
    if (!this.terisi || this.terisi !== this.latar.kunci) { this.terisi = this.latar.kunci; this.penonton.isi(this.latar.orang, '#e8352c', '#2f6fd0', u.hp) } this.penonton.u.ramai.value = 0.12; this.cb.riuh?.(0)
    this.r.render(this.scene, this.cam); for (const m of benda) m.visible = true; this.sapu.visible = this.sapuan >= 0; this.isi.visible = false
  }
  terapkanAman(dt) { if (!this.mata) this.mataKamera(); this.terapkan(dt) }
  langkah(s, i, k) {
    const o = s.o[i]; if (!o || o.mode === SELUNCUR) return; const d = Math.hypot(o.px - this.lihat.x, o.pz - this.lihat.z), dekat = this.sim.saya >= 0 && this.sim.k[this.sim.saya]?.kend === i ? 1 : clamp(0.55 - d * 0.03, 0, 0.5); if (dekat > 0.05) this.cb.sfx?.('langkah', k * dekat)
    if (k > 0.7 && this.latar.no < 4 && Math.random() < (this.latar.no === 3 ? 0.9 : 0.5)) this.tabur(o.px, 0.05, o.pz, 2, this.latar.no === 3 && Math.random() < 0.5 ? '#b9c8d4' : this.warnaTanah(), 1.1, 0.035)
  }
  gambarBola(s, dt) {
    const b = s.bola, m = this.bola; m.position.set(b.px, b.py, b.pz); S.set(b.wx, b.wy, b.wz); const w = S.length(); if (w > 0.01 && dt > 0) { Q.setFromAxisAngle(S.divideScalar(w), Math.min(w * dt, 1.2)); this.bolaPutar.premultiply(Q).normalize() } m.quaternion.copy(this.bolaPutar)
    const a = this.lampu.arah.value, y = b.py / Math.max(a.y, 0.3), r = 0.15 * (1 + b.py * 0.05); this.bayangBola.position.set(b.px - a.x * y, 0.022, b.pz - a.z * y); this.bayangBola.scale.set(r, 1, r); this.bayangBola.material.opacity = 0.5 / (1 + b.py * 0.16)
    const T = this.titikJejak; if (this.bersihkanJejak) { T.forEach((p) => p.copy(m.position)); this.bersihkanJejak = false }
    if (dt > 0) { T[0].copy(m.position); for (let i = JEJAK - 1; i > 0; i--) T[i].lerp(T[i - 1], 1 - Math.exp(-62 * dt)) }
    const v = Math.hypot(b.vx ?? 0, b.vz ?? 0), q = this.jejak.material.uniforms.kuat; q.value += (halus(13, 23, v) - q.value) * damp(9, dt); this.jejak.visible = q.value > 0.03
    if (this.jejak.visible) { const A = this.posJejak.array; for (let i = 0; i < JEJAK; i++) { const p = T[i], n = T[Math.min(i + 1, JEJAK - 1)], l = T[Math.max(i - 1, 0)]; P.subVectors(l, n); S.subVectors(this.cam.position, p).cross(P); const L = S.length(); S.multiplyScalar(L > 1e-5 ? (0.11 * (1 - i / JEJAK)) / L : 0); A[i * 6] = p.x + S.x; A[i * 6 + 1] = p.y + S.y; A[i * 6 + 2] = p.z + S.z; A[i * 6 + 3] = p.x - S.x; A[i * 6 + 4] = p.y - S.y; A[i * 6 + 5] = p.z - S.z } this.posJejak.needsUpdate = true }
  }
  gambarTanda(g) {
    const s = this.sim; let n = 0; for (const l of this.label.values()) l.visible = false
    if (!this.ulang && s.fase !== TAMAT && s.fase !== GOL) for (let j = 0; j < s.k.length; j++) {
      const k = s.k[j], o = s.o[k.kend]; if (!o || o.mode === ABSEN) continue; const aku = j === s.saya, jauh = clamp(Math.hypot(this.cam.position.x - o.px, this.cam.position.y - 2, this.cam.position.z - o.pz) / 30, 0.28, 1); C.set(aku ? TANDA[0] : this.warnaOrang(s.tim[j]))
      M.compose(P.set(o.px, 2.28 + Math.sin(this.t * 4.5 + j) * 0.05, o.pz), Q.copy(this.cam.quaternion), S.setScalar((aku ? 1.1 : 0.75) * jauh)); this.segitiga.setMatrixAt(n, M); this.segitiga.setColorAt(n, C); M.compose(P.set(o.px, 0.03, o.pz), Q.identity(), S.setScalar(aku ? 1.1 : 0.92)); this.cincin.setMatrixAt(n, M); this.cincin.setColorAt(n, C); n++
      const l = this.label.get(s.siapa[j]); if (l) { l.visible = true; l.position.set(o.px, 2.62, o.pz); const h = 0.035; l.scale.set(h * l.userData.rasio, h, 1) }
    }
    this.segitiga.count = this.cincin.count = n; if (n) for (const m of [this.segitiga, this.cincin]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true }
    const k = s.k[s.saya], o = s.o[k?.kend]; this.isi.visible = !!(o && k.jk > 0 && k.isi > 0.01 && !this.ulang); if (this.isi.visible) { this.isi.position.set(o.px, 2.72, o.pz); this.isi.material.uniforms.p.value = clamp(k.isi, 0, 1) }
  }
  gambarSerpih(dt) {
    let n = 0; for (const b of this.butir) { if (b.sisa <= 0) continue; b.sisa -= dt; if (b.kertas) { b.vx *= 1 - 1.6 * dt; b.vz *= 1 - 1.6 * dt; b.vy = Math.max(b.vy - 9 * dt, -1.5); b.x += Math.sin(this.t * 5 + b.f) * dt * 0.8 } else b.vy -= 11 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.03) { b.y = 0.03; b.vx = b.vz = 0; b.vy = 0 } const k = Math.min(1, b.sisa / 0.25); M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(this.t * 5 + b.f, this.t * 3 + b.f * 2, b.f)), S.set(b.s * k, b.s * k * (b.kertas ? 0.25 : 1), b.s * k)); this.serpih.setMatrixAt(n, M); this.serpih.setColorAt(n, C.setRGB(b.r, b.g, b.b)); n++ }
    this.serpih.count = n; if (n) { this.serpih.instanceMatrix.needsUpdate = true; this.serpih.instanceColor.needsUpdate = true }
  }
  /** lapangan kecil di pojok: letak semua pemain menurut arah kamera */
  gambarRadar() {
    const c = this.radar, x = c.getContext('2d'), s = this.sim, u = s.u, W = c.width, H = c.height, g = this.sisi, tegak = W < H, k = tegak ? Math.min((H - 10) / (u.hp * 2), (W - 10) / (u.hl * 2)) : Math.min((W - 10) / (u.hp * 2), (H - 10) / (u.hl * 2)), ke = (a, b) => (tegak ? [W / 2 + b * g * k, H / 2 - a * g * k] : [W / 2 + a * g * k, H / 2 + b * g * k]), lw = tegak ? u.hl * 2 * k : u.hp * 2 * k, lh = tegak ? u.hp * 2 * k : u.hl * 2 * k
    x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(10,26,18,.62)'; x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; x.beginPath(); x.rect((W - lw) / 2, (H - lh) / 2, lw, lh); x.fill(); x.stroke(); x.beginPath(); if (tegak) { x.moveTo((W - lw) / 2, H / 2); x.lineTo((W + lw) / 2, H / 2) } else { x.moveTo(W / 2, (H - lh) / 2); x.lineTo(W / 2, (H + lh) / 2) } x.stroke(); x.beginPath(); x.arc(W / 2, H / 2, lh * (tegak ? 0.09 : 0.16), 0, 7); x.stroke()
    const aku = s.k[s.saya]?.kend; for (const o of s.o) { if (o.mode === ABSEN) continue; const [a, b] = ke(o.px, o.pz); x.fillStyle = this.kaus[o.tim].baju; x.strokeStyle = o.i === aku ? '#ffe23d' : 'rgba(0,0,0,.65)'; x.lineWidth = o.i === aku ? 4 : 1.5; x.beginPath(); x.arc(a, b, o.i === aku ? 7 : 5, 0, 7); x.fill(); x.stroke() }
    const [a, b] = ke(s.bola.px, s.bola.pz); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 4.2, 0, 7); x.fill(); x.stroke()
  }
  /** ringkasan untuk papan skor */
  baca() {
    const s = this.sim; if (!s?.kunci) return null; const k = s.k[s.saya], o = s.o[k?.kend], punya = o && (s.pem === k.kend || s.pegang === k.kend), tim = s.tim[s.saya]
    return { skor: s.skor, menit: Math.min(90, Math.floor((s.jam / this.v.paruh) * 45)), babak: s.babak, fase: s.fase, ft: s.ft, mati: s.mati, mt: s.mt, adu: s.adu, aduGol: s.aduGol, aduKe: s.aduKe, aduCatat: s.aduCatat, ulang: !!this.ulang, tim, aku: o ? { ...this.orang[k.kend], kiper: k.kend % s.per === 0, napas: o.napas, kartu: o.kartu } : null, bawa: !!punya || (s.oleh === k?.kend && o && s.fase === TUNGGU), serang: s.pem >= 0 && Math.floor(s.pem / s.per) === tim, ambil: s.fase === TUNGGU && s.oleh === k?.kend && !!o, jaga: !!(s.adu && o && k.kend % s.per === 0) }
  }
  nama(i) { return this.orang?.[i] ? `${this.orang[i].nama} (${this.orang[i].nomor})` : '' }
  info() { const i = this.r.info.render; return { panggilan: i.calls, segitiga: i.triangles, program: this.r.info.programs.length, hemat: this.hemat, tekstur: this.r.info.memory.textures } }
  dispose() {
    cancelAnimationFrame(this.raf); this.latar?.buang(); this.pemain?.buang(); this.bayang?.forEach((b) => b.material.dispose())
    for (const m of [this.bola, this.bayangBola, this.jejak, this.serpih, this.segitiga, this.cincin, this.isi, this.sapu, this.hujan, this.pagar, this.jaring.mesh, this.penonton.mesh]) { m.geometry.dispose(); m.material.dispose() }
    for (const l of this.label.values()) { l.material.map.dispose(); l.material.dispose() } this.r.dispose(); this.r.forceContextLoss()
  }
}
export { TEMA, KLUB, LEMPAR, PEGANG }
