// Alamat halaman Portal Asuransi (v2.86.0).
//
//   /insurerapp                        → Beranda
//   /insurerapp?hal=klaim              → satu menu
//   /insurerapp?berkas=order-<uuid>    → Beranda dengan satu berkas terbuka
//
// Memakai query, bukan path: gerbang masuk portal ini mencocokkan path
// `/insurerapp` persis (src/app/routes/insurer.tsx). Isinya hanya nama menu dan
// id berkas; token sesi tidak pernah ditulis ke alamat.
import { bacaIdBerkas } from '../../services/berkas';

export const INSURER_BASE = '/insurerapp';

export type HalAsuransi = 'home' | 'orders' | 'batch' | 'tawaran' | 'claims' | 'payments' | 'profile';

const SLUG: Record<Exclude<HalAsuransi, 'home'>, string> = {
  orders: 'polis', batch: 'batch', tawaran: 'penawaran', claims: 'klaim', payments: 'pembayaran', profile: 'profil',
};
const DARI_SLUG = Object.fromEntries(Object.entries(SLUG).map(([k, v]) => [v, k])) as Record<string, HalAsuransi>;

export interface AlamatAsuransi { hal: HalAsuransi; berkas: string | null }

export function bacaAlamatAsuransi(search: string): AlamatAsuransi {
  const q = new URLSearchParams(search);
  const berkas = bacaIdBerkas(q.get('berkas'));
  if (berkas) return { hal: 'home', berkas };
  return { hal: DARI_SLUG[(q.get('hal') ?? '').toLowerCase()] ?? 'home', berkas: null };
}

export function tulisAlamatAsuransi({ hal, berkas }: AlamatAsuransi): string {
  const aman = hal === 'home' ? bacaIdBerkas(berkas) : null;
  if (aman) return `${INSURER_BASE}?berkas=${aman}`;
  return hal === 'home' ? INSURER_BASE : `${INSURER_BASE}?hal=${SLUG[hal]}`;
}

/** Alamat yang sama tanpa token masuk; menu dan berkasnya tetap terbawa. */
export function alamatTanpaToken(search: string): string {
  return tulisAlamatAsuransi(bacaAlamatAsuransi(search));
}
