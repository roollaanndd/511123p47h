// Target bulanan mitra (v2.72.0).
//
// Dibaca dan ditulis lewat fungsi Postgres (supabase.rpc), BUKAN data-gateway:
// fungsinya SECURITY DEFINER dan mengecek peran pemanggil sendiri, tabelnya
// deny-all untuk klien. Lihat supabase/migrations/20261224_agent_monthly_targets.sql.
// Alasan memakai rpc: fitur ini tidak bergantung pada deploy edge function.

import { supabase } from './db';
import {
  DEFAULT_TARGET,
  parseMonthlyTargetResponse,
  targetErrorMessage,
  type MonthlyTarget,
} from './agentTargetRules';

export * from './agentTargetRules';

export interface AdminTierTarget {
  code: string;
  name: string;
  rank: number;
  color: string;
  is_default: boolean;
  /** null = belum diatur, memakai bawaan. */
  monthly_target_amount: number | null;
  updated_at: string | null;
  agent_count: number;
}

export interface AdminAgentTargetOverride {
  agent_id: string;
  name: string;
  agent_code: string | null;
  tier: string | null;
  monthly_target_amount: number;
  note: string | null;
  updated_at: string;
}

export interface AdminAgentTargets {
  default_amount: number;
  can_edit_tiers: boolean;
  can_edit_agents: boolean;
  tiers: AdminTierTarget[];
  overrides: AdminAgentTargetOverride[];
}

export interface AgentTargetSearchHit {
  agent_id: string;
  name: string;
  agent_code: string | null;
  tier: string | null;
}

/**
 * Target efektif mitra yang sedang masuk. Bila server menolak atau migrasi
 * belum diterapkan, Papan peringkat memakai target standar Rp10.000.000
 * (perilaku sebelum fitur ini) dan galatnya dicatat.
 */
export async function getMyMonthlyTarget(): Promise<MonthlyTarget> {
  const { data, error } = await supabase.rpc('get_my_monthly_target');
  if (error) {
    console.error('getMyMonthlyTarget:', error);
    return DEFAULT_TARGET;
  }
  const parsed = parseMonthlyTargetResponse(data);
  if (!parsed) {
    console.error('getMyMonthlyTarget: jawaban server tidak dikenali', data);
    return DEFAULT_TARGET;
  }
  return parsed;
}

export async function getAdminAgentTargets(): Promise<{ data: AdminAgentTargets | null; error: string | null }> {
  const { data, error } = await supabase.rpc('admin_list_agent_targets');
  if (error) return { data: null, error: targetErrorMessage(error) };
  const d = (data ?? null) as AdminAgentTargets | null;
  if (!d || !Array.isArray(d.tiers) || !Array.isArray(d.overrides)) {
    return { data: null, error: 'Jawaban server tidak dikenali.' };
  }
  return {
    data: {
      ...d,
      default_amount: Number(d.default_amount),
      tiers: d.tiers.map(t => ({
        ...t,
        monthly_target_amount: t.monthly_target_amount == null ? null : Number(t.monthly_target_amount),
        agent_count: Number(t.agent_count ?? 0),
      })),
      overrides: d.overrides.map(o => ({ ...o, monthly_target_amount: Number(o.monthly_target_amount) })),
    },
    error: null,
  };
}

/** amount null = tier kembali memakai target bawaan. */
export async function setTierMonthlyTarget(tierCode: string, amount: number | null): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('admin_set_tier_monthly_target', { p_tier_code: tierCode, p_amount: amount });
  return { error: error ? targetErrorMessage(error) : null };
}

/** amount null = mitra kembali mengikuti target tiernya. */
export async function setAgentMonthlyTarget(agentId: string, amount: number | null, note?: string | null): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('admin_set_agent_monthly_target', {
    p_agent_id: agentId,
    p_amount: amount,
    p_note: note ?? null,
  });
  return { error: error ? targetErrorMessage(error) : null };
}

export async function searchAgentsForTarget(query: string): Promise<{ data: AgentTargetSearchHit[]; error: string | null }> {
  const q = query.trim();
  if (q.length < 2) return { data: [], error: null };
  const { data, error } = await supabase.rpc('admin_search_agents_for_target', { p_query: q });
  if (error) return { data: [], error: targetErrorMessage(error) };
  return { data: (data ?? []) as AgentTargetSearchHit[], error: null };
}
