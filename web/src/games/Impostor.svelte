<script>
  import Timer from '../lib/Timer.svelte'
  import { art } from '../lib/party.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let mine = $derived(v.players.find((p) => p.id === me))
  let alive = $derived(v.players.filter((p) => p.alive))
  let reveal = $state(false)
  let text = $state('')
  const cluesOf = (id) => v.clues.filter((c) => c.by === id)
  const ROLE = { civ: 'Warga', under: 'Penyusup', white: 'Mr. White' }
  const WIN = { civ: ['🎉', 'Warga menang!'], inf: ['🕵️', 'Penyusup bertahan sampai akhir!'], white: ['🎩', 'Mr. White menebak benar dan menang!'] }
  const POIN = { civ: 2, under: 10, white: 6 }
  let voted = $derived(v.my_vote != null)
  // aturan sama dengan server: satu kata, min. 2 huruf tanpa angka, tidak mengulang petunjuk ronde ini, tidak menyebut/mengeja kata sendiri
  let err = $derived.by(() => {
    const t = text.trim().toLowerCase()
    if (!t) return ''
    if (/\s/.test(t)) return 'Petunjuk cukup satu kata'
    if ([...t].length < 2 || /\p{N}/u.test(t)) return 'Minimal 2 huruf dan tanpa angka (bukan huruf awal / jumlah huruf)'
    if (v.clues.some((c) => c.round === v.round && c.text.toLowerCase() === t)) return 'Petunjuk itu sudah dipakai di ronde ini'
    if (v.word && v.word.toLowerCase().split(/\s+/).some((x) => x.includes(t) || ([...x].length >= 3 && t.includes(x)))) return 'Jangan sebut atau mengeja kata rahasiamu'
    return ''
  })

  function clue(e) {
    e.preventDefault()
    if (!text.trim() || err) return
    act({ a: 'clue', text: text.trim() })
    text = ''
  }
  let guess = $state('')
  let was = null
  $effect(() => {
    const k = v.phase + v.clues.length
    if (was !== null && k !== was) sfx(v.phase === 'result' ? (v.last_role === 'civ' ? 'lose' : 'win') : v.phase === 'clue' ? 'card' : v.phase === 'over' ? 'coin' : 'play')
    was = k
  })
  function sendGuess(e) {
    e.preventDefault()
    if (guess.trim()) act({ a: 'guess', text: guess })
    guess = ''
  }
</script>

