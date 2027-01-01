// Jalur bola di papan, untuk garis bantu saja. Cermin dari `gesek` dan `jalur` di src/games/bowling_fisika.rs: ubah keduanya.
export const LEBAR = 0.527, R = 0.1085, PIN1 = -18.288, SELOKAN = 0.646, DALAM = 0.075, TEPI = 0.765, UJUNG = -19.24
const KERING = -12.2, G = 9.81, DT = 1 / 600, PUTAR = 30
/** (massa, laju tertinggi) tiap pilihan berat, sama dengan BERAT di bowling.rs */
export const MAKS = [10, 9.3, 8.5]
export const laju = (pow, berat) => 5.5 + Math.min(1, Math.max(0, pow)) * (MAKS[berat] - 5.5)
/** letak pin i (0 = pin 1) */
export function titik(i) { const b = i < 1 ? 0 : i < 3 ? 1 : i < 6 ? 2 : 3, k = i - [0, 1, 3, 6][b]; return [(k - b / 2) * 0.3048, PIN1 - b * 0.3048 * Math.sqrt(0.75)] }

/** titik-titik [x, z] tiap `langkah` meter sampai `akhir` */
export function jalur({ x, ang, laju: l, spin, pagar }, akhir, langkah = 0.4) {
  let z = 0, vx = Math.sin(ang) * l, vz = -Math.cos(ang) * l, wx = (-0.35 * l) / R, wz = -spin * PUTAR, n = langkah
  const t = [[x, 0]]
  while (z > akhir && Math.abs(x) < 2) {
    const ux = vx + wz * R, uz = vz - wx * R, u = Math.hypot(ux, uz)
    if (u >= 1e-9) {
      const d = Math.min((z > KERING ? 0.04 : 0.2) * G * DT, u / 3.5) / u, ax = -ux * d, az = -uz * d
      vx += ax; vz += az; wx -= (2.5 * az) / R; wz += (2.5 * ax) / R
    }
    if (pagar && Math.abs(x) > LEBAR - 0.07 && vx * x > 0) { vx *= -0.7; wz *= 0.6 }
    x += vx * DT; z += vz * DT
    if (-z >= n) { t.push([x, z]); n += langkah; if (!pagar && Math.abs(x) > LEBAR) break }
  }
  return t
}
