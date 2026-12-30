// orderRevision.ts — mitra memperbaiki order yang ditolak atau diminta
// melengkapi, lalu mengirimnya ulang (1 aksi: resubmit_order).
//
// Hanya akun yang mengajukan order (agent_id) yang boleh. Data penentu premi
// tidak bisa diubah di sini. Foto dan dokumen baru diunggah lebih dulu lewat
// upload_validated_document + orders_attach_documents; aksi ini menghitungnya.
// Setelah dikirim ulang keputusan lama dikosongkan dan order menunggu putusan
// baru: inilah status "Pending" di semua portal.
import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { stripAgentContactFromClient } from '../../_shared/clientContact.ts';
import { dispatchOrderResubmittedEmails } from '../../_shared/emailNotify.ts';
import { readConsentRecord, requiresSppaConsent, sppaContentHash } from '../../_shared/sppaConsent.ts';
import { escapeTelegramHtml, stripAgentEarnings } from '../../_shared/fieldFilter.ts';
import {
  applyChanges, cleanReason, currentValues, maskContacts, maskName, readChanges, readInsurerRequest, readRevisions,
  reasonOf, revisionNeeded, slotLabel, MAX_REVISIONS, REVISION_LABEL, type OrderRevision, type RevisionField,
} from '../../_shared/orderRevision.ts';
import { findClientIdByEmail } from './clientLink.ts';
import { writeOrder, type OrderRow } from './orderWrite.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STAFF_ROLES = new Set(['MASTER_ADMIN', 'ADMIN', 'OPERATOR']);

/** Dokumen yang diunggah pengaju atau SurePath setelah keputusan. */
async function newDocuments(db: GatewayContext['db'], order: OrderRow, ownerIds: readonly string[], since: string | null): Promise<Array<{ doc_type: string; slot: string | null }>> {
  let q = db.from('sp_documents').select('doc_type, meta, created_at, uploaded_by, uploaded_by_role')
    .eq('entity_type', 'policy_order').eq('entity_id', String(order.order_number ?? order.id));
  if (since) q = q.gt('created_at', since);
  const { data } = await q.limit(100);
  return ((data ?? []) as Array<{ doc_type: string; meta?: Record<string, unknown> | null; uploaded_by?: string | null; uploaded_by_role?: string | null }>)
    .filter((d) => ownerIds.includes(String(d.uploaded_by)) || STAFF_ROLES.has(String(d.uploaded_by_role)))
    // Laporan audit dibuat sistem, bukan kiriman mitra.
    .filter((d) => d.doc_type !== 'SURVEY_AUDIT_REPORT')
    .map((d) => ({ doc_type: d.doc_type, slot: typeof d.meta?.slot === 'string' ? d.meta.slot : null }));
}

