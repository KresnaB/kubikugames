// 144 ikan Mancing Mania. Tiap ikan = satu keluarga bentuk + warna + pilihan; semuanya dirakit dari bentuk bersisi lewat kode (tanpa berkas model).
// Ukuran asli: panjang sekitar 2 (z -1 sampai 1), menghadap +z, punggung ke +y. Urutannya sama dengan mancing.json (nomor lokasi x 18 + urutan).
import * as THREE from 'three'
import { Rakit, cincin, ico, kerucut, kusut, lempeng, tabung } from './serudukRupa.js'

const PI = Math.PI, TINTA = '#151022', PUTIH = '#fffdf3'
const dua = (f) => [...f(-1), ...f(1)], bola = (r, d = 1) => ico(r, d)
const gelap = (w, k = 0.7) => '#' + new THREE.Color(w).multiplyScalar(k).getHexString(), terang = (w, k = 0.3) => '#' + new THREE.Color(w).lerp(new THREE.Color('#fff'), k).getHexString()
const acakTetap = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }

/**
 * badan dari irisan lonjong: profil [[z, setengah tinggi, setengah lebar, geser y], ...] dari kepala ke ekor.
 * w: { a: punggung, s: sisi, p: perut, c: corak, pola }. pola: belang (melintang), garis (memanjang), totol, petak (orca/koi)
 */
function badan(profil, w, n = 10) {
  const kel = {}, titik = (i, j) => { const [z, t, l, y = 0, x = 0] = profil[i], a = (j / n) * 2 * PI + PI / n; return [x + Math.sin(a) * l, Math.cos(a) * t + y, z] }
  for (let i = 0; i < profil.length - 1; i++) for (let j = 0; j < n; j++) {
    const c = Math.cos(((j + 0.5) / n) * 2 * PI + PI / n), b = c > 0.45 ? 'a' : c < -0.5 ? 'p' : 's', A = titik(i, j), B = titik(i, j + 1), C = titik(i + 1, j), D = titik(i + 1, j + 1)
    const corak = { belang: b !== 'p' && i % 2 === 1, garis: b === 's' && c > -0.1 && c < 0.45, totol: b !== 'p' && acakTetap(i, j) > 0.66, petak: acakTetap(i * 0.6 + 3, Math.floor(j / 2)) > 0.55 && b !== 'p', alur: b === 'p' && i < 4 && j % 2 === 0 }[w.pola]
    const k = corak && i > 0 ? 'c' : b; (kel[k] ??= []).push(...A, ...C, ...B, ...B, ...C, ...D)
  }
  return Object.entries(kel).map(([k, v]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); return [g, w[k] ?? w.s] })
}
/** sirip tegak (bidang z-y) dari titik [z, y] */
const sirip = (q, w, p = [0, 0, 0], tebal = 0.035, r = [0, 0, 0]) => [lempeng(q, tebal), w, p, [r[0], -PI / 2 + r[1], r[2]]]
/** sirip mendatar (bidang x-z) dari titik [x, z], untuk sisi s */
const dayung = (s, q, w, p, miring = 0.35, tebal = 0.04) => [lempeng(q.map(([x, z]) => [x * s, z]), tebal), w, p, [PI / 2, -s * miring, 0]]
const mata = (x, y, z, r = 0.06, w = PUTIH) => dua((s) => [[bola(r, 1), w, [s * x, y, z], [0, s * 0.2, 0], [0.55, 1, 1]], [bola(r * 0.62, 1), TINTA, [s * (x + r * 0.34), y, z + r * 0.22], [0, 0, 0], [0.5, 1, 1]]])
const gigi = (n, x, y, z, h = 0.07, dalam = 0.5) => Array.from({ length: n }, (_, i) => { const a = -PI * 0.42 + (i / (n - 1)) * PI * 0.84; return [kerucut(h * 0.38, h, 4), PUTIH, [Math.sin(a) * x, y, z - (1 - Math.cos(a)) * dalam], [PI, 0, 0]] })
const EKOR = {
  garpu: [[0.1, 0], [-0.18, 0.1], [-0.42, 0.36], [-0.3, 0], [-0.42, -0.36], [-0.18, -0.1]], kipas: [[0.1, 0.03], [-0.2, 0.26], [-0.4, 0.24], [-0.46, 0], [-0.4, -0.24], [-0.2, -0.26], [0.1, -0.03]],
  sabit: [[0.1, 0.03], [-0.1, 0.14], [-0.36, 0.5], [-0.2, 0.08], [-0.2, -0.08], [-0.36, -0.5], [-0.1, -0.14], [0.1, -0.03]], hiu: [[0.14, 0.03], [-0.05, 0.16], [-0.46, 0.6], [-0.2, 0.1], [-0.24, -0.28], [-0.02, -0.08]],
  juntai: [[0.1, 0.04], [-0.2, 0.32], [-0.62, 0.5], [-0.5, 0.18], [-0.74, 0], [-0.5, -0.2], [-0.62, -0.52], [-0.2, -0.3], [0.1, -0.04]], lancip: [[0.12, 0.05], [-0.2, 0.1], [-0.5, 0], [-0.2, -0.1], [0.12, -0.05]],
}
const bentuk = (t, l, kep = 1) => [[1, 0.015, 0.015], [0.9, t * 0.34 * kep, l * 0.42 * kep], [0.72, t * 0.68 * kep, l * 0.8 * kep], [0.46, t * 0.94, l], [0.16, t, l * 0.98], [-0.16, t * 0.86, l * 0.84], [-0.44, t * 0.56, l * 0.55], [-0.66, t * 0.27, l * 0.28], [-0.76, t * 0.2, l * 0.16]]

