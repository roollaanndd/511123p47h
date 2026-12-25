// Aturan layar Peringkat dan perjalanan tier di Apps Mitra (v2.78.0), dipisah
// dari tampilan supaya bisa diuji tanpa DOM. Hanya membaca: urutan peringkat,
// syarat tier, dan kenaikannya tetap ditentukan server dan admin. Nama dan
// angka mitra lain disamarkan sejak v2.79.0 (_shared/agentFigures.ts).

import type { SpAgentTier } from '../services/dbTypes';
import { BOARD_SIZE, type PartnerBoard } from '../supabase/functions/_shared/agentFigures';

/**
 * Sebutan tiap posisi di papan (v2.79.0): nama gunung di Indonesia. Menempel
 * pada posisinya, bukan pada orangnya, jadi tidak membuka siapa yang di sana.
 */
export const PLACE_NAMES = ['Kerinci', 'Semeru', 'Lawu', 'Sindoro', 'Merbabu', 'Merapi', 'Tambora', 'Ijen', 'Papandayan', 'Prau'] as const;

/** Kalimat di bawah posisi Anda. Tidak pernah memuat angka mitra lain. */
export function climbLine(board: PartnerBoard, en = false): string {
  const t = (e: string, id: string) => (en ? e : id);
  const { mine, size } = board;
  if (!mine) {
    return size >= BOARD_SIZE
      ? t('The board is full. Each commission paid this month brings you closer.', 'Papannya sudah penuh. Setiap komisi yang cair bulan ini mendekatkan Anda.')
      : t('One commission paid this month puts you on the board.', 'Satu komisi yang cair bulan ini langsung membawa Anda ke papan.');
  }
  if (mine.place === 1) return t('You lead this month.', 'Anda memimpin bulan ini.');
  const above = mine.place - 1;
  switch (mine.closeness) {
    case 'TIE': return t(`Level with rank ${above}.`, `Angka Anda sama dengan peringkat ${above}.`);
    case 'NEAR': return t(`Almost level with rank ${above}.`, `Sedikit lagi menyamai peringkat ${above}.`);
    case 'HALF': return t(`More than halfway to rank ${above}.`, `Sudah lebih dari separuh jalan ke peringkat ${above}.`);
    default: return t(`Next stop: rank ${above}.`, `Tujuan berikutnya: peringkat ${above}.`);
  }
}

export interface TierMetrics { policiesCount: number; totalPremium: number }
export interface TierNeed { id: 'policies' | 'premium'; have: number; need: number; left: number; pct: number; done: boolean }

/** Syarat sebuah tier dan yang sudah dicapai. Kosong: admin belum menetapkan angkanya. */
export function tierNeeds(tier: Pick<SpAgentTier, 'min_policies_count' | 'min_premium_amount'>, metrics: TierMetrics): TierNeed[] {
  const need = (id: TierNeed['id'], have: number, min: number | null): TierNeed[] => {
    const target = Number(min) || 0;
    if (target <= 0) return [];
    const safe = Math.max(0, Number(have) || 0);
    const done = safe >= target;
    // Belum lengkap tidak pernah dibulatkan jadi 100%.
    return [{ id, have: safe, need: target, left: Math.max(0, target - safe), done, pct: done ? 100 : Math.min(99, Math.floor((safe / target) * 100)) }];
  };
  return [
    ...need('policies', metrics.policiesCount, tier.min_policies_count),
    ...need('premium', metrics.totalPremium, tier.min_premium_amount),
  ];
}

export interface TierGain { id: 'coin' | 'l1' | 'l2'; from: number; to: number }

/** Yang bertambah di tier berikutnya, dalam persen. Yang tidak naik tidak disebut. */
export function tierGains(current: SpAgentTier | null, next: SpAgentTier): TierGain[] {
  const pct = (v: number | null | undefined) => Math.round((Number(v) || 0) * 1000) / 10;
  return ([
    { id: 'coin', from: pct(current?.coin_bonus_rate), to: pct(next.coin_bonus_rate) },
    { id: 'l1', from: pct(current?.l1_override_rate), to: pct(next.l1_override_rate) },
    { id: 'l2', from: pct(current?.l2_override_rate), to: pct(next.l2_override_rate) },
  ] as TierGain[]).filter(g => g.to > g.from);
}

/** Tier sekarang dan berikutnya. Urutan tier dari admin; tier tak dikenal = tier awal. */
export function tierPath(tiers: readonly SpAgentTier[], code?: string | null): { current: SpAgentTier | null; next: SpAgentTier | null; ladder: SpAgentTier[] } {
  const ordered = [...tiers].sort((a, b) => a.rank - b.rank);
  const current = ordered.find(x => x.code === code) ?? ordered.find(x => x.is_default) ?? ordered[0] ?? null;
  const next = current ? ordered.find(x => x.rank > current.rank && !x.is_default) ?? null : null;
  // v2.7.12: tier awal tidak ikut daftar, sama dengan ringkasan di admin.
  return { current, next, ladder: ordered.filter(x => !x.is_default) };
}
