// Polis yang ditutup di luar aplikasi: panggilan ke gateway dan kalimat yang
// dibaca orang. Aturan uang dan izinnya di supabase/functions/_shared/offlinePolicy.ts
// dan di database; layar hanya menampilkan hasilnya.
import { callGateway } from './db';
import type {
  DocumentKind, DrawnPart, OfflineFields, OfflineRate, OfflineStatus, ProductLine,
} from '../supabase/functions/_shared/offlinePolicy';
import { CHANNELS, DOCUMENT_KINDS, FILE_MIMES, MAX_FILE_BYTES, PAYERS } from '../supabase/functions/_shared/offlinePolicy';

export type { DocumentKind, DrawnPart, OfflineFields, OfflineRate, OfflineStatus, ProductLine };

export interface OfflinePayment {
  id: string; amount: number; status: string; paid_at: string; payee: 'SUREPATH' | 'INSURER'; payer_kind: keyof typeof PAYERS; payer_name: string | null;
  by: string | null; approved_by: string | null; approved_at: string | null; decision_note: string | null; bank_reference?: string | null; mine?: boolean;
}
export interface OfflineEvent {
  id: number; at: string; occurred_on: string | null; kind: string; visibility: 'ALL' | 'INTERNAL'; channel: string | null; note: string | null; document_id: string | null;
  data: Record<string, unknown>; by: string | null;
}
export interface OfflineDocument { id: string; kind: DocumentKind; file_name: string; mime: string; size_bytes: number; created_at: string; by: string | null }
export interface OfflineOrderFacts { id: string; order_number: string; status: string; payment_status: string; paid_at: string | null; issued_at: string | null; commission_credited_at: string | null; earnings_hold: boolean; policy_document_url: string | null }
export interface OfflineCase extends OfflineFields {
  id: string; case_number: string; source: 'ADMIN' | 'AGENT'; status: OfflineStatus; version: number; order_id: string | null;
  total_premium: number; commission_rate: number | null; commission_rate_source: OfflineRate['source'] | null; commission_rate_reason: string | null; commission_amount: number | null;
  coin_rate: number | null; coin_reward: number | null; insurer_commission_rate?: number | null; insurer_income_rate?: number; hold_until_insurer_pays: boolean;
  submitted_at: string | null; decided_at: string | null; decision_note: string | null; cancel_reason: string | null; cancel_kind?: string | null;
  commission_shortfall?: number; coin_shortfall?: number; created_at: string; updated_at: string;
  insurer_name: string | null; agent: { id: string; name: string; agent_code: string | null; tier?: string | null } | null;
  documents: OfflineDocument[]; payments: OfflinePayment[]; paid_total: number; pending_total: number; events: OfflineEvent[];
  order: OfflineOrderFacts | null; drawn: { parts: DrawnPart[]; left: number };
  warnings?: string[]; missing?: Array<{ field: string; label: string }>;
  people?: Record<'created' | 'submitted' | 'decided' | 'cancel_requested' | 'cancelled', string | null>;
  can?: { edit: boolean; decide: boolean; decide_blocked: 'SELF' | 'ROLE' | 'EXCEPTION' | null; pay: boolean; release: boolean; cancel: boolean; decide_cancel: boolean };
}
export interface OfflineRow {
  id: string; case_number: string; source: 'ADMIN' | 'AGENT'; status: OfflineStatus; client_name: string; product_line: ProductLine; policy_number: string | null; insurer_name: string | null;
  agent: { id: string; name: string; agent_code: string | null } | null; total_premium: number; paid_total: number; commission_amount: number | null; coin_reward: number | null;
  payments_waiting: number; payments_waiting_me: number; mine: boolean; issued_date: string | null; created_at: string; updated_at: string;
  order: { id: string; order_number: string; payment_status: string; commission_credited_at: string | null; earnings_hold: boolean } | null;
}
export interface OfflineQuote {
  total_premium?: number; commission_rate?: number | null; commission_rate_source?: OfflineRate['source'] | null; commission_amount?: number | null; coin_rate?: number; coin_reward?: number | null;
  insurer_commission_rate?: number | null; suggested?: OfflineRate | null; errors: Record<string, string>;
}

