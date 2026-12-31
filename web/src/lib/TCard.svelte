<script>
  // kartu Tangga Kartu. card = {n: 1..12 | 0 (Bebas) | 13 (Lewati), c: 0..3}; tanpa card = sisi belakang
  let { card = null, class: cls = 'w-16' } = $props()
  const RAW = import.meta.glob('../assets/tangga/{wild,skip}.svg', { eager: true, query: '?raw', import: 'default' })
  const BACK = Object.values(import.meta.glob('../assets/tangga/back.svg', { eager: true, query: '?url', import: 'default' }))[0]
  const icon = (n) => RAW[`../assets/tangga/${n}.svg`] ?? ''
  const HEX = ['#e11d48', '#eab308', '#16a34a', '#2563eb']
  let wild = $derived(card?.n === 0)
  let skip = $derived(card?.n === 13)
  let hex = $derived(card && !wild && !skip ? HEX[card.c] : null)
</script>

{#if !card}
  <span class="relative block aspect-[2/3] shrink-0 overflow-hidden rounded-[11%] shadow-[0_4px_10px_rgba(0,0,0,.45)] {cls}">
    {#if BACK}<img src={BACK} alt="" class="size-full object-cover" />
    {:else}<span class="block size-full rounded-[11%] border-[5cqw] border-white bg-gradient-to-br from-indigo-700 to-violet-900"></span>{/if}
  </span>
{:else}
  <span class="relative block aspect-[2/3] shrink-0 overflow-hidden rounded-[11%] border-[1.5px] border-ink shadow-[0_4px_10px_rgba(0,0,0,.45)] {cls}"
    style="container-type:inline-size;background:{hex ? '#fdf8ef' : wild ? 'linear-gradient(160deg,#312e81,#1e1b4b)' : 'linear-gradient(160deg,#334155,#0f172a)'}">
    {#if hex}
      <!-- pita warna atas dengan anak tangga -->
      <span class="absolute inset-x-0 top-0 h-[22%]" style="background:repeating-linear-gradient(90deg,{hex} 0 16%,color-mix(in srgb,{hex} 78%,#000) 16% 20%)"></span>
      <span class="absolute inset-x-0 bottom-0 h-[9%]" style="background:{hex}"></span>
      <span class="tc-num absolute inset-x-0 top-[24%] text-center font-black leading-none" style="color:{hex};font-size:{card.n > 9 ? 50 : 62}cqw">{card.n}</span>
      <span class="tc-num absolute left-[7%] top-[2.5%] font-black leading-none text-white @max-[44px]:hidden" style="font-size:19cqw">{card.n}</span>
    {:else}
      <span class="absolute inset-[7%] rounded-[9%] border-[1.5cqw] {wild ? 'border-amber-300/70' : 'border-rose-300/60'}"></span>
      <span class="absolute left-1/2 top-[40%] w-[62%] -translate-x-1/2 -translate-y-1/2 [&>svg]:block [&>svg]:w-full {skip ? 'text-rose-300' : ''}">{@html icon(wild ? 'wild' : 'skip')}</span>
      <span class="absolute inset-x-0 bottom-[11%] text-center font-black uppercase leading-none tracking-wide text-white @max-[44px]:hidden" style="font-size:15cqw">{wild ? 'Bebas' : 'Lewati'}</span>
    {/if}
  </span>
{/if}

<style>
  :global(.tc-num) {
    -webkit-text-stroke: 0.07em #0f0b1e;
    paint-order: stroke fill;
    text-shadow: 0 0.05em 0 #0f0b1e;
    font-family: 'Fredoka', system-ui, sans-serif;
  }
</style>
