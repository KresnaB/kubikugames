<script module>
  // nama tim sengaja bukan warna, supaya tidak tertukar dengan warna bidak/pion
  export const TEAMS = [
    { name: 'Bintang', icon: '⭐', cls: 'bg-amber-400/25 text-amber-200' },
    { name: 'Bulan', icon: '🌙', cls: 'bg-sky-400/25 text-sky-200' },
    { name: 'Api', icon: '🔥', cls: 'bg-rose-500/25 text-rose-200' },
    { name: 'Daun', icon: '🍀', cls: 'bg-emerald-400/25 text-emerald-200' },
    { name: 'Petir', icon: '⚡', cls: 'bg-violet-500/30 text-violet-200' },
    { name: 'Ombak', icon: '🌊', cls: 'bg-cyan-400/25 text-cyan-200' },
  ]
  export const teamName = (t) => `Tim ${TEAMS[t].icon} ${TEAMS[t].name}`
  /** "Tim ⭐ Bintang menang!" + anggotanya, untuk game dengan v.teams > 0 */
  export const teamWin = (players, winnerId) => {
    const t = players.find((p) => p.id === winnerId)?.team
    return t == null ? '' : `${teamName(t)} menang!`
  }
  export const teamMembers = (players, winnerId) => {
    const t = players.find((p) => p.id === winnerId)?.team
    return players.filter((p) => p.team === t).map((p) => p.name).join(' & ')
  }
</script>

<script>
  let { t, full = false } = $props()
</script>

<span class="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none {TEAMS[t]?.cls}" title={teamName(t)}>{TEAMS[t]?.icon}{full ? ' ' + TEAMS[t]?.name : ''}</span>
