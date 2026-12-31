// Musik latar & efek suara: rekaman CC0 dari internet (sumber & lisensi: ../assets/audio/CREDITS.md).
// Tiap game punya lagu sendiri; beranda, lobi, dan layar akhir memakai lagu 'lobby'. Kubiku Kart: ../games/kartSound.js.
const KEY = 'kubiku:sound'
const DEFAULTS = { music: true, sfx: true, mvol: 0.75, svol: 0.75 }

const num01 = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d)

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY))
    if (raw && typeof raw === 'object') {
      return {
        music: typeof raw.music === 'boolean' ? raw.music : DEFAULTS.music,
        sfx: typeof raw.sfx === 'boolean' ? raw.sfx : DEFAULTS.sfx,
        mvol: num01(raw.mvol, DEFAULTS.mvol),
        svol: num01(raw.svol, DEFAULTS.svol),
      }
    }
  } catch {}
  return { ...DEFAULTS }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ music: sound.music, sfx: sound.sfx, mvol: sound.mvol, svol: sound.svol }))
  } catch {}
}

export const sound = $state(load())

let ctx = null
let sfxBus = null
let musicBus = null
let musicVis = null
let musicLp = null
let unlocked = false
let inParty = false
let playing = false
let hideTimer = null
// level bus (sesudahnya ada compressor/limiter di master supaya keras tapi tidak pecah)
const MUSIC_GAIN = 2.0 // pada slider 100%
const SFX_GAIN = 2.9
const musicGainVal = () => (sound.music && inParty ? MUSIC_GAIN * sound.mvol * cur.vol : 0)
const sfxGainVal = () => (sound.sfx ? SFX_GAIN * sound.svol : 0)

function ramp(param, to, dur = 0.18) {
  if (!ctx) return
  const t = ctx.currentTime
  param.cancelScheduledValues(t)
  param.setValueAtTime(param.value, t)
  param.linearRampToValueAtTime(to, t + dur)
}

function ensureCtx() {
  if (!unlocked) return null
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!AC) return null
    ctx = new AC()

    // master: compressor + limiter ringan -> keras, tapi aman dari clipping saat banyak suara bertumpuk
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.knee.value = 8
    comp.ratio.value = 6
    comp.attack.value = 0.004
    comp.release.value = 0.2
    const master = ctx.createGain()
    master.gain.value = 1.1
    comp.connect(master)
    master.connect(ctx.destination)

    sfxBus = ctx.createGain()
    sfxBus.gain.value = sfxGainVal()
    sfxBus.connect(comp)

    musicBus = ctx.createGain()
    musicBus.gain.value = 0
    musicVis = ctx.createGain()
    musicVis.gain.value = document.visibilityState === 'hidden' ? 0 : 1
    const lp = (musicLp = ctx.createBiquadFilter())
    lp.type = 'lowpass'
    lp.frequency.value = cur.lp
    lp.Q.value = 0.5
    musicBus.connect(musicVis)
    musicVis.connect(lp)
    lp.connect(comp)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// ---- Lagu ----
const url = import.meta.glob('../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const src = (k) => url[`../assets/audio/${k}.mp3`]
// panjang loop dalam detik (tanpa bantalan PAD); semua berkas sudah disamakan kerasnya
const SONGS = {
  lobby: 130.1695, dor: 102.2486, guess: 125, chain: 137.143, story: 98.0715, impostor: 56.0857, bluff: 60, werewolf: 106.667,
  tod: 133.0909, pasar: 64.8711, ludo: 64, habis: 66.2347, jarah: 125, tangga: 97.2161, goat: 107.6809, monster: 124.8023,
  ular: 125, golf: 95.6434, bohong: 111.6203, cangkul: 113.3387, poker: 125, blackjack: 116.8572, sudoku: 124.4445,
}
const songs = {}
const songOf = (id) => (songs[id] ??= { file: src('m-' + id), dur: SONGS[id], vol: 0.3, lp: 11000 })

let cur = songOf('lobby')
let switchTimer = null
let trackFile = cur

function applyTrack() {
  if (cur.file !== trackFile.file) bufs.delete(cur.file) // satu lagu terurai memakan puluhan MB, jangan ditimbun
  cur = trackFile
  if (ctx) musicLp.frequency.setTargetAtTime(cur.lp, ctx.currentTime, 0.1)
}

// ---- Berkas audio ----
// Isi loop diperpanjang PAD detik di kedua ujung, jadi jeda bawaan encoder mp3 tidak terdengar di sambungan.
export const PAD = 0.1
const bufs = new Map()
export function loadAudio(url) {
  if (!bufs.has(url)) {
    bufs.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`audio ${r.status}`))))
      .then((b) => new OfflineAudioContext(2, 1, 32000).decodeAudioData(b)) // 32 kHz: hemat sepertiga memori
      .catch((e) => { bufs.delete(url); console.warn(e); return null }))
  }
  return bufs.get(url)
}
/// keluaran efek suara untuk pemutar di luar berkas ini; null bila dimatikan / belum boleh bunyi
export function audioOut() {
  const c = sound.sfx && ensureCtx()
  return c && c.state === 'running' ? { ctx: c, bus: sfxBus } : null
}

let song = null
let songTry = 0
async function playFile(c) {
  const n = ++songTry, b = await loadAudio(c.file)
  if (n !== songTry) return
  if (!b) { playing = false; return } // gagal unduh: dicoba lagi saat musik dinyalakan / tab dibuka kembali
  const s = ctx.createBufferSource()
  Object.assign(s, { buffer: b, loop: true, loopStart: PAD, loopEnd: PAD + c.dur })
  s.connect(musicBus)
  s.start(0, PAD + (c.pos ?? 0))
  song = { s, c, at: ctx.currentTime - (c.pos ?? 0) }
}

