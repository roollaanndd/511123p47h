// v2.113.0 — Apps Mitra: satu pintu Jual. Layar pertamanya kamera STNK, dan
// hitungan, penawaran, serta kalkulator ada di bawahnya.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';

const { getProductConfig } = vi.hoisted(() => ({ getProductConfig: vi.fn() }));
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  getMyTierProgress: vi.fn().mockResolvedValue(null),
  listActiveInsurers: vi.fn().mockResolvedValue([]),
  listPurchasableInsurerProducts: vi.fn().mockResolvedValue([]),
  getAvailableInsurerProducts: vi.fn().mockResolvedValue({ products: [], excludedByAgeCount: 0 }),
  getActiveInsurerIdsForProduct: vi.fn().mockResolvedValue([]),
  getActiveOjkRateSet: vi.fn().mockResolvedValue(null),
  getMyOrders: vi.fn().mockResolvedValue([]),
  getProductConfig,
}));

import AgentQuoteBuilder from '../../components/agent/AgentQuoteBuilder';
import PintuJual from '../../components/agent/PintuJual';
import { ToastProvider } from '../../components/ui/Toast';
import { loadQuoteDraft, saveQuoteDraft } from '../quoteDraft';

const read = (rel: string) => readFileSync(join(__dirname, '..', '..', rel), 'utf8');
const AGEN = 'agen-contoh';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); getProductConfig.mockResolvedValue(null); });
afterEach(cleanup);

const buka = (props: Partial<React.ComponentProps<typeof AgentQuoteBuilder>> = {}) => {
  const onNavigate = vi.fn();
  render(<ToastProvider><AgentQuoteBuilder agentId={AGEN} clients={[]} lang={Language.ID} onBack={vi.fn()} onNavigate={onNavigate} {...props} /></ToastProvider>);
  return onNavigate;
};

describe('Pintu Jual', () => {
  it('mobil: hitung cepat, penawaran, dan kalkulator; produk lain hanya bila sudah dijual', () => {
    const onNavigate = vi.fn();
    const { rerender } = render(<PintuJual lang={Language.ID} jenis="CAR" produkLain={[]} onNavigate={onNavigate} />);
    const pintu = within(screen.getByRole('region', { name: 'Klien baru tanya harga?' }));
    for (const [nama, tuju] of [[/Hitung cepat/, 'quick'], [/Buat penawaran PDF/, 'quotes:quote'], [/Kalkulator tarif OJK/, 'quotes:calc']] as const) {
      fireEvent.click(pintu.getByRole('button', { name: nama }));
      expect(onNavigate).toHaveBeenLastCalledWith(tuju);
    }
    expect(pintu.queryByRole('button', { name: /Produk lain/ })).toBeNull();

    rerender(<PintuJual lang={Language.ID} jenis="CAR" produkLain={['Perjalanan']} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: /Produk lain/ }));
    expect(onNavigate).toHaveBeenLastCalledWith('quotes:buy');
  });

  it('motor: tanpa hitung cepat, karena alat itu membandingkan produk mobil', () => {
    const onNavigate = vi.fn();
    render(<PintuJual lang={Language.ID} jenis="MOTORCYCLE" produkLain={[]} onNavigate={onNavigate} />);
    expect(screen.queryByRole('button', { name: /Hitung cepat/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Buat penawaran PDF/ }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:MOTORCYCLE');
  });

  it('dibuka dari dock: kamera STNK lebih dulu, jalan lain di bawahnya, dan motor satu ketukan', async () => {
    const onNavigate = buka({ initialIntent: 'buy', initialProduct: 'CAR' });
    expect(await screen.findByText('Foto STNK klien')).toBeTruthy();
    const pintu = screen.getByRole('region', { name: 'Klien baru tanya harga?' });
    expect(screen.getByText('Foto STNK klien').compareDocumentPosition(pintu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(pintu).getByRole('button', { name: /Hitung cepat/ }));
    expect(onNavigate).toHaveBeenCalledWith('quick');
    fireEvent.click(screen.getByRole('button', { name: 'Motor (Roda 2)' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Hitung cepat/ })).toBeNull());
    // Dock tanpa tujuan khusus membuka alur jual mobil.
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toContain("initialIntent={quoteDeepLink.intent ?? 'buy'}");
    expect(portal).toContain("initialProduct={quoteDeepLink.product ?? (quoteDeepLink.intent ? null : 'CAR')}");
  });

  it('membuka alur jual tidak menimpa draf penawaran yang tersimpan', async () => {
    saveQuoteDraft(AGEN, { step: 'details', product: 'CAR', quoteMode: 'quote' });
    const sebelum = loadQuoteDraft(AGEN);
    buka({ initialIntent: 'buy', initialProduct: 'CAR' });
    await screen.findByText('Foto STNK klien');
    await new Promise((beres) => { setTimeout(beres, 900); });
    expect(loadQuoteDraft(AGEN)).toEqual(sebelum);
  });

  it('kalkulator dan penawaran berpindah lewat dua tab; menjual tidak lagi jadi tab ketiga', () => {
    buka({ initialIntent: 'calculator' });
    expect(within(screen.getByRole('tablist', { name: 'Pilih alur kerja' })).getAllByRole('tab').map((x) => x.textContent)).toEqual(['Kalkulator', 'Penawaran']);
  });
});

describe('Beranda', () => {
  const home = read('components/agent/AgentHome.tsx');

  it('hanya punya satu pintu menjual, tanpa ubin produk dan alat hitung', () => {
    const aksi = home.slice(home.indexOf('const walletActions'), home.indexOf('];', home.indexOf('const walletActions')));
    const menu = home.slice(home.indexOf('const features:'), home.indexOf('];', home.indexOf('const features:')));
    expect([...aksi.matchAll(/target: '([^']+)'/g)].map((m) => m[1])).toEqual(['quotes:buy:CAR', 'wallet', 'commission']);
    expect(menu).not.toMatch(/quotes|quick|calc/);
    expect(home).not.toMatch(/quotes:(calc|quote)/);
  });
});
