// promoDiscount.ts: satu rumus potongan kode promo untuk layar dan server.
//
// Dulu wizard nasabah dan create_policy_order menghitung sendiri-sendiri dengan
// dasar yang berbeda, jadi total di layar tidak sama dengan tagihan. Batas
// potongan sama untuk semua jenis promo: max_discount_rate produk (maks. 25%).
// Modul murni, tanpa impor Deno.

export interface PromoTerms {
  type: 'PERCENT' | 'NOMINAL';
  value: number;
}

/** `grossTotal` = jumlah semua komponen tagihan sebelum potongan. */
export function promoDiscount(
  promo: PromoTerms | null | undefined, grossTotal: number, maxRate: number,
): { rate: number; amount: number } {
  const value = Number(promo?.value);
  const gross = Math.max(0, Math.round(Number(grossTotal)) || 0);
  const cap = Math.min(Math.max(Number(maxRate) || 0, 0), 1);
  if (!promo || !Number.isFinite(value) || value <= 0 || gross === 0) return { rate: 0, amount: 0 };
  if (promo.type === 'PERCENT') {
    const rate = Math.min(value / 100, cap);
    return { rate, amount: Math.round(gross * rate) };
  }
  const amount = Math.min(Math.round(value), Math.round(gross * cap));
  return { rate: amount / gross, amount };
}
