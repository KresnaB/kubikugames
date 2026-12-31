// Pembalap Kubiku Kart: hanya tampilan, tidak memengaruhi laju. Komponen (kendaraan, roda, glider) dan angkanya datang dari
// server (VEHICLES, WHEELS, GLIDERS di src/games/kart.rs); model 3D-nya di kartModels.js dengan urutan yang sama.
export const CHARS = [
  { name: 'Kubi', kind: 'Dadu ceria' },
  { name: 'Oren', kind: 'Kucing kampung' },
  { name: 'Komo', kind: 'Komodo' },
  { name: 'Cila', kind: 'Kancil' },
  { name: 'Baba', kind: 'Badak Jawa' },
  { name: 'Jali', kind: 'Jalak Bali' },
  { name: 'Tarsi', kind: 'Tarsius' },
  { name: 'Uwa', kind: 'Orangutan' },
]
export const COLORS = ['#ff4d4d', '#2f8bff', '#2fce6b', '#ffc928', '#a45bff', '#ff8a2b', '#ff5fb0', '#19c9e0']
// kelas mesin: laju dasar. Sama dengan CCS di src/games/kart.rs
export const CC = { 50: { base: 31, name: 'Pemula' }, 100: { base: 38, name: 'Santai' }, 150: { base: 45, name: 'Cepat' }, 200: { base: 53, name: 'Turbo' }, 250: { base: 61, name: 'Ekstrem' } }
