// payments/effects.ts — kabar setelah pembayaran tercatat: admin, agen,
// nasabah, dan penanggung. Dipisah dari apply.ts supaya inti uang bisa diuji
// tanpa Deno. Tidak ada satu pun langkah di sini yang memindahkan uang atau
// mengubah status order; komisi dan koin dicairkan trigger database.

import { dispatchInsurerReviewEmail, dispatchPaymentEmails } from '../emailNotify.ts';
import { dispatchAutomatedWhatsApp } from '../waNotify.ts';
import { logB2BActivity } from '../b2bActivityLog.ts';
import { notifyAdmin } from './refunds.ts';
import type { PaidEvent } from './apply.ts';
import type { BillDeps } from './bills.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const SIGN = '\n\nPT Ruang Proteksi Indonesia';

/** Dependensi produksi untuk createOrReuseBill dan applyVerifiedPayment. */
// deno-lint-ignore no-explicit-any
export function billDeps(db: any): BillDeps {
  return {
    db,
    appUrl: (Deno.env.get('APP_URL') || 'https://myinsurepath.com').replace(/\/+$/, ''),
    functionsUrl: (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, ''),
    onPaid: onPaymentApplied,
  };
}

export async function onPaymentApplied(e: PaidEvent): Promise<void> {
  await (e.kind === 'batch' ? onBatchPaid(e) : onOrderPaid(e));
}

