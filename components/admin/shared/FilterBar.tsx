// Admin Portal 2.0 — shared FilterBar.
//
// Extracted from the search+chip toolbar that PolicyOrdersAdmin.tsx (and
// several other admin views) each hand-rolled with their own markup. This
// is presentation only: it owns no state and fetches nothing — the caller
// still owns `search`/`active` and the filtering logic, exactly as before.
// A later PR wires this into more admin views; PolicyOrdersAdmin is the
// first production consumer (see git history for that migration).
import React from 'react';
import { RefreshCw } from 'lucide-react';
import { KotakCari } from '../../shared/meja/Halaman';

export interface FilterChip {
  id: string;
  label: string;
  /** Shown after the label, e.g. a queue count. Omit to hide. */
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
  <div className="mj-saring">
    {onSearchChange && <KotakCari nilai={search ?? ''} onUbah={onSearchChange} petunjuk={searchPlaceholder ?? 'Cari'} labelHapus="Hapus kata pencarian" />}
    {chips.length > 0 && (
      <div className="mj-geser" role="group" aria-label="Saring">
        {chips.map(chip => (
          <button key={chip.id} type="button" onClick={() => onActiveChange(chip.id)} aria-pressed={active === chip.id}>
            {chip.label}{chip.count !== undefined && <i>{chip.count}</i>}
          </button>
        ))}
      </div>
    )}
    {extra}
    {onRefresh && (
      <button type="button" onClick={onRefresh} disabled={refreshing} aria-label="Perbarui" className="mj-bulat">
        <RefreshCw size={18} className={refreshing ? 'mj-putar' : ''} aria-hidden />
      </button>
    )}
  </div>
);

export default FilterBar;
