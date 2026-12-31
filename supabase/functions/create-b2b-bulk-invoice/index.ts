
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { trailCaller } from '../_shared/trail.ts';
import { logB2BActivity } from '../_shared/b2bActivityLog.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import { isB2BStaff } from '../_shared/b2bAccess.ts';

// ─── Create Doku Invoice for a B2B bulk batch ─────────────────────────────────
//
// Mirrors create-doku-invoice, for sp_b2b_batches instead of
// sp_policy_orders: one aggregate invoice settles an entire uploaded fleet
// (e.g. 253 financed vehicles' TLO premium in one shot). Same discipline —
// the amount is always read from the DB row the gateway already computed
// and persisted (never from the request body), and the caller must own the
// batch (or be an admin).
//
// Doku Direct API (SNAP):
//   - Base URL: https://api-sandbox.doku.com (sandbox) / https://api.doku.com (prod)
//   - Auth headers: X-PARTNER-ID, X-SIGNATURE, X-TIMESTAMP
//   - Signature: HMAC_SHA512(clientSecret, stringToSign)
//     stringToSign = HTTPMethod + ":" + EndpointUrl + ":" + AccessToken + ":" +
//                    Lowercase(HexEncode(SHA-256(minify(RequestBody)))) + ":" + TimeStamp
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