// ---------- keluarga bentuk ----------
const K = {
  /** ikan pada umumnya. t: tinggi, l: lebar, ekor, punggung: 'rata' | 'layar' | 'duri', kumis, moncong */
  ikan(w, { t = 0.3, l = 0.17, ekor = 'garpu', ek = 1, kep = 1, punggung = 'rata', mt = 0.055, kumis = 0, sayap = 0, bibir = 0 } = {}) {
    const P = { rata: [[0.34, -0.06], [0.16, 0.2], [-0.12, 0.15], [-0.42, 0.02], [-0.42, -0.1]], layar: [[0.5, -0.1], [0.42, 0.3], [0.1, 0.44], [-0.3, 0.26], [-0.46, -0.1]], duri: [[0.44, -0.08], [0.38, 0.18], [0.26, 0.08], [0.2, 0.24], [0.06, 0.1], [0, 0.24], [-0.14, 0.1], [-0.2, 0.2], [-0.46, 0], [-0.46, -0.1]] }[punggung]
    return [...badan(bentuk(t, l, kep), w), sirip(EKOR[ekor].map(([z, y]) => [z * ek, y * ek * (0.7 + t)]), w.f, [0, 0, -0.74]), sirip(P.map(([z, y]) => [z, y * (0.5 + t * 1.3)]), w.f, [0, t * 0.9, 0]),
      sirip([[-0.1, 0.05], [-0.22, -0.16], [-0.46, -0.1], [-0.42, 0.06]], w.f, [0, -t * 0.72, 0]), ...dua((s) => [sayap ? dayung(s, [[0, 0.1], [0.5, 0.05], [0.95, -0.35], [0.6, -0.4], [0, -0.14]], terang(w.f, 0.3), [s * l * 0.8, 0.04, 0.3], -0.15, 0.025) : dayung(s, [[0, 0.07], [0.2, 0], [0.26, -0.2], [0.05, -0.12]], w.f, [s * l * 0.86, -t * 0.22, 0.42], 0.7)]),
      ...mata(l * 0.68 * kep, t * 0.24, 0.74, mt), ...(kumis ? dua((s) => [[kerucut(0.014, kumis, 4), w.f, [s * (0.05 + l * 0.3), -t * 0.3, 0.86], [1.9, 0, -s * 0.7]]]) : []), ...(bibir ? [[cincin(0.05 + l * 0.12, 0.022, 4, 7), terang(w.p, 0.1), [0, -0.01, 0.97], [0, 0, 0]]] : [])]
  },
  lele(w, { besar = 1, t = 0.2 } = {}) {
    return [...badan([[0.98, 0.03, 0.1], [0.9, 0.11, 0.24 * besar], [0.7, 0.17, 0.3 * besar], [0.44, t, 0.25 * besar], [0.1, t, 0.17], [-0.3, t * 0.85, 0.11], [-0.62, t * 0.6, 0.06], [-0.8, t * 0.42, 0.035]], w), sirip(EKOR.kipas.map(([z, y]) => [z * 0.8, y * 0.85]), w.f, [0, 0, -0.78]),
      sirip([[0.3, 0], [0.22, 0.2], [0.02, 0.16], [0, 0]], w.f, [0, t * 0.8, 0]), sirip([[0.1, 0], [0, -0.14], [-0.6, -0.1], [-0.72, 0.03]], w.f, [0, -t * 0.72, 0]), ...dua((s) => [dayung(s, [[0, 0.08], [0.24, 0], [0.24, -0.14], [0.02, -0.1]], w.f, [s * 0.2 * besar, -0.06, 0.5], 0.3),
        [kerucut(0.018, 0.62, 4), w.f, [s * 0.34 * besar, 0.03, 0.92], [0.5, 0, -s * 1.15]], [kerucut(0.014, 0.4, 4), w.f, [s * 0.17, -0.12, 0.96], [0.9, 0, -s * 2.2]]]), ...mata(0.2 * besar, 0.11, 0.74, 0.04, w.m)]
  },
  belut(w, { t = 0.09, pita = 1, kepala = 1, mulut = 0, jambul = 0 } = {}) {
    const n = 17, lk = (u) => Math.sin(u * 8.5) * 0.17 * Math.min(1, u * 2.2), p = Array.from({ length: n }, (_, i) => { const u = i / (n - 1), r = t * (u < 0.1 ? 0.4 + u * 6 * kepala : u < 0.16 ? (1 + kepala) / 2 : 1) * (1 - Math.max(0, u - 0.45) * 1.55); return [1.1 - u * 2.35, Math.max(0.014, r), Math.max(0.012, r * 0.85), 0, lk(u)] })
    return [...badan(p, w, 8), ...(pita ? p.slice(3, -1).map(([z, r, , , x], i) => { const q = p[i + 4]; return sirip([[0, -0.02], [0, 0.085 * pita], [q[0] - z, (i > n - 7 ? 0.05 : 0.085) * pita], [q[0] - z, -0.02]], w.f, [x, r * 0.8, z], 0.03, [0, Math.atan2(x - q[4], z - q[0]), 0]) }) : []), ...dua((s) => [dayung(s, [[0, 0.05], [0.15, 0], [0.14, -0.11], [0, -0.06]], w.f, [s * t * 0.7, -0.02, 0.74], 0.5)]), ...mata(t * 0.66 * kepala, t * 0.42, 0.93, t * 0.34, w.m),
      ...(mulut ? [[bola(t * 1.5, 1), w.a, [0, -t * 0.4, 0.98], [0, 0, 0], [0.9, 0.9, 1.3]], [bola(t * 1.25, 1), '#7a1c2c', [0, -t * 0.4, 1.1], [0, 0, 0], [0.8, 0.7, 0.9]], ...gigi(6, t, 0.02, 1.2, 0.09, 0.16)] : []), ...(jambul ? Array.from({ length: 5 }, (_, i) => [kerucut(0.02, 0.36 - i * 0.03, 4), w.f, [0, t + 0.13, 0.92 - i * 0.08], [-0.5 - i * 0.14, 0, 0]]) : [])]
  },
  hiu(w, { martil = 0, landas = 0, spiral = 0, goblin = 0, mulut = 1, t = 0.25, totolan = 0 } = {}) {
    return [...badan([[1, 0.02, 0.03, 0.02], [0.86, t * 0.45, 0.13], [0.62, t * 0.85, 0.2], [0.3, t, 0.23], [0, t * 0.96, 0.21], [-0.34, t * 0.62, 0.13], [-0.64, t * 0.28, 0.06], [-0.78, t * 0.2, 0.04]], w), sirip(EKOR.hiu, w.a, [0, 0.02, -0.76], 0.05),
      landas ? [tabung(0.24, 0.07, 0.3, 7), w.f, [0, t + 0.1, 0.14], [0, 0, 0], [0.8, 1, 1.3]] : sirip([[0.22, -0.06], [0, 0.34], [-0.1, 0.3], [-0.06, 0.08], [-0.14, -0.06]], w.a, [0, t * 0.92, 0.06], 0.05), sirip([[0.05, 0], [-0.05, 0.1], [-0.12, 0]], w.a, [0, t * 0.48, -0.46], 0.04),
      ...dua((s) => [dayung(s, [[0, 0.14], [0.3, 0], [0.56, -0.28], [0.3, -0.2], [0, -0.1]], w.a, [s * 0.16, -t * 0.4, 0.3], 0.35, 0.05), ...[0, 1, 2].map((i) => [lempeng([[0, 0], [0.02, 0.12], [-0.02, 0.12]], 0.01), gelap(w.a, 0.5), [s * 0.215, -0.05, 0.56 - i * 0.07], [0, s * PI / 2, 0]])]),
      ...(martil ? [[lempeng([[-0.44, 0.08], [-0.4, -0.09], [0, -0.06], [0.4, -0.09], [0.44, 0.08], [0, 0.14]], 0.09), w.a, [0, 0.03, 0.88], [PI / 2, 0, 0]], ...mata(0.43, 0.03, 0.9, 0.045)] : mata(0.135, t * 0.24, 0.76, 0.04, w.m ?? PUTIH)),
      ...(goblin ? [[kerucut(0.09, 0.5, 5), w.a, [0, 0.1, 1.08], [PI / 2 - 0.08, 0, 0], [1, 1, 0.5]]] : []), ...(spiral ? [[cincin(0.15, 0.05, 5, 11), '#e8d4b0', [0, -0.16, 0.86], [0, PI / 2, 0]], ...Array.from({ length: 9 }, (_, i) => [kerucut(0.035, 0.09, 4), PUTIH, [0, -0.16 + Math.sin(i * 0.7) * 0.22, 0.86 + Math.cos(i * 0.7) * 0.22], [PI / 2 - i * 0.7, 0, 0]])] : mulut ? [[bola(0.13 * mulut, 1), '#8a1c30', [0, -t * 0.34, 0.78], [0.25, 0, 0], [1, 0.5, 1]], ...gigi(7, 0.11 * mulut, -t * 0.24, 0.88 + (mulut - 1) * 0.06, 0.07 * mulut, 0.16)] : []),
      ...(totolan ? Array.from({ length: 26 }, (_, i) => { const z = 0.66 - (i % 9) * 0.15, a = ((i * 2.4) % 2) - 1, q = Math.max(0.2, 1 - Math.abs(z - 0.25) * 0.9); return [bola(0.028, 0), '#eaf6ff', [Math.sin(a) * 0.225 * q, Math.cos(a) * t * q, z]] }) : [])]
  },
  todak(w, { layar = 0, t = 0.2, bilah = 0.62 } = {}) {
    return [...badan([[0.78, 0.03, 0.03], [0.66, t * 0.55, 0.08], [0.42, t, 0.13], [0.1, t * 0.95, 0.13], [-0.3, t * 0.66, 0.09], [-0.64, t * 0.26, 0.04], [-0.78, t * 0.16, 0.03]], w), [kerucut(0.035, bilah, 5), gelap(w.a, 0.8), [0, 0.02, 0.76 + bilah / 2], [PI / 2, 0, 0]], sirip(EKOR.sabit, w.f, [0, 0, -0.76]),
      sirip(layar ? [[0.5, -0.05], [0.46, 0.36], [0.26, 0.58], [-0.02, 0.56], [-0.3, 0.36], [-0.44, 0]] : [[0.46, -0.05], [0.36, 0.3], [0.2, 0.1], [-0.3, 0.04], [-0.4, -0.04]], w.f, [0, t * 0.8, 0]), ...dua((s) => [dayung(s, [[0, 0.06], [0.28, -0.06], [0.42, -0.26], [0.03, -0.1]], w.f, [s * 0.1, -t * 0.4, 0.36], 0.6)]), sirip([[0, 0], [-0.08, -0.16], [-0.2, 0]], w.f, [0, -t * 0.5, -0.24]), ...mata(0.085, 0.04, 0.6, 0.045)]
  },
  pari(w, { ekor = 0.9, tanduk = 0, listrik = 0 } = {}) {
    const atas = [[0.1, 0.72], [0.45, 0.42], [1, -0.02], [0.52, -0.3], [0.16, -0.56], [0, -0.6]], kel = { a: [], p: [] }
    for (const s of [-1, 1]) for (let i = 0; i < atas.length - 1; i++) for (const [k, y] of [['a', 0.13], ['p', -0.06]]) { const A = [0, y, 0.1], B = [atas[i][0] * s, 0, atas[i][1]], C = [atas[i + 1][0] * s, 0, atas[i + 1][1]]; (s > 0) === (k === 'a') ? kel[k].push(...A, ...B, ...C) : kel[k].push(...A, ...C, ...B) }
    for (const [k, y] of [['a', 0.13], ['p', -0.06]]) k === 'a' ? kel[k].push(0, y, 0.1, -0.1, 0, 0.72, 0.1, 0, 0.72) : kel[k].push(0, y, 0.1, 0.1, 0, 0.72, -0.1, 0, 0.72)
    return [...Object.entries(kel).map(([k, v]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); return [g, w[k]] }), [bola(0.24, 1), w.a, [0, 0.03, 0.2], [0, 0, 0], [0.9, 0.5, 1.5]], [kerucut(0.035, ekor, 5), w.f, [0, 0.02, -0.55 - ekor / 2], [-PI / 2, 0, 0]], ...mata(0.16, 0.13, 0.5, 0.045),
      ...(w.pola === 'totol' ? Array.from({ length: 12 }, (_, i) => [bola(0.045, 0), w.c, [Math.sin(i * 2.4) * (0.15 + (i % 4) * 0.12), 0.1 - (i % 4) * 0.022, Math.cos(i * 2.4) * 0.3 + 0.05], [0, 0, 0], [1, 0.4, 1]]) : []), ...(tanduk ? dua((s) => [[lempeng([[0, 0], [0.1, 0], [0.06, 0.26], [0, 0.24]], 0.05), w.a, [s * 0.14, 0, 0.66], [PI / 2, s * 0.2, 0]]]) : [])]
  },
  paus(w, { kotak = 0, alur = 1, kipas = 0.3, t = 0.3, sembur = 1 } = {}) {
    const p = kotak ? [[1, 0.2, 0.15, 0.04], [0.96, 0.3, 0.2, 0.03], [0.5, 0.33, 0.25, 0.02], [0.1, 0.3, 0.25], [-0.3, 0.2, 0.17], [-0.62, 0.1, 0.08], [-0.82, 0.05, 0.04]] : [[1, 0.05, 0.08, -0.03], [0.9, t * 0.5, 0.2, -0.02], [0.62, t * 0.88, 0.28], [0.26, t, 0.3], [-0.12, t * 0.84, 0.24], [-0.46, t * 0.46, 0.14], [-0.72, t * 0.22, 0.06], [-0.84, 0.045, 0.04]]
    return [...badan(p, alur ? { ...w, pola: 'alur', c: gelap(w.p, 0.78) } : w, alur ? 16 : 12), ...dua((s) => [dayung(s, [[0, 0.08], [0.3, -0.02], [0.52, -0.28], [0.3, -0.24], [0, -0.12]], w.a, [0, 0.02, -0.82], 0, 0.05), dayung(s, [[0, 0.1], [kipas * 0.8, 0], [kipas * 1.25, -kipas * 0.75], [kipas * 0.6, -kipas * 0.5], [0, -0.08]], w.f, [s * 0.22, -t * 0.5, 0.42], 0.5, 0.05)]),
      sirip([[0.08, 0], [-0.04, 0.09], [-0.12, 0]], w.a, [0, kotak ? 0.16 : t * 0.5, -0.4], 0.05), ...mata(kotak ? 0.235 : 0.265, -0.05, 0.64, 0.032),
      ...(kotak ? [[lempeng([[0.94, 0], [0.42, 0], [0.42, 0.07], [0.94, 0.05]], 0.09), gelap(w.p, 0.9), [0, -0.33, 0], [0, -PI / 2, 0]]] : [])]
  },
  lumba(w, { t = 0.25, sirip: sp = 0.34, paruh = 0, gading = 0, petak = 0, tegak = 0 } = {}) {
    return [...badan([[0.98, 0.05, 0.05, -0.02], [0.88, t * 0.55, 0.13], [0.64, t * 0.92, 0.2], [0.28, t, 0.22], [-0.1, t * 0.86, 0.18], [-0.46, t * 0.46, 0.1], [-0.74, 0.07, 0.04]], w), ...(paruh ? [[kerucut(0.07, paruh, 5), w.s, [0, -0.04, 0.94 + paruh / 2], [PI / 2, 0, 0], [1, 1, 0.7]]] : []),
      ...(tegak ? [sirip(EKOR.sabit.map(([z, y]) => [z, y * 0.9]), w.f, [0, 0, -0.74], 0.05)] : dua((s) => [dayung(s, [[0, 0.08], [0.2, 0], [0.4, -0.22], [0.2, -0.16], [0, -0.1]], w.a, [0, 0, -0.76], 0, 0.05)])), ...(sp ? [sirip([[0.16, -0.05], [-0.02, sp], [-0.1, sp * 0.9], [-0.1, -0.05]], w.a, [0, t * 0.92, 0], 0.05)] : []),
      ...dua((s) => [dayung(s, [[0, 0.1], [0.26, 0], [0.34, -0.2], [0, -0.1]], w.f, [s * 0.15, -t * 0.5, 0.42], 0.5, 0.05), ...(petak ? [[bola(0.09, 1), PUTIH, [s * 0.165, 0.09, 0.68], [0, 0, 0.3], [0.4, 0.6, 1.3]], [bola(0.13, 1), w.c, [s * 0.15, -0.02, -0.24], [0, 0, 0], [0.5, 0.6, 1.5]]] : [])]), ...mata(0.17, 0.01, 0.72, 0.03), ...(gading ? [[kerucut(0.035, gading, 6), ['#fff4d8', '#e2c68e'], [0.03, 0.02, 0.96 + gading / 2], [PI / 2, 0, 0]], ...[0.15, 0.3, 0.45, 0.6].map((q) => [cincin(0.033 * (1 - q), 0.008, 4, 6), '#c8a868', [0.03, 0.02, 0.96 + gading * q]])] : [])]
  },
  gurita(w, { lengan = 0.95, kuping = 0, mahkota = 0 } = {}) {
    return [[kusut(bola(0.42, 2), 0.02), [w.s, w.a], [0, 0.2, -0.1], [0.3, 0, 0], [0.9, 1.05, 1.1]], ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 2 * PI + 0.39, r = lengan; return Array.from({ length: 5 }, (_, k) => { const u = k / 4, d = 0.26 + u * r * 0.74; return [tabung(0.085 * (1 - u * 0.78), 0.1 * (1 - u * 0.74), r * 0.26, 5), k % 2 ? w.s : w.a, [Math.sin(a) * d, -0.12 - Math.sin(u * 2.6) * 0.12 + u * u * 0.3, 0.05 + Math.cos(a) * d], [PI / 2 - u * 0.7, 0, 0].map((q, n) => (n === 0 ? q : 0)), 1, { ke: [i * 0.9 + u * 2, u * 0.12, u * 0.14, 0], yaw: a }] }) }).flat(),
      ...mata(0.3, 0.14, 0.26, 0.1, w.m ?? PUTIH), ...(kuping ? dua((s) => [[lempeng([[0, 0], [0.34, 0.16], [0.4, 0.02], [0.1, -0.1]].map(([x, y]) => [x * s, y]), 0.05), w.a, [s * 0.3, 0.42, -0.05]]]) : []), ...(w.c ? Array.from({ length: 9 }, (_, i) => [bola(0.05, 0), w.c, [Math.sin(i * 2.4) * 0.34, 0.36 + Math.cos(i * 1.7) * 0.2, -0.12 + Math.cos(i * 2.4) * 0.36], [0, 0, 0], [1, 1, 0.6]]) : []), ...(mahkota ? Array.from({ length: 7 }, (_, i) => [kerucut(0.06, 0.3, 4), w.f, [Math.sin(i * 0.9) * 0.24, 0.62, -0.14 + Math.cos(i * 0.9) * 0.24], [Math.cos(i * 0.9) * 0.4, 0, -Math.sin(i * 0.9) * 0.4]]) : [])]
  },
  cumi(w, { nyala = 0 } = {}) {
    return [...badan([[0.2, 0.15, 0.15], [0, 0.19, 0.19], [-0.4, 0.16, 0.16], [-0.8, 0.07, 0.07], [-1, 0.01, 0.01]], w, 8), ...dua((s) => [dayung(s, [[0, 0.1], [0.34, -0.14], [0.1, -0.34], [0, -0.3]], w.f, [s * 0.04, 0, -0.62], 0)]), [bola(0.16, 1), w.s, [0, 0, 0.3]], ...mata(0.14, 0.02, 0.34, 0.07), ...Array.from({ length: 8 }, (_, i) => [kerucut(0.035, i < 2 ? 0.85 : 0.5, 4), i % 2 ? w.f : w.s, [Math.sin(i * 0.785) * 0.09, Math.cos(i * 0.785) * 0.09, i < 2 ? 0.82 : 0.66], [PI / 2, 0, 0], 1, { ke: [i, 0.03, 0.03, 0] }]),
      ...(nyala ? Array.from({ length: 10 }, (_, i) => [bola(0.03, 0), w.c, [Math.sin(i * 2.4) * 0.18, Math.cos(i * 2.4) * 0.18, 0.1 - i * 0.07], [0, 0, 0], 1, { pijar: 1.6 }]) : [])]
  },
  kepiting(w, { kaki = 1, duri = 0 } = {}) {
    return [[kusut(bola(0.44, 1), 0.02), [w.p, w.a], [0, 0.08, 0], [0, 0, 0], [1.25, 0.55, 0.92]], ...dua((s) => [...Array.from({ length: 4 }, (_, i) => { const a = 0.55 + i * 0.36; return [[tabung(0.035, 0.05, 0.42 * kaki, 5), w.s, [s * (0.46 + 0.14 * kaki), 0.12, 0.26 - i * 0.2], [0, s * (a - 1.1) * 0.6, -s * 1.15]], [kerucut(0.045, 0.42 * kaki, 5), w.f, [s * (0.46 + 0.35 * kaki), 0.02, 0.27 - i * 0.22], [PI, 0, -s * 0.35]]] }).flat(),
      [tabung(0.06, 0.07, 0.36, 5), w.s, [s * 0.5, 0.1, 0.44], [1.1, 0, -s * 0.7]], [bola(0.19, 1), w.a, [s * 0.58, 0.14, 0.7], [0, s * 0.3, 0], [0.8, 0.62, 1.1]], [kerucut(0.09, 0.3, 5), w.a, [s * 0.5, 0.18, 0.93], [PI / 2, 0, 0]], [kerucut(0.07, 0.26, 5), w.f, [s * 0.66, 0.12, 0.92], [PI / 2, 0, s * 0.2]], [tabung(0.02, 0.025, 0.16, 4), w.s, [s * 0.13, 0.3, 0.36]], [bola(0.055, 1), TINTA, [s * 0.13, 0.4, 0.37]]]),
      ...(duri ? Array.from({ length: 11 }, (_, i) => [kerucut(0.035, 0.13, 4), w.f, [Math.sin(i * 2.4) * 0.3 * ((i % 3) / 2 + 0.3), 0.32, Math.cos(i * 2.4) * 0.24 * ((i % 3) / 2 + 0.3)]]) : [])]
  },
  udang(w, { capit = 0, dayungan = 0, sengat = 0, nyala = 0 } = {}) {
    const o = nyala ? { pijar: 1.2 } : {}
    return [...Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [tabung(0.19 - u * 0.1, 0.2 - u * 0.09, 0.24, 7), i % 2 ? w.a : w.s, [0, 0.1 - u * u * 0.26, 0.3 - u * 1.02], [PI / 2 - u * 0.5, 0, 0], [1, 1, sengat ? 0.55 : 0.85]] }), [bola(0.23, 1), w.a, [0, 0.1, 0.48], [0, 0, 0], [0.9, sengat ? 0.6 : 0.85, 1.35]], [kerucut(0.04, 0.3, 4), w.f, [0, 0.2, 0.86], [PI / 2, 0, 0]],
      ...(sengat ? [[kerucut(0.05, 0.4, 5), w.f, [0, -0.16, -1], [-PI / 2, 0, 0]]] : [-0.5, 0, 0.5].map((a) => [lempeng([[-0.06, 0], [0.06, 0], [0.1, -0.3], [-0.1, -0.3]], 0.03), w.f, [a * 0.16, -0.2, -0.78], [PI / 2 - 0.35, 0, a], 1, o])), ...mata(0.15, 0.2, 0.7, 0.045, TINTA),
      ...dua((s) => [[kerucut(0.012, 0.9, 4), w.f, [s * 0.18, 0.24, 1.08], [1.25, 0, -s * 0.3]], ...[0, 1, 2, 3].map((i) => [kerucut(0.022, 0.34, 4), w.f, [s * 0.16, -0.14, 0.44 - i * 0.16], [PI, 0, s * 0.45]]), ...(capit ? [[tabung(0.035, 0.045, 0.4, 5), w.s, [s * 0.26, 0.02, 0.76], [PI / 2, 0, -s * 0.4]], [bola(0.13 * capit, 1), w.a, [s * 0.34, 0.04, 1.06], [0, 0, 0], [0.7, 0.5, 1.4]], [kerucut(0.05 * capit, 0.24, 4), w.f, [s * 0.29, 0.04, 1.26], [PI / 2, 0, 0]], [kerucut(0.05 * capit, 0.24, 4), w.f, [s * 0.4, 0.04, 1.24], [PI / 2, 0, 0]]] : []), ...(dayungan ? [[lempeng([[0, 0.05], [0.34 * s, 0.02], [0.52 * s, -0.16], [0.34 * s, -0.24], [0, -0.06]], 0.05), w.f, [s * 0.16, 0, 0.26], [PI / 2, 0, 0]]] : [])])]
  },
  penyu(w, { lumut = 0, moncong = 0 } = {}) {
    return [[new THREE.SphereGeometry(0.56, 9, 4, 0, 2 * PI, 0, PI / 2), [w.c ?? w.s, w.a], [0, 0, -0.08], [0, 0, 0], [0.95, 0.66, 1.15]], [cincin(0.54, 0.06, 5, 12), w.s, [0, 0.01, -0.08], [PI / 2, 0, 0], [0.95, 1.15, 1]], [bola(0.5, 1), w.p, [0, -0.02, -0.08], [0, 0, 0], [0.95, 0.24, 1.15]], [bola(0.18, 1), w.f, [0, 0.06, 0.72], [0, 0, 0], [0.9, 0.85, 1.2]], ...(moncong ? dua((s) => [[tabung(0.035, 0.045, 0.18, 6), w.f, [s * 0.035, 0.05, 0.96], [PI / 2, 0, 0]]]) : []), ...mata(0.13, 0.12, 0.8, 0.04),
      ...dua((s) => [dayung(s, [[0, 0.16], [0.36, 0.1], [0.72, -0.24], [0.5, -0.28], [0, -0.1]], w.f, [s * 0.36, 0, 0.3], 0.2, 0.06), dayung(s, [[0, 0.1], [0.3, -0.05], [0.28, -0.2], [0, -0.1]], w.f, [s * 0.34, 0, -0.5], 0.2, 0.06)]), ...[[0, 0.37, -0.08], [0, 0.3, 0.3], [0, 0.3, -0.46], [0.3, 0.27, -0.08], [-0.3, 0.27, -0.08]].map((p) => [bola(0.13, 0), gelap(w.a, 0.82), p, [0, 0, 0], [1, 0.4, 1]]), ...(lumut ? [[0.1, 0.4, 0.1], [-0.2, 0.36, -0.2], [0.18, 0.34, -0.34]].map((p, i) => [kusut(bola(0.13, 1), 0.03, i), '#7fc94e', p, [0, 0, 0], [1, 0.5, 1]]) : [])]
  },
  ubur(w, { juntai = 1.1, surai = 0 } = {}) {
    return [[new THREE.SphereGeometry(0.5, 10, 4, 0, 2 * PI, 0, PI * 0.56), [w.s, w.a], [0, 0.3, 0], [0, 0, 0], [1, 0.9, 1], { ke: [0, 0, 0.05, 0.15] }], [bola(0.28, 1), w.c, [0, 0.36, 0], [0, 0, 0], [1, 0.6, 1], { pijar: 1.2 }], ...Array.from({ length: surai ? 16 : 9 }, (_, i) => { const a = i * 2.4, r = 0.14 + (i % 4) * 0.09, h = juntai * (0.7 + (i % 3) * 0.2); return [kerucut(surai ? 0.06 : 0.035, h, 4), i % 2 ? w.f : w.s, [Math.sin(a) * r, 0.24 - h / 2, Math.cos(a) * r], [PI, 0, 0], 1, { ke: [i, 0.07, 0.03, 0] }] })]
  },
  kudalaut(w, { besar = 1 } = {}) {
    const q = [[0, 0.72, 0.1, 0.16], [0, 0.5, -0.04, 0.17], [0, 0.26, -0.02, 0.22], [0, 0, 0.04, 0.22], [0, -0.24, 0.02, 0.16], [0, -0.44, -0.08, 0.11], [0, -0.62, -0.12, 0.08], [0, -0.76, -0.03, 0.06], [0, -0.78, 0.08, 0.045]]
    return [...q.map(([x, y, z, r], i) => [bola(r, 1), i % 2 ? w.a : w.s, [x, y, z], [0, 0, 0], [0.8, 1, 1]]), [tabung(0.04, 0.06, 0.34, 6), w.s, [0, 0.7, 0.38], [PI / 2 - 0.15, 0, 0]], ...mata(0.11, 0.78, 0.18, 0.05), sirip([[0, -0.14], [-0.26 * besar, 0.02], [-0.22 * besar, 0.2], [0, 0.18]], w.f, [0, 0.14, -0.2]), ...[0, 1, 2].map((i) => [kerucut(0.05, 0.2, 4), w.f, [0, 0.9 - i * 0.05, 0.06 - i * 0.12], [-0.3 - i * 0.5, 0, 0]])]
  },
  buntal(w, { duri = 1 } = {}) {
    const n = 34
    return [[bola(0.5, 2), [w.p, w.a], [0, 0, 0.05], [0, 0, 0], [0.95, 0.9, 1]], ...(duri ? Array.from({ length: n }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); return v.z > 0.82 ? null : [kerucut(0.035, 0.2, 4), w.f, [v.x * 0.55, v.y * 0.52, v.z * 0.57 + 0.05], [e.x, e.y, e.z]] }).filter(Boolean) : Array.from({ length: 12 }, (_, i) => [bola(0.06, 0), w.c ?? gelap(w.a), [Math.sin(i * 2.4) * 0.36, 0.28 + (i % 3) * 0.05, Math.cos(i * 2.4) * 0.34], [0, 0, 0], [1, 0.5, 1]])),
      sirip(EKOR.kipas.map(([z, y]) => [z * 0.7, y * 0.7]), w.f, [0, 0, -0.5]), ...dua((s) => [dayung(s, [[0, 0.1], [0.22, 0.04], [0.22, -0.12], [0, -0.1]], w.f, [s * 0.44, 0, 0.12], 0.5)]), ...mata(0.34, 0.16, 0.38, 0.1), [cincin(0.07, 0.03, 4, 7), terang(w.p, 0.2), [0, -0.04, 0.55]]]
  },
  sungut(w, { besar = 1 } = {}) {
    return [[kusut(bola(0.5, 2), 0.025), [w.p, w.a], [0, 0, 0], [0, 0, 0], [0.92, 0.95, 1]], [bola(0.38, 1), '#2a0d18', [0, -0.1, 0.27], [0, 0, 0], [0.94, 0.62, 0.72]], ...gigi(9, 0.33, 0.06, 0.52, 0.17, 0.34), ...gigi(8, 0.32, -0.24, 0.52, 0.15, 0.34).map(([g, c, p]) => [g, c, p, [0, 0, 0]]), ...mata(0.3, 0.27, 0.34, 0.07, w.m ?? '#eafff6'), sirip(EKOR.kipas.map(([z, y]) => [z * 0.8, y * 0.9]), w.f, [0, 0, -0.5]), ...dua((s) => [dayung(s, [[0, 0.1], [0.26, 0.02], [0.24, -0.16], [0, -0.1]], w.f, [s * 0.42, -0.12, 0], 0.5)]),
      ...Array.from({ length: 5 }, (_, i) => { const u = i / 4; return [tabung(0.02, 0.025, 0.2, 4), w.f, [0, 0.52 + Math.sin(u * 2.2) * 0.26, 0.12 + u * 0.62], [0.5 + u * 1.5, 0, 0]] }), [bola(0.1 * besar, 1), w.c, [0, 0.56, 0.84], [0, 0, 0], 1, { pijar: 2, ke: [0, 0.03, 0.04, 0.25] }], ...(besar > 1 ? Array.from({ length: 8 }, (_, i) => [bola(0.035, 0), w.c, [Math.sin(i * 2.4) * 0.4, 0.2 + (i % 3) * 0.1, -0.1 - (i % 4) * 0.08], [0, 0, 0], 1, { pijar: 1.8 }]) : [])]
  },
  /** ular besar berlekuk: punggungnya naik turun seperti busur */
  naga(w, { tanduk = 1, surai = 1, tebal = 1, duri = 1, nyala = 0 } = {}) {
    const n = 15, q = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [Math.sin(u * 7.2) * 0.1, Math.cos(u * 9.5) * 0.2 * (1 - u * 0.3) + (u < 0.14 ? 0.1 : 0), 0.66 - u * 1.72, 0.17 * tebal * (1 - u * 0.78) * (u < 0.1 ? 0.85 : 1)] })
    return [...q.map(([x, y, z, r], i) => [kusut(bola(r, 1), 0.006, i), i % 2 ? [w.p, w.a] : [w.p, w.s], [x, y, z], [0, 0, 0], [0.95, 1, 1.25]]), ...(duri ? q.slice(1, -1).map(([x, y, z, r]) => [lempeng([[-0.07, 0], [0.07, 0], [-0.05, 0.16]], 0.03), w.f, [x, y + r * 0.85, z], [0, -PI / 2, 0], r * 7]) : []),
      [bola(0.19 * tebal, 1), [w.p, w.a], [0, 0.32, 0.78], [0, 0, 0], [0.95, 0.85, 1.25]], [bola(0.13 * tebal, 1), [w.p, w.a], [0, 0.34, 0.98], [0, 0, 0], [0.8, 0.6, 1.55]], ...dua((s) => [[bola(0.03, 0), w.f, [s * 0.05, 0.41, 1.13]]]), [lempeng([[-0.08, 0], [0.08, 0], [0.055, 0.26], [-0.055, 0.26]], 0.05), w.p, [0, 0.21, 0.88], [PI / 2 + 0.24, 0, 0], tebal], ...gigi(6, 0.08 * tebal, 0.25, 1.16, 0.07, 0.24), ...mata(0.14 * tebal, 0.42, 0.92, 0.045, w.m ?? '#ffe14a'),
      ...(tanduk ? dua((s) => [[kerucut(0.04, 0.4, 5), ['#f7e6b8', '#c99a4a'], [s * 0.11, 0.56, 0.62], [-0.8, 0, -s * 0.3]], [kerucut(0.02, 0.5, 4), w.f, [s * 0.18, 0.3, 1.24], [0.6, 0, -s * 1]]]) : []), ...(surai ? Array.from({ length: 7 }, (_, i) => [kerucut(0.05, 0.28, 4), w.f, [Math.sin((i / 6 - 0.5) * 3) * 0.17, 0.36 + Math.cos((i / 6 - 0.5) * 3) * 0.14, 0.58], [-1.7, 0, -Math.sin((i / 6 - 0.5) * 3) * 0.6]]) : []), ...(nyala ? q.filter((_, i) => i % 2).map(([x, y, z, r]) => [bola(r * 0.3, 0), w.c, [x + r * 0.85, y, z], [0, 0, 0], 1, { pijar: 1.7 }]).concat(q.filter((_, i) => i % 2).map(([x, y, z, r]) => [bola(r * 0.3, 0), w.c, [x - r * 0.85, y, z], [0, 0, 0], 1, { pijar: 1.7 }])) : []),
      sirip(EKOR.kipas.map(([z, y]) => [z * 0.8, y * 0.9]), w.f, [q[n - 1][0], q[n - 1][1], -1.04])]
  },
  buaya(w, { duri = 1, dayungan = 0, moncong = 0.5, t = 0.16 } = {}) {
    return [...badan([[0.52, 0.1, 0.16], [0.36, t * 0.95, 0.2], [0.1, t * 1.15, 0.26], [-0.16, t, 0.2], [-0.5, t * 0.64, 0.1], [-0.84, t * 0.34, 0.05], [-1.05, 0.02, 0.015]], w), [lempeng([[-0.15, 0], [0.15, 0], [0.085, moncong], [0, moncong + 0.04], [-0.085, moncong]], 0.08), w.a, [0, 0.05, 0.48], [PI / 2, 0, 0]], [lempeng([[-0.13, 0], [0.13, 0], [0.075, moncong * 0.95], [-0.075, moncong * 0.95]], 0.05), w.p, [0, -0.04, 0.48], [PI / 2 + 0.13, 0, 0]], ...dua((s) => Array.from({ length: 5 }, (_, i) => [kerucut(0.018, 0.06, 4), PUTIH, [s * (0.12 - i * 0.011), -0.01, 0.58 + i * moncong * 0.18], [PI, 0, 0]])), ...mata(0.1, 0.16, 0.5, 0.05, '#ffe14a'),
      ...(duri ? Array.from({ length: 9 }, (_, i) => [kerucut(0.05 - i * 0.003, 0.11, 4), w.f, [i % 2 ? 0.06 : -0.06, t * (1.12 - i * 0.07), 0.3 - i * 0.14]]) : []), ...dua((s) => (dayungan ? [dayung(s, [[0, 0.1], [0.34, 0], [0.5, -0.26], [0.26, -0.22], [0, -0.1]], w.f, [s * 0.18, -0.06, 0.26], 0.3, 0.05), dayung(s, [[0, 0.08], [0.26, 0], [0.36, -0.2], [0, -0.1]], w.f, [s * 0.14, -0.05, -0.28], 0.3, 0.05)] : [[0.26, 0.1], [-0.2, 0.08]].flatMap(([z, r]) => [[tabung(r * 0.7, r * 0.6, 0.2, 5), w.s, [s * 0.26, -0.08, z], [0, 0, s * 0.9]], [bola(0.07, 0), w.f, [s * 0.36, -0.15, z + 0.04], [0, 0, 0], [1, 0.5, 1.4]]]))), ...(dayungan ? [sirip([[0, 0], [-0.1, 0.14], [-0.3, 0.1], [-0.34, -0.12], [-0.1, -0.1]], w.f, [0, 0, -0.8])] : [])]
  },
  siput(w) {
    return [...Array.from({ length: 11 }, (_, i) => { const a = i * 0.62, r = 0.4 * (1 - i * 0.072); return [bola(0.27 * (1 - i * 0.075), 1), i % 2 ? w.c : w.s, [0, 0.12 + Math.sin(a + 0.2) * r * 0.85, -0.02 - Math.cos(a + 0.2) * -r + 0.02], [0, 0, 0], [0.82, 1, 1]] }), [bola(0.17, 1), w.f, [0, 0.1, 0.62], [0, 0, 0], [0.9, 0.9, 1]], ...mata(0.13, 0.16, 0.62, 0.06), ...Array.from({ length: 7 }, (_, i) => [kerucut(0.03, 0.42, 4), w.f, [Math.sin(i * 0.9) * 0.09, 0.06 + Math.cos(i * 0.9) * 0.09, 0.88], [PI / 2, 0, 0], 1, { ke: [i, 0.03, 0.04, 0] }])]
  },
  trilobit(w) {
    return [[new THREE.SphereGeometry(0.46, 9, 3, 0, 2 * PI, 0, PI / 2), [w.s, w.a], [0, 0, 0.42], [0, 0, 0], [1.15, 0.5, 0.95]], ...Array.from({ length: 8 }, (_, i) => [tabung(0.2 - i * 0.012, 0.5 - i * 0.045, 0.16, 8), i % 2 ? w.a : w.s, [0, 0.07, 0.2 - i * 0.14], [0, 0, 0], [1, 1, 0.24]]), ...dua((s) => [[bola(0.09, 1), '#ffe9a0', [s * 0.24, 0.17, 0.5]], [bola(0.045, 1), TINTA, [s * 0.27, 0.2, 0.55]], [kerucut(0.012, 0.6, 4), w.f, [s * 0.2, 0.05, 1.02], [1.3, 0, -s * 0.5]], [kerucut(0.05, 0.5, 4), w.f, [s * 0.5, 0.02, 0.1], [-PI / 2, 0, s * 0.1]]])]
  },
  mola(w) {
    return [[bola(0.6, 2), [w.p, w.a], [0, 0, 0.05], [0, 0, 0], [0.34, 1, 1]], sirip([[0.05, -0.1], [-0.02, 0.62], [-0.16, 0.66], [-0.26, 0]], w.f, [0, 0.5, -0.16], 0.07), sirip([[0.05, 0.1], [-0.02, -0.62], [-0.16, -0.66], [-0.26, 0]], w.f, [0, -0.5, -0.16], 0.07), sirip([[0.1, 0.5], [-0.14, 0.36], [-0.2, 0], [-0.14, -0.36], [0.1, -0.5]], w.f, [0, 0, -0.5], 0.06), ...mata(0.16, 0.12, 0.44, 0.07), [cincin(0.06, 0.03, 4, 7), terang(w.p), [0, -0.02, 0.65]], ...dua((s) => [dayung(s, [[0, 0.08], [0.2, 0], [0.18, -0.14], [0, -0.08]], w.f, [s * 0.18, 0, 0.16], 0.8)])]
  },
  sebelah(w) {
    return [...badan([[0.98, 0.02, 0.05], [0.8, 0.06, 0.28], [0.44, 0.085, 0.48], [0.06, 0.09, 0.52], [-0.34, 0.07, 0.38], [-0.64, 0.045, 0.14], [-0.74, 0.04, 0.09]], w), ...dua((s) => [dayung(s, [[0, 0.6], [0.3, 0.2], [0.3, -0.2], [0, -0.6]], w.f, [s * 0.36, 0, 0.04], 0, 0.03), [bola(0.065, 1), PUTIH, [0.06 + s * 0.09, 0.09, 0.68]], [bola(0.04, 1), TINTA, [0.06 + s * 0.09, 0.14, 0.7]]]), [lempeng([[-0.06, 0], [0.06, 0], [0.24, -0.34], [-0.24, -0.34]], 0.035), w.f, [0, 0, -0.7], [PI / 2, 0, 0]]]
  },
  zirah(w, { raksasa = 1 } = {}) {
    return [...badan([[0.96, 0.2, 0.15, 0.02], [0.84, 0.32, 0.25, 0.01], [0.5, 0.36, 0.3], [0.2, 0.3, 0.25], [-0.2, 0.2, 0.15], [-0.56, 0.1, 0.07], [-0.78, 0.06, 0.03]], w), ...dua((s) => [[bola(0.3, 1), [w.p, w.c], [s * 0.075, 0.05, 0.52], [0, 0, 0], [0.86, 1.06, 1.42]], dayung(s, [[0, 0.1], [0.36, 0], [0.42, -0.2], [0, -0.1]], w.f, [s * 0.24, -0.14, 0.14], 0.4, 0.05)]), ...mata(0.285, 0.13, 0.74, 0.06, '#ffd84a'),
      [bola(0.2, 1), '#4a1220', [0, -0.12, 0.84], [0, 0, 0], [1, 0.6, 0.8]], ...(raksasa ? dua((s) => [[kerucut(0.07, 0.22, 4), PUTIH, [s * 0.1, -0.04, 0.98], [PI, 0, 0]], [kerucut(0.06, 0.18, 4), PUTIH, [s * 0.12, -0.24, 0.94]]]) : []), sirip(EKOR.hiu.map(([z, y]) => [z * 0.9, y * 0.8]), w.f, [0, 0, -0.76], 0.05), sirip([[0.1, 0], [-0.06, 0.2], [-0.24, 0]], w.f, [0, 0.2, -0.14], 0.05)]
  },
}

