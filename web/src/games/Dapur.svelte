<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf, nameOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import { dapurLatar, dsfx, preloadDapur } from './dapurSound.js'
  import { langkah, NAMA } from './dapurAturan.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let aku = $derived(v.players.find((p) => p.id === me))
  let full = $derived(layar.penuh)
  const nama = (id) => (id === me ? 'Kamu' : nameOf(id))
  const SAPA = ['Ayo, cepat!', 'Minta bahan!', 'Butuh piring!', 'Tolong cuci piring!', 'Api, api!', 'Mantap!']
  const ALAT = { T: 'potong', K: 'rebus', W: 'goreng', B: 'bakar' }
  const AWAS = { kereta: 'Kereta datang!', lampu: 'Listriknya mau padam', jembatan: 'Jembatannya mau putus!', oleng: 'Ombak besar!', percik: 'Percikan lahar, siapkan pemadam!' }

  let stageEl = $state(), canvasEl = $state(), atasEl = $state(), bawahEl = $state(), engine = null, mod = $state.raw(null), bahan = $state.raw(null)
  let siap3d = $state(false), galat = $state('')
  let tombol = $state({ ambil: '', kerja: '', lempar: false })
  let sentuh = $state(matchMedia('(pointer: coarse)').matches)
  let buka = $state('') // panel yang terbuka: 'resep' | 'koki' | 'sapa'

  // ---------- mesin ----------
  onMount(() => {
    preloadDapur()
    let gone = false, ro
    ;(async () => {
      try {
        const [m, b] = await Promise.all([import('./dapurEngine.js'), import('./dapurBahan.js'), document.fonts?.load?.('700 20px Fredoka').catch(() => {})])
        if (gone) return
        bahan = b; mod = m
        engine = new m.DapurEngine(canvasEl, { kirim: (a) => act(a), sfx: dsfx, latar: dapurLatar, tombol: (t) => (tombol = t), getar: (p) => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(p) })
        await engine.init($state.snapshot(v), me)
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV || navigator.webdriver) window.__dapur = engine // untuk skrip uji
        siap3d = true
        const k = +localStorage.getItem('kubiku:koki'); if (localStorage.getItem('kubiku:koki') !== null && k >= 0 && aku && aku.koki !== k) act({ a: 'koki', k })
        ro = new ResizeObserver(() => { engine?.resize(); ukur() }); ro.observe(stageEl)
      } catch (e) { galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'; console.error(e) }
    })()
    return () => { gone = true; ro?.disconnect(); engine?.dispose(); engine = null; dapurLatar(0, 0) }
  })
  $effect(() => { const s = $state.snapshot(v), id = me; untrack(() => siap3d && engine?.set(s, id)) })

  // ruang yang dipakai tampilan di atas dan di bawah, supaya dapurnya tidak tertutup
  function ukur() {
    if (!engine || !stageEl || !atasEl) return
    const w = stageEl.clientWidth, h = stageEl.clientHeight, lebar = w > h * 0.86
    stageEl.style.setProperty('--atas', atasEl.offsetHeight + 'px')
    engine.setTepi({ atas: atasEl.offsetHeight + 6, bawah: sentuh ? (lebar ? 10 : 150) : (bawahEl?.offsetHeight ?? 0) + 14, kiri: 10, kanan: sentuh && lebar ? 178 : 10 })
  }
  $effect(() => { v.pesanan.length; v.phase; sentuh; full; siap3d; atasEl; bawahEl; untrack(() => requestAnimationFrame(ukur)) })

  // ---------- kabar ----------
  let kabar = $state(null), nk = 0
  const umumkan = (teks, warna = '#ffd23d') => (kabar = { teks, warna, n: ++nk })
  let lompat = $state(0) // uang baru bertambah
  onDestroy(onEv((e) => {
    if (e.k === 'd') return siap3d && engine?.snap(e)
    if (siap3d) engine?.ev(e)
    if (e.k === 'awas') umumkan(AWAS[e.apa] ?? '', '#ff6a3d')
    else if (e.k === 'pergi') umumkan('Pembelinya pergi, uang berkurang Rp4 rb', '#ff6a5f')
    else if (e.k === 'saji') { lompat++; if (e.kombo > 1) umumkan(`${e.kombo} pesanan berurutan! Tip Rp${e.tip} rb`, '#3ecf6a') }
    else if (e.k === 'kucing' && e.apa === 'datang') umumkan('Kucing datang! Dekati untuk mengusirnya')
    else if (e.k === 'kucing' && e.apa === 'curi') umumkan(`Kucing mencuri ${NAMA[e.b] ?? 'makanan'}!`, '#ff6a5f')
    else if (e.k === 'api') umumkan('Kebakaran! Ambil alat pemadam', '#ff3b2a')
    else if (e.k === 'mulai') { dsfx('mulai'); buka = ''; umumkan('Dapur buka!', '#3ecf6a') }
    else if (e.k === 'tutup') buka = ''
  }))

  // ---------- waktu ----------
  let kini = $state(performance.now()), tiba = $state(performance.now())
  $effect(() => { v; tiba = performance.now(); kini = tiba })
  onMount(() => { const t = setInterval(() => (kini = performance.now()), 100); return () => clearInterval(t) })
  const sisa = (ms) => Math.max(0, ms - (kini - tiba))
  let jam = $derived(Math.ceil(sisa(v.left_ms) / 1000))
  let teksJam = $derived(`${Math.floor(jam / 60)}:${String(jam % 60).padStart(2, '0')}`)
  let dulu = 0
  $effect(() => { const j = jam, f = v.phase; untrack(() => { if (j !== dulu) { if (f === 'siap' && j > 0 && j <= 3) dsfx('hitung'); if (f === 'main' && j === 30 && dulu === 31) { dsfx('habis'); umumkan('30 detik lagi!') } if (f === 'main' && j > 0 && j <= 5) dsfx('hitung', 0.7) } dulu = j }) })

  // bintang di rekap dan layar akhir muncul satu per satu
  let bintang = $state(0)
  $effect(() => {
    const f = v.phase, h = v.hasil.at(-1); if (f !== 'rekap' && f !== 'over') { bintang = 0; return }
    const t = Array.from({ length: h?.bintang ?? 0 }, (_, i) => setTimeout(() => { bintang = i + 1; dsfx('bintang') }, 500 + i * 450))
    return () => t.forEach(clearTimeout)
  })
  $effect(() => { if (v.phase === 'over') untrack(() => sfx(v.bintang >= v.ronde_total ? 'win' : 'lose')) })

  // ---------- kendali ----------
  const ARAH = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }, tekan = new Set()
  function arah() { if (!engine) return; let x = 0, z = 0; for (const k of tekan) { x += ARAH[k][0]; z += ARAH[k][1] } const l = Math.hypot(x, z) || 1; engine.arah = { x: x / l, z: z / l } }
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]:not([data-dapur]),dialog[open]')) return
    const k = e.key.toLowerCase(), main = v.phase === 'main' && aku
    if (k === 'escape' && buka) buka = ''
    else if (k === 'f' && !e.repeat) layarPenuh()
    else if (k === 'm' && !e.repeat) buka = buka === 'resep' ? '' : 'resep'
    else if (k === 'k' && !e.repeat && aku) buka = buka === 'koki' ? '' : 'koki'
    else if (v.phase === 'over' || !aku) return
    else if (ARAH[k]) { sentuh = false; tekan.add(k); arah() }
    else if (k === ' ' || k === 'z') { if (g === 'BUTTON' && !main) return; if (!e.repeat) engine?.ambil() }
    else if (k === 'e' || k === 'x') { if (!e.repeat) engine?.kerja(true) }
    else if (k === 'shift' || k === 'c') { if (!e.repeat) engine?.lesat() }
    else if (/^[1-6]$/.test(k) && !e.repeat) act({ a: 'sapa', n: k - 1 })
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { const k = e.key.toLowerCase(); if (tekan.delete(k)) arah(); else if (k === 'e' || k === 'x') engine?.kerja(false) }
  function lupakan() { tekan.clear(); arah(); engine?.kerja(false); tuas = null }

  // tuas gerak muncul di tempat jari menyentuh
  let tuas = $state(null), pernah = $state(false)
  function turun(e) {
    if (e.pointerType === 'mouse') return
    sentuh = true
    if (tuas || !aku) return
    const r = stageEl.getBoundingClientRect(); canvasEl.setPointerCapture?.(e.pointerId)
    tuas = { id: e.pointerId, x0: e.clientX - r.left, y0: e.clientY - r.top, x: 0, y: 0 }
  }
  function geser(e) {
    if (e.pointerId !== tuas?.id) return
    const r = stageEl.getBoundingClientRect(), R = 46; let x = e.clientX - r.left - tuas.x0, y = e.clientY - r.top - tuas.y0; const l = Math.hypot(x, y)
    if (l > R * 1.5) { const k = (l - R * 1.5) / l; tuas.x0 += x * k; tuas.y0 += y * k; x *= 1 - k; y *= 1 - k } // tuasnya mengikuti jari yang menjauh
    if (l > R) pernah = true
    const m = Math.min(1, R / (Math.hypot(x, y) || 1)); tuas.x = x * m; tuas.y = y * m
    const u = Math.hypot(tuas.x, tuas.y) / R; if (engine) engine.arah = u < 0.18 ? { x: 0, z: 0 } : { x: (tuas.x / R / u) * Math.min(1, u * 1.25), z: (tuas.y / R / u) * Math.min(1, u * 1.25) }
  }
  function lepas(e) { if (e.pointerId === tuas?.id) { tuas = null; if (engine) engine.arah = { x: 0, z: 0 } } }
  const ketuk = (f) => (e) => { e.preventDefault(); if (e.pointerType !== 'mouse') sentuh = true; f(e) }

  // gamepad: tuas kiri, A ambil, X kerja, B lesat
  onMount(() => {
    let raf = 0, lama = [], aktif = false
    const baca = () => {
      const g = [...(navigator.getGamepads?.() ?? [])].find(Boolean); if (!g) { raf = 0; return }
      raf = requestAnimationFrame(baca); if (!engine || !aku) return
      const x = g.axes[0] ?? 0, z = g.axes[1] ?? 0, u = Math.hypot(x, z), b = g.buttons.map((t) => t.pressed)
      if (u > 0.2) { aktif = true; engine.arah = { x: x / Math.max(1, u), z: z / Math.max(1, u) } } else if (aktif) { aktif = false; engine.arah = { x: 0, z: 0 } }
      if (b[0] && !lama[0]) engine.ambil(); if (b[2] !== !!lama[2]) engine.kerja(b[2]); if (b[1] && !lama[1]) engine.lesat()
      lama = b
    }
    const mulai = () => { if (!raf) raf = requestAnimationFrame(baca) }
    addEventListener('gamepadconnected', mulai); mulai()
    return () => { removeEventListener('gamepadconnected', mulai); cancelAnimationFrame(raf) }
  })

  function pilihKoki(k) { act({ a: 'koki', k }); try { localStorage.setItem('kubiku:koki', k) } catch {} dsfx('ambil'); buka = '' }
  const ikon = (b) => bahan?.ikonBenda(b)
  const potret = (i) => bahan?.ikonBenda(`koki${i}`, mod.geoKoki(i, '#ff5a5f').badan, { putar: 0.35, dekat: 0.9 })
  let menu = $derived(v.menu.map((m) => ({ ...m, resep: m.isi.map((f) => ({ f, ...langkah(f) })) })))
  const menuOf = (id) => menu.find((m) => m.id === id)
  const bagian = (s) => (s > 0.5 ? '#3ecf6a' : s > 0.25 ? '#ffc21f' : '#ff4a3a')
  let batasBerikut = $derived(v.batas.find((b) => v.uang < b))

  // gelar lucu di layar akhir: tiap koki mendapat bidang yang paling banyak ia kerjakan dibanding yang lain
  const GELAR = { saji: ['Pelayan Kilat', 'pesanan disajikan'], masak: ['Juru Masak', 'masakan diangkat'], potong: ['Raja Talenan', 'bahan dipotong'], cuci: ['Pahlawan Piring', 'piring dicuci'], padam: ['Pemadam Kebakaran', 'api dipadamkan'], usir: ['Pawang Kucing', 'kucing diusir'], jatuh: ['Langganan Jatuh', 'kali jatuh'] }
  let gelar = $derived.by(() => {
    if (v.phase !== 'over') return []
    const jml = Object.fromEntries(Object.keys(GELAR).map((k) => [k, v.players.reduce((a, p) => a + p.jasa[k], 0) || 1]))
    const s = v.players.flatMap((p) => Object.keys(GELAR).map((k) => ({ p, k, n: p.jasa[k] / jml[k] + Math.min(p.jasa[k], 10) * 0.01 - (k === 'jatuh' ? 0.15 : 0) }))).filter((x) => x.p.jasa[x.k] > 0).sort((a, b) => b.n - a.n), orang = new Map(), pakai = new Set()
    for (const x of s) if (!orang.has(x.p.id) && !pakai.has(x.k)) { orang.set(x.p.id, x.k); pakai.add(x.k) }
    return v.players.map((p) => ({ p, k: orang.get(p.id) }))
  })
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={lupakan} />