/** Galat yang membawa kolom mana yang harus diperbaiki. */
export class OfflineError extends Error {
  constructor(message: string, readonly code?: string, readonly fields: Record<string, string> = {}) { super(message); }
}
async function panggil<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await callGateway(action, params);
  if (res.error) {
    const isi = res as { error: string; code?: string; fields?: Record<string, string> };
    const terbaca = !/[_{}]|\b(error|failed|invalid|unknown|forbidden|fetch)\b/i.test(isi.error);
    throw new OfflineError(terbaca ? isi.error : 'Belum berhasil. Periksa koneksi Anda, lalu coba lagi.', isi.code, isi.fields);
  }
  // Jawaban kosong bukan data: layar menampilkan pesan, bukan ikut mati.
  if (res.data == null) throw new OfflineError('Belum berhasil dimuat. Coba lagi.');
  return res.data as T;
}

export const listOfflinePolicies = async () => { const d = await panggil<unknown>('admin_list_offline_policies'); return Array.isArray(d) ? d as OfflineRow[] : []; };
export const getOfflinePolicy = (id: string) => panggil<OfflineCase>('admin_get_offline_policy', { id });
export const quoteOfflinePolicy = (isi: Record<string, unknown>) => panggil<OfflineQuote>('admin_quote_offline_policy', isi);
export const saveOfflinePolicy = (isi: Record<string, unknown>) => panggil<OfflineCase>('admin_save_offline_policy', isi);
export const submitOfflinePolicy = (id: string, version: number) => panggil<OfflineCase>('admin_submit_offline_policy', { id, version });
export const decideOfflinePolicy = (id: string, version: number, decision: 'APPROVE' | 'RETURN' | 'REJECT', note: string, payment_ids: string[] = []) =>
  panggil<OfflineCase>('admin_decide_offline_policy', { id, version, decision, note, payment_ids });
export const addOfflinePayment = (isi: Record<string, unknown>) => panggil<OfflineCase>('admin_add_offline_payment', isi);
export const decideOfflinePayment = (payment_id: string, approve: boolean, note = '') => panggil<OfflineCase>('admin_decide_offline_payment', { payment_id, approve, note });
export const releaseOfflineCommission = (id: string, received_on: string, reference: string) => panggil<OfflineCase>('admin_release_offline_commission', { id, received_on, reference });
export const requestCancelOffline = (id: string, kind: 'SALAH_CATAT' | 'POLIS_BATAL', reason: string) => panggil<OfflineCase>('admin_request_cancel_offline_policy', { id, kind, reason });
export const decideCancelOffline = (id: string, approve: boolean, note = '') => panggil<OfflineCase>('admin_decide_cancel_offline_policy', { id, approve, note });
export const addOfflineNote = (isi: Record<string, unknown>) => panggil<OfflineCase>('admin_add_offline_note', isi);
export const askAgentOffline = (id: string, note: string) => panggil<OfflineCase>('admin_ask_agent_offline_policy', { id, note });
export const closeOfflinePolicy = (id: string, version: number, note: string) => panggil<OfflineCase>('admin_close_offline_policy', { id, version, note });
export async function listMyOfflinePolicies(): Promise<{ rows: OfflineCase[]; can_report: boolean }> {
  const d = await panggil<{ rows?: unknown; can_report?: unknown }>('agent_list_offline_policies');
  return { rows: Array.isArray(d.rows) ? d.rows as OfflineCase[] : [], can_report: d.can_report === true };
}
export const getMyOfflinePolicy = (ref: { id?: string; order_id?: string }) => panggil<OfflineCase>('agent_get_offline_policy', ref);
export const reportClosing = (isi: Record<string, unknown>) => panggil<OfflineCase>('agent_report_offline_policy', isi);
export const answerOffline = (id: string, note: string, document_id: string | null) => panggil<OfflineCase>('agent_answer_offline_policy', { id, note, document_id });
export const offlineDocumentUrl = (document_id: string) => panggil<{ url: string; mime: string; file_name: string }>('offline_policy_document_url', { document_id });
export interface OfflineReading { fields: Partial<OfflineFields>; insurer_id: string | null; insurer_name: string | null; total_read: number | null; mismatch: boolean }

