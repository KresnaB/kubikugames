<script>
  // Kanvas gambar dengan koordinat ternormalisasi 0..1 (sama di semua ukuran layar).
  // live=true: goresan dikirim berpotongan lewat onstroke selagi menggambar.
  // fill=true: tampilkan alat ember (isi area), hanya untuk kanvas lokal (Bisik Gambar)
  let { drawing = false, live = false, fill = false, onstroke = null, onundo = null, onclear = null, limit = 0, oneColor = false, class: cls = '' } = $props()
  // limit > 0: jumlah goresan dibatasi; oneColor: warna goresan pertama mengunci sisanya (babak kejutan Tebak Coretan)

  const W = 800, H = 600
  const COLORS = ['#0f172a', '#ffffff', '#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#92400e', '#94a3b8']
  const SIZES = [4, 10, 24]
  let cv, ctx
  let color = $state('#0f172a'), size = $state(10), tool = $state('pen')
  let strokes = [] // goresan {id,c,w,p} atau isian {fill,c,p:[x,y]}, diputar ulang berurutan saat undo
  let cur = null, pending = [], timer, nextId = 1
  let used = $state(0), locked = $state(null)
  const count = () => { used = new Set(strokes.map((s) => s.id)).size; locked = oneColor && strokes[0] ? strokes[0].c : null; if (locked) color = locked }

  $effect(() => { ctx = cv.getContext('2d'); redraw() })

  // flood fill scanline; toleransi longgar supaya piksel tepi garis (anti-aliasing) ikut terisi
  function flood(nx, ny, hex) {
    const x0 = Math.min(W - 1, Math.floor(nx * W)), y0 = Math.min(H - 1, Math.floor(ny * H))
    const img = ctx.getImageData(0, 0, W, H), d = img.data
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255
    const i0 = (y0 * W + x0) * 4, tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2]
    if (tr === r && tg === g && tb === b) return
    const TOL = 180 // jumlah selisih 3 kanal (maks 765)
    const ok = (q) => { const i = q * 4; return Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb) <= TOL }
    const done = new Uint8Array(W * H)
    const stack = [y0 * W + x0]
    while (stack.length) {
      const q0 = stack.pop()
      if (done[q0] || !ok(q0)) continue
      const y = (q0 / W) | 0
      let l = q0, rt = q0
      while (l % W > 0 && !done[l - 1] && ok(l - 1)) l--
      while (rt % W < W - 1 && !done[rt + 1] && ok(rt + 1)) rt++
      for (let q = l; q <= rt; q++) {
        done[q] = 1
        if (y > 0 && !done[q - W] && ok(q - W)) stack.push(q - W)
        if (y < H - 1 && !done[q + W] && ok(q + W)) stack.push(q + W)
      }
    }
    for (let q = 0; q < W * H; q++) if (done[q]) { const i = q * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255 }
    ctx.putImageData(img, 0, 0)
  }

  function line(s) {
    if (s.fill) return flood(s.p[0], s.p[1], s.c)
    const p = s.p
    if (p.length < 2) return
    ctx.strokeStyle = s.c
    ctx.lineWidth = s.w
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(p[0] * W, p[1] * H)
    if (p.length === 2) ctx.lineTo(p[0] * W + 0.1, p[1] * H)
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * W, p[i + 1] * H)
    ctx.stroke()
  }
  function redraw() {
    if (!ctx) return
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, W, H)
    strokes.forEach(line)
  }

  export function add(s) { strokes.push(s); if (ctx) line(s) }
  export function set(arr) { strokes = [...arr]; nextId = Math.max(nextId, ...arr.map((s) => (s.id ?? 0) + 1)); redraw(); count() }
  export function image() {
    const d = cv.toDataURL('image/webp', 0.7)
    return d.startsWith('data:image/webp') ? d : cv.toDataURL('image/jpeg', 0.7)
  }

  const pos = (e) => {
    const r = cv.getBoundingClientRect()
    return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]
  }
  function flush() {
    if (!cur || pending.length < 4) return
    onstroke?.({ id: cur.id, c: cur.c, w: cur.w, p: pending })
    pending = pending.slice(-2) // potongan berikutnya menyambung dari titik terakhir
  }
  function down(e) {
    if (!drawing) return
    if (fill && tool === 'fill') {
      const op = { fill: true, c: color, p: pos(e) }
      strokes.push(op)
      line(op)
      return
    }
    if (limit && used >= limit) return
    cv.setPointerCapture(e.pointerId)
    cur = { id: nextId++, c: color, w: size, p: pos(e) }
    pending = [...cur.p]
    strokes.push(cur)
    count()
    line(cur)
    if (live) timer = setInterval(flush, 60)
  }
  function move(e) {
    if (!cur) return
    const [x, y] = pos(e)
    cur.p.push(x, y)
    pending.push(x, y)
    line({ ...cur, p: cur.p.slice(-4) })
  }
  function up() {
    if (!cur) return
    clearInterval(timer)
    if (live && (pending.length >= 4 || cur.p.length === 2)) onstroke?.({ id: cur.id, c: cur.c, w: cur.w, p: pending })
    cur = null
    pending = []
  }
  function undo() {
    strokes.pop()
    redraw()
    count()
    onundo?.()
  }
  function clear() {
    strokes = []
    redraw()
    count()
    onclear?.()
  }
