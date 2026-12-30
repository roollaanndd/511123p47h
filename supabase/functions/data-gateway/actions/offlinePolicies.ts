// offlinePolicies.ts — polis yang ditutup di luar aplikasi.
//
// Berkas dicatat admin (atau dilaporkan mitra bila OFFLINE_POLICY_AGENT_ENTRY),
// disetujui orang kedua, lalu menjadi satu order terbit. Semua langkah yang
// menyentuh uang atau status dikerjakan fungsi database sp_offline_* yang
// memeriksa ulang peran, dua orang, versi, dan polis ganda dalam satu transaksi.
// Berkasnya ada di bucket privat offline-policy-docs dan hanya dibuka lewat
// tautan 5 menit dari sini. OPERATOR dan akun asuransi tidak punya akses.
import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { matchesFileSignature, normalizeRasterImage } from '../../_shared/fileUploadSecurity.ts';
import { resolveTierCoinRate, type TierCoinRow } from '../../_shared/agentEarnings.ts';
import { jakartaDate, pickFinanceTerms, type FinanceTerms } from '../../_shared/policyRevenue.ts';
import { fetchChatCompletion, resolveAiProvider } from '../../_shared/aiProvider.ts';
import {
  APPROVER_ROLES, CHANNELS, DOCUMENT_KINDS, EDITABLE, ENTRY_ROLES, EXCEPTION_APPROVER_ROLES, FILE_MIMES, MAX_FILE_BYTES,
  OFFLINE_POLICY_AGENT_ENTRY, PAYERS, READ_PROMPT, cleanReading, drawnFor, exceptionRate, missingForSubmit, offlineEarnings, offlineError,
  policyKey, productRate, readOfflineFields, reviewWarnings, totalPremium, type OfflineFields, type OfflineRate, type OfflineStatus,
} from '../../_shared/offlinePolicy.ts';

const BUCKET = 'offline-policy-docs';
const URL_TTL_SEC = 300;
const READ_IMAGE_BYTES = 6 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const tolak = (code: string): ActionResult => { const e = offlineError(code)!; return json({ error: e.message, code: e.code }, e.status); };
// deno-lint-ignore no-explicit-any
type Baris = Record<string, any>;
const gagal = (e: unknown): ActionResult => {
  const kenal = offlineError((e as Baris)?.message);
  if (kenal) return json({ error: kenal.message, code: kenal.code }, kenal.status);
  const _err = safeError(e);
  return json(_err.body, _err.status);
};
const id = (v: unknown): string | null => (UUID.test(String(v ?? '')) ? String(v) : null);

const AGENT_COLS = 'id, case_number, source, status, client_name, client_phone, product_line, product_name, insurer_id, policy_number, object_name, object_address, sum_insured, start_date, end_date, issued_date, base_premium, addon_premium, policy_cost, stamp_duty, other_fees, discount_amount, total_premium, payee, commission_rate, commission_amount, coin_rate, coin_reward, hold_until_insurer_pays, order_id, decision_note, cancel_reason, version, created_at, updated_at';
const DOC_COLS = 'id, kind, file_name, mime, size_bytes, sha256, status, created_at, uploaded_by';

/** Tarif komisi, koin, dan komisi asuransi yang berlaku untuk isian ini. */
async function hitung(db: GatewayContext['db'], f: OfflineFields, p: Baris): Promise<{ values: Baris; rate: OfflineRate | null; suggested: OfflineRate | null; error?: { field: string; message: string } }> {
  const [{ data: products }, { data: configs }, { data: agent }, { data: tiers }, { data: terms }] = await Promise.all([
    db.from('sp_insurer_products').select('insurer_id, product_type, base_commission_rate, is_active').eq('product_type', f.product_line),
    db.from('sp_product_configs').select('product_code, vehicle_type, base_commission_rate, is_active'),
    db.from('sp_users').select('id, role, tier').eq('id', f.agent_id).maybeSingle(),
    db.from('sp_agent_tiers').select('code, coin_bonus_rate, is_default, is_active'),
    f.insurer_id ? db.from('sp_insurer_finance_terms').select('id, insurer_id, product_type, ojk_commission_rate, additional_income_rate, effective_from').eq('insurer_id', f.insurer_id) : Promise.resolve({ data: [] }),
  ]);
  if (!agent || agent.role !== 'AGENT') return { values: {}, rate: null, suggested: null, error: { field: 'agent_id', message: 'Akun yang dipilih bukan mitra.' } };
  const suggested = productRate(f.product_line, f.insurer_id, products ?? [], configs ?? []);
  // Tarif di luar menu Produk hanya dipakai bila tarifnya belum ada atau sengaja diajukan.
  let rate = suggested;
  if (!suggested || p.use_exception === true) {
    const x = exceptionRate(p.commission_rate, p.commission_rate_reason);
    if (x.error) return { values: {}, rate: null, suggested, error: x.error };
    rate = x.rate ?? suggested;
  }
  const coinRate = resolveTierCoinRate((tiers ?? []) as TierCoinRow[], agent.tier);
  const syarat = pickFinanceTerms((terms ?? []) as FinanceTerms[], f.insurer_id, f.product_line, f.issued_date ?? jakartaDate(null));
  const isi = p.insurer_commission_rate;
  const diketik = isi === null || isi === undefined || isi === '' ? null : Number(isi);
  if (diketik !== null && (!Number.isFinite(diketik) || diketik < 0 || diketik > 1)) {
    return { values: {}, rate: null, suggested, error: { field: 'insurer_commission_rate', message: 'Komisi dari asuransi antara 0% dan 100%.' } };
  }
  const values: Baris = {
    commission_rate: rate?.rate ?? null, commission_rate_source: rate?.source ?? null, commission_rate_reason: rate?.reason ?? null,
    coin_rate: coinRate, commission_amount: null, coin_reward: null,
    insurer_commission_rate: diketik ?? (syarat ? Number(syarat.ojk_commission_rate) : null),
    insurer_income_rate: syarat ? Number(syarat.additional_income_rate) : 0,
  };
  if (rate && f.base_premium) {
    const e = offlineEarnings(f, rate.rate, coinRate);
    values.commission_amount = e.commissionAmount;
    values.coin_reward = e.coinReward;
  }
  return { values, rate, suggested };
}

