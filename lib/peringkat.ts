// Aturan layar Peringkat dan perjalanan tier di Apps Mitra (v2.78.0), dipisah
// dari tampilan supaya bisa diuji tanpa DOM. Hanya membaca: urutan peringkat,
// syarat tier, dan kenaikannya tetap ditentukan server dan admin.

import type { SpAgentTier } from '../services/dbTypes';

export interface LeaderEntry {
  agent_id: string;
  agent_name: string;
  agent_code: string;
  tier: string | null;
  total_commission: number;
}

/** Server mengirim paling banyak sepuluh mitra. */
export const BOARD_SIZE = 10;

export type Climb =
  /** Peringkat 1. `lead` = selisih dengan peringkat 2, null bila sendirian. */
  | { kind: 'lead'; rank: 1; lead: number | null }
  /** Di papan, masih ada yang di atas. `gap` 0 berarti angkanya sama. */
  | { kind: 'chase'; rank: number; target: number; gap: number }
  /** Di luar papan. `gap` null: papannya belum penuh, satu komisi cair cukup. */
  | { kind: 'outside'; rank: null; gap: number | null };

/** Posisi mitra dan jarak ke posisi berikutnya, dari angka yang sama dengan papannya. */
export function climbOf(rows: readonly LeaderEntry[], agentId: string, mine: number): Climb {
  const at = rows.findIndex(r => r.agent_id === agentId);
  if (at < 0) {
    const last = rows.length >= BOARD_SIZE ? rows[BOARD_SIZE - 1] : null;
    return { kind: 'outside', rank: null, gap: last ? Math.max(0, last.total_commission - mine) : null };
  }
  const own = rows[at].total_commission;
  if (at === 0) return { kind: 'lead', rank: 1, lead: rows[1] ? Math.max(0, own - rows[1].total_commission) : null };
  return { kind: 'chase', rank: at + 1, target: at, gap: Math.max(0, rows[at - 1].total_commission - own) };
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
