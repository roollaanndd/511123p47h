// InsurerDecisionQueue.tsx — antrean keputusan underwriting dengan chip SLA (v2.48.0).
// Menampilkan pengajuan yang belum diputuskan insurer, yang paling lama
// menunggu di atas, supaya tim underwriting tahu mana yang harus disentuh dulu.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Clock } from 'lucide-react';
import type { InsurerOrder } from '../../services/insurerService';
import { maskAmount } from '../../services/opsInsurerSecurity';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import '../../src/styles/sp-portal-dna.css';

export type SlaTone = 'fresh' | 'watch' | 'late';

export interface SlaInfo {
  tone: SlaTone;
  label: string;
  ageMs: number;
}

const HOUR = 60 * 60 * 1000;
/** Batas SLA keputusan underwriting: 4 jam mulai dipantau, 24 jam terlambat. */
export const SLA_WATCH_MS = 4 * HOUR;
export const SLA_LATE_MS = 24 * HOUR;

function ageText(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${Math.max(1, minutes)} menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} jam`;
  return `${Math.floor(hours / 24)} hari`;
}

/** Hitung status SLA sebuah pengajuan dari waktu masuknya. */
export function slaInfo(createdAt: string, now: number = Date.now()): SlaInfo {
  const created = Date.parse(createdAt);
  const ageMs = Number.isFinite(created) ? Math.max(0, now - created) : 0;
  if (ageMs >= SLA_LATE_MS) return { tone: 'late', label: `Lewat 24 jam · ${ageText(ageMs)}`, ageMs };
  if (ageMs >= SLA_WATCH_MS) return { tone: 'watch', label: `Menunggu ${ageText(ageMs)}`, ageMs };
  return { tone: 'fresh', label: `Masuk ${ageText(ageMs)} lalu`, ageMs };
}

/** Pengajuan tanpa keputusan insurer, yang paling lama menunggu lebih dulu. */
export function pendingQueue(orders: InsurerOrder[], now: number = Date.now()) {
  return orders
    .filter(o => !o.insurer_decision)
    .map(o => ({ order: o, sla: slaInfo(o.created_at, now) }))
    .sort((a, b) => b.sla.ageMs - a.sla.ageMs);
}

const TONE_CLASS: Record<SlaTone, string> = {
  fresh: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  watch: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  late: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
};

const fmtIdr = (n: number | null) => (n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-');

interface Props {
  orders: InsurerOrder[];
  hideAmounts: boolean;
  onNavigate: (tab: string) => void;
  limit?: number;
}

const InsurerDecisionQueue: React.FC<Props> = ({ orders, hideAmounts, onNavigate, limit = 5 }) => {
  // Jam ikut berjalan supaya chip SLA berubah tanpa muat ulang.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const queue = useMemo(() => pendingQueue(orders, now), [orders, now]);
  const lateCount = queue.filter(q => q.sla.tone === 'late').length;
  const shown = queue.slice(0, limit);

  return (
    <section aria-labelledby="insurer-queue-title" className="space-y-3" data-testid="insurer-decision-queue">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="insurer-queue-title" className="text-base font-bold text-ds-ink">
            Antrean keputusan
          </h2>
          <p className="text-xs font-medium text-ds-ink3 mt-0.5">
            {queue.length === 0
              ? 'Tidak ada pengajuan yang menunggu keputusan Anda.'
              : lateCount > 0
                ? `${queue.length} menunggu, ${lateCount} sudah lewat 24 jam.`
                : `${queue.length} menunggu, semuanya masih dalam 24 jam.`}
          </p>
        </div>
        {queue.length > 0 && (
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onNavigate('orders:SUBMITTED'); }}
            className="adm-press shrink-0 text-xs font-semibold text-ds-admin-forest dark:text-emerald-400 inline-flex items-center gap-0.5 hover:underline"
          >
            Buka semua <ChevronRight size={13} />
          </button>
        )}
      </div>

      {shown.length > 0 && (
        <ol className="sp-glass-card rounded-2xl border border-ds-border bg-ds-card shadow-ds-sm overflow-hidden">
          {shown.map(({ order: o, sla }, i) => (
            <li key={o.id} className={i !== 0 ? 'border-t border-ds-border' : ''}>
              <button
                type="button"
                onClick={(e) => { triggerAdminRipple(e); onNavigate('orders:SUBMITTED'); }}
                className="adm-ripple adm-press w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-ds-card2/70 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ds-ink truncate">{o.client_name ?? 'Tanpa nama'}</p>
                  <p className="text-xs font-medium text-ds-ink3 truncate">
                    {o.order_number ?? o.id.slice(0, 8)} · {o.product_name ?? 'Produk'}
                  </p>
                  <p className="text-xs font-semibold text-ds-ink2 mt-0.5 tabular-nums">
                    {maskAmount(fmtIdr(o.total_premium ?? null), hideAmounts)}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_CLASS[sla.tone]}`}
                  data-sla={sla.tone}
                >
                  <Clock size={12} aria-hidden /> {sla.label}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export default InsurerDecisionQueue;
