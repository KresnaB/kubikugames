// Model makanan dan alat Dapur Ngebul. Tiap bahan duduk di y = 0, lebarnya sekitar 0,55 petak. Ikon untuk layar dipotret dari model yang sama.
// Periksa dari dekat setelah mengubah: bagian tidak boleh melayang, berlubang di ujung, atau bertumpuk sebidang (berkedip).
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ball, cone, torus } from './kartModels.js'
import { cyl, rakit as bake, rbox } from './dapurRupa.js'

const PI = Math.PI, R0 = [0, 0, 0]
const acak = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const sebar = (n, r, f) => Array.from({ length: n }, (_, i) => { const a = i * 2.39996, d = r * Math.sqrt((i + 0.5) / n); return f(Math.cos(a) * d, Math.sin(a) * d, i) })

// ---------- bentuk dasar ----------
/** kehalusan lengkungan: 1 di komputer, lebih kecil di HP (diatur mesin sebelum model pertama dibuat) */
export const mutu = { k: 1 }
const ruas = (n, min) => Math.max(min, Math.round(n * mutu.k))
/** batang lengkung berujung bulat: titik [x,y,z], jari-jari di sepanjangnya; tebal < 1 = pipih (daun, ikan). atas = arah tebalnya */
export function pipa(titik, jari, { seg = 14, sisi = 10, tebal = 1, atas = [0, 1, 0], tutup = false } = {}) {
  seg = ruas(seg, Math.min(seg, 3)); sisi = ruas(sisi, 5)
  const k = new THREE.CatmullRomCurve3(titik.map((p) => new THREE.Vector3(...p)), tutup), r = [].concat(jari), pos = [], nor = [], idx = [], U = new THREE.Vector3(...atas), B = new THREE.Vector3(), N = new THREE.Vector3(), q = new THREE.Vector3()
  const rr = (u) => { const a = u * (r.length - 1), i = Math.min(r.length - 2, Math.floor(a)), f = a - i; return r.length < 2 ? r[0] : r[i] + (r[i + 1] - r[i]) * f * f * (3 - 2 * f) }
  // ujungnya ditutup setengah bola: beberapa cincin yang mengecil
  const cincin = []
  if (!tutup) for (const a of [0, 0.5, 1]) cincin.push([0, Math.sin(a * PI / 2), -Math.cos(a * PI / 2)])
  for (let i = tutup ? 0 : 1; i <= (tutup ? seg : seg - 1); i++) cincin.push([i / seg, 1, 0])
  if (!tutup) for (const a of [1, 0.5, 0]) cincin.push([1, Math.sin(a * PI / 2), Math.cos(a * PI / 2)])
  for (const [u, lebar, maju] of cincin) {
    const p = k.getPointAt(u), t = k.getTangentAt(u), R = rr(u)
    B.crossVectors(t, U).normalize(); N.crossVectors(B, t).normalize(); p.addScaledVector(t, maju * R * Math.min(1, tebal * 1.5))
    for (let s = 0; s <= sisi; s++) { const a = (s / sisi) * PI * 2, c = Math.cos(a) * lebar, d = Math.sin(a) * lebar; q.copy(p).addScaledVector(B, c * R).addScaledVector(N, d * R * tebal); pos.push(q.x, q.y, q.z); q.set(0, 0, 0).addScaledVector(B, c * tebal).addScaledVector(N, d).addScaledVector(t, maju * tebal).normalize(); nor.push(q.x, q.y, q.z) }
  }
  for (let i = 0; i < cincin.length - 1; i++) for (let s = 0; s < sisi; s++) { const a = i * (sisi + 1) + s, b = a + sisi + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.userData.kisi = [cincin.length - 1, sisi, Math.max(...r)]; return g
}
/** benda putar dari irisan [[jari, tinggi], …] bawah ke atas; dari/panjang = sebagian keliling saja (0 = depan) */
export const putaran = (p, n = 24, dari = 0, panjang = PI * 2) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y)), panjang > 6.2 ? (n > 12 ? 24 : 12) : ruas(n, 8), dari, panjang)
const halus = (g) => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); const h = mergeVertices(g, 1e-4); h.computeVertexNormals(); return h }
/** gundukan pipih bertepi bebas: f(sudut) = jari-jari */
const gumpal = (f, tinggi, n = 26, bulat = 1) => { const g = putaran([[1, 0], [1.02, 0.25], [0.95, 0.6], [0.78, 0.84], [0.5, 0.96], [0, 1]], n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), d = f(a); p.setXYZ(i, x * d, p.getY(i) * tinggi * (1 - (1 - bulat) * Math.hypot(x, z)), z * d) } return halus(g) }
/** daun tipis meruncing dari titik pertama ke terakhir */
export const daun = (titik, lebar, seg = 10) => pipa(titik, [lebar * 0.18, lebar * 0.85, lebar, lebar * 0.62, 0.004], { seg, sisi: 6, tebal: 0.13 })
/** lempeng dari titik [x, y] bertebal t */
export const lempeng = (titik, t, b = 0.006) => { const s = new THREE.Shape(titik.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -t / 2) }
/** memindahkan sekumpulan bagian sekaligus */
export function grup(bagian, p = R0, r = R0, s = 1) {
  const sk = (v) => (typeof v === 'number' ? new THREE.Vector3(v, v, v) : new THREE.Vector3(...v)), mt = (p, r, s) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), sk(s)), M = mt(p, r, s)
  return bagian.map(([g, c, a = R0, b = R0, k = 1]) => { const h = g.clone().applyMatrix4(M.clone().multiply(mt(a, b, k))), u = h.userData.kisi, f = Math.cbrt(Math.abs(sk(s).x * sk(s).y * sk(s).z * sk(k).x * sk(k).y * sk(k).z)); if (u) h.userData.kisi = [u[0], u[1], u[2] * f]; return [h, c] })
}
/** menempelkan paling banyak n butiran di permukaan g, tidak berdempetan: f(letak, arah, i) -> bagian. syarat(letak, arah) menyaring tempatnya */
function tempel(g, n, f, syarat = () => true, jarak = 0.03) {
  const p = g.attributes.position, m = g.attributes.normal, q = g.index, out = [], ada = [], v = [0, 1, 2].map(() => new THREE.Vector3()), w = new THREE.Vector3(), N = q.count / 3; n = Math.ceil(n * mutu.k)
  for (let i = 0; out.length < n && i < n * 14; i++) {
    const t = Math.floor(acak(i * 1.7 + 3) * N) * 3, ix = [0, 1, 2].map((k) => q.getX(t + k)); let a = acak(i + 0.3), b = acak(i + 0.7); if (a + b > 1) { a = 1 - a; b = 1 - b }
    const di = (at) => { ix.forEach((k, j) => v[j].fromBufferAttribute(at, k)); return w.set(0, 0, 0).addScaledVector(v[0], 1 - a - b).addScaledVector(v[1], a).addScaledVector(v[2], b).toArray() }
    const P = di(p), M = di(m)
    if (!syarat(P, M) || ada.some((e) => Math.hypot(e[0] - P[0], e[1] - P[1], e[2] - P[2]) < jarak)) continue
    ada.push(P); out.push(f(P, M, i))
  }
  return out
}
const arah = (n) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize())); return [e.x, e.y, e.z] }
const ATAS = (p, n) => n[1] > -0.1

