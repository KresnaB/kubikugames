// node test/dapur.mjs : aturan dapur di browser (web/src/games/dapurAturan.js) harus cocok dengan data server (src/games/dapur_peta.rs)
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { Denah, JARI, KOTAK, NAMA, OLAH, bisa, fase, incar, jalan, langkah } from '../web/src/games/dapurAturan.js'
import { ADA_MODEL } from '../web/src/games/dapurBahan.js'
import { TEMA } from '../web/src/games/dapurTema.js'
const rs = readFileSync(new URL('../src/games/dapur_peta.rs', import.meta.url), 'utf8'), tabel = (k) => rs.split(`pub const ${k}:`)[1].split('= &[')[1].split('\n];')[0]
const S = (t) => [...t.matchAll(/"([^"]*)"/g)].map((m) => m[1])

// ---- data ----
assert.deepEqual(KOTAK, Object.fromEntries([...tabel('BAHAN').matchAll(/\('(\w)', "(\w+)"\)/g)].map((m) => [m[1], m[2]])))
const olah = {}
for (const [, b, h] of tabel('POTONG').matchAll(/\("(\w+)", "(\w+)"\)/g)) (olah[b] ??= []).push(['T', h])
for (const [, b, a, h] of tabel('MASAK').matchAll(/\("(\w+)", '(\w)', "(\w+)"/g)) (olah[b] ??= []).push([a, h])
assert.deepEqual(OLAH, olah)
const benda = new Set([...Object.values(KOTAK), ...Object.values(OLAH).flat().map(([, h]) => h)])
for (const b of benda) { assert(NAMA[b], `nama ${b}`); assert(ADA_MODEL.includes(b), `model ${b}`) }
const menu = [...tabel('MENU').matchAll(/\("(\w+)", "([^"]+)", &\[([^\]]+)\], (\d+)\)/g)].map((m) => ({ id: m[1], nama: m[2], isi: S(m[3]), harga: +m[4] }))
const dapur = tabel('DAPUR').split(/\n    Dapur \{/).slice(1).map((t) => ({ id: t.match(/id: "(\w+)"/)[1], menu: S(t.match(/ menu: &\[([^\]]+)\]/)[1]).map((k) => menu.find((m) => m.id === k)), peta: S(t.split('peta: &[')[1].split(']')[0]) }))
assert(menu.length >= 10 && dapur.length === 10)
for (const d of dapur) {
  assert(TEMA[d.id], `tema ${d.id}`)
  const D = new Denah({ peta: d.peta, acara: { k: '', p: 1e6, m: 1e6, d: 0, w: 0 } })
  assert.equal(D.mulai.filter(Boolean).length, 6, `tempat mulai ${d.id}`)
  // semua bahan dan alat untuk menunya ada di dapur itu
  for (const m of d.menu) for (const f of m.isi) { const { mentah, t } = langkah(f); assert(D.buah.includes(mentah), `${d.id}: kotak ${mentah}`); for (const [, a] of t) assert(D.c.includes(a), `${d.id}: alat ${a}`) }
}
assert.deepEqual(langkah('nasgor'), { mentah: 'beras', t: [['beras', 'K'], ['nasi', 'W']] })

// ---- jalan: ke arah mana pun, dengan kejutan apa pun, koki tidak menembus meja atau keluar denah ----
let acak = 7; const r = () => (acak = (acak * 16807) % 2147483647) / 2147483647
let langkahUji = 0
for (const d of dapur) for (const k of ['', 'licin', 'oleng', 'jembatan']) {
  const D = new Denah({ peta: d.peta, acara: { k, p: 12, m: 2, d: 4, w: 2 } })
  for (const [x, z] of D.mulai) {
    const s = { x, z, vx: 0, vz: 0, r: 0, lesat: 0 }; let mau = { x: 0, z: 0 }
    for (let n = 0; n < 1500; n++) {
      if (n % 25 === 0) { const a = r() * Math.PI * 2; mau = { x: Math.cos(a), z: Math.sin(a) }; if (r() < 0.3) s.lesat = 0.16 }
      jalan(s, mau, n % 7 ? 1 / 60 : 0.1, D, n / 60, [[x + 0.3, z]]); langkahUji++
      for (const t of [D.di(s.x, s.z), D.di(s.x + JARI * 0.6, s.z), D.di(s.x - JARI * 0.6, s.z), D.di(s.x, s.z + JARI * 0.6), D.di(s.x, s.z - JARI * 0.6)]) assert(D.lewat(t), `${d.id} ${k}: menembus di ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`)
    }
  }
}
// lajunya sama di layar 30, 60, dan 144 Hz
const T = new Denah({ peta: dapur.find((d) => d.id === 'tenda').peta, acara: { k: '' } })
const jauh = [30, 60, 144].map((hz) => { const s = { x: 2, z: 2, vx: 0, vz: 0, r: 0 }; for (let n = 0; n < hz; n++) jalan(s, { x: 1, z: 0 }, 1 / hz, T, 0); return s.x - 2 })
assert(Math.max(...jauh) - Math.min(...jauh) < 0.15, `laju beda ${jauh}`)

// ---- kejutan, petak incaran, tulisan tombol ----
const a = { p: 20, m: 10, d: 5, w: 3 }, f = (t) => { const x = fase(a, t); return [x.aktif, x.awas] }
assert.deepEqual([6.9, 7.1, 10, 14.9, 15.1, 27.1, 30].map(f), [[false, false], [false, true], [true, false], [true, false], [false, false], [false, true], [true, false]])
assert.deepEqual(incar({ x: 1, z: 1, r: Math.PI }, T), { t: 1 }) // kotak beras di atasnya
assert.deepEqual(incar({ x: 5, z: 1.5, r: 0 }, T, [{ id: 9, x: 5, z: 2 }]), { n: 9 })
assert.deepEqual(incar({ x: 5, z: 5, r: Math.PI / 2 }, new Denah({ peta: Array(11).fill('...........'), acara: { k: '' } })), {})
const mn = dapur.find((d) => d.id === 'tenda').menu, B = (o) => { const x = bisa({ menu: mn, ...o }); return [x.ambil, x.kerja] }
assert.deepEqual(B({ c: 'o', buah: 'beras' }), ['Ambil beras', ''])
assert.deepEqual(B({ c: 'K', h: 'beras' }), ['Masak', '']); assert.deepEqual(B({ c: 'W', h: 'beras' }), ['', ''])
assert.deepEqual(B({ c: 'T', p: { b: 'cabai' } }), ['Ambil cabai', 'Ulek'])
assert.deepEqual(B({ c: 'K', p: { b: 'beras', h: 'nasi', g: 1 }, h: { p: ['telur_c'] } }), ['Angkat nasi', ''])
assert.deepEqual(B({ c: 'K', p: { b: 'beras', h: 'nasi', g: 1 }, h: { p: ['nasi'] } }), ['', ''])
assert.deepEqual(B({ c: 'S', h: { p: ['nasi'] } }), ['Sajikan', '']); assert.deepEqual(B({ c: 'C', p: { n: 2 } }), ['', 'Cuci']); assert.deepEqual(B({ h: { a: 1 } }), ['Letakkan', 'Semprot'])
console.log(`ok dapur: ${dapur.length} denah, ${menu.length} menu, ${benda.size} benda, ${langkahUji} langkah tanpa menembus meja`)
