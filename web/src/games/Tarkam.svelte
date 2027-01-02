<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import Icon from '../lib/Icon.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf, nameOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { ksfxTarkam, preloadTarkam, tarkamRiuh } from './tarkamSound.js'
  import { ANGKA_KLUB, KLUB, gambarKaus, seragam } from './tarkamKlub.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ikut = $derived(v.players.find((p) => p.id === me))
  let full = $derived(layar.penuh)
  const nama = (id) => (id === me ? 'Kamu' : nameOf(id))
  let stageEl = $state(), canvasEl = $state(), radarEl = $state(), engine = null
  let siap3d = $state(false), galat = $state(''), papan = $state.raw(null), tema = $state.raw([]), sifat = $state.raw([])

  // ---------- peserta ----------
  let pe = $derived(v.peserta)
  let aku = $derived(pe.findIndex((p) => p.orang.includes(me)))
  const namaP = (p) => (v.mode === 'bareng' ? KLUB[p.klub].nama : p.orang.length ? nama(p.orang[0]) : p.nama)
  let laga = $derived(v.laga[v.tonton])
  let main = $derived(!!laga && laga.orang.some(([id]) => id === me))
  let baju = $derived(laga ? seragam(pe[laga.a].klub, pe[laga.b].klub) : null)
  let adaLain = $derived(v.phase === 'main' && v.laga.length > 1 && (!main || laga.tamat))

  onMount(() => {
    preloadTarkam()
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./tarkamEngine.js')
        if (gone) return
        engine = new m.TarkamEngine(canvasEl, { sfx: ksfxTarkam, riuh: tarkamRiuh, nama: nameOf, kirim: (n, p) => act({ a: 'g', n, p }), kabar: beritakan, getar: (ms) => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(ms) })
        await engine.init()
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV || navigator.webdriver) window.__tarkam = engine // untuk skrip uji
        tema = m.TEMA; sifat = KLUB.map((_, i) => engine.fis.sifat(i))
        engine.set($state.snapshot(v), me); await engine.panaskan()
        if (gone) return
        siap3d = true
        ro = new ResizeObserver(() => engine?.resize()); ro.observe(stageEl)
        const k = bacaKlub(); if (v.phase === 'pilih' && aku >= 0 && k != null && k !== pe[aku].klub && v.mode !== 'bareng') act({ a: 'k', n: k })
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    const jam = setInterval(() => { kini = performance.now(); if (siap3d) papan = v.phase === 'main' ? (engine?.baca() ?? null) : null }, 80)
    return () => { gone = true; clearInterval(jam); cancelAnimationFrame(rafPad); ro?.disconnect(); tarkamRiuh(0); engine?.dispose(); engine = null }
  })
  $effect(() => { const s = $state.snapshot(v), id = me; untrack(() => siap3d && engine?.set(s, id)) })
  $effect(() => { const r = radarEl; if (siap3d && engine) engine.radar = r })
  onDestroy(onEv((e) => { if (e.k === 's' && siap3d) engine?.snap(e) }))
  // penonton dari luar perlu mendaftar supaya dikirimi gerakan laganya
  $effect(() => { const perlu = v.phase === 'main' && !ikut; v.ronde; if (perlu) untrack(() => act({ a: 't', n: v.tonton })) })
  $effect(() => { if (v.phase === 'over') untrack(() => { tarkamRiuh(0); if (v.winners.includes(me)) ksfxTarkam('juara', 1); else sfx(ikut ? 'lose' : 'win') }) })

  // ---------- kabar ----------
  let kabar = $state(null), nk = 0
  const umumkan = (judul, teks = '', w = '#ffe23d', ms = 2200, besar = false) => (kabar = { judul, teks, w, besar, n: ++nk, sampai: performance.now() + ms })
  function beritakan(k, i, j, kuat) {
    const n = (x) => engine?.nama(x) ?? ''
    if (k === 'gol') umumkan('GOOOL!', kuat > 0.5 ? `Gol bunuh diri ${n(i)}` : n(i), baju?.[j].baju === '#1d1d24' ? '#ffffff' : baju?.[j].baju, 2600, true)
    else if (k === 'keluar') umumkan(i === 1 ? 'Lemparan ke dalam' : i === 2 ? 'Tendangan gawang' : 'Tendangan sudut', '', '#ffffff', 1300)
    else if (k === 'peluit' && i === 1) umumkan(j === 5 ? 'PENALTI!' : 'Pelanggaran!', j === 5 ? '' : 'Tendangan bebas', '#ff8a5c', 1900, j === 5)
    else if (k === 'peluit' && i === 3) umumkan(j === 1 ? 'Turun minum' : 'Peluit panjang!', '', '#ffffff', 2600, true)
    else if (k === 'kartu') umumkan(j > 1 ? 'Kartu merah!' : 'Kartu kuning', n(i), j > 1 ? '#ff5a4d' : '#ffe23d', 2400)
    else if (k === 'tepis') umumkan('Penyelamatan!', n(i), '#7df0c0', 1400)
    else if (k === 'tiang') umumkan('Kena tiang!', '', '#ffffff', 1400)
    else if (k === 'adu') umumkan(j ? 'MASUK!' : 'GAGAL!', n(i), j ? '#7df0c0' : '#ff8a5c', 1700, true)
  }

  // ---------- waktu ----------
  let kini = $state(performance.now()), tiba = $state(performance.now())
  $effect(() => { v; tiba = performance.now(); kini = tiba })
  let hitung = $derived(Math.ceil(Math.max(0, v.left_ms - (kini - tiba)) / 1000))

  // ---------- masukan ----------
  const ARAH = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }
  const TOMBOL = { shift: 1, j: 2, k: 4, l: 8, i: 16, q: 32, ' ': 32 }
  const tombol = new Set(); let tahan = $state({}), stik = $state(null), pad = null, rafPad = 0
  function kirimMasuk() {
    if (!engine) return
    let x = 0, z = 0, b = 0; for (const k of tombol) { if (ARAH[k]) { x += ARAH[k][0]; z += ARAH[k][1] } b |= TOMBOL[k] ?? 0 }
    if (stik) { x = stik.x; z = stik.z; if (stik.lari) b |= 1 } if (pad) { if (Math.hypot(pad.x, pad.z) > 0.2) { x = pad.x; z = pad.z } b |= pad.b }
    for (const k in tahan) if (tahan[k]) b |= +k
    const d = Math.max(1, Math.hypot(x, z)); engine.stik(x / d, z / d, b)
  }
  const sibuk = () => document.querySelector('[role="dialog"],dialog[open]')
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || sibuk()) return
    const k = e.key.toLowerCase()
    if (ARAH[k] || TOMBOL[k]) { if (v.phase !== 'main' || !main || (k === ' ' && g === 'BUTTON')) return; tombol.add(k); kirimMasuk() }
    else if (k === 'f' && !e.repeat) layarPenuh(undefined, { mendatar: true })
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { if (tombol.delete(e.key.toLowerCase())) kirimMasuk() }
  function lupakan() { tombol.clear(); stik = null; tahan = {}; kirimMasuk() }
  // jari: stik muncul di tempat disentuh, digeser melewati lingkarannya berarti lari
  function tekan(e) {
    if (!main || v.phase !== 'main' || e.pointerType === 'mouse' || stik) return
    canvasEl.setPointerCapture?.(e.pointerId); const b = stageEl.getBoundingClientRect(); stik = { id: e.pointerId, px: e.clientX - b.left, py: e.clientY - b.top, sx: e.clientX, sy: e.clientY, x: 0, z: 0, lari: false }; kirimMasuk()
  }
  function geser(e) {
    if (stik?.id !== e.pointerId) return
    const R = 42; let dx = e.clientX - stik.sx, dy = e.clientY - stik.sy; const d = Math.hypot(dx, dy)
    if (d > R * 1.9) { const u = 1 - (R * 1.9) / d; stik.sx += dx * u; stik.sy += dy * u; stik.px += dx * u; stik.py += dy * u; dx -= dx * u; dy -= dy * u }
    const m = Math.min(1, Math.hypot(dx, dy) / R), s = Math.hypot(dx, dy) || 1, q = m < 0.16 ? 0 : m; stik.x = (dx / s) * q; stik.z = (dy / s) * q; stik.lari = d > R * 1.35; kirimMasuk()
  }
  function lepas(e) { if (stik?.id === e.pointerId) { stik = null; kirimMasuk() } }
  const tahanTombol = (k) => ({
    onpointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); tahan[k] = true; kirimMasuk() },
    onpointerup: () => { tahan[k] = false; kirimMasuk() }, onpointercancel: () => { tahan[k] = false; kirimMasuk() }, oncontextmenu: (e) => e.preventDefault(),
  })
  // stik gim: A oper, B umpan, X tembak, Y terobos, RB/RT lari, LB ganti pemain
  function bacaPad() {
    rafPad = requestAnimationFrame(bacaPad)
    const p = [...(navigator.getGamepads?.() ?? [])].find((q) => q?.connected && q.mapping === 'standard'); if (!p) { if (pad) { pad = null; kirimMasuk() } return }
    const t = (i) => p.buttons[i]?.pressed, b = (t(5) || t(7) ? 1 : 0) | (t(0) ? 2 : 0) | (t(2) ? 4 : 0) | (t(1) ? 8 : 0) | (t(3) ? 16 : 0) | (t(4) ? 32 : 0), x = p.axes[0] + (t(15) ? 1 : 0) - (t(14) ? 1 : 0), z = p.axes[1] + (t(13) ? 1 : 0) - (t(12) ? 1 : 0)
    if (!pad || pad.x !== x || pad.z !== z || pad.b !== b) { pad = { x, z, b }; kirimMasuk() }
  }
  const padAda = () => { cancelAnimationFrame(rafPad); bacaPad() }
  $effect(() => { if (v.phase !== 'main') untrack(lupakan) })

  // ---------- klub ----------
  const KUNCI = 'kubiku:tarkam'
  function bacaKlub() { try { const n = JSON.parse(localStorage.getItem(KUNCI))?.klub; return Number.isInteger(n) && n >= 0 && n < KLUB.length ? n : null } catch { return null } }
  function pilihKlub(n) { act({ a: 'k', n }); try { localStorage.setItem(KUNCI, JSON.stringify({ klub: n })) } catch {} }
  const pemegang = (n) => pe.findIndex((p) => p.klub === n && p.orang.length)
  let pilihan = $derived(aku >= 0 ? pe[aku].klub : pe[0].klub)
  let orangSiap = $derived(v.players.filter((p) => !p.bot && p.on))

  // ---------- turnamen ----------
  let babak = $derived(v.riwayat.map((r, i) => ({ r, judul: v.mode === 'liga' ? `Pekan ${i + 1}` : r[0].label || `Babak ${i + 1}` })))
  const menang = (c) => (c.skor[0] * 100 + c.adu[0] > c.skor[1] * 100 + c.adu[1] ? 0 : c.skor[0] * 100 + c.adu[0] < c.skor[1] * 100 + c.adu[1] ? 1 : -1)
  let klasemen = $derived(v.urut.map((i) => ({ ...pe[i], i, poin: pe[i].menang * 3 + pe[i].seri })))
  let judulAkhir = $derived.by(() => {
    if (v.phase !== 'over') return ''
    const j = pe[v.urut[0]]
    if (v.mode === 'bareng') return v.winners.includes(me) ? 'Timmu menang!' : `${KLUB[j.klub].nama} menang!`
    const seri = v.mode === 'liga' && v.winners.length > 1
    return seri ? 'Juara bersama!' : v.winners.includes(me) ? (v.mode === 'satu' ? 'Kamu menang!' : 'Kamu juara!') : `${namaP(j)} ${v.mode === 'satu' ? 'menang!' : 'juara!'}`
  })
  const titikAdu = (t) => Array.from({ length: Math.max(3, Math.ceil((papan.aduKe + 1) / 2)) }, (_, i) => (papan.aduCatat >> (((i * 2 + t) % 16) * 2)) & 3).slice(-5)
  let penting = $derived(papan && (papan.fase === 4 || (papan.fase === 5 && papan.ft > 1.2)))
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={lupakan} ongamepadconnected={padAda} />
<svelte:document onvisibilitychange={lupakan} />

