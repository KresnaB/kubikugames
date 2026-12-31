<script>
  import qrcode from 'qrcode-generator'
  import { copyText } from './net.svelte.js'
  import logo from '../assets/logo.svg'
  import Icon from './Icon.svelte'
  import { modal } from './modal.js'

  // tanpa `code` = bagikan Kubiku Games (dari beranda), bukan party
  let { code = null, pin = null, onclose } = $props()
  const link = code ? `${location.origin}/p/${code}` : `${location.origin}/`
  // tanpa emoji: wa.me di sebagian versi WhatsApp merusak emoji jadi simbol tidak dikenal
  let msg = $derived(code
    ? `Ayo main bareng di Kubiku Games!\nGabung party ${code}: ${link}${pin ? `\nPIN: ${pin}` : ''}`
    : `Ayo main game party bareng di Kubiku Games! Gratis, tanpa daftar, langsung main dari HP atau laptop: ${link}`)
  const tgText = code ? `Ayo main bareng! Kode party ${code}` : 'Ayo main game party bareng di Kubiku Games! Gratis, tanpa daftar.'

  const qr = qrcode(0, code ? 'M' : 'H') // H: QR situs tetap terbaca walau tengahnya tertutup logo
  qr.addData(link)
  qr.make()
  const svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })

  let copied = $state('')
  let field = $state()
  async function copy(what, text) {
    if (await copyText(text)) { copied = what; setTimeout(() => copied === what && (copied = ''), 1800) }
    else if (what === 'link') field.select() // cadangan: link terseleksi, tinggal salin manual
  }
  const canShare = !!navigator.share
  const native = () => navigator.share({ title: 'Kubiku Games', text: msg, url: link }).catch(() => {})
  let btn = $state()
  $effect(() => btn?.focus())
</script>

<div class="modal" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="modal-panel relative flex max-w-md flex-col items-center gap-4 !p-6 text-center" use:modal={onclose} role="dialog" aria-modal="true" aria-labelledby="share-title">
    <button class="btn-ghost absolute right-3 top-3 !size-10 !rounded-xl !p-0" onclick={onclose} aria-label="Tutup"><Icon name="x" /></button>

    <div class="px-8">
      <h2 id="share-title" class="flex items-center justify-center gap-2 text-2xl font-bold">{#if code}Undang teman{:else}Bagikan Kubiku Games{/if}</h2>
      <p class="text-sm text-muted">{code ? 'Scan QR, buka link, atau masukkan kode di beranda.' : 'Ajak teman main: scan QR atau kirim link-nya.'}</p>
    </div>

    <div class="relative w-44 rounded-2xl border-[1.5px] border-line bg-white p-2 sm:w-52" aria-label="QR code {code ? 'link undangan' : 'Kubiku Games'}" role="img">{@html svg}
      {#if !code}<img src={logo} alt="" class="absolute left-1/2 top-1/2 w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-0.5" />{/if}
    </div>

    {#if code}
    <button class="group flex flex-col items-center rounded-2xl px-4 py-1 transition hover:bg-well" onclick={() => copy('code', code)} title="Salin kode">
      <span class="eyebrow">Kode party</span>
      <span class="font-display text-5xl font-semibold tracking-[.2em] text-brand-text">{code}</span>
      <span class="flex items-center gap-1 text-xs font-semibold text-muted"><Icon name={copied === 'code' ? 'check' : 'copy'} class="size-3.5" />{copied === 'code' ? 'Kode disalin' : 'Ketuk untuk menyalin kode'}</span>
    </button>

    {#if pin}
      <button class="group -mt-1 flex flex-col items-center rounded-2xl px-4 py-1 transition hover:bg-well" onclick={() => copy('pin', pin)} title="Salin PIN">
        <span class="eyebrow flex items-center gap-1"><Icon name="lock" class="size-3.5" />PIN party</span>
        <span class="font-display text-3xl font-semibold tracking-[.3em] text-amber-200">{pin}</span>
        <span class="text-xs text-muted">{copied === 'pin' ? 'PIN disalin' : 'Teman yang belum di party wajib memasukkan PIN ini'}</span>
      </button>
    {/if}
    {/if}

    <div class="flex w-full items-center gap-2 rounded-2xl border-[1.5px] border-line bg-well p-1.5 pl-4">
      <input bind:this={field} readonly value={link} onfocus={(e) => e.currentTarget.select()} aria-label={code ? 'Link undangan' : 'Link Kubiku Games'}
        class="min-w-0 flex-1 bg-transparent py-2 text-base text-fg-2 outline-none" />
      <button bind:this={btn} class="btn-primary !rounded-xl !px-4 !py-2 text-sm" onclick={() => copy('link', link)}><Icon name={copied === 'link' ? 'check' : 'copy'} class="size-4" />{copied === 'link' ? 'Disalin' : 'Salin'}</button>
    </div>

    <div class="grid w-full gap-2 {canShare ? 'grid-cols-3' : 'grid-cols-2'}">
      <a class="btn !px-2 whitespace-nowrap bg-[#0f7a6e] text-sm text-white hover:brightness-110 sm:text-base" href="https://wa.me/?text={encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn !px-2 whitespace-nowrap bg-[#1a75a3] text-sm text-white hover:brightness-110 sm:text-base" href="https://t.me/share/url?url={encodeURIComponent(link)}&text={encodeURIComponent(tgText)}" target="_blank" rel="noopener">Telegram</a>
      {#if canShare}<button class="btn-ghost !px-2 whitespace-nowrap text-sm sm:text-base" onclick={native}><Icon name="share" class="size-4" />Lainnya</button>{/if}
    </div>
  </div>
</div>
