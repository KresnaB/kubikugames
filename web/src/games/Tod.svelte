<script>
  import { untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import Rank from '../lib/Rank.svelte'
  import { art } from '../lib/party.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let mine = $derived(v.cur === me)
  let answer = $state('')
  let group = $derived(v.phase === 'group' || v.phase === 'tally')
  let playing = $derived(v.players.some((p) => p.id === me))
  // lingkaran besar saat botol berputar / menunjuk orang, mengecil saat kartunya yang jadi pusat perhatian
  let big = $derived(['spin', 'group', 'tally', 'over'].includes(v.phase) || (v.phase === 'choose' && !mine))
  let votes = $derived(v.points.reduce((m, [, t]) => ((m[t] = (m[t] || 0) + 1), m), {}))
  let was = null
  $effect(() => {
    const k = v.phase + (v.phase === 'task' ? v.card : '')
    if (was !== null && k !== was) {
      if (v.phase === 'task' || v.phase === 'group') sfx('card')
      else if (v.phase === 'punish') sfx('hit')
      else if (v.phase === 'tally') sfx('coin')
      else if ((v.phase === 'spin' || v.phase === 'group') && v.last?.ok) sfx('win')
    }
    was = k
  })

  // sprite botol dari Neon (glob: aman walau file belum ada)
  const bottle = Object.values(import.meta.glob('../assets/sprites/bottle.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const pos = (i, n) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2
    return `left:${50 + 40 * Math.cos(a)}%;top:${50 + 40 * Math.sin(a)}%`
  }
  // botol berputar beberapa kali lalu berhenti tepat menunjuk pemain terpilih (sprite menghadap kanan = 0°)
  let rot = $state(-90), dur = $state(0), lastTurn = -1
  let spinning = $derived(v.phase === 'spin')
  $effect(() => {
    const i = v.players.findIndex((p) => p.id === v.cur)
    const target = (i / v.players.length) * 360 - 90
    const turn = v.turn, phase = v.phase, leftMs = v.left_ms
    untrack(() => {
      if (turn === lastTurn) return
      const first = lastTurn === -1
      lastTurn = turn
      const delta = (((target - rot) % 360) + 360) % 360
      if (phase === 'spin') {
        const go = () => {
          dur = Math.max(300, Math.min(3600, leftMs - 500)) // yang baru masuk di tengah putaran tetap sinkron
          rot += 360 * (4 + Math.floor(Math.random() * 2)) + delta
        }
        // saat komponen baru dipasang, tunggu 2 frame supaya browser sempat menggambar posisi awal (transisi jalan)
        if (first) requestAnimationFrame(() => requestAnimationFrame(go))
        else go()
      } else {
        dur = 0
        rot += delta
      }
    })
  })

  function sendAnswer(e) {
    e.preventDefault()
    if (answer.trim()) act({ a: 'done', text: answer })
    answer = ''
  }
</script>

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_240px] luas:items-center">
  <div class="flex flex-col gap-4 luas:grid luas:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] luas:items-center">
    <div use:pindah={'kepala'} class="flex items-center gap-3">
      <span class="chip">Giliran {v.turn}/{v.turns}</span>
      {#if v.mult > 1 && v.phase !== 'over'}<span class="chip bg-amber-400/30 font-bold"><img src={art('tw-double')} alt="" class="size-5" /> Poin ×2</span>{/if}
      {#if v.phase !== 'over'}<div class="flex-1"><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}
    </div>

    <!-- lingkaran pemain + botol -->
    <div class="relative mx-auto aspect-square w-full rounded-full border-4 border-tint/10 [container-type:inline-size] transition-[max-width] duration-500 {group ? 'ring-gold' : 'ring-pink'}" style="max-width:{big ? 'min(430px, var(--isi))' : 'min(100%, max(230px, var(--isi) * .5))'}">
      <div class="absolute inset-[22%] rounded-full border-2 border-dashed border-tint/10"></div>
      <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-full"><div class="absolute inset-0" style="transform:rotate({rot}deg);transition:transform {dur}ms cubic-bezier(.15,.85,.25,1)">
        {#if group}{:else if bottle}<img src={bottle} alt="Botol" class="absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_18px_rgba(34,211,238,.45)]" />
        {:else}<span class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-6xl">➤</span>{/if}
      </div></div>
      {#if group}
        <div class="pointer-events-none absolute inset-0 grid place-items-center"><img src={art('card-all')} alt="" class="pop w-[27%] drop-shadow-xl" /></div>
      {/if}
      {#each v.players as p, i (p.id)}
        {@const hit = !spinning && p.id === v.cur && v.phase !== 'over'}
        {@const star = v.phase === 'tally' && v.top.includes(p.id)}
        <button disabled={v.phase !== 'group' || !playing} onclick={() => { sfx('chip'); act({ a: 'point', id: p.id }) }} aria-label={v.phase === 'group' ? `Tunjuk ${p.name}` : p.name}
          class="absolute flex w-[24%] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center {v.phase === 'group' && playing ? 'cursor-pointer' : ''}" style={pos(i, v.players.length)}>
          <span class="relative grid aspect-square w-[64%] place-items-center rounded-full border-4 text-[8cqw] leading-none transition
            {(hit && !group) || star ? 'pop scale-110 border-amber-300 bg-amber-300/25 shadow-[0_0_28px_rgba(250,204,21,.65)]' : v.my_point === p.id && group ? 'scale-110 border-pink-500 bg-pink-500/25' : v.phase === 'group' ? 'border-violet-400 bg-surface hover:scale-110' : 'border-tint/15 bg-surface'}">{avatarOf(p.id)}
            {#if star}<span class="absolute -top-5 text-2xl">👑</span>{/if}
            {#if v.phase === 'tally' && votes[p.id]}<span class="pop absolute -right-2 -top-1 grid min-w-7 place-items-center rounded-full border-2 border-ink bg-rose-500 px-1 text-sm font-black text-white">{votes[p.id]}</span>{/if}
            {#if v.phase === 'group' && v.pointed.includes(p.id)}<span class="absolute -right-2 -top-1 text-sm">✅</span>{/if}
          </span>
          <span class="max-w-full truncate text-xs font-semibold sm:text-sm {p.id === me ? 'text-pink-300' : ''}">{p.name}</span>
        </button>
      {/each}
    </div>

    <div class="flex min-w-0 flex-col gap-4">
    {#if v.phase === 'spin'}
      <p class="text-center text-xl font-bold">🍾 Botol berputar… siapa yang kena?</p>
    {/if}

    {#if v.last && (v.phase === 'choose' || v.phase === 'spin')}
      <p class="pop text-center {v.last.ok ? 'text-emerald-300' : 'text-muted'}">
        {nameOf(v.last.id)} {v.last.ok ? `berhasil! +${v.last.gain}` : v.last.skipped ? 'melewati gilirannya 🐔' : 'dinilai tidak sah 😅'}{!v.last.ok && v.punish_on ? ' dan sudah menjalani hukuman' : ''}
      </p>
    {/if}

    {#if group}
      <div class="pop card flex flex-col items-center gap-2 border-2 border-violet-400/60 text-center">
        <span class="chip bg-violet-500/25 font-bold">⭐ KARTU BERSAMA</span>
        <p class="text-xl font-bold leading-snug sm:text-2xl">Siapa yang paling mungkin {v.card}?</p>
        {#if v.phase === 'group'}
          <p class="text-sm text-muted">{playing ? (v.my_point ? 'Boleh ganti pilihan selama belum semua memilih.' : 'Ketuk satu orang di lingkaran. Pilihanmu sama dengan suara terbanyak = +1 poin.') : 'Pemain sedang memilih…'} ({v.pointed.length}/{v.players.length})</p>
        {:else}
          <p class="text-lg">{v.top.length ? `👑 ${v.top.map(nameOf).join(' & ')}!` : 'Tidak ada yang memilih 😅'}</p>
          <div class="flex flex-wrap justify-center gap-1.5 text-sm">{#each v.points as [a, b]}<span class="chip {v.top.includes(b) ? 'bg-emerald-500/20' : ''}">{avatarOf(a)} → {avatarOf(b)} {v.top.includes(b) ? '+1' : ''}</span>{/each}</div>
        {/if}
      </div>
    {:else if v.phase === 'choose'}
      <div class="card flex flex-col items-center gap-4 text-center">
        {#if !mine}<p class="pop text-5xl">{avatarOf(v.cur)}</p>{/if}
        {#if mine}
          <h2 class="text-2xl font-bold">Botol menunjuk kamu! Pilih satu:</h2>
          <div class="flex justify-center gap-4 sm:gap-6">
            {#each [['truth', 'Truth', '-rotate-3'], ['dare', 'Dare', 'rotate-3']] as [k, n, r]}
              <button class="group flex cursor-pointer flex-col items-center gap-2" onclick={() => act({ a: 'choose', kind: k })}>
                <img src={art(`card-${k}`)} alt="" class="w-28 drop-shadow-lg transition sm:w-32 {r} group-hover:-translate-y-2 group-hover:rotate-0" />
                <span class="font-display text-xl font-bold">{n} <span class="text-sm text-muted">+{(k === 'dare' ? 2 : 1) * v.mult}</span></span>
              </button>
            {/each}
          </div>
          <p class="text-sm text-muted">Kalau waktu habis, dipilihkan secara acak.</p>
        {:else}
          <h2 class="text-2xl font-bold">Botol menunjuk {nameOf(v.cur)}! Sedang memilih truth atau dare…</h2>
        {/if}
      </div>
    {:else if v.phase === 'task' || v.phase === 'judge'}
      {#key v.card}<div class="flip card flex flex-col gap-3 border-2 text-center {v.dare ? 'border-pink-500/60' : 'border-cyan-400/60'}">
        <span class="mx-auto chip {v.dare ? 'bg-pink-500/30' : 'bg-cyan-400/30'}">{v.dare ? '⚡ DARE' : '❓ TRUTH'} untuk {avatarOf(v.cur)} {nameOf(v.cur)}</span>
        <div class="flex items-center gap-4 text-left"><img src={art(v.dare ? 'card-dare' : 'card-truth')} alt="" class="w-20 shrink-0 -rotate-3 sm:w-24" />
          <p class="flex-1 text-xl font-bold leading-snug sm:text-2xl">{v.card}</p></div>
        {#if v.answer}<p class="rounded-2xl bg-tint/10 p-3 text-lg">💬 “{v.answer}”</p>{/if}
      </div>{/key}

      {#if v.phase === 'task'}
        {#if mine}
          {#if v.dare}
            <div class="flex gap-2">
              <button class="btn-primary flex-1 text-lg" onclick={() => act({ a: 'done' })}>✅ Sudah kulakukan!</button>
              {#if v.can_swap}<button type="button" class="btn-ghost" onclick={() => act({ a: 'swap' })} title="Sekali per game">🔄 Tukar</button>{/if}
              <button class="btn-ghost" onclick={() => act({ a: 'skip' })}>🐔 Lewati</button>
            </div>
          {:else}
            <form class="flex flex-col gap-2" onsubmit={sendAnswer}>
              <textarea class="input min-h-24" maxlength="300" placeholder="Jawab dengan jujur…" bind:value={answer} aria-label="Jawaban truth"></textarea>
              <div class="flex gap-2">
                <button class="btn-primary flex-1 text-lg">Kirim jawaban</button>
                {#if v.can_swap}<button type="button" class="btn-ghost" onclick={() => act({ a: 'swap' })} title="Sekali per game">🔄 Tukar</button>{/if}
                <button type="button" class="btn-ghost" onclick={() => act({ a: 'skip' })}>🐔 Lewati</button>
              </div>
            </form>
          {/if}
        {:else}
          <p class="text-center text-muted">{v.dare ? `Tonton ${nameOf(v.cur)} melakukan tantangannya!` : `Menunggu jawaban jujur ${nameOf(v.cur)}…`}</p>
        {/if}
      {:else}
        {#if mine}
          <p class="text-center text-muted">Pemain lain sedang menilai… ({v.judged.length}/{v.players.length - 1})</p>
        {:else if v.my_judge === null && v.players.some((p) => p.id === me)}
          <div class="flex flex-col items-center gap-2">
            <p class="font-semibold">{v.dare ? 'Tantangannya sudah dilakukan dengan benar?' : 'Jawabannya jujur dan serius?'}</p>
            <div class="flex gap-2">
              <button class="btn-primary" onclick={() => act({ a: 'judge', ok: true })}>👍 Sah</button>
              <button class="btn-ghost" onclick={() => act({ a: 'judge', ok: false })}>👎 Tidak sah</button>
            </div>
          </div>
        {:else}
          <p class="text-center text-muted">Penilaianmu tercatat ({v.judged.length}/{v.players.length - 1})</p>
        {/if}
      {/if}
    {:else if v.phase === 'punish'}
      <div class="pop card flex flex-col items-center gap-3 border-2 border-amber-400/70 bg-amber-400/10 text-center">
        <span class="chip bg-amber-400/30">💪 HUKUMAN untuk {avatarOf(v.cur)} {nameOf(v.cur)}</span>
        <p class="text-sm text-amber-100/80">{v.last?.skipped ? 'Karena melewati giliran' : 'Karena dinilai tidak sah'}, lakukan ini:</p>
        <p class="text-2xl font-bold leading-snug sm:text-3xl">{v.punish}</p>
        {#if mine}
          <button class="btn-primary text-lg" onclick={() => act({ a: 'punished' })}>✅ Hukuman sudah kulakukan</button>
        {:else}
          <p class="text-fg-2">Pastikan {nameOf(v.cur)} benar-benar melakukannya! 😆</p>
        {/if}
      </div>
    {:else if v.phase === 'over'}
      <div class="card"><h2 class="mb-3 text-center text-2xl font-bold">🏆 Paling berani</h2><Rank players={v.players} /></div>
    {/if}
    </div>
  </div>

  <div class="card !p-4">
    <h3 class="mb-2 font-bold">Skor</h3>
    {#each [...v.players].sort((a, b) => b.score - a.score) as p (p.id)}
      <div class="flex items-center gap-2 py-1 {p.id === v.cur ? 'text-amber-300' : ''}">
        <span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}</span><b>{p.score}</b>
      </div>
    {/each}
    <p class="mt-2 text-xs text-faint">Truth +1 · Dare +2 · Lewati 0{v.punish_on ? ' + hukuman' : ''}. Putaran terakhir ×2.</p>
  </div>
</div>

<style>
  .ring-pink { background: radial-gradient(circle, rgb(236 72 153 / .28), transparent 62%), repeating-conic-gradient(rgb(34 211 238 / .12) 0 18deg, transparent 0 36deg); }
  .ring-gold { background: radial-gradient(circle, rgb(250 204 21 / .35), transparent 62%), repeating-conic-gradient(rgb(139 92 246 / .16) 0 18deg, transparent 0 36deg); }
  .flip { animation: flip .5s cubic-bezier(.2, .8, .2, 1) both; }
  @keyframes flip { from { transform: perspective(900px) rotateY(80deg) scale(.9); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .flip { animation: none; } }
</style>
