// Mesin Mahyong 3D. Server hanya mengirim keadaan meja (tanpa nomor ubin, supaya tidak ada yang bocor), jadi mesin ini
// mencocokkan 144 ubin yang sudah ada di meja ke tempat barunya lalu menganimasikan perpindahannya.
// Tangan sendiri menempel di kamera (ruang 'kamera') supaya selalu besar dan mudah disentuh; sisanya di ruang dunia.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buatMeja } from './mahyongMeja.js'
import { gambarUbin, warnaDasar, NAMA } from './mahyongUbin.js'

export { NAMA }
const PI = Math.PI, L = 1, T = 1.36, D = 0.82, N = 144
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), MI = new THREE.Matrix4(), C = new THREE.Color()
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)
const putar = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a)
const BUKA = putar(X, -PI / 2), TUTUP = putar(X, PI / 2) // muka ke atas / ke bawah
const SISI = [0, 1, 2, 3].map((s) => putar(Y, (s * PI) / 2))
const halus = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const goyang = (n) => ((Math.sin(n * 127.1) * 43758.5453) % 1) * 0.5 // acak tapi tetap per tempat

// ---------- gambar ubin untuk tombol & papan hasil ----------
const urls = new Map()
export function ubinURL(k, sudut = true) {
  const id = k + (sudut ? 's' : '')
  if (!urls.has(id)) {
    const c = document.createElement('canvas')
    c.width = 100; c.height = 136
    const g = c.getContext('2d')
    g.fillStyle = warnaDasar(); g.fillRect(0, 0, 100, 136)
    gambarUbin(g, k, 100, 136, sudut)
    urls.set(id, c.toDataURL())
  }
  return urls.get(id)
}
function atlas(low, sudut) {
  const w = low ? 128 : 256, h = low ? 170 : 340, c = document.createElement('canvas')
  c.width = c.height = w * 8
  const g = c.getContext('2d')
  g.fillStyle = warnaDasar(); g.fillRect(0, 0, w * 8, w * 8)
  for (let k = 0; k < 42; k++) { g.save(); g.translate((k % 8) * w, Math.floor(k / 8) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); gambarUbin(g, k, w, h, sudut); g.restore() }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** satu bahan untuk semua ubin: punggung giok, badan gading, muka dari atlas menurut aK (-1 = polos) */
function bahanUbin(map) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, envMapIntensity: 0.6 })
  m.userData.uA = { value: map }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uA: m.userData.uA, gading: { value: new THREE.Color(warnaDasar()) }, giok: { value: new THREE.Color('#0f8f6a') } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; varying float vK; varying vec3 vO; varying float vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vO = position; vM = normal.z;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK; varying vec3 vO; varying float vM; uniform sampler2D uA; uniform vec3 gading, giok;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float sm = smoothstep(-.135, -.115, vO.z);
      vec3 dasarU = mix(giok, gading, sm) * (1. - .35 * (1. - smoothstep(.0, .03, abs(vO.z + .125))));
      vec2 fU = vec2(vO.x / ${L.toFixed(3)} + .5, .5 - vO.y / ${T.toFixed(3)});
      vec2 aU = vec2(mod(vK + .5, 8.) - .5 + clamp(fU.x, .01, .99), floor((vK + .5) / 8.) + clamp(fU.y, .01, .99)) * vec2(.125, .166016);
      vec3 mukaU = textureGrad(uA, vec2(aU.x, 1. - aU.y), dFdx(vec2(fU.x, -fU.y)) * vec2(.125, .166016), dFdy(vec2(fU.x, -fU.y)) * vec2(.125, .166016)).rgb;
      if (vK > -.5 && vM > .9) dasarU = mukaU;
      diffuseColor.rgb *= dasarU;`)
      // muka dibuat kusam: pantulan lampu di atas tinta membuat gambarnya pucat
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vK > -.5 && vM > .9) roughnessFactor = .92;')
  }
  return m
}

export class MahyongEngine {
  constructor(canvas, cb = {}, { sudut = true } = {}) {
    this.canvas = canvas; this.cb = cb // sfx(nama), pilih(kind|null), buang(kind), jangkar(daftar)
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFSoftShadowMap
    r.toneMapping = THREE.ACESFilmicToneMapping
    this.pr = Math.min(devicePixelRatio || 1, 2)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(30, 1, 1, 300)
    this.meja = buatMeja({ low: this.low })
    this.scene.add(this.meja.group)
    this.scene.background = this.meja.latar
    this.meja.lampu(this.scene, r)

    const geo = new RoundedBoxGeometry(L, T, D, this.low ? 2 : 3, 0.09)
    this.tex = atlas(this.low, sudut)
    this.mat = bahanUbin(this.tex)
    // dua kelompok: ubin meja membayangi meja, ubin tangan sendiri (dekat kamera) tidak
    this.im = [0, 1].map((k) => {
      const g = geo.clone(), im = new THREE.InstancedMesh(g, this.mat, N)
      g.setAttribute('aK', (im.aK = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)))
      im.setColorAt(0, C.set('#fff'))
      im.frustumCulled = false
      im.castShadow = im.receiveShadow = !k
      im.count = 0
      this.scene.add(im)
      return im
    })
    this.cincin = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.13, 4, 1), new THREE.MeshBasicMaterial({ color: '#ffd23d', transparent: true, depthWrite: false }))
    this.cincin.geometry.rotateZ(PI / 4).scale(1, T * 0.93, 1)
    this.cincin.visible = false
    this.scene.add(this.cincin)
    this.emas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }), 90)
    this.emas.frustumCulled = false; this.emas.visible = false; this.emasT = 9
    this.scene.add(this.emas)

    this.ubin = Array.from({ length: N }, (_, i) => ({ i, k: -1, zona: 'w', kursi: 0, urut: i, kunci: '', ruang: 'dunia', p: new THREE.Vector3(0, -6, 0), q: TUTUP.clone(), s: 1, antre: [], angkat: 0 }))
    this.t = 0; this.last = 0; this.no = null; this.me = 0; this.pilih = null; this.fokus = null; this.dekat = 0; this.zum = false; this.zumK = 0; this.rakN = [0, 0, 0, 0]; this.kon = 0; this.acara = []; this.gerak = 1; this.lewati = 0
    this.resize()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  async init() { await this.r.compileAsync(this.scene, this.cam) }

  // ---------- tata letak ----------
  sisi(i) { return (i - this.me + 4) % 4 }
  dunia(s, x, y, z, q) { return { ruang: 'dunia', p: new THREE.Vector3(x, y, z).applyQuaternion(SISI[s]), q: SISI[s].clone().multiply(q), s: 1 } }
  /** tumpukan ke-n dari titik potong tembok, searah jarum jam */
  poseDinding(n, atas, v) {
    const jml = v.dadu[0] + v.dadu[1] + v.dadu[2], g = (n + jml) % 72
    const s = (this.sisi((v.bandar + jml - 1) % 4) - Math.floor(((n + jml) % 72) / 18) + 8) % 4
    return this.dunia(s, 7.9 - (g % 18), D / 2 + (atas ? D : 0), 9.95, TUTUP)
  }
  poseTangan(j, n, baru) {
    const { W, H, tegak } = this.hud, utama = n - (baru ? 1 : 0)
    const dua = tegak && n > 8, per = dua ? Math.ceil((n + (n % 2)) / 2) : n
    const s = dua || tegak ? Math.min((W * 0.95) / 7.5, (H * 0.105) / T) : Math.min((W * 0.94) / 14.6, (H * 0.15) / T)
    const baris = dua && j >= per ? 1 : 0, kol = j - baris * per, isi = baris ? n - per : Math.min(per, n)
    const celah = baru && j === n - 1 ? 0.3 : 0, lebar = isi + (baru && (!dua || baris) ? 0.3 : 0)
    const x = (kol + 0.5 - lebar / 2 + celah) * s * 1.015, y = -H / 2 + s * T * (0.62 + (dua && !baris ? 1.05 : 0))
    return { ruang: 'kamera', p: new THREE.Vector3(x, y, -this.jarakTangan + (dua && !baris ? -0.05 : 0)), q: putar(X, -0.16), s, utama }
  }
  tempat(v) {
    const out = [], hasil = v.phase === 'show' || v.phase === 'over', ekor = new Set()
    for (let b = 0; b < v.ekor; b++) ekor.add((71 - (b >> 1)) * 2 + (b & 1))
    const sisa = Array.from({ length: N }, (_, f) => f).filter((f) => !ekor.has(f))
    for (const f of sisa.slice(sisa.length - v.sisa)) out.push({ zona: 'w', kursi: 0, urut: f, k: -1, kunci: 'w' + f, ...this.poseDinding(f >> 1, !(f & 1), v) })
    v.players.forEach((p, i) => {
      const s = this.sisi(i), saya = i === this.saya
      p.buang.forEach((k, j) => {
        const b = Math.min(3, Math.floor(j / 6)), kol = j - b * 6, w = this.dunia(s, -2.55 + kol * 1.03, D / 2, 3.95 + b * 1.41, BUKA), a = goyang(j * 7 + i * 31)
        w.q.multiply(putar(new THREE.Vector3(0, 0, 1), a * 0.07)); w.p.x += a * 0.05
        out.push({ zona: 'd', kursi: i, urut: j, k, kunci: `d${i}_${j}`, ...w })
      })
      p.bunga.forEach((k, j) => out.push({ zona: 'f', kursi: i, urut: j, k, kunci: `f${i}_${j}`, ...this.dunia(s, 13.1 - (p.bunga.length - 1 - j) * 1.02, D / 2, 11.5, BUKA) }))
      let x = 13.9
      p.melds.forEach((m, a) => {
        const l = m.k === 'chow' ? [m.t, m.t + 1, m.t + 2] : Array(m.k === 'kong' ? 4 : 3).fill(m.t ?? -1)
        l.forEach((k, j) => {
          const tutup = m.t === null || (!m.buka && !hasil && j !== 3), atas = j === 3
          out.push({ zona: 'm', kursi: i, urut: a * 4 + j, k, kunci: `m${i}_${a}_${j}`, ...this.dunia(s, x - 2.5 + (atas ? 1 : j) * 1.01, D / 2 + (atas ? D : 0), 12.98, tutup ? TUTUP : BUKA) })
        })
        x -= 3.22
      })
      // tangan
      let l = p.tangan ? [...p.tangan] : Array(p.n).fill(-1), baru = false
      const w = hasil && v.hasil?.menang === i ? v.hasil.t : saya && v.baru != null ? v.baru : null
      if (w !== null && p.tangan) { l.splice(l.indexOf(w), 1); l.push(w); baru = true } else if (!p.tangan) baru = l.length % 3 === 2
      l.forEach((k, j) => {
        const lepas = baru && j === l.length - 1 ? 0.35 : 0, x0 = (p.melds.length ? -8.4 : -l.length / 2) + 0.5 + j * 1.01 + lepas
        const pose = p.tangan && hasil ? this.dunia(s, x0, D / 2, 12.98, BUKA) : saya ? this.poseTangan(j, l.length, baru) : this.dunia(s, x0, T / 2, 13.1, putar(X, -0.06))
        out.push({ zona: 'h', kursi: i, urut: j, k, kunci: `h${i}_${j}`, baru: baru && j === l.length - 1, ...pose })
      })
    })
    return out
  }

  // ---------- keadaan baru dari server ----------
  /** saya = kursi pemain ini, atau -1 kalau menonton */
  set(v, saya) {
    this.saya = saya
    this.me = Math.max(0, saya)
    const M_ = this.meja, ganti = v.no !== this.no, awal = this.no === null
    const lama = this.v
    this.v = v
    this.batas = performance.now() + v.left_ms
    v.players.forEach((p, i) => M_.papan(this.sisi(i), { nama: p.name, poin: p.score, angin: 'TSBU'[p.angin], dealer: i === v.bandar }))
    M_.tengah({ ronde: v.ronde, sisa: v.sisa })
    this.fokus = v.phase === 'show' && v.hasil?.menang != null ? this.sisi(v.hasil.menang) : null
    if (ganti) {
      this.no = v.no; this.pilih = null; this.klik = null
      const lamaBagi = awal ? 5.4 : 7
      const k = v.phase === 'deal' ? Math.min(1, (v.left_ms / 1000 - 0.25) / lamaBagi) : 0
      if (k > 0.6 && !this.calm) this.bagi(v, awal, k)
      else this.taruhLangsung(v)
    } else this.pindah(v, lama)
    if (v.phase === 'show' && lama?.phase !== 'show' && lama?.no === v.no) {
      if (v.hasil.menang != null) { this.jadwal(0.55, () => this.taburEmas(this.sisi(v.hasil.menang))) }
    }
    this.rapikanPilihan()
    this.gerak = 1
  }
  isi(u, o) { u.zona = o.zona; u.kursi = o.kursi; u.urut = o.urut; u.kunci = o.kunci; u.baru = o.baru }
  taruhLangsung(v) {
    this.acara.length = 0; this.rakN.fill(0); this.kon = 0
    this.tempat(v).forEach((o, i) => { const u = this.ubin[i]; if (!u) return; this.isi(u, o); u.tujuan = o; u.naik = false; u.k = o.k; u.ruang = o.ruang; u.p.copy(o.p); u.q.copy(o.q); u.s = o.s; u.antre.length = 0 })
  }
  gerakkan(u, o, tunda, lama, lengkung, x = {}) { u.antre.push({ t0: this.t + tunda, d: lama, p: o.p, q: o.q, s: o.s, ruang: o.ruang, k: o.k, lengkung, ...x }) }
  jadwal(tunda, f) { this.acara.push([this.t + tunda, f]) }

  pindah(v) {
    const T_ = this.tempat(v), sisa = new Map(this.ubin.map((u) => [u.i, u])), cocok = [] // [ubin, tempat]
    const pakai = (u, o) => { sisa.delete(u.i); cocok.push([u, o]) }
    const kunci = new Map(this.ubin.map((u) => [u.kunci, u]))
    let kosong = []
    for (const o of T_) {
      const u = o.zona !== 'h' && kunci.get(o.kunci)
      if (u && sisa.has(u.i) && (u.k === o.k || o.k < 0 || u.k < 0)) pakai(u, o)
      else kosong.push(o)
    }
    const cari = (f) => { for (const u of sisa.values()) if (f(u)) return u }
    const tangan = (i) => [...sisa.values()].filter((u) => u.zona === 'h' && u.kursi === i).sort((a, b) => a.urut - b.urut)
    const dariTangan = (i, k) => {
      const h = tangan(i), sama = h.filter((u) => u.k === k)
      if (i === this.saya && sama.length) return sama.includes(this.klik) ? this.klik : sama.at(-1)
      return h.length ? h[Math.random() < 0.4 ? h.length - 1 : Math.floor(Math.random() * h.length)] : null
    }
    // meja dulu (buangan, set, bunga), baru tangan, terakhir tembok
    for (const z of ['m', 'd', 'f']) for (const o of kosong.filter((x) => x.zona === z)) {
      const u = (z === 'm' && cari((u) => u.zona === 'd' && u.k === o.k)) || (z !== 'f' && dariTangan(o.kursi, o.k)) || cari((u) => u.zona === 'w') || cari(() => true)
      if (u) pakai(u, o)
    }
    for (let i = 0; i < 4; i++) {
      let h = tangan(i), perlu = kosong.filter((x) => x.zona === 'h' && x.kursi === i)
      if (i === this.saya || (v.players[i].tangan && h.some((u) => u.k >= 0))) {
        perlu = perlu.filter((o) => { const u = h.find((u) => u.k === o.k); if (!u) return true; h = h.filter((x) => x !== u); pakai(u, o); return false })
      }
      perlu.forEach((o, j) => {
        const u = (h.length > j && h[j]) || cari((u) => u.zona === 'd' || (u.zona === 'm' && o.k === u.k)) || cari((u) => u.zona === 'w') || cari(() => true)
        if (u) pakai(u, o)
      })
    }
    for (const o of kosong.filter((x) => x.zona === 'w')) { const u = cari((u) => u.zona === 'w') || cari(() => true); if (u) pakai(u, o) }
    this.klik = null

    const adaBuang = cocok.some(([u, o]) => u.zona !== o.zona && (o.zona === 'd' || o.zona === 'm')), adaBunga = cocok.some(([u, o]) => u.zona !== o.zona && o.zona === 'f')
    const hasil = v.phase === 'show'
    let nb = 0
    for (const [u, o] of cocok) {
      const dari = u.zona, tetap = u.kunci === o.kunci && u.tujuan && u.tujuan.p.distanceToSquared(o.p) < 1e-4 && u.tujuan.q.angleTo(o.q) < 0.01 && u.tujuan.ruang === o.ruang
      this.isi(u, o)
      if (tetap && (u.k === o.k || o.k < 0)) continue
      u.tujuan = o
      u.antre.length = 0
      if (dari === o.zona) {
        if (hasil && o.zona === 'h') { this.gerakkan(u, o, 0.35 + o.urut * 0.035, 0.34, 0.5, o.urut === 0 ? { bunyi: 'rebah' } : {}); continue }
        this.gerakkan(u, o, dari === 'h' ? 0.12 : 0, 0.26, u.ruang === 'kamera' ? 0 : 0.2)
      } else if (o.zona === 'd') this.gerakkan(u, o, 0, 0.36, 1.5, { tiba: 'taruh' })
      else if (o.zona === 'm') this.gerakkan(u, o, 0.03 * (o.urut % 4), 0.44, 2, o.urut % 4 === 2 ? { tiba: 'set' } : {})
      else if (o.zona === 'f') this.gerakkan(u, o, (adaBuang ? 0.45 : 0.05) + nb++ * 0.22, 0.42, 2, { bunyi: 'bunga' })
      else if (o.zona === 'h') this.gerakkan(u, o, (hasil ? 0.1 : adaBuang ? 0.45 : 0.05) + (adaBunga ? 0.4 : 0), 0.42, u.ruang === o.ruang ? 1.6 : 0.6, { bunyi: 'ambil' })
      else this.gerakkan(u, o, 0, 0.3, 0.5)
    }
  }

  /** kocok, tembok naik, dadu, lalu bagi 4-4 seperti di meja sungguhan */
  bagi(v, awal, K) {
    this.acara.length = 0
    for (const u of this.ubin) u.antre.length = 0
    let t = 0
    const S_ = (x) => x * K, tunda = (x, f) => this.jadwal(S_(x), f)
    if (!awal) {
      // ubin lama ditelungkupkan dan didorong ke lubang di bawah konsol
      this.konMau = 1
      for (const u of this.ubin) {
        const a = Math.atan2(u.p.x, u.p.z) + goyang(u.i) * 0.5, r = 3.6 + (u.i % 5) * 0.35, w = Math.random() * 0.26
        const q = TUTUP.clone().premultiply(putar(Y, goyang(u.i * 3) * 6))
        this.gerakkan(u, { ruang: 'dunia', p: new THREE.Vector3(Math.sin(a) * r, D / 2 + (u.i % 3) * 0.4, Math.cos(a) * r), q, s: 1 }, S_(0.25 + w), S_(0.6), 0.4)
        this.gerakkan(u, { ruang: 'dunia', p: new THREE.Vector3(goyang(u.i) * 1.5, -2.6, goyang(u.i * 5) * 1.5), q, s: 1, k: -1 }, S_(0.95 + w), S_(0.42), 0)
      }
      tunda(0.2, () => this.cb.sfx?.('kocok'))
      tunda(1.75, () => (this.konMau = 0))
      t = 1.65
    } else { this.rakN.fill(1); tunda(0.05, () => this.cb.sfx?.('gong')) }
    tunda(Math.max(0, t - 0.5), () => (this.rakMau = 1))
    // tembok lengkap muncul dari bawah meja; tiap ubin sudah tahu gilirannya dibagikan
    tunda(t, () => {
      this.ubin.forEach((u, f) => { Object.assign(u, { zona: 'w', kursi: 0, urut: f, kunci: 'w' + f, k: -1, ruang: 'dunia', s: 1, naik: true, tujuan: null }); u.antre.length = 0; const o = this.poseDinding(f >> 1, !(f & 1), v); u.p.copy(o.p); u.q.copy(o.q) })
      this.rakN.fill(1); this.rakMau = 0
      this.cb.sfx?.('dinding')
    })
    tunda(t + 1.05, () => { this.ubin.forEach((u) => (u.naik = false)); this.meja.dadu(...v.dadu); this.cb.sfx?.('dadu') })
    tunda(t + 2.25, () => {
      const T_ = this.tempat(v), P = [0, 1, 2, 3].map((i) => ({ h: T_.filter((o) => o.zona === 'h' && o.kursi === i), f: T_.filter((o) => o.zona === 'f' && o.kursi === i) }))
      for (const o of P) for (let i = o.h.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o.h[i], o.h[j]] = [o.h[j], o.h[i]] }
      const dapat = [0, 0, 0, 0], ambil = new Map(), W = new Map(this.ubin.map((u) => [u.urut, u]))
      const beri = (u, o, tt, dur) => { this.isi(u, o); u.tujuan = o; this.gerakkan(u, o, tt, dur, 1.4) }
      for (let k = 0; k < 53; k++) {
        const grup = k < 48 ? k >> 2 : 12 + (k - 48), i = (v.bandar + (k < 48 ? grup : k - 48)) % 4, u = W.get(k), n = dapat[i]++, tt = S_(grup * 0.125 + (k % 4) * 0.012)
        const bunga = P[i].f[n], o = P[i].h[n]
        if (k < 48 ? k % 4 === 0 : true) this.jadwal(tt, () => this.cb.sfx?.('ambil'))
        if (bunga && o) { ambil.set(o, bunga); beri(u, { ...o, k: bunga.k }, tt, S_(0.34)) } else if (o) beri(u, o, tt, S_(0.34))
      }
      // bunga yang terbagi dibuka, penggantinya dari ekor tembok
      let e = 0, tb = 2.55
      for (const p of P) p.f.forEach((f, n) => {
        const b = (71 - (e >> 1)) * 2 + (e & 1), pengganti = W.get(b), o = p.h[n], u = o && this.ubin.find((x) => x.tujuan?.kunci === o.kunci)
        e++
        if (!u || !pengganti) return
        this.isi(u, f); u.tujuan = f
        this.gerakkan(u, f, S_(tb), S_(0.3), 1.4, { bunyi: 'bunga' })
        beri(pengganti, o, S_(tb + 0.12), S_(0.32))
        tb += 0.1
      })
    })
  }

  // ---------- memilih ubin sendiri ----------
  tanganku() { return this.ubin.filter((u) => u.zona === 'h' && u.kursi === this.saya && u.ruang === 'kamera' && this.saya >= 0).sort((a, b) => a.urut - b.urut) }
  kena(cx, cy) {
    const r = this.canvas.getBoundingClientRect(), { W, H } = this.hud, x = ((cx - r.left) / r.width - 0.5) * W, y = (0.5 - (cy - r.top) / r.height) * H
    let best = null
    for (const u of this.tanganku()) { const p = u.tujuan?.p ?? u.p, s = u.tujuan?.s ?? u.s, dx = Math.abs(x - p.x) / s, dy = (y - p.y) / s; if (dx < 0.56 && dy > -0.85 && dy < 1.0 && (!best || dx + Math.abs(dy) < best[1])) best = [u, dx + Math.abs(dy)] }
    return best?.[0] ?? null
  }
  setPilih(u) { if (this.pilih === u) return; this.pilih = u; this.gerak = 1; this.cb.pilih?.(u ? u.k : null) }
  geserPilih(d) { const l = this.tanganku(); if (!l.length) return; const i = l.indexOf(this.pilih); this.setPilih(l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length]) }
  buang(u = this.pilih) { if (!u || u.k < 0) return; this.klik = u; this.cb.buang?.(u.k); this.setPilih(null) }
  rapikanPilihan() { if (this.pilih && !(this.pilih.zona === 'h' && this.pilih.kursi === this.saya && this.v.phase !== 'show' && this.v.phase !== 'over')) this.setPilih(null) }
  setSudut(on) { this.tex.dispose(); this.tex = atlas(this.low, on); this.mat.userData.uA.value = this.tex; this.gerak = 1 }

  // ---------- kamera ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, c = this.cam, asp = w / h, tegak = asp < 0.85
    this.r.setPixelRatio(this.pr)
    this.r.setSize(w, h, false)
    c.aspect = asp; c.fov = 30; c.updateProjectionMatrix()
    // cari jarak terdekat yang masih memuat meja di atas barisan tangan sendiri; zum = hanya daerah buangan
    const miring = tegak ? 1.26 : 0.98, bawah = tegak ? -0.46 : -0.66, atas = tegak ? 0.72 : 0.9
    const pas = (titik) => {
      const P = titik.map((p) => new THREE.Vector3(...p))
      const coba = (d, z) => {
        c.position.set(0, Math.sin(miring) * d, z + Math.cos(miring) * d); c.lookAt(0, 0, z); c.updateMatrixWorld()
        let y0 = 9, y1 = -9, x1 = 0
        for (const p of P) { V.copy(p).project(c); y0 = Math.min(y0, V.y); y1 = Math.max(y1, V.y); x1 = Math.max(x1, Math.abs(V.x)) }
        return [y0, y1, x1]
      }
      let d = 14, z = 0
      for (; d < 140; d += 0.7) {
        let lo = -14, hi = 25
        for (let k = 0; k < 18; k++) { z = (lo + hi) / 2; if (coba(d, z)[0] < bawah) lo = z; else hi = z }
        const [, y1, x1] = coba(d, z)
        if (y1 < atas && x1 < 0.995) break
      }
      for (let k = 0; k < 90; k++) { const [a, b] = coba(d, z); if (a - bawah >= atas - b) break; z += 0.1 } // ruang sisa dibagi dua
      return { d, z }
    }
    const X_ = tegak ? 13.9 : 15.2, dekat = pas([-1, 1].flatMap((k) => [[k * 9.2, 0, 0], [k * 6.5, 0, 9], [k * 6.5, 0.8, -9]]))
    const { d, z } = pas([[-X_, 0, 0], [X_, 0, 0], [-X_, 0, 13], [X_, 0, 13], [0, 1.4, -14.6], [-9, 1.4, -14.6], [9, 1.4, -14.6], [0, 0, 13.7]])
    this.dasar = { d, z, miring, dekat }
    c.position.set(0, Math.sin(miring) * d, z + Math.cos(miring) * d); c.lookAt(0, 0, z); c.updateMatrixWorld()
    this.jarakTangan = d * 0.42
    const H = 2 * this.jarakTangan * Math.tan((c.fov * PI) / 360)
    this.hud = { W: H * asp, H, tegak }
    if (this.v) for (const o of this.tempat(this.v)) if (o.ruang === 'kamera') { const u = this.ubin.find((x) => x.kunci === o.kunci); if (u) { u.tujuan = o; u.antre.length = 0; u.k = o.k; u.ruang = 'kamera'; u.p.copy(o.p); u.q.copy(o.q); u.s = o.s } }
    // tempat papan nama (persen layar) di tiap sisi
    this.cb.jangkar?.([[0, 0, 13.4], [16.6, 0, 0], [0, 1, -15.4], [-16.6, 0, 0]].map((p) => { V.set(...p).project(c); return [(V.x + 1) * 50, (1 - V.y) * 50] }), (1 - (-H / 2 + this.poseTangan(0, 14, true).p.y + this.poseTangan(0, 14, true).s * 0.75 + H / 2) / H) * 100 - 50, tegak)
    this.gerak = 1
  }

  taburEmas(s) { if (this.calm) return; const p = V.set(0, 1, 12).applyQuaternion(SISI[s]); this.emasP = [p.x, p.z]; this.emasT = 0; this.emas.visible = true }

  loop(ms) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const dt = Math.min(0.05, (ms - this.last) / 1000), nyata = Math.min(2, (ms - this.last) / 1000)
    this.last = ms
    this.t += this.calm ? nyata * 3 : nyata > 0.5 ? nyata : dt // tab yang baru dibuka lagi langsung menyusul
    const t = this.t
    for (let i = 0; i < this.acara.length; i++) if (this.acara[i][0] <= t) { const [f] = this.acara.splice(i--, 1); f[1]() }
    // lift tembok & konsol
    let jalan = this.acara.length > 0 || this.emasT < 3
    const rk = this.rakMau ?? 0
    for (let s = 0; s < 4; s++) { const a = this.rakN[s]; if (a !== rk) { this.rakN[s] = Math.abs(a - rk) < 0.004 ? rk : a + (rk - a) * damp(5.5, dt); this.meja.rak(s, this.rakN[s]); jalan = true } }
    if (this.kon !== (this.konMau ?? 0)) { const m = this.konMau ?? 0; this.kon = Math.abs(this.kon - m) < 0.004 ? m : this.kon + (m - this.kon) * damp(7, dt); this.meja.konsol(this.kon); jalan = true }
    const f = this.v?.phase, sisa = this.v ? Math.max(0, this.batas - performance.now()) / Math.max(1, this.v.total_ms) : 0
    this.meja.giliran(f === 'turn' ? this.sisi(this.v.giliran) : null, sisa)
    this.meja.update(dt, t)
    // kamera mendekat pelan ke pemenang
    const mau = this.fokus === null ? 0 : 1
    if (Math.abs(this.dekat - mau) > 0.001) { this.dekat += (mau - this.dekat) * damp(2.2, dt); jalan = true }
    if (this.fokus !== null) this.arah = this.fokus
    const zm = this.zum && this.fokus === null ? 1 : 0
    if (this.zumK !== zm) { this.zumK = Math.abs(this.zumK - zm) < 0.002 ? zm : this.zumK + (zm - this.zumK) * damp(7, dt); jalan = true }
    const { miring, dekat } = this.dasar, d = this.dasar.d + (dekat.d - this.dasar.d) * this.zumK, z = this.dasar.z + (dekat.z - this.dasar.z) * this.zumK, k = this.dekat, a = ((this.arah ?? 0) * PI) / 2, fx = Math.sin(a) * 3.4 * k, fz = Math.cos(a) * 3 * k, jd = d * (1 - 0.12 * k)
    this.cam.position.set(fx, Math.sin(miring) * jd, z + fz + Math.cos(miring) * jd)
    this.cam.lookAt(fx, 0, z + fz)
    this.cam.updateMatrixWorld()

    // ubin
    let bergerak = false
    const n = [0, 0], sorot = this.pilih?.k ?? -9
    for (const u of this.ubin) {
      const g = u.antre[0]
      if (g) {
        bergerak = true
        if (t >= g.t0) {
          if (!g.p0) {
            if (g.ruang !== u.ruang) { // pindah ruang: nyatakan pose sekarang di ruang tujuan
              M.compose(u.p, u.q, S.setScalar(u.s)).premultiply(g.ruang === 'kamera' ? MI.copy(this.cam.matrixWorld).invert() : this.cam.matrixWorld)
              M.decompose(u.p, u.q, S); u.s = S.x; u.ruang = g.ruang
            }
            g.p0 = u.p.clone(); g.q0 = u.q.clone(); g.s0 = u.s
            if (g.k !== undefined && g.k >= 0) u.k = g.k
            if (g.bunyi) this.cb.sfx?.(g.bunyi)
          }
          const x = Math.min(1, (t - g.t0) / g.d), e = halus(x), naik = Math.sin(PI * e) * g.lengkung * (g.ruang === 'kamera' ? g.s : 1)
          u.p.lerpVectors(g.p0, g.p, e); u.p.y += naik
          u.q.slerpQuaternions(g.q0, g.q, Math.min(1, e * 1.15)); u.s = g.s0 + (g.s - g.s0) * e
          if (x >= 1) { u.antre.shift(); if (g.k === -1) u.k = -1; if (g.tiba) this.cb.sfx?.(g.tiba) }
        }
      }
      const angkat = u === this.pilih ? 0.3 : 0
      if (u.angkat !== angkat) { u.angkat = Math.abs(u.angkat - angkat) < 0.004 ? angkat : u.angkat + (angkat - u.angkat) * damp(20, dt); bergerak = true }
      const kam = u.ruang === 'kamera' ? 1 : 0, im = this.im[kam], j = n[kam]++
      V.copy(u.p); if (kam) V.y += u.angkat * u.s; else if (u.naik) V.y -= 2.2 * this.rakN[0]
      M.compose(V, u.q, S.setScalar(u.s)); if (kam) M.premultiply(this.cam.matrixWorld)
      im.setMatrixAt(j, M)
      im.aK.array[j] = u.k
      im.setColorAt(j, C.set(u.k === sorot && u !== this.pilih && u.zona !== 'h' ? '#ffd873' : '#ffffff'))
    }
    for (const k of [0, 1]) { const im = this.im[k]; im.count = n[k]; im.instanceMatrix.needsUpdate = im.aK.needsUpdate = im.instanceColor.needsUpdate = true }
    // penanda buangan terakhir
    const L_ = this.v?.terakhir && !this.v.terakhir.rampok ? this.v.terakhir : null, akhir = L_ && this.ubin.find((u) => u.kunci === `d${L_.s}_${this.v.players[L_.s].buang.length - 1}`)
    this.cincin.visible = !!akhir && !akhir.antre.length
    if (this.cincin.visible) { this.cincin.position.copy(akhir.p); this.cincin.position.y = 0.05; this.cincin.quaternion.copy(akhir.q); this.cincin.material.opacity = 0.7 + 0.3 * Math.sin(t * 7); jalan = true }
    if (this.emasT < 3.2) {
      this.emasT += dt
      const e = this.emasT
      for (let i = 0; i < 90; i++) {
        const a = i * 2.4, v0 = 2.5 + (i % 7) * 0.7, y = 1 + (9 + (i % 5) * 1.6) * e - 7 * e * e
        M.compose(V.set(this.emasP[0] + Math.cos(a) * v0 * e, Math.max(0.05, y), this.emasP[1] + Math.sin(a) * v0 * e), Q.setFromEuler(new THREE.Euler(e * 5 + i, e * 4 + i * 2, i)), S.setScalar(Math.max(0.001, Math.min(1, (3 - e) * 1.5))))
        this.emas.setMatrixAt(i, M); this.emas.setColorAt(i, C.set(['#ffd23d', '#ffb02e', '#fff1b8', '#ff6b5e'][i % 4]))
      }
      this.emas.instanceMatrix.needsUpdate = this.emas.instanceColor.needsUpdate = true
      if (this.emasT >= 3.2) this.emas.visible = false
    }
    // hemat baterai: meja yang diam cukup digambar sepertiga laju
    this.r.shadowMap.autoUpdate = bergerak || jalan || this.gerak > 0
    if (bergerak || jalan || this.gerak || ++this.lewati % 3 === 0) { this.r.render(this.scene, this.cam); this.gerak = 0 }
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.meja.dispose()
    this.scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) m?.dispose?.() })
    this.tex.dispose()
    this.r.dispose()
  }
}
