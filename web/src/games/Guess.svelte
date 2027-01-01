<script>
  import { onDestroy } from 'svelte'
  import Canvas from '../lib/Canvas.svelte'
  import Timer from '../lib/Timer.svelte'
  import Rank from '../lib/Rank.svelte'
  import { art, cat, TWIST } from '../lib/party.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TeamTag, { teamName } from '../lib/TeamTag.svelte'
  import { net, act, onEv, nameOf, avatarOf, toast } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  // mode tim: poin anggota dijumlah per tim
  let teamRank = $derived(v.teams ? [...new Set(v.players.map((p) => p.team))]
    .map((t) => ({ team: t, pts: v.team_pts[v.players.findIndex((p) => p.team === t)], names: v.players.filter((p) => p.team === t).map((p) => p.name).join(' & ') }))
    .sort((a, b) => b.pts - a.pts) : [])
  let drawer = $derived(v.drawer === me)
  let canGuess = $derived(v.phase === 'draw' && !drawer && !v.guessed.includes(me) && v.players.some((p) => p.id === me))

  let tw = $derived(v.twist && TWIST.guess[v.twist])
  const LVL = ['', 'Mudah', 'Sedang', 'Sulit'], MUL = ['', '×1', '×1,5', '×2']
  const LC = ['', 'border-emerald-400 bg-emerald-400/20', 'border-amber-400 bg-amber-400/20', 'border-rose-400 bg-rose-400/20']

  let cv = $state()
  let feed = $state([])
  let text = $state('')
  let box

  const off = onEv((e) => {
    if (e.k === 'stroke' && e.by !== me) cv?.add(e.s)
    else if (e.k === 'strokes') cv?.set(e.s)
    else if (e.k === 'guess') feed = [...feed.slice(-40), { name: nameOf(e.by), text: e.text }]
    else if (e.k === 'got') feed = [...feed.slice(-40), { sys: `🎉 ${nameOf(e.by)} berhasil menebak!` }], sfx(e.by === me ? 'win' : 'coin')
    else if (e.k === 'close') sfx('tick'), toast(`“${e.text}” hampir benar!`)
  })
  onDestroy(off)
  $effect(() => { feed.length; box && (box.scrollTop = box.scrollHeight) })

  function submit(e) {
    e.preventDefault()
    if (text.trim()) act({ a: 'guess', text })
    text = ''
  }
