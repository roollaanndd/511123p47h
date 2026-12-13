// v2.31.0 "terbit dulu, lalu bayar": tagihan premi keluar saat e-polis terbit,
// ada batas bayar, pengingat, pembatalan otomatis, dan komisi cair setelah lunas.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  canCreateInvoice, isAwaitingPayment, isOrderPaid, issuedPaymentNote, planPaymentCron,
  paymentReminderMessage, paymentExpiredMessage, daysUntilDue, formatDueDate, PAYMENT_TERM_DAYS,
} from '../../supabase/functions/_shared/orderPayment';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-13T05:00:00Z');
const due = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

describe('orderPayment helpers', () => {
  it('tagihan boleh dibuat untuk order yang belum lunas, termasuk yang sudah terbit', () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED']) {
      expect(canCreateInvoice({ status, payment_status: 'UNPAID' })).toEqual({ ok: true });
    }
  });

  it('tagihan ditolak untuk order lunas, batal, ditolak atau terhapus', () => {
    expect(canCreateInvoice({ status: 'ISSUED', payment_status: 'PAID' }).ok).toBe(false);
    expect(canCreateInvoice({ status: 'CANCELLED', payment_status: 'UNPAID' }).ok).toBe(false);
    expect(canCreateInvoice({ status: 'REJECTED', payment_status: 'UNPAID' }).ok).toBe(false);
    expect(canCreateInvoice({ status: 'ISSUED', deleted_at: NOW.toISOString() }).ok).toBe(false);
    expect(canCreateInvoice(null).ok).toBe(false);
  });

  it('menunggu bayar hanya untuk polis terbit yang belum lunas', () => {
    expect(isAwaitingPayment({ status: 'ISSUED', payment_status: 'UNPAID' })).toBe(true);
    expect(isAwaitingPayment({ status: 'ISSUED', payment_status: 'PAID' })).toBe(false);
    expect(isAwaitingPayment({ status: 'APPROVED', payment_status: 'UNPAID' })).toBe(false);
    expect(isOrderPaid({ payment_status: 'paid' })).toBe(true);
  });

  it('catatan terbit menyebut nominal dan batas bayar; agen diberi tahu kapan komisi cair', () => {
    const order = { status: 'ISSUED', payment_status: 'UNPAID', total_premium: 1_250_000, payment_due_at: '2026-12-27T05:00:00Z' };
    const agent = issuedPaymentNote(order, 'agent');
    const client = issuedPaymentNote(order, 'client');
    expect(client).toContain('1.250.000');
    expect(client).toContain(formatDueDate(order.payment_due_at));
    expect(client).not.toContain('Komisi');
    expect(agent).toContain('Komisi cair setelah premi lunas');
    expect(issuedPaymentNote({ ...order, payment_status: 'PAID' }, 'client')).toBe('');
  });

  it('batas bayar default 14 hari', () => {
    expect(PAYMENT_TERM_DAYS).toBe(14);
    expect(daysUntilDue(due(14), NOW)).toBe(14);
    expect(daysUntilDue(null, NOW)).toBeNull();
  });
});

