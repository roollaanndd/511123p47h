// _shared/insurerPrivacy.ts
// v2.35.0 — Asuransi tidak boleh tahu siapa agen yang mengajukan order.
// Yang boleh sampai ke pihak asuransi hanya KODE agen (sp_users.agent_code):
// tanpa nama, telepon, email, id akun, komisi atau koin.
// v2.35 — hasil verifikasi foto survei (vehicle_details.photo_verification)
// ikut diredaksi: model perangkat, koordinat GPS dan nama berkas asli foto
// bisa mengidentifikasi agen yang memotret, jadi tidak dikirim ke asuransi.

import { redactPhotoVerificationForInsurer } from './surveyPhotoForensics.ts';

/** Kolom order yang mengidentifikasi agen/pengaju atau memuat komisi. */
export const INSURER_HIDDEN_ORDER_FIELDS = [
  'agent_id', 'agent_name', 'agent_code', 'agent_phone', 'agent_email',
  'client_id', 'created_by', 'submitted_by', 'referral_code', 'referrer_id',
  'commission_rate', 'commission_amount', 'coin_reward', 'reviewer_id',
] as const;

export function stripAgentFields<T extends Record<string, unknown> | null | undefined>(order: T): T {
  if (!order) return order;
  const out: Record<string, unknown> = { ...order };
  for (const k of INSURER_HIDDEN_ORDER_FIELDS) delete out[k];
  const vd = out.vehicle_details;
  if (vd && typeof vd === 'object' && !Array.isArray(vd) && 'photo_verification' in (vd as Record<string, unknown>)) {
    const v = vd as Record<string, unknown>;
    out.vehicle_details = { ...v, photo_verification: redactPhotoVerificationForInsurer(v.photo_verification) };
  }
  return out as T;
}

/** Baris agen dari sp_users → kode agen yang boleh dilihat asuransi. */
export function agentCodeFor(user: { role?: string | null; agent_code?: string | null } | null | undefined): string | null {
  if (!user || user.role !== 'AGENT') return null;
  const code = String(user.agent_code ?? '').trim();
  return code ? code.slice(0, 50) : null;
}

/** Buang semua data agen, lalu tempelkan agent_code dari peta id → kode. */
export function redactForInsurer<T extends Record<string, unknown>>(row: T, codes: Map<string, string | null>): T {
  const agentId = typeof row?.agent_id === 'string' ? row.agent_id : '';
  return { ...stripAgentFields(row), agent_code: (agentId && codes.get(agentId)) || null } as T;
}

/** Versi async: membaca kode agen dari sp_users sekali untuk semua baris. */
// deno-lint-ignore no-explicit-any
export async function withAgentCodeOnly<T extends Record<string, unknown>>(db: any, rows: T[]): Promise<T[]> {
  const ids = [...new Set(rows.map(r => r?.agent_id).filter((v): v is string => typeof v === 'string' && v.length > 0))];
  const codes = new Map<string, string | null>();
  if (ids.length > 0) {
    const { data } = await db.from('sp_users').select('id, role, agent_code').in('id', ids);
    for (const u of (data ?? []) as Array<{ id: string; role?: string | null; agent_code?: string | null }>) {
      codes.set(u.id, agentCodeFor(u));
    }
  }
  return rows.map(r => redactForInsurer(r, codes));
}
