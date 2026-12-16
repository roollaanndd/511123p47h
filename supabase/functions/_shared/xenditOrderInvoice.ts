// xenditOrderInvoice.ts — buat (atau pakai ulang) invoice Xendit untuk satu
// order polis. Dipakai oleh:
//   • create-xendit-invoice  (agen / nasabah login / admin, setelah cek pemilik),
//   • data-gateway confirm_public_sppa (nasabah dari tautan SPPA, setelah
//     persetujuan dicatat).
// Pemanggil WAJIB sudah memastikan berhak atas order ini; modul ini hanya
// menegakkan aturan order (status, persetujuan SPPA, nominal).
//
// Semua data (nominal, nama, telepon, produk) diambil dari database, tidak
// pernah dari permintaan klien. Pembayaran hanya lewat Xendit.

import { evaluateConsentGate, SPPA_ORDER_COLUMNS } from './sppaConsent.ts';

export type InvoiceOutcome =
  | { ok: true; status: 200; body: { invoice_url: string; xendit_invoice_id: string; external_id: string; status: string; reused?: boolean } }
  | { ok: false; status: number; body: { error: string; code?: string } };

const ORDER_SELECT = Array.from(new Set([
  'id', 'order_number', 'agent_id', 'client_id', 'client_name', 'client_phone', 'product_name',
  'total_premium', 'status', 'deleted_at', ...SPPA_ORDER_COLUMNS,
])).join(', ');

// deno-lint-ignore no-explicit-any
export async function createOrReuseOrderInvoice(db: any, orderId: string): Promise<InvoiceOutcome> {
  const fail = (status: number, error: string, code?: string): InvoiceOutcome =>
    ({ ok: false, status, body: code ? { error, code } : { error } });

  const { data: order, error: orderErr } = await db
    .from('sp_policy_orders')
    .select(ORDER_SELECT)
    .eq('id', orderId)
    .maybeSingle();
  if (orderErr) {
    console.error('xenditOrderInvoice: order fetch error:', orderErr);
    return fail(500, 'Could not load order');
  }
  if (!order || order.deleted_at) return fail(404, 'Order not found');

  // Hanya order SUBMITTED yang bisa ditagih (status lain sudah lewat tahap
  // bayar, dibatalkan, atau ditolak).
  if (order.status !== 'SUBMITTED') {
    return fail(409, `Order is not in a payable state (status: ${order.status})`, 'NOT_PAYABLE');
  }

  // SPPA: order wizard agen hanya bisa ditagih setelah nasabah (atau agen
  // dengan atestasi) menyetujui isi SPPA yang sama dengan isi order sekarang.
  const gate = await evaluateConsentGate(order);
  if (!gate.ok) return fail(409, gate.error, gate.code);

  // Satu invoice aktif per order — pakai ulang PENDING/INVOICED yang ada.
  const { data: liveInvoice, error: liveErr } = await db
    .from('sp_payments')
    .select('id, invoice_url, xendit_invoice_id, external_id, status')
    .eq('order_id', order.id)
    .in('status', ['PENDING', 'INVOICED'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (liveErr) {
    console.error('xenditOrderInvoice: live invoice lookup error:', liveErr);
    return fail(500, 'Could not check existing invoices');
  }
  if (liveInvoice?.invoice_url) {
    return {
      ok: true,
      status: 200,
      body: {
        invoice_url: liveInvoice.invoice_url,
        xendit_invoice_id: liveInvoice.xendit_invoice_id,
        external_id: liveInvoice.external_id,
        status: liveInvoice.status,
        reused: true,
      },
    };
  }

  const totalPremium = Number(order.total_premium);
  if (!Number.isFinite(totalPremium) || totalPremium <= 0) {
    console.error(`xenditOrderInvoice: order ${orderId} has invalid total_premium=${order.total_premium}`);
    return fail(500, 'Order amount is invalid');
  }
  // Minimum invoice Xendit Rp1.000
  if (totalPremium < 1000) return fail(400, 'Order amount below minimum (Rp 1,000)');

  const [xskRes, appUrlRes] = await Promise.all([
    db.rpc('get_app_secret', { secret_name: 'XENDIT_SECRET_KEY' }),
    db.rpc('get_app_secret', { secret_name: 'APP_URL' }),
  ]);
  const XENDIT_SECRET_KEY = Deno.env.get('XENDIT_SECRET_KEY') || xskRes?.data || '';
  const APP_URL = Deno.env.get('APP_URL') || appUrlRes?.data || 'https://myinsurepath.com';
  if (!XENDIT_SECRET_KEY) {
    console.error('xenditOrderInvoice: XENDIT_SECRET_KEY not configured');
    return fail(500, 'Payment service not configured');
  }

  const external_id = `${order.order_number ?? order.id}-${Date.now()}`;
  const customerPhone = order.client_phone
    ? `+62${String(order.client_phone).replace(/^0/, '').replace(/\D/g, '')}`
    : undefined;

  const xenditPayload: Record<string, unknown> = {
    external_id,
    amount: totalPremium,
    description: `Premi Asuransi – ${order.product_name ?? 'PT Ruang Proteksi Indonesia'}`,
    invoice_duration: 86400, // 24 jam
    currency: 'IDR',
    customer: {
      given_names: order.client_name ?? 'Customer',
      mobile_number: customerPhone,
      // email sengaja tidak dikirim (lihat catatan keamanan di create-xendit-invoice).
    },
    customer_notification_preference: {
      invoice_created: ['whatsapp'],
      invoice_reminder: ['whatsapp'],
      invoice_paid: ['whatsapp'],
    },
    items: [
      {
        name: order.product_name ?? 'Insurance Premium',
        quantity: 1,
        price: totalPremium,
        category: 'Insurance',
      },
    ],
    payment_methods: ['VIRTUAL_ACCOUNT', 'QR_CODE', 'EWALLET', 'CREDIT_CARD'],
    success_redirect_url: `${APP_URL}/payment/success?order=${order.id}`,
    failure_redirect_url: `${APP_URL}/payment/failed?order=${order.id}`,
  };

  const xenditRes = await fetch('https://api.xendit.co/v2/invoices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${btoa(XENDIT_SECRET_KEY + ':')}`,
    },
    body: JSON.stringify(xenditPayload),
  });
  if (!xenditRes.ok) {
    const errText = await xenditRes.text();
    console.error('xenditOrderInvoice: Xendit API error:', xenditRes.status, errText);
    return fail(502, 'Payment provider error');
  }

  const xenditData = await xenditRes.json();
  const { id: xendit_invoice_id, invoice_url, status } = xenditData;

  const { error: dbErr } = await db.from('sp_payments').insert({
    order_id: order.id,
    external_id,
    xendit_invoice_id,
    invoice_url,
    amount: totalPremium,
    currency: 'IDR',
    status: status ?? 'PENDING',
  });
  if (dbErr) {
    // Invoice sudah dibuat dan nasabah butuh URL-nya; webhook berikutnya
    // merekonsiliasi.
    console.error('xenditOrderInvoice: DB insert error:', dbErr);
  }

  return { ok: true, status: 200, body: { invoice_url, xendit_invoice_id, external_id, status: 'PENDING' } };
}
