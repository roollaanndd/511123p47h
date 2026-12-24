// Aturan target bulanan mitra (v2.72.0) — fungsi murni, tanpa Supabase,
// supaya bisa diuji langsung. Sumber kebenaran tetap di database:
// supabase/migrations/20261224_agent_monthly_targets.sql
// (get_my_monthly_target). Fungsi di sini hanya cermin untuk tampilan dan uji.
//
// Urutan: target khusus mitra → target tier mitra → bawaan Rp10.000.000.

/** Target bawaan bila tier belum diberi target. Sama dengan `c_default` di SQL. */
export const DEFAULT_MONTHLY_TARGET = 10_000_000;

/** Batas yang sama dengan CHECK di tabel. */
export const MIN_MONTHLY_TARGET = 1_000;
export const MAX_MONTHLY_TARGET = 100_000_000_000;

export type MonthlyTargetSource = 'AGENT' | 'TIER' | 'DEFAULT';

export interface MonthlyTarget {
  amount: number;
  source: MonthlyTargetSource;
  tierCode: string | null;
  defaultAmount: number;
}

/** Target bawaan yang dipakai Papan peringkat bila server belum bisa dibaca. */
export const DEFAULT_TARGET: MonthlyTarget = {
  amount: DEFAULT_MONTHLY_TARGET,
  source: 'DEFAULT',
  tierCode: null,
  defaultAmount: DEFAULT_MONTHLY_TARGET,
};

const isValidAmount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= MIN_MONTHLY_TARGET && v <= MAX_MONTHLY_TARGET;

/** Cermin get_my_monthly_target(): mitra menang atas tier, tier menang atas bawaan. */
export function resolveMonthlyTarget(input: {
  agentAmount?: number | null;
  tierAmount?: number | null;
  tierCode?: string | null;
}): MonthlyTarget {
  const tierCode = input.tierCode ?? null;
  if (isValidAmount(input.agentAmount)) {
    return { amount: input.agentAmount, source: 'AGENT', tierCode, defaultAmount: DEFAULT_MONTHLY_TARGET };
  }
  if (isValidAmount(input.tierAmount)) {
    return { amount: input.tierAmount, source: 'TIER', tierCode, defaultAmount: DEFAULT_MONTHLY_TARGET };
  }
  return { amount: DEFAULT_MONTHLY_TARGET, source: 'DEFAULT', tierCode, defaultAmount: DEFAULT_MONTHLY_TARGET };
}

/**
 * Baca jawaban RPC get_my_monthly_target(). Jawaban yang tidak lengkap atau
 * aneh tidak dipercaya: hasilnya null, dan pemanggil memakai bawaan.
 */
export function parseMonthlyTargetResponse(raw: unknown): MonthlyTarget | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const amount = typeof r.amount === 'string' ? Number(r.amount) : r.amount;
  if (!isValidAmount(amount)) return null;
  const source = r.source;
  if (source !== 'AGENT' && source !== 'TIER' && source !== 'DEFAULT') return null;
  const def = typeof r.default_amount === 'string' ? Number(r.default_amount) : r.default_amount;
  return {
    amount,
    source,
    tierCode: typeof r.tier_code === 'string' ? r.tier_code : null,
    defaultAmount: isValidAmount(def) ? def : DEFAULT_MONTHLY_TARGET,
  };
}

/** Persen tercapai, 0–100, aman untuk target 0 atau angka rusak. */
export function targetProgress(achieved: number, target: number): number {
  if (!Number.isFinite(achieved) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(Math.max((achieved / target) * 100, 0), 100);
}

/**
 * Ubah isian admin ("15.000.000", "Rp 15.000.000", "15000000") menjadi
 * rupiah bulat. Hanya angka dan pemisah ribuan titik/spasi yang diterima;
 * koma desimal ditolak karena target dalam rupiah penuh.
 */
export function parseTargetInput(raw: string): { ok: true; amount: number } | { ok: false; error: string } {
  const s = raw.trim().replace(/^rp\.?\s*/i, '');
  if (s === '') return { ok: false, error: 'Isi target dalam rupiah.' };
  if (!/^\d{1,3}([.\s]?\d{3})*$|^\d+$/.test(s)) {
    return { ok: false, error: 'Tulis angka rupiah saja, mis. 15.000.000.' };
  }
  const amount = Number(s.replace(/[.\s]/g, ''));
  if (!Number.isSafeInteger(amount)) return { ok: false, error: 'Angka target tidak valid.' };
  if (amount < MIN_MONTHLY_TARGET) return { ok: false, error: 'Target paling kecil Rp1.000.' };
  if (amount > MAX_MONTHLY_TARGET) return { ok: false, error: 'Target paling besar Rp100.000.000.000.' };
  return { ok: true, amount };
}

/** Kalimat sumber target untuk mitra di Papan peringkat. */
export function targetSourceLabel(target: MonthlyTarget, tierName: string | null, lang: 'id' | 'en' = 'id'): string {
  if (target.source === 'AGENT') return lang === 'en' ? 'Set for you by SurePath' : 'Diatur khusus untuk Anda';
  if (target.source === 'TIER') {
    const name = tierName ?? target.tierCode ?? '';
    return lang === 'en' ? `Target for tier ${name}` : `Target tier ${name}`;
  }
  return lang === 'en' ? 'Standard target' : 'Target standar';
}

/** Pesan Indonesia untuk galat RPC (kode SQLSTATE dari fungsi target). */
export function targetErrorMessage(err: { code?: string; message?: string } | null | undefined): string {
  if (!err) return 'Terjadi kesalahan. Coba lagi.';
  switch (err.code) {
    case '42501': return 'Peran Anda tidak bisa mengubah target ini.';
    case 'P0002': return err.message || 'Data tidak ditemukan.';
    case '22023': return err.message || 'Isian target tidak valid.';
    case 'PGRST202':
    case '42883':
      return 'Fitur target belum aktif di server. Migrasi database perlu diterapkan dulu.';
    default: return 'Target tidak tersimpan. Coba lagi.';
  }
}