export function checkOfflineFile(file: File): string | null {
  if (!FILE_MIMES.includes(file.type)) return 'Pilih PDF atau foto (JPG, PNG, WebP).';
  return file.size > MAX_FILE_BYTES ? 'Ukuran berkas paling besar 10 MB.' : null;
}
async function keBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let biner = '';
  for (let i = 0; i < bytes.length; i += 0x8000) biner += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(biner);
}
export async function uploadOfflineDocument(id: string, kind: DocumentKind, file: File): Promise<{ id: string; already: boolean; reused: boolean }> {
  const salah = checkOfflineFile(file);
  if (salah) throw new OfflineError(salah);
  return panggil('offline_policy_upload', { id, kind, mime_type: file.type, file_name: file.name, file_b64: await keBase64(file) });
}
/** Pathy membaca foto polis tanpa menyimpannya. */
export const readOfflineImage = async (file: File) => panggil<OfflineReading>('offline_policy_read', { mime_type: file.type, file_b64: await keBase64(file) });

// ── Kalimat ──────────────────────────────────────────────────────────────────
export type Nada = 'ok' | 'emas' | 'merah' | undefined;
/** Status berkas dalam satu frasa, dilihat dari yang masih harus terjadi. */
export function offlineState(c: Pick<OfflineRow, 'status' | 'order'> & { source?: string; submitted_at?: string | null }): { label: string; nada: Nada } {
  switch (c.status) {
    case 'DRAFT': return { label: 'Belum diajukan', nada: undefined };
    case 'REPORTED': return { label: 'Laporan mitra', nada: 'emas' };
    case 'NEEDS_AGENT': return { label: 'Menunggu mitra', nada: undefined };
    case 'RETURNED': return { label: 'Perlu diperbaiki', nada: 'merah' };
    case 'SUBMITTED': return { label: 'Menunggu persetujuan', nada: 'emas' };
    case 'CANCEL_REQUESTED': return { label: 'Minta dibatalkan', nada: 'merah' };
    case 'REJECTED': return { label: c.source === 'ADMIN' && !c.submitted_at ? 'Ditutup' : 'Ditolak', nada: undefined };
    case 'CANCELLED': return { label: 'Dibatalkan', nada: undefined };
    default: break;
  }
  if (c.order?.commission_credited_at) return { label: 'Selesai', nada: 'ok' };
  if (c.order?.payment_status === 'PAID') return { label: 'Komisi ditahan', nada: 'emas' };
  return { label: 'Menunggu premi', nada: 'emas' };
}

