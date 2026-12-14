// ─────────────────────────────────────────────────────────────────────────────
// renewal-reminder-cron — Automated Policy Renewal Engine (Operations Autopilot)
//
// Scheduled edge function (recommended: daily at 08:00 WIB / `0 1 * * *` UTC).
// Scans `ISSUED` policies in `sp_policy_orders` expiring within 30 days and
// triggers milestone renewal outreach at:
//   - H-30 (15..30 days before expiry): early renewal planning
//   - H-14 (8..14 days before expiry):  second follow-up
//   - H-7  (0..7 days before expiry):   urgent pre-lapse warning
//
// For each policy reaching a new milestone (deduplicated per order_id + stage):
//   1. Dispatches automated WhatsApp (`RENEWAL_REMINDER`) to Customer (`client_phone`)
//   2. Dispatches automated WhatsApp (`RENEWAL_REMINDER`) to Agent (`sp_users.phone`)
//   3. Inserts an in-app `RENEWAL_ALERT` notification (`sp_notifications`)
//
// Auth: requires `x-cron-secret` header matching `CRON_SECRET` in constant time.
// Fail-closed: missing secret or mismatch returns 401.
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';
import { dispatchAutomatedEmail, firstName } from '../_shared/emailNotify.ts';

type RenewalStage = 'H-30' | 'H-14' | 'H-7';

