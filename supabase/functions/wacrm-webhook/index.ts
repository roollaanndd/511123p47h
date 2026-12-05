// supabase/functions/wacrm-webhook/index.ts
//
// Receives outbound webhooks from a forked wacrm instance (WhatsApp CRM)
// and forwards relevant events into SurePath via the data-gateway edge
// function.
//
// Events handled:
//   • message.received      → inbound WhatsApp message from a B2B client
//   • conversation.created  → new conversation opened
//   • message.status_updated → delivery/read receipt for outbound messages
//
// Auth:
//   • X-Wacrm-Signature HMAC-SHA256 verification (wacrm webhook secret)
//   • Server-to-server only — no browser CORS needed
//
// The `wacrm_webhook_event` data-gateway action is in PUBLIC_ACTIONS
// because this edge function already authenticates via HMAC before
// forwarding. No user JWT is required.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = { 'Content-Type': 'application/json' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const WACRM_WEBHOOK_SECRET = Deno.env.get('WACRM_WEBHOOK_SECRET') ?? '';

  if (!SUPABASE_URL || !SERVICE_KEY) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  if (!WACRM_WEBHOOK_SECRET) {
    console.error('WACRM_WEBHOOK_SECRET not configured — rejecting webhook');
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  // ─── Signature verification ─────────────────────────────────────────────
  // wacrm signs with: X-Wacrm-Signature: t=<unix_seconds>,v1=<hex>
  // v1 = HMAC-SHA256(secret, "${t}.${rawBody}")
  const signature = req.headers.get('x-wacrm-signature') ?? '';
  const wacrmEvent = req.headers.get('x-wacrm-event') ?? '';

  const rawBody = await req.text();

  const match = signature.match(/t=(\d+),v1=([0-9a-f]+)/);
  if (!match) {
    console.warn('wacrm-webhook: missing or malformed signature');
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const [, timestampHex, v1Hex] = match;
  const timestamp = Number(timestampHex);
  const now = Date.now() / 1000;
  // Replay protection: reject timestamps more than 5 minutes old
  if (Math.abs(now - timestamp) > 300) {
    console.warn('wacrm-webhook: timestamp too old', { timestamp, now });
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  // Compute HMAC-SHA256
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(WACRM_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  );
  const expectedHex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (!crypto.timingSafeEqual(
    new TextEncoder().encode(expectedHex),
    new TextEncoder().encode(v1Hex.toLowerCase()),
  )) {
    console.warn('wacrm-webhook: signature mismatch');
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  // ─── Parse payload ──────────────────────────────────────────────────────
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const { id: webhookEventId, event, occurred_at, account_id, data } = payload;

  console.log('wacrm-webhook:', {
    webhookEventId,
    event,
    occurred_at,
    account_id,
    hasData: !!data,
  });

  // ─── Forward to SurePath data-gateway ───────────────────────────────────
  // `wacrm_webhook_event` is a PUBLIC_ACTION — no user JWT needed because
  // this edge function already authenticated via HMAC above.
  const db = createClient(SUPABASE_URL, SERVICE_KEY);

  const gatewayRes = await fetch(
    `${SUPABASE_URL}/functions/v1/data-gateway`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // No Authorization header needed for public actions.
      },
      body: JSON.stringify({
        action: 'wacrm_webhook_event',
        params: {
          webhook_event_id: webhookEventId,
          wacrm_event: event,
          occurred_at,
          wacrm_account_id: account_id,
          data,
        },
      },
    },
  );

  const gatewayBody = await gatewayRes.json().catch(() => null);

  if (!gatewayRes.ok) {
    console.error('wacrm-webhook: data-gateway error', gatewayRes.status, gatewayBody);
    return new Response(
      JSON.stringify({ error: 'Upstream error', detail: gatewayBody }),
      { status: 502, headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  }

  return new Response(JSON.stringify({ ok: true, event, webhookEventId }), {
    status: 200,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
