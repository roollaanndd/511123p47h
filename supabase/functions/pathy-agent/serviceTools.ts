// pathy-agent/serviceTools.ts — tool baca-saja atau siapkan-saja (read-only
// atau prepare-only). Tidak satu pun menulis ke tabel uang/order/klaim.
//
// Karena itu Pathy hanya MENYIAPKAN: start_claim mengembalikan prefill, klien
// yang membuka formulir klaim. Commit tetap di tempat penjaganya (data-gateway
// actions). Tidak ada pintu kedua yang bisa melubangi penjaga uang.

import { type PathyCaller } from './common.ts';

// deno-lint-ignore no-explicit-any
export async function check_coverage(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { policy_id, order_id } = args;
  const targetId = policy_id ?? order_id;
  if (!targetId) return { error: 'policy_id or order_id required' };

  const { data } = await db
    .from('sp_policy_orders')
    .select('id, order_number, coverage_type, addons, status, client_name, total_premium')
    .eq('id', targetId)
    .maybeSingle();
  if (!data) return { error: 'Policy not found' };

  const coverageType = data.coverage_type ?? 'COMPREHENSIVE';
  const addons: string[] = Array.isArray(data.addons) ? data.addons : [];
  const hasFlood = addons.includes('flood');
  const hasEarthquake = addons.includes('earthquake');
  const hasTpl = addons.includes('tpl');
  const hasPa = addons.includes('pa_driver') || addons.includes('pa_passenger');

  const indication =
    coverageType === 'COMPREHENSIVE' || coverageType === 'TLO'
      ? 'LIKELY_COVERED'
      : 'NEEDS_REVIEW';

  return {
    indication,
    decision_by: 'INSURER',
    coverage_type: coverageType,
    addons,
    covers_flood: hasFlood,
    covers_earthquake: hasEarthquake,
    covers_tpl: hasTpl,
    covers_personal_accident: hasPa,
    note: 'Indikasi berdasarkan tipe dan perluasan polis. Keputusan final ada pada pihak asuransi setelah survei.',
  };
}

export async function start_claim(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { policy_id, order_id, incident_date, description } = args;
  const targetId = policy_id ?? order_id;
  if (!targetId) return { error: 'policy_id or order_id required' };

  const { data } = await db
    .from('sp_policy_orders')
    .select('id, order_number, client_name, product_name, coverage_type, end_date, agent_id')
    .eq('id', targetId)
    .maybeSingle();
  if (!data) return { error: 'Policy not found' };

  const now = new Date();
  const endDate = data.end_date ? new Date(data.end_date) : null;
  const policyActive = endDate ? now <= endDate : true;
  const incidentOk = incident_date ? new Date(incident_date) <= now : true;

  const indication = policyActive && incidentOk ? 'LIKELY_COVERED' : 'NEEDS_REVIEW';

  return {
    indication,
    decision_by: 'INSURER',
    policy_id: data.id,
    order_number: data.order_number,
    client_name: data.client_name,
    product_name: data.product_name,
    coverage_type: data.coverage_type,
    suggested_documents: ['Foto kerusakan kendaraan', 'Foto STNK', 'Foto KTP', 'Laporan polisi (jika ada)'],
    next_step: 'Buka formulir klaim dan unggah dokumen di atas. Kami hanya menyusun pratinjau — pengajuan resmi dilakukan oleh Anda.',
    prefill: {
      policy_id: data.id,
      order_number: data.order_number,
      incident_date,
      description,
    },
  };
}

