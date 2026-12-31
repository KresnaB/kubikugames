<script module>
  import { GAMES } from './catalog.js'
  import { net, send, toast, nameOf } from './net.svelte.js'
  // request game dari anggota ke host: st.requests = { idPemain: idGame }, satu request per orang
  export function votesOf(st) {
    const v = {}
    for (const [pid, g] of Object.entries(st?.requests ?? {})) if (GAMES[g]) (v[g] ??= []).push(+pid)
    return v
  }
  // anggota: ketuk game = request (menggantikan request sebelumnya), ketuk request sendiri = batal
  export function request(st, id) {
    const mine = st.requests?.[st.me] === id
    send({ t: 'request', game: mine ? null : id })
    toast(mine ? 'Request dibatalkan' : `Request ${GAMES[id].name} dikirim ke ${nameOf(st.host)}`)
  }
  // host: pilih game. Dari layar "game selesai" kembali ke lobi dulu (pick hanya berlaku di lobi)
  export function accept(st, id) {
    if (st.view) send({ t: 'lobby' })
    send({ t: 'pick', game: id })
  }
</script>

<script>
  import Icon from './Icon.svelte'
  // bare = tanpa bingkai kartu (dipakai di dalam kartu "game selesai")
  let { bare = false } = $props()
  let st = $derived(net.st)
  let isHost = $derived(st.me === st.host)
  let list = $derived(Object.entries(votesOf(st)).sort((a, b) => b[1].length - a[1].length))
</script>

{#if list.length}
  <section class="flex w-full flex-col gap-2.5 text-left {bare ? '' : 'card !p-4'}" aria-label="Request game">
    <h3 class="flex items-center gap-2 font-semibold"><Icon name="gamepad" class="size-[1.1rem] text-muted" />{isHost ? 'Request dari pemain' : 'Request game'}</h3>
    <ul class="flex flex-col gap-2">
      {#each list as [id, who] (id)}
        {@const x = GAMES[id]}
        {@const mine = who.includes(st.me)}
        <li class="flex items-center gap-3 rounded-xl border-[1.5px] bg-well px-3 py-2 {mine ? 'border-brand' : 'border-transparent'}">
          <img src={x.icon} alt="" class="size-11 shrink-0" />
          <div class="min-w-0 flex-1">
            <b class="flex items-center gap-2 font-display font-semibold"><span class="truncate">{x.name}</span>
              {#if who.length > 1}<span class="shrink-0 rounded-full bg-brand px-2 py-0.5 text-xs leading-none text-white">{who.length} orang</span>{/if}</b>
            <span class="block truncate text-sm text-fg-2">{who.map(nameOf).join(', ')} · {x.min === x.max ? x.min : `${x.min}–${x.max}`} pemain</span>
          </div>
          {#if isHost}
            <button class="btn-primary shrink-0 !px-4 !py-2 text-sm" onclick={() => accept(st, id)} aria-label="Pilih {x.name}">Pilih</button>
          {:else}
            <button class="btn-ghost shrink-0 !px-3 !py-2 text-sm" aria-pressed={mine} onclick={() => request(st, id)} aria-label="{mine ? 'Batalkan request' : 'Ikut request'} {x.name}">{mine ? 'Batal' : 'Ikut'}</button>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
