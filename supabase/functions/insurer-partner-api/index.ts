// supabase/functions/insurer-partner-api/index.ts
//
// Dedicated SurePath Insurer Partner API (inbound REST API for insurance partners).
// Allows Zurich, Tugu, Sompo, Astra, Sinarmas, Intra Asia, etc. to connect directly
// to SurePath with an isolated per-insurer API key (`sp_ins_live_...`).
//
// Security invariants:
//   1. Authenticates `Authorization: Bearer sp_ins_live_...` via SHA-256 hash lookup
//      against `sp_insurer_api_configs.partner_key_hash` (`is_active = true`).
//   2. Strictly scopes EVERY read and write to `config.insurer_id` — cross-insurer
//      order access returns 404 (prevents IDOR & tenant data leaks).
//   3. Enforces DB-backed rate limit (240 req/hr per insurer).
//   4. Validates all inputs, blocks non-HTTPS/private policy document URLs (anti-SSRF),
//      logs audit entries to `sp_insurer_activity_log`, and dispatches automated WA
//      notifications to Agent & Customer via `dispatchAutomatedWhatsApp`.
//
// Endpoints:
//   GET  /insurer-partner-api/openapi.json           — Public OpenAPI 3.1 spec
//   GET  /insurer-partner-api/orders?status=&limit=  — List orders for this insurer
//   POST /insurer-partner-api/orders/:id/decision    — Approve / Request Info / Reject
//   POST /insurer-partner-api/orders/:id/policy      — Issue policy_number + PDF URL

import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { trailFetch, type TrailWho } from '../_shared/trail.ts';
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';
import { toInsurerOrders } from '../_shared/insurerView.ts';
import { dispatchOrderOutcomeEmails } from '../_shared/emailNotify.ts';
import { cleanReason, reasonOk, REASON_REQUIRED, sanitizeInsurerRequest } from '../_shared/orderRevision.ts';
import { reconsentMissing, RECONSENT_ERROR } from '../_shared/sppaConsent.ts';

const HOURLY_LIMIT = 240;

