<script>
  // tombol yang sama di pojok kanan atas jendela semua game: obrolan (hanya saat layar penuh, karena panel sampingnya tertutup) dan layar penuh
  import Icon from './Icon.svelte'
  import { layar, layarPenuh } from './layar.svelte.js'
  import { net } from './net.svelte.js'
  let { mendatar = false } = $props()
</script>

{#if layar.penuh}
  {#if !net.online}<span class="tombol-jendela !bg-rose-700" role="status"><Icon name="warn" class="size-4" /><span class="max-sm:hidden">Menyambung ulang…</span></span>{/if}
  <button type="button" class="tombol-jendela relative" onclick={() => (layar.obrolan = true)} title="Obrolan" aria-label="Obrolan{layar.baru ? `, ${layar.baru} pesan baru` : ''}"><Icon name="chat" class="size-4" />
    {#if layar.baru}<span class="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] leading-4 text-white">{layar.baru > 9 ? '9+' : layar.baru}</span>{/if}</button>
{/if}
<button type="button" class="tombol-jendela" data-penuh onclick={() => layarPenuh(undefined, { mendatar })} title={layar.penuh ? 'Keluar layar penuh (F)' : 'Layar penuh (F)'} aria-label={layar.penuh ? 'Keluar layar penuh' : 'Layar penuh'}>
  <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={layar.penuh ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></svg><span class="max-sm:hidden">{layar.penuh ? 'Keluar' : 'Layar penuh'}</span>
</button>
