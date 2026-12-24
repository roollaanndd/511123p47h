import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle, CircleHelp, Download, ChevronRight, RefreshCw, CreditCard, Loader2, ExternalLink, Copy, Check, AlertTriangle, Calendar, MessageCircle, Link2, XCircle } from 'lucide-react';
import { getStatusMeta } from '../../lib/statusMeta';
import { Language } from '../../types';
import {
  getAgentOrders, getPaymentsByOrderIds,
  type SpPolicyOrder, type SpPayment,
} from '../../services/supabaseService';
import { createPaymentBill, isOnlinePaymentAvailable, OFFICIAL_INSTRUCTIONS } from '../../services/paymentService';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';
import { resolveDocumentUrl } from '../../services/supabaseService';
import { safeAgentUrl } from '../../services/agentSecurity';
import { computeOrderBillingState, formatShortIdDate, type OrderBillingState } from '../../services/billingCycle';
import { formatIDR } from '../car-wizard/WizardUI';
import { SecureDocLink } from '../shared/SecureDoc';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import type { SurveyScore } from '../../services/surveyPhotoVerification';
import { AgentArtKeyframes, AgentHero, AgentEmpty } from './AgentArt';
import { EmptyState } from '../ui';
import { coverageLabel } from '../../services/sppaPdf';
import { AgArt } from './ui/art';
import { AgBottomSheet, AgSearchInput, AgSegmentedTabs, type AgTabOption } from './ui/kit';
import ModuleIcon from '../shared/ModuleIcon';
import { supabase } from '../../services/db';
import { getOrderTimeline, isFinalOrder, type OrderTimeline, type TimelineStep, type TimelineStepKey } from '../../services/orderTimeline';
import { createPolicyShareLink, buildPolicyShareMessage, buildPolicyWhatsAppUrl } from '../../services/policyShare';
import {
  buildSppaShareMessage, buildSppaWhatsAppUrl, consentStatusLabel, createSppaLink, readConsentRecord, requiresSppaConsent,
} from '../../services/sppaConsent';

/** Order SPPA wizard yang belum punya persetujuan nasabah/atestasi agen. */
function awaitingSppa(order: { vehicle_details?: unknown }): boolean {
  const vd = order.vehicle_details as Record<string, unknown> | null | undefined;
  return requiresSppaConsent(vd) && !readConsentRecord(vd?.sppa_consent);
}

interface Props {
  agentId: string;
  lang: Language;
  /** Buka order ini begitu daftar termuat (tautan dari notifikasi). */
  focusOrderId?: string | null;
}

// Label + warna + ikon dari sumber tunggal lib/statusMeta (v2.8.7) — sebelumnya
// "Polis Terbit" warna ds-green berbeda dari "Polis Aktif" di admin/operator
// untuk status ISSUED yang sama.
type OrderStatusView = { en: string; id: string; color: string; Icon: React.ComponentType<{ size?: number }> };

/** Status yang belum dikenal (mis. status baru dari server) tetap tampil
 *  dengan label mentah dan ikon netral, bukan membuat layar crash. */
export function orderStatusView(status: string): OrderStatusView {
  const m = getStatusMeta(status);
  return { en: m.labelEn, id: m.label, color: m.badgeClass, Icon: m.Icon ?? CircleHelp };
}

// v2.35.0: stepper 4 langkah diganti linimasa bertanggal dari gateway
// `get_order_timeline` (services/orderTimeline.ts). Diperbarui tiap 20 detik
// selama layar terlihat dan order belum final, plus saat notifikasi masuk.
const TIMELINE_POLL_MS = 20_000;

const STEP_LABEL_EN: Record<TimelineStepKey, string> = {
  SUBMITTED: 'Submitted',
  REVIEWED: 'Reviewed by SurePath',
  INSURER: 'Insurer decision',
  PAID: 'Paid',
  ISSUED: 'Policy issued',
  CLOSED: 'Closed',
};

