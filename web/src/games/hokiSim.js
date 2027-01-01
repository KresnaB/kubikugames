// Apa yang TERLIHAT di meja Air Hockey, dihitung dari kabar server (tanpa three.js, jadi bisa diuji di Node).
//
// Ada dua waktu. "Kini": kabar terakhir ditambah gerakan kita yang belum sampai ke server (ditebak dengan fisika yang sama). "Lampau": kabar yang
// sudah pasti, ditampilkan sedikit terlambat supaya jaringan yang tersendat tidak terlihat. Keping yang lebih dekat dengan kita ditampilkan di waktu kini, jadi
// pukulan kita terasa langsung; di dekat lawan di waktu lampau, jadi pukulan lawan tidak pernah ditebak lalu diralat. Di antaranya waktunya bergeser
// Pukulan kita sendiri dikirim sebagai klaim: kalau jaringan macet, server tetap mengakuinya, dan sampai diakui keping mengikuti hitungan kita.
// perlahan: keping terlihat sedikit melambat saat menjauh dan sedikit lebih cepat saat mendekat, tetapi tidak pernah meloncat.
import { GAWANG, GAWANG_LEBAR, L, MAKS_PEMUKUL, R, TICK, W, arah, batasi, diam, pemukul, tick, tuju } from './hokiFisika.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u
const halus = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u) }
const RIWAYAT = 90 // kabar yang disimpan (1,5 detik)

export class HokiSim {
  /** cb: kirim(nomor sampel pertama, [x,z,...]), kena(x, z, kuat, sisi, saya), dinding(x, z, laju), pindah(i) = keping i muncul di tempat baru */
  constructor(cb) {
    this.cb = cb; this.v = null; this.me = 0; this.sisi = 0; this.aku = null; this.ms = new Map()
    this.g = { lebar: [GAWANG, GAWANG], tameng: [false, false], tiup: null }
    this.lalu = []; this.depan = [] // kabar server; tebakan per tick sesudah kabar terakhir
    this.keping = [0, 1].map(() => ({ ada: false, bx: 0, bz: 0, tb: 0, dx: 0, dz: 0, x: 0, z: 0, vx: 0, vz: 0, laju: 0, t: 0, seg: -1, ex: 0, ez: 0, w: 0 }))
    this.no = Date.now() * 8; this.antre = []; this.kirim = []; this.acc = 0; this.mau = null; this.kunci = { x: 0, z: 0, pelan: false }; this.lajuK = 0
    this.tiba = []; this.cepat = null; this.jeda = 2.5; this.lampau = null; this.tunda = []; this.kenaSaya = -1e9
    this.jejak = []; this.klaim = 0; this.kunciK = null; this.kirimK = null // letak keping menurut kita per tick; klaim pukulan yang belum diakui
  }

