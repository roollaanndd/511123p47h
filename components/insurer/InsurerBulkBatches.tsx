// InsurerBulkBatches.tsx — B2B bulk fleet batches assigned to this insurer.
//
// Folded into the "Polis" tab via a mode toggle (InsurerOrders.tsx) rather
// than a 6th bottom-nav tab — same reasoning as B2BPortal.tsx's bulkMode
// toggle this session: PortalTabBar is already full at 5.
//
// Token-authed, same as the rest of /insurerapp — no Supabase session, so
// the master-policy upload goes through a signed upload URL issued by the
// gateway (insurer_bulk_request_upload_url) rather than a direct client
// upload, which the private b2b-documents bucket's owner-folder RLS would
// otherwise reject outright for a caller with no auth.uid() at all.
import React, { useEffect, useState, useCallback } from 'react';
import { FileText, Upload, Loader2, CheckCircle2, AlertTriangle, Download, Building2, CalendarDays } from 'lucide-react';
import { formatPeriodDay, periodLengthLabel } from '../shared/PolicyPeriodSummary';
import { useToast } from '../ui';
import { GlassSkeletonList } from '../shared/glass';
import { listInsurerBulkBatches, uploadInsurerBulkMasterPolicy, type InsurerBulkBatch as BulkBatch } from '../../services/insurerService';
import { safeExternalUrl, validatePolicyPdfFile } from '../../services/opsInsurerSecurity';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import LoadFailed, { ListOutdated } from '../shared/LoadFailed';

const fmtIDR = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

interface Props {
  authToken: string;
  refreshTick: number;
}

