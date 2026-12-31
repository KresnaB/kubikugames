// Mesin tampilan Kubiku Kart (three.js). Server memegang fisika; di sini hanya menggambar, memuluskan, dan efek.
import * as THREE from 'three'
import { COLORS, CC } from './kartChars.js'
import { makeKart, propGeos, GLOWS, portraits as renderPortraits, toon } from './kartModels.js'
import { World, wrap } from './kartWorld.js'

// bit efek, sama dengan FX_* di src/games/kart.rs
export const FX = { BOOST: 1, NOVA: 2, PERISAI: 4, SPIN: 8, KECIL: 16, GLIDE: 32, WRONG: 64, AIR: 128, TRICK: 256, DRAFT: 512, SILUMAN: 1024, TINTA: 2048, FALL: 4096, METEOR: 8192, INCAR: 16384, SERET: 32768 }
export const DRIFT_COLORS = ['#ffffff', '#2ee6c8', '#ffb52e', '#ff4fd8']
const ORBIT = { 3: 'h1', 4: 'p1', 5: 'p2' } // id senjata di server yang mengorbit (lebih dari satu) atau diseret di belakang (satu)
// laju belok saat drift, sama dengan rumus drift di drive() pada src/games/kart.rs; s > 0 = setir ke dalam tikungan
const driftRate = (bike, s) => (bike ? 1.02 : 0.94) + (s > 0 ? 0.92 : 0.62) * s
const BOOM = { bom: ['#ff4fd8', '#6d3fe0', '#ffd0f5'], emas: ['#ffc21f', '#ff7a1f', '#fff2b0'] }
const PARTY = ['#ff5a5f', '#ffc928', '#3fd6f2', '#ff5fb0', '#2fce6b', '#fffdf5']
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), MX = new THREE.Matrix4(), E = new THREE.Euler(), C = new THREE.Color()

let faces // potret pembalap cukup dirender sekali per sesi

/** Kumpulan kubus kecil untuk percikan, debu, dan asap: satu draw call */
export class Bits {
  constructor(n) {
    this.n = n
    this.p = Array.from({ length: n }, () => ({ life: 0 }))
    this.i = 0
    this.im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n)
    this.im.frustumCulled = false
    for (let i = 0; i < n; i++) this.im.setColorAt(i, C.set('#fff'))
  }
  emit(x, y, z, vx, vy, vz, size, life, color, g = 20, grow = 0) {
    const p = this.p[this.i]
    Object.assign(p, { x, y, z, vx, vy, vz, size, life, max: life, g, grow, r: Math.random() * 6 })
    this.im.setColorAt(this.i, C.set(color))
    this.im.instanceColor.needsUpdate = true
    this.i = (this.i + 1) % this.n
  }
  burst(x, y, z, n, colors, spd = 12, size = 0.5, life = 0.7, k = null) {
    const ix = (k?.t?.vx ?? 0) * 0.85, iz = (k?.t?.vz ?? 0) * 0.85 // ikut laju kart supaya tidak tertinggal ke arah kamera
   
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, s = spd * (0.4 + Math.random() * 0.8); this.emit(x, y, z, ix + Math.cos(a) * s, 4 + Math.random() * spd * 0.8, iz + Math.sin(a) * s, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), colors[(Math.random() * colors.length) | 0]) }
  }
  update(dt, cam) {
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i]
      if (p.life <= 0) { if (p.off) continue; p.off = true; this.im.setMatrixAt(i, MX.makeScale(0, 0, 0)); continue }
      p.off = false
      p.life -= dt; p.vy -= p.g * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      const k = Math.max(0, p.life / p.max), s = p.size * (p.grow ? (1 + p.grow * (1 - k)) * Math.min(1, k * 2.4) : k) * clamp((Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) - 3.5) / 4, 0, 1) // mengecil di dekat kamera
      this.im.setMatrixAt(i, MX.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r + p.life * 6, p.r * 2, p.life * 4)), S.setScalar(s)))
    }
    this.im.instanceMatrix.needsUpdate = true
  }
}

/** Bekas ban saat drift: cincin segi empat yang ditimpa bergiliran */
class Skids {
  constructor(n) {
    this.n = n; this.i = 0
    const g = new THREE.BufferGeometry(), idx = []
    for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#20173a', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    this.mesh.frustumCulled = false
  }
  add(a, b, wx, wz) {
    const p = this.mesh.geometry.attributes.position, o = this.i * 12
    p.array.set([a.x - wx, a.y + 0.06, a.z - wz, a.x + wx, a.y + 0.06, a.z + wz, b.x - wx, b.y + 0.06, b.z - wz, b.x + wx, b.y + 0.06, b.z + wz], o)
    p.needsUpdate = true
    this.i = (this.i + 1) % this.n
  }
}

export function nameTag(name, color) {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 64
  const g = c.getContext('2d')
  g.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif'
  const t = name.length > 13 ? name.slice(0, 12) + '…' : name, w = Math.min(250, g.measureText(t).width + 34)
  g.fillStyle = 'rgba(27,20,48,.82)'
  g.beginPath(); g.roundRect(128 - w / 2, 8, w, 46, 16); g.fill()
  g.fillStyle = color
  g.fillRect(128 - w / 2 + 14, 48, w - 28, 4)
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(t, 128, 29)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  s.scale.set(5, 1.25, 1)
  return s
}

