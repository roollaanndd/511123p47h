// orderDecision.ts — satu jalur untuk keputusan asuransi atas order.
//
// Dipakai portal asuransi (insurer_submit_decision_authed) dan tautan review
// (submit_insurer_decision). Pemanggil WAJIB sudah membuktikan haknya: token
// portal untuk asuransi pemilik order, atau token review untuk order itu.
// Fungsi ini menegakkan aturan order: status, alasan wajib, dan siapa yang
// dikabari (hanya Admin SurePath dan akun yang mengajukan).
import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { escapeTelegramHtml } from '../../_shared/fieldFilter.ts';
import { dispatchAutomatedWhatsApp } from '../../_shared/waNotify.ts';
import { cleanReason, reasonOk, REASON_REQUIRED, sanitizeInsurerRequest } from '../../_shared/orderRevision.ts';
import { writeOrder } from './orderWrite.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export const INSURER_DECISIONS = ['APPROVED', 'REQUEST_INFO', 'DECLINED'] as const;
export type InsurerDecision = typeof INSURER_DECISIONS[number];

const DECIDABLE = new Set(['SUBMITTED', 'UNDER_REVIEW']);
const NEXT_STATUS: Record<InsurerDecision, string> = { APPROVED: 'APPROVED', REQUEST_INFO: 'UNDER_REVIEW', DECLINED: 'REJECTED' };

/** Periksa bentuk keputusan sebelum menyentuh database. */
export function readDecision(action: unknown, rawNotes: unknown): { action: InsurerDecision; notes: string } | { stop: ActionResult } {
  const a = String(action ?? '') as InsurerDecision;
  if (!INSURER_DECISIONS.includes(a)) return { stop: json({ error: 'Keputusan tidak dikenal.' }, 400) };
  const notes = cleanReason(rawNotes);
  if (a !== 'APPROVED' && !reasonOk(notes)) return { stop: json({ error: REASON_REQUIRED[a], code: 'REASON_REQUIRED' }, 400) };
  return { action: a, notes };
}

export interface DecisionInput {
  orderId: string;
  action: InsurerDecision;
  notes: string;
  /** Jenis permintaan (foto tambahan, foto ulang, dokumen, catatan) dan sudut fotonya. */
  request?: unknown;
  reviewTokenId?: string | null;
  via: 'dashboard' | 'review_token';
}

export type DecisionResult = { ok: false; res: ActionResult } | { ok: true; res: ActionResult; order: Record<string, unknown> };

