import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import type { SpInsurerProduct } from '../dbTypes';

const products: SpInsurerProduct[] = [
  {
    id: 'prod-a', insurer_id: 'ins-a', product_type: 'CAR', vehicle_coverage: 'COMPREHENSIVE',
    base_commission_rate: 0.2, max_discount_rate: 0.1, coin_rate: 0, stamp_duty: 10_000, policy_cost: 45_000,
    authorized_garage_rate: 0, authorized_garage_max_age_years: 0, is_active: true,
    insurer_name: 'Asuransi A', insurer_code: 'A', insurer_logo_url: '', uw_rules: null,
  },
  {
    id: 'prod-b', insurer_id: 'ins-b', product_type: 'CAR', vehicle_coverage: 'ALL',
    base_commission_rate: 0.15, max_discount_rate: 0.05, coin_rate: 0, stamp_duty: 10_000, policy_cost: 50_000,
    authorized_garage_rate: 0, authorized_garage_max_age_years: 0, is_active: true,
    insurer_name: 'Asuransi B', insurer_code: 'B', insurer_logo_url: '', uw_rules: null,
  },
];

const saveQuote = vi.fn();
const wizardProps = vi.fn();

vi.mock('../insurers', () => ({
  listPurchasableInsurerProducts: vi.fn(async () => products),
}));
vi.mock('../commissions', () => ({
  getAgentQuotes: vi.fn(async () => []),
  saveQuote: (...args: unknown[]) => saveQuote(...args),
}));
vi.mock('../stnkOcr', () => ({ extractStnkOcr: vi.fn() }));
vi.mock('../../hooks/useMyTierCoinRate', () => ({ useMyTierCoinRate: () => 0.01 }));
vi.mock('../../components/agent/VehicleUnderwritingWizard', () => ({
  default: (props: { initialQuote?: unknown }) => { wizardProps(props); return <div>Wizard pembelian</div>; },
}));

import AgentQuickQuote from '../../components/agent/quick/AgentQuickQuote';
import { PartnerReadyContext, type PartnerReady } from '../../components/agent/ready/partnerReady';
import { Language } from '../../types';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

function setup(extra: Partial<React.ComponentProps<typeof AgentQuickQuote>> = {}, ready?: Partial<PartnerReady>) {
  const screenEl = <AgentQuickQuote agentId="agent-1" agent={{ name: 'Sari Mitra', agent_code: 'AG-001' }} clients={[]} lang={Language.ID} onBack={() => {}} {...extra} />;
  if (!ready) return render(screenEl);
  const contact = { name: 'Sari Mitra', phone: '' };
  const value: PartnerReady = { contact, asksContact: false, beforeOrder: run => run(), askContact: run => run(contact), complete: () => {}, ...ready };
  return render(<PartnerReadyContext.Provider value={value}>{screenEl}</PartnerReadyContext.Provider>);
}