// ---------- makanan ----------
const KARUNG = [[0, 0], [0.17, 0], [0.225, 0.04], [0.245, 0.14], [0.215, 0.25], [0.13, 0.325], [0.085, 0.35], [0.1, 0.385], [0.14, 0.43], [0.125, 0.435], [0.07, 0.4], [0, 0.4]]
/** karung terikat; isi = warna isinya */
export const karung = (c, isi = '#fffdf2', tali = '#b0342c') => [[putaran(KARUNG, 20), c, R0, R0, [1, 1, 0.88]], [torus(0.092, 0.018, 7, 18), tali, [0, 0.35, 0], [PI / 2, 0, 0], [1, 0.9, 1]], [ball(0.1, 14, 8), isi, [0, 0.4, 0], R0, [1, 0.42, 0.9]]]
const gPaha = () => pipa([[-0.2, 0.13, 0], [-0.1, 0.155, 0], [0.03, 0.17, 0], [0.13, 0.2, 0], [0.2, 0.225, 0]], [0.09, 0.158, 0.145, 0.085, 0.045], { seg: 16, sisi: 16, tebal: 0.94 })
const paha = (c, t, ujung = c) => [[gPaha(), c], [pipa([[0.18, 0.217, 0], [0.33, 0.27, 0]], [0.028, 0.026], { seg: 4, sisi: 8 }), t], [ball(0.042, 10, 8), t, [0.345, 0.295, 0.018]], [ball(0.042, 10, 8), t, [0.36, 0.262, -0.016]], [torus(0.045, 0.014, 6, 14), ujung, [0.195, 0.223, 0], [0, PI / 2, -0.34]]]
const remah = (g, n, c, r = 0.017) => tempel(g, n, (p, m, i) => [ball(r * (0.7 + acak(i) * 0.7), 6, 5), c[i % c.length], p, [acak(i) * 3, i, 0], [1.3, 0.8, 1]], ATAS)
const gTelur = () => putaran(Array.from({ length: 11 }, (_, i) => { const t = PI - (i / 10) * PI; return [0.105 * Math.sin(t) * (1 - 0.13 * Math.cos(t)), 0.138 * Math.cos(t)] }), 18)
/** irisan bundar yang rebah bersandar berurutan; menapak di y = 0 */
const irisan = (n, r, t, kulit, isi, { miring = 0.62, jarak = 0.085, biji = null } = {}) => Array.from({ length: n }, (_, i) => { const p = [(i - (n - 1) / 2) * jarak, r * Math.sin(miring) + (t / 2) * Math.cos(miring), (i % 2 ? 0.018 : -0.014)]; return grup([[cyl(r, r, t, 22), kulit], [cyl(r * 0.9, r * 0.9, t + 0.008, 20), isi], ...(biji ? Array.from({ length: 7 }, (_, k) => [ball(0.011, 5, 4), biji, [Math.cos(k * 0.9) * r * 0.45, t / 2 + 0.003, Math.sin(k * 0.9) * r * 0.45], [0, -k * 0.9, 0], [1.8, 0.5, 0.8]]) : [])], p, [0, 0, miring]) }).flat()
/** kubus bertumpuk: lima di bawah, tiga di atasnya */
const tumpuk = (c, c2, s = 0.145, hias = null) => [[0, 0, 0], [0.145, 0.03, 0], [-0.14, 0.045, 0], [0.04, -0.14, 0], [-0.03, 0.15, 0], [-0.07, -0.05, 1], [0.085, -0.03, 1], [0.01, 0.09, 1]].flatMap(([x, z, y], i) => { const p = [x, s * 0.47 + y * s * 0.9, z], r = [0, i * 1.1, 0], k = 0.9 + acak(i) * 0.15; return [[rbox(s, s * 0.94, s, s * 0.17, 2), i % 2 ? c : c2, p, r, k], ...(hias ? grup(hias(s, i), p, r, k) : [])] })
const miTali = (n, c, R, r, liar, tinggi) => Array.from({ length: n }, (_, i) => { const a0 = acak(i) * 6, q = R * (0.62 + 0.38 * acak(i + 20)); return [pipa(Array.from({ length: 11 }, (_, k) => { const a = a0 + (k / 11) * PI * 2, d = q * (1 + liar * Math.sin(a * 3 + i * 2)); return [Math.cos(a) * d + (acak(i + 5) - 0.5) * 0.09, r + (i / n) * tinggi * (1 - 0.45 * (q / R)) + Math.sin(a * 2 + i) * 0.016 * (1 + liar), Math.sin(a) * d + (acak(i + 9) - 0.5) * 0.09] }), r, { seg: 30, sisi: 6, tutup: true }), c[i % c.length]] })
const tempeBlok = (w, h, d, c, biji, n) => [[rbox(w, h, d, 0.03, 2), c], ...sebar(n, 0.5, (x, z, i) => [ball(0.027, 8, 6), biji[i % biji.length], [x * w * 0.84, h / 2 - 0.002, z * d * 0.84], [0, i * 1.3, 0], [1.25, 0.34, 0.85]])]
const tempeIris = (c, c2, biji) => [-0.15, -0.01, 0.13].flatMap((x, i) => grup([...tempeBlok(0.27, 0.055, 0.3, i % 2 ? c : c2, biji, 10)], [x, 0.085, (i - 1) * 0.012], [0, (i - 1) * 0.06, 0.42]))
const cabe = (x, z, r, l = 1) => grup([[pipa([[0.19, 0.045, 0], [0.08, 0.05, 0.012], [-0.06, 0.042, 0.005], [-0.19, 0.022, -0.045]], [0.03, 0.046, 0.036, 0.022, 0.006], { seg: 12 }), '#e0241b'], [ball(0.034, 10, 8), '#3d8b2e', [0.2, 0.046, 0], R0, [0.75, 1, 1]], [pipa([[0.21, 0.046, 0], [0.26, 0.055, 0], [0.3, 0.08, 0.012]], [0.013, 0.011], { seg: 5, sisi: 6 }), '#4f9a3a']], [x, 0, z], [0, r, 0], l)
function ikan(c, perut, sirip, { garis = null, mata = '#fffdf5' } = {}) {
  const J = [0.04, 0.1, 0.135, 0.13, 0.095, 0.05, 0.03], X = [-0.3, -0.24, -0.14, -0.02, 0.1, 0.19, 0.25], j = (x) => { for (let i = 1; i < X.length; i++) if (x <= X[i]) return J[i - 1] + ((J[i] - J[i - 1]) * (x - X[i - 1])) / (X[i] - X[i - 1]); return 0.03 }, T = 0.5
  const z = (x, y) => T * Math.sqrt(Math.max(0, j(x) ** 2 - y * y)), alur = (x, w, c, a = 0.8) => [pipa([-a, -a / 2, 0, a / 2, a].map((k) => { const y = k * j(x), xx = x + k * 0.03; return [xx, y, z(xx, y) + 0.002] }), w, { seg: 8, sisi: 6, atas: [0, 0, 1], tebal: 0.6 }), c]
  // dibuat berdiri menghadap +z, lalu direbahkan supaya rupanya terlihat dari atas
  return grup([
    [pipa(X.map((x) => [x, 0, 0]), J, { seg: 20, sisi: 16 }), c, R0, R0, [1, 1, T]],
    [pipa(X.slice(0, 6).map((x) => [x, -0.03 - 0.02 * (x > -0.28), 0]), J.slice(0, 6).map((r) => r * 0.72), { seg: 16, sisi: 14 }), perut, [0, 0, 0], R0, [1, 1, T * 1.02]],
    [lempeng([[0.22, 0.02], [0.37, 0.13], [0.345, 0.0], [0.37, -0.13], [0.22, -0.02]], 0.018), sirip], [lempeng([[-0.14, 0.11], [-0.04, 0.2], [0.07, 0.165], [0.1, 0.085]], 0.014), sirip], [lempeng([[-0.02, -0.1], [0.05, -0.165], [0.09, -0.09]], 0.014), sirip],
    [lempeng([[0, 0], [0.1, 0.035], [0.09, -0.04]], 0.01), sirip, [-0.1, -0.015, z(-0.1, 0) + 0.006], [0, -0.25, -0.3]],
    alur(-0.165, 0.007, sirip, 0.7), [ball(0.027, 10, 8), mata, [-0.225, 0.028, z(-0.225, 0.028) - 0.004], R0, [1, 1, 0.5]], [ball(0.015, 8, 6), '#1b1430', [-0.228, 0.028, z(-0.225, 0.028) + 0.007], R0, [1, 1, 0.5]],
    ...(garis ? [-0.08, 0.005, 0.085].map((x) => alur(x, 0.0125, garis)) : []),
  ], [0, 0.072, 0], [-PI / 2, 0, 0])
}
const BUSUR = [[-0.21, 0, 0.07], [-0.13, 0, -0.03], [0, 0, -0.075], [0.13, 0, -0.03], [0.21, 0, 0.07]]
const gPisang = (r) => pipa(BUSUR.map(([x, , z]) => [x, r * 0.96, z]), [r * 0.4, r * 0.95, r, r * 0.95, r * 0.4], { seg: 16, sisi: 10 })
const sisir = () => [-0.52, -0.14, 0.24].flatMap((r, i) => grup([[gPisang(0.052), i % 2 ? '#ffdf4d' : '#f8cf30'], [ball(0.022, 8, 6), '#5a3b18', [0.216, 0.05, 0.085]], [pipa([[-0.2, 0.05, 0.055], [-0.235, 0.062, 0.12]], [0.024, 0.02], { seg: 4, sisi: 8 }), '#b9b23a']].map(([g, c, p = R0]) => [g, c, [p[0] + 0.235, p[1], p[2] - 0.12]]), [-0.2, i * 0.022, 0.1], [0, r, 0])).concat([[ball(0.04, 10, 8), '#7a5a28', [-0.205, 0.075, 0.1], R0, [1, 0.9, 1]]])
const jagung = (c, hitam) => {
  const J = (x) => 0.088 * (x < -0.1 ? Math.sqrt(Math.max(0.05, 1 - ((-0.1 - x) / 0.17) ** 2)) : 1 - (x + 0.1) * 0.12), b = []
  for (let i = 0; i < 12; i++) for (let k = 0; k < 11; k++) { const x = -0.245 + i * 0.033, a = ((k + (i % 2) / 2) / 11) * PI * 2, r = J(x); if (Math.cos(a) > -0.75) b.push([ball(0.0225, 6, 5), hitam && acak(i * 11 + k) > 0.6 ? '#6b3c12' : (i + k) % 3 ? c[0] : c[1], [x, 0.1 + Math.cos(a) * r, Math.sin(a) * r], [a, 0, 0], [0.82, 0.62, 1.12]]) }
  const h = [[0.24, 0], [0.17, 0.95], [0.17, -0.95], [0.09, 0.45], [0.09, -0.45]].map(([y, s], i) => [daun([[0.1, 0.085, s * 0.065], [0.2, y * 0.62, s * 0.12], [0.31, y * 0.5, s * 0.15], [0.43, 0.02 + (i === 0) * 0.06, s * 0.13]], 0.075), i % 2 ? '#8ccb52' : '#6fb23e'])
  return [[pipa([[-0.25, 0.1, 0], [-0.1, 0.1, 0], [0.16, 0.1, 0]], [0.04, 0.08, 0.076], { seg: 10, sisi: 12 }), c[1]], ...b, ...h, [pipa([[0.14, 0.1, 0], [0.24, 0.1, 0]], [0.045, 0.03], { seg: 4, sisi: 8 }), '#cfe08a']].map((v) => [v[0], v[1], v[2] ?? R0, v[3], v[4]]).map(([g, w, p, r, s]) => [g, w, [p[0] - 0.05, p[1], p[2]], r, s])
}
const gGunung = () => gumpal((a) => 0.245 + 0.012 * Math.sin(a * 3 + 1) + 0.009 * Math.sin(a * 5), 0.19, 28)
const gunung = (c, c2, n = 70) => { const g = gGunung(); return [[g, c], ...tempel(g, n, (p, m, i) => [ball(0.017, 6, 4), i % 3 ? c : c2, p, [acak(i) - 0.5, i, acak(i + 9) * 0.8], [1.75, 0.8, 0.8]], ATAS)] }
const sawi = () => [-0.62, 0.62, -0.3, 0.3, 0].flatMap((r, i) => { const t = 0.045 + i * 0.012; return grup([[pipa([[-0.26, 0.055, 0], [-0.12, t, 0], [0.04, t + 0.02, 0]], [0.03, 0.05, 0.026], { seg: 8, sisi: 8, tebal: 0.55 }), i % 2 ? '#f0f9dc' : '#dff0bf'], [gumpal((a) => 0.115 + 0.01 * Math.sin(a * 6), 0.045, 22), i % 2 ? '#3f9a30' : '#4fae3a', [0.13, t + 0.005, 0], [0, 0, 0.13], [1.3, 1, 0.92]], [pipa([[0.01, t + 0.028, 0], [0.12, t + 0.05, 0], [0.24, t + 0.052, 0]], [0.014, 0.01, 0.005], { seg: 6, sisi: 6 }), '#bfe095']], [0, 0, 0], [0, r * 0.75, 0]) }).concat([[ball(0.046, 12, 8), '#e3f1c6', [-0.24, 0.05, 0], R0, [0.9, 0.9, 1.25]]])

