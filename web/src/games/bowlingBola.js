// Desain bola bowling: semuanya digambar dengan kode di peta silinder (2:1). Menambah desain = menambah satu baris di BOLA.
const PI = Math.PI
const kanvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })] }
let bibit = 1
const acak = (a = 0, b = 1) => { bibit = (bibit * 16807) % 2147483647; return a + (b - a) * (bibit / 2147483647) }

// derau halus yang menyambung di sisi kiri dan kanan
function derau(n) { bibit = n * 7919 + 13; const g = Array.from({ length: 64 * 33 }, () => acak()); return (u, v, f) => { const X = u * f, Y = v * f * 0.5, x = Math.floor(X), y = Math.floor(Y), s = (t) => t * t * (3 - 2 * t), a = s(X - x), b = s(Y - y), q = (i, j) => g[(((i % f) + f) % f) % 64 + ((((j % 33) + 33) % 33) * 64)]; return (q(x, y) * (1 - a) + q(x + 1, y) * a) * (1 - b) + (q(x, y + 1) * (1 - a) + q(x + 1, y + 1) * a) * b } }
const fbm = (d, u, v, f = 4) => (d(u, v, f) * 8 + d(u, v, f * 2) * 4 + d(u, v, f * 4) * 2 + d(u, v, f * 8)) / 15
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
function campur(l, t) { t = Math.min(0.9999, Math.max(0, t)) * (l.length - 1); const i = Math.floor(t), f = t - i, a = l[i], b = l[i + 1]; return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * f) }
/** warnai tiap titik: f(u, v, [x,y,z] di bola) -> [r,g,b] */
function titik(x, W, H, f) {
  const im = x.createImageData(W, H), d = im.data
  for (let j = 0, k = 0; j < H; j++) { const v = (j + 0.5) / H, t = v * PI, st = Math.sin(t), y = Math.cos(t); for (let i = 0; i < W; i++, k += 4) { const u = (i + 0.5) / W, p = u * 2 * PI, c = f(u, v, [-Math.cos(p) * st, y, Math.sin(p) * st]); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255 } }
  x.putImageData(im, 0, 0)
}
const marmer = (...w) => (x, W, H, n) => { const d = derau(n), l = w.map(rgb); titik(x, W, H, (u, v) => { const a = fbm(d, u, v), b = fbm(d, u + a * 0.4, v + a * 0.7, 3); return campur(l, Math.abs(Math.sin((b * 3.1 + a * 1.4) * PI))) }) }
// gambar di semua sambungan: kiri, tengah, kanan
const ulang = (x, W, f) => { for (const o of [-W, 0, W]) { x.save(); x.translate(o, 0); f(); x.restore() } }
// lingkaran di permukaan bola tampak lonjong di peta: melebar mendekati kutub
const bulat = (x, W, H, u, v, r, w) => ulang(x, W, () => { x.fillStyle = w; x.beginPath(); x.ellipse(u * W, v * H, (r * H) / Math.max(0.2, Math.sin(v * PI)), r * H, 0, 0, 7); x.fill() })
const sisi = (() => { const g = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, g); return [[0, 1, g], [0, 1, -g], [0, -1, g], [0, -1, -g], [1, g, 0], [1, -g, 0], [-1, g, 0], [-1, -g, 0], [g, 0, 1], [g, 0, -1], [-g, 0, 1], [-g, 0, -1]].map((p) => p.map((a) => a / l)) })()
const teks = (x, W, H, u, v, s, t, w, st = '900') => { x.fillStyle = w; x.font = `${st} ${s * H}px "Helvetica Neue", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, u * W, v * H) }
/** wajah di dua sisi bola: f(x) digambar di kotak -1..1 */
const wajah = (x, W, H, f) => { for (const u of [0.25, 0.75]) { x.save(); x.translate(u * W, H * 0.56); x.scale(H * 0.25, H * 0.25); f(x); x.restore() } }
const el = (x, a, b, r, s, w, p = 0) => { x.fillStyle = w; x.beginPath(); x.ellipse(a, b, r, s, p, 0, 7); x.fill() }

/** id: [nama, gambar, sifat bahan] */
export const BOLA = {
  rubi: ['Rubi', marmer('#3a0208', '#a50d1c', '#ff5a52', '#7a0613')],
  samudra: ['Samudra', marmer('#03143d', '#0b4fae', '#7fe3ff', '#0a2f7d')],
  zamrud: ['Zamrud', marmer('#02301f', '#0b8a53', '#a8ffcf', '#04553a')],
  galaksi: ['Galaksi', (x, W, H, n) => { const d = derau(n), l = ['#05030f', '#1a0b45', '#6a1fa8', '#ff6ad5', '#ffe9c9'].map(rgb); titik(x, W, H, (u, v) => { const a = fbm(d, u, v), pita = Math.exp(-(((v - 0.5 - Math.sin(u * 2 * PI) * 0.16) / 0.15) ** 2)); return campur(l, 0.12 + pita * (a * 1.5 - 0.15)) }); for (let i = 0; i < 420; i++) bulat(x, W, H, acak(), acak(0.04, 0.96), acak(0.0015, 0.005), `rgba(255,255,255,${acak(0.4, 1)})`) }, { nyala: 0.35 }],
  lava: ['Lava', (x, W, H, n) => { const d = derau(n), l = ['#fff2a0', '#ff9a1a', '#e22b05', '#3a0c06', '#17100f', '#0d0a0a'].map(rgb); titik(x, W, H, (u, v) => campur(l, Math.abs(fbm(d, u, v, 5) - 0.5) * 9)) }, { nyala: 1, kasar: 0.5 }],
  es: ['Es Kutub', (x, W, H, n) => { const d = derau(n), l = ['#ffffff', '#d6f6ff', '#8fd8f5', '#3f9fd6'].map(rgb); titik(x, W, H, (u, v) => campur(l, Math.min(1, Math.abs(fbm(d, u, v, 6) - 0.5) * 6))) }, { kasar: 0.05 }],
  emas: ['Emas', (x, W, H, n) => { const d = derau(n), l = ['#c98a1e', '#ffd667', '#ffe9a6'].map(rgb); titik(x, W, H, (u, v) => campur(l, fbm(d, u, v, 8))) }, { logam: 1, kasar: 0.18 }],
  disko: ['Bola Disko', (x, W, H) => { x.fillStyle = '#5b6070'; x.fillRect(0, 0, W, H); const b = 18; for (let j = 0; j < b; j++) { const n = Math.max(4, Math.round(36 * Math.sin(((j + 0.5) / b) * PI))); for (let i = 0; i < n; i++) { const a = acak(); x.fillStyle = a < 0.08 ? '#ff8ad8' : a < 0.16 ? '#7fe0ff' : a < 0.22 ? '#ffe27a' : `hsl(220 12% ${55 + acak() * 42}%)`; x.fillRect((i / n) * W + 1, (j / b) * H + 1, W / n - 2, H / b - 2) } } }, { logam: 1, kasar: 0.12 }],
  bumi: ['Bumi', (x, W, H, n) => { const d = derau(n), e = derau(n + 4); titik(x, W, H, (u, v) => { const a = fbm(d, u, v, 4), k = Math.abs(v - 0.5) * 2, c = fbm(e, u, v, 6); let w = a > 0.52 ? campur([[196, 178, 110], [58, 132, 60], [28, 92, 48]], (a - 0.52) * 7 + (1 - k) * 0.3) : campur([[22, 120, 190], [8, 52, 128]], (0.52 - a) * 6); if (k > 0.82 + (a - 0.5) * 0.4) w = [240, 248, 255]; const q = Math.max(0, c - 0.55) * 5; return w.map((m) => m + (255 - m) * Math.min(0.9, q)) }) }],
  bulan: ['Bulan', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => campur([[92, 92, 100], [168, 166, 168], [214, 210, 204]], fbm(d, u, v, 5) * 1.25 - 0.1)); for (let i = 0; i < 46; i++) { const u = acak(), v = acak(0.08, 0.92), r = acak(0.01, 0.05); bulat(x, W, H, u, v, r, 'rgba(235,232,226,.55)'); bulat(x, W, H, u + 0.003, v + 0.006, r * 0.82, 'rgba(96,94,102,.75)') } }, { kasar: 0.85 }],
  semangka: ['Semangka', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => { const g = fbm(d, u, v, 8) - 0.5, s = Math.sin((u + g * 0.05) * 2 * PI * 9); return s + g * 2 > 0.15 ? [18, 74, 32] : [112 + g * 60, 186 + g * 50, 84] }) }, { kasar: 0.3 }],
  jeruk: ['Jeruk', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => campur([[226, 98, 4], [255, 150, 26], [255, 178, 62]], fbm(d, u, v, 16))); for (let i = 0; i < 900; i++) bulat(x, W, H, acak(), acak(0.03, 0.97), 0.004, 'rgba(190,76,0,.45)'); bulat(x, W, H, 0.5, 0.03, 0.035, '#3f7a24') }, { kasar: 0.5 }],
  donat: ['Donat', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => (v < 0.56 + (fbm(d, u, v, 8) - 0.5) * 0.34 ? [255, 138, 190] : [214, 150, 82])); for (let i = 0; i < 260; i++) { const u = acak(), v = acak(0.06, 0.5), a = acak(0, PI), w = ['#fff', '#ffe14d', '#57d3ff', '#7df08a', '#a05cff'][Math.floor(acak(0, 5))]; ulang(x, W, () => { x.save(); x.translate(u * W, v * H); x.scale(1 / Math.max(0.3, Math.sin(v * PI)), 1); x.rotate(a); x.fillStyle = w; x.beginPath(); x.roundRect(-H * 0.02, -H * 0.006, H * 0.04, H * 0.012, H * 0.006); x.fill(); x.restore() }) } }, { kasar: 0.25 }],
  permen: ['Permen', (x, W, H) => titik(x, W, H, (u, v) => { const s = Math.sin((u + (v - 0.5) * 0.9) * 2 * PI * 6); return s > 0.1 ? [226, 24, 52] : s > -0.02 ? [255, 190, 200] : [255, 250, 246] })],
  basket: ['Basket', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v, [a, b, c]) => { const g = Math.abs(a) < 0.022 || Math.abs(b) < 0.022 || Math.abs(Math.abs(c) - 0.62 - a * a * 0.25) < 0.024; return g ? [28, 18, 14] : campur([[176, 74, 20], [226, 112, 38]], d(u, v, 64) * 0.9) }) }, { kasar: 0.75 }],
  sepak: ['Sepak Bola', (x, W, H) => titik(x, W, H, (u, v, p) => { const l = sisi.map((s) => s[0] * p[0] + s[1] * p[1] + s[2] * p[2]).sort((a, b) => b - a); return l[0] > 0.945 ? [24, 24, 30] : l[0] - l[1] < 0.018 && l[0] < 0.945 ? [70, 72, 82] : [246, 246, 242] }), { kasar: 0.45 }],
  mata: ['Bola Mata', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => { const a = Math.abs(fbm(d, u, v, 7) - 0.5) * 30; return a < 0.5 ? [226, 120, 112] : [250, 244, 236] }); wajah(x, W, H, () => { el(x, 0, -0.2, 0.62, 0.62, '#0c5d4a'); for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(${acak() < 0.5 ? '120,255,190' : '10,60,50'},.55)`; x.lineWidth = 0.02; const a = i * 0.0898; x.beginPath(); x.moveTo(Math.cos(a) * 0.28, -0.2 + Math.sin(a) * 0.28); x.lineTo(Math.cos(a) * 0.58, -0.2 + Math.sin(a) * 0.58); x.stroke() } el(x, 0, -0.2, 0.29, 0.29, '#07080c'); el(x, -0.2, -0.4, 0.13, 0.13, '#fff') }) }],
  kucing: ['Kucing', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => (fbm(d, u, v, 5) > 0.56 ? [232, 140, 58] : [255, 246, 232])); wajah(x, W, H, () => { for (const s of [-1, 1]) { el(x, s * 0.42, -0.15, 0.17, 0.22, '#1b1a22'); el(x, s * 0.42 - 0.05, -0.23, 0.06, 0.08, '#fff'); el(x, s * 0.68, 0.16, 0.16, 0.09, '#ffb0b8'); x.strokeStyle = '#4a3a34'; x.lineWidth = 0.035; for (const k of [-0.1, 0.06, 0.22]) { x.beginPath(); x.moveTo(s * 0.62, 0.12 + k * 0.5); x.lineTo(s * 1.15, 0.05 + k); x.stroke() } x.beginPath(); x.arc(s * 0.13, 0.17, 0.13, 0.1, PI - 0.1); x.stroke() } el(x, 0, 0.1, 0.09, 0.065, '#f0707f') }) }, { kasar: 0.4 }],
  panda: ['Panda', (x, W, H) => { x.fillStyle = '#fbfaf4'; x.fillRect(0, 0, W, H); for (const u of [0.12, 0.38, 0.62, 0.88]) bulat(x, W, H, u, 0.16, 0.085, '#1d1c22'); wajah(x, W, H, () => { for (const s of [-1, 1]) { el(x, s * 0.42, -0.12, 0.24, 0.31, '#1d1c22', s * 0.5); el(x, s * 0.38, -0.12, 0.1, 0.11, '#fff'); el(x, s * 0.36, -0.1, 0.06, 0.07, '#0a0a10'); el(x, s * 0.74, 0.26, 0.13, 0.08, '#ffb7c2') } el(x, 0, 0.2, 0.12, 0.08, '#1d1c22'); x.strokeStyle = '#1d1c22'; x.lineWidth = 0.05; x.beginPath(); x.arc(0, 0.24, 0.18, 0.5, PI - 0.5); x.stroke() }) }, { kasar: 0.4 }],
  macan: ['Macan', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v) => { const a = fbm(d, u, v, 4), s = Math.sin((v * 7 + a * 5) * PI) * (0.5 + 0.5 * Math.sin(u * 4 * PI + a * 8)); return s > 0.34 ? [26, 18, 14] : campur([[255, 236, 200], [248, 158, 40], [226, 112, 14]], a * 1.3) }) }, { kasar: 0.35 }],
  naga: ['Sisik Naga', (x, W, H) => { x.fillStyle = '#04241c'; x.fillRect(0, 0, W, H); const b = 20, k = 28; for (let j = 0; j <= b; j++) for (let i = -1; i <= k; i++) { const a = ((i + (j % 2) / 2) * W) / k, c = (j * H) / b, r = W / k / 1.75, g = x.createRadialGradient(a, c - r * 0.5, r * 0.1, a, c, r * 1.1); g.addColorStop(0, '#b8ffcb'); g.addColorStop(0.4, '#16a06a'); g.addColorStop(1, '#043d2e'); x.fillStyle = g; x.beginPath(); x.arc(a, c, r, 0, PI); x.fill(); x.strokeStyle = 'rgba(0,20,14,.8)'; x.lineWidth = H / 260; x.stroke() } }, { logam: 0.55, kasar: 0.25 }],
  batik: ['Batik Kawung', (x, W, H) => { x.fillStyle = '#3a1a0c'; x.fillRect(0, 0, W, H); const k = 16, s = W / k; for (let j = 0; j * s < H + s; j++) for (let i = -1; i <= k; i++) { x.save(); x.translate((i + 0.5) * s, (j + 0.5) * s); for (let q = 0; q < 4; q++) { x.rotate(PI / 2); x.save(); x.rotate(PI / 4); x.fillStyle = '#e9c98b'; x.beginPath(); x.ellipse(s * 0.34, 0, s * 0.27, s * 0.155, 0, 0, 7); x.fill(); x.fillStyle = '#8a4a1e'; x.beginPath(); x.ellipse(s * 0.34, 0, s * 0.19, s * 0.085, 0, 0, 7); x.fill(); x.fillStyle = '#fff1cf'; x.beginPath(); x.arc(s * 0.3, 0, s * 0.03, 0, 7); x.arc(s * 0.4, 0, s * 0.03, 0, 7); x.fill(); x.restore() } x.fillStyle = '#e9c98b'; x.beginPath(); x.arc(0, 0, s * 0.05, 0, 7); x.fill(); x.restore() } }, { kasar: 0.4 }],
  kayu: ['Kayu Jati', (x, W, H, n) => { const d = derau(n); titik(x, W, H, (u, v, [a, b, c]) => { const r = Math.hypot(a * 0.9 + 0.3, c * 0.5) * 9 + fbm(d, u, v, 4) * 2.2, s = r - Math.floor(r); return campur([[104, 56, 24], [176, 110, 56], [206, 146, 84]], 0.25 + s * 0.6 + b * 0.05) }) }, { kasar: 0.35 }],
  neon: ['Jaring Neon', (x, W, H) => { x.fillStyle = '#0a0618'; x.fillRect(0, 0, W, H); x.lineCap = 'round'; for (const [lw, a] of [[0.03, 0.18], [0.016, 0.4], [0.006, 1]]) { x.lineWidth = H * lw; for (let i = 0; i <= 12; i++) { x.strokeStyle = `hsla(${i * 30},100%,62%,${a})`; x.beginPath(); x.moveTo((i * W) / 12, 0); x.lineTo((i * W) / 12, H); x.stroke() } for (let j = 1; j < 7; j++) { x.strokeStyle = `hsla(${180 + j * 22},100%,62%,${a})`; x.beginPath(); x.moveTo(0, (j * H) / 7); x.lineTo(W, (j * H) / 7); x.stroke() } } }, { nyala: 1 }],
  delapan: ['Hitam Delapan', (x, W, H) => { x.fillStyle = '#101018'; x.fillRect(0, 0, W, H); for (const u of [0.25, 0.75]) { bulat(x, W, H, u, 0.55, 0.2, '#fbf8ee'); teks(x, W, H, u, 0.56, 0.3, '8', '#101018') } }, { kasar: 0.06 }],
}
export const DESAIN = Object.keys(BOLA)
/** desain yang dipakai kalau pemain (atau bot) belum memilih */
export const desainBawaan = (id, bibit = 0) => DESAIN[(id * 7 + bibit) % DESAIN.length]

