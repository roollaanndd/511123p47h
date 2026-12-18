/**
 * b2bAccessHardening.test.ts — audit B2B 2026-12-13 (v2.30.1).
 *
 * Mengunci empat perbaikan kebocoran data B2B:
 *  1. Staf asuransi yang ditautkan (INSURANCE_ADMIN + app_metadata.insurer_id)
 *     bukan "admin" di aksi B2B lintas klien.
 *  2. Insurer hanya menerima URL bertanda tangan untuk berkas di folder
 *     `<client_id>/<submission_id>/` pengajuan yang ditugaskan.
 *  3. Klien B2B tidak lagi punya akses ke proxy WA CRM bersama.
 *  4. Migrasi menghapus kebijakan unggah longgar dan mengunci berkas sumber.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  insurerIdFromAppMetadata,
  isB2BStaff,
  isInsurerLinkedAccount,
  isSubmissionDocumentPath,
} from '../../supabase/functions/_shared/b2bAccess';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('isB2BStaff', () => {
  it('staf SurePath (termasuk INSURANCE_ADMIN tanpa tautan) tetap staf B2B', () => {
    expect(isB2BStaff({ isAdmin: true, role: 'ADMIN', insurerId: null })).toBe(true);
    expect(isB2BStaff({ isAdmin: true, role: 'OPERATOR' })).toBe(true);
    expect(isB2BStaff({ isAdmin: true, role: 'INSURANCE_ADMIN', insurerId: '' })).toBe(true);
  });

  it('INSURANCE_ADMIN yang ditautkan ke insurer bukan staf B2B', () => {
    const c = { isAdmin: true, role: 'INSURANCE_ADMIN', insurerId: 'ins-oona' };
    expect(isInsurerLinkedAccount(c)).toBe(true);
    expect(isB2BStaff(c)).toBe(false);
  });

  it('non-admin tidak pernah staf B2B', () => {
    expect(isB2BStaff({ isAdmin: false, role: 'B2B_CLIENT' })).toBe(false);
  });

  it('insurer_id hanya dibaca dari string yang tidak kosong', () => {
    expect(insurerIdFromAppMetadata({ insurer_id: ' abc ' })).toBe('abc');
    expect(insurerIdFromAppMetadata({ insurer_id: '' })).toBeNull();
    expect(insurerIdFromAppMetadata({ insurer_id: 42 })).toBeNull();
    expect(insurerIdFromAppMetadata(null)).toBeNull();
  });
});

describe('isSubmissionDocumentPath', () => {
  it('menerima berkas di folder klien dan pengajuan yang sama', () => {
    expect(isSubmissionDocumentPath('c1/s1/ktp-1.pdf', 'c1', 's1')).toBe(true);
  });

  it('menolak jalur milik klien atau pengajuan lain', () => {
    expect(isSubmissionDocumentPath('c2/s9/ktp.pdf', 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath('c1/s2/ktp.pdf', 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath('c1/bulk-source/x.xlsx', 'c1', 's1')).toBe(false);
  });

  it('menolak traversal, jalur absolut dan nilai kosong', () => {
    expect(isSubmissionDocumentPath('c1/s1/../../c2/s9/a.pdf', 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath('/c1/s1/a.pdf', 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath('c1/s1/', 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath(null, 'c1', 's1')).toBe(false);
    expect(isSubmissionDocumentPath('c1/s1/a.pdf', undefined, 's1')).toBe(false);
  });
});

describe('sumber gateway memakai pemeriksaan staf B2B', () => {
  it('modul B2B mematikan isAdmin untuk akun asuransi yang ditautkan', () => {
    for (const rel of ['actions/b2bBulk.ts', 'actions/b2bSettings.ts']) {
      const src = read(`supabase/functions/data-gateway/${rel}`);
      expect(src, rel).toContain('const caller = { ...ctx.caller, isAdmin: isB2BStaff(ctx.caller) };');
      expect(src, rel).not.toContain('const { db, params, caller } = ctx;');
    }
  });

  it('aksi pengajuan B2B di misc.ts memakai isB2BStaff', () => {
    const src = read('supabase/functions/data-gateway/actions/misc.ts');
    for (const action of ['admin_update_b2b_submission', 'b2b_create_submission', 'b2b_update_draft_submission', 'admin_create_b2b_quote']) {
      const start = src.indexOf(`case '${action}'`);
      expect(start, action).toBeGreaterThanOrEqual(0);
      const block = src.slice(start, src.indexOf("case '", start + 10));
      expect(block, action).toContain('isB2BStaff(caller)');
      expect(block, action).not.toContain('caller.isAdmin');
    }
  });

  it('caller gateway membawa insurerId dari app_metadata', () => {
    const idx = read('supabase/functions/data-gateway/index.ts');
    expect(idx).toContain('insurerIdFromAppMetadata(userData.user.app_metadata)');
    expect(idx).toMatch(/isFinanceAdmin: FINANCE_ROLES\.includes\(spUser\?\.role \?\? ''\), insurerId,/);
  });

  it('insurer hanya menandatangani jalur dokumen pengajuannya', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(src).toContain('isSubmissionDocumentPath(doc.file_path, owner?.client_id, doc.submission_id)');
  });

  it('pembayaran klien tidak membawa biaya Xendit', () => {
    const src = read('supabase/functions/data-gateway/actions/b2bBulk.ts');
    const start = src.indexOf("case 'b2b_my_payments'");
    const block = src.slice(start, src.indexOf("case '", start + 10));
    expect(block).not.toMatch(/select\([^)]*xendit_fee/);
  });

  it('pembayaran klien hanya memilih kolom yang valid di sp_policy_orders dan sp_payments', () => {
    const src = read('supabase/functions/data-gateway/actions/b2bBulk.ts');
    const start = src.indexOf("case 'b2b_my_payments'");
    const block = src.slice(start, src.indexOf("case '", start + 10));
    expect(block).not.toMatch(/from\('sp_policy_orders'\)[\s\S]*?select\([^)]*premium_amount/);
    expect(block).toMatch(/from\('sp_policy_orders'\)[\s\S]*?select\([^)]*total_premium/);
    expect(block).not.toMatch(/from\('sp_payments'\)[\s\S]*?select\([^)]*expired_at/);
    expect(block).toMatch(/from\('sp_payments'\)[\s\S]*?select\([^)]*amount/);
  });

  it('tagihan massal: pemilik lama (sp_users.id) dikenali, staf asuransi tidak', () => {
    const src = read('supabase/functions/create-b2b-bulk-invoice/index.ts');
    expect(src).toContain('batch.client_id === caller.profileId');
    expect(src).toContain('!isB2BStaff(caller)');
  });
});

describe('migrasi 20261218_b2b_access_hardening', () => {
  const sql = read('supabase/migrations/20261218_b2b_access_hardening.sql');

  it('menghapus kebijakan unggah yang membolehkan semua akun login', () => {
    expect(sql).toContain('DROP POLICY IF EXISTS b2b_storage_upload ON storage.objects;');
    expect(sql).not.toMatch(/CREATE POLICY b2b_storage_upload/);
  });

  it('kebijakan admin B2B mengecualikan akun asuransi yang ditautkan', () => {
    for (const p of ['b2b_sub_admin_all', 'b2b_quote_admin_all', 'b2b_doc_admin_all', 'sp_b2b_documents_admin_all', 'b2b_storage_select', 'b2b_docs_owner_select']) {
      const start = sql.indexOf(`CREATE POLICY ${p} `);
      expect(start, p).toBeGreaterThanOrEqual(0);
      const block = sql.slice(start, sql.indexOf(';', start));
      expect(block, p).toContain('NOT public.jwt_insurer_linked()');
    }
  });

  it('dokumen klien wajib di folder pengajuannya dan berkas sumber terkunci', () => {
    expect(sql).toMatch(/file_path LIKE \(\(SELECT auth\.uid\(\)\)::text \|\| '\/' \|\| submission_id::text \|\| '\/%'\)/);
    expect(sql).toMatch(/b2b_storage_delete[\s\S]*<> 'bulk-source'/);
  });
});

describe('unggahan B2B memakai gateway tervalidasi', () => {
  it('dokumen pengajuan dan berkas sumber tidak menulis Storage dari klien', () => {
    const storage = read('services/storage.ts');
    const docFn = storage.slice(storage.indexOf('export async function uploadB2BDocument'));
    expect(docFn.slice(0, 2500)).toContain('uploadFileViaGateway');
    expect(docFn.slice(0, 2500)).not.toContain('.upload(');
    const bulk = read('services/b2bBulk.ts');
    const fn = bulk.slice(bulk.indexOf('export async function uploadB2BBulkSourceFile'));
    expect(fn.slice(0, 2500)).toContain('uploadFileViaGateway');
    expect(fn.slice(0, 2500)).not.toContain('.upload(');
    expect(fn.slice(0, 2500)).not.toContain('upsert: true');
  });
});
