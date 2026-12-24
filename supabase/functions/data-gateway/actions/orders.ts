// orders.ts — 10 actions
// Auto-generated from data-gateway/index.ts split
// Deploy-path diagnostic marker (v2.7.16 r6): runs after second secret update.
import type { GatewayContext, ActionResult } from './types.ts';
import { resolveAgentFundedDiscount } from '../../_shared/policyRevenue.ts';
import { computeAgentEarnings, premiumBase, resolveTierCoinRate, type TierCoinRow } from '../../_shared/agentEarnings.ts';
import { capturePolicyRevenue } from './financeRevenue.ts';
import { findClientIdByEmail } from './clientLink.ts';
import { sendCatalogEmail, firstName } from '../../_shared/emailNotify.ts';
import { dispatchAutomatedWhatsApp } from '../../_shared/waNotify.ts';
import { clampLimit } from '../../_shared/pagination.ts';
import { issuePolicyLink, checkPolicyLink, consentFingerprintSecret } from '../../_shared/policyLinkServer.ts';
import { stripSppaServerFields, fingerprintHash } from '../../_shared/sppaConsent.ts';
import { policyObjectPath, maskName } from '../../_shared/policyLink.ts';
import { toInsurerOrders } from '../../_shared/insurerView.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
import { agentKycDataComplete } from '../../_shared/trust.ts';
import { photoRejected, hasPhotoOverride } from '../../_shared/photoGuard.ts';
import { stripAgentEarnings } from '../../_shared/fieldFilter.ts';
import { stripAgentContactFromClient } from '../../_shared/clientContact.ts';
import { loadRateSet } from '../../_shared/ojk.ts';
import { checkMotorPremium } from '../../_shared/motorPremiumCheck.ts';
import { isPaid } from '../../_shared/payments/payable.ts';
import { createRefundTask } from '../../_shared/payments/refunds.ts';
import { handlePaymentsAction } from './payments.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

// Audit v2.7.14 (P1-A): FILTER INJECTION GUARD untuk nilai yang diinterpolasi
// mentah ke string filter `.or()` PostgREST. Filter `.or()` diparse oleh
// PostgREST, tidak di-bind sebagai parameter — jadi koma/titik/kurung di dalam
// nilai akan MENULIS ULANG predikat (mis. "ALL,base_commission_rate.gt.0.5"
// menambah kondisi liar dan, karena gateway berjalan dengan service_role
// melewati RLS, bisa mengambil baris mana pun). Pola kelas bug yang sama sudah
// ditutup di FIX v2.6.18 (claims.ts / users.ts / mitraAccounts.ts).
//
// Satu implementasi teruji: primitive strip ada di `_shared/sanitize.ts`
// (regresi: services/__tests__/postgrestSanitize.test.ts). Wrapper di sini
// menambahkan kebijakan lebih ketat untuk coverage_type — payload yang PERLU
// disanitasi berarti payload kotor dan DITOLAK (caller membalas 400), bukan
// diam-diam dipaksa jadi nilai lain.
import { sanitizeFilterValue } from '../../_shared/sanitize.ts';
import { evaluateUnderwriting, sanitizeUwRules, UW_USE_CATEGORIES } from '../../_shared/underwriting.ts';
import { matchAcceptedPriorInsurer, resolvePriorPolicyWaiver } from '../../_shared/priorPolicyWaiver.ts';
import {
  isValidEmail, isValidNik, isValidIsoDate, isStartDateAllowed, jakartaTodayISO,
  addDaysISO, sanitizeInsured, sanitizeDeclarations, allDeclared, MAX_START_DAYS_AHEAD,
} from '../../_shared/insuredKyc.ts';
import {
  normalizeTermYears, termYearsError, policyEndISO, addMonthsISO, toIsoDate,
  DEFAULT_TERM_YEARS, MULTI_YEAR_MAX_YEARS,
} from '../../_shared/policyTerm.ts';

const SAFE_OR_VALUE_RE = /^[\p{L}\p{N}_-]+$/u;
export const sanitizeOrValue = (raw: unknown, maxLen = 30): string => {
  const s = String(raw ?? '').trim();
  // Charset aman: huruf, angka, underscore, tanda hubung. Tanpa titik/koma/
  // kurung, satu nilai selamanya hanya satu atom predikat — tidak bisa
  // menyusun term tambahan atau mengosongkan value eq.
  return SAFE_OR_VALUE_RE.test(s) ? sanitizeFilterValue(s, maxLen) : '';
};

// v2.35.0: helper untuk aksi e-polis & linimasa.
const UUID_PARAM_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_POLICY_URL_TTL_SEC = 600;
function isOrderOwnerOrAdmin(
  caller: GatewayContext['caller'],
  order: { agent_id?: unknown; client_id?: unknown },
): boolean {
  if (caller.isAdmin) return true;
  return caller.ownerIds.includes(String(order.agent_id))
    || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)));
}

/** INSURANCE_ADMIN yang terhubung ke satu asuransi (app_metadata.insurer_id). */
function isInsurerScopedAdmin(caller: GatewayContext['caller']): boolean {
  return caller.role === 'INSURANCE_ADMIN' && !caller.isCoreAdmin && Boolean(caller.insurerId);
}

