// OperatorDashboard.tsx — Beranda tab, aligned with Admin Dashboard visual system.
import React, { useEffect, useState, useCallback } from 'react';
import { TrendingUp, Clock, Eye, RefreshCw, ChevronRight } from 'lucide-react';
import { Language } from '../../types';
import { SectionLabel } from '../shared/cards';
import { Button, EmptyState, SkeletonCard, useToast } from '../ui';
import { useT } from '../../src/i18n';
import { getQueueSummary, listPendingAgents, type QueueSummary, type OperatorAgent } from '../../services/operatorService';
import { listContactLeads } from '../../services/supabaseService';
import OperatorContactLeads from './OperatorContactLeads';
import { AgentArtKeyframes, SpotOrders } from '../agent/AgentArt';
import ModuleIcon from '../shared/ModuleIcon';
import {
  AdminCountUp, AdminFocusBar, AdminLiveDot,
  currentShift, shiftGreeting, triggerAdminRipple,
} from '../admin/dashboard/ui';

interface Props {
  operator: any;
  lang: Language;
  onNavigate: (tab: string) => void;
  onOpenNotifications?: () => void;
  refreshTick: number;
}

const OperatorDashboard: React.FC<Props> = ({ operator, lang, onNavigate, onOpenNotifications, refreshTick }) => {
  const t = useT(lang);
  void t; // i18n helper — strings will be translated incrementally
  const toast = useToast();
  const [summary, setSummary] = useState<QueueSummary | null>(null);
  const [pendingAgents, setPendingAgents] = useState<OperatorAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [newLeadCount, setNewLeadCount] = useState<number | null>(0);
  const [leadsOpen, setLeadsOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, agents, newLeads] = await Promise.all([
        getQueueSummary(),
        listPendingAgents(),
        listContactLeads('NEW').catch(() => null),
      ]);
      setSummary(sum);
      setPendingAgents(agents);
      setNewLeadCount(newLeads === null ? null : newLeads.length);
      setUpdatedAt(new Date());
    } catch (e: any) {
      console.error('OperatorDashboard load:', e);
      toast.error(`Gagal memuat dashboard: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load, refreshTick]);

  if (loading && !summary) {
    return (
      <div className="px-5 pt-5 space-y-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  // Gagal bukan "antrean bersih": tanpa ringkasan tidak ada angka yang boleh tampil.
  if (!summary) {
    return (
      <div className="px-5 pt-5">
        <EmptyState
          pose="oops"
          title="Antrean gagal dimuat"
          description="Jumlah pengajuan yang menunggu belum diketahui. Periksa koneksi internet, lalu coba lagi."
          action={<Button variant="primary" onClick={() => void load()}>Coba lagi</Button>}
        />
      </div>
    );
  }

  const pendingB2BBatches = summary?.pendingB2BBatches ?? 0;
  const pendingB2BSubmissions = summary?.pendingB2BSubmissions ?? 0;
  const pendingB2B = pendingB2BBatches + pendingB2BSubmissions;
  const totalPending =
    (summary?.pendingOrders ?? 0) +
    (summary?.pendingClaims ?? 0) +
    (summary?.pendingWithdrawals ?? 0) +
    (summary?.pendingAgents ?? 0) +
    pendingB2B;

  const greeting = shiftGreeting(currentShift(updatedAt ?? new Date()));
  const firstName = (operator?.name ?? 'Operator').split(' ')[0];
  const paidPayments = summary?.paidPayments ?? 0;
  const pendingPayments = summary?.pendingPayments ?? 0;
  const paymentTotal = paidPayments + pendingPayments;
  const healthPct = totalPending === 0
    ? 100
    : paymentTotal > 0
      ? Math.max(15, Math.min(95, Math.round((paidPayments / paymentTotal) * 100)))
      : Math.max(15, 100 - Math.min(80, totalPending * 5));
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - healthPct / 100);

  const queueCards = [
    { label: 'Polis menunggu',         value: summary?.pendingOrders ?? 0,      iconId: 'policy_orders', sub: 'menunggu konfirmasi', tab: 'orders' },
    { label: 'Klaim menunggu',         value: summary?.pendingClaims ?? 0,      iconId: 'claims_admin',  sub: 'butuh tinjauan',      tab: 'claims' },
    { label: 'Penarikan menunggu',     value: summary?.pendingWithdrawals ?? 0, iconId: 'withdrawals',   sub: 'tinjau / tolak',      tab: 'withdrawals' },
    { label: 'Agen Perlu Verifikasi', value: summary?.pendingAgents ?? 0,      iconId: 'agents',        sub: 'KYC & perjanjian',    tab: 'agents' },
  ];

  const quickActions = [
    { id: 'orders',      label: 'Review Polis', iconId: 'policy_orders', count: summary?.pendingOrders ?? 0,      onClick: () => onNavigate('orders') },
    { id: 'b2b',         label: 'Batch B2B',    iconId: 'documents',     count: pendingB2B,                       onClick: () => onNavigate('orders:b2b') },
    { id: 'claims',      label: 'Klaim',        iconId: 'claims_admin',  count: summary?.pendingClaims ?? 0,      onClick: () => onNavigate('claims') },
    { id: 'withdrawals', label: 'Penarikan',    iconId: 'withdrawals',   count: summary?.pendingWithdrawals ?? 0, onClick: () => onNavigate('withdrawals') },
    { id: 'agents',      label: 'Verifikasi',   iconId: 'agents',        count: summary?.pendingAgents ?? 0,      onClick: () => onNavigate('agents') },
    { id: 'leads',       label: 'Prospek',      iconId: 'notifications', count: newLeadCount ?? 0,                     onClick: () => setLeadsOpen(true) },
  ];

  return (
    <div className="sp-operator-dashboard px-5 pt-5 space-y-5 pb-4">
      <AgentArtKeyframes />

      {/* Urgent focus bar matching Admin Dashboard */}
      {totalPending > 0 && (
        <AdminFocusBar
          storageKey="sp_operator_focus_dismissed"
          message={`${totalPending} pengajuan aktif menunggu tinjauan Anda (${summary?.pendingOrders ?? 0} polis, ${pendingB2B} B2B, ${summary?.pendingClaims ?? 0} klaim, ${summary?.pendingAgents ?? 0} agen).`}
          actionLabel={pendingB2B > 0 && (summary?.pendingOrders ?? 0) === 0 ? 'Buka B2B' : 'Buka polis'}
          onAction={() => onNavigate(pendingB2B > 0 && (summary?.pendingOrders ?? 0) === 0 ? 'orders:b2b' : 'orders')}
        />
      )}

      {/* AVG-style Polished White Command Center Hero */}
      <section
        className="sp-operator-hero relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 dark:border-emerald-900/60 p-6 text-slate-900 dark:text-white shadow-ds-sm"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(180deg, #ffffff 0%, #f8fcfa 100%))' }}
      >
        <div aria-hidden className="absolute -right-16 -top-20 h-60 w-60 rounded-full border border-emerald-500/15 dark:border-white/10 pointer-events-none" />
        <div aria-hidden className="absolute -right-28 top-10 h-64 w-64 rounded-full border border-emerald-500/10 dark:border-white/5 pointer-events-none" />
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 dark:bg-ds-admin-lime" />
              <p className="text-2xs font-black uppercase tracking-[0.22em] text-emerald-700 dark:text-ds-admin-lime">
                {greeting}, {firstName} · Ops Command
              </p>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-white/85 mt-2 leading-relaxed max-w-md">
              {totalPending > 0
                ? `Ada ${totalPending} antrean aktif menunggu aksi Anda lintas Polis, B2B, Klaim, & Agen.`
                : 'Semua antrean bersih hari ini. Tidak ada pengajuan pending saat ini.'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-3 shrink-0">
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); void load(); }}
              aria-label="Muat ulang dashboard"
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/20 bg-slate-100/90 dark:bg-white/10 text-slate-700 dark:text-white backdrop-blur-sm hover:border-emerald-400/60"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <div className="hidden sm:block -my-2">
              <SpotOrders size={64} />
            </div>
          </div>
        </div>

        {/* AVG Circular Queue Ring + Primary Metric + Pill CTA */}
        <div className="relative z-10 mt-4 pt-4 border-t border-slate-200/80 dark:border-white/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative h-16 w-16 shrink-0 flex items-center justify-center" aria-label={`Kesehatan operasional ${healthPct}%`}>
              <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  className="text-slate-200 dark:text-white/15"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#00C46C"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <span className="absolute text-xs font-black tabular-nums text-slate-900 dark:text-white">
                {healthPct}%
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-white/70">Total Antrean Aktif</p>
              <p className="mt-0.5 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums leading-none text-slate-900 dark:text-white">
                <AdminCountUp value={totalPending} />
              </p>
              <p className="mt-1 text-2xs font-medium text-slate-500 dark:text-white/70">
                Tersinkron realtime dengan Admin, Insurer &amp; B2B
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              triggerAdminRipple(e);
              onNavigate(pendingB2B > 0 && (summary?.pendingOrders ?? 0) === 0 ? 'orders:b2b' : 'orders');
            }}
            className="sp-hero-cta adm-ripple adm-press inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-[opacity,transform]"
          >
            <span>{totalPending > 0 ? 'Proses Antrean Sekarang' : 'Buka Daftar Polis'}</span>
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 mt-4 pt-3.5 border-t border-slate-200/80 dark:border-white/15">
          <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-white/10 border border-emerald-200 dark:border-white/15 text-emerald-800 dark:text-white px-2.5 py-1 rounded-full text-2xs font-semibold tabular-nums">
            <TrendingUp size={11} className="text-emerald-600 dark:text-ds-admin-lime" />
            {paidPayments} pembayaran lunas
          </span>
          <span className="inline-flex items-center gap-1.5 bg-amber-50 dark:bg-white/10 border border-amber-200 dark:border-white/15 text-amber-800 dark:text-white px-2.5 py-1 rounded-full text-2xs font-semibold tabular-nums">
            <Clock size={11} className="text-amber-600 dark:text-amber-300" />
            {pendingPayments} bayar pending
          </span>
          {pendingB2B > 0 && (
            <span className="inline-flex items-center gap-1.5 bg-neutral-100 dark:bg-white/10 border border-neutral-200 dark:border-white/15 text-neutral-800 dark:text-white px-2.5 py-1 rounded-full text-2xs font-semibold tabular-nums">
              {pendingB2B} antrean B2B
            </span>
          )}
          <span className="ml-auto">
            <AdminLiveDot updatedAt={updatedAt} />
          </span>
        </div>
      </section>

      {/* Executive Quick-Action Launch Strip — includes Batch B2B */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="navigation" aria-label="Aksi cepat operator">
        {quickActions.map(act => (
          <button
            key={act.id}
            type="button"
            onClick={(e) => { triggerAdminRipple(e); act.onClick(); }}
            className="adm-ripple adm-press flex-shrink-0 inline-flex items-center gap-2 rounded-2xl border border-ds-border bg-ds-card px-3.5 py-2 text-xs font-semibold text-ds-ink shadow-ds-sm hover:border-emerald-500/50 hover:bg-ds-card2"
          >
            <ModuleIcon id={act.iconId} size={20} />
            <span>{act.label}</span>
            {act.count > 0 && (
              <span className="rounded-full bg-amber-400/90 px-1.5 py-0.5 text-2xs font-bold text-emerald-950 leading-none tabular-nums">
                {act.count > 99 ? '99+' : act.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Queue cards — crisp Polished White 2x2 / 4-col surface */}
      <div>
        <SectionLabel>Antrian Konfirmasi</SectionLabel>
        <div className="sp-stagger-cards grid grid-cols-2 gap-3 sm:grid-cols-4">
          {queueCards.map(c => (
            <button
              key={c.label}
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate(c.tab); }}
              className="sp-operator-queue-card adm-ripple adm-press group text-left p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-emerald-500/40 transition-[transform,box-shadow,border-color] duration-200"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <ModuleIcon id={c.iconId} size={30} />
                </span>
                <ChevronRight size={13} className="text-ds-ink3 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[opacity,transform]" />
              </div>
              <p className="mt-3 text-xs font-semibold text-ds-ink3 leading-tight">{c.label}</p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-ds-ink tabular-nums">
                <AdminCountUp value={c.value} />
              </p>
              <p className="mt-0.5 text-2xs font-medium text-ds-ink3">{c.sub}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Cross-Portal B2B & Korporat Queue Card — bridges B2B Portal ↔ Operator ↔ Insurer */}
      <div>
        <SectionLabel>Antrean Korporat &amp; Batch B2B</SectionLabel>
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('orders:b2b'); }}
          className="adm-ripple adm-press group w-full p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md flex items-center gap-3 text-left transition-[border-color,box-shadow]"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
            <ModuleIcon id="documents" size={28} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ds-ink">
              {pendingB2B > 0
                ? `${pendingB2BBatches} batch massal · ${pendingB2BSubmissions} pengajuan korporat`
                : 'Semua batch B2B & pengajuan korporat terkelola'}
            </p>
            <p className="text-2xs text-ds-ink3">
              Tugaskan penanggung (Insurer) untuk batch B2B langsung dari tab Polis
            </p>
          </div>
          {pendingB2B > 0 ? (
            <span className="shrink-0 text-2xs font-bold bg-amber-400/90 text-emerald-950 px-2.5 py-0.5 rounded-full tabular-nums">
              {pendingB2B}
            </span>
          ) : (
            <ChevronRight size={14} className="text-ds-ink3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          )}
        </button>
      </div>

      {/* Prospek dari situs + Notifikasi Belum Dibaca */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <SectionLabel>Prospek Masuk</SectionLabel>
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); setLeadsOpen(true); }}
            className="adm-ripple adm-press group w-full p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md flex items-center gap-3 text-left transition-[border-color,box-shadow]"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
              <ModuleIcon id="notifications" size={28} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">
                {newLeadCount === null ? 'Prospek gagal dimuat' : newLeadCount > 0 ? `${newLeadCount} prospek baru menunggu` : 'Tidak ada prospek baru'}
              </p>
              <p className="text-2xs text-ds-ink3">Dari formulir kontak myinsurepath.com</p>
            </div>
            {newLeadCount ? (
              <span className="shrink-0 text-2xs font-bold bg-amber-400/90 text-emerald-950 px-2.5 py-0.5 rounded-full tabular-nums">
                {newLeadCount}
              </span>
            ) : (
              <ChevronRight size={14} className="text-ds-ink3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            )}
          </button>
        </div>

        <div>
          <SectionLabel
            action={onOpenNotifications ? { label: 'Buka panel', onClick: onOpenNotifications } : undefined}
          >
            Notifikasi Belum Dibaca
          </SectionLabel>
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onOpenNotifications?.(); }}
            aria-label={`Notifikasi belum dibaca (${summary?.unreadNotifications ?? 0}) — buka panel`}
            className="adm-ripple adm-press group w-full p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md flex items-center gap-3 text-left transition-[border-color,box-shadow]"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
              <ModuleIcon id="notifications" size={28} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">{summary?.unreadNotifications ?? 0} notifikasi belum dibaca</p>
              <p className="text-2xs text-ds-ink3">Buka pusat notifikasi operator</p>
            </div>
            <ChevronRight size={14} className="text-ds-ink3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>

      {/* Pending agent verifications */}
      {pendingAgents.length > 0 && (
        <section className="rounded-3xl border border-ds-border bg-ds-card p-5 shadow-ds-sm">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-ds-ink">Agen Menunggu Verifikasi</h2>
              <p className="text-2xs text-ds-ink3">{pendingAgents.length} mitra menunggu peninjauan KYC</p>
            </div>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate('agents'); }}
              className="adm-ripple adm-press rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
            >
              Lihat semua
            </button>
          </div>
          <div className="space-y-2">
            {pendingAgents.slice(0, 5).map(a => (
              <button
                key={a.id}
                type="button"
                onClick={(e) => { triggerAdminRipple(e); onNavigate('agents'); }}
                className="adm-ripple adm-press w-full p-3 rounded-2xl border border-transparent hover:border-ds-border hover:bg-ds-card2 flex items-center gap-3 text-left transition-[background-color,border-color]"
              >
                <div className="w-10 h-10 rounded-full bg-ds-admin-lime-tint flex items-center justify-center font-bold text-ds-admin-forest overflow-hidden shrink-0">
                  {a.profile_photo_url ? (
                    <img loading="lazy" src={a.profile_photo_url} alt={a.name} className="w-full h-full object-cover" />
                  ) : (
                    (a.name?.charAt(0)?.toUpperCase() ?? '?')
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ds-ink truncate">{a.name}</p>
                  <p className="text-xs text-ds-ink3 truncate">{a.email} · {a.phone ?? '-'}</p>
                  <p className="text-2xs font-medium text-ds-ink3 font-mono mt-0.5">{a.agent_code ?? 'SP-AGT-???'}</p>
                </div>
                <Eye size={14} className="text-ds-ink3 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      <OperatorContactLeads open={leadsOpen} onClose={() => { setLeadsOpen(false); load(); }} />
    </div>
  );
};

export default OperatorDashboard;
