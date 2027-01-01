// Mesin Biliar 3D: menggambar meja, membidik, dan memutar lintasan yang dihitung server (src/games/biliar_fisika.rs).
// Tidak ada fisika di sini selain garis bantu: server yang menentukan semua hasil.
import * as THREE from 'three'
import { buatMeja, K, R, PX, PZ, KEPALA, LUBANG } from './biliarMeja.js'
export { ikonBola } from './biliarMeja.js'

const PI = Math.PI, N = 10 // angka per kunci lintasan
const V = new THREE.Vector3(), V2 = new THREE.Vector2(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S0 = new THREE.Vector3(0, 0, 0), S1 = new THREE.Vector3(1, 1, 1)
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const halus = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u) }
const beda = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/** posisi & putaran (rad/dtk) bola pada waktu t di lintasan datar k; satuan meter */
function saat(k, t, o) {
  let i = o.i ?? 0
  while (i + N < k.length && k[i + N] <= t) i += N
  o.i = i
  const d = Math.min(t, i + N < k.length ? k[i + N] : k[i]) - k[i], ax = k[i + 5], az = k[i + 6], vx = k[i + 3], vz = k[i + 4], r = R / K
  o.x = k[i + 1] + vx * d + (ax * d * d) / 2; o.z = k[i + 2] + vz * d + (az * d * d) / 2
  // meluncur: gesekan memutar bola berlawanan arah perlambatan; menggelinding: putarannya mengikuti laju
  const luncur = Math.hypot(vx + r * k[i + 9], vz - r * k[i + 7]) > 0.004, f = luncur ? 2.5 / r : -1 / r
  o.wx = k[i + 7] - f * az * d; o.wy = k[i + 8] * Math.max(0, 1 - d * 0.5); o.wz = k[i + 9] + f * ax * d
  o.laju = Math.hypot(vx + ax * d, vz + az * d)
  return o
}

