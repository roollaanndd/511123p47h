// DSK-05 dan DSK-06: dua kalkulator publik memakai satu sumber tarif, dan
// All Risk tidak dijanjikan menanggung banjir/gempa tanpa perluasan.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { Language } from '../../types';
import {
  applyOjkRateSet, calcPremium, getBaseRateByBand, getZone, PROVINCES,
  type CoverageType, type VehicleCategory, type Zone,
} from '../ojkRates';
import { PUBLIC_ZONES, publicPremiumEstimate } from '../publicPremium';
import PremiumCalcWidget from '../../src/pages/site/PremiumCalcWidget';
import PremiumCalculatorPage from '../../src/pages/PremiumCalculatorPage';

vi.mock('../supabaseService', () => ({ fetchWebsiteSection: vi.fn(async () => null) }));
vi.mock('../../src/analytics', () => ({ trackEvent: vi.fn() }));

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const ZONES: Zone[] = [1, 2, 3];
/** Satu harga per kategori OJK, plus tepat di batasnya. */
const PRICES = [100, 125, 160, 200, 250, 400, 600, 800, 1500];
const COVERAGES: CoverageType[] = ['COMPREHENSIVE', 'TLO'];
const noAddons = { flood: false, earthquake: false, riot: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0 };
const money = (el: HTMLElement) => Number((/Rp\s?(\d{1,3}(?:\.\d{3})*)/.exec(el.textContent ?? '')?.[1] ?? '').replace(/\./g, ''));

function widgetResult(juta: number, zone: Zone, coverage: CoverageType): number {
  const { container } = render(<PremiumCalcWidget lang={Language.ID} darkMode={false} onSignIn={() => {}} onDetail={() => {}} />);
  const q = within(container);
  fireEvent.change(container.querySelector('input[type=range]')!, { target: { value: String(juta) } });
  fireEvent.click(q.getByText(`Wilayah ${zone}`));
  fireEvent.click(q.getByText(coverage === 'TLO' ? 'TLO' : 'All Risk'));
  return money(q.getByText('Estimasi Premi Tahunan').nextElementSibling as HTMLElement);
}
function pageResult(juta: number, zone: Zone, coverage: CoverageType): number {
  const { container } = render(<PremiumCalculatorPage lang={Language.ID} onSignIn={() => {}} onBack={() => {}} />);
  const q = within(container);
  fireEvent.change(container.querySelector('input[type=number]')!, { target: { value: String(juta) } });
  fireEvent.click(container.querySelectorAll('input[name=wilayah]')[zone - 1]);
  fireEvent.click(container.querySelectorAll('input[name=coverage]')[coverage === 'TLO' ? 1 : 0]);
  fireEvent.click(q.getByRole('button', { name: /Hitung Premi/ }));
  return money(q.getByText('Estimasi Premi Tahunan').parentElement!);
}

afterEach(cleanup);

