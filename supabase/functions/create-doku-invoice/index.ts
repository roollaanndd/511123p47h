import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import {
  CHECKOUT_DUE_MINUTES,
  createCheckout,
  dokuPhone,
  isCheckoutExpired,
  loadCheckoutConfig,
  makeInvoiceNumber,
  secretReader,
} from '../_shared/doku.ts';

// ─── Create a DOKU payment link for one policy order ──────────────────────────
//
// v2.29.0 replaces create-xendit-invoice for new orders. Same discipline as
// before: the amount comes from the order row, the caller must own the order
// (or be an admin), the order must be SUBMITTED, and a live link is reused so
// a double tap never opens two checkouts.
//
// DOKU Checkout sends no "expired" notification, so the expiry time is kept in
// sp_payments.xendit_payload (provider-neutral JSON). A DOKU link past its due
// time is marked EXPIRED here and a fresh one is created.
// ─────────────────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(CORS, { error: 'Method not allowed' }, 405);

  const SUPABASE_URL         = Deno.env.get('SUPABASE_URL')             ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY             = Deno.env.get('SUPABASE_ANON_KEY')         ?? '';

  try {
    const body = await req.json().catch(() => ({}));
    const { order_id } = body as { order_id?: string };
    if (!order_id || typeof order_id !== 'string') {
      return json(CORS, { error: 'order_id is required' }, 400);
    }

    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller) return json(CORS, { error: 'Unauthorized' }, 401);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: order, error: orderErr } = await supabase
      .from('sp_policy_orders')
      .select('id, order_number, agent_id, client_id, client_name, client_phone, product_name, total_premium, status')
      .eq('id', order_id)
      .maybeSingle();

    if (orderErr) {
      console.error('create-doku-invoice: order fetch error:', orderErr.message);
      return json(CORS, { error: 'Could not load order' }, 500);
    }
    if (!order) return json(CORS, { error: 'Order not found' }, 404);

    const isOwner = order.agent_id === caller.authId || order.client_id === caller.authId;
    if (!isOwner && !caller.isAdmin) {
      return json(CORS, { error: 'Forbidden: you do not own this order' }, 403);
    }
    if (order.status !== 'SUBMITTED') {
      return json(CORS, { error: `Order is not in a payable state (status: ${order.status})` }, 409);
    }

    const { data: liveInvoice, error: liveErr } = await supabase
      .from('sp_payments')
      .select('id, invoice_url, xendit_invoice_id, external_id, status, xendit_payload')
      .eq('order_id', order.id)
      .in('status', ['PENDING', 'INVOICED'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (liveErr) {
      console.error('create-doku-invoice: live invoice lookup error:', liveErr.message);
      return json(CORS, { error: 'Could not check existing invoices' }, 500);
    }
    if (liveInvoice?.invoice_url) {
      if (!isCheckoutExpired(liveInvoice.xendit_payload)) {
        return json(CORS, {
          invoice_url: liveInvoice.invoice_url,
          xendit_invoice_id: liveInvoice.xendit_invoice_id,
          external_id: liveInvoice.external_id,
          status: liveInvoice.status,
          reused: true,
        }, 200);
      }
      // Past its due time: retire it, only if nothing settled it meanwhile.
      await supabase
        .from('sp_payments')
        .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
        .eq('id', liveInvoice.id)
        .in('status', ['PENDING', 'INVOICED']);
    }

    const totalPremium = Number(order.total_premium);
    if (!Number.isFinite(totalPremium) || totalPremium <= 0) {
      console.error(`create-doku-invoice: order ${order.id} has an invalid total_premium`);
      return json(CORS, { error: 'Order amount is invalid' }, 500);
    }
    if (totalPremium < 1000) {
      return json(CORS, { error: 'Order amount below minimum (Rp 1,000)' }, 400);
    }

    const read = secretReader(supabase);
    const [cfg, appUrlRaw] = await Promise.all([loadCheckoutConfig(read), read('APP_URL')]);
    if (!cfg) {
      console.error('create-doku-invoice: DOKU_CLIENT_ID or DOKU_SECRET_KEY not configured');
      return json(CORS, { error: 'Payment service not configured' }, 503);
    }
    const APP_URL = (appUrlRaw || 'https://myinsurepath.com').replace(/\/+$/, '');

    const external_id = makeInvoiceNumber('SP', String(order.order_number ?? order.id));
    let checkout;
    try {
      checkout = await createCheckout(cfg, {
        invoiceNumber: external_id,
        amount: totalPremium,
        itemName: `Premi ${order.product_name ?? 'Asuransi'}`,
        callbackUrl: `${APP_URL}/payment/success?order=${order.id}`,
        notificationUrl: `${SUPABASE_URL}/functions/v1/doku-webhook`,
        customer: {
          id: order.client_id ?? undefined,
          name: order.client_name ?? undefined,
          phone: dokuPhone(order.client_phone),
        },
      }, fetchWithTimeout);
    } catch (err) {
      console.error('create-doku-invoice: DOKU error:', err instanceof Error ? err.message : err);
      return json(CORS, { error: 'Payment provider error' }, 502);
    }

    const expiresAt = new Date(Date.now() + CHECKOUT_DUE_MINUTES * 60 * 1000).toISOString();
    const { error: dbErr } = await supabase.from('sp_payments').insert({
      order_id: order.id,
      external_id,
      xendit_invoice_id: checkout.tokenId ?? external_id,
      invoice_url: checkout.url,
      amount: totalPremium,
      currency: 'IDR',
      status: 'PENDING',
      xendit_payload: {
        provider: 'DOKU',
        expires_at: expiresAt,
        token_id: checkout.tokenId,
        session_id: checkout.sessionId,
      },
    });
    if (dbErr) {
      // Without this row the payment notification cannot be matched to the
      // order, so the customer must not be sent to pay.
      console.error('create-doku-invoice: DB insert error:', dbErr.message);
      return json(CORS, { error: 'Could not record the invoice. Please try again.' }, 500);
    }

    return json(CORS, {
      invoice_url: checkout.url,
      xendit_invoice_id: checkout.tokenId ?? external_id,
      external_id,
      status: 'PENDING',
      provider: 'DOKU',
    }, 200);
  } catch (err) {
    console.error('create-doku-invoice error:', err instanceof Error ? err.message : err);
    return json(CORS, { error: 'Internal error' }, 500);
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
