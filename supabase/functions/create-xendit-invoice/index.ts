import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { trailCaller } from '../_shared/trail.ts';
import { createOrReuseOrderInvoice } from '../_shared/xenditOrderInvoice.ts';

// ─── Create Xendit Invoice ───────────────────────────────────────────────────
//
// SECURITY: This function previously trusted the client-supplied `total_premium`,
// `client_name`, `client_email`, `client_phone`, and `order_id` verbatim. A
// malicious user could create an invoice for someone else's order with a
// tampered amount, pay it, and have the order marked UNDER_REVIEW + commission
// credited at the (fraudulent) amount stored on the order row.
//
// Fixed flow:
//   1. Verify the caller is authenticated AND owns the order (agent_id or
//      client_id match) — never trust the request body's order_id alone.
//   2. Fetch `total_premium`, `client_*`, `product_name` from sp_policy_orders
//      in the DB. Ignore any client-supplied values for these fields.
//   3. Use the DB-sourced amount for the Xendit invoice.
//   4. Redact Xendit error details in the response (log full error server-side).
//   5. (SPPA) Agent-wizard orders need the customer's SPPA consent first —
//      enforced in _shared/xenditOrderInvoice.ts.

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

    // ── Auth + ownership verification ──────────────────────────────────────
    // Use serviceKey so verifyAuth can look up the caller's role via sp_users.
    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller) {
      return json(CORS, { error: 'Unauthorized' }, 401);
    }

    // ── Fetch the order from the DB (service_role bypasses RLS) ────────────
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, trailCaller('fn:create-xendit-invoice', caller));
    const { data: order, error: orderErr } = await supabase
      .from('sp_policy_orders')
      .select('id, agent_id, client_id')
      .eq('id', order_id)
      .maybeSingle();

    if (orderErr) {
      console.error('create-xendit-invoice: order fetch error:', orderErr);
      return json(CORS, { error: 'Could not load order' }, 500);
    }
    if (!order) {
      return json(CORS, { error: 'Order not found' }, 404);
    }

    // Ownership: caller must be the agent or the client on the order.
    // Admins can also create invoices for any order (for support scenarios).
    const isOwner = order.agent_id === caller.authId || order.client_id === caller.authId;
    if (!isOwner && !caller.isAdmin) {
      return json(CORS, { error: 'Forbidden: you do not own this order' }, 403);
    }

    // Status, persetujuan SPPA, invoice aktif, nominal dan panggilan Xendit
    // ada di satu tempat (_shared/xenditOrderInvoice.ts), dipakai juga oleh
    // halaman konfirmasi SPPA nasabah. Order wizard agen hanya bisa ditagih
    // setelah nasabah menyetujui SPPA (409 SPPA_CONSENT_REQUIRED).
    const outcome = await createOrReuseOrderInvoice(supabase, String(order.id));
    return json(CORS, outcome.body, outcome.status);
  } catch (err) {
    console.error('create-xendit-invoice error:', err);
    return json(CORS, { error: 'Internal error' }, 500);
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
