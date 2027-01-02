// Uji ujung-ke-ujung: beberapa klien WebSocket memainkan keempat game.
// Pakai: jalankan server (ADDR=127.0.0.1:8080), lalu `node test/e2e.mjs [http://127.0.0.1:8080]`
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const BASE = process.argv[2] || 'http://127.0.0.1:8080'
const WS = BASE.replace(/^http/, 'ws')
const seed = JSON.parse(readFileSync(new URL('../seed.json', import.meta.url)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const tok = () => crypto.randomUUID()

function client(code, name, token = tok(), pin = '') {
  const c = { name, token, st: null, evs: [], kicked: false, open: false, autoReady: true, readyAt: 0 }
  const waiters = new Set()
  const check = () => waiters.forEach((w) => w())
  c.connect = () => new Promise((res, rej) => {
    const q = new URLSearchParams({ token, name, avatar: '🤖', pin })
    c.ws = new WebSocket(`${WS}/ws/${code}?${q}`)
    c.ws.onopen = () => { c.open = true; res() }
    c.ws.onerror = () => rej(new Error('ws gagal: ' + name))
    c.ws.onclose = () => { c.open = false; check() }
    c.ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.t === 'state') {
        c.st = m
        // klien uji otomatis menekan Siap di ruang tunggu dan setelah game selesai (bukan host)
        const want = (m.view === null || m.view.phase === 'over') && m.host !== m.me
        if (c.autoReady && want && !m.ready.includes(m.me)) c.ws.send(JSON.stringify({ t: 'ready', on: true }))
      }
      else if (m.t === 'ev') c.evs.push(m)
      else if (m.t === 'kicked') c.kicked = true
      else if (m.t === 'error') { c.evs.push(m); if (process.env.DEBUG) console.log('   [error ' + name + ']', m.msg) }
      check()
    }
  })
  c.send = (o) => c.ws.send(JSON.stringify(o))
  c.act = (o) => c.send({ t: 'act', ...o })
  c.v = () => c.st?.view
  c.until = (pred, what, ms = 15000) => new Promise((res, rej) => {
    const t = setTimeout(() => { waiters.delete(w); rej(new Error(`timeout: ${name} menunggu ${what}`)) }, ms)
    const w = () => { let r; try { r = pred(c) } catch {} if (r) { clearTimeout(t); waiters.delete(w); res(r) } }
    waiters.add(w); w()
  })
  c.ev = (k, pred = () => true, ms) => c.until(() => c.evs.find((e) => e.k === k && pred(e)), `event ${k}`, ms)
  c.close = () => c.ws.close()
  return c
}
const byId = (cs, id) => cs.find((c) => c.st.me === id)
// host mulai setelah semua pemain online (selain host) menekan Siap
async function start(h) {
  await sleep(200) // tunggu siaran pick/settings (ganti game mereset status siap)
  await h.until((c) => c.st.players.filter((p) => p.on && !p.bot && p.id !== c.st.host).every((p) => c.st.ready.includes(p.id)), 'semua pemain siap')
  h.send({ t: 'start' })
}
const ok = (m) => console.log('  ✔', m)

// ---------- party ----------
const { code } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/)
assert.equal((await fetch(`${BASE}/api/party/${code.toLowerCase()}`).then((r) => r.json())).ok, true)
assert.equal((await fetch(`${BASE}/api/party/ZZZZZ2`).then((r) => r.json())).ok, false)
const codes = new Set(await Promise.all(Array.from({ length: 15 }, () => fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json()).then((r) => r.code))))
assert.equal(codes.size, 15)
ok(`party ${code} dibuat, 15 kode lain unik`)

const A = client(code, 'Ani'), B = client(code, 'Budi')
await A.connect(); await B.connect()
await A.until((c) => c.st?.players.length === 2, '2 pemain')
assert.equal(A.st.host, A.st.me)
ok('2 pemain gabung, pembuat pertama jadi host')

// pemain non-host tidak boleh mulai
B.send({ t: 'start' }); await sleep(200); assert.equal(A.st.view, null)

// ruang tunggu: host tidak bisa mulai sebelum semua pemain menekan Siap
B.autoReady = false
B.send({ t: 'ready', on: false })
await A.until((c) => !c.st.ready.includes(B.st.me), 'B belum siap')
A.send({ t: 'pick', game: 'dor' })
A.send({ t: 'settings', s: { lives: 2, turn: 3, fails: 1 } })
A.send({ t: 'start' })
await A.until((c) => c.evs.some((e) => e.t === 'error' && e.msg.includes('Menunggu pemain siap')), 'mulai ditolak')
assert.equal(A.st.view, null)
B.send({ t: 'ready', on: true })
await A.until((c) => c.st.ready.includes(B.st.me), 'B siap')
B.autoReady = true
ok('ruang tunggu: game baru bisa dimulai setelah semua pemain menekan Siap')

// ---------- Jawab atau Dor! ----------
console.log('Jawab atau Dor!')
await start(A)
await A.until((c) => c.v()?.phase === 'turn', 'fase giliran')
let v = A.v()
const topic = seed.topics.find((t) => t.title === v.topic)
const first = (a) => (typeof a === 'string' ? a : a[0])
const cur = byId([A, B], v.cur)
cur.act({ a: 'answer', text: 'qwertyuiop' })
await cur.ev('wrong')
// jawaban benar tapi typo: tukar 2 huruf di tengah jawaban yang panjangnya >= 8, kalau ada
const long = topic.answers.map(first).find((s) => s.replace(/[^a-z0-9]/gi, '').length >= 8)
const typo = long ? long.slice(0, 3) + long[4] + long[3] + long.slice(5) : first(topic.answers[0])
cur.act({ a: 'answer', text: typo })
const okEv = await cur.ev('ok')
ok(`"${typo}" diterima sebagai "${okEv.text}" (topik: ${v.topic})`)
cur.act({ a: 'answer', text: typo }) // bukan gilirannya lagi -> diabaikan
await A.until((c) => c.v().cur !== cur.st.me, 'giliran pindah')
// pemain berikutnya diam -> DOR
const victim = A.v().cur
const dor = await A.ev('dor', (e) => e.target === victim, 8000)
assert.equal(dor.lives, 1)
ok('waktu habis -> DOR, nyawa berkurang 1')
// yang tertembak memilih topik berikutnya; kalau didiamkan server memilih sendiri setelah 9 detik
await A.until((c) => c.v().topic_no === 2, 'ganti topik setelah 1 gagal')
ok('topik berganti setelah gagal (fails=1)')

// reconnect ke kursi yang sama
const bId = B.st.me
B.close()
await A.until((c) => !c.st.players.find((p) => p.id === bId).on, 'B offline')
const B2 = client(code, 'Budi', B.token)
await B2.connect()
await B2.until((c) => c.st?.me === bId && c.v(), 'B kembali')
ok('reconnect dengan token yang sama = kursi & id yang sama')

await A.until((c) => c.v().phase === 'over', 'game selesai', 40000)
await A.until((c) => c.st.last_game, 'hasil tersimpan')
assert.ok(A.st.players.some((p) => p.score > 0))
ok(`game selesai, pemenang ${A.v().winner}, hasil tersimpan (#${A.st.last_game})`)
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'kembali ke lobby')

