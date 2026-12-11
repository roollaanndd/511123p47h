// InsurerAppShortcut.tsx — pintasan Master Admin ke Insurer App (v2.18.4).
//
// /insurerapp tidak memakai sesi Supabase: aksesnya token bearer per
// perusahaan asuransi (sp_insurer_auth_tokens). Jadi Master Admin tidak bisa
// "pindah aplikasi" seperti ke portal lain. Pintasan ini memakai aksi yang
// sudah ada, `admin_generate_insurer_token` (gerbang isCoreAdmin, tercatat di
// sp_admin_notifications), lalu membuka /insurerapp?token=… di tab baru.
// Token tidak disimpan di tab admin; tab baru menyimpannya di sessionStorage
// miliknya sendiri, dan route insurer langsung membersihkannya dari URL.
import React, { useEffect, useState } from 'react';
import { Building2, ExternalLink, Loader2, X } from 'lucide-react';
import { callGateway } from '../../services/db';

interface InsurerRow { id: string; name: string; code?: string | null; logo_url?: string | null }

export const InsurerAppShortcut: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const [open, setOpen] = useState(false);
  const [insurers, setInsurers] = useState<InsurerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || insurers) return;
    callGateway('list_active_insurers', {}).then(({ data, error: e }) => {
      if (e) { setError(e); return; }
      setInsurers((data ?? []) as InsurerRow[]);
    });
  }, [open, insurers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const openAs = async (ins: InsurerRow) => {
    // Tab dibuka lebih dulu (sinkron dengan klik) supaya tidak diblokir
    // pemblokir pop-up; alamatnya diisi setelah token jadi.
    const tab = window.open('about:blank', '_blank');
    setBusyId(ins.id);
    setError(null);
    const { data, error: e } = await callGateway('admin_generate_insurer_token', { insurer_id: ins.id });
    setBusyId(null);
    if (e || !data?.token) {
      tab?.close();
      setError(e ?? 'Gagal membuat akses Insurer App.');
      return;
    }
    const url = `/insurerapp?token=${encodeURIComponent(String(data.token))}`;
    if (tab) { tab.opener = null; tab.location.href = url; } else { window.location.href = url; }
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Buka Insurer App"
        aria-label="Buka Insurer App"
        className={compact
          ? 'adm4-icon-btn'
          : 'w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-neutral-700 hover:bg-neutral-100 transition-colors'}
      >
        <Building2 size={16} strokeWidth={1.75} />
        {!compact && <span className="flex-1 text-left">Buka Insurer App</span>}
        {!compact && <ExternalLink size={13} className="text-neutral-400" />}
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="insurer-shortcut-title"
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="insurer-shortcut-title" className="text-base font-semibold text-neutral-900">Buka Insurer App</h2>
                <p className="mt-1 text-xs text-neutral-500 leading-relaxed">
                  Pilih perusahaan asuransi. Dashboard-nya terbuka di tab baru dengan akses 7 hari, dan tercatat di notifikasi admin.
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="adm4-icon-btn">
                <X size={16} />
              </button>
            </div>

            {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}

            <div className="mt-4 max-h-80 overflow-y-auto space-y-1.5">
              {!insurers && !error && (
                <p className="flex items-center gap-2 text-xs text-neutral-500"><Loader2 size={14} className="animate-spin" /> Memuat daftar asuransi…</p>
              )}
              {insurers?.length === 0 && <p className="text-xs text-neutral-500">Belum ada perusahaan asuransi aktif.</p>}
              {insurers?.map(ins => (
                <button
                  key={ins.id}
                  type="button"
                  disabled={!!busyId}
                  onClick={() => openAs(ins)}
                  className="w-full flex items-center gap-3 rounded-xl border border-neutral-200 px-3 py-2.5 text-left hover:border-neutral-400 disabled:opacity-60 transition-colors"
                >
                  <span className="flex h-8 w-12 shrink-0 items-center justify-center rounded-lg border border-neutral-100 bg-white p-1">
                    {ins.logo_url
                      ? <img src={ins.logo_url} alt="" className="max-h-full max-w-full object-contain" loading="lazy" />
                      : <Building2 size={16} className="text-neutral-400" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-neutral-900">{ins.name}</span>
                    {ins.code && <span className="block text-2xs text-neutral-500">{ins.code}</span>}
                  </span>
                  {busyId === ins.id ? <Loader2 size={15} className="animate-spin text-neutral-500" /> : <ExternalLink size={15} className="text-neutral-400" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default InsurerAppShortcut;
