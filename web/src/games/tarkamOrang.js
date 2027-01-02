// Pemain bola Tarkam: satu badan low poly dengan 13 tulang, digambar sekaligus untuk semua pemain dalam satu gambar (bayangannya satu lagi).
// Geraknya dihitung dari keadaan simulasi, bukan rekaman: tiap pose adalah 25 sudut sendi, dan pergantian pose selalu dilebur
// dari pose yang sedang tampil, jadi tidak ada gerakan yang terpotong.
import * as THREE from 'three'
import { ABSEN, JATUH, LEMPAR, NORMAL, OLENG, PEGANG, RAYA, REBUT, SELAM, SELUNCUR, SUNDUL, TANGKAP, TENDANG } from './tarkamSim.js'

const PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, halus = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** nilai di antara titik-titik kunci [[waktu, nilai], ...] */
const kunci = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return lerp(k[i - 1][1], k[i][1], halus(k[i - 1][0], k[i][0], t)); return k[k.length - 1][1] }

// ---------- badan ----------
// bagian warna: 0 kulit, 1 baju, 2 warna kedua, 3 celana, 4 kaus kaki, 5 sepatu, 6 rambut, 7 gelap, 8 putih, 9 lengan bawah, 10 sarung tangan
const TULANG = 13, TEKS = TULANG * 3, LEBAR = 48
const [PINGGUL, DADA, KEPALA, LA, LB, RA, RB, PA, BA, KA, PK, BK, KK] = Array.from({ length: 13 }, (_, i) => i) // lengan kiri atas/bawah, kanan; paha, betis, kaki kiri; lalu kanan
function rakitBadan() {
  const pos = [], tul = [], zona = [], gaya = []
  const V = new THREE.Vector3()
  /** segitiga dari titik [x, y, z, tulang a, tulang b, bobot b] */
  const tiga = (a, b, c, z, g = 0) => { for (const q of [a, b, c]) { pos.push(q[0], q[1], q[2]); tul.push(q[3], q[4] ?? q[3], q[5] ?? 0); zona.push(z); gaya.push(g) } }
  /** selongsong: cincin [x, y, z, rx, rz, tulang a, b, bobot, zona segmen berikutnya] */
  const selongsong = (c, n, { tutupBawah = false, tutupAtas = false, putar = 0 } = {}) => {
    const ttk = c.map(([x, y, z, rx, rz, a, b = a, w = 0]) => Array.from({ length: n }, (_, i) => { const s = ((i + 0.5) / n) * 2 * PI + putar; return [x + Math.sin(s) * rx, y, z + Math.cos(s) * rz, a, b, w] }))
    for (let k = 0; k < c.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = ttk[k][i], B = ttk[k][j], C = ttk[k + 1][i], D = ttk[k + 1][j], z = c[k][8]; tiga(A, B, D, z); tiga(A, D, C, z) }
    const tutup = (k, atas) => { const [x, y, z, , , a, b = a, w = 0] = c[k], m = [x, y, z, a, b, w], zz = c[atas ? k - 1 : k][8]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; atas ? tiga(ttk[k][i], ttk[k][j], m, zz) : tiga(ttk[k][j], ttk[k][i], m, zz) } }
    if (tutupBawah) tutup(0, false); if (tutupAtas) tutup(c.length - 1, true)
  }
  const benda = (g, z, a, x, y, zz, { s = [1, 1, 1], r = [0, 0, 0], gy = 0 } = {}) => { const q = g.index ? g.toNonIndexed() : g; q.scale(...s); q.rotateX(r[0]); q.rotateY(r[1]); q.rotateZ(r[2]); const p = q.attributes.position; for (let i = 0; i < p.count; i += 3) tiga(...[0, 1, 2].map((k) => { V.fromBufferAttribute(p, i + k); return [V.x + x, V.y + y, V.z + zz, a] }), z, gy) }
  // batang badan: celana, lalu baju sampai leher
  selongsong([[0, 0.8, 0, 0.13, 0.11, PINGGUL, PINGGUL, 0, 3], [0, 0.93, 0, 0.175, 0.13, PINGGUL, PINGGUL, 0, 3], [0, 1.0, 0, 0.17, 0.125, PINGGUL, DADA, 0.3, 1], [0, 1.12, 0, 0.165, 0.12, PINGGUL, DADA, 0.75, 1], [0, 1.28, 0.005, 0.205, 0.135, DADA, DADA, 0, 1], [0, 1.4, 0, 0.215, 0.12, DADA, DADA, 0, 1], [0, 1.465, -0.005, 0.12, 0.085, DADA, DADA, 0, 2], [0, 1.49, 0, 0.066, 0.066, DADA, KEPALA, 0.5, 0], [0, 1.56, 0.005, 0.06, 0.06, KEPALA, KEPALA, 0, 0]], 8, { tutupBawah: true })
  for (const s of [1, -1]) { // +x = kiri (model menghadap +z)
    const [A, B] = s > 0 ? [LA, LB] : [RA, RB], [P, T, K] = s > 0 ? [PA, BA, KA] : [PK, BK, KK]
    selongsong([[s * 0.19, 1.43, 0, 0.062, 0.07, DADA, A, 0.35, 2], [s * 0.245, 1.41, 0, 0.066, 0.07, A, A, 0, 2], [s * 0.262, 1.28, 0, 0.068, 0.068, A, A, 0, 2], [s * 0.265, 1.235, 0, 0.05, 0.05, A, A, 0, 9], [s * 0.268, 1.16, 0, 0.044, 0.046, A, B, 0.35, 9], [s * 0.27, 1.11, 0, 0.044, 0.046, A, B, 0.75, 9], [s * 0.272, 1.0, 0.005, 0.042, 0.044, B, B, 0, 9], [s * 0.272, 0.9, 0.005, 0.032, 0.034, B, B, 0, 10], [s * 0.272, 0.85, 0.005, 0.042, 0.05, B, B, 0, 10], [s * 0.27, 0.775, 0.01, 0.03, 0.04, B, B, 0, 10]], 6, { tutupBawah: false, tutupAtas: true })
    selongsong([[s * 0.085, 0.92, 0, 0.1, 0.115, PINGGUL, P, 0.5, 3], [s * 0.1, 0.8, 0, 0.108, 0.12, P, P, 0, 3], [s * 0.108, 0.62, 0, 0.11, 0.118, P, P, 0, 3], [s * 0.108, 0.615, 0, 0.074, 0.08, P, P, 0, 0], [s * 0.108, 0.54, 0.005, 0.064, 0.07, P, T, 0.3, 0], [s * 0.108, 0.48, 0.008, 0.06, 0.066, P, T, 0.7, 0], [s * 0.108, 0.43, 0, 0.062, 0.068, T, T, 0, 8], [s * 0.108, 0.405, -0.004, 0.066, 0.074, T, T, 0, 4], [s * 0.108, 0.3, -0.012, 0.064, 0.074, T, T, 0, 4], [s * 0.108, 0.13, 0, 0.042, 0.046, T, T, 0, 4], [s * 0.108, 0.08, 0, 0.044, 0.05, T, K, 0.6, 4]], 6)
    // sepatu: tumit, punggung, ujung
    benda(new THREE.BoxGeometry(0.095, 0.085, 0.12), 5, K, s * 0.108, 0.048, -0.01); { const g = new THREE.BoxGeometry(0.098, 0.066, 0.15), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) { p.setX(i, p.getX(i) * 0.72); if (p.getY(i) > 0) p.setY(i, 0.006) } benda(g, 5, K, s * 0.108, 0.038, 0.118) }
  }
  // kepala sedikit lebih besar dari aslinya supaya terbaca dari kamera jauh
  benda(new THREE.IcosahedronGeometry(0.135, 1), 0, KEPALA, 0, 1.665, 0.01, { s: [0.92, 1.1, 1] })
  for (const s of [1, -1]) { benda(new THREE.BoxGeometry(0.026, 0.036, 0.012), 7, KEPALA, s * 0.047, 1.675, 0.137); benda(new THREE.BoxGeometry(0.046, 0.011, 0.014), 6, KEPALA, s * 0.048, 1.712, 0.133); benda(new THREE.BoxGeometry(0.022, 0.05, 0.035), 0, KEPALA, s * 0.127, 1.665, 0) }
  benda(new THREE.ConeGeometry(0.021, 0.045, 4), 0, KEPALA, 0, 1.648, 0.148, { r: [0.35, 0, 0] })
  // gaya rambut 1-6; yang tidak dipakai dilipat habis di verteks
  const tudung = (r, y0, s, gy, z = -0.008) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const Y = p.getY(i), Z = p.getZ(i), batas = y0 + Math.max(0, Z) * 0.45; if (Y < batas) p.setY(i, batas) } benda(g, 6, KEPALA, 0, 1.672, z, { s, gy }) }
  tudung(0.149, 0.02, [0.94, 1.08, 1.0], 1); tudung(0.215, -0.02, [1, 1.02, 1], 2, -0.02) // cepak, kribo
  benda(new THREE.BoxGeometry(0.05, 0.12, 0.27), 6, KEPALA, 0, 1.79, -0.025, { gy: 3 }); tudung(0.141, 0.045, [0.93, 1.1, 1], 3) // mohawk
  tudung(0.152, 0.0, [0.94, 1.1, 1.02], 4); benda(new THREE.BoxGeometry(0.19, 0.17, 0.07), 6, KEPALA, 0, 1.58, -0.115, { gy: 4 }) // gondrong
  tudung(0.149, 0.03, [0.94, 1.08, 1.0], 5); benda(new THREE.CylinderGeometry(0.139, 0.142, 0.042, 8, 1, true), 2, KEPALA, 0, 1.722, 0.004, { s: [0.95, 1, 1.03], gy: 5 }) // ikat kepala
  tudung(0.15, 0.03, [0.94, 1.02, 1.0], 6); benda(new THREE.BoxGeometry(0.2, 0.05, 0.1), 6, KEPALA, 0.02, 1.795, 0.07, { r: [0.35, 0, -0.1], gy: 6 }) // jambul
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('tulang', new THREE.BufferAttribute(new Float32Array(tul), 3)); g.setAttribute('zona', new THREE.BufferAttribute(new Float32Array(zona.map((z, i) => z + gaya[i] * 16)), 1))
  return g
}
// letak sendi saat berdiri tegak
const SENDI = [[0, 0.92, 0], [0, 1.02, 0], [0, 1.5, 0], [0.235, 1.41, 0], [0.268, 1.135, 0], [-0.235, 1.41, 0], [-0.268, 1.135, 0], [0.1, 0.89, 0], [0.108, 0.51, 0], [0.108, 0.09, 0], [-0.1, 0.89, 0], [-0.108, 0.51, 0], [-0.108, 0.09, 0]]
const INDUK = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11]

