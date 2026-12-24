// F-11: total di layar wizard Travel, PA, MPAR dan produk kustom harus sama
// dengan yang ditagih server (base_premium + stamp_duty + biaya lain).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Language } from '../../types';
import { benefitToRupiah, nonVehicleOrderAmounts, nonVehiclePricing } from '../nonVehicleOrder';

const h = vi.hoisted(() => ({ payload: null as Record<string, number> | null }));
vi.mock('../supabaseService', () => ({
  createPolicyOrder: vi.fn(async (p: Record<string, number>) => {
    h.payload = p;
    // Rumus create_policy_order di data-gateway.
    const total = ['base_premium', 'addon_premium', 'admin_fee', 'stamp_duty', 'application_fee', 'delivery_fee']
      .reduce((s, k) => s + Math.max(0, Math.round(Number(p[k] ?? 0))), 0);
    return { id: 'o1', order_number: 'SP-1', product_name: 'x', total_premium: total };
  }),
  fetchWebsiteSection: vi.fn(async () => null),
}));
vi.mock('../paymentService', () => ({ createXenditInvoice: vi.fn(async () => null) }));
vi.mock('../../components/shared/ProductComingSoon', () => ({ withComingSoonGate: (W: unknown) => W }));
vi.mock('../../db', () => ({
  db: { customProducts: { get: async () => ({ id: 1, name: 'Produk Uji', type: 'INSURANCE', basePremium: 150_000, description: 'd' }) } },
}));

const user = { id: 'u1', name: 'Rina Uji', role: 'CUSTOMER', email: 'uji@example.com', phone: '081200000000' };
const serverTotal = () => h.payload!.base_premium + h.payload!.addon_premium + h.payload!.admin_fee + h.payload!.stamp_duty;
const digits = (s: string | null | undefined) => Number(String(s).replace(/\D/g, ''));
const shownTotal = () => digits(screen.getByText('Total bayar', { selector: 'span' }).nextElementSibling?.textContent);

describe('nonVehiclePricing', () => {
  it('materai baris sendiri dan masuk total; tanpa premi totalnya 0', () => {
    const p = nonVehiclePricing(75_000);
    expect(p.lines.map(l => [l.label, l.amount])).toEqual([['Premi', 75_000], ['Bea materai', 10_000]]);
    expect(p.total).toBe(85_000);
    expect(nonVehiclePricing(0)).toMatchObject({ total: 0, lines: [] });
    const a = nonVehicleOrderAmounts(75_000);
    expect(a.total_premium).toBe(a.base_premium + a.stamp_duty);
  });
});

describe('nilai pertanggungan', () => {
  it.each([['6 Juta', 6_000_000], ['7.5 Juta', 7_500_000], ['12,5 Juta', 12_500_000], ['37.5 Juta', 37_500_000], ['', 0], [undefined, 0]])(
    '%s menjadi %d', (text, rupiah) => { expect(benefitToRupiah(text)).toBe(rupiah); });
});

describe('wizard', () => {
  beforeEach(() => { h.payload = null; vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(cleanup);

  it('produk kustom', async () => {
    const { default: W } = await import('../../components/CustomInsuranceWizard');
    render(<W onComplete={() => {}} currentUser={user as never} lang={Language.ID} productId="custom_1" />);
    await screen.findByText('Bea materai');
    const total = shownTotal();
    fireEvent.click(screen.getByRole('button', { name: /Kirim pesanan/ }));
    await waitFor(() => expect(h.payload).not.toBeNull());
    expect(total).toBe(serverTotal());
    // Produk kustom tidak punya nilai pertanggungan: jangan mengarang premi x 100.
    expect(h.payload!.sum_insured).toBe(0);
    await screen.findByText(/belum ada tagihannya/);
  });

  it('kecelakaan diri, dari pilih paket sampai kirim', async () => {
    const { default: W } = await import('../../components/PAInsuranceWizard');
    render(<W onComplete={() => {}} currentUser={user} lang={Language.ID} />);
    const next = () => fireEvent.click(screen.getByRole('button', { name: /Lanjut/ }));
    next();
    fireEvent.click(screen.getAllByText('Premi setahun, belum termasuk bea materai')[1]);
    next();
    next();
    fireEvent.change(document.querySelectorAll('input')[0], { target: { value: 'Ahli Waris' } });
    next();
    const total = shownTotal();
    expect(digits(screen.getByTestId('wizard-total').textContent)).toBe(total);
    fireEvent.click(screen.getByRole('button', { name: /Kirim pesanan/ }));
    await waitFor(() => expect(h.payload).not.toBeNull());
    expect(total).toBe(serverTotal());
    expect(h.payload!.sum_insured).toBe(7_500_000);
    await screen.findByText(/belum ada tagihannya/);
  });

  it.each(['Travel', 'PA', 'MPAR', 'Custom'])('%s memakai satu hitungan untuk layar dan payload', (name) => {
    const src = readFileSync(join(process.cwd(), `components/${name}InsuranceWizard.tsx`), 'utf8');
    expect(src).toMatch(/\.\.\.nonVehicleOrderAmounts\(/);
    expect(src).toMatch(/<PremiumLinesList[^>]*lines=\{pricing\.lines\} total=\{pricing\.total\}/);
    expect(src).not.toMatch(/stamp_duty:|Total Premi Net|Net Premium|Bayar Sekarang|60 detik/);
    expect(src).toContain('NO_INVOICE_NOTICE)');
  });
});
