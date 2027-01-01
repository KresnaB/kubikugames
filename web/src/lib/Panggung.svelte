<script>
  // Jendela game 2D: ukuran, bingkai, dan tombolnya sama dengan jendela game 3D (kelas `jendela` di app.css).
  // Isinya disusun pada ukuran logis yang tetap lalu diperbesar atau diperkecil, jadi di layar penuh semuanya ikut membesar.
  // Yang tersedia untuk isi: konteks 'panggung' (luas), atribut data-luas (varian `luas:` dan `short:`) saat jendelanya mendatar, dan --isi = tinggi yang tersedia.
  import { onDestroy, setContext } from 'svelte'
  import Lagi from './Lagi.svelte'
  import TombolLayar from './TombolLayar.svelte'
  import { layar, layarPenuh } from './layar.svelte.js'
  let { warna = '', over = false, children } = $props()

  let w = $state(0), h = $state(0), isi = $state(0)
  const jepit = (x, a, b) => Math.min(b, Math.max(a, x))
  let luas = $derived(w >= 600 && w / h >= 1.15)
  let skala = $derived(!w ? 1 : luas ? jepit(Math.min(w / 1152, h / 720), 0.78, 2.6) : jepit(w / (w < 600 ? 390 : 620), 0.85, 1.7))
  setContext('panggung', { get luas() { return luas } })
  onDestroy(() => { if (layar.penuh) layarPenuh(false) })

  function onKey(e) {
    const t = e.target
    if (e.key.toLowerCase() !== 'f' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || t?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t?.tagName) || document.querySelector('[aria-modal=true],dialog[open]')) return
    e.preventDefault(); layarPenuh()
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="jendela text-white {layar.penuh ? 'penuh' : ''}" data-theme="dark" data-panggung bind:clientWidth={w} bind:clientHeight={h}>
  <div class="absolute inset-0 bg-[#171427]" aria-hidden="true"><div class="size-full bg-gradient-to-br opacity-20 {warna}"></div></div>
  <div class="absolute left-0 top-0 flex origin-top-left flex-col" data-luas={luas || undefined} data-skala={skala.toFixed(4)}
    style="width:{w / skala}px;height:{h / skala}px;transform:{skala === 1 ? 'none' : `scale(${skala})`};--isi:{isi}px;{layar.penuh ? 'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' : ''}">
    <div class="flex min-h-11 flex-none items-center gap-2 px-2.5 pt-2">
      <div class="min-w-0 flex-1" data-slot="kepala"></div>
      <div class="flex flex-none items-center gap-1.5"><span class="contents" data-slot="alat"></span><TombolLayar /></div>
    </div>
    <div class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5" data-gulir>
      <div class="flex h-full flex-col" bind:clientHeight={isi}><div class="my-auto w-full pb-px">{@render children()}</div></div>
    </div>
    {#if over}<div class="flex-none border-t-[1.5px] border-line bg-surface/90 px-3 pb-2.5 pt-1.5"><Lagi /></div>{/if}
  </div>
</div>
