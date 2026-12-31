// v2.113.0 — satu lembar rincian premi untuk kalkulator, penawaran, dan order,
// beserta gambar unduhannya.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const image = vi.hoisted(() => ({ renderPremiumSlip: vi.fn() }));
vi.mock('../premiumSlipImage', () => image);

import { PremiumSlipCard, PremiumSlipOpen, PremiumSlipPeek, SlipLogo } from '../../components/shared/premium/PremiumSlip';
import { buildPremiumLines, buildStoredOrderLines } from '../premiumLines';
import { buildPremiumSlip, insurerInitials, slipBasis, slipFileName, slipShareText, type PremiumSlipInput } from '../premiumSlip';
import { calcPremium } from '../ojkRates';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const plain = (s: string) => s.replace(/\s/g, ' ');
const SI = 212_800_000;
const ADDONS = { flood: true, earthquake: true, riot: true, terrorism: true, tplLimit: 25_000_000, paDriver: true, paPassengerSeats: 4, authorizedWorkshop: true };

function lines(extra: Partial<Parameters<typeof buildPremiumLines>[0]> = {}) {
  const b = calcPremium('CAR', 'COMPREHENSIVE', SI, 2, ADDONS);
  return buildPremiumLines({
    sumInsured: SI, coverage: 'COMPREHENSIVE', baseRate: b.rate, basePremium: b.basePremium, loadingPct: 10, loadingAmount: Math.round(b.basePremium * 0.1),
    addonsDetail: b.addonsDetail, tplLimit: 25_000_000, paPassengerSeats: 4, adminFee: 45_000, stampDuty: 10_000, applicationFee: 5_000,
    discountRate: 0.05, discountAmount: 300_000, ...extra,
  });
}
function slip(over: Partial<PremiumSlipInput> = {}) {
  const l = lines();
  return buildPremiumSlip({
    insurer: { name: 'Zurich Asuransi Indonesia', code: 'ZAI', logoUrl: '/insurer-logos/zurich.png' },
    vehicle: 'Toyota Avanza  2023', coverage: 'All Risk', sumInsured: SI, zone: 2, lines: l.lines, total: l.total, date: new Date(2027, 0, 1), ...over,
  });
}

