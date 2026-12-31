<script>
  import { onDestroy, onMount, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import Icon from '../lib/Icon.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, onEv, nameOf } from '../lib/net.svelte.js'
  import { ksfx, engineHum, preloadKart } from './kartSound.js'
  import { CHARS, COLORS } from './kartChars.js'

  const svg = import.meta.glob('../assets/kart/*.svg', { eager: true, query: '?url', import: 'default' })
  const pic = (k) => svg[`../assets/kart/${k}.svg`]
  // urutan = id item di server
  const ITEMS = [
    null,
    { id: 'roket', name: 'Roket', desc: 'Dorongan mesin roket. Kadang dapat tiga sekaligus.' },
    { id: 'reaktor', name: 'Reaktor Roket', desc: 'Roket tanpa batas selama 7 detik. Tekan berkali-kali!' },
    { id: 'slime', name: 'Slime Hijau', desc: 'Genangan licin di belakangmu. Tahan tombolnya untuk menyeretnya sebagai tameng.' },
    { id: 'bola', name: 'Bola Energi', desc: 'Melesat lurus dan memantul di pagar; dengan rem, ke belakang. Tahan tombolnya untuk jadi tameng.' },
    { id: 'kejar', name: 'Bola Pengejar', desc: 'Mengejar pembalap tepat di depanmu. Tahan tombolnya untuk jadi tameng.' },
    { id: 'emas', name: 'Bola Emas', desc: 'Memburu pembalap urutan pertama, lalu meledak.' },
    { id: 'api', name: 'Pelempar Api', desc: 'Delapan bola api kecil. Tekan cepat untuk memberondong.' },
    { id: 'cumi', name: 'Drone Cumi', desc: 'Menyemprotkan tinta ke layar semua pembalap di depanmu.' },
    { id: 'perisai', name: 'Perisai Energi', desc: 'Menahan satu serangan apa pun.' },
    { id: 'nova', name: 'Inti Nova', desc: 'Kebal, melesat, dan menabrak lawan selama 7 detik.' },
    { id: 'penyusut', name: 'Sinar Penyusut', desc: 'Semua lawan mengecil, melambat, dan kehilangan senjata.' },
    { id: 'bom', name: 'Bom Plasma', desc: 'Dilempar ke depan dan meledak. Tahan rem untuk menaruhnya di belakang.' },
    { id: 'pulsa', name: 'Pulsa Kejut', desc: 'Gelombang di sekelilingmu, juga menghapus senjata yang datang. Lompat untuk menghindar.' },
    { id: 'meteor', name: 'Kapsul Meteor', desc: 'Kemudi otomatis super kencang sampai kembali ke rombongan. Hanya mungkin didapat yang tertinggal jauh.' },
    { id: 'cakram', name: 'Cakram Balik', desc: 'Terbang lalu kembali ke tanganmu. Bisa dilempar tiga kali.' },
    { id: 'siluman', name: 'Jubah Siluman', desc: 'Tak terlihat, tak bisa diserang, dan mencuri senjata lawan.' },
  ].map((x) => x && { ...x, icon: pic(x.id) })
  const itemName = (id) => (id === 'rintang' ? 'rintangan' : (ITEMS.find((x) => x?.id === id)?.name ?? 'serangan'))
  const FX = { BOOST: 1, GLIDE: 32, WRONG: 64, TINTA: 2048, METEOR: 8192, INCAR: 16384, SERET: 32768 }
  const STATS = ['Laju', 'Akselerasi', 'Kendali', 'Traksi', 'Bobot', 'Turbo'] // urutan angka di v.parts
  const TABS = [['c', 'Pembalap', 'chars'], ['v', 'Kendaraan', 'v'], ['w', 'Roda', 'w'], ['g', 'Glider', 'g']]

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let mine = $derived(v.players.find((p) => p.id === me))
  let isPlayer = $derived(!!mine)
  let still = $derived(v.phase === 'over' || v.phase === 'rest') // tabel hasil sedang tampil

  let stageEl = $state(), canvasEl = $state(), miniEl = $state(), steerPadEl = $state()
  let engine = null
  let engineReady = $state(false)
  let engineErr = $state('')
  let faces = $state.raw({ chars: [], v: [], w: [], g: [] })

  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  let isFs = $state(false), pseudoFs = $state(false)
  let touchUi = $state(coarse)
  let autoGas = $state(coarse)
  let camFar = $state(false)

  // HUD: hanya ditulis saat nilainya berubah supaya DOM tidak ikut 20x per detik
  let hud = $state({ rank: 1, lap: 1, kmh: 0, item: 0, cnt: 0, roll: false, item2: 0, cnt2: 0, roll2: false, fx: 0, drift: 0, gems: 0, done: false, left: 0 })
  let order = $state([])
  let orderSig = ''
  let rollIdx = $state(1)
  let lastSpeedT = 0
  const set = (k, x) => { if (hud[k] !== x) hud[k] = x }

  let banner = $state(null)
  let bannerT
  function say(text, tone = 'info', icon = null, ms = 1900) {
    banner = { text, tone, icon, n: (banner?.n ?? 0) + 1 }
    clearTimeout(bannerT)
    bannerT = setTimeout(() => (banner = null), ms)
  }

  // ---------- kendali ----------
  const keys = { left: false, right: false, gas: false, brake: false, drift: false }
  const touch = $state({ steer: 0, gas: false, brake: false, drift: false })
  let steerPid = null
  let lastSent = ''
  function sendInput(force = false) {
    if (!isPlayer || still) return
    const st = Math.round((touch.steer || (keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 10) / 10
    const brake = keys.brake || touch.brake
    const drift = keys.drift || touch.drift
    // saat hitung mundur gas harus ditekan sendiri (start turbo); tombol drift ikut dihitung sebagai gas
    const gas = !brake && (keys.gas || touch.gas || (v.phase === 'count' ? drift : autoGas))
    engine?.setLocalInput({ steer: st, gas, brake, drift })
    const sig = `${st}|${+gas}|${+brake}|${+drift}`
    if (!force && sig === lastSent) return
    lastSent = sig
    act({ a: 'in', st, gas: +gas, brk: +brake, dr: +drift })
  }
  const press = (k) => ({
    onpointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch[k] = true; if (k === 'drift' && v.phase === 'race') ksfx('hop'); sendInput() },
    onpointerup: () => { touch[k] = false; sendInput() },
    onpointercancel: () => { touch[k] = false; sendInput() },
    oncontextmenu: (e) => e.preventDefault(),
  })
  // browser tidak mengirim `click` untuk jari kedua, jadi semua tombol balapan memakai pointerdown;
  // gestur bawaan (cubit, ketuk dua kali, seleksi) dimatikan supaya beberapa jari bisa menekan bersamaan
  const multiTouch = (node) => { for (const t of ['touchstart', 'touchmove', 'gesturestart']) node.addEventListener(t, (e) => e.cancelable && e.preventDefault(), { passive: false }) }
  // ditahan = diseret di belakang sebagai tameng, dilepas = dipakai; senjata yang tidak bisa diseret langsung dipakai server
  function holdItem(down) {
    if (isPlayer && v.phase === 'race' && (!down || (hud.item && !hud.roll))) act({ a: down ? 'hold' : 'rel' })
  }
  function onKey(e, down) {
    const t = e.target?.tagName
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return
    if ((t === 'BUTTON' || t === 'SUMMARY') && (e.key === ' ' || e.key === 'Enter') && v.phase !== 'race') return
    const k = e.key.toLowerCase()
    if (k === 'arrowleft' || k === 'a') keys.left = down
    else if (k === 'arrowright' || k === 'd') keys.right = down
    else if (k === 'arrowup' || k === 'w') keys.gas = down
    else if (k === 'arrowdown' || k === 's') keys.brake = down
    else if (k === 'shift' || k === 'z') { if (down && !keys.drift && v.phase === 'race' && isPlayer) ksfx('hop'); keys.drift = down }
    else if (k === ' ' || k === 'x' || k === 'e') { if (!e.repeat) holdItem(down) }
    else if (k === 'f') { if (down && !e.repeat) toggleFs() }
    else if (k === 'c') { if (down && !e.repeat) toggleCam() }
    else return
    e.preventDefault()
    sendInput()
  }
  function releaseAll() {
    for (const k in keys) keys[k] = false
    Object.assign(touch, { steer: 0, gas: false, brake: false, drift: false })
    if (hud.fx & FX.SERET) holdItem(false)
    sendInput()
  }
  function steerTo(e) {
    const r = steerPadEl.getBoundingClientRect(), rel = ((e.clientX - r.left) / r.width) * 2 - 1
    touch.steer = Math.abs(rel) < 0.08 ? 0 : Math.max(-1, Math.min(1, rel * 1.25))
    sendInput()
  }
  const steerDown = (e) => { e.preventDefault(); touchUi = true; steerPid = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); steerTo(e) }
  const steerMove = (e) => { if (e.pointerId === steerPid) steerTo(e) }
  const steerUp = (e) => { if (e.pointerId === steerPid) { steerPid = null; touch.steer = 0; sendInput() } }

  // ---------- garasi: pembalap, kendaraan, roda, glider ----------
  const KEY = 'kubiku:kart-rakit'
  let pick = $state({ c: 0, v: 0, w: 0, g: 0 })
  let tab = $state('c')
  let pickLeft = $state(0)
  let stageW = $state(0), stageH = $state(0), panelH = $state(0)
  let side = $derived(stageW > stageH * 1.15) // layar lebar: panel di kanan; layar tegak: panel di bawah
  let didPick = false
  const opts = (k) => (k === 'c' ? CHARS.map((c) => [c.name, c.kind]) : (v.parts?.[k] ?? []))
  $effect(() => {
    if (v.phase !== 'pick' || !mine || didPick) return
    didPick = true
    const now = { c: mine.char, v: mine.kit[0], w: mine.kit[1], g: mine.kit[2] }
    let last
    try { last = JSON.parse(localStorage.getItem(KEY)) } catch {}
    for (const k in now) if (Number.isInteger(last?.[k]) && last[k] >= 0 && last[k] < untrack(() => opts(k)).length) now[k] = last[k]
    pick = now
    if (last && !mine.ok) act({ a: 'pick', ...now })
  })
  function choose(k, i) {
    if (mine?.ok) return
    pick[k] = i
    ksfx('click')
    act({ a: 'pick', ...pick })
  }
  // panel menutupi sebagian kanvas, jadi kart digeser ke tengah bagian yang terlihat
  $effect(() => {
    if (!engineReady) return
    engine.showGlider = tab === 'g'
    engine.shift = side ? [0.26, -0.04] : [0, stageH ? (panelH / stageH) * 0.5 - 0.05 : 0]
  })
  function ready() {
    try { localStorage.setItem(KEY, JSON.stringify(pick)) } catch {}
    ksfx('ready')
    act({ a: 'pick', ...pick, ok: 1 })
  }
  $effect(() => {
    if (v.phase !== 'pick' && v.phase !== 'rest') return
    const end = performance.now() + v.cd * 1000
    const f = () => (pickLeft = Math.max(0, Math.ceil((end - performance.now()) / 1000)))
    f()
    const t = setInterval(f, 250)
    return () => clearInterval(t)
  })

  // ---------- data dari server ----------
  function ingest(s) {
    if (!s) return
    engine?.applySnap(s)
    set('left', s.f > 0 ? Math.ceil(s.f / 1000) : 0)
    const rows = []
    for (const r of s.ks) {
      const [id, , , , , spd, lap, rank, item, roll, fx, drift, , , done, cnt, gems] = r
      rows.push({ id, rank, done: !!done, item })
      if (id !== me && (isPlayer || rank !== 1)) continue
      set('rank', rank); set('lap', lap); set('gems', gems); set('fx', fx); set('done', !!done)
      const now = performance.now()
      if (now - lastSpeedT > 110) {
        lastSpeedT = now
        set('kmh', Math.round((Math.abs(spd) / 100) * 3))
        if (id === me) engineHum(v.phase === 'race' && !done && document.visibilityState === 'visible' ? Math.min(1.4, Math.abs(spd) / 4500) : null)
      }
      if (id !== me) continue
      set('item', item); set('cnt', cnt); set('roll', roll > 0)
      set('item2', r[20]); set('cnt2', r[21]); set('roll2', !!r[22])
      if (drift > hud.drift) ksfx('charge', [1, 1.19, 1.41][drift - 1])
      set('drift', drift)
    }
    rows.sort((a, b) => a.rank - b.rank)
    const sig = rows.map((o) => `${o.id}:${+o.done}:${o.item}`).join()
    if (sig !== orderSig) { orderSig = sig; order = rows }
  }
  let rollTimer
  $effect(() => {
    if (!hud.roll && !hud.roll2) return
    rollTimer = setInterval(() => { rollIdx = (rollIdx % (ITEMS.length - 1)) + 1; ksfx('roll') }, 110)
    return () => clearInterval(rollTimer)
  })

  // sirene selama ada senjata yang mengejar
  let aimed = $derived(v.phase === 'race' && isPlayer && !!(hud.fx & FX.INCAR))
  $effect(() => {
    if (!aimed) return
    ksfx('warn')
    const t = setInterval(() => ksfx('warn'), 800)
    return () => clearInterval(t)
  })

  const THRUST = ['roket', 'reaktor', 'meteor']
  // senjata yang didengar semua orang dan yang hanya didengar pemakainya
  function useSound(item, by) {
    if (item === 'penyusut') ksfx('zap')
    else if (item === 'pulsa') ksfx('pulse')
    else if (!by) return
    else if (THRUST.includes(item)) ksfx('boost')
    else if (item === 'nova') ksfx('nova')
    else if (item === 'api') ksfx('api')
    else if (item === 'bola' || item === 'kejar' || item === 'emas') ksfx('laser')
    else if (item === 'cumi') ksfx('ink')
    else if (item === 'perisai' || item === 'siluman') ksfx('charge', 1.19)
    else ksfx('throw')
  }
  const LAUNCH = ['', 'Start bagus!', 'Start turbo!']
  $effect(() => onEv((e) => {
    if (e.k === 'snap') return ingest(e)
    if (e.k !== 'kfx') return
    engine?.event(e)
    const by = e.by === me, to = e.to === me
    switch (e.kind) {
      case 'cd': ksfx('cd'); engine?.applyPhase('count', e.n); break
      case 'go': ksfx('go'); say('GAS!', 'go', null, 1100); lastSent = ''; engine?.applyPhase('race', 0); break
      case 'launch': if (by) { ksfx('boost'); setTimeout(() => say(LAUNCH[e.lvl], 'boost'), 500) } break
      case 'use': useSound(e.item, by); break
      case 'box': if (by) ksfx('box'); break
      case 'gem': if (by) ksfx('gem'); break
      case 'got': if (by) ksfx('got'); break
      case 'pad': case 'draft': if (by) { ksfx('boost'); if (e.kind === 'draft') say('Selancar angin!', 'boost') } break
      case 'drift_boost': if (by) ksfx('boost'); break
      case 'trick': if (by) { ksfx('charge', 1.41); say('Trik!', 'boost', null, 900) } break
      case 'land': if (by) ksfx(e.trick ? 'boost' : 'land'); break
      case 'bump': if (e.a === me || e.b === me) ksfx('bump'); break
      case 'wall': if (by) ksfx('wall'); break
      case 'pantul': if (by) ksfx('bump'); break
      case 'hit':
        if (to) { ksfx(e.item === 'slime' ? 'sticky' : 'spin'); say(e.by && !by ? `Kena ${itemName(e.item)} dari ${nameOf(e.by)}!` : `Kena ${itemName(e.item)}!`, 'warn', pic(e.item)) }
        else if (by) { ksfx('hitother'); say(`${nameOf(e.to)} kena ${itemName(e.item)}!`, 'boost', pic(e.item)) }
        break
      case 'block': if (to) { ksfx('block'); say('Serangan tertahan!', 'boost', pic(e.item)) } break
      case 'dodge': if (by) { ksfx('hop'); say('Gelombang terlewati!', 'boost', pic('pulsa')) } break
      case 'fall': if (by) { ksfx('fall'); say('Jatuh! Glider mengangkatmu', 'warn') } break
      case 'boom': ksfx('boom'); break
      case 'ink': if (to) { ksfx('ink'); say(`Tinta dari ${nameOf(e.by)}!`, 'warn', pic('cumi')) } break
      case 'steal': if (by) say(`${itemName(e.item)} curian dari ${nameOf(e.to)}!`, 'boost', pic(e.item)); else if (to) say(`${nameOf(e.by)} mencuri ${itemName(e.item)}!`, 'warn', pic(e.item)); break
      case 'glide': if (by) { ksfx('glide') } break
      case 'ring': if (by) ksfx('ring'); break
      case 'lap': if (by) { ksfx(e.lap === e.total ? 'lastlap' : 'lap'); say(e.lap === e.total ? 'Lap terakhir!' : `Lap ${e.lap} dari ${e.total}`, e.lap === e.total ? 'go' : 'info') } break
      case 'finish':
        if (by) { ksfx(e.rank === 1 ? 'win' : 'go'); say(`Finis urutan ${e.rank}!`, 'go', null, 3500) } else if (e.rank === 1) say(`${nameOf(e.by)} finis pertama!`, 'warn')
    }
  }))

  $effect(() => {
    if (!engineReady) return
    const view = v
    // untrack: ingest membaca hud; tanpa ini snapshot lama diputar ulang tiap HUD berubah
    untrack(() => {
      engine.setPlayers(view.players)
      engine.applyPhase(view.phase, view.cd)
      ingest(view.snap)
      if (view.phase !== 'race') engineHum(null)
    })
  })
  $effect(() => { if (still) banner = null }) // jangan terbawa ke balapan berikutnya
  $effect(() => { if (engineReady) engine.setMini(miniEl) })
  $effect(() => { autoGas; v.phase; untrack(() => sendInput(true)) })

  onMount(preloadKart)
  // satu mesin per lintasan: di mode Tur kanvas diganti ({#key}) tiap balapan, jadi mesin lama dibuang dan yang baru dibuat
  $effect(() => {
    const canvas = canvasEl
    if (!canvas) return
    let gone = false, ro
    ;(async () => {
      try {
        const { KartEngine } = await import('./kartEngine.js')
        if (gone) return
        engine = new KartEngine(canvas, v.track, v.players, me, v.cc)
        engine.camFar = camFar
        if (import.meta.env.DEV) window.__eng = engine // untuk skrip uji
        faces = engine.portraits()
        engineReady = true
        ro = new ResizeObserver(() => engine?.resize())
        ro.observe(stageEl)
      } catch (err) {
        engineErr = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(err)
      }
    })()
    return () => {
      gone = true
      engineReady = false
      ro?.disconnect()
      engine?.dispose()
      engine = null
    }
  })
  onDestroy(() => {
    clearTimeout(bannerT)
    engineHum(null)
    if (document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {})
    try { screen.orientation?.unlock?.() } catch {}
  })

  // ---------- layar penuh ----------
  async function toggleFs() {
    if (isFs || pseudoFs) {
      pseudoFs = false
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.()
      return
    }
    try {
      if (stageEl.requestFullscreen) await stageEl.requestFullscreen()
      else if (stageEl.webkitRequestFullscreen) stageEl.webkitRequestFullscreen()
      else pseudoFs = true // iPhone: tidak ada API layar penuh untuk elemen
      if (touchUi) await screen.orientation?.lock?.('landscape').catch(() => {})
    } catch { pseudoFs = true }
  }
  function onFsChange() {
    isFs = document.fullscreenElement === stageEl || document.webkitFullscreenElement === stageEl
    if (!isFs) { pseudoFs = false; try { screen.orientation?.unlock?.() } catch {} }
  }
  function toggleCam() { camFar = !camFar; if (engine) engine.camFar = camFar }

  const fmt = (ms) => (ms ? `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}` : '--')
  let P = $derived(Object.fromEntries(v.players.map((p) => [p.id, p])))
  let held = $derived(ITEMS[hud.roll ? rollIdx : hud.item])
  let held2 = $derived(ITEMS[hud.roll2 ? (rollIdx % (ITEMS.length - 1)) + 1 : hud.item2])
  let canGuard = $derived(hud.cnt === 1 && !hud.roll && [3, 4, 5].includes(hud.item)) // sama dengan can_trail di server
  let podium = $derived([...v.players].sort((a, b) => a.place - b.place))
  let tour = $derived(v.tour.length > 1)
  let full = $derived(isFs || pseudoFs)
  let stats = $derived(v.parts ? STATS.map((_, i) => v.parts.v[pick.v][2][i] + v.parts.w[pick.w][2][i] + v.parts.g[pick.g][2][i]) : [])
  let safe = $derived(full ? 'padding: max(.7rem, env(safe-area-inset-top)) max(.7rem, env(safe-area-inset-right)) max(.7rem, env(safe-area-inset-bottom)) max(.7rem, env(safe-area-inset-left))' : '')
</script>

<svelte:window onkeydown={(e) => onKey(e, true)} onkeyup={(e) => onKey(e, false)} onblur={releaseAll} onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} />

