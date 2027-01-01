<script>
  import Rules from '../lib/Rules.svelte'
  import { untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import PlayCard, { SUIT_CH, SUIT_NAME, cardLabel } from '../lib/PlayCard.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  // ikon cangkul satu warna (currentColor) dari Neon; belum ada -> ⛏️
  const HOE = Object.values(import.meta.glob('../assets/cards/cangkul-icon.svg', { eager: true, query: '?raw', import: 'default' }))[0]

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let live = $derived(v.phase === 'play')
  let mine = $derived(live && v.cur === me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let hand = $derived(v.hand ?? [])
  // lawan searah giliran mulai dari kiriku
  let others = $derived.by(() => {
    const k = v.players.findIndex((p) => p.id === me)
    return k < 0 ? v.players : [...v.players.slice(k + 1), ...v.players.slice(0, k)]
  })
  let leading = $derived(v.lead === null)
  const red = (s) => s === 1 || s === 2
  const key = (c) => `${c.r}-${c.s}`

  // ---- animasi: kartu cangkulan terbang dari tumpukan ----
  let stockEl = $state(), handEl = $state()
  let hidden = $state({}) // kartuku yang masih terbang (key -> true)
  let hold = $state({}) // id lawan -> jumlah kartu yang masih terbang
  const held = (id) => hold[id] ?? 0
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  function fly(target, delay, done) {
    setTimeout(() => {
      const src = stockEl, dst = target()
      if (!src || !dst) return done()
      sfx('card')
      const f = src.getBoundingClientRect(), t = dst.getBoundingClientRect()
      const el = src.cloneNode(true)
      el.classList.remove('invisible')
      Object.assign(el.style, { position: 'fixed', left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, margin: 0, zIndex: 60, pointerEvents: 'none' })
      document.body.append(el)
      const dx = t.left + t.width / 2 - (f.left + f.width / 2), dy = t.top + t.height / 2 - (f.top + f.height / 2)
      const sc = Math.min(t.width, 64) / f.width
      el.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${calm ? 0 : Math.round(Math.random() * 30 - 15)}deg)` }],
        { duration: calm ? 300 : 420, easing: 'cubic-bezier(.3,.7,.4,1)' }).finished.finally(() => { el.remove(); done() })
    }, delay)
  }

  let prev = null
  $effect(() => {
    const { stock, phase, cur, win, trick, players } = v
    const h = v.hand ?? []
    untrack(() => {
      if (prev) {
        // kartu bertambah karena mencangkul (tumpukan berkurang); ambil kartu meja tidak dari tumpukan
        if (stock < prev.stock) {
          const old = new Set(prev.hand.map(key))
          h.filter((c) => !old.has(key(c))).forEach((c, k) => {
            const id = key(c)
            hidden[id] = true
            fly(() => handEl?.querySelector(`[data-card="${id}"]`), k * 120, () => delete hidden[id])
          })
          for (const p of players) {
            if (p.id === me) continue
            const d = p.count - (prev.counts[p.id] ?? p.count)
            for (let k = 0; k < Math.min(d, 12); k++) {
              hold[p.id] = held(p.id) + 1
              fly(() => document.querySelector(`[data-pid="${p.id}"]`), k * 120, () => (hold[p.id] = Math.max(0, held(p.id) - 1)))
            }
          }
        }
        if (trick.length > prev.trick) sfx('play')
        if (phase === 'trick' && prev.phase !== 'trick' && win === me) sfx('coin')
        if (phase === 'over' && prev.phase !== 'over' && v.hand) {
          const lost = v.goal === 'loser' ? v.loser === me : v.ranking[0]?.id !== me
          sfx(lost ? 'lose' : 'win')
        }
      }
      if (phase === 'play' && cur === me && !(prev?.phase === 'play' && prev?.cur === me)) sfx('turn')
      prev = { stock, phase, cur, trick: trick.length, hand: h, counts: Object.fromEntries(players.map((p) => [p.id, p.count])) }
    })
  })

  let winCard = $derived(v.phase === 'trick' ? v.trick.find((t) => t.by === v.win) : null)
</script>

{#snippet hoe(cls)}
  {#if HOE}<span class="inline-block shrink-0 [&>svg]:block [&>svg]:size-full {cls}" aria-hidden="true">{@html HOE}</span>
  {:else}<span class="inline-block shrink-0 leading-none" aria-hidden="true">⛏️</span>{/if}
{/snippet}

{#snippet suitTag(s, cls = '')}
  <span class="inline-flex items-center gap-1 {cls}"><span class="{red(s) ? 'text-rose-400' : 'text-fg'}">{SUIT_CH[s]}</span>{SUIT_NAME[s]}</span>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      <span class="chip">{v.goal === 'winner' ? 'Cari pemenang' : 'Cari yang kalah'}</span>
      <div class="min-w-32 flex-1 {live ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    </div>

    <!-- lawan -->
    <div class="flex flex-wrap justify-center gap-2">
      {#each others as p (p.id)}
        {@const turn = p.id === v.cur && live}
        {@const n = p.count - held(p.id)}
        {@const lost = v.phase === 'over' && v.loser === p.id}
        <div data-pid={p.id} class="relative flex min-w-28 items-center gap-2 rounded-2xl border-2 px-3 py-2 max-sm:min-w-0 max-sm:basis-[31%] max-sm:gap-1.5 max-sm:px-1.5 max-sm:py-1.5 transition
          {turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.35)]' : 'border-tint/10 bg-tint/5'}
          {v.phase === 'trick' && v.win === p.id ? '!border-emerald-400 bg-emerald-400/15' : ''} {lost ? '!border-rose-500 bg-rose-500/15' : ''}">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-tint/10 text-xl max-sm:size-7 max-sm:text-base">{avatarOf(p.id)}</span>
          <span class="flex min-w-0 flex-col">
            <span class="max-w-28 truncate text-sm font-semibold">{p.name}</span>
            <span class="text-xs text-fg-2">{n} kartu</span>
            {#if n > 0}
              <span class="mt-1 flex h-7 items-end pl-1 max-sm:hidden" aria-hidden="true">
                {#each { length: Math.min(n, 12) } as _, k}
                  <span class="block origin-bottom {k ? (n > 7 ? '-ml-2' : '-ml-1') : ''}" style="transform:rotate({(k - (Math.min(n, 12) - 1) / 2) * 5}deg)"><PlayCard class="w-[1.1rem]" /></span>
                {/each}
                {#if n > 12}<span class="ml-1 text-[10px] font-bold text-fg-2">+{n - 12}</span>{/if}
              </span>
            {/if}
          </span>
          {#if lost}
            <span class="absolute -right-2 -top-2 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold">Kalah</span>
          {:else if p.place && (p.count === 0 || v.phase === 'over')}
            <span class="absolute -right-2 -top-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">{p.count === 0 ? 'Selamat' : 'Peringkat'} #{p.place}</span>
          {:else if v.passed.includes(p.id)}
            <span class="absolute -right-2 -top-2 rounded-full bg-slate-500 px-2 py-0.5 text-[10px] font-bold text-white">Lewat</span>
          {/if}
        </div>
      {/each}
    </div>

    <!-- meja -->
    <div data-theme="dark" class="relative flex min-h-56 items-center gap-4 short:min-h-44 overflow-hidden rounded-3xl border-4 border-emerald-900 px-3 py-6 short:py-2 sm:gap-8 sm:px-6"
      style="background:radial-gradient(ellipse at center,#15803d 0%,#14532d 60%,#0b3a20 100%)">
      <!-- tumpukan cangkulan -->
      <button class="relative shrink-0 transition enabled:hover:-translate-y-1 disabled:cursor-default {v.must_dig ? 'animate-pulse' : ''}" disabled={!v.must_dig}
        onclick={() => act({ a: 'dig' })} aria-label="Tumpukan cangkulan, {v.stock} kartu">
        {#if v.stock > 2}<span class="absolute left-1.5 top-1.5"><PlayCard class="w-14 sm:w-20" /></span>{/if}
        {#if v.stock > 1}<span class="absolute left-0.5 top-0.5"><PlayCard class="w-14 sm:w-20" /></span>{/if}
        <!-- kartu atas selalu ada (tak terlihat saat habis) supaya kartu cangkulan terakhir tetap bisa terbang -->
        <span class="relative block {v.stock ? '' : 'invisible'}" bind:this={stockEl}><PlayCard class="w-14 sm:w-20" /></span>
        {#if !v.stock}
          <span class="absolute inset-0 grid place-items-center rounded-[10%] border-2 border-dashed border-tint/25 text-[10px] text-white/50">Habis</span>
        {/if}
        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2 text-xs text-white tabular-nums">{v.stock}</span>
      </button>

      <!-- meja: kartu yang dimainkan -->
      <div class="flex min-w-0 flex-1 flex-col items-center gap-3">
        {#if v.lead !== null}
          <span class="flex items-center gap-2 rounded-full bg-shade/30 px-3 py-1 text-sm font-bold">
            <span class="text-2xl leading-none {red(v.lead) ? 'text-rose-400' : 'text-white'}">{SUIT_CH[v.lead]}</span>Ikuti: {@render suitTag(v.lead)}
          </span>
        {:else if v.phase === 'play'}
          <span class="text-sm text-white/70">{v.cur === me ? 'Kamu' : nameOf(v.cur)} membuka meja</span>
        {/if}
        <div class="flex flex-wrap items-end justify-center gap-2 sm:gap-3">
          {#each v.trick as t, k (t.by)}
            {@const won = v.phase === 'trick' && t.by === v.win}
            <div class="pop flex flex-col items-center gap-1">
              <span class="relative block rounded-[10%] transition {won ? 'scale-110 ring-4 ring-amber-300' : k === 0 ? 'ring-2 ring-white/70' : ''}">
                <PlayCard card={t.card} class="w-12 sm:w-16" />
                {#if won}<span class="absolute -right-2 -top-3 text-lg">👑</span>{/if}
              </span>
              <span class="flex max-w-16 items-center gap-0.5 text-[11px] {won ? 'font-bold text-amber-200' : 'text-white/80'}">
                <span>{avatarOf(t.by)}</span><span class="truncate">{t.by === me ? 'Kamu' : nameOf(t.by)}</span>
              </span>
              {#if k === 0}<span class="-mt-1 text-[10px] text-white/75">pembuka</span>{/if}
            </div>
          {/each}
          {#each v.passed as id (id)}
            <div class="flex flex-col items-center gap-1 opacity-70">
              <span class="grid aspect-[5/7] w-12 place-items-center rounded-[10%] border-2 border-dashed border-tint/40 text-[10px] font-bold sm:w-16">Lewat</span>
              <span class="flex max-w-16 items-center gap-0.5 text-[11px] text-white/80"><span>{avatarOf(id)}</span><span class="truncate">{id === me ? 'Kamu' : nameOf(id)}</span></span>
            </div>
          {/each}
        </div>
      </div>
    </div>

    <!-- status & aksi -->
    <div class="card relative flex min-h-[8.5rem] max-sm:min-h-24 max-sm:!p-3 short:min-h-20 short:gap-2 short:!py-2.5 flex-col items-center justify-center gap-3 !p-4 text-center {mine ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        {#if v.goal === 'loser' && v.loser}
          <h2 class="text-2xl font-bold">Kalah: {avatarOf(v.loser)} {nameOf(v.loser)}</h2>
        {:else if v.ranking?.[0]}
          <h2 class="text-2xl font-bold">🏆 {nameOf(v.ranking[0].id)} menang!</h2>
        {/if}
        <ol class="flex w-full max-w-sm flex-col gap-1 text-left">
          {#each v.ranking ?? [] as r (r.id)}
            {@const lost = r.id === v.loser}
            <li class="flex items-center gap-2 rounded-xl px-3 py-1.5 {lost ? 'bg-rose-500/20 text-rose-200' : r.place === 1 ? 'bg-amber-300/15' : 'bg-tint/5'}">
              <b class="w-7 tabular-nums">#{r.place}</b><span>{avatarOf(r.id)}</span>
              <span class="flex-1 truncate">{nameOf(r.id)}{r.id === me ? ' (kamu)' : ''}</span>
              <span class="text-xs text-muted">{r.count ? `${r.count} kartu` : 'selamat'}</span>
              <b class="w-12 text-right text-sm">+{r.pts}</b>
            </li>
          {/each}
        </ol>
      {:else if v.phase === 'trick'}
        <p class="text-lg font-bold">{v.win === me ? 'Kamu' : nameOf(v.win)} memenangkan meja{winCard ? ` dengan ${cardLabel(winCard.card)}` : ''}!</p>
        {#if v.passed.length}<p class="text-sm text-muted">Kartu meja dibagikan ke yang lewat: {v.passed.map((id) => (id === me ? 'kamu' : nameOf(id))).join(', ')}</p>{/if}
      {:else if mine && v.must_dig}
        <p class="font-bold">Kamu tidak punya {@render suitTag(v.lead, 'font-bold')}. Mencangkul sampai dapat!</p>
        <button class="btn flex items-center gap-2 bg-gradient-to-r from-amber-500 to-lime-500 px-6 py-3 text-xl font-black text-ink shadow-lg shadow-lime-500/30 hover:brightness-110"
          onclick={() => act({ a: 'dig' })}>{@render hoe('size-7')}Cangkul!</button>
      {:else if mine}
        <p class="font-bold">
          {#if leading}Giliranmu membuka meja! Mainkan kartu apa saja.
          {:else}Giliranmu! Mainkan kartu {@render suitTag(v.lead, 'font-bold')}.{/if}
        </p>
      {:else if meP && meP.count === 0}
        <p class="text-emerald-300">Kamu selamat (urutan {meP.place}). Tonton sisanya!</p>
      {:else}
        <p class="text-muted">Giliran {avatarOf(v.cur)} {nameOf(v.cur)}{leading ? ' membuka meja' : ''}</p>
      {/if}
    </div>

    <!-- tanganku -->
    {#if meP}
      <div class="card relative !p-3 {mine ? 'my-turn-soft' : ''}">
        <div class="mb-2 flex items-center justify-between text-sm">
          <b>Kartumu ({hand.length - Object.keys(hidden).length})</b>
          {#if meP.place && meP.count === 0}<span class="rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-bold">Selamat #{meP.place}</span>{/if}
        </div>
        <div class="flex min-h-20 flex-wrap justify-center gap-1.5 pt-3 sm:gap-2" bind:this={handEl}>
          {#each hand as c, i (key(c))}
            {@const can = v.playable.includes(i)}
            <button data-card={key(c)} class="rounded-[10%] transition {hidden[key(c)] ? 'invisible' : ''} {can ? '-translate-y-2 cursor-pointer hover:-translate-y-4' : mine ? 'opacity-40 saturate-50' : ''}"
              disabled={!can} onclick={() => act({ a: 'play', i })} aria-label="Kartu {cardLabel(c)}{can ? ', bisa dimainkan' : ''}">
              <PlayCard card={c} class={hand.length > 14 ? 'w-11 sm:w-14' : 'w-[3.4rem] sm:w-[4.5rem]'} />
            </button>
          {:else}
            <p class="text-sm text-muted">Kartumu habis.</p>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <aside class="sisi flex flex-col gap-3">
    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Pemain</h3>
      {#each v.players as p (p.id)}
        <div class="flex items-center gap-2 py-1 {p.id === v.cur && live ? 'text-amber-300' : ''}">
          <span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
          {#if p.place && p.count === 0}<span class="text-xs text-emerald-300">Selamat #{p.place}</span>{/if}
          <span class="w-14 text-right text-xs text-muted">{p.count - held(p.id)} kartu</span>
        </div>
      {/each}
    </div>
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Tiap pemain dapat 7 kartu, sisanya jadi tumpukan cangkulan. Urutan dalam satu jenis: A tertinggi, lalu K, Q, J, 10 sampai 2. Tidak ada kartu truf.</li>
        <li>Pemimpin meja membuka kartu apa saja. Pemain berikutnya wajib mengikuti jenis kartu pembuka (♠ ♥ ♦ ♣), kartu mana saja dari jenis itu.</li>
        <li>Tidak punya jenisnya? Mencangkul: ambil kartu dari tumpukan satu per satu sampai dapat jenis itu, lalu mainkan.</li>
        <li>Tumpukan habis dan tetap tidak bisa mengikuti: kamu lewat dan mengambil semua kartu di meja. Kalau yang lewat lebih dari satu, kartu meja dibagi bergiliran mulai dari yang lewat pertama.</li>
        <li>Kartu tertinggi dari jenis pembuka memenangkan meja dan membuka meja berikutnya. Kartu meja lalu dibuang.</li>
        <li>Kartu habis = selamat. Kalau pemenang meja sudah selamat, pemain berikutnya yang masih pegang kartu yang membuka.</li>
        {#if v.goal === 'winner'}
          <li>Cari pemenang: game selesai saat ada yang kartunya habis duluan. Sisanya diurutkan dari kartu paling sedikit.</li>
        {:else}
          <li>Cari yang kalah: main terus sampai tersisa satu pemain yang masih pegang kartu. Dia kalah.</li>
        {/if}
        <li>Kalau tumpukan sudah habis dan kartu berputar 100 meja tanpa ada yang selamat, permainan dihentikan dan pemain diurutkan dari sisa kartu paling sedikit (kartu terbanyak kalah).</li>
        <li>Waktu habis: kartu terendah dari jenis yang diikuti dimainkan otomatis (mencangkul dulu kalau perlu).</li>
      </ul>
    </Rules>
  </aside>
</div>
