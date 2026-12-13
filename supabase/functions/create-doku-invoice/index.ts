
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { canCreateInvoice } from '../_shared/orderPayment.ts';

// ─── Create Doku Invoice ──────────────────────────────────────────────────────
//
// Mirrors create-xendit-invoice, for sp_policy_orders: one invoice per order.
// Same discipline — amount read from DB row, caller must own the order.
//
// Doku Direct API (SNAP):
//   - Base URL: https://api-sandbox.doku.com (sandbox) / https://api.doku.com (prod)
//   - Auth headers: X-PARTNER-ID, X-SIGNATURE, X-TIMESTAMP
//   - Signature: HMAC_SHA512(clientSecret, stringToSign)
//     stringToSign = HTTPMethod + ":" + EndpointUrl + ":" + AccessToken + ":" +
//                    Lowercase(HexEncode(SHA-256(minify(RequestBody)))) + ":" + TimeStamp
//   - AccessToken comes from Get Token API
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

  const res = await fetch(`${baseUrl}${endpointUrl}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-PARTNER-ID': partnerId,
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Doku token request failed: ${res.status} ${errText}`);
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
    const { order_id } = body as { order_id?: string };

    if (!order_id) {
      return json(CORS, { error: 'order_id is required' }, 400);
    }

    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller) {
      return json(CORS, { error: 'Unauthorized' }, 401);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: order, error: orderErr } = await supabase
      .from('sp_policy_orders')
      .select('id, order_number, agent_id, client_id, client_name, client_phone, product_name, total_premium, status, payment_status, deleted_at')
      .eq('id', order_id)
      .maybeSingle();

    if (orderErr) {
      console.error('create-doku-invoice: order fetch error:', orderErr);
      return json(CORS, { error: 'Could not load order' }, 500);
    }
    if (!order) {
      return json(CORS, { error: 'Order not found' }, 404);
    }

    const isOwner = order.agent_id === caller.authId || order.client_id === caller.authId;
    if (!isOwner && !caller.isAdmin) {
      return json(CORS, { error: 'Forbidden: you do not own this order' }, 403);
    }

    // v2.31.0 "terbit dulu, lalu bayar": premi boleh dibayar dari pengajuan
    // sampai polis terbit, selama belum lunas. Order batal/ditolak tidak bisa.
    const payable = canCreateInvoice(order);
    if (!payable.ok) {
      return json(CORS, { error: payable.reason }, 409);
    }

    const { data: liveInvoice, error: liveErr } = await supabase
      .from('sp_payments')
      .select('id, invoice_url, xendit_invoice_id, external_id, status')
      .eq('order_id', order.id)
      .in('status', ['PENDING', 'INVOICED'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (liveErr) {
      console.error('create-doku-invoice: live invoice lookup error:', liveErr);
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

    const totalPremium = Number(order.total_premium);
    if (!Number.isFinite(totalPremium) || totalPremium <= 0) {
      console.error(`create-doku-invoice: order ${order_id} has invalid total_premium=${order.total_premium}`);
      return json(CORS, { error: 'Order amount is invalid' }, 500);
    }
    if (totalPremium < 1000) {
      return json(CORS, { error: 'Order amount below minimum (Rp 1,000)' }, 400);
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
      console.error('create-doku-invoice: DOKU_SECRET_KEY or DOKU_PARTNER_ID not configured');
      return json(CORS, { error: 'Payment service not configured' }, 500);
    }

    const isSandbox = DOKU_SECRET_KEY.includes('sandbox') || DOKU_PARTNER_ID.includes('sandbox');
    const DOkuBaseUrl = isSandbox ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';

    let accessToken: string;
    try {
      accessToken = await getDokuToken(DOKU_PARTNER_ID, DOKU_SECRET_KEY, DOkuBaseUrl);
    } catch (err) {
      console.error('create-doku-invoice: Doku token error:', err);
      return json(CORS, { error: 'Payment provider authentication failed' }, 502);
    }

    const external_id = `${order.order_number ?? order.id}-${Date.now()}`;
    const customerPhone = order.client_phone
      ? `+62${String(order.client_phone).replace(/^0/, '').replace(/\D/g, '')}`
      : undefined;

    const timestamp = new Date().toISOString();
    const endpointUrl = '/snap/v1.1/emoney/register-payment';
    const dokuBody = {
      partnerReferenceNo: external_id,
      customerNumber: customerPhone || '',
      merchantOrderInfo: order.product_name ?? 'Insurance Premium',
      amount: {
        value: String(Math.round(totalPremium)),
        currency: 'IDR',
      },
      additionalInfo: {
        description: `Premi Asuransi – ${order.product_name ?? 'PT Ruang Proteksi Indonesia'}`,
      },
      callbackUrl: `${APP_URL}/functions/v1/doku-webhook`,
      returnUrl: `${APP_URL}/payment/success?order=${order.id}`,
      expiryPeriod: 86400,
    };
    const bodyStr = JSON.stringify(dokuBody);
    const signature = await makeDokuSignature(DOKU_PARTNER_ID, accessToken, DOKU_SECRET_KEY, timestamp, endpointUrl, bodyStr);

    const dokuRes = await fetch(`${DOkuBaseUrl}${endpointUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PARTNER-ID': DOKU_PARTNER_ID,
        'X-SIGNATURE': signature,
        'X-TIMESTAMP': timestamp,
        'Authorization': `Bearer ${accessToken}`,
      },
      body: bodyStr,
    });

    if (!dokuRes.ok) {
      const errText = await dokuRes.text();
      console.error('create-doku-invoice: Doku API error:', dokuRes.status, errText);
      return json(CORS, { error: 'Payment provider error' }, 502);
    }

    const dokuData = await dokuRes.json();
    const dokuInvoiceId = dokuData?.invoiceId ?? dokuData?.paymentCode ?? dokuData?.virtualAccountNo ?? external_id;
    const invoiceUrl    = dokuData?.invoiceUrl ?? dokuData?.paymentUrl ?? dokuData?.redirectUrl ?? `${APP_URL}/payment/success?order=${order.id}`;
    const status        = dokuData?.status ?? 'PENDING';

    const { error: dbErr } = await supabase.from('sp_payments').insert({
      order_id: order.id,
      external_id,
      xendit_invoice_id: dokuInvoiceId,
      invoice_url: invoiceUrl,
      amount: totalPremium,
      currency: 'IDR',
      status: status ?? 'PENDING',
    });

    if (dbErr) {
      console.error('create-doku-invoice: DB insert error:', dbErr);
    }

    return json(CORS, {
      invoice_url: invoiceUrl,
      xendit_invoice_id: dokuInvoiceId,
      external_id,
      status: 'PENDING',
    }, 200);
  } catch (err: any) {
    console.error('create-doku-invoice error:', err);
    return json(CORS, { error: 'Internal error' }, 500);
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
