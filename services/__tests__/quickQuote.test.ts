import { describe, expect, it } from 'vitest';
import {
  EMPTY_ADDONS,
  addonsForCoverage,
  buildQuickQuoteData,
  buildQuickQuoteShareText,
  cheapestEligibleId,
  engineToken,
  isQuickQuoteExpired,
  matchBrand,
  matchVehicleFromStnk,
  modelTokens,
  parseQuickQuote,
  priceAllProducts,
  priceQuickQuote,
  productDiscountCap,
  provinceFromPlate,
  quickQuoteTitle,
  toWizardPrefill,
  waNumber,
  whatsappUrl,
  type QuickQuoteVehicle,
} from '../quickQuote';
import { calcPremium, getZone } from '../ojkRates';
import { applyInsurerFees } from '../insurerFees';
import { applyUwLoading, assessInsurerProduct } from '../purchaseEligibility';
import { premiumBase } from '../../supabase/functions/_shared/agentEarnings';
import { AGENT_APPLICATION_FEE } from '../agentFees';
import type { SpInsurerProduct } from '../dbTypes';

const product = (over: Partial<SpInsurerProduct> = {}): SpInsurerProduct => ({
  id: 'prod-a',
  insurer_id: 'ins-a',
  product_type: 'CAR',
  vehicle_coverage: 'COMPREHENSIVE',
  base_commission_rate: 0.2,
  max_discount_rate: 0.1,
  coin_rate: 0,
  stamp_duty: 10000,
  policy_cost: 45000,
  authorized_garage_rate: 0,
  authorized_garage_max_age_years: 0,
  is_active: true,
  insurer_name: 'Asuransi A',
  insurer_code: 'A',
  insurer_logo_url: '',
  uw_rules: null,
  ...over,
});

const avanza: QuickQuoteVehicle = {
  brand: 'Toyota',
  model: 'ALL NEW AVANZA 1.5 G M/T',
  year: 2023,
  plate: 'B 1234 KJT',
  province: 'DKI Jakarta',
  sumInsured: 220_000_000,
  color: 'Putih',
  chassis: 'MHKAA1BY0PK000001',
  engine: '2NRA000001',
  ownerName: 'Budi Santoso',
};

const floodRiot = { ...EMPTY_ADDONS, flood: true, riot: true };

describe('hitung cepat — pencocokan STNK', () => {
  it('menormalkan tipe STNK', () => {
    expect(modelTokens('All New Avanza 1,5 G M/T')).toEqual(['AVANZA', '1.5', 'G', 'MT']);
    expect(engineToken(1496)).toBe('1.5');
    expect(engineToken(1329)).toBe('1.3');
    expect(engineToken(null)).toBeNull();
    expect(engineToken(50)).toBeNull();
  });

  it('mengenali merek walau ditulis panjang', () => {
    expect(matchBrand('TOYOTA')).toBe('Toyota');
    expect(matchBrand('toyota astra')).toBe('Toyota');
    expect(matchBrand('')).toBeNull();
    expect(matchBrand('MEREK TIDAK ADA')).toBeNull();
  });

  it('memilih model yang paling mirip, bukan yang pertama mengandung kata', () => {
    const r = matchVehicleFromStnk({ brand: 'TOYOTA', model: 'AVANZA 1.5 G M/T', year: 2023 });
    expect(r.brand).toBe('Toyota');
    expect(r.best?.model).toBe('ALL NEW AVANZA 1.5 G M/T');
    expect(r.best!.score).toBeGreaterThanOrEqual(0.6);
    expect(r.candidates.length).toBeLessThanOrEqual(3);
    expect(r.best!.marketValue).toBeGreaterThan(0);
  });

  it('memakai isi silinder bila tipe tidak menyebut mesin', () => {
    const r = matchVehicleFromStnk({ brand: 'TOYOTA', model: 'AVANZA G CVT', cylinderCc: 1496, year: 2023 });
    expect(r.best?.model).toContain('1.5 G CVT');
  });

  it('kode tipe STNK yang tercatat dianggap cocok', () => {
    const r = matchVehicleFromStnk({ brand: 'TOYOTA', model: 'W101RE-LBMFJ 1.G MT', year: 2023 });
    expect(r.best?.model).toBe('ALL NEW AVANZA 1.5 G M/T');
    expect(r.best!.score).toBeGreaterThanOrEqual(0.98);
  });

  it('tanpa merek dikenal tidak menebak', () => {
    const r = matchVehicleFromStnk({ brand: 'ZZZ', model: 'AVANZA' });
    expect(r).toEqual({ brand: null, best: null, candidates: [] });
  });

  it('provinsi dari nomor polisi, wilayah OCR sebagai cadangan', () => {
    expect(provinceFromPlate('B 1234 KJT')).toBe('DKI Jakarta');
    expect(provinceFromPlate('ZZ 1', 'Jawa Barat')).toBe('Jawa Barat');
    expect(provinceFromPlate(null)).toBe('');
  });
});