/** id -> fungsi bagian-bagian model */
const MODEL = {
  beras: () => [...karung('#e9d6ab'), [putaran([[0.249, 0.07], [0.252, 0.14], [0.235, 0.215]], 10, -0.62, 1.24), '#d2432f', R0, R0, [1, 1, 0.9]], [putaran([[0.254, 0.11], [0.2545, 0.165]], 8, -0.36, 0.72), '#fff3d6', R0, R0, [1, 1, 0.905]], ...sebar(9, 0.07, (x, z, i) => [ball(0.014, 6, 4), '#ffffff', [x, 0.44 - (x * x + z * z) * 3, z], [0, i, 0.3], [1.7, 0.8, 0.8]])],
  /** beras yang sedang ditanak: butirannya mengambang di air */
  beras_air: () => sebar(64, 0.25, (x, z, i) => [ball(0.018, 6, 4), i % 3 ? '#ffffff' : '#f1ecdc', [x, 0.05 + acak(i) * 0.03, z], [0, i * 1.7, acak(i) * 0.5], [1.7, 0.8, 0.8]]),
  ayam: () => paha('#f6b9a4', '#fff1e0', '#f9cdbb'),
  ayam_p: () => [[0, 0.01, 0, 1], [0.16, 0.05, 0.4, 0.95], [-0.15, 0.07, 1.2, 1], [0.05, -0.15, 2.1, 0.9], [-0.01, 0.17, 2.8, 0.85], [0.02, -0.01, 0.9, 0.95, 0.095]].flatMap(([x, z, r, s, y = 0]) => grup([[gumpal((a) => 0.105 + 0.02 * Math.cos(a * 2) + 0.008 * Math.sin(a * 3), 0.1, 20), r > 1 ? '#f6b9a4' : '#f0a892'], [pipa([[-0.06, 0.098, 0.02], [0, 0.104, 0], [0.06, 0.096, 0.015]], [0.007, 0.01, 0.005], { seg: 6, sisi: 6, tebal: 0.5 }), '#ffe0d2']], [x, y, z], [0, r, 0], s)),
  ayam_g: () => [...paha('#c9772b', '#f4dfc0', '#a85a1b'), ...remah(gPaha(), 70, ['#e5a049', '#a85a1b', '#d98c35'])],
  telur: () => [[-0.13, 0.05, 0.5, '#f2c9a2'], [0.12, 0.09, 2.2, '#fbeadb'], [0.02, -0.13, -0.3, '#efbf94']].map(([x, z, r, c]) => [gTelur(), c, [x, 0.103, z], [PI / 2, 0, r]]),
  telur_c: () => [[gumpal((a) => 0.245 + 0.026 * Math.sin(a * 3 + 0.5) + 0.018 * Math.sin(a * 5 + 2), 0.02, 40, 0.6), '#d9983c'], [gumpal((a) => 0.222 + 0.026 * Math.sin(a * 3 + 0.5) + 0.018 * Math.sin(a * 5 + 2), 0.046, 40), '#fffdf6'], [ball(0.092, 20, 12), '#ffb01c', [0.01, 0.045, 0], R0, [1, 0.55, 1]], [ball(0.018, 8, 6), '#fff6d8', [-0.03, 0.09, 0.03], R0, [1.5, 0.5, 1]]],
  tempe: () => grup(tempeBlok(0.46, 0.15, 0.32, '#f1e5ca', ['#cfae74', '#dcc08c'], 26), [0, 0.075, 0]).concat([-1, 1].flatMap((s) => [-0.15, -0.05, 0.06, 0.16].map((x, i) => [ball(0.026, 8, 6), i % 2 ? '#cfae74' : '#dcc08c', [x, 0.05 + (i % 2) * 0.04, s * 0.158], [0, 0, i], [1.2, 0.85, 0.34]]))),
  tempe_p: () => tempeIris('#f1e5ca', '#e8d8b4', ['#cfae74', '#dcc08c']), tempe_g: () => tempeIris('#c8823a', '#b36d27', ['#e9b765', '#8f4f17']),
  cabai: () => [...cabe(-0.01, -0.1, 0.25), ...cabe(0.02, 0.02, -0.12, 1.05), ...cabe(-0.02, 0.13, 0.2, 0.95), ...cabe(0, 0.05, 0.9, 0.9).map(([g, c]) => [g, c, [0, 0.07, 0]])],
  sambal: () => [[putaran([[0, 0], [0.12, 0], [0.135, 0.02], [0.2, 0.085], [0.212, 0.11], [0.2, 0.12], [0.18, 0.105], [0.1, 0.05], [0, 0.045]], 24), '#77747c'], [gumpal((a) => 0.172 + 0.006 * Math.sin(a * 7), 0.055, 24), '#d2301c', [0, 0.072, 0]], ...sebar(22, 0.14, (x, z, i) => [ball(0.014 + acak(i) * 0.008, 6, 5), ['#f4562c', '#ffe1a0', '#b31f12'][i % 3], [x, 0.128 - (x * x + z * z) * 0.9, z], [0, i, 0], [1.3, 0.7, 1]])],
  timun: () => { const g = pipa([[-0.21, 0.085, 0.02], [0, 0.09, -0.02], [0.21, 0.085, 0.02]], [0.06, 0.086, 0.06], { seg: 16, sisi: 16 }); return [[g, '#4b9a3c'], ...[-1.1, -0.35, 0.4, 1.15].map((a) => [pipa([[-0.17, 0.085 + Math.cos(a) * 0.072, 0.015 + Math.sin(a) * 0.072], [0, 0.09 + Math.cos(a) * 0.083, -0.02 + Math.sin(a) * 0.083], [0.17, 0.085 + Math.cos(a) * 0.072, 0.015 + Math.sin(a) * 0.072]], [0.003, 0.008, 0.003], { seg: 10, sisi: 5 }), '#a5d680']), [pipa([[0.25, 0.085, 0.03], [0.3, 0.1, 0.04]], [0.016, 0.012], { seg: 3, sisi: 6 }), '#7a9a3c'], ...tempel(g, 14, (p, m, i) => [ball(0.008, 5, 4), '#3a7d2e', p], ATAS)] },
  timun_p: () => irisan(5, 0.115, 0.032, '#3f8f34', '#dcf3ba', { biji: '#b9dd8e' }),
  daging: () => [[gumpal((a) => 0.235 + 0.035 * Math.cos(a * 2) + 0.022 * Math.sin(a * 3), 0.105, 32), '#ffe6da'], [gumpal((a) => 0.208 + 0.033 * Math.cos(a * 2) + 0.022 * Math.sin(a * 3), 0.1, 32), '#cb3540', [0.008, 0.016, 0.008]], ...[[[-0.13, 0.112, 0.03], [-0.04, 0.118, -0.02], [0.05, 0.118, 0.01]], [[-0.02, 0.118, 0.08], [0.06, 0.116, 0.06], [0.14, 0.108, 0.07]], [[0.02, 0.116, -0.09], [0.09, 0.115, -0.05], [0.16, 0.107, -0.05]]].map((t) => [pipa(t, [0.004, 0.011, 0.003], { seg: 8, sisi: 6, tebal: 0.45 }), '#ffc1b6']), [cyl(0.042, 0.042, 0.03, 16), '#fff3e6', [-0.13, 0.108, -0.06]], [cyl(0.022, 0.022, 0.034, 12), '#e9a79a', [-0.13, 0.108, -0.06]]],
  daging_p: () => tumpuk('#c6303a', '#d84d52', 0.135, (s) => [[rbox(s * 1.01, s * 0.13, s * 1.01, 0.006), '#ffd0c4', [0, s * 0.12, 0]]]),
  sate: () => [-0.14, 0, 0.14].flatMap((z, k) => grup([[pipa([[-0.34, 0.06, 0], [0.3, 0.06, 0]], [0.012, 0.011], { seg: 4, sisi: 6 }), '#e5c58c'], ...[-0.15, -0.04, 0.07, 0.17].flatMap((x, i) => [[rbox(0.1, 0.105, 0.115, 0.036, 2), (i + k) % 2 ? '#8f4a24' : '#763616', [x, 0.06, 0], [i * 0.5, 0, 0.05]], [pipa([[x - 0.02, 0.112, -0.035], [x + 0.01, 0.116, 0.035]], 0.0075, { seg: 4, sisi: 5, tebal: 0.5 }), '#3a1a0a']])], [0, 0, z], [0, (k - 1) * 0.05, 0])),
  bakso: () => [[-0.1, -0.09, 0], [0.11, -0.09, 0], [-0.11, 0.11, 0], [0.1, 0.11, 0], [0, 0.01, 1]].flatMap(([x, z, y], i) => { const g = ball(0.102, 18, 13); return [[g, i % 2 ? '#b8998a' : '#ab8a7a', [x, 0.1 + y * 0.14, z]], ...tempel(g, 7, (p, m, n) => [ball(0.008, 5, 4), '#8a6a5c', [p[0] + x, p[1] + 0.1 + y * 0.14, p[2] + z]], ATAS)] }),
  mi: () => miTali(11, ['#ffd457', '#f3bf33', '#f9ca45'], 0.2, 0.021, 0.05, 0.17), mi_m: () => miTali(13, ['#ffe391', '#f5cd62', '#fbd878'], 0.22, 0.019, 0.17, 0.16),
  sayur: sawi, sayur_p: () => sebar(15, 0.19, (x, z, i) => i % 4 === 3 ? [[pipa([[-0.04, 0, 0], [0.04, 0.01, 0]], [0.026, 0.024], { seg: 3, sisi: 8, tebal: 0.6 }), '#e6f5c8', [x, 0.03 + acak(i) * 0.07, z], [0, i * 1.3, 0]]] : [[gumpal((a) => 0.062 + 0.014 * Math.sin(a * 2 + i) + 0.006 * Math.sin(a * 5), 0.026, 14), i % 2 ? '#4fae3a' : '#3f9a30', [x, 0.01 + acak(i) * 0.085, z], [(acak(i) - 0.5) * 0.9, i, (acak(i + 3) - 0.5) * 0.9]]]).flat(),
  tahu: () => [[rbox(0.25, 0.19, 0.3, 0.032, 3), '#fff6da', [-0.135, 0.095, 0.01], [0, 0.06, 0]], [rbox(0.25, 0.19, 0.3, 0.032, 3), '#fbedc6', [0.135, 0.095, -0.01], [0, -0.05, 0]]], tahu_p: () => tumpuk('#fff6da', '#f8eac0', 0.145),
  tahu_g: () => tumpuk('#d99a3a', '#c98a2c', 0.15, (s, i) => [...(i % 3 === 1 ? [[rbox(s * 0.74, s * 0.05, s * 0.74, 0.004), '#fbe7b8', [0, s * 0.46, 0]]] : sebar(6, s * 0.4, (x, z, k) => [ball(0.01, 5, 4), k % 2 ? '#eebb5c' : '#a9661c', [x, s * 0.47, z], R0, [1.4, 0.6, 1]]))]),
  ikan: () => ikan('#6f9fc4', '#e4eef5', '#4d7fa8'), ikan_p: () => ikan('#a9c9de', '#f7efea', '#86adc8', { garis: '#e5867c' }), ikan_b: () => ikan('#a05f2a', '#c98a48', '#6b3a18', { garis: '#2c170b', mata: '#f0dcc0' }),
  pisang: sisir, pisang_p: () => [-0.13, 0, 0.13].map((z, i) => [gPisang(0.05), i % 2 ? '#fff6cc' : '#fbeeb4', [0, 0, z + 0.01], [0, (i - 1) * 0.1, 0]]),
  pisang_g: () => [-0.14, 0, 0.14].flatMap((z, i) => grup([[gPisang(0.062), i % 2 ? '#dd9a35' : '#cf8a2c'], ...remah(gPisang(0.062), 24, ['#f3c25f', '#b8741f'], 0.015)], [0, 0, z + 0.01], [0, (i - 1) * 0.1, 0])),
  lontong: () => [[pipa([[-0.22, 0.095, 0], [-0.12, 0.1, 0], [0.12, 0.1, 0], [0.22, 0.095, 0]], [0.07, 0.1, 0.1, 0.07], { seg: 12, sisi: 16 }), '#5c9a45'], ...[-1, 1].flatMap((s) => [[lempeng([[0, -0.07], [0.1, -0.085], [0.12, 0], [0.1, 0.085], [0, 0.07]], 0.022), '#477f35', [s * 0.235, 0.085, 0], [PI / 2, 0, s > 0 ? 0 : PI]], [torus(0.1, 0.0115, 6, 20), '#efe3b4', [s * 0.12, 0.1, 0], [0, PI / 2, 0]]]), ...[-1.1, -0.4, 0.3, 1].map((a) => [pipa([[-0.19, 0.098 + Math.cos(a) * 0.09, Math.sin(a) * 0.09], [0, 0.1 + Math.cos(a) * 0.099, Math.sin(a) * 0.099], [0.19, 0.098 + Math.cos(a) * 0.09, Math.sin(a) * 0.09]], 0.005, { seg: 8, sisi: 5 }), '#7db863'])],
  lontong_p: () => irisan(4, 0.118, 0.062, '#b7d897', '#fffdf2', { miring: 0.55, jarak: 0.115 }),
  kerupuk: () => [[0, 0, 0], [0.03, 0.02, 1], [-0.02, 0.03, 2], [0.02, -0.02, 3], [0.16, 0.13, 0], [-0.15, 0.12, 0]].map(([x, z, y], i) => [gumpal((a) => 0.15 + 0.008 * Math.sin(a * 4 + i), 0.026, 24), ['#f7c6a6', '#efb08e', '#fad4ba'][i % 3], [x, y * 0.027, z], [0, i, 0]]),
  // kerupuk putih yang keriting
  kerupuk_g: () => [[-0.03, 0, 0.1, 0], [0.05, 0.05, -0.06, 0.55]].flatMap(([x, y, z, m], i) => grup([[pipa(Array.from({ length: 42 }, (_, k) => { const a = (k / 42) * PI * 2, d = 0.155 + 0.05 * Math.cos(a * 7); return [Math.cos(a + 0.18 * Math.sin(a * 7)) * d, 0.035 + 0.014 * Math.sin(a * 5), Math.sin(a + 0.18 * Math.sin(a * 7)) * d] }), 0.029, { seg: 70, sisi: 6, tutup: true }), i ? '#fff8ea' : '#ffeed2'], [pipa(Array.from({ length: 20 }, (_, k) => { const a = (k / 20) * PI * 2, d = 0.066 + 0.026 * Math.cos(a * 4); return [Math.cos(a) * d, 0.045, Math.sin(a) * d] }), 0.029, { seg: 30, sisi: 6, tutup: true }), i ? '#fff3dd' : '#ffe8c4']], [x, y, z], [-m, i, 0])),
  nasi: () => gunung('#ffffff', '#efeee4'),
  nasgor: () => [...gunung('#db8d38', '#bb6a23'), ...tempel(gGunung(), 20, (p, m, i) => [i % 3 === 0 ? ball(0.021, 8, 6) : rbox(0.036, 0.022, 0.03, 0.006), ['#58b843', '#e0382a', '#ffdb63'][i % 3], p, [acak(i), i, 0]], (p, m) => m[1] > 0.3)],
  jagung: () => jagung(['#ffd53f', '#f4be25']), jagung_b: () => jagung(['#eeb034', '#d98f20'], true),
  gosong: () => [...sebar(8, 0.17, (x, z, i) => [new THREE.IcosahedronGeometry(0.095 + acak(i) * 0.03, 1), i % 2 ? '#2a2326' : '#191413', [x, 0.07 + (i < 3) * 0.08, z], [i, i * 2, 0], [1, 0.85, 1.1]]), ...sebar(6, 0.14, (x, z, i) => [ball(0.014, 6, 5), i % 2 ? '#ff6a2a' : '#ffb04a', [x, 0.185 - (x * x + z * z) * 2.2, z]])],
}
export const ADA_MODEL = Object.keys(MODEL)
const simpan = {}
export const geoBahan = (id) => (simpan[id] ??= bake((MODEL[id] ?? MODEL.gosong)()))

