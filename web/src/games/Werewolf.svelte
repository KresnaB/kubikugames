<script>
  import Timer from '../lib/Timer.svelte'
  import { art } from '../lib/party.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'

  const ROLES = {
    wolf: { n: 'Serigala', d: 'Tiap malam, pilih satu warga untuk dimangsa bersama serigala lain. Siang hari, pura-pura jadi warga biasa.' },
    seer: { n: 'Peramal', d: 'Tiap malam, intip satu pemain untuk tahu apakah dia serigala. Bagikan petunjuk dengan hati-hati.' },
    doctor: { n: 'Dokter', d: 'Tiap malam, pilih satu orang (boleh dirimu) untuk dilindungi dari serangan serigala.' },
    hunter: { n: 'Pemburu', d: 'Kamu di pihak desa. Saat kamu mati, kamu sempat menembak satu orang untuk ikut bersamamu.' },
    jester: { n: 'Badut', d: 'Kamu bermain sendirian: buat dirimu dicurigai! Kalau desa mengusirmu, kamu langsung menang.' },
    villager: { n: 'Warga', d: 'Tidak punya kekuatan malam. Diskusi di siang hari dan temukan serigalanya!' },
  }
  const WIN = { village: ['villager', 'Warga desa menang!'], wolves: ['wolf', 'Serigala menguasai desa!'], jester: ['jester', 'Badut menipu seluruh desa!'] }
  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let role = $derived(v.role ? ROLES[v.role] : null)
  let night = $derived(v.phase === 'night' || v.phase === 'role' || (v.phase === 'over' && v.winner === 'wolves'))
  let show = $state(true)
  let alive = $derived(v.players.filter((p) => p.alive))
  const roleOf = (id) => v.players.find((p) => p.id === id)?.role

  let shooting = $derived(v.phase === 'shoot' && v.hunter === me)
  // siapa saja yang bisa dipilih sekarang (langsung diketuk di desa)
  let targets = $derived(new Set((
    shooting ? alive :
    !v.alive_me ? [] :
    v.phase === 'day' ? alive.filter((p) => p.id !== me) :
    v.phase !== 'night' ? [] :
    v.role === 'wolf' ? alive.filter((p) => p.role !== 'wolf') :
    v.role === 'seer' ? (v.my_target ? [] : alive.filter((p) => p.id !== me)) :
    v.role === 'doctor' ? alive : []
  ).map((p) => p.id)))
  const NIGHT_ASK = { wolf: 'Pilih mangsa malam ini', seer: 'Pilih siapa yang ingin kamu intip', doctor: 'Pilih siapa yang ingin kamu lindungi' }
  let voteOf = $derived(Object.fromEntries(v.votes))
  let tally = $derived(v.votes.reduce((m, [, t]) => ((m[t ?? 'skip'] = (m[t ?? 'skip'] || 0) + 1), m), {}))
  let chosen = $derived(v.phase === 'day' ? voteOf[me] : v.phase === 'night' ? v.my_target : null)
  function pick(id) { sfx('card'); act({ a: shooting ? 'shoot' : v.phase === 'day' ? 'vote' : 'night', id }) }

  // suara tiap pergantian fase
  let last = null
  $effect(() => {
    const k = v.phase + (v.shot ? '!' : '')
    if (last !== null && k !== last) {
      if (v.phase === 'dawn') sfx(v.killed ? 'hit' : 'coin')
      else if (v.phase === 'verdict') sfx(v.lynched ? 'hit' : 'tick')
      else if (v.phase === 'shoot') sfx(v.shot?.[1] ? 'hit' : 'turn')
      else if (v.phase === 'day' || v.phase === 'night') sfx('play')
    }
    last = k
  })
</script>

