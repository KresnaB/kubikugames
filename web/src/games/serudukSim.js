// Jembatan seruduk.wasm (fisika yang sama persis dengan server) dan peredam jaringan Seruduk!.
// Browser menjalankan dunianya sendiri sedikit di depan server: tiap kabar server dimuat, lalu masukan yang belum dipakai server diulang.
// Selisihnya tidak meloncat, tetapi dilebur perlahan. Tidak menyentuh layar, jadi bisa diuji di node (test/seruduk.mjs).
export const TICK = 1 / 60, KEPALA = 5, ANGKA = 21
export const JALAN = 0, ISI = 1, LESAT = 2, LIMBUNG = 3, KUDA = 4, JATUH = 5, ABSEN = 6, LELAH = 7, TURUN = 8
export const T_SERUDUK = 1, T_KUDA = 2
export const EV = ['lesat', 'hantam', 'tangkis', 'jatuh', 'batu', 'tabrak', 'pantul', 'dentum']

export async function muatFisika(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes), x = instance.exports
  // hasilnya jendela ke memori wasm: salin kalau mau disimpan
  const angka = (n) => new Float32Array(x.memory.buffer, x.buf(), n)
  return {
    mulai: (arena, benih, n, runtuh) => x.mulai(arena, benih, n, runtuh ? 1 : 0),
    tim: (i, k) => x.tim(i, k), masukan: (i, ax, az, b) => x.masukan(i, ax, az, b), langkah: () => x.langkah(),
    simpan: () => angka(x.simpan()),
    muat(s) { const p = x.ruang(s.length); new Float32Array(x.memory.buffer, p, s.length).set(s); x.muat() },
    ubin: () => angka(x.ubin()).slice(), kejadian: () => angka(x.kejadian()), sudut: () => x.sudut(), jari: () => x.jari(),
    angin: () => angka(x.angin()), batu: () => angka(x.batu()), aman: (a, b, d = 0) => x.aman(a, b, d) > 0,
    kar: (i, k) => x.kar(i, k), sifat: (k) => Array.from(angka(x.sifat_kar(k))), rintang: () => angka(x.rintang()).slice(), ban: (z) => x.ban(z), suasana: () => angka(x.suasana()),
  }
}

const NAMA = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'hx', 'hz', 'mode', 't', 'isi', 'oleng', 'kd', 'jeda', 'besar', 'lengket', 'tinju', 'skala', 'ax', 'az', 'tombol']

export class SerudukSim {
  /** cb: kirim(nomor, [x, z, tombol, ...]), efek(jenis, i, j, kuat, x, z) */
  constructor(fis, cb) { this.fis = fis; this.cb = cb; this.masuk = { x: 0, z: 0, b: 0 }; this.ronde = -1; this.b = []; this.saya = -1; this.nomor = 0; this.sudah = new Map(); this.reset() }
  reset() { this.tunggu = []; this.kirim = []; this.kabar = null; this.sisa = 0; this.batuKe = this.dentumKe = -1 }

  set(v, me) {
    this.v = v; this.saya = v.players.findIndex((p) => p.id === me)
    const kar = () => v.players.forEach((p, i) => this.fis.kar(i, p.kar ?? 255))
    if (this.ronde === v.ronde && this.benih === v.benih) { kar(); return false }
    this.ronde = v.ronde; this.benih = v.benih
    this.fis.mulai(v.no_arena, v.benih, v.players.length, v.mode === 'akhir')
    v.players.forEach((p, i) => this.fis.tim(i, p.team)); kar()
    this.reset()
    this.b = v.players.map((_, i) => ({ i, ox: 0, oz: 0, px: 0, py: 0, pz: 0 }))
    this.baca(); for (const b of this.b) { b.px = b.x; b.py = b.y; b.pz = b.z }
    return true
  }
  baca() {
    const s = this.fis.simpan(); this.n = s[0]; this.t = s[1]; this.jam = s[2]
    for (const b of this.b) { const o = KEPALA + b.i * ANGKA; for (let k = 0; k < ANGKA; k++) b[NAMA[k]] = s[o + k] }
  }

