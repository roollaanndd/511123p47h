// misc.ts — 5 actions (pathy_chat, admin_update_b2b_submission,
// admin_create_b2b_quote, admin_update_life_application, save_quote,
// wacrm_webhook_event)
// Auto-generated from data-gateway/index.ts split
import type { GatewayContext, ActionResult } from './types.ts';
import { wrapUserContent, UNTRUSTED_INPUT_NOTICE } from '../../_shared/promptSafety.ts';
import { validateQuoteSaveInput } from '../../_shared/quoteSecurity.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
import { isB2BStaff } from '../../_shared/b2bAccess.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export async function handleMiscAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, logActivity, checkRateLimit, RESEND_KEY } = ctx;

  switch (action) {
    case 'pathy_chat': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
        if (!ANTHROPIC_KEY) return json({ error: 'AI not configured' }, 503);
        const message = (params?.message as string | undefined)?.trim() ?? '';
        if (!message) return json({ error: 'No message provided' }, 400);
        const chatAllowed = await checkRateLimit(`user:${caller.spUser.id}`, 20);
        if (!chatAllowed) return json({ error: 'Terlalu banyak pesan. Coba lagi dalam 1 jam.' }, 429);
        const [ordersRes, claimsRes] = await Promise.all([
          db.from('sp_policy_orders').select('order_number,product_name,status,created_at').eq('client_id', caller.spUser.id).limit(10),
          db.from('sp_claims').select('claim_number,status,created_at').eq('user_id', caller.spUser.id).limit(5),
        ]);
        const policySummary = (ordersRes.data ?? [])
          .map((o: any) => `- ${o.order_number}: ${o.product_name} (${o.status})`)
          .join('\n') || 'No active policies.';
        const claimSummary = (claimsRes.data ?? [])
          .map((c: any) => `- ${c.claim_number}: ${c.status}`)
          .join('\n') || 'No claims.';
        // The caller's own display name is user-editable, so it never goes
        // into the system prompt — only the role (a fixed enum, not free
        // text) is safe to interpolate here.
        const systemPrompt = `You are Pathy, a friendly AI assistant for SurePath, an Indonesian InsurTech platform.
You are speaking with a user with role: ${caller.role ?? 'CUSTOMER'}.
You have READ-ONLY access to their data. You CANNOT modify, create, or delete anything.

User's policies:
${policySummary}

User's claims:
${claimSummary}

Guidelines:
- Be warm, concise, helpful. Max 3 sentences unless detailed steps are needed.
- Reply in the same language the user writes in (Bahasa Indonesia or English).
- For billing changes, cancellations, or urgent matters, recommend contacting an agent via WhatsApp.
- Never fabricate policy numbers, amounts, or dates not shown above.

${UNTRUSTED_INPUT_NOTICE}`;
        const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': ANTHROPIC_KEY,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: 'claude-haiku-4-5-20251001',
            max_tokens: 512,
            system: systemPrompt,
            messages: [{ role: 'user', content: wrapUserContent(message) }],
          }),
        });
        if (!aiRes.ok) return json({ error: `AI service error: ${aiRes.status}` }, 502);
        const aiJson = await aiRes.json();
        const reply = aiJson.content?.[0]?.text ?? 'Maaf, tidak bisa memproses permintaan saat ini.';
        return json({ data: { reply } });
      }

    case 'admin_update_b2b_submission': {
        if (!isB2BStaff(caller)) return json({ error: 'Forbidden: admin only' }, 403);
        const subId = String(params.submission_id ?? '');
        if (!subId) return json({ error: 'submission_id required' }, 400);
        const ALLOWED = ['status', 'admin_notes'];
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of ALLOWED) { if (k in params) updates[k] = params[k]; }
        const { data, error } = await db.from('sp_b2b_submissions').update(updates).eq('id', subId).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'b2b_create_submission': {
        // v2.9.31 (audit 2026-12-09) — single-submission create replaces the
        // previous direct-from-browser insert on sp_b2b_submissions, which
        // let a client set arbitrary client_id/status/notes. Here client_id
        // is pinned to the verified caller; status is forced to SUBMITTED;
        // admin-only fields (notes, insurer_feedback, assigned_to,
        // quoted_premium) are ignored even if the client posts them.
        if (caller.role !== 'B2B_CLIENT' && !isB2BStaff(caller)) {
          return json({ error: 'Forbidden: B2B client only' }, 403);
        }
        const clientId = caller.spUser?.id;
        if (!clientId) return json({ error: 'No B2B profile' }, 403);

        const rateOk = await checkRateLimit(`b2b:create:${clientId}`, 20);
        if (!rateOk) return json({ error: 'Terlalu banyak pengajuan dalam satu jam. Coba lagi nanti.' }, 429);

        const PRODUCT_TYPES = new Set(['FLEET_MV', 'BONDING', 'GROUP_HEALTH']);
        const productType = String(params.product_type ?? '').toUpperCase();
        if (!PRODUCT_TYPES.has(productType)) {
          return json({ error: 'product_type tidak valid' }, 400);
        }

        const companyName = String(params.company_name ?? '').trim();
        if (!companyName) return json({ error: 'company_name wajib diisi' }, 400);
        if (companyName.length > 240) return json({ error: 'company_name terlalu panjang' }, 400);

        const picName  = String(params.pic_name  ?? '').trim().slice(0, 160) || null;
        const picPhone = String(params.pic_phone ?? '').trim().slice(0, 48)  || null;
        const picEmail = String(params.pic_email ?? '').trim().slice(0, 160) || null;

        // submission_data is a JSONB bucket for product-specific fields plus
        // preferred_insurer_ids. We only strip obviously-dangerous shapes.
        const rawData = (params.submission_data && typeof params.submission_data === 'object')
          ? (params.submission_data as Record<string, unknown>)
          : {};
        // Cap payload size to prevent abuse; 64 KiB is plenty for a form.
        const jsonSize = JSON.stringify(rawData).length;
        if (jsonSize > 64 * 1024) return json({ error: 'submission_data terlalu besar' }, 400);

        // Normalise preferred_insurer_ids: array of UUIDs, max 5, dedupe.
        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const rawIds = Array.isArray(rawData.preferred_insurer_ids) ? rawData.preferred_insurer_ids : [];
        const preferredIds = Array.from(new Set(
          rawIds.filter((v): v is string => typeof v === 'string' && UUID_RE.test(v)),
        )).slice(0, 5);

        // If any preferred ids are given, verify they refer to active insurers
        // so a client can't pin a routing preference against a defunct row.
        if (preferredIds.length > 0) {
          const { data: ins, error: insErr } = await db.from('sp_insurers')
            .select('id,is_active').in('id', preferredIds);
          if (insErr) { const e = safeError(insErr); return json(e.body, e.status); }
          const activeIds = new Set((ins ?? []).filter((r: any) => r.is_active !== false).map((r: any) => r.id));
          for (const id of preferredIds) if (!activeIds.has(id)) return json({ error: 'Penanggung yang dipilih tidak aktif.' }, 400);
        }

        const submissionData = { ...rawData, preferred_insurer_ids: preferredIds };

        const ts = new Date().toISOString();
        const { data: row, error } = await db.from('sp_b2b_submissions').insert({
          client_id:       clientId,
          product_type:    productType,
          company_name:    companyName,
          pic_name:        picName,
          pic_phone:       picPhone,
          pic_email:       picEmail,
          submission_data: submissionData,
          status:          'SUBMITTED',
          updated_at:      ts,
        }).select().single();
        if (error) { const e = safeError(error); return json(e.body, e.status); }

        logActivity(null, row?.id ?? null, 'b2b_create_submission', {
          client_id: clientId, product_type: productType, preferred_insurer_count: preferredIds.length,
        });
        return json({ data: row });
      }

    case 'b2b_update_draft_submission': {
        // Client-side edit of their own submission while still SUBMITTED.
        // Once it moves past SUBMITTED (REVIEWING/QUOTED/ACCEPTED/REJECTED)
        // the client can no longer mutate it from here — they must talk to
        // ops. client_id always comes from the verified caller.
        if (caller.role !== 'B2B_CLIENT' && !isB2BStaff(caller)) {
          return json({ error: 'Forbidden: B2B client only' }, 403);
        }
        const clientId = caller.spUser?.id;
        if (!clientId) return json({ error: 'No B2B profile' }, 403);

        const subId = String(params.submission_id ?? '');
        if (!subId) return json({ error: 'submission_id required' }, 400);

        const { data: existing, error: fetchErr } = await db.from('sp_b2b_submissions')
          .select('id,client_id,status').eq('id', subId).maybeSingle();
        if (fetchErr) { const e = safeError(fetchErr); return json(e.body, e.status); }
        if (!existing) return json({ error: 'Submission not found' }, 404);

        // Ownership: only the submission's own client can mutate it.
        // Admins skip this to allow ops recovery from a client-side glitch.
        if (!isB2BStaff(caller) && existing.client_id !== clientId) {
          return json({ error: 'Forbidden: bukan pengajuan Anda' }, 403);
        }
        if (existing.status !== 'SUBMITTED') {
          return json({ error: `Pengajuan sudah ${existing.status} dan tidak bisa diubah lagi.` }, 409);
        }

        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof params.company_name === 'string') {
          const v = params.company_name.trim();
          if (!v) return json({ error: 'company_name tidak boleh kosong' }, 400);
          if (v.length > 240) return json({ error: 'company_name terlalu panjang' }, 400);
          updates.company_name = v;
        }
        if (typeof params.pic_name  === 'string') updates.pic_name  = params.pic_name.trim().slice(0, 160) || null;
        if (typeof params.pic_phone === 'string') updates.pic_phone = params.pic_phone.trim().slice(0, 48)  || null;
        if (typeof params.pic_email === 'string') updates.pic_email = params.pic_email.trim().slice(0, 160) || null;

        if (params.submission_data && typeof params.submission_data === 'object') {
          const raw = params.submission_data as Record<string, unknown>;
          if (JSON.stringify(raw).length > 64 * 1024) return json({ error: 'submission_data terlalu besar' }, 400);

          const UUID_RE2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          const rawIds = Array.isArray(raw.preferred_insurer_ids) ? raw.preferred_insurer_ids : [];
          const preferredIds = Array.from(new Set(
            rawIds.filter((v): v is string => typeof v === 'string' && UUID_RE2.test(v)),
          )).slice(0, 5);
          if (preferredIds.length > 0) {
            const { data: ins, error: insErr } = await db.from('sp_insurers')
              .select('id,is_active').in('id', preferredIds);
            if (insErr) { const e = safeError(insErr); return json(e.body, e.status); }
            const activeIds = new Set((ins ?? []).filter((r: any) => r.is_active !== false).map((r: any) => r.id));
            for (const id of preferredIds) if (!activeIds.has(id)) return json({ error: 'Penanggung yang dipilih tidak aktif.' }, 400);
          }
          updates.submission_data = { ...raw, preferred_insurer_ids: preferredIds };
        }

        const { data, error } = await db.from('sp_b2b_submissions')
          .update(updates).eq('id', subId).select().maybeSingle();
        if (error) { const e = safeError(error); return json(e.body, e.status); }

        logActivity(null, subId, 'b2b_update_draft_submission', {
          client_id: clientId, fields: Object.keys(updates).filter((k) => k !== 'updated_at'),
        });
        return json({ data });
      }

    case 'admin_create_b2b_quote': {
        // B2B insurer quotations are created only by admin/operations.
        // The client submits an insurer ID; the gateway resolves the official
        // name and logo from sp_insurers so a browser cannot spoof branding.
        if (!isB2BStaff(caller)) return json({ error: 'Forbidden: admin only' }, 403);
        const submissionId = String(params.submission_id ?? '');
        const insurerId = String(params.insurer_id ?? '').trim();
        if (!submissionId) return json({ error: 'submission_id required' }, 400);
        if (!insurerId) return json({ error: 'insurer_id wajib dipilih' }, 400);

        const { data: submission, error: subErr } = await db.from('sp_b2b_submissions')
          .select('id, client_id, company_name').eq('id', submissionId).maybeSingle();
        if (subErr) { const _err = safeError(subErr); return json(_err.body, _err.status); }
        if (!submission) return json({ error: 'Submission not found' }, 404);

        const { data: insurer, error: insurerErr } = await db.from('sp_insurers')
          .select('id, name, logo_url, is_active').eq('id', insurerId).maybeSingle();
        if (insurerErr) { const _err = safeError(insurerErr); return json(_err.body, _err.status); }
        if (!insurer || insurer.is_active !== true) return json({ error: 'Insurer not found or inactive' }, 400);

        const insurerName = String(insurer.name ?? '').trim();
        const insurerLogoUrl = String(insurer.logo_url ?? '').trim();
        if (!insurerName) return json({ error: 'Nama penanggung tidak valid' }, 400);
        if (!/^https:\/\//i.test(insurerLogoUrl)) {
          return json({ error: 'Logo resmi penanggung belum dikonfigurasi dengan URL HTTPS' }, 400);
        }

        const premiumAmount = Number(params.premium_amount ?? params.premium ?? 0);
        const validUntil = params.valid_until ? String(params.valid_until) : null;
        const terms = params.terms !== undefined && params.terms !== null ? String(params.terms) : '';
        if (!Number.isFinite(premiumAmount) || premiumAmount <= 0) return json({ error: 'premium_amount harus lebih besar dari nol' }, 400);
        if (!validUntil) return json({ error: 'valid_until wajib diisi' }, 400);

        const rawCoverageDetails = params.coverage_details && typeof params.coverage_details === 'object' && !Array.isArray(params.coverage_details)
          ? params.coverage_details as Record<string, unknown>
          : {};
        // Reserved metadata is always overwritten with server-trusted values.
        const coverageDetails = {
          ...Object.fromEntries(Object.entries(rawCoverageDetails).filter(([key]) => !key.startsWith('__'))),
          __insurer_id: insurer.id,
          __insurer_logo_url: insurerLogoUrl,
        };

        let quoteRow: Record<string, unknown> = {
          submission_id: submissionId,
          client_id: submission.client_id,
          insurer_name: insurerName,
          premium_amount: premiumAmount,
          coverage_details: coverageDetails,
          valid_until: validUntil,
          terms,
          status: 'PENDING',
        };
        // Toleransi drift skema: buang kolom yang tidak ada di tabel live satu
        // per satu berdasarkan pesan error PostgREST (maksimal 5 iterasi).
        let quote: Record<string, unknown> | null = null;
        let lastErr: { message: string } | null = null;
        for (let attempt = 0; attempt < 5 && !quote; attempt++) {
          const { data, error } = await db.from('sp_b2b_quotes').insert(quoteRow).select().single();
          if (!error) { quote = data; break; }
          lastErr = error;
          const m = error.message.match(/column ["']?([a-z_]+)["'] .*does not exist/i) ?? error.message.match(/["']([a-z_]+)["'] .*does not exist/i);
          const missing = m?.[1];
          if (!missing || !(missing in quoteRow)) break;
          delete quoteRow[missing];
        }
        if (!quote) {
          if (lastErr) console.error('[data-gateway] save quote failed:', lastErr.message);
          return json({ error: 'Gagal menyimpan penawaran' }, 400);
        }

        await db.from('sp_b2b_submissions').update({ status: 'QUOTED', updated_at: new Date().toISOString() })
          .eq('id', submissionId).then(() => {}, () => {});

        return json({ data: quote });
      }

    case 'admin_update_life_application': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const appId = String(params.application_id ?? '');
        if (!appId) return json({ error: 'application_id required' }, 400);
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (params.status) updates.status = String(params.status);
        if (params.notes !== undefined) updates.insurer_notes = params.notes;
        if (params.policy_number !== undefined) updates.policy_number = params.policy_number;
        const { data, error } = await db.from('sp_life_applications').update(updates).eq('id', appId).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // ─── save_quote — agent saves their quote ──────────────────────────────
    case 'save_quote': {
        if (!caller.spUser || caller.spUser.role !== 'AGENT') {
          return json({ error: 'Forbidden: agent account required' }, 403);
        }
        const allowed = await checkRateLimit(`user:${caller.ownerId}`, 60);
        if (!allowed) return json({ error: 'Rate limit exceeded. Coba lagi dalam 1 jam.' }, 429);

        const parsed = validateQuoteSaveInput(params);
        if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
        const { productType, premiumEstimate, quoteData, clientId, clientName } = parsed.value;

        // Customer records are optional for quotes. If an existing customer is
        // attached, prove that the record belongs to this agent before storing it.
        if (clientId) {
          const { data: client, error: clientError } = await db.from('sp_clients')
            .select('id')
            .eq('id', clientId)
            .eq('agent_id', caller.ownerId)
            .maybeSingle();
          if (clientError) { const _err = safeError(clientError); return json(_err.body, _err.status); }
          if (!client) return json({ error: 'Client not found for this agent' }, 404);
        }

        // The caller identity is authoritative. A client cannot choose another
        // agent_id or mark an unsent quote as SENT/CONVERTED.
        const { data, error } = await db.from('sp_quotes').insert({
          agent_id: caller.ownerId,
          client_id: clientId,
          client_name: clientName,
          product_type: productType,
          status: 'DRAFT',
          premium_estimate: premiumEstimate,
          quote_data: quoteData,
        }).select().single();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // ─── wacrm_webhook_event — inbound WhatsApp webhook from wacrm CRM ─────
    case 'wacrm_webhook_event': {
        // FIX v2.9.18 (security audit): dispatcher verifies SERVICE_KEY via
        // INTERNAL_SERVICE_ACTIONS before entering this handler; double-check
        // caller.role here as defense-in-depth so direct module calls also
        // fail closed.
        if (caller.role !== 'SERVICE_ROLE') {
          return json({ error: 'Unauthorized: internal service action' }, 401);
        }

        const { webhook_event_id, wacrm_event, occurred_at, wacrm_account_id, data } = params as {
          webhook_event_id?: string;
          wacrm_event?: string;
          occurred_at?: string;
          wacrm_account_id?: string;
          data?: any;
        };

        const safeEventId = typeof webhook_event_id === 'string' ? webhook_event_id.trim().slice(0, 128) : '';
        const safeEvent = typeof wacrm_event === 'string' ? wacrm_event.trim().slice(0, 64) : '';
        if (!safeEventId || !safeEvent) {
          return json({ error: 'webhook_event_id and wacrm_event required' }, 400);
        }

        // Idempotency: skip if we already processed this webhook event
        const { data: existing } = await db
          .from('sp_wacrm_webhook_events')
          .select('id')
          .eq('webhook_event_id', safeEventId)
          .maybeSingle();
        if (existing) {
          return json({ data: { status: 'duplicate', webhook_event_id: safeEventId } });
        }

        // Record the event for audit
        const { error: insertErr } = await db.from('sp_wacrm_webhook_events').insert({
          webhook_event_id: safeEventId,
          event: safeEvent,
          occurred_at: typeof occurred_at === 'string' ? occurred_at : new Date().toISOString(),
          wacrm_account_id: typeof wacrm_account_id === 'string' ? wacrm_account_id.slice(0, 128) : null,
          payload: data && typeof data === 'object' ? data : {},
          received_at: new Date().toISOString(),
        });
        if (insertErr) {
          const _err = safeError(insertErr);
          return json(_err.body, _err.status);
        }

        // For inbound messages from B2B clients, create an admin notification
        // so the operations team can follow up in the SurePath CMS.
        if (safeEvent === 'message.received' && data?.contact_id && data?.conversation_id) {
          const contactPhone = String(data?.phone ?? data?.contact_phone ?? 'unknown').slice(0, 40);
          const messageText = String(data?.text ?? data?.content_text ?? '').slice(0, 500);
          await db.from('sp_admin_notifications').insert({
            type: 'WA_MESSAGE_RECEIVED',
            title: `WhatsApp dari klien B2B`,
            body: `Pesan masuk dari ${contactPhone}: ${messageText.slice(0, 200)}${messageText.length > 200 ? '…' : ''}`,
            metadata: {
              source: 'wacrm',
              webhook_event_id: safeEventId,
              contact_id: String(data.contact_id).slice(0, 128),
              conversation_id: String(data.conversation_id).slice(0, 128),
              phone: contactPhone,
              message: messageText,
            },
            read: false,
          }).then(({ error: notifErr }: { error: { code?: string } | null }) => {
            if (notifErr) console.error('wacrm_webhook_event: admin notification failed', notifErr.code ?? 'unknown');
          }, () => {});
        }

        // For conversation.created, also notify admins
        if (safeEvent === 'conversation.created' && data?.contact_id) {
          await db.from('sp_admin_notifications').insert({
            type: 'WA_CONVERSATION_CREATED',
            title: 'Obrolan WhatsApp baru',
            body: `Obrolan WhatsApp baru dari kontak ${String(data.contact_id).slice(0, 80)}`,
            metadata: {
              source: 'wacrm',
              webhook_event_id: safeEventId,
              contact_id: String(data.contact_id).slice(0, 128),
              conversation_id: data.conversation_id ? String(data.conversation_id).slice(0, 128) : null,
            },
            read: false,
          }).then(({ error: notifErr }: { error: { code?: string } | null }) => {
            if (notifErr) console.error('wacrm_webhook_event: admin notification failed', notifErr.code ?? 'unknown');
          }, () => {});
        }

        return json({ data: { status: 'ok', webhook_event_id: safeEventId, event: safeEvent } });
      }

    default:
      return null; // Not handled by this module
  }
}