export async function applyInsurerDecision(ctx: GatewayContext, input: DecisionInput): Promise<DecisionResult> {
  const { db, sendTelegram, logActivity } = ctx;
  const { orderId, action, notes, via } = input;
  const ts = new Date().toISOString();

  const written = await writeOrder(db, orderId, async (order) => {
    if (order.deleted_at) return { stop: json({ error: 'Order tidak ditemukan' }, 404) };
    if (!DECIDABLE.has(String(order.status))) {
      return { stop: json({ error: `Order tidak dapat diputuskan pada status ${order.status}.` }, 409) };
    }
    // REQUEST_INFO bukan keputusan akhir: asuransi boleh memutuskan lebih awal.
    if (order.insurer_decision && order.insurer_decision !== 'REQUEST_INFO') {
      return { stop: json({ error: 'Order ini sudah punya keputusan.', existing_action: order.insurer_decision }, 409) };
    }
    const vd = order.vehicle_details && typeof order.vehicle_details === 'object' ? { ...order.vehicle_details } : {};
    if (action === 'REQUEST_INFO') vd.insurer_request = sanitizeInsurerRequest(input.request, ts);
    else delete vd.insurer_request;
    return {
      patch: {
        status: NEXT_STATUS[action],
        insurer_decision: action,
        insurer_decision_notes: notes,
        insurer_decision_at: ts,
        ...(input.reviewTokenId ? { insurer_review_token_id: input.reviewTokenId } : {}),
        reviewer_notes: `Insurer ${action}: ${notes}`,
        reviewed_at: ts,
        vehicle_details: vd,
      },
    };
  });
  if (!written.ok) {
    if ('stop' in written) return { ok: false, res: written.stop };
    const e = safeError(written.error);
    return { ok: false, res: json(e.body, e.status) };
  }
  const order = written.after;
  const no = String(order.order_number ?? orderId);

  // ── Kabar: Admin SurePath ───────────────────────────────────────────────
  const verb = action === 'APPROVED' ? 'menyetujui' : action === 'REQUEST_INFO' ? 'meminta tambahan untuk' : 'menolak';
  db.from('sp_admin_notifications').insert({
    type: `INSURER_${action}`,
    title: `Asuransi ${verb} pengajuan`,
    body: `${no} — ${order.client_name ?? ''}: ${notes || '(tanpa catatan)'}`,
    order_id: orderId,
    read: false,
    metadata: { order_id: orderId, action, notes, insurer_id: order.insurer_id },
  }).then(() => {}, () => {});
  sendTelegram(`Keputusan asuransi - SurePath\n\nOrder: ${escapeTelegramHtml(no)}\nNasabah: ${escapeTelegramHtml(order.client_name ?? '-')}\nKeputusan: ${action}\nCatatan: ${escapeTelegramHtml(notes || '-')}`);

  // ── Kabar: akun yang mengajukan ─────────────────────────────────────────
  //
  // sp_notifications punya satu kolom pemilik, agent_id: artinya "feed siapa",
  // bukan "seorang agen". Nasabah order mitra hanya dikabari saat disetujui;
  // penolakan dan permintaan tambahan masih bisa diperbaiki mitra, jadi hanya
  // mitra yang menerimanya (keputusan pemilik 30 Des 2026).
  const title = action === 'APPROVED' ? 'Pengajuan disetujui asuransi'
    : action === 'REQUEST_INFO' ? 'Asuransi meminta tambahan' : 'Pengajuan ditolak, perlu diperbaiki';
  const feeds = [...new Set([order.agent_id, action === 'APPROVED' ? order.client_id : null].filter(Boolean))];
  for (const feed of feeds) {
    db.from('sp_notifications').insert({
      agent_id: feed,
      type: 'ORDER_UPDATE',
      title,
      body: `${no}: ${notes || 'Polis sedang disiapkan.'}`,
      read: false,
      metadata: {
        order_id: orderId, action, notes,
        link: feed === order.agent_id ? `policy:order:${orderId}` : `history:order:${orderId}`,
      },
    }).then(() => {}, () => {});
  }
  const status = action === 'APPROVED' ? 'DISETUJUI asuransi dan polisnya sedang disiapkan'
    : action === 'REQUEST_INFO' ? 'perlu dilengkapi sesuai catatan asuransi' : 'DITOLAK asuransi dan perlu diperbaiki';
  const message = `Halo, kabar pengajuan polis ${no} (${order.client_name ?? '-'}): ${status}.${notes ? `\nCatatan: ${notes}` : ''}`
    + `${action === 'APPROVED' ? '' : '\nBuka order di aplikasi SurePath untuk memperbaiki dan mengirim ulang.'}\n— SurePath`;
  const event_type = action === 'APPROVED' ? 'POLICY_ISSUED' : 'ORDER_REJECTED';
  if (order.client_phone && action === 'APPROVED') {
    dispatchAutomatedWhatsApp({ phone: order.client_phone, message, event_type, contact_name: order.client_name ?? undefined });
  }
  if (order.agent_id) {
    db.from('sp_users').select('phone, name').eq('id', order.agent_id).maybeSingle()
      .then(({ data: sender }: { data?: { phone?: string | null; name?: string | null } | null }) => {
        if (!sender?.phone || (action === 'APPROVED' && sender.phone === order.client_phone)) return;
        dispatchAutomatedWhatsApp({ phone: sender.phone, message, event_type, contact_name: sender.name ?? undefined });
      }, () => {});
  }

  logActivity(order.insurer_id ?? null, orderId, 'DECISION_SUBMITTED', { action, notes, via });
  return { ok: true, res: json({ data: { success: true, order_status: NEXT_STATUS[action], action } }), order };
}