export async function handleOrderRevisionAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  if (action !== 'resubmit_order') return null;
  const { db, params, caller, checkRateLimit, sendTelegram, logActivity } = ctx;
  if (!caller.spUser) return json({ error: 'No profile' }, 403);
  const orderId = String(params.order_id ?? '');
  if (!UUID_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
  if (!(await checkRateLimit(`resubmit-order:${caller.ownerId}`, 30))) {
    return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 1 jam.' }, 429);
  }
  // Catatan sampai ke asuransi, yang hanya boleh tahu kode mitra.
  const note = maskName(maskContacts(cleanReason(params.note, 1000)), caller.spUser.role === 'AGENT' ? caller.spUser.name : '');

  const written = await writeOrder(db, orderId, async (order) => {
    // Order orang lain dijawab sama dengan order yang tidak ada.
    if (order.deleted_at || !caller.ownerIds.includes(String(order.agent_id))) {
      return { stop: json({ error: 'Order tidak ditemukan' }, 404) };
    }
    const after = revisionNeeded(order);
    if (!after) return { stop: json({ error: 'Order ini tidak sedang menunggu perbaikan.', code: 'NOT_REVISABLE' }, 409) };
    const history = readRevisions(order.vehicle_details);
    if (history.length >= MAX_REVISIONS) {
      return { stop: json({ error: 'Order ini sudah terlalu sering dikirim ulang. Hubungi tim SurePath.', code: 'TOO_MANY_REVISIONS' }, 409) };
    }

    const { changes, errors } = readChanges(order, params.changes);
    if (Object.keys(errors).length > 0) {
      return { stop: json({ error: Object.values(errors)[0], code: 'INVALID_CHANGES', fields: errors }, 400) };
    }

    // Kontak mitra tidak boleh menjadi kontak nasabah (sama seperti saat order dibuat).
    if (caller.spUser?.role === 'AGENT') {
      const next = { ...currentValues(order), ...changes };
      const { dropped } = stripAgentContactFromClient({
        agent: { name: caller.spUser.name, phone: caller.spUser.phone, email: caller.spUser.email, ktp: caller.spUser.ktp },
        client: { name: next.name, phone: changes.phone, email: changes.email, ktp: changes.nik },
      });
      if (dropped.length > 0) {
        return { stop: json({ error: 'Isi kontak dan NIK milik nasabah, bukan milik Anda sendiri.', code: 'CLIENT_CONTACT_IS_AGENT' }, 400) };
      }
    }

    const decidedAt = after === 'REJECTED_BY_SUREPATH' ? order.reviewed_at ?? null : order.insurer_decision_at ?? order.reviewed_at ?? null;
    const docs = await newDocuments(db, order, caller.ownerIds, decidedAt);
    const request = after === 'REQUEST_INFO' ? readInsurerRequest(order.vehicle_details) : null;
    const missing = (request?.slots ?? []).filter((s) => !docs.some((d) => d.slot === s));
    if (missing.length > 0) {
      return { stop: json({ error: `Foto yang diminta belum ada: ${missing.map(slotLabel).join(', ')}.`, code: 'PHOTOS_MISSING', slots: missing }, 400) };
    }
    const changed = Object.keys(changes) as RevisionField[];
    if (changed.length === 0 && docs.length === 0 && note.length < 5) {
      return { stop: json({ error: 'Belum ada yang diperbaiki. Ubah data, tambah foto, atau tulis penjelasannya.', code: 'NOTHING_CHANGED' }, 400) };
    }

    const { columns, vehicleDetails } = applyChanges(order, changes);
    delete vehicleDetails.insurer_request;
    const now = new Date().toISOString();
    const revision: OrderRevision = {
      no: (history[history.length - 1]?.no ?? 0) + 1,
      at: now, after, reason: reasonOf(order), decided_at: decidedAt, request,
      changed: changed.map((f) => REVISION_LABEL[f]), documents: docs.length, note,
    };
    vehicleDetails.revisions = [...history, revision];

    // Nasabah menyetujui isi SPPA tertentu. Bila isinya berubah, persetujuan
    // lama disimpan sebagai jejak dan nasabah diminta menyetujui ulang.
    const consent = readConsentRecord(vehicleDetails.sppa_consent);
    if (consent && requiresSppaConsent(vehicleDetails)) {
      const hash = await sppaContentHash({ ...order, ...columns, vehicle_details: vehicleDetails }, consent.terms_version);
      if (hash !== consent.content_hash) {
        const old = Array.isArray(vehicleDetails.sppa_consent_history) ? vehicleDetails.sppa_consent_history : [];
        vehicleDetails.sppa_consent_history = [...old, consent];
        delete vehicleDetails.sppa_consent;
        delete vehicleDetails.sppa_agent_attestation;
      }
    }

    // Akses nasabah ke polisnya mengikuti email: ikut pindah bila emailnya diperbaiki.
    if (changes.email && caller.spUser?.role === 'AGENT') {
      columns.client_id = await findClientIdByEmail(db, changes.email, caller.ownerIds);
    }

    // Ditolak sebelum dibayar: kembali ke SUBMITTED supaya masih bisa dibayar.
    // Selain itu tetap di tahap peninjauan.
    let status = 'UNDER_REVIEW';
    if (order.status === 'REJECTED' && order.payment_status !== 'PAID' && !order.paid_at) {
      const { data: paid } = await db.from('sp_payments').select('id').eq('order_id', order.id).eq('status', 'PAID').limit(1).maybeSingle();
      if (!paid) status = 'SUBMITTED';
    }
    return {
      patch: {
        ...columns, vehicle_details: vehicleDetails, status,
        insurer_decision: null, insurer_decision_notes: null, insurer_decision_at: null, insurer_review_token_id: null,
        reviewer_notes: null, reviewed_at: null,
      },
    };
  });
  if (!written.ok) {
    if ('stop' in written) return written.stop;
    const e = safeError(written.error);
    return json(e.body, e.status);
  }

  const order = written.after;
  // Tautan review yang dikirim sebelum perbaikan menunjuk ke isi lama: tidak berlaku lagi.
  await db.from('sp_review_tokens').update({ expires_at: new Date().toISOString() }).eq('order_id', orderId).is('actioned_at', null);
  const revision = readRevisions(order.vehicle_details).slice(-1)[0];
  const summary = [
    revision.changed.length ? `Diperbaiki: ${revision.changed.join(', ')}.` : '',
    revision.documents ? `${revision.documents} foto atau dokumen baru.` : '',
    revision.note,
  ].filter(Boolean).join(' ');
  db.from('sp_admin_notifications').insert({
    type: 'ORDER_RESUBMITTED',
    title: 'Order diperbaiki, menunggu keputusan',
    body: `${order.order_number ?? orderId} — ${order.client_name ?? ''}: ${summary}`.slice(0, 500),
    order_id: orderId,
    read: false,
    metadata: { order_id: orderId, revision: revision.no, status: order.status },
  }).then(() => {}, () => {});
  sendTelegram(`Order diperbaiki mitra - SurePath\n\nOrder: ${escapeTelegramHtml(order.order_number ?? orderId)}\nNasabah: ${escapeTelegramHtml(order.client_name ?? '-')}\nStatus: Pending, menunggu keputusan`);
  logActivity(order.insurer_id ?? null, orderId, 'ORDER_RESUBMITTED', { revision: revision.no, after: revision.after });
  // Ditolak SurePath berarti SurePath meninjau dulu; selain itu asuransi langsung dikabari.
  dispatchOrderResubmittedEmails({ orderId, toInsurer: revision.after !== 'REJECTED_BY_SUREPATH' });

  const vd = (order.vehicle_details ?? {}) as Record<string, unknown>;
  return json({
    data: {
      order: stripAgentEarnings([order], caller.ownerIds)[0],
      sppa_needed: requiresSppaConsent(vd) && !readConsentRecord(vd.sppa_consent),
    },
  });
}
