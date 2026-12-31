import { GAMES } from './catalog.js'

const ORDER = Object.keys(GAMES)

/** Daftar game dengan cari / filter / urutkan + 3 terpopuler (jumlah game selesai). Dipakai beranda dan lobi. */
export class GameList {
  plays = $state({})
  q = $state('')
  cat = $state('') // '' = semua kategori
  people = $state(0) // 0 = semua jumlah
  botOnly = $state(false)
  sort = $state('pop')
  popular = $derived(ORDER.filter((id) => this.plays[id] > 0).sort((a, b) => this.plays[b] - this.plays[a]).slice(0, 3))
  shown = $derived.by(() => {
    const SORTS = {
      pop: (a, b) => (this.plays[b[0]] ?? 0) - (this.plays[a[0]] ?? 0),
      new: (a, b) => ORDER.indexOf(b[0]) - ORDER.indexOf(a[0]),
      az: (a, b) => a[1].name.localeCompare(b[1].name, 'id'),
      few: (a, b) => a[1].min - b[1].min || a[1].max - b[1].max,
      many: (a, b) => b[1].max - a[1].max,
    }
    const q = this.q.trim().toLowerCase()
    return Object.entries(GAMES)
      .filter(([, x]) => (x.name + ' ' + x.desc).toLowerCase().includes(q))
      .filter(([, x]) => !this.cat || x.cat === this.cat)
      .filter(([, x]) => !this.people || (x.min <= this.people && this.people <= x.max))
      .filter(([, x]) => !this.botOnly || x.bots)
      .sort(SORTS[this.sort])
  })

  constructor() {
    fetch('/api/plays').then((r) => r.json()).then((v) => (this.plays = v)).catch(() => {})
  }

  reset() { this.q = ''; this.cat = ''; this.people = 0; this.botOnly = false }
  get filtered() { return !!(this.q || this.cat || this.people || this.botOnly) }
}