const ALAS = 0.032 // tinggi cekungan piring
/** jarak antar piring yang ditumpuk */
export const TUMPUK = 0.042
const PIRING = (c = '#f7f9fc', pita = '#3f7fd0') => [[putaran([[0, 0], [0.15, 0], [0.17, 0.012], [0.29, 0.056], [0.302, 0.066], [0.29, 0.07], [0.19, 0.036], [0.165, ALAS], [0, ALAS]], 36), c], [putaran([[0.283, 0.0725], [0.247, 0.0595]], 36), pita]]
const KOTOR = (n) => Array.from({ length: Math.min(n, 5) }, (_, i) => grup([...PIRING('#e9dfc9', '#a8977a'), ...(i === Math.min(n, 5) - 1 ? [[gumpal((a) => 0.1 + 0.025 * Math.sin(a * 3) + 0.014 * Math.sin(a * 5), 0.016, 22), '#a8602a', [0.03, ALAS - 0.002, 0.02]], [gumpal((a) => 0.045 + 0.012 * Math.sin(a * 2), 0.014, 14), '#c93a22', [-0.1, ALAS - 0.002, -0.05]], [pipa([[-0.1, 0.055, 0.07], [0.03, 0.06, 0.11]], [0.016, 0.014], { seg: 3, sisi: 7 }), '#fff3e0'], [ball(0.026, 8, 6), '#fff3e0', [0.045, 0.068, 0.1]], [ball(0.026, 8, 6), '#fff3e0', [0.04, 0.058, 0.128]], ...sebar(8, 0.13, (x, z, k) => [ball(0.011, 5, 4), k % 2 ? '#fffdf2' : '#4fae3a', [x, ALAS + 0.012, z]])] : [])], [(acak(i) - 0.5) * 0.05, i * TUMPUK, (acak(i + 7) - 0.5) * 0.05])).flat()
const APAR = () => [[putaran([[0, 0], [0.11, 0], [0.122, 0.015], [0.122, 0.31], [0.105, 0.37], [0.06, 0.41], [0.04, 0.42], [0, 0.42]], 22), '#e02b2b'], [cyl(0.126, 0.126, 0.03, 22), '#2b2b33', [0, 0.03, 0]], [putaran([[0.1245, 0.12], [0.1245, 0.26]], 10, -0.75, 1.5), '#fff6df'], [putaran([[0.1265, 0.2], [0.1265, 0.24]], 8, -0.55, 1.1), '#e02b2b'], [cyl(0.034, 0.04, 0.06, 12), '#c9ced6', [0, 0.44, 0]], [rbox(0.075, 0.05, 0.075, 0.014), '#3a3a44', [0, 0.485, 0]], [rbox(0.22, 0.022, 0.05, 0.008), '#2b2b33', [-0.1, 0.5, 0], [0, 0, -0.12]], [rbox(0.2, 0.022, 0.05, 0.008), '#d9413a', [-0.1, 0.55, 0], [0, 0, 0.2]], [cyl(0.024, 0.024, 0.014, 12), '#fffdf5', [0, 0.485, 0.043], [PI / 2, 0, 0]], [pipa([[0.03, 0.48, 0], [0.12, 0.47, 0.01], [0.175, 0.38, 0.02], [0.155, 0.24, 0.03], [0.15, 0.17, 0.035]], 0.017, { seg: 14, sisi: 8 }), '#22222a'], [cyl(0.02, 0.034, 0.11, 12), '#22222a', [0.149, 0.12, 0.037]]]
/** letak isi di piring menurut banyaknya: [x, z, skala] */
const TATA = [[[0, 0, 0.86]], [[-0.1, -0.03, 0.7], [0.11, 0.05, 0.62]], [[0, -0.1, 0.66], [-0.12, 0.08, 0.54], [0.13, 0.075, 0.5]], [[-0.1, -0.09, 0.56], [0.115, -0.08, 0.5], [-0.115, 0.1, 0.5], [0.105, 0.11, 0.48]]]
const gPiring = {}
/** geometri satu benda dari view: "ayam" | {p:[…]} | {k:n} | {a:1} */
export function geoBenda(b) {
  if (typeof b === 'string') return geoBahan(b)
  const k = JSON.stringify(b)
  if (gPiring[k]) return gPiring[k]
  if (b.a) return (gPiring[k] = bake(APAR()))
  if (b.k) return (gPiring[k] = bake(KOTOR(b.k)))
  const isi = b.p, t = TATA[Math.min(4, isi.length) - 1] ?? []
  const urut = [...isi].sort((x, y) => (y.startsWith('nas') ? 1 : 0) - (x.startsWith('nas') ? 1 : 0)) // nasi selalu di belakang
  return (gPiring[k] = bake([...PIRING(), ...urut.flatMap((id, i) => { const [x, z, s] = t[i] ?? [0, 0, 0.5]; return grup(MODEL[id](), [x, ALAS, z], R0, s) })]))
}

