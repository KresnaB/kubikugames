<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import Icon from '../lib/Icon.svelte'
  import TeamTag, { teamName } from '../lib/TeamTag.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { modal } from '../lib/modal.js'
  import { net, act, avatarOf, nameOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { rsfx, preloadSeruduk } from './serudukSound.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ikut = $derived(v.players.find((p) => p.id === me))
  let ke = $derived(v.players.findIndex((p) => p.id === me))
  let full = $derived(layar.penuh)
  const nama = (id) => (id === me ? 'Kamu' : nameOf(id))
  const gabung = (ids) => (ids.length > 2 ? `${ids.slice(0, -1).map(nama).join(', ')} & ${nama(ids.at(-1))}` : ids.map(nama).join(' & '))
  const ITEM = { besar: 'Badan besar!', lengket: 'Sepatu lengket!', tinju: 'Sarung tinju: serudukan berikutnya lebih kuat', pisang: 'menjatuhkan kulit pisang', klakson: 'TEEET! Klakson' }

  let stageEl = $state(), canvasEl = $state(), engine = null, mod = $state.raw(null), gambar = $state.raw([])
  let siap3d = $state(false), galat = $state(''), papan = $state.raw(null)
  let warna = $derived((i) => mod?.WARNA[(v.teams ? v.players[i].team : i) % 8] ?? '#fff')
  let arena = $derived(mod?.TEMA[v.no_arena].nama ?? '')
  // satu kalimat tentang aturan arena, tampil selama hitung mundur
  const ATURAN = { es: 'Lantainya licin: mengerem dan berbelok lebih lambat', atap: 'Angin datang bergantian: lihat panahnya', piring: 'Lantainya berputar bolak-balik', jembatan: 'Dua pulau, satu jembatan sempit', kawah: 'Lubang dan batu jatuh: jauhi lingkaran merah', kapal: 'Geladaknya miring: lawan arah panahnya', permen: 'Ban berjalan membawamu, dan arahnya berbalik', gurun: 'Tiang batu menahan, tetapi jangan menabraknya saat melesat', jamur: 'Jamur memantulkan: serudukan pun bisa dibelokkan', panggung: 'Pengeras suara berdentum: tahan dengan kuda-kuda', antariksa: 'Terpental melayang jauh, tetapi masih bisa dikendalikan' }

  onMount(() => {
    preloadSeruduk()
    let gone = false, ro
    ;(async () => {
      try {
        const [m, h] = await Promise.all([import('./serudukEngine.js'), import('./serudukHewan.js')])
        if (gone) return
        engine = new m.SerudukEngine(canvasEl, { sfx: rsfx, avatar: avatarOf, nama: nameOf, kirim: (n, p) => act({ a: 'g', n, p }), getar: (ms) => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(ms) })
        await engine.init()
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV || navigator.webdriver) window.__seruduk = engine // untuk skrip uji
        gambar = h.potret(); mod = { TEMA: m.TEMA, WARNA: h.WARNA, HEWAN: h.HEWAN.map((x) => ({ nama: x.nama, ahli: x.ahli })), angka: ukuran(h.HEWAN.map((_, i) => engine.fis.sifat(i))) }
        engine.set($state.snapshot(v), me); await engine.panaskan()
        if (gone) return
        siap3d = true
        ro = new ResizeObserver(() => engine?.resize()); ro.observe(stageEl)
        const simpanan = bacaKar(); if (ikut && simpanan != null && simpanan !== ikut.kar) act({ a: 'k', n: simpanan })
      } catch (e) {
        galat = 'Perangkat ini tidak bisa menampilkan grafik 3D (WebGL).'
        console.error(e)
      }
    })()
    const jam = setInterval(() => { kini = performance.now(); if (siap3d) papan = engine?.baca() ?? null }, 80)
    return () => { gone = true; clearInterval(jam); ro?.disconnect(); engine?.dispose(); engine = null }
  })
  $effect(() => { const s = $state.snapshot(v), id = me; untrack(() => siap3d && engine?.set(s, id)) })

  // ---------- kabar ----------
  let kabar = $state(null), nk = 0
  const umumkan = (teks, w = '#ffd23d') => (kabar = { teks, w, n: ++nk, sampai: performance.now() + 2200 })
  const warnaId = (id) => { const i = v.players.findIndex((p) => p.id === id); return i < 0 ? '#fff' : warna(i) }
  onDestroy(onEv((e) => {
    if (e.k === 's') { if (siap3d) engine?.snap(e) }
    else if (e.k === 'jatuh') { rsfx('jatuh', e.siapa === me ? 1 : 0.6); umumkan(e.oleh ? `${avatarOf(e.oleh)} ${nama(e.oleh)} menjatuhkan ${nama(e.siapa)}` : `${avatarOf(e.siapa)} ${nama(e.siapa)} jatuh sendiri`, warnaId(e.oleh ?? e.siapa)) }
    else if (e.k === 'item') { engine?.item(e); rsfx(e.jenis === 'klakson' ? 'klakson' : 'ambil', e.siapa === me ? 1 : 0.6); if (e.siapa === me) umumkan(e.jenis === 'pisang' ? 'Kulit pisang jatuh di belakangmu' : ITEM[e.jenis], warnaId(me)) }
    else if (e.k === 'pisang') { engine?.kepleset(e); rsfx('pisang', e.siapa === me ? 1 : 0.6); umumkan(`${avatarOf(e.siapa)} ${nama(e.siapa)} terpeleset!`, '#ffd93d') }
    else if (e.k === 'bantal') { engine?.lempar(e); rsfx('lempar', e.siapa === me ? 1 : 0.6) }
    else if (e.k === 'buk') { engine?.buk(e); rsfx('buk') }
    else if (e.k === 'kuasa') { if (e.siapa === me) rsfx('kuasa') }
    else if (e.k === 'ronde') rsfx('ronde')
  }))
  $effect(() => { if (v.phase === 'over') untrack(() => sfx(!ikut || v.winners.includes(me) ? 'win' : 'lose')) })
  let anginKini = $derived(papan?.angin ? (papan.angin[2] ? 2 : 1) : 0)
  $effect(() => { if (anginKini === 1) untrack(() => rsfx('angin')) })

  // ---------- waktu ----------
  let kini = $state(performance.now()), tiba = $state(performance.now())
  $effect(() => { v; tiba = performance.now(); kini = tiba })
  const sisa = (ms) => Math.max(0, ms - (kini - tiba))
  let hitung = $derived(v.phase === 'hitung' ? Math.ceil(sisa(v.left_ms) / 1000) : 0)
  let detik = $derived(v.phase === 'main' && v.mode === 'tengah' ? Math.ceil(sisa(v.left_ms) / 1000) : null)
  let bantalSisa = $derived(ikut ? Math.ceil(sisa(ikut.bantal_ms) / 1000) : 0)
  let dulu = null
  $effect(() => { const h = hitung, f = v.phase; untrack(() => { if (h && h !== dulu && h <= 3) rsfx('hitung'); else if (dulu && f === 'main') rsfx('mulai'); dulu = h }) })
  // jeda lempar bantal dihitung di sini: server tidak menyiarkan keadaan hanya untuk itu
  let lemparSampai = $state(0)
  let bisaLempar = $derived(v.phase === 'main' && v.bantal && ikut && ikut.ikut && !ikut.hidup)
  let tungguBantal = $derived(Math.max(bantalSisa, Math.ceil((lemparSampai - kini) / 1000)))
  let lagiSisa = $derived(v.mode === 'tengah' && ikut && !ikut.hidup && v.phase === 'main' ? Math.ceil(sisa(ikut.lagi_ms) / 1000) : 0)
  function lempar(px, py) {
    if (!bisaLempar || tungguBantal > 0) return
    const q = px == null ? sasaranAcak() : engine?.titik(px, py); if (!q) return
    act({ a: 'b', x: q[0], z: q[1] }); lemparSampai = performance.now() + 8000
  }
  function sasaranAcak() { const c = engine?.sim.b.filter((b) => b.i !== ke && b.mode < 5 && (!v.teams || v.players[b.i].team !== ikut.team)) ?? [], b = c[Math.floor(Math.random() * c.length)]; return b && [b.px + b.vx * 0.4, b.pz + b.vz * 0.4] }

  // ---------- masukan ----------
  const tombol = new Set(), ARAH = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }
  const SERUDUK = [' ', 'j', 'enter'], KUDA = ['shift', 'k', 'e']
  let tahan = $state({ s: false, k: false }), stik = $state(null)
  function kirimMasuk() {
    if (!engine) return
    let x = 0, z = 0; for (const k of tombol) if (ARAH[k]) { x += ARAH[k][0]; z += ARAH[k][1] }
    if (stik) { x = stik.x; z = stik.z } const d = Math.max(1, Math.hypot(x, z))
    engine.masuk = { x: x / d, z: z / d, b: (tahan.s || SERUDUK.some((k) => tombol.has(k)) ? 1 : 0) | (tahan.k || KUDA.some((k) => tombol.has(k)) ? 2 : 0) }
  }
  const sibuk = () => document.querySelector('[role="dialog"],dialog[open]')
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || sibuk()) return
    const k = e.key.toLowerCase(), aksi = SERUDUK.includes(k) || KUDA.includes(k)
    if (ARAH[k] || aksi) {
      if (!ikut || v.phase === 'over') return
      if (k === 'enter' && g === 'BUTTON') return
      tombol.add(k); kirimMasuk(); if (SERUDUK.includes(k) && !e.repeat) lempar()
    } else if (k === 'f' && !e.repeat) layarPenuh()
    else if (k === 'c' && !e.repeat && ikut) panel = !panel
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { if (tombol.delete(e.key.toLowerCase())) kirimMasuk() }
  function lupakan() { tombol.clear(); stik = null; tahan = { s: false, k: false }; kirimMasuk() }
  // tetikus: kiri menyeruduk, kanan kuda-kuda. Jari: stik muncul di tempat disentuh
  function tekan(e) {
    if (bisaLempar) return lempar(e.clientX, e.clientY)
    if (!ikut || v.phase === 'over') return
    if (e.pointerType === 'mouse') { canvasEl.setPointerCapture?.(e.pointerId); tahan[e.button === 2 ? 'k' : 's'] = true; return kirimMasuk() }
    if (stik) return
    canvasEl.setPointerCapture?.(e.pointerId)
    const b = stageEl.getBoundingClientRect(); stik = { id: e.pointerId, px: e.clientX - b.left, py: e.clientY - b.top, sx: e.clientX, sy: e.clientY, x: 0, z: 0 }; kirimMasuk()
  }
  function geser(e) {
    if (stik?.id !== e.pointerId) return
    const R = 46; let dx = e.clientX - stik.sx, dy = e.clientY - stik.sy; const d = Math.hypot(dx, dy)
    if (d > R * 1.6) { const u = 1 - (R * 1.6) / d; stik.sx += dx * u; stik.sy += dy * u; stik.px += dx * u; stik.py += dy * u; dx -= dx * u; dy -= dy * u } // pangkal stik ikut kalau jari menjauh
    const m = Math.min(1, Math.hypot(dx, dy) / R), s = Math.hypot(dx, dy) || 1, q = m < 0.16 ? 0 : m; stik.x = (dx / s) * q; stik.z = (dy / s) * q; kirimMasuk()
  }
  function lepas(e) { if (e.pointerType === 'mouse') { tahan[e.button === 2 ? 'k' : 's'] = false; kirimMasuk() } else if (stik?.id === e.pointerId) { stik = null; kirimMasuk() } }
  const tahanTombol = (k) => ({
    onpointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); tahan[k] = true; kirimMasuk() },
    onpointerup: () => { tahan[k] = false; kirimMasuk() }, onpointercancel: () => { tahan[k] = false; kirimMasuk() }, oncontextmenu: (e) => e.preventDefault(),
  })

  // ---------- karakter ----------
  let panel = $state(false)
  const KUNCI = 'kubiku:seruduk'
  function bacaKar() { try { const n = JSON.parse(localStorage.getItem(KUNCI))?.kar; return Number.isInteger(n) && n >= 0 && n < 16 ? n : null } catch { return null } }
  function pilihKar(n) { act({ a: 'k', n }); try { localStorage.setItem(KUNCI, JSON.stringify({ kar: n })) } catch {} }
  $effect(() => { if (panel) untrack(lupakan) })
  let pilihan = $derived(ikut ? (ikut.mau ?? ikut.kar) : 0)
  /** angka dari fisika menjadi batang 1 sampai 5, dibanding hewan lain. lincah = cepatnya mengisi tenaga dan berbelok */
  const UKURAN = [['Laju', (s) => s[0]], ['Tenaga', (s) => s[1]], ['Tahan', (s) => s[2]], ['Lincah', (s) => 1 / s[3]]]
  function ukuran(semua) { const r = UKURAN.map(([, f]) => { const q = semua.map(f); return [Math.min(...q), Math.max(...q)] }); return semua.map((s) => UKURAN.map(([n, f], i) => [n, 1 + (4 * (f(s) - r[i][0])) / (r[i][1] - r[i][0])])) }

  let hidup = $derived(ikut?.hidup && (v.phase === 'main' || v.phase === 'hitung'))
  let menangRonde = $derived(v.phase === 'ronde' && v.hasil ? v.hasil.juara : [])
  let dapatRonde = $derived(v.phase === 'ronde' && v.hasil ? v.hasil.dapat.filter((d) => d[1] > 0).sort((a, b) => b[1] - a[1]) : [])
  let klasemen = $derived(v.phase === 'over' ? v.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.poin - a.poin || b.menang - a.menang || b.jatuhkan - a.jatuhkan) : [])
  let judulRonde = $derived(!menangRonde.length ? 'Tidak ada yang mendapat poin' : v.teams ? `${teamName(v.players.find((p) => p.id === menangRonde[0]).team)} menang!` : v.mode === 'tengah' ? `${gabung(menangRonde)} menguasai tengah!` : menangRonde.length > 1 ? `${gabung(menangRonde)} jatuh bersamaan!` : menangRonde[0] === me ? 'Kamu bertahan!' : `${nama(menangRonde[0])} bertahan!`)
