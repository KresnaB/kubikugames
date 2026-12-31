<script>
  // tombol suara (header party & beranda): popup slider volume musik latar dan efek suara
  import Icon from './Icon.svelte'
  import { sound, sfx, setVolume, toggleMusic, toggleSfx } from './sound.svelte.js'

  let open = $state(false)
  let box = $state()
  let off = $derived(!sound.music && !sound.sfx)
  const pct = (v) => Math.round(v * 100)
</script>

<svelte:window
  onpointerdown={(e) => open && box && !box.contains(e.target) && (open = false)}
  onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="relative" bind:this={box}>
  <button class="btn-ghost !size-10 !rounded-xl !p-0 {off ? '!text-faint' : ''}" aria-haspopup="dialog" aria-expanded={open}
    aria-label="Atur suara" title="Atur suara" onclick={() => (open = !open)}><Icon name={off ? 'mute' : 'volume'} /></button>

  {#if open}
    <div class="sheet-up absolute right-0 top-full z-50 mt-2 flex w-64 flex-col gap-4 rounded-2xl border-[1.5px] border-line bg-surface p-4 text-left shadow-xl shadow-black/15"
      role="dialog" aria-label="Pengaturan suara">
      {#each [['music', 'music', 'Musik latar', sound.music, sound.mvol, toggleMusic], ['sfx', 'volume', 'Efek suara', sound.sfx, sound.svol, toggleSfx]] as [k, icon, label, on, vol, toggle]}
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between text-sm">
            <span class="flex items-center gap-2 font-semibold"><Icon name={icon} class="size-4 text-muted" />{label}</span>
            <button class="min-h-8 rounded-full px-3.5 text-xs font-bold {on ? 'bg-brand-soft text-brand-text' : 'bg-well text-muted'}"
              aria-pressed={on} aria-label="{label}: {on ? 'nyala' : 'mati'}" onclick={() => { toggle(); sfx('click') }}>{on ? 'Nyala' : 'Mati'}</button>
          </div>
          <div class="flex items-center gap-2">
            <input type="range" min="0" max="100" step="5" value={on ? pct(vol) : 0} class="flex-1 accent-brand" aria-label="Volume {label.toLowerCase()}"
              oninput={(e) => setVolume(k, +e.currentTarget.value / 100)} onchange={() => k === 'sfx' && sfx('click')} />
            <span class="w-9 text-right text-xs tabular-nums text-muted">{on ? pct(vol) : 0}%</span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
