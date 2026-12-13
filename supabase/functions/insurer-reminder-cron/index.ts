// ─────────────────────────────────────────────────────────────────────────────
// insurer-reminder-cron — Scheduled edge function that runs every 4 hours.
//
// Sends reminder emails to insurers who haven't acted on review tokens:
//   - 24h after creation: first reminder (if reminder_count = 0)
//   - 72h after creation: second reminder (if reminder_count = 1)
//   - 120h after creation: final reminder + admin notification (if reminder_count = 2)
//
// v2.31.0 "terbit dulu, lalu bayar": polis yang sudah terbit tetapi premi
// belum lunas diingatkan 3 hari dan 1 hari sebelum batas bayar, lalu
// dibatalkan otomatis saat batas bayar lewat (cancel_reason UNPAID_PREMIUM).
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
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';
import { planPaymentCron, paymentReminderMessage, paymentExpiredMessage } from '../_shared/orderPayment.ts';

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
    payment_reminders: 0,
    unpaid_cancelled: 0,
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
        .select('id, order_number, client_name, product_name, total_premium, insurer_id, insurer_name')
        .in('id', orderIds);
      const orderMap: Record<string, any> = {};
      for (const o of (orders ?? [])) orderMap[o.id] = o;

      // Fetch insurer emails & WhatsApp/PIC phones for multi-channel SLA follow-up
      const insurerIds = [...new Set((orders ?? []).map((o: any) => o.insurer_id).filter(Boolean))];
      const { data: insurers } = await db.from('sp_insurers')
        .select('id, name, pic_name, pic_email, admin_email, pic_phone, contact_whatsapp')
        .in('id', insurerIds);
      const insurerMap: Record<string, any> = {};
      for (const ins of (insurers ?? [])) insurerMap[ins.id] = ins;

      for (const tk of pendingTokens) {
        const order = orderMap[tk.order_id];
        if (!order) continue;
        const insurer = insurerMap[order.insurer_id];
        if (!insurer) continue;
        const email = insurer.pic_email || insurer.admin_email;
        const waPhone = insurer.contact_whatsapp || insurer.pic_phone;
        if (!email && !waPhone) continue;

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
        if (email && RESEND_KEY && tk.review_url) {
          // v2.11.0: isi dari katalog Email CRM (`insurer-reminder`).
          void sendCatalogEmail({
            db, resendKey: RESEND_KEY, key: 'insurer-reminder', to: email,
            vars: {
              nama_pic: String(insurer.pic_name || insurer.name || 'Tim Penanggung'),
              no_order: String(order.order_number ?? ''),
              nasabah: String(order.client_name ?? ''),
              premi: premiumFmt,
              urutan: String(reminderCount + 1),
              tahap: reminderStage,
              review_url: String(tk.review_url),
              portal_url: 'https://myinsurepath.com/insurerapp',
              berlaku_sampai: new Date(tk.expires_at).toLocaleDateString('id-ID'),
            },
            idempotencyKey: `reminder:${tk.id}:${reminderCount + 1}`,
          });
        }

        // Operations Orchestrator Phase 1: automated WhatsApp SLA follow-up to Insurer PIC
        if (waPhone) {
          dispatchAutomatedWhatsApp({
            phone: String(waPhone),
            contact_name: String(insurer.pic_name || insurer.name || 'PIC Asuransi'),
            event_type: 'INSURER_FOLLOWUP',
            template_params: [
              String(insurer.name ?? 'Mitra Asuransi'),
              String(order.order_number ?? order.id),
              String(order.client_name ?? 'Nasabah'),
            ],
            message: `⏰ *Follow-Up SLA SurePath (${reminderCount + 1}/3)*\n\nHalo tim *${insurer.name ?? 'Asuransi'}*, pengajuan polis berikut masih menunggu persetujuan underwriting (${reminderStage}):\n• No. Order: *${order.order_number ?? order.id}*\n• Nasabah: ${order.client_name ?? '-'}\n• Premi: ${premiumFmt}${tk.review_url ? `\n\nLink review langsung:\n${tk.review_url}` : ''}\n\nTerima kasih — Tim Operasi SurePath`,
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
      .select('id, order_number, client_name, client_phone, agent_id, insurer_decision_notes, reviewed_at')
      .eq('status', 'UNDER_REVIEW')
      .eq('insurer_decision', 'REQUEST_INFO')
      .lt('reviewed_at', fortyEightHoursAgo);

    if (odErr) {
      results.errors.push(`overdue query: ${odErr.message}`);
    }

    if (overdueOrders && overdueOrders.length > 0) {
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
            metadata: { order_id: order.id, reminder: true },
          });
          results.customer_notifications++;
        }

        if (order.client_phone) {
          dispatchAutomatedWhatsApp({
            phone: String(order.client_phone),
            contact_name: String(order.client_name ?? 'Nasabah SurePath'),
            event_type: 'ORDER_REJECTED',
            message: `📌 *Kelengkapan Data Pengajuan Polis*\n\nHalo ${order.client_name ?? 'Nasabah'}, pihak asuransi meminta kelengkapan data untuk order *${order.order_number ?? order.id}*.\nCatatan: ${order.insurer_decision_notes ?? 'Mohon cek aplikasi SurePath atau hubungi agen Anda.'}\n\nPT Ruang Proteksi Indonesia`,
          });
        }
      }
    }

    // ── 3. Tagihan premi setelah polis terbit (v2.31.0) ─────────────────────
    const { data: unpaidIssued, error: upErr } = await db.from('sp_policy_orders')
      .select('id, order_number, status, payment_status, payment_due_at, payment_reminder_count, total_premium, deleted_at, agent_id, client_id, client_name, client_phone, insurer_id')
      .eq('status', 'ISSUED')
      .eq('payment_status', 'UNPAID')
      .is('deleted_at', null)
      .not('payment_due_at', 'is', null)
      .lte('payment_due_at', new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString())
      .order('payment_due_at', { ascending: true })
      .limit(500);
    if (upErr) results.errors.push(`unpaid query: ${upErr.message}`);

    for (const order of unpaidIssued ?? []) {
      const plan = planPaymentCron(order, now);
      if (plan.kind === 'none') continue;

      const recipients = [...new Set([order.agent_id, order.client_id].filter(Boolean))] as string[];

      if (plan.kind === 'remind') {
        // Klaim berbasis hitungan pengingat supaya dua run yang tumpang tindih
        // tidak mengirim dua kali.
        const { data: claimed } = await db.from('sp_policy_orders')
          .update({ payment_reminder_count: plan.nextReminderCount, updated_at: now.toISOString() })
          .eq('id', order.id)
          .eq('payment_reminder_count', order.payment_reminder_count ?? 0)
          .eq('payment_status', 'UNPAID')
          .select('id')
          .maybeSingle();
        if (!claimed) continue;

        for (const recipient of recipients) {
          const isAgent = recipient === order.agent_id;
          await db.from('sp_notifications').insert({
            agent_id: recipient,
            type: 'SYSTEM',
            title: plan.daysLeft <= 1 ? 'Premi jatuh tempo besok' : `Premi jatuh tempo ${plan.daysLeft} hari lagi`,
            body: paymentReminderMessage(order, plan.daysLeft, isAgent ? 'agent' : 'client'),
            read: false,
            metadata: { order_id: order.id, link: isAgent ? `policy:order:${order.id}` : `history:order:${order.id}` },
          }).then(() => {}, () => {});
        }
        if (order.client_phone) {
          dispatchAutomatedWhatsApp({
            phone: String(order.client_phone),
            contact_name: String(order.client_name ?? 'Nasabah SurePath'),
            event_type: 'PAYMENT_REMINDER',
            message: paymentReminderMessage(order, plan.daysLeft, 'client'),
          });
        }
        if (order.agent_id && order.agent_id !== order.client_id) {
          const { data: ag } = await db.from('sp_users').select('name, phone').eq('id', order.agent_id).maybeSingle();
          if (ag?.phone && ag.phone !== order.client_phone) {
            dispatchAutomatedWhatsApp({
              phone: String(ag.phone),
              contact_name: String(ag.name ?? 'Mitra SurePath'),
              event_type: 'PAYMENT_REMINDER',
              message: paymentReminderMessage(order, plan.daysLeft, 'agent'),
            });
          }
        }
        results.payment_reminders++;
        continue;
      }

      // plan.kind === 'expire' — batalkan hanya bila masih terbit dan belum lunas.
      const { data: cancelled } = await db.from('sp_policy_orders')
        .update({ status: 'CANCELLED', cancel_reason: 'UNPAID_PREMIUM', updated_at: now.toISOString() })
        .eq('id', order.id)
        .eq('status', 'ISSUED')
        .eq('payment_status', 'UNPAID')
        .select('id')
        .maybeSingle();
      if (!cancelled) continue;

      await db.from('sp_payments')
        .update({ status: 'EXPIRED', updated_at: now.toISOString() })
        .eq('order_id', order.id)
        .in('status', ['PENDING', 'INVOICED']);

      for (const recipient of recipients) {
        const isAgent = recipient === order.agent_id;
        await db.from('sp_notifications').insert({
          agent_id: recipient,
          type: 'SYSTEM',
          title: 'Polis dibatalkan: premi belum dibayar',
          body: paymentExpiredMessage(order, isAgent ? 'agent' : 'client'),
          read: false,
          metadata: { order_id: order.id, status: 'CANCELLED', link: isAgent ? `policy:order:${order.id}` : `history:order:${order.id}` },
        }).then(() => {}, () => {});
      }
      if (order.client_phone) {
        dispatchAutomatedWhatsApp({
          phone: String(order.client_phone),
          contact_name: String(order.client_name ?? 'Nasabah SurePath'),
          event_type: 'ORDER_REJECTED',
          message: paymentExpiredMessage(order, 'client'),
        });
      }
      await db.from('sp_admin_notifications').insert({
        type: 'POLICY_CANCELLED_UNPAID',
        title: `Polis dibatalkan: premi tidak dibayar – ${order.order_number ?? ''}`,
        body: `Batas bayar lewat tanpa pelunasan. Kabari penanggung bahwa polis ${order.order_number ?? ''} batal.`,
        order_id: order.id,
        metadata: { payment_due_at: order.payment_due_at, insurer_id: order.insurer_id },
        read: false,
      }).then(() => {}, () => {});
      if (order.insurer_id) {
        await db.from('sp_insurer_activity_log').insert({
          insurer_id: order.insurer_id,
          order_id: order.id,
          action: 'POLICY_CANCELLED_UNPAID',
          details: { order_number: order.order_number, payment_due_at: order.payment_due_at },
        }).then(() => {}, () => {});
      }
      results.unpaid_cancelled++;
    }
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