describe('buildPremiumSlip', () => {
  it('menulis setiap komponen satu baris, dan jumlahnya sama dengan total', () => {
    const s = slip();
    expect(s.rows.map(r => r.key)).toEqual(['base', 'loading', 'authorized', 'flood', 'earthquake', 'riot', 'terrorism', 'tpl', 'paDriver', 'paPassenger', 'admin', 'stamp', 'application', 'discount']);
    expect(s.rows.reduce((sum, r) => sum + r.amount, 0)).toBe(s.total);
    const text = Object.fromEntries(s.rows.map(r => [r.key, plain(`${r.label} ${r.basis ?? ''} ${r.value}`)]));
    expect(text.base).toBe('Premi dasar 2,19%, wilayah 2 Rp 4.660.320');
    expect(text.loading).toBe('Tambahan usia mobil 10% premi dasar Rp 466.032');
    expect(text.tpl).toMatch(/^Tanggung jawab pihak ketiga batas Rp 25 juta Rp /);
    expect(text.paPassenger).toBe('Kecelakaan diri penumpang 4 kursi Rp 100.000');
    expect(text.discount).toBe('Diskon 5% −Rp 300.000');
  });

  it('selisih sekecil apa pun ditulis sebagai baris, tidak disembunyikan', () => {
    const l = lines();
    expect(slip({ total: l.total + 1 }).rows.at(-1)).toMatchObject({ label: 'Pembulatan', amount: 1 });
    const besar = slip({ total: l.total - 5_000 });
    expect(besar.rows.at(-1)).toMatchObject({ label: 'Penyesuaian hitungan', amount: -5_000 });
    expect(besar.rows.reduce((sum, r) => sum + r.amount, 0)).toBe(besar.total);
  });

  it('tidak memuat komisi mitra atau data pribadi nasabah', () => {
    const all = JSON.stringify(slip()) + slipFileName(slip()) + slipShareText(slip());
    expect(all).not.toMatch(/komisi|koin|KTP|NPWP|nasabah|\+62|\b08\d/i);
    // Catatan diskon menyebut komisi mitra; yang dipakai hanya persennya.
    expect(slipBasis({ key: 'discount', note: '5%, mengurangi komisi agen', amount: -1 })).toBe('5%');
    expect(slipBasis({ key: 'addons', note: 'Rincian per perluasan tidak tersimpan pada pesanan ini', amount: 1 })).toBeUndefined();
  });

  it('menyebut asuransinya sebagai penentu premi, dan jujur bila belum dipilih', () => {
    expect(slip().notes.join(' ')).toContain('ditetapkan Zurich Asuransi Indonesia');
    const tanpa = slip({ insurer: null });
    expect(tanpa.insurer).toBeNull();
    expect(tanpa.notes.join(' ')).toContain('perusahaan asuransi yang dipilih');
    const order = slip({ kind: 'order', reference: 'SP-1', period: '1 Jan 2027 s/d 1 Jan 2028' });
    expect(order.facts.map(plain)).toEqual(['All Risk · 1 tahun · 1 Jan 2027 s/d 1 Jan 2028', 'Harga pertanggungan Rp 212.800.000', 'No. order SP-1']);
    expect(order.notes.join(' ')).not.toMatch(/perkiraan/i);
  });

  it('memakai logo dari Admin, lalu logo resmi yang dikenal, lalu huruf depan', () => {
    expect(slip({ insurer: { name: 'OONA Insurance', code: 'OONA', logoUrl: 'https://x.test/oona.png' } }).insurer?.logoUrl).toBe('https://x.test/oona.png');
    expect(slip({ insurer: { name: 'Tugu Insurance', code: 'TUGU' } }).insurer?.logoUrl).toBe('/insurer-logos/tugu.png');
    expect(slip({ insurer: { name: 'Asuransi Maju Jaya' } }).insurer?.logoUrl).toBeNull();
    expect(insurerInitials('PT Asuransi Maju Jaya Tbk')).toBe('MJ');
    expect(insurerInitials('Sompo Insurance Indonesia')).toBe('SO');
  });

  it('bahasa Inggris ikut lengkap', () => {
    const s = slip({ lang: 'en' });
    expect(s.title).toBe('Premium breakdown');
    expect(s.rows.every(r => !/premi|biaya|diskon|materai/i.test(r.label.replace(/premium/i, '')))).toBe(true);
    expect(plain(s.facts[1])).toBe('Sum insured Rp 212.800.000');
  });
});

describe('order tersimpan', () => {
  const satuTahun = { sum_insured: SI, coverage_type: 'COMPREHENSIVE', zone: 2, vehicle_type: 'CAR', ojk_rate: 0.0219, admin_fee: 45_000, stamp_duty: 10_000 };
  it('polis beberapa tahun tidak menyebut premi tahun berikutnya sebagai tambahan usia mobil', () => {
    const base = 12_000_000;
    const r = buildStoredOrderLines({ ...satuTahun, base_premium: base, addon_premium: 0, total_premium: base + 55_000, start_date: '2027-01-01', end_date: '2030-01-01' });
    expect(r.lines.map(l => l.key)).toEqual(['base', 'admin', 'stamp']);
    expect(r.lines[0].note).toContain('jumlah 3 tahun');
    expect(r.total).toBe(base + 55_000);
  });
  it('polis satu tahun tetap memisahkan tambahan usia mobil', () => {
    const base = Math.round(SI * 0.0219);
    const r = buildStoredOrderLines({ ...satuTahun, base_premium: base + 500_000, addon_premium: 0, total_premium: base + 555_000, start_date: '2027-01-01', end_date: '2028-01-01' });
    expect(r.lines.map(l => [l.key, l.amount])).toEqual([['base', base], ['loading', 500_000], ['admin', 45_000], ['stamp', 10_000]]);
  });
});

