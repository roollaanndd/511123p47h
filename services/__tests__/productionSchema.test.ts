// productionSchema.test.ts: fitur yang selalu gagal di produksi karena kode
// memakai kolom yang tidak ada. fakeDb menolak kolom di luar snapshot produksi.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_MIGRATION, fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';
import { handleManualCommissionAction } from '../../supabase/functions/data-gateway/actions/manualCommission.ts';
import { runAdminTool } from '../../supabase/functions/pathy-agent/adminTools.ts';
import { handleDecoyRoute } from '../../supabase/functions/_shared/security.ts';
import { safeError } from '../../supabase/functions/_shared/errorMap.ts';
import { DEFAULT_OJK_RATE_SET } from './helpers/ojkRateSet';

vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n }));
vi.mock('../../supabase/functions/_shared/waNotify.ts', () => ({ dispatchAutomatedWhatsApp: vi.fn() }));
vi.mock('../../supabase/functions/data-gateway/actions/signupEmail.ts', () => ({ createInvitedAuthUser: vi.fn(), sendAccountInvite: vi.fn() }));
const { handleAdminAction } = await loadAction('admin.ts');
const { handleNotificationsAction } = await loadAction('notifications.ts');
const { handleInsurersAction } = await loadAction('insurers.ts');
const { handleMiscAction } = await loadAction('misc.ts');
const { handleB2BBulkAction } = await loadAction('b2bBulk.ts');

const ADMIN = { id: 'adm', role: 'ADMIN' };
const MASTER = { id: 'mst', role: 'MASTER_ADMIN' };
const CLIENT = { id: 'b2b', role: 'B2B_CLIENT', company_name: 'PT Contoh' };
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('galat skema', () => {
  it.each(['PGRST204', 'PGRST205', '42703', '42P01'])('%s dijelaskan sebagai migrasi yang belum diterapkan, tanpa nama kolom', (code) => {
    const e = safeError({ code, message: "Could not find the 'addons' column of 'sp_b2b_batch_items' in the schema cache" });
    expect(e.status).toBe(503);
    expect(e.body.code).toBe('MIGRATION_PENDING');
    expect(JSON.stringify(e.body)).not.toMatch(/addons|sp_b2b/);
  });
});

describe('notifikasi admin ke agen', () => {
  it.each(['create_notification', 'admin_create_user_notification'])('%s tersimpan dengan nomor order di metadata', async (action) => {
    const db = fakeDb({ sp_notifications: [] });
    const res = await handleNotificationsAction(action, fakeCtx(db, ADMIN, { agent_id: 'a1', title: 'Halo', body: 'Isi', order_id: 'o1', metadata: { x: 1 } }));
    expect(res.status).toBe(200);
    expect(db.tables.sp_notifications[0]).toMatchObject({ agent_id: 'a1', title: 'Halo', metadata: { x: 1, order_id: 'o1' } });
  });

  it('tanpa order_id, metadata tidak diubah', async () => {
    const db = fakeDb({ sp_notifications: [] });
    await handleNotificationsAction('admin_create_user_notification', fakeCtx(db, ADMIN, { agent_id: 'a1' }));
    expect(db.tables.sp_notifications[0].metadata).toBeNull();
  });
});

describe('kredit manual', () => {
  const request = { id: 'r1', status: 'PENDING', agent_id: 'a1', requested_by: 'fin', commission_amount: 50_000, coin_amount: 0, policy_ref: 'P-1' };
  const approve = (db: any) => handleManualCommissionAction('master_decide_manual_commission',
    fakeCtx(db, MASTER, { request_id: 'r1', approve: true, note: 'sudah dicek' }));

  it('mencatat komisi di buku komisi', async () => {
    const db = fakeDb({ sp_manual_commission_requests: [{ ...request }], sp_commissions: [], sp_wallet_transactions: [] });
    const res = await approve(db);
    expect(res?.status).toBe(200);
    expect(db.tables.sp_commissions).toEqual([expect.objectContaining({ agent_id: 'a1', product_type: 'MANUAL', status: 'PAID', commission_amount: 50_000 })]);
  });

  it('bila catatan komisi gagal, uang tidak bergerak dan permintaan kembali menunggu', async () => {
    const db = fakeDb({ sp_manual_commission_requests: [{ ...request }] });
    db.errors.sp_commissions = { message: 'down' };
    const res = await approve(db);
    expect(res?.status).toBeGreaterThanOrEqual(400);
    expect(db.rpcCalls).toEqual([]);
    expect(db.tables.sp_manual_commission_requests[0].status).toBe('PENDING');
  });
});

