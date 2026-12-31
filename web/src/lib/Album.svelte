<script>
  // Album Bisik Gambar dari riwayat (GET /api/game/:id)
  let { id, code } = $props()
  let data = $state(null), err = $state('')
  $effect(() => {
    fetch(`/api/party/${code}/game/${id}`).then((r) => r.json()).then((d) => (data = d.album)).catch(() => (err = 'Album gagal dimuat'))
  })
  const n = (by) => data?.names?.[by] ?? '???'
</script>

{#if err}<p class="text-rose-400">{err}</p>
{:else if !data}<p class="text-muted">Memuat album…</p>
{:else}
  <div class="flex flex-col gap-6">
    {#each data.books as book, i}
      <div class="card">
        <h3 class="mb-3 text-lg font-bold">📖 Buku #{i + 1}: dimulai oleh {n(book[0]?.by)}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          {#each book as e}
            <div class="rounded-2xl bg-shade/20 p-3">
              <p class="mb-1 text-sm text-muted">{n(e.by)} {e.img ? 'menggambar' : 'menulis'}{e.likes?.length ? ` · ❤️ ${e.likes.length}` : ''}:</p>
              {#if e.img}
                {#if e.data}<img src={e.data} alt="Gambar oleh {n(e.by)}" class="w-full rounded-xl bg-white" />{:else}<p class="italic text-faint">(kanvas kosong)</p>{/if}
              {:else}<p class="text-lg font-semibold">“{e.data}”</p>{/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}