async function catat(db: GatewayContext['db'], caseId: string, actor: string | null, kind: string, extra: Baris = {}): Promise<void> {
  const { error } = await db.from('sp_offline_policy_events').insert({ case_id: caseId, actor_id: actor, kind, ...extra });
  if (error) console.error('[offlinePolicies] linimasa gagal dicatat:', error.message);
}

/** Draf dan catatan admin yang tidak jadi dipakai bukan urusan mitra. */
const urusanMitra = (c: Baris) => c.status !== 'DRAFT' && !(c.source === 'ADMIN' && c.status === 'REJECTED');
/** Yang boleh dikirim mitra untuk laporannya sendiri. */
const BERKAS_MITRA = ['POLICY', 'PAYMENT_PROOF', 'OTHER'];

/** Langkah di dalam tim SurePath tidak ditampilkan ke mitra sebagai status tersendiri. */
function untukMitra(c: Baris): Baris {
  const status = c.status === 'RETURNED' ? 'SUBMITTED' : c.status === 'CANCEL_REQUESTED' ? 'APPROVED' : c.status;
  const { created_by: _pembuat, ...x } = c;
  // Angkanya masih bisa berubah sebelum disetujui, jadi belum dijanjikan ke mitra.
  const pasti = ['APPROVED', 'CANCELLED'].includes(status);
  return { ...x, ...(pasti ? {} : { commission_rate: null, commission_amount: null, coin_rate: null, coin_reward: null }), status, decision_note: status === 'REJECTED' ? c.decision_note : null, cancel_reason: status === 'CANCELLED' ? c.cancel_reason : null };
}

