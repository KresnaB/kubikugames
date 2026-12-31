<script>
  import HIcon from './HIcon.svelte'
  // card = {c: 0..3 | null, k} ; tanpa card = sisi belakang
  let { card = null, class: cls = 'w-20' } = $props()

  const BACK = Object.values(import.meta.glob('../assets/habis/back.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const COL = [
    { light: '#ff7a7c', base: '#e5383b', dark: '#9e1519' }, // merah
    { light: '#ffe066', base: '#f5b700', dark: '#b07b00' }, // kuning
    { light: '#5ee08f', base: '#22a85a', dark: '#11693a' }, // hijau
    { light: '#7aa9ff', base: '#2f6fe4', dark: '#1a43a0' }, // biru
  ]
  // [ikon tengah, teks]
  const FACE = {
    skip: ['skip'], rev: ['rev'], all: ['all'], skipall: ['skipall'], w: ['wild'], roul: ['roul'],
    d2: ['draw', '+2'], d4: ['draw', '+4'], wd4: ['wild', '+4'], wrd4: ['wildrev', '+4'], wd6: ['wild', '+6'], wd10: ['wild', '+10'],
  }
  let face = $derived(card ? (FACE[card.k] ?? [null, card.k]) : [])
  let icon = $derived(face[0])
  let label = $derived(face[1])
  let wild = $derived(card?.c === null)
  let c = $derived(card && !wild ? COL[card.c] : null)
  let bg = $derived(wild ? 'linear-gradient(150deg,#3a3157,#1a1529 60%,#0f0b1e)' : c ? `linear-gradient(150deg,${c.light},${c.base} 42%,${c.dark})` : '')
  let mark = $derived(label === '6' || label === '9')
</script>

{#snippet glyph(big)}
  {#if label}
    <span class="hc-text font-black leading-none {mark ? 'underline decoration-[0.09em] underline-offset-[0.12em]' : ''}"
      style="font-size:{big ? (label.length > 2 ? 32 : label.length > 1 ? 40 : 52) : label.length > 2 ? 13 : 17}cqw">{label}</span>
  {:else if icon}
    <HIcon name={icon} class="hc-icon {big ? 'size-[50cqw]' : 'size-[17cqw]'}" />
  {/if}
{/snippet}

{#if !card}
  <span class="relative block aspect-[5/7] shrink-0 overflow-hidden rounded-[12%] shadow-[0_4px_10px_rgba(0,0,0,.45)] {cls}">
    {#if BACK}<img src={BACK} alt="" class="size-full object-cover" />
    {:else}<span class="block size-full rounded-[12%] border-[5cqw] border-white bg-gradient-to-br from-violet-600 to-fuchsia-600"></span>{/if}
  </span>
{:else}
  <span class="relative block aspect-[5/7] shrink-0 rounded-[12%] bg-white shadow-[0_4px_10px_rgba(0,0,0,.45)] {cls}" style="container-type:inline-size">
    <span class="absolute inset-[5.5%] overflow-hidden rounded-[9%]" style="background:{bg}">
      <!-- kilap diagonal -->
      <span class="absolute -left-1/3 -top-[38%] h-[70%] w-[170%] rotate-[-28deg] bg-tint/[.13]"></span>
      <!-- wajik tengah -->
      <span class="absolute left-1/2 top-1/2 aspect-square w-[64%] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[24%] border-white/90"
        style="border-width:2.6cqw;background:{wild ? 'conic-gradient(from 0deg,#e5383b 0 25%,#f5b700 0 50%,#22a85a 0 75%,#2f6fe4 0)' : 'rgba(255,255,255,.17)'}"></span>
      <!-- simbol tengah -->
      <span class="absolute inset-0 grid place-items-center text-white">
        {#if icon && label}
          <span class="flex flex-col items-center gap-[2cqw]">
            <HIcon name={icon} class="hc-icon size-[26cqw]" />
            <span class="hc-text font-black leading-none" style="font-size:{label.length > 2 ? 26 : 32}cqw">{label}</span>
          </span>
        {:else}
          {@render glyph(true)}
        {/if}
      </span>
      <!-- indeks pojok -->
      <span class="absolute left-[6%] top-[4%] text-white @max-[56px]:hidden">{@render glyph(false)}</span>
      <span class="absolute bottom-[4%] right-[6%] rotate-180 text-white @max-[56px]:hidden">{@render glyph(false)}</span>
    </span>
  </span>
{/if}

<style>
  :global(.hc-text) {
    -webkit-text-stroke: 0.09em #0f0b1e;
    paint-order: stroke fill;
    text-shadow: 0 0.06em 0 #0f0b1e;
    font-family: 'Fredoka', system-ui, sans-serif;
  }
  :global(.hc-icon) {
    filter: drop-shadow(1.2cqw 0 0 #0f0b1e) drop-shadow(-1.2cqw 0 0 #0f0b1e) drop-shadow(0 1.2cqw 0 #0f0b1e) drop-shadow(0 -1.2cqw 0 #0f0b1e) drop-shadow(0 1.6cqw 0 #0f0b1e);
  }
</style>
