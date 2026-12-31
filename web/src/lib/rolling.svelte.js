import { untrack } from 'svelte'
import { sfx } from './sound.svelte.js'

/**
 * Animasi kocok dadu: `on` true selama `ms` setelah lemparan baru (fase "show" dengan seq baru),
 * `tick` bertambah tiap 70 ms supaya wajah dadu acak berganti. Panggil saat inisialisasi komponen.
 */
export function rolling(get, ms = 800) {
  const s = $state({ on: false, tick: 0 })
  let last = -1, iv, to
  $effect(() => {
    const { seq, phase } = get()
    untrack(() => {
      if (phase !== 'show' || seq === last) return
      last = seq
      s.on = true
      sfx('dice')
      clearInterval(iv)
      clearTimeout(to)
      iv = setInterval(() => s.tick++, 70)
      to = setTimeout(() => { clearInterval(iv); s.on = false }, ms)
    })
  })
  $effect(() => () => { clearInterval(iv); clearTimeout(to) })
  return s
}
