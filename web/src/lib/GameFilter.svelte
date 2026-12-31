<script>
  // bilah cari / kategori / urutkan untuk GameList (beranda & pemilih game di lobi), plus pesan kalau tidak ada yang cocok
  import Icon from './Icon.svelte'
  import { CATS } from './catalog.js'
  let { f } = $props()
</script>

<div class="flex flex-col gap-2.5">
  <div class="flex flex-wrap gap-2">
    <label class="relative min-w-0 flex-[1_1_100%] sm:flex-[1_1_15rem]">
      <span class="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-faint"><Icon name="search" class="size-[1.15rem]" /></span>
      <input class="input !py-2.5 !pl-10 !text-base" type="search" placeholder="Cari game…" bind:value={f.q} aria-label="Cari game" />
    </label>
    <select class="input !w-auto min-w-0 flex-1 !py-2.5 !pl-3 !pr-6 !text-base font-semibold sm:!pr-8 sm:!text-sm sm:flex-none" bind:value={f.people} aria-label="Jumlah pemain">
      <option value={0}>Pemain</option>
      {#each Array.from({ length: 14 }, (_, i) => i + 2) as n}<option value={n}>{n} pemain</option>{/each}
    </select>
    <select class="input !w-auto min-w-0 flex-1 !py-2.5 !pl-3 !pr-6 !text-base font-semibold sm:!pr-8 sm:!text-sm sm:flex-none" bind:value={f.sort} aria-label="Urutkan">
      <option value="pop">Terpopuler</option>
      <option value="new">Terbaru</option>
      <option value="az">Nama A–Z</option>
      <option value="few">Pemain paling sedikit</option>
      <option value="many">Pemain paling banyak</option>
    </select>
  </div>
  <!-- tab kategori: digeser ke samping di HP -->
  <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 max-sm:pr-12 max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Kategori game">
    <button class="pill" aria-pressed={f.cat === ''} onclick={() => (f.cat = '')}>Semua</button>
    {#each CATS as [k, label]}
      <button class="pill" aria-pressed={f.cat === k} onclick={() => (f.cat = f.cat === k ? '' : k)}>{label}</button>
    {/each}
    <span class="mx-0.5 w-px shrink-0 self-stretch bg-line" aria-hidden="true"></span>
    <button class="pill" aria-pressed={f.botOnly} onclick={() => (f.botOnly = !f.botOnly)}><Icon name="bot" class="size-4" />Bisa lawan bot</button>
  </div>
</div>
{#if !f.shown.length}
  <div class="flex flex-col items-center gap-2 py-10 text-center text-muted">
    <span class="grid size-12 place-items-center rounded-full bg-well text-faint"><Icon name="search" class="size-6" /></span>
    <p class="font-semibold text-fg-2">Tidak ada game yang cocok</p>
    <p class="text-sm">Coba kata lain atau longgarkan filternya.</p>
    <button class="btn-ghost mt-1 !py-2 text-sm" onclick={() => f.reset()}>Hapus filter</button>
  </div>
{/if}
