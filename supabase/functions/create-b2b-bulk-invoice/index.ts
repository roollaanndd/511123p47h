// Tagihan online untuk satu batch B2B, untuk klien pemilik batch atau staf
// B2B. Gateway ditentukan sakelar server; mati = 503 PAYMENT_NOT_AVAILABLE.
import { logB2BActivity } from '../_shared/b2bActivityLog.ts';
import { isB2BStaff } from '../_shared/b2bAccess.ts';
import { createOrReuseBill } from '../_shared/payments/bills.ts';
import { billDeps } from '../_shared/payments/effects.ts';
import { serveBilling } from '../_shared/payments/endpoint.ts';

serveBilling('create-b2b-bulk-invoice', async ({ req, body, caller, db, json }) => {
  const batchId = String(body?.batch_id ?? '');
  if (!batchId) return json({ error: 'batch_id wajib diisi' }, 400);
  const { data: batch, error } = await db.from('sp_b2b_batches')
    .select('id, batch_number, client_id, item_count, total_amount').eq('id', batchId).maybeSingle();
  if (error) throw new Error(`baca batch gagal (${error.code})`);
  const isOwner = Boolean(batch) && (batch.client_id === caller.authId
    || (Boolean(caller.profileId) && batch.client_id === caller.profileId));
  if (!batch || (!isOwner && !isB2BStaff(caller))) return json({ error: 'Batch tidak ditemukan', code: 'NOT_FOUND' }, 404);

  const r = await createOrReuseBill(billDeps(db), { kind: 'batch', id: batch.id });
  if (!r.ok) return json({ error: r.error, code: r.code }, r.status);
  if (!r.bill.reused) {
    logB2BActivity(db, {
      clientId: batch.client_id, batchId: batch.id, batchNumber: batch.batch_number,
      actorRole: isOwner ? 'B2B_CLIENT' : (caller.role ?? 'ADMIN'), actorEmail: caller.email ?? null,
      action: 'bulk_invoice_created',
      summary: `Tagihan Rp ${Number(batch.total_amount).toLocaleString('id-ID')} dibuat untuk ${batch.batch_number} (${batch.item_count} unit).`,
      detail: { external_id: r.bill.external_id, amount: batch.total_amount, item_count: batch.item_count },
      ip: req.headers.get('x-real-ip'),
      userAgent: req.headers.get('user-agent')?.slice(0, 255) ?? null,
    });
  }
  return json(r.bill);
});
