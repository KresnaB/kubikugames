<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf, onEv } from '../lib/net.svelte.js'
  import { bsfx, preloadBiliar } from './biliarSound.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ikut = $derived(v.players.find((p) => p.id === me))
  let giliranku = $derived(v.phase === 'aim' && v.turn === me)
  let pemukul = $derived(v.players.find((p) => p.id === v.turn))
  const nama = (id) => (id === me ? 'Kamu' : v.players.find((p) => p.id === id)?.name ?? '')
  const MODE = { 8: 'Bola 8', 9: 'Bola 9', 15: 'Bola 15' }

  let stageEl = $state(), canvasEl = $state(), engine = null, mod = $state.raw(null)
  let siap3d = $state(false), galat = $state('')
  let isFs = $state(false), pseudoFs = $state(false), full = $derived(isFs || pseudoFs)
  let kamera = $state('stik'), tenaga = $state(0), efek = $state({ x: 0, y: 0 }), terkirim = $state(-1)
  let bisaPukul = $derived(giliranku && terkirim !== v.no)
  const bola = (n) => mod?.ikonBola(n)

  // ---------- mesin ----------
  onMount(() => {
    preloadBiliar()
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./biliarEngine.js')
        if (gone) return
        engine = new m.BiliarEngine(canvasEl, { sfx: bsfx, bidik: kirimBidik, taruh: kirimTaruh })
        await engine.init()
        if (gone) return engine?.dispose()
        mod = m
        if (import.meta.env.DEV || navigator.webdriver) window.__bil = engine // untuk skrip uji
        siap3d = true
        antre.splice(0).forEach((f) => f())
        ro = new ResizeObserver(() => engine?.resize())
        ro.observe(stageEl)
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null }
  })
  // event bisa datang sebelum mesinnya siap (baru tersambung di tengah pukulan)
  const antre = [], nanti = (f) => (siap3d ? f() : antre.push(f))
  const lepasEv = onEv((e) => {
    if (e.k === 'pukul') { const t = performance.now(); nanti(() => engine.pukul({ ...e, lewat: (e.lewat ?? 0) + performance.now() - t })) }
    else if (e.k === 'bidik') { if (e.id !== me) engine?.bidikan(e) }
    else if (e.k === 'taruh') { if (e.id !== me) engine?.taruhLain(e.x, e.z) }
  })
  onDestroy(() => { lepasEv(); clearTimeout(tBidik); clearTimeout(tTaruh); cancelAnimationFrame(rafIsi); if (document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {}) })
  let noLama = null
  $effect(() => {
    if (!siap3d) return
    const x = v, s = giliranku
    untrack(() => {
      const k = `${x.no}:${x.ronde}:${x.turn}:${x.phase === 'aim'}`
      if (k !== noLama) { noLama = k; tenaga = 0; efek = { x: 0, y: 0 }; isi = 0; if (s) bsfx('kapur') }
      engine.set(x, s)
    })
  })

  // ---------- kirim ----------
  let tBidik = 0, tTaruh = 0, akhirTaruh = null
  const ramai = () => net.st.players.filter((p) => p.on && !p.bot).length > 1
  function kirimBidik() {
    if (tBidik || !ramai()) return
    tBidik = setTimeout(() => { tBidik = 0; if (engine && giliranku) act({ a: 'bidik', ang: engine.ang, pow: tenaga, sx: efek.x, sy: efek.y }) }, 90)
  }
  function kirimTaruh(x, z, akhir) {
    akhirTaruh = { x, z }
    if (akhir) { clearTimeout(tTaruh); tTaruh = 0; return act({ a: 'taruh', x, z, akhir: true }) }
    if (!tTaruh && ramai()) tTaruh = setTimeout(() => { tTaruh = 0; act({ a: 'taruh', ...akhirTaruh }) }, 90)
  }
  function pukul() {
    if (!bisaPukul || tenaga < 0.03 || !engine) { aturTenaga(0); return }
    const [x, z] = engine.letakPutih()
    terkirim = v.no
    act({ a: 'pukul', ang: engine.ang, pow: tenaga, sx: efek.x, sy: efek.y, no: v.no, ...(v.tangan ? { x, z } : {}) })
  }
  function aturTenaga(p) { tenaga = Math.min(1, Math.max(0, p)); engine?.setTenaga(tenaga); kirimBidik() }
  function aturEfek(x, y) { const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } efek = { x, y }; engine?.setEfek(x, y); kirimBidik() }

  // ---------- kendali ----------
  const pegang = new Map()
  let cubit = 0
  function down(e) {
    if (e.pointerType === 'mouse' && e.button) return
    canvasEl.setPointerCapture?.(e.pointerId); pegang.set(e.pointerId, [e.clientX, e.clientY])
    if (pegang.size === 1) engine?.down(e.clientX, e.clientY, e.pointerType !== 'mouse')
    else cubit = jarak()
  }
  const jarak = () => { const [a, b] = [...pegang.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
  function move(e) {
    if (!pegang.has(e.pointerId)) return
    pegang.set(e.pointerId, [e.clientX, e.clientY])
    if (pegang.size > 1) { const d = jarak(); if (cubit) engine?.zoom((cubit - d) / 260); cubit = d } else if (!cubit) engine?.move(e.clientX, e.clientY)
  }
  function up(e) { if (!pegang.delete(e.pointerId)) return; if (!pegang.size) { engine?.up(e.clientX, e.clientY); cubit = 0 } }
  function wheel(e) { e.preventDefault(); engine?.zoom(Math.sign(e.deltaY) * 0.07) }
  const roda = (el) => { el.addEventListener('wheel', wheel, { passive: false }); return { destroy: () => el.removeEventListener('wheel', wheel) } }
  // tenaga: tarik ke bawah lalu lepas
  let tuas = $state(), tarik = false
  function tuasKe(e) { const b = tuas.getBoundingClientRect(); aturTenaga((e.clientY - b.top - 14) / (b.height - 28)) }
  const tuasDown = (e) => { if (!bisaPukul) return; tarik = true; tuas.setPointerCapture(e.pointerId); tuasKe(e) }
  const tuasUp = () => { if (!tarik) return; tarik = false; pukul() }
  const tuasBatal = () => { tarik = false; aturTenaga(0) }
  // efek bola putih
  let pad = $state(), geserPad = false
  const padKe = (e) => { const b = pad.getBoundingClientRect(); aturEfek(((e.clientX - b.left) / b.width - 0.5) * 2.5, (0.5 - (e.clientY - b.top) / b.height) * 2.5) }
  const padDown = (e) => { if (!bisaPukul) return; geserPad = true; pad.setPointerCapture(e.pointerId); padKe(e) }
  // spasi: tahan untuk mengisi tenaga, lepas untuk memukul
  let isi = 0, rafIsi = 0
  function isiTenaga() {
    const t0 = performance.now()
    const f = () => { if (!isi) return; const u = ((performance.now() - t0) / 1500) % 2; aturTenaga(u < 1 ? u : 2 - u); rafIsi = requestAnimationFrame(f) }
    isi = 1; f()
  }
  const putaran = (e) => (e.shiftKey ? 0.0008 : 0.005)
  const tombol = new Set()
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return
    const k = e.key.toLowerCase()
    if (k === ' ') { if (g === 'BUTTON' && !isi && !giliranku) return; if (!e.repeat && bisaPukul && !isi) isiTenaga() }
    else if (k === 'escape' && isi) { isi = 0; aturTenaga(0) }
    else if (k === 'arrowleft' || k === 'arrowright') engine?.putar((k === 'arrowleft' ? -1 : 1) * putaran(e) * (e.repeat ? 2 : 1))
    else if ('wasd'.includes(k) && bisaPukul) aturEfek(efek.x + (k === 'd') * 0.1 - (k === 'a') * 0.1, efek.y + (k === 'w') * 0.1 - (k === 's') * 0.1)
    else if (k === 'c') gantiKamera()
    else if (k === 'f') toggleFs()
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { if (e.key === ' ' && isi) { isi = 0; e.preventDefault(); pukul() } }
  // tombol putar halus: ditahan = terus berputar
  let tPutar = 0
  function mulaiPutar(s) { let n = 0; const f = () => { n++; engine?.putar(s * (n < 12 ? 0.0012 : n < 40 ? 0.003 : 0.009)) }; f(); clearInterval(tPutar); tPutar = setInterval(f, 30) }
  const stopPutar = () => clearInterval(tPutar)
  onDestroy(() => clearInterval(tPutar))
  function gantiKamera() { kamera = kamera === 'stik' ? 'atas' : 'stik'; engine?.setMode(kamera) }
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

  // ---------- waktu ----------
  let sisa = $state(0)
  $effect(() => {
    const end = performance.now() + v.left_ms
    if (!v.left_ms) { sisa = 0; return }
    const f = () => (sisa = Math.max(0, end - performance.now()))
    f()
    const t = setInterval(f, 250)
    return () => clearInterval(t)
  })
  let detik = $derived(Math.ceil(sisa / 1000)), frak = $derived(v.total_ms ? Math.min(1, sisa / v.total_ms) : 0)

  // ---------- papan ----------
  const sisaGrup = (p) => (p.grup === null ? null : v.bola.map((b) => b[0]).filter((n) => (p.grup ? n > 8 : n > 0 && n < 8)).sort((a, b) => a - b))
  let klasemen = $derived(v.pihak.map((p, k) => ({ ...p, k })).sort((a, b) => b.menang - a.menang || b.poin - a.poin))
  let suruh = $derived.by(() => {
    if (!giliranku) return ''
    if (v.tangan) return v.tangan === 'kepala' ? 'Seret bola putih di belakang garis, lalu pecah' : 'Bola di tangan: seret bola putih ke mana saja'
    if (v.mode !== 8) return `Sentuh bola ${v.sasaran[0]} lebih dulu`
    if (v.sasaran.length === 1 && v.sasaran[0] === 8) return 'Masukkan bola 8 untuk menang'
    const g = v.pihak[v.giliran].grup
    return g === null ? 'Meja terbuka: bola mana saja selain 8' : `Bolamu: ${g ? 'belang 9-15' : 'polos 1-7'}`
  })
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={() => { if (isi) { isi = 0; aturTenaga(0) } }} />
<svelte:document onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} />

{#snippet ikon(n, cls = 'size-5')}<img src={bola(n)} alt={n === 0 ? 'bola putih' : `bola ${n}`} class="{cls} shrink-0" draggable="false" />{/snippet}
{#snippet pip(p)}{#if v.target > 1}<span class="flex gap-0.5" title="Menang {p.menang} dari {v.target} ronde">{#each Array(v.target) as _, i (i)}<i class="size-2 rounded-full {i < p.menang ? 'bg-[#ffd23d]' : 'bg-white/25'}"></i>{/each}</span>{/if}{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark"
    class="stage overflow-hidden text-white select-none {full ? 'fixed inset-0 z-50 h-dvh w-screen' : 'relative aspect-[9/15.5] max-h-[calc(100dvh-1rem)] w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10]'}">
    <canvas bind:this={canvasEl} use:roda class="block size-full" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}
      aria-label="Meja biliar. Seret untuk membidik, panah kiri dan kanan untuk menggeser halus, tahan spasi untuk memukul."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#0d1512] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyusun bola…'}</p></div>
    {:else}
      <!-- papan skor -->
      <div class="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 p-2 sm:p-3" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="flex items-start justify-between gap-2">
          {#if v.mode === 8}
            {#each v.pihak as p, k (k)}
              <div class="pihak" class:aktif={v.giliran === k && v.phase !== 'over'} class:kanan={k === 1}>
                <div class="flex items-center gap-1.5" class:flex-row-reverse={k === 1}>
                  <span class="text-lg leading-none">{avatarOf(v.giliran === k && v.turn ? v.turn : p.next)}</span>
                  <b class="min-w-0 truncate text-xs sm:text-sm">{p.ids.map(nama).join(' & ')}</b>
                  {@render pip(p)}
                </div>
                <div class="flex min-h-5 flex-wrap items-center gap-0.5" class:flex-row-reverse={k === 1}>
                  {#if p.grup === null}<span class="text-[11px] text-white/65">{v.pecah ? 'Menunggu pecah' : 'Kelompok belum ditentukan'}</span>
                  {:else}{#each sisaGrup(p) as n (n)}{@render ikon(n, 'size-[1.05rem] sm:size-5')}{:else}{@render ikon(8, 'size-5')}<span class="text-[11px] font-bold text-[#ffd23d]">tinggal bola 8</span>{/each}{/if}
                </div>
              </div>
            {/each}
          {:else}
            <div class="flex min-w-0 flex-wrap gap-1.5">
              {#each v.pihak as p, k (k)}
                <div class="pihak kecil" class:aktif={v.giliran === k && v.phase !== 'over'}>
                  <span class="text-base leading-none">{avatarOf(p.ids[0])}</span><b class="max-w-20 truncate text-xs">{nama(p.ids[0])}</b>
                  <b class="text-sm text-[#ffd23d] tabular-nums" title={v.mode === 15 ? 'poin' : 'bola masuk'}>{p.poin}</b>{@render pip(p)}
                </div>
              {/each}
            </div>
          {/if}
        </div>
        <div class="flex items-start justify-between gap-2">
          <span class="chip">{MODE[v.mode]}{#if v.target > 1}<span class="opacity-70">ronde {v.ronde}</span>{/if}{#if v.mode !== 8 && v.sasaran[0]}<span class="flex items-center gap-1 opacity-90">berikutnya {@render ikon(v.sasaran[0], 'size-4')}</span>{/if}</span>
          <div class="pointer-events-auto flex gap-1.5">
            <button type="button" class="tool" onclick={gantiKamera} title="Ganti kamera (C)">{kamera === 'stik' ? 'Dari atas' : 'Dari stik'}</button>
            <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)">{full ? 'Keluar' : 'Penuh'}</button>
          </div>
        </div>
      </div>

      <!-- pesan wasit dan giliran -->
      <div class="pointer-events-none absolute inset-x-0 top-[21%] flex flex-col items-center gap-1.5 px-14 text-center sm:top-[19%]" aria-live="polite">
        {#if v.pesan && v.phase === 'aim'}{#key v.pesan.teks + v.no}<p class="pesan" class:buruk={v.pesan.buruk}>{v.pesan.teks}</p>{/key}{/if}
      </div>

      {#if v.phase === 'aim'}
        <div class="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-1.5 px-[5.4rem] pb-3" style={full ? 'padding-bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          {#if giliranku}
            <p class="chip suruh">{suruh}</p>
            <div class="pointer-events-auto flex gap-2">
              {#each [[-1, 'Putar bidikan sedikit ke kiri', 'M15 5l-7 7 7 7'], [1, 'Putar bidikan sedikit ke kanan', 'M9 5l7 7-7 7']] as [s, t, d] (s)}
                <button type="button" class="halus" aria-label={t} title={t} onpointerdown={() => mulaiPutar(s)} onpointerup={stopPutar} onpointerleave={stopPutar} onpointercancel={stopPutar} onclick={(e) => { if (!e.detail) engine?.putar(s * 0.002) }}><svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path {d} /></svg></button>
              {/each}
            </div>
          {:else}<p class="chip">{avatarOf(v.turn)} {nama(v.turn)} sedang membidik{pemukul && !pemukul.on ? ' (terputus)' : ''}</p>{/if}
          <div class="flex w-full max-w-56 items-center gap-2" role="timer" aria-label="Sisa waktu {detik} detik">
            <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-black/50"><span class="block h-full rounded-full {detik <= 10 ? 'bg-[#ff6b5e]' : 'bg-[#ffd23d]'}" style="width:{frak * 100}%"></span></span>
            <b class="rounded-md bg-black/60 px-1.5 text-sm tabular-nums {detik <= 10 && giliranku ? 'text-[#ff9a8a]' : ''}">{detik}</b>
          </div>
        </div>
      {/if}

      {#if giliranku}
        <!-- efek bola putih -->
        <div class="absolute bottom-3 left-2.5 flex flex-col items-center gap-1 sm:left-4" style={full ? 'bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          <button type="button" bind:this={pad} class="pad" aria-label="Titik pukul bola putih: kanan {Math.round(efek.x * 100)}%, atas {Math.round(efek.y * 100)}%. Tombol W A S D mengubahnya, ketuk dua kali untuk kembali ke tengah."
            onpointerdown={padDown} onpointermove={(e) => geserPad && padKe(e)} onpointerup={() => (geserPad = false)} onpointercancel={() => (geserPad = false)} ondblclick={() => aturEfek(0, 0)}>
            <i style="left:{50 + efek.x * 36}%;top:{50 - efek.y * 36}%"></i>
          </button>
          <span class="label">Efek</span>
        </div>
        <!-- tenaga -->
        <div class="absolute right-2.5 bottom-3 flex h-[44%] max-h-80 flex-col items-center gap-1 sm:right-4 sm:h-[56%]" style={full ? 'bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          <div bind:this={tuas} class="tuas" class:mati={!bisaPukul} role="slider" tabindex="0" aria-label="Tenaga: tarik ke bawah lalu lepas untuk memukul" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(tenaga * 100)}
            onpointerdown={tuasDown} onpointermove={(e) => tarik && tuasKe(e)} onpointerup={tuasUp} onpointercancel={tuasBatal}>
            <span class="isi" style="height:{tenaga * 100}%"></span>
            <span class="gagang" style="top:calc(14px + {tenaga} * (100% - 28px))"></span>
            {#if !tenaga}<span class="petunjuk">Tarik<svg viewBox="0 0 12 20" class="mx-auto mt-1 h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v15M1.500 12.500 6 17l4.500-4.500" /></svg></span>{/if}
          </div>
          <span class="label tabular-nums">{tenaga ? Math.round(tenaga * 100) + '%' : 'Tenaga'}</span>
        </div>
      {/if}
      {#if !ikut && v.phase !== 'over'}<span class="chip absolute bottom-16 left-1/2 -translate-x-1/2">Kamu menonton</span>{/if}

      <!-- akhir ronde dan permainan -->
      {#if v.phase === 'ronde' || v.phase === 'over'}
        <div class="absolute inset-0 flex overflow-y-auto bg-black/45 p-3">
          <div class="lembar pop">
            <h2 class="font-display text-2xl font-bold text-[#ffd23d]">{v.pihak[v.juara].ids.includes(me) ? (v.phase === 'over' ? 'Kamu menang!' : 'Ronde ini milikmu!') : `${v.pihak[v.juara].ids.map(nama).join(' & ')} menang${v.phase === 'over' ? '!' : ` ronde ${v.ronde}`}`}</h2>
            {#if v.pesan}<p class="text-sm text-white/85">{v.pesan.teks}</p>{/if}
            <ol class="flex w-full flex-col gap-1.5">
              {#each klasemen as p (p.k)}
                <li class="flex items-center gap-2 rounded-xl px-3 py-1.5 text-left {p.k === v.juara ? 'bg-[#ffd23d]/20 ring-2 ring-[#ffd23d]' : 'bg-white/8'}">
                  <span class="text-xl">{p.ids.slice(0, 2).map(avatarOf).join('')}</span><span class="min-w-0 flex-1 truncate font-bold">{p.ids.map(nama).join(' & ')}</span>
                  <span class="text-xs text-white/70 tabular-nums">{p.poin} {v.mode === 15 ? 'poin' : 'bola'}</span>{#if v.target > 1}<b class="tabular-nums">{p.menang} ronde</b>{/if}
                </li>
              {/each}
            </ol>
            {#if v.phase === 'ronde'}<p class="text-sm text-white/80">Ronde berikutnya dalam {detik} detik</p>
            {:else}<Lagi />{#if full}<button type="button" class="tool" onclick={toggleFs}>Keluar layar penuh</button>{/if}{/if}
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline">Geser meja untuk membidik, tarik tuas tenaga ke bawah lalu lepas. Cubit untuk mendekat.</span>
    <span class="pointer-coarse:hidden"><b>Seret meja</b> membidik · <b>← →</b> halus (<b>Shift</b> lebih halus) · tahan <b>Spasi</b> lalu lepas untuk memukul, atau tarik tuas tenaga · <b>W A S D</b> efek · <b>C</b> kamera · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.biliar.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { touch-action: manipulation; background: #0d1512; -webkit-touch-callout: none; container-type: inline-size; }
  .stage canvas { touch-action: none; outline: none; cursor: grab; }
  .stage canvas:active { cursor: grabbing; }
  .chip { display: inline-flex; white-space: nowrap; align-items: center; gap: 0.4rem; border-radius: 0.7rem; background: rgb(12 18 16 / 0.82); padding: 0.22rem 0.65rem; font-size: 0.78rem; font-weight: 700; }
  .chip.suruh { max-width: 100%; justify-content: center; text-align: center; white-space: normal; line-height: 1.25; }
  .tool { min-height: 2.1rem; border-radius: 0.7rem; background: rgb(12 18 16 / 0.82); padding: 0.25rem 0.7rem; font-size: 0.75rem; font-weight: 700; }
  .tool:hover, .halus:hover { background: #1b4636; }
  .pihak { display: flex; min-width: 0; max-width: 49%; flex-direction: column; gap: 0.2rem; border-radius: 0.9rem; border: 2px solid transparent; background: rgb(12 18 16 / 0.82); padding: 0.35rem 0.6rem; transition: border-color 0.2s; }
  .pihak.kanan { align-items: flex-end; }
  .pihak.kecil { max-width: none; flex-direction: row; align-items: center; gap: 0.4rem; padding: 0.25rem 0.55rem; }
  .pihak.aktif { border-color: #ffd23d; }
  .pesan { border-radius: 0.8rem; background: rgb(18 84 58 / 0.94); padding: 0.4rem 0.9rem; font-size: 0.88rem; font-weight: 700; animation: pesan 4.2s forwards; }
  .pesan.buruk { background: rgb(150 38 30 / 0.95); }
  .halus { display: grid; width: 3.2rem; height: 2.6rem; place-items: center; border-radius: 0.8rem; background: rgb(12 18 16 / 0.82); touch-action: none; }
  .label { border-radius: 0.5rem; background: rgb(12 18 16 / 0.7); padding: 0 0.4rem; font-size: 0.68rem; font-weight: 700; }
  .pad { position: relative; width: 4.4rem; height: 4.4rem; border-radius: 50%; background: radial-gradient(circle at 35% 28%, #fff, #efe8d6 45%, #b9ae97); box-shadow: 0 4px 14px rgb(0 0 0 / 0.5), inset 0 0 0 2px rgb(0 0 0 / 0.15); touch-action: none; cursor: crosshair; }
  .pad::before, .pad::after { content: ''; position: absolute; background: rgb(30 30 30 / 0.2); }
  .pad::before { left: 50%; top: 14%; width: 1px; height: 72%; }
  .pad::after { top: 50%; left: 14%; height: 1px; width: 72%; }
  .pad i { position: absolute; z-index: 1; width: 1rem; height: 1rem; transform: translate(-50%, -50%); border-radius: 50%; border: 2px solid #fff; background: #d6241f; box-shadow: 0 1px 3px rgb(0 0 0 / 0.5); pointer-events: none; }
  .tuas { position: relative; width: 3.2rem; flex: 1; overflow: hidden; border-radius: 1.1rem; border: 2px solid rgb(255 255 255 / 0.28); background: rgb(12 18 16 / 0.78); touch-action: none; cursor: ns-resize; }
  .tuas.mati { opacity: 0.5; }
  .tuas .isi { position: absolute; inset: 0 0 auto; background: linear-gradient(#3fd07c, #ffd23d 55%, #ff5a3d); background-size: 100% 20rem; }
  .tuas .gagang { position: absolute; left: 0.25rem; right: 0.25rem; height: 1.15rem; transform: translateY(-50%); border-radius: 0.5rem; background: #fff6df; box-shadow: 0 2px 6px rgb(0 0 0 / 0.5); }
  .tuas .petunjuk { position: absolute; inset: auto 0 18%; text-align: center; font-size: 0.72rem; font-weight: 700; color: rgb(255 255 255 / 0.85); pointer-events: none; }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 27rem; flex-direction: column; align-items: center; gap: 0.75rem; border-radius: 1.4rem; border: 2px solid rgb(255 210 61 / 0.55); background: #13291f; padding: 1.1rem; text-align: center; }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes pesan { 0% { transform: translateY(-0.6rem); opacity: 0; } 6%, 82% { transform: none; opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop { animation: none; } .pesan { animation: none; } }
</style>
