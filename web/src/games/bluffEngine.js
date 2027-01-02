// Panggung 3D Bual-bualan. Semua pose dihitung dari keadaan server + `buka` (berapa kelompok jawaban yang sudah dibuka),
// jadi yang baru masuk di tengah ronde langsung melihat posisi akhir tanpa memutar ulang adegannya.
// Tata letak dihitung dalam piksel layar lalu diterjemahkan ke dunia, supaya papan & boneka pas di HP maupun desktop.
import * as THREE from 'three'
import { COLORS } from './kartChars.js'
import { acakan, berbayang, buatRupa, ketat } from './dapurRupa.js'
import { BAGIAN, EMAS, INK, Kawanan, PETA, PH, PW, TIRAI, buatBahan, buatLatar, geoAwan, geoBibir, geoBintang, geoBohlam, geoBulan, geoCahaya, geoGunungan, geoIkat, geoJumbai, geoKerang, geoKoin, geoKonfeti, geoLambrekin, geoLantai, geoPapan, geoPodium, geoPusing, geoSemak, geoTirai, geoTopi, petaPanggung } from './bluffPentas.js'

const PI = Math.PI
const V = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3()
const damp = (r, dt) => 1 - Math.exp(-r * dt)
const halus = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
const FOV = 30, TAN = Math.tan((FOV * PI) / 360)
const Z_PAPAN = -1, Z_FOKUS = 2.2, Z_TIRAI = 1.5
const TINGGI = 2.05 // tinggi boneka berikut topinya

// cahaya panggung saat terang penuh; saat jawaban dibuka semuanya diredupkan bersama
const SINAR = new THREE.Color('#fff1dc').multiplyScalar(1.0), LANGIT = new THREE.Color('#c6b9ec').multiplyScalar(0.62), TANAH = new THREE.Color('#b98a68').multiplyScalar(0.5), HANGAT = new THREE.Color('#ffb054').multiplyScalar(0.66)
const BAJU = COLORS.map((w) => (w === '#ffc928' ? '#ffdb1a' : w)) // kuningnya dipertegas supaya beda dari oranye di bawah lampu hangat
const BOHLAM = ['#ffcf70', '#ff8f9c', '#ffcf70', '#7fe3dc']
const NKAKI = 11, NBOHLAM = 48, NBINTANG = 9

/** kanvas -> tekstur yang ikut tajam di layar */
function tekstur(w, h, f) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  f(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function bagiBaris(g, teks, lebar) {
  const out = ['']
  for (let kata of teks.split(/\s+/)) {
    while (g.measureText(kata).width > lebar && kata.length > 1) { // kata tanpa spasi yang kepanjangan
      let n = kata.length - 1
      while (n > 1 && g.measureText(kata.slice(0, n)).width > lebar) n--
      if (out.at(-1)) out.push('')
      out[out.length - 1] = kata.slice(0, n); out.push(''); kata = kata.slice(n)
    }
    const c = out.at(-1) ? out.at(-1) + ' ' + kata : kata
    if (g.measureText(c).width <= lebar) out[out.length - 1] = c
    else out.push(kata)
  }
  return out
}
/** ukuran huruf terbesar yang masih muat, lalu tulis; (x, y) = tengah-kiri kotak */
function tulis(g, teks, x, y, lebar, tinggi, font, max, min = 26, tengah = false) {
  let px = max, baris
  for (; ; px -= 4) { g.font = `700 ${px}px ${font}`; baris = bagiBaris(g, teks, lebar); if (px <= min || baris.length * px * 1.06 <= tinggi) break }
  g.textAlign = tengah ? 'center' : 'left'; g.textBaseline = 'middle'
  baris.forEach((b, i) => g.fillText(b, tengah ? x + lebar / 2 : x, y + (i - (baris.length - 1) / 2) * px * 1.06))
}
const kotak = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r) }

