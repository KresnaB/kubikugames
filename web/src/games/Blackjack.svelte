<script module>
  // aset opsional (glob: aman walau file belum ada -> cadangan emoji / lingkaran CSS)
  const DEALER = Object.values(import.meta.glob('../assets/cards/dealer.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const CHIP = Object.values(import.meta.glob('../assets/cards/chip.svg', { eager: true, query: '?raw', import: 'default' }))[0]
  const DENOMS = [10, 25, 50, 100, 500]
  const CHIP_COLOR = { 10: 'text-sky-500', 25: 'text-emerald-500', 50: 'text-orange-500', 100: 'text-slate-800', 500: 'text-fuchsia-600' }
  const RES = { win: 'Menang', lose: 'Kalah', push: 'Seri', blackjack: 'Blackjack' }
  const fmt = (n) => Math.abs(n).toLocaleString('id-ID')
  const signed = (n) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(n)}` : '0')
  // tumpukan chip dari jumlah taruhan (maks 6 keping, nominal terbesar dulu)
  function pile(n) {
    const out = []
    for (const d of [...DENOMS].reverse()) while (n >= d && out.length < 6) { out.push(d); n -= d }
    if (n > 0 && out.length < 6) out.push(10)
    return out
  }
</script>

<script>
  import { getContext, onMount, untrack } from 'svelte'
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import PlayCard from '../lib/PlayCard.svelte'
  import { net, act, avatarOf } from '../lib/net.svelte.js'
  import { kotak, pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  const jendela = getContext('panggung')
  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let others = $derived(v.players.filter((p) => p.id !== me))
  let seated = $derived(v.players.filter((p) => !p.out))
  let timed = $derived(v.phase === 'bet' || v.phase === 'play')
  let myTurn = $derived(!!meP && ((v.phase === 'bet' && !meP.out && !meP.confirmed) || (v.phase === 'play' && meP.active_hand != null)))
  let ranking = $derived([...v.players].sort((a, b) => b.chips - a.chips))

  // ---- taruhan lokal (baru dikirim saat "Pasang") ----
  let stake = $state(0)
  let lastStake = 0
  const minBet = () => Math.min(v.min_bet, meP?.chips ?? 0)
  const fix = (n) => Math.max(0, Math.min(n, meP?.chips ?? 0))
  function add(d) { stake = fix(stake + d); sfx('chip') }
  function place() {
    if (stake < minBet() || stake <= 0) return
    lastStake = stake
    act({ a: 'bet', amount: stake })
  }

  // ---- animasi kartu: terbang dari shoe (bagi kartu bergiliran saat fase deal), kartu tertutup bandar dibalik ----
  let shoeEl = $state()
  let ready = false // tanpa animasi & suara saat pertama tampil (reconnect / penonton baru masuk)
  onMount(() => { const t = setTimeout(() => (ready = true), 400); return () => clearTimeout(t) })
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  /** urutan bagi: kartu ke-k tiap kursi (pemain lalu bandar), jeda dipas dengan fase deal 1,5 dtk di server */
  function dealDelay(seat, k) {
    if (v.phase !== 'deal') return 0
    const n = seated.length + 1
    return (k * n + seat) * Math.min(150, 1100 / (2 * n))
  }
  function dealIn(node, { delay = 0, flip = false } = {}) {
    if (!ready) return
    setTimeout(() => sfx('card'), delay)
    if (flip) {
      node.animate([{ transform: 'perspective(400px) rotateY(90deg)' }, { transform: 'none' }], { duration: 380, delay, easing: 'ease-out', fill: 'backwards' })
      return
    }
    const f = (shoeEl && kotak(shoeEl)), t = kotak(node)
    const from = f && !calm
      ? `translate(${f.left + f.width / 2 - (t.left + t.width / 2)}px,${f.top + f.height / 2 - (t.top + t.height / 2)}px) rotate(-25deg) scale(.7)`
      : 'translateY(-16px) scale(.85)'
    node.animate([{ transform: from, opacity: 0.6 }, { transform: 'none', opacity: 1 }],
      { duration: calm ? 200 : 420, delay, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' })
  }

  // ---- efek suara dari perubahan state ----
  let prev = null
  $effect(() => {
    const snap = {
      phase: v.phase, round: v.round,
      confirmed: v.players.filter((p) => p.confirmed && !p.out).length,
      bust: meP?.hands.filter((h) => h.bust).length ?? 0,
    }
    untrack(() => {
      if (!prev || snap.round !== prev.round) stake = fix(lastStake || meP?.bet || v.min_bet)
      if (prev) {
        if (snap.confirmed > prev.confirmed) sfx('chip')
        if (snap.bust > prev.bust) sfx('hit')
        if (snap.phase !== prev.phase) {
          if (snap.phase === 'play' && meP?.active_hand != null) sfx('turn')
          if (snap.phase === 'settle' && meP?.net > 0) sfx('coin')
          if (snap.phase === 'over' && meP) sfx(ranking[0]?.chips === meP.chips ? 'win' : 'lose')
        }
      }
      prev = snap
    })
  })

  const bubble = (h) => (h.bust ? 'BUST' : h.blackjack ? 'BLACKJACK!' : h.soft ? `soft ${h.value}` : `${h.value}`)
  const badge = (p) => {
    if (p.net == null) return null
    if (p.hands.some((h) => h.result === 'blackjack')) return { t: `Blackjack ${signed(p.net)}`, c: 'bg-amber-400 text-ink' }
    if (p.net > 0) return { t: `Menang ${signed(p.net)}`, c: 'bg-emerald-600 text-white' }
    if (p.net < 0) return { t: `Kalah ${signed(p.net)}`, c: 'bg-rose-600 text-white' }
    return { t: 'Seri', c: 'bg-slate-500 text-white' }
  }
  let status = $derived.by(() => {
    const d = v.dealer
    switch (v.phase) {
      case 'bet': return 'Pasang taruhan!'
      case 'deal': return 'Membagikan kartu…'
      case 'play': return 'Hit, Stand, Double, atau Split?'
      case 'dealer': return 'Giliran bandar…'
      case 'settle': return d.blackjack ? 'Bandar Blackjack!' : d.bust ? `Bandar bust (${d.value})!` : `Bandar ${d.value}`
      default: return 'Permainan selesai!'
    }
  })
  const ACTS = [['hit', 'Hit', 'Ambil kartu'], ['stand', 'Stand', 'Berhenti'], ['double', 'Double', 'Taruhan ×2, 1 kartu'], ['split', 'Split', 'Pisah jadi 2 tangan']]
</script>

{#snippet chip(d, cls = 'size-6')}
  {#if CHIP}<span class="bj-chip block {CHIP_COLOR[d]} {cls}">{@html CHIP}</span>
  {:else}<span class="block rounded-full border-[3px] border-dashed border-white/90 bg-current shadow-[0_2px_0_rgba(0,0,0,.35)] ring-1 ring-black/30 {CHIP_COLOR[d]} {cls}"></span>{/if}
{/snippet}

{#snippet stack(n, cls = 'size-6')}
  {#if n > 0}
    {@const ds = pile(n)}
    <span class="relative block shrink-0 {cls}" style="margin-top:{(ds.length - 1) * 3}px">
      {#each ds as d, k (k)}<span class="pop absolute inset-0" style="top:{-k * 3}px;bottom:{k * 3}px;animation-delay:{k * 40}ms">{@render chip(d, 'size-full')}</span>{/each}
    </span>
  {/if}
{/snippet}

{#snippet hand(h, seat, active, size)}
  <div class="flex items-end gap-1.5 rounded-xl p-1 transition {active ? 'bg-amber-300/15 ring-2 ring-amber-300' : ''} {h.done && !h.result && v.phase === 'play' && !active ? 'opacity-70' : ''}">
    <div class="flex items-end">
      {#each h.cards as c, k (k + ':' + c.r + c.s)}
        <span class="block {k ? size.ov : ''}" use:dealIn={{ delay: dealDelay(seat, k) }}><PlayCard card={c} class="{size.w} {h.bust ? 'brightness-75' : ''}" /></span>
      {/each}
    </div>
    <div class="flex flex-col items-start gap-1 {v.phase === 'deal' ? 'invisible' : ''}">
      <span class="whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-black tabular-nums shadow
        {h.bust ? 'bg-rose-600 text-white' : h.blackjack ? 'bg-amber-400 text-ink' : 'bg-ink/80 text-white'}">{bubble(h)}</span>
      {#if h.doubled}<span class="rounded-full bg-violet-500/80 px-1.5 text-[10px] font-bold">×2</span>{/if}
      {#if h.result && h.split}<span class="text-[10px] font-bold {h.net > 0 ? 'text-emerald-300' : h.net < 0 ? 'text-rose-300' : 'text-fg-2'}">{RES[h.result]} {h.net ? signed(h.net) : ''}</span>{/if}
    </div>
  </div>
{/snippet}

{#snippet seat(p, big)}
  {@const b = badge(p)}
  {@const si = seated.findIndex((s) => s.id === p.id)}
  <div class="flex items-center gap-2">
    <span class="grid {big ? 'size-11 text-2xl' : 'size-8 text-lg'} shrink-0 place-items-center rounded-full bg-tint/10">{p.out ? '💸' : avatarOf(p.id)}</span>
    <span class="flex min-w-0 flex-1 flex-col leading-tight">
      <span class="truncate {big ? 'font-bold' : 'text-sm font-semibold'}">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
      <span class="flex items-center gap-1 text-xs text-amber-200 tabular-nums">{@render chip(10, 'size-3.5')}{fmt(p.chips)}
        <!-- kursi kecil: taruhan di baris chip supaya nama tidak terpotong -->
        {#if !big && p.bet > 0}<span class="ml-auto flex items-center gap-0.5 text-fg">{@render stack(p.bet, 'size-4')}<b>{fmt(p.bet)}</b></span>{:else if !big && p.bet_hidden}<span class="ml-auto flex items-center gap-0.5 text-fg" title="Taruhan dirahasiakan">{@render stack(10, 'size-4')}<b>?</b></span>{/if}</span>
    </span>
    {#if big && p.bet > 0}
      <span class="flex items-center gap-1">
        {@render stack(p.bet, big ? 'size-7' : 'size-5')}
        <span class="text-xs font-bold tabular-nums">{fmt(p.bet)}</span>
      </span>
    {:else if big && p.bet_hidden}
      <span class="flex items-center gap-1" title="Taruhan dirahasiakan">{@render stack(10, 'size-7')}<span class="text-xs font-bold">?</span></span>
    {/if}
  </div>
  {#if p.out}
    <p class="mt-1 text-xs font-bold text-muted">Bangkrut, menonton</p>
  {:else if v.phase === 'bet'}
    <p class="mt-1 text-xs {p.confirmed ? 'font-bold text-emerald-300' : 'text-muted'}">{p.confirmed ? '✓ Siap' : 'Memilih taruhan…'}</p>
  {:else}
    <div class="mt-1.5 flex {big ? 'flex-wrap gap-2' : 'flex-col gap-1'}">
      {#each p.hands as h, k (k)}{@render hand(h, si, p.active_hand === k && v.phase === 'play', big ? { w: 'w-14 sm:w-[4.5rem]', ov: '-ml-8 sm:-ml-10' } : { w: 'w-9 sm:w-11', ov: '-ml-5 sm:-ml-6' })}{/each}
    </div>
  {/if}
  {#if b}<span class="pop absolute -right-1.5 -top-2.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-black shadow-lg {b.c}">{b.t}</span>{/if}
{/snippet}

<!-- pemain lain -->
{#snippet lawan()}
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 luas:grid-cols-1">
          {#each others as p (p.id)}
            <div class="relative rounded-2xl border-2 p-2 transition
              {v.phase === 'play' && p.active_hand != null ? 'border-amber-300/60 bg-amber-300/10' : 'border-tint/10 bg-tint/5'} {p.out ? 'opacity-50' : ''}">
              {@render seat(p, false)}
            </div>
          {/each}
        </div>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      <span class="chip font-bold">Ronde {v.round}/{v.rounds}</span>
      <span class="chip">Min {v.min_bet}</span>
      <div class="min-w-32 flex-1">{#if timed}<Timer left={v.left_ms} total={v.total_ms} />{/if}</div>
    </div>

    {#if v.phase === 'over'}
      <div class="card pop flex flex-col items-center gap-3 text-center">
        <h2 class="text-2xl font-bold">🏆 Permainan selesai!</h2>
        <div class="flex w-full max-w-md flex-col gap-2">
          {#each ranking as p, k (p.id)}
            <div class="rise flex items-center gap-3 rounded-2xl border px-3 py-2 {k === 0 ? 'border-amber-300 bg-amber-300/15' : 'border-tint/10 bg-tint/5'} {p.id === me ? 'ring-2 ring-violet-400' : ''}" style="animation-delay:{k * 60}ms">
              <span class="w-7 text-xl">{['🥇', '🥈', '🥉'][k] ?? k + 1}</span>
              <span class="text-xl">{avatarOf(p.id)}</span>
              <span class="flex-1 truncate text-left font-semibold">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
              <span class="flex items-center gap-1 font-bold tabular-nums text-amber-200">{@render chip(10, 'size-4')}{fmt(p.chips)}</span>
            </div>
          {/each}
        </div>
      </div>
    {:else}
      <!-- meja: sisi bandar lurus, sisi pemain melengkung seperti meja kasino -->
      <div data-theme="dark" class="relative overflow-hidden border-[6px] border-amber-900 px-3 pb-14 pt-3 shadow-[inset_0_0_60px_rgba(0,0,0,.45),0_10px_30px_rgba(0,0,0,.4)] sm:px-6 sm:pb-20"
        style="border-radius:1.5rem 1.5rem 50% 50% / 1.5rem 1.5rem 38% 38%;background:radial-gradient(ellipse at 50% 30%,#1f9d5c,#0e6b3c 60%,#0a4f2c)">
        <!-- shoe -->
        <div class="absolute right-3 top-3 flex flex-col items-center gap-1 sm:right-5" title="Shoe: sisa {v.shoe} kartu">
          <span class="relative block w-9 sm:w-11">
            <span class="absolute left-1 top-1"><PlayCard class="w-9 sm:w-11" /></span>
            <span class="absolute left-0.5 top-0.5"><PlayCard class="w-9 sm:w-11" /></span>
            <span class="relative block" bind:this={shoeEl}><PlayCard class="w-9 sm:w-11" /></span>
          </span>
          <span class="h-1.5 w-10 overflow-hidden rounded-full bg-shade/40"><span class="block h-full bg-amber-300" style="width:{(v.shoe / v.shoe_total) * 100}%"></span></span>
        </div>

        <!-- bandar -->
        <div class="flex flex-col items-center gap-2">
          <div class="flex items-center gap-2">
            {#if DEALER}<img src={DEALER} alt="Bandar" class="size-14 sm:size-16" draggable="false" />
            {:else}<span class="grid size-12 place-items-center rounded-full border-2 border-amber-300 bg-ink/70 text-2xl shadow-lg sm:size-14" aria-label="Bandar">🎩</span>{/if}
            <span class="text-sm font-bold uppercase tracking-widest text-emerald-100/90">Bandar</span>
          </div>
          <div class="flex min-h-[5.5rem] items-center gap-2 sm:min-h-[6.5rem]">
            <div class="flex items-end">
              {#each v.dealer.cards as c, k (k + (c ? `:${c.r}${c.s}` : ':?'))}
                <span class="block {k ? '-ml-7 sm:-ml-9' : ''}" use:dealIn={{ delay: dealDelay(seated.length, k), flip: k === 1 && !!c && v.phase !== 'deal' }}>
                  <PlayCard card={c} class="w-14 sm:w-[4.5rem]" />
                </span>
              {/each}
            </div>
            {#if v.dealer.value != null && v.phase !== 'deal'}
              <span class="pop rounded-full px-2.5 py-1 text-sm font-black tabular-nums shadow-lg
                {v.dealer.bust ? 'bg-rose-600 text-white' : v.dealer.blackjack ? 'bg-amber-400 text-ink' : 'bg-ink/85 text-white'}">
                {v.dealer.bust ? `BUST ${v.dealer.value}` : v.dealer.blackjack ? 'BLACKJACK!' : v.dealer.hidden ? `${v.dealer.value} + ?` : v.dealer.soft ? `soft ${v.dealer.value}` : v.dealer.value}
              </span>
            {/if}
          </div>
        </div>

        <p class="mt-2 text-center text-base font-bold text-white drop-shadow sm:text-lg {v.phase === 'deal' || v.phase === 'dealer' ? 'animate-pulse' : ''}">{status}</p>

        <!-- tulisan melengkung di kain meja -->
        <svg viewBox="0 0 400 90" class="pointer-events-none absolute inset-x-0 bottom-1 mx-auto w-[94%] max-w-xl sm:bottom-3" aria-hidden="true">
          <path id="bj-arc" d="M 20 12 Q 200 110 380 12" fill="none" />
          <text class="fill-amber-200/80 text-[13px] font-bold" text-anchor="middle">
            <textPath href="#bj-arc" startOffset="50%" textLength="340" lengthAdjust="spacingAndGlyphs">BLACKJACK PAYS 3 TO 2 · BANDAR STAND DI 17</textPath>
          </text>
        </svg>
      </div>

      <!-- kursiku + kontrol -->
      {#if meP}
        <div class="card relative !border-2 !border-violet-400/60 !bg-violet-500/10 !p-3 sm:!p-4 {myTurn ? 'my-turn' : ''}">
          <div class="relative">{@render seat(meP, true)}</div>

          {#if v.phase === 'bet' && !meP.out}
            <div class="mt-3 flex flex-col items-center gap-3 border-t border-tint/10 pt-3">
              <div class="flex items-center gap-3">
                <span class="min-h-10">{@render stack(stake, 'size-8')}</span>
                <span class="text-3xl font-black tabular-nums">{fmt(stake)}</span>
                {#if meP.confirmed && meP.bet === stake}<span class="chip bg-emerald-500/30 font-bold text-emerald-200">✓ Terpasang</span>{/if}
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                {#each DENOMS as d}
                  <button class="relative grid size-12 place-items-center rounded-full transition hover:-translate-y-1 active:scale-90 disabled:opacity-30 disabled:hover:translate-y-0 sm:size-14"
                    disabled={stake + d > meP.chips} onclick={() => add(d)} aria-label="Tambah {d}">
                    {@render chip(d, 'absolute inset-0 size-full')}
                    <span class="relative rounded-full bg-white px-1 text-xs font-black text-ink">{d}</span>
                  </button>
                {/each}
              </div>
              <div class="grid w-full max-w-md grid-cols-3 gap-2">
                <button class="btn-ghost !px-2" onclick={() => (stake = 0)} disabled={!stake}>Hapus</button>
                <button class="btn-ghost !px-2" onclick={() => { stake = meP.chips; sfx('chip') }}>All-in</button>
                <button class="btn-primary !px-2" onclick={place} disabled={stake < minBet() || stake <= 0 || (meP.confirmed && meP.bet === stake)}>{meP.confirmed ? 'Ubah' : 'Pasang'}</button>
              </div>
              {#if !meP.confirmed}<p class="text-xs text-muted">Waktu habis = taruhan minimum {Math.min(v.min_bet, meP.chips)}.</p>{/if}
            </div>
          {:else if v.phase === 'play' && meP.active_hand != null}
            <div class="mt-3 grid grid-cols-2 gap-2 border-t border-tint/10 pt-3 sm:grid-cols-4">
              {#each ACTS as [a, label, hint]}
                <button class="btn flex-col !gap-0 !py-3 text-lg font-black {a === 'hit' ? 'bg-emerald-600 text-white' : a === 'stand' ? 'bg-rose-500 text-white' : a === 'double' ? 'bg-amber-400 text-ink' : 'bg-sky-600 text-white'}"
                  disabled={!v.actions.includes(a)} onclick={() => act({ a })}>
                  {label}<span class="text-[11px] font-semibold opacity-80">{hint}</span>
                </button>
              {/each}
            </div>
            {#if meP.hands.length > 1}<p class="mt-2 text-center text-xs text-muted">Memainkan tangan {meP.active_hand + 1} dari {meP.hands.length}</p>{/if}
          {:else if v.phase === 'play' && !meP.out}
            <p class="mt-2 text-center text-sm text-muted">Menunggu pemain lain…</p>
          {/if}
        </div>
      {/if}

      {#if others.length && !jendela.luas}{@render lawan()}{/if}
    {/if}
  </div>

  <aside class="sisi flex flex-col gap-3">
    {#if jendela.luas && v.phase !== 'over' && others.length}{@render lawan()}{:else}
    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Chip</h3>
      {#each ranking as p (p.id)}
        <div class="flex items-center gap-2 py-1 {p.out ? 'opacity-50' : ''}">
          <span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
          <b class="tabular-nums text-amber-200">{fmt(p.chips)}</b>
        </div>
      {/each}
    </div>
    {/if}
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Semua pemain melawan bandar bersamaan. Dekati 21 tanpa lewat. 2-10 sesuai angka, J/Q/K = 10, A = 1 atau 11 ("soft" = A dihitung 11).</li>
        <li>Pasang taruhan (minimal {v.min_bet}, maksimal semua chip) sebelum waktu habis. Belum memasang = taruhan minimum.</li>
        <li>Tiap pemain dapat 2 kartu terbuka. Bandar dapat 1 terbuka dan 1 tertutup. Kalau kartu terbuka bandar A atau bernilai 10, bandar mengintip: Blackjack bandar langsung dibuka dan semua kalah, kecuali yang juga Blackjack (seri).</li>
        <li>Hit = ambil kartu. Stand = berhenti. Double = taruhan ×2, ambil tepat 1 kartu (hanya di 2 kartu pertama). Split = pisah 2 kartu bernilai sama jadi 2 tangan dengan taruhan sama (sekali saja; A yang di-split hanya dapat 1 kartu).</li>
        <li>Lewat 21 = bust, langsung kalah. Mencapai 21 = otomatis stand. Waktu habis = stand.</li>
        <li>Bandar membuka kartu tertutup lalu wajib ambil kartu sampai minimal 17 (stand di soft 17).</li>
        <li>Menang dibayar 1:1, Blackjack (A + kartu bernilai 10 di 2 kartu pertama, bukan setelah split) dibayar 3:2, seri = taruhan kembali.</li>
        <li>Chip habis = bangkrut dan menonton. Setelah {v.rounds} ronde, chip terbanyak menang.</li>
      </ul>
    </Rules>
  </aside>
</div>

<style>
  .bj-chip :global(svg) { display: block; width: 100%; height: 100%; }
</style>
