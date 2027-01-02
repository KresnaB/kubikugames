<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import Icon from '../lib/Icon.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { modal } from '../lib/modal.js'
  import { net, act, avatarOf, nameOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { msfx, preloadMancing } from './mancingSound.js'
  import { D, ENAK, IKAN, TIER, hoki, peluang, sebutan, ukuran } from './mancingTarung.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ikut = $derived(v.players.find((p) => p.id === me))
  let saya = $derived(v.saya)
  let full = $derived(layar.penuh)
  const nama = (id) => (id === me ? 'Kamu' : nameOf(id))
  const WARNA = ['#ff4f5e', '#2f9bff', '#ffc928', '#35cf6c', '#b56bff', '#ff8a2b', '#16c9c0', '#ff6fb5']
  const LANGIT = [['#8fd0f4', '#7cc456'], ['#a4dcd4', '#3a8234'], ['#6fd0ff', '#f8e4b0'], ['#6a9a98', '#5c8a40'], ['#ff9a6a', '#2f6fa8'], ['#3f78a8', '#f4faff'], ['#2a1f66', '#2a5ac0'], ['#b04a3a', '#6a8c3c']]
  const angka = (x, d = 1) => x.toLocaleString('id', { maximumFractionDigits: d })
  const rp = (u) => (u < 1000 ? (u ? `Rp${u} rb` : 'Rp0') : u < 1e6 ? `Rp${angka(u / 1000, u < 1e5 ? 2 : 1)} jt` : `Rp${angka(u / 1e6, 2)} M`)
  const berat = (kg) => (kg < 1 ? `${Math.round(kg * 1000)} g` : kg < 1000 ? `${angka(kg, kg < 10 ? 2 : 1)} kg` : `${angka(kg / 1000, 1)} ton`)
  const persen = (x) => { const q = x * 100; return q <= 0 ? '0%' : q < 0.1 ? `${angka(q, 2)}%` : q < 10 ? `${angka(q, 1)}%` : `${Math.round(q)}%` }

  let stageEl = $state(), canvasEl = $state(), engine = null
  let siap3d = $state(false), galat = $state(''), hud = $state.raw(null), foto = $state({}), menuju = $state(null)

  onMount(() => {
    preloadMancing()
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./mancingEngine.js')
        if (gone) return
        engine = new m.MancingEngine(canvasEl, { sfx: msfx, nama: nameOf, kirim: act, getar: (ms) => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(ms), hud: (h) => (hud = h), pesan: (t, w) => umumkan(t, w), usai, foto: (k, u) => (foto[k] = u), pindah: (l) => { menuju = l; if (l != null) kartu = null } })
        await engine.init($state.snapshot(v), me)
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV || navigator.webdriver) window.__mancing = engine // untuk skrip uji
        await engine.panaskan()
        if (gone) return
        siap3d = true; engine.set($state.snapshot(v), me)
        ro = new ResizeObserver(() => engine?.resize()); ro.observe(stageEl)
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    const jam = setInterval(() => (kini = performance.now()), 250)
    return () => { gone = true; clearInterval(jam); ro?.disconnect(); engine?.dispose(); engine = null }
  })
  $effect(() => { const s = $state.snapshot(v), id = me; untrack(() => siap3d && engine?.set(s, id)) })

  // ---------- kabar ----------
  let kabar = $state(null), nk = 0, berita = $state([]), kartu = $state(null), untung = $state(null)
  const umumkan = (teks, w = '#ffd23d', lama = 2200) => (kabar = { teks, w, n: ++nk, sampai: performance.now() + lama })
  const ALASAN = { kecepatan: 'Terlalu cepat! Tunggu sampai pelampungnya tenggelam', telat: 'Ikannya keburu kabur', putus: 'Talinya putus! Lepas gulungan saat tegangannya merah', lepas: 'Ikannya lepas. Jaga talinya tetap kencang' }
  function usai(h, telat) { const t = ALASAN[telat && h === 'batal' ? 'telat' : h]; if (t) umumkan(t, '#ff9a8a', 2800) }
  onDestroy(onEv((e) => {
    if (!['p', 'lempar', 'sentuh', 'gigit', 'tarik', 'usai', 'dapat', 'bayang'].includes(e.k)) return
    if (siap3d) engine?.kejadian(e)
    if (e.k === 'bayang') umumkan('Bayangan raksasa muncul! Lempar ke dekatnya', '#ff6a5a', 5000)
    if (e.k !== 'dapat') return
    const f = IKAN[e.f], aku = e.id === me
    if (aku) {
      const n = ++nk, u = ukuran(f, e.kg); engine?.minta('i' + e.f); kartu = { ...e, ikan: f, u, n }
      setTimeout(() => { msfx(f.tier === 7 ? 'dahsyat' : f.tier >= 4 ? 'istimewa' : f.tier >= 2 ? 'langka' : 'koin'); if (f.tier >= 2) setTimeout(() => msfx('koin'), 700); untung = { h: e.h, n } }, 450)
      setTimeout(() => { if (kartu?.n === n) kartu = null }, f.tier >= 4 ? 5200 : 3600); setTimeout(() => { if (untung?.n === n) untung = null }, 2400)
    } else if (f.tier >= 1) { const n = ++nk; berita = [...berita.slice(-2), { ...e, ikan: f, n }]; setTimeout(() => (berita = berita.filter((b) => b.n !== n)), f.tier >= 4 ? 7000 : 4200); if (f.tier >= 4) msfx('langka', 0.5) }
  }))
  $effect(() => { if (v.phase === 'over') untrack(() => { lupakan(); panel = null; kartu = null; sfx(!ikut || !v.winners.length || v.winners.includes(me) ? 'win' : 'lose') }) })

  // ---------- waktu ----------
  let kini = $state(performance.now()), tiba = $state(performance.now())
  $effect(() => { v; tiba = performance.now(); kini = tiba })
  let sisa = $derived(Math.max(0, Math.ceil((v.left_ms - (kini - tiba)) / 1000)))
  let jamTeks = $derived(`${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, '0')}`)
  let dulu = null
  $effect(() => { const s = sisa, f = v.phase; untrack(() => { if (f === 'main' && s !== dulu && s <= 5 && s > 0 && siap3d) msfx('hitung'); dulu = s }) })

  // ---------- skor ----------
  const skor = (p) => (v.cara === 'berat' ? (p.top ? p.top[1] : 0) : v.cara === 'ragam' ? p.ragam : p.nilai)
  const skorTeks = (p) => (v.cara === 'berat' ? (p.top ? berat(p.top[1]) : '0 kg') : v.cara === 'ragam' ? `${p.ragam} jenis` : rp(p.nilai))
  let urut = $derived(v.players.map((p, i) => ({ ...p, i })).sort((a, b) => skor(b) - skor(a) || a.i - b.i))
  const CARA = { harga: 'Nilai tangkapan terbesar', berat: 'Ikan terberat', ragam: 'Jenis ikan terbanyak' }

  // ---------- masukan ----------
  const tombol = new Set(), ARAH = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }, AKSI = [' ', 'enter']
  let stik = $state(null), tarikan = null, putaran = null, tekanTombol = $state(false), putarKey = 0
  function kirimMasuk() {
    if (!engine) return
    let x = 0, z = 0; for (const k of tombol) if (ARAH[k]) { x += ARAH[k][0]; z += ARAH[k][1] }
    if (stik) { x = stik.x; z = stik.z } const d = Math.max(1, Math.hypot(x, z)); engine.masuk = { x: x / d, z: z / d }
    engine.miring = -(tarikan ? tarikan.m : x / d) // joran miring ke kanan layar = negatif
  }
  const sibuk = () => document.querySelector('[role="dialog"],dialog[open]')
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || sibuk()) return
    const k = e.key.toLowerCase()
    if (ARAH[k] || AKSI.includes(k)) {
      if (!ikut || v.phase === 'over' || (k === 'enter' && g === 'BUTTON')) return
      const baru = !tombol.has(k); tombol.add(k); kirimMasuk(); if (AKSI.includes(k) && baru && !e.repeat) engine?.tekan()
    } else if (k === 'q' || k === 'r') { if (ikut) { tombol.add(k); mulaiPutar() } }
    else if (e.repeat) return
    else if (k === 'f') layarPenuh()
    else if (k === 'e' && ikut) naik()
    else if (k === 't' && ikut) buka('toko')
    else if (k === 'b' && ikut) buka('buku')
    else if (k === 'm' && ikut) buka('peta')
    else if (k === 'escape' && hud && ['tunggu', 'terbang'].includes(hud.f)) engine?.batal()
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { const k = e.key.toLowerCase(); if (!tombol.delete(k)) return; kirimMasuk(); if (AKSI.includes(k)) engine?.lepas() }
  function mulaiPutar() { if (putarKey) return; const f = () => { const a = (tombol.has('r') ? 1 : 0) - (tombol.has('q') ? 1 : 0); if (!a) { putarKey = 0; return } engine?.putar(a * 0.035); putarKey = requestAnimationFrame(f) }; putarKey = requestAnimationFrame(f) }
  function lupakan() { tombol.clear(); stik = null; tarikan = null; putaran = null; tekanTombol = false; if (engine) { engine.urungkan(); kirimMasuk() } }
  // tetikus: kiri melempar dan menggulung, kanan memutar kamera. Jari: kiri stik, kanan kamera. Saat adu tarik, di mana saja menggulung dan geser memiringkan joran
  const adu = () => hud && (hud.f === 'tarung' || hud.f === 'gigit')
  const pegang = (e) => { try { canvasEl.setPointerCapture(e.pointerId) } catch {} }
  function tekan(e) {
    if (!ikut || v.phase === 'over' || !engine) return
    pegang(e); const mouse = e.pointerType === 'mouse'
    if (mouse && e.button === 2) { putaran = { id: e.pointerId, x: e.clientX, y: e.clientY }; return }
    if (mouse || adu()) { if (tarikan) return; tarikan = { id: e.pointerId, x: e.clientX, m: 0 }; mouse ? engine.tekan(e.clientX, e.clientY) : engine.tekan(); return kirimMasuk() }
    const b = stageEl.getBoundingClientRect(); if (e.clientX - b.left > b.width * 0.55 || stik) { putaran ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; return }
    stik = { id: e.pointerId, px: e.clientX - b.left, py: e.clientY - b.top, sx: e.clientX, sy: e.clientY, x: 0, z: 0 }; kirimMasuk()
  }
  function geser(e) {
    if (putaran?.id === e.pointerId) { engine?.putar((e.clientX - putaran.x) * 0.006, (e.clientY - putaran.y) * 0.004); putaran.x = e.clientX; putaran.y = e.clientY; return }
    if (tarikan?.id === e.pointerId) { if (hud?.f === 'ayun') return engine.arahkan(e.clientX, e.clientY); const d = e.clientX - tarikan.x; if (Math.abs(d) > 60) tarikan.x = e.clientX - Math.sign(d) * 60; tarikan.m = Math.abs(d) < 14 ? 0 : Math.max(-1, Math.min(1, d / 45)); return kirimMasuk() }
    if (stik?.id !== e.pointerId) return
    const R = 46; let dx = e.clientX - stik.sx, dy = e.clientY - stik.sy; const d = Math.hypot(dx, dy)
    if (d > R * 1.6) { const u = 1 - (R * 1.6) / d; stik.sx += dx * u; stik.sy += dy * u; stik.px += dx * u; stik.py += dy * u; dx -= dx * u; dy -= dy * u }
    const m = Math.min(1, Math.hypot(dx, dy) / R), s = Math.hypot(dx, dy) || 1, q = m < 0.16 ? 0 : m; stik.x = (dx / s) * q; stik.z = (dy / s) * q; kirimMasuk()
  }
  function lepas(e) { if (putaran?.id === e.pointerId) putaran = null; else if (tarikan?.id === e.pointerId) { tarikan = null; engine?.lepas(); kirimMasuk() } else if (stik?.id === e.pointerId) { stik = null; kirimMasuk() } }
  // tombol besar di HP: tahan untuk mengisi tenaga atau menggulung; geser sambil menahan untuk mengarahkan
  let besarX = 0
  const besar = {
    onpointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); besarX = e.clientX; tekanTombol = true; tarikan = { id: -1, x: e.clientX, m: 0 }; engine?.tekan(); kirimMasuk() },
    onpointermove: (e) => { if (!tekanTombol) return; if (hud?.f === 'ayun') { engine.putar((e.clientX - besarX) * 0.007); besarX = e.clientX } else if (tarikan) { const d = e.clientX - tarikan.x; if (Math.abs(d) > 60) tarikan.x = e.clientX - Math.sign(d) * 60; tarikan.m = stik ? stik.x : Math.abs(d) < 14 ? 0 : Math.max(-1, Math.min(1, d / 45)); kirimMasuk() } },
    onpointerup: () => { tekanTombol = false; tarikan = null; engine?.lepas(); kirimMasuk() }, onpointercancel: () => { tekanTombol = false; tarikan = null; engine?.urungkan(); kirimMasuk() }, oncontextmenu: (e) => e.preventDefault(),
  }
  function naik() { if (hud?.bisaPerahu) { act({ a: 'n' }) } else if (ikut && ikut.pakai[2] < 0) umumkan('Belum punya perahu. Beli di toko (T)') }
  const LABEL = { diam: 'Lempar', ayun: 'Lepas!', terbang: '…', tunggu: 'Tarik', gigit: 'TARIK!', tarung: 'Gulung', hasil: '…', angkat: '…' }

  // ---------- panel ----------
  let panel = $state(null), tab = $state(0), lokBuku = $state(0)
  function buka(p) { if (!siap3d || v.phase === 'over') return; if (panel === p) return (panel = null); lupakan(); panel = p; msfx('buka'); if (p === 'buku') lokBuku = v.lok }
  $effect(() => {
    const p = panel, t = tab, l = lokBuku; if (!p) return
    untrack(() => { if (p === 'toko') for (let i = 0; i < [16, 16, 8, 8][t]; i++) engine?.minta(t === 3 ? 't' + i : `a${t}-${i}`); else if (p === 'buku') for (let i = 0; i < 18; i++) engine?.minta('i' + (l * 18 + i)); else if (p === 'peta') for (let i = 0; i < 8; i++) engine?.minta('i' + (i * 18 + 16)) })
  })
  const TAB = ['Joran', 'Bober', 'Perahu', 'Gaya'], TOPI = ['Caping', 'Topi Ember', 'Kupluk', 'Blangkon', 'Bandana', 'Jilbab', 'Helm', 'Topi Koki']
  const punya = (j, i) => (saya?.punya[j] >> i) & 1
  const sifat = (j, b) => (j === 0 ? [['Keberuntungan', `+${Math.round(b[3] * 100)}`, b[3] / 0.32], ['Kekuatan', angka(b[4]), b[4] / 9.6], ['Gulungan', `${angka(b[5], 2)}x`, (b[5] - 0.8) / 1], ['Lemparan', `${b[6]} m`, b[6] / 38]] : j === 1 ? [['Keberuntungan', `+${Math.round(b[3] * 100)}`, b[3] / 0.17], ['Umpan', `${angka(b[4], 2)}x`, (b[4] - 0.7) / 1.3], ['Kepekaan', `${angka(b[5], 2)}x`, (b[5] - 0.7) / 0.65]] : [['Laju', `${angka(b[3])} m/d`, b[3] / 11], ['Kestabilan', `${Math.round(b[4] * 100)}`, b[4] / 0.35], ['Keberuntungan', `+${Math.round(b[5] * 100)}`, b[5] / 0.06]])
  const ARTI = [['Keberuntungan menaikkan peluang ikan langka. Kekuatan untuk menahan ikan besar, Gulungan mempercepat tarikan.'], ['Umpan membuat ikan lebih cepat menggigit. Kepekaan memberi waktu lebih panjang untuk menarik.'], ['Dengan perahu kamu bisa ke air dalam, tempat para monster. Kestabilan meringankan tarikan ikan.'], ['Ganti penutup kepala kapan saja, gratis.']]
  /** peluang dapat Rare ke atas di air tengah lokasi ini kalau memakai barang itu */
  const langka = (j, i) => { const p = { joran: ikut.pakai[0], bober: ikut.pakai[1], perahu: ikut.pakai[2] }; if (i != null) p[['joran', 'bober', 'perahu'][j]] = i; return peluang(hoki(p, v.lok, j === 2 ? 2 : 1, j === 2), j === 2).slice(2).reduce((a, b) => a + b) }
  function pilih(j, i) { if (j === 3) { act({ a: 'topi', i }); msfx('pakai'); return } if (punya(j, i)) { act({ a: 'pakai', j, i }); msfx('pakai') } else if (saya.uang >= D[['joran', 'bober', 'perahu'][j]][i][2]) { act({ a: 'beli', j, i }); msfx('beli') } }
  function pergi(i) { if (punya(3, i)) { act({ a: 'pergi', i }); panel = null } else if (saya.uang >= D.lokasi[i].harga) { act({ a: 'beli', j: 3, i }); msfx('beli') } }
  let sibukMancing = $derived(!!hud && hud.f !== 'diam')
  let tercatat = $derived(saya ? Object.keys(saya.buku).length : 0)
  const tercatatDi = (l) => (saya ? Object.keys(saya.buku).filter((k) => Math.floor(k / 18) === l).length : 0)

  let chance = $derived(hud && ['ayun', 'tunggu', 'terbang'].includes(hud.f) ? engine?.peluang(hud) : null)
  let panah = $derived(hud?.adu?.arah ? (hud.adu.arah > 0 ? 1 : -1) : 0) // ikan ke kiri layar: joran ke kanan
  let pemula = $derived(ikut && ikut.n < 3)
  let petunjuk = $derived(!hud || !ikut || v.phase !== 'main' ? '' : hud.f === 'diam' ? (pemula ? 'Tahan di air untuk mengisi tenaga, lepas untuk melempar' : '') : hud.f === 'tunggu' ? (pemula ? 'Tunggu pelampungnya tenggelam, baru tarik' : '') : hud.f === 'tarung' ? (hud.adu?.teg > 0.92 ? 'Lepas sebentar!' : panah ? '' : pemula ? 'Tahan untuk menggulung, jaga tali di warna hijau' : '') : '')
  let menangku = $derived(v.winners.includes(me))
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={lupakan} />
<svelte:document onvisibilitychange={lupakan} />

