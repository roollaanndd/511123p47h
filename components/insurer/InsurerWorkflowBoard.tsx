// InsurerWorkflowBoard.tsx — papan alur kerja penanggung di beranda Portal Insurer.
//
// Empat tahap yang sama dengan yang dilihat admin, agen, dan nasabah:
//   Menunggu keputusan → Disetujui (perlu e-polis) → Terbit.
// Semua data di sini adalah data underwriting. Dari sisi pengaju, penanggung
// hanya melihat kode agen (atau "Langsung"); tidak ada nama atau kontak agen.
import React, { useMemo } from 'react';
import { Clock, FileUp, ShieldCheck, ChevronRight, AlertTriangle, MessageCircleQuestion } from 'lucide-react';
import type { InsurerOrder } from '../../services/insurerService';
import { summarizeWorkflow, ageLabel, type SlaLevel } from '../../services/insurerWorkflow';
import { maskAmount } from '../../services/opsInsurerSecurity';
import AgentCodeChip from './AgentCodeChip';

interface Props {
  orders: InsurerOrder[];
  hideAmounts: boolean;
  onNavigate: (tab: string) => void;
}

const fmtIdr = (n: number | null) => (n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-');

const SLA_STYLE: Record<SlaLevel, string> = {
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  warn: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  late: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
};

const InsurerWorkflowBoard: React.FC<Props> = ({ orders, hideAmounts, onNavigate }) => {
  const wf = useMemo(() => summarizeWorkflow(orders), [orders]);

  const steps = [
    { id: 'decision', label: 'Menunggu keputusan', value: wf.counts.DECISION, Icon: Clock, tab: 'orders:SUBMITTED', tone: 'text-amber-600' },
    { id: 'info', label: 'Menunggu info nasabah', value: wf.counts.INFO, Icon: MessageCircleQuestion, tab: 'orders:UNDER_REVIEW', tone: 'text-lime-700' },
    { id: 'epolicy', label: 'Perlu unggah e-polis', value: wf.counts.EPOLICY, Icon: FileUp, tab: 'orders:APPROVED', tone: 'text-emerald-700' },
    { id: 'issued', label: 'Polis terbit', value: wf.counts.ISSUED, Icon: ShieldCheck, tab: 'orders:ISSUED', tone: 'text-emerald-700' },
  ];

  const renderQueue = (
    title: string,
    emptyText: string,
    rows: typeof wf.decisionQueue,
    tab: string,
    cta: string,
    ageHint: string,
  ) => (
    <div className="rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm overflow-hidden" data-testid={`queue-${tab}`}>
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-ink3">{title}</p>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate(tab)}
            className="adm-press text-xs font-bold text-ds-admin-forest dark:text-emerald-400 inline-flex items-center gap-0.5 hover:underline"
          >
            {cta} <ChevronRight size={13} />
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="px-4 pb-4 text-xs text-ds-ink3">{emptyText}</p>
      ) : (
        rows.slice(0, 5).map(({ order, hours, level }, i) => (
          <button
            key={order.id}
            type="button"
            onClick={() => onNavigate(tab)}
            className={`adm-press w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-ds-card2/70 transition-colors ${i !== 0 ? 'border-t border-ds-border' : ''}`}
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink truncate">{order.client_name}</p>
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-2xs font-mono text-ds-ink3 truncate">{order.order_number} · {order.product_name}</p>
                <AgentCodeChip order={order} className="shrink-0" />
              </div>
              <p className="text-2xs font-semibold text-ds-ink2 mt-0.5 tabular-nums">{maskAmount(fmtIdr(order.total_premium), hideAmounts)}</p>
            </div>
            <span className={`shrink-0 inline-flex items-center gap-1 text-2xs font-black px-2.5 py-1 rounded-full ${SLA_STYLE[level]}`} title={ageHint}>
              {level === 'late' && <AlertTriangle size={11} />}
              {ageLabel(hours)}
            </span>
          </button>
        ))
      )}
    </div>
  );

  return (
    <section className="space-y-3" aria-label="Alur kerja pengajuan">
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-ink3">Alur Kerja Pengajuan</p>
        {wf.lateCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-2xs font-black text-rose-700 dark:text-rose-300">
            <AlertTriangle size={11} /> {wf.lateCount} melewati 3 hari
          </span>
        )}
      </div>

      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map(({ id, label, value, Icon, tab, tone }, idx) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onNavigate(tab)}
              className="adm-press w-full text-left p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-black text-ds-ink3 tabular-nums">Tahap {idx + 1}</span>
                <Icon size={15} className={tone} aria-hidden />
              </div>
              <p className="mt-2 text-3xl leading-none font-black tracking-tight text-ds-ink tabular-nums">{value}</p>
              <p className="mt-1.5 text-2xs font-semibold text-ds-ink3">{label}</p>
            </button>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {renderQueue(
          'Perlu keputusan Anda',
          'Tidak ada pengajuan yang menunggu keputusan. Kerja bagus!',
          wf.decisionQueue, 'orders:SUBMITTED', 'Tinjau semua', 'Umur pengajuan sejak masuk',
        )}
        {renderQueue(
          'Perlu unggah e-polis',
          'Semua pengajuan yang disetujui sudah diterbitkan e-polisnya.',
          wf.epolicyQueue, 'orders:APPROVED', 'Unggah e-polis', 'Sudah disetujui sejak',
        )}
      </div>
      <p className="text-2xs text-ds-ink3 leading-relaxed">
        Setelah e-polis diunggah, dokumen langsung tersedia untuk nasabah, agen, dan tim SurePath, dan mereka otomatis menerima pemberitahuan.
      </p>
    </section>
  );
};

export default InsurerWorkflowBoard;
