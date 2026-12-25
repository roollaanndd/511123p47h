// Angka dan waktu yang dibaca orang di Meja kerja.

export const rupiah = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(Number(n)) ? 'Rp -' : `Rp ${Math.round(Number(n)).toLocaleString('id-ID')}`;

/** Angka besar dipendekkan: Rp 84,5 jt. Angka penuh tetap ada di berkasnya. */
export function rupiahRingkas(n: number | null | undefined, en = false): string {
  const v = Number(n);
  if (n === null || n === undefined || !Number.isFinite(v)) return 'Rp -';
  const potong = (x: number) => x.toLocaleString(en ? 'en-GB' : 'id-ID', { maximumFractionDigits: 1 });
  if (Math.abs(v) >= 1e12) return `Rp ${potong(v / 1e12)} ${en ? 'tn' : 'T'}`;
  if (Math.abs(v) >= 1e9) return `Rp ${potong(v / 1e9)} ${en ? 'bn' : 'M'}`;
  if (Math.abs(v) >= 1e6) return `Rp ${potong(v / 1e6)} ${en ? 'm' : 'jt'}`;
  return rupiah(v);
}

const LOKAL = (en: boolean) => (en ? 'en-GB' : 'id-ID');

export function tanggal(iso: string | null | undefined, en = false): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? '-' : new Date(t).toLocaleDateString(LOKAL(en), { day: 'numeric', month: 'long', year: 'numeric' });
}

export function tanggalJam(iso: string | null | undefined, en = false): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? '-' : new Date(t).toLocaleString(LOKAL(en), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function kapan(iso: string | null | undefined, en = false, now = Date.now()): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return '';
  const menit = Math.max(0, Math.floor((now - t) / 60_000));
  if (menit < 1) return en ? 'Just now' : 'Baru saja';
  if (menit < 60) return en ? `${menit} min ago` : `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return en ? `${jam}h ago` : `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  return hari < 7 ? (en ? `${hari}d ago` : `${hari} hari lalu`) : tanggal(iso, en);
}

export const ukuranFile = (b: number | null | undefined): string =>
  !b ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;

/** Kelompok per bulan, terbaru dulu: "Desember 2026". Tanpa tanggal masuk terakhir. */
export function perBulan<T>(list: T[], ambil: (x: T) => string | null | undefined, en = false): Array<{ bulan: string; isi: T[] }> {
  const waktu = (x: T) => { const t = Date.parse(ambil(x) ?? ''); return Number.isNaN(t) ? 0 : t; };
  const peta = new Map<string, T[]>();
  for (const x of [...list].sort((a, b) => waktu(b) - waktu(a))) {
    const t = waktu(x);
    const bulan = t ? new Date(t).toLocaleDateString(LOKAL(en), { month: 'long', year: 'numeric' }) : en ? 'No date' : 'Tanpa tanggal';
    peta.set(bulan, [...(peta.get(bulan) ?? []), x]);
  }
  return [...peta].map(([bulan, isi]) => ({ bulan, isi }));
}
