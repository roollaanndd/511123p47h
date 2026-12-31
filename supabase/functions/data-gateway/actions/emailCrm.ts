// emailCrm.ts — Email CRM untuk admin (v2.11.0): katalog template, pratinjau,
// email uji, riwayat kirim, dan kampanye ke segmen pengguna lewat Resend.
//
// Akses: hanya admin inti (MASTER_ADMIN/ADMIN). Operator tidak: kampanye
// menjangkau seluruh pengguna dan riwayat memuat alamat email penerima.
//
// Pengaturan tersimpan di `sp_website_config['email_crm_config']`; riwayat di
// `sp_email_log` (migrasi 20261211_email_crm.sql). Seluruh render dan batas
// kuota ada di `_shared/emailCatalog.ts` / `_shared/emailNotify.ts`.
//
// Aturan yang sengaja dikunci di sini:
//   - penerima kampanye dihitung SERVER-SIDE dari segmen, bukan daftar dari klien;
//   - tautan tombol kampanye wajib https dan berada di myinsurepath.com;
//   - kampanye ditolak seluruhnya bila melampaui sisa kuota harian (tidak
//     terkirim sebagian), karena paket gratis Resend hanya 100 email/hari;
//   - kirim ulang dengan nama kampanye + email yang sama tidak menggandakan
//     (Idempotency-Key Resend);
//   - v2.58.0: setiap email kampanye membawa tautan berhenti berlangganan
//     (token HMAC, `_shared/unsubscribe.ts`), dan email yang sudah berhenti
//     (`sp_email_unsubscribes`) tidak dikirimi. Kalau daftar itu tidak bisa
//     dibaca, kampanye ditolak (gagal tertutup).

import type { GatewayContext, ActionResult } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import {
  EMAIL_CATALOG, EMAIL_CATALOG_BY_KEY, mergeText, renderCatalogEmail, sampleVars,
  sanitizeOverride, TEXT_LIMITS,
} from '../../_shared/emailCatalog.ts';
import { DESIGN_BY_TEMPLATE, EMAIL_DESIGN_KEYS, EMAIL_DESIGNS, designArt } from '../../_shared/emailDesigns.ts';
import {
  EMAIL_CONFIG_KEY, loadEmailCrmConfig, sendCatalogEmail, sentToday, firstName,
  DEFAULT_DAILY_CAP, type EmailCrmConfig,
} from '../../_shared/emailNotify.ts';
import { unsubscribeSecret, unsubscribeUrl } from '../../_shared/unsubscribe.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const ok = (data: unknown) => json({ data });

const SEGMENTS = {
  AGENTS_VERIFIED: 'Mitra agen terverifikasi',
  AGENTS_PENDING: 'Mitra agen menunggu verifikasi',
  CUSTOMERS: 'Nasabah',
  INSURERS: 'PIC perusahaan asuransi',
} as const;
type Segment = keyof typeof SEGMENTS;

const ACTIONS = new Set([
  'admin_email_overview', 'admin_email_save_template', 'admin_email_reset_template',
  'admin_email_set_global', 'admin_email_preview', 'admin_email_send_test',
  'admin_email_log', 'admin_email_audiences', 'admin_email_send_campaign',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function saveConfig(db: any, cfg: EmailCrmConfig) {
  const extra_json = { templates: cfg.templates, dailyCap: cfg.dailyCap, paused: cfg.paused, updatedAt: new Date().toISOString() };
  const { data: existing } = await db.from('sp_website_config').select('id').eq('section_key', EMAIL_CONFIG_KEY).maybeSingle();
  if (existing?.id) {
    return db.from('sp_website_config').update({ extra_json }).eq('id', existing.id);
  }
  return db.from('sp_website_config').insert({
    section_key: EMAIL_CONFIG_KEY, headline: 'Email CRM', subtitle: 'Pengaturan email', is_visible: false, extra_json,
  });
}

type Audience = { rows: Array<{ email: string; name: string }>; unsubscribeReady: boolean };

/** Buang email yang sudah berhenti berlangganan. ready=false bila daftar tidak terbaca. */
async function dropUnsubscribed(db: any, rows: Array<{ email: string; name: string }>): Promise<Audience> {
  const blocked = new Set<string>();
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200).map((r) => r.email);
    const { data, error } = await db.from('sp_email_unsubscribes').select('email').in('email', chunk);
    if (error) return { rows, unsubscribeReady: false };
    for (const r of data ?? []) blocked.add(String(r.email ?? '').toLowerCase());
  }
  return { rows: rows.filter((r) => !blocked.has(r.email)), unsubscribeReady: true };
}

