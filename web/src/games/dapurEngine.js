// Mesin Dapur Ngebul: menggambar dapur, menjalankan koki sendiri tanpa menunggu server, dan memutar letak koki lain dari kiriman server.
// Isi petak, masakan, pesanan, dan api selalu dari server (src/games/dapur.rs); yang dihitung di sini hanya gerak dan perkiraan jalannya bilah.
import * as THREE from 'three'
import { ball, cone, torus } from './kartModels.js'
import { bagianHewan, SKINS, warnaKaki } from './gunduBola.js'
import { bisa, Denah, fase, incar, jalan, MATANG_DTK, OLAH, POTONG_DTK } from './dapurAturan.js'
import { daun, geoBahan, geoBenda, grup, mutu, pipa, PISAU, putaran, TUMPUK } from './dapurBahan.js'
import { berbayang, buatRupa, cyl, ketat, rakit as bake, rbox } from './dapurRupa.js'
import { buatDapur, TINGGI } from './dapurTema.js'

const PI = Math.PI, TUNDA = 120 // koki lain digambar sedikit di belakang supaya geraknya mulus
export const WARNA = ['#ff5a5f', '#2fa8ff', '#ffc21f', '#3ecf6a', '#b57bff', '#ff8fc4']
export const SAPAAN = ['Ayo, cepat!', 'Minta bahan!', 'Butuh piring!', 'Tolong cuci piring!', 'Api, api!', 'Mantap!']
const V = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color()
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), acak = (a = 1) => (Math.random() - 0.5) * 2 * a
const putar = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k }
const BUTIR = 320, SKALA = 0.58

// ---------- koki ----------
const gKoki = new Map(), KO = { skala: SKALA * 1.15, besar: 0.17 }
export { SKINS }
// puncak kepala tiap hewan: [tinggi, maju, besar topi]
const KEPALA = [[0.47, 0.2], [0.45, 0.16, 0.76], [0.41, 0.22, 0.9], [0.45, 0.18, 0.84], [0.41, 0.24, 0.94], [0.37, 0.24, 0.84], [0.23, 0.46, 0.84], [0.5, 0.14, 0.94], [0.44, 0.22], [0.4, 0.2, 0.86], [0.44, 0.2], [0.44, 0.18], [0.44, 0.16, 0.78]]
const topiKoki = (w) => [
  [putaran([[0.245, 0], [0.262, 0.01], [0.27, 0.11], [0.25, 0.125]], 28), w], [putaran([[0.25, 0.11], [0.262, 0.16], [0.29, 0.22]], 28), '#ffffff'],
  ...Array.from({ length: 7 }, (_, i) => [ball(0.155, 11, 8), i % 2 ? '#f1f3fa' : '#ffffff', [Math.cos(i * 0.8976) * 0.19, 0.29, Math.sin(i * 0.8976) * 0.19], [0, 0, 0], [1, 1.05, 1]]), [ball(0.22, 14, 8), '#ffffff', [0, 0.35, 0], [0, 0, 0], [1, 0.72, 1]],
]
/** badan, dua pasang kaki, dan sepasang tangan (berporos di bahu) satu koki; topi = false untuk kucing pencuri */
export function geoKoki(rupa, warna, topi = true) {
  const k = `${rupa}${warna}${topi}`; if (gKoki.has(k)) return gKoki.get(k)
  let [b, ...kaki] = bagianHewan(rupa); const c = warnaKaki(rupa), kura = rupa === 6
  if (topi) {
    if (rupa === 0) b = b.filter(([, , p = [0, 0, 0]], i) => i < 3 || p[2] < 0.42 || p[1] > -0.1) // tangannya dipakai memasak: biji bunga mataharinya disimpan
    // kelinci: telinganya terkulai di samping supaya topinya pas; syal merahnya diganti syal koki
    if (rupa === 11) { b = [...b.slice(0, 3), ...b.slice(7, -1), ...[-1, 1].flatMap((s) => [[pipa([[s * 0.24, 0.36, 0.2], [s * 0.38, 0.34, 0.2], [s * 0.45, 0.14, 0.22], [s * 0.43, -0.06, 0.26]], [0.06, 0.085, 0.1, 0.07], { seg: 12, tebal: 0.45, atas: [s, 0.4, 0] }), '#ffffff'], [pipa([[s * 0.42, 0.26, 0.25], [s * 0.475, 0.12, 0.26], [s * 0.455, -0.03, 0.29]], [0.03, 0.055, 0.035], { seg: 8, tebal: 0.3, atas: [s, 0.4, 0.5] }), '#ffb3cc']])] }
    const [y, z, s = 1] = KEPALA[rupa % KEPALA.length], leher = kura ? [0, -0.17, 0.4] : [0, -0.07, 0.15]
    b = [...b, ...grup(topiKoki(warna), [0, y - 0.03, z], [-0.1, 0, 0], s), [torus(kura ? 0.2 : 0.285, 0.05, 9, 26), warna, leher, [kura ? 1.3 : 1.12, 0, 0]], ...grup([[ball(0.055, 10, 8), warna, [0, 0, 0]], ...[-1, 1].map((q) => [daun([[0, 0, 0], [q * 0.06, -0.07, 0.03], [q * 0.1, -0.16, 0.02]], 0.06, 6), warna])], kura ? [0, -0.25, 0.58] : [0, -0.2, 0.42])]
  }
  const tangan = bake([-1, 1].flatMap((s) => [[pipa([[s * 0.24, -0.02, 0], [s * 0.39, -0.02, 0.18], [s * 0.38, 0.15, 0.46]], [0.085, 0.08, 0.07], { seg: 6, sisi: 8 }), c], [ball(0.095, 12, 9), c, [s * 0.36, 0.17, 0.5]], [ball(0.042, 8, 6), c, [s * 0.28, 0.23, 0.52]]]), KO)
  const g = { badan: bake(b, KO), kaki: kaki.map((x) => bake(x, KO)), tangan }
  gKoki.set(k, g); return g
}

/** lingkaran gelap yang memudar ke tepi */
function bayangKaki() { const g = new THREE.CircleGeometry(0.46, 18).rotateX(-PI / 2), n = g.attributes.position.count, w = new Float32Array(n * 4).fill(1); for (let i = 0; i < n; i++) w[i * 4 + 3] = i ? 0 : 0.62; g.setAttribute('color', new THREE.BufferAttribute(w, 4)); return g }