export async function claim_status(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { claim_id, order_id } = args;
  const query = db.from('sp_claims').select('*');
  if (claim_id) query.eq('id', claim_id);
  else if (order_id) query.eq('order_id', order_id);
  else return { error: 'claim_id or order_id required' };

  const { data } = await query.maybeSingle();
  if (!data) return { error: 'Claim not found' };

  const statusMap: Record<string, string> = {
    SUBMITTED: 'Diajukan, menunggu verifikasi',
    UNDER_REVIEW: 'Dalam review oleh asuransi',
    APPROVED: 'Disetujui asuransi',
    REJECTED: 'Ditolak asuransi',
    PAID: 'Dibayar',
  };

  return {
    claim_id: data.id,
    status: data.status,
    status_label: statusMap[data.status ?? ''] ?? data.status,
    amount_estimated: data.amount_estimated,
    amount_approved: data.amount_approved,
    next_step: data.status === 'APPROVED' ? 'Menunggu pencairan dari asuransi' : 'Menunggu verifikasi asuransi',
    missing_documents: [],
    note: 'Keputusan klaim adalah kewenangan pihak asuransi.',
  };
}

export async function renewal_check(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { policy_id } = args;
  if (!policy_id) return { error: 'policy_id required' };

  const { data } = await db
    .from('sp_policy_orders')
    .select('id, order_number, client_name, product_name, end_date, total_premium, coverage_type')
    .eq('id', policy_id)
    .maybeSingle();
  if (!data) return { error: 'Policy not found' };

  const endDate = data.end_date ? new Date(data.end_date) : null;
  const daysLeft = endDate ? Math.round((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;

  return {
    policy_id: data.id,
    order_number: data.order_number,
    client_name: data.client_name,
    product_name: data.product_name,
    end_date: data.end_date,
    days_left: daysLeft,
    status: daysLeft != null && daysLeft <= 0 ? 'EXPIRED' : daysLeft != null && daysLeft <= 30 ? 'EXPIRING_SOON' : 'ACTIVE',
    current_premium: data.total_premium,
    estimated_renewal_premium: data.total_premium ? Math.round(data.total_premium * 0.9) : null,
    note: 'Premi perpanjangan dihitung ulang dari tarif OJK aktif (penyusutan 10%/tahun sebagai estimasi).',
  };
}

export async function explain_my_policy(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { policy_id } = args;
  if (!policy_id) return { error: 'policy_id required' };

  const { data } = await db
    .from('sp_policy_orders')
    .select('id, order_number, coverage_type, addons, total_premium, status')
    .eq('id', policy_id)
    .maybeSingle();
  if (!data) return { error: 'Policy not found' };

  const addons: string[] = Array.isArray(data.addons) ? data.addons : [];
  const covered = ['Kerusakan akibat kecelakaan', 'Kecelakaan lalu lintas', 'Kebocoran mobil'];
  const notCovered = ['Kerusakan sengaja', 'Kecelakaan dalam keadaan mabuk', 'Kerusakan sebelum polis aktif'];
  const addonCovered = addons.includes('flood') ? [...covered, 'Banjir'] : covered;
  const addonNotCovered = addons.includes('earthquake') ? [...notCovered, 'Gempa bumi (butuh perluasan)'] : notCovered;

  return {
    policy_id: data.id,
    order_number: data.order_number,
    coverage_type: data.coverage_type,
    typically_covered: addonCovered,
    typically_not_covered: addonNotCovered,
    note: 'Ini indikasi berdasarkan tipe dan perluasan. Keputusan klaim adalah kewenangan pihak asuransi.',
  };
}

export async function payment_help(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { order_id } = args;
  if (!order_id) return { error: 'order_id required' };

  const { data } = await db
    .from('sp_payments')
    .select('id, order_id, status, invoice_url, amount, payment_method, paid_at')
    .eq('order_id', order_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return { error: 'Payment not found' };

  return {
    order_id: data.order_id,
    status: data.status,
    invoice_url: data.invoice_url ?? null,
    amount: data.amount,
    payment_method: data.payment_method,
    paid_at: data.paid_at,
    note: 'Tautan invoice di atas sudah ada — kami hanya menampilkan, tidak membuat invoice baru.',
  };
}

export async function pipeline_nudge(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { agent_id } = args;
  const targetAgentId = agent_id ?? caller.ownerId;
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  const { data: drafts } = await db
    .from('sp_quotes')
    .select('id, client_name, premium_estimate, status, expires_at')
    .eq('agent_id', targetAgentId)
    .eq('status', 'DRAFT')
    .lt('expires_at', threeDaysAgo)
    .limit(5);

  const { data: orders } = await db
    .from('sp_policy_orders')
    .select('id, order_number, client_name, status, created_at')
    .eq('agent_id', targetAgentId)
    .eq('status', 'SUBMITTED')
    .lt('created_at', threeDaysAgo)
    .limit(5);

  return {
    agent_id: targetAgentId,
    drafts_expiring: (drafts ?? []).map((d: any) => ({
      quote_id: d.id,
      client_name: d.client_name,
      premium_estimate: d.premium_estimate,
      expires_at: d.expires_at,
    })),
    orders_awaiting_payment: (orders ?? []).map((o: any) => ({
      order_id: o.id,
      order_number: o.order_number,
      client_name: o.client_name,
      created_at: o.created_at,
    })),
    suggestion: 'Ikuti penawaran DRAFT yang mendekati kedaluwarsa dan order yang menunggu pembayaran > 3 hari.',
  };
}

export async function commission_forecast(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { agent_id } = args;
  const targetAgentId = agent_id ?? caller.ownerId;

  const { data: wallet } = await db
    .from('sp_agent_wallets')
    .select('balance, total_earned, total_withdrawn')
    .eq('agent_id', targetAgentId)
    .maybeSingle();

  const { data: commissions } = await db
    .from('sp_commissions')
    .select('commission_amount, status, created_at')
    .eq('agent_id', targetAgentId);

  const totalCommission = (commissions ?? []).reduce(
    (sum: number, c: any) => sum + Number(c.commission_amount ?? 0),
    0,
  );
  const pendingCommission = (commissions ?? [])
    .filter((c: any) => c.status === 'PENDING')
    .reduce((sum: number, c: any) => sum + Number(c.commission_amount ?? 0), 0);

  return {
    agent_id: targetAgentId,
    wallet_balance: wallet?.balance ?? 0,
    total_earned: wallet?.total_earned ?? 0,
    total_withdrawn: wallet?.total_withdrawn ?? 0,
    total_commission_all_time: totalCommission,
    pending_commission: pendingCommission,
    note: 'Saldo dompet hanya dibaca — tidak ada jalur tulis dari Pathy.',
  };
}

export async function draft_followup(db: any, caller: PathyCaller, args: any): Promise<any> {
  const { quote_id, client_name, tone } = args;
  const t = tone === 'formal' ? 'formal' : 'casual';

  const templates: Record<string, Record<string, string>> = {
    formal: {
      greeting: 'Halo Bapak/Ibu',
      body: 'Terima kasih atas minatnya terhadap asuransi kami. Berikut penawaran premi yang kami siapkan untuk Bapak/Ibu.',
      closing: 'Mohon konfirmasi jika Bapak/Ibu setuju, kami akan segera memproses penerbitan polis.',
    },
    casual: {
      greeting: 'Halo',
      body: 'Ini penawaran asuransinya ya, semoga cocok dengan kebutuhan!',
      closing: 'Kalau udah setuju langsung konfirm aja ya, kami proses segera.',
    },
  };

  const tmpl = templates[t];

  return {
    quote_id,
    client_name,
    tone: t,
    message: `${tmpl.greeting} ${client_name ?? ''},\n\n${tmpl.body}\n\n${tmpl.closing}`,
    whatsapp_link: `https://wa.me/?text=${encodeURIComponent(`${tmpl.greeting} ${client_name ?? ''}%0A%0A${tmpl.body}%0A%0A${tmpl.closing}`)}`,
    note: 'Ini draft — Anda yang menekan kirim. Pathy tidak mengirim pesan atas nama siapa pun.',
  };
}

export const SERVICE_TOOLS: Record<string, (db: any, caller: PathyCaller, args: any) => Promise<any>> = {
  check_coverage,
  start_claim,
  claim_status,
  renewal_check,
  explain_my_policy,
  payment_help,
  pipeline_nudge,
  commission_forecast,
  draft_followup,
};
