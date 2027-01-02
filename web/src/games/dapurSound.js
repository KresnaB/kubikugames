// Suara Dapur Ngebul: rekaman dapur sungguhan bebas hak cipta (sumber: ../assets/dapur/audio/CREDITS.md) ditambah beberapa pinjaman dari Kubiku Kart.
import { audioOut, loadAudio, playBuf, PAD } from '../lib/sound.svelte.js'

const url = import.meta.glob(['../assets/dapur/audio/*.mp3', '../assets/kart/audio/{cd,go,warn,fall,bump,block,gem,api,lastlap}.mp3'], { eager: true, query: '?url', import: 'default' })
const src = (k) => url[k.includes('/') ? `../assets/${k.replace('/', '/audio/')}.mp3` : `../assets/dapur/audio/${k}.mp3`]
// nama: [volume, jeda minimum antar bunyi (ms), berkas...]
const SFX = {
  potong: [0.3, 90, 'potong1', 'potong2', 'potong3'], jadi: [0.3, 120, 'jadi'], ambil: [0.34, 50, 'ambil1', 'ambil2'], taruh: [0.34, 50, 'taruh1', 'taruh2'], piring: [0.3, 70, 'piring1', 'piring2'],
  angkat: [0.28, 90, 'angkat'], buang: [0.3, 90, 'buang'], air: [0.34, 120, 'air'], cemplung: [0.5, 150, 'cemplung'], gosok: [0.36, 400, 'gosok'], bersih: [0.26, 150, 'bersih'],
  saji: [0.46, 150, 'saji'], pesan: [0.34, 300, 'pesan'], matang: [0.44, 200, 'matang'], pergi: [0.38, 300, 'pergi'], semprot: [0.3, 200, 'semprot'], padam: [0.36, 200, 'air'],
  lempar: [0.34, 60, 'lempar'], tangkap: [0.38, 60, 'ambil2'], lesat: [0.26, 100, 'lesat'], peluit: [0.5, 2000, 'peluit'], meong: [0.4, 700, 'meong'], usir: [0.4, 500, 'usir'],
  api: [0.34, 250, 'kart/api'], awas: [0.3, 900, 'kart/warn'], bip: [0.14, 450, 'kart/cd'], jatuh: [0.34, 300, 'kart/fall'], tabrak: [0.42, 300, 'kart/bump'], tolak: [0.16, 150, 'kart/block'], sapa: [0.24, 200, 'kart/gem'],
  hitung: [0.32, 200, 'kart/cd'], mulai: [0.4, 300, 'kart/go'], bintang: [0.3, 90, 'kart/gem'], habis: [0.34, 900, 'kart/lastlap'],
}
const SONGS = { dapur1: 123.75, dapur2: 104 }
// bunyi yang diulang: panjang tanpa bantalan PAD
const LOOP = { goreng: 5, rebus: 5 }
const bufs = {}, last = {}
export function preloadDapur() { for (const k of new Set([...Object.values(SFX).flatMap(([, , ...f]) => f), ...Object.keys(LOOP)])) bufs[k] ?? loadAudio(src(k)).then((b) => (bufs[k] = b)) }
export function dsfx(nama, kuat = 1) {
  const [vol, jeda, ...fs] = SFX[nama], now = performance.now()
  if (document.visibilityState !== 'visible' || now - (last[nama] ?? -1e9) < jeda) return
  last[nama] = now
  playBuf(bufs[fs[Math.floor(Math.random() * fs.length)]], vol * kuat)
}
const gel = {}
function ulang(k, v) {
  const o = v > 0 && document.visibilityState === 'visible' && audioOut()
  if (!o || !bufs[k]) { if (gel[k]) { const { g, s, ctx } = gel[k]; g.gain.setTargetAtTime(0, ctx.currentTime, 0.12); s.stop(ctx.currentTime + 0.8); delete gel[k] } return }
  if (!gel[k]) {
    const s = o.ctx.createBufferSource(), g = o.ctx.createGain()
    Object.assign(s, { buffer: bufs[k], loop: true, loopStart: PAD, loopEnd: PAD + LOOP[k] }); g.gain.value = 0; s.connect(g).connect(o.bus); s.start(0, PAD); gel[k] = { ctx: o.ctx, s, g, v: 0 }
  }
  if (Math.abs(gel[k].v - v) > 0.01) { gel[k].v = v; gel[k].g.gain.setTargetAtTime(v, o.ctx.currentTime, 0.25) }
}
/** desis wajan dan didih panci mengikuti banyaknya masakan di kompor; dipanggil tiap gambar */
export function dapurLatar(goreng, rebus) { ulang('goreng', goreng ? 0.3 + 0.1 * Math.min(4, goreng) : 0); ulang('rebus', rebus ? 0.26 + 0.08 * Math.min(4, rebus) : 0) }
const lagu = Object.entries(SONGS).map(([k, dur]) => ({ file: src('m-' + k), dur, vol: 0.24, lp: 9500 }))
export const dapurMusic = (ronde) => lagu[(Math.max(1, ronde) - 1) % lagu.length]