export async function handleOrdersAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, logActivity, checkRateLimit, RESEND_KEY } = ctx;

  switch (action) {
    case 'get_my_orders': {
        // FIX v1.50.0: orders are written with agent_id = sp_users.id, but this
        // filtered by auth id only — legacy accounts never saw their own orders.
        // Match agent_id OR client_id against both possible owner ids.
        const ownerFilter = caller.ownerIds
          .flatMap((id) => [`agent_id.eq.${id}`, `client_id.eq.${id}`])
          .join(',');
        const { data, error } = await db
          .from('sp_policy_orders')
          .select('*')
          .or(ownerFilter)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        // Komisi/koin agen hanya untuk agen pemilik order, bukan nasabahnya.
        return json({ data: stripAgentEarnings(data, caller.ownerIds) });
      }

    case 'cancel_my_order': {
        if (!params.order_id) return json({ error: 'Missing order_id' }, 400);
        const ownerFilter = caller.ownerIds
          .flatMap((id) => [`agent_id.eq.${id}`, `client_id.eq.${id}`])
          .join(',');
        // F13: order yang sudah dibayar tidak bisa dibatalkan sendiri. Syaratnya
        // juga ada di UPDATE supaya pembayaran yang masuk bersamaan tetap menang.
        const { data, error } = await db
          .from('sp_policy_orders')
          .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
          .eq('id', params.order_id)
          .or(ownerFilter)
          .in('status', ['SUBMITTED', 'UNDER_REVIEW'])
          .neq('payment_status', 'PAID')
          .select()
          .maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!data) {
          const { data: mine } = await db.from('sp_policy_orders').select('payment_status')
            .eq('id', params.order_id).or(ownerFilter).maybeSingle();
          if (mine && isPaid(mine)) {
            return json({ error: 'Order ini sudah dibayar, jadi tidak bisa dibatalkan sendiri. Hubungi tim SurePath untuk pengembalian dana.', code: 'ORDER_PAID' }, 409);
          }
          return json({ error: 'Order not found or cannot be cancelled' }, 404);
        }
        return json({ data: stripAgentEarnings([data], caller.ownerIds)[0] });
      }

    case 'admin_send_insurer_review_link': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const orderId = String(params.order_id ?? '');
        if (!orderId) return json({ error: 'order_id required' }, 400);

        // Fetch order
        const { data: order, error: ordErr } = await db.from('sp_policy_orders')
          .select('id, order_number, client_name, product_name, total_premium, insurer_id, insurer_name, status')
          .eq('id', orderId)
          .maybeSingle();
        if (ordErr) { const _err = safeError(ordErr); return json(_err.body, _err.status); }
        if (!order) return json({ error: 'Order not found' }, 404);
        if (!order.insurer_id) return json({ error: 'Order has no insurer assigned' }, 400);

        // Fetch insurer email & WhatsApp/PIC phone
        const { data: ins, error: insErr } = await db.from('sp_insurers')
          .select('id, name, admin_email, pic_email, pic_name, pic_phone, contact_whatsapp')
          .eq('id', order.insurer_id)
          .maybeSingle();
        if (insErr) { const _err = safeError(insErr); return json(_err.body, _err.status); }
        const insurerEmail = ins?.pic_email || ins?.admin_email;
        const insurerWa = ins?.contact_whatsapp || ins?.pic_phone;
        if (!insurerEmail && !insurerWa) return json({ error: 'Insurer has no email or WhatsApp configured' }, 400);

        // Check if there's already an active (non-expired, non-actioned) token
        const { data: existing } = await db.from('sp_review_tokens')
          .select('id, token, expires_at, insurer_action')
          .eq('order_id', orderId)
          .is('insurer_action', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1);
        let reviewToken: string;
        let reviewUrl: string;
        if (existing && existing.length > 0) {
          // Reuse existing active token
          reviewToken = existing[0].token;
        } else {
          // Create new token (7-day expiry)
          reviewToken = crypto.randomUUID();
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          const { error: tkErr } = await db.from('sp_review_tokens').insert({
            token: reviewToken,
            order_id: orderId,
            created_by: caller.authId,
            expires_at: expiresAt,
            accessed_count: 0,
          });
          if (tkErr) { const _err = safeError(tkErr); return json(_err.body, _err.status); }
        }

        const appOrigin = 'https://myinsurepath.com';
        reviewUrl = `${appOrigin}/review/${reviewToken}`;

        // Update token with review URL
        await db.from('sp_review_tokens').update({ review_url: reviewUrl }).eq('token', reviewToken).then(() => {}, () => {});

        const premiumFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(order.total_premium ?? 0);

        // Send email via Resend
        if (insurerEmail && RESEND_KEY) {
          // v2.11.0: isi dari katalog Email CRM (`insurer-review`). Tetap tanpa
          // await; sendCatalogEmail tidak pernah melempar. Penerima insurer
          // bersifat operasional, jadi tidak dihentikan oleh batas harian.
          void sendCatalogEmail({
            db, resendKey: RESEND_KEY, key: 'insurer-review', to: insurerEmail,
            vars: {
              nama_pic: String(ins?.pic_name || 'Tim ' + (ins?.name || 'Penanggung')),
              no_order: String(order.order_number ?? ''),
              nasabah: String(order.client_name ?? ''),
              produk: String(order.product_name ?? ''),
              premi: premiumFmt,
              review_url: reviewUrl,
              portal_url: 'https://myinsurepath.com/insurerapp',
            },
            idempotencyKey: `insurer-review:${order.order_number}`,
          });
        }

        // Cross-portal WA Autopilot: dispatch direct review link to Insurer PIC WhatsApp
        if (insurerWa) {
          dispatchAutomatedWhatsApp({
            phone: String(insurerWa),
            contact_name: String(ins?.pic_name || ins?.name || 'PIC Asuransi'),
            event_type: 'INSURER_FOLLOWUP',
            template_params: [
              String(ins?.name ?? 'Mitra Asuransi'),
              String(order.order_number ?? order.id),
              String(order.client_name ?? 'Nasabah'),
            ],
            message: `📋 *Pengajuan Polis Siap Review — SurePath*\n\nHalo tim *${ins?.name ?? 'Asuransi'}*, pengajuan berikut telah diteruskan oleh tim operasi SurePath untuk tinjauan underwriting:\n• No. Order: *${order.order_number ?? order.id}*\n• Nasabah: ${order.client_name ?? '-'}\n• Produk: ${order.product_name ?? '-'}\n• Total Premi: *${premiumFmt}*\n\nLink review langsung (berlaku 7 hari):\n${reviewUrl}\n\nPT Ruang Proteksi Indonesia`,
          });
        }

        // Send Telegram alert
        sendTelegram(
          `Link Review Insurer Dikirim - SurePath\n\n` +
          `Insurer: ${ins?.name ?? '-'}\n` +
          `No. Order: ${order.order_number}\n` +
          `Nasabah: ${order.client_name}\n` +
          `Email PIC: ${insurerEmail ?? '-'}\n` +
          `Link: ${reviewUrl}\n\n` +
          `Insurer dapat: Approve / Request Info / Decline`
        );

        // Create admin notification
        db.from('sp_admin_notifications').insert({
          type: 'INSURER_REVIEW_SENT',
          title: 'Link Review Dikirim ke Insurer',
          body: `${ins?.name ?? 'Insurer'} — ${order.order_number} (${order.client_name})`,
          order_id: orderId,
          read: false,
          metadata: { order_id: orderId, insurer_email: insurerEmail ?? null, insurer_wa: Boolean(insurerWa) },
        }).then(() => {}, () => {});

        return json({ data: {
          success: true,
          // v2.9.17: tautan review memuat token yang bisa dipakai menyetujui/
          // menolak polis atas nama insurer. Operator boleh MEMICU pengiriman
          // email, tetapi tidak boleh menerima tokennya.
          ...(caller.isCoreAdmin ? { review_url: reviewUrl } : {}),
          insurer_email: insurerEmail ?? '',
        } });
      }

    case 'admin_queue_summary': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const [
          pendingOrdersRes, pendingClaimsRes, pendingWithdrawalsRes,
          pendingAgentsRes, unreadNotifsRes, paymentsRes,
          pendingB2BBatchesRes, pendingB2BSubmissionsRes,
        ] = await Promise.all([
          db.from('sp_policy_orders').select('id', { count: 'exact', head: true }).in('status', ['SUBMITTED', 'UNDER_REVIEW']),
          db.from('sp_claims').select('id', { count: 'exact', head: true }).in('status', ['SUBMITTED', 'UNDER_REVIEW']),
          db.from('sp_withdrawals').select('id', { count: 'exact', head: true }).in('status', ['PENDING_L1', 'PENDING_L2', 'PENDING_L3']),
          db.from('sp_users').select('id', { count: 'exact', head: true }).eq('role', 'AGENT').eq('verified', false),
          db.from('sp_admin_notifications').select('id', { count: 'exact', head: true }).eq('read', false),
          db.from('sp_payments').select('id, status, paid_amount').in('status', ['PENDING', 'PAID']),
          db.from('sp_b2b_batches').select('id', { count: 'exact', head: true }).in('status', ['SUBMITTED', 'INVOICED', 'PAID']),
          db.from('sp_b2b_submissions').select('id', { count: 'exact', head: true }).in('status', ['SUBMITTED', 'REVIEWING']),
        ]);
        const payments = (paymentsRes.data ?? []) as any[];
        const totalPaid = payments.filter((p: any) => p.status === 'PAID').length;
        const totalPendingPayments = payments.filter((p: any) => p.status === 'PENDING').length;
        return json({
          data: {
            pendingOrders:         pendingOrdersRes.count ?? 0,
            pendingClaims:         pendingClaimsRes.count ?? 0,
            pendingWithdrawals:    pendingWithdrawalsRes.count ?? 0,
            pendingAgents:         pendingAgentsRes.count ?? 0,
            unreadNotifications:   unreadNotifsRes.count ?? 0,
            paidPayments:          totalPaid,
            pendingPayments:       totalPendingPayments,
            pendingB2BBatches:     pendingB2BBatchesRes.count ?? 0,
            pendingB2BSubmissions: pendingB2BSubmissionsRes.count ?? 0,
          },
        });
      }

    case 'admin_list_orders': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const pageSize = clampLimit(params.limit, 200, 500);
        const offset = Math.max(0, Math.floor(Number(params.offset) || 0));
        let q = db.from('sp_policy_orders').select('*').is('deleted_at', null).order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + pageSize - 1);
        if (params.status) q = q.eq('status', String(params.status));
        // v2.35.0 — akun INSURANCE_ADMIN yang terhubung ke satu asuransi hanya
        // melihat order asuransinya sendiri, dan tanpa data agen (kode saja).
        const insurerScoped = isInsurerScopedAdmin(caller);
        if (insurerScoped) q = q.eq('insurer_id', String(caller.insurerId));
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (insurerScoped) return json({ data: await toInsurerOrders(db, (data ?? []) as Record<string, unknown>[]) });
        return json({ data });
      }

    case 'admin_get_order': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (!params.order_id) return json({ error: 'order_id required' }, 400);
        const { data, error } = await db.from('sp_policy_orders').select('*').eq('id', String(params.order_id)).maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!data) return json({ error: 'Order not found' }, 404);
        if (isInsurerScopedAdmin(caller)) {
          if (String(data.insurer_id ?? '') !== String(caller.insurerId)) return json({ error: 'Order not found' }, 404);
          const [redacted] = await toInsurerOrders(db, [data as Record<string, unknown>]);
          return json({ data: redacted });
        }
        return json({ data });
      }

    case 'admin_update_order': {
        // FIX: removed `caller.role !== 'INSURER'` branch (no such role exists in sp_users).
        // Now strictly admin-only. Insurer mutations route through insurer_upload_policy / submit_insurer_decision.
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (!params.order_id || !params.status) return json({ error: 'order_id and status required' }, 400);
        const ALLOWED_STATUS = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'ISSUED', 'CANCELLED'];
        if (!ALLOWED_STATUS.includes(String(params.status))) return json({ error: 'Invalid status' }, 400);
        const ALLOWED = ['status', 'reviewer_notes', 'policy_number', 'policy_document_url', 'sp_policy_id', 'reviewed_at', 'issued_at'];
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of ALLOWED) { if (k in params && k !== 'order_id') updates[k] = params[k]; }
        const s = String(params.status);
        if (['UNDER_REVIEW', 'APPROVED', 'REJECTED'].includes(s) && !updates.reviewed_at) updates.reviewed_at = new Date().toISOString();
        if (s === 'ISSUED' && !updates.issued_at) updates.issued_at = new Date().toISOString();

        // Fetch current row for notification targeting
        const { data: current } = await db.from('sp_policy_orders')
          .select('id, agent_id, client_name, client_phone, client_email, product_name, order_number, status, payment_status, commission_credited_at, total_premium, policy_number, vehicle_type, vehicle_details')
          .eq('id', String(params.order_id))
          .maybeSingle();

        // v2.63.0 — foto survei DITOLAK mengunci persetujuan, kecuali admin
        // menulis alasan dengan awalan yang tetap (lihat _shared/photoGuard.ts).
        if (s === 'APPROVED' && photoRejected(current as any) && !hasPhotoOverride(params.reviewer_notes)) {
          return json({
            error: 'Foto survei order ini ditolak. Minta foto ulang, atau setujui dengan alasan tertulis di Antrean Kerja.',
            code: 'PHOTO_REJECTED',
          }, 409);
        }

        // F13: membatalkan atau menolak order LUNAS wajib beralasan dan membuat
        // tugas refund untuk Finance. Tidak ada uang yang dipindahkan di sini.
        // Tugas disimpan dulu: bila gagal, order tidak ikut dibatalkan.
        const closing = (s === 'CANCELLED' || s === 'REJECTED') && (current as any)?.status !== s;
        if (closing && isPaid(current as any)) {
          const reason = String(params.cancel_reason ?? params.reviewer_notes ?? '').trim();
          if (reason.length < 10) {
            return json({ error: 'Order ini sudah dibayar. Tulis alasan pembatalan (minimal 10 karakter) supaya Finance bisa memproses pengembalian dana.', code: 'REASON_REQUIRED' }, 400);
          }
          updates.cancel_reason = reason.slice(0, 500);
          const cur = current as any;
          try {
            await createRefundTask(db, {
              reason: 'ORDER_CANCELLED', note: `Alasan: ${reason}`, amount: Number(cur.total_premium),
              orderId: cur.id, label: cur.order_number, createdBy: caller.spUser?.id ?? null,
              commissionCredited: Boolean(cur.commission_credited_at),
            });
          } catch (e) {
            console.error('[admin_update_order]', e instanceof Error ? e.message : String(e));
            return json({ error: 'Tugas pengembalian dana gagal dibuat, jadi order belum dibatalkan. Coba lagi atau hubungi tim teknis.', code: 'REFUND_TASK_FAILED' }, 503);
          }
        }

        const { data, error } = await db.from('sp_policy_orders').update(updates).eq('id', params.order_id).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }

        // FIX: send notifications on status changes (previously silent — customer/agent never told about approval/rejection)
        const cur = current as any;
        if (cur && cur.status !== s) {
          const statusLabels: Record<string, string> = {
            SUBMITTED:    'Diajukan',
            UNDER_REVIEW: 'Sedang Ditinjau',
            APPROVED:     'Disetujui',
            REJECTED:     'Ditolak',
            ISSUED:       'Polis Diterbitkan',
            CANCELLED:    'Dibatalkan',
          };
          const newLabel = statusLabels[s] ?? s;
          const policyNo = String(params.policy_number ?? cur.policy_number ?? '').trim();

          // Notify the agent (whoever is recorded as agent_id on the order)
          if (cur.agent_id) {
            db.from('sp_notifications').insert({
              agent_id: String(cur.agent_id),
              type: s === 'ISSUED' ? 'POLICY_ISSUED' : s === 'REJECTED' ? 'POLICY_REJECTED' : 'ORDER_UPDATE',
              title: `Order ${newLabel}`,
              body: `Order ${cur.order_number ?? ''} (${cur.client_name ?? ''}) telah ${newLabel}.${params.reviewer_notes ? ` Catatan: ${String(params.reviewer_notes).slice(0, 200)}` : ''}`,
              read: false,
              metadata: { order_id: cur.id, status: s, reviewer_notes: params.reviewer_notes ?? null, link: `policy:order:${cur.id}` },
            }).then(() => {}, () => {});

            if (s === 'ISSUED' || s === 'APPROVED' || s === 'REJECTED') {
              db.from('sp_users')
                .select('name, phone')
                .eq('id', String(cur.agent_id))
                .maybeSingle()
                .then(({ data: ag }: { data: { name?: string; phone?: string } | null }) => {
                  if (!ag?.phone) return;
                  const eventType = s === 'ISSUED' || s === 'APPROVED' ? 'POLICY_ISSUED' : 'ORDER_REJECTED';
                  dispatchAutomatedWhatsApp({
                    phone: ag.phone,
                    contact_name: ag.name ?? 'Mitra SurePath',
                    event_type: eventType,
                    template_params: [cur.client_name ?? 'Nasabah', policyNo || cur.order_number || cur.id],
                    message: s === 'ISSUED'
                      ? `✅ *Polis Diterbitkan*\n\nOrder ${cur.order_number ?? ''} atas nama *${cur.client_name ?? 'Nasabah'}* telah terbit${policyNo ? ` (No. Polis: *${policyNo}*)` : ''}.\n\nPT Ruang Proteksi Indonesia`
                      : `📋 *Update Pengajuan: ${newLabel}*\n\nOrder ${cur.order_number ?? ''} (${cur.client_name ?? 'Nasabah'}) berstatus *${newLabel}*.${params.reviewer_notes ? `\nCatatan: ${String(params.reviewer_notes).slice(0, 180)}` : ''}\n\nPT Ruang Proteksi Indonesia`,
                  });
                }, () => {});
            }
          }

          // Automated WA notification to the customer when policy is approved/issued
          if ((s === 'ISSUED' || s === 'APPROVED') && cur.client_phone) {
            dispatchAutomatedWhatsApp({
              phone: String(cur.client_phone),
              contact_name: String(cur.client_name ?? 'Nasabah SurePath'),
              event_type: 'POLICY_ISSUED',
              template_params: [String(cur.client_name ?? 'Nasabah'), policyNo || String(cur.order_number ?? cur.id)],
              message: s === 'ISSUED'
                ? `🛡️ *Polis Asuransi Anda Telah Terbit!*\n\nHalo ${cur.client_name ?? 'Nasabah'}, polis untuk pesanan *${cur.order_number ?? ''}*${policyNo ? ` (No. Polis: *${policyNo}*)` : ''} kini resmi aktif. Anda dapat mengunduh e-Polis di aplikasi SurePath.\n\nPT Ruang Proteksi Indonesia`
                : `✅ *Pengajuan Polis Disetujui*\n\nHalo ${cur.client_name ?? 'Nasabah'}, pengajuan asuransi Anda (${cur.order_number ?? ''}) telah disetujui dan sedang dalam proses penerbitan polis.\n\nPT Ruang Proteksi Indonesia`,
            });
          }

          // v2.11.0 Email CRM: kabar status lewat email (tidak menunggu, tidak pernah gagal).
          // Template dapat dimatikan/diedit admin di Email CRM.
          if (s === 'ISSUED' || s === 'APPROVED' || s === 'REJECTED') {
            const custKey = s === 'ISSUED' ? 'policy-issued' : s === 'APPROVED' ? 'policy-approved' : 'order-rejected';
            if (cur.client_email) {
              void sendCatalogEmail({
                db, resendKey: RESEND_KEY, key: custKey, to: String(cur.client_email),
                vars: {
                  nama: firstName(cur.client_name),
                  no_order: String(cur.order_number ?? ''),
                  no_polis: policyNo,
                  produk: String(cur.product_name ?? ''),
                  catatan: String(params.reviewer_notes ?? '').slice(0, 300),
                  app_url: 'https://myinsurepath.com',
                },
                idempotencyKey: `order-${s.toLowerCase()}:${cur.id}`,
              });
            }
            if (cur.agent_id) {
              void (async () => {
                try {
                  const { data: ag } = await db.from('sp_users').select('name, email').eq('id', String(cur.agent_id)).maybeSingle();
                  if (!ag?.email) return;
                  await sendCatalogEmail({
                    db, resendKey: RESEND_KEY, key: 'agent-order-update', to: String(ag.email),
                    vars: {
                      nama: firstName(ag.name, 'Mitra'),
                      nasabah: String(cur.client_name ?? ''),
                      no_order: String(cur.order_number ?? ''),
                      status: newLabel,
                      catatan: s === 'ISSUED' && policyNo
                        ? `Polis terbit dengan nomor ${policyNo}.`
                        : s === 'REJECTED' && params.reviewer_notes
                          ? `Catatan penanggung: ${String(params.reviewer_notes).slice(0, 300)}`
                          : `Order ${cur.order_number ?? ''} kini berstatus ${newLabel}.`,
                      portal_url: 'https://myinsurepath.com/agapps',
                    },
                    idempotencyKey: `agent-order-${s.toLowerCase()}:${cur.id}`,
                  });
                } catch { /* email tidak boleh mengganggu update status */ }
              })();
            }
          }

          // For REJECTED/CANCELLED, also insert an admin notification so it shows up in the operations feed
          if (s === 'REJECTED' || s === 'CANCELLED') {
            db.from('sp_admin_notifications').insert({
              type: s === 'REJECTED' ? 'ORDER_REJECTED' : 'ORDER_CANCELLED',
              title: `Order ${newLabel}`,
              body: `Order ${cur.order_number ?? ''} (${cur.client_name ?? ''}) telah ${newLabel} oleh ${caller.spUser?.name ?? 'admin'}.`,
              read: false,
              metadata: { order_id: cur.id, status: s, actor_id: caller.authId },
            }).then(() => {}, () => {});
          }
        }
        return json({ data });
      }

    case 'admin_list_payments': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const { data, error } = await db.from('sp_payments')
          .select('*, sp_policy_orders!order_id(order_number, client_name, product_name)')
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(clampLimit(params.limit, 200, 500));
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_transaksi_overview': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const [usersRes, ordersRes, paymentsRes, commissionsRes] = await Promise.all([
          db.from('sp_users').select('id', { count: 'exact', head: true }).in('role', ['CUSTOMER', 'B2B_CLIENT']),
          db.from('sp_policy_orders').select('id', { count: 'exact', head: true }),
          db.from('sp_payments').select('paid_amount').eq('status', 'PAID'),
          db.from('sp_commissions').select('commission_amount'),
        ]);
        const totalPembayaranMasuk = ((paymentsRes.data ?? []) as any[]).reduce((s: number, p: any) => s + (p.paid_amount ?? 0), 0);
        const totalKomisiAgen = ((commissionsRes.data ?? []) as any[]).reduce((s: number, c: any) => s + (c.commission_amount ?? 0), 0);
        return json({ data: { totalCustomers: usersRes.count ?? 0, totalOrders: ordersRes.count ?? 0, totalPembayaranMasuk, totalKomisiAgen } });
      }

    case 'create_policy_order': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const p = params as Record<string, any>;

        // Mitra yang belum disetujui operator boleh membuat order bila data
        // KYC-nya lengkap (keputusan pemilik 24 Des 2026, v2.60.0): perjanjian
        // dengan NIK 16 digit dan nomor HP. Foto verifikasi tetap diminta
        // sebelum pencairan pertama, dan pencairan tetap menunggu operator.
        // Gerbang tier di index.ts (evaluateTrust) memakai aturan yang sama;
        // pemeriksaan ini menjaga bila aksi dipanggil tanpa lewat gerbang itu.
        if (caller.spUser.role === 'AGENT' && caller.spUser.verified === false
            && !agentKycDataComplete(caller.spUser)) {
          return json({
            error: 'Lengkapi data KYC dulu (perjanjian mitra dengan NIK dan nomor HP) untuk membuat order.',
            code: 'VERIFICATION_REQUIRED',
          }, 403);
        }

        // Required fields.
        if (!p.client_name || !p.product_code || !p.product_name || !p.coverage_type || !p.status) {
          return json({ error: 'client_name, product_code, product_name, coverage_type, status required' }, 400);
        }

        // Audit v2.7.14 (P1-A): coverage_type dibersihkan SEBELUM dipakai di
        // mana pun — tiga lookup sp_insurer_products menginterpolasikannya ke
        // string .or(), insertRow menyimpannya. Payload kotor ditolak 400.
        const coverageType = sanitizeOrValue(p.coverage_type);
        if (!coverageType) {
          return json({ error: 'coverage_type tidak valid.' }, 400);
        }
        // Predikat coverage: nilai eksak dulu, bila tidak ada baris generik 'ALL'.
        const orCoverage = `vehicle_coverage.eq.${coverageType},vehicle_coverage.eq.ALL`;

        // v2.35.0 — data pemegang polis (KYC), periode polis dan pernyataan
        // SPPA. Aturannya sama dengan wizard Apps Mitra (_shared/insuredKyc).
        // Aturan ketat berlaku untuk order yang membawa pernyataan SPPA
        // (wizard beli mobil Apps Mitra); wizard nasabah dan perpanjangan
        // polis belum mengirimnya dan tetap berjalan seperti sebelumnya.
        const vdIn = (p.vehicle_details && typeof p.vehicle_details === 'object')
          ? p.vehicle_details as Record<string, unknown> : null;
        const strictKyc = Boolean(vdIn && vdIn.declarations && typeof vdIn.declarations === 'object');
        const clientKtp = p.client_ktp != null ? String(p.client_ktp).replace(/\D/g, '') : '';
        const clientEmail = p.client_email != null ? String(p.client_email).trim() : '';
        const insured = vdIn ? sanitizeInsured(vdIn.insured) : null;
        const declarations = strictKyc ? sanitizeDeclarations(vdIn!.declarations) : null;
        let policyStart: string | null = null;
        if (strictKyc) {
          if (!isValidNik(clientKtp)) {
            return json({ error: 'NIK pemegang polis wajib 16 digit sesuai KTP.' }, 400);
          }
          if (!isValidEmail(clientEmail)) {
            return json({ error: 'Email pemegang polis wajib diisi dengan format yang benar untuk pengiriman e-polis.' }, 400);
          }
          if (!allDeclared(declarations)) {
            return json({ error: 'Semua pernyataan SPPA harus dikonfirmasi dengan nasabah sebelum order diajukan.', code: 'SPPA_DECLARATIONS_REQUIRED' }, 400);
          }
          if (insured?.nik && insured.nik !== clientKtp) {
            return json({ error: 'NIK di data pemegang polis berbeda dengan NIK order.' }, 400);
          }
          // v2.35 — kontak nasabah tidak boleh kontak agen sendiri: e-polis,
          // tautan SPPA dan kontak di dokumen asuransi harus sampai ke nasabah,
          // dan asuransi tidak boleh menerima nomor/email agen.
          if (caller.spUser?.role === 'AGENT') {
            const own = stripAgentContactFromClient({
              agent: { name: caller.spUser.name, phone: caller.spUser.phone, email: caller.spUser.email, ktp: caller.spUser.ktp },
              client: { name: p.client_name, phone: p.client_phone, email: clientEmail, ktp: clientKtp },
            });
            const ownInsured = insured ? stripAgentContactFromClient({
              agent: { name: caller.spUser.name, phone: caller.spUser.phone, email: caller.spUser.email, ktp: caller.spUser.ktp },
              client: { name: insured.name ?? p.client_name, phone: insured.phone, email: insured.email, ktp: insured.nik },
            }) : null;
            const dropped = new Set([...own.dropped, ...(ownInsured?.dropped ?? [])]);
            if (dropped.has('phone')) {
              return json({ error: 'Nomor HP nasabah tidak boleh nomor HP Anda sendiri. Isi nomor HP/WhatsApp milik nasabah.', code: 'CLIENT_CONTACT_IS_AGENT' }, 400);
            }
            if (dropped.has('email')) {
              return json({ error: 'Email nasabah tidak boleh email Anda sendiri. Isi email milik nasabah untuk pengiriman e-polis.', code: 'CLIENT_CONTACT_IS_AGENT' }, 400);
            }
            if (dropped.has('ktp')) {
              return json({ error: 'NIK nasabah tidak boleh NIK Anda sendiri.', code: 'CLIENT_CONTACT_IS_AGENT' }, 400);
            }
          }
          if (p.start_date != null && p.start_date !== '' && !isStartDateAllowed(p.start_date)) {
            return json({ error: `Tanggal mulai polis harus antara hari ini dan ${MAX_START_DAYS_AHEAD} hari ke depan.` }, 400);
          }
          policyStart = p.start_date ? String(p.start_date) : jakartaTodayISO();
        } else if (isValidIsoDate(p.start_date)) {
          // Sebelumnya tanggal mulai selalu dibuang. Kini disimpan bila wajar
          // (mis. perpanjangan polis yang dimulai saat polis lama berakhir).
          const today = jakartaTodayISO();
          const start = String(p.start_date);
          if (start >= addDaysISO(today, -1) && start <= addDaysISO(today, 400)) policyStart = start;
        }
        // v2.53.0 — setiap order wajib punya tanggal efektif. Wizard nasabah
        // lama mengirim timestamp ISO (mis. 2026-12-18T01:02:03Z) yang dulu
        // dibuang sehingga start_date/end_date order kosong. Kini tanggalnya
        // diambil dari timestamp itu bila wajar, atau hari ini (WIB).
        if (!policyStart) {
          const today = jakartaTodayISO();
          const loose = toIsoDate(p.start_date);
          policyStart = loose && loose >= addDaysISO(today, -1) && loose <= addDaysISO(today, 400) ? loose : today;
        }

        // v2.53.0 — masa pertanggungan. Normal 1 tahun; mobil baru dengan
        // asuransi OONA boleh sampai 3 tahun (aturan owner 18 Des 2026,
        // _shared/policyTerm.ts). Kode asuransi dibaca dari sp_insurers, status
        // mobil baru dari data underwriting order, bukan dari klaim klien.
        const policyTermYears = normalizeTermYears(p.policy_term_years);
        if (policyTermYears === null) {
          return json({ error: `Masa pertanggungan harus 1 sampai ${MULTI_YEAR_MAX_YEARS} tahun.`, code: 'POLICY_TERM_INVALID' }, 400);
        }
        if (policyTermYears !== DEFAULT_TERM_YEARS) {
          const uwT = (vdIn?.uw && typeof vdIn.uw === 'object') ? vdIn.uw as Record<string, unknown> : {};
          const jakartaYear = Number(jakartaTodayISO().slice(0, 4));
          const modelYear = Number(vdIn?.year ?? 0);
          const isBrandNew = uwT.is_brand_new === true && modelYear >= jakartaYear - 1;
          let insurerCode: string | null = null;
          let insurerName: string | null = null;
          if (p.insurer_id) {
            const { data: insT } = await db.from('sp_insurers').select('code, name').eq('id', String(p.insurer_id)).maybeSingle();
            insurerCode = insT?.code ?? null;
            insurerName = insT?.name ?? null;
          }
          const termErr = termYearsError(policyTermYears, {
            insurerCode, insurerName, vehicleType: p.vehicle_type ? String(p.vehicle_type) : null, isBrandNew,
          });
          if (termErr) return json({ error: termErr, code: 'POLICY_TERM_NOT_ALLOWED' }, 400);
        }
        // Akhir periode selalu dihitung server. Perjalanan memakai tanggal
        // pulang (maks. 1 tahun), MPAR memakai periode 6/12 bulan produknya.
        const policyEnd = (() => {
          const ct = String(p.coverage_type ?? '').toUpperCase();
          if (ct === 'TRAVEL') {
            const tripEnd = toIsoDate(p.end_date);
            const cap = policyEndISO(policyStart!, 1);
            return tripEnd && tripEnd >= policyStart! && tripEnd <= cap ? tripEnd : cap;
          }
          if (ct === 'MPAR') {
            const months = Number((p.addons as Record<string, unknown> | null)?.periodMonths);
            return months === 6 || months === 12 ? addMonthsISO(policyStart!, months) : policyEndISO(policyStart!, 1);
          }
          return policyEndISO(policyStart!, policyTermYears);
        })();

        const submitFp = strictKyc
          ? await (async () => {
            const secret = consentFingerprintSecret();
            const [ip_hash, ua_hash] = await Promise.all([
              fingerprintHash(secret, ctx.reqIp),
              fingerprintHash(secret, ctx.reqUserAgent),
            ]);
            return ip_hash || ua_hash ? { ip_hash, ua_hash } : null;
          })()
          : null;

        // Server-side validation: core premium fields must be positive numbers.
        const POSITIVE_NUM = ['base_premium', 'total_premium'];
        for (const k of POSITIVE_NUM) {
          const v = Number(p[k]);
          if (!Number.isFinite(v) || v <= 0) {
            return json({ error: `${k} must be a positive number` }, 400);
          }
        }
        // Other numeric fields (when present) must be non-negative.
        const NON_NEGATIVE_NUM = ['addon_premium', 'admin_fee', 'stamp_duty', 'sum_insured', 'discount_amount', 'commission_amount', 'coin_reward', 'net_premium'];
        for (const k of NON_NEGATIVE_NUM) {
          if (k in p && p[k] != null) {
            const v = Number(p[k]);
            if (!Number.isFinite(v) || v < 0) {
              return json({ error: `${k} must be a non-negative number` }, 400);
            }
          }
        }

        // Server-side vehicle-age-vs-insurer-limit check. The client (agent
        // wizard) already filters this, but that's advisory only — re-verify
        // here so it can't be bypassed by calling the gateway directly with a
        // stale/edited payload. Silently skipped when no insurer is chosen yet
        // or the vehicle year isn't present (e.g. non-vehicle products).
        if (p.insurer_id && p.vehicle_type && p.vehicle_details?.year) {
          const vehicleAge = new Date().getFullYear() - Number(p.vehicle_details.year);
          const { data: matchingProducts } = await db
            .from('sp_insurer_products')
            .select('max_vehicle_age_years, vehicle_coverage')
            .eq('insurer_id', p.insurer_id)
            .eq('product_type', p.vehicle_type)
            .eq('is_active', true)
            .or(orCoverage);
          // Prefer the exact coverage-type match over a generic "ALL" row.
          const matchingProduct = (matchingProducts ?? []).find((r: any) => r.vehicle_coverage === coverageType)
            ?? (matchingProducts ?? [])[0];
          const maxAge = matchingProduct?.max_vehicle_age_years;
          if (maxAge && vehicleAge > maxAge) {
            return json({ error: `Kendaraan berusia ${vehicleAge} tahun melebihi batas maksimal ${maxAge} tahun untuk insurer ini.` }, 400);
          }
        }

        // v2.19.0 — aturan underwriting per produk (uw_rules) diperiksa ulang di
        // server dengan engine yang sama dengan wizard agen, jadi produk yang
        // ditolak (merek dikecualikan, penggunaan komersial, usia, dll.) tidak
        // bisa diajukan dengan memanggil gateway langsung. Kolom dibaca dalam
        // query terpisah: bila migration 20261213 belum diapply, query ini gagal
        // dan pemeriksaan dilewati tanpa mengganggu cek usia di atas.
        let uwServer: Record<string, unknown> | null = null;
        if (p.insurer_id && p.vehicle_type === 'CAR') {
          const { data: uwRows, error: uwErr } = await db
            .from('sp_insurer_products')
            .select('vehicle_coverage, uw_rules')
            .eq('insurer_id', p.insurer_id)
            .eq('product_type', 'CAR')
            .eq('is_active', true)
            .or(orCoverage);
          if (!uwErr) {
            const row = (uwRows ?? []).find((r: any) => r.vehicle_coverage === coverageType) ?? (uwRows ?? [])[0];
            const rules = row?.uw_rules ? sanitizeUwRules(row.uw_rules) : null;
            if (rules) {
              const vd = (p.vehicle_details ?? {}) as Record<string, any>;
              const uw = (vd.uw ?? {}) as Record<string, any>;
              const useCategory = UW_USE_CATEGORIES.some(u => u.value === uw.use_category) ? uw.use_category : 'PRIVATE';
              const evaluation = evaluateUnderwriting(rules, {
                make: String(vd.make ?? ''),
                year: Number(vd.year ?? new Date().getFullYear()),
                sumInsured: Number(p.sum_insured ?? 0),
                vehicleClass: uw.vehicle_class === 'COMMERCIAL_VEHICLE' ? 'COMMERCIAL_VEHICLE' : 'PASSENGER',
                useCategory,
                isBrandNew: uw.is_brand_new === true,
                bstkDate: typeof uw.bstk_date === 'string' ? uw.bstk_date : null,
                isEv: uw.is_ev === true,
                isSportCar: uw.is_sport_car === true,
                leasingCompany: typeof uw.leasing_company === 'string' ? uw.leasing_company.slice(0, 120) : null,
                paPassengerSeats: Number(p.addons?.paPassengerSeats ?? 0),
              });
              if (evaluation.decision === 'DECLINE') {
                const reasons = evaluation.findings.filter(f => f.severity === 'DECLINE').map(f => f.message);
                return json({ error: `Tidak memenuhi syarat underwriting: ${reasons.join(' ')}`, code: 'UW_DECLINED' }, 400);
              }
              uwServer = {
                decision: evaluation.decision,
                loading_pct: evaluation.loadingPct,
                survey: evaluation.survey,
                findings: evaluation.findings,
                checked_at: new Date().toISOString(),
              };
            }
          }
        }

        // SEC-07 — premi dasar kendaraan dihitung ulang di server.
        const premiumCheck = checkMotorPremium(await loadRateSet(db), {
          vehicleType: p.vehicle_type, coverageType, sumInsured: p.sum_insured, zone: p.zone,
          province: vdIn?.province, basePremium: p.base_premium,
          serverLoadingPct: uwServer ? Number(uwServer.loading_pct) || 0 : null,
          clientLoadingPct: (vdIn?.uw as Record<string, unknown> | undefined)?.loading_pct,
          termYears: policyTermYears, startISO: policyStart,
        });
        if (premiumCheck?.verdict === 'REJECT') {
          return json({
            error: 'Premi di bawah tarif minimum OJK. Tarif mungkin sudah diperbarui: muat ulang aplikasi, lalu hitung ulang.',
            code: 'PREMIUM_BELOW_OJK',
          }, 409);
        }

        // v2.49.0 — copy polis sebelumnya pengganti foto survei hanya untuk
        // produk yang menerimanya, dan hanya polis dari asuransi yang diizinkan
        // admin (bawaan: OONA saja). Diperiksa ulang di sini supaya order lewat
        // gateway langsung tidak bisa melewati foto dengan polis yang tidak sah.
        {
          const vdPp = (p.vehicle_details && typeof p.vehicle_details === 'object')
            ? p.vehicle_details as Record<string, unknown> : null;
          if (vdPp && (vdPp.prior_policy_attached !== undefined || vdPp.prior_policy_insurer !== undefined)) {
            const notAccepted = () => json({
              error: 'Copy polis sebelumnya tidak diterima untuk produk ini. Lampirkan foto survei kendaraan.',
              code: 'PRIOR_POLICY_NOT_ACCEPTED',
            }, 400);
            if (vdPp.prior_policy_attached !== true || p.vehicle_type !== 'CAR' || !p.insurer_id) return notAccepted();
            const [{ data: insRow, error: insErr }, { data: ppRows, error: ppErr }] = await Promise.all([
              db.from('sp_insurers').select('code, name').eq('id', p.insurer_id).maybeSingle(),
              db.from('sp_insurer_products')
                .select('vehicle_coverage, uw_rules')
                .eq('insurer_id', p.insurer_id)
                .eq('product_type', 'CAR')
                .eq('is_active', true)
                .or(orCoverage),
            ]);
            if (insErr || ppErr) return json({ error: 'Gagal memeriksa pengaturan copy polis. Coba lagi.' }, 500);
            const ppRow = (ppRows ?? []).find((r: any) => r.vehicle_coverage === coverageType) ?? (ppRows ?? [])[0];
            const config = resolvePriorPolicyWaiver({
              insurer_code: (insRow as any)?.code ?? null,
              insurer_name: (insRow as any)?.name ?? null,
              uw_rules: ppRow?.uw_rules ? sanitizeUwRules(ppRow.uw_rules) : null,
            });
            const accepted = matchAcceptedPriorInsurer(config, vdPp.prior_policy_insurer);
            if (accepted === null) return notAccepted();
            // Daftar admin: simpan nama persis dari daftar, bukan teks kiriman
            // klien. Asal bebas: nama ketikan agen yang sudah dibersihkan, atau
            // tidak disimpan bila kosong.
            if (accepted) vdPp.prior_policy_insurer = accepted;
            else delete vdPp.prior_policy_insurer;
          }
        }

        // ── Kontak agen bukan kontak nasabah (v2.35.0) ─────────────────────
        // Data nasabah diteruskan ke asuransi, yang hanya boleh tahu kode
        // agen. Telepon/email/NIK nasabah yang ternyata milik agen pengaju
        // dikosongkan (bukan ditolak: wizard Travel/PA/MPAR agen masih mengisi
        // kontak akun sendiri). Aturannya ada di _shared/clientContact.ts.
        if (caller.spUser.role === 'AGENT') {
          const clean = stripAgentContactFromClient({
            agent: { name: caller.spUser.name, phone: caller.spUser.phone, email: caller.spUser.email, ktp: caller.spUser.ktp },
            client: { name: p.client_name, phone: p.client_phone, email: p.client_email, ktp: p.client_ktp },
          });
          if (clean.dropped.length > 0) {
            p.client_phone = clean.phone;
            p.client_email = clean.email;
            p.client_ktp = clean.ktp;
          }
        }

        // ── Siapa nasabah order ini ────────────────────────────────────────
        //
        // Sebelumnya client_id hanya terisi kalau nasabah memesan sendiri, jadi
        // order yang dijual agen menyimpan nasabahnya sebagai teks saja dan
        // client_id-nya NULL selamanya. Akibatnya nasabah tidak melihat polisnya
        // di /custapp, dan submit_claim menolaknya dengan 403 atas polis yang
        // memang miliknya.
        //
        // Dicocokkan lewat email saja, dan agen yang mengisi emailnya sendiri
        // tidak bisa menjadi client atas ordernya sendiri. Aturan lengkapnya —
        // dan alasan nomor telepon tidak dipakai — ada di clientLink.ts.
        const resolvedClientId = caller.spUser.role === 'CUSTOMER'
          ? caller.spUser.id
          : await findClientIdByEmail(db, p.client_email, caller.ownerIds);

        // FIX v1.44.0 (pentest C1+C4): Replace `...rest` spread with strict allowlist.
        // Previously, agents could inject `status:'ISSUED'`, `commission_amount:999999999`,
        // `policy_number`, `policy_document_url`, `client_id`, etc. — bypassing review,
        // self-awarding unlimited commission, and creating fake policies.
        // Now: only safe fields are accepted; all sensitive fields are server-computed.
        const insertRow: Record<string, unknown> = {
          agent_id: caller.spUser.id,           // owner — never trust the client
          // FIX v1.50.0: customer self-service orders also record client_id so
          // payments/claims ownership checks (client_id = caller) work. Still
          // server-derived — never taken from the request payload.
          client_id: resolvedClientId,
          status: 'SUBMITTED',                   // force — never trust client status
          payment_status: 'UNPAID',
          // Termin 30 hari sejak order dibuat. Trigger produksi hanya mengisi
          // termin 14 hari bila kolom ini kosong, jadi 30 hari yang berlaku.
          // Pilihan termin: keputusan owner no. 1, docs/PAYMENT_READINESS.md.
          payment_due_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
          client_name:       String(p.client_name ?? '').slice(0, 200),
          client_phone:      p.client_phone      ? String(p.client_phone).slice(0, 30)    : null,
          client_email:      clientEmail         ? clientEmail.slice(0, 200)              : null,
          client_ktp:        p.client_ktp        ? (strictKyc ? clientKtp : String(p.client_ktp).slice(0, 50)) : null,
          // v2.35.0 — periode polis: mulai dari agen (hari ini s/d +60 hari).
          // v2.53.0 — akhir dihitung server dari masa pertanggungan.
          start_date:        policyStart,
          end_date:          policyEnd,
          product_code:      String(p.product_code ?? '').slice(0, 50),
          product_name:      String(p.product_name ?? '').slice(0, 200),
          coverage_type:     coverageType,
          vehicle_type:      p.vehicle_type      ? String(p.vehicle_type).slice(0, 30)    : null,
          // uw_server dan photo_verification hanya boleh berasal dari server
          // (pemeriksaan di atas / fungsi verify-survey-photos); nilai kiriman
          // klien dengan nama yang sama selalu dibuang.
          vehicle_details:   p.vehicle_details && typeof p.vehicle_details === 'object'
                             ? (({ uw_server: _ignored, photo_verification: _ignoredPv, premium_check: _ignoredPc, insured: _rawInsured, declarations: _rawDecl, policy_term_years: _rawTerm, ...rest }) => ({
                                 // Catatan persetujuan SPPA & sidik pengajuan hanya
                                 // ditulis server (actions/sppa.ts, baris di bawah).
                                 ...stripSppaServerFields(rest),
                                 // Nomor rangka/mesin juga disimpan dengan nama
                                 // kolom yang dibaca portal insurer.
                                 ...(rest.chassis && !rest.chassis_number ? { chassis_number: rest.chassis } : {}),
                                 ...(rest.engine && !rest.engine_number ? { engine_number: rest.engine } : {}),
                                 ...(insured ? { insured } : {}),
                                 ...(declarations ? { declarations } : {}),
                                 ...(uwServer ? { uw_server: uwServer } : {}),
                                 // SEC-07: hanya disimpan bila perlu dilihat staf.
                                 ...(premiumCheck?.verdict === 'REVIEW' ? { premium_check: { ...premiumCheck, checked_at: new Date().toISOString() } } : {}),
                                 // v2.53.0 — masa pertanggungan, selalu dari server.
                                 policy_term_years: policyTermYears,
                                 // Sidik tersamar perangkat agen saat mengajukan, untuk
                                 // menandai persetujuan nasabah dari perangkat/jaringan
                                 // yang sama (indikasi agen menyetujui sendiri).
                                 ...(strictKyc && submitFp ? { sppa_submit_fp: submitFp } : {}),
                               }))(p.vehicle_details)
                             : null,
          sum_insured:       Number(p.sum_insured ?? 0),
          base_premium:      Number(p.base_premium ?? 0),
          addon_premium:     Number(p.addon_premium ?? 0),
          total_premium:     Number(p.total_premium ?? 0),
          net_premium:       Number(p.net_premium ?? Number(p.total_premium ?? 0)),
          admin_fee:         Number(p.admin_fee ?? 0),
          stamp_duty:        Number(p.stamp_duty ?? 0),
          application_fee:   Number(p.application_fee ?? 0),
          delivery_method:   ['DIGITAL','POS_STANDARD','POS_OVERNIGHT'].includes(String(p.delivery_method ?? ''))
                             ? String(p.delivery_method) : 'DIGITAL',
          delivery_region:   p.delivery_region ? String(p.delivery_region).slice(0, 30) : null,
          delivery_fee:      Number(p.delivery_fee ?? 0),
          zone:              p.zone != null ? Number(p.zone) : null,
          insurer_id:        p.insurer_id        ? String(p.insurer_id)                    : null,
          addons:            p.addons            ? p.addons                                : null,
          ai_findings:       p.ai_findings       ? p.ai_findings                           : null,
          // FIX 2026-10-28 (audit dokumen): ai_score/ai_verdict selama ini
          // dikirim wizard tapi dibuang whitelist — InsuranceReviewPage &
          // AgentOrderStatus membaca order.ai_score dan selalu kosong.
          ai_score:          p.ai_score != null && Number.isFinite(Number(p.ai_score))
                             ? Number(p.ai_score) : null,
          ai_verdict:        p.ai_verdict        ? String(p.ai_verdict).slice(0, 30)       : null,
          // v2.35.0 — agent_code TIDAK dikirim ke insert: kolom itu tidak ada di
          // sp_policy_orders, dan PostgREST menolak seluruh insert (PGRST204).
          // Kode agen dibaca dari sp_users saat dibutuhkan.
          // commission_amount, coin_reward, discount_rate, discount_amount are set below (server-side)
          // policy_number, policy_document_url, reviewed_at, issued_at, client_id — NEVER accepted from client
        };

        // ── Server-side commission computation (fixes C1) ──────────────────
        // Previously: commission_amount was client-controlled → agent could self-award
        // unlimited IDR. Now: compute from insurer product config. v2.20.0: the
        // amounts are computed further below, after the discount is resolved,
        // because an agent-funded discount lowers the agent's commission rate.
        let serverCommissionRate = 0.10; // default 10% (hanya bila produk tidak ditemukan)
        let productMaxDiscount = 0;
        let productFound = false;
        if (p.insurer_id) {
          const { data: insProd } = await db.from('sp_insurer_products')
            .select('base_commission_rate, max_discount_rate, policy_cost, stamp_duty')
            .eq('insurer_id', String(p.insurer_id))
            .eq('product_type', p.vehicle_type ?? 'CAR')
            .eq('is_active', true)
            .or(orCoverage)
            .maybeSingle();
          if (insProd) {
            productFound = true;
            serverCommissionRate = Number(insProd.base_commission_rate ?? 0.10);
            productMaxDiscount = Number(insProd.max_discount_rate ?? 0);
            // v2.20.0 — biaya polis & materai mengikuti produk asuransi bila
            // diisi di Admin (mis. OONA Rp 45.000 + Rp 10.000 = Rp 55.000).
            // NULL = tetap memakai nilai yang dikirim (tarif OJK bawaan).
            if (insProd.policy_cost != null) insertRow.admin_fee = Math.max(0, Math.round(Number(insProd.policy_cost)) || 0);
            if (insProd.stamp_duty != null) insertRow.stamp_duty = Math.max(0, Math.round(Number(insProd.stamp_duty)) || 0);
          }
        }
        // v2.22.2 — tanpa produk asuransi yang cocok (mis. motor, yang belum
        // punya produk per asuransi), pakai Admin › Konfigurasi Produk
        // (sp_product_configs) untuk jenis kendaraan + jaminan yang sama.
        // Aturannya sama untuk semua asuransi: komisi dari konfigurasi,
        // diskon maks. ≤ komisi.
        if (!productFound && p.vehicle_type) {
          const { data: cfg } = await db.from('sp_product_configs')
            .select('base_commission_rate, max_discount_rate')
            .eq('vehicle_type', String(p.vehicle_type))
            .eq('coverage_type', coverageType)
            .eq('is_active', true)
            .limit(1)
            .maybeSingle();
          if (cfg) {
            productFound = true;
            serverCommissionRate = Number(cfg.base_commission_rate ?? 0);
            productMaxDiscount = Number(cfg.max_discount_rate ?? 0);
          }
        }
        // v2.22.1 — tarif komisi diatur di menu Asuransi (produk). Tarif
        // pribadi agen (sp_users.commission_rate) hanya cadangan bila order
        // tidak punya produk ATAU konfigurasi produk (mis. PA, perjalanan).
        // Sebelumnya tarif pribadi (10% untuk semua agen) MENIMPA tarif
        // produk, jadi agen menerima 10% walau ZAI/TUGU/OONA diatur 25%.
        if (!productFound) {
          const { data: agentRow } = await db.from('sp_users')
            .select('commission_rate')
            .eq('id', caller.spUser.id)
            .maybeSingle();
          if (agentRow?.commission_rate != null) {
            serverCommissionRate = Math.min(Math.max(0, Number(agentRow.commission_rate)), 0.30); // cap at 30%
          }
        }

        // ── Authoritative server gross total BEFORE promo & commission ───────
        // SECURITY (22-point audit #3): Never compute promo discounts,
        // commission_amount, or coin_reward from untrusted client `p.total_premium`.
        // Always derive grossTotal from non-negative premium parts first, validate
        // promo discount against grossTotal, compute serverTotal, and ONLY THEN
        // compute commission & coin reward strictly from server values.
        const premiumParts = ['base_premium', 'addon_premium', 'admin_fee', 'stamp_duty', 'application_fee', 'delivery_fee']
          .map((k) => Math.max(0, Math.round(Number(insertRow[k] ?? 0)) || 0));
        const grossTotal = premiumParts.reduce((a, b) => a + b, 0);

        // ── Server-side promo code validation ───────────────────────────────
        const clientDiscountRate = Number(p.discount_rate ?? 0);
        const clientPromoCode = String(p.promoCode ?? p.promo_code ?? '').trim().toUpperCase();

        if (clientPromoCode) {
          const { data: promoRow } = await db
            .from('sp_promo_codes')
            .select('code, discount_type, discount_value, min_premium, usage_limit, used_count, valid_from, valid_to, is_active')
            .eq('code', clientPromoCode)
            .eq('is_active', true)
            .maybeSingle();

          if (!promoRow) {
            return json({ error: `Kode promo "${clientPromoCode}" tidak valid atau sudah tidak aktif` }, 400);
          }

          const now = new Date();
          if (new Date(promoRow.valid_from) > now) {
            return json({ error: 'Kode promo belum berlaku' }, 400);
          }
          if (promoRow.valid_to && new Date(promoRow.valid_to) < now) {
            return json({ error: 'Kode promo sudah kedaluwarsa' }, 400);
          }
          if (promoRow.usage_limit !== null && promoRow.used_count >= promoRow.usage_limit) {
            return json({ error: 'Kuota kode promo sudah habis' }, 400);
          }
          // Check minimum premium strictly against authoritative server grossTotal
          if (Number(promoRow.min_premium) > 0 && grossTotal < Number(promoRow.min_premium)) {
            return json({ error: `Minimum pembelian Rp ${Number(promoRow.min_premium).toLocaleString('id-ID')} untuk kode promo ini` }, 400);
          }

          // Override the discount fields with the authoritative values
          // SECURITY: fetch the insurer's max_discount_rate and clamp the
          // promo discount to it — prevents a malicious client from bypassing
          // the UI cap by sending a higher discount_rate directly.
          let insurerMaxDiscount = productFound ? productMaxDiscount : 1; // tanpa produk: tanpa batas
          if (p.insurer_id) {
            const { data: insurerProduct } = await db
              .from('sp_insurer_products')
              .select('max_discount_rate')
              .eq('insurer_id', p.insurer_id)
              .eq('product_type', p.vehicle_type ?? 'CAR')
              .eq('is_active', true)
              .or(orCoverage)
              .maybeSingle();
            if (insurerProduct?.max_discount_rate != null) {
              insurerMaxDiscount = Number(insurerProduct.max_discount_rate);
            }
          }

          if (promoRow.discount_type === 'PERCENT') {
            const promoRate = Math.min(Math.max(0, Number(promoRow.discount_value) / 100), insurerMaxDiscount);
            insertRow.discount_rate = promoRate;
            insertRow.discount_amount = Math.round(grossTotal * promoRate);
          } else {
            const nominalDiscount = Math.max(0, Number(promoRow.discount_value));
            insertRow.discount_rate = grossTotal > 0 ? Math.min(nominalDiscount, grossTotal) / grossTotal : 0;
            insertRow.discount_amount = Math.min(nominalDiscount, grossTotal);
          }
          insertRow.promo_code = promoRow.code;
        } else if (clientDiscountRate > 0 && caller.spUser.role === 'AGENT' && productFound) {
          // v2.20.0 — "komisi = diskon": agen memberi diskon dari komisinya
          // sendiri, maks. min(max_discount_rate produk, tarif komisi).
          // v2.29.0 — basis diskon = basis komisi = premi pokok + perluasan
          // (tanpa biaya polis, materai, biaya aplikasi, ongkos kirim).
          const discountBasis = premiumBase({
            basePremium: insertRow.base_premium,
            addonPremium: insertRow.addon_premium,
          });
          const agentDiscount = resolveAgentFundedDiscount({
            requestedRate: clientDiscountRate,
            commissionRate: serverCommissionRate,
            maxDiscountRate: productMaxDiscount,
            discountBasis,
          });
          insertRow.discount_rate = agentDiscount.discountRate;
          insertRow.discount_amount = agentDiscount.discountAmount;
        } else if (clientDiscountRate > 0) {
          console.warn(`[data-gateway] create_policy_order: caller ${caller.authId} sent discount_rate=${clientDiscountRate} without a promo code — zeroing out`);
          insertRow.discount_rate = 0;
          insertRow.discount_amount = 0;
        }

        const serverDiscount = Math.min(
          Math.max(0, Math.round(Number(insertRow.discount_amount ?? 0)) || 0),
          grossTotal,
        );
        const serverTotal = Math.max(grossTotal - serverDiscount, 0);
        const clientTotal = Math.round(Number(insertRow.total_premium ?? 0));
        if (clientTotal > 0 && Math.abs(clientTotal - serverTotal) > 2) {
          console.warn(`[data-gateway] create_policy_order: corrected total_premium client=${clientTotal} -> server=${serverTotal} (gross=${grossTotal}, discount=${serverDiscount}) caller=${caller.authId}`);
        }
        if (serverTotal <= 0) {
          return json({ error: 'Total premi tidak valid setelah perhitungan server' }, 400);
        }
        insertRow.total_premium = serverTotal;
        insertRow.net_premium = serverTotal;

        // v2.22.1 — komisi & koin (lihat _shared/agentEarnings.ts):
        //   komisi = premi × tarif produk − diskon rupiah (min. 0),
        //   koin   = premi × tarif koin tier agen ÷ 1.000.
        // v2.29.0 — "premi" = premi pokok + perluasan; biaya polis, materai,
        // biaya aplikasi dan ongkos kirim tidak menambah komisi atau koin.
        // Tidak ada koin per produk dan tidak ada bonus koin di webhook.
        const isAgentSale = caller.spUser.role === 'AGENT';
        let tierCoinRate = 0;
        if (isAgentSale) {
          const { data: tierRows } = await db.from('sp_agent_tiers')
            .select('code, coin_bonus_rate, is_default, is_active');
          tierCoinRate = resolveTierCoinRate((tierRows ?? []) as TierCoinRow[], caller.spUser.tier ?? null);
        }
        const earnings = computeAgentEarnings({
          premiumBase: premiumBase({
            basePremium: insertRow.base_premium,
            addonPremium: insertRow.addon_premium,
          }),
          commissionRate: serverCommissionRate,
          discountAmount: serverDiscount,
          tierCoinRate,
          isAgent: isAgentSale,
        });
        const computedCommission = Math.min(earnings.commissionAmount, Math.round(serverTotal * 0.30));
        const computedCoinReward = earnings.coinReward;
        insertRow.commission_amount = computedCommission;
        insertRow.commission_rate   = earnings.effectiveCommissionRate;
        insertRow.coin_reward       = computedCoinReward;
        // Sanity ceiling: commission cannot exceed 30% of authoritative serverTotal
        if (computedCommission > Math.round(serverTotal * 0.30)) {
          return json({ error: 'Komisi melebihi batas wajar. Hubungi admin.' }, 400);
        }

        // Audit 2026-12-13: kuota promo diklaim atomik SEBELUM order dibuat.
        // Kode lama memanggil `db.rpc('increment')` di dalam .update() — itu
        // tidak pernah menaikkan used_count, sehingga kuota promo tak terbatas
        // dan dua order bersamaan bisa melewati cek used_count < usage_limit.
        const claimedPromo = insertRow.promo_code ? String(insertRow.promo_code) : null;
        if (claimedPromo) {
          const { data: claimed, error: claimErr } = await db.rpc('claim_promo_code', { p_code: claimedPromo });
          if (claimErr) { const _err = safeError(claimErr); return json(_err.body, _err.status); }
          if (claimed !== true) return json({ error: 'Kuota kode promo sudah habis' }, 400);
        }

        const { data, error } = await db.from('sp_policy_orders').insert(insertRow).select().single();
        if (error) {
          if (claimedPromo) await db.rpc('release_promo_code', { p_code: claimedPromo }).then(() => {}, () => {});
          const _err = safeError(error); return json(_err.body, _err.status);
        }

        // v2.20.0 — kunci angka pendapatan (komisi OJK, pendapatan tambahan)
        // untuk tim finance. Order tetap sah bila pencatatan gagal; laporan
        // finance menandai order tanpa catatan dan bisa mencatatnya ulang.
        {
          const cap = await capturePolicyRevenue(db, [data as Record<string, any>], 'ORDER_CREATED');
          if (cap.error) console.error(`[data-gateway] create_policy_order: revenue snapshot failed for ${(data as any)?.id}: ${cap.error}`);
        }

        // Admin Telegram + insurer email alerts (non-blocking)
        const order     = data as Record<string, any>;
        const orderTime = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        const premiumStr = order.total_premium
          ? `Rp ${Number(order.total_premium).toLocaleString('id-ID')}`
          : '-';
        // ── Operator/admin in-app notification (for /operatorapp realtime feed) ──
        db.from('sp_admin_notifications').insert({
          type: 'NEW_ORDER',
          title: 'Pengajuan Polis Baru',
          body: `${String(order.client_name ?? '-')} · ${String(order.product_name ?? '-')} · ${premiumStr}`,
          order_id: order.id,
          read: false,
          metadata: { order_id: order.id, order_number: order.order_number, status: order.status },
        }).then(() => {}, () => {});
        if (premiumCheck?.verdict === 'REVIEW') {
          const rp = (n: number | null) => (n === null ? 'tidak bisa dihitung' : `Rp ${n.toLocaleString('id-ID')}`);
          db.from('sp_admin_notifications').insert({
            type: 'PREMIUM_REVIEW',
            title: `Periksa premi (${order.order_number ?? ''})`,
            body: `Premi dasar yang dikirim ${rp(premiumCheck.submitted_base)}, hitungan server ${rp(premiumCheck.expected_base)}.${premiumCheck.reasons.includes('ZONE_UNKNOWN') ? ' Wilayah kendaraan tidak dikenal, jadi zona tarifnya perlu dipastikan.' : ''} Periksa sebelum order disetujui.`,
            order_id: order.id,
            read: false,
            metadata: { ...premiumCheck },
          }).then(() => {}, () => {});
        }
        sendTelegram(
          `Order Polis Baru - SurePath\n\n` +
          `No. Order: ${order.order_number ?? order.id}\n` +
          `Nasabah: ${order.client_name ?? '-'}\n` +
          `Produk: ${order.product_name ?? '-'}\n` +
          `Premi: ${premiumStr}\n` +
          `Status: ${order.status ?? '-'}\n` +
          `Waktu: ${orderTime} WIB\n\n` +
          `Buka Admin Panel: https://myinsurepath.com/admin`
        );
        // NOTE: Insurer review link is NOT sent here. It's sent only after
        // operator approves the order (via admin_send_insurer_review_link
        // action called from OperatorOrders.handleApprove). Sending it here
        // would notify the insurer before SurePath has reviewed the order.

        return json({ data });
      }

    case 'get_my_payments': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        // FIX v1.50.0: previously matched client_id only (which was never set)
        // → payments were invisible to everyone. Now: owned orders are those
        // where the caller is the agent OR the client. Admins may pass
        // order_ids to fetch payments for arbitrary orders.
        let orderIds: string[];
        const requestedIds = Array.isArray(params.order_ids)
          ? (params.order_ids as unknown[]).map(String).slice(0, 200)
          : null;
        if (caller.isAdmin && requestedIds) {
          orderIds = requestedIds;
        } else {
          const ownerFilter = caller.ownerIds
            .flatMap((id) => [`agent_id.eq.${id}`, `client_id.eq.${id}`])
            .join(',');
          const { data: myOrders, error: ordErr } = await db
            .from('sp_policy_orders')
            .select('id')
            .or(ownerFilter);
          if (ordErr) { const _err = safeError(ordErr); return json(_err.body, _err.status); }
          orderIds = (myOrders ?? []).map((o: any) => String(o.id));
          if (requestedIds) orderIds = orderIds.filter((id) => requestedIds.includes(id));
        }
        if (orderIds.length === 0) return json({ data: [] });
        const { data, error } = await db
          .from('sp_payments')
          .select('*')
          .in('order_id', orderIds)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(clampLimit(params.limit, 100, 200));
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // ── v2.35.0: tautan khusus e-polis ──────────────────────────────────────
    // Agen pemilik order (atau admin) membuat tautan 30 hari yang hanya membuka
    // e-polis order ini. Hanya untuk order ISSUED yang dokumennya ada.
    case 'create_policy_share_link': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const orderId = String(params.order_id ?? '');
        if (!UUID_PARAM_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
        const { data: order, error } = await db
          .from('sp_policy_orders')
          .select('id, order_number, agent_id, client_id, status, policy_document_url, deleted_at')
          .eq('id', orderId)
          .maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!order || order.deleted_at || !isOrderOwnerOrAdmin(caller, order)) {
          return json({ error: 'Order tidak ditemukan' }, 404);
        }
        if (order.status !== 'ISSUED') return json({ error: 'E-polis belum terbit untuk order ini.' }, 409);
        if (!policyObjectPath(order.policy_document_url, String(order.order_number))) {
          return json({ error: 'Dokumen e-polis belum tersedia.' }, 409);
        }
        try {
          const link = await issuePolicyLink(db, String(order.id));
          return json({ data: link });
        } catch (e) {
          console.error('[create_policy_share_link]', e instanceof Error ? e.message : String(e));
          return json({ error: 'Tautan e-polis gagal dibuat. Coba lagi.' }, 500);
        }
      }

    // Publik (tanpa login): buka e-polis dari tautan. Token salah, kedaluwarsa,
    // atau order tidak lagi ISSUED semuanya dijawab sama, tanpa data apa pun.
    case 'get_public_policy': {
        const INVALID = { error: 'Tautan e-polis tidak valid atau sudah kedaluwarsa.' };
        const verdict = await checkPolicyLink(String(params.token ?? '')).catch(() => null);
        if (!verdict || !verdict.ok) {
          return json({ ...INVALID, code: verdict && !verdict.ok && verdict.reason === 'EXPIRED' ? 'EXPIRED' : 'INVALID' }, verdict && !verdict.ok && verdict.reason === 'EXPIRED' ? 410 : 404);
        }
        const { data: order, error } = await db
          .from('sp_policy_orders')
          .select('id, order_number, status, deleted_at, product_name, insurer_id, insurer_name, client_name, vehicle_details, start_date, end_date, issued_at, policy_number, policy_document_url')
          .eq('id', verdict.orderId)
          .maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!order || order.deleted_at || order.status !== 'ISSUED') return json({ ...INVALID, code: 'INVALID' }, 404);
        const objectPath = policyObjectPath(order.policy_document_url, String(order.order_number));
        let documentUrl: string | null = null;
        if (objectPath) {
          const { data: signed } = await db.storage.from('policy-documents').createSignedUrl(objectPath, PUBLIC_POLICY_URL_TTL_SEC);
          documentUrl = signed?.signedUrl ?? null;
        }
        let insurerName: string | null = order.insurer_name ?? null;
        if (!insurerName && order.insurer_id) {
          const { data: ins } = await db.from('sp_insurers').select('name').eq('id', order.insurer_id).maybeSingle();
          insurerName = ins?.name ?? null;
        }
        // deno-lint-ignore no-explicit-any
        const vd: any = order.vehicle_details && typeof order.vehicle_details === 'object' ? order.vehicle_details : {};
        const insuredName = (typeof vd.insured?.name === 'string' && vd.insured.name.trim()) ? vd.insured.name : order.client_name;
        const plate = typeof vd.plate === 'string' && vd.plate.trim()
          ? vd.plate.trim()
          : [vd.plateCode, vd.plateNum, vd.plateSuffix].filter((x) => typeof x === 'string' && x.trim()).join(' ');
        return json({
          data: {
            order_number: order.order_number,
            policy_number: order.policy_number ?? null,
            product_name: order.product_name ?? null,
            insurer_name: insurerName,
            insured_name: maskName(insuredName),
            vehicle: {
              plate: plate || null,
              make: typeof vd.make === 'string' ? vd.make : null,
              model: typeof vd.model === 'string' ? vd.model : null,
              year: vd.year != null ? String(vd.year).slice(0, 4) : null,
            },
            start_date: order.start_date ?? null,
            end_date: order.end_date ?? null,
            issued_at: order.issued_at ?? null,
            link_expires_at: verdict.expiresAt,
            document_url: documentUrl,
            document_url_expires_in: documentUrl ? PUBLIC_POLICY_URL_TTL_SEC : null,
          },
        });
      }

    // ── v2.35.0: linimasa status order (agen pemilik / admin) ──────────────
    // Fakta mentah; label & langkah disusun di services/orderTimeline.ts.
    // actor_email dari audit log TIDAK pernah dikirim.
    case 'get_order_timeline': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const orderId = String(params.order_id ?? '');
        if (!UUID_PARAM_RE.test(orderId)) return json({ error: 'order_id tidak valid' }, 400);
        const { data: order, error } = await db
          .from('sp_policy_orders')
          .select('id, order_number, agent_id, client_id, status, created_at, reviewed_at, insurer_decision, insurer_decision_at, payment_status, paid_at, issued_at, policy_number, cancel_reason, deleted_at')
          .eq('id', orderId)
          .maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!order || order.deleted_at || !isOrderOwnerOrAdmin(caller, order)) {
          return json({ error: 'Order tidak ditemukan' }, 404);
        }
        const [{ data: pays }, { data: audits }] = await Promise.all([
          db.from('sp_payments')
            .select('status, paid_at, created_at')
            .eq('order_id', orderId)
            .is('deleted_at', null)
            .order('created_at', { ascending: false })
            .limit(10),
          db.from('sp_audit_log')
            .select('created_at, from_status:old_data->>status, to_status:new_data->>status')
            .eq('table_name', 'sp_policy_orders')
            .eq('row_id', orderId)
            .order('created_at', { ascending: true })
            .limit(100),
        ]);
        // deno-lint-ignore no-explicit-any
        const paidRow = (pays ?? []).find((p: any) => p.paid_at || String(p.status ?? '').toUpperCase() === 'PAID');
        const events = (audits ?? [])
          // deno-lint-ignore no-explicit-any
          .filter((a: any) => a.to_status && a.to_status !== a.from_status)
          // deno-lint-ignore no-explicit-any
          .map((a: any) => ({ at: a.created_at, from: a.from_status ?? null, to: a.to_status }));
        return json({
          data: {
            order_id: order.id,
            order_number: order.order_number,
            status: order.status,
            created_at: order.created_at,
            reviewed_at: order.reviewed_at ?? null,
            insurer_decision: order.insurer_decision ?? null,
            insurer_decision_at: order.insurer_decision_at ?? null,
            payment_status: order.payment_status ?? null,
            paid_at: paidRow?.paid_at ?? order.paid_at ?? null,
            issued_at: order.issued_at ?? null,
            policy_number: order.policy_number ?? null,
            cancel_reason: order.cancel_reason ?? null,
            events,
          },
        });
      }

    default:
      return await handlePaymentsAction(action, ctx); // null bila bukan aksi pembayaran
  }
}
