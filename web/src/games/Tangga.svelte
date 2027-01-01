<script>
  import Rules from '../lib/Rules.svelte'
  import { untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import TCard from '../lib/TCard.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  const RAW = import.meta.glob('../assets/tangga/{step,ok}.svg', { eager: true, query: '?raw', import: 'default' })
  const icon = (n) => RAW[`../assets/tangga/${n}.svg`] ?? ''
  const CNAME = ['Merah', 'Kuning', 'Hijau', 'Biru']
  // [jenis, jumlah] per tahap: s = kumpulan angka sama, r = urutan, c = satu warna
  const PHASES = [[['s', 3], ['s', 3]], [['s', 3], ['r', 4]], [['s', 4], ['r', 4]], [['r', 7]], [['r', 8]], [['r', 9]], [['s', 4], ['s', 4]], [['c', 7]], [['s', 5], ['s', 2]], [['s', 5], ['s', 3]]]
  const reqText = ([k, n]) => (k === 's' ? `kumpulan ${n}` : k === 'r' ? `urutan ${n}` : `${n} kartu satu warna`)
  const phaseText = (t) => (t > 10 ? 'selesai' : PHASES[t - 1].map(reqText).join(' + '))
  const groupName = (g) => (g.k === 'set' ? `Kumpulan ${g.val}` : g.k === 'run' ? `Urutan ${g.lo}-${g.hi}` : `Warna ${CNAME[g.val]}`)
  const cardName = (c) => (c.n === 0 ? 'Bebas' : c.n === 13 ? 'Lewati' : `${c.n} ${CNAME[c.c]}`)

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let mine = $derived(v.cur === me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let others = $derived(v.players.filter((p) => p.id !== me))
  let hand = $derived(v.hand ?? [])
  let live = $derived(v.phase === 'draw' || v.phase === 'play')

  // urutan tampilan tangan (indeks asli tetap dipakai untuk aksi)
  let sortBy = $state('num')
  let order = $derived(hand.map((c, i) => i).sort((a, b) => {
    const x = hand[a], y = hand[b], k = (c) => (c.n === 0 ? 100 : c.n === 13 ? 101 : c.n)
    return sortBy === 'num' ? k(x) - k(y) || x.c - y.c : (x.n === 0 || x.n === 13 ? 9 : x.c) - (y.n === 0 || y.n === 13 ? 9 : y.c) || k(x) - k(y)
  }))
  let sel = $state(null)
  $effect(() => { v.seq; if (sel !== null && (sel >= hand.length || !mine || v.phase !== 'play')) sel = null })
  let selCard = $derived(sel === null ? null : hand[sel])
  let hitFor = $derived(sel === null ? [] : v.hits.filter((h) => h[0] === sel))
  const canHit = (pid, gi) => hitFor.some((h) => h[1] === pid && h[2] === gi)
  const hittable = (i) => v.hits.some((h) => h[0] === i)

  function tapCard(i) { if (mine && v.phase === 'play') sel = sel === i ? null : i }
  function hit(pid, gi) { if (canHit(pid, gi)) { act({ a: 'hit', i: sel, p: pid, g: gi }); sel = null } }
  function discard(to) { act({ a: 'discard', i: sel, ...(to ? { to } : {}) }); sel = null }

  // ---- animasi kartu terbang: pembagian awal & ambil kartu ----
  let deckEl = $state(), pileEl = $state(), handEl = $state()
  let hold = $state({})
  const held = (id) => hold[id] ?? 0
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  function land(id) { hold[id] = Math.max(0, held(id) - 1) }
  function fly(id, delay, fromPile = false) {
    hold[id] = held(id) + 1
    setTimeout(() => {
      const src = (fromPile ? pileEl : deckEl)?.firstElementChild
      const dst = id === me ? handEl?.querySelector(`[data-i="${hand.length - held(id)}"]`) : document.querySelector(`[data-pid="${id}"]`)
      if (!src || !dst) return land(id)
      sfx('card')
      const f = src.getBoundingClientRect(), t = dst.getBoundingClientRect()
      const w = id === me ? t.width : 30
      const el = src.cloneNode(true)
      Object.assign(el.style, { position: 'fixed', left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, margin: 0, zIndex: 60, pointerEvents: 'none' })
      document.body.append(el)
      const dx = t.left + t.width / 2 - (f.left + f.width / 2), dy = t.top + t.height / 2 - (f.top + f.height / 2)
      el.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${w / f.width}) rotate(${calm ? 0 : Math.round(Math.random() * 30 - 15)}deg)` }],
        { duration: calm ? 300 : 420, easing: 'cubic-bezier(.3,.7,.4,1)' }).finished.finally(() => { el.remove(); land(id) })
    }, delay)
  }
  let prev = null
  $effect(() => {
    const seq = v.seq, phase = v.phase, left = v.left_ms, pile = v.pile
    const counts = Object.fromEntries(v.players.map((p) => [p.id, p.count]))
    untrack(() => {
      if (phase === 'deal' && (!prev || prev.phase !== 'deal')) {
        hold = {}
        const ids = v.players.map((p) => p.id), total = ids.length * 10
        const gap = Math.max(12, (left - 500) / total)
        for (let r = 0; r < 10; r++) ids.forEach((id, k) => fly(id, (r * ids.length + k) * gap))
      } else if (prev && phase !== 'deal') {
        // ambil 1 kartu (dari tumpukan atau buangan)
        for (const [id, c] of Object.entries(counts)) if (c === (prev.counts[id] ?? c) + 1) fly(+id, 0, pile < prev.pile)
        if (Object.entries(counts).some(([id, c]) => c < (prev.counts[id] ?? c))) sfx('play')
      }
      prev = { seq, phase, counts, pile }
    })
  })

  let ranking = $derived([...v.players].sort((a, b) => b.tahap - a.tahap || a.score - b.score))
  let roundOf = $derived(Object.fromEntries((v.round_res?.players ?? []).map((r) => [r.id, r])))
</script>

{#snippet badge(p)}
  <span class="flex items-center gap-0.5 rounded-full bg-violet-500/30 px-1.5 text-[11px] font-bold text-violet-100"
    title="Sedang mengerjakan tahap {p.tahap}"><span class="size-3.5 [&>svg]:size-full">{@html icon('step')}</span>{p.tahap > v.goal ? 'Selesai' : `Tahap ${p.tahap}`}</span>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      <span class="chip font-bold">Ronde {v.round}</span>
      <span class="chip">Menang di tahap {v.goal}</span>
      <div class="min-w-32 flex-1 {live ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    </div>

    <!-- lawan -->
    <div class="flex flex-wrap justify-center gap-2">
      {#each others as p (p.id)}
        {@const turn = p.id === v.cur && live}
        <div data-pid={p.id} class="relative flex min-w-0 max-w-48 flex-1 basis-24 items-center gap-2 rounded-2xl border-2 px-2 py-1.5 transition sm:min-w-36 sm:flex-none sm:px-3 sm:py-2
          {turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.35)]' : 'border-tint/10 bg-tint/5'}">
          <span class="hidden size-10 shrink-0 place-items-center rounded-full bg-tint/10 text-xl sm:grid">{avatarOf(p.id)}</span>
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="truncate text-sm font-semibold"><span class="sm:hidden">{avatarOf(p.id)} </span>{p.name}</span>
            <span class="flex flex-wrap items-center gap-1 text-xs text-fg-2">{@render badge(p)}<span>{p.count - held(p.id)} kartu</span></span>
          </span>
          {#if p.laid.length}<span class="absolute -right-1.5 -top-1.5 size-5 text-emerald-400 [&>svg]:size-full" title="Tahap sudah turun">{@html icon('ok')}</span>{/if}
          {#if p.pending}<span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold">akan dilewati</span>{/if}
        </div>
      {/each}
    </div>

    <!-- meja: tumpukan & buangan -->
    <div class="flex items-center justify-center gap-8 rounded-3xl border-2 border-tint/10 py-5 short:py-2 sm:gap-12"
      style="background:radial-gradient(ellipse at center,#4c1d9555,transparent 70%),repeating-linear-gradient(45deg,#ffffff06 0 12px,transparent 12px 24px)">
      <button bind:this={deckEl} class="relative transition enabled:hover:-translate-y-1 enabled:animate-pulse disabled:cursor-default" disabled={!(mine && v.phase === 'draw')}
        onclick={() => act({ a: 'draw', from: 'deck' })} aria-label="Ambil dari tumpukan">
        <TCard class="w-16 sm:w-20" />
        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2 text-xs text-white tabular-nums">{v.deck}</span>
      </button>
      <button bind:this={pileEl} class="relative transition enabled:hover:-translate-y-1 disabled:cursor-default" disabled={!v.can_pile}
        onclick={() => act({ a: 'draw', from: 'pile' })} aria-label="Ambil kartu buangan {v.top ? cardName(v.top) : ''}">
        {#key v.pile}{#if v.top}<span class="pop block rotate-[4deg]"><TCard card={v.top} class="w-16 sm:w-20" /></span>{:else}<span class="block aspect-[2/3] w-16 rounded-xl border-2 border-dashed border-tint/20 sm:w-20"></span>{/if}{/key}
        {#if v.can_pile}<span class="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-300 px-2 text-[10px] font-bold text-ink">ambil</span>{/if}
      </button>
    </div>

    <!-- status & aksi -->
    <!-- tinggi minimum tetap supaya tangan di bawahnya tidak naik-turun -->
    <div class="card relative flex min-h-[10.5rem] max-sm:min-h-24 max-sm:!p-3 short:min-h-24 short:gap-2 short:!py-2.5 flex-col items-center justify-center gap-3 !p-4 text-center {mine && live ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        <h2 class="text-2xl font-bold">{v.winners.map((w) => `${avatarOf(w)} ${nameOf(w)}`).join(' & ')} menang!</h2>
        <div class="flex w-full max-w-md flex-col gap-1">
          {#each ranking as p, i (p.id)}
            <div class="flex items-center gap-2 rounded-xl px-2 py-1.5 {v.winners.includes(p.id) ? 'bg-amber-300/20' : 'bg-tint/5'}">
              <b class="w-5">{i + 1}</b><span>{avatarOf(p.id)}</span><span class="flex-1 truncate text-left">{p.name}</span>{@render badge(p)}<span class="w-16 text-right text-sm text-fg-2">{p.score} poin</span>
            </div>
          {/each}
        </div>
      {:else if v.phase === 'round'}
        <h2 class="text-xl font-bold">{avatarOf(v.round_res.id)} {nameOf(v.round_res.id)} menghabiskan kartu!</h2>
        <div class="flex w-full flex-col gap-1.5 text-left">
          {#each v.players as p (p.id)}
            {@const r = roundOf[p.id]}
            <div class="flex flex-wrap items-center gap-2 rounded-xl bg-tint/5 px-2 py-1.5 text-sm">
              <span class="w-28 truncate">{avatarOf(p.id)} {p.name}</span>
              <span class="rounded-full px-2 text-xs font-bold {r?.up ? 'bg-emerald-500/30 text-emerald-200' : 'bg-tint/10 text-muted'}">{r?.up ? `naik ke tahap ${p.tahap}` : `ulang tahap ${p.tahap}`}</span>
              <span class="text-xs text-muted">+{r?.pts ?? 0} poin</span>
              <span class="flex flex-1 justify-end gap-0.5 overflow-x-auto">{#each r?.cards ?? [] as c}<TCard card={c} class="w-6" />{/each}</span>
            </div>
          {/each}
        </div>
        <p class="text-sm text-muted">Ronde berikutnya segera dimulai…</p>
      {:else if v.phase === 'deal'}
        <p class="animate-pulse text-lg font-bold">Membagikan kartu…</p>
      {:else if mine}
        {#if v.phase === 'draw'}
          <p class="text-lg font-bold">Giliranmu! Ambil kartu dari tumpukan{v.can_pile ? ' atau kartu buangan' : ''}.</p>
        {:else if selCard}
          <p class="font-bold">Kartu dipilih: {cardName(selCard)}</p>
          {#if hitFor.length}<p class="text-sm text-emerald-300">Ketuk tahap yang menyala di meja untuk menempelkannya.</p>{/if}
          {#if selCard.n === 13}
            {#if v.skip_to.length}
              <p class="text-sm text-fg-2">Lewati siapa?</p>
              <div class="flex flex-wrap justify-center gap-2">{#each v.skip_to as t}<button class="btn-ghost !py-2" onclick={() => discard(t)}>{avatarOf(t)} {nameOf(t)}</button>{/each}</div>
            {:else}<button class="btn-ghost" onclick={() => discard()}>Buang (tidak ada yang bisa dilewati)</button>{/if}
          {:else}
            <button class="btn-ghost" onclick={() => discard()}>Buang kartu ini dan akhiri giliran</button>
          {/if}
        {:else}
          <p class="font-bold">{meP?.laid.length ? 'Tempel kartu ke tahap mana pun, lalu buang 1 kartu.' : 'Turunkan tahapmu kalau sudah lengkap, lalu buang 1 kartu.'}</p>
          <p class="text-sm text-muted">Pilih kartu di tanganmu untuk dibuang{meP?.laid.length ? ' atau ditempel' : ''}.</p>
        {/if}
        {#if v.can_lay}
          <button class="btn-primary animate-pulse text-lg" onclick={() => act({ a: 'lay' })}>Turunkan tahap {meP.tahap}!</button>
        {/if}
      {:else}
        <p class="text-muted">Giliran {avatarOf(v.cur)} {nameOf(v.cur)}…</p>
      {/if}
    </div>

    <!-- tanganku -->
    {#if meP}
      <div class="card relative !p-3 {mine && live ? 'my-turn-soft' : ''}">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <b class="flex items-center gap-1.5">{@render badge(meP)} {phaseText(meP.tahap)}{#if meP.laid.length}<span class="text-emerald-300">· sudah turun</span>{/if}</b>
          <span class="flex items-center gap-2 text-muted">
            {hand.length - held(me)} kartu · {meP.score} poin
            <button class="chip !py-0.5 text-xs hover:bg-tint/20" onclick={() => (sortBy = sortBy === 'num' ? 'color' : 'num')}>Urut: {sortBy === 'num' ? 'angka' : 'warna'}</button>
          </span>
        </div>
        <div class="flex flex-wrap justify-center gap-1.5 pt-3 sm:gap-2" bind:this={handEl}>
          {#each order as i (i + ':' + hand[i].n + ':' + hand[i].c)}
            {@const c = hand[i]}
            <button data-i={i} class="relative rounded-[11%] transition {i >= hand.length - held(me) ? 'invisible' : ''} {sel === i ? '-translate-y-4 ring-4 ring-amber-300' : mine && v.phase === 'play' ? 'hover:-translate-y-2' : ''}"
              disabled={!(mine && v.phase === 'play')} onclick={() => tapCard(i)} aria-label="Kartu {cardName(c)}{sel === i ? ', dipilih' : ''}">
              <TCard card={c} class={hand.length > 14 ? 'w-11 sm:w-14' : 'w-14 sm:w-[4.5rem]'} />
              {#if hittable(i)}<span class="absolute -right-1 -top-1 size-3 rounded-full border-2 border-ink bg-emerald-400" title="Bisa ditempel"></span>{/if}
            </button>
          {/each}
        </div>
      </div>
    {/if}
    <!-- tahap yang sudah diturunkan (di bawah tangan supaya tangan tidak terdorong saat ada yang turun) -->
    {#if v.players.some((p) => p.laid.length)}
      <div class="card flex flex-col gap-2 !p-3">
        <h3 class="text-sm font-bold">Tahap di meja</h3>
        {#each v.players.filter((p) => p.laid.length) as p (p.id)}
          <div class="flex flex-wrap items-center gap-2">
            <span class="w-24 shrink-0 truncate text-sm">{avatarOf(p.id)} {p.id === me ? 'Kamu' : p.name}</span>
            {#each p.laid as g, gi}
              {@const ok = canHit(p.id, gi)}
              <button class="flex flex-col items-start gap-1 rounded-xl border-2 p-1.5 transition {ok ? 'animate-pulse border-emerald-400 bg-emerald-400/15' : 'border-tint/10 bg-shade/20'}"
                disabled={!ok} onclick={() => hit(p.id, gi)} aria-label="{groupName(g)} milik {p.name}{ok ? ', tempel di sini' : ''}">
                <span class="text-[11px] text-fg-2">{groupName(g)}</span>
                <span class="flex -space-x-3">{#each g.cards as c}<TCard card={c} class="w-8" />{/each}</span>
              </button>
            {/each}
          </div>
        {/each}
      </div>
    {/if}

  </div>

  <aside class="sisi flex flex-col gap-3">
    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Klasemen</h3>
      {#each ranking as p (p.id)}
        <div class="flex items-center gap-2 py-1 {p.id === v.cur && live ? 'text-amber-300' : ''}">
          <span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
          {@render badge(p)}<b class="w-12 text-right text-sm">{p.score}</b>
        </div>
      {/each}
      <p class="mt-1 text-[11px] text-faint">Angka kanan = poin penalti (makin kecil makin baik).</p>
    </div>
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ol class="mt-2 list-decimal space-y-0.5 pl-5">{#each PHASES.slice(0, v.goal) as _, t}<li class={meP?.tahap === t + 1 ? 'font-bold text-amber-300' : ''}>{phaseText(t + 1)}</li>{/each}</ol>
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Kumpulan = kartu angka sama (warna bebas). Urutan = angka berurutan (warna bebas, 1 sampai 12, tidak memutar). Satu warna = kartu warna sama (angka bebas).</li>
        <li>Giliran: ambil 1 kartu dari tumpukan atau buangan teratas, turunkan tahap kalau lengkap (sekali per ronde), tempel kartu, lalu buang 1 kartu.</li>
        <li>Setelah tahapmu turun, kamu boleh menempel kartu ke tahap siapa pun yang cocok, termasuk menyambung urutan di kedua ujung.</li>
        <li>Bebas menggantikan angka atau warna apa pun; setiap grup harus punya minimal satu kartu angka. Lewati: buang untuk melewati giliran pemain pilihanmu, tidak bisa diambil dari buangan, tidak bisa dipakai di tahap, dan tidak boleh mengenai pemain yang sama dua giliran berturut-turut.</li>
        <li>Ronde selesai saat ada yang kartunya habis. Yang sudah menurunkan tahap naik ke tahap berikutnya, yang belum mengulang.</li>
        <li>Poin penalti sisa kartu: 1-9 = 5, 10-12 = 10, Lewati = 15, Bebas = 25. Yang pertama menyelesaikan tahap {v.goal} menang; kalau bersamaan, poin terkecil menang.</li>
      </ul>
    </Rules>
  </aside>
</div>