async function getDokuToken(
  partnerId: string,
  secretKey: string,
  baseUrl: string
): Promise<string> {
  const timestamp = new Date().toISOString();
  const endpointUrl = '/snap/v1.0/access-token';
  const method = 'POST';
  const body = JSON.stringify({ partnerId, secretKey, timestamp });

  const bodyHash = await sha256Hex(body);
  const stringToSign = `${method}:${endpointUrl}:${partnerId}:${secretKey}:${timestamp}:${bodyHash}`;
  const signature = await hmacSha512Hex(secretKey, stringToSign);

  const res = await fetchWithTimeout(`${baseUrl}${endpointUrl}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-PARTNER-ID': partnerId,
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
    },
    body,
  }, 15_000);

  if (!res.ok) {
    throw new Error(`Doku token request failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  return data.accessToken ?? data.access_token ?? '';
}

async function makeDokuSignature(
  partnerId: string,
  accessToken: string,
  secretKey: string,
  timestamp: string,
  endpointUrl: string,
  body: string
): Promise<string> {
  const method = 'POST';
  const bodyHash = await sha256Hex(body);
  const stringToSign = `${method}:${endpointUrl}:${partnerId}:${accessToken}:${timestamp}:${bodyHash}`;
  return await hmacSha512Hex(secretKey, stringToSign);
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const SUPABASE_URL         = Deno.env.get('SUPABASE_URL')             ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY             = Deno.env.get('SUPABASE_ANON_KEY')         ?? '';

  try {
    const body = await req.json().catch(() => ({}));
    const { batch_id } = body as { batch_id?: string };

    if (!batch_id) {
      return json(CORS, { error: 'batch_id is required' }, 400);
    }

    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller) {
      return json(CORS, { error: 'Unauthorized' }, 401);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, trailCaller('fn:create-b2b-bulk-invoice', caller));
    const { data: batch, error: batchErr } = await supabase
      .from('sp_b2b_batches')
      .select('id, batch_number, client_id, company_name, item_count, total_amount, status')
      .eq('id', batch_id)
      .maybeSingle();

    if (batchErr) {
      console.error('create-b2b-bulk-invoice: batch fetch error:', batchErr);
      return json(CORS, { error: 'Could not load batch' }, 500);
    }
    if (!batch) {
      return json(CORS, { error: 'Batch not found' }, 404);
    }

    // v2.28.2: akun lama punya sp_users.id yang beda dari auth id, dan staf
    // asuransi yang ditautkan (INSURANCE_ADMIN + insurer_id) bukan staf B2B.
    const isOwner = batch.client_id === caller.authId
      || (!!caller.profileId && batch.client_id === caller.profileId);
    if (!isOwner && !isB2BStaff(caller)) {
      return json(CORS, { error: 'Forbidden: you do not own this batch' }, 403);
    }

    if (batch.status !== 'SUBMITTED') {
      return json(CORS, { error: `Batch is not in a payable state (status: ${batch.status})` }, 409);
    }

    const { data: liveInvoice, error: liveErr } = await supabase
      .from('sp_payments')
      .select('id, invoice_url, xendit_invoice_id, external_id, status, created_at')
      .eq('batch_id', batch.id)
      .in('status', ['PENDING', 'INVOICED'])
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (liveErr) {
      console.error('create-b2b-bulk-invoice: live invoice lookup error:', liveErr);
      return json(CORS, { error: 'Could not check existing invoices' }, 500);
    }
    if (liveInvoice?.invoice_url) {
      return json(CORS, {
        invoice_url: liveInvoice.invoice_url,
        xendit_invoice_id: liveInvoice.xendit_invoice_id,
        external_id: liveInvoice.external_id,
        status: liveInvoice.status,
        reused: true,
      }, 200);
    }

    const totalAmount = Number(batch.total_amount);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      console.error(`create-b2b-bulk-invoice: batch ${batch_id} has invalid total_amount=${batch.total_amount}`);
      return json(CORS, { error: 'Batch amount is invalid' }, 500);
    }
    if (totalAmount < 1000) {
      return json(CORS, { error: 'Batch amount below minimum (Rp 1,000)' }, 400);
    }

    const [dskRes, dpiRes, aurlRes] = await Promise.all([
      supabase.rpc('get_app_secret', { secret_name: 'DOKU_SECRET_KEY' }),
      supabase.rpc('get_app_secret', { secret_name: 'DOKU_PARTNER_ID' }),
      supabase.rpc('get_app_secret', { secret_name: 'APP_URL' }),
    ]);
    const DOKU_SECRET_KEY   = Deno.env.get('DOKU_SECRET_KEY')   || dskRes.data   || '';
    const DOKU_PARTNER_ID   = Deno.env.get('DOKU_PARTNER_ID')   || dpiRes.data   || '';
    const APP_URL           = Deno.env.get('APP_URL')           || aurlRes.data  || 'https://myinsurepath.com';

    if (!DOKU_SECRET_KEY || !DOKU_PARTNER_ID) {
      console.error('create-b2b-bulk-invoice: DOKU_SECRET_KEY or DOKU_PARTNER_ID not configured');
      return json(CORS, { error: 'Payment service not configured' }, 500);
    }

    const isSandbox = DOKU_SECRET_KEY.includes('sandbox') || DOKU_PARTNER_ID.includes('sandbox');
    const DOkuBaseUrl = isSandbox ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';

    let accessToken: string;
    try {
      accessToken = await getDokuToken(DOKU_PARTNER_ID, DOKU_SECRET_KEY, DOkuBaseUrl);
    } catch (err) {
      console.error('create-b2b-bulk-invoice: Doku token error:', err);
      return json(CORS, { error: 'Payment provider authentication failed' }, 502);
    }

    const external_id = `${batch.batch_number ?? batch.id}-${Date.now()}`;
    const timestamp = new Date().toISOString();
    const endpointUrl = '/snap/v1.1/emoney/register-payment';
    const dokuBody = {
      partnerReferenceNo: external_id,
      customerNumber: '',
      merchantOrderInfo: `Premi Asuransi TLO Massal – ${batch.company_name ?? 'B2B'} (${batch.item_count} unit)`,
      amount: {
        value: String(Math.round(totalAmount)),
        currency: 'IDR',
      },
      additionalInfo: {
        description: `Premi Asuransi TLO Massal – ${batch.company_name ?? 'B2B'} (${batch.item_count} unit)`,
      },
      callbackUrl: `${APP_URL}/functions/v1/doku-webhook`,
      returnUrl: `${APP_URL}/payment/success?batch=${batch.id}`,
      expiryPeriod: 86400,
    };
    const bodyStr = JSON.stringify(dokuBody);
    const signature = await makeDokuSignature(DOKU_PARTNER_ID, accessToken, DOKU_SECRET_KEY, timestamp, endpointUrl, bodyStr);

    const dokuRes = await fetchWithTimeout(`${DOkuBaseUrl}${endpointUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PARTNER-ID': DOKU_PARTNER_ID,
        'X-SIGNATURE': signature,
        'X-TIMESTAMP': timestamp,
        'Authorization': `Bearer ${accessToken}`,
      },
      body: bodyStr,
    }, 15_000);

    if (!dokuRes.ok) {
      const errText = await dokuRes.text();
      console.error('create-b2b-bulk-invoice: Doku API error:', dokuRes.status, errText);
      return json(CORS, { error: 'Payment provider error' }, 502);
    }

    const dokuData = await dokuRes.json();
    const dokuInvoiceId = dokuData?.invoiceId ?? dokuData?.paymentCode ?? dokuData?.virtualAccountNo ?? external_id;
    const invoiceUrl    = dokuData?.invoiceUrl ?? dokuData?.paymentUrl ?? dokuData?.redirectUrl ?? `${APP_URL}/payment/success?batch=${batch.id}`;
    const status        = dokuData?.status ?? 'PENDING';

    const { error: dbErr } = await supabase.from('sp_payments').insert({
      batch_id: batch.id,
      external_id,
      xendit_invoice_id: dokuInvoiceId,
      invoice_url: invoiceUrl,
      amount:   totalAmount,
      currency: 'IDR',
      status:   status ?? 'PENDING',
    });

    if (dbErr) {
      console.error('create-b2b-bulk-invoice: DB insert error:', dbErr);
      await supabase.from('sp_admin_notifications').insert({
        type: 'B2B_INVOICE_NOT_RECORDED',
        title: `Invoice B2B gagal dicatat — ${batch.batch_number ?? batch.id}`,
        body: `Invoice Doku ${dokuInvoiceId} (Rp ${totalAmount.toLocaleString('id-ID')}) dibuat tetapi gagal disimpan. Periksa dan cocokkan manual, atau kedaluwarsakan invoice tersebut.`,
        metadata: { batch_id: batch.id, xendit_invoice_id: dokuInvoiceId, external_id, amount: totalAmount },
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
      console.error('create-b2b-bulk-invoice: batch transition failed:', statusErr ?? 'no matching row');
      await supabase.from('sp_admin_notifications').insert({
        type: 'B2B_INVOICE_ORPHANED',
        title: `Invoice B2B tanpa status — ${batch.batch_number ?? batch.id}`,
        body: `Invoice ${external_id} sudah dibuat di Doku tetapi batch tidak dapat diubah ke INVOICED. Periksa dan kedaluwarsakan bila perlu.`,
        metadata: { batch_id: batch.id, xendit_invoice_id: dokuInvoiceId, external_id, amount: totalAmount },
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
      summary: `Invoice pembayaran Rp ${totalAmount.toLocaleString('id-ID')} dibuat untuk ${batch.batch_number} (${batch.item_count} unit).`,
      detail: { xendit_invoice_id: dokuInvoiceId, external_id, amount: totalAmount, item_count: batch.item_count, invoice_url: invoiceUrl },
      ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? null,
      userAgent: req.headers.get('user-agent')?.slice(0, 255) ?? null,
    });

    return json(CORS, {
      invoice_url: invoiceUrl,
      xendit_invoice_id: dokuInvoiceId,
      external_id,
      status: 'PENDING',
    }, 200);
  } catch (err) {
    console.error('create-b2b-bulk-invoice error:', err);
    return json(CORS, { error: 'Internal error' }, 500);
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