const HEADERS = {
  'Content-Type': 'application/json',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isSafeHttpsDocUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^127\.|^10\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      h === '::1' ||
      h.startsWith('[')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'SurePath Insurer Partner API',
      version: '1.0.0',
      description:
        'Dedicated partner API for licensed Indonesian insurers to retrieve policy submissions, post underwriting decisions, and upload issued e-Policies to SurePath (PT Ruang Proteksi Indonesia).',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        PartnerApiKey: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'sp_ins_live_<hex>',
          description: 'Per-insurer API key generated in SurePath Admin CMS → Insurers → API Config.',
        },
      },
    },
    security: [{ PartnerApiKey: [] }],
    paths: {
      '/orders': {
        get: {
          summary: 'List policy orders assigned to your insurer',
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED', 'REJECTED'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
          ],
          responses: { '200': { description: 'Array of tenant-scoped policy orders' } },
        },
      },
      '/orders/{orderId}/decision': {
        post: {
          summary: 'Submit underwriting decision (APPROVED, REQUEST_INFO, or REJECTED)',
          parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['decision'],
                  properties: {
                    decision: { type: 'string', enum: ['APPROVED', 'REQUEST_INFO', 'REJECTED'] },
                    notes: { type: 'string', maxLength: 1000, description: 'Required (min 5 characters) for REQUEST_INFO and REJECTED.' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Decision recorded' } },
        },
      },
      '/orders/{orderId}/policy': {
        post: {
          summary: 'Issue policy number & optional HTTPS e-Policy PDF URL',
          parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['policy_number'],
                  properties: {
                    policy_number: { type: 'string', minLength: 3, maxLength: 120 },
                    policy_document_url: { type: 'string', format: 'uri' },
                    notes: { type: 'string', maxLength: 500 },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Policy marked ISSUED and notifications dispatched' } },
        },
      },
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: HEADERS });
  }

  const url = new URL(req.url);
  // Strip Supabase function prefix (`/functions/v1/insurer-partner-api` or `/insurer-partner-api`)
  const subPath = url.pathname
    .replace(/^\/functions\/v1\/insurer-partner-api/, '')
    .replace(/^\/insurer-partner-api/, '')
    .replace(/\/+$/, '') || '/';

  // ── Public OpenAPI 3.1 Specification ──────────────────────────────────────
  if (req.method === 'GET' && (subPath === '/openapi.json' || subPath === '/')) {
    const baseUrl = `${url.origin}${url.pathname.replace(/\/openapi\.json$/, '')}`;
    return json(buildOpenApiSpec(baseUrl), 200);
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return json({ error: 'Server misconfiguration' }, 500);
  }

  // ── 1. Authenticate per-insurer API Key (`sp_ins_live_...`) ───────────────
  const authHeader = req.headers.get('authorization') ?? '';
  const rawKey = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!rawKey || !rawKey.startsWith('sp_ins_live_') || rawKey.length < 32 || rawKey.length > 128) {
    return json({ error: 'Unauthorized: valid Partner API key (sp_ins_live_...) required' }, 401);
  }

  // Pelaku di jejak: perusahaan asuransi pemilik kunci, dikenal setelah diperiksa.
  const who: TrailWho = { source: 'api:insurer' };
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { global: { fetch: trailFetch(() => who) } });
  const keyHash = await sha256Hex(rawKey);

  const { data: cfg, error: cfgErr } = await db
    .from('sp_insurer_api_configs')
    .select('id, insurer_id, is_active, partner_key_prefix')
    .eq('partner_key_hash', keyHash)
    .maybeSingle();

  if (cfgErr || !cfg || cfg.is_active === false || !cfg.insurer_id) {
    return json({ error: 'Unauthorized: invalid or inactive Partner API key' }, 401);
  }

  const insurerId = String(cfg.insurer_id);
  Object.assign(who, { insurer: insurerId, role: 'INSURANCE_ADMIN', label: `kunci ${cfg.partner_key_prefix ?? 'API'}` });

  // ── 2. Rate Limit per insurer ─────────────────────────────────────────────
  const allowed = await checkRateLimit(db, `insurer:${insurerId}`, 'insurer_partner_api', HOURLY_LIMIT);
  if (!allowed) {
    return json({ error: 'Rate limit exceeded (240 requests/hour)' }, 429);
  }

  // ── 3. Route: GET /orders ─────────────────────────────────────────────────
  if (req.method === 'GET' && subPath === '/orders') {
    const statusParam = (url.searchParams.get('status') ?? '').trim().toUpperCase();
    const ALLOWED_STATUS = new Set(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED', 'REJECTED']);
    const rawLimit = Number(url.searchParams.get('limit') ?? 50);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(Math.trunc(rawLimit), 100)) : 50;

    let q = db
      .from('sp_policy_orders')
      .select('id, order_number, agent_id, status, product_code, product_name, client_name, vehicle_type, vehicle_details, coverage_type, sum_insured, zone, addons, total_premium, start_date, end_date, ai_score, ai_verdict, policy_number, created_at, updated_at')
      .eq('insurer_id', insurerId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (statusParam && ALLOWED_STATUS.has(statusParam)) {
      q = q.eq('status', statusParam);
    }

    const { data, error } = await q;
    if (error) return json({ error: 'Failed to load orders' }, 500);
    // Kode agen saja; net_premium (membuka komisi) dan analisis AI internal
    // di vehicle_details tidak ikut.
    const orders = await toInsurerOrders(db, (data ?? []) as Record<string, unknown>[]);
    return json({ data: orders, insurer_id: insurerId });
  }

  // ── 4. Route: POST /orders/:orderId/decision ──────────────────────────────
  const decisionMatch = subPath.match(/^\/orders\/([0-9a-f-]{36})\/decision$/i);
  if (req.method === 'POST' && decisionMatch) {
    const orderId = decisionMatch[1];
    let body: { decision?: unknown; notes?: unknown; request?: unknown };
    try {
      body = await req.json();
    } catch {
      return json({ error: 'Invalid JSON body' }, 400);
    }

    const decision = typeof body.decision === 'string' ? body.decision.trim().toUpperCase() : '';
    const ALLOWED_DECISIONS = new Set(['APPROVED', 'REQUEST_INFO', 'REJECTED']);
    if (!ALLOWED_DECISIONS.has(decision)) {
      return json({ error: 'decision must be APPROVED, REQUEST_INFO, or REJECTED' }, 400);
    }
    const notes = cleanReason(typeof body.notes === 'string' ? body.notes : '', 1000);
    // Alasan wajib: mitra memperbaiki order dari alasan ini.
    if (decision !== 'APPROVED' && !reasonOk(notes)) {
      return json({ error: `notes (min 5 chars) is required for ${decision}. ${REASON_REQUIRED[decision === 'REJECTED' ? 'DECLINED' : 'REQUEST_INFO']}`, code: 'REASON_REQUIRED' }, 400);
    }

    // Strict tenant check: order MUST belong to this insurer_id
    const { data: order } = await db
      .from('sp_policy_orders')
      .select('id, order_number, insurer_id, agent_id, client_name, client_phone, status, updated_at, vehicle_details')
      .eq('id', orderId)
      .eq('insurer_id', insurerId)
      .maybeSingle();

    if (!order) return json({ error: 'Order not found for this insurer' }, 404);
    // Audit 2026-12-13: same lifecycle as the insurer portal — a decision is
    // only possible while the order is waiting for review. Before, a partner
    // key could flip an ISSUED/PAID/CANCELLED order back to APPROVED.
    const DECIDABLE = ['SUBMITTED', 'UNDER_REVIEW'];
    if (!DECIDABLE.includes(String(order.status))) {
      return json({ error: `Order status ${order.status} cannot receive a decision` }, 409);
    }

    const nextStatus = decision === 'REQUEST_INFO' ? 'UNDER_REVIEW' : decision;
    const nowIso = new Date().toISOString();
    // Portal dan API menyimpan penolakan dengan kata yang sama (DECLINED).
    const storedDecision = decision === 'REJECTED' ? 'DECLINED' : decision;
    const vehicleDetails = { ...((order.vehicle_details ?? {}) as Record<string, unknown>) };
    if (decision === 'REQUEST_INFO') vehicleDetails.insurer_request = sanitizeInsurerRequest(body.request, nowIso);
    else delete vehicleDetails.insurer_request;

    let decide = db
      .from('sp_policy_orders')
      .update({
        status: nextStatus,
        insurer_decision: storedDecision,
        insurer_decision_notes: notes || null,
        insurer_decision_at: nowIso,
        reviewer_notes: notes || null,
        reviewed_at: nowIso,
        updated_at: nowIso,
        vehicle_details: vehicleDetails,
      })
      .eq('id', orderId)
      .eq('insurer_id', insurerId)
      .in('status', DECIDABLE);
    // vehicle_details ditulis utuh, jadi baris harus masih sama seperti saat dibaca.
    decide = order.updated_at ? decide.eq('updated_at', order.updated_at) : decide.is('updated_at', null);
    const { data: updated, error: updErr } = await decide
      .select('id, order_number, status, insurer_decision, reviewed_at')
      .maybeSingle();

    if (updErr) return json({ error: 'Failed to update order decision' }, 500);
    if (!updated) return json({ error: 'Order changed while deciding. Fetch it again and retry.', code: 'ORDER_CHANGED' }, 409);

    await db.from('sp_insurer_activity_log').insert({
      insurer_id: insurerId,
      order_id: orderId,
      action: 'PARTNER_API_DECISION',
      details: { decision, notes: notes.slice(0, 200), key_prefix: cfg.partner_key_prefix },
    }).then(() => {}, () => {});

    if (order.agent_id) {
      db.from('sp_notifications').insert({
        agent_id: String(order.agent_id),
        type: decision === 'REJECTED' ? 'POLICY_REJECTED' : 'ORDER_UPDATE',
        title: decision === 'APPROVED' ? 'Pengajuan disetujui asuransi' : decision === 'REJECTED' ? 'Pengajuan ditolak, perlu diperbaiki' : 'Asuransi meminta tambahan',
        body: `Order ${order.order_number ?? orderId} (${order.client_name ?? ''})${notes ? `: ${notes.slice(0, 200)}` : ''}`,
        read: false,
        metadata: { order_id: orderId, decision, source: 'insurer-partner-api', link: `policy:order:${orderId}` },
      }).then(() => {}, () => {});

      db.from('sp_users')
        .select('name, phone')
        .eq('id', String(order.agent_id))
        .maybeSingle()
        .then(({ data: ag }: { data: { name?: string; phone?: string } | null }) => {
          if (!ag?.phone) return;
          dispatchAutomatedWhatsApp({
            phone: ag.phone,
            contact_name: ag.name ?? 'Mitra SurePath',
            event_type: decision === 'REJECTED' ? 'ORDER_REJECTED' : 'POLICY_ISSUED',
            message: `📋 *Update Asuransi (${decision})*\n\nOrder *${order.order_number ?? orderId}* (${order.client_name ?? ''}) mendapat keputusan *${decision}*.${notes ? `\nCatatan: ${notes.slice(0, 200)}` : ''}\n\nPT Ruang Proteksi Indonesia`,
          });
        }, () => {});
    }

    db.from('sp_admin_notifications').insert({
      type: `INSURER_${storedDecision}`,
      title: `Asuransi ${decision === 'APPROVED' ? 'menyetujui' : decision === 'REJECTED' ? 'menolak' : 'meminta tambahan untuk'} pengajuan`,
      body: `${order.order_number ?? orderId} — ${order.client_name ?? ''}: ${notes || '(tanpa catatan)'}`,
      order_id: orderId,
      read: false,
      metadata: { order_id: orderId, action: storedDecision, notes, insurer_id: insurerId, source: 'insurer-partner-api' },
    }).then(() => {}, () => {});
    dispatchOrderOutcomeEmails({ orderId, outcome: decision as 'APPROVED' | 'REJECTED' | 'REQUEST_INFO', notes });

    return json({ data: updated });
  }

  // ── 5. Route: POST /orders/:orderId/policy ────────────────────────────────
  const policyMatch = subPath.match(/^\/orders\/([0-9a-f-]{36})\/policy$/i);
  if (req.method === 'POST' && policyMatch) {
    const orderId = policyMatch[1];
    let body: { policy_number?: unknown; policy_document_url?: unknown; notes?: unknown };
    try {
      body = await req.json();
    } catch {
      return json({ error: 'Invalid JSON body' }, 400);
    }

    const policyNumber = typeof body.policy_number === 'string' ? body.policy_number.trim().slice(0, 120) : '';
    if (policyNumber.length < 3) {
      return json({ error: 'policy_number (min 3 chars) is required' }, 400);
    }

    const docUrlRaw = typeof body.policy_document_url === 'string' ? body.policy_document_url.trim() : '';
    if (docUrlRaw && !isSafeHttpsDocUrl(docUrlRaw)) {
      return json({ error: 'policy_document_url must be a valid public HTTPS URL' }, 400);
    }

    const { data: order } = await db
      .from('sp_policy_orders')
      .select('id, order_number, insurer_id, agent_id, client_name, client_phone, status, vehicle_details')
      .eq('id', orderId)
      .eq('insurer_id', insurerId)
      .maybeSingle();

    if (!order) return json({ error: 'Order not found for this insurer' }, 404);
    // Audit 2026-12-13: a policy can only be issued for an approved order
    // (or re-sent for one already issued), as in the insurer portal.
    const ISSUABLE = ['APPROVED', 'ISSUED'];
    if (!ISSUABLE.includes(String(order.status))) {
      return json({ error: `Order status ${order.status} cannot be issued` }, 409);
    }
    if (reconsentMissing(order.vehicle_details)) return json(RECONSENT_ERROR, 409);

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await db
      .from('sp_policy_orders')
      .update({
        status: 'ISSUED',
        policy_number: policyNumber,
        ...(docUrlRaw ? { policy_document_url: docUrlRaw } : {}),
        issued_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', orderId)
      .eq('insurer_id', insurerId)
      .in('status', ISSUABLE)
      .select('id, order_number, status, policy_number, policy_document_url, issued_at')
      .maybeSingle();

    if (updErr || !updated) return json({ error: 'Failed to issue policy' }, 500);

    await db.from('sp_insurer_activity_log').insert({
      insurer_id: insurerId,
      order_id: orderId,
      action: 'PARTNER_API_POLICY_ISSUED',
      details: { policy_number: policyNumber, has_doc: Boolean(docUrlRaw), key_prefix: cfg.partner_key_prefix },
    }).then(() => {}, () => {});

    // Notify Agent & Customer via automated WA
    if (order.agent_id) {
      db.from('sp_users')
        .select('name, phone')
        .eq('id', String(order.agent_id))
        .maybeSingle()
        .then(({ data: ag }: { data: { name?: string; phone?: string } | null }) => {
          if (!ag?.phone) return;
          dispatchAutomatedWhatsApp({
            phone: ag.phone,
            contact_name: ag.name ?? 'Mitra SurePath',
            event_type: 'POLICY_ISSUED',
            template_params: [order.client_name ?? 'Nasabah', policyNumber],
            message: `✅ *Polis Resmi Terbit!*\n\nOrder *${order.order_number ?? orderId}* (${order.client_name ?? ''}) telah diterbitkan dengan No. Polis *${policyNumber}*.\n\nPT Ruang Proteksi Indonesia`,
          });
        }, () => {});
    }

    if (order.client_phone) {
      dispatchAutomatedWhatsApp({
        phone: String(order.client_phone),
        contact_name: String(order.client_name ?? 'Nasabah SurePath'),
        event_type: 'POLICY_ISSUED',
        template_params: [String(order.client_name ?? 'Nasabah'), policyNumber],
        message: `🛡️ *Polis Asuransi Anda Telah Terbit!*\n\nHalo ${order.client_name ?? 'Nasabah'}, polis Anda kini resmi aktif dengan No. Polis *${policyNumber}*. Silakan unduh e-Polis di aplikasi SurePath.\n\nPT Ruang Proteksi Indonesia`,
      });
    }

    db.from('sp_admin_notifications').insert({
      type: 'POLICY_ISSUED',
      title: 'Polis diterbitkan asuransi',
      body: `${order.order_number ?? orderId} — ${order.client_name ?? ''}: polis ${policyNumber} terbit.`,
      order_id: orderId,
      read: false,
      metadata: { order_id: orderId, policy_number: policyNumber, insurer_id: insurerId, source: 'insurer-partner-api' },
    }).then(() => {}, () => {});
    dispatchOrderOutcomeEmails({ orderId, outcome: 'ISSUED', policyNumber });

    return json({ data: updated });
  }

  return json({ error: 'Endpoint not found. See GET /openapi.json for supported routes.' }, 404);
});
