// F9, DSK-15, DSK-20: teks yang dilihat pengguna hanya menyebut yang benar.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ q: {} as Record<string, unknown> }));
vi.mock('../quotationService', () => ({
  getPublicQuotation: vi.fn(async () => ({ data: h.q })),
  confirmPublicQuotation: vi.fn(async () => ({ data: { ok: true } })),
}));
import EQuotationPage from '../../components/public/EQuotationPage';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('halaman penawaran', () => {
  beforeEach(() => {
    h.q = { code: 'abcdefgh', quotation_number: 'QS-1', status: 'VIEWED', customer_name: 'Rina Uji', agent_name: 'Agen Uji', agent_phone: '081200000000', total_premium: 1e6, payload: {} };
  });
  afterEach(cleanup);

  it('metode PAYMENT_GATEWAY yang tersimpan tidak menjanjikan tautan otomatis', async () => {
    h.q.payload = { paymentMethod: 'PAYMENT_GATEWAY', bankName: 'DOKU Payment Gateway', paymentNote: 'Scan QR untuk memilih Virtual Account via DOKU Payment Gateway.' };
    render(<EQuotationPage code="abcdefgh" />);
    await screen.findByText(/Agen Uji atau tim SurePath akan menghubungi/);
    expect(document.body.textContent).not.toMatch(/\bDOKU\b|otomatis|instan|QRIS|Virtual Account/i);
  });
  it('rekening yang belum resmi (paymentAccountPending) tidak menampilkan rekening bawaan', async () => {
    h.q.payload = { paymentMethod: 'INSURER_BANK', paymentAccountPending: true };
    render(<EQuotationPage code="abcdefgh" />);
    await screen.findByText(/Jangan transfer sebelum menerimanya/);
    expect(document.body.textContent).not.toMatch(/BANK BCA|5730/);
  });
  it('transfer bank tetap menampilkan rekening yang tersimpan', async () => {
    h.q.payload = { paymentMethod: 'INSURER_BANK', bankName: 'BANK UJI', bankAccount: '123', bankAccountName: 'PT Uji' };
    render(<EQuotationPage code="abcdefgh" />);
    await screen.findByText('BANK UJI');
    expect(document.body.textContent).toContain('Rekening resmi perusahaan asuransi');
  });
});

describe('teks publik dan istilah teknis', () => {
  it('situs publik tidak menyatakan pembayaran online atau pencatat error yang belum aktif', () => {
    const pages = read('src/pages/staticPagesContent.ts');
    expect(pages).not.toMatch(/dicatat lewat Sentry|logged through Sentry|diproses oleh DOKU|processed by DOKU/);
    expect(pages).toMatch(/Sentry \(pencatat error, belum aktif\)/);
    expect(read('src/seo/seo.ts')).not.toMatch(/bayar online|PCI-DSS|virtual account/i);
  });
  it('klaim superlatif tanpa dasar sudah hilang, ejaan "berizin"', () => {
    expect(read('src/pages/staticPagesContent.ts')).not.toMatch(/jutaan orang|millions of people/);
    expect(read('src/pages/AboutPage.tsx')).not.toMatch(/klausul yang membingungkan|confusing clauses/);
    for (const f of ['components/ui/TrustBadges.tsx', 'components/ui/ReferralCard.tsx', 'src/seo/seo.ts', 'src/pages/AboutPage.tsx']) {
      expect(read(f), f).not.toMatch(/berijin/i);
    }
  });
  it('nama sistem tidak tampil di layar', () => {
    expect(read('components/admin/FinancialAdmin.tsx')).not.toContain('dari Supabase');
    expect(read('components/b2b/B2BProfile.tsx')).not.toMatch(/RLS \+ JWT|Gateway terenkripsi/);
    expect(read('components/b2b/B2BFaq.tsx')).not.toMatch(/JWT|Row-Level/);
    expect(read('components/admin/AdminViews.tsx')).not.toMatch(/(via|dari gateway|ke|dasbor|Biaya) Xendit/);
  });
});
