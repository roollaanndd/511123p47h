// Admin Portal 2.0 — shared DataTable.
//
// A generic sortable, paginated table shell for the admin CMS's many
// literal <table> views (AdminViews.tsx, InsurerAdmin.tsx, …), each of
// which currently hand-rolls its own <thead>/<tbody>/sort/pagination. Sort
// and pagination logic live in dataTable.ts (pure, unit-tested); this file
// is presentation + the minimal state (current sort, current page) a
// caller doesn't want to re-implement per view.
//
// Deliberately generic over row shape (`T`) and column-driven (`columns`),
// so each admin view supplies its own columns/cell renderers and keeps its
// own data fetching — this component owns no gateway calls.
import React, { useMemo, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { nextSortState, paginate, sortRows, type SortState } from './dataTableUtils';
import { AdminEmptyState } from '../adminUI';
import { Kerangka } from '../../shared/meja/Halaman';
import type { LucideIcon } from 'lucide-react';

export interface DataTableColumn<T> {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Omit to make the column unsortable (e.g. an actions column). */
  sortAccessor?: (row: T) => string | number | null | undefined;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  pageSize?: number;
  emptyIcon?: LucideIcon;
  emptyTitle?: string;
  emptyHint?: string;
  /** Checkbox column for bulk actions. Omit to hide it entirely. */
  selection?: {
    selectedIds: ReadonlySet<string>;
    onToggle: (id: string) => void;
    onToggleAll: (ids: string[]) => void;
  };
}

const ALIGN_CLASS: Record<NonNullable<DataTableColumn<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

export function DataTable<T>({
  columns, rows, rowKey, onRowClick, loading, pageSize = 20,
  emptyIcon, emptyTitle, emptyHint, selection,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);

  const columnById = useMemo(() => new Map(columns.map(c => [c.id, c])), [columns]);

  const sorted = useMemo(() => {
    if (!sort) return [...rows];
    const col = columnById.get(sort.columnId);
    if (!col?.sortAccessor) return [...rows];
    return sortRows(rows, sort, (row) => col.sortAccessor!(row));
  }, [rows, sort, columnById]);

  const { rows: pageRows, info } = useMemo(() => paginate(sorted, page, pageSize), [sorted, page, pageSize]);

  const toggleSort = (columnId: string) => setSort(prev => nextSortState(prev, columnId));

  if (loading) return <Kerangka baris={6} label="Memuat data" />;

  if (rows.length === 0 && emptyTitle && emptyIcon) {
    return <AdminEmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />;
  }

  const pageIds = pageRows.map(rowKey);
  const allPageSelected = !!selection && pageIds.length > 0 && pageIds.every(id => selection.selectedIds.has(id));

  return (
    <div className="space-y-3">
      <div className="mj-tabel">
        <table>
          <thead>
            <tr>
              {selection && (
                <th className="w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={() => selection.onToggleAll(pageIds)}
                    aria-label="Pilih semua di halaman ini"
                  />
                </th>
              )}
              {columns.map(col => (
                <th
                  key={col.id}
                  className={`${ALIGN_CLASS[col.align ?? 'left']} ${col.className ?? ''}`}
                  aria-sort={sort?.columnId === col.id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {col.sortAccessor ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.id)}
                      className="mj-tabel__urut"
                    >
                      {col.header}
                      {sort?.columnId === col.id ? (
                        // Single icon that rotates on direction toggle, rather than
                        // swapping Up/Down icons, so the change actually animates.
                        <ArrowUp
                          size={13}
                          className={`transition-transform duration-150 ease-out ${sort.direction === 'asc' ? 'rotate-0' : 'rotate-180'}`}
                        />
                      ) : (
                        <ChevronsUpDown size={13} className="opacity-40" />
                      )}
                    </button>
                  ) : col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map(row => {
              const id = rowKey(row);
              return (
                <tr
                  key={id}
                  onClick={() => onRowClick?.(row)}
                  data-buka={onRowClick ? true : undefined}
                >
                  {selection && (
                    <td onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selection.selectedIds.has(id)}
                        onChange={() => selection.onToggle(id)}
                        aria-label="Pilih baris"
                      />
                    </td>
                  )}
                  {columns.map(col => (
                    <td key={col.id} className={`${ALIGN_CLASS[col.align ?? 'left']} ${col.className ?? ''}`}>
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {info.total > pageSize && (
        <div className="mj-halaman">
          <span>{info.pageStart + 1} sampai {info.pageEnd} dari {info.total}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={info.page <= 1}
              aria-label="Halaman sebelumnya"
              className="mj-bulat"
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <span>Halaman {info.page} dari {info.pageCount}</span>
            <button
              type="button"
              onClick={() => setPage(p => Math.min(info.pageCount, p + 1))}
              disabled={info.page >= info.pageCount}
              aria-label="Halaman berikutnya"
              className="mj-bulat"
            >
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DataTable;
