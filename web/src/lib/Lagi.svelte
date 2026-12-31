<script module>
  /** pemain online selain host yang belum menekan Siap: host baru bisa mulai lagi setelah daftar ini kosong */
  export const belumSiap = (st) => (st ? st.players.filter((p) => (st.lineup?.play ?? []).includes(p.id) && p.id !== st.host && !(st.ready ?? []).includes(p.id)) : [])
</script>

<script>
  // tombol "Main lagi" di papan skor akhir, di dalam panggung game: tidak perlu menggulir atau keluar dari layar penuh
  import Icon from './Icon.svelte'
  import { net, send } from './net.svelte.js'
  let st = $derived(net.st)
  let tunggu = $derived(belumSiap(st))
  let siap = $derived((st.ready ?? []).includes(st.me))
</script>

<div data-theme="dark" class="pointer-events-auto mt-1 flex flex-col items-center gap-1.5 text-center">
  {#if st.me === st.host}
    <div class="flex flex-wrap justify-center gap-2">
      <button type="button" class="btn-primary !px-4 !py-2" disabled={tunggu.length > 0} onclick={() => send({ t: 'again' })}><Icon name="play" class="size-4" />Main lagi</button>
      <button type="button" class="btn-ghost !px-4 !py-2" onclick={() => send({ t: 'lobby' })}><Icon name="swap" class="size-4" />Ganti game</button>
    </div>
    {#if tunggu.length}<p class="text-xs font-semibold text-amber-300">Menunggu Siap: {tunggu.map((p) => p.name).join(', ')}</p>{/if}
  {:else}
    <button type="button" class="!px-4 !py-2 {siap ? 'btn bg-emerald-700 text-white' : 'btn-primary'}" aria-pressed={siap} onclick={() => send({ t: 'ready', on: !siap })}>{#if siap}<Icon name="check" stroke={3} class="size-4" />Siap! (ketuk untuk batal){:else}Siap main lagi{/if}</button>
    {#if siap}<p class="text-xs text-muted">Menunggu host memulai lagi…</p>{/if}
  {/if}
</div>
