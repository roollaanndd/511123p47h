// v2.81.1: akun Admin Perusahaan Asuransi hanya bekerja di Portal Asuransi.
// Sesi Supabase-nya tidak boleh membuka data mitra, nasabah, atau komisi.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { denyInsurerAccount, INSURER_ACCOUNT_ACTIONS } from '../../supabase/functions/_shared/insurerAccount';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const gateway = read('supabase/functions/data-gateway/index.ts');

describe('gerbang akun Admin Asuransi di data-gateway', () => {
  it.each([
    'admin_list_users', 'admin_get_user', 'admin_list_agents', 'admin_get_agent_detail',
    'admin_list_pending_agents', 'admin_list_orders', 'admin_get_order', 'admin_list_claims',
    'admin_list_commissions', 'staff_get_agent_kyc', 'admin_save_ojk_rate_set', 'list_my_clients',
    'documents_signed_url', 'action_baru_yang_belum_ada',
  ])('%s ditolak untuk INSURANCE_ADMIN', (action) => {
    expect(denyInsurerAccount(action, 'INSURANCE_ADMIN')).toMatchObject({ code: 'USE_INSURER_APP' });
  });

  it('hanya profil sendiri yang boleh', () => {
    expect([...INSURER_ACCOUNT_ACTIONS].sort()).toEqual(['ensure_profile', 'get_my_profile']);
    for (const action of INSURER_ACCOUNT_ACTIONS) expect(denyInsurerAccount(action, 'INSURANCE_ADMIN')).toBeNull();
  });

  it('peran lain tidak disentuh', () => {
    for (const role of ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR', 'OPERATOR',
      'MARKETING', 'AGENT', 'CUSTOMER', 'B2B_CLIENT', null, undefined]) {
      expect(denyInsurerAccount('admin_list_agents', role), String(role)).toBeNull();
    }
  });

  it('gerbangnya berjalan sebelum modul action mana pun', () => {
    const gate = gateway.indexOf('denyInsurerAccount(action, caller.role)');
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(gateway.indexOf('await handleUsersAction('));
    expect(gate).toBeLessThan(gateway.indexOf('await handleAdminAction('));
  });

  it('INSURANCE_ADMIN tidak lagi dihitung admin', () => {
    for (const src of [gateway, read('supabase/functions/_shared/auth.ts')]) {
      const roles = src.match(/const ADMIN_ROLES = \[([^\]]+)\]/)?.[1] ?? '';
      expect(roles).toContain("'MASTER_ADMIN'");
      expect(roles).not.toContain('INSURANCE_ADMIN');
    }
    expect(gateway.match(/const RATE_ADMIN_ROLES = \[([^\]]+)\]/)?.[1]).not.toContain('INSURANCE_ADMIN');
  });

  it('action portal asuransi tetap publik (token asuransi), jadi tidak kena gerbang', () => {
    const pub = gateway.slice(gateway.indexOf('const PUBLIC_ACTIONS'), gateway.indexOf(']);', gateway.indexOf('const PUBLIC_ACTIONS')));
    for (const action of ['insurer_request_login_code', 'insurer_verify_login_code', 'get_insurer_dashboard',
      'insurer_submit_decision_authed', 'insurer_list_claims', 'insurer_update_claim', 'insurer_upload_policy']) {
      expect(pub, action).toContain(`'${action}'`);
    }
  });
});

describe('aturan basis data', () => {
  const sql = read('supabase/migrations/20261225040000_insurance_admin_scope.sql');

  it('is_admin() memuat semua staf SurePath kecuali OPERATOR, tanpa INSURANCE_ADMIN', () => {
    const roles = sql.match(/AND role IN \(([^)]+)\)/)?.[1] ?? '';
    expect(roles.split(',').map((r) => r.trim().replace(/'/g, '')).sort())
      .toEqual(['ADMIN', 'FINANCE', 'FINANCE_DIRECTOR', 'FINANCE_MANAGER', 'MASTER_ADMIN']);
  });

  it('kebijakan yang menyebut peran itu dipersempit, dan gagal keras bila bentuknya asing', () => {
    expect(sql).toContain('ALTER POLICY');
    expect(sql).toContain('RAISE EXCEPTION');
  });
});
