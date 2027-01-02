// Jembatan tarkam.wasm (fisika dan otak yang sama persis dengan server) dan peredam jaringan Tarkam.
// Browser menjalankan laganya sendiri sedikit di depan server: tiap kabar server dimuat, lalu masukan yang belum dipakai server diulang.
// Selisihnya tidak meloncat, tetapi dilebur perlahan. Tidak menyentuh layar, jadi bisa diuji di node (test/tarkam.mjs).
export const TICK = 1 / 60, KEPALA = 34, ANGKA = 14, KENDALI = 8
export const NORMAL = 0, TENDANG = 1, SUNDUL = 2, REBUT = 3, SELUNCUR = 4, JATUH = 5, SELAM = 6, PEGANG = 7, LEMPAR = 8, RAYA = 9, ABSEN = 10, OLENG = 11, TANGKAP = 12
export const T_LARI = 1, T_OPER = 2, T_TEMBAK = 4, T_UMPAN = 8, T_TEROBOS = 16, T_GANTI = 32
export const SIAP = 0, TUNGGU = 1, MAIN = 2, GOL = 3, JEDA = 4, TAMAT = 5, MATI = 6
export const EV = ['tendang', 'sentuh', 'pantul', 'tiang', 'jaring', 'hadang', 'rebut', 'seluncur', 'jatuh', 'tangkap', 'tepis', 'gol', 'keluar', 'peluit', 'kartu', 'dinding', 'luput', 'adu']
// keputusan wasit hanya dari server; selebihnya dimainkan begitu terlihat di layar
const RESMI = new Set(['gol', 'keluar', 'peluit', 'kartu', 'adu'])

export async function muatFisika(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes), x = instance.exports
  // hasilnya jendela ke memori wasm: salin kalau mau disimpan
  const angka = (n) => new Float32Array(x.memory.buffer, x.buf(), n)
  return {
    mulai: (o) => x.mulai(o.lap, o.per, o.benih, o.paruh, o.klub[0], o.klub[1], o.level[0], o.level[1], o.tim.length, o.tim.reduce((m, t, s) => m | (t << s), 0), (o.wajib ? 1 : 0) | (o.wasit ? 2 : 0)),
    masukan: (s, a, b, t) => x.masukan(s, a, b, t), langkah: () => x.langkah(), simpan: () => angka(x.simpan()),
    muat(s) { const p = x.ruang(s.length); new Float32Array(x.memory.buffer, p, s.length).set(s); x.muat() },
    kejadian: () => angka(x.kejadian()), ukuran: (per) => { const [hp, hl, gw, gh, kd, kl] = angka(x.ukuran_lapangan(per)); return { hp, hl, gw, gh, kd, kl } },
    sifat: (k) => Array.from(angka(x.sifat_klub(k))), jumlahKlub: () => x.jumlah_klub(), kubangan: () => Array.from(angka(x.kubangan())),
  }
}

export class TarkamSim {
  /** cb: kirim(nomor, [x, z, tombol, ...]), efek(jenis, i, j, kuat) */
  constructor(fis, cb) { this.fis = fis; this.cb = cb; this.masuk = { x: 0, z: 0, b: 0 }; this.kunci = null; this.o = []; this.k = []; this.bola = {}; this.saya = -1; this.nomor = 0; this.sudah = new Map(); this.reset() }
  reset() { this.tunggu = []; this.kirim = []; this.kabar = null; this.sisa = 0; this.depan = 0 }

  /** v = tampilan server, m = nomor laga yang ditonton. true kalau laganya baru */
  set(v, me, m = v.tonton) {
    const l = v.laga[m]; if (!l) { this.kunci = null; return false }
    this.v = v; this.saya = l.orang.findIndex(([id]) => id === me); this.m = m
    const kunci = `${v.ronde}:${m}:${l.benih}`; if (kunci === this.kunci) return false
    this.kunci = kunci; this.ronde = v.ronde; this.per = v.per; this.tim = l.orang.map((x) => x[1]); this.siapa = l.orang.map((x) => x[0])
    this.fis.mulai({ lap: v.lap, per: v.per, benih: l.benih, paruh: v.paruh, klub: [v.peserta[l.a].klub, v.peserta[l.b].klub], level: l.level, tim: this.tim, wajib: v.wajib, wasit: v.wasit })
    this.u = this.fis.ukuran(v.per); this.reset()
    this.o = Array.from({ length: v.per * 2 }, (_, i) => ({ i, tim: Math.floor(i / v.per), ox: 0, oz: 0, px: 0, pz: 0 })); this.bola = { ox: 0, oy: 0, oz: 0, px: 0, py: 0, pz: 0 }
    this.baca(); this.letak(); return true
  }
  baca() {
    const s = this.fis.simpan(), c = 0.01
    this.n = s[0]; this.fase = s[1]; this.ft = s[2] * c; this.jam = s[3] * c; this.babak = s[4]; this.skor = [s[5], s[6]]; this.pem = s[7]; this.akhir = s[8]; this.tuju = s[9]; this.pegang = s[10]
    this.mati = s[14]; this.mx = s[15] * c; this.mz = s[16] * c; this.mt = s[17]; this.oleh = s[18]; this.adu = s[19]; this.aduGol = [s[20], s[21]]; this.aduKe = s[22]; this.aduCatat = s[23] + s[24] * 65536
    const b = this.bola; b.x = s[25] / 1000; b.y = s[26] / 1000; b.z = s[27] / 1000; b.vx = s[28] / 1000; b.vy = s[29] / 1000; b.vz = s[30] / 1000; b.wx = s[31] * c; b.wy = s[32] * c; b.wz = s[33] * c
    for (const o of this.o) { const p = KEPALA + o.i * ANGKA; o.x = s[p] * c; o.z = s[p + 1] * c; o.vx = s[p + 2] * c; o.vz = s[p + 3] * c; o.h = s[p + 4] / 1000; o.napas = s[p + 5] * c; o.mode = s[p + 6]; o.t = s[p + 7] * c; o.niat = s[p + 8]; o.nk = s[p + 9] * c; o.na = s[p + 10] * c; o.kartu = s[p + 13] % 10; o.lari = s[p + 13] >= 10 }
    const d = KEPALA + this.o.length * ANGKA
    for (let i = 0; i < this.tim.length; i++) { const p = d + i * KENDALI; this.k[i] = { kend: s[p], isi: s[p + 5] * c, jk: s[p + 6] } } this.k.length = this.tim.length
  }