// ---------- Tebak Coretan ----------
console.log('Tebak Coretan')
A.send({ t: 'pick', game: 'guess' })
A.send({ t: 'settings', s: { rounds: 1, draw: 30 } })
await start(A)
await A.until((c) => c.v()?.phase === 'pick', 'fase pilih')
await B2.until((c) => c.v()?.phase === 'pick', 'fase pilih (B)')
const P = [A, B2]
const drawer = byId(P, A.v().drawer), guesser = P.find((c) => c !== drawer)
assert.equal(drawer.v().choices.length, 3)
assert.equal(guesser.v().choices.length, 0)
drawer.act({ a: 'pick', i: 1 })
await guesser.until((c) => c.v().phase === 'draw', 'fase gambar')
await drawer.until((c) => c.v().phase === 'draw' && c.v().word, 'kata pelukis')
const word = drawer.v().word
assert.equal(guesser.v().word, null)
assert.ok(!JSON.stringify(guesser.st).includes(`"${word}"`), 'kata bocor ke penebak!')
ok(`penebak tidak menerima kata "${word}" (mask: ${guesser.v().mask})`)
drawer.act({ a: 'stroke', s: { id: 1, c: '#000', w: 10, p: [0.1, 0.1, 0.5, 0.5] } })
await guesser.ev('stroke')
guesser.act({ a: 'guess', text: 'zzzzzz' })
await drawer.ev('guess', (e) => e.text === 'zzzzzz')
// typo 1 huruf: hanya dapat petunjuk "hampir", tidak dihitung benar (toleransi typo khusus Dor)
const typoGuess = word.slice(0, -1) + (word.endsWith('x') ? 'y' : 'x')
guesser.act({ a: 'guess', text: typoGuess })
await guesser.ev(word.length >= 4 ? 'close' : 'guess', (e) => e.text === typoGuess) // kata 3 huruf tidak diberi petunjuk "hampir"
await sleep(150)
assert.ok(!guesser.v().guessed.includes(guesser.st.me), 'typo tidak boleh dianggap benar')
ok(`tebakan typo "${typoGuess}" ditolak (cuma petunjuk "hampir")`)
guesser.act({ a: 'guess', text: word.toUpperCase() })
await guesser.ev('got')
await A.until((c) => c.v().phase === 'reveal', 'reveal')
ok('coretan tersiar, tebakan benar -> giliran selesai')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Bisik Gambar ----------
console.log('Bisik Gambar')
const C = client(code, 'Citra')
await C.connect()
const P3 = [A, B2, C]
await A.until((c) => c.st.players.filter((p) => p.on).length === 3, '3 online')
A.send({ t: 'pick', game: 'chain' })
await start(A)
await Promise.all(P3.map((c) => c.until((c) => c.v()?.phase === 'write', 'tulis')))
P3.forEach((c, i) => c.act({ a: 'submit', data: `kalimat ${i}` }))
await Promise.all(P3.map((c) => c.until((c) => c.v()?.phase === 'draw', 'gambar')))
const prompts = P3.map((c) => c.v().prompt.data)
assert.equal(new Set(prompts).size, 3)
P3.forEach((c, i) => assert.notEqual(prompts[i], `kalimat ${i}`))
ok('tiap pemain hanya melihat kalimat orang lain')
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
P3.forEach((c) => c.act({ a: 'submit', data: png }))
await Promise.all(P3.map((c) => c.until((c) => c.v()?.phase === 'guess', 'tebak')))
assert.ok(C.v().prompt.img)
P3.forEach((c, i) => c.act({ a: 'submit', data: `tebakan ${i}` }))
await A.until((c) => c.v()?.phase === 'reveal', 'reveal')
B2.act({ a: 'next' }); await sleep(150); assert.equal(A.v().entries.length, 1, 'non-host tidak boleh membuka')
for (let i = 0; i < 9; i++) { A.act({ a: 'next' }); await sleep(60) }
await A.until((c) => c.v().phase === 'over' && c.st.last_game, 'album')
const album = await fetch(`${BASE}/api/party/${code}/game/${A.st.last_game}`).then((r) => r.json())
assert.equal(album.album.books.length, 3)
assert.ok(album.album.books.every((b) => b.length === 3 && b[1].img))
assert.equal((await fetch(`${BASE}/api/party/ZZZZZ2/game/${A.st.last_game}`)).status, 404)
ok('album 3 buku x 3 halaman tersimpan, hanya bisa dibuka lewat party-nya')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Siapa Penyusup ----------
console.log('Siapa Penyusup')
const D = client(code, 'Dodi')
await D.connect()
const P4 = [A, B2, C, D]
await A.until((c) => c.st.players.filter((p) => p.on).length === 4, '4 online')
A.send({ t: 'pick', game: 'impostor' })
await start(A)
await Promise.all(P4.map((c) => c.until((c) => c.v()?.phase === 'clue', 'petunjuk')))
// 4 pemain: 2 warga, 1 penyusup (kata beda), 1 Mr. White (tanpa kata)
const words = P4.map((c) => c.v().word)
const white = P4.find((c) => c.v().white)
const imp = P4.find((c) => c !== white && words.filter((w) => w === c.v().word).length === 1)
assert.ok(white && imp && white.v().word === null && new Set(words).size === 3, 'harus tepat 1 penyusup dan 1 Mr. White')
assert.ok(P4.every((c) => c.v().roles === null && c.v().words === null), 'peran dan kata tidak boleh bocor')
ok(`tepat satu pemain dapat kata berbeda (${imp.name}), Mr. White tanpa kata (${white.name})`)
// satu ronde: semua yang hidup memberi petunjuk, siap, lalu mengeluarkan target
const keluarkan = async (target, alive) => {
  const n0 = A.v().clues.length
  for (let i = 0; i < alive.length; i++) {
    byId(P4, A.v().cur).act({ a: 'clue', text: 'zzyz' + 'abcd'[i] })
    await A.until((c) => c.v().clues.length === n0 + i + 1, 'petunjuk masuk')
  }
  await A.until((c) => c.v().phase === 'discuss', 'diskusi')
  alive.forEach((c) => c.act({ a: 'ready' }))
  await A.until((c) => c.v().phase === 'vote', 'voting')
  alive.forEach((c) => c.act({ a: 'vote', id: (c === target ? alive.find((x) => x !== target) : target).st.me }))
  await A.until((c) => c.v().last_out === target.st.me, 'hasil vote')
}
await keluarkan(imp, P4)
assert.equal(A.v().last_role, 'under')
await A.until((c) => c.v().phase === 'clue' && c.v().round === 2, 'Mr. White masih hidup -> ronde 2', 10000)
await keluarkan(white, P4.filter((c) => c !== imp))
assert.equal(A.v().last_role, 'white')
await white.until((c) => c.v().phase === 'guess', 'Mr. White menebak')
white.act({ a: 'guess', text: 'zzzzzz' })
await A.until((c) => c.v().phase === 'over', 'selesai', 10000)
assert.equal(A.v().win, 'civ')
ok('penyusup dan Mr. White tertangkap, warga menang')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Cerita Berantai ----------
console.log('Cerita Berantai')
A.send({ t: 'pick', game: 'story' })
await start(A)
for (let r = 0; r < 4; r++) {
  await Promise.all(P4.map((c) => c.until((c) => c.v()?.round === r + 1 && !c.v().submitted, `ronde ${r + 1}`)))
  if (r === 0) assert.equal(A.v().phase, 'start')
  else {
    assert.equal(A.v().phase, 'continue')
    assert.ok(P4.every((c, i) => !c.v().prompt.data.startsWith(`${c.name}-r${r - 1}`)), 'harus melihat kalimat orang lain')
  }
  P4.forEach((c) => c.act({ a: 'submit', data: `${c.name}-r${r} kalimat` }))
}
await A.until((c) => c.v()?.phase === 'reveal', 'reveal cerita')
for (let i = 0; i < 16; i++) { A.act({ a: 'next' }); await sleep(40) }
await A.until((c) => c.v().phase === 'over' && c.st.last_game, 'cerita selesai')
const stories = (await fetch(`${BASE}/api/party/${code}/game/${A.st.last_game}`).then((r) => r.json())).album.books
assert.ok(stories.length === 4 && stories.every((b) => b.length === 4 && b.every((e) => !e.img)))
ok('4 cerita x 4 kalimat, tiap pemain hanya melihat kalimat terakhir')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Bual-bualan ----------
console.log('Bual-bualan')
A.send({ t: 'pick', game: 'bluff' })
A.send({ t: 'settings', s: { rounds: 1 } })
await start(A)
await Promise.all(P4.map((c) => c.until((c) => c.v()?.phase === 'write', 'tulis bualan')))
const real = seed.bluffs.find((b) => b[0] === A.v().question)[1]
assert.equal(A.v().answer, null)
B2.act({ a: 'fake', text: real.toUpperCase() })
await B2.ev('too_real')
ok(`jawaban asli ("${real}") ditolak sebagai bualan`)
P4.forEach((c) => c.act({ a: 'fake', text: `palsu ${c.name}` }))
await Promise.all(P4.map((c) => c.until((c) => c.v()?.phase === 'vote', 'vote')))
assert.equal(A.v().options.length, 5)
assert.ok(A.v().options.every((o) => o.real === undefined), 'jawaban asli tidak boleh ditandai saat voting')
const opt = (c, t) => c.v().options.findIndex((o) => o.text === t)
A.act({ a: 'pick', i: opt(A, `palsu Ani`) }) // bualan sendiri -> ditolak
await sleep(150); assert.equal(A.v().my_pick, null)
A.act({ a: 'pick', i: opt(A, real) })
;[B2, C, D].forEach((c) => c.act({ a: 'pick', i: opt(c, 'palsu Ani') }))
await A.until((c) => c.v().phase === 'reveal', 'reveal')
assert.equal(A.v().players.find((p) => p.id === A.st.me).gained, 5)
ok('tebak benar +2, 3 orang tertipu +3 = 5 poin')
await A.until((c) => c.v().phase === 'over', 'bual selesai', 22000)
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// main lagi: setelah game selesai, game yang sama baru dimulai lagi setelah semua pemain menekan Siap
console.log('Main lagi')
const bualSatu = async () => {
  await Promise.all(P4.map((c) => c.until((c) => c.v()?.phase === 'write', 'tulis bualan')))
  P4.forEach((c) => c.act({ a: 'fake', text: `bual ${c.name}` }))
  await Promise.all(P4.map((c) => c.until((c) => c.v().phase === 'vote' && c.v().options.length === 5, 'opsi vote')))
  P4.forEach((c) => c.act({ a: 'pick', i: c.v().options.findIndex((o) => !o.text.endsWith(c.name)) }))
  await A.until((c) => c.v().phase === 'over', 'bual selesai', 26000)
}
A.send({ t: 'pick', game: 'bluff' })
A.send({ t: 'settings', s: { rounds: 1 } })
await sleep(150)
await start(A)
C.autoReady = false
await bualSatu()
await A.until((c) => c.st.ready.length === 2, '2 dari 3 pemain lain siap main lagi')
A.send({ t: 'again' })
await A.until((c) => c.evs.some((e) => e.t === 'error' && e.msg.includes('Menunggu')), 'main lagi ditolak')
assert.equal(A.v().phase, 'over', 'game tidak boleh mulai lagi sebelum semua siap')
C.send({ t: 'ready', on: true })
await A.until((c) => c.st.ready.length === 3, 'semua siap')
A.send({ t: 'again' })
await A.until((c) => c.v()?.phase === 'write', 'game dimulai lagi')
assert.equal(A.st.game, 'bluff')
assert.equal(A.st.ready.length, 0, 'status siap direset')
ok('main lagi: game yang sama dimulai lagi setelah semua pemain menekan Siap')
C.autoReady = true
await bualSatu()
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Truth or Dare ----------
console.log('Truth or Dare')
A.send({ t: 'pick', game: 'tod' })
A.send({ t: 'settings', s: { topic: 'masa_kecil', rounds: 1 } })
await start(A)
await A.until((c) => c.v()?.phase === 'choose', 'pilih')
let cur4 = byId(P4, A.v().cur)
cur4.act({ a: 'choose', kind: 'truth' })
await A.until((c) => c.v().phase === 'task', 'kartu truth')
assert.ok(!A.v().dare && seed.truths.masa_kecil.includes(A.v().card), 'truth harus dari topik masa kecil')
cur4.act({ a: 'done', text: 'Jadi astronot' })
await A.until((c) => c.v().phase === 'judge' && c.v().answer === 'Jadi astronot', 'menilai')
P4.filter((c) => c !== cur4).forEach((c) => c.act({ a: 'judge', ok: true }))
await A.until((c) => c.v().phase === 'choose' && c.v().last?.ok, 'truth sah')
assert.equal(A.v().players.find((p) => p.id === cur4.st.me).score, 1)
cur4 = byId(P4, A.v().cur)
cur4.act({ a: 'choose', kind: 'dare' })
await A.until((c) => c.v().phase === 'task' && c.v().dare, 'kartu dare')
assert.ok(!A.v().card.includes('{pemain}'), 'placeholder nama harus diganti')
cur4.act({ a: 'done' })
await A.until((c) => c.v().phase === 'judge', 'menilai dare')
P4.filter((c) => c !== cur4).forEach((c) => c.act({ a: 'judge', ok: false }))
await A.until((c) => c.v().phase === 'punish' && c.v().last && !c.v().last.ok && !c.v().last.skipped, 'dare tidak sah -> hukuman')
const hk = A.v().punish
assert.ok(hk && !hk.includes('{pemain}') && seed.punishments.umum.some((x) => x.split('{')[0] === hk.slice(0, x.split('{')[0].length)), 'hukuman dari bank hukuman')
cur4.act({ a: 'punished' })
await A.until((c) => c.v().phase === 'group' && c.v().card, 'kartu bersama setelah 2 giliran')
ok(`truth sah +1, dare tidak sah 0 lalu hukuman: "${hk}"`)
P4.forEach((c) => c.act({ a: 'point', id: D.st.me }))
await A.until((c) => c.v().phase === 'tally', 'hasil kartu bersama')
assert.deepEqual(A.v().top, [D.st.me])
ok('kartu bersama: semua menunjuk, yang terbanyak terpilih')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Pasar Penyamar ----------
console.log('Pasar Penyamar')
A.send({ t: 'pick', game: 'pasar' })
A.send({ t: 'settings', s: { turn: 30 } })
await start(A)
await Promise.all(P4.map((c) => c.until((c) => c.v()?.phase === 'roll', 'giliran pertama')))
const myc = new Map(P4.map((c) => [c.st.me, c.v().my_char]))
assert.equal(new Set(myc.values()).size, 4, 'penyamaran harus unik')
for (const c of P4) {
  const known = c.v().chars.filter((x) => x.owner !== null)
  assert.ok(known.length === 1 && known[0].owner === c.st.me, 'hanya penyamaran sendiri yang terlihat')
}
// sama dengan zone() di server: Alun-alun persegi di tengah, papan ganjil dibagi kincir
const SZ = A.v().size, PK = Math.floor(SZ / 3) + ((SZ - Math.floor(SZ / 3)) % 2), PA = (SZ - PK) >> 1, MID = SZ >> 1
const zoneOf = ({ r, c }) => r >= PA && r < PA + PK && c >= PA && c < PA + PK ? null
  : SZ % 2 === 0 ? (r >= MID) * 2 + (c >= MID)
  : r < MID && c <= MID ? 0 : r <= MID && c > MID ? 1 : r > MID && c >= MID ? 3 : 2
