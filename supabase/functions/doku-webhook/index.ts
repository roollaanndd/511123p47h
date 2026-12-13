
import { createClient } from 'npm:@supabase/supabase-js@2';
import { logB2BActivity } from '../_shared/b2bActivityLog.ts';
import { timingSafeEqualStr } from '../_shared/timingSafe.ts';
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

    const supabaseConfig = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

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
        paid_amount:     paidAmount ?? null,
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
        .select('status, payment_status, agent_id, insurer_id, ai_score, ai_verdict, order_number, client_name, client_phone, client_email, product_name, product_code, total_premium, insurer_name')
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

      // v2.31.0 "terbit dulu, lalu bayar": pembayaran bisa datang sebelum
      // atau sesudah polis terbit. Webhook hanya mencatat lunas di order.
      // Komisi, override dan koin agen dicairkan trigger DB
      // sp_orders_payment_lifecycle, sekali, saat order ISSUED dan PAID.
      const orderStatus = String(order?.status ?? '');
      if (!order || orderStatus === 'CANCELLED' || orderStatus === 'REJECTED') {
        await supabase.from('sp_admin_notifications').insert({
          type: 'PAYMENT_ON_NON_SUBMITTED_ORDER',
          title: `Pembayaran masuk untuk order berstatus ${orderStatus || 'UNKNOWN'} – ${order?.order_number ?? ''}`,
          body: `Invoice ${external_id} dibayar Rp ${actualPaid.toLocaleString('id-ID')}, tetapi order sudah ${orderStatus === 'REJECTED' ? 'ditolak' : 'dibatalkan'}. Komisi tidak dicairkan; perlu refund atau rekonsiliasi manual.`,
          order_id: payment.order_id,
          metadata: { external_id, order_status: order?.status ?? null, paid_at: new Date().toISOString(), paid_amount: actualPaid },
          read: false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }

      // Invoice kedua untuk order yang sudah lunas = pembayaran ganda.
      if (String(order.payment_status ?? '') === 'PAID') {
        await supabase.from('sp_admin_notifications').insert({
          type: 'PAYMENT_DUPLICATE',
          title: `Pembayaran ganda – ${order.order_number ?? ''}`,
          body: `Invoice ${external_id} dibayar Rp ${actualPaid.toLocaleString('id-ID')}, padahal premi order ini sudah lunas. Perlu refund.`,
          order_id: payment.order_id,
          metadata: { external_id, paid_amount: actualPaid },
          read: false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }

      const wasSubmitted = orderStatus === 'SUBMITTED';
      const wasIssued = orderStatus === 'ISSUED';
      const paidAtIso = new Date().toISOString();
      // Klaim berbasis status lama: bila status berubah bersamaan (mis. insurer
      // menerbitkan polis), ulangi tanpa mengubah status.
      let { data: markedOrder, error: markErr } = await supabase
        .from('sp_policy_orders')
        .update({
          payment_status: 'PAID',
          paid_at: paidAtIso,
          updated_at: paidAtIso,
          ...(wasSubmitted ? { status: 'UNDER_REVIEW' } : {}),
        })
        .eq('id', payment.order_id)
        .eq('status', orderStatus)
        .select('id, status')
        .maybeSingle();
      if (markErr) throw markErr;
      if (!markedOrder) {
        ({ data: markedOrder, error: markErr } = await supabase
          .from('sp_policy_orders')
          .update({ payment_status: 'PAID', paid_at: paidAtIso, updated_at: paidAtIso })
          .eq('id', payment.order_id)
          .not('status', 'in', '(CANCELLED,REJECTED)')
          .select('id, status')
          .maybeSingle());
        if (markErr) throw markErr;
      }
      if (!markedOrder) {
        await supabase.from('sp_admin_notifications').insert({
          type: 'PAYMENT_ON_NON_SUBMITTED_ORDER',
          title: `Pembayaran masuk untuk order yang baru dibatalkan – ${order.order_number ?? ''}`,
          body: `Invoice ${external_id} dibayar Rp ${actualPaid.toLocaleString('id-ID')}, tetapi order berubah menjadi batal/ditolak saat pembayaran diproses. Perlu refund atau rekonsiliasi manual.`,
          order_id: payment.order_id,
          metadata: { external_id, paid_amount: actualPaid },
          read: false,
        });
        return new Response('ok', { status: 200, headers: CORS });
      }
      const policyIssued = wasIssued || markedOrder.status === 'ISSUED';

      const afterPayment = policyIssued
        ? 'Polis sudah terbit; premi kini lunas.'
        : wasSubmitted
          ? 'Order masuk antrean review.'
          : 'Polis diterbitkan setelah disetujui penanggung.';

      if (order) {
        let reviewUrl: string | undefined;
        if (wasSubmitted) {
        const { data: existingToken } = await supabase
          .from('sp_review_tokens')
          .select('token, review_url')
          .eq('order_id', payment.order_id)
          .limit(1)
          .maybeSingle();

        reviewUrl = existingToken?.review_url ?? undefined;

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
        }

        await supabase.from('sp_admin_notifications').insert({
          type:       'PAYMENT_CONFIRMED',
          title:      `Pembayaran Diterima – ${order.order_number ?? ''}`,
          body:       `Premi ${order.product_name} untuk ${order.client_name} telah dibayar. ${afterPayment}`,
          order_id:   payment.order_id,
          review_url: reviewUrl ?? null,
          metadata:   { amount: paidAmount, payment_method: paymentMethod, insurer_name: order.insurer_name, order_status: markedOrder.status },
          read: false,
        });

        if (order.agent_id) {
          await supabase.from('sp_notifications').insert({
            agent_id: order.agent_id,
            type:     'SYSTEM',
            title:    `Premi Lunas – ${order.order_number ?? ''}`,
            body:     `Premi ${order.product_name ?? 'asuransi'} untuk ${order.client_name ?? ''} telah dibayar. ${afterPayment}`,
            metadata: { link: `policy:order:${payment.order_id}`, order_id: payment.order_id, review_url: reviewUrl ?? null },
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
              message: `✅ *Pembayaran Lunas — ${order.order_number ?? ''}*\n\nPremi ${order.product_name ?? 'asuransi'} atas nama *${order.client_name ?? 'Nasabah'}* senilai *${paidFmt}* telah diterima.\n${afterPayment}\n\nPT Ruang Proteksi Indonesia`,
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
            message: `🛡️ *Pembayaran Premi Diterima!*\n\nHalo ${order.client_name ?? 'Nasabah'}, pembayaran premi ${order.product_name ?? 'asuransi'} (*${order.order_number ?? ''}*) sebesar *${paidFmt}* telah kami terima.\n${policyIssued ? 'Polis Anda tetap berlaku dan e-Polis bisa diunduh di aplikasi SurePath.' : 'Tim kami & pihak asuransi sedang memproses penerbitan e-Polis Anda.'}\n\nPT Ruang Proteksi Indonesia`,
          });
        }

        // Operations Autopilot Phase 2 — (3) Auto-Route clean paid orders directly to Insurer PIC via WA
        const aiClean = order.ai_score == null || (Number(order.ai_score) >= 80 && order.ai_verdict !== 'REJECTED');
        if (wasSubmitted && aiClean && order.insurer_id && reviewUrl) {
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

        // v2.31.0 — komisi, override dan koin agen tidak lagi dicairkan di sini.
        // Trigger DB sp_orders_payment_lifecycle mencairkannya sekali saat
        // order ISSUED dan PAID, apa pun urutannya.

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
        const admin = createClient(SUPABASE_URL_, SERVICE_KEY_);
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
