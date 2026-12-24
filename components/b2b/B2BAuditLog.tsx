// B2BAuditLog — riwayat aktivitas akun klien B2B dengan filter kategori,
// pencarian, dan masking privasi operator (selaras dengan server-side scrub).

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { History, RefreshCw, User, Shield, FileText, Download as DownloadIcon, FileCheck } from 'lucide-react';
import { Language } from '../../types';
import { getMyB2BActivity, b2bFriendlyError, type SpB2BActivityEntry } from '../../services/b2bBulk';
import {
  B2BGlass, B2BPill, B2BSectionHeader, B2BFilterTabs, B2BSearchInput, B2BListSkeleton,
  B2BLoadErrorState,
  type B2BPillTone, type B2BFilterOption,
} from './dashboard/ui';

interface Props { lang: Language }

type CategoryKey = 'ALL' | 'BATCH' | 'PAYMENT' | 'QUOTE';

const ACTION_LABEL: Record<string, { id: string; en: string }> = {
  bulk_batch_created:                  { id: 'Pengajuan impor massal',     en: 'Bulk batch created' },
  bulk_batch_viewed:                   { id: 'Detail batch dibuka',        en: 'Batch viewed' },
  bulk_batch_cancelled:                { id: 'Batch dibatalkan',           en: 'Batch cancelled' },
  bulk_batch_cancelled_by_admin:       { id: 'Batch dibatalkan admin',     en: 'Batch cancelled by team' },
  bulk_batch_expired:                  { id: 'Batch kedaluwarsa otomatis', en: 'Batch auto-expired' },
  bulk_invoice_created:                { id: 'Invoice dibuat',             en: 'Invoice created' },
  bulk_paid:                           { id: 'Pembayaran diterima',        en: 'Payment received' },
  bulk_invoice_expired:                { id: 'Invoice kedaluwarsa',        en: 'Invoice expired' },
  bulk_insurer_assigned:               { id: 'Asuransi ditugaskan',        en: 'Insurer assigned' },
  bulk_master_policy_issued:           { id: 'Polis induk terbit',         en: 'Master policy issued' },
  bulk_insurer_uploaded_master_policy: { id: 'Polis induk diunggah',       en: 'Master policy uploaded' },
  bulk_source_file_downloaded:         { id: 'File sumber diunduh',        en: 'Source file downloaded' },
  quote_decided:                       { id: 'Keputusan penawaran',        en: 'Quote decided' },
};

const ACTOR_TONE: Record<string, B2BPillTone> = {
  B2B_CLIENT:   'info',
  ADMIN:        'accent',
  MASTER_ADMIN: 'accent',
  INSURER:      'warn',
  SYSTEM:       'neutral',
};

const actorLabel = (role: string | null, lang: Language): string => {
  const en = lang === Language.EN;
  switch (role) {
    case 'B2B_CLIENT':   return en ? 'You' : 'Anda';
    case 'ADMIN':
    case 'MASTER_ADMIN': return en ? 'SurePath Team' : 'Tim SurePath';
    case 'INSURER':      return en ? 'Insurer' : 'Asuransi';
    case 'SYSTEM':       return 'System';
    default:             return role ?? 'System';
  }
};

const actionCategory = (action: string): CategoryKey => {
  if (action.includes('paid') || action.includes('invoice')) return 'PAYMENT';
  if (action.includes('quote')) return 'QUOTE';
  return 'BATCH';
};

const actionIcon = (action: string) => {
  if (action.includes('quote')) return FileCheck;
  if (action.startsWith('bulk_paid') || action.includes('invoice')) return FileText;
  if (action.includes('download')) return DownloadIcon;
  if (action.includes('policy') || action.includes('insurer')) return Shield;
  return History;
};

const fmtTime = (iso: string, lang: Language) => {
  const d = new Date(iso);
  return d.toLocaleString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};

