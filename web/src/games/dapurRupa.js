// Rupa Dapur Ngebul: semua benda padat digambar satu bahan yang sama, jadi murah dan senada. Yang mahal (celah gelap, bayangan kontak,
// cahaya lampu) dihitung sekali saat dapur dibuka lalu disimpan di verteks dan satu gambar kecil; tidak ada lapisan olah gambar sesudahnya.
// Verteks: color = warna + terang celah (a), sifat = [kilap, goyang, nyala, ikut warna instance]. Dipakai juga panggung Bual-bualan.
import * as THREE from 'three'

const PI = Math.PI, V = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color()
export const acakan = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
const jepit = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

// ---------- kilap dan nyala menurut warnanya, supaya daftar bagian tetap ringkas ----------
const KILAP = {}, daftar = (k, s) => s.split(' ').forEach((w) => (KILAP['#' + w] = k))
daftar(0.9, 'c9ced6 a9b9cb c9d6e3 d3dde7 e2eaf2 c2c9d2 c2cad4 dde3ea e9eff5 d5dae0 9aa3ae 7b7b8a a9b1ba ffb81f e8c04a d9a72e')
daftar(0.7, '3b3b47 5d6b7a 2b3038 1b1430 e02b2b 6fbfe2 58b8e0 d99a2b 8b929b 1d262c 3a2a22 ffffff00 eaf4f8')
daftar(0.45, '59616e 3b414c 434a55 d9c08a 58c08a 7bd6a6 2f6b4a c8432f e0302c')
const NYALA = { '#ff6a22': 0.8, '#ffa23a': 0.95, '#4aa8ff': 0.9, '#ff8a3a': 0.8, '#ffe7a0': 0.6, '#ffe7a8': 0.6, '#ffe9a8': 0.55, '#fff3b0': 0.9, '#c8ff6a': 0.9, '#ff4a3a': 0.6, '#4ade80': 0.6, '#c9371a': 0.45 }

// ---------- bentuk ----------
/** kotak bersudut miring: 24 verteks, 44 segitiga; arah permukaannya dibuat membaur sehingga sudutnya terlihat membulat */
export function rbox(w, h, d, r = 0.12) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); const b = r * 0.62, H = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [], at = {}
  for (let s = 0; s < 3; s++) for (const q of [-1, 1]) for (const a of [-1, 1]) for (const c of [-1, 1]) { const p = [0, 0, 0], n = [0, 0, 0], u = (s + 1) % 3, v = (s + 2) % 3; p[s] = q * H[s]; p[u] = a * (H[u] - b); p[v] = c * (H[v] - b); n[s] = q; const t = [0, 0, 0]; t[s] = q; t[u] = a; t[v] = c; at[s + t.join()] = pos.length / 3; pos.push(...p); nor.push(...n) }
  const k = (s, t) => at[s + t.join()], P = (i) => pos.slice(i * 3, i * 3 + 3)
  const tri = (a, b, c) => { const [p, q, r] = [P(a), P(b), P(c)], e = [0, 1, 2].map((i) => q[i] - p[i]), f = [0, 1, 2].map((i) => r[i] - p[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; n[0] * (p[0] + q[0] + r[0]) + n[1] * (p[1] + q[1] + r[1]) + n[2] * (p[2] + q[2] + r[2]) > 0 ? idx.push(a, b, c) : idx.push(a, c, b) }
  for (let s = 0; s < 3; s++) for (const q of [-1, 1]) { const u = (s + 1) % 3, v = (s + 2) % 3, f = (a, c) => { const t = [0, 0, 0]; t[s] = q; t[u] = a; t[v] = c; return k(s, t) }; tri(f(-1, -1), f(1, -1), f(1, 1)); tri(f(-1, -1), f(1, 1), f(-1, 1)) }
  for (let s = 0; s < 3; s++) { const u = (s + 1) % 3, v = (s + 2) % 3; for (const a of [-1, 1]) for (const c of [-1, 1]) { const f = (sisi, z) => { const t = [0, 0, 0]; t[s] = z; t[u] = a; t[v] = c; return k(sisi, t) }; tri(f(u, -1), f(u, 1), f(v, 1)); tri(f(u, -1), f(v, 1), f(v, -1)) } }
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) tri(k(0, [a, b, c]), k(1, [a, b, c]), k(2, [a, b, c]))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g
}
/** tabung; jumlah sisinya disamakan (8, 12, atau 24) supaya benda yang bertumpuk sepusat tidak saling menembus di sudutnya */
export const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n > 16 ? 24 : n > 9 ? 12 : n)
/** gumpalan bersegi (daun, batu, awan): tiap sisinya rata dan warnanya sedikit beda; atas = lebih terang */
export function kusut(r, warna, n = 1, { detail = 1, kasar = 0.2, terang = 0.1, gelap = 0.13 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, w = new Float32Array(p.count * 3), A = new THREE.Vector3(), B = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 1 - kasar / 2 + kasar * acakan(Math.round(V.x / r * 50) + Math.round(V.y / r * 50) * 3.1 + Math.round(V.z / r * 50) * 7.7 + n * 13); p.setXYZ(i, V.x * k, V.y * k, V.z * k) }
  g.computeVertexNormals()
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(g.attributes.normal, i); const t = B.y > 0 ? B.y * terang : B.y * gelap; C.set(warna).offsetHSL((acakan(i + n) - 0.5) * 0.018, 0, t + (acakan(i * 3 + n) - 0.5) * 0.045); for (let j = 0; j < 3; j++) C.toArray(w, (i + j) * 3) }
  g.setAttribute('color', new THREE.BufferAttribute(w, 3)); g.deleteAttribute('uv'); return g
}
/** geometri bersisi rata dari daftar segitiga [[x,y,z]×3, warna] */
export function sisiRata(tris) {
  const p = new Float32Array(tris.length * 9), n = new Float32Array(tris.length * 9), w = new Float32Array(tris.length * 9), a = new THREE.Vector3(), b = new THREE.Vector3()
  tris.forEach(([x, y, z, c], i) => { a.set(y[0] - x[0], y[1] - x[1], y[2] - x[2]); b.set(z[0] - x[0], z[1] - x[1], z[2] - x[2]); a.cross(b).normalize(); C.set(c); [x, y, z].forEach((q, j) => { p.set(q, i * 9 + j * 3); a.toArray(n, i * 9 + j * 3); C.toArray(w, i * 9 + j * 3) }) })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(w, 3)); return g
}
/** keping lantai bersudut miring, permukaannya di y = 0: 8 verteks, 10 segitiga */
export function keping(w, d, b = 0.022, sudut = null) {
  const a = sudut ?? [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], n = a.length, cx = a.reduce((t, p) => t + p[0], 0) / n, cz = a.reduce((t, p) => t + p[1], 0) / n, p = [], m = [], ix = []
  for (const [x, z] of a) { const l = Math.hypot(x - cx, z - cz), k = (l - b * 1.45) / l; p.push(cx + (x - cx) * k, 0, cz + (z - cz) * k); m.push(0, 1, 0) }
  for (const [x, z] of a) { const l = Math.hypot(x - cx, z - cz); p.push(x, -b * 0.9, z); m.push(((x - cx) / l) * 0.75, 0.66, ((z - cz) / l) * 0.75) }
  for (let i = 1; i < n - 1; i++) ix.push(0, i + 1, i); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i, j, j + n, i, j + n, i + n) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); g.setIndex(ix); return g
}

