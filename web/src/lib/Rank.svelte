<script>
  import { nameOf, avatarOf } from './net.svelte.js'
  // players: [{id, score}]
  let { players, unit = 'poin' } = $props()
  let sorted = $derived([...players].sort((a, b) => b.score - a.score))
  const medal = ['🥇', '🥈', '🥉']
</script>

<ol class="flex flex-col gap-2">
  {#each sorted as p, i}
    <li class="rise flex items-center gap-3 rounded-2xl border-[1.5px] border-line bg-surface px-4 py-3" style="animation-delay:{i * 80}ms">
      <span class="w-8 text-2xl">{medal[i] ?? i + 1}</span>
      <span class="text-2xl">{avatarOf(p.id)}</span>
      <span class="flex-1 truncate font-semibold">{nameOf(p.id)}</span>
      <span class="font-display font-semibold text-amber-300">{p.score} {unit}</span>
    </li>
  {/each}
</ol>
