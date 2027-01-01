<script>
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  // sprite dari Neon (glob: aman walau file belum ada)
  const ART = Object.fromEntries(Object.entries(import.meta.glob('../assets/monster/*.svg', { eager: true, query: '?url', import: 'default' }))
    .map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  const SPR = Object.fromEntries(Object.entries(import.meta.glob('../assets/sprites/{heart,heart-empty,hit}.svg', { eager: true, query: '?url', import: 'default' }))
    .map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  const CLAW = Object.values(import.meta.glob('../assets/monster/claw.svg', { eager: true, query: '?raw', import: 'default' }))[0]
  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899', '#14b8a6']

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let P = $derived(Object.fromEntries(v.players.map((p) => [p.id, p])))
  let meP = $derived(P[me])
  let canPick = $derived(v.phase === 'pick' && meP?.alive)
  const col = (id) => COLORS[P[id]?.color % 8]
  const tint = (c) => (c === '#facc15' ? '#0f0b1e' : '#ffffff')

  // posisi lari: depan = kiri. Monster & monster kecil (yang tertangkap) di kanan.
  let n = $derived(Math.max(v.order.length, 1))
  let slot = $derived(Math.min(13, 62 / n))
  const runnerX = (k) => 3 + k * slot
  let wRunner = $derived(Math.min(11, slot * 0.95))

  let status = $derived.by(() => {
    const t = v.target
    switch (v.phase) {
      case 'pick': return canPick ? (v.mine ? 'Kartu dipilih. Masih bisa diganti sebelum waktu habis.' : 'Pilih satu kartu secara rahasia!') : 'Pemain sedang memilih kartu…'
      case 'reveal': return 'Semua kartu dibuka!'
      case 'move': return 'Kartu unik lari duluan, angka besar lebih depan…'
      case 'attack': return `Monster menyerang ${nameOf(t)}!`
      case 'result': return P[t]?.alive ? `${nameOf(t)} kabur ke paling depan, kartunya pulih.` : `${nameOf(t)} tertangkap dan jadi monster lumpur!`
      default: return v.winner ? `${nameOf(v.winner)} selamat sampai akhir!` : 'Permainan selesai'
    }
  })

  // suara per fase
  let lastKey = ''
  $effect(() => {
    const k = `${v.round}-${v.phase}`
    if (k === lastKey) return
    lastKey = k
    if (v.phase === 'reveal') sfx('card')
    else if (v.phase === 'move') sfx('move')
    else if (v.phase === 'attack') sfx('hit')
    else if (v.phase === 'over') sfx('win')
  })

  // kartu kembar (dimainkan 2+ pemain) dirantai: pemiliknya tidak lari maju
  let dup = $derived.by(() => {
    const n = {}
    for (const p of v.players) if (p.card) n[p.card] = (n[p.card] ?? 0) + 1
    return new Set(v.players.filter((p) => p.card && n[p.card] > 1).map((p) => p.id))
  })
  // kecepatan langkah tiap pelari (detik per siklus 2 pose) + apakah sedang berlari kencang
  function pace(id) {
    if (v.phase === 'move' && !dup.has(id)) return [0.22, true]
    if (v.phase === 'result' && v.target === id) return [0.2, true]
    if (v.phase === 'over') return [0.6, false]
    return [dup.has(id) && v.phase === 'move' ? 0.5 : 0.4, false]
  }

  function pick(c) { if (canPick && meP.cards.includes(c)) { act({ a: 'pick', card: c }); sfx('click') } }
  let showCards = $derived(['reveal', 'move', 'attack', 'result'].includes(v.phase))
</script>

{#snippet card(num, color, cls = '', chained = false)}
  <span class="relative grid aspect-[5/7] place-items-center overflow-hidden rounded-[14%] border-2 border-ink bg-white font-black shadow-[0_3px_0_#0f0b1e] {cls}" style="color:{color}">
    {#if CLAW}<span class="absolute inset-[8%] opacity-30 [&>svg]:size-full">{@html CLAW}</span>{/if}
    <!-- angka kembar: rantai di bawah angka supaya angkanya tetap terbaca -->
    {#if chained}
      {#if ART.chain}<img src={ART.chain} alt="" class="chain-in absolute inset-0 size-full" />{:else}<span class="chain-in absolute right-0 top-0 text-sm">🔗</span>{/if}
    {/if}
    <span class="relative [-webkit-text-stroke:1.5px_#0f0b1e] [paint-order:stroke]">{num}</span>
  </span>
{/snippet}

<!-- flip-book: pose A & B ditumpuk lalu bergantian (tanpa pose B: satu gambar saja) -->
{#snippet frames(a, b, alt)}
  <span class="relative block">
    <img src={a} {alt} class="block w-full {b ? 'pose-a' : ''}" draggable="false" />
    {#if b}<img src={b} alt="" class="pose-b absolute inset-0 w-full" draggable="false" />{/if}
  </span>
{/snippet}

{#snippet hearts(hp, max, cls = 'size-4')}
  <span class="flex gap-0.5">
    {#each { length: max } as _, i}
      {#if SPR.heart}<img src={i < hp ? SPR.heart : SPR['heart-empty']} alt="" class={cls} />{:else}<span class="text-xs">{i < hp ? '❤️' : '🖤'}</span>{/if}
    {/each}
  </span>
{/snippet}

<div class="flex flex-col gap-3 luas:grid luas:grid-cols-[minmax(0,1fr)_270px] luas:items-center">
  <div use:pindah={'kepala'} class="flex items-center gap-2">
    <span class="chip shrink-0">Ronde {v.round}</span>
    <div class="min-w-24 flex-1 {v.phase === 'pick' ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    <Rules title="Aturan" compact>
      <ul class="list-disc space-y-1 pl-4">
        <li>Tiap pemain punya kartu 1 sampai {v.k} dan 5 HP. Posisi paling kiri = paling depan, paling kanan = paling dekat monster.</li>
        <li>Tiap ronde semua pemain diam-diam memilih satu kartu yang masih tersedia (waktu habis = kartu acak), lalu dibuka bersamaan.</li>
        <li>Kartu dengan angka kembar dirantai. Kalau setiap pemain punya pasangan (semua kartu dirantai), urutan tidak berubah.</li>
        <li>Selain itu: pemain berkartu unik lari ke depan (angka besar lebih depan), lalu kelompok angka kembar (angka besar lebih depan). Angka sama tetap memakai urutan sebelumnya.</li>
        <li>Monster menyerang pemain paling belakang (−1 HP). Masih hidup: pindah ke paling depan dan semua kartunya pulih. HP habis: tertangkap dan jadi monster lumpur.</li>
        <li>Kartu yang sudah dipakai tidak bisa dipakai lagi sampai pulih. Kartu habis semua = pulih otomatis.</li>
        <li>Pemain terakhir yang belum tertangkap menang.</li>
      </ul>
    </Rules>
  </div>

  <div class="flex min-w-0 flex-col gap-3">
  <!-- arena kejar-kejaran -->
  <div class="relative aspect-[4/3] w-full select-none overflow-hidden rounded-3xl border-4 border-ink shadow-2xl shadow-indigo-950/50 sm:aspect-[16/7]"
    style="background:{ART.forest ? `url(${ART.forest}) center bottom/cover` : 'linear-gradient(#134e4a,#0f172a 70%,#3f3f46 70%)'}">
    <p class="absolute inset-x-0 top-2 z-30 mx-auto w-fit max-w-[92%] rounded-full bg-ink/75 px-3 py-1 text-center text-[clamp(.7rem,1.8vw,.95rem)] font-bold text-white">{status}</p>

    <!-- monster kecil = pemain yang tertangkap, ikut mengejar -->
    {#each v.out as id, k (id)}
      <div class="absolute bottom-[7%] z-10 transition-all duration-700" style="right:{21 + k * Math.min(6, 34 / v.out.length)}%;width:9%;z-index:{19 - k};--spd:.5s;--dl:{-k * 0.13}s">
        {#if ART.minion}{@render frames(ART.minion, ART['minion-b'], `Monster ${nameOf(id)}`)}{:else}<span class="text-3xl">🟣</span>{/if}
        <span class="badge-hop absolute left-1/2 top-[34%] grid size-[32%] -translate-x-1/2 place-items-center rounded-full border-2 border-ink text-[clamp(.5rem,1.4vw,.8rem)]" style="background:{col(id)}">{avatarOf(id)}</span>
      </div>
    {/each}

    <!-- monster besar -->
    <!-- tanpa ganti pose (bentuk kedua pose terlalu beda, terlihat berkedip): goyangan lumpur yang halus -->
    <div class="absolute bottom-[5%] right-[1%] z-20 w-[24%] {v.phase === 'attack' ? 'monster-lunge' : 'monster-walk'}">
      {#if ART.monster}<img src={ART.monster} alt="Monster lumpur" class="block w-full" draggable="false" />{:else}<span class="block text-center text-7xl">👹</span>{/if}
    </div>

    <!-- pelari -->
    {#each v.order as id, k (id)}
      {@const p = P[id]}
      {@const hit = v.target === id && (v.phase === 'attack')}
      {@const [spd, dash] = pace(id)}
      <div class="runner absolute bottom-[6%] z-20 {v.phase === 'result' && v.target === id ? 'z-30' : ''}" style="left:{runnerX(k)}%;width:{wRunner}%;--spd:{spd}s;--dl:{-k * 0.09}s">
        <!-- kartu di atas kepala: tertutup saat sudah memilih, terbuka bersamaan -->
        <div class="absolute bottom-[104%] left-1/2 w-full -translate-x-1/2">
          {#if showCards && p.card}
            {#key v.round}<span class="card-flip relative block">
              <!-- angka kembar: dirantai, pemiliknya tidak lari maju -->
              {@render card(p.card, col(id), 'w-full text-[clamp(1rem,4.2vw,3rem)]', dup.has(id))}
            </span>{/key}
          {:else if v.phase === 'pick' && p.picked}
            <span class="pop block">{#if ART['card-back']}<img src={ART['card-back']} alt="Sudah memilih" class="block w-full" />{:else}<span class="block aspect-[5/7] rounded-lg border-2 border-ink bg-indigo-500"></span>{/if}</span>
          {/if}
        </div>
        {#if v.phase === 'over' && v.winner === id}
          <!-- mahkota pemenang di atas kepala -->
          {#if ART.crown}<img src={ART.crown} alt="Pemenang" class="crown absolute bottom-[86%] left-1/2 z-10 w-[62%] -translate-x-1/2" />
          {:else}<span class="crown absolute bottom-[86%] left-1/2 z-10 -translate-x-1/2 text-[clamp(1.2rem,4vw,2.5rem)]">👑</span>{/if}
        {/if}
        {#if v.target === id && ['attack', 'result'].includes(v.phase)}<span class="target-ring absolute -bottom-[4%] left-1/2 h-[12%] w-[120%] -translate-x-1/2 rounded-[50%] border-4 border-cyan-300"></span>{/if}
        {#if dash && ART.dust}<img src={ART.dust} alt="" class="dust absolute -right-[18%] bottom-0 w-[55%]" />{/if}
        <div class="run-bob {dash ? 'dash' : ''} {hit ? 'runner-hit' : ''}">
          {#if ART[`runner-${(p.color % 8) + 1}`]}{@render frames(ART[`runner-${(p.color % 8) + 1}`], ART[`runner-${(p.color % 8) + 1}-b`], p.name)}
          {:else}<span class="grid aspect-[4/5] w-full place-items-center rounded-2xl border-2 border-ink text-2xl" style="background:{col(id)}">{avatarOf(id)}</span>{/if}
        </div>
        {#if hit && SPR.hit}<img src={SPR.hit} alt="" class="pop absolute left-1/2 top-[10%] w-[90%] -translate-x-1/2" />{/if}
        <span class="absolute -bottom-[16%] left-1/2 max-w-[150%] -translate-x-1/2 truncate rounded-full border border-ink px-1.5 text-[clamp(.65rem,1.3vw,.75rem)] font-bold"
          style="background:{col(id)};color:{tint(col(id))}">{id === me ? 'Kamu' : p.name}</span>
      </div>
    {/each}
  </div>

  <!-- kartu di tanganku -->
  {#if meP?.alive && v.phase !== 'over'}
    <div class="card flex min-h-[10rem] flex-col items-center justify-center gap-2 !p-3 {canPick && !v.mine ? 'my-turn' : ''}">
      <p class="text-sm font-bold">{canPick ? (v.mine ? `Kamu memilih ${v.mine}. Ketuk kartu lain untuk mengganti.` : 'Pilih kartumu!') : 'Kartumu'}</p>
      <div class="flex flex-wrap justify-center gap-2">
        {#each { length: v.k } as _, i}
          {@const c = i + 1}
          {@const ok = meP.cards.includes(c)}
          <button class="w-[clamp(3rem,12vw,4.75rem)] transition {canPick && v.mine === c ? '-translate-y-2 rounded-[14%] ring-4 ring-amber-300' : ''} {ok && canPick ? 'hover:-translate-y-1' : ''} {ok ? '' : 'opacity-25 grayscale'}"
            disabled={!ok || !canPick} onclick={() => pick(c)} aria-label="Kartu {c}{ok ? '' : ', sudah dipakai'}{canPick && v.mine === c ? ', dipilih' : ''}">
            {@render card(c, col(me), 'w-full text-[clamp(1.4rem,5vw,2.6rem)]')}
          </button>
        {/each}
      </div>
    </div>
  {:else if v.phase === 'over'}
    <div class="card flex min-h-[10rem] flex-col items-center justify-center gap-2 text-center">
      {#if ART.crown}<img src={ART.crown} alt="" class="crown w-16" />{:else}<p class="text-4xl">👑</p>{/if}
      <p class="text-xl font-bold">{v.winner ? `${avatarOf(v.winner)} ${nameOf(v.winner)} selamat sampai akhir!` : 'Semua tertangkap'}</p>
      <p class="text-sm text-muted">Urutan tertangkap: {v.out.map((id) => nameOf(id)).join(' → ') || '-'}</p>
    </div>
  {:else if meP}
    <!-- sudah tertangkap: tempatnya tetap ada supaya panel di bawah tidak naik -->
    <div class="card flex min-h-[10rem] flex-col items-center justify-center gap-1 text-center">
      {#if ART.minion}<img src={ART.minion} alt="" class="w-14" />{:else}<p class="text-4xl">🟣</p>{/if}
      <p class="font-bold">Kamu tertangkap dan jadi monster lumpur!</p>
      <p class="text-sm text-muted">Tonton sampai ada yang selamat sampai akhir.</p>
    </div>
  {/if}

  </div>

  <aside class="sisi flex flex-col gap-3">
  <!-- status pemain (urutan duduk tetap supaya tidak bergeser): posisi, HP, kartu tersedia -->
  <div class="grid gap-2 sm:grid-cols-2 luas:grid-cols-1">
    {#each v.players as p (p.id)}
      {@const id = p.id}
      <div class="card flex min-h-[4.6rem] items-center gap-2 !p-2.5 {p.alive ? '' : 'opacity-50'} {v.target === id && p.alive && v.phase !== 'pick' ? 'ring-2 ring-cyan-300' : ''}" style="border-color:{col(id)}66">
        <span class="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink text-lg" style="background:{col(id)}">{avatarOf(id)}</span>
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-1 truncate text-sm font-bold">
            {#if p.pos}<span class="rounded bg-tint/10 px-1 text-xs">#{p.pos}</span>{/if}
            <span class="truncate">{v.winner === id ? '👑 ' : ''}{p.name}{id === me ? ' (kamu)' : ''}</span>
            {#if v.phase === 'pick' && p.alive}<span class="ml-auto text-xs {p.picked ? 'text-emerald-300' : 'text-faint'}">{p.picked ? '✓' : '…'}</span>{/if}
          </p>
          {#if p.alive}
            <div class="flex flex-col gap-1">
              {@render hearts(p.hp, v.hp_max, 'size-3.5')}
              <span class="flex flex-wrap gap-0.5">
                {#each { length: v.k } as _, i}
                  <span class="grid size-4 place-items-center rounded text-[10px] font-black {p.cards.includes(i + 1) ? '' : 'opacity-20'}" style="background:{col(id)};color:{tint(col(id))}">{i + 1}</span>
                {/each}
              </span>
            </div>
          {:else}<p class="truncate text-xs text-purple-300">🟣 Tertangkap</p>{/if}
        </div>
      </div>
    {/each}
  </div>

    <div class="card riwayat !p-3.5">
      <h3 class="mb-1.5 font-bold">Riwayat</h3>
      <ul class="flex h-28 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.log.length - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
  </aside>
</div>

<style>
  /* posisi lari bergeser halus (pelari yang menyalip melambat di akhir) */
  .runner { transition: left 1.3s cubic-bezier(.45, .05, .25, 1); }
  /* 2 pose bergantian; tiap langkah badan sedikit naik-turun (2 langkah per siklus) */
  .pose-a { animation: pose-a var(--spd, .4s) steps(1) infinite; animation-delay: var(--dl, 0s); }
  .pose-b { animation: pose-b var(--spd, .4s) steps(1) infinite; animation-delay: var(--dl, 0s); }
  @keyframes pose-a { 0% { opacity: 1; } 50% { opacity: 0; } }
  @keyframes pose-b { 0% { opacity: 0; } 50% { opacity: 1; } }
  .run-bob { animation: run-bob calc(var(--spd, .4s) / 2) ease-in-out infinite; animation-delay: var(--dl, 0s); transform-origin: 50% 100%; }
  @keyframes run-bob { 0%, 100% { transform: translateY(0) scaleY(.97); } 50% { transform: translateY(-5%) scaleY(1.02); } }
  /* lari kencang: badan condong ke depan (kiri) */
  .dash { rotate: -7deg; transition: rotate .2s; }
  .dust { animation: dust var(--spd, .3s) ease-out infinite; animation-delay: var(--dl, 0s); opacity: 0; }
  @keyframes dust { 0% { opacity: .9; transform: translateX(-20%) scale(.5); } 100% { opacity: 0; transform: translateX(30%) scale(1.15); } }
  /* lencana warna pemain di monster kecil ikut naik saat pose B (lompat 6/120 tinggi monster) */
  .badge-hop { animation: badge-hop var(--spd, .5s) steps(1) infinite; animation-delay: var(--dl, 0s); }
  @keyframes badge-hop { 0% { transform: none; } 50% { transform: translateY(-16%); } }
  /* monster berjalan: badan lumpur memampat-memanjang & bergoyang kiri-kanan, terus-menerus tanpa lompatan */
  .monster-walk { animation: monster-walk 1.4s ease-in-out infinite; transform-origin: 50% 100%; }
  @keyframes monster-walk {
    0%, 100% { transform: translateY(0) scale(1, 1) skewX(0deg); }
    25% { transform: translateY(0) scale(1.04, .96) skewX(-3deg); }
    50% { transform: translateY(-2.5%) scale(.97, 1.04) skewX(0deg); }
    75% { transform: translateY(0) scale(1.03, .97) skewX(3deg); }
  }
  /* mahkota pemenang: melayang pelan */
  .crown { animation: crown 1.6s ease-in-out infinite; filter: drop-shadow(0 0 8px #fde047); }
  @keyframes crown { 0%, 100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-12%) rotate(4deg); } }
  /* kartu tampil polos dulu ~1 detik baru dirantai, supaya angkanya terbaca sebelum dikunci */
  .chain-in { animation: chain-in .5s cubic-bezier(.3, 1.5, .5, 1) 1.1s both; }
  @keyframes chain-in { 0% { opacity: 0; transform: scale(1.6) rotate(-12deg); } 100% { opacity: 1; transform: none; } }
  .monster-lunge { animation: monster-lunge 1.1s cubic-bezier(.4, 0, .3, 1) both; }
  @keyframes monster-lunge { 0% { transform: none; } 35% { transform: translateX(14%) scale(1.04); } 60% { transform: translateX(-38%) scale(1.12); } 100% { transform: none; } }
  .runner-hit { animation: runner-hit .6s ease-out .55s both; }
  @keyframes runner-hit { 0% { transform: none; filter: none; } 30% { transform: translateX(-12%) rotate(-12deg); filter: brightness(2) saturate(0); } 100% { transform: none; filter: none; } }
  .card-flip { animation: card-flip .45s ease-out both; transform-origin: center; }
  @keyframes card-flip { 0% { transform: rotateY(90deg) scale(.6); } 100% { transform: none; } }
  .target-ring { animation: target-ring 1s ease-in-out infinite; box-shadow: 0 0 14px #67e8f9; }
  @keyframes target-ring { 50% { opacity: .45; } }
  @media (prefers-reduced-motion: reduce) {
    .run-bob, .pose-a, .pose-b, .badge-hop, .dust, .monster-walk, .monster-lunge, .crown, .runner-hit, .card-flip, .target-ring, .chain-in { animation: none; }
    .pose-b { opacity: 0; }
  }
</style>
