// Suara Mancing Mania: meminjam rekaman bebas hak cipta dari game lain di sini (sumber: CREDITS.md di folder audio masing-masing).
import { loadAudio, playBuf } from '../lib/sound.svelte.js'
import { kartMusic } from './kartSound.js'
import { dapurMusic } from './dapurSound.js'

const url = import.meta.glob(['../assets/dapur/audio/{lempar,cemplung,air,lesat,taruh1,taruh2,jadi,angkat}.mp3', '../assets/gundu/audio/{pantul,muncul,klik,pecah,retak,cek}.mp3', '../assets/bowling/audio/{ketuk1,ketuk2,ketuk3}.mp3', '../assets/mahyong/audio/{koin,gong,menang}.mp3', '../assets/kart/audio/{charge,hop,warn,got,win,cd}.mp3'], { eager: true, query: '?url', import: 'default' })
// nama: [volume, jeda minimum antar bunyi (ms), laju putar, berkas...]
const SFX = {
  ayun: [0.12, 200, 0.7, 'kart/charge'], lempar: [0.34, 120, 1, 'dapur/lempar'], cemplung: [0.32, 120, 1, 'dapur/cemplung'], sentuh: [0.16, 200, 1.3, 'gundu/pantul'], gigit: [0.42, 200, 1, 'gundu/muncul'], sentak: [0.36, 150, 1, 'dapur/lesat'],
  gulung: [0.1, 60, 1.25, 'gundu/klik'], tegang: [0.16, 300, 1, 'kart/warn'], cebur: [0.26, 250, 0.9, 'dapur/air'], byur: [0.42, 300, 0.6, 'dapur/air'], angkat: [0.32, 200, 1, 'dapur/air'], putus: [0.36, 300, 1, 'gundu/pecah'], gagal: [0.24, 300, 0.9, 'gundu/retak'],
  papan: [0.07, 160, 0.75, 'bowling/ketuk1', 'bowling/ketuk2', 'bowling/ketuk3'], rumput: [0.06, 160, 0.8, 'dapur/taruh1', 'dapur/taruh2'], lompat: [0.24, 300, 0.9, 'kart/hop'], monster: [0.34, 900, 0.55, 'mahyong/gong'],
  koin: [0.34, 200, 1, 'mahyong/koin'], beli: [0.36, 200, 1, 'dapur/jadi'], pakai: [0.24, 100, 1, 'dapur/angkat'], buka: [0.2, 100, 1, 'gundu/cek'], langka: [0.34, 300, 1, 'kart/got'], istimewa: [0.44, 300, 1, 'kart/win'], dahsyat: [0.46, 500, 1, 'mahyong/menang'], hitung: [0.3, 400, 1, 'kart/cd'],
}
const bufs = {}, last = {}
const src = (f) => url[`../assets/${f.replace('/', '/audio/')}.mp3`]
export function preloadMancing() { for (const [, , , ...fs] of Object.values(SFX)) for (const f of fs) bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
/** kuat 0..1: pelan terdengar lirih dan sedikit lebih rendah */
export function msfx(nama, kuat = 1) {
  const [vol, jeda, laju, ...fs] = SFX[nama], now = performance.now()
  if (kuat <= 0.02 || document.visibilityState !== 'visible' || now - (last[nama] ?? -1e9) < jeda) return
  last[nama] = now
  playBuf(bufs[fs[Math.floor(Math.random() * fs.length)]], vol * kuat, laju * (0.92 + 0.12 * kuat))
}
const LAGU = [() => dapurMusic(2), 'jungle', 'pantai', 'langit', 'dirt', 'salju', 'neon', 'desert'] // urutan lokasi
export const mancingMusic = (lok) => { const q = LAGU[lok]; return typeof q === 'string' ? kartMusic(q) : q() }
