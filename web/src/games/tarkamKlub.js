// Enam belas klub kampung Tarkam. Urutannya sama dengan KLUB di src/games/tarkam_fisika.rs (angkanya diambil dari sana).
// pola: 0 polos, 1 garis tegak, 2 garis datar, 3 selempang, 4 belah dua, 5 kotak-kotak, 6 garis dada, 7 lengan beda warna
export const KLUB = [
  { nama: 'PS Sukamaju', kode: 'SKM', baju: '#d8232a', dua: '#ffffff', pola: 6, celana: '#ffffff', kaus: '#d8232a', cerita: 'Serba bisa, langganan semifinal' },
  { nama: 'Putra Nelayan', kode: 'NLY', baju: '#1463c4', dua: '#ffffff', pola: 2, celana: '#0e2a5c', kaus: '#ffffff', cerita: 'Tendangannya sekeras ombak' },
  { nama: 'Bintang Cilame', kode: 'CLM', baju: '#f5c518', dua: '#1c1c1c', pola: 7, celana: '#1c1c1c', kaus: '#f5c518', cerita: 'Jagonya oper pendek' },
  { nama: 'Rajawali Muda', kode: 'RJW', baju: '#f07a13', dua: '#3a1a08', pola: 3, celana: '#3a1a08', kaus: '#f07a13', cerita: 'Sayapnya lari seperti angin' },
  { nama: 'Garuda Kulon', kode: 'GRD', baju: '#ffffff', dua: '#c81e2b', pola: 3, celana: '#c81e2b', kaus: '#ffffff', cerita: 'Rapat di belakang, sabar di depan' },
  { nama: 'Persada Kampung Baru', kode: 'PKB', baju: '#1f9a4d', dua: '#ffffff', pola: 1, celana: '#ffffff', kaus: '#1f9a4d', cerita: 'Rajin menembak dari mana saja' },
  { nama: 'Macan Pasar', kode: 'MCN', baju: '#f2a20c', dua: '#26150a', pola: 1, celana: '#26150a', kaus: '#f2a20c', cerita: 'Cepat, keras, kurang rapi' },
  { nama: 'Tunas Harapan', kode: 'TNH', baju: '#7ed957', dua: '#134d22', pola: 4, celana: '#134d22', kaus: '#7ed957', cerita: 'Anak muda, operannya rapi' },
  { nama: 'Banteng Lereng', kode: 'BTL', baju: '#7a1420', dua: '#e8b84a', pola: 6, celana: '#2c0a10', kaus: '#7a1420', cerita: 'Lambat, tetapi susah dilewati' },
  { nama: 'Elang Pesisir', kode: 'ELP', baju: '#3fc1e8', dua: '#ffffff', pola: 4, celana: '#ffffff', kaus: '#3fc1e8', cerita: 'Serangan baliknya kilat' },
  { nama: 'Karya Bakti', kode: 'KBT', baju: '#5b2a86', dua: '#f0c8ff', pola: 7, celana: '#33154f', kaus: '#5b2a86', cerita: 'Rapi menyusun, rapi menutup' },
  { nama: 'Arek Kauman', kode: 'AKM', baju: '#0f7a5a', dua: '#e9f7c8', pola: 5, celana: '#e9f7c8', kaus: '#0f7a5a', cerita: 'Lincah dan suka menggiring' },
  { nama: 'Laskar Kebon Kopi', kode: 'LKK', baju: '#6b4226', dua: '#f3e2c0', pola: 2, celana: '#f3e2c0', kaus: '#6b4226', cerita: 'Tekel keras, hati lembut' },
  { nama: 'Kuda Hitam', kode: 'KDH', baju: '#1d1d24', dua: '#e03a3a', pola: 6, celana: '#1d1d24', kaus: '#1d1d24', cerita: 'Sering mengejutkan unggulan' },
  { nama: 'Mutiara Selatan', kode: 'MTS', baju: '#ff6fa5', dua: '#ffffff', pola: 0, celana: '#ffffff', kaus: '#ff6fa5', cerita: 'Oper dan tembak sama halusnya' },
  { nama: 'Bengkel Jaya', kode: 'BKJ', baju: '#26379b', dua: '#ff5a1f', pola: 3, celana: '#ff5a1f', kaus: '#26379b', cerita: 'Sepakan geledek, operan seadanya' },
]
export const ANGKA_KLUB = ['Laju', 'Tendang', 'Oper', 'Tahan']
const rgb = (w) => [1, 3, 5].map((i) => parseInt(w.slice(i, i + 2), 16)), beda = (a, b) => { const [x, y] = [rgb(a), rgb(b)]; return Math.hypot((x[0] - y[0]) * 0.8, (x[1] - y[1]) * 1.1, (x[2] - y[2]) * 0.6) }
/** seragam kedua tim; kalau warnanya mirip, tim kedua memakai seragam tandang */
export function seragam(a, b) {
  const A = KLUB[a], B = KLUB[b]; if (beda(A.baju, B.baju) > 175) return [A, B]
  const calon = [{ baju: B.dua, dua: B.baju, celana: B.baju, kaus: B.dua }, { baju: '#ffffff', dua: B.baju, celana: '#20222c', kaus: '#ffffff' }, { baju: '#20222c', dua: B.baju, celana: '#20222c', kaus: '#20222c' }]
  return [A, { ...B, ...calon.sort((x, y) => beda(A.baju, y.baju) - beda(A.baju, x.baju))[0] }]
}
const NAMA = ['Asep', 'Ujang', 'Dadang', 'Joko', 'Slamet', 'Bejo', 'Tono', 'Udin', 'Maman', 'Jajang', 'Kadir', 'Gito', 'Wawan', 'Yudi', 'Cecep', 'Agus', 'Budi', 'Rian', 'Fajar', 'Doni', 'Ucok', 'Made', 'Ketut', 'Nyoman', 'Daeng', 'Ruslan', 'Hendra', 'Iwan', 'Eko', 'Dwi', 'Tri', 'Bagus', 'Gilang', 'Rizki', 'Aldi', 'Andi', 'Baco', 'Togar', 'Poltak', 'Bonar', 'Yanto', 'Karno', 'Parto', 'Sugeng', 'Warno', 'Entis', 'Otong', 'Encep', 'Kosim', 'Mamat', 'Ilham', 'Reza', 'Dimas', 'Galih', 'Panji', 'Surya', 'Tarno', 'Wahyu', 'Zaki', 'Hasan', 'Husen', 'Komar', 'Lukman', 'Nanang']
const NOMOR = { 5: [1, 4, 7, 11, 9], 7: [1, 3, 5, 7, 8, 11, 9], 11: [1, 2, 4, 5, 3, 7, 6, 8, 11, 9, 10] }
/** nama dan nomor punggung pemain ke-i di klub k */
export const pemain = (k, i, per) => ({ nama: NAMA[(k * 23 + i * 7) % NAMA.length], nomor: (NOMOR[per] ?? NOMOR[11])[i] ?? i + 1 })
/** kaus klub sebagai gambar SVG kecil, untuk daftar pilihan dan papan skor */
export function gambarKaus(k, id) {
  const c = typeof k === 'number' ? KLUB[k] : k, badan = 'M20 8 L27 5 Q32 10 37 5 L44 8 L57 19 L50 29 L45 25 L45 58 L19 58 L19 25 L14 29 L7 19 Z', d = c.dua
  const isi = [
    '', `<path fill="${d}" d="M23 0h4v64h-4zM30 0h4v64h-4zM37 0h4v64h-4z"/>`, `<path fill="${d}" d="M17 20h30v6H17zM17 33h30v6H17zM17 46h30v6H17z"/>`, `<path fill="${d}" d="M17 10 26 5 48 50 48 60 42 60Z"/>`,
    `<path fill="${d}" d="M32 0h30v64H32z"/>`, `<path fill="${d}" d="M19 12h9v9h-9zM37 12h9v9h-9zM28 21h9v9h-9zM19 30h9v9h-9zM37 30h9v9h-9zM28 39h9v9h-9zM19 48h9v12h-9zM37 48h9v12h-9z"/>`, `<path fill="${d}" d="M17 26h30v8H17z"/>`, `<path fill="${d}" d="M20 6 5 18l9 12 6-5zM44 6l15 12-9 12-6-5z"/>`,
  ][c.pola]
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><clipPath id="k${id}"><path d="${badan}"/></clipPath></defs><path d="${badan}" fill="${c.baju}"/><g clip-path="url(#k${id})">${isi}<path d="M40 0h24v64H40z" fill="#000" opacity=".12"/></g><path d="${badan}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.8" stroke-linejoin="round"/><path d="M27 5Q32 12 37 5" fill="none" stroke="#10131c" stroke-width="2"/></svg>`
}
