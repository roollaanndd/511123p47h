// services/waAutomation.ts — Admin WA CRM Automation Rules, Logs & Direct Send.
//
// Persists non-sensitive automation toggle & Meta template mappings in
// `sp_website_config` (`section_key = 'wacrm_automation_rules'`), read by
// `supabase/functions/send-whatsapp` at dispatch time and protected by admin
// RLS on write.

import { callGateway, supabase } from './db';
import { fetchWebsiteSection, upsertWebsiteSection } from './website';
import { normalizeE164Phone } from './wacrmService';

export const WA_AUTOMATION_SECTION_KEY = 'wacrm_automation_rules';
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || '';

export type WaAutomationEventKey =
  | 'PAYMENT_CONFIRMED'
  | 'POLICY_ISSUED'
  | 'ORDER_REJECTED'
  | 'AGENT_VERIFIED'
  | 'WITHDRAWAL_APPROVED'
  | 'RENEWAL_REMINDER'
  | 'INSURER_FOLLOWUP';

export interface WaAutomationRule {
  enabled: boolean;
  templateName: string;
  templateLanguage: string;
}

export interface WaAutomationConfig {
  globalEnabled: boolean;
  rules: Record<WaAutomationEventKey, WaAutomationRule>;
  updatedAt?: string;
}

export interface WaAutomationEventMeta {
  key: WaAutomationEventKey;
  title: string;
  audience: 'Agen' | 'Nasabah' | 'Agen & Nasabah' | 'PIC Asuransi';
  trigger: string;
  defaultTemplate: string;
}

export const WA_AUTOMATION_EVENTS: readonly WaAutomationEventMeta[] = [
  {
    key: 'PAYMENT_CONFIRMED',
    title: 'Pembayaran Premi Diterima',
    audience: 'Agen & Nasabah',
    trigger: 'Otomatis saat webhook DOKU mengonfirmasi pelunasan premi',
    defaultTemplate: 'payment_confirmed',
  },
  {
    key: 'POLICY_ISSUED',
    title: 'Polis Disetujui & Terbit',
    audience: 'Agen & Nasabah',
    trigger: 'Otomatis saat Admin/Asuransi mengubah order ke APPROVED atau ISSUED',
    defaultTemplate: 'policy_issued',
  },
  {
    key: 'ORDER_REJECTED',
    title: 'Pengajuan Ditolak / Revisi',
    audience: 'Agen',
    trigger: 'Otomatis saat pengajuan polis ditolak beserta catatan underwriting',
    defaultTemplate: 'order_revision_needed',
  },
  {
    key: 'AGENT_VERIFIED',
    title: 'Akun Agen Diverifikasi',
    audience: 'Agen',
    trigger: 'Otomatis saat Admin/Operator menyetujui pendaftaran Mitra/Agen baru',
    defaultTemplate: 'agent_welcome_verified',
  },
  {
    key: 'WITHDRAWAL_APPROVED',
    title: 'Pencairan Komisi Disetujui',
    audience: 'Agen',
    trigger: 'Otomatis saat penarikan dana agen mencapai final APPROVED oleh Finance',
    defaultTemplate: 'commission_withdrawal_approved',
  },
  {
    key: 'RENEWAL_REMINDER',
    title: 'Pengingat Perpanjangan Polis',
    audience: 'Nasabah',
    trigger: 'Digunakan untuk reminder H-30 / H-7 jatuh tempo polis aktif',
    defaultTemplate: 'renewal_reminder',
  },
  {
    key: 'INSURER_FOLLOWUP',
    title: 'Follow-Up Review Asuransi',
    audience: 'PIC Asuransi',
    trigger: 'Follow-up otomatis untuk pengajuan yang belum direspon asuransi >24 jam',
    defaultTemplate: 'insurer_review_followup',
  },
] as const;

export const DEFAULT_WA_AUTOMATION_CONFIG: WaAutomationConfig = {
  globalEnabled: true,
  rules: {
    PAYMENT_CONFIRMED: { enabled: true, templateName: 'payment_confirmed', templateLanguage: 'id' },
    POLICY_ISSUED: { enabled: true, templateName: 'policy_issued', templateLanguage: 'id' },
    ORDER_REJECTED: { enabled: true, templateName: 'order_revision_needed', templateLanguage: 'id' },
    AGENT_VERIFIED: { enabled: true, templateName: 'agent_welcome_verified', templateLanguage: 'id' },
    WITHDRAWAL_APPROVED: { enabled: true, templateName: 'commission_withdrawal_approved', templateLanguage: 'id' },
    RENEWAL_REMINDER: { enabled: true, templateName: 'renewal_reminder', templateLanguage: 'id' },
    INSURER_FOLLOWUP: { enabled: true, templateName: 'insurer_review_followup', templateLanguage: 'id' },
  },
};

