import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { AlertTriangle, Check, CheckCircle, ChevronDown, FileText, Info, Loader2, XCircle, ShieldCheck } from 'lucide-react';
import type { SpInsurerProduct } from '../../../services/dbTypes';
import type { UwEvaluation } from '../../../supabase/functions/_shared/underwriting';
import type { LoadedBreakdown } from '../../../services/purchaseEligibility';
import { premiumBase } from '../../../supabase/functions/_shared/agentEarnings';
import { InsurerLogo, INSURER_BRANDS } from '../../shared/InsurerLogos';
import { FlowCardSkeleton } from '../../shared/StepFlowShell';
import { formatIDR } from '../../car-wizard/WizardUI';
import { applyInsurerFees } from '../../../services/insurerFees';
import { AGENT_APPLICATION_FEE } from '../../../services/agentFees';

/** 0.25 → "25%", 0.125 → "12,5%" (desimal koma, tanpa nol berlebih). */
const fmtPct = (rate: number) =>
  `${(Math.round(rate * 1000) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

export interface InsurerChoiceRow {
  product: SpInsurerProduct;
  evaluation: UwEvaluation;
  breakdown: LoadedBreakdown | null;
}

type SortMode = 'recommended' | 'cheapest' | 'commission';

interface Props {
  rows: InsurerChoiceRow[];
  loading: boolean;
  error: boolean;
  selectedId: string | null;
  onSelect: (product: SpInsurerProduct) => void;
  onRetry: () => void;
  contextLabel: string;
  /** v2.22.1 — tarif koin tier agen (0..1). Koin tidak lagi per produk asuransi. */
  tierCoinRate?: number;
  /** Mitra menyembunyikan komisi: tidak ada angka komisi, koin, atau batas diskon di daftar ini. */
  hideComm?: boolean;
}

const LogoTile: React.FC<{ p: SpInsurerProduct; muted: boolean }> = ({ p, muted }) => (
  <span
    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1.5 shadow-xs dark:border-white/10 ${muted ? 'grayscale opacity-70' : ''}`}
    style={{ background: INSURER_BRANDS[p.insurer_code ?? '']?.bg ?? undefined }}
  >
    {p.insurer_logo_url ? (
      <img loading="lazy" src={p.insurer_logo_url} alt={p.insurer_name ?? p.insurer_code ?? 'Logo asuransi'} className="h-full w-full object-contain" />
    ) : (
      <InsurerLogo id={p.insurer_code ?? p.id} size={28} />
    )}
  </span>
);

