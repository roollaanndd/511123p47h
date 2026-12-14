// B2BQuotes — insurer quotes list as a data table, with side-panel detail,
// expiry countdown, side-by-side quote comparison, and confirmation dialog
// before irreversible Accept/Reject decisions.

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileDown, ThumbsUp, ThumbsDown, FileText, AlertTriangle, RefreshCw,
  Scale, Clock, CheckCircle2,
} from 'lucide-react';
import { Language } from '../../types';
import {
  getB2BQuotes, getAllB2BQuotes, updateB2BQuoteStatus, type SpB2BQuote,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromB2BQuote } from '../../services/quotationSlipAdapter';
import {
  B2BGlass, B2BTable, B2BPill, B2BSectionHeader, B2BSearchInput,
  B2BSidePanel, B2BButton, B2BFilterTabs, B2BConfirmModal, useB2BToast,
  type B2BColumn, type B2BPillTone, type B2BFilterOption,
  humanizeStatus,
} from './dashboard/ui';
import { B2BInvoiceButton } from './B2BInvoiceButton';

interface Props {
  clientId: string;
  lang: Language;
  companyName?: string;
  allClients?: boolean;
  companyByClient?: Record<string, string>;
  onQuoteChanged?: () => void;
}

const STATUS_MAP: Record<string, { tone: B2BPillTone; en: string; id: string }> = {
  PENDING:  { tone: 'warn',    en: 'Pending',  id: 'Menunggu keputusan' },
  ACCEPTED: { tone: 'success', en: 'Accepted', id: 'Diterima' },
  REJECTED: { tone: 'danger',  en: 'Rejected', id: 'Ditolak' },
};

const COVERAGE_LABEL: Record<string, [en: string, id: string]> = {
  coverage_type: ['Coverage type', 'Jenis pertanggungan'],
  deductible:    ['Deductible', 'Risiko sendiri'],
  unit_count:    ['Units', 'Jumlah unit'],
  sum_insured:   ['Sum insured', 'Nilai pertanggungan'],
  period_months: ['Period', 'Periode'],
  territory:     ['Territory', 'Wilayah'],
};
const COVERAGE_TYPE_LABEL: Record<string, string> = {
  COMPREHENSIVE: 'Komprehensif', TLO: 'Total Loss Only (TLO)',
};
const MONEY_KEYS = new Set(['deductible', 'sum_insured', 'premium', 'premium_amount']);

const coverageLabel = (key: string, lang: Language) => {
  const pair = COVERAGE_LABEL[key];
  if (!pair) return key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  return lang === Language.EN ? pair[0] : pair[1];
};
const coverageValue = (key: string, value: unknown) => {
  if (typeof value === 'number' && MONEY_KEYS.has(key)) return formatIDR(value);
  if (typeof value === 'number') return value.toLocaleString('id-ID');
  if (typeof value === 'string') return COVERAGE_TYPE_LABEL[value] ?? value;
  return String(value);
};

const fmtDate = (iso?: string | null, lang: Language = Language.ID) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
};

function daysUntilValid(validUntil?: string | null): number | null {
  if (!validUntil) return null;
  const ms = Date.parse(validUntil);
  if (!Number.isFinite(ms)) return null;
  return Math.ceil((ms - Date.now()) / 86_400_000);
}

