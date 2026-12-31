<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rank from '../lib/Rank.svelte'
  import { art } from '../lib/party.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { net, act, onEv, nameOf, avatarOf } from '../lib/net.svelte.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let text = $state(''), tolak = $state(false)
  // pesan ditaruh di dalam panggung: toast tidak terlihat saat layar penuh
  const off = onEv((e) => { if (e.k === 'too_real') { sfx('tick'); tolak = true } })

  let parts = $derived(v.question.split('____'))
  function fake(e) {
    e.preventDefault()
    tolak = false
    if (text.trim()) act({ a: 'fake', text })
    text = ''
  }
  const pilih = (i) => { sfx('card'); act({ a: 'pick', i }) }
  const suka = (i) => { sfx('chip'); act({ a: 'like', i }) }

  // Jawaban dibuka kelompok demi kelompok menurut v.order (yang asli terakhir); satu langkah lagi = semua papan kembali.
  // Waktunya dihitung dari sisa waktu server, jadi yang baru masuk langsung melihat posisi yang sama.
  let opened = $state(0)
  let timer
  $effect(() => {
    clearInterval(timer)
    if (v.phase !== 'reveal') { opened = 0; return }
    const t0 = performance.now() - (v.total_ms - v.left_ms), step = v.step_ms, n = v.order.length
    const tick = () => {
      const k = Math.min(n + 1, Math.floor((performance.now() - t0) / step))
      if (k > opened && k <= n && !siap3d) sfx(k === n ? 'win' : 'card')
      if (k !== opened) opened = k
      if (k > n) clearInterval(timer)
    }
    timer = setInterval(tick, 100)
    untrack(tick) // tick membaca `opened`; kalau terlacak, efek mengulang dari left_ms lama dan tidak ada yang terbuka
  })
  let all = $derived(v.phase === 'reveal' && opened >= v.order.length)
  const isOpen = (i) => v.phase === 'over' || (v.phase === 'reveal' && v.order.findIndex((g) => g.includes(i)) < opened)
  let answer = $derived(all || v.phase === 'over' ? v.answer : null)
  let juara = $derived(v.phase === 'over' ? v.players.filter((p) => p.score === Math.max(...v.players.map((q) => q.score))) : [])
  let bolehPilih = $derived(v.phase === 'vote' && v.playing && v.my_pick === null)
  const bolehSuka = (o) => all && v.playing && !o.real && !o.by.includes(me)
  let pesan = $derived(
    v.phase === 'write' ? (v.playing ? '' : 'Kamu menonton ronde ini.')
      : v.phase === 'vote' ? `${!v.playing ? 'Semua sedang menebak.' : v.my_pick === null ? 'Mana jawaban yang asli?' : 'Pilihanmu tercatat.'} (${v.done.length}/${v.players.length})`
        : v.phase === 'reveal' ? (all ? (v.playing ? 'Beri ❤️ untuk bualan paling lucu (+1 poin)' : 'Semua sudah terbuka.') : 'Siapa yang tertipu?') : '')

  // ---------- panggung 3D ----------
  let stageEl = $state(), canvasEl = $state(), engine = null
  let siap3d = $state(false), galat = $state(false)
  let isFs = $state(false), pseudoFs = $state(false), full = $derived(isFs || pseudoFs), rincian = $state(false)
  let kepala = $state(0) // tinggi papan pertanyaan; papan jawaban digantung di bawahnya
  let papan = $state.raw([]), orang = $state.raw({}), rapat = $state(false)
  onMount(() => {
    let gone = false, ro
    ;(async () => {
      try {
        const [m] = await Promise.all([import('./bluffEngine.js'), document.fonts?.load?.('700 40px Fredoka').catch(() => {})])
        if (gone) return
        engine = new m.BluffEngine(canvasEl, { sfx, tata: (t) => { papan = t.papan; orang = t.orang; rapat = t.rapat } })
        await engine.init()
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV) window.__bl = engine // untuk skrip uji
        siap3d = true
        ro = new ResizeObserver(() => engine?.resize())
        ro.observe(stageEl)
      } catch (e) {
        if (gone) return
        galat = true // tanpa WebGL: tampilan datar yang sama lengkapnya
        console.warn(e)
      }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null }
  })
  onDestroy(() => { off(); clearInterval(timer); if (stageEl && document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {}) })
  $effect(() => {
    if (!siap3d || !kepala) return
    const x = v, k = { buka: opened, me, atas: kepala, info: (id) => ({ name: nameOf(id), avatar: avatarOf(id) }) }
    untrack(() => engine.set(x, k))
  })
  $effect(() => { v.round; v.phase; rincian = tolak = false })
  const sorot = (i) => { if (engine) engine.sorot = i }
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
  function onFsChange() { isFs = !!stageEl && (document.fullscreenElement === stageEl || document.webkitFullscreenElement === stageEl); if (!isFs) pseudoFs = false }
  function onKey(e) {
    if (e.key.toLowerCase() !== 'f' || galat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName) || document.querySelector('[role="dialog"]')) return
    e.preventDefault(); toggleFs()
  }
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} />

