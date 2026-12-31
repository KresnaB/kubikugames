<script module>
  // aset dari Neon (glob: aman walau file belum ada -> cadangan simbol unicode)
  const RAW = import.meta.glob('../assets/cards/*.svg', { eager: true, query: '?raw', import: 'default' })
  const URL = import.meta.glob('../assets/cards/back.svg', { eager: true, query: '?url', import: 'default' })
  const raw = (n) => RAW[`../assets/cards/${n}.svg`]
  const BACK = Object.values(URL)[0]
  const SUIT = ['s', 'h', 'd', 'c'].map((k) => raw(`suit-${k}`))
  const FACE = { 11: raw('face-j'), 12: raw('face-q'), 13: raw('face-k') }
  export const SUIT_CH = ['♠', '♥', '♦', '♣']
  export const SUIT_NAME = ['Sekop', 'Hati', 'Wajik', 'Keriting']
  export const rankStr = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] ?? String(r)
  export const cardLabel = (c) => `${rankStr(c.r)}${SUIT_CH[c.s]}`
  // posisi pip kartu angka (persen area tengah); y > 50 digambar terbalik seperti kartu sungguhan
  const L = 22, M = 50, R = 78
  const PIPS = {
    2: [[M, 10], [M, 90]],
    3: [[M, 10], [M, 50], [M, 90]],
    4: [[L, 10], [R, 10], [L, 90], [R, 90]],
    5: [[L, 10], [R, 10], [M, 50], [L, 90], [R, 90]],
    6: [[L, 10], [R, 10], [L, 50], [R, 50], [L, 90], [R, 90]],
    7: [[L, 10], [R, 10], [M, 30], [L, 50], [R, 50], [L, 90], [R, 90]],
    8: [[L, 10], [R, 10], [M, 30], [L, 50], [R, 50], [M, 70], [L, 90], [R, 90]],
    9: [[L, 10], [R, 10], [L, 36.7], [R, 36.7], [M, 50], [L, 63.3], [R, 63.3], [L, 90], [R, 90]],
    10: [[L, 10], [R, 10], [M, 23], [L, 36.7], [R, 36.7], [L, 63.3], [R, 63.3], [M, 77], [L, 90], [R, 90]],
  }
</script>

<script>
  // card = {r: 2..14, s: 0..3} (0 ♠ 1 ♥ 2 ♦ 3 ♣); tanpa card = punggung kartu
  let { card = null, class: cls = 'w-20' } = $props()
  let red = $derived(card && (card.s === 1 || card.s === 2))
  let color = $derived(red ? '#e11d48' : '#1e1b2e')
</script>

{#snippet suit(s, c = '')}
  {#if SUIT[s]}<span class="pc-suit {c}">{@html SUIT[s]}</span>{:else}<span class="pc-suit leading-none {c}" style="font-size:100cqw">{SUIT_CH[s]}</span>{/if}
{/snippet}

{#if !card}
  <span class="relative block aspect-[5/7] shrink-0 overflow-hidden rounded-[10%] shadow-[0_4px_10px_rgba(0,0,0,.45)] {cls}">
    {#if BACK}<img src={BACK} alt="" class="size-full object-cover" draggable="false" />
    {:else}<span class="block size-full rounded-[10%] border-[5cqw] border-white bg-gradient-to-br from-teal-600 to-indigo-700"></span>{/if}
  </span>
{:else}
  <span class="pc relative block aspect-[5/7] shrink-0 select-none rounded-[10%] bg-white shadow-[0_4px_10px_rgba(0,0,0,.45)] ring-1 ring-black/10 {cls}"
    style="container-type:inline-size;color:{color}" aria-label={cardLabel(card)}>
    <!-- indeks pojok -->
    {#each [0, 1] as flip}
      <span class="absolute flex w-[17cqw] flex-col items-center {flip ? 'bottom-[3.5%] right-[4%] rotate-180' : 'left-[4%] top-[3.5%]'}">
        <span class="pc-rank font-black leading-none" style="font-size:{card.r === 10 ? 15 : 18}cqw">{rankStr(card.r)}</span>
        {@render suit(card.s, 'mt-[1cqw] w-[12cqw]')}
      </span>
    {/each}
    <!-- tengah -->
    <span class="absolute inset-x-[19%] inset-y-[11%]">
      {#if card.r === 14}
        <span class="absolute left-1/2 top-1/2 w-[50cqw] -translate-x-1/2 -translate-y-1/2">{@render suit(card.s)}</span>
      {:else if card.r >= 11}
        {#if FACE[card.r]}
          <span class="pc-face absolute inset-0 overflow-hidden rounded-[6cqw]">{@html FACE[card.r]}</span>
        {:else}
          <span class="absolute inset-0 grid place-items-center rounded-[6cqw] border-[1.5cqw] border-current"><span class="pc-rank font-black" style="font-size:34cqw">{rankStr(card.r)}</span></span>
        {/if}
      {:else}
        <!-- kartu kecil (< 64px): satu pip besar saja supaya tetap terbaca -->
        <span class="pc-pips absolute inset-0">
          {#each PIPS[card.r] as [x, y]}
            <span class="absolute w-[19cqw] -translate-x-1/2 -translate-y-1/2 {y > 50 ? 'rotate-180' : ''}" style="left:{x}%;top:{y}%">{@render suit(card.s)}</span>
          {/each}
        </span>
        <span class="pc-one absolute left-1/2 top-1/2 hidden w-[40cqw] -translate-x-1/2 -translate-y-1/2">{@render suit(card.s)}</span>
      {/if}
    </span>
  </span>
{/if}

<style>
  .pc-rank { font-family: 'Fredoka', system-ui, sans-serif; letter-spacing: -0.04em; }
  .pc-suit { display: block; }
  .pc-suit :global(svg), .pc-face :global(svg) { display: block; width: 100%; height: 100%; }
  .pc-suit :global(svg) { height: auto; aspect-ratio: 1; }
  @container (max-width: 64px) {
    .pc-pips { display: none; }
    .pc-one { display: block; }
  }
</style>
