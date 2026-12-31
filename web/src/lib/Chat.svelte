<script>
  import { net, send } from './net.svelte.js'
  import { GAMES } from './catalog.js'
  import Icon from './Icon.svelte'
  // bare = tanpa bingkai kartu & judul (dipakai di laci HP/tablet)
  let { bare = false } = $props()
  let text = $state('')
  let box
  $effect(() => { net.chat.length; box && (box.scrollTop = box.scrollHeight) })
  function submit(e) {
    e.preventDefault()
    if (text.trim()) send({ t: 'chat', text })
    text = ''
  }
</script>

<div class="flex min-h-0 flex-col gap-2 {bare ? 'flex-1' : 'card !p-4'}">
  {#if !bare}<h2 class="flex items-center gap-2 font-semibold"><Icon name="chat" class="size-[1.1rem] text-muted" />Obrolan</h2>{/if}
  <div bind:this={box} class="flex flex-col gap-1.5 overflow-y-auto pr-1 font-sans text-sm {bare ? 'min-h-40 flex-1' : 'h-48 lg:h-64'}" aria-live="polite">
    {#if !net.chat.length}<p class="m-auto text-center text-faint">Belum ada obrolan. Sapa dulu!</p>{/if}
    {#each net.chat as m}
      {#if m.req && GAMES[m.req]}<p class="text-fg-2"><img src={GAMES[m.req].icon} alt="" class="mr-1 inline size-5 align-[-0.3rem]" /><b class="font-semibold text-fg">{m.name}</b> request main <b class="font-semibold text-brand-text">{GAMES[m.req].name}</b></p>
      {:else if m.acc && GAMES[m.acc]}<p class="text-xs text-faint">Host menerima request: main {GAMES[m.acc].name}</p>
      {:else if m.by === 0}<p class="text-xs text-faint">{m.text}</p>
      {:else}<p class="break-words"><b class="font-semibold text-brand-text">{m.name}</b> <span class="text-fg-2">{m.text}</span></p>{/if}
    {/each}
  </div>
  <form class="flex gap-2" onsubmit={submit}>
    <input class="input !py-2 !text-base" maxlength="200" placeholder="Ketik pesan…" bind:value={text} aria-label="Pesan obrolan" />
    <button class="btn-primary !rounded-xl !px-3.5" aria-label="Kirim"><Icon name="send" class="size-[1.1rem]" /></button>
  </form>
</div>
