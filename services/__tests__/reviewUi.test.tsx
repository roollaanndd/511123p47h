// Temuan tinjauan web 24 Des 2026: teks pembayaran yang benar selama belum ada
// gateway, dan lembar mitra yang lepas dari pembungkus halaman.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ online: false, orders: [] as unknown[], q: null as unknown }));
vi.mock('../db', async importOriginal => {
  const actual = await importOriginal<Record<string, unknown>>();
  const channel: Record<string, unknown> = {};
  channel.on = () => channel;
  channel.subscribe = () => channel;
  return {
    ...actual,
    callGateway: async (a: string) => ({ data: a === 'get_my_orders' ? h.orders : [], error: null }),
    callPublicGateway: async () => ({ data: { online_payment: h.online }, error: null }),
    supabase: { ...(actual.supabase as object), channel: () => channel, removeChannel: () => {} },
  };
});
vi.mock('../quotationService', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getPublicQuotation: async () => ({ data: h.q, error: null }),
}));

import { OverlayScope } from '../../components/ui';
import { AgBottomSheet } from '../../components/agent/ui/kit';
import AgentOrderStatus from '../../components/agent/AgentOrderStatus';
import EQuotationPage from '../../components/public/EQuotationPage';
import { TRANSFER_AFTER_BILL, resolveQuotationPayment } from '../quotationPayment';
import { resetPaymentAvailability } from '../paymentService';
import { displayDate, displayRupiah } from '../../lib/displayFormat';
import { Language } from '../../types';

beforeEach(() => { h.online = false; h.orders = []; resetPaymentAvailability(); });
afterEach(cleanup);