describe('versi tarif OJK', () => {
  const save = (db: any, params: object) => handleInsurersAction('admin_save_ojk_rate_set', fakeCtx(db, ADMIN, params as any));
  const activate = (db: any, id: string) => handleInsurersAction('admin_activate_ojk_rate_set', fakeCtx(db, ADMIN, { rate_set_id: id }));

  it('menyimpan tiap tabel tarif ke kolomnya sendiri sebagai draf', async () => {
    const db = fakeDb({ sp_ojk_rate_sets: [] });
    const res = await save(db, { ...DEFAULT_OJK_RATE_SET, version: 'v2-draft', is_active: true, id: 'titipan' });
    expect(res.status).toBe(200);
    const [row] = db.tables.sp_ojk_rate_sets;
    expect(row).toMatchObject({ version: 'v2-draft', is_active: false, car_comp_mid: DEFAULT_OJK_RATE_SET.car_comp_mid, moto_comp_mid: DEFAULT_OJK_RATE_SET.moto_comp_mid, created_by: 'adm' });
    expect(row.id).not.toBe('titipan');
  });

  it('draf kosong boleh disimpan, tetapi tidak bisa diaktifkan dan versi lama tetap aktif', async () => {
    const db = fakeDb({ sp_ojk_rate_sets: [{ id: 'lama', ...DEFAULT_OJK_RATE_SET, is_active: true }] });
    const res = await save(db, { ...DEFAULT_OJK_RATE_SET, version: 'kosong', car_comp_mid: {}, province_zones: {} });
    expect(res.status).toBe(200);
    const act = await activate(db, res.body.data.id);
    expect(act.status).toBe(400);
    expect(act.body.error).toMatch(/car_comp_mid/);
    expect(db.tables.sp_ojk_rate_sets.find((r) => r.id === 'lama')?.is_active).toBe(true);
  });

  it.each([
    ['tarif berupa teks', { car_comp_min: { 1: { 1: 'banyak' } } }],
    ['tarif di atas 100%', { car_tlo_max: { 1: { 1: 3.2 } } }],
    ['kategori di luar 1 sampai 5', { car_comp_min: { 9: { 1: 0.01 } } }],
    ['zona di luar 1 sampai 3', { province_zones: { Aceh: 7 } }],
    ['tarif motor bukan angka', { moto_comp_mid: null }],
    ['tanpa versi', { version: ' ' }],
  ])('menolak %s', async (_n, bad) => {
    const db = fakeDb({ sp_ojk_rate_sets: [] });
    expect((await save(db, { ...DEFAULT_OJK_RATE_SET, version: 'v', ...bad })).status).toBe(400);
    expect(db.tables.sp_ojk_rate_sets).toEqual([]);
  });

  it('mengaktifkan versi lengkap menggantikan versi lama', async () => {
    const db = fakeDb({ sp_ojk_rate_sets: [{ id: 'lama', ...DEFAULT_OJK_RATE_SET, is_active: true }, { id: 'baru', ...DEFAULT_OJK_RATE_SET, is_active: false }] });
    expect((await activate(db, 'baru')).status).toBe(200);
    expect(db.tables.sp_ojk_rate_sets.map((r) => r.is_active)).toEqual([false, true]);
  });

  it('versi yang tidak ada tidak mematikan versi aktif', async () => {
    const db = fakeDb({ sp_ojk_rate_sets: [{ id: 'lama', ...DEFAULT_OJK_RATE_SET, is_active: true }] });
    expect((await activate(db, 'hilang')).status).toBe(404);
    expect(db.tables.sp_ojk_rate_sets[0].is_active).toBe(true);
  });
});