export class KartEngine {
  constructor(canvas, track, players, myId, cc = 150) {
    this.canvas = canvas
    this.myId = myId
    this.base = (CC[cc] ?? CC[150]).base
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.toneMapping = THREE.NoToneMapping
    r.shadowMap.enabled = !this.low
    this.maxPr = Math.min(devicePixelRatio || 1, this.low ? 1.6 : 2)
    this.pr = Math.min(this.maxPr, this.low ? 1.3 : 1.75)
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(64, 1, 0.5, 1700)
    this.world = new World(track, { low: this.low, aniso: Math.min(this.low ? 4 : 8, r.capabilities.getMaxAnisotropy()) })
    this.scene.add(this.world.group)
    const th = this.world.th
    this.scene.fog = new THREE.Fog(th.fog[0], th.fog[1], th.fog[2])
    this.scene.add(new THREE.HemisphereLight(...th.hemi))
    const sun = (this.sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]))
    this.sunDir = new THREE.Vector3(...th.sun[2]).normalize()
    if (!this.low) {
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      const c = sun.shadow.camera
      c.left = c.bottom = -62; c.right = c.top = 62; c.near = 10; c.far = 320
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5
    }
    this.scene.add(sun, sun.target)
    this.bits = new Bits(this.low ? 220 : 460)
    this.skids = new Skids(this.low ? 260 : 700)
    this.scene.add(this.bits.im, this.skids.mesh)
    const G = propGeos()
    this.props = G
    this.pm = toon()
    this.gm = new THREE.MeshBasicMaterial({ vertexColors: true })
    this.ents = new Map() // jebakan & proyektil di lintasan
    this.waves = []
    this.blob = new THREE.MeshBasicMaterial({ color: '#150d2b', transparent: true, opacity: this.low ? 0.4 : 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    this.blobGeo = new THREE.CircleGeometry(this.low ? 1.9 : 1.6, 18).rotateX(-Math.PI / 2)
    this.karts = new Map()
    this.setPlayers(players)
    this.input = { steer: 0, gas: false, brake: false, drift: false }
    this.phase = 'race'
    this.camFar = false
    this.off = null
    this.ms = 0; this.msAt = performance.now()
    this.shake = 0; this.t = 0; this.fov = 64; this.camYaw = null; this.cy = 0; this.fly = 0
    this.cp = new THREE.Vector3(); this.look = new THREE.Vector3()
    this.resize()
    this.last = performance.now(); this.acc = 0; this.frames = 0
    r.setAnimationLoop(() => this.frame())
  }

  portraits() { return (faces ??= renderPortraits(this.r)) }

  setPlayers(players) {
    for (const p of players) {
      let k = this.karts.get(p.id)
      const kit = p.kit.join()
      if (k) { k.turn = p.turn; k.bike = p.bike }
      if (k && k.ch === p.char && k.kit === kit) continue
      const m = makeKart(p.char, p.color, p.kit)
      if (k) { this.scene.remove(k.m.root); k.m.free(); k.m = m; k.ch = p.char; k.kit = kit; k.tag && m.root.add(k.tag) } else {
        k = { id: p.id, ch: p.char, kit, turn: p.turn, bike: p.bike, open: 0, size: 1, color: COLORS[p.color % 8], m, x: 0, y: 0, z: 0, yaw: 0, fresh: true, spin: 0, slip: 0, roll: 0, pitch: 0, hop: 0, vyV: 0, fx: 0, lvl: 0, dir: 0, seg: 0, wheel: 0, steer: 0, trick: 0, spd: 0, seedT: 0 }
        k.shadow = new THREE.Mesh(this.blobGeo, this.blob)
        this.scene.add(k.shadow)
        if (p.id !== this.myId) { k.tag = nameTag(p.name, k.color); k.tag.position.y = 5.2; m.root.add(k.tag) }
        this.karts.set(p.id, k)
      }
      m.root.position.set(k.x, k.y, k.z)
      this.scene.add(m.root)
    }
    this.focus = this.karts.get(this.myId) ?? [...this.karts.values()][0]
  }

  setLocalInput(i) { this.input = i }
  applyPhase(phase, cd) {
    if (phase !== this.phase) { this.phase = phase; this.phaseT = 0; if (phase === 'count') this.camYaw = null }
    this.world.setLights(phase === 'count' ? (cd > 3 ? -1 : cd) : phase === 'pick' ? -1 : 0)
  }

  applySnap(s) {
    const now = performance.now()
    if (s.ms > 0) {
      // jam server: ambil jeda terkecil, geser pelan kalau jaringan berubah
      const o = now - s.ms
      this.off = this.off === null || Math.abs(o - this.off) > 900 ? o : Math.min(o, this.off + 0.6)
    }
    const step = s.ms - this.ms
    this.ms = s.ms; this.msAt = now
    for (const r of s.ks) {
      const k = this.karts.get(r[0])
      if (!k) continue
      const x = r[1] / 100, y = r[2] / 100, z = r[3] / 100, yaw = r[4] / 1000
      const ok = step > 0 && step < 160 && !k.fresh
      const t = { x, y, z, yaw, vx: r[18] / 100, vz: r[19] / 100, vy: ok ? (y - k.t.y) / (step / 1000) : 0, vyaw: ok ? wrap(yaw - k.t.yaw) / (step / 1000) : 0, gy: r[17] / 100 }
      k.t = t
      k.spd = r[5] / 100; k.rank = r[7]; k.item = r[8]; k.cnt = r[15]; k.fxOld = k.fx; k.fx = r[10]; k.lvl = r[11]; k.dir = r[12]; k.srvSteer = r[13] / 10; k.done = !!r[14]
      // lompat langsung kalau terlalu jauh, atau saat baru diangkat dari jurang
      k.lift = !!(k.fx & FX.FALL) && y - t.gy < 12
      if (k.fresh || Math.hypot(k.x - x, k.z - z) > 18 + Math.abs(k.spd) * 0.25 || (k.lift && y - k.y > 5)) {
        if (k === this.focus && !k.fresh) this.cut = true; k.x = x; k.y = y; k.z = z; k.yaw = yaw; k.fresh = false; k.seg = -1 }
    }
    this.world.setMask(this.world.boxes, s.b)
    this.world.setMask(this.world.gems, s.g)
    const seen = new Set()
    const put = (key, name, x, y, z, extra, from) => {
      seen.add(key)
      let e = this.ents.get(key)
      if (!e) {
        const glow = GLOWS.includes(name), m = new THREE.Mesh(this.props[name], glow ? this.gm : this.pm)
        m.castShadow = !glow
        m.position.set(x / 100, y / 100, z / 100)
        this.scene.add(m)
        e = { m, age: 0, from: from && { x: from.x, y: from.y + 2, z: from.z } }
        this.ents.set(key, e)
      }
      Object.assign(e, { x: x / 100, y: y / 100, z: z / 100, ...extra })
    }
    for (const [id, kind, x, y, z, owner, arm] of s.h) put('h' + id, 'h' + kind, x, y, z, { kind }, arm > 0 && this.karts.get(owner))
    for (const [id, kind, x, y, z, yaw, spd] of s.p) put('p' + id, 'p' + kind, x, y, z, { proj: kind, yaw: yaw / 1000, spd: spd / 100 })
    for (const [key, e] of this.ents) if (!seen.has(key)) { this.scene.remove(e.m); this.ents.delete(key) }
  }

  /** efek visual dari event server */
  event(e) {
    const B = this.bits, k = this.karts.get(e.by), me = e.by === this.myId
    const at = (id) => this.karts.get(id)
    switch (e.kind) {
      case 'use':
        if (e.item === 'pulsa') { this.wave(e.x, e.y, e.z, '#7af5df', 30, 80, 4); B.burst(e.x, e.y + 2, e.z, 26, ['#7af5df', '#fffdf5'], 16, 0.5); if (me) this.shake = Math.max(this.shake, 0.5) }
        else if (e.item === 'nova') B.burst(e.x, e.y + 2, e.z, 34, PARTY, 13, 0.4, 0.9, k)
        else if (e.item === 'penyusut') { this.wave(e.x, e.y + 1, e.z, '#c9b4ff', 60, 150, 14); for (const o of this.karts.values()) if (o !== k) this.beam(o) }
        else if (e.item === 'siluman') B.burst(e.x, e.y + 2, e.z, 24, ['#c9b4ff', '#fffdf5'], 7, 0.6, 0.8, k)
        else if (e.item === 'roket' || e.item === 'reaktor' || e.item === 'meteor') B.burst(e.x, e.y + 1, e.z, 14, ['#ff4d2e', '#ff9d1f'], 9, 0.36, 0.5, k)
        break
      case 'boom': { const c = BOOM[e.item]; this.wave(e.x, e.y, e.z, c[0], e.r, 34, 6); B.burst(e.x, e.y + 1.5, e.z, 60, c, 20, 0.8, 0.9); const f = this.focus; if (f && Math.hypot(f.x - e.x, f.z - e.z) < 45) this.shake = Math.max(this.shake, 0.9); break }
      case 'ink': { const o = at(e.to); if (o) o.inkT = 1.5; break }
      case 'steal': { const o = at(e.to); if (o) B.burst(o.x, o.y + 3, o.z, 16, ['#c9b4ff', '#6d3fe0'], 8, 0.5); break }
      case 'glide': if (k) B.burst(k.x, k.y + 1, k.z, 18, ['#ffffff', '#7af5df'], 9, 0.45, 0.7, k); break
      case 'ring': if (k) B.burst(k.x, k.y + 1.5, k.z, 22, ['#7af5df', '#ffd23d', '#ffffff'], 11, 0.4, 0.6, k); break
      case 'box': B.burst(e.x, e.y + 2.2, e.z, 16, ['#7c3aed', '#ffd23d', '#ff5fb0'], 10, 0.36); break
      case 'gem': if (k) B.burst(k.x, k.y + 1.6, k.z, 5, ['#ffc928', '#fff3b0'], 6, 0.3, 0.4, k); break
      case 'bump': B.burst(e.x, e.y + 0.8, e.z, 10, ['#fff3b0', '#ffc928'], 9, 0.35, 0.4); if (e.a === this.myId || e.b === this.myId) this.shake = Math.max(this.shake, 0.4); break
      case 'pantul': { const m = this.world.movers[e.m]; if (m) m.hit = 1; B.burst(e.x, e.y + 1.5, e.z, 12, PARTY, 9, 0.35, 0.4); if (me) this.shake = Math.max(this.shake, 0.4); break }
      case 'wall': B.burst(e.x, e.y + 0.8, e.z, 8, ['#fffdf5', '#ff9d1f'], 8, 0.35, 0.4); if (me) this.shake = Math.max(this.shake, 0.35); break
      case 'hit': {
        B.burst(e.x, e.y + 1.4, e.z, 22, e.item === 'slime' ? ['#2fce6b', '#5cf08c'] : e.item === 'api' ? ['#ff6a1f', '#ffd23d'] : ['#ff5a5f', '#ffc928', '#fffdf5'], 12, 0.42)
        if (e.to === this.myId) this.shake = 1
        break
      }
      case 'block': { const o = at(e.to); if (o) B.burst(o.x, o.y + 3, o.z, 18, ['#5fe9ff', '#ffffff'], 10, 0.6); break }
      case 'dodge': if (k) B.burst(k.x, k.y, k.z, 8, ['#3fd6f2'], 7, 0.4); break
      case 'trick': if (k) { k.trick = 1; k.trickAxis = (Math.random() * 3) | 0; B.burst(k.x, k.y + 1, k.z, 14, PARTY, 8, 0.32, 0.6, k) } break
      case 'land': if (k) { k.hop = -0.35; for (let i = 0; i < 10; i++) { const a = i * 0.63; B.emit(k.x, k.y + 0.3, k.z, Math.cos(a) * 9, 1.5, Math.sin(a) * 9, 0.42, 0.35, '#fffdf5', 4, 0.8) } } break
      case 'launch': case 'drift_boost': case 'pad': case 'draft': if (k) B.burst(k.x, k.y + 0.8, k.z, 10, e.kind === 'drift_boost' ? [DRIFT_COLORS[e.lvl]] : ['#ffd23d', '#ff7a1f'], 9, 0.32, 0.45, k); break
      case 'fall': if (k) B.burst(k.x, k.y + 1, k.z, 12, ['#fffdf5', '#3fd6f2'], 7, 0.4, 0.6); break
      case 'finish': if (k) B.burst(k.x, k.y + 3, k.z, 60, PARTY, 17, 0.45, 1.5, k)
    }
  }

  /** cincin energi yang membesar sampai radius max */
  wave(x, y, z, color, max, spd, h) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }))
    m.position.set(x, y, z)
    this.scene.add(m)
    this.waves.push({ m, r: 1, max, spd, h })
  }
  /** sinar dari langit yang mengikuti kart sebentar */
  beam(k) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 60, 14, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: '#c9b4ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }))
    this.scene.add(m)
    this.waves.push({ m, k, life: 0.7 })
  }

  resize() {
    const w = this.canvas.clientWidth || 640, h = this.canvas.clientHeight || 400
    this.r.setPixelRatio(this.pr)
    this.r.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    this.wide = w / h
    this.offset()
  }
  offset() {
    const w = this.canvas.clientWidth || 640, h = this.canvas.clientHeight || 400
    if (this.shNow) this.cam.setViewOffset(w, h, this.shNow[0] * w, this.shNow[1] * h, w, h); else this.cam.clearViewOffset()
  }

  /** segmen jalan terdekat, dicari di sekitar yang lama supaya jalan layang tidak tertukar */
  segOf(k) {
    const P = this.world.pts, n = P.length, d = (i) => (P[i].x - k.x) ** 2 + (P[i].z - k.z) ** 2 + (P[i].y - k.y) ** 2
    let best = 0, bd = 1e12
    if (k.seg < 0) { for (let i = 0; i < n; i++) { const v = d(i); if (v < bd) { bd = v; best = i } } } else for (let j = -5; j <= 5; j++) { const i = (k.seg + j + n) % n, v = d(i); if (v < bd) { bd = v; best = i } }
    return (k.seg = best)
  }
  /** tinggi jalan di bawah (x, z) sekitar segmen i; null = jurang */
  groundAt(x, z, i) {
    const W = this.world, p = W.pts[i], q = W.pts[(i + 1) % W.n], dx = x - p.x, dz = z - p.z
    return W.ground(i, clamp((dx * p.tx + dz * p.tz) / Math.hypot(q.x - p.x, q.z - p.z), -1, 1), dx * p.rx + dz * p.rz)
  }
  slopeAt(k, yaw) {
    const i = k.seg, W = this.world, p = W.pts[i], q = W.pts[(i + 1) % W.n], L = Math.hypot(q.x - p.x, q.z - p.z)
    const along = ((k.x - p.x) * p.tx + (k.z - p.z) * p.tz) / L
    let sl = (q.y - p.y) / L
    const [len, h] = W.track.ramp
    for (const r of W.track.ramps) { const u = i + along - r; if (u >= 0 && u < len) sl += h / (len * L) }
    const c = Math.cos(yaw - Math.atan2(p.tx, p.tz)), s = Math.sin(yaw - Math.atan2(p.tx, p.tz))
    return [Math.atan(sl * c), Math.atan(sl * s)]
  }

  stepKart(k, dt, age) {
    const t = k.t, m = k.m, me = k.id === this.myId && !k.done
    if (!t) return
    const live = this.phase === 'race', a = live ? age : 0
    // maju dengan laju sendiri, lalu dikoreksi halus ke posisi server
    if (live) { k.x += t.vx * dt; k.z += t.vz * dt }
    const c = damp(live ? 11 : 20, dt)
    k.x += (t.x + t.vx * a - k.x) * c
    k.z += (t.z + t.vz * a - k.z) * c
    const air = k.fx & FX.AIR
    if (live) k.y += t.vy * dt
    k.y += (t.y + t.vy * a - k.y) * damp(air ? 14 : 22, dt)
    // tebakan posisi tidak boleh melewati permukaan jalan (mis. sesaat sebelum mendarat, atau saat menanjak)
    this.segOf(k)
    const fall = k.fx & FX.FALL, road = fall ? null : this.groundAt(k.x, k.z, k.seg)
    if (road !== null && k.y < road && k.y > road - 6) k.y = road
    const srv = t.yaw + clamp(t.vyaw, -2.4, 2.4) * a, st = me ? this.input.steer : k.srvSteer ?? 0
    if (me && live && !(k.fx & (FX.SPIN | FX.METEOR))) {
      // belokan pemain sendiri diprediksi dengan rumus server supaya setir terasa langsung
      const turn = k.turn
      if (k.dir && this.input.drift) k.yaw -= k.dir * driftRate(k.bike, st * k.dir) * turn * dt
      else k.yaw -= st * (1.75 - 0.55 * clamp(k.spd / this.base, 0, 1)) * turn * Math.min(1, Math.abs(k.spd) / (this.base * 0.3)) * Math.sign(k.spd) * (k.fx & FX.GLIDE ? 0.7 : air ? 0.45 : 1) * dt
      k.yaw += wrap(srv - k.yaw) * damp(7, dt)
    } else k.yaw += wrap(srv - k.yaw) * damp(14, dt)

    // sikap badan
    const boost = k.fx & (FX.BOOST | FX.NOVA)
    const gl = k.fx & FX.GLIDE
    const [pt, rl] = gl ? [clamp(t.vy * 0.018, -0.35, 0.25), st * 0.42] : air ? [clamp(t.vy * 0.025, -0.3, 0.35), 0] : this.slopeAt(k, k.yaw)
    k.pitch += (pt - k.pitch) * damp(air ? 5 : 14, dt)
    k.roll += (rl - k.roll) * damp(10, dt)
    k.slip += ((k.dir ? -k.dir * (0.34 + 0.1 * st * k.dir) : -st * 0.07) - k.slip) * damp(9, dt)
    k.steer += (st - k.steer) * damp(14, dt)
    k.vyV += (-k.hop * 260 - k.vyV * 16) * dt
    k.hop += k.vyV * dt
    k.spin = k.fx & FX.SPIN ? k.spin + dt * 13 : k.spin ? (k.spin % (Math.PI * 2)) * (1 - damp(10, dt)) : 0
    if (Math.abs(k.spin) < 0.01) k.spin = 0
    if (k.trick > 0) k.trick = Math.max(0, k.trick - dt * 1.7)
    const tr = (1 - (1 - k.trick) ** 2) * Math.PI * 2 * (k.trick > 0 ? 1 : 0)
    m.root.position.set(k.x, k.y, k.z)
    m.root.rotation.set(-k.pitch, k.yaw, k.roll, 'YXZ')
    const idle = Math.sin(this.t * 30 + k.id) * (this.phase === 'race' ? 0.012 : 0.03)
    m.body.position.y = idle + Math.max(0, k.hop)
    m.body.scale.set(1 - k.hop * 0.25, 1 + k.hop * 0.5, 1 - k.hop * 0.25)
    // motor rebah ke dalam tikungan, mobil sedikit miring keluar
    const lean = k.bike && !air ? (k.dir ? k.dir * -0.42 : 0) + st * 0.2 : k.dir ? k.dir * 0.09 : st * 0.05
    k.lean = (k.lean ?? 0) + (lean - (k.lean ?? 0)) * damp(10, dt)
    m.body.rotation.set(k.trickAxis === 1 ? tr : boost && !air ? (k.bike ? -0.16 : -0.07) : 0, k.slip + k.spin + (k.trickAxis === 0 ? tr : 0), k.lean + (k.trickAxis === 2 ? tr : 0))
    m.driver.rotation.set(boost ? -0.12 : 0, -k.steer * 0.32, k.steer * 0.12)
    k.wheel += (k.spd * dt) / 0.52
    m.spin.forEach((p) => p.children.forEach((w) => (w.rotation.x = k.wheel)))
    m.fronts.forEach((p) => (p.rotation.y = -k.steer * 0.42))
    m.flames.forEach((f, i) => { f.visible = !!boost; if (boost) f.scale.set(1, 0.9 + Math.sin(this.t * 50 + i) * 0.3 + Math.random() * 0.4, 1) })
    // glider: membuka saat terbang, saat diangkat dari jurang, dan saat dipilih di layar rakit
    k.open += ((gl || k.lift || (me && this.phase === 'pick' && this.showGlider) ? 1 : 0) - k.open) * damp(gl ? 9 : 12, dt)
    m.glider.visible = k.open > 0.03
    if (m.glider.visible) { m.glider.scale.set(k.open, 0.4 + 0.6 * k.open, k.open); m.glider.rotation.z = Math.sin(this.t * 3 + k.id) * 0.05 * k.open }
    k.size += ((k.fx & FX.KECIL ? 0.5 : 1) - k.size) * damp(8, dt)
    m.root.scale.setScalar(k.size)
    const meteor = !!(k.fx & FX.METEOR), ghost = !!(k.fx & FX.SILUMAN)
    m.inner.visible = !meteor
    m.capsule.visible = meteor
    if (meteor) m.capsule.rotation.z = this.t * 2.4
    if (ghost !== k.ghost) { k.ghost = ghost; m.mat.transparent = ghost; m.mat.opacity = ghost ? (me ? 0.4 : 0.14) : 1; m.mat.needsUpdate = true; m.lines.forEach((l) => (l.visible = !ghost)) }
    m.shield.visible = !!(k.fx & FX.PERISAI)
    if (m.shield.visible) m.shield.scale.setScalar(1 + Math.sin(this.t * 5) * 0.03)
    k.inkT = Math.max(0, (k.inkT ?? 0) - dt)
    m.squid.visible = k.inkT > 0
    if (m.squid.visible) { const q = 1 - k.inkT / 1.5; m.squid.position.set(0, 7.6 - Math.sin(q * Math.PI) * 2.2, 2.2); m.squid.rotation.y = q * 9; if (live && q > 0.35 && q < 0.75) this.bits.emit(k.x, k.y + 5, k.z, t.vx + (Math.random() - 0.5) * 6, -4, t.vz + (Math.random() - 0.5) * 6, 0.7, 0.5, '#1b1430', 12) }
    m.orbit.visible = k.cnt > 1 && !!ORBIT[k.item] && !ghost && !meteor
    if (m.orbit.visible) {
      m.orbit.rotation.y = this.t * 2.6
      m.orbit.children.forEach((o, i) => { o.visible = i < k.cnt; if (o.visible && k.orb !== k.item) { o.geometry = this.props[ORBIT[k.item]]; o.material = k.item === 3 ? this.pm : this.gm; o.scale.setScalar(k.item === 3 ? 0.42 : 0.62) } })
      k.orb = k.item
    } else k.orb = 0
    // senjata yang ditahan terseret di belakang kart sebagai tameng
    const drag = k.fx & FX.SERET && ORBIT[k.item] && !ghost && !meteor && !fall
    if (drag) {
      if (!k.tow) m.root.add((k.tow = new THREE.Mesh(this.props.h1, this.pm)))
      const slime = k.item === 3
      k.tow.geometry = this.props[ORBIT[k.item]]
      k.tow.material = slime ? this.pm : this.gm
      k.tow.scale.setScalar(slime ? 0.44 : 0.7)
      k.tow.position.set(Math.sin(this.t * 6 + k.id) * 0.25 + st * 0.5, slime ? 0.12 : 0.8, -3)
      if (!slime) k.tow.rotation.y = this.t * 5
    }
    if (k.tow) k.tow.visible = !!drag
    m.dizzy.visible = !!(k.fx & FX.SPIN)
    if (m.dizzy.visible) m.dizzy.rotation.y = this.t * 5
    m.mat.emissive.set(k.fx & FX.NOVA ? PARTY[((this.t * 12) | 0) % 5] : '#000000')
    m.mat.emissiveIntensity = k.fx & FX.NOVA ? 0.38 : 0
    const gy = air ? Math.min(k.y, road ?? t.gy) : k.y
    if (fall && !k.lift) m.body.rotation.x += (k.tumble = (k.tumble ?? 0) + dt * 5)
    else k.tumble = 0
    // yang jatuh lenyap di permukaan air / tanah, bukan menembusnya
    const W = this.world, wet = W.th.water ? W.th.water[1] : -99, sunk = !!fall && !k.lift && k.y < Math.max(wet, W.height(k.x, k.z))
    if (sunk && !k.sunk) this.bits.burst(k.x, Math.max(wet, W.height(k.x, k.z)) + 0.5, k.z, 26, k.y < wet ? ['#ffffff', '#bff3ff'] : [W.th.side, '#fffdf5'], 11, 0.8, 0.9)
    k.sunk = sunk
    // kart lain yang menempel di depan kamera disembunyikan supaya tidak menutupi pandangan
    m.root.visible = k.shadow.visible = !sunk && (k === this.focus || this.cam.position.distanceTo(m.root.position) > (this.phase === 'pick' ? 8.5 : 4))
    k.shadow.position.set(k.x, gy + 0.1, k.z)
    k.shadow.rotation.set(-(air ? 0 : k.pitch), k.yaw, air ? 0 : k.roll, 'YXZ')
    k.shadow.scale.setScalar(clamp(1.15 - (k.y - gy) * 0.05, 0.5, 1.15) * k.size)
    if (k.tag) { const d = this.cam.position.distanceTo(m.root.position); k.tag.visible = !ghost && d < 75 && d > 6 && this.phase !== 'pick'; k.tag.scale.set(0.1 * d + 1.7, (0.1 * d + 1.7) / 4, 1) }

    // percikan & debu
    k.seedT += dt
    const every = this.low ? 0.05 : 0.026
    if (k.seedT < every || !live) return
    k.seedT = 0
    const sn = Math.sin(k.yaw + k.slip), cs = Math.cos(k.yaw + k.slip), B = this.bits
    const wd = k.bike ? 0.18 : 1.2, wheelAt = (s) => ({ x: k.x - sn * 1.25 - cs * s * wd, y: k.y, z: k.z - cs * 1.25 + sn * s * wd })
    if (k.dir && !air) {
      for (const s of [-1, 1]) {
        const w = wheelAt(s), old = s < 0 ? k.skL : k.skR
        if (old && Math.hypot(old.x - w.x, old.z - w.z) < 6) this.skids.add(old, w, cs * 0.3, -sn * 0.3)
        if (s < 0) k.skL = w; else k.skR = w
        if (k.lvl > 0) for (let i = 0; i < 2; i++) B.emit(w.x, w.y + 0.25, w.z, t.vx * 0.7 + (Math.random() - 0.5) * 9 + cs * s * 3, 3 + Math.random() * 6, t.vz * 0.7 + (Math.random() - 0.5) * 9 - sn * s * 3, 0.2 + k.lvl * 0.07, 0.3, Math.random() < 0.25 ? '#ffffff' : DRIFT_COLORS[k.lvl], 24)
        else B.emit(w.x, w.y + 0.3, w.z, (Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4, 0.32, 0.3, '#efe9ff', 0, 0.8)
      }
    } else k.skL = k.skR = null
    if (boost && !air) { const w = wheelAt(Math.random() < 0.5 ? -0.5 : 0.5); B.emit(w.x, w.y + 0.9, w.z, t.vx * 0.5, 2, t.vz * 0.5, 0.36, 0.28, Math.random() < 0.5 ? '#ffd23d' : '#ff7a1f', 0) }
    if (k.fx & FX.NOVA) B.emit(k.x + (Math.random() - 0.5) * 3, k.y + 1 + Math.random() * 3, k.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 8, 5 + Math.random() * 5, (Math.random() - 0.5) * 8, 0.42, 0.7, PARTY[(Math.random() * 6) | 0], 14)
    if (meteor) for (let i = 0; i < 3; i++) B.emit(k.x - sn * 3.4 + (Math.random() - 0.5) * 2, k.y + 1 + Math.random() * 2, k.z - cs * 3.4 + (Math.random() - 0.5) * 2, t.vx * 0.3, 2, t.vz * 0.3, 0.9, 0.45, ['#ff5a2e', '#ffd23d', '#ff9d1f'][i], 0)
    if (gl) for (const q of [-1, 1]) B.emit(k.x + cs * q * 3.2, k.y + m.top + 1.4, k.z - sn * q * 3.2, t.vx * 0.2, 0, t.vz * 0.2, 0.26, 0.5, '#ffffff', 0)
    if (k.fx & FX.DRAFT) B.emit(k.x + cs * (Math.random() < 0.5 ? 1.8 : -1.8), k.y + 0.8 + Math.random() * 1.6, k.z, -sn * 26, 0, -cs * 26, 0.24, 0.3, '#ffffff', 0)
    const P = this.world.pts[Math.max(0, k.seg)], lat = Math.abs((k.x - P.x) * P.rx + (k.z - P.z) * P.rz)
    if (!air && lat > P.hw + 0.6 && k.spd > 8) { const w = wheelAt(Math.random() < 0.5 ? -1 : 1); B.emit(w.x, w.y + 0.3, w.z, (Math.random() - 0.5) * 5, 4, (Math.random() - 0.5) * 5, 0.38, 0.45, this.world.th.side, 6, 0.6) }
  }

  stepCam(dt) {
    // penonton mengikuti pembalap terdepan
    if (!this.karts.has(this.myId)) this.focus = [...this.karts.values()].find((x) => x.rank === 1) ?? this.focus
    const k = this.focus, cam = this.cam, W = this.world
    if (!k?.t) return
    let fov = this.wide < 0.8 ? 82 : this.wide < 1.25 ? 72 : 62
    this.phaseT = (this.phaseT ?? 0) + dt
    if (this.phase === 'pick') {
      // berputar pelan mengelilingi kart sendiri; panel rakit menutupi bagian bawah, jadi kart digeser ke atas layar
      const a = k.yaw + 0.75 + Math.sin(this.t * 0.35) * 0.7 + (this.showGlider ? 2.2 : 0), d = (this.wide < 0.8 ? 13 : 9.5) + (this.showGlider ? 3.5 : 0)
      this.cp.set(k.x + Math.sin(a) * d, k.y + 3.4 + (this.showGlider ? 2.4 : 0), k.z + Math.cos(a) * d)
      this.look.set(k.x, k.y + 1.7 + (this.showGlider ? 1 : 0), k.z)
      cam.position.lerp(this.cp, this.phaseT < 0.1 ? 1 : damp(4, dt))
      cam.lookAt(this.look)
      fov = this.wide < 0.8 ? 52 : 44
      if (this.phaseT < 0.1) this.fov = fov
    } else {
      const drift = k.dir ? k.dir * 0.12 : 0, orbit = k.done || this.phase === 'over' || this.phase === 'rest'
      // saat menyamping kamera ikut arah laju, bukan arah hidung
      const mv = Math.hypot(k.t.vx, k.t.vz) > 6 && k.spd > 0 ? wrap(Math.atan2(k.t.vx, k.t.vz) - k.yaw) * 0.45 : 0
      let want = k.yaw + mv + drift
      if (orbit) { this.orb = (this.orb ?? 0) + dt * 0.55; want += this.orb } else this.orb = 0
      if (this.camYaw === null) { this.camYaw = want + (this.phase === 'count' ? 2.6 : 0); this.cy = k.y }
      this.camYaw += wrap(want - this.camYaw) * damp(this.phase === 'count' ? 1.6 : orbit ? 3 : 7.5, dt)
      const drop = k.fx & FX.FALL && !k.lift // jatuh: kamera diam di tepi dan memandang ke bawah
      if (this.cut) { this.cut = false; this.camYaw = k.yaw; this.cy = k.y }
      if (!drop) this.cy += (k.y - this.cy) * damp(k.fx & FX.AIR ? 5 : 11, dt)
      const boost = k.fx & (FX.BOOST | FX.NOVA), v = clamp(k.spd / this.base, 0, 1.4)
      fov += v * 9 + (boost ? 9 : 0)
      const d = (k.fx & FX.GLIDE ? 3 : 0) + (this.camFar ? 12 : 8.6) + (boost ? 0.9 : 0) + (this.wide < 0.8 ? 1.5 : 0), h = (this.camFar ? 6.6 : 4.5) + (this.wide < 0.8 ? 1.2 : 0), s = Math.sin(this.camYaw), c = Math.cos(this.camYaw)
      if (!drop) {
        this.cp.set(k.x - s * d, this.cy + h - k.pitch * 5, k.z - c * d)
        // kamera tidak boleh masuk ke medan atau ke jalan di belakang kart
        let floor = W.height(this.cp.x, this.cp.z)
        let bi = k.seg, bd = 1e9
        for (let j = -4; j <= 4; j++) { const i = (k.seg + j + W.n) % W.n, v = (W.pts[i].x - this.cp.x) ** 2 + (W.pts[i].z - this.cp.z) ** 2; if (v < bd) { bd = v; bi = i } }
        const road = this.groundAt(this.cp.x, this.cp.z, bi)
        if (road !== null) floor = Math.max(floor, road)
        this.cp.y = Math.max(this.cp.y, floor + 1.6)
        this.look.set(k.x + s * 7, this.cy + 1.7 + k.pitch * 5, k.z + c * 7)
      } else this.look.lerp(V.set(k.x, Math.max(k.y, this.cy - 14), k.z), damp(6, dt))
      this.shake = Math.max(0, this.shake - dt * 2.4)
      const q = this.shake ** 2 * 0.8
      cam.position.copy(this.cp).add(V.set((Math.random() - 0.5) * q, (Math.random() - 0.5) * q, (Math.random() - 0.5) * q))
      cam.lookAt(this.look)
    }
    // garasi: gambar digeser sebesar this.shift (bagian lebar, tinggi layar) supaya kart tidak tertutup panel
    const sh = this.phase === 'pick' ? this.shift : null
    if (sh !== this.shNow) { this.shNow = sh; this.offset() }
    this.fov += (fov - this.fov) * damp(5, dt)
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix() }
    // bayangan mengikuti pemain, dikunci ke piksel peta bayangan supaya tidak bergetar
    const f = this.phase === 'pick' ? V.set(k.x, k.y, k.z) : V.set(k.x + Math.sin(k.yaw) * 26, k.y, k.z + Math.cos(k.yaw) * 26), g = 124 / 512
    this.sun.target.position.set(Math.round(f.x / g) * g, Math.round(f.y / g) * g, Math.round(f.z / g) * g)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 150)
  }

  frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    this.t += dt
    this.adapt(raw)
    const age = this.off === null ? 0 : clamp((now - this.off - this.ms) / 1000, 0, 0.2)
    for (const k of this.karts.values()) this.stepKart(k, dt, age)
    for (const e of this.ents.values()) {
      e.age += dt
      const m = e.m
      if (e.proj) {
        e.x += Math.sin(e.yaw) * e.spd * dt; e.z += Math.cos(e.yaw) * e.spd * dt
        m.position.lerp(V.set(e.x, e.y + 1.15 + (e.proj === 3 ? Math.sin(this.t * 7) * 0.3 : 0), e.z), damp(22, dt))
        if (e.proj === 5) m.rotation.set(0, this.t * 20, 0)
        else if (e.proj === 1) m.rotation.set(this.t * 9, e.yaw, 0, 'YXZ')
        else m.rotation.set(0, e.yaw, Math.sin(this.t * 8) * 0.3, 'YXZ')
        if (Math.random() < 0.6) this.bits.emit(m.position.x, m.position.y, m.position.z, 0, 1.5, 0, e.proj === 3 ? 0.7 : 0.42, 0.35, ['#8af0ff', '#ff86b8', '#ffd23d', '#ff9d1f', '#7af5df'][e.proj - 1], 0)
      } else {
        const s = Math.min(1, e.age * 5), f = e.from && Math.min(1, e.age / 0.55)
        // bom yang dilempar melengkung dari kart ke sasarannya
        if (e.from && f < 1) m.position.set(lerp(e.from.x, e.x, f), lerp(e.from.y, e.y, f) + Math.sin(f * Math.PI) * 7, lerp(e.from.z, e.z, f))
        else m.position.set(e.x, e.y, e.z)
        m.scale.setScalar(e.kind === 2 ? s * (1 + Math.max(0, Math.sin(this.t * 22)) * 0.12) : 1)
        if (e.kind === 1) m.scale.set(s * (1 + Math.sin(this.t * 5) * 0.04), s * (1 - Math.sin(this.t * 5) * 0.08), s)
      }
    }
    this.waves = this.waves.filter((w) => {
      let k
      if (w.k) { k = (w.life -= dt) / 0.7; w.m.position.set(w.k.x, w.k.y, w.k.z); w.m.scale.set(k, 1, k) } else { w.r += w.spd * dt; k = 1 - w.r / w.max; w.m.scale.set(w.r, w.h * k + 0.6, w.r) }
      w.m.material.opacity = 0.7 * Math.max(0, k)
      if (k > 0) return true
      this.scene.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose()
      return false
    })
    this.bits.update(dt, this.cam.position)
    this.stepCam(dt)
    this.world.update(this.phase === 'race' && this.off !== null ? this.ms + age * 1000 : this.ms, dt, this.cam.position)
    this.r.render(this.scene, this.cam)
    this.miniT = (this.miniT ?? 0) + dt
    if (this.miniT > 0.06) { this.miniT = 0; this.drawMini() }
  }

  /** turunkan / naikkan resolusi menurut kecepatan perangkat */
  adapt(raw) {
    if (raw > 0.4) { this.acc = this.frames = 0; return }
    this.acc += raw
    if (++this.frames < 50) return
    const avg = this.acc / this.frames
    this.acc = this.frames = 0
    let pr = this.pr
    if (avg > 0.0225) pr = Math.max(0.7, pr * 0.85)
    else if (avg < 0.0172 && pr < this.maxPr && (this.calm = (this.calm ?? 0) + 1) > 5) { this.calm = 0; pr = Math.min(this.maxPr, pr * 1.1) }
    if (avg > 0.03 && pr <= 0.75 && this.r.shadowMap.enabled) { this.r.shadowMap.enabled = false; this.sun.castShadow = false }
    if (Math.abs(pr - this.pr) > 0.02) { this.pr = pr; this.resize() }
  }

  setMini(c) { if (c !== this.mini) { this.mini = c; this.initMini() } }
  initMini() {
    if (!this.mini) return
    const S = (this.mini.width = this.mini.height = 240), P = this.world.pts
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) }
    const s = (S - 44) / Math.max(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    // x dicerminkan: dilihat dari atas, +z ke atas layar berarti +x ke kiri
    this.mp = (x, z) => [S / 2 - (x - cx) * s, S / 2 - (z - cz) * s]
    const bg = (this.miniBg = document.createElement('canvas'))
    bg.width = bg.height = S
    const g = bg.getContext('2d')
    g.lineJoin = g.lineCap = 'round'
    for (const [w, c] of [[24, 'rgba(27,20,48,.75)'], [15, '#fffdf5']]) { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...this.mp(p.x, p.z))); g.closePath(); g.lineWidth = w; g.strokeStyle = c; g.stroke() }
    const p = P[0], [a, b] = this.mp(p.x + p.rx * 26, p.z + p.rz * 26), [c, d] = this.mp(p.x - p.rx * 26, p.z - p.rz * 26)
    g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineWidth = 7; g.strokeStyle = '#ff5a5f'; g.stroke()
  }
  drawMini() {
    if (!this.mini) return
    const g = this.mini.getContext('2d')
    g.clearRect(0, 0, 240, 240)
    g.drawImage(this.miniBg, 0, 0)
    for (const k of [...this.karts.values()].sort((a, b) => (a === this.focus) - (b === this.focus))) {
      const [x, y] = this.mp(k.x, k.z), me = k.id === this.myId
      g.beginPath(); g.arc(x, y, me ? 13 : 9, 0, 7); g.fillStyle = k.color; g.fill()
      g.lineWidth = me ? 5 : 3; g.strokeStyle = me ? '#fff' : '#1b1430'; g.stroke()
    }
  }

  dispose() {
    this.r.setAnimationLoop(null)
    for (const k of this.karts.values()) { k.m.free(); k.tag?.material.map.dispose(); k.tag?.material.dispose() }
    for (const w of this.waves) { w.m.geometry.dispose(); w.m.material.dispose() }
    this.world.dispose()
    Object.values(this.props).forEach((g) => g.dispose())
    this.bits.im.geometry.dispose(); this.bits.im.dispose()
    this.skids.mesh.geometry.dispose()
    this.blobGeo.dispose()
    this.sun.shadow.map?.dispose()
    this.r.dispose()
    this.r.forceContextLoss() // dispose() saja tidak melepas konteks WebGL
  }
}
