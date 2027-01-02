// Gaya low poly Seruduk!: tiap sisi benda satu warna. Cahaya, bayangan lembut, dan kabut dihitung SEKALI saat benda dirakit lalu disimpan
// sebagai warna verteks, jadi GPU tidak menghitung lampu untuk dekor dan seluruh dekor satu arena cukup satu kali gambar.
import * as THREE from 'three'

const PI = Math.PI, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Color(), D = new THREE.Color()
export const acakan = (bibit) => (a = 0, b = 1) => { bibit = (bibit * 16807) % 2147483647; return a + (b - a) * (bibit / 2147483647) }
const derau = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }

// ---------- bentuk bersisi ----------
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)
export const kubus = (w, h, d) => new THREE.BoxGeometry(w, h, d)
export const tabung = (a, b, h, n = 7, terbuka = false) => new THREE.CylinderGeometry(a, b, h, n, 1, terbuka)
export const kerucut = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n)
export const cincin = (r, t, a = 5, b = 12, arc = PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc)
export const putar = (titik, n = 9) => new THREE.LatheGeometry(titik.map((q) => new THREE.Vector2(...q)), n)
/** geser tiap titik sedikit (titik yang sama bergeser sama, jadi tidak ada celah): batu, tajuk, pulau */
export function kusut(g, kuat, bibit = 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = Math.round(p.getX(i) * 1e3) / 1e3, y = Math.round(p.getY(i) * 1e3) / 1e3, z = Math.round(p.getZ(i) * 1e3) / 1e3; p.setXYZ(i, x + (derau(x, y, z + bibit) - 0.5) * kuat * 2, y + (derau(y, z, x + bibit) - 0.5) * kuat * 2, z + (derau(z, x, y + bibit) - 0.5) * kuat * 2) } return g }
/** lempeng bersudut banyak dari titik [x, y] */
export const lempeng = (titik, tebal) => new THREE.ExtrudeGeometry(new THREE.Shape(titik.map((q) => new THREE.Vector2(...q))), { depth: tebal, bevelEnabled: false }).translate(0, 0, -tebal / 2)

/**
 * Pengumpul segitiga. Bagian: [bentuk, warna, letak?, putaran?, ukuran?, pilihan?]
 * warna: '#rgb' | ['#bawah', '#atas'] (gradasi menurut tinggi bagian) | { w: warna, atas: '#salju', n: 0.5 } (sisi yang menghadap ke atas berwarna lain)
 * pilihan: { pijar: 0..1 menyala sendiri, tepi: false tanpa garis tepi, ke: [fase, ayun, naik, denyut] gerakan di GPU }
 */
