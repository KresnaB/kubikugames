// Suara Tarkam: rekaman bebas hak cipta (sumber: ../assets/tarkam/audio/CREDITS.md).
import { audioOut, loadAudio, playBuf, PAD } from '../lib/sound.svelte.js'

const url = import.meta.glob('../assets/tarkam/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/tarkam/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms), jumlah variasi berkas]
const SFX = {
  tendang: [0.5, 60, 3], hantam: [0.34, 60, 2], pantul: [0.26, 60, 2], tiang: [0.46, 200, 2], jaring: [0.42, 300], pagar: [0.34, 90, 2], langkah: [0.16, 70, 4], seluncur: [0.34, 200], jatuh: [0.36, 200],
  peluit1: [0.34, 300], peluit2: [0.36, 600], peluit3: [0.38, 1500], uuh: [0.4, 900], huu: [0.3, 1500], gol: [0.56, 2500], sorak: [0.5, 2500], tepuk: [0.4, 2500], vuvuzela: [0.2, 6000], juara: [0.46, 6000], ayam: [0.16, 8000], motor: [0.14, 8000],
}
const SONGS = { tema: 66.2069, laga1: 87.6522, laga2: 31.9792 }
// bunyi yang diulang: panjang tanpa bantalan PAD
const LOOP = { penonton: 18, drum: 8.7273 }
const bufs = {}, last = {}
export function preloadTarkam() {
  for (const [k, [, , n = 1]] of Object.entries(SFX)) for (let i = 1; i <= n; i++) { const f = n > 1 ? k + i : k; bufs[f] ?? loadAudio(src(f)).then((b) => (bufs[f] = b)) }
  for (const k in LOOP) bufs[k] ?? loadAudio(src(k)).then((b) => (bufs[k] = b))
}
/** kuat 0..1: pelan terdengar lirih dan sedikit lebih rendah */
export function ksfxTarkam(nama, kuat = 1) {
  const [vol, jeda, n = 1] = SFX[nama], now = performance.now()
  if (kuat <= 0.02 || document.visibilityState !== 'visible' || now - (last[nama] ?? -1e9) < jeda) return
  last[nama] = now
  playBuf(bufs[n > 1 ? nama + (1 + Math.floor(Math.random() * n)) : nama], vol * kuat, 0.94 + 0.08 * kuat)
}
const gel = {}
function ulang(k, v) {
  const o = v > 0 && document.visibilityState === 'visible' && audioOut()
  if (!o || !bufs[k]) { if (gel[k]) { const { g, s, ctx } = gel[k]; g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); s.stop(ctx.currentTime + 1); delete gel[k] } return }
  if (!gel[k] || gel[k].ctx !== o.ctx) {
    const s = o.ctx.createBufferSource(), g = o.ctx.createGain()
    Object.assign(s, { buffer: bufs[k], loop: true, loopStart: PAD, loopEnd: PAD + LOOP[k] }); g.gain.value = 0; s.connect(g).connect(o.bus); s.start(0, PAD); gel[k] = { ctx: o.ctx, s, g, v: 0 }
  }
  if (Math.abs(gel[k].v - v) > 0.015) { gel[k].v = v; gel[k].g.gain.setTargetAtTime(v, o.ctx.currentTime, 0.35) }
}
/** penonton mengikuti serunya laga; tabuhan suporter ikut masuk saat sedang seru. 0 = diam (di luar laga) */
export function tarkamRiuh(ramai) { ulang('penonton', ramai > 0 ? 0.1 + 0.3 * ramai : 0); ulang('drum', ramai > 0.3 ? 0.05 + 0.1 * Math.min(1, ramai) : 0) }
const lagu = Object.fromEntries(Object.entries(SONGS).map(([k, dur]) => [k, { file: src('m-' + k), dur, vol: k === 'tema' ? 0.28 : 0.15, lp: k === 'tema' ? 12000 : 7000 }]))
/** di luar laga lagu tema; selama laga lagunya lirih di bawah sorak penonton */
export const tarkamMusic = (fase, lap) => lagu[fase !== 'main' ? 'tema' : lap % 2 ? 'laga2' : 'laga1']
