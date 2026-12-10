// Primitif visual bersama untuk dashboard workspace admin (v2.17.0).
//
// Command Center (CommandDashboard) mendapat bahasa visual "Terrace" di
// v2.16.0: satu pita hutan sebagai titik fokus, strip metrik dengan ubin ikon
// bernada, dan kartu putih tenang. Enam workspace lain (Keuangan, Penagihan,
// Dukungan, Onboarding, Marketing, Insurer) dulu masing-masing punya hero gelap
// dengan warna sendiri (cokelat, sian, oranye, ungu), kartu KPI kapital, dan
// judul panel font-black — sekarang semuanya memakai primitif di file ini
// supaya satu perubahan gaya cukup di satu tempat.
//
// Kelas `.dt-*` berasal dari src/styles/dash-terrace.css (diimpor AdminPortal).
// Admin terang-saja (design.md §4), jadi tidak ada varian dark di sini.
import React from 'react';
import { RefreshCw, type LucideIcon } from 'lucide-react';
import { getStatusMeta } from '../../../../lib/statusMeta';

export type WorkspaceTone = 'forest' | 'leaf' | 'sun' | 'clay' | 'jade' | 'plum' | 'slate';

/** Kelas kartu putih yang sama dengan CommandDashboard. */
export const WS_CARD = 'rounded-[14px] border border-[#EAEAEA] bg-white shadow-[0_1px_2px_rgba(16,24,16,0.04)]';

/** Tombol baris: sekunder (garis) dan utama (hutan). Tinggi 32 px, huruf biasa. */
export const WS_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3 text-[12.5px] font-semibold text-neutral-700 transition-colors hover:border-neutral-300 active:scale-[0.97] disabled:opacity-50';
export const WS_BTN_PRIMARY =
  'inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#187038] px-3 text-[12.5px] font-semibold !text-white transition-colors hover:bg-[#135A2D] active:scale-[0.97] disabled:opacity-50';

// ── Pita hutan ───────────────────────────────────────────────────────────────

export interface BandStat {
  label: string;
  value: React.ReactNode;
}

