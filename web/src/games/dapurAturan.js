// Aturan Dapur Ngebul yang dipakai browser: jalan koki sendiri, petak di depannya, dan tulisan tombolnya.
// Tanpa three.js supaya bisa diuji di Node (test/dapur.mjs). Yang menentukan hasil tetap server (src/games/dapur.rs).
export const JARI = 0.3, LAJU = 4.3, JANGKAU = 1.6, POTONG_DTK = 2.2, MATANG_DTK = 9
/** huruf kotak bahan di denah, sama dengan BAHAN di src/games/dapur_peta.rs */
export const KOTAK = { b: 'beras', a: 'ayam', t: 'telur', e: 'tempe', c: 'cabai', u: 'timun', d: 'daging', m: 'mi', s: 'sayur', h: 'tahu', i: 'ikan', p: 'pisang', l: 'lontong', r: 'kerupuk', j: 'jagung' }
/** bahan -> [[alat, hasil]]; sama dengan POTONG dan MASAK di server. T talenan, K panci, W wajan, B bakaran */
export const OLAH = {
  beras: [['K', 'nasi']], mi: [['K', 'mi_m']], ayam: [['T', 'ayam_p']], ayam_p: [['W', 'ayam_g']], telur: [['W', 'telur_c']], tempe: [['T', 'tempe_p']], tempe_p: [['W', 'tempe_g']],
  cabai: [['T', 'sambal']], timun: [['T', 'timun_p']], daging: [['T', 'daging_p']], daging_p: [['K', 'bakso'], ['B', 'sate']], sayur: [['T', 'sayur_p']], tahu: [['T', 'tahu_p']], tahu_p: [['W', 'tahu_g']],
  ikan: [['T', 'ikan_p']], ikan_p: [['B', 'ikan_b']], pisang: [['T', 'pisang_p']], pisang_p: [['W', 'pisang_g']], lontong: [['T', 'lontong_p']], kerupuk: [['W', 'kerupuk_g']], nasi: [['W', 'nasgor']], jagung: [['B', 'jagung_b']],
}
export const NAMA = {
  beras: 'beras', ayam: 'ayam', telur: 'telur', tempe: 'tempe', cabai: 'cabai', timun: 'timun', daging: 'daging', mi: 'mi', sayur: 'sawi', tahu: 'tahu', ikan: 'ikan', pisang: 'pisang', lontong: 'lontong', kerupuk: 'kerupuk', jagung: 'jagung',
  ayam_p: 'potongan ayam', tempe_p: 'irisan tempe', sambal: 'sambal', timun_p: 'irisan timun', daging_p: 'daging cincang', sayur_p: 'sawi potong', tahu_p: 'potongan tahu', ikan_p: 'ikan bersih', pisang_p: 'pisang kupas', lontong_p: 'irisan lontong',
  nasi: 'nasi', mi_m: 'mi rebus', bakso: 'bakso', ayam_g: 'ayam goreng', telur_c: 'telur ceplok', tempe_g: 'tempe goreng', tahu_g: 'tahu goreng', pisang_g: 'pisang goreng', kerupuk_g: 'kerupuk', nasgor: 'nasi goreng', sate: 'sate', ikan_b: 'ikan bakar', jagung_b: 'jagung bakar', gosong: 'gosong',
}
/** langkah membuat satu isian, dari bahan mentah: [[bahan, alat], …] */
export function langkah(f) {
  const t = []
  for (let b = f; ;) { const a = Object.entries(OLAH).find(([, v]) => v.some(([, h]) => h === b)); if (!a) return { mentah: b, t }; t.unshift([a[0], a[1].find(([, h]) => h === b)[0]]); b = a[0] }
}

/** (aktif, diperingatkan, putaran ke-, sudah berapa detik aktif); sama dengan `fase` di server */
export function fase(a, t) { const u = t - a.m, n = Math.floor(u / a.p), r = u - n * a.p; return { aktif: u >= 0 && r < a.d, awas: u > -a.w && r > a.p - a.w, n, r } }

