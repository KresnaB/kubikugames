<script>
  import Home from './Home.svelte'
  import Party from './Party.svelte'
  import { net } from './lib/net.svelte.js'
  import Dialog from './lib/Dialog.svelte'
  import { ask } from './lib/dialog.svelte.js'
  import { closeTop } from './lib/modal.js'
  import { setMusicActive } from './lib/sound.svelte.js'
  import './lib/theme.svelte.js' // pasang tema + dengarkan perubahan tema perangkat
  setMusicActive(true) // musik latar di beranda & party (baru bunyi setelah klik pertama)

  let path = $state(location.pathname)
  // riwayat selama di party: [ '/', '/p/KODE' {jaga} ]. Back jatuh ke '/', dicegat di popstate untuk bertanya dulu.
  // Keluar = benar-benar mundur ke '/', bukan menambah entri: kalau ditambah, Back berikutnya masuk ke party lagi.
  let out = false
  export function go(p) {
    if (p === '/' && history.state?.jaga) { out = true; history.back(); return }
    history.pushState(p === '/' ? null : { jaga: 1 }, '', p)
    path = p
  }
  // keluar dari party (logo atau tombol Back HP): minta konfirmasi dulu supaya tidak terpencet
  async function leave() {
    if (!net.st || (await ask({ title: 'Keluar dari party?', text: 'Kamu bisa masuk lagi lewat kode atau link yang sama.', ok: 'Keluar', danger: true }))) go('/')
  }
  window.addEventListener('popstate', () => {
    const inParty = code && net.st && !net.kicked && !net.replaced && !net.error
    if (!inParty || out) { out = false; path = location.pathname; return }
    history.pushState({ jaga: 1 }, '', `/p/${code}`) // tetap di party; Back menutup popup dulu, baru bertanya
    if (!closeTop()) leave()
  })

  let code = $derived(path.match(/^\/p\/([A-Za-z0-9]{6})\/?$/)?.[1]?.toUpperCase())
</script>

{#if code}
  {#key code}<Party {code} {go} {leave} />{/key}
{:else}
  <Home {go} />
{/if}

<Dialog />

<!-- HP: toast di atas, karena tombol dan kolom jawaban game ada di bagian bawah layar -->
{#if net.toast}
  <div class="pop pointer-events-none fixed inset-x-0 z-[70] mx-auto w-fit max-w-[90vw] max-lg:top-[max(.75rem,env(safe-area-inset-top))] lg:bottom-6 rounded-2xl px-5 py-3 font-semibold text-white shadow-xl shadow-black/25
    {net.toast.kind === 'error' ? 'bg-rose-600' : 'bg-ink ring-1 ring-white/15'}" role="status">{net.toast.text}</div>
{/if}
