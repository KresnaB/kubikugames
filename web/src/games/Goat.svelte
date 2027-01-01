<script>
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { kotak, pindah } from '../lib/slot.js'
  import { untrack } from 'svelte'
  import { sfx } from '../lib/sound.svelte.js'

  // sprite dari Neon (glob: aman walau file belum ada)
  const ART = Object.fromEntries(Object.entries(import.meta.glob('../assets/goat/*.svg', { eager: true, query: '?url', import: 'default' }))
    .map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  // bidak siluet satu warna untuk papan (mudah dibaca saat bertumpuk); ilustrasi tetap dipakai di panel hasil
  const MEEPLE = Object.values(import.meta.glob('../assets/goat/meeple.svg', { eager: true, query: '?raw', import: 'default' }))[0]
  const G = [
    { n: 'Merah', hex: '#ef4444', f: 'red' }, { n: 'Biru', hex: '#3b82f6', f: 'blue' }, { n: 'Hijau', hex: '#22c55e', f: 'green' },
    { n: 'Kuning', hex: '#facc15', f: 'yellow' }, { n: 'Ungu', hex: '#a855f7', f: 'purple' },
    { n: 'Hitam', hex: '#1f2937', f: 'black' }, { n: 'Putih', hex: '#f8fafc', f: 'white' },
  ]
  const RACERS = [0, 1, 2, 3, 4]
  const FINAL = [8, 5, 3, 2]

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let myTurn = $derived(v.cur === me && v.phase === 'turn')
  let meP = $derived(v.players.find((p) => p.id === me))

  // ---------- animasi lemparan: kocok bumbung -> dadu melompat keluar ke barisnya -> kambing melompat petak demi petak ----------
  // Posisi yang digambar (disp) baru mengikuti server setelah dadu mendarat, supaya hasilnya tidak ketahuan duluan.
  const SHAKE = 750, FLY = 520, HOP = 230
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  let stage = $state('done') // 'shake' | 'fly' | 'done'
  let face = $state(1) // angka acak selama dadu berputar
  let disp = $state(null)
  let hops = $state([0, 0, 0, 0, 0, 0, 0]) // pemicu animasi lompat per kambing
  let lastSeq = -1, walking = false, target = null, timers = []
  const later = (ms, fn) => timers.push(setTimeout(fn, ms))
  const stopAll = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t) }); timers = [] }
  $effect(() => stopAll)
  $effect(() => {
    const { seq, phase, pos, h, last } = v
    untrack(() => {
      const now = { pos: [...pos], h: [...h] }
      if (!disp) { disp = now; lastSeq = phase === 'show' ? seq : -1; return }
      if (phase === 'show' && seq !== lastSeq && last) {
        lastSeq = seq
        stopAll()
        if (walking) { disp = target; walking = false } // lemparan baru datang saat kambing masih berjalan
        stage = 'shake'
        sfx('dice')
        timers.push(setInterval(() => (face = 1 + Math.floor(Math.random() * 3)), 70))
        later(SHAKE, () => (stage = 'fly'))
        later(SHAKE + FLY, () => { stopAll(); stage = 'done'; sfx('click'); walk(now, last) })
        return
      }
      if (stage === 'done' && !walking) disp = now
    })
  })
  function walk(to, last) {
    target = to
    const from = disp, who = last.who, d = who >= 5 ? -1 : 1, a = from.pos[who]
    // unit = kambing yang dikocok + semua yang ada di atasnya, bergerak bersama
    const unit = [0, 1, 2, 3, 4, 5, 6].filter((c) => from.pos[c] === a && from.h[c] >= from.h[who]).sort((x, y) => from.h[x] - from.h[y])
    const path = []
    for (let k = 1; k <= last.n; k++) path.push(a + d * k)
    if (to.pos[who] !== path.at(-1)) path.push(to.pos[who]) // dipantulkan penonton (sorak/cemooh)
    if (calm) { disp = to; return }
    walking = true
    path.forEach((p, i) => later(HOP * i, () => {
      const P = [...disp.pos], H = [...disp.h]
      const base = P.filter((q, c) => q === p && !unit.includes(c)).length
      unit.forEach((c, k) => { P[c] = p; H[c] = base + k; hops[c]++ })
      disp = { pos: P, h: H }
      sfx('move')
    }))
    later(HOP * path.length, () => { disp = target; walking = false })
  }
  let shakerEl = $state()
  // dadu terbang dari mulut bumbung ke tempatnya di baris dadu, berputar sambil melengkung
  function flyFrom(node) {
    const f = (shakerEl && kotak(shakerEl)), t = kotak(node)
    if (!f || calm) return
    const dx = f.left + f.width * 0.7 - (t.left + t.width / 2), dy = f.top + f.height * 0.2 - (t.top + t.height / 2)
    node.animate([
      { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(0deg)` },
      { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 70}px) scale(1.45) rotate(380deg)`, offset: 0.5 },
      { transform: 'translate(0,0) scale(1) rotate(720deg)' },
    ], { duration: FLY, easing: 'cubic-bezier(.33,.66,.45,1)' })
  }

  // lintasan 16 petak mengelilingi papan 5x5: start kiri bawah, ke kanan, naik, ke kiri lewat atas, turun;
  // garis finis di antara petak 16 dan 1 (kolom kiri). Petak di luar 1..16 (lewat finis) ikut melingkar.
  function cellOf(s) {
    const i = (((s - 1) % 16) + 16) % 16
    if (i < 5) return [4, i]
    if (i < 8) return [8 - i, 4]
    if (i < 13) return [0, 12 - i]
    return [i - 12, 0]
  }
  let D = $derived(disp ?? { pos: v.pos, h: v.h })
  let stackN = $derived.by(() => {
    const n = {}
    D.pos.forEach((p) => (n[p] = (n[p] ?? 0) + 1))
    return n
  })
  function goatStyle(c) {
    const p = D.pos[c], h = D.h[c]
    // lewat garis finis ke depan: diparkir di lapangan dekat gapura finis
    const [r, col] = p > 16 ? [3.15, 1.05] : cellOf(p)
    const n = stackN[p] ?? 1
    // satuan % papan. Bidak 15% x 8%, punggung datarnya 59% dari bawah: bidak di atasnya duduk tepat di punggung.
    // Tumpukan tinggi dirapatkan supaya tetap muat (~1/2 petak ekstra ke atas; baris atas lebih sedikit).
    const w = MEEPLE ? 15 : 16, gh = MEEPLE ? 8 : 12
    const sit = MEEPLE ? 4.75 : 8
    const lift = Math.min(sit, (r === 0 ? 14 : 22) / Math.max(1, n - 1))
    return `left:${col * 20 + 10 - w / 2}%;top:${r * 20 + 20 - 1.4 - gh - h * lift}%;width:${w}%;z-index:${10 + h}`
  }

  // ---------- aksi ----------
  let mode = $state(null) // null | 'tile' | 'final'
  let cheer = $state(true)
  let pick = $state(null) // kartu tebakan akhir yang dipilih
  let key = $derived(`${v.seq}`)
  $effect(() => { key; mode = null; pick = null })
  let spots = $derived(new Set(myTurn && mode === 'tile' ? v.spots : []))
  let myTile = $derived(v.tiles.find((t) => t.id === me))
  const tileAt = (s) => v.tiles.find((t) => t.at === s)
  function placeTile(s) { if (spots.has(s)) { act({ a: 'tile', at: s, cheer }); sfx('click') } }
  function bet(c) { if (myTurn && v.tickets[c]) { act({ a: 'bet', c }); sfx('chip') } }
  function shake() { if (myTurn) act({ a: 'roll' }) }
  function final(win) { if (pick !== null) act({ a: 'final', c: pick, win }) }
  let canPartner = $derived(v.duo && myTurn && meP && !meP.partner)

  // dadu terakhir yang keluar: kocok dulu, baru hasilnya tampil
  let last = $derived(v.last)
  const dieBg = (d) => (d.die === 'grey' ? '#94a3b8' : G[d.die].hex)
  // dadu abu: angka hitam atau putih menentukan kambing gila mana yang (seharusnya) bergerak
  const dieFg = (d) => (d.die === 'grey' ? (d.grey === 5 ? '#111827' : '#ffffff') : d.die === 3 ? '#111827' : '#ffffff')
  let shown = $derived(v.out.map((d, i) => ({ ...d, i })))

  let legRes = $derived(v.leg_res)
  let finRes = $derived(v.final_res)
  let ranking = $derived([...v.players].sort((a, b) => b.money - a.money))
