// emailNotify.ts — kirim email dari katalog template, hormati pengaturan admin,
// catat riwayat. Dipakai gateway, webhook, dan cron (v2.11.0, Email CRM).
//
// Pengaturan admin disimpan di `sp_website_config` (`section_key =
// 'email_crm_config'`, kolom `extra_json`): override teks per template, status
// aktif/nonaktif, dan batas kirim harian. Tanpa migrasi, mengikuti pola
// `wacrm_automation_rules`.
//
// Kontrak:
//   - TIDAK PERNAH melempar ke pemanggil: kegagalan email tidak boleh
//     menggagalkan pembayaran, order, atau login;
//   - template `locked` (kode OTP) selalu terkirim, apa pun pengaturannya;
//   - riwayat ke `sp_email_log` best-effort: bila tabel belum ada (migrasi
//     belum diterapkan) email tetap terkirim;
//   - isi email dan isi `to` tidak pernah masuk console.

import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  sendEmail, emailConfigFromEnv, emailConfigFor, type EmailConfig,
} from './email.ts';
import {
  EMAIL_CATALOG_BY_KEY, renderCatalogEmail, sanitizeOverride,
  type EmailTemplateOverride,
} from './emailCatalog.ts';

export const EMAIL_CONFIG_KEY = 'email_crm_config';
/** Batas aman paket gratis Resend (100/hari). Dapat diubah admin. */
export const DEFAULT_DAILY_CAP = 90;

export interface EmailCrmConfig {
  templates: Record<string, EmailTemplateOverride>;
  dailyCap: number;
  paused: boolean;
}

export async function loadEmailCrmConfig(db: any): Promise<EmailCrmConfig> {
  const base: EmailCrmConfig = { templates: {}, dailyCap: DEFAULT_DAILY_CAP, paused: false };
  try {
    const { data } = await db.from('sp_website_config').select('extra_json')
      .eq('section_key', EMAIL_CONFIG_KEY).maybeSingle();
    const extra = (data?.extra_json ?? {}) as Partial<EmailCrmConfig>;
    const cap = Number(extra.dailyCap);
    return {
      templates: Object.fromEntries(
        Object.entries(extra.templates ?? {})
          .filter(([k]) => EMAIL_CATALOG_BY_KEY[k])
          .map(([k, val]) => [k, sanitizeOverride(val)]),
      ),
      dailyCap: Number.isFinite(cap) && cap >= 1 && cap <= 3000 ? Math.floor(cap) : DEFAULT_DAILY_CAP,
      paused: extra.paused === true,
    };
  } catch {
    return base;
  }
}

/** Jumlah email terkirim hari ini (UTC), untuk menjaga kuota Resend. */
export async function sentToday(db: any): Promise<number> {
  try {
    const start = new Date(); start.setUTCHours(0, 0, 0, 0);
    const { count } = await db.from('sp_email_log')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'SENT').gte('created_at', start.toISOString());
    return Number(count ?? 0);
  } catch {
    return 0;
  }
}

export interface CatalogSendOptions {
  db: any;
  /** Kunci API; bila kosong dibaca dari env. */
  resendKey?: string;
  key: string;
  to: string;
  vars: Record<string, string>;
  idempotencyKey?: string;
  campaign?: string;
  createdBy?: string | null;
  /** Lewati status aktif/jeda dan batas harian (email uji dari admin). */
  force?: boolean;
  /** Override sementara (kampanye): menggantikan pengaturan tersimpan. */
  overrideText?: EmailTemplateOverride;
  subjectPrefix?: string;
  /** Konfigurasi yang sudah dimuat pemanggil (hindari baca ulang di loop). */
  crmConfig?: EmailCrmConfig;
}

export interface CatalogSendResult {
  ok: boolean;
  id?: string;
  skipped?: 'disabled' | 'paused' | 'cap' | 'no_key' | 'no_recipient';
  error?: string;
}

async function logRow(db: any, row: Record<string, unknown>) {
  try {
    await db.from('sp_email_log').insert(row);
  } catch { /* tabel belum ada atau gagal: jangan ganggu pengiriman */ }
}