<div class="flex flex-col gap-4">
  <div class="card flex items-center gap-4 !p-4">
    <img src={art(v.white ? 'role-white' : 'role-civ')} alt="" class="w-20 shrink-0 sm:w-24" />
    {#if v.word}
      <button class="flex-1 cursor-pointer rounded-2xl border-2 border-dashed border-violet-400/60 bg-violet-500/10 px-3 py-2.5 text-center" onclick={() => (reveal = !reveal)} aria-label="Tampilkan atau sembunyikan kata">
        <span class="block text-xs text-muted">Kata rahasiamu (ketuk untuk {reveal ? 'sembunyikan' : 'lihat'})</span>
        <span class="block font-display text-3xl font-bold transition sm:text-4xl {reveal ? '' : 'blur-md select-none'}">{v.word}</span>
        <span class="block text-xs text-faint">Jangan sebut katanya! Mungkin kamu justru penyusupnya…</span>
      </button>
    {:else if v.white}
      <div class="flex-1"><h2 class="font-display text-2xl font-bold">Kamu Mr. White</h2>
        <p class="text-sm text-muted">Kamu tidak punya kata. Pura-pura tahu dari petunjuk pemain lain! Kalau tereliminasi, kamu boleh menebak kata Warga: benar = langsung menang.</p></div>
    {:else}<p class="flex-1 text-muted">Kamu menonton ronde ini. Coba tebak siapa penyusupnya!</p>{/if}
  </div>

  <p class="text-center text-sm text-muted">Ronde {v.round} · {v.n_under} Penyusup{v.n_white ? ` · ${v.n_white} Mr. White` : ''} · {alive.length} pemain tersisa</p>
  {#if mine && !mine.alive && v.phase !== 'over'}
    <p class="text-center text-sm text-rose-300">Kamu sudah tereliminasi: tidak boleh memberi petunjuk, ikut diskusi, voting, atau membocorkan katamu.</p>
  {/if}

  {#if v.phase !== 'over'}<div use:pindah={'kepala'}><Timer left={v.left_ms} total={v.total_ms} /></div>{/if}

  <!-- meja: petunjuk tiap pemain langsung di kartunya -->
  <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 luas:grid-cols-4">
    {#each v.players as p (p.id)}
      {@const can = v.phase === 'vote' && mine?.alive && !voted && v.cands.includes(p.id) && p.id !== me}
      {@const turn = p.id === v.cur && v.phase === 'clue'}
      <button disabled={!can} onclick={() => { sfx('chip'); act({ a: 'vote', id: p.id }) }}
        class="relative flex min-h-[5.5rem] flex-col gap-1.5 rounded-2xl border-[3px] p-2.5 text-left transition {can ? 'cursor-pointer border-rose-400/70 hover:-translate-y-1' : ''}
        {v.my_vote === p.id ? '!border-pink-500 bg-pink-500/20' : turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.45)]' : 'border-line bg-surface'} {p.alive ? '' : 'opacity-50 grayscale'}">
        <span class="flex items-center gap-2">
          <span class="text-2xl {turn ? 'talk' : ''}">{p.alive ? avatarOf(p.id) : '🪦'}</span>
          <b class="min-w-0 flex-1 truncate {p.alive ? '' : 'line-through'} {p.id === me ? 'text-pink-300' : ''}">{p.name}</b>
          {#if v.phase === 'vote' && v.voted.includes(p.id)}<span title="Sudah memilih">🗳️</span>{/if}
          {#if v.phase === 'discuss' && v.ready.includes(p.id)}<span title="Siap voting">✅</span>{/if}
          {#if v.phase === 'vote' && v.revote && v.cands.includes(p.id)}<span title="Seri">⚖️</span>{/if}
        </span>
        <span class="flex flex-wrap gap-1">
          {#each cluesOf(p.id) as c (c.round)}
            <span class="pop rounded-xl px-2 py-0.5 text-sm font-semibold {c.round === v.round ? 'bg-violet-500/25' : 'bg-tint/5 text-muted'}" title="Ronde {c.round}">{c.text}</span>
          {:else}<span class="text-sm text-faint">{turn ? 'sedang berpikir…' : '…'}</span>{/each}
        </span>
      </button>
    {/each}
  </div>

  {#if v.phase === 'clue'}
    {#if v.cur === me}
      <form class="card my-turn sticky bottom-2 z-20 flex flex-col gap-1" onsubmit={clue}>
        <div class="flex gap-2">
          <input class="input" maxlength="20" placeholder="Satu kata petunjuk…" bind:value={text} autocomplete="off" aria-label="Petunjuk" aria-invalid={!!err} />
          <button class="btn-primary" disabled={!!err}>Kirim</button>
        </div>
        {#if err}<p class="text-sm text-rose-300" role="alert">{err}</p>{/if}
      </form>
    {:else}
      <p class="text-center text-lg">Menunggu petunjuk dari <b class="text-amber-300">{nameOf(v.cur)}</b>…</p>
    {/if}
  {:else if v.phase === 'discuss'}
    <div class="card flex flex-col items-center gap-2 text-center">
      <p class="text-lg">💬 <b>Waktunya diskusi!</b> Saling tuduh, berbohong, dan membela diri di obrolan.</p>
      {#if mine?.alive}
        <button class="btn-primary" disabled={v.ready.includes(me)} onclick={() => act({ a: 'ready' })}>
          {v.ready.includes(me) ? 'Menunggu yang lain…' : 'Siap voting'}</button>
      {/if}
      <span class="text-sm text-muted">Siap voting: {v.ready.length}/{alive.length}. Voting dimulai saat semua siap atau waktu habis.</span>
    </div>
  {:else if v.phase === 'vote'}
    {#if v.revote}
      <div class="pop card text-center">
        <h2 class="text-xl font-bold">⚖️ Suara seri! Voting ulang</h2>
        <p class="text-fg-2">Pilih salah satu: {v.cands.map(nameOf).join(', ')}. Kalau seri lagi, diundi.</p>
        <p class="mt-1 text-sm text-muted">{v.tally.map(([id, n]) => `${nameOf(id)}: ${n}`).join(' · ')}</p>
      </div>
    {/if}
    <p class="text-center text-lg">{mine?.alive ? (!voted ? '🗳️ Wajib pilih satu pemain yang kamu curigai!' : 'Pilihanmu tercatat. Menunggu yang lain…') : 'Kamu sudah tereliminasi, tonton saja ya.'}
      <span class="text-muted">({v.voted.length}/{alive.length})</span></p>
    {#if mine?.alive && !voted}<p class="text-center text-xs text-faint">Yang belum memilih saat waktu habis akan dipilihkan acak.</p>{/if}
  {:else if v.phase === 'guess'}
    <div class="pop card flex flex-col items-center gap-2 text-center">
      <img src={art('role-white')} alt="" class="w-28" />
      <h2 class="text-2xl font-bold">{nameOf(v.last_out)} adalah Mr. White!</h2>
      {#if v.last_out === me}
        <p>Satu kesempatan: tebak kata Warga. Kalau benar, kamu langsung menang!</p>
        <form class="flex w-full gap-2" onsubmit={sendGuess}>
          <input class="input" maxlength="40" placeholder="Kata warga…" bind:value={guess} autocomplete="off" aria-label="Tebakan kata warga" />
          <button class="btn-primary">Tebak</button>
        </form>
      {:else}
        <p class="text-fg-2">Menunggu Mr. White menebak kata warga…</p>
      {/if}
    </div>
  {:else if v.phase === 'result'}
    <div class="pop card text-center">
      <img src={art(`role-${v.last_role}`)} alt="" class="pop mx-auto w-28" />
      <h2 class="text-2xl font-bold">{nameOf(v.last_out)} tereliminasi</h2>
      {#if v.drawn}<p class="text-sm text-muted">Suara seri lagi, hasil diundi 🎲</p>{/if}
      <p class="text-xl {v.last_role !== 'civ' ? 'text-emerald-300' : 'text-rose-300'}">{v.last_role === 'civ' ? 'Dia Warga… 😬' : `Dia ${ROLE[v.last_role]}! 🎯`}</p>
      {#if v.guess}
        <p class="mt-1">Tebakan Mr. White: <b>{v.guess.text}</b> {v.guess.ok ? '✅ benar!' : '❌ salah'}</p>
      {:else if v.last_role === 'white'}
        <p class="mt-1 text-muted">Mr. White tidak menebak.</p>
      {/if}
      <p class="mt-2 text-sm text-muted">{v.tally.map(([id, n]) => `${nameOf(id)}: ${n}`).join(' · ')}</p>
    </div>
  {:else if v.phase === 'over'}
    <div class="pop card order-first flex flex-col items-center gap-2 text-center">
      <span class="text-6xl">{WIN[v.win][0]}</span>
      <h2 class="text-3xl font-bold">{WIN[v.win][1]}</h2>
      {#each v.roles.filter(([, r]) => r !== 'civ') as [id, r]}
        <p class="flex items-center gap-2 text-lg"><img src={art(`role-${r}`)} alt="" class="size-14" /> {ROLE[r]}: {avatarOf(id)} <b>{nameOf(id)}</b></p>
      {/each}
      <p class="text-sm text-fg-2">Pemenang: {v.winners.map((id) => `${nameOf(id)} (+${POIN[v.roles.find((x) => x[0] === id)[1]]})`).join(', ')}</p>
      <p class="text-fg-2">Kata warga: <b class="text-emerald-300">{v.words[0]}</b> · Kata penyusup: <b class="text-pink-300">{v.words[1]}</b></p>
    </div>
  {/if}
</div>

<style>
  .talk { animation: talk .9s ease-in-out infinite; }
  @keyframes talk { 50% { transform: translateY(-4px) rotate(-8deg); } }
  @media (prefers-reduced-motion: reduce) { .talk { animation: none; } }
</style>