const kulit = new Map()
/** kanvas kulit bola berikut tiga lubang jari */
export function kulitBola(id, W) {
  const k = id + W
  if (!kulit.has(k)) {
    const [c, x] = kanvas(W, W / 2), H = W / 2, n = DESAIN.indexOf(id) + 1
    bibit = n * 977 + 5
    BOLA[id][1](x, W, H, n)
    for (const [u, v] of [[0.475, 0.2], [0.525, 0.2], [0.5, 0.31]]) { bulat(x, W, H, u, v, 0.034, 'rgba(0,0,0,.35)'); bulat(x, W, H, u, v, 0.027, '#07060a') }
    kulit.set(k, c)
  }
  return kulit.get(k)
}
const ikon = new Map()
/** gambar bola datar untuk tombol: kulitnya diproyeksikan ke bola, lalu diberi cahaya */
export function ikonBola(id) {
  if (!BOLA[id]) id = DESAIN[0]
  if (!ikon.has(id)) {
    const S = 112, W = 384, H = 192, d = kulitBola(id, W).getContext('2d').getImageData(0, 0, W, H).data, [c, x] = kanvas(S), im = x.createImageData(S, S), o = im.data, r = S / 2 - 2
    const ca = Math.cos(0.38), sa = Math.sin(0.38), [, , m = {}] = BOLA[id]
    for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k += 4) {
      const a = (i + 0.5 - S / 2) / r, b = (S / 2 - j - 0.5) / r, q = a * a + b * b
      if (q > 1.05) continue
      const z = Math.sqrt(Math.max(0, 1 - q)), y2 = b * ca + z * sa, z2 = z * ca - b * sa // dimiringkan ke depan: lubang jari terlihat di atas
      const u = (Math.atan2(z2, -a) / (2 * PI) + 1.06) % 1, v = Math.acos(Math.min(1, Math.max(-1, y2))) / PI, p = (Math.floor(v * (H - 1)) * W + Math.floor(u * W)) * 4
      const t = Math.max(0, a * -0.45 + b * 0.65 + z * 0.62), g = m.nyala ? 0.55 + 0.5 * t : 0.3 + 0.85 * t, s = Math.pow(Math.max(0, a * -0.36 + b * 0.5 + z * 0.787), 42) * (m.kasar > 0.6 ? 0.2 : 0.85) * 255
      for (let w = 0; w < 3; w++) o[k + w] = d[p + w] * g + s
      o[k + 3] = 255 * Math.min(1, Math.max(0, (1 - Math.sqrt(q)) * r + 0.5))
    }
    x.putImageData(im, 0, 0)
    ikon.set(id, c.toDataURL())
  }
  return ikon.get(id)
}