assert.equal(SZ, 15, '4 pemain -> papan 15x15')
assert.equal(A.v().chars.length, 20, '4 pemain x 5 warga')
assert.equal(new Set(A.v().chars.map((x) => x.key)).size, 20, 'tidak ada warga kembar')
assert.equal(A.v().chars.filter((x) => zoneOf(x) === null).length, 0, 'awal permainan tidak ada warga di Alun-alun')
ok('papan 15x15 & 20 warga untuk 4 pemain; 4 penyamaran unik, tiap pemain hanya tahu miliknya')

const NEAR = { 0: [1, 2, null], 1: [0, 3, null], 2: [0, 3, null], 3: [1, 2, null], null: [0, 1, 2, 3] }
const legal = (f, a, b) => NEAR[a].includes(b) && (f === 'free' || (f[0] === 'z' && (a === +f[1] || b === +f[1])))
// aksi wajib (tidak ada lewati): serang warga sedistrik, atau pindahkan warga mana saja secara sah
function forcedAct(v) {
  const alive = v.chars.filter((x) => x.alive), busy = new Set(alive.map((x) => `${x.r},${x.c}`))
  if (v.face === 'strike') {
    const me = v.chars[v.my_char]
    const t = alive.find((x) => x.i !== me.i && zoneOf(x) === zoneOf(me))
    return t && { a: 'strike', c: t.i }
  }
  for (const x of alive) for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++)
    if (!busy.has(`${r},${c}`) && legal(v.face, zoneOf(x), zoneOf({ r, c }))) return { a: 'move', c: x.i, to: [r, c] }
}
const turnOf = () => byId(P4, A.v().cur)
const sync = (c, seq, what = '') => c.until((c) => c.v().seq > seq, `seq naik ${what} | log: ${c.v().log[0]} | fase ${c.v().phase} | dadu ${c.v().face}`)
let moved = false, struck = false
for (let t = 0; t < 30 && !(moved && struck) && A.v().phase !== 'over'; t++) {
  const cur = turnOf(), other = P4.find((c) => c !== cur)
  other.act({ a: 'roll' }) // bukan gilirannya -> diabaikan
  let seq = A.v().seq
  cur.act({ a: 'roll' })
  // setelah dadu: fase aksi, atau giliran langsung lanjut (Serang tapi sendirian = bunuh diri, di Alun-alun = batal)
  await cur.until((c) => c.v().seq > seq && c.v().phase !== 'show' && c.v().phase !== 'roll' || (c.v().cur !== c.st.me && c.v().seq > seq + 1) || c.v().phase === 'over', 'hasil dadu sendiri')
  if (cur.v().phase !== 'act' || cur.v().cur !== cur.st.me) { console.log('    (giliran lanjut otomatis:', A.v().log[0], ')'); continue }
  const v = cur.v(), alive = v.chars.filter((x) => x.alive)
  const busy = new Set(alive.map((x) => `${x.r},${x.c}`))
  if (v.face === 'strike') {
    const me = v.chars[v.my_char], z = zoneOf(me)
    const tgt = alive.find((x) => x.i !== me.i && zoneOf(x) === z)
    if (tgt) {
      seq = cur.v().seq
      cur.act({ a: 'strike', c: tgt.i })
      await sync(A, seq, 'strike')
      assert.match(A.v().log[0], /menyerang/)
      assert.equal(A.v().chars[tgt.i].alive, false)
      if (!struck) ok(`serangan wajib di distrik sama: ${A.v().log[0]}`)
      struck = true
      continue
    }
  }
  // pindah: ke lokasi tetangga (langsung ke petak kosong mana saja), dadu warna = masuk/keluar distrik itu
  let done = false
  if (v.face !== 'strike') {
    const cells = []
    for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) if (!busy.has(`${r},${c}`)) cells.push([r, c])
    for (const x of alive) {
      const to = cells.find(([r, c]) => legal(v.face, zoneOf(x), zoneOf({ r, c })))
      if (!to) continue
      const same = cells.find(([r, c]) => zoneOf({ r, c }) === zoneOf(x))
      if (same) { cur.act({ a: 'move', c: x.i, to: same }); await sleep(80); assert.equal(cur.v().phase, 'act', 'pindah di lokasi yang sama ditolak') }
      seq = cur.v().seq
      cur.act({ a: 'move', c: x.i, to })
      await sync(A, seq, 'move')
      assert.deepEqual([A.v().chars[x.i].r, A.v().chars[x.i].c], to)
      if (!moved) ok(`pindah antar-lokasi (dadu ${v.face}): ${A.v().log[0]}`)
      moved = done = true
      break
    }
  }
  if (!done) throw new Error('fase aksi tanpa aksi sah: ' + v.face)
}
assert.ok(moved, 'harus pernah memindahkan warga')
// tidak ada tuduhan lagi
{
  const cur = turnOf(), seq = A.v().seq
  const t = P4.find((c) => c !== cur && A.v().players.find((p) => p.id === c.st.me).alive)
  cur.act({ a: 'accuse', id: t.st.me, c: myc.get(t.st.me) })
  await sleep(150)
  assert.equal(A.v().seq, seq, 'aksi tuduh ditolak')
  ok('tuduhan sudah dihapus')
}
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')

// ---------- Ludo ----------
async function playLudo(P, settings, colors, label) {
  console.log(label)
  const prevLast = A.st.last_game
  A.send({ t: 'pick', game: 'ludo' })
  A.send({ t: 'settings', s: { tokens: 1, turn: 60, show: 0, rig: [6, 6, 6], ...settings } }) // rig diabaikan di server produksi; show 0 = tanpa jeda dadu
  await start(A)
  await Promise.all(P.map((c) => c.until((c) => c.v()?.phase === 'roll', 'ludo mulai')))
  assert.deepEqual(A.v().players.map((p) => p.color).sort((a, b) => a - b), colors)
  assert.equal(A.v().finish, 13 * Math.max(4, P.length) + 4)
  assert.ok(A.v().players.every((p) => p.tokens.length === 1 && p.tokens[0] === -1))
  let acts = 0, captures = 0, rolls = 0
  while (A.v().phase !== 'over' && acts < 4000) {
    const cur = byId(P, A.v().cur)
    const before = A.v().seq
    if (A.v().phase === 'roll') {
      P.find((c) => c !== cur).act({ a: 'roll' }) // bukan giliran -> diabaikan
      cur.act({ a: 'roll' })
      rolls++
    } else {
      cur.act({ a: 'move', tok: 99 }) // bidak tidak sah -> diabaikan
      cur.act({ a: 'move', tok: A.v().movable[0] })
    }
    await A.until((c) => c.v().seq > before, `aksi ludo diproses (fase ${A.v().phase}, log: ${A.v().log[0]})`)
    await sleep(30) // jangan melampaui rate limit server (40 pesan/dtk per koneksi)
    acts++
    if (A.v().log[0].includes('memakan')) captures++
    if (settings.dice === '2' && A.v().dice.length) assert.equal(A.v().dice.length, 2, 'mode 2 dadu')
  }
  assert.equal(A.v().phase, 'over', 'ludo harus selesai')
  const w = A.v().players.find((p) => p.id === A.v().winner)
  assert.equal(w.tokens[0], A.v().finish)
  await A.until((c) => c.st.last_game && c.st.last_game !== prevLast, 'hasil ludo tersimpan')
  ok(`selesai dalam ${rolls} lemparan dadu acak, ${captures} kali makan bidak, pemenang ${w.name}`)
  A.send({ t: 'lobby' })
  await A.until((c) => c.st.view === null, 'lobby')
}
await playLudo(P4, {}, [0, 1, 2, 3], 'Ludo (4 pemain, 1 dadu)')

// ---------- Desa & Serigala ----------
console.log('Desa & Serigala')
const E = client(code, 'Eka'), F = client(code, 'Fajar')
await E.connect(); await F.connect()
const P6 = [...P4, E, F]
await A.until((c) => c.st.players.filter((p) => p.on).length === 6, '6 online')
A.send({ t: 'pick', game: 'werewolf' })
await start(A)
await Promise.all(P6.map((c) => c.until((c) => c.v()?.phase === 'role', 'peran')))
const roleOf = (r) => P6.filter((c) => c.v().role === r)
const [wolf] = roleOf('wolf'), [seer] = roleOf('seer'), [doc] = roleOf('doctor')
assert.ok(roleOf('wolf').length === 1 && seer && doc && roleOf('villager').length === 3)
const vill = roleOf('villager')
assert.ok(vill.every((c) => c.v().players.every((p) => p.role === null)), 'warga tidak boleh tahu peran orang lain')
ok(`peran: serigala ${wolf.name}, peramal ${seer.name}, dokter ${doc.name}, 3 warga`)
await A.until((c) => c.v().phase === 'night', 'malam', 12000)
wolf.act({ a: 'night', id: wolf.st.me }) // serigala tidak bisa memangsa diri/serigala
wolf.act({ a: 'night', id: vill[0].st.me })
doc.act({ a: 'night', id: doc.st.me })
seer.act({ a: 'night', id: wolf.st.me })
await A.until((c) => c.v().phase === 'dawn', 'pagi')
assert.equal(A.v().killed, vill[0].st.me)
await seer.until((c) => c.v().phase === 'dawn', 'pagi (peramal)')
assert.deepEqual(seer.v().seer_log, [[wolf.st.me, true]])
assert.deepEqual(A.v().seer_log, seer === A ? [[wolf.st.me, true]] : [])
ok('serigala memangsa warga, peramal melihat serigala (rahasia)')
await A.until((c) => c.v().phase === 'day', 'siang', 10000)
P6.filter((c) => c !== vill[0]).forEach((c) => c.act({ a: 'vote', id: c === wolf ? doc.st.me : wolf.st.me }))
await A.until((c) => c.v().phase === 'verdict', 'putusan')
assert.equal(A.v().lynched, wolf.st.me)
await A.until((c) => c.v().phase === 'over', 'selesai', 10000)
assert.equal(A.v().winner, 'village')
assert.ok(A.v().players.every((p) => p.role), 'semua peran dibuka di akhir')
ok('serigala diusir lewat voting, warga menang')
A.send({ t: 'lobby' })
await A.until((c) => c.st.view === null, 'lobby')
await playLudo(P6, { dice: '2' }, [0, 1, 2, 3, 4, 5], 'Ludo (6 pemain, papan segi-6, 2 dadu)')

