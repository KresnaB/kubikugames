<script module>
  // warna pemain menurut urutan kursi (dipakai di papan & klasemen)
  const COLORS = ['#f43f5e', '#3b82f6', '#10b981', '#a855f7', '#f59e0b', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1', '#14b8a6', '#eab308', '#8b5cf6', '#ef4444', '#22c55e']
  const DIFF = { easy: 'Mudah', medium: 'Sedang', hard: 'Sulit' }
  const RANK = ['tercepat!', 'kedua', 'ketiga']
  const peers = (i) => {
    const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3)
    const out = new Set()
    for (let k = 0; k < 9; k++) { out.add(r * 9 + k); out.add(k * 9 + c); out.add((br + Math.floor(k / 3)) * 9 + bc + (k % 3)) }
    out.delete(i)
    return out
  }
</script>

<script>
  import { getContext, untrack } from 'svelte'
  import Rules from '../lib/Rules.svelte'
  import Timer from '../lib/Timer.svelte'
  import { net, act, onEv, avatarOf } from '../lib/net.svelte.js'
  import { pindah } from '../lib/slot.js'
  import { sfx } from '../lib/sound.svelte.js'

  const jendela = getContext('panggung')
  let v = $derived(net.st.view)
  let me = $derived(net.st.me)
  let race = $derived(v.mode === 'race')
  let over = $derived(v.phase === 'over')
  let color = $derived(Object.fromEntries(v.players.map((p, k) => [p.id, COLORS[k % COLORS.length]])))
  let meP = $derived(v.players.find((p) => p.id === me))
  let mine = $derived(v.mine ?? v.given)
  let locked = $derived(new Set(v.lock ?? []))
  let ranking = $derived([...v.players].sort((a, b) => over ? b.final - a.final : race ? b.score - a.score || b.filled - a.filled : b.filled - a.filled))

  // ---- pilihan & catatan (hanya di perangkat ini) ----
  let sel = $state(-1)
  let noteMode = $state(false)
  let notes = $state(Array(81).fill(0)) // bitmask kandidat per kotak
  let puzzleKey = $derived(v.given.join(''))
  $effect(() => { puzzleKey; untrack(() => { notes = Array(81).fill(0); sel = -1 }) })

  let selDigit = $derived(sel >= 0 ? mine[sel] : 0)
  let selPeers = $derived(sel >= 0 ? peers(sel) : new Set())
  let full = $derived(!race && !over && mine.every((d) => d))
  let counts = $derived(Array.from({ length: 10 }, (_, d) => mine.filter((x) => x === d).length))
  const editable = (i) => !over && !!v.mine && !v.given[i] && (race ? !mine[i] : true)

  function clearPeerNotes(i, d) {
    const m = ~(1 << d)
    for (const k of peers(i)) notes[k] &= m
    notes[i] = 0
  }

  function press(d) {
    if (sel < 0 || !editable(sel)) return
    if (noteMode && !mine[sel]) { notes[sel] ^= 1 << d; return }
    if (!race && mine[sel] === d) return
    act({ a: 'put', i: sel, d })
    if (!race) clearPeerNotes(sel, d)
  }
  function erase() {
    if (sel < 0 || over) return
    if (!race && !v.given[sel] && mine[sel]) act({ a: 'put', i: sel, d: 0 })
    else notes[sel] = 0
  }

  // ---- umpan balik poin ----
  let flash = $state(null)
  let flashTimer
  function show(f) { flash = f; clearTimeout(flashTimer); flashTimer = setTimeout(() => (flash = null), 2200) }
  $effect(() => onEv((e) => {
    if (e.k === 'solved') {
      show({ ok: true, pts: e.pts, t: e.rank <= 3 ? RANK[e.rank - 1] : `ke-${e.rank}` })
      sfx('coin')
    } else if (e.k === 'wrong') {
      show({ ok: false, pts: e.pts, t: 'salah, kotak dikunci' })
      sfx('hit')
    }
  }))
  // angka yang baru dibuka karena benar: hapus dari catatan tetangga
  let prevMine = null
  $effect(() => {
    const cur = mine
    untrack(() => {
      if (prevMine && race) cur.forEach((d, i) => { if (d && !prevMine[i]) clearPeerNotes(i, d) })
      prevMine = [...cur]
    })
  })

  function key(e) {
    if (e.target.closest?.('input, textarea')) return
    const k = e.key
    if (/^[1-9]$/.test(k)) { press(+k); e.preventDefault() }
    else if (k === 'Backspace' || k === 'Delete' || k === '0') { erase(); e.preventDefault() }
    else if (k === 'n' || k === 'N') noteMode = !noteMode
    else if (k.startsWith('Arrow')) {
      if (sel < 0) sel = 40
      else {
        const r = Math.floor(sel / 9), c = sel % 9
        const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k]
        sel = ((r + dr + 9) % 9) * 9 + ((c + dc + 9) % 9)
      }
      e.preventDefault()
    }
  }

  function cellClass(i) {
    const r = Math.floor(i / 9), c = i % 9
    let s = ''
    if (c % 3 === 2 && c < 8) s += ' border-r-2 border-r-slate-700 dark:border-r-slate-950'
    if (r % 3 === 2 && r < 8) s += ' border-b-2 border-b-slate-700 dark:border-b-slate-950'
    // satu kelas latar saja per kotak (urutan prioritas), supaya tidak bergantung urutan CSS
    const peer = selPeers.has(i)
    if (i === sel) s += ' z-10 bg-amber-200 ring-[3px] ring-inset ring-amber-500 dark:bg-amber-300/20 dark:ring-amber-300'
    else if (selDigit && mine[i] === selDigit) s += ' bg-amber-200/80 dark:bg-amber-300/25'
    else if (v.given[i]) s += peer ? ' bg-slate-300 dark:bg-slate-600' : ' bg-slate-200 dark:bg-slate-700'
    else if (peer) s += ' bg-slate-100 dark:bg-slate-700/40'
    return s
  }
  const pct = (p) => Math.round((100 * p.filled) / Math.max(1, v.open))
