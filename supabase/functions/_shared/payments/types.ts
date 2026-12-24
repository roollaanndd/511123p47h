// payments/types.ts — kontrak penyedia pembayaran (payment gateway).
//
// Inti pembayaran (bills.ts, apply.ts, notification.ts) hanya mengenal tipe di
// berkas ini. Menambah gateway = menulis satu adapter yang memenuhi
// PaymentProvider dan lulus uji kontrak
// (services/__tests__/payments/providerContract.ts), lalu mendaftarkannya di
// registry.ts. Lihat docs/PAYMENT_READINESS.md.

/** SurePath hanya menagih dalam rupiah, tanpa desimal. */
export const BILL_CURRENCY = 'IDR';
/** Umur satu tagihan online. */
export const BILL_TTL_MINUTES = 24 * 60;
/** Batas waktu setiap panggilan ke gateway. */
export const PROVIDER_TIMEOUT_MS = 12_000;

export interface CreateBillInput {
  /** Nomor tagihan milik SurePath (sp_payments.external_id), unik per tagihan. */
  externalId: string;
  /** Rupiah bulat, selalu dari database. */
  amount: number;
  currency: typeof BILL_CURRENCY;
  description: string;
  customer: { name?: string | null; phone?: string | null };
  ttlMinutes: number;
  expiresAt: string;
  successUrl: string;
  failureUrl: string;
  /** Selalu di host Supabase, bukan myinsurepath.com. */
  notificationUrl: string;
}

export interface CreatedBill {
  /** Nomor tagihan di sisi gateway, bila ada. */
  providerBillId: string | null;
  /** Halaman bayar https milik gateway. Adapter melempar NO_PAYMENT_LINK bila tidak ada. */
  paymentUrl: string;
}

export type BillState = 'PAID' | 'PENDING' | 'EXPIRED' | 'FAILED' | 'NOT_FOUND';

/** Keadaan tagihan menurut gateway, dari notifikasi sah atau dari cek status. */
export interface BillReport {
  externalId: string;
  state: BillState;
  /** Jumlah yang benar-benar diterima. null = tidak terbaca (dianggap tidak cocok). */
  amount: number | null;
  currency: string | null;
  method: string | null;
  paidAt: string | null;
}

export interface RawNotification {
  headers: Headers;
  /** Isi mentah, belum di-parse: tanda tangan dihitung atas teks ini. */
  rawBody: string;
  /** Path publik fungsi, mis. /functions/v1/doku-webhook. */
  path: string;
}

export type NotificationVerdict =
  | { ok: true; report: BillReport }
  | { ok: false; reason: 'BAD_SIGNATURE' | 'MALFORMED' };

export interface PaymentProvider {
  readonly code: string;
  createBill(input: CreateBillInput): Promise<CreatedBill>;
  /** Tanda tangan diperiksa lebih dulu; isi tidak dibaca bila tidak sah. */
  readNotification(raw: RawNotification): Promise<NotificationVerdict>;
  fetchStatus(ref: { externalId: string; providerBillId: string | null }): Promise<BillReport>;
}

export type ProviderErrorCode = 'TIMEOUT' | 'REJECTED' | 'NO_PAYMENT_LINK' | 'UNAVAILABLE';

export class PaymentProviderError extends Error {
  constructor(readonly code: ProviderErrorCode, message: string) {
    super(message);
    this.name = 'PaymentProviderError';
  }
}

/** Membaca satu setelan/kunci server. String kosong = tidak ada. */
export type SettingReader = (name: string) => Promise<string>;

export interface ProviderFactory {
  readonly code: string;
  /** null bila kunci belum lengkap. */
  load(read: SettingReader): Promise<PaymentProvider | null>;
}

export type ProviderRegistry = Readonly<Record<string, ProviderFactory>>;

/** Rupiah bulat dari angka/teks gateway; null bila tidak terbaca. */
export function parseIdr(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(typeof v === 'string' ? v.replace(/,/g, '') : v);
  return Number.isFinite(n) ? n : null;
}

/** Hanya tautan https yang boleh diberikan ke nasabah. */
export function requirePaymentUrl(v: unknown): string {
  if (typeof v === 'string') {
    try {
      if (new URL(v).protocol === 'https:') return v;
    } catch { /* bukan URL */ }
  }
  throw new PaymentProviderError('NO_PAYMENT_LINK', 'Gateway tidak memberi tautan bayar');
}

/** Ubah kegagalan jaringan/timeout menjadi PaymentProviderError. */
export function asProviderError(e: unknown): PaymentProviderError {
  if (e instanceof PaymentProviderError) return e;
  const name = (e as { name?: string } | null)?.name ?? '';
  return name === 'TimeoutError' || name === 'AbortError'
    ? new PaymentProviderError('TIMEOUT', 'Gateway tidak menjawab tepat waktu')
    : new PaymentProviderError('UNAVAILABLE', 'Gateway tidak bisa dihubungi');
}
