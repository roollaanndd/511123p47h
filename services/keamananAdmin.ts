// keamananAdmin.ts — hitungan halaman Keamanan dan Pengaturan Admin (v2.96.0).
// Murni: tanpa jaringan dan tanpa layar, supaya bisa diuji.
import type { OnlineUsersResult } from './dbTypes';

const NAMA_PERAN: Record<string, string> = {
  AGENT: 'mitra', CUSTOMER: 'nasabah', B2B_CLIENT: 'klien B2B', OPERATOR: 'operator', MARKETING: 'marketing', INSURANCE_ADMIN: 'asuransi',
  ADMIN: 'admin', MASTER_ADMIN: 'admin', FINANCE: 'keuangan', FINANCE_MANAGER: 'keuangan', FINANCE_DIRECTOR: 'keuangan',
};
/** "12 orang sedang membuka aplikasi: 8 mitra, 3 nasabah, 1 admin." */
export function kalimatOnline(o: OnlineUsersResult | null): string {
  if (!o || o.total < 1) return '';
  const peta = new Map<string, number>();
  for (const [peran, n] of Object.entries(o.byRole)) { const nama = NAMA_PERAN[peran] ?? 'lainnya'; peta.set(nama, (peta.get(nama) ?? 0) + n); }
  const rinci = [...peta].sort((a, b) => b[1] - a[1]).map(([nama, n]) => `${n} ${nama}`).join(', ');
  return `${o.total} orang sedang membuka aplikasi${rinci ? `: ${rinci}` : ''}.`;
}

/* ── Orang menurut jam terakhir aktif ────────────────────────────────────── */

const JAM = 3_600_000;
const dua = (n: number) => String(n).padStart(2, '0');
export interface JendelaAktif { kunci: string; pendek: string; panjang: string; nilai: number }

/**
 * Dua belas jendela dua jam, yang terakhir berisi saat ini. Server menyimpan
 * satu baris per orang (kapan terakhir aktif), jadi setiap orang hanya dihitung
 * sekali, di jendela jam terakhirnya.
 */
export function kelompokAktif(baris: Array<{ last_seen: string | null }>, kini = Date.now()): JendelaAktif[] {
  const akhir = new Date(kini);
  akhir.setMinutes(0, 0, 0);
  akhir.setHours(akhir.getHours() + (akhir.getHours() % 2 ? 1 : 2));
  const awal = akhir.getTime() - 24 * JAM;
  const nilai = Array<number>(12).fill(0);
  for (const b of baris) {
    const t = Date.parse(b.last_seen ?? '');
    const i = Math.floor((t - awal) / (2 * JAM));
    if (i >= 0 && i < 12) nilai[i]++;
  }
  const hariIni = new Date(kini).toDateString();
  return nilai.map((n, i) => {
    const dari = new Date(awal + i * 2 * JAM);
    const sampai = new Date(awal + (i + 1) * 2 * JAM);
    return {
      kunci: dari.toISOString(), pendek: dua(dari.getHours()), nilai: n,
      panjang: `${dari.toDateString() === hariIni ? 'Hari ini' : 'Kemarin'}, ${dua(dari.getHours())}.00 sampai ${dua(sampai.getHours())}.00`,
    };
  });
}

/* ── Akses menu per peran ────────────────────────────────────────────────── */

export type AksesPeran = Record<string, string[]>;
/** Pilihan tersimpan yang rusak atau tidak lengkap kembali ke bawaan peran itu. */
export function bacaAkses(mentah: string | null, bawaan: AksesPeran): AksesPeran {
  let simpan: unknown = null;
  try { simpan = mentah ? JSON.parse(mentah) : null; } catch { /* pilihan rusak: pakai bawaan */ }
  const isi = (simpan && typeof simpan === 'object' ? simpan : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(bawaan).map(([peran, menu]) => {
    const pilihan = isi[peran];
    const sah = Array.isArray(pilihan) ? pilihan.filter((x): x is string => typeof x === 'string') : [];
    return [peran, sah.length ? sah : [...menu]];
  }));
}
export const samaIsi = (a: string[], b: string[]) => a.length === b.length && new Set([...a, ...b]).size === a.length;