export async function sendCatalogEmail(o: CatalogSendOptions): Promise<CatalogSendResult> {
  const def = EMAIL_CATALOG_BY_KEY[o.key];
  if (!def) return { ok: false, error: 'template_unknown' };
  const to = String(o.to ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 254) return { ok: false, skipped: 'no_recipient' };

  const cfg: EmailConfig | null = o.resendKey ? emailConfigFor(o.resendKey) : emailConfigFromEnv();
  if (!cfg) return { ok: false, skipped: 'no_key', error: 'RESEND_API_KEY belum diset' };

  const crm = o.crmConfig ?? await loadEmailCrmConfig(o.db);
  const stored = crm.templates[o.key];
  const bypass = o.force === true || def.locked;
  if (!bypass) {
    if (crm.paused) return { ok: false, skipped: 'paused' };
    if (stored?.enabled === false) return { ok: false, skipped: 'disabled' };
    if (!def.flow.startsWith('insurer') && (await sentToday(o.db)) >= crm.dailyCap) {
      // Kode login & email insurer tetap lewat; yang ditahan hanya yang bisa menunggu.
      await logRow(o.db, {
        template_key: o.key, flow: def.flow, to_email: to, subject: def.defaults.subject,
        status: 'SKIPPED', error: 'Batas kirim harian tercapai', campaign: o.campaign ?? null,
        created_by: o.createdBy ?? null,
      });
      return { ok: false, skipped: 'cap' };
    }
  }

  const override = { ...(stored ?? {}), ...(o.overrideText ?? {}) };
  const rendered = renderCatalogEmail(def, override, o.vars);
  const subject = `${o.subjectPrefix ?? ''}${rendered.subject}`;

  try {
    const res = await sendEmail(cfg, {
      to, subject, html: rendered.html, text: rendered.text,
      flow: def.flow,
      idempotencyKey: o.idempotencyKey,
      tags: [{ name: 'flow', value: def.flow }, { name: 'template', value: def.key }],
    });
    await logRow(o.db, {
      template_key: o.key, flow: def.flow, to_email: to, subject, status: 'SENT',
      resend_id: res.id || null, campaign: o.campaign ?? null, created_by: o.createdBy ?? null,
    });
    return { ok: true, id: res.id };
  } catch (err) {
    const e = err as { status?: number; message?: string };
    console.error('[email-crm] gagal', o.key, e?.status ?? 0);
    await logRow(o.db, {
      template_key: o.key, flow: def.flow, to_email: to, subject, status: 'FAILED',
      error: String(e?.message ?? 'unknown').slice(0, 200), campaign: o.campaign ?? null,
      created_by: o.createdBy ?? null,
    });
    return { ok: false, error: e?.message ?? 'unknown' };
  }
}

export interface AutoEmail {
  key: string;
  to: string | null | undefined;
  vars: Record<string, string | number | null | undefined>;
  idempotencyKey?: string;
}

/**
 * Kirim email otomatis tanpa menunggu (fire-and-forget), seperti
 * `dispatchAutomatedWhatsApp`. Membuat klien service-role sendiri supaya
 * dapat dipanggil dari webhook dan cron yang tidak membawa konteks gateway.
 */
export function dispatchAutomatedEmail(a: AutoEmail): void {
  const to = String(a.to ?? '').trim();
  if (!to) return;
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const sk = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !sk) return;
  const vars = Object.fromEntries(
    Object.entries(a.vars).map(([k, v]) => [k, v == null ? '' : String(v)]),
  );
  const job = (async () => {
    try {
      const db = createClient(url, sk);
      await sendCatalogEmail({ db, key: a.key, to, vars, idempotencyKey: a.idempotencyKey });
    } catch (err) {
      console.error('[email-crm] dispatch gagal', a.key, (err as { name?: string })?.name ?? '');
    }
  })();
  // Edge runtime menghentikan promise yang menggantung setelah respons dikirim.
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } })
    .EdgeRuntime?.waitUntil?.(job);
}

/** Awalan nama depan yang rapi untuk salam; "Kak" bila kosong. */
export function firstName(full: unknown, fallback = 'Kak'): string {
  const n = String(full ?? '').trim().split(/\s+/)[0] ?? '';
  return n.slice(0, 40) || fallback;
}

export const rupiah = (n: unknown): string =>
  `Rp ${Math.round(Number(n ?? 0)).toLocaleString('id-ID')}`;

export interface PaymentEmailInput {
  orderId?: string;
  orderNumber?: string | null;
  clientName?: string | null;
  clientEmail?: string | null;
  productName?: string | null;
  agentId?: string | null;
  amount: number;
}

/**
 * Pembayaran premi lunas: kabari nasabah (tanda terima) dan agen. Dipanggil dari
 * webhook Xendit/DOKU. Fire-and-forget; idempotensi per order + penerima.
 */
export function dispatchPaymentEmails(p: PaymentEmailInput): void {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const sk = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !sk) return;
  const jumlah = rupiah(p.amount);
  const idKey = p.orderNumber || p.orderId || '';
  const job = (async () => {
    try {
      const db = createClient(url, sk);
      if (p.clientEmail) {
        await sendCatalogEmail({
          db, key: 'payment-received', to: p.clientEmail,
          vars: {
            nama: firstName(p.clientName), no_order: String(p.orderNumber ?? ''),
            produk: String(p.productName ?? ''), jumlah, app_url: 'https://myinsurepath.com',
          },
          idempotencyKey: `payment-received:${idKey}`,
        });
      }
      if (p.agentId) {
        const { data: ag } = await db.from('sp_users').select('name, email').eq('id', p.agentId).maybeSingle();
        if (ag?.email) {
          await sendCatalogEmail({
            db, key: 'agent-payment-received', to: String(ag.email),
            vars: {
              nama: firstName(ag.name, 'Mitra'), nasabah: String(p.clientName ?? ''),
              no_order: String(p.orderNumber ?? ''), jumlah, portal_url: 'https://myinsurepath.com/agapps',
            },
            idempotencyKey: `agent-payment-received:${idKey}`,
          });
        }
      }
    } catch (err) {
      console.error('[email-crm] payment dispatch gagal', (err as { name?: string })?.name ?? '');
    }
  })();
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } })
    .EdgeRuntime?.waitUntil?.(job);
}
