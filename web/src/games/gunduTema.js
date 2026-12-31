// Tema papan Gelinding Nekat: latar meminjam hiasan Kubiku Kart, lantainya bermotif batik/anyaman sendiri.
// latar = id di kartThemes.js; lantai = [dasar, motif, garis tepi]; song = lagu di kartSound.js
export const TEMA = {
  pekarangan: { latar: 'sirkuit', motif: 'ubin', lantai: ['#ffe3b0', '#f2b872', '#c9652f'], sisi: '#a8532a', rel: '#fff6e0', tembok: '#e8734a', song: 'sirkuit' },
  sawah: { latar: 'dirt', motif: 'anyam', lantai: ['#f0dc9a', '#d2b45e', '#7a5a2a'], sisi: '#8a6432', rel: '#6f9a3a', tembok: '#a87a44', song: 'dirt' },
  pantai: { latar: 'pantai', motif: 'papan', lantai: ['#f6d3a0', '#d9a869', '#2a9db0'], sisi: '#9a6a3c', rel: '#fffdf5', tembok: '#19a9b8', song: 'pantai' },
  rimba: { latar: 'jungle', motif: 'kawung', lantai: ['#d8e0bd', '#a3b47e', '#4d6b3c'], sisi: '#6c7a58', rel: '#8a9a6c', tembok: '#7f8b78', song: 'jungle' },
  keraton: { latar: 'keraton', motif: 'kawung', lantai: ['#fbe9c8', '#c98f4a', '#6b2f22'], sisi: '#7c3a28', rel: '#d9a441', tembok: '#9c4a34', song: 'desert' },
  dapur: { latar: 'dapur', motif: 'ceplok', lantai: ['#fff8ec', '#8fc4d8', '#e0564a'], sisi: '#c9b49a', rel: '#e0564a', tembok: '#f2b04a', song: 'kue' },
  kue: { latar: 'kue', motif: 'ceplok', lantai: ['#ffe7ef', '#ff9fc0', '#8a4a2c'], sisi: '#a4633c', rel: '#fffdf5', tembok: '#ff86b0', song: 'kue' },
  salju: { latar: 'salju', motif: 'truntum', lantai: ['#ecf6ff', '#a9cbeb', '#3f7fc0'], sisi: '#7fa8d1', rel: '#e8506a', tembok: '#8fb9e0', song: 'salju' },
  kawah: { latar: 'kawah', motif: 'parang', lantai: ['#d9c4bc', '#a07f78', '#ff7a2f'], sisi: '#5a4048', rel: '#ff9a3c', tembok: '#7a5660', song: 'desert' },
  gua: { latar: 'gua', motif: 'parang', lantai: ['#cfd0f0', '#8f8fd0', '#4fe0e0'], sisi: '#4a4a86', rel: '#6fe8e0', tembok: '#6a62b0', song: 'salju' },
  malam: { latar: 'neon', motif: 'mega', lantai: ['#d8d4ff', '#9a8cf0', '#ff4fd8'], sisi: '#3a2a78', rel: '#3fe6ff', tembok: '#6a4fe0', song: 'neon' },
  langit: { latar: 'langit', motif: 'mega', lantai: ['#ffffff', '#a8d4ff', '#ffb52e'], sisi: '#8fb4e6', rel: '#ffd23d', tembok: '#ff8ab8', song: 'langit' },
  pabrik: { latar: 'pabrik', motif: 'papan', lantai: ['#dfe3ea', '#aab3c2', '#f2a31f'], sisi: '#5f6a7c', rel: '#f2c53d', tembok: '#e0703c', song: 'dirt' },
  karang: { latar: 'karang', motif: 'truntum', lantai: ['#ffeeda', '#ffb59a', '#1f8fb0'], sisi: '#d9806a', rel: '#7fe0d8', tembok: '#ff8a7a', song: 'pantai' },
}
/** warna saluran: pelat, tombol, gerbang, dan jembatan yang berpasangan sewarna */
export const SALURAN = ['#ff4d6d', '#2f9bff', '#38c95e', '#ffb81f', '#b45cff', '#ff7a2f', '#16c9c0', '#ff6fd0']

// satu ubin tekstur = 4 satuan papan; semua motif berulang tanpa sambungan
const S = 256
export const MOTIF = {
  rumput(g) { g.globalAlpha = 0.5; g.fillRect(0, 0, 128, S); g.globalAlpha = 0.3; g.lineWidth = 3; for (let i = 0; i < 46; i++) { const x = (i * 89) % S, y = (i * 53) % S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y - 9); g.stroke() } },
  ubin(g) { for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128]]) { g.strokeRect(x + 3, y + 3, 122, 122); g.beginPath(); g.moveTo(x + 64, y + 40); g.lineTo(x + 88, y + 64); g.lineTo(x + 64, y + 88); g.lineTo(x + 40, y + 64); g.fill() } },
  anyam(g) { g.lineWidth = 3; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const h = (x + y) % 2; for (let k = 0; k < 3; k++) { g.beginPath(); if (h) { g.moveTo(x * 32 + 3, y * 32 + 7 + k * 9); g.lineTo(x * 32 + 29, y * 32 + 7 + k * 9) } else { g.moveTo(x * 32 + 7 + k * 9, y * 32 + 3); g.lineTo(x * 32 + 7 + k * 9, y * 32 + 29) } g.stroke() } } },
  papan(g) { g.lineWidth = 4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 64 + 2); g.lineTo(S, i * 64 + 2); g.stroke(); const x = i % 2 ? 64 : 192; g.beginPath(); g.moveTo(x, i * 64); g.lineTo(x, i * 64 + 64); g.stroke(); for (const d of [-10, 10]) { g.beginPath(); g.arc(x + d, i * 64 + 34, 3.5, 0, 7); g.fill() } } },
  kawung(g) { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.save(); g.translate(x * 128 + 64, y * 128 + 64); for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.save(); g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(44, 0, 34, 17, 0, 0, 7); g.fill(); g.restore() } g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.restore() } },
  ceplok(g) { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.save(); g.translate(x * 128 + 64, y * 128 + 64); g.lineWidth = 3; g.strokeRect(-62, -62, 124, 124); for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(26, 0, 16, 8, 0, 0, 7); g.fill() } g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); g.restore() } },
  truntum(g) { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.save(); g.translate(x * 64 + 32, y * 64 + 32); g.rotate(((x + y) % 2) * 0.39); g.lineWidth = 4; for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(6, 0); g.lineTo(k % 2 ? 13 : 19, 0); g.stroke() } g.restore() } },
  parang(g) { g.lineWidth = 15; g.lineCap = 'round'; for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 64, S); g.bezierCurveTo(i * 64 + 90, S - 60, i * 64 + 110, 90, i * 64 + 256, 0); g.stroke() } },
  mega(g) { g.lineWidth = 7; for (const [x, y] of [[64, 74], [192, 202], [-64, 202], [320, 74]]) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x - 26, y, 16 + k * 12, Math.PI, 0); g.arc(x + 26 + k * 6, y, 10 + k * 6, Math.PI, 0); g.stroke() } },
}
