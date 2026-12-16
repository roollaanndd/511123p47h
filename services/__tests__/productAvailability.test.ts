import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

vi.mock('../website', () => ({
  fetchWebsiteSection: vi.fn(async () => null),
  upsertWebsiteSection: vi.fn(async () => ({ ok: true })),
}));

import {
  comingSoonNote, defaultProductAvailability, isGatedProduct, isProductComingSoon,
  parseProductAvailabilityRow, MAX_COMING_SOON_NOTE,
} from '../productAvailability';

// v2.35.0 — admin bisa menandai produk non-kendaraan "Segera hadir".

describe('product availability', () => {
  it('bawaan: semua produk tetap dijual (tidak ada perubahan sampai admin bertindak)', () => {
    const cfg = defaultProductAvailability();
    for (const code of ['TRAVEL', 'PA', 'MPAR', 'LIFE']) expect(isProductComingSoon(cfg, code)).toBe(false);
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
    expect(isProductComingSoon(cfg, 'PA')).toBe(false);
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
    expect(read('components/admin/OpsConsoleView.tsx')).toContain('<ProductAvailabilityControl />');
  });
});
