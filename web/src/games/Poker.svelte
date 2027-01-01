<script module>
  // aset dari desainer (glob: aman walau file belum ada -> cadangan CSS)
  const RAW = import.meta.glob('../assets/cards/{chip,dealer-btn}.svg', { eager: true, query: '?raw', import: 'default' })
  const CHIP = RAW['../assets/cards/chip.svg']
  const DBTN = RAW['../assets/cards/dealer-btn.svg']
  const CHIP_COLORS = ['#e11d48', '#2563eb', '#16a34a', '#1f2937', '#7c3aed']
  const c = (s) => s.split(' ').map((t) => ({ r: { A: 14, K: 13, Q: 12, J: 11, T: 10 }[t[0]] ?? +t[0], s: 'shdc'.indexOf(t[1]) }))
  const LADDER = [
    ['Royal Flush', 'A K Q J 10 dengan simbol sama', c('As Ks Qs Js Ts')],
    ['Straight Flush', 'Lima kartu berurutan, simbol sama', c('9h 8h 7h 6h 5h')],
    ['Four of a Kind', 'Empat kartu senilai', c('Qs Qh Qd Qc 3s')],
    ['Full House', 'Three of a kind + satu pasang', c('Kh Kd Kc 4s 4h')],
    ['Flush', 'Lima kartu dengan simbol sama', c('Ad Jd 8d 6d 2d')],
    ['Straight', 'Lima kartu berurutan (A-2-3-4-5 juga sah)', c('Ts 9h 8c 7d 6s')],
    ['Three of a Kind', 'Tiga kartu senilai', c('7s 7h 7d Kc 2s')],
    ['Dua Pasang', 'Dua pasang kartu senilai', c('Js Jh 5d 5c As')],
    ['Satu Pasang', 'Dua kartu senilai', c('Ah Ad 9s 6c 3h')],
    ['Kartu Tinggi', 'Tidak punya kombinasi: kartu tertinggi menentukan', c('Ks Jh 8d 5c 2s')],
  ]
</script>