describe('planPaymentCron', () => {
  const base = { status: 'ISSUED', payment_status: 'UNPAID', payment_reminder_count: 0 };

  it('tidak berbuat apa-apa bila masih jauh dari batas bayar', () => {
    expect(planPaymentCron({ ...base, payment_due_at: due(10) }, NOW)).toEqual({ kind: 'none' });
  });

  it('pengingat pertama 3 hari sebelum batas, lalu 1 hari sebelum', () => {
    expect(planPaymentCron({ ...base, payment_due_at: due(2.5) }, NOW)).toEqual({ kind: 'remind', daysLeft: 3, nextReminderCount: 1 });
    expect(planPaymentCron({ ...base, payment_reminder_count: 1, payment_due_at: due(2.5) }, NOW)).toEqual({ kind: 'none' });
    expect(planPaymentCron({ ...base, payment_reminder_count: 1, payment_due_at: due(0.5) }, NOW)).toEqual({ kind: 'remind', daysLeft: 1, nextReminderCount: 2 });
    expect(planPaymentCron({ ...base, payment_reminder_count: 2, payment_due_at: due(0.5) }, NOW)).toEqual({ kind: 'none' });
  });

  it('pengingat yang terlewat tidak dikirim dua kali', () => {
    expect(planPaymentCron({ ...base, payment_due_at: due(0.5) }, NOW)).toEqual({ kind: 'remind', daysLeft: 1, nextReminderCount: 2 });
  });

  it('batas bayar lewat → batalkan; order lunas atau belum terbit tidak disentuh', () => {
    expect(planPaymentCron({ ...base, payment_due_at: due(-0.1) }, NOW)).toEqual({ kind: 'expire' });
    expect(planPaymentCron({ ...base, payment_status: 'PAID', payment_due_at: due(-1) }, NOW)).toEqual({ kind: 'none' });
    expect(planPaymentCron({ ...base, status: 'APPROVED', payment_due_at: due(-1) }, NOW)).toEqual({ kind: 'none' });
    expect(planPaymentCron({ ...base, payment_due_at: null }, NOW)).toEqual({ kind: 'none' });
  });

  it('pesan pengingat dan pembatalan menyebut order-nya', () => {
    const o = { ...base, order_number: 'ORD-1', client_name: 'Budi', total_premium: 500_000, payment_due_at: due(1) };
    expect(paymentReminderMessage(o, 1, 'client')).toContain('ORD-1');
    expect(paymentReminderMessage(o, 1, 'client')).toContain('besok');
    expect(paymentExpiredMessage(o, 'agent')).toContain('ORD-1');
  });
});

describe('wiring', () => {
  it('migrasi mengatur tagihan, pencairan sekali per order dan pembatalan komisi', () => {
    const sql = read('supabase/migrations/20261218_issue_first_payment.sql');
    expect(sql).toContain("payment_status text NOT NULL DEFAULT 'UNPAID'");
    expect(sql).toContain('BEFORE UPDATE ON public.sp_policy_orders');
    expect(sql).toContain("v_comm_status IS DISTINCT FROM 'PAID'");
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.sp_settle_order_earnings');
  });

  it('invoice Xendit dan DOKU memakai aturan yang sama', () => {
    for (const f of ['create-xendit-invoice', 'create-doku-invoice']) {
      expect(read(`supabase/functions/${f}/index.ts`)).toContain('canCreateInvoice(');
    }
  });

  it('webhook menandai lunas tanpa mengkreditkan komisi sendiri', () => {
    for (const f of ['xendit-webhook', 'doku-webhook']) {
      const src = read(`supabase/functions/${f}/index.ts`);
      expect(src).toContain("payment_status: 'PAID'");
      expect(src).not.toMatch(/rpc\('credit_agent_wallet'/);
    }
  });

  it('cron mengingatkan dan membatalkan polis yang tidak dibayar', () => {
    const src = read('supabase/functions/insurer-reminder-cron/index.ts');
    expect(src).toContain('planPaymentCron(');
    expect(src).toContain("cancel_reason: 'UNPAID_PREMIUM'");
    expect(src).toContain(".eq('payment_reminder_count'");
  });

  it('admin tidak lagi mengkreditkan komisi dan koin saat menerbitkan polis', () => {
    const src = read('components/admin/PolicyOrdersAdmin.tsx');
    expect(src).not.toContain('addCommission(');
    expect(src).not.toContain('awardCoins(');
  });

  it('komisi order belum lunas tidak bisa ditandai cair manual', () => {
    expect(read('supabase/functions/data-gateway/actions/admin.ts')).toContain('Premi order ini belum lunas');
  });

  it('insurer tidak melihat kapan komisi agen cair', () => {
    expect(read('supabase/functions/data-gateway/actions/insurers.ts')).toContain("'commission_credited_at'");
  });
});