async function resolveAudience(db: any, segment: Segment): Promise<Audience> {
  const rows: Array<{ email?: string | null; name?: string | null }> = [];
  if (segment === 'INSURERS') {
    const { data } = await db.from('sp_insurers').select('name, pic_name, pic_email, admin_email, is_active').eq('is_active', true).limit(500);
    for (const r of data ?? []) rows.push({ email: r.pic_email || r.admin_email, name: r.pic_name || r.name });
  } else {
    let q = db.from('sp_users').select('email, name, role, verified').limit(2000);
    q = segment === 'CUSTOMERS' ? q.eq('role', 'CUSTOMER') : q.eq('role', 'AGENT');
    const { data } = await q;
    for (const r of data ?? []) {
      if (segment === 'AGENTS_VERIFIED' && r.verified !== true) continue;
      if (segment === 'AGENTS_PENDING' && r.verified === true) continue;
      rows.push({ email: r.email, name: r.name });
    }
  }
  const seen = new Set<string>();
  const out: Array<{ email: string; name: string }> = [];
  for (const r of rows) {
    const email = String(r.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254 || seen.has(email)) continue;
    seen.add(email);
    out.push({ email, name: String(r.name ?? '') });
  }
  return dropUnsubscribed(db, out);
}

function safeCtaUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return null;
    if (u.hostname !== 'myinsurepath.com' && !u.hostname.endsWith('.myinsurepath.com')) return null;
    return u.toString();
  } catch { return null; }
}