describe('kalkulator publik', () => {
  it.each(ZONES.flatMap(z => COVERAGES.map(c => [z, c] as const)))('wilayah %i %s: dua halaman dan mesin premi sama', (zone, coverage) => {
    for (const juta of PRICES) {
      const engine = calcPremium('CAR', coverage, juta * 1e6, zone, noAddons, 'MID').basePremium;
      expect(publicPremiumEstimate({ hargaJuta: juta, zone, coverage }).annual, `${juta} jt`).toBe(engine);
      expect(widgetResult(juta, zone, coverage), `widget ${juta} jt`).toBe(engine);
      expect(pageResult(juta, zone, coverage), `halaman ${juta} jt`).toBe(engine);
      cleanup();
    }
  });

  it('daerah yang disebut di tiap wilayah cocok dengan pembagian wilayah mesin', () => {
    const names: Record<string, RegExp> = {
      Sumatera: /Sumatera|Aceh|Riau|Jambi|Bengkulu|Lampung/, 'Kepulauan Riau': /Kepulauan Riau/, 'Bangka Belitung': /Bangka/,
      Jakarta: /Jakarta/, Banten: /Banten/, 'Jawa Barat': /Jawa Barat/, Jateng: /Jawa Tengah/, DIY: /Yogyakarta/, Jatim: /Jawa Timur/,
      Bali: /Bali/, NTB: /Nusa Tenggara Barat/, NTT: /Nusa Tenggara Timur/, Kalimantan: /Kalimantan/, Sulawesi: /Sulawesi|Gorontalo/,
      Maluku: /Maluku/, Papua: /Papua/,
    };
    const covered = new Set<string>();
    for (const z of PUBLIC_ZONES) {
      for (const part of z.desc.split(', ')) {
        const hits = PROVINCES.filter(p => names[part].test(p));
        expect(hits.length, part).toBeGreaterThan(0);
        for (const p of hits) { expect(getZone(p), `${p} (${part})`).toBe(z.zone); covered.add(p); }
      }
    }
    expect([...covered].sort()).toEqual([...PROVINCES].sort());
  });

  it('dasar hitungan disebut di kedua layar, tanpa label "tarif resmi" polos', () => {
    for (const f of ['src/pages/site/PremiumCalcWidget.tsx', 'src/pages/PremiumCalculatorPage.tsx']) {
      expect(read(f), f).toContain('PUBLIC_BASIS_LABEL');
      expect(read(f), f).not.toMatch(/Tarif Resmi OJK|OJK_RATES|OJK_MID/);
    }
    expect(read('src/pages/ProductsPage.tsx')).not.toContain('batas bawah');
  });

  it('rentang tarif di artikel blog sama dengan tabel', () => {
    const blog = read('src/pages/BlogPage.tsx');
    const pct = (n: number) => (n * 100).toFixed(2).replace('.', ',');
    const range = (zones: Zone[], cov: CoverageType) => {
      const all = (b: 'MIN' | 'MAX') => zones.flatMap(z => ([1, 2, 3, 4, 5] as VehicleCategory[]).map(c => getBaseRateByBand('CAR', cov, z, c, b)));
      return `${pct(Math.min(...all('MIN')))}–${pct(Math.max(...all('MAX')))}%`;
    };
    for (const z of ZONES) expect(blog).toContain(`All Risk: ${range([z], 'COMPREHENSIVE')} | TLO: ${range([z], 'TLO')}`);
    expect(blog).toContain(`All Risk: ${range(ZONES, 'COMPREHENSIVE').replace('%', '')}`);
    expect(blog).toContain(`TLO: ${range(ZONES, 'TLO')}.`);
  });

  it('tabel aktif dari server mengubah kedua layar yang sudah terbuka', () => {
    const table = (cov: CoverageType, band: 'MIN' | 'MID' | 'MAX', k = 1) => Object.fromEntries(
      ([1, 2, 3, 4, 5] as VehicleCategory[]).map(c => [c, Object.fromEntries(ZONES.map(z => [z, getBaseRateByBand('CAR', cov, z, c, band) * k]))]),
    ) as never;
    const { container } = render(<PremiumCalcWidget lang={Language.ID} darkMode={false} onSignIn={() => {}} onDetail={() => {}} />);
    const shown = () => money(within(container).getByText('Estimasi Premi Tahunan').nextElementSibling as HTMLElement);
    const before = shown();
    act(() => applyOjkRateSet({
      version: 'uji', source_reference: 'uji', effective_date: '2026-01-01',
      province_zones: Object.fromEntries(PROVINCES.map(p => [p, getZone(p)])),
      category_bands: { 1: 125e6, 2: 200e6, 3: 400e6, 4: 800e6 },
      car_comp_min: table('COMPREHENSIVE', 'MIN'), car_comp_mid: table('COMPREHENSIVE', 'MID', 2), car_comp_max: table('COMPREHENSIVE', 'MAX'),
      car_tlo_min: table('TLO', 'MIN'), car_tlo_mid: table('TLO', 'MID'), car_tlo_max: table('TLO', 'MAX'),
      moto_comp_min: 0.0318, moto_comp_mid: 0.0334, moto_comp_max: 0.035,
      moto_tlo_min: { 1: 0.0176, 2: 0.018, 3: 0.0067 }, moto_tlo_mid: { 1: 0.0194, 2: 0.0198, 3: 0.0074 }, moto_tlo_max: { 1: 0.0211, 2: 0.0216, 3: 0.008 },
      addon_rates: {} as never, non_vehicle_rates: {} as never,
    }));
    expect(shown()).toBe(before * 2);
    expect(pageResult(250, 2, 'COMPREHENSIVE')).toBe(before * 2);
  });
});

describe('penjelasan All Risk', () => {
  it.each(['src/pages/PremiumCalculatorPage.tsx', 'src/pages/AboutPage.tsx', 'src/pages/BlogPage.tsx', 'src/seo/seo.ts'])('%s menyebut banjir dan gempa sebagai perluasan', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/semua (jenis )?kerusakan|hampir semua risiko|hingga bencana alam|goresan, banjir, gempa/i);
    expect(src).toMatch(/perluasan/);
  });
});