{#snippet charge(w)}
  <div class="flex gap-1 rounded-full bg-[#1b1430]/75 p-1.5" aria-hidden="true">
    {#each ['#2ee6c8', '#ffb52e', '#ff4fd8'] as c, i (i)}<span class="h-2.5 rounded-full transition-colors {w}" style="background: {hud.drift > i ? c : 'rgb(255 255 255 / .16)'}"></span>{/each}
  </div>
{/snippet}

{#snippet face(ch, color, cls)}
  <span class="grid shrink-0 place-items-center overflow-hidden rounded-xl {cls}" style="background: {COLORS[color % 8]}">
    {#if faces.chars[ch]}<img src={faces.chars[ch]} alt={CHARS[ch].name} class="size-full scale-110 object-contain" draggable="false" />{/if}
  </span>
{/snippet}

{#snippet riders()}
  <ul class="flex flex-wrap gap-1 {side ? 'w-[45%]' : ''}" aria-label="Pemain">
    {#each v.players as p (p.id)}
      <li class="relative flex items-center gap-1 rounded-lg bg-[#1b1430]/80 p-0.5 text-[11px] font-bold text-white {p.ok ? 'ring-2 ring-[#3dff8a]' : ''}" title="{p.name}{p.ok ? ', siap' : ''}">
        {@render face(p.char, p.color, 'size-7 !rounded-md')}<span class="hidden max-w-20 truncate pr-1 {side ? 'lg:inline' : ''}">{p.name}</span>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="flex flex-col gap-3">
  <div
    bind:this={stageEl}
    bind:clientWidth={stageW}
    bind:clientHeight={stageH}
    data-theme="dark"
    class="stage overflow-hidden select-none {full ? 'fixed inset-0 z-50 h-dvh w-screen' : `relative w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10] ${v.phase === 'pick' ? 'aspect-[5/8]' : 'aspect-[4/5]'}`}"
    ontouchstart={() => (touchUi = true)}
  >
    {#key v.track.id}<canvas bind:this={canvasEl} class="block size-full"></canvas>{/key}

    {#if !engineReady}
      <div class="absolute inset-0 grid place-items-center bg-[#2a1a55] p-6 text-center">
        <p class="font-display text-lg font-bold text-white">{engineErr || 'Menyiapkan lintasan…'}</p>
      </div>
    {/if}

    {#if v.phase === 'race' && hud.fx & FX.BOOST}<div class="rush pointer-events-none absolute inset-0"></div>{/if}
    {#if v.phase === 'race' && isPlayer}
      <!-- tinta: noda besar di tengah, tepi layar tetap terbaca -->
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 size-full transition-opacity duration-500 {hud.fx & FX.TINTA ? 'opacity-95' : 'opacity-0'}" aria-hidden="true" fill="#1b1430">
        <path d="M30 14c9-6 16 2 20 8s13 2 12 12-7 9-9 15 1 13-9 14-13-7-20-7-14-3-13-13 9-10 10-17 1-6 9-12Z" /><path d="M70 40c8-5 16 0 18 8s-2 12-3 18-6 13-15 11-9-9-13-14-8-9-3-15 10-4 16-8Z" />
        <ellipse cx="74" cy="22" rx="8" ry="7" /><ellipse cx="22" cy="74" rx="9" ry="7" /><ellipse cx="88" cy="32" rx="3" ry="4" /><ellipse cx="46" cy="78" rx="5" ry="4" /><path d="M36 55h3v22a1.5 2 0 0 1-3 0ZM68 72h3.5v16a1.75 2 0 0 1-3.5 0Z" />
      </svg>
      {#if aimed}<div class="aim pointer-events-none absolute inset-0"></div>{/if}
    {/if}

    {#if engineReady && v.phase !== 'pick' && !still}
      <div class="pointer-events-none absolute inset-0 flex flex-col p-2.5 sm:p-4" style={safe}>
        <div class="relative flex items-start justify-between gap-2">
          <!-- kiri: peringkat, lap, Kubik -->
          <div class="flex flex-col items-start gap-1.5">
            <div class="flex items-end gap-1 leading-none">
              <span class="ink font-display text-6xl font-bold sm:text-7xl {['', 'text-[#ffd23d]', 'text-[#e6ecff]', 'text-[#ffa56b]'][hud.rank] ?? 'text-white'}">{hud.rank}</span>
              <span class="ink pb-1.5 font-display text-xl font-bold text-white/90 sm:text-2xl">/{v.players.length}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="chip whitespace-nowrap">Lap {Math.min(hud.lap, v.laps)}/{v.laps}</span>
              <span class="chip whitespace-nowrap">{tour ? `Tur ${v.race_no}/${v.tour.length}` : `${v.cc}cc`}</span>
              <span class="chip"><img src={pic('kubik')} alt="Kubik" class="size-4" />{hud.gems}</span>
            </div>
            {#if hud.fx & FX.WRONG}<span class="chip !bg-[#e23b4e]">Arah salah, putar balik!</span>{/if}
            {#if aimed}<span class="chip !bg-[#e23b4e]">{canGuard ? 'Dibidik! Tahan senjata untuk menangkis' : 'Awas, ada yang membidikmu!'}</span>{/if}
          </div>

          <!-- tengah: slot item -->
          {#if v.items_on && isPlayer && !touchUi}
            <div class="absolute left-1/2 top-0 -translate-x-1/2">{@render slot('size-18')}</div>
          {/if}

          <!-- kanan: tombol & peta -->
          <div class="flex flex-col items-end gap-1.5">
            <div class="pointer-events-auto flex gap-1">
              <button type="button" class="tool" class:on={autoGas} onclick={() => (autoGas = !autoGas)} title="Gas otomatis" aria-pressed={autoGas}>Gas<span class="hidden sm:inline">&nbsp;otomatis</span></button>
              <button type="button" class="tool" onclick={toggleCam} title="Jarak kamera (C)" aria-label="Ganti jarak kamera"><Icon name="eye" class="size-4" /></button>
              <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)" aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'}>
                {#if full}<Icon name="x" class="size-4" />{:else}<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>{/if}
              </button>
            </div>
            <canvas bind:this={miniEl} class="size-24 sm:size-36"></canvas>
          </div>
        </div>

        <!-- urutan balapan -->
        <ol class="mt-3 hidden w-max flex-col gap-1 {touchUi ? '' : 'md:flex'}">
          {#each order as o (o.id)}
            {@const p = P[o.id]}
            {#if p}
              <li class="flex items-center gap-1.5 rounded-xl py-0.5 pl-0.5 pr-2 text-xs font-bold text-white {o.id === me ? 'bg-[#6d3fe0]' : 'bg-[#1b1430]/70'}">
                <span class="w-4 text-center font-display">{o.rank}</span>
                {@render face(p.char, p.color, 'size-7 !rounded-lg')}
                <span class="max-w-24 truncate">{p.name}</span>
                {#if o.done}<Icon name="check" class="size-3.5 text-[#3dff8a]" />{:else if o.item}<img src={ITEMS[o.item].icon} alt="" class="size-5" />{/if}
              </li>
            {/if}
          {/each}
        </ol>

        <div class="flex-1"></div>

        <!-- bawah: isian drift & laju -->
        <div class="flex items-end justify-center gap-3">
          {#if isPlayer && v.phase === 'race' && hud.fx & FX.GLIDE}
            <span class="chip {touchUi ? 'mb-32' : ''}">Tahan {touchUi ? 'Rem' : 'S / ↓'} untuk menukik</span>
          {:else if isPlayer && !touchUi && v.phase === 'race'}
            {@render charge('w-9 sm:w-12')}
          {/if}
        </div>
        {#if !touchUi && v.phase === 'race'}
          <div class="ink absolute bottom-4 right-5 font-display text-4xl font-bold tabular-nums text-white">{hud.kmh}<span class="ml-1 text-base">km/j</span></div>
        {/if}
      </div>
    {/if}

    <!-- hitung mundur -->
    {#if v.phase === 'count' && engineReady}
      <div class="pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center gap-2 text-center">
        {#if v.cd > 3}
          {#if tour}<span class="ink font-display text-xl font-bold text-[#ffd23d] sm:text-3xl">Balapan {v.race_no} dari {v.tour.length}</span>{/if}
          <span class="ink font-display text-4xl font-bold text-white sm:text-6xl">{v.track.name}</span>
        {:else}
          {#key v.cd}<span class="ink pop font-display text-8xl font-bold text-[#ffd23d] sm:text-9xl">{v.cd}</span>{/key}
        {/if}
        {#if isPlayer}<span class="chip !text-sm">Tekan {touchUi ? 'tombol GAS' : 'W / ↑'} tepat setelah angka 1 muncul untuk start turbo</span>{/if}
      </div>
    {/if}

    {#if banner && !still}
      {#key banner.n}
        <div class="pointer-events-none absolute inset-x-0 top-[27%] flex justify-center px-4">
          <div class="pop ink flex items-center gap-2 text-center font-display text-2xl font-bold sm:text-4xl {{ warn: 'text-[#ff9aa5]', boost: 'text-[#7af5df]', go: 'text-[#ffd23d]', info: 'text-white' }[banner.tone]}">
            {#if banner.icon}<img src={banner.icon} alt="" class="size-9 sm:size-12" />{/if}{banner.text}
          </div>
        </div>
      {/key}
    {/if}
    {#if hud.left > 0 && v.phase === 'race'}
      <div class="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center"><span class="chip !bg-[#e23b4e]">Balapan ditutup dalam {hud.left} detik</span></div>
    {/if}

    {#snippet slot(size)}
      <div class="relative">
        <button type="button" onpointerdown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); holdItem(true) }} onpointerup={() => holdItem(false)} onpointercancel={() => holdItem(false)}
          onclick={(e) => { if (!e.detail) { holdItem(true); holdItem(false) } }} oncontextmenu={(e) => e.preventDefault()} disabled={!hud.item || hud.roll} title="Pakai senjata (Spasi)" aria-label={held ? `Pakai ${held.name}` : 'Slot senjata kosong'}
          class="slot pointer-events-auto {size} {hud.item && !hud.roll ? 'full' : ''} {hud.fx & FX.SERET ? 'guard' : ''}">
          {#if held}<img src={held.icon} alt="" class="size-[82%] {hud.roll ? 'opacity-80' : ''}" draggable="false" />{/if}
          {#if hud.cnt > 1 && !hud.roll}<b class="ink absolute -bottom-1.5 -right-1 font-display text-2xl text-white">×{hud.cnt}</b>{/if}
        </button>
        <!-- slot kedua: maju sendiri setelah slot depan kosong -->
        <span class="slot2 {touchUi ? '-left-6 -top-5' : '-right-11 top-0'}" role="img" aria-label={held2 && !hud.roll2 ? `Berikutnya: ${held2.name}` : 'Slot kedua kosong'}>
          {#if held2}<img src={held2.icon} alt="" class="size-[84%] {hud.roll2 ? 'opacity-70' : ''}" draggable="false" />{/if}
          {#if hud.cnt2 > 1 && !hud.roll2}<b class="ink absolute -bottom-1 -right-1 font-display text-sm text-white">×{hud.cnt2}</b>{/if}
        </span>
      </div>
    {/snippet}

    <!-- kontrol sentuh -->
    {#if touchUi && isPlayer && engineReady && (v.phase === 'race' || v.phase === 'count')}
      <div use:multiTouch class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 sm:p-4" style={safe}>
        <div bind:this={steerPadEl} role="slider" tabindex="-1" aria-label="Setir" aria-valuemin="-1" aria-valuemax="1" aria-valuenow={touch.steer}
          class="pad pointer-events-auto relative h-20 w-40 overflow-hidden !rounded-full sm:h-24 sm:w-56"
          onpointerdown={steerDown} onpointermove={steerMove} onpointerup={steerUp} onpointercancel={steerUp}>
          <Icon name="right" class="absolute left-3 top-1/2 size-7 -translate-y-1/2 rotate-180 opacity-70" /><Icon name="right" class="absolute right-3 top-1/2 size-7 -translate-y-1/2 opacity-70" />
          <span class="absolute left-1/2 top-1/2 size-14 rounded-full border-4 border-[#1b1430] bg-[#ffd23d] sm:size-16" style="transform: translate(calc(-50% + {touch.steer * 2.6}rem), -50%)"></span>
        </div>
        <div class="flex items-end gap-2">
          <div class="flex flex-col items-center gap-2">
            {#if v.items_on}{@render slot('size-15 sm:size-18')}{/if}
            <button type="button" class="pad h-12 w-15 text-xs sm:w-18" class:hold={touch.brake} {...press('brake')}>Rem</button>
          </div>
          <div class="flex flex-col items-center gap-2">
            {@render charge('w-4 sm:w-5')}
            {#if !autoGas}<button type="button" class="pad h-12 w-20 text-sm sm:w-24" class:hold={touch.gas} {...press('gas')}>Gas</button>{/if}
            <button type="button" class="pad big size-20 text-base sm:size-24" class:hold={touch.drift} {...press('drift')}>{v.phase === 'count' ? 'GAS' : 'DRIFT'}</button>
          </div>
        </div>
      </div>
    {/if}

    <!-- garasi -->
    {#if v.phase === 'pick' && engineReady}
      <div class="pointer-events-none absolute inset-0 p-2.5 sm:p-4" style={safe}>
        <div class="relative flex size-full flex-col justify-between gap-2">
          <div class="flex items-start justify-between gap-2 {side ? 'w-[45%]' : ''}">
            <div>
              <h2 class="ink font-display text-xl font-bold leading-tight text-white {side ? 'lg:text-4xl' : ''}">Rakit kartmu</h2>
              <span class="chip mt-1">{tour ? `Tur ${v.tour.length} balapan` : v.track.name} · {v.cc}cc · {v.laps} lap</span>
            </div>
            <div class="pointer-events-auto flex items-center gap-1.5">
              <span class="ink font-display text-3xl font-bold tabular-nums text-[#ffd23d] sm:text-5xl" role="timer" aria-label="Sisa waktu {pickLeft} detik">{pickLeft}</span>
              <button type="button" class="tool" onclick={toggleFs} aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'}>
                {#if full}<Icon name="x" class="size-4" />{:else}<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>{/if}
              </button>
            </div>
          </div>
          {#if side}{@render riders()}{/if}
          <div bind:clientHeight={panelH} class="garage pointer-events-auto flex flex-col gap-1.5 overflow-y-auto rounded-2xl border-[3px] border-[#1b1430] bg-[#2b1c5c]/95 p-2 {side ? 'absolute right-0 top-1/2 max-h-full w-[52%] -translate-y-1/2 lg:gap-3 lg:p-4' : ''}">
            {#if isPlayer}
              <div class="grid grid-cols-4 gap-1" role="tablist" aria-label="Bagian kart">
                {#each TABS as [k, label] (k)}
                  <button type="button" role="tab" aria-selected={tab === k} class="tab" onclick={() => { tab = k; ksfx('click') }}>{label}</button>
                {/each}
              </div>
              <div class="grid grid-cols-4 gap-1.5" role="tabpanel">
                {#each opts(tab) as [name, desc], i (tab + i)}
                  {@const on = pick[tab] === i}
                  <button type="button" onclick={() => choose(tab, i)} disabled={mine.ok} aria-pressed={on} aria-label="{name}, {desc}" title={name}
                    class="relative overflow-hidden rounded-xl border-[3px] transition {side ? 'h-[clamp(2.7rem,15cqh,5.6rem)]' : 'h-13'} {on ? 'border-[#ffd23d] bg-[#7c4df0]' : 'border-transparent bg-white/12 hover:bg-white/20'} {mine.ok && !on ? 'opacity-35' : ''}">
                    {#if faces[TABS.find((t) => t[0] === tab)[2]][i]}<img src={faces[TABS.find((t) => t[0] === tab)[2]][i]} alt="" class="absolute inset-0 size-full scale-125 object-contain" draggable="false" />{/if}
                  </button>
                {/each}
              </div>
              <div class="min-h-9">
                <p class="font-display text-base font-bold leading-tight text-white lg:text-xl">{opts(tab)[pick[tab]]?.[0]}</p>
                <p class="text-xs font-semibold leading-tight text-white/75">{opts(tab)[pick[tab]]?.[1]}{tab === 'c' ? ' · hanya penampilan' : ''}</p>
              </div>
              <div class="flex items-end gap-3">
                <dl class="flex flex-1 flex-col gap-1">
                  {#each STATS as label, i (label)}
                    <div class="flex items-center gap-2 text-[11px] font-bold leading-none text-white/85 lg:text-xs">
                      <dt class="w-16 lg:w-20">{label}</dt>
                      <dd class="h-2 flex-1 overflow-hidden rounded-full bg-white/15 lg:h-2.5" aria-label="{stats[i]?.toFixed(1)} dari 6,5"><span class="block h-full rounded-full bg-[#ffd23d] transition-[width] duration-300" style="width: {(stats[i] / 6.5) * 100}%"></span></dd>
                    </div>
                  {/each}
                </dl>
                <button type="button" class="go" onclick={ready} disabled={mine.ok}>{mine.ok ? 'Menunggu…' : 'Siap!'}</button>
              </div>
            {/if}
            {#if !side}{@render riders()}{/if}
          </div>
        </div>
      </div>
    {/if}

    <!-- klasemen sela tur & podium -->
    {#if still}
      <div class="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#1b1430]/70 p-1.5 sm:p-3">
        <div class="m-auto flex w-full max-w-lg flex-col gap-2 rounded-3xl border-[3px] border-[#1b1430] bg-[#2b1c5c] p-3 text-white sm:gap-3 sm:p-4">
          {#if v.phase === 'over'}
          <h2 class="text-center font-display text-2xl font-bold sm:text-3xl">{podium[0]?.id === me ? 'Kamu juara' : `${podium[0]?.name} juara`}{tour ? ' tur' : ''}!</h2>
          <div class="flex items-end justify-center gap-2">
            {#each [1, 0, 2] as i (i)}
              {@const p = podium[i]}
              {#if p}
                <div class="flex w-24 flex-col items-center sm:w-28">
                  {@render face(p.char, p.color, 'size-16 !rounded-2xl sm:size-20')}
                  <span class="mt-1 max-w-full truncate text-xs font-bold">{p.name}</span>
                  <span class="mt-1 grid w-full place-items-center rounded-t-xl font-display text-2xl font-bold text-[#1b1430] {['h-16 bg-[#ffd23d]', 'h-11 bg-[#d5dcf5]', 'h-8 bg-[#ffa56b]'][i]}">{i + 1}</span>
                </div>
              {/if}
            {/each}
          </div>
          {:else}
            <div class="flex items-center justify-between gap-3">
              <div>
                <h2 class="font-display text-xl font-bold leading-tight sm:text-3xl">Klasemen tur</h2>
                <p class="text-xs font-semibold text-white/80 sm:text-sm">Balapan {v.race_no} dari {v.tour.length} selesai. Berikutnya: <b class="text-[#ffd23d]">{v.tour[v.race_no]}</b></p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="font-display text-2xl font-bold tabular-nums text-[#ffd23d]" role="timer" aria-label="Mulai dalam {pickLeft} detik">{pickLeft}</span>
                {#if isPlayer}<button type="button" class="go" disabled={mine.ok} onclick={() => { ksfx('ready'); act({ a: 'next' }) }}>{mine.ok ? 'Menunggu…' : 'Lanjut'}</button>{/if}
              </div>
            </div>
          {/if}
          <ol class="flex flex-col gap-1">
            {#each podium as p (p.id)}
              <li class="flex items-center gap-2 rounded-xl px-2.5 {touchUi ? 'py-0.5' : 'py-1'} text-sm {p.id === me ? 'bg-[#6d3fe0]' : 'bg-white/8'}">
                <span class="w-5 text-center font-display font-bold">{p.place}</span>
                <span class="size-3 shrink-0 rounded" style="background: {COLORS[p.color % 8]}"></span>
                <span class="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                {#if tour}
                  <!-- posisi finis tiap balapan, lalu total poin -->
                  {#each p.pos as r, i (i)}<span class="w-6 rounded-md text-center text-xs font-bold tabular-nums {['', 'bg-[#ffd23d] text-[#1b1430]', 'bg-[#d5dcf5] text-[#1b1430]', 'bg-[#ffa56b] text-[#1b1430]'][r] ?? 'bg-white/12'}" title="Balapan {i + 1}: finis urutan {r}">{r}</span>{/each}
                  <span class="min-w-7 text-right font-display font-bold tabular-nums sm:min-w-15">{p.pts}<span class="hidden sm:inline">&nbsp;poin</span></span>
                {:else}
                  <span class="text-xs font-semibold tabular-nums text-white/80">{p.done ? fmt(p.time_ms) : `Lap ${p.lap}/${v.laps}`}</span>
                {/if}
              </li>
            {/each}
          </ol>
          {#if v.phase === 'over'}<Lagi />{/if}
          {#if full && v.phase === 'over'}<button type="button" class="go mx-auto" onclick={toggleFs}>Keluar layar penuh</button>{/if}
        </div>
      </div>
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    {#if touchUi}Buka layar penuh dan miringkan HP untuk tampilan paling luas.{:else}<b>WASD / panah</b> setir · <b>Shift</b> lompat, drift, dan trik · <b>Spasi</b> senjata (tahan = tameng) · <b>C</b> kamera · <b>F</b> layar penuh{/if}
  </p>

  <Rules title="Cara main dan daftar senjata">
    <ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.kart.how as h (h)}<li>{h}</li>{/each}</ul>
    <h3 class="mt-4 font-bold text-fg">Senjata</h3>
    <ul class="mt-2 grid gap-2 sm:grid-cols-2">
      {#each ITEMS.slice(1) as it (it.id)}
        <li class="flex items-center gap-2.5 rounded-xl bg-well p-2"><img src={it.icon} alt="" class="size-10 shrink-0" /><div><b class="text-fg">{it.name}</b><p class="text-xs">{it.desc}</p></div></li>
      {/each}
    </ul>
  </Rules>
</div>

<style>
  .stage { container-type: size; touch-action: none; background: #2a1a55; -webkit-touch-callout: none; }
  .ink { paint-order: stroke fill; -webkit-text-stroke: 0.14em #1b1430; }
  .chip { display: inline-flex; align-items: center; gap: 0.3rem; border-radius: 0.8rem; background: rgb(27 20 48 / 0.8); padding: 0.2rem 0.6rem; font-size: 0.8rem; font-weight: 700; color: #fff; }
  .tool { display: flex; height: 2.1rem; min-width: 2.1rem; align-items: center; justify-content: center; border-radius: 0.75rem; background: rgb(27 20 48 / 0.8); padding: 0 0.6rem; font-size: 0.75rem; font-weight: 700; color: #fff; }
  .tool:hover { background: #3a2a78; }
  .tool.on { background: #2fce6b; color: #1b1430; }
  .slot { position: relative; display: grid; place-items: center; border-radius: 1.3rem; border: 4px solid #1b1430; background: rgb(255 255 255 / 0.22); box-shadow: inset 0 0 0 3px rgb(255 255 255 / 0.5); }
  .slot.full { background: #7c4df0; box-shadow: inset 0 0 0 3px #ffd23d; animation: got 0.35s ease-out; }
  .slot:active { transform: scale(0.94); }
  .slot.guard { background: #19a7c9; box-shadow: inset 0 0 0 3px #8af0ff; }
  .slot2 { position: absolute; display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 0.8rem; border: 3px solid #1b1430; background: #4a3590; box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.35); pointer-events: none; }
  .pad { pointer-events: auto; display: grid; place-items: center; border-radius: 1.2rem; border: 3px solid #1b1430; background: rgb(43 28 92 / 0.72); font-family: var(--font-display); font-weight: 700; color: #fff; touch-action: none; }
  .pad.big { border-radius: 999px; background: #ff7a1f; color: #1b1430; }
  .pad.hold { background: #ffd23d; color: #1b1430; transform: scale(0.95); }
  .go { border-radius: 1rem; border: 3px solid #1b1430; background: #ffd23d; padding: 0.6rem 1.4rem; font-family: var(--font-display); font-size: 1.15rem; font-weight: 700; color: #1b1430; white-space: nowrap; }
  .go:hover:not(:disabled) { background: #ffe27a; }
  .go:disabled { background: #b9abdf; }
  .rush { background: radial-gradient(ellipse at center, transparent 52%, rgb(255 240 190 / 0.4) 100%); }
  .aim { box-shadow: inset 0 0 0 5px #ff3f5f, inset 0 0 60px rgb(255 63 95 / 0.7); animation: aim 0.4s ease-in-out infinite alternate; }
  .garage { scrollbar-width: none; touch-action: pan-y; }
  .tab { border-radius: 0.7rem; padding: 0.45rem 0.2rem; font-size: 0.78rem; font-weight: 700; line-height: 1; color: rgb(255 255 255 / 0.8); background: rgb(27 20 48 / 0.55); }
  .tab[aria-selected='true'] { background: #ffd23d; color: #1b1430; }
  .pop { animation: pop 0.32s cubic-bezier(0.2, 1.5, 0.5, 1); }
  @keyframes pop { from { transform: scale(0.4); opacity: 0; } }
  @keyframes got { from { transform: scale(1.35); } }
  @keyframes aim { from { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .pop, .aim, .slot.full { animation: none; } }
</style>
