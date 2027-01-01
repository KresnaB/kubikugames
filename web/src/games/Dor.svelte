<script>
  import { onDestroy, tick, untrack } from 'svelte'
  import watcher from '../assets/sprites/watcher.svg'
  import flash from '../assets/sprites/flash.svg'
  import hit from '../assets/sprites/hit.svg'
  import heart from '../assets/sprites/heart.svg'
  import heartEmpty from '../assets/sprites/heart-empty.svg'
  import Timer from '../lib/Timer.svelte'
  import { net, act, onEv, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { art, cat, TWIST } from '../lib/party.js'
  import TeamTag, { teamWin, teamMembers } from '../lib/TeamTag.svelte'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ps = $derived(v.players)
  let myTurn = $derived(v.phase === 'turn' && v.cur === me)
  let alive = $derived(ps.filter((p) => p.lives > 0))
  let tw = $derived(v.twist && TWIST.dor[v.twist])
  let choosing = $derived(v.phase === 'choose' && v.chooser === me)
  // gelembung jawaban terakhir di atas pemain yang menjawab
  let said = $state(null)

  // penjaga berputar lewat jalur terpendek ke pemain yang sedang giliran
  let rot = $state(-90)
  $effect(() => {
    const i = ps.findIndex((p) => p.id === v.cur)
    const target = (i / ps.length) * 360 - 90
    const r = untrack(() => rot)
    rot = r + ((((target - r) % 360) + 540) % 360) - 180
  })
  const pos = (i, n) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2
    return `left:${50 + 39 * Math.cos(a)}%;top:${50 + 39 * Math.sin(a)}%`
  }

  let shot = $state(null) // id pemain yang ditembak
  let fb = $state(null) // {kind, text}
  let typing = $state('')
  let answer = $state('')
  let input = $state()
  let shake = $state(false)
  let timers = []
  const later = (fn, ms) => timers.push(setTimeout(fn, ms))

  const off = onEv((e) => {
    if (e.k === 'typing') typing = e.text
    else if (e.k === 'ok') { fb = { kind: 'ok', text: e.gold ? `💛 Jawaban emas! ${nameOf(e.by)} dapat +1 nyawa` : `✅ ${nameOf(e.by)}: ${e.text}` }; typing = ''; sfx(e.gold ? 'win' : 'coin'); const b = (said = { by: e.by, text: e.text, gold: e.gold }); later(() => said === b && (said = null), 1500) }
    else if (e.k === 'wrong') { fb = { kind: 'bad', text: `❌ ${nameOf(e.by)}: “${e.raw}” salah` }; if (e.by === me) { sfx('tick'); shake = true; later(() => (shake = false), 500) } }
    else if (e.k === 'used') fb = { kind: 'warn', text: `🔁 ${e.text} sudah disebut` }
    else if (e.k === 'dor') { sfx('hit'); shot = e.target; typing = ''; fb = null; navigator.vibrate?.(e.target === me ? 300 : 0); later(() => (shot = null), 1600) }
    if (e.k !== 'typing' && e.k !== 'dor') { const f = fb; later(() => fb === f && (fb = null), 2200) }
  })
  onDestroy(() => { off(); timers.forEach(clearTimeout) })

  $effect(() => { if (myTurn) tick().then(() => input?.focus()) })

  let lastType = 0
  function onInput() {
    const now = Date.now()
    if (now - lastType > 120) { lastType = now; act({ a: 'typing', text: answer }) }
  }
  function submit(e) {
    e.preventDefault()
    if (!answer.trim()) return
    act({ a: 'answer', text: answer })
    answer = ''
    act({ a: 'typing', text: '' })
  }
</script>

