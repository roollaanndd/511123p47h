import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

interface Props {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  allowCustom?: boolean;
}

const SearchableSelect: React.FC<Props> = ({
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  disabled = false,
  className = '',
  allowCustom = false,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = search.trim()
    ? options.filter(o => o.toLowerCase().includes(search.toLowerCase()))
    : options;

  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 50);
    } else {
      setSearch('');
    }
  }, [open]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => { if (!disabled) setOpen(prev => !prev); }}
        className="w-full min-w-0 gap-2 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 py-3 text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-base transition text-left flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className={`line-clamp-2 min-w-0 text-left leading-6 ${value ? 'text-neutral-900 dark:text-white' : 'text-neutral-400 dark:text-neutral-500'}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`text-neutral-400 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute top-full left-0 right-0 z-[9999] mt-1.5 bg-white dark:bg-[#1c1c1e] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden">
          {/* Search box */}
          <div className="p-2.5 border-b border-slate-100 dark:border-white/5 relative">
            <Search size={13} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari..."
              className="w-full bg-slate-50 dark:bg-white/5 rounded-xl border border-slate-100 dark:border-white/10 pl-8 pr-8 py-2 text-sm text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400"
            />
            {search && (
              <button
                type="button"
                onMouseDown={e => { e.preventDefault(); setSearch(''); }}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Option list */}
          <div className="overflow-y-auto max-h-56 overscroll-contain">
            {filtered.length === 0 ? (
              allowCustom && search.trim() ? (
                <button
                  type="button"
                  onMouseDown={e => { e.preventDefault(); onChange(search.trim()); setOpen(false); }}
                  className="w-full text-left px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-500/10 transition-colors"
                >
                  ✎ Masukkan manual: "{search.trim()}"
                </button>
              ) : (
                <div className="px-4 py-5 text-center text-slate-400 text-xs">Tidak ditemukan</div>
              )
            ) : (
              <>
                {filtered.map(opt => (
                  <button
                    key={opt}
                    type="button"
                    onMouseDown={e => { e.preventDefault(); onChange(opt); setOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                      opt === value
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
                {allowCustom && search.trim() && !filtered.some(o => o.toLowerCase() === search.toLowerCase()) && (
                  <button
                    type="button"
                    onMouseDown={e => { e.preventDefault(); onChange(search.trim()); setOpen(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm text-amber-600 dark:text-amber-400 font-bold hover:bg-amber-500/5 transition-colors border-t border-slate-100 dark:border-white/5"
                  >
                    ✎ Masukkan manual: "{search.trim()}"
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
