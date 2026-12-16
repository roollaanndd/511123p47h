import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import { logB2BActivity } from '../_shared/b2bActivityLog.ts';
import { isB2BStaff } from '../_shared/b2bAccess.ts';
import {
  CHECKOUT_DUE_MINUTES,
  createCheckout,
  isCheckoutExpired,
  loadCheckoutConfig,
  makeInvoiceNumber,
  secretReader,
} from '../_shared/doku.ts';

// ─── Create a DOKU payment link for a B2B bulk batch ─────────────────────────
//
// Mirrors create-doku-invoice, for sp_b2b_batches instead of
// sp_policy_orders: one aggregate link settles an entire uploaded fleet.
// The amount is always read from the DB row the gateway already computed
// (never from the request body), and the caller must own the batch (or be an
// admin).
//
// v2.29.0: uses DOKU Checkout. DOKU sends no expiry notification, so a batch
// left INVOICED with an expired link can ask for a new one here: the old
// link is marked EXPIRED and the batch goes back through SUBMITTED.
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
    const { batch_id } = body as { batch_id?: string };
    if (!batch_id || typeof batch_id !== 'string') {
      return json(CORS, { error: 'batch_id is required' }, 400);
    }

    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller) return json(CORS, { error: 'Unauthorized' }, 401);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: batch, error: batchErr } = await supabase
      .from('sp_b2b_batches')
      .select('id, batch_number, client_id, company_name, item_count, total_amount, status')
      .eq('id', batch_id)
      .maybeSingle();

    if (batchErr) {
      console.error('create-b2b-bulk-invoice: batch fetch error:', batchErr.message);
      return json(CORS, { error: 'Could not load batch' }, 500);
    }
    if (!batch) return json(CORS, { error: 'Batch not found' }, 404);

    // v2.28.2: akun lama punya sp_users.id yang beda dari auth id, dan staf
    // asuransi yang ditautkan (INSURANCE_ADMIN + insurer_id) bukan staf B2B.
    const isOwner = batch.client_id === caller.authId
      || (!!caller.profileId && batch.client_id === caller.profileId);
    if (!isOwner && !isB2BStaff(caller)) {
      return json(CORS, { error: 'Forbidden: you do not own this batch' }, 403);
    }
    if (batch.status !== 'SUBMITTED' && batch.status !== 'INVOICED') {
      return json(CORS, { error: `Batch is not in a payable state (status: ${batch.status})` }, 409);
    }

    const { data: liveInvoice, error: liveErr } = await supabase
      .from('sp_payments')
      .select('id, invoice_url, xendit_invoice_id, external_id, status, xendit_payload')
      .eq('batch_id', batch.id)
      .in('status', ['PENDING', 'INVOICED'])
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (liveErr) {
      console.error('create-b2b-bulk-invoice: live invoice lookup error:', liveErr.message);
      return json(CORS, { error: 'Could not check existing invoices' }, 500);
    }

    if (liveInvoice?.invoice_url && !isCheckoutExpired(liveInvoice.xendit_payload)) {
      return json(CORS, {
        invoice_url: liveInvoice.invoice_url,
        xendit_invoice_id: liveInvoice.xendit_invoice_id,
        external_id: liveInvoice.external_id,
        status: liveInvoice.status,
        reused: true,
      }, 200);
    }
    if (liveInvoice) {
      await supabase
        .from('sp_payments')
        .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
        .eq('id', liveInvoice.id)
        .in('status', ['PENDING', 'INVOICED']);
    }
    if (batch.status === 'INVOICED') {
      // An INVOICED batch reaches here only when its link has expired (or
      // was never recorded): put it back to SUBMITTED to bill it again.
      const { data: reverted } = await supabase
        .from('sp_b2b_batches')
        .update({ status: 'SUBMITTED', updated_at: new Date().toISOString() })
        .eq('id', batch.id)
        .eq('status', 'INVOICED')
        .select('id')
        .maybeSingle();
      if (!reverted) {
        return json(CORS, { error: 'Batch status changed; please refresh' }, 409);
      }
      logB2BActivity(supabase, {
        clientId: batch.client_id,
        batchId: batch.id,
        batchNumber: batch.batch_number,
        actorRole: 'SYSTEM',
        actorEmail: null,
        action: 'bulk_invoice_expired',
        summary: `Link pembayaran ${batch.batch_number} kedaluwarsa; dibuat link baru.`,
        detail: { external_id: liveInvoice?.external_id ?? null },
        ip: null,
        userAgent: null,
      });
    }

    const totalAmount = Number(batch.total_amount);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      console.error(`create-b2b-bulk-invoice: batch ${batch.id} has an invalid total_amount`);
      return json(CORS, { error: 'Batch amount is invalid' }, 500);
    }
    if (totalAmount < 1000) {
      return json(CORS, { error: 'Batch amount below minimum (Rp 1,000)' }, 400);
    }

    const read = secretReader(supabase);
    const [cfg, appUrlRaw] = await Promise.all([loadCheckoutConfig(read), read('APP_URL')]);
    if (!cfg) {
      console.error('create-b2b-bulk-invoice: DOKU_CLIENT_ID or DOKU_SECRET_KEY not configured');
      return json(CORS, { error: 'Payment service not configured' }, 503);
    }
    const APP_URL = (appUrlRaw || 'https://myinsurepath.com').replace(/\/+$/, '');

    const external_id = makeInvoiceNumber('B2B', String(batch.batch_number ?? batch.id));
    let checkout;
    try {
      checkout = await createCheckout(cfg, {
        invoiceNumber: external_id,
        amount: totalAmount,
        itemName: `Premi TLO Massal ${batch.item_count} unit`,
        callbackUrl: `${APP_URL}/payment/success?batch=${batch.id}`,
        notificationUrl: `${SUPABASE_URL}/functions/v1/doku-webhook`,
        customer: {
          id: batch.client_id ?? undefined,
          name: batch.company_name ?? undefined,
        },
      }, fetchWithTimeout);
    } catch (err) {
      console.error('create-b2b-bulk-invoice: DOKU error:', err instanceof Error ? err.message : err);
      return json(CORS, { error: 'Payment provider error' }, 502);
    }
    const dokuRef = checkout.tokenId ?? external_id;

    const expiresAt = new Date(Date.now() + CHECKOUT_DUE_MINUTES * 60 * 1000).toISOString();
    const { error: dbErr } = await supabase.from('sp_payments').insert({
      batch_id: batch.id,
      external_id,
      xendit_invoice_id: dokuRef,
      invoice_url: checkout.url,
      amount:   totalAmount,
      currency: 'IDR',
      status:   'PENDING',
      xendit_payload: {
        provider: 'DOKU',
        expires_at: expiresAt,
        token_id: checkout.tokenId,
        session_id: checkout.sessionId,
      },
    });
    if (dbErr) {
      console.error('create-b2b-bulk-invoice: DB insert error:', dbErr.message);
      await supabase.from('sp_admin_notifications').insert({
        type: 'B2B_INVOICE_NOT_RECORDED',
        title: `Invoice B2B gagal dicatat — ${batch.batch_number ?? batch.id}`,
        body: `Link DOKU ${external_id} (Rp ${totalAmount.toLocaleString('id-ID')}) dibuat tetapi gagal disimpan. Link tidak diberikan ke klien; cocokkan manual bila ada pembayaran.`,
        metadata: { batch_id: batch.id, xendit_invoice_id: dokuRef, external_id, amount: totalAmount },
        read: false,
      }).then(() => {}, () => {});
      return json(CORS, { error: 'Payment could not be recorded; please contact support' }, 502);
    }

    const { data: invoiced, error: statusErr } = await supabase
      .from('sp_b2b_batches')
      .update({ status: 'INVOICED', updated_at: new Date().toISOString() })
      .eq('id', batch.id)
      .eq('status', 'SUBMITTED')
      .select('id')
      .maybeSingle();
    if (statusErr || !invoiced) {
      console.error('create-b2b-bulk-invoice: batch transition failed:', statusErr?.message ?? 'no matching row');
      await supabase.from('sp_admin_notifications').insert({
        type: 'B2B_INVOICE_ORPHANED',
        title: `Invoice B2B tanpa status — ${batch.batch_number ?? batch.id}`,
        body: `Link ${external_id} sudah dibuat di DOKU tetapi batch tidak dapat diubah ke INVOICED. Periksa manual.`,
        metadata: { batch_id: batch.id, xendit_invoice_id: dokuRef, external_id, amount: totalAmount },
        read: false,
      }).then(() => {}, () => {});
    }

    logB2BActivity(supabase, {
      clientId: batch.client_id,
      batchId: batch.id,
      batchNumber: batch.batch_number,
      actorRole: isOwner ? 'B2B_CLIENT' : (caller.role ?? 'ADMIN'),
      actorEmail: caller.email ?? null,
      action: 'bulk_invoice_created',
      summary: `Link pembayaran Rp ${totalAmount.toLocaleString('id-ID')} dibuat untuk ${batch.batch_number} (${batch.item_count} unit).`,
      detail: { provider: 'DOKU', xendit_invoice_id: dokuRef, external_id, amount: totalAmount, item_count: batch.item_count, invoice_url: checkout.url },
      ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? null,
      userAgent: req.headers.get('user-agent')?.slice(0, 255) ?? null,
    });

    return json(CORS, {
      invoice_url: checkout.url,
      xendit_invoice_id: dokuRef,
      external_id,
      status: 'PENDING',
      provider: 'DOKU',
    }, 200);
  } catch (err) {
    console.error('create-b2b-bulk-invoice error:', err instanceof Error ? err.message : err);
    return json(CORS, { error: 'Internal error' }, 500);
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
