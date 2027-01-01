// Layar penuh untuk semua game. Yang dijadikan layar penuh adalah seluruh halaman, lalu jendela game menutupinya (kelas `jendela penuh`):
// pesan, dialog, dan laci obrolan hidup di luar jendela game, jadi tetap terlihat saat layar penuh.
export const layar = $state({ penuh: false, obrolan: false, baru: 0 }) // obrolan: minta laci dibuka (Party.svelte), baru: pesan belum dibaca

const api = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null
let asli = false // layar penuh dari browser (bukan hanya jendela yang dilebarkan)

/** mendatar: HP diputar ke posisi mendatar kalau browsernya bisa */
export async function layarPenuh(on = !layar.penuh, { mendatar = false } = {}) {
  if (!on) {
    layar.penuh = false
    try { if (api()) await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document) } catch {}
    return
  }
  layar.penuh = true // iPhone tidak punya API ini untuk halaman: jendelanya tetap dilebarkan
  const el = document.documentElement
  try {
    await (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el)
    if (mendatar) await screen.orientation?.lock?.('landscape')
  } catch {}
}

function berubah() {
  if (api()) asli = true
  else if (asli) { asli = false; layar.penuh = false; try { screen.orientation?.unlock?.() } catch {} }
}
if (typeof document !== 'undefined') {
  for (const k of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(k, berubah)
  // tanpa API: Esc tetap keluar, kecuali sedang menutup popup
  addEventListener('keydown', (e) => e.key === 'Escape' && layar.penuh && !api() && !document.querySelector('[aria-modal=true],dialog[open]') && layarPenuh(false))
}