describe('tampilan dan unduhan', () => {
  const png = new Blob(['x'], { type: 'image/png' });
  beforeEach(() => {
    image.renderPremiumSlip.mockReset().mockResolvedValue(png);
    URL.createObjectURL = vi.fn(() => 'blob:rincian');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); share(undefined, undefined); });
  /** jsdom tidak punya lembar bagikan; undefined mengembalikannya seperti semula. */
  const share = (canShare?: () => boolean, open?: unknown) => {
    Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true, writable: true });
    Object.defineProperty(navigator, 'share', { value: open, configurable: true, writable: true });
  };
  const ua = (value: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(value);

  it('logo yang gagal dimuat diganti huruf depan', () => {
    render(<SlipLogo insurer={{ name: 'Tugu Insurance', logoUrl: '/rusak.png' }} />);
    fireEvent.error(screen.getByAltText('Logo Tugu Insurance'));
    expect(screen.getByText('TU')).toBeTruthy();
  });

  it('kartunya menulis semua baris, logo, dan satu total', () => {
    const s = slip();
    render(<PremiumSlipCard slip={s} />);
    const card = screen.getByRole('region', { name: 'Rincian premi' });
    expect(within(card).getByAltText('Logo Zurich Asuransi Indonesia').getAttribute('src')).toBe('/insurer-logos/zurich.png');
    for (const row of s.rows) expect(within(card).getAllByText(plain(row.value)).length).toBeGreaterThan(0);
    expect(within(card).getAllByText(plain(s.totalValue))).toHaveLength(1);
  });

  it('di laptop dan Android gambarnya langsung terunduh, tanpa nama nasabah di berkasnya', async () => {
    ua('Mozilla/5.0 (Linux; Android 14) Chrome/130');
    let saved = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) { saved = this.download; });
    render(<PremiumSlipOpen slip={slip()} />);
    fireEvent.click(screen.getByRole('button', { name: /Rincian lengkap/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Rincian premi' });
    const button = within(dialog).getByRole('button', { name: 'Unduh gambar' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(saved).toBe('Rincian-premi-Zurich-Asuransi-Indonesia-Toyota-Avanza-2023.png'));
    expect(await within(dialog).findByText(/tersimpan/)).toBeTruthy();
    expect(image.renderPremiumSlip.mock.calls[0][0]).toMatchObject({ totalValue: slip().totalValue, rows: JSON.parse(JSON.stringify(slip().rows)) });
  });

  it('di iPhone membuka lembar bagikan dari ketukan yang sama; tanpa lembar itu gambarnya ditampilkan', async () => {
    ua('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    const openSheet = vi.fn().mockResolvedValue(undefined);
    share(() => true, openSheet);
    const { unmount } = render(<PremiumSlipPeek slip={slip()} />);
    fireEvent.click(screen.getByRole('button', { name: /unduh gambarnya/ }));
    const button = await screen.findByRole('button', { name: 'Unduh gambar' }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(openSheet).toHaveBeenCalledTimes(1));
    expect(openSheet.mock.calls[0][0].files[0].type).toBe('image/png');
    unmount();

    share(() => false);
    render(<PremiumSlipPeek slip={slip()} />);
    fireEvent.click(screen.getByRole('button', { name: /unduh gambarnya/ }));
    const again = await screen.findByRole('button', { name: 'Unduh gambar' }) as HTMLButtonElement;
    await waitFor(() => expect(again.disabled).toBe(false));
    fireEvent.click(again);
    expect(await screen.findByText(/Tekan lama gambarnya/)).toBeTruthy();
    expect(document.querySelector('.rp-view__image')?.getAttribute('src')).toBe('blob:rincian');
  });

  it('gambar yang gagal dibuat bisa dicoba lagi, dan Escape menutup layarnya', async () => {
    image.renderPremiumSlip.mockRejectedValueOnce(new Error('uji'));
    render(<PremiumSlipOpen slip={slip()} />);
    fireEvent.click(screen.getByRole('button', { name: /Rincian lengkap/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Buat gambar lagi' }));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Unduh gambar' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('satu komponen di semua layar', () => {
  it('kalkulator, hitung cepat, penawaran, order, status order, dan website memakai lembar yang sama', () => {
    for (const file of [
      'components/agent/AgentPremiumCalculator.tsx', 'components/agent/quick/AgentQuickQuote.tsx', 'components/agent/AgentQuoteBuilder.tsx',
      'components/agent/VehicleUnderwritingWizard.tsx', 'components/agent/AgentOrderStatus.tsx', 'src/pages/PremiumCalculatorPage.tsx',
    ]) {
      expect(read(file), file).toMatch(/shared\/premium\/PremiumSlip'/);
      expect(read(file), file).toMatch(/buildPremiumSlip\(/);
    }
    // Website menghitung dengan tarif yang sama dengan Apps Mitra, bukan tabelnya sendiri.
    expect(read('src/pages/PremiumCalculatorPage.tsx')).not.toMatch(/const OJK_RATES/);
    // Gambar dan layar menulis dari data yang sama; penggambarnya tidak menghitung premi.
    expect(read('services/premiumSlipImage.ts')).not.toMatch(/calcPremium|buildPremiumLines|toLocaleString/);
  });
});