const InsurerBulkBatches: React.FC<Props> = ({ authToken, refreshTick }) => {
  const toast = useToast();
  const [batches, setBatches] = useState<BulkBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);
  const [policyNumber, setPolicyNumber] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setBatches(await listInsurerBulkBatches(authToken));
    } catch (e: any) {
      toast.error(`Gagal memuat batch: ${e.message}`);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => { load(); }, [load, refreshTick]);

  const startIssue = (batch: BulkBatch) => {
    setIssuingId(batch.id);
    setPolicyNumber(batch.master_policy_number ?? '');
    setPendingFile(null);
  };

  const handleSelectFile = (file: File) => {
    const check = validatePolicyPdfFile(file);
    if ('error' in check) {
      toast.error(check.error);
      return;
    }
    setPendingFile(file);
  };

  const handleSubmit = async (batchId: string) => {
    if (!policyNumber.trim() || !pendingFile) { toast.error('Nomor polis dan dokumen wajib diisi.'); return; }
    const check = validatePolicyPdfFile(pendingFile);
    if ('error' in check) { toast.error(check.error); return; }
    setSubmitting(true);
    try {
      await uploadInsurerBulkMasterPolicy(authToken, batchId, pendingFile, policyNumber.trim());
      toast.success('Polis induk diterbitkan.');
      setIssuingId(null);
      load();
    } catch (e: any) {
      toast.error(`Gagal menerbitkan: ${e.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-2">
        <GlassSkeletonList rows={3} filters={false} label="Memuat batch B2B…" />
      </div>
    );
  }

  if (loadFailed && batches.length === 0) return <LoadFailed what="Batch B2B" onRetry={() => void load()} />;

  if (batches.length === 0) {
    return (
      <div className="text-center py-16 text-ds-ink3">
        <Building2 size={48} className="mx-auto mb-3 opacity-60" />
        <p className="text-sm font-bold">Belum ada batch B2B yang ditugaskan ke Anda.</p>
        <p className="text-xs mt-1">Batch akan muncul di sini setelah admin SurePath menugaskannya dan nasabah membayar.</p>
      </div>
    );
  }

  return (
    <div className="py-1 space-y-3">
      {loadFailed && <ListOutdated what="Batch B2B" onRetry={() => void load()} />}
      {batches.map(b => {
        const safeMasterUrl = safeExternalUrl(b.master_policy_signed_url);
        return (
        <div key={b.id} className="bg-ds-card border border-ds-border rounded-[1.5rem] shadow-ds-sm p-4 space-y-3 hover:border-ds-green/40 hover:shadow-ds-md transition-all">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-2xs font-black px-2 py-0.5 rounded-full bg-ds-card2 text-ds-ink2">{b.batch_number}</span>
                <span className={`text-2xs font-black uppercase px-2.5 py-0.5 rounded-full ${b.status === 'ISSUED' ? 'bg-ds-admin-forest text-white' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}`}>
                  {b.status === 'ISSUED' ? 'Terbit' : 'Menunggu Polis'}
                </span>
              </div>
              <p className="font-bold text-ds-ink text-sm mt-1">{b.company_name}</p>
              <p className="text-xs text-ds-ink3 tabular-nums">{b.item_count} unit · {fmtIDR(b.total_amount)} · {fmtDate(b.created_at)}</p>
            </div>
          </div>

          {/* v2.55.0 — periode pertanggungan unit, untuk menerbitkan polis induk. */}
          {b.period_summary?.start_min && b.period_summary.end_max && (
            <div className="rounded-xl bg-ds-card2 border border-ds-border p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-xs text-ds-ink3">
                <CalendarDays size={14} strokeWidth={1.75} /> Periode pertanggungan
              </p>
              <p className="text-sm font-semibold text-ds-ink tabular-nums">
                {formatPeriodDay(b.period_summary.start_min)} – {formatPeriodDay(b.period_summary.end_max)}
              </p>
              <div className="flex flex-wrap gap-1">
                {Object.entries(b.period_summary.terms)
                  .sort(([a], [c]) => Number(a) - Number(c))
                  .map(([months, count]) => (
                    <span
                      key={months}
                      className={`rounded-full px-2 py-0.5 text-2xs font-semibold tabular-nums ${Number(months) > 12 ? 'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200' : 'bg-ds-card text-ds-ink2 border border-ds-border'}`}
                    >
                      {count} unit · {periodLengthLabel(Number(months))}
                    </span>
                  ))}
              </div>
              {b.period_summary.multi_year_units > 0 && (
                <p className="text-2xs text-ds-ink3 leading-snug">
                  {b.period_summary.multi_year_units} unit multi-tahun
                  {(b.period_summary.multi_year_depreciation ?? 0) > 0
                    ? `: nilai pertanggungan turun ${Math.round((b.period_summary.multi_year_depreciation ?? 0) * 100)}% per tahun`
                    : ''}. Premi seluruh tahun sudah dibayar di depan.
                </p>
              )}
            </div>
          )}

          {b.status === 'ISSUED' ? (
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={13} /> Polis {b.master_policy_number}
              </span>
              {safeMasterUrl && (
                <a href={safeMasterUrl} target="_blank" rel="noopener noreferrer"
                  className="adm-press flex items-center gap-1 text-ds-admin-forest dark:text-emerald-400 hover:underline font-bold">
                  <Download size={12} /> Unduh
                </a>
              )}
            </div>
          ) : issuingId === b.id ? (
            <div className="p-3.5 bg-ds-card2 border border-ds-border rounded-2xl space-y-2.5">
              <div>
                <label className="block text-2xs font-bold text-ds-ink3 mb-1">Nomor Polis Induk</label>
                <input value={policyNumber} onChange={e => setPolicyNumber(e.target.value)}
                  placeholder="e.g. POL-TLO-2026-XXXXX"
                  className="w-full px-3 py-2 rounded-xl bg-ds-card border border-ds-border text-sm text-ds-ink focus:outline-none focus:border-ds-admin-forest" />
              </div>
              <div>
                <label className="block text-2xs font-bold text-ds-ink3 mb-1">Dokumen Polis Induk (PDF, maks 15 MB)</label>
                {pendingFile && <p className="text-2xs text-emerald-700 dark:text-emerald-400 mb-1 flex items-center gap-1"><CheckCircle2 size={11} /> {pendingFile.name}</p>}
                <label className="adm-press flex items-center gap-2 px-3 py-2 rounded-xl bg-ds-admin-forest text-white text-xs font-bold cursor-pointer w-fit">
                  <Upload size={13} />
                  {pendingFile ? 'Ganti Dokumen' : 'Pilih Dokumen'}
                  <input type="file" accept=".pdf,application/pdf" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleSelectFile(f); }} />
                </label>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); void handleSubmit(b.id); }}
                  disabled={submitting || !pendingFile}
                  className="adm-ripple adm-press flex-1 py-2.5 rounded-xl bg-ds-admin-forest text-white font-bold text-xs disabled:opacity-40 flex items-center justify-center gap-1.5"
                >
                  {submitting ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                  Terbitkan
                </button>
                <button
                  type="button"
                  onClick={() => setIssuingId(null)}
                  className="adm-press px-4 py-2.5 rounded-xl bg-ds-card border border-ds-border text-ds-ink2 font-semibold text-xs"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); startIssue(b); }}
              className="adm-ripple adm-press w-full py-2.5 rounded-xl bg-ds-card2 border border-ds-border text-ds-admin-forest dark:text-emerald-400 font-bold text-xs flex items-center justify-center gap-1.5 hover:border-ds-admin-forest/40"
            >
              <FileText size={13} /> Terbitkan Polis Induk
            </button>
          )}
        </div>
        );
      })}
      <p className="text-2xs text-ds-ink3 text-center flex items-center justify-center gap-1 pt-1">
        <AlertTriangle size={11} /> Dokumen hanya terlihat oleh Anda dan admin SurePath — bukan tautan publik.
      </p>
    </div>
  );
};

export default InsurerBulkBatches;
