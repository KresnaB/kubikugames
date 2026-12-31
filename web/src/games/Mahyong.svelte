<script module>
  // daftar faan untuk panduan (sama dengan src/games/mahyong.rs); contoh = kode ubin
  const FAAN = [
    ['Tanpa bunga', 1], ['Bunga / musim kursi sendiri', 1], ['Empat bunga atau empat musim', 2], ['Ambil sendiri', 1], ['Tangan tertutup', 1], ['Ubin terakhir', 1], ['Merampok kong', 1],
    ['Menang dari ubin pengganti kong', 2], ['Kong beruntun', 8], ['Pung naga, angin kursi, atau angin ronde', 1], ['Semua chow', 1, [1, 2, 3, 12, 13, 14, 20, 21, 22, 23, 24, 25, 8, 8]], ['Hanya ujung dan kehormatan', 1],
    ['Semua pung', 3, [2, 2, 2, 13, 13, 13, 22, 22, 22, 29, 29, 29, 6, 6]], ['Satu jenis campur kehormatan', 3, [9, 10, 11, 13, 14, 15, 16, 16, 16, 31, 31, 31, 28, 28]], ['Tujuh pasang', 4, [1, 1, 4, 4, 11, 11, 15, 15, 20, 20, 24, 24, 33, 33]],
    ['Tiga naga kecil', 5, [31, 31, 31, 32, 32, 32, 33, 33, 3, 4, 5, 12, 13, 14]], ['Empat angin kecil', 6], ['Satu jenis murni', 7, [18, 18, 18, 19, 20, 21, 22, 23, 24, 25, 25, 25, 26, 26]], ['Tiga naga besar', 8, [31, 31, 31, 32, 32, 32, 33, 33, 33, 5, 6, 7, 10, 10]],
    ['Batas: tiga belas yatim', 10, [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 33]], ['Batas: sembilan gerbang, empat pung tertutup, empat angin besar, empat kong, semua kehormatan, semua ujung, tangan surga, tangan bumi', 10],
  ]
  const POIN = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128]
  const AKSI = { chow: 'Chow!', pung: 'Pung!', kong: 'Kong!', menang: 'Mahyong!' }
</script>

