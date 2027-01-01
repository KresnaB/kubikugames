<script>
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { rolling } from '../lib/rolling.svelte.js'
  import { ask } from '../lib/dialog.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'

  // potret dari Neon; kalau belum ada, pakai emoji
  const art = Object.fromEntries(Object.entries(import.meta.glob('../assets/pasar/*.svg', { eager: true, query: '?url', import: 'default' }))
    .map(([p, u]) => [p.split('/').pop().replace('.svg', ''), u]))

  const JEJAK = Object.values(import.meta.glob('../assets/pasar-fx/jejak.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const STEP_MS = 170

  const ZONES = [
    { n: 'Kuliner', e: '🍜', bg: 'bg-rose-400/60', ring: 'ring-rose-300' },
    { n: 'Wahana', e: '🎡', bg: 'bg-sky-400/60', ring: 'ring-sky-300' },
    { n: 'Lapak', e: '👕', bg: 'bg-amber-300/60', ring: 'ring-amber-200' },
    { n: 'Panggung', e: '🎤', bg: 'bg-emerald-400/60', ring: 'ring-emerald-300' },
  ]
  // tetangga tiap lokasi (sama dengan adjacent() di server); null = Alun-alun, bersebelahan dengan semua distrik
  const NEAR = { 0: [1, 2, null], 1: [0, 3, null], 2: [0, 3, null], 3: [1, 2, null], null: [0, 1, 2, 3] }
  const near = (a, b) => NEAR[a].includes(b)
  const zname = (z) => (z === null ? 'Alun-alun' : ZONES[z].n)
  const zoneFace = (z) => ({ ...ZONES[z], d: `Pindahkan 1 warga dari ${NEAR[z].map(zname).join(', ')} ke ${ZONES[z].n}, atau dari ${ZONES[z].n} ke salah satunya` })
  const FACES = {
    z0: zoneFace(0), z1: zoneFace(1), z2: zoneFace(2), z3: zoneFace(3),
    free: { n: 'Bebas', e: '🦶', bg: 'bg-violet-400/60', d: 'Pindahkan 1 warga mana saja ke lokasi sebelahnya' },
    strike: { n: 'Serang!', e: '🗡️', bg: 'bg-red-600/70', d: 'Serang 1 warga di distrik yang sama dengan penyamaranmu' },
  }
  // pindah selalu ke lokasi tetangga (tidak di lokasi yang sama); dadu warna z: masuk ke z atau keluar dari z
  const canMove = (f, from, to) => near(from, to) && (f === 'free' || (f?.[0] === 'z' && (from === +f[1] || to === +f[1])))
  let v = $derived(net.st.view)
  // ukuran papan dari server (12x12 sampai 20x20); Alun-alun = persegi di tengah (sama dengan zone() di server)
  let N = $derived(v.size)
  let K = $derived(Math.floor(N / 3) + ((N - Math.floor(N / 3)) % 2))
  let A = $derived((N - K) >> 1)
  const zone = (r, c) => {
    if (r >= A && r < A + K && c >= A && c < A + K) return null
    const m = N >> 1
    if (N % 2 === 0) return (r >= m) * 2 + (c >= m)
    return r < m && c <= m ? 0 : r <= m && c > m ? 1 : r > m && c >= m ? 3 : 2
  }
  let me = $derived(net.st.me)
  let myTurn = $derived(v.cur === me && v.phase !== 'over')
  let alive = $derived(v.chars.filter((c) => c.alive))
  let mine = $derived(v.my_char == null ? null : v.chars[v.my_char])
  let face = $derived(v.face ? FACES[v.face] : null)
  // kocok dadu dulu, baru hasilnya tampil (server menahan hasil ~1,5 dtk di fase "show")
  const roll = rolling(() => ({ seq: v.seq, phase: v.phase }))
  const FKEYS = Object.keys(FACES)
  let shown = $derived(roll.on ? (roll.tick, FACES[FKEYS[Math.floor(Math.random() * FKEYS.length)]]) : face)
  // serang hanya lewat sisi Serang, ke warga di lokasi yang sama (distrik atau Alun-alun)
  let canStrike = $derived(v.face === 'strike' && !!mine && mine.alive)

  let sel = $state(null)
  let lastSeq = -1
  $effect(() => { if (v.seq !== lastSeq) { lastSeq = v.seq; sel = null } })

  let acting = $derived(myTurn && v.phase === 'act')
  // petak kosong tujuan yang sah untuk warga ch (langsung pindah, tanpa batas langkah)
  function destsOf(ch) {
    const busy = new Set(alive.map((c) => c.r * N + c.c)), from = zone(ch.r, ch.c), out = new Set()
    for (let k = 0; k < N * N; k++) if (!busy.has(k) && canMove(v.face, from, zone(Math.floor(k / N), k % N))) out.add(k)
    return out
  }
  // warga yang boleh dipindahkan (punya tujuan sah)
  let movable = $derived(!acting || v.face === 'strike' ? [] : alive.filter((c) => destsOf(c).size > 0).map((c) => c.i))
  // target serangan: sedistrik dengan penyamaranmu
  let targets = $derived(!acting || !canStrike ? [] : alive.filter((c) => c.i !== mine.i && zone(c.r, c.c) === zone(mine.r, mine.c)).map((c) => c.i))

  let dest = $derived(sel === null ? new Set() : destsOf(v.chars[sel]))

  async function clickChar(c) {
    if (targets.includes(c.i)) {
      if (await ask({ title: `Serang ${c.name}?`, text: 'Kalau ternyata itu penyamaran pemain lain, dia tersingkir. Kalau warga biasa, seranganmu sia-sia.', ok: 'Serang', danger: true })) act({ a: 'strike', c: c.i })
    } else if (movable.includes(c.i)) sel = sel === c.i ? null : c.i
  }
  async function cull() {
    if (await ask({ title: 'Singkirkan warga acak?', text: 'Satu warga biasa di papan disingkirkan secara acak (tidak pernah penyamaran pemain). Ini menggantikan pindah atau serang di giliran ini.', ok: 'Singkirkan' })) act({ a: 'cull' })
  }
  function clickCell(r, c) {
    if (sel !== null && dest.has(r * N + c)) act({ a: 'move', c: sel, to: [r, c] })
  }
  const owner = (c) => (c.owner != null && c.owner !== me ? c.owner : null)

  // garis jejak gerak terakhir; warganya ikut berjalan menyusuri jalur (bukan meluncur diagonal)
  let trail = $derived(v.trail)
  let els = $state({})
  let walked = net.st.view?.trail?.seq ?? -1 // jangan putar ulang saat baru masuk / reconnect
  $effect(() => {
    const t = trail
    if (!t || t.seq === walked) return
    walked = t.seq
    sfx('move')
    els[t.c]?.animate(t.path.map(([r, c]) => ({ top: pct(r), left: pct(c) })), { duration: Math.max(450, STEP_MS * (t.path.length - 1)), easing: 'cubic-bezier(.3,.7,.4,1)' })
  })
  let dead = net.st.view?.chars?.filter((c) => !c.alive).length ?? 0
  $effect(() => {
    const n = v.chars.filter((c) => !c.alive).length
    if (n > dead) sfx('hit')
    dead = n
  })
  const xy = ([r, c]) => `${c + 0.5},${r + 0.5}`
  const pct = (x) => `${(x * 100) / N}%`
</script>

<!-- papan selalu muat setinggi layar (tanpa scroll); panel di samping (desktop) atau di bawah papan (HP), ukurannya tetap supaya papan tidak bergeser -->
<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_260px] luas:items-start">
  <div class="flex min-w-0 flex-col gap-3">
    <div use:pindah={'kepala'} class={v.phase === 'over' ? 'invisible' : ''}><Timer left={v.left_ms} total={v.total_ms} /></div>

    <!-- papan -->
    <!-- papan besar di HP bisa digeser horizontal (petak minimal 26px supaya tetap bisa diketuk) -->
    <div class="-mx-1 overflow-x-auto px-1 pb-1">
    <div class="relative mx-auto aspect-square w-full select-none overflow-hidden rounded-3xl border-4 border-ink shadow-2xl shadow-violet-900/40"
      style="max-width:min({N * 44}px, var(--isi));min-width:{N * 22}px">
      <div class="absolute inset-0 grid" style="grid-template-columns:repeat({N},1fr);grid-template-rows:repeat({N},1fr)">
        {#each { length: N * N } as _, k}
          {@const r = Math.floor(k / N)}
          {@const c = k % N}
          {@const z = zone(r, c)}
          {@const ok = dest.has(k)}
          <button class="relative border border-ink/20 {z === null ? 'border-ink/10 bg-stone-300/80' : ZONES[z].bg} {ok ? 'cursor-pointer' : 'cursor-default'}"
            onclick={() => clickCell(r, c)} tabindex={ok ? 0 : -1} aria-hidden={!ok} aria-label={ok ? `Pindah ke baris ${r + 1} kolom ${c + 1}` : undefined}>
            {#if ok}<span class="absolute inset-[30%] animate-pulse rounded-full bg-white/80"></span>{/if}
          </button>
        {/each}
      </div>
      <!-- Alun-alun: persegi di tengah yang "menimpa" sudut dalam distrik (bingkai & bayangan saja, isinya tembus klik) -->
      <div class="pointer-events-none absolute grid place-items-center rounded-xl border-4 border-ink shadow-[0_6px_18px_rgba(15,11,30,.55),inset_0_0_0_3px_rgba(255,255,255,.35)]"
        style="top:{pct(A)};left:{pct(A)};width:{pct(K)};height:{pct(K)}">
        <span class="text-center font-bold leading-tight text-ink/35 text-[clamp(.6rem,2vw,1rem)]">⛲<br />Alun-alun</span>
      </div>
      <!-- label distrik -->
      {#each ZONES as zz, i}
        <span class="pointer-events-none absolute text-[clamp(.68rem,1.6vw,.8rem)] font-bold text-ink/75 {i % 2 ? 'right-1.5' : 'left-1.5'} {i > 1 ? 'bottom-0.5' : 'top-0.5'}">{zz.e} {zz.n}</span>
      {/each}

      <!-- jejak tersingkir: tetap di petak tempat warga diserang -->
      {#each v.chars.filter((c) => !c.alive && c.mark !== false) as ch (ch.i)}
        <!-- tembus klik: petaknya tetap bisa jadi tujuan gerak -->
        <span class="pasar-mark pointer-events-none absolute" style="top:{pct(ch.r)};left:{pct(ch.c)};width:{pct(1)};height:{pct(1)}">
          {#if JEJAK}<img src={JEJAK} alt="" class="absolute inset-0 size-full" draggable="false" />
          {:else}<span class="absolute inset-[8%] rounded-full bg-red-500/60"></span>{/if}
          {#if art[ch.key]}<img src={art[ch.key]} alt="" class="absolute inset-[18%] size-[64%] opacity-60 grayscale" draggable="false" />{/if}
          {#if ch.owner}<span class="absolute -right-1 -top-1 rounded-full bg-ink px-0.5 text-[clamp(.5rem,1.4vw,.8rem)]">{avatarOf(ch.owner)}</span>{/if}
          {#if dest.has(ch.r * N + ch.c)}<span class="absolute inset-[30%] animate-pulse rounded-full bg-white/80"></span>{/if}
        </span>
      {/each}

      <!-- garis jejak gerak terakhir -->
      {#if trail && trail.path.length > 1}
        {#key trail.seq}
          {@const dur = Math.max(450, STEP_MS * (trail.path.length - 1))}
          <svg class="pointer-events-none absolute inset-0 size-full" viewBox="0 0 {N} {N}" aria-hidden="true">
            <polyline points={trail.path.map(xy).join(' ')} fill="none" stroke="#0f0b1e" stroke-opacity=".55" stroke-width=".26" stroke-linecap="round" stroke-linejoin="round"
              pathLength="1" class="trail-draw" style="animation-duration:{dur}ms" />
            <polyline points={trail.path.map(xy).join(' ')} fill="none" stroke="#fde047" stroke-width=".13" stroke-linecap="round" stroke-linejoin="round"
              pathLength="1" class="trail-draw" style="animation-duration:{dur}ms" />
            <circle cx={trail.path[0][1] + 0.5} cy={trail.path[0][0] + 0.5} r=".2" fill="#fde047" stroke="#0f0b1e" stroke-width=".06" />
            {#each trail.path.slice(1, -1) as p, i}
              <circle cx={p[1] + 0.5} cy={p[0] + 0.5} r=".09" fill="#fff" class="trail-dot" style="animation-delay:{STEP_MS * (i + 1)}ms" />
            {/each}
          </svg>
        {/key}
      {/if}

      <!-- warga: posisi absolut supaya perpindahan beranimasi -->
      {#each v.chars as ch (ch.i)}
        {@const isT = targets.includes(ch.i)}
        {@const isM = movable.includes(ch.i)}
        {@const o = owner(ch)}
        <button bind:this={els[ch.i]} title={ch.name} onclick={() => clickChar(ch)} disabled={!ch.alive || (!isT && !isM)}
          class="absolute p-[0.4%] transition-all duration-500 ease-out {ch.alive ? '' : 'pointer-events-none scale-0 opacity-0'}"
          style="top:{pct(ch.r)};left:{pct(ch.c)};width:{pct(1)};height:{pct(1)}">
          <span class="relative block size-full rounded-xl
            {sel === ch.i ? 'ring-4 ring-white scale-110' : isT ? 'ring-4 ring-red-500 animate-pulse' : isM ? 'ring-2 ring-white/90' : ''}
            {ch.i === v.my_char ? 'outline-2 outline-dashed outline-amber-300 outline-offset-1' : ''}">
            {#if art[ch.key]}<img src={art[ch.key]} alt={ch.name} class="size-full drop-shadow" draggable="false" />
            {:else}<span class="grid size-full place-items-center rounded-full bg-white text-[clamp(.9rem,3vw,1.6rem)]">🙂</span>{/if}
            {#if o}<span class="absolute -right-1 -top-1 rounded-full bg-ink px-0.5 text-[clamp(.5rem,1.4vw,.8rem)]" title="Penyamaran {nameOf(o)}">{avatarOf(o)}</span>{/if}
            {#if isT}<span class="absolute -bottom-1 -right-1 text-[clamp(.6rem,1.6vw,.9rem)]">🗡️</span>{/if}
          </span>
        </button>
      {/each}
    </div>
    </div>
  </div>

  <aside class="sisi flex flex-col gap-3">
    <!-- kartu aksi: tinggi tetap, isi berganti tanpa menggeser yang lain -->
    <div class="card relative flex min-h-[11.5rem] luas:min-h-[17rem] flex-col gap-2.5 !p-3.5 {myTurn ? 'my-turn' : ''}">
      {#if v.phase === 'over'}
        <p class="text-center text-5xl">{v.winner ? avatarOf(v.winner) : '🤝'}</p>
        <p class="text-center text-xl font-bold">{v.winner ? `${nameOf(v.winner)} bertahan sampai akhir!` : 'Tidak ada yang selamat'}</p>
        <div class="w-full text-left text-sm">
          {#each v.players as p}
            {@const ch = v.chars.find((c) => c.owner === p.id)}
            <p class="flex items-center gap-2 py-0.5">{avatarOf(p.id)} <b>{p.name}</b> = {ch?.name}</p>
          {/each}
        </div>
      {:else}
        <!-- baris dadu: ukuran tetap; sebelum dilempar tampil dadu kosong -->
        <div class="flex items-center gap-3">
          {#key roll.on}
            <div class="grid size-16 shrink-0 place-items-center rounded-2xl border-4 border-ink shadow-lg {shown ? shown.bg : 'bg-tint/10'} {roll.on ? 'dice-roll' : shown ? 'dice-land' : ''}">
              <span class="text-2xl leading-none">{shown ? shown.e : '🎲'}</span><span class="text-[10px] font-bold leading-tight">{shown ? shown.n : '?'}</span>
            </div>
          {/key}
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-fg-2">{avatarOf(v.cur)} <b class="text-fg">{myTurn ? 'Giliranmu' : nameOf(v.cur)}</b></p>
            <p class="text-sm font-semibold leading-snug">
              {#if v.phase === 'show'}{roll.on ? 'Mengocok dadu…' : `Dapat ${face.n}`}
              {:else if v.phase === 'roll'}{myTurn ? 'Lempar dadunya!' : 'Sedang bersiap…'}
              {:else if myTurn}Dapat {face.n}
              {:else}Dapat {face?.n ?? '…'}, sedang bergerak…{/if}
            </p>
          </div>
        </div>
        {#if myTurn && v.phase === 'roll'}
          <button class="btn-primary mt-auto w-full text-lg" onclick={() => act({ a: 'roll' })}>🎲 Lempar dadu</button>
        {:else if myTurn && v.phase === 'act'}
          <p class="text-sm leading-snug">{face.d}.</p>
          <p class="text-xs leading-snug {v.face === 'strike' ? 'text-rose-300' : 'text-muted'}">
            {#if v.face === 'strike'}Wajib menyerang: pilih 1 warga bertanda 🗡️ di lokasi penyamaranmu.
            {:else if sel !== null}Dipilih: <b class="text-fg">{v.chars[sel].name}</b> ({zname(zone(v.chars[sel].r, v.chars[sel].c))}), sekarang klik petak tujuan.
            {:else}Wajib memindahkan 1 warga: pilih warga yang bercahaya, lalu petak tujuan.{/if}
          </p>
          {@const left = v.culls ?? 0}
          {@const npc = alive.length > v.players.filter((p) => p.alive).length}
          <button class="btn-ghost mt-auto w-full !py-2 text-sm" disabled={!left || !npc} onclick={cull}>🎯 Singkirkan warga acak (sisa {left}x)</button>
        {:else if face && v.phase !== 'roll'}
          <p class="text-sm leading-snug text-muted">{face.d}.</p>
        {/if}
      {/if}
    </div>

    {#if mine}
      <div class="card flex items-center gap-3 !p-3">
        {#if art[mine.key]}<img src={art[mine.key]} alt="" class="size-12 shrink-0 rounded-xl bg-tint/10" />{/if}
        <div class="min-w-0">
          <p class="text-xs text-muted">Penyamaranmu (rahasia!)</p>
          <p class="font-bold">{mine.name} <span class="text-xs font-normal {mine.alive ? 'text-muted' : 'text-rose-300'}">{mine.alive ? `di ${zone(mine.r, mine.c) === null ? 'Alun-alun' : ZONES[zone(mine.r, mine.c)].n}` : 'tersingkir 💀'}</span></p>
        </div>
      </div>
    {/if}

    <!-- status pemain -->
    <div class="flex flex-wrap gap-1.5">
      {#each v.players as p (p.id)}
        {@const ch = v.chars.find((c) => c.owner === p.id && p.id !== me)}
        <span class="chip !px-2 !py-1 text-sm {p.id === v.cur ? 'bg-amber-300/25 ring-1 ring-amber-300' : ''} {p.alive ? '' : 'line-through opacity-50'}">
          {avatarOf(p.id)} {p.name}
          {#if ch}<span class="text-xs text-fg-2">= {ch.name}</span>{/if}
          {#if !p.alive}💀{:else}<span class="text-xs {p.culls ? 'text-amber-200' : 'text-faint'}" title="Sisa jatah singkirkan warga acak">🎯{p.culls}</span>{/if}
        </span>
      {/each}
    </div>

    <div class="card riwayat !p-3.5">
      <h3 class="mb-1.5 font-bold">Kabar pasar</h3>
      <ul class="flex h-32 flex-col gap-1.5 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : 'text-fg'}">{l}</li>{/each}
        {#if !v.log.length}<li class="text-faint">Pasar baru buka. Amati gerak-gerik semua orang…</li>{/if}
      </ul>
    </div>

    <Rules title="Cara main">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Kamu menyamar sebagai satu warga pasar. Jaga rahasiamu, dan tebak warga mana yang dimainkan orang lain dari cara mereka bergerak.</li>
        <li>Pindah selalu ke lokasi sebelahnya, langsung ke petak kosong mana saja, tidak pernah di lokasi yang sama. Kuliner bersebelahan dengan Wahana dan Lapak, Panggung dengan Wahana dan Lapak, Alun-alun dengan semuanya.</li>
        <li>Dadu 6 muka: 2 sisi 🗡️ Serang, 1 sisi Bebas, dan 3 sisi Warna. Kalau dapat Warna, distriknya diacak dari 4 warna.</li>
        <li>Dadu warna (mis. Lapak): pindahkan warga dari sebelah Lapak ke Lapak, atau dari Lapak ke sebelahnya. Bebas: pindahkan warga mana saja ke lokasi sebelahnya.</li>
        <li>Papan dan jumlah warga menyesuaikan jumlah pemain: 12×12 (2 pemain) sampai 20×20 (8 pemain), sekitar 5 warga per pemain.</li>
        <li>Sisi 🗡️ Serang: wajib menyingkirkan 1 warga di distrik yang sama dengan penyamaranmu. Kalau penyamaranmu sendirian di lokasinya, kamu bunuh diri dan kalah! Alun-alun berlaku sama seperti distrik.</li>
        <li>🎯 Singkirkan warga acak (jatah tiap pemain: 3x untuk 2-4 pemain, 2x untuk 5-6 pemain, 1x untuk 7-8 pemain): ganti aksi giliranmu dengan menyingkirkan 1 warga biasa secara acak. Tidak pernah mengenai penyamaran pemain.</li>
        <li>Tidak ada lewati: setiap giliran wajib pindah, menyerang, atau memakai jatah singkirkan warga acak. Strategi: pindahkan warga yang kamu curigai ke distrik kosong supaya dia bunuh diri saat dapat Serang.</li>
        <li>Garis kuning menunjukkan gerakan terakhir. Warga yang tersingkir meninggalkan jejak di petaknya selama 2 ronde.</li>
        <li>Pemain terakhir yang selamat menang.</li>
      </ul>
    </Rules>
  </aside>
</div>

<style>
  .trail-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: trail-draw linear forwards; }
  @keyframes trail-draw { to { stroke-dashoffset: 0; } }
  .trail-dot { opacity: 0; animation: trail-dot 0.25s ease-out forwards; }
  @keyframes trail-dot { to { opacity: 0.9; } }
  .pasar-mark { animation: mark-in 0.55s cubic-bezier(.2, 1.6, .4, 1) both; }
  @keyframes mark-in {
    0% { transform: scale(0) rotate(-40deg); opacity: 0; }
    60% { transform: scale(1.25) rotate(8deg); opacity: 1; }
    100% { transform: scale(1) rotate(0); }
  }
</style>