// ---------- merakit ----------
/** menyatukan verteks kembar pada geometri tanpa indeks */
function las(g) {
  const p = g.attributes.position, n = g.attributes.normal, N = p.count, c = g.attributes.color; let size = 16; while (size < N * 2) size *= 2
  const meja = new Int32Array(size).fill(-1), idx = new Uint32Array(N), asal = []; let u = 0
  const q = (a, i) => [Math.round(a.getX(i) * 8192), Math.round(a.getY(i) * 8192), Math.round(a.getZ(i) * 8192)], sama = (a, b) => { for (const at of c ? [p, n, c] : [p, n]) { if (Math.abs(at.getX(a) - at.getX(b)) > 2e-4 || Math.abs(at.getY(a) - at.getY(b)) > 2e-4 || Math.abs(at.getZ(a) - at.getZ(b)) > 2e-4) return false } return true }
  for (let i = 0; i < N; i++) { const [x, y, z] = q(p, i); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1); while (meja[h] >= 0 && !sama(asal[meja[h]], i)) h = (h + 1) & (size - 1); if (meja[h] < 0) { meja[h] = u++; asal.push(i) } idx[i] = meja[h] }
  return { asal, idx }
}
/**
 * Kehalusan menurut besarnya di layar: bola, cincin, benda putar, dan batang lengkung adalah jaring baris × kolom, jadi cukup dijarangkan.
 * titik = titik layar per petak; meleset = selisih terbesar dari lengkung aslinya (titik layar).
 */
