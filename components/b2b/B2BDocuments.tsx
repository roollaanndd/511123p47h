// B2BDocuments — pusat dokumen klien B2B. URL bertanda tangan (berlaku 5 menit)
// diminta saat dokumen dibuka, bukan saat layar dimuat, sehingga tautan tidak
// pernah sudah mati ketika dipilih. Validasi protokol tautan (safeExternalUrl).

import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Download, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { Language } from '../../types';
import {
  getMyB2BBatchesWithDocuments, getMyB2BMasterPolicyUrl, b2bFriendlyError,
  type SpB2BBatchWithSignedUrl,
} from '../../services/b2bBulk';
import { formatIDR } from '../car-wizard/WizardUI';
import { safeExternalUrl } from '../../services/b2bSecurity';
import {
  B2BGlass, B2BPill, B2BSectionHeader, B2BSearchInput, B2BCardGridSkeleton, B2BButton, B2BLoadErrorState,
  useB2BToast, type B2BPillTone, humanizeStatus,
} from './dashboard/ui';
import { EmptyState } from '../ui/EmptyState';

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

/** Dokumen polis induk tersedia bila batch terbit dan path penyimpanannya ada (bukan URL lama). */
const hasStoredDocument = (b: SpB2BBatchWithSignedUrl) =>
  b.status === 'ISSUED' && !!b.master_policy_document_url && !b.master_policy_document_url.startsWith('http');

const B2BDocuments: React.FC<Props> = ({ lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const toast = useB2BToast();
  const [batches, setBatches] = useState<SpB2BBatchWithSignedUrl[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [onlyIssued, setOnlyIssued] = useState(true);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getMyB2BBatchesWithDocuments();
      setBatches(data);
    } catch (err) {
      setLoadError(b2bFriendlyError(err, lang === Language.EN));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  // Tandatangani saat dibuka: jendela dibuka dulu secara sinkron (agar tidak
  // diblokir pemblokir pop-up), lalu diarahkan ke URL segar dari server.
  const openDocument = async (b: SpB2BBatchWithSignedUrl) => {
    if (openingId) return;
    setOpeningId(b.id);
    const win = window.open('', '_blank');
    try {
      const url = safeExternalUrl(await getMyB2BMasterPolicyUrl(b.id));
      if (!url) throw new Error('Dokumen belum tersedia.');
      if (win) {
        win.opener = null;
        win.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      win?.close();
      toast.error(b2bFriendlyError(err, lang === Language.EN));
    } finally {
      setOpeningId(null);
    }
  };

  const filtered = useMemo(() => {
    let rows = batches;
    if (onlyIssued) rows = rows.filter(hasStoredDocument);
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

  const availableCount = batches.filter(hasStoredDocument).length;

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
              className="inline-flex items-center gap-1.5 text-2xs font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-50 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              {t('Reload', 'Muat ulang')}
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
          <label className="flex items-center gap-2 text-xs font-bold text-neutral-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyIssued}
              onChange={e => setOnlyIssued(e.target.checked)}
              className="accent-emerald-600"
            />
            {t('Issued only', 'Hanya yang terbit')}
          </label>
        </div>
      </B2BGlass>

      {loading && batches.length === 0 ? (
        <B2BCardGridSkeleton count={4} />
      ) : loadError && batches.length === 0 ? (
        <B2BGlass className="p-6">
          <B2BLoadErrorState
            title={t('Documents could not be loaded', 'Dokumen belum bisa dimuat')}
            message={loadError}
            retryLabel={t('Try again', 'Coba lagi')}
            retrying={loading}
            onRetry={() => void load()}
          />
        </B2BGlass>
      ) : filtered.length === 0 ? (
        <B2BGlass className="p-6">
          <EmptyState
            title={batches.length === 0
              ? t('No batches yet.', 'Belum ada batch.')
              : onlyIssued && availableCount === 0
                ? t('No issued master policies yet.', 'Belum ada polis induk yang terbit.')
                : t('No documents match this filter.', 'Tidak ada dokumen sesuai filter.')}
          />
        </B2BGlass>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 b2b-stagger">
          {filtered.map((b) => {
            const label = STATUS_LABEL[b.status] ?? { id: humanizeStatus(b.status), en: humanizeStatus(b.status) };
            const tone = STATUS_TONE[b.status] ?? 'neutral';
            const canDownload = hasStoredDocument(b);
            const expired = !!b.master_policy_document_url && b.master_policy_document_url.startsWith('http');
            return (
              <B2BGlass key={b.id} className="p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="text-sm font-black text-neutral-900 truncate" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12 }}>
                        {b.batch_number}
                      </p>
                      <B2BPill tone={tone}>
                        {lang === Language.EN ? label.en : label.id}
                      </B2BPill>
                    </div>
                    <p className="text-xs text-neutral-600 truncate">{b.company_name}</p>
                    <p className="text-2xs text-neutral-500 mt-0.5 tabular-nums">
                      {t('Items', 'Unit')}: {b.item_count} · {formatIDR(b.total_amount ?? 0)}
                    </p>
                  </div>
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(24,112,56,0.10)' }}>
                    <FileText size={16} className="text-emerald-600" />
                  </div>
                </div>

                <div className="rounded-xl bg-neutral-50/70 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Shield size={11} className="text-emerald-600 flex-shrink-0" />
                      <p className="text-2xs font-black uppercase tracking-widest text-neutral-500">
                        {t('Master Policy', 'Polis Induk')}
                      </p>
                    </div>
                    {b.master_policy_number ? (
                      <p className="text-xs font-bold text-neutral-900 truncate" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
                        {b.master_policy_number}
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-500 italic">{t('Not yet issued', 'Belum terbit')}</p>
                    )}
                    <p className="text-2xs text-neutral-500 mt-0.5">
                      {b.insurer_name ?? t('Insurer not assigned', 'Asuransi belum ditugaskan')}
                      {b.issued_at && ` · ${fmtDate(b.issued_at, lang)}`}
                    </p>
                  </div>
                  {canDownload ? (
                    <B2BButton
                      variant="primary"
                      icon={Download}
                      loading={openingId === b.id}
                      disabled={!!openingId && openingId !== b.id}
                      onClick={() => void openDocument(b)}
                      className="flex-shrink-0 whitespace-nowrap"
                    >
                      {t('Download', 'Unduh')}
                    </B2BButton>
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

      <p className="text-2xs text-neutral-500 leading-relaxed text-center">
        {t(
          'Each download opens a fresh secure link that is valid for 5 minutes.',
          'Setiap kali Anda memilih Unduh, kami membuat tautan aman baru yang berlaku 5 menit.',
        )}
      </p>
    </div>
  );
};

export default B2BDocuments;
