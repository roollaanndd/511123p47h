// Admin Portal 2.0 — shared FilterBar.
//
// Extracted from the search+chip toolbar that PolicyOrdersAdmin.tsx (and
// several other admin views) each hand-rolled with their own markup. This
// is presentation only: it owns no state and fetches nothing — the caller
// still owns `search`/`active` and the filtering logic, exactly as before.
// A later PR wires this into more admin views; PolicyOrdersAdmin is the
// first production consumer (see git history for that migration).
import React from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { triggerAdminRipple } from '../dashboard/ui';

export interface FilterChip {
  id: string;
  label: string;
  /** Shown in parentheses after the label, e.g. a queue count. Omit to hide. */
  count?: number;
}

export interface FilterBarProps {
  chips: FilterChip[];
  active: string;
  onActiveChange: (id: string) => void;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Extra controls rendered after the chips (date range, export, …). */
  extra?: React.ReactNode;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  chips, active, onActiveChange, search, onSearchChange, searchPlaceholder,
  onRefresh, refreshing, extra,
}) => (
  <div className="flex gap-3 flex-wrap items-center">
    {onSearchChange && (
      <div className="relative flex-1 min-w-48">
        <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={search ?? ''}
          onChange={e => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder ?? 'Cari…'}
          className="w-full pl-10 pr-9 py-2.5 bg-ds-card2 adm-alpha-border rounded-2xl text-sm text-ds-ink transition-colors duration-150 hover:border-ds-ink3/40 focus:outline-none focus:border-ds-admin-forest focus:ring-2 focus:ring-ds-admin-forest/15"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-ds-ink3 hover:text-ds-ink hover:bg-ds-border/40 transition-colors"
          >
            <X size={13} />
          </button>
        )}
      </div>
    )}
    <div className="adm-mask-x flex gap-2 overflow-x-auto no-scrollbar px-1 -mx-1 py-0.5">
      {chips.map(chip => (
        <button
          key={chip.id}
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onActiveChange(chip.id); }}
          aria-pressed={active === chip.id}
          className={`adm-ripple adm-press flex-shrink-0 px-3 py-2 rounded-full text-2xs font-black uppercase tracking-widest transition-all duration-150 ease-out ${
            active === chip.id ? 'bg-ds-admin-forest text-white shadow-sm' : 'bg-ds-card2 adm-alpha-border text-ds-ink3 hover:bg-ds-border/40'
          }`}
        >
          {chip.label}
          {chip.count !== undefined && ` (${chip.count})`}
        </button>
      ))}
    </div>
    {extra}
    {onRefresh && (
      <button
        type="button"
        onClick={(e) => { triggerAdminRipple(e); onRefresh(); }}
        aria-label="Muat ulang"
        className="adm-ripple adm-press w-9 h-9 flex-shrink-0 rounded-full bg-ds-card2 adm-alpha-border flex items-center justify-center text-ds-ink3 transition-colors duration-150 hover:text-ds-ink hover:bg-ds-border/40"
      >
        <RefreshCw size={14} className={`transition-transform ${refreshing ? 'animate-spin' : ''}`} />
      </button>
    )}
  </div>
);

export default FilterBar;