</script>

<svelte:window onkeydown={key} />

{#snippet mini(p)}
  <span class="grid size-11 shrink-0 grid-cols-9 overflow-hidden rounded-md border border-tint/20 bg-tint/5">
    {#each p.mask as m, i (i)}
      <span class="{i % 9 === 2 || i % 9 === 5 ? 'border-r border-tint/20' : ''} {Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5 ? 'border-b border-tint/20' : ''}"
        style={m === '1' ? `background:${color[p.id]}` : m === '2' ? 'background:#64748b' : ''}></span>
    {/each}
  </span>
{/snippet}

{#snippet tuts()}
      <div class="flex w-full max-w-[30rem] flex-col gap-2">
        <div class="grid grid-cols-2 gap-2 max-sm:order-last max-sm:grid-cols-1">
          <button class="btn-ghost !py-2 {noteMode ? '!bg-amber-400 !text-ink' : ''}" onclick={() => (noteMode = !noteMode)} aria-pressed={noteMode}>✏️ Catatan {noteMode ? 'ON' : 'OFF'}</button>
          <button class="btn-ghost !py-2 max-sm:hidden" onclick={erase}>⌫ Hapus</button>
        </div>
        <!-- HP: 5 kolom x 2 baris supaya tiap tombol cukup besar untuk jari; layar lebar: satu baris -->
        <div class="grid grid-cols-5 gap-1.5 sm:grid-cols-9 sm:gap-1 luas:grid-cols-3 luas:gap-1.5">
          {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as n (n)}
            <button class="relative min-h-12 rounded-xl bg-tint/10 py-2.5 text-2xl font-bold transition hover:bg-tint/20 active:scale-95 {counts[n] >= 9 ? 'opacity-30' : ''} {noteMode ? 'text-amber-200' : ''}"
              onclick={() => press(n)}>{n}<span class="absolute right-1.5 top-0.5 text-[10px] font-normal text-muted">{Math.max(0, 9 - counts[n]) || ''}</span></button>
          {/each}
          <button class="rounded-xl bg-tint/10 py-2.5 text-xl font-bold transition hover:bg-tint/20 active:scale-95 sm:hidden" onclick={erase} aria-label="Hapus">⌫</button>
        </div>
        <p class="hidden text-center text-xs text-faint sm:block">Keyboard: angka 1-9, panah untuk pindah, Backspace hapus, N catatan.</p>
      </div>
{/snippet}

<div class="grid gap-4 luas:grid-cols-[minmax(0,1fr)_300px]">
  <div class="flex min-w-0 flex-col items-center gap-3">
    <div use:pindah={'kepala'} class="flex w-full flex-wrap items-center gap-2">
      <span class="chip font-bold">{race ? '⚡ Balap' : '🔥 Hardcore'}</span>
      <span class="chip">{DIFF[v.diff]}</span>
      {#if race && meP}<span class="chip font-bold tabular-nums" style="color:color-mix(in srgb,{color[me]} 55%,var(--fg))">{meP.score} poin</span>{/if}
      <div class="min-w-32 flex-1">{#if !over}<Timer left={v.left_ms} total={v.total_ms} />{/if}</div>
    </div>

    {#if over}
      {@const w = v.players.filter((p) => v.winners.includes(p.id))}
      <div class="card pop w-full !p-4 text-center">
        <p class="text-sm text-muted">{v.winner == null ? 'Waktu habis' : race ? 'Ada yang menghabiskan papannya' : 'Puzzle terpecahkan'}</p>
        <h2 class="text-xl font-bold">🏆 {w.map((p) => p.name).join(', ')} menang!</h2>
      </div>
    {:else}
      <div class="flex h-11 w-full max-w-md items-center justify-center max-sm:-my-1 max-sm:h-8">
        {#if flash}
          <div class="pop flex items-center gap-2 rounded-2xl px-4 py-1.5 font-bold {flash.ok ? 'bg-emerald-500/20 text-emerald-200' : 'bg-rose-600/25 text-rose-200'}">
            <span class="text-xl tabular-nums">{flash.pts > 0 ? '+' : '−'}{Math.abs(flash.pts)}</span><span class="text-sm">{flash.t}</span>
          </div>
        {:else if full}
          <p class="text-sm font-bold text-amber-300">Papan penuh, tapi masih ada yang salah. Cari dan perbaiki!</p>
        {:else if !v.mine}
          <p class="text-sm text-muted">Kamu menonton.</p>
        {:else}
          <p class="text-sm text-muted">{race ? 'Pilih kotak, isi angka. Tercepat dapat +10!' : 'Tanpa tanda salah. Yang pertama benar semua menang.'}</p>
        {/if}
      </div>
    {/if}

    <!-- papan -->
    <div class="grid aspect-square w-full max-w-[min(100%,30rem)] short:max-w-[calc(var(--isi)-4.5rem)] grid-cols-9 overflow-hidden rounded-xl border-[3px] border-slate-700 bg-white shadow-lg select-none dark:border-slate-950 dark:bg-slate-800" role="grid" aria-label="Papan sudoku">
      {#each mine as d, i (i)}
        {@const given = !!v.given[i]}
        {@const lockd = locked.has(i)}
        {@const reveal = over && !d && v.sol}
        <button class="relative grid place-items-center border-[0.5px] border-slate-400/70 text-[clamp(1rem,5vw,1.6rem)] font-bold leading-none text-fg transition-colors dark:border-slate-950/60 {cellClass(i)}"
          onclick={() => (sel = i)} aria-label="Baris {Math.floor(i / 9) + 1} kolom {(i % 9) + 1}{d ? `, ${d}` : ''}">
          {#if d}
            <span class={given ? '' : lockd ? 'text-rose-400 line-through decoration-2' : race ? 'text-[color-mix(in_srgb,var(--c)_62%,black)] dark:text-[color-mix(in_srgb,var(--c)_45%,white)] dark:[text-shadow:0_0_8px_var(--c)]' : 'text-sky-300'}
              style="--c:{color[me] ?? '#64748b'}">{d}</span>
          {:else if reveal}
            <span class="text-faint">{v.sol[i]}</span>
          {:else if notes[i]}
            <span class="grid size-full grid-cols-3 p-[6%] text-[clamp(0.45rem,1.7vw,0.62rem)] font-semibold text-fg-2">
              {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as n (n)}<span class="grid place-items-center">{notes[i] & (1 << n) ? n : ''}</span>{/each}
            </span>
          {/if}
          <!-- titik di pojok: warna pemain yang pertama mengisi kotak ini dengan benar -->
          {#if !given && v.first?.[i] != null}<span class="absolute right-[7%] top-[7%] size-[16%] rounded-full ring-1 ring-white/70 dark:ring-black/40" style="background:{color[v.first[i]]}"></span>{/if}
        </button>
      {/each}
    </div>

    {#if v.mine && !over && !jendela.luas}{@render tuts()}{/if}
  </div>

  <aside class="sisi flex flex-col gap-3">
    {#if v.mine && !over && jendela.luas}{@render tuts()}{/if}
    <div class="card !p-4">
      <h3 class="mb-2 flex items-baseline font-bold">Klasemen<span class="ml-auto text-xs font-normal text-muted">{race ? 'menurut poin' : 'menurut progres'}</span></h3>
      <div class="flex flex-col gap-1.5">
        {#each ranking as p, k (p.id)}
          <div class="flex items-center gap-2 rounded-xl px-2 py-1.5 {p.id === me ? 'bg-tint/10' : ''} {over && v.winners.includes(p.id) ? '!bg-amber-400/20' : ''}">
            <b class="w-4 text-center text-sm text-muted">{k + 1}</b>
            {#if p.mask}{@render mini(p)}{/if}
            <span class="flex min-w-0 flex-1 flex-col leading-tight">
              <span class="flex items-center gap-1.5 truncate text-sm font-semibold"><span class="size-2.5 shrink-0 rounded-sm" style="background:{color[p.id]}"></span>{avatarOf(p.id)} {p.name}{p.id === me ? ' (kamu)' : ''}</span>
              {#if race}
                <span class="text-xs text-muted">{p.firsts} tercepat · {p.miss} salah</span>
              {:else}
                <span class="mt-1 h-1.5 overflow-hidden rounded-full bg-tint/10"><span class="block h-full rounded-full transition-all" style="width:{pct(p)}%;background:{color[p.id]}"></span></span>
              {/if}
            </span>
            <b class="tabular-nums">{race ? p.score : over ? `${p.correct}/${v.open}` : `${pct(p)}%`}</b>
          </div>
        {/each}
      </div>
    </div>
    <div class="card riwayat !p-4">
      <h3 class="mb-2 font-bold">Riwayat</h3>
      <ul class="flex max-h-32 flex-col gap-1 overflow-y-auto text-sm">
        {#each v.log as l, i (v.seq - i)}<li class="rise {i ? 'text-muted' : ''}">{l}</li>{/each}
      </ul>
    </div>
    <Rules title="Aturan">
      <ul class="mt-2 list-disc space-y-1 pl-4">
        <li>Isi kotak kosong dengan angka 1-9: tiap baris, kolom, dan blok 3×3 berisi angka 1-9 tanpa kembar. Puzzle selalu punya tepat satu jawaban.</li>
        <li>Semua pemain mengerjakan puzzle yang sama bersamaan, masing-masing di papannya sendiri. Angka pemain lain tidak terlihat.</li>
        {#if race}
          <li>Mode Balap: kotak yang benar memberi poin menurut urutan: pertama +10, kedua +6, ketiga +3, sisanya +1. Warna kotak di papan menunjukkan siapa yang paling dulu menyelesaikannya.</li>
          <li>Salah isi = −5 dan kotak itu terkunci untukmu (jawabannya dibuka tanpa poin).</li>
          <li>Game selesai saat ada yang menghabiskan papannya atau waktu habis. Poin terbanyak menang.</li>
        {:else}
          <li>Mode Hardcore: tanpa poin dan tanpa tanda salah. Isian boleh diubah kapan saja.</li>
          <li>Yang pertama mengisi seluruh papan dengan benar langsung menang. Kalau waktu habis, yang paling banyak benar menang.</li>
        {/if}
        <li>Catatan (✏️) hanya terlihat olehmu, untuk menandai kandidat angka.</li>
      </ul>
    </Rules>
  </aside>
</div>