// ---------- pose ----------
// sudut sendi; positif = ke depan (badan membungkuk, lengan dan paha terayun maju, lutut dan siku menekuk)
const [Y, MIRING, GULING, PUTAR, DX, DY, DZ, HX, HY, L1, L2, L3, L4, R1, R2, R3, R4, A1, A2, A3, A4, B1, B2, B3, B4, GESER] = Array.from({ length: 26 }, (_, i) => i)
const N = 26
const LURUS = new Float32Array(N); LURUS[L2] = LURUS[R2] = 0.12; LURUS[L4] = LURUS[R4] = 0.2
const pose = new Float32Array(N)

function diam(p, o, a, t) {
  const n = Math.sin(t * 1.9 + a.bibit * 6), s = a.siaga
  p.set(LURUS); p[Y] = -0.012 + n * 0.006 - s * 0.09; p[DX] = 0.05 + n * 0.015 + s * 0.28; p[HX] = -0.02 - s * 0.2; p[HY] = Math.sin(t * 0.7 + a.bibit * 9) * 0.25 * (1 - s)
  p[L1] = 0.08 + s * 0.35; p[R1] = 0.08 + s * 0.35; p[L2] = p[R2] = 0.16 + s * 0.35; p[L4] = p[R4] = 0.3 + s * 0.7
  p[A1] = p[B1] = 0.02 + s * 0.42; p[A2] = p[B2] = 0.09 + s * 0.12; p[A3] = p[B3] = 0.06 + s * 0.72; p[A4] = p[B4] = -0.04 - s * 0.28
}
function lari(p, o, a, v) {
  const r = clamp(v / 7.2, 0, 1), f = a.fase, s = Math.sin(f), c = Math.cos(f), m = a.maju, g = a.samping
  p.set(LURUS)
  const ay = lerp(0.34, 0.98, r), lutut = lerp(0.55, 1.75, r), lg = lerp(0.25, 0.95, r)
  p[Y] = -0.03 - r * 0.055 + Math.abs(s) * r * 0.075; p[MIRING] = (0.03 + r * 0.17) * Math.sign(m || 1) * Math.abs(m) + a.condong; p[GULING] = a.belok
  p[DX] = 0.05 + r * 0.1; p[DY] = s * lerp(0.1, 0.3, r) * m; p[HX] = -r * 0.16 - a.condong * 0.5; p[HY] = -p[DY] * 0.8
  const kaki = (x, y) => [x * ay * m + r * 0.16 * m, 0.1 + r * 0.5 * Math.max(0, -x) * 0.3 + Math.max(0, y) ** 1.25 * lutut + (x > 0.2 ? r * 0.25 * x : 0)]
  const cm = m >= 0 ? Math.cos(f + 0.42) : -Math.cos(f - 0.42), [h1, k1] = kaki(s, cm), [h2, k2] = kaki(-s, -cm)
  p[A1] = h1; p[A3] = k1; p[B1] = h2; p[B3] = k2; p[A4] = -0.12 + Math.max(0, -s) * 0.4 * r; p[B4] = -0.12 + Math.max(0, s) * 0.4 * r
  p[A2] = 0.05 + g * s * 0.42; p[B2] = 0.05 + g * s * 0.42 // langkah menyamping: kedua kaki membuka dan menutup
  p[L1] = -s * lg * m + 0.05; p[R1] = s * lg * m + 0.05; p[L2] = p[R2] = 0.14 + r * 0.1; p[L4] = lerp(0.5, 1.55, r) + s * 0.15; p[R4] = lerp(0.5, 1.55, r) - s * 0.15; p[L3] = p[R3] = 0.22 * r
}
/** pose gerakan khusus menurut mode dan lamanya t */
function aksi(p, o, a, t, v, jam) {
  const k = a.kiri ? 1 : 0, [H, HO, L, AK] = k ? [A1, A2, A3, A4] : [B1, B2, B3, B4], [h, ho, l] = k ? [B1, B2, B3] : [A1, A2, A3], [S1, S2, S4] = k ? [R1, R2, R4] : [L1, L2, L4], [s1, s2, s4] = k ? [L1, L2, L4] : [R1, R2, R4], sg = k ? 1 : -1
  switch (o.mode) {
    case TENDANG: {
      if (a.lempar) { const u = kunci(t, [[0.1, 0], [0.24, 1], [0.5, 0.4]]); p.set(LURUS); p[L1] = p[R1] = lerp(3.2, 1.7, u); p[L2] = p[R2] = 0.1; p[L4] = p[R4] = lerp(1.2, 0.15, u); p[DX] = lerp(-0.25, 0.4, u); p[A1] = 0.25; p[B1] = -0.3; p[B3] = 0.35; p[Y] = -0.04; return }
      const q = a.keras; lari(p, o, a, v * 0.7)
      const w = kunci(t, [[0, 0], [0.05, 1], [0.24, 1], [0.37, 0]])
      const T = [kunci(t, [[0, 0], [0.05, -0.55 - 0.5 * q], [0.12, 0.35 + 0.15 * q], [0.19, 0.8 + 0.65 * q], [0.37, 0.25]]), kunci(t, [[0, 0.3], [0.05, 1.1 + 0.7 * q], [0.125, 0.16], [0.2, 0.08], [0.37, 0.45]])]
      p[H] = lerp(p[H], T[0], w); p[L] = lerp(p[L], T[1], w); p[AK] = lerp(p[AK], 0.55, w); p[HO] = lerp(p[HO], 0.16, w); p[h] = lerp(p[h], 0.1, w); p[l] = lerp(p[l], 0.32, w); p[ho] = lerp(p[ho], 0.1, w)
      p[S1] = lerp(p[S1], 0.6 + 0.3 * q, w); p[S2] = lerp(p[S2], 0.85, w); p[S4] = lerp(p[S4], 0.5, w); p[s1] = lerp(p[s1], -0.7, w); p[s2] = lerp(p[s2], 0.55, w); p[s4] = lerp(p[s4], 0.5, w)
      p[MIRING] = lerp(p[MIRING], -0.1 - 0.12 * q, w); p[DY] = lerp(p[DY], sg * kunci(t, [[0.05, 0.45], [0.2, -0.45]]) * (0.5 + 0.5 * q), w); p[GULING] = lerp(p[GULING], sg * 0.1, w); p[Y] = lerp(p[Y], -0.05, w); return
    }
    case SUNDUL: { const u = Math.sin(clamp(t / 0.55, 0, 1) * PI), q = kunci(t, [[0, -0.5], [0.1, 0.45], [0.4, 0.15]]); p.set(LURUS); p[Y] = u * 0.5 - 0.05; p[DX] = q; p[HX] = q * 0.7; p[L1] = p[R1] = -0.3; p[L2] = p[R2] = 0.95; p[L4] = p[R4] = 0.9; p[A1] = -0.25; p[B1] = 0.35; p[A3] = 0.3 + u * 1.1; p[B3] = 0.3 + u * 0.7; p[A4] = p[B4] = -0.45 * u; return }
    case REBUT: { const u = kunci(t, [[0, 0], [0.1, 1], [0.24, 1], [0.34, 0.5]]); lari(p, o, a, v * 0.5); p[H] = lerp(p[H], 0.95, u); p[L] = lerp(p[L], 0.28, u); p[AK] = lerp(p[AK], -0.1, u); p[h] = lerp(p[h], -0.35, u); p[l] = lerp(p[l], 0.95, u); p[Y] = lerp(p[Y], -0.2, u); p[DX] = lerp(p[DX], 0.35, u); p[S1] = lerp(p[S1], 0.7, u); p[S2] = lerp(p[S2], 0.8, u); p[s1] = lerp(p[s1], -0.6, u); p[s2] = lerp(p[s2], 0.7, u); return }
    case SELUNCUR: { const u = halus(0, 0.14, t) * (1 - halus(0.68, 1.03, t)); diam(p, o, a, jam); p[MIRING] = lerp(0, -1.12, u); p[GULING] = sg * 0.28 * u; p[Y] = lerp(p[Y], -0.72, u); p[DX] = lerp(p[DX], 0.35, u); p[HX] = lerp(0, 0.5, u); p[H] = lerp(p[H], 0.34, u); p[L] = lerp(p[L], 0.06, u); p[AK] = lerp(p[AK], 0.1, u); p[h] = lerp(p[h], 0.62, u); p[l] = lerp(p[l], 1.55, u); p[s1] = lerp(p[s1], -0.9, u); p[s2] = lerp(p[s2], 0.5, u); p[s4] = lerp(p[s4], 0.25, u); p[S1] = lerp(p[S1], 0.5, u); p[S2] = lerp(p[S2], 1.15, u); return }
    case JATUH: { const u = halus(0, 0.26, t) * (1 - halus(0.82, 1.22, t)), b = halus(0.8, 1.0, t) * (1 - halus(1.0, 1.25, t)); diam(p, o, a, jam); p[MIRING] = lerp(0, a.telentang ? -1.5 : 1.48, u); p[Y] = lerp(p[Y], -0.79, u) - b * 0.1; p[GULING] = Math.sin(t * 9) * 0.18 * u; p[L1] = lerp(p[L1], a.telentang ? -0.4 : 2.3, u); p[R1] = lerp(p[R1], a.telentang ? 0.5 : 2.0, u); p[L2] = p[R2] = lerp(0.2, 0.75, u); p[A3] = lerp(p[A3], 0.9, u * (0.5 + 0.5 * Math.sin(t * 7))); p[B3] = lerp(p[B3], 0.35, u); p[A1] = lerp(p[A1], 0.25, u); p[HX] = lerp(p[HX], a.telentang ? 0.35 : -0.5, u); return }
    case SELAM: {
      // badan rebah ke arah lompatan; lengan terjulur ke bola
      const d = a.sisiSelam, u = halus(0, 0.17, t) * (1 - halus(0.72, 1.0, t)), y = Math.max(0, o.nk - 0.75), naik = Math.sin(clamp(t / 0.55, 0, 1) * PI)
      diam(p, o, a, jam); p[GULING] = -d * 1.42 * u; p[Y] = lerp(p[Y], -0.74 + naik * (0.5 + y * 0.42), u); p[L1] = lerp(p[L1], 2.95, u); p[R1] = lerp(p[R1], 2.95, u); p[L2] = lerp(p[L2], 0.05, u); p[R2] = lerp(p[R2], 0.05, u); p[L4] = p[R4] = lerp(0.8, 0.12, u); p[DZ] = -d * 0.18 * u; const [q1, q2, q3, q4] = d > 0 ? [A1, A3, B1, B3] : [B1, B3, A1, A3]; p[q1] = lerp(p[q1], -0.1, u); p[q2] = lerp(p[q2], 0.3, u); p[q3] = lerp(p[q3], 0.55, u); p[q4] = lerp(p[q4], 1.0, u); return
    }
    case TANGKAP: { const y = clamp((o.nk - 0.2) / 2, 0, 1), u = halus(0, 0.12, t) * (1 - halus(0.36, 0.5, t)); diam(p, o, a, jam); p[Y] = lerp(p[Y], lerp(-0.34, 0.12, y), u); p[DX] = lerp(p[DX], lerp(0.95, -0.05, y), u); p[L1] = p[R1] = lerp(p[L1], lerp(1.0, 2.75, y), u); p[L2] = p[R2] = 0.06; p[L4] = p[R4] = lerp(0.6, 0.3, u); p[A1] = p[B1] = lerp(p[A1], lerp(1.0, 0.1, y), u); p[A3] = p[B3] = lerp(p[A3], lerp(1.5, 0.2, y), u); return }
    case PEGANG: { const u = t < 0 ? 1 - halus(-0.55, -0.05, t) : 0; v > 0.6 ? lari(p, o, a, v) : diam(p, o, a, jam); if (u > 0) { p[GULING] = -a.sisiSelam * 1.3 * u; p[Y] = lerp(p[Y], -0.72, u); p[A1] = lerp(p[A1], 0.9, u); p[A3] = lerp(p[A3], 1.4, u); p[B1] = lerp(p[B1], 0.7, u); p[B3] = lerp(p[B3], 1.2, u) } p[L1] = p[R1] = 0.72 + u * 0.5; p[L2] = p[R2] = -0.12; p[L3] = p[R3] = 0.62; p[L4] = p[R4] = 1.15; p[DX] += 0.08; return }
    case LEMPAR: { const n = Math.sin(jam * 2.2) * 0.05; p.set(LURUS); p[L1] = p[R1] = 3.15 + n; p[L2] = p[R2] = 0.08; p[L4] = p[R4] = 0.95; p[DX] = -0.16 + n; p[A1] = 0.22; p[B1] = -0.28; p[B3] = 0.3; p[Y] = -0.03; return }
    case RAYA: {
      v > 0.7 ? lari(p, o, a, v) : diam(p, o, a, jam); const g = a.raya, e = Math.sin(jam * 9 + a.bibit * 5)
      if (g === 0) { p[L1] = p[R1] = 2.9 + e * 0.2; p[L2] = p[R2] = 0.35; p[L4] = p[R4] = 0.25; p[HX] = -0.25 }
      else if (g === 1) { p[L1] = p[R1] = 0.1; p[L2] = 1.5 + Math.sin(jam * 4) * 0.2; p[R2] = 1.5 - Math.sin(jam * 4) * 0.2; p[L4] = p[R4] = 0.1; p[GULING] += Math.sin(jam * 4) * 0.16; p[DX] += 0.2 } // sayap pesawat
      else if (g === 2) { const l = Math.abs(Math.sin(jam * 5.5 + a.bibit)); p[Y] += l * 0.34; p[R1] = 2.7 - l * 0.6; p[R4] = 0.7; p[L1] = 0.4; p[L4] = 1.5; p[A3] += l * 0.7; p[B3] += l * 0.7 }
      else { p[L1] = 1.5 + e * 0.5; p[R1] = 1.5 - e * 0.5; p[L2] = p[R2] = 0.5; p[L4] = p[R4] = 1.5; p[DZ] = e * 0.18; p[GULING] -= e * 0.07; p[Y] -= 0.06 } // joget
      return
    }
    case OLENG: { const u = 1 - halus(0.25, 0.5, t), e = Math.sin(t * 20); lari(p, o, a, Math.max(v, 1.5)); p[MIRING] += 0.42 * u; p[GULING] += e * 0.16 * u; p[L1] = lerp(p[L1], 1.0 + e * 0.5, u); p[R1] = lerp(p[R1], -0.6 - e * 0.5, u); p[L2] = lerp(p[L2], 1.1, u); p[R2] = lerp(p[R2], 1.1, u); p[Y] -= 0.09 * u; return }
  }
}

