// Pembungkus gundu.wasm: fisika yang sama dengan server (src/games/gundu_fisika.rs), dipakai untuk prediksi dan alat uji peta.
export const EV = ['bentur', 'pusing', 'pecah', 'jatuh', 'pegas', 'pantul', 'tabrak', 'pipa', 'tombol', 'pelat', 'cek', 'finis', 'hidup', 'rapuh']
export const BALL = 24 // banyak angka per bola di save()
export const MAIN = 0, PECAH = 1, SELESAI = 2, PIPA = 3, ABSEN = 4

export async function sim(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes)
  const x = instance.exports, dec = new TextDecoder(), enc = new TextEncoder()
  const floats = (n) => new Float32Array(x.memory.buffer, x.buf(), n)
  const text = (n) => dec.decode(new Uint8Array(x.memory.buffer, x.txt(), n))
  const kirim = (o, f) => {
    const b = enc.encode(JSON.stringify(o)), p = x.alloc(b.length)
    new Uint8Array(x.memory.buffer, p, b.length).set(b)
    const r = f(p, b.length)
    x.free(p, b.length)
    return r
  }
  return {
    mulai(map, n) { const e = kirim(map, (p, l) => x.mulai(p, l, n)); if (e) throw new Error(text(e)); return JSON.parse(text(x.meta())) },
    step: () => x.step(),
    input: (i, a, b) => x.input(i, a, b),
    // hasilnya jendela ke memori wasm: salin kalau mau disimpan
    save: () => floats(x.save()),
    load(s) { const p = x.room(s.length); new Float32Array(x.memory.buffer, p, s.length).set(s); x.load() },
    poses: () => floats(x.poses()),
    events() { const e = floats(x.events()), o = []; for (let i = 0; i < e.length; i += 3) o.push([EV[e[i]], e[i + 1], e[i + 2]]); return o },
    bawah: (a, b, c) => x.bawah(a, b, c),
    // Golf Bersama (golf_fisika.rs)
    golf(map) { const e = kirim(map, (p, l) => x.golf_mulai(p, l)); if (e) throw new Error(text(e)); return JSON.parse(text(x.meta())) },
    jam: (t) => x.golf_jam(t),
    pukul: (o) => JSON.parse(text(kirim(o, (p, l) => x.golf_pukul(p, l)))),
    ujiGolf: (map, rinci) => JSON.parse(text(kirim(map, (p, l) => x.golf_uji(p, l, rinci ? 1 : 0)))),
    tetapan: () => JSON.parse(text(x.golf_tetapan())),
    uji: (map, n) => JSON.parse(text(kirim(map, (p, l) => x.uji(p, l, n)))),
  }
}
