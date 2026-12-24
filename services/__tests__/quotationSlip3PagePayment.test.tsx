import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { buildQuotationSlipDocument } from '../quotationSlipPdf';
import { fromAgentQuote } from '../quotationSlipAdapter';
import { resolveQuotationPayment, SUREPATH_DEFAULT_BANK } from '../quotationPayment';
import QuotationPaymentSelector from '../../components/shared/QuotationPaymentSelector';

const ZURICH_LOGO_DATA_URL =
  'data:image/png;base64,' +
  fs.readFileSync(path.join(process.cwd(), 'public/insurer-logos/zurich.png')).toString('base64');

const BASE_AGENT_QUOTE = {
  quoteNumber: 'QS/SP/2026/XII/1088',
  validUntil: '2027-01-05',
  clientName: 'PT Nusantara Logistik Armada',
  clientPhone: '0812-8899-0011',
  clientAddress: 'Jl. Jenderal Sudirman Kav. 52, Jakarta Selatan',
  agentName: 'Raka Pratama',
  agentCode: 'SP-AGT-0912',
  agentPhone: '0811-2233-4455',
  product: 'CAR',
  vehicleBrand: 'Toyota',
  vehicleModel: 'Innova Zenix Q Hybrid',
  vehicleYear: 2025,
  vehiclePlate: 'B 1928 SPJ',
  vehiclePrice: 620_000_000,
  coverageType: 'COMPREHENSIVE' as const,
  zone: 2,
  ojkRate: 0.0208,
  rateBand: 'MID' as const,
  providerName: 'PT Zurich Asuransi Indonesia Tbk',
  insurerLogoUrl: ZURICH_LOGO_DATA_URL,
  brandMode: 'INSURER' as const,
  rows: [
    { label: 'Premi Dasar', amount: 12_896_000 },
    { label: 'Perluasan Banjir', amount: 465_000 },
    { label: 'TPL 25 Juta', amount: 250_000 },
    { label: 'Biaya Polis', amount: 50_000 },
    { label: 'Materai', amount: 10_000 },
  ],
  discountAmount: 1_289_600,
  totalPremium: 12_381_400,
};

describe('Executive 3-page quotation slip PDF & selectable payment routing', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    // Avoid remote Unsplash fetches in unit tests
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves all three official payment channels accurately', () => {
    const sp = resolveQuotationPayment({ method: 'SUREPATH_BANK' }, 'Zurich');
    expect(sp.paymentMethod).toBe('SUREPATH_BANK');
    expect(sp.bankAccount).toBe(SUREPATH_DEFAULT_BANK.bankAccount);
    expect(sp.bankAccountName).toBe(SUREPATH_DEFAULT_BANK.bankAccountName);

    const gw = resolveQuotationPayment({ method: 'PAYMENT_GATEWAY' }, 'Zurich');
    expect(gw.paymentMethod).toBe('PAYMENT_GATEWAY');
    // Belum ada gateway: penawaran lama tidak boleh menjanjikan bayar otomatis.
    expect(JSON.stringify(gw)).not.toMatch(/DOKU|QRIS|Virtual Account|Otomatis/i);
    expect(gw.paymentNote).toContain('petunjuk pembayaran resmi');

    const ins = resolveQuotationPayment(
      {
        method: 'INSURER_BANK',
        bankName: 'BANK MANDIRI',
        bankAccount: '122-00-0998877-1',
        bankAccountName: 'PT Zurich Asuransi Indonesia Tbk',
      },
      'PT Zurich Asuransi Indonesia Tbk',
    );
    expect(ins.paymentMethod).toBe('INSURER_BANK');
    expect(ins.bankName).toBe('BANK MANDIRI');
    expect(ins.bankNameShort).toBe('MANDIRI');
    expect(ins.bankAccount).toBe('122-00-0998877-1');
    expect(ins.bankAccountName).toBe('PT Zurich Asuransi Indonesia Tbk');
  });

  it('generates a 3-page executive PDF for SurePath Bank, DOKU Gateway, and Insurer Bank transfer', async () => {
    for (const payment of [
      { method: 'SUREPATH_BANK' as const },
      { method: 'PAYMENT_GATEWAY' as const },
      {
        method: 'INSURER_BANK' as const,
        bankName: 'BANK MANDIRI',
        bankAccount: '122-00-0998877-1',
        bankAccountName: 'PT Zurich Asuransi Indonesia Tbk',
      },
    ]) {
      const slip = fromAgentQuote({ ...BASE_AGENT_QUOTE, payment });
      const doc = await buildQuotationSlipDocument(slip);
      expect(doc.getNumberOfPages()).toBe(3);
      expect(slip.paymentMethod).toBe(payment.method);
    }
  }, 25_000);

  it('still fails closed when INSURER brandMode is missing insurerLogoUrl', async () => {
    const slip = fromAgentQuote({
      ...BASE_AGENT_QUOTE,
      insurerLogoUrl: undefined,
      brandMode: 'INSURER',
    });
    await expect(buildQuotationSlipDocument(slip)).rejects.toThrow(/Logo resmi Penanggung belum dikonfigurasi/i);
  });

  it('QuotationPaymentSelector switches bank modes, hides online payment while it is off, and reveals insurer bank fields', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <QuotationPaymentSelector
        value={{ method: 'SUREPATH_BANK' }}
        onChange={onChange}
        insurerName="PT Zurich Asuransi Indonesia Tbk"
      />,
    );

    expect(screen.queryByRole('button', { name: /Payment Gateway|Pembayaran online/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Bank Asuransi/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'INSURER_BANK',
        bankAccountName: 'PT Zurich Asuransi Indonesia Tbk',
      }),
    );

    rerender(
      <QuotationPaymentSelector
        value={{
          method: 'INSURER_BANK',
          bankName: 'BANK MANDIRI',
          bankAccount: '122-00-0998877-1',
          bankAccountName: 'PT Zurich Asuransi Indonesia Tbk',
        }}
        onChange={onChange}
        insurerName="PT Zurich Asuransi Indonesia Tbk"
      />,
    );

    expect(screen.getByDisplayValue('BANK MANDIRI')).toBeTruthy();
    expect(screen.getByDisplayValue('122-00-0998877-1')).toBeTruthy();
  });
});
