<script module>
  // ilustrasi (glob: aman walau file belum ada)
  const HERO = Object.values(import.meta.glob('./assets/hero-mascot.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const EMPTY = Object.values(import.meta.glob('./assets/empty-party.svg', { eager: true, query: '?url', import: 'default' }))[0]
</script>

<script>
  import { tick, onDestroy } from 'svelte'
  import logo from './assets/logo.svg'
  import Profile from './lib/Profile.svelte'
  import Icon from './lib/Icon.svelte'
  import { modal } from './lib/modal.js'
  import { GAMES, CATS } from './lib/catalog.js'
  import { human } from './lib/human.js'
  import { net, toast, createParty, savePin, pinOf } from './lib/net.svelte.js'
  import PartySetup from './lib/PartySetup.svelte'
  import SoundToggles from './lib/SoundToggles.svelte'
  import ThemeToggle from './lib/ThemeToggle.svelte'
  import GameFilter from './lib/GameFilter.svelte'
  import { GameList } from './lib/gamelist.svelte.js'

  let { go } = $props()
  const TOTAL = Object.keys(GAMES).length
  const BOTS = Object.values(GAMES).filter((g) => g.bots).length
  const CAT = Object.fromEntries(CATS)

  // kode undangan: 6 kotak, satu karakter per kotak
  let digits = $state(['', '', '', '', '', ''])
  let boxes = []
  let code = $derived(digits.join(''))
  const clean = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '')
  function typeAt(i, e) {
    const t = clean(e.currentTarget.value)
    if (t.length > 1) return fill(i, t) // tempel / autofill beberapa karakter
    digits[i] = t
    e.currentTarget.value = t
    if (t && i < 5) boxes[i + 1]?.focus()
  }
  function fill(i, t) {
    for (const ch of t.slice(0, 6 - i)) digits[i++] = ch
    boxes[Math.min(i, 5)]?.focus()
  }
  function keyAt(i, e) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) { digits[i - 1] = ''; boxes[i - 1]?.focus(); e.preventDefault() }
    else if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1]?.focus()
    else if (e.key === 'ArrowRight' && i < 5) boxes[i + 1]?.focus()
  }
  let busy = $state(false)
  let shareSite = $state(false) // popup bagikan link + QR Kubiku Games (bukan party)

  // masuk party dengan transisi halus: tampilan lama ditahan sebentar sampai lobby tersambung
  function enterParty(c) {
    const nav = async () => {
      detail = null
      setup = null
      go(`/p/${c}`)
      await tick()
      for (let t = 0; t < 30 && !net.st; t++) await new Promise((ok) => setTimeout(ok, 50))
    }
    if (document.startViewTransition) document.startViewTransition(nav)
    else nav()
  }

  // satu tombol "Buat Party Baru" -> popup pengaturan (tipe, PIN, maks orang); dari detail game, game-nya ikut terpilih
  let setup = $state(null) // null | { game }
  async function create(cfg) {
    busy = true
    try { enterParty(await createParty({ ...cfg, game: setup?.game ?? undefined })) }
    catch (e) { toast(e.message, 'error') }
    busy = false
  }

  // detail game: screenshot, cara main, tombol mulai & main cepat
  let detail = $state(null)
  let g = $derived(detail && GAMES[detail])
  async function quick(id) {
    busy = true
    try {
      const r = await fetch('/api/quick', { method: 'POST', headers: { 'content-type': 'application/json', ...(await human()) }, body: JSON.stringify({ game: id }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Gagal mencari party')
      toast(j.created ? 'Belum ada party yang menunggu, party publik baru dibuat untukmu' : 'Party ditemukan, langsung gabung!')
      enterParty(j.code)
    } catch (e) { toast(e.message, 'error') }
    busy = false
  }

  // daftar party publik yang aktif: diperbarui tiap 4 detik selama beranda terlihat, dan langsung saat tab dibuka lagi
  let list = $state(null)
  const load = () => fetch('/api/parties', { cache: 'no-store' }).then((r) => r.json()).then((v) => (list = v)).catch(() => {})
  load()
  // paling banyak 10 party per halaman
  const PER = 10
  let page = $state(0)
  let pages = $derived(Math.ceil((list?.length ?? 0) / PER))
  let cur = $derived(Math.min(page, Math.max(0, pages - 1))) // daftar menyusut -> mundur ke halaman terakhir
  let strip = $state()
  const turn = (d) => { page = cur + d; strip?.scrollTo({ left: 0 }) }
  const timer = setInterval(() => document.visibilityState === 'visible' && load(), 4000)
  const onShow = () => document.visibilityState === 'visible' && load()
  document.addEventListener('visibilitychange', onShow)
  addEventListener('focus', onShow)
  onDestroy(() => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); removeEventListener('focus', onShow) })
  // daftar game: 3 terpopuler diberi tanda, plus cari / kategori / urutkan (sama dengan lobi)
  const gl = new GameList()

  let pinFor = $state(null) // party terkunci yang sedang diminta PIN-nya
  let pinIn = $state('')
  function joinListed(p) {
    if (p.locked && !pinOf(p.code)) { pinFor = p; pinIn = ''; return }
    enterParty(p.code)
  }
  function submitPin(e) {
    e.preventDefault()
    if (!/^\d{4,6}$/.test(pinIn)) return toast('PIN terdiri dari 4-6 angka', 'error')
    savePin(pinFor.code, pinIn)
    const c = pinFor.code
    pinFor = null
    enterParty(c)
  }

  // gabung lewat kode: nama boleh kosong di sini, halaman party yang menanyakannya (sama seperti saat membuat party)
  let joining = $state(false)
  async function join(e) {
    e.preventDefault()
    const c = code
    if (c.length !== 6) return toast('Kode party terdiri dari 6 karakter', 'error')
    joining = true
    const r = await fetch(`/api/party/${c}`).then((r) => r.json()).catch(() => ({}))
    joining = false
    if (!r.ok) return toast('Party tidak ditemukan. Cek lagi kodenya.', 'error')
    go(`/p/${c}`)
  }

  const STEPS = [
    ['Buat party', 'Pilih mau publik, privat, atau pakai PIN. Tidak perlu akun, cukup nama panggilan.', 'plus'],
    ['Bagikan kodenya', 'Kirim kode 6 huruf, link, atau QR ke teman. Mereka masuk dari perangkat masing-masing.', 'qr'],
    ['Pilih game, main bareng', 'Host memilih game dan menekan Mulai. Selesai satu game, tinggal ganti ke game lain.', 'gamepad'],
  ]
  const FAQ = [
    ['Apakah benar-benar gratis?', 'Ya. Semua game bisa dimainkan gratis dan tanpa membuat akun.'],
    ['Perlu install aplikasi?', 'Tidak. Kubiku Games berjalan langsung di browser HP, tablet, maupun laptop.'],
    ['Berapa orang yang bisa main?', 'Satu party bisa berisi sampai 15 orang. Tiap game punya batas pemain sendiri; kalau orangnya lebih banyak, sisanya menonton dan didahulukan di game berikutnya.'],
    ['Bisa main sendirian?', `Bisa. ${BOTS} dari ${TOTAL} game mendukung bot, tinggal nyalakan di lobi.`],
    ['Poker dan Blackjack pakai uang?', 'Tidak. Chip di semua game hanya angka permainan, tidak bisa dibeli maupun diuangkan.'],
    ['Bagaimana kalau koneksi terputus?', 'Kursimu ditahan sebentar. Buka lagi link party di browser yang sama untuk melanjutkan.'],
  ]
  const toTop = () => { scrollTo({ top: 0, behavior: 'smooth' }); setup = { game: null } }
</script>

<!-- bilah atas -->
<header class="sticky top-0 z-30 border-b-[1.5px] border-line bg-bg">
  <div class="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:h-16">
    <a href="/" class="flex items-center gap-2" onclick={(e) => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }) }}>
      <img src={logo} alt="" class="size-9" />
      <span class="whitespace-nowrap font-display text-lg font-bold tracking-tight sm:text-xl">Kubiku Games</span>
      <span class="rounded-md bg-gold px-1.5 py-0.5 font-display text-[10px] font-bold uppercase leading-none tracking-wider text-ink" title="Masih tahap uji coba">beta</span>
    </a>
    <nav class="ml-6 hidden items-center gap-1 text-sm font-semibold text-muted md:flex" aria-label="Bagian halaman">
      <a class="rounded-lg px-3 py-2 hover:bg-well hover:text-fg" href="#game">Game</a>
      <a class="rounded-lg px-3 py-2 hover:bg-well hover:text-fg" href="#cara-main">Cara main</a>
      <a class="rounded-lg px-3 py-2 hover:bg-well hover:text-fg" href="#tanya-jawab">Tanya jawab</a>
    </nav>
    <span class="flex-1"></span>
    <button class="btn-ghost !size-10 !rounded-xl !p-0 max-sm:hidden" onclick={() => (shareSite = true)} aria-label="Bagikan Kubiku Games" title="Bagikan Kubiku Games"><Icon name="share" /></button>
    <SoundToggles />
    <ThemeToggle />
  </div>
