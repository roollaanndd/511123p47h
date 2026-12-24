// accountAndClaimGuards.test.ts: SEC-12, SEC-14, SEC-16 dan SEC-20.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

const purge = vi.hoisted(() => vi.fn());
vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n, dispatchOrderOutcomeEmails: vi.fn() }));
vi.mock('../../supabase/functions/_shared/waNotify.ts', () => ({ dispatchAutomatedWhatsApp: vi.fn() }));
vi.mock('../../supabase/functions/_shared/fileUploadSecurity.ts', () => ({}));
vi.mock('../../supabase/functions/_shared/policyLinkServer.ts', () => ({ issuePolicyLink: vi.fn() }));
vi.mock('../../supabase/functions/_shared/r2.ts', () => ({ r2ConfigFromEnv: () => null }));
vi.mock('../../supabase/functions/data-gateway/actions/accountFilePurge.ts', () => ({ purgeUserFiles: purge }));
vi.mock('../../supabase/functions/data-gateway/actions/signupEmail.ts', () => ({ createInvitedAuthUser: vi.fn(), sendAccountInvite: vi.fn() }));
const { handleAdminAction } = await loadAction('admin.ts');
const { handleClaimsAction } = await loadAction('claims.ts');
const { handleInsurersAction } = await loadAction('insurers.ts');
beforeEach(() => purge.mockReset().mockResolvedValue({}));

describe('SEC-16: hapus pengguna', () => {
  const run = async (callerRole: string, targetRole: string) => {
    const db = fakeDb({ sp_users: [{ id: 't', role: targetRole, email: 't@contoh.id', name: 'T' }] }) as any;
    db.auth = { admin: { deleteUser: vi.fn().mockResolvedValue({}) } };
    const res = await handleAdminAction('admin_delete_user', fakeCtx(db, { id: 'x', role: callerRole }, { user_id: 't' }));
    return { res, left: db.tables.sp_users.length };
  };
  it('ADMIN tidak bisa menghapus ADMIN atau MASTER_ADMIN', async () => {
    for (const role of ['ADMIN', 'MASTER_ADMIN']) expect(await run('ADMIN', role)).toMatchObject({ res: { status: 403 }, left: 1 });
    expect(purge).not.toHaveBeenCalled();
  });
  it('akun yang dihapus kehilangan berkas KYC-nya, dan kegagalannya dilaporkan', async () => {
    expect((await run('MASTER_ADMIN', 'ADMIN')).res.body.data.files_deleted).toBe(true);
    expect(purge).toHaveBeenCalledWith(expect.anything(), 't', null);
    purge.mockRejectedValueOnce(new Error('down'));
    expect((await run('ADMIN', 'AGENT')).res.body.data.files_deleted).toBe(false);
  });
});

describe('SEC-12: klaim untuk pemiliknya', () => {
  it('tanpa catatan internal dan laporan foto rinci', async () => {
    const db = fakeDb({ sp_claims: [{ id: 'c', user_id: 'u', deleted_at: null, status: 'SUBMITTED', ai_fraud_score: 10, admin_notes: 'internal', ai_photo_reports: [{}] }] });
    const [claim] = (await handleClaimsAction('get_my_claims', fakeCtx(db, { id: 'u', role: 'CUSTOMER' }))).body.data;
    expect(claim).toMatchObject({ id: 'c', status: 'SUBMITTED', ai_fraud_score: 10 });
    expect(claim).not.toHaveProperty('admin_notes');
    expect(claim).not.toHaveProperty('ai_photo_reports');
  });
});

describe('SEC-14: email PIC asuransi', () => {
  const TOKEN = '3f2c1b7a-9d4e-4c8b-8a51-0e6f7d9c2b11';
  const run = async (pic_email: string) => {
    const { sha256Hex } = await import('../../supabase/functions/_shared/insurerLogin');
    const db = fakeDb({
      sp_insurer_auth_tokens: [{ id: 't', insurer_id: 'i', email: 'lama@asuransi.id', token_hash: await sha256Hex(TOKEN), expires_at: new Date(Date.now() + 1e6).toISOString() }],
      sp_insurers: [{ id: 'i', name: 'PT A', pic_email: 'lama@asuransi.id' }],
    });
    const res = await handleInsurersAction('insurer_update_profile', fakeCtx(db, { id: '', role: '' }, { token: TOKEN, pic_name: 'Sari', pic_email }));
    return { res, ins: db.tables.sp_insurers[0], notes: db.tables.sp_admin_notifications ?? [] };
  };
  it('alamat login tidak berubah, admin diberi tahu, kolom lain tersimpan', async () => {
    const { res, ins, notes } = await run('penyerang@lain.id');
    expect(res.body.data.pic_email_requested).toBe(true);
    expect(ins).toMatchObject({ pic_email: 'lama@asuransi.id', pic_name: 'Sari' });
    expect(notes[0]).toMatchObject({ type: 'INSURER_PIC_EMAIL_REQUEST' });
  });
  it('menyimpan profil tanpa mengganti email tidak memicu permintaan', async () => {
    const { res, notes } = await run('Lama@asuransi.id');
    expect(res.status).toBe(200);
    expect(res.body.data.pic_email_requested).toBeUndefined();
    expect(notes).toEqual([]);
  });
});

describe('SEC-20: server lokal', () => {
  it('tidak punya mesin persetujuan otomatis atau kunci service role', () => {
    const src = readFileSync(join(process.cwd(), 'server.ts'), 'utf8');
    expect(src).not.toMatch(/aiAdminEngine|runAIAdminTick|api\/ai-admin|SERVICE_ROLE/);
    expect(existsSync(join(process.cwd(), 'services/aiAdminEngine.ts'))).toBe(false);
  });
});