export const ketat = { titik: 105, meleset: 0.75 }
const ruasnya = (r) => { const q = r * ketat.titik; return q < ketat.meleset * 1.2 ? 4 : Math.ceil(PI / Math.acos(1 - ketat.meleset / q)) }
function jarang(geo, skala) {
  const q = geo.parameters, t = geo.type, K = geo.userData.kisi; let b, k, nb, nk // baris, kolom, dan sasarannya
  const R = geo.boundingSphere.radius * skala
  if (K) { [b, k] = K; nk = Math.max(4, ruasnya(K[2] * skala)); nb = K[2] * skala * ketat.titik < 3.5 ? Math.max(3, Math.ceil(b * 0.62)) : b } else if (t === 'SphereGeometry') { b = q.heightSegments; k = q.widthSegments; if (q.phiLength < 6.2) return null; nk = Math.max(5, ruasnya(R)); nb = Math.max(3, Math.ceil(nk * 0.62)) } else if (t === 'LatheGeometry') { b = q.segments; k = q.points.length - 1; nk = k; if (q.phiLength < 6.2) nb = Math.max(3, Math.ceil(ruasnya(R) * (q.phiLength / (2 * PI)))); else { const n = ruasnya(R); nb = n > 12 ? b : n > 8 ? 12 : 8; if (b % nb) nb = b } } else if (t === 'TorusGeometry') { b = q.radialSegments; k = q.tubularSegments; const u = q.tube / (q.radius + q.tube); nb = Math.max(4, ruasnya(R * u)); nk = Math.max(6, Math.ceil(ruasnya(R) * (q.arc / (2 * PI)))) } else return null
  nb = Math.min(nb, b); nk = Math.min(nk, k); if ((nb === b && nk === k) || geo.attributes.position.count !== (b + 1) * (k + 1)) return null // sudah pas, atau jaringnya sudah diubah
  const asal = [], idx = [], P = geo.attributes.position, N = geo.attributes.normal, w = nk + 1, a = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3()
  for (let i = 0; i <= nb; i++) for (let j = 0; j <= nk; j++) asal.push(Math.round((i * b) / nb) * (k + 1) + Math.round((j * k) / nk))
  const tri = (x, y, z) => { a.fromBufferAttribute(P, asal[x]); c.fromBufferAttribute(P, asal[y]).sub(a); e.fromBufferAttribute(P, asal[z]).sub(a); c.cross(e); if (c.lengthSq() < 1e-16) return; e.fromBufferAttribute(N, asal[x]); a.fromBufferAttribute(N, asal[y]); e.add(a); a.fromBufferAttribute(N, asal[z]); e.add(a); c.dot(e) >= 0 ? idx.push(x, y, z) : idx.push(x, z, y) }
  for (let i = 0; i < nb; i++) for (let j = 0; j < nk; j++) { const o = i * w + j; tri(o, o + w, o + 1); tri(o + 1, o + w, o + w + 1) }
  return { asal, idx }
}
const Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3()
/**
 * Gabungkan bagian [geometri, warna, letak?, putaran?, skala?] menjadi satu geometri hemat. warna: '#rrggbb', {w, k: kilap, g: goyang, t: tinggi tempat goyangnya penuh, n: nyala, c: 1 = ikut warna instance},
 * atau null bila geometrinya sudah berwarna. Bagian besar ditaruh di belakang: hanya itu yang digambar ke peta bayangan (userData.bayang).
 */
