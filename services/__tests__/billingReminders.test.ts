// billingReminders.test.ts: "jatuh tempo" dihitung dari payment_due_at. Produksi
// hanya menerima payment_status UNPAID atau PAID, jadi OVERDUE tidak boleh ditulis.
import { describe, expect, it } from 'vitest';
import { fakeDb } from './helpers/fakeDb';
import { sendBillingReminders } from '../../supabase/functions/_shared/billingReminders.ts';

const NOW = new Date('2026-12-24T00:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const ORDER = { id: 'o1', order_number: 'SP-1', client_name: 'Budi', agent_id: 'a1', total_premium: 1_000_000, status: 'ISSUED', payment_status: 'UNPAID', payment_due_at: day(-3), created_at: day(-20) };
const world = (over = {}, payments: object[] = []) => fakeDb({ sp_policy_orders: [{ ...ORDER, ...over }], sp_payments: payments, sp_notifications: [], sp_admin_notifications: [] });

describe('pengingat tagihan', () => {
  it('lewat jatuh tempo: agen dan admin diberi tahu sekali, order tidak diubah', async () => {
    const db = world();
    expect(await sendBillingReminders(db, NOW)).toEqual({ sent: 1, overdue: 1, errors: [] });
    expect(db.tables.sp_policy_orders[0]).toEqual(ORDER);
    expect(db.tables.sp_notifications[0]).toMatchObject({ agent_id: 'a1', metadata: { order_id: 'o1', billing_stage: 'BILLING_OVERDUE' } });
    // Masa bayar setelah terbit 14 hari, bukan 30.
    expect(db.tables.sp_notifications[0].title + db.tables.sp_notifications[0].body).not.toContain('30');
    expect(db.tables.sp_admin_notifications).toHaveLength(1);
    expect(await sendBillingReminders(db, NOW)).toMatchObject({ sent: 0, overdue: 1 });
  });

  it('disetujui tapi belum terbit: tanggal jatuh tempo tidak disimpan, supaya masa bayar mulai saat terbit', async () => {
    const db = world({ status: 'APPROVED', payment_due_at: null, created_at: day(-40) });
    await sendBillingReminders(db, NOW);
    expect(db.tables.sp_policy_orders[0].payment_due_at).toBeNull();
  });

  it('belum dekat jatuh tempo atau sudah dihapus: tidak ada pengingat', async () => {
    expect(await sendBillingReminders(world({ payment_due_at: day(10) }), NOW)).toEqual({ sent: 0, overdue: 0, errors: [] });
    expect(await sendBillingReminders(world({ deleted_at: day(-1) }), NOW)).toEqual({ sent: 0, overdue: 0, errors: [] });
  });

  it('sudah dibayar menurut sp_payments: order ditandai lunas, tanpa pengingat', async () => {
    const db = world({}, [{ id: 'p', order_id: 'o1', status: 'PAID' }]);
    expect(await sendBillingReminders(db, NOW)).toEqual({ sent: 0, overdue: 0, errors: [] });
    expect(db.tables.sp_policy_orders[0].payment_status).toBe('PAID');
  });

  it('notifikasi yang gagal disimpan dilaporkan, bukan dihitung terkirim', async () => {
    const db = world();
    db.errors.sp_admin_notifications = { message: 'x', code: '42501' };
    const res = await sendBillingReminders(db, NOW);
    expect(res.errors).toEqual(['billing admin notification SP-1: 42501']);
  });
});
