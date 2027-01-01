<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { modal } from '../lib/modal.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { wsfx, deru, preloadBowling } from './bowlingSound.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let no = $derived(v.players.findIndex((p) => p.id === me))
  let ikut = $derived(v.players[no])
  let giliranku = $derived(ikut?.status === 'bidik')
  const nama = (p) => (p.id === me ? 'Kamu' : p.name)

  let stageEl = $state(), canvasEl = $state(), sisipEl = $state(), engine = null, mod = $state.raw(null)
  let siap3d = $state(false), galat = $state('')
  let full = $derived(layar.penuh)

  // ---------- pilihan pemain: bola terlihat oleh semua orang, arena hanya di layar sendiri ----------
  const KUNCI = 'kubiku:bowling'
  const baca = () => { try { return JSON.parse(localStorage.getItem(KUNCI)) || {} } catch { return {} } }
  let simpanan = $state(baca())
  const simpan = (x) => { simpanan = { ...simpanan, ...x }; try { localStorage.setItem(KUNCI, JSON.stringify(simpanan)) } catch {} }
  let desain = $derived(ikut?.desain ?? mod?.desainBawaan(me, v.bibit))
  let arenaHost = $derived(mod?.arenaJadi(v.arena, v.bibit))
  let arena = $derived(mod && (mod.ARENA[simpanan.arena] ? simpanan.arena : arenaHost))
  const BERAT = [['Ringan', 'paling kencang, mudah terpental pin'], ['Sedang', 'seimbang'], ['Berat', 'paling kuat mendorong pin, lebih pelan']]
  let panel = $state(null) // null | 'bola' | 'arena'
  function pilihBola(d, b = ikut.berat) { simpan({ desain: d, berat: b }); act({ a: 'bola', desain: d, berat: b }) }

  // ---------- mesin ----------
  onMount(() => {
    preloadBowling()
    let gone = false, ro
    ;(async () => {
      try {
        const [m, b, a] = await Promise.all([import('./bowlingEngine.js'), import('./bowlingBola.js'), import('./bowlingArena.js')])
        if (gone) return
        const M = { BOLA: b.BOLA, DESAIN: b.DESAIN, ikonBola: b.ikonBola, desainBawaan: b.desainBawaan, ARENA: a.ARENA, DAFTAR: a.DAFTAR, arenaJadi: a.arenaJadi, gambarMini: a.gambarMini }
        const d = b.BOLA[simpanan.desain] ? simpanan.desain : null, w = [0, 1, 2].includes(simpanan.berat) ? simpanan.berat : 1
        if (ikut && d && (ikut.desain !== d || ikut.berat !== w)) act({ a: 'bola', desain: d, berat: w })
        engine = new m.BowlingEngine(canvasEl, { sfx: wsfx, deru, bidik: kirimBidik, ikon: avatarOf, bawaan: (id) => b.desainBawaan(id, v.bibit) })
        await engine.init(v, me, M.ARENA[simpanan.arena] ? simpanan.arena : M.arenaJadi(v.arena, v.bibit))
        if (gone) return engine?.dispose()
        mod = M
        if (import.meta.env.DEV || navigator.webdriver) window.__bow = engine // untuk skrip uji
        siap3d = true
        antre.splice(0).forEach((f) => f())
        ro = new ResizeObserver(() => { engine?.resize(); ukurSisip() })
        ro.observe(stageEl)
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null }
  })
  const antre = [], nanti = (f) => (siap3d ? f() : antre.push(f))
  const lepasEv = onEv((e) => {
    if (e.k === 'lempar') { const t = performance.now(); nanti(() => engine.lempar({ ...e, lewat: (e.lewat ?? 0) + performance.now() - t })) }
    else if (e.k === 'bidik' && e.id !== me) engine?.bidikan(e)
  })
  onDestroy(() => { lepasEv(); clearTimeout(tBidik); clearTimeout(tFokus); clearTimeout(tHasil); cancelAnimationFrame(raf); if (layar.penuh) layarPenuh(false) })
  $effect(() => { const x = v, m = me; if (siap3d) untrack(() => engine.set(x, m)) })
  $effect(() => { if (siap3d && arena) { const a = arena; untrack(() => engine.setArena(a)) } })

  // ---------- jalur yang dilihat: jalur sendiri dulu, lalu yang masih bermain ----------
  let fokus = $state(0), manual = $state(null), denyut = $state(0), tFokus = 0
  let usaiKu = 0
  $effect(() => {
    const ps = v.players; denyut
    untrack(() => {
      const aktif = (p) => p.status === 'bidik' || p.status === 'gulir'
      if (ikut && aktif(ikut)) { usaiKu = 0; manual = null; fokus = no; return }
      if (ikut && !usaiKu && siap3d) { usaiKu = performance.now(); clearTimeout(tFokus); tFokus = setTimeout(() => denyut++, 1750) }
      if (ikut && performance.now() - usaiKu < 1700) return
      if (manual !== null && ps[manual]) { fokus = manual; return }
      const t = v.turn ? ps.findIndex((p) => p.id === v.turn) : ps[fokus]?.status === 'gulir' ? fokus : ps.findIndex((p) => p.status === 'gulir')
      const k = t >= 0 ? t : aktif(ps[fokus]) ? fokus : ps.findIndex(aktif)
      if (k >= 0) fokus = k
    })
  })
  $effect(() => { const f = fokus; if (siap3d) untrack(() => engine.setFokus(f)) })
  let dilihat = $derived(v.players[fokus] ?? v.players[0])
  // sisipan dekat pin
  let pakaiSisip = $derived(siap3d && dilihat?.status === 'bidik' && v.phase === 'main')
  function ukurSisip() { if (!engine) return; if (!sisipEl) { engine.sisip = null; return } const a = stageEl.getBoundingClientRect(), b = sisipEl.getBoundingClientRect(), t = canvasEl.getBoundingClientRect(); engine.sisip = { x: b.left - t.left, y: b.top - t.top, w: b.width, h: b.height, a: a.width } }
  $effect(() => { sisipEl; full; v; if (siap3d) { ukurSisip(); requestAnimationFrame(ukurSisip) } })

  // ---------- kirim ----------
  let tBidik = 0, terkirim = $state(-1), putar = $state(0)
  let bisa = $derived(giliranku && terkirim !== ikut.no && siap3d)
  function kirimBidik() {
    putar = engine?.aku?.aim.spin ?? 0
    if (tBidik || net.st.players.filter((p) => p.on && !p.bot).length < 2) return
    tBidik = setTimeout(() => { tBidik = 0; if (engine && giliranku) { const a = engine.aku.aim; act({ a: 'bidik', x: a.x, ang: a.ang, spin: a.spin }) } }, 100)
  }
  function lempar(p, belok) {
    if (!bisa || !engine || engine.fokus !== no) return
    const a = engine.aku.aim
    terkirim = ikut.no
    act({ a: 'lempar', x: a.x, ang: a.ang + belok, pow: p, spin: a.spin, no: ikut.no })
    engine.mulaiLontar(); navigator.vibrate?.(18)
    setTimeout(() => { if (terkirim === ikut?.no && ikut.status === 'bidik') terkirim = -1 }, 1500) // ditolak atau sambungan putus: boleh lagi
  }
  // tahan: tenaga naik lalu turun; lepas di bagian hijau = lurus persis bidikan
  const HIJAU = [0.66, 0.84]
  let tahan = $state(false), tenaga = $state(0), raf = 0
  function mulai() {
    if (!bisa || tahan || engine.fokus !== no) return
    tahan = true; const t0 = performance.now()
    const f = () => { if (!tahan) return; if (!bisa) return batal(); const u = ((performance.now() - t0) / 1150) % 2; tenaga = u < 1 ? u : 2 - u; engine?.setTenaga(tenaga); raf = requestAnimationFrame(f) }
    f()
  }
  function batal() { tahan = false; tenaga = 0; engine?.setTenaga(0) }
  function lepas() {
    if (!tahan) return
    const p = tenaga, d = p < HIJAU[0] ? HIJAU[0] - p : p > HIJAU[1] ? p - HIJAU[1] : 0
    batal()
    if (p < 0.06) return // sekadar tersentuh
    lempar(p, (Math.random() < 0.5 ? -1 : 1) * d * 0.026)
  }

  // ---------- kendali ----------
  let jari = null
  function down(e) { if (jari !== null || (e.pointerType === 'mouse' && e.button)) return; if (engine?.down(e.clientX, e.clientY, e.pointerType !== 'mouse')) { jari = e.pointerId; canvasEl.setPointerCapture?.(jari) } }
  function move(e) { if (e.pointerId === jari) engine?.move(e.clientX, e.clientY) }
  function up(e) { if (e.pointerId !== jari) return; jari = null; const r = engine?.up(e.clientX, e.clientY); if (r) lempar(r.pow, r.belok) }
  const aturPutar = (s) => { putar = Math.abs(s) < 0.06 ? 0 : s; engine?.setSpin(putar) }
  let relEl = $state(), gesek = false
  const relKe = (e) => { const b = relEl.getBoundingClientRect(); aturPutar(Math.min(1, Math.max(-1, ((e.clientX - b.left - 16) / (b.width - 32)) * 2 - 1))) }
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return
    const k = e.key.toLowerCase(), h = e.shiftKey ? 0.25 : 1
    if (k === ' ') { if (g === 'BUTTON' && !giliranku) return; if (!e.repeat) mulai() }
    else if (k === 'escape' && tahan) batal()
    else if (k === 'arrowleft' || k === 'arrowright') engine?.putarArah((k === 'arrowleft' ? -1 : 1) * 0.0016 * h)
    else if (k === 'a' || k === 'd') engine?.aku && engine.geser(engine.aku.aim.x + (k === 'a' ? -1 : 1) * 0.02 * h)
    else if (k === 'q' || k === 'e') aturPutar(putar + (k === 'q' ? -0.1 : 0.1))
    else if (k === 'b' && ikut) panel = 'bola'
    else if (k === 'r') panel = 'arena'
    else if (k === 'f') layarPenuh()
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { if (e.key === ' ' && tahan) { e.preventDefault(); lepas() } }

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

  // ---------- hasil lemparan ----------
  const KATA = { strike: 'STRIKE!', double: 'DOUBLE!', turkey: 'TURKEY!', beruntun: 'STRIKE BERUNTUN!', spare: 'SPARE!', bersih: 'BERSIH!', split: 'Split!', selokan: 'Masuk selokan', meleset: 'Meleset', lewat: 'Waktu habis' }
  const HEBAT = ['strike', 'double', 'turkey', 'beruntun', 'spare', 'bersih']
  let hasil = $state(null), tHasil = 0
  const dulu = new Map(untrack(() => v.players.map((p) => [p.id, p.akhir?.no ?? -1])))
  $effect(() => {
    for (const p of v.players) {
      const a = p.akhir, l = dulu.get(p.id) ?? -1
      if (!a || a.no === l) continue
      dulu.set(p.id, a.no)
      const saya = p.id === me, besar = HEBAT.includes(a.apa)
      untrack(() => {
        if (p !== dilihat && !besar) return
        if (!saya && hasil?.saya && performance.now() - hasil.t < 1200) return
        hasil = { k: `${p.id}:${a.no}`, t: performance.now(), saya, besar, siapa: saya ? '' : p.name, teks: KATA[a.apa] ?? `${a.n} pin`, tambah: a.apa === 'bersih' ? `+${v.bonus} bonus` : a.apa === 'split' ? `${a.n} pin jatuh, sisanya terpisah` : '' }
        clearTimeout(tHasil); tHasil = setTimeout(() => (hasil = null), besar ? 2300 : 1500)
        if (besar && (saya || p === dilihat)) sfx('tepuk')
      })
    }
  })

  // ---------- papan skor ----------
  /** tanda tiap lemparan satu babak: X = strike, / = spare, - = nol */
  function tanda(f, akhir, i) {
    if (v.jenis === 'spare') return f.length ? [f[0] === v.soal[i] ? '★' : f[0] || '-'] : []
    const r = []; let sisa = 10
    for (const x of f) { r.push(x === sisa ? (sisa === 10 && (akhir || !r.length) ? 'X' : '/') : x || '-'); sisa = x === sisa ? 10 : sisa === 10 ? 10 - x : 10 }
    return r
  }
  let babak = $derived(Array.from({ length: v.n }, (_, i) => i))
  let klasemen = $derived([...v.players].sort((a, b) => b.total - a.total))
  let juara = $derived(v.players.filter((p) => v.winners.includes(p.id)))
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={batal} />

{#snippet lembar(p, kecil = false)}
  <div class="skor" class:kecil role="img" aria-label="Skor {nama(p)}: {p.total}">
    {#each babak as i (i)}
      {@const f = p.frames[i] ?? []}{@const t = tanda(f, i === v.n - 1, i)}{@const s = v.jenis === 'spare' ? (f.length ? f[0] : null) : p.skor[i]}
      <div class="kotak" class:kini={i === v.babak - 1 && v.phase === 'main'} class:lebar={i === v.n - 1 && v.jenis !== 'spare'}>
        <span class="tanda">{#each Array(v.jenis === 'spare' ? 1 : i === v.n - 1 ? 3 : 2) as _, k (k)}{@const x = v.jenis !== 'spare' && i < v.n - 1 && t[0] === 'X' ? (k ? 'X' : '') : t[k] ?? ''}<i class:hebat={x === 'X' || x === '/' || x === '★'}>{x}</i>{/each}</span>
        {#if v.jenis !== 'spare'}<b>{s ?? ''}</b>{/if}
      </div>
    {/each}
    <div class="total">{p.total}</div>
  </div>
{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => { jari = null; if (engine) { engine.seret = null; engine.pegangBola = false } }}
      aria-label="Jalur bowling. Geser bola ke kiri atau kanan untuk mengatur letaknya, geser papan untuk membidik, lalu tahan spasi dan lepas untuk melempar."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#141024] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyusun pin…'}</p></div>
    {:else}
      <div class="atas" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="flex min-w-0 items-start justify-between gap-2">
          <div class="papan">
            <div class="flex items-center gap-1.5 text-xs sm:text-sm"><span class="text-base leading-none">{avatarOf(dilihat.id)}</span><b class="truncate">{nama(dilihat)}</b><span class="ml-auto whitespace-nowrap text-[11px] font-semibold text-white/75">{v.jenis === 'spare' ? 'Soal' : 'Babak'} {v.babak}/{v.n}</span></div>
            {@render lembar(dilihat)}
          </div>
          <div class="alat">
            {#if ikut}<button type="button" class="tool" onclick={() => (panel = 'bola')} title="Pilih bola (B)" aria-label="Pilih bola"><img src={mod.ikonBola(desain)} alt="" class="size-6" draggable="false" /><span class="max-sm:hidden">Bola</span></button>{/if}
            <button type="button" class="tool" onclick={() => (panel = 'arena')} title="Pilih arena (R)" aria-label="Pilih arena"><svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="m3.500 17 5-6 4 4.500 3-3 5 5" /><circle cx="16" cy="8.500" r="1.400" fill="currentColor" /></svg><span class="max-sm:hidden">Arena</span></button>
            <TombolLayar />
          </div>
        </div>
        {#if v.players.length > 1}
          <div class="pemain" aria-label="Pemain">
            {#each v.players as p, i (p.id)}
              <button type="button" class="orang" class:fokus={i === fokus} disabled={giliranku} onclick={() => (manual = i)} title={giliranku ? p.name : `Lihat jalur ${p.name}`}>
                <span class="leading-none">{avatarOf(p.id)}</span><span class="max-w-16 truncate">{nama(p)}</span><b>{p.total}</b>
                {#if p.status === 'gulir'}<i class="titik gulir" title="sedang melempar"></i>{:else if p.status === 'bidik'}<i class="titik" title="membidik"></i>{:else if p.usai}<svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="#7dffb5" stroke-width="2.4" stroke-linecap="round" aria-label="selesai"><path d="m2 6.500 2.800 2.800L10 3.500" /></svg>{/if}
              </button>
            {/each}
          </div>
        {/if}
        {#if pakaiSisip}<div bind:this={sisipEl} class="sisip" aria-hidden="true"></div>{/if}
      </div>


      {#if hasil && v.phase === 'main'}
        {#key hasil.k}
          <div class="hasil" class:besar={hasil.besar && hasil.saya} role="status">{#if hasil.siapa}<span>{hasil.siapa}</span>{/if}<b>{hasil.teks}</b>{#if hasil.tambah}<small>{hasil.tambah}</small>{/if}</div>
        {/key}
      {/if}

      {#if v.phase === 'main'}
        <div class="bawah" style={full ? 'padding-bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          {#if giliranku}
            <div class="kendali" class:redup={!bisa}>
              <div class="flex flex-col items-center gap-1">
                <div bind:this={relEl} class="rel" role="slider" tabindex="0" aria-label="Lengkung bola" aria-valuemin="-100" aria-valuemax="100" aria-valuenow={Math.round(putar * 100)}
                  onpointerdown={(e) => { gesek = true; relEl.setPointerCapture(e.pointerId); relKe(e) }} onpointermove={(e) => gesek && relKe(e)} onpointerup={() => (gesek = false)} onpointercancel={() => (gesek = false)} ondblclick={() => aturPutar(0)}>
                  <svg viewBox="0 0 120 30" class="pointer-events-none absolute inset-0 size-full opacity-60" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 22C18 14 14 10 9 8m0 0 1.500 5M9 8l5-1M102 22c0-8 4-12 9-14m0 0-1.500 5M111 8l-5-1M60 9v12" /></svg>
                  <i style="left:calc(16px + {(putar + 1) / 2} * (100% - 32px))"></i>
                </div>
                <span class="label">Lengkung{putar ? ` ${putar < 0 ? 'kiri' : 'kanan'} ${Math.round(Math.abs(putar) * 100)}%` : ''}</span>
              </div>
              <button type="button" class="lempar" class:tahan disabled={!bisa} style="--p:{tenaga}" onpointerdown={(e) => { if (e.pointerType === 'mouse' && e.button) return; e.currentTarget.setPointerCapture(e.pointerId); mulai() }} onpointerup={lepas} onpointercancel={batal} oncontextmenu={(e) => e.preventDefault()}>
                <span class="ukur"><i class="hijau" style="left:{HIJAU[0] * 100}%;width:{(HIJAU[1] - HIJAU[0]) * 100}%"></i><i class="jarum"></i></span>
                <b>{tahan ? 'Lepas di hijau!' : 'Tahan, lalu lepas'}</b>
              </button>
            </div>
            <div class="flex w-full max-w-64 items-center gap-2" role="timer" aria-label="Sisa waktu {detik} detik">
              <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-black/50"><span class="block h-full rounded-full {detik <= 8 ? 'bg-[#ff6b5e]' : 'bg-[#ffd23d]'}" style="width:{frak * 100}%"></span></span>
              <b class="rounded-md bg-black/60 px-1.5 text-sm tabular-nums {detik <= 8 ? 'text-[#ff9a8a]' : ''}">{detik}</b>
            </div>
          {:else if dilihat.status === 'bidik'}<p class="chip">{avatarOf(dilihat.id)} {nama(dilihat)} sedang membidik{dilihat.on ? '' : ' (terputus)'}</p>
          {:else if ikut?.usai && v.serentak && v.players.some((p) => !p.usai)}<p class="chip">Babakmu selesai, menunggu pemain lain</p>
          {:else if !ikut}<p class="chip">Kamu menonton</p>{/if}
        </div>
      {/if}

      <!-- pemilih bola dan arena -->
      {#if panel}
        <div class="absolute inset-0 z-10 flex bg-black/60 p-2 sm:p-4" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) panel = null }}>
          <div class="pilihan" role="dialog" aria-modal="true" aria-label={panel === 'bola' ? 'Pilih bola' : 'Pilih arena'} use:modal={() => (panel = null)}>
            <div class="flex items-center gap-2">
              {#if ikut}<button type="button" class="tab" class:aktif={panel === 'bola'} onclick={() => (panel = 'bola')}>Bola</button>{/if}
              <button type="button" class="tab" class:aktif={panel === 'arena'} onclick={() => (panel = 'arena')}>Arena</button>
              <button type="button" class="tool ml-auto" onclick={() => (panel = null)}>Selesai</button>
            </div>
            {#if panel === 'bola' && ikut}
              <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Berat bola">
                {#each BERAT as [n], i (i)}<button type="button" class="tab kecil" class:aktif={ikut.berat === i} aria-pressed={ikut.berat === i} disabled={ikut.status === 'gulir'} onclick={() => pilihBola(desain, i)}>{n}</button>{/each}
                <span class="text-xs text-white/75">{BERAT[ikut.berat][1]}</span>
              </div>
              <div class="petak bola">
                {#each mod.DESAIN as d (d)}<button type="button" class="isi" class:aktif={desain === d} aria-pressed={desain === d} disabled={ikut.status === 'gulir'} onclick={() => pilihBola(d)}><img src={mod.ikonBola(d)} alt="" draggable="false" /><span>{mod.BOLA[d][0]}</span></button>{/each}
              </div>
            {:else}
              <p class="text-xs text-white/75">Hanya mengubah layarmu. Pemain lain boleh memakai arena yang berbeda.</p>
              <div class="petak arena">
                <button type="button" class="isi" class:aktif={!mod.ARENA[simpanan.arena]} aria-pressed={!mod.ARENA[simpanan.arena]} onclick={() => simpan({ arena: null })}><img src={mod.gambarMini(arenaHost)} alt="" class="opacity-60" draggable="false" /><span>Ikuti host ({mod.ARENA[arenaHost].nama})</span></button>
                {#each mod.DAFTAR as a (a)}<button type="button" class="isi" class:aktif={simpanan.arena === a} aria-pressed={simpanan.arena === a} onclick={() => simpan({ arena: a })}><img src={mod.gambarMini(a)} alt="" draggable="false" /><span>{mod.ARENA[a].nama}</span></button>{/each}
              </div>
            {/if}
          </div>
        </div>
      {/if}

      {#if v.phase === 'over' && !panel}
        <div class="absolute inset-0 flex overflow-y-auto bg-black/50 p-3">
          <div class="akhir pop">
            <h2 class="font-display text-2xl font-bold text-[#ffd23d]">{v.players.length === 1 ? `Skormu ${v.players[0].total}` : juara.some((p) => p.id === me) ? (juara.length > 1 ? 'Seri di puncak!' : 'Kamu menang!') : `${juara.map((p) => p.name).join(' & ')} menang!`}</h2>
            <ol class="flex w-full flex-col gap-2">
              {#each klasemen as p (p.id)}
                <li class="rounded-xl px-2.5 py-2 text-left {v.winners.includes(p.id) ? 'bg-[#ffd23d]/15 ring-2 ring-[#ffd23d]' : 'bg-white/8'}">
                  <div class="mb-1 flex items-center gap-2"><span class="text-lg leading-none">{avatarOf(p.id)}</span><b class="min-w-0 flex-1 truncate">{nama(p)}</b><span class="text-xs text-white/75">{v.jenis === 'spare' ? `${p.spare} bersih` : `${p.strike} strike, ${p.spare} spare`}</span></div>
                  {@render lembar(p, true)}
                </li>
              {/each}
            </ol>
            <Lagi />{#if full}<button type="button" class="tool" onclick={() => layarPenuh()}>Keluar layar penuh</button>{/if}
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline"><b>Geser bola</b> ke samping untuk letaknya, <b>geser papan</b> untuk arahnya. Lempar dengan menggesek bola ke depan, atau tahan tombolnya lalu lepas di bagian hijau.</span>
    <span class="pointer-coarse:hidden"><b>A D</b> letak · <b>← →</b> arah (<b>Shift</b> lebih halus) · <b>Q E</b> lengkung · tahan <b>Spasi</b> lalu lepas di bagian hijau · <b>B</b> bola · <b>R</b> arena · <b>F</b> layar penuh. Tetikus juga bisa: geser bola atau papan.</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.bowling.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { touch-action: manipulation; background: #141024; -webkit-touch-callout: none; container-type: size; }
  .stage canvas { touch-action: none; outline: none; cursor: grab; }
  .stage canvas:active { cursor: grabbing; }
  .atas { position: absolute; inset: 0 0 auto; display: flex; flex-direction: column; gap: 0.4rem; padding: 0.5rem; pointer-events: none; }
  .papan { min-width: 0; flex: 0 1 31rem; display: flex; flex-direction: column; gap: 0.3rem; border-radius: 0.9rem; background: rgb(16 13 30 / 0.84); padding: 0.4rem 0.5rem; }
  .alat { display: flex; flex: none; gap: 0.35rem; }
  .tool { display: inline-flex; min-height: 2.1rem; min-width: 2.1rem; align-items: center; justify-content: center; gap: 0.35rem; border-radius: 0.75rem; background: rgb(20 17 36 / 0.84); padding: 0.2rem 0.55rem; font-size: 0.75rem; font-weight: 700; pointer-events: auto; }
  .tool:hover { background: #3a2f78; }
  .skor { display: flex; gap: 2px; }
  .kotak { display: flex; min-width: 0; flex: 1 1 0; flex-direction: column; align-items: center; border-radius: 0.35rem; background: rgb(255 255 255 / 0.1); padding: 1px 1px 0; }
  .kotak.lebar { flex-grow: 1.45; }
  .kotak.kini { background: rgb(255 210 61 / 0.24); box-shadow: inset 0 0 0 1.5px #ffd23d; }
  .tanda { display: flex; width: 100%; justify-content: space-evenly; font-size: 0.72rem; line-height: 1.05rem; font-weight: 700; }
  .tanda i { min-width: 0.55rem; text-align: center; font-style: normal; color: rgb(255 255 255 / 0.9); }
  .tanda i.hebat { color: #ffd23d; }
  .kotak b { min-height: 1.1rem; font-size: 0.78rem; line-height: 1.1rem; font-variant-numeric: tabular-nums; }
  .total { display: grid; min-width: 2.3rem; place-items: center; border-radius: 0.35rem; background: #ffd23d; color: #1a1430; font-size: 1rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .pemain { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .orang { display: inline-flex; align-items: center; gap: 0.3rem; border-radius: 0.7rem; border: 2px solid transparent; background: rgb(16 13 30 / 0.8); padding: 0.15rem 0.5rem; font-size: 0.74rem; font-weight: 600; pointer-events: auto; }
  .orang b { color: #ffd23d; font-variant-numeric: tabular-nums; }
  .orang.fokus { border-color: #ffd23d; }
  .titik { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: #ffd23d; }
  .titik.gulir { background: #4db8ff; animation: kedip 0.7s infinite alternate; }
  .sisip { flex: none; align-self: flex-end; margin-right: 0.1rem; width: min(13.5rem, 40%); aspect-ratio: 1.55; border-radius: 0.5rem; box-shadow: 0 0 0 3px rgb(255 255 255 / 0.85), 0 6px 18px rgb(0 0 0 / 0.5); pointer-events: none; }
  @container (min-width: 40rem) { .sisip { position: absolute; right: 0.6rem; top: 3.4rem; width: min(17rem, 27%); } }
  @container (max-height: 26rem) { .sisip { position: absolute; right: 0.6rem; top: 3rem; width: min(11rem, 24%); } }
  .bawah { position: absolute; inset: auto 0 0; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 0 0.6rem 0.7rem; pointer-events: none; }
  .kendali { display: flex; width: 100%; max-width: 34rem; align-items: flex-end; justify-content: center; gap: 0.7rem; pointer-events: none; transition: opacity 0.2s; }
  @container (min-aspect-ratio: 1) { .kendali { max-width: 62rem; justify-content: space-between; } } /* mendatar: bagian tengah dikosongkan untuk bolanya */
  .kendali > * { pointer-events: auto; }
  .kendali.redup { opacity: 0.45; }
  .rel { position: relative; width: clamp(7.4rem, 32cqw, 11rem); height: 2.9rem; border-radius: 1.1rem; border: 2px solid rgb(255 255 255 / 0.28); background: rgb(16 13 30 / 0.82); touch-action: none; cursor: ew-resize; }
  .rel i { position: absolute; top: 50%; width: 1.7rem; height: 2.1rem; transform: translate(-50%, -50%); border-radius: 0.65rem; background: #fff6df; box-shadow: 0 2px 6px rgb(0 0 0 / 0.5); pointer-events: none; }
  .label { border-radius: 0.5rem; background: rgb(16 13 30 / 0.75); padding: 0 0.45rem; font-size: 0.68rem; font-weight: 700; white-space: nowrap; }
  .lempar { position: relative; flex: 1 1 0; max-width: 18rem; height: 4.1rem; display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 0.35rem; border-radius: 1.2rem; background: #e0263c; box-shadow: 0 4px 0 #8d1222; padding: 0 0.9rem; font-size: 0.95rem; touch-action: none; -webkit-user-select: none; }
  .lempar:hover { filter: brightness(1.08); }
  .lempar.tahan { transform: translateY(3px); box-shadow: 0 1px 0 #8d1222; }
  .ukur { position: relative; display: block; height: 0.95rem; overflow: hidden; border-radius: 0.5rem; background: linear-gradient(90deg, #3a1020, #5a1830); box-shadow: inset 0 0 0 1.5px rgb(0 0 0 / 0.35); }
  .ukur .hijau { position: absolute; top: 0; bottom: 0; background: #3fe07c; }
  .ukur .jarum { position: absolute; top: 0; bottom: 0; left: calc(var(--p) * 100% - 3px); width: 6px; border-radius: 3px; background: #fff; box-shadow: 0 0 0 2px rgb(0 0 0 / 0.55); }
  .chip { border-radius: 0.7rem; background: rgb(16 13 30 / 0.84); padding: 0.3rem 0.75rem; font-size: 0.82rem; font-weight: 700; }
  .hasil { position: absolute; left: 50%; top: 31%; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -50%); text-align: center; white-space: nowrap; pointer-events: none; animation: muncul 1.5s forwards; }
  .hasil span, .hasil small { border-radius: 0.5rem; background: rgb(16 13 30 / 0.8); padding: 0.05rem 0.6rem; font-size: 0.85rem; font-weight: 700; }
  .hasil b { font-family: var(--font-display, inherit); font-size: clamp(1.5rem, 6cqw, 2.4rem); font-weight: 800; line-height: 1.25; text-shadow: 0 3px 0 rgb(0 0 0 / 0.55), 0 0 14px rgb(0 0 0 / 0.5); }
  .hasil.besar { animation-duration: 2.3s; }
  .hasil.besar b { font-size: clamp(2.3rem, 11cqw, 5rem); color: #ffd23d; -webkit-text-stroke: 2px #2a1440; paint-order: stroke fill; }
  .pilihan { display: flex; margin: auto; width: 100%; max-width: 44rem; max-height: 100%; flex-direction: column; gap: 0.6rem; border-radius: 1.3rem; border: 2px solid rgb(255 255 255 / 0.2); background: #1b1533; padding: 0.8rem; }
  .tab { min-height: 2.2rem; border-radius: 0.75rem; background: rgb(255 255 255 / 0.1); padding: 0.25rem 1rem; font-size: 0.88rem; font-weight: 700; }
  .tab.kecil { min-height: 2rem; padding: 0.2rem 0.75rem; font-size: 0.78rem; }
  .tab.aktif { background: #ffd23d; color: #1a1430; }
  .petak { display: grid; min-height: 0; gap: 0.5rem; overflow-y: auto; overscroll-behavior: contain; padding: 3px; }
  .petak.bola { grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr)); }
  .petak.arena { grid-template-columns: repeat(auto-fill, minmax(8.6rem, 1fr)); }
  .isi { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.07); padding: 0.4rem; font-size: 0.72rem; font-weight: 600; line-height: 1.15; }
  .isi:hover:not(:disabled) { background: rgb(255 255 255 / 0.16); }
  .isi:disabled { opacity: 0.55; }
  .isi.aktif { background: rgb(255 210 61 / 0.18); box-shadow: 0 0 0 2.5px #ffd23d; }
  .petak.bola img { width: 3.5rem; height: 3.5rem; }
  .petak.arena img { width: 100%; aspect-ratio: 1.6; border-radius: 0.6rem; object-fit: cover; }
  .akhir { display: flex; margin: auto; width: 100%; max-width: 33rem; flex-direction: column; align-items: center; gap: 0.75rem; border-radius: 1.4rem; border: 2px solid rgb(255 210 61 / 0.55); background: #1b1533; padding: 1rem; text-align: center; }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes kedip { to { opacity: 0.3; } }
  @keyframes muncul { 0% { transform: translate(-50%, -20%) scale(0.5); opacity: 0; } 12% { transform: translate(-50%, -50%) scale(1.12); opacity: 1; } 20%, 80% { transform: translate(-50%, -50%) scale(1); opacity: 1; } 100% { transform: translate(-50%, -75%) scale(1); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop, .hasil, .titik.gulir { animation: none; } }
</style>
