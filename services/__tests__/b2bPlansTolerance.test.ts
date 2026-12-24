// b2bPlansTolerance.test.ts: paket B2B tetap terbaca bila kolom pros/cons belum
// ada di produksi, dan galat lain tidak disembunyikan sebagai daftar kosong (F12).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

const callGateway = vi.hoisted(() => vi.fn());
vi.mock('../db', () => ({ callGateway, supabase: {} }));
import { adminListB2BPlans, adminSaveB2BPlan, listActiveB2BPlans } from '../b2bBulk';
const { handleB2BSettingsAction } = await loadAction('b2bSettings.ts');

const CLIENT = { id: 'c', role: 'B2B_CLIENT' };
const ADMIN = { id: 'm', role: 'ADMIN' };
beforeEach(() => callGateway.mockReset());

describe('server', () => {
  it('kolom yang belum ada menjadi daftar kosong, kolom internal tidak ikut', async () => {
    const db = fakeDb({ sp_b2b_plans: [{ id: 'p', code: 'BASIC', name: 'Basic', is_active: true, loading_rate: 0.05, created_by: 'rahasia' }] });
    const res = await handleB2BSettingsAction('list_active_b2b_plans', fakeCtx(db, CLIENT));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([expect.objectContaining({ code: 'BASIC', loading_rate: 0.05, benefits: [], pros: [], cons: [] })]);
    expect(res.body.data[0]).not.toHaveProperty('created_by');
  });

  it('galat lain tetap galat', async () => {
    const db = fakeDb();
    db.errors.sp_b2b_plans = { message: 'permission denied', code: '42501' };
    expect((await handleB2BSettingsAction('list_active_b2b_plans', fakeCtx(db, CLIENT))).status).toBe(500);
  });

  it('simpan paket menjelaskan migrasi yang belum diterapkan', async () => {
    const db = fakeDb();
    db.errors.sp_b2b_plans = { message: "Could not find the 'cons' column of 'sp_b2b_plans' in the schema cache", code: 'PGRST204' };
    const res = await handleB2BSettingsAction('admin_save_b2b_plan', fakeCtx(db, ADMIN, { code: 'X', name: 'X', loading_rate: 0 }));
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: 'MIGRATION_PENDING' });
    expect(res.body.error).toContain('pembaruan basis data belum diterapkan');
  });
});

describe('klien', () => {
  it('melempar galat server, bukan mengembalikan daftar kosong', async () => {
    callGateway.mockResolvedValue({ error: 'Terjadi kesalahan', status: 500 });
    await expect(listActiveB2BPlans()).rejects.toThrow('Terjadi kesalahan');
    await expect(adminListB2BPlans()).rejects.toThrow('Terjadi kesalahan');
    await expect(adminSaveB2BPlan({ code: 'X', name: 'X', loading_rate: 0, benefits: [] })).rejects.toThrow('Terjadi kesalahan');
  });
});