</script>

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_260px]">
  <div class="flex flex-col gap-3">
    <div class="card flex flex-wrap items-center gap-3 !py-3">
      <span class="chip">Giliran {v.turn}/{v.turns}</span>
      <span class="flex-1 text-center font-mono text-2xl font-bold tracking-[.3em] sm:text-3xl">
        {#if v.word}{v.word}{:else if v.mask}{v.mask}{:else}…{/if}
      </span>
      <span class="chip">✏️ {nameOf(v.drawer)}</span>
      {#if v.phase !== 'over'}
        <div class="flex w-full flex-wrap items-center justify-center gap-2 text-sm">
          {#if v.phase !== 'pick' && v.cat}<span class="chip">{cat(v.cat)[0]} {cat(v.cat)[1]}</span><span class="chip border-2 {LC[v.lvl]}">{LVL[v.lvl]}</span>{/if}
          {#if tw}<span class="chip bg-violet-500/20 font-bold" title={tw[2]}><img src={art(tw[0])} alt="" class="size-5" /> {tw[1]}</span>{/if}
          {#if v.phase !== 'pick' && v.mult > 10}<span class="chip bg-amber-400/25 font-bold">Poin ×{(v.mult / 10).toLocaleString('id')}</span>{/if}
        </div>
      {/if}
    </div>
    {#if v.phase === 'draw'}<div use:pindah={'kepala'}><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}

    <div class="relative short:mx-auto short:w-full short:max-w-[calc((var(--isi)-9.5rem)*4/3)]">
      <Canvas bind:this={cv} drawing={drawer && v.phase === 'draw'} live limit={v.twist === 'ink' ? v.ink : 0} oneColor={v.twist === 'color'}
        onstroke={(s) => act({ a: 'stroke', s })} onundo={() => act({ a: 'undo' })} onclear={() => act({ a: 'clear' })} />

      {#if v.phase === 'pick'}
        <div data-theme="dark" class="absolute inset-0 grid place-items-center rounded-2xl bg-ink/80 p-2 text-center sm:p-4">
          {#if drawer}
            <div class="flex flex-col items-center gap-2 sm:gap-3">
              <h2 class="text-lg font-bold sm:text-2xl">Pilih kata untuk digambar</h2>
              {#if tw}<p class="flex items-center gap-2 rounded-2xl bg-violet-500/30 px-3 py-1.5 text-left text-sm"><img src={art(tw[0])} alt="" class="size-10" /><span><b>{tw[1]}:</b> {tw[2]}</span></p>{/if}
              <div class="grid w-full grid-cols-3 gap-2 sm:gap-3">
                {#each v.choices as c, i}
                  <button class="rise flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-[3px] px-2 py-3 transition hover:-translate-y-1 sm:px-5 sm:py-5 max-sm:!py-1.5 {LC[c.lvl]}" style="animation-delay:{i * 80}ms" onclick={() => { sfx('card'); act({ a: 'pick', i }) }}>
                    <span class="text-2xl sm:text-4xl">{cat(c.cat)[0]}</span>
                    <b class="font-display text-base leading-tight sm:text-xl">{c.word}</b>
                    <span class="text-xs text-white/75">{LVL[c.lvl]} · {MUL[c.lvl]}</span>
                  </button>
                {/each}
              </div>
              <Timer left={v.left_ms} total={v.total_ms} />
            </div>
          {:else}
            <div class="flex flex-col items-center gap-3">
              <span class="think text-7xl">{avatarOf(v.drawer)}</span>
              <p class="text-xl"><b>{nameOf(v.drawer)}</b> sedang memilih kata…</p>
              {#if tw}<p class="flex items-center gap-2 rounded-2xl bg-violet-500/30 px-3 py-1.5 text-left text-sm"><img src={art(tw[0])} alt="" class="size-10" /><span><b>{tw[1]}:</b> {tw[2]}</span></p>{/if}
            </div>
          {/if}
        </div>
      {:else if v.phase === 'reveal'}
        <div data-theme="dark" class="pop absolute inset-x-4 top-4 rounded-2xl bg-ink/90 p-4 text-center">
          <p class="text-muted">Jawabannya</p>
          <p class="text-3xl font-bold text-amber-300">{v.word}</p>
          <p class="mt-1 flex flex-wrap items-center justify-center gap-1 text-sm text-muted">
            {#if v.guessed.length}Tertebak oleh {#each v.guessed as id, i}<span class="chip !px-2 !py-0.5">{['🥇', '🥈', '🥉'][i] ?? ''} {avatarOf(id)} {nameOf(id)}</span>{/each}{:else}Tidak ada yang berhasil menebak 😅{/if}
          </p>
        </div>
      {/if}
    </div>

    {#if canGuess}
      <form class="flex gap-2" onsubmit={submit}>
        <input class="input" placeholder="Tebak di sini…" maxlength="60" bind:value={text} autocomplete="off" aria-label="Tebakan" />
        <button class="btn-primary">Tebak</button>
      </form>
    {:else if v.phase === 'draw' && drawer}
      <p class="text-center text-fg-2">Gambar <b class="text-amber-300">{v.word}</b>, tanpa huruf atau angka ya! 🤫</p>
    {:else if v.phase === 'draw' && v.guessed.includes(me)}
      <p class="text-center text-emerald-300">Kamu sudah benar! Tunggu yang lain…</p>
    {/if}

    {#if v.phase === 'over'}
      <div class="card"><h2 class="mb-3 text-center text-2xl font-bold">🏆 Hasil akhir</h2>
        {#if v.teams}
          <ol class="mb-4 flex flex-col gap-2">
            {#each teamRank as t, i (t.team)}
              <li class="rise flex items-center gap-3 rounded-2xl bg-tint/5 px-4 py-3" style="animation-delay:{i * 80}ms">
                <span class="w-8 text-2xl">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                <span class="flex min-w-0 flex-1 flex-col"><b>{teamName(t.team)}</b><span class="truncate text-sm text-muted">{t.names}</span></span>
                <span class="font-bold text-amber-300">{t.pts} poin</span>
              </li>
            {/each}
          </ol>
          <h3 class="mb-2 text-sm font-bold text-muted">Sumbangan tiap pemain</h3>
        {/if}
        <Rank players={v.players} />
      </div>
    {/if}
  </div>

  <div class="sisi flex flex-col gap-3">
    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Skor</h3>
      {#if v.teams}
        <div class="mb-2 flex flex-wrap gap-1.5">
          {#each teamRank as t (t.team)}<span class="chip !text-xs"><TeamTag t={t.team} /> <b class="text-amber-300">{t.pts}</b></span>{/each}
        </div>
      {/if}
      {#each [...v.players].sort((a, b) => b.score - a.score) as p (p.id)}
        <div class="flex items-center gap-2 py-1">
          {#if v.teams}<TeamTag t={p.team} />{/if}<span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}</span>
          {#if p.id === v.drawer}<span>✏️</span>{:else if v.guessed.includes(p.id)}<span>✅</span>{/if}
          <b class="text-amber-300">{p.score}</b>
        </div>
      {/each}
    </div>
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Tebakan</h3>
      <div bind:this={box} class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each feed as f}
          {#if f.sys}<p class="font-semibold text-emerald-300">{f.sys}</p>{:else}<p><b class="text-violet-300">{f.name}:</b> {f.text}</p>{/if}
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .think { animation: think 1.4s ease-in-out infinite; }
  @keyframes think { 50% { transform: translateY(-10px) rotate(6deg); } }
  @media (prefers-reduced-motion: reduce) { .think { animation: none; } }
</style>
