<script>
  import { onMount, onDestroy, untrack } from 'svelte'
  import Lagi from '../lib/Lagi.svelte'
  import Rules from '../lib/Rules.svelte'
  import { GAMES } from '../lib/catalog.js'
  import { net, act, avatarOf, nameOf, onEv } from '../lib/net.svelte.js'
  import { layar, layarPenuh } from '../lib/layar.svelte.js'
  import { sfx } from '../lib/sound.svelte.js'
  import TombolLayar from '../lib/TombolLayar.svelte'
  import { hsfx, preloadHoki } from './hokiSound.js'

  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let ikut = $derived(v.players.find((p) => p.id === me))
  let sisiku = $derived(ikut?.sisi ?? 0)
  let turun = $derived(v.aktif.includes(me))
  let full = $derived(layar.penuh)
  const nama = (id) => (id === me ? 'Kamu' : nameOf(id))
  const gabung = (ids) => (ids.length > 2 ? `${ids.slice(0, -1).map(nama).join(', ')} & ${nama(ids.at(-1))}` : ids.map(nama).join(' & '))
  const TIM = ['Merah', 'Biru'], WARNA = ['#ff4f6d', '#2fb8ff']
  const BENDA = { ganda: 'Dua keping!', lebar: 'Gawang lawan melebar', besar: 'Pemukul jadi besar', tameng: 'Gawang terlindung' }

  let stageEl = $state(), canvasEl = $state(), engine = null
  let siap3d = $state(false), galat = $state('')

  // ---------- mesin ----------
  onMount(() => {
    preloadHoki()
    let gone = false, ro
    ;(async () => {
      try {
        const m = await import('./hokiEngine.js')
        if (gone) return
        engine = new m.HokiEngine(canvasEl, { sfx: hsfx, avatar: avatarOf, kirim: (n, p, k) => act(k ? { a: 'g', n, p, k } : { a: 'g', n, p }), getar: (ms) => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(ms) })
        await engine.init()
        if (gone) return engine?.dispose()
        if (import.meta.env.DEV || navigator.webdriver) window.__hoki = engine // untuk skrip uji
        engine.set($state.snapshot(v), me)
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
  $effect(() => { const s = $state.snapshot(v), id = me; untrack(() => siap3d && engine?.set(s, id)) })

  let tahan = $state(0), kabar = $state(null), nk = 0
  const umumkan = (teks, warna) => (kabar = { teks, warna, n: ++nk })
  onDestroy(onEv((e) => {
    if (e.k === 'h') { if ((e.l ?? 0) !== tahan) tahan = e.l ?? 0; if (siap3d) engine?.snap(e) }
    else if (e.k === 'gol') { tahan = 0; const bunyi = () => hsfx(e.sisi === sisiku ? 'gol' : 'bobol'); if (siap3d) engine?.gol(e, bunyi); else bunyi() }
    else if (e.k === 'ambil') { engine?.ambil(e); hsfx('ambil'); umumkan(`${avatarOf(e.oleh)} ${BENDA[e.jenis]}`, WARNA[e.sisi]) }
    else if (e.k === 'tameng') { engine?.tameng(e); hsfx('tameng'); umumkan('Ditahan tameng!', WARNA[e.sisi]) }
    else if (e.k === 'lama') { tahan = 0; hsfx('lama'); umumkan('Terlalu lama, keping ditiup ke seberang', WARNA[1 - e.sisi]) }
    else if (e.k === 'emas') { hsfx('emas'); umumkan('Waktu habis, skor seri: gol berikutnya menang!', '#ffd23d') }
  }))
  $effect(() => { if (tahan && turun) untrack(() => hsfx('lama')) })
  $effect(() => { if (v.phase === 'over') untrack(() => sfx(!ikut || v.winners.includes(me) ? 'win' : 'lose')) })

  // ---------- waktu ----------
  let kini = $state(performance.now()), tiba = $state(performance.now())
  $effect(() => { v; tiba = performance.now(); kini = tiba })
  onMount(() => { const t = setInterval(() => (kini = performance.now()), 100); return () => clearInterval(t) })
  const sisa = (ms) => Math.max(0, ms - (kini - tiba))
  let hitung = $derived(v.phase === 'hitung' ? Math.ceil(sisa(v.left_ms) / 1000) : 0)
  let jam = $derived(v.jam_ms == null ? null : Math.ceil((v.phase === 'main' && !v.emas ? sisa(v.jam_ms) : v.jam_ms) / 1000))
  let teksJam = $derived(jam == null ? '' : `${Math.floor(jam / 60)}:${String(jam % 60).padStart(2, '0')}`)
  let dulu = null
  $effect(() => { const h = hitung, f = v.phase; untrack(() => { if (h && h !== dulu) hsfx('hitung'); else if (dulu && f === 'main') hsfx('mulai'); dulu = h }) })

  // ---------- masukan ----------
  // tetikus dibaca di seluruh jendela browser: pemukul tetap mengikuti walau kursor keluar dari meja
  let jari = null
  function tekan(e) {
    if (e.pointerType === 'mouse') return engine?.tunjuk(e.clientX, e.clientY)
    if (jari !== null) return
    jari = e.pointerId; canvasEl.setPointerCapture?.(e.pointerId); engine?.sentuh(e.clientX, e.clientY, true)
  }
  const lepas = (e) => { if (e.pointerId === jari) jari = null }
  function geser(e) {
    if (e.pointerType === 'mouse') { if (turun && !document.querySelector('[role="dialog"],dialog[open]')) engine?.tunjuk(e.clientX, e.clientY) }
    else if (e.pointerId === jari) engine?.sentuh(e.clientX, e.clientY)
  }
  const tombol = new Set(), ARAH = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] }
  function aturKunci(pelan) { if (!engine) return; let x = 0, z = 0; for (const k of tombol) { x += ARAH[k][0]; z += ARAH[k][1] } engine.kunci = { x: Math.sign(x), z: Math.sign(z), pelan } }
  function onKey(e) {
    const g = e.target?.tagName
    if (g === 'INPUT' || g === 'TEXTAREA' || g === 'SELECT' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"],dialog[open]')) return
    const k = e.key.toLowerCase()
    if (ARAH[k]) { if (!turun || v.phase === 'over') return; tombol.add(k); aturKunci(e.shiftKey) }
    else if (k === 'f' && !e.repeat) layarPenuh()
    else return
    e.preventDefault()
  }
  function onKeyUp(e) { if (tombol.delete(e.key.toLowerCase())) aturKunci(e.shiftKey) }
  function lupakan() { tombol.clear(); aturKunci(false); jari = null }

  let urut = $derived([sisiku, 1 - sisiku]) // pihak sendiri selalu di kiri
  let efek = $derived(urut.map((s) => [['besar', 'Pemukul besar'], ['tameng', 'Tameng'], ['lebar', 'Gawang melebar']].map(([k, t]) => ({ k, t, d: Math.ceil(sisa(v.efek[s][k]) / 1000) })).filter((x) => x.d > 0 && v.phase === 'main')))
  let golku = $derived(v.pesan?.k === 'gol' && v.pesan.sisi === sisiku)
  let hasil = $derived(v.phase === 'over' ? [v.juara, 1 - v.juara].map((s) => ({ s, ps: v.players.filter((p) => p.sisi === s).sort((a, b) => b.gol - a.gol || b.jaga - a.jaga) })) : [])
</script>

<svelte:window onpointermove={geser} onkeydown={onKey} onkeyup={onKeyUp} onblur={lupakan} />

{#snippet pihak(s, kanan, fx)}
  <div class="pihak" class:kanan style="--w:{WARNA[s]}">
    <div class="flex min-w-0 max-w-full items-center gap-1" class:flex-row-reverse={kanan}>
      {#each v.sisi[s] as id (id)}<span class="text-lg leading-none transition-opacity {v.aktif.includes(id) ? '' : 'opacity-35'}" title={nama(id)}>{avatarOf(id)}</span>{/each}
      <b class="min-w-0 truncate text-xs sm:text-sm {v.sisi[s].length > 2 ? 'max-sm:hidden' : ''}">{v.sisi[s].length > 1 ? `Tim ${TIM[s]}` : nama(v.sisi[s][0])}</b>
    </div>
    {#each fx as x (x.k)}<span class="efek" class:buruk={x.k === 'lebar'}>{x.t} <b class="tabular-nums">{x.d}</b></span>{/each}
  </div>
{/snippet}

<div class="flex flex-col gap-3">
  <div bind:this={stageEl} data-theme="dark" class="stage jendela text-white select-none {full ? 'penuh' : ''}">
    <canvas bind:this={canvasEl} class="block size-full" class:bidik={turun && v.phase !== 'over'} onpointerdown={tekan} onpointerup={lepas} onpointercancel={lepas}
      aria-label="Meja air hockey. Gerakkan tetikus atau jari untuk menggerakkan pemukul, atau pakai tombol W A S D dan panah."></canvas>

    {#if !siap3d}
      <div class="absolute inset-0 grid place-items-center bg-[#0a0918] p-6 text-center"><p class="font-display text-lg font-bold">{galat || 'Menyalakan meja…'}</p></div>
    {:else}
      <div class="pointer-events-none absolute inset-x-0 top-0 p-2 sm:p-3" style={full ? 'padding-top:max(.6rem,env(safe-area-inset-top))' : ''}>
        <div class="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
          {@render pihak(urut[0], false, efek[0])}
          <div class="skor" role="status" aria-label="Skor {v.skor[urut[0]]} lawan {v.skor[urut[1]]}">
            <div class="flex items-center gap-2 font-display text-3xl leading-none font-bold tabular-nums sm:text-4xl">
              {#key v.skor[urut[0]]}<span class="angka" style="color:{WARNA[urut[0]]}">{v.skor[urut[0]]}</span>{/key}<span class="text-lg text-white/40">:</span>{#key v.skor[urut[1]]}<span class="angka" style="color:{WARNA[urut[1]]}">{v.skor[urut[1]]}</span>{/key}
            </div>
            <span class="text-[11px] font-bold whitespace-nowrap {v.emas ? 'text-[#ffd23d]' : jam !== null && jam <= 20 ? 'text-[#ff9a8a]' : 'text-white/75'}">{v.emas ? 'Gol emas' : teksJam || `Sampai ${v.target}`}</span>
          </div>
          {@render pihak(urut[1], true, efek[1])}
        </div>
      </div>
      <div class="absolute right-2 bottom-2 z-10 flex gap-1.5 sm:right-3 sm:bottom-3" style={full ? 'bottom:max(.6rem,env(safe-area-inset-bottom))' : ''}><TombolLayar /></div>

      <!-- hitung mundur, gol, dan kabar singkat -->
      <div class="pointer-events-none absolute inset-x-0 top-[36%] flex flex-col items-center gap-2 px-4 text-center" aria-live="polite">
        {#if hitung}{#key hitung}<span class="besar hitung">{hitung}</span>{/key}
          {#if turun}<p class="chip">Kamu tim {TIM[sisiku]}, gawangmu di bawah</p>{/if}
        {:else if v.phase === 'gol' && v.pesan}
          <span class="besar" style="color:{WARNA[v.pesan.sisi]}">GOL!</span>
          <p class="chip">{v.pesan.oleh ? `${avatarOf(v.pesan.oleh)} ${nama(v.pesan.oleh)}` : v.pesan.bunuh ? `${avatarOf(v.pesan.bunuh)} ${nama(v.pesan.bunuh)} memasukkan ke gawang sendiri` : golku ? 'Untuk timmu' : `Untuk tim ${TIM[v.pesan.sisi]}`}</p>
        {:else if v.phase === 'main' && tahan}<p class="chip awas">{turun ? 'Pukul kepingnya!' : 'Keping ditahan'} <b class="tabular-nums">{tahan}</b></p>
        {:else if kabar && v.phase === 'main'}{#key kabar.n}<p class="chip kabar" style="border-color:{kabar.warna}">{kabar.teks}</p>{/key}{/if}
      </div>
      {#if v.phase !== 'over' && !turun}<p class="chip absolute bottom-2 left-2 sm:bottom-3 sm:left-3">{ikut ? 'Istirahat dulu, kamu main di reli lain' : 'Kamu menonton'}</p>{/if}

      {#if v.phase === 'over'}
        <div class="absolute inset-0 flex overflow-y-auto bg-black/50 p-3">
          <div class="lembar pop">
            <h2 class="font-display text-2xl font-bold" style="color:{WARNA[v.juara]}">{v.sisi[v.juara].includes(me) ? (v.sisi[v.juara].length > 1 ? 'Timmu menang!' : 'Kamu menang!') : `${v.sisi[v.juara].length > 2 ? `Tim ${TIM[v.juara]}` : gabung(v.sisi[v.juara])} menang!`}</h2>
            <p class="font-display text-4xl font-bold tabular-nums"><span style="color:{WARNA[v.juara]}">{v.skor[v.juara]}</span> <span class="text-white/40">:</span> <span style="color:{WARNA[1 - v.juara]}">{v.skor[1 - v.juara]}</span></p>
            <div class="grid w-full gap-2 {v.players.length > 2 ? 'sm:grid-cols-2' : ''}">
              {#each hasil as h (h.s)}
                <ul class="flex flex-col gap-1.5">
                  {#each h.ps as p (p.id)}
                    <li class="flex items-center gap-2 rounded-xl border-l-4 bg-white/8 px-3 py-1.5 text-left" style="border-color:{WARNA[h.s]}">
                      <span class="text-xl">{avatarOf(p.id)}</span><span class="min-w-0 flex-1 truncate font-bold">{nama(p.id)}</span>
                      <span class="text-xs whitespace-nowrap text-white/75 tabular-nums">{p.gol} gol, {p.jaga} tahan</span>
                    </li>
                  {/each}
                </ul>
              {/each}
            </div>
            <Lagi />
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <p class="px-1 text-xs text-muted">
    <span class="hidden pointer-coarse:inline">Sentuh di mana saja lalu geser: pemukulmu ikut bergerak, sedikit di depan jari.</span>
    <span class="pointer-coarse:hidden"><b>Gerakkan tetikus</b> untuk memukul, atau <b>W A S D</b> / panah (<b>Shift</b> pelan) · <b>F</b> layar penuh</span>
  </p>
  <Rules><ul class="flex list-disc flex-col gap-1.5 pl-5">{#each GAMES.hoki.how as h (h)}<li>{h}</li>{/each}</ul></Rules>
</div>

<style>
  .stage { background: #0a0918; touch-action: manipulation; -webkit-touch-callout: none; container-type: size; }
  .stage canvas { touch-action: none; outline: none; }
  .stage canvas.bidik { cursor: none; }
  .pihak { display: flex; min-width: 0; max-width: 100%; flex-direction: column; align-items: flex-start; justify-self: start; gap: 0.25rem; border-radius: 0.9rem; border-left: 4px solid var(--w); background: rgb(14 14 34 / 0.82); padding: 0.35rem 0.6rem; }
  .pihak.kanan { grid-column: 3; align-items: flex-end; justify-self: end; border-left: 0; border-right: 4px solid var(--w); }
  .efek { border-radius: 0.5rem; background: #1f6b46; padding: 0 0.4rem; font-size: 0.68rem; font-weight: 700; white-space: nowrap; }
  .efek.buruk { background: #a3321f; }
  .skor { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; border-radius: 1rem; background: rgb(14 14 34 / 0.88); padding: 0.35rem 0.9rem 0.3rem; }
  @container (orientation: landscape) { .skor { position: absolute; top: 3.6rem; left: 0.75rem; } } /* jendela lebar: di samping, supaya mejanya bisa lebih besar */
  .angka { min-width: 1.1ch; text-align: center; animation: angka 0.5s cubic-bezier(0.2, 1.6, 0.5, 1); }
  .chip { display: inline-flex; max-width: 100%; align-items: center; gap: 0.4rem; border-radius: 0.8rem; border: 2px solid transparent; background: rgb(14 14 34 / 0.86); padding: 0.28rem 0.75rem; font-size: 0.82rem; font-weight: 700; }
  .chip.awas { background: #b3261e; font-size: 1rem; }
  .chip.kabar { animation: kabar 2.4s forwards; }
  .besar { font-family: var(--font-display, inherit); font-size: 5rem; font-weight: 800; line-height: 1; text-shadow: 0 4px 0 rgb(0 0 0 / 0.45), 0 0 34px currentColor; animation: besar 0.45s cubic-bezier(0.2, 1.5, 0.5, 1); }
  .lembar { display: flex; margin: auto; width: 100%; max-width: 30rem; flex-direction: column; align-items: center; gap: 0.75rem; border-radius: 1.4rem; border: 2px solid rgb(255 255 255 / 0.22); background: #15163a; padding: 1.1rem; text-align: center; }
  .pop { animation: pop 0.3s cubic-bezier(0.2, 1.3, 0.5, 1); }
  @keyframes pop { from { transform: translateY(1rem) scale(0.95); opacity: 0; } }
  @keyframes angka { from { transform: scale(1.9); } }
  @keyframes besar { from { transform: scale(0.4); opacity: 0; } }
  @keyframes kabar { 0% { transform: translateY(0.5rem); opacity: 0; } 8%, 80% { transform: none; opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pop, .angka, .besar { animation: none; } }
</style>