// ---------- 144 ikan ----------
/** [keluarga, punggung, sisi, perut, sirip, { c: corak, pola, m: mata, ...pilihan }] */
export const RUPA = [
  // Danau Desa
  ['ikan', '#7d8f7a', '#c9d3c6', '#f4f6ee', '#a8b49a', { t: 0.2, l: 0.12 }], ['ikan', '#5c6b5a', '#8c9c80', '#d8dcc4', '#6d7a62', { t: 0.4, l: 0.15, ekor: 'kipas', punggung: 'duri', c: '#5c6b5a', pola: 'belang' }], ['ikan', '#e0604a', '#ff8f76', '#ffe0d2', '#d8503c', { t: 0.42, l: 0.17, ekor: 'kipas', punggung: 'duri' }],
  ['ikan', '#b8791f', '#eaa838', '#fbe2a6', '#c9762a', { t: 0.36, l: 0.22, kumis: 0.14, punggung: 'layar' }], ['lele', '#3a3f45', '#555c62', '#b9bdb6', '#33383d', {}], ['ikan', '#8b9aa0', '#d4dde0', '#fbfbf5', '#e0a04a', { t: 0.44, l: 0.14 }],
  ['ikan', '#4f5b56', '#7f8c80', '#e8dfc0', '#4b5650', { t: 0.5, l: 0.16, ekor: 'kipas', bibir: 1, punggung: 'duri' }], ['ikan', '#fff6ee', '#fffaf4', '#ffffff', '#ffd9cc', { t: 0.34, l: 0.23, ekor: 'juntai', ek: 0.8, kumis: 0.14, c: '#f2452e', pola: 'petak' }], ['ikan', '#33402e', '#5f6b42', '#dfe0b8', '#3d4a34', { t: 0.19, l: 0.17, ekor: 'kipas', kep: 1.2, punggung: 'layar', c: '#2b3526', pola: 'belang' }],
  ['ikan', '#4f5d68', '#9fb0ba', '#ff7a5c', '#50606c', { t: 0.52, l: 0.15 }], ['ikan', '#d99a1c', '#ffc93e', '#fff0b4', '#ff9d2e', { t: 0.35, l: 0.22, ekor: 'juntai', kumis: 0.34, punggung: 'layar', c: '#fff3c4', pola: 'totol' }], ['ikan', '#b67a10', '#f4c02f', '#ffeaa0', '#d98f1c', { t: 0.2, l: 0.17, ekor: 'kipas', kep: 1.2, punggung: 'layar', c: '#8f5c10', pola: 'belang' }],
  ['lele', '#23282e', '#3d444b', '#c7c6b8', '#1d2126', { besar: 1.3, t: 0.26 }], ['penyu', '#4f7a42', '#8a7a44', '#e6d8a0', '#7a9a5a', { c: '#7a8f4a', lumut: 1 }], ['ikan', '#8fe4ff', '#d4f6ff', '#ffffff', '#6fd2ff', { t: 0.35, l: 0.22, ekor: 'juntai', kumis: 0.2, punggung: 'layar', c: '#5fb8ff', pola: 'petak' }],
  ['ikan', '#b8c8f4', '#eef2ff', '#ffffff', '#ffe9a0', { t: 0.52, l: 0.17, ekor: 'kipas', bibir: 1, punggung: 'layar', c: '#ffe27a', pola: 'totol' }], ['lele', '#1a1430', '#3a2c62', '#8a6fd0', '#5a3fb0', { besar: 1.5, t: 0.3, m: '#ff4b3e' }], ['naga', '#1f8f6a', '#35bf86', '#f2e6a8', '#ffb52e', {}],
  // Sungai Rimba
  ['ikan', '#9aa36a', '#e2dca0', '#fffbe0', '#d06a4a', { t: 0.17, l: 0.11, c: '#3a3a30', pola: 'garis' }], ['ikan', '#b8bcc4', '#e6e8ec', '#ffffff', '#c8ccd4', { t: 0.25, l: 0.09, ekor: 'garpu', kumis: 0.3 }], ['ikan', '#7a8a6a', '#b6b98a', '#eee6c0', '#d9a03a', { t: 0.46, l: 0.11, ekor: 'kipas', c: '#5c6a4c', pola: 'belang' }],
  ['ikan', '#4f6a62', '#a9bdb2', '#f6efe0', '#e0432e', { t: 0.32, l: 0.2 }], ['lele', '#5a6a7a', '#a8b6c0', '#f4f4ee', '#6a7a88', { t: 0.26 }], ['udang', '#4f7fa8', '#7fb0c8', '#bcd8e0', '#2f5f9a', { capit: 0.8 }],
  ['ikan', '#1f2a3a', '#3c4c62', '#e8ecec', '#2a3648', { t: 0.2, l: 0.17, ekor: 'kipas', kep: 1.25, punggung: 'layar', c: '#c8d4dc', pola: 'totol' }], ['ikan', '#4a5560', '#8a98a0', '#e8382a', '#a02a24', { t: 0.46, l: 0.17, ekor: 'kipas', kep: 1.15 }], ['ikan', '#6a5a30', '#c9a24a', '#f2e0a0', '#7a5a2a', { t: 0.31, l: 0.21, kumis: 0.16, c: '#8a6a34', pola: 'totol' }], ['ikan', '#7c8894', '#cfd6da', '#f8f8f4', '#98a4ae', { t: 0.34, l: 0.09, ekor: 'lancip', c: '#3a424c', pola: 'totol' }],
  ['ikan', '#b8860f', '#ffcf3e', '#fff0b0', '#ffa41f', { t: 0.27, l: 0.13, ekor: 'kipas', kumis: 0.26, c: '#fff6cc', pola: 'petak' }], ['lele', '#4a4436', '#7d7458', '#d8ccA0', '#3d382c', { besar: 1.4, t: 0.24 }], ['ikan', '#a31420', '#ff3b3b', '#ff9a86', '#d81c2c', { t: 0.27, l: 0.13, ekor: 'kipas', kumis: 0.28, c: '#ffb52e', pola: 'petak' }], ['pari', '#7a6448', '#a08a68', '#efe2c8', '#6a5640', { ekor: 1.3, c: '#c8ac80', pola: 'totol' }],
  ['ikan', '#33463c', '#5f7f66', '#e0d8b8', '#d8402e', { t: 0.22, l: 0.2, ekor: 'kipas', c: '#e0503a', pola: 'petak' }], ['ikan', '#cfd8e4', '#f4f8ff', '#ffffff', '#bcd0ec', { t: 0.27, l: 0.13, ekor: 'kipas', kumis: 0.3, c: '#a8c4f0', pola: 'petak' }], ['buaya', '#e8e4d4', '#f6f2e6', '#ffffff', '#cfc6a8', {}], ['naga', '#2f5f2a', '#58913a', '#e6d884', '#8a5a2a', { tanduk: 0, surai: 0, tebal: 1.15, duri: 0 }],
  // Pantai Karang
  ['ikan', '#2f7a8a', '#a4d4d2', '#fbfbf0', '#4f98a0', { t: 0.26, l: 0.15 }], ['ikan', '#4f9ab0', '#ffe05a', '#fffbe0', '#ffc928', { t: 0.25, l: 0.13, c: '#ffcf2e', pola: 'garis' }], ['ikan', '#6a7f88', '#c4d2d4', '#ffffff', '#8a9ca2', { t: 0.22, l: 0.16 }],
  ['ikan', '#c42a30', '#f2564a', '#ffd6c4', '#c02030', { t: 0.36, l: 0.18, punggung: 'duri' }], ['ikan', '#4a7a5a', '#8ab87a', '#e8f0c0', '#e0c030', { t: 0.42, l: 0.12, punggung: 'duri', c: '#e8f4c0', pola: 'totol' }], ['ikan', '#ff7a1f', '#ff8f2e', '#ffb054', '#e05a10', { t: 0.38, l: 0.2, ekor: 'kipas', c: '#ffffff', pola: 'belang' }],
  ['ikan', '#8a5a34', '#c99a68', '#f0dcc0', '#7a4c2a', { t: 0.34, l: 0.24, ekor: 'kipas', kep: 1.15, bibir: 1, punggung: 'duri', c: '#5a3418', pola: 'totol' }], ['kudalaut', '#e0902a', '#ffbe4a', '#ffe0a0', '#ffdc7a', {}], ['buntal', '#b8863a', '#e0b860', '#fff6e0', '#8a5a24', {}], ['gurita', '#d85a3a', '#ff8a5a', '#ffd0b0', '#b84428', { c: '#ffc08a' }],
  ['ikan', '#1f8a9a', '#3fc0b0', '#a8ead0', '#2a9ac8', { t: 0.42, l: 0.23, ekor: 'kipas', kep: 1.1, bibir: 1, punggung: 'layar', c: '#1b6f9a', pola: 'belang' }], ['ikan', '#4a5a68', '#a8b8c0', '#eef2f0', '#2e3a46', { t: 0.42, l: 0.16, ekor: 'sabit' }], ['udang', '#3f8fb0', '#a8e4e0', '#ffffff', '#ff9ec8', { capit: 1.3 }], ['pari', '#26344a', '#3a4c66', '#f4f6f8', '#1f2a3c', { tanduk: 1, ekor: 1.1 }],
  ['ikan', '#4a4a3a', '#7d7a58', '#cfc49a', '#3a3a2e', { t: 0.37, l: 0.28, ekor: 'kipas', kep: 1.25, bibir: 1, punggung: 'duri', c: '#e0c84a', pola: 'totol' }], ['kudalaut', '#ff6fa8', '#8fe0ff', '#fff0a0', '#b98aff', { besar: 1.6 }], ['gurita', '#6a2a8a', '#9a4ac0', '#e0b0f0', '#4a1a66', { lengan: 1.1, c: '#ff9ae0', m: '#ffe14a', mahkota: 1 }], ['hiu', '#3a5a78', '#5f86a6', '#f4f8fa', '#3a5a78', { t: 0.27, totolan: 1, mulut: 0 }],
  // Rawa Kabut
  ['ikan', '#4a5230', '#7a8048', '#d0c488', '#5c6438', { t: 0.34, l: 0.17, ekor: 'kipas', punggung: 'duri' }], ['ikan', '#3a3a26', '#6a663e', '#c8bc84', '#48462c', { t: 0.19, l: 0.16, ekor: 'kipas', kep: 1.2, punggung: 'layar' }], ['lele', '#8a8048', '#b8ac68', '#ece4b4', '#7a7040', { t: 0.2 }],
  ['belut', '#5a4a24', '#8a7438', '#e0c878', '#6a5628', {}], ['kepiting', '#5a7a4a', '#8a9a5a', '#e0d8a0', '#3f5a34', {}], ['lele', '#e8dcd0', '#fff2e8', '#ffffff', '#ffc8b8', { m: '#ff5a5a' }],
  ['belut', '#4a4630', '#8a8258', '#f0e8b8', '#5c573c', { t: 0.1, c: '#35321f', pola: 'totol' }], ['ikan', '#5a6a48', '#94a070', '#e8e4c0', '#6a7a50', { t: 0.15, l: 0.13, ekor: 'kipas', kep: 1.1, c: '#2e3824', pola: 'totol' }], ['buntal', '#3f9a3a', '#74c84e', '#fffbd8', '#e0c030', { duri: 0, c: '#1f5a24' }], ['buaya', '#4a5a3c', '#788860', '#dcd8b0', '#3c4a30', { duri: 0, dayungan: 1, moncong: 0.44 }],
  ['belut', '#2a2a3a', '#4a4a66', '#ffb03a', '#3a3a52', { t: 0.115, c: '#ffe14a', pola: 'garis' }], ['lele', '#9fb8c0', '#cfe4e4', '#ffffff', '#8fe0d0', { besar: 1.3, m: '#6fffe0' }], ['penyu', '#6a6a48', '#8a8a62', '#f0e4c0', '#8a8a66', { moncong: 1, c: '#7c7a54' }], ['pari', '#5a5a78', '#7a7a98', '#e0dce8', '#4a4a66', { ekor: 1.2, c: '#b0a8d8', pola: 'totol' }],
  ['ikan', '#9ad8c8', '#d8fff0', '#ffffff', '#7ff0d0', { t: 0.27, l: 0.13, ekor: 'juntai', kumis: 0.34, c: '#5fd8b8', pola: 'petak' }], ['belut', '#2a3a34', '#4a6a5a', '#d8e0a8', '#8ac04a', { t: 0.14, pita: 1.5, c: '#1c2824', pola: 'totol' }], ['buaya', '#2e3a26', '#56663e', '#d0c890', '#7a2a1c', { t: 0.21, moncong: 0.6 }], ['naga', '#4a6a2a', '#7a9a3a', '#e0d078', '#c84a2e', { tebal: 1.15, m: '#ff5a3e' }],
  // Laut Lepas
  ['ikan', '#24466a', '#9cb8cc', '#f6fafa', '#2e5276', { t: 0.27, l: 0.21, ekor: 'sabit' }], ['ikan', '#2f6a8a', '#bcd8dc', '#ffffff', '#4f8a9a', { t: 0.19, l: 0.13, c: '#e8c84a', pola: 'garis' }], ['ikan', '#2a5aa0', '#8ab8e0', '#ffffff', '#5a9ae0', { t: 0.19, l: 0.14, sayap: 1 }],
  ['ikan', '#2a3f78', '#a8b8d4', '#f4f6fa', '#2a3a66', { t: 0.29, l: 0.23, ekor: 'sabit', c: '#4a5a90', pola: 'garis' }], ['ikan', '#3a6a7a', '#b4ccd0', '#ffffff', '#3a5f70', { t: 0.19, l: 0.13, ekor: 'sabit', c: '#6a8a96', pola: 'belang' }], ['cumi', '#e88a7a', '#ffc0b0', '#ffe8e0', '#f0a090', {}],
  ['ikan', '#1f9a6a', '#ffe04a', '#fff6b0', '#2f7ae0', { t: 0.34, l: 0.13, ekor: 'sabit', kep: 1.25, punggung: 'layar', c: '#3fc0a0', pola: 'totol' }], ['ikan', '#3a4a5a', '#b8c8d0', '#f8fafa', '#48586a', { t: 0.16, l: 0.13, c: '#4a5a6a', pola: 'belang' }], ['ikan', '#1f3a5c', '#8fa8bc', '#f4f0d8', '#ffd02e', { t: 0.32, l: 0.24, ekor: 'sabit', c: '#ffd84a', pola: 'garis' }], ['todak', '#1f3a78', '#5a82c0', '#eaf0f8', '#3a5fd0', { layar: 1, t: 0.17 }],
  ['todak', '#16306a', '#3f74c8', '#f0f6fa', '#1f3f8a', { t: 0.22 }], ['hiu', '#6a7a86', '#96a6b0', '#f4f6f4', '#5f6f7a', { martil: 1 }], ['ikan', '#14233e', '#5a7a9a', '#eef2f4', '#ffe14a', { t: 0.35, l: 0.28, ekor: 'sabit', c: '#2a4468', pola: 'belang' }], ['mola', '#7a8894', '#a8b4bc', '#f0f2f2', '#66747f', {}],
  ['hiu', '#56646e', '#8a98a2', '#ffffff', '#56646e', { t: 0.29, mulut: 1.25 }], ['todak', '#151a2a', '#3a4668', '#d8dce8', '#0f1322', { t: 0.27, bilah: 0.7 }], ['paus', '#4a5258', '#6a747a', '#a8b0b4', '#434a50', { kotak: 1, alur: 0 }], ['paus', '#2f5f94', '#4f86bc', '#cfe4f2', '#2a5688', { t: 0.29 }],
  // Teluk Kutub
  ['ikan', '#3a6a84', '#c4dae2', '#ffffff', '#6a90a4', { t: 0.25, l: 0.13 }], ['ikan', '#4a7a6a', '#c8e0d8', '#ffffff', '#7aa094', { t: 0.15, l: 0.1 }], ['ikan', '#7a8068', '#b4b898', '#f2f0e0', '#848a70', { t: 0.25, l: 0.18, ekor: 'kipas', kep: 1.1, kumis: 0.1 }],
  ['ikan', '#6a5c3a', '#a89a6c', '#f2ead0', '#75673f', { t: 0.29, l: 0.22, ekor: 'kipas', kep: 1.15, kumis: 0.12, c: '#57492c', pola: 'totol' }], ['sebelah', '#7a6a48', '#9a8a60', '#f4f0e4', '#6a5a3c', { c: '#c8783a', pola: 'totol' }], ['ikan', '#4a6478', '#b4c6d0', '#f8f8f4', '#566f82', { t: 0.28, l: 0.17, c: '#33475a', pola: 'totol' }],
  ['ikan', '#a8242a', '#e8483e', '#ffc0a8', '#4a8a5a', { t: 0.33, l: 0.17, kep: 1.1 }], ['kepiting', '#e08a5a', '#f4b088', '#fff0e0', '#c8683a', { kaki: 1.5 }], ['sebelah', '#4f5a4a', '#748068', '#f0f0e8', '#465042', {}], ['kepiting', '#c0302a', '#e85a44', '#ffd0b8', '#8a1a1c', { kaki: 1.3, duri: 1 }],
  ['ikan', '#6a8aa4', '#a8c4d8', '#f0f8fc', '#5f7f9a', { t: 0.19, l: 0.18, ekor: 'hiu', kumis: 0.16, punggung: 'duri', c: '#dff2fc', pola: 'garis' }], ['belut', '#4a5a72', '#7a8ca4', '#ccd4dc', '#3f4e66', { t: 0.14, kepala: 1.35, mulut: 0, c: '#37455a', pola: 'belang' }], ['hiu', '#5a5f58', '#7c8278', '#a8aca0', '#50554e', { t: 0.26, m: '#bff4ff' }], ['ikan', '#6fd8f8', '#c8f6ff', '#ffffff', '#9fe8ff', { t: 0.3, l: 0.13, ekor: 'juntai', punggung: 'layar', c: '#ffffff', pola: 'totol' }],
  ['lumba', '#8fa4b4', '#c8d6de', '#ffffff', '#7c92a4', { gading: 1, sirip: 0, c: '#6a7f90', pola: 'totol' }], ['kepiting', '#e8a41c', '#ffd04a', '#fff4c0', '#c87a10', { kaki: 1.35, duri: 1 }], ['lumba', '#14181f', '#14181f', '#ffffff', '#14181f', { petak: 1, sirip: 0.46, t: 0.27, c: '#ffffff' }], ['paus', '#2e3a48', '#465668', '#dfe6ea', '#c8d4dc', { kipas: 0.62, t: 0.32 }],
  // Palung Bintang
  ['ikan', '#1f3a6a', '#3f6ab0', '#8fb8e8', '#2a4a84', { t: 0.25, l: 0.14, mt: 0.09, c: '#8ff0ff', pola: 'garis' }], ['ikan', '#8a9ac0', '#d8e0f4', '#ffffff', '#a8b4d8', { t: 0.56, l: 0.08, mt: 0.1 }], ['udang', '#d8283a', '#ff5a5a', '#ffb0a0', '#b01a30', {}],
  ['ubur', '#a8c8ff', '#6a9af0', '#ffffff', '#c0d8ff', { c: '#e8f4ff' }], ['cumi', '#3a2a7a', '#6a4ac0', '#b8a0f0', '#4f38a0', { nyala: 1, c: '#7ffcff' }], ['belut', '#1a2438', '#344a6a', '#6a88a8', '#2a3c58', { t: 0.1, kepala: 1.3, mulut: 1, m: '#a8fff0' }],
  ['sungut', '#4a3038', '#6a4450', '#8a5a60', '#5a3a44', { c: '#9ffcff' }], ['siput', '#e8c8a0', '#fff2dc', '#ffffff', '#e8a888', { c: '#c85a34' }], ['gurita', '#e8a040', '#ffc868', '#fff0c0', '#d88a2a', { kuping: 1, lengan: 0.6 }], ['belut', '#1f1a2a', '#3a3048', '#5a4a68', '#ff5aa8', { t: 0.1, mulut: 1, kepala: 1.5 }],
  ['ikan', '#2a3a5c', '#4a5f8a', '#8a98b8', '#2a3654', { t: 0.34, l: 0.25, ekor: 'kipas', punggung: 'duri', c: '#c0d0f0', pola: 'totol' }], ['hiu', '#c89aa4', '#eabcc0', '#fff0ee', '#b8848e', { goblin: 1, t: 0.22 }], ['ubur', '#ff9a4a', '#d8502a', '#ffe0a0', '#ffc46a', { surai: 1, juntai: 1.5, c: '#ffe0a0' }], ['belut', '#9fb4c8', '#e8f2fa', '#ffffff', '#ff3a5a', { t: 0.1, pita: 1.5, jambul: 1, c: '#5a7a9a', pola: 'totol' }],
  ['sungut', '#241a4a', '#3a2c70', '#6a50b0', '#5a40a0', { besar: 1.6, c: '#ffe27a', m: '#ffe27a' }], ['kudalaut', '#2ad8d0', '#8ffff0', '#ffffff', '#7a8aff', { besar: 2 }], ['gurita', '#8a1a2a', '#c8303a', '#ff9a80', '#5a0f1c', { lengan: 1.25, c: '#ffb03a', m: '#ffe14a', mahkota: 1 }], ['naga', '#1a2a6a', '#2f4ab0', '#8ad0ff', '#4fe8ff', { tebal: 1.25, nyala: 1, c: '#7ffcff', m: '#ffffff' }],
  // Kawah Purba
  ['trilobit', '#8a5a34', '#b88450', '#e8c898', '#6a4426', {}], ['siput', '#c8703a', '#e8a868', '#fff0d0', '#c8c088', { c: '#8a3f24' }], ['ikan', '#6a7a5a', '#a8b488', '#eee8c8', '#8a7a4a', { t: 0.22, l: 0.13, ekor: 'kipas' }],
  ['belut', '#5a5038', '#8a7c54', '#d8c890', '#6a5f40', { t: 0.14, pita: 1.2 }], ['udang', '#e0401c', '#ff7a2a', '#ffd08a', '#ffb52e', { nyala: 1 }], ['zirah', '#6a6248', '#948a64', '#d8cca0', '#5c553e', { c: '#4f5f56', raksasa: 0 }],
  ['ikan', '#3f4a3a', '#76865e', '#d8d8a8', '#8a3a24', { t: 0.24, l: 0.16, ekor: 'sabit', kep: 1.2, punggung: 'duri' }], ['udang', '#5a4a6a', '#85709a', '#c8b8d8', '#46385a', { sengat: 1, dayungan: 1, capit: 1.2 }], ['ikan', '#3a2420', '#5a3228', '#ff8a2e', '#ff5a1f', { t: 0.37, l: 0.24, ekor: 'kipas', punggung: 'duri', kep: 1.1, c: '#ff8a2e', pola: 'belang' }], ['hiu', '#5a6a5a', '#829480', '#e0e4d0', '#4f5e50', { spiral: 1 }],
  ['lumba', '#2f5a6a', '#5a90a0', '#e8f0e0', '#2a5060', { paruh: 0.44, tegak: 1, sirip: 0.3 }], ['hiu', '#7a5a3a', '#a8865a', '#f0e0c0', '#694c30', { landas: 1, t: 0.23 }], ['penyu', '#4a4a3c', '#6f6c50', '#d8ccA0', '#5a5c48', { c: '#5c5844' }], ['ikan', '#4a5f7a', '#8098b0', '#e8ecec', '#415672', { t: 0.31, l: 0.25, ekor: 'sabit', kep: 1.2, c: '#9ab4cc', pola: 'totol' }],
  ['ikan', '#e02a1c', '#ff8a1f', '#ffe27a', '#ffc22e', { t: 0.33, l: 0.18, ekor: 'juntai', ek: 1.25, kumis: 0.3, punggung: 'layar', c: '#ffe27a', pola: 'petak' }], ['zirah', '#3a4250', '#5f6a78', '#c8c0a8', '#343c48', { c: '#8a7a5a' }], ['hiu', '#3c4650', '#66727c', '#f0f0ec', '#3c4650', { t: 0.33, mulut: 1.5 }], ['buaya', '#2a4a4a', '#4a7a72', '#e0e0b8', '#234040', { dayungan: 1, moncong: 0.56, t: 0.22, duri: 1 }],
]
const LENTUR = { belut: [0.08, 3.4], naga: [0.1, 2.6], pari: [0, 0], gurita: [0, 0], kepiting: [0, 0], udang: [0.03, 1.4], penyu: [0, 0], ubur: [0, 0], kudalaut: [0, 0], siput: [0, 0], trilobit: [0, 0], buntal: [0.03, 1.5], sungut: [0.04, 1.5], mola: [0.05, 1.4], paus: [0.06, 1.2], lumba: [0.06, 1.3], buaya: [0.08, 1.8] }

