// Aturan Mancing Mania yang dihitung browser: adu tarik dengan ikan, peluang, harga, dan letak darat. Tanpa three.js, jadi bisa diuji langsung (test/mancing.mjs).
// Datanya (ikan, alat, lokasi) di mancing.json, dibaca juga oleh server (src/games/mancing.rs).
import D from './mancing.json' with { type: 'json' }
export { D }

export const TIER = D.tier.map(([nama, warna]) => ({ nama, warna }))
/** semua ikan berurutan: nomor ikan = nomor lokasi x 18 + urutan di lokasinya */
export const IKAN = D.lokasi.flatMap((l, lok) => l.ikan.map(([nama, tier, min, max], i) => ({ nama, tier, min, max, lok, no: lok * 18 + i })))
const RENTANG = D.tier.map((_, t) => { const q = IKAN.filter((f) => f.tier === t); return [Math.min(...q.map((f) => f.min)), Math.max(...q.map((f) => f.max))] })
const jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/** harga dalam ribuan rupiah: tier dulu, lalu berat. Yang paling berat 2,5 kali yang paling ringan; jarak antartier selalu lebih dari itu */
export const harga = (tier, kg) => { const [a, b] = RENTANG[tier]; return Math.round(D.tier[tier][3] * (1 + 1.5 * jepit(Math.log(kg / a) / Math.log(b / a)))) }
/** 0 = paling ringan untuk jenisnya, 1 = paling berat */
export const ukuran = (f, kg) => jepit(Math.log(kg / f.min) / Math.log(f.max / f.min))
export const sebutan = (u) => (u > 0.93 ? 'Raksasa' : u > 0.7 ? 'Besar' : u > 0.35 ? 'Sedang' : 'Kecil')
/** peluang tiap tier (jumlahnya 1) untuk keberuntungan h. Monster hanya ada di air dalam */
export function peluang(h, dalam) { const w = D.tier.map((t, i) => (i === 7 && !dalam ? 0 : t[2] * Math.exp(h * i))), s = w.reduce((a, b) => a + b); return w.map((x) => x / s) }
export const hoki = (p, lok, zona, naik) => D.joran[p.joran][3] + D.bober[p.bober][3] + D.lokasi[lok].hoki + D.zona[zona][1] + (naik && p.perahu >= 0 ? D.perahu[p.perahu][5] : 0)

// ---------- letak ----------
const jarakRuas = (x, z, [a, b, c, d, r]) => { const dx = c - a, dz = d - b, q = dx * dx + dz * dz, t = q ? jepit(((x - a) * dx + (z - b) * dz) / q) : 0; return Math.hypot(x - a - t * dx, z - b - t * dz) - r }
/** jarak ke tepi darat (negatif = di darat) dan ke tepi dermaga */
export const keDarat = (l, x, z) => Math.min(...l.darat.map((c) => jarakRuas(x, z, c)))
export const keDermaga = (l, x, z) => Math.min(...l.dermaga.map((c) => jarakRuas(x, z, c)))
export const zonaDi = (l, x, z) => { const d = keDarat(l, x, z); return d < l.batas[0] ? 0 : d < l.batas[1] ? 1 : 2 }

// ---------- adu tarik ----------
export const tenaga = (tier, u) => 1 + tier * 0.9 + tier * tier * 0.06 + u * 0.6
/** detik menggulung terus-menerus yang dibutuhkan untuk menaikkan ikan tier ini dengan gulungan 1 */
export const lama = (tier) => 3.2 + 2.4 * tier ** 1.28
export const ENAK = [0.58, 0.88] // tegangan hijau: gulungan paling efektif

export class Tarung {
  /** tier, u (0..1 besar untuk jenisnya), kuat & gulung dari joran, stabil dari perahu, sempurna: sentakan tepat waktu */
  constructor({ tier, u, kuat, gulung, stabil = 0, sempurna = false, acak = Math.random }) {
    this.tier = tier; this.acak = acak; this.q = (tenaga(tier, u) / kuat) * (1 - 0.4 * stabil); this.laju = gulung / lama(tier)
    this.p = 0.22; this.teg = 0.3; this.st = sempurna ? 0.78 : 1; this.ronta = false; this.arah = 0; this.sisa = 1.1 + acak() * 0.8; this.putus = 0; this.kendur = 0; this.t = 0; this.lawan = 0; this.enak = false
  }
  /** gulung: menahan tombol; miring: -1..1. Hasil: null | 'dapat' | 'putus' | 'lepas' */
  langkah(dt, gulung, miring) {
    this.t += dt; this.sisa -= dt
    if (this.sisa <= 0) {
      this.ronta = !this.ronta; const a = this.acak()
      this.sisa = this.ronta ? (0.9 + a * 1.1 + this.tier * 0.07) * (0.55 + 0.45 * this.st) : (1.3 + a * 1.6) * (1.35 - 0.35 * this.st)
      this.arah = this.ronta ? (this.tier === 0 && this.acak() < 0.5 ? 0 : this.acak() < 0.5 ? -1 : 1) : 0
    }
    // joran dimiringkan berlawanan dengan arah ikan: tarikannya melemah. Searah ikan: talinya makin berat
    const m = this.arah && Math.abs(miring) > 0.3 ? (Math.sign(miring) !== this.arah ? 1 : -1) : 0; this.lawan = m
    const tarik = this.q * (this.ronta ? 1.25 : 0.45) * (0.55 + 0.45 * this.st) * (m > 0 ? 0.72 : m < 0 ? 1.25 : 1)
    const tuju = gulung ? 0.3 + tarik * 0.62 : tarik * 0.25
    this.teg = Math.max(0, this.teg + (tuju - this.teg) * (1 - Math.exp(-(tuju > this.teg ? 1.9 : 3) * dt)))
    this.enak = this.teg >= ENAK[0] && this.teg <= ENAK[1]
    if (gulung) this.p += dt * this.laju * (this.ronta ? 0.3 : 1) * (this.enak ? 1.35 : 1) * (m > 0 ? 1.7 : 1)
    else this.p -= dt * 0.03 * tarik
    this.st = Math.max(0.2, this.st - dt * (0.018 + (this.enak && gulung ? 0.015 : 0) + (m > 0 ? 0.06 : 0)))
    this.putus = this.teg >= 1 ? this.putus + dt : Math.max(0, this.putus - dt * 2); this.kendur = this.teg < 0.07 ? this.kendur + dt : 0
    return this.p >= 1 ? 'dapat' : this.putus > 0.3 ? 'putus' : this.p < 0 || this.kendur > 2.4 ? 'lepas' : null
  }
}
