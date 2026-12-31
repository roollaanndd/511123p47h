// operatorScope.ts: batas peran OPERATOR di data-gateway.
//
// Operator bekerja di Admin dengan menu terbatas: order polis, klaim, mitra,
// dan calon klien. Ia tidak pernah menyentuh uang. Menu yang disembunyikan di
// layar bukan pengaman, jadi batasnya di sini:
//   1. hanya action di OPERATOR_ACTIONS yang jalan; action baru tertutup dulu,
//   2. order hanya sampai disetujui atau ditolak (menerbitkan polis mencatat
//      komisi dan koin), klaim hanya sampai diperiksa,
//   3. komisi, koin, biaya, dan saldo dibuang dari setiap jawaban.
//
// PR #585 membawa tabel akses lengkap untuk semua peran (_shared/actionAccess.ts).
// Setelah itu digabung, daftar action di sini boleh pindah ke sana.
//
// Modul murni, tanpa impor Deno, supaya bisa diuji di vitest.

export const OPERATOR_ROLE = 'OPERATOR';

export const OPERATOR_ACTIONS: ReadonlySet<string> = new Set([
  // Akunnya sendiri
  'get_my_profile', 'ensure_profile', 'update_my_profile', 'upload_my_avatar', 'update_fcm_token', 'get_my_notifications',
  'mark_my_notification_read', 'mark_all_my_notifications_read', 'get_active_tnc', 'record_tc_acceptance', 'mark_app_downloaded',
  // Order polis
  'admin_list_orders', 'admin_get_order', 'admin_update_order', 'admin_send_insurer_review_link', 'list_active_insurers',
  'documents_list', 'documents_signed_url', 'r2_download_url',
  // Klaim
  'admin_list_claims', 'admin_update_claim',
  // Mitra
  'admin_list_pending_agents', 'admin_list_agents', 'admin_get_agent_detail', 'admin_verify_agent', 'staff_get_agent_kyc', 'staff_review_agent_kyc',
  // Tarif armada yang dibaca setiap aplikasi saat dibuka, sama untuk semua peran
  'get_active_b2b_fleet_rate_config',
  // Calon klien dan kabar
  'list_contact_leads', 'update_contact_lead', 'admin_list_notifications', 'admin_mark_notification_read',
]);

/** Yang boleh dikirim bersama perubahan status. Kolom lain milik Admin. */
const DECISIONS: Record<string, { statuses: readonly string[]; params: readonly string[]; message: string }> = {
  admin_update_order: {
    statuses: ['UNDER_REVIEW', 'APPROVED', 'REJECTED'], params: ['order_id', 'status', 'reviewer_notes'],
    message: 'Operator bisa meninjau, menyetujui, atau menolak order. Menerbitkan polis dan membatalkan order dikerjakan Admin.',
  },
  admin_update_claim: {
    statuses: ['UNDER_REVIEW'], params: ['claim_id', 'status', 'adjuster_notes'],
    message: 'Operator memeriksa klaim dan meminta dokumen. Keputusan dan pembayarannya dikerjakan Admin.',
  },
};

export interface OperatorDenial { error: string; code: 'OPERATOR_SCOPE' }
const deny = (error: string): OperatorDenial => ({ error, code: 'OPERATOR_SCOPE' });

/** Jawaban 403 bila Operator meminta sesuatu di luar pekerjaannya, atau null bila boleh lanjut. */
export function denyOperator(action: string, params: unknown, role: string | null | undefined): OperatorDenial | null {
  if (role !== OPERATOR_ROLE) return null;
  if (!OPERATOR_ACTIONS.has(action)) return deny('Bagian ini dikerjakan Admin. Akun Operator tidak bisa membukanya.');
  const rule = DECISIONS[action];
  if (!rule) return null;
  const p = (params && typeof params === 'object' ? params : {}) as Record<string, unknown>;
  if (!rule.statuses.includes(String(p.status ?? '')) || Object.keys(p).some((k) => !rule.params.includes(k))) return deny(rule.message);
  return null;
}

/** Berkas yang sudah diputus, terbit, atau dibayar tidak dibuka lagi oleh Operator. */
export const operatorMayDecide = (currentStatus: unknown): boolean =>
  ['SUBMITTED', 'UNDER_REVIEW'].includes(String(currentStatus ?? ''));
export const OPERATOR_ALREADY_DECIDED = deny('Berkas ini sudah diputus. Hubungi Admin bila keputusannya perlu diubah.');

/** Kabar admin yang menyangkut pekerjaan Operator. Kabar uang tidak ada di sini. */
export const OPERATOR_NOTIFICATION_TYPES: ReadonlySet<string> = new Set([
  'NEW_ORDER', 'MANUAL_SUBMISSION', 'ORDER_RESUBMITTED', 'ORDER_REJECTED', 'ORDER_CANCELLED', 'SURVEY_PHOTO_REVIEW',
  'INSURER_APPROVED', 'INSURER_DECLINED', 'INSURER_REQUEST_INFO', 'INSURER_REVIEW_SENT', 'INSURER_REVIEW_OVERDUE',
  'NEW_CLAIM', 'CLAIM_FRAUD_ALERT', 'CLAIM_CLIENT_ANSWER', 'CLAIM_INSURER_DECISION',
  'NEW_AGENT', 'AGENT_VERIFIED', 'AGENT_REJECTED',
]);

/** Nama kolom yang memuat uang mitra atau SurePath. Premi dan nilai klaim nasabah tidak termasuk. */
const MONEY_KEY = /commission|coin|override|(^|_)fee($|_)|payout|withdraw|wallet|balance|revenue|margin|monthly_target|bank_|account_number|account_holder/i;

function stripMoney(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripMoney);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([k]) => !MONEY_KEY.test(k))
    .map(([k, v]) => [k, stripMoney(v)]));
}

/** Salinan jawaban untuk Operator, tanpa uang. Isi aslinya tidak diubah. */
export function trimForOperator(action: string, body: unknown): unknown {
  if (action === 'admin_list_notifications' && body && typeof body === 'object' && Array.isArray((body as { data?: unknown }).data)) {
    const rows = (body as { data: Array<Record<string, unknown>> }).data
      .filter((n) => OPERATOR_NOTIFICATION_TYPES.has(String(n?.type ?? '')))
      // Tautan tinjau adalah kunci untuk memutus atas nama asuransi.
      .map(({ review_url: _kunci, ...n }) => n);
    return stripMoney({ ...body, data: rows });
  }
  return stripMoney(body);
}