{#snippet soal()}
  {parts[0]}<span class="mx-1 inline-block min-w-16 rounded-lg px-2 {answer ? 'pop bg-emerald-400 text-ink' : 'bg-white/20 text-transparent'}">{answer ?? '____'}</span>{parts[1] ?? ''}
{/snippet}

{#snippet tulis()}
  {#if v.my_fake}
    <div class="pop card text-center">
      <p class="text-muted">Bualanmu</p>
      <p class="text-2xl font-bold break-words text-amber-300">“{v.my_fake}”</p>
      <p class="mt-2 text-sm text-muted">Pasang muka datar, tunggu yang lain… ({v.done.length}/{v.players.length})</p>
    </div>
  {:else if v.playing}
    <form class="card my-turn flex flex-col gap-3" onsubmit={fake}>
      <label for="fake" class="font-semibold">Karang jawaban palsu yang paling meyakinkan:</label>
      <div class="flex gap-2">
        <input id="fake" class="input min-w-0" maxlength="40" placeholder="Jawaban palsumu…" bind:value={text} autocomplete="off" />
        <button class="btn-primary">Kirim</button>
      </div>
      {#if tolak}<p class="pop text-sm font-semibold text-rose-300" role="alert">Itu terlalu mirip jawaban aslinya! Karang yang lain 😏</p>{/if}
    </form>
  {/if}
{/snippet}

{#snippet hati(o, i, cls)}
  {@const can = bolehSuka(o)}
  <button type="button" disabled={!can} onclick={() => suka(i)} aria-label="Bualan favorit: {o.text}" aria-pressed={v.my_like === i}
    class="flex min-h-9 items-center gap-1 rounded-full border-2 px-2 text-sm font-bold transition {v.my_like === i ? 'border-pink-500 bg-pink-600' : 'border-line bg-surface'} {can ? 'cursor-pointer hover:scale-110' : o.likes ? '' : 'invisible'} {cls}">
    {v.my_like === i ? '❤️' : '🤍'} {o.likes || ''}
  </button>
{/snippet}

<!-- daftar datar: rincian siapa memilih apa, dan cadangan kalau 3D tidak jalan -->
{#snippet kartu()}
  <div class="grid gap-2 sm:grid-cols-2">
    {#each v.options as o, i}
      {@const open = isOpen(i)}
      <div class="relative">
        <button type="button" disabled={!bolehPilih || o.mine} onclick={() => pilih(i)}
          class="flex h-full w-full flex-col gap-1 rounded-2xl border-[3px] p-3.5 text-left short:py-2 transition enabled:cursor-pointer enabled:hover:-translate-y-0.5 enabled:hover:border-pink-400
          {open && o.real ? 'border-emerald-500 bg-emerald-400/25' : open ? 'border-amber-400/70 bg-amber-300/15' : v.my_pick === i ? 'border-pink-500 bg-pink-500/15' : 'border-line bg-surface'}
          {v.phase === 'reveal' && !open ? 'opacity-60' : ''} {o.mine && v.phase === 'vote' ? 'opacity-50' : ''}">
          <span class="flex min-w-0 items-center gap-2 pr-10 text-lg font-bold sm:text-xl"><span class="grid size-8 shrink-0 place-items-center rounded-full bg-violet-500 font-display text-base text-white">{String.fromCharCode(65 + i)}</span><span class="min-w-0 break-words">{o.text}</span></span>
          {#if o.mine && v.phase === 'vote'}<span class="text-xs text-muted">(bualanmu)</span>{/if}
          {#if open}
            <span class="text-sm font-semibold {o.real ? 'text-emerald-300' : 'text-amber-300'}">{o.real ? '✅ JAWABAN ASLI' : `🤥 Bualan ${o.by.map(nameOf).join(' & ')}`}</span>
            <span class="flex min-h-7 flex-wrap items-center gap-1 text-sm text-fg-2">
              {#if o.pickers.length}{o.real ? 'Benar:' : 'Tertipu:'}{#each o.pickers as id}<span class="chip !px-2 !py-0.5 !text-sm">{avatarOf(id)} {nameOf(id)}</span>{/each}
              {:else}Tidak ada yang memilih{/if}
            </span>
          {/if}
        </button>
        {#if open && !o.real}{@render hati(o, i, 'absolute right-2 top-2')}{/if}
      </div>
    {/each}
  </div>
{/snippet}

<div class="flex flex-col gap-4">
  {#if galat}
    <div class="flex flex-wrap items-center gap-3">
      <span class="chip">Ronde {Math.min(v.round, v.rounds)}/{v.rounds}</span>
      {#if v.mult > 1}<span class="chip bg-amber-400/30 font-bold">Ronde terakhir: poin ×2</span>{/if}
      {#if v.phase === 'write' || v.phase === 'vote'}<div class="min-w-40 flex-1"><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}
    </div>
    <div data-theme="dark" class="grid min-h-56 place-items-center overflow-hidden rounded-3xl border-[3px] border-ink bg-cover bg-bottom p-6 sm:px-28" style="background-image:url({art('stage')})">
      <p class="rounded-2xl bg-ink/75 px-4 py-3 text-center text-lg font-bold leading-relaxed text-white sm:text-2xl">{@render soal()}</p>
    </div>
    {#if v.phase === 'write'}{@render tulis()}{:else if v.phase !== 'over'}{@render kartu()}{/if}
    {#if pesan}<p class="text-center text-muted">{pesan}</p>{/if}
    {#if v.phase !== 'over'}<p class="flex flex-wrap justify-center gap-1.5">{#each v.players as p (p.id)}<span class="chip">{v.done.includes(p.id) ? '✅' : avatarOf(p.id)} {p.name} <b class="text-amber-300">{v.phase === 'reveal' && !all ? p.score - p.gained : p.score}</b></span>{/each}</p>{/if}
  {:else}
    <div bind:this={stageEl} data-theme="dark"
      class="stage overflow-hidden text-white {full ? 'fixed inset-0 z-50 h-dvh w-screen' : 'relative aspect-[9/15.5] max-h-[calc(100dvh-1rem)] w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10]'}">
      <canvas bind:this={canvasEl} class="block size-full" aria-hidden="true"></canvas>
      {#if !siap3d}
        <div class="absolute inset-0 grid place-items-center bg-[#1c1140] p-6 text-center"><p class="text-lg font-bold">Membuka tirai…</p></div>
      {:else}
        <!-- pertanyaan & sisa waktu -->
        <div bind:offsetHeight={kepala} class="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-1.5 p-2 sm:p-3" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
          <div class="flex w-full items-start gap-2">
            <div class="flex flex-1 flex-wrap gap-1.5">
              <span class="tanda">Ronde {Math.min(v.round, v.rounds)}/{v.rounds}</span>
              {#if v.mult > 1}<span class="tanda !bg-amber-400 !text-ink" title="Ronde terakhir: poin dobel">Poin ×2</span>{/if}
            </div>
            <p class="soal hidden sm:block">{#if v.phase === 'over'}🏆 Raja Bual: {juara.map((p) => p.name).join(' & ')}{:else}{@render soal()}{/if}</p>
            <div class="pointer-events-auto flex flex-1 justify-end gap-1.5">
              <button type="button" class="tool {all || v.phase === 'over' ? '' : 'invisible'}" aria-expanded={rincian} onclick={() => (rincian = !rincian)}>Siapa pilih apa</button>
              <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)">{full ? 'Keluar' : 'Penuh'}</button>
            </div>
          </div>
          <p class="soal sm:hidden">{#if v.phase === 'over'}🏆 Raja Bual: {juara.map((p) => p.name).join(' & ')}{:else}{@render soal()}{/if}</p>
          <div class="flex w-full items-center justify-center gap-1.5">
          {#if v.phase === 'write' || v.phase === 'vote'}<div class="min-w-24 max-w-md flex-1 rounded-full bg-ink/70 px-3 py-0.5 text-sm"><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}
          {#if pesan}<p class="rounded-full bg-ink/70 px-3 py-0.5 text-center text-xs font-semibold sm:text-sm" role="status">{pesan}</p>{/if}
          </div>
        </div>

        {#if v.phase === 'write'}
          <div class="absolute left-1/2 w-[min(94%,30rem)] -translate-x-1/2" style="top:calc({kepala}px + {full ? 5 : 3}%)">{@render tulis()}</div>
        {/if}

        <!-- tombol tak kasatmata tepat di atas papan 3D: klik, sentuh, papan ketik, dan pembaca layar tetap jalan -->
        {#if v.phase === 'vote'}
          {#each v.options as o, i}
            {@const r = papan[i]}
            {#if r}<button type="button" class="absolute rounded-xl enabled:cursor-pointer" style="left:{r.x}px;top:{r.y}px;width:{r.w}px;height:{r.h}px" disabled={!bolehPilih || o.mine}
              onclick={() => { pilih(i); sorot(null) }} onpointerenter={(e) => bolehPilih && !o.mine && e.pointerType === 'mouse' && sorot(i)} onpointerleave={() => sorot(null)} onfocus={() => sorot(i)} onblur={() => sorot(null)}
              aria-label="{String.fromCharCode(65 + i)}: {o.text}{o.mine ? ' (bualanmu)' : ''}" aria-pressed={v.my_pick === i}>
              {#if o.mine}<span class="tanda absolute -top-2 right-1 !text-[11px]">bualanmu</span>{/if}
            </button>{/if}
          {/each}
        {:else if v.phase === 'reveal' && opened > v.order.length}
          {#each v.options as o, i}
            {@const r = papan[i]}
            {#if r && !o.real}<div class="pop absolute" style="left:{r.x + r.w - 30}px;top:{r.y - 14}px">{@render hati(o, i, '!min-h-8 !px-1.5 !text-xs')}</div>{/if}
          {/each}
        {/if}

        <!-- nama & skor di bibir panggung -->
        <div class="pointer-events-none absolute inset-x-0 bottom-0 {rapat ? 'h-[58px]' : 'h-10'}">
          {#each v.players as p (p.id)}
            {@const o = orang[p.id]}
            {#if o}
              <div class="nama" class:aku={p.id === me} style="left:{o.x}px;top:{o.y}px;max-width:{o.w}px">
                <span class="min-w-0 truncate">{p.name}</span>
                {#if v.phase === 'write' || v.phase === 'vote'}{#if v.done.includes(p.id)}<span class="text-emerald-300" aria-label="selesai">✔</span>{/if}{/if}
                <b class="text-amber-300 tabular-nums">{v.phase === 'reveal' && !all ? p.score - p.gained : p.score}</b>
                {#if all && p.gained > 0}<span class="pop font-bold text-emerald-300">+{p.gained}</span>{/if}
              </div>
            {/if}
          {/each}
        </div>

        {#if rincian}
          <div class="pop absolute inset-x-2 bottom-2 overflow-y-auto rounded-2xl border-2 border-line bg-[#1c1140] p-3" style="top:3.2rem">
            <div class="mb-2 flex items-center justify-between gap-2"><h3 class="font-bold">Siapa memilih apa</h3><button type="button" class="tool" onclick={() => (rincian = false)}>Tutup</button></div>
            {@render kartu()}
          </div>
        {:else if v.phase === 'over'}
          <div class="absolute left-1/2 flex w-max max-w-[94%] -translate-x-1/2 flex-col items-center gap-2" style="top:calc({kepala}px + 2%)"><Lagi />{#if full}<button type="button" class="tool" onclick={toggleFs}>Keluar layar penuh</button>{/if}</div>
        {/if}
      {/if}
    </div>
  {/if}

  {#if v.phase === 'over'}
    <div class="card"><h2 class="mb-3 text-center text-2xl font-bold">🏆 Raja Bual</h2><Rank players={v.players} /></div>
    <h3 class="text-center font-bold">Siapa memilih apa di ronde terakhir</h3>
    {@render kartu()}
  {:else}
    {#if all && !galat}<h3 class="text-center font-bold">Siapa memilih apa</h3>{@render kartu()}{/if}
    <p class="px-1 text-xs text-muted">Tebak benar +2 · Menipu +1 per orang · ❤️ +1{#if !galat}<span class="pointer-coarse:hidden">&nbsp;· <b>F</b> layar penuh</span>{/if}</p>
  {/if}
</div>

<style>
  .stage { background: #1c1140; -webkit-touch-callout: none; }
  .stage canvas { user-select: none; }
  .tanda, .tool { display: inline-flex; align-items: center; white-space: nowrap; border-radius: 0.7rem; background: rgb(27 20 48 / 0.82); padding: 0.2rem 0.6rem; font-size: 0.78rem; font-weight: 700; }
  .tool { min-height: 2.1rem; }
  .tool:hover { background: #4b2f8f; }
  .soal { max-width: min(100%, 38rem); border-radius: 1rem; border: 2px solid #ffc928; background: rgb(27 20 48 / 0.86); padding: 0.4rem 0.9rem; text-align: center; font-size: 1rem; font-weight: 700; line-height: 1.4; text-wrap: balance; }
  @media (min-width: 640px) { .soal { font-size: 1.2rem; } }
  @media (max-height: 480px) { .soal { font-size: 0.95rem; line-height: 1.25; } }
  .nama { position: absolute; display: flex; transform: translateX(-50%); align-items: center; gap: 0.3rem; white-space: nowrap; border-radius: 0.6rem; background: rgb(27 20 48 / 0.86); padding: 0.1rem 0.5rem; font-size: 0.8rem; font-weight: 600; }
  .nama.aku { box-shadow: 0 0 0 2px #ffc928; }
</style>
