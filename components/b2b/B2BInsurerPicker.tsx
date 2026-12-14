// B2BInsurerPicker.tsx — Futuristic & informative insurance partner selector
// shared across B2B Unit Order, Calculator/Quote, and Bulk Import flows.
//
// Design craft:
//   • OKLCH color accents + alpha borders + concentric nested corner radii
//   • Multiply-blended official logo plates (seamless in light mode, crisp stage in dark)
//   • Blurred icon swaps on selection & detail toggles
//   • Masked scroll edges on filter chips & highlight rails
//   • Matched Lucide icon stroke weight (B2B_ICON_STROKE = 1.75)
//   • Shimmering skeleton cards while active insurers load
//   • Tactile animated clicks & reduced-motion safety

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Check,
  CheckCircle2,
  FileCheck2,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import type { SpInsurer } from '../../services/supabaseService';
import { normalizeAccent, normalizeBullets, normalizeIcon } from '../../services/clayTheme';
import { B2B_ICON_STROKE, B2BIconSwap, B2BSkeleton } from './dashboard/ui';

export interface B2BInsurerPickerProps {
  insurers: SpInsurer[];
  selectedId: string;
  onSelect: (insurerId: string) => void;
  lang: Language;
  loading?: boolean;
  disabled?: boolean;
  /** Compact mode trims vertical footprint inside single-screen drawers. */
  compact?: boolean;
  /** Optional helper footnote (e.g. explaining branded PDF / server validation). */
  footnote?: string;
}

type FilterMode = 'ALL' | 'FEATURED' | 'PDF_READY';

const PartnerGlyph: React.FC<{ icon?: string | null; size?: number; className?: string }> = ({
  icon,
  size = 18,
  className = '',
}) => {
  const key = normalizeIcon(icon);
  const props = { size, strokeWidth: B2B_ICON_STROKE, className };
  switch (key) {
    case 'shield-check': return <ShieldCheck {...props} />;
    case 'award':        return <Award {...props} />;
    case 'star':         return <Star {...props} />;
    case 'sparkles':     return <Sparkles {...props} />;
    case 'zap':          return <Zap {...props} />;
    case 'building':     return <Building2 {...props} />;
    default:             return <Shield {...props} />;
  }
};