{#snippet lencana(t)}<span class="lencana" style="--t:{TIER[t].warna}">{TIER[t].nama}</span>{/snippet}
{#snippet gbr(k, kelas = '')}{#if foto[k]}<img src={foto[k]} alt="" class={kelas} draggable="false" />{:else}<span class="kosong {kelas}"></span>{/if}{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" onpointerdown={tekan} onpointermove={geser} onpointerup={lepas} onpointercancel={lepas} oncontextmenu={(e) => e.preventDefault()}
      aria-label="Tempat memancing. Bergerak dengan W A S D atau panah, tahan Spasi atau klik lalu lepas untuk melempar kail, tahan lagi untuk menggulung."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#12324a] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyiapkan alat pancing…'}</p></div>
    {:else}
      <div class="atas" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="flex items-start justify-between gap-2">
          <div class="flex min-w-0 flex-wrap gap-1.5">
            {#if saya}<p class="chip uang" aria-label="Uang {rp(saya.uang)}"><i class="koin" aria-hidden="true"></i><b class="tabular-nums">{rp(saya.uang)}</b>{#if untung}{#key untung.n}<span class="untung">+{rp(untung.h)}</span>{/key}{/if}</p>{/if}
            <p class="chip"><b class="tabular-nums {sisa <= 30 ? 'text-[#ff9a8a]' : 'text-[#ffd23d]'}" role="timer">{v.phase === 'tutup' ? 'Habis' : jamTeks}</b><span class="truncate text-white/80">{D.lokasi[v.lok].nama}</span></p>
          </div>
          <div class="flex flex-none gap-1.5">
            {#if ikut && v.phase !== 'over'}
              <button type="button" class="tombol-jendela" onclick={() => buka('toko')} title="Toko (T)" aria-label="Toko"><Icon name="gift" class="size-4" /><span class="lebar">Toko</span></button>
              <button type="button" class="tombol-jendela" onclick={() => buka('buku')} title="Buku ikan (B)" aria-label="Buku ikan"><Icon name="book" class="size-4" /><span class="lebar">Buku</span></button>
              <button type="button" class="tombol-jendela" onclick={() => buka('peta')} title="Peta (M)" aria-label="Peta"><Icon name="pin" class="size-4" /><span class="lebar">Peta</span></button>
            {/if}
            <TombolLayar />
          </div>
        </div>
        {#if v.players.length > 1}
          <ol class="deret" style="--n:{v.players.length > 3 ? Math.ceil(v.players.length / 2) : v.players.length}" aria-label="Peringkat: {CARA[v.cara]}">
            {#each urut as p, k (p.id)}
              <li class="orang" class:aku={p.id === me} class:putus={!p.on && !p.bot} style="--w:{WARNA[p.i % 8]}"><b class="no">{k + 1}</b><span class="min-w-0 flex-1"><span class="block truncate leading-tight">{p.bot ? nama(p.id).replace(/^Bot /, '') : nama(p.id)}</span><span class="nilai">{skorTeks(p)}</span></span>{#if p.lok !== v.lok}<span class="lokasi" title={D.lokasi[p.lok].nama}><Icon name="pin" class="size-3" /></span>{/if}</li>
            {/each}
          </ol>
        {/if}
        <div class="tengah" aria-live="polite">
          {#if v.phase === 'tutup'}<p class="chip awas">Waktu habis! Selesaikan tarikan terakhir</p>{/if}
          {#if kabar && kini < kabar.sampai}{#key kabar.n}<p class="chip kabar" style="border-color:{kabar.w}">{kabar.teks}</p>{/key}{/if}
          {#each berita as b (b.n)}<p class="chip kabar lama" style="border-color:{b.ikan.tier ? TIER[b.ikan.tier].warna : 'transparent'}"><span class="truncate">{avatarOf(b.id)} {nama(b.id)}</span><b style="color:{TIER[b.ikan.tier].warna}">{b.ikan.nama}</b><span class="whitespace-nowrap text-white/80">{berat(b.kg)}</span></p>{/each}
        </div>
      </div>

      {#if hud?.f === 'gigit'}
        <div class="gigit" aria-live="assertive"><span class="besar">TARIK!</span><i style="--s:{hud.sisa}"></i></div>
      {/if}
      {#if panah && hud.f === 'tarung'}
        <div class="panah {panah > 0 ? 'kanan' : 'kiri'}" class:pas={hud.adu.lawan > 0} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4l8 8-8 8M13 4l8 8-8 8" /></svg><span>{hud.adu.lawan > 0 ? 'Bagus!' : 'Miringkan'}</span></div>
      {/if}

      {#if v.phase !== 'over' && !kartu}
        <div class="bawah" style={full ? 'padding-bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          {#if hud?.adu}
            {@const a = hud.adu}
            <div class="adu" role="group" aria-label="Adu tarik">
              <div class="jalur" aria-hidden="true"><span class="renang" style="left:{a.p * 100}%"><svg viewBox="0 0 32 20"><path d="M2 10C7 2 18 1 24 8l6-5v14l-6-5C18 19 7 18 2 10z" fill={TIER[a.tier].warna} stroke="#101828" stroke-width="2" stroke-linejoin="round" transform="scale(-1 1) translate(-32 0)" /></svg></span></div>
              <div class="teg" class:enak={a.enak} class:bahaya={a.teg > ENAK[1]} role="meter" aria-label="Tegangan tali" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(a.teg * 100)}>
                <i class="hijau" style="left:{ENAK[0] * 100}%;width:{(ENAK[1] - ENAK[0]) * 100}%"></i><i class="merah" style="left:{ENAK[1] * 100}%"></i><i class="jarum" style="left:{Math.min(100, a.teg * 100)}%"></i>
              </div>
              <div class="flex justify-between text-[0.72rem] font-semibold"><span>Tegangan tali</span><span>Tenaga ikan {Math.round(a.st * 100)}%</span></div>
            </div>
          {:else if hud?.f === 'ayun'}
            <div class="daya" role="meter" aria-label="Tenaga lempar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(hud.daya * 100)}><i style="width:{hud.daya * 100}%"></i></div>
          {/if}
          {#if chance && hud.zona != null}
            <div class="peluang" aria-label="Peluang tiap tier">
              <span class="chip kecil"><b>{D.zona[hud.zona][0]}</b>{#if hud.kawanan}<span class="text-[#8dffb0]">Kawanan ikan!</span>{/if}{#if hud.bayang}<span class="text-[#ff9a8a]">Bayangan raksasa!</span>{/if}</span>
              <ul>{#each chance as c, t (t)}<li style="--t:{TIER[t].warna}" class:nol={c === 0}><i></i>{TIER[t].nama}<b>{persen(c)}</b></li>{/each}</ul>
            </div>
          {/if}
          {#if petunjuk}<p class="chip petunjuk" class:geserkan={hud.bisaPerahu && !sibukMancing}>{petunjuk}</p>{/if}
          {#if !ikut}<p class="chip">Kamu menonton</p>{/if}
        </div>
        {#if ikut}
          <div class="jari" style={full ? 'bottom:max(1rem,env(safe-area-inset-bottom));right:max(.9rem,env(safe-area-inset-right))' : ''}>
            {#if hud?.bisaPerahu && !sibukMancing}<button type="button" class="perahu" onclick={naik} aria-label={hud.naik ? 'Turun dari perahu' : 'Naik perahu'}><svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15h18l-2.500 5h-13zM11 3v9M11 4l6 8h-6M11 6l-4 6h4" /></svg><span>{hud.naik ? 'Turun' : 'Naik perahu'} <kbd>E</kbd></span></button>{/if}
            {#if hud}<button type="button" class="aksi hidden pointer-coarse:grid" class:genting={hud.f === 'gigit'} class:tahan={tekanTombol} style="--p:{hud.f === 'ayun' ? hud.daya : hud.adu ? hud.adu.p : 0}" {...besar}><span>{LABEL[hud.f]}</span></button>{/if}
          </div>
          {#if stik}<div class="stik" style="left:{stik.px}px;top:{stik.py}px"><i style="transform:translate({stik.x * 46}px,{stik.z * 46}px)"></i></div>
          {:else if pemula && hud?.f === 'diam'}<div class="stik pudar hidden pointer-coarse:block" style="left:5rem;bottom:1.4rem"><i></i></div>{/if}
        {/if}
      {/if}

      {#if kartu}
        {#key kartu.n}
          <button type="button" class="tangkapan" style="--t:{TIER[kartu.ikan.tier].warna}" class:hebat={kartu.ikan.tier >= 4} onclick={() => (kartu = null)} aria-live="polite">
            {@render gbr('i' + kartu.f, 'gambar')}
            <span class="isi">
              <span class="flex flex-wrap items-center gap-1.5">{@render lencana(kartu.ikan.tier)}{#if kartu.baru}<span class="tanda">Jenis baru!</span>{:else if kartu.rekor}<span class="tanda">Rekor berat!</span>{/if}</span>
              <span class="nama">{kartu.ikan.nama}</span>
              <span class="rinci"><b>{berat(kartu.kg)}</b><span>{sebutan(kartu.u)}</span></span>
              <span class="harga">+{rp(kartu.h)}</span>
            </span>
          </button>
        {/key}
      {/if}

      {#if menuju != null}<div class="tirai" style="--a:{LANGIT[menuju][0]};--b:{LANGIT[menuju][1]}"><p class="font-display text-2xl font-bold">Menuju {D.lokasi[menuju].nama}…</p></div>{/if}

      {#if panel && saya && ikut}
        <div class="absolute inset-0 z-20 flex bg-black/55 p-2 sm:p-4" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) panel = null }}>
          <div class="lembar" role="dialog" aria-modal="true" aria-label={panel === 'toko' ? 'Toko alat pancing' : panel === 'buku' ? 'Buku ikan' : 'Peta lokasi'} use:modal={() => (panel = null)}>
            <div class="kepala">
              <h2 class="font-display text-lg font-bold sm:text-xl">{panel === 'toko' ? 'Toko' : panel === 'buku' ? 'Buku ikan' : 'Peta'}</h2>
              <p class="chip uang !bg-black/40"><i class="koin" aria-hidden="true"></i><b class="tabular-nums">{rp(saya.uang)}</b></p>
              <button type="button" class="tombol-jendela ml-auto" onclick={() => (panel = null)} aria-label="Tutup"><Icon name="x" class="size-4" /></button>
            </div>
            {#if panel === 'toko'}
              <div class="tab" role="tablist">{#each TAB as t, i (t)}<button type="button" role="tab" aria-selected={tab === i} class:aktif={tab === i} onclick={() => (tab = i)}>{t}</button>{/each}</div>
              <p class="arti">{ARTI[tab]}</p>
              {#if sibukMancing && tab < 2}<p class="arti !text-[#ffd23d]">Gulung dulu kailmu untuk mengganti joran atau bober.</p>{/if}
              <div class="gulir">
                {#if tab === 3}
                  <div class="kisi gaya">{#each TOPI as t, i (t)}<button type="button" class="barang" class:dipakai={ikut.topi === i} aria-pressed={ikut.topi === i} onclick={() => pilih(3, i)}>{@render gbr('t' + i, 'foto')}<b>{t}</b></button>{/each}</div>
                {:else}
                  <div class="kisi">
                    {#each D[['joran', 'bober', 'perahu'][tab]] as b, i (b[0])}
                      {@const ada = punya(tab, i)}
                      {@const pakai = ikut.pakai[tab] === i}
                      {@const q = langka(tab, i)}
                      <article class="barang" class:dipakai={pakai} style="--t:{TIER[b[1]].warna}">
                        {@render gbr(`a${tab}-${i}`, 'foto')}
                        <div class="ket"><div class="flex flex-wrap items-center gap-x-1.5">{@render lencana(b[1])}<b>{b[0]}</b></div>
                          <dl>{#each sifat(tab, b) as [n, t, p] (n)}<div><dt>{n}</dt><dd><i style="width:{Math.max(4, Math.min(100, p * 100))}%"></i></dd><dd class="v">{t}</dd></div>{/each}</dl>
                          <p class="peluangnya">Rare ke atas <b>{persen(q)}</b> {#if !pakai && ikut.pakai[tab] >= 0}{@const s = q - langka(tab)}{#if Math.abs(s) > 0.0005}<span class={s > 0 ? 'text-[#8dffb0]' : 'text-[#ff9a8a]'}>{s > 0 ? '+' : '−'}{persen(Math.abs(s))}</span>{/if}{/if}</p>
                        </div>
                        <button type="button" class="beli" class:punya={ada} disabled={pakai || (!ada && saya.uang < b[2]) || (sibukMancing && tab < 2)} onclick={() => pilih(tab, i)}>{pakai ? 'Dipakai' : ada ? 'Pakai' : rp(b[2])}</button>
                      </article>
                    {/each}
                  </div>
                {/if}
              </div>
            {:else if panel === 'buku'}
              <p class="arti">{tercatat} dari {IKAN.length} jenis sudah tertangkap.</p>
              <div class="tab gulirX" role="tablist">{#each D.lokasi as l, i (l.id)}<button type="button" role="tab" aria-selected={lokBuku === i} class:aktif={lokBuku === i} onclick={() => (lokBuku = i)}>{l.nama} <small>{tercatatDi(i)}/18</small></button>{/each}</div>
              <div class="gulir"><div class="kisi ikan">
                {#each IKAN.slice(lokBuku * 18, lokBuku * 18 + 18) as f (f.no)}
                  {@const b = saya.buku[f.no]}
                  <article class="barang" class:belum={!b} style="--t:{TIER[f.tier].warna}">{@render gbr('i' + f.no, 'foto')}<div class="ket">{@render lencana(f.tier)}<b>{b ? f.nama : '???'}</b><span>{b ? `${b[0]}x, terberat ${berat(b[1])}` : `${berat(f.min)} sampai ${berat(f.max)}`}</span></div></article>
                {/each}
              </div></div>
            {:else}
              <p class="arti">Lokasi yang lebih mahal ikannya lebih besar dan lebih beruntung. Sekali dibuka, bisa dikunjungi kapan saja.</p>
              <div class="gulir"><div class="kisi peta">
                {#each D.lokasi as l, i (l.id)}
                  {@const ada = punya(3, i)}
                  <article class="tempat" class:dipakai={v.lok === i} style="--a:{LANGIT[i][0]};--b:{LANGIT[i][1]}">
                    <div class="pemandangan">{@render gbr('i' + (i * 18 + 16), `penunggu${saya.buku[i * 18 + 16] ? '' : ' gelap'}`)}</div>
                    <div class="ket"><b>{l.nama}</b><span>Keberuntungan +{angka(l.hoki * 100)}, {tercatatDi(i)}/18 jenis</span></div>
                    <button type="button" class="beli" class:punya={ada} disabled={v.lok === i || sibukMancing || (!ada && saya.uang < l.harga)} onclick={() => pergi(i)}>{v.lok === i ? 'Di sini' : ada ? 'Pergi' : `Buka ${rp(l.harga)}`}</button>
                  </article>
                {/each}
              </div></div>
            {/if}
          </div>
        </div>
      {/if}

      {#if v.phase === 'over'}
        <div class="absolute inset-0 z-10 flex overflow-y-auto bg-black/50 p-3">
          <div class="akhir pop">
            <h2 class="font-display text-2xl font-bold text-[#ffd23d]">{v.players.length === 1 ? 'Waktunya pulang!' : !v.winners.length ? 'Tidak ada yang dapat ikan' : menangku ? (v.winners.length > 1 ? 'Seri di puncak!' : 'Kamu juaranya!') : `${v.winners.map(nama).join(' & ')} juaranya!`}</h2>
            <p class="text-sm text-white/80">{CARA[v.cara]}</p>
            <ol class="flex w-full flex-col gap-1.5">
              {#each urut as p (p.id)}
                <li class="flex items-center gap-2 rounded-xl border-l-4 px-2.5 py-1.5 text-left {v.winners.includes(p.id) ? 'bg-[#ffd23d]/15' : 'bg-white/8'}" style="border-color:{WARNA[p.i % 8]}">
                  <span class="text-2xl">{avatarOf(p.id)}</span><span class="min-w-0 flex-1"><b class="block truncate">{nama(p.id)}</b><span class="block text-xs text-white/75">{p.n} ikan, {p.ragam} jenis{#if p.top}, terberat {IKAN[p.top[0]].nama} {berat(p.top[1])}{/if}</span></span>
                  <b class="font-display text-lg tabular-nums">{skorTeks(p)}</b>
                </li>
              {/each}
            </ol>
            {#if saya && v.simpan}<p class="text-xs text-white/75">Uang, alat, dan buku ikanmu tersimpan untuk permainan berikutnya.</p>{/if}
            <Lagi />
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline"><b>Geser sisi kiri</b> untuk jalan, sisi kanan untuk memutar kamera. Tahan <b>Lempar</b>, lepas untuk melempar. Saat ikan melawan, tahan untuk menggulung dan geser untuk memiringkan joran.</span>
    <span class="pointer-coarse:hidden"><b>W A S D</b> / panah bergerak · tahan <b>klik</b> atau <b>Spasi</b> lalu lepas untuk melempar · <b>klik kanan</b> atau <b>Q R</b> kamera · <b>E</b> perahu · <b>T</b> toko · <b>B</b> buku · <b>M</b> peta · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.mancing.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { background: #12324a; touch-action: manipulation; -webkit-touch-callout: none; container-type: size; }
  .stage canvas { touch-action: none; outline: none; cursor: crosshair; }
  .atas { position: absolute; inset: 0 0 auto; display: flex; flex-direction: column; gap: 0.4rem; padding: 0.5rem; pointer-events: none; }
  .lebar { display: none; } @container (min-width: 46rem) { .lebar { display: inline; } }
  .chip { position: relative; display: inline-flex; max-width: 100%; align-items: center; gap: 0.45rem; border-radius: 0.8rem; border: 2px solid transparent; background: rgb(13 24 40 / 0.84); padding: 0.25rem 0.7rem; font-size: 0.82rem; font-weight: 600; }
  .chip.awas { background: #b3261e; font-weight: 700; } .chip.kecil { padding: 0.1rem 0.55rem; font-size: 0.74rem; }
  .chip.kabar { animation: kabar 0.25s; } .chip.petunjuk { border-color: rgb(255 255 255 / 0.25); }
  .koin { width: 1rem; height: 1rem; flex: none; border-radius: 50%; border: 2px solid #b87708; background: #ffd23d; box-shadow: inset 0 0 0 2px #ffe99a; }
  .untung { position: absolute; left: 0; top: calc(100% + 0.3rem); z-index: 4; white-space: nowrap; border-radius: 0.7rem; background: #ffd23d; padding: 0.1rem 0.6rem; color: #201400; font-size: 1rem; font-weight: 800; animation: untung 2.3s forwards; }
  .deret { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 0.25rem; }
  .orang { display: flex; min-width: 0; align-items: center; gap: 0.3rem; border-radius: 0.65rem; border-left: 4px solid var(--w); background: rgb(13 24 40 / 0.78); padding: 0.12rem 0.4rem; font-size: 0.7rem; font-weight: 700; }
  .orang.aku { background: color-mix(in oklab, var(--w) 32%, rgb(13 24 40 / 0.9)); } .orang.putus { opacity: 0.5; }
  .no { font-size: 0.85rem; } .nilai { display: block; color: #ffe9b0; font-size: 0.7rem; line-height: 1.1; font-variant-numeric: tabular-nums; } .lokasi { opacity: 0.8; }
  @container (min-width: 46rem) { .deret { width: 10.2rem; grid-template-columns: 1fr; } .tengah { position: absolute; left: 50%; top: 0.5rem; width: 60%; transform: translateX(-50%); margin-top: 2.6rem; } }
  .tengah { display: flex; flex-direction: column; align-items: center; gap: 0.3rem; text-align: center; }
  .gigit { position: absolute; left: 50%; top: 27%; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; transform: translateX(-50%); pointer-events: none; }
  @container (min-width: 46rem) { .gigit { top: 15%; } }
  .besar { font-family: var(--font-display, inherit); font-size: clamp(3rem, 14cqw, 5.2rem); font-weight: 800; line-height: 1; color: #ffd23d; text-shadow: 0 4px 0 #7a3a00, 0 0 18px rgb(0 0 0 / 0.5); animation: detak 0.28s infinite alternate; }
  .gigit i { width: 11rem; height: 0.7rem; border-radius: 1rem; background: linear-gradient(90deg, #ffd23d calc(var(--s) * 100%), rgb(0 0 0 / 0.5) 0); border: 2px solid #fff; }
  .panah { position: absolute; top: 46%; display: flex; flex-direction: column; align-items: center; color: #fff; font-size: 0.9rem; font-weight: 800; text-shadow: 0 2px 4px #000; pointer-events: none; animation: dorong 0.45s infinite alternate; }
  .panah svg { width: clamp(3.4rem, 13cqw, 5.4rem); filter: drop-shadow(0 3px 3px rgb(0 0 0 / 0.5)); } .panah.kanan { right: 7%; } .panah.kiri { left: 7%; --d: -1; } .panah.kiri svg { transform: scaleX(-1); } .panah.pas { color: #7dff9a; }
  .bawah { position: absolute; inset: auto 0 0; display: flex; flex-direction: column; align-items: center; gap: 0.45rem; padding: 0 0.6rem 0.75rem; pointer-events: none; }
  @media (pointer: coarse) { .bawah { padding-bottom: 8.2rem; } @container (min-width: 46rem) { .bawah { padding: 0 11rem 0.6rem; } } }
  .adu { width: min(100%, 26rem); border-radius: 1rem; background: rgb(13 24 40 / 0.86); padding: 0.5rem 0.8rem 0.45rem; }
  .jalur { position: relative; height: 1.3rem; margin: 0 0.9rem 0.3rem; border-bottom: 3px dashed rgb(255 255 255 / 0.35); } .jalur::after { content: ''; position: absolute; right: -0.9rem; bottom: -0.45rem; width: 0.8rem; height: 0.8rem; border-radius: 50%; background: #7dff9a; }
  .renang { position: absolute; bottom: -0.55rem; width: 2rem; margin-left: -1rem; transition: left 0.1s linear; }
  .teg { position: relative; height: 1.35rem; overflow: hidden; border-radius: 0.6rem; border: 2px solid rgb(255 255 255 / 0.5); background: #2b4258; } .teg .hijau { position: absolute; inset-block: 0; background: #1f9d55; } .teg.enak .hijau { background: #35e07a; } .teg .merah { position: absolute; inset: 0 0 0 auto; background: #b3261e; } .teg.bahaya .merah { background: #ff4030; animation: kedip 0.2s infinite alternate; }
  .jarum { position: absolute; inset-block: -2px; width: 0.42rem; margin-left: -0.21rem; border-radius: 0.2rem; background: #fff; box-shadow: 0 0 0 2px #101828; }
  .daya { width: min(80%, 18rem); height: 1.1rem; overflow: hidden; border-radius: 1rem; border: 2px solid #fff; background: rgb(13 24 40 / 0.8); } .daya i { display: block; height: 100%; background: linear-gradient(90deg, #7dff9a, #ffd23d, #ff6a4a) 0 0 / 18rem 100%; }
  .peluang { display: flex; max-width: 100%; flex-direction: column; align-items: center; gap: 0.25rem; } .peluang ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.2rem 0.6rem; border-radius: 0.8rem; background: rgb(13 24 40 / 0.8); padding: 0.2rem 0.7rem; font-size: 0.7rem; font-weight: 600; } .peluang li { display: inline-flex; align-items: center; gap: 0.25rem; } .peluang li i { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: var(--t); } .peluang li.nol { opacity: 0.45; } .peluang b { font-variant-numeric: tabular-nums; }
  @container (max-width: 30rem) { .peluang ul { display: grid; grid-template-columns: repeat(4, auto); gap: 0.15rem 0.4rem; padding: 0.25rem 0.5rem; } .peluang li { gap: 0.18rem; font-size: 0.6rem; white-space: nowrap; } .peluang li i { width: 0.5rem; height: 0.5rem; } }
  @media (pointer: coarse) { @container (max-width: 46rem) { .geserkan { margin-right: 6.6rem; } } }
  .jari { position: absolute; right: 0.9rem; bottom: 1rem; display: flex; flex-direction: column; align-items: center; gap: 0.7rem; }
  .perahu { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; border-radius: 1.1rem; border: 2px solid rgb(255 255 255 / 0.4); background: #1f6fd6; padding: 0.4rem 0.7rem; font-size: 0.74rem; font-weight: 700; } .perahu:hover { background: #2f83ee; } kbd { border-radius: 0.3rem; background: rgb(0 0 0 / 0.35); padding: 0 0.3rem; font-family: inherit; } @media (pointer: coarse) { kbd { display: none; } }
  .aksi { position: relative; width: 6.2rem; height: 6.2rem; place-items: center; border-radius: 50%; background: #e05a1c; font-size: 1.05rem; font-weight: 800; box-shadow: 0 5px 0 #8a3209; touch-action: none; -webkit-user-select: none; user-select: none; }
  .aksi::before { content: ''; position: absolute; inset: -6px; border-radius: 50%; background: conic-gradient(#ffd23d calc(var(--p) * 1turn), rgb(255 255 255 / 0.22) 0); -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); mask: radial-gradient(closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); }
  .aksi.genting { background: #ffd23d; color: #3a1c00; animation: detak 0.25s infinite alternate; } .aksi.tahan { transform: translateY(3px) scale(0.97); box-shadow: 0 1px 0 rgb(0 0 0 / 0.5); }
  .stik { position: absolute; width: 7rem; height: 7rem; margin: -3.5rem 0 0 -3.5rem; border-radius: 50%; border: 3px solid rgb(255 255 255 / 0.55); background: rgb(13 24 40 / 0.35); pointer-events: none; } .stik.pudar { opacity: 0.55; margin-top: 0; }
  .stik i { position: absolute; left: 50%; top: 50%; width: 3.2rem; height: 3.2rem; margin: -1.6rem; border-radius: 50%; background: rgb(255 255 255 / 0.88); }
  .lencana { display: inline-block; border-radius: 0.4rem; background: var(--t); padding: 0 0.4rem; color: #101828; font-size: 0.68rem; font-weight: 800; line-height: 1.5; }
  .kosong { display: block; border-radius: 0.6rem; background: rgb(255 255 255 / 0.07); }
  .tangkapan { --k: -50%; position: absolute; left: 50%; bottom: 1rem; z-index: 5; display: flex; width: min(calc(100% - 1.2rem), 25rem); align-items: center; gap: 0.7rem; transform: translateX(var(--k)); overflow: hidden; border-radius: 1.2rem; border: 3px solid var(--t); background: radial-gradient(circle at 20% 50%, color-mix(in oklab, var(--t) 50%, #14233a), #14233a 62%); padding: 0.4rem 0.9rem 0.4rem 0.4rem; text-align: left; animation: muncul 0.4s cubic-bezier(0.2, 1.4, 0.5, 1); }
  .tangkapan.hebat { box-shadow: 0 0 0 4px rgb(255 255 255 / 0.25), 0 0 40px var(--t); } .tangkapan :global(.gambar) { width: 8rem; height: 8rem; flex: none; }
  .isi { display: flex; min-width: 0; flex-direction: column; gap: 0.1rem; } .nama { font-family: var(--font-display, inherit); font-size: 1.35rem; font-weight: 800; line-height: 1.1; } .rinci { display: flex; gap: 0.5rem; font-size: 0.9rem; } .harga { color: #ffe27a; font-size: 1.25rem; font-weight: 800; } .tanda { border-radius: 0.4rem; background: #fff; padding: 0 0.4rem; color: #101828; font-size: 0.68rem; font-weight: 800; line-height: 1.5; }
  @container (min-width: 46rem) { .tangkapan { --k: 0; left: 0.8rem; width: 21rem; } .tangkapan :global(.gambar) { width: 6.6rem; height: 6.6rem; } }
  @media (pointer: coarse) { .tangkapan { bottom: 8rem; } @container (min-width: 46rem) { .tangkapan { bottom: 0.7rem; } } }
  .tirai { position: absolute; inset: 0; z-index: 15; display: grid; place-items: center; background: linear-gradient(var(--a), var(--b)); text-shadow: 0 2px 6px rgb(0 0 0 / 0.6); }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 54rem; height: 100%; max-height: 44rem; flex-direction: column; gap: 0.5rem; border-radius: 1.3rem; border: 2px solid rgb(255 255 255 / 0.2); background: #14233a; padding: 0.7rem; outline: none; }
  .kepala { display: flex; align-items: center; gap: 0.6rem; } .arti { font-size: 0.78rem; color: rgb(255 255 255 / 0.8); }
  .tab { display: flex; gap: 0.3rem; } .tab button { flex: 1; white-space: nowrap; border-radius: 0.7rem; background: rgb(255 255 255 / 0.09); padding: 0.4rem 0.6rem; font-size: 0.82rem; font-weight: 700; } .tab button.aktif { background: #ffd23d; color: #201400; } .tab small { opacity: 0.8; } .gulirX { flex: none; overflow-x: auto; scrollbar-width: none; }
  .gulir { min-height: 0; flex: 1; overflow-y: auto; overscroll-behavior: contain; }
  .kisi { display: grid; grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr)); gap: 0.45rem; } .kisi.gaya { grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); } .kisi.ikan { grid-template-columns: repeat(auto-fill, minmax(8.2rem, 1fr)); }
  .barang { display: grid; grid-template-columns: 5rem minmax(0, 1fr); align-items: center; gap: 0.3rem 0.6rem; border-radius: 0.9rem; border: 2px solid color-mix(in oklab, var(--t, #fff) 35%, transparent); background: rgb(255 255 255 / 0.06); padding: 0.4rem 0.5rem; font-size: 0.82rem; } .barang.dipakai, .tempat.dipakai { border-color: #ffd23d; background: rgb(255 210 61 / 0.12); }
  .barang :global(.foto) { width: 5rem; height: 5rem; } .ket { display: flex; min-width: 0; flex-direction: column; gap: 0.15rem; }
  .gaya .barang, .ikan .barang { display: flex; flex-direction: column; text-align: center; gap: 0.15rem; } .ikan .barang .ket { align-items: center; } .ikan .barang span:not(.lencana):not(.kosong) { font-size: 0.72rem; color: rgb(255 255 255 / 0.8); } .belum :global(img) { filter: brightness(0) opacity(0.55); }
  dl { display: flex; flex-direction: column; gap: 0.1rem; font-size: 0.7rem; } dl div { display: grid; grid-template-columns: 5.2rem 1fr 2.7rem; align-items: center; gap: 0.3rem; } dd:not(.v) { height: 0.4rem; overflow: hidden; border-radius: 1rem; background: rgb(255 255 255 / 0.15); } dd i { display: block; height: 100%; border-radius: 1rem; background: var(--t); } dd.v { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .peluangnya { font-size: 0.72rem; }
  .beli { grid-column: 1 / -1; border-radius: 0.7rem; background: #ffd23d; padding: 0.35rem 0.6rem; color: #201400; font-size: 0.85rem; font-weight: 800; } .beli.punya { background: #2f9b5a; color: #fff; } .beli:hover:not(:disabled) { filter: brightness(1.1); } .beli:disabled { background: rgb(255 255 255 / 0.13); color: rgb(255 255 255 / 0.75); }
  .kisi.peta { grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); } .tempat { display: flex; flex-direction: column; gap: 0.35rem; border-radius: 1rem; border: 2px solid rgb(255 255 255 / 0.15); background: rgb(255 255 255 / 0.06); padding: 0.4rem; font-size: 0.85rem; } .tempat .ket span { font-size: 0.72rem; color: rgb(255 255 255 / 0.8); }
  .pemandangan { display: grid; height: 5.6rem; place-items: center; overflow: hidden; border-radius: 0.7rem; background: linear-gradient(var(--a) 55%, var(--b) 55%); } .pemandangan :global(.penunggu) { width: 7.5rem; height: 7.5rem; background: none; } .pemandangan :global(.gelap) { filter: brightness(0) opacity(0.5); }
  .akhir { display: flex; margin: auto; width: 100%; max-width: 32rem; flex-direction: column; align-items: center; gap: 0.7rem; border-radius: 1.4rem; border: 2px solid rgb(255 255 255 / 0.22); background: #14233a; padding: 1rem; text-align: center; }
  @container (min-width: 46rem) and (max-height: 26rem) { .deret { width: 8.6rem; grid-template-columns: 1fr; } .orang { padding-block: 0; font-size: 0.64rem; } .lembar { padding: 0.5rem 0.7rem; gap: 0.3rem; } .tangkapan :global(.gambar) { width: 6rem; height: 6rem; } .gigit { top: 6%; } .panah { top: 27%; } }
  .pop { animation: muncul2 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes muncul { from { transform: translate(var(--k), 2rem) scale(0.8); opacity: 0; } } @keyframes muncul2 { from { transform: translateY(1rem) scale(0.95); opacity: 0; } } @keyframes detak { to { transform: scale(1.09); } } @keyframes kedip { to { background: #ff9a8a; } } @keyframes dorong { to { transform: translateX(calc(var(--d, 1) * 0.6rem)); } } @keyframes kabar { from { transform: translateY(0.5rem); opacity: 0; } } @keyframes untung { 0% { transform: translateY(0.6rem); opacity: 0; } 12%, 70% { transform: none; opacity: 1; } 100% { transform: translateY(-1rem); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .besar, .aksi.genting, .panah, .pop, .tangkapan, .teg.bahaya .merah { animation: none; } }
</style>