  // ---------- kabar dari server ----------
  /** v = keadaan permainan; kembalian: pemukul yang baru masuk dan yang keluar */
  set(v, me) {
    this.v = v; this.me = me; this.sisi = v.players.find((p) => p.id === me)?.sisi ?? 0
    this.g.lebar = v.efek.map((e) => (e.lebar > 0 ? GAWANG_LEBAR : GAWANG)); this.g.tameng = v.efek.map((e) => e.tameng > 0)
    const keluar = [], masuk = []
    for (const [id, m] of this.ms) if (!v.aktif.includes(id)) { this.ms.delete(id); keluar.push(m) }
    for (const id of v.aktif) {
      const q = v.players.find((x) => x.id === id)
      let m = this.ms.get(id)
      if (!m) {
        m = { id, sisi: q.sisi, x: q.m[0], z: q.m[1], r: v.r[q.sisi], ex: 0, ez: 0, p: pemukul(q.m[0], q.m[1], v.r[q.sisi], q.sisi), lx: 0, lz: 0, basi: 0 }
        this.ms.set(id, m); masuk.push(m)
        if (id === me) { this.mau = [m.x, m.z]; this.antre = []; this.kirim = [] }
      }
      m.p.rt = v.r[q.sisi]
    }
    this.aku = v.phase !== 'over' ? this.ms.get(me) ?? null : null
    return { masuk, keluar }
  }
  snap(e, kini) {
    const akhir = this.lalu.at(-1)
    if (akhir && e.n <= akhir.n) { if (akhir.n - e.n < 600) return; this.lalu = []; this.lampau = null; this.tiba = [] } // permainan baru
    // seberapa terlambat kabar ini dibanding yang tercepat: menentukan jarak aman waktu lampau
    const a = e.n - (kini / 1000) / TICK; this.tiba.push([kini, a]); while (this.tiba.length > 2 && kini - this.tiba[0][0] > 4000) this.tiba.shift()
    const lihat = this.keping.map((d) => this.baca(d, d.t))
    const m = new Map(e.m.map((q) => [q[0], q])); this.lalu.push({ n: e.n, s: e.s, f: e.f, p: e.p, m }); if (this.lalu.length > RIWAYAT) this.lalu.shift()
    this.g.tiup = e.b ?? null
    for (const [id, x, z, ack, vx, vz] of e.m) {
      const q = this.ms.get(id); if (!q) continue
      if (q === this.aku) {
        while (this.antre.length && this.antre[0].n <= ack) this.antre.shift()
        q.sx = q.p.x; q.sz = q.p.z
      } else { q.basi = 0; q.lx = vx; q.lz = vz }
      Object.assign(q.p, { x, z, vx, vz })
    }
    // pukulan kita belum diakui server: kabar tentang kepingnya belum berlaku
    const K = this.kunciK, akui = m.get(this.me)?.[6] ?? 0
    if (K && (!this.aku || akui >= K.no || e.s !== K.seg || e.p.length !== this.ks.length || !e.f || kini - K.sejak > 600)) this.kunciK = null
    // ulangi gerakan kita yang belum dipakai server
    if (this.kunciK) {
      const ks = this.ks, J = this.jejak, n = this.antre.length; this.ks = []
      for (const s of this.antre) { tuju(this.aku.p, s.x, s.z); this.maju(null) }
      this.ks = ks; this.depan = J.slice(J.length - n); while (this.depan.length < n) this.depan.unshift(this.depan[0] ?? ks.map((k) => [k.x, k.z, k.vx, k.vz]))
      if (n < K.umur) this.lalu.at(-1).p = J.at(-1 - n)
    } else {
      this.ks = e.p.map(([x, z, vx, vz]) => ({ x, z, vx, vz })); this.depan = []
      if (this.aku) for (const s of this.antre) { tuju(this.aku.p, s.x, s.z); this.maju(null) }
    }
    if (this.aku) { const q = this.aku; q.ex += q.sx - q.p.x; q.ez += q.sz - q.p.z; if (Math.hypot(q.ex, q.ez) > 4) q.ex = q.ez = 0 }
    // letak yang terlihat tidak berubah mendadak: selisihnya dihilangkan perlahan di `frame`
    this.keping.forEach((d, i) => {
      const b = lihat[i], c = this.baca(d, d.t); if (!b || !c || b.seg !== c.seg) return
      d.ex += b.x - c.x; d.ez += b.z - c.z; d.bx = c.x; d.bz = c.z
    })
    for (const [id, x, z, kuat] of e.h ?? []) if (id !== this.me || kini - this.kenaSaya > 450) this.tunda.push([e.n, () => this.cb.kena?.(x, z, kuat, this.ms.get(id)?.sisi ?? 0, id === this.me)])
  }
  /** jalankan f saat kejadian itu sampai di layar. langsung = terjadi di dekat kita (sudah terlihat) */
  nanti(f, langsung) { if (langsung || !this.lalu.length) f(); else this.tunda.push([this.lalu.at(-1).n + 1, f]) }

