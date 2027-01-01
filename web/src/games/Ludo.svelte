<script>
  import Rules from '../lib/Rules.svelte'
  import { onDestroy, untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { rolling } from '../lib/rolling.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TeamTag, { teamWin, teamMembers } from '../lib/TeamTag.svelte'

  const COLORS = [
    { n: 'Merah', hex: '#ef4444' }, { n: 'Hijau', hex: '#22c55e' }, { n: 'Kuning', hex: '#facc15' }, { n: 'Biru', hex: '#3b82f6' },
    { n: 'Ungu', hex: '#a855f7' }, { n: 'Oranye', hex: '#f97316' }, { n: 'Pink', hex: '#ec4899' }, { n: 'Tosca', hex: '#14b8a6' },
    { n: 'Cokelat', hex: '#a16207' }, { n: 'Abu', hex: '#64748b' },
  ]
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  const RAD = Math.PI / 180

  // Papan segi-S dalam satuan petak, titik (0,0) = pusat papan. S = 4 menghasilkan papan ludo klasik 15x15.
  // Lengan k (lebar 3, panjang 6) keluar dari sisi ke-k poligon tengah, searah jarum jam mulai dari kiri (merah).
  function board(S) {
    const sq = S === 4
    const a = 1.5 / Math.tan(Math.PI / S) // jarak pusat ke sisi poligon tengah (sisi = 3 petak)
    const arm = (k) => {
      const f = 180 + ((k % S) * 360) / S
      const u = [Math.cos(f * RAD), Math.sin(f * RAD)]
      return { f, u, r: [-u[1], u[0]] } // u = arah keluar, r = kanan kalau menghadap keluar
    }
    // lajur l: -1 kiri, 0 tengah, 1 kanan; d: 1 (dekat pusat) .. 6 (ujung)
    const at = (k, l, d) => {
      const { f, u, r } = arm(k)
      return { x: u[0] * (a + d - 0.5) + r[0] * l, y: u[1] * (a + d - 0.5) + r[1] * l, rot: f }
    }
    // 13 petak per lengan: kanan lengan k masuk (5), kiri lengan k+1 keluar (6), ujung lengan k+1 (2)
    const track = Array.from({ length: 13 * S }, (_, i) => {
      const k = Math.floor(i / 13), j = i % 13
      return j < 5 ? at(k, 1, 5 - j) : j < 11 ? at(k + 1, -1, j - 4) : at(k + 1, j === 11 ? 0 : 1, 6)
    })
    const home = Array.from({ length: S }, (_, k) => [5, 4, 3, 2, 1].map((d) => at(k, 0, d)))
    const fin = Array.from({ length: S }, (_, k) => { const { u } = arm(k), t = sq ? 1 : a * 0.55; return { x: u[0] * t, y: u[1] * t } })
    // kandang di celah antara lengan k dan k+1
    const rho = sq ? 4.5 * Math.SQRT2 : a + 6
    const rb = sq ? 3 : Math.min(2.8, rho * Math.sin(Math.PI / S) - 1.6)
    const base = Array.from({ length: S }, (_, k) => {
      const g = (180 + ((k + 0.5) * 360) / S) * RAD
      return { x: Math.cos(g) * rho, y: Math.sin(g) * rho }
    })
    const spot = sq ? 1 : rb * 0.42
    const R = 1.5 / Math.sin(Math.PI / S) // jari-jari sudut poligon tengah
    const poly = Array.from({ length: S }, (_, k) => {
      const g = (180 + ((k + 0.5) * 360) / S) * RAD
      return `${50 + 50 * Math.cos(g)}% ${50 + 50 * Math.sin(g)}%`
    }).join(',')
    const E = sq ? 7.5 : Math.max(Math.hypot(a + 6, 1.5), rho + rb) + 0.3
    return { S, sq, track, home, fin, base, rb, spot, R, poly, E }
  }

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let myTurn = $derived(v.cur === me && v.phase !== 'over')
  let curColor = $derived(v.players.find((p) => p.id === v.cur)?.color ?? 0)
  let B = $derived(board(v.sides ?? 4))
  // kocok dadu dulu, baru hasilnya tampil (server menahan hasil ~2,2 dtk di fase "show")
  const roll = rolling(() => ({ seq: v.seq, phase: v.phase }))
  let spin = $derived((roll.tick, Array.from({ length: v.two ? 2 : 1 }, () => 1 + Math.floor(Math.random() * 6))))
  let bonus = $derived(v.two ? v.dice?.length === 2 && v.dice[0] === v.dice[1] : v.die === 6)

  const SPOTS = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  function where(color, p, t) {
    if (p < 0) { const b = B.base[color]; return { x: b.x + SPOTS[t][0] * B.spot, y: b.y + SPOTS[t][1] * B.spot } }
    const L = 13 * B.S
    if (p <= L - 2) return B.track[(color * 13 + p) % L]
    if (p <= L + 3) return B.home[color][p - L + 1]
    return B.fin[color]
  }

  // progres yang ditampilkan: bidak berjalan petak demi petak. Satu animasi per bidak: state baru di tengah jalan
  // hanya mengganti tujuan (dulu tiap state memulai animasi baru -> beberapa berjalan bersamaan dan bidak melesat).
  const STEP_MS = 180
  let disp = $state({})
  const goal = {}, walking = {}
  let timers = []
  onDestroy(() => timers.forEach(clearTimeout))
  function walk(k) {
    if (disp[k] < goal[k]) { disp[k]++; sfx('move'); timers.push(setTimeout(() => walk(k), STEP_MS)) }
    else walking[k] = false
  }
  $effect(() => {
    for (const p of v.players) p.tokens.forEach((np, t) => {
      const k = `${p.id}-${t}`
      const op = untrack(() => disp[k])
      goal[k] = np
      // pertama tampil, keluar kandang (1 lompatan), atau dimakan (kembali ke kandang): langsung
      if (op === undefined || op < 0 || np < op || np - op > 12) { if (op !== undefined && op < 0 && np >= 0) sfx('move'); disp[k] = np }
      else if (np > op && !walking[k]) { walking[k] = true; walk(k) }
    })
  })

  let tokens = $derived(v.players.flatMap((p) => p.tokens.map((_, t) => {
    const k = `${p.id}-${t}`, prog = disp[k] ?? p.tokens[t]
    return { k, pid: p.id, t, color: p.color, prog, at: where(p.color, prog, t), can: myTurn && p.id === (v.side ?? me) && v.movable.includes(t) }
  })))
  // beberapa bidak di petak yang sama: digeser sedikit supaya semua terlihat
  let stackIdx = $derived.by(() => {
    const seen = {}, out = {}
    for (const tk of tokens) { if (tk.prog < 0) continue; const key = `${tk.at.x.toFixed(2)},${tk.at.y.toFixed(2)}`; out[tk.k] = [seen[key] ?? 0, key]; seen[key] = (seen[key] ?? 0) + 1 }
    for (const k in out) out[k].push(seen[out[k][1]])
    return out
  })
  const pct = (x) => `${((x + B.E) * 100) / (2 * B.E)}%`
  const size = (w) => `${(w * 100) / (2 * B.E)}%`
  // kotak berukuran w berpusat di (x, y)
  const box = (x, y, w, h = w) => `left:${pct(x - w / 2)};top:${pct(y - h / 2)};width:${size(w)};height:${size(h)}`
  function style(tk) {
    const [i, , n] = stackIdx[tk.k] ?? [0, '', 1]
    const shrink = n > 1 ? 0.72 : 1, off = n > 1 ? (i - (n - 1) / 2) * 0.28 : 0
    return box(tk.at.x + off, tk.at.y + off * 0.5, shrink)
  }
  // pilih bidak dulu (disorot + tujuan ditampilkan), ketuk lagi bidaknya atau petak tujuan untuk jalan
  let sel = $state(null)
  let selKey = $derived(`${v.seq}-${v.phase}`)
  $effect(() => { selKey; sel = null })
  // pemilik bidak yang dijalankan giliran ini (mode tim: bisa bidak kawan kalau bidak sendiri sudah finis)
  let mineP = $derived(v.players.find((p) => p.id === (v.side ?? me)))
  let dest = $derived.by(() => {
    if (sel === null || !mineP) return null
    const cur = mineP.tokens[sel]
    return where(mineP.color, cur < 0 ? 0 : Math.min(cur + v.die, v.finish), sel)
  })
  function tapTok(tk) {
    if (!tk.can) return
    if (sel === tk.t) go()
    else sel = tk.t
  }
  function go() {
    if (sel === null) return
    act({ a: 'move', tok: sel })
    sel = null
  }
  let center = $derived(
    `conic-gradient(from ${-90 - 180 / B.S}deg, ${Array.from({ length: B.S }, (_, k) => `${COLORS[k].hex} ${(k * 360) / B.S}deg ${((k + 1) * 360) / B.S}deg`).join(',')})`,
  )
  let rules = $derived(v.two
    ? ['Butuh jumlah kedua dadu minimal 10 (kombinasi apa pun) untuk mengeluarkan bidak dari kandang.', 'Bidak maju sebanyak jumlah kedua dadu. Dapat giliran lagi kalau dadu kembar, memakan bidak lawan, atau bidak sampai finis. Tiga kali kembar berturut-turut membuat giliran hangus.']
    : ['Butuh angka 6 untuk mengeluarkan bidak dari kandang.', 'Dapat giliran lagi kalau melempar 6, memakan bidak lawan, atau bidak sampai finis. Tiga kali 6 berturut-turut membuat giliran hangus.'])
</script>

{#snippet die(n, small, cls = '', hot = bonus)}
  <span class="grid grid-cols-3 grid-rows-3 gap-1 rounded-2xl border-4 border-ink bg-white shadow-[0_6px_0_#0f0b1e] {small ? 'size-16 p-2' : 'size-24 p-3'} {cls}">
    {#each { length: 9 } as _, i}
      <span class="rounded-full {PIPS[n].includes(i) ? (hot ? 'bg-red-500' : 'bg-ink') : ''}"></span>
    {/each}
  </span>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class={v.phase === 'over' ? 'invisible' : ''}><Timer left={v.left_ms} total={v.total_ms} /></div>
    <div class="relative mx-auto aspect-square w-full select-none overflow-hidden border-4 border-ink bg-slate-200 shadow-2xl shadow-violet-900/40
      {B.sq ? 'rounded-3xl' : 'rounded-full'}" style="max-width:min({B.sq ? 620 : 760}px, var(--isi))">
      <!-- kandang -->
      {#each B.base as b, i}
        {#if B.sq}
          <div class="absolute p-[2.2%]" style="{box(b.x, b.y, 6)};background:{COLORS[i].hex}"><div class="size-full rounded-[18%] bg-white/95 shadow-inner"></div></div>
        {:else}
          <div class="absolute rounded-full p-[1%]" style="{box(b.x, b.y, 2 * B.rb)};background:{COLORS[i].hex}"><div class="size-full rounded-full bg-white/95 shadow-inner"></div></div>
        {/if}
        {#each SPOTS as _, t}
          {@const s = where(i, -1, t)}
          <span class="absolute rounded-full" style="{box(s.x, s.y, 0.8)};background:{COLORS[i].hex}33;box-shadow:inset 0 0 0 3px {COLORS[i].hex}"></span>
        {/each}
      {/each}
      <!-- lintasan & jalur pulang -->
      {#each B.track as c, i}
        <div class="absolute grid place-items-center border border-slate-300 text-[clamp(.4rem,1.4vw,.9rem)]"
          style="{box(c.x, c.y, 1)};transform:rotate({c.rot}deg);background:{i % 13 === 0 ? COLORS[i / 13].hex : '#f8fafc'}">
          {#if i % 13 === 0}<span class="inline-block rotate-180 text-white/90">➜</span>{:else if i % 13 === 8}<span class="opacity-40" style="transform:rotate({-c.rot}deg)">⭐</span>{/if}
        </div>
      {/each}
      {#each B.home as cells, ci}
        {#each cells as c}
          <div class="absolute border border-slate-300" style="{box(c.x, c.y, 1)};transform:rotate({c.rot}deg);background:{COLORS[ci].hex}"></div>
        {/each}
      {/each}
      <!-- finis -->
      {#if B.sq}
        <div class="absolute" style="{box(0, 0, 3)};background:{center}"></div>
      {:else}
        <div class="absolute" style="{box(0, 0, 2 * B.R)};background:{center};clip-path:polygon({B.poly})"></div>
      {/if}

      <!-- bidak -->
      {#if dest}
        <!-- petak tujuan bidak terpilih -->
        <button class="absolute z-30 grid cursor-pointer place-items-center" style={box(dest.x, dest.y, 1.25)} onclick={go} aria-label="Jalankan bidak ke petak ini">
          <span class="absolute inset-0 animate-ping rounded-full bg-amber-300/60"></span>
          <span class="relative size-[80%] rounded-full border-[3px] border-dashed border-amber-400 bg-amber-200/70 shadow-[0_0_12px_rgba(251,191,36,.9)]"></span>
        </button>
      {/if}
      {#each tokens as tk (tk.k)}
        {@const picked = tk.can && sel === tk.t}
        <button class="absolute p-[0.4%] transition-all duration-[170ms] ease-out {tk.can ? 'cursor-pointer' : ''} {picked ? 'z-40 scale-125' : tk.can ? 'z-20' : 'z-10'}"
          style={style(tk)} disabled={!tk.can} onclick={() => tapTok(tk)} aria-pressed={tk.can ? picked : undefined}
          aria-label="Bidak {COLORS[tk.color].n} {tk.t + 1}{picked ? ' (terpilih, ketuk lagi untuk jalan)' : tk.can ? ' (bisa jalan)' : ''}">
          {#if tk.can}<span class="absolute -inset-[45%]"></span>{/if}
          {#if tk.can}<span class="pointer-events-none absolute -inset-[25%] rounded-full {picked ? 'bg-amber-300/70' : 'animate-ping bg-amber-300/70'}"></span>{/if}
          <!-- {#key prog}: lompatan kecil tiap pindah petak -->
          {#key tk.prog}
            <span class="relative block size-full rounded-full border-2 border-ink shadow-[0_2px_0_#0f0b1e] sm:border-[3px] {tk.can ? '' : 'ludo-hop'}
              {picked ? 'ring-4 ring-amber-300 shadow-[0_0_16px_6px_rgba(251,191,36,.85)]' : tk.can ? 'ludo-blink ring-[3px] ring-amber-300' : ''}"
              style="background:radial-gradient(circle at 35% 30%, #fff 0 12%, {COLORS[tk.color].hex} 13%)">
              {#if tk.prog >= v.finish}<span class="absolute inset-0 grid place-items-center text-[clamp(.35rem,1.1vw,.7rem)]">⭐</span>{/if}
            </span>
          {/key}
        </button>
      {/each}
    </div>
  </div>

  <aside class="sisi flex flex-col gap-3">
    <!-- tinggi tetap supaya kartu di bawahnya tidak bergeser -->
    <div class="card relative flex min-h-[15.5rem] flex-col items-center gap-3 !p-4 text-center {myTurn ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        <p class="text-5xl">🏆</p>
        {#if v.teams}
          <p class="text-xl font-bold">{teamWin(v.players, v.winner)}</p>
          <p class="text-sm text-fg-2">{teamMembers(v.players, v.winner)}</p>
        {:else}<p class="text-xl font-bold">{nameOf(v.winner)} menang!</p>{/if}
      {:else}
        <p class="text-sm">Giliran <b style="color:color-mix(in srgb,{COLORS[curColor].hex} 55%,var(--fg))">{avatarOf(v.cur)} {nameOf(v.cur)}</b>{#if v.side && v.side !== v.cur}<span class="text-muted"> · 🤝 menjalankan bidak {nameOf(v.side)}</span>{/if}</p>
        <button class="relative flex gap-2 rounded-3xl transition active:translate-y-1 disabled:cursor-default
          {myTurn && v.phase === 'roll' ? 'animate-pulse cursor-pointer' : ''}"
          disabled={!(myTurn && v.phase === 'roll')} onclick={() => act({ a: 'roll' })} aria-label="Lempar dadu">
          {#if roll.on}
            {#each spin as n}{@render die(n, v.two, 'dice-roll', false)}{/each}
          {:else if v.dice?.length}
            {#key roll.on}{#each v.dice as n}{@render die(n, v.two, v.phase === 'roll' ? 'opacity-50' : 'dice-land')}{/each}{/key}
          {:else}
            {#each { length: v.two ? 2 : 1 } as _}
              <span class="grid place-items-center rounded-2xl border-4 border-ink bg-white shadow-[0_6px_0_#0f0b1e] {v.two ? 'size-16 text-3xl' : 'size-24 text-4xl'}">🎲</span>
            {/each}
          {/if}
        </button>
        {#if v.dice?.length && v.roller && !roll.on}
          <p class="-mt-1 text-xs text-muted">{v.phase === 'roll' ? 'Lemparan terakhir' : 'Hasil'} {nameOf(v.roller)}: <b class="text-fg">{v.dice.join(' + ')}{v.two ? ` = ${v.dice[0] + v.dice[1]}` : ''}</b></p>
        {/if}
        {#if v.phase === 'show'}<p class="font-semibold">{roll.on ? 'Mengocok dadu…' : `${myTurn ? 'Kamu' : nameOf(v.cur)} dapat ${v.die}!`}</p>
        {:else if myTurn && v.phase === 'roll'}<p class="font-semibold">Ketuk dadu untuk melempar!</p>
        {:else if myTurn && v.phase === 'move'}
          {@const out = mineP && v.movable.some((t) => mineP.tokens[t] < 0)}
          <p class="font-semibold">{sel === null ? (out ? `Dapat ${v.two ? 'dadu ' + v.dice.join('+') : '6'}! Ketuk bidak yang berkedip untuk mengeluarkannya dari kandang${v.movable.some((t) => mineP.tokens[t] >= 0) ? ', atau jalankan bidak lain' : ''}.` : `Ketuk bidak yang berkedip untuk memilih (jalan ${v.die} langkah)`) : `Bidak ${sel + 1} terpilih. Ketuk lagi bidaknya atau petak tujuan yang berkedip untuk jalan.`}</p>
          {#if sel !== null}<button class="btn-primary" onclick={go}>Jalankan bidak {sel + 1}</button>{/if}
        {:else}<p class="text-sm text-muted">{v.phase === 'move' ? 'Sedang memilih bidak…' : 'Sedang melempar dadu…'}</p>{/if}
      {/if}
    </div>

    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Pemain</h3>
      {#each v.players as p (p.id)}
        <div class="flex items-center gap-2 rounded-xl px-2 py-1.5 {p.id === v.cur && v.phase !== 'over' ? 'bg-tint/10' : ''}">
          <span class="size-4 rounded-full border-2 border-ink" style="background:{COLORS[p.color].hex}"></span>
          {#if v.teams}<TeamTag t={p.team} />{/if}
          <span class="flex-1 truncate">{avatarOf(p.id)} {p.name}{p.id === me ? ' (kamu)' : ''}</span>
          <span class="text-sm text-amber-300" title="Bidak di finis">🏁 {p.home}/{p.tokens.length}</span>
        </div>
      {/each}
    </div>

    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
        {#if !v.log.length}<li class="text-faint">{v.two ? 'Lempar jumlah minimal 10' : 'Lempar 6'} untuk mengeluarkan bidak dari kandang.</li>{/if}
      </ul>
    </div>

    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        {#each rules as r}<li>{r}</li>{/each}
        <li>Mendarat di petak bidak lawan = bidak lawan kembali ke kandang, kecuali di petak ⭐ dan petak start (aman).</li>
        <li>{v.two ? 'Angka berlebih tetap masuk finis.' : 'Masuk finis harus dengan angka yang pas.'} Yang pertama memasukkan semua bidaknya menang.</li>
        <li>Kalau waktu habis, dadu dilempar dan bidak dijalankan otomatis.</li>
        {#if v.teams}<li>Mode tim: bidak kawan setim tidak bisa dimakan. Kalau bidakmu sudah finis semua, kamu menjalankan bidak kawan. Tim menang kalau semua bidak anggotanya finis.</li>{/if}
      </ul>
    </Rules>
  </aside>
</div>

<style>
  /* bidak yang bisa jalan berkedip (termasuk yang di kandang saat dapat 6) */
  .ludo-blink { animation: ludo-blink 0.8s ease-in-out infinite; }
  @keyframes ludo-blink { 50% { transform: scale(1.18); filter: brightness(1.35) drop-shadow(0 0 6px #fbbf24); } }
  /* lompatan kecil tiap pindah petak */
  .ludo-hop { animation: ludo-hop 0.17s ease-out; }
  @keyframes ludo-hop { 40% { transform: translateY(-28%) scale(1.06); } }
</style>