export class BiliarEngine {
  constructor(canvas, cb = {}) {
    this.canvas = canvas; this.cb = cb // sfx(nama,kuat), bidik({ang,sasaran}), taruh(x,z,akhir), jangkar
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05
    this.pr = Math.min(devicePixelRatio || 1, 2)
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#070403')
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.3, 160)
    this.meja = buatMeja({ low: this.low }); this.scene.add(this.meja.group); this.meja.pasangLampu(this.scene, r)
    this.bola = this.meja.bola.map((m, n) => ({ n, m, x: 0, z: 0, y: R, ada: false, jatuh: null }))
    this.bola.forEach((b) => b.m.quaternion.setFromEuler(new THREE.Euler(b.n * 1.7, b.n * 2.3 + 0.6, b.n * 0.9)))
    this.bantu()
    this.ang = 0; this.pow = 0; this.sx = 0; this.sy = 0
    this.lain = null // bidikan orang lain
    this.v = null; this.saya = false; this.main = null; this.mode = 'stik'; this.pandang = { jarak: 1, naik: 0.5 }
    this.kamera = { p: new THREE.Vector3(0, 20, 22), q: new THREE.Vector3() }; this.awal = true
    this.t = 0; this.last = 0; this.gerak = 2; this.tarik = 0
    this.ray = new THREE.Raycaster(); this.bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R)
    this.resize()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  async init() { await this.r.compileAsync(this.scene, this.cam) }

  // ---------- garis bantu ----------
  bantu() {
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })
    const pita = (c, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.06).rotateX(-PI / 2).translate(0.5, 0, 0), mat(c, o)); m.position.y = 0.03; m.renderOrder = 2; this.scene.add(m); return m }
    const cincin = (r0, r1, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40).rotateX(-PI / 2), mat(c, o)); m.position.y = 0.035; m.renderOrder = 2; this.scene.add(m); return m }
    this.g = { putih: pita('#ffffff', 0.75), sasar: pita('#ffe27a', 0.85), singgung: pita('#cfe8ff', 0.5), hantu: cincin(R * 0.86, R, '#ffffff', 0.85), tanda: cincin(R * 1.25, R * 1.42, '#ffe27a', 0.9), tangan: cincin(R * 1.3, R * 1.75, '#7dffb5', 0.9), lubang: cincin(0.72, 0.86, '#ffe27a', 0.8) }
    const kep = (this.g.kepala = new THREE.Mesh(new THREE.PlaneGeometry(PX + KEPALA, PZ * 2).rotateX(-PI / 2), mat('#7dffb5', 0.12))); kep.position.set((-PX + KEPALA) / 2, 0.02, 0); kep.renderOrder = 1; this.scene.add(kep)
    Object.values(this.g).forEach((m) => (m.visible = false))
  }
  garis(m, x, z, a, l) { m.visible = l > 0.02; m.position.x = x; m.position.z = z; m.rotation.y = -a; m.scale.x = Math.max(l, 0.001) }
  /** lemparan lurus bola putih: bola pertama atau karet yang kena */
  lempar(ang) {
    const c = this.bola[0], dx = Math.cos(ang), dz = Math.sin(ang)
    let t = 1e9, kena = null
    for (const b of this.bola) {
      if (!b.n || !b.ada) continue
      const ex = b.x - c.x, ez = b.z - c.z, s = ex * dx + ez * dz; if (s <= 0) continue
      const h = ex * ex + ez * ez - s * s; if (h >= 4 * R * R) continue
      const q = s - Math.sqrt(4 * R * R - h); if (q < t) { t = Math.max(0, q); kena = b }
    }
    const kx = dx > 0 ? (PX - R - c.x) / dx : dx < 0 ? (-PX + R - c.x) / dx : 1e9, kz = dz > 0 ? (PZ - R - c.z) / dz : dz < 0 ? (-PZ + R - c.z) / dz : 1e9, tk = Math.max(0, Math.min(kx, kz))
    // mulut lubang: garis diteruskan sampai ke lubangnya
    if (!kena || tk < t) { kena = null; t = tk; const x = c.x + dx * t, z = c.z + dz * t; for (const [lx, lz, r] of LUBANG) if (Math.hypot(x - lx, z - lz) < r + 0.62) t += 0.5 }
    return { t, kena, x: c.x + dx * t, z: c.z + dz * t, dx, dz }
  }
  gambarBantu() {
    const g = this.g, v = this.v, bidik = this.saya && v?.phase === 'aim' && !this.main && this.siap, lihat = !this.saya && this.lain && v?.phase === 'aim' && !this.main
    for (const k of ['putih', 'sasar', 'singgung', 'hantu', 'tanda', 'lubang']) g[k].visible = false
    g.kepala.visible = this.saya && v?.phase === 'aim' && v.tangan === 'kepala' && !this.main
    g.tangan.visible = this.saya && v?.phase === 'aim' && !!v.tangan && !this.main && this.bola[0].ada
    if (g.tangan.visible) { g.tangan.position.x = this.bola[0].x; g.tangan.position.z = this.bola[0].z; g.tangan.scale.setScalar(1 + Math.sin(this.t * 5) * 0.08); g.tangan.material.color.set(this.salahTaruh ? '#ff6b5e' : '#7dffb5') }
    if (!bidik && !lihat) return
    const a = bidik ? this.ang : this.lain.ang, h = this.lempar(a), c = this.bola[0], mode = bidik ? v.bantuan : 'pendek'
    this.garis(g.putih, c.x + h.dx * R * 1.2, c.z + h.dz * R * 1.2, a, (mode === 'mati' ? Math.min(h.t, 4) : h.t) - R * 1.2)
    g.putih.material.opacity = bidik ? 0.75 : 0.35
    if (mode === 'mati') return
    g.hantu.visible = true; g.hantu.position.x = h.x; g.hantu.position.z = h.z
    const boleh = !h.kena || v.sasaran.includes(h.kena.n)
    g.hantu.material.color.set(boleh ? '#ffffff' : '#ff5a4d')
    if (!h.kena || !bidik) return
    g.tanda.visible = true; g.tanda.position.x = h.kena.x; g.tanda.position.z = h.kena.z; g.tanda.material.color.set(boleh ? '#ffe27a' : '#ff5a4d')
    const ux = (h.kena.x - h.x) / (2 * R), uz = (h.kena.z - h.z) / (2 * R), b = Math.atan2(uz, ux), pot = h.dx * ux + h.dz * uz
    const jauh = v.bantuan === 'penuh' ? 7 : 1.7
    // arah bola sasaran; lebih pendek kalau potongannya tipis
    let l = jauh * (0.35 + 0.65 * pot)
    for (const o of this.bola) { if (!o.n || !o.ada || o === h.kena) continue; const ex = o.x - h.kena.x, ez = o.z - h.kena.z, s = ex * ux + ez * uz; if (s > 0 && ex * ex + ez * ez - s * s < 4 * R * R) l = Math.min(l, s - Math.sqrt(4 * R * R - (ex * ex + ez * ez - s * s))) }
    for (const [lx, lz, r] of LUBANG) { const ex = lx - h.kena.x, ez = lz - h.kena.z, s = ex * ux + ez * uz; if (s > 0 && Math.sqrt(Math.max(0, ex * ex + ez * ez - s * s)) < r * 0.55 && s < l + 0.3) { l = Math.min(l, s); g.lubang.visible = v.bantuan === 'penuh'; g.lubang.position.x = lx; g.lubang.position.z = lz } }
    const tk = Math.min(ux > 0 ? (PX + 0.3 - h.kena.x) / ux : ux < 0 ? (-PX - 0.3 - h.kena.x) / ux : 99, uz > 0 ? (PZ + 0.3 - h.kena.z) / uz : uz < 0 ? (-PZ - 0.3 - h.kena.z) / uz : 99)
    this.garis(g.sasar, h.kena.x + ux * R, h.kena.z + uz * R, b, Math.min(l, tk) - R)
    // arah bola putih sesudah kena (garis singgung), tanpa efek
    const sx = h.dx - pot * ux, sz = h.dz - pot * uz, sl = Math.hypot(sx, sz)
    if (sl > 0.05) this.garis(g.singgung, h.x + (sx / sl) * R, h.z + (sz / sl) * R, Math.atan2(sz, sx), (v.bantuan === 'penuh' ? 3.2 : 1) * sl)
  }

  // ---------- keadaan dari server ----------
  set(v, saya) {
    const lama = this.v, baru = !lama || lama.no !== v.no || lama.ronde !== v.ronde || (lama.phase !== 'aim' && v.phase === 'aim') || lama.turn !== v.turn
    this.v = v; this.saya = saya
    if (v.phase === 'roll') { if (!this.main || this.main.no !== v.no) this.tunda = false } // lintasannya datang lewat event
    else {
      // wasit sudah memutuskan: letak resmi menggantikan akhir animasi
      if (this.main && v.no >= this.main.no) this.selesai()
      if (!(this.seretBola && saya)) this.taruhSemua(v.bola)
    }
    if (baru && v.phase === 'aim') {
      this.siap = true; this.pow = 0; this.sx = this.sy = 0; this.lain = null
      if (v.pecah) this.ang = 0
      else this.arahAwal()
      if (saya) this.cb.bidik?.()
    }
    if (lama?.ronde !== v.ronde) this.bola.forEach((b) => b.m.quaternion.setFromEuler(new THREE.Euler(b.n * 1.7 + v.ronde, b.n * 2.3 + 0.6, b.n * 0.9)))
    this.gerak = 1.5
  }
  taruhSemua(l) {
    const ada = new Set(l.map((b) => b[0]))
    for (const b of this.bola) { b.ada = ada.has(b.n); if (!b.jatuh) b.y = R; if (!b.ada && !b.jatuh) b.m.visible = false }
    for (const [n, x, z] of l) { const b = this.bola[n]; b.x = x * K; b.z = z * K; b.y = R; b.jatuh = null; b.m.visible = true }
  }
  /** bidikan awal: ke bola sasaran terdekat yang terlihat */
  arahAwal() {
    const c = this.bola[0]; let best = [1e9, this.ang]
    for (const n of this.v.sasaran) { const b = this.bola[n]; if (!b?.ada) continue; const a = Math.atan2(b.z - c.z, b.x - c.x), h = this.lempar(a), d = Math.hypot(b.x - c.x, b.z - c.z) + (h.kena === b ? 0 : 50); if (d < best[0]) best = [d, a] }
    this.ang = best[1]
  }
  bidikan(o) { this.lain = { ...(this.lain ?? { ang: o.ang, pow: 0, sx: 0, sy: 0 }), ke: o }; this.gerak = 1.5 }
  taruhLain(x, z) { const b = this.bola[0]; b.x = x * K; b.z = z * K; this.gerak = 1 }

  /** event "pukul": ayun stik, lalu putar lintasannya */
  pukul(e) {
    if (this.main?.no === e.no) return
    if (this.main) this.selesai()
    const c = this.bola[0]; c.x = e.putih[0] * K; c.z = e.putih[1] * K; c.ada = true; c.m.visible = true
    const dari = this.saya ? this.ang : (this.lain?.ang ?? this.ang)
    const jalur = e.l.jalur.map(([n, k]) => ({ b: this.bola[n], k, o: {} })), masuk = e.l.bunyi.filter((b) => b[1] === 2)
    for (const j of jalur) { const m = masuk.find((x) => x[2] === j.b.n); j.masuk = m ? { t: m[0], lub: LUBANG[m[3]] } : null }
    this.main = { no: e.no, t: (e.lewat ?? 0) / 1000 - e.ayun / 1000, ayun: e.ayun / 1000, ang: e.ang, dari, pow: e.pow, sx: e.sx, sy: e.sy, jalur, bunyi: e.l.bunyi, ib: 0, lama: e.l.lama, pecah: e.l.jalur.length > 7 && this.v?.pecah, x0: c.x, z0: c.z, kuat: e.pow }
    while (this.main.bunyi[this.main.ib]?.[0] < this.main.t - 0.1) this.main.ib++
    this.siap = false; this.seretBola = false; this.fokus = null
    this.gerak = 2
  }
  selesai() {
    for (const j of this.main.jalur) if (j.masuk) { j.b.ada = false; if (!j.b.jatuh) j.b.m.visible = false }
    this.main = null; this.lain = null
  }

  langkah(dt) {
    const m = this.main; if (!m) return
    const t0 = m.t; m.t += dt
    if (t0 < 0 && m.t >= 0) this.cb.sfx?.('tembak', 0.35 + 0.65 * m.pow)
    if (m.t < 0) return
    for (; m.ib < m.bunyi.length && m.bunyi[m.ib][0] <= m.t; m.ib++) {
      const [, apa, , , kuat] = m.bunyi[m.ib]
      if (apa === 0) { if (m.pecah && !m.sudah) { m.sudah = true; this.cb.sfx?.('pecah', clamp(kuat / 5, 0.3, 1)) } else this.cb.sfx?.('klik', clamp(Math.sqrt(kuat / 3.2), 0.08, 1)) }
      else if (apa === 1) { if (kuat > 0.25) this.cb.sfx?.('karet', clamp(kuat / 3.2, 0.1, 1)) }
      else this.cb.sfx?.('masuk', 1)
    }
    for (const j of m.jalur) {
      const { b, k, o, masuk } = j
      if (k[0] > m.t) continue
      if (masuk && m.t >= masuk.t) { if (!b.jatuh && b.ada) { saat(k, masuk.t, o); b.jatuh = { t: 0, x: b.x, z: b.z, lub: masuk.lub, vx: clamp((b.x - j.px) / dt, -40, 40) || 0, vz: clamp((b.z - j.pz) / dt, -40, 40) || 0 }; b.ada = false } continue }
      saat(k, m.t, o); j.px = b.x; j.pz = b.z
      b.x = o.x * K; b.z = o.z * K
      const w = Math.hypot(o.wx, o.wy, o.wz)
      if (w > 0.05) b.m.quaternion.premultiply(Q.setFromAxisAngle(V.set(o.wx / w, o.wy / w, o.wz / w), w * dt))
    }
  }
  jatuhkan(dt) {
    let ada = false
    for (const b of this.bola) {
      const j = b.jatuh; if (!j) continue
      ada = true; j.t += dt
      const [lx, lz, r] = j.lub, jr = r - R * 0.9
      b.x += j.vx * dt; b.z += j.vz * dt; j.vx *= 1 - dt * 5; j.vz *= 1 - dt * 5
      // terpantul di dinding kantong, turun makin cepat
      const ex = b.x - lx, ez = b.z - lz, d = Math.hypot(ex, ez)
      if (d > jr) { const s = (j.vx * ex + j.vz * ez) / d; if (s > 0) { j.vx -= (1.35 * s * ex) / d; j.vz -= (1.35 * s * ez) / d } const k = Math.max(jr, d - dt * 14) / d; b.x = lx + ex * k; b.z = lz + ez * k }
      b.y = R - 34 * j.t * j.t
      b.m.quaternion.premultiply(Q.setFromAxisAngle(V.set(0.7, 0, 0.7), dt * 14))
      if (b.y < -1.5) { b.jatuh = null; b.m.visible = false }
    }
    return ada
  }

  // ---------- stik ----------
  gambarStik(dt) {
    const s = this.meja.stik, c = this.bola[0], m = this.main, v = this.v
    let ang, tarik, sx, sy, tampak = true
    if (m) {
      if (m.t > 0.55) tampak = false
      const u = 1 + Math.min(0, m.t) / m.ayun // 0..1 selama ayunan
      ang = m.dari + beda(m.ang, m.dari) * halus(u / 0.55); sx = m.sx; sy = m.sy
      const jauh = 0.35 + 2.6 * m.pow
      tarik = m.t < 0 ? (u < 0.8 ? THREE.MathUtils.lerp(Math.max(0.35, this.tarik), jauh, halus(u / 0.8)) : jauh * (1 - ((u - 0.8) / 0.2) ** 2)) : -0.5 * halus(m.t / 0.12) * (0.3 + m.pow)
    } else if (v?.phase === 'aim' && c.ada && (this.saya ? this.siap && !this.seretBola : true)) {
      if (!this.saya) {
        const l = (this.lain ??= { ang: this.ang, pow: 0, sx: 0, sy: 0, ke: null })
        if (l.ke) { l.ang += beda(l.ke.ang, l.ang) * damp(12, dt); l.pow += (l.ke.pow - l.pow) * damp(12, dt); l.sx = l.ke.sx; l.sy = l.ke.sy }
      }
      const b = this.saya ? this : this.lain
      ang = b.ang; sx = b.sx; sy = b.sy; tarik = 0.35 + 2.6 * b.pow
      this.tarik = tarik
    } else tampak = false
    s.visible = tampak; if (!tampak) return
    if (m && m.t >= 0) { c.sx0 ??= 0; V.set(m.x0, R, m.z0) } else V.set(c.x, R, c.z)
    const dx = Math.cos(ang), dz = Math.sin(ang)
    // naikkan pangkal stik kalau ada karet atau bola di belakang bola putih
    let naik = 0.07
    for (let d = 0.8; d < 7; d += 0.4) { const x = V.x - dx * d, z = V.z - dz * d; if (Math.abs(x) > PX - 0.1 || Math.abs(z) > PZ - 0.1) naik = Math.max(naik, Math.atan2(0.3, d)); for (const b of this.bola) if (b.n && b.ada && Math.hypot(b.x - x, b.z - z) < R + 0.16) naik = Math.max(naik, Math.atan2(R + 0.22, d)) }
    naik = Math.min(naik, 0.8); this.naik = (this.naik ?? naik) + (naik - (this.naik ?? naik)) * damp(10, dt)
    const e = this.naik, px = -sx * R * 0.62, py = sy * R * 0.62
    s.rotation.set(0, -ang, -e, 'YXZ')
    const mundur = R * Math.sqrt(Math.max(0.1, 1 - 0.38 * (sx * sx + sy * sy))) + 0.05 + tarik
    s.position.set(V.x - dx * Math.cos(e) * mundur + dz * px, V.y + Math.sin(e) * mundur + py, V.z - dz * Math.cos(e) * mundur - dx * px)
  }

  // ---------- kamera ----------
  setMode(m) { this.mode = m; this.gerak = 1.5 }
  arahKamera() {
    const tegak = this.cam.aspect < 1, v = this.v, c = this.bola[0], m = this.main, P = V, q = this.kamera.tq ?? (this.kamera.tq = new THREE.Vector3())
    const tv = Math.tan((this.cam.fov * PI) / 360)
    const muat = (w, h) => Math.max(w / 2 / (tv * this.cam.aspect), h / 2 / tv)
    const atas = () => {
      // meja pas di antara papan skor (atas) dan kendali (bawah), jadi keenam lubangnya selalu terlihat
      const [w, h] = tegak ? [PZ * 2 + 4.3, PX * 2 + 4.3] : [PX * 2 + 4.3, PZ * 2 + 4.3], H = this.canvas.clientHeight || 1, a = Math.min(104, H * 0.17), b = Math.min(112, H * 0.19)
      const d = muat(w, (h * H) / (H - a - b)), g = ((a - b) / H) * d * tv
      P.set(tegak ? g : 0, d, tegak ? 0 : -g); q.set(P.x, 0, P.z)
    }
    const serong = () => { if (tegak) { const s = Math.cos(this.ang) >= 0 ? 1 : -1; P.set(-s * (PX + 11), 21, 0); q.set(-s * 0.5, 0, 0) } else { const d = muat(PX * 2 + 7.5, PZ * 2 + 5); P.set(0, d * 0.84, d * 0.62); q.set(0, 0, 0.35) } }
    if (this.mode === 'atas') return atas(), P
    if (!v || v.phase === 'ronde' || v.phase === 'over') return serong(), P
    if (m && m.t > 0.25) {
      // selama bola bergulir: serong lebar supaya semua terlihat
      if (m.t > 0.45) serong(); else return P.copy(this.kamera.p)
      return P
    }
    if (this.saya || this.mode === 'stik') {
      if (this.seretBola || !c.ada) return atas(), P
      const a = m ? m.ang : this.saya ? this.ang : this.lain?.ang ?? this.ang, n = this.pandang.naik, d = (tegak ? 9.5 : 7.5) * this.pandang.jarak * (1 + n * 0.9), e = Math.max(0.2 + n * 0.75, (this.naik ?? 0) + 0.24) // selalu di atas stik yang terangkat karena karet atau bola
      P.set(c.x - Math.cos(a) * d * Math.cos(e), R + d * Math.sin(e) + 0.35, c.z - Math.sin(a) * d * Math.cos(e))
      const maju = tegak ? 5 : 4.4; q.set(c.x + Math.cos(a) * maju, 0.1, c.z + Math.sin(a) * maju)
      return P
    }
    return serong(), P
  }
  gerakKamera(dt) {
    const k = this.kamera, P = this.arahKamera().clone(), r = this.awal || this.calm ? 1 : damp(this.main ? 2.6 : this.seret ? 16 : 5.5, dt)
    // memutari bola putih, bukan memotong lurus, supaya kamera tidak menembus meja
    k.p.lerp(P, r); k.q.lerp(k.tq, r); this.awal = false
    const atas = this.mode === 'atas' || this.seretBola
    // tepat dari atas, "atas layar" ditentukan letak meja; dari samping kembali ke tegak biasa
    k.up ??= new THREE.Vector3(0, 1, 0); k.up.lerp(atas ? (this.cam.aspect < 1 ? V.set(1, 0.001, 0) : V.set(0, 0.001, -1)) : V.set(0, 1, 0), r)
    this.cam.position.copy(k.p); this.cam.up.copy(k.up); this.cam.lookAt(k.q)
    this.meja.lampu.visible = k.p.y < 9.5
    return k.p.distanceTo(P) + k.q.distanceTo(k.tq)
  }

  // ---------- kendali ----------
  titik(cx, cy) {
    const b = this.canvas.getBoundingClientRect(); V2.set(((cx - b.left) / b.width) * 2 - 1, 1 - ((cy - b.top) / b.height) * 2)
    this.ray.setFromCamera(V2, this.cam); return this.ray.ray.intersectPlane(this.bidang, new THREE.Vector3())
  }
  down(cx, cy, sentuh) {
    if (!this.saya || this.v?.phase !== 'aim' || this.main || !this.siap) { this.seret = { x: cx, y: cy, lihat: true }; return 'lihat' }
    const p = this.titik(cx, cy), c = this.bola[0]
    if (this.v.tangan && p) {
      // jari dibandingkan di layar: bola kecil tetap mudah dipegang
      V.set(c.x, R, c.z).project(this.cam); const b = this.canvas.getBoundingClientRect(), d = Math.hypot(((V.x + 1) / 2) * b.width + b.left - cx, ((1 - V.y) / 2) * b.height + b.top - cy)
      if (d < (sentuh ? 44 : 30)) { this.seretBola = true; this.asal = [c.x, c.z]; this.seret = { x: cx, y: cy }; this.gerak = 1.5; return 'bola' }
    }
    this.seret = { x: cx, y: cy, ang: this.ang, p, gerak: 0 }
    return 'bidik'
  }
  bolehTaruh(x, z) { return Math.abs(x) <= PX - R && Math.abs(z) <= PZ - R && (this.v.tangan !== 'kepala' || x <= KEPALA) && this.bola.every((b) => !b.n || !b.ada || Math.hypot(b.x - x, b.z - z) >= 2 * R + 0.002) }
  move(cx, cy) {
    const s = this.seret; if (!s) return
    const dx = cx - s.x, dy = cy - s.y; s.x = cx; s.y = cy; this.gerak = 1
    if (this.seretBola) {
      const p = this.titik(cx, cy); if (!p) return
      const x = clamp(p.x, -PX + R, this.v.tangan === 'kepala' ? KEPALA : PX - R), z = clamp(p.z, -PZ + R, PZ - R), c = this.bola[0]
      c.x = x; c.z = z; this.salahTaruh = !this.bolehTaruh(x, z)
      if (!this.salahTaruh) { this.asal = [x, z]; this.cb.taruh?.(x / K, z / K, false) }
      return
    }
    if (s.lihat) return
    s.gerak += Math.abs(dx) + Math.abs(dy)
    if (this.mode === 'atas') {
      // dari atas: geser jari memutar bidikan mengelilingi bola putih; ketuk = bidik ke titik itu
      const a = this.titik(cx - dx, cy - dy), b = this.titik(cx, cy), c = this.bola[0]; if (!a || !b) return
      const ra = Math.hypot(a.x - c.x, a.z - c.z), rb = Math.hypot(b.x - c.x, b.z - c.z); if (Math.min(ra, rb) < 0.4) return
      this.putar(beda(Math.atan2(b.z - c.z, b.x - c.x), Math.atan2(a.z - c.z, a.x - c.x)))
    } else {
      // gerakan pelan = bidikan halus
      const k = Math.min(1, 0.25 + Math.abs(dx) / 14); this.putar(dx * 0.0026 * k)
      this.pandang.naik = clamp(this.pandang.naik + dy * 0.004, 0, 1)
    }
  }
  up(cx, cy) {
    const s = this.seret; this.seret = null
    if (this.seretBola) { this.seretBola = false; this.salahTaruh = false; [this.bola[0].x, this.bola[0].z] = this.asal; this.arahAwalPecah(); this.cb.taruh?.(this.asal[0] / K, this.asal[1] / K, true); this.gerak = 1.5; return }
    if (s && !s.lihat && s.gerak < 6 && this.mode === 'atas') { const p = this.titik(cx, cy), c = this.bola[0]; if (p && Math.hypot(p.x - c.x, p.z - c.z) > 0.5) { this.ang = Math.atan2(p.z - c.z, p.x - c.x); this.cb.bidik?.(); this.gerak = 1 } }
  }
  arahAwalPecah() { const c = this.bola[0]; if (this.v.pecah) this.ang = Math.atan2(-c.z, -KEPALA - c.x); else this.arahAwal(); this.cb.bidik?.() }
  putar(d) { if (!this.saya || !this.siap) return; this.ang = beda(this.ang + d, 0); this.cb.bidik?.(); this.gerak = 1 }
  zoom(d) { this.pandang.jarak = clamp(this.pandang.jarak * (1 + d), 0.6, 1.8); this.gerak = 1 }
  setTenaga(p) { this.pow = p; this.gerak = 1 }
  setEfek(x, y) { this.sx = x; this.sy = y; this.gerak = 1 }
  /** tembakan sendiri: stik mulai mengayun tanpa menunggu server */
  letakPutih() { const c = this.bola[0]; return [c.x / K, c.z / K] }

  // ---------- bingkai ----------
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.r.setPixelRatio(Math.min(this.pr, Math.sqrt((this.low ? 1.5e6 : 3.4e6) / (w * h)))); this.r.setSize(w, h, false)
    this.cam.aspect = w / h; this.cam.fov = w < h ? 48 : 38; this.cam.updateProjectionMatrix(); this.awal = true; this.gerak = 1
  }
  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0); this.last = now
    if (document.visibilityState !== 'visible') return
    this.t += dt
    this.gerak -= dt
    const jatuh = this.bola.some((b) => b.jatuh), sibuk = this.main || jatuh || this.gerak > 0 || this.seret || this.v?.tangan && this.saya || this.lain?.ke
    if (!sibuk) { if ((this.hening = !this.hening)) return; if (this.diam > 8) return } // meja diam: tidak menggambar ulang
    // tab yang tersendat: kejar waktu lintasan dalam potongan kecil supaya putaran dan jatuhnya tetap benar
    let sisa = this.main ? Math.min(0.5, (now - (this.lastMain ?? now)) / 1000) : dt; this.lastMain = now
    if (!this.main) sisa = dt
    while (sisa > 0) { const d = Math.min(sisa, 1 / 60); this.langkah(d); this.jatuhkan(d); sisa -= d }
    this.gambarStik(dt)
    const pindah = this.gerakKamera(dt)
    this.gambarBantu()
    let i = 0
    for (const b of this.bola) { const ada = b.ada || b.jatuh; b.m.visible = !!ada; if (ada) b.m.position.set(b.x, b.y, b.z); this.meja.teduh.setMatrixAt(i++, b.ada ? M.makeTranslation(b.x, 0.012, b.z) : M.compose(S0, Q.identity(), S0)) }
    this.meja.teduh.instanceMatrix.needsUpdate = true
    this.r.render(this.scene, this.cam)
    this.diam = sibuk || pindah > 0.01 ? 0 : (this.diam ?? 0) + 1
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.meja.dispose()
    for (const m of Object.values(this.g)) { m.geometry.dispose(); m.material.dispose() }
    this.r.dispose(); this.r.forceContextLoss()
  }
}