async function fillVehicleAndOpenInsurers() {
  fireEvent.click(await screen.findByRole('button', { name: /Tanpa STNK/i }));
  fireEvent.change(await screen.findByLabelText('Merek'), { target: { value: 'Toyota' } });
  fireEvent.change(screen.getByLabelText('Tipe'), { target: { value: 'ALL NEW AVANZA 1.5 G M/T' } });
  fireEvent.change(screen.getByLabelText('Tahun'), { target: { value: '2023' } });
  fireEvent.change(screen.getByLabelText('Nomor polisi'), { target: { value: 'b 1234 kjt' } });
  fireEvent.change(screen.getByLabelText('Harga pertanggungan'), { target: { value: '220000000' } });
  expect((screen.getByLabelText('Wilayah') as HTMLSelectElement).value).toBe('DKI Jakarta');
  fireEvent.click(screen.getByRole('button', { name: /Pilih jaminan/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Banjir/ }));
  fireEvent.click(screen.getByRole('button', { name: /SRCC/ }));
  await waitFor(() => expect((screen.getByRole('button', { name: /Lihat asuransi/i }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: /Lihat asuransi/i }));
}

describe('Hitung cepat (Apps Mitra)', () => {
  beforeEach(() => { saveQuote.mockReset(); wizardProps.mockReset(); });

  it('isi manual sampai kartu asuransi dengan angka yang sama dengan wizard', async () => {
    setup();
    expect(await screen.findByText('Belum ada hitungan')).toBeTruthy();
    await fillVehicleAndOpenInsurers();
    const cardA = await screen.findByRole('button', { name: /Asuransi A, total Rp\s?5\.319\.000/ });
    expect(within(cardA).getByText('Termurah')).toBeTruthy();
    expect(within(cardA).getByText(/1\.051\.600/)).toBeTruthy();
    expect(within(cardA).getByText(/\+52 koin/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Asuransi B, total/ })).toBeTruthy();
  });

  it('rincian, simpan ke sp_quotes, pesan WhatsApp tanpa komisi, lalu lanjut beli', async () => {
    saveQuote.mockImplementation(async (q: Record<string, unknown>) => ({ ...q, id: 'q-1' }));
    setup();
    await fillVehicleAndOpenInsurers();
    fireEvent.click(await screen.findByRole('button', { name: /Asuransi A, total/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Biaya polis')).toBeTruthy();
    // v2.112.0: rinciannya satu lembar berlogo asuransi pilihan, tanpa komisi di dalamnya.
    const slip = within(sheet).getByRole('region', { name: 'Rincian premi' });
    expect(within(slip).getByText(/Total bayar/)).toBeTruthy();
    expect(slip.textContent).not.toMatch(/komisi|koin/i);
    expect(within(sheet).getByText(/Hanya terlihat oleh Anda/)).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText('Nama nasabah'), { target: { value: 'Budi Santoso' } });
    fireEvent.change(within(sheet).getByLabelText(/Nomor WhatsApp/), { target: { value: '0812 3456 7890' } });
    fireEvent.click(within(sheet).getByRole('button', { name: /Simpan hitungan/ }));

    await waitFor(() => expect(saveQuote).toHaveBeenCalledTimes(1));
    const arg = saveQuote.mock.calls[0][0];
    expect(arg).toMatchObject({ agent_id: 'agent-1', product_type: 'CAR', status: 'DRAFT', premium_estimate: 5_319_000, client_name: 'Budi Santoso · B 1234 KJT' });
    expect(arg.quote_data).toMatchObject({ kind: 'QUICK_QUOTE', insurer_product_id: 'prod-a', customer_name: 'Budi Santoso' });

    const wa = await screen.findByRole('link', { name: /Kirim ke WhatsApp/ });
    const href = decodeURIComponent(wa.getAttribute('href') ?? '');
    expect(href.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
    expect(href).toContain('Rp 5.319.000');
    expect(href.toLowerCase()).not.toMatch(/komisi|koin/);

    fireEvent.click(screen.getByRole('button', { name: /Lanjutkan ke pembelian/ }));
    expect(await screen.findByText('Wizard pembelian')).toBeTruthy();
    expect(wizardProps.mock.calls[0][0].initialQuote).toMatchObject({
      brand: 'Toyota', model: 'ALL NEW AVANZA 1.5 G M/T', year: 2023, plate: 'B 1234 KJT', province: 'DKI Jakarta',
      price: 220_000_000, coverage: 'COMPREHENSIVE', insurerProductId: 'prod-a', insurerId: 'ins-a', clientName: 'Budi Santoso',
    });
  });

  it('mitra yang belum lengkap: hitungannya jalan, pembelian menunggu syaratnya', async () => {
    const beforeOrder = vi.fn();
    setup({}, { beforeOrder });
    await fillVehicleAndOpenInsurers();
    fireEvent.click(await screen.findByRole('button', { name: /Asuransi A, total/ }));
    const sheet = await screen.findByRole('dialog');
    const buy = within(sheet).getByRole('button', { name: /Lanjutkan ke pembelian/ }) as HTMLButtonElement;
    expect(buy.disabled).toBe(false);
    fireEvent.click(buy);
    expect(beforeOrder).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Wizard pembelian')).toBeNull();
    act(() => beforeOrder.mock.calls[0][0]());
    expect(await screen.findByText('Wizard pembelian')).toBeTruthy();
  });

  it('terdaftar di Beranda, menu, alamat layar, dan wizard menerima foto STNK', () => {
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toMatch(/case 'quick':/);
    expect(portal).toMatch(/id: 'quick'/);
    expect(read('components/agent/agentRoutes.ts')).toMatch(/quick: 'hitung-cepat'/);
    expect(read('components/agent/AgentHome.tsx')).toMatch(/target: 'quick'/);
    const wizard = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(wizard).toMatch(/useState<File \| null>\(initialQuote\?\.stnkFile \?\? null\)/);
    expect(wizard).toMatch(/from '..\/..\/services\/agentFees'/);
    const css = read('src/styles/agent-quick.css');
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });
});
