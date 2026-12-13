// Hapus akun mandiri (v2.28.0) — klien untuk actions/accountDeletion.ts.
// Semua aturan (peran yang boleh, kata konfirmasi, blokir login, anonimisasi)
// ditegakkan di gateway; file ini hanya membungkus panggilannya.

import { callGateway } from './db';

export const DELETION_CONFIRM_WORD = 'HAPUS';

export type DeletionSource = 'APP' | 'WEB';
export type DeletionStatus = 'PENDING' | 'COMPLETED' | 'REJECTED';

export interface DeletionRequestRow {
  id: string;
  role: string;
  source: DeletionSource;
  reason: string | null;
  status: DeletionStatus;
  requested_at: string;
  processed_at: string | null;
  admin_note: string | null;
  user: { name: string | null; email: string | null; phone: string | null } | null;
  wallet_balance: number;
  open_withdrawals: number;
}

/** Peran yang boleh menghapus akun sendiri dari app (sama dengan gateway). */
export const canSelfDelete = (role: unknown): boolean => role === 'CUSTOMER' || role === 'AGENT';

export async function requestAccountDeletion(
  confirm: string,
  reason: string,
  source: DeletionSource,
): Promise<{ ok: true; requestedAt: string } | { ok: false; error: string }> {
  const res = await callGateway('request_account_deletion', { confirm, reason, source });
  if (res.error || !res.data) return { ok: false, error: res.error || 'Permintaan gagal dikirim. Coba lagi.' };
  return { ok: true, requestedAt: String(res.data.requested_at ?? '') };
}

export async function listDeletionRequests(status: DeletionStatus): Promise<DeletionRequestRow[]> {
  const res = await callGateway('admin_list_deletion_requests', { status });
  if (res.error) throw new Error(res.error);
  return (res.data ?? []) as DeletionRequestRow[];
}

export async function processDeletionRequest(
  requestId: string,
  decision: 'APPROVE' | 'REJECT',
  note: string,
): Promise<void> {
  const res = await callGateway('admin_process_deletion_request', { request_id: requestId, decision, note });
  if (res.error) throw new Error(res.error);
}
