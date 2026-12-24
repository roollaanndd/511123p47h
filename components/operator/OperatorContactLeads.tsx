// OperatorContactLeads.tsx — antrean prospek dari formulir kontak situs publik.
//
// Formulir di `/contact` sebelumnya tidak mengirim apa pun. Kini isinya
// masuk ke sini lewat aksi gateway `submit_contact_lead`. Lihat
// `supabase/functions/data-gateway/actions/contactLeads.ts` dan migrasi
// 20261031100000_contact_leads.sql.
import React, { useEffect, useState, useCallback } from 'react';
import { X, Mail, Phone, MessageSquare, Check, Clock } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  listContactLeads,
  updateContactLead,
  type ContactLead,
} from '../../services/supabaseService';
import { safeWhatsAppLink } from '../../services/opsInsurerSecurity';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import { useToast, OverlayPortal } from '../ui';
import LoadFailed from '../shared/LoadFailed';

interface Props {
  open: boolean;
  onClose: () => void;
}

const FILTERS: Array<{ id: 'NEW' | 'CONTACTED' | 'CLOSED' | 'ALL'; label: string }> = [
  { id: 'NEW',       label: 'Baru' },
  { id: 'CONTACTED', label: 'Diproses' },
  { id: 'CLOSED',    label: 'Selesai' },
  { id: 'ALL',       label: 'Semua' },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

const OperatorContactLeads: React.FC<Props> = ({ open, onClose }) => {
  const toast = useToast();
  const reduce = useReducedMotion();
  const [leads, setLeads] = useState<ContactLead[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filter, setFilter] = useState<'NEW' | 'CONTACTED' | 'CLOSED' | 'ALL'>('NEW');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setLeads(await listContactLeads(filter === 'ALL' ? undefined : filter));
    } catch {
      setLeads([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { if (open) load(); }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const transition = async (id: string, status: 'CONTACTED' | 'CLOSED') => {
    setBusyId(id);
    const ok = await updateContactLead(id, status);
    setBusyId(null);
    if (!ok) { toast.error('Gagal menyimpan status prospek'); return; }
    toast.success(status === 'CONTACTED' ? 'Prospek ditandai diproses' : 'Prospek selesai');
    load();
  };

  return (
    <OverlayPortal>
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduce ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Prospek dari Situs"
            initial={reduce ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 34 }}
            className="w-full sm:max-w-2xl bg-ds-card border border-ds-border rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-ds-border">
              <div>
                <h2 className="text-base font-black text-ds-ink">Prospek dari Situs</h2>
                <p className="text-2xs text-ds-ink3 mt-0.5">Formulir kontak myinsurepath.com</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="adm-press w-9 h-9 rounded-full bg-ds-card2 flex items-center justify-center hover:bg-ds-border/40"
              >
                <X size={16} className="text-ds-ink2" />
              </button>
            </div>

            {/* Filter tabs */}
            <div className="px-5 py-3 border-b border-ds-border">
              <AdminSegmentedTabs
                layoutId="op-leads-filter-pill"
                ariaLabel="Filter status prospek"
                value={filter}
                onChange={setFilter}
                options={FILTERS}
              />
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
              {loading && <p className="text-sm text-ds-ink3 text-center py-8">Memuat…</p>}
              {!loading && loadFailed && <LoadFailed what="Prospek" onRetry={() => void load()} />}
              {!loading && !loadFailed && leads.length === 0 && (
                <p className="text-sm text-ds-ink3 text-center py-8">
                  Tidak ada prospek untuk filter ini.
                </p>
              )}
              {!loading && leads.map(l => {
                const waUrl = safeWhatsAppLink(l.phone);
                return (
                  <article key={l.id} className="p-4 rounded-2xl border border-ds-border bg-ds-card2">
                    <header className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-ds-ink truncate">{l.name}</p>
                        <p className="text-2xs text-ds-ink3 mt-0.5 flex items-center gap-1">
                          <Clock size={10} /> {formatDate(l.created_at)}
                        </p>
                      </div>
                      <span className={`text-2xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                        l.status === 'NEW' ? 'bg-ds-amber/15 text-ds-amber' :
                        l.status === 'CONTACTED' ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' :
                        'bg-ds-card3 text-ds-ink3'
                      }`}>
                        {l.status === 'NEW' ? 'BARU' : l.status === 'CONTACTED' ? 'DIPROSES' : 'SELESAI'}
                      </span>
                    </header>

                    <div className="space-y-1.5 mb-3">
                      {l.email && (
                        <a href={`mailto:${l.email}`} className="flex items-center gap-2 text-xs text-ds-ink2 hover:underline">
                          <Mail size={12} className="text-ds-green shrink-0" />
                          <span className="truncate">{l.email}</span>
                        </a>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-xs text-ds-ink2 hover:underline"
                        >
                          <Phone size={12} className="text-ds-green shrink-0" />
                          <span className="truncate">{l.phone}</span>
                        </a>
                      )}
                      {l.source_path && (
                        <p className="text-2xs text-ds-ink3">
                          Dari halaman <code className="px-1 rounded bg-ds-card3">{l.source_path}</code>
                        </p>
                      )}
                    </div>

                    <div className="flex items-start gap-2 p-3 rounded-xl bg-ds-card">
                      <MessageSquare size={14} className="text-ds-ink3 shrink-0 mt-0.5" />
                      <p className="text-sm text-ds-ink whitespace-pre-wrap break-words">{l.message}</p>
                    </div>

                    {l.status !== 'CLOSED' && (
                      <div className="flex gap-2 mt-3">
                        {l.status === 'NEW' && (
                          <button
                            type="button"
                            onClick={(e) => { triggerAdminRipple(e); transition(l.id, 'CONTACTED'); }}
                            disabled={busyId === l.id}
                            className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white disabled:opacity-60"
                          >
                            Tandai Diproses
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { triggerAdminRipple(e); transition(l.id, 'CLOSED'); }}
                          disabled={busyId === l.id}
                          className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60 flex items-center justify-center gap-1"
                        >
                          <Check size={12} /> Selesai
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </OverlayPortal>
  );
};

export default OperatorContactLeads;
