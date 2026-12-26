import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { getStatusMeta, type StatusMeta } from '../../lib/statusMeta';
import { ILLUSTRATION_MAP, type SpEmptyStateVariant } from '../shared/SpEmptyState';
import ModuleIcon from '../shared/ModuleIcon';
import '../../src/styles/meja.css';

// ─── Admin design-system primitives ──────────────────────────────────────────
//
// The admin CMS previously hand-rolled every KPI card, status badge, empty
// state and error banner per view (30+ copies with drifting paddings, radii
// and tone palettes). These primitives standardise that surface on the shared
// ds-* tokens. Sejak v2.95.0 tampilannya memakai kertas Meja kerja yang sama
// (src/styles/meja.css), supaya menu lama dan baru terlihat satu. They are intentionally dependency-free presentational
// components — no data fetching, no state — so any view can adopt them
// without coupling to a provider.

// ── KPI card ─────────────────────────────────────────────────────────────────

export type KpiTone = 'green' | 'amber' | 'blue' | 'rose' | 'violet' | 'lime';

/** Satu angka di atas kertas putih: namanya dulu, lalu angkanya, lalu artinya. */
export const AdminKpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  /** Exact untruncated value, shown on hover when the compact value is rounded. */
  exact?: string;
  sub?: string;
  /** SurePath illustrated icon (Icon Manager id). Preferred over `icon`. */
  iconId?: string;
  icon?: LucideIcon;
  /** Hanya 'rose' dan 'amber' mewarnai angkanya: warna berarti perlu perhatian. */
  tone?: KpiTone;
  loading?: boolean;
  onClick?: () => void;
  href?: string;
}> = ({ label, value, exact, sub, iconId, icon: Icon, tone = 'green', loading, onClick, href }) => {
  const inner = (
    <>
      <span>{label}{iconId ? <ModuleIcon id={iconId} size={22} /> : Icon ? <Icon size={17} aria-hidden /> : null}</span>
      <b
        data-nada={tone === 'rose' ? 'merah' : tone === 'amber' ? 'emas' : undefined}
        title={exact ?? (typeof value === 'string' || typeof value === 'number' ? String(value) : undefined)}
      >
        {loading ? <i className="mj-kpi__tunggu" /> : value}
      </b>
      {sub && <small>{sub}</small>}
    </>
  );
  if (href) return <a href={href} onClick={onClick} className="mj-kpi">{inner}</a>;
  if (onClick) return <button type="button" onClick={onClick} className="mj-kpi">{inner}</button>;
  return <div className="mj-kpi">{inner}</div>;
};

// ── Status badge ─────────────────────────────────────────────────────────────
// Thin wrapper over the shared statusMeta maps so admin tables use exactly the
// same labels + colors as the customer/agent/operator portals.

export const AdminStatusBadge: React.FC<{
  status: string;
  map?: Record<string, StatusMeta>;
  size?: 'xs' | 'sm';
}> = ({ status, map, size = 'sm' }) => {
  const meta = getStatusMeta(status, map);
  return (
    <span className={`mj-status ${meta.badgeClass}`} data-kecil={size === 'xs' || undefined}>
      {meta.Icon && <meta.Icon size={12} strokeWidth={2.5} aria-hidden />}
      {meta.label}
    </span>
  );
};

// ── Empty state ──────────────────────────────────────────────────────────────

export const AdminEmptyState: React.FC<{
  icon?: LucideIcon;
  /** SurePath illustrated icon (Icon Manager id); takes priority over `icon`. */
  iconId?: string;
  /** Illustrated SurePath empty-state variant; takes priority over `icon` when set. */
  illustration?: SpEmptyStateVariant;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon: Icon, iconId, illustration, title, hint, actionLabel, onAction }) => (
  <div className="mj-kosong">
    {illustration
      ? React.createElement(ILLUSTRATION_MAP[illustration], { size: 128 })
      : <span className="mj-kosong__ikon">{iconId ? <ModuleIcon id={iconId} size={40} /> : Icon && <Icon size={26} aria-hidden />}</span>}
    <h2>{title}</h2>
    {hint && <p>{hint}</p>}
    {actionLabel && onAction && <button type="button" onClick={onAction} className="mj-b">{actionLabel}</button>}
  </div>
);

// ── Error banner ─────────────────────────────────────────────────────────────

export const AdminErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}> = ({ message, onRetry, retrying }) => (
  <div role="alert" className="mj-galat mj-galat--segar">
    <span>{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} disabled={retrying}>{retrying ? 'Memuat…' : 'Coba lagi'}</button>
    )}
  </div>
);

// ── Page header (for views that opt into the cleaner hierarchy) ──────────────

/** Judul menu sudah ada di kepala halaman (AdminPortal), jadi `title` hanya untuk bagian di dalamnya. */
export const AdminPageHeader: React.FC<{
  title?: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div className="min-w-0">
      {title && <h2>{title}</h2>}
      {subtitle && <p className="text-ds-ink3">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2.5 flex-shrink-0 flex-wrap">{actions}</div>}
  </div>
);

// ── Section card shell ───────────────────────────────────────────────────────

export const AdminSectionCard: React.FC<{
  title?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, actions, children, className = '' }) => (
  <section className={`mj-lbr ${className}`}>
    {(title || actions) && <header>{title && <h2>{title}</h2>}{actions}</header>}
    {children}
  </section>
);
