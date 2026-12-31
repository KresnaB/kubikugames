<script>
  import { GAMES, settingsOf } from './lib/catalog.js'
  import { net, send, nameOf, toast } from './lib/net.svelte.js'
  import Album from './lib/Album.svelte'
  import TeamTag, { TEAMS } from './lib/TeamTag.svelte'
  import Requests from './lib/Requests.svelte'
  import Icon from './lib/Icon.svelte'
  import { modal } from './lib/modal.js'

  let st = $derived(net.st)
  let isHost = $derived(st.me === st.host)
  let g = $derived(GAMES[st.game])
  let s = $derived(settingsOf(st.game, st.settings))
  let online = $derived(st.players.filter((p) => p.on).length)
  // bot mengisi kursi kosong sampai `total` pemain
  let bots = $derived(st.bots ?? { on: false, total: 4, level: 2 })
  let botOn = $derived(g.bots && bots.on)
  let botTotal = $derived(Math.min(g.max, Math.max(g.min, bots.total)))
  // susunan dari server: kalau orang lebih banyak dari kursi game, sisanya menonton
  let play = $derived(st.lineup?.play ?? [])
  let watchers = $derived((st.lineup?.watch ?? []).map((id) => st.players.find((p) => p.id === id)).filter(Boolean))
  let botCount = $derived(botOn ? Math.max(0, Math.min(botTotal, g.max) - play.length) : 0)
  let enough = $derived(play.length >= 1 && play.length + botCount >= g.min)
  // ruang tunggu: yang terpilih main (selain host) harus menekan Siap sebelum host bisa mulai
  let readySet = $derived(new Set(st.ready ?? []))
  let waiting = $derived(st.players.filter((p) => play.includes(p.id) && p.id !== st.host && !readySet.has(p.id)))
  let meReady = $derived(readySet.has(st.me))
  const setBots = (o) => send({ t: 'bots', ...o })
  // mode tim: pemain memilih tim sendiri, host bisa memindahkan siapa saja; yang belum memilih (dan bot) diacak saat mulai
  let picks = $derived(st.team_pick ?? {})
  let humans = $derived(st.players.filter((p) => play.includes(p.id)))
  const setTeam = (team, id) => send({ t: 'team', team, ...(id ? { id } : {}) })
  const LEVELS = [[1, 'Mudah'], [2, 'Sedang'], [3, 'Sulit']]

  let history = $state([])
  let album = $state(null)
  $effect(() => {
    st.last_game
    fetch(`/api/party/${st.code}/history`).then((r) => r.json()).then((h) => (history = h)).catch(() => {})
  })

  const set = (k, v, raw = false) => send({ t: 'settings', s: { ...st.settings, ...s, [k]: raw ? v : +v } })
  // waktu (detik) bergeser per 5 dan mengunci ke kelipatan 5; jumlah (ronde, nyawa, dll.) per 1
  const stepOf = (x) => x.step ?? (x.unit === 'dtk' ? 5 : 1)
  const clamp = (x, v) => Math.min(x.max, Math.max(x.min, Math.round(v)))
  const snap = (x, v) => clamp(x, Math.round(v / stepOf(x)) * stepOf(x))
  // tombol − / +: geser satu langkah dari nilai sekarang
  const bump = (x, d) => { const v = clamp(x, (draft[x.k] ?? clamp(x, s[x.k])) + d * stepOf(x)); draft[x.k] = v; set(x.k, v) }
  // ketik manual: boleh angka berapa saja (tidak harus kelipatan 5), tapi tetap dalam batas min-maks
  function typed(x, el) {
    const n = Math.round(Number(el.value))
    if (el.value === '' || !Number.isFinite(n)) { el.value = draft[x.k] ?? clamp(x, s[x.k]); return }
    const v = clamp(x, n)
    if (v !== n) toast(`${x.label}: minimal ${x.min}, maksimal ${x.max}${x.unit ? ' ' + x.unit : ''}`, 'error')
    el.value = v
    draft[x.k] = v
    set(x.k, v)
  }
  // nilai sementara selama slider digeser, supaya angka ikut berubah sebelum dilepas
  let draft = $state({})
  $effect(() => { st.settings; st.game; draft = {} })
  const when = (t) => new Date(t * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
</script>

<div class="flex flex-col gap-4">
  <!-- game terpilih: ringkas, tombol mulai tidak tertimbun katalog -->
  <section class="card flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
    <div class="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <span class="grid size-16 shrink-0 place-items-center rounded-2xl bg-well sm:size-20"><img src={g.icon} alt="" class="size-14 sm:size-[4.5rem]" /></span>
      <div class="flex min-w-0 flex-col gap-1">
        <p class="eyebrow">{isHost ? 'Game yang dimainkan' : 'Game pilihan host'}</p>
        <h2 class="text-2xl font-bold leading-tight sm:text-3xl">{g.name}</h2>
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold text-fg-2">
          <span class="flex items-center gap-1"><Icon name="users" class="size-4 text-faint" />{g.min === g.max ? g.min : `${g.min}–${g.max}`} pemain</span>
          {#if g.bots}<span class="flex items-center gap-1"><Icon name="bot" class="size-4 text-faint" />Bisa lawan bot</span>{/if}
        </div>
      </div>
    </div>
    <!-- popup daftar game ada di Party.svelte: host memilih, anggota me-request ke host -->
    <button class="btn-ghost shrink-0 !py-2.5" onclick={() => (net.picker = true)}><Icon name={isHost ? 'swap' : 'grid'} class="size-[1.1rem]" />{isHost ? 'Ganti game' : 'Request game'}</button>
  </section>

  <Requests />

  <section class="card flex flex-col gap-5">
    <p class="text-fg-2">{g.desc}</p>
    {#if !isHost}
      <!-- anggota tidak bisa mengubah: cukup ringkasan nilai -->
      <div class="flex flex-wrap gap-2">
        {#each g.settings as x}
          <span class="flex items-center gap-1.5 rounded-xl border-[1.5px] border-line bg-well px-3 py-1.5 text-sm">
            <span class="text-muted">{x.label}</span>
            <b class="font-semibold tabular-nums">{x.options ? (x.options.find(([v]) => String(v) === String(s[x.k]))?.[1] ?? s[x.k]) : `${clamp(x, s[x.k])}${x.unit ? ' ' + x.unit : ''}`}</b>
          </span>
        {/each}
        {#if g.bots}
          <span class="flex items-center gap-1.5 rounded-xl border-[1.5px] border-line bg-well px-3 py-1.5 text-sm">
            <Icon name="bot" class="size-4 text-muted" />{#if bots.on}<b class="font-semibold">{botCount} bot</b><span class="text-muted">· {LEVELS.find(([lv]) => lv === bots.level)?.[1]}</span>{:else}<span class="text-muted">Tanpa bot</span>{/if}
          </span>
        {/if}
      </div>
    {:else}
    <div>
      <h3 class="mb-3 flex items-center gap-2 text-lg font-semibold"><Icon name="sliders" class="size-[1.1rem] text-muted" />Pengaturan game</h3>
      <div class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {#each g.settings as x}
          <div class="flex flex-col gap-1.5">
            {#if x.options}
              <label class="text-sm font-semibold text-fg-2" for="set-{x.k}">{x.label}</label>
              <select id="set-{x.k}" class="input !py-2.5 !text-base" value={s[x.k]} onchange={(e) => set(x.k, e.currentTarget.value, true)}>
                {#each x.options as [v, label]}<option value={v}>{label}</option>{/each}
              </select>
            {:else}
              {@const val = draft[x.k] ?? clamp(x, s[x.k])}
              <span class="flex items-center justify-between gap-2">
                <span class="text-sm font-semibold text-fg-2">{x.label}</span>
                <span class="flex shrink-0 items-center gap-1">
                  <button class="btn-ghost !size-9 !rounded-lg !p-0" disabled={val <= x.min} onclick={() => bump(x, -1)} aria-label="Kurangi {x.label}"><Icon name="minus" class="size-4" /></button>
                  <input type="number" inputmode="numeric" min={x.min} max={x.max} step="1" value={val}
                    class="no-spin w-14 rounded-lg border-[1.5px] border-line bg-well px-1 py-1 text-center font-display font-semibold tabular-nums outline-none focus:border-brand"
                    aria-label="{x.label} (minimal {x.min}, maksimal {x.max})" title="Minimal {x.min}, maksimal {x.max}"
                    onchange={(e) => typed(x, e.currentTarget)}
                    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                  <button class="btn-ghost !size-9 !rounded-lg !p-0" disabled={val >= x.max} onclick={() => bump(x, 1)} aria-label="Tambah {x.label}"><Icon name="plus" class="size-4" /></button>
                  {#if x.unit}<span class="w-7 text-xs text-muted">{x.unit}</span>{/if}
                </span>
              </span>
              <input type="range" class="accent-brand" min={x.min} max={x.max} step={stepOf(x)} value={val} aria-label={x.label}
                oninput={(e) => (draft[x.k] = +e.currentTarget.value)} onchange={(e) => set(x.k, snap(x, +e.currentTarget.value))} />
            {/if}
          </div>
        {/each}
      </div>
    </div>
    {#if g.bots}
      <div class="flex flex-col gap-3 rounded-2xl border-[1.5px] border-line bg-well p-3.5">
        <label class="flex cursor-pointer items-center justify-between gap-3">
          <span class="flex items-center gap-3"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-brand-text"><Icon name="bot" /></span>
            <span><b class="font-display font-semibold">Isi kekurangan pemain dengan bot</b><br /><span class="text-sm text-muted">Main sendiri atau bareng sedikit teman.</span></span></span>
          <input type="checkbox" role="switch" class="peer sr-only" checked={bots.on} onchange={(e) => setBots({ on: e.currentTarget.checked })} />
          <span class="relative h-7 w-12 shrink-0 rounded-full bg-tint/20 transition after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition
            peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand"></span>
        </label>
        {#if bots.on}
          <div class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <span class="flex items-center justify-between text-sm"><span class="font-semibold text-fg-2">Total pemain (manusia + bot)</span><b class="font-display text-base tabular-nums">{botTotal}</b></span>
              <input type="range" class="accent-brand" min={g.min} max={g.max} step="1" value={botTotal} aria-label="Total pemain dengan bot"
                onchange={(e) => setBots({ total: +e.currentTarget.value })} />
            </div>
            <div class="flex flex-col gap-1.5">
              <span class="text-sm font-semibold text-fg-2">Tingkat kesulitan bot</span>
              <div class="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Tingkat kesulitan bot">
                {#each LEVELS as [lv, label]}
                  <button role="radio" aria-checked={bots.level === lv} onclick={() => setBots({ level: lv })}
                    class="rounded-xl border-[1.5px] px-2 py-1.5 text-sm font-semibold transition {bots.level === lv ? 'border-brand bg-brand text-white' : 'border-line bg-surface hover:bg-tint/5'}">{label}</button>
                {/each}
              </div>
            </div>
          </div>
          <p class="text-sm text-muted">{botCount ? `${botCount} bot akan ikut bermain.` : 'Pemain sudah cukup, tidak ada bot yang ditambahkan.'}</p>
        {/if}
      </div>
    {/if}
    {/if}
    {#if +s.teams >= 2}
      {@const k = +s.teams}
      {@const n = play.length + botCount}
      {@const ok = n % k === 0 && n >= 2 * k}
      {@const cap = ok ? n / k : Infinity}
      {@const loose = humans.filter((p) => !(picks[p.id] < k))}
      <div class="flex flex-col gap-3 rounded-2xl border-[1.5px] p-3.5 {ok ? 'border-amber-400/50 bg-amber-400/10' : 'border-rose-400/50 bg-rose-500/10'}">
        <div class="flex flex-wrap items-center gap-2">
          <b class="flex flex-1 items-center gap-2 font-display font-semibold"><Icon name="swords" class="size-[1.1rem]" />{ok ? `Format ${Array(k).fill(n / k).join(' vs ')}` : `Mode ${k} tim`} · pilih timmu</b>
          {#if isHost && humans.some((p) => picks[p.id] != null)}<button class="chip hover:bg-tint/20" onclick={() => send({ t: 'team_reset' })}><Icon name="shuffle" class="size-4" />Acak semua</button>{/if}
        </div>
        {#if !ok}<p class="flex items-start gap-1.5 text-sm text-rose-200"><Icon name="warn" class="mt-0.5 size-4" />Mode {k} tim butuh jumlah pemain kelipatan {k} (minimal {2 * k}). Sekarang {n} pemain{g.bots ? ', atur jumlah bot' : ''}.</p>{/if}
        <div class="grid gap-2" style="grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))">
          {#each { length: k } as _, t}
            {@const mem = humans.filter((p) => picks[p.id] === t)}
            <div class="flex flex-col gap-1.5 rounded-xl border-[1.5px] border-line bg-surface p-2">
              <div class="flex items-center gap-1.5 text-sm"><TeamTag {t} full /><span class="ml-auto text-xs tabular-nums text-muted">{mem.length}{cap < Infinity ? '/' + cap : ''}</span></div>
              {#each mem as p (p.id)}{@render member(p, k)}{/each}
              {#if play.includes(st.me) && picks[st.me] !== t}
                <button class="rounded-lg border-[1.5px] border-dashed border-tint/25 py-2 text-sm font-semibold transition hover:bg-tint/10 disabled:opacity-40" disabled={mem.length >= cap} onclick={() => setTeam(t)}>{mem.length >= cap ? 'Penuh' : '+ Gabung'}</button>
              {/if}
            </div>
          {/each}
        </div>
        {#if loose.length || botCount}
          <div class="flex flex-wrap items-center gap-1.5 text-sm text-fg-2">
            <span class="flex items-center gap-1"><Icon name="dice" class="size-4" />Diacak saat mulai:</span>
            {#each loose as p (p.id)}{@render member(p, k)}{/each}
            {#if botCount}<span class="chip !text-xs"><Icon name="bot" class="size-3.5" />{botCount} bot</span>{/if}
          </div>
        {/if}
        <p class="text-xs text-muted">Kawan setim duduk berselang saat main. {#if picks[st.me] != null}<button class="py-1.5 underline hover:text-fg" onclick={() => setTeam(null)}>Keluar dari tim (diacak)</button>{/if}</p>
      </div>
    {/if}
    {#if watchers.length}
      <div class="flex gap-2.5 rounded-2xl border-[1.5px] border-sky-400/40 bg-sky-400/10 p-3.5 text-sm text-sky-100">
        <Icon name="eye" class="mt-0.5 size-[1.1rem]" />
        <div><p><b>{g.name} maksimal {g.max} pemain.</b> Yang menonton: {watchers.map((p) => p.name).join(', ')}.</p>
        <p class="opacity-80">Yang sudah siap duluan ikut main, yang belum siap menonton. Penonton didahulukan di game berikutnya.{isHost ? ' Ketuk label Main/Nonton di daftar pemain untuk mengatur sendiri.' : ''}</p></div>
      </div>
    {/if}
    {#if !isHost}
      <!-- tombol Siap ada di samping daftar pemain (di HP menempel di bawah layar) -->
      <p class="rounded-2xl bg-well px-4 py-3 text-center text-sm text-fg-2">{meReady ? `Kamu sudah siap. Menunggu ${nameOf(st.host)} memulai game…` : 'Tekan tombol Siap kalau kamu sudah siap bermain.'}
        {#if waiting.length}<span class="block text-xs text-muted">Belum siap: {waiting.map((p) => p.name).join(', ')}</span>{/if}</p>
    {/if}
  </section>

  {#if history.length}
    <section class="card">
      <h2 class="mb-3 flex items-center gap-2 text-lg font-semibold"><Icon name="history" class="size-[1.1rem] text-muted" />Riwayat party</h2>
      <ul class="flex flex-col gap-2">
        {#each history as h}
          <li class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-well px-3 py-2">
            <span class="text-sm tabular-nums text-muted">{when(h.ended_at)}</span>
            <b class="font-display font-semibold">{GAMES[h.game]?.name}</b>
            <span class="min-w-0 flex-1 truncate text-sm text-fg-2">
              {[...h.scores].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, p]) => `${n} ${p}`).join(' · ')}
            </span>
            {#if h.album}<button class="chip hover:bg-tint/15" onclick={() => (album = h.id)}><Icon name="book" class="size-4" />Album</button>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if isHost}
    <!-- tombol mulai: menempel di bawah layar pada HP/tablet supaya selalu terjangkau -->
    <div class="sticky bottom-[max(.75rem,env(safe-area-inset-bottom))] z-20 -mt-1">
      <div class="flex flex-col gap-2 rounded-[1.25rem] border-[1.5px] border-line bg-surface p-3 shadow-[0_3px_0_var(--lip),0_12px_30px_rgb(0_0_0/.16)]">
        <button class="btn-primary w-full text-xl" disabled={!enough || waiting.length > 0} onclick={() => send({ t: 'start' })}><Icon name="play" class="size-[1.1rem]" />Mulai Game</button>
        {#if enough && waiting.length}
          <p class="text-center text-sm font-semibold text-amber-300">Menunggu {waiting.length} pemain menekan Siap: {waiting.map((p) => p.name).join(', ')}</p>
        {:else if enough && online > 1}
          <p class="text-center text-sm font-semibold text-emerald-300">Semua pemain sudah siap!</p>
        {/if}
        {#if !enough}
          <p class="text-center text-sm font-semibold text-amber-300">Butuh minimal {g.min} pemain (sekarang {play.length}).
            <button class="py-1 underline" onclick={() => (net.share = true)}>Undang teman</button>{#if g.bots && !bots.on}{' '}atau <button class="py-1 underline" onclick={() => setBots({ on: true })}>main dengan bot</button>{/if}</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#snippet member(p, k)}
  <span class="flex min-w-0 items-center gap-1 rounded-lg bg-well px-2 py-1 text-sm {p.id === st.me ? 'ring-[1.5px] ring-brand' : ''}">
    <span class="shrink-0">{p.avatar}</span><span class="min-w-0 flex-1 truncate">{p.name}</span>
    {#if isHost}
      <select class="h-8 shrink-0 rounded bg-surface text-base" aria-label="Tim {p.name}" value={picks[p.id] < k ? String(picks[p.id]) : ''}
        onchange={(e) => setTeam(e.currentTarget.value === '' ? null : +e.currentTarget.value, p.id)}>
        <option value="">🎲</option>
        {#each { length: k } as _, t}<option value={String(t)}>{TEAMS[t].icon}</option>{/each}
      </select>
    {/if}
  </span>
{/snippet}

{#if album}
  <div class="fixed inset-0 z-40 overflow-y-auto bg-bg p-4" use:modal={() => (album = null)} role="dialog" aria-modal="true" aria-label="Album">
    <div class="mx-auto max-w-3xl">
      <div class="sticky top-0 z-10 mb-4 flex justify-end"><button class="btn-ghost" onclick={() => (album = null)}><Icon name="x" class="size-4" />Tutup</button></div>
      <Album id={album} code={st.code} />
    </div>
  </div>
{/if}
