// Suara Bowling: rekaman arena bowling asli bebas hak cipta (sumber: ../assets/bowling/audio/CREDITS.md).
import { audioOut, loadAudio, playBuf, PAD } from '../lib/sound.svelte.js'

const url = import.meta.glob('../assets/bowling/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/bowling/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms), jumlah variasi berkas]
const SFX = {
  hantam: [0.5, 120, 5], kecil: [0.42, 120, 2], ketuk: [0.3, 45, 4], lepas: [0.34, 150], selokan: [0.4, 300], mesin: [0.16, 900],
}
const SONGS = { strike1: 66.2069, strike2: 133.0909 }
const DERU = 0.95 // panjang loop tanpa bantalan PAD
const bufs = {}, last = {}
export function preloadBowling() {
  for (const k of [...Object.entries(SFX).flatMap(([k, [, , n = 1]]) => (n > 1 ? Array.from({ length: n }, (_, i) => k + (i + 1)) : [k])), 'deru']) bufs[k] ?? loadAudio(src(k)).then((b) => (bufs[k] = b))
}
export function wsfx(name, kuat = 1, nada = 1) {
  const [vol, gap, n = 1] = SFX[name], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(bufs[n > 1 ? name + (1 + Math.floor(Math.random() * n)) : name], vol * kuat, nada)
}
// deru bola di papan: keras dan nadanya mengikuti laju; null = berhenti
let gel = null
export function deru(v) {
  const o = v !== null && document.visibilityState === 'visible' && audioOut()
  if (!o || !bufs.deru) {
    if (gel) { gel.g.gain.setTargetAtTime(0, gel.ctx.currentTime, 0.05); gel.s.stop(gel.ctx.currentTime + 0.3); gel = null }
    return
  }
  const t = o.ctx.currentTime
  if (!gel) {
    const s = o.ctx.createBufferSource(), g = o.ctx.createGain()
    Object.assign(s, { buffer: bufs.deru, loop: true, loopStart: PAD, loopEnd: PAD + DERU })
    g.gain.value = 0; s.connect(g).connect(o.bus); s.start(0, PAD); gel = { ctx: o.ctx, s, g }
  }
  const k = Math.min(1, v / 9)
  gel.g.gain.setTargetAtTime(0.75 * k, t, 0.06); gel.s.playbackRate.setTargetAtTime(0.75 + k * 0.4, t, 0.08)
}
/** dua lagu bergantian tiap babak ganjil-genap tiga */
const lagu = Object.entries(SONGS).map(([k, dur]) => ({ file: src('m-' + k), dur, vol: 0.26, lp: 9000 }))
export const bowlingMusic = (babak) => lagu[Math.floor(Math.max(0, babak - 1) / 3) % lagu.length]