  /** kabar server 20 kali per detik; keadaannya dimuat di bingkai berikutnya */
  snap(e, kini = performance.now()) {
    if (!this.kunci || e.r !== this.ronde || e.m !== this.m) return
    if (e.s.length === KEPALA + this.o.length * ANGKA + this.tim.length * KENDALI) this.kabar = e
    for (const [k, i, j, kuat] of e.e ?? []) this.kejadian(EV[k], i, j, kuat / 100, kini, true)
  }
  /** yang sudah terlihat lewat ramalan tidak diulang saat kabar servernya datang */
  kejadian(k, i, j, kuat, kini, server) {
    if (!server && RESMI.has(k)) return
    if (!RESMI.has(k)) { const kunci = `${k}:${k === 'pantul' || k === 'jaring' || k === 'dinding' || k === 'tiang' ? '' : i}`, jeda = k === 'pantul' ? 220 : 500; if (kini - (this.sudah.get(kunci) ?? -1e9) < (server ? jeda + 200 : 90)) return; this.sudah.set(kunci, kini) }
    this.cb.efek?.(k, i, j, kuat)
  }

  frame(dt, kini = performance.now()) {
    if (!this.kunci) return
    if (this.kabar) this.cocokkan()
    this.sisa = Math.min(this.sisa + dt, 0.12)
    const ikut = this.saya >= 0
    while (this.sisa >= TICK) {
      this.sisa -= TICK
      if (ikut) {
        const m = this.masuk, a = [Math.round(m.x * 100) / 100, Math.round(m.z * 100) / 100, m.b]
        this.tunggu.push([++this.nomor, ...a]); this.kirim.push(...a)
        if (this.kirim.length >= 9) { this.cb.kirim?.(this.nomor - this.kirim.length / 3 + 1, this.kirim); this.kirim = [] }
        if (this.tunggu.length > 60) this.tunggu.shift()
        this.fis.masukan(this.saya, ...a)
      } else this.depan++
      this.fis.langkah()
      const e = this.fis.kejadian(); if (e.length) { const s = e.slice(); for (let o = 0; o < s.length; o += 4) this.kejadian(EV[s[o]], s[o + 1], s[o + 2], s[o + 3], kini, false) }
    }
    this.baca()
    const u = Math.exp(-11 * dt), b = this.bola; for (const o of this.o) { o.ox *= u; o.oz *= u } b.ox *= u; b.oy *= u; b.oz *= u
    this.letak()
  }
  /** muat keadaan server lalu ulangi masukan yang belum sampai */
  cocokkan() {
    const k = this.kabar; this.kabar = null
    const lama = this.o.map((b) => [b.px, b.pz]), b = this.bola, bl = [b.px, b.py, b.pz], n = this.n
    this.fis.muat(k.s)
    if (this.saya >= 0) {
      const ack = k.a[this.saya] ?? 0
      this.tunggu = this.tunggu.filter((m) => m[0] > ack)
      for (const [, x, z, t] of this.tunggu) { this.fis.masukan(this.saya, x, z, t); this.fis.langkah() }
    } else {
      // penonton: waktunya sendiri dipertahankan, asal tidak lebih dari 0,2 detik di depan kabar
      const d = Math.min(12, Math.max(0, n - k.s[0])); for (let i = 0; i < d - (d > 5 ? 1 : 0); i++) this.fis.langkah()
    }
    this.baca(); for (const o of this.o) o.ox = o.oz = 0; b.ox = b.oy = b.oz = 0; this.letak()
    this.o.forEach((o, i) => { const dx = lama[i][0] - o.px, dz = lama[i][1] - o.pz; if (Math.hypot(dx, dz) > 5) return; o.ox = dx; o.oz = dz; o.px += dx; o.pz += dz })
    const dx = bl[0] - b.px, dy = bl[1] - b.py, dz = bl[2] - b.pz; if (Math.hypot(dx, dz) < 9) { b.ox = dx; b.oy = dy; b.oz = dz; b.px += dx; b.py += dy; b.pz += dz }
  }
  letak() {
    const u = this.sisa, b = this.bola
    for (const o of this.o) { o.px = o.x + o.vx * u + o.ox; o.pz = o.z + o.vz * u + o.oz }
    b.px = b.x + b.vx * u + b.ox; b.pz = b.z + b.vz * u + b.oz; b.py = Math.max(0.14, b.y + b.vy * u + b.oy)
  }
}