describe('hitung cepat — harga sama dengan wizard pembelian', () => {
  it('contoh: Avanza 220 jt, All Risk + banjir + SRCC di DKI', () => {
    const p = priceQuickQuote({ product: product(), vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, tierCoinRate: 0.01 })!;
    expect(p.breakdown.rate).toBeCloseTo(0.0219, 6);
    expect(p.breakdown.basePremium).toBe(4_818_000);
    expect(p.breakdown.addonPremium).toBe(440_000);
    expect(p.breakdown.adminFee).toBe(45_000);
    expect(p.breakdown.stampDuty).toBe(10_000);
    expect(p.premiumBase).toBe(5_258_000);
    expect(p.payable).toBe(5_319_000);
    expect(p.commissionAmount).toBe(1_051_600);
    expect(p.coins).toBe(52);
  });

  it('rinciannya berjumlah persis total bayar', () => {
    for (const discountRate of [0, 0.05, 0.3]) {
      const p = priceQuickQuote({ product: product(), vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, discountRate })!;
      const sum = p.lines.reduce((s, l) => s + l.amount, 0);
      expect(sum).toBe(p.payable);
    }
  });

  it('rumusnya sama dengan agentPricing di VehicleUnderwritingWizard', () => {
    const prod = product({ uw_rules: { version: 1, age_loadings: [{ vehicle_class: 'ALL', from_age: 0, to_age: 99, rate_pct: 5, per_year: false }] } });
    const discountRate = 0.07;
    const deliveryFee = 25_000;
    const p = priceQuickQuote({ product: prod, vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, discountRate, deliveryFee })!;

    // Salinan langkah wizard (pricedBreakdown + agentPricing).
    const evaluation = assessInsurerProduct(prod, {
      make: 'Toyota', year: 2023, sumInsured: avanza.sumInsured, vehicleClass: 'PASSENGER', useCategory: 'PRIVATE',
      isBrandNew: false, isEv: false, isSportCar: false, paPassengerSeats: 0,
    });
    const breakdown = applyInsurerFees(
      applyUwLoading(calcPremium('CAR', 'COMPREHENSIVE', avanza.sumInsured, getZone(avanza.province), floodRiot), evaluation.loadingPct),
      prod,
    );
    const base = premiumBase(breakdown);
    const baseCommRate = Math.min(0.25, prod.base_commission_rate);
    const maxDiscount = Math.max(0, Math.min(prod.max_discount_rate, baseCommRate));
    const applied = Math.min(discountRate, maxDiscount);
    const discountAmount = Math.round(base * applied);
    const payable = breakdown.total - discountAmount + AGENT_APPLICATION_FEE + deliveryFee;

    expect(p.breakdown).toEqual(breakdown);
    expect(p.discountAmount).toBe(discountAmount);
    expect(p.payable).toBe(payable);
    expect(p.commissionAmount).toBe(Math.round(base * Math.max(0, baseCommRate - applied)));
  });

  it('diskon dibatasi batas produk dan komisi', () => {
    expect(productDiscountCap({ base_commission_rate: 0.2, max_discount_rate: 0.1 })).toBe(0.1);
    expect(productDiscountCap({ base_commission_rate: 0.05, max_discount_rate: 0.1 })).toBe(0.05);
    const p = priceQuickQuote({ product: product(), vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, discountRate: 0.5 })!;
    expect(p.discountRateApplied).toBe(0.1);
    expect(p.commissionAmount).toBe(Math.round(p.premiumBase * 0.1));
  });

  it('TLO tidak menagih perluasan yang tidak terlihat', () => {
    expect(addonsForCoverage('TLO', floodRiot)).toEqual(EMPTY_ADDONS);
    const p = priceQuickQuote({ product: product(), vehicle: avanza, coverage: 'TLO', addons: floodRiot })!;
    expect(p.breakdown.addonPremium).toBe(0);
  });

  it('tanpa provinsi atau harga tidak menghitung', () => {
    expect(priceQuickQuote({ product: product(), vehicle: { ...avanza, province: '' }, coverage: 'TLO', addons: EMPTY_ADDONS })).toBeNull();
    expect(priceQuickQuote({ product: product(), vehicle: { ...avanza, sumInsured: 0 }, coverage: 'TLO', addons: EMPTY_ADDONS })).toBeNull();
  });

  it('urutan kartu: yang ditolak paling bawah, termurah dan komisi', () => {
    const a = product({ id: 'a', base_commission_rate: 0.15 });
    const b = product({ id: 'b', policy_cost: 100_000, base_commission_rate: 0.25 });
    const declined = product({ id: 'x', max_vehicle_age_years: 1 });
    const args = { vehicle: avanza, coverage: 'COMPREHENSIVE' as const, addons: floodRiot };
    expect(priceAllProducts([declined, b, a], args).map(r => r.product.id)).toEqual(['b', 'a', 'x']);
    expect(priceAllProducts([declined, b, a], args, 'cheapest').map(r => r.product.id)).toEqual(['a', 'b', 'x']);
    expect(priceAllProducts([a, b], args, 'commission').map(r => r.product.id)).toEqual(['b', 'a']);
    expect(cheapestEligibleId(priceAllProducts([declined, b, a], args))).toBe('a');
  });
});

