// sppa.ts — persetujuan SPPA oleh nasabah sebelum pembayaran (4 aksi).
//
//   create_sppa_link               (login: agen pemilik / admin)
//   get_public_sppa                (publik, token HMAC 7 hari)
//   confirm_public_sppa            (publik, token HMAC) → catat persetujuan → invoice Xendit
//   record_sppa_agent_attestation  (login: agen pemilik) — cadangan bila nasabah
//                                  membayar di perangkat agen
//
// SPPA adalah permintaan nasabah kepada penanggung. Agen mengisi wizard atas
// nama nasabah, jadi pembayaran order wizard baru dibuka setelah ada catatan
// persetujuan di vehicle_details.sppa_consent yang sidiknya sama dengan isi
// order saat itu (gerbang di _shared/xenditOrderInvoice.ts). Catatan hanya
// ditulis di sini; create_policy_order membuang nilai kiriman klien.
// Lihat docs/SPPA.md.

import type { GatewayContext, ActionResult } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { issueSppaLink, checkSppaLink, consentFingerprintSecret } from '../../_shared/policyLinkServer.ts';
import { agentCodeFor } from '../../_shared/insurerView.ts';
import { createOrReuseOrderInvoice } from '../../_shared/xenditOrderInvoice.ts';
import { PURCHASE_TERMS_VERSION } from '../../_shared/purchaseTerms.ts';
import {
  SPPA_ORDER_COLUMNS,
  CONTENT_HASH_RE,
  buildConsentRecord,
  checkAgentAttestation,
  checkCustomerConsent,
  fingerprintHash,
  maskEmail,
  maskNik,
  maskPhone,
  readConsentRecord,
  requiresSppaConsent,
  sppaContentHash,
  typedNameMatches,
  type SppaConsentRecord,
} from '../../_shared/sppaConsent.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ORDER_SELECT = Array.from(new Set([
  'id', 'agent_id', 'client_id', 'status', 'deleted_at', 'updated_at', 'created_at',
  'ojk_rate', 'discount_rate', ...SPPA_ORDER_COLUMNS,
])).join(', ');

/** Status yang masih boleh menerima persetujuan SPPA. */
const CONSENTABLE_STATUS = new Set(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED']);

const CONTENT_CHANGED = { error: 'Isi SPPA baru saja berubah. Muat ulang lalu baca lagi sebelum menyetujui.', code: 'SPPA_CONTENT_CHANGED' };
const INVALID_LINK = 'Tautan SPPA tidak valid atau sudah kedaluwarsa. Minta tautan baru ke agen Anda.';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const obj = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {});

/** Tahap pembayaran untuk halaman publik. */
// deno-lint-ignore no-explicit-any
async function paymentState(db: any, order: Row): Promise<'OPEN' | 'PAID' | 'WAITING_REVIEW' | 'CLOSED'> {
  if (order.status === 'ISSUED') return 'PAID';
  if (order.status === 'CANCELLED' || order.status === 'REJECTED') return 'CLOSED';
  const { data: paid } = await db.from('sp_payments')
    .select('id')
    .eq('order_id', order.id)
    .eq('status', 'PAID')
    .limit(1)
    .maybeSingle();
  if (paid) return 'PAID';
  return order.status === 'SUBMITTED' ? 'OPEN' : 'WAITING_REVIEW';
}

/** Ringkasan persetujuan yang aman ditampilkan (tanpa sidik perangkat). */
function publicConsent(rec: SppaConsentRecord | null, currentHash: string) {
  if (!rec) return null;
  return {
    method: rec.method,
    consented_at: rec.consented_at,
    terms_version: rec.terms_version,
    matches_current: rec.content_hash === currentHash,
  };
}

/**
 * Order untuk ditampilkan di halaman publik: hanya kolom SPPA, NIK/HP/email
 * disamarkan, foto/laporan AI/data internal tidak ikut.
 */
