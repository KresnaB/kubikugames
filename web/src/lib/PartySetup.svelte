<script>
  // popup pengaturan party: dipakai saat membuat party (beranda) dan saat host mengubahnya (di party)
  import { GAMES } from './catalog.js'
  import Icon from './Icon.svelte'
  import { modal } from './modal.js'

  let { cfg = null, game = null, edit = false, busy = false, onsubmit, onclose } = $props()
  const g = game ? GAMES[game] : null
  const newPin = () => String(Math.floor(1000 + Math.random() * 9000))
  let vis = $state(cfg?.vis ?? 'public')
  let pin = $state(cfg?.pin ?? newPin())
  let cap = $state(cfg?.cap ?? Math.max(8, g?.min ?? 2))
  let pinOk = $derived(/^\d{4,6}$/.test(pin))
  const TYPES = [
    ['public', 'globe', 'Publik', 'Tampil di beranda, siapa saja bisa langsung bergabung.'],
    ['locked', 'lock', 'Publik dengan PIN', 'Tampil di beranda, tapi yang mau masuk harus memasukkan PIN.'],
    ['private', 'eyeoff', 'Privat', 'Tidak tampil di beranda. Masuk hanya lewat kode atau link undangan.'],
  ]
  function submit(e) {
    e.preventDefault()
    if (vis === 'locked' && !pinOk) return
    onsubmit({ vis, cap, pin: vis === 'locked' ? pin : null })
  }
</script>

<div class="modal" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <form class="modal-panel flex max-w-md flex-col gap-5" use:modal={onclose} role="dialog" aria-modal="true" aria-label="Pengaturan party" onsubmit={submit}>
    <div class="flex items-center gap-3">
      {#if g}<span class="grid size-12 shrink-0 place-items-center rounded-xl bg-well"><img src={g.icon} alt="" class="size-10" /></span>{/if}
      <div class="min-w-0 flex-1">
        <h2 class="text-xl font-bold">{edit ? 'Pengaturan party' : 'Buat party baru'}</h2>
        {#if g}<p class="truncate text-sm text-muted">Game pertama: {g.name}</p>{/if}
      </div>
      <button type="button" class="btn-ghost !size-10 shrink-0 !rounded-xl !p-0" onclick={onclose} aria-label="Tutup"><Icon name="x" /></button>
    </div>

    <fieldset class="flex flex-col gap-2">
      <legend class="mb-2 text-sm font-semibold text-fg-2">Siapa yang bisa bergabung?</legend>
      {#each TYPES as [k, icon, label, desc]}
        <label class="flex cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] p-3 transition {vis === k ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-well'}">
          <input type="radio" name="vis" value={k} bind:group={vis} class="peer sr-only" />
          <span class="grid size-10 shrink-0 place-items-center rounded-xl {vis === k ? 'bg-brand text-white' : 'bg-well text-muted'}"><Icon name={icon} /></span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-display font-semibold">{label}</span>
            <span class="text-sm text-muted">{desc}</span>
          </span>
          <span class="grid size-5 shrink-0 place-items-center rounded-full border-2 {vis === k ? 'border-brand bg-brand text-white' : 'border-line'} peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand">{#if vis === k}<Icon name="check" class="size-3" stroke={3.5} />{/if}</span>
        </label>
      {/each}
    </fieldset>

    {#if vis === 'locked'}
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-semibold text-fg-2">PIN (4-6 angka)</span>
        <span class="flex gap-2">
          <input class="input flex-1 text-center font-display text-2xl tracking-[.4em]" inputmode="numeric" maxlength="6" autocomplete="off"
            bind:value={pin} oninput={() => (pin = pin.replace(/\D/g, ''))} aria-invalid={!pinOk} />
          <button type="button" class="btn-ghost !px-3.5" onclick={() => (pin = newPin())} title="PIN acak" aria-label="PIN acak"><Icon name="dice" /></button>
        </span>
        {#if !pinOk}<span class="text-xs font-semibold text-danger">PIN harus 4-6 angka.</span>{/if}
      </label>
    {/if}

    <div class="flex flex-col gap-1.5">
      <div class="flex items-center justify-between gap-3">
        <label for="party-cap" class="text-sm font-semibold text-fg-2">Maksimal orang</label>
        <span class="flex items-center gap-1">
          <button type="button" class="btn-ghost !size-9 !rounded-lg !p-0" onclick={() => (cap = Math.max(2, cap - 1))} aria-label="Kurangi"><Icon name="minus" class="size-4" /></button>
          <b class="w-9 text-center font-display text-xl tabular-nums">{cap}</b>
          <button type="button" class="btn-ghost !size-9 !rounded-lg !p-0" onclick={() => (cap = Math.min(15, cap + 1))} aria-label="Tambah"><Icon name="plus" class="size-4" /></button>
        </span>
      </div>
      <input id="party-cap" type="range" min="2" max="15" step="1" bind:value={cap} class="accent-brand" />
      <span class="text-xs text-muted">
        Termasuk host. {#if g && cap > g.max}{g.name} maksimal {g.max} pemain per game.{:else if g && cap < g.min}{g.name} butuh minimal {g.min} pemain (bisa ditambah bot).{/if}
        {#if edit}Pemain yang sudah di dalam tidak dikeluarkan.{/if}
      </span>
    </div>

    <!-- selalu terlihat walau isi popup lebih tinggi dari layar HP -->
    <div class="sticky -bottom-5 -mx-5 -mb-5 flex flex-row-reverse gap-2 border-t-[1.5px] border-line bg-surface p-4">
      <button class="btn-primary flex-1 text-lg" disabled={busy || (vis === 'locked' && !pinOk)}>{busy ? 'Membuat party…' : edit ? 'Simpan' : 'Buat party'}</button>
      <button type="button" class="btn-ghost sm:w-32" onclick={onclose}>Batal</button>
    </div>
  </form>
</div>
