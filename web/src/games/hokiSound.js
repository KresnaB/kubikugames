// Suara Air Hockey: meminjam rekaman bebas hak cipta dari Biliar, Bola Hamster, dan Kubiku Kart (sumber: CREDITS.md di folder audio masing-masing).
import { loadAudio, playBuf } from '../lib/sound.svelte.js'
import { kartMusic } from './kartSound.js'

const url = import.meta.glob(['../assets/biliar/audio/{klik,karet}*.mp3', '../assets/gundu/audio/muncul.mp3', '../assets/kart/audio/{cd,go,lap,fall,got,zap,warn,lastlap}.mp3'], { eager: true, query: '?url', import: 'default' })
// nama: [volume, jeda minimum antar bunyi (ms), laju putar, berkas...]
const SFX = {
  pukul: [0.42, 45, 0.72, 'biliar/klik1', 'biliar/klik2', 'biliar/klik3', 'biliar/klik4'],
  dinding: [0.4, 50, 1.15, 'biliar/karet1', 'biliar/karet2', 'biliar/karet3'],
  muncul: [0.26, 300, 1, 'gundu/muncul'], ambil: [0.34, 150, 1, 'kart/got'], tameng: [0.34, 200, 1, 'kart/zap'],
  hitung: [0.34, 200, 1, 'kart/cd'], mulai: [0.38, 200, 1, 'kart/go'], gol: [0.44, 400, 1, 'kart/lap'], bobol: [0.36, 400, 1, 'kart/fall'],
  lama: [0.28, 600, 1, 'kart/warn'], emas: [0.42, 400, 1, 'kart/lastlap'],
}
const bufs = {}, last = {}
const src = (f) => url[`../assets/${f.replace('/', '/audio/')}.mp3`]
export function preloadHoki() { for (const [, , , ...fs] of Object.values(SFX)) for (const f of fs) bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
/** kuat 0..1: pelan terdengar lirih dan sedikit lebih rendah */
export function hsfx(nama, kuat = 1) {
  const [vol, jeda, laju, ...fs] = SFX[nama], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[nama] ?? -1e9) < jeda) return
  last[nama] = now
  playBuf(bufs[fs[Math.floor(Math.random() * fs.length)]], vol * kuat, laju * (0.9 + 0.14 * kuat))
}
export const hokiMusic = () => kartMusic('neon')
