// node test/mancing.mjs : data dan aturan Mancing Mania. Harga, peluang, adu tarik dengan orang tiruan, dan bentuk 3D semua ikan serta alat.
import assert from 'node:assert'
import { D, IKAN, TIER, Tarung, harga, hoki, keDarat, keDermaga, peluang, zonaDi } from '../web/src/games/mancingTarung.js'
import { geoIkan, panjang } from '../web/src/games/mancingIkan.js'
import { TOPI, geoBober, geoJoran, geoOrang, geoPerahu, jariPerahu } from '../web/src/games/mancingAlat.js'

// ---------- data: tiap lokasi punya ikan di semua tier, tanpa nama kembar ----------
assert.deepEqual([TIER.length, D.joran.length, D.bober.length, D.perahu.length, D.lokasi.length, IKAN.length], [8, 16, 16, 8, 8, 144])
for (const l of D.lokasi) for (let t = 0; t < 8; t++) assert(l.ikan.filter((f) => f[1] === t).length >= 2, `${l.nama} kurang ikan ${TIER[t].nama}`)
for (const q of [IKAN.map((f) => f.nama), ...['joran', 'bober', 'perahu'].map((k) => D[k].map((b) => b[0]))]) assert.equal(new Set(q).size, q.length, 'nama kembar: ' + q.filter((n, i) => q.indexOf(n) !== i))
for (const k of ['joran', 'bober']) for (let t = 0; t < 8; t++) assert.equal(D[k].filter((b) => b[1] === t).length, 2, `${k} ${TIER[t].nama}`)

// ---------- harga: tier dulu, baru berat ----------
for (let t = 0; t < 8; t++) {
  const q = IKAN.filter((f) => f.tier === t), h = q.flatMap((f) => [harga(t, f.min), harga(t, f.max)]), ringan = Math.min(...h), berat = Math.max(...h)
  for (const f of q) assert(f.max > f.min && harga(t, f.max) > harga(t, f.min), `${f.nama}: yang berat harus lebih mahal`)
  if (t) { const bawah = Math.max(...IKAN.filter((f) => f.tier === t - 1).map((f) => harga(t - 1, f.max))); assert(ringan > bawah, `${TIER[t].nama} teringan (${ringan}) harus di atas ${TIER[t - 1].nama} terberat (${bawah})`) }
  assert(berat > ringan)
}

// ---------- peluang: makin langka makin kecil, alat bagus menaikkannya, monster hanya di air dalam ----------
const naik = (i) => { const p = { joran: i, bober: i, perahu: -1 }; return peluang(hoki(p, 0, 2, false), true) }, rare = (w) => w.slice(2).reduce((a, b) => a + b)
for (const i of [0, 15]) { const w = naik(i); assert(Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-9); for (let t = 1; t < 8; t++) assert(w[t] < w[t - 1], `peluang ${TIER[t].nama} dengan alat ${i}`) }
for (const k of ['joran', 'bober']) for (let t = 1; t < 8; t++) assert(Math.max(...D[k].filter((b) => b[1] === t).map((b) => b[3])) > Math.max(...D[k].filter((b) => b[1] === t - 1).map((b) => b[3])), `${k} ${TIER[t].nama} harus lebih beruntung`)
assert(rare(naik(15)) > rare(naik(0)) * 2); assert.equal(peluang(9, false)[7], 0)

// ---------- adu tarik: orang tiruan yang bereaksi terlambat, kadang salah arah ----------
const main = ([tunda, batas, tepat], o) => {
  const T = new Tarung(o), ingat = []; let g = true, m = 0, dulu = 0, h
  for (let n = 0; !(h = T.langkah(1 / 60, g, m)) && n < 60 * 120; n++) { ingat.push([T.teg, T.arah]); const [teg, a] = ingat[Math.max(0, ingat.length - Math.round(tunda * 60))]; g = teg < (g ? batas : batas - 0.22); if (a !== dulu) { dulu = a; m = a && Math.random() < tepat ? -a : 0 } }
  return h === 'dapat'
}
const berhasil = (orang, joran, tier) => { let n = 0; for (let k = 0; k < 250; k++) n += main(orang, { tier, u: Math.random() ** 1.5, kuat: D.joran[joran][4], gulung: D.joran[joran][5] }); return n / 250 }
const PEMULA = [0.5, 0.8, 0.45], BIASA = [0.3, 0.84, 0.8]
assert(berhasil(PEMULA, 0, 0) > 0.95, 'pemula harus bisa menarik ikan Common dengan joran awal')
assert(berhasil(PEMULA, 0, 1) > 0.3); assert(berhasil(BIASA, 0, 6) < 0.05, 'Supreme jangan sampai mudah dengan joran awal')
for (let t = 1; t < 8; t++) assert(berhasil(BIASA, t * 2, t) > 0.7, `joran ${TIER[t].nama} harus sanggup menarik ikan setingkatnya`)
assert(!main(BIASA.with(1, 9), { tier: 5, u: 1, kuat: 1.6, gulung: 1 }), 'menggulung tanpa henti memutuskan tali')

// ---------- lokasi: tempat mulai di darat, perahu di air, ketiga zona ada ----------
for (const l of D.lokasi) {
  assert(keDarat(l, ...l.lahir) < -0.5, `${l.nama}: mulai di air`); assert(keDarat(l, ...l.tambat) > 1 && keDermaga(l, ...l.tambat) > 0.8, `${l.nama}: perahu di darat`)
  const z = new Set(); for (let x = -l.R; x < l.R; x += 2) for (let y = -l.R; y < l.R; y += 2) if (Math.hypot(x, y) < l.R && keDarat(l, x, y) > 0.6) z.add(zonaDi(l, x, y)); assert.equal(z.size, 3, `${l.nama}: zona ${[...z]}`)
}

// ---------- bentuk 3D: semuanya jadi, berbeda, dan ringan ----------
const segi = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3, sah = (g, n, maks) => { assert(g.attributes.position.array.every(Number.isFinite), `${n}: titik rusak`); const s = segi(g); assert(s > 20 && s < maks, `${n}: ${s} segitiga`); return s }
let total = 0; const rupa = new Set()
for (const f of IKAN) { const g = geoIkan(f.no); total += sah(g, f.nama, 2600); g.computeBoundingBox(); const b = g.boundingBox; rupa.add([segi(g), ...b.min.toArray(), ...b.max.toArray(), ...g.attributes.color.array.slice(0, 30)].map((x) => x.toFixed(3)).join()) }
assert.equal(rupa.size, IKAN.length, 'ada ikan yang bentuk dan warnanya kembar')
for (const f of IKAN.filter((f) => f.tier === 7)) assert(panjang(7, f.max) > panjang(0, 1), f.nama)
for (let i = 0; i < 16; i++) { sah(geoJoran(i), 'joran ' + i, 2600); sah(geoBober(i), 'bober ' + i, 2600) } for (let i = 0; i < 8; i++) { sah(geoPerahu(i), 'perahu ' + i, 4200); assert(jariPerahu(i) > 0.8) } for (let i = 0; i < TOPI.length; i++) sah(geoOrang(i, i), 'topi ' + i, 2600)
console.log(`ok mancing ${IKAN.length} ikan (rata-rata ${Math.round(total / IKAN.length)} segitiga), peluang Rare ke atas ${(rare(naik(0)) * 100).toFixed(0)}% ke ${(rare(naik(15)) * 100).toFixed(0)}%`)