export function rakit(parts, { celah = 1, besar = 0.2, sel = 0, skala = 1 } = {}) {
  const siap = []; let nv = 0, ni = 0
  for (const [geo, warna, p = [0, 0, 0], r = [0, 0, 0], s = 1] of parts) {
    const o = warna && typeof warna === 'object' ? warna : { w: warna }, jadi = !!geo.attributes.sifat
    let asal = null, idx = geo.index?.array; const a = geo.attributes
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    const sk = (typeof s === 'number' ? s : Math.max(...s)), jr = jadi || !idx ? null : jarang(geo, sk * skala); if (jr) ({ asal, idx } = jr)
    if (!idx) { if (a.position.count > 36) ({ asal, idx } = las(geo)); else idx = Uint32Array.from({ length: a.position.count }, (_, i) => i) }
    const M = new THREE.Matrix4().compose(P3.set(...p), Q.setFromEuler(E.set(...r)), typeof s === 'number' ? S3.set(s, s, s) : S3.set(...s)), n = asal?.length ?? a.position.count
    const R = geo.boundingSphere.radius * sk, bay = jadi ? geo.userData.bayang : null
    const kurus = geo.userData.kisi && geo.userData.kisi[2] * sk < 0.05 // mi, kabel, tangkai: bayangannya tidak terlihat
    siap.push({ kurus, a, asal, idx, M, n, o, jadi, R, bay, balik: M.determinant() < 0 }); nv += n; ni += idx.length
  }
  siap.forEach((x) => (x.urut = x.jadi ? 1 : x.R >= besar && !x.kurus ? 2 : 0)); siap.sort((x, y) => x.urut - y.urut)
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint16Array(nv * 4), sif = new Uint8Array(nv * 4), ind = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0, mulai = -1
  for (const { a, asal, idx, M, n, o, jadi, urut, balik, bay } of siap) {
    if (urut && mulai < 0) mulai = jadi && bay ? k + bay[0] : k
    N3.getNormalMatrix(M); const e = M.elements, m = N3.elements, P = a.position, B = a.normal, W = a.color, w = o.w ?? null; if (w) C.set(w)
    const kil = Math.round(255 * (o.k ?? KILAP[w] ?? 0.16)), goy = Math.round(255 * (o.g ?? 0)), nya = Math.round(255 * (o.n ?? NYALA[w] ?? 0)), v0 = v
    for (let i = 0; i < n; i++, v++) {
      const j = asal ? asal[i] : i, x = P.getX(j), y = P.getY(j), z = P.getZ(j); pos[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      const a1 = B.getX(j), b1 = B.getY(j), c1 = B.getZ(j), nx = m[0] * a1 + m[3] * b1 + m[6] * c1, ny = m[1] * a1 + m[4] * b1 + m[7] * c1, nz = m[2] * a1 + m[5] * b1 + m[8] * c1, l = 127 / (Math.hypot(nx, ny, nz) || 1); nor[v * 4] = Math.round(nx * l); nor[v * 4 + 1] = Math.round(ny * l); nor[v * 4 + 2] = Math.round(nz * l)
      if (w) { col[v * 4] = C.r * 65535; col[v * 4 + 1] = C.g * 65535; col[v * 4 + 2] = C.b * 65535 } else { col[v * 4] = jepit(W.getX(j)) * 65535; col[v * 4 + 1] = jepit(W.getY(j)) * 65535; col[v * 4 + 2] = jepit(W.getZ(j)) * 65535 }
      if (jadi) { col[v * 4 + 3] = a.color.array[j * 4 + 3]; for (let t = 0; t < 4; t++) sif[v * 4 + t] = a.sifat.array[j * 4 + t] } else { col[v * 4 + 3] = 65535; sif[v * 4] = kil; sif[v * 4 + 1] = o.t ? goy * jepit(y / o.t) : goy; sif[v * 4 + 2] = nya; sif[v * 4 + 3] = o.c ? 255 : 0 }
    }
    for (let i = 0; i < idx.length; i += 3) { ind[k++] = v0 + idx[i]; ind[k++] = v0 + idx[i + (balik ? 2 : 1)]; ind[k++] = v0 + idx[i + (balik ? 1 : 2)] }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('sifat', new THREE.BufferAttribute(sif, 4, true)); g.setIndex(new THREE.BufferAttribute(ind, 1))
  g.userData.bayang = [Math.max(0, mulai), mulai < 0 ? 0 : ni - mulai]
  if (celah) gelapkan(g, celah, sel)
  return g
}
/** hanya bagian besar yang masuk ke peta bayangan */
export function berbayang(m) {
  m.castShadow = true
  m.onBeforeShadow = (r, o, c, sc, g) => { const b = g.userData.bayang; if (b) g.setDrawRange(b[0], b[1]) }
  m.onAfterShadow = (r, o, c, sc, g) => g.setDrawRange(0, Infinity)
  return m
}

// arah-arah untuk meraba sekitar: 6 sisi dan 8 sudut kubus
const ARAH = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if ([1, 3].includes(x * x + y * y + z * z)) { const l = Math.hypot(x, y, z); ARAH.push([x / l, y / l, z / l]) }
/** celah yang terhimpit benda lain digelapkan: bendanya dicacah jadi kotak-kotak kecil, lalu tiap verteks meraba sekelilingnya */
function gelapkan(g, kuat, sel = 0, batas = null) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, ix = g.index.array; g.computeBoundingBox()
  const b = batas ?? g.boundingBox, s = sel || Math.max(0.012, Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 17), o = b.min, nx = Math.ceil((b.max.x - o.x) / s) + 3, ny = Math.ceil((b.max.y - o.y) / s) + 3, nz = Math.ceil((b.max.z - o.z) / s) + 3, kisi = new Uint8Array(nx * ny * nz)
  const isi = (x, y, z) => { const i = Math.floor((x - o.x) / s) + 1, j = Math.floor((y - o.y) / s) + 1, k = Math.floor((z - o.z) / s) + 1; if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) kisi[i + nx * (j + ny * k)] = 1 }
  for (let t = 0; t < ix.length; t += 3) {
    const A = ix[t] * 3, B = ix[t + 1] * 3, D = ix[t + 2] * 3, ax = p[A], ay = p[A + 1], az = p[A + 2], ux = p[B] - ax, uy = p[B + 1] - ay, uz = p[B + 2] - az, vx = p[D] - ax, vy = p[D + 1] - ay, vz = p[D + 2] - az
    const m = Math.min(160, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / (s * 1.1))); if (!m) continue
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) isi(ax + (ux * i + vx * j) / m, ay + (uy * i + vy * j) / m, az + (uz * i + vz * j) / m)
  }
  for (let i = 0, v = 0; i < p.length; i += 3, v += 4) {
    const X = p[i], Y = p[i + 1], Z = p[i + 2], a = n[v] / 127, d = n[v + 1] / 127, e = n[v + 2] / 127; let tutup = 0, w = 0
    for (const [q, r, u] of ARAH) {
      const k = q * a + r * d + u * e; if (k < 0.3) continue; w += k
      for (let l = 0; l < 3; l++) { const f = (l === 0 ? 1.7 : l === 1 ? 3 : 4.8) * s, x = Math.floor((X + a * s * 0.6 + q * f - o.x) / s) + 1, y = Math.floor((Y + d * s * 0.6 + r * f - o.y) / s) + 1, z = Math.floor((Z + e * s * 0.6 + u * f - o.z) / s) + 1; if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz && kisi[x + nx * (y + ny * z)]) { tutup += k * (1 - l * 0.28); break } }
    }
    c[v + 3] = c[v + 3] * jepit(1 - (kuat * 0.85 * tutup) / w, 0.22)
  }
}
/** sama, untuk seluruh dapur sekaligus */
export const gelapkanDapur = (g, D) => gelapkan(g, 0.9, 0.13, new THREE.Box3(new THREE.Vector3(-1.6, -0.2, -1.6), new THREE.Vector3(D.w + 0.6, 1.7, D.h + 0.6)))