describe('analitik admin', () => {
  it('membaca klaim dengan kolom yang ada', async () => {
    const now = new Date().toISOString();
    const db = fakeDb({ sp_claims: [{ id: 'k', amount_estimated: 5, amount_approved: 3, created_at: now }], sp_policy_orders: [], sp_users: [], sp_payments: [] });
    const res = await handleAdminAction('admin_analytics_data', fakeCtx(db, ADMIN));
    expect(res.status).toBe(200);
    expect(res.body.data.claims).toHaveLength(1);
  });

  it('kueri yang gagal dilaporkan, bukan menjadi nol', async () => {
    const db = fakeDb();
    db.errors.sp_policy_orders = { message: 'down' };
    expect((await handleAdminAction('admin_analytics_data', fakeCtx(db, ADMIN))).status).toBeGreaterThanOrEqual(400);
  });
});

describe('pengajuan B2B', () => {
  it('catatan admin tersimpan', async () => {
    const db = fakeDb({ sp_b2b_submissions: [{ id: 's1', status: 'SUBMITTED' }] });
    const res = await handleMiscAction('admin_update_b2b_submission', fakeCtx(db, ADMIN, { submission_id: 's1', status: 'IN_REVIEW', admin_notes: 'cek STNK' }));
    expect(res.status).toBe(200);
    expect(db.tables.sp_b2b_submissions[0]).toMatchObject({ status: 'IN_REVIEW', admin_notes: 'cek STNK' });
  });
});

describe('pesan WhatsApp masuk', () => {
  const send = (db: any) => {
    const ctx = fakeCtx(db, { id: 'svc', role: 'SERVICE_ROLE' }, { webhook_event_id: 'w1', wacrm_event: 'message.received', data: { contact_id: 'c', conversation_id: 'v', text: 'Halo' } });
    return handleMiscAction('wacrm_webhook_event', ctx);
  };
  it('tabel belum ada: galat jelas; sesudah migrasi: dicatat dan admin diberi tahu', async () => {
    expect((await send(fakeDb({ sp_admin_notifications: [] }))).body.code).toBe('MIGRATION_PENDING');
    const db = fakeDb({ sp_admin_notifications: [], sp_wacrm_webhook_events: [] }, {}, AFTER_MIGRATION);
    expect((await send(db)).status).toBe(200);
    expect(db.tables.sp_admin_notifications).toHaveLength(1);
  });
});