export const B2BInsurerPicker: React.FC<B2BInsurerPickerProps> = ({
  insurers,
  selectedId,
  onSelect,
  lang,
  loading = false,
  disabled = false,
  compact = false,
  footnote,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const reduce = useReducedMotion();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const sortedInsurers = useMemo(() => {
    return [...insurers].sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      const ao = a.sort_order ?? 999;
      const bo = b.sort_order ?? 999;
      if (ao !== bo) return ao - bo;
      return String(a.name ?? '').localeCompare(String(b.name ?? ''));
    });
  }, [insurers]);

  const featuredCount = useMemo(
    () => sortedInsurers.filter(i => i.featured === true).length,
    [sortedInsurers],
  );
  const pdfReadyCount = useMemo(
    () => sortedInsurers.filter(i => Boolean(i.logo_url?.trim())).length,
    [sortedInsurers],
  );

  const selectedInsurer = useMemo(
    () => sortedInsurers.find(i => i.id === selectedId) ?? null,
    [sortedInsurers, selectedId],
  );

  const filteredInsurers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedInsurers.filter((ins) => {
      if (filter === 'FEATURED' && !ins.featured) return false;
      if (filter === 'PDF_READY' && !ins.logo_url?.trim()) return false;
      if (!q) return true;
      const bullets = normalizeBullets(ins.highlight_bullets).join(' ').toLowerCase();
      return (
        String(ins.name ?? '').toLowerCase().includes(q)
        || String(ins.code ?? '').toLowerCase().includes(q)
        || String(ins.description ?? '').toLowerCase().includes(q)
        || bullets.includes(q)
      );
    });
  }, [sortedInsurers, filter, query]);

  const showControls = !loading && sortedInsurers.length >= 3;

  return (
    <div className="space-y-3" data-testid="b2b-insurer-picker">
      {/* ── Futuristic Telemetry Header ──────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 b2b-concentric-inner flex items-center justify-center flex-shrink-0"
            style={{
              background: 'var(--b2b-accent-soft, rgba(67,56,202,0.11))',
              border: '1px solid var(--b2b-border-alpha, rgba(67,56,202,0.14))',
            }}
          >
            <Building2 size={14} strokeWidth={B2B_ICON_STROKE} className="text-emerald-600" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-neutral-900 tracking-tight truncate">
              {t('Underwriter Partner Network', 'Jaringan Perusahaan Asuransi')}
            </p>
            <p className="text-2xs text-neutral-500 truncate">
              {loading
                ? t('Synchronizing active insurers…', 'Menyelaraskan mitra asuransi aktif…')
                : t(
                    `${sortedInsurers.length} active partner(s) · ${pdfReadyCount} branded-PDF ready`,
                    `${sortedInsurers.length} mitra aktif · ${pdfReadyCount} siap PDF berlogo`,
                  )}
            </p>
          </div>
        </div>

        {/* Live selection status badge */}
        <AnimatePresence mode="wait" initial={false}>
          {selectedInsurer ? (
            <motion.div
              key={selectedInsurer.id}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(3px)' }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: 'blur(3px)' }}
              transition={reduce ? { duration: 0.01 } : { duration: 0.18 }}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-2xs font-bold b2b-alpha-border bg-emerald-50/80 text-emerald-700"
            >
              <CheckCircle2 size={12} strokeWidth={B2B_ICON_STROKE} className="flex-shrink-0" />
              <span className="truncate max-w-[140px]">{selectedInsurer.name}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onSelect('')}
                  aria-label={t('Clear selected insurer', 'Lepas pilihan asuransi')}
                  className="p-0.5 rounded-full hover:bg-emerald-200/60 transition-colors"
                >
                  <X size={11} strokeWidth={B2B_ICON_STROKE} />
                </button>
              )}
            </motion.div>
          ) : (
            <motion.span
              key="unselected"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-2xs font-bold text-neutral-500 bg-neutral-100/80 b2b-alpha-border"
            >
              <Sparkles size={11} strokeWidth={B2B_ICON_STROKE} className="text-emerald-500" />
              {t('Select partner', 'Pilih penanggung')}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* ── Filter chips + quick search (masked edges for overflow) ─────── */}
      {showControls && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div
            role="tablist"
            aria-label={t('Filter insurers', 'Filter perusahaan asuransi')}
            className="b2b-mask-x flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 -mx-1"
          >
            {([
              { id: 'ALL' as FilterMode, label: t('All', 'Semua'), count: sortedInsurers.length },
              ...(featuredCount > 0
                ? [{ id: 'FEATURED' as FilterMode, label: t('Featured', 'Unggulan'), count: featuredCount }]
                : []),
              { id: 'PDF_READY' as FilterMode, label: t('PDF Ready', 'Siap PDF'), count: pdfReadyCount },
            ]).map((tab) => {
              const active = filter === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={reduce ? undefined : { scale: 0.95 }}
                  onClick={() => setFilter(tab.id)}
                  className={`relative flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold uppercase tracking-wider transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-neutral-600 bg-white/70 hover:text-emerald-700 b2b-alpha-border'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="b2b-insurer-filter-pill"
                      className="absolute inset-0 rounded-full bg-emerald-600 shadow-xs"
                      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={`relative z-10 text-2xs font-black tabular-nums ${
                      active ? 'text-white/85' : 'text-neutral-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {sortedInsurers.length >= 4 && (
            <div className="relative sm:ml-auto sm:w-52">
              <Search
                size={12}
                strokeWidth={B2B_ICON_STROKE}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Search insurer or code…', 'Cari asuransi atau kode…')}
                aria-label={t('Search insurer', 'Cari perusahaan asuransi')}
                className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs outline-none transition-all"
                style={{
                  background: 'var(--b2b-input-bg, rgba(255,255,255,0.85))',
                  border: '1px solid var(--b2b-border-alpha, rgba(67,56,202,0.14))',
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('Clear search', 'Hapus pencarian')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-neutral-400 hover:text-neutral-700"
                >
                  <X size={11} strokeWidth={B2B_ICON_STROKE} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Skeleton Loading Grid ────────────────────────────────────────── */}
      {loading ? (
        <div
          className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2'} gap-2.5 b2b-stagger`}
          aria-busy="true"
          data-testid="b2b-insurer-skeleton"
        >
          {Array.from({ length: compact ? 2 : 4 }).map((_, idx) => (
            <div
              key={idx}
              className="b2b-concentric-card b2b-alpha-border p-3.5 space-y-2.5"
              style={{ background: 'var(--b2b-glass-strong, rgba(255,255,255,0.9))' }}
            >
              <div className="flex items-center gap-3">
                <B2BSkeleton width={48} height={48} rounded="lg" className="flex-shrink-0" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <B2BSkeleton width="66%" height={13} />
                  <div className="flex gap-1.5">
                    <B2BSkeleton width={42} height={16} rounded="full" />
                    <B2BSkeleton width={78} height={16} rounded="full" />
                  </div>
                </div>
                <B2BSkeleton width={24} height={24} rounded="full" className="flex-shrink-0" />
              </div>
              <B2BSkeleton width="92%" height={10} />
              <div className="flex gap-1.5 pt-0.5">
                <B2BSkeleton width={96} height={20} rounded="full" />
                <B2BSkeleton width={84} height={20} rounded="full" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredInsurers.length === 0 ? (
        <div className="b2b-concentric-card b2b-alpha-border p-6 text-center space-y-1.5 bg-white/50">
          <Building2 size={20} strokeWidth={B2B_ICON_STROKE} className="mx-auto text-neutral-400" />
          <p className="text-xs font-bold text-neutral-700">
            {sortedInsurers.length === 0
              ? t('No active insurers available yet.', 'Belum ada perusahaan asuransi aktif.')
              : t('No insurer matches this filter.', 'Tidak ada perusahaan asuransi sesuai filter.')}
          </p>
          {(query || filter !== 'ALL') && (
            <button
              type="button"
              onClick={() => { setQuery(''); setFilter('ALL'); }}
              className="text-2xs font-bold text-emerald-600 hover:underline"
            >
              {t('Reset filter', 'Reset filter')}
            </button>
          )}
        </div>
      ) : (
        /* ── Futuristic Informative Partner Grid ─────────────────────────── */
        <div
          className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2'} gap-2.5`}
          role="group"
          aria-label={t('Insurance partner options', 'Pilihan perusahaan asuransi')}
        >
          {filteredInsurers.map((ins) => {
            const selected = selectedId === ins.id;
            const accent = normalizeAccent(ins.accent_color, '#187038');
            const bullets = normalizeBullets(ins.highlight_bullets, 4);
            const hasLogo = Boolean(ins.logo_url?.trim());
            const code = String(ins.code ?? '').trim().toUpperCase();

            return (
              <motion.button
                key={ins.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(selected ? '' : ins.id)}
                aria-pressed={selected}
                data-pressable
                whileHover={reduce || disabled ? undefined : { y: -2 }}
                whileTap={reduce || disabled ? undefined : { scale: 0.98 }}
                transition={reduce ? { duration: 0.01 } : { type: 'spring', stiffness: 460, damping: 34 }}
                className="b2b-insurer-card group text-left p-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed"
                style={{ '--insurer-accent': accent } as React.CSSProperties}
              >
                {/* Top futuristic accent rail */}
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[2.5px] transition-opacity duration-200"
                  style={{
                    background: `linear-gradient(90deg, ${accent}, color-mix(in oklch, ${accent} 45%, #4e9a3a))`,
                    opacity: selected ? 1 : 0.42,
                  }}
                />

                <div className="relative z-10 space-y-2.5">
                  {/* Header row: Multiply-blended logo stage + Identity + Blurred Swap Check */}
                  <div className="flex items-start gap-3">
                    <div
                      className="b2b-logo-stage b2b-concentric-inner w-12 h-12 flex items-center justify-center flex-shrink-0 p-1.5 overflow-hidden transition-transform duration-200 group-hover:scale-[1.03]"
                    >
                      {hasLogo ? (
                        <img
                          src={ins.logo_url}
                          alt={`Logo ${ins.name ?? 'asuransi'}`}
                          loading="lazy"
                          className="b2b-blend-logo max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <PartnerGlyph
                          icon={ins.icon}
                          size={20}
                          className="text-emerald-600"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs sm:text-[13px] font-black text-neutral-900 leading-snug truncate">
                          {ins.name}
                        </p>
                      </div>

                      {/* Informative metadata badges */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {code && (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-2xs font-black uppercase tracking-wider b2b-alpha-border bg-neutral-100/80 text-neutral-600"
                            style={{ fontFamily: '"JetBrains Mono","SF Mono",ui-monospace,monospace' }}
                          >
                            {code}
                          </span>
                        )}
                        {ins.featured && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-bold bg-emerald-50 text-emerald-700 b2b-alpha-border">
                            <Sparkles size={10} strokeWidth={B2B_ICON_STROKE} />
                            {t('Featured', 'Unggulan')}
                          </span>
                        )}
                        {hasLogo ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-bold bg-emerald-50 text-emerald-700 b2b-alpha-border">
                            <FileCheck2 size={10} strokeWidth={B2B_ICON_STROKE} />
                            {t('PDF Ready', 'Siap PDF')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-bold bg-amber-50 text-amber-700 b2b-alpha-border">
                            <AlertTriangle size={10} strokeWidth={B2B_ICON_STROKE} />
                            {t('No Logo', 'Logo Belum Ada')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Blurred icon swap selection badge */}
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors b2b-alpha-border ${
                        selected
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white/75 text-neutral-400 group-hover:text-emerald-600'
                      }`}
                    >
                      <B2BIconSwap swapKey={selected ? 'selected' : 'idle'}>
                        {selected
                          ? <Check size={14} strokeWidth={2.25} />
                          : <PartnerGlyph icon={ins.icon} size={13} />}
                      </B2BIconSwap>
                    </span>
                  </div>

                  {/* Concise informative description */}
                  {ins.description && (
                    <p className="text-[11px] text-neutral-600 leading-relaxed line-clamp-2">
                      {ins.description}
                    </p>
                  )}

                  {/* Highlight bullets (key strengths & SLA highlights) */}
                  {bullets.length > 0 && (
                    <div className="pt-2 border-t b2b-alpha-divider space-y-1">
                      {bullets.slice(0, compact ? 2 : 3).map((b, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-[11px] text-neutral-700">
                          <CheckCircle2
                            size={12}
                            strokeWidth={B2B_ICON_STROKE}
                            className="text-emerald-600 flex-shrink-0 mt-0.5"
                          />
                          <span className="leading-snug line-clamp-1">{b}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* ── Selected Insurer Telemetry Strip ─────────────────────────────── */}
      <AnimatePresence initial={false}>
        {selectedInsurer && (
          <motion.div
            key={`telemetry-${selectedInsurer.id}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6, filter: 'blur(3px)' }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: 'blur(3px)' }}
            transition={reduce ? { duration: 0.01 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="b2b-concentric-inner b2b-alpha-border px-3.5 py-2.5 flex items-center gap-3"
            style={{
              background: selectedInsurer.logo_url
                ? 'var(--b2b-emerald-soft, rgba(5,150,105,0.08))'
                : 'rgba(245,158,11,0.10)',
            }}
          >
            {selectedInsurer.logo_url ? (
              <div className="b2b-logo-stage rounded-lg w-10 h-8 flex items-center justify-center p-1 flex-shrink-0">
                <img
                  src={selectedInsurer.logo_url}
                  alt={`${selectedInsurer.name} logo`}
                  className="b2b-blend-logo max-h-full max-w-full object-contain"
                />
              </div>
            ) : (
              <AlertTriangle size={15} strokeWidth={B2B_ICON_STROKE} className="text-amber-600 flex-shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-neutral-900 truncate">
                {selectedInsurer.name}
                {selectedInsurer.code ? ` · ${selectedInsurer.code.toUpperCase()}` : ''}
              </p>
              <p className="text-2xs text-neutral-600 leading-snug">
                {selectedInsurer.logo_url
                  ? t(
                      'Official insurer logo verified — branded PDF quotation & proforma are ready to generate.',
                      'Logo resmi penanggung terverifikasi — penawaran PDF & proforma berlogo siap dibuat.',
                    )
                  : t(
                      'Official insurer logo is missing; PDF generation is blocked until a logo is configured.',
                      'Logo resmi penanggung belum tersedia; pembuatan PDF berlogo belum dapat dilakukan.',
                    )}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {footnote && (
        <p className="text-2xs text-neutral-500 leading-relaxed">{footnote}</p>
      )}
    </div>
  );
};

export default B2BInsurerPicker;