{#snippet gambar(b, kelas, alt = '')}<img src={ikon(b)} {alt} class={kelas} draggable="false" />{/snippet}
{#snippet bin(nyala, kelas = 'size-5')}<svg viewBox="0 0 24 24" class={kelas} aria-hidden="true"><path d="m12 1.8 3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.8l-6.3 3.4L7 14.1 1.8 9.2l7.1-.9Z" fill={nyala ? '#ffc21f' : '#3a3a5c'} stroke={nyala ? '#7a4d00' : '#5b5b82'} stroke-width="1.5" stroke-linejoin="round" /></svg>{/snippet}
{#snippet resep(m)}
  <div class="resep">
    {@render gambar({ p: m.isi }, 'foto', '')}
    <div class="min-w-0 flex-1">
      <p class="flex items-baseline gap-2 font-display text-sm leading-tight font-bold">{m.nama}<span class="harga text-xs font-semibold text-[#ffd98a]">Rp{m.harga} rb</span></p>
      <ul class="mt-1 flex flex-col gap-0.5">
        {#each m.resep as r, i (i)}
          <li class="flex items-center gap-0.5 text-[11px] text-white/85" aria-label="{NAMA[r.f]}: {r.t.length ? r.t.map(([b, a]) => `${ALAT[a]} ${NAMA[b]}`).join(', lalu ') : 'langsung ditaruh'}">
            {@render gambar(r.mentah, 'kecil')}
            {#each r.t as [, a], j (j)}<span class="text-white/50">›</span><span class="alat" title={ALAT[a]}>{@render gambar(a, 'kecil')}</span>{/each}
            {#if r.t.length}<span class="text-white/50">›</span>{@render gambar(r.f, 'kecil')}{/if}
            <span class="ket ml-1 truncate">{r.t.length ? r.t.map(([, a]) => ALAT[a]).join(', ') : 'langsung'}</span>
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={turun} onpointermove={geser} onpointerup={lepas} onpointercancel={lepas}
      aria-label="Dapur {v.dapur.nama}. Jalan dengan W A S D atau panah, Spasi mengambil dan menaruh, E memotong, mencuci, atau melempar."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#17122b] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyalakan kompor…'}</p></div>
    {:else}
      <!-- pesanan, uang, dan waktu -->
      <div bind:this={atasEl} class="atas pointer-events-none" style={full ? 'padding-top:max(.5rem,env(safe-area-inset-top))' : ''}>
        <div class="kas" role="status" aria-label="Uang {v.uang} ribu rupiah, sisa waktu {teksJam}">
          <div class="flex items-center gap-2">
            {#key lompat}<b class="uang font-display text-xl leading-none tabular-nums sm:text-2xl">Rp{v.uang} rb</b>{/key}
            <span class="font-display text-xl leading-none font-bold tabular-nums sm:text-2xl {v.phase === 'main' && jam <= 30 ? 'text-[#ff8a7a]' : 'text-white/90'}">{v.phase === 'main' ? teksJam : v.phase === 'siap' ? 'Siap' : 'Tutup'}</span>
          </div>
          <div class="flex items-center gap-1">{#each v.batas as b, i (i)}{@render bin(v.uang >= b, 'size-4')}{/each}<span class="text-[11px] font-semibold text-white/75">{batasBerikut ? `di Rp${batasBerikut} rb` : 'lengkap!'}</span></div>
        </div>
        <div class="alatan">
          {#if v.phase === 'main'}<button type="button" class="tombol-jendela" onclick={() => (buka = buka === 'resep' ? '' : 'resep')} aria-expanded={buka === 'resep'} title="Resep (M)">Resep</button>{/if}
          {#if aku}<button type="button" class="tombol-jendela" onclick={() => (buka = buka === 'koki' ? '' : 'koki')} aria-expanded={buka === 'koki'} title="Ganti koki (K)">Koki</button>{/if}
          <TombolLayar />
        </div>
        <ul class="pesanan" aria-label="Pesanan">
          {#each v.phase === 'main' ? v.pesanan : [] as p (p.no)}
            {@const m = menuOf(p.m)}{@const s = sisa(p.sisa) / p.total}
            <li class="kartu" class:gawat={s < 0.25} aria-label="{m.nama}, sisa {Math.ceil(sisa(p.sisa) / 1000)} detik">
              <span class="sabar"><i style="width:{s * 100}%;background:{bagian(s)}"></i></span>
              <div class="flex items-center gap-1">{@render gambar({ p: m.isi }, 'piringnya')}<span class="namanya">{m.nama}</span></div>
              <div class="isinya">{#each m.resep as r, i (i)}<span class="isian">{@render gambar(r.mentah, 'bahannya')}<span class="flex">{#each r.t as [, a], j (j)}{@render gambar(a, 'alatnya')}{/each}</span></span>{/each}</div>
            </li>
          {/each}
        </ul>
      </div>

      <!-- kabar singkat -->
      <div class="pointer-events-none absolute inset-x-0 top-[34%] flex justify-center px-4 text-center" aria-live="polite">
        {#if v.phase === 'siap' && jam <= 3 && jam > 0}{#key jam}<span class="besar">{jam}</span>{/key}
        {:else if kabar && v.phase === 'main'}{#key kabar.n}<p class="chip kabar" style="border-color:{kabar.warna}">{kabar.teks}</p>{/key}{/if}
      </div>

      <!-- kendali -->
      {#if aku && v.phase === 'main'}
        {#if sentuh}
          {#if tuas}<div class="tuas" style="left:{tuas.x0}px;top:{tuas.y0}px"><i style="transform:translate({tuas.x}px,{tuas.y}px)"></i></div>
          {:else if !pernah}<p class="bimbing" aria-hidden="true">Sentuh & geser<br />untuk jalan</p>{/if}
          <div class="tangan" style={full ? 'bottom:max(.7rem,env(safe-area-inset-bottom));right:max(.7rem,env(safe-area-inset-right))' : ''}>
            <button type="button" class="aksi kecil" onpointerdown={ketuk(() => engine?.lesat())} aria-label="Lesat">Lesat</button>
            <button type="button" class="aksi kecil" onpointerdown={ketuk(() => (buka = buka === 'sapa' ? '' : 'sapa'))} aria-label="Sapa teman" aria-expanded={buka === 'sapa'}>Sapa</button>
            <button type="button" class="aksi kerja" class:redup={!tombol.kerja && !tombol.lempar} onpointerdown={ketuk((e) => { e.currentTarget.setPointerCapture?.(e.pointerId); engine?.kerja(true) })} onpointerup={() => engine?.kerja(false)} onpointercancel={() => engine?.kerja(false)}>{tombol.lempar ? 'Lempar' : tombol.kerja || 'Kerja'}</button>
            <button type="button" class="aksi ambil" class:redup={!tombol.ambil} onpointerdown={ketuk(() => engine?.ambil())}>{tombol.ambil || 'Ambil'}</button>
          </div>
        {:else}
          <div bind:this={bawahEl} class="papan pointer-events-none">
            <span class="kunci" class:redup={!tombol.ambil}><kbd>Spasi</kbd>{tombol.ambil || 'Ambil / taruh'}</span>
            <span class="kunci" class:redup={!tombol.kerja && !tombol.lempar}><kbd>E</kbd>{tombol.lempar ? 'Lempar (tahan untuk membidik)' : tombol.kerja || 'Potong / cuci'}</span>
            <span class="kunci"><kbd>Shift</kbd>Lesat</span>
          </div>
        {/if}
      {:else if !aku && v.phase === 'main'}<p class="chip absolute bottom-2 left-2">Kamu menonton</p>{/if}

      {#if buka === 'sapa' && aku}
        <div class="sapaan">{#each SAPA as t, n (n)}<button type="button" class="tombol-jendela !min-h-10 !text-sm" onclick={() => { act({ a: 'sapa', n }); buka = '' }}>{t}</button>{/each}</div>
      {/if}
      {#if buka === 'resep' && v.phase === 'main'}
        <div data-dapur role="dialog" aria-label="Resep" class="samping pop"><div class="mb-1 flex items-center"><h3 class="font-display font-bold">Resep</h3><button type="button" class="tombol-jendela ml-auto" onclick={() => (buka = '')}>Tutup</button></div>{#each menu as m (m.id)}{@render resep(m)}{/each}</div>
      {/if}

      {#if v.phase === 'siap'}
        <div class="tirai">
          <div class="lembar pop">
            <p class="text-sm font-bold text-[#ffd98a]">Dapur {v.ronde} dari {v.ronde_total}, <span role="timer">buka dalam <b class="tabular-nums text-white">{jam}</b></span></p>
            <h2 class="font-display text-2xl leading-tight font-bold">{v.dapur.nama}</h2>
            <p class="flex items-center gap-1 text-xs text-white/75">Kesulitan {#each [1, 2, 3, 4, 5] as n (n)}<i class="inline-block size-2.5 rounded-full {n <= v.dapur.sulit ? 'bg-[#ff6a3d]' : 'bg-white/20'}"></i>{/each}</p>
            <p class="rounded-xl bg-white/10 px-3 py-2 text-sm">{v.dapur.tips}</p>
            <div class="daftar grid w-full gap-2 text-left {menu.length > 2 ? 'sm:grid-cols-2' : ''}" style="--n:{menu.length}">{#each menu as m (m.id)}{@render resep(m)}{/each}</div>
            {#if v.ronde === 1}<p class="cara text-xs text-white/80">{sentuh ? 'Geser di layar untuk jalan. Tombol kanan untuk mengambil, memotong, dan melempar.' : 'W A S D jalan, Spasi ambil dan taruh, E potong, cuci, atau lempar.'} Ambil bahan, olah, tata di piring, lalu antar ke loket kuning.</p>{/if}
          </div>
        </div>
      {:else if v.phase === 'rekap'}
        {@const h = v.hasil.at(-1)}
        <div class="tirai">
          <div class="lembar pop">
            <p class="text-xs font-bold text-[#ffd98a]">{h.nama} tutup</p>
            <div class="flex gap-1">{#each [1, 2, 3] as n (n)}<span class={bintang >= n ? 'jadi' : ''}>{@render bin(bintang >= n, 'size-14')}</span>{/each}</div>
            <p class="font-display text-3xl font-bold tabular-nums">Rp{h.uang} rb</p>
            <p class="text-sm text-white/80">{h.disaji} pesanan tersaji{h.lewat ? `, ${h.lewat} pembeli pergi` : ', tidak ada yang pergi'}</p>
            <p class="text-xs text-white/70">Batas bintang: {h.batas.map((b) => `Rp${b} rb`).join(', ')}</p>
            <p class="font-display text-sm font-bold text-[#ffd23d]" role="timer">Dapur berikutnya dalam {jam}</p>
          </div>
        </div>
      {:else if v.phase === 'over'}
        <div class="tirai">
          <div class="lembar pop">
            <h2 class="font-display text-2xl font-bold">{v.bintang >= v.ronde_total * 3 ? 'Dapur sempurna!' : v.bintang >= v.ronde_total * 2 ? 'Masakannya laris manis!' : v.bintang >= v.ronde_total ? 'Lumayan, pembeli kenyang' : 'Dapurnya masih kacau'}</h2>
            <p class="flex items-center gap-2 font-display text-3xl font-bold tabular-nums">Rp{v.total} rb <span class="flex items-center gap-1 text-xl">{@render bin(true, 'size-7')}{v.bintang}<span class="text-white/50">/{v.ronde_total * 3}</span></span></p>
            <ul class="flex w-full flex-col gap-1">{#each v.hasil as h, i (i)}<li class="flex items-center gap-2 rounded-xl bg-white/8 px-3 py-1.5 text-sm"><span class="min-w-0 flex-1 truncate text-left font-bold">{h.nama}</span><span class="tabular-nums">Rp{h.uang} rb</span><span class="flex">{#each [1, 2, 3] as n (n)}{@render bin(h.bintang >= n, 'size-4')}{/each}</span></li>{/each}</ul>
            <ul class="grid w-full gap-1.5 {gelar.length > 1 ? 'sm:grid-cols-2' : ''}">
              {#each gelar as g (g.p.id)}
                <li class="flex items-center gap-2 rounded-xl bg-[#ffc21f]/12 px-2 py-1 text-left"><img src={potret(g.p.koki)} alt="" class="size-10" />
                  <span class="min-w-0"><b class="block truncate text-sm">{nama(g.p.id)}</b><span class="block text-xs text-[#ffd98a]">{g.k ? `${GELAR[g.k][0]}: ${g.p.jasa[g.k]} ${GELAR[g.k][1]}` : 'Penyemangat Dapur'}</span></span></li>
              {/each}
            </ul>
            <Lagi />
          </div>
        </div>
      {/if}

      {#if buka === 'koki' && aku}
        <div class="tirai" data-dapur role="dialog" aria-label="Pilih koki">
          <div class="lembar pop">
            <h3 class="font-display text-lg font-bold">Pilih koki</h3>
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-5">{#each mod.SKINS as s, i (i)}<button type="button" class="koki" class:dipilih={aku.koki === i} aria-pressed={aku.koki === i} onclick={() => pilihKoki(i)}><img src={potret(i)} alt="" class="size-14" /><span>{s}</span></button>{/each}</div>
            <button type="button" class="btn-ghost !px-4 !py-2" onclick={() => (buka = '')}>Tutup</button>
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline">Geser di mana saja untuk jalan. Saat memegang bahan, tahan <b>Lempar</b> sambil memutar tuas untuk membidik.</span>
    <span class="pointer-coarse:hidden"><b>W A S D</b> / panah jalan · <b>Spasi</b> ambil, taruh · <b>E</b> potong, cuci, lempar · <b>Shift</b> lesat · <b>1–6</b> sapa teman · <b>M</b> resep · <b>K</b> koki · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.dapur.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { background: #17122b; touch-action: manipulation; -webkit-touch-callout: none; container-type: size; }
  .stage canvas { touch-action: none; outline: none; }
  .atas { position: absolute; inset-inline: 0; top: 0; z-index: 11; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: 0.35rem 0.4rem; padding: 0.5rem; }
  .kas { display: flex; flex-direction: column; gap: 0.2rem; border-radius: 0.9rem; background: rgb(20 17 40 / 0.86); padding: 0.4rem 0.7rem; white-space: nowrap; }
  .uang { color: #ffe08a; transform-origin: left; animation: uang 0.5s cubic-bezier(0.2, 1.6, 0.5, 1); }
  .alatan { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.35rem; grid-column: 3; }
  .pesanan { grid-column: 1 / -1; display: flex; gap: 0.35rem; min-height: 4.9rem; }
  .kartu { position: relative; flex: 0 1 8.4rem; min-width: 0; overflow: hidden; border-radius: 0.8rem; background: #fff7e6; color: #2a1c10; padding: 0.5rem 0.35rem 0.25rem; box-shadow: 0 3px 0 rgb(0 0 0 / 0.35); animation: masuk 0.35s cubic-bezier(0.2, 1.3, 0.5, 1); }
  .kartu.gawat { animation: gawat 0.5s infinite alternate; }
  .sabar { position: absolute; inset: 0 0 auto; height: 0.36rem; background: #d9c9ae; }
  .sabar i { display: block; height: 100%; }
  .kartu :global(.piringnya) { width: 2.3rem; height: 2.3rem; flex: none; }
  .namanya { min-width: 0; font-size: 0.72rem; font-weight: 800; line-height: 1.05; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .isinya { display: flex; gap: 0.15rem; }
  .isian { display: flex; flex: 1 1 0; flex-direction: column; align-items: center; min-width: 0; border-radius: 0.45rem; background: #f0dfc0; }
  .isian :global(.bahannya) { width: 1.55rem; height: 1.55rem; }
  .isian :global(.alatnya) { width: 1rem; height: 1rem; }
  /* jendela tegak: kartunya sempit, namanya disembunyikan karena gambarnya sudah cukup */
  @container (orientation: portrait) { .atas { grid-template-columns: auto minmax(0, 1fr); } .alatan { grid-column: 2; } .namanya { display: none; } .kartu { flex: 1 1 0; max-width: 6.5rem; } .kartu :global(.piringnya) { margin-inline: auto; } }
  @container (min-width: 1000px) and (min-height: 560px) { .kartu { flex-basis: 10.5rem; } .kartu :global(.piringnya) { width: 3rem; height: 3rem; } .namanya { font-size: 0.9rem; } .isian :global(.bahannya) { width: 2.1rem; height: 2.1rem; } .isian :global(.alatnya) { width: 1.35rem; height: 1.35rem; } }
  /* HP mendatar: semuanya sebaris */
  @container (orientation: landscape) { .pesanan { grid-column: 2; grid-row: 1; } .kas { grid-row: 1; } .alatan { grid-row: 1; } }
  @container (orientation: landscape) and (max-height: 430px) { .pesanan { min-height: 3.9rem; } .namanya { display: none; } .kartu { display: flex; flex: 0 1 7rem; gap: 0.1rem; align-items: center; } .kartu :global(.piringnya) { width: 1.9rem; height: 1.9rem; } .isinya { flex: 1; } .isian :global(.bahannya) { width: 1.35rem; height: 1.35rem; } }
  .resep { display: flex; align-items: center; gap: 0.5rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.09); padding: 0.4rem 0.6rem; }
  .resep :global(.foto) { width: 3.2rem; height: 3.2rem; flex: none; } .resep :global(.kecil) { width: 1.6rem; height: 1.6rem; max-width: none; flex: none; }
  @container (max-width: 560px) { .resep { padding: 0.25rem 0.5rem; } .resep :global(.foto) { width: 2.9rem; height: 2.9rem; } .resep :global(.kecil) { width: 1.35rem; height: 1.35rem; } .lembar { gap: 0.4rem; padding: 0.7rem; } }
  @container (orientation: landscape) and (max-height: 430px) { .lembar { max-width: 100%; gap: 0.35rem; padding: 0.6rem; } .daftar { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 0.35rem; } .daftar .ket, .daftar .harga, .cara { display: none; } .tirai { padding-top: 3.4rem; } .lembar h2 { font-size: 1.15rem; } .daftar .resep { padding: 0.3rem; gap: 0.25rem; } .daftar .resep :global(.foto) { width: 2.4rem; height: 2.4rem; } .daftar .resep :global(.kecil) { width: 1.3rem; height: 1.3rem; } }
  .alat { flex: none; border-radius: 0.4rem; background: rgb(255 255 255 / 0.16); }
  .chip { display: inline-flex; max-width: 100%; align-items: center; border-radius: 0.8rem; border: 2px solid transparent; background: rgb(20 17 40 / 0.9); padding: 0.3rem 0.8rem; font-size: 0.9rem; font-weight: 700; }
  .chip.kabar { animation: kabar 2.6s forwards; }
  .besar { font-family: var(--font-display, inherit); font-size: 5rem; font-weight: 800; line-height: 1; text-shadow: 0 4px 0 rgb(0 0 0 / 0.5); animation: besar 0.45s cubic-bezier(0.2, 1.5, 0.5, 1); z-index: 20; }
  .papan { position: absolute; inset-inline: 0; bottom: 0.5rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0.4rem; }
  .kunci { display: inline-flex; align-items: center; gap: 0.4rem; border-radius: 0.8rem; background: rgb(20 17 40 / 0.88); padding: 0.28rem 0.7rem 0.28rem 0.35rem; font-size: 0.85rem; font-weight: 700; }
  .kunci kbd { border-radius: 0.5rem; background: #ffe27a; color: #241a06; padding: 0.08rem 0.45rem; font-family: inherit; font-size: 0.78rem; font-weight: 800; }
  .kunci.redup { color: rgb(255 255 255 / 0.62); } .kunci.redup kbd { background: #cfc7ae; }
  .tangan { position: absolute; right: 0.7rem; bottom: 0.7rem; z-index: 6; display: grid; grid-template-columns: auto auto; align-items: end; justify-items: end; gap: 0.5rem; }
  .aksi { display: grid; place-items: center; border-radius: 999px; border: 3px solid rgb(255 255 255 / 0.85); color: #fff; font-weight: 800; line-height: 1.05; text-align: center; touch-action: none; overflow: hidden; }
  .aksi:active { transform: scale(0.94); }
  .aksi.ambil { width: 5.6rem; height: 5.6rem; background: #1c8a4c; font-size: 0.82rem; padding: 0.3rem; }
  .aksi.kerja { width: 4.7rem; height: 4.7rem; background: #c8481c; font-size: 0.82rem; padding: 0.3rem; }
  .aksi.kecil { width: 3.1rem; height: 3.1rem; background: rgb(40 34 74 / 0.92); font-size: 0.7rem; border-width: 2px; }
  .aksi.redup { background: rgb(50 46 78 / 0.85); border-color: rgb(255 255 255 / 0.45); }
  .tuas { position: absolute; z-index: 6; width: 7rem; height: 7rem; margin: -3.5rem 0 0 -3.5rem; border-radius: 50%; border: 3px solid rgb(255 255 255 / 0.5); background: rgb(20 17 40 / 0.35); pointer-events: none; display: grid; place-items: center; }
  .tuas i { width: 3.2rem; height: 3.2rem; border-radius: 50%; background: rgb(255 255 255 / 0.85); }
  .bimbing { position: absolute; left: 1rem; bottom: 1.4rem; pointer-events: none; border-radius: 0.8rem; border: 2px dashed rgb(255 255 255 / 0.55); background: rgb(20 17 40 / 0.55); padding: 0.5rem 0.8rem; font-size: 0.72rem; font-weight: 700; text-align: center; }
  .sapaan { position: absolute; right: 0.7rem; bottom: 12rem; z-index: 8; display: flex; flex-direction: column; gap: 0.3rem; align-items: stretch; }
  @container (orientation: landscape) { .sapaan { right: 12rem; bottom: 0.7rem; display: grid; grid-template-columns: 1fr 1fr; } }
  .samping { position: absolute; right: 0.5rem; top: calc(var(--atas, 6rem) + 0.3rem); z-index: 8; width: min(20.5rem, calc(100% - 1rem)); max-height: calc(100% - var(--atas, 6rem) - 1rem); overflow-y: auto; display: flex; flex-direction: column; gap: 0.4rem; border-radius: 1.1rem; border: 2px solid rgb(255 255 255 / 0.2); background: #231a42f2; padding: 0.6rem; }
  .tirai { position: absolute; inset: 0; z-index: 10; display: flex; overflow-y: auto; background: rgb(0 0 0 / 0.45); padding: 3.9rem 0.6rem 0.6rem; }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 42rem; flex-direction: column; align-items: center; gap: 0.6rem; border-radius: 1.4rem; border: 2px solid rgb(255 255 255 / 0.22); background: #231a42; padding: 1rem; text-align: center; }
  .koki { display: flex; flex-direction: column; align-items: center; border-radius: 0.9rem; border: 2px solid transparent; background: rgb(255 255 255 / 0.09); padding: 0.3rem; font-size: 0.66rem; font-weight: 700; line-height: 1.1; }
  .koki:hover { background: rgb(255 255 255 / 0.18); } .koki.dipilih { border-color: #ffc21f; background: rgb(255 194 31 / 0.2); }
  .jadi { animation: besar 0.5s cubic-bezier(0.2, 1.6, 0.5, 1); }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes uang { from { transform: scale(1.35); } }
  @keyframes masuk { from { transform: translateY(-1.5rem); opacity: 0; } }
  @keyframes gawat { to { background: #ffc9bd; } }
  @keyframes besar { from { transform: scale(0.3); opacity: 0; } }
  @keyframes kabar { 0% { transform: translateY(0.5rem); opacity: 0; } 8%, 80% { transform: none; opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop, .uang, .besar, .jadi, .kartu, .kartu.gawat { animation: none; } .kartu.gawat { background: #ffc9bd; } }
</style>
