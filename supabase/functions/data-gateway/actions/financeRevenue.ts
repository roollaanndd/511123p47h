// financeRevenue.ts — v2.20.0: komisi OJK & pendapatan tambahan per asuransi.
//
// Aksi baca: FINANCE_ROLES = MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER,
// FINANCE_DIRECTOR. Ubah tarif (upsert): hanya MASTER_ADMIN/ADMIN, dari menu
// Admin › Asuransi › Pendapatan SurePath (v2.21.1). OPERATOR, INSURANCE_ADMIN,
// agen, mitra, B2B dan nasabah selalu ditolak.
//   admin_list_insurer_finance_terms   — daftar tarif semua asuransi + riwayat.
//   admin_upsert_insurer_finance_terms — simpan tarif (insurer, jenis produk,
//                                        berlaku mulai). Tarif baru = baris
//                                        baru; snapshot lama tidak berubah.
//   admin_policy_revenue_report        — laporan per order dalam rentang
//                                        tanggal (maks. 366 hari), dengan
//                                        total; order tanpa snapshot ditandai.
//   admin_capture_policy_revenue       — catat snapshot untuk order lama yang
//                                        belum punya (BACKFILL). Tidak menimpa.
//
// capturePolicyRevenue() dipanggil create_policy_order setelah order masuk.
// Tabelnya deny-all (lihat migration 20261214); agen tidak bisa membacanya.
import type { GatewayContext, ActionResult } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import {
  computePolicyRevenue,
  jakartaDate,
  pickFinanceTerms,
  type FinanceTerms,
} from '../../_shared/policyRevenue.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TERMS_COLS = 'id, insurer_id, product_type, ojk_commission_rate, additional_income_rate, effective_from';
const ORDER_COLS = 'id, created_at, insurer_id, vehicle_type, base_premium, addon_premium, admin_fee, stamp_duty, application_fee, delivery_fee, discount_amount, total_premium, commission_rate, commission_amount, coin_reward';

/** Catat snapshot pendapatan satu atau beberapa order. Tidak pernah menimpa snapshot yang sudah ada. */
export async function capturePolicyRevenue(
  db: any,
  orders: Array<Record<string, any>>,
  source: 'ORDER_CREATED' | 'BACKFILL',
): Promise<{ captured: number; error?: string }> {
  const withInsurer = orders.filter(o => o?.id);
  if (withInsurer.length === 0) return { captured: 0 };
  const insurerIds = [...new Set(withInsurer.map(o => o.insurer_id).filter(Boolean))];
  let terms: FinanceTerms[] = [];
  if (insurerIds.length > 0) {
    const { data, error } = await db.from('sp_insurer_finance_terms').select(TERMS_COLS).in('insurer_id', insurerIds);
    if (error) return { captured: 0, error: error.message ?? String(error) };
    terms = (data ?? []) as FinanceTerms[];
  }
  const rows = withInsurer.map(o => {
    const picked = pickFinanceTerms(terms, o.insurer_id, o.vehicle_type, jakartaDate(o.created_at));
    return {
      order_id: o.id,
      insurer_id: o.insurer_id ?? null,
      product_type: o.vehicle_type ?? null,
      terms_id: picked?.id ?? null,
      source,
      ...computePolicyRevenue(o, picked),
    };
  });
  const { error } = await db.from('sp_policy_revenue').upsert(rows, { onConflict: 'order_id', ignoreDuplicates: true });
  if (error) return { captured: 0, error: error.message ?? String(error) };
  return { captured: rows.length };
}

function rateParam(v: unknown): number | null {
  // Admin mengetik persen (25 = 25%); disimpan sebagai pecahan 0..1.
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 10_000;
}