const rp = (n: unknown) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
/** Satu kejadian linimasa sebagai kalimat. */
export function offlineEventText(e: Pick<OfflineEvent, 'kind' | 'data' | 'channel' | 'note'>): string {
  const d = e.data ?? {};
  const ke = d.payee === 'INSURER' ? 'langsung ke asuransi' : 'ke rekening SurePath';
  const oleh = PAYERS[d.payer_kind as keyof typeof PAYERS];
  switch (e.kind) {
    case 'CREATED': return 'Catatan dibuat';
    case 'REPORTED': return 'Penutupan dilaporkan mitra';
    case 'ASKED_AGENT': return 'Mitra diminta melengkapi';
    case 'ANSWERED': return 'Mitra menjawab';
    case 'CLOSED': return 'Catatan ditutup';
    case 'SUBMITTED': return 'Diajukan untuk disetujui';
    case 'RETURNED': return 'Dikembalikan untuk diperbaiki';
    case 'REJECTED': return 'Catatan ditolak';
    case 'APPROVED': return 'Polis disetujui dan masuk produksi';
    case 'DOCUMENT': return `${DOCUMENT_KINDS[d.kind as DocumentKind] ?? 'Berkas'} diunggah`;
    case 'PAYMENT_RECORDED': return `${oleh ?? 'Nasabah'} membayar ${rp(d.amount)} ${ke}`;
    case 'PAYMENT_APPROVED': return `Pembayaran ${rp(d.amount)} dipastikan masuk`;
    case 'PAYMENT_REJECTED': return `Pembayaran ${rp(d.amount)} tidak diterima`;
    case 'PREMIUM_PAID': return 'Premi lunas';
    case 'EARNINGS_HELD': return 'Komisi menunggu pembayaran dari asuransi';
    case 'INSURER_COMMISSION_RECEIVED': return 'Komisi dari asuransi diterima';
    case 'EARNINGS_CREDITED': return `Komisi ${rp(d.commission)} dan ${Number(d.coins ?? 0).toLocaleString('id-ID')} koin masuk dompet`;
    case 'CANCEL_REQUESTED': return 'Pembatalan diminta';
    case 'CANCEL_REFUSED': return 'Pembatalan tidak disetujui';
    case 'CANCELLED': return 'Catatan dibatalkan, komisi dan koin dibalik';
    case 'NOTE': return `Kabar lewat ${CHANNELS[e.channel as keyof typeof CHANNELS] ?? 'catatan'}`;
    default: return 'Catatan diperbarui';
  }
}
/** Kejadian yang boleh dilihat mitra, dalam bahasa Inggris. */
export function offlineEventTextEn(e: Pick<OfflineEvent, 'kind' | 'data'>): string {
  const d = e.data ?? {};
  const EN: Record<string, string> = {
    REPORTED: 'You reported this closing', ASKED_AGENT: 'SurePath asked you for more', ANSWERED: 'You answered', SUBMITTED: 'Waiting for approval', REJECTED: 'Not accepted', APPROVED: 'Approved and counted in your production',
    DOCUMENT: 'File uploaded', PAYMENT_RECORDED: `${rp(d.amount)} paid ${d.payee === 'INSURER' ? 'to the insurer' : 'to SurePath'}`, PAYMENT_APPROVED: `${rp(d.amount)} confirmed`, PAYMENT_REJECTED: `${rp(d.amount)} not received`,
    PREMIUM_PAID: 'Premium paid in full', EARNINGS_HELD: 'Commission waits for the insurer', EARNINGS_CREDITED: `${rp(d.commission)} commission and ${Number(d.coins ?? 0).toLocaleString('id-ID')} coins in your wallet`,
    CANCELLED: 'Cancelled, commission and coins reversed', NOTE: 'Note from SurePath',
  };
  return EN[e.kind] ?? 'Record updated';
}
/** Penarikan yang memakai komisi polis ini, sebagai kejadian di linimasa yang sama. */
export function drawnEvents(parts: readonly DrawnPart[], en = false): Array<{ id: string; at: string; text: string; done: boolean }> {
  return parts.flatMap((p) => [
    { id: `${p.withdrawal_id}:minta`, at: p.requested_at, text: en ? `${rp(p.amount)} commission withdrawn` : `Komisi ${rp(p.amount)} ditarik`, done: true },
    ...(p.disbursed_at ? [{ id: `${p.withdrawal_id}:cair`, at: p.disbursed_at, text: en ? `${rp(p.amount)} reached your account` : `${rp(p.amount)} sampai di rekening`, done: true }] : []),
  ]);
}