export async function handleEmailCrmAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  if (!ACTIONS.has(action)) return null;
  const { db, params, caller, checkRateLimit, RESEND_KEY } = ctx;
  if (!caller.isCoreAdmin) return json({ error: 'Akses ditolak' }, 403);

  switch (action) {
    case 'admin_email_overview': {
      const crm = await loadEmailCrmConfig(db);
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [today, sent30, failed30] = await Promise.all([
        sentToday(db),
        db.from('sp_email_log').select('id', { count: 'exact', head: true }).eq('status', 'SENT').gte('created_at', since),
        db.from('sp_email_log').select('id', { count: 'exact', head: true }).eq('status', 'FAILED').gte('created_at', since),
      ]);
      const templates = EMAIL_CATALOG.map((def) => {
        const ov = crm.templates[def.key];
        return {
          key: def.key, name: def.name, description: def.description, audience: def.audience,
          category: def.category, trigger: def.trigger, locked: def.locked, submission: Boolean(def.submission),
          vars: def.vars, hasToken: Boolean(def.tokenVar), hasCta: Boolean(def.ctaUrlVar),
          rows: (def.rows ?? []).map((r) => r.label),
          defaults: def.defaults, text: mergeText(def, ov),
          // Desain bawaan ('subjek' = mengikuti isi subjek) dan pilihan Admin ('' = bawaan).
          defaultDesign: DESIGN_BY_TEMPLATE[def.key] ?? 'subjek', design: ov?.design ?? '',
          customized: Boolean(ov && Object.keys(ov).some((k) => k !== 'enabled')),
          enabled: def.locked ? true : ov?.enabled !== false,
        };
      });
      return ok({
        templates,
        designs: EMAIL_DESIGN_KEYS.map((k) => ({
          key: k, name: EMAIL_DESIGNS[k].name, usedFor: EMAIL_DESIGNS[k].usedFor, image: new URL(designArt(k)).pathname,
        })),
        limits: TEXT_LIMITS,
        stats: {
          sentToday: today, dailyCap: crm.dailyCap, paused: crm.paused,
          sent30: Number(sent30?.count ?? 0), failed30: Number(failed30?.count ?? 0),
          logReady: !sent30?.error,
          planDailyLimit: 100, planMonthlyLimit: 3000,
        },
        segments: SEGMENTS,
      });
    }

    case 'admin_email_save_template': {
      const def = EMAIL_CATALOG_BY_KEY[String(params.key ?? '')];
      if (!def) return json({ error: 'Template tidak dikenal' }, 400);
      const crm = await loadEmailCrmConfig(db);
      const incoming = sanitizeOverride(params.override);
      if (def.locked) delete incoming.enabled;
      const next: EmailCrmConfig = { ...crm, templates: { ...crm.templates, [def.key]: { ...(crm.templates[def.key] ?? {}), ...incoming } } };
      const { error } = await saveConfig(db, next);
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      return ok({ saved: true });
    }

    case 'admin_email_reset_template': {
      const def = EMAIL_CATALOG_BY_KEY[String(params.key ?? '')];
      if (!def) return json({ error: 'Template tidak dikenal' }, 400);
      const crm = await loadEmailCrmConfig(db);
      const keepEnabled = crm.templates[def.key]?.enabled;
      const templates = { ...crm.templates };
      if (keepEnabled === undefined) delete templates[def.key];
      else templates[def.key] = { enabled: keepEnabled };
      const { error } = await saveConfig(db, { ...crm, templates });
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      return ok({ reset: true });
    }

    case 'admin_email_set_global': {
      const crm = await loadEmailCrmConfig(db);
      const cap = Number(params.dailyCap);
      const next: EmailCrmConfig = {
        ...crm,
        paused: typeof params.paused === 'boolean' ? params.paused : crm.paused,
        dailyCap: Number.isFinite(cap) && cap >= 1 && cap <= 3000 ? Math.floor(cap) : crm.dailyCap,
      };
      const { error } = await saveConfig(db, next);
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      return ok({ paused: next.paused, dailyCap: next.dailyCap });
    }

    case 'admin_email_preview': {
      const def = EMAIL_CATALOG_BY_KEY[String(params.key ?? '')];
      if (!def) return json({ error: 'Template tidak dikenal' }, 400);
      const crm = await loadEmailCrmConfig(db);
      const draft = params.override ? sanitizeOverride(params.override) : undefined;
      const r = renderCatalogEmail(def, { ...(crm.templates[def.key] ?? {}), ...(draft ?? {}) }, sampleVars(def));
      return ok(r);
    }

    case 'admin_email_send_test': {
      const def = EMAIL_CATALOG_BY_KEY[String(params.key ?? '')];
      if (!def) return json({ error: 'Template tidak dikenal' }, 400);
      const to = String(params.to ?? caller.email ?? '').trim().toLowerCase();
      if (!EMAIL_RE.test(to)) return json({ error: 'Alamat email tidak valid' }, 400);
      if (!(await checkRateLimit(`email_test:${caller.ownerId}`, 10))) return json({ error: 'Terlalu banyak email uji. Coba lagi nanti.' }, 429);
      const draft = params.override ? sanitizeOverride(params.override) : undefined;
      const r = await sendCatalogEmail({
        db, resendKey: RESEND_KEY, key: def.key, to, vars: sampleVars(def),
        force: true, overrideText: draft, subjectPrefix: '[Uji] ', campaign: 'uji', createdBy: caller.authId,
      });
      if (!r.ok) return json({ error: r.skipped === 'no_key' ? 'RESEND_API_KEY belum diset di edge function.' : 'Email uji gagal dikirim. Periksa riwayat kirim.' }, 502);
      return ok({ sent: true, to });
    }

    case 'admin_email_log': {
      const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 100);
      let q = db.from('sp_email_log')
        .select('id, template_key, to_email, subject, status, error, campaign, created_at')
        .order('created_at', { ascending: false }).limit(limit);
      if (['SENT', 'FAILED', 'SKIPPED'].includes(String(params.status))) q = q.eq('status', params.status);
      if (params.template_key && EMAIL_CATALOG_BY_KEY[String(params.template_key)]) q = q.eq('template_key', params.template_key);
      if (params.campaign) q = q.eq('campaign', String(params.campaign).slice(0, 120));
      if (params.before) q = q.lt('created_at', String(params.before));
      const { data, error } = await q;
      if (error) {
        if (/does not exist|relation/i.test(error.message ?? '')) return ok({ rows: [], logReady: false });
        const e = safeError(error); return json(e.body, e.status);
      }
      return ok({ rows: data ?? [], logReady: true });
    }

    case 'admin_email_audiences': {
      const out: Record<string, number> = {};
      let unsubscribeReady = true;
      for (const seg of Object.keys(SEGMENTS) as Segment[]) {
        const aud = await resolveAudience(db, seg);
        out[seg] = aud.rows.length;
        if (!aud.unsubscribeReady) unsubscribeReady = false;
      }
      const crm = await loadEmailCrmConfig(db);
      const today = await sentToday(db);
      return ok({ counts: out, labels: SEGMENTS, remainingToday: Math.max(0, crm.dailyCap - today), dailyCap: crm.dailyCap, unsubscribeReady });
    }

    case 'admin_email_send_campaign': {
      const segment = String(params.segment ?? '') as Segment;
      if (!(segment in SEGMENTS)) return json({ error: 'Segmen tidak dikenal' }, 400);
      const name = String(params.name ?? '').trim().slice(0, 80);
      if (!name) return json({ error: 'Beri nama kampanye' }, 400);
      const cta = safeCtaUrl(params.ctaUrl);
      if (cta === null) return json({ error: 'Tautan tombol harus https dan berada di myinsurepath.com' }, 400);

      const draft = sanitizeOverride({
        subject: params.subject, preheader: params.preheader, eyebrow: params.eyebrow ?? 'Pengumuman',
        heading: params.heading, intro: params.intro, body: params.body,
        ctaLabel: cta ? params.ctaLabel : '', note: params.note, design: params.design ?? '',
      });
      if (!draft.subject || !draft.heading || !draft.intro) return json({ error: 'Subjek, judul, dan pembuka wajib diisi' }, 400);

      const crm = await loadEmailCrmConfig(db);
      if (crm.paused) return json({ error: 'Pengiriman email sedang dijeda. Aktifkan kembali di tab Pengaturan.' }, 409);
      const aud = await resolveAudience(db, segment);
      if (!aud.unsubscribeReady) {
        return json({ error: 'Daftar berhenti berlangganan belum bisa dibaca, jadi kampanye ditahan. Hubungi tim teknis.' }, 409);
      }
      const secret = await unsubscribeSecret((k) => ((globalThis as { Deno?: { env: { get(name: string): string | undefined } } }).Deno?.env.get(k)));
      if (!secret) return json({ error: 'Tautan berhenti berlangganan belum bisa dibuat, jadi kampanye ditahan. Hubungi tim teknis.' }, 409);
      const audience = aud.rows;
      if (audience.length === 0) return json({ error: 'Segmen ini belum punya penerima beralamat email' }, 400);
      const offset = Math.max(0, Math.floor(Number(params.offset) || 0));
      const remaining = Math.max(0, crm.dailyCap - (await sentToday(db)));
      // Pemeriksaan kuota menyeluruh hanya di awal; batch berikutnya dibatasi sisa kuota.
      if (offset === 0 && audience.length > remaining) {
        return json({ error: `Kuota kirim hari ini tersisa ${remaining}, sedangkan penerima ${audience.length}. Pilih segmen lebih kecil atau kirim besok.` }, 409);
      }
      if (params.dryRun === true) return ok({ dryRun: true, recipients: audience.length, remaining });
      if (params.confirm !== true) return json({ error: 'Konfirmasi pengiriman diperlukan' }, 400);
      if (offset === 0 && !(await checkRateLimit(`email_campaign:${caller.ownerId}`, 5))) {
        return json({ error: 'Terlalu banyak kampanye. Coba lagi nanti.' }, 429);
      }

      // Dikirim per batch kecil supaya muat dalam batas waktu permintaan klien;
      // klien memanggil ulang dengan `offset` = nextOffset. Idempotency-Key
      // Resend membuat pengulangan batch yang sama tidak menggandakan email.
      const BATCH = 20;
      const stamp = new Date().toISOString().slice(0, 10);
      const label = `${name} · ${stamp}`;
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${stamp}`;
      const slice = audience.slice(offset, offset + BATCH);
      let sent = 0; let failed = 0;
      for (const r of slice) {
        if (sent + failed >= remaining) break;
        const unsub = await unsubscribeUrl(r.email, secret);
        const res = await sendCatalogEmail({
          db, resendKey: RESEND_KEY, key: 'campaign', to: r.email,
          vars: { nama: firstName(r.name), cta_url: cta || '', unsub_url: unsub },
          overrideText: draft, force: true, campaign: label, createdBy: caller.authId,
          idempotencyKey: `campaign:${slug}:${r.email}`, crmConfig: crm,
          headers: { 'List-Unsubscribe': `<${unsub}>, <mailto:halo@myinsurepath.com?subject=Berhenti%20berlangganan>` },
        });
        if (res.ok) sent++; else failed++;
        await sleep(130);
      }
      const nextOffset = offset + slice.length;
      return ok({
        sent, failed, total: audience.length, campaign: label,
        nextOffset: nextOffset < audience.length && sent + failed >= slice.length ? nextOffset : null,
        done: nextOffset >= audience.length,
      });
    }
  }
  return null;
}