</script>

{#snippet goat(c, cls = '')}
  {#if ART['goat-' + G[c].f]}<img src={ART['goat-' + G[c].f]} alt="Kambing {G[c].n}" class="block w-full select-none {cls}" draggable="false" />
  {:else}<span class="grid aspect-[4/3] w-full place-items-center rounded-xl border-2 border-ink text-xl {cls}" style="background:{G[c].hex}">🐐</span>{/if}
{/snippet}

{#snippet legTable(res)}
  <p class="text-center font-bold">📊 Etape {res.leg} selesai</p>
  <div class="flex items-center justify-center gap-3 text-sm">
    <span class="flex items-center gap-1"><span class="w-10">{@render goat(res.first)}</span>1</span>
    <span class="flex items-center gap-1"><span class="w-10">{@render goat(res.second)}</span>2</span>
  </div>
  <ul class="flex flex-col gap-1 text-sm">
    {#each res.rows as r}
      <li class="flex items-center gap-1.5">{avatarOf(r.id)} <span class="truncate">{nameOf(r.id)}</span>
        <span class="flex gap-0.5">{#each r.bets as b}<span class="w-5">{@render ticket(b[0], b[1], 'text-[10px]')}</span>{/each}</span>
        {#if r.pyr}<span class="text-xs text-muted">🎲×{r.pyr}</span>{/if}
        {#if r.copy}<span class="text-xs text-sky-300">🤝+{r.copy}</span>{/if}
        <b class="ml-auto {r.delta > 0 ? 'text-emerald-300' : r.delta < 0 ? 'text-rose-300' : 'text-muted'}">{r.delta > 0 ? '+' : ''}{r.delta}</b></li>
    {/each}
  </ul>
{/snippet}

<!-- bidak papan: siluet berwarna, kambing gila menghadap kiri; flip = berjalan berlawanan arah hadapnya -->
{#snippet piece(c, flip)}
  {#if MEEPLE}
    <span class="block [&>svg]:block [&>svg]:h-auto [&>svg]:w-full [&>svg]:overflow-visible {(c >= 5) !== flip ? '-scale-x-100' : ''}"
      style="color:{G[c].hex};filter:drop-shadow(0 2px 0 rgba(15,11,30,.45))" role="img" aria-label="Kambing {G[c].n}">{@html MEEPLE}</span>
  {:else}{@render goat(c, flip ? '-scale-x-100' : '')}{/if}
{/snippet}

{#snippet die(d, cls = '')}
  <span class="grid size-9 shrink-0 place-items-center rounded-lg border-[3px] border-ink text-lg font-black shadow-[0_3px_0_#0f0b1e] {cls}"
    style="background:{dieBg(d)};color:{dieFg(d)}">{d.n}</span>
{/snippet}

{#snippet ticket(c, val, cls = '')}
  <span class="relative flex flex-col items-center rounded-lg border-2 border-ink px-1 pb-0.5 pt-1 font-black leading-none shadow-[0_2px_0_#0f0b1e] {c === 3 ? 'text-ink' : 'text-white'} {cls}"
    style="background:{G[c].hex}">{val}</span>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px] luas:items-start">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex items-center gap-2">
      <span class="chip shrink-0">Etape {v.leg}</span>
      <div class="min-w-24 flex-1 {v.phase === 'turn' ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    </div>

    <!-- papan: lintasan 16 petak mengelilingi lapangan tengah -->
    <div class="relative mx-auto aspect-square w-full select-none rounded-3xl border-4 border-ink shadow-2xl shadow-emerald-900/40"
      style="max-width:min(680px, var(--isi));background:{ART.board ? `url(${ART.board}) center/100% 100%` : 'radial-gradient(circle at 50% 45%,#65a30d,#3f6212 75%)'}">
      {#each { length: 16 } as _, k}
        {@const s = k + 1}
        {@const [r, c] = cellOf(s)}
        {@const t = tileAt(s)}
        <button class="absolute flex flex-col items-start justify-between rounded-xl border-2 p-1 text-left transition
          {spots.has(s) ? 'animate-pulse border-amber-300 bg-amber-200/60 cursor-pointer' : `cursor-default ${ART.board ? 'border-dashed border-ink/20' : 'border-ink/40'}`}
          {!spots.has(s) && !ART.board ? (s % 2 ? 'bg-[#e9d8a6]' : 'bg-[#dcc48e]') : ''}"
          style="left:{c * 20 + 0.6}%;top:{r * 20 + 0.6}%;width:18.8%;height:18.8%"
          disabled={!spots.has(s)} onclick={() => placeTile(s)} aria-label="Petak {s}{t ? `, penonton ${t.cheer ? 'bersorak' : 'mencemooh'} milik ${nameOf(t.id)}` : ''}">
          <span class="grid size-[clamp(.9rem,2.4vw,1.35rem)] place-items-center rounded-full border border-ink/40 bg-amber-50/85 text-[clamp(.5rem,1.3vw,.75rem)] font-black text-ink/70">{s}</span>
          {#if t}
            <span class="pop flex items-center gap-0.5">
              {#if ART[t.cheer ? 'cheer' : 'boo']}<img src={ART[t.cheer ? 'cheer' : 'boo']} alt="" class="size-[clamp(1.1rem,3.4vw,2rem)]" />
              {:else}<span class="grid size-6 place-items-center rounded-full text-xs font-black text-white {t.cheer ? 'bg-emerald-500' : 'bg-orange-500'}">{t.cheer ? '+1' : '−1'}</span>{/if}
              <span class="text-[clamp(.6rem,1.6vw,.9rem)]">{avatarOf(t.id)}</span>
            </span>
          {/if}
        </button>
      {/each}
      <!-- garis finis di antara petak 16 dan 1 -->
      <div class="pointer-events-none absolute left-[0.6%] top-[79.2%] z-[5] h-[1.6%] w-[18.8%] bg-[repeating-linear-gradient(90deg,#0f0b1e_0_8px,#fff_8px_16px)]"></div>
      {#if ART.finish}<img src={ART.finish} alt="" class="pointer-events-none absolute left-[19%] top-[74%] z-[6] w-[7%]" />{/if}

      <!-- kambing -->
      {#each G as _, c (c)}
        <div class="pointer-events-none absolute transition-[left,top] duration-200 ease-out" style={goatStyle(c)}>
          <!-- baris atas berjalan ke kiri untuk kambing balap (ke kanan untuk kambing gila): dibalik -->
          {#key hops[c]}<div class={hops[c] ? 'goat-hop' : ''}>{@render piece(c, D.pos[c] <= 16 && cellOf(D.pos[c])[0] === 0)}</div>{/key}
        </div>
      {/each}

      <!-- lapangan tengah: hasil etape (saat jeda antaretape) atau tiket taruhan, bumbung dadu, dadu yang sudah keluar -->
      {#if v.phase === 'leg' && legRes}
        <div data-theme="dark" class="pop absolute inset-[21%] z-30 flex flex-col gap-1.5 overflow-y-auto rounded-2xl border-2 border-ink bg-ink/90 p-2.5 text-white">
          {@render legTable(legRes)}
          <p class="mt-auto text-center text-xs text-muted">Etape berikutnya segera dimulai…</p>
        </div>
      {/if}
      <div class="absolute inset-[21%] flex flex-col items-center justify-between gap-1 py-1 {v.phase === 'leg' ? 'invisible' : ''}">
        <div class="flex w-full justify-center gap-[3%]">
          {#each RACERS as c}
            {@const val = v.tickets[c]}
            <button class="relative w-[17%] transition before:absolute before:-inset-x-0.5 before:-inset-y-2.5 enabled:hover:-translate-y-1 disabled:cursor-default {val ? '' : 'opacity-30'} {myTurn && val ? 'animate-pulse' : ''}"
              disabled={!myTurn || !val} onclick={() => bet(c)} aria-label="Ambil tiket taruhan kambing {G[c].n}{val ? ` nilai ${val}` : ', habis'}">
              {@render ticket(c, val ?? '–', 'w-full text-[clamp(.8rem,2.6vw,1.5rem)]')}
            </button>
          {/each}
        </div>
        <button class="relative flex items-center gap-2 rounded-2xl px-2 transition enabled:hover:scale-105 disabled:cursor-default {myTurn ? 'animate-pulse' : ''}"
          disabled={!myTurn} onclick={shake} aria-label="Ambil tiket bumbung dan kocok dadu">
          <span bind:this={shakerEl} class="block {stage === 'shake' ? 'bumbung-shake' : stage === 'fly' ? 'bumbung-tip' : ''}">
            {#if ART.bumbung}<img src={ART.bumbung} alt="" class="block w-[clamp(3rem,10vw,6rem)]" />{:else}<span class="text-5xl">🎲</span>{/if}
          </span>
          <span class="rounded-full bg-ink/80 px-2 py-0.5 text-[clamp(.6rem,1.6vw,.85rem)] font-bold text-white">{v.pyr_left} tiket</span>
        </button>
        <div class="flex min-h-9 flex-wrap justify-center gap-1">
          {#each shown as d (d.i)}
            {@const fresh = v.phase === 'show' && d.i === shown.length - 1}
            {@const cls = 'size-[clamp(1.5rem,4.5vw,2.25rem)] text-[clamp(.8rem,2.2vw,1.1rem)]'}
            <!-- dadu terbaru: kosong (tempatnya tetap) selama dikocok, lalu terbang keluar dari bumbung -->
            {#if fresh && stage === 'shake'}<span class="invisible">{@render die(d, cls)}</span>
            {:else if fresh && stage === 'fly'}<span class="relative z-40 block" use:flyFrom>{@render die({ ...d, n: face }, cls)}</span>
            {:else}<span class={fresh ? 'dice-land' : ''}>{@render die(d, cls)}</span>{/if}
          {/each}
        </div>
      </div>
    </div>
  </div>

  <aside class="sisi flex flex-col gap-3">
    <!-- kartu aksi: tinggi minimum tetap supaya panel di bawahnya tidak bergeser -->
    <div class="card relative h-[16rem] luas:h-[14rem] !p-3.5 {myTurn ? 'my-turn' : ''}"><div class="flex h-full flex-col gap-2.5 overflow-y-auto">
      {#if v.phase === 'over'}
        <p class="text-center text-xl font-bold">🏆 {ranking.filter((p) => p.money === ranking[0].money).map((p) => `${avatarOf(p.id)} ${p.name}`).join(' & ')} menang!</p>
        {#if finRes}
          <div class="flex items-center justify-center gap-3 text-sm">
            <span class="flex items-center gap-1"><span class="w-10">{@render goat(finRes.winner)}</span>Juara</span>
            <span class="flex items-center gap-1"><span class="w-10">{@render goat(finRes.loser)}</span>Juru kunci</span>
          </div>
          <ul class="flex flex-col gap-1 text-sm">
            {#each finRes.cards as k}
              <li class="flex items-center gap-2"><span class="w-5 shrink-0">{@render ticket(k.c, '')}</span>{avatarOf(k.id)} {nameOf(k.id)}
                <span class="text-xs text-muted">{k.kind === 'win' ? 'juara' : 'juru kunci'}</span>
                <b class="ml-auto {k.delta > 0 ? 'text-emerald-300' : 'text-rose-300'}">{k.delta > 0 ? '+' : ''}{k.delta}</b></li>
            {/each}
          </ul>
        {/if}
        {#if legRes}<div class="mt-1 flex flex-col gap-1.5 border-t border-tint/10 pt-2">{@render legTable(legRes)}</div>{/if}
      {:else if myTurn}
        <p class="font-bold">Giliranmu! Pilih satu aksi:</p>
        {#if mode === 'tile'}
          <div class="flex gap-2">
            <button class="btn flex-1 !py-2 text-sm {cheer ? 'bg-emerald-600 text-white' : 'bg-tint/10'}" onclick={() => (cheer = true)}>📣 Sorak +1</button>
            <button class="btn flex-1 !py-2 text-sm {!cheer ? 'bg-orange-600 text-white' : 'bg-tint/10'}" onclick={() => (cheer = false)}>👎 Cemooh −1</button>
          </div>
          <p class="text-xs text-muted">{v.spots.length ? 'Ketuk petak yang menyala di papan. Bukan petak 1, harus kosong, dan tidak boleh bersebelahan dengan penonton lain.' : 'Tidak ada petak yang bisa dipakai sekarang.'}</p>
          <button class="btn-ghost mt-auto !py-2 text-sm" onclick={() => (mode = null)}>Batal</button>
        {:else if mode === 'final'}
          <p class="text-xs text-muted">Pilih kartu kambing, lalu taruh tertutup di tumpukan juara atau juru kunci. Makin awal benar, makin besar hadiahnya (8, 5, 3, 2, 1). Salah = −1.</p>
          <div class="flex justify-center gap-1.5">
            {#each RACERS as c}
              <button class="w-[18%] rounded-lg transition disabled:opacity-20 {pick === c ? '-translate-y-1 ring-4 ring-amber-300' : ''}" disabled={!v.mine?.[c]} onclick={() => (pick = c)} aria-label="Kartu {G[c].n}">
                {@render ticket(c, '🐐', 'w-full py-1 text-base')}
              </button>
            {/each}
          </div>
          <div class="mt-auto flex gap-2">
            <button class="btn-primary flex-1 !py-2 text-sm" disabled={pick === null} onclick={() => final(true)}>🏆 Juara</button>
            <button class="btn flex-1 bg-slate-600 !py-2 text-sm text-white" disabled={pick === null} onclick={() => final(false)}>🐢 Juru kunci</button>
          </div>
          <button class="btn-ghost !py-1.5 text-sm" onclick={() => (mode = null)}>Batal</button>
        {:else}
          <ul class="flex flex-col gap-1.5 text-sm">
            <li>🎫 <b>Ketuk tiket</b> di tengah papan untuk bertaruh juara etape.</li>
            <li>🎲 <b>Ketuk bumbung</b>: ambil tiket bumbung (+1 koin di akhir etape) dan keluarkan satu dadu.</li>
          </ul>
          <div class="mt-auto grid grid-cols-2 gap-2">
            <button class="btn-ghost !px-2 !py-2 text-sm" onclick={() => (mode = 'tile')}>{myTile ? '📣 Pindah penonton' : '📣 Pasang penonton'}</button>
            <button class="btn-ghost !px-2 !py-2 text-sm" disabled={!meP?.cards} onclick={() => (mode = 'final')}>🃏 Tebak akhir</button>
          </div>
          {#if canPartner}
            {@const free = v.players.filter((p) => p.id !== me && !p.partner)}
            {#if free.length}
              <p class="text-xs text-muted">🤝 Kemitraan etape ini (bisa salin satu hadiah tiket mitra):</p>
              <div class="flex flex-wrap gap-1">{#each free as p (p.id)}<button class="chip !py-1 text-xs hover:bg-tint/20" onclick={() => act({ a: 'partner', id: p.id })}>{avatarOf(p.id)} {p.name}</button>{/each}</div>
            {/if}
          {/if}
        {/if}
      {:else}
        {#if last && v.phase === 'show'}
          <div class="flex items-center gap-3">
            {#if stage !== 'done'}<span class="dice-roll">{@render die({ ...last, n: face })}</span>{:else}<span class="dice-land">{@render die(last)}</span>{/if}
            <p class="text-sm">{avatarOf(last.by)} <b>{nameOf(last.by)}</b> {stage !== 'done' ? 'mengocok bumbung…' : `mengeluarkan dadu ${last.grey ? 'abu' : G[last.die].n.toLowerCase()} ${last.n}`}</p>
          </div>
          {#if stage === 'done'}<p class="text-sm text-fg-2">Kambing {G[last.who].n} {last.who >= 5 ? 'mundur' : 'maju'} {last.n} petak{last.grey && last.grey !== last.who ? ` (dadu ${G[last.grey].n.toLowerCase()}, tapi kambing ${G[last.who].n.toLowerCase()} yang wajib bergerak)` : ''}.</p>{/if}
        {:else}
          <p class="text-fg-2">{avatarOf(v.cur)} <b>{nameOf(v.cur)}</b> sedang memilih aksi…</p>
        {/if}
      {/if}
    </div></div>

    <!-- pemain -->
    <div class="card !p-3.5">
      <h3 class="mb-1.5 font-bold">Pemain</h3>
      {#each v.players as p (p.id)}
        <div class="flex flex-wrap items-center gap-1.5 rounded-xl px-1.5 py-1 {p.id === v.cur && v.phase !== 'over' ? 'bg-amber-300/15' : ''}">
          <span class="truncate text-sm">{avatarOf(p.id)} {p.name}{p.id === me ? ' (kamu)' : ''}</span>
          {#if p.partner}<span class="text-xs text-sky-300" title="Mitra">🤝{avatarOf(p.partner)}</span>{/if}
          <b class="ml-auto text-sm text-amber-300 tabular-nums">🪙 {p.money}</b>
          <div class="flex min-h-5 w-full flex-wrap items-center gap-0.5 pl-6">
            {#each p.bets as b}<span class="w-5">{@render ticket(b[0], b[1], 'text-[10px]')}</span>{/each}
            {#if p.pyr}<span class="text-xs text-muted">🎲×{p.pyr}</span>{/if}
          </div>
        </div>
      {/each}
    </div>

    <!-- tumpukan tebakan akhir (tertutup) -->
    <div class="card grid grid-cols-2 gap-2 !p-3.5 text-sm">
      {#each [['🏆 Juara akhir', v.win_pile], ['🐢 Juru kunci', v.lose_pile]] as [label, pile]}
        <div>
          <p class="mb-1 font-bold">{label}</p>
          <div class="flex flex-wrap gap-1">
            {#each pile as k, i}
              <span class="relative grid h-7 w-5 place-items-center rounded border-2 border-ink text-[10px]" style="background:{k.c !== null && k.c !== undefined ? G[k.c].hex : '#334155'}" title="{nameOf(k.id)}{i < 4 ? ` (hadiah ${FINAL[i]})` : ''}">{avatarOf(k.id)}</span>
            {/each}
            {#if !pile.length}<span class="text-xs text-faint">Belum ada</span>{/if}
          </div>
        </div>
      {/each}
    </div>

    <div class="card riwayat !p-3.5">
      <h3 class="mb-1.5 font-bold">Riwayat</h3>
      <ul class="flex h-36 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.log.length - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>

    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Lintasan 16 petak, garis finis di antara petak 16 dan 1. Lima kambing balap maju; kambing gila hitam & putih berlari mundur. Taruhan hanya untuk kambing balap.</li>
        <li>Kambing di petak yang sama selalu bertumpuk. Kambing yang bergerak membawa semua yang ada di atasnya, lalu mendarat di atas tumpukan tujuan. Yang lebih atas dihitung lebih depan.</li>
        <li>Giliranmu, pilih satu: ambil tiket taruhan teratas (5, 3, 2, 2); pasang atau pindah penonton; ambil tiket bumbung lalu keluarkan satu dadu; atau taruh kartu tebakan juara / juru kunci akhir.</li>
        <li>Dadu abu menggerakkan kambing gila sesuai warna angkanya. Kecuali: kalau hanya satu kambing gila yang membawa kambing balap, dia yang bergerak; kalau satu kambing gila tepat di atas yang lain, yang di atas yang bergerak.</li>
        <li>Penonton: bukan di petak 1, petak harus kosong, tidak bersebelahan dengan penonton lain. Pemiliknya dapat 1 koin setiap ada unit kambing mendarat. Sorak = maju 1 lagi (di atas tumpukan), cemooh = mundur 1 (di bawah tumpukan); untuk kambing gila arahnya terbalik.</li>
        <li>Etape selesai setelah 5 dari 6 dadu keluar. Tiket kambing juara etape = nilai tiket, kambing kedua = +1, lainnya = −1. Tiket bumbung = +1. Uang tidak bisa di bawah 0.</li>
        <li>Begitu ada kambing melewati garis finis (ke arah mana pun), balapan selesai: etape terakhir dihitung, lalu tebakan akhir dibuka sesuai urutan ditaruh: benar 8, 5, 3, 2, lalu 1; salah −1. Koin terbanyak menang, seri = menang bersama.</li>
        {#if v.duo}<li>6+ pemain: aksi kemitraan. Kamu dan mitramu masing-masing boleh menyalin satu hadiah tiket mitra di akhir etape (otomatis dipilih yang terbaik).</li>{/if}
      </ul>
    </Rules>
  </aside>
</div>

<style>
  /* bumbung dikocok: bergoyang cepat dengan poros di pangkal */
  .bumbung-shake { animation: bumbung-shake .18s ease-in-out infinite; transform-origin: 30% 85%; }
  @keyframes bumbung-shake {
    0%, 100% { transform: rotate(0) translate(0, 0); }
    25% { transform: rotate(-16deg) translate(-3px, -6px); }
    50% { transform: rotate(9deg) translate(3px, -2px); }
    75% { transform: rotate(-7deg) translate(-2px, -5px); }
  }
  /* bumbung dimiringkan untuk menuang dadu, lalu kembali */
  .bumbung-tip { animation: bumbung-tip .52s cubic-bezier(.3, 1.4, .5, 1) both; transform-origin: 30% 85%; }
  @keyframes bumbung-tip { 0% { transform: rotate(0); } 35% { transform: rotate(-28deg) translateY(-6px); } 100% { transform: rotate(0); } }
  /* kambing melompat satu petak */
  .goat-hop { animation: goat-hop .23s ease-out; }
  @keyframes goat-hop { 0% { transform: translateY(0); } 45% { transform: translateY(-60%) scaleY(1.05); } 85% { transform: translateY(4%) scaleY(.92); } 100% { transform: none; } }
  @media (prefers-reduced-motion: reduce) { .bumbung-shake, .bumbung-tip, .goat-hop { animation: none; } }
</style>
