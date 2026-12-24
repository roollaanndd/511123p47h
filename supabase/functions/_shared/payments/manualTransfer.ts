// payments/manualTransfer.ts — transfer bank yang dicatat Finance.
//
// MATI secara bawaan (MANUAL_TRANSFER_ENABLED). Menyalakannya adalah keputusan
// pemilik. Satu orang mencatat, orang lain menyetujui; database juga menolak
// pencatat = penyetuju. Pelunasannya lewat applyVerifiedPayment, jalur yang
// sama dengan gateway.

import { applyVerifiedPayment, type ApplyDeps, type ApplyResult } from './apply.ts';
import { assessOrderPayable, PAYABLE_ORDER_SELECT, refuse, type Refusal } from './payable.ts';
import { manualTransferEnabled, settingReader } from './settings.ts';
import { BILL_CURRENCY, type SettingReader } from './types.ts';
import { addDaysISO, isValidIsoDate, jakartaTodayISO } from '../insuredKyc.ts';

export const MANUAL_PROVIDER = 'manual_transfer';
/** Transfer yang lebih tua dari ini perlu dicocokkan di luar aplikasi. */
const MAX_TRANSFER_AGE_DAYS = 90;
const REFERENCE_RE = /^[A-Za-z0-9][A-Za-z0-9 ./_-]{3,63}$/;

/** Anggota Finance yang sedang bekerja; id = sp_users.id. */
export interface FinanceActor { id: string; ownerIds: readonly string[] }

export interface ManualTransferDeps extends ApplyDeps {
  read?: SettingReader;
  /** true bila berkas ada di bucket privat order-documents. */
  proofExists: (path: string) => Promise<boolean>;
}

type Ok<T> = { ok: true; data: T };

const disabled = () => refuse(503, 'MANUAL_TRANSFER_NOT_AVAILABLE', 'Pencatatan transfer manual belum diaktifkan.');
const conflictOfInterest = () => refuse(403, 'OWN_ORDER', 'Anda tidak bisa memproses pembayaran untuk order Anda sendiri.');

// deno-lint-ignore no-explicit-any
const ownsOrder = (actor: FinanceActor, order: any) =>
  actor.ownerIds.includes(String(order.agent_id)) || actor.ownerIds.includes(String(order.client_id));

export async function recordManualTransfer(
  deps: ManualTransferDeps,
  actor: FinanceActor,
  input: { order_id: string; amount: unknown; transfer_date: unknown; bank_reference: unknown; proof_path: unknown },
): Promise<Ok<{ id: string; status: 'WAITING' }> | Refusal> {
  const { db } = deps;
  if (!(await manualTransferEnabled(deps.read ?? settingReader(db)))) return disabled();

  const { data: order, error } = await db.from('sp_policy_orders').select(PAYABLE_ORDER_SELECT).eq('id', input.order_id).maybeSingle();
  if (error) throw new Error(`Gagal membaca order (${error.code})`);
  const payable = await assessOrderPayable(order);
  if (payable.ok === false) return payable;
  if (ownsOrder(actor, order)) return conflictOfInterest();

  const date = String(input.transfer_date ?? '');
  const today = jakartaTodayISO(deps.now?.());
  if (!isValidIsoDate(date) || date > today || date < addDaysISO(today, -MAX_TRANSFER_AGE_DAYS)) {
    return refuse(400, 'DATE_INVALID', `Tanggal transfer harus hari ini atau paling lama ${MAX_TRANSFER_AGE_DAYS} hari yang lalu.`);
  }
  const reference = String(input.bank_reference ?? '').replace(/\s+/g, ' ').trim();
  if (!REFERENCE_RE.test(reference)) {
    return refuse(400, 'REFERENCE_INVALID', 'Isi nomor referensi seperti tertulis di mutasi rekening (4 sampai 64 karakter).');
  }
  if (Number(input.amount) !== payable.amount) {
    return refuse(409, 'AMOUNT_MISMATCH', `Jumlah harus sama persis dengan tagihan, Rp ${payable.amount.toLocaleString('id-ID')}. Bayar sebagian belum didukung.`);
  }
  const proof = String(input.proof_path ?? '');
  if (proof.includes('..') || !order.order_number || !proof.startsWith(`${order.order_number}/`) || !(await deps.proofExists(proof))) {
    return refuse(400, 'PROOF_REQUIRED', 'Unggah bukti transfer ke dokumen order ini dulu.');
  }

  const saved = await db.from('sp_manual_transfers').insert({
    order_id: order.id, amount: payable.amount, transfer_date: date,
    bank_reference: reference, proof_path: proof, status: 'WAITING', created_by: actor.id,
  }).select('id').single();
  if (saved.error?.code === '23505') {
    return refuse(409, 'ALREADY_RECORDED', 'Referensi ini sudah dipakai, atau order ini masih punya transfer yang menunggu persetujuan.');
  }
  if (saved.error) throw new Error(`Gagal menyimpan transfer (${saved.error.code})`);
  return { ok: true, data: { id: saved.data.id, status: 'WAITING' } };
}

