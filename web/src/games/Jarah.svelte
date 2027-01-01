<script>
  import Rules from '../lib/Rules.svelte'
  import { untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, send, avatarOf } from '../lib/net.svelte.js'
  import { kotak, pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  // sprite dari Neon, disisipkan inline supaya bagian currentColor ikut warna pemain
  const RAW = import.meta.glob('../assets/jarah/*.svg', { eager: true, query: '?raw', import: 'default' })
  const svg = (n) => RAW[`../assets/jarah/${n}.svg`] ?? ''
  const COLORS = ['#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#14b8a6', '#f97316']
  const TAUNTS = ['Aku ambil yang paling gede!', 'Awas, markasku ada bomnya!', 'Pulau kecil aja ah...', 'Siap-siap dirampok!', 'Apa kubilang!', 'Hahaha, hartamu milikku!', 'Kau serius percaya? Hahaha!', 'Lihat saja nanti!']
  const rp = (x) => (x ?? 0).toLocaleString('id-ID')

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let players = $derived(v.players)
  let colorOf = $derived(Object.fromEntries(players.map((p, i) => [p.id, COLORS[i % COLORS.length]])))
  let half = $derived(Math.ceil(players.length / 2))
  let rows = $derived([players.slice(0, half), players.slice(half)])
  let meP = $derived(players.find((p) => p.id === me))
  let picking = $derived(v.phase === 'pick' && meP && !meP.locked)
  let locked = $derived(players.filter((p) => p.locked).length)
  let isMine = (t) => v.mine && (t.spot !== undefined ? v.mine.spot === t.spot : v.mine.base === t.base)

  function go(t) { if (picking) act({ a: 'go', ...t }) }

  // ---- tampilan angka (ditahan di nilai lama selama animasi, lalu naik bertahap) ----
  let disp = $state({}) // id -> {open, safe}
  let spotDisp = $state(null) // nilai pulau yang ditampilkan saat animasi
  let delta = $state({}) // id -> teks +/- yang melayang
  let pose = $state({}) // id -> 'jump' | 'hide'
  let bomb = $state({}) // id -> bom terpasang
  let chest = $state({}) // id -> 'open' | 'closed'
  let fight = $state({}) // kunci target -> awan bentrok
  let banner = $state(null)
  const shownOpen = (p) => disp[p.id]?.open ?? p.open
  const shownSafe = (p) => disp[p.id]?.safe ?? p.safe
  const spotVal = (k) => spotDisp?.[k] ?? v.spots[k].v

  let arena = $state(), fxLayer = $state()
  let chars = {}, bases = {}, isles = {}
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))

  function center(el) {
    const a = kotak(arena), r = kotak(el)
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width, h: r.height }
  }
  function sprite(name, at, w, cls = '') {
    const d = document.createElement('div')
    d.className = `pointer-events-none absolute z-40 [&>svg]:block [&>svg]:w-full ${cls}`
    d.style.cssText = `left:${at.x - w / 2}px;top:${at.y - w / 2}px;width:${w}px`
    d.innerHTML = svg(name)
    fxLayer.append(d)
    return d
  }
  // koin terbang dari a ke b (titik tengah elemen)
  async function coins(fromEl, toEl, n = 6) {
    if (!fromEl || !toEl) return
    sfx('coin')
    const f = center(fromEl), t = center(toEl)
    await Promise.all(Array.from({ length: n }, (_, k) => {
      const c = sprite('coin', f, 22)
      const mx = (f.x + t.x) / 2 + (Math.random() - 0.5) * 80, my = Math.min(f.y, t.y) - 50 - Math.random() * 40
      return c.animate([
        { transform: 'translate(0,0) scale(.6)', opacity: 0 },
        { transform: `translate(${mx - f.x}px,${my - f.y}px) scale(1.1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${t.x - f.x}px,${t.y - f.y}px) scale(.7)`, opacity: 0.9 },
      ], { duration: 650, delay: k * 70, easing: 'ease-in-out', fill: 'both' }).finished.then(() => c.remove())
    }))
  }
  // lompatan melengkung karakter ke elemen tujuan; offset untuk yang mendarat bersamaan
  const at = {} // id -> transform terakhir
  async function jump(id, toEl, off = 0, ms = 750) {
    const el = chars[id]
    if (!el || !toEl) return
    sfx('move')
    const a = kotak(el), b = kotak(toEl)
    const dx = b.left + b.width / 2 - (a.left + a.width / 2) + off, dy = b.top + b.height * 0.35 - (a.top + a.height / 2)
    pose[id] = 'jump'
    el.style.zIndex = 30
    const end = `translate(${dx}px,${dy}px)`
    await el.animate([
      { transform: 'translate(0,0) scale(1,1)' },
      { transform: 'translate(0,6px) scale(1.15,.8)', offset: 0.12 }, // ancang-ancang
      { transform: `translate(${dx / 2}px,${dy / 2 - 110}px) scale(1.1) rotate(${dx > 0 ? 12 : -12}deg)`, offset: 0.55 },
      { transform: `translate(${dx}px,${dy}px) scale(1.15,.85)`, offset: 0.9 }, // mendarat
      { transform: end },
    ], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }).finished
    at[id] = end
    pose[id] = undefined
  }
  async function home(id, flung = false) {
    const el = chars[id], from = at[id]
    if (!el || !from) return
    pose[id] = 'jump'
    const spin = flung ? 'rotate(720deg)' : ''
    await el.animate([
      { transform: from },
      { transform: `${from.replace(/translate\(([-\d.]+)px,([-\d.]+)px\)/, (_, x, y) => `translate(${x / 2}px,${y / 2 - (flung ? 160 : 100)}px)`)} ${spin ? 'rotate(360deg)' : ''}`, offset: 0.5 },
      { transform: `translate(0,0) ${spin}` },
    ], { duration: flung ? 650 : 700, easing: flung ? 'ease-out' : 'ease-in-out' }).finished
    for (const a of el.getAnimations()) a.cancel()
    el.style.zIndex = ''
    delete at[id]
    pose[id] = undefined
  }
  function float(text, el, good) {
    if (!el) return
    const c = center(el)
    const d = document.createElement('div')
    d.className = `pointer-events-none absolute z-50 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-black shadow-lg ${good === true ? 'bg-emerald-400 text-ink' : good === false ? 'bg-rose-500 text-white' : 'bg-white/90 text-ink'}`
    d.style.cssText = `left:${c.x}px;top:${c.y - c.h / 2}px`
    d.textContent = text
    fxLayer.append(d)
    d.animate([{ transform: 'translate(-50%,10px) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-14px) scale(1.1)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-40px)', opacity: 0 }],
      { duration: 1900, easing: 'ease-out' }).finished.then(() => d.remove())
  }
  // angka naik bertahap dari nilai lama ke nilai baru
  function countUp(ms = 700) {
    const from = $state.snapshot(disp), t0 = performance.now()
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms)
      const e = 1 - (1 - k) ** 3
      const next = {}
      for (const p of players) {
        const f = from[p.id] ?? p
        next[p.id] = { open: Math.round(f.open + (p.open - f.open) * e), safe: Math.round(f.safe + (p.safe - f.safe) * e) }
      }
      disp = next
      if (k < 1) requestAnimationFrame(step); else disp = {}
    }
    step()
  }
  function reset() {
    for (const el of Object.values(chars)) { el?.getAnimations().forEach((a) => a.cancel()); if (el) el.style.zIndex = '' }
    fxLayer?.replaceChildren()
    pose = {}; bomb = {}; chest = {}; fight = {}; banner = null; spotDisp = null; disp = {}
    for (const k in at) delete at[k]
  }

  let playing = false
  async function play() {
    playing = true
    reset()
    const moves = v.moves, byId = Object.fromEntries(moves.map((m) => [m.id, m]))
    // nilai sebelum ronde ini dibuka
    disp = Object.fromEntries(players.map((p) => {
      const m = byId[p.id]
      return [p.id, m?.r === 'defend' ? { open: m.amt, safe: p.safe - m.amt } : { open: p.open - p.delta, safe: p.safe }]
    }))
    spotDisp = v.spots.map((s, k) => moves.find((m) => m.to.spot === k && m.r === 'win')?.amt ?? s.v)
    const target = (m) => (m.to.spot !== undefined ? isles[m.to.spot] : m.to.base === m.id ? null : bases[m.to.base])
    const key = (m) => (m.to.spot !== undefined ? `s${m.to.spot}` : `b${m.to.base}`)
    // 1. yang bertahan masuk ke peti, bom dipasang
    const defenders = moves.filter((m) => m.r === 'defend')
    for (const m of defenders) { chest[m.id] = 'open'; pose[m.id] = 'hide' }
    await wait(450)
    for (const m of defenders) { chest[m.id] = 'closed'; bomb[m.id] = true }
    // 2. yang lain melompat bersamaan
    const groups = {}
    for (const m of moves) if (target(m)) (groups[key(m)] ??= []).push(m)
    await Promise.all(moves.filter(target).map((m) => {
      const g = groups[key(m)], k = g.indexOf(m)
      return jump(m.id, target(m), (k - (g.length - 1) / 2) * 26)
    }))
    // 3. hasil di tujuan
    const big = Math.max(0, ...moves.filter((m) => m.r === 'win' || m.r === 'steal').map((m) => m.amt))
    for (const [k, g] of Object.entries(groups)) {
      const el = target(g[0]), r = g[0].r
      if (r === 'clash') { fight[k] = true; sfx('hit'); for (const m of g) pose[m.id] = 'hide' }
      else if (r === 'bomb') {
        sfx('hit')
        const b = sprite('boom', center(el), Math.min(140, center(el).w * 1.1))
        b.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.3 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).finished.then(() => b.remove())
        bomb[g[0].to.base] = false
        el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300, iterations: 2 })
      } else if (r === 'win') {
        float(`+${rp(g[0].amt)}`, el, true)
        spotDisp[g[0].to.spot] = 0
      } else if (r === 'steal') {
        float(`-${rp(g[0].amt)}`, el, false)
      }
    }
    if (big >= 20000) banner = 'LUAR BIASA!'
    else if (big >= 10000) banner = 'MANTAP!'
    await wait(1500)
    // 4. pulang: yang menang membawa koin, yang kena bom terpental
    fight = {}
    await Promise.all(moves.filter(target).map(async (m) => {
      if (m.r === 'clash') pose[m.id] = undefined
      const from = target(m)
      await home(m.id, m.r === 'bomb')
      if (m.r === 'win' || m.r === 'steal') await coins(from, bases[m.id])
      if (m.r === 'win' || m.r === 'steal') float(`+${rp(m.amt)}`, bases[m.id], true)
      else float('0', bases[m.id])
    }))
    // 5. yang bertahan keluar dari peti, koin terbuka masuk brankas
    for (const m of defenders) {
      pose[m.id] = undefined
      chest[m.id] = undefined
      if (m.amt > 0) float(`+${rp(m.amt)} aman`, bases[m.id], true)
    }
    banner = null
    spotDisp = null
    countUp()
    await wait(800)
    bomb = {}
    playing = false
  }

  // animasi dimainkan saat fase berganti dari memilih ke aksi (bukan saat baru masuk di tengah aksi)
  let prevPhase = null
  $effect(() => {
    const ph = v.phase
    untrack(() => {
      if (ph === 'act' && prevPhase === 'pick') play()
      else if (ph !== 'act' && !playing) reset()
      prevPhase = ph
    })
  })

  // quick chat: tampilkan juga sebagai balon kata di atas karakter pengirim (~3,5 dtk)
  let bubble = $state({}) // id -> { text, k }
  let seen = untrack(() => net.chat.at(-1)) // riwayat lama saat masuk tidak dimunculkan
  $effect(() => {
    const list = net.chat
    untrack(() => {
      for (const m of list.slice(list.lastIndexOf(seen) + 1)) {
        if (!TAUNTS.includes(m.text) || !players.some((p) => p.id === m.by)) continue
        const k = (bubble[m.by]?.k ?? 0) + 1
        bubble[m.by] = { text: m.text, k }
        setTimeout(() => { if (bubble[m.by]?.k === k) delete bubble[m.by] }, 3500)
      }
      seen = list.at(-1)
    })
  })

  let ranking = $derived([...players].sort((a, b) => b.open + b.safe - (a.open + a.safe)))
  const rankOf = (p) => 1 + ranking.filter((q) => q.open + q.safe > p.open + p.safe).length