const B2BQuotes: React.FC<Props> = ({
  clientId, lang, companyName, allClients, companyByClient, onQuoteChanged,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const toast = useB2BToast();
  const [quotes, setQuotes] = useState<SpB2BQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SpB2BQuote | null>(null);
  const [pendingDecision, setPendingDecision] = useState<'ACCEPTED' | 'REJECTED' | null>(null);
  const [acting, setActing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const silentNextRef = React.useRef(false);
  const load = async (silent = false) => {
    if (!allClients && !clientId) return;
    if (!silent) setLoading(true);
    setLoadError(false);
    try {
      const data = allClients ? await getAllB2BQuotes() : await getB2BQuotes(clientId);
      setQuotes(data);
    } catch (err) {
      console.error('Unable to load B2B quotes:', err);
      if (!silent) setLoadError(true);
    } finally {
      if (!silent) setLoading(false);
    }
  };
  useEffect(() => {
    const silent = silentNextRef.current;
    silentNextRef.current = false;
    void load(silent);
  }, [clientId, allClients, reloadKey]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        silentNextRef.current = true;
        setReloadKey(k => k + 1);
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const executeDecision = async (status: 'ACCEPTED' | 'REJECTED') => {
    if (!selected) return;
    setActing(true);
    const ok = await updateB2BQuoteStatus(selected.id, status);
    setActing(false);
    setPendingDecision(null);
    if (ok) {
      setQuotes(prev => prev.map(q => q.id === selected.id ? { ...q, status } : q));
      setSelected(prev => prev ? { ...prev, status } : prev);
      onQuoteChanged?.();
      toast.success(
        status === 'ACCEPTED'
          ? t('Quote accepted. Insurer will be notified.', 'Penawaran diterima. Penanggung akan diberi tahu.')
          : t('Quote rejected.', 'Penawaran ditolak.'),
      );
    } else {
      toast.error(t('Failed to update quote. It may have expired or already been decided.', 'Gagal memperbarui penawaran. Penawaran mungkin kedaluwarsa atau sudah diputuskan.'));
    }
  };

  const handleDownload = async () => {
    if (!selected || downloading) return;
    setDownloading(true);
    try {
      const resolvedCompany = companyByClient?.[selected.client_id] ?? companyName;
      await publishAndDownloadQuotation(
        fromB2BQuote(selected, resolvedCompany),
        { sourceApp: 'B2B', totalPremiumNumeric: selected.premium_amount ?? undefined },
      );
    } catch (err) {
      console.error('Quotation slip download failed:', err);
      toast.error(t('Failed to download PDF.', 'Gagal mengunduh PDF penawaran.'));
    } finally {
      setDownloading(false);
    }
  };

  const counts = useMemo(() => ({
    ALL: quotes.length,
    PENDING: quotes.filter(q => q.status === 'PENDING').length,
    ACCEPTED: quotes.filter(q => q.status === 'ACCEPTED').length,
    REJECTED: quotes.filter(q => q.status === 'REJECTED').length,
  }), [quotes]);

  const filterOptions: B2BFilterOption[] = useMemo(() => [
    { id: 'ALL',      label: t('All', 'Semua'),        count: counts.ALL },
    { id: 'PENDING',  label: t('Pending', 'Menunggu'), count: counts.PENDING },
    { id: 'ACCEPTED', label: t('Accepted', 'Diterima'),count: counts.ACCEPTED },
    { id: 'REJECTED', label: t('Rejected', 'Ditolak'), count: counts.REJECTED },
  ], [counts, lang]);

  const filtered = quotes
    .filter(q => filter === 'ALL' || q.status === filter)
    .filter(q => {
      if (!search) return true;
      const needle = search.toLowerCase();
      const insurer = (q.insurer_name ?? '').toLowerCase();
      const company = (companyByClient?.[q.client_id] ?? '').toLowerCase();
      return insurer.includes(needle) || company.includes(needle);
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Quotes eligible for side-by-side comparison (top 4 newest or pending)
  const comparableQuotes = useMemo(() => {
    const pendingList = quotes.filter(q => q.status === 'PENDING');
    const source = pendingList.length >= 2 ? pendingList : quotes;
    return source.slice(0, 4);
  }, [quotes]);
  const lowestPremium = useMemo(() => {
    const nums = comparableQuotes.map(q => Number(q.premium_amount ?? 0)).filter(n => n > 0);
    return nums.length > 0 ? Math.min(...nums) : null;
  }, [comparableQuotes]);

  const columns: B2BColumn<SpB2BQuote>[] = [
    {
      key: 'insurer', header: t('Insurer', 'Penanggung'),
      render: (q) => (
        <div>
          <div className="font-bold text-neutral-900">{q.insurer_name ?? t('Insurer', 'Penanggung')}</div>
          {allClients && companyByClient?.[q.client_id] && (
            <div className="text-2xs text-neutral-500 mt-0.5 truncate max-w-[180px]">
              {companyByClient[q.client_id]}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'premium', header: t('Annual Premium', 'Premi Tahunan'), align: 'right',
      render: (q) => (
        <span className="font-black text-emerald-700 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12 }}>
          {formatIDR(q.premium_amount ?? 0)}
        </span>
      ),
    },
    {
      key: 'valid', header: t('Valid Until', 'Berlaku s.d.'), align: 'right', hideBelow: 'lg',
      render: (q) => {
        const days = daysUntilValid(q.valid_until);
        const expired = days !== null && days < 0;
        const expiringSoon = days !== null && days >= 0 && days <= 3;
        return (
          <div className="text-right">
            <span className={`tabular-nums ${expired ? 'text-rose-600 font-bold' : expiringSoon ? 'text-amber-700 font-bold' : 'text-neutral-500'}`}>
              {fmtDate(q.valid_until, lang)}
            </span>
            {q.status === 'PENDING' && expired && (
              <span className="block text-2xs font-bold text-rose-600">{t('Expired', 'Kedaluwarsa')}</span>
            )}
            {q.status === 'PENDING' && expiringSoon && (
              <span className="block text-2xs font-bold text-amber-600">
                {days === 0 ? t('Ends today', 'Berakhir hari ini') : t(`${days}d left`, `${days} hr lagi`)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (q) => {
        const m = STATUS_MAP[q.status] ?? { tone: 'neutral' as B2BPillTone, en: humanizeStatus(q.status), id: humanizeStatus(q.status) };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  const selectedCompany = selected ? (companyByClient?.[selected.client_id] ?? companyName) : undefined;
  const detailStatus = selected ? (STATUS_MAP[selected.status] ?? null) : null;
  const selectedDaysLeft = selected ? daysUntilValid(selected.valid_until) : null;
  const selectedExpired = selectedDaysLeft !== null && selectedDaysLeft < 0;

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <B2BGlass className="p-6">
        <B2BSectionHeader
          title={allClients ? t('All Client Quotes', 'Penawaran Semua Klien') : t('Insurer Quotes', 'Penawaran Penanggung')}
          subtitle={t(`${filtered.length} of ${quotes.length} total`, `${filtered.length} dari ${quotes.length} total`)}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <B2BSearchInput value={search} onChange={setSearch} placeholder={t('Search insurer…', 'Cari penanggung…')} className="w-48 lg:w-64" />
              {comparableQuotes.length >= 2 && (
                <B2BButton variant="ghost" icon={Scale} onClick={() => setCompareOpen(true)}>
                  {t('Compare', 'Bandingkan')} ({comparableQuotes.length})
                </B2BButton>
              )}
            </div>
          }
        />

        <B2BFilterTabs
          options={filterOptions}
          value={filter}
          onChange={setFilter}
          layoutId="b2b-quotes-filter"
          className="mb-3"
        />

        {loadError ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 flex items-start gap-3">
            <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-bold text-amber-900">{t('Could not load quotes.', 'Penawaran belum dapat dimuat.')}</p>
              <p className="text-xs text-amber-700 mt-1">{t('Check your connection and try again. Nothing was changed.',
                                                              'Periksa koneksi lalu coba lagi. Tidak ada data yang berubah.')}</p>
              <B2BButton variant="ghost" icon={RefreshCw} onClick={() => setReloadKey(k => k + 1)} className="mt-3">
                {t('Try again', 'Coba lagi')}
              </B2BButton>
            </div>
          </div>
        ) : (
          <B2BTable
            columns={columns}
            rows={filtered}
            onRowClick={(q) => setSelected(q)}
            loading={loading}
            empty={t('No quotes match your filter.', 'Tidak ada penawaran dengan filter ini.')}
          />
        )}
      </B2BGlass>

      {/* Quote Detail Panel */}
      <B2BSidePanel
        open={selected !== null}
        onClose={() => { setSelected(null); setActing(false); setPendingDecision(null); }}
        title={selected?.insurer_name ?? t('Insurer', 'Penanggung')}
        subtitle={selectedCompany}
        footer={
          selected && selected.status === 'PENDING' && !allClients && (
            <div className="space-y-2">
              {selectedExpired && (
                <p className="text-2xs font-bold text-rose-600 flex items-center gap-1.5">
                  <Clock size={12} />
                  {t('This quote has expired and can no longer be accepted.', 'Penawaran ini sudah kedaluwarsa dan tidak dapat diterima lagi.')}
                </p>
              )}
              <div className="flex gap-2">
                <B2BButton
                  variant="success"
                  icon={ThumbsUp}
                  onClick={() => setPendingDecision('ACCEPTED')}
                  disabled={acting || selectedExpired}
                  className="flex-1"
                >
                  {t('Accept', 'Terima')}
                </B2BButton>
                <B2BButton
                  variant="danger"
                  icon={ThumbsDown}
                  onClick={() => setPendingDecision('REJECTED')}
                  disabled={acting}
                  className="flex-1"
                >
                  {t('Reject', 'Tolak')}
                </B2BButton>
              </div>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            {/* Premium card */}
            <div className="rounded-xl p-4" style={{ background: 'linear-gradient(115deg, rgba(5,150,105,0.08), rgba(5,150,105,0.04))', border: '1px solid rgba(5,150,105,0.2)' }}>
              <div className="text-2xs font-bold text-emerald-700 uppercase tracking-widest">
                {t('Annual Premium', 'Premi Tahunan')}
              </div>
              <div
                className="text-2xl font-black text-emerald-700 mt-1 tabular-nums"
                style={{ fontFamily: '"JetBrains Mono",monospace', letterSpacing: '-0.02em' }}
              >
                {formatIDR(selected.premium_amount ?? 0)}
              </div>
            </div>

            {/* Status */}
            <div className="flex items-center justify-between">
              <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest">Status</span>
              {detailStatus && (
                <B2BPill tone={detailStatus.tone}>
                  {lang === Language.EN ? detailStatus.en : detailStatus.id}
                </B2BPill>
              )}
            </div>

            {/* Coverage */}
            {Object.keys(selected.coverage_details ?? {}).filter(key => !key.startsWith('__')).length > 0 && (
              <div className="border-t border-neutral-200/70 pt-3">
                <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest mb-2 block">
                  {t('Coverage', 'Pertanggungan')}
                </span>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 space-y-2">
                  {Object.entries(selected.coverage_details).filter(([key]) => !key.startsWith('__')).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 text-xs">
                      <span className="text-neutral-500">{coverageLabel(k, lang)}</span>
                      <span className="font-bold text-neutral-900 text-right">{coverageValue(k, v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Validity + quoted date */}
            <div className="border-t border-neutral-200/70 pt-3 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-neutral-500">{t('Quoted', 'Ditawarkan')}</span>
                <span className="font-bold text-neutral-900">{fmtDate(selected.created_at, lang)}</span>
              </div>
              {selected.valid_until && (
                <div className="flex justify-between text-xs">
                  <span className="text-neutral-500">{t('Valid until', 'Berlaku s.d.')}</span>
                  <span className={`font-bold ${selectedExpired ? 'text-rose-600' : 'text-neutral-900'}`}>
                    {fmtDate(selected.valid_until, lang)}
                  </span>
                </div>
              )}
            </div>

            {/* Terms */}
            {selected.terms && (
              <div className="border-t border-neutral-200/70 pt-3">
                <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-1.5 mb-2">
                  <FileText size={11} />
                  {t('Terms & Conditions', 'Syarat & Ketentuan')}
                </span>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">
                  {selected.terms}
                </div>
              </div>
            )}

            {/* Download PDF + penawaran 1 halaman (bukan tagihan) */}
            <B2BButton
              variant="ghost"
              icon={FileDown}
              onClick={handleDownload}
              loading={downloading}
              className="w-full"
            >
              {downloading ? t('Preparing PDF…', 'Menyiapkan PDF…') : t('Download Quotation (PDF)', 'Unduh Penawaran (PDF)')}
            </B2BButton>
            <B2BInvoiceButton
              mode="QUOTATION"
              data={fromB2BQuote(selected, companyByClient?.[selected.client_id] ?? companyName)}
              lang={lang === Language.EN ? 'en' : 'id'}
              className="w-full"
            />
          </div>
        )}
      </B2BSidePanel>

      {/* Side-by-side Quote Comparison SidePanel */}
      <B2BSidePanel
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title={t('Compare Quotes', 'Perbandingan Penawaran')}
        subtitle={t(`Comparing ${comparableQuotes.length} quotes side-by-side`, `Membandingkan ${comparableQuotes.length} penawaran`)}
      >
        <div className="space-y-3">
          {comparableQuotes.map((q) => {
            const isBest = lowestPremium !== null && Number(q.premium_amount ?? 0) === lowestPremium;
            const st = STATUS_MAP[q.status] ?? { tone: 'neutral' as B2BPillTone, en: humanizeStatus(q.status), id: humanizeStatus(q.status) };
            const details = Object.entries(q.coverage_details ?? {}).filter(([k]) => !k.startsWith('__'));
            return (
              <div
                key={q.id}
                className={`rounded-2xl p-4 border transition-all ${
                  isBest ? 'border-emerald-400 bg-emerald-50/40' : 'border-neutral-200/70 bg-neutral-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-neutral-900">{q.insurer_name ?? t('Insurer', 'Penanggung')}</span>
                      {isBest && (
                        <B2BPill tone="success">
                          <CheckCircle2 size={10} /> {t('Best price', 'Terhemat')}
                        </B2BPill>
                      )}
                    </div>
                    <span className="text-2xs text-neutral-500">{t('Valid until', 'Berlaku s.d.')} {fmtDate(q.valid_until, lang)}</span>
                  </div>
                  <B2BPill tone={st.tone}>{lang === Language.EN ? st.en : st.id}</B2BPill>
                </div>
                <div
                  className="text-xl font-black text-emerald-700 tabular-nums my-2"
                  style={{ fontFamily: '"JetBrains Mono",monospace' }}
                >
                  {formatIDR(q.premium_amount ?? 0)}
                </div>
                {details.length > 0 && (
                  <div className="pt-2 border-t border-neutral-200/70 space-y-1">
                    {details.slice(0, 4).map(([k, v]) => (
                      <div key={k} className="flex justify-between text-2xs">
                        <span className="text-neutral-500">{coverageLabel(k, lang)}</span>
                        <span className="font-bold text-neutral-800">{coverageValue(k, v)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 pt-2 border-t border-neutral-200/70 flex justify-end">
                  <button
                    type="button"
                    onClick={() => { setCompareOpen(false); setSelected(q); }}
                    className="text-2xs font-black uppercase tracking-wider text-emerald-600 hover:text-emerald-800"
                  >
                    {t('Inspect & Decide →', 'Lihat Detail & Putuskan →')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </B2BSidePanel>

      {/* Irreversible Quote Decision Confirmation Modal */}
      <B2BConfirmModal
        open={pendingDecision !== null && selected !== null}
        title={
          pendingDecision === 'ACCEPTED'
            ? t('Accept this quotation?', 'Terima penawaran ini?')
            : t('Reject this quotation?', 'Tolak penawaran ini?')
        }
        description={
          selected && (
            <>
              {pendingDecision === 'ACCEPTED'
                ? t(
                    `You are about to accept the quote from ${selected.insurer_name ?? 'the insurer'} for ${formatIDR(selected.premium_amount ?? 0)}. SurePath ops and the insurer will be notified immediately.`,
                    `Anda akan menerima penawaran dari ${selected.insurer_name ?? 'penanggung'} senilai ${formatIDR(selected.premium_amount ?? 0)}. Tim operasional SurePath dan penanggung akan segera menerima pemberitahuan.`,
                  )
                : t(
                    `You are about to reject the quote from ${selected.insurer_name ?? 'the insurer'}. This action cannot be undone.`,
                    `Anda akan menolak penawaran dari ${selected.insurer_name ?? 'penanggung'}. Tindakan ini tidak dapat dibatalkan.`,
                  )}
            </>
          )
        }
        confirmLabel={pendingDecision === 'ACCEPTED' ? t('Confirm Accept', 'Ya, Terima') : t('Confirm Reject', 'Ya, Tolak')}
        cancelLabel={t('Cancel', 'Batal')}
        variant={pendingDecision === 'ACCEPTED' ? 'success' : 'danger'}
        loading={acting}
        onConfirm={() => { if (pendingDecision) void executeDecision(pendingDecision); }}
        onCancel={() => setPendingDecision(null)}
      />
    </div>
  );
};

export default B2BQuotes;