/** Berkas lengkap untuk satu layar. Mitra tidak pernah menerima catatan internal atau komisi SurePath. */
async function berkas(ctx: GatewayContext, c: Baris, admin: boolean): Promise<Baris> {
  const { db, caller } = ctx;
  const [docs, pays, events, order, wallet, wds, orang, asuransi] = await Promise.all([
    db.from('sp_offline_policy_documents').select(DOC_COLS).eq('case_id', c.id).eq('status', 'READY').order('created_at'),
    db.from('sp_payments').select('id, amount, paid_amount, status, paid_at, payee, payer_kind, payer_name, bank_reference, proof_path, recorded_by, approved_by, approved_at, decision_note, created_at').eq('offline_case_id', c.id).is('deleted_at', null).order('paid_at'),
    db.from('sp_offline_policy_events').select('id, at, occurred_on, actor_id, kind, visibility, channel, note, document_id, data').eq('case_id', c.id).order('id'),
    c.order_id ? db.from('sp_policy_orders').select('id, order_number, status, payment_status, paid_at, issued_at, commission_credited_at, earnings_hold, policy_document_url').eq('id', c.order_id).maybeSingle() : Promise.resolve({ data: null }),
    c.order_id ? db.from('sp_wallet_transactions').select('id, type, amount, reference_id, reference_type, created_at').eq('agent_id', c.agent_id).is('deleted_at', null).order('created_at').limit(1000) : Promise.resolve({ data: [] }),
    c.order_id ? db.from('sp_withdrawals').select('id, status, created_at, disbursed_at').eq('agent_id', c.agent_id).limit(500) : Promise.resolve({ data: [] }),
    db.from('sp_users').select('id, name, role, agent_code, tier').in('id', [...new Set([c.agent_id, c.created_by, c.submitted_by, c.decided_by, c.cancel_requested_by, c.cancelled_by].filter(Boolean))]),
    c.insurer_id ? db.from('sp_insurers').select('id, name').eq('id', c.insurer_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const rusak = [docs, pays, events, orang].find((x) => x.error);
  if (rusak) throw rusak.error;
  const semuaOrang: Baris[] = orang.data ?? [];
  const lain = [...new Set([...(events.data ?? []).map((e: Baris) => e.actor_id), ...(pays.data ?? []).flatMap((x: Baris) => [x.recorded_by, x.approved_by])]
    .filter((x) => x && !semuaOrang.some((o) => o.id === x)))];
  if (lain.length) semuaOrang.push(...((await db.from('sp_users').select('id, name, role').in('id', lain)).data ?? []));
  // Mitra melihat "Tim SurePath", bukan nama staf.
  const nama = (uid: string | null): string | null => {
    if (!uid) return null;
    if (uid === c.agent_id && !admin) return 'Anda';
    const o = semuaOrang.find((x) => x.id === uid);
    return admin || o?.role === 'AGENT' ? o?.name ?? null : 'Tim SurePath';
  };
  const lunas = (pays.data ?? []).filter((x: Baris) => x.status === 'PAID').reduce((n: number, x: Baris) => n + Number(x.paid_amount ?? x.amount), 0);
  const tunggu = (pays.data ?? []).filter((x: Baris) => x.status === 'PENDING').reduce((n: number, x: Baris) => n + Number(x.amount), 0);
  const saya = caller.spUser?.id ?? null;
  const out: Baris = {
    ...(admin ? c : untukMitra(c)), insurer_name: asuransi.data?.name ?? null, agent: semuaOrang.find((x) => x.id === c.agent_id) ?? null,
    documents: (docs.data ?? []).filter((d: Baris) => admin || d.kind === 'POLICY').map(({ uploaded_by, sha256: _s, ...d }: Baris) => ({ ...d, by: nama(uploaded_by) })),
    payments: (pays.data ?? []).map((x: Baris) => ({
      id: x.id, amount: Number(x.paid_amount ?? x.amount), status: x.status, paid_at: x.paid_at, payee: x.payee, payer_kind: x.payer_kind, payer_name: x.payer_name,
      by: nama(x.recorded_by), approved_by: nama(x.approved_by), approved_at: x.approved_at, decision_note: admin ? x.decision_note : null,
      ...(admin ? { bank_reference: x.bank_reference, proof_path: x.proof_path, mine: x.recorded_by === saya } : {}),
    })),
    paid_total: lunas, pending_total: tunggu,
    events: (events.data ?? []).filter((e: Baris) => admin || e.visibility === 'ALL').map(({ actor_id, ...e }: Baris) => ({ ...e, by: nama(actor_id) })),
    order: order.data ?? null,
    drawn: c.order_id ? drawnFor(c.order_id, wallet.data ?? [], wds.data ?? []) : { parts: [], left: 0 },
  };
  if (!admin) return out;
  const role = caller.role ?? '';
  const pengubah = [c.created_by, c.edited_by, c.submitted_by].includes(saya);
  let warnings: string[] = [];
  if (c.status === 'SUBMITTED') {
    const sidik = (docs.data ?? []).map((d: Baris) => d.sha256).filter(Boolean);
    const { data: sama } = sidik.length ? await db.from('sp_offline_policy_documents').select('id').in('sha256', sidik).neq('case_id', c.id).limit(1) : { data: [] };
    warnings = reviewWarnings(c, { proofReused: (sama ?? []).length > 0, today: jakartaDate(null) });
  }
  return {
    ...out, warnings,
    people: { created: nama(c.created_by), submitted: nama(c.submitted_by), decided: nama(c.decided_by), cancel_requested: nama(c.cancel_requested_by), cancelled: nama(c.cancelled_by) },
    missing: EDITABLE.includes(c.status as OfflineStatus) ? missingForSubmit(c, docs.data ?? []) : [],
    can: {
      edit: ENTRY_ROLES.includes(role) && EDITABLE.includes(c.status as OfflineStatus),
      decide: c.status === 'SUBMITTED' && APPROVER_ROLES.includes(role) && !pengubah && (c.commission_rate_source !== 'EXCEPTION' || EXCEPTION_APPROVER_ROLES.includes(role)),
      decide_blocked: c.status !== 'SUBMITTED' ? null : pengubah ? 'SELF' : !APPROVER_ROLES.includes(role) ? 'ROLE' : c.commission_rate_source === 'EXCEPTION' && !EXCEPTION_APPROVER_ROLES.includes(role) ? 'EXCEPTION' : null,
      pay: ENTRY_ROLES.includes(role) && !['REJECTED', 'CANCELLED', 'CANCEL_REQUESTED'].includes(c.status) && lunas + tunggu < Number(c.total_premium),
      release: c.status === 'APPROVED' && !!order.data?.earnings_hold && ENTRY_ROLES.includes(role) && c.submitted_by !== saya,
      cancel: c.status === 'APPROVED' && ENTRY_ROLES.includes(role),
      decide_cancel: c.status === 'CANCEL_REQUESTED' && APPROVER_ROLES.includes(role) && c.cancel_requested_by !== saya,
    },
  };
}

/** PDF polis disalin ke folder order supaya mitra dan nasabah membukanya lewat jalur e-polis biasa. */
async function salinPolis(db: GatewayContext['db'], caseId: string, orderId: string): Promise<boolean> {
  const [{ data: doc }, { data: order }] = await Promise.all([
    db.from('sp_offline_policy_documents').select('path').eq('case_id', caseId).eq('kind', 'POLICY').eq('status', 'READY').eq('mime', 'application/pdf').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('sp_policy_orders').select('id, order_number, policy_document_url').eq('id', orderId).maybeSingle(),
  ]);
  if (!doc || !order || order.policy_document_url) return !!order?.policy_document_url;
  const { data: isi, error } = await db.storage.from(BUCKET).download(doc.path);
  if (error || !isi) return false;
  const tujuan = `${order.order_number || order.id}/policy-${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await db.storage.from('policy-documents').upload(tujuan, new Uint8Array(await isi.arrayBuffer()), { contentType: 'application/pdf', upsert: false });
  if (upErr) return false;
  const { error: updErr } = await db.from('sp_policy_orders').update({ policy_document_url: db.storage.from('policy-documents').getPublicUrl(tujuan).data.publicUrl }).eq('id', order.id);
  return !updErr;
}

const AKSI = new Set([
  'admin_list_offline_policies', 'admin_get_offline_policy', 'admin_quote_offline_policy', 'admin_save_offline_policy', 'admin_submit_offline_policy',
  'admin_decide_offline_policy', 'admin_add_offline_payment', 'admin_decide_offline_payment', 'admin_release_offline_commission',
  'admin_request_cancel_offline_policy', 'admin_decide_cancel_offline_policy', 'admin_add_offline_note', 'admin_ask_agent_offline_policy', 'admin_close_offline_policy',
  'agent_list_offline_policies', 'agent_get_offline_policy', 'agent_report_offline_policy', 'agent_answer_offline_policy',
  'offline_policy_upload', 'offline_policy_document_url', 'offline_policy_read',
]);

export async function handleOfflinePolicyAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  if (!AKSI.has(action)) return null;
  const { db, params: p, caller } = ctx;
  const me = caller.spUser?.id as string | undefined;
  if (!me) return json({ error: 'No profile' }, 403);
  const admin = ENTRY_ROLES.includes(caller.role ?? '');
  const mitra = caller.role === 'AGENT';
  if (action.startsWith('admin_') ? !admin : action.startsWith('agent_') ? !mitra : !admin && !mitra) return tolak('OFFLINE_FORBIDDEN');
  const today = jakartaDate(null);

  /** Berkas yang boleh dibuka pemanggil; mitra hanya miliknya sendiri. */
  const ambil = async (v: unknown): Promise<Baris | ActionResult> => {
    const caseId = id(v);
    if (!caseId) return tolak('OFFLINE_NOT_FOUND');
    let q = db.from('sp_offline_policies').select(admin ? '*' : `${AGENT_COLS}, agent_id, created_by`).eq('id', caseId);
    if (!admin) q = q.eq('agent_id', me);
    const { data, error } = await q.maybeSingle();
    if (error) return gagal(error);
    return data && (admin || urusanMitra(data)) ? data : tolak('OFFLINE_NOT_FOUND');
  };
  const apakahJawaban = (x: Baris | ActionResult): x is ActionResult => 'body' in x && 'status' in x && !('case_number' in x);
  const rpc = async (fn: string, args: Baris): Promise<{ data?: Baris; stop?: ActionResult }> => {
    const { data, error } = await db.rpc(fn, args);
    return error ? { stop: gagal(error) } : { data: (Array.isArray(data) ? data[0] : data) as Baris };
  };
  const tampil = async (caseId: string): Promise<ActionResult> => {
    const c = await ambil(caseId);
    if (apakahJawaban(c)) return c;
    try { return json({ data: await berkas(ctx, c, admin) }); } catch (e) { return gagal(e); }
  };

  switch (action) {
    case 'admin_list_offline_policies': {
      const { data, error } = await db.from('sp_offline_policies')
        .select('id, case_number, source, status, client_name, product_line, policy_number, insurer_id, agent_id, total_premium, commission_amount, coin_reward, commission_rate_source, created_by, edited_by, submitted_by, submitted_at, decided_at, issued_date, order_id, created_at, updated_at')
        .order('created_at', { ascending: false }).limit(300);
      if (error) return gagal(error);
      const rows = (data ?? []) as Baris[];
      const [{ data: agents }, { data: insurers }, { data: orders }, { data: pays }] = await Promise.all([
        db.from('sp_users').select('id, name, agent_code').in('id', [...new Set(rows.map((r) => r.agent_id))]),
        db.from('sp_insurers').select('id, name'),
        db.from('sp_policy_orders').select('id, order_number, payment_status, commission_credited_at, earnings_hold').in('id', rows.map((r) => r.order_id).filter(Boolean)),
        db.from('sp_payments').select('offline_case_id, amount, status, recorded_by').in('offline_case_id', rows.map((r) => r.id)).is('deleted_at', null),
      ]);
      return json({
        data: rows.map(({ created_by, edited_by, submitted_by, ...r }) => {
          const milik = ((pays ?? []) as Baris[]).filter((x) => x.offline_case_id === r.id);
          return {
            ...r, agent: (agents ?? []).find((a: Baris) => a.id === r.agent_id) ?? null, insurer_name: (insurers ?? []).find((i: Baris) => i.id === r.insurer_id)?.name ?? null,
            order: (orders ?? []).find((o: Baris) => o.id === r.order_id) ?? null, mine: [created_by, edited_by, submitted_by].includes(me),
            paid_total: milik.filter((x) => x.status === 'PAID').reduce((n, x) => n + Number(x.amount), 0),
            payments_waiting: milik.filter((x) => x.status === 'PENDING').length,
            payments_waiting_me: milik.filter((x) => x.status === 'PENDING' && x.recorded_by !== me).length,
          };
        }),
      });
    }

    case 'agent_list_offline_policies': {
      const { data, error } = await db.from('sp_offline_policies').select(AGENT_COLS).eq('agent_id', me)
        .not('status', 'in', '("DRAFT")').order('created_at', { ascending: false }).limit(100);
      if (error) return gagal(error);
      return json({ data: { rows: (data ?? []).filter(urusanMitra).map(untukMitra), can_report: OFFLINE_POLICY_AGENT_ENTRY } });
    }

    case 'admin_get_offline_policy': return tampil(String(p.id ?? ''));
    case 'agent_get_offline_policy': {
      // Layar order mitra hanya tahu id ordernya.
      if (p.order_id) {
        const { data } = await db.from('sp_offline_policies').select('id').eq('order_id', id(p.order_id) ?? '00000000-0000-0000-0000-000000000000').eq('agent_id', me).maybeSingle();
        return data ? tampil(data.id) : tolak('OFFLINE_NOT_FOUND');
      }
      return tampil(String(p.id ?? ''));
    }

    // Hitung saja, tidak menyimpan: dipakai layar isian.
    case 'admin_quote_offline_policy': {
      const { fields, errors } = readOfflineFields(p, today);
      if (errors.agent_id || errors.product_line) return json({ data: { errors } });
      const h = await hitung(db, fields, p);
      return json({ data: { ...h.values, total_premium: totalPremium(fields), suggested: h.suggested, errors: h.error ? { ...errors, [h.error.field]: h.error.message } : errors } });
    }

    case 'admin_save_offline_policy': {
      const { fields, errors } = readOfflineFields(p, today);
      const h = errors.agent_id || errors.product_line ? null : await hitung(db, fields, p);
      if (h?.error) errors[h.error.field] = h.error.message;
      if (Object.keys(errors).length || !h) return json({ error: 'Periksa lagi isian yang ditandai.', code: 'OFFLINE_FIELDS', fields: errors }, 400);
      const isi: Baris = { ...fields, ...h.values, edited_by: me, hold_until_insurer_pays: p.hold_until_insurer_pays === true };
      if (!p.id) {
        const key = id(p.request_key);
        if (!key) return json({ error: 'request_key wajib' }, 400);
        const { data: ada } = await db.from('sp_offline_policies').select('id, created_by').eq('request_key', key).maybeSingle();
        if (ada) return ada.created_by === me ? tampil(ada.id) : tolak('OFFLINE_FORBIDDEN');
        const { data, error } = await db.from('sp_offline_policies').insert({ ...isi, request_key: key, source: 'ADMIN', status: 'DRAFT', created_by: me, replaces_id: id(p.replaces_id) }).select('id').single();
        if (error) return gagal(error);
        await catat(db, data.id, me, 'CREATED', { visibility: 'INTERNAL' });
        return tampil(data.id);
      }
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      if (!EDITABLE.includes(c.status)) return tolak('OFFLINE_LOCKED');
      const { data, error } = await db.from('sp_offline_policies').update({ ...isi, version: c.version + 1, ...(c.status === 'NEEDS_AGENT' ? { status: 'REPORTED' } : {}) })
        .eq('id', c.id).eq('version', Number(p.version)).select('id').maybeSingle();
      if (error) return gagal(error);
      if (!data) return tolak('OFFLINE_CHANGED');
      return tampil(c.id);
    }

    case 'admin_submit_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const { data: docs } = await db.from('sp_offline_policy_documents').select('kind, status').eq('case_id', c.id).eq('status', 'READY');
      const kurang = missingForSubmit(c, docs ?? []);
      if (kurang.length) return json({ error: `Masih kurang: ${kurang.map((k) => k.label).join(', ')}.`, code: 'OFFLINE_INCOMPLETE', missing: kurang }, 400);
      const r = await rpc('sp_offline_submit', { p_case: c.id, p_actor: me, p_version: Number(p.version) });
      if (r.stop) return r.stop;
      await db.from('sp_admin_notifications').insert({
        type: 'OFFLINE_POLICY_SUBMITTED', title: 'Polis manual menunggu persetujuan',
        body: `Catatan ${c.case_number} (${c.policy_number}) menunggu orang kedua di menu Polis manual.`, metadata: { case_id: c.id },
      }).then(() => {}, () => {});
      return tampil(c.id);
    }

    case 'admin_decide_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const decision = String(p.decision ?? '');
      if (decision === 'APPROVE' && c.commission_rate_source !== 'EXCEPTION') {
        // Tarif produk atau tier yang berubah setelah diajukan dihitung ulang dulu.
        const h = await hitung(db, c as OfflineFields, { insurer_commission_rate: c.insurer_commission_rate });
        if (h.error) return json({ error: h.error.message, code: 'OFFLINE_FIELDS' }, 400);
        if (h.values.commission_amount !== Number(c.commission_amount) || h.values.coin_reward !== Number(c.coin_reward)) {
          return json({ error: 'Tarif produk atau tier mitra berubah sejak diajukan. Kembalikan ke pencatat supaya dihitung ulang.', code: 'OFFLINE_RATE_CHANGED' }, 409);
        }
      }
      const r = await rpc('sp_offline_decide', { p_case: c.id, p_actor: me, p_version: Number(p.version), p_decision: decision, p_note: p.note ? String(p.note).slice(0, 500) : null });
      if (r.stop) return r.stop;
      if (decision === 'APPROVE' && r.data?.order_id) {
        if (!(await salinPolis(db, c.id, r.data.order_id))) console.error(`[offlinePolicies] salinan e-polis ${c.case_number} belum jadi`);
        // Bukti bayar yang ikut dilihat penyetuju boleh disetujui sekaligus.
        const ids = (Array.isArray(p.payment_ids) ? p.payment_ids : []).map(id).filter(Boolean).slice(0, 20);
        for (const payment of ids) {
          const x = await rpc('sp_offline_payment_decide', { p_payment: payment, p_actor: me, p_approve: true, p_note: null });
          if (x.stop) return json({ ...(x.stop.body as Baris), policy_approved: true }, x.stop.status);
        }
      }
      return tampil(c.id);
    }

    case 'admin_add_offline_payment': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const key = id(p.request_key), doc = id(p.document_id);
      if (!key) return json({ error: 'request_key wajib' }, 400);
      if (!doc) return tolak('OFFLINE_PROOF_REQUIRED');
      const amount = Number(p.amount), payer = String(p.payer_kind ?? '');
      if (!Number.isInteger(amount) || !(payer in PAYERS) || !['SUREPATH', 'INSURER'].includes(String(p.payee)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.paid_on ?? ''))) return tolak('OFFLINE_PAYMENT_INVALID');
      const r = await rpc('sp_offline_payment_record', {
        p_case: c.id, p_actor: me, p_amount: amount, p_paid_on: p.paid_on, p_payee: p.payee, p_payer_kind: payer,
        p_payer_name: p.payer_name ? String(p.payer_name).slice(0, 160) : null, p_bank_reference: p.bank_reference ? String(p.bank_reference).slice(0, 80) : null, p_document: doc, p_request_key: key,
      });
      return r.stop ?? tampil(c.id);
    }

    case 'admin_decide_offline_payment': {
      const payment = id(p.payment_id);
      if (!payment) return tolak('OFFLINE_NOT_FOUND');
      const r = await rpc('sp_offline_payment_decide', { p_payment: payment, p_actor: me, p_approve: p.approve === true, p_note: p.note ? String(p.note).slice(0, 500) : null });
      return r.stop ?? tampil(r.data!.offline_case_id);
    }

    case 'admin_release_offline_commission': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.received_on ?? ''))) return tolak('OFFLINE_PAYMENT_INVALID');
      const r = await rpc('sp_offline_release', { p_case: c.id, p_actor: me, p_received_on: p.received_on, p_reference: String(p.reference ?? '').slice(0, 200) });
      return r.stop ?? tampil(c.id);
    }

    case 'admin_request_cancel_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      if (!['SALAH_CATAT', 'POLIS_BATAL'].includes(String(p.kind))) return json({ error: 'Pilih alasan pembatalannya.' }, 400);
      const r = await rpc('sp_offline_cancel_request', { p_case: c.id, p_actor: me, p_kind: p.kind, p_reason: String(p.reason ?? '').slice(0, 500) });
      return r.stop ?? tampil(c.id);
    }

    case 'admin_decide_cancel_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const r = await rpc('sp_offline_cancel_decide', { p_case: c.id, p_actor: me, p_approve: p.approve === true, p_note: p.note ? String(p.note).slice(0, 500) : null });
      return r.stop ?? tampil(c.id);
    }

    case 'admin_add_offline_note': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const note = String(p.note ?? '').trim();
      const channel = String(p.channel ?? '');
      if (note.length < 3 || note.length > 2000 || !(channel in CHANNELS)) return json({ error: 'Isi catatan dan pilih lewat apa kabarnya.' }, 400);
      const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(p.occurred_on ?? '')) && String(p.occurred_on) <= today ? String(p.occurred_on) : today;
      const { error } = await db.from('sp_offline_policy_events').insert({ case_id: c.id, actor_id: me, kind: 'NOTE', channel, occurred_on: tanggal, note, visibility: p.for_agent === true ? 'ALL' : 'INTERNAL', document_id: id(p.document_id) });
      return error ? gagal(error) : tampil(c.id);
    }

    case 'admin_ask_agent_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const note = String(p.note ?? '').trim().slice(0, 500);
      if (c.status !== 'REPORTED') return tolak('OFFLINE_WRONG_STATUS');
      if (note.length < 5) return tolak('OFFLINE_REASON_REQUIRED');
      const { data, error } = await db.from('sp_offline_policies').update({ status: 'NEEDS_AGENT', version: c.version + 1 }).eq('id', c.id).eq('version', c.version).select('id').maybeSingle();
      if (error) return gagal(error);
      if (!data) return tolak('OFFLINE_CHANGED');
      await catat(db, c.id, me, 'ASKED_AGENT', { note });
      await db.from('sp_notifications').insert({ agent_id: c.agent_id, type: 'SYSTEM', title: 'Laporan polis perlu dilengkapi', body: note, metadata: { offline_case_id: c.id, link: 'orders' } }).then(() => {}, () => {});
      return tampil(c.id);
    }

    case 'admin_close_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const r = await rpc('sp_offline_close', { p_case: c.id, p_actor: me, p_version: Number(p.version), p_note: String(p.note ?? '').slice(0, 500) });
      return r.stop ?? tampil(c.id);
    }

    // Mitra menjawab permintaan SurePath, dengan kalimat, berkas, atau keduanya.
    case 'agent_answer_offline_policy': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      if (c.status !== 'NEEDS_AGENT') return tolak('OFFLINE_WRONG_STATUS');
      const note = String(p.note ?? '').trim().slice(0, 500), doc = id(p.document_id);
      const { data: berkasnya } = doc ? await db.from('sp_offline_policy_documents').select('id').eq('id', doc).eq('case_id', c.id).eq('status', 'READY').maybeSingle() : { data: null };
      if (note.length < 3 && !berkasnya) return json({ error: 'Tulis jawabannya atau pilih berkasnya dulu.', code: 'OFFLINE_ANSWER_EMPTY' }, 400);
      const { data, error } = await db.from('sp_offline_policies').update({ status: 'REPORTED', version: c.version + 1 }).eq('id', c.id).eq('version', c.version).select('id').maybeSingle();
      if (error) return gagal(error);
      if (!data) return tolak('OFFLINE_CHANGED');
      await catat(db, c.id, me, 'ANSWERED', { note: note || null, document_id: berkasnya?.id ?? null });
      await db.from('sp_admin_notifications').insert({ type: 'OFFLINE_POLICY_REPORTED', title: 'Mitra sudah menjawab', body: `Laporan ${c.case_number} bisa dilanjutkan di menu Polis manual.`, metadata: { case_id: c.id } }).then(() => {}, () => {});
      return tampil(c.id);
    }

    // Mitra melapor: beberapa kolom saja, sisanya dilengkapi tim SurePath.
    case 'agent_report_offline_policy': {
      if (!OFFLINE_POLICY_AGENT_ENTRY) return json({ error: 'Pelaporan dari aplikasi belum dibuka. Kirim polisnya ke tim SurePath.', code: 'OFFLINE_AGENT_CLOSED' }, 403);
      const key = id(p.request_key);
      if (!key) return json({ error: 'request_key wajib' }, 400);
      const { data: ada } = await db.from('sp_offline_policies').select('id, agent_id').eq('request_key', key).maybeSingle();
      if (ada) return ada.agent_id === me ? tampil(ada.id) : tolak('OFFLINE_FORBIDDEN');
      if (!(await ctx.checkRateLimit(`offline-report:${me}`, 20))) return json({ error: 'Terlalu banyak laporan dalam satu jam. Coba lagi nanti.' }, 429);
      const { fields, errors } = readOfflineFields({
        agent_id: me, client_name: p.client_name, client_phone: p.client_phone, product_line: p.product_line, insurer_id: p.insurer_id,
        policy_number: p.policy_number, object_name: p.object_name, start_date: p.start_date,
      }, today);
      if (!fields.policy_number) errors.policy_number ??= 'Isi nomor polis.';
      if (Object.keys(errors).length) return json({ error: 'Periksa lagi isian yang ditandai.', code: 'OFFLINE_FIELDS', fields: errors }, 400);
      // Hanya polisnya sendiri yang diperiksa di sini, supaya nomor polis mitra lain tidak bisa ditebak.
      const { data: milik } = await db.from('sp_offline_policies').select('id, status, source, policy_number').eq('agent_id', me).limit(500);
      if ((milik ?? []).some((x: Baris) => !['REJECTED', 'CANCELLED', 'DRAFT'].includes(x.status) && policyKey(x.policy_number) === policyKey(fields.policy_number))) return tolak('POLICY_DUPLICATE');
      const { data, error } = await db.from('sp_offline_policies').insert({ ...fields, request_key: key, source: 'AGENT', status: 'REPORTED', created_by: me }).select('id, case_number').single();
      if (error) return gagal(error);
      await catat(db, data.id, me, 'REPORTED', { note: p.note ? String(p.note).trim().slice(0, 500) : null });
      await db.from('sp_admin_notifications').insert({ type: 'OFFLINE_POLICY_REPORTED', title: 'Mitra melaporkan penutupan', body: `Laporan ${data.case_number} menunggu dilengkapi di menu Polis manual.`, metadata: { case_id: data.id } }).then(() => {}, () => {});
      return tampil(data.id);
    }

    // ── Berkas ─────────────────────────────────────────────────────────────
    case 'offline_policy_upload': {
      const c = await ambil(p.id);
      if (apakahJawaban(c)) return c;
      const kind = String(p.kind ?? ''), mime = String(p.mime_type ?? '').toLowerCase(), b64 = typeof p.file_b64 === 'string' ? p.file_b64 : '';
      if (!(kind in DOCUMENT_KINDS) || (mitra && !BERKAS_MITRA.includes(kind)) || !FILE_MIMES.includes(mime)) return json({ error: 'Berkasnya harus PDF atau foto (JPG, PNG, WebP).' }, 400);
      if (['REJECTED', 'CANCELLED'].includes(c.status) || (kind === 'POLICY' && !EDITABLE.includes(c.status)) || (mitra && !['REPORTED', 'NEEDS_AGENT'].includes(c.status))) return tolak('OFFLINE_LOCKED');
      if (!b64 || b64.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8) return json({ error: 'Ukuran berkas paling besar 10 MB.' }, 400);
      if (!(await ctx.checkRateLimit(`offline-upload:${me}`, 60))) return json({ error: 'Terlalu banyak unggahan dalam satu jam. Coba lagi nanti.' }, 429);
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)); } catch { return json({ error: 'Berkas tidak terbaca.' }, 400); }
      const foto = mime.startsWith('image/') ? await normalizeRasterImage(bytes, mime, { maxBytes: MAX_FILE_BYTES, maxPixels: 25_000_000 }) : null;
      if (mime.startsWith('image/') ? !foto : !matchesFileSignature(bytes, mime)) return json({ error: 'Isi berkas tidak cocok dengan jenisnya. Coba simpan ulang, lalu unggah lagi.' }, 400);
      const isi = foto?.bytes ?? bytes;
      const sidik = [...new Uint8Array(await crypto.subtle.digest('SHA-256', isi as unknown as ArrayBuffer))].map((x) => x.toString(16).padStart(2, '0')).join('');
      const { data: sama } = await db.from('sp_offline_policy_documents').select('id, case_id').eq('sha256', sidik).eq('status', 'READY').limit(20);
      const diSini = (sama ?? []).find((d: Baris) => d.case_id === c.id);
      if (diSini) return json({ data: { id: diSini.id, already: true, reused: false } });
      const path = `${c.id}/${kind.toLowerCase()}-${crypto.randomUUID()}.${foto?.ext ?? 'pdf'}`;
      const { error: upErr } = await db.storage.from(BUCKET).upload(path, isi, { contentType: foto?.mime ?? mime, upsert: false });
      if (upErr) { console.error('[offlinePolicies] unggah gagal:', upErr.message); return json({ error: 'Berkas belum tersimpan. Coba lagi.' }, 502); }
      const namaBerkas = String(p.file_name ?? 'berkas').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 120) || 'berkas';
      const { data, error } = await db.from('sp_offline_policy_documents').insert({
        case_id: c.id, kind, path, file_name: namaBerkas, mime: foto?.mime ?? mime, size_bytes: isi.length, sha256: sidik, status: 'READY', uploaded_by: me, uploaded_role: caller.role, ready_at: new Date().toISOString(),
      }).select('id').single();
      if (error) { await db.storage.from(BUCKET).remove([path]).catch(() => {}); return gagal(error); }
      await catat(db, c.id, me, 'DOCUMENT', { document_id: data.id, visibility: kind === 'POLICY' || mitra ? 'ALL' : 'INTERNAL', data: { kind } });
      return json({ data: { id: data.id, already: false, reused: admin && (sama ?? []).length > 0 } });
    }

    case 'offline_policy_document_url': {
      const docId = id(p.document_id);
      const { data: doc } = docId ? await db.from('sp_offline_policy_documents').select('id, case_id, kind, path, file_name, mime').eq('id', docId).eq('status', 'READY').maybeSingle() : { data: null };
      if (!doc) return tolak('OFFLINE_NOT_FOUND');
      const c = await ambil(doc.case_id);
      if (apakahJawaban(c)) return c;
      // Bukti bayar dan surat internal tidak dibuka untuk mitra.
      if (!admin && doc.kind !== 'POLICY') return tolak('OFFLINE_FORBIDDEN');
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(doc.path, URL_TTL_SEC);
      if (error || !data?.signedUrl) return json({ error: 'Berkas belum bisa dibuka. Coba lagi.' }, 502);
      return json({ data: { url: data.signedUrl, mime: doc.mime, file_name: doc.file_name, expires_in: URL_TTL_SEC } });
    }

    // Pathy membaca polis dan mengusulkan isian. Tidak ada yang disimpan di sini.
    case 'offline_policy_read': {
      if (!admin) return tolak('OFFLINE_FORBIDDEN');
      if (!(await ctx.checkRateLimit(`offline-read:${me}`, 40))) return json({ error: 'Terlalu sering dalam satu jam. Isi manual dulu.' }, 429);
      const teks = typeof p.text === 'string' ? p.text.slice(0, 24_000) : '';
      const docId = id(p.document_id);
      const b64 = typeof p.file_b64 === 'string' ? p.file_b64 : '';
      // deno-lint-ignore no-explicit-any
      let isi: any;
      const gambar = (url: string) => [{ type: 'text', text: 'Baca polis pada gambar ini.' }, { type: 'image_url', image_url: { url } }];
      if (teks.trim().length >= 40) isi = `Isi polis:\n"""\n${teks.replace(/"""/g, '"')}\n"""`;
      else if (b64) {
        // Foto dibaca sebelum catatannya ada; tidak disimpan.
        if (b64.length > Math.ceil(READ_IMAGE_BYTES / 3) * 4 + 8) return json({ error: 'Fotonya terlalu besar untuk dibaca. Isi manual dulu.', code: 'READ_UNAVAILABLE' }, 400);
        let foto = null;
        try { foto = await normalizeRasterImage(Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)), String(p.mime_type ?? ''), { maxBytes: READ_IMAGE_BYTES, maxPixels: 25_000_000 }); } catch { /* ditolak di bawah */ }
        if (!foto) return json({ error: 'Isi berkas tidak cocok dengan jenisnya. Coba simpan ulang, lalu unggah lagi.' }, 400);
        let biner = '';
        for (let i = 0; i < foto.bytes.length; i += 0x8000) biner += String.fromCharCode(...foto.bytes.subarray(i, i + 0x8000));
        isi = gambar(`data:${foto.mime};base64,${btoa(biner)}`);
      } else if (docId) {
        const { data: doc } = await db.from('sp_offline_policy_documents').select('path, mime').eq('id', docId).eq('status', 'READY').maybeSingle();
        if (!doc) return tolak('OFFLINE_NOT_FOUND');
        if (!String(doc.mime).startsWith('image/')) return json({ error: 'Pathy baru bisa membaca foto polis. Isi dari PDF-nya secara manual.', code: 'READ_PDF_UNSUPPORTED' }, 422);
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(doc.path, 60);
        if (!signed?.signedUrl) return json({ error: 'Berkas belum bisa dibaca.' }, 502);
        isi = gambar(signed.signedUrl);
      } else return json({ error: 'Tidak ada yang bisa dibaca.' }, 400);
      try {
        const cfg = await resolveAiProvider(db);
        if (!cfg) return json({ error: 'Pathy belum bisa membaca sekarang. Isi manual dulu.', code: 'READ_UNAVAILABLE' }, 503);
        const { res } = await fetchChatCompletion(cfg, { messages: [{ role: 'system', content: READ_PROMPT }, { role: 'user', content: isi }], temperature: 0, maxTokens: 1200, responseFormat: { type: 'json_object' }, title: 'SurePath polis manual' });
        if (!res.ok) return json({ error: 'Pathy belum bisa membaca berkas ini. Isi manual dulu.', code: 'READ_UNAVAILABLE' }, 503);
        const keluar = String((await res.json())?.choices?.[0]?.message?.content ?? '').replace(/^```(?:json)?|```$/g, '').trim();
        const hasil = cleanReading(JSON.parse(keluar), today);
        const { data: insurers } = await db.from('sp_insurers').select('id, name').eq('is_active', true);
        const rapi = (s: unknown) => String(s ?? '').toLowerCase().replace(/\b(pt|tbk|asuransi|insurance|indonesia|persero|syariah|unit usaha)\b|[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        const cari = rapi(hasil.insurer_name);
        const cocok = cari.length >= 3 ? (insurers ?? []).filter((i: Baris) => { const n = rapi(i.name); return n.length >= 3 && (n.includes(cari) || cari.includes(n)); }) : [];
        return json({ data: { ...hasil, insurer_id: cocok.length === 1 ? cocok[0].id : null } });
      } catch { return json({ error: 'Pathy belum bisa membaca berkas ini. Isi manual dulu.', code: 'READ_UNAVAILABLE' }, 503); }
    }
  }
  return null;
}