  // ---------- tebakan ----------
  maju(kena) {
    const ps = []
    for (const m of this.ms.values()) {
      if (m !== this.aku) { m.basi++; const u = m.basi < 7 ? 1 - m.basi / 7 : 0; if (u) tuju(m.p, m.p.x + m.lx * TICK * u, m.p.z + m.lz * TICK * u); else diam(m.p) }
      ps.push(m.p)
    }
    const main = this.lalu.at(-1)?.f
    tick(main ? this.ks : [], ps, this.g, kena && ((jenis, i, kuat, k) => { if (jenis === 'pemukul' && ps[i] === this.aku.p) kena(kuat, k) }))
    for (const k of this.ks) if (Math.abs(k.z) > L + 0.5) { k.z = Math.sign(k.z) * (L + 0.5); k.vx = k.vz = 0 } // gol ditentukan server
    this.depan.push(this.ks.map((k) => [k.x, k.z, k.vx, k.vz]))
  }
  langkah(kini) {
    const a = this.aku; if (!a) return
    const { x: kx, z: kz, pelan } = this.kunci
    if (kx || kz) {
      const u = -arah(1 - this.sisi), d = Math.hypot(kx, kz); this.lajuK = Math.min(pelan ? 8 : 19, this.lajuK + 1.6)
      this.mau = batasi(a.p.x + (kx / d) * this.lajuK * TICK * u, a.p.z + (kz / d) * this.lajuK * TICK * u, a.p.r, a.p.sisi); this.pakaiKunci = true
    } else { this.lajuK = 0; if (this.pakaiKunci) { this.pakaiKunci = false; this.mau = [a.p.x, a.p.z] } }
    const [x, z] = this.mau.map((q) => Math.round(q * 1000) / 1000)
    tuju(a.p, x, z); this.antre.push({ n: ++this.no, x, z }); this.kirim.push(x, z); if (this.antre.length > 60) this.antre.shift()
    if (!this.lalu.length) return
    let pukul = null
    this.maju((kuat, k) => { pukul = k; if (kini - this.kenaSaya > 60) this.cb.kena?.(k.x, k.z, kuat, a.sisi, true); this.kenaSaya = kini })
    this.jejak.push(this.depan.at(-1)); if (this.jejak.length > 120) this.jejak.shift()
    if (this.kunciK) this.kunciK.umur++
    if (pukul) {
      const h = this.lalu.at(-1), b = (q) => Math.round(q * 1000) / 1000, umur = this.kunciK?.umur ?? 1
      this.kunciK = { no: ++this.klaim, sejak: kini, seg: h.s, umur }
      this.kirimK = [this.ks.indexOf(pukul), h.n + this.depan.length, h.s, b(pukul.x), b(pukul.z), b(pukul.vx), b(pukul.vz), this.klaim]
    }
  }

