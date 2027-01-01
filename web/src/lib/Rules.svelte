<script>
  // tombol "Aturan" yang membuka pop-up (dialog bawaan browser: Esc & klik di luar menutup)
  // di dalam jendela game 2D (Panggung) tombolnya pindah ke baris atas jendela
  // compact = tombol kecil (mis. di baris atas game), selain itu kartu selebar kolom
  import { getContext } from 'svelte'
  import Icon from './Icon.svelte'
  import { pindah } from './slot.js'
  let { title = 'Aturan', compact = false, children } = $props()
  let dlg = $state()
  const jendela = getContext('panggung')
</script>

{#if jendela}
  <button type="button" use:pindah={'alat'} class="tombol-jendela" onclick={() => dlg.showModal()} aria-label={title} title={title}><Icon name="book" class="size-4" /><span class="max-sm:hidden">Aturan</span></button>
{:else if compact}
  <button class="btn-ghost shrink-0 !px-3 !py-1.5 text-sm" onclick={() => dlg.showModal()}><Icon name="book" class="size-4" />{title}</button>
{:else}
  <button class="card flex w-full items-center gap-2 !p-3.5 text-left text-sm font-bold transition hover:bg-tint/10" onclick={() => dlg.showModal()}>
    <Icon name="book" class="size-[1.1rem] text-brand-text" />{title}<span class="ml-auto flex items-center text-xs font-semibold text-muted">Lihat<Icon name="right" class="size-3.5" /></span>
  </button>
{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dlg} aria-label={title} onclick={(e) => e.target === dlg && dlg.close()}
  class="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-[1.25rem] border-[1.5px] border-line bg-surface p-0 font-sans text-sm text-fg-2 shadow-2xl backdrop:bg-[rgb(15_11_30/.62)]">
  <div class="flex max-h-[85dvh] flex-col gap-3 p-5">
    <div class="flex items-center gap-2">
      <h2 class="flex items-center gap-2 text-lg font-bold text-fg"><Icon name="book" class="size-5 text-brand-text" />{title}</h2>
      <button class="btn-ghost ml-auto !size-9 !rounded-xl !p-0" onclick={() => dlg.close()} aria-label="Tutup"><Icon name="x" class="size-4" /></button>
    </div>
    <div class="overflow-y-auto">{@render children()}</div>
  </div>
</dialog>
