// payments/bills.ts — buat atau pakai ulang satu tagihan online untuk sebuah
// order atau batch B2B. Pemanggil WAJIB sudah memeriksa hak atas order/batch.
//
// Semua data (nominal, nama, telepon, produk) dibaca dari database. Baris
// sp_payments ditulis SEBELUM gateway dipanggil, jadi tidak ada tagihan yang
// hidup di gateway tanpa catatan di SurePath, dan dua permintaan bersamaan
// tidak menghasilkan dua tagihan (indeks unik di migrasi 20261224120000).

import {
  asProviderError, BILL_CURRENCY, BILL_TTL_MINUTES,
  type BillReport, type PaymentProvider,
} from './types.ts';
import { assessBatchPayable, assessOrderPayable, PAYABLE_ORDER_SELECT, refuse, type Refusal } from './payable.ts';
import { applyVerifiedPayment, type ApplyDeps } from './apply.ts';
import { PAYMENT_NOT_AVAILABLE, resolveOnlinePayment, type OnlinePayment } from './settings.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export type BillTarget = { kind: 'order'; id: string } | { kind: 'batch'; id: string };

export interface Bill {
  invoice_url: string;
  external_id: string;
  /** Nama lama yang masih dibaca klien; isinya nomor tagihan di gateway. */
  xendit_invoice_id: string;
  status: 'PENDING';
  expires_at: string | null;
  reused: boolean;
}

export type BillOutcome = { ok: true; bill: Bill } | Refusal;

export interface BillDeps extends ApplyDeps {
  /** Asal web app, untuk halaman kembali setelah bayar. */
  appUrl: string;
  /** Asal Supabase, untuk notifikasi gateway. */
  functionsUrl: string;
  /** Hanya untuk uji; bawaannya membaca sakelar server. */
  resolve?: () => Promise<OnlinePayment>;
}

/** Tautan tidak dibagikan lagi 5 menit sebelum habis. */
const EXPIRY_MARGIN_MS = 5 * 60_000;
/** Tagihan tanpa tautan yang lebih tua dari ini berasal dari proses yang mati. */
const STALE_RESERVATION_MS = 2 * 60_000;

const LIVE = ['PENDING', 'INVOICED'];

