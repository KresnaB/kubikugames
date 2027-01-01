<script module>
  // cap Bohong/Jujur dari desainer (glob: aman walau file belum ada -> lencana teks)
  const STAMP = import.meta.glob('../assets/cards/stamp-*.svg', { eager: true, query: '?url', import: 'default' })
  const stampOf = (k) => STAMP[`../assets/cards/stamp-${k}.svg`]
</script>

<script>
  import { untrack } from 'svelte'
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import HIcon from '../lib/HIcon.svelte'
  import PlayCard, { rankStr, cardLabel } from '../lib/PlayCard.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let hand = $derived(v.hand ?? [])
  let others = $derived(v.players.filter((p) => p.id !== me))
  let myTurn = $derived(v.phase === 'play' && v.cur === me)
  let canCall = $derived(!!meP && v.phase === 'call' && v.last && v.last.by !== me)
  let live = $derived(v.phase === 'play' || v.phase === 'call')

  // ---- pilihan kartu (indeks di tangan; maks 4) ----
  let sel = $state([])
  $effect(() => { v.seq; v.phase; myTurn; sel = [] })
  function toggle(i) {
    if (sel.includes(i)) sel = sel.filter((x) => x !== i)
    else if (sel.length < 4) sel = [...sel, i]
  }

  // ---- animasi kartu terbang ----
  let pileEl = $state(), handEl = $state(), backEl = $state()
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const rot = () => (calm ? 0 : Math.round(Math.random() * 40 - 20))
  // klon `tpl` berangkat dari tengah `from` (elemen atau DOMRect) ke tengah elemen `to`
  function fly(from, to, tpl, delay = 0) {
    setTimeout(() => {
      if (!from || (from instanceof Element && !from.isConnected) || !to?.isConnected || !tpl) return
      const f = from instanceof Element ? from.getBoundingClientRect() : from, t = to.getBoundingClientRect(), s = tpl.getBoundingClientRect()
      const w = s.width || 64, h = s.height || 90
      const el = tpl.cloneNode(true)
      Object.assign(el.style, { position: 'fixed', left: `${f.left + f.width / 2 - w / 2}px`, top: `${f.top + f.height / 2 - h / 2}px`, width: `${w}px`, margin: 0, zIndex: 60, pointerEvents: 'none' })
      document.body.append(el)
      const dx = t.left + t.width / 2 - (f.left + f.width / 2), dy = t.top + t.height / 2 - (f.top + f.height / 2)
      const sc = Math.min(1.2, Math.max(0.3, Math.min(t.width, 80) / w))
      el.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${rot()}deg)` }],
        { duration: calm ? 280 : 460, easing: 'cubic-bezier(.3,.7,.4,1)' }).finished.finally(() => el.remove())
    }, delay)
  }
  const spot = (id) => (id === me ? handEl : document.querySelector(`[data-pid="${id}"]`))

  let flewMine = false
  function play() {
    if (!sel.length) return
    // kartu yang dipilih terbang ke tumpukan (tertutup)
    // posisi diambil sekarang: tangan sudah berubah saat kartu berikutnya berangkat
    sel.map((i) => handEl?.children[i]?.getBoundingClientRect()).forEach((r, k) => fly(r, pileEl, backEl, k * 70))
    flewMine = true
    act({ a: 'play', idx: [...sel] })
    sel = []
  }

  // tumpukan tetap terlihat sebentar saat kartu dibuka, lalu terbang ke yang mengambil
  let pileGone = $state(true)
  let pileCount = $derived(v.phase === 'reveal' && !pileGone ? v.reveal?.took ?? 0 : v.pile)

  let prev = null
  $effect(() => {
    const s = { seq: v.seq, phase: v.phase, cur: v.cur, last: v.last, reveal: v.reveal, winner: v.winner }
    untrack(() => {
      if (prev && s.phase === 'call' && prev.phase !== 'call' && s.last) {
        sfx('card')
        if (s.last.by !== me) for (let k = 0; k < s.last.count; k++) fly(spot(s.last.by), pileEl, backEl, k * 90)
        else if (!flewMine) for (let k = 0; k < s.last.count; k++) fly(handEl, pileEl, backEl, k * 90)
        flewMine = false
      }
      if (prev && s.phase === 'reveal' && prev.phase !== 'reveal' && s.reveal) {
        pileGone = false
        const r = s.reveal
        setTimeout(() => sfx(r.lie ? 'hit' : 'coin'), calm ? 0 : 650)
        setTimeout(() => {
          for (let k = 0; k < Math.min(r.took, 10); k++) fly(pileEl, spot(r.taker), backEl, k * 60)
          pileGone = true
        }, 1300)
      }
      if (s.phase !== 'reveal') pileGone = true
      if (prev && s.phase === 'play' && s.cur === me && !(prev.phase === 'play' && prev.cur === me)) sfx('turn')
      if (prev && s.phase === 'over' && prev.phase !== 'over' && meP) sfx(s.winner === me ? 'win' : 'lose')
      prev = s
    })
  })

  // posisi acak tetap untuk tiap kartu di tumpukan berantakan
  const mess = (k) => `transform:translate(${((k * 37) % 22) - 11}px,${((k * 23) % 14) - 7}px) rotate(${((k * 53) % 44) - 22}deg)`
  const handW = $derived(hand.length > 20 ? 'w-11 sm:w-14 short:w-10' : hand.length > 12 ? 'w-12 sm:w-16 short:w-12' : 'w-14 sm:w-[4.5rem]')
</script>

<!-- templat punggung kartu untuk animasi terbang -->
<span class="pointer-events-none fixed -left-[999px] top-0 w-16" aria-hidden="true" bind:this={backEl}><PlayCard class="w-16" /></span>

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      <span class="chip">{v.decks} dek</span>
      <div class="min-w-32 flex-1 {live ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    </div>

    <!-- lawan -->
    <div class="flex flex-wrap justify-center gap-2">
      {#each others as p (p.id)}
        {@const turn = p.id === v.cur && live}
        <div data-pid={p.id} class="relative flex min-w-28 items-center gap-2 rounded-2xl border-2 px-3 py-2 max-sm:min-w-0 max-sm:basis-[31%] max-sm:gap-1.5 max-sm:px-1.5 max-sm:py-1.5 short:gap-1 short:px-1.5 transition
          {turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.35)]' : 'border-tint/10 bg-tint/5'}
          {v.reveal && v.phase === 'reveal' && v.reveal.taker === p.id ? 'shake' : ''}">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-tint/10 text-xl max-sm:size-7 max-sm:text-base">{avatarOf(p.id)}</span>
          <span class="flex min-w-0 flex-col">
            <span class="max-w-28 truncate text-sm font-semibold">{p.name}</span>
            <span class="flex items-center gap-1 text-xs text-fg-2"><HIcon name="cards" class="size-3.5" />{p.count} kartu</span>
            {#if p.count > 0}
              {@const n = Math.min(p.count, 12)}
              <span class="mt-1 flex h-7 items-end pl-1 max-sm:hidden" aria-hidden="true">
                {#each { length: n } as _, k}
                  <span class="block origin-bottom {k ? (n > 7 ? '-ml-2 short:-ml-3' : '-ml-1') : ''}" style="transform:rotate({(k - (n - 1) / 2) * 5}deg)"><PlayCard class="w-[1.1rem]" /></span>
                {/each}
                {#if p.count > 12}<span class="ml-1 text-[10px] font-bold text-fg-2">+{p.count - 12}</span>{/if}
              </span>
            {/if}
          </span>
          {#if p.done}<HIcon name="trophy" class="absolute -right-2 -top-2 size-6 text-amber-300" />{/if}
        </div>
      {/each}
    </div>

    <!-- meja -->
    <div class="relative flex min-h-[15rem] max-sm:min-h-40 max-sm:gap-2 max-sm:py-3 short:min-h-40 short:gap-2 short:!py-2 flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl border-4 border-rose-400/40 px-3 py-6"
      style="background:radial-gradient(ellipse at center,#f43f5e33,transparent 70%),repeating-linear-gradient(45deg,#ffffff06 0 12px,transparent 12px 24px)">
      <div class="flex items-center justify-center gap-6 sm:gap-12">
        <!-- angka wajib -->
        <div class="flex flex-col items-center rounded-2xl border-2 border-amber-300 bg-amber-300/15 px-4 py-2 shadow-[0_0_24px_rgba(250,204,21,.25)]">
          <span class="text-xs font-bold uppercase tracking-wider text-amber-200">Wajib</span>
          {#key v.rank}<span class="pop block text-5xl font-black leading-none text-amber-300 sm:text-6xl">{rankStr(v.rank)}</span>{/key}
        </div>
        <!-- tumpukan tertutup -->
        <div class="relative grid h-32 w-24 place-items-center sm:h-36 sm:w-28" bind:this={pileEl}>
          {#if pileCount === 0}
            <span class="grid aspect-[5/7] w-20 place-items-center rounded-[10%] border-2 border-dashed border-tint/20 text-xs text-muted sm:w-24">kosong</span>
          {/if}
          {#each { length: Math.min(pileCount, 14) } as _, k}
            <span class="absolute" style={mess(k)}><PlayCard class="w-20 sm:w-24" /></span>
          {/each}
          {#if pileCount}<span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2 text-xs text-white tabular-nums">{pileCount}</span>{/if}
        </div>
      </div>
      {#if v.last}
        {#key v.seq}
          <p class="rise flex items-center gap-1.5 rounded-full bg-shade/30 px-4 py-1.5 text-lg font-bold">
            <span>{avatarOf(v.last.by)}</span>{nameOf(v.last.by)}: <span class="text-amber-300">{v.last.count} × {rankStr(v.last.rank)}</span>
          </p>
        {/key}
      {/if}

      <!-- kartu dibuka -->
      {#if v.reveal && (v.phase === 'reveal' || v.phase === 'over')}
        {@const r = v.reveal}
        {@const stamp = stampOf(r.lie ? 'bohong' : 'jujur')}
        <div data-theme="dark" class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/75 p-3 text-center backdrop-blur-[2px]">
          <p class="text-sm text-fg-2">{nameOf(r.by)} menuduh {nameOf(r.of)} bohong!</p>
          <div class="flex flex-wrap justify-center gap-2" style="perspective:800px">
            {#each r.cards as c, k (k + ':' + c.r + ':' + c.s)}
              <span class="flip relative block rounded-[10%] {c.r === v.last?.rank ? 'ring-4 ring-emerald-400' : 'ring-4 ring-rose-500'}" style="animation-delay:{k * 120}ms">
                <span class="face block"><PlayCard card={c} class="w-14 sm:w-16" /></span>
                <span class="back absolute inset-0"><PlayCard class="w-14 sm:w-16" /></span>
              </span>
            {/each}
          </div>
          <span class="slam pointer-events-none block">
              {#if stamp}<img src={stamp} alt={r.lie ? 'Bohong!' : 'Jujur!'} class="max-h-20 w-32 object-contain sm:w-44" draggable="false" />
              {:else}<span class="block whitespace-nowrap rounded-xl border-4 px-3 py-1 text-3xl font-black uppercase tracking-wider shadow-xl sm:text-4xl
                {r.lie ? 'border-rose-500 bg-rose-500/20 text-rose-400' : 'border-emerald-400 bg-emerald-400/20 text-emerald-300'}">{r.lie ? 'Bohong!' : 'Jujur!'}</span>{/if}
          </span>
          <p class="rise text-base font-bold" style="animation-delay:.8s">
            {#if r.lie}{nameOf(r.of)} ketahuan bohong, ambil {r.took} kartu!{:else}{nameOf(r.of)} jujur! {nameOf(r.by)} ambil {r.took} kartu.{/if}
          </p>
        </div>
      {/if}
    </div>

    <!-- status & aksi -->
    <div class="card relative flex min-h-[8.5rem] max-sm:min-h-24 max-sm:!p-3 short:min-h-20 short:gap-2 short:!py-2.5 flex-col items-center justify-center gap-3 !p-4 text-center {myTurn ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        <h2 class="flex items-center gap-2 text-2xl font-bold"><HIcon name="trophy" class="size-7 text-amber-300" />{v.winner === me ? 'Kamu menang!' : `${nameOf(v.winner)} menang!`}</h2>
        <div class="flex w-full max-w-sm flex-col gap-1 text-left">
          {#each [...v.players].sort((a, b) => a.count - b.count) as p, k (p.id)}
            <div class="flex items-center gap-2 rounded-xl px-3 py-1.5 {p.done ? 'bg-amber-300/15 text-amber-200' : 'bg-tint/5'}">
              <b class="w-5 text-right tabular-nums">{k + 1}</b><span>{avatarOf(p.id)}</span>
              <span class="flex-1 truncate">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
              <span class="flex items-center gap-1 text-sm tabular-nums"><HIcon name="cards" class="size-3.5" />{p.done ? 'habis' : `${p.count} kartu`}</span>
            </div>
          {/each}
        </div>
      {:else if v.phase === 'reveal'}
        <p class="animate-pulse font-bold text-fg-2">Membuka kartu…</p>
      {:else if v.phase === 'call'}
        {#if canCall}
          <p class="text-sm text-fg-2">{nameOf(v.last.by)} mengaku {v.last.count} × {rankStr(v.last.rank)}. Percaya?</p>
          <button class="btn bohong flex items-center gap-2 bg-gradient-to-r from-rose-600 to-red-500 px-10 py-4 text-3xl font-black tracking-wide text-white shadow-lg shadow-rose-600/40"
            onclick={() => act({ a: 'call' })}>Bohong!</button>
        {:else if v.last?.by === me}
          <p class="font-bold">Menunggu, ada yang menuduhmu bohong?</p>
        {:else}
          <p class="text-muted">Pemain lain boleh menuduh {nameOf(v.last?.by)} bohong…</p>
        {/if}
      {:else if myTurn}
        <p class="font-bold">Giliranmu! Pilih 1-4 kartu, akui semuanya sebagai <span class="text-amber-300">{rankStr(v.rank)}</span>.</p>
        <button class="btn-primary text-lg" disabled={!sel.length} onclick={play}>
          {sel.length ? `Buang ${sel.length} kartu, mengaku ${rankStr(v.rank)}` : 'Pilih kartu dulu'}
        </button>
      {:else}
        <p class="text-muted">Giliran {avatarOf(v.cur)} {nameOf(v.cur)} membuang kartu sebagai <b class="text-amber-300">{rankStr(v.rank)}</b></p>
      {/if}
    </div>

    <!-- tanganku -->
    {#if meP}
      <div class="card relative !p-3 {myTurn ? 'my-turn-soft' : ''} {v.reveal && v.phase === 'reveal' && v.reveal.taker === me ? 'shake' : ''}">
        <div class="mb-2 flex items-center justify-between text-sm">
          <b class="flex items-center gap-1.5"><HIcon name="cards" class="size-4" />Kartumu ({hand.length})</b>
          {#if myTurn}<span class="text-muted">dipilih {sel.length}/4</span>{/if}
        </div>
        <div class="flex flex-wrap justify-center gap-1 pt-4 sm:gap-1.5" bind:this={handEl}>
          {#each hand as c, i (i + ':' + c.r + ':' + c.s)}
            {@const on = sel.includes(i)}
            <button class="rounded-[10%] transition {on ? '-translate-y-4 ring-4 ring-amber-300' : myTurn ? 'hover:-translate-y-1.5' : ''} {myTurn && !on && c.r === v.rank ? 'ring-2 ring-emerald-400/70' : ''}"
              disabled={!myTurn} aria-pressed={on} aria-label="Kartu {cardLabel(c)}" onclick={() => toggle(i)}>
              <PlayCard card={c} class={handW} />
            </button>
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
          <span class="flex items-center gap-0.5 text-xs text-muted"><HIcon name="cards" class="size-3.5" />{p.count}</span>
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
        <li>Semua kartu dibagi habis (2 dek kalau lebih dari 6 pemain).</li>
        <li>Angka wajib berurutan: A, 2, 3, ... K, lalu kembali ke A. Angka naik satu setiap kali ada yang membuang, apa pun hasil tuduhannya.</li>
        <li>Di giliranmu buang 1-4 kartu tertutup dan akui semuanya sebagai angka wajib. Kartunya boleh bohong.</li>
        <li>Setelah kartu dibuang, pemain lain (termasuk pemain berikutnya) punya beberapa detik untuk menekan "Bohong!". Tuduhan pertama yang dihitung.</li>
        <li>Kartu dibuka. Ada yang bukan angka itu: pembuang mengambil seluruh tumpukan. Semua jujur: penuduh yang mengambilnya. Giliran lanjut ke pemain setelah pembuang.</li>
        <li>Waktu giliran habis: 1 kartu dibuang otomatis (kartu jujur kalau punya).</li>
        <li>Kartu habis dan lolos dari tuduhan = menang. Ketahuan bohong di kartu terakhir = ambil tumpukan dan lanjut main.</li>
        <li>Poin: pemenang 30, lainnya 20 dikurangi sisa kartu (minimal 0).</li>
      </ul>
    </Rules>
  </aside>
</div>

<style>
  .flip { transform-style: preserve-3d; animation: flip 0.55s cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .face, .back { backface-visibility: hidden; -webkit-backface-visibility: hidden; }
  .back { transform: rotateY(180deg); }
  @keyframes flip { from { transform: rotateY(180deg) } to { transform: rotateY(0) } }
  .slam { transform: rotate(-8deg); animation: slam 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.3) 0.6s both; }
  @keyframes slam {
    0% { transform: scale(2.8) rotate(-30deg); opacity: 0 }
    60% { transform: scale(0.88) rotate(-6deg); opacity: 1 }
    100% { transform: scale(1) rotate(-8deg); opacity: 1 }
  }
  .bohong { animation: bohong-pulse 0.9s ease-in-out infinite; }
  @keyframes bohong-pulse { 50% { transform: scale(1.07); box-shadow: 0 0 34px rgba(244, 63, 94, 0.75) } }
  @media (prefers-reduced-motion: reduce) {
    .flip, .slam { animation-duration: 0.01s; }
    .bohong { animation: none; }
  }
</style>