</script>

<svelte:window onkeydown={onKey} onkeyup={onKeyUp} onblur={lupakan} />
<svelte:document onvisibilitychange={lupakan} />

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" class:bidik={bisaLempar} onpointerdown={tekan} onpointermove={geser} onpointerup={lepas} onpointercancel={lepas} oncontextmenu={(e) => e.preventDefault()}
      aria-label="Arena Seruduk. Bergerak dengan W A S D atau panah, tahan Spasi lalu lepas untuk menyeruduk, Shift untuk kuda-kuda."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#1b1533] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyiapkan arena…'}</p></div>
    {:else}
      <div class="atas" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="flex items-start justify-between gap-2">
          <p class="chip"><b>{v.penentuan ? 'Penentuan' : `Ronde ${v.ronde}/${v.total}`}</b><span class="text-white/75">{arena}</span>{#if detik != null}<b class="tabular-nums {detik <= 10 ? 'text-[#ff9a8a]' : 'text-[#ffd23d]'}" role="timer">{detik}</b>{/if}</p>
          <div class="flex flex-none gap-1.5">
            {#if ikut}<button type="button" class="tombol-jendela" onclick={() => (panel = true)} title="Ganti karakter (C)" aria-label="Ganti karakter"><img src={gambar[ikut.kar]} alt="" class="-my-1 size-7" draggable="false" /><span class="max-sm:hidden">Karakter</span></button>{/if}
            <TombolLayar />
          </div>
        </div>
        <ul class="deret" style="--n:{v.players.length > 4 ? Math.ceil(v.players.length / 2) : v.players.length};--m:{v.players.length}">
          {#each v.players as p, i (p.id)}
            {@const o = papan?.oleng[i] ?? 0}
            <li class="orang" class:gugur={!p.hidup && v.phase !== 'over'} class:aku={p.id === me} style="--w:{warna(i)}" aria-label="{nama(p.id)}: {p.poin} poin, oleng {o} persen{p.hidup ? '' : ', sudah jatuh'}">
              <img src={gambar[p.kar]} alt="" draggable="false" />
              <span class="min-w-0 flex-1"><span class="block truncate leading-tight">{p.bot ? nama(p.id).replace(/^Bot /, '') : nama(p.id)}{p.on ? '' : ' (putus)'}</span><span class="oleng" style="color:{o < 50 ? '#ffe9b0' : o < 100 ? '#ffb057' : '#ff7a6b'}">{p.hidup ? `${o}%` : p.ikut ? 'jatuh' : 'menonton'}</span></span>
              <b class="poin">{p.poin}</b>
            </li>
          {/each}
        </ul>
        <div class="flex min-h-8 flex-col items-center gap-1 text-center" aria-live="polite">
          {#if hitung}
            <p class="chip">{v.penentuan ? (ikut?.ikut ? 'Seri! Yang terakhir bertahan jadi juara' : 'Seri! Ronde penentuan') : v.mode === 'tengah' ? 'Kuasai lingkaran di tengah sendirian' : v.teams && ikut ? `Kamu ${teamName(ikut.team)}` : 'Jatuhkan yang lain, jangan sampai jatuh'}</p>
            {#if ATURAN[v.arena]}<p class="chip">{ATURAN[v.arena]}</p>{/if}
          {:else if v.phase === 'main'}
            {#if papan?.angin}<p class="chip awas"><svg viewBox="0 0 24 24" class="size-5" style="transform:rotate({(Math.atan2(papan.angin[1], papan.angin[0]) * 180) / Math.PI}deg)" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" /></svg>{papan.angin[2] ? 'Angin kencang!' : 'Angin akan bertiup'}</p>
            {:else if papan?.miring}<p class="chip awas"><svg viewBox="0 0 24 24" class="size-5" style="transform:rotate({(Math.atan2(papan.miring[1], papan.miring[0]) * 180) / Math.PI}deg)" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" /></svg>Kapal miring</p>
            {:else if papan?.dentum}<p class="chip awas">Dentuman! Pasang kuda-kuda</p>
            {:else if papan?.runtuh}<p class="chip awas">Lantai tepi mulai runtuh!</p>{/if}
            {#if kabar && kini < kabar.sampai}{#key kabar.n}<p class="chip kabar" style="border-color:{kabar.w}">{kabar.teks}</p>{/key}{/if}
          {/if}
        </div>
      </div>

      <div class="pointer-events-none absolute inset-x-0 top-[34%] flex flex-col items-center gap-2 px-4 text-center" aria-live="polite">
        {#if hitung}
          {#key hitung}<span class="besar">{hitung > 3 ? 'Siap…' : hitung}</span>{/key}
        {/if}
      </div>

      {#if v.phase !== 'over'}
        <div class="bawah" aria-live="polite" style={full ? 'padding-bottom:max(.75rem,env(safe-area-inset-bottom))' : ''}>
          {#if v.phase === 'ronde' && v.hasil}
            <div class="hasil pop">
              <div class="flex justify-center">{#each menangRonde as id (id)}<img src={gambar[v.players.find((p) => p.id === id)?.kar ?? 0]} alt="" class="-mx-1 size-16" />{/each}</div>
              <h2 class="font-display text-2xl font-bold text-[#ffd23d] sm:text-3xl">{judulRonde}</h2>
              {#if dapatRonde.length && !v.penentuan}<div class="flex flex-wrap justify-center gap-1.5">{#each dapatRonde as [id, n] (id)}<span class="dapat">{avatarOf(id)} {nama(id)} <b>+{n}</b></span>{/each}</div>{/if}
            </div>
          {:else if hitung && ikut?.ikut}<p class="chip watak"><b class="text-[#ffd23d]">{mod.HEWAN[ikut.kar].ahli[0]}</b><span>{mod.HEWAN[ikut.kar].ahli[1]}</span></p>
          {:else if bisaLempar}<p class="chip">{tungguBantal > 0 ? `Bantal berikutnya ${tungguBantal} detik lagi` : 'Ketuk arena untuk melempar bantal!'}</p>
          {:else if lagiSisa}<p class="chip">Muncul lagi dalam {lagiSisa}</p>
          {:else if !ikut}<p class="chip">Kamu menonton</p>
          {:else if !ikut.ikut}<p class="chip">Menunggu ronde penentuan selesai</p>{/if}
        </div>
        {#if hidup}
          <div class="jari hidden pointer-coarse:flex" style={full ? 'bottom:max(1rem,env(safe-area-inset-bottom));right:max(.9rem,env(safe-area-inset-right))' : ''}>
            <button type="button" class="aksi kuda" class:tahan={tahan.k} style="--p:{1 - (papan?.kd ?? 0)}" disabled={(papan?.kd ?? 0) > 0 && !papan?.kuda} {...tahanTombol('k')}><span>Kuda-<br />kuda</span></button>
            <button type="button" class="aksi serud" class:tahan={tahan.s} class:penuh={papan?.isi >= 1} style="--p:{papan?.isi ?? 0}" {...tahanTombol('s')}><span>Seruduk</span></button>
          </div>
          {#if stik}<div class="stik" style="left:{stik.px}px;top:{stik.py}px"><i style="transform:translate({stik.x * 46}px,{stik.z * 46}px)"></i></div>
          {:else if v.phase === 'hitung' || v.ronde === 1}<div class="stik pudar hidden pointer-coarse:block" style="left:5.2rem;bottom:1.6rem"><i></i></div>{/if}
        {/if}
      {/if}

      {#if panel}
        <div class="absolute inset-0 z-20 flex overflow-y-auto bg-black/60 p-2 sm:p-4" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) panel = false }}>
          <div class="lembar pilih" role="dialog" aria-modal="true" aria-label="Pilih karakter" use:modal={() => (panel = false)}>
            <div class="flex w-full items-center"><h2 class="font-display text-xl font-bold">Pilih karakter</h2><button type="button" class="tombol-jendela ml-auto" onclick={() => (panel = false)}><Icon name="check" class="size-4" />Selesai</button></div>
            <div class="rinci" aria-live="polite">
              <img src={gambar[pilihan]} alt="" draggable="false" />
              <div class="min-w-0 flex-1 text-left">
                <h3 class="font-display text-lg leading-tight font-bold">{mod.HEWAN[pilihan].nama} <span class="text-[#ffd23d]">{mod.HEWAN[pilihan].ahli[0]}</span></h3>
                <p class="text-sm leading-snug">{mod.HEWAN[pilihan].ahli[1]} <span class="text-white/75">{mod.HEWAN[pilihan].ahli[2]}</span></p>
              </div>
              <dl class="angka">{#each mod.angka[pilihan] as [n, q] (n)}<div><dt>{n}</dt><dd><i style="width:{q * 20}%"></i></dd><dd class="nilai">{(Math.round(q * 2) / 2).toLocaleString('id')}</dd></div>{/each}</dl>
            </div>
            {#if ikut?.mau != null}<p class="w-full text-left text-sm text-[#ffd23d]" role="status">{mod.HEWAN[ikut.mau].nama} dipakai mulai ronde berikutnya.</p>{/if}
            <div class="grid-kar">
              {#each mod.HEWAN as h, i (h.nama)}<button type="button" class="kar" class:aktif={pilihan === i} aria-pressed={pilihan === i} title={h.ahli[0]} onclick={() => pilihKar(i)}><img src={gambar[i]} alt="" draggable="false" /><span>{h.nama}</span></button>{/each}
            </div>
          </div>
        </div>
      {/if}

      {#if v.phase === 'over' && !panel}
        <div class="absolute inset-0 z-10 flex overflow-y-auto bg-black/50 p-3">
          <div class="lembar pop">
            <h2 class="font-display text-2xl font-bold text-[#ffd23d]">{v.teams && v.winners.length ? (v.winners.includes(me) ? 'Timmu menang!' : `${teamName(v.players.find((p) => p.id === v.winners[0]).team)} menang!`) : v.winners.includes(me) ? (v.winners.length > 1 ? 'Seri di puncak!' : 'Kamu menang!') : `${gabung(v.winners)} menang!`}</h2>
            <ol class="flex w-full flex-col gap-1.5">
              {#each klasemen as p (p.id)}
                <li class="flex items-center gap-2 rounded-xl border-l-4 px-2.5 py-1 text-left {v.winners.includes(p.id) ? 'bg-[#ffd23d]/15' : 'bg-white/8'}" style="border-color:{warna(p.i)}">
                  <img src={gambar[p.kar]} alt="" class="size-10" /><span class="min-w-0 flex-1"><span class="flex items-center gap-1.5"><b class="truncate">{nama(p.id)}</b>{#if v.teams}<TeamTag t={p.team} />{/if}</span><span class="block text-xs text-white/75">{p.jatuhkan} dijatuhkan, {p.menang} ronde menang</span></span>
                  <b class="font-display text-2xl tabular-nums">{p.poin}</b>
                </li>
              {/each}
            </ol>
            <Lagi />
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline"><b>Sentuh dan geser</b> di arena untuk bergerak. Tahan <b>Seruduk</b> untuk mengisi tenaga, lepas untuk melesat. <b>Kuda-kuda</b> menangkis dari depan.</span>
    <span class="pointer-coarse:hidden"><b>W A S D</b> / panah bergerak · tahan <b>Spasi</b> lalu lepas untuk menyeruduk · <b>Shift</b> kuda-kuda · <b>C</b> karakter · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.seruduk.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { background: #1b1533; touch-action: manipulation; -webkit-touch-callout: none; container-type: size; }
  .stage canvas { touch-action: none; outline: none; }
  .stage canvas.bidik { cursor: crosshair; }
  .atas { position: absolute; inset: 0 0 auto; display: flex; flex-direction: column; gap: 0.4rem; padding: 0.5rem; pointer-events: none; }
  .chip { display: inline-flex; max-width: 100%; align-items: center; gap: 0.5rem; border-radius: 0.8rem; border: 2px solid transparent; background: rgb(20 16 38 / 0.86); padding: 0.25rem 0.7rem; font-size: 0.82rem; font-weight: 600; }
  .chip.awas { background: #b3261e; font-size: 0.95rem; font-weight: 700; }
  .chip.kabar { animation: kabar 2.2s forwards; }
  .deret { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 0.3rem; }
  .orang { display: flex; min-width: 0; align-items: center; gap: 0.25rem; border-radius: 0.75rem; border-bottom: 3px solid var(--w); background: rgb(20 16 38 / 0.82); padding: 0.1rem 0.4rem 0.1rem 0.15rem; font-size: 0.7rem; font-weight: 700; transition: opacity 0.3s; }
  .orang img { width: 1.9rem; height: 1.9rem; flex: none; }
  .orang.aku { background: color-mix(in oklab, var(--w) 34%, rgb(20 16 38 / 0.9)); }
  .orang.gugur { opacity: 0.55; } .orang.gugur img { filter: grayscale(1); }
  .oleng { display: block; font-size: 0.72rem; line-height: 1.05; font-variant-numeric: tabular-nums; }
  .poin { font-family: var(--font-display, inherit); font-size: 1.15rem; line-height: 1; font-variant-numeric: tabular-nums; }
  @container (max-width: 30rem) { .orang { padding-right: 0.3rem; } .orang img { width: 1.5rem; height: 1.5rem; } .orang { font-size: 0.64rem; } .poin { font-size: 1rem; } }
  @container (min-width: 46rem) { .deret { align-self: center; grid-template-columns: repeat(var(--m), minmax(0, 8.4rem)); width: 100%; justify-content: center; } }
  @container (min-width: 46rem) and (max-height: 34rem) { .atas { gap: 0.25rem; } }
  .bawah { position: absolute; inset: auto 0 0; display: flex; justify-content: center; padding: 0 0.6rem 0.75rem; pointer-events: none; }
  @media (pointer: coarse) { .watak { max-width: 22rem; margin-bottom: 7.4rem; } @container (min-width: 46rem) { .watak { margin-bottom: 0; } } }
  .jari { position: absolute; right: 0.9rem; bottom: 1rem; align-items: flex-end; gap: 0.7rem; }
  .aksi { position: relative; display: grid; place-items: center; border-radius: 50%; font-weight: 800; line-height: 1.05; touch-action: none; -webkit-user-select: none; user-select: none; }
  .aksi::before { content: ''; position: absolute; inset: -6px; border-radius: 50%; background: conic-gradient(#fff calc(var(--p) * 1turn), rgb(255 255 255 / 0.18) 0); -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); mask: radial-gradient(closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); }
  .serud { width: 6rem; height: 6rem; background: #e0263c; font-size: 1rem; box-shadow: 0 5px 0 #8d1222; }
  .serud.penuh::before { background: #ffd23d; }
  .kuda { width: 4.4rem; height: 4.4rem; background: #1f6fd6; font-size: 0.78rem; box-shadow: 0 4px 0 #0f3f85; margin-bottom: 0.2rem; }
  .kuda:disabled { background: #3a4566; box-shadow: 0 4px 0 #232b45; }
  .aksi.tahan { transform: translateY(3px) scale(0.97); box-shadow: 0 1px 0 rgb(0 0 0 / 0.5); }
  .stik { position: absolute; width: 7rem; height: 7rem; margin: -3.5rem 0 0 -3.5rem; border-radius: 50%; border: 3px solid rgb(255 255 255 / 0.55); background: rgb(20 16 38 / 0.35); pointer-events: none; }
  .stik.pudar { opacity: 0.55; margin-top: 0; }
  .stik i { position: absolute; left: 50%; top: 50%; width: 3.2rem; height: 3.2rem; margin: -1.6rem; border-radius: 50%; background: rgb(255 255 255 / 0.88); }
  .besar { font-family: var(--font-display, inherit); font-size: 5rem; font-weight: 800; line-height: 1; text-shadow: 0 4px 0 rgb(0 0 0 / 0.5); animation: besar 0.4s cubic-bezier(0.2, 1.5, 0.5, 1); }
  .hasil { display: flex; max-width: 30rem; flex-direction: column; align-items: center; gap: 0.5rem; border-radius: 1.3rem; background: rgb(20 16 38 / 0.9); padding: 0.7rem 1.2rem 0.9rem; }
  .dapat { border-radius: 0.6rem; background: rgb(255 255 255 / 0.12); padding: 0.15rem 0.6rem; font-size: 0.85rem; font-weight: 600; } .dapat b { color: #ffd23d; }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 30rem; flex-direction: column; align-items: center; gap: 0.75rem; border-radius: 1.4rem; border: 2px solid rgb(255 255 255 / 0.22); background: #1f183b; padding: 1rem; text-align: center; }
  .lembar.pilih { max-width: 42rem; }
  .rinci { display: grid; width: 100%; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.5rem 0.9rem; border-radius: 1rem; background: rgb(255 255 255 / 0.08); padding: 0.6rem 0.8rem; }
  .rinci img { width: 4.6rem; height: 4.6rem; flex: none; }
  .angka { display: grid; grid-column: 1 / -1; grid-template-columns: 1fr 1fr; gap: 0.3rem 1rem; font-size: 0.8rem; font-weight: 700; }
  .angka div { display: flex; align-items: center; gap: 0.3rem; } .angka dt { width: 3.2rem; flex: none; text-align: left; }
  .angka .nilai { width: 1.3rem; height: auto; flex: none; overflow: visible; background: none; text-align: right; font-variant-numeric: tabular-nums; }
  .angka dd:not(.nilai) { height: 0.55rem; flex: 1; overflow: hidden; border-radius: 1rem; background: rgb(255 255 255 / 0.16); } .angka i { display: block; height: 100%; border-radius: 1rem; background: #ffd23d; transition: width 0.25s; }
  .grid-kar { display: grid; width: 100%; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.45rem; }
  @container (min-width: 40rem) { .grid-kar { grid-template-columns: repeat(8, minmax(0, 1fr)); } .rinci { padding: 0.7rem 1rem; } .rinci img { grid-row: span 2; width: 6rem; height: 6rem; } .angka { grid-column: 2; } }
  @container (min-width: 40rem) and (max-height: 26rem) { .lembar.pilih { max-width: 52rem; gap: 0.4rem; padding: 0.5rem 0.8rem 0.7rem; } .rinci { padding: 0.3rem 0.8rem; } .rinci img { width: 4.6rem; height: 4.6rem; } .pilih .kar img { max-width: 3.2rem; } .pilih .kar { padding: 0.15rem 0.1rem 0.25rem; font-size: 0.72rem; } }
  .kar { display: flex; flex-direction: column; align-items: center; border-radius: 1rem; background: rgb(255 255 255 / 0.08); padding: 0.3rem 0.2rem 0.45rem; font-size: 0.8rem; font-weight: 700; }
  .kar img { width: 100%; max-width: 5.5rem; aspect-ratio: 1; }
  .kar:hover { background: rgb(255 255 255 / 0.17); }
  .kar.aktif { background: rgb(255 210 61 / 0.2); box-shadow: 0 0 0 2.5px #ffd23d; }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes besar { from { transform: scale(0.4); opacity: 0; } }
  @keyframes kabar { 0% { transform: translateY(0.5rem); opacity: 0; } 8%, 80% { transform: none; opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop, .besar { animation: none; } }
</style>