// ---------- gambar panggangan: dilihat dari atas ----------
const TEPI = 7, RAPAT = 10
function kabur(a, w, h, r) { // tiga kali rata-rata kotak = mendekati lengkung halus
  let s = a, d = new Float32Array(a.length)
  for (let u = 0; u < 3; u++) {
    for (let y = 0; y < h; y++) { let t = 0; for (let x = -r; x <= r; x++) t += s[y * w + jepit(x, 0, w - 1)]; for (let x = 0; x < w; x++) { d[y * w + x] = t / (2 * r + 1); t += s[y * w + Math.min(w - 1, x + r + 1)] - s[y * w + Math.max(0, x - r)] } }
    if (s === a) s = new Float32Array(a.length)
    for (let x = 0; x < w; x++) { let t = 0; for (let y = -r; y <= r; y++) t += d[jepit(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { s[y * w + x] = t / (2 * r + 1); t += d[Math.min(h - 1, y + r + 1) * w + x] - d[Math.max(0, y - r) * w + x] } }
  }
  return s
}
/** R = gelap di lantai, G = gelap di atas meja, B = cahaya lampu hangat, A = dekat daratan (untuk buih). lampu: [x, z, lebar, kuat] */
export function panggang(geos, D, lampu = []) {
  const w = Math.ceil((D.w + TEPI * 2) * RAPAT), h = Math.ceil((D.h + TEPI * 2) * RAPAT), m = [0, 1, 2].map(() => new Float32Array(w * h)), X = (x) => (x + 0.5 + TEPI) * RAPAT, LAPIS = [[0.06, 0.75], [0.735, 1.35], [-0.95, 9]]
  const isi = (q, x0, y0, x1, y1, x2, y2) => { const a = Math.max(0, Math.floor(Math.min(y0, y1, y2))), b = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2))), c = Math.max(0, Math.floor(Math.min(x0, x1, x2))), d = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))), L = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(L) < 1e-6) return; for (let y = a; y <= b; y++) for (let x = c; x <= d; x++) { const px = x + 0.5, py = y + 0.5, u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / L, v = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / L; if (u >= -0.02 && v >= -0.02 && u + v <= 1.02) q[y * w + x] = 1 } }
  for (const g of geos) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (n[a * 4 + 1] < 20) continue
      const ys = [p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1]], lo = Math.min(...ys), hi = Math.max(...ys), q = [X(p[a * 3]), X(p[a * 3 + 2]), X(p[b * 3]), X(p[b * 3 + 2]), X(p[c * 3]), X(p[c * 3 + 2])]
      if (hi > LAPIS[0][0] && lo < LAPIS[0][1]) isi(m[0], ...q); if (hi > LAPIS[1][0] && lo < LAPIS[1][1] && lo > 0.3) isi(m[1], ...q); if (lo > LAPIS[2][0] && lo < 0.05) isi(m[2], ...q)
    }
  }
  const hangat = new Float32Array(lampu.length ? w * h : 0)
  for (const [lx, lz, r, k] of lampu) { const cx = X(lx), cy = X(lz), j = r * RAPAT * 2.3, rr = (r * RAPAT) ** 2, ex = new Float32Array(w); for (let x = 0; x < w; x++) ex[x] = Math.exp(-((x - cx) ** 2) / rr); for (let y = Math.max(0, Math.floor(cy - j)); y < Math.min(h, cy + j); y++) { const ey = k * Math.exp(-((y - cy) ** 2) / rr); for (let x = Math.max(0, Math.floor(cx - j)); x < Math.min(w, cx + j); x++) hangat[y * w + x] += ey * ex[x] } }
  const r1 = kabur(m[0], w, h, 2), r2 = kabur(m[0], w, h, 5), g1 = kabur(m[1], w, h, 1), g2 = kabur(m[1], w, h, 2), a1 = kabur(m[2], w, h, 4), d = new Uint8Array(w * h * 4)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    d[i * 4] = 255 * (1 - jepit(r1[i] * 0.5 + r2[i] * 0.5)); d[i * 4 + 1] = 255 * (1 - jepit(g1[i] * 0.45 + g2[i] * 0.4)); d[i * 4 + 2] = 255 * jepit(hangat[i]); d[i * 4 + 3] = 255 * jepit(a1[i])
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return { t, kotak: new THREE.Vector4(-0.5 - TEPI, -0.5 - TEPI, 1 / (D.w + TEPI * 2), 1 / (D.h + TEPI * 2)) }
}

