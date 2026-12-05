// B2BDocuments — pusat dokumen klien B2B dengan URL bertanda tangan (5 menit),
// validasi protokol tautan (safeExternalUrl), dan dukungan dark mode.

import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Download, FolderOpen, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { Language } from '../../types';
import { getMyB2BBatchesWithDocuments, type SpB2BBatchWithSignedUrl } from '../../services/b2bBulk';
import { formatIDR } from '../car-wizard/WizardUI';
import { safeExternalUrl } from '../../services/b2bSecurity';
import { B2BGlass, B2BPill, B2BSectionHeader, B2BSearchInput, type B2BPillTone } from './dashboard/ui';

interface Props { lang: Language }

const STATUS_TONE: Record<string, B2BPillTone> = {
  DRAFT:     'neutral',
  SUBMITTED: 'info',
  INVOICED:  'warn',
  PAID:      'success',
  ISSUED:    'success',
  CANCELLED: 'danger',
};

const STATUS_LABEL: Record<string, { id: string; en: string }> = {
  DRAFT:     { id: 'Draf',       en: 'Draft' },
  SUBMITTED: { id: 'Diajukan',   en: 'Submitted' },
  INVOICED:  { id: 'Ditagih',    en: 'Invoiced' },
  PAID:      { id: 'Lunas',      en: 'Paid' },
  ISSUED:    { id: 'Terbit',     en: 'Issued' },
  CANCELLED: { id: 'Batal',      en: 'Cancelled' },
};

const fmtDate = (iso: string | null | undefined, lang: Language) =>
  iso ? new Date(iso).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
  }) : '—';

const B2BDocuments: React.FC<Props> = ({ lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [batches, setBatches] = useState<SpB2BBatchWithSignedUrl[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [onlyIssued, setOnlyIssued] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await getMyB2BBatchesWithDocuments();
    setBatches(data);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    let rows = batches;
    if (onlyIssued) rows = rows.filter(b => b.status === 'ISSUED' && !!safeExternalUrl(b.master_policy_signed_url));
    const q = query.trim().toLowerCase();
    if (q) {
      rows = rows.filter(b =>
        (b.batch_number?.toLowerCase().includes(q)) ||
        (b.master_policy_number?.toLowerCase().includes(q)) ||
        (b.insurer_name?.toLowerCase().includes(q))
      );
    }
    return rows;
  }, [batches, query, onlyIssued]);

  const availableCount = batches.filter(b => b.status === 'ISSUED' && !!safeExternalUrl(b.master_policy_signed_url)).length;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-24">
      <B2BGlass className="p-6">
        <B2BSectionHeader
          title={t('Documents Center', 'Pusat Dokumen')}
          subtitle={t(
            `${availableCount} master policy document(s) available for download.`,
            `${availableCount} polis induk tersedia untuk diunduh.`,
          )}
          action={
            <button
              type="button"
              onClick={load}
              disabled={loading}
              aria-label={t('Reload', 'Muat ulang')}
              className="inline-flex items-center gap-1.5 text-2xs font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-50 px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              {t('Refresh Signed Links', 'Perbarui Tautan')}
            </button>
          }
        />

        <div className="flex gap-3 flex-wrap items-center pt-2">
          <B2BSearchInput
            value={query}
            onChange={setQuery}
            placeholder={t('Search batch, master policy, insurer…', 'Cari batch, nomor polis, asuransi…')}
            className="flex-1 min-w-[240px]"
          />
          <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyIssued}
              onChange={e => setOnlyIssued(e.target.checked)}
              className="accent-indigo-600"
            />
            {t('Issued only', 'Hanya yang terbit')}
          </label>
        </div>
      </B2BGlass>

      {loading && batches.length === 0 ? (
        <B2BGlass className="p-10 text-center text-sm text-slate-500">
          {t('Loading documents…', 'Memuat dokumen…')}
        </B2BGlass>
      ) : filtered.length === 0 ? (
        <B2BGlass className="p-14 text-center">
          <FolderOpen size={32} className="mx-auto text-slate-400 mb-3" />
          <p className="text-sm text-slate-500">
            {batches.length === 0
              ? t('No batches yet.', 'Belum ada batch.')
              : onlyIssued && availableCount === 0
                ? t('No issued master policies yet.', 'Belum ada polis induk yang terbit.')
                : t('No documents match this filter.', 'Tidak ada dokumen sesuai filter.')}
          </p>
        </B2BGlass>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 b2b-stagger">
          {filtered.map((b) => {
            const label = STATUS_LABEL[b.status] ?? { id: b.status, en: b.status };
            const tone = STATUS_TONE[b.status] ?? 'neutral';
            const safeUrl = safeExternalUrl(b.master_policy_signed_url);
            const canDownload = b.status === 'ISSUED' && !!safeUrl;
            const expired = !!b.master_policy_document_url && b.master_policy_document_url.startsWith('http');
            return (
              <B2BGlass key={b.id} className="p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="text-sm font-black text-slate-900 truncate" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12 }}>
                        {b.batch_number}
                      </p>
                      <B2BPill tone={tone}>
                        {lang === Language.EN ? label.en : label.id}
                      </B2BPill>
                    </div>
                    <p className="text-xs text-slate-600 truncate">{b.company_name}</p>
                    <p className="text-2xs text-slate-500 mt-0.5 tabular-nums">
                      {t('Items', 'Unit')}: {b.item_count} · {formatIDR(b.total_amount ?? 0)}
                    </p>
                  </div>
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(99,102,241,0.10)' }}>
                    <FileText size={16} className="text-indigo-600" />
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50/70 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Shield size={11} className="text-emerald-600 flex-shrink-0" />
                      <p className="text-2xs font-black uppercase tracking-widest text-slate-500">
                        {t('Master Policy', 'Polis Induk')}
                      </p>
                    </div>
                    {b.master_policy_number ? (
                      <p className="text-xs font-bold text-slate-900 truncate" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
                        {b.master_policy_number}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 italic">{t('Not yet issued', 'Belum terbit')}</p>
                    )}
                    <p className="text-2xs text-slate-500 mt-0.5">
                      {b.insurer_name ?? t('Insurer not assigned', 'Asuransi belum ditugaskan')}
                      {b.issued_at && ` · ${fmtDate(b.issued_at, lang)}`}
                    </p>
                  </div>
                  {canDownload && safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-2xs font-black uppercase tracking-widest text-white transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                      style={{ background: 'linear-gradient(115deg, #4338ca 0%, #4f46e5 100%)' }}
                    >
                      <Download size={12} /> {t('Download', 'Unduh')}
                    </a>
                  ) : expired ? (
                    <span className="flex-shrink-0 inline-flex items-center gap-1 text-2xs font-bold text-amber-700" title={t('Legacy URL; please re-request from SurePath.', 'URL lama; hubungi SurePath untuk terbitkan ulang.')}>
                      <AlertTriangle size={12} /> {t('Legacy', 'Lama')}
                    </span>
                  ) : null}
                </div>
              </B2BGlass>
            );
          })}
        </div>
      )}

      <p className="text-2xs text-slate-500 leading-relaxed text-center">
        {t(
          'Download links are encrypted, signed URLs valid for 5 minutes. Click "Refresh Signed Links" to renew them.',
          'Tautan unduh adalah URL terenkripsi bertanda tangan yang berlaku 5 menit. Klik "Perbarui Tautan" untuk memperbarui.',
        )}
      </p>
    </div>
  );
};

export default B2BDocuments;
