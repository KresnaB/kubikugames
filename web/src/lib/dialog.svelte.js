// Dialog konfirmasi custom (pengganti confirm() bawaan browser). Dirender sekali oleh <Dialog /> di App.svelte.
export const dialog = $state({ open: null })

/** ask({ title, text, ok = 'Ya', cancel = 'Batal', danger = false }) -> Promise<boolean> */
export function ask(opts) {
  if (typeof opts === 'string') opts = { text: opts }
  return new Promise((resolve) => {
    dialog.open?.resolve(false) // dialog lama ditutup sebagai "batal"
    dialog.open = { ok: 'Ya', cancel: 'Batal', ...opts, resolve }
  })
}

export function answer(v) {
  const d = dialog.open
  dialog.open = null
  d?.resolve(v)
}
