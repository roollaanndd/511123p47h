// agentEarnings.ts — satu sumber hitungan komisi & koin agen (v2.22.1).
//
// Aturan bisnis (Roland, 13 Des 2026):
//   1. Diskon yang diberikan ke nasabah MEMOTONG komisi agen, rupiah per
//      rupiah. Komisi tidak pernah negatif.
//   2. Koin SurePath HANYA dari besaran koin di pengaturan Tier agen
//      (sp_agent_tiers.coin_bonus_rate, dibaca sebagai "koin x% dari premi").
//      Tidak ada koin per produk asuransi dan tidak ada bonus koin tambahan.
//   3. Komisi dan koin hanya untuk agen. Peran lain (nasabah, B2B, admin)
//      tidak mendapat komisi atau koin dari pembeliannya sendiri.
//   4. (v2.29.0) Komisi, koin dan diskon dari komisi dihitung dari PREMI
//      saja: premi pokok (termasuk loading underwriting) + perluasan. Biaya
//      polis, materai, biaya aplikasi dan ongkos kirim tidak ikut dihitung.
//
// Modul ini murni (tanpa Deno/DB) supaya bisa diuji di vitest dan dipakai
// edge function maupun klien.

export interface AgentEarningsInput {
  /** Dasar komisi = premi pokok + perluasan, tanpa biaya apa pun (lihat premiumBase()). */
  premiumBase: number;
  /** Tarif komisi agen dari konfigurasi produk asuransi (0..1). */
  commissionRate: number;
  /** Diskon rupiah yang diterima nasabah (dari komisi agen atau kode promo). */
  discountAmount: number;
  /** Tarif koin tier agen (0..1). 1 koin = Rp1.000. */
  tierCoinRate: number;
  /** Apakah pembeli adalah agen. Selain agen → komisi & koin 0. */
  isAgent: boolean;
}

export interface AgentEarnings {
  /** Komisi sebelum diskon. */
  commissionBeforeDiscount: number;
  /** Komisi bersih yang diterima agen. */
  commissionAmount: number;
  /** Tarif efektif = komisi bersih / dasar premi (4 desimal). */
  effectiveCommissionRate: number;
  /** Koin SurePath dari tier agen. */
  coinReward: number;
}

const money = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const rate = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, 1);
};

/**
 * Dasar komisi, koin dan diskon agen: premi pokok (sudah termasuk loading
 * underwriting) + perluasan. Biaya polis, materai, biaya aplikasi dan ongkos
 * kirim sengaja tidak masuk (keputusan Roland, 13 Des 2026).
 */
export function premiumBase(parts: { basePremium?: unknown; addonPremium?: unknown }): number {
  return money(parts.basePremium) + money(parts.addonPremium);
}

export function computeAgentEarnings(input: AgentEarningsInput): AgentEarnings {
  const gross = money(input.premiumBase);
  if (!input.isAgent || gross <= 0) {
    return { commissionBeforeDiscount: 0, commissionAmount: 0, effectiveCommissionRate: 0, coinReward: 0 };
  }
  const commissionBeforeDiscount = Math.round(gross * rate(input.commissionRate));
  const commissionAmount = Math.max(0, commissionBeforeDiscount - money(input.discountAmount));
  const effectiveCommissionRate = Math.round((commissionAmount / gross) * 10_000) / 10_000;
  const coinReward = Math.floor((gross * rate(input.tierCoinRate)) / 1000);
  return { commissionBeforeDiscount, commissionAmount, effectiveCommissionRate, coinReward };
}

export interface TierCoinRow {
  code: string;
  coin_bonus_rate?: number | string | null;
  is_default?: boolean | null;
  is_active?: boolean | null;
}

/**
 * Tarif koin untuk tier agen. Tier aktif yang cocok → tarifnya; tier tidak
 * dikenal/nonaktif → tier default; tidak ada default → 0.
 */
export function resolveTierCoinRate(tiers: TierCoinRow[] | null | undefined, tierCode: string | null | undefined): number {
  const list = (tiers ?? []).filter((t) => t && t.is_active !== false);
  const wanted = tierCode ? String(tierCode).trim().toUpperCase() : '';
  const match = wanted ? list.find((t) => String(t.code ?? '').toUpperCase() === wanted) : undefined;
  const chosen = match ?? list.find((t) => t.is_default) ?? null;
  return chosen ? rate(chosen.coin_bonus_rate) : 0;
}