export async function decideManualTransfer(
  deps: ManualTransferDeps,
  actor: FinanceActor,
  input: { transfer_id: string; approve: boolean; note?: unknown },
): Promise<Ok<{ id: string; status: 'APPROVED' | 'REJECTED'; result: ApplyResult | null }> | Refusal> {
  const { db } = deps;
  if (!(await manualTransferEnabled(deps.read ?? settingReader(db)))) return disabled();

  const found = await db.from('sp_manual_transfers').select('*').eq('id', input.transfer_id).maybeSingle();
  if (found.error) throw new Error(`Gagal membaca transfer (${found.error.code})`);
  const transfer = found.data;
  if (!transfer) return refuse(404, 'NOT_FOUND', 'Catatan transfer tidak ditemukan.');
  if (transfer.created_by === actor.id) {
    return refuse(403, 'SAME_PERSON', 'Transfer harus disetujui oleh orang yang berbeda dari pencatatnya.');
  }
  const { data: order, error } = await db.from('sp_policy_orders').select('id, agent_id, client_id').eq('id', transfer.order_id).maybeSingle();
  if (error || !order) throw new Error(`Gagal membaca order (${error?.code ?? 'tidak ada'})`);
  if (ownsOrder(actor, order)) return conflictOfInterest();

  const note = String(input.note ?? '').trim().slice(0, 500);
  if (!input.approve && note.length < 5) return refuse(400, 'NOTE_REQUIRED', 'Tulis alasan penolakan.');

  const nowIso = (deps.now?.() ?? new Date()).toISOString();
  const status = input.approve ? 'APPROVED' as const : 'REJECTED' as const;
  if (transfer.status === 'WAITING') {
    const claim = await db.from('sp_manual_transfers')
      .update({ status, decided_by: actor.id, decided_at: nowIso, decision_note: note || null })
      .eq('id', transfer.id).eq('status', 'WAITING').select('id').maybeSingle();
    if (claim.error) throw new Error(`Gagal menyimpan keputusan (${claim.error.code})`);
    if (!claim.data) return refuse(409, 'ALREADY_DECIDED', 'Transfer ini baru saja diputuskan orang lain. Muat ulang daftar.');
  } else if (!(input.approve && transfer.status === 'APPROVED')) {
    return refuse(409, 'ALREADY_DECIDED', 'Transfer ini sudah diputuskan.');
  }
  if (!input.approve) return { ok: true, data: { id: transfer.id, status, result: null } };

  // Aman diulang: menyetujui lagi transfer yang sudah APPROVED melanjutkan
  // pelunasan yang terputus.
  const externalId = `MT-${transfer.id}`;
  const row = await db.from('sp_payments').insert({
    order_id: transfer.order_id, external_id: externalId, provider: MANUAL_PROVIDER,
    amount: transfer.amount, currency: BILL_CURRENCY, status: 'PENDING',
  });
  if (row.error && row.error.code !== '23505') throw new Error(`Gagal mencatat pembayaran (${row.error.code})`);
  const result = await applyVerifiedPayment(deps, {
    provider: MANUAL_PROVIDER, externalId, amount: Number(transfer.amount), currency: BILL_CURRENCY,
    method: 'BANK_TRANSFER', paidAt: `${transfer.transfer_date}T00:00:00+07:00`,
  });
  return { ok: true, data: { id: transfer.id, status, result } };
}