function publicOrder(order: Row): Row {
  const vd = obj(order.vehicle_details);
  const uw = obj(vd.uw);
  const ins = obj(vd.insured);
  const pv = obj(vd.photo_verification);
  return {
    order_number: order.order_number,
    product_code: order.product_code,
    product_name: order.product_name,
    insurer_name: order.insurer_name,
    coverage_type: order.coverage_type,
    vehicle_type: order.vehicle_type,
    sum_insured: order.sum_insured,
    zone: order.zone,
    ojk_rate: order.ojk_rate,
    start_date: order.start_date,
    end_date: order.end_date,
    base_premium: order.base_premium,
    addon_premium: order.addon_premium,
    admin_fee: order.admin_fee,
    stamp_duty: order.stamp_duty,
    application_fee: order.application_fee,
    delivery_fee: order.delivery_fee,
    delivery_method: order.delivery_method,
    discount_amount: order.discount_amount,
    discount_rate: order.discount_rate,
    total_premium: order.total_premium,
    addons: order.addons,
    created_at: order.created_at,
    client_name: ins.name ?? order.client_name,
    client_ktp: maskNik(ins.nik ?? order.client_ktp),
    client_phone: maskPhone(ins.phone ?? order.client_phone),
    client_email: maskEmail(ins.email ?? order.client_email),
    vehicle_details: {
      make: vd.make, model: vd.model, variant: vd.variant, year: vd.year, color: vd.color,
      plate: vd.plate, chassis_number: vd.chassis_number ?? vd.chassis, engine_number: vd.engine_number ?? vd.engine,
      province: vd.province, usage: vd.usage,
      uw: {
        use_category: uw.use_category, is_brand_new: uw.is_brand_new, bstk_date: uw.bstk_date,
        leasing_company: uw.leasing_company, deductibles: uw.deductibles,
      },
      insured: {
        holder_type: ins.holder_type === 'COMPANY' ? 'COMPANY' : 'PERSONAL',
        name: ins.name ?? order.client_name,
        nik: ins.holder_type === 'COMPANY' ? null : maskNik(ins.nik ?? order.client_ktp),
        npwp: ins.holder_type === 'COMPANY' ? maskNik(ins.npwp) : null,
        phone: maskPhone(ins.phone ?? order.client_phone),
        email: maskEmail(ins.email ?? order.client_email),
        birth_date: ins.birth_date, occupation: ins.occupation,
        address: ins.address, city: ins.city, postal_code: ins.postal_code,
      },
      declarations: vd.declarations,
    },
    photo_assessment: typeof pv.status === 'string' && Number.isFinite(Number(pv.score))
      ? { status: pv.status, score: Number(pv.score), threshold: Number(pv.threshold ?? 80) }
      : null,
  };
}

/**
 * Tulis vehicle_details dengan kunci optimis pada updated_at, supaya dua
 * permintaan bersamaan tidak saling menimpa jsonb. Satu kali coba ulang.
 */
// deno-lint-ignore no-explicit-any
async function writeVehicleDetails(db: any, order: Row, mutate: (vd: Row) => Row, contentHash?: string): Promise<{ ok: boolean; vd?: Row; error?: unknown; changed?: boolean }> {
  let current = order;
  for (let attempt = 0; attempt < 2; attempt++) {
    const next = mutate({ ...obj(current.vehicle_details) });
    const nowIso = new Date().toISOString();
    let q = db.from('sp_policy_orders')
      .update({ vehicle_details: next, updated_at: nowIso })
      .eq('id', current.id);
    q = current.updated_at ? q.eq('updated_at', current.updated_at) : q.is('updated_at', null);
    const { data, error } = await q.select('id').maybeSingle();
    if (error) return { ok: false, error };
    if (data) return { ok: true, vd: next };
    const { data: fresh, error: freshErr } = await db.from('sp_policy_orders')
      .select(ORDER_SELECT).eq('id', current.id).maybeSingle();
    if (freshErr || !fresh) return { ok: false, error: freshErr };
    // Persetujuan hanya berlaku untuk isi yang dilihat penyetujunya.
    if (contentHash && (await sppaContentHash(fresh)) !== contentHash) return { ok: false, changed: true };
    current = { ...current, ...fresh };
  }
  return { ok: false };
}

