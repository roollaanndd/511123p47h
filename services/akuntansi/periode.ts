// Rentang laporan. Tanggal selalu teks YYYY-MM-DD menurut WIB, tidak lewat zona waktu perangkat.
export interface Rentang { from: string; to: string; label: string; lalu: { from: string; to: string } }
const dua = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${dua(m)}-${dua(d)}`;
const akhirBulan = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const hariIniWib = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
export const namaBulan = (ym: string) => `${BULAN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const namaTanggal = (d: string) => `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
export const tanggalPendek = (d: string) => `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1].slice(0, 3)}`;
export const geserBulan = (ym: string, n: number) => { const x = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(x / 12)}-${dua((x % 12) + 1)}`; };

export function rentangBulan(ym: string, hariIni: string): Rentang {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7), z = geserBulan(ym, -1);
  const to = iso(y, m, akhirBulan(y, m));
  return { from: iso(y, m, 1), to: to > hariIni ? hariIni : to, label: namaBulan(ym), lalu: { from: `${z}-01`, to: iso(+z.slice(0, 4), +z.slice(5, 7), akhirBulan(+z.slice(0, 4), +z.slice(5, 7))) } };
}
export function rentangTahun(y: number, hariIni: string): Rentang {
  return { from: iso(y, 1, 1), to: iso(y, 12, 31) > hariIni ? hariIni : iso(y, 12, 31), label: `Tahun ${y}`, lalu: { from: iso(y - 1, 1, 1), to: iso(y - 1, 12, 31) } };
}
export function rentangKuartal(y: number, q: number, hariIni: string): Rentang {
  const a = (q - 1) * 3 + 1, to = iso(y, a + 2, akhirBulan(y, a + 2)), [ly, lq] = q === 1 ? [y - 1, 4] : [y, q - 1], la = (lq - 1) * 3 + 1;
  return { from: iso(y, a, 1), to: to > hariIni ? hariIni : to, label: `Kuartal ${q} ${y}`, lalu: { from: iso(ly, la, 1), to: iso(ly, la + 2, akhirBulan(ly, la + 2)) } };
}
/** Untuk neraca: dari 1 Januari tahun tanggal itu. */
export const sejakAwalTahun = (to: string) => `${to.slice(0, 4)}-01-01`;