export class Rakit {
  /** cahaya: { arah, matahari, langit, tanah } ; kabut: { warna, dari, sampai } ; kaki: tinggi alas untuk gelap di dasar */
  constructor({ cahaya = null, kabut = null, garis = 0, derau: d = 0.07 } = {}) { this.c = cahaya; this.k = kabut; this.garis = garis; this.d = d; this.pos = []; this.nor = []; this.war = []; this.ger = []; this.n = 0; this.antre = null }
  /** kerjakan bagian yang mengantre paling lama `ms`; benar kalau sudah habis */
  kerja(ms) { const t = performance.now(), a = this.antre; this.antre = null; while (a?.length) { this.tambah(...a.pop()); if (performance.now() - t > ms) break } this.antre = a; return !a?.length }
  taruh(bagian, x = 0, y = 0, z = 0, ry = 0, s = 1, ke = null, redup = 0.3, tinggiRedup = 2.2) {
    const induk = new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.setScalar(s))
    for (const [geo, warna, p = [0, 0, 0], r = [0, 0, 0], sk = 1, o = {}] of bagian) {
      M.compose(P.set(...p), Q.setFromEuler(E.set(...r)), typeof sk === 'number' ? S.setScalar(sk) : S.set(...sk)).premultiply(induk)
      this.tambah(geo, warna, M, { ke, ...o }, y, redup, tinggiRedup * s)
    }
    return this
  }
  tambah(geo, warna, m, { pijar = 0, tepi = true, ke = null }, dasar = 0, redup = 0, tinggiRedup = 1) {
    if (this.antre) { this.antre.push([geo, warna, m.clone(), { pijar, tepi, ke }, dasar, redup, tinggiRedup]); return }
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, h = this.garis && tepi ? (geo.index ? g : geo).attributes.normal : null, n = p.count
    const w = new Float32Array(n * 3), balik = m.determinant() < 0, nm = new THREE.Matrix3().getNormalMatrix(m); let lo = Infinity, hi = -Infinity
    for (let i = 0; i < n; i++) { P.fromBufferAttribute(p, i).applyMatrix4(m).toArray(w, i * 3); lo = Math.min(lo, P.y); hi = Math.max(hi, P.y) }
    const grad = Array.isArray(warna) ? warna.map((x) => new THREE.Color(x)) : null, dua = !grad && typeof warna === 'object', rata = new THREE.Color(grad ? '#fff' : dua ? warna.w : warna), atas = dua ? new THREE.Color(warna.atas) : null
    const jauh = this.k && !pijar, [f = 0, ay = 0, na = 0, de = 0] = ke ?? []
    for (let i = 0; i < n; i += 3) {
      const o = i * 3, a = o, b = o + (balik ? 6 : 3), c = o + (balik ? 3 : 6)
      A.set(w[b] - w[a], w[b + 1] - w[a + 1], w[b + 2] - w[a + 2]); B.set(w[c] - w[a], w[c + 1] - w[a + 1], w[c + 2] - w[a + 2]); N.crossVectors(A, B); const luas = N.length(); if (luas < 1e-9) continue; N.divideScalar(luas)
      const cx = (w[a] + w[b] + w[c]) / 3, cy = (w[a + 1] + w[b + 1] + w[c + 1]) / 3, cz = (w[a + 2] + w[b + 2] + w[c + 2]) / 3
      if (grad) C.copy(grad[0]).lerp(grad[1], hi > lo ? (cy - lo) / (hi - lo) : 0); else C.copy(dua && N.y > (warna.n ?? 0.5) ? atas : rata)
      if (!pijar) C.multiplyScalar(1 + (derau(cx, cy, cz) - 0.5) * 2 * this.d)
      if (redup && !pijar) C.multiplyScalar(1 - redup * Math.max(0, 1 - (cy - dasar) / tinggiRedup)) // makin ke dasar makin teduh
      if (this.c && !pijar) { const q = this.c, t = Math.max(0, N.dot(q.arah)), u = N.y * 0.5 + 0.5; D.copy(q.tanah).lerp(q.langit, u); D.r += q.matahari.r * t; D.g += q.matahari.g * t; D.b += q.matahari.b * t; C.multiply(D) }
      else if (pijar) C.multiplyScalar(pijar)
      if (jauh) { const e = (Math.hypot(cx, cz) - this.k.dari) / (this.k.sampai - this.k.dari); if (e > 0) C.lerp(this.k.warna, Math.min(1, e)) }
      for (const v of [a, b, c]) { this.pos.push(w[v], w[v + 1], w[v + 2]); this.nor.push(N.x, N.y, N.z); this.war.push(C.r, C.g, C.b); this.ger.push(f, ay, na, de) }
      this.n += 3
      if (h) { // garis tepi: kulit luar yang dibalik, ikut dalam satu gambar dengan badannya
        const G = this.garis; C.multiplyScalar(0.2); C.lerp(D.set('#1a1030'), 0.45)
        for (const v of [a, c, b]) { P.fromBufferAttribute(h, v / 3).applyMatrix3(nm).normalize(); this.pos.push(w[v] + P.x * G, w[v + 1] + P.y * G, w[v + 2] + P.z * G); this.nor.push(0, 0, 0); this.war.push(C.r, C.g, C.b); this.ger.push(f, ay, na, de) }
        this.n += 3
      }
    }
    if (g !== geo) g.dispose()
  }
  jadi({ normal = true, gerak = false } = {}) {
    this.kerja(Infinity)
    const g = new THREE.BufferGeometry(), q = new Uint16Array(this.war.length)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3))
    if (normal) { const b = new Int8Array(this.nor.length); this.nor.forEach((x, i) => (b[i] = Math.round(x * 127))); g.setAttribute('normal', new THREE.BufferAttribute(b, 3, true)) }
    this.war.forEach((x, i) => (q[i] = Math.min(65535, Math.max(0, Math.round((x / 4) * 65535))))); g.setAttribute('color', new THREE.BufferAttribute(q, 3, true)) // dibagi 4: yang menyala boleh lebih terang dari putih
    if (gerak) g.setAttribute('gerak', new THREE.BufferAttribute(new Float32Array(this.ger), 4))
    this.pos = this.nor = this.war = this.ger = null
    return g
  }
}