export async function handleSppaAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, checkRateLimit } = ctx;

  switch (action) {
    // ── Agen pemilik / admin membuat tautan konfirmasi SPPA ─────────────────
    case 'create_sppa_link': {
      if (!caller.spUser) return json({ error: 'No profile' }, 403);
      const orderId = String(params.order_id ?? '');
      if (!UUID_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
      const { data: order, error } = await db.from('sp_policy_orders')
        .select('id, agent_id, status, deleted_at, vehicle_details')
        .eq('id', orderId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      const isOwnerAgent = order && caller.ownerIds.includes(String(order.agent_id));
      if (!order || order.deleted_at || !(isOwnerAgent || caller.isAdmin)) {
        return json({ error: 'Order tidak ditemukan' }, 404);
      }
      if (!requiresSppaConsent(order.vehicle_details)) {
        return json({ error: 'Order ini tidak memakai SPPA digital.' }, 409);
      }
      if (!CONSENTABLE_STATUS.has(String(order.status))) {
        return json({ error: 'Order sudah tidak menunggu persetujuan nasabah.' }, 409);
      }
      try {
        const link = await issueSppaLink(db, String(order.id));
        const rec = readConsentRecord(obj(order.vehicle_details).sppa_consent);
        return json({ data: { ...link, consent_method: rec?.method ?? null } });
      } catch (e) {
        console.error('[create_sppa_link]', e instanceof Error ? e.message : String(e));
        return json({ error: 'Tautan SPPA gagal dibuat. Coba lagi.' }, 500);
      }
    }

    // ── Publik: buka SPPA dari tautan ───────────────────────────────────────
    case 'get_public_sppa': {
      const verdict = await checkSppaLink(String(params.token ?? '')).catch(() => null);
      if (!verdict || !verdict.ok) {
        const expired = Boolean(verdict && !verdict.ok && verdict.reason === 'EXPIRED');
        return json({ error: INVALID_LINK, code: expired ? 'EXPIRED' : 'INVALID' }, expired ? 410 : 404);
      }
      const { data: order, error } = await db.from('sp_policy_orders')
        .select(ORDER_SELECT).eq('id', verdict.orderId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      if (!order || order.deleted_at || !requiresSppaConsent(order.vehicle_details)) {
        return json({ error: INVALID_LINK, code: 'INVALID' }, 404);
      }
      const contentHash = await sppaContentHash(order);
      const rec = readConsentRecord(obj(order.vehicle_details).sppa_consent);
      let agentContact: { name: string | null; phone: string | null } | null = null;
      if (order.agent_id) {
        const { data: ag } = await db.from('sp_users').select('name, phone').eq('id', String(order.agent_id)).maybeSingle();
        if (ag) agentContact = { name: String(ag.name ?? '').split(/\s+/)[0] || null, phone: ag.phone ?? null };
      }
      return json({
        data: {
          order: publicOrder(order),
          content_hash: contentHash,
          terms_version: PURCHASE_TERMS_VERSION,
          consent: publicConsent(rec, contentHash),
          // Datanya diperbaiki setelah disetujui (resubmit_order): minta setuju lagi.
          consent_needed: !rec && CONSENTABLE_STATUS.has(String(order.status)),
          payment_state: await paymentState(db, order),
          agent_contact: agentContact,
          link_expires_at: verdict.expiresAt,
        },
      });
    }

    // ── Publik: nasabah menyetujui SPPA lalu lanjut bayar ───────────────────
    case 'confirm_public_sppa': {
      const verdict = await checkSppaLink(String(params.token ?? '')).catch(() => null);
      if (!verdict || !verdict.ok) {
        const expired = Boolean(verdict && !verdict.ok && verdict.reason === 'EXPIRED');
        return json({ error: INVALID_LINK, code: expired ? 'EXPIRED' : 'INVALID' }, expired ? 410 : 404);
      }
      if (!(await checkRateLimit(`sppa-confirm:${verdict.orderId}`, 20))) {
        return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 1 jam.' }, 429);
      }
      const { data: order, error } = await db.from('sp_policy_orders')
        .select(ORDER_SELECT).eq('id', verdict.orderId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      if (!order || order.deleted_at || !requiresSppaConsent(order.vehicle_details)) {
        return json({ error: INVALID_LINK, code: 'INVALID' }, 404);
      }
      const payState = await paymentState(db, order);
      // Order lunas hanya perlu disetujui lagi bila isinya diperbaiki setelah
      // persetujuan lama (resubmit_order menghapus persetujuan yang tidak cocok).
      if (payState === 'PAID' && readConsentRecord(obj(order.vehicle_details).sppa_consent)) {
        return json({ error: 'Order ini sudah dibayar.', code: 'ALREADY_PAID' }, 409);
      }
      if (!CONSENTABLE_STATUS.has(String(order.status))) {
        return json({ error: 'Order ini sudah ditutup. Hubungi agen Anda.', code: 'CLOSED' }, 409);
      }

      if (String(params.terms_version ?? '') !== PURCHASE_TERMS_VERSION) {
        return json({ error: 'Syarat & Ketentuan sudah diperbarui. Muat ulang halaman lalu baca kembali.', code: 'TERMS_OUTDATED' }, 409);
      }
      const contentHash = await sppaContentHash(order);
      const sentHash = String(params.content_hash ?? '');
      if (!CONTENT_HASH_RE.test(sentHash) || sentHash !== contentHash) {
        return json({ error: 'Isi SPPA berubah sejak halaman dibuka. Muat ulang lalu baca kembali.', code: 'SPPA_CONTENT_CHANGED' }, 409);
      }
      const vd = obj(order.vehicle_details);
      const existing = readConsentRecord(vd.sppa_consent);
      let consent: SppaConsentRecord;
      if (existing && existing.method === 'CUSTOMER_LINK' && existing.content_hash === contentHash) {
        // Idempoten: nasabah sudah menyetujui isi yang sama (mis. kembali dari
        // halaman bayar). Langsung ke tagihan tanpa mengubah catatan.
        consent = existing;
      } else {
        const check = checkCustomerConsent(params.consent);
        if (!check.ok) return json({ error: check.error, code: 'CONSENT_INCOMPLETE', missing: check.missing }, 400);
        const holderName = obj(vd.insured).name ?? order.client_name;
        if (!typedNameMatches(params.typed_name, holderName)) {
          return json({ error: 'Ketik nama lengkap Anda persis seperti nama pemegang polis di SPPA.', code: 'NAME_MISMATCH' }, 400);
        }
        const secret = consentFingerprintSecret();
        const [ipHash, uaHash] = await Promise.all([
          fingerprintHash(secret, ctx.reqIp),
          fingerprintHash(secret, ctx.reqUserAgent),
        ]);
        consent = buildConsentRecord({
          method: 'CUSTOMER_LINK',
          items: check.items,
          contentHash,
          nowIso: new Date().toISOString(),
          ipHash,
          uaHash,
          typedName: String(params.typed_name ?? ''),
          submitFp: obj(vd.sppa_submit_fp),
        });
        const written = await writeVehicleDetails(db, order, (cur) => {
          const prev = readConsentRecord(cur.sppa_consent);
          return {
            ...cur,
            // Atestasi agen sebelumnya tetap disimpan sebagai jejak.
            ...(prev && prev.method === 'AGENT_ATTESTED' && !cur.sppa_agent_attestation ? { sppa_agent_attestation: prev } : {}),
            sppa_consent: consent,
          };
        }, contentHash);
        if (!written.ok) {
          if (written.changed) return json(CONTENT_CHANGED, 409);
          if (written.error) { const e = safeError(written.error); return json(e.body, e.status); }
          return json({ error: 'Persetujuan belum tersimpan. Coba lagi.' }, 409);
        }
        if (order.agent_id) {
          db.from('sp_notifications').insert({
            agent_id: String(order.agent_id),
            type: 'ORDER_UPDATE',
            title: 'Nasabah menyetujui SPPA',
            body: `Nasabah sudah membaca dan menyetujui SPPA order ${order.order_number ?? ''}.`,
            read: false,
            metadata: { order_id: order.id, sppa_consent: true, link: `policy:order:${order.id}` },
          }).then(() => {}, () => {});
        }
      }

      if (payState !== 'OPEN') {
        return json({ data: { consent: publicConsent(consent, contentHash), payment_state: payState, invoice_url: null } });
      }
      const outcome = await createOrReuseOrderInvoice(db, String(order.id));
      if (!outcome.ok) {
        // Persetujuan tetap tercatat; pembayaran bisa dicoba lagi.
        return json({
          data: { consent: publicConsent(consent, contentHash), payment_state: payState, invoice_url: null },
          error: 'Persetujuan tersimpan, tetapi tagihan belum bisa dibuat. Coba lagi sebentar lagi.',
          code: outcome.body.code ?? 'INVOICE_FAILED',
        }, outcome.status >= 500 ? 502 : outcome.status);
      }
      return json({
        data: {
          consent: publicConsent(consent, contentHash),
          payment_state: payState,
          invoice_url: outcome.body.invoice_url,
        },
      });
    }

    // ── Agen: atestasi bila nasabah membayar di perangkat agen ──────────────
    case 'record_sppa_agent_attestation': {
      if (!caller.spUser) return json({ error: 'No profile' }, 403);
      const orderId = String(params.order_id ?? '');
      if (!UUID_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
      if (!(await checkRateLimit(`sppa-attest:${caller.spUser.id}`, 30))) {
        return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 1 jam.' }, 429);
      }
      const { data: order, error } = await db.from('sp_policy_orders')
        .select(ORDER_SELECT).eq('id', orderId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      // Hanya agen pemilik order (bukan admin, bukan nasabah): atestasi adalah
      // pernyataan pribadi agen yang mendampingi nasabah.
      if (!order || order.deleted_at || !caller.ownerIds.includes(String(order.agent_id))) {
        return json({ error: 'Order tidak ditemukan' }, 404);
      }
      if (!requiresSppaConsent(order.vehicle_details)) {
        return json({ error: 'Order ini tidak memakai SPPA digital.' }, 409);
      }
      if (order.status !== 'SUBMITTED') {
        return json({ error: 'Order ini sudah tidak menunggu pembayaran.' }, 409);
      }
      if (String(params.terms_version ?? '') !== PURCHASE_TERMS_VERSION) {
        return json({ error: 'Syarat & Ketentuan sudah diperbarui. Muat ulang aplikasi.', code: 'TERMS_OUTDATED' }, 409);
      }
      const check = checkAgentAttestation(params.attestation);
      if (!check.ok) return json({ error: check.error, code: 'ATTESTATION_INCOMPLETE', missing: check.missing }, 400);
      const contentHash = await sppaContentHash(order);
      if (params.content_hash != null && String(params.content_hash) !== contentHash) {
        return json({ error: 'Isi SPPA berubah. Muat ulang order lalu coba lagi.', code: 'SPPA_CONTENT_CHANGED' }, 409);
      }
      const vd = obj(order.vehicle_details);
      const existing = readConsentRecord(vd.sppa_consent);
      // Persetujuan nasabah sendiri lebih kuat; jangan ditimpa atestasi agen.
      if (existing && existing.method === 'CUSTOMER_LINK' && existing.content_hash === contentHash) {
        return json({ data: { consent: publicConsent(existing, contentHash) } });
      }
      const secret = consentFingerprintSecret();
      const [ipHash, uaHash] = await Promise.all([
        fingerprintHash(secret, ctx.reqIp),
        fingerprintHash(secret, ctx.reqUserAgent),
      ]);
      const rec = buildConsentRecord({
        method: 'AGENT_ATTESTED',
        items: check.items,
        contentHash,
        nowIso: new Date().toISOString(),
        ipHash,
        uaHash,
        agentCode: agentCodeFor(caller.spUser as { role?: string; agent_code?: string }).agent_code,
      });
      const written = await writeVehicleDetails(db, order, (cur) => ({
        ...cur,
        sppa_consent: rec,
        sppa_agent_attestation: rec,
      }), contentHash);
      if (!written.ok) {
        if (written.changed) return json(CONTENT_CHANGED, 409);
        if (written.error) { const e = safeError(written.error); return json(e.body, e.status); }
        return json({ error: 'Atestasi belum tersimpan. Coba lagi.' }, 409);
      }
      return json({ data: { consent: publicConsent(rec, contentHash) } });
    }

    default:
      return null;
  }
}
