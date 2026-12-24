// billingReminders.ts: pengingat tagihan premi untuk agen (insurer-reminder-cron).
//
// Jatuh tempo DIHITUNG dari payment_due_at, tidak disimpan sebagai status:
// payment_status di produksi hanya UNPAID atau PAID, jadi menulis OVERDUE selalu
// ditolak. payment_due_at juga tidak ditulis di sini. Trigger
// sp_orders_payment_lifecycle mengisinya saat polis terbit bila masih kosong;
// mengisinya lebih dulu membuat nasabah langsung menunggak begitu polis terbit.

const DAY_MS = 86_400_000;
/** Cadangan untuk order yang belum terbit; sama dengan services/billingCycle.ts. */
const FALLBACK_TERM_DAYS = 30;
const DUE_SOON_DAYS = 7;

export interface BillingReminderResult { sent: number; overdue: number; errors: string[] }

// deno-lint-ignore no-explicit-any
export async function sendBillingReminders(db: any, now: Date): Promise<BillingReminderResult> {
  const result: BillingReminderResult = { sent: 0, overdue: 0, errors: [] };
  const fail = (what: string, error: { code?: string }) => result.errors.push(`billing ${what}: ${error.code ?? 'unknown'}`);

  const { data: orders, error } = await db.from('sp_policy_orders')
    .select('id, order_number, client_name, agent_id, net_premium, total_premium, status, payment_due_at, created_at')
    .in('status', ['APPROVED', 'ISSUED'])
    .eq('payment_status', 'UNPAID')
    .is('deleted_at', null)
    .not('agent_id', 'is', null)
    .limit(200);
  if (error) { fail('query', error); return result; }

  for (const order of orders ?? []) {
    const label = order.order_number ?? order.id;
    const created = Date.parse(order.created_at ?? '');
    const stored = Date.parse(order.payment_due_at ?? '');
    const due = Number.isNaN(stored) ? (Number.isNaN(created) ? now.getTime() : created) + FALLBACK_TERM_DAYS * DAY_MS : stored;
    if (due > now.getTime() + DUE_SOON_DAYS * DAY_MS) continue;

    // Pembayaran bisa sudah masuk sementara baris order belum ikut diperbarui.
    const { data: paid, error: paidErr } = await db.from('sp_payments')
      .select('id').eq('order_id', order.id).eq('status', 'PAID').limit(1);
    // Jangan menagih bila belum tahu sudah dibayar atau belum.
    if (paidErr) { fail(`payment check ${label}`, paidErr); continue; }
    if (paid?.length) {
      const { error: markErr } = await db.from('sp_policy_orders').update({ payment_status: 'PAID' }).eq('id', order.id);
      if (markErr) fail(`mark paid ${label}`, markErr);
      continue;
    }

    const isOverdue = due < now.getTime();
    if (isOverdue) result.overdue++;
    const stage = isOverdue ? 'BILLING_OVERDUE' : 'BILLING_DUE_SOON';
    const { data: already, error: seenErr } = await db.from('sp_notifications')
      .select('id').eq('agent_id', order.agent_id)
      .eq('metadata->>order_id', order.id).eq('metadata->>billing_stage', stage).limit(1);
    if (seenErr) { fail(`reminder check ${label}`, seenErr); continue; }
    if (already?.length) continue;

    const dueIso = new Date(due).toISOString();
    const amount = Number(order.net_premium ?? order.total_premium ?? 0);
    const amountText = `Rp ${amount.toLocaleString('id-ID')}`;
    const dueText = new Date(due).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
    const { error: agentErr } = await db.from('sp_notifications').insert({
      agent_id: order.agent_id,
      type: 'PAYMENT_REMINDER',
      title: isOverdue ? 'Tagihan premi lewat jatuh tempo' : 'Tagihan premi segera jatuh tempo',
      body: isOverdue
        ? `${label} (${order.client_name}): tagihan ${amountText} sudah lewat jatuh tempo ${dueText}. Mohon segera diselesaikan.`
        : `${label} (${order.client_name}): tagihan ${amountText} jatuh tempo pada ${dueText}.`,
      read: false,
      metadata: { order_id: order.id, billing_stage: stage, payment_due_at: dueIso, link: `policy:order:${order.id}` },
    });
    if (agentErr) { fail(`agent notification ${label}`, agentErr); continue; }
    result.sent++;

    if (isOverdue) {
      const { error: adminErr } = await db.from('sp_admin_notifications').insert({
        type: 'BILLING_OVERDUE',
        title: 'Tagihan agen lewat jatuh tempo',
        body: `${label} (${order.client_name}): ${amountText} belum dibayar, jatuh tempo ${dueText}.`,
        order_id: order.id,
        read: false,
        metadata: { order_id: order.id, agent_id: order.agent_id, payment_due_at: dueIso, amount },
      });
      if (adminErr) fail(`admin notification ${label}`, adminErr);
    }
  }
  return result;
}
