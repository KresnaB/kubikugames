<script>
  import Canvas from '../lib/Canvas.svelte'
  import Timer from '../lib/Timer.svelte'
  import Album from '../lib/Album.svelte'
  import Rank from '../lib/Rank.svelte'
  import { sfx } from '../lib/sound.svelte.js'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'

  let v = $derived(net.st.view)
  let isHost = $derived(net.st.me === net.st.host)
  let cv = $state()
  let text = $state('')

  // input direset tiap ronde baru
  let lastRound = 0
  $effect(() => { if (v.round !== lastRound) { lastRound = v.round; text = '' } })

  function submit() {
    if (v.submitted || !v.playing) return
    if (v.phase === 'draw') act({ a: 'submit', data: cv.image() })
    else if (text.trim()) act({ a: 'submit', data: text })
  }
  // waktu habis: kirim otomatis apa adanya
  const timeout = () => { if (v.phase === 'draw' || text.trim()) submit() }
  const LABEL = {
    write: 'Tulis sebuah kalimat untuk digambar orang lain', draw: 'Gambarkan ini:', guess: 'Gambar apa ini? Tebak dengan kalimatmu sendiri',
    start: 'Tulis kalimat pembuka sebuah cerita', continue: 'Lanjutkan ceritanya! Kamu hanya bisa melihat kalimat terakhir:',
  }
  const PLACEHOLDER = { write: 'mis. Kucing naik ojek di tengah banjir', guess: 'Menurutku ini…', start: 'mis. Pagi itu, Pak RT menemukan naga di got…', continue: 'Lalu…' }
  let story = $derived(net.st.game === 'story')
  let me = $derived(net.st.me)
  let hasMust = $derived(v.must && text.toLowerCase().includes(v.must.toLowerCase()))
  // halaman baru dibuka: bunyi kartu + gulir ke entri terbaru
  let was = '', end = $state()
  $effect(() => {
    const k = v.phase === 'reveal' ? `${v.book}-${v.entries.length}` : ''
    if (k && k !== was) { if (was) sfx('card'); end?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    was = k
  })
</script>

{#if ['write', 'draw', 'guess', 'start', 'continue'].includes(v.phase)}
  <div class="flex flex-col gap-3">
    <div use:pindah={'kepala'} class="flex items-center gap-3">
      <span class="chip">Ronde {v.round}/{v.rounds}</span>
      <div class="flex-1"><Timer left={v.left_ms} total={v.total_ms} onend={timeout} /></div>
    </div>

    {#if !v.playing}
      <p class="card text-center text-muted">Kamu menonton ronde ini. Ikut main di game berikutnya ya!</p>
    {:else if v.submitted}
      <div class="card flex flex-col items-center gap-3 text-center">
        <span class="text-5xl">✅</span>
        <p class="text-xl">Terkirim! Menunggu pemain lain…</p>
        <p class="text-muted">{v.done.length} / {v.rounds} selesai</p>
        <div class="flex flex-wrap justify-center gap-1">{#each v.done as id}<span class="chip">{avatarOf(id)} {nameOf(id)}</span>{/each}</div>
      </div>
    {:else}
      <div class="card flex flex-col gap-3">
        <h2 class="text-lg font-bold">{LABEL[v.phase]}</h2>
        {#if v.phase === 'draw'}
          <p class="rounded-2xl bg-amber-300/15 p-3 text-center text-2xl font-bold text-amber-200">“{v.prompt?.data}”</p>
          <Canvas bind:this={cv} drawing fill class="luas:mx-auto luas:max-w-[calc((var(--isi)-15rem)*4/3)]" />
          <button class="btn-primary text-lg" onclick={submit}>Kirim gambar</button>
        {:else}
          {#if v.genre}
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <span class="chip bg-sky-500/20 font-bold">🎬 {v.genre}</span>
              {#if v.must}<span class="chip border-2 font-bold {hasMust ? 'border-emerald-400 bg-emerald-400/20' : 'border-amber-400 bg-amber-400/20'}">{hasMust ? '✅' : '🎯'} Kata wajib: {v.must} (+1)</span>{/if}
            </div>
          {/if}
          {#if v.phase === 'continue'}
            <p class="rounded-2xl bg-sky-300/15 p-3 text-center text-xl font-semibold text-sky-100">“…{v.prompt?.data}”</p>
          {/if}
          {#if v.phase === 'guess'}
            {#if v.prompt?.data}<img src={v.prompt.data} alt="Gambar yang harus ditebak" class="mx-auto w-full max-w-xl rounded-2xl bg-white" />
            {:else}<p class="italic text-faint">(Pemain sebelumnya tidak menggambar apa-apa, karang saja!)</p>{/if}
          {/if}
          <form class="flex gap-2" onsubmit={(e) => { e.preventDefault(); submit() }}>
            <input class="input" maxlength={story ? 200 : 100} placeholder={PLACEHOLDER[v.phase]} bind:value={text} aria-label="Teks" />
            <button class="btn-primary">Kirim</button>
          </form>
          {#if v.ideas?.length}
            <div class="flex flex-wrap items-center gap-2 text-sm"><span class="text-muted">Buntu? Pakai ide:</span>
              {#each v.ideas as t}<button type="button" class="chip cursor-pointer !py-1.5 hover:bg-violet-500/25" onclick={() => (text = t)}>💡 {t}</button>{/each}</div>
          {/if}
        {/if}
      </div>
    {/if}
  </div>
{:else if v.phase === 'reveal'}
  <div class="flex flex-col gap-3">
    <div class="card flex flex-wrap items-center justify-center gap-3 !py-3">
      <h2 class="text-xl font-bold sm:text-2xl">📖 {story ? 'Cerita' : 'Buku'} {v.book}/{v.books}: punya {avatarOf(v.owner)} {nameOf(v.owner)}</h2>
      {#if v.genre}<span class="chip bg-sky-500/20 font-bold">🎬 {v.genre}</span>{/if}
    </div>
    <div class="book flex flex-col gap-3 rounded-3xl border-[3px] border-ink p-3 sm:p-5">
      {#each v.entries as e, i (i)}
        {@const mineToo = e.likes.includes(me)}
        <div class="rise flex gap-2 sm:gap-3 {i % 2 ? 'flex-row-reverse' : ''}">
          <span class="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-2xl">{avatarOf(e.by)}</span>
          <div class="relative min-w-0 max-w-xl flex-1 rounded-2xl border-2 border-ink bg-white p-3 pb-5 text-ink">
            <p class="mb-1 text-xs font-semibold text-slate-500">{nameOf(e.by)} {e.img ? 'menggambar' : i === 0 ? 'menulis' : story ? 'melanjutkan' : 'menebak'}{#if e.must} · <span class={e.ok ? 'text-emerald-700' : ''}>{e.ok ? '✅' : '✖️'} kata wajib “{e.must}”</span>{/if}</p>
            {#if e.img}
              {#if e.data}<img src={e.data} alt="Gambar oleh {nameOf(e.by)}" class="w-full rounded-xl bg-white" />{:else}<p class="italic text-slate-500">(kanvas kosong)</p>{/if}
            {:else}<p class="font-display text-lg font-bold sm:text-xl">{story ? e.data : `“${e.data}”`}</p>{/if}
            {#if e.by !== me || e.likes.length}
              <button disabled={e.by === me} onclick={() => { sfx('chip'); act({ a: 'like', i }) }} aria-pressed={mineToo} aria-label="Suka entri {nameOf(e.by)}"
                class="absolute -bottom-3 {i % 2 ? 'left-3' : 'right-3'} flex min-h-9 items-center gap-1 rounded-full border-2 border-ink px-3 text-sm font-bold transition enabled:cursor-pointer enabled:hover:scale-110 {mineToo ? 'bg-pink-300' : 'bg-white'}">{e.likes.length ? '❤️' : '🤍'} {e.likes.length || ''}</button>
            {/if}
          </div>
        </div>
      {/each}
      <div bind:this={end}></div>
    </div>
    <p class="text-center text-sm text-muted">Beri ❤️ ke {story ? 'kalimat' : 'gambar dan tebakan'} terbaik. Setiap hati = 1 poin.</p>
    {#if isHost}
      <button class="btn-primary sticky bottom-4 text-lg" onclick={() => act({ a: 'next' })}>
        {v.last ? (v.book === v.books ? '🏁 Selesai' : story ? '📖 Cerita berikutnya' : '📖 Buku berikutnya') : '▶ Buka berikutnya'}
      </button>
    {:else}<p class="text-center text-muted">Host yang membuka halaman berikutnya…</p>{/if}
  </div>
{:else if v.phase === 'over'}
  <div class="flex flex-col gap-4">
    <h2 class="text-center text-3xl font-bold">🎉 Selesai! Ini {story ? 'kumpulan ceritanya' : 'album lengkapnya'}</h2>
    {#if v.players?.some((p) => p.score)}<div class="card"><h3 class="mb-3 text-center text-xl font-bold">🏆 Paling disukai</h3><Rank players={v.players} /></div>{/if}
    {#if net.st.last_game}<Album id={net.st.last_game} code={net.st.code} />{/if}
  </div>
{/if}

<style>
  .book { background: repeating-linear-gradient(transparent 0 27px, rgb(59 130 246 / .18) 27px 28px), #fdf6e3; }
</style>