</script>

{#snippet base(p)}
  {@const own = p.id === me}
  {@const can = picking && (own || p.open > 0)}
  {@const chosen = isMine({ base: p.id })}
  <button bind:this={bases[p.id]} disabled={!can} onclick={() => go({ base: p.id })}
    class="group relative flex min-w-0 flex-col items-center rounded-2xl border-2 px-1 pb-1.5 pt-1 transition
      {chosen ? 'border-amber-300 bg-amber-300/20 shadow-[0_0_24px_rgba(252,211,77,.45)]' : can ? 'border-tint/30 bg-tint/10 hover:-translate-y-0.5 hover:border-white/70' : 'border-tint/10 bg-shade/15'}
      {own ? 'ring-2 ring-tint/40 ring-offset-2 ring-offset-transparent' : ''}"
    aria-label="{own ? 'Bertahan di markasmu' : `Rampok markas ${p.name}`}, koin terbuka {rp(p.open)}">
    <!-- koin terbuka (bisa dicuri) -->
    <span class="absolute -top-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-full border border-amber-200/60 bg-amber-400 px-1.5 text-[11px] font-black text-ink shadow sm:text-xs">
      <span class="size-3.5 [&>svg]:size-full">{@html svg('coins-open')}</span>{rp(shownOpen(p))}</span>
    <div class="relative mt-2 w-full max-w-28 sm:max-w-40" style="color:{colorOf[p.id]}">
      <div class="[&>svg]:block [&>svg]:w-full">{@html svg('ship')}</div>
      <!-- karakter -->
      <div bind:this={chars[p.id]} class="absolute bottom-[38%] left-1/2 w-[46%] -translate-x-1/2 transition-[opacity,scale] duration-300 [&>svg]:block [&>svg]:w-full
        {pose[p.id] === 'hide' ? 'scale-50 opacity-0' : ''}">{@html svg(pose[p.id] === 'jump' ? 'pirate-jump' : 'pirate')}</div>
      {#if chest[p.id]}
        <div class="pop absolute bottom-[30%] left-1/2 w-[48%] -translate-x-1/2 [&>svg]:block [&>svg]:w-full">{@html svg(chest[p.id] === 'open' ? 'chest-open' : 'chest-closed')}</div>
      {/if}
      {#if bomb[p.id]}
        <div class="pop absolute bottom-[30%] right-[2%] w-[26%] animate-bounce [&>svg]:block [&>svg]:w-full">{@html svg('bomb')}</div>
      {/if}
      {#if bubble[p.id]}
        {#key bubble[p.id].k}
          <div class="pop pointer-events-none absolute bottom-[88%] left-1/2 z-30 w-max max-w-[11rem] -translate-x-1/2 rounded-2xl bg-white px-2.5 py-1.5 text-center text-xs font-bold leading-tight text-ink shadow-lg sm:max-w-[13rem] sm:text-sm">
            {bubble[p.id].text}
            <span class="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white"></span>
          </div>
        {/key}
      {/if}
      {#if fight[`b${p.id}`]}<div class="absolute -inset-[15%] z-40 animate-pulse [&>svg]:block [&>svg]:w-full">{@html svg('clash')}</div>{/if}
    </div>
    <span class="flex w-full min-w-0 items-center justify-center gap-1 text-xs font-semibold sm:text-sm">
      <span>{avatarOf(p.id)}</span><span class="truncate">{own ? 'Kamu' : p.name}</span>
      {#if v.phase === 'pick' && p.locked}<span class="text-emerald-300" title="Sudah memilih">✓</span>{/if}
    </span>
    <!-- brankas (aman) -->
    <span class="flex items-center gap-0.5 text-[11px] text-fg-2 sm:text-xs"><span class="size-3.5 [&>svg]:size-full">{@html svg('vault')}</span>{rp(shownSafe(p))}</span>
    {#if chosen}<span class="absolute -bottom-2.5 z-20 rounded-full bg-amber-300 px-2 text-[10px] font-bold text-ink">{own ? 'Bertahan' : 'Targetmu'}</span>{/if}
  </button>
{/snippet}

<div class="flex flex-col gap-3 luas:grid luas:grid-cols-[minmax(0,1fr)_250px] luas:items-center">
  <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
    <span class="chip font-bold">Ronde {v.round}/{v.rounds}{v.round === v.rounds ? ' · terakhir' : ''}</span>
    <span class="flex gap-1" aria-hidden="true">
      {#each Array(v.rounds) as _, i}<span class="size-2 rounded-full {i < v.round ? 'bg-amber-300' : 'bg-tint/15'}"></span>{/each}
    </span>
    <div class="min-w-32 flex-1 {v.phase === 'pick' ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    <!-- cara main: tombol kecil di kanan atas peta -->
    <Rules title="Cara main" compact>
      <ul class="list-disc space-y-1 pl-4">
        <li>Setiap ronde semua pemain memilih diam-diam dan bersamaan. Sekali pilih langsung terkunci.</li>
        <li><b>Pulau harta:</b> kalau sendirian, semua koinnya jadi koin terbukamu. Kalau ada yang memilih pulau yang sama, kalian bentrok dan tidak ada yang dapat. Koinnya tetap di pulau dan bertambah di ronde berikutnya.</li>
        <li><b>Rampok markas lawan</b> (yang punya koin terbuka): kalau dia pergi, semua koin terbukanya kamu curi. Kalau dia bertahan, kamu kena bom jebakan dan pulang dengan 0. Dua perampok di markas yang sama = bentrok.</li>
        <li><b>Bertahan:</b> semua koin terbukamu masuk brankas dan aman sampai akhir, sekaligus memasang bom untuk perampok. Tidak memilih sampai waktu habis = bertahan.</li>
        <li>Setelah ronde terakhir, skor = koin brankas + koin terbuka. Skor tertinggi menang.</li>
      </ul>
    </Rules>
  </div>

  <div class="flex min-w-0 flex-col gap-3">
  <!-- tinggi tetap 2 baris di HP supaya peta tidak naik-turun saat teks berganti -->
  <p class="flex min-h-[3.5rem] items-center justify-center text-center text-lg font-bold leading-snug sm:min-h-0">
    {#if v.phase === 'intro'}Harta baru muncul di pulau!
    {:else if v.phase === 'pick'}{#if picking}Pilih tujuanmu: pulau harta, markas lawan, atau bertahan di markasmu.{:else}Menunggu pemain lain… ({locked}/{players.length}){/if}
    {:else if v.phase === 'act'}Semua bergerak!
    {:else}Permainan selesai!{/if}
  </p>

  <!-- arena -->
  <div data-theme="dark" bind:this={arena} class="relative flex flex-col gap-4 overflow-hidden rounded-3xl border-2 border-cyan-300/30 p-2 pt-4 sm:p-4 sm:pt-5"
    style="background:radial-gradient(ellipse at 50% 50%,#0e7490cc,#0c4a6e 55%,#082f49),repeating-linear-gradient(170deg,#ffffff08 0 3px,transparent 3px 26px)">
    <div class="grid gap-2" style="grid-template-columns:repeat({rows[0].length},minmax(0,1fr))">{#each rows[0] as p (p.id)}{@render base(p)}{/each}</div>

    <div class="flex flex-wrap items-end justify-center gap-x-2 gap-y-3 py-1">
      {#each v.spots as s, k}
        {@const chosen = isMine({ spot: k })}
        <button bind:this={isles[k]} disabled={!picking} onclick={() => go({ spot: k })}
          class="relative flex w-[30%] max-w-36 flex-col items-center rounded-2xl border-2 p-1 transition sm:w-[24%] sm:max-w-44
            {chosen ? 'border-amber-300 bg-amber-300/20 shadow-[0_0_24px_rgba(252,211,77,.45)]' : picking ? 'border-tint/25 hover:-translate-y-1 hover:border-white/70' : 'border-transparent'}"
          aria-label="Pulau harta {k + 1}, {rp(s.v)} koin">
          <span class="z-10 rounded-full bg-ink/80 px-2 text-sm font-black text-amber-300 tabular-nums sm:text-base">{rp(spotVal(k))}</span>
          <div class="relative w-full [&>svg]:block [&>svg]:w-full">
            {@html svg('island')}
            {#if fight[`s${k}`]}<div class="absolute -inset-[10%] z-40 animate-pulse [&>svg]:block [&>svg]:w-full">{@html svg('clash')}</div>{/if}
          </div>
          {#if v.phase === 'intro' && s.add}<span class="pop absolute -right-1 top-5 rounded-full bg-emerald-400 px-1.5 text-xs font-bold text-ink">+{rp(s.add)}</span>{/if}
          {#if chosen}<span class="absolute -bottom-2.5 rounded-full bg-amber-300 px-2 text-[10px] font-bold text-ink">Targetmu</span>{/if}
        </button>
      {/each}
    </div>

    {#if rows[1].length}
      <div class="grid gap-2" style="grid-template-columns:repeat({rows[1].length},minmax(0,1fr))">{#each rows[1] as p (p.id)}{@render base(p)}{/each}</div>
    {/if}

    <div bind:this={fxLayer} class="pointer-events-none absolute inset-0 z-40"></div>

    {#if v.phase === 'intro'}
      {#key v.round}
        <div class="wave pointer-events-none absolute inset-0 z-50 grid place-items-center bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent">
          <div class="pop text-center [text-shadow:0_3px_0_#0f0b1e]">
            <p class="text-5xl font-black text-white sm:text-6xl">RONDE {v.round}</p>
            {#if v.round === v.rounds}<p class="text-xl font-bold text-amber-300">RONDE TERAKHIR</p>{/if}
          </div>
        </div>
      {/key}
    {/if}
    {#if banner}
      <div class="pop pointer-events-none absolute inset-x-0 top-1/2 z-50 -translate-y-1/2 text-center text-5xl font-black text-amber-300 [text-shadow:0_4px_0_#0f0b1e,0_0_30px_#f59e0b] sm:text-7xl">{banner}</div>
    {/if}
  </div>

  </div>

  <!-- di bawah peta (jendela mendatar: di sampingnya) -->
  <aside class="sisi flex flex-col gap-3">
  <div class="flex flex-wrap justify-center gap-2">
    {#each TAUNTS as t}<button class="chip hover:bg-tint/20" onclick={() => send({ t: 'chat', text: t })}>{t}</button>{/each}
  </div>

  {#if v.phase === 'over'}
    <div class="card flex flex-col gap-2 !p-4">
      <h2 class="text-center text-2xl font-bold">Juara: {avatarOf(ranking[0].id)} {ranking[0].name}</h2>
      {#each ranking as p (p.id)}
        <div class="flex items-center gap-2 rounded-xl px-2 py-1.5 {p.id === me ? 'bg-violet-500/20' : 'bg-tint/5'}">
          <b class="w-6 text-center">{rankOf(p)}</b><span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}</span>
          <span class="text-xs text-muted">aman {rp(p.safe)} + terbuka {rp(p.open)}</span>
          <b class="w-20 text-right text-amber-300">{rp(p.open + p.safe)}</b>
        </div>
      {/each}
    </div>
  {/if}

  <!-- riwayat ronde lalu di bawah quick chat -->
  {#if v.log.length}
    <div class="card riwayat !p-3 text-sm">
      <p class="mb-1 font-bold">Ronde lalu</p>
      <ul class="list-disc space-y-0.5 pl-4 text-fg-2">{#each v.log as l}<li>{l}</li>{/each}</ul>
    </div>
  {/if}
  </aside>
</div>

<style>
  .wave { animation: wave 2.2s ease-in-out both; }
  @keyframes wave { 0% { transform: translateX(-100%); opacity: 0 } 25%, 75% { transform: none; opacity: 1 } 100% { transform: translateX(100%); opacity: 0 } }
</style>