export class Denah {
  constructor(d) {
    this.acara = d.acara; this.w = d.peta[0].length; this.h = d.peta.length; this.mulai = []
    this.c = d.peta.flatMap((r) => [...r]).map((c, i) => { if (/\d/.test(c)) { this.mulai[c - 1] = [i % this.w, Math.floor(i / this.w)]; return '.' } return c })
    this.buah = this.c.map((c) => KOTAK[c]); this.c = this.c.map((c) => (KOTAK[c] ? 'o' : c))
  }
  di(x, z) { const i = Math.round(x), j = Math.round(z); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i }
  pusat(t) { return [t % this.w, Math.floor(t / this.w)] }
  lantai(t) { return '.<>|='.includes(this.c[t] ?? '#') }
  /** boleh dilewati (jurang boleh: nanti jatuh) */
  lewat(t) { return t >= 0 && (this.lantai(t) || this.c[t] === ' ') }
  jurang(t, jam) { return this.c[t] === ' ' || (this.c[t] === '=' && fase(this.acara, jam).aktif) }
}

/** memajukan koki sendiri. s = {x, z, vx, vz, r, lesat}; mau = {x, z} arah (panjang 0..1); lain = [[x, z], …] koki lain */
export function jalan(s, mau, dt, D, jam, lain = []) {
  const k = D.acara.k, licin = k === 'licin', n = Math.ceil(dt / 0.02), h = dt / n
  for (let q = 0; q < n; q++) {
    const u = Math.min(1, Math.hypot(mau.x, mau.z)), sini = D.c[D.di(s.x, s.z)]
    let lj = LAJU * (licin ? 1.12 : 1), r = licin ? 2.9 : 16
    if (s.lesat > 0) { s.lesat -= h; lj = 11; r = 40 }
    const [tx, tz] = s.lesat > 0 ? [Math.sin(s.r), Math.cos(s.r)] : [mau.x, mau.z], f = 1 - Math.exp(-r * h)
    s.vx += (tx * lj - s.vx) * f; s.vz += (tz * lj - s.vz) * f
    let dx = s.vx, dz = s.vz
    if (sini === '<') dx -= 1.9; else if (sini === '>') dx += 1.9
    if (k === 'oleng') { const a = fase(D.acara, jam); if (a.aktif) dx += Math.sin((a.r / D.acara.d) * Math.PI) * 2.9 * (a.n % 2 ? -1 : 1) }
    for (const [ox, oz] of lain) { const ex = s.x - ox, ez = s.z - oz, d = Math.hypot(ex, ez); if (d < 0.56 && d > 0.001) { const g = (0.56 - d) * 9; dx += (ex / d) * g; dz += (ez / d) * g } }
    s.x += dx * h; s.z += dz * h
    if (u > 0.15 && !(s.lesat > 0)) { let a = Math.atan2(mau.x, mau.z) - s.r; a = Math.atan2(Math.sin(a), Math.cos(a)); s.r += a * (1 - Math.exp(-22 * h)) }
    // meja dan tembok: lingkaran didorong keluar dari kotak petaknya
    for (let p = 0; p < 2; p++) for (let j = Math.round(s.z) - 1; j <= Math.round(s.z) + 1; j++) for (let i = Math.round(s.x) - 1; i <= Math.round(s.x) + 1; i++) {
      const t = i < 0 || j < 0 || i >= D.w || j >= D.h ? -1 : j * D.w + i
      if (D.lewat(t)) continue
      const cx = Math.max(i - 0.5, Math.min(i + 0.5, s.x)), cz = Math.max(j - 0.5, Math.min(j + 0.5, s.z)), ex = s.x - cx, ez = s.z - cz, d = Math.hypot(ex, ez)
      if (d >= JARI) continue
      if (d > 1e-5) { s.x = cx + (ex / d) * JARI; s.z = cz + (ez / d) * JARI; const v = (s.vx * ex + s.vz * ez) / d; if (v < 0) { s.vx -= (v * ex) / d; s.vz -= (v * ez) / d } }
      else { s.x = i + (s.x < i ? -0.5 - JARI : 0.5 + JARI) } // tepat di dalam (seharusnya tidak pernah)
    }
  }
  return s
}