// ---------- bahan ----------
// warna akhir: terang tidak memutih (rumus Khronos Neutral), sedikit lebih jenuh, tepi layar meredup, lalu kabut
export const AKHIR = `
uniform vec3 uKabut; uniform vec2 uJauh, uLayar;
vec3 nada(vec3 c){ float l = dot(c, vec3(.2126,.7152,.0722)); c = max(vec3(0.), mix(vec3(l), c, .96)); float x = min(c.r, min(c.g, c.b)); float o = x < .08 ? x - 6.25*x*x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24; float q = 1. - d*d/(p + d - .76); c *= q/p; return mix(c, vec3(q), 1. - 1./(.15*(p - q) + 1.)); }
vec3 akhir(vec3 c, float jauh){ c = nada(c); vec2 v = gl_FragCoord.xy*uLayar - .5; c *= 1. - dot(v, v)*.52; return mix(c, uKabut, smoothstep(uJauh.x, uJauh.y, jauh)); }`
const GELOMBANG = 'float ombak(vec2 p, float t){ return sin(p.x*.9 + t*1.1)*.5 + sin(p.y*1.3 - t*.9 + p.x*.4)*.35 + sin((p.x - p.y)*2.1 + t*1.7)*.18; }'
const VERT = `
#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 sifat; uniform float uT, uAngin; varying vec3 vN, vW; varying vec4 vC; varying vec3 vS; varying float vJ;
/*PARS*/
void main(){
  vec4 p = vec4(position, 1.); vec3 n = normal; vC = color;
  #ifdef USE_INSTANCING_COLOR
    vC.rgb *= mix(vec3(1.), instanceColor, sifat.w);
  #endif
  /*UBAH*/
  #ifdef USE_INSTANCING
    p = instanceMatrix*p; n = mat3(instanceMatrix)*n;
  #endif
  vec4 w = modelMatrix*p; n = normalize(mat3(modelMatrix)*n);
  if (sifat.y > 0.) { float a = sifat.y*uAngin; w.x += a*(sin(uT*1.5 + w.x*.6 + w.z*.4) + .4*sin(uT*3.7 + w.z*2.1))*.16; w.z += a*sin(uT*1.2 + w.x*.8)*.09; }
  vN = n; vW = w.xyz; vS = sifat.xyz; vec4 m = viewMatrix*w; vJ = -m.z; gl_Position = projectionMatrix*m;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0] = directionalShadowMatrix[0]*vec4(w.xyz + n*directionalLightShadows[0].shadowNormalBias, 1.);
  #endif
}`
const FRAG = `
#include <common>
#include <shadowmap_pars_fragment>
uniform vec3 uArah, uSinar, uLangit, uTanah, uHangat; uniform sampler2D uPeta; uniform vec4 uKotak, uSenter; uniform float uT, uAwan;
varying vec3 vN, vW; varying vec4 vC; varying vec3 vS; varying float vJ;
${AKHIR}
float bayang(){
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 s = vDirectionalShadowCoord[0].xyz; s.z += directionalLightShadows[0].shadowBias;
    if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 1.;
    vec2 e = 1./directionalLightShadows[0].shadowMapSize;
    #ifdef RINGAN
      return .5*(texture(directionalShadowMap[0], s + vec3(e.x, e.y, 0.)*.6) + texture(directionalShadowMap[0], s - vec3(e.x, e.y, 0.)*.6));
    #else
      return .25*(texture(directionalShadowMap[0], s + vec3(e.x*.6, e.y*1.5, 0.)) + texture(directionalShadowMap[0], s + vec3(-e.x*1.5, e.y*.6, 0.)) + texture(directionalShadowMap[0], s + vec3(-e.x*.6, -e.y*1.5, 0.)) + texture(directionalShadowMap[0], s + vec3(e.x*1.5, -e.y*.6, 0.)));
    #endif
  #else
    return 1.;
  #endif
}
void main(){
  #ifdef SEGI
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  #else
    vec3 N = normalize(vN);
  #endif
  vec3 A = normalize(cameraPosition - vW), c = vC.rgb; float nl = dot(N, uArah), k = vS.x, sh = nl > -.15 ? bayang() : 0.;
  vec4 p = texture2D(uPeta, (vW.xz - uKotak.xy)*uKotak.zw);
  float datar = smoothstep(.45, .85, N.y), ao = vC.a*(1. - datar*((1. - p.r)*smoothstep(.3, .04, vW.y)*.78 + (1. - p.g)*smoothstep(.1, .03, abs(vW.y - .7))*.6));
  if (uAwan > 0.) { float a = sin(vW.x*.33 + uT*.22 + sin(vW.z*.29 + uT*.05)*1.3)*sin(vW.z*.37 - uT*.13 + sin(vW.x*.21)); sh *= 1. - uAwan*smoothstep(.1, .55, a); }
  float lam = smoothstep(-.15, 1., nl); vec3 sinar = uSinar*sh*mix(.6, 1., ao), rona = mix(uTanah, uLangit, N.y*.5 + .5);
  vec3 o = c*(sinar*lam + rona*ao*mix(vec3(.82, .78, 1.), vec3(1.), ao) + uHangat*p.b*(1. + p.b*.9)*(.35 + .65*max(0., N.y))*ao);
  float sp = max(0., dot(N, normalize(uArah + A))), tepi = 1. - max(0., dot(N, A)); tepi *= tepi*tepi;
  o += (sinar*pow(sp, 8. + 90.*k*k)*k*.75 + uLangit*tepi*(.16 + .5*k)*ao)*mix(vec3(1.), c, .35);
  if (uSenter.w > 0.) { vec3 d = uSenter.xyz - vW; float q = dot(d, d); o += c*vec3(1., .8, .5)*uSenter.w*max(0., dot(N, d)/sqrt(q)*.7 + .3)*smoothstep(34., 0., q)/(1. + q*.55); }
  o = mix(o, c*1.7, vS.z*(.86 + .14*sin(uT*5. + vW.x*9. + vW.z*7.)));
  gl_FragColor = vec4(akhir(o, vJ), 1.);
  #include <colorspace_fragment>
}`
// air dan lahar: tiap segitiga satu warna, dihitung sekali per segitiga di kartu grafis
const AIR_V = `
attribute vec3 pusat; uniform float uT; uniform vec3 uDalam, uDangkal, uArah, uSinar; uniform float uPanas; varying vec3 vC; varying vec3 vW; varying float vJ;
${GELOMBANG}
void main(){
  vec3 w = (modelMatrix*vec4(position, 1.)).xyz; w.y += ombak(w.xz, uT*mix(1., .35, uPanas))*.085; vec2 q = pusat.xy; float e = .25, t = uT*mix(1., .35, uPanas), h = ombak(q, t); vec3 n = normalize(vec3(-(ombak(q + vec2(e, 0.), t) - h)*.5, 1., -(ombak(q + vec2(0., e), t) - h)*.5)); // permukaan per segitiga
  if (uPanas > .5) { float a = sin(q.x*.55 + sin(q.y*.4 + uT*.11)*1.7 + uT*.14)*sin(q.y*.62 + sin(q.x*.35)*1.4 - uT*.1) + (pusat.z - .5)*.55; vC = a > .78 ? vec3(1.5, .86, .2) : a > .3 ? mix(vec3(1.15, .3, .03), vec3(1.4, .62, .09), smoothstep(.3, .78, a)) : a > -.1 ? mix(vec3(.5, .07, .02), vec3(1., .2, .02), smoothstep(-.1, .3, a)) : mix(vec3(.085, .03, .038), vec3(.26, .045, .03), smoothstep(-.6, -.1, a)); vC *= .92 + .08*sin(uT*2. + pusat.z*40.); }
  else { float l = clamp(dot(n, uArah), 0., 1.), a = clamp(.5 + h*.42 + (pusat.z - .5)*.4, 0., 1.); vC = mix(uDalam, uDangkal, a)*(.55 + .55*l); float s = pow(max(0., dot(n, normalize(uArah + normalize(cameraPosition - w)))), 180.); vC += uSinar*(s*.9 + step(.965, fract(pusat.z*7. + uT*.13))*.16); }
  vW = w; vec4 m = viewMatrix*vec4(w, 1.); vJ = -m.z; gl_Position = projectionMatrix*m;
}`
const AIR_F = `
uniform sampler2D uPeta; uniform vec4 uKotak; uniform float uT, uPanas; uniform vec3 uLangit; varying vec3 vC; varying vec3 vW; varying float vJ;
${AKHIR}
void main(){
  vec3 o = vC; float d = texture2D(uPeta, (vW.xz - uKotak.xy)*uKotak.zw).a, g = d + sin(vW.x*3.1 + uT*1.3)*.035 + sin(vW.z*3.7 - uT*1.1)*.035;
  if (uPanas > .5) o = mix(o, vec3(.07, .03, .035), smoothstep(.16, .5, g)*.85); else o = mix(o*(1. - .35*smoothstep(.1, .6, d)), vec3(.86, .97, 1.)*(.55 + uLangit*.5), .85*step(.2, g)*step(g, .3) + .28*step(.06, g + .02*sin(uT*2.))*step(g, .085));
  gl_FragColor = vec4(akhir(o, vJ), 1.);
  #include <colorspace_fragment>
}`
// benda kecil yang melayang di udara: seluruh geraknya dihitung kartu grafis
const UDARA_V = `
attribute vec4 benih; uniform float uT, uSkala, uJenis, uPelan; uniform vec3 uUkur; varying vec3 vB; 
void main(){
  float t = uT*uPelan, a = benih.w*6.283; vec3 p;
  if (uJenis < .5) { p = vec3(benih.x*uUkur.x + sin(t*.5 + a)*.8 + sin(t*.23 + a*3.)*.5, .5 + benih.y*1.7 + sin(t*.7 + a*2.)*.35, benih.z*uUkur.z + cos(t*.4 + a)*.8); vB = vec3(pow(max(0., sin(t*1.3 + a*5.)), 2.), a, 0.); }
  else if (uJenis < 1.5) { float y = fract(benih.y - t*(.035 + .03*benih.w)); p = vec3(benih.x*uUkur.x + sin(t*.8 + a)*.7 + y*2.5, y*4.6 - .1, benih.z*uUkur.z + cos(t*.6 + a*2.)*.6); vB = vec3(smoothstep(0., .04, y)*smoothstep(1., .8, y), t*(1. + benih.w*2.) + a, 1.); }
  else { float y = fract(benih.y + t*(.06 + .07*benih.w)); p = vec3(benih.x*uUkur.x + sin(t*1.1 + a)*.5, y*4. - .5, benih.z*uUkur.z + cos(t*.9 + a)*.5); vB = vec3((1. - y)*smoothstep(0., .08, y), a, 0.); }
  vec4 m = viewMatrix*vec4(p - vec3(3., 0., 3.), 1.); gl_Position = projectionMatrix*m; gl_PointSize = uSkala*(uJenis < .5 ? .2 : uJenis < 1.5 ? .17 : .1)*(.7 + .6*benih.w)/-m.z;
}`
const UDARA_F = `
uniform vec3 uWarna; varying vec3 vB;
void main(){ vec2 q = gl_PointCoord - .5; float a; if (vB.z > .5) { float s = sin(vB.y), c = cos(vB.y); q = mat2(c, -s, s, c)*q; a = step(abs(q.x)*1.9 + abs(q.y)*(1.2 + .8*abs(sin(vB.y*.7))), .46); } else { float d = length(q)*2.; a = smoothstep(1., .0, d)*.45 + smoothstep(.42, .2, d); } if (a*vB.x < .02) discard; gl_FragColor = vec4(uWarna*(vB.z > .5 ? .8 + .3*sin(vB.y) : 1.), min(1., a)*vB.x);
  #include <colorspace_fragment>
}`

