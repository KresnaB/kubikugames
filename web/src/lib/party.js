// Gambar, kejutan babak, dan kategori yang dipakai bersama game kata & sosial
const ART = import.meta.glob('../assets/party/*.svg', { eager: true, query: '?url', import: 'default' })
export const art = (n) => ART[`../assets/party/${n}.svg`]

export const TWIST = {
  dor: {
    fast: ['tw-fast', 'Babak kilat', 'Waktu tiap giliran jauh lebih pendek.'],
    reverse: ['tw-reverse', 'Putar balik', 'Setiap jawaban benar membalik arah giliran.'],
    gold: ['tw-gold', 'Jawaban emas', 'Satu jawaban rahasia memberi +1 nyawa.'],
    double: ['tw-double', 'Peluru ganda', 'Kena tembak = nyawa berkurang 2!'],
  },
  guess: {
    fast: ['tw-fast', 'Kilat', 'Waktu setengah, poin ×1,3.'],
    color: ['tw-color', 'Satu warna', 'Hanya boleh satu warna, poin ×1,3.'],
    ink: ['tw-ink', 'Hemat goresan', 'Jumlah goresan dibatasi, poin ×1,3.'],
    double: ['tw-double', 'Poin dobel', 'Semua poin giliran ini ×2.'],
  },
}
export const CAT = {
  umum: ['🎲', 'Umum'], nusantara: ['🏝️', 'Nusantara'], dunia: ['🌍', 'Dunia'], hewan: ['🦁', 'Hewan'], tumbuhan: ['🌿', 'Tumbuhan'],
  makanan: ['🍜', 'Makanan'], sehari: ['🏠', 'Sehari-hari'], bahasa: ['🔤', 'Kata & bahasa'], ilmu: ['🔬', 'Ilmu & sejarah'], olahraga: ['⚽', 'Olahraga'],
  hiburan: ['🎬', 'Hiburan'], benda: ['📦', 'Benda'], alam: ['⛰️', 'Alam'], kendaraan: ['🚗', 'Kendaraan'], tempat: ['📍', 'Tempat'],
  orang: ['🧑', 'Orang & tokoh'], kegiatan: ['🏃', 'Kegiatan'], seni: ['🎨', 'Seni & fantasi'],
}
export const cat = (k) => CAT[k] ?? CAT.umum