/// ganti musik latar: id game atau 'lobby'; `file` {file, dur, vol, lp} memakai lagu itu. Pindah lagu memakai fade singkat.
export function setMusicTrack(id, file = null) {
  file ??= songOf(SONGS[id] ? id : 'lobby')
  if (file.file === trackFile.file) return
  trackFile = file
  clearTimeout(switchTimer)
  if (!ctx || !playing) return applyTrack()
  ramp(musicBus.gain, 0, 0.3)
  switchTimer = setTimeout(() => { stopLoop(); applyTrack(); syncMusic(0.6) }, 330)
}

function startLoop() {
  if (playing || !ctx || !inParty || !sound.music || document.visibilityState === 'hidden') return
  playing = true
  playFile(cur)
}

function stopLoop() {
  playing = false
  songTry++
  if (song) { song.c.pos = (ctx.currentTime - song.at) % song.c.dur; song.s.stop(); song = null }
}

function syncMusic(fade = 0.35) {
  if (!ctx || !musicBus) return
  const want = inParty && sound.music && document.visibilityState === 'visible'
  ramp(musicBus.gain, want ? musicGainVal() : 0, fade)
  if (want) startLoop()
  else stopLoop()
}

export function setMusicActive(on) {
  inParty = !!on
  if (inParty && sound.music && unlocked) ensureCtx()
  syncMusic(inParty ? 0.45 : 0.3)
}

export function toggleMusic() {
  sound.music = !sound.music
  if (sound.music && !sound.mvol) sound.mvol = DEFAULTS.mvol
  save()
  unlocked = true
  ensureCtx()
  syncMusic(0.25)
}

export function toggleSfx() {
  sound.sfx = !sound.sfx
  if (sound.sfx && !sound.svol) sound.svol = DEFAULTS.svol
  save()
  unlocked = true
  ensureCtx()
  if (sfxBus) ramp(sfxBus.gain, sfxGainVal(), 0.08)
}

/// slider volume: kind = 'music' | 'sfx', v = 0..1 (0 sama dengan mati)
export function setVolume(kind, v) {
  v = num01(v, 0)
  if (kind === 'music') { sound.mvol = v; sound.music = v > 0 } else { sound.svol = v; sound.sfx = v > 0 }
  save()
  if (!ctx) return
  if (kind === 'music') syncMusic(0.08)
  else if (sfxBus) ramp(sfxBus.gain, sfxGainVal(), 0.05)
}

// ---- Efek ----
/// putar satu efek; laju sedikit diacak supaya bunyi berulang tidak monoton
export function playBuf(b, vol, rate = 1) {
  const o = b && audioOut()
  if (!o) return
  const s = o.ctx.createBufferSource(), g = o.ctx.createGain()
  s.buffer = b
  s.playbackRate.value = rate * (0.97 + Math.random() * 0.06)
  g.gain.value = vol * 0.72
  s.connect(g).connect(o.bus)
  s.start()
}

// nama: [volume, jeda minimum antar bunyi (ms), jumlah variasi berkas]
const SFX = {
  click: [0.3, 30], chat: [0.2, 80], join: [0.32, 60], ready: [0.32, 60], allready: [0.38, 200], start: [0.42, 200], turn: [0.36, 100],
  card: [0.28, 70, 3], play: [0.32, 40], chip: [0.3, 60], coin: [0.26, 80], dice: [0.34, 200], move: [0.24, 65], hit: [0.36, 90],
  tick: [0.3, 200], win: [0.46, 200], lose: [0.4, 200],
  drum: [0.34, 800], tirai: [0.3, 300], boing: [0.36, 200], tawa: [0.34, 600], tepuk: [0.36, 900], // panggung Bual-bualan
  putt: [0.36, 60], cup: [0.38, 120], plung: [0.32, 120], // Golf Bersama
}
const fx = {}, last = {}
function preloadSfx() {
  for (const [k, [, , n = 1]] of Object.entries(SFX)) for (let i = 1; i <= n; i++) { const f = n > 1 ? k + i : k; loadAudio(src(f)).then((b) => (fx[f] = b)) }
}
export function sfx(name) {
  const [vol, gap, n = 1] = SFX[name], now = performance.now()
  if (now - (last[name] ?? -1e9) < gap) return
  last[name] = now
  playBuf(fx[n > 1 ? name + (1 + Math.floor(Math.random() * n)) : name], vol)
}

// Buka AudioContext hanya setelah interaksi pertama pengguna (aturan autoplay browser)
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (unlocked && ctx?.state === 'running') return
    if (!unlocked) preloadSfx()
    unlocked = true
    ensureCtx()
    syncMusic(0.45)
  }
  // pointerdown sentuhan di HP bukan "aktivasi pengguna", jadi AudioContext tetap suspended.
  // Dengarkan juga event yang dihitung browser sebagai izin memutar suara.
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true })

  // Redupkan musik saat tab disembunyikan, nyalakan lagi saat kembali terlihat
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !musicVis) return
    clearTimeout(hideTimer)
    if (document.visibilityState === 'hidden') {
      ramp(musicVis.gain, 0, 0.3)
      hideTimer = setTimeout(stopLoop, 320)
    } else {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      ramp(musicVis.gain, 1, 0.45)
      if (inParty && sound.music) {
        ramp(musicBus.gain, musicGainVal(), 0.45)
        startLoop()
      }
    }
  })
}
