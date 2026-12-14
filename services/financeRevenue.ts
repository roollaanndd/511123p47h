// v2.20.0 — klien untuk pencatatan pendapatan per asuransi (tim finance).
//
// Tarif komisi OJK dan pendapatan tambahan disimpan di
// sp_insurer_finance_terms; nominal per polis dikunci saat order dibuat di
// sp_policy_revenue. Semua lewat data-gateway dan hanya untuk role finance —
// angka ini tidak pernah dikirim ke aplikasi agen atau nasabah.
import { callGateway } from './db';

export interface FinanceInsurer { id: string; code: string | null; name: string; is_active: boolean | null }

export interface InsurerFinanceTerms {
  id: string;
  insurer_id: string;
  product_type: string;
  ojk_commission_rate: number;
  additional_income_rate: number;
  effective_from: string;
  notes: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface PolicyRevenueSnapshot {
  premium_basis: number;
  policy_cost: number;
  stamp_duty: number;
  other_fees: number;
  discount_amount: number;
  total_payable: number;
  ojk_commission_rate: number;
  ojk_commission_amount: number;
  additional_income_rate: number;
  additional_income_amount: number;
  agent_commission_rate: number;
  agent_commission_amount: number;
  coin_reward: number;
  source: 'ORDER_CREATED' | 'BACKFILL';
  captured_at: string;
}

export interface PolicyRevenueRow {
  order_id: string;
  order_number: string | null;
  created_at: string;
  status: string | null;
  policy_number: string | null;
  product_name: string | null;
  insurer_id: string | null;
  insurer_name: string | null;
  revenue: PolicyRevenueSnapshot | null;
}

export async function listInsurerFinanceTerms(): Promise<{ insurers: FinanceInsurer[]; terms: InsurerFinanceTerms[]; error?: string }> {
  const res = await callGateway('admin_list_insurer_finance_terms');
  if (res.error) return { insurers: [], terms: [], error: res.error };
  const data = (res.data ?? {}) as { insurers?: FinanceInsurer[]; terms?: InsurerFinanceTerms[] };
  return { insurers: data.insurers ?? [], terms: data.terms ?? [] };
}

export interface UpsertFinanceTermsInput {
  insurer_id: string;
  product_type?: string;
  ojk_commission_pct: number;
  additional_income_pct: number;
  effective_from?: string;
  notes?: string;
}

export async function upsertInsurerFinanceTerms(input: UpsertFinanceTermsInput): Promise<{ error?: string }> {
  const res = await callGateway('admin_upsert_insurer_finance_terms', input as unknown as Record<string, unknown>);
  return res.error ? { error: res.error } : {};
}

export async function getPolicyRevenueReport(params: { from: string; to: string; insurer_id?: string }): Promise<{ rows: PolicyRevenueRow[]; truncated: boolean; error?: string }> {
  const res = await callGateway('admin_policy_revenue_report', params as Record<string, unknown>);
  if (res.error) return { rows: [], truncated: false, error: res.error };
  const data = (res.data ?? {}) as { rows?: PolicyRevenueRow[]; truncated?: boolean };
  return { rows: data.rows ?? [], truncated: Boolean(data.truncated) };
}

export async function capturePolicyRevenue(orderIds: string[]): Promise<{ captured: number; error?: string }> {
  const res = await callGateway('admin_capture_policy_revenue', { order_ids: orderIds });
  if (res.error) return { captured: 0, error: res.error };
  return { captured: Number((res.data as { captured?: number } | undefined)?.captured ?? 0) };
}

/** Ringkasan laporan; order tanpa catatan dihitung terpisah, tidak dianggap 0. */
export function summarizePolicyRevenue(rows: PolicyRevenueRow[]) {
  let premium = 0, ojk = 0, additional = 0, agent = 0, missing = 0;
  for (const r of rows) {
    if (!r.revenue) { missing += 1; continue; }
    premium += r.revenue.premium_basis;
    ojk += r.revenue.ojk_commission_amount;
    additional += r.revenue.additional_income_amount;
    agent += r.revenue.agent_commission_amount;
  }
  return { orders: rows.length, recorded: rows.length - missing, missing, premium, ojk, additional, agent, surepath: ojk + additional };
}
