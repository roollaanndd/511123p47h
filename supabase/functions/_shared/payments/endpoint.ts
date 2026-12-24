// payments/endpoint.ts — pembungkus Deno untuk fungsi tagihan dan notifikasi.
// create-xendit-invoice, create-doku-invoice, xendit-webhook dan doku-webhook
// hanya memanggil berkas ini, jadi aturannya satu untuk semua gateway.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../cors.ts';
import { verifyAuth } from '../auth.ts';
import { createOrReuseBill } from './bills.ts';
import { billDeps, onBillExpired, onPaymentApplied } from './effects.ts';
import { handleProviderNotification } from './notification.ts';
import { PAYMENT_NOT_AVAILABLE, resolveOnlinePayment } from './settings.ts';

const env = (name: string) => Deno.env.get(name) ?? '';

export function serviceClient() {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
}

export type JsonReply = (body: unknown, status?: number) => Response;

/** CORS, body dan sesi untuk fungsi tagihan. Sakelar mati dijawab 503 sebelum apa pun dibaca. */
export function serveBilling(
  name: string,
  // deno-lint-ignore no-explicit-any
  handle: (c: { req: Request; body: any; caller: any; db: any; json: JsonReply }) => Promise<Response>,
): void {
  Deno.serve(async (req) => {
    const CORS = corsHeaders(req.headers.get('origin'));
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    const json: JsonReply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
    try {
      const { caller, errorResponse } = await verifyAuth(req, env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), env('SUPABASE_SERVICE_ROLE_KEY'), CORS);
      if (errorResponse) return errorResponse;
      const db = serviceClient();
      if (!(await resolveOnlinePayment(db)).online) return json(PAYMENT_NOT_AVAILABLE, 503);
      const body = await req.json().catch(() => ({}));
      return await handle({ req, body, caller, db, json });
    } catch (e) {
      console.error(`${name}:`, e instanceof Error ? e.message : String(e));
      return json({ error: 'Tagihan belum bisa diproses. Coba lagi sebentar lagi.', code: 'INTERNAL_ERROR' }, 500);
    }
  });
}

/** Tagihan satu order untuk pemiliknya (agen/nasabah) atau staf SurePath. */
export function serveOrderBill(name: string): void {
  serveBilling(name, async ({ body, caller, db, json }) => {
    const orderId = String(body?.order_id ?? '');
    if (!orderId) return json({ error: 'order_id wajib diisi' }, 400);
    const { data: order, error } = await db.from('sp_policy_orders').select('id, agent_id, client_id').eq('id', orderId).maybeSingle();
    if (error) throw new Error(`baca order gagal (${error.code})`);
    const mine = [caller.authId, caller.profileId].filter(Boolean);
    // Order milik orang lain dijawab sama dengan order yang tidak ada.
    if (!order || !(mine.includes(order.agent_id) || mine.includes(order.client_id) || (caller.isAdmin && caller.role !== 'INSURANCE_ADMIN'))) {
      return json({ error: 'Order tidak ditemukan', code: 'NOT_FOUND' }, 404);
    }
    const r = await createOrReuseBill(billDeps(db), { kind: 'order', id: order.id });
    return r.ok ? json(r.bill) : json({ error: r.error, code: r.code }, r.status);
  });
}

/** Notifikasi server ke server dari satu gateway. */
export function serveProviderWebhook(providerCode: string): void {
  Deno.serve(async (req) => {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    const db = serviceClient();
    const reply = await handleProviderNotification(
      providerCode,
      // Tanda tangan dihitung atas path publik; runtime bisa melihat path lain.
      { headers: req.headers, rawBody: await req.text(), path: `/functions/v1/${providerCode}-webhook` },
      { db, onPaid: onPaymentApplied, onExpired: (p) => onBillExpired(db, p) },
    );
    return new Response(reply.body, { status: reply.status });
  });
}