export interface SpWaLogRow {
  id: string;
  phone: string;
  message: string;
  event_type: string;
  status: string;
  response: string;
  sent_at: string;
}

export async function fetchWaAutomationConfig(): Promise<WaAutomationConfig> {
  try {
    const row = await fetchWebsiteSection(WA_AUTOMATION_SECTION_KEY);
    const extra = (row?.extra_json && typeof row.extra_json === 'object' ? row.extra_json : {}) as {
      globalEnabled?: boolean;
      rules?: Partial<Record<WaAutomationEventKey, Partial<WaAutomationRule>>>;
      updatedAt?: string;
    };
    const mergedRules = { ...DEFAULT_WA_AUTOMATION_CONFIG.rules };
    for (const ev of WA_AUTOMATION_EVENTS) {
      const saved = extra.rules?.[ev.key];
      if (saved) {
        mergedRules[ev.key] = {
          enabled: saved.enabled ?? mergedRules[ev.key].enabled,
          templateName: typeof saved.templateName === 'string' ? saved.templateName : mergedRules[ev.key].templateName,
          templateLanguage: typeof saved.templateLanguage === 'string' && saved.templateLanguage.trim()
            ? saved.templateLanguage.trim()
            : 'id',
        };
      }
    }
    return {
      globalEnabled: extra.globalEnabled ?? true,
      rules: mergedRules,
      updatedAt: extra.updatedAt,
    };
  } catch {
    return { ...DEFAULT_WA_AUTOMATION_CONFIG, rules: { ...DEFAULT_WA_AUTOMATION_CONFIG.rules } };
  }
}

export async function saveWaAutomationConfig(
  config: WaAutomationConfig,
): Promise<{ ok: boolean; error?: string }> {
  const cleanRules = {} as Record<WaAutomationEventKey, WaAutomationRule>;
  for (const ev of WA_AUTOMATION_EVENTS) {
    const r = config.rules[ev.key] ?? DEFAULT_WA_AUTOMATION_CONFIG.rules[ev.key];
    cleanRules[ev.key] = {
      enabled: Boolean(r.enabled),
      templateName: String(r.templateName ?? '').trim().slice(0, 128),
      templateLanguage: String(r.templateLanguage ?? 'id').trim().slice(0, 16) || 'id',
    };
  }

  const saved = await upsertWebsiteSection({
    section_key: WA_AUTOMATION_SECTION_KEY,
    headline: 'WA CRM Automation Rules',
    subtitle: config.globalEnabled ? 'ENABLED' : 'PAUSED',
    is_visible: false,
    extra_json: {
      globalEnabled: Boolean(config.globalEnabled),
      rules: cleanRules,
      updatedAt: new Date().toISOString(),
    },
  });

  if (!saved) {
    return { ok: false, error: 'Gagal menyimpan konfigurasi otomasi WA.' };
  }
  return { ok: true };
}

export async function listAdminWaLogs(limit = 50): Promise<SpWaLogRow[]> {
  const { data, error } = await callGateway('admin_list_wa_logs', { limit });
  if (error || !Array.isArray(data)) return [];
  return data as SpWaLogRow[];
}

export async function sendAdminDirectWhatsApp(params: {
  phone: string;
  message: string;
  event_type?: string;
  contact_name?: string;
  template_name?: string;
  template_language?: string;
  template_params?: string[];
}): Promise<{ ok: boolean; provider?: string; error?: string }> {
  if (!SUPABASE_URL) {
    return { ok: false, error: 'SUPABASE_URL belum dikonfigurasi.' };
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token ?? '';
  if (!token) {
    return { ok: false, error: 'Sesi admin tidak aktif.' };
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-whatsapp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      phone: normalizeE164Phone(params.phone),
      message: params.message,
      event_type: params.event_type ?? 'ADMIN_DIRECT',
      contact_name: params.contact_name,
      template_name: params.template_name,
      template_language: params.template_language,
      template_params: params.template_params,
      skip_rule_check: true,
    }),
  });
  const json = await res.json().catch(() => ({})) as { success?: boolean; provider?: string; error?: string };
  if (!res.ok || !json.success) {
    return { ok: false, provider: json.provider, error: json.error || `HTTP ${res.status}` };
  }
  return { ok: true, provider: json.provider };
}
