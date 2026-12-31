<script>
  import { AVATARS } from './catalog.js'
  import { me, saveMe } from './net.svelte.js'
  import Icon from './Icon.svelte'
  // Nama + avatar, disimpan di browser (tanpa login). Avatar dipilih lewat popover supaya form tetap ringkas.
  let { onchange = null } = $props()
  const m = me()
  let name = $state(m.name || '')
  let avatar = $state(m.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)])
  let open = $state(false)
  let box = $state()
  $effect(() => {
    const cur = me()
    saveMe({ ...cur, name: name.trim().slice(0, 20), avatar })
    onchange?.(name.trim())
  })
</script>

<svelte:window
  onpointerdown={(e) => open && box && !box.contains(e.target) && (open = false)}
  onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="relative flex flex-col gap-1.5" bind:this={box}>
  <label for="profile-name" class="text-sm font-semibold text-fg-2">Nama kamu</label>
  <div class="flex gap-2">
    <button type="button" class="relative grid size-[3.25rem] shrink-0 place-items-center rounded-xl border-[1.5px] border-line bg-well text-3xl transition hover:border-brand"
      aria-haspopup="dialog" aria-expanded={open} aria-label="Ganti avatar (sekarang {avatar})" title="Ganti avatar" onclick={() => (open = !open)}>
      {avatar}
      <span class="absolute -bottom-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-brand text-white"><Icon name="swap" class="size-3" stroke={2.6} /></span>
    </button>
    <input id="profile-name" class="input" maxlength="20" placeholder="mis. Budi" bind:value={name} autocomplete="nickname" />
  </div>
  {#if open}
    <div class="sheet-up absolute left-0 top-full z-30 mt-2 w-full max-w-xs rounded-2xl border-[1.5px] border-line bg-surface p-2.5 shadow-xl shadow-black/15" role="dialog" aria-label="Pilih avatar">
      <div class="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Pilih avatar">
        {#each AVATARS as a}
          <button type="button" role="radio" aria-checked={a === avatar} aria-label="Avatar {a}"
            class="grid aspect-square place-items-center rounded-xl text-2xl transition {a === avatar ? 'bg-brand-soft ring-2 ring-brand' : 'bg-well hover:bg-tint/10'}"
            onclick={() => { avatar = a; open = false }}>{a}</button>
        {/each}
      </div>
    </div>
  {/if}
</div>