export class BluffEngine {
  constructor(canvas, cb = {}) {
    this.canvas = canvas; this.cb = cb // sfx(nama), tata({ papan, orang })
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.font = getComputedStyle(canvas).fontFamily
    this.low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
    Object.assign(ketat, this.low ? { titik: 120, meleset: 0.9 } : { titik: 130, meleset: 0.75 }) // kehalusan lengkungan menurut besarnya di layar
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false // warna akhir diurus dapurRupa.js
    this.pr = Math.min(devicePixelRatio || 1, 2); this.mutuLayar = 1; this.hitung = { n: 0, t: 0, lama: 0, baik: 0 }; this.bingkaiKe = 0
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#170e3c'); this.scene.matrixWorldAutoUpdate = false
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60)
    this.rupa = buatRupa(this.low); this.U = this.rupa.U; this.bahan = buatBahan(this.U); this.U.uAngin.value = this.calm ? 0 : 1
    // arah datang cahaya; lampunya sendiri hanya dipakai untuk menjatuhkan bayangan
    this.U.uArah.value.set(-0.4, 0.52, 0.8).normalize()
    const m = (this.matahari = new THREE.DirectionalLight('#fff', 1)); m.castShadow = true; m.shadow.mapSize.setScalar(this.low ? 1024 : 2048); m.shadow.bias = -0.0008; m.shadow.normalBias = 0.03; this.scene.add(m, m.target)
    this.orang = []; this.papan = []; this.koin = []; this.lencana = new Map(); this.kSorot = 0
    this.t = 0; this.last = 0; this.redup = 0; this.tirai = 1; this.tutupSampai = 0.5; this.v = null; this.buka = 0; this.sorot = null; this.konf = 9; this.atas = 0; this.acara = []
    this.bangun()
    this.intip = new IntersectionObserver(([e]) => (this.tertutup = !e.isIntersecting)); this.intip.observe(canvas)
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }
  async init() { await this.r.compileAsync(this.scene, this.cam) }

  // ---------- panggung ----------
  bangun() {
    const s = this.scene, B = this.bahan, padat = this.rupa.utama, tambah = (g, m, p) => { const x = new THREE.Mesh(g, m); if (p) x.position.set(...p); s.add(x); return x }
    const kawan = (g, max, o = {}) => { const k = new Kawanan(g, o.bahan ?? padat, max, o); if (o.bayang) berbayang(k.m); s.add(k.m); return k }
    // pemandangan senja di belakang panggung
    const { geo, jendela } = buatLatar(); this.jendela = jendela
    tambah(geo, B.latar); this.awan = tambah(geoAwan(), B.latar); this.bulan = tambah(geoBulan(), B.latar)
    // panggung
    for (const g of [geoLantai(), geoBibir(), geoSemak()]) tambah(g, padat).frustumCulled = false
    const gg = geoGunungan(); this.gunungan = [-1, 1].map(() => tambah(gg, padat, [0, 0, -3.4]))
    this.mTirai = this.rupa.segi(TIRAI.pars, TIRAI.ubah, { uBuka: (this.uBuka = { value: 0 }), uKain: (this.uKain = { value: new THREE.Vector4(1, 1, 0, Z_TIRAI) }) })
    tambah(geoTirai(), this.mTirai).frustumCulled = false
    const gi = geoIkat(); this.ikat = [-1, 1].map(() => tambah(gi, padat))
    this.lambrekin = new THREE.InstancedMesh(geoLambrekin(), this.rupa.segi(), 14); this.jumbai = new THREE.InstancedMesh(geoJumbai(), padat, 15)
    this.kaki = new THREE.InstancedMesh(geoKerang(), padat, NKAKI); this.bintang = new THREE.InstancedMesh(geoBintang(), padat, NBINTANG); this.bohlam = new THREE.InstancedMesh(geoBohlam(), padat, NBOHLAM)
    for (let i = 0; i < NBOHLAM; i++) this.bohlam.setColorAt(i, new THREE.Color(BOHLAM[i % 4]))
    for (const m of [this.lambrekin, this.jumbai, this.kaki, this.bintang, this.bohlam]) { m.frustumCulled = false; s.add(m) }
    this.kabel = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#1d1236' })); this.kabel.frustumCulled = false; s.add(this.kabel)
    this.cahaya = new THREE.Points(new THREE.BufferGeometry(), B.cahaya); this.cahaya.frustumCulled = false; this.cahaya.renderOrder = 3; s.add(this.cahaya)
    // berkas lampu: dua hiasan di sudut dan satu yang mengikuti pembual/juara
    const gb = new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, -0.5, 0), hias = B.berkas(0.3); this.mHias = hias
    this.lampu = [0, 1, 2].map((i) => { const m = tambah(gb, i ? hias : B.berkas(0)); m.frustumCulled = false; m.renderOrder = 2; return m }); this.lampu[0].visible = false
    this.kolam = tambah(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), B.kolam); this.kolam.renderOrder = 1; this.kolam.visible = false
    // lencana pemain dan angka podium dalam satu gambar
    const c = (this.gambar = document.createElement('canvas')); c.width = c.height = 512; this.petaGambar = new THREE.CanvasTexture(c); this.petaGambar.colorSpace = THREE.SRGBColorSpace; this.petaGambar.anisotropy = 4
    this.mStiker = B.stiker(this.petaGambar)
    const gm = new THREE.CircleGeometry(0.185, 28); this.gMedali = new THREE.CircleGeometry(0.25, 28)
    // boneka: tiap potongan satu panggilan gambar untuk semua pemain
    const P = BAGIAN; this.kw = {
      badan: kawan(P.badan(), 8, { warna: BAJU, bayang: true }), lengan: kawan(P.lengan(), 16, { warna: BAJU.flatMap((w) => [w, w]), bayang: true }), kepala: kawan(P.kepala(), 8, { bayang: true }),
      mata: kawan(P.mata(), 8), alis: kawan(P.alis(), 16), mulut: kawan(P.mulut(), 8), batang: kawan(P.batang(), 8, { bayang: true }), ujung: kawan(P.ujung(), 8), pensil: kawan(P.pensil(), 8), kertas: kawan(P.kertas(), 8, { bayang: true }), pusing: kawan(geoPusing(), 8),
      noda: kawan(new THREE.PlaneGeometry(1.25, 0.95).rotateX(-PI / 2), 8, { bahan: B.noda }), lencana: kawan(gm, 8, { bahan: this.mStiker, petak: true }), medali: kawan(this.gMedali, 3, { bahan: this.mStiker, petak: true }),
      papan: kawan(geoPapan(), 9), koin: kawan(geoKoin(), 24), koinMuka: kawan(gm.clone(), 24, { bahan: this.mStiker, petak: true }),
    }
    this.topi = COLORS.map((_, i) => { const m = berbayang(new THREE.Mesh(geoTopi(i), padat)); return m })
    // podium akhir
    this.podium = geoPodium().map((g, i) => { const p = berbayang(tambah(g, padat, [0, -0.02, -0.4])), a = new THREE.Object3D(); a.position.set(0, -0.42, 0.52); a.userData.petak = this.petak(8 + i); p.add(a); this.kw.medali.simpul.push(a); p.visible = a.visible = false; p.userData.medali = a; return p })
    this.lukis(8, EMAS, '#6a3c00', '1'); this.lukis(9, '#dfe5f2', '#3a4262', '2'); this.lukis(10, '#e39a5c', '#56270a', '3')
    this.konfeti = new THREE.Mesh(geoKonfeti(this.low ? 130 : 220, COLORS), B.konfeti); this.konfeti.frustumCulled = false; this.konfeti.visible = false; s.add(this.konfeti)
    // papan jawaban: mukanya bertulisan sendiri-sendiri, sisanya bersama
    this.gMuka = new THREE.PlaneGeometry(PW, PH); this.gBingkai = new THREE.PlaneGeometry(PW + 1.4, PH + 1.4); this.mPilih = B.bingkai('#ff4fa3', 1); this.mFokus = B.bingkai('#ffb640', 0, 0.34); this.nol = new THREE.Group(); s.add(this.nol)
  }
  petak(i) { return [i % 4, 3 - Math.floor(i / 4)] }
  /** satu kotak pada gambar lencana: bulatan berisi emoji atau angka */
  lukis(i, alas, tinta, teks) {
    const g = this.gambar.getContext('2d'), x = (i % 4) * 128, y = Math.floor(i / 4) * 128; g.save(); g.beginPath(); g.rect(x, y, 128, 128); g.clip(); g.fillStyle = alas; g.fillRect(x, y, 128, 128)
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = tinta; g.font = i < 8 ? '94px sans-serif' : `700 92px ${this.font}`; g.fillText(teks, x + 64, y + 71); g.restore(); this.petaGambar.needsUpdate = true
  }

  // ---------- pemain ----------
  buatOrang(ps, info) {
    for (const o of this.orang) { this.scene.remove(o.akar); this.nol.remove(o.noda) }
    const K = this.kw; for (const k in K) if (!['medali', 'papan', 'koin', 'koinMuka'].includes(k)) K[k].simpul.length = 0
    this.lencana.clear()
    this.orang = ps.map((p, i) => {
      const o = { id: p.id, i, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, hidung: 0, vh: 0, mauHidung: 0, laku: null, pose: { hy: 0, hx: 0, hz: 0, lx: 0, lz: -0.2, rx: 0, rz: 0.2, m: 0.25, r: 0 }, kedip: i * 0.7 }
      const simpul = (k, induk, x = 0, y = 0, z = 0) => { const n = new THREE.Object3D(); n.position.set(x, y, z); K[k].simpul.push(n); induk?.add(n); return n }
      o.akar = new THREE.Group(); simpul('badan', o.akar)
      this.lukis(i, '#ffffff', '#000000', info(p.id).avatar); this.lencana.set(p.id, this.petak(i))
      const l = simpul('lencana', o.akar, 0, 0.62, 0.352); l.rotation.x = -0.08; l.userData.petak = this.petak(i)
      o.kepala = simpul('kepala', o.akar, 0, 0.98, 0); o.kepala.add(this.topi[i % 8])
      o.mata = simpul('mata', o.kepala, 0, 0.47, 0.385)
      o.alis = [-1, 1].map((k) => simpul('alis', o.kepala, k * 0.16, 0.635, 0.385))
      o.mulut = simpul('mulut', o.kepala, 0, 0.175, 0.372); o.mulut.rotation.x = 0.35
      o.batang = simpul('batang', o.kepala, 0, 0.35, 0.38); o.ujung = simpul('ujung', o.kepala)
      o.tangan = [-1, 1].map((k) => simpul('lengan', o.akar, k * 0.36, 0.84, 0))
      o.pensil = simpul('pensil', o.tangan[1], -0.02, -0.45, 0.1); o.pensil.rotation.set(1.3, 0, 0.3)
      o.kertas = simpul('kertas', o.akar, 0.02, 0.62, 0.62); o.kertas.rotation.x = -0.9
      o.pusing = simpul('pusing', o.akar, 0, 1.95, 0); o.pusing.visible = false
      o.noda = simpul('noda', this.nol)
      this.scene.add(o.akar)
      return o
    })
  }

  // ---------- papan jawaban ----------
  buatPapan(v) {
    this.buangPapan()
    this.papan = v.options.map((o, i) => {
      const g = new THREE.Group(), muka = new THREE.MeshBasicMaterial({ map: tekstur(768, 264, (c, w, h) => {
        this.kertas(c, w, h, '#fff3d6', '#f3dfb4')
        c.fillStyle = '#7c4dff'; c.beginPath(); c.arc(84, h / 2, 54, 0, 7); c.fill()
        c.fillStyle = '#fff'; tulis(c, String.fromCharCode(65 + i), 30, h / 2 + 5, 108, 110, this.font, 76, 26, true)
        c.fillStyle = INK; tulis(c, o.text, 160, h / 2 + 3, w - 184, h - 34, this.font, 92)
      }) })
      this.kw.papan.simpul.push(g)
      const a = new THREE.Mesh(this.gMuka, muka); a.position.z = 0.0645; g.add(a)
      const pilih = new THREE.Mesh(this.gBingkai, this.mPilih); pilih.visible = false; pilih.renderOrder = 4; g.add(pilih)
      g.position.set(0, 40, Z_PAPAN)
      this.scene.add(g)
      return { i, g, muka, pilih, punggung: null, p: new THREE.Vector3(0, 40, Z_PAPAN), vp: new THREE.Vector3(), s: 1, vs: 0, r: 0, vr: 0, mulai: this.t + 0.15 + i * 0.09, fokusT: 0, jatuh: false }
    })
  }
  kertas(c, w, h, a, b) {
    c.fillStyle = a; c.fillRect(0, 0, w, h)
    c.strokeStyle = b; c.lineWidth = 3
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(0, k * 32 + 10); c.bezierCurveTo(w * 0.3, k * 32 - 6, w * 0.6, k * 32 + 26, w, k * 32 + 8); c.stroke() }
  }
  /** sisi belakang: siapa pengarangnya dan siapa yang memilih; tepi bawah disisakan untuk koin avatar */
  buatPunggung(p, o, info) {
    if (p.punggung) return
    const nama = (l) => l.map((id) => info(id).name).join(', ')
    const m = new THREE.MeshBasicMaterial({ map: tekstur(768, 264, (c, w, h) => {
      this.kertas(c, w, h, o.real ? '#3ddc97' : '#ffc65c', o.real ? '#33c586' : '#f5b544')
      c.fillStyle = INK; tulis(c, o.text, 90, 62, w - 180, 104, this.font, 72, 26, true)
      c.fillStyle = o.real ? '#044a30' : '#8a2b0a'; tulis(c, o.real ? '✔ JAWABAN ASLI' : `Bualan ${nama(o.by)}`, 24, 140, w - 48, 40, this.font, 38, 18, true)
      c.fillStyle = INK; tulis(c, o.pickers.length ? `${o.real ? 'Benar' : 'Tertipu'}: ${nama(o.pickers)}` : 'Tidak ada yang memilih', 24, 178, w - 48, 38, this.font, 36, 18, true)
    }) })
    const b = new THREE.Mesh(this.gMuka, m); b.rotation.y = PI; b.position.z = -0.0645; p.g.add(b); p.punggung = m
  }
  buangPapan() {
    for (const p of this.papan) { this.scene.remove(p.g); for (const m of [p.muka, p.punggung]) if (m) { m.map.dispose(); m.dispose() } }
    this.papan = []; this.koin = []; this.kw.papan.simpul.length = this.kw.koin.simpul.length = this.kw.koinMuka.simpul.length = 0; this.nol.clear(); for (const o of this.orang) this.nol.add(o.noda)
  }

  // ---------- keadaan ----------
  /** x: { buka, me, atas (px bawah papan pertanyaan), info(id) => { name, avatar } } */
  set(v, x) {
    const awal = !this.v, lama = this.v, bukaLama = this.buka
    this.v = v; this.buka = x.buka; this.info = x.info; this.me = x.me
    const kunci = v.players.map((p) => p.id + x.info(p.id).avatar).join()
    if (kunci !== this.kunci) { this.kunci = kunci; this.buatOrang(v.players, x.info); this.baru = true }
    const ronde = !awal && v.phase === 'write' && (lama.phase !== 'write' || lama.round !== v.round)
    if (ronde) { this.tutupSampai = this.t + 0.75; this.cb.sfx?.('tirai') }
    const ada = v.phase === 'vote' || v.phase === 'reveal', kp = v.round + v.options.map((o) => o.text).join('|')
    if (ada && kp !== this.kp) { this.kp = kp; this.buatPapan(v); this.baru = true }
    this.atas = x.atas
    if (this.baru || awal || this.n !== v.players.length || this.atasLama !== x.atas) this.resize()
    this.baru = false; this.atasLama = x.atas
    // langsung ke pose akhir kalau baru masuk / tab baru dibuka / lebih dari satu langkah terlewat
    const lompat = awal || (v.phase === 'reveal' && (this.buka - bukaLama > 1 || lama?.phase === 'write')) || v.phase === 'over'
    const dibuka = v.phase === 'reveal' ? v.order.slice(0, this.buka) : []
    if (v.phase === 'reveal') {
      for (const k of dibuka) for (const i of k) if (this.papan[i]) { this.buatPunggung(this.papan[i], v.options[i], x.info); this.buatKoin(i, v.options[i], lompat, k.length > 1) }
      if (!lompat && this.buka > bukaLama && this.buka <= v.order.length) this.adegan(v, v.order[this.buka - 1])
      if (!lompat && lama?.phase === 'vote') this.nanti((v.step_ms - 1230) / 1000, () => this.cb.sfx?.('drum')) // pukulan akhirnya (1,23 dtk) jatuh tepat saat papan pertama dibuka
    }
    for (const o of this.orang) {
      o.mauHidung = v.phase === 'reveal' ? dibuka.flat().reduce((a, i) => a + (v.options[i].by.includes(o.id) ? v.options[i].pickers.length : 0), 0) : 0
      if (lompat) { o.hidung = o.mauHidung; o.vh = 0 }
    }
    if (v.phase === 'over') {
      const urut = [...v.players].sort((a, b) => b.score - a.score)
      urut.forEach((p, i) => { this.orang.find((o) => o.id === p.id).juara = i })
      if (lama?.phase !== 'over') { this.pesta = 0; if (lama) this.cb.sfx?.('tepuk') }
    } else for (const o of this.orang) o.juara = null
    this.tempatOrang(awal || this.kunciLama !== kunci); this.kunciLama = kunci
    if (awal) for (const p of this.papan) { const h = this.tuju(p); p.p.copy(h.p); p.s = h.s; p.r = h.r; p.jatuh = true }
  }
  nanti(d, f) { this.acara.push([this.t + d, f]) }
  laku(id, k, d) { const o = this.orang.find((q) => q.id === id); if (o) o.laku = { k, t: this.t, d } }
  adegan(v, grup) {
    const os = grup.map((i) => v.options[i]), o = os[0]
    this.cb.sfx?.('card')
    if (os.every((q) => !q.real && !q.pickers.length)) { for (const q of os) for (const id of q.by) this.laku(id, 'malu', 1.8); return }
    if (o.real) this.nanti(0.55, () => { if (o.pickers.length) { for (const id of o.pickers) this.laku(id, 'lompat', 2.2); this.cb.sfx?.('tepuk'); this.konf = 0 } else { for (const q of this.orang) this.laku(q.id, 'kaget', 1.8); this.cb.sfx?.('tawa') } })
    else this.nanti(0.95, () => { for (const id of o.pickers) this.laku(id, 'kaget', 1.7); for (const id of o.by) this.laku(id, 'tawa', 1.9); this.cb.sfx?.('boing'); this.cb.sfx?.('tawa') })
  }
  buatKoin(i, o, langsung, diam) {
    if (this.koin.some((k) => k.i === i)) return
    o.pickers.forEach((id, j) => {
      const g = new THREE.Object3D(), muka = new THREE.Object3D(), n = o.pickers.length; muka.position.z = 0.028; muka.userData.petak = this.lencana.get(id) ?? this.petak(15)
      g.add(muka); this.nol.add(g); this.kw.koin.simpul.push(g); this.kw.koinMuka.simpul.push(muka)
      const jarak = Math.min(0.42, (PW - 0.3) / n)
      this.koin.push({ i, id, g, muka, x: (j - (n - 1) / 2) * jarak, z: 0.1 + (j % 2) * 0.02, t0: langsung || diam || this.calm ? -9 : this.t + 0.45 + j * 0.08, bunyi: langsung })
    })
  }

  // ---------- tata letak ----------
  /** titik dunia di bidang z yang tampak di piksel (px, py) */
  titik(px, py, z) { const H = 2 * (this.d - z) * TAN; return V.set((px / this.w - 0.5) * H * (this.w / this.h), this.cy + (0.5 - py / this.h) * H, z) }
  layar(x, y, z) { V.set(x, y, z).project(this.cam); return [((V.x + 1) / 2) * this.w, ((1 - V.y) / 2) * this.h] }
  resize() {
    const w = (this.w = this.canvas.clientWidth || 1), h = (this.h = this.canvas.clientHeight || 1), n = (this.n = this.v?.players.length ?? 4), c = this.cam
    const pr = Math.min(this.pr, Math.sqrt((this.low ? 1.7e6 : 3.8e6) / (w * h))) * this.mutuLayar; this.r.setPixelRatio(pr); this.r.setSize(w, h, false)
    const rapat = w / n < 74, pendek = h < 460, kakiPx = rapat ? 58 : pendek ? 32 : 40 // nama dua tingkat kalau berdesakan; layar pendek: ruang diutamakan untuk papan
    const u = Math.min(w / (Math.max(n * 1.08, 4.4) + 0.7), (h * (pendek ? 0.23 : 0.29)) / TINGGI)
    const H = h / u, W = w / u, d = (this.d = H / (2 * TAN))
    this.cy = H * (0.5 - kakiPx / h) * ((d - 0.6) / d)
    c.aspect = w / h; c.position.set(0, this.cy, d); c.updateProjectionMatrix(); c.updateMatrixWorld()
    this.jarak = Math.min((W * 0.88) / n, 1.75)
    // set panggung mengikuti ukuran layar
    const lebar = (z) => ((d - z) / d) * W, tinggi = (z) => ((d - z) / d) * H
    const U = this.U, lt = (this.lebarTirai = lebar(Z_TIRAI) * 1.02); U.uLayar.value.set(1 / (w * pr), 1 / (h * pr)); U.uSkala.value = (h * pr) / (2 * TAN)
    this.gunungan.forEach((g, i) => { const k = i ? 1 : -1, s = Math.min(1.25, H * 0.13, W * 0.18); g.scale.setScalar(s); g.position.x = k * (lebar(-3.4) / 2 - 1.25 * s - W * 0.05); g.rotation.y = -k * 0.25 })
    this.uKain.value.set(lt, tinggi(Z_TIRAI), -0.12, Z_TIRAI)
    const li = 0.06 * lt * 0.75; this.ikat.forEach((m, i) => { m.position.set((i ? 1 : -1) * (lt / 2 - li / 2), -0.12 + 0.36 * tinggi(Z_TIRAI), Z_TIRAI); m.userData.l = li * 1.2 })
    // kain lengkung di atas: jumlahnya menyesuaikan lebar supaya bentuknya tidak gepeng
    const zl = Z_TIRAI + 0.2, hl = Math.min(1.1, H * 0.11), ll = lebar(zl) * 1.02, nl = Math.max(3, Math.min(14, Math.round(ll / 1.7))), yl = this.titik(0, 0, zl).y + 0.03
    for (let i = 0; i < nl; i++) this.lambrekin.setMatrixAt(i, M.makeScale(ll / nl, hl, 1).setPosition((i / nl - 0.5) * ll, yl, zl)); this.lambrekin.count = nl
    for (let i = 0; i <= nl; i++) this.jumbai.setMatrixAt(i, M.makeScale(1, 1, 1).setPosition((i / nl - 0.5) * ll, yl - hl * 0.42, zl + 0.08)); this.jumbai.count = nl + 1
    const cahaya = [], kaki = Array.from({ length: NKAKI }, (_, i) => (i + 0.5) / NKAKI)
    kaki.forEach((u, i) => { const x = (u - 0.5) * W * 0.98; this.kaki.setMatrixAt(i, M.makeTranslation(x, 0, 1.3)); cahaya.push([x, 0.14, 1.12, '#d08a3c', 1.5]) })
    this.gantung = Array.from({ length: NBINTANG }, (_, i) => { const p = this.titik(((i + 0.5) / NBINTANG) * w, h * (0.16 + ((i * 5) % 4) * 0.075), -3), k = (0.1 + (i % 3) * 0.05) * 1.35; cahaya.push([p.x, p.y, -2.9, '#8a6020', k * 6.5]); return [p.x, p.y, k] })
    // untaian bohlam pasar malam
    const lk = lebar(-2.2) * 1.04, rentang = Math.max(2, Math.round(lk / 3.6)), nb = Math.min(NBOHLAM, rentang * 8), kabel = []
    const untai = (u) => { const q = (u * rentang) % 1; return [(u - 0.5) * lk, this.titik(0, h * 0.1, -2.2).y - Math.sin(q * PI) * Math.min(0.62, H * 0.07), -2.2] }
    for (let i = 0; i < nb; i++) { const p = untai((i + 0.5) / nb); this.bohlam.setMatrixAt(i, M.makeTranslation(...p)); cahaya.push([...p.map((q, j) => (j === 1 ? q - 0.06 : q)), ['#a8742c', '#a04452', '#a8742c', '#3c8c88'][i % 4], 0.75, 0, 0.25]) } this.bohlam.count = nb
    for (let i = 0; i <= rentang * 12; i++) kabel.push(...untai(Math.min(0.99999, i / (rentang * 12)))); this.kabel.geometry.dispose(); this.kabel.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(kabel, 3))
    for (const m of [this.lambrekin, this.jumbai, this.kaki, this.bohlam]) m.instanceMatrix.needsUpdate = true
    // bulan, bintang di langit, jendela kampung, dan debu yang melayang di bawah lampu
    const bl = this.titik(w * (w < h ? 0.7 : 0.77), h * 0.27, -23); this.bulan.position.copy(bl); cahaya.push([bl.x, bl.y, -23.2, '#a8743e', 11, 0, 0.05], [-3.6, 7.3, -20.8, '#b0402c', 2.6, 0, 0.3])
    for (const [x, y, z] of this.jendela) cahaya.push([x, y, z, '#b8742a', 1.25, 0, 0.15])
    for (let i = 0; i < 170; i++) { const a = acakan(i * 1.3), y = 6.5 + acakan(i * 2.1 + 4) * 15; cahaya.push([(a - 0.5) * 60, y, -23.4, ['#ffffff', '#ffe2c0', '#cfd8ff'][i % 3], 0.13 + acakan(i * 3.7) ** 3 * 0.32, 0, 0.75]) }
    for (let i = 0, n = this.low ? 22 : 44; i < n; i++) cahaya.push([(acakan(i * 5.1) - 0.5) * W, 0.3 + acakan(i * 3.3 + 1) * H * 0.75, -1.8 + acakan(i * 7.9) * 2.8, '#b88a4a', 0.06 + acakan(i) * 0.06, 1, 0.9])
    this.cahaya.geometry.dispose(); this.cahaya.geometry = geoCahaya(cahaya)
    U.uPeta.value.dispose(); U.uPeta.value = petaPanggung(kaki.map((u) => (u - 0.5) * 0.98 / 1.1 + 0.5)); U.uKotak.value.set(-W * 0.55, PETA[0], 1 / (W * 1.1), 1 / PETA[1])
    // bayangan: kotak cahayanya pas selebar panggung supaya tajam
    const mt = this.matahari, sc = mt.shadow.camera; mt.target.position.set(0, 1.1, 0); mt.position.copy(U.uArah.value).multiplyScalar(14).add(mt.target.position); sc.left = -(sc.right = W / 2 + 0.9); sc.top = 3.1; sc.bottom = -2.6; sc.near = 5; sc.far = 24; sc.updateProjectionMatrix()
    // sorot dekor dari sudut atas
    ;[1, 2].forEach((j) => { const l = this.lampu[j], k = j === 1 ? -1 : 1; l.position.copy(this.titik(k < 0 ? w * 0.06 : w * 0.94, -10, -2)); l.scale.set(1.7, H * 1.12, 1); l.rotation.z = -k * 0.42 })
    this.konfeti.material.uniforms.uTinggi.value = H; this.konfeti.material.uniforms.uLebar.value = lt
    // papan: pilih jumlah kolom yang membuat papannya paling besar
    const m = this.papan.length, y0 = this.atas + (pendek ? 6 : 10), y1 = h - kakiPx - TINGGI * u - 6, aw = w * 0.885, ah = Math.max(60, y1 - y0)
    let best = { bw: 0 }
    for (let k = 1; k <= 5 && m; k++) { const b = Math.ceil(m / k), bw = Math.min((aw / k) * 0.93, (ah / b) * (pendek ? 0.86 : 0.83) * PW, 330); if (bw > best.bw) best = { bw, k, b } }
    const bh = best.bw / PW, sel = Math.min(ah / (best.b || 1), bh * 1.45), kol = Math.min(aw / (best.k || 1), best.bw * 1.12), tengah = (y0 + y1) / 2
    const rects = this.papan.map((p, i) => {
      const b = Math.floor(i / best.k), isi = Math.min(best.k, m - b * best.k), px = w / 2 + ((i % best.k) - (isi - 1) / 2) * kol, py = tengah + (b - (best.b - 1) / 2) * sel - bh * 0.06
      p.rumah = this.titik(px, py, Z_PAPAN).clone(); p.sr = (best.bw / PW) * (tinggi(Z_PAPAN) / h)
      return { x: px - best.bw / 2, y: py - bh / 2, w: best.bw, h: bh }
    })
    const fw = Math.min(w * 0.88, 560, ah * 0.78 * PW)
    this.fokus = { p: this.titik(w / 2, tengah - (fw / PW) * 0.08, Z_FOKUS).clone(), s: (fw / PW) * (tinggi(Z_FOKUS) / h) }
    if (this.v) this.tempatOrang(true)
    this.rects = rects; this.rapat = rapat
    this.lapor()
    if (this.last) this.gambarUlang() // mengubah ukuran mengosongkan kanvas; langsung digambar lagi supaya tidak berkedip
  }
  tempatOrang(langsung) {
    const over = this.v?.phase === 'over', n = this.orang.length
    for (const o of this.orang) {
      if (over && o.juara !== null) {
        const j = o.juara, jr = Math.min(1.5, (this.jarak * n) / Math.max(3, Math.min(n, 5)))
        if (j < 3) { o.tx = [0, -1, 1][j] * jr; o.ty = this.tp(j); o.tz = -0.4 } else { const q = j - 3, k = q % 2 ? 1 : -1; o.tx = k * (jr * 1.75 + Math.floor(q / 2) * this.jarak * 0.75); o.ty = 0; o.tz = 0.5 + (Math.floor(q / 2) % 2) * 0.3 }
        const batas = (this.jarak * n) / 2 - 0.2; o.tx = Math.max(-batas, Math.min(batas, o.tx))
      } else { o.tx = (o.i - (n - 1) / 2) * this.jarak; o.ty = 0; o.tz = o.i % 2 ? 0.45 : 0 }
      if (langsung) { o.x = o.tx; o.y = o.ty; o.z = o.tz }
    }
    this.podium.forEach((p, j) => { p.position.x = [0, -1, 1][j] * Math.min(1.5, (this.jarak * n) / Math.max(3, Math.min(n, 5))) })
    if (this.rects) this.lapor()
  }
  tp(j) { return [1.35, 0.95, 0.65][j] * (this.rapat ? 1.2 : 1) }
  lapor() {
    const over = this.v?.phase === 'over', n = this.orang.length
    this.cb.tata?.({ papan: this.rects, orang: Object.fromEntries(this.orang.filter((o) => !over || o.juara < 3).map((o) => { const [x] = this.layar(o.tx, 0, over ? 0 : o.tz); return [o.id, { x, y: this.rapat ? (over ? (o.juara ? 26 : 2) : o.i % 2 ? 26 : 2) : 6, w: this.rapat ? Math.min(92, (this.w / n) * 1.9) : Math.min(150, this.w / n) }] })), rapat: this.rapat })
  }
  tuju(p) {
    const v = this.v, aktif = v.phase === 'vote' || v.phase === 'reveal'
    if (!aktif) return { p: V.set(p.rumah?.x ?? 0, (p.rumah?.y ?? 0) + 14, Z_PAPAN), s: p.sr ?? 1, r: p.r }
    const k = v.phase === 'reveal' ? v.order.findIndex((g) => g.includes(p.i)) : 99, terbuka = k < this.buka
    if (terbuka && k === this.buka - 1 && v.order[k].length === 1 && !(v.options[p.i].pickers.length === 0 && !v.options[p.i].real)) return { p: this.fokus.p, s: this.fokus.s, r: PI, fokus: true }
    return { p: p.rumah, s: p.sr * (this.sorot === p.i ? 1.05 : 1), r: terbuka ? PI : 0 }
  }

  // ---------- gerak ----------
  gerakOrang(o, dt) {
    const v = this.v, t = this.t + o.i * 1.7, kelar = v.done.includes(o.id), P = { hy: 0, hx: 0, hz: 0, lx: 0, lz: -0.2, rx: 0, rz: 0.2, m: 0.25, r: 0, a: 0 }
    let naik = 0, pusing = false
    const tulisan = v.phase === 'write' && !kelar
    if (tulisan) Object.assign(P, { hx: 0.3, hy: Math.sin(t * 0.8) * 0.12, rx: -1.15 + Math.sin(t * 15) * 0.09, rz: -0.35 + Math.sin(t * 7) * 0.08, lx: -1.05, lz: 0.3, m: 0.2, a: 0.25 })
    else if (v.phase === 'write') Object.assign(P, { hx: -0.12, hy: Math.sin(t * 0.9) * 0.65, r: Math.sin(t * 1.8) * 0.05, rx: 0.5, lx: 0.5, m: 0.12, a: -0.2 }) // bersiul pura-pura polos
    else if (v.phase === 'vote' && !kelar) Object.assign(P, { hx: -0.3, hy: Math.sin(t * 0.7) * 0.5, hz: 0.12, rx: -2.1, rz: -0.55, m: 0.14, a: 0.3 })
    else if (v.phase === 'vote') Object.assign(P, { hx: -0.05, rz: 2.75 + Math.sin(t * 3) * 0.08, m: 0.45 })
    else if (v.phase === 'reveal') Object.assign(P, { hx: -0.26, hy: -o.x * 0.09, m: 0.18 })
    else if (o.juara < 3) { Object.assign(P, { rz: 2.6 + Math.sin(t * 6) * 0.2, lz: -2.6 - Math.sin(t * 6 + 1) * 0.2, m: 0.8 }); if (!o.juara) naik = Math.abs(Math.sin(t * 4)) * 0.16 }
    else Object.assign(P, { rx: -1.3, lx: -1.3, rz: -0.25 - Math.max(0, Math.sin(t * 11)) * 0.25, lz: 0.25 + Math.max(0, Math.sin(t * 11)) * 0.25, hy: -o.x * 0.15, m: 0.5 }) // tepuk tangan
    if (o.hidung > 0.05 && v.phase === 'reveal') { P.hy = (o.x < 0 ? 1 : -1) * 0.95; P.hx = -0.2 }
    if (o.laku) {
      const e = this.t - o.laku.t, k = o.laku.k
      if (e > o.laku.d) o.laku = null
      else if (k === 'tawa') { Object.assign(P, { hx: -0.34 + Math.sin(e * 22) * 0.06, rx: -0.9, rz: -0.35, lx: -0.9, lz: 0.35, m: 1, a: -0.3 }); naik = Math.abs(Math.sin(e * 11)) * 0.07 }
      else if (k === 'kaget') { Object.assign(P, { hx: -0.05, hz: Math.sin(e * 9) * 0.26, rz: 1.35 + Math.sin(e * 14) * 0.2, lz: -1.35 + Math.sin(e * 14) * 0.2, m: 0.95, a: 0.5 }); naik = e < 0.35 ? Math.sin((e / 0.35) * PI) * 0.35 : 0; pusing = e > 0.3 }
      else if (k === 'lompat') { Object.assign(P, { hx: -0.15, rz: 2.7, lz: -2.7, m: 1, a: -0.3 }); naik = Math.abs(Math.sin(e * 6.5)) * 0.42 * (1 - e / o.laku.d) }
      else Object.assign(P, { hx: 0.42, hz: Math.sin(e * 5) * 0.08, m: 0.1, a: 0.5 })
    }
    if (this.calm) naik = 0
    const p = o.pose, q = damp(11, dt)
    for (const k in P) p[k] = (p[k] ?? 0) + (P[k] - (p[k] ?? 0)) * q
    const j = damp(4.5, dt), jx = o.tx - o.x, jalan = Math.min(1, Math.abs(jx) * 2)
    o.x += jx * j; o.y += (o.ty - o.y) * j; o.z += (o.tz - o.z) * j
    o.akar.position.set(o.x, o.y + naik + jalan * Math.abs(Math.sin(this.t * 13)) * 0.12, o.z)
    o.akar.rotation.z = p.r; o.akar.scale.y = 1 + Math.sin(t * 2.2) * 0.012
    o.noda.position.set(o.x, o.y + 0.014, o.z + 0.05); o.noda.scale.setScalar(Math.max(0.05, 1 - naik * 1.1))
    o.kepala.rotation.set(p.hx, p.hy, p.hz)
    o.tangan[0].rotation.set(p.lx, 0, p.lz); o.tangan[1].rotation.set(p.rx, 0, p.rz)
    o.mulut.scale.set(0.7 + p.m * 0.45, 0.2 + p.m * 0.8, 1)
    o.alis[0].rotation.z = p.a; o.alis[1].rotation.z = -p.a
    o.kedip -= dt; if (o.kedip < 0) o.kedip = 2 + ((this.t * 7.3 + o.i) % 3)
    o.mata.scale.y = o.kedip < 0.11 ? 0.1 : o.laku?.k === 'tawa' ? 0.35 : 1
    // hidung memanjang dengan pegas
    const mau = Math.min(4, o.mauHidung); o.vh += ((mau - o.hidung) * 130 - o.vh * 11) * dt; o.hidung += o.vh * dt
    const L = 0.13 + Math.max(-0.05, o.hidung) * 0.4; o.batang.scale.z = L; o.ujung.position.set(0, 0.35, 0.38 + L)
    o.pensil.visible = o.kertas.visible = tulisan
    o.pusing.visible = pusing; if (pusing) o.pusing.rotation.y = this.t * 6
  }
  /** perangkat yang kewalahan: ketajaman diturunkan sedikit demi sedikit, dinaikkan lagi bila lama lancar; kalau tidak menolong (layar 30 Hz, hemat daya), dikembalikan dan tidak dicoba lagi */
  atur(dt) {
    const q = this.hitung; if (dt > 0.09 || q.kunci) return
    q.n++; q.t += dt; if (q.n < 50) return
    const r = q.t / q.n, ganti = (m) => { this.mutuLayar = m; this.resize() }; q.n = q.t = 0
    if (q.dulu) { const gagal = r > q.dulu * 0.93; q.dulu = 0; if (gagal) { q.kunci = true; return ganti(q.asal) } }
    if (r > 0.0215) { q.baik = 0; if (++q.lama >= 2 && this.mutuLayar > 0.6) { q.lama = 0; q.turun = (q.turun ?? 0) + 1; q.dulu = r; q.asal = this.mutuLayar; ganti(Math.max(0.6, this.mutuLayar * 0.8)) } }
    else { q.lama = 0; if (r < 0.0175 && this.mutuLayar < 1 && ++q.baik > 12 * q.turun) { q.baik = 0; ganti(Math.min(1, this.mutuLayar / 0.8)) } }
  }
  loop(ms) {
    this.raf = requestAnimationFrame((t) => this.loop(t))
    // 60 gambar per detik sudah mulus untuk panggung ini; di HP cukup 30 saat semua orang sedang menulis (hemat baterai)
    const santai = this.low && this.v?.phase === 'write' && this.tirai < 0.02, jeda = santai ? 31 : 10.5; if (ms - this.last < jeda) return
    const nyata = Math.min(1, (ms - this.last) / 1000), dt = Math.min(0.05, nyata)
    this.last = ms; this.t += nyata
    const t = this.t, v = this.v, U = this.U
    if (!v) return
    for (let i = 0; i < this.acara.length; i++) if (this.acara[i][0] <= t) this.acara.splice(i--, 1)[0][1]()
    if (this.tertutup) return // tergulir keluar layar: berhenti menggambar, suaranya tetap jalan
    if (!santai) this.atur(nyata)
    // tirai & redup lampu
    const tutup = t < this.tutupSampai ? 1 : 0, terang = v.phase === 'reveal' && this.buka <= v.order.length ? 1 : 0
    this.tirai += (tutup - this.tirai) * damp(this.calm ? 40 : tutup ? 9 : 3.6, dt)
    this.uBuka.value = 1 - this.tirai; for (const m of this.ikat) { const k = Math.max(0, 1 - this.tirai * 7); m.visible = k > 0.02; m.scale.set(m.userData.l * (2 - k), k, k) }
    this.redup += (terang - this.redup) * damp(4, dt)
    const L = 1 - this.redup * 0.5; U.uT.value = t
    U.uSinar.value.copy(SINAR).multiplyScalar(L); U.uLangit.value.copy(LANGIT).multiplyScalar(L); U.uTanah.value.copy(TANAH).multiplyScalar(L); U.uHangat.value.copy(HANGAT).multiplyScalar(1 - this.redup * 0.55)
    U.uLatar.value = 0.86 - this.redup * 0.42; this.mHias.uniforms.uKuat.value = 0.26 - this.redup * 0.12; this.mStiker.uniforms.uLencana.value = 1 - this.redup * 0.2
    this.awan.position.x = Math.sin(t * 0.02) * 2.5
    for (let i = 0; i < NBINTANG; i++) { const [x, y, s] = this.gantung[i], a = this.calm ? 0 : Math.sin(t * 0.7 + i * 2) * 0.9, c = Math.cos(a) * s, d = Math.sin(a) * s; this.bintang.setMatrixAt(i, M.set(c, 0, d, x, 0, s, 0, y + Math.sin(t * 0.9 + i) * 0.04, -d, 0, c, -3, 0, 0, 0, 1)) }
    this.bintang.instanceMatrix.needsUpdate = true
    for (const o of this.orang) this.gerakOrang(o, dt)
    // lampu sorot ke pengarang bualan yang sedang dibuka (atau juara)
    const grup = v.phase === 'reveal' ? v.order[this.buka - 1] : null, op = grup?.length === 1 ? v.options[grup[0]] : null
    const bintang = v.phase === 'over' ? this.orang.find((o) => o.juara === 0) : op && !op.real && op.pickers.length ? this.orang.find((o) => o.id === op.by[0]) : null
    if (bintang && bintang !== this.disorot) { this.disorot = bintang; this.kSorot = 0 }
    this.kSorot += ((bintang ? 1 : 0) - this.kSorot) * damp(6, dt)
    const l0 = this.lampu[0], b = this.disorot, k0 = this.kSorot, nyala = !!b && k0 > 0.01; l0.visible = this.kolam.visible = nyala; U.uSenter.value.w = nyala ? k0 * 2.7 : 0
    if (nyala) { const top = this.titik(this.w / 2, -20, 0).y, x0 = b.x * 0.4, dx = b.x - x0, dy = b.y - top; l0.position.set(x0, top, -1.5); l0.scale.set(1.05, Math.hypot(dx, dy), 1); l0.rotation.z = Math.atan2(dx, -dy); l0.material.uniforms.uKuat.value = k0 * 0.85; this.kolam.position.set(b.x, b.y + 0.02, b.z); this.kolam.scale.set(0.95, 1, 0.62); this.kolam.material.uniforms.uKuat.value = k0 * 0.7; U.uSenter.value.set(b.x - 0.3, b.y + 2.9, b.z + 1.7, k0 * 2.7) }
    // papan
    const sub = dt > 0.025 ? 2 : 1, h = dt / sub
    for (const p of this.papan) {
      if (t < p.mulai && !p.jatuh) continue
      if (!p.jatuh) { p.jatuh = true; p.p.copy(p.rumah); p.p.y += 9; p.s = p.sr; this.cb.sfx?.('move') }
      const q = this.tuju(p), tx = q.p.x, ty = q.p.y, tz = q.p.z
      if (this.calm) { p.p.set(tx, ty, tz); p.s = q.s; p.r = q.r }
      else for (let k = 0; k < sub; k++) {
        p.vp.x += ((tx - p.p.x) * 95 - p.vp.x * 15) * h; p.vp.y += ((ty - p.p.y) * 95 - p.vp.y * 13) * h; p.vp.z += ((tz - p.p.z) * 95 - p.vp.z * 18) * h
        p.p.addScaledVector(p.vp, h)
        p.vs += ((q.s - p.s) * 95 - p.vs * 16) * h; p.s += p.vs * h
        p.vr += ((q.r - p.r) * 46 - p.vr * 9.5) * h; p.r += p.vr * h
      }
      p.g.position.copy(p.p); p.g.scale.setScalar(p.s); p.g.rotation.set(0, p.r, Math.sin(t * 1.2 + p.i) * (q.fokus ? 0.006 : 0.014))
      p.g.visible = p.p.y < this.cy + this.d
      const o = v.options[p.i], samar = v.phase === 'vote' ? (o?.mine ? 0.62 : v.my_pick !== null && v.my_pick !== p.i ? 0.8 : 1) : this.redup && !q.fokus ? 1 - this.redup * 0.35 : 1
      p.muka.color.setScalar(samar); p.punggung?.color.setScalar(samar)
      p.pilih.visible = q.fokus || v.my_pick === p.i || this.sorot === p.i; p.pilih.material = q.fokus ? this.mFokus : this.mPilih; p.pilih.rotation.y = -p.r; p.pilih.position.z = Math.cos(p.r) * -0.07
    }
    // koin avatar terbang dari boneka ke papan pilihannya
    for (const k of this.koin) {
      const p = this.papan[k.i], o = this.orang.find((q) => q.id === k.id), e = Math.min(1, (t - k.t0) / 0.6)
      k.g.visible = k.muka.visible = e > 0 && p.g.visible
      if (e <= 0) continue
      V.set(k.x, -PH / 2 - 0.02, 0).applyAxisAngle(S.set(0, 1, 0), 0).multiplyScalar(p.s).add(p.p); V.z += k.z * p.s + 0.02
      const s = p.s * 1.12
      if (e < 1 && o) { const h = halus(e); k.g.position.set(o.x, o.y + 0.65, o.z + 0.6).lerp(V, h); k.g.position.y += Math.sin(PI * e) * 0.9; k.g.rotation.y = e * PI * 4; k.g.scale.setScalar(1 + (s - 1) * h) }
      else { if (!k.bunyi) { k.bunyi = true; this.cb.sfx?.('chip') } k.g.position.copy(V); k.g.rotation.y = 0; k.g.scale.setScalar(s) }
    }
    // podium
    this.podium.forEach((p, j) => { const o = this.orang.find((q) => q.juara === j), a = v.phase === 'over' && !!o; p.visible = p.userData.medali.visible = a; if (a) p.position.y = o.y })
    // konfeti
    if (v.phase === 'over' && !this.calm && (this.pesta ??= 0) < 3 && this.konf > 2.6) { this.konf = 0; this.pesta++ }
    if (this.konf < 3.4 && !this.calm) {
      this.konf += dt; this.konfeti.visible = true; this.konfeti.material.uniforms.uLama.value = this.konf
    } else this.konfeti.visible = false
    this.gambarUlang()
  }
  gambarUlang() {
    this.scene.updateMatrixWorld()
    for (const k in this.kw) this.kw[k].isi()
    this.r.shadowMap.needsUpdate = !this.low || this.bingkaiKe++ % 2 === 0 // di HP bayangan cukup diperbarui selang-seling
    this.r.render(this.scene, this.cam)
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.intip.disconnect()
    for (const t of this.topi) this.scene.add(t)
    this.scene.traverse((o) => { o.geometry?.dispose?.(); if (o.isInstancedMesh) o.dispose(); for (const m of [o.material].flat()) if (m) { if (m.map) m.map.dispose(); m.dispose() } })
    this.U.uPeta.value.dispose(); this.petaGambar.dispose(); this.matahari.dispose(); this.bahan.buang(); this.rupa.dispose(); this.r.dispose()
  }
}
