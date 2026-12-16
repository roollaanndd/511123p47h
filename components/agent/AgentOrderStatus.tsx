import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle, CircleHelp, Download, ChevronRight, RefreshCw, CreditCard, Loader2, ExternalLink, Copy, Check, AlertTriangle, Calendar } from 'lucide-react';
import { getStatusMeta } from '../../lib/statusMeta';
import { Language } from '../../types';
import {
  getAgentOrders, getPaymentsByOrderIds,
  type SpPolicyOrder, type SpPayment,
} from '../../services/supabaseService';
import { createPaymentInvoice } from '../../services/paymentService';
import { resolveDocumentUrl } from '../../services/supabaseService';
import { safeAgentUrl } from '../../services/agentSecurity';
import { computeOrderBillingState, formatShortIdDate } from '../../services/billingCycle';
import { formatIDR } from '../car-wizard/WizardUI';
import { SecureDocLink } from '../shared/SecureDoc';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import type { SurveyScore } from '../../services/surveyPhotoVerification';
import { AgentArtKeyframes, AgentHero, AgentEmpty } from './AgentArt';
import { AgArt } from './ui/art';
import { AgBottomSheet, AgSearchInput, AgSegmentedTabs, type AgTabOption } from './ui/kit';
import ModuleIcon from '../shared/ModuleIcon';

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

const LIFECYCLE_STEPS = [
  { key: 'SUBMITTED',    en: 'Submitted', id: 'Diajukan' },
  { key: 'UNDER_REVIEW', en: 'Review',    id: 'Review' },
  { key: 'APPROVED',     en: 'Approved',  id: 'Disetujui' },
  { key: 'ISSUED',       en: 'Issued',    id: 'Terbit' },
] as const;

function lifecycleStepIndex(status: SpPolicyOrder['status']): number {
  const idx = LIFECYCLE_STEPS.findIndex(s => s.key === status);
  return idx >= 0 ? idx : -1;
}

// ── Detail Sheet ─────────────────────────────────────────────────────────────

const OrderSheet: React.FC<{
  order: SpPolicyOrder | null;
  lang: Language;
  onClose: () => void;
  payment?: SpPayment | null;
  onPay?: () => void;
  paying?: boolean;
}> = ({ order, lang, onClose, payment, onPay, paying }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const meta = order ? orderStatusView(order.status) : null;
  const v    = order?.vehicle_details ?? {};
  const stepIdx = order ? lifecycleStepIndex(order.status) : -1;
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

          {/* 4-stage visual lifecycle stepper */}
          {stepIdx >= 0 && (
            <div className="grid grid-cols-4 gap-1.5 p-3 rounded-2xl" style={{ background: 'var(--ag-surface2)' }}>
              {LIFECYCLE_STEPS.map((st, idx) => {
                const done = idx <= stepIdx;
                return (
                  <div key={st.key} className="flex flex-col items-center gap-1 text-center">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-2xs font-bold transition-colors ${
                        done ? 'bg-brand-500 text-white' : 'bg-black/10 dark:bg-white/10 text-ds-ink3'
                      }`}
                    >
                      {done ? <Check size={12} /> : idx + 1}
                    </div>
                    <span className={`text-2xs font-semibold truncate w-full ${done ? 'text-brand-700 dark:text-brand-300' : 'text-ds-ink3'}`}>
                      {lang === Language.EN ? st.en : st.id}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-1.5">
            {[
              [t('Client', 'Klien'), order.client_name],
              [t('Vehicle', 'Kendaraan'), `${v.make ?? ''} ${v.model ?? ''} ${v.year ?? ''}`.trim() || '-'],
              [t('Plate', 'Plat'), v.plate ?? '-'],
              [t('Coverage', 'Pertanggungan'), order.coverage_type],
              [t('Sum Insured', 'Harga Pertanggungan'), formatIDR(order.sum_insured)],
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

          {/* Payment & 30-Day Agent Billing section (visible across SUBMITTED, UNDER_REVIEW, APPROVED, ISSUED) */}
          {(() => {
            const billing = computeOrderBillingState(order, payment);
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
                    <CreditCard size={13} /> {t('Premium Billing (30-Day Term)', 'Tagihan Premi (Termin 30 Hari)')}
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
                    ✓ {t('Premium Paid', 'Premi Telah Dilunasi')}
                    {payment?.paid_at && ` · ${new Date(payment.paid_at).toLocaleDateString('id-ID')}`}
                  </p>
                ) : payment?.status === 'PENDING' && safeInvoiceHref ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                      {t('Invoice created — awaiting payment', 'Invoice aktif — menunggu pembayaran')}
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
                ) : (
                  <button
                    type="button"
                    onClick={onPay}
                    disabled={paying}
                    className="ag-press w-full flex items-center justify-center gap-2 h-12 bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-50 rounded-xl font-bold text-xs transition-colors"
                  >
                    {paying ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                    {paying ? t('Creating Invoice…', 'Membuat Invoice…') : t('Pay Premium Now', 'Bayar Tagihan Premi')}
                  </button>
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
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────

type OrderFilter = 'ALL' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ISSUED' | 'REJECTED' | 'CANCELLED';

const AgentOrderStatus: React.FC<Props> = ({ agentId, lang, focusOrderId = null }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [orders, setOrders] = useState<SpPolicyOrder[]>([]);
  const [loading, setLoading] = useState(true);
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
    const data = await getAgentOrders(agentId);
    setOrders(data);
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
    const result = await createPaymentInvoice({
      order_id: order.id,
      order_number: order.order_number ?? order.id,
      client_name: order.client_name,
      client_phone: order.client_phone ?? undefined,
      product_name: order.product_name,
      total_premium: order.total_premium,
    });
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
        'Klien belum ditagih dan polis belum aktif. Coba lagi sebentar; ' +
        'kalau tetap gagal, teruskan nomor pesanan ini ke tim SurePath.',
      );
    }
    setPayingOrderId(null);
  };

  useEffect(() => { load().catch(() => setLoading(false)); }, [agentId]);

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
    for (const o of orders) {
      if (o.status !== 'APPROVED' && o.status !== 'ISSUED') continue;
      const b = computeOrderBillingState(o, payments[o.id]);
      if (b.isPayable && b.amountDue > 0) {
        totalAmount += b.amountDue;
        count++;
        if (b.isOverdue) overdueCount++;
      }
    }
    return { totalAmount, count, overdueCount };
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

      {/* 30-Day Agent Outstanding Billing Banner */}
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
              {t('Outstanding Premium Billing (30-Day Term)', 'Tagihan Outstanding Agen (Termin 30 Hari)')}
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
              {t('Tap any approved/issued order below to pay before the 30-day due date.', 'Ketuk polis disetujui/terbit di bawah untuk melunasi sebelum jatuh tempo 30 hari sejak tanggal order.')}
            </p>
          </div>
        </div>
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
          onClick={load}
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
                      const b = computeOrderBillingState(order, payments[order.id]);
                      if (!b.isPaid && !b.isPayable) return null;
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
      />
    </div>
  );
};

export default AgentOrderStatus;