function formatStepTime(at: string | null): string | null {
  if (!at) return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const OrderTimelineView: React.FC<{
  timeline: OrderTimeline | null;
  loading: boolean;
  error: string | null;
  lang: Language;
  onRetry: () => void;
}> = ({ timeline, loading, error, lang, onRetry }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const reduce = useReducedMotion();

  if (!timeline) {
    return (
      <div className="p-4 rounded-2xl" style={{ background: 'var(--ag-surface2)' }}>
        {loading ? (
          <p className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--ag-ink2)' }}>
            <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />
            {t('Loading status history…', 'Memuat riwayat status…')}
          </p>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold" style={{ color: 'var(--ag-ink2)' }}>
              {error ?? t('Status history is unavailable.', 'Riwayat status belum bisa dimuat.')}
            </p>
            <button type="button" onClick={onRetry} className="ag-press text-2xs font-bold text-brand-700 dark:text-brand-300 shrink-0">
              {t('Try again', 'Coba lagi')}
            </button>
          </div>
        )}
      </div>
    );
  }

  const dotClass = (st: TimelineStep['state']) =>
    st === 'done' ? 'bg-brand-500 text-white'
      : st === 'current' ? 'bg-amber-500 text-white ring-4 ring-amber-500/20'
      : st === 'failed' ? 'bg-rose-500 text-white'
      : 'bg-black/10 dark:bg-white/10 text-ds-ink3';

  return (
    <section aria-label={t('Order status timeline', 'Linimasa status order')} className="p-4 rounded-2xl" style={{ background: 'var(--ag-surface2)' }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-xs font-bold" style={{ color: 'var(--ag-ink2)' }}>{t('Policy progress', 'Progres polis')}</p>
        {!timeline.isFinal && (
          <span className="inline-flex items-center gap-1 text-2xs font-semibold" style={{ color: 'var(--ag-ink2)' }}>
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse motion-reduce:animate-none" aria-hidden />
            {t('Live', 'Diperbarui otomatis')}
          </span>
        )}
      </div>
      <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden mb-4" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(timeline.progress * 100)}>
        <motion.div
          className="h-full rounded-full bg-brand-500"
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${Math.round(timeline.progress * 100)}%` }}
          transition={reduce ? { duration: 0 } : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <ol className="relative">
        {timeline.steps.map((step, idx) => {
          const last = idx === timeline.steps.length - 1;
          const when = formatStepTime(step.at);
          const label = lang === Language.EN ? STEP_LABEL_EN[step.key] : step.label;
          const muted = step.state === 'pending' || step.state === 'skipped';
          return (
            <motion.li
              key={step.key}
              className="relative flex gap-3 pb-4 last:pb-0"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.28, delay: idx * 0.05 }}
              aria-current={step.state === 'current' ? 'step' : undefined}
            >
              {!last && (
                <span
                  aria-hidden
                  className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${step.state === 'done' ? 'bg-brand-500/60' : 'bg-black/10 dark:bg-white/10'}`}
                />
              )}
              <span className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-2xs font-bold shrink-0 ${dotClass(step.state)}`}>
                {step.state === 'done' ? <Check size={12} />
                  : step.state === 'failed' ? <XCircle size={12} />
                  : step.state === 'current' ? <Loader2 size={12} className="animate-spin motion-reduce:animate-none" />
                  : idx + 1}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={`text-xs font-bold ${muted ? 'text-ds-ink3' : step.state === 'current' ? 'text-amber-700 dark:text-amber-300' : step.state === 'failed' ? 'text-rose-700 dark:text-rose-300' : 'text-ds-ink'}`}>
                  {label}
                  {step.state === 'current' && <span className="ml-1.5 text-2xs font-semibold">· {t('in progress', 'sedang berjalan')}</span>}
                </p>
                {(when || step.detail) && (
                  <p className="text-2xs mt-0.5 tabular-nums" style={{ color: 'var(--ag-ink2)' }}>
                    {[step.detail, when].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
};

/** Bagikan e-polis yang sudah terbit: WhatsApp ke nasabah dan salin tautan. */
const PolicyShareActions: React.FC<{ order: SpPolicyOrder; lang: Language }> = ({ order, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const reduce = useReducedMotion();
  const [link, setLink] = useState<{ url: string; expires_at: string } | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'manual' | null>(null);

  const fetchLink = useCallback(async () => {
    setLinkLoading(true);
    setLinkError(null);
    const { link: l, error } = await createPolicyShareLink(order.id);
    setLink(l);
    setLinkError(l ? null : (error ?? t('Could not create the e-policy link.', 'Tautan e-polis gagal dibuat.')));
    setLinkLoading(false);
  }, [order.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dibuat saat lembar dibuka supaya tombol WhatsApp membuka jendela langsung
  // dari ketukan (tanpa await, tidak diblokir browser).
  useEffect(() => { void fetchLink(); }, [fetchLink]);

  const insured = (order.vehicle_details as any)?.insured as { name?: string; phone?: string } | undefined;
  const customerName = insured?.name || order.client_name;
  const customerPhone = insured?.phone || order.client_phone;
  const message = link
    ? buildPolicyShareMessage({ clientName: customerName, orderNumber: order.order_number ?? order.id, policyNumber: order.policy_number, url: link.url })
    : '';
  const waHref = link
    ? (buildPolicyWhatsAppUrl(customerPhone, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`)
    : null;

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied('ok');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied('manual');
    }
  };

  const tap = reduce ? undefined : { scale: 0.97 };
  const expiresLabel = link ? new Date(link.expires_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <motion.a
          whileTap={tap}
          href={waHref ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!waHref}
          onClick={(e) => { if (!waHref) e.preventDefault(); }}
          className={`flex items-center justify-center gap-2 h-12 rounded-2xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 ${waHref ? '' : 'opacity-50 pointer-events-none'}`}
        >
          {linkLoading ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" /> : <MessageCircle size={14} />}
          {t('Send via WhatsApp', 'Kirim via WhatsApp')}
        </motion.a>
        <motion.button
          type="button"
          whileTap={tap}
          onClick={copyLink}
          disabled={!link}
          className="flex items-center justify-center gap-2 h-12 rounded-2xl font-bold text-xs bg-brand-500/10 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 disabled:opacity-50"
        >
          {copied === 'ok' ? <Check size={14} /> : <Link2 size={14} />}
          {copied === 'ok' ? t('Link copied', 'Tautan disalin') : t('Copy e-policy link', 'Salin link e-polis')}
        </motion.button>
      </div>
      <p className="text-2xs" role="status" aria-live="polite" style={{ color: 'var(--ag-ink2)' }}>
        {linkError ? (
          <span className="text-rose-700 dark:text-rose-300 font-semibold">
            {linkError}{' '}
            <button type="button" onClick={() => void fetchLink()} className="underline font-bold">{t('Try again', 'Coba lagi')}</button>
          </span>
        ) : copied === 'manual' && link ? (
          <span>{t('Copy this link manually:', 'Salin tautan ini secara manual:')} <span className="break-all select-all font-semibold">{link.url}</span></span>
        ) : expiresLabel ? (
          t(`The link opens only this e-policy and works until ${expiresLabel}.`, `Tautan hanya membuka e-polis ini dan berlaku sampai ${expiresLabel}.`)
        ) : null}
      </p>
    </div>
  );
};