<div class="flex flex-col gap-4">
  <!-- desa: pemain berdiri di lapangan, target diketuk langsung di sini -->
  <div data-theme="dark" class="relative flex min-h-[25rem] flex-col overflow-hidden rounded-3xl border-[3px] border-ink bg-cover bg-center transition-[background-image] duration-700 sm:min-h-[27rem]"
    style="background-image:url({art(night ? 'village-night' : 'village-day')})">
    <div class="flex items-center gap-3 p-3">
      <span class="chip bg-ink/80 text-base text-white">{night ? `🌙 Malam ke-${v.day}` : `☀️ Hari ke-${v.day}`}</span>
      {#if v.phase !== 'over'}<div class="flex-1 rounded-full bg-ink/70 px-3 py-1 text-white"><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}
    </div>

    <!-- narasi -->
    {#key v.phase + v.day + (v.shot ? 1 : 0)}
      <div class="pop mx-auto flex max-w-[92%] items-center gap-3 rounded-2xl bg-ink/85 px-4 py-3 text-white sm:max-w-xl">
        {#if v.phase === 'role'}
          <p class="text-center text-lg">Semua mendapat peran rahasia. Malam pertama segera tiba…
            {#if v.role === 'wolf'}<span class="block text-base text-rose-300">Kawananmu: {v.players.filter((p) => p.role === 'wolf' && p.id !== me).map((p) => p.name).join(', ') || 'hanya kamu'}</span>{/if}</p>
        {:else if v.phase === 'night'}
          <p class="text-center text-lg font-semibold">
            {#if targets.size}{NIGHT_ASK[v.role]} 👇
            {:else if v.role === 'seer' && v.my_target}Kamu sudah mengintip malam ini. Tunggu pagi…
            {:else}😴 Desa sedang tertidur… {v.alive_me ? 'Semoga kamu selamat sampai pagi.' : ''}{/if}</p>
        {:else if v.phase === 'dawn'}
          {#if v.killed}
            <img src={art(`role-${roleOf(v.killed)}`)} alt="" class="size-20 shrink-0" />
            <p class="text-lg"><b>{nameOf(v.killed)}</b> ditemukan tak bernyawa pagi ini. Ternyata dia <b class="text-amber-300">{ROLES[roleOf(v.killed)]?.n}</b>.</p>
          {:else if v.attacked}<img src={art('tw-shield')} alt="" class="size-16 shrink-0" /><p class="text-lg font-semibold">Serigala menyerang, tapi dokter berhasil menyelamatkan korbannya!</p>
          {:else}<p class="text-center text-lg font-semibold">🌅 Malam yang tenang. Tidak ada korban.</p>{/if}
        {:else if v.phase === 'day'}
          <div class="flex flex-col items-center gap-2 text-center">
            <p class="text-lg font-semibold">{v.alive_me ? 'Berdebatlah di obrolan, lalu ketuk siapa yang diusir!' : 'Kamu sudah mati, tonton saja ya 👻'}</p>
            {#if v.alive_me}
              <button onclick={() => pick(null)} class="min-h-10 cursor-pointer rounded-full border-2 px-4 text-sm font-bold {voteOf[me] === null ? 'border-pink-400 bg-pink-500/40' : 'border-white/30 bg-white/10 hover:bg-white/20'}">🤷 Lewati {tally.skip ? `· ${tally.skip}` : ''}</button>
            {/if}
          </div>
        {:else if v.phase === 'verdict'}
          {#if v.lynched}
            <img src={art(`role-${roleOf(v.lynched)}`)} alt="" class="size-20 shrink-0" />
            <p class="text-lg">Desa mengusir <b>{nameOf(v.lynched)}</b>. Dia adalah <b class="text-amber-300">{ROLES[roleOf(v.lynched)]?.n}</b>{roleOf(v.lynched) === 'jester' ? '… dan itu memang maunya!' : '.'}</p>
          {:else}<p class="text-center text-lg font-semibold">🤔 Desa tidak sepakat. Tidak ada yang diusir.</p>{/if}
        {:else if v.phase === 'shoot'}
          <img src={art('role-hunter')} alt="" class="size-20 shrink-0" />
          {#if v.shot}<p class="text-lg">{#if v.shot[1]}<b>{nameOf(v.shot[0])}</b> menembak <b>{nameOf(v.shot[1])}</b>! Dia <b class="text-amber-300">{ROLES[roleOf(v.shot[1])]?.n}</b>.{:else}<b>{nameOf(v.shot[0])}</b> memilih menyimpan pelurunya.{/if}</p>
          {:else if shooting}
            <div class="flex flex-col items-start gap-2"><p class="text-lg font-semibold">Tembakan terakhirmu! Ketuk satu orang.</p>
              <button onclick={() => pick(null)} class="min-h-10 cursor-pointer rounded-full border-2 border-white/30 bg-white/10 px-4 text-sm font-bold hover:bg-white/20">Tidak menembak</button></div>
          {:else}<p class="text-lg"><b>{nameOf(v.hunter)}</b> adalah Pemburu! Dia sedang membidik satu orang…</p>{/if}
        {:else if v.phase === 'over'}
          <img src={art(`role-${WIN[v.winner][0]}`)} alt="" class="size-24 shrink-0" />
          <p class="font-display text-2xl font-bold sm:text-3xl">{WIN[v.winner][1]}</p>
        {/if}
      </div>
    {/key}

    <div class="flex-1"></div>
    <div class="flex flex-wrap items-end justify-center gap-x-1.5 gap-y-2 p-3 sm:gap-x-3">
      {#each v.players as p (p.id)}
        {@const can = targets.has(p.id)}
        {@const ally = v.wolf_picks.filter(([w, t]) => t === p.id && w !== me).length}
        <button disabled={!can} onclick={() => pick(p.id)} aria-pressed={chosen === p.id}
          class="relative flex w-[4.6rem] flex-col items-center rounded-2xl pb-1 pt-1.5 transition sm:w-24 {can ? 'cursor-pointer hover:-translate-y-1.5' : ''} {chosen === p.id ? 'bg-pink-500/60' : ''}">
          <span class="grid size-12 place-items-center rounded-full border-[3px] text-3xl transition sm:size-14 {p.alive ? (chosen === p.id ? 'border-pink-400 bg-white' : can ? 'border-amber-300 bg-white shadow-[0_0_16px_rgba(250,204,21,.7)]' : 'border-ink bg-white/90') : 'border-ink/50 bg-slate-500/70 grayscale'}">
            {#if !p.alive}🪦{:else if v.phase === 'night' && p.id !== me && !can}😴{:else}{avatarOf(p.id)}{/if}
          </span>
          {#if p.role}<img src={art(`role-${p.role}`)} alt={ROLES[p.role].n} title={ROLES[p.role].n} class="absolute -right-0.5 top-7 size-8 sm:size-9" />{/if}
          {#if v.phase === 'day' && tally[p.id]}<span class="pop absolute -top-1 left-0.5 grid min-w-7 place-items-center rounded-full border-2 border-ink bg-rose-500 px-1 text-sm font-black text-white">{tally[p.id]}</span>{/if}
          {#if ally}<span class="absolute -top-1 left-0.5 text-sm">🐺{ally > 1 ? `×${ally}` : ''}</span>{/if}
          <span class="mt-0.5 max-w-full truncate rounded-full px-1.5 text-xs font-bold {p.id === me ? 'bg-violet-500 text-white' : 'bg-ink/75 text-white'} {p.alive ? '' : 'line-through opacity-70'}">{p.name}</span>
        </button>
      {/each}
    </div>
  </div>

  <div class="grid gap-4 luas:grid-cols-2">
    {#if role}
      <button class="card flex cursor-pointer items-center gap-4 !p-4 text-left" onclick={() => (show = !show)} aria-label="Tampilkan atau sembunyikan peran">
        <img src={art(`role-${v.role}`)} alt="" class="size-24 shrink-0 transition {show ? '' : 'blur-lg'}" />
        <span class="flex-1">
          <span class="block text-sm text-muted">Peranmu (ketuk untuk {show ? 'sembunyikan' : 'lihat'}) {v.alive_me ? '' : '· kamu sudah mati 👻'}</span>
          <span class="block font-display text-2xl font-bold transition {show ? '' : 'blur-md'}">{role.n}</span>
          {#if show}<span class="block text-sm text-fg-2">{role.d}</span>{/if}
        </span>
      </button>
    {/if}

    <div class="card flex flex-col gap-3 !p-4">
      {#if v.role === 'seer' && v.seer_log.length}
        <div>
          <h3 class="mb-1 font-bold">🔮 Penglihatanmu</h3>
          <div class="flex flex-wrap gap-1.5">{#each v.seer_log as [id, wolf]}<span class="chip {wolf ? 'bg-rose-500/25' : 'bg-emerald-500/20'}">{avatarOf(id)} {nameOf(id)}: <b>{wolf ? 'SERIGALA!' : 'bukan serigala'}</b></span>{/each}</div>
        </div>
      {/if}
      {#if v.votes.length}
        <div>
          <h3 class="mb-1 font-bold">🗳️ Suara</h3>
          <div class="flex flex-wrap gap-1.5 text-sm">{#each v.votes as [a, b]}<span class="chip">{avatarOf(a)} → {b ? `${avatarOf(b)} ${nameOf(b)}` : '🤷'}</span>{/each}</div>
        </div>
      {/if}
      <div>
        <h3 class="mb-1 font-bold">Peran di desa ini <span class="font-normal text-muted">({alive.length} dari {v.players.length} hidup)</span></h3>
        <div class="flex flex-wrap gap-2">
          {#each v.kinds as [k, n]}<span class="flex items-center gap-1 rounded-xl bg-tint/5 py-1 pl-1 pr-2.5 text-sm" title={ROLES[k].d}><img src={art(`role-${k}`)} alt="" class="size-8" /> {ROLES[k].n}{n > 1 ? ` ×${n}` : ''}</span>{/each}
        </div>
      </div>
    </div>
  </div>
</div>
