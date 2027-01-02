<script>
  import { onDestroy, tick } from 'svelte'
  import logo from './assets/logo.svg'
  import Profile from './lib/Profile.svelte'
  import Lobby from './Lobby.svelte'
  import Chat from './lib/Chat.svelte'
  import Requests from './lib/Requests.svelte'
  import GamePicker from './lib/GamePicker.svelte'
  import Dor from './games/Dor.svelte'
  import Guess from './games/Guess.svelte'
  import Chain from './games/Chain.svelte'
  import Impostor from './games/Impostor.svelte'
  import Bluff from './games/Bluff.svelte'
  import Werewolf from './games/Werewolf.svelte'
  import Tod from './games/Tod.svelte'
  import Pasar from './games/Pasar.svelte'
  import Ludo from './games/Ludo.svelte'
  import Habis from './games/Habis.svelte'
  import Jarah from './games/Jarah.svelte'
  import Tangga from './games/Tangga.svelte'
  import Goat from './games/Goat.svelte'
  import Monster from './games/Monster.svelte'
  import Ular from './games/Ular.svelte'
  import Golf from './games/Golf.svelte'
  import Bohong from './games/Bohong.svelte'
  import Cangkul from './games/Cangkul.svelte'
  import Poker from './games/Poker.svelte'
  import Blackjack from './games/Blackjack.svelte'
  import Sudoku from './games/Sudoku.svelte'
  import Kart from './games/Kart.svelte'
  import Gundu from './games/Gundu.svelte'
  import Mahyong from './games/Mahyong.svelte'
  import Biliar from './games/Biliar.svelte'
  import Hoki from './games/Hoki.svelte'
  import Bowling from './games/Bowling.svelte'
  import Dapur from './games/Dapur.svelte'
  import Seruduk from './games/Seruduk.svelte'
  import Mancing from './games/Mancing.svelte'
  import Tarkam from './games/Tarkam.svelte'
  import { GAMES } from './lib/catalog.js'
  import { net, me, connect, disconnect, send, toast, copyText, pinOf, savePin } from './lib/net.svelte.js'
  import PartySetup from './lib/PartySetup.svelte'
  import { ask } from './lib/dialog.svelte.js'
  import { sfx, setMusicTrack } from './lib/sound.svelte.js'
  import { kartMusic } from './games/kartSound.js'
  import { TEMA } from './games/gunduTema.js'
  import { mahyongMusic } from './games/mahyongSound.js'
  import { hokiMusic } from './games/hokiSound.js'
  import { biliarMusic } from './games/biliarSound.js'
  import { bowlingMusic } from './games/bowlingSound.js'
  import { dapurMusic } from './games/dapurSound.js'
  import { serudukMusic } from './games/serudukSound.js'
  import { mancingMusic } from './games/mancingSound.js'
  import { tarkamMusic } from './games/tarkamSound.js'
  import SoundToggles from './lib/SoundToggles.svelte'
  import ThemeToggle from './lib/ThemeToggle.svelte'
  import Icon from './lib/Icon.svelte'
  import { modal } from './lib/modal.js'
  import { belumSiap } from './lib/Lagi.svelte'
  import Panggung from './lib/Panggung.svelte'
  import { layar } from './lib/layar.svelte.js'

  let { code, go, leave } = $props()
  const VIEWS = { dor: Dor, guess: Guess, chain: Chain, story: Chain, impostor: Impostor, bluff: Bluff, werewolf: Werewolf, tod: Tod, pasar: Pasar, ludo: Ludo, habis: Habis, jarah: Jarah, tangga: Tangga, goat: Goat, monster: Monster, ular: Ular, golf: Golf, bohong: Bohong, cangkul: Cangkul, poker: Poker, blackjack: Blackjack, sudoku: Sudoku, kart: Kart, gundu: Gundu, mahyong: Mahyong, biliar: Biliar, hoki: Hoki, bowling: Bowling, dapur: Dapur, seruduk: Seruduk, mancing: Mancing, tarkam: Tarkam }

  let stage = $state('check') // check | missing | name | pin | live
  let locked = false
  let pinIn = $state('')
  let setup = $state(false) // popup pengaturan party (host)
  let name = $state(me().name || '')
  const link = `${location.origin}/p/${code}`

  fetch(`/api/party/${code}`).then((r) => r.json()).then((r) => {
    locked = r.locked
    if (!r.ok) stage = 'missing'
    else if (!me().name) stage = 'name'
    else enter()
  }).catch(() => (stage = 'missing'))

  function enter() {
    if (!name) return toast('Isi nama dulu ya', 'error')
    // party terkunci: tanya PIN dulu kalau belum pernah dimasukkan (server tetap memeriksa, lalu bertanya lagi kalau salah)
    if (locked && !pinOf(code)) { stage = 'pin'; return }
    stage = 'live'
    connect(code)
  }
  function submitPin(e) {
    e.preventDefault()
    if (!/^\d{4,6}$/.test(pinIn)) return toast('PIN terdiri dari 4-6 angka', 'error')
    savePin(code, pinIn)
    stage = 'live'
    connect(code)
  }
  // server menolak PIN (salah / belum ada) -> kembali ke form PIN
  $effect(() => { if (net.pin && stage === 'live') { savePin(code, ''); pinIn = ''; stage = 'pin' } })
  const VIS = { public: ['globe', 'Publik'], locked: ['lock', 'PIN'], private: ['eyeoff', 'Privat'] }
  onDestroy(disconnect)

  let st = $derived(net.st)
  let isHost = $derived(st && st.me === st.host)
  let View = $derived(st?.view ? VIEWS[st.game] : null)
  let over = $derived(st?.view?.phase === 'over')
  // musik khas game selama game berjalan, kembali ke musik lobby saat memilih game / selesai / keluar party
  $effect(() => { const on = st?.view && !over; setMusicTrack(on ? st.game : 'lobby', on && st.game === 'kart' ? kartMusic(st.view.track.song) : on && st.game === 'gundu' ? kartMusic(TEMA[st.view.peta.theme].song) : on && st.game === 'mahyong' ? mahyongMusic(st.view.no) : on && st.game === 'biliar' ? biliarMusic(st.view.ronde) : on && st.game === 'hoki' ? hokiMusic() : on && st.game === 'bowling' ? bowlingMusic(st.view.babak) : on && st.game === 'dapur' ? dapurMusic(st.view.ronde) : on && st.game === 'seruduk' ? serudukMusic(st.view.no_arena) : on && st.game === 'mancing' ? mancingMusic(st.view.lok) : on && st.game === 'tarkam' ? tarkamMusic(st.view.phase, st.view.lap) : null) })
  onDestroy(() => setMusicTrack('lobby'))
  // main lagi setelah game selesai: semua pemain online selain host harus menekan Siap (sama seperti di lobby)
  let readySet = $derived(new Set(st?.ready ?? []))
  let waiting = $derived(belumSiap(st))
  // main / menonton: di lobi dari susunan server, saat game dari daftar pemain game yang sedang berjalan
  let picking = $derived(st && (!st.view || over))
  const seatOf = (p) => picking ? (st.lineup?.watch.includes(p.id) ? 'watch' : 'play') : (st.in_game?.includes(p.id) ? 'play' : 'watch')
  let showSeats = $derived(st && (picking ? (st.lineup?.watch.length > 0 || Object.keys(st.force ?? {}).length > 0) : !!st.view))
  let watching = $derived(st?.view && !over && st.in_game && !st.in_game.includes(st.me))
  // toast saat anggota terakhir menekan Siap (lobi & setelah game selesai) + suara siap/giliran/menang
  let prevWaiting = null, prevReady = null
  $effect(() => {
    const n = picking ? waiting.length : null
    const rk = picking ? [...readySet].sort().join(',') : null
    const others = (st?.lineup?.play ?? []).filter((id) => id !== st.host).length
    if (n === 0 && prevWaiting > 0 && others > 0) {
      toast(isHost ? 'Semua anggota siap! Ayo mulai game.' : 'Semua anggota siap, tinggal menunggu host memulai.')
      sfx('allready')
    } else if (rk !== null && prevReady !== null && rk !== prevReady) sfx('ready')
    prevWaiting = n
    prevReady = rk
  })
  function didWin(v, id) {
    if (v.winner === id) return true
    if (Array.isArray(v.winners)) return v.winners.includes(id)
    if (['village', 'wolves', 'jester'].includes(v.winner)) {
      const role = v.players?.find((p) => p.id === id)?.role
      return !!role && v.winner === ({ wolf: 'wolves', jester: 'jester' }[role] ?? 'village')
    }
    if (typeof v.imp_won === 'boolean') return v.imp_won ? v.imp === id : v.imp !== id
    if (v.winner === undefined && v.players?.length) {
      if (v.players[0].open !== undefined) {
        const top = Math.max(...v.players.map((p) => p.open + p.safe))
        const m = v.players.find((p) => p.id === id)
        return !!m && m.open + m.safe === top
      }
      if (v.players[0].score !== undefined) {
        const top = Math.max(...v.players.map((p) => p.score))
        const m = v.players.find((p) => p.id === id)
        return top > 0 && !!m && m.score === top
      }
    }
    return false
  }
  let prevPhase = null, prevCur = null
  $effect(() => {
    const v = st?.view
    const ph = v?.phase ?? null
    const cur = v && ph !== 'over' && ph !== 'deal' ? (v.cur ?? null) : null
    const spectator = st?.in_game && !st.in_game.includes(st.me)
    if (ph === 'over' && prevPhase !== null && prevPhase !== 'over') { if (!spectator) sfx(didWin(v, st.me) ? 'win' : 'lose') }
    else if (cur !== null && cur === st.me && prevCur !== cur && prevPhase !== null && prevPhase !== 'over') sfx('turn')
    prevPhase = ph
    prevCur = cur
  })
  // HP: begitu giliranku tiba, kartu aksinya digulir sampai terlihat (layar pendek: tombolnya bisa jatuh di bawah layar)
  let turnKey = $derived(playing ? `${st.view.phase}:${st.view.cur}` : '')
  $effect(() => {
    if (!turnKey) return
    tick().then(() => {
      if (!document.querySelector('.my-turn')) return
      // game kartu: kartu aksi + kartu di tangan (my-turn-soft); kalau tidak muat dua-duanya, mulai dari kartu aksi
      const r = [...document.querySelectorAll('.my-turn, .my-turn-soft')].map((e) => e.getBoundingClientRect())
      const top = Math.min(...r.map((x) => x.top)) - 20, low = Math.max(...r.map((x) => x.bottom)) + 12 - innerHeight
      // isi jendela game bisa digulir sendiri (layar HP)
      const g = document.querySelector('[data-gulir]'), k = g?.getBoundingClientRect(), s = g ? k.height / g.clientHeight : 1
      if (g) {
        const a = Math.min(...r.map((x) => x.top)) - k.top - 18, b = Math.max(...r.map((x) => x.bottom)) - k.bottom + 8, d = b > 0 ? Math.min(b, a) : Math.min(0, a)
        if (d) g.scrollBy({ top: d / s, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
        return
      }
      const dy = low > 0 ? Math.min(low, top) : Math.min(0, top)
      if (dy) scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    })
  })
  // host: ketuk sekali = paksa kebalikannya, ketuk lagi = kembali otomatis
  function toggleSeat(p) {
    if (st.force?.[p.id] !== undefined) send({ t: 'seat', id: p.id, play: null })
    else send({ t: 'seat', id: p.id, play: seatOf(p) === 'watch' })
  }
  let meReady = $derived(readySet.has(st?.me))
  // tombol Siap anggota: di bawah daftar pemain (desktop) / menempel di bawah layar (HP)
  let showReady = $derived(st && st.me !== st.host && (!st.view || over))
  // game 3D punya jendela sendiri; game lain dibungkus Panggung. Skor akhir: tombol main lagi / siap ada di dalam jendelanya
  const SENDIRI = ['golf', 'kart', 'gundu', 'mahyong', 'biliar', 'bluff', 'hoki', 'bowling', 'dapur', 'seruduk', 'mancing', 'tarkam']
  let showBar = $derived(!over && showReady)

  const copy = async () => (await copyText(link)) && toast('Link undangan disalin!')
  // baru bikin party dan masih sendirian -> langsung tawarkan undangan
  let offered = false
  $effect(() => {
    if (st && !offered) { offered = true; if (st.players.length === 1 && st.me === st.host) net.share = true }
  })
  async function endGame() {
    if (over || (await ask({ title: 'Akhiri game?', text: 'Game yang sedang berjalan dihentikan dan semua pemain kembali ke lobi.', ok: 'Akhiri', danger: true }))) send({ t: 'lobby' })
  }

  // dibuka langsung dari link: beri beranda di bawahnya, supaya Back di HP bertanya dulu (lihat App.svelte)
  $effect(() => { if (st && !history.state?.jaga) { history.replaceState(null, '', '/'); history.pushState({ jaga: 1 }, '', `/p/${code}`) } })
  // layar HP tidak meredup atau terkunci sendiri selama game berjalan (menunggu giliran = tidak ada sentuhan)
  let playing = $derived(!!st?.view && !over)
  $effect(() => {
    if (!playing) return
    let lock, off = false
    const hold = () => document.visibilityState === 'visible' && navigator.wakeLock?.request('screen').then((l) => (off ? l.release() : (lock = l))).catch(() => {})
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => { off = true; lock?.release(); document.removeEventListener('visibilitychange', hold) }
  })
  // HP & tablet: daftar pemain + obrolan ada di laci (desktop: kolom kanan)
  let drawer = $state(null) // null | 'players' | 'chat'
  let seen = $state(0) // jumlah pesan yang sudah dilihat
  let wide = $state(matchMedia('(min-width: 64rem)').matches)
  const mq = matchMedia('(min-width: 64rem)')
  const onMq = () => { wide = mq.matches; if (wide) drawer = null }
  mq.addEventListener('change', onMq)
  onDestroy(() => mq.removeEventListener('change', onMq))
  $effect(() => { if ((wide && !layar.penuh) || drawer === 'chat') seen = net.chat.length })
  let unread = $derived(Math.max(0, net.chat.filter((m, i) => i >= seen && m.by !== 0 && m.by !== st?.me).length))
  // layar penuh: panel samping tertutup jendela game, jadi obrolan dibuka lewat laci
  let laci = $derived(!wide || layar.penuh)
  $effect(() => { layar.baru = unread })
  $effect(() => { if (layar.obrolan) { layar.obrolan = false; drawer = 'chat' } })
  $effect(() => { if (!laci) drawer = null })
  // game debat: di HP obrolan tersembunyi di laci, jadi beri jalan pintas + pesan terakhir selama fase diskusi
  let debate = $derived((st?.game === 'werewolf' && st.view?.phase === 'day') || (st?.game === 'impostor' && st.view?.phase === 'discuss'))
  let lastMsg = $derived(net.chat.findLast((m) => m.by !== 0 && m.text))
  let menuFor = $state(null) // id pemain yang menu host-nya terbuka
  let humans = $derived(st ? st.players.filter((p) => !p.bot).length : 0)
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (menuFor = null)} onpointerdown={(e) => menuFor != null && !e.target.closest?.('[data-pmenu]') && (menuFor = null)} />

{#snippet center(icon, title, text, action = null, label = '')}
  <main class="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
    <a href="/" class="mb-4 flex items-center gap-2 rounded-xl px-2 py-1 font-display text-lg font-bold hover:bg-tint/10" onclick={(e) => { e.preventDefault(); go('/') }}><img src={logo} alt="" class="size-9" />Kubiku Games</a>
    <span class="grid size-16 place-items-center rounded-2xl bg-well text-brand-text"><Icon name={icon} class="size-8" /></span>
    <h1 class="text-2xl font-bold">{title}</h1>
    {#if text}<p class="text-muted">{text}</p>{/if}
    {#if action}<button class="btn-primary" onclick={action}>{label}</button>{/if}
  </main>
{/snippet}

{#snippet players()}
  <ul class="flex flex-col gap-1">
    {#each st.players as p (p.id)}
      <li class="relative flex items-center gap-2 rounded-xl px-2 py-1.5 {p.id === st.me ? 'bg-brand-soft' : ''} {p.on ? '' : 'opacity-45'}">
        <span class="text-2xl leading-none">{p.avatar}</span>
        <span class="flex min-w-0 flex-1 flex-col leading-tight">
          <span class="flex items-center gap-1.5"><span class="truncate font-semibold">{p.name}</span>{#if p.id === st.host}<span class="text-amber-400" title="Host"><Icon name="crown" class="size-4" /></span>{/if}</span>
          <span class="text-xs text-muted">{p.id === st.me ? 'Kamu' : p.bot ? 'Bot' : p.on ? 'Online' : 'Terputus'}</span>
        </span>
        {#if (!st.view || over) && p.on && !p.bot && p.id !== st.host}
          <span class="rounded-full px-2 py-0.5 text-[11px] font-bold {st.ready.includes(p.id) ? 'bg-ok-soft text-ok' : 'bg-well text-muted'}">{st.ready.includes(p.id) ? 'Siap' : 'Belum siap'}</span>
        {/if}
        {#if showSeats && p.on && !p.bot}
          {@const seat = seatOf(p)}
          {@const forced = st.force?.[p.id] !== undefined}
          {#if isHost && picking}
            <button class="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold {seat === 'play' ? 'bg-brand-soft text-brand-text' : 'bg-sky-400/25 text-sky-100'} {forced ? 'ring-[1.5px] ring-current' : ''}"
              title={forced ? 'Diatur host. Ketuk untuk kembali otomatis' : 'Otomatis. Ketuk untuk memindahkan'} onclick={() => toggleSeat(p)}>{#if forced}<Icon name="pin" class="size-3" />{/if}{seat === 'play' ? 'Main' : 'Nonton'}</button>
          {:else if seat === 'watch'}
            <span class="flex items-center gap-1 rounded-full bg-sky-400/25 px-2 py-0.5 text-[11px] font-bold text-sky-100"><Icon name="eye" class="size-3" />Nonton</span>
          {/if}
        {/if}
        {#if p.score}<span class="font-display text-sm font-semibold tabular-nums text-amber-300" title="Poin party">{p.score}</span>{/if}
        {#if isHost && p.id !== st.me && !p.bot}
          <span class="relative" data-pmenu>
            <button class="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-tint/10 hover:text-fg" aria-haspopup="menu" aria-expanded={menuFor === p.id}
              aria-label="Kelola {p.name}" onclick={() => (menuFor = menuFor === p.id ? null : p.id)}><Icon name="more" /></button>
            {#if menuFor === p.id}
              <div class="sheet-up absolute right-0 top-full z-40 mt-1 flex w-48 flex-col gap-0.5 rounded-xl border-[1.5px] border-line bg-surface p-1.5 shadow-xl shadow-black/15" role="menu">
                <button role="menuitem" class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-well" onclick={() => { send({ t: 'host', id: p.id }); menuFor = null }}><Icon name="crown" class="size-4 text-amber-400" />Jadikan host</button>
                <button role="menuitem" class="flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-danger hover:bg-well"
                  onclick={async () => { menuFor = null; (await ask({ title: `Keluarkan ${p.name}?`, text: 'Pemain ini tidak bisa masuk lagi ke party ini.', ok: 'Keluarkan', danger: true })) && send({ t: 'kick', id: p.id }) }}><Icon name="kick" class="size-4" />Keluarkan</button>
              </div>
            {/if}
          </span>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet partyChip(cls = '')}
  {#if st.party}
    {@const [icon, label] = VIS[st.party.vis] ?? VIS.private}
    <button class="chip !py-2 font-semibold {isHost ? 'hover:bg-tint/15' : 'cursor-default'} {cls}" disabled={!isHost} onclick={() => (setup = true)}
      title={isHost ? 'Ubah pengaturan party' : 'Tipe party'}><Icon name={icon} class="size-4" />{label} · {humans}/{st.party.cap}{#if isHost}<Icon name="sliders" class="size-3.5 text-muted" />{/if}</button>
  {/if}
{/snippet}

{#snippet readyBar()}
  {#if over && isHost}
    <button class="btn-primary w-full text-lg" disabled={waiting.length > 0} onclick={() => send({ t: 'again' })}><Icon name="play" class="size-4" />Main lagi</button>
    <p class="text-center text-xs text-muted">{waiting.length ? `Menunggu ${waiting.length} pemain menekan Siap` : 'Semua pemain siap.'}</p>
  {:else}
  <button class="w-full text-lg {meReady ? 'btn bg-emerald-700 text-white' : 'btn-primary'}" aria-pressed={meReady} onclick={() => send({ t: 'ready', on: !meReady })}>
    {#if meReady}<Icon name="check" stroke={3} />Siap! (ketuk untuk batal){:else}{over ? 'Siap main lagi' : 'Saya siap'}{/if}</button>
  <p class="text-center text-xs text-muted">{meReady ? 'Menunggu host memulai game…' : over ? 'Tekan kalau kamu mau main lagi.' : 'Tekan kalau kamu sudah siap bermain.'}</p>
  {/if}
{/snippet}

{#if stage === 'check'}
  <p class="p-10 text-center text-muted">Memeriksa party…</p>
{:else if stage === 'missing'}
  {@render center('search', `Party ${code} tidak ditemukan`, 'Cek lagi kodenya, atau buat party baru.', () => go('/'), 'Ke beranda')}
{:else if stage === 'name'}
  <main class="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-5 px-4 py-10">
    <a href="/" class="mx-auto flex items-center gap-2 rounded-xl px-2 py-1 font-display text-lg font-bold hover:bg-tint/10" onclick={(e) => { e.preventDefault(); go('/') }}><img src={logo} alt="" class="size-9" />Kubiku Games</a>
    <div class="text-center"><p class="eyebrow">Gabung party</p><h1 class="font-display text-4xl font-semibold tracking-[.18em] text-brand-text">{code}</h1></div>
    <div class="card flex flex-col gap-4">
      <Profile onchange={(n) => (name = n)} />
      <button class="btn-primary text-lg" onclick={enter}>Masuk<Icon name="arrow" /></button>
    </div>
  </main>
{:else if stage === 'pin'}
  <main class="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 px-4 py-10">
    <form class="card flex flex-col items-center gap-4 text-center" onsubmit={submitPin}>
      <span class="grid size-14 place-items-center rounded-2xl bg-well text-brand-text"><Icon name="lock" class="size-7" /></span>
      <h1 class="text-2xl font-bold">Party <span class="tracking-widest text-brand-text">{code}</span> terkunci</h1>
      <p class="text-sm {net.pin && net.pin !== 'Party ini terkunci. Masukkan PIN dari host.' ? 'font-semibold text-danger' : 'text-muted'}">{net.pin || 'Masukkan PIN dari host untuk bergabung.'}</p>
      <input class="input w-full text-center font-display text-3xl tracking-[.5em]" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••"
        bind:value={pinIn} oninput={() => (pinIn = pinIn.replace(/\D/g, ''))} aria-label="PIN party" />
      <div class="flex w-full gap-2">
        <button type="button" class="btn-ghost flex-1" onclick={() => go('/')}>Batal</button>
        <button class="btn-primary flex-1 text-lg">Masuk</button>
      </div>
    </form>
  </main>
{:else if net.replaced}
  {@render center('panel', 'Party ini sedang dibuka di tab lain', 'Satu browser = satu pemain. Mau pindah main di tab ini?', () => connect(code), 'Main di tab ini')}
{:else if net.kicked || net.error}
  {@render center(net.kicked ? 'kick' : 'warn', net.kicked ? 'Kamu dikeluarkan dari party ini' : net.error, '', () => go('/'), 'Ke beranda')}
{:else if !st}
  <p class="p-10 text-center text-muted">Menyambungkan…</p>
{:else}
  <div class="mx-auto flex {View ? 'max-w-[max(72rem,min(110rem,calc((100dvh-8.5rem)*1.6+23rem)))]' : 'max-w-7xl'} flex-col gap-3 px-3 pb-4 pt-2 sm:gap-4 sm:px-4 sm:pt-3 {showBar ? 'max-lg:pb-32' : ''}">
    <header class="flex items-center gap-1.5 sm:gap-2">
      <button class="flex shrink-0 items-center gap-2 rounded-xl p-1 hover:bg-tint/10" onclick={leave} aria-label="Keluar ke beranda" title="Keluar ke beranda">
        <img src={logo} alt="" class="size-9" /><span class="hidden font-display text-lg font-bold md:inline">Kubiku Games</span>
      </button>
      <span class="flex-1"></span>
      <!-- HP: header sudah penuh, jadi pil melayang tepat di bawahnya -->
      {#if !net.online}<span class="flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-700 px-3 py-1 text-sm font-semibold text-white max-sm:pointer-events-none max-sm:fixed max-sm:left-1/2 max-sm:top-14 max-sm:z-30 max-sm:-translate-x-1/2 max-sm:shadow-lg" role="status"><Icon name="warn" class="size-4" />Menyambung ulang…</span>{/if}
      <!-- HP: kode + undang jadi satu tombol, supaya semua tombol muat sampai lebar 320px -->
      <button class="btn-primary !h-10 min-w-0 !gap-1.5 !rounded-xl !px-2.5 !py-0 text-base tracking-wider sm:hidden" onclick={() => (net.share = true)} aria-label="Undang teman, kode party {code}"><Icon name="share" class="size-4 max-[22rem]:hidden" />{code}</button>
      <button class="flex h-10 items-center gap-2 rounded-xl border-[1.5px] border-line bg-surface px-2.5 font-display text-base font-semibold tracking-[.14em] transition hover:border-brand max-sm:hidden sm:px-3 sm:text-lg" onclick={copy} title="Salin link undangan" aria-label="Kode party {code}, ketuk untuk menyalin link undangan">
        <Icon name="link" class="size-4 text-muted" />{code}</button>
      {@render partyChip('max-md:hidden')}
      <button class="btn-primary !h-10 !rounded-xl !px-3 !py-0 text-sm max-sm:hidden" onclick={() => (net.share = true)} aria-label="Undang teman"><Icon name="share" class="size-[1.1rem]" />Undang</button>
      <button class="btn-ghost relative !size-10 shrink-0 !rounded-xl !p-0 lg:hidden" onclick={() => (drawer = unread ? 'chat' : 'players')} aria-label="Pemain dan obrolan{unread ? `, ${unread} pesan baru` : ''}" title="Pemain & obrolan">
        <Icon name="users" />
        {#if unread}<span class="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold leading-5 text-white">{unread > 9 ? '9+' : unread}</span>{/if}
      </button>
      <SoundToggles />
      <ThemeToggle />
    </header>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <main class="min-w-0">
        {#if View}
          <div class="mb-3 flex items-center gap-2.5">
            <img src={GAMES[st.game].icon} alt="" class="size-9" /><h1 class="min-w-0 flex-1 truncate text-lg font-semibold">{GAMES[st.game].name}</h1>
            {#if isHost}
              <button class="btn-ghost !px-3 !py-1.5 text-sm" onclick={endGame}><Icon name={over ? 'home' : 'stop'} class="size-4 {over ? '' : 'text-danger'}" />{over ? 'Ke lobi' : 'Akhiri'}</button>
            {/if}
          </div>
          {#if watching}
            <p class="mb-3 flex items-center gap-2 rounded-2xl border-[1.5px] border-sky-400/40 bg-sky-400/10 px-4 py-2 text-sm text-sky-100"><Icon name="eye" class="size-[1.1rem]" />Kamu menonton game ini. Kamu didahulukan di game berikutnya.</p>
          {/if}
          {#if debate && !wide}
            <button class="btn-primary mb-3 w-full !justify-start !px-4 !py-2 text-left text-sm" onclick={() => (drawer = 'chat')}>
              <Icon name="chat" class="size-5" />
              <span class="min-w-0 flex-1 truncate">{#if lastMsg}{lastMsg.name}: <span class="font-sans font-medium">{lastMsg.text}</span>{:else}Buka obrolan untuk berdebat{/if}</span>
              {#if unread}<span class="rounded-full bg-white px-2 text-sm font-bold text-ink">{unread}</span>{/if}
            </button>
          {/if}
          <!-- area game: huruf membulat seperti papan permainan -->
          <div class="font-display">{#if SENDIRI.includes(st.game)}<View />{:else}{#key st.game}<Panggung warna={GAMES[st.game].color} {over}><View /></Panggung>{/key}{/if}</div>
          {#if over}
            <div class="card mt-4 flex flex-col items-center gap-3 !p-4 text-center">
              <h2 class="text-xl font-bold">Game selesai! Main lagi?</h2>
              {#if isHost}
                <div class="flex flex-wrap justify-center gap-2">
                  <button class="btn-primary text-lg" disabled={waiting.length > 0} onclick={() => send({ t: 'again' })}><Icon name="play" class="size-4" />Main lagi</button>
                  <button class="btn-ghost" onclick={() => send({ t: 'lobby' })}><Icon name="swap" class="size-[1.1rem]" />Ganti game</button>
                </div>
                <p class="text-sm {waiting.length ? 'font-semibold text-amber-300' : 'text-muted'}">{waiting.length ? `Menunggu ${waiting.length} pemain menekan Siap: ${waiting.map((p) => p.name).join(', ')}` : 'Semua pemain siap.'}</p>
              {:else}
                <p class="text-sm text-muted">{meReady ? 'Kamu sudah siap. Menunggu host memulai game lagi atau ganti game…' : 'Tekan tombol Siap kalau kamu mau main lagi.'}</p>
                <button class="btn-ghost" onclick={() => (net.picker = true)}><Icon name="grid" class="size-[1.1rem]" />Request game lain</button>
              {/if}
              <Requests bare />
            </div>
          {/if}
        {:else}
          <!-- HP/tablet: siapa saja yang sudah masuk terlihat tanpa membuka laci -->
          <button class="mb-3 flex w-full items-center gap-2 rounded-2xl border-[1.5px] border-line bg-surface px-3 py-2 text-left lg:hidden" onclick={() => (drawer = 'players')} aria-label="Lihat daftar pemain">
            <span class="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
              {#each st.players.slice(0, 9) as p (p.id)}<span class="relative shrink-0 text-2xl leading-none {p.on ? '' : 'opacity-40'}" title={p.name}>{p.avatar}{#if p.id !== st.host && !p.bot && st.ready.includes(p.id)}<span class="absolute -bottom-1 -right-1 grid size-3.5 place-items-center rounded-full bg-ok text-white"><Icon name="check" class="size-2.5" stroke={4} /></span>{/if}</span>{/each}
            </span>
            <span class="shrink-0 text-sm font-semibold text-fg-2">{st.players.length} pemain</span><Icon name="right" class="size-4 text-faint" />
          </button>
          <Lobby />
        {/if}
      </main>

      <!-- hanya dirender di layar lebar: di HP/tablet daftar pemain & obrolan hidup di laci (satu salinan saja di DOM) -->
      {#if wide}
      <aside class="sticky top-3 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-4 self-start overflow-y-auto pb-1 pr-0.5">
        <!-- saat game berjalan daftar ini diringkas: papan skor game sudah menampilkan pemainnya. Ketuk untuk membuka (kontrol host tetap ada) -->
        <details class="card group !p-4" open={!View || over}>
          <summary class="flex cursor-pointer list-none items-center gap-2 font-display font-semibold [&::-webkit-details-marker]:hidden">
            <Icon name="users" class="size-[1.1rem] shrink-0 text-muted" /><span class="whitespace-nowrap">Pemain ({st.players.length})</span>
            <span class="ml-auto flex min-w-0 items-center gap-0.5 overflow-hidden text-lg leading-none group-open:hidden">{#each st.players.slice(0, 5) as p (p.id)}<span class={p.on ? '' : 'opacity-40'}>{p.avatar}</span>{/each}</span>
            <Icon name="down" class="size-4 shrink-0 text-faint transition-transform group-open:ml-auto group-open:rotate-180" />
          </summary>
          <div class="mt-2">{@render players()}</div>
        </details>
        {#if showBar || showReady}<div class="card flex flex-col gap-1.5 !p-3">{@render readyBar()}</div>{/if}
        <Chat />
      </aside>
      {/if}
    </div>
  </div>

  {#if showBar && !wide}
    <div class="fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-30 flex flex-col gap-1.5 rounded-[1.25rem] border-[1.5px] border-line bg-surface p-3 shadow-[0_3px_0_var(--lip),0_12px_30px_rgb(0_0_0/.2)]">{@render readyBar()}</div>
  {/if}

  {#if drawer && laci}
    <div class="fixed inset-0 {layar.penuh ? 'z-[55]' : 'z-40'} flex items-end justify-end bg-[rgb(15_11_30/.62)] md:items-stretch" role="presentation" onclick={(e) => e.target === e.currentTarget && (drawer = null)}>
      <div class="sheet-up flex h-[80dvh] w-full flex-col gap-3 rounded-t-[1.25rem] border-[1.5px] border-line bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:h-auto md:w-[22rem] md:rounded-none md:border-y-0 md:border-r-0" use:modal={() => (drawer = null)} role="dialog" aria-modal="true" aria-label="Pemain dan obrolan">
        <div class="flex items-center gap-2">
          <div class="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-well p-1" role="tablist">
            <button role="tab" aria-selected={drawer === 'players'} class="flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition {drawer === 'players' ? 'bg-surface shadow-sm' : 'text-muted'}" onclick={() => (drawer = 'players')}><Icon name="users" class="size-4" />Pemain ({st.players.length})</button>
            <button role="tab" aria-selected={drawer === 'chat'} class="flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition {drawer === 'chat' ? 'bg-surface shadow-sm' : 'text-muted'}" onclick={() => (drawer = 'chat')}><Icon name="chat" class="size-4" />Obrolan{#if unread}<span class="rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">{unread}</span>{/if}</button>
          </div>
          <button class="btn-ghost !size-10 !rounded-xl !p-0" onclick={() => (drawer = null)} aria-label="Tutup"><Icon name="x" /></button>
        </div>
        {#if drawer === 'players'}
          <div class="flex items-center justify-between gap-2"><span class="text-sm text-muted">Kode <b class="font-display tracking-widest text-fg">{code}</b></span>{@render partyChip('!py-1.5')}</div>
          <div class="min-h-0 flex-1 overflow-y-auto">{@render players()}</div>
          <button class="btn-ghost w-full" onclick={() => { drawer = null; net.share = true }}><Icon name="share" class="size-[1.1rem]" />Undang teman</button>
        {:else}
          <Chat bare />
        {/if}
      </div>
    </div>
  {/if}
{/if}

{#if setup && st?.party && isHost}
  <PartySetup edit game={st.game} cfg={st.party} onclose={() => (setup = false)}
    onsubmit={(c) => { send({ t: 'party', ...c }); if (c.pin) savePin(code, c.pin); setup = false }} />
{/if}

{#if net.picker && st && stage === 'live'}<GamePicker />{/if}

<!-- dimuat saat dibuka saja: library QR tidak ikut bundle utama -->
{#if net.share && stage === 'live'}
  {#await import('./lib/Share.svelte') then { default: Share }}<Share {code} pin={st?.party?.pin} onclose={() => (net.share = false)} />{/await}
{/if}