describe('impor dan order unit B2B', () => {
  const item = { nasabahName: 'Unit 1', vehicleClass: 'CAR', zone: 2, financingValue: 150_000_000, otr: 150_000_000, coverage: 'TLO', modelYear: 2022, commercialBody: true, coverageStartDate: TODAY, addons: { flood: true } };
  const create = (db: any) => handleB2BBulkAction('b2b_bulk_create_batch', fakeCtx(db, CLIENT, { items: [item] }));

  it('sebelum migrasi: galat jelas, tanpa batch yatim', async () => {
    const db = fakeDb({ sp_b2b_batches: [], sp_b2b_batch_items: [] });
    const res = await create(db);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('MIGRATION_PENDING');
    expect(db.tables.sp_b2b_batches).toEqual([]);
  });

  it('sesudah migrasi: batch dan perluasan tersimpan', async () => {
    const db = fakeDb({ sp_b2b_batches: [], sp_b2b_batch_items: [] }, {}, AFTER_MIGRATION);
    const res = await create(db);
    expect(res.body.error).toBeUndefined();
    expect(res.status).toBe(200);
    expect(db.tables.sp_b2b_batch_items[0]).toMatchObject({ commercial_body: true, addons: expect.objectContaining({ flood: true }) });
  });

  it.each([['b2b_bulk_cancel_batch', CLIENT], ['admin_b2b_bulk_cancel_batch', ADMIN]])('%s: galat jelas sebelum migrasi, berhasil sesudahnya', async (action, who) => {
    const rows = () => ({ sp_b2b_batches: [{ id: 'b1', batch_number: 'B-1', client_id: 'b2b', status: 'SUBMITTED' }] });
    const before = await handleB2BBulkAction(action, fakeCtx(fakeDb(rows()), who, { batch_id: 'b1', reason: 'salah file' }));
    expect([before.status, before.body.code]).toEqual([503, 'MIGRATION_PENDING']);
    const db = fakeDb(rows(), {}, AFTER_MIGRATION);
    expect((await handleB2BBulkAction(action, fakeCtx(db, who, { batch_id: 'b1', reason: 'salah file' }))).status).toBe(200);
    expect(db.tables.sp_b2b_batches[0]).toMatchObject({ status: 'CANCELLED', cancel_reason: 'salah file' });
  });

  it('sapu batch lama: kegagalan tidak dilaporkan sebagai 0 batch kedaluwarsa', async () => {
    const db = fakeDb({ sp_b2b_batches: [{ id: 'b1', batch_number: 'B-1', client_id: 'b2b', status: 'SUBMITTED', created_at: '2026-01-01T00:00:00Z' }] });
    expect((await handleB2BBulkAction('admin_b2b_expire_stale_batches', fakeCtx(db, ADMIN))).body.code).toBe('MIGRATION_PENDING');
  });

  it('penugasan asuransi tetap jalan sebelum migrasi, dan bilang bahwa unit belum dinilai', async () => {
    const db = fakeDb({
      sp_insurers: [{ id: 'i1', name: 'Asuransi A' }], sp_insurer_products: [],
      sp_b2b_batches: [{ id: 'b1', batch_number: 'B-1', client_id: 'b2b', status: 'SUBMITTED' }], sp_b2b_batch_items: [],
    });
    const res = await handleB2BBulkAction('admin_b2b_bulk_assign_insurer', fakeCtx(db, ADMIN, { batch_id: 'b1', insurer_id: 'i1' }));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ insurer_id: 'i1', uw_check_failed: true });
  });
});

describe('Pathy untuk admin', () => {
  const ctx = (db: any) => ({ db, caller: { authId: 'm', ownerId: 'm', ownerIds: ['m'], role: 'ADMIN', name: 'A', email: 'a@contoh.id' } }) as any;

  it('membaca prospek dari situs', async () => {
    const db = fakeDb({ sp_contact_leads: [{ id: 'l', name: 'Budi', status: 'NEW', message: 'Halo' }] });
    expect((await runAdminTool('admin_contact_leads', {}, ctx(db))).result).toMatchObject({ jumlah: 1 });
  });

  it('mencari plat di vehicle_details, bukan di kolom yang tidak ada', async () => {
    let filter = '';
    const q: any = new Proxy({}, { get: (_t, p) => (p === 'then'
      ? (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok)
      : (arg: string) => { if (p === 'or') filter = arg; return q; }) });
    await runAdminTool('admin_search_orders', { query: 'B 1234 CD' }, ctx({ from: () => q }));
    expect(filter).toContain('vehicle_details->>plate.ilike.%B 1234 CD%');
    expect(filter).not.toContain('plate_number');
  });
});

describe('jejak keamanan', () => {
  it('akses ke rute jebakan tersimpan sebelum respons dikirim', async () => {
    const db = fakeDb({ sp_audit_log: [] });
    const res = await handleDecoyRoute(db, '/admin/bypass', new Request('https://x.test/admin/bypass', { headers: { 'x-forwarded-for': '10.0.0.9' } }));
    expect(res.status).toBe(401);
    expect(db.tables.sp_audit_log[0]).toMatchObject({
      table_name: 'security', action: 'DECOY_ACCESS', new_data: { target: '/admin/bypass', ip: '10.0.0.9' },
    });
  });

  it('gagal mencatat ditulis ke log server, respons tetap 401', async () => {
    const db = fakeDb();
    db.errors.sp_audit_log = { message: 'x', code: '23514' };
    expect((await handleDecoyRoute(db, '/admin/bypass', new Request('https://x.test/'))).status).toBe(401);
    expect(console.error).toHaveBeenCalled();
  });
});
