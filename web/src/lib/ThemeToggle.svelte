<script>
  // pengalih tema: ikut perangkat (bawaan), terang, atau gelap
  import Icon from './Icon.svelte'
  import { theme, setTheme } from './theme.svelte.js'

  let open = $state(false)
  let box = $state()
  const OPTS = [['system', 'monitor', 'Ikuti perangkat'], ['light', 'sun', 'Terang'], ['dark', 'moon', 'Gelap']]
</script>

<svelte:window
  onpointerdown={(e) => open && box && !box.contains(e.target) && (open = false)}
  onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="relative" bind:this={box}>
  <button class="btn-ghost !size-10 !rounded-xl !p-0" aria-haspopup="menu" aria-expanded={open} aria-label="Tema tampilan" title="Tema tampilan" onclick={() => (open = !open)}>
    <Icon name={theme.pref === 'system' ? (theme.dark ? 'moon' : 'sun') : theme.pref === 'dark' ? 'moon' : 'sun'} />
  </button>
  {#if open}
    <div class="sheet-up absolute right-0 top-full z-50 mt-2 flex w-52 flex-col gap-1 rounded-2xl border-[1.5px] border-line bg-surface p-1.5 text-left shadow-xl shadow-black/15" role="menu" aria-label="Tema tampilan">
      {#each OPTS as [k, icon, label]}
        <button role="menuitemradio" aria-checked={theme.pref === k} onclick={() => { setTheme(k); open = false }}
          class="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition {theme.pref === k ? 'bg-brand-soft text-brand-text' : 'text-fg-2 hover:bg-well'}">
          <Icon name={icon} class="size-[1.1rem]" />{label}
          {#if theme.pref === k}<Icon name="check" class="ml-auto size-4" />{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
