import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Download, FileSpreadsheet, FileText, Table2, ChevronDown, Loader2 } from 'lucide-react';
import {
  exportPolicyReportCsv,
  exportPolicyReportExcel,
  exportPolicyReportPdf,
  type PolicyReportSpec,
} from '../../services/policyReportExport';

export interface PolicyReportExportMenuProps<T = Record<string, unknown>> {
  /** Lazily builds the report spec when the user picks a format. */
  getSpec: () => PolicyReportSpec<T>;
  /** Button label (default: "Unduh Laporan"). */
  label?: string;
  /** Disabled when no rows are available. */
  disabled?: boolean;
  /** Visual variant to blend with light/hero/glass headers. */
  variant?: 'default' | 'compact';
  /** Optional callback after successful export (e.g. toast). */
  onExported?: (format: 'xlsx' | 'csv' | 'pdf') => void;
  /** Optional error callback. */
  onError?: (err: unknown) => void;
  /**
   * Optional spec for PDF only. Use when getSpec returns a wide, full-column
   * export (Excel/CSV) that would be unreadable on a PDF page.
   */
  getPdfSpec?: () => PolicyReportSpec<T>;
  /** Formats to offer (default: all three). */
  formats?: Array<'xlsx' | 'csv' | 'pdf'>;
}

function PolicyReportExportMenu<T>({
  getSpec,
  label = 'Unduh Laporan',
  disabled = false,
  variant = 'default',
  onExported,
  onError,
  getPdfSpec,
  formats,
}: PolicyReportExportMenuProps<T>) {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [busyFormat, setBusyFormat] = useState<'xlsx' | 'csv' | 'pdf' | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const runExport = async (fmt: 'xlsx' | 'csv' | 'pdf') => {
    if (busyFormat) return;
    setBusyFormat(fmt);
    try {
      if (fmt === 'csv') {
        exportPolicyReportCsv(getSpec());
      } else if (fmt === 'xlsx') {
        await exportPolicyReportExcel(getSpec());
      } else {
        await exportPolicyReportPdf((getPdfSpec ?? getSpec)());
      }
      onExported?.(fmt);
      setOpen(false);
    } catch (err) {
      onError?.(err);
    } finally {
      setBusyFormat(null);
    }
  };

  const triggerCls =
    variant === 'compact'
      ? 'inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-white/15 bg-white/90 dark:bg-white/10 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-white hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-45 transition-colors shadow-xs'
      : 'inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/25 disabled:opacity-45 transition-colors shadow-xs';

  return (
    <div ref={wrapRef} className="relative inline-block text-left">
      <motion.button
        type="button"
        disabled={disabled || busyFormat !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        whileTap={reduceMotion || disabled ? undefined : { scale: 0.96 }}
        onClick={() => setOpen(v => !v)}
        className={triggerCls}
      >
        {busyFormat ? (
          <Loader2 size={14} className="animate-spin shrink-0" />
        ) : (
          <Download size={14} className="shrink-0" />
        )}
        <span>{busyFormat ? `Menyiapkan ${busyFormat.toUpperCase()}…` : label}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 z-40 mt-1.5 w-52 origin-top-right rounded-2xl border border-neutral-200/90 dark:border-white/15 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl p-1.5 shadow-lg"
          >
            <p className="px-2.5 py-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Pilih format laporan
            </p>
            {(
              [
                {
                  id: 'xlsx' as const,
                  title: 'Excel (.xlsx)',
                  hint: 'Sheet ringkasan & detail',
                  icon: FileSpreadsheet,
                },
                {
                  id: 'csv' as const,
                  title: 'CSV (.csv)',
                  hint: 'Format tabel universal',
                  icon: Table2,
                },
                {
                  id: 'pdf' as const,
                  title: 'PDF (.pdf)',
                  hint: 'Siap cetak & arsip',
                  icon: FileText,
                },
              ] as const
            ).filter(opt => !formats || formats.includes(opt.id)).map(opt => {
              const Icon = opt.icon;
              const isBusy = busyFormat === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  disabled={busyFormat !== null}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => void runExport(opt.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-emerald-50/80 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {isBusy ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-neutral-900 dark:text-white">
                      {opt.title}
                    </span>
                    <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                      {opt.hint}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default PolicyReportExportMenu;
