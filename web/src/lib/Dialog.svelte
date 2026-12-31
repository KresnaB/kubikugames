<script>
  import { dialog, answer } from './dialog.svelte.js'
  import { modal } from './modal.js'
  let okBtn = $state()
  $effect(() => { if (dialog.open) okBtn?.focus() })
</script>

{#if dialog.open}
  {@const d = dialog.open}
  <div class="modal !z-[60] !items-center p-4" role="presentation" onclick={(e) => e.target === e.currentTarget && answer(false)}>
    <div class="modal-panel flex max-w-sm flex-col gap-4 !rounded-[1.25rem] !p-6 text-center" use:modal={() => answer(false)} role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-text">
      <h2 id="dlg-title" class="text-xl font-bold">{d.title ?? 'Yakin?'}</h2>
      {#if d.text}<p id="dlg-text" class="text-fg-2">{d.text}</p>{/if}
      <div class="flex gap-2">
        <button class="btn-ghost flex-1" onclick={() => answer(false)}>{d.cancel}</button>
        <button bind:this={okBtn} class="flex-1 {d.danger ? 'btn bg-rose-600 text-white hover:bg-rose-500' : 'btn-primary'}" onclick={() => answer(true)}>{d.ok}</button>
      </div>
    </div>
  </div>
{/if}