const TermsPanel: React.FC<{ p: SpInsurerProduct }> = ({ p }) => {
  const rules = p.uw_rules;
  if (!rules) return null;
  const deductibles = rules.deductibles ?? [];
  const exclusions = rules.exclusions ?? [];
  return (
    <div className="space-y-3 pt-3 text-left">
      {deductibles.length > 0 && (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-neutral-600 dark:text-neutral-300">Risiko sendiri (OR)</p>
          <dl className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/70 bg-neutral-50/70 dark:divide-white/5 dark:border-white/10 dark:bg-white/[0.02]">
            {deductibles.map(d => (
              <div key={d.label} className="flex items-start justify-between gap-3 px-3 py-1.5">
                <dt className="text-[13px] text-neutral-600 dark:text-neutral-300">{d.label}</dt>
                <dd className="text-right text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {exclusions.length > 0 && (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-neutral-600 dark:text-neutral-300">Tidak dijamin</p>
          <ul className="space-y-1">
            {exclusions.map(x => (
              <li key={x} className="flex gap-1.5 text-[13px] leading-snug text-neutral-600 dark:text-neutral-300">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-neutral-400" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
      {rules.source && <p className="text-[13px] text-neutral-500 dark:text-neutral-400">Sumber: {rules.source}</p>}
    </div>
  );
};

/**
 * Total yang ditagihkan untuk satu asuransi: biaya polis dan meterai produk
 * MENGGANTIKAN biaya bawaan tarif OJK, lalu ditambah biaya layanan aplikasi.
 * Rumusnya sama dengan bilah bawah wizard dan create_policy_order, jadi angka di
 * daftar ini selalu sama dengan angka yang dibayar nasabah.
 */
const estimatedRowTotal = (r: InsurerChoiceRow): number =>
  r.breakdown ? applyInsurerFees(r.breakdown, r.product).total + AGENT_APPLICATION_FEE : Number.MAX_SAFE_INTEGER;

const estimatedRowComm = (r: InsurerChoiceRow): number =>
  r.breakdown ? Math.round(premiumBase(r.breakdown) * r.product.base_commission_rate) : 0;

const InsurerChoiceList: React.FC<Props> = ({ rows, loading, error, selectedId, onSelect, onRetry, contextLabel, tierCoinRate = 0, hideComm = false }) => {
  const reduceMotion = useReducedMotion();
  const [openTerms, setOpenTerms] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [showDeclined, setShowDeclined] = useState(false);

  // Urutan hanya ditawarkan bila memang mengubah sesuatu.
  const { samePrice, sameComm, rowsDiffer } = useMemo(() => {
    const base = rows.filter(r => r.evaluation.decision !== 'DECLINE');
    const same = (values: number[]) => new Set(values).size <= 1;
    return {
      samePrice: same(base.map(estimatedRowTotal)),
      sameComm: same(base.map(estimatedRowComm)),
      rowsDiffer: base.some(r => r.product.uw_rules?.deductibles?.length || r.evaluation.findings.length > 0 || r.evaluation.survey === 'NON_SURVEY'),
    };
  }, [rows]);
  const sortOptions = [
    { id: 'recommended' as const, label: 'Rekomendasi' },
    ...(samePrice ? [] : [{ id: 'cheapest' as const, label: 'Premi termurah' }]),
    ...(sameComm || hideComm ? [] : [{ id: 'commission' as const, label: 'Komisi tertinggi' }]),
  ];

  const eligibleRows = useMemo(() => {
    const base = rows.filter(r => r.evaluation.decision !== 'DECLINE');
    if (sortMode === 'cheapest') {
      return [...base].sort((a, b) => estimatedRowTotal(a) - estimatedRowTotal(b));
    }
    if (sortMode === 'commission') {
      return [...base].sort((a, b) => estimatedRowComm(b) - estimatedRowComm(a));
    }
    return base;
  }, [rows, sortMode]);

  const declinedRows = useMemo(
    () => rows.filter(r => r.evaluation.decision === 'DECLINE'),
    [rows],
  );

  if (loading) {
    return (
      <div className="space-y-2.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
          <Loader2 size={14} className="animate-spin" />
          Mencocokkan kendaraan dengan syarat underwriting tiap asuransi…
        </p>
        <FlowCardSkeleton count={4} columns={2} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Daftar asuransi gagal dimuat</p>
        <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-200">Periksa koneksi lalu coba lagi.</p>
        <button type="button" onClick={onRetry} className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white">
          Coba lagi
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Belum ada asuransi untuk jaminan ini</p>
        <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-200">
          Belum ada produk aktif untuk {contextLabel}. Ganti jenis jaminan di langkah Kendaraan, atau aktifkan produk di Admin → Asuransi.
        </p>
      </div>
    );
  }

  const renderCard = (row: InsurerChoiceRow) => {
    const { product: p, evaluation: ev, breakdown } = row;
    const selected = selectedId === p.id;
    const declined = ev.decision === 'DECLINE';
    // v2.29.0 — perkiraan komisi & koin dari premi saja (premi pokok + perluasan).
    const estCoins = breakdown ? Math.floor(premiumBase(breakdown) * tierCoinRate / 1000) : 0;
    const maxDiscount = Math.max(0, Math.min(p.max_discount_rate ?? 0, Math.min(0.25, p.base_commission_rate ?? 0)));
    const blocking = ev.findings.filter(f => f.severity !== 'INFO');
    const notes = ev.findings.filter(f => f.severity === 'INFO');
    const ownRisk = p.uw_rules?.deductibles?.[0]?.value;
    const hasTerms = Boolean(p.uw_rules && (p.uw_rules.deductibles?.length || p.uw_rules.exclusions?.length));
    const termsOpen = openTerms === p.id;
    const recommended = (p as { is_recommended?: boolean }).is_recommended === true;
    const hasDetail = (!hideComm && Boolean(breakdown)) || Boolean(p.insurer_description) || Boolean(p.rating)
      || Boolean(p.insurer_highlight_bullets?.length) || notes.length > 0 || hasTerms;
    return (
      <motion.li
        key={p.id}
        layout={!reduceMotion}
        className="agb-ins"
        data-selected={selected || undefined}
        data-declined={declined || undefined}
      >
        <button type="button" aria-pressed={selected} disabled={declined} onClick={() => onSelect(p)} className="agb-ins__main">
          <LogoTile p={p} muted={declined} />
          <span className="min-w-0 flex-1">
            <span className="agb-ins__name">{p.insurer_name ?? p.insurer_code}</span>
            {!declined && !samePrice && <span className="agb-ins__price ag-num">{breakdown ? formatIDR(estimatedRowTotal(row)) : 'Belum bisa dihitung'}</span>}
            {!declined && ownRisk && <span className="agb-ins__sub">Risiko sendiri {ownRisk}</span>}
            {!declined && breakdown && breakdown.loadingPct > 0 && (
              <span className="agb-ins__sub">Termasuk loading usia {breakdown.loadingPct}% ({formatIDR(breakdown.loadingAmount)})</span>
            )}
            {!declined && (recommended || ev.decision === 'REFER' || ev.survey === 'NON_SURVEY') && (
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {recommended && <span className="agb-ins__tag">Rekomendasi</span>}
                {ev.decision === 'REFER' && <span className="agb-ins__tag" data-tone="warn"><AlertTriangle size={12} aria-hidden="true" /> Ditinjau underwriter dulu</span>}
                {ev.survey === 'NON_SURVEY' && <span className="agb-ins__tag"><ShieldCheck size={12} aria-hidden="true" /> Bebas survei foto</span>}
              </span>
            )}
          </span>
          {!declined && <span className="agb-ins__radio" aria-hidden="true">{selected && <Check size={15} strokeWidth={3.2} />}</span>}
        </button>

        {/* Alasan yang memengaruhi persetujuan selalu terlihat, tanpa perlu memilih dulu. */}
        {blocking.length > 0 && (
          <ul className="agb-ins__reasons">
            {blocking.map(f => (
              <li key={f.code + f.message}>
                {declined
                  ? <XCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  : <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />}
                {f.message}
              </li>
            ))}
          </ul>
        )}

        <AnimatePresence initial={false}>
          {selected && !declined && hasDetail && (
            <motion.div
              key="detail"
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="agb-ins__detail">
                {!hideComm && breakdown && (
                  <dl className="agb-ins__earn">
                    <div><dt>Komisi {fmtPct(p.base_commission_rate)}</dt><dd className="ag-num">{formatIDR(estimatedRowComm(row))}</dd></div>
                    {estCoins > 0 && <div><dt>Koin</dt><dd className="ag-num">{estCoins.toLocaleString('id-ID')}</dd></div>}
                    <div><dt>Diskon maks.</dt><dd className="ag-num">{fmtPct(maxDiscount)}</dd></div>
                  </dl>
                )}
                {p.insurer_description && <p className="agb-ins__text">{p.insurer_description}</p>}
                {p.rating ? <p className="agb-ins__text">Nilai {p.rating} dari 5</p> : null}
                {Array.isArray(p.insurer_highlight_bullets) && p.insurer_highlight_bullets.length > 0 && (
                  <ul className="agb-ins__points">
                    {p.insurer_highlight_bullets.slice(0, 3).map(b => (
                      <li key={b}><CheckCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{b}</li>
                    ))}
                  </ul>
                )}
                {notes.length > 0 && (
                  <ul className="agb-ins__points">
                    {notes.map(f => (
                      <li key={f.code + f.message}><Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{f.message}</li>
                    ))}
                  </ul>
                )}
                {hasTerms && (
                  <>
                    <button type="button" aria-expanded={termsOpen} onClick={() => setOpenTerms(termsOpen ? null : p.id)} className="agb-ins__more ag-press">
                      <FileText size={15} aria-hidden="true" /> Risiko sendiri dan pengecualian
                      <ChevronDown size={16} className={`ml-auto transition-transform duration-200 ${termsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    {termsOpen && <TermsPanel p={p} />}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.li>
    );
  };

  const count = eligibleRows.length;
  const priced = eligibleRows.find(r => r.breakdown);

  return (
    <div className="space-y-4">
      {/* Harga yang sama ditulis sekali. Yang berbeda tinggal risiko sendiri dan syaratnya. */}
      {samePrice && priced && (
        <section className="ag-glass p-4" aria-label="Total bayar">
          <p className="agb-ins__text">{count > 1 ? `Total bayar setahun, sama di ${count} asuransi` : 'Total bayar setahun'}</p>
          <p className="agb-ins__total ag-num">{formatIDR(estimatedRowTotal(priced))}</p>
          <p className="agb-ins__hint">Tarif OJK, sudah termasuk biaya polis, meterai, dan layanan aplikasi.</p>
        </section>
      )}

      {count > 0 && (
        <div className="space-y-2.5">
          <p className="agb-ins__text">
            {count < rows.length ? `${count} dari ${rows.length} asuransi bisa dibeli untuk ${contextLabel}.`
              : samePrice && count > 1 ? (rowsDiffer ? 'Bedanya di risiko sendiri dan syaratnya.' : 'Pilih satu untuk melihat rinciannya.')
              : `Untuk ${contextLabel}.`}
          </p>
          {count >= 2 && sortOptions.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Urutkan daftar asuransi">
              {sortOptions.map(opt => (
                <button key={opt.id} type="button" aria-pressed={sortMode === opt.id} onClick={() => setSortMode(opt.id)} className="agb-sort ag-press">
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {count > 0 ? (
        <motion.ul
          className="space-y-3"
          initial={reduceMotion ? undefined : { opacity: 0, y: 8 }}
          animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {eligibleRows.map(renderCard)}
        </motion.ul>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-950/20">
          <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Belum ada asuransi yang memenuhi syarat untuk profil kendaraan ini
          </p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
            Periksa alasan penolakan di bawah, atau ubah jaminan (mis. TLO) / profil risiko di langkah Kendaraan.
          </p>
        </div>
      )}

      {/* Declined insurers — tetap transparan (OJK), tapi dilipat bila masih ada pilihan layak */}
      {declinedRows.length > 0 && (
        <div className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.02] overflow-hidden">
          <button
            type="button"
            aria-expanded={showDeclined || eligibleRows.length === 0}
            onClick={() => setShowDeclined(v => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-white/5 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <XCircle size={13} className="text-neutral-400 shrink-0" />
              <span>{declinedRows.length} asuransi tidak memenuhi syarat (lihat alasan)</span>
            </span>
            <ChevronDown
              size={14}
              className={`text-neutral-400 shrink-0 transition-transform duration-200 ${(showDeclined || eligibleRows.length === 0) ? 'rotate-180' : ''}`}
            />
          </button>
          <AnimatePresence initial={false}>
            {(showDeclined || eligibleRows.length === 0) && (
              <motion.div
                initial={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <ul className="space-y-3 p-3 pt-1">
                  {declinedRows.map(renderCard)}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default InsurerChoiceList;