// ---------- matriks tulang ----------
const D = Array.from({ length: TULANG }, () => new Float32Array(12)), T = new Float32Array(12)
/** putaran lokal Y * X * Z di sendi, digabung ke induknya: m = induk * geser(sendi) * putar */
function sambung(m, ind, jx, jy, jz, rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz)
  const a = cy * cz + sy * sx * sz, b = -cy * sz + sy * sx * cz, c = sy * cx, d = cx * sz, e = cx * cz, f = -sx, g = -sy * cz + cy * sx * sz, h = sy * sz + cy * sx * cz, i = cy * cx
  if (!ind) { m[0] = a; m[1] = b; m[2] = c; m[3] = jx; m[4] = d; m[5] = e; m[6] = f; m[7] = jy; m[8] = g; m[9] = h; m[10] = i; m[11] = jz; return }
  for (let r = 0; r < 12; r += 4) { const p = ind[r], q = ind[r + 1], s = ind[r + 2]; m[r] = p * a + q * d + s * g; m[r + 1] = p * b + q * e + s * h; m[r + 2] = p * c + q * f + s * i; m[r + 3] = p * jx + q * jy + s * jz + ind[r + 3] }
}
/** isi baris tekstur dengan 13 matriks 3x4 untuk pemain di (x, z) yang menghadap h */
function rangka(data, o0, p, x, z, h, sk) {
  // sudut dunia h: arah (cos h, sin h) di (x, z); model menghadap +z
  const ry = PI / 2 - h
  sambung(T, null, x, 0, z, 0, ry + p[PUTAR], 0); if (sk !== 1) for (let i = 0; i < 12; i++) if (i % 4 < 3) T[i] *= sk
  const s = SENDI, di = (k, rx, r2, rz, dy = 0) => { const i = INDUK[k], a = s[k], b = i < 0 ? [0, 0, 0] : s[i]; sambung(D[k], i < 0 ? T : D[i], a[0] - b[0], a[1] - b[1] + dy, a[2] - b[2], rx, r2, rz) }
  di(0, p[MIRING], 0, p[GULING], p[Y]); di(1, p[DX], p[DY], p[DZ]); di(2, p[HX], p[HY], 0)
  di(3, -p[L1], -p[L3], p[L2]); di(4, -p[L4], 0, 0); di(5, -p[R1], p[R3], -p[R2]); di(6, -p[R4], 0, 0)
  di(7, -p[A1], 0, p[A2]); di(8, p[A3], 0, 0); di(9, p[A4], 0, 0); di(10, -p[B1], 0, -p[B2]); di(11, p[B3], 0, 0); di(12, p[B4], 0, 0)
  // dikurangi letak sendi supaya langsung bisa dikalikan dengan titik badan
  for (let k = 0; k < TULANG; k++) { const m = D[k], j = s[k], q = o0 + k * 12; for (let r = 0; r < 12; r += 4) { data[q + r] = m[r]; data[q + r + 1] = m[r + 1]; data[q + r + 2] = m[r + 2]; data[q + r + 3] = m[r + 3] - (m[r] * j[0] + m[r + 1] * j[1] + m[r + 2] * j[2]) } }
}

