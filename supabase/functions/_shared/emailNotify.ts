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
  EMAIL_CATALOG_BY_KEY, catalogDesign, renderCatalogEmail, sanitizeOverride,
  type EmailTemplateOverride,
} from './emailCatalog.ts';
import { adminEmails, insurerContact, submissionVars } from './orderParties.ts';
import { lastRevision, maskContacts } from './orderRevision.ts';
import { orderTag, trailHeaders } from './trail.ts';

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
  /** Header tambahan Resend (mis. List-Unsubscribe). */
  headers?: Record<string, string>;
}

export interface CatalogSendResult {
  ok: boolean;
  id?: string;
  skipped?: 'disabled' | 'paused' | 'cap' | 'no_key' | 'no_recipient';
  error?: string;
}

/** Klien server untuk pekerjaan email; jejaknya menyebut fungsi ini. */
const emailDb = (url: string, key: string) => createClient(url, key, { global: { headers: trailHeaders({ source: 'fn:email' }) } });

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
  const ref = {
    order_number: orderTag(o.vars.no_order) || null,
    design: catalogDesign(def, { ...(stored ?? {}), ...(o.overrideText ?? {}) }, o.vars),
  };
  const bypass = o.force === true || def.locked;
  if (!bypass) {
    if (crm.paused) return { ok: false, skipped: 'paused' };
    if (stored?.enabled === false) return { ok: false, skipped: 'disabled' };
    if (!def.flow.startsWith('insurer') && !def.submission && (await sentToday(o.db)) >= crm.dailyCap) {
      // Kode login, email insurer dan kabar pengajuan (ke Admin, mitra, nasabah) tetap lewat; yang ditahan hanya yang bisa menunggu.
      await logRow(o.db, {
        template_key: o.key, flow: def.flow, to_email: to, subject: def.defaults.subject, ...ref,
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
      tags: [
        { name: 'flow', value: def.flow }, { name: 'template', value: def.key }, { name: 'design', value: ref.design },
        ...(ref.order_number ? [{ name: 'order', value: ref.order_number }] : []),
      ],
      headers: o.headers,
    });
    await logRow(o.db, {
      template_key: o.key, flow: def.flow, to_email: to, subject, ...ref, status: 'SENT',
      resend_id: res.id || null, campaign: o.campaign ?? null, created_by: o.createdBy ?? null,
    });
    return { ok: true, id: res.id };
  } catch (err) {
    const e = err as { status?: number; message?: string };
    console.error('[email-crm] gagal', o.key, e?.status ?? 0);
    await logRow(o.db, {
      template_key: o.key, flow: def.flow, to_email: to, subject, ...ref, status: 'FAILED',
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
      const db = emailDb(url, sk);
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
      const db = emailDb(url, sk);
      const { data: o } = p.orderId
        ? await db.from('sp_policy_orders').select('order_number, client_name, vehicle_details').eq('id', p.orderId).maybeSingle()
        : { data: null };
      const ref = submissionVars(o ?? { order_number: p.orderNumber, client_name: p.clientName });
      if (p.clientEmail) {
        await sendCatalogEmail({
          db, key: 'payment-received', to: p.clientEmail,
          vars: {
            ...ref, nama: firstName(p.clientName),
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
              ...ref, nama: firstName(ag.name, 'Mitra'), jumlah, portal_url: 'https://myinsurepath.com/agapps',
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


export const INSURER_PORTAL_URL = 'https://myinsurepath.com/insurerapp';

/**
 * Email otomatis ke PIC penanggung yang dipilih pada order, begitu ada
 * pengajuan yang perlu persetujuan (dipanggil dari webhook pembayaran).
 * Isi memuat tautan review langsung dan tautan
 * masuk ke Portal Insurer. Tidak pernah melempar, tidak menahan webhook.
 * Kunci idempotensi sama dengan pengiriman manual admin, jadi tidak dobel.
 */
export function dispatchInsurerReviewEmail(p: { orderId: string; reviewUrl?: string | null }): void {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const sk = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !sk || !p.orderId || !p.reviewUrl) return;
  const job = (async () => {
    try {
      const db = emailDb(url, sk);
      const { data: order } = await db.from('sp_policy_orders')
        .select('order_number, client_name, product_name, total_premium, insurer_id, vehicle_details')
        .eq('id', p.orderId).maybeSingle();
      if (!order?.insurer_id) return;
      const ins = await insurerContact(db, order.insurer_id);
      for (const to of ins?.emails ?? []) {
        await sendCatalogEmail({
          db, key: 'insurer-review', to,
          vars: {
            ...submissionVars(order),
            nama_pic: ins!.picName,
            produk: String(order.product_name ?? ''),
            premi: rupiah(order.total_premium),
            review_url: String(p.reviewUrl),
            portal_url: INSURER_PORTAL_URL,
          },
          idempotencyKey: `insurer-review:${order.order_number}:${lastRevision(order.vehicle_details)?.no ?? 0}:${to}`,
        });
      }
    } catch (e) {
      console.warn('[insurer-review-email]', e instanceof Error ? e.message : e);
    }
  })();
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } })
    .EdgeRuntime?.waitUntil?.(job);
}

export const ADMIN_PORTAL_URL = 'https://myinsurepath.com/admin';
export const AGENT_PORTAL_URL = 'https://myinsurepath.com/agapps';

/** Jalankan setelah respons dikirim, tanpa pernah melempar ke pemanggil. */
function inBackground(label: string, work: (db: any) => Promise<void>): void {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const sk = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !sk) return;
  const job = (async () => {
    try { await work(emailDb(url, sk)); }
    catch (e) { console.warn(`[${label}]`, e instanceof Error ? e.message : e); }
  })();
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } })
    .EdgeRuntime?.waitUntil?.(job);
}

