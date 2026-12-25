// Alamat di dalam satu menu Admin (v2.91.0). Menunya sendiri tetap di path
// (adminRoutes.ts); yang di sini hanya berkas yang terbuka dan tampilannya.
//
//   /admin?berkas=order-<uuid>         → Beranda dengan satu berkas terbuka
//   /admin?lihat=angka                 → angka bisnis
//   /admin/antrean/pesanan?berkas=...  → berkas yang sama, terbuka di menunya
//   /admin/b2b?lihat=kelola            → pengaturan klien dan paket
import { bacaIdBerkas } from '../../../services/berkas';
import { pathForLeaf } from '../adminRoutes';

export type Lihat = 'angka' | 'kelola' | null;
export interface IsiAlamat { berkas: string | null; lihat: Lihat }

/** Menu yang isinya berkas, dengan panel keputusan di dalamnya. */
export type MenuBerkasAdmin = 'policy_orders' | 'approvals' | 'claims_admin' | 'withdrawals' | 'endorsements' | 'b2b';
const BERKAS = new Set<string>(['policy_orders', 'approvals', 'claims_admin', 'withdrawals', 'endorsements', 'b2b']);
export const adalahMenuBerkasAdmin = (id: string): id is MenuBerkasAdmin => BERKAS.has(id);

export function bacaIsiAlamat(menu: string, search: string): IsiAlamat {
  const q = new URLSearchParams(search);
  const lihat = q.get('lihat');
  if ((menu === 'dashboard' && lihat === 'angka') || (menu === 'b2b' && lihat === 'kelola')) return { berkas: null, lihat: lihat as Lihat };
  return { berkas: menu === 'dashboard' || BERKAS.has(menu) ? bacaIdBerkas(q.get('berkas')) : null, lihat: null };
}

export function tulisAlamatAdmin(menu: string, isi: Partial<IsiAlamat> = {}): string {
  const q = isi.lihat ? `?lihat=${isi.lihat}` : isi.berkas && bacaIdBerkas(isi.berkas) ? `?berkas=${bacaIdBerkas(isi.berkas)}` : '';
  return `${pathForLeaf(menu)}${q}`;
}
