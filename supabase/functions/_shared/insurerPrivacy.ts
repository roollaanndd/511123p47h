// _shared/insurerPrivacy.ts
// v2.35.0 — Asuransi tidak boleh tahu siapa agen yang mengajukan order.
// Yang boleh sampai ke pihak asuransi hanya KODE agen (sp_users.agent_code):
// tanpa nama, telepon, email, id akun, komisi atau koin.
// v2.35 — hasil verifikasi foto survei (vehicle_details.photo_verification)
// ikut diredaksi: model perangkat, koordinat GPS dan nama berkas asli foto
// bisa mengidentifikasi agen yang memotret, jadi tidak dikirim ke asuransi.

// v2.35 — kontak nasabah (client_phone / client_email, juga
// vehicle_details.insured.phone/email) dikosongkan untuk asuransi bila
// isinya sama dengan nomor HP atau email agen pengaju. Di data nyata ada
// agen yang mengisi nomornya sendiri sebagai nomor nasabah, sehingga kontak
// agen ikut terbaca asuransi.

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

/** Nomor HP dinormalkan ke bentuk 08xxx; null bila terlalu pendek untuk dibandingkan. */
export function phoneKey(v: unknown): string | null {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('62')) d = '0' + d.slice(2);
  else if (d.startsWith('8')) d = '0' + d;
  return d.length >= 9 ? d : null;
}

/** Email dinormalkan (trim, huruf kecil); null bila kosong. */
export function emailKey(v: unknown): string | null {
  const e = String(v ?? '').trim().toLowerCase();
  return e.includes('@') ? e : null;
}

export interface AgentContact { phone: string | null; email: string | null }

/** true bila nomor/email ini milik agen yang dimaksud. */
export function isAgentContact(value: unknown, kind: 'phone' | 'email', agent: AgentContact | null | undefined): boolean {
  if (!agent) return false;
  if (kind === 'phone') { const k = phoneKey(value); return !!k && k === agent.phone; }
  const k = emailKey(value); return !!k && k === agent.email;
}

function blankAgentContact(row: Record<string, unknown>, agent: AgentContact | null | undefined): Record<string, unknown> {
  if (!agent || (!agent.phone && !agent.email)) return row;
  const out: Record<string, unknown> = { ...row };
  if (isAgentContact(out.client_phone, 'phone', agent)) out.client_phone = null;
  if (isAgentContact(out.client_email, 'email', agent)) out.client_email = null;
  const vd = out.vehicle_details;
  if (vd && typeof vd === 'object' && !Array.isArray(vd)) {
    const ins = (vd as Record<string, unknown>).insured;
    if (ins && typeof ins === 'object' && !Array.isArray(ins)) {
      const i = { ...(ins as Record<string, unknown>) };
      let changed = false;
      if (isAgentContact(i.phone, 'phone', agent)) { delete i.phone; changed = true; }
      if (isAgentContact(i.email, 'email', agent)) { delete i.email; changed = true; }
      if (changed) out.vehicle_details = { ...(vd as Record<string, unknown>), insured: i };
    }
  }
  return out;
}

/** Buang semua data agen, lalu tempelkan agent_code dari peta id → kode. */
export function redactForInsurer<T extends Record<string, unknown>>(
  row: T,
  codes: Map<string, string | null>,
  contacts?: Map<string, AgentContact>,
): T {
  const agentId = typeof row?.agent_id === 'string' ? row.agent_id : '';
  const cleaned = blankAgentContact(row, agentId ? contacts?.get(agentId) : null);
  return { ...stripAgentFields(cleaned), agent_code: (agentId && codes.get(agentId)) || null } as unknown as T;
}

/** Versi async: membaca kode agen dari sp_users sekali untuk semua baris. */
// deno-lint-ignore no-explicit-any
export async function withAgentCodeOnly<T extends Record<string, unknown>>(db: any, rows: T[]): Promise<T[]> {
  const ids = [...new Set(rows.map(r => r?.agent_id).filter((v): v is string => typeof v === 'string' && v.length > 0))];
  const codes = new Map<string, string | null>();
  const contacts = new Map<string, AgentContact>();
  if (ids.length > 0) {
    const { data } = await db.from('sp_users').select('id, role, agent_code, phone, email').in('id', ids);
    for (const u of (data ?? []) as Array<{ id: string; role?: string | null; agent_code?: string | null; phone?: string | null; email?: string | null }>) {
      codes.set(u.id, agentCodeFor(u));
      contacts.set(u.id, { phone: phoneKey(u.phone), email: emailKey(u.email) });
    }
  }
  return rows.map(r => redactForInsurer(r, codes, contacts));
}