  /** kabar server 30 kali per detik; kejadiannya langsung dimainkan, keadaannya dimuat di bingkai berikutnya */
  snap(e, kini = performance.now()) {
    if (!this.v || e.r !== this.ronde) return
    if (e.s.length === KEPALA + this.b.length * ANGKA) this.kabar = e
    for (const [k, i, j, kuat, x, z] of e.e ?? []) if (EV[k] !== 'batu' && EV[k] !== 'dentum') this.kejadian(EV[k], i, j, kuat, x, z, kini)
  }
  /** pukulan sendiri sudah dimainkan lewat ramalan: kabar server tentang hal yang sama tidak diulang */
  kejadian(k, i, j, kuat, x, z, kini) {
    const kunci = `${k}:${i}:${j}`; if (kini - (this.sudah.get(kunci) ?? -1e9) < 600) return
    this.sudah.set(kunci, kini); this.cb.efek?.(k, i, j, kuat, x, z)
  }
  get jalan() { return this.v?.phase === 'main' || this.v?.phase === 'ronde' }

  frame(dt, kini = performance.now()) {
    if (!this.v) return
    if (this.kabar) this.cocokkan()
    this.sisa = Math.min(this.sisa + dt, 0.12)
    const ikut = this.saya >= 0 && this.v.phase !== 'over'
    while (this.sisa >= TICK) {
      this.sisa -= TICK
      if (ikut) {
        const m = this.masuk, a = [Math.round(m.x * 100) / 100, Math.round(m.z * 100) / 100, m.b]
        this.tunggu.push([++this.nomor, ...a]); this.kirim.push(...a)
        if (this.kirim.length >= 6) { this.cb.kirim?.(this.nomor - this.kirim.length / 3 + 1, this.kirim); this.kirim = [] }
        if (this.tunggu.length > 60) this.tunggu.shift()
        this.fis.masukan(this.saya, ...a)
      }
      if (this.jalan) { this.fis.langkah(); this.ramal(kini) }
    }
    this.baca(); this.letak()
    const u = Math.exp(-13 * dt); for (const b of this.b) { b.ox *= u; b.oz *= u }
  }
  ramal(kini) {
    const e = this.fis.kejadian().slice(); if (!e.length) return
    const s = this.fis.simpan().slice(), di = (i) => [s[KEPALA + i * ANGKA], s[KEPALA + i * ANGKA + 2]]
    for (let o = 0; o < e.length; o += 4) {
      const k = EV[e[o]], i = e[o + 1], j = e[o + 2]
      if (k === 'dentum') { if (i > this.dentumKe) { this.dentumKe = i; this.cb.efek?.(k, i, j, 1) } }
      else if (k === 'batu') { if (i > this.batuKe) { this.batuKe = i; this.cb.efek?.(k, i, j, 1) } }
      else if (((k === 'lesat' || k === 'tabrak' || k === 'pantul') && i === this.saya) || (k === 'hantam' && i === this.saya) || (k === 'tangkis' && (i === this.saya || j === this.saya))) this.kejadian(k, i, j, e[o + 3], ...di(k === 'hantam' || k === 'tangkis' ? j : i), kini)
    }
  }
  /** muat keadaan server lalu ulangi masukan yang belum sampai */
  cocokkan() {
    const k = this.kabar; this.kabar = null
    const lama = this.b.map((b) => [b.px, b.pz, b.mode])
    this.fis.muat(k.s)
    const ack = k.a[this.saya] ?? 0
    this.tunggu = this.tunggu.filter((m) => m[0] > ack)
    for (const [, x, z, b] of this.tunggu) { this.fis.masukan(this.saya, x, z, b); if (this.jalan) this.fis.langkah() }
    this.baca()
    for (const b of this.b) { b.ox = b.oz = 0 }
    this.letak()
    this.b.forEach((b, i) => {
      const dx = lama[i][0] - b.px, dz = lama[i][1] - b.pz, d = Math.hypot(dx, dz)
      if (d > 4 || lama[i][2] === ABSEN || b.mode === ABSEN) return // muncul di tempat baru
      b.ox = dx; b.oz = dz; b.px += dx; b.pz += dz
    })
  }
  letak() {
    const u = this.jalan ? this.sisa : 0
    for (const b of this.b) { b.px = b.x + b.vx * u + b.ox; b.pz = b.z + b.vz * u + b.oz; b.py = b.y + b.vy * u }
  }
}