<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf } from '../lib/net.svelte.js'
  import { msfx, preloadMahyong } from './mahyongSound.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let saya = $derived(v.players.findIndex((p) => p.id === me))
  let kursi = $derived(v.players.map((p, i) => ({ ...p, i, sisi: (i - Math.max(0, saya) + 4) % 4 })))
  let hak = $derived(v.hak ?? null)
  let giliranku = $derived(v.phase === 'turn' && v.cur === me)
  let hasil = $derived(v.phase === 'show' || v.phase === 'over' ? v.hasil : null)
  const ANGIN = ['Timur', 'Selatan', 'Barat', 'Utara']

  let stageEl = $state(), canvasEl = $state(), engine = null, mod = $state.raw(null)
  let siap3d = $state(false), galat = $state('')
  let isFs = $state(false), pseudoFs = $state(false), full = $derived(isFs || pseudoFs)
  let jangkar = $state.raw([]), atasTangan = $state(78), tegak = $state(false)
  let pilih = $state(null) // jenis ubin yang sedang diangkat
  const LS = 'kubiku:mahyong'
  let sudut = $state(true)
  try { sudut = localStorage.getItem(LS) !== '0' } catch {}
  const img = (k) => mod?.ubinURL(k, sudut)
  const nama = (k) => mod?.NAMA[k] ?? ''

  // ---------- mesin ----------
  onMount(() => {
    preloadMahyong()
    // jari di atas ubin = main, bukan menggulir halaman (pointerdown sudah lebih dulu mengisi `tekan`)
    canvasEl.addEventListener('touchstart', (e) => { if (tekan) e.preventDefault() }, { passive: false })
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./mahyongEngine.js')
        if (gone) return
        engine = new m.MahyongEngine(canvasEl, {
          sfx: msfx,
          pilih: (k) => (pilih = k),
          buang: (k) => { if (giliranku) act({ a: 'buang', u: k }) },
          jangkar: (l, atas, tg) => { jangkar = l; atasTangan = atas; tegak = tg },
        }, { sudut })
        await engine.init()
        if (gone) return engine?.dispose()
        mod = m
        if (import.meta.env.DEV) window.__mj = engine // untuk skrip uji
        siap3d = true
        ro = new ResizeObserver(() => engine?.resize())
        ro.observe(stageEl)
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null }
  })
  onDestroy(() => { clearTimeout(tSeru); clearTimeout(tHasil); if (document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {}) })
  $effect(() => { if (!siap3d) return; const x = v, s = saya; untrack(() => engine.set(x, s)) })

  // ---------- seruan, bunyi, dan layar hasil ----------
  let seru = $state(null), tSeru, tHasil, nSeru = null, tampilHasil = $state(false), phLama = null, klaimLama = false
  $effect(() => {
    const a = v.aksi, ph = v.phase
    untrack(() => {
      if (nSeru !== null && a && a.n !== nSeru && AKSI[a.k]) {
        seru = { n: a.n, teks: AKSI[a.k], sisi: (a.s - Math.max(0, saya) + 4) % 4, menang: a.k === 'menang' }
        clearTimeout(tSeru); tSeru = setTimeout(() => (seru = null), a.k === 'menang' ? 2200 : 1300)
      }
      nSeru = a?.n ?? nSeru ?? 0
      if (ph !== phLama) {
        clearTimeout(tHasil)
        if (ph === 'show') {
          // biarkan ubin rebah dulu, baru lembar nilainya
          if (phLama) { msfx(v.hasil.menang == null ? 'seri' : 'menang'); tHasil = setTimeout(() => { tampilHasil = true; if (v.hasil?.menang != null) msfx('koin') }, v.hasil.menang == null ? 1400 : 2600) } else tampilHasil = true
        } else tampilHasil = ph === 'over'
        phLama = ph
      }
    })
  })
  $effect(() => { const k = v.phase === 'claim' && !!hak; if (k && !klaimLama) msfx('giliran'); klaimLama = k })

  // ---------- waktu ----------
  let sisa = $state(0)
  $effect(() => {
    const end = performance.now() + v.left_ms, tot = v.total_ms
    if (!tot) { sisa = 0; return }
    const f = () => (sisa = Math.max(0, end - performance.now()))
    f()
    const t = setInterval(f, 200)
    return () => clearInterval(t)
  })
  let detik = $derived(Math.ceil(sisa / 1000)), frak = $derived(v.total_ms ? sisa / v.total_ms : 0)

  // ---------- kendali ----------
  const sentuh = (e) => e.pointerType !== 'mouse'
  let tekan = null, zum = $state(false)
  function down(e) {
    if (!engine || (e.pointerType === 'mouse' && e.button)) return
    const u = engine.kena(e.clientX, e.clientY)
    tekan = u && { u, y: e.clientY, sama: engine.pilih === u }
    if (sentuh(e)) { engine.setPilih(u); if (u) canvasEl.setPointerCapture?.(e.pointerId) }
  }
  function move(e) { if (engine && !sentuh(e) && v.phase !== 'show') { const u = engine.kena(e.clientX, e.clientY); engine.setPilih(u); canvasEl.style.cursor = u && giliranku ? 'pointer' : '' } }
  function up(e) {
    const t = tekan
    tekan = null
    if (!engine) return
    if (!t) { if (engine.kena(e.clientX, e.clientY) === null) zum = engine.zum = !engine.zum; return }
    const u = engine.kena(e.clientX, e.clientY), geser = t.y - e.clientY > 40
    // mouse: klik = buang. Sentuh: ketuk dua kali pada ubin yang sama, atau geser ke atas.
    if (giliranku && (geser || (u === t.u && (!sentuh(e) || t.sama)))) engine.buang(t.u)
  }
  const kirim = (o) => { msfx('giliran'); act(o) }
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return
    const k = e.key.toLowerCase()
    if (k === 'arrowleft') engine?.geserPilih(-1)
    else if (k === 'arrowright') engine?.geserPilih(1)
    else if (k === 'enter' || k === 'arrowup') { if (g === 'BUTTON' || !giliranku) return; engine?.buang() }
    else if (k === 'm' && hak?.menang) kirim({ a: 'menang' })
    else if (k === 'p' && hak?.pung) kirim({ a: 'pung' })
    else if (k === 'k' && hak?.kong?.length) kirim({ a: 'kong', u: hak.kong[0] })
    else if (k === 'c' && hak?.chow?.length) kirim({ a: 'chow', u: hak.chow[0] })
    else if (k === 'l' && v.phase === 'claim' && hak) kirim({ a: 'lewat' })
    else if (k === 'z') zum = engine.zum = !zum
    else if (k === 'f') toggleFs()
    else return
    e.preventDefault()
  }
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
  function onFsChange() { isFs = document.fullscreenElement === stageEl || document.webkitFullscreenElement === stageEl; if (!isFs) pseudoFs = false }
  function gantiSudut() { sudut = !sudut; engine?.setSudut(sudut); try { localStorage.setItem(LS, sudut ? '1' : '0') } catch {} }

  // ---------- bantuan: menunggu ubin apa ----------
  let tunggu = $derived(giliranku ? (pilih !== null ? v.siap?.[pilih] : null) : v.tunggu)
  let bisaSiap = $derived(giliranku && v.siap && pilih === null ? Object.keys(v.siap).map(Number) : [])
  let kurang = $derived(v.lengkap !== undefined && !hak?.menang ? v.lengkap : null)
  // tangan pemenang untuk lembar hasil: ubin kemenangan dipisah
  let tanganHasil = $derived.by(() => {
    if (hasil?.menang == null) return null
    const p = v.players[hasil.menang], t = [...(p.tangan ?? [])]
    t.splice(t.indexOf(hasil.t), 1)
    return { t, melds: p.melds.map((m) => (m.k === 'chow' ? [m.t, m.t + 1, m.t + 2] : Array(m.k === 'kong' ? 4 : 3).fill(m.t))), bunga: p.bunga }
  })
  let klasemen = $derived([...v.players].sort((a, b) => b.score - a.score))
  let sudahSiap = $derived(saya >= 0 && v.players[saya].siap)
  const tanda = (n) => (n > 0 ? '+' : '') + n
  const letak = (s) => { const [x, y] = jangkar[s] ?? [50, 50]; return `left:${Math.min(92, Math.max(8, x))}%;top:${Math.min(94, Math.max(14, y))}%` }
  // papan nama: di luar tepi meja; di layar tegak ketiga lawan berjajar di atas supaya tidak menutupi ubin
  const letakNama = (s) => {
    if (!s) return `left:.6rem;bottom:${100 - atasTangan + (tegak ? 1.5 : 4.5)}%`
    if (tegak) return `top:${full ? 'max(3.2rem,calc(env(safe-area-inset-top) + 2.6rem))' : '3rem'};${s === 3 ? 'left:.4rem' : s === 1 ? 'right:.4rem' : 'left:50%;transform:translateX(-50%)'}`
    const [x, y] = jangkar[s] ?? [50, 50]
    return s === 2 ? `left:50%;top:.5rem;transform:translateX(-50%)` : `${s === 3 ? 'right' : 'left'}:min(${s === 3 ? 100 - x : x}%, calc(100% - 7.6rem));top:${y}%;transform:translateY(-50%)`
  }
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onfullscreenchange={onFsChange} onwebkitfullscreenchange={onFsChange} />