async function onOrderPaid({ db, target: order, amount, method }: PaidEvent): Promise<void> {
  const paid = rp(amount);
  // Pembayaran tidak mengubah status review. Bila order masih perlu ditinjau,
  // penanggung menerima tautan review seperti sebelumnya.
  const needsReview = order.status === 'SUBMITTED' || order.status === 'UNDER_REVIEW';
  const reviewUrl = needsReview && order.insurer_id ? await ensureReviewUrl(db, order.id) : null;

  await notifyAdmin(db, {
    type: 'PAYMENT_CONFIRMED',
    title: `Pembayaran diterima (${order.order_number ?? ''})`,
    body: `Premi ${order.product_name ?? 'asuransi'} untuk ${order.client_name ?? 'nasabah'} sebesar ${paid} sudah lunas.${needsReview ? ' Order masih menunggu peninjauan.' : ''}`,
    orderId: order.id,
    metadata: { amount, payment_method: method, insurer_name: order.insurer_name ?? null },
  });
  dispatchPaymentEmails({
    orderId: String(order.id), orderNumber: order.order_number, clientName: order.client_name,
    clientEmail: order.client_email, productName: order.product_name, agentId: order.agent_id, amount,
  });
  dispatchInsurerReviewEmail({ orderId: String(order.id), reviewUrl });

  if (order.client_phone) {
    dispatchAutomatedWhatsApp({
      phone: String(order.client_phone),
      contact_name: String(order.client_name ?? 'Nasabah SurePath'),
      event_type: 'PAYMENT_CONFIRMED',
      template_params: [String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah'), paid],
      message: `*Pembayaran premi diterima*\n\nHalo ${order.client_name ?? 'Nasabah'}, pembayaran premi ${order.product_name ?? 'asuransi'} (*${order.order_number ?? ''}*) sebesar *${paid}* sudah kami terima. Perlindungan berlaku setelah polis resmi dari perusahaan asuransi terbit.${SIGN}`,
    });
  }

  if (order.agent_id) {
    await db.from('sp_notifications').insert({
      agent_id: order.agent_id,
      type: 'SYSTEM',
      title: `Pembayaran diterima (${order.order_number ?? ''})`,
      body: `Premi ${order.product_name ?? 'asuransi'} untuk ${order.client_name ?? 'nasabah'} sebesar ${paid} sudah lunas.${needsReview ? ' Order masih ditinjau.' : ''}`,
      metadata: { link: 'quotes', order_id: order.id },
      read: false,
    });
    const { data: seller } = await db.from('sp_users').select('name, phone, role, upline_id').eq('id', order.agent_id).maybeSingle();
    if (seller?.role === 'AGENT' && seller.phone) {
      dispatchAutomatedWhatsApp({
        phone: String(seller.phone),
        contact_name: String(seller.name ?? 'Mitra SurePath'),
        event_type: 'PAYMENT_CONFIRMED',
        template_params: [String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah'), paid],
        message: `*Pembayaran lunas (${order.order_number ?? ''})*\n\nPremi ${order.product_name ?? 'asuransi'} atas nama *${order.client_name ?? 'Nasabah'}* senilai *${paid}* sudah diterima.${SIGN}`,
      });
    }
    // Pada pembelian mandiri, agent_id berisi id nasabah itu sendiri.
    if (seller?.role === 'CUSTOMER' && seller.upline_id) await rewardReferral(db, order, seller.upline_id);
  }

  if (reviewUrl) await sendInsurerWhatsApp(db, order, reviewUrl, paid);
}

// deno-lint-ignore no-explicit-any
async function ensureReviewUrl(db: any, orderId: string): Promise<string | null> {
  const { data: existing } = await db.from('sp_review_tokens').select('review_url')
    .eq('order_id', orderId).is('insurer_action', null).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (existing?.review_url) return existing.review_url;
  const token = crypto.randomUUID();
  const reviewUrl = `https://myinsurepath.com/review/${token}`;
  const { error } = await db.from('sp_review_tokens').insert({
    token, order_id: orderId, review_url: reviewUrl,
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
  if (error) {
    console.error('[payments] tautan review gagal dibuat:', error.code ?? 'tidak diketahui');
    return null;
  }
  return reviewUrl;
}

// deno-lint-ignore no-explicit-any
async function sendInsurerWhatsApp(db: any, order: Row, reviewUrl: string, paid: string): Promise<void> {
  const clean = order.ai_score == null || (Number(order.ai_score) >= 80 && order.ai_verdict !== 'REJECTED');
  if (!clean) return;
  const { data: ins } = await db.from('sp_insurers').select('name, pic_name, pic_phone, contact_whatsapp').eq('id', order.insurer_id).maybeSingle();
  const phone = ins?.contact_whatsapp || ins?.pic_phone;
  if (!phone) return;
  const name = ins.name ?? order.insurer_name ?? 'Asuransi';
  dispatchAutomatedWhatsApp({
    phone: String(phone),
    contact_name: String(ins.pic_name || name),
    event_type: 'INSURER_FOLLOWUP',
    template_params: [String(name), String(order.order_number ?? ''), String(order.client_name ?? 'Nasabah')],
    message: `*Pengajuan polis lunas, siap ditinjau*\n\nHalo tim *${name}*, order berikut sudah lunas:\n- No. Order: *${order.order_number ?? ''}*\n- Produk: ${order.product_name ?? '-'}\n- Nasabah: ${order.client_name ?? '-'}\n- Premi: *${paid}*\n\nTautan review:\n${reviewUrl}${SIGN}`,
  });
  const { error } = await db.from('sp_insurer_activity_log').insert({
    insurer_id: order.insurer_id,
    order_id: order.id,
    action: 'AUTO_DISPATCHED_AFTER_PAYMENT',
    details: { order_number: order.order_number, ai_score: order.ai_score ?? null },
  });
  if (error) console.error('[payments] log penanggung gagal:', error.code ?? 'tidak diketahui');
}

/** Hadiah referral dua sisi, sekali per pasangan (UNIQUE referrer_id, referee_id). */
// deno-lint-ignore no-explicit-any
async function rewardReferral(db: any, order: Row, referrerId: string): Promise<void> {
  const { data: existing } = await db.from('sp_referral_rewards').select('id')
    .eq('referrer_id', referrerId).eq('referee_id', order.agent_id).limit(1).maybeSingle();
  if (existing) return;
  const base = {
    referrer_id: referrerId, referee_id: order.agent_id, order_id: order.id,
    reward_type: 'DISCOUNT_TOKEN', reward_amount: 25_000, status: 'ISSUED',
    issued_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 180 * 86_400_000).toISOString(),
    notes: `Hadiah referral untuk order ${order.order_number ?? ''}`,
  };
  // Dua insert terpisah seperti sebelumnya: baris kedua boleh ditolak
  // constraint tanpa membatalkan baris pertama.
  await db.from('sp_referral_rewards').insert({ ...base, reward_recipient: 'REFERRER' });
  await db.from('sp_referral_rewards').insert({ ...base, reward_recipient: 'REFEREE' });
  await db.from('sp_notifications').insert([
    {
      agent_id: referrerId, type: 'SYSTEM', read: false,
      title: 'Hadiah referral diterima',
      body: 'Temanmu sudah membeli polis pertama. Kamu mendapat diskon Rp 25.000 untuk perpanjangan polis berikutnya.',
      metadata: { reward_type: 'referral_referrer' },
    },
    {
      agent_id: order.agent_id, type: 'SYSTEM', read: false,
      title: 'Bonus referral diterima',
      body: 'Kamu mendapat diskon Rp 25.000 untuk pembelian polis berikutnya.',
      metadata: { reward_type: 'referral_referee' },
    },
  ]);
}

async function onBatchPaid({ db, target: batch, amount, method }: PaidEvent): Promise<void> {
  const paid = rp(amount);
  await notifyAdmin(db, {
    type: 'B2B_BULK_PAID',
    title: `Pembayaran batch B2B diterima (${batch.batch_number ?? ''})`,
    body: `${batch.company_name ?? 'Klien B2B'} sudah membayar ${paid} untuk ${batch.item_count} unit. Batch siap diterbitkan polisnya.`,
    metadata: { batch_id: batch.id, amount, payment_method: method },
  });
  await db.from('sp_notifications').insert({
    agent_id: batch.client_id,
    type: 'B2B_BULK_PAID_CLIENT',
    title: `Pembayaran diterima (${batch.batch_number ?? ''})`,
    body: `Pembayaran ${paid} untuk ${batch.item_count} unit sudah kami terima. Polis diterbitkan setelah dokumen dari penanggung kami terima.`,
    metadata: { batch_id: batch.id, amount, payment_method: method, link: 'b2b' },
    read: false,
  });
  const { data: pic } = await db.from('sp_users').select('name, phone').eq('id', batch.client_id).maybeSingle();
  if (pic?.phone) {
    dispatchAutomatedWhatsApp({
      phone: String(pic.phone),
      contact_name: String(pic.name ?? batch.company_name ?? 'Klien B2B'),
      event_type: 'PAYMENT_CONFIRMED',
      message: `*Pembayaran batch lunas (${batch.batch_number ?? ''})*\n\nPembayaran *${paid}* untuk *${batch.item_count} unit* sudah kami terima. Polis diterbitkan oleh penanggung.${SIGN}`,
    });
  }
  logB2BActivity(db, {
    clientId: batch.client_id, batchId: batch.id, batchNumber: batch.batch_number,
    actorRole: 'SYSTEM', actorEmail: null, action: 'bulk_paid',
    summary: `${batch.company_name ?? 'Klien B2B'} melunasi ${batch.batch_number} senilai ${paid} (${batch.item_count} unit).`,
    detail: { amount, payment_method: method },
  });
}

/** Tagihan habis: agen diberi tahu, batch bisa ditagih ulang. */
// deno-lint-ignore no-explicit-any
export async function onBillExpired(db: any, payment: { order_id: string | null; batch_id: string | null }): Promise<void> {
  if (payment.order_id) {
    const { data: order } = await db.from('sp_policy_orders').select('agent_id, order_number, client_name, payment_status').eq('id', payment.order_id).maybeSingle();
    if (order?.agent_id && order.payment_status !== 'PAID') {
      await db.from('sp_notifications').insert({
        agent_id: order.agent_id, type: 'SYSTEM', read: false,
        title: `Tautan bayar habis (${order.order_number ?? ''})`,
        body: `Tautan pembayaran untuk ${order.client_name ?? 'nasabah'} sudah tidak berlaku. Buat tautan baru bila masih diperlukan.`,
        metadata: { link: 'quotes', order_id: payment.order_id },
      });
    }
  }
  if (payment.batch_id) {
    const { data: batch } = await db.from('sp_b2b_batches')
      .update({ status: 'SUBMITTED', updated_at: new Date().toISOString() })
      .eq('id', payment.batch_id).eq('status', 'INVOICED')
      .select('id, batch_number, client_id').maybeSingle();
    if (batch) {
      logB2BActivity(db, {
        clientId: batch.client_id, batchId: batch.id, batchNumber: batch.batch_number,
        actorRole: 'SYSTEM', actorEmail: null, action: 'bulk_invoice_expired',
        summary: `Tagihan ${batch.batch_number} habis masa berlakunya; batch bisa ditagih ulang.`,
        detail: {},
      });
    }
  }
}
