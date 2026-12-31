// Suara Gelinding Nekat: rekaman CC0 (sumber: ../assets/gundu/audio/CREDITS.md); sisanya dipinjam dari Kubiku Kart lewat ksfx.
import { audioOut, loadAudio, playBuf, PAD } from '../lib/sound.svelte.js'
import { ksfx, preloadKart } from './kartSound.js'

const url = import.meta.glob('../assets/gundu/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/gundu/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms)]
const SFX = {
  pecah: [0.34, 150], retak: [0.3, 200], pantul: [0.3, 120], pegas: [0.3, 150], klik: [0.34, 80], lepas: [0.24, 80], cek: [0.34, 300], muncul: [0.24, 200], tabrak: [0.3, 90], dinding: [0.22, 110],
}
const GULIR = 'gulir', GULIR_DUR = 1.0556875 // panjang loop tanpa bantalan PAD
const pinjam = { wall: 'dinding', pipa: 'hop', bump: 'tabrak' } // nama dari mesin -> berkas
const bufs = {}, last = {}
export function preloadGundu() {
  preloadKart()
  for (const k of [...Object.keys(SFX), GULIR]) bufs[k] ?? loadAudio(src(k)).then((b) => (bufs[k] = b))
}
export function gsfx(name, rate = 1, vol = 1) {
  name = pinjam[name] ?? name
  if (name === 'finis') return ksfx('lap')
  if (!SFX[name]) return ksfx(name, rate)
  const [v, gap] = SFX[name], now = performance.now()
  if (now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(bufs[name], v * vol, rate * (0.95 + Math.random() * 0.1))
}

// suara menggelinding: keras dan nadanya mengikuti laju; null = berhenti
let gel = null
export function gulir(v) {
  const o = v !== null && audioOut()
  if (!o || !bufs[GULIR]) {
    if (gel) { gel.g.gain.setTargetAtTime(0, gel.ctx.currentTime, 0.05); gel.s.stop(gel.ctx.currentTime + 0.3); gel = null }
    return
  }
  const t = o.ctx.currentTime
  if (!gel) {
    const s = o.ctx.createBufferSource(), g = o.ctx.createGain()
    Object.assign(s, { buffer: bufs[GULIR], loop: true, loopStart: PAD, loopEnd: PAD + GULIR_DUR })
    g.gain.value = 0
    s.connect(g).connect(o.bus)
    s.start(0, PAD)
    gel = { ctx: o.ctx, s, g }
  }
  const k = Math.min(1, v / 13)
  gel.g.gain.setTargetAtTime(k < 0.03 ? 0 : 0.2 * k ** 0.8, t, 0.06)
  gel.s.playbackRate.setTargetAtTime(0.7 + k * 0.75, t, 0.08)
}