{#snippet kaus(k, id, kelas = 'size-8')}<span class="kaus {kelas}">{@html gambarKaus(k, id)}</span>{/snippet}
{#snippet baris(c, id)}
  {@const w = menang(c)}
  <li class="temu" class:milikku={c.a === aku || c.b === aku}>
    <span class="sisi kanan" class:kalah={w === 1}><span class="truncate">{namaP(pe[c.a])}</span>{@render kaus(pe[c.a].klub, `${id}a`, 'size-6')}</span>
    <b class="angka-skor">{c.skor[0]}–{c.skor[1]}{#if c.adu[0] + c.adu[1]}<small>adu {c.adu[0]}–{c.adu[1]}</small>{/if}</b>
    <span class="sisi" class:kalah={w === 0}>{@render kaus(pe[c.b].klub, `${id}b`, 'size-6')}<span class="truncate">{namaP(pe[c.b])}</span></span>
  </li>
{/snippet}
{#snippet berikutnya(id)}
  <ul class="daftar">{#each v.depan as [a, b, label], i (i)}<li class="temu" class:milikku={a === aku || b === aku}>
    <span class="sisi kanan"><span class="truncate">{namaP(pe[a])}</span>{@render kaus(pe[a].klub, `${id}${i}a`, 'size-6')}</span><b class="angka-skor">vs{#if label && v.mode !== 'satu' && v.mode !== 'bareng'}<small>{label}</small>{/if}</b><span class="sisi">{@render kaus(pe[b].klub, `${id}${i}b`, 'size-6')}<span class="truncate">{namaP(pe[b])}</span></span></li>{/each}</ul>
{/snippet}
{#snippet tabel()}
  <table class="tabel"><thead><tr><th>#</th><th class="text-left">Klub</th><th title="Main">Main</th><th title="Menang">M</th><th title="Seri">S</th><th title="Kalah">K</th><th title="Selisih gol">SG</th><th>Poin</th></tr></thead>
    <tbody>{#each klasemen as p, i (p.i)}<tr class:milikku={p.i === aku}><td>{i + 1}</td><td><span class="flex min-w-0 items-center gap-1.5">{@render kaus(p.klub, `t${i}`, 'size-6')}<span class="truncate">{namaP(p)}</span></span></td><td>{p.main}</td><td>{p.menang}</td><td>{p.seri}</td><td>{p.kalah}</td><td>{p.gol - p.masuk > 0 ? '+' : ''}{p.gol - p.masuk}</td><td><b>{p.poin}</b></td></tr>{/each}</tbody></table>
{/snippet}
{#snippet siapkan(teks)}
  <div class="kaki">
  {#if ikut}<button type="button" class="utama" class:sudah={ikut.siap} onclick={() => act({ a: 's', on: !ikut.siap })}>{ikut.siap ? 'Menunggu yang lain…' : teks} <span class="tabular-nums opacity-80">{hitung}</span></button>{:else}<p class="chip">Mulai dalam {hitung} detik</p>{/if}
  {#if orangSiap.length > 1}<p class="text-xs text-white/75">{orangSiap.filter((p) => p.siap).length} dari {orangSiap.length} pemain siap</p>{/if}
  </div>
{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={tekan} onpointermove={geser} onpointerup={lepas} onpointercancel={lepas} oncontextmenu={(e) => e.preventDefault()}
      aria-label="Lapangan Tarkam. Lari dengan W A S D atau panah, Shift lari kencang, J oper, K tembak, L umpan lambung, I terobosan, Q ganti pemain."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#0f2018] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyiapkan lapangan…'}</p></div>
    {:else if v.phase === 'main' && laga}
      <div class="atas" style={full ? 'padding-top:max(.5rem,env(safe-area-inset-top));padding-left:max(.5rem,env(safe-area-inset-left));padding-right:max(.5rem,env(safe-area-inset-right))' : ''}>
        <div class="flex items-start justify-between gap-2">
          <div class="papan" role="status" aria-label="{KLUB[pe[laga.a].klub].nama} {papan?.skor[0] ?? 0}, {KLUB[pe[laga.b].klub].nama} {papan?.skor[1] ?? 0}, menit {papan?.menit ?? 0}">
            <span class="klub" style="--w:{baju[0].baju}" class:kita={main && papan?.tim === 0}>{@render kaus(baju[0], 'pa', 'size-6')}<b>{KLUB[pe[laga.a].klub].kode}</b></span>
            <b class="skor">{papan?.skor[0] ?? 0}<i>–</i>{papan?.skor[1] ?? 0}</b>
            <span class="klub" style="--w:{baju[1].baju}" class:kita={main && papan?.tim === 1}><b>{KLUB[pe[laga.b].klub].kode}</b>{@render kaus(baju[1], 'pb', 'size-6')}</span>
            <span class="menit">{papan?.adu ? 'Adu' : `${papan?.menit ?? 0}'`}</span>
          </div>
          <TombolLayar mendatar />
        </div>
        {#if papan?.adu}
          <div class="adu" aria-label="Adu penalti {papan.aduGol[0]} lawan {papan.aduGol[1]}">{#each [0, 1] as t (t)}<span><b>{KLUB[pe[t ? laga.b : laga.a].klub].kode}</b>{#each titikAdu(t) as q, i (i)}<i class:masuk={q === 2} class:gagal={q === 1}></i>{/each}<b>{papan.aduGol[t]}</b></span>{/each}</div>
        {/if}
        {#if adaLain}
          <div class="lain"><span class="text-xs text-white/80">{ikut ? 'Laga lain:' : 'Tonton:'}</span>{#each v.laga as l, i (i)}<button type="button" class:aktif={i === v.tonton} aria-pressed={i === v.tonton} onclick={() => act({ a: 't', n: i })}>{KLUB[pe[l.a].klub].kode} {l.skor[0]}–{l.skor[1]} {KLUB[pe[l.b].klub].kode}</button>{/each}</div>
        {/if}
        {#if papan?.ulang}<p class="ulang"><i></i>Tayangan ulang</p>{/if}
      </div>

      <div class="tengah" aria-live="polite">
        {#if kabar && kini < kabar.sampai && !papan?.ulang}{#key kabar.n}<div class="kabar" class:besar={kabar.besar} style="--w:{kabar.w}"><b>{kabar.judul}</b>{#if kabar.teks}<span>{kabar.teks}</span>{/if}</div>{/key}{/if}
        {#if penting}
          <div class="stat pop">
            <p class="text-sm font-bold text-[#ffe23d]">{papan.fase === 4 ? (papan.babak === 1 ? 'Babak pertama' : 'Selesai 90 menit') : laga.juara != null ? `${KLUB[pe[laga.juara ? laga.b : laga.a].klub].nama} menang!` : 'Seri'}</p>
            <div class="banding"><b>{laga.skor[0]}</b><span>Gol</span><b>{laga.skor[1]}</b><b>{laga.tembak[0]}</b><span>Tembakan</span><b>{laga.tembak[1]}</b><b>{Math.round((laga.kuasa[0] / Math.max(1, laga.kuasa[0] + laga.kuasa[1])) * 100)}%</b><span>Penguasaan bola</span><b>{100 - Math.round((laga.kuasa[0] / Math.max(1, laga.kuasa[0] + laga.kuasa[1])) * 100)}%</b></div>
            {#if laga.gol.length}<p class="text-xs text-white/85">{laga.gol.slice(-6).map((g) => `${g.menit}' ${engine?.nama(g.siapa).replace(/ \(.*/, '') ?? ''}${g.bunuh ? ' (bd)' : ''}`).join(' · ')}</p>{/if}
          </div>
        {/if}
      </div>

      <div class="bawah" class:main={main} style={full ? 'padding-bottom:max(.6rem,env(safe-area-inset-bottom));padding-left:max(.6rem,env(safe-area-inset-left))' : ''}>
        {#if main && papan?.aku && !papan.ulang && !penting}
          <div class="aku"><span class="truncate"><b>{papan.aku.nomor}</b> {papan.aku.nama}{papan.aku.kiper ? ' (kiper)' : ''}{#if papan.aku.kartu}<i class="kartu" aria-label="kartu kuning"></i>{/if}</span><span class="napas" aria-label="Napas {Math.round(papan.aku.napas * 100)} persen"><i class:tipis={papan.aku.napas < 0.3} style="width:{papan.aku.napas * 100}%"></i></span></div>
          {#if papan.jaga}<p class="chip">Tahan arah kiri atau kanan untuk menebak</p>{:else if papan.ambil}<p class="chip">{papan.mati === 5 ? 'Arahkan, lalu tahan dan lepas Tembak' : papan.mati === 0 ? 'Sepak mula: oper ke kawan' : 'Arahkan, lalu oper, umpan, atau tembak'}</p>{/if}
        {:else if !main}<p class="chip">{ikut ? 'Kamu menonton laga ini' : 'Kamu menonton'}</p>
        {:else if main && laga.tamat}<p class="chip">{v.laga.every((l) => l.tamat) ? 'Semua laga selesai' : 'Menunggu laga lain selesai'}</p>{/if}
      </div>
      <canvas bind:this={radarEl} class="radar" class:sembunyi={papan?.ulang || penting || papan?.adu} width={stageEl && stageEl.clientWidth < stageEl.clientHeight * 0.95 ? 128 : 260} height={stageEl && stageEl.clientWidth < stageEl.clientHeight * 0.95 ? 190 : 168} aria-hidden="true"></canvas>

      {#if main && !papan?.ulang && !penting}
        <div class="jari hidden pointer-coarse:grid" style={full ? 'bottom:max(1rem,env(safe-area-inset-bottom));right:max(.9rem,env(safe-area-inset-right))' : ''}>
          <button type="button" class="aksi biru" class:tahan={tahan[16]} {...tahanTombol(16)}>{papan?.bawa || papan?.serang ? 'Terobos' : 'Bantu'}</button>
          <button type="button" class="aksi merah" class:tahan={tahan[4]} {...tahanTombol(4)}>{papan?.bawa || papan?.serang ? 'Tembak' : 'Seluncur'}</button>
          <button type="button" class="aksi kuning" class:tahan={tahan[8]} {...tahanTombol(8)}>{papan?.bawa || papan?.serang ? 'Umpan' : 'Ganti'}</button>
          <button type="button" class="aksi hijau" class:tahan={tahan[2]} {...tahanTombol(2)}>{papan?.bawa || papan?.serang ? 'Oper' : 'Rebut'}</button>
        </div>
        {#if stik}<div class="stik" class:lari={stik.lari} style="left:{stik.px}px;top:{stik.py}px"><i style="transform:translate({stik.x * 42}px,{stik.z * 42}px)"></i></div>
        {:else if (papan?.menit ?? 0) < 4}<div class="stik pudar hidden pointer-coarse:block" style="left:5rem;bottom:2.4rem"><i></i></div>{/if}
      {/if}
    {:else}
      <div class="absolute inset-x-0 top-0 z-20 flex justify-end p-2"><TombolLayar mendatar /></div>
      <div class="lapis">
        {#if v.phase === 'pilih'}
          <div class="lembar lebar">
            <div class="kepala"><h2>{v.mode === 'bareng' ? 'Pilih klub timmu' : 'Pilih klubmu'}</h2><p>{tema[v.lap]?.nama}<span>{tema[v.lap]?.ket}</span></p></div>
            <div class="dua">
              <div class="grid-klub">
                {#each KLUB as k, i (k.kode)}{@const q = pemegang(i)}
                  <button type="button" class="pilih-klub" class:aktif={aku >= 0 && pilihan === i} aria-pressed={aku >= 0 && pilihan === i} disabled={aku < 0 || (q >= 0 && q !== aku)} onclick={() => pilihKlub(i)}>{@render kaus(i, `g${i}`, 'size-11')}<span>{k.nama}</span>{#if q >= 0 && q !== aku}<em>{v.mode === 'bareng' ? 'Lawan' : nama(pe[q].orang[0])}</em>{/if}</button>{/each}
              </div>
              <div class="samping">
                <div class="rinci">{@render kaus(pilihan, 'r', 'size-16')}<div class="min-w-0 flex-1"><b class="block text-lg leading-tight">{KLUB[pilihan].nama}</b><span class="text-sm text-white/85">{KLUB[pilihan].cerita}</span></div>
                  <dl>{#each ANGKA_KLUB as n, i (n)}<div><dt>{n}</dt><dd><i style="width:{(sifat[pilihan]?.[i] ?? 0) * 12.5}%"></i></dd></div>{/each}</dl></div>
                {#if v.mode === 'bareng'}<div class="regu">{#each pe as p, t (t)}<div><p>{@render kaus(p.klub, `b${t}`, 'size-6')}<b class="truncate">{KLUB[p.klub].nama}</b></p><span>{p.orang.length ? p.orang.map((id) => `${avatarOf(id)} ${nama(id)}`).join(', ') : 'Komputer'}</span></div>{/each}</div>
                {:else}<h3>{v.mode === 'liga' ? `Liga, ${v.total} pekan. Laga pertama:` : v.mode === 'gugur' ? 'Turnamen gugur. Laga pertama:' : 'Laga'}</h3>{@render berikutnya('p')}{/if}
                {@render siapkan('Siap main')}
              </div>
            </div>
          </div>
        {:else if v.phase === 'jeda'}
          <div class="lembar lebar">
            <div class="kepala"><h2>{v.mode === 'liga' ? `Pekan ${v.ronde} selesai` : 'Babak selesai'}</h2><p>Berikutnya: {tema[v.lap]?.nama}<span>{tema[v.lap]?.ket}</span></p></div>
            <div class="dua">
              <div class="samping"><h3>{babak.at(-1)?.judul}</h3><ul class="daftar">{#each v.riwayat.at(-1) ?? [] as c, i (i)}{@render baris(c, `h${i}`)}{/each}</ul>{#if v.mode === 'liga'}{@render tabel()}{/if}</div>
              <div class="samping"><h3>{v.mode === 'liga' ? `Pekan ${v.ronde + 1} dari ${v.total}` : 'Laga berikutnya'}</h3>{@render berikutnya('j')}{@render siapkan('Lanjut')}</div>
            </div>
          </div>
        {:else if v.phase === 'over'}
          <div class="lembar" class:lebar={v.riwayat.length > 1}>
            <div class="juara">{@render kaus(pe[v.urut[0]].klub, 'j', 'size-20')}<h2>{judulAkhir}</h2><p>{KLUB[pe[v.urut[0]].klub].nama}{#if v.mode === 'bareng' && pe[v.urut[0]].orang.length} · {pe[v.urut[0]].orang.map(nama).join(', ')}{/if}</p></div>
            <div class:dua={v.riwayat.length > 1}>
              {#if v.mode === 'liga'}<div class="samping">{@render tabel()}</div>{:else if v.mode === 'gugur'}<ol class="urutan">{#each klasemen as p, i (p.i)}<li class:milikku={p.i === aku}><b>{i + 1}</b>{@render kaus(p.klub, `u${i}`, 'size-7')}<span class="truncate">{namaP(p)}</span><small>{p.menang} menang, {p.gol} gol</small></li>{/each}</ol>{/if}
              <div class="samping">{#each [...babak].reverse() as b, k (k)}{#if babak.length > 1}<h3>{b.judul}</h3>{/if}<ul class="daftar">{#each b.r as c, i (i)}{@render baris(c, `o${k}${i}`)}{/each}</ul>{/each}</div>
            </div>
            <Lagi />
          </div>
        {/if}
      </div>
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline"><b>Sentuh dan geser</b> di kiri untuk lari, geser lebih jauh untuk lari kencang. <b>Tahan lalu lepas</b> tombol tendang untuk mengatur tenaganya. Lebih lega kalau HP dimiringkan dan <b>layar penuh</b>.</span>
    <span class="pointer-coarse:hidden"><b>W A S D</b> / panah lari · <b>Shift</b> lari kencang · <b>J</b> oper/rebut · <b>K</b> tembak/seluncur · <b>L</b> umpan lambung · <b>I</b> terobosan · <b>Q</b> ganti pemain · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.tarkam.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { background: #0f2018; touch-action: manipulation; -webkit-touch-callout: none; container-type: size; }
  .stage > canvas { touch-action: none; outline: none; }
  .kaus { display: inline-block; flex: none; } .kaus :global(svg) { display: block; width: 100%; height: 100%; }
  .chip { display: inline-flex; max-width: 100%; border-radius: 0.8rem; background: rgb(10 18 26 / 0.84); padding: 0.25rem 0.75rem; font-size: 0.82rem; font-weight: 600; text-align: center; }
  .atas { position: absolute; inset: 0 0 auto; display: flex; flex-direction: column; align-items: stretch; gap: 0.4rem; padding: 0.5rem; pointer-events: none; }
  .atas :global(button) { pointer-events: auto; }
  .papan { display: flex; align-items: stretch; overflow: hidden; border-radius: 0.7rem; background: rgb(10 18 26 / 0.88); font-size: 0.95rem; box-shadow: 0 2px 0 rgb(0 0 0 / 0.35); }
  .klub { display: flex; align-items: center; gap: 0.3rem; border-bottom: 4px solid var(--w); padding: 0.15rem 0.5rem 0.05rem; letter-spacing: 0.02em; }
  .klub.kita b { color: #ffe23d; }
  .skor { display: flex; min-width: 4rem; align-items: center; justify-content: center; gap: 0.3rem; background: #f4f6f2; color: #10181f; padding: 0 0.5rem; font-family: var(--font-display, inherit); font-size: 1.35rem; line-height: 1; font-variant-numeric: tabular-nums; } .skor i { font-style: normal; opacity: 0.5; }
  .menit { display: grid; min-width: 2.9rem; place-items: center; background: #1f7a3f; padding: 0 0.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .adu { display: flex; align-self: flex-start; flex-direction: column; gap: 0.15rem; border-radius: 0.7rem; background: rgb(10 18 26 / 0.86); padding: 0.3rem 0.6rem; font-size: 0.85rem; } .adu span { display: flex; align-items: center; gap: 0.3rem; } .adu b:first-child { width: 2.6rem; } .adu b:last-child { margin-left: auto; padding-left: 0.4rem; }
  .adu i { width: 0.85rem; height: 0.85rem; border-radius: 50%; border: 2px solid rgb(255 255 255 / 0.6); } .adu i.masuk { background: #35d07f; border-color: #35d07f; } .adu i.gagal { background: #ef4b3c; border-color: #ef4b3c; }
  .lain { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; } .lain button { border-radius: 0.6rem; background: rgb(10 18 26 / 0.84); padding: 0.25rem 0.6rem; font-size: 0.78rem; font-weight: 700; } .lain button.aktif { background: #ffe23d; color: #1a1a10; }
  .ulang { align-self: flex-start; display: flex; align-items: center; gap: 0.4rem; border-radius: 0.6rem; background: #c81e2b; padding: 0.2rem 0.7rem; font-size: 0.85rem; font-weight: 800; } .ulang i { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: #fff; animation: kedip 1s infinite; }
  .tengah { position: absolute; inset: 15% 0 auto; display: flex; flex-direction: column; align-items: center; gap: 0.6rem; padding: 0 1rem; text-align: center; pointer-events: none; }
  .kabar { display: flex; flex-direction: column; border-radius: 0.9rem; background: rgb(10 18 26 / 0.86); border-left: 6px solid var(--w); padding: 0.3rem 1rem; animation: masuk 0.3s cubic-bezier(0.2, 1.4, 0.5, 1); } .kabar span { font-size: 0.85rem; }
  .kabar.besar b { font-family: var(--font-display, inherit); font-size: clamp(1.9rem, 7cqw, 3.2rem); line-height: 1.05; } .kabar.besar span { font-size: 1.05rem; font-weight: 700; }
  .stat { display: flex; width: 100%; max-width: 23rem; flex-direction: column; gap: 0.4rem; border-radius: 1rem; background: rgb(10 18 26 / 0.9); padding: 0.7rem 1rem; }
  .banding { display: grid; grid-template-columns: 1fr auto 1fr; gap: 0.15rem 0.8rem; font-size: 0.9rem; font-variant-numeric: tabular-nums; } .banding span { color: rgb(255 255 255 / 0.8); }
  .bawah { position: absolute; left: 0; bottom: 0; display: flex; max-width: 62%; flex-direction: column; align-items: flex-start; gap: 0.35rem; padding: 0.6rem; pointer-events: none; }
  .aku { display: flex; width: 10.5rem; flex-direction: column; gap: 0.25rem; border-radius: 0.7rem; background: rgb(10 18 26 / 0.84); border-left: 5px solid #ffe23d; padding: 0.25rem 0.6rem 0.4rem; font-size: 0.85rem; font-weight: 600; } .aku b { color: #ffe23d; }
  .kartu { display: inline-block; width: 0.5rem; height: 0.7rem; margin-left: 0.35rem; border-radius: 1px; background: #ffe23d; }
  .napas { height: 0.4rem; overflow: hidden; border-radius: 1rem; background: rgb(255 255 255 / 0.2); } .napas i { display: block; height: 100%; border-radius: 1rem; background: #4fe08a; transition: width 0.15s linear; } .napas i.tipis { background: #ff6a4d; }
  .radar { position: absolute; left: 50%; bottom: 0.5rem; width: 9.4rem; transform: translateX(-50%); pointer-events: none; opacity: 0.92; transition: opacity 0.2s; } .radar.sembunyi { opacity: 0; }
  .jari { position: absolute; right: 0.9rem; bottom: 1rem; grid-template-columns: repeat(3, 2.15rem); grid-template-rows: repeat(3, 2.15rem); }
  .aksi { display: grid; width: 4.3rem; height: 4.3rem; place-items: center; border-radius: 50%; border: 2px solid rgb(255 255 255 / 0.55); font-size: 0.74rem; font-weight: 800; touch-action: none; -webkit-user-select: none; user-select: none; translate: -50% -50%; position: absolute; }
  .jari { display: none; width: 11.4rem; height: 11.4rem; } @media (pointer: coarse) { .jari { display: block; } }
  .biru { left: 50%; top: 19%; background: rgb(31 111 214 / 0.86); } .merah { left: 81%; top: 50%; background: rgb(214 36 50 / 0.88); } .kuning { left: 19%; top: 50%; background: rgb(184 118 8 / 0.9); } .hijau { left: 50%; top: 81%; background: rgb(22 133 72 / 0.88); }
  .aksi.tahan { scale: 0.92; border-color: #ffe23d; }
  .stik { position: absolute; width: 6.6rem; height: 6.6rem; margin: -3.3rem 0 0 -3.3rem; border-radius: 50%; border: 3px solid rgb(255 255 255 / 0.5); background: rgb(10 18 26 / 0.3); pointer-events: none; } .stik.lari { border-color: #ffe23d; }
  .stik.pudar { opacity: 0.55; margin-top: 0; } .stik i { position: absolute; left: 50%; top: 50%; width: 3rem; height: 3rem; margin: -1.5rem; border-radius: 50%; background: rgb(255 255 255 / 0.86); }
  @media (pointer: coarse) { .bawah.main { bottom: auto; top: 3.4rem; padding-top: 0; } @container (max-aspect-ratio: 19/20) { .radar { left: 0.6rem; top: 8.6rem; bottom: auto; transform: none; } } }
  @container (max-aspect-ratio: 19/20) { .radar { width: 4.6rem; } }
  @container (max-width: 30rem) { .papan { font-size: 0.82rem; } .klub { padding: 0.1rem 0.35rem 0; } .skor { min-width: 3.3rem; font-size: 1.15rem; } .menit { min-width: 2.4rem; } }

  .lapis { position: absolute; inset: 0; z-index: 10; display: flex; overflow-y: auto; background: rgb(8 18 14 / 0.55); padding: 2.8rem 0.6rem 0.6rem; }
  .lembar { display: flex; width: 100%; max-width: 32rem; margin: auto; flex-direction: column; align-items: stretch; gap: 0.75rem; border-radius: 1.3rem; border: 2px solid rgb(255 255 255 / 0.2); background: rgb(14 32 26 / 0.95); padding: 0.9rem 1rem 1rem; } .lembar.lebar { max-width: 60rem; }
  .kepala { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.1rem 1rem; } .kepala h2, .juara h2 { font-family: var(--font-display, inherit); font-size: 1.5rem; font-weight: 800; line-height: 1.15; color: #ffe23d; } .kepala p { font-size: 0.9rem; font-weight: 700; } .kepala p span { display: block; font-size: 0.78rem; font-weight: 500; color: rgb(255 255 255 / 0.82); }
  .dua { display: grid; gap: 0.9rem; } @container (min-width: 40rem) { .dua { grid-template-columns: 1.25fr 1fr; align-items: start; } .kepala p { text-align: right; } }
  .samping { display: flex; min-width: 0; flex-direction: column; gap: 0.55rem; } .samping h3 { font-size: 0.9rem; font-weight: 700; color: rgb(255 255 255 / 0.9); }
  .grid-klub { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.4rem; }
  .pilih-klub { position: relative; display: flex; min-width: 0; flex-direction: column; align-items: center; gap: 0.15rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.08); padding: 0.4rem 0.2rem; font-size: 0.72rem; font-weight: 700; line-height: 1.1; } .pilih-klub:hover:not(:disabled) { background: rgb(255 255 255 / 0.17); } .pilih-klub.aktif { background: rgb(255 226 61 / 0.18); box-shadow: 0 0 0 2.5px #ffe23d; }
  .pilih-klub:disabled > :not(em) { opacity: 0.4; } .pilih-klub em { position: absolute; top: 0.3rem; max-width: 92%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 0.5rem; background: #10181f; padding: 0.1rem 0.4rem; font-style: normal; font-size: 0.68rem; }
  .rinci { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.8rem; border-radius: 1rem; background: rgb(255 255 255 / 0.08); padding: 0.6rem 0.8rem; }
  .rinci dl { display: grid; width: 100%; grid-template-columns: 1fr 1fr; gap: 0.25rem 1rem; font-size: 0.8rem; font-weight: 700; } .rinci dl div { display: flex; align-items: center; gap: 0.4rem; } .rinci dt { width: 3.7rem; } .rinci dd { height: 0.5rem; flex: 1; overflow: hidden; border-radius: 1rem; background: rgb(255 255 255 / 0.16); } .rinci dd i { display: block; height: 100%; border-radius: 1rem; background: #ffe23d; transition: width 0.25s; }
  .regu { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.82rem; } .regu > div { min-width: 0; border-radius: 0.8rem; background: rgb(255 255 255 / 0.08); padding: 0.45rem 0.6rem; } .regu p { display: flex; align-items: center; gap: 0.35rem; }
  .daftar { display: flex; flex-direction: column; gap: 0.3rem; }
  .temu { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 0.5rem; border-radius: 0.7rem; background: rgb(255 255 255 / 0.07); padding: 0.25rem 0.5rem; font-size: 0.85rem; font-weight: 600; } .milikku { background: rgb(255 226 61 / 0.17) !important; }
  .sisi { display: flex; min-width: 0; align-items: center; gap: 0.35rem; } .sisi.kanan { justify-content: flex-end; text-align: right; } .sisi.kalah { opacity: 0.62; }
  .angka-skor { min-width: 2.6rem; text-align: center; font-variant-numeric: tabular-nums; } .angka-skor small { display: block; font-size: 0.68rem; font-weight: 600; color: rgb(255 255 255 / 0.8); }
  .tabel { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; table-layout: fixed; } .tabel th { font-weight: 600; color: rgb(255 255 255 / 0.75); } .tabel th, .tabel td { padding: 0.22rem 0.15rem; text-align: center; } .tabel th:nth-child(1) { width: 1.6rem; } .tabel th:nth-child(n + 3) { width: 1.9rem; } .tabel th:nth-child(3), .tabel th:last-child { width: 2.6rem; } .tabel td:nth-child(2) { text-align: left; } .tabel tbody tr + tr { border-top: 1px solid rgb(255 255 255 / 0.1); }
  .urutan { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.88rem; font-weight: 600; } .urutan li { display: flex; min-width: 0; align-items: center; gap: 0.5rem; border-radius: 0.7rem; background: rgb(255 255 255 / 0.07); padding: 0.2rem 0.6rem; } .urutan li:first-child b { color: #ffe23d; } .urutan b { width: 1rem; } .urutan small { margin-left: auto; flex: none; font-size: 0.72rem; color: rgb(255 255 255 / 0.8); }
  .juara { display: flex; flex-direction: column; align-items: center; text-align: center; } .juara h2 { font-size: 1.9rem; }
  .kaki { position: sticky; bottom: -0.6rem; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; margin: 0 -1rem -1rem; border-radius: 0 0 1.2rem 1.2rem; background: linear-gradient(transparent, rgb(14 32 26) 30%); padding: 0.9rem 1rem 0.9rem; }
  .utama { align-self: center; border-radius: 0.9rem; background: #ffe23d; color: #1c1a08; padding: 0.55rem 1.5rem; font-weight: 800; box-shadow: 0 4px 0 #a8900c; } .utama:hover { background: #fff07a; } .utama.sudah { background: #2b4a3e; color: #fff; box-shadow: 0 4px 0 #16281f; }
  .pop { animation: masuk 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes masuk { from { transform: translateY(0.8rem) scale(0.9); opacity: 0; } }
  @keyframes kedip { 50% { opacity: 0.25; } }
  @media (prefers-reduced-motion: reduce) { .pop, .kabar, .ulang i { animation: none; } }
</style>