<div class="dor flex flex-col gap-4">
  <!-- topik -->
  <div class="topik card flex flex-wrap items-center gap-3 !py-4">
    <span class="grid size-11 place-items-center rounded-2xl bg-amber-400/20 text-2xl" title={cat(v.cat)[1]}>{cat(v.cat)[0]}</span>
    <h2 class="min-w-[55%] flex-1 text-xl font-bold sm:text-2xl"><span class="block font-sans text-xs font-semibold text-muted">Topik #{v.topic_no} · {cat(v.cat)[1]}</span>{v.topic}</h2>
    {#if tw}<span class="chip bg-violet-500/20 font-bold" title={tw[2]}><img src={art(tw[0])} alt="" class="size-6" /> {tw[1]}</span>{/if}
    <span class="chip" title="Jawaban yang belum disebut">🎯 {v.remaining} tersisa</span>
    <span class="chip" title="Topik ganti setelah gagal sebanyak ini">💥 {v.fails}/{v.fail_limit}</span>
    {#if v.teams}<span class="chip" title="Satu anggota kena tembak, nyawa seluruh tim berkurang">👥 Nyawa tim dipakai bersama</span>{/if}
  </div>

  <div class="grid gap-4 luas:contents">
    <!-- arena -->
    <div class="roda relative mx-auto aspect-square w-full max-w-[min(100%,calc(var(--isi)-16rem))] luas:max-w-[min(100%,var(--isi))] rounded-full border-4 border-tint/10 [container-type:inline-size] {v.twist === 'fast' || v.twist === 'double' ? 'arena-hot' : 'arena'}">
      <div class="absolute inset-[18%] rounded-full border-2 border-dashed border-tint/10"></div>

      <!-- dibungkus: sudut kotak yang berputar tidak boleh melebarkan halaman HP -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-full"><div class="absolute inset-0 transition-transform duration-500 ease-out" style="transform:rotate({rot}deg)">
        <img src={watcher} alt="Penjaga" class="absolute left-1/2 top-1/2 w-[30%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_25px_rgba(250,204,21,.35)]" />
        {#if shot !== null}
          <img src={flash} alt="" class="pop absolute left-[64%] top-1/2 w-[14%] -translate-x-1/2 -translate-y-1/2" />
          <span class="bullet absolute top-1/2 size-3 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_12px_#facc15]"></span>
        {/if}
      </div></div>

      {#if typing && v.phase === 'turn' && !myTurn}
        <div class="pop absolute left-1/2 top-[64%] max-w-[60%] -translate-x-1/2 truncate rounded-2xl bg-white px-3 py-1 font-semibold text-ink">{typing}<span class="animate-pulse">▍</span></div>
      {/if}

      {#each ps as p, i (p.id)}
        {@const dead = p.lives <= 0}
        <!-- lebar node mengecil sesuai jumlah pemain supaya 12 orang tetap muat -->
        <div class="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 text-center" style="{pos(i, ps.length)};width:{Math.min(22, 160 / ps.length)}%">
          <div class="relative grid aspect-square w-[70%] place-items-center rounded-full border-4 leading-none transition
            {p.id === v.cur && v.phase !== 'over' ? 'scale-110 border-amber-300 bg-amber-300/20 shadow-[0_0_30px_rgba(250,204,21,.6)]' : 'border-tint/15 bg-tint/10'}
            {dead ? 'grayscale opacity-40' : ''} {shot === p.id ? 'shake' : ''}" style="font-size:{Math.min(22, 160 / ps.length) * .4}cqw">
            {dead ? '💀' : avatarOf(p.id)}
            {#if v.teams}<span class="absolute -right-1.5 -top-1.5 rounded-full bg-ink text-base"><TeamTag t={p.team} /></span>{/if}
            {#if shot === p.id}<img src={hit} alt="" class="pop absolute inset-[-25%] w-[150%] max-w-none" />{/if}
          </div>
          {#if said?.by === p.id}
            <span class="pop absolute -top-3 z-10 whitespace-nowrap rounded-2xl border-2 border-ink px-2.5 py-0.5 text-sm font-bold text-ink {said.gold ? 'bg-amber-300' : 'bg-white'}">{said.text}</span>
          {/if}
          <span class="max-w-full truncate text-xs font-semibold sm:text-sm {p.id === me ? 'text-pink-300' : ''}">{p.name}</span>
          <div class="flex flex-wrap justify-center">
            {#each { length: Math.min(v.max_lives, 9) } as _, k}
              <img src={k < p.lives ? heart : heartEmpty} alt="" class="size-3 sm:size-4" />
            {/each}
          </div>
        </div>
      {/each}

      {#if shot !== null}
        <div class="pop pointer-events-none absolute inset-x-[15%] top-[8%] text-center text-5xl font-black text-amber-300 [text-shadow:0_4px_0_#be185d]">DOR!</div>
      {/if}
    </div>

    <!-- jawaban yang sudah disebut -->
    <div class="disebut card !p-4">
      <h3 class="mb-2 font-bold">Sudah disebut</h3>
      <div class="flex flex-wrap gap-1.5">
        {#each v.said as s}<span class="chip rise bg-emerald-400/15 text-emerald-200" title="oleh {nameOf(s.by)}">{s.text}</span>{/each}
        {#if !v.said.length}<span class="text-sm text-faint">Belum ada</span>{/if}
      </div>
    </div>
  </div>

  {#if v.phase === 'turn'}
    <!-- sticky: di HP input tetap terlihat tanpa scroll -->
    <div class="jawab card sticky bottom-2 z-20 flex flex-col gap-3">
      <Timer left={v.left_ms} total={v.total_ms} />
      {#if myTurn}
        <form class="flex gap-2 {shake ? 'shake' : ''}" onsubmit={submit}>
          <input bind:this={input} class="input !text-xl" placeholder="Ketik jawaban lalu Enter…" maxlength="60" autocomplete="off"
            autocapitalize="off" spellcheck="false" bind:value={answer} oninput={onInput} aria-label="Jawaban" />
          <button class="btn-primary">Jawab</button>
        </form>
        <p class="text-center text-sm text-muted max-sm:hidden short:hidden">Salah ketik sedikit tidak apa-apa, asal jawabannya benar. Jawaban salah boleh dicoba lagi selama waktu masih ada.</p>
      {:else}
        <p class="text-center text-lg">Giliran <b class="text-amber-300">{nameOf(v.cur)}</b>…</p>
      {/if}
      {#if fb}
        <p class="pop text-center text-lg font-semibold {fb.kind === 'ok' ? 'text-emerald-300' : fb.kind === 'bad' ? 'text-rose-300' : 'text-amber-300'}">{fb.text}</p>
      {/if}
    </div>
  {:else if fb}
    <p class="jawab pop text-center text-lg font-semibold {fb.kind === 'ok' ? 'text-emerald-300' : fb.kind === 'bad' ? 'text-rose-300' : 'text-amber-300'}">{fb.text}</p>
  {/if}


  {#if v.phase === 'choose'}
    <div class="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-ink/70 p-4 backdrop-blur-sm">
      <div class="pop card flex w-full max-w-2xl flex-col gap-4 text-center">
        <p class="text-lg font-bold sm:text-2xl">{choosing ? 'Kamu yang memilih topik berikutnya!' : `${avatarOf(v.chooser)} ${nameOf(v.chooser)} sedang memilih topik…`}</p>
        <div class="grid gap-2 sm:grid-cols-3 sm:gap-3">
          {#each v.opts as o, i (o.title)}
            <button disabled={!choosing} onclick={() => { sfx('card'); act({ a: 'topic', i }) }}
              class="rise flex items-center gap-3 rounded-2xl border-[3px] p-3 text-left transition sm:flex-col sm:text-center {choosing ? 'cursor-pointer border-amber-300 bg-amber-300/10 hover:-translate-y-1 hover:bg-amber-300/25' : 'border-tint/10 bg-tint/5'}" style="animation-delay:{i * 90}ms">
              <span class="text-4xl sm:text-5xl">{cat(o.cat)[0]}</span>
              <span class="flex-1"><b class="block leading-snug">{o.title}</b><span class="text-xs text-muted">{cat(o.cat)[1]} · {o.n} jawaban</span></span>
            </button>
          {/each}
        </div>
        <Timer left={v.left_ms} total={v.total_ms} />
        {#if v.missed.length}<p class="text-sm text-muted">Yang belum disebut tadi: {v.missed.join(', ')}</p>{/if}
      </div>
    </div>
  {/if}

  {#if v.phase === 'topic'}
    <div class="fixed inset-0 z-30 grid place-items-center bg-ink/70 p-4 backdrop-blur-sm">
      <div class="pop card max-w-lg text-center">
        <p class="text-5xl">{cat(v.cat)[0]}</p>
        <p class="mt-2 text-sm uppercase tracking-widest text-amber-300">Topik #{v.topic_no} · {cat(v.cat)[1]}</p>
        <h2 class="my-3 text-3xl font-bold">{v.topic}</h2>
        {#if tw}
          <div class="rise mb-3 flex items-center gap-3 rounded-2xl border-2 border-violet-400/60 bg-violet-500/15 p-3 text-left" style="animation-delay:.35s">
            <img src={art(tw[0])} alt="" class="size-14 shrink-0" />
            <span><b class="block text-lg">Kejutan: {tw[1]}</b><span class="text-sm text-fg-2">{tw[2]}</span></span>
          </div>
        {/if}
        <p class="text-fg-2">Pertama: <b>{nameOf(v.cur)}</b></p>
      </div>
    </div>
  {/if}

  {#if v.phase === 'over'}
    <!-- order-first: hasil di atas roda, langsung terlihat -->
    <div class="jawab card order-first flex flex-col items-center gap-4 text-center">
      <span class="text-7xl">{v.winner ? avatarOf(v.winner) : '🤝'}</span>
      {#if v.teams && v.winner}
        <h2 class="text-3xl font-bold">{teamWin(v.players, v.winner)}</h2>
        <p class="-mt-2 text-fg-2">{teamMembers(v.players, v.winner)} bertahan sampai akhir</p>
      {:else}
        <h2 class="text-3xl font-bold">{v.winner ? `${nameOf(v.winner)} bertahan sampai akhir!` : 'Tidak ada pemenang'}</h2>
      {/if}
      <ol class="w-full max-w-sm text-left">
        {#each [...ps].sort((a, b) => (b.lives > 0) - (a.lives > 0) || v.out.indexOf(b.id) - v.out.indexOf(a.id)) as p, i}
          <li class="flex gap-2 border-b border-tint/10 py-1.5"><span class="w-6">{i + 1}.</span><span class="flex flex-1 items-center gap-1.5">{#if v.teams}<TeamTag t={p.team} />{/if}{avatarOf(p.id)} {p.name}</span><span class="text-muted">{p.correct} benar</span></li>
        {/each}
      </ol>
    </div>
  {/if}
</div>

<style>
  /* jendela mendatar: roda di kiri, topik + jawaban di kanan */
  :global([data-luas]) .dor { display: grid; grid-template: 'roda topik' auto 'roda jawab' auto 'roda disebut' minmax(0, 1fr) / minmax(0, 1fr) 25rem; min-height: var(--isi); }
  :global([data-luas]) .topik { grid-area: topik; }
  :global([data-luas]) .roda { grid-area: roda; align-self: center; }
  :global([data-luas]) .disebut { grid-area: disebut; max-height: 100%; overflow-y: auto; }
  :global([data-luas]) .jawab { grid-area: jawab; position: relative; bottom: auto; }
  .arena { background: radial-gradient(circle, rgb(139 92 246 / .3), transparent 62%), repeating-conic-gradient(rgb(139 92 246 / .13) 0 15deg, transparent 0 30deg); }
  .arena-hot { background: radial-gradient(circle, rgb(244 63 94 / .35), transparent 62%), repeating-conic-gradient(rgb(251 146 60 / .2) 0 15deg, transparent 0 30deg); }
  .bullet { animation: fly 0.25s ease-in forwards; }
  @keyframes fly { from { left: 64%; } to { left: 86%; opacity: 0.2; } }
</style>