// ---------- bahan ----------
const AKHIR = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`
/** dekor: warnanya sudah jadi, GPU tinggal menempel. Ayunan, naik-turun, dan denyut cahaya dihitung di verteks. */
export const bahanLatar = (jam) => new THREE.ShaderMaterial({ uniforms: { jam }, vertexShader: `
  attribute vec3 color; attribute vec4 gerak; uniform float jam; varying vec3 w;
  void main() { vec3 p = position; float f = gerak.x; w = color * 4.0 * (1.0 + gerak.w * sin(jam * 2.6 + f * 1.7));
    p.x += sin(jam * 1.3 + f + p.z * 0.15) * gerak.y; p.z += cos(jam * 1.1 + f) * gerak.y * 0.6; p.y += sin(jam * 1.5 + f) * gerak.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: `varying vec3 w; void main() { gl_FragColor = vec4(w, 1.0); ${AKHIR} }` })

/** permukaan bersisi yang bergelombang (laut, sungai, lautan awan, lahar). pulau: [x, z, jari-jari] untuk buih di tepinya */
export function permukaan(jam, { dalam, dangkal, buih, jauh, tinggi = 0.5, laju = 1, alir = [0, 0], pijar = 0, sel = 2, luas = 112, pulau = [], dari = 20, sampai = 52, lebarBuih = 0.9, y = -12, arah }) {
  const n = Math.round(luas / sel), p = [], t = [], acak = acakan(77), titik = []
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = (j - n / 2 + (i % 2 ? 0.25 : -0.25) + acak(-0.16, 0.16)) * sel, z = (i - n / 2 + acak(-0.16, 0.16)) * sel; let d = 99; for (const [a, b, r] of pulau) d = Math.min(d, Math.hypot(x - a, z - b) - r); titik.push([x, z, d]) }
  const s = (q) => { p.push(q[0], 0, q[1]); t.push(q[2]) }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = titik[i * (n + 1) + j], b = titik[i * (n + 1) + j + 1], c = titik[(i + 1) * (n + 1) + j], d = titik[(i + 1) * (n + 1) + j + 1]; if (i % 2) { s(a); s(c); s(b); s(b); s(c); s(d) } else { s(a); s(c); s(d); s(a); s(d); s(b) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('tepi', new THREE.BufferAttribute(new Float32Array(t), 1))
  const W = (w) => ({ value: new THREE.Color(w) })
  const mat = new THREE.ShaderMaterial({ uniforms: { jam, bentuk: { value: new THREE.Vector4(laju, tinggi, lebarBuih, pijar) }, batas: { value: new THREE.Vector2(dari, sampai) }, dalam: W(dalam), dangkal: W(dangkal), buih: W(buih), jauh: W(jauh), arah: { value: arah }, alir: { value: new THREE.Vector2(...alir) } }, vertexShader: `
    attribute float tepi; uniform float jam; uniform vec2 alir; uniform vec4 bentuk; varying vec3 q; varying float d; flat varying float h;
    void main() { vec3 p = position; vec2 a = p.xz - alir * jam; float s = jam * bentuk.x;
      h = sin(a.x * 0.42 + s) * 0.45 + sin(a.y * 0.55 - s * 0.8 + a.x * 0.2) * 0.35 + sin((a.x + a.y) * 1.1 + s * 1.3) * 0.2; p.y += h * bentuk.y; q = p; d = tepi;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: `
    uniform vec3 dalam, dangkal, buih, jauh, arah; uniform vec4 bentuk; uniform vec2 batas; uniform float jam; varying vec3 q; varying float d; flat varying float h;
    void main() { vec3 n = normalize(cross(dFdx(q), dFdy(q))); if (n.y < 0.0) n = -n; float c = dot(n, arah);
      ${pijar ? `float k = smoothstep(-0.35, 0.5, h + (c - 0.7) * 1.2); vec3 w = mix(dalam, dangkal, k) * mix(0.72, 1.0, step(0.34, k)); w += buih * pow(k, 4.0) * bentuk.w;`
    : 'vec3 w = mix(dalam, dangkal, clamp((c - 0.45) * 1.5 + h * 0.28, 0.0, 1.0)); w += buih * 0.5 * smoothstep(0.93, 1.0, c) * step(0.45, h);'}
      float b = d + sin(q.x * 1.3 + q.z * 1.7 + jam * 1.4) * 0.22 + sin(jam * 0.9) * 0.18;
      w = mix(w, buih, max(1.0 - step(bentuk.z, b), 0.55 * step(bentuk.z * 1.9, b) * (1.0 - step(bentuk.z * 2.35, b))));
      w = mix(w, jauh, smoothstep(batas.x, batas.y, length(q.xz)));
      gl_FragColor = vec4(w, 1.0); ${AKHIR} }` })
  const m = new THREE.Mesh(g, mat); m.position.y = y; m.frustumCulled = false; m.renderOrder = -1
  return m
}

/** titik-titik cahaya dan butiran udara dalam satu gambar; semua geraknya dihitung GPU. Titik: { p: [x,y,z], w, b: besar, v: [vx,vy,vz]?, kotak: [x,y,z]?, kedip?, kuat? } */
export function cahayaTitik(jam, angin, daftar, tambah = true) {
  const n = daftar.length, p = new Float32Array(n * 3), w = new Float32Array(n * 3), v = new Float32Array(n * 3), k = new Float32Array(n * 3), s = new Float32Array(n * 3)
  daftar.forEach((d, i) => { p.set(d.p, i * 3); C.set(d.w).multiplyScalar(d.kuat ?? 1).toArray(w, i * 3); v.set(d.v ?? [0, 0, 0], i * 3); k.set(d.kotak ?? [0, 0, 0], i * 3); s.set([d.b, d.kedip ?? 0, d.v && !d.lurus ? 1 : 0], i * 3) })
  const g = new THREE.BufferGeometry(); for (const [nama, a] of [['position', p], ['color', w], ['v', v], ['kotak', k], ['s', s]]) g.setAttribute(nama, new THREE.BufferAttribute(a, 3))
  const mat = new THREE.ShaderMaterial({ uniforms: { jam, angin, skala: { value: 600 } }, transparent: true, depthWrite: false, blending: tambah ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: `
    attribute vec3 color, v, kotak, s; uniform float jam, skala; uniform vec2 angin; varying vec3 w; varying float a;
    void main() { vec3 p = position + v * jam; float f = position.x * 3.1 + position.z * 1.7;
      if (s.z > 0.5) { p.x += sin(jam * 0.9 + f) * 0.7 + angin.x; p.z += cos(jam * 0.7 + f) * 0.6 + angin.y; }
      if (kotak.x > 0.0) p.x = mod(p.x + kotak.x, 2.0 * kotak.x) - kotak.x; if (kotak.z > 0.0) p.z = mod(p.z + kotak.z, 2.0 * kotak.z) - kotak.z; if (kotak.y > 0.0) p.y = mod(p.y + 11.0, kotak.y) - 11.0;
      w = color; a = 1.0 - s.y * (0.5 + 0.5 * sin(jam * (2.0 + fract(f) * 3.0) + f * 5.0));
      vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = s.x * skala / -q.z; }`, fragmentShader: `
    varying vec3 w; varying float a; void main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0; if (d > 1.0) discard; ${tambah ? 'float k = (1.0 - d); gl_FragColor = vec4(w * k * k * k * a, 1.0);' : 'gl_FragColor = vec4(w, a * (1.0 - smoothstep(0.55, 1.0, d)));'}\n#include <colorspace_fragment>\n }` })
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 3
  return m
}

/** satu contoh tiap bahan latar: dikompilasi di awal dan dibiarkan hidup, supaya ganti arena tidak pernah mengompilasi shader */
export function contohBahan(jam) {
  const g = new THREE.Group(), o = { dalam: '#000', dangkal: '#000', buih: '#000', jauh: '#000', arah: new THREE.Vector3(0, 1, 0), luas: 4 }, angin = { value: new THREE.Vector2() }, t = [{ p: [0, -40, 0], w: '#000', b: 0.1 }]
  g.add(permukaan(jam, o), permukaan(jam, { ...o, pijar: 1 }), cahayaTitik(jam, angin, t, true), cahayaTitik(jam, angin, t, false)); return g
}

/** bahan hewan dan benda: satu lampu + cahaya tepi, tanpa tekstur. Garis tepinya (normal nol) tidak ikut disinari. */
export function bahanTubuh(tepi = { value: new THREE.Color('#fff') }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (s) => {
    s.uniforms.tepi = tepi
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float garis;').replace('#include <beginnormal_vertex>', 'garis = step(dot(normal, normal), 0.25);\nvec3 objectNormal = mix(normal, vec3(0.0, 1.0, 0.0), garis);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tepi; varying float garis;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4.0;')
      .replace('#include <opaque_fragment>', `float rim = 1.0 - max(0.0, dot(normal, normalize(vViewPosition))); vec3 li = outgoingLight / max(diffuseColor.rgb, vec3(0.004)); outgoingLight = diffuseColor.rgb * mix(li, vec3(dot(li, vec3(0.34))), 0.65) * 1.14 + (tepi * 0.4 + diffuseColor.rgb) * rim * rim * rim * 0.5; if (garis > 0.5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'seruduk-tubuh'
  return m
}