{#snippet ubin(k, cls = 'w-7')}<img src={img(k)} alt={nama(k)} title={nama(k)} class="ubin {cls}" draggable="false" />{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark"
    class="stage overflow-hidden text-white select-none {full ? 'fixed inset-0 z-50 h-dvh w-screen' : 'relative aspect-[9/15.5] max-h-[calc(100dvh-1rem)] w-full rounded-[1.25rem] border-[1.5px] border-line sm:aspect-[16/10]'}">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (tekan = null)} onpointerleave={(e) => !sentuh(e) && engine?.setPilih(null)}
      aria-label="Meja mahyong. Panah kiri dan kanan memilih ubin, Enter membuang."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#0d2422] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menata meja…'}</p></div>
    {:else}
      <!-- papan atas -->
      <div class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-3" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="flex gap-1.5">
          <span class="chip" title="Angin ronde dan nomor bandar">{v.ronde}{#if v.lanjut}<span class="opacity-70">+{v.lanjut}</span>{/if}</span>
          <span class="chip tabular-nums" title="Ubin tersisa di tembok">{v.sisa} ubin</span>
          <span class="chip" title="Faan minimum untuk menang">min. {v.min} faan</span>
        </div>
        <div class="pointer-events-auto flex gap-1.5">
          <button type="button" class="tool" aria-pressed={sudut} onclick={gantiSudut} title="Angka kecil di sudut ubin" aria-label="Angka di sudut ubin">{sudut ? '1 2 3' : 'Polos'}</button>
          <button type="button" class="tool" onclick={toggleFs} title="Layar penuh (F)">{full ? 'Keluar' : 'Penuh'}</button>
        </div>
      </div>

      <!-- nama pemain -->
      {#each kursi as p (p.id)}
        <div class="nama" class:giliran={v.phase === 'turn' && v.giliran === p.i} style={letakNama(p.sisi)}>
          <span class="text-lg leading-none">{avatarOf(p.id)}</span>
          <span class="min-w-0">
            <span class="flex items-baseline gap-1"><b class="block truncate text-xs leading-tight {p.otomatis ? 'max-w-14' : 'max-w-24'}">{p.i === saya ? 'Kamu' : p.name}</b>{#if p.otomatis}<span class="text-[10px] text-[#ffb27a]" title="Dimainkan otomatis">otomatis</span>{/if}</span>
            <span class="flex items-center gap-1 text-[11px] leading-tight tabular-nums"><span class="angin" class:bandar={p.i === v.bandar} title={p.i === v.bandar ? 'Bandar' : ''}>{ANGIN[p.angin]}</span>{p.score}</span>
          </span>
        </div>
      {/each}

      {#if seru}{#key seru.n}<div class="seru" class:menang={seru.menang} style={seru.sisi ? letak(seru.sisi) : `left:50%;top:${atasTangan - 27}%`} role="status">{seru.teks}</div>{/key}{/if}

      <!-- pilihan aksi -->
      {#if saya >= 0 && v.phase !== 'show' && v.phase !== 'over'}
        <div class="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1.5 px-2" style="bottom:{100 - atasTangan + 1.5}%">
          {#if v.phase === 'claim' && v.terakhir && hak}
            <div class="chip gap-2 whitespace-normal py-1">{@render ubin(v.terakhir.t, 'w-8')}<span>{v.players[v.terakhir.s].name} {v.terakhir.rampok ? 'menambah kong' : 'membuang'} <b>{nama(v.terakhir.t)}</b></span></div>
          {/if}
          {#if tunggu?.length}
            <div class="chip max-w-full flex-wrap justify-center gap-x-2 gap-y-1 py-1"><span class="text-[#9ff2cf]">Menunggu</span>
              {#each tunggu as [k, n, f] (k)}<span class="flex items-center gap-1" class:opacity-45={!n || f < v.min}>{@render ubin(k, 'w-5')}<span class="text-[11px] leading-none tabular-nums">sisa {n}<br /><span class={f < v.min ? 'text-[#ffb27a]' : 'opacity-70'}>{f} faan</span></span></span>{/each}
            </div>
          {:else if bisaSiap.length}
            <div class="chip gap-1.5 py-1"><span class="text-[#9ff2cf]">Siap menang kalau membuang</span>{#each bisaSiap.slice(0, 6) as k (k)}{@render ubin(k, 'w-5')}{/each}</div>
          {/if}
          {#if kurang !== null}<div class="chip text-[#ffb27a]">Tangan lengkap, tapi baru {kurang} faan (minimal {v.min})</div>{/if}
          {#if hak && (v.phase === 'claim' || hak.menang || hak.kong?.length)}
            <div class="pointer-events-auto flex flex-wrap items-stretch justify-center gap-1.5">
              {#if hak.menang}<button type="button" class="aksi menang" onclick={() => kirim({ a: 'menang' })}>Menang</button>{/if}
              {#each hak.kong ?? [] as k (k)}<button type="button" class="aksi" onclick={() => kirim({ a: 'kong', u: k })}>Kong{@render ubin(k, 'w-5')}</button>{/each}
              {#if hak.pung}<button type="button" class="aksi" onclick={() => kirim({ a: 'pung' })}>Pung</button>{/if}
              {#each hak.chow ?? [] as a (a)}<button type="button" class="aksi" onclick={() => kirim({ a: 'chow', u: a })}>Chow<span class="flex gap-px">{#each [a, a + 1, a + 2] as k (k)}{@render ubin(k, k === v.terakhir?.t ? 'w-5 baru' : 'w-5')}{/each}</span></button>{/each}
              {#if v.phase === 'claim'}<button type="button" class="aksi lewat" onclick={() => kirim({ a: 'lewat' })}>Lewat</button>{/if}
            </div>
          {/if}
          {#if giliranku || (v.phase === 'claim' && hak)}
            <div class="flex items-center gap-2 {tegak ? 'mr-1 h-9 w-44 self-end' : 'w-60'}" role="timer" aria-label="Sisa waktu {detik} detik">
              <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-black/45"><span class="block h-full rounded-full {frak < 0.3 ? 'bg-[#ff6b5e]' : 'bg-[#ffd23d]'}" style="width:{frak * 100}%"></span></span>
              <b class="rounded-md bg-black/60 px-1.5 text-sm tabular-nums">{detik}</b>
            </div>
          {/if}
        </div>
      {/if}
      {#if saya < 0 && v.phase !== 'over'}<span class="chip absolute bottom-2 left-1/2 -translate-x-1/2">Kamu menonton</span>{/if}

      <!-- lembar hasil -->
      {#if tampilHasil && hasil}
        <div class="absolute inset-0 flex overflow-y-auto bg-black/45 p-2 sm:p-4">
          <div class="lembar pop">
            {#if v.phase === 'over'}
              <h2 class="font-display text-2xl font-bold text-[#ffd23d]">{klasemen[0].id === me ? 'Kamu juara meja!' : `${klasemen[0].name} juara meja!`}</h2>
              <ol class="flex w-full flex-col gap-1.5">
                {#each klasemen as p, i (p.id)}<li class="flex items-center gap-2 rounded-xl px-3 py-1.5 text-left {i ? 'bg-white/8' : 'bg-[#ffd23d]/20 ring-2 ring-[#ffd23d]'}"><b class="w-5">{i + 1}</b><span class="text-xl">{avatarOf(p.id)}</span><span class="flex-1 truncate font-bold">{p.name}</span><b class="tabular-nums">{p.score}</b></li>{/each}
              </ol>
            {/if}
            {#if hasil.menang == null && v.phase === 'show'}
              <h2 class="font-display text-2xl font-bold">Seri</h2><p class="text-sm text-white/80">Tembok habis tanpa pemenang. Bandar tetap.</p>
            {:else if hasil.menang != null}
              {#if v.phase === 'show'}<h2 class="font-display text-xl font-bold sm:text-2xl"><span class="text-[#ffd23d]">{v.players[hasil.menang].name}</span> menang{hasil.dari == null ? ' ambil sendiri' : ''}</h2>
              {:else}<p class="text-xs text-white/70">Tangan terakhir: {v.players[hasil.menang].name}</p>{/if}
              {#if tanganHasil}
                <div class="flex flex-wrap items-end justify-center gap-x-2 gap-y-1">
                  {#each tanganHasil.melds as m, i (i)}<span class="flex gap-px">{#each m as k, j (j)}{@render ubin(k, 'w-[1.45rem] sm:w-8')}{/each}</span>{/each}
                  <span class="flex flex-wrap gap-px">{#each tanganHasil.t as k, j (j)}{@render ubin(k, 'w-[1.45rem] sm:w-8')}{/each}</span>
                  <span>{@render ubin(hasil.t, 'w-[1.45rem] sm:w-8 baru')}</span>
                </div>
              {/if}
              <ul class="grid w-full gap-x-4 text-sm sm:grid-cols-2">{#each hasil.pola as [n, f] (n)}<li class="flex justify-between gap-3 border-b border-white/12 py-0.5"><span>{n}</span><b class="tabular-nums">{f}</b></li>{/each}</ul>
              <p class="font-display text-lg font-bold">{hasil.pola.length ? `${hasil.fan} faan${hasil.fan >= 10 ? ' (batas)' : ''}` : 'Tangan ayam, 0 faan'} · <span class="text-[#ffd23d]">{hasil.poin} poin</span></p>
            {/if}
            {#if v.phase === 'show'}
              <ul class="grid w-full grid-cols-4 gap-1.5">{#each kursi as p (p.id)}<li class="rounded-xl bg-white/8 px-1 py-1 text-center"><span class="block truncate text-xs">{p.name}</span><b class="tabular-nums {hasil.delta[p.i] > 0 ? 'text-[#7dffa8]' : hasil.delta[p.i] < 0 ? 'text-[#ff9a8a]' : 'text-white/60'}">{tanda(hasil.delta[p.i])}</b><span class="block text-[11px] tabular-nums text-white/70">{p.score}</span></li>{/each}</ul>
              {#if saya >= 0}<button type="button" class="go" disabled={sudahSiap} onclick={() => kirim({ a: 'lanjut' })}>{sudahSiap ? `Menunggu yang lain (${detik})` : `Lanjut (${detik})`}</button>{:else}<p class="text-sm">Lanjut dalam {detik} detik</p>{/if}
            {:else}<div class="self-center"><Lagi /></div>{#if full}<button type="button" class="go" onclick={toggleFs}>Keluar layar penuh</button>{/if}{/if}
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline">Ketuk ubin untuk mengangkat, ketuk lagi atau geser ke atas untuk membuang. Ketuk meja untuk memperbesar buangan.</span>
    <span class="pointer-coarse:hidden"><b>Klik ubin</b> atau <b>← →</b> lalu <b>Enter</b> membuang · <b>C</b> chow · <b>P</b> pung · <b>K</b> kong · <b>M</b> menang · <b>L</b> lewat · <b>Z</b> atau klik meja memperbesar · <b>F</b> layar penuh</span>
  </p>

  <Rules title="Cara main dan daftar faan">
    <ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.mahyong.how as h (h)}<li>{h}</li>{/each}</ul>
    <h3 class="mt-4 font-display font-semibold">Nilai tangan</h3>
    <ul class="mt-1 flex flex-col">
      {#each FAAN as [n, f, c] (n)}<li class="flex items-center gap-3 border-b border-line py-1.5 text-sm"><b class="w-6 shrink-0 text-right tabular-nums">{f}</b><span class="min-w-0 flex-1">{n}{#if c && mod}<span class="mt-1 flex flex-wrap gap-px">{#each c as k, i (i)}{@render ubin(k, 'w-5')}{/each}</span>{/if}</span></li>{/each}
    </ul>
    <h3 class="mt-4 font-display font-semibold">Faan ke poin</h3>
    <p class="mt-1 text-sm tabular-nums">{POIN.map((p, i) => `${i} faan = ${p}`).join(' · ')}. Menang dari buangan: pembuang membayar semuanya. Ambil sendiri: tiap lawan membayar separuh.</p>
  </Rules>
</div>

<style>
  .stage { touch-action: manipulation; background: #0d2422; -webkit-touch-callout: none; }
  .stage canvas { touch-action: pan-y; outline: none; }
  .chip { display: inline-flex; white-space: nowrap; align-items: center; gap: 0.35rem; border-radius: 0.7rem; background: rgb(8 24 23 / 0.82); padding: 0.2rem 0.6rem; font-size: 0.78rem; font-weight: 700; }
  .tool { min-height: 2.1rem; border-radius: 0.7rem; background: rgb(8 24 23 / 0.82); padding: 0.25rem 0.65rem; font-size: 0.75rem; font-weight: 700; }
  .tool:hover { background: #12433d; }
  .ubin { display: inline-block; height: auto; border-radius: 12%; box-shadow: 0 0.12em 0 #0f8f6a, 0 0.2em 0.35em rgb(0 0 0 / 0.45); }
  .ubin:global(.baru) { outline: 2px solid #ffd23d; }
  .nama { position: absolute; display: flex; align-items: center; gap: 0.4rem; border-radius: 0.9rem; border: 2px solid transparent; background: rgb(8 24 23 / 0.82); padding: 0.25rem 0.6rem 0.25rem 0.4rem; pointer-events: none; transition: border-color 0.2s; }
  .nama.giliran { border-color: #ffd23d; }
  .angin { border-radius: 0.35rem; background: rgb(255 255 255 / 0.16); padding: 0 0.3rem; font-weight: 700; }
  .angin.bandar { background: #d9372c; }
  .aksi { display: flex; min-height: 2.75rem; align-items: center; gap: 0.45rem; border-radius: 0.9rem; border: 2px solid rgb(255 255 255 / 0.25); background: #12665a; padding: 0.3rem 0.9rem; font-family: var(--font-display); font-size: 1rem; font-weight: 700; box-shadow: 0 3px 10px rgb(0 0 0 / 0.4); }
  .aksi:hover { background: #17806f; }
  .aksi.menang { background: #d9372c; border-color: #ffd23d; font-size: 1.15rem; }
  .aksi.menang:hover { background: #ee4a3d; }
  .aksi.lewat { background: rgb(8 24 23 / 0.9); }
  .seru { position: absolute; transform: translate(-50%, -50%); font-family: var(--font-display); font-size: clamp(1.8rem, 6cqw, 3.4rem); font-weight: 700; color: #ffd23d; -webkit-text-stroke: 0.14em #3a0d08; paint-order: stroke fill; pointer-events: none; animation: seru 0.35s cubic-bezier(0.2, 1.6, 0.5, 1); }
  .seru.menang { left: 50% !important; top: 42% !important; font-size: clamp(2.6rem, 11cqw, 6rem); }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 34rem; flex-direction: column; align-items: center; gap: 0.7rem; border-radius: 1.4rem; border: 2px solid rgb(255 210 61 / 0.55); background: #0f302c; padding: 1rem; text-align: center; }
  .go { min-height: 2.75rem; border-radius: 0.9rem; background: #ffd23d; padding: 0.4rem 1.6rem; font-family: var(--font-display); font-weight: 700; color: #1c1405; }
  .go:hover:not(:disabled) { background: #ffe27a; }
  .go:disabled { opacity: 0.65; }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes seru { from { transform: translate(-50%, -50%) scale(0.3); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop, .seru { animation: none; } }
</style>