/** bahan-bahan satu layar; pengaturannya (cahaya, waktu, kabut) dipakai bersama lewat U */
export function buatRupa(ringan = false) {
  const kosong = new THREE.DataTexture(new Uint8Array([255, 255, 0, 0]), 1, 1); kosong.needsUpdate = true
  const v = (value) => ({ value }), U = { uT: v(0), uAngin: v(1), uArah: v(new THREE.Vector3(-0.35, 0.85, 0.4).normalize()), uSinar: v(new THREE.Color(1, 1, 1)), uLangit: v(new THREE.Color(0.5, 0.5, 0.6)), uTanah: v(new THREE.Color(0.3, 0.3, 0.3)), uHangat: v(new THREE.Color(0, 0, 0)), uPeta: v(kosong), uKotak: v(new THREE.Vector4(0, 0, 1, 1)), uSenter: v(new THREE.Vector4()), uAwan: v(0), uKabut: v(new THREE.Color()), uJauh: v(new THREE.Vector2(900, 1000)), uLayar: v(new THREE.Vector2(0.001, 0.001)), uSkala: v(500) }
  const padat = (vertexShader, defines = {}, uniforms = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: FRAG, vertexColors: true, lights: true, toneMapped: false, defines: ringan ? { RINGAN: 1, ...defines } : defines, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U, ...uniforms } })
  const utama = padat(VERT), lain = []
  return {
    U, utama, kosong,
    /** bahan padat yang bentuknya digerakkan kartu grafis: `ubah` mengubah p (letak) dan vC (warna); sisinya rata dengan sendirinya */
    segi(pars = '', ubah = '', uniforms = {}) { const m = padat(VERT.replace('/*PARS*/', pars).replace('/*UBAH*/', ubah), { SEGI: 1 }, uniforms); m.side = THREE.DoubleSide; lain.push(m); return m },
    cairan(dalam, dangkal, panas) { const m = new THREE.ShaderMaterial({ vertexShader: AIR_V, fragmentShader: AIR_F, toneMapped: false, uniforms: { ...U, uDalam: v(new THREE.Color(dalam)), uDangkal: v(new THREE.Color(dangkal)), uPanas: v(panas ? 1 : 0) } }); lain.push(m); return m },
    /** jenis: 0 = kunang-kunang/debu, 1 = daun jatuh, 2 = bara naik */
    udara(D, jenis, warna, n, pelan = 1) {
      const g = new THREE.BufferGeometry(), b = new Float32Array(n * 4).map((_, i) => acakan(i * 1.37 + 5)), m = new THREE.ShaderMaterial({ vertexShader: UDARA_V, fragmentShader: UDARA_F, transparent: true, depthWrite: false, toneMapped: false, blending: jenis === 1 ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { ...U, uJenis: v(jenis), uPelan: v(pelan), uWarna: v(new THREE.Color(warna)), uUkur: v(new THREE.Vector3(D.w + 6, 1, D.h + 6)) } })
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('benih', new THREE.BufferAttribute(b, 4)); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; lain.push(g, m); return o
    },
    /** pendar lembut di sekitar lampu, pengganti efek cahaya meluber yang mahal */
    pendar(titik, warna) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(titik.flat(), 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uWarna: v(new THREE.Color(warna)) }, vertexShader: 'uniform float uSkala, uT; varying float q; void main(){ vec4 m = modelViewMatrix*vec4(position, 1.); q = .9 + .1*sin(uT*2.3 + position.x*5.); gl_Position = projectionMatrix*m; gl_PointSize = uSkala*1.9/-m.z; }', fragmentShader: 'uniform vec3 uWarna, uHangat; varying float q; void main(){ float d = max(0., 1. - length(gl_PointCoord - .5)*2.); gl_FragColor = vec4(uWarna*min(1., uHangat.r*1.2), d*d*(.34 + .66*d*d)*q);\n #include <colorspace_fragment>\n }' })
      lain.push(g, m); const o = new THREE.Points(g, m); o.renderOrder = 6; return o
    },
    bersihkan() { lain.forEach((o) => o.dispose()); lain.length = 0 },
    dispose() { this.bersihkan(); utama.dispose(); kosong.dispose() },
  }
}
/** permukaan air/lahar bersegi: tiap segitiga menyimpan titik tengahnya */
export function geoCair(D, sel = 0.95) {
  const x0 = -13, x1 = D.w + 12, z0 = -15, z1 = D.h + 8, nx = Math.ceil((x1 - x0) / sel), nz = Math.ceil((z1 - z0) / sel), p = [], c = [], T = (i, j) => [x0 + (i + (acakan(i * 7 + j * 31) - 0.5) * 0.6) * sel, z0 + (j + (acakan(i * 13 + j * 17) - 0.5) * 0.6) * sel]
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = T(i, j), b = T(i + 1, j), d = T(i, j + 1), e = T(i + 1, j + 1); for (const t of (i + j) % 2 ? [[a, d, b], [b, d, e]] : [[a, d, e], [a, e, b]]) { const q = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, acakan(p.length)]; for (const [x, z] of t) { p.push(x, 0, z); c.push(...q) } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('pusat', new THREE.Float32BufferAttribute(c, 3)); return g
}
