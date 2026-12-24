// quotationBankAccount.test.tsx: rekening di halaman penawaran resmi tidak pernah
// berasal dari ketikan agen atau klien B2B (SEC-06).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  enforceQuotationPayment, QUOTATION_BANK_EDITOR_ROLES, SUREPATH_BANK,
} from '../../supabase/functions/_shared/quotationPayment';
import QuotationPaymentSelector from '../../components/shared/QuotationPaymentSelector';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

vi.mock('../quotationService', () => ({
  fetchPublicQuotation: vi.fn(), confirmPublicQuotation: vi.fn(),
}));
const { handleQuotationsAction } = await loadAction('quotations.ts');

const EVIL = '0987654321';
const typed = (over = {}) => ({
  quotationNumber: 'QS-2026-001', paymentMethod: 'INSURER_BANK', bankName: `BANK X ${EVIL}`, bankNameShort: 'X',
  bankAccount: EVIL, bankAccountName: 'Penipu', paymentNote: `Transfer ke ${EVIL}`, transferMemo: `Transfer ke ${EVIL}`, ...over,
});

describe('enforceQuotationPayment', () => {
  it('hanya admin dan finance yang boleh menulis rekening', () => {
    expect([...QUOTATION_BANK_EDITOR_ROLES].sort()).toEqual(['ADMIN', 'FINANCE', 'FINANCE_DIRECTOR', 'FINANCE_MANAGER', 'MASTER_ADMIN']);
    expect(enforceQuotationPayment(typed(), 'ADMIN').bankAccount).toBe(EVIL);
  });

  it.each(['AGENT', 'B2B_CLIENT', 'CUSTOMER', 'OPERATOR', 'INSURANCE_ADMIN', null])('%s: ketikan rekening tidak pernah lolos', (role) => {
    for (const method of ['INSURER_BANK', 'SUREPATH_BANK', 'PAYMENT_GATEWAY', undefined, 'aneh']) {
      expect(JSON.stringify(enforceQuotationPayment(typed({ paymentMethod: method }), role)), String(method)).not.toContain(EVIL);
    }
    // Celah lama: penanda gateway di nomor rekening meloloskan kolom lain.
    const viaGateway = typed({ paymentMethod: undefined, bankAccount: 'Bayar via QR / Link E-Quotation' });
    expect(JSON.stringify(enforceQuotationPayment(viaGateway, role))).not.toContain(EVIL);
  });

  it('bank asuransi tanpa rekening terkelola: tidak ada rekening, ditandai menunggu instruksi', () => {
    const out = enforceQuotationPayment(typed(), 'AGENT');
    expect(out).toMatchObject({ bankName: null, bankAccount: null, bankAccountName: null, paymentAccountPending: true });
  });

  it('rekening SurePath memakai data resmi, dan hasilnya sama bila diterapkan dua kali', () => {
    const out = enforceQuotationPayment(typed({ paymentMethod: 'SUREPATH_BANK' }), 'AGENT');
    expect(out).toMatchObject({ ...SUREPATH_BANK, paymentAccountPending: false });
    expect(enforceQuotationPayment(out, 'AGENT')).toEqual(out);
  });
});

describe('gateway penawaran', () => {
  const agent = { id: 'a1', role: 'AGENT', verified: false };
  const load = async (db: ReturnType<typeof fakeDb>) =>
    (await handleQuotationsAction('get_public_quotation', fakeCtx(db, { id: '', role: null }, { code: 'abcd1234efgh' }))).body.data.payload;

  it('penawaran lama yang memuat ketikan agen tampil tanpa rekening itu', async () => {
    const db = fakeDb({ sp_users: [agent], sp_quotations: [{ code: 'abcd1234efgh', status: 'VIEWED', created_by: 'a1', payload: typed() }] });
    const payload = await load(db);
    expect(JSON.stringify(payload)).not.toContain(EVIL);
    expect(payload).toMatchObject({ bankAccount: null, paymentAccountPending: true });
  });

  it('pembuat yang tidak dikenal diperlakukan sebagai bukan staf; rekening dari admin tetap tampil', async () => {
    const row = { code: 'abcd1234efgh', status: 'VIEWED', payload: typed() };
    expect(JSON.stringify(await load(fakeDb({ sp_quotations: [{ ...row, created_by: null }] })))).not.toContain(EVIL);
    const byAdmin = fakeDb({ sp_users: [{ id: 'm', role: 'ADMIN' }], sp_quotations: [{ ...row, created_by: 'm' }] });
    expect((await load(byAdmin)).bankAccount).toBe(EVIL);
  });

  it('kedua gateway menyaring saat simpan dan saat baca', () => {
    for (const f of ['data-gateway/actions/quotations.ts', 'quotations-gateway/index.ts']) {
      const src = readFileSync(join(process.cwd(), 'supabase/functions', f), 'utf8');
      expect(src.match(/enforceQuotationPayment\(/g)!.length, f).toBeGreaterThanOrEqual(2);
      expect(src, f).toContain("'paymentAccountPending'");
    }
  });
});

describe('layar', () => {
  it('pemilih pembayaran tidak lagi punya kolom rekening', () => {
    const onChange = vi.fn();
    const { rerender } = render(<QuotationPaymentSelector value={{ method: 'SUREPATH_BANK' }} onChange={onChange} insurerName="PT Contoh" />);
    fireEvent.click(screen.getByText('Bank Asuransi'));
    expect(onChange).toHaveBeenCalledWith({ method: 'INSURER_BANK' });
    rerender(<QuotationPaymentSelector value={{ method: 'INSURER_BANK' }} onChange={onChange} insurerName="PT Contoh" />);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getByText(/instruksi pembayaran resmi/i)).toBeTruthy();
  });

  it('halaman publik menjelaskan bila rekening belum ada', () => {
    const src = readFileSync(join(process.cwd(), 'components/public/EQuotationPage.tsx'), 'utf8');
    // Tampilannya diuji di truthfulCopy.test.tsx.
    expect(src).toContain('paymentAccountPending');
    expect(src).toMatch(/Jangan transfer sebelum menerimanya/i);
  });
});