/** petak atau benda lantai di depan koki. ada(t) = petak itu bisa dipakai sekarang */
export function incar(s, D, lantai = [], ada = () => true) {
  const px = s.x + Math.sin(s.r) * 0.55, pz = s.z + Math.cos(s.r) * 0.55
  let t = -1, n = null, j = 0.72, jn = 0.75
  for (let b = Math.round(s.z) - 1; b <= Math.round(s.z) + 1; b++) for (let a = Math.round(s.x) - 1; a <= Math.round(s.x) + 1; a++) {
    if (a < 0 || b < 0 || a >= D.w || b >= D.h) continue
    const i = b * D.w + a; if (D.lewat(i) || '#G'.includes(D.c[i])) continue
    const miring = a !== Math.round(s.x) && b !== Math.round(s.z) ? 0.2 : 0
    const d = Math.hypot(px - Math.max(a - 0.5, Math.min(a + 0.5, px)), pz - Math.max(b - 0.5, Math.min(b + 0.5, pz))) + Math.hypot(a - px, b - pz) * 0.25 + miring
    if (d < j && Math.hypot(a - s.x, b - s.z) < JANGKAU) { j = d; t = i }
  }
  for (const l of lantai) { const d = Math.hypot(l.x - px, l.z - pz); if (d < jn) { jn = d; n = l } }
  return n && (t < 0 || !ada(t) || jn < 0.35) ? { n: n.id } : t >= 0 ? { t } : {}
}

const muat = (menu, isi, b) => menu.some((m) => { const r = [...m.isi]; return [...isi, b].every((x) => { const k = r.indexOf(x); return k >= 0 && r.splice(k, 1) }) })
/** tulisan tombol untuk keadaan sekarang: { ambil, kerja, lempar } ('' = tidak ada gunanya). c huruf petak, p isi petak dari view, h yang dipegang */
export function bisa({ c, buah, p = {}, h, n, menu, apar }) {
  const isi = p.b, olah = typeof h === 'string' ? OLAH[h] ?? [] : [], r = { ambil: '', kerja: '', lempar: typeof h === 'string' }
  if (h?.a) r.kerja = 'Semprot'
  if (n) { r.ambil = h ? '' : 'Pungut'; return r }
  if (!c) { r.ambil = h ? 'Letakkan' : ''; return r }
  if (p.f) return r
  const g = p.g ?? 0
  if (c === 'o') r.ambil = !h ? `Ambil ${NAMA[buah]}` : h === buah ? 'Kembalikan' : ''
  else if (c === 'P') r.ambil = !h && p.n ? 'Ambil piring' : h?.p && !h.p.length ? 'Kembalikan' : ''
  else if (c === 'D') r.ambil = !h && p.n ? 'Ambil piring kotor' : h?.k ? 'Taruh' : ''
  else if (c === 'C') { r.ambil = h?.k ? 'Rendam' : ''; if (!h && p.n) r.kerja = 'Cuci' }
  else if (c === 'X') r.ambil = typeof h === 'string' || h?.p?.length ? 'Buang' : ''
  else if (c === 'S') r.ambil = h?.p?.length ? 'Sajikan' : ''
  else if ('KWB'.includes(c)) {
    if (!isi) r.ambil = olah.some(([a]) => a === c) ? 'Masak' : ''
    else if (g >= 2) r.ambil = h ? '' : 'Bersihkan'
    else if (g >= 1) r.ambil = !h || (h.p && muat(menu, h.p, p.h)) ? `Angkat ${NAMA[p.h]}` : ''
  } else if (c === 'T') {
    if (!isi) r.ambil = olah.some(([a]) => a === 'T') ? 'Taruh' : ''
    else { r.ambil = !h || (h.p && muat(menu, h.p, isi)) ? `Ambil ${NAMA[isi] ?? ''}` : ''; if (!h && (OLAH[isi] ?? []).some(([a]) => a === 'T')) r.kerja = isi === 'cabai' ? 'Ulek' : 'Potong' }
  } else {
    if (!isi) r.ambil = h ? 'Taruh' : ''
    else if (!h) r.ambil = typeof isi === 'string' ? `Ambil ${NAMA[isi]}` : isi.a ? 'Ambil pemadam' : isi.k ? 'Ambil piring kotor' : 'Ambil piring'
    else if (typeof h === 'string' && isi.p) r.ambil = muat(menu, isi.p, h) ? 'Tata di piring' : ''
    else if (h.p && typeof isi === 'string' && muat(menu, h.p, isi)) r.ambil = 'Tata di piring'
    else r.ambil = 'Tukar'
  }
  return r
}