/** bahan semua ikan: satu program GPU; lenggok badan dihitung di verteks (kuat: 1 berenang, 3 menggelepar) */
export function bahanIkan(jam, lentur = [0.09, 1.9], kepak = 0) {
  const kuat = { value: 1 }, m = new THREE.MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { jam, lentur: { value: new THREE.Vector4(lentur[0], lentur[1], kepak, lentur[2] ?? 0) }, kuat })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 gerak; uniform float jam, kuat; uniform vec4 lentur;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; float ek = smoothstep(0.5, -1.0, position.z) + 0.12;
        transformed.x += sin(position.z * lentur.y - jam * 7.0 * (0.6 + kuat * 0.4)) * lentur.x * ek * kuat + sin(jam * 2.4 + gerak.x) * gerak.y * kuat; transformed.y += sin(jam * 2.1 + gerak.x) * gerak.z * kuat + sin(jam * 3.2 - abs(position.x) * 1.6) * lentur.z * position.x * position.x * kuat;`)
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4.0;')
      .replace('#include <opaque_fragment>', 'float rim = 1.0 - max(0.0, dot(normal, normalize(vViewPosition))); outgoingLight = outgoingLight * 1.18 + diffuseColor.rgb * (rim * rim * 0.5 + 0.26) + vec3(0.012);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'mancing-ikan'
  return Object.assign(m, { kuat })
}

const bentukJadi = new Map()
/** bentuk ikan nomor `no` (dirakit sekali, lalu disimpan) */
export function geoIkan(no) {
  let g = bentukJadi.get(no); if (g) return g
  const [k, a, s, p, f, o] = RUPA[no], r = new Rakit({ derau: 0.06 })
  // lengan gurita: bagian bergiliran mengelilingi badan, jadi arahnya ikut diputar
  const bagian = K[k]({ a, s, p, f, c: o.c, pola: o.pola, m: o.m }, o).map((b) => (b[5]?.yaw != null ? [b[0].rotateX(b[3][0]).rotateY(b[5].yaw), b[1], b[2], [0, 0, 0], b[4], { ke: b[5].ke }] : b))
  r.taruh(bagian, 0, 0, 0, 0, 1, null, 0); for (const b of bagian) b[0].dispose()
  g = r.jadi({ gerak: true }); g.computeBoundingBox(); bentukJadi.set(no, g); return g
}
export const lenturIkan = (no) => LENTUR[RUPA[no][0]] ?? [0.09, 1.9]
export const kepakIkan = (no) => (RUPA[no][0] === 'pari' ? 0.3 : 0)
export function ikanMesh(no, jam) { const m = new THREE.Mesh(geoIkan(no), bahanIkan(jam, lenturIkan(no), kepakIkan(no))); m.frustumCulled = false; return m }
/** panjang di layar (meter) menurut berat; monster dibuat jauh lebih besar */
export const panjang = (tier, kg) => (0.2 + 0.55 * kg ** 0.2) * (tier === 7 ? 1.9 : 1)
export const buangIkan = () => { for (const g of bentukJadi.values()) g.dispose(); bentukJadi.clear() }
