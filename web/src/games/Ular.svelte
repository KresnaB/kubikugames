<script>
  import { flip } from 'svelte/animate'
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { rolling } from '../lib/rolling.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TeamTag, { teamWin } from '../lib/TeamTag.svelte'

  // gambar dari Neon (glob: aman walau file belum ada)
  const ART = Object.fromEntries(Object.entries(import.meta.glob('../assets/ular/*.svg', { eager: true, query: '?url', import: 'default' }))
    .map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  const RAW = Object.fromEntries(Object.entries(import.meta.glob('../assets/ular/{head,pawn}.svg', { eager: true, query: '?raw', import: 'default' }))
    .map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#a16207', '#64748b']
  const SNAKE = ['#22c55e', '#ef4444', '#a855f7', '#f59e0b', '#0ea5e9', '#ec4899', '#84cc16']
  // warna petak & tangga per tema
  const THEME = {
    hutan: { name: 'Hutan', a: '#dcfce7a6', b: '#fef9c3a6', num: '#14532d', rail: '#92400e', rung: '#d97706' },
    laut: { name: 'Dasar Laut', a: '#bae6fda6', b: '#e0f2fea6', num: '#0c4a6e', rail: '#c2410c', rung: '#fb923c' },
    permen: { name: 'Negeri Permen', a: '#fbcfe8a6', b: '#f5d0fea6', num: '#831843', rail: '#dc2626', rung: '#fef2f2' },
    angkasa: { name: 'Luar Angkasa', a: '#312e81cc', b: '#1e1b4bcc', num: '#e0e7ff', rail: '#94a3b8', rung: '#e2e8f0' },
    gurun: { name: 'Gurun', a: '#fde68aa6', b: '#fed7aaa6', num: '#78350f', rail: '#78350f', rung: '#b45309' },
  }
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let N = $derived(v.side)
  let LAST = $derived(N * N)
  let T = $derived(THEME[v.theme] ?? THEME.hutan)
  let myTurn = $derived(v.cur === me && v.phase === 'roll')
  const col = (id) => COLORS[v.players.find((p) => p.id === id)?.color % 10]

  // koordinat dalam satuan petak. Petak 1 kiri bawah, berkelok ke atas. Baris ekstra di bawah papan = garis start (petak 0).
  function xy(pos, i = 0) {
    if (pos <= 0) return { x: 0.7 + i * Math.min(0.95, (N - 1.4) / Math.max(v.players.length - 1, 1)), y: N + 0.5 }
    const r = Math.floor((pos - 1) / N), k = (pos - 1) % N
    return { x: (r % 2 ? N - 1 - k : k) + 0.5, y: N - 1 - r + 0.5 }
  }
  // petak ditampilkan baris demi baris dari atas
  let cells = $derived(Array.from({ length: N * N }, (_, j) => {
    const r = N - 1 - Math.floor(j / N), c = j % N
    return r * N + (r % 2 ? N - c : c + 1)
  }))

  // badan ular: kurva berkelok dari kepala ke ekor (makin ke ujung makin kecil liukannya)
  function curve(h, t) {
    const a = xy(h), b = xy(t)
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy)
    const px = -dy / L, py = dx / L, waves = Math.max(1, Math.round(L / 2)), amp = Math.min(0.3, 0.12 + L * 0.03)
    return Array.from({ length: 49 }, (_, i) => {
      const s = i / 48, o = amp * Math.sin(s * waves * 2 * Math.PI) * Math.sin(Math.PI * s)
      return { x: a.x + dx * s + px * o, y: a.y + dy * s + py * o }
    })
  }
  const d = (pts) => 'M' + pts.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('L')
  let snakes = $derived(v.snakes.map(([h, t], i) => {
    const pts = curve(h, t), a = pts[0], b = pts[1]
    return { h, t, pts, d: d(pts), c: SNAKE[i % SNAKE.length], rot: (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI + 90 }
  }))
  let ladders = $derived(v.ladders.map(([lo, hi]) => {
    const a = xy(lo), b = xy(hi), L = Math.hypot(b.x - a.x, b.y - a.y)
    const px = (-(b.y - a.y) / L) * 0.17, py = ((b.x - a.x) / L) * 0.17
    const n = Math.max(2, Math.round(L / 0.42))
    const rungs = Array.from({ length: n - 1 }, (_, i) => { const s = (i + 1) / n; return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s } })
    return { lo, hi, a, b, px, py, rungs }
  }))
  const jumpAt = (c) => v.ladders.find((l) => l[0] === c) ? 'ladder' : v.snakes.find((s) => s[0] === c) ? 'snake' : null

  // posisi pion (kiri-atas) dalam % kotak papan; pion sepetak digeser supaya semua terlihat
  const W = 0.62
  function place(x, y, w = W) {
    return { left: ((x - w / 2) / N) * 100, top: ((y - w * 0.6) / (N + 1)) * 100 }
  }
  let pawns = $derived.by(() => {
    const at = {}
    return v.players.map((p, i) => {
      const n = v.players.filter((q) => q.pos === p.pos).length
      const k = (at[p.pos] = (at[p.pos] ?? -1) + 1)
      let { x, y } = xy(p.pos, i)
      const w = p.pos <= 0 ? 0.7 : n > 1 ? 0.5 : W
      if (p.pos > 0 && n > 1) { const g = Math.ceil(Math.sqrt(n)); x += ((k % g) - (g - 1) / 2) * 0.28; y += (Math.floor(k / g) - (Math.ceil(n / g) - 1) / 2) * 0.24 }
      return { ...p, w, ...place(x, y, w) }
    })
  })

  // animasi gerakan terakhir: jalan petak demi petak (melompat kecil), lalu memanjat tangga / meluncur di badan ular.
  // Satu animasi WAAPI di atas posisi akhir (posisi dasar langsung = tujuan, jadi tidak ada lompatan balik).
  const els = {}
  let lastSeq = -1
  $effect(() => {
    const mv = v.mv, seq = v.seq
    if (v.phase !== 'move' && v.phase !== 'over') return
    if (!mv || seq === lastSeq) return
    lastSeq = seq
    const el = els[mv.id]
    if (!el) return
    const pw = pawns.find((p) => p.id === mv.id), w = pw.w
    const frames = [], STEP = v.step_ms, JUMP = mv.to !== mv.land ? v.jump_ms : 0
    const total = (mv.land - mv.from) * STEP + JUMP
    if (!total) return
    const pos = (q, x, y) => { const s = place(x, y, w); return { left: `${s.left}%`, top: `${s.top}%`, transform: q } }
    const idx = v.players.findIndex((p) => p.id === mv.id)
    let t = 0
    const push = (pt, q = 'none') => frames.push({ ...pos(q, pt.x, pt.y), offset: Math.min(1, t / total) })
    push(xy(mv.from, idx))
    for (let c = mv.from + 1; c <= mv.land; c++) {
      const a = xy(c - 1, idx), b = xy(c)
      t += STEP / 2; push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 'translateY(-35%) scale(1.08)')
      t += STEP / 2; push(b)
      setTimeout(() => sfx('move'), t)
    }
    if (JUMP) {
      const sn = snakes.find((s) => s.h === mv.land)
      const path = sn ? sn.pts : [xy(mv.land), xy(mv.to)]
      const t0 = t
      setTimeout(() => sfx(sn ? 'hit' : 'win'), t0)
      path.forEach((pt, i) => { t = t0 + (JUMP * i) / (path.length - 1); push(pt, sn ? `rotate(${(i % 6) * 10 - 25}deg)` : 'scale(1.15)') })
    }
    // posisi akhir yang sebenarnya (sudah digeser kalau sepetak dengan pion lain)
    frames[frames.length - 1] = { left: `${pw.left}%`, top: `${pw.top}%`, transform: 'none', offset: 1 }
    el.animate(frames, { duration: total, easing: 'linear' })
  })

  const roll = rolling(() => ({ seq: v.seq, phase: v.phase }))
  let spin = $derived((roll.tick, Array.from({ length: v.nd }, () => 1 + Math.floor(Math.random() * 6))))
  let sum = $derived(v.dice.reduce((a, b) => a + b, 0))
  let status = $derived.by(() => {
    if (v.phase === 'over') return v.teams ? `${nameOf(v.winner)} sampai di petak ${LAST}! Menang bersama ${v.players.filter((p) => p.id !== v.winner && p.team === v.players.find((q) => q.id === v.winner)?.team).map((p) => p.name).join(' & ')}.` : `${nameOf(v.winner)} sampai di petak ${LAST}!`
    const who = v.cur === me ? 'Kamu' : nameOf(v.cur)
    if (v.phase === 'show') return roll.on ? 'Mengocok dadu…' : `${who} dapat ${sum}!`
    if (v.phase === 'move') {
      const j = v.mv && v.mv.to !== v.mv.land ? (v.mv.to > v.mv.land ? ' Naik tangga!' : ' Dimakan ular!') : ''
      return `${nameOf(v.mv?.id)} maju ${sum} langkah.${j}`
    }
    return myTurn ? 'Giliranmu! Ketuk dadu untuk melempar.' : `Giliran ${nameOf(v.cur)}…`
  })
  let ranking = $derived([...v.players].sort((a, b) => b.pos - a.pos))
