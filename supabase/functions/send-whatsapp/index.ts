import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';

// ─── Send WhatsApp (Dual-Transport: wacrm Primary + Fonnte Fallback) ─────────
//
// Auth:
//   (a) Supabase service_role key in Authorization header (server-to-server
//       calls from doku-webhook, data-gateway, crons) verified in constant time.
//   (b) Valid Supabase JWT + Admin role (Admin CMS WA CRM & Automation panel).
//
// Transport priority:
//   1. ArnasDon/wacrm (`WACRM_BASE_URL` + `WACRM_API_KEY` in Supabase Secrets):
//      Supports Meta-approved templates AND freeform text; every notification
//      automatically appears in the wacrm Shared Inbox for two-way follow-up.
//   2. Fonnte (`FONNTE_TOKEN` in Secrets/Vault): automatic legacy fallback when
//      wacrm is not yet configured.
//
// Automation rule gate:
//   Reads optional toggle/template overrides from `sp_website_config`
//   (`section_key = 'wacrm_automation_rules'`). If an admin explicitly disabled
//   an `event_type` (and `skip_rule_check` is not true), the dispatch is logged
//   as `SKIPPED` cleanly without hitting Meta/Fonnte.

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1' ||
      host.startsWith('[')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface AutomationRuleOverride {
  enabled?: boolean;
  templateName?: string;
  templateLanguage?: string;
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ANON_KEY) {
    console.error('send-whatsapp: missing env vars');
    return jsonResponse({ error: 'Server misconfiguration' }, 500);
  }

  // ── Auth check ──────────────────────────────────────────────────────────
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return jsonResponse({ error: 'Unauthorized: missing bearer token' }, 401);
  }

  const isServiceCall = await timingSafeEqualStr(token, SUPABASE_SERVICE_KEY);
  if (!isServiceCall) {
    try {
      const authClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: userData, error: userErr } = await authClient.auth.getUser();
      if (userErr || !userData?.user) {
        return jsonResponse({ error: 'Unauthorized: invalid token' }, 401);
      }
      const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
      const { data: spUser } = await db
        .from('sp_users')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();
      // v2.41.0 — hanya staf yang mengelola pesan nasabah. Staf keuangan dan
      // admin asuransi tidak punya alasan mengirim WA bebas ke nomor apa pun.
      const WA_SENDER_ROLES = ['MASTER_ADMIN', 'ADMIN', 'OPERATOR'];
      if (!spUser?.role || !WA_SENDER_ROLES.includes(spUser.role)) {
        return jsonResponse({ error: 'Forbidden: admin only' }, 403);
      }
      // Batas kirim per staf: 60 pesan per jam.
      const allowed = await checkRateLimit(db, `wa:${userData.user.id}`, 'send_whatsapp', 60);
      if (!allowed) {
        return jsonResponse({ error: 'Terlalu banyak pesan WhatsApp dalam satu jam. Coba lagi nanti.' }, 429);
      }
    } catch (e) {
      console.warn('send-whatsapp auth check failed:', e);
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  try {
    const body = await req.json();
    const {
      phone,
      message,
      event_type = 'GENERAL',
      contact_name,
      template_name,
      template_language,
      template_params,
      skip_rule_check = false,
    } = body as {
      phone?: string;
      message?: string;
      event_type?: string;
      contact_name?: string;
      template_name?: string;
      template_language?: string;
      template_params?: string[];
      skip_rule_check?: boolean;
    };

    if (!phone || (!message && !template_name)) {
      return jsonResponse({ error: 'phone and message (or template_name) are required' }, 400);
    }

    const safeMessage = typeof message === 'string' ? message.trim() : '';
    if (safeMessage.length > 2000) {
      return jsonResponse({ error: 'Message too long (max 2000 chars)' }, 400);
    }

    const targetDigits = normalizePhoneDigits(phone);
    if (targetDigits.length < 9) {
      return jsonResponse({ error: 'Invalid phone number' }, 400);
    }
    const targetE164 = `+${targetDigits}`;

    // ── Optional Admin Automation Rule Check ──────────────────────────────
    let effectiveTemplateName = typeof template_name === 'string' ? template_name.trim() : '';
    let effectiveTemplateLang = typeof template_language === 'string' && template_language.trim()
      ? template_language.trim()
      : 'id';

    if (!skip_rule_check && event_type && event_type !== 'GENERAL' && event_type !== 'ADMIN_DIRECT') {
      try {
        const { data: cfgRow } = await supabase
          .from('sp_website_config')
          .select('extra_json')
          .eq('section_key', 'wacrm_automation_rules')
          .maybeSingle();
        const extra = (cfgRow?.extra_json ?? {}) as {
          globalEnabled?: boolean;
          rules?: Record<string, AutomationRuleOverride>;
        };
        if (extra.globalEnabled === false || extra.rules?.[event_type]?.enabled === false) {
          await supabase.from('sp_wa_logs').insert({
            phone: targetDigits,
            message: safeMessage || `[template:${effectiveTemplateName}]`,
            event_type,
            status: 'SKIPPED',
            response: 'Disabled by admin WA automation rule',
            sent_at: new Date().toISOString(),
          }).then(() => {}, () => {});
          return jsonResponse({ success: true, skipped: true, reason: 'disabled_by_rule' }, 200);
        }
        const ruleCfg = extra.rules?.[event_type];
        if (!effectiveTemplateName && ruleCfg?.templateName && Array.isArray(template_params) && template_params.length > 0) {
          effectiveTemplateName = ruleCfg.templateName.trim();
          if (ruleCfg.templateLanguage) effectiveTemplateLang = ruleCfg.templateLanguage.trim();
        }
      } catch {
        // Non-blocking: proceed with default enabled behavior if config lookup fails
      }
    }

    let status: 'SENT' | 'FAILED' = 'FAILED';
    let provider: 'wacrm' | 'fonnte' | 'none' = 'none';
    let responseText = '';

    // ── Transport 1 (Primary): Self-Hosted ArnasDon/wacrm ─────────────────
    const rawWacrmBase = (Deno.env.get('WACRM_BASE_URL') ?? '').trim().replace(/\/+$/, '');
    const wacrmApiKey = (Deno.env.get('WACRM_API_KEY') ?? '').trim();

    if (rawWacrmBase && wacrmApiKey && isSafeHttpsUrl(rawWacrmBase)) {
      provider = 'wacrm';
      const wacrmBody = effectiveTemplateName
        ? {
            to: targetE164,
            type: 'template',
            template: {
              name: effectiveTemplateName,
              language: effectiveTemplateLang,
              ...(Array.isArray(template_params) && template_params.length > 0 ? { params: template_params } : {}),
            },
          }
        : {
            to: targetE164,
            type: 'text',
            text: safeMessage,
            ...(typeof contact_name === 'string' && contact_name.trim() ? { name: contact_name.trim().slice(0, 120) } : {}),
          };

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12_000);
        const wRes = await fetch(`${rawWacrmBase}/api/v1/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${wacrmApiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(wacrmBody),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const wText = await wRes.text();
        responseText = `[wacrm] ${wText}`;
        if (wRes.ok) {
          status = 'SENT';
        } else {
          console.error('send-whatsapp wacrm error:', wRes.status, wText.slice(0, 300));
        }
      } catch (wErr) {
        console.error('send-whatsapp wacrm network error:', wErr);
        responseText = `[wacrm] network error`;
      }
    }

    // ── Transport 2 (Fallback): Fonnte ────────────────────────────────────
    if (status !== 'SENT' && safeMessage) {
      let FONNTE_TOKEN = Deno.env.get('FONNTE_TOKEN') ?? '';
      if (!FONNTE_TOKEN) {
        try {
          const { data } = await supabase.rpc('get_app_secret', { secret_name: 'FONNTE_TOKEN' });
          FONNTE_TOKEN = data ?? '';
        } catch {
          FONNTE_TOKEN = '';
        }
      }

      if (FONNTE_TOKEN) {
        provider = 'fonnte';
        const fRes = await fetchWithTimeout('https://api.fonnte.com/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: FONNTE_TOKEN,
          },
          body: JSON.stringify({
            target: targetDigits,
            message: safeMessage,
            countryCode: '62',
          }),
        }, 10_000);
        const fData = await fRes.json().catch(() => ({}));
        responseText = `[fonnte] ${JSON.stringify(fData)}`;
        if (fData.status === true || fData.status === 'true') {
          status = 'SENT';
        } else {
          console.error('Fonnte error:', responseText.slice(0, 300));
        }
      } else if (!responseText) {
        console.warn('Neither WACRM nor FONNTE_TOKEN is configured — WhatsApp message not sent');
        responseText = 'WACRM_BASE_URL/WACRM_API_KEY and FONNTE_TOKEN not configured';
      }
    }

    // Log to sp_wa_logs (truncate response to 500 chars to avoid bloat)
    await supabase.from('sp_wa_logs').insert({
      phone: targetDigits,
      message: safeMessage || `[template:${effectiveTemplateName}]`,
      event_type,
      status,
      response: responseText.slice(0, 500),
      sent_at: new Date().toISOString(),
    }).then(({ error: logErr }) => {
      if (logErr) console.warn('sp_wa_logs insert failed:', logErr.message);
    });

    if (status === 'SENT') {
      return jsonResponse({ success: true, provider }, 200);
    }

    return jsonResponse({ error: 'WhatsApp delivery failed', provider }, 502);
  } catch (err) {
    console.error('send-whatsapp error:', err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});
