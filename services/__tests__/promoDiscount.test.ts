import { describe, expect, it } from 'vitest';
import { promoDiscount } from '../../supabase/functions/_shared/promoDiscount';

describe('promoDiscount: rumus yang sama di layar dan server', () => {
  it('persen dihitung dari seluruh tagihan dan dibatasi batas produk', () => {
    expect(promoDiscount({ type: 'PERCENT', value: 10 }, 2_021_000, 0.25)).toEqual({ rate: 0.1, amount: 202_100 });
    expect(promoDiscount({ type: 'PERCENT', value: 10 }, 2_021_000, 0.08).amount).toBe(161_680);
  });
  it('nominal ikut dibatasi batas produk', () => {
    expect(promoDiscount({ type: 'NOMINAL', value: 100_000 }, 2_000_000, 0.25)).toEqual({ rate: 0.05, amount: 100_000 });
    expect(promoDiscount({ type: 'NOMINAL', value: 1_900_000 }, 2_000_000, 0.25).amount).toBe(500_000);
  });
  it('tanpa kode, nilai aneh, atau tanpa asuransi: tidak ada potongan', () => {
    for (const p of [null, { type: 'PERCENT', value: -5 }, { type: 'NOMINAL', value: NaN }] as const) expect(promoDiscount(p, 1_000_000, 0.25).amount).toBe(0);
    expect(promoDiscount({ type: 'PERCENT', value: 10 }, 1_000_000, 0).amount).toBe(0);
    expect(promoDiscount({ type: 'PERCENT', value: 10 }, 0, 0.25).amount).toBe(0);
  });
});