// ---------- kumpulan pemain ----------
const KULIT = ['#efc197', '#ebba8e', '#dfa878', '#d19768', '#bd8254', '#a06a42'], RAMBUT = ['#17120f', '#241812', '#17120f', '#3a2414', '#17120f', '#5a3a1c', '#c9a24a']
const KEPALA_V = `uniform highp sampler2D tulangT; uniform highp sampler2D warnaT; attribute vec3 tulang; attribute float zona; attribute float ke;
  mat4 ambil(float b) { int y = int(ke), x = int(b) * 3; vec4 a = texelFetch(tulangT, ivec2(x, y), 0), c = texelFetch(tulangT, ivec2(x + 1, y), 0), d = texelFetch(tulangT, ivec2(x + 2, y), 0); return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
  vec4 berdiri(vec3 p) { vec4 q = vec4(p, 1.0); return mix(ambil(tulang.x) * q, ambil(tulang.y) * q, tulang.z); }`
function atlasNomor() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 104px "Arial Black", "Arial", sans-serif'
  for (let i = 1; i < 12; i++) { x.save(); x.translate(i * 85.33 + 42.6, 68); x.scale(i > 9 ? 0.5 : 0.8, 1); x.fillText(String(i), 0, 0); x.restore() }
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t
}

export class Pemain {
  /** lampu: { arah, matahari, langit, tanah, tepi } berupa uniform yang dibagi dengan mesin */
  constructor(maks, lampu) {
    this.maks = maks; this.data = new Float32Array(TEKS * 4 * maks); this.warna = new Float32Array(16 * 4 * maks)
    const tek = (d, w) => { const t = new THREE.DataTexture(d, w, maks, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }
    this.tTulang = tek(this.data, TEKS); this.tWarna = tek(this.warna, 16)
    const b = rakitBadan(), g = (this.geo = new THREE.InstancedBufferGeometry()); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setAttribute('ke', new THREE.InstancedBufferAttribute(Float32Array.from({ length: maks }, (_, i) => i), 1)); g.instanceCount = 0
    this.segitiga = b.attributes.position.count / 3
    const u = { tulangT: { value: this.tTulang }, warnaT: { value: this.tWarna }, nomorT: { value: atlasNomor() }, ...lampu }
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: `${KEPALA_V} varying vec3 wp; flat varying int bag; varying vec3 rp; flat varying vec4 info; flat varying vec3 warnaA; flat varying vec3 warnaB;
      void main() { int z = int(zona), gy = z / 16; bag = z - gy * 16; info = texelFetch(warnaT, ivec2(12, int(ke)), 0); rp = position; vec3 p = position;
        if (gy > 0 && gy != int(info.z)) p = vec3(0.0, 1.6, 0.0);
        warnaA = texelFetch(warnaT, ivec2(bag, int(ke)), 0).rgb; warnaB = texelFetch(warnaT, ivec2(2, int(ke)), 0).rgb; vec4 w = berdiri(p); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `
      uniform vec3 arah, matahari, langit, tanah, tepi; uniform sampler2D nomorT; varying vec3 wp; flat varying int bag; varying vec3 rp; flat varying vec4 info; flat varying vec3 warnaA; flat varying vec3 warnaB;
      void main() { vec3 n = normalize(cross(dFdx(wp), dFdy(wp))); vec3 w = warnaA;
        if (bag == 1) { int pola = int(info.x); float k = 0.0;
          if (pola == 1) k = step(0.5, fract(rp.x * 7.5 + 0.25)); else if (pola == 2) k = step(0.5, fract(rp.y * 6.2)); else if (pola == 3) k = step(abs(rp.x * 0.9 + (rp.y - 1.22)), 0.055); else if (pola == 4) k = step(0.0, rp.x); else if (pola == 5) k = mod(floor(rp.x * 9.0 + 0.5) + floor(rp.y * 9.0), 2.0); else if (pola == 6) k = step(abs(rp.y - 1.25), 0.035);
          w = mix(w, warnaB, k);
          if (rp.z < -0.03 && info.y > 0.5) { vec2 q = vec2((-rp.x + 0.105) / 0.21, (rp.y - 1.1) / 0.24); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { float a = texture2D(nomorT, vec2((info.y + q.x) / 12.0, q.y)).r; vec3 dasar = pola == 0 || pola == 7 || pola == 3 ? warnaA : mix(warnaA, warnaB, 0.5); vec3 tinta = dot(dasar, vec3(0.3, 0.6, 0.1)) > 0.32 ? vec3(0.02, 0.02, 0.03) : vec3(1.0); w = mix(w, tinta, smoothstep(0.35, 0.6, a)); } } }
        vec3 c = w * (mix(tanah, langit, n.y * 0.5 + 0.5) * 1.12 + matahari * (max(0.0, dot(n, arah)) * 0.92 + 0.1));
        float r = 1.0 - max(0.0, dot(n, normalize(cameraPosition - wp))); c += (tepi * 0.35 + w * 0.3) * r * r * r;
        gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` })
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false
    this.a = Array.from({ length: maks }, (_, i) => ({ i, mode: -1, kini: new Float32Array(N), lebur: new Float32Array(N), fase: (i * 1.7) % 6, siaga: 0, condong: 0, belok: 0, maju: 1, samping: 0, hl: 0, vl: [0, 0], bibit: (i * 0.618) % 1, raya: i % 4, sisiSelam: 1, baru: true, injak: 0 }))
  }
  /** bayangan: badan yang sama dipipihkan ke tanah menurut arah lampu. Stensil mencegah bagian yang bertumpuk menjadi lebih gelap */
  bayangan(arah, warna = '#06110a', pekat = 0.42, acuan = 1) {
    const m = new THREE.ShaderMaterial({ uniforms: { tulangT: this.mesh.material.uniforms.tulangT, warnaT: this.mesh.material.uniforms.warnaT, arah: { value: arah }, w: { value: new THREE.Color(warna) }, a: { value: pekat } }, transparent: true, depthWrite: false, stencilWrite: true, stencilRef: acuan, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `${KEPALA_V} uniform vec3 arah; void main() { int z = int(zona), gy = z / 16; vec3 p = position; if (gy > 0 && gy != int(texelFetch(warnaT, ivec2(12, int(ke)), 0).z)) p = vec3(0.0, 1.6, 0.0); vec4 q = berdiri(p); q.xz -= arah.xz / max(arah.y, 0.25) * max(q.y, 0.0); q.y = 0.02; gl_Position = projectionMatrix * viewMatrix * q; }`, fragmentShader: 'uniform vec3 w; uniform float a; void main() { gl_FragColor = vec4(w, a); }' })
    const s = new THREE.Mesh(this.geo, m); s.frustumCulled = false; s.renderOrder = 1; return s
  }
  /** seragam pemain i: { baju, dua, pola, celana, kaus }, nomor, kiper, bibit */
  dandan(i, k, nomor, kiper, bibit) {
    const C = new THREE.Color(), di = (z, w) => { C.set(w).toArray(this.warna, (i * 16 + z) * 4) }, r = (n) => { const s = Math.sin(bibit * 91.7 + n * 47.3) * 9631.7; return s - Math.floor(s) }
    const kulit = KULIT[Math.floor(r(1) ** 1.2 * KULIT.length)], rambut = RAMBUT[Math.floor(r(2) * RAMBUT.length)], gk = ['#2ee6a6', '#ffb02e', '#b18cff', '#ff6b6b'][Math.floor(r(7) * 4)], sepatu = ['#f4f4f4', '#ff4b2b', '#22c1ff', '#1b1b1b', '#c8ff2e', '#ffd12e'][Math.floor(r(3) * 6)]
    di(0, kulit); di(1, kiper ? gk : k.baju); di(2, kiper ? '#1b2130' : k.pola === 7 ? k.dua : k.pola === 4 || k.pola === 0 ? k.baju : k.pola === 3 || k.pola === 6 ? k.baju : k.dua); di(3, kiper ? '#1b2130' : k.celana); di(4, kiper ? gk : k.kaus); di(5, sepatu); di(6, rambut); di(7, '#120c0a'); di(8, kiper ? '#ffffff' : k.dua); di(9, kiper ? gk : kulit); di(10, kiper ? '#f5f5f5' : kulit); di(11, k.dua)
    if (!kiper && k.pola === 4) C.set(k.dua).toArray(this.warna, (i * 16 + 2) * 4)
    const o = (i * 16 + 12) * 4; this.warna[o] = kiper ? 0 : k.pola; this.warna[o + 1] = nomor; this.warna[o + 2] = Math.floor(r(4) * 7); this.warna[o + 3] = 1
    Object.assign(this.a[i], { bibit: r(5), raya: Math.floor(r(6) * 4), skala: 0.97 + r(8) * 0.07, baru: true }); this.tWarna.needsUpdate = true
  }
  /** keterangan dari kejadian simulasi: tendangan keras atau pelan, lemparan ke dalam, jatuh telentang */
  tanda(i, k) { Object.assign(this.a[i], k) }
  /** hitung pose semua pemain. s = { o: [{px, pz, vx, vz, h, mode, t, niat, nk, na}], bola }, langkah(i, kuat) dipanggil saat kaki menjejak */
  perbarui(s, dt, jam, langkah) {
    const n = Math.min(s.o.length, this.maks); this.geo.instanceCount = n
    for (let i = 0; i < n; i++) {
      const o = s.o[i], a = this.a[i], v = Math.hypot(o.vx, o.vz)
      if (o.mode === ABSEN) { this.data.fill(0, i * TEKS * 4, (i + 1) * TEKS * 4); a.baru = true; continue }
      // laju menurut arah badan; berjalan mundur dan menyamping punya langkah sendiri
      const c = Math.cos(o.h), d = Math.sin(o.h), vm = o.vx * c + o.vz * d, vs = -o.vx * d + o.vz * c, ikut = 1 - Math.exp(-14 * dt)
      a.maju += ((v > 0.4 ? clamp(vm / v * 1.15, -1, 1) : 1) - a.maju) * ikut; a.samping += ((v > 0.4 ? vs / v : 0) - a.samping) * ikut
      if (dt > 0) { const ax = (o.vx - a.vl[0]) / dt, az = (o.vz - a.vl[1]) / dt, l = 1 - Math.exp(-7 * dt); a.condong += (clamp((ax * c + az * d) * 0.022, -0.24, 0.2) - a.condong) * l; a.belok += (clamp((-ax * d + az * c) * 0.02, -0.3, 0.3) - a.belok) * l }
      a.vl[0] = o.vx; a.vl[1] = o.vz
      const dulu = a.fase, tapak = 0.95 + 0.33 * v; a.fase += (v * dt / tapak) * 2 * PI * (a.maju < -0.3 ? 1.15 : 1)
      if (v > 1.2 && o.mode !== SELUNCUR && Math.floor(dulu / PI) !== Math.floor(a.fase / PI)) langkah?.(i, clamp(v / 7, 0.2, 1))
      const dekat = Math.hypot(s.bola.px - o.px, s.bola.pz - o.pz), kiper = i % (s.o.length / 2) === 0
      a.siaga += ((kiper ? (dekat < 22 ? 1 : 0.35) : dekat < 7 && s.pem !== i ? 0.75 : 0.12) * (v < 1.2 ? 1 : 0.4) - a.siaga) * (1 - Math.exp(-5 * dt))
      if (o.mode !== a.mode) {
        if (o.mode === TENDANG) { if (o.niat) a.keras = o.niat === 2 ? 0.55 + o.nk * 0.45 : o.niat === 3 || o.niat === 5 ? 0.6 : 0.12 + o.nk * 0.3; a.kiri = ((o.px - s.bola.px) * d - (o.pz - s.bola.pz) * c) < 0; if (a.mode === LEMPAR) a.lempar = true; else if (a.mode === PEGANG) a.lempar = a.keras < 0.5; else a.lempar = false }
        if (o.mode === SELAM) a.sisiSelam = -Math.sign(d * 0 + c * o.na || 1) // sisi lompatan di mata kiper
        if (o.mode === JATUH) a.telentang = a.bibit > 0.6
      }
      const t = o.t, gerak = o.mode === NORMAL
      if (gerak) { const u = halus(0.35, 1.1, v); if (u < 1) { diam(pose, o, a, jam); if (u > 0) { for (let k = 0; k < N; k++) T2[k] = pose[k]; lari(pose, o, a, v); for (let k = 0; k < N; k++) pose[k] = T2[k] + (pose[k] - T2[k]) * u } } else lari(pose, o, a, v) } else aksi(pose, o, a, t, v, jam)
      // kepala melirik bola
      if (gerak) { let q = Math.atan2(s.bola.pz - o.pz, s.bola.px - o.px) - o.h; q = ((q + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; pose[HY] = clamp(-q, -1.05, 1.05) * 0.75 - pose[DY] * 0.5; if (dekat < 3) pose[HX] += 0.32 * (1 - dekat / 3) }
      // mode berganti: selisih dari pose yang tampil dilebur habis dalam sekitar seperempat detik
      if (o.mode !== a.mode || a.baru) { if (a.baru) a.lebur.fill(0); else for (let k = 0; k < N; k++) a.lebur[k] = a.kini[k] - pose[k]; a.mode = o.mode; a.baru = false }
      const e = Math.exp(-(o.mode === TENDANG || o.mode === SELAM ? 24 : 13) * dt)
      for (let k = 0; k < N; k++) { a.lebur[k] *= e; a.kini[k] = pose[k] + a.lebur[k] }
      rangka(this.data, i * TEKS * 4, a.kini, o.px, o.pz, o.h, a.skala ?? 1)
    }
    this.tTulang.needsUpdate = true
  }
  buang() { this.geo.dispose(); this.mesh.material.dispose(); this.tTulang.dispose(); this.tWarna.dispose() }
}
const T2 = new Float32Array(N)
