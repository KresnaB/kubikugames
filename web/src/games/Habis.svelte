<script>
  import Rules from '../lib/Rules.svelte'
  import { untrack } from 'svelte'
  import Timer from '../lib/Timer.svelte'
  import HabisCard from '../lib/HabisCard.svelte'
  import HIcon from '../lib/HIcon.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TeamTag, { teamWin } from '../lib/TeamTag.svelte'

  const HEX = ['#e5383b', '#f5b700', '#22a85a', '#2f6fe4']
  const CNAME = ['Merah', 'Kuning', 'Hijau', 'Biru']
  const NAME = { skip: 'Lewati', rev: 'Balik', d2: '+2', d4: '+4', all: 'Buang Semua', skipall: 'Lewati Semua', w: 'Bebas', wd4: 'Bebas +4', wrd4: 'Bebas Balik +4', wd6: 'Bebas +6', wd10: 'Bebas +10', roul: 'Rolet Warna' }
  const label = (c) => `${NAME[c.k] ?? c.k}${c.c === null ? '' : ' ' + CNAME[c.c]}`

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let mine = $derived(v.cur === me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let hand = $derived(v.hand ?? [])
  let others = $derived(v.players.filter((p) => p.id !== me))
  let picking = $state(null) // indeks kartu bebas yang menunggu pilihan warna
  let live = $derived(v.phase !== 'over' && v.phase !== 'deal')

  // ---- animasi kartu terbang dari dek: pembagian awal & ambil kartu ----
  let deckEl = $state(), handEl = $state()
  let hold = $state({}) // id pemain -> jumlah kartu yang masih terbang (belum ditampilkan)
  const held = (id) => hold[id] ?? 0
  // "kurangi gerakan" (mis. Animation effects Windows dimatikan): tetap dianimasikan karena menunjukkan siapa dapat kartu, tapi lebih singkat tanpa putaran
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  function land(id) { hold[id] = Math.max(0, held(id) - 1) }
  function fly(id, delay) {
    hold[id] = held(id) + 1
    setTimeout(() => {
      const src = deckEl?.firstElementChild
      // tujuan: kartu tersembunyi berikutnya di tanganku, atau kotak lawan
      const dst = id === me ? handEl?.children[handEl.children.length - held(id)] : document.querySelector(`[data-pid="${id}"]`)
      if (!src || !dst) return land(id)
      sfx('card')
      const f = src.getBoundingClientRect(), t = dst.getBoundingClientRect()
      const w = id === me ? t.width : 36
      const el = src.cloneNode(true)
      Object.assign(el.style, { position: 'fixed', left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, margin: 0, zIndex: 60, pointerEvents: 'none' })
      document.body.append(el)
      const dx = t.left + t.width / 2 - (f.left + f.width / 2), dy = t.top + t.height / 2 - (f.top + f.height / 2)
      el.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${w / f.width}) rotate(${calm ? 0 : fastrot()}deg)` }],
        { duration: calm ? 300 : 420, easing: 'cubic-bezier(.3,.7,.4,1)' }).finished.finally(() => { el.remove(); land(id) })
    }, delay)
  }
  const fastrot = () => Math.round(Math.random() * 30 - 15)

  let prev = null // { seq, counts }
  $effect(() => {
    const seq = v.seq, phase = v.phase, left = v.left_ms
    const counts = Object.fromEntries(v.players.map((p) => [p.id, p.count]))
    untrack(() => {
      const fresh = phase === 'deal' && (!prev || seq < prev.seq)
      if (fresh) {
        // bagi 7 kartu bergiliran, dipas dengan sisa waktu fase pembagian di server
        hold = {}
        const ids = v.players.map((p) => p.id), total = ids.length * 7
        const gap = Math.max(15, (left - 500) / total)
        for (let r = 0; r < 7; r++) ids.forEach((id, k) => fly(id, (r * ids.length + k) * gap))
      } else if (prev) {
        // kartu bertambah (ambil, kena +2/+4, rolet, tangkap). Tukar/oper tangan (naik = turun) tidak dianimasikan.
        const d = Object.entries(counts).map(([id, c]) => [+id, c - (prev.counts[id] ?? c)])
        const up = d.reduce((a, [, x]) => a + Math.max(0, x), 0), down = d.reduce((a, [, x]) => a + Math.max(0, -x), 0)
        if (up > 0 && up !== down) for (const [id, x] of d) for (let k = 0; k < Math.min(x, 12); k++) fly(id, k * 110)
        if (down > 0 && up !== down) sfx('play')
      }
      prev = { seq, counts }
    })
  })

  // buang angka kembar: pemain memilih kartu mana yang ikut dibuang dan kartu TERAKHIR (paling atas = warna untuk lawan).
  // Kartu pertama dipilihkan otomatis: harus cocok dengan kartu di meja.
  let twin = $state(null) // { group: [idx], picked: [idx], last: idx }
  function openTwin(i) {
    const k = hand[i].k
    const group = hand.map((_, x) => x).filter((x) => hand[x].k === k)
    twin = { group, picked: [...group], last: i }
    fixLast()
  }
  // urutan sah dari pilihan: [pertama yang cocok, ...tengah, terakhir]; null kalau tidak mungkin
  function orderOf(t, last = t.last) {
    if (!t.picked.includes(last)) return null
    if (t.picked.length === 1) return v.playable.includes(last) ? [last] : null
    const first = t.picked.find((x) => x !== last && v.playable.includes(x))
    if (first === undefined) return null
    return [first, ...t.picked.filter((x) => x !== first && x !== last), last]
  }
  // kartu terakhir yang dipilih tidak sah lagi (mis. dikeluarkan dari pilihan) -> pilih yang sah
  function fixLast() {
    if (orderOf(twin)) return
    const ok = twin.picked.find((x) => orderOf(twin, x))
    if (ok !== undefined) twin.last = ok
  }
  function togglePick(x) {
    twin.picked = twin.picked.includes(x) ? twin.picked.filter((y) => y !== x) : twin.group.filter((y) => y === x || twin.picked.includes(y))
    fixLast()
  }
  let twinOrder = $derived(twin ? orderOf(twin) : null)
  function playTwin() {
    const o = twinOrder
    if (!o) return
    act(o.length === 1 ? { a: 'play', i: o[0] } : { a: 'play', i: o[0], more: o.slice(1) })
    twin = null
  }
  let maxTwins = $derived(Math.max(0, ...hand.filter((c) => /^\d$/.test(c.k)).map((c) => hand.filter((d) => d.k === c.k).length)))
  let canCall = $derived(hand.length > 0 && (hand.length <= 2 || (v.multi && maxTwins > 1 && maxTwins + 1 === hand.length)))

  function tap(i) {
    if (!v.playable.includes(i)) return
    const c = hand[i]
    if (c.c === null && c.k !== 'roul') picking = i
    else if (v.multi && /^\d$/.test(c.k) && hand.some((d, x) => x !== i && d.k === c.k)) openTwin(i)
    else act({ a: 'play', i })
  }
  function pick(color) {
    act({ a: 'play', i: picking, color })
    picking = null
  }
  $effect(() => { if (!mine || v.phase !== 'play') picking = twin = null })
</script>

{#snippet swatch(i, cls)}
  <span class="inline-block shrink-0 rounded-full border-2 border-white ring-1 ring-ink {cls}" style="background:{HEX[i]}"></span>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_280px]">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class="flex flex-wrap items-center gap-2">
      {#if v.mode === 'nm'}<span class="chip gap-1 bg-red-600/40"><HIcon name="flame" class="size-4 text-orange-300" />Tanpa Ampun</span>
      {:else if v.stacking}<span class="chip">Tumpuk kartu tambah</span>{/if}
      {#if v.multi}<span class="chip">Buang angka kembar</span>{/if}
      <div class="min-w-32 flex-1 {live ? '' : 'invisible'}"><Timer left={v.left_ms} total={v.total_ms} /></div>
    </div>

    <!-- lawan -->
    <div class="flex flex-wrap justify-center gap-2">
      {#each others as p (p.id)}
        {@const turn = p.id === v.cur && live}
        <div data-pid={p.id} class="relative flex min-w-28 items-center gap-2 rounded-2xl border-2 px-3 py-2 max-sm:min-w-0 max-sm:basis-[31%] max-sm:gap-1.5 max-sm:px-1.5 max-sm:py-1.5 transition
          {turn ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(250,204,21,.35)]' : 'border-tint/10 bg-tint/5'} {p.out ? 'opacity-40' : ''}">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-tint/10 text-xl max-sm:size-7 max-sm:text-base">
            {#if p.out}<HIcon name="skull" class="size-6 text-fg-2" />{:else}{avatarOf(p.id)}{/if}
          </span>
          <span class="flex min-w-0 flex-col">
            <span class="flex max-w-28 items-center gap-1 text-sm font-semibold">{#if v.teams}<TeamTag t={p.team} />{/if}<span class="truncate">{p.name}</span></span>
            <span class="flex items-center gap-1 whitespace-nowrap text-xs text-fg-2 max-sm:text-[11px]"><HIcon name="cards" class="size-3.5" />{p.count - held(p.id)} · {p.score} poin</span>
            <!-- kipas punggung kartu: sisa kartu lawan terlihat sekilas -->
            {#if !p.out && p.count - held(p.id) > 0}
              {@const n = p.count - held(p.id)}
              <span class="mt-1 flex h-7 items-end pl-1 max-sm:hidden" aria-hidden="true">
                {#each { length: Math.min(n, 12) } as _, k}
                  <span class="block origin-bottom {k ? (n > 7 ? '-ml-2' : '-ml-1') : ''}" style="transform:rotate({(k - (Math.min(n, 12) - 1) / 2) * 5}deg)"><HabisCard class="w-[1.1rem]" /></span>
                {/each}
                {#if n > 12}<span class="ml-1 text-[10px] font-bold text-fg-2">+{n - 12}</span>{/if}
              </span>
            {/if}
          </span>
          {#if p.called && !p.out && p.count > 0 && p.count <= 2}
            <span class="absolute -right-2 -top-2 flex items-center gap-0.5 rounded-full bg-pink-500 px-1.5 py-0.5 text-[10px] font-bold"><HIcon name="megaphone" class="size-3" />1</span>
          {/if}
          {#if v.open === p.id}
            <button class="btn absolute -bottom-3 left-1/2 flex -translate-x-1/2 animate-pulse items-center gap-1 whitespace-nowrap bg-red-500 px-2 py-0.5 text-xs text-white"
              onclick={() => act({ a: 'catch', id: p.id })}><HIcon name="alert" class="size-3.5" />Tangkap!</button>
          {/if}
        </div>
      {/each}
    </div>

    <!-- meja -->
    <div class="relative flex items-center justify-center gap-8 overflow-hidden rounded-3xl border-4 py-7 short:py-3 transition-colors sm:gap-12"
      style="border-color:{HEX[v.color]};background:radial-gradient(ellipse at center,{HEX[v.color]}40,transparent 70%),repeating-linear-gradient(45deg,#ffffff06 0 12px,transparent 12px 24px)">
      <span class="absolute left-3 top-3 text-muted" title={v.dir === 1 ? 'Searah jarum jam' : 'Berlawanan jarum jam'}>
        <HIcon name={v.dir === 1 ? 'turn-cw' : 'turn-ccw'} class="size-8" />
      </span>
      <button class="relative transition enabled:hover:-translate-y-1 disabled:cursor-default" disabled={!(mine && v.phase === 'play' && v.drew === null)}
        onclick={() => act({ a: 'draw' })} aria-label="Ambil kartu">
        <span class="absolute left-1.5 top-1.5"><HabisCard class="w-20 sm:w-24" /></span>
        <span class="absolute left-0.5 top-0.5"><HabisCard class="w-20 sm:w-24" /></span>
        <span class="relative block" bind:this={deckEl}><HabisCard class="w-20 sm:w-24" /></span>
        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2 text-xs text-white tabular-nums">{v.deck}</span>
      </button>
      <div class="relative">
        {#key v.seq}<span class="pop block rotate-[4deg]"><HabisCard card={v.top} class="w-24 sm:w-28" /></span>{/key}
        {#if v.stack}<span class="absolute -right-4 -top-4 animate-bounce rounded-full border-2 border-white bg-red-600 px-2.5 py-1 text-lg font-black shadow-lg">+{v.stack}</span>{/if}
      </div>
      <span class="absolute bottom-2.5 right-3 flex items-center gap-1.5 text-sm font-semibold">{@render swatch(v.color, 'size-3.5')}{CNAME[v.color]}</span>
    </div>

    <!-- status & aksi -->
    <!-- tinggi minimum tetap supaya tangan di bawahnya tidak naik-turun -->
    <div class="card relative flex min-h-[10.5rem] max-sm:min-h-32 max-sm:!p-3 short:min-h-24 short:gap-2 short:!py-2.5 flex-col items-center justify-center gap-3 !p-4 text-center {mine && live ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        <h2 class="flex items-center gap-2 text-2xl font-bold"><HIcon name="trophy" class="size-7 text-amber-300" />{v.teams ? teamWin(v.players, v.winner) : `${nameOf(v.winner)} menang!`} +{v.round_win.pts} poin</h2>
        {#if v.teams}<p class="-mt-2 text-sm text-fg-2">{nameOf(v.winner)} menghabiskan kartu duluan</p>{/if}
        <div class="flex w-full flex-col gap-2 text-left">
          {#each v.round_win.hands.filter((h) => h.cards.length) as h (h.id)}
            <div class="flex items-center gap-1 overflow-x-auto pb-1"><span class="w-28 shrink-0 truncate text-sm">{avatarOf(h.id)} {nameOf(h.id)}</span>
              {#each h.cards as c}<HabisCard card={c} class="w-9" />{/each}</div>
          {/each}
        </div>
      {:else if v.phase === 'deal'}
        <p class="animate-pulse text-lg font-bold">Membagikan kartu…</p>
      {:else if v.phase === 'pick'}
        {#if mine}
          <p class="text-lg font-bold">Kartu pembuka adalah kartu Bebas. Kamu yang memilih warnanya!</p>
          <div class="flex gap-2">
            {#each HEX as _, i}<button class="flex flex-col items-center gap-1 text-xs" aria-label={CNAME[i]} onclick={() => act({ a: 'color', color: i })}>{@render swatch(i, 'size-12')}{CNAME[i]}</button>{/each}
          </div>
        {:else}<p class="text-muted">{nameOf(v.cur)} memilih warna untuk kartu pembuka…</p>{/if}
      {:else if v.phase === 'challenge'}
        {#if mine}
          <p class="text-lg font-bold">{nameOf(v.challenger_of)} memainkan Bebas +4 ke kamu!</p>
          <p class="text-sm text-muted">Tantang kalau kamu curiga dia sebenarnya masih punya kartu dengan warna sebelumnya. Benar: dia ambil 4. Salah: kamu ambil 6.</p>
          <div class="flex gap-2">
            <button class="btn-primary flex items-center gap-1.5" onclick={() => act({ a: 'challenge', yes: true })}><HIcon name="scale" class="size-5" />Tantang</button>
            <button class="btn-ghost" onclick={() => act({ a: 'challenge', yes: false })}>Terima +4</button>
          </div>
        {:else}<p class="text-muted">{nameOf(v.cur)} memutuskan menantang Bebas +4 atau tidak…</p>{/if}
      {:else if v.phase === 'swap'}
        {#if mine}
          <p class="text-lg font-bold">Kartu 7! Tukar tangan dengan siapa?</p>
          <div class="flex flex-wrap justify-center gap-2">
            {#each others.filter((p) => !p.out) as p (p.id)}
              <button class="btn-ghost flex items-center gap-1.5" onclick={() => act({ a: 'swap', id: p.id })}>{avatarOf(p.id)} {p.name} <span class="flex items-center gap-0.5 text-xs text-muted"><HIcon name="cards" class="size-3.5" />{p.count}</span></button>
            {/each}
          </div>
        {:else}<p class="text-muted">{nameOf(v.cur)} memilih teman tukar kartu…</p>{/if}
      {:else if v.phase === 'roulette'}
        {#if mine}
          <p class="flex items-center gap-2 text-lg font-bold"><HIcon name="roul" class="size-6" />Rolet Warna! Pilih warna.</p>
          <p class="text-sm text-muted">Kartu dibuka satu per satu sampai warna itu keluar, semuanya masuk ke tanganmu.</p>
          <div class="flex gap-2">
            {#each HEX as _, i}<button class="flex flex-col items-center gap-1 text-xs" aria-label={CNAME[i]} onclick={() => act({ a: 'roulette', color: i })}>{@render swatch(i, 'size-12')}{CNAME[i]}</button>{/each}
          </div>
        {:else}<p class="text-muted">{nameOf(v.cur)} kena Rolet Warna dan sedang memilih warna…</p>{/if}
      {:else if mine}
        <p class="font-bold">
          {#if v.stack}Kamu kena +{v.stack}! Tumpuk dengan kartu tambah yang sama atau lebih besar, atau ambil semuanya.
          {:else if v.drew !== null}{v.mode === 'nm' ? 'Dapat kartu yang bisa dimainkan, mainkan sekarang!' : 'Kartu yang baru diambil bisa dimainkan. Mainkan atau simpan.'}
          {:else if v.playable.length}Giliranmu! Mainkan kartu yang cocok warna atau angka/simbolnya.
          {:else}Tidak ada kartu yang cocok, ambil kartu.{/if}
        </p>
        <div class="flex flex-wrap justify-center gap-2">
          {#if v.drew === null}<button class="btn-ghost" onclick={() => act({ a: 'draw' })}>{v.stack ? `Ambil ${v.stack} kartu` : v.mode === 'nm' ? 'Ambil sampai bisa main' : 'Ambil 1 kartu'}</button>{/if}
          {#if v.drew !== null && v.mode !== 'nm'}<button class="btn-ghost" onclick={() => act({ a: 'pass' })}>Simpan & lewati</button>{/if}
        </div>
      {:else}
        <p class="text-muted">Giliran {avatarOf(v.cur)} {nameOf(v.cur)}{v.stack ? ` (kena +${v.stack})` : ''}</p>
      {/if}
      {#if v.peek}
        <div class="w-full rounded-2xl border border-tint/10 bg-shade/20 p-2 text-left">
          <p class="mb-1 flex items-center gap-1.5 text-sm text-fg-2"><HIcon name="scale" class="size-4" />Kartu {nameOf(v.peek.id)} saat ditantang (hanya kamu yang melihat):</p>
          <div class="flex flex-wrap gap-1">{#each v.peek.cards as c}<HabisCard card={c} class="w-10" />{/each}</div>
        </div>
      {/if}
      {#if meP && !meP.out && canCall && !meP.called && live}
        <button class="btn flex animate-pulse items-center gap-2 bg-gradient-to-r from-pink-500 to-amber-400 text-lg text-white" onclick={() => act({ a: 'uno' })}>
          <HIcon name="megaphone" class="size-6" />Tinggal satu!</button>
      {/if}
    </div>

    <!-- tanganku -->
    {#if meP}
      <div class="card relative !p-3 {mine && live ? 'my-turn-soft' : ''}">
        <div class="mb-2 flex items-center justify-between text-sm">
          <b class="flex items-center gap-1.5"><HIcon name="cards" class="size-4" />Kartumu ({hand.length - held(me)})</b>
          <span class="flex items-center gap-1 text-muted">
            {#if meP.out}<HIcon name="skull" class="size-4" />Kamu gugur di ronde ini{:else}{meP.score} poin{/if}{v.mode === 'nm' ? ' · gugur di 25 kartu' : ''}
          </span>
        </div>
        <div class="flex flex-wrap justify-center gap-1.5 pt-3 sm:gap-2" bind:this={handEl}>
          {#each hand as c, i (i + ':' + c.k + c.c)}
            {@const can = v.playable.includes(i)}
            <button class="rounded-[12%] transition {i >= hand.length - held(me) ? 'invisible' : ''} {can ? '-translate-y-2 cursor-pointer hover:-translate-y-4' : mine && v.phase === 'play' ? 'opacity-40 saturate-50' : ''} {v.drew === i ? 'ring-4 ring-amber-300' : ''}"
              disabled={!can} onclick={() => tap(i)} aria-label="Kartu {label(c)}{can ? ', bisa dimainkan' : ''}">
              <HabisCard card={c} class={hand.length > 14 ? 'w-12 sm:w-14' : 'w-[3.75rem] sm:w-[4.75rem] short:w-[4.1rem]'} />
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <aside class="sisi flex flex-col gap-3">
    <div class="card !p-4">
      <h3 class="mb-2 font-bold">Skor</h3>
      {#each [...v.players].sort((a, b) => b.score - a.score) as p (p.id)}
        <div class="flex items-center gap-2 py-1 {p.id === v.cur && live ? 'text-amber-300' : ''}">
          {#if v.teams}<TeamTag t={p.team} />{/if}<span>{avatarOf(p.id)}</span><span class="flex-1 truncate">{p.name}{p.id === me ? ' (kamu)' : ''}</span>
          <span class="flex items-center gap-0.5 text-xs text-muted"><HIcon name="cards" class="size-3.5" />{p.count - held(p.id)}</span><b class="w-10 text-right">{p.score}</b>
        </div>
      {/each}
    </div>
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex h-48 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Buang kartu yang sama warna atau angka/simbolnya dengan kartu teratas. Kartu Bebas bisa dimainkan kapan saja dan kamu memilih warna baru.</li>
        <li>Lewati: pemain berikutnya dilewati. Balik: arah giliran berbalik (berdua sama dengan Lewati). +2: pemain berikutnya ambil 2 dan dilewati.</li>
        {#if v.mode === 'nm'}
          <li>Kartu tambah (+2, +4, Bebas Balik +4, +6, +10) selalu bisa ditumpuk dengan kartu tambah yang nilainya sama atau lebih besar. Yang tidak bisa menumpuk mengambil semuanya dan dilewati.</li>
          <li>Tidak punya kartu yang cocok: ambil terus sampai dapat kartu yang bisa dimainkan, lalu mainkan.</li>
          <li>Buang Semua: buang juga semua kartu warna itu di tanganmu. Lewati Semua: kamu main lagi. Rolet Warna: pemain berikutnya memilih warna lalu membuka kartu sampai warna itu keluar dan mengambil semuanya.</li>
          <li>0: semua tangan dioper ke pemain berikutnya. 7: tukar tangan dengan pemain pilihanmu.</li>
          <li>Bebas Balik +4: arah berbalik, lalu pemain berikutnya ambil 4. Kalau tinggal berdua, kamu sendiri yang kena +4 (boleh ditumpuk balik).</li>
          <li>Pegang 25 kartu atau lebih = gugur. Kartunya disisihkan sampai dek dikocok ulang. Pemenang ronde mendapat bonus 250 poin per pemain yang gugur.</li>
          <li>Kartu pembuka selalu kartu angka (kartu aksi dilewati).</li>
        {:else}
          <li>Bebas +4: pemain berikutnya ambil 4 dan dilewati. Hanya sah kalau kamu tidak punya kartu dengan warna yang sedang berlaku; korban boleh menantang (benar: pelaku ambil 4, salah: penantang ambil 6).</li>
          <li>Tidak punya kartu yang cocok: ambil 1 kartu. Kalau bisa dimainkan, boleh langsung dimainkan.</li>
          <li>Kartu pembuka: Lewati = pemain pertama dilewati, Balik = bandar mulai duluan dengan arah berlawanan, +2 = pemain pertama ambil 2 dan dilewati, Bebas = pemain pertama memilih warna.</li>
          <li>Kalau kartu terakhir pemenang adalah +2 atau Bebas +4, pemain berikutnya tetap mengambil kartunya dan kartu itu ikut dihitung poin.</li>
          {#if v.stacking}<li>Tumpuk: +2 dan +4 boleh ditumpuk dengan kartu tambah yang sama atau lebih besar.</li>{/if}
        {/if}
        {#if v.multi}<li>Buang angka kembar: kartu angka yang sama boleh dibuang sekaligus (warna apa saja), asal kartu pertama cocok. Kartu paling atas menentukan warna. Habis sekaligus = menang tanpa perlu bilang "Tinggal satu!".</li>{/if}
        <li>Sisa 2 kartu: tekan "Tinggal satu!" sebelum atau sesudah membuang kartu. Ketahuan lupa sebelum pemain berikutnya bergerak = ambil 2 kartu.</li>
        <li>Satu ronde = satu game. Pemenang mendapat poin dari sisa kartu lawan (angka = nilainya, aksi = 20, Bebas = 50).</li>
        {#if v.teams}<li>Mode tim: kawan setim duduk berselang. Satu anggota habis kartu = seluruh tim menang dan tiap anggota mendapat poin dari sisa kartu tim lawan.</li>{/if}
      </ul>
    </Rules>
  </aside>
</div>

{#if twin}
  <div class="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-ink/80 p-4" role="presentation" onclick={(e) => e.target === e.currentTarget && (twin = null)}>
    <div class="pop card flex w-full max-w-md flex-col gap-4 text-center" role="dialog" aria-modal="true" aria-label="Buang kartu kembar">
      <h2 class="text-xl font-bold">Buang kartu {hand[twin.group[0]].k} kembar</h2>

      <div class="flex flex-col gap-2">
        <p class="text-sm font-semibold text-fg-2">1. Kartu yang ikut dibuang</p>
        <div class="flex flex-wrap justify-center gap-2">
          {#each twin.group as x (x)}
            {@const on = twin.picked.includes(x)}
            <button class="relative rounded-[12%] transition {on ? '-translate-y-1' : 'opacity-35 saturate-50'}" aria-pressed={on} aria-label="{label(hand[x])}{on ? ', ikut dibuang' : ''}" onclick={() => togglePick(x)}>
              <HabisCard card={hand[x]} class="w-14" />
              {#if on}<span class="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white ring-2 ring-ink">✓</span>{/if}
            </button>
          {/each}
        </div>
      </div>

      {#if twin.picked.length > 1}
        <div class="flex flex-col gap-2">
          <p class="text-sm font-semibold text-fg-2">2. Kartu terakhir (paling atas, warnanya berlaku untuk lawan)</p>
          <div class="flex flex-wrap justify-center gap-2">
            {#each twin.picked as x (x)}
              {@const ok = !!orderOf(twin, x)}
              <button class="flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition disabled:opacity-35
                {twin.last === x ? 'border-white bg-tint/15' : 'border-tint/10 bg-tint/5 hover:bg-tint/10'}" disabled={!ok}
                title={ok ? '' : 'Hanya kartu ini yang cocok dengan meja, jadi harus dibuang pertama'} onclick={() => (twin.last = x)}>
                {@render swatch(hand[x].c, 'size-4')}{CNAME[hand[x].c]}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if twinOrder}
        <!-- pratinjau tumpukan: kiri dibuang pertama, kanan paling atas -->
        <div class="flex flex-col items-center gap-2 rounded-2xl bg-shade/25 p-3">
          <div class="flex items-end justify-center">
            {#each twinOrder as x, k (x)}
              <span class="block {k ? '-ml-5' : ''}"><HabisCard card={hand[x]} class={k === twinOrder.length - 1 ? 'w-16 ring-2 ring-amber-300 rounded-[12%]' : 'w-12'} /></span>
            {/each}
          </div>
          <p class="flex items-center gap-1.5 text-xs font-bold text-amber-300">Paling atas, untuk lawan: {@render swatch(hand[twinOrder.at(-1)].c, 'size-3.5')}{CNAME[hand[twinOrder.at(-1)].c]}</p>
        </div>
      {:else}
        <p class="text-sm text-amber-300">Pilih minimal satu kartu yang cocok dengan kartu di meja.</p>
      {/if}

      <div class="flex gap-2">
        <button class="btn-ghost flex-1" onclick={() => (twin = null)}>Batal</button>
        <button class="btn-primary flex-[2] text-lg" disabled={!twinOrder} onclick={playTwin}>
          Buang {twinOrder?.length ?? 0} kartu{twinOrder && twinOrder.length === hand.length ? ', habis!' : ''}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if picking !== null}
  <div class="fixed inset-0 z-40 grid place-items-center bg-ink/80 p-4" role="dialog" aria-modal="true" aria-label="Pilih warna">
    <div class="card flex flex-col items-center gap-4 text-center">
      <h2 class="text-xl font-bold">Pilih warna</h2>
      <div class="grid grid-cols-2 gap-3">
        {#each HEX as hex, i}
          <button class="h-20 w-28 rounded-2xl border-4 border-white font-bold text-white ring-2 ring-ink [text-shadow:0_1px_0_#0f0b1e]" style="background:{hex}" onclick={() => pick(i)}>{CNAME[i]}</button>
        {/each}
      </div>
      <button class="btn-ghost" onclick={() => (picking = null)}>Batal</button>
    </div>
  </div>
{/if}
