// payments.ts — aksi pembayaran di data-gateway. Dipanggil lewat orders.ts.
//
//   get_payment_availability        publik: pembayaran online aktif atau tidak
//   create_payment_bill             pemilik order / staf: tautan bayar online
//   finance_check_payment_status    Finance: tanya gateway, catat bila sudah dibayar
//   finance_record_manual_transfer  Finance: catat transfer masuk (sakelar sendiri)
//   finance_decide_manual_transfer  Finance lain: setujui / tolak
//   finance_list_manual_transfers   Finance
//   finance_list_refund_tasks       Finance
//   finance_resolve_refund_task     Finance: tutup tugas; TIDAK memindahkan uang
//
// Aturan uangnya di _shared/payments/. Lihat docs/PAYMENT_READINESS.md.

import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { clampLimit } from '../../_shared/pagination.ts';
import { createOrReuseBill, refreshBill } from '../../_shared/payments/bills.ts';
import { billDeps } from '../../_shared/payments/effects.ts';
import { decideManualTransfer, recordManualTransfer, type ManualTransferDeps } from '../../_shared/payments/manualTransfer.ts';
import type { Refusal } from '../../_shared/payments/payable.ts';
import { loadBillProvider, PAYMENT_NOT_AVAILABLE, resolveOnlinePayment } from '../../_shared/payments/settings.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const reply = (r: { ok: true; data: unknown } | Refusal): ActionResult =>
  (r.ok ? json({ data: r.data }) : json({ error: r.error, code: r.code }, r.status));
const dbError = (error: unknown): ActionResult => { const e = safeError(error); return json(e.body, e.status); };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handlePaymentsAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, checkRateLimit } = ctx;

  if (action === 'get_payment_availability') {
    // Hanya ya/tidak; alasan dan nama gateway tidak dibuka ke publik.
    return json({ data: { online_payment: (await resolveOnlinePayment(db)).online } });
  }

  if (action === 'create_payment_bill') {
    if (!caller.spUser) return json({ error: 'No profile' }, 403);
    const online = await resolveOnlinePayment(db);
    if (!online.online) return json(PAYMENT_NOT_AVAILABLE, 503);
    const orderId = String(params.order_id ?? '');
    if (!UUID_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
    if (!(await checkRateLimit(`payment-bill:${caller.ownerId}`, 30))) {
      return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 1 jam.' }, 429);
    }
    const { data: order, error } = await db.from('sp_policy_orders').select('id, agent_id, client_id').eq('id', orderId).maybeSingle();
    if (error) return dbError(error);
    const staff = caller.isAdmin && caller.role !== 'INSURANCE_ADMIN';
    if (!order || !(staff || caller.ownerIds.includes(String(order.agent_id)) || caller.ownerIds.includes(String(order.client_id)))) {
      return json({ error: 'Order tidak ditemukan', code: 'NOT_FOUND' }, 404);
    }
    const r = await createOrReuseBill({ ...billDeps(db), resolve: async () => online }, { kind: 'order', id: order.id });
    return r.ok ? json({ data: r.bill }) : json({ error: r.error, code: r.code }, r.status);
  }

  if (!action.startsWith('finance_')) return null;

  const deps = (): ManualTransferDeps => ({
    ...billDeps(db),
    proofExists: async (path) => {
      const { data, error } = await db.storage.from('order-documents').createSignedUrl(path, 60);
      return !error && Boolean(data?.signedUrl);
    },
  });
  const forbidden = () => json({ error: 'Forbidden: hanya untuk tim Finance' }, 403);
  const actor = { id: String(caller.spUser?.id ?? ''), ownerIds: caller.ownerIds };

  switch (action) {
    case 'finance_check_payment_status': {
      if (!caller.isFinanceAdmin || !caller.spUser) return forbidden();
      const [column, target] = params.batch_id ? ['batch_id', String(params.batch_id)] : ['order_id', String(params.order_id ?? '')];
      if (!UUID_RE.test(target)) return json({ error: 'order_id atau batch_id tidak valid' }, 400);
      const { data: bills, error } = await db.from('sp_payments')
        .select('id, external_id, xendit_invoice_id, provider').eq(column, target).neq('provider', 'manual_transfer')
        .is('applied_at', null).order('created_at', { ascending: false }).limit(5);
      if (error) return dbError(error);
      // Adapter menurut penyedia tagihannya, bukan menurut sakelar: tagihan yang
      // terlanjur dibuka masih bisa dibayar setelah pembayaran online dimatikan.
      const results = [];
      for (const bill of bills ?? []) {
        const provider = await loadBillProvider(db, String(bill.provider));
        results.push({ external_id: bill.external_id, state: provider ? await refreshBill(billDeps(db), provider, bill) : 'PROVIDER_NOT_AVAILABLE' });
      }
      return json({ data: results });
    }

    case 'finance_record_manual_transfer': {
      if (!caller.isFinanceAdmin || !caller.spUser) return forbidden();
      const orderId = String(params.order_id ?? '');
      if (!UUID_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
      return reply(await recordManualTransfer(deps(), actor, {
        order_id: orderId, amount: params.amount, transfer_date: params.transfer_date,
        bank_reference: params.bank_reference, proof_path: params.proof_path,
      }));
    }

    case 'finance_decide_manual_transfer': {
      if (!caller.isFinanceAdmin || !caller.spUser) return forbidden();
      const transferId = String(params.transfer_id ?? '');
      const decision = String(params.decision ?? '');
      if (!UUID_RE.test(transferId)) return json({ error: 'transfer_id tidak valid' }, 400);
      if (decision !== 'APPROVE' && decision !== 'REJECT') return json({ error: 'decision harus APPROVE atau REJECT' }, 400);
      return reply(await decideManualTransfer(deps(), actor, { transfer_id: transferId, approve: decision === 'APPROVE', note: params.note }));
    }

    case 'finance_list_manual_transfers':
    case 'finance_list_refund_tasks': {
      if (!caller.isFinanceAdmin) return forbidden();
      const [table, open] = action === 'finance_list_refund_tasks' ? ['sp_refund_tasks', 'OPEN'] : ['sp_manual_transfers', 'WAITING'];
      let q = db.from(table).select('*, sp_policy_orders!order_id(order_number, client_name, total_premium)')
        .order('created_at', { ascending: true }).limit(clampLimit(params.limit, 100, 500));
      if (params.all !== true) q = q.eq('status', open);
      const { data, error } = await q;
      return error ? dbError(error) : json({ data });
    }

    case 'finance_resolve_refund_task': {
      if (!caller.isFinanceAdmin || !caller.spUser) return forbidden();
      const taskId = String(params.task_id ?? '');
      const status = String(params.status ?? '');
      const note = String(params.note ?? '').trim().slice(0, 500);
      if (!UUID_RE.test(taskId)) return json({ error: 'task_id tidak valid' }, 400);
      if (status !== 'DONE' && status !== 'NOT_NEEDED') return json({ error: 'status harus DONE atau NOT_NEEDED' }, 400);
      if (note.length < 10) return json({ error: 'Tulis nomor referensi pengembalian dana atau alasannya (minimal 10 karakter).', code: 'NOTE_REQUIRED' }, 400);
      const { data, error } = await db.from('sp_refund_tasks')
        .update({ status, resolution_note: note, resolved_by: actor.id, resolved_at: new Date().toISOString() })
        .eq('id', taskId).eq('status', 'OPEN').select('*').maybeSingle();
      if (error) return dbError(error);
      return data ? json({ data }) : json({ error: 'Tugas tidak ditemukan atau sudah ditutup.' }, 404);
    }

    default:
      return null;
  }
}