describe('hitung cepat — simpan, buka lagi, lanjut beli', () => {
  const price = () => priceQuickQuote({ product: product(), vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, tierCoinRate: 0.01 })!;
  const now = new Date('2026-12-16T03:00:00Z');

  it('data simpanan bolak-balik utuh dan berlaku 14 hari', () => {
    const data = buildQuickQuoteData({ vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, price: price(), customerName: 'Budi Santoso', customerPhone: '0812 3456 7890', match: { source: 'STNK', score: 0.96 }, now });
    expect(JSON.stringify(data).length).toBeLessThan(64 * 1024);
    expect(data.vehicle_description).toBe('Toyota ALL NEW AVANZA 1.5 G M/T 2023 (B 1234 KJT)');
    const back = parseQuickQuote({ quote_data: JSON.parse(JSON.stringify(data)) });
    expect(back).toEqual(data);
    expect(back?.customer_name).toBe('Budi Santoso');
    expect(isQuickQuoteExpired(data, new Date('2026-12-29T00:00:00Z'))).toBe(false);
    expect(isQuickQuoteExpired(data, new Date('2026-12-31T00:00:00Z'))).toBe(true);
  });

  it('baris Penawaran biasa tidak dianggap hitung cepat', () => {
    expect(parseQuickQuote({ quote_data: { vehicle: 'Avanza' } })).toBeNull();
    expect(parseQuickQuote({ quote_data: null })).toBeNull();
    expect(parseQuickQuote({ quote_data: { kind: 'QUICK_QUOTE', version: 1, vehicle: {} } })).toBeNull();
  });

  it('nama simpanan', () => {
    expect(quickQuoteTitle('Budi', avanza)).toBe('Budi · B 1234 KJT');
    expect(quickQuoteTitle('', avanza)).toBe('B 1234 KJT · Toyota ALL NEW AVANZA 1.5 G M/T');
  });

  it('semua data dibawa ke wizard pembelian', () => {
    const data = buildQuickQuoteData({ vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, price: price(), customerPhone: '08123', match: { source: 'STNK', score: 0.9 }, now });
    const file = new File(['x'], 'stnk.jpg', { type: 'image/jpeg' });
    const pre = toWizardPrefill(data, { clientName: 'Budi', stnkFile: file });
    expect(pre).toMatchObject({
      clientName: 'Budi', clientPhone: '08123', province: 'DKI Jakarta', brand: 'Toyota', model: avanza.model, year: 2023,
      price: 220_000_000, coverage: 'COMPREHENSIVE', plate: 'B 1234 KJT', chassis: avanza.chassis, engine: avanza.engine,
      color: 'Putih', insurerId: 'ins-a', insurerProductId: 'prod-a', discountRate: 0,
    });
    expect(pre.addons).toMatchObject({ flood: true, riot: true, earthquake: false });
    expect(pre.stnkFile).toBe(file);
  });

  it('pesan WhatsApp tidak memuat komisi atau koin', () => {
    const data = buildQuickQuoteData({ vehicle: avanza, coverage: 'COMPREHENSIVE', addons: floodRiot, price: price(), customerPhone: '', match: { source: 'MANUAL', score: null }, now });
    const text = buildQuickQuoteShareText(data, { customerName: 'Budi', agentName: 'Sari', agentCode: 'AG-001' });
    expect(text).toContain('Rp 5.319.000');
    expect(text).toContain('Banjir, SRCC');
    expect(text).toContain('AG-001');
    expect(text.toLowerCase()).not.toMatch(/komisi|koin|coin|1\.051\.600/);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('nomor WhatsApp', () => {
    expect(waNumber('0812-3456-7890')).toBe('6281234567890');
    expect(waNumber('+62 812 3456 7890')).toBe('6281234567890');
    expect(waNumber('812345678')).toBe('62812345678');
    expect(waNumber('123')).toBe('');
    expect(whatsappUrl('', 'Halo')).toBe('https://wa.me/?text=Halo');
  });
});