  // ---------- letak pada satu waktu (dalam tick server) ----------
  baca(d, t) {
    const i = this.keping.indexOf(d), h = this.lalu; if (!h.length) return null
    const n = h.at(-1).n
    if (t >= n && h.at(-1).p[i]) {
      const j = Math.floor(t - n), titik = (q) => (q <= 0 ? h.at(-1).p[i] : this.depan[q - 1]?.[i]), a = titik(Math.min(j, this.depan.length)), b = titik(j + 1)
      if (a && b && j < this.depan.length) return this.antara(a, b, t - n - j, h.at(-1).s)
      const s = h.at(-1).f ? Math.min(t - n - this.depan.length, 3) * TICK : 0; return { x: a[0] + a[2] * s, z: a[1] + a[3] * s, vx: a[2], vz: a[3], seg: h.at(-1).s }
    }
    let k = h.length - 1; while (k > 0 && h[k].n > t) k--
    const a = h[k], b = h[k + 1]; if (!a.p[i]) return null
    if (b && b.s === a.s && b.p[i]) return this.antara(a.p[i], b.p[i], clamp((t - a.n) / (b.n - a.n), 0, 1), a.s)
    const s = a.f ? clamp(t - a.n, 0, 3) * TICK : 0, p = a.p[i]; return { x: p[0] + p[2] * s, z: p[1] + p[3] * s, vx: p[2], vz: p[3], seg: a.s }
  }
  antara(a, b, u, seg) { return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), vx: b[2], vz: b[3], seg } }

  /** satu gambar: majukan waktu lalu isi letak keping dan pemukul yang terlihat */
  frame(kini, dt) {
    this.acc = Math.min(this.acc + dt, 0.2)
    while (this.acc >= TICK) { this.acc -= TICK; this.langkah(kini) }
    while (this.kirim.length) { const n = Math.min(16, this.kirim.length), awal = this.no - this.kirim.length / 2 + 1; this.cb.kirim?.(awal, this.kirim.splice(0, n), this.kirim.length ? null : this.kirimK) }
    this.kirimK = null
    const h = this.lalu; if (!h.length) return
    const n = h.at(-1).n, dT = dt / TICK, u = this.acc / TICK
    // waktu lampau: mengikuti jam server, di belakangnya secukupnya menurut goyangan jaringan belakangan ini
    let cepat = -Infinity; for (const [, a] of this.tiba) cepat = Math.max(cepat, a)
    const telat = this.tiba.map(([, a]) => cepat - a).sort((p, q) => p - q), perlu = clamp(telat[Math.floor(telat.length * 0.96)] + 1.2, 1.5, 9)
    this.jeda += (perlu - this.jeda) * (1 - Math.exp(-(perlu > this.jeda ? 3 : 0.5) * dt))
    const tuju_ = (kini / 1000) / TICK + cepat - this.jeda
    if (this.lampau === null || Math.abs(tuju_ - this.lampau) > 40) { this.lampau = tuju_; for (const d of this.keping) d.t = tuju_ } else this.lampau += dT * clamp(1 + (tuju_ - this.lampau) * 0.12, 0.7, 1.35)
    const sekarang = this.aku ? Math.max(this.lampau, n + this.depan.length - 1 + u) : this.lampau, sela = sekarang - this.lampau, a = arah(this.sisi)

    // pemukul lain ditampilkan pada waktu yang sama dengan keping di dekatnya, supaya pukulannya terlihat kena
    let dekat = null, jd = 99; for (const d of this.keping) if (d.ada) for (const m of this.ms.values()) if (m !== this.aku) { const q = Math.hypot(m.x - d.x, m.z - d.z); if (q < jd) { jd = q; dekat = d } }
    const tL = Math.min(this.lampau + (dekat?.w ?? 0) * sela, n + 1)
    for (const m of this.ms.values()) {
      const red = 1 - Math.exp(-16 * dt)
      m.r += (m.p.r - m.r) * (1 - Math.exp(-20 * dt))
      if (m === this.aku) {
        m.ex -= m.ex * red; m.ez -= m.ez * red
        // pemukul sendiri tanpa jeda: sisa tick yang belum dihitung ikut digambar
        const [tx, tz] = batasi(this.mau[0], this.mau[1], m.p.r, m.sisi), dx = tx - m.p.x, dz = tz - m.p.z, d = Math.hypot(dx, dz), s = d > 1e-5 ? Math.min(1, (MAKS_PEMUKUL * TICK) / d) * u : 0
        m.x = m.p.x + dx * s + m.ex; m.z = m.p.z + dz * s + m.ez
      } else {
        const t = tL; let k = h.length - 1; while (k > 0 && h[k].n > t) k--
        const p = h[k].m.get(m.id), q = h[k + 1]?.m.get(m.id); if (!p) continue
        const s = q ? clamp((t - h[k].n) / (h[k + 1].n - h[k].n), 0, 1) : Math.max(0, t - h[k].n) * TICK, x = q ? lerp(p[1], q[1], s) : p[1] + p[4] * s, z = q ? lerp(p[2], q[2], s) : p[2] + p[5] * s
        const [bx, bz] = batasi(x, z, m.p.r, m.sisi), j = Math.hypot(bx - m.x, bz - m.z), maks = 65 * dt, c = j > maks && j < 6 ? maks / j : 1; m.x += (bx - m.x) * c; m.z += (bz - m.z) * c
      }
    }
    this.keping.forEach((d, i) => {
      const lama = d.ada && { x: d.x, z: d.z, vx: d.vx, vz: d.vz }
      // 1 = waktu kini, 0 = waktu lampau: tergantung siapa yang lebih dekat dengan keping. Yang sedang menuju kita boleh lebih awal ditebak
      // (lawan sudah selesai memukulnya), yang menuju lawan lebih awal dilepas
      let w = 0
      if (this.aku && d.ada) {
        let o = 99, kawan = 99; for (const m of this.ms.values()) if (m !== this.aku) { const j = Math.hypot(m.x - d.x, m.z - d.z); o = Math.min(o, j); if (m.sisi === this.sisi) kawan = Math.min(kawan, j) }
        const q = o / (o + Math.hypot(this.aku.x - d.x, this.aku.z - d.z) + 1e-3), datang = clamp((d.vz * a) / 6, -1, 1) * 0.11
        w = kini - this.kenaSaya < 120 ? 1 : halus((q - 0.3 + datang) / 0.27)
        if (kawan > 6) w = Math.max(w, halus((d.z * a + 1.6) / 2)) // di separuh meja kita hanya kita yang bisa memukul
      }
      d.w += (w - d.w) * (1 - Math.exp(-14 * dt))
      const selisih = this.lampau + d.w * sela - (d.t + dT)
      d.t = Math.abs(selisih) > 45 ? this.lampau + d.w * sela : d.t + dT * clamp(1 + selisih * 0.16, 0.45, 1.7)
      const b = this.baca(d, d.t); d.ada = !!b; if (!b) { d.seg = -1; d.ex = d.ez = 0; return }
      if (b.seg !== d.seg) { const ganti = d.seg >= 0; d.seg = b.seg; d.ex = d.ez = 0; d.x = d.bx = b.x; d.z = d.bz = b.z; d.vx = d.vz = d.dx = d.dz = 0; if (ganti) this.cb.pindah?.(i) }
      // jalur di server sendiri bisa meloncat (pukulan lawan yang terlambat diakui): diperlakukan seperti selisih tebakan
      const lx = b.x - d.bx, lz = b.z - d.bz, wajar = Math.max(Math.hypot(b.vx, b.vz), Math.hypot(d.vx, d.vz)) * (d.t - d.tb) * TICK * 1.3 + 0.35; if (Math.hypot(lx, lz) > wajar) { d.ex -= lx; d.ez -= lz }
      // selisih tebakan dihilangkan dengan laju terbatas, jadi ralat besar pun terlihat sebagai gerak cepat, bukan loncatan
      const e = Math.hypot(d.ex, d.ez), kurang = Math.min(e, e * (1 - Math.exp(-9 * dt)), 10 * dt); if (e > 1e-4) { d.ex -= (d.ex / e) * kurang; d.ez -= (d.ez / e) * kurang }
      let x = b.x + d.ex, z = b.z + d.ez
      // pemukul sendiri tidak terlihat menembus keping: keping digeser sedikit, dengan halus
      let tx = 0, tz = 0
      if (this.aku && d.w > 0.4) { const q = this.aku, dx = x - q.x, dz = z - q.z, j = Math.hypot(dx, dz), g = Math.min(R + q.r - j, 0.6); if (g > 0 && j > 0.3) { tx = (dx / j) * g; tz = (dz / j) * g } }
      const c = 1 - Math.exp(-50 * dt); d.dx += (tx - d.dx) * c; d.dz += (tz - d.dz) * c; x += d.dx; z += d.dz
      if (Math.abs(x) > W - R) x = Math.sign(x) * (W - R)
      d.x = x; d.z = z; d.bx = b.x; d.bz = b.z; d.tb = d.t; d.vx = b.vx; d.vz = b.vz; d.laju = Math.hypot(b.vx, b.vz)
      if (lama) { const sx = Math.abs(x) > W - R - 0.5 && lama.vx * b.vx < 0 ? Math.abs(lama.vx) : 0, sz = Math.abs(z) > L - R - 0.5 && Math.abs(z) < L && lama.vz * b.vz < 0 ? Math.abs(lama.vz) : 0, v = Math.max(sx, sz); if (v > 1.5) this.cb.dinding?.(x + (sx ? Math.sign(x) * R : 0), z + (sz ? Math.sign(z) * R : 0), v) }
    })
    if (this.tunda.length) { const siap = this.tunda.filter(([t]) => t <= this.lampau); if (siap.length) { this.tunda = this.tunda.filter(([t]) => t > this.lampau); for (const [, f] of siap) f() } }
  }
}