export async function handleFinanceRevenueAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params: p, caller } = ctx;
  switch (action) {
    case 'admin_list_insurer_finance_terms': {
      if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
      const [{ data: insurers, error: iErr }, { data: terms, error: tErr }] = await Promise.all([
        db.from('sp_insurers').select('id, code, name, is_active').order('name'),
        db.from('sp_insurer_finance_terms')
          .select('id, insurer_id, product_type, ojk_commission_rate, additional_income_rate, effective_from, notes, updated_by, updated_at')
          .order('effective_from', { ascending: false }),
      ]);
      if (iErr) { const e = safeError(iErr); return json(e.body, e.status); }
      if (tErr) { const e = safeError(tErr); return json(e.body, e.status); }
      return json({ data: { insurers: insurers ?? [], terms: terms ?? [] } });
    }

    case 'admin_upsert_insurer_finance_terms': {
      // v2.21.1 — tarif hanya diatur di Admin › Asuransi (MASTER_ADMIN/ADMIN).
      if (!caller.isCoreAdmin) return json({ error: 'Forbidden: hanya admin inti yang boleh mengubah tarif' }, 403);
      const insurerId = String(p.insurer_id ?? '');
      if (!UUID.test(insurerId)) return json({ error: 'Asuransi tidak valid' }, 400);
      const productType = String(p.product_type ?? 'ALL').toUpperCase();
      if (!/^[A-Z_]{2,30}$/.test(productType)) return json({ error: 'Jenis produk tidak valid' }, 400);
      const ojk = rateParam(p.ojk_commission_pct);
      const add = rateParam(p.additional_income_pct);
      if (ojk === null || add === null) return json({ error: 'Persentase harus 0 sampai 100' }, 400);
      const effectiveFrom = String(p.effective_from ?? jakartaDate(new Date()));
      if (!ISO_DATE.test(effectiveFrom)) return json({ error: 'Tanggal berlaku tidak valid' }, 400);
      const notes = p.notes == null || p.notes === '' ? null : String(p.notes).slice(0, 500);
      const { data, error } = await db.from('sp_insurer_finance_terms').upsert({
        insurer_id: insurerId,
        product_type: productType,
        ojk_commission_rate: ojk,
        additional_income_rate: add,
        effective_from: effectiveFrom,
        notes,
        updated_by: caller.email || caller.authId,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'insurer_id,product_type,effective_from' }).select().single();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      ctx.logActivity(insurerId, null, 'FINANCE_TERMS_UPDATED', {
        product_type: productType, ojk_commission_rate: ojk, additional_income_rate: add, effective_from: effectiveFrom,
      });
      return json({ data });
    }

    case 'admin_policy_revenue_report': {
      if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
      const from = String(p.from ?? '');
      const to = String(p.to ?? '');
      if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) return json({ error: 'Rentang tanggal tidak valid' }, 400);
      const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
      if (days > 366) return json({ error: 'Rentang maksimal 1 tahun' }, 400);
      const insurerId = p.insurer_id ? String(p.insurer_id) : '';
      if (insurerId && !UUID.test(insurerId)) return json({ error: 'Asuransi tidak valid' }, 400);

      // Tanggal dibaca sebagai hari di Jakarta (UTC+7).
      let q = db.from('sp_policy_orders')
        .select('id, order_number, created_at, status, insurer_id, vehicle_type, product_name, policy_number')
        .gte('created_at', `${from}T00:00:00+07:00`)
        .lte('created_at', `${to}T23:59:59.999+07:00`)
        .order('created_at', { ascending: true })
        .limit(5000);
      if (insurerId) q = q.eq('insurer_id', insurerId);
      const { data: orders, error: oErr } = await q;
      if (oErr) { const e = safeError(oErr); return json(e.body, e.status); }
      const list = (orders ?? []) as Array<Record<string, any>>;
      const ids = list.map(o => o.id);
      const revenue: Record<string, any> = {};
      for (let i = 0; i < ids.length; i += 500) {
        const { data: rows, error: rErr } = await db.from('sp_policy_revenue').select('*').in('order_id', ids.slice(i, i + 500));
        if (rErr) { const e = safeError(rErr); return json(e.body, e.status); }
        for (const r of rows ?? []) revenue[r.order_id] = r;
      }
      const { data: insurers } = await db.from('sp_insurers').select('id, name');
      const insurerName: Record<string, string> = {};
      for (const i of insurers ?? []) insurerName[i.id] = i.name;

      const rows = list.map(o => ({
        order_id: o.id,
        order_number: o.order_number ?? null,
        created_at: o.created_at,
        status: o.status,
        policy_number: o.policy_number ?? null,
        product_name: o.product_name ?? null,
        insurer_id: o.insurer_id ?? null,
        insurer_name: o.insurer_id ? (insurerName[o.insurer_id] ?? null) : null,
        revenue: revenue[o.id] ?? null,
      }));
      return json({ data: { rows, truncated: list.length >= 5000 } });
    }

    case 'admin_capture_policy_revenue': {
      if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
      const ids = Array.isArray(p.order_ids) ? p.order_ids.map(String).filter((s: string) => UUID.test(s)) : [];
      if (ids.length === 0 || ids.length > 500) return json({ error: 'Pilih 1–500 order' }, 400);
      const { data: existing, error: eErr } = await db.from('sp_policy_revenue').select('order_id').in('order_id', ids);
      if (eErr) { const e = safeError(eErr); return json(e.body, e.status); }
      const have = new Set((existing ?? []).map((r: any) => r.order_id));
      const missing = ids.filter((id: string) => !have.has(id));
      if (missing.length === 0) return json({ data: { captured: 0, skipped: ids.length } });
      const { data: orders, error: oErr } = await db.from('sp_policy_orders').select(ORDER_COLS).in('id', missing);
      if (oErr) { const e = safeError(oErr); return json(e.body, e.status); }
      const res = await capturePolicyRevenue(db, orders ?? [], 'BACKFILL');
      if (res.error) return json({ error: `Gagal mencatat: ${res.error}` }, 500);
      ctx.logActivity(null, null, 'POLICY_REVENUE_BACKFILL', { count: res.captured });
      return json({ data: { captured: res.captured, skipped: ids.length - missing.length } });
    }

    default:
      return null;
  }
}