async function sendToAdmins(db: any, key: string, vars: Record<string, string>, idem: string): Promise<void> {
  for (const to of await adminEmails(db)) {
    await sendCatalogEmail({ db, key, to, vars, idempotencyKey: `${idem}:${to}` });
  }
}

const ORDER_EMAIL_COLUMNS = 'id, order_number, client_name, client_email, client_id, product_name, total_premium, agent_id, insurer_id, insurer_name, insurer_decision_at, reviewed_at, vehicle_details';

/**
 * Pengajuan baru: kabari Admin SurePath dan asuransi yang dipilih, saat order
 * masuk. Email asuransi hanya memuat tautan ke Portal Asuransi (masuk dengan
 * kode email), bukan tautan review bertoken, dan tidak menyebut mitra.
 */
export function dispatchNewOrderEmails(p: { orderId: string }): void {
  if (!p.orderId) return;
  inBackground('new-order-email', async (db) => {
    const { data: o } = await db.from('sp_policy_orders').select(ORDER_EMAIL_COLUMNS).eq('id', p.orderId).maybeSingle();
    if (!o) return;
    const ins = await insurerContact(db, o.insurer_id);
    const vars = {
      ...submissionVars(o),
      produk: String(o.product_name ?? ''), premi: rupiah(o.total_premium),
    };
    const sentToInsurer = (ins?.emails.length ?? 0) > 0;
    await sendToAdmins(db, 'admin-new-order', {
      ...vars,
      asuransi: ins?.name || String(o.insurer_name ?? '') || 'Belum dipilih',
      kabar_asuransi: !ins ? 'Order ini belum punya asuransi. Pilihkan dulu di Admin.'
        : sentToInsurer ? `${ins.name} juga sudah menerima email ini.`
        : `${ins.name} belum punya alamat email di sistem, jadi belum menerima kabar. Isi emailnya di menu Asuransi.`,
      admin_url: ADMIN_PORTAL_URL,
    }, `admin-new-order:${o.id}`);
    for (const to of ins?.emails ?? []) {
      await sendCatalogEmail({
        db, key: 'insurer-new-order', to,
        vars: { ...vars, nama_pic: ins!.picName, portal_url: INSURER_PORTAL_URL },
        idempotencyKey: `insurer-new-order:${o.id}:${to}`,
      });
    }
  });
}

/** Mitra mengirim ulang order: kabari asuransi (bila gilirannya) dan Admin SurePath. */
export function dispatchOrderResubmittedEmails(p: { orderId: string; toInsurer: boolean }): void {
  if (!p.orderId) return;
  inBackground('order-resubmitted-email', async (db) => {
    const { data: o } = await db.from('sp_policy_orders').select(ORDER_EMAIL_COLUMNS).eq('id', p.orderId).maybeSingle();
    const rev = o ? lastRevision(o.vehicle_details) : null;
    if (!o || !rev) return;
    const isi = [
      rev.changed.length ? `Diperbaiki: ${rev.changed.join(', ')}.` : '',
      rev.documents ? `${rev.documents} foto atau dokumen baru.` : '',
      rev.note ? `Catatan: ${maskContacts(rev.note)}` : '',
    ].filter(Boolean).join(' ').slice(0, 600);
    const vars = {
      ...submissionVars(o),
      produk: String(o.product_name ?? ''), perbaikan: isi, alasan: maskContacts(rev.reason).slice(0, 300),
    };
    await sendToAdmins(db, 'admin-order-update', {
      ...submissionVars(o), status: 'Pending, dikirim ulang mitra', catatan: isi || '-', admin_url: ADMIN_PORTAL_URL,
    }, `admin-order-resubmitted:${o.id}:${rev.no}`);
    if (!p.toInsurer) return;
    const ins = await insurerContact(db, o.insurer_id);
    for (const to of ins?.emails ?? []) {
      await sendCatalogEmail({
        db, key: 'insurer-order-resubmitted', to,
        vars: { ...vars, nama_pic: ins!.picName, portal_url: INSURER_PORTAL_URL },
        idempotencyKey: `insurer-order-resubmitted:${o.id}:${rev.no}:${to}`,
      });
    }
  });
}

