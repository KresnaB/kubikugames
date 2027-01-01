// use:pindah={'kepala' | 'alat'} : di dalam Panggung, elemen ini pindah ke baris atas jendela (kiri: info giliran & waktu, kanan: tombol)
export function pindah(node, slot) {
  const ke = document.querySelector(`[data-panggung] [data-slot=${slot}]`)
  ke?.append(node)
  return { destroy: () => node.remove() }
}
/** ukuran dan letak elemen dalam px jendela game: isi jendela bisa diperbesar (layar penuh), sedangkan getBoundingClientRect memakai px layar */
export function kotak(el) {
  const b = el.getBoundingClientRect(), s = +(el.closest('[data-skala]')?.dataset.skala || 1)
  return { left: b.left / s, top: b.top / s, width: b.width / s, height: b.height / s }
}
