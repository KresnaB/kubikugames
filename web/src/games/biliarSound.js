// Suara Biliar: rekaman bebas hak cipta (sumber: ../assets/biliar/audio/CREDITS.md).
import { loadAudio, playBuf } from '../lib/sound.svelte.js'

const url = import.meta.glob('../assets/biliar/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/biliar/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms), jumlah variasi berkas]
const SFX = {
  tembak: [0.34, 100, 4], klik: [0.34, 14, 4], karet: [0.34, 40, 3], masuk: [0.38, 60, 3], pecah: [0.42, 400, 2], kapur: [0.3, 1500],
}
const SONGS = { kedai1: 128, kedai2: 70.5884 }
const bufs = {}, last = {}
export function preloadBiliar() {
  for (const [k, [, , n = 1]] of Object.entries(SFX)) for (let i = 1; i <= n; i++) { const f = n > 1 ? k + i : k; bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
}
/** kuat 0..1: pelan terdengar lirih dan sedikit lebih rendah */
export function bsfx(name, kuat = 1) {
  const [vol, gap, n = 1] = SFX[name], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(bufs[n > 1 ? name + (1 + Math.floor(Math.random() * n)) : name], vol * kuat, 0.92 + 0.12 * kuat + Math.random() * 0.04)
}
/** lagu latar bergantian tiap ronde */
const lagu = Object.entries(SONGS).map(([k, dur]) => ({ file: src('m-' + k), dur, vol: 0.26, lp: 9000 }))
export const biliarMusic = (ronde) => lagu[Math.max(0, ronde - 1) % lagu.length]
