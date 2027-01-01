// Mesin Bowling 3D: menggambar arena dan jalur semua pemain, membidik, dan memutar rekaman dari server (src/games/bowling_fisika.rs).
// Tidak ada fisika di sini selain garis bantu (bowlingFisika.js): server yang menentukan semua hasil.
import * as THREE from 'three'
import { buatMeja, JARAK } from './bowlingMeja.js'
import { buatArena } from './bowlingArena.js'
import { BOLA, kulitBola } from './bowlingBola.js'
import { R, LEBAR, UJUNG, PIN1, titik, jalur, laju } from './bowlingFisika.js'

const PI = Math.PI, REKAM = 40, Y0 = 0.147, TUNGGU = 0.3 // letak bola sebelum garis lempar
const V = new THREE.Vector3(), V2 = new THREE.Vector2(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), S1 = new THREE.Vector3(1, 1, 1), NOL = new THREE.Matrix4().makeScale(0, 0, 0)
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const halus = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
function urai(s) { const b = atob(s), y = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) y[i] = b.charCodeAt(i); return new Int16Array(y.buffer) }
const TEGAK = () => new THREE.Quaternion()

export class BowlingEngine {
  constructor(canvas, cb = {}) {
    this.canvas = canvas; this.cb = cb // sfx(nama,kuat,nada), deru(v), bidik()
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1
    this.pr = Math.min(devicePixelRatio || 1, 2)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(34, 1, 0.08, 160); this.cam2 = new THREE.PerspectiveCamera(30, 1, 0.1, 60)
    this.J = []; this.v = null; this.saya = -1; this.fokus = 0; this.sisip = null
    this.gBola = new THREE.SphereGeometry(R, this.low ? 28 : 44, this.low ? 18 : 30); this.bahan = new Map()
    this.kamera = { p: new THREE.Vector3(0, 1.6, 3.6), q: new THREE.Vector3(0, 0, -9) }; this.awal = true
    this.pow = 0; this.t = 0; this.last = 0; this.lontar = null
    this.ray = new THREE.Raycaster(); this.bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R)
    this.garisBantu(); this.resize()
  }
  async init(v, me, arena) {
    this.siapkan(v, me); this.setArena(arena); this.set(v, me)
    await this.r.compileAsync(this.scene, this.cam)
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  siapkan(v, me) {
    this.saya = v.players.findIndex((p) => p.id === me)
    this.J = v.players.map((p, i) => ({
      i, x: i * JARAK, id: p.id, no: p.no, babak: v.babak, main: null, mesin: null, sejak: 0,
      pin: Array.from({ length: 10 }, (_, k) => ({ x: titik(k)[0], y: Y0, z: titik(k)[1], q: TEGAK(), ada: false, tegak: false })),
      bola: { x: 0, y: R, z: TUNGGU, q: TEGAK(), ada: true, skala: 1, desain: null, m: null, c: null },
      aim: { x: 0, ang: 0, spin: 0, ke: null },
    }))
    this.J.forEach((j, i) => this.pasang(j, v.players[i].pin))
  }
  setArena(id) {
    if (this.arena === id) return
    this.arena = id; this.meja?.dispose(); this.ar?.dispose(); if (this.meja) this.scene.remove(this.meja.group, this.ar.group)
    const n = this.J.length
    this.ar = buatArena(id, { tengah: ((n - 1) * JARAK) / 2, lebar: n * JARAK, low: this.low, renderer: this.r })
    this.meja = buatMeja({ n, arena: this.ar.a, low: this.low })
    this.scene.add(this.ar.group, this.meja.group)
    this.scene.environment = this.ar.env; this.scene.environmentIntensity = 0.9
    const [w, a, b] = this.ar.a.kabut; this.scene.fog = new THREE.Fog(w, a, b); this.scene.background = new THREE.Color(w)
    this.g.garis.material.color.set('#ffffff'); const p = new THREE.Color(this.ar.a.papan[0]); this.warna = new THREE.Color(this.ar.a.bidik ?? (p.r * 0.3 + p.g * 0.6 + p.b * 0.1 > 0.28 ? '#0a35c9' : '#ffe14d')) // garis bidik harus kontras dengan kayunya
    if (this.v) this.papanNama()
  }

  // ---------- bola ----------
  bahanBola(d) {
    if (!BOLA[d]) d = 'rubi'
    if (!this.bahan.has(d)) {
      const [, , m = {}] = BOLA[d], t = new THREE.CanvasTexture(kulitBola(d, this.low ? 512 : 1024)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
      const b = new THREE.MeshPhysicalMaterial({ map: t, roughness: m.kasar ?? 0.12, metalness: m.logam ?? 0, clearcoat: this.low || m.kasar > 0.6 ? 0 : 0.7, clearcoatRoughness: 0.05, envMapIntensity: 1 })
      if (m.nyala) { b.emissive.set('#ffffff'); b.emissiveMap = t; b.emissiveIntensity = m.nyala * 0.6 }
      this.bahan.set(d, { b, c: new THREE.MeshBasicMaterial({ map: t, color: '#8d8d8d' }) })
    }
    return this.bahan.get(d)
  }
  dandani(j, d) {
    const o = j.bola; if (o.desain === d) return
    const { b, c } = this.bahanBola(d); if (!o.m) { o.m = new THREE.Mesh(this.gBola, b); o.c = new THREE.Mesh(this.gBola, c); o.m.castShadow = true; this.scene.add(o.m, o.c) }
    if (o.desain && !j.main) o.skala = 0.3
    o.desain = d; o.m.material = b; o.c.material = c
  }

  // ---------- garis bantu ----------
  garisBantu() {
    const N = 64, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4))
    const ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix)
    const garis = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); garis.frustumCulled = false; garis.renderOrder = 4
    const cincin = new THREE.Mesh(new THREE.RingGeometry(R * 1.15, R * 1.42, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); cincin.renderOrder = 4
    const panah = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.34, -0.1, 0, 0, 0.1, 0, 0], 3)), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); panah.renderOrder = 5
    this.g = { garis, cincin, panah, N }; this.scene.add(garis, cincin, panah)
  }
  gambarBantu(j) {
    const { garis, cincin, panah, N } = this.g, v = this.v, mode = v?.bantuan, ada = j && j.i === this.saya && v.players[j.i].status === 'bidik' && !j.main && !this.lontar && v.phase === 'main'
    garis.visible = panah.visible = cincin.visible = !!ada; if (!ada) return
    const a = j.aim, akhir = mode === 'penuh' ? PIN1 + 0.1 : mode === 'mati' ? -2.2 : -10.5
    const t = jalur({ x: a.x, ang: a.ang, laju: laju(0.77, v.players[j.i].berat), spin: a.spin, pagar: v.pagar }, akhir, mode === 'mati' ? 0.2 : 0.3), n = Math.min(N, t.length), P = garis.geometry.attributes.position, C = garis.geometry.attributes.color, w = this.warna
    for (let i = 0; i < n; i++) {
      const [x, z] = t[i], [x0, z0] = t[Math.max(0, i - 1)], [x1, z1] = t[Math.min(n - 1, i + 1)], l = Math.hypot(x1 - x0, z1 - z0) || 1, lb = 0.017 + 0.0024 * -z, nx = (-(z1 - z0) / l) * lb, nz = ((x1 - x0) / l) * lb
      P.setXYZ(i * 2, j.x + x - nx, 0.012, z - nz); P.setXYZ(i * 2 + 1, j.x + x + nx, 0.012, z + nz)
      const u = i / (n - 1), jalan = 0.65 + 0.35 * Math.sin(-z * 2.4 - this.t * 7), al = (0.95 - 0.55 * u) * jalan * Math.min(1, u * 12); for (const k of [0, 1]) C.setXYZW(i * 2 + k, w.r, w.g, w.b, al)
    }
    P.needsUpdate = C.needsUpdate = true; garis.geometry.setDrawRange(0, (n - 1) * 6)
    const [x, z] = t[n - 1], [xa, za] = t[Math.max(0, n - 3)], k = 1 + -z * 0.11
    panah.position.set(j.x + x, 0.014, z); panah.rotation.y = Math.atan2(-(x - xa), -(z - za)); panah.scale.setScalar(k * 0.75); panah.material.color.copy(w)
    cincin.position.set(j.x + a.x, 0.012, j.bola.z); cincin.scale.setScalar(1 + Math.sin(this.t * 4) * 0.05); cincin.material.color.copy(panah.material.color)
  }

  // ---------- keadaan dari server ----------
  pasang(j, l) { const ada = new Map(l.map((p) => [p[0], p])); j.pin.forEach((p, k) => { const a = ada.get(k); p.ada = p.tegak = !!a; if (a) { p.x = a[1]; p.y = Y0; p.z = a[2]; p.q.identity() } }) }
  set(v, me) {
    this.v = v
    v.players.forEach((p, i) => {
      const j = this.J[i]; if (!j) return
      this.dandani(j, p.desain ?? this.cb.bawaan?.(p.id) ?? 'rubi')
      if (p.no !== j.no) {
        // hasil sudah diputuskan: letak akhir menggantikan rekaman
        if (j.main) this.selesai(j)
        j.no = p.no; j.sejak = this.t
        if (!p.usai && p.akhir?.n) this.susun(j, p.pin, p.pin.length === 10) // semua jatuh di babak terakhir: rak baru
        else this.tujuan(j, p.pin)
      }
      if (j.babak !== v.babak) { j.babak = v.babak; this.susun(j, p.pin, true) }
      if (p.status === 'bidik' && !j.main && !j.bola.ada && !this.lontar) { j.bola.ada = true; j.bola.skala = 0.2; j.aim.ke = null; if (i !== this.saya) j.aim.x = 0; Object.assign(j.bola, { x: j.aim.x, y: R, z: TUNGGU }) }
    })
    this.papanNama()
  }
  papanNama() { const v = this.v; v.players.forEach((p, i) => this.meja.tulisNama(i, this.cb.ikon?.(p.id) ?? '', p.name, String(p.total), p.status === 'bidik' || p.status === 'gulir')) }
  tujuan(j, l) { const s = new Set(l.map((p) => p[0])); j.pin.forEach((p, k) => (p.tegak = s.has(k))) }
  /** mesin turun: pin tegak diangkat, yang rebah disapu, lalu rak baru atau pin tadi diturunkan */
  susun(j, l, baru) {
    const ke = new Map(l.map((p) => [p[0], p]))
    j.mesin = { t: 0, baru, ke, dari: j.pin.map((p, k) => ({ x: p.x, y: p.y, z: p.z, q: p.q.clone(), ada: p.ada, angkat: !baru && p.ada && ke.has(k) })) }
    if (j.i === this.fokus) this.cb.sfx?.('mesin')
  }
  gerakMesin(j, dt) {
    const m = j.mesin, { bar, rak } = this.meja.mesin[j.i]; if (!m) return
    m.t += dt * (this.calm ? 3 : 1)
    const t = m.t, turun = halus(0, 0.25, t) - halus(1.75, 2, t), sapu = halus(0.8, 1.25, t) - halus(1.3, 1.65, t), angkat = halus(0.5, 0.8, t), lepas = halus(1.35, 1.75, t)
    bar.visible = rak.visible = t < 2.05; bar.position.y = 0.72 - turun * 0.7; bar.position.z = -17.9 - sapu * 1.75
    const ry = (d) => 1 - d * 0.58 // tinggi rak: 0,42 saat menggenggam kepala pin
    rak.position.y = ry(t < 0.8 ? halus(0.15, 0.5, t) * (1 - angkat) : lepas * (1 - halus(1.78, 2, t)))
    for (let k = 0; k < 10; k++) {
      const p = j.pin[k], d = m.dari[k], a = m.ke.get(k)
      if (t < 1.3) {
        if (!d.ada) { p.ada = false; continue }
        if (d.angkat) { p.y = d.y + angkat * 0.58; continue }
        // tersapu ke belakang, lalu jatuh ke bak
        if (t > 0.8 && p.z > bar.position.z - 0.07) { p.z = bar.position.z - 0.07; p.q.premultiply(Q.setFromAxisAngle(V.set(1, 0, 0), -dt * 6)) }
        if (p.z < UJUNG) p.y -= dt * 2.4
        if (p.y < -0.4) p.ada = false
      } else if (a) { p.ada = true; p.q.identity(); p.x = a[1]; p.z = a[2]; p.y = Y0 + 0.58 * (1 - lepas) } else p.ada = false
    }
    if (t >= 2.05) { j.mesin = null; bar.visible = rak.visible = false; this.pasang(j, [...m.ke.values()]) }
  }

  /** event "lempar": ancang-ancang, lalu putar rekamannya */
  lempar(e) {
    const j = this.J.find((x) => x.id === e.id); if (!j || j.main?.no === e.no) return
    if (j.mesin) { j.mesin.t = Math.max(j.mesin.t, 1.3); j.mesin.cepat = true }
    const rek = e.rekam.map(([k, a, s]) => ({ k, a, d: urai(s) })), kena = e.bunyi.find((b) => b[1] === 0)?.[0]
    j.main = { no: e.no, t: ((e.lewat ?? 0) - e.ayun) / 1000, ayun: e.ayun / 1000, x: e.x, laju: e.laju, rek, bunyi: e.bunyi, ib: 0, lama: e.lama, kena, banyak: rek.filter((r) => r.k < 10).length, z0: j.bola.z, x0: j.bola.x, q0: j.bola.q.clone(), zt: TUNGGU + 0.55 * clamp((e.laju - 5) / 4, 0.3, 1.2) }
    while (j.main.bunyi[j.main.ib]?.[0] < j.main.t - 0.1) j.main.ib++
    if (j.i === this.saya) this.lontar = null
    j.bola.ada = true; j.bola.skala = 1; j.aim.ke = null
  }
  selesai(j) { this.putar(j, j.main.lama + 1, 1 / 60); j.main = null; j.bola.ada = false }
  putar(j, t, dt) {
    const m = j.main, o = j.bola
    for (const r of m.rek) {
      const f = t * REKAM - r.a; if (f < 0) continue
      const n = r.d.length / 6, i = Math.min(Math.floor(f), n - 1), k = Math.min(i + 1, n - 1), u = Math.min(1, f - i), d = r.d, a = i * 6, b = k * 6
      const p = r.k === 10 ? o : j.pin[r.k]
      const q = (c, s) => { const x = d[s + 3] / 32000, y = d[s + 4] / 32000, z = d[s + 5] / 32000; return c.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))) }
      p.x = (d[a] + (d[b] - d[a]) * u) / 1000; p.y = (d[a + 1] + (d[b + 1] - d[a + 1]) * u) / 1000; p.z = (d[a + 2] + (d[b + 2] - d[a + 2]) * u) / 1000
      p.q.copy(q(Q, a)).slerp(q(Q2, b), u)
      if (r.k === 10) { p.q.multiply(m.q0); if (f >= n - 1 || p.z < -19.9) p.ada = false } else if (p.y < -0.2 && p.z < UJUNG - 0.3 && f >= n - 1) p.ada = false
    }
  }
  langkah(j, dt) {
    const m = j.main, o = j.bola, f = j.i === this.fokus ? 1 : 0.22
    if (!m) return
    const t0 = m.t; m.t += dt
    if (m.t < 0) {
      // mundur sedikit, lalu meluncur ke garis dengan laju yang sama seperti saat lepas
      const u = 1 + m.t / m.ayun, a = 0.5, z0 = o.z
      if (u < a) { const k = halus(0, a, u); o.z = m.z0 + (m.zt - m.z0) * k } else { const s = (u - a) / (1 - a), p = Math.max(1.2, (m.laju * m.ayun * (1 - a)) / m.zt); o.z = m.zt * (1 - s ** p) }
      o.x = m.x0 + (m.x - m.x0) * halus(0, 0.5, u); o.y = R
      o.q.premultiply(Q.setFromAxisAngle(V.set(1, 0, 0), (o.z - z0) / R)); m.q0.copy(o.q)
      return
    }
    if (t0 < 0) this.cb.sfx?.('lepas', 0.8 * f)
    this.putar(j, m.t, dt)
    for (; m.ib < m.bunyi.length && m.bunyi[m.ib][0] <= m.t; m.ib++) {
      const [t, apa, k] = m.bunyi[m.ib]
      if (apa === 0 && t === m.kena) { this.cb.sfx?.(m.banyak >= 6 ? 'hantam' : 'kecil', (0.55 + 0.45 * k) * f); if (j.i === this.fokus) this.goyang = m.banyak * 0.0016 * (0.5 + k) }
      else if (apa === 3) this.cb.sfx?.('selokan', 0.9 * f)
      else if (apa === 4) this.cb.sfx?.('selokan', 0.5 * f, 0.8)
      else if (m.kena !== undefined && t > m.kena + (m.banyak >= 6 ? 0.5 : 0.12) && k > 0.12) this.cb.sfx?.('ketuk', Math.min(1, 0.25 + k) * f, 0.92 + k * 0.15)
    }
  }

  // ---------- kamera ----------
  setFokus(i) { if (i < 0 || i >= this.J.length || i === this.fokus) return; this.fokus = i; this.meja?.sorot(i * JARAK); if (Math.abs(this.kamera.p.x - i * JARAK) > JARAK * 1.5) this.potong = true }
  gerakKamera(dt) {
    const j = this.J[this.fokus], k = this.kamera, m = j.main, tegak = this.cam.aspect < 1, bx = j.bola.ada ? (j.main ? j.main.x : j.aim.x) : 0
    let fov = tegak ? 48 : 33, r = 6, angkat = 0 // angkat: gambar digeser ke atas supaya bola tidak tertutup tombol
    const AKHIR = tegak ? -13.5 : -14.5
    const P = V
    if (m && m.t > -0.1) {
      const z = j.bola.ada ? j.bola.z : -19, dekat = halus(-7, -15, z)
      P.set(j.x + bx * 0.5 * (1 - dekat), 1.5 - dekat * 0.38, Math.max(z + 3.9 - dekat * 0.5, AKHIR)); k.tq = [j.x + bx * 0.3 * (1 - dekat), 0.12, Math.max(z - 9, -18.8)]
      fov += dekat * (tegak ? -12 : 0); angkat = tegak ? dekat * 0.05 : 0; r = 7
    } else if (j.mesin && j.mesin.t < 0.75 && !j.mesin.cepat && !this.pegangBola && this.v.phase === 'main' || this.v?.players[j.i].usai && this.t - j.sejak < 1.5) { P.set(j.x, 1.12, AKHIR); k.tq = [j.x, 0.12, -18.8]; r = 4; if (tegak) { fov = 36; angkat = 0.05 } }
    else { P.set(j.x + bx * 0.6, tegak ? 1.72 : 1.5, tegak ? 3.5 : 3.3); k.tq = [j.x + bx * 0.35, tegak ? 0.05 : 0.16, -8]; r = 4.2; angkat = j.i === this.saya ? (tegak ? 0.1 : 0.19) : 0.1; if (!tegak) fov = 35 }
    const s = this.awal || this.potong || this.calm ? 1 : damp(r, dt); this.potong = false
    k.p.lerp(P, s); k.q.lerp(P.set(...k.tq), s); this.awal = false
    this.cam.position.copy(k.p); this.cam.lookAt(k.q)
    if (this.goyang > 0.0002 && !this.calm) { this.cam.position.y += Math.sin(this.t * 61) * this.goyang; this.cam.position.x += Math.cos(this.t * 47) * this.goyang; this.goyang *= 1 - damp(7, dt) }
    k.angkat = (k.angkat ?? angkat) + (angkat - (k.angkat ?? angkat)) * s; this.cam.fov += (fov - this.cam.fov) * s
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.cam.setViewOffset(w, h, 0, h * k.angkat, w, h)
  }

  // ---------- kendali ----------
  get aku() { return this.J[this.saya] }
  bolehBidik() { return this.saya >= 0 && this.fokus === this.saya && this.v?.phase === 'main' && this.v.players[this.saya].status === 'bidik' && !this.aku.main && !this.lontar }
  layarBola() { const j = this.aku, b = this.canvas.getBoundingClientRect(); V.set(j.x + j.aim.x, R, j.bola.z).project(this.cam); return [((V.x + 1) / 2) * b.width + b.left, ((1 - V.y) / 2) * b.height + b.top] }
  xMeja(cx, cy) { const b = this.canvas.getBoundingClientRect(); V2.set(((cx - b.left) / b.width) * 2 - 1, 1 - ((cy - b.top) / b.height) * 2); this.ray.setFromCamera(V2, this.cam); return this.ray.ray.intersectPlane(this.bidang, V)?.x }
  down(cx, cy, sentuh) {
    if (!this.bolehBidik()) return false
    const [x, y] = this.layarBola(), dekat = Math.hypot(cx - x, cy - y) < (sentuh ? 74 : 58)
    this.pegangBola = dekat
    this.seret = { x: cx, y: cy, x0: cx, y0: cy, j: [[performance.now(), cx, cy]], dx: this.aku.aim.x - (this.xMeja(cx, y) - this.aku.x), yb: y }
    return dekat ? 'bola' : 'bidik'
  }
  move(cx, cy) {
    const s = this.seret; if (!s || !this.bolehBidik()) return
    const dx = cx - s.x; s.x = cx; s.y = cy; s.j.push([performance.now(), cx, cy]); if (s.j.length > 40) s.j.shift()
    if (this.pegangBola) { if (s.y0 - cy < 26) this.geser(this.xMeja(cx, s.yb) - this.aku.x + s.dx) } // mulai didorong ke depan: letaknya dikunci
    else this.putarArah(dx * ((this.cam.fov * PI) / 180 / (this.canvas.clientHeight || 1)) * 0.5)
  }
  /** lepas jari; mengembalikan { pow, belok } kalau bolanya digesek ke depan */
  up(cx, cy) {
    const s = this.seret, bola = this.pegangBola; this.seret = null; this.pegangBola = false
    if (!s || !bola || !this.bolehBidik()) return null
    const H = this.canvas.clientHeight || 1, kini = performance.now(), a = s.j.find((p) => kini - p[0] < 130) ?? s.j.at(-1), dt = Math.max(12, kini - a[0]) / 1000, naik = (a[2] - cy) / H / dt
    if (s.y0 - cy < Math.max(34, H * 0.07) || naik < 0.35) return null
    return { pow: clamp((naik - 0.35) / 2.6, 0, 1), belok: clamp(Math.atan2(cx - s.x0, Math.max(20, s.y0 - cy)) * 0.05, -0.03, 0.03) }
  }
  geser(x) { if (!this.bolehBidik() || !Number.isFinite(x)) return; this.aku.aim.x = clamp(x, -LEBAR + R, LEBAR - R); this.cb.bidik?.() }
  putarArah(d) { if (!this.bolehBidik()) return; this.aku.aim.ang = clamp(this.aku.aim.ang + d, -0.085, 0.085); this.cb.bidik?.() }
  setSpin(s) { if (!this.bolehBidik()) return; this.aku.aim.spin = clamp(s, -1, 1); this.cb.bidik?.() }
  setTenaga(p) { this.pow = p }
  /** bidikan pemain lain terlihat bergeser */
  bidikan(e) { const j = this.J.find((x) => x.id === e.id); if (j && j.i !== this.saya) j.aim.ke = e }
  /** lemparan sendiri: bola langsung mundur tanpa menunggu server */
  mulaiLontar() { this.lontar = { t: 0 } }

  // ---------- bingkai ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.5e6 : 3.2e6) / (w * h)))); this.r.setSize(w, h, false)
    this.cam.aspect = w / h; this.cam.fov = w < h ? 48 : 33; this.cam.updateProjectionMatrix(); this.awal = true
  }
  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const mentah = (now - this.last) / 1000 || 0, dt = Math.min(0.05, mentah); this.last = now
    if (document.visibilityState !== 'visible') return
    this.t += dt; this.maju(dt, Math.min(0.5, mentah)); this.gambar()
  }
  maju(dt, nyata = dt) {
    if (this.lontar && (this.lontar.t += dt) > 1.5) this.lontar = null // ditolak server
    let keras = 0
    for (const j of this.J) {
      this.langkah(j, nyata); this.gerakMesin(j, dt)
      const o = j.bola, a = j.aim
      if (!j.main) {
        if (a.ke) { const r = damp(12, dt); a.x += (a.ke.x - a.x) * r; a.ang = a.ke.ang; a.spin = a.ke.spin }
        const z = TUNGGU + (j.i === this.saya ? this.pow * 0.45 + (this.lontar ? 0.1 : 0) : 0), x0 = o.x, z0 = o.z
        o.x += (a.x - o.x) * damp(22, dt); o.z += (z - o.z) * damp(14, dt); o.y = R
        o.q.premultiply(Q.setFromAxisAngle(V.set(1, 0, 0), (o.z - z0) / R)).premultiply(Q.setFromAxisAngle(V.set(0, 0, 1), -(o.x - x0) / R))
        o.skala += (1 - o.skala) * damp(11, dt)
      } else if (j.main.t > 0 && o.ada && o.z > UJUNG) keras = Math.max(keras, j.main.laju * (j.i === this.fokus ? 1 : 0.25))
    }
    this.cb.deru?.(keras || null)
    this.ar.langkah(this.t, dt); this.gerakKamera(dt)
  }
  gambar() {
    const { pin, cermin, teduh } = this.meja; let n = 0
    for (const j of this.J) {
      j.pin.forEach((p, k) => {
        const ix = j.i * 10 + k
        if (!p.ada) { pin.setMatrixAt(ix, NOL); cermin.setMatrixAt(ix, NOL); teduh.setMatrixAt(n++, NOL); return }
        pin.setMatrixAt(ix, M.compose(V.set(j.x + p.x, p.y, p.z), p.q, S1))
        cermin.setMatrixAt(ix, p.y > 0.02 && p.z > UJUNG && Math.abs(p.x) < LEBAR ? M : NOL) // yang di selokan atau bak tidak memantul
        const d = p.z > UJUNG && Math.abs(p.x) < LEBAR ? clamp(1 - (p.y - Y0) * 2.2, 0, 1) : 0
        teduh.setMatrixAt(n++, d ? M.compose(V.set(j.x + p.x, 0.006, p.z), Q.identity(), V2b.setScalar(0.19 * d)) : NOL)
      })
      const o = j.bola, ada = o.ada
      if (o.m) { o.m.visible = o.c.visible = ada; if (ada) { o.m.position.set(j.x + o.x, o.y * o.skala, o.z); o.m.quaternion.copy(o.q); o.m.scale.setScalar(o.skala); o.c.position.set(j.x + o.x, -o.y * o.skala, o.z); o.c.quaternion.copy(o.q); o.c.scale.set(o.skala, o.skala, o.skala); o.c.visible = o.z < 0 && o.z > UJUNG && o.y > R * 0.8 } }
      teduh.setMatrixAt(n++, ada && o.y > R * 0.9 ? M.compose(V.set(j.x + o.x, 0.007, o.z), Q.identity(), V2b.setScalar(R * 3 * o.skala)) : NOL)
    }
    pin.instanceMatrix.needsUpdate = cermin.instanceMatrix.needsUpdate = teduh.instanceMatrix.needsUpdate = true
    this.gambarBantu(this.J[this.fokus])
    this.r.render(this.scene, this.cam)
    // sisipan dekat pin: letak pin terlihat jelas saat membidik
    const s = this.sisip, j = this.J[this.fokus]
    if (s && s.w > 20) {
      const H = this.canvas.clientHeight, r = this.r
      this.cam2.aspect = s.w / s.h; this.cam2.fov = Math.max(17, (17 * 1.55) / this.cam2.aspect); this.cam2.updateProjectionMatrix(); this.cam2.position.set(j.x, 1.62, -14.1); this.cam2.lookAt(j.x, 0.14, -18.72)
      r.setScissorTest(true); r.setScissor(s.x, H - s.y - s.h, s.w, s.h); r.setViewport(s.x, H - s.y - s.h, s.w, s.h); const b = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
      r.render(this.scene, this.cam2); r.shadowMap.autoUpdate = b; r.setScissorTest(false); r.setViewport(0, 0, this.canvas.clientWidth, H)
    }
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.cb.deru?.(null); this.meja?.dispose(); this.ar?.dispose(); this.gBola.dispose()
    for (const { b, c } of this.bahan.values()) { b.map.dispose(); b.dispose(); c.dispose() }
    for (const k of ['garis', 'cincin', 'panah']) { this.g[k].geometry.dispose(); this.g[k].material.dispose() }
    this.r.dispose(); this.r.forceContextLoss()
  }
}
const V2b = new THREE.Vector3()