// ── Detail Sheet ─────────────────────────────────────────────────────────────

const OrderSheet: React.FC<{
  order: SpPolicyOrder | null;
  lang: Language;
  onClose: () => void;
  payment?: SpPayment | null;
  onPay?: () => void;
  paying?: boolean;
  /** Naik setiap ada notifikasi realtime untuk agen ini. */
  refreshTick?: number;
  /** Status di server berbeda dari baris di layar: muat ulang daftar. */
  onStale?: () => void;
}> = ({ order, lang, onClose, payment, onPay, paying, refreshTick = 0, onStale }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const onlinePayment = useOnlinePayment();

  // Foto kendaraan kini diarsipkan pada bucket privat order-documents
  // (audit 28 Okt 2026) — URL kanoniknya harus ditandatangani lewat gateway
  // sebelum bisa dirender (pemilik order diizinkan).
  const [vehicleImgSrc, setVehicleImgSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!order?.vehicle_image_url) { setVehicleImgSrc(null); return; }
    let cancelled = false;
    resolveDocumentUrl(order.vehicle_image_url).then(u => {
      if (!cancelled) setVehicleImgSrc(u);
    });
    return () => { cancelled = true; };
  }, [order?.vehicle_image_url]);

  const copyRef = (label: string, val?: string | null) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  // ── Linimasa status (v2.35.0) ──────────────────────────────────────────
  const [timeline, setTimeline] = useState<OrderTimeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const orderId = order?.id ?? null;
  const orderStatus = order?.status ?? null;
  const orderPaidAt = (order as unknown as { paid_at?: string | null } | null)?.paid_at ?? null;
  const onStaleRef = useRef(onStale);
  onStaleRef.current = onStale;

  const fetchTimeline = useCallback(async () => {
    if (!orderId) return;
    setTimelineLoading(true);
    const res = await getOrderTimeline(orderId);
    setTimelineLoading(false);
    if (res.timeline && res.facts) {
      setTimeline(res.timeline);
      setTimelineError(null);
      if (res.facts.status !== orderStatus || (res.facts.paid_at && !orderPaidAt)) onStaleRef.current?.();
    } else {
      setTimelineError(res.error);
    }
  }, [orderId, orderStatus, orderPaidAt]);

  useEffect(() => { setTimeline(null); setTimelineError(null); }, [orderId]);
  useEffect(() => { void fetchTimeline(); }, [fetchTimeline, refreshTick]);

  const timelineFinal = timeline?.isFinal ?? (order ? isFinalOrder({ status: order.status, paid_at: orderPaidAt, payment_status: order.payment_status }) : true);
  useEffect(() => {
    if (!orderId || timelineFinal) return;
    const tick = () => { if (document.visibilityState === 'visible') void fetchTimeline(); };
    const id = window.setInterval(tick, TIMELINE_POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void fetchTimeline(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [orderId, timelineFinal, fetchTimeline]);

  const meta = order ? orderStatusView(order.status) : null;
  const v    = order?.vehicle_details ?? {};
  const safeInvoiceHref = safeAgentUrl(payment?.invoice_url);

  return (
    <AgBottomSheet
      open={!!order}
      onClose={onClose}
      title={order?.order_number ?? '—'}
      subtitle={order?.product_name ?? undefined}
      maxHeightClass="max-h-[88dvh]"
    >
      {order && meta && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-bold ${meta.color}`}>
              <meta.Icon size={11} />
              {lang === Language.EN ? meta.en : meta.id}
            </span>
            <div className="flex items-center gap-1.5">
              {order.order_number && (
                <button
                  type="button"
                  onClick={() => copyRef('order', order.order_number)}
                  className="ag-press inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-semibold bg-black/5 dark:bg-white/10"
                  style={{ color: 'var(--ag-ink2)' }}
                >
                  {copiedKey === 'order' ? <Check size={11} className="text-green-600 dark:text-green-400" /> : <Copy size={11} />}
                  {copiedKey === 'order' ? t('Copied', 'Disalin') : t('Copy No.', 'Salin No.')}
                </button>
              )}
              {order.policy_number && (
                <button
                  type="button"
                  onClick={() => copyRef('policy', order.policy_number)}
                  className="ag-press inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-semibold bg-brand-500/10 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                >
                  {copiedKey === 'policy' ? <Check size={11} /> : <Copy size={11} />}
                  {copiedKey === 'policy' ? t('Copied', 'Disalin') : t('Copy Policy', 'Salin Polis')}
                </button>
              )}
            </div>
          </div>

          <OrderTimelineView
            timeline={timeline}
            loading={timelineLoading}
            error={timelineError}
            lang={lang}
            onRetry={() => void fetchTimeline()}
          />

          <div className="space-y-1.5">
            {[
              [t('Client', 'Klien'), order.client_name],
              [t('Vehicle', 'Kendaraan'), `${v.make ?? ''} ${v.model ?? ''} ${v.year ?? ''}`.trim() || '-'],
              [t('Plate', 'Plat'), v.plate ?? '-'],
              [t('Coverage', 'Jaminan'), coverageLabel(order.coverage_type)],
              [t('Sum Insured', 'Harga Pertanggungan'), formatIDR(order.sum_insured)],
              // v2.53.0 — tanggal efektif dan akhir pertanggungan.
              [t('Policy period', 'Periode polis'), order.start_date
                ? `${new Date(`${String(order.start_date).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} s/d ${order.end_date ? new Date(`${String(order.end_date).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}`
                : '-'],
              [t('Zone', 'Zona'), `Zona ${order.zone}`],
              [t('OJK Rate', 'Tarif OJK'), order.ojk_rate ? `${(order.ojk_rate * 100).toFixed(2)}%` : '-'],
              [t('Total Premium', 'Total Premi'), formatIDR(order.total_premium)],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between py-2.5 border-b border-slate-100 dark:border-white/5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{k}</span>
                <span className="text-sm font-bold text-right">{val}</span>
              </div>
            ))}
          </div>

          {vehicleImgSrc && (
            <img
              src={vehicleImgSrc}
              alt="Vehicle"
              className="rounded-2xl w-full object-cover max-h-40 border border-slate-100 dark:border-white/10"
            />
          )}

          {/* AI Photo Audit (Pathy) */}
          {(() => {
            const pv = order.vehicle_details?.photo_verification as SurveyScore | undefined;
            if (pv && typeof pv.score === 'number' && Array.isArray(pv.deductions)) {
              return <SurveyScoreBreakdown score={pv} />;
            }
            if (order.ai_score != null) {
              return (
                <div className={`p-4 rounded-2xl text-center ${
                  order.ai_score >= 80
                    ? 'bg-emerald-50 dark:bg-emerald-500/10'
                    : 'bg-amber-50 dark:bg-amber-500/10'
                }`}>
                  <p className={`text-3xl font-bold tabular-nums ${order.ai_score >= 80 ? 'text-brand-700 dark:text-emerald-400' : 'text-ds-amber'}`}>
                    {order.ai_score}
                  </p>
                  <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mt-1">AI Survey Score</p>
                </div>
              );
            }
            return null;
          })()}

          {order.reviewer_notes && (
            <div className="p-4 bg-brand-50 dark:bg-brand-500/10 rounded-2xl">
              <p className="text-xs font-semibold text-brand-700 dark:text-brand-300 mb-1">{t('Admin Notes', 'Catatan Admin')}</p>
              <p className="text-sm text-ds-ink">{order.reviewer_notes}</p>
            </div>
          )}

          {/* Premi: lunas atau belum. Jatuh tempo hanya untuk polis yang sudah terbit. */}
          {(() => {
            const billing = agentBilling(order, payment);
            if (!billing.isPaid && !billing.isPayable) return null;
            return (
              <div className={`p-4 rounded-2xl border space-y-2.5 ${
                billing.isPaid
                  ? 'bg-emerald-50/50 border-emerald-200/70 dark:bg-emerald-500/10 dark:border-emerald-500/25'
                  : billing.isOverdue
                  ? 'bg-rose-50 border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30'
                  : billing.isDueSoon || billing.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30'
                  : 'bg-neutral-50 border-neutral-200 dark:bg-white/5 dark:border-white/10'
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                    <CreditCard size={13} /> {t('Premium bill', 'Tagihan premi')}
                  </p>
                  <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${
                    billing.isPaid
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : billing.isOverdue
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}>
                    {billing.label}
                  </span>
                </div>

                {billing.dueAt && !billing.isPaid && (
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                    <Calendar size={12} className="shrink-0" />
                    <span>
                      {t('Due date', 'Jatuh tempo')}: <strong className="tabular-nums">{formatShortIdDate(billing.dueAt)}</strong>
                      {' · '}
                      <strong className="tabular-nums">{formatIDR(billing.amountDue)}</strong>
                    </span>
                  </p>
                )}

                {billing.isPaid ? (
                  <p className="text-sm font-bold text-brand-700 dark:text-emerald-400">
                    {t('Premium paid', 'Premi sudah lunas')}
                    {payment?.paid_at && ` · ${new Date(payment.paid_at).toLocaleDateString('id-ID')}`}
                  </p>
                ) : payment?.status === 'PENDING' && safeInvoiceHref ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                      {t('Payment link is active', 'Tautan pembayaran aktif, menunggu dibayar')}
                    </p>
                    <a
                      href={safeInvoiceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ag-press flex items-center gap-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl px-4 h-12 justify-center"
                    >
                      <ExternalLink size={13} />
                      {t('Continue Payment', 'Lanjutkan Pembayaran')}
                    </a>
                  </div>
                ) : awaitingSppa(order) ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                      {t('Waiting for the customer to approve the SPPA', 'Menunggu nasabah menyetujui SPPA')}
                    </p>
                    <p className="text-2xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      {t(
                        'The customer reads and approves the SPPA through the link before paying.',
                        'Nasabah membaca dan menyetujui SPPA lewat tautan sebelum membayar.',
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={onPay}
                      disabled={paying}
                      className="ag-press w-full flex items-center justify-center gap-2 h-12 bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-50 rounded-xl font-bold text-xs transition-colors"
                    >
                      {paying ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />}
                      {paying ? t('Preparing link…', 'Menyiapkan tautan…') : t('Send SPPA via WhatsApp', 'Kirim SPPA via WhatsApp')}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {consentStatusLabel(order.vehicle_details) && (
                      <p className="flex items-center gap-1.5 text-2xs font-semibold text-brand-700 dark:text-emerald-400">
                        <Check size={12} aria-hidden /> {consentStatusLabel(order.vehicle_details)?.label}
                      </p>
                    )}
                    {onlinePayment ? (
                      <button
                        type="button"
                        onClick={onPay}
                        disabled={paying}
                        className="ag-press w-full flex items-center justify-center gap-2 h-12 bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-50 rounded-xl font-bold text-xs transition-colors"
                      >
                        {paying ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                        {paying ? t('Preparing link…', 'Menyiapkan tautan…') : t('Open payment page', 'Buka halaman pembayaran')}
                      </button>
                    ) : (
                      <OfficialPaymentNote audience="agent" english={lang === Language.EN} />
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {order.policy_document_url && (
            <SecureDocLink
              url={order.policy_document_url}
              className="ag-press w-full flex items-center justify-center gap-2 h-12 bg-brand-700 text-white hover:bg-brand-800 rounded-2xl font-bold text-xs"
            >
              <Download size={15} />
              {t('Download e-Policy PDF', 'Unduh e-Polis PDF')} — {order.policy_number}
            </SecureDocLink>
          )}

          {order.status === 'ISSUED' && order.policy_document_url && (
            <PolicyShareActions key={order.id} order={order} lang={lang} />
          )}
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────

/**
 * Status premi untuk mitra. Jatuh tempo baru berarti setelah polis terbit;
 * sebelum itu order belum ditagih, jadi tidak ada hitungan hari.
 */
function agentBilling(...args: Parameters<typeof computeOrderBillingState>): OrderBillingState {
  const b = computeOrderBillingState(...args);
  if (b.isPaid || args[0].status === 'ISSUED') return b;
  return { ...b, dueAt: null, dueDate: null, daysRemaining: null, daysOverdue: 0, isOverdue: false, isDueSoon: false, label: 'Belum dibayar' };
}

type OrderFilter = 'ALL' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'ISSUED' | 'REJECTED' | 'CANCELLED';

const AgentOrderStatus: React.FC<Props> = ({ agentId, lang, focusOrderId = null }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [orders, setOrders] = useState<SpPolicyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const onlinePayment = useOnlinePayment();
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SpPolicyOrder | null>(null);
  const [payments, setPayments] = useState<Record<string, SpPayment>>({});
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  // The pay button used to just stop spinning when invoice creation failed,
  // telling the agent nothing. They would assume the tap missed and retry
  // forever, or assume the client had been billed when nobody had.
  const [payError, setPayError] = useState<string | null>(null);

  const load = async (): Promise<SpPolicyOrder[]> => {
    setLoading(true);
    setLoadFailed(false);
    let data: SpPolicyOrder[];
    try {
      data = await getAgentOrders(agentId);
    } catch {
      // Daftar yang sudah tampil dibiarkan; layar menyebut bahwa ini gagal dimuat.
      setLoadFailed(true);
      setLoading(false);
      return [];
    }
    setOrders(data);
    // Lembar detail yang terbuka ikut memakai baris terbaru (status/e-polis).
    setSelected(prev => (prev ? data.find(o => o.id === prev.id) ?? prev : prev));
    if (data.length > 0) {
      const pmts = await getPaymentsByOrderIds(data.map(o => o.id));
      const map: Record<string, SpPayment> = {};
      pmts.forEach(p => { if (!map[p.order_id]) map[p.order_id] = p; });
      setPayments(map);
    }
    setLoading(false);
    return data;
  };

  const handlePay = async (order: SpPolicyOrder) => {
    setPayingOrderId(order.id);
    setPayError(null);
    // Order SPPA wizard: nasabah wajib menyetujui SPPA sendiri sebelum invoice
    // dibuat (server menolak dengan 409 SPPA_CONSENT_REQUIRED). Kirim tautan SPPA.
    if (awaitingSppa(order)) {
      const [{ link, error }, online] = await Promise.all([createSppaLink(order.id), isOnlinePaymentAvailable()]);
      setPayingOrderId(null);
      if (!link) {
        setPayError(error ?? 'Tautan SPPA gagal dibuat. Coba lagi sebentar.');
        return;
      }
      const vd = (order.vehicle_details ?? {}) as Record<string, any>;
      const message = buildSppaShareMessage({
        clientName: vd.insured?.name || order.client_name,
        orderNumber: order.order_number ?? order.id,
        vehicle: [vd.make, vd.model].filter(Boolean).join(' ') || null,
        url: link.url,
        onlinePayment: online,
      });
      const wa = buildSppaWhatsAppUrl(vd.insured?.phone || order.client_phone, message)
        ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(wa, '_blank', 'noopener,noreferrer');
      return;
    }
    const made = await createPaymentBill(order.id);
    const result = made.ok ? made.bill : null;
    const safeUrl = safeAgentUrl(result?.invoice_url);
    if (result && safeUrl) {
      setPayments(prev => ({
        ...prev,
        [order.id]: {
          id: result.xendit_invoice_id,
          order_id: order.id,
          external_id: result.external_id,
          xendit_invoice_id: result.xendit_invoice_id,
          invoice_url: safeUrl,
          amount: order.total_premium,
          currency: 'IDR',
          status: 'PENDING',
        } as SpPayment,
      }));
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    } else {
      setPayError(
        `Tagihan untuk ${order.order_number ?? order.id} gagal dibuat. ` +
        (requiresSppaConsent(order.vehicle_details) ? 'Pastikan SPPA terbaru sudah disetujui nasabah. ' : '') +
        'Klien belum ditagih dan polis belum aktif. Coba lagi sebentar; ' +
        'kalau tetap gagal, teruskan nomor pesanan ini ke tim SurePath.',
      );
    }
    setPayingOrderId(null);
  };

  useEffect(() => { load().catch(() => setLoading(false)); }, [agentId]);

  // v2.35.0: notifikasi agen (keputusan insurer, polis terbit, pembayaran)
  // memicu muat ulang daftar dan linimasa. Butuh sp_notifications di publikasi
  // supabase_realtime (migrasi 20261220); tanpa itu polling 20 detik di
  // lembar detail tetap jalan.
  const [refreshTick, setRefreshTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!agentId) return;
    const channel = supabase
      .channel(`agent-order-status-${agentId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sp_notifications', filter: `agent_id=eq.${agentId}` },
        () => {
          setRefreshTick(n => n + 1);
          loadRef.current().catch(() => setLoading(false));
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [agentId]);

  // Notifikasi "Polis Diterbitkan" membuka order-nya langsung, sekali per tautan.
  // Data diambil ulang supaya status Terbit dan tautan e-polis sudah terbaru,
  // walau daftar di layar dimuat sebelum insurer mengunggah polis.
  const [openedFocusId, setOpenedFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusOrderId || focusOrderId === openedFocusId) return;
    setOpenedFocusId(focusOrderId);
    let cancelled = false;
    load()
      .then(list => {
        if (cancelled) return;
        const match = list.find(o => o.id === focusOrderId);
        if (match) setSelected(match);
      })
      .catch(() => setLoading(false));
    return () => { cancelled = true; };
  }, [focusOrderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const filterOptions: Array<AgTabOption<OrderFilter>> = useMemo(() => [
    { id: 'ALL',          label: t('All', 'Semua'),            count: orders.length },
    { id: 'SUBMITTED',    label: t('Pending', 'Menunggu'),     count: orders.filter(o => o.status === 'SUBMITTED').length },
    { id: 'UNDER_REVIEW', label: t('Review', 'Review'),        count: orders.filter(o => o.status === 'UNDER_REVIEW').length },
    { id: 'APPROVED',     label: t('Approved', 'Disetujui'),   count: orders.filter(o => o.status === 'APPROVED').length },
    { id: 'ISSUED',       label: t('Issued', 'Terbit'),        count: orders.filter(o => o.status === 'ISSUED').length },
    { id: 'REJECTED',     label: t('Rejected', 'Ditolak'),     count: orders.filter(o => o.status === 'REJECTED').length },
    { id: 'CANCELLED',    label: t('Cancelled', 'Dibatalkan'), count: orders.filter(o => o.status === 'CANCELLED').length },
  ], [orders, lang]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      if (filter !== 'ALL' && o.status !== filter) return false;
      if (!q) return true;
      return (
        (o.client_name ?? '').toLowerCase().includes(q) ||
        (o.order_number ?? '').toLowerCase().includes(q) ||
        (o.policy_number ?? '').toLowerCase().includes(q) ||
        (o.vehicle_details?.make ?? '').toLowerCase().includes(q) ||
        (o.vehicle_details?.model ?? '').toLowerCase().includes(q) ||
        (o.vehicle_details?.plate ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  const outstandingSummary = useMemo(() => {
    let totalAmount = 0;
    let count = 0;
    let overdueCount = 0;
    let nearestDue: string | null = null;
    for (const o of orders) {
      if (o.status !== 'ISSUED') continue;
      const b = agentBilling(o, payments[o.id]);
      if (b.isPayable && b.amountDue > 0) {
        totalAmount += b.amountDue;
        count++;
        if (b.isOverdue) overdueCount++;
        if (b.dueAt && (!nearestDue || b.dueAt < nearestDue)) nearestDue = b.dueAt;
      }
    }
    return { totalAmount, count, overdueCount, nearestDue };
  }, [orders, payments]);

  return (
    <div className="font-sora">
      <AgentArtKeyframes />
      {/* Hero banner */}
      <AgentHero
        title={t('Policies & Orders', 'Polis & Order')}
        subtitle={t('Track every submission from quote to issued policy.', 'Pantau setiap pengajuan dari penawaran sampai polis terbit.')}
        art={<AgArt name="hero-policy" width={150} className="ag-herocard__art" />}
        tone="forest"
        className="mb-5"
      />

      {/* Premi polis terbit yang belum tercatat lunas */}
      {!loading && outstandingSummary.count > 0 && (
        <div className={`mb-4 rounded-2xl border p-4 flex items-start gap-3 ${
          outstandingSummary.overdueCount > 0
            ? 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10'
            : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'
        }`}>
          <AlertTriangle
            size={18}
            className={`shrink-0 mt-0.5 ${
              outstandingSummary.overdueCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          />
          <div className="flex-1 min-w-0">
            <p className={`text-xs font-bold ${
              outstandingSummary.overdueCount > 0
                ? 'text-rose-900 dark:text-rose-200'
                : 'text-amber-900 dark:text-amber-200'
            }`}>
              {t('Unpaid premium on issued policies', 'Premi polis terbit yang belum dibayar')}
            </p>
            <p className={`text-sm font-bold tabular-nums mt-0.5 ${
              outstandingSummary.overdueCount > 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-amber-800 dark:text-amber-200'
            }`}>
              {formatIDR(outstandingSummary.totalAmount)} · {outstandingSummary.count} {t('policy(ies)', 'polis')}
              {outstandingSummary.overdueCount > 0 && (
                <span className="ml-1.5 text-xs font-bold">
                  ({outstandingSummary.overdueCount} {t('overdue', 'lewat jatuh tempo')})
                </span>
              )}
            </p>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
              {outstandingSummary.nearestDue && (
                <>{t('Nearest due date', 'Jatuh tempo terdekat')} {formatShortIdDate(outstandingSummary.nearestDue)}. </>
              )}
              {onlinePayment
                ? t('Open the policy to send its payment link.', 'Buka polisnya untuk mengirim tautan bayar.')
                : OFFICIAL_INSTRUCTIONS.agent}
            </p>
          </div>
        </div>
      )}

      {/* Muat ulang gagal, tetapi daftar sebelumnya masih ada */}
      {!loading && loadFailed && orders.length > 0 && (
        <p role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {t('Latest orders could not be loaded. This list may be out of date.', 'Order terbaru gagal dimuat. Daftar ini mungkin belum yang terakhir.')}
        </p>
      )}

      {/* Search + Refresh */}
      <div className="flex items-center gap-2 mb-4">
        <AgSearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('Search client, order no., or plate…', 'Cari klien, no. order, atau plat…')}
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => { load().catch(() => setLoading(false)); }}
          aria-label={t('Refresh orders', 'Muat ulang order')}
          className="ag-iconbtn ag-press shrink-0"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
        </button>
      </div>

      {/* Animated Filter row */}
      <AgSegmentedTabs
        options={filterOptions}
        value={filter}
        onChange={setFilter}
        layoutId="ag-order-filter"
        className="mb-4"
      />

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-9 h-9 rounded-full border-4 border-brand-500/20 border-t-brand-500 animate-spin motion-reduce:animate-none" />
        </div>
      ) : loadFailed && orders.length === 0 ? (
        <EmptyState
          pose="oops"
          title={t('Orders could not be loaded', 'Order gagal dimuat')}
          description={t('Your orders are safe. Check your connection, then try again.', 'Order kamu tetap aman. Periksa koneksi internet, lalu coba lagi.')}
          action={(
            <button type="button" onClick={() => { load().catch(() => setLoading(false)); }} className="ag-btn ag-btn--primary ag-btn--sm ag-press">
              {t('Try again', 'Coba lagi')}
            </button>
          )}
        />
      ) : visible.length === 0 && orders.length > 0 && !search ? (
        <AgentEmpty
          art={<AgArt name="hero-policy" width={136} className="ag-empty-art" />}
          title={t('No orders with this status', 'Tidak ada order dengan status ini')}
          desc={t('Choose “All” to see every order.', 'Pilih “Semua” untuk melihat semua order.')}
        />
      ) : visible.length === 0 ? (
        <AgentEmpty
          art={<AgArt name="hero-policy" width={136} className="ag-empty-art" />}
          title={search ? t('No matching orders', 'Order tidak ditemukan') : t('No orders yet', 'Belum ada order')}
          desc={search
            ? t('Try another client name, order number, or plate.', 'Coba kata kunci nama klien, nomor order, atau plat lain.')
            : t('Create a quote and submit it to see it tracked here.', 'Buat penawaran dan ajukan untuk melihat statusnya di sini.')}
        />
      ) : (
        <div className="space-y-3">
          {visible.map(order => {
            const meta = orderStatusView(order.status);
            const vehicleIconId = order.vehicle_type === 'MOTORCYCLE' ? 'product' : 'car_protection';
            return (
              <button
                key={order.id}
                type="button"
                onClick={() => setSelected(order)}
                className="ag-press w-full text-left bg-white dark:bg-white/5 border border-slate-100 dark:border-white/10 rounded-[20px] p-4 flex items-start gap-3 shadow-sm"
              >
                <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center flex-shrink-0">
                  <ModuleIcon id={vehicleIconId} size={30} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="font-bold text-sm truncate">{order.client_name}</p>
                    <ChevronRight size={13} className="text-slate-400 flex-shrink-0" />
                  </div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 truncate">
                    {order.order_number} · {order.vehicle_details?.make} {order.vehicle_details?.model}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-2xs font-bold px-2.5 py-0.5 rounded-full ${meta.color}`}>
                      <meta.Icon size={10} />
                      {lang === Language.EN ? meta.en : meta.id}
                    </span>
                    <span className="ag-num text-xs font-bold text-slate-900 dark:text-white">{formatIDR(order.total_premium)}</span>
                    {(() => {
                      const b = agentBilling(order, payments[order.id]);
                      if (!b.isPaid && (!b.isPayable || order.status !== 'ISSUED')) return null;
                      if (b.isPaid) return (
                        <span className="text-2xs font-bold text-brand-700 dark:text-emerald-400 flex items-center gap-0.5">
                          <CheckCircle size={10} /> {t('Paid', 'Lunas')}
                        </span>
                      );
                      if (b.isOverdue) return (
                        <span className="text-2xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-0.5">
                          <AlertTriangle size={10} /> {b.label}
                        </span>
                      );
                      return (
                        <span className="text-2xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-0.5">
                          <CreditCard size={10} /> {b.label}
                        </span>
                      );
                    })()}
                    {order.policy_document_url && (
                      <span className="text-2xs font-bold text-brand-700 dark:text-brand-300 flex items-center gap-0.5">
                        <Download size={10} /> {t('Download', 'Unduh')}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {payError && (
        <div role="alert" className="mx-4 mt-4 mb-4 p-4 rounded-2xl bg-ds-amber-lt border border-ds-amber/30 flex items-start gap-3">
          <p className="text-xs text-ds-amber font-semibold leading-relaxed flex-1">{payError}</p>
          <button
            type="button"
            onClick={() => setPayError(null)}
            className="text-2xs font-bold text-ds-amber shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      <OrderSheet
        order={selected}
        lang={lang}
        onClose={() => setSelected(null)}
        payment={selected ? payments[selected.id] : undefined}
        onPay={() => { if (selected) void handlePay(selected); }}
        paying={selected ? payingOrderId === selected.id : false}
        refreshTick={refreshTick}
        onStale={() => { load().catch(() => setLoading(false)); }}
      />
    </div>
  );
};

export default AgentOrderStatus;