<script>
  import { untrack } from 'svelte'
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import PlayCard from '../lib/PlayCard.svelte'
  import { net, act, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let meP = $derived(v.players.find((p) => p.id === me))
  // lawan berurutan searah kursi mulai dari kiriku
  let others = $derived.by(() => {
    const i = v.players.findIndex((p) => p.id === me)
    return i < 0 ? v.players : [...v.players.slice(i + 1), ...v.players.slice(0, i)]
  })
  let mine = $derived(v.cur === me && v.phase === 'bet')
  let L = $derived(new Set(v.legal))
  let show = $derived(v.phase === 'showdown')
  let res = $derived(show ? v.result : null)
  let winIds = $derived(new Set(res ? res.pots.flatMap((p) => p.winners) : []))
  // 5 kartu pemenang pot utama disorot
  const key = (x) => `${x.r}-${x.s}`
  let winCards = $derived(new Set(res && !res.fold ? (res.pots[0]?.cards ?? []).map(key) : []))
  const lit = (x) => winCards.size > 0 && winCards.has(key(x))
  const nm = (id) => v.players.find((p) => p.id === id)?.name ?? '???'

  // ---- taruhan ----
  let raiseTo = $state(0)
  // reset ke Min tiap ada aksi / ganti giliran (bukan tiap state dikirim ulang, mis. ada yang join)
  let rk = ''
  $effect(() => {
    const k = `${v.hand}:${v.seq}:${v.cur}`
    if (k !== rk) { rk = k; untrack(() => { raiseTo = Math.min(v.min_to, v.max_to) }) }
  })
  let lo = $derived(Math.min(v.min_to, v.max_to))
  const clamp = (x) => Math.max(lo, Math.min(v.max_to, Math.floor(x)))
  const potTo = (f) => clamp(v.high + f * (v.pot_total + v.to_call))
  function doRaise() {
    const to = clamp(raiseTo)
    act(to >= v.max_to ? { a: 'allin' } : { a: 'raise', to })
  }
  let callAll = $derived(meP && v.to_call >= meP.chips)

  // ---- suara & animasi ----
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let feltEl = $state()
  let prev = null
  $effect(() => {
    const s = { hand: v.hand, board: v.board.length, pot: v.pot_total, phase: v.phase }
    untrack(() => {
      if (prev) {
        if (s.hand !== prev.hand) { sfx('card'); setTimeout(() => sfx('card'), 200) }
        else if (s.board > prev.board) sfx('card')
        if (s.hand === prev.hand && s.pot > prev.pot) sfx('chip')
        if (s.phase === 'showdown' && prev.phase !== 'showdown') { sfx('chip'); requestAnimationFrame(flyChips) }
      }
      prev = s
    })
  })
  // chip terbang dari tengah meja ke kursi pemenang
  function flyChips() {
    if (calm || !feltEl || !v.result) return
    const f = feltEl.getBoundingClientRect()
    const ids = [...new Set(v.result.pots.flatMap((p) => p.winners))]
    ids.forEach((id, n) => {
      const dst = document.querySelector(`[data-pid="${id}"]`)
      if (!dst) return
      const t = dst.getBoundingClientRect()
      const x0 = f.left + f.width / 2 - 12, y0 = f.top + f.height / 2 - 12
      const dx = t.left + t.width / 2 - 12 - x0, dy = t.top + t.height / 2 - 12 - y0
      for (let k = 0; k < 6; k++) {
        const el = document.createElement('span')
        const col = CHIP_COLORS[(k + n) % CHIP_COLORS.length]
        el.innerHTML = CHIP ?? ''
        Object.assign(el.style, {
          position: 'fixed', left: `${x0}px`, top: `${y0}px`, width: '24px', height: '24px', zIndex: 60, pointerEvents: 'none',
          color: col, display: 'block', borderRadius: '9999px',
          ...(CHIP ? {} : { background: col, border: '3px dashed #fff', boxSizing: 'border-box' }),
        })
        const svg = el.firstElementChild
        if (svg) Object.assign(svg.style, { width: '100%', height: '100%', display: 'block' })
        document.body.append(el)
        el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.8)`, opacity: 0.9 }],
          { duration: 650, delay: n * 150 + k * 60, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' }).finished.finally(() => el.remove())
      }
    })
  }

  const chipsOf = (amt) => Math.max(1, Math.min(4, 1 + Math.floor(Math.log2(amt / Math.max(1, v.bb) + 1))))
  const actColor = (l) => /^Fold/.test(l) ? 'bg-slate-600 text-white' : /^Check/.test(l) ? 'bg-sky-600 text-white'
    : /^Call/.test(l) ? 'bg-emerald-600 text-white' : /^(Raise|Bet)/.test(l) ? 'bg-amber-400 text-ink' : /^All/.test(l) ? 'bg-rose-500 text-white' : 'bg-tint/15 text-fg'
  let ranking = $derived([...v.players].sort((a, b) => b.chips - a.chips))
</script>

{#snippet chip(color, cls = 'size-4')}
  {#if CHIP}<span class="pk-chip inline-block shrink-0 {cls}" style="color:{color}">{@html CHIP}</span>
  {:else}<span class="inline-block shrink-0 rounded-full border-2 border-dashed border-white {cls}" style="background:{color}"></span>{/if}
{/snippet}

{#snippet pile(amt, big = false)}
  <span class="inline-flex items-center gap-1.5 rounded-full bg-shade/40 py-0.5 pl-1 pr-2.5 font-bold tabular-nums ring-1 ring-tint/10 {big ? 'text-base' : 'text-xs'}">
    <span class="relative inline-block {big ? 'h-7 w-6' : 'h-5 w-4'}" aria-hidden="true">
      {#each { length: chipsOf(amt) } as _, k}
        <span class="absolute left-0" style="bottom:{k * (big ? 4 : 3)}px">{@render chip(CHIP_COLORS[k], big ? 'size-6' : 'size-4')}</span>
      {/each}
    </span>{amt.toLocaleString('id-ID')}
  </span>
{/snippet}

{#snippet dealerBtn(cls = 'size-5')}
  {#if DBTN}<span class="pk-chip inline-block shrink-0 drop-shadow {cls}" title="Dealer">{@html DBTN}</span>
  {:else}<span class="grid shrink-0 place-items-center rounded-full bg-white text-[10px] font-black text-ink ring-2 ring-black/30 {cls}" title="Dealer">D</span>{/if}
{/snippet}

{#snippet badges(p)}
  {#if p.id === v.dealer}<span class="absolute -left-1.5 -top-1">{@render dealerBtn()}</span>{/if}
  {#if v.phase !== 'over' && (p.id === v.sb_id || p.id === v.bb_id)}
    <span class="absolute -right-2 -top-1 rounded-full px-1.5 text-[11px] font-black {p.id === v.bb_id ? 'bg-amber-300 text-ink' : 'bg-sky-300 text-ink'}">{p.id === v.bb_id ? 'BB' : 'SB'}</span>
  {/if}
{/snippet}

{#snippet seat(p)}
  {@const turn = p.id === v.cur && v.phase === 'bet'}
  {@const win = winIds.has(p.id)}
  <div class="flex w-[6.6rem] flex-col items-center gap-1.5 sm:w-28">
    <div data-pid={p.id} class="relative flex w-full flex-col items-center rounded-2xl border-2 px-1.5 pb-3 pt-2 text-center transition
      {turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.35)]' : win ? 'border-emerald-300 bg-emerald-400/15 shadow-[0_0_20px_rgba(52,211,153,.35)]' : 'border-tint/10 bg-tint/5'}
      {p.out || p.folded ? 'opacity-45' : ''}">
      <span class="relative grid size-10 place-items-center rounded-full bg-tint/10 text-2xl">
        {p.out ? '💀' : avatarOf(p.id)}
        {@render badges(p)}
      </span>
      <span class="w-full truncate text-xs font-semibold">{p.name}</span>
      <span class="flex items-center gap-1 text-xs font-bold tabular-nums text-amber-200">{@render chip('#f59e0b', 'size-3.5')}{p.chips.toLocaleString('id-ID')}</span>
      {#if p.cards}
        <span class="flex gap-0.5">{#each p.cards as x, k (key(x))}<span class="pk-flip rounded-[10%] {lit(x) && win ? 'ring-2 ring-amber-300' : winCards.size ? 'opacity-70' : ''}" style="animation-delay:{k * 120}ms"><PlayCard card={x} class="w-9" /></span>{/each}</span>
      {:else if !p.out && !p.folded && v.phase !== 'over'}
        <span class="flex h-7 items-end" aria-hidden="true">{#each [0, 1] as k}<span class="block {k ? '-ml-2.5 rotate-6' : '-rotate-6'}"><PlayCard class="w-[1.15rem]" /></span>{/each}</span>
      {/if}
      {#if p.allin}<span class="absolute -right-1.5 top-7 rotate-12 rounded-md bg-rose-600 px-1 text-[9px] font-black tracking-wide text-white shadow">ALL-IN</span>{/if}
      {#if p.out}<span class="text-[10px] font-bold uppercase text-fg-2">Bangkrut</span>{/if}
      {#if show && p.won > 0}<span class="pop absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2 text-xs font-black text-white shadow">+{p.won.toLocaleString('id-ID')}</span>{/if}
      {#if p.last}<span class="rise absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold shadow {actColor(p.last)}">{p.last}</span>{/if}
    </div>
    <span class="flex h-6 items-center">{#if p.bet > 0}{@render pile(p.bet)}{/if}</span>
  </div>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      <span class="chip">Tangan #{v.hand}<span class="text-muted">/{v.hands}</span></span>
      <span class="chip gap-1.5">{@render chip('#f59e0b', 'size-4')}Blind {v.sb}/{v.bb}</span>
      {#if v.phase !== 'over' && v.blind_next <= v.hands}<span class="chip text-fg-2">Naik di #{v.blind_next}</span>{/if}
      <div class="min-w-32 flex-1">{#if v.phase === 'bet' && v.cur !== null}<Timer left={v.left_ms} total={v.total_ms} />{/if}</div>
    </div>

    {#if v.phase === 'over'}
      <div class="card flex flex-col items-center gap-4 text-center">
        <h2 class="text-2xl font-bold">🏆 {v.winners.map(nm).join(' & ')} juara!</h2>
        <ol class="flex w-full max-w-md flex-col gap-2 text-left">
          {#each ranking as p, k (p.id)}
            <li class="rise flex items-center gap-3 rounded-2xl px-3 py-2 {k === 0 ? 'bg-amber-300/15 ring-2 ring-amber-300' : 'bg-tint/5'}" style="animation-delay:{k * 70}ms">
              <span class="w-7 text-center text-xl">{['🥇', '🥈', '🥉'][k] ?? `${k + 1}.`}</span>
              <span class="text-2xl">{avatarOf(p.id)}</span>
              <span class="flex-1 truncate font-semibold">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
              {#if p.chips === 0}<span class="text-xs text-muted">bangkrut</span>{/if}
              <span class="flex items-center gap-1 font-bold tabular-nums text-amber-200">{@render chip('#f59e0b', 'size-4')}{p.chips.toLocaleString('id-ID')}</span>
            </li>
          {/each}
        </ol>
      </div>
    {:else}
      <!-- lawan -->
      <div class="flex flex-wrap justify-center gap-x-2 gap-y-1">
        {#each others as p (p.id)}{@render seat(p)}{/each}
      </div>

      <!-- meja -->
      <div data-theme="dark" bind:this={feltEl} class="pk-felt relative flex min-h-[13rem] max-sm:min-h-0 max-sm:gap-1.5 max-sm:!py-2.5 short:min-h-32 short:gap-1 short:!py-1.5 flex-col items-center justify-center gap-3 rounded-[2.5rem] px-3 py-5 sm:rounded-[999px] sm:px-16 sm:py-7">
        <div class="flex min-h-9 flex-wrap items-center justify-center gap-2">
          {#if v.pot_total > 0}
            {@render pile(v.pot_total, true)}
            {#if v.pots.length > 1}
              {#each v.pots as p, k}
                <span class="rounded-full bg-shade/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-50/90">{k ? `Side pot ${k}` : 'Pot utama'}: {p.amount.toLocaleString('id-ID')}</span>
              {/each}
            {/if}
          {:else if !show}
            <span class="text-sm font-semibold text-emerald-50/60">Pot kosong</span>
          {/if}
        </div>
        <div class="flex justify-center gap-1.5 sm:gap-2.5">
          {#each { length: 5 } as _, k}
            {@const x = v.board[k]}
            {#if x}
              {#key v.hand + ':' + k}
                <span class="pk-flip block rounded-[10%] transition {lit(x) ? '-translate-y-1.5 ring-[3px] ring-amber-300' : winCards.size ? 'opacity-55' : ''}" style="animation-delay:{k < 3 ? k * 140 : 0}ms">
                  <PlayCard card={x} class="w-12 sm:w-20 short:w-14" />
                </span>
              {/key}
            {:else}
              <span class="block aspect-[5/7] w-12 rounded-[10%] border-2 border-dashed border-emerald-100/25 sm:w-20 short:w-14"></span>
            {/if}
          {/each}
        </div>
        <div class="min-h-7 text-center">
          {#if res}
            <div class="pop flex flex-col items-center gap-1">
              {#each res.pots as p, k}
                <span class="rounded-full bg-black/45 px-3 py-1 text-sm font-bold text-amber-100 ring-1 ring-amber-300/40">
                  🏆 {p.winners.map(nm).join(' & ')} {p.winners.length > 1 ? 'berbagi' : '+'}{p.amount.toLocaleString('id-ID')}
                  {#if res.fold}<span class="font-normal text-fg-2"> · semua lawan fold</span>
                  {:else}<span class="text-emerald-200"> · {p.hand}</span>{/if}
                  {#if res.pots.length > 1}<span class="font-normal text-fg-2"> ({k ? `side pot ${k}` : 'pot utama'})</span>{/if}
                </span>
              {/each}
            </div>
          {:else if v.runout}
            <span class="animate-pulse rounded-full bg-rose-600/80 px-3 py-1 text-sm font-black tracking-wide text-white">ALL-IN! Kartu dibuka…</span>
          {:else if v.cur !== null && !mine}
            <span class="text-sm text-emerald-50/80">Giliran {avatarOf(v.cur)} {nm(v.cur)}{v.high > 0 ? ` · taruhan ${v.high}` : ''}</span>
          {/if}
        </div>
      </div>

      <!-- area pemain -->
      {#if meP}
        <div data-pid={me} class="card relative flex flex-col gap-3 !p-4 max-sm:gap-2 max-sm:!p-3 short:gap-2 short:!p-3 {mine ? 'my-turn' : winIds.has(me) ? 'border-emerald-300/70' : ''}">
          <div class="flex items-center gap-3">
            <div class="flex shrink-0 gap-1.5 {meP.folded || meP.out ? 'opacity-45' : ''}">
              {#if v.hole}
                {#key v.hand}
                  {#each v.hole as x, k}
                    <span class="pk-deal block rounded-[10%] transition {lit(x) && winIds.has(me) ? '-translate-y-1.5 ring-[3px] ring-amber-300' : ''}" style="animation-delay:{k * 160}ms"><PlayCard card={x} class="w-14 sm:w-24 short:w-16" /></span>
                  {/each}
                {/key}
              {:else}
                <span class="grid aspect-[5/7] w-14 place-items-center rounded-[10%] border-2 border-dashed border-tint/15 text-3xl sm:w-24">{meP.out ? '💀' : '🂠'}</span>
              {/if}
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="flex items-center gap-2">
                <span class="relative grid size-9 shrink-0 place-items-center rounded-full bg-tint/10 text-xl">{avatarOf(me)}{@render badges(meP)}</span>
                <b class="truncate">{meP.name}</b>
              </span>
              <span class="flex items-center gap-1.5 text-lg font-bold tabular-nums text-amber-200">{@render chip('#f59e0b', 'size-5')}{meP.chips.toLocaleString('id-ID')}</span>
              {#if v.hole && !meP.folded}<span class="text-sm text-emerald-300">{v.my_hand}</span>{/if}
              <span class="flex flex-wrap items-center gap-1.5">
                {#if meP.bet > 0}{@render pile(meP.bet)}{/if}
                {#if meP.allin}<span class="rounded-md bg-rose-600 px-1.5 text-xs font-black text-white">ALL-IN</span>{/if}
                {#if show && meP.won > 0}<span class="pop rounded-full bg-emerald-600 px-2 text-sm font-black text-white">+{meP.won.toLocaleString('id-ID')}</span>{/if}
              </span>
            </div>
          </div>

          {#if mine && v.legal.length}
            <div class="flex gap-2">
              {#if L.has('fold')}<button class="btn-ghost flex-1 !px-3" onclick={() => act({ a: 'fold' })}>Fold</button>{/if}
              {#if L.has('check')}<button class="btn flex-[1.4] bg-sky-600 !px-3 text-white hover:brightness-110" onclick={() => act({ a: 'check' })}>Check</button>{/if}
              {#if L.has('call')}<button class="btn flex-[1.4] bg-emerald-700 !px-3 text-white hover:brightness-110" onclick={() => act({ a: 'call' })}>
                Call {v.to_call.toLocaleString('id-ID')}{callAll ? ' (all-in)' : ''}</button>{/if}
              {#if L.has('allin')}<button class="btn flex-1 bg-rose-600 !px-3 text-white hover:brightness-110" onclick={() => act({ a: 'allin' })}>All-in</button>{/if}
            </div>
            {#if L.has('raise')}
              <div class="flex flex-col gap-2 rounded-2xl bg-shade/25 p-3 short:grid short:grid-cols-2 short:p-2">
                <div class="flex items-center gap-3">
                  <input type="range" class="pk-range min-w-0 flex-1" min={lo} max={v.max_to} step={Math.max(1, v.sb)} bind:value={raiseTo} aria-label="Jumlah raise" />
                  <span class="w-20 text-right text-lg font-black tabular-nums text-amber-200">{clamp(raiseTo).toLocaleString('id-ID')}</span>
                </div>
                <div class="grid grid-cols-4 gap-1.5 text-sm">
                  <button class="btn-ghost min-h-10 !px-1 !py-1.5" onclick={() => (raiseTo = lo)}>Min</button>
                  <button class="btn-ghost min-h-10 !px-1 !py-1.5" onclick={() => (raiseTo = potTo(0.5))}>½ Pot</button>
                  <button class="btn-ghost min-h-10 !px-1 !py-1.5" onclick={() => (raiseTo = potTo(1))}>Pot</button>
                  <button class="btn-ghost min-h-10 !px-1 !py-1.5" onclick={() => (raiseTo = v.max_to)}>All-in</button>
                </div>
                <button class="btn bg-amber-400 text-lg text-ink hover:brightness-110 short:col-span-2 short:!py-1.5" onclick={doRaise}>
                  {clamp(raiseTo) >= v.max_to ? 'All-in' : v.high > 0 ? 'Raise ke' : 'Bet'} {clamp(raiseTo).toLocaleString('id-ID')}
                </button>
              </div>
            {/if}
          {:else}
            <p class="text-center text-sm text-muted">
              {#if meP.out}Chip habis, kamu bangkrut. Tonton sampai selesai ya!
              {:else if show}Tangan berikutnya sebentar lagi…
              {:else if meP.folded}Kamu sudah fold di tangan ini.
              {:else if meP.allin}Kamu all-in. Semoga kartunya bagus!
              {:else if v.cur !== null}Menunggu {nm(v.cur)}…
              {:else}Kartu sedang dibuka…{/if}
            </p>
          {/if}
        </div>
      {:else}
        <p class="card text-center text-sm text-muted">Kamu menonton.</p>
      {/if}
    {/if}
  </div>

  <aside class="sisi flex flex-col gap-3">
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-56 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Semua mulai dengan chip yang sama (chip mainan, bukan uang). Tiap tangan dua pemain di kiri dealer memasang small blind dan big blind; berdua, dealer memasang small blind.</li>
        <li>Tiap pemain dapat 2 kartu tertutup. Kartu meja dibuka bertahap: flop (3), turn (1), river (1), dengan putaran taruhan sebelum dan sesudahnya.</li>
        <li>Giliranmu: <b>Fold</b> (lipat), <b>Check</b> (kalau tidak ada taruhan), <b>Call</b> (samakan), <b>Raise</b> (naikkan), atau <b>All-in</b>.</li>
        <li>Raise minimal sebesar raise sebelumnya (paling sedikit 1 big blind). All-in yang kurang dari raise penuh tidak membuka kesempatan raise lagi bagi yang sudah beraksi.</li>
        <li>Kalau semua lawan fold, pemain terakhir langsung menang pot tanpa membuka kartu. Kalau semua all-in, kartu dibuka dan meja dijalankan sampai river.</li>
        <li>Showdown: 5 kartu terbaik dari 2 kartumu + 5 kartu meja menang. Seri = pot dibagi. Pemain all-in hanya bisa memenangkan pot sebesar taruhannya (sisanya jadi side pot).</li>
        <li>Blind naik dua kali lipat tiap {v.blind_up} tangan. Waktu habis = check kalau bisa, kalau tidak fold.</li>
        <li>Chip habis = bangkrut. Game selesai saat satu pemain memegang semua chip atau setelah {v.hands} tangan. Chip terbanyak juara.</li>
      </ul>
      <h4 class="mb-1 mt-4 font-bold text-fg">Urutan kombinasi (terkuat di atas)</h4>
      <ol class="flex flex-col gap-1.5">
        {#each LADDER as [name, desc, cards], k}
          <li class="flex items-center gap-2 rounded-xl bg-tint/5 px-2 py-1.5">
            <span class="w-5 text-right text-xs text-faint">{k + 1}</span>
            <span class="flex min-w-0 flex-1 flex-col"><b class="text-fg">{name}</b><span class="text-xs text-muted">{desc}</span></span>
            <span class="flex shrink-0 gap-0.5">{#each cards as x}<PlayCard card={x} class="w-7" />{/each}</span>
          </li>
        {/each}
      </ol>
    </Rules>
  </aside>
</div>

<style>
  .pk-felt {
    background:
      radial-gradient(ellipse at 50% 40%, rgb(255 255 255 / .12), transparent 60%),
      radial-gradient(ellipse at center, #1f8a4c, #0f5c32 75%);
    border: 7px solid #6b3f1f;
    box-shadow: inset 0 0 0 3px rgb(250 204 21 / .25), inset 0 10px 40px rgb(0 0 0 / .45), 0 12px 30px rgb(0 0 0 / .35);
  }
  .pk-chip :global(svg) { display: block; width: 100%; height: 100%; }
  .pk-range { accent-color: #fbbf24; height: 1.75rem; }
  @keyframes pk-deal { from { transform: translateY(-40px) rotate(-12deg) scale(.6); opacity: 0 } to { transform: none; opacity: 1 } }
  @keyframes pk-flip { 0% { transform: perspective(400px) rotateY(90deg) scale(.85); opacity: 0 } 60% { opacity: 1 } 100% { transform: none } }
  .pk-deal { animation: pk-deal .4s cubic-bezier(.3, .7, .4, 1) both; }
  .pk-flip { animation: pk-flip .45s ease-out both; }
  @media (prefers-reduced-motion: reduce) { .pk-deal, .pk-flip { animation: none; } }
</style>