</script>

<div class="flex flex-col gap-2">
  <canvas bind:this={cv} width={W} height={H}
    class="{cls} aspect-[4/3] w-full touch-none rounded-2xl bg-white shadow-lg {drawing ? (fill && tool === 'fill' ? 'cursor-cell' : 'cursor-crosshair') : ''}"
    onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}></canvas>
  {#if drawing}
    <div class="flex flex-wrap items-center gap-2">
      {#if fill}
        <div class="flex gap-1 rounded-2xl bg-shade/30 p-1" role="radiogroup" aria-label="Alat gambar">
          <button role="radio" aria-checked={tool === 'pen'} class="rounded-xl px-3 py-1.5 text-sm {tool === 'pen' ? 'bg-violet-500' : 'hover:bg-tint/10'}" onclick={() => (tool = 'pen')}>✏️ Pena</button>
          <button role="radio" aria-checked={tool === 'fill'} class="rounded-xl px-3 py-1.5 text-sm {tool === 'fill' ? 'bg-violet-500' : 'hover:bg-tint/10'}" onclick={() => (tool = 'fill')}>🪣 Isi</button>
        </div>
        <span class="mx-1 h-6 w-px bg-tint/20"></span>
      {/if}
      {#if limit}<span class="chip font-bold {used >= limit ? 'bg-rose-500/25' : 'bg-violet-500/20'}">✏️ Sisa {limit - used} goresan</span>{/if}
      {#each locked ? [locked] : COLORS as c}
        <button aria-label="Warna {c}" class="size-8 rounded-full border-2 transition {color === c ? 'scale-110 border-violet-400' : 'border-tint/20'}"
          style="background:{c}" onclick={() => (color = c)}></button>
      {/each}
      <span class="mx-1 h-6 w-px bg-tint/20"></span>
      {#each SIZES as s}
        <button aria-label="Ukuran {s}" class="grid size-9 place-items-center rounded-xl {size === s && tool === 'pen' ? 'bg-violet-500' : 'bg-tint/10'}" onclick={() => { size = s; tool = 'pen' }}>
          <span class="rounded-full bg-white" style="width:{s / 2 + 3}px;height:{s / 2 + 3}px"></span>
        </button>
      {/each}
      <span class="flex-1"></span>
      <button class="btn-ghost !px-3 !py-2" onclick={undo}>↶ Batal</button>
      <button class="btn-ghost !px-3 !py-2" onclick={clear}>🗑 Hapus</button>
    </div>
  {/if}
</div>