describe('AgBottomSheet', () => {
  it('dirender ke body dengan gaya Apps Mitra, dan Esc menutupnya', () => {
    const onClose = vi.fn();
    const { container } = render(
      <OverlayScope className="ag-app"><AgBottomSheet open onClose={onClose} title="Syarat Penarikan Dana">isi</AgBottomSheet></OverlayScope>,
    );
    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(dialog.matches('.ag-app :is(main, sp-overlay) *')).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('premi belum dibayar di layar mitra', () => {
  const order = (id: string, status: string, extra = {}) => ({
    id, order_number: `SP-${id}`, client_name: `Klien ${id}`, status, payment_status: 'UNPAID', vehicle_type: 'CAR',
    vehicle_details: {}, total_premium: 2_000_000, created_at: '2026-12-01T00:00:00Z', payment_due_at: '2099-01-05T00:00:00Z', ...extra,
  });
  const open = () => render(<AgentOrderStatus agentId="ag" lang={Language.ID} />);

  it('hanya menghitung polis terbit dan memakai tanggal server', async () => {
    h.orders = [order('1', 'ISSUED'), order('2', 'APPROVED'), order('3', 'SUBMITTED')];
    const { container } = open();
    await screen.findByText('Premi polis terbit yang belum dibayar');
    expect(container.textContent).toMatch(/Rp\s2\.000\.000 · 1 polis/);
    expect(container.textContent).toContain('Jatuh tempo terdekat 05 Jan 2099');
    expect(container.textContent).toContain('Jangan minta nasabah transfer');
    expect(container.textContent).not.toMatch(/Outstanding|Ketuk|melunasi|30 [Hh]ari|H-\d/);
  });

  it('tanpa polis terbit tidak ada banner', async () => {
    h.orders = [order('2', 'APPROVED')];
    open();
    await screen.findByText('Klien 2');
    expect(screen.queryByText('Premi polis terbit yang belum dibayar')).toBeNull();
  });
});

describe('penawaran publik', () => {
  it('rekening tetap terlihat, tetapi transfer hanya setelah tagihan resmi', async () => {
    h.q = {
      code: 'x', status: 'SENT', quotation_number: 'QS-1', customer_name: 'Siti', insurer_name: 'OONA', total_premium: 4729386, valid_until: '2027-01-23',
      payload: {
        paymentMethod: 'SUREPATH_BANK', bankName: 'BANK BCA', bankAccount: '5730 - 807 - 807', totalPremium: '4729386', currency: 'IDR',
        periodStart: '2026-12-27', periodEnd: '2027-12-27', paymentNote: 'Lakukan transfer sekarang',
        premiumComponents: [{ component: 'Premi dasar', premium: '4.663.386,00' }], discountAmount: '0', policyFee: '50000', stampDuty: '10000',
      },
    };
    const { container } = render(<EQuotationPage code="x" />);
    await screen.findByText(TRANSFER_AFTER_BILL);
    const text = (container.textContent ?? '').replace(/\u00a0/g, ' ');
    expect(text).toContain('5730 - 807 - 807');
    expect(text).toContain('Rp 4.729.386');
    expect(text).toContain('Rp 4.663.386');
    expect(text).toContain('27 Des 2026 s/d 27 Des 2027');
    expect(text).toContain('23 Jan 2027');
    expect(text).not.toMatch(/IDR|\/\/ E-QUOTATION|Lakukan transfer sekarang|\d{4}-\d{2}-\d{2}/);
  });

  it('catatan bawaan di PDF berarti sama', () => {
    expect(resolveQuotationPayment({ method: 'SUREPATH_BANK' }).paymentNote).toBe(TRANSFER_AFTER_BILL);
    expect(resolveQuotationPayment({ method: 'INSURER_BANK', bankAccount: '123' }).paymentNote).toBe(TRANSFER_AFTER_BILL);
  });
});

describe('PDF penawaran', () => {
  it('tidak mencetak jatuh tempo atau ajakan bayar', () => {
    const src = readFileSync('services/quotationSlipPdf.ts', 'utf8');
    expect(src).not.toMatch(/doc\.text\(d\.paymentDueDate|bayar online|KONFIRMASI & BAYAR|PREMI JATUH TEMPO/);
  });
});

describe('displayFormat', () => {
  it('membaca angka dan tanggal dari berbagai bentuk', () => {
    const rp = (v: unknown) => displayRupiah(v).replace(/\u00a0/g, ' ');
    expect(['4729386', '4.729.386,00', '4,729,386.00', 4729386, 'IDR 4.729.386'].map(rp)).toEqual(Array(5).fill('Rp 4.729.386'));
    expect(rp('- 466.000,00')).toBe('- Rp 466.000');
    expect(rp('50.000')).toBe('Rp 50.000');
    expect(rp('Termasuk')).toBe('Termasuk');
    expect(rp(null)).toBe('-');
    expect(displayDate('2026-12-27')).toBe('27 Des 2026');
    expect(displayDate('27 Des 2026')).toBe('27 Des 2026');
  });
});

describe('teks yang dilihat pengguna', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    if (f === '__tests__' || f === 'node_modules') return [];
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
  it('tidak menyebut Xendit atau DOKU selama belum ada gateway', () => {
    const bad: string[] = [];
    for (const f of [...walk('components'), ...walk('src'), 'services/waAutomation.ts', 'services/sppaConsent.ts', 'supabase/functions/_shared/purchaseTerms.ts']) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) return;
        // Nama vendor sebagai kata utuh, bukan nama fungsi atau kolom (createXenditInvoice, xendit_fee).
        if (/(^|[^\w])(Xendit|DOKU|Doku)(?![\w])/.test(line)) bad.push(`${f}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

describe('dialog keputusan klaim', () => {
  it('judul tampil utuh dan pesan lama hilang begitu nominal diisi', async () => {
    const { default: ClaimDecisionDialog } = await import('../../components/admin/ClaimDecisionDialog');
    render(<ClaimDecisionDialog claim={{ id: 'c1', client_name: 'Siti' } as never} decision="APPROVED" onClose={() => {}} onConfirm={async () => null} />);
    expect(screen.getByText('Ubah status klaim menjadi Disetujui?').className).not.toContain('truncate');
    fireEvent.click(screen.getByText('Simpan: Disetujui'));
    await screen.findByText('Isi nominal yang disetujui.');
    fireEvent.change(screen.getByPlaceholderText('Rp 0'), { target: { value: '4500000' } });
    expect(screen.queryByText('Isi nominal yang disetujui.')).toBeNull();
  });
});

describe('label status berbahasa Indonesia', () => {
  it('saringan admin, batch, penarikan dan pembayaran', async () => {
    const { filterLabel } = await import('../../components/admin/filterLabels');
    const { plainStatusLabel } = await import('../../lib/statusMeta');
    expect(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED', 'REJECTED', 'CANCELLED'].map(filterLabel))
      .toEqual(['Diajukan', 'Ditinjau', 'Disetujui', 'Terbit', 'Ditolak', 'Dibatalkan']);
    expect(plainStatusLabel('withdrawal', 'PENDING_L2')).toBe('Menunggu L2');
    expect(plainStatusLabel('payment', 'EXPIRED')).toBe('Kedaluwarsa');
    expect(plainStatusLabel('batch', 'STATUS_BARU')).toBe('STATUS BARU');
  });
});
