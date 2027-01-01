<script>
  import { onDestroy, onMount, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, onEv, nameOf } from '../lib/net.svelte.js'
  import { gsfx, gulir, preloadGundu } from './gunduSound.js'
  import { TEMA } from './gunduTema.js'

  const SKINS = ['Hamu si hamster', 'Oren si kucing', 'Cila si kancil', 'Jing si bajing', 'Landi si landak', 'Tringgi si trenggiling', 'Kuya si kura-kura', 'Pung si kodok', 'Bebi si bebek', 'Komo si komodo', 'Tarsi si tarsius', 'Cici si kelinci', 'Musa si musang']
  const TIER = [null, 'Mudah', 'Sedang', 'Sulit']
  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let host = $derived(net.st.me === net.st.host)
  let mine = $derived(v.players.find((p) => p.id === me))
  let sendiri = $derived(v.players.length === 1)

  let stageEl = $state(), canvasEl = $state(), stageW = $state(0), stageH = $state(0)
  let engine = null
  let engineReady = $state(false), engineErr = $state(''), faces = $state.raw([])
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  let touchUi = $state(coarse), isFs = $state(false), pseudoFs = $state(false), dekat = $state(false), terkunci = $state(false), menu = $state(false)
  let full = $derived(isFs || pseudoFs)
  let hud = $state({ c: 0, e: 0, gems: 0, st: 0, pusing: false, tonton: null })
  const set = (k, x) => { if (hud[k] !== x) hud[k] = x }
  let banner = $state(null), bannerT
  function say(text, tone = 'info', ms = 1600) { banner = { text, tone, n: (banner?.n ?? 0) + 1 }; clearTimeout(bannerT); bannerT = setTimeout(() => (banner = null), ms) }

  // ---------- kendali: papan ketik, mouse (gaya trackball), sentuh, dan gamepad digabung tiap bingkai ----------
  const keys = { l: false, r: false, u: false, d: false, slow: false }
  const KEY = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd', shift: 'slow' }
  let tx = 0, ty = 0 // dorongan mouse yang belum luruh (piksel)
  let stik = $state(null) // {id, x, y, dx, dy}
  let raf, lastT = 0
  function loop(t) {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (t - lastT) / 1000)
    lastT = t
    let x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), y = (keys.u ? 1 : 0) - (keys.d ? 1 : 0)
    const l0 = Math.hypot(x, y), k = keys.slow ? 0.45 : 1
    if (l0) { x *= k / l0; y *= k / l0 }
    x += tx / 34; y -= ty / 34
    const f = Math.exp(-7 * dt)
    tx *= f; ty *= f
    if (stik) { x += stik.dx; y -= stik.dy }
    const pad = navigator.getGamepads?.().find((p) => p?.connected)
    if (pad && Math.hypot(pad.axes[0], pad.axes[1]) > 0.15) { x += pad.axes[0]; y -= pad.axes[1] }
    const l = Math.hypot(x, y)
    if (l > 1) { x /= l; y /= l }
    engine?.setInput(l < 0.04 ? 0 : x, l < 0.04 ? 0 : y)
  }
  function onKey(e, down) {
    const t = e.target?.tagName
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (v.phase !== 'main' && v.phase !== 'count') return
    if (KEY[k]) keys[KEY[k]] = down
    else if (!down || e.repeat) return
    else if (k === 'q') putar(-1)
    else if (k === 'e') putar(1)
    else if (k === 'c') zoom()
    else if (k === 'r') act({ a: 'ulang' })
    else if (k === 'f') toggleFs()
    else return
    e.preventDefault()
  }
  function lepas() { for (const k in keys) keys[k] = false; tx = ty = 0; stik = null }
  const SK = 58 // jangkauan stik sentuh (px)
  function down(e) {
    if (v.phase !== 'main' && v.phase !== 'count') return
    e.preventDefault()
    if (e.pointerType === 'mouse') { if (e.button === 0 && mine) canvasEl.requestPointerLock?.()?.catch?.(() => {}); return }
    touchUi = true
    if (stik) return
    const r = stageEl.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    stik = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 }
  }
  function move(e) {
    if (terkunci) { tx += e.movementX; ty += e.movementY; return }
    if (!stik || e.pointerId !== stik.id) return
    const r = stageEl.getBoundingClientRect()
    let dx = (e.clientX - r.left - stik.x) / SK, dy = (e.clientY - r.top - stik.y) / SK
    const l = Math.hypot(dx, dy)
    // jari melewati tepi: pusat stik ikut terseret, jadi berbalik arah tetap cepat
    if (l > 1) { stik.x += (dx - dx / l) * SK; stik.y += (dy - dy / l) * SK; dx /= l; dy /= l }
    stik.dx = dx; stik.dy = dy
  }
  const up = (e) => { if (stik && e.pointerId === stik.id) stik = null }
  const noGesture = (node) => { for (const t of ['touchstart', 'touchmove', 'gesturestart']) node.addEventListener(t, (e) => { if (e.cancelable && !e.target.closest?.('[data-scroll], button')) e.preventDefault() }, { passive: false }) }
  function putar(d) { if (engine) engine.yawWant += (d * Math.PI) / 4 }
  function zoom() { dekat = !dekat; if (engine) engine.zoom = dekat ? 1.45 : 1 }

  // ---------- mesin ----------
  const cb = {
    kirim: (run, s, i) => mine && act({ a: 'in', run, s, i }),
    sfx: (n, r, vol) => { if (document.visibilityState === 'visible') gsfx(n, r, vol) },
    kejadian(k) {
      if (k === 'pusing') say('Pusing!', 'warn', 1000)
      else if (k === 'cek') say('Titik simpan!', 'go')
      else if (k === 'jatuh') { gsfx('fall'); say('Jatuh!', 'warn', 1000) } else if (k === 'pecah') say('Pecah!', 'warn', 1000)
    },
    hud(h) {
      set('st', h.st); set('pusing', h.pusing); set('tonton', h.tonton)
      gulir(v.phase === 'main' && h.laju > 0.4 && document.visibilityState === 'visible' ? h.laju : null)
      if (!h.jam) return
      const c = Math.ceil(h.jam.c / 1000)
      if (v.timed && v.phase === 'main' && c !== hud.c && c <= 10 && c > 0) gsfx('cd')
      set('c', c); set('e', Math.floor(h.jam.e / 1000)); set('gems', h.jam.g.length)
    },
  }
  onMount(() => {
    preloadGundu()
    raf = requestAnimationFrame(loop)
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./gunduEngine.js')
        if (gone) return
        engine = new m.GunduEngine(canvasEl, me, cb)
        await engine.init()
        if (gone) return
        faces = m.potret()
        if (import.meta.env.DEV || navigator.webdriver) window.__eng = engine // untuk skrip uji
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
      cancelAnimationFrame(raf)
      ro?.disconnect()
      engine?.dispose()
      engine = null
    }
  })
  onDestroy(() => {
    clearTimeout(bannerT)
    gulir(null)
    if (document.pointerLockElement) document.exitPointerLock?.()
    if (document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {})
    try { screen.orientation?.unlock?.() } catch {}
  })
  $effect(() => {
    if (!engineReady) return
    const x = v
    untrack(() => {
      engine.setMap(x.peta, x.run, x.players)
      engine.setPhase(x.phase)
      engine.snap(x.snap)
      if (x.phase !== 'main') gulir(null)
      if (x.phase !== 'main' && x.phase !== 'count') { menu = false; lepas(); if (document.pointerLockElement) document.exitPointerLock?.() }
    })
  })
  let cd = $state(0)
  $effect(() => { const x = v; if (x.phase === 'count') untrack(() => (cd = x.cd)); else cd = 0 })
  $effect(() => onEv((e) => {
    if (e.k === 'snap') return engine?.snap(e)
    if (e.k !== 'gfx') return
    if (e.kind === 'cd') { cd = e.n; gsfx('cd') } else if (e.kind === 'go') { gsfx('go'); say('Gelinding!', 'go', 900) } else if (e.kind === 'gem') gsfx('gem', 1, e.by === me ? 1 : 0.5)
  }))
  let prevPh = null
  $effect(() => {
    const p = v.phase
    if (prevPh === 'main' && p === 'habis') gsfx('fall')
    if (prevPh === 'main' && (p === 'rest' || (p === 'over' && v.tamat))) gsfx('win')
    prevPh = p
  })
  let sisa = $state(0)
  $effect(() => {
    if (v.phase !== 'rest' && v.phase !== 'habis') return
    const end = performance.now() + v.left, f = () => (sisa = Math.max(0, Math.ceil((end - performance.now()) / 1000)))
    f()
    const t = setInterval(f, 250)
    return () => clearInterval(t)
  })

  // ---------- persiapan ----------
  const SKEY = 'kubiku:hamster'
  let didPick = false
  $effect(() => {
    if (v.phase !== 'pick' || !mine || didPick) return
    didPick = true
    const s = parseInt(localStorage.getItem(SKEY))
    if (s >= 0 && s < SKINS.length && s !== mine.skin) act({ a: 'pick', skin: s })
  })
  function skin(i) { gsfx('click'); try { localStorage.setItem(SKEY, i) } catch {} act({ a: 'pick', skin: i, ok: mine?.ok ? 1 : 0 }) }
  const atur = (o) => { if (host) { gsfx('click'); act({ a: 'set', ...o }) } }
  let papan = $derived((v.maps ?? []).map((m, i) => ({ ...m, i })).filter((m) => m.tier === v.tier))
  let belum = $derived(v.players.filter((p) => !p.ok && p.id !== net.st.host).length)

  async function toggleFs() {
    if (full) {
      pseudoFs = false
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.()
      return
    }
    try {
      if (stageEl.requestFullscreen) await stageEl.requestFullscreen()
      else if (stageEl.webkitRequestFullscreen) stageEl.webkitRequestFullscreen()
      else pseudoFs = true // iPhone: tidak ada API layar penuh untuk elemen
    } catch { pseudoFs = true }
  }
  function onFsChange() { isFs = document.fullscreenElement === stageEl || document.webkitFullscreenElement === stageEl; if (!isFs) pseudoFs = false }
  const jam = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`
  let lebar = $derived(stageW > stageH * 1.15)
  let safe = $derived(full ? 'padding: max(.7rem, env(safe-area-inset-top)) max(.7rem, env(safe-area-inset-right)) max(.7rem, env(safe-area-inset-bottom)) max(.7rem, env(safe-area-inset-left))' : '')
  let gemTotal = $derived(v.peta.isi.reduce((n, o) => n + (o.k === 'permata' ? o.p.length : 0), 0))
  let akhir = $derived(v.log.at(-1))
</script>

<svelte:window onkeydown={(e) => onKey(e, true)} onkeyup={(e) => onKey(e, false)} onblur={lepas} />
<svelte:document onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} onpointerlockchange={() => (terkunci = document.pointerLockElement === canvasEl)} onmousemove={(e) => terkunci && move(e)} />

{#snippet muka(i, cls)}{#if faces[i]}<img src={faces[i]} alt={SKINS[i]} class={cls} draggable="false" />{:else}<span class="{cls} rounded-full bg-white/20"></span>{/if}{/snippet}
{#snippet hasil()}
  <ol class="flex w-full flex-col gap-1.5 text-left" data-scroll>
    {#each v.log as l, i (i)}
      <li class="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 text-sm font-bold">
        <span class="min-w-0 flex-1 truncate">{l.name}</span>
        {#if l.lewat}<span class="text-white/70">dilewati</span>{:else}
          <span class="tabular-nums text-white/80">{jam(Math.round(l.t))}</span>
          <span class="tabular-nums text-[#7fe6ff]">◆ {l.gems}/{l.of}</span>
          <span class="w-14 text-right tabular-nums text-[#ffd23d]">+{l.pts}</span>
        {/if}
      </li>
    {/each}
  </ol>
{/snippet}

<div class="flex flex-col gap-3">
  <div
    bind:this={stageEl} bind:clientWidth={stageW} bind:clientHeight={stageH} data-theme="dark" use:noGesture
    class="stage overflow-hidden text-white select-none {full ? 'fixed inset-0 z-50 h-dvh w-screen' : `relative w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10] ${v.phase === 'pick' ? 'aspect-[5/9]' : 'aspect-[4/5]'}`}"
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={down} onpointermove={(e) => !terkunci && move(e)} onpointerup={up} onpointercancel={up}></canvas>

    {#if !engineReady}
      <div class="absolute inset-0 grid place-items-center bg-[#2a1a55] p-6 text-center"><p class="font-display text-lg font-bold">{engineErr || 'Menyiapkan papan…'}</p></div>
    {/if}

    {#if v.phase === 'main' || v.phase === 'count'}
      <div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4" style={safe}>
        <div class="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
          <div class="flex min-w-0 flex-col items-start gap-1.5">
            <span class="chip max-w-full"><span class="truncate">{v.no}. {v.peta.name}</span></span>
            <span class="chip tabular-nums" title="Permata terkumpul"><span class="text-[#7fe6ff]">◆</span> {hud.gems}/{gemTotal}</span>
          </div>
          <div class="flex flex-col items-center">
            <b class="ink font-display text-4xl leading-none tabular-nums sm:text-5xl {v.timed && hud.c <= 10 && v.phase === 'main' ? 'genting text-[#ff5a6a]' : 'text-[#ffd23d]'}">{v.timed ? jam(hud.c) : jam(hud.e)}</b>
            <span class="ink text-xs font-bold">{v.timed ? 'sisa waktu' : 'tanpa batas waktu'}</span>
          </div>
          <div class="pointer-events-auto flex flex-wrap justify-end gap-1.5">
            <button type="button" class="tool" onclick={() => putar(1)} title="Putar kamera (Q / E)">Putar</button>
            <button type="button" class="tool" class:on={dekat} onclick={zoom} title="Jarak kamera (C)">{dekat ? 'Dekat' : 'Jauh'}</button>
            <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)">{full ? 'Keluar' : 'Penuh'}</button>
            {#if mine}<button type="button" class="tool" class:on={menu} onclick={() => (menu = !menu)} aria-expanded={menu}>Menu</button>{/if}
            {#if menu}
              <div class="flex w-48 flex-col gap-1.5 rounded-2xl bg-[#1b1430]/90 p-2 text-left">
                <button type="button" class="tool w-full" onclick={() => { act({ a: 'ulang' }); menu = false }}>Kembali ke titik simpan (R)</button>
                {#if host}
                  <button type="button" class="tool w-full" onclick={() => { act({ a: 'reset' }); menu = false }}>Ulangi papan dari awal</button>
                  {#if !v.timed}<button type="button" class="tool w-full" onclick={() => { act({ a: 'skip' }); menu = false }}>Lewati papan ini</button>{/if}
                {/if}
              </div>
            {/if}
          </div>
        </div>

        <div class="flex items-end justify-between gap-2">
          <ul class="flex flex-wrap gap-1" aria-label="Pemain">
            {#each sendiri ? [] : v.players as p (p.id)}
              <li class="flex items-center gap-1 rounded-lg bg-[#1b1430]/75 p-0.5 pr-1.5 text-[11px] font-bold {p.done ? 'ring-2 ring-[#3dff8a]' : ''}">{@render muka(p.skin, 'size-6')}<span class="max-w-20 truncate">{p.name}</span>{#if p.done}<span class="text-[#3dff8a]">✓</span>{/if}</li>
            {/each}
          </ul>
          {#if hud.tonton && v.phase === 'main'}<span class="chip shrink-0">Menonton {hud.tonton}</span>
          {:else if !touchUi && !terkunci && mine && v.phase === 'main'}<span class="chip shrink-0">Klik papan untuk kendali mouse</span>{/if}
        </div>
      </div>
      {#if stik}
        <div class="pointer-events-none absolute size-32 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white/45 bg-[#1b1430]/30" style="left: {stik.x}px; top: {stik.y}px">
          <div class="absolute top-1/2 left-1/2 size-14 rounded-full border-4 border-[#1b1430] bg-[#ffd23d]" style="transform: translate(calc(-50% + {stik.dx * SK * 0.8}px), calc(-50% + {stik.dy * SK * 0.8}px))"></div>
        </div>
      {:else if touchUi && v.phase === 'main' && hud.e < 6 && mine}
        <p class="ink pointer-events-none absolute inset-x-0 bottom-[18%] text-center font-display text-lg font-bold">Sentuh dan geser untuk menggelinding</p>
      {/if}
      {#if v.phase === 'count' && cd}
        <div class="pointer-events-none absolute inset-0 grid place-items-center">
          {#key cd}<div class="pop text-center"><b class="ink font-display text-8xl leading-none text-[#ffd23d]">{cd}</b><p class="ink mt-2 max-w-md px-6 text-sm font-bold sm:text-base">{v.peta.desc}</p></div>{/key}
        </div>
      {/if}
      {#if banner}{#key banner.n}<div class="pointer-events-none absolute inset-x-0 top-[24%] text-center"><b class="ink pop inline-block font-display text-3xl sm:text-4xl {{ warn: 'text-[#ff8a6a]', go: 'text-[#7dffa8]' }[banner.tone] ?? ''}" role="status">{banner.text}</b></div>{/key}{/if}
    {/if}

    {#if v.phase === 'pick' && engineReady}
      <div class="absolute flex flex-col gap-2 bg-[#1b1430]/85 p-3 {lebar ? 'inset-y-0 right-0 w-[46%] max-w-md' : 'inset-x-0 bottom-0 max-h-[70%] rounded-t-3xl'}">
        <div class="flex gap-1.5" role="tablist" aria-label="Tingkat">
          {#each [1, 2, 3] as t (t)}<button type="button" role="tab" class="tab flex-1" aria-selected={v.tier === t} disabled={!host} onclick={() => atur({ tier: t })}>{TIER[t]}</button>{/each}
        </div>
        <ul class="daftar grid min-h-24 flex-1 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5" data-scroll>
          {#each papan as m, i (m.i)}
            <li><button type="button" class="kartu" class:pilih={m.i === v.map} disabled={!host} aria-pressed={m.i === v.map} onclick={() => atur({ map: m.i })}>
              <span class="grid size-8 shrink-0 place-items-center rounded-lg font-display font-bold text-[#1b1430]" style="background: {TEMA[m.theme]?.lantai[0]}; box-shadow: inset 0 0 0 3px {TEMA[m.theme]?.lantai[2]}">{i + 1}</span>
              <span class="min-w-0 flex-1"><b class="block truncate text-sm">{m.name}</b><span class="line-clamp-2 text-[11px] leading-tight text-white/75">{m.desc}</span></span>
              {#if v.timed}<span class="shrink-0 text-xs font-bold tabular-nums text-[#ffd23d]">{jam(m.limit)}</span>{/if}
            </button></li>
          {/each}
        </ul>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" class="tab" aria-pressed={v.timed} disabled={!host} onclick={() => atur({ timed: !v.timed })}>{v.timed ? 'Pakai waktu' : 'Santai, tanpa waktu'}</button>
          <button type="button" class="tab" aria-pressed={v.tur} disabled={!host} onclick={() => atur({ tur: !v.tur })}>{v.tur ? 'Lanjut antar papan' : 'Satu papan saja'}</button>
        </div>
        {#if mine}
          <div class="daftar flex shrink-0 gap-1 overflow-x-auto pb-1" data-scroll role="group" aria-label="Pilih hewan">
            {#each SKINS as s, i (s)}<button type="button" class="pilihan" class:pilih={mine.skin === i} aria-pressed={mine.skin === i} title={s} onclick={() => skin(i)}>{@render muka(i, 'size-10')}</button>{/each}
          </div>
        {/if}
        <div class="flex items-center gap-2">
          <ul class="flex min-w-0 flex-1 flex-wrap gap-1" aria-label="Pemain">
            {#each v.players as p (p.id)}<li class="flex items-center rounded-lg bg-white/10 p-0.5 {p.ok || p.id === net.st.host ? 'ring-2 ring-[#3dff8a]' : ''}" title="{p.name}{p.ok ? ', siap' : ''}">{@render muka(p.skin, 'size-6')}</li>{/each}
          </ul>
          {#if host && mine}<button type="button" class="go" onclick={() => act({ a: 'go' })}>Mulai</button>
          {:else if mine}<button type="button" class="go" onclick={() => { gsfx('ready'); act({ a: 'pick', ok: mine.ok ? 0 : 1 }) }}>{mine.ok ? 'Siap ✓' : 'Siap'}</button>{/if}
        </div>
        {#if !host}<p class="text-center text-[11px] text-white/70">{nameOf(net.st.host)} memilih papan dan memulai.</p>{:else if belum}<p class="text-center text-[11px] text-white/70">{belum} pemain belum menekan Siap.</p>{/if}
      </div>
    {/if}

    {#if v.phase === 'rest' || v.phase === 'habis' || v.phase === 'over'}
      <div class="absolute inset-0 grid place-items-center overflow-y-auto bg-[#1b1430]/70 p-3" style={safe} data-scroll>
        <div class="pop flex w-full max-w-md flex-col items-center gap-3 rounded-3xl border-[3px] border-[#1b1430] bg-[#3a2a78] p-4 text-center">
          <h2 class="font-display text-2xl font-bold sm:text-3xl {v.phase === 'habis' || !v.tamat && v.phase === 'over' ? 'text-[#ff9a7a]' : 'text-[#ffd23d]'}">
            {v.phase === 'habis' ? 'Waktu habis!' : v.phase === 'rest' ? 'Papan selesai!' : v.tamat ? (v.log.length > 1 ? 'Semua papan tamat!' : 'Papan tamat!') : 'Permainan selesai'}
          </h2>
          {#if v.phase === 'habis'}
            <p class="text-sm">Papan <b>{v.peta.name}</b> belum selesai. Ulangi dengan jatah waktu penuh, tapi skor kembali ke nol.</p>
          {:else if akhir && v.phase === 'rest' && v.timed}
            <p class="text-sm">Sisa waktu <b class="text-[#ffd23d]">{jam(hud.c)}</b> dibawa ke papan berikutnya.</p>
          {/if}
          {#if v.log.length}{@render hasil()}{/if}
          <p class="font-display text-xl font-bold">Skor {sendiri ? '' : 'tim '}<span class="text-[#ffd23d] tabular-nums">{v.score}</span></p>
          {#if !sendiri}
            <ul class="flex flex-wrap justify-center gap-1.5">{#each v.players as p (p.id)}<li class="flex items-center gap-1.5 rounded-xl bg-white/10 py-1 pr-2.5 pl-1 text-xs font-bold">{@render muka(p.skin, 'size-7')}<span class="max-w-24 truncate">{p.name}</span><span class="text-[#7fe6ff]">◆ {p.gems}</span></li>{/each}</ul>
          {/if}
          {#if v.phase === 'rest'}
            {#if host}<button type="button" class="go" onclick={() => act({ a: 'next' })}>Lanjut: {v.next} ({sisa})</button>{:else}<p class="text-sm">Berikutnya <b>{v.next}</b> dalam {sisa} detik</p>{/if}
          {:else if v.phase === 'habis'}
            {#if host}<div class="flex flex-wrap justify-center gap-2"><button type="button" class="go" onclick={() => act({ a: 'retry' })}>Ulangi papan ({sisa})</button><button type="button" class="tool h-auto px-4" onclick={() => act({ a: 'stop' })}>Selesai</button></div>{:else}<p class="text-sm">Menunggu keputusan {nameOf(net.st.host)} ({sisa})</p>{/if}
          {:else}<Lagi />{#if full}<button type="button" class="go" onclick={toggleFs}>Keluar layar penuh</button>{/if}{/if}
        </div>
      </div>
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    {#if touchUi}Sentuh di mana saja pada papan lalu geser: makin jauh digeser, makin kuat dorongannya.{:else}<b>WASD / panah</b> menggelinding · <b>Shift</b> pelan · <b>klik papan</b> kendali mouse · <b>Q / E</b> putar kamera · <b>C</b> jarak · <b>R</b> titik simpan · <b>F</b> layar penuh{/if}
  </p>

  <Rules title="Cara main">
    <ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.gundu.how as h (h)}<li>{h}</li>{/each}</ul>
  </Rules>
</div>

<style>
  .stage { container-type: size; touch-action: none; background: #2a1a55; -webkit-touch-callout: none; }
  .ink { paint-order: stroke fill; -webkit-text-stroke: 0.14em #1b1430; }
  .chip { display: inline-flex; align-items: center; gap: 0.3rem; border-radius: 0.8rem; background: rgb(27 20 48 / 0.8); padding: 0.2rem 0.6rem; font-size: 0.8rem; font-weight: 700; }
  .tool { display: flex; min-height: 2.1rem; min-width: 2.1rem; align-items: center; justify-content: center; border-radius: 0.75rem; background: rgb(27 20 48 / 0.8); padding: 0.25rem 0.6rem; font-size: 0.75rem; font-weight: 700; }
  .tool:hover { background: #3a2a78; }
  .tool.on { background: #2fce6b; color: #1b1430; }
  .tab { min-height: 2.25rem; border-radius: 0.8rem; padding: 0.4rem 0.5rem; font-size: 0.82rem; font-weight: 700; line-height: 1.1; background: rgb(255 255 255 / 0.12); }
  .tab[aria-selected='true'], .tab[aria-pressed='true'] { background: #ffd23d; color: #1b1430; }
  .kartu { display: flex; width: 100%; align-items: center; gap: 0.6rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.08); padding: 0.4rem 0.6rem; text-align: left; }
  .kartu:hover:not(:disabled) { background: rgb(255 255 255 / 0.16); }
  .kartu.pilih { background: rgb(255 210 61 / 0.22); box-shadow: inset 0 0 0 2px #ffd23d; }
  .pilihan { flex-shrink: 0; border-radius: 0.8rem; padding: 0.2rem; background: rgb(255 255 255 / 0.08); }
  .pilihan.pilih { background: rgb(255 210 61 / 0.3); box-shadow: inset 0 0 0 2px #ffd23d; }
  .daftar { scrollbar-width: thin; touch-action: pan-x pan-y; }
  .go { border-radius: 1rem; border: 3px solid #1b1430; background: #ffd23d; padding: 0.55rem 1.3rem; font-family: var(--font-display); font-size: 1.1rem; font-weight: 700; color: #1b1430; }
  .go:hover { background: #ffe27a; }
  .genting { animation: genting 0.5s ease-in-out infinite alternate; }
  .pop { animation: pop 0.32s cubic-bezier(0.2, 1.5, 0.5, 1); }
  @keyframes pop { from { transform: scale(0.4); opacity: 0; } }
  @keyframes genting { to { transform: scale(1.12); } }
  @media (prefers-reduced-motion: reduce) { .pop, .genting { animation: none; } }
</style>
