// Cloudflare Turnstile: token sekali pakai (berlaku 5 menit) sebelum membuat party.
// Site key diisi server hanya untuk akses lewat domain publik; kosong (LAN/dev) = tanpa verifikasi.
const key = document.querySelector('meta[name=turnstile]')?.content
let api

/** header untuk fetch buat party: {} kalau verifikasi tidak aktif */
export async function human() {
  if (!key) return {}
  // jendela verifikasi langsung tampil supaya jeda 1-2 detik tidak terlihat seperti macet;
  // kalau Cloudflare minta centang, teksnya berubah. Batal / ketuk di luar = batal.
  const box = document.createElement('div')
  box.className = 'modal'
  box.style.zIndex = '1000'
  box.innerHTML = `<div class="modal-panel flex max-w-sm flex-col items-center gap-3 text-center" role="dialog" aria-modal="true" aria-labelledby="hv-t">
    <h2 id="hv-t" class="text-xl font-bold">Cek keamanan</h2>
    <p class="text-sm text-muted" aria-live="polite">Sebentar, memastikan kamu bukan bot…</p>
    <div class="grid min-h-[65px] place-items-center"></div>
    <button type="button" class="btn-ghost w-full">Batal</button>
  </div>`
  const [msg, slot, cancel] = [box.querySelector('p'), box.querySelector('.min-h-\\[65px\\]'), box.querySelector('button')]
  document.body.append(box)
  let id, ts
  try {
    const token = await new Promise((ok, no) => {
      const fail = () => { no(new Error('Verifikasi anti-bot gagal, coba lagi')); return true }
      const stop = () => no(new Error('Verifikasi dibatalkan'))
      cancel.onclick = stop
      box.onclick = (e) => e.target === box && stop()
      const t = setTimeout(fail, 30000) // skrip/widget macet tanpa kabar: jangan biarkan tombol menunggu selamanya
      api ??= new Promise((done, bad) => {
        const s = document.createElement('script')
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        s.onload = () => done(window.turnstile)
        s.onerror = () => { api = null; s.remove(); bad(new Error('Verifikasi anti-bot gagal dimuat, cek koneksi lalu coba lagi')) }
        document.head.append(s)
      })
      api.then((t2) => {
        if (!box.isConnected) return // sudah dibatalkan
        ts = t2
        id = ts.render(slot, {
          sitekey: key, language: 'id', retry: 'never',
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          'error-callback': fail, 'timeout-callback': fail, 'expired-callback': fail,
          'before-interactive-callback': () => {
            clearTimeout(t) // menunggu orang mencentang: batasnya dari timeout-callback Turnstile
            msg.textContent = 'Centang kotak di bawah untuk lanjut'
          },
          callback: (v) => {
            clearTimeout(t)
            msg.textContent = 'Berhasil! Menyiapkan party…'
            cancel.disabled = true
            setTimeout(() => ok(v), 600) // sempat terlihat centang hijaunya
          },
        })
      }, (e) => { clearTimeout(t); no(e) })
    })
    return { 'x-turnstile': token }
  } finally {
    if (id !== undefined) ts.remove(id)
    box.remove()
  }
}
