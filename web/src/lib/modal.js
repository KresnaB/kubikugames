// Perilaku bersama semua popup: <div role="dialog" use:modal={tutup}>
// fokus masuk ke popup dan tidak bocor ke halaman di belakangnya, Esc / tombol Back menutup popup teratas saja,
// lalu fokus kembali ke tombol yang membukanya.
const stack = []

/** tutup popup teratas; false kalau tidak ada yang terbuka */
export function closeTop() {
  const top = stack.at(-1)
  top?.close()
  return !!top
}

if (typeof document !== 'undefined') addEventListener('keydown', (e) => {
  const top = stack.at(-1)
  if (!top) return
  if (e.key === 'Escape' && !top.watcher) { e.preventDefault(); top.close() }
  if (e.key !== 'Tab') return
  const f = [...top.node.querySelectorAll('a[href],button,input,select,textarea,summary')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length)
  const at = f.indexOf(document.activeElement), last = f.length - 1
  if (last < 0) return e.preventDefault()
  if (at < 0 || (e.shiftKey ? at === 0 : at === last)) { e.preventDefault(); f[e.shiftKey ? last : 0].focus() }
})

export function modal(node, close) {
  const back = document.activeElement
  const me = { node, close }
  // Chrome Android: tombol/gestur Back menutup popup, bukan keluar dari halaman (browser lain: lihat popstate di App.svelte)
  if (window.CloseWatcher) try { me.watcher = new CloseWatcher(); me.watcher.onclose = () => { me.watcher = null; me.close() } } catch {}
  stack.push(me)
  node.tabIndex = -1
  node.focus({ preventScroll: true })
  return {
    update: (c) => (me.close = c),
    destroy() {
      stack.splice(stack.indexOf(me), 1)
      me.watcher?.destroy()
      if (back?.isConnected) back.focus({ preventScroll: true })
    },
  }
}