</header>

<main class="mx-auto flex max-w-6xl flex-col gap-14 px-4 pb-16 pt-6 sm:gap-20 sm:pt-10">
  <!-- hero: ajakan di kiri, buat/gabung party langsung di kanan -->
  <section class="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_22rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_25.5rem] lg:gap-12">
    <div class="flex flex-col gap-4 sm:gap-5">
      <p class="eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1"><span class="inline-flex items-center gap-1.5 text-ok"><span class="size-2 rounded-full bg-ok"></span>Gratis</span><span>Tanpa daftar</span><span>Tanpa install</span></p>
      <h1 class="font-display text-[2.1rem] font-bold leading-[1.08] tracking-tight sm:text-5xl md:text-[2.7rem] lg:text-[3.4rem]">
        Kumpul makin seru.<br />Bagi kode, <span class="relative whitespace-nowrap text-brand-text">langsung main<svg class="absolute -bottom-1.5 left-0 h-2.5 w-full text-gold" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7 C 40 1, 70 9, 100 5 S 165 1, 198 6" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" /></svg></span>.
      </h1>
      <p class="max-w-xl text-base text-fg-2 sm:text-lg">{TOTAL} game party untuk dimainkan bareng teman dan keluarga, langsung dari browser. HP, tablet, dan laptop bisa main di party yang sama.</p>
      <ul class="hidden flex-wrap gap-2 text-sm font-semibold sm:flex">
        <li class="flex items-center gap-2 rounded-xl border-[1.5px] border-line bg-surface px-3 py-2"><Icon name="grid" class="size-4 text-brand-text" />{TOTAL} game</li>
        <li class="flex items-center gap-2 rounded-xl border-[1.5px] border-line bg-surface px-3 py-2"><Icon name="users" class="size-4 text-brand-text" />1–15 pemain</li>
        <li class="flex items-center gap-2 rounded-xl border-[1.5px] border-line bg-surface px-3 py-2"><Icon name="bot" class="size-4 text-brand-text" />Bisa lawan bot</li>
      </ul>
      {#if HERO}<img src={HERO} alt="" class="-mb-4 mt-1 hidden w-full max-w-[17rem] md:block lg:max-w-md" />{/if}
    </div>

    <div class="card flex w-full max-w-md flex-col gap-4 justify-self-center !p-4 sm:!p-6 md:max-w-none" id="mulai">
      <Profile />
      <button class="btn-primary w-full text-lg" disabled={busy} onclick={() => (setup = { game: null })}><Icon name="plus" stroke={2.6} />Buat party baru</button>
      <div class="flex items-center gap-3 text-xs font-semibold text-faint"><span class="h-px flex-1 bg-line"></span>atau gabung pakai kode<span class="h-px flex-1 bg-line"></span></div>
      <form class="flex flex-col gap-3" onsubmit={join}>
        <div class="grid grid-cols-6 gap-1.5 sm:gap-2" role="group" aria-label="Kode party (6 karakter)">
          {#each digits as d, i}
            <input bind:this={boxes[i]} value={d} maxlength="6" autocomplete={i ? 'off' : 'one-time-code'} autocapitalize="characters" spellcheck="false"
              class="aspect-[5/6] w-full min-w-0 rounded-xl border-[1.5px] border-line bg-well text-center font-display text-2xl font-semibold uppercase outline-none transition placeholder:text-faint/50 focus:border-brand focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--brand)_25%,transparent)] sm:text-3xl"
              aria-label="Karakter {i + 1}"
              oninput={(e) => typeAt(i, e)} onkeydown={(e) => keyAt(i, e)} onfocus={(e) => e.currentTarget.select()}
              onpaste={(e) => { e.preventDefault(); fill(i, clean(e.clipboardData?.getData('text') ?? '')) }} />
          {/each}
        </div>
        <button class="btn-ghost w-full text-lg" type="submit" disabled={code.length !== 6 || joining}><Icon name="login" />{joining ? 'Mencari party…' : 'Gabung'}</button>
      </form>
    </div>
  </section>

  <!-- party publik yang sedang terbuka -->
  <section class="-mt-4 flex flex-col gap-3 sm:-mt-8" aria-label="Party terbuka">
    {#if list?.length}
      <div class="flex items-center gap-2.5">
        <span class="relative flex size-2.5"><span class="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60"></span><span class="relative inline-flex size-2.5 rounded-full bg-ok"></span></span>
        <h2 class="whitespace-nowrap text-xl font-bold">Party terbuka</h2>
        <span class="min-w-0 truncate text-sm text-muted">{list.length} party <span class="max-sm:hidden">bisa langsung kamu masuki</span></span>
        {#if pages > 1}
          <nav class="ml-auto flex shrink-0 items-center gap-1.5" aria-label="Halaman party terbuka">
            <button class="btn-ghost !size-9 !rounded-xl !p-0" disabled={cur === 0} onclick={() => turn(-1)} aria-label="Halaman sebelumnya"><Icon name="right" class="size-4 rotate-180" /></button>
            <span class="min-w-9 text-center text-sm font-semibold tabular-nums text-fg-2" aria-live="polite" aria-label="Halaman {cur + 1} dari {pages}">{cur + 1}/{pages}</span>
            <button class="btn-ghost !size-9 !rounded-xl !p-0" disabled={cur >= pages - 1} onclick={() => turn(1)} aria-label="Halaman berikutnya"><Icon name="right" class="size-4" /></button>
          </nav>
        {/if}
      </div>
      <!-- pt-1: ruang untuk kartu yang terangkat saat hover (wadah gulir memotong apa pun yang keluar dari atasnya) -->
      <div bind:this={strip} class="-mx-4 -mt-1 flex snap-x gap-3 overflow-x-auto px-4 pb-1.5 pt-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {#each list.slice(cur * PER, cur * PER + PER) as p (p.code)}
          {@const pg = GAMES[p.game]}
          <button class="card flex w-72 shrink-0 snap-start items-center gap-3 !p-3 text-left transition hover:-translate-y-0.5 hover:border-brand sm:w-auto" onclick={() => joinListed(p)}
            aria-label="Gabung party {p.host}: {pg?.name}{p.locked ? ', butuh PIN' : ''}">
            <span class="grid size-12 shrink-0 place-items-center rounded-xl bg-well"><img src={pg?.icon} alt="" class="size-10" /></span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate font-display font-semibold">{pg?.name ?? p.game}</span>
              <span class="truncate text-sm text-muted">{p.avatar} {p.host}</span>
            </span>
            <span class="flex shrink-0 flex-col items-end gap-1">
              <span class="rounded-full px-2 py-0.5 text-[11px] font-bold {p.playing ? 'bg-amber-400/25 text-amber-200' : 'bg-ok-soft text-ok'}">{p.playing ? 'Sedang main' : 'Di lobi'}</span>
              <span class="flex items-center gap-1 text-sm font-semibold text-fg-2">{#if p.locked}<Icon name="lock" class="size-3.5" />{/if}<Icon name="users" class="size-3.5" />{p.n}/{p.cap}</span>
            </span>
          </button>
        {/each}
      </div>
    {:else if list}
      <div class="flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line px-4 py-3 text-sm text-muted">
        {#if EMPTY}<img src={EMPTY} alt="" class="h-12 w-auto shrink-0" />{:else}<span class="grid size-9 shrink-0 place-items-center rounded-full bg-well"><Icon name="users" class="size-4" /></span>{/if}
        <p><b class="text-fg-2">Belum ada party publik yang terbuka.</b> Buat party sendiri, atau pilih game di bawah lalu tekan <b class="text-fg-2">Main cepat</b> supaya dicarikan lawan.</p>
      </div>
    {/if}
  </section>

  <!-- katalog game -->
  <section id="game" class="scroll-mt-20 flex flex-col gap-5">
    <div class="flex flex-wrap items-end justify-between gap-2">
      <div><p class="eyebrow">Pilihan game</p><h2 class="text-2xl font-bold sm:text-3xl">{TOTAL} game siap dimainkan</h2></div>
      {#if gl.filtered}<p class="text-sm text-muted">{gl.shown.length} game cocok</p>{/if}
    </div>
    <GameFilter f={gl} />
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {#each gl.shown as [id, x] (id)}
        {@const top = gl.popular.includes(id)}
        <button class="card group flex flex-col gap-2 !p-2.5 text-left transition hover:-translate-y-1 hover:border-brand sm:!p-3"
          onclick={() => (detail = id)} aria-label="Lihat {x.name}{top ? ', populer' : ''}">
          <span class="relative grid aspect-[16/10] w-full place-items-center rounded-xl bg-well">
            <img src={x.icon} alt="" class="size-[4.5rem] transition group-hover:scale-110 sm:size-24" loading="lazy" />
            {#if top}<span class="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 font-display text-[11px] font-semibold text-ink"><Icon name="flame" class="size-3" stroke={2.6} /><span class="max-sm:sr-only">Populer</span></span>{/if}
          </span>
          <span class="flex flex-1 flex-col gap-1 px-1 pb-0.5">
            <span class="font-display text-base font-semibold leading-tight sm:text-lg">{x.name}</span>
            <span class="line-clamp-2 flex-1 text-[13px] leading-snug text-muted sm:text-sm">{x.tag}</span>
            <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-fg-2">
              <span class="flex items-center gap-1"><Icon name="users" class="size-3.5 text-faint" />{x.min === x.max ? x.min : `${x.min}–${x.max}`}</span>
              {#if x.bots}<span class="flex items-center gap-1"><Icon name="bot" class="size-3.5 text-faint" />Bot</span>{/if}
              <span class="ml-auto hidden text-faint sm:inline">{CAT[x.cat]}</span>
            </span>
          </span>
        </button>
      {/each}
    </div>
  </section>

  <!-- cara main -->
  <section id="cara-main" class="scroll-mt-20 flex flex-col gap-5">
    <div><p class="eyebrow">Cara main</p><h2 class="text-2xl font-bold sm:text-3xl">Tiga langkah, kurang dari semenit</h2></div>
    <ol class="grid gap-3 md:grid-cols-3">
      {#each STEPS as [title, text, icon], i}
        <li class="card relative flex gap-4 md:flex-col md:gap-3">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft font-display text-xl font-bold text-brand-text">{i + 1}</span>
          <div class="flex flex-col gap-1">
            <h3 class="flex items-center gap-2 text-lg font-semibold">{title}</h3>
            <p class="text-sm text-muted">{text}</p>
          </div>
          <Icon name={icon} class="absolute right-4 top-4 hidden size-6 text-faint/60 md:block" />
        </li>
      {/each}
    </ol>
  </section>

  <!-- tanya jawab -->
  <section id="tanya-jawab" class="scroll-mt-20 grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-10">
    <div><p class="eyebrow">Tanya jawab</p><h2 class="text-2xl font-bold sm:text-3xl">Yang sering ditanyakan</h2></div>
    <div class="flex flex-col gap-2">
      {#each FAQ as [q, a]}
        <details class="group card !p-0">
          <summary class="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 font-display text-base font-semibold sm:text-lg [&::-webkit-details-marker]:hidden">{q}<Icon name="down" class="ml-auto size-5 text-faint transition group-open:rotate-180" /></summary>
          <p class="px-4 pb-4 text-sm text-fg-2 sm:text-base">{a}</p>
        </details>
      {/each}
    </div>
  </section>

  <!-- ajakan penutup -->
  <section class="flex flex-col items-center gap-4 rounded-[1.5rem] bg-brand px-5 py-9 text-center text-white sm:py-12" data-theme="dark">
    <h2 class="max-w-xl text-2xl font-bold sm:text-4xl">Ajak teman, pilih game, mulai.</h2>
    <p class="max-w-md text-white">Party pertama siap dalam hitungan detik.</p>
    <div class="flex flex-wrap justify-center gap-2.5">
      <button class="btn bg-white text-lg text-ink" onclick={toTop}><Icon name="plus" stroke={2.6} />Buat party baru</button>
      <button class="btn bg-black/25 text-lg text-white" onclick={() => (shareSite = true)}><Icon name="share" />Bagikan ke teman</button>
    </div>
  </section>
</main>

<footer class="border-t-[1.5px] border-line">
  <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
    <span class="flex items-center gap-2 font-display font-semibold text-fg-2"><img src={logo} alt="" class="size-7" />Kubiku Games</span>
    <span>Game party gratis di browser, untuk HP, tablet, dan laptop.</span>
    <span class="flex-1"></span>
    <span class="flex gap-6">
      <a class="py-2 font-semibold hover:text-fg" href="#game">Game</a>
      <a class="py-2 font-semibold hover:text-fg" href="#cara-main">Cara main</a>
      <button class="py-2 font-semibold hover:text-fg" onclick={() => (shareSite = true)}>Bagikan</button>
    </span>
  </div>
</footer>

{#if g}
  <div class="modal !z-40" role="presentation" onclick={(e) => e.target === e.currentTarget && (detail = null)}>
    <div class="modal-panel flex max-w-3xl flex-col gap-4" use:modal={() => (detail = null)} role="dialog" aria-modal="true" aria-label={g.name}>
      <div class="flex items-center gap-3 sm:gap-4">
        <span class="grid size-16 shrink-0 place-items-center rounded-2xl bg-well sm:size-20"><img src={g.icon} alt="" class="size-14 sm:size-[4.5rem]" /></span>
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <p class="eyebrow">{CAT[g.cat]}</p>
          <h2 class="text-2xl font-bold leading-tight sm:text-3xl">{g.name}</h2>
        </div>
        <button class="btn-ghost !size-10 shrink-0 self-start !rounded-xl !p-0" onclick={() => (detail = null)} aria-label="Tutup"><Icon name="x" /></button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <span class="chip"><Icon name="users" class="size-4" />{g.min === g.max ? g.min : `${g.min}–${g.max}`} pemain</span>
        {#if g.bots}<span class="chip"><Icon name="bot" class="size-4" />Bisa lawan bot</span>{/if}
      </div>

      <!-- screenshot asli dari game: layar laptop & HP, digeser ke samping -->
      <div class="-mx-2 flex shrink-0 snap-x snap-mandatory gap-3 overflow-x-auto px-2 pb-2">
        {#each [['d', 'Tampilan laptop'], ['m', 'Tampilan HP']] as [k, alt]}
          <img src="/shots/{detail}-{k}.webp" alt="{g.name}: {alt.toLowerCase()}" loading="lazy" onerror={(e) => (e.currentTarget.style.display = 'none')}
            class="h-56 w-auto shrink-0 snap-center rounded-xl border-[3px] border-ink bg-ink sm:h-80 {k === 'd' ? 'aspect-[16/10]' : 'aspect-[390/844]'}" />
        {/each}
      </div>

      <p class="text-fg-2">{g.desc}</p>
      {#if g.how}
        <div>
          <h3 class="mb-2 text-lg font-semibold">Cara main</h3>
          <ol class="flex flex-col gap-2.5">
            {#each g.how as h, i}
              <li class="flex gap-3 text-sm text-fg-2"><span class="grid size-6 shrink-0 place-items-center rounded-lg bg-brand-soft font-display text-xs font-bold text-brand-text">{i + 1}</span><span class="pt-0.5">{h}</span></li>
            {/each}
          </ol>
        </div>
      {/if}

      <div class="sticky -bottom-5 -mx-5 -mb-5 flex flex-col gap-2 border-t-[1.5px] border-line bg-surface p-4 sm:flex-row-reverse">
        <button class="btn-primary flex-1 text-lg" disabled={busy} onclick={() => (setup = { game: detail })}><Icon name="play" class="size-4" />Buat party game ini</button>
        <button class="btn-ghost flex-1 text-lg" disabled={busy} onclick={() => quick(detail)} title="Gabung party publik yang sedang menunggu pemain, atau dibuatkan kalau belum ada"><Icon name="zap" />Main cepat</button>
      </div>
    </div>
  </div>
{/if}

{#if shareSite}
  {#await import('./lib/Share.svelte') then { default: Share }}<Share onclose={() => (shareSite = false)} />{/await}
{/if}

{#if setup}
  <PartySetup game={setup.game} {busy} onclose={() => (setup = null)} onsubmit={create} />
{/if}

{#if pinFor}
  <div class="modal" role="presentation" onclick={(e) => e.target === e.currentTarget && (pinFor = null)}>
    <form class="modal-panel flex max-w-sm flex-col items-center gap-3 text-center" use:modal={() => (pinFor = null)} role="dialog" aria-modal="true" aria-label="Masukkan PIN" onsubmit={submitPin}>
      <span class="grid size-12 place-items-center rounded-full bg-well text-brand-text"><Icon name="lock" class="size-6" /></span>
      <h2 class="text-xl font-bold">Party {pinFor.host} butuh PIN</h2>
      <p class="text-sm text-muted">Minta PIN ke host atau pemain di party itu.</p>
      <input class="input w-full text-center font-display text-3xl tracking-[.5em]" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"
        bind:value={pinIn} oninput={() => (pinIn = pinIn.replace(/\D/g, ''))} aria-label="PIN party" />
      <div class="flex w-full gap-2">
        <button type="button" class="btn-ghost flex-1" onclick={() => (pinFor = null)}>Batal</button>
        <button class="btn-primary flex-1">Masuk</button>
      </div>
    </form>
  </div>
{/if}
