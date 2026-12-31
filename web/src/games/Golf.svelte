<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import TeamTag, { teamName } from '../lib/TeamTag.svelte'
  import { net, act, onEv, nameOf, avatarOf } from '../lib/net.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { gsfx, gulir, preloadGundu } from './gunduSound.js'
  import { WARNA } from './golfTema.js'

  const ART = Object.fromEntries(Object.entries(import.meta.glob('../assets/golf/*.svg', { eager: true, query: '?url', import: 'default' })).map(([k, u]) => [k.split('/').pop().replace('.svg', ''), u]))
  const ITEM = {
    super: ['Pukulan Super', 'Pukulan berikutnya jauh lebih kencang'],
    magnet: ['Magnet', 'Pukulan berikutnya ditarik lubang dari jauh'],
    hantu: ['Bola Hantu', 'Pukulan berikutnya menembus rintangan yang bergerak'],
    lem: ['Lem', 'Semua lawan: tenaga pukulan berikutnya tinggal setengah'],
    es: ['Bekukan', 'Semua lawan tidak bisa memukul selama 4 detik'],
    gempa: ['Gempa', 'Bola semua lawan yang sedang diam terlempar ke arah acak'],
    balik: ['Kebalik', 'Semua lawan: pukulan berikutnya terbalik arah'],
    lompat: ['Bola Pegas', 'Pukulan berikutnya melompat melewati pagar dan rintangan'],
    pandu: ['Teropong', 'Seluruh lintasan pukulan berikutnya terlihat saat membidik'],
    hapus: ['Penghapus', 'Menghapus 1 pukulan yang sudah tercatat'],
    jaring: ['Jaring Pengaman', 'Jatuh berikutnya tidak menambah pukulan'],
    perisai: ['Perisai', 'Menangkis satu item usil dari lawan'],
    licin: ['Minyak Licin', 'Semua lawan: bola berikutnya hampir tidak mau berhenti'],
    belok: ['Bola Oleng', 'Semua lawan: bola berikutnya membelok sendiri'],
    kabut: ['Kabut', 'Layar semua lawan tertutup kabut selama 8 detik'],
    tukar: ['Tukar Tempat', 'Bertukar tempat dengan lawan yang paling dekat ke lubang'],
  }
  const USIL = ['lem', 'es', 'gempa', 'balik', 'licin', 'belok', 'kabut']

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let meP = $derived(v.players.find((p) => p.id === me))
  let par = $derived(v.map.par)
  let siapPukul = $derived(v.phase === 'play' && !!meP && !meP.done && !meP.moving && !meP.fx.frozen_ms && !intro)
  const col = (p) => WARNA[p.color % WARNA.length]
  let P = $derived(Object.fromEntries(v.players.map((p) => [p.id, p])))

  // ---------- pesan di dalam panggung (toast tidak terlihat saat layar penuh) ----------
  let banner = $state(null), bannerT
  const say = (text, warna = 'bg-rose-500', lama = 2400) => { banner = { text, warna }; clearTimeout(bannerT); bannerT = setTimeout(() => (banner = null), lama) }

  // ---------- panggung 3D ----------
  let stageEl = $state(), canvasEl = $state(), engine = null
  let siap3d = $state(false), galat = $state(false), petaSiap = $state(0)
  let isFs = $state(false), pseudoFs = $state(false), full = $derived(isFs || pseudoFs)
  let bidik = $state.raw(null), hud = $state.raw({ jauh: 0, tonton: null }), daftar = $state(false), lihat = $state(false), intro = $state(false), petunjuk = $state(true)
  const bunyi = { masuk: 'cup', air: 'plung' }
  const suara = (n, laju = 1, kuat = 1) => { if (n === 'pecah') gsfx('pecah', laju, kuat); else if (bunyi[n]) { if (kuat > 0.45) sfx(bunyi[n]) } else gsfx(n, laju, kuat) }
  const AKHIR = { air: 'Kecebur!', jatuh: 'Keluar lintasan!', tajam: 'Kena benda tajam!', macet: 'Tersangkut!' }
  const kecil = (s, par) => s === 1 ? 'Hole in one!' : ({ '-3': 'Albatros', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' })[s - par] ?? (s - par > 0 ? `+${s - par}` : `${s - par}`)

  const off = onEv((e) => {
    if (e.k === 'peta') { if (engine && e.hole === v.hole) { engine.setPeta(e.peta, e.hole); petaSiap = e.hole } }
    else if (e.k === 'shot') {
      if (!engine || e.hole !== petaSiap) return
      engine.mainkan(e.l)
      const aku = e.l.find((l) => v.players[l.id]?.id === me)
      if (aku && (e.kick || e.by !== me)) { gsfx('tabrak'); say(e.kick ? '💥 Gempa! Bolamu terlempar' : `💥 Bolamu disenggol ${nameOf(e.by)}!`) }
    } else if (e.k === 'item') {
      const [name] = ITEM[e.item] ?? ['Item']
      if (e.item === 'tukar' && e.kena.length) engine?.kilat([e.id, ...e.kena])
      if (e.tangkis.includes(me)) { sfx('coin'); say(`🛡️ Perisaimu menangkis ${name} dari ${nameOf(e.id)}`, 'bg-emerald-600') }
      else if (e.kena.includes(me)) { sfx('hit'); say(e.item === 'tukar' ? `🔀 ${nameOf(e.id)} bertukar tempat denganmu!` : `😜 ${nameOf(e.id)} memakai ${name} ke kamu!`) }
      else if (e.id === me) { sfx('coin'); say(`${name} dipakai`, 'bg-violet-600') }
    }
  })
  onMount(() => {
    let gone = false, ro
    preloadGundu()
    ;(async () => {
      try {
        const [m] = await Promise.all([import('./golfEngine.js'), document.fonts?.load?.('900 40px Fredoka').catch(() => {})])
        if (gone) return
        engine = new m.GolfEngine(canvasEl, me, {
          sfx: suara, gulir: (l) => gulir(l > 0.3 ? l * 0.6 : null), pukul: () => sfx('putt'), kirim: act, sentuh: () => stageEl?.focus({ preventScroll: true }),
          bisa: () => siapPukul, bidik: (b) => { bidik = b; if (b?.pow) petunjuk = false }, hud: (h) => (hud = h),
          akhir: (i, k) => { if (v.players[i]?.id === me && AKHIR[k]) say(AKHIR[k]) }, bibir: () => say('Terlalu kencang, lewat di atas lubang!', 'bg-amber-600'),
        })
        await engine.init()
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV) window.__golf = engine // untuk skrip uji
        siap3d = true
        ro = new ResizeObserver(() => engine?.resize())
        ro.observe(stageEl)
      } catch (e) {
        if (gone) return
        galat = true
        console.warn(e)
      }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null; gulir(null) }
  })
  onDestroy(() => { off(); clearTimeout(bannerT); clearTimeout(introT); if (stageEl && document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {}) })
  $effect(() => { if (siap3d) engine.set(v, me) })
  // peta diminta sekali tiap lubang; diulang kalau jawabannya tidak datang
  $effect(() => {
    if (!siap3d || petaSiap === v.hole) return
    act({ a: 'peta' })
    const t = setInterval(() => act({ a: 'peta' }), 2500)
    return () => clearInterval(t)
  })
  // pratinjau lubang: belum boleh memukul
  let introT
  $effect(() => {
    v.hole
    const ms = v.intro_ms
    clearTimeout(introT)
    intro = ms > 0
    if (ms > 0) introT = setTimeout(() => (intro = false), ms)
  })
  let lubangLalu = 0
  $effect(() => { if (v.hole !== lubangLalu) { if (lubangLalu) sfx('turn'); lubangLalu = v.hole; untrack(() => { lihat = false; if (engine) engine.peta3 = false, engine.pilihTonton = null }) } })
  let faseLalu = ''
  $effect(() => { if (v.phase !== faseLalu) { faseLalu = v.phase; daftar = false; if (v.phase === 'over') sfx('win') } })

  // sisa waktu
  let sisa = $state(0)
  $effect(() => {
    const habis = performance.now() + v.left_ms, f = () => (sisa = Math.max(0, Math.ceil((habis - performance.now()) / 1000)))
    f()
    const t = setInterval(f, 250)
    return () => clearInterval(t)
  })
  let gawat = $derived(v.phase === 'play' && sisa <= 15)

  const togglePeta = () => { lihat = !lihat; if (engine) engine.peta3 = lihat }
  let tas = $derived(meP?.items ?? [])
  const bolehPakai = (it) => !!it && v.phase === 'play' && (USIL.includes(it) || (!meP.done && (it !== 'hapus' || meP.strokes > 0) && (it !== 'tukar' || !meP.moving)))
  const pakai = (i) => { if (bolehPakai(tas[i])) act({ a: 'use', slot: i }) }
  // item baru diumumkan di panggung: apa namanya dan gunanya
  let tasLalu = 0
  $effect(() => {
    const n = tas.length
    if (n > tasLalu && v.phase === 'play') { const [nama, guna] = ITEM[tas[n - 1]]; sfx('coin'); say(`🎁 ${nama}: ${guna}`, 'bg-violet-600', 3600) }
    tasLalu = n
  })
  async function toggleFs() {
    if (full) {
      pseudoFs = false
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.()
      return
    }
    try {
      if (stageEl.requestFullscreen) await stageEl.requestFullscreen()
      else if (stageEl.webkitRequestFullscreen) stageEl.webkitRequestFullscreen()
      else pseudoFs = true // iPhone: tidak ada API layar penuh untuk elemen
    } catch { pseudoFs = true }
  }
  function onFsChange() { isFs = !!stageEl && (document.fullscreenElement === stageEl || document.webkitFullscreenElement === stageEl); if (!isFs) pseudoFs = false }
  const PANAH = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']
  function onKey(e, turun) {
    if (galat || !engine || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName) || document.querySelector('[role="dialog"]')) return
    if (PANAH.includes(e.code)) {
      // panah dan spasi hanya untuk panggung yang sedang dipakai, supaya halaman tetap bisa digulir
      if (turun && !full && document.activeElement !== stageEl) return
      e.preventDefault(); if (!e.repeat) engine.papanKetik(e.code, turun)
      return
    }
    if (!turun || e.repeat) return
    const k = e.key.toLowerCase()
    if (k === 'f') { e.preventDefault(); toggleFs() } else if (k === 'm') togglePeta(); else if (k === 'c') engine.hadapLubang(); else if (k === 'e') pakai(0); else if (k === 'r') pakai(1)
  }

  // ---------- teks & papan skor ----------
  let status = $derived.by(() => {
    if (v.phase === 'over') return 'Permainan selesai!'
    if (v.phase === 'hole') return 'Lubang berikutnya sebentar lagi…'
    if (intro) return v.map.desc ?? ''
    if (!meP) return 'Kamu menonton.'
    if (meP.sunk) return `Masuk dalam ${meP.strokes} pukulan (${kecil(meP.strokes, par)}). Tunggu yang lain…`
    if (meP.done) return `Batas ${v.max} pukulan tercapai. Tunggu yang lain…`
    if (meP.fx.frozen_ms) return '❄️ Kamu dibekukan!'
    if (lihat) return 'Seret untuk memutar peta. Tekan Kembali untuk memukul.'
    if (bidik || meP.moving) return ''
    return petunjuk ? 'Tarik bolamu ke belakang lalu lepas. Seret tempat lain untuk memutar kamera.' : ''
  })
  let effects = $derived(meP && v.phase === 'play' ? [meP.fx.super && '💥 Super', meP.fx.magnet && '🧲 Magnet', meP.fx.ghost && '👻 Hantu', meP.fx.glue && '🧴 Tenaga setengah', meP.fx.flip && '🔄 Arah terbalik', meP.fx.lompat && '🐸 Melompat', meP.fx.pandu && '🔭 Teropong', meP.fx.licin && '🛢️ Licin', meP.fx.belok && '🌀 Oleng', meP.fx.kabut_ms && '🌫️ Kabut', meP.fx.jaring && '🥅 Jaring', meP.fx.perisai && '🛡️ Perisai'].filter(Boolean) : [])
  let board = $derived([...v.players].sort((a, b) => a.total - b.total || (b.sunk - a.sunk) || a.strokes - b.strokes))
  let holeRes = $derived([...v.players].sort((a, b) => (a.card.at(-1) ?? 99) - (b.card.at(-1) ?? 99)))
  // juara: total pukulan (tim: jumlah tim) paling sedikit
  let teamTotal = $derived(Object.fromEntries(v.players.map((p) => [p.team, v.players.filter((q) => q.team === p.team).reduce((s, q) => s + q.total, 0)])))
  let winners = $derived.by(() => {
    if (v.phase !== 'over') return []
    const score = (p) => (v.teams ? teamTotal[p.team] : p.total)
    const best = Math.min(...v.players.map(score))
    return v.players.filter((p) => score(p) === best)
  })
  let parLalu = $derived(v.pars.slice(0, v.phase === 'play' ? v.hole - 1 : v.hole).reduce((a, b) => a + b, 0))
  const beda = (p) => { const d = p.total - parLalu; return d > 0 ? `+${d}` : d < 0 ? `${d}` : 'E' }
</script>

<svelte:window onkeydown={(e) => onKey(e, true)} onkeyup={(e) => onKey(e, false)} />
<svelte:document onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} />

