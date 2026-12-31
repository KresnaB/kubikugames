<script>
  import { untrack } from 'svelte'
  import { sfx } from './sound.svelte.js'
  // Sisa waktu dari server (ms), dihitung mundur secara lokal.
  let { left = 0, total = 1, onend = null } = $props()
  let end = $derived(performance.now() + left)
  let now = $state(performance.now())
  $effect(() => {
    const e = end
    let fired = false, raf
    const loop = () => {
      const t = performance.now() // jangan baca `now` di sini: effect jadi bergantung pada dirinya sendiri
      now = t
      if (t >= e && !fired) { fired = true; untrack(() => onend?.()) }
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  })
  let rem = $derived(Math.max(0, end - now))
  let sec = $derived(Math.ceil(rem / 1000))
  let pct = $derived(Math.min(100, (rem / Math.max(1, total)) * 100))
  let lastTick = 0
  $effect(() => {
    if (sec >= 1 && sec <= 3 && sec !== lastTick) sfx('tick')
    lastTick = sec
  })
</script>

<div class="flex items-center gap-3" role="timer" aria-label="Sisa waktu">
  <div class="h-3 flex-1 overflow-hidden rounded-full bg-tint/10 ring-1 ring-inset ring-tint/10">
    <div class="h-full rounded-full {pct > 50 ? 'bg-emerald-500' : pct > 25 ? 'bg-amber-400' : 'bg-rose-500'}" style="width:{pct}%"></div>
  </div>
  <span class="w-10 text-right font-bold tabular-nums {pct <= 25 ? 'text-rose-400' : ''}">{sec}</span>
</div>