export type InsurerOutcome = 'APPROVED' | 'ISSUED' | 'REJECTED' | 'REQUEST_INFO';

const OUTCOME_LABEL: Record<InsurerOutcome, string> = {
  ISSUED: 'Polis terbit', APPROVED: 'Disetujui', REJECTED: 'Ditolak', REQUEST_INFO: 'Perlu dilengkapi',
};

/**
 * Kabar email setelah order diputuskan atau e-polis terbit.
 *
 * Penerima (keputusan pemilik 30 Des 2026): hanya Admin SurePath dan akun yang
 * mengajukan. Untuk order mitra, penolakan dan permintaan tambahan TIDAK
 * dikirim ke nasabah, karena mitra masih bisa memperbaikinya; nasabah menerima
 * kabar saat disetujui dan saat polis terbit. Nasabah yang membeli sendiri
 * adalah pengajunya, jadi ia menerima semuanya. Asuransi tidak pernah menerima
 * data mitra. Tidak melempar, tidak menahan respons.
 *
 * Kunci idempotensi memuat waktu keputusan, supaya keputusan kedua setelah
 * perbaikan tetap terkirim.
 */
export function dispatchOrderOutcomeEmails(p: {
  orderId: string; outcome: InsurerOutcome; notes?: string | null; policyNumber?: string | null;
  /** Siapa yang memutuskan; bawaan: asuransi. */
  by?: 'INSURER' | 'SUREPATH';
}): void {
  if (!p.orderId) return;
  inBackground('order-outcome-email', async (db) => {
    const { data: o } = await db.from('sp_policy_orders').select(ORDER_EMAIL_COLUMNS).eq('id', p.orderId).maybeSingle();
    if (!o) return;
    const notes = String(p.notes ?? '').trim().slice(0, 600);
    const who = p.by === 'SUREPATH' ? 'SurePath' : 'Asuransi';
    const label = OUTCOME_LABEL[p.outcome];
    const stamp = p.outcome === 'ISSUED' ? String(p.policyNumber ?? '')
      : String(Date.parse(String((p.by === 'SUREPATH' ? o.reviewed_at : o.insurer_decision_at) ?? '')) || 0);
    const idem = `${p.outcome.toLowerCase()}:${o.id}:${stamp}`;

    const { data: ag } = o.agent_id
      ? await db.from('sp_users').select('name, email, role').eq('id', String(o.agent_id)).maybeSingle()
      : { data: null };
    const byAgent = ag?.role === 'AGENT';

    const custKey = p.outcome === 'ISSUED' ? 'policy-issued'
      : p.outcome === 'APPROVED' ? 'policy-approved'
      : p.outcome === 'REJECTED' && !byAgent ? 'order-rejected' : '';
    if (custKey && o.client_email) {
      await sendCatalogEmail({
        db, key: custKey, to: String(o.client_email),
        vars: {
          ...submissionVars(o), nama: firstName(o.client_name),
          no_polis: String(p.policyNumber ?? ''), produk: String(o.product_name ?? ''),
          catatan: notes, app_url: 'https://myinsurepath.com',
        },
        idempotencyKey: `order-${idem}`,
      });
    }

    if (byAgent && ag?.email) {
      const common = {
        ...submissionVars(o), nama: firstName(ag.name, 'Mitra'), portal_url: AGENT_PORTAL_URL,
      };
      if (p.outcome === 'REJECTED' || p.outcome === 'REQUEST_INFO') {
        await sendCatalogEmail({
          db, key: 'agent-order-fix', to: String(ag.email),
          vars: {
            ...common, status: p.outcome === 'REJECTED' ? 'Ditolak, perlu diperbaiki' : label,
            pemutus: who,
            alasan: notes || 'Buka order untuk melihat catatannya.',
          },
          idempotencyKey: `agent-order-fix:${idem}`,
        });
      } else {
        await sendCatalogEmail({
          db, key: 'agent-order-update', to: String(ag.email),
          vars: {
            ...common, status: label,
            catatan: p.outcome === 'ISSUED'
              ? `${p.policyNumber ? `Polis terbit dengan nomor ${p.policyNumber}.` : 'Polis sudah terbit.'} E-polis sudah bisa diunduh dari aplikasi.`
              : `${who} menyetujui order ini. Polisnya sedang disiapkan.${notes ? ` Catatan: ${notes}` : ''}`,
          },
          idempotencyKey: `agent-order-${idem}`,
        });
      }
    }

    if (p.by !== 'SUREPATH') {
      await sendToAdmins(db, 'admin-order-update', {
        ...submissionVars(o), status: `${label} oleh asuransi`,
        catatan: p.outcome === 'ISSUED' ? `Nomor polis ${p.policyNumber || '-'}.` : notes || 'Tanpa catatan.',
        admin_url: ADMIN_PORTAL_URL,
      }, `admin-order-${idem}`);
    }
  });
}