function resolveRenewalStage(daysLeft: number): RenewalStage | null {
  if (daysLeft < 0 || daysLeft > 30) return null;
  if (daysLeft <= 7) return 'H-7';
  if (daysLeft <= 14) return 'H-14';
  return 'H-30';
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDateID(isoDate: string): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const providedSecret = req.headers.get('x-cron-secret') ?? '';
  const secretOk = cronSecret !== '' && await timingSafeEqualStr(providedSecret, cronSecret);
  if (!secretOk) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const db = createClient(SUPABASE_URL, SERVICE_KEY);
  const now = new Date();
  const startOfTodayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const thirtyDaysOut = new Date(startOfTodayUtc.getTime() + 30 * 24 * 60 * 60 * 1000);
  const todayDate = toIsoDate(startOfTodayUtc);
  const horizonDate = toIsoDate(thirtyDaysOut);

  const results = {
    scanned: 0,
    skipped_duplicate: 0,
    agent_notifications: 0,
    customer_wa_sent: 0,
    agent_wa_sent: 0,
    stages: { 'H-30': 0, 'H-14': 0, 'H-7': 0 } as Record<RenewalStage, number>,
    errors: [] as string[],
  };

  try {
    const { data: expiringOrders, error: orderErr } = await db
      .from('sp_policy_orders')
      .select('id, order_number, policy_number, product_name, client_name, client_phone, client_email, agent_id, insurer_name, end_date, total_premium')
      .eq('status', 'ISSUED')
      .gte('end_date', todayDate)
      .lte('end_date', horizonDate)
      .order('end_date', { ascending: true })
      .limit(500);

    if (orderErr) {
      results.errors.push(`order query: ${orderErr.message}`);
    }

    const orders = expiringOrders ?? [];
    results.scanned = orders.length;

    if (orders.length > 0) {
      const agentIds = [...new Set(orders.map((o: any) => o.agent_id).filter(Boolean))];
      const agentMap: Record<string, { id: string; name?: string | null; phone?: string | null }> = {};
      if (agentIds.length > 0) {
        const { data: agents } = await db
          .from('sp_users')
          .select('id, name, phone')
          .in('id', agentIds);
        for (const a of (agents ?? [])) agentMap[a.id] = a;
      }

      for (const order of orders) {
        if (!order.end_date) continue;
        const endDateMs = Date.parse(`${String(order.end_date).slice(0, 10)}T00:00:00Z`);
        if (Number.isNaN(endDateMs)) continue;

        const daysLeft = Math.ceil((endDateMs - startOfTodayUtc.getTime()) / (24 * 60 * 60 * 1000));
        const stage = resolveRenewalStage(daysLeft);
        if (!stage) continue;

        // Deduplicate per (order_id, renewal_stage)
        if (order.agent_id) {
          const { data: existing } = await db
            .from('sp_notifications')
            .select('id')
            .eq('agent_id', order.agent_id)
            .eq('type', 'RENEWAL_ALERT')
            .eq('metadata->>order_id', order.id)
            .eq('metadata->>renewal_stage', stage)
            .limit(1);
          if (existing && existing.length > 0) {
            results.skipped_duplicate++;
            continue;
          }
        } else {
          const { data: existingAdmin } = await db
            .from('sp_admin_notifications')
            .select('id')
            .eq('type', 'RENEWAL_ALERT')
            .eq('metadata->>order_id', order.id)
            .eq('metadata->>renewal_stage', stage)
            .limit(1);
          if (existingAdmin && existingAdmin.length > 0) {
            results.skipped_duplicate++;
            continue;
          }
        }

        const policyRef = String(order.policy_number || order.order_number || order.id);
        const expiryFmt = formatDateID(String(order.end_date));
        const urgencyIcon = stage === 'H-7' ? '🚨' : stage === 'H-14' ? '⏰' : '🛡️';
        const urgencyText = stage === 'H-7'
          ? `akan segera berakhir dalam *${daysLeft} hari*`
          : `akan berakhir dalam *${daysLeft} hari*`;

        // 1. In-app notification (also serves as deduplication record)
        if (order.agent_id) {
          await db.from('sp_notifications').insert({
            agent_id: order.agent_id,
            type: 'RENEWAL_ALERT',
            title: `${urgencyIcon} Renewal ${stage}: ${order.client_name ?? 'Nasabah'}`,
            body: `Polis ${policyRef} (${order.product_name ?? 'Asuransi'}) berakhir pada ${expiryFmt} (${daysLeft} hari lagi). Hubungi nasabah untuk perpanjangan & amankan komisi renewal Anda.`,
            read: false,
            metadata: {
              order_id: order.id,
              policy_number: policyRef,
              renewal_stage: stage,
              days_left: daysLeft,
              end_date: order.end_date,
              link: 'policies',
            },
          });
          results.agent_notifications++;
        } else {
          await db.from('sp_admin_notifications').insert({
            type: 'RENEWAL_ALERT',
            title: `Renewal ${stage} (Direct): ${order.client_name ?? 'Nasabah'}`,
            body: `Polis direct ${policyRef} berakhir pada ${expiryFmt} (${daysLeft} hari lagi).`,
            order_id: order.id,
            read: false,
            metadata: {
              order_id: order.id,
              policy_number: policyRef,
              renewal_stage: stage,
              days_left: daysLeft,
              end_date: order.end_date,
            },
          });
        }

        // 2. Automated WhatsApp to Customer
        if (order.client_phone) {
          dispatchAutomatedWhatsApp({
            phone: String(order.client_phone),
            contact_name: String(order.client_name ?? 'Nasabah SurePath'),
            event_type: 'RENEWAL_REMINDER',
            template_params: [
              String(order.client_name ?? 'Nasabah'),
              policyRef,
              expiryFmt,
            ],
            message: `${urgencyIcon} *Pengingat Perpanjangan Polis (${stage})*\n\nHalo ${order.client_name ?? 'Nasabah'}, perlindungan polis Anda ${urgencyText}:\n• No. Polis: *${policyRef}*\n• Produk: ${order.product_name ?? 'Asuransi SurePath'}\n• Penanggung: ${order.insurer_name ?? 'Mitra SurePath'}\n• Jatuh Tempo: *${expiryFmt}*\n\nPerpanjang sebelum jatuh tempo agar perlindungan tetap aktif tanpa jeda. Balas pesan ini atau hubungi agen SurePath Anda untuk penawaran renewal terbaik.\n\nPT Ruang Proteksi Indonesia`,
          });
          results.customer_wa_sent++;
        }

        // 2b. v2.11.0 Email CRM: pengingat perpanjangan lewat email (dapat diatur admin).
        if (order.client_email) {
          dispatchAutomatedEmail({
            key: 'renewal-reminder', to: String(order.client_email),
            vars: {
              nama: firstName(order.client_name), no_polis: policyRef,
              produk: order.product_name ?? 'Asuransi SurePath', penanggung: order.insurer_name ?? 'Mitra SurePath',
              jatuh_tempo: expiryFmt, app_url: 'https://myinsurepath.com',
            },
            idempotencyKey: `renewal:${order.id}:${stage}`,
          });
        }

        // 3. Automated WhatsApp to Agent
        const agent = order.agent_id ? agentMap[order.agent_id] : undefined;
        if (agent?.phone) {
          dispatchAutomatedWhatsApp({
            phone: String(agent.phone),
            contact_name: String(agent.name ?? 'Agen SurePath'),
            event_type: 'RENEWAL_REMINDER',
            template_params: [
              String(agent.name ?? 'Partner'),
              String(order.client_name ?? 'Nasabah'),
              expiryFmt,
            ],
            message: `${urgencyIcon} *Reminder Renewal Agen (${stage})*\n\nHalo ${agent.name ?? 'Partner'}, polis nasabah Anda berikut ${urgencyText}:\n• Nasabah: *${order.client_name ?? '-'}*\n• No. Polis: *${policyRef}*\n• Produk: ${order.product_name ?? '-'}\n• Jatuh Tempo: *${expiryFmt}*\n\nYuk segera follow-up nasabah via SurePath Agent App untuk perpanjangan & raih komisi renewal!\n\nTim SurePath`,
          });
          results.agent_wa_sent++;
        }

        results.stages[stage]++;
      }
    }
  } catch (e: unknown) {
    results.errors.push(`unexpected: ${String((e as Error)?.message ?? e)}`);
  }

  return new Response(JSON.stringify({
    success: true,
    timestamp: now.toISOString(),
    window: { from: todayDate, to: horizonDate },
    ...results,
  }), {
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