const B2BAuditLog: React.FC<Props> = ({ lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [entries, setEntries] = useState<SpB2BActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('ALL');
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState('');

  const PAGE_SIZE = 50;

  const load = useCallback(async (reset = false) => {
    setLoading(true);
    setLoadError('');
    const nextOffset = reset ? 0 : offset;
    try {
      const batch = await getMyB2BActivity({ limit: PAGE_SIZE, offset: nextOffset });
      setEntries(prev => reset ? batch : [...prev, ...batch]);
      setHasMore(batch.length === PAGE_SIZE);
      setOffset(nextOffset + batch.length);
    } catch (err) {
      setLoadError(b2bFriendlyError(err, lang === Language.EN));
    } finally {
      setLoading(false);
    }
  }, [offset, lang]);

  useEffect(() => { void load(true); }, []);

  const filterOptions: Array<B2BFilterOption<CategoryKey>> = useMemo(() => [
    { id: 'ALL',     label: t('All', 'Semua'),                 count: entries.length },
    { id: 'BATCH',   label: t('Batches & Policy', 'Batch & Polis'), count: entries.filter(e => actionCategory(e.action) === 'BATCH').length },
    { id: 'PAYMENT', label: t('Payments', 'Pembayaran'),       count: entries.filter(e => actionCategory(e.action) === 'PAYMENT').length },
    { id: 'QUOTE',   label: t('Quotes', 'Penawaran'),          count: entries.filter(e => actionCategory(e.action) === 'QUOTE').length },
  ], [entries, lang]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(e => {
      if (category !== 'ALL' && actionCategory(e.action) !== category) return false;
      if (!q) return true;
      const lbl = ACTION_LABEL[e.action];
      return (
        (e.summary ?? '').toLowerCase().includes(q) ||
        (e.batch_number ?? '').toLowerCase().includes(q) ||
        (lbl?.id.toLowerCase().includes(q) ?? false) ||
        (lbl?.en.toLowerCase().includes(q) ?? false)
      );
    });
  }, [entries, category, search]);

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-24">
      <B2BGlass className="p-6">
        <B2BSectionHeader
          title={t('Activity Log', 'Riwayat Aktivitas')}
          subtitle={t(
            'Every action on your account, with a timestamp.',
            'Setiap tindakan pada akun Anda, berikut stempel waktunya.',
          )}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <B2BSearchInput
                value={search}
                onChange={setSearch}
                placeholder={t('Search log or batch…', 'Cari log atau batch…')}
                className="w-44 sm:w-52"
              />
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={loading}
                aria-label={t('Reload', 'Muat ulang')}
                className="inline-flex items-center gap-1.5 text-2xs font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-50 px-2 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                {t('Reload', 'Muat ulang')}
              </button>
            </div>
          }
        />

        <B2BFilterTabs
          options={filterOptions}
          value={category}
          onChange={setCategory}
          layoutId="b2b-audit-filter"
          className="mb-4"
        />

        {loading && entries.length === 0 ? (
          <B2BListSkeleton rows={5} />
        ) : loadError && entries.length === 0 ? (
          <B2BLoadErrorState
            title={t('Activity could not be loaded', 'Riwayat aktivitas belum bisa dimuat')}
            message={loadError}
            retryLabel={t('Try again', 'Coba lagi')}
            retrying={loading}
            onRetry={() => void load(true)}
          />
        ) : visible.length === 0 ? (
          <div className="py-14 text-center">
            <History size={28} className="mx-auto text-neutral-400 mb-2" />
            <p className="text-sm text-neutral-500">
              {entries.length === 0
                ? t('No activity yet. Create a submission or batch to get started.',
                    'Belum ada aktivitas. Buat pengajuan atau batch untuk memulai.')
                : t('No activity matches your filter.', 'Tidak ada aktivitas sesuai filter.')}
            </p>
          </div>
        ) : (
          <ol className="space-y-2 b2b-stagger">
            {visible.map((e) => {
              const label = ACTION_LABEL[e.action];
              const Icon = actionIcon(e.action);
              const tone = ACTOR_TONE[e.actor_role ?? 'SYSTEM'] ?? 'neutral';
              return (
                <li key={e.id} className="flex items-start gap-3 p-3.5 rounded-xl hover:bg-white/60 transition-colors border border-neutral-200/70">
                  <div
                    className="flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: 'rgba(24,112,56,0.10)' }}
                  >
                    <Icon size={14} className="text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-neutral-900 truncate">
                        {label ? (lang === Language.EN ? label.en : label.id) : e.action}
                      </p>
                      <B2BPill tone={tone}>
                        <User size={10} className="inline mr-1" />
                        {actorLabel(e.actor_role, lang)}
                      </B2BPill>
                      {e.batch_number && (
                        <span className="font-mono text-2xs font-bold text-neutral-500">{e.batch_number}</span>
                      )}
                    </div>
                    {e.summary && (
                      <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">{e.summary}</p>
                    )}
                    <p className="text-2xs text-neutral-500 mt-1 tabular-nums">
                      {fmtTime(e.created_at, lang)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {loadError && entries.length > 0 && (
          <p role="alert" className="pt-4 text-center text-xs font-medium text-rose-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load(false)} className="font-bold underline underline-offset-2">
              {t('Try again', 'Coba lagi')}
            </button>
          </p>
        )}

        {hasMore && entries.length > 0 && !loadError && (
          <div className="pt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void load(false)}
              disabled={loading}
              className="text-xs font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-50"
            >
              {loading ? t('Loading…', 'Memuat…') : t('Load older', 'Muat lebih lama')}
            </button>
          </div>
        )}
      </B2BGlass>

      <p className="text-2xs text-neutral-500 leading-relaxed text-center">
        {t(
          'Internal staff details, IPs, and storage paths are scrubbed server-side to protect privacy.',
          'Detail staf internal, alamat IP, dan path penyimpanan disaring di server demi privasi.',
        )}
      </p>
    </div>
  );
};

export default B2BAuditLog;
