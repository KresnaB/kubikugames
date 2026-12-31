// Tema lapangan Golf Bersama. Latar meminjam hiasan Kubiku Kart (kartThemes.js); lantainya karpet rumput sendiri. tanpa = nomor hiasan yang tidak dipakai (dadu).
// lantai = [dasar, motif, garis tepi]; pasir = [dasar, butir, tepi]; air = [warna, buih]; kabut = warna cakrawala
const P = ['#f3d68a', '#d8b25c', '#b98b3c']
export const LAPANGAN = {
  taman: { nama: 'Taman Kacau', latar: 'sirkuit', tanpa: [4, 5], motif: 'rumput', lantai: ['#6fd357', '#4fb63f', '#f6fff0'], sisi: '#b57a45', rel: '#c4703a', tembok: '#e8734a', kabut: '#bfeaff', air: ['#2fa8e8', '#c9f3ff'] },
  pantai: { nama: 'Teluk Ombak', latar: 'pantai', motif: 'rumput', lantai: ['#5fdcae', '#3dbd8f', '#fffdf0'], sisi: '#d9a869', rel: '#fff3d6', tembok: '#ff8a5c', kabut: '#c8f4f8', air: ['#12a5c9', '#dffcff'] },
  rimba: { nama: 'Candi Rimba', latar: 'jungle', motif: 'kawung', lantai: ['#9cc65a', '#7ba73f', '#f2f7d2'], sisi: '#7d7a66', rel: '#8f8b76', tembok: '#a39c84', kabut: '#cdeebc', air: ['#2f9a7a', '#c4f5d8'] },
  salju: { nama: 'Puncak Beku', latar: 'salju', motif: 'rumput', lantai: ['#f4faff', '#d2e6f7', '#3f7fc0'], sisi: '#7fa8d1', rel: '#e8506a', tembok: '#5b93cf', kabut: '#e2f1fd', air: ['#3f8fe0', '#ffffff'], pasir: ['#dfe9f5', '#b9cde3', '#8fb0d0'] },
  malam: { nama: 'Pasar Malam', latar: 'neon', motif: 'mega', lantai: ['#5a3fc0', '#4a30a8', '#3fe6ff'], sisi: '#2c1c66', rel: '#ff4fd8', tembok: '#ff7a3c', kabut: '#6a2a8a', air: ['#c02a9a', '#ffc4f0'], pasir: ['#e0a040', '#b87820', '#ffd23d'] },
  kawah: { nama: 'Kawah Garang', latar: 'kawah', motif: 'parang', lantai: ['#8a5f58', '#74493f', '#ffb347'], sisi: '#46303a', rel: '#ff8a3c', tembok: '#5f434e', kabut: '#e07a42', air: ['#ff5a1f', '#ffe27a'], pasir: ['#54434a', '#3a2c33', '#ff8a3c'] },
  pabrik: { nama: 'Pabrik Pegas', latar: 'pabrik', motif: 'papan', lantai: ['#7fb8a4', '#66a08c', '#ffd23d'], sisi: '#5f6a7c', rel: '#f2c53d', tembok: '#e0703c', kabut: '#ffe3c4', air: ['#7ac83a', '#eaffb0'], pasir: ['#c9b48a', '#a8916a', '#7c6844'] },
  dapur: { nama: 'Dapur Raksasa', latar: 'dapur', motif: 'ceplok', lantai: ['#fff3dc', '#ffc9a0', '#e0564a'], sisi: '#d6a26a', rel: '#e0564a', tembok: '#f2b04a', kabut: '#fff0da', air: ['#7a3f22', '#e8b88a'], pasir: ['#ffffff', '#e6dccb', '#cbb89a'] },
  langit: { nama: 'Negeri Awan', latar: 'langit', motif: 'mega', lantai: ['#b9f0c4', '#97dba8', '#ffffff'], sisi: '#a9b8f2', rel: '#ffd23d', tembok: '#ff8ab8', kabut: '#e6e4ff', air: ['#8fb8ff', '#ffffff'], pasir: ['#ffffff', '#dfe4ff', '#b8c4f2'] },
  gua: { nama: 'Gua Kristal', latar: 'gua', motif: 'parang', lantai: ['#4d5aa8', '#3f4a92', '#6fe8e0'], sisi: '#353566', rel: '#58d8d0', tembok: '#8a62d0', kabut: '#2c3570', air: ['#1fc0d0', '#d8ffff'], pasir: ['#8a7ab0', '#6c5c92', '#c4b0f0'] },
  bulan: { nama: 'Pangkalan Bulan', latar: 'bulan', motif: 'papan', lantai: ['#d5dbe8', '#b4bdd0', '#ff9a3c'], sisi: '#6d7590', rel: '#ff9a3c', tembok: '#5f7fe0', kabut: '#1d2440', air: ['#4a5cff', '#c9d4ff'], pasir: ['#9aa0b4', '#7d849b', '#5f667e'] },
  angker: { nama: 'Rumah Angker', latar: 'angker', motif: 'ubin', lantai: ['#6f8f7a', '#567463', '#d6f26a'], sisi: '#3f4a58', rel: '#8a5cc0', tembok: '#7a4a9c', kabut: '#2f5a62', air: ['#6ad03a', '#e0ffb0'], pasir: ['#8a7358', '#6b5742', '#4c3c2e'] },
  kue: { nama: 'Kota Kue', latar: 'kue', motif: 'ceplok', lantai: ['#ffd9e6', '#ffb3cf', '#8a4a2c'], sisi: '#b8713f', rel: '#8a4a2c', tembok: '#ff7fb0', kabut: '#ffe3ee', air: ['#7a4226', '#f0c79a'], pasir: ['#fff6df', '#ecd9b0', '#d3b57c'] },
  selancar: { nama: 'Taman Selancar', latar: 'waterpark', motif: 'ubin', lantai: ['#eafaff', '#b5e6f5', '#ff7a2f'], sisi: '#5fb7d6', rel: '#ffd23d', tembok: '#ff7a2f', kabut: '#d2f3fd', air: ['#1fa8f0', '#ffffff'] },
  gurun: { nama: 'Gurun Pusaran', latar: 'desert', motif: 'anyam', lantai: ['#f7c878', '#e3a955', '#1f9a92'], sisi: '#b8743c', rel: '#1f9a92', tembok: '#c4563a', kabut: '#ffe0b0', air: ['#1fb0a6', '#d2fff6'], pasir: ['#ffe7b0', '#edc77c', '#c9964a'] },
  keraton: { nama: 'Taman Keraton', latar: 'keraton', motif: 'kawung', lantai: ['#f3dfb4', '#cda25f', '#6b2f22'], sisi: '#7c3a28', rel: '#6b2f22', tembok: '#2f7a5a', kabut: '#ffe9cf', air: ['#3fa58c', '#dcfff2'], pasir: ['#e8d3a4', '#cdb27a', '#a5844c'] },
  kota: { nama: 'Atap Kota', latar: 'kota', motif: 'ubin', lantai: ['#7fc48f', '#68ad7a', '#ffffff'], sisi: '#a8b0c0', rel: '#ff5a5f', tembok: '#4a78d0', kabut: '#dbeefb', air: ['#3f9fe8', '#ffffff'], pasir: ['#d9c9a8', '#bfae8c', '#94866a'] },
  tambang: { nama: 'Tambang Tua', latar: 'tambang', motif: 'papan', lantai: ['#d9a868', '#bd8a4c', '#5f3a22'], sisi: '#8a5534', rel: '#5f3a22', tembok: '#7f8794', kabut: '#f5e2c0', air: ['#d08a2a', '#ffe9a8'], pasir: ['#a8744a', '#8a5a36', '#6b4226'] },
  karang: { nama: 'Dasar Laut', latar: 'karang', motif: 'truntum', lantai: ['#ffe6cf', '#ffc09f', '#ff5f8f'], sisi: '#c97f8a', rel: '#ff8a3c', tembok: '#8a5ce0', kabut: '#2f9fcf', air: ['#0f4f9a', '#7fe6ee'], pasir: ['#fff1c9', '#e8d294', '#c4a962'] },
  pantul: { nama: 'Arena Pantul', latar: 'stadion', motif: 'truntum', lantai: ['#2f4fb0', '#263f95', '#ffd23d'], sisi: '#1c2c66', rel: '#ff4d5e', tembok: '#19c9d8', kabut: '#14285a', air: ['#e02f6f', '#ffd0e2'], pasir: ['#8f7fe0', '#7564c8', '#d8d0ff'] },
}
export const temaGolf = (id) => { const t = LAPANGAN[id] ?? LAPANGAN.taman; return { petak: 0, pasir: P, panah: '#ffffff', ...t } }
/** warna bola menurut nomor kursi */
export const WARNA = ['#ff4d5e', '#2f8bff', '#2fce6b', '#ffc928', '#a855f7', '#ff8a3c', '#ff5fb0', '#16c9c0', '#f1f5f9', '#9be22d', '#38d0ff', '#c2185b']
