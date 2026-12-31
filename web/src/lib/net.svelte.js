// Koneksi WebSocket + state party. Server mengirim state penuh tiap ada perubahan.
import { human } from './human.js'
import { sfx } from './sound.svelte.js'
import { GAMES } from './catalog.js'

export const net = $state({ st: null, chat: [], online: false, error: '', kicked: false, replaced: false, toast: null, share: false, picker: false, pin: '' })

const handlers = new Set()
let ws, code, retry = 0, stopped = false, toastTimer, lastMsg = 0, hbTimer

// Heartbeat: koneksi bisa mati diam-diam (HP tidur, ganti Wi-Fi/data, tab di latar) tanpa onclose, sehingga lobi
// berhenti menerima update sampai di-refresh. Tiap 15 dtk (dan saat tab dibuka lagi) kirim ping; kalau 5 dtk tidak
// ada pesan apa pun dari server, sambung ulang. Server membalas "pong" dan mengirim state penuh saat tersambung.
function ping() {
  if (stopped || !code) return
  if (!ws || ws.readyState > 1) return reconnect()
  if (ws.readyState !== 1) return
  const at = Date.now()
  ws.send('{"t":"ping"}')
  setTimeout(() => { if (!stopped && ws?.readyState === 1 && lastMsg < at) reconnect() }, 5000)
}
function reconnect() {
  const old = ws
  retry = 0
  open() // handler socket lama diabaikan (sock !== ws)
  try { old?.close() } catch {}
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && ping())
  addEventListener('online', ping)
  addEventListener('pageshow', ping)
}

export const onEv = (fn) => (handlers.add(fn), () => handlers.delete(fn))

function rnd() {
  // crypto.randomUUID butuh https; getRandomValues jalan juga di http LAN
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function me() {
  let m = {}
  try { m = JSON.parse(localStorage.getItem('kubiku:me')) || {} } catch {}
  if (!m.token) { m.token = rnd(); saveMe(m) }
  return m
}
export function saveMe(m) {
  try { localStorage.setItem('kubiku:me', JSON.stringify(m)) } catch {}
}

// PIN party terkunci disimpan per kode supaya sambung ulang / buka lagi tidak ditanya terus
export function pinOf(c) { try { return localStorage.getItem(`kubiku:pin:${c}`) || '' } catch { return '' } }
export function savePin(c, p) { try { localStorage.setItem(`kubiku:pin:${c}`, p) } catch {} }

/// buat party lewat API dengan pengaturan dari popup; PIN host ikut disimpan
export async function createParty(cfg) {
  const r = await fetch('/api/party', { method: 'POST', headers: { 'content-type': 'application/json', ...(await human()) }, body: JSON.stringify(cfg) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.code) throw new Error(j.error || 'Gagal membuat party, coba lagi')
  if (cfg.pin) savePin(j.code, cfg.pin)
  return j.code
}

export function toast(text, kind = 'info') {
  net.toast = { text, kind }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (net.toast = null), 3000)
}

export function connect(c) {
  code = c
  stopped = false
  net.kicked = false
  net.replaced = false
  net.error = ''
  net.pin = ''
  open()
  clearInterval(hbTimer)
  hbTimer = setInterval(ping, 15000)
}

function open() {
  const m = me()
  const q = new URLSearchParams({ token: m.token, name: m.name, avatar: m.avatar || '🙂', pin: pinOf(code) })
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}?${q}`)
  const sock = ws
  sock.onopen = () => { net.online = true; retry = 0 }
  sock.onmessage = (e) => {
    if (sock !== ws) return
    lastMsg = Date.now()
    const m = JSON.parse(e.data)
    if (m.t === 'pong') return
    if (m.t === 'replaced') { net.replaced = true; stopped = true; return }
    if (m.t === 'state') net.st = m
    else if (m.t === 'chat') {
      net.chat = [...net.chat.slice(-99), m]
      if (m.by === 0 && m.text?.endsWith('bergabung')) sfx('join')
      else if (m.by && m.by !== net.st?.me) sfx('chat')
      // request game dari anggota: host diberi tahu
      if (m.req && GAMES[m.req] && net.st && net.st.me === net.st.host) { toast(`${m.name} request main ${GAMES[m.req].name}`); sfx('turn') }
    }
    else if (m.t === 'chat_log') net.chat = m.items
    else if (m.t === 'error') { if (m.fatal) { if (m.pin) net.pin = m.msg; else net.error = m.msg; stopped = true } else toast(m.msg, 'error') }
    else if (m.t === 'kicked') { net.kicked = true; stopped = true }
    // game mulai: toast dan popup undangan jangan menutupi game
    else if (m.t === 'ev') { if (m.k === 'start') { net.toast = null; net.share = false; sfx('start') } handlers.forEach((h) => h(m)) }
  }
  sock.onclose = () => {
    if (sock !== ws) return
    net.online = false
    if (stopped) return
    // sambung ulang dengan backoff; kursi ditahan server 60 dtk
    setTimeout(() => !stopped && sock === ws && open(), Math.min(5000, 400 * 2 ** retry++))
  }
}

export function disconnect() {
  stopped = true
  clearInterval(hbTimer)
  ws?.close()
  net.st = null
  net.chat = []
  net.picker = false
}

/** Salin teks; navigator.clipboard hanya ada di https/localhost, jadi ada cadangan untuk http LAN. */
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true } catch {}
  const ta = Object.assign(document.createElement('textarea'), { value: t, readOnly: true })
  ta.style.cssText = 'position:fixed;opacity:0'
  document.body.append(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) toast('Gagal menyalin, salin manual ya', 'error')
  return ok
}

export const send = (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o))
export const act = (o) => send({ ...o, t: 'act' }) // t terakhir: field aksi tidak boleh menimpa jenis pesan

export function nameOf(id) {
  const p = net.st?.players.find((p) => p.id === id) || net.st?.view?.players?.find((p) => p.id === id)
  return p?.name ?? '???'
}
export function avatarOf(id) {
  return net.st?.players.find((p) => p.id === id)?.avatar ?? '👻'
}