</script>

{#snippet die(n, cls = '')}
  <span class="grid size-14 grid-cols-3 grid-rows-3 gap-0.5 rounded-xl border-[3px] border-ink bg-white p-1.5 shadow-[0_4px_0_#0f0b1e] {cls}">
    {#each { length: 9 } as _, i}<span class="rounded-full {PIPS[n].includes(i) ? 'bg-ink' : ''}"></span>{/each}
  </span>
{/snippet}

{#snippet pawn(color, cls = '')}
  {#if RAW.pawn}<span class="block [&>svg]:block [&>svg]:h-auto [&>svg]:w-full {cls}" style="color:{color}">{@html RAW.pawn}</span>
  {:else}<span class="block aspect-square rounded-full border-2 border-ink {cls}" style="background:radial-gradient(circle at 35% 30%, #fff 0 14%, {color} 15%)"></span>{/if}
{/snippet}

<div class="flex flex-col gap-3">
  <div use:pindah={'kepala'} class="flex items-center gap-2">
    <span class="chip min-w-0 truncate">🗺️ {T.name} · {N}×{N} · {v.nd} 🎲</span>
    <div class="min-w-10 flex-1 {v.phase === 'roll' ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    <Rules title="Aturan" compact>
      <ul class="list-disc space-y-1 pl-4">
        <li>Bergiliran lempar dadu lalu jalankan pion sebanyak jumlah dadu, mulai dari petak 1 di kiri bawah, berkelok naik.</li>
        <li>Berhenti di kaki tangga = naik ke ujung atasnya. Berhenti di kepala ular = turun ke ekornya.</li>
        <li>Pemain pertama yang sampai di petak {LAST} menang. Angka berlebih tetap dihitung sampai finis.</li>
        <li>Papan dan jumlah dadu menyesuaikan jumlah pemain: 2-3 pemain 10×10 dengan 1 dadu, 4-5 pemain 11×11 dengan 2 dadu, 6-7 pemain 12×12 dengan 3 dadu, 8-10 pemain 13×13 dengan 4 dadu.</li>
        <li>Letak ular dan tangga diacak tiap permainan. Ada 5 tema map: Hutan, Dasar Laut, Negeri Permen, Luar Angkasa, dan Gurun.</li>
        <li>Kalau waktu habis, dadu dilempar otomatis.</li>
        {#if v.teams}<li>Mode tim: anggota pertama yang sampai finis memenangkan seluruh timnya.</li>{/if}
      </ul>
    </Rules>
  </div>

  <div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
    <!-- papan + baris start di bawahnya -->
    <div class="relative mx-auto w-full select-none overflow-hidden rounded-3xl border-4 border-ink shadow-2xl shadow-indigo-950/50"
      style="aspect-ratio:{N}/{N + 1};max-width:min(720px, calc(var(--isi) * {N / (N + 1)}));background:{ART[`bg-${v.theme}`] ? `url(${ART[`bg-${v.theme}`]}) center/cover` : '#14532d'}">
      <div class="absolute inset-x-0 top-0 grid" style="height:{(N / (N + 1)) * 100}%;grid-template-columns:repeat({N},1fr)">
        {#each cells as c, j (c)}
          {@const jump = jumpAt(c)}
          <div class="relative border-[0.5px] border-black/10" style="background:{(Math.floor(j / N) + (j % N)) % 2 ? T.a : T.b}">
            <span class="absolute left-[8%] top-[4%] font-bold leading-none text-[clamp(.38rem,1.15vw,.72rem)]" style="color:{T.num};opacity:{jump ? 1 : 0.7}">{c}</span>
            {#if c === LAST}
              {#if ART.trophy}<img src={ART.trophy} alt="Finis" class="absolute inset-[14%] size-[72%]" />{:else}<span class="absolute inset-0 grid place-items-center text-[clamp(.8rem,2.5vw,1.6rem)]">🏆</span>{/if}
            {/if}
          </div>
        {/each}
      </div>
      <div class="absolute inset-x-0 bottom-0 flex items-center justify-end bg-ink/80 pr-[2%] text-[clamp(.5rem,1.4vw,.8rem)] font-black tracking-widest text-white/60" style="height:{100 / (N + 1)}%">START ➜ 1</div>

      <svg class="pointer-events-none absolute inset-0 size-full" viewBox="0 0 {N} {N + 1}" preserveAspectRatio="none" aria-hidden="true">
        {#each ladders as l (l.lo)}
          <g stroke-linecap="round">
            {#each [1, -1] as s}
              <line x1={l.a.x + s * l.px} y1={l.a.y + s * l.py} x2={l.b.x + s * l.px} y2={l.b.y + s * l.py} stroke="#0f0b1e" stroke-width=".16" />
            {/each}
            {#each l.rungs as r}
              <line x1={r.x + l.px} y1={r.y + l.py} x2={r.x - l.px} y2={r.y - l.py} stroke="#0f0b1e" stroke-width=".14" />
              <line x1={r.x + l.px} y1={r.y + l.py} x2={r.x - l.px} y2={r.y - l.py} stroke={T.rung} stroke-width=".07" />
            {/each}
            {#each [1, -1] as s}
              <line x1={l.a.x + s * l.px} y1={l.a.y + s * l.py} x2={l.b.x + s * l.px} y2={l.b.y + s * l.py} stroke={T.rail} stroke-width=".09" />
            {/each}
          </g>
        {/each}
        {#each snakes as s (s.h)}
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d={s.d} stroke="#0f0b1e" stroke-width=".32" />
            <path d={s.d} stroke={s.c} stroke-width=".23" />
            <path d={s.d} stroke="#0f0b1e" stroke-opacity=".28" stroke-width=".23" stroke-dasharray=".08 .18" />
            <path d={s.d} stroke="#fff" stroke-opacity=".3" stroke-width=".07" transform="translate(-.04 -.04)" />
          </g>
        {/each}
      </svg>

      <!-- kepala ular menghadap menjauhi badannya -->
      {#each snakes as s (s.h)}
        {@const p = s.pts[0]}
        <span class="snake-head pointer-events-none absolute [&>svg]:size-full" style="left:{((p.x - 0.36) / N) * 100}%;top:{((p.y - 0.36) / (N + 1)) * 100}%;width:{(0.72 / N) * 100}%;height:{(0.72 / (N + 1)) * 100}%;color:{s.c};rotate:{s.rot}deg">
          {#if RAW.head}{@html RAW.head}{:else}<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="currentColor" stroke="#0f0b1e" /><circle cx="3.5" cy="4" r="1" fill="#fff" /><circle cx="6.5" cy="4" r="1" fill="#fff" /></svg>{/if}
        </span>
      {/each}

      <!-- pion -->
      {#each pawns as p (p.id)}
        <div bind:this={els[p.id]} class="absolute z-20 drop-shadow-[0_2px_1px_rgba(0,0,0,.45)] {p.id === v.cur && v.phase === 'roll' ? 'z-30' : ''}"
          style="left:{p.left}%;top:{p.top}%;width:{(p.w / N) * 100}%">
          {@render pawn(COLORS[p.color % 10], p.id === v.cur && v.phase === 'roll' ? 'pawn-turn' : '')}
        </div>
      {/each}

      {#if v.phase === 'over'}
        <!-- banner pemenang di tengah papan (petak finis ada di tepi atas, mahkota di sana terpotong) -->
        <div data-theme="dark" class="pop absolute inset-x-0 top-[38%] z-40 mx-auto flex w-fit max-w-[85%] items-center gap-3 rounded-3xl border-4 border-ink bg-ink/90 px-5 py-3 text-white shadow-2xl">
          {#if ART.trophy}<img src={ART.trophy} alt="" class="crown size-[clamp(2.5rem,8vw,4.5rem)]" />{:else}<span class="crown text-4xl">🏆</span>{/if}
          <span class="w-[clamp(1.5rem,4vw,2.5rem)] shrink-0">{@render pawn(col(v.winner))}</span>
          <span class="text-[clamp(1rem,3vw,1.6rem)] font-black">{v.teams ? teamWin(v.players, v.winner) : `${nameOf(v.winner)} menang!`}</span>
        </div>
      {/if}
    </div>

    <aside class="sisi flex flex-col gap-3">
      <!-- tinggi tetap supaya kartu di bawahnya tidak bergeser -->
      <div class="card flex min-h-[12.5rem] flex-col items-center justify-center gap-3 !p-4 text-center {myTurn ? 'my-turn' : ''}">
        {#if v.phase === 'over'}
          <p class="text-5xl">🏆</p>
          <p class="text-lg font-bold">{v.teams ? teamWin(v.players, v.winner) : `${nameOf(v.winner)} menang!`}</p>
        {:else}
          <button class="flex flex-wrap justify-center gap-2 rounded-2xl transition active:translate-y-1 disabled:cursor-default {myTurn ? 'animate-pulse cursor-pointer' : ''}"
            disabled={!myTurn} onclick={() => act({ a: 'roll' })} aria-label="Lempar dadu">
            {#if roll.on}
              {#each spin as n}{@render die(n, 'dice-roll')}{/each}
            {:else if v.dice.length}
              {#key v.seq}{#each v.dice as n}{@render die(n, v.phase === 'roll' ? 'opacity-50' : 'dice-land')}{/each}{/key}
            {:else}
              {#each { length: v.nd } as _}<span class="grid size-14 place-items-center rounded-xl border-[3px] border-ink bg-white text-2xl shadow-[0_4px_0_#0f0b1e]">🎲</span>{/each}
            {/if}
          </button>
        {/if}
        <p class="min-h-[2.5rem] w-full text-sm font-semibold">{status}</p>
      </div>

      <div class="card !p-4">
        <h3 class="mb-2 font-bold">Pemain</h3>
        {#each ranking as p (p.id)}
          <div animate:flip={{ duration: 300 }} class="flex items-center gap-2 rounded-xl px-2 py-1 {p.id === v.cur && v.phase !== 'over' ? 'bg-tint/10' : ''}">
            <span class="w-5 shrink-0">{@render pawn(COLORS[p.color % 10])}</span>
            {#if v.teams}<TeamTag t={p.team} />{/if}
            <span class="flex-1 truncate text-sm">{avatarOf(p.id)} {p.name}{p.id === me ? ' (kamu)' : ''}</span>
            <span class="text-xs tabular-nums text-amber-300">{p.pos || 'start'}/{LAST}</span>
          </div>
        {/each}
      </div>

      <div class="card riwayat !p-4">
        <h3 class="mb-2 font-bold">Riwayat</h3>
        <ul class="flex h-40 flex-col gap-1 overflow-y-auto text-sm">
          {#each v.log as l, i (v.lid - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
          {#if !v.log.length}<li class="text-faint">Lempar dadu dan jadi yang pertama sampai di petak {LAST}!</li>{/if}
        </ul>
      </div>
    </aside>
  </div>
</div>

<style>
  .pawn-turn { animation: pawn-turn 0.9s ease-in-out infinite; }
  @keyframes pawn-turn { 50% { transform: translateY(-18%); filter: brightness(1.25) drop-shadow(0 0 4px #fbbf24); } }
  .snake-head { animation: snake-head 2.4s ease-in-out infinite; }
  @keyframes snake-head { 50% { transform: scale(1.08); } }
  .crown { animation: crown 1.6s ease-in-out infinite; }
  @keyframes crown { 50% { translate: 0 -15%; } }
  @media (prefers-reduced-motion: reduce) { .pawn-turn, .snake-head, .crown { animation: none; } }
</style>
