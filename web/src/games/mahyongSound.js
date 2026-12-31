// Suara Mahyong: rekaman bebas hak cipta (sumber: ../assets/mahyong/audio/CREDITS.md).
import { loadAudio, playBuf } from '../lib/sound.svelte.js'

const url = import.meta.glob('../assets/mahyong/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/mahyong/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms), jumlah variasi berkas]
const SFX = {
  taruh: [0.4, 60, 4], ambil: [0.22, 70, 3], kocok: [0.4, 800], dinding: [0.34, 500], rebah: [0.42, 400], set: [0.42, 120], dadu: [0.36, 500],
  bunga: [0.24, 160], giliran: [0.3, 200], gong: [0.32, 800], menang: [0.42, 800], seri: [0.34, 800], koin: [0.3, 300],
}
const SONGS = { meja1: 83.2, meja2: 160 }
const bufs = {}, last = {}
export function preloadMahyong() {
  for (const [k, [, , n = 1]] of Object.entries(SFX)) for (let i = 1; i <= n; i++) { const f = n > 1 ? k + i : k; bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
}
export function msfx(name) {
  const [vol, gap, n = 1] = SFX[name], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(bufs[n > 1 ? name + (1 + Math.floor(Math.random() * n)) : name], vol)
}
/** lagu latar bergantian tiap tangan */
const lagu = Object.entries(SONGS).map(([k, dur]) => ({ file: src('m-' + k), dur, vol: 0.3, lp: 11000 }))
export const mahyongMusic = (no) => lagu[Math.max(0, no - 1) % lagu.length]