export async function createOrReuseBill(deps: BillDeps, target: BillTarget): Promise<BillOutcome> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();

  // Sakelar dulu: bila mati, tidak ada yang dibaca dan gateway tidak dihubungi.
  const online = await (deps.resolve ?? (() => resolveOnlinePayment(db)))();
  if (!online.online) return refuse(503, PAYMENT_NOT_AVAILABLE.code, PAYMENT_NOT_AVAILABLE.error);
  const { provider } = online;

  const fk = target.kind === 'order' ? 'order_id' : 'batch_id';
  const { data: row, error } = target.kind === 'order'
    ? await db.from('sp_policy_orders').select(PAYABLE_ORDER_SELECT).eq('id', target.id).maybeSingle()
    : await db.from('sp_b2b_batches').select('id, batch_number, client_id, company_name, item_count, total_amount, status').eq('id', target.id).maybeSingle();
  if (error) return dbFailure('baca order/batch', error);
  const payable = target.kind === 'order' ? await assessOrderPayable(row) : assessBatchPayable(row);
  if (payable.ok === false) return payable;

  const live = await db.from('sp_payments')
    .select('id, external_id, xendit_invoice_id, invoice_url, amount, provider, expires_at, created_at')
    .eq(fk, target.id).in('status', LIVE).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (live.error) return dbFailure('baca tagihan aktif', live.error);
  if (live.data) {
    const old: Row = live.data;
    const sameBill = old.provider === provider.code && Math.round(Number(old.amount)) === payable.amount;
    const expiry = Date.parse(old.expires_at ?? '');
    const fresh = Number.isFinite(expiry) && expiry - EXPIRY_MARGIN_MS > now.getTime();
    if (old.invoice_url && sameBill && fresh) return { ok: true, bill: toBill(old, true) };
    if (!old.invoice_url && now.getTime() - Date.parse(old.created_at) < STALE_RESERVATION_MS) return inProgress();

    // Tagihan lama tidak dipakai lagi. Tanyakan dulu ke gateway: bila ternyata
    // sudah dibayar (notifikasinya hilang), jangan membuat tagihan kedua.
    if (old.invoice_url && old.provider === provider.code) {
      const settled = await refreshBill(deps, provider, old);
      if (settled === 'UNKNOWN') return refuse(502, 'PAYMENT_STATUS_UNKNOWN', 'Status tagihan sebelumnya belum bisa dipastikan. Coba lagi beberapa menit lagi.');
      if (settled === 'PAID') return refuse(409, 'ALREADY_PAID', 'Pembayaran untuk tagihan ini sudah kami terima.');
    }
    const closed = await db.from('sp_payments').update({ status: 'EXPIRED', updated_at: now.toISOString() })
      .eq('id', old.id).in('status', LIVE);
    if (closed.error) return dbFailure('tutup tagihan lama', closed.error);
  }

  const label = String((target.kind === 'order' ? row.order_number : row.batch_number) ?? target.id);
  const externalId = makeExternalId(label);
  const expiresAt = new Date(now.getTime() + BILL_TTL_MINUTES * 60_000).toISOString();
  const reserved = await db.from('sp_payments').insert({
    [fk]: target.id,
    external_id: externalId,
    provider: provider.code,
    amount: payable.amount,
    currency: BILL_CURRENCY,
    status: 'PENDING',
    expires_at: expiresAt,
  }).select('id').single();
  if (reserved.error?.code === '23505') return inProgress();
  if (reserved.error) return dbFailure('simpan tagihan', reserved.error);

  try {
    const query = `${target.kind === 'order' ? 'order' : 'batch'}=${encodeURIComponent(target.id)}`;
    const created = await provider.createBill({
      externalId,
      amount: payable.amount,
      currency: BILL_CURRENCY,
      description: target.kind === 'order'
        ? `Premi Asuransi ${row.product_name ?? 'SurePath'}`
        : `Premi Asuransi Armada ${row.company_name ?? 'B2B'} (${row.item_count} unit)`,
      customer: target.kind === 'order' ? { name: row.client_name, phone: row.client_phone } : { name: row.company_name },
      ttlMinutes: BILL_TTL_MINUTES,
      expiresAt,
      successUrl: `${deps.appUrl}/payment/success?${query}`,
      failureUrl: `${deps.appUrl}/payment/failed?${query}`,
      notificationUrl: `${deps.functionsUrl}/functions/v1/${provider.code}-webhook`,
    });
    const saved = await db.from('sp_payments').update({
      invoice_url: created.paymentUrl,
      xendit_invoice_id: created.providerBillId,
      updated_at: new Date().toISOString(),
    }).eq('id', reserved.data.id).select('external_id, xendit_invoice_id, invoice_url, expires_at').maybeSingle();
    if (saved.error || !saved.data) return dbFailure('simpan tautan bayar', saved.error);

    if (target.kind === 'batch') {
      const moved = await db.from('sp_b2b_batches').update({ status: 'INVOICED', updated_at: now.toISOString() })
        .eq('id', target.id).in('status', ['SUBMITTED', 'INVOICED']).select('id').maybeSingle();
      if (moved.error || !moved.data) return dbFailure('ubah status batch', moved.error);
    }
    return { ok: true, bill: toBill(saved.data, false) };
  } catch (e) {
    const err = asProviderError(e);
    console.error(`[payments] ${provider.code} gagal membuat tagihan ${externalId}: ${err.code}`);
    await db.from('sp_payments').update({ status: 'FAILED', updated_at: new Date().toISOString() })
      .eq('id', reserved.data.id).neq('status', 'PAID');
    return refuse(502, `PROVIDER_${err.code}`, 'Tautan pembayaran belum bisa dibuat. Belum ada pembayaran yang diproses. Coba lagi beberapa menit lagi.');
  }
}

/** Cek status satu tagihan ke gateway, dan catat bila ternyata sudah dibayar. */
export async function refreshBill(deps: ApplyDeps, provider: PaymentProvider, payment: Row): Promise<'PAID' | 'OPEN' | 'UNKNOWN'> {
  let report: BillReport;
  try {
    report = await provider.fetchStatus({ externalId: payment.external_id, providerBillId: payment.xendit_invoice_id ?? null });
  } catch (e) {
    console.error(`[payments] cek status ${payment.external_id} gagal: ${asProviderError(e).code}`);
    return 'UNKNOWN';
  }
  if (report.state !== 'PAID') return 'OPEN';
  await applyVerifiedPayment(deps, { ...report, provider: provider.code, externalId: payment.external_id });
  return 'PAID';
}

/** Maks. 30 karakter, huruf/angka/strip: batas paling ketat di antara gateway. */
export function makeExternalId(label: string): string {
  const tail = label.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-16);
  return `SP-${tail}-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
}

function toBill(row: Row, reused: boolean): Bill {
  return {
    invoice_url: row.invoice_url,
    external_id: row.external_id,
    xendit_invoice_id: row.xendit_invoice_id ?? row.external_id,
    status: 'PENDING',
    expires_at: row.expires_at ?? null,
    reused,
  };
}

const inProgress = () => refuse(409, 'BILL_IN_PROGRESS', 'Tagihan sedang dibuat. Tunggu sebentar lalu coba lagi.');

function dbFailure(what: string, error: { code?: string } | null): Refusal {
  console.error(`[payments] ${what} gagal:`, error?.code ?? 'tidak ada baris');
  return refuse(500, 'INTERNAL_ERROR', 'Tagihan belum bisa diproses. Coba lagi sebentar lagi.');
}
