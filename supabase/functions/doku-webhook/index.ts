
import { createClient } from 'npm:@supabase/supabase-js@2';
import { logB2BActivity } from '../_shared/b2bActivityLog.ts';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';
import { trailHeaders } from '../_shared/trail.ts';
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';
import { dispatchPaymentEmails, dispatchInsurerReviewEmail } from '../_shared/emailNotify.ts';

// ─── Doku Webhook ─────────────────────────────────────────────────────────────
//
// Server-to-server: called by DOKU payment gateway notification (no browser
// CORS needed). Replaces xendit-webhook.
//
// Doku sends HTTP notifications when payment status changes. The notification
// includes a signature in headers that must be verified using the merchant
// secret key.
//
// Headers:
//   X-PARTNER-ID: merchant partner ID
//   X-SIGNATURE: HMAC-SHA512 signature
//   X-TIMESTAMP: client timestamp
//
// Body: JSON with transaction details including referenceNo, status, amount, etc.
// ─────────────────────────────────────────────────────────────────────────────

async function sha256Hex(data: string): Promise<string> {
  const buf = new TextEncoder().encode(data);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha512Hex(key: string, data: string): Promise<string> {
  const keyBuf = new TextEncoder().encode(key);
  const dataBuf = new TextEncoder().encode(data);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuf,
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, dataBuf);
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const CORS = { 'Content-Type': 'application/json' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  let paymentClaimed = false;

  try {
    const SUPABASE_URL          = Deno.env.get('SUPABASE_URL')          ?? '';
    const SUPABASE_SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const supabaseConfig = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { global: { headers: trailHeaders({ source: 'fn:doku-webhook' }) } });

    // Read secrets from Vault (fall back to env vars for local dev)
    let DOKU_WEBHOOK_TOKEN = Deno.env.get('DOKU_WEBHOOK_TOKEN') ?? '';
    let APP_URL = Deno.env.get('APP_URL') ?? '';
    let DOKU_PARTNER_ID = Deno.env.get('DOKU_PARTNER_ID') ?? '';
    if (!DOKU_WEBHOOK_TOKEN || !APP_URL || !DOKU_PARTNER_ID) {
      const [wt, au, pi] = await Promise.all([
        supabaseConfig.rpc('get_app_secret', { secret_name: 'DOKU_WEBHOOK_TOKEN' }),
        supabaseConfig.rpc('get_app_secret', { secret_name: 'APP_URL' }),
        supabaseConfig.rpc('get_app_secret', { secret_name: 'DOKU_PARTNER_ID' }),
      ]);
      if (!DOKU_WEBHOOK_TOKEN) DOKU_WEBHOOK_TOKEN = wt.data ?? '';
      if (!APP_URL) APP_URL = au.data ?? 'https://myinsurepath.com';
      if (!DOKU_PARTNER_ID) DOKU_PARTNER_ID = pi.data ?? '';
    }

    // Verify Doku callback signature — fail-closed
    const callbackSignature = req.headers.get('x-signature') ?? '';
    const callbackPartnerId = req.headers.get('x-partner-id') ?? '';
    const callbackTimestamp = req.headers.get('x-timestamp') ?? '';

    if (!DOKU_WEBHOOK_TOKEN) {
      console.error('DOKU_WEBHOOK_TOKEN not set — rejecting webhook');
      return new Response('Server misconfiguration', { status: 500, headers: CORS });
    }
    if (callbackPartnerId !== DOKU_PARTNER_ID) {
      console.warn('Invalid webhook partner ID');
      return new Response('Unauthorized', { status: 401, headers: CORS });
    }

    const rawBody = await req.text();
    // Verify HMAC signature: SHA-512(clientSecret, stringToSign)
    const endpointUrl = new URL(req.url).pathname;
    const bodyHash = await sha256Hex(rawBody);
    const stringToSign = `POST:${endpointUrl}:${DOKU_PARTNER_ID}:${DOKU_WEBHOOK_TOKEN}:${callbackTimestamp}:${bodyHash}`;
    const expectedSig = await hmacSha512Hex(DOKU_WEBHOOK_TOKEN, stringToSign);

    if (!(await timingSafeEqualStr(callbackSignature, expectedSig))) {
      console.warn('Invalid webhook signature');
      return new Response('Unauthorized', { status: 401, headers: CORS });
    }

    const payload = JSON.parse(rawBody);
    console.log('Doku webhook:', {
      referenceNo: payload?.referenceNo ?? payload?.partnerReferenceNo,
      status: payload?.status,
      paidAmount: payload?.paidAmount ?? payload?.amount,
    });

    const external_id   = payload?.referenceNo ?? payload?.partnerReferenceNo ?? payload?.externalId;
    const status        = typeof payload?.status === 'string' ? payload.status.toUpperCase() : 'PENDING';
    const paidAmount    = payload?.paidAmount ?? payload?.amount ?? null;
    // Audit 2026-12-13: DOKU SNAP sends amounts as { value: "10000.00", currency }.
    // Number(object) is NaN and NaN never exceeded the mismatch tolerance, so an
    // unreadable amount used to count as fully paid. Parse every shape, and
    // treat anything unreadable as a mismatch for manual review.
    const parsePaid = (v: unknown): number => {
      const raw = v && typeof v === 'object' ? (v as Record<string, unknown>).value : v;
      if (raw == null || raw === '') return NaN;
      return Number(String(raw).replace(/,/g, ''));
    };
    const paymentMethod = payload?.paymentMethod ?? payload?.paymentChannel ?? null;
    const paidAt        = payload?.paidAt ?? payload?.transactionDate ?? null;

    if (!external_id) {
      return new Response('Missing referenceNo', { status: 400, headers: CORS });
    }

    const supabase = supabaseConfig;

    const { data: existingPayment } = await supabase
      .from('sp_payments')
      .select('id, status, order_id, batch_id')
      .eq('external_id', external_id)
      .maybeSingle();

    if (existingPayment?.status === 'PAID') {
      console.log(`Webhook replay for ${external_id} — already PAID, skipping commission credit`);
      return new Response('ok', { status: 200, headers: CORS });
    }

    const { data: payment, error: payErr } = await supabase
      .from('sp_payments')
      .update({
        status:          status,
        payment_method:  paymentMethod ?? null,
        payment_channel: paymentMethod ?? null,
        // Kolomnya angka: nominal berbentuk { value, currency } dibaca dulu.
        paid_amount:     Number.isFinite(parsePaid(paidAmount)) ? parsePaid(paidAmount) : null,
        paid_at:         paidAt ? new Date(paidAt).toISOString() : null,
        payer_email:     null,
        xendit_payload:  { external_id, status, paymentMethod, paidAmount, paidAt },
        updated_at:      new Date().toISOString(),
      })
      .eq('external_id', external_id)
      .neq('status', 'PAID')
      .select('order_id, batch_id, amount')
      .maybeSingle();

    if (payErr) {
      console.error('Payment update failed:', payErr.code ?? 'unknown');
      return new Response('Retry later', { status: 500, headers: CORS });
    }
    if (!payment) {
      return new Response('ok', { status: 200, headers: CORS });
    }
    paymentClaimed = true;

    if (status === 'PAID' && payment.order_id) {
      const { data: order } = await supabase
        .from('sp_policy_orders')
        .select('status, agent_id, insurer_id, ai_score, ai_verdict, order_number, client_name, client_phone, client_email, product_name, product_code, total_premium, insurer_name, commission_amount, commission_rate, coin_reward')
        .eq('id', payment.order_id)
        .single();

      const expectedAmount = Number(order?.total_premium ?? 0);
      const actualPaid = parsePaid(paidAmount);
      const amountMismatch = order && (!Number.isFinite(actualPaid) || Math.abs(actualPaid - expectedAmount) > 100);

      if (amountMismatch) {
        console.error(`Amount mismatch for order ${payment.order_id}: expected ${expectedAmount}, paid ${actualPaid}`);
        await supabase
          .from('sp_payments')
          .update({ status: 'AMOUNT_MISMATCH', updated_at: new Date().toISOString() })
          .eq('external_id', external_id);

        await supabase.from('sp_admin_notifications').insert({
          type:     'PAYMENT_AMOUNT_MISMATCH',
          title:    `Mismatch Pembayaran – ${order?.order_number ?? ''}`,
          body:     `Dibayar Rp ${actualPaid.toLocaleString('id-ID')}, seharusnya Rp ${expectedAmount.toLocaleString('id-ID')}. Order memerlukan review manual.`,
          order_id: payment.order_id,
          metadata: { expected: expectedAmount, paid: actualPaid },
          read:     false,
        });

        return new Response('ok', { status: 200, headers: CORS });
      }

      const { data: claimedOrder, error: claimOrderErr } = await supabase
        .from('sp_policy_orders')
        .update({ status: 'UNDER_REVIEW', updated_at: new Date().toISOString() })
        .eq('id', payment.order_id)
        .eq('status', 'SUBMITTED')
      .select('id')
      .maybeSingle();
      if (claimOrderErr) throw claimOrderErr;
      if (!claimedOrder) {
        await supabase.from('sp_admin_notifications').insert({
          type: 'PAYMENT_ON_NON_SUBMITTED_ORDER',
          title: `Pembayaran masuk untuk order berstatus ${order?.status ?? 'UNKNOWN'} – ${order?.order_number ?? ''}`,
          body: `Invoice ${external_id} dibayar Rp ${actualPaid.toLocaleString('id-ID')}, tetapi order sudah tidak berstatus SUBMITTED. Komisi tidak dikreditkan otomatis; perlu refund atau rekonsiliasi manual.`,
          order_id: payment.order_id,
          metadata: { external_id, order_status: order?.status ?? null, paid_amount: actualPaid },
          read: false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }

      if (order) {
        const { data: existingToken } = await supabase
          .from('sp_review_tokens')
          .select('token, review_url')
          .eq('order_id', payment.order_id)
          .is('insurer_action', null)
          .is('actioned_at', null)
          .gt('expires_at', new Date().toISOString())
          .limit(1)
          .maybeSingle();

        let reviewUrl = existingToken?.review_url;

        if (!existingToken) {
          const { data: newToken } = await supabase
            .from('sp_review_tokens')
            .insert({
              order_id:   payment.order_id,
              expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            })
            .select('token')
            .single();

          if (newToken) {
            reviewUrl = `${APP_URL}/review/${(newToken as any).token}`;
            await supabase
              .from('sp_review_tokens')
              .update({ review_url: reviewUrl })
              .eq('token', (newToken as any).token);
          }
        }

        // Pengajuan baru butuh approval → PIC penanggung yang dipilih langsung diemail.
        dispatchInsurerReviewEmail({ orderId: String(payment.order_id), reviewUrl });

        await supabase.from('sp_admin_notifications').insert({
          type:       'PAYMENT_CONFIRMED',
          title:      `Pembayaran Diterima – ${order.order_number ?? ''}`,
          body:       `Premi ${order.product_name} untuk ${order.client_name} telah dibayar. Order masuk antrean review.`,
          order_id:   payment.order_id,
          review_url: reviewUrl ?? null,
          metadata:   { amount: paidAmount, payment_method: paymentMethod, insurer_name: order.insurer_name },
          read: false,
        });

        if (order.agent_id) {
          await supabase.from('sp_notifications').insert({
            agent_id: order.agent_id,
            type:     'SYSTEM',
            title:    `Pembayaran Diterima – ${order.order_number ?? ''}`,
            body:     `Premi ${order.product_name ?? 'asuransi'} untuk ${order.client_name ?? ''} telah dibayar. Order sedang dalam review.`,
            metadata: { link: 'quotes', order_id: payment.order_id, review_url: reviewUrl ?? null },
            read:     false,
          });
        }

        const paidFmt = `Rp ${actualPaid.toLocaleString('id-ID')}`;

        // v2.11.0 Email CRM: tanda terima ke nasabah + kabar ke agen (dapat diatur admin).
        dispatchPaymentEmails({
          orderId: String(payment.order_id), orderNumber: order.order_number, clientName: order.client_name,
          clientEmail: order.client_email, productName: order.product_name, agentId: order.agent_id,
          amount: actualPaid,
        });

        // Operations Autopilot Phase 2 — (1) Automated WA to Agent
        if (order.agent_id) {
          const { data: agentUser } = await supabase
            .from('sp_users')
            .select('name, phone')
            .eq('id', order.agent_id)
            .single();

          if (agentUser?.phone) {
            dispatchAutomatedWhatsApp({
              phone: String(agentUser.phone),
              contact_name: String(agentUser.name ?? 'Mitra SurePath'),
              event_type: 'PAYMENT_CONFIRMED',
              template_params: [String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah'), paidFmt],
              message: `✅ *Pembayaran Lunas — ${order.order_number ?? ''}*\n\nPremi ${order.product_name ?? 'asuransi'} atas nama *${order.client_name ?? 'Nasabah'}* senilai *${paidFmt}* telah diterima.\nPaket underwriting sedang diteruskan ke penanggung.\n\nPT Ruang Proteksi Indonesia`,
            });
          }
        }

        // Operations Autopilot Phase 2 — (2) Automated WA receipt to Customer
        if (order.client_phone) {
          dispatchAutomatedWhatsApp({
            phone: String(order.client_phone),
            contact_name: String(order.client_name ?? 'Nasabah SurePath'),
            event_type: 'PAYMENT_CONFIRMED',
            template_params: [String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah'), paidFmt],
            message: `🛡️ *Pembayaran Premi Diterima!*\n\nHalo ${order.client_name ?? 'Nasabah'}, pembayaran premi ${order.product_name ?? 'asuransi'} (*${order.order_number ?? ''}*) sebesar *${paidFmt}* telah kami terima.\nTim kami & pihak asuransi sedang memproses penerbitan e-Polis Anda.\n\nPT Ruang Proteksi Indonesia`,
          });
        }

        // Operations Autopilot Phase 2 — (3) Auto-Route clean paid orders directly to Insurer PIC via WA
        const aiClean = order.ai_score == null || (Number(order.ai_score) >= 80 && order.ai_verdict !== 'REJECTED');
        if (aiClean && order.insurer_id && reviewUrl) {
          const { data: insurerRow } = await supabase
            .from('sp_insurers')
            .select('name, pic_name, pic_phone, contact_whatsapp')
            .eq('id', order.insurer_id)
            .maybeSingle();

          const insurerWa = insurerRow?.contact_whatsapp || insurerRow?.pic_phone;
          if (insurerWa) {
            dispatchAutomatedWhatsApp({
              phone: String(insurerWa),
              contact_name: String(insurerRow?.pic_name || insurerRow?.name || 'PIC Asuransi'),
              event_type: 'INSURER_FOLLOWUP',
              template_params: [String(insurerRow?.name ?? order.insurer_name ?? 'Asuransi'), String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah')],
              message: `📋 *Pengajuan Polis Lunas Siap Review — SurePath*\n\nHalo tim *${insurerRow?.name ?? order.insurer_name ?? 'Asuransi'}*, order baru telah lunas & lolos verifikasi awal:\n• No. Order: *${order.order_number ?? ''}*\n• Produk: ${order.product_name ?? '-'}\n• Nasabah: ${order.client_name ?? '-'}\n• Premi Lunas: *${paidFmt}*${order.ai_score != null ? `\n• Skor Pathy AI: *${order.ai_score}/100*` : ''}\n\nLink review & terbitkan polis:\n${reviewUrl}\n\nPT Ruang Proteksi Indonesia`,
            });
            await supabase.from('sp_insurer_activity_log').insert({
              insurer_id: order.insurer_id,
              order_id: payment.order_id,
              action: 'AUTO_DISPATCHED_AFTER_PAYMENT',
              details: { order_number: order.order_number, paid_amount: actualPaid, ai_score: order.ai_score ?? null },
            }).then(() => {}, () => {});
          }
        }

        if (order.agent_id) {
          const orderDetails = order;

          // v2.22.1 — komisi hanya untuk penjual ber-role AGENT. Order nasabah
          // menyimpan id nasabah di agent_id sebagai pemilik order; itu bukan
          // agen dan tidak pernah dibayar komisi, walau order lama mencatatnya.
          const { data: sellerRow } = await supabase
            .from('sp_users').select('role').eq('id', order.agent_id).maybeSingle();
          const sellerIsAgent = sellerRow?.role === 'AGENT';
          if (sellerIsAgent && orderDetails?.commission_amount && orderDetails.commission_amount > 0) {
            const maxCommission = Math.round(actualPaid * 0.30);
            const safeCommissionAmount = Math.min(Math.round(Number(orderDetails.commission_amount)), maxCommission);
            if (safeCommissionAmount > 0) {
              const { data: agentRow } = await supabase
                .from('sp_users')
                .select('upline_id, tier')
                .eq('id', order.agent_id)
                .single();

              const { data: tierRows } = await supabase
                .from('sp_agent_tiers')
                .select('code, coin_bonus_rate, l1_override_rate, l2_override_rate, is_default');
              const TIER_CFG: Record<string, { coinBonusRate: number; l1OverrideRate: number; l2OverrideRate: number }> = {};
              let defaultCode = 'STANDARD';
              for (const r of (tierRows ?? []) as any[]) {
                TIER_CFG[r.code] = { coinBonusRate: Number(r.coin_bonus_rate ?? 0), l1OverrideRate: Number(r.l1_override_rate ?? 0), l2OverrideRate: Number(r.l2_override_rate ?? 0) };
                if (r.is_default) defaultCode = r.code;
              }
              const STANDARD_CFG = TIER_CFG[defaultCode] ?? { coinBonusRate: 0, l1OverrideRate: 0.02, l2OverrideRate: 0 };

              await supabase.rpc('credit_agent_wallet', {
                p_agent_id:       order.agent_id,
                p_amount:         safeCommissionAmount,
                p_reference_id:   payment.order_id,
                p_reference_type: 'ORDER',
                p_description:    `Komisi order ${orderDetails.order_number ?? ''} telah dikreditkan`,
              });

              // v2.22.1 — idempoten: bila penerbitan polis sudah membuat baris
              // komisi untuk order ini, baris itu ditandai PAID, bukan dibuat ganda.
              const commRow = {
                agent_id:          order.agent_id,
                order_id:          payment.order_id,
                order_number:      orderDetails.order_number ?? null,
                client_name:       orderDetails.client_name ?? null,
                product_type:      orderDetails.product_code ?? orderDetails.product_name ?? null,
                premium_amount:    orderDetails.total_premium ?? null,
                commission_rate:   orderDetails.commission_rate ?? null,
                commission_amount: safeCommissionAmount,
                status:            'PAID',
                paid_at:           new Date().toISOString(),
                coin_reward:       orderDetails.coin_reward ?? 0,
              };
              const { data: existingComm } = await supabase.from('sp_commissions')
                .select('id').eq('order_id', payment.order_id).neq('status', 'CANCELLED')
                .limit(1).maybeSingle();
              const { error: commErr } = existingComm
                ? await supabase.from('sp_commissions').update({ ...commRow, updated_at: new Date().toISOString() }).eq('id', existingComm.id)
                : await supabase.from('sp_commissions').insert(commRow);
              if (commErr) console.error('Commission ledger insert failed:', commErr.code ?? 'unknown');

              // 2. v2.22.1 — tidak ada lagi bonus koin tier di sini. Koin agen
              //    sudah dihitung dari tarif tier saat order dibuat (coin_reward)
              //    dan diberikan sekali saat polis diterbitkan.

              if (agentRow?.upline_id) {
                const { data: l1Row } = await supabase
                  .from('sp_users')
                  .select('upline_id, tier')
                  .eq('id', agentRow.upline_id)
                  .single();

                const l1TierCfg = l1Row?.tier ? (TIER_CFG[l1Row.tier] ?? STANDARD_CFG) : STANDARD_CFG;
                const l1Override = Math.round(safeCommissionAmount * l1TierCfg.l1OverrideRate);
                if (l1Override > 0) {
                  await supabase.rpc('credit_override_commission', {
                    p_upline_id:    agentRow.upline_id,
                    p_amount:       l1Override,
                    p_reference_id: payment.order_id,
                    p_description:  `Override L1 dari downline – order ${orderDetails.order_number ?? ''}`,
                  });

                  if (l1Row?.upline_id) {
                    const { data: l2Row } = await supabase
                      .from('sp_users')
                      .select('tier')
                      .eq('id', l1Row.upline_id)
                      .single();

                    const l2TierCfg = l2Row?.tier ? (TIER_CFG[l2Row.tier] ?? STANDARD_CFG) : STANDARD_CFG;
                    const l2Override = Math.round(safeCommissionAmount * l2TierCfg.l2OverrideRate);
                    if (l2Override > 0) {
                      await supabase.rpc('credit_override_commission', {
                        p_upline_id:    l1Row.upline_id,
                        p_amount:       l2Override,
                        p_reference_id: payment.order_id,
                        p_description:  `Override L2 dari downline – order ${orderDetails.order_number ?? ''}`,
                      });
                    }
                  }
                }
              }
            }
          }
        }

        if (order?.agent_id) {
          try {
            const { data: customerProfile } = await supabase
              .from('sp_users')
              .select('upline_id, role, name')
              .eq('id', order.agent_id)
              .single();

            if (customerProfile?.upline_id && customerProfile.role === 'CUSTOMER') {
              const { data: existingReward } = await supabase
                .from('sp_referral_rewards')
                .select('id')
                .eq('referrer_id', customerProfile.upline_id)
                .eq('referee_id', order.agent_id)
                .maybeSingle();

              if (!existingReward) {
                await supabase.from('sp_referral_rewards').insert({
                  referrer_id: customerProfile.upline_id,
                  referee_id:  order.agent_id,
                  order_id:    payment.order_id,
                  reward_type: 'DISCOUNT_TOKEN',
                  reward_amount: 25000,
                  reward_recipient: 'REFERRER',
                  status: 'ISSUED',
                  issued_at: new Date().toISOString(),
                  expires_at: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
                  notes: `Referral reward — referrer credit for order ${order.order_number ?? ''}`,
                });

                await supabase.from('sp_referral_rewards').insert({
                  referrer_id: customerProfile.upline_id,
                  referee_id:  order.agent_id,
                  order_id:    payment.order_id,
                  reward_type: 'DISCOUNT_TOKEN',
                  reward_amount: 25000,
                  reward_recipient: 'REFEREE',
                  status: 'ISSUED',
                  issued_at: new Date().toISOString(),
                  expires_at: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
                  notes: `Referral reward — referee credit for order ${order.order_number ?? ''}`,
                });

                await supabase.from('sp_notifications').insert([
                  {
                    agent_id: customerProfile.upline_id,
                    type: 'SYSTEM',
                    title: 'Hadiah Referral Diterima! 🎁',
                    body: 'Temannya telah membeli polis pertama. Kamu mendapat diskon Rp 25.000 untuk perpanjangan polis berikutnya.',
                    metadata: { reward_type: 'referral_referrer' },
                    read: false,
                  },
                  {
                    agent_id: order.agent_id,
                    type: 'SYSTEM',
                    title: 'Bonus Referral Diterima! 🎁',
                    body: 'Selamat! Kamu mendapat diskon Rp 25.000 untuk pembelian polis berikutnya.',
                    metadata: { reward_type: 'referral_referee' },
                    read: false,
                  },
                ]);

                console.log(`Referral reward issued: referrer=${customerProfile.upline_id}, referee=${order.agent_id}`);
              }
            }
          } catch (refErr) {
            console.warn('Referral reward failed (non-blocking):', refErr);
          }
        }
      }
    }

    if (status === 'PAID' && payment.batch_id) {
      const { data: batch } = await supabase
        .from('sp_b2b_batches')
        .select('id, batch_number, client_id, company_name, item_count, total_amount, status')
        .eq('id', payment.batch_id)
        .single();

      const expectedAmount = Number(batch?.total_amount ?? 0);
      const actualPaid = parsePaid(paidAmount);

      if (batch?.status === 'CANCELLED') {
        await supabase.from('sp_admin_notifications').insert({
          type: 'B2B_PAID_AFTER_CANCEL',
          title: `Pembayaran masuk untuk batch yang dibatalkan — ${batch.batch_number ?? ''}`,
          body: `Batch ${batch.batch_number ?? payment.batch_id} sudah dibatalkan tetapi invoice-nya dibayar Rp ${actualPaid.toLocaleString('id-ID')}. Perlu refund atau penerbitan ulang.`,
          metadata: { batch_id: batch.id, amount: actualPaid, doku_invoice_id: payload?.invoiceId ?? null },
          read: false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }
      const amountMismatch = batch && (!Number.isFinite(actualPaid) || Math.abs(actualPaid - expectedAmount) > 100);

      if (amountMismatch) {
        console.error(`Amount mismatch for batch ${payment.batch_id}: expected ${expectedAmount}, paid ${actualPaid}`);
        await supabase.from('sp_admin_notifications').insert({
          type:     'PAYMENT_AMOUNT_MISMATCH',
          title:    `Mismatch Pembayaran Batch B2B – ${batch?.batch_number ?? ''}`,
          body:     `Dibayar Rp ${actualPaid.toLocaleString('id-ID')}, seharusnya Rp ${expectedAmount.toLocaleString('id-ID')}. Batch memerlukan review manual.`,
          metadata: { batch_id: payment.batch_id, expected: expectedAmount, paid: actualPaid },
          read:     false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }

      await supabase
        .from('sp_b2b_batches')
        .update({ status: 'PAID', updated_at: new Date().toISOString() })
        .eq('id', payment.batch_id)
        .in('status', ['SUBMITTED', 'INVOICED']);

      await supabase
        .from('sp_b2b_batch_items')
        .update({ status: 'READY', updated_at: new Date().toISOString() })
        .eq('batch_id', payment.batch_id)
        .eq('status', 'PENDING');

      if (batch) {
        await supabase.from('sp_admin_notifications').insert({
          type:     'B2B_BULK_PAID',
          title:    `Pembayaran Batch B2B Diterima – ${batch.batch_number ?? ''}`,
          body:     `${batch.company_name ?? 'Klien B2B'} telah membayar premi TLO massal untuk ${batch.item_count} unit. Batch siap diterbitkan polisnya.`,
          metadata: { batch_id: batch.id, amount: paidAmount, payment_method: paymentMethod },
          read:     false,
        });

        await supabase.from('sp_notifications').insert({
          agent_id: batch.client_id,
          type:     'B2B_BULK_PAID_CLIENT',
          title:    `Pembayaran diterima — ${batch.batch_number ?? ''}`,
          body:     `Pembayaran Rp ${actualPaid.toLocaleString('id-ID')} untuk ${batch.item_count} unit telah kami terima. Polis akan diterbitkan setelah dokumen dari penanggung kami terima.`,
          metadata: { batch_id: batch.id, amount: actualPaid, payment_method: paymentMethod, link: 'b2b' },
          read:     false,
        });

        // Operations Autopilot Phase 2 — Automated WA confirmation to B2B PIC
        const { data: b2bUser } = await supabase
          .from('sp_users')
          .select('name, phone')
          .eq('id', batch.client_id)
          .maybeSingle();
        if (b2bUser?.phone) {
          dispatchAutomatedWhatsApp({
            phone: String(b2bUser.phone),
            contact_name: String(b2bUser.name ?? batch.company_name ?? 'Klien B2B'),
            event_type: 'PAYMENT_CONFIRMED',
            message: `✅ *Pembayaran Batch B2B Lunas — ${batch.batch_number ?? ''}*\n\nHalo ${batch.company_name ?? 'Mitra B2B'}, pembayaran sebesar *Rp ${actualPaid.toLocaleString('id-ID')}* untuk *${batch.item_count} unit* telah kami terima.\nSeluruh unit siap diterbitkan polisnya oleh penanggung.\n\nPT Ruang Proteksi Indonesia`,
          });
        }

        logB2BActivity(supabase, {
          clientId: batch.client_id,
          batchId: batch.id,
          batchNumber: batch.batch_number,
          actorRole: 'SYSTEM',
          actorEmail: null,
          action: 'bulk_paid',
          summary: `${batch.company_name ?? 'Klien B2B'} melunasi ${batch.batch_number} senilai Rp ${actualPaid.toLocaleString('id-ID')} (${batch.item_count} unit).`,
          detail: { amount: actualPaid, payment_method: paymentMethod, doku_invoice_id: payload?.invoiceId ?? null },
          ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
          userAgent: req.headers.get('user-agent')?.slice(0, 255) ?? null,
        });
      }

      return new Response('ok', { status: 200, headers: CORS });
    }

    if (status === 'EXPIRED' && payment.order_id) {
      const { data: order } = await supabase
        .from('sp_policy_orders')
        .select('agent_id, order_number, product_name, client_name')
        .eq('id', payment.order_id)
        .single();

      if (order?.agent_id) {
        await supabase.from('sp_notifications').insert({
          agent_id: order.agent_id,
          type:     'SYSTEM',
          title:    `Invoice Kadaluarsa – ${order.order_number ?? ''}`,
          body:     `Invoice pembayaran untuk ${order.client_name} telah kadaluarsa. Buat invoice baru jika diperlukan.`,
          metadata: { link: 'quotes', order_id: payment.order_id },
          read:     false,
        });
      }
    }

    if (status === 'EXPIRED' && payment.batch_id) {
      const reverted = await supabase
        .from('sp_b2b_batches')
        .update({ status: 'SUBMITTED', updated_at: new Date().toISOString() })
        .eq('id', payment.batch_id)
        .eq('status', 'INVOICED')
        .select('id, batch_number, client_id, company_name')
        .maybeSingle();

      if (reverted.data) {
        logB2BActivity(supabase, {
          clientId: reverted.data.client_id,
          batchId: reverted.data.id,
          batchNumber: reverted.data.batch_number,
          actorRole: 'SYSTEM',
          actorEmail: null,
          action: 'bulk_invoice_expired',
          summary: `Invoice ${reverted.data.batch_number} kadaluarsa; batch dikembalikan ke SUBMITTED agar bisa ditagih ulang.`,
          detail: { doku_invoice_id: payload?.invoiceId ?? null },
          ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
          userAgent: req.headers.get('user-agent')?.slice(0, 255) ?? null,
        });
      }
    }

    return new Response('ok', { status: 200, headers: CORS });

  } catch (err) {
    console.error('doku-webhook error:', err);
    if (!paymentClaimed) {
      return new Response('Retry later', { status: 500, headers: CORS });
    }
    try {
      const SUPABASE_URL_ = Deno.env.get('SUPABASE_URL') ?? '';
      const SERVICE_KEY_ = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
      if (SUPABASE_URL_ && SERVICE_KEY_) {
        const admin = createClient(SUPABASE_URL_, SERVICE_KEY_, { global: { headers: trailHeaders({ source: 'fn:doku-webhook' }) } });
        await admin.from('sp_admin_notifications').insert({
          type: 'WEBHOOK_PROCESSING_ERROR',
          title: 'Webhook Doku gagal diproses setelah pembayaran tercatat',
          body: `Pembayaran tercatat PAID namun pemrosesan lanjutan (komisi/koin/notifikasi) gagal: ${String((err as Error)?.message ?? err).slice(0, 400)}`,
          read: false,
        });
      }
    } catch { /* notification must not mask the original failure */ }
    return new Response('ok', { status: 200, headers: CORS });
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
