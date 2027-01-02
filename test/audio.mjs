// node test/audio.mjs : cocokkan tabel suara dengan berkas mp3 dan pemanggilnya (butuh ffprobe)
import assert from 'node:assert'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const web = new URL('../web/src/', import.meta.url), read = (f) => readFileSync(new URL(f, web), 'utf8')
const list = (d) => readdirSync(new URL(d, web)).filter((f) => f.endsWith('.svelte')).map((f) => d + f)
const dur = (u) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', fileURLToPath(u)])
const names = (js, k, re) => [...js.split(`const ${k} = {`)[1].split('\n}')[0].split(k === 'SONGS' ? '}' : '\n}')[0].matchAll(re)]

function check(js, folder, ids, calls, extra = []) {
  const dir = new URL(folder, web), has = (k) => existsSync(new URL(k + '.mp3', dir))
  const loops = names(js, 'SONGS', /(\w+): ([\d.]+)/g).map((m) => ['m-' + m[1], +m[2]]).concat(extra)
  // loop harus muat di berkas berikut bantalan 0,1 dtk di kedua ujung, kalau tidak sambungannya terdengar
  for (const [k, d] of loops) { const x = dur(new URL(k + '.mp3', dir)) - d; assert(x > 0.19 && x < 0.4, `${k}: sisa ${x}`) }
  for (const id of ids) assert(loops.some(([k]) => k === 'm-' + id), `lagu ${id}`)
  const fx = names(js, 'SFX', /(\w+): \[[\d.]+, \d+(?:, (\d))?\]/g).map((m) => [m[1], +(m[2] ?? 1)])
  const files = fx.flatMap(([k, n]) => (n > 1 ? Array.from({ length: n }, (_, i) => k + (i + 1)) : [k]))
  for (const f of files) assert(has(f), f)
  for (const [src, re] of calls) for (const c of src.matchAll(re)) for (const m of c[1].matchAll(/(?:^|[?:] )'(\w+)'/g)) assert(fx.some(([k]) => k === m[1]), `efek ${m[1]}`)
  for (const f of readdirSync(dir)) if (f.endsWith('.mp3')) assert([...files, ...loops.map(([k]) => k)].includes(f.slice(0, -4)), `tak terpakai: ${f}`)
  console.log('ok', folder, loops.length, 'loop,', fx.length, 'efek')
}
const pages = [...list('games/'), ...list('lib/'), 'Party.svelte', 'Home.svelte'].map(read)
const games = [...read('Party.svelte').split('const VIEWS = {')[1].split('}')[0].matchAll(/(\w+):/g)].map((m) => m[1])
assert.equal(games.length, 32)
check(read('lib/sound.svelte.js'), 'assets/audio/', ['lobby', ...games.filter((g) => !['kart', 'gundu', 'mahyong', 'biliar', 'hoki', 'bowling', 'dapur', 'seruduk', 'mancing', 'tarkam'].includes(g))], [...pages.map((p) => [p, /(?<![k\w])sfx\((.*?)\)/g]), [read('games/bluffEngine.js'), /sfx\?\.\((.*?)\)/g]])
// tiap lintasan meminjam salah satu lagu balapan, punya tema gambar, dan tercantum di pilihan lobi
const tdir = new URL('../src/games/kart_tracks/', import.meta.url), specs = readdirSync(tdir).map((f) => JSON.parse(readFileSync(new URL(f, tdir), 'utf8')))
const rs = readFileSync(new URL('../src/games/kart.rs', import.meta.url), 'utf8').split('lintasan!(')[1].split(')')[0].trim().split(/\s+/)
const cat = [...read('lib/catalog.js').split("{ k: 'track'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(1).map((m) => m[1] + m[2])
assert.deepEqual([...rs].sort(), specs.map((t) => t.id).sort())
assert.deepEqual(cat.sort(), specs.map((t) => t.id + t.name).sort())
for (const id of rs) assert(new RegExp(`(^  |, )${id}(,|: \\{)`, 'm').test(read('games/kartThemes.js').split('THEMES = {')[1]), `tema ${id}`)
const tracks = [...new Set(specs.map((t) => t.song))]
check(read('games/kartSound.js'), 'assets/kart/audio/', tracks, pages.map((p) => [p, /ksfx\((.*?)\)/g]), [['e1', 4], ['e2', 4], ['e3', 4]])
// Bola Hamster: lagu dipinjam dari Kubiku Kart; tiap papan punya tema dan nomor urut; wasm harus sebaru fisikanya
const { sidik, tersimpan } = await import('../web/wasm/build.mjs')
assert.equal(sidik(), tersimpan(), 'gundu.wasm usang: jalankan node web/wasm/build.mjs')
const pdir = new URL('../src/games/gundu_peta/', import.meta.url), papan = readdirSync(pdir).map((f) => [f, JSON.parse(readFileSync(new URL(f, pdir), 'utf8'))])
const tema = read('games/gunduTema.js').split('TEMA = {')[1].split('\n}')[0]
for (const [f, m] of papan) { assert.equal(f, m.id + '.json'); assert(new RegExp(`^  ${m.theme}: `, 'm').test(tema), `tema ${m.theme}`); assert(m.name.length <= 22 && m.desc.length <= 90, `teks ${f}`) }
for (const [, l] of tema.matchAll(/song: '(\w+)'/g)) assert(tracks.includes(l), `lagu ${l}`)
for (const t of [1, 2, 3]) assert.deepEqual(papan.filter(([, m]) => m.tier === t).map(([, m]) => m.no).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], `nomor papan tingkat ${t}`)
const gjs = read('games/gunduSound.js')
for (const f of readdirSync(new URL('assets/gundu/audio/', web))) if (f.endsWith('.mp3')) assert(new RegExp(`\\b${f.slice(0, -4)}\\b`).test(gjs), `tak terpakai: gundu/${f}`)
console.log('ok gundu', papan.length, 'papan')
// Golf Bersama: tiap lubang punya lapangan yang bertema dan tercantum di lobi
const gdir = new URL('../src/games/golf_peta/', import.meta.url), lubang = readdirSync(gdir).map((f) => [f, JSON.parse(readFileSync(new URL(f, gdir), 'utf8'))])
const { LAPANGAN } = await import('../web/src/games/golfTema.js')
const pilih = [...read('lib/catalog.js').split("{ k: 'course'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(2).map((m) => m[1] + m[2])
assert.deepEqual(pilih, Object.entries(LAPANGAN).map(([k, l]) => k + l.nama))
for (const [f, m] of lubang) { assert.equal(f, m.id + '.json'); assert(LAPANGAN[m.theme] && m.id.startsWith(m.theme + '-'), `lapangan ${f}`); assert(m.name.length <= 22 && m.desc.length <= 90, `teks ${f}`) }
for (const k in LAPANGAN) assert.equal(lubang.filter(([, m]) => m.theme === k).length, 10, `jumlah lubang ${k}`)
assert.equal(new Set(lubang.map(([, m]) => m.name)).size, lubang.length, 'nama lubang kembar')
console.log('ok golf', lubang.length, 'lubang')
// Mahyong: dua lagu meja bergantian; efek dipanggil dari mesin (sfx, bunyi, tiba) dan dari halamannya
const mj = read('games/mahyongEngine.js')
check(read('games/mahyongSound.js'), 'assets/mahyong/audio/', ['meja1', 'meja2'], [[read('games/Mahyong.svelte'), /msfx\((.*?)\)/g], [mj, /sfx\?\.\((.*?)\)/g], [mj.replace(/(?:bunyi|tiba): ('\w+')/g, 'EF($1)'), /EF\((.*?)\)/g]])
// Biliar: dua lagu kedai bergantian tiap ronde
check(read('games/biliarSound.js'), 'assets/biliar/audio/', ['kedai1', 'kedai2'], [[read('games/Biliar.svelte'), /bsfx\((.*?)\)/g], [read('games/biliarEngine.js'), /sfx\?\.\((.*?)\)/g]])
// Bowling: dua lagu bergantian; daftar arena di lobi dan jumlah yang disebut di teksnya harus sama dengan isinya
check(read('games/bowlingSound.js'), 'assets/bowling/audio/', ['strike1', 'strike2'], [[read('games/Bowling.svelte'), /wsfx\((.*?)\)/g], [read('games/bowlingEngine.js'), /sfx\?\.\((.*?)\)/g]], [['deru', 0.95]])
const bk = read('lib/catalog.js').split('\n  bowling: {')[1].split('\n  },')[0], bola = [...read('games/bowlingBola.js').split('BOLA = {')[1].split('\n}')[0].matchAll(/^  (\w+): \[/gm)].length
const arena = [...read('games/bowlingArena.js').split('ARENA = {')[1].split('\n}')[0].matchAll(/^  (\w+): \{\s+nama: '([^']+)'/gm)].map((m) => m[1] + m[2])
assert.deepEqual([...bk.split("{ k: 'arena'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(1).map((m) => m[1] + m[2]), arena)
assert(bk.includes(`${bola} desain bola dan ${arena.length} arena`), `teks bowling: ${bola} bola, ${arena.length} arena`)
console.log('ok bowling', bola, 'bola', arena.length, 'arena')
// Air Hockey: semua suara dipinjam dari game lain
const hs = read('games/hokiSound.js'), hfx = hs.split('const SFX = {')[1].split('\n}')[0], hnama = [...hfx.matchAll(/(\w+): \[/g)].map((m) => m[1])
for (const [, d, f] of hfx.matchAll(/'(\w+)\/(\w+)'/g)) assert(existsSync(new URL(`assets/${d}/audio/${f}.mp3`, web)), `hoki ${d}/${f}`)
for (const [src, re] of [[read('games/Hoki.svelte'), /hsfx\((.*?)\)/g], [read('games/hokiEngine.js'), /sfx\?\.\((.*?)\)/g]]) for (const c of src.matchAll(re)) for (const m of c[1].matchAll(/(?:^|[?:] )'(\w+)'/g)) assert(hnama.includes(m[1]), `efek hoki ${m[1]}`)
assert(tracks.includes(hs.match(/kartMusic\('(\w+)'\)/)[1]))
console.log('ok hoki', hnama.length, 'efek pinjaman')
// Dapur: rekaman sendiri ditambah pinjaman dari kart; daftar dapur di lobi, model bahan, dan tema harus lengkap
const ds = read('games/dapurSound.js'), dfx = ds.split('const SFX = {')[1].split('\n}')[0], dnama = [...dfx.matchAll(/(\w+): \[/g)].map((m) => m[1]), dpakai = new Set()
for (const [, isi] of dfx.matchAll(/\[[\d.]+, \d+((?:, '[\w/]+')+)\]/g)) for (const [, f] of isi.matchAll(/'([\w/]+)'/g)) {
  const [a, b] = f.includes('/') ? f.split('/') : ['dapur', f]
  assert(existsSync(new URL(`assets/${a}/audio/${b}.mp3`, web)), `dapur ${f}`); if (a === 'dapur') dpakai.add(b); else assert(new RegExp(`[{,]${b}[,}]`).test(ds.split('const url')[1].split('\n')[0]), `pinjaman ${f} tidak dimuat`)
}
for (const k of ['SONGS', 'LOOP']) for (const [, n, d] of ds.split(`const ${k} = {`)[1].split('}')[0].matchAll(/(\w+): ([\d.]+)/g)) { const f = (k === 'SONGS' ? 'm-' : '') + n, x = dur(new URL(`assets/dapur/audio/${f}.mp3`, web)) - d; assert(x > 0.19 && x < 0.4, `${f}: sisa ${x}`); dpakai.add(f) }
for (const f of readdirSync(new URL('assets/dapur/audio/', web))) if (f.endsWith('.mp3')) assert(dpakai.has(f.slice(0, -4)), `tak terpakai: dapur/${f}`)
for (const [src, re] of [[read('games/Dapur.svelte'), /dsfx\((.*?)\)/g], [read('games/dapurEngine.js'), /sfx\?*\.?\((.*?)\)/g]]) for (const c of src.matchAll(re)) for (const m of c[1].matchAll(/(?:^|[?:] )'(\w+)'/g)) assert(dnama.includes(m[1]), `efek dapur ${m[1]}`)
const dpeta = readFileSync(new URL('../src/games/dapur_peta.rs', import.meta.url), 'utf8'), dapur = [...dpeta.matchAll(/^\s+id: "(\w+)", nama: "([^"]+)"/gm)].map((m) => m[1] + m[2])
const dk = read('lib/catalog.js').split('\n  dapur: {')[1].split('\n  },')[0]
assert.deepEqual([...dk.split("{ k: 'dapur'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(1).map((m) => m[1] + m[2]).sort(), [...dapur].sort())
assert(dk.includes(`Ada ${dapur.length} dapur`), 'jumlah dapur di teks')
console.log('ok dapur', dapur.length, 'dapur', dnama.length, 'efek')
// Seruduk!: suara pinjaman, wasm sebaru fisikanya, dan urutan arena yang sama di server, tampilan, lagu, dan lobi
assert.equal(sidik('seruduk'), tersimpan('seruduk'), 'seruduk.wasm usang: jalankan node web/wasm/build.mjs seruduk')
const ss = read('games/serudukSound.js'), sfx2 = ss.split('const SFX = {')[1].split('\n}')[0], snama = [...sfx2.matchAll(/(\w+): \[/g)].map((m) => m[1]), sglob = ss.split('const url')[1].split('\n')[0]
for (const [, d, f] of sfx2.matchAll(/'(\w+)\/(\w+)'/g)) { assert(existsSync(new URL(`assets/${d}/audio/${f}.mp3`, web)), `seruduk ${d}/${f}`); assert(new RegExp(`${d}/audio/\\{[^}]*\\b${f}\\b`).test(sglob), `seruduk ${f} tidak dimuat`) }
for (const [src, re] of [[read('games/Seruduk.svelte'), /rsfx\((.*?)\)/g], [read('games/serudukEngine.js'), /sfx\?\.\((.*?)\)/g]]) for (const c of src.matchAll(re)) for (const m of c[1].matchAll(/(?:^|[?:] )'(\w+)'/g)) assert(snama.includes(m[1]), `efek seruduk ${m[1]}`)
const sarena = [...readFileSync(new URL('../src/games/seruduk_fisika.rs', import.meta.url), 'utf8').split(/ARENA: \[&str; \d+\] = \[/)[1].split(']')[0].matchAll(/"(\w+)"/g)].map((m) => m[1]), stema = [...read('games/serudukArena.js').split('TEMA = [')[1].matchAll(/^  \{ nama: '([^']+)'/gm)].map((m) => m[1])
assert.deepEqual([...read('lib/catalog.js').split('\n  seruduk: {')[1].split("{ k: 'arena'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(1).map((m) => m[1] + m[2]), sarena.map((a, i) => a + stema[i]))
const slagu = [...ss.split('LAGU = [')[1].split(']')[0].matchAll(/'(\w+)'/g)].map((m) => m[1]); assert(slagu.length === sarena.length && slagu.every((l) => tracks.includes(l)))
console.log('ok seruduk', snama.length, 'efek pinjaman,', sarena.length, 'arena')
// Mancing Mania: suara pinjaman, dan jumlah lokasi yang sama di data, tampilan, lagu, warna peta, serta teks lobi
const ms = read('games/mancingSound.js'), mfx = ms.split('const SFX = {')[1].split('\n}')[0], mnama = [...mfx.matchAll(/(\w+): \[/g)].map((m) => m[1]), mglob = ms.split('const url')[1].split('\n')[0], mpakai = new Set()
for (const [, d, f] of mfx.matchAll(/'(\w+)\/(\w+)'/g)) { assert(existsSync(new URL(`assets/${d}/audio/${f}.mp3`, web)), `mancing ${d}/${f}`); assert(new RegExp(`${d}/audio/\\{[^}]*\\b${f}\\b`).test(mglob), `mancing ${f} tidak dimuat`) }
for (const [src, re] of [[read('games/Mancing.svelte'), /msfx\((.*?)\)(?:,|;| |\n|$)/g], [read('games/mancingEngine.js'), /cb\.sfx\((.*?)\)(?:,|;| |\n|$)/g]]) for (const c of src.matchAll(re)) for (const m of c[1].matchAll(/(?:^|[?:] )'(\w+)'/g)) { assert(mnama.includes(m[1]), `efek mancing ${m[1]}`); mpakai.add(m[1]) }
const md = JSON.parse(read('games/mancing.json')), mlagu = ms.split('LAGU = [')[1].split('] //')[0], mk = read('lib/catalog.js').split('\n  mancing: {')[1].split('\n  },')[0]
assert.equal(read('games/mancingLokasi.js').split('export const TEMA = [')[1].split('\n]')[0].match(/^  \{ nama: /gm).length, md.lokasi.length); assert.equal(read('games/Mancing.svelte').split('LANGIT = [')[1].split(']]')[0].split('[').length - 1, md.lokasi.length)
assert.equal(mlagu.split(', ').length, md.lokasi.length); for (const [, l] of mlagu.matchAll(/'(\w+)'/g)) assert(tracks.includes(l), `lagu mancing ${l}`)
assert(mk.includes(`${md.lokasi.reduce((n, l) => n + l.ikan.length, 0)} jenis ikan dalam ${md.tier.length} tingkat`), 'jumlah ikan di teks lobi')
for (const n of mnama) assert(mpakai.has(n) || read('games/mancingEngine.js').includes(`'${n}'`), `efek mancing ${n} tak terpakai`)
console.log('ok mancing', mnama.length, 'efek pinjaman')
// Tarkam: rekaman sendiri, wasm sebaru fisikanya, dan urutan klub serta lapangan yang sama di server, tampilan, dan lobi
assert.equal(sidik('tarkam'), tersimpan('tarkam'), 'tarkam.wasm usang: jalankan node web/wasm/build.mjs tarkam')
const te = read('games/tarkamEngine.js'), ts = read('games/tarkamSound.js'), tf = readFileSync(new URL('../src/games/tarkam_fisika.rs', import.meta.url), 'utf8'), tl = read('games/tarkamLapangan.js'), tk = read('lib/catalog.js').split('\n  tarkam: {')[1].split('\n  },')[0]
check(ts, 'assets/tarkam/audio/', ['tema', 'laga1', 'laga2'], [[read('games/Tarkam.svelte'), /ksfxTarkam\((.*?)\)/g], [te, /(?:sfx\?\.|\bf)\((.*?)\)/g]], [['penonton', 18], ['drum', 8.7273]])
const tkredit = read('assets/tarkam/audio/CREDITS.md'); for (const f of readdirSync(new URL('assets/tarkam/audio/', web))) if (f.endsWith('.mp3')) assert(tkredit.includes(f), `sumber ${f} belum dicatat`)
for (const n of names(ts, 'SFX', /(\w+): \[/g).map((m) => m[1])) assert((te + read('games/Tarkam.svelte')).includes(`'${n}'`), `efek tarkam ${n} tak terpakai`)
const tlap = [...tf.split('LAPANGAN: [Lap; 8]')[1].split('\n];')[0].matchAll(/id: "(\w+)"/g)].map((m) => m[1]), ttema = [...tl.split('TEMA = [')[1].split('\n]')[0].matchAll(/^  \{ nama: '([^']+)'/gm)].map((m) => m[1])
assert.equal(tlap.length, 8); assert.deepEqual([...tk.split("{ k: 'lapangan'")[1].split('\n')[0].matchAll(/\['(\w+)', '([^']+)'\]/g)].slice(1).map((m) => m[1] + m[2]), tlap.map((a, i) => a + ttema[i]))
const { KLUB: tklub } = await import('../web/src/games/tarkamKlub.js'), tangka = [...tf.split('KLUB: [')[1].split('];\n')[0].split('= [')[1].matchAll(/\[(\d+), (\d+), (\d+), (\d+)\]/g)].map((m) => m.slice(1).map(Number))
assert.equal(tangka.length, tklub.length); for (const a of tangka) assert.equal(a.reduce((x, y) => x + y), 20, 'jumlah angka klub harus sama'); assert.equal(new Set(tklub.map((k) => k.kode)).size, tklub.length); assert(tk.includes(`${tklub.length} klub`) && tk.includes(`${tlap.length} lapangan`))
console.log('ok tarkam', tklub.length, 'klub,', tlap.length, 'lapangan')
