// Tema: 'system' (ikut perangkat, bawaan) | 'light' | 'dark'. Atribut data-theme di <html> dipasang lebih dulu oleh index.html.
const KEY = 'kubiku:theme'
const mq = matchMedia('(prefers-color-scheme: dark)')
const read = () => { try { const p = localStorage.getItem(KEY); return p === 'light' || p === 'dark' ? p : 'system' } catch { return 'system' } }

export const theme = $state({ pref: read(), dark: false })

function apply() {
  theme.dark = theme.pref === 'dark' || (theme.pref === 'system' && mq.matches)
  document.documentElement.dataset.theme = theme.dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.dark ? '#15141b' : '#f7f3ea')
}
mq.addEventListener('change', apply)
apply()

export function setTheme(pref) {
  theme.pref = pref
  try { pref === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, pref) } catch { /* mode privat: tema tetap berlaku sampai tab ditutup */ }
  apply()
}
