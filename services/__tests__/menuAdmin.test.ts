// Rel menu, alamat berkas, dan notifikasi Admin (v2.94.0).
import { describe, expect, it } from 'vitest';
import { UserRole } from '../../types';
import { ADMIN_MENU_ITEMS } from '../../components/admin/navigation';
import { GRUP_TERLIPAT, MENU, SUSUNAN, menuSerumpun, menuUntukCari, susunRel, tabBawah } from '../../components/admin/meja/menuAdmin';
import { adalahMenuBerkasAdmin, bacaIsiAlamat, tulisAlamatAdmin } from '../../components/admin/meja/alamatAdmin';
import { ikonKabar, tujuanKabar } from '../../components/admin/meja/kabarAdmin';

const SEMUA = ADMIN_MENU_ITEMS.filter((m) => !m.isSeparator).map((m) => m.id);
const izin = (peran: UserRole) => new Set(ADMIN_MENU_ITEMS.filter((m) => !m.isSeparator && m.roles.includes(peran)).map((m) => m.id));
const isiSusunan = SUSUNAN.flatMap((g) => g.isi.flatMap((x) => (typeof x === 'string' ? [x] : x.anak)));
const nol = () => 0;
const daun = (rel: ReturnType<typeof susunRel>) => rel.flatMap((m) => m.children?.map((c) => c.id) ?? [m.id]);

describe('rel menu Admin', () => {
  it('memuat setiap menu di navigation.ts tepat sekali, dengan nama dan penjelasannya', () => {
    expect([...isiSusunan].sort()).toEqual([...SEMUA].sort());
    for (const id of SEMUA) {
      expect(MENU[id]?.label, id).toBeTruthy();
      expect(MENU[id]?.ket, id).toBeTruthy();
    }
    for (const grup of Object.keys(GRUP_TERLIPAT)) expect(SUSUNAN.some((g) => g.grup === grup), grup).toBe(true);
  });

  it('hanya menampilkan menu yang diizinkan; antrean dan pesanan yang sama tampil sekali', () => {
    const rel = daun(susunRel(izin(UserRole.MASTER_ADMIN), nol));
    expect(rel).toContain('policy_orders');
    expect(rel).not.toContain('approvals');
    expect(new Set(rel).size).toBe(rel.length);
    // Peran yang hanya boleh antrean review tetap punya pintunya.
    expect(daun(susunRel(new Set(['dashboard', 'approvals']), nol))).toEqual(['dashboard', 'approvals']);
    expect(daun(susunRel(new Set(['dashboard', 'commission_ledger']), nol))).toEqual(['dashboard', 'commission_ledger']);
  });

  it('hitungan induk adalah jumlah anaknya', () => {
    const rel = susunRel(izin(UserRole.MASTER_ADMIN), (id) => (id === 'agents' ? 3 : id === 'agent_agreements' ? 2 : 0));
    const mitra = rel.find((m) => m.children?.some((c) => c.id === 'agents'));
    expect(mitra?.badge).toBe(5);
    expect(mitra?.children?.find((c) => c.id === 'agents')?.badge).toBe(3);
    expect(rel.find((m) => m.id === 'payments')?.badge).toBeUndefined();
  });

  it('menu bawah: Beranda, paling banyak tiga menu peran itu, lalu Lainnya', () => {
    for (const peran of [UserRole.MASTER_ADMIN, UserRole.ADMIN]) {
      const boleh = izin(peran);
      const tab = tabBawah(peran, boleh, nol);
      expect(tab[0].id).toBe('dashboard');
      expect(tab[tab.length - 1].opensMenu).toBe(true);
      expect(tab.length).toBeLessThanOrEqual(5);
      expect(new Set(tab.map((t) => t.id)).size).toBe(tab.length);
      for (const t of tab.slice(1, -1)) expect(boleh.has(t.id), `${peran} ${t.id}`).toBe(true);
    }
  });

  it('menu serumpun dan pencarian mengikuti izin', () => {
    const semua = izin(UserRole.MASTER_ADMIN);
    expect(menuSerumpun('agents', semua)).toEqual(['agents', 'agent_agreements', 'tnc_admin']);
    expect(menuSerumpun('agents', new Set(['agents']))).toEqual(['agents']);
    expect(menuSerumpun('payments', semua)).toEqual([]);
    expect(menuUntukCari(new Set(['dashboard', 'claims_admin'])).map((m) => m.id)).toEqual(['dashboard', 'claims_admin']);
  });
});

