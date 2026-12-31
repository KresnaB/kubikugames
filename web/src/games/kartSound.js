// Suara Kubiku Kart: rekaman CC0 (sumber & lisensi: ../assets/kart/audio/CREDITS.md).
// Semua berkas sudah disamakan kerasnya dan dipotong nada tingginya, jadi angka di bawah murni soal keseimbangan.
import { audioOut, loadAudio, playBuf, PAD } from '../lib/sound.svelte.js'

const url = import.meta.glob('../assets/kart/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/kart/audio/${k}.mp3`]

// panjang loop tiap lagu dalam detik (tanpa bantalan PAD)
const SONGS = { sirkuit: 97.5546, pantai: 135.7786, jungle: 85.7143, dirt: 140.4578, desert: 64, salju: 84, kue: 118.2, neon: 144.3811, langit: 116.3637 }
export const kartMusic = (id) => ({ file: src('m-' + id), dur: SONGS[id], vol: 0.36, lp: 11000 })

// nama: [volume, jeda minimum antar bunyi (ms)]
const SFX = {
  click: [0.3, 30], ready: [0.3, 30], cd: [0.34, 200], go: [0.42, 200], lap: [0.4, 200], lastlap: [0.42, 200], win: [0.46, 200],
  hop: [0.13, 250], charge: [0.2, 80], boost: [0.3, 350], throw: [0.3, 60], land: [0.26, 200], bump: [0.3, 220], wall: [0.28, 300],
  gem: [0.17, 70], box: [0.26, 80], roll: [0.1, 60], got: [0.26, 80], hitother: [0.28, 80],
  spin: [0.3, 200], sticky: [0.32, 200], block: [0.3, 200], fall: [0.32, 200],
  laser: [0.2, 90], api: [0.2, 90], boom: [0.38, 150], zap: [0.32, 300], ink: [0.34, 300], glide: [0.3, 400], ring: [0.26, 200], warn: [0.24, 700], pulse: [0.32, 200], nova: [0.32, 300],
}
const bufs = {}, last = {}
export function preloadKart() {
  for (const k of [...Object.keys(SFX), ...ENG.map((e) => e[0])]) bufs[k] ?? loadAudio(src(k)).then((b) => (bufs[k] = b))
}
export function ksfx(name, rate = 1) {
  const [vol, gap] = SFX[name], now = performance.now()
  if (now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(bufs[name], vol, rate)
}

// Mesin: tiga rekaman dengan nada dasar berbeda, dicampur dan digeser halus mengikuti laju.
const ENG = [['e1', 46], ['e2', 74], ['e3', 116]] // [berkas, nada dasar Hz]
const ENG_VOL = 0.07
let eng = null
/// v = laju (0..1.4); null = berhenti
export function engineHum(v) {
  const o = v !== null && audioOut()
  if (!o || !ENG.every(([k]) => bufs[k])) {
    if (eng) {
      const { g, l, ctx } = eng, t = ctx.currentTime
      g.gain.setTargetAtTime(0, t, 0.06)
      for (const x of l) x.s.stop(t + 0.4)
      eng = null
    }
    return
  }
  const t = o.ctx.currentTime
  if (!eng) {
    const g = o.ctx.createGain()
    g.gain.value = 0
    g.connect(o.bus)
    eng = { ctx: o.ctx, g, v, load: 1, l: ENG.map(([k]) => {
      const s = o.ctx.createBufferSource(), w = o.ctx.createGain()
      Object.assign(s, { buffer: bufs[k], loop: true, loopStart: PAD, loopEnd: PAD + 4 })
      w.gain.value = 0
      s.connect(w).connect(g)
      s.start(0, PAD)
      return { s, w }
    }) }
  }
  // laju tetap = mesin mengecil ke latar; terdengar lagi saat ngegas, mengerem, atau kena rintangan
  eng.load += Math.abs(v - eng.v) > 0.02 ? (1 - eng.load) * 0.5 : -eng.load * 0.05
  eng.v = v
  const hz = 44 + 78 * v ** 0.9, pos = Math.min(2, Math.max(0, (Math.log(hz / 46) / Math.log(116 / 46)) * 2))
  eng.l.forEach(({ s, w }, i) => {
    s.playbackRate.setTargetAtTime(hz / ENG[i][1], t, 0.12)
    w.gain.setTargetAtTime(Math.sqrt(Math.max(0, 1 - Math.abs(pos - i))), t, 0.12)
  })
  eng.g.gain.setTargetAtTime(ENG_VOL * (0.5 + 0.5 * eng.load), t, 0.15)
}
