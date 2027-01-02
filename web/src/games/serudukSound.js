// Suara Seruduk!: meminjam rekaman bebas hak cipta dari Kubiku Kart, Bola Hamster, dan Bowling (sumber: CREDITS.md di folder audio masing-masing).
import { loadAudio, playBuf } from '../lib/sound.svelte.js'
import { kartMusic } from './kartSound.js'

const url = import.meta.glob(['../assets/gundu/audio/{tabrak,pecah,retak,pantul,muncul,cek,lepas}.mp3', '../assets/bowling/audio/{ketuk1,ketuk2,ketuk3}.mp3', '../assets/kart/audio/{cd,go,lap,fall,got,hitother,block,boom,throw,spin,pulse,warn,lastlap,charge,hop,land}.mp3'], { eager: true, query: '?url', import: 'default' })
// nama: [volume, jeda minimum antar bunyi (ms), laju putar, berkas...]
const SFX = {
  lesat: [0.3, 90, 0.8, 'gundu/lepas'], isi: [0.16, 200, 0.9, 'kart/charge'], hantam: [0.5, 60, 0.8, 'bowling/ketuk1', 'bowling/ketuk2', 'bowling/ketuk3'], keras: [0.44, 80, 0.85, 'gundu/tabrak', 'kart/hitother'],
  tangkis: [0.4, 100, 1, 'kart/block'], kuda: [0.22, 120, 0.8, 'kart/land'], jatuh: [0.34, 200, 1, 'kart/fall'], tabrak: [0.42, 120, 0.75, 'gundu/tabrak'], pantul: [0.36, 90, 1.1, 'kart/hop'], dentum: [0.34, 400, 0.6, 'kart/boom'], cebur: [0.3, 150, 0.7, 'gundu/pecah'], runtuh: [0.24, 200, 0.8, 'gundu/retak'],
  batu: [0.3, 200, 0.9, 'kart/boom'], tanda: [0.16, 400, 1, 'kart/warn'], lempar: [0.28, 100, 0.8, 'kart/throw'], buk: [0.4, 100, 0.7, 'gundu/pantul'], muncul: [0.22, 300, 1, 'gundu/muncul'], ambil: [0.3, 150, 1, 'kart/got'],
  pisang: [0.32, 150, 1, 'kart/spin'], klakson: [0.36, 200, 1.2, 'kart/pulse'], angin: [0.24, 1500, 0.8, 'kart/warn'], kuasa: [0.26, 300, 1.1, 'gundu/cek'],
  hitung: [0.34, 200, 1, 'kart/cd'], mulai: [0.38, 200, 1, 'kart/go'], ronde: [0.42, 400, 1, 'kart/lap'], penentuan: [0.42, 400, 1, 'kart/lastlap'],
}
const bufs = {}, last = {}
const src = (f) => url[`../assets/${f.replace('/', '/audio/')}.mp3`]
export function preloadSeruduk() { for (const [, , , ...fs] of Object.values(SFX)) for (const f of fs) bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
/** kuat 0..1: pelan terdengar lirih dan sedikit lebih rendah */
export function rsfx(nama, kuat = 1) {
  const [vol, jeda, laju, ...fs] = SFX[nama], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[nama] ?? -1e9) < jeda) return
  last[nama] = now
  playBuf(bufs[fs[Math.floor(Math.random() * fs.length)]], vol * kuat, laju * (0.92 + 0.12 * kuat))
}
const LAGU = ['langit', 'salju', 'neon', 'kue', 'jungle', 'desert', 'pantai', 'kue', 'dirt', 'jungle', 'sirkuit', 'langit'] // urutan arena
export const serudukMusic = (no) => kartMusic(LAGU[no])