describe('alamat berkas di Admin', () => {
  const order = 'order-00000000-0000-4000-8000-000000000001';
  it('bolak-balik antara alamat dan layar', () => {
    expect(tulisAlamatAdmin('dashboard')).toBe('/admin');
    expect(tulisAlamatAdmin('dashboard', { berkas: order })).toBe(`/admin?berkas=${order}`);
    expect(tulisAlamatAdmin('dashboard', { lihat: 'angka' })).toBe('/admin?lihat=angka');
    expect(bacaIsiAlamat('dashboard', `?berkas=${order}`)).toEqual({ berkas: order, lihat: null });
    expect(bacaIsiAlamat('dashboard', '?lihat=angka')).toEqual({ berkas: null, lihat: 'angka' });
    expect(bacaIsiAlamat('b2b', '?lihat=kelola')).toEqual({ berkas: null, lihat: 'kelola' });
  });
  it('bentuk yang tidak dikenal diabaikan', () => {
    expect(bacaIsiAlamat('dashboard', '?berkas=<script>')).toEqual({ berkas: null, lihat: null });
    expect(bacaIsiAlamat('dashboard', '?lihat=kelola')).toEqual({ berkas: null, lihat: null });
    expect(bacaIsiAlamat('settings', `?berkas=${order}`)).toEqual({ berkas: null, lihat: null });
    expect(tulisAlamatAdmin('dashboard', { berkas: 'javascript:alert(1)' })).toBe('/admin');
    expect(adalahMenuBerkasAdmin('claims_admin')).toBe(true);
    expect(adalahMenuBerkasAdmin('settings')).toBe(false);
  });
});

describe('notifikasi Admin membuka tempat yang benar', () => {
  const uuid = '00000000-0000-4000-8000-000000000009';
  it('membuka berkasnya bila server menyertakan nomornya', () => {
    expect(tujuanKabar({ type: 'NEW_CLAIM', metadata: { claim_id: uuid } })).toEqual({ menu: 'claims_admin', berkas: `klaim-${uuid}` });
    expect(tujuanKabar({ type: 'NEW_ORDER', order_id: uuid })).toEqual({ menu: 'policy_orders', berkas: `order-${uuid}` });
    expect(tujuanKabar({ type: 'INSURER_REVIEW_OVERDUE', metadata: { order_id: uuid } })).toEqual({ menu: 'policy_orders', berkas: `order-${uuid}` });
    expect(tujuanKabar({ type: 'ORDER_RESUBMITTED', order_id: uuid, metadata: { order_id: uuid, revision: 1 } })).toEqual({ menu: 'policy_orders', berkas: `order-${uuid}` });
    expect(tujuanKabar({ type: 'B2B_BATCH_SUBMITTED', metadata: { batch_id: uuid } })).toEqual({ menu: 'b2b', berkas: `batch-${uuid}` });
  });
  it.each([
    ['NEW_AGENT', 'agents'], ['NEW_CUSTOMER', 'user_mgmt'], ['WITHDRAWAL_REQUESTED', 'withdrawals'], ['TIER_REQUEST', 'tier_promo'],
    ['NEW_B2B_SUBMISSION', 'b2b'], ['WA_MESSAGE_RECEIVED', 'wa_crm'], ['PAYMENT_AMOUNT_MISMATCH', 'payments'], ['ORDER_CANCELLED', 'policy_orders'], ['ORDER_SAVE_FAILED', 'policy_orders'], ['SYSTEM', null],
  ])('%s membuka %s', (type, menu) => {
    expect(tujuanKabar({ type: String(type) })).toEqual({ menu, berkas: null });
  });
  it('ikon selalu ada, juga untuk tipe baru', () => {
    expect(ikonKabar({ type: 'CLAIM_FRAUD_ALERT' })).toBe('lock');
    expect(ikonKabar({ type: 'NEW_AGENT' })).toBe('network');
    expect(ikonKabar({ type: 'ORDER_RESUBMITTED' })).toBe('policy');
    // Gangguan sistem, bukan pekerjaan polis.
    expect(ikonKabar({ type: 'ORDER_SAVE_FAILED' })).toBe('settings');
    expect(ikonKabar({ type: 'TIPE_BARU' })).toBe('bell');
  });
});
