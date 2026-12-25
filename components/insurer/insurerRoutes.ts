// Alamat halaman Portal Asuransi (v2.86.0, berkas di dalam menu sejak v2.87.0).
//
//   /insurerapp                        → Beranda
//   /insurerapp?hal=klaim              → satu menu
//   /insurerapp?berkas=order-<uuid>    → Beranda dengan satu berkas terbuka
//   /insurerapp?hal=klaim&berkas=<id>  → berkas yang sama, terbuka di menunya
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

/** Menu yang isinya berkas: berkasnya terbuka di sebelah daftar menu itu. */
export type MenuBerkasAsuransi = 'orders' | 'batch' | 'tawaran' | 'claims';
export const adalahMenuBerkas = (hal: HalAsuransi): hal is MenuBerkasAsuransi => hal === 'orders' || hal === 'batch' || hal === 'tawaran' || hal === 'claims';
const bisaBuka = (hal: HalAsuransi) => hal === 'home' || adalahMenuBerkas(hal);

export function bacaAlamatAsuransi(search: string): AlamatAsuransi {
  const q = new URLSearchParams(search);
  const hal = DARI_SLUG[(q.get('hal') ?? '').toLowerCase()] ?? 'home';
  return { hal, berkas: bisaBuka(hal) ? bacaIdBerkas(q.get('berkas')) : null };
}

export function tulisAlamatAsuransi({ hal, berkas }: AlamatAsuransi): string {
  const aman = bisaBuka(hal) ? bacaIdBerkas(berkas) : null;
  if (hal === 'home') return aman ? `${INSURER_BASE}?berkas=${aman}` : INSURER_BASE;
  return `${INSURER_BASE}?hal=${SLUG[hal]}${aman ? `&berkas=${aman}` : ''}`;
}

/** Alamat yang sama tanpa token masuk; menu dan berkasnya tetap terbawa. */
export function alamatTanpaToken(search: string): string {
  return tulisAlamatAsuransi(bacaAlamatAsuransi(search));
}