E.close(); F.close()

// ---------- bot ----------
console.log('Bot (1 manusia + bot)')
{
  const { code: bc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const H = client(bc, 'Sendiri')
  await H.connect()
  await H.until((c) => c.st?.players.length === 1, 'masuk sendirian')
  H.send({ t: 'pick', game: 'ludo' })
  H.send({ t: 'settings', s: { tokens: 2, turn: 60, show: 0 } }) // 2 bidak: manusia kadang harus memilih bidak lewat websocket
  await start(H)
  await H.until((c) => c.evs.some((e) => e.t === 'error'), 'tanpa bot: game butuh 2 pemain')
  H.send({ t: 'bots', on: true, total: 4, level: 3 })
  await H.until((c) => c.st.bots.on && c.st.bots.level === 3, 'bot dinyalakan')
  await start(H)
  await H.until((c) => c.v()?.players.length === 4, 'ludo 1 manusia + 3 bot')
  assert.equal(H.st.players.filter((p) => p.bot).length, 3)
  assert.ok(H.st.players.every((p) => p.on), 'bot tampil online')
  // manusia main, bot jalan sendiri
  let mine = 0
  while (H.v().phase !== 'over') {
    const v = H.v()
    if (v.cur === H.st.me) {
      const before = v.seq
      H.act(v.phase === 'roll' ? { a: 'roll' } : { a: 'move', tok: v.movable[0] })
      mine++
      await H.until((c) => c.v().seq > before || c.v().phase === 'over', 'aksi manusia')
    } else {
      const before = v.seq
      await H.until((c) => c.v().seq > before, 'bot ludo bergerak', 8000)
    }
  }
  const lw = H.v().players.find((p) => p.id === H.v().winner)
  await H.until((c) => c.st.last_game, 'hasil tersimpan')
  ok(`Ludo vs 3 bot sulit selesai, pemenang ${lw.name}, manusia ${mine} aksi`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null && !c.st.players.some((p) => p.bot), 'bot pergi saat kembali ke lobby')
  const hist = await fetch(`${BASE}/api/party/${bc}/history`).then((r) => r.json())
  assert.ok(hist[0].scores.every(([n]) => n !== '???'), 'nama bot tersimpan di riwayat')
  ok('bot keluar saat kembali ke lobby, nama bot tercatat di riwayat')

  // jeda hasil dadu: setelah melempar, hasil tampil dulu (fase show) sebelum bidak jalan
  H.send({ t: 'settings', s: { tokens: 1, turn: 60 } })
  H.send({ t: 'bots', total: 2, level: 2 })
  await sleep(200)
  await start(H)
  await H.until((c) => c.v()?.phase === 'roll' || c.v()?.phase === 'show', 'ludo mulai (jeda)')
  await H.until((c) => c.v().cur === H.st.me && c.v().phase === 'roll', 'giliran manusia', 30000)
  const r0 = H.v().seq
  H.act({ a: 'roll' })
  await H.until((c) => c.v().seq > r0, 'lemparan diproses')
  assert.equal(H.v().phase, 'show', 'hasil dadu ditahan dulu')
  assert.equal(H.v().dice.length, 1)
  const t0 = Date.now()
  await H.until((c) => c.v().phase !== 'show', 'jeda selesai')
  assert.ok(Date.now() - t0 > 1000, 'jeda cukup lama untuk melihat hasil dadu')
  ok(`jeda hasil dadu Ludo ${Date.now() - t0} ms, lalu lanjut ke fase ${H.v().phase}`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null, 'lobby')

  // Dor: bot menjawab sendiri
  H.evs.length = 0
  H.send({ t: 'pick', game: 'dor' })
  H.send({ t: 'bots', total: 3, level: 3 })
  await sleep(200)
  await start(H)
  await H.until((c) => c.v()?.players.length === 3, 'dor 1 manusia + 2 bot')
  const botIds = H.st.players.filter((p) => p.bot).map((p) => p.id)
  await H.ev('ok', (e) => botIds.includes(e.by), 60000)
  ok(`bot Jawab atau Dor menjawab: "${H.evs.find((e) => e.k === 'ok' && botIds.includes(e.by)).text}"`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null, 'lobby')

  // Pasar: bot melempar dadu dan beraksi
  H.send({ t: 'pick', game: 'pasar' })
  H.send({ t: 'bots', total: 4, level: 2 })
  await sleep(200)
  await start(H)
  await H.until((c) => c.v()?.players.length === 4, 'pasar 1 manusia + 3 bot')
  const botAct = (l) => /^(🚶|🗡️|😶|🛡️|💀) Bot /.test(l)
  for (let k = 0; k < 60 && !H.v().log.some(botAct); k++) {
    const v = H.v()
    if (v.cur === H.st.me) { const a = v.phase === 'roll' ? { a: 'roll' } : v.phase === 'act' ? forcedAct(v) : null; if (a) H.act(a) }
    await sleep(500)
  }
  assert.ok(H.v().log.some(botAct), 'bot pasar beraksi')
  ok(`bot Pasar beraksi: ${H.v().log.find(botAct)}`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null, 'lobby')

  // Habisin!: manusia melawan bot, kedua mode
  for (const [mode, total] of [['classic', 4], ['nm', 5]]) {
    H.send({ t: 'pick', game: 'habis' })
    H.send({ t: 'settings', s: { mode, turn: 30 } })
    H.send({ t: 'bots', total, level: 3 })
    await sleep(200)
    await start(H)
    await H.until((c) => c.v()?.players.length === total && c.v().hand, `habisin ${mode} mulai`)
    assert.equal(H.v().phase, 'deal', 'game dimulai dengan fase pembagian kartu')
    await H.until((c) => c.v().phase !== 'deal', 'kartu selesai dibagikan', 8000)
    const v0 = H.v()
    // kartu pembuka +2 (klasik): pemain pertama langsung ambil 2
    assert.ok([7, 9].includes(v0.hand.length))
    assert.equal(v0.mode, mode)
    assert.ok(v0.players.every((p) => p.count === 7 || p.count === 9) && v0.players.filter((p) => p.count === 9).length <= 1, 'semua dapat 7 kartu')
    let mine = 0, botMoves = 0, lastSeq = v0.seq
    const t0 = Date.now()
    while (Date.now() - t0 < 45000 && (mine < 4 || botMoves < 6) && H.v().phase !== 'over') {
      const v = H.v()
      if (v.seq !== lastSeq) { botMoves += v.cur !== H.st.me ? 1 : 0; lastSeq = v.seq }
      if (v.cur === H.st.me) {
        const before = v.seq
        if (v.phase === 'challenge') H.act({ a: 'challenge', yes: false })
        else if (v.phase === 'swap') H.act({ a: 'swap', id: v.players.find((p) => p.id !== H.st.me && !p.out).id })
        else if (v.phase === 'roulette') H.act({ a: 'roulette', color: 0 })
        else if (v.phase === 'pick') H.act({ a: 'color', color: 0 })
        else if (v.playable.length) {
          if (v.hand.length === 2) H.act({ a: 'uno' })
          H.act({ a: 'play', i: v.playable[0], color: 2 })
        } else if (v.drew !== null) H.act({ a: 'pass' })
        else H.act({ a: 'draw' })
        mine++
        await H.until((c) => c.v().seq > before || c.v().cur !== H.st.me, 'aksi habisin diproses')
      } else await sleep(150)
    }
    assert.ok(mine >= 1 && botMoves >= 3, `manusia & bot bergerak (manusia ${mine}, bot ${botMoves})`)
    ok(`Habisin! ${mode === 'nm' ? 'Tanpa Ampun' : 'klasik'}: ${mine} aksi manusia, ${botMoves} langkah bot, log: ${H.v().log[0]}`)
    H.send({ t: 'lobby' })
    await H.until((c) => c.st.view === null, 'lobby')
  }

  // Awas Dijarah!: 1 manusia + 4 bot, 3 ronde
  H.send({ t: 'pick', game: 'jarah' })
  H.send({ t: 'settings', s: { rounds: 3, intro: 0, act: 300, pick: 8 } })
  H.send({ t: 'bots', total: 5, level: 3 })
  await sleep(200)
  await start(H)
  await H.until((c) => c.v()?.phase === 'pick', 'jarah: fase memilih')
  const jv = H.v()
  assert.equal(jv.players.length, 5)
  assert.equal(jv.spots.length, 4, '5 pemain -> 4 pulau harta')
  let rounds = 0
  while (H.v().phase !== 'over') {
    const r = H.v().round
    if (H.v().phase === 'pick' && !H.v().mine) H.act({ a: 'go', spot: 0 })
    await H.until((c) => c.v().round !== r || c.v().phase === 'over', `jarah ronde ${r} selesai`, 20000)
    rounds++
  }
  const fin = H.v()
  assert.equal(fin.moves.length, 5, 'semua aksi dibuka di akhir ronde')
  assert.ok(fin.moves.some((m) => m.id !== H.st.me && !m.afk), 'bot memilih sendiri')
  ok(`Awas Dijarah! vs 4 bot: ${rounds} ronde, juara ${[...fin.players].sort((a, b) => b.open + b.safe - a.open - a.safe)[0].name}, log: ${fin.log[0]}`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null, 'lobby')

  // Tangga Kartu: 1 manusia + 3 bot
  H.send({ t: 'pick', game: 'tangga' })
  H.send({ t: 'settings', s: { goal: 10, turn: 30 } })
  H.send({ t: 'bots', total: 4, level: 3 })
  await sleep(200)
  await start(H)
  await H.until((c) => c.v()?.phase === 'deal', 'tangga: bagi kartu')
  assert.equal(H.v().hand.length, 10, 'dapat 10 kartu')
  await H.until((c) => c.v().phase !== 'deal', 'tangga: kartu selesai dibagi', 8000)
  let tTurns = 0, tLog = new Set()
  const tStart = Date.now()
  while (Date.now() - tStart < 60000 && tTurns < 3 && H.v().phase !== 'over') {
    H.v().log.forEach((l) => tLog.add(l))
    if (H.v().cur === H.st.me && H.v().phase === 'draw') {
      H.act({ a: 'draw', from: 'deck' })
      await H.until((c) => c.v().phase === 'play' || c.v().cur !== H.st.me, 'tangga: ambil kartu')
      if (H.v().can_lay) { H.act({ a: 'lay' }); await sleep(300) }
      const v = H.v()
      if (v.phase === 'play' && v.cur === H.st.me) {
        const k = v.hand.findIndex((c) => c.n !== 13)
        H.act({ a: 'discard', i: k >= 0 ? k : 0, to: v.skip_to[0] })
        await H.until((c) => c.v().cur !== H.st.me || c.v().phase !== 'play', 'tangga: buang kartu')
      }
      tTurns++
    } else await sleep(150)
  }
  const botLines = [...tLog].filter((l) => /^Bot .* (membuang|mengambil)/.test(l))
  assert.ok(tTurns >= 3 && botLines.length >= 3, `manusia & bot bergiliran (manusia ${tTurns}, log bot ${botLines.length})`)
  ok(`Tangga Kartu vs 3 bot: ${tTurns} giliran manusia, contoh log bot: ${botLines[0]}`)
  H.send({ t: 'lobby' })
  await H.until((c) => c.st.view === null, 'lobby')
  H.close()
}

// ---------- Biliar 3D ----------
console.log('Biliar 3D')
{
  const { code: bc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(bc, 'Xena'), Y = client(bc, 'Yudi')
  await X.connect(); await Y.connect()
  await X.until((c) => c.st?.players.length === 2, '2 pemain biliar')
  X.send({ t: 'pick', game: 'biliar' })
  await start(X)
  await X.until((c) => c.v()?.phase === 'aim', 'mulai membidik')
  await Y.until((c) => c.v()?.phase === 'aim', 'mulai membidik')
  const P = byId([X, Y], X.v().turn), L = P === X ? Y : X
  assert.equal(P.v().bola.length, 16)
  assert.equal(P.v().tangan, 'kepala')
  L.act({ a: 'pukul', ang: 0, pow: 1, sx: 0, sy: 0, no: 0 }); await sleep(200)
  assert.equal(P.v().phase, 'aim', 'bukan giliran: pukulan ditolak')
  P.act({ a: 'bidik', ang: 0.1, pow: 0.5, sx: 0, sy: 0 })
  await L.ev('bidik', (e) => e.ang === 0.1)
  const awal = JSON.stringify(P.v().bola)
  P.act({ a: 'pukul', ang: 0.004, pow: 0.9, sx: 0, sy: 0, no: P.v().no })
  const [p1, p2] = await Promise.all([P.ev('pukul'), L.ev('pukul')])
  assert.deepEqual(p1.l, p2.l, 'kedua pemain memutar lintasan yang sama')
  await L.until((c) => c.v().phase === 'roll', 'bola bergulir')
  assert.equal(JSON.stringify(L.v().bola), awal, 'letak akhir tidak dibuka sebelum bola berhenti')
  // putus lalu tersambung lagi di tengah pukulan: lintasannya dikirim ulang beserta waktu yang sudah lewat
  L.close(); await sleep(300)
  const L2 = client(bc, L.name, L.token); await L2.connect()
  const u = await L2.ev('pukul'); assert.ok(u.lewat > 0 && u.no === p1.no)
  await P.until((c) => c.v().phase !== 'roll', 'bola berhenti', 30000)
  assert.notEqual(JSON.stringify(P.v().bola), awal)
  ok(`pecah ${p1.l.lama.toFixed(1)} dtk, sama di kedua layar, sambung ulang di tengah pukulan: "${P.v().pesan.teks}"`)
  P.close(); L2.close()
}

// ---------- Bowling 3D ----------
console.log('Bowling 3D')
{
  const { jalur, PIN1 } = await import('../web/src/games/bowlingFisika.js')
  const { code: bc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(bc, 'Xena'), Y = client(bc, 'Yudi')
  await X.connect(); await Y.connect()
  await X.until((c) => c.st?.players.length === 2, '2 pemain bowling')
  X.send({ t: 'pick', game: 'bowling' })
  X.send({ t: 'settings', s: { babak: '3' } })
  await start(X)
  const org = (c, d) => c.v()?.players.find((p) => p.id === d.st.me)
  await Promise.all([X, Y].map((c) => c.until((c) => org(c, X)?.status === 'bidik' && org(c, Y)?.status === 'bidik', 'semua membidik')))
  X.act({ a: 'bola', desain: 'lava', berat: 2 })
  await Y.until((c) => org(c, X).desain === 'lava' && org(c, X).berat === 2, 'bola pilihan terlihat lawan')
  // dua pemain melempar bersamaan, satu di antaranya melengkung
  X.act({ a: 'lempar', x: 0.05, ang: -0.004, pow: 0.7, spin: 0, no: 0 }); Y.act({ a: 'lempar', x: -0.2, ang: 0.02, pow: 0.6, spin: 0.8, no: 0 })
  const dari = (d) => (e) => e.id === d.st.me && e.no === 0
  const [a1, a2, b1, b2] = await Promise.all([X.ev('lempar', dari(X)), Y.ev('lempar', dari(X)), X.ev('lempar', dari(Y)), Y.ev('lempar', dari(Y))])
  assert.deepEqual(a1.rekam, a2.rekam, 'rekaman sama di kedua layar'); assert.deepEqual(b1.rekam, b2.rekam)
  await Y.until((c) => org(c, X).status === 'gulir', 'bola bergulir')
  assert.equal(org(Y, X).pin.length, 10, 'hasil tidak dibuka sebelum pin berhenti'); assert.deepEqual(org(Y, X).frames.flat(), [])
  X.act({ a: 'lempar', x: 0, ang: 0, pow: 0.7, spin: 0, no: 1 }); await sleep(150)
  assert.equal(X.evs.filter((e) => e.k === 'lempar' && e.id === X.st.me).length, 1, 'bola masih bergulir: lemparan ditolak')
  // garis bantu di browser harus jatuh di jalur bola yang sebenarnya
  let beda = 0
  for (const e of [a1, b1]) {
    const buf = Buffer.from(e.rekam.find((r) => r[0] === 10)[2], 'base64'), d = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), t = jalur(e, PIN1 + 0.4, 0.1)
    for (let i = 6; i < d.length; i += 6) { const z = d[i + 2] / 1000, k = t.findIndex((p) => p[1] <= z); if (z < PIN1 + 0.5) break; if (k < 1) continue; const [p, q] = [t[k - 1], t[k]]; beda = Math.max(beda, Math.abs(p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) - d[i] / 1000)) }
  }
  assert.ok(beda > 0 && beda < 0.01, `garis bantu meleset ${beda} m`)
  // putus lalu tersambung lagi di tengah lemparan: rekamannya dikirim ulang beserta waktu yang sudah lewat
  Y.close(); await sleep(200)
  const Y2 = client(bc, Y.name, Y.token); await Y2.connect()
  const u = await Y2.ev('lempar'); assert.ok(u.lewat > 0)
  await X.until((c) => org(c, X).frames.flat().length === 1, 'pin berhenti', 20000)
  const p = org(X, X); assert.equal(p.akhir.n, p.frames[0][0])
  ok(`dua lemparan bersamaan (${p.akhir.n} pin), garis bantu meleset ${(beda * 1000).toFixed(1)} mm, sambung ulang di tengah lemparan`)
  X.close(); Y2.close()
}

// ---------- Air Hockey 3D ----------
console.log('Air Hockey 3D')
{
  const { code: hc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(hc, 'Xena'), Y = client(hc, 'Yudi')
  await X.connect(); await Y.connect()
  await X.until((c) => c.st?.players.length === 2, '2 pemain hoki')
  X.send({ t: 'pick', game: 'hoki' })
  X.send({ t: 'settings', s: { target: 1, menit: 0, kejutan: '0' } })
  await start(X)
  await Promise.all([X, Y].map((c) => c.until((c) => c.v()?.phase === 'main', 'reli mulai', 8000)))
  assert.deepEqual([X.v().skor, X.v().jam_ms, X.v().aktif.length], [[0, 0], null, 2])
  const letak = (c) => c.evs.findLast((e) => e.k === 'h')
  const P = byId([X, Y], X.v().players.find((p) => p.sisi === (X.v().keping[0][1] > 0 ? 0 : 1)).id) // pemilik keping pertama
  const L = P === X ? Y : X, s = P.v().players.find((p) => p.id === P.st.me).sisi ? -1 : 1, aku = (e, c) => e.m.find((m) => m[0] === c.st.me)
  // pemukul lawan dibawa ke garis tengah: tidak boleh menyeberang, dan letaknya dijepit di dalam meja
  for (let n = 1; n < 24; n += 4) { L.act({ a: 'g', n, p: Array(4).fill([99, s * 9]).flat() }); await sleep(70) }
  await sleep(150)
  const l = aku(letak(P), L); assert.ok(l[2] * s < 0 && l[2] * s > -1 && l[1] > 4 && l[1] <= 5 && l[3] === 24, `pemukul lawan ${l}`)
  // P mendekati kepingnya dari belakang lalu memukul lurus ke gawang yang kosong
  let n = 0, z = 6.5
  const dorong = setInterval(() => { const p = []; for (let i = 0; i < 2; i++) { z = Math.max(1, z - 0.3); p.push(0, s * z) } P.act({ a: 'g', n: n + 1, p }); n += 2 }, 33)
  const [g1, g2] = await Promise.all([P.ev('gol'), L.ev('gol')]); clearInterval(dorong)
  assert.deepEqual([g1.oleh, g1.sisi, g2.oleh], [P.st.me, s > 0 ? 0 : 1, P.st.me])
  assert.ok(aku(letak(L), P)[3] > 10, 'nomor sampel yang sudah dipakai dikirim balik')
  await X.until((c) => c.v().phase === 'over', 'tamat di gol pertama'); await Y.until((c) => c.v().phase === 'over', 'tamat')
  assert.deepEqual(Y.v().winners, [P.st.me]); assert.equal(Y.v().players.find((p) => p.id === P.st.me).gol, 1)
  ok('pukulan ke gawang kosong jadi gol, sama di kedua layar, tamat di target')
  // bergiliran 1 lawan 1 dengan bot; yang putus digantikan dan bisa kembali
  X.send({ t: 'lobby' }); await X.until((c) => c.st.view === null, 'lobi')
  X.send({ t: 'bots', on: true, total: 4, level: 2 }); X.send({ t: 'settings', s: { target: 15, serentak: '1' } })
  await start(X)
  await X.until((c) => c.v()?.phase === 'main', 'main lagi', 8000)
  assert.ok(X.v().bergilir && X.v().aktif.length === 2 && X.v().players.length === 4)
  Y.close(); await X.until((c) => c.v().players.find((p) => p.id === Y.st.me).on === false, 'terputus')
  const Y2 = client(hc, 'Yudi', Y.token); await Y2.connect(); await Y2.ev('h')
  assert.ok(Y2.v().players.find((p) => p.id === Y2.st.me).on); ok('bergiliran dengan bot, sambung ulang di tengah reli')
  X.close(); Y2.close()
}

// ---------- Dapur ----------
console.log('Dapur')
{
  const { Denah, langkah } = await import('../web/src/games/dapurAturan.js')
  const { code: dc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(dc, 'Xena'), Y = client(dc, 'Yudi')
  await X.connect(); await Y.connect()
  await X.until((c) => c.st?.players.length === 2, '2 koki')
  X.send({ t: 'pick', game: 'dapur' })
  X.send({ t: 'settings', s: { dapur: 'tenda', ronde: '1', ramai: '0', waktu: 180 } })
  await start(X)
  const org = (c, d) => c.v().players.find((p) => p.id === d.st.me)
  await X.until((c) => c.v()?.phase === 'siap', 'bersiap')
  Y.act({ a: 'koki', k: 5 }); await X.until((c) => org(c, Y).koki === 5, 'koki pilihan terlihat teman')
  await Promise.all([X, Y].map((c) => c.until((c) => c.v().phase === 'main' && c.v().pesanan.length, 'dapur buka', 20000)))
  const D = new Denah(X.v().dapur), W = D.w, cari = (h) => D.c.findIndex((c, t) => c === h || D.buah[t] === h), petak = (c, t) => c.v().sel.find((p) => p.t === t)
  for (const c of [X, Y]) c.di = D.di(org(c, c).x, org(c, c).z)
  // berjalan petak demi petak ke sebelah petak tujuan, seperti browser
  const ke = async (c, t) => {
    const dari = new Map([[c.di, -1]]), q = [c.di]; let u
    while ((u = q.shift()) !== undefined) { const [x, z] = D.pusat(u), [a, b] = D.pusat(t); if (Math.abs(a - x) + Math.abs(b - z) === 1) break; for (const v of [u - 1, u + 1, u - W, u + W]) if (D.lewat(v) && !dari.has(v)) { dari.set(v, u); q.push(v) } }
    const jalur = []; for (; u !== c.di; u = dari.get(u)) jalur.unshift(u)
    for (const v of jalur) { const [x, z] = D.pusat(v); c.act({ a: 'g', x, z, r: 0, l: 1 }); c.di = v; await sleep(60) }
  }
  const ambil = async (c, t, beres, apa) => { await ke(c, t); c.act({ a: 'ambil', p: t }); await c.until((c) => beres(org(c, c).bawa), apa) }
  // X memasak pesanan pertama sampai tersaji, dengan langkah yang sama seperti yang ditulis di kartunya
  const pes = X.v().pesanan[0], m = X.v().menu.find((m) => m.id === pes.m), meja = D.c.findIndex((c, t) => c === '-' && D.lewat(t + W)), P = cari('P')
  for (const f of m.isi) {
    const { mentah, t } = langkah(f)
    await ambil(X, cari(mentah), (b) => b === mentah, `ambil ${mentah}`)
    for (const [b, alat] of t) {
      const u = cari(alat), h = alat === 'T' ? 'terpotong' : 'matang', n = X.evs.length
      await ambil(X, u, (b) => b === null, `${b} ke ${alat}`)
      if (alat === 'T') X.act({ a: 'kerja', p: u })
      await X.until((c) => c.evs.slice(n).some((e) => e.k === h && e.u === u), `${b} ${h}`)
      await ambil(X, u, (x) => typeof x === 'string' && x !== b, `hasil ${b}`)
    }
    // isian pertama dikumpulkan di piring di atas meja
    if (f === m.isi[0]) { await ambil(X, meja, (b) => b === null, 'taruh isian'); await ambil(X, P, (b) => b?.p?.length === 0, 'ambil piring'); await ambil(X, meja, (b) => b?.p?.[0] === f, 'tata di piring'); await ambil(X, meja, (b) => b === null, 'taruh piring') }
    else { await ke(X, meja); X.act({ a: 'ambil', p: meja }); await Y.until((c) => petak(c, meja)?.b?.p?.includes(f), `${f} di piring, terlihat teman`) }
  }
  await ambil(X, meja, (b) => b?.p?.length === m.isi.length, 'angkat piring lengkap')
  await ambil(X, cari('S'), (b) => b === null, 'sajikan')
  const s = await Y.ev('saji'); assert.deepEqual([s.id, s.m, s.uang], [X.st.me, m.id, m.harga])
  await Y.until((c) => c.v().disaji === 1 && c.v().uang >= m.harga, 'uang bertambah'); assert.equal(org(Y, X).jasa.saji, 1)
  // bahan dilempar: terlihat oleh teman, lalu mendarat
  await ambil(Y, cari('telur'), (b) => b === 'telur', 'ambil telur'); Y.act({ a: 'lempar', r: Math.PI })
  const l = await X.ev('lempar'); assert.deepEqual([l.id, l.b], [Y.st.me, 'telur']); assert.ok(l.ms > 0); await Y.until((c) => org(c, c).bawa === null, 'tangan kosong')
  // letak yang tidak masuk akal ditolak; kiriman aneh tidak merusak apa pun
  Y.act({ a: 'g', x: 11, z: 1 }); Y.act({ a: 'g', x: 1, z: 1 }); const k = await Y.ev('balik'); assert.ok(Number.isFinite(k.x) && Number.isFinite(k.z))
  for (const a of [{ a: 'ambil', p: 1e9 }, { a: 'ambil', p: -1 }, { a: 'ambil', n: 99999 }, { a: 'kerja' }, { a: 'g', x: 'a', z: null }, { a: 'lempar', r: 'x' }, { a: 'koki', k: 999 }, { a: 'sapa', n: -4 }, { a: {} }, {}]) Y.act(a)
  await X.ev('sapa', (e) => e.id === Y.st.me)
  // putus lalu tersambung lagi di tengah memasak
  Y.close(); await X.until((c) => org(c, Y).on === false, 'koki terputus')
  const Y2 = client(dc, 'Yudi', Y.token); await Y2.connect(); await Y2.until((c) => c.v()?.phase === 'main' && org(c, c).on, 'kembali ke dapur')
  const d = await Y2.ev('d'); assert.ok(d.j > 0)
  ok(`${m.nama} dimasak langkah demi langkah dan tersaji (Rp${s.uang} rb), lempar, kiriman aneh, sambung ulang`)
}

// ---------- Seruduk! ----------
console.log('Seruduk!')
{
  const { code: sc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(sc, 'Xena'), Y = client(sc, 'Yudi')
  await X.connect(); await Y.connect()
  await X.until((c) => c.st?.players.length === 2, '2 pemain seruduk')
  X.send({ t: 'pick', game: 'seruduk' })
  X.send({ t: 'settings', s: { arena: 'tatami', ronde: '3', item: '0', bantal: '0' } })
  await start(X); await X.until((c) => c.v()?.phase === 'hitung', 'hitungan'); const xena = (c) => c.v().players.find((p) => p.id === X.st.me)
  X.act({ a: 'k', n: 99 }); X.act({ a: 'k', n: 6 }); await Y.until((c) => c.v() && xena(c).kar === 6, 'karakter terlihat di layar lain')
  await Promise.all([X, Y].map((c) => c.until((c) => c.v()?.phase === 'main', 'ronde mulai', 8000)))
  const ke = (c) => X.v().players.findIndex((p) => p.id === c.st.me), b = (c) => { const s = X.evs.findLast((e) => e.k === 's').s, o = 5 + ke(c) * 21; return { x: s[o], z: s[o + 2], mode: s[o + 8], isi: s[o + 10] } }
  const nomor = new Map(), masuk = async (c, x, z, t, ms) => { for (const a = Date.now(); Date.now() - a < ms;) { const n = nomor.get(c) ?? 1; c.act({ a: 'g', n, p: [x, z, t, x, z, t] }); nomor.set(c, n + 2); await sleep(33) } }
  X.act({ a: 'k', n: 7 }); await Y.until((c) => xena(c).mau === 7 && xena(c).kar === 6, 'ganti karakter di tengah ronde menunggu ronde berikutnya')
  // arah dijepit: nilai ngawur tidak membuatnya lebih cepat dari jalan biasa
  const a = b(X), s = a.x > 0 ? -1 : 1; await masuk(X, s * 99, 0, 0, 400); const d = Math.abs(b(X).x - a.x); assert.ok(d > 0.5 && d < 3.2, `jalan ${d}`)
  const arah = (c, k) => { const q = b(c), r = Math.hypot(q.x, q.z) || 1; return [q.x / r * k, q.z / r * k] } // k -1: ke tengah, 1: ke tepi terdekat
  await masuk(X, ...arah(X, -1), 1, 500); assert.ok(b(X).mode === 1 && b(X).isi > 0.2, 'mengisi tenaga'); await masuk(X, 0, 0, 0, 100)
  const e = X.evs.findLast((e) => e.k === 's'); assert.ok(e.a[ke(X)] > 10, 'nomor masukan yang sudah dipakai dikirim balik')
  // Yudi berjalan lurus keluar arena: Xena menang ronde, sama di kedua layar
  await Promise.race([masuk(Y, ...arah(Y, 1), 0, 6000), Y.ev('ronde', undefined, 8000)])
  const [r1, r2] = await Promise.all([X.ev('ronde'), Y.ev('ronde')])
  assert.deepEqual([r1.juara, r2.juara], [[X.st.me], [X.st.me]]); await X.until((c) => c.v().players.find((p) => p.id === X.st.me).poin >= 3, 'poin bertahan')
  ok('bergerak, mengisi tenaga, jatuh sendiri, dan poin ronde sama di kedua layar')
  Y.close(); await X.until((c) => c.v().players.find((p) => p.id === Y.st.me).on === false, 'terputus')
  const Y2 = client(sc, 'Yudi', Y.token); await Y2.connect(); await Y2.ev('s'); ok('sambung ulang di tengah permainan')
  // bot menyelesaikan satu permainan penuh beregu
  X.send({ t: 'lobby' }); await X.until((c) => c.st.view === null, 'lobi')
  X.send({ t: 'bots', on: true, total: 8, level: 3 }); X.send({ t: 'settings', s: { arena: 'acak', teams: '2', item: '1', bantal: '1' } })
  await start(X); await X.until((c) => c.v()?.phase === 'main', 'main beregu', 8000); assert.ok(X.v().teams && X.v().players.length === 8)
  X.evs.length = 0; const h = await X.ev('ronde', undefined, 100000); assert.ok(h.juara.length); ok('8 pemain beregu dengan bot menyelesaikan satu ronde')
  X.close(); Y2.close()
}

// ---------- Mancing Mania ----------
console.log('Mancing Mania')
{
  const { D, IKAN, harga, lama, keDarat, keDermaga } = await import('../web/src/games/mancingTarung.js')
  const { code: pc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(pc, 'Xena'), Y = client(pc, 'Yudi')
  await X.connect(); await Y.connect(); await X.until((c) => c.st?.players.length === 2, '2 pemain mancing')
  X.send({ t: 'pick', game: 'mancing' }); X.send({ t: 'settings', s: { waktu: '5', cara: 'harga', modal: 'simpan' } })
  await start(X); await Promise.all([X, Y].map((c) => c.until((c) => c.v()?.phase === 'main', 'mulai mancing')))
  const l = D.lokasi[0], aku = (c, d = c) => d.v().players.find((p) => p.id === c.st.me)
  const air = (c) => { const p = aku(c); for (let r = 4; r < 11; r += 0.5) for (let a = 0; a < 6.3; a += 0.1) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (keDarat(l, x, z) > 1 && keDermaga(l, x, z) > 1) return { x, z } } assert.fail('tidak ada air di dekat tempat mulai') }
  const lempar = async (c) => { c.evs.length = 0; c.act({ a: 'l', ...air(c) }); await c.ev('lempar', (e) => e.id === c.st.me) }
  assert.deepEqual([X.v().saya.uang, X.v().saya.punya, Y.v().saya.uang], [0, [1, 1, 0, 1], 0])
  // letak ngawur ditolak, yang wajar terlihat di layar lain
  const p0 = aku(X); X.act({ a: 'g', x: 500, z: 500, r: 0, l: 0, o: X.v().saya.lompat }); X.act({ a: 'g', x: p0.x + 0.2, z: p0.z, r: 1, l: 1, o: X.v().saya.lompat })
  const g = await Y.ev('p', (e) => e.a.some((q) => q[0] === X.st.me)); assert.ok(Math.abs(g.a.find((q) => q[0] === X.st.me)[1] - p0.x - 0.2) < 0.05, 'letak pemain lain')
  // menarik sebelum digigit: ikannya kabur
  await lempar(X); await Y.ev('lempar', (e) => e.id === X.st.me); X.act({ a: 't' }); assert.equal((await X.ev('usai')).h, 'kecepatan')
  // mengaku dapat terlalu cepat ditolak, lalu menarik sungguhan sampai dapat
  await lempar(X); let f = await X.ev('gigit', undefined, 25000); X.act({ a: 't' }); await X.ev('tarik'); X.act({ a: 's', ok: true }); assert.equal((await X.ev('usai')).h, 'lepas', 'dapat seketika ditolak')
  await lempar(X); f = await X.ev('gigit', undefined, 25000); X.act({ a: 't' }); await Y.ev('tarik', (e) => e.id === X.st.me); await sleep(lama(IKAN[f.f].tier) * 700); Y.evs.length = 0; X.act({ a: 's', ok: true })
  const d = await Y.ev('dapat'), ikan = IKAN[d.f]; assert.deepEqual([d.id, d.f, d.kg, d.h], [X.st.me, f.f, f.kg, harga(ikan.tier, f.kg)], 'harga server sama dengan rumus browser'); assert.ok(f.kg >= ikan.min && f.kg <= ikan.max)
  await X.until((c) => c.v().saya.uang === d.h && c.v().saya.buku[d.f][0] === 1, 'uang dan buku ikan'); await Y.until(() => aku(X, Y).nilai === d.h, 'nilai terlihat di layar lain')
  ok(`lempar, gigitan, tarikan, dan tangkapan terlihat di kedua layar (${ikan.nama} ${d.kg} kg, Rp${d.h} rb)`)
  // toko: yang terlalu mahal, belum dimiliki, atau tidak ada ditolak
  for (const o of [{ a: 'beli', j: 0, i: 15 }, { a: 'beli', j: 9, i: 0 }, { a: 'pakai', j: 0, i: 15 }, { a: 'pergi', i: 7 }, { a: 'n' }, { a: 'beli', j: 1 }]) X.act(o)
  X.act({ a: 'topi', i: 6 }); await Y.until(() => aku(X, Y).topi === 6, 'topi baru terlihat'); assert.deepEqual([X.v().saya.uang, X.v().saya.punya, aku(X).naik, aku(X).lok], [d.h, [1, 1, 0, 1], false, 0])
  // tabungan: sambung ulang, lalu permainan baru dengan dan tanpa tabungan
  X.close(); await Y.until(() => aku(X, Y).on === false, 'terputus'); const X2 = client(pc, 'Xena', X.token); await X2.connect(); await X2.until((c) => c.v()?.saya?.uang === d.h, 'uang setelah sambung ulang')
  const tuan = [X2, Y].find((c) => c.st.me === c.st.host) ?? X2
  const ulang = async (modal) => { tuan.send({ t: 'lobby' }); await X2.until((c) => c.st.view === null, 'lobi'); tuan.send({ t: 'settings', s: { modal } }); await start(tuan); await X2.until((c) => c.v()?.phase === 'main', 'main lagi') }
  await ulang('nol'); assert.deepEqual([X2.v().saya.uang, aku(X2).topi === 6], [0, false]); await ulang('simpan'); assert.equal(X2.v().saya.uang, d.h, 'uang tersimpan antarpermainan'); assert.ok(X2.v().saya.buku[d.f]); assert.equal(aku(X2).nilai, 0)
  ok('toko menolak yang tidak sah, sambung ulang, dan tabungan tetap ada di permainan berikutnya')
  tuan.send({ t: 'lobby' }); await X2.until((c) => c.st.view === null, 'lobi'); tuan.send({ t: 'bots', on: true, total: 8, level: 3 }); await start(tuan); await X2.until((c) => c.v()?.players.length === 8, '8 pemain'); X2.evs.length = 0
  const b = await X2.ev('dapat', undefined, 60000); assert.ok(aku({ st: { me: b.id } }, X2)); ok('bot ikut memancing')
  X2.close(); Y.close()
}

// ---------- Tarkam ----------
console.log('Tarkam')
{
  const { code: kc } = await fetch(`${BASE}/api/party`, { method: 'POST' }).then((r) => r.json())
  const X = client(kc, 'Xena'), Y = client(kc, 'Yudi'); await X.connect(); await Y.connect(); await X.until((c) => c.st?.players.length === 2, '2 pemain tarkam')
  X.send({ t: 'pick', game: 'tarkam' }); X.send({ t: 'settings', s: { lapangan: 'stadion', menit: '2', per: '5', teams: '0', format: 'gugur' } })
  await start(X); await Promise.all([X, Y].map((c) => c.until((c) => c.v()?.phase === 'pilih', 'pilih klub')))
  const pes = (c, o = c) => c.v().peserta.find((p) => p.orang.includes(o.st.me)); assert.deepEqual([X.v().mode, X.v().peserta.length], ['satu', 2])
  // klub lawan tidak bisa diambil; klub kosong langsung terlihat di layar lain
  const bebas = [0, 1, 2, 3].find((k) => X.v().peserta.every((p) => p.klub !== k)); X.act({ a: 'k', n: pes(X, Y).klub }); X.act({ a: 'k', n: 99 }); X.act({ a: 'k', n: bebas }); await Y.until((c) => pes(c, X).klub === bebas, 'klub terlihat di layar lain')
  X.act({ a: 's' }); Y.act({ a: 's' }); await Promise.all([X, Y].map((c) => c.until((c) => c.v().phase === 'main', 'laga mulai', 4000)))
  const slot = (c) => c.v().laga[0].orang.findIndex(([id]) => id === c.st.me), kabar = (c) => c.evs.findLast((e) => e.k === 's'), bola = (c) => { const s = kabar(c).s, k = s[34 + 10 * 14 + slot(c) * 8]; return { k, x: s[34 + k * 14], z: s[34 + k * 14 + 1] } }
  await Promise.all([X.ev('s'), Y.ev('s')]); const nomor = new Map(), masuk = async (c, x, z, t, ms) => { for (const a = Date.now(); Date.now() - a < ms;) { const n = nomor.get(c) ?? 1; c.act({ a: 'g', n, p: [x, z, t, x, z, t] }); nomor.set(c, n + 2); await sleep(33) } }
  for (const a = Date.now(); kabar(X).s[1] !== 1 && Date.now() - a < 8000;) await sleep(100) // peluit sepak mula
  // yang mengambil sepak mula mengoper; sesudahnya bola berjalan di kedua layar, dan nomor masukan dikirim balik
  await Promise.all([X, Y].map((c) => masuk(c, slot(c) ? 1 : -1, 0.3, 2, 300))); await Promise.all([X, Y].map((c) => masuk(c, 0, 0, 0, 500)))
  for (const a = Date.now(); kabar(Y).s[1] !== 2 && Date.now() - a < 6000;) await sleep(100); assert.equal(kabar(Y).s[1], 2, 'bola bergulir'); assert.ok(kabar(X).a[slot(X)] > 8, 'nomor masukan dikirim balik')
  const a = bola(X); await masuk(X, 0, a.z > 0 ? -99 : 99, 1, 700); const b = bola(X); if (a.k === b.k) assert.ok(Math.abs(b.z - a.z) > 60 && Math.hypot(b.x - a.x, b.z - a.z) < 800, `lari ${b.z - a.z} cm`)
  const [s1, s2] = [kabar(X), kabar(Y)]; assert.equal(s1.s.length, 34 + 10 * 14 + 2 * 8); assert.deepEqual([s2.m, s2.r], [0, 0]); ok('pilih klub, siap, sepak mula, lari, dan keadaan laga sampai ke kedua layar')
  // penonton dari luar mendapat gerakan laganya setelah mendaftar
  const Z = client(kc, 'Zaki'); await Z.connect(); await Z.until((c) => c.v()?.phase === 'main', 'penonton melihat laga'); Z.act({ a: 't', n: 0 }); assert.equal((await Z.ev('s')).s.length, s1.s.length)
  Y.close(); await X.until((c) => c.v().players.find((p) => p.id === Y.st.me).on === false, 'terputus'); const Y2 = client(kc, 'Yudi', Y.token); await Y2.connect(); await Y2.ev('s'); ok('penonton mendapat siaran, dan pemain yang terputus tersambung lagi di tengah laga')
  // bertiga: turnamen empat klub dengan satu klub komputer; liga: tiap pekan satu laga dan satu yang menonton
  X.send({ t: 'lobby' }); await X.until((c) => c.st.view === null, 'lobi'); await start(X); await X.until((c) => c.v()?.phase === 'pilih', 'turnamen'); assert.deepEqual([X.v().mode, X.v().peserta.length, X.v().total, X.v().depan.length, X.v().peserta.filter((p) => p.komputer).length], ['gugur', 4, 2, 2, 1])
  for (const c of [X, Y2, Z]) c.act({ a: 's' }); await X.until((c) => c.v().phase === 'main' && c.v().laga.length === 2, 'dua laga berjalan bersama', 4000); await X.ev('s')
  X.send({ t: 'lobby' }); await X.until((c) => c.st.view === null, 'lobi'); X.send({ t: 'settings', s: { teams: '2' } }); X.send({ t: 'bots', on: true, total: 8, level: 3 }); await start(X); await X.until((c) => c.v()?.mode === 'bareng', 'main bareng'); for (const c of [X, Y2, Z]) c.act({ a: 's' })
  await X.until((c) => c.v().phase === 'main' && c.v().laga[0].orang.length === 3, 'satu laga berisi semua orang', 4000); assert.equal(new Set(X.v().laga[0].orang.map((o) => o[0])).size, 3); ok('bertiga menjadi turnamen empat klub, dan main bareng menaruh semua orang di satu laga')
  for (const c of [X, Y2, Z]) c.close()
}

// ---------- tipe party, PIN, maks orang, daftar & main cepat ----------
// hanya di server lokal: party publik uji tidak boleh muncul di daftar beranda server sungguhan
if (/127\.0\.0\.1|localhost/.test(BASE)) {
  console.log('Party publik / PIN')
  const post = (url, body) => fetch(`${BASE}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  assert.equal((await post('/api/party', { vis: 'locked', pin: '12' })).status, 400, 'PIN pendek ditolak')
  const L = (await (await post('/api/party', { vis: 'locked', pin: '4821', cap: 3, game: 'habis' })).json()).code
  assert.equal((await fetch(`${BASE}/api/party/${L}`).then((r) => r.json())).locked, true)
  const lh = client(L, 'Kunci', tok(), '4821')
  await lh.connect()
  await lh.until((c) => c.st?.game === 'habis', 'game awal dari pengaturan party')
  assert.equal(lh.st.party.pin, '4821', 'host melihat PIN')
  const listed = (await fetch(`${BASE}/api/parties`).then((r) => r.json())).find((p) => p.code === L)
  assert.ok(listed && listed.locked && listed.cap === 3 && !('pin' in listed), 'tampil di daftar, terkunci, tanpa PIN')
  const fatalOf = async (c) => { await c.connect().catch(() => {}); return (await c.until((x) => x.evs.find((e) => e.t === 'error' && e.fatal), 'ditolak')) }
  assert.ok((await fatalOf(client(L, 'Tanpa PIN'))).pin, 'tanpa PIN ditolak')
  assert.equal((await fatalOf(client(L, 'Salah', tok(), '0000'))).msg, 'PIN salah')
  const lb = client(L, 'Benar', tok(), '4821'); await lb.connect()
  await lb.until((c) => c.st?.party && c.st.party.pin === null, 'pemain biasa tidak melihat PIN')
  const lc = client(L, 'Ketiga', tok(), '4821'); await lc.connect(); await lc.until((c) => c.st, 'masuk')
  assert.equal((await fatalOf(client(L, 'Keempat', tok(), '4821'))).msg, 'Party penuh')
  await lb.until((c) => true, '')
  assert.ok(!(await fetch(`${BASE}/api/parties`).then((r) => r.json())).some((p) => p.code === L), 'party penuh tidak tampil')
  // reconnect pemain lama tanpa PIN tetap boleh
  lb.close(); await sleep(200)
  const lb2 = client(L, 'Benar', lb.token); await lb2.connect(); await lb2.until((c) => c.st, 'sambung ulang tanpa PIN')
  // host mengubah jadi privat -> hilang dari daftar
  lh.send({ t: 'party', vis: 'private', cap: 15 })
  await lh.until((c) => c.st.party.vis === 'private', 'jadi privat')
  assert.ok(!(await fetch(`${BASE}/api/parties`).then((r) => r.json())).some((p) => p.code === L), 'privat tidak tampil')
  ok('party terkunci: PIN wajib untuk pemain baru, maks orang dipatuhi, host bisa ganti ke privat')
  // main cepat: membuat party publik baru, lalu orang berikutnya diarahkan ke party yang sama
  const q1 = await (await post('/api/quick', { game: 'tangga' })).json()
  assert.equal(q1.created, true)
  const qh = client(q1.code, 'Cepat1'); await qh.connect(); await qh.until((c) => c.st?.game === 'tangga', 'party main cepat siap')
  const q2 = await (await post('/api/quick', { game: 'tangga' })).json()
  assert.deepEqual([q2.code, q2.created], [q1.code, false], 'main cepat menemukan party yang menunggu')
  assert.ok((await fetch(`${BASE}/api/parties`).then((r) => r.json())).some((p) => p.code === q1.code && !p.playing && !p.locked))
  ok('main cepat: dibuatkan party publik, pemain berikutnya masuk ke party yang sama')
  // tanpa body tetap privat (skrip lama)
  const P0 = (await (await fetch(`${BASE}/api/party`, { method: 'POST' })).json()).code
  const p0 = client(P0, 'Privat'); await p0.connect(); await p0.until((c) => c.st, 'masuk')
  assert.equal(p0.st.party.vis, 'private')
  assert.ok(!(await fetch(`${BASE}/api/parties`).then((r) => r.json())).some((p) => p.code === P0))
  ok('party tanpa pengaturan = privat dan tidak tampil di daftar')
  for (const c of [lh, lc, lb2, qh, p0]) c.close()

  // lebih banyak orang dari kursi game: Tangga Kartu maks 6, party berisi 8
  console.log('Penonton (8 orang, game maks 6)')
  const SP = (await (await post('/api/party', { vis: 'private', cap: 15, game: 'tangga' })).json()).code
  const crowd = []
  for (let k = 0; k < 8; k++) {
    const c = client(SP, `Orang${k}`)
    await c.connect()
    await c.until((x) => x.st && (k === 0 || x.st.ready.includes(x.st.me)), 'masuk & siap berurutan')
    crowd.push(c)
  }
  const sh = crowd[0], idOf = (k) => crowd[k].st.me
  await sh.until((c) => c.st.lineup?.play.length === 6 && c.st.lineup.watch.length === 2, 'susunan 6 main, 2 nonton')
  assert.deepEqual(sh.st.lineup.watch, [idOf(6), idOf(7)], 'yang siap paling akhir menonton')
  // host memaksa Orang2 menonton -> Orang6 naik
  sh.send({ t: 'seat', id: idOf(2), play: false })
  await sh.until((c) => c.st.lineup.watch.includes(idOf(2)) && c.st.lineup.play.includes(idOf(6)), 'pilihan host')
  sh.send({ t: 'seat', id: idOf(2), play: null })
  await sh.until((c) => !c.st.lineup.watch.includes(idOf(2)), 'kembali otomatis')
  // Orang3 batal siap: masih 6 yang siap (host + 1,2,4,5,6), Orang3 & Orang7 menonton, game bisa dimulai
  crowd[3].autoReady = false
  crowd[3].send({ t: 'ready', on: false })
  await sh.until((c) => c.st.lineup.watch.includes(idOf(3)), 'yang tidak siap menonton')
  sh.send({ t: 'start' })
  await sh.until((c) => c.st.view && c.st.in_game?.length === 6, 'game mulai dengan 6 pemain')
  assert.ok(!sh.st.in_game.includes(idOf(3)) && !sh.st.in_game.includes(idOf(7)))
  await crowd[7].until((c) => c.v() && !c.v().hand, 'penonton melihat meja tanpa kartu')
  ok('orang lebih banyak dari kursi: yang siap duluan main, sisanya menonton; host bisa memindahkan')
  // game berikutnya: penonton tadi didahulukan
  crowd.forEach((c) => (c.autoReady = false)) // urutan siap diatur manual
  sh.send({ t: 'lobby' })
  await sh.until((c) => c.st.view === null, 'lobby')
  for (const k of [1, 2, 4, 5, 6, 7, 3]) { crowd[k].send({ t: 'ready', on: true }); await sleep(60) }
  await sh.until((c) => c.st.lineup.play.includes(idOf(3)) && c.st.lineup.play.includes(idOf(7)), 'penonton didahulukan')
  assert.deepEqual(sh.st.lineup.play.slice(0, 3), [idOf(0), idOf(7), idOf(3)], 'host, lalu penonton game lalu (urut siap)')
  ok(`game berikutnya penonton didahulukan: ${sh.st.lineup.watch.length} orang yang tadi main gantian menonton`)
  crowd.forEach((c) => c.close())
}

// ---------- kick ----------
await D.until((c) => c.st, 'D menerima status')
A.send({ t: 'kick', id: D.st.me })
await D.until((c) => c.kicked, 'D dikeluarkan')
const D2 = client(code, 'Dodi', D.token)
await D2.connect().catch(() => {})
await D2.until((c) => c.kicked || !c.open, 'D ditolak masuk lagi')
await A.until((c) => !c.st.players.some((p) => p.name === 'Dodi'), 'Dodi hilang dari daftar')
ok('kick + token yang di-kick tidak bisa masuk lagi')

// pindah host otomatis kalau host pergi
A.close()
await B2.until((c) => c.st.host !== A.st.me, 'host pindah', 30000)
ok(`host pindah ke ${byId([B2, C], B2.st.host)?.name} setelah host lama offline`)

console.log('\nSEMUA UJI LULUS ✅')
process.exit(0)
