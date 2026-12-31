// v2.109: Operator bekerja di Admin dengan menu terbatas dan tidak pernah
// menyentuh uang. Batasnya dijaga server, bukan hanya menu yang disembunyikan.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  denyOperator, operatorMayDecide, trimForOperator, OPERATOR_ACTIONS, OPERATOR_NOTIFICATION_TYPES,
} from '../../supabase/functions/_shared/operatorScope';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const gateway = read('supabase/functions/data-gateway/index.ts');

describe('yang ditolak server untuk Operator', () => {
  it.each([
    // Uang mitra dan SurePath
    'admin_list_payments', 'admin_list_withdrawals', 'admin_approve_withdrawal', 'admin_reject_withdrawal', 'admin_list_commissions',
    'admin_create_commission', 'admin_set_commission_rate', 'award_coins', 'admin_stats', 'admin_analytics_data', 'admin_financial_reports',
    'admin_policy_revenue_report', 'finance_request_manual_commission', 'master_decide_manual_commission', 'get_agent_stats', 'get_my_payments',
    // Klien korporat, akun, dan pengaturan
    'admin_b2b_bulk_list_batches', 'admin_b2b_bulk_assign_insurer', 'admin_list_users', 'admin_update_user', 'admin_create_internal_user',
    'admin_list_tier_requests', 'admin_approve_tier_request', 'admin_save_ojk_rate_set', 'admin_backup_export', 'admin_mark_all_notifications_read',
    // Order baru dan kabar atas nama orang lain
    'create_policy_order', 'create_notification', 'admin_create_notification',
    // Aturannya daftar izin, jadi action baru tertutup dulu
    'action_baru_yang_belum_ada',
  ])('%s', (action) => {
    expect(denyOperator(action, {}, 'OPERATOR')).toMatchObject({ code: 'OPERATOR_SCOPE' });
  });

  it('peran lain tidak disentuh', () => {
    for (const role of ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR', 'INSURANCE_ADMIN', 'MARKETING', 'AGENT', 'CUSTOMER', 'B2B_CLIENT', null, undefined]) {
      expect(denyOperator('admin_list_withdrawals', {}, role), String(role)).toBeNull();
    }
  });
});

describe('yang tetap bisa dikerjakan Operator', () => {
  it.each([
    'get_my_profile', 'get_my_notifications', 'admin_list_orders', 'admin_get_order', 'admin_send_insurer_review_link', 'documents_list', 'documents_signed_url',
    'r2_download_url', 'admin_list_claims', 'admin_list_pending_agents', 'admin_list_agents', 'admin_get_agent_detail', 'admin_verify_agent',
    'staff_get_agent_kyc', 'staff_review_agent_kyc', 'list_contact_leads', 'update_contact_lead', 'admin_list_notifications', 'admin_mark_notification_read',
  ])('%s', (action) => {
    expect(OPERATOR_ACTIONS.has(action)).toBe(true);
    expect(denyOperator(action, {}, 'OPERATOR')).toBeNull();
  });

  it.each(['UNDER_REVIEW', 'APPROVED', 'REJECTED'])('memutus order menjadi %s', (status) => {
    expect(denyOperator('admin_update_order', { order_id: '1', status, reviewer_notes: 'Data sudah cocok' }, 'OPERATOR')).toBeNull();
  });

  it.each(['ISSUED', 'CANCELLED', 'SUBMITTED', '', undefined])('tidak bisa menerbitkan atau membatalkan order (%s)', (status) => {
    expect(denyOperator('admin_update_order', { order_id: '1', status }, 'OPERATOR')).toMatchObject({ code: 'OPERATOR_SCOPE' });
  });

  it.each(['policy_number', 'policy_document_url', 'sp_policy_id', 'issued_at'])('tidak bisa menitipkan %s saat menyetujui', (kolom) => {
    expect(denyOperator('admin_update_order', { order_id: '1', status: 'APPROVED', [kolom]: 'x' }, 'OPERATOR')).toMatchObject({ code: 'OPERATOR_SCOPE' });
  });

  it('klaim hanya diperiksa; menyetujui, menolak, dan mencatat pembayaran ada di Admin', () => {
    expect(denyOperator('admin_update_claim', { claim_id: '1', status: 'UNDER_REVIEW', adjuster_notes: 'Mohon kirim foto STNK' }, 'OPERATOR')).toBeNull();
    for (const status of ['APPROVED', 'REJECTED', 'PAID', 'SUBMITTED', undefined]) {
      expect(denyOperator('admin_update_claim', { claim_id: '1', status }, 'OPERATOR'), String(status)).toMatchObject({ code: 'OPERATOR_SCOPE' });
    }
  });

  it('berkas yang sudah diputus tidak dibuka lagi', () => {
    for (const s of ['SUBMITTED', 'UNDER_REVIEW']) expect(operatorMayDecide(s)).toBe(true);
    for (const s of ['APPROVED', 'REJECTED', 'ISSUED', 'PAID', 'CANCELLED', null, undefined]) expect(operatorMayDecide(s), String(s)).toBe(false);
  });
});

