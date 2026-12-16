import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

vi.mock('../website', () => ({
  fetchWebsiteSection: vi.fn(async () => null),
  upsertWebsiteSection: vi.fn(async () => ({ ok: true })),
}));

import {
  comingSoonNote, defaultProductAvailability, isGatedProduct, isProductComingSoon,
  parseProductAvailabilityRow, saveProductAvailability, sellBlocker, criteriaProgress,
  GATED_PRODUCTS, PLANNED_PRODUCTS, READINESS_CRITERIA, MAX_COMING_SOON_NOTE,
} from '../productAvailability';
import { upsertWebsiteSection } from '../website';

const ALL_MET = Object.fromEntries(READINESS_CRITERIA.map(c => [c.id, true]));

// v2.36.0 — admin bisa menandai produk non-kendaraan "Segera hadir".

describe('product availability', () => {
  it('bawaan v2.38.1: keempat produk "Segera hadir" sampai admin membukanya', () => {
    const cfg = defaultProductAvailability();
    for (const code of ['TRAVEL', 'PA', 'MPAR', 'LIFE']) {
      expect(isProductComingSoon(cfg, code)).toBe(true);
      expect(comingSoonNote(cfg, code)).toBe('Mitra asuransi sedang disiapkan');
    }
    // "live" yang tersimpan membuka produk hanya bila semua kriteria terpenuhi (v2.39.0).
    const opened = parseProductAvailabilityRow({ extra_json: { products: { PA: { status: 'live', note: '', criteria: ALL_MET } } } });
    expect(isProductComingSoon(opened, 'PA')).toBe(false);
    expect(isProductComingSoon(opened, 'TRAVEL')).toBe(true);
    const bare = parseProductAvailabilityRow({ extra_json: { products: { PA: { status: 'live', note: '' } } } });
    expect(isProductComingSoon(bare, 'PA')).toBe(true);
  });

  it('v2.39.0: produk baru Segera hadir dan tidak bisa dijual tanpa alur beli', () => {
    const planned = ['HOME', 'SHOP', 'PROPERTY', 'CARGO', 'PET', 'HEALTH', 'CYBER'];
    expect(PLANNED_PRODUCTS.map(p => p.code)).toEqual(planned);
    expect(GATED_PRODUCTS).toHaveLength(11);
    for (const code of planned) {
      expect(isGatedProduct(code)).toBe(true);
      expect(isProductComingSoon(defaultProductAvailability(), code)).toBe(true);
      expect(isProductComingSoon(null, code)).toBe(true);
      expect(sellBlocker(code as any, ALL_MET as any)).toBe('Alur beli produk ini belum dibuat');
      // Bahkan baris yang diubah tangan tidak bisa membukanya.
      const forced = parseProductAvailabilityRow({ extra_json: { products: { [code]: { status: 'live', criteria: ALL_MET } } } });
      expect(isProductComingSoon(forced, code)).toBe(true);
    }
  });

  it('kriteria siap jual dihitung dan dijaga saat menyimpan', async () => {
    expect(READINESS_CRITERIA.map(c => c.id)).toEqual(['partner', 'regulator', 'pricing', 'documents', 'claims', 'flow_tested']);
    expect(criteriaProgress({ ...(ALL_MET as any), claims: false })).toEqual({ done: 5, total: 6 });
    expect(sellBlocker('TRAVEL', { ...(ALL_MET as any), claims: false })).toBe('Baru 5 dari 6 kriteria terpenuhi');
    expect(sellBlocker('TRAVEL', ALL_MET as any)).toBeNull();

    const mocked = vi.mocked(upsertWebsiteSection);
    mocked.mockImplementationOnce(async (row: any) => ({ ...row, updated_at: '2026-12-16T00:00:00Z' }));
    const cfg = defaultProductAvailability();
    cfg.products.TRAVEL = { status: 'live', note: '', criteria: { ...(ALL_MET as any), pricing: false } };
    cfg.products.PA = { status: 'live', note: '', criteria: ALL_MET as any };
    cfg.products.HOME = { status: 'live', note: '', criteria: ALL_MET as any };
    const res = await saveProductAvailability(cfg);
    const sent = (mocked.mock.calls.at(-1)![0] as any).extra_json.products;
    expect(sent.TRAVEL.status).toBe('coming_soon');
    expect(sent.PA.status).toBe('live');
    expect(sent.HOME.status).toBe('coming_soon');
    expect(sent.HOME.criteria.partner).toBe(true);
    expect(res.ok).toBe(true);
  });

  it('membaca baris sp_website_config dan mengabaikan nilai asing', () => {
    const cfg = parseProductAvailabilityRow({
      updated_at: '2026-12-16T00:00:00Z',
      extra_json: { products: {
        TRAVEL: { status: 'coming_soon', note: '  Mitra asuransi sedang disiapkan  ' },
        PA: { status: 'hidden' },
        CAR: { status: 'coming_soon' },
        LIFE: { status: 'coming_soon', note: 'x'.repeat(300) },
      } },
    });
    expect(isProductComingSoon(cfg, 'TRAVEL')).toBe(true);
    expect(comingSoonNote(cfg, 'TRAVEL')).toBe('Mitra asuransi sedang disiapkan');
    // Status asing tidak membuka produk: tetap "Segera hadir".
    expect(isProductComingSoon(cfg, 'PA')).toBe(true);
    expect(isProductComingSoon(cfg, 'CAR')).toBe(false);
    expect(comingSoonNote(cfg, 'LIFE')).toHaveLength(MAX_COMING_SOON_NOTE);
    expect(cfg.updatedAt).toBe('2026-12-16T00:00:00Z');
    expect(parseProductAvailabilityRow(null)).toEqual(defaultProductAvailability());
  });

  it('mobil dan motor tidak bisa ditandai dari sini', () => {
    expect(isGatedProduct('CAR')).toBe(false);
    expect(isGatedProduct('MOTORCYCLE')).toBe(false);
    expect(isGatedProduct('MPAR')).toBe(true);
  });

  it('wizard non-kendaraan dibungkus gerbang "Segera hadir" dan admin punya kontrolnya', () => {
    const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
    expect(read('components/TravelInsuranceWizard.tsx')).toContain("withComingSoonGate(");
    expect(read('components/PAInsuranceWizard.tsx')).toContain("withComingSoonGate(");
    expect(read('components/MPARInsuranceWizard.tsx')).toContain("withComingSoonGate(");
    expect(read('components/agent/LifeInsuranceWizard.tsx')).toContain("withComingSoonGate(");
    // Tidak ada nama asuransi atau premi karangan di wizard Jiwa.
    const life = read('components/agent/LifeInsuranceWizard.tsx');
    expect(life).not.toMatch(/prudential/i);
    expect(life).not.toContain('calcAnnualPremium');
    expect(life).not.toContain('getBaseRate');
    expect(read('components/admin/OpsConsoleView.tsx')).toContain('<ProductAvailabilityControl />');
    // Produk tanpa alur beli tampil di Apps Mitra dan aplikasi nasabah.
    expect(read('components/agent/AgentQuoteBuilder.tsx')).toContain('<UpcomingProductsList');
    expect(read('components/customer/CustomerPortal.tsx')).toContain('<UpcomingProductsList');
    expect(read('components/admin/ProductAvailabilityControl.tsx')).toContain('READINESS_CRITERIA');
  });
});
