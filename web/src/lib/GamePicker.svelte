<script>
  // popup daftar game: host memilih game, anggota me-request game ke host
  import { GAMES } from './catalog.js'
  import { net, nameOf } from './net.svelte.js'
  import { votesOf, request, accept } from './Requests.svelte'
  import GameFilter from './GameFilter.svelte'
  import Icon from './Icon.svelte'
  import { modal } from './modal.js'
  import { GameList } from './gamelist.svelte.js'

  let st = $derived(net.st)
  let isHost = $derived(st.me === st.host)
  // cari / filter / urutkan seperti beranda; game yang sedang dipilih selalu tetap terlihat
  const gl = new GameList()
  let votes = $derived(votesOf(st))
  let shown = $derived(gl.shown.some(([id]) => id === st.game) || !gl.shown.length ? gl.shown : [[st.game, GAMES[st.game]], ...gl.shown])
  // game yang di-request naik ke atas (terbanyak dulu); sisanya tetap urutan filter
  let games = $derived([...shown].sort((a, b) => (votes[b[0]]?.length ?? 0) - (votes[a[0]]?.length ?? 0)))
  let mine = $derived(st.requests?.[st.me])
  const close = () => (net.picker = false)
  function choose(id) {
    if (isHost) accept(st, id)
    else request(st, id)
    close()
  }
  // game dimulai selagi popup terbuka -> tutup
  $effect(() => { if (st.view && st.view.phase !== 'over') close() })
</script>

<div class="modal" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
  <div class="modal-panel flex max-w-4xl flex-col gap-4" use:modal={close} role="dialog" aria-modal="true" aria-label={isHost ? 'Pilih game' : 'Request game'}>
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="text-2xl font-bold">{isHost ? 'Pilih game' : 'Request game'}</h2>
        {#if !isHost}<p class="text-sm text-fg-2">Ketuk game yang ingin kamu mainkan. {nameOf(st.host)} (host) akan diberi tahu.</p>{/if}
      </div>
      <button class="btn-ghost !size-10 shrink-0 !rounded-xl !p-0" onclick={close} aria-label="Tutup"><Icon name="x" /></button>
    </div>
    <GameFilter f={gl} />
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
      {#each games as [id, x] (id)}
        {@const top = gl.popular.includes(id)}
        {@const on = id === st.game}
        {@const n = votes[id]?.length ?? 0}
        {@const req = !isHost && mine === id}
        <button onclick={() => choose(id)} disabled={on && !isHost} aria-pressed={isHost ? on : req}
          aria-label="{x.name}{on ? ', sedang dipilih' : ''}{top ? ', populer' : ''}{n ? `, ${n} request` : ''}"
          class="relative flex flex-col items-center gap-1 rounded-2xl border-[1.5px] p-2.5 text-center transition
            {on || req ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand hover:bg-well'}">
          {#if on}<span class="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-brand text-white"><Icon name="check" class="size-3.5" stroke={3} /></span>
          {:else if n}<span class="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-brand px-2 py-1 font-display text-[11px] font-semibold leading-none text-white"><Icon name="users" class="size-3" stroke={2.6} />{n}</span>{/if}
          {#if top && !on}<span class="absolute left-2 top-2 flex items-center gap-0.5 rounded-full bg-gold px-1.5 py-0.5 font-display text-[10px] font-semibold leading-none text-ink"><Icon name="flame" class="size-3" stroke={2.6} /><span class="max-sm:sr-only">Populer</span></span>{/if}
          <img src={x.icon} alt="" class="size-16 sm:size-20" loading="lazy" />
          <span class="font-display font-semibold leading-tight">{x.name}</span>
          <span class="flex items-center gap-2 text-xs font-semibold text-muted"><span>{x.min === x.max ? x.min : `${x.min}–${x.max}`} pemain</span>{#if x.bots}<span class="flex items-center gap-0.5"><Icon name="bot" class="size-3.5" />bot</span>{/if}</span>
          {#if on && !isHost}<span class="text-xs font-semibold text-brand-text">Sedang dipilih</span>
          {:else if req}<span class="text-xs font-semibold text-brand-text">Request-mu · ketuk untuk batal</span>{/if}
        </button>
      {/each}
    </div>
  </div>
</div>
