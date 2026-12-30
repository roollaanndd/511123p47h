// ─────────────────────────────────────────────────────────────────────────────
// insurer-reminder-cron — Scheduled edge function that runs every 4 hours.
//
// Sends reminder emails to insurers who haven't acted on review tokens:
//   - 24h after creation: first reminder (if reminder_count = 0)
//   - 72h after creation: second reminder (if reminder_count = 1)
//   - 120h after creation: final reminder + admin notification (if reminder_count = 2)
//
// Also notifies customers whose orders are in UNDER_REVIEW (REQUEST_INFO)
// status for more than 48h to complete the requested info.
//
// Trigger: Supabase Cron schedule (configured in Supabase Dashboard):
//   Schedule: 0 */4 * * *  (every 4 hours)
//   Function: insurer-reminder-cron
//
// Auth: requires the configured x-cron-secret header. Do not fall back to
// User-Agent checks; headers can be spoofed and a missing secret must fail closed.
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { sendCatalogEmail } from '../_shared/emailNotify.ts';
import { insurerContact, submissionVars, type InsurerContact } from '../_shared/orderParties.ts';
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';

Deno.serve(async (req) => {
  // This function is cron-triggered (auth via x-cron-secret below), not
  // meant for direct browser calls — but use the same origin allowlist as
  // every other function instead of a wildcard, for consistency and so a
  // stray browser probe doesn't get a blanket-allow response.
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // Fail closed if CRON_SECRET is missing or does not match the caller's secret.
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const providedSecret = req.headers.get('x-cron-secret') ?? '';
  if (!cronSecret || !(await timingSafeEqualStr(providedSecret, cronSecret))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? Deno.env.get('RESEND_KEY') ?? '';

  if (!SUPABASE_URL || !SERVICE_KEY) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const db = createClient(SUPABASE_URL, SERVICE_KEY);
  const now = new Date();
  const results = {
    reminders_sent: 0,
    wa_followups_sent: 0,
    admin_alerts: 0,
    customer_notifications: 0,
    errors: [] as string[],
  };

  try {
    // ── 1. Find review tokens that need reminders ────────────────────────────
    // Tokens where:
    //   - insurer_action IS NULL (not yet acted on)
    //   - expires_at > now (still valid)
    //   - reminder_count < 3 (max 3 reminders)
    const { data: pendingTokens, error: tkErr } = await db.from('sp_review_tokens')
      .select('id, token, order_id, created_at, expires_at, reminder_count, last_reminded_at, review_url')
      .is('insurer_action', null)
      .is('actioned_at', null)
      .gt('expires_at', now.toISOString())
      .lt('reminder_count', 3)
      .order('created_at', { ascending: false })
      .limit(500);

    if (tkErr) {
      results.errors.push(`token query: ${tkErr.message}`);
    }

    if (pendingTokens && pendingTokens.length > 0) {
      // Fetch order + insurer info for these tokens
      const orderIds = pendingTokens.map((t: any) => t.order_id);
      const { data: orders } = await db.from('sp_policy_orders')
        .select('id, order_number, client_name, product_name, total_premium, insurer_id, insurer_name, status, insurer_decision, vehicle_details')
        .in('id', orderIds);
      const orderMap: Record<string, any> = {};
      for (const o of (orders ?? [])) orderMap[o.id] = o;

      // Fetch insurer emails & WhatsApp/PIC phones for multi-channel SLA follow-up
      const insurerIds = [...new Set((orders ?? []).map((o: any) => o.insurer_id).filter(Boolean))];
      const insurerMap: Record<string, InsurerContact | null> = {};
      for (const id of insurerIds as string[]) insurerMap[id] = await insurerContact(db, id);

      for (const tk of pendingTokens) {
        const order = orderMap[tk.order_id];
        if (!order) continue;
        const insurer = insurerMap[order.insurer_id];
        if (!insurer) continue;
        // Order yang sudah diputuskan atau dibatalkan tidak perlu diingatkan lagi.
        if (!['SUBMITTED', 'UNDER_REVIEW'].includes(String(order.status)) || order.insurer_decision) continue;
        const waPhone = insurer.whatsapp;
        if (insurer.emails.length === 0 && !waPhone) continue;

        const createdAt = new Date(tk.created_at);
        const hoursSinceCreated = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60);
        const reminderCount = tk.reminder_count ?? 0;

        // Determine if reminder should be sent
        let shouldSend = false;
        let reminderStage = '';
        if (reminderCount === 0 && hoursSinceCreated >= 24) {
          shouldSend = true;
          reminderStage = 'first (24h)';
        } else if (reminderCount === 1 && hoursSinceCreated >= 72) {
          shouldSend = true;
          reminderStage = 'second (72h)';
        } else if (reminderCount === 2 && hoursSinceCreated >= 120) {
          shouldSend = true;
          reminderStage = 'final (120h)';
        }

        if (!shouldSend) continue;

        const premiumFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(order.total_premium ?? 0);

        // Send reminder email
        for (const to of RESEND_KEY && tk.review_url ? insurer.emails : []) {
          // v2.11.0: isi dari katalog Email CRM (`insurer-reminder`).
          await sendCatalogEmail({
            db, resendKey: RESEND_KEY, key: 'insurer-reminder', to,
            vars: {
              ...submissionVars(order),
              nama_pic: insurer.picName,
              premi: premiumFmt,
              urutan: String(reminderCount + 1),
              tahap: reminderStage,
              review_url: String(tk.review_url),
              portal_url: 'https://myinsurepath.com/insurerapp',
              berlaku_sampai: new Date(tk.expires_at).toLocaleDateString('id-ID'),
            },
            idempotencyKey: `reminder:${tk.id}:${reminderCount + 1}:${to}`,
          });
        }

        // Operations Orchestrator Phase 1: automated WhatsApp SLA follow-up to Insurer PIC
        if (waPhone) {
          dispatchAutomatedWhatsApp({
            phone: String(waPhone),
            contact_name: insurer.picName,
            event_type: 'INSURER_FOLLOWUP',
            template_params: [
              insurer.name,
              String(order.order_number ?? order.id),
              String(order.client_name ?? 'Nasabah'),
            ],
            message: `⏰ *Follow-Up SLA SurePath (${reminderCount + 1}/3)*\n\nHalo tim *${insurer.name}*, pengajuan polis berikut masih menunggu persetujuan underwriting (${reminderStage}):\n• No. Order: *${order.order_number ?? order.id}*\n• Nasabah: ${order.client_name ?? '-'}\n• Premi: ${premiumFmt}${tk.review_url ? `\n\nLink review langsung:\n${tk.review_url}` : ''}\n\nTerima kasih — Tim Operasi SurePath`,
          });
          results.wa_followups_sent++;
        }

        // Update token: increment reminder_count + set last_reminded_at
        await db.from('sp_review_tokens').update({
          reminder_count: reminderCount + 1,
          last_reminded_at: now.toISOString(),
        }).eq('id', tk.id);

        results.reminders_sent++;

        // If this is the final reminder (3rd), also notify admin
        if (reminderCount === 2) {
          await db.from('sp_admin_notifications').insert({
            type: 'INSURER_REVIEW_OVERDUE',
            title: 'Insurer Belum Respons (5 hari)',
            body: `${order.order_number} — ${order.client_name}: insurer belum merespons setelah 5 hari dan 3 reminder. Hubungi insurer langsung.`,
            order_id: tk.order_id,
            read: false,
            metadata: { token_id: tk.id, order_id: tk.order_id, insurer_name: insurer.name },
          });
          results.admin_alerts++;
        }
      }
    }

    // ── 2. Notify customers/agents with UNDER_REVIEW (REQUEST_INFO) > 48h ────
    const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
    const { data: overdueOrders, error: odErr } = await db.from('sp_policy_orders')
      .select('id, order_number, client_name, client_phone, agent_id, client_id, insurer_decision_notes, reviewed_at')
      .eq('status', 'UNDER_REVIEW')
      .eq('insurer_decision', 'REQUEST_INFO')
      .lt('reviewed_at', fortyEightHoursAgo);

    if (odErr) {
      results.errors.push(`overdue query: ${odErr.message}`);
    }

    if (overdueOrders && overdueOrders.length > 0) {
      // Catatan asuransi hanya untuk pengajunya: mitra bila ordernya dari mitra,
      // nasabah hanya bila ia mengajukan sendiri.
      const submitterIds = [...new Set(overdueOrders.map((o: any) => o.agent_id).filter(Boolean))];
      const { data: submitters } = submitterIds.length
        ? await db.from('sp_users').select('id, name, phone, role').in('id', submitterIds)
        : { data: [] };
      const submitterMap: Record<string, any> = {};
      for (const u of (submitters ?? [])) submitterMap[u.id] = u;

      for (const order of overdueOrders) {
        // Check if we already sent a reminder notification for this order
        const { data: existing } = await db.from('sp_notifications')
          .select('id')
          .eq('agent_id', order.agent_id)
          .eq('metadata->>order_id', order.id)
          .eq('type', 'RENEWAL_ALERT')
          .limit(1);
        if (existing && existing.length > 0) continue; // already reminded

        if (order.agent_id) {
          await db.from('sp_notifications').insert({
            agent_id: order.agent_id,
            type: 'RENEWAL_ALERT',
            title: 'Lengkapi Info dari Insurer',
            body: `${order.order_number}: insurer meminta info tambahan. Mohon segera lengkapi agar polis bisa diproses. Catatan: ${order.insurer_decision_notes ?? '-'}`,
            read: false,
            metadata: { order_id: order.id, reminder: true, link: `policy:order:${order.id}` },
          });
          results.customer_notifications++;
        }

        const submitter = submitterMap[order.agent_id];
        const byClient = !order.agent_id || order.agent_id === order.client_id || submitter?.role === 'CUSTOMER';
        const to = byClient
          ? { phone: order.client_phone, name: order.client_name ?? 'Nasabah' }
          : { phone: submitter?.phone, name: submitter?.name ?? 'Mitra SurePath' };
        if (to.phone) {
          dispatchAutomatedWhatsApp({
            phone: String(to.phone),
            contact_name: String(to.name),
            event_type: 'ORDER_REJECTED',
            message: `📌 *Kelengkapan Data Pengajuan Polis*\n\nHalo ${to.name}, pihak asuransi meminta kelengkapan data untuk order *${order.order_number ?? order.id}* atas nama ${order.client_name ?? '-'}.\nCatatan: ${order.insurer_decision_notes ?? 'Mohon cek aplikasi SurePath.'}\n\nPT Ruang Proteksi Indonesia`,
          });
        }
      }
    }

    // ── 3. 30-Day Agent Outstanding Billing Reminders & Overdue Flagging ────
    const sevenDaysAhead = new Date(now.getTime() + 7 * 86_400_000).toISOString();
    const { data: unpaidOrders, error: billErr } = await db.from('sp_policy_orders')
      .select('id, order_number, client_name, agent_id, net_premium, total_premium, status, payment_status, payment_due_at, created_at')
      .in('status', ['APPROVED', 'ISSUED'])
      .in('payment_status', ['UNPAID', 'PENDING', 'OVERDUE'])
      .not('agent_id', 'is', null)
      .limit(200);

    if (billErr) {
      results.errors.push(`billing query: ${billErr.message}`);
    }

    let billingRemindersSent = 0;
    let billingOverdueMarked = 0;

    for (const order of unpaidOrders ?? []) {
      const createdMs = order.created_at ? Date.parse(order.created_at) : now.getTime();
      const dueIso = order.payment_due_at || new Date((Number.isNaN(createdMs) ? now.getTime() : createdMs) + 30 * 86_400_000).toISOString();
      if (dueIso > sevenDaysAhead) continue;

      // Double-check sp_payments in case payment already settled
      const { data: paidRow } = await db.from('sp_payments')
        .select('id')
        .eq('order_id', order.id)
        .eq('status', 'PAID')
        .limit(1);
      if (paidRow && paidRow.length > 0) {
        await db.from('sp_policy_orders').update({ payment_status: 'PAID' }).eq('id', order.id);
        continue;
      }

      const isOverdue = dueIso < now.toISOString();
      if (isOverdue && order.payment_status !== 'OVERDUE') {
        await db.from('sp_policy_orders').update({ payment_status: 'OVERDUE', payment_due_at: dueIso }).eq('id', order.id);
        billingOverdueMarked++;
      } else if (!order.payment_due_at) {
        await db.from('sp_policy_orders').update({ payment_due_at: dueIso }).eq('id', order.id);
      }

      const reminderKind = isOverdue ? 'BILLING_OVERDUE' : 'BILLING_DUE_SOON';
      const { data: existingBillNotif } = await db.from('sp_notifications')
        .select('id')
        .eq('agent_id', order.agent_id)
        .eq('metadata->>order_id', order.id)
        .eq('metadata->>billing_stage', reminderKind)
        .limit(1);
      if (existingBillNotif && existingBillNotif.length > 0) continue;

      const amount = Number(order.net_premium ?? order.total_premium ?? 0);
      const dueStr = new Date(dueIso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
      const amountStr = `Rp ${amount.toLocaleString('id-ID')}`;

      await db.from('sp_notifications').insert({
        agent_id: order.agent_id,
        type: 'PAYMENT_REMINDER',
        title: isOverdue ? 'Tagihan Premi Jatuh Tempo (30 Hari)' : 'Pengingat Jatuh Tempo Tagihan Premi',
        body: isOverdue
          ? `${order.order_number} (${order.client_name}): tagihan ${amountStr} telah melewati jatuh tempo 30 hari (${dueStr}). Mohon segera selesaikan pembayaran.`
          : `${order.order_number} (${order.client_name}): tagihan ${amountStr} jatuh tempo pada ${dueStr} (30 hari sejak tanggal order).`,
        read: false,
        metadata: { order_id: order.id, billing_stage: reminderKind, payment_due_at: dueIso, link: `policy:order:${order.id}` },
      });
      billingRemindersSent++;

      if (isOverdue) {
        await db.from('sp_admin_notifications').insert({
          type: 'BILLING_OVERDUE',
          title: 'Tagihan Agen Melewati 30 Hari',
          body: `${order.order_number} (${order.client_name}): outstanding ${amountStr} melewati jatuh tempo ${dueStr}.`,
          order_id: order.id,
          read: false,
          metadata: { order_id: order.id, agent_id: order.agent_id, payment_due_at: dueIso, amount },
        });
      }
    }
    (results as any).billing_reminders_sent = billingRemindersSent;
    (results as any).billing_overdue_marked = billingOverdueMarked;
  } catch (e: any) {
    results.errors.push(`unexpected: ${e.message}`);
  }

  return new Response(JSON.stringify({
    success: true,
    timestamp: now.toISOString(),
    ...results,
  }), {
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