describe('uang tidak ikut terkirim ke Operator', () => {
  it('komisi, koin, dan biaya dibuang di kedalaman mana pun; premi tetap ada', () => {
    const asal = {
      data: [{
        id: 'o1', client_name: 'Budi Contoh', total_premium: 4_250_000, commission_rate: 0.15, commission_amount: 600_000, coin_reward: 40, commission_credited_at: null,
        admin_fee: 50_000, application_fee: 25_000, vehicle_details: { plate: 'B 1234 ABC', commission_preview: 1, revisions: [{ notes: 'ok', coin_reward: 2 }] },
      }],
    };
    const hasil = trimForOperator('admin_list_orders', asal) as typeof asal;
    expect(hasil.data[0]).toEqual({
      id: 'o1', client_name: 'Budi Contoh', total_premium: 4_250_000,
      vehicle_details: { plate: 'B 1234 ABC', revisions: [{ notes: 'ok' }] },
    });
    // Baris aslinya tidak diubah: respons yang sama dipakai pencatat aktivitas.
    expect(asal.data[0].commission_amount).toBe(600_000);
  });

  it('saldo, target, dan override mitra dibuang', () => {
    const { data } = trimForOperator('admin_get_agent_detail', {
      data: { agent: { id: 'a1', name: 'Rina Contoh', verified: true, commission_rate: 0.1, coins_balance: 90, override_commission_total: 5, monthly_target: 10 }, agreements: [] },
    }) as { data: { agent: Record<string, unknown> } };
    expect(data.agent).toEqual({ id: 'a1', name: 'Rina Contoh', verified: true });
  });

  it('kabar tentang uang tidak ikut, dan kunci tautan tinjau dibuang', () => {
    const { data } = trimForOperator('admin_list_notifications', {
      data: [
        { id: '1', type: 'NEW_ORDER', title: 'Order baru', review_url: 'https://contoh/review/abc' }, { id: '2', type: 'NEW_WITHDRAWAL', title: 'Penarikan baru' },
        { id: '3', type: 'PAYMENT_CONFIRMED', title: 'Dibayar' }, { id: '4', type: 'MANUAL_CREDIT_REQUEST', title: 'Komisi' }, { id: '5', type: 'NEW_CLAIM', title: 'Klaim baru' },
        { id: '6', type: 'B2B_BULK_PAID', title: 'Armada' }, { id: '7', type: null, title: 'Tanpa jenis' },
      ],
    }) as { data: Array<Record<string, unknown>> };
    expect(data).toEqual([{ id: '1', type: 'NEW_ORDER', title: 'Order baru' }, { id: '5', type: 'NEW_CLAIM', title: 'Klaim baru' }]);
    expect([...OPERATOR_NOTIFICATION_TYPES].some((t) => /PAY|COMMISSION|WITHDRAW|CREDIT|COIN|BILLING|B2B/.test(t))).toBe(false);
  });

  it('bentuk lain dikembalikan apa adanya', () => {
    for (const isi of [null, undefined, 'x', 3, true, { error: 'Order not found' }]) expect(trimForOperator('admin_get_order', isi)).toEqual(isi);
  });
});

describe('terpasang di data-gateway', () => {
  it('gerbangnya berjalan sebelum modul action mana pun', () => {
    const gate = gateway.indexOf('denyOperator(action, params, caller.role)');
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(gateway.indexOf('await handleUsersAction('));
    expect(gate).toBeLessThan(gateway.indexOf('await handleAdminAction('));
  });

  it('setiap jawaban untuk Operator lewat penyaring', () => {
    expect(gateway).toMatch(/caller\.role === OPERATOR_ROLE\s*\?\s*trimForOperator\(action, result\.body\)\s*:\s*result\.body/);
    expect(gateway.match(/return json\(result\.body/g)).toBeNull();
  });

  it('status berkas diperiksa di server sebelum Operator mengubahnya', () => {
    for (const f of ['orders', 'claims']) expect(read(`supabase/functions/data-gateway/actions/${f}.ts`), f).toContain('operatorMayDecide(');
    expect(read('supabase/functions/data-gateway/actions/notifications.ts')).toContain('OPERATOR_NOTIFICATION_TYPES');
  });
});

describe('aturan basis data', () => {
  const sql = read('supabase/migrations/20261231090000_operator_tanpa_notifikasi_uang.sql');
  it('kabar admin tidak lagi terbaca langsung dari tabel oleh Operator', () => {
    for (const p of ['sp_admin_notifications_staff_select', 'sp_admin_notifications_staff_update']) expect(sql).toContain(p);
    expect(sql).toContain('is_admin()');
    expect(sql).not.toMatch(/USING \(\s*(public\.)?is_staff\(\)/);
  });
});