// ---------- alat: dipakai di dapurnya (dapurTema.js) dan sebagai ikon ----------
export const PISAU = () => [[lempeng([[-0.02, -0.045], [0.2, -0.045], [0.245, 0.0], [0.2, 0.03], [-0.02, 0.036]], 0.008, 0.003), '#e9eff5'], [lempeng([[-0.02, -0.049], [0.2, -0.049], [0.225, -0.028], [-0.02, -0.032]], 0.0045, 0.002), '#ffffff'], [rbox(0.15, 0.05, 0.034, 0.014, 2), '#4a2f24', [-0.09, 0.008, 0]], ...[-0.12, -0.06].map((x) => [cyl(0.008, 0.008, 0.04, 8), '#d9c08a', [x, 0.01, 0], [PI / 2, 0, 0]])]
export const ALAT = {
  T: () => [[rbox(0.82, 0.065, 0.62, 0.03, 2), '#dcaa68', [0, 0.034, 0]], [rbox(0.7, 0.012, 0.5, 0.005), '#e9bd80', [0, 0.064, 0]], ...[-0.14, 0.02, 0.15].map((z, i) => [rbox(0.5 - i * 0.1, 0.004, 0.008, 0.002), '#cf9a58', [0.03 * i, 0.0705, z]]), [cyl(0.032, 0.032, 0.014, 14), '#8a5f34', [-0.34, 0.063, -0.24]], ...grup(PISAU(), [0.17, 0.082, 0.235], [PI / 2, 0, 0.12])],
  K: () => [[putaran([[0, 0], [0.27, 0], [0.295, 0.02], [0.32, 0.3], [0.345, 0.312], [0.345, 0.33], [0.315, 0.33], [0.3, 0.3], [0.278, 0.05], [0, 0.045]], 30), '#a9b9cb'], [putaran([[0.3005, 0.06], [0.3115, 0.18]], 30), '#c9d6e3'], [cyl(0.303, 0.3, 0.012, 28), '#6fbfe2', [0, 0.235, 0]], ...[-1, 1].map((s) => [pipa([[s * 0.315, 0.25, -0.075], [s * 0.4, 0.262, -0.055], [s * 0.4, 0.262, 0.055], [s * 0.315, 0.25, 0.075]], 0.02, { seg: 10, sisi: 8 }), '#33333e'])],
  W: () => [[putaran([[0, 0], [0.12, 0.004], [0.25, 0.055], [0.345, 0.14], [0.385, 0.2], [0.392, 0.214], [0.376, 0.214], [0.33, 0.15], [0.24, 0.074], [0.12, 0.028], [0, 0.022]], 32), '#3b3b47'], [putaran([[0.3935, 0.2135], [0.384, 0.221], [0.3745, 0.2135]], 32), '#7b7b8a'], [cyl(0.262, 0.25, 0.008, 28), '#d99a2b', [0, 0.085, 0]], ...grup([[pipa([[0.36, 0.19, 0], [0.46, 0.235, 0]], [0.026, 0.022], { seg: 3, sisi: 8 }), '#5a5a68'], [pipa([[0.45, 0.232, 0], [0.56, 0.27, 0], [0.68, 0.29, 0]], [0.03, 0.036, 0.03], { seg: 6, sisi: 10 }), '#9a6434']], R0, [0, -0.5, 0]), [pipa([[-0.3, 0.19, 0.24], [-0.37, 0.225, 0.3], [-0.42, 0.225, 0.2], [-0.37, 0.195, 0.12]], 0.016, { seg: 10, sisi: 7 }), '#5a5a68']],
  B: () => [...[-1, 1].flatMap((s) => [[rbox(0.84, 0.19, 0.05, 0.016), '#4f454e', [0, 0.095, s * 0.325]], [rbox(0.05, 0.19, 0.7, 0.016), '#4f454e', [s * 0.395, 0.095, 0]]]), [rbox(0.78, 0.05, 0.64, 0.01), '#2c2428', [0, 0.03, 0]], ...Array.from({ length: 24 }, (_, i) => [new THREE.IcosahedronGeometry(0.06 + acak(i) * 0.025, 0), ['#ff6a22', '#2e2629', '#c9371a', '#ffa23a', '#3a3034'][i % 5], [-0.31 + (i % 6) * 0.124, 0.075 + acak(i + 4) * 0.02, -0.22 + Math.floor(i / 6) * 0.148], [i, i * 2, 0]]), ...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => [cyl(0.0115, 0.0115, 0.68, 6), '#c2cad4', [i * 0.086, 0.2, 0], [PI / 2, 0, 0]]), ...[-1, 1].map((s) => [cyl(0.013, 0.013, 0.8, 6), '#9aa3ae', [0, 0.19, s * 0.25], [0, 0, PI / 2]])],
}
export const geoAlat = (k) => (simpan['alat' + k] ??= bake(ALAT[k]()))
let studio = null
const ikon = {}
/** gambar kecil (data URL) bahan, piring, alat ('T','K','W','B'), atau geometri lain */
export function ikonBenda(b, geo = null, { dekat = 1, putar = 0.5 } = {}) {
  const k = typeof b === 'string' ? b : JSON.stringify(b)
  if (ikon[k]) return ikon[k]
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false)
    const s = new THREE.Scene(), l = new THREE.DirectionalLight('#fff6e6', 2.6); l.position.set(2, 4, 3); s.add(l, new THREE.HemisphereLight('#ffffff', '#b9a48c', 1.9))
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })); s.add(m)
    studio = { r, s, m, c: new THREE.PerspectiveCamera(24, 1, 0.1, 20), t: 0 }
  }
  const { r, s, m, c } = studio, g = geo ?? (b.length === 1 ? geoAlat(b) : geoBenda(b)); m.geometry = g; m.rotation.y = putar
  g.computeBoundingSphere(); const { center, radius } = g.boundingSphere, d = (radius / Math.sin((12 * PI) / 180)) * 1.02 * dekat, p = center.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), putar)
  c.position.set(p.x, p.y + d * 0.68, p.z + d * 0.74); c.lookAt(p); r.render(s, c); ikon[k] = r.domElement.toDataURL()
  clearTimeout(studio.t); studio.t = setTimeout(() => { studio.r.dispose(); studio.r.forceContextLoss(); studio.m.material.dispose(); studio = null }, 4000)
  return ikon[k]
}