export const WorkspaceBand: React.FC<{
  eyebrow: string;
  title: string;
  sub: string;
  /** Maksimal dua angka kunci di panel kaca kanan. */
  stats?: BandStat[];
}> = ({ eyebrow, title, sub, stats }) => (
  <section className="dt-band p-5 sm:p-7">
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div className="min-w-0">
        <span className="dt-band__eyebrow">
          <span className="dt-band__dot" aria-hidden />
          {eyebrow}
        </span>
        <h2 className="dt-band__title mt-4">{title}</h2>
        <p className="dt-band__sub mt-2">{sub}</p>
      </div>
      {stats && stats.length > 0 && (
        <dl className="grid min-w-0 grid-cols-2 divide-x divide-white/15 rounded-2xl border border-white/15 bg-white/[0.07] py-3.5 backdrop-blur-sm lg:min-w-[320px]">
          {stats.slice(0, 2).map(s => (
            <div key={s.label} className="min-w-0 px-4">
              <dt className="text-[12.5px] font-medium leading-snug text-[#E9F6DD]/80">{s.label}</dt>
              <dd className="dt-num mt-1 text-[24px] font-bold leading-none text-white">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  </section>
);

// ── Strip metrik bernada ─────────────────────────────────────────────────────

export interface WorkspaceMetric {
  label: string;
  value: React.ReactNode;
  sub: string;
  tone: WorkspaceTone;
  Icon: LucideIcon;
  /** Butuh tindakan: latar nada + angka berwarna (pola CommandDashboard). */
  urgent?: boolean;
}

export const WorkspaceMetricStrip: React.FC<{ metrics: WorkspaceMetric[]; loading?: boolean }> = ({ metrics, loading }) => (
  <section className={`${WS_CARD} grid grid-cols-2 overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-[#EFEFEF] [&>*]:min-w-0`}>
    {metrics.map((m, i) => {
      const tone = `dt-tone-${m.tone}`;
      return (
        <div
          key={m.label}
          className={`${tone} px-4 py-4 sm:px-5 ${i >= 2 ? 'border-t border-[#EFEFEF] lg:border-t-0' : ''} ${i % 2 === 1 ? 'border-l border-[#EFEFEF] lg:border-l-0' : ''}`}
          style={m.urgent ? { background: 'var(--dt-tint)' } : undefined}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-medium leading-snug text-neutral-600">{m.label}</p>
            <span className={`${tone} dt-tile !h-8 !w-8 !rounded-[10px]`}>
              <m.Icon size={15} strokeWidth={2.2} aria-hidden />
            </span>
          </div>
          <p
            className="dt-num mt-2 text-[24px] sm:text-[26px] font-bold leading-none text-[#161616]"
            style={m.urgent ? { color: 'var(--dt-ink)' } : undefined}
          >
            {loading ? <span className="inline-block h-6 w-14 animate-pulse rounded-md bg-[#F0F0F0] align-middle" /> : m.value}
          </p>
          <p className="mt-1.5 truncate text-[12.5px] text-neutral-500">{m.sub}</p>
        </div>
      );
    })}
  </section>
);

// ── Panel ────────────────────────────────────────────────────────────────────

export const WorkspacePanel: React.FC<{
  title: string;
  sub?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, sub, action, className = '', children }) => (
  <section className={`${WS_CARD} ${className}`}>
    <div className="flex items-start justify-between gap-3 border-b border-[#F0F0F0] px-5 py-4">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#161616]">{title}</h3>
        {sub && <p className="mt-0.5 text-[13px] text-neutral-500">{sub}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

/** Lencana hitungan kecil di kanan kepala panel. */
export const PanelCount: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="flex-shrink-0 rounded-md bg-[#F4F4F4] px-2 py-0.5 text-[12px] font-medium tabular-nums text-neutral-600">{children}</span>
);

/** Status dalam kalimat biasa (label dari lib/statusMeta), bukan kapital ber-tracking. */
// Status di luar lib/statusMeta (penarikan, pengajuan B2B) dulu tampil mentah
// sebagai "IN_REVIEW"/"PENDING". Label cadangan di sini, sisanya dirapikan.
const STATUS_FALLBACK: Record<string, string> = {
  PENDING: 'Menunggu',
  PENDING_PAYMENT: 'Menunggu pembayaran',
  AWAITING_PAYMENT: 'Menunggu pembayaran',
  UNPAID: 'Belum dibayar',
  NEW: 'Baru',
  IN_REVIEW: 'Ditinjau',
  CONTACTED: 'Dihubungi',
  QUOTED: 'Ditawarkan',
};
export function statusLabel(status?: string | null): string {
  if (!status) return '—';
  const raw = String(status);
  const label = getStatusMeta(raw).label;
  if (label && label !== raw) return label;
  const key = raw.toUpperCase();
  if (STATUS_FALLBACK[key]) return STATUS_FALLBACK[key];
  const words = raw.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const StatusText: React.FC<{ status?: string | null }> = ({ status }) => (
  <span className="flex-shrink-0 rounded-md bg-[#F4F4F4] px-1.5 py-0.5 text-[11.5px] font-medium text-neutral-600">
    {statusLabel(status)}
  </span>
);

export const PanelEmpty: React.FC<{ Icon?: LucideIcon; title: string; hint?: string }> = ({ Icon, title, hint }) => (
  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
    {Icon && (
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF6EA] text-[#187038]">
        <Icon size={18} strokeWidth={1.9} aria-hidden />
      </span>
    )}
    <p className="mt-3 text-[14px] font-medium text-[#161616]">{title}</p>
    {hint && <p className="mt-0.5 text-[13px] text-neutral-500">{hint}</p>}
  </div>
);

// ── Aksi kepala halaman ──────────────────────────────────────────────────────

export const WorkspaceRefreshButton: React.FC<{ onClick: () => void; loading?: boolean }> = ({ onClick, loading }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading}
    className="flex h-9 items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3 text-[13px] font-medium text-neutral-700 transition-colors hover:border-neutral-300 active:scale-[0.97] disabled:cursor-wait"
  >
    <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
    <span className="hidden sm:inline">Muat ulang</span>
  </button>
);

/** Baris aksi cepat di panel samping (Keuangan, Insurer). */
export const WS_ACTION_ROW =
  'flex w-full items-center justify-between gap-3 rounded-xl border border-[#F0F0F0] bg-[#FAFAFA] px-4 py-3 text-left transition-colors hover:border-[#187038]/30 hover:bg-[#F4FBEF]';