// ---------- tulisan dan ikon ----------
function kanvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }
function label(teks, { bg = '#14142ee0', fg = '#fff', tepi = null, px = 40, ekor = false } = {}) {
  const x0 = document.createElement('canvas').getContext('2d'); x0.font = `700 ${px}px Fredoka, sans-serif`
  const w = Math.ceil(x0.measureText(teks).width) + px * 1.1, h = Math.round(px * 1.6), e = ekor ? px * 0.4 : 0
  const t = kanvas(w + 8, h + 8 + e, (x) => {
    x.beginPath(); x.roundRect(4, 4, w, h, h * 0.36); x.fillStyle = bg; x.fill(); if (tepi) { x.lineWidth = 5; x.strokeStyle = tepi; x.stroke() }
    if (ekor) { x.beginPath(); x.moveTo(w / 2 - e * 0.7, h + 2); x.lineTo(w / 2 + 4, h + 4 + e); x.lineTo(w / 2 + e * 0.7 + 8, h + 2); x.fillStyle = bg; x.fill() }
    x.font = `700 ${px}px Fredoka, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(teks, w / 2 + 4, h / 2 + 7)
  })
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, toneMapped: false, transparent: true }))
  s.userData.rasio = (w + 8) / (h + 8 + e); s.renderOrder = 20; return s
}
const buangSprite = (s) => { if (!s) return; s.removeFromParent(); s.material.map.dispose(); s.material.dispose() }
const IKON = {
  matang: (x) => { x.fillStyle = '#1fa956'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = 15; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(40, 66); x.lineTo(58, 84); x.lineTo(90, 46); x.stroke() },
  awas: (x) => { x.fillStyle = '#e0261c'; x.beginPath(); x.moveTo(64, 8); x.lineTo(122, 112); x.lineTo(6, 112); x.closePath(); x.lineJoin = 'round'; x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(56, 44, 16, 36, 8); x.fill(); x.beginPath(); x.arc(64, 95, 9, 0, 7); x.fill() },
}

// ---------- uap, asap, percikan: satu gambar titik untuk semuanya; geraknya dihitung kartu grafis, di sini hanya saat lahir ----------
const VERT = `attribute vec3 laju; attribute vec4 umur, warna; uniform float uT, skala; varying vec4 w; varying float putar;
void main(){ float u = (uT - umur.x)/umur.y; if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; } float t = u*umur.y; vec3 p = position + laju*t; p.y += .5*umur.w*t*t; w = vec4(warna.rgb, warna.a*pow(1. - u, .8)); putar = umur.w >= 0. ? 1. : 0.;
  vec4 m = modelViewMatrix*vec4(p, 1.); gl_PointSize = umur.z*(1. + u*1.3*putar)*skala/-m.z; gl_Position = projectionMatrix*m; }`
// gumpalan asap punya sisi terang di atas; percikan bulat padat
const FRAG = `varying vec4 w; varying float putar; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); if (d > .5) discard; gl_FragColor = vec4(w.rgb*(1. - putar*.28*smoothstep(-.3, .4, q.y)), w.a*mix(smoothstep(.5, .36, d), smoothstep(.5, .12, d), putar));
  #include <colorspace_fragment>
}`
// batang kemajuan: bersudut bulat dan berbingkai, digambar semuanya sekali jalan
const BAR_V = 'attribute vec4 isi; varying vec2 q; varying vec4 i; void main(){ q = uv; i = isi; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position, 1.); }'
const BAR_F = `varying vec2 q; varying vec4 i; float kotak(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
void main(){ vec2 p = (q - .5)*vec2(.92, .25); float a = kotak(p, vec2(.45, .115), .115), e = fwidth(a), x = -.405 + .81*i.a, b = max(kotak(p, vec2(.405, .07), .07), p.x - x); vec3 c = mix(vec3(1.), vec3(.045, .04, .09), smoothstep(e, -e, a + .022)); c = mix(c, i.rgb*(p.y > .012 ? 1.25 : 1.), smoothstep(e, -e, b)); gl_FragColor = vec4(c, smoothstep(e, -e, a));
  #include <colorspace_fragment>
}`
const API_V = `attribute vec4 color; uniform float uT; varying vec3 c; varying float h; void main(){ vec4 o = instanceMatrix*vec4(0., 0., 0., 1.); vec3 p = position; float n = o.x*3.7 + o.z*5.1, y = p.y; p.x += sin(uT*9. + y*7. + n)*.13*y; p.z += cos(uT*7.5 + y*6. + n)*.11*y; p.y *= 1. + .16*sin(uT*13. + n + p.x*9.); c = color.rgb; h = y; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p, 1.); }`
const API_F = `varying vec3 c; varying float h; void main(){ gl_FragColor = vec4(c*(1.25 - h*.35), 1.);
  #include <colorspace_fragment>
}`

export class DapurEngine {
  constructor(canvas, cb = {}) {
    this.canvas = canvas; this.cb = cb // kirim(aksi), sfx(nama, kuat), tombol({ambil, kerja, lempar}), getar(ms), latar(wajan, panci)
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    mutu.k = this.low ? 0.75 : 1; Object.assign(ketat, this.low ? { titik: 75, meleset: 0.85 } : { titik: 105, meleset: 0.75 })
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false // warna akhir diurus dapurRupa.js
    this.pr = Math.min(devicePixelRatio || 1, 2); this.mutuLayar = 1; this.hitung = { n: 0, t: 0, lama: 0, baik: 0 }; this.bingkaiKe = 0
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(28, 1, 1, 120)
    this.isi = new THREE.Group() // semua yang bergerak di dapur; ikut miring bersama kapal
    this.rupa = buatRupa(this.low); this.mat = this.rupa.utama
    this.koki = new Map(); this.benda = new Map(); this.tanda = new Map(); this.terbang = []; this.tulisan = []; this.buf = []
    this.s = { x: 0, z: 0, vx: 0, vz: 0, r: 0, lesat: 0 }; this.arah = { x: 0, z: 0 }; this.tepi = { atas: 84, bawah: 12, kiri: 8, kanan: 8 }
    this.t = 0; this.last = 0; this.kirimT = 0; this.geserJam = null; this.akhirT = -1; this.dinginLesat = 0; this.jawab = {}; this.goyang = 0
    this.siapkan(); this.intip = new IntersectionObserver(([e]) => (this.tertutup = !e.isIntersecting)); this.intip.observe(canvas) // tergulir keluar layar: berhenti menggambar
  }
  siapkan() {
    const polos = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, ...o })
    // bingkai petak yang dituju
    this.mBingkai = polos({ color: '#ffffff', opacity: 0.95 })
    const g = bake([[rbox(1.06, 0.05, 0.07, 0.02), '#fff', [0, 0, 0.5]], [rbox(1.06, 0.05, 0.07, 0.02), '#fff', [0, 0, -0.5]], [rbox(0.07, 0.05, 1.06, 0.02), '#fff', [0.5, 0, 0]], [rbox(0.07, 0.05, 1.06, 0.02), '#fff', [-0.5, 0, 0]]])
    this.bingkai = new THREE.Mesh(g, this.mBingkai); this.bingkaiApi = new THREE.Mesh(g, polos({ color: '#ff2a12' })); this.lingkar = new THREE.Mesh(torus(0.34, 0.035, 6, 26).rotateX(PI / 2), this.mBingkai)
    // panah bidik lemparan
    this.panah = new THREE.Mesh(bake([...[0.8, 1.2, 1.6].map((z) => [rbox(0.14, 0.02, 0.24, 0.01), '#ffffff', [0, 0, z]]), [cone(0.24, 0.42, 3), '#ffffff', [0, 0, 2.15], [PI / 2, 0, 0], [1, 1, 0.1]]]), polos({ vertexColors: true, color: '#ffe14d', depthTest: false })); this.panah.renderOrder = 8
    // penunjuk alat yang cocok untuk bahan di tangan
    const bentuk = (k, y = 0) => { const q = new THREE.Shape(); [[0, -0.2], [0.22, 0.03], [0.09, 0.03], [0.09, 0.22], [-0.09, 0.22], [-0.09, 0.03], [-0.22, 0.03]].forEach(([a, b], n) => q[n ? 'lineTo' : 'moveTo'](a * k, b * k + y)); return new THREE.ShapeGeometry(q) }
    this.tuding = new THREE.InstancedMesh(bake([[bentuk(1.35, 0.005), '#2a1a08', [0, 0, 0]], [bentuk(1), '#ffe14d', [0, 0, 0.01]]]), polos({ vertexColors: true, depthTest: false }), 8); this.tuding.frustumCulled = false; this.tuding.renderOrder = 9; this.tuding.count = 0
    this.pisau = new THREE.Mesh(bake(grup(PISAU(), [-0.02, 0, 0], [0, 0, 0], 1.25)), this.mat); berbayang(this.pisau)
    this.isi.add(this.bingkai, this.bingkaiApi, this.lingkar, this.panah, this.tuding)
    const lidah = (r, t, n = 7) => new THREE.LatheGeometry([[r * 0.55, 0], [r, t * 0.2], [r * 0.82, t * 0.42], [r * 0.42, t * 0.72], [0.0001, t]].map(([x, y]) => new THREE.Vector2(x, y)), n)
    this.gApi = bake([[lidah(0.33, 0.9), '#ff4a10', [0, 0, 0]], [lidah(0.16, 0.55, 6), '#ff6a18', [0.22, 0, -0.08], [0, 0, -0.25]], [lidah(0.15, 0.5, 6), '#ff6a18', [-0.22, 0, 0.02], [0, 1, 0.25]], [lidah(0.22, 0.62), '#ffa51f', [0, 0.02, 0.14]], [lidah(0.13, 0.4, 6), '#ffec94', [0, 0.03, 0.24]]], { celah: 0 })
    this.matApi = new THREE.ShaderMaterial({ vertexShader: API_V, fragmentShader: API_F, toneMapped: false, uniforms: { uT: this.rupa.U.uT } }); this.api = new THREE.InstancedMesh(this.gApi, this.matApi, 24); this.api.frustumCulled = false; this.api.count = 0; this.isi.add(this.api)
    this.ikon = Object.fromEntries(Object.entries(IKON).map(([k, f]) => [k, kanvas(128, 128, f)]))
    this.gBar = new THREE.PlaneGeometry(0.92, 0.25); this.barIsi = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4); this.gBar.setAttribute('isi', this.barIsi)
    this.bar = new THREE.InstancedMesh(this.gBar, new THREE.ShaderMaterial({ vertexShader: BAR_V, fragmentShader: BAR_F, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }), 32); this.bar.frustumCulled = false; this.bar.renderOrder = 11; this.bar.count = 0; this.isi.add(this.bar)
    const gp = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(BUTIR * n), n).setUsage(THREE.DynamicDrawUsage); this.b = { i: 0, baru: 0, a: { position: at(3), laju: at(3), umur: at(4), warna: at(4) } }; this.b.a.umur.array.fill(-99)
    for (const k in this.b.a) gp.setAttribute(k, this.b.a[k])
    this.butir = new THREE.Points(gp, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, uniforms: { skala: { value: 500 }, uT: { value: 0 } } })); this.butir.frustumCulled = false; this.butir.renderOrder = 7; this.isi.add(this.butir)
  }
  async init(v, me) { this.set(v, me); this.resize(); await this.r.compileAsync(this.scene, this.cam); this.raf = requestAnimationFrame((t) => this.loop(t)) }

  // ---------- keadaan dari server ----------
  bukaDapur(v) {
    this.dp?.root.removeFromParent(); this.dp?.dispose()
    this.D = new Denah(v.dapur); this.dp = buatDapur(this.D, v.dapur.id, this.low, this.rupa); this.dp.kapal.add(this.isi); this.scene.add(this.dp.root)
    this.scene.background = new THREE.Color(this.dp.langit); this.langit = this.scene.background.clone(); this.rupa.U.uKabut.value.copy(this.langit); this.r.shadowMap.needsUpdate = true; this.fokus = Math.max(this.D.w, this.D.h)
    for (const m of this.benda.values()) m.removeFromParent(); this.benda.clear()
    for (const t of this.tanda.values()) this.buangTanda(t); this.tanda.clear()
    for (const f of this.terbang) f.m.removeFromParent(); this.terbang = []; this.tulisan.forEach((t) => buangSprite(t.m)); this.tulisan = []
    this.buf = []; this.geserJam = null; this.akhirT = -1; this.lahar = null; this.kucing && (this.kucing.g.visible = false)
  }
  set(v, me) {
    const baru = !this.v || this.v.ronde !== v.ronde || this.v.dapur.id !== v.dapur.id
    this.v = v; this.me = me
    if (baru) { this.bukaDapur(v); this.resize() }
    this.sel = new Map(v.sel.map((p) => [p.t, p]))
    const ada = new Set()
    v.players.forEach((p, i) => {
      ada.add(p.id)
      let k = this.koki.get(p.id); if (!k) this.koki.set(p.id, (k = this.buatKoki(p, i)))
      k.p = p
      if (k.rupa !== p.koki) this.dandani(k, p.koki, i)
      if (baru) { Object.assign(k, { x: p.x, z: p.z, a: 0, jatuh: null, lahir: this.t }); k.g.visible = true; if (p.id === me) Object.assign(this.s, { x: p.x, z: p.z, vx: 0, vz: 0, r: 0, lesat: 0 }) }
      if (p.jatuh && !k.jatuh) k.jatuh = { t: this.t - 2, k: 'jatuh' }
      this.pegang(k, p.bawa)
    })
    for (const [id, k] of this.koki) if (!ada.has(id)) { this.buangKoki(k); this.koki.delete(id) }
    this.susun()
    const aku = v.players.find((p) => p.id === me)
    if (!aku?.kerja && this.t - (this.mintaKerja ?? -9) > 0.35) this.bekerja = null
    if (this.bidik && typeof aku?.bawa !== 'string') this.bidik = false
  }
  get aku() { return this.koki.get(this.me) }
  /** jam ronde di server, dalam milidetik */
  get jam() { return this.geserJam === null ? this.v.jam_ms : Math.min(performance.now() - this.geserJam, this.akhirT + 400) }
  snap(e) {
    const n = performance.now()
    if (e.j <= this.akhirT || this.v?.phase !== 'main') { this.buf = [e]; this.akhirT = e.j; this.geserJam = null; return } // jamnya berhenti: belum mulai atau sudah selesai
    const d = n - e.j; this.geserJam = this.geserJam === null || d < this.geserJam || d - this.geserJam > 600 ? d : this.geserJam + (d - this.geserJam) * 0.008
    this.akhirT = e.j; this.buf.push(e); while (this.buf.length > 3 && this.buf[1].j < this.jam - 600) this.buf.shift()
  }

  // ---------- koki ----------
  buatKoki(p, i) {
    const g = new THREE.Group(), badan = new THREE.Group(), w = WARNA[i % WARNA.length]; badan.scale.setScalar(SKALA); badan.position.y = 0.43
    const cincin = new THREE.Mesh(torus(0.36, 0.045, 6, 28).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: w, toneMapped: false })); cincin.position.y = 0.03
    const k = { g, badan, cincin, warna: w, m: [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); berbayang(m); badan.add(m); return m }), rupa: -1, x: p.x, z: p.z, a: 0, fase: 0, laju: 0, lahir: this.t - 9, p }
    k.nama = label(p.id === this.me ? 'Kamu' : p.name.slice(0, 12), p.id === this.me ? { px: 30, bg: w, fg: '#1b1028', tepi: '#ffffff' } : { px: 30, bg: '#14142ed8', tepi: w }); k.nama.scale.set(0.3 * k.nama.userData.rasio, 0.3, 1); k.nama.position.y = 1.42; g.add(badan, cincin, k.nama)
    const b = new THREE.Mesh((this.gBayang ??= bayangKaki()), (this.mBayang ??= new THREE.MeshBasicMaterial({ color: '#1a0f28', vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); b.position.y = 0.014; g.add(b) // gelap lembut di bawah kaki
    this.isi.add(g); this.dandani(k, p.koki, i); return k
  }
  dandani(k, rupa) { const b = geoKoki(rupa, k.warna); k.rupa = rupa; k.m[0].geometry = b.badan; k.m[1].geometry = b.kaki[0]; k.m[2].geometry = b.kaki[1]; k.m[3].geometry = b.tangan; k.m[3].position.set(0, -0.14, 0.14); if (this.t > 0.5) { k.lahir = this.t; this.sembur(k.x, 0.6, k.z, 12, '#ffffff', { v: 1.6, s: 0.22, l: 0.5 }) } }
  buangKoki(k) { buangSprite(k.nama); buangSprite(k.balon); k.cincin.geometry.dispose(); k.cincin.material.dispose(); k.g.removeFromParent() }
  pegang(k, b) {
    const n = b == null ? '' : JSON.stringify(b); if (k.isiTangan === n) return
    k.isiTangan = n; k.pegang?.removeFromParent(); k.pegang = null
    if (b == null) return
    const m = (k.pegang = berbayang(new THREE.Mesh(geoBenda(b), this.mat))); m.position.set(0, 0.52, 0.47); m.scale.setScalar(b.a ? 1 : 1.12); k.g.add(m); k.angkat = this.t
  }

  // ---------- isi petak ----------
  /** benda di petak dan lantai disamakan dengan keadaan server; bendanya sendiri hanya dibuat ulang kalau berubah */
  susun() {
    const mau = new Map(), v = this.v
    for (const p of v.sel) {
      const c = this.D.c[p.t], [x, z] = this.D.pusat(p.t)
      if (c === 'P' || c === 'D' || c === 'C') {
        if (!p.n) continue
        if (c === 'P') for (let i = 0; i < Math.min(8, p.n); i++) mau.set(`${p.t}p${i}`, [{ p: [] }, x, TINGGI + 0.05 + i * TUMPUK * 1.05, z, 1.05])
        else mau.set(`${p.t}k`, [{ k: Math.min(5, p.n) }, x + (c === 'C' ? 0.12 : 0), TINGGI + 0.045, z, c === 'C' ? 0.8 : 1.05])
        continue
      }
      if (p.b === undefined) continue
      const gosong = (p.g ?? 0) >= 2 && p.h, b = gosong ? 'gosong' : p.h && p.g >= 1 ? p.h : c === 'K' ? { beras: 'beras_air', mi: 'mi_m' }[p.b] ?? p.b : p.b
      const [y, s] = c === 'K' ? [b === 'beras_air' ? 0.235 : 0.19, 0.98] : c === 'W' ? [0.1, 0.96] : c === 'B' ? [0.212, 1.08] : c === 'T' ? [0.071, 1.12] : [0, 1.2]
      mau.set(`${p.t}b`, [b, x, TINGGI + y, z, s, c === 'B' || c === 'T' ? 0 : ((p.t * 37) % 7) * 0.12 - 0.36])
    }
    for (const l of v.lantai) mau.set(`l${l.id}`, [l.b, l.x, 0.03, l.z, 1.05, l.id])
    for (const [k, m] of this.benda) if (!mau.has(k) || m.userData.k !== JSON.stringify(mau.get(k)[0])) { m.removeFromParent(); this.benda.delete(k) }
    for (const [k, [b, x, y, z, s, r = 0]] of mau) {
      let m = this.benda.get(k)
      if (!m) { m = berbayang(new THREE.Mesh(geoBenda(b), this.mat)); m.userData = { k: JSON.stringify(b), lahir: this.t, s }; this.isi.add(m); this.benda.set(k, m); m.scale.setScalar(s) }
      m.position.set(x, y, z); m.rotation.y = r
    }
  }
  /** perkiraan kemajuan petak sekarang (kiriman server hanya datang saat ada perubahan) */
  maju(p) {
    const d = Math.max(0, this.jam - this.v.jam_ms) / 1000, g = p.g ?? 0
    if (p.h) return g < 1 ? Math.min(0.999, g + d / p.d) : Math.min(1.999, g + d / MATANG_DTK)
    const n = this.v.players.filter((k) => k.kerja === p.t && !k.bawa).length
    return Math.min(0.99, g + (n * d) / POTONG_DTK)
  }
  buatTanda() { const ikon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ikon.matang, toneMapped: false, depthTest: false, depthWrite: false })); ikon.renderOrder = 13; ikon.visible = false; this.isi.add(ikon); return { ikon } }
  buangTanda(t) { t.ikon.removeFromParent(); t.ikon.material.dispose() }
  gambarTanda(dt) {
    const pakai = new Set(); let wajan = 0, panci = 0, ia = 0, ib = 0
    for (const p of this.v.sel) {
      const [x, z] = this.D.pusat(p.t), c = this.D.c[p.t]
      if (p.f) { // api
        if (ia < 24) this.api.setMatrixAt(ia++, M.makeRotationY(p.t).scale(S.setScalar(1.2)).setPosition(x, TINGGI - 0.05, z))
        if (Math.random() < dt * 9) this.butiran(x + acak(0.25), TINGGI + 0.7, z + acak(0.25), acak(0.2), 1.1, acak(0.2), { s: 0.42, w: '#3b3338', a: 0.55, l: 1.1, naik: 0.5 })
        continue
      }
      const kerja = this.v.players.some((k) => k.kerja === p.t && !k.bawa), g = this.maju(p)
      if (p.h && g < 2) {
        if (c === 'K') panci++; else wajan++
        if (Math.random() < dt * (g >= 1.45 ? 9 : 5)) { const gelap = g >= 1.45; this.butiran(x + acak(0.16), TINGGI + 0.42, z + acak(0.16), acak(0.1), 0.7, acak(0.1), { s: gelap ? 0.34 : 0.26, w: gelap ? '#4a4044' : '#ffffff', a: gelap ? 0.6 : 0.34, l: 1, naik: 0.2 }) }
        if (c !== 'K' && g < 1.45 && Math.random() < dt * 7) this.butiran(x + acak(0.2), TINGGI + 0.25, z + acak(0.2), acak(0.6), 1.5, acak(0.6), { s: 0.06, w: '#ffd873', a: 1, l: 0.35, naik: -5 })
      }
      if (!(p.h && g < 2) && !((g > 0 || kerja) && (c === 'T' || c === 'C'))) continue
      pakai.add(p.t); let t = this.tanda.get(p.t); if (!t) this.tanda.set(p.t, (t = this.buatTanda()))
      const matang = p.h && g >= 1, gawat = p.h && g >= 1.45
      if ((!matang || gawat) && ib < 32) { const u = clamp(gawat ? (2 - g) / 0.55 : g, 0.02, 1); C.set(gawat ? '#ff3b2a' : p.h ? '#ffb01f' : '#3ecf6a'); this.barIsi.setXYZW(ib, C.r, C.g, C.b, u); this.bar.setMatrixAt(ib++, M.compose(V.set(x, TINGGI + 0.78, z), this.cam.quaternion, S.setScalar(1))) }
      t.ikon.visible = !!matang
      if (matang) { t.ikon.material.map = gawat ? this.ikon.awas : this.ikon.matang; const k = gawat ? 0.46 + 0.1 * Math.sin(this.t * 16) : 0.42 + 0.03 * Math.sin(this.t * 5); t.ikon.scale.setScalar(k); t.ikon.position.set(x, TINGGI + 0.78, z).addScaledVector(V.set(0, 1, 0).applyQuaternion(this.cam.quaternion), gawat ? 0.36 : 0.1); if (gawat && this.t - (this.bip ?? 0) > 0.55) { this.bip = this.t; this.cb.sfx?.('bip', 0.7) } }
    }
    this.api.count = ia; if (ia) this.api.instanceMatrix.needsUpdate = true; this.bar.count = ib; if (ib) this.bar.instanceMatrix.needsUpdate = this.barIsi.needsUpdate = true
    for (const [t, x] of this.tanda) if (!pakai.has(t)) { this.buangTanda(x); this.tanda.delete(t) }
    if (this.v.phase === 'main') this.cb.latar?.(wajan + ia * 2, panci); else this.cb.latar?.(0, 0)
  }

  // ---------- butiran dan tulisan melayang ----------
  butiran(x, y, z, vx, vy, vz, { s = 0.2, w = '#fff', a = 0.8, l = 0.8, naik = 0 } = {}) { const b = this.b, i = (b.i = (b.i + 1) % BUTIR), q = b.a; C.set(w); q.position.setXYZ(i, x, y, z); q.laju.setXYZ(i, vx, vy, vz); q.umur.setXYZW(i, this.t, l, s, naik); q.warna.setXYZW(i, C.r, C.g, C.b, a); b.baru++ }
  sembur(x, y, z, n, w, { v = 2, s = 0.14, l = 0.6, naik = -3 } = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 2 * PI, u = v * (0.5 + Math.random() * 0.5); this.butiran(x, y, z, Math.cos(a) * u, u * (0.6 + Math.random() * 0.8), Math.sin(a) * u, { s: s * (0.7 + Math.random() * 0.6), w: Array.isArray(w) ? w[i % w.length] : w, a: 0.95, l: l * (0.7 + Math.random() * 0.6), naik }) } }
  /** mengirim butiran yang baru lahir saja ke kartu grafis */
  gambarButir() {
    const b = this.b, n = Math.min(b.baru, BUTIR); this.butir.material.uniforms.uT.value = this.t; if (!n) return
    const a = b.i - n + 1; for (const k in b.a) { const q = b.a[k], u = q.itemSize; q.clearUpdateRanges(); if (a >= 0) q.addUpdateRange(a * u, n * u); else { q.addUpdateRange(0, (b.i + 1) * u); q.addUpdateRange((BUTIR + a) * u, -a * u) } q.needsUpdate = true }
    b.baru = 0
  }
  tulis(teks, x, y, z, o = {}) { const m = label(teks, { px: 44, ...o }); this.isi.add(m); m.position.set(x, y, z); this.tulisan.push({ m, u: 0, l: o.lama ?? 1.5, y, h: o.tinggi ?? 0.46 }) }

  // ---------- kejadian ----------
  ev(e) {
    const p = e.u !== undefined && this.D ? this.D.pusat(e.u) : [0, 0], k = this.koki.get(e.id), milikku = e.id === this.me
    if (e.k === 'balik') { if (this.aku) { Object.assign(this.s, { x: e.x, z: e.z, vx: 0, vz: 0, lesat: 0 }); if (this.aku.jatuh) { this.aku.jatuh = null; this.aku.lahir = this.t } } }
    else if (e.k === 'b') { if (k) k.angkat = this.t; this.cb.sfx?.(e.b, milikku ? 1 : 0.45) }
    else if (e.k === 'saji') { this.sembur(p[0], 1.1, p[1], 26, ['#ffd23d', '#fff3b0', '#ff9f1c'], { v: 3, s: 0.16, l: 0.9 }); this.tulis(`+Rp${e.uang + e.tip} rb`, p[0], 1.7, p[1], { bg: '#1c7a3e', tepi: '#fff', lama: 1.9 }); this.cb.sfx?.('saji'); if (milikku) this.cb.getar?.(30) }
    else if (e.k === 'salah') { const s = this.koki.get(e.id); if (s) this.tulis('Tidak ada yang pesan ini', s.x, 1.8, s.z, { bg: '#a3241a', px: 34, tinggi: 0.36 }); this.cb.sfx?.('tolak') }
    else if (e.k === 'pergi') this.cb.sfx?.('pergi')
    else if (e.k === 'pesan') this.cb.sfx?.('pesan')
    else if (e.k === 'matang') this.cb.sfx?.('matang')
    else if (e.k === 'api') { this.sembur(p[0], 1, p[1], 20, ['#ff6a1a', '#ffd23d'], { v: 2.6 }); this.goyang = 0.25; this.cb.sfx?.('api') }
    else if (e.k === 'padam') { this.sembur(p[0], 1, p[1], 16, '#eef6ff', { v: 1.2, s: 0.4, l: 1, naik: 0.6 }); this.cb.sfx?.('padam') }
    else if (e.k === 'terpotong') { const c = this.benda.get(`${e.u}b`); if (c) c.userData.lahir = this.t; this.sembur(p[0], 0.95, p[1], 9, '#ffe9b0', { v: 1.6, s: 0.09 }); this.cb.sfx?.('jadi') }
    else if (e.k === 'bersih') { this.sembur(p[0], 0.95, p[1], 10, ['#ffffff', '#bfe8ff'], { v: 1.2, s: 0.14, naik: -1 }); this.cb.sfx?.('bersih') }
    else if (e.k === 'lempar') { const m = new THREE.Mesh(geoBahan(e.b), this.mat); m.castShadow = true; this.isi.add(m); this.terbang.push({ m, e, u: 0 }); this.cb.sfx?.('lempar'); if (k) k.angkat = this.t }
    else if (e.k === 'tangkap') { if (k) { k.angkat = this.t; this.sembur(k.x, 1.1, k.z, 8, '#ffffff', { v: 1.4, s: 0.1 }) } this.cb.sfx?.('tangkap') }
    else if (e.k === 'celaka') { if (k) { k.jatuh = { t: this.t, k: e.apa, a: k.a }; this.balonkan(k, e.apa === 'kereta' ? 'Aduuuh!' : 'Tolooong!', 1.1) } this.cb.sfx?.(e.apa === 'kereta' ? 'tabrak' : 'jatuh'); if (milikku) { this.cb.getar?.([60, 40, 90]); this.bekerja = null; this.bidik = false } }
    else if (e.k === 'sapa') { if (k) this.balonkan(k, SAPAAN[e.n], 2.4); this.cb.sfx?.('sapa') }
    else if (e.k === 'awas') { if (e.apa === 'percik') this.lempari(e.u); this.cb.sfx?.(e.apa === 'kereta' ? 'peluit' : 'awas') }
    else if (e.k === 'kucing') this.cb.sfx?.(e.apa === 'usir' ? 'usir' : 'meong')
  }
  balonkan(k, teks, l) { buangSprite(k.balon); k.balon = label(teks, { px: 38, bg: '#ffffff', fg: '#1b1430', ekor: true }); const q = (this.qNama ?? 0.3) * 1.55; k.balon.scale.set(q * k.balon.userData.rasio, q, 1); k.balon.position.y = 1.5 + q * 1.1; k.balonT = this.t + l; k.g.add(k.balon) }
  /** bola lahar menuju meja sasaran */
  lempari(t) { if (t == null) return; const [x, z] = this.D.pusat(t); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false })); this.isi.add(m); this.terbang.push({ m, lahar: true, u: 0, e: { x: this.D.w / 2, z: -9, kx: x, kz: z, ms: this.D.acara.w * 1000 } }) }

  // ---------- kendali ----------
  kirim(a) { const s = this.s; this.kirimT = this.t; this.cb.kirim?.({ ...a, x: +s.x.toFixed(3), z: +s.z.toFixed(3), r: +s.r.toFixed(3), l: s.lesat > 0 ? 1 : 0 }) }
  get bebas() { return this.v?.phase === 'main' && this.aku && !this.aku.jatuh }
  ambil() {
    if (!this.bebas) return; const i = this.tuju, b = this.aku.p.bawa
    this.aku.angkat = this.t; this.bidik = false
    if (i?.n !== undefined && b == null) this.kirim({ a: 'ambil', n: i.n })
    else if (i?.t !== undefined && this.label.ambil) this.kirim({ a: 'ambil', p: i.t })
    else if (b != null && i?.t === undefined) this.kirim({ a: 'ambil' })
    else this.cb.sfx?.('tolak', 0.6)
    this.bekerja = null
  }
  /** tombol kerja ditekan (true) atau dilepas (false): memotong, mencuci, menyemprot, atau membidik lalu melempar */
  kerja(on) {
    if (!this.bebas) { this.bidik = false; return }
    const b = this.aku.p.bawa
    if (!on) { if (this.bidik) { this.bidik = false; this.lemparkan() } else if (b?.a) { this.bekerja = null; this.kirim({ a: 'henti' }) } return }
    if (typeof b === 'string') { this.bidik = true; this.bidikT = this.t; return }
    if (b?.a) { this.bekerja = { semprot: true }; this.mintaKerja = this.t; this.kirim({ a: 'kerja', p: this.tuju?.t ?? this.D.di(this.s.x, this.s.z) }); return }
    if (this.tuju?.t !== undefined && this.label.kerja) { this.bekerja = { t: this.tuju.t }; this.mintaKerja = this.t; this.kirim({ a: 'kerja', p: this.tuju.t }) }
    else this.cb.sfx?.('tolak', 0.6)
  }
  lemparkan() {
    // sedikit dibantu: diluruskan ke teman bertangan kosong yang hampir searah
    let r = this.s.r, j = 0.3
    for (const k of this.koki.values()) { if (k === this.aku || k.jatuh || k.p.bawa != null) continue; const d = Math.hypot(k.x - this.s.x, k.z - this.s.z); if (d < 1 || d > 5.6) continue; const a = Math.atan2(k.x - this.s.x, k.z - this.s.z), b = Math.abs(putar(0, a - this.s.r, 1)); if (b < j) { j = b; r = a } }
    this.s.r = r; this.kirim({ a: 'lempar' })
  }
  lesat() { if (!this.bebas || this.t < this.dinginLesat || this.bekerja?.t !== undefined) return; this.dinginLesat = this.t + 0.75; this.s.lesat = 0.17; if (this.mauT) this.s.r = Math.atan2(this.mau.x, this.mau.z); this.sembur(this.s.x, 0.12, this.s.z, 9, '#ffffff', { v: 1.3, s: 0.24, l: 0.45, naik: 0.3 }); this.cb.sfx?.('lesat') }

  gerak(dt) {
    const s = this.s, a = this.arah, c = Math.cos(this.yaw), n = Math.sin(this.yaw); let mau = { x: a.x * c + a.z * n, z: -a.x * n + a.z * c }
    this.mau = mau; this.mauT = Math.hypot(a.x, a.z) > 0.15
    const k = this.aku
    if (!this.bebas) { this.tuju = null; this.beri({ ambil: '', kerja: '', lempar: false }); return }
    if (this.bekerja?.t !== undefined) {
      // tetap bekerja selama tidak menjauh; menekan ke arah meja tidak menghentikannya
      const [x, z] = this.D.pusat(this.bekerja.t), dx = x - s.x, dz = z - s.z, l = Math.hypot(dx, dz) || 1
      if (this.mauT && (mau.x * dx + mau.z * dz) / l < 0.35 * Math.hypot(mau.x, mau.z)) { this.bekerja = null; this.kirim({ a: 'henti' }) } else { mau = { x: 0, z: 0 }; s.r = putar(s.r, Math.atan2(dx, dz), damp(18, dt)) }
    }
    if (this.bidik) { if (this.mauT) s.r = putar(s.r, Math.atan2(mau.x, mau.z), damp(14, dt)); if (this.t - this.bidikT > 0.16) mau = { x: 0, z: 0 } } // ditahan: berdiri diam sambil membidik
    const lain = []; for (const o of this.koki.values()) if (o !== k && !o.jatuh) lain.push([o.x, o.z])
    jalan(s, mau, dt, this.D, this.jam / 1000, lain)
    k.x = s.x; k.z = s.z; k.a = s.r
    const b = k.p.bawa, di = (t) => bisa({ c: this.D.c[t], buah: this.D.buah[t], p: this.sel.get(t), h: b, menu: this.v.menu })
    this.tuju = incar(s, this.D, this.v.lantai, (t) => { const l = di(t); return !!(l.ambil || l.kerja) })
    const l = this.tuju.n !== undefined ? bisa({ n: this.tuju.n, h: b, menu: this.v.menu }) : this.tuju.t !== undefined ? di(this.tuju.t) : bisa({ h: b, menu: this.v.menu }); if (b?.a) l.kerja = 'Semprot'
    this.beri(l)
    const q = `${s.x.toFixed(2)} ${s.z.toFixed(2)} ${s.r.toFixed(1)}`
    if (this.t - this.kirimT > 0.049 && q !== this.terkirim) { this.terkirim = q; this.kirim({ a: 'g' }) }
    if (this.bekerja?.semprot) this.semprot(k, dt)
  }
  beri(l) { this.label = l; const k = `${l.ambil}|${l.kerja}|${l.lempar}`; if (k !== this.labelK) { this.labelK = k; this.cb.tombol?.({ ...l }) } }
  semprot(k, dt) { const sx = Math.sin(k.a), sz = Math.cos(k.a); for (let i = 0; i < 3; i++) if (Math.random() < dt * 40) this.butiran(k.x + sx * 0.6, 0.75, k.z + sz * 0.6, sx * 4 + acak(0.9), 0.5 + acak(0.5), sz * 4 + acak(0.9), { s: 0.3, w: '#f4faff', a: 0.75, l: 0.5, naik: 0 }); if (this.t - (this.ss ?? 0) > 0.28) { this.ss = this.t; this.cb.sfx?.('semprot', 0.8) } }

  gambarLain() {
    const T = this.jam - TUNDA, b = this.buf; if (!b.length) return
    let i = b.length - 1; while (i > 0 && b[i].j > T) i--
    const A = b[i], B = b[i + 1] ?? A, u = B === A ? 1 : clamp((T - A.j) / (B.j - A.j), 0, 1), mb = new Map(B.p.map((q) => [q[0], q]))
    for (const q of A.p) {
      const k = this.koki.get(q[0]); if (!k) continue
      const r = mb.get(q[0]) ?? q, jauh = Math.hypot(r[1] - q[1], r[2] - q[2]) > 2, f = jauh ? r : q
      if (k.p.id === this.me) { continue }
      k.x = jauh ? f[1] : q[1] + (r[1] - q[1]) * u; k.z = jauh ? f[2] : q[2] + (r[2] - q[2]) * u; k.aT = putar(q[3], r[3], u)
      if (k.jatuh && !(r[4] & 4) && this.t - k.jatuh.t > 0.9) { k.jatuh = null; k.lahir = this.t }
      k.lari = r[4] & 2
    }
    const a = A.c, c = B.c ?? a
    if (a && !this.kucing) { const g = new THREE.Group(), x = geoKoki(1, '#fff', false), bd = new THREE.Group(); bd.scale.setScalar(0.44); bd.position.y = 0.33; for (const y of [x.badan, ...x.kaki]) { const m = new THREE.Mesh(y, this.mat); m.castShadow = true; bd.add(m) } g.add(bd); this.isi.add(g); this.kucing = { g, bd, f: 0, b: null } }
    const q = this.kucing; if (!q) return
    q.g.visible = !!a; if (!a) return
    const x = a[0] + (c[0] - a[0]) * u, z = a[1] + (c[1] - a[1]) * u, l = Math.hypot(c[0] - a[0], c[1] - a[1]) > 0.005; q.g.position.set(x, 0, z); q.g.rotation.y = putar(a[2], c[2], u)
    if (l) q.f = this.t * 17; q.bd.children.slice(1).forEach((m, i) => (m.position.z = l ? Math.sin(q.f + i * PI) * 0.16 : 0)); q.bd.position.y = 0.33 + (l ? Math.abs(Math.sin(q.f)) * 0.05 : 0)
    if (q.b !== a[3]) { q.b = a[3]; q.m?.removeFromParent(); q.m = null; if (a[3]) { q.m = new THREE.Mesh(geoBahan(a[3]), this.mat); q.m.position.set(0, 0.28, 0.42); q.m.scale.setScalar(0.8); q.g.add(q.m) } }
  }
  gambarKoki(dt) {
    for (const k of this.koki.values()) {
      const g = k.g, aku = k === this.aku
      if (!aku) k.a = putar(k.a, k.aT ?? k.a, damp(18, dt))
      const v = Math.hypot(k.x - (k.px ?? k.x), k.z - (k.pz ?? k.z)) / Math.max(dt, 0.001); k.px = k.x; k.pz = k.z; k.laju += ((v > 20 ? 0 : v) - k.laju) * damp(14, dt)
      const u = clamp(k.laju / 4.3, 0, 1.3); k.fase += dt * (6 + 11 * u) * (u > 0.06 ? 1 : 0); const f = k.fase, kerja = k.p.kerja != null || (aku && !!this.bekerja)
      g.visible = true; g.position.set(k.x, 0, k.z); g.rotation.set(0, k.a, 0); g.scale.setScalar(1)
      k.badan.rotation.set(Math.min(0.16, u * 0.12), 0, Math.sin(f) * 0.07 * u)
      const angkat = clamp(-Math.cos(k.a - this.yaw), 0, 1), tg = k.m[3]; tg.visible = !!k.pegang || kerja // tangan hanya keluar saat membawa atau bekerja
      tg.rotation.x = k.pegang ? -1.15 * angkat : -0.15 - Math.abs(Math.sin(this.t * 13 + k.x)) * 0.5
      k.badan.position.y = 0.43 + Math.abs(Math.sin(f)) * 0.06 * u + (kerja && !k.p.bawa ? Math.abs(Math.sin(this.t * 11)) * 0.04 : Math.sin(this.t * 2.4 + k.x) * 0.012)
      for (const [i, m] of [[0, k.m[1]], [1, k.m[2]]]) m.position.set(0, Math.max(0, Math.cos(f + i * PI)) * 0.1 * u, Math.sin(f + i * PI) * 0.2 * u)
      if (k.lari && Math.random() < dt * 22) this.butiran(k.x, 0.1, k.z, acak(0.5), 0.5, acak(0.5), { s: 0.24, w: '#ffffff', a: 0.5, l: 0.45, naik: 0.2 })
      const ang = clamp((this.t - (k.angkat ?? -9)) / 0.18, 0, 1); if (k.pegang) { k.pegang.position.y = 0.52 + 0.42 * clamp(-Math.cos(k.a - this.yaw), 0, 1) + /* membelakangi kamera: diangkat supaya tetap terlihat */ Math.sin(ang * PI) * 0.14 + Math.abs(Math.sin(f)) * 0.03 * u } k.badan.scale.set(SKALA * (1 + Math.sin(ang * PI) * 0.06), SKALA * (1 - Math.sin(ang * PI) * 0.08), SKALA)
      if (kerja && k.p.bawa?.a && !aku) this.semprot(k, dt)
      const l = this.t - k.lahir; if (l < 0.5) { const q = l / 0.5; g.position.y = (1 - q) ** 2 * 1.6; g.scale.setScalar(0.5 + 0.5 * q) }
      if (k.jatuh) { const q = this.t - k.jatuh.t; if (k.jatuh.k === 'kereta') { g.position.set(k.x + q * 2.5, Math.max(0, q * 7 - q * q * 8), k.z - q * 2); g.rotation.set(q * 9, k.a, q * 6) } else { g.position.y = -q * q * 5; g.rotation.set(q * 4, k.a + q * 7, 0); g.scale.setScalar(Math.max(0.2, 1 - q * 0.7)) } if (q > 0.95) g.visible = false }
      // nama dan balon tidak ikut berputar
      k.nama.visible = !k.jatuh; k.nama.position.y = 1.42 + (k.pegang ? 0.42 * clamp(-Math.cos(k.a - this.yaw), 0, 1) : 0); if (k.balon && this.t > k.balonT) { buangSprite(k.balon); k.balon = null }
    }
    // pisau di tangan yang sedang memotong
    let pisau = null; for (const k of this.koki.values()) { const t = k.p.kerja; if (t == null || this.D.c[t] !== 'T') { if (t != null && this.D.c[t] === 'C' && !k.p.bawa) { const [x, z] = this.D.pusat(t); if (Math.random() < dt * 14) this.butiran(x + acak(0.3), 0.85, z + acak(0.3), acak(0.3), 0.9, acak(0.3), { s: 0.16, w: Math.random() < 0.5 ? '#ffffff' : '#a8dcff', a: 0.8, l: 0.6, naik: -1 }); if (this.t - (this.sc ?? 0) > 0.55) { this.sc = this.t; this.cb.sfx?.('gosok', 0.8) } } continue } pisau = t
      if (this.t - (k.cacah ?? 0) > 0.24) { k.cacah = this.t; const [x, z] = this.D.pusat(t); this.cb.sfx?.('potong', k === this.aku ? 1 : 0.5); this.butiran(x, 0.95, z, acak(0.9), 1.3, acak(0.9), { s: 0.08, w: '#fff0c8', a: 1, l: 0.4, naik: -5 }) } }
    if (pisau !== null) { const [x, z] = this.D.pusat(pisau); this.pisau.position.set(x + Math.sin(this.t * 3) * 0.1, TINGGI + 0.24 + Math.abs(Math.sin(this.t * 13)) * 0.2, z); this.pisau.rotation.y = this.yaw + 0.5; if (!this.pisau.parent) this.isi.add(this.pisau) } else this.pisau.removeFromParent()
  }
  gambarBantu() {
    const t = this.tuju, guna = t && (this.label.ambil || this.label.kerja), kd = 0.55 + 0.45 * Math.sin(this.t * 7)
    this.bingkai.visible = t?.t !== undefined; if (this.bingkai.visible) { const [x, z] = this.D.pusat(t.t); this.bingkai.position.set(x, TINGGI + 0.03, z) } this.mBingkai.color.set(guna ? '#fff27a' : '#ffffff'); this.mBingkai.opacity = guna ? 0.7 + 0.3 * kd : 0.35
    const n = t?.n !== undefined && this.v.lantai.find((l) => l.id === t.n); this.lingkar.visible = !!n; if (n) this.lingkar.position.set(n.x, 0.05, n.z)
    this.panah.visible = !!this.bidik; if (this.bidik) { this.panah.position.set(this.s.x, 0.12, this.s.z); this.panah.rotation.y = this.s.r }
    const s = this.v.sasaran; this.bingkaiApi.visible = s != null && this.v.phase === 'main'; if (s != null) { const [x, z] = this.D.pusat(s); this.bingkaiApi.position.set(x, TINGGI + 0.06, z); this.bingkaiApi.material.opacity = 0.4 + 0.6 * kd; this.bingkaiApi.scale.setScalar(1 + 0.08 * kd) }
    // panah kecil di atas alat yang cocok
    let i = 0; const h = this.bebas ? this.aku.p.bawa : null, tunjuk = (f) => this.D.c.forEach((c, u) => { if (i >= 8 || u === t?.t || !f(c, this.sel.get(u) ?? {})) return; const [x, z] = this.D.pusat(u); M.compose(V.set(x, TINGGI + 0.62 + 0.09 * Math.sin(this.t * 6), z), this.cam.quaternion, S.setScalar(1.15)); this.tuding.setMatrixAt(i++, M) })
    if (typeof h === 'string' && OLAH[h]) { const alat = OLAH[h].map((o) => o[0]); tunjuk((c, p) => alat.includes(c) && p.b === undefined && !p.f) }
    else if (h?.k) tunjuk((c) => c === 'C')
    else if (h?.p?.length && this.v.pesanan.some((o) => { const isi = this.v.menu.find((m) => m.id === o.m)?.isi ?? []; return isi.length === h.p.length && [...isi].sort().join() === [...h.p].sort().join() })) tunjuk((c) => c === 'S')
    this.tuding.count = i; this.tuding.instanceMatrix.needsUpdate = true
  }

  // ---------- kamera ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    const pr = Math.min(this.pr, Math.sqrt((this.low ? 1.7e6 : 3.8e6) / (w * h))) * this.mutuLayar; this.r.setPixelRatio(pr); this.r.setSize(w, h, false)
    if (!this.D) return
    const c = this.cam, D = this.D, tegak = w < h * 0.86, e = this.tepi, naik = (tegak ? 62 : 57) * PI / 180; this.yaw = tegak ? PI / 2 : 0
    c.aspect = w / h; c.fov = 27; c.clearViewOffset(); c.updateProjectionMatrix()
    const pusat = new THREE.Vector3((D.w - 1) / 2, 0.2, (D.h - 1) / 2), arah = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(naik), Math.sin(naik), Math.cos(this.yaw) * Math.cos(naik)), sudut = []
    for (const x of [-0.6, D.w - 0.4]) for (const z of [-0.6, D.h - 0.4]) for (const y of [0, 0.95]) sudut.push([x, y, z])
    const lebar = Math.max(80, w - e.kiri - e.kanan), tinggi = Math.max(80, h - e.atas - e.bawah); let lo = 6, hi = 100, kotak
    const ukur = (d) => { c.position.copy(pusat).addScaledVector(arah, d); c.lookAt(pusat); c.updateMatrixWorld(); let a = [1e9, 1e9, -1e9, -1e9]; for (const q of sudut) { V.set(...q).project(c); const x = (V.x * 0.5 + 0.5) * w, y = (0.5 - V.y * 0.5) * h; a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)] } return a }
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; kotak = ukur(m); if (kotak[2] - kotak[0] <= lebar && kotak[3] - kotak[1] <= tinggi) hi = m; else lo = m }
    kotak = ukur(hi); this.jarak = hi; this.dasar = c.position.clone()
    const gx = (kotak[0] + kotak[2]) / 2 - (e.kiri + lebar / 2), gy = (kotak[1] + kotak[3]) / 2 - (e.atas + tinggi / 2); c.setViewOffset(w, h, gx, gy, w, h); c.updateProjectionMatrix()
    this.butir.material.uniforms.skala.value = (h * pr) / (2 * Math.tan((c.fov * PI) / 360))
    const [n, f] = this.dp.kabut; this.rupa.U.uJauh.value.set(hi + Math.max(3, n - 22), hi + f - 12); this.rupa.U.uLayar.value.set(1 / (w * pr), 1 / (h * pr)); this.rupa.U.uSkala.value = this.butir.material.uniforms.skala.value
    for (const k of this.koki.values()) { const q = clamp((22 * hi) / (h * 1.9), 0.2, 0.44); k.nama.scale.set(q * k.nama.userData.rasio, q, 1); this.qNama = q }
  }
  /** perangkat yang kewalahan: ketajaman diturunkan sedikit demi sedikit, dan dinaikkan lagi bila lama lancar. Kalau menurunkannya tidak menolong (layar 30 Hz, mode hemat daya), dikembalikan dan tidak dicoba lagi. */
  atur(dt) {
    const q = this.hitung; if (dt > 0.09 || q.kunci) return // tersendat sekali (pindah tab, memuat) tidak dihitung
    q.n++; q.t += dt; if (q.n < 50) return
    const r = q.t / q.n, ganti = (m) => { this.mutuLayar = m; this.resize() }; q.n = q.t = 0
    if (q.dulu) { const gagal = r > q.dulu * 0.93; q.dulu = 0; if (gagal) { q.kunci = true; return ganti(q.asal) } }
    if (r > 0.0215) { q.baik = 0; if (++q.lama >= 2 && this.mutuLayar > 0.6) { q.lama = 0; q.turun = (q.turun ?? 0) + 1; q.dulu = r; q.asal = this.mutuLayar; ganti(Math.max(0.6, this.mutuLayar * 0.8)) } }
    else { q.lama = 0; if (r < 0.0175 && this.mutuLayar < 1 && ++q.baik > 12 * q.turun) { q.baik = 0; ganti(Math.min(1, this.mutuLayar / 0.8)) } }
  }
  setTepi(e) { if (['atas', 'bawah', 'kiri', 'kanan'].every((k) => Math.abs(this.tepi[k] - e[k]) < 1)) return; this.tepi = e; this.resize() }

  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    if (document.visibilityState !== 'visible' || !this.v || this.tertutup) { this.last = now; return }
    // HP berlayar 120 Hz cukup 60 gambar per detik (hemat baterai); di luar permainan 30 sudah mulus
    const jeda = this.v.phase !== 'main' ? 31 : this.low ? 10.5 : 0; if (now - this.last < jeda) return
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now; if (jeda < 20) this.atur(dt)
    this.t += dt
    if (this.aku) this.gerak(dt)
    this.gambarLain(); this.gambarKoki(dt)
    for (const m of this.benda.values()) { const u = (this.t - m.userData.lahir) / 0.22; if (u < 1) m.scale.setScalar(m.userData.s * (1 + Math.sin(u * PI) * 0.22)) }
    this.gambarTanda(dt); this.gambarBantu()
    this.terbang = this.terbang.filter((f) => {
      f.u += (dt * 1000) / f.e.ms; const u = f.u, { x, z, kx, kz } = f.e
      if (u >= 1) { f.m.removeFromParent(); if (f.lahar) { f.m.geometry.dispose(); f.m.material.dispose() } return false }
      const y0 = f.lahar ? 4 : 0.7, y1 = f.lahar || f.e.meja ? 0.8 : 0.1; f.m.position.set(x + (kx - x) * u, y0 + (y1 - y0) * u + Math.sin(u * PI) * (f.lahar ? 5 : 0.9), z + (kz - z) * u); f.m.rotation.set(u * 7, u * 5, 0)
      if (f.lahar && Math.random() < dt * 40) this.butiran(f.m.position.x, f.m.position.y, f.m.position.z, acak(0.3), 0.2, acak(0.3), { s: 0.36, w: '#ff9a3a', a: 0.8, l: 0.5 })
      return true
    })
    this.tulisan = this.tulisan.filter((q) => { q.u += dt / q.l; if (q.u >= 1) { buangSprite(q.m); return false } const k = q.u < 0.12 ? q.u / 0.12 : 1; q.m.scale.set(q.h * q.m.userData.rasio * k, q.h * k, 1); q.m.position.y = q.y + q.u * 0.7; q.m.material.opacity = q.u > 0.75 ? (1 - q.u) * 4 : 1; return true })
    this.gambarButir()
    const gelap = this.dp.langkah(this.t, this.jam / 1000, dt, this.calm), U = this.rupa.U; this.gelap = gelap; U.uSenter.value.set(this.s.x, 2.1, this.s.z, this.aku ? gelap * 2.6 : 0)
    if (gelap > 0 || this.latarGelap) { this.scene.background.copy(this.langit).multiplyScalar(1 - gelap * 0.85); U.uKabut.value.copy(this.scene.background); this.latarGelap = gelap > 0 }
    this.goyang = Math.max(0, this.goyang - dt); const g = this.calm ? 0 : this.goyang * 0.35; this.cam.position.copy(this.dasar); this.cam.position.x += acak(g); this.cam.position.y += acak(g)
    this.r.shadowMap.needsUpdate = !this.low || this.bingkaiKe++ % 2 === 0 // di HP bayangan cukup diperbarui selang-seling
    this.r.render(this.scene, this.cam)
  }
  get acara() { const a = this.D.acara; return { k: a.k, ...fase(a, this.jam / 1000) } }
  dispose() {
    cancelAnimationFrame(this.raf); this.intip.disconnect(); this.cb.latar?.(0, 0)
    for (const k of this.koki.values()) this.buangKoki(k); for (const t of this.tanda.values()) this.buangTanda(t); this.tulisan.forEach((t) => buangSprite(t.m))
    for (const m of [this.bingkai, this.bingkaiApi, this.lingkar, this.panah, this.tuding, this.butir, this.bar, this.api]) { m.geometry.dispose(); m.material.dispose() }
    this.pisau.geometry.dispose(); this.bar.dispose(); this.api.dispose(); this.gBayang?.dispose(); this.mBayang?.dispose(); this.rupa.dispose(); Object.values(this.ikon).forEach((t) => t.dispose()); this.tuding.dispose()
    this.dp?.dispose(); this.r.dispose(); this.r.forceContextLoss()
  }
}