{#snippet bola(p)}<span class="size-3 shrink-0 rounded-full border border-ink" style="background:{col(p)}"></span>{/snippet}

{#snippet kartuSkor()}
  <div class="overflow-x-auto">
    <table class="w-full text-center text-sm tabular-nums">
      <thead><tr class="text-xs text-muted"><th class="px-1 text-left font-semibold">Lubang</th>{#each v.pars as _, i}<th class="min-w-7 px-1 {i + 1 === v.hole ? 'text-amber-300' : ''}">{i + 1}</th>{/each}<th class="px-1">Total</th></tr></thead>
      <tbody>
        <tr class="text-muted"><td class="px-1 text-left">Par</td>{#each v.pars as q}<td>{q}</td>{/each}<td>{v.pars.reduce((a, b) => a + b, 0)}</td></tr>
        {#each board as p (p.id)}
          <tr class={p.id === me ? 'font-bold' : ''}>
            <td class="px-1 text-left"><span class="flex max-w-36 items-center gap-1.5">{@render bola(p)}{#if v.teams}<TeamTag t={p.team} />{/if}<span class="truncate">{p.name}</span></span></td>
            {#each v.pars as q, i}{@const s = p.card[i]}<td class={s === undefined ? 'text-faint' : s < q ? 'text-emerald-300' : s > q ? 'text-rose-300' : ''}>{s ?? ((i + 1 === v.hole && p.strokes) || '·')}</td>{/each}
            <td class="text-amber-300">{p.total}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

<div class="flex flex-col gap-4">
  {#if galat}
    <div class="card text-center"><p class="text-lg font-bold">Tampilan 3D tidak bisa dibuka di perangkat ini.</p><p class="mt-1 text-muted">Golf Bersama butuh WebGL. Coba nyalakan akselerasi grafis di browser, atau pakai browser lain.</p></div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div bind:this={stageEl} data-theme="dark" tabindex="0" role="group" aria-label="Lapangan golf"
      class="stage overflow-hidden text-white outline-none {full ? 'fixed inset-0 z-50 h-dvh w-screen' : 'relative aspect-[9/15] max-h-[calc(100dvh-1rem)] w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10]'}">
      <canvas bind:this={canvasEl} class="block size-full touch-none {lihat ? 'cursor-move' : bidik ? 'cursor-grabbing' : 'cursor-grab'}" aria-hidden="true"></canvas>
      {#if !siap3d || petaSiap !== v.hole}
        <div class="absolute inset-0 grid place-items-center bg-[#12352a] p-6 text-center"><p class="text-lg font-bold">Menyiapkan lubang {v.hole}…</p></div>
      {/if}

      <!-- atas: lubang, waktu, tombol -->
      <div class="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-2 sm:p-3" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top));padding-left:max(.6rem,env(safe-area-inset-left));padding-right:max(.6rem,env(safe-area-inset-right))' : ''}>
        <div class="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <span class="tanda max-w-full"><span class="truncate">⛳ {v.hole}/{v.holes} · {v.map.name}</span></span>
          <span class="tanda">Par {par}{#if meP}<span class="ml-2 text-amber-300">Pukulan {meP.strokes}/{v.max}</span>{/if}</span>
          {#each effects as e}<span class="tanda !bg-violet-700">{e}</span>{/each}
        </div>
        <span class="tanda jam {v.phase === 'over' ? 'invisible' : ''} {gawat ? 'gawat' : ''}" aria-label="Sisa waktu">{Math.floor(sisa / 60)}:{String(sisa % 60).padStart(2, '0')}</span>
        <div class="pointer-events-auto flex flex-1 justify-end gap-1 sm:gap-1.5">
          <button type="button" class="tool" onclick={togglePeta} aria-pressed={lihat} title="Lihat seluruh lubang (M)">{lihat ? 'Kembali' : 'Peta'}</button>
          <button type="button" class="tool" onclick={() => (daftar = !daftar)} aria-expanded={daftar}>Skor</button>
          <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)">{full ? 'Keluar' : 'Penuh'}</button>
        </div>
      </div>

      {#if banner}<div class="pop pointer-events-none absolute inset-x-0 top-24 mx-auto w-fit max-w-[90%] rounded-2xl border-2 border-ink {banner.warna} px-4 py-2 text-center text-sm font-bold shadow-xl short:top-14" role="status">{banner.text}</div>{/if}

      <!-- bawah: tenaga, petunjuk, item -->
      {#if v.phase === 'play'}
        <div class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2 sm:p-3" style={full ? 'padding-bottom:max(.6rem,env(safe-area-inset-bottom))' : ''}>
          <div class="pointer-events-auto flex w-14 shrink-0 flex-col gap-1.5">
            {#if siapPukul && !lihat}<button type="button" class="tool justify-center !px-1" onclick={() => engine?.hadapLubang()} title="Hadapkan kamera ke lubang (C)">⛳ {hud.jauh}m</button>{/if}
          </div>
          <div class="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            {#if hud.tonton && !intro}
              <div class="pointer-events-auto flex items-center gap-1.5"><button type="button" class="tool" onclick={() => engine?.tonton(-1)} aria-label="Pemain sebelumnya">‹</button><span class="tanda">Menonton {hud.tonton}</span><button type="button" class="tool" onclick={() => engine?.tonton(1)} aria-label="Pemain berikutnya">›</button></div>
            {/if}
            {#if bidik}
              <div class="w-full max-w-xs rounded-full border-2 border-ink bg-ink/80 p-1" role="meter" aria-valuenow={Math.round(bidik.pow * 100)} aria-valuemin="0" aria-valuemax="100" aria-label="Tenaga"><div class="h-3 rounded-full" style="width:{Math.max(4, bidik.pow * 100)}%;background:hsl({(1 - bidik.pow) * 120} 90% 55%)"></div></div>
              <span class="tanda">{bidik.pow ? `Tenaga ${Math.round(bidik.pow * 100)}%` : 'Lepas untuk batal'}</span>
            {:else if status}<p class="max-w-md rounded-2xl bg-ink/80 px-3 py-1.5 text-center text-xs font-semibold sm:text-sm">{status}</p>{/if}
          </div>
          <div class="pointer-events-auto flex w-16 shrink-0 flex-col items-end gap-1.5">
            {#if v.items && meP}
              {#each tas as it, i (it + i)}
                <button type="button" class="pop item" disabled={!bolehPakai(it)} onclick={() => pakai(i)} title="{ITEM[it][0]}: {ITEM[it][1]} ({'ER'[i]})" aria-label="Pakai {ITEM[it][0]}">
                  <img src={ART[it]} alt="" class="size-8" /><span>{ITEM[it][0]}</span>
                </button>
              {/each}
            {/if}
          </div>
        </div>
      {/if}

      {#if daftar && v.phase === 'play'}
        <div class="pop absolute inset-x-2 top-14 max-h-[75%] overflow-y-auto rounded-2xl border-2 border-line bg-[#1c1140]/95 p-3 sm:left-auto sm:w-[26rem]">{@render kartuSkor()}</div>
      {/if}

      {#if v.phase !== 'play'}
        <div class="pop absolute left-1/2 top-1/2 max-h-[82%] w-[min(94%,30rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border-4 border-ink bg-ink/90 p-4 shadow-2xl">
          {#if v.phase === 'over'}
            <p class="text-center text-4xl short:hidden">🏆</p>
            <p class="mb-3 text-center text-xl font-black">{v.teams ? `${teamName(winners[0]?.team)} menang!` : `${winners.map((p) => p.name).join(' & ')} menang!`}</p>
            {#each board as p, i (p.id)}
              <div class="flex items-center gap-2 py-0.5 text-sm"><span class="w-5 text-right text-muted">{i + 1}</span>{@render bola(p)}{#if v.teams}<TeamTag t={p.team} />{/if}<span class="flex-1 truncate">{avatarOf(p.id)} {p.name}</span><span class="text-xs text-muted">{beda(p)}</span><span class="w-8 text-right font-bold tabular-nums text-amber-300">{p.total}</span></div>
            {/each}
            <Lagi />
            {#if full}<button type="button" class="tool mx-auto mt-2 !flex" onclick={toggleFs}>Keluar layar penuh</button>{/if}
          {:else}
            <p class="mb-2 text-center text-lg font-black">{v.map.name} selesai · Par {par}</p>
            {#each holeRes as p (p.id)}
              {@const s = p.card.at(-1)}
              <div class="flex items-center gap-2 py-0.5 text-sm">{@render bola(p)}<span class="flex-1 truncate">{avatarOf(p.id)} {p.name}</span><span class="text-xs {p.sunk ? (s <= par ? 'text-emerald-300' : 'text-fg-2') : 'text-rose-300'}">{p.sunk ? kecil(s, par) : 'tidak masuk'}</span><span class="w-6 text-right font-bold tabular-nums">{s}</span><span class="w-8 text-right text-xs tabular-nums text-amber-300">{p.total}</span></div>
            {/each}
            <p class="mt-2 text-center text-xs text-muted">{v.hole >= v.holes ? 'Hasil akhir sebentar lagi…' : status} {sisa}</p>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted">
    <Rules title="Aturan" compact>
      <ul class="list-disc space-y-1 pl-4">
        <li>Semua memukul bersamaan, tidak bergiliran. {v.tabrak ? 'Bola lawan yang sedang diam bisa kamu senggol, bahkan sampai jatuh atau malah masuk lubang.' : 'Bola saling tembus.'}</li>
        <li>Tarik dari bolamu ke belakang lalu lepas: makin jauh tarikan, makin kencang. Seret di tempat lain untuk memutar kamera, cubit atau roda mouse untuk mendekat.</li>
        <li>Papan ketik: panah memutar kamera, tahan <b>spasi</b> untuk mengisi tenaga searah pandangan, <b>M</b> peta, <b>C</b> hadap lubang, <b>E</b> dan <b>R</b> pakai item.</li>
        <li>Masukkan bola dengan pukulan sesedikit mungkin. Terlalu kencang, bolanya melompati lubang.</li>
        <li>Jatuh, kecebur, atau kena benda tajam: +1 pukulan dan bola kembali ke tempat terakhir dipukul. Kalau karena disenggol lawan, tidak dihukum.</li>
        <li>Batas {v.max} pukulan per lubang. Kalau waktu habis atau batas tercapai, skor lubang itu minimal par + 3. Setelah setengah pemain selesai, sisa waktu dipendekkan.</li>
        {#if v.items}<li>Lewati kotak <b>?</b> untuk dapat item acak. Kamu bisa menyimpan 2 item, dan tidak ada yang berulang sebelum ke-16 jenisnya pernah kamu dapat. Kotaknya muncul lagi setelah 9 detik.</li>{/if}
        <li>Total pukulan paling sedikit setelah {v.holes} lubang menang.{v.teams ? ' Mode tim: total pukulan seluruh anggota tim dijumlahkan.' : ''}</li>
      </ul>
    </Rules>
    <span class="pointer-coarse:hidden"><b>F</b> layar penuh · <b>M</b> peta · <b>C</b> hadap lubang</span>
  </div>

  <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
    <div class="card min-w-0 !p-4"><h3 class="mb-2 font-bold">Papan skor</h3>{@render kartuSkor()}</div>
    <div class="card !p-4"><h3 class="mb-2 font-bold">Riwayat</h3><ul class="flex h-40 flex-col gap-1 overflow-y-auto text-sm">{#each v.log as l, i (l + i)}<li class={i ? 'text-muted' : ''}>{l}</li>{/each}</ul></div>
  </div>
</div>

<style>
  .stage { background: #12352a; -webkit-touch-callout: none; user-select: none; }
  .stage:focus-visible { box-shadow: 0 0 0 3px #ffc928; }
  .tanda, .tool { display: inline-flex; align-items: center; white-space: nowrap; border-radius: 0.7rem; background: rgb(27 20 48 / 0.82); padding: 0.2rem 0.6rem; font-size: 0.78rem; font-weight: 700; }
  .tool { min-height: 2.2rem; }
  @media (max-width: 480px) { .tool { padding-inline: 0.45rem; font-size: 0.74rem; } }
  .tool:hover, .tool[aria-pressed='true'], .tool[aria-expanded='true'] { background: #4b2f8f; }
  .jam { font-size: 1rem; font-variant-numeric: tabular-nums; }
  .gawat { background: #e11d48; }
  .item { display: flex; width: 4rem; min-height: 3.6rem; flex-direction: column; align-items: center; justify-content: center; gap: 0.1rem; padding: 0.25rem 0.15rem; border-radius: 1rem; border: 2px solid #ffc928; background: rgb(27 20 48 / 0.88); font-size: 0.62rem; font-weight: 700; line-height: 1.05; text-align: center; }
  .item:disabled { opacity: 0.5; }
</style>
