import React, { useEffect, useMemo, useState } from 'react';
import {
  Upload, Loader2, CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight,
  ExternalLink, FileSpreadsheet, FileDown, X, Filter, Check,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import {
  parseBulkFile, autoMapColumns, buildRawRows, FIELD_LABELS, REQUIRED_FIELDS,
  missingRequiredFields, mappingNotices,
  type ColumnMapping, type ParsedSheet,
} from '../../services/b2bBulkParser';
import {
  buildLineItem, calcBulkTotals, type RawBulkRow, type BuiltLineItem,
  type VehicleClass, type Zone,
} from '../../services/b2bFleetRating';
import { downloadBulkQuoteExcel, quoteRowFromLineItem } from '../../services/b2bBulkQuoteExcel';
import { downloadBulkTemplate } from '../../services/b2bBulkTemplate';
import {
  createB2BBulkBatch, createB2BBulkInvoice, uploadB2BBulkSourceFile,
  listActiveInsurers, type SpInsurer, type B2BBulkSourceUpload,
} from '../../services/supabaseService';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromB2BBulkQuote } from '../../services/b2bUnitOrder';
import { safeExternalUrl, validateBulkUploadFile } from '../../services/b2bSecurity';
import { B2BGlass, B2BButton, B2BSearchInput } from './dashboard/ui';

interface Props {
  clientId: string;
  client: any;
  onDone: () => void;
  lang: Language;
}

type Step = 'upload' | 'mapping' | 'review' | 'done';

const STEP_LIST: Array<{ id: Step; en: string; id_: string }> = [
  { id: 'upload',  en: 'Upload',  id_: 'Unggah' },
  { id: 'mapping', en: 'Mapping', id_: 'Pemetaan' },
  { id: 'review',  en: 'Review',  id_: 'Tinjau & Hitung' },
  { id: 'done',    en: 'Done',    id_: 'Selesai' },
];
const STEP_INDEX: Record<Step, number> = { upload: 0, mapping: 1, review: 2, done: 3 };

const fmtIDR = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

const VEHICLE_CLASS_LABEL: Record<VehicleClass, string> = {
  MOTORCYCLE: 'Motor', CAR: 'Mobil', HEAVY_EQUIPMENT: 'Alat Berat',
};

interface RowOverride {
  zone?: Zone;
  vehicleClass?: VehicleClass;
  commercialBody?: boolean;
}

const B2BBulkImport: React.FC<Props> = ({ clientId, client, onDone, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const reduce = useReducedMotion();

  const [step, setStep] = useState<Step>('upload');
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [rawRows, setRawRows] = useState<RawBulkRow[]>([]);
  const [overrides, setOverrides] = useState<Record<number, RowOverride>>({});
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [batchResult, setBatchResult] = useState<{ batchId: string; batchNumber: string } | null>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [insurers, setInsurers] = useState<SpInsurer[]>([]);
  const [preferredInsurerId, setPreferredInsurerId] = useState('');
  const [loadingInsurers, setLoadingInsurers] = useState(true);
  const [downloadingQuotePdf, setDownloadingQuotePdf] = useState(false);
  const [reviewSearch, setReviewSearch] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  useEffect(() => {
    let alive = true;
    listActiveInsurers()
      .then(rows => { if (alive) setInsurers(rows); })
      .catch(err => { console.error('Unable to load B2B insurers:', err); if (alive) setInsurers([]); })
      .finally(() => { if (alive) setLoadingInsurers(false); });
    return () => { alive = false; };
  }, []);

  const handleFile = async (f: File) => {
    setError('');
    // Security & browser-stability guard before SheetJS parses the file
    const check = validateBulkUploadFile(f);
    if ('error' in check) {
      setError(check.error);
      return;
    }
    setParsing(true);
    setFileName(f.name);
    setFile(f);
    try {
      const parsed = await parseBulkFile(f);
      if (parsed.headers.filter(h => h.trim() !== '').length === 0) {
        setError(t(
          'This file has no readable table. Make sure the sheet has a header row (e.g. Nama, Nilai Pembiayaan, Tenor) followed by one row per vehicle.',
          'File ini tidak memuat tabel yang bisa dibaca. Pastikan ada satu baris judul kolom (mis. Nama, Nilai Pembiayaan, Tenor) diikuti satu baris per kendaraan.',
        ));
        setParsing(false);
        return;
      }
      const map = autoMapColumns(parsed.headers);
      const rows = buildRawRows(parsed, map);
      const missing = missingRequiredFields(map);
      setSheet(parsed);
      setMapping(map);
      setRawRows(rows);
      setReviewSearch('');
      setOnlyFlagged(false);
      setStep('mapping');
      if (missing.length > 0) {
        setError(t(
          `Could not auto-detect: ${missing.map(m => FIELD_LABELS[m]).join(', ')}. Pick the matching column below.`,
          `Kolom berikut belum terdeteksi otomatis: ${missing.map(m => FIELD_LABELS[m]).join(', ')}. Pilih kolom yang sesuai di bawah.`,
        ));
      } else if (rows.length === 0) {
        setError(t(
          'The columns were recognised but no data rows were found under the header.',
          'Kolom dikenali, tetapi tidak ada baris data di bawah judul kolom.',
        ));
      }
    } catch (e) {
      console.error('parseBulkFile failed:', e);
      setError(t('Failed to read this file. Make sure it is a valid .xlsx/.xls/.csv export.', 'Gagal membaca file ini. Pastikan berupa ekspor .xlsx/.xls/.csv yang valid.'));
    } finally {
      setParsing(false);
    }
  };

  const remapColumn = (field: keyof ColumnMapping, colIndex: number | null) => {
    if (!mapping || !sheet) return;
    const next = { ...mapping, [field]: colIndex };
    const rows = buildRawRows(sheet, next);
    setMapping(next);
    setRawRows(rows);
    const stillMissing = missingRequiredFields(next);
    setError(stillMissing.length > 0
      ? t(
          `Still not mapped: ${stillMissing.map(m => FIELD_LABELS[m]).join(', ')}.`,
          `Belum dipetakan: ${stillMissing.map(m => FIELD_LABELS[m]).join(', ')}.`,
        )
      : rows.length === 0
        ? t('No data rows were found under the header.', 'Tidak ada baris data di bawah judul kolom.')
        : '');
  };

  const items: BuiltLineItem[] = useMemo(() => rawRows.map(r => buildLineItem({
    ...r,
    zoneOverride: overrides[r.rowNo]?.zone,
    vehicleClassOverride: overrides[r.rowNo]?.vehicleClass,
    commercialBodyOverride: overrides[r.rowNo]?.commercialBody,
  })), [rawRows, overrides]);

  const totals = useMemo(() => calcBulkTotals(items), [items]);
  const flaggedCount = useMemo(() => items.filter(it => it.flags.length > 0).length, [items]);
  const preferredInsurer = insurers.find(insurer => insurer.id === preferredInsurerId) ?? null;

  const visibleReviewRows = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return items
      .map((it, idx) => ({ it, raw: rawRows[idx] }))
      .filter(({ it, raw }) => {
        if (onlyFlagged && it.flags.length === 0) return false;
        if (!q) return true;
        return (
          raw.nasabahName.toLowerCase().includes(q) ||
          (raw.plateNo ?? '').toLowerCase().includes(q) ||
          (raw.make ?? '').toLowerCase().includes(q) ||
          (raw.typeName ?? '').toLowerCase().includes(q)
        );
      });
  }, [items, rawRows, reviewSearch, onlyFlagged]);

  const setOverride = (rowNo: number, patch: Partial<RowOverride>) => {
    setOverrides(prev => ({ ...prev, [rowNo]: { ...prev[rowNo], ...patch } }));
  };

  const handleDownloadQuote = () => {
    downloadBulkQuoteExcel(
      items.map((it, i) => quoteRowFromLineItem(it, rawRows[i])),
      { sourceFileName: fileName || undefined },
    );
  };

  const handleDownloadQuotePdf = async () => {
    if (!preferredInsurer) {
      setError(t('Select an insurer before generating the insurer-branded fleet PDF.', 'Pilih penanggung sebelum membuat PDF penawaran armada dengan logo penanggung.'));
      return;
    }
    if (!preferredInsurer.logo_url) {
      setError(t('The selected insurer has no official logo configured. Ask an admin to update its profile.', 'Logo resmi penanggung belum dikonfigurasi. Minta admin memperbarui profilnya.'));
      return;
    }
    if (items.length === 0) {
      setError(t('There are no rated units to quote.', 'Belum ada unit yang dapat dihitung.'));
      return;
    }

    setDownloadingQuotePdf(true);
    setError('');
    try {
      const data = fromB2BBulkQuote({
        companyName: String(client?.company_name ?? client?.companyName ?? client?.name ?? 'Klien B2B').trim() || 'Klien B2B',
        items: items.map((line, index) => ({ raw: rawRows[index], line })),
        totals,
        insurerName: preferredInsurer.name,
        insurerLogoUrl: preferredInsurer.logo_url,
      });
      await publishAndDownloadQuotation(data, {
        sourceApp: 'B2B',
        totalPremiumNumeric: totals.totalAmount,
      });
    } catch (err) {
      console.error('[B2B] Fleet quotation PDF failed:', err);
      setError(t('Unable to generate the insurer-branded PDF. Check the insurer logo and try again.', 'Gagal membuat PDF berlogo penanggung. Periksa logo penanggung dan coba lagi.'));
    } finally {
      setDownloadingQuotePdf(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');

    let sourceFile: B2BBulkSourceUpload | null = null;
    if (file) {
      const up = await uploadB2BBulkSourceFile(clientId, `pending-${Date.now()}`, file);
      if ('error' in up) {
        setError(t(
          'The source file could not be uploaded, nothing was submitted. Please try again.',
          'File sumber gagal diunggah, pengajuan belum dikirim. Silakan coba lagi.',
        ) + ` (${up.error})`);
        setSubmitting(false);
        return;
      }
      sourceFile = up;
    }

    const payloadItems = rawRows.map((r, i) => {
      const built = items[i];
      return {
        rowNo: r.rowNo,
        nasabahName: r.nasabahName,
        nasabahKtp: r.nasabahKtp,
        nasabahPhone: r.nasabahPhone,
        nasabahAddress: r.nasabahAddress,
        contractNo: r.contractNo,
        contractDate: r.contractDate,
        tenorMonths: r.tenorMonths,
        financingValue: r.financingValue,
        vehicleClass: built.vehicleClass,
        commercialBody: overrides[r.rowNo]?.commercialBody,
        make: r.make,
        model: r.typeName,
        modelYear: r.modelYear,
        otr: r.otr,
        plateNo: r.plateNo,
        chassisNo: r.chassisNo,
        engineNo: r.engineNo,
        bpkbNo: r.bpkbNo,
        regionText: r.regionText,
        zone: built.zone,
        flags: built.flags,
      };
    });

    const result = await createB2BBulkBatch({
      companyName: client?.company_name ?? '',
      sourceFileName: fileName,
      sourceFile: sourceFile ?? undefined,
      preferredInsurerId: preferredInsurerId || null,
      items: payloadItems,
    });

    if ('error' in result) {
      setError(result.error);
      setSubmitting(false);
      return;
    }

    setBatchResult({ batchId: result.batch.id, batchNumber: result.batch.batch_number });
    setStep('done');
    setSubmitting(false);
  };

  const handleCreateInvoice = async () => {
    if (!batchResult) return;
    setInvoiceLoading(true);
    const res = await createB2BBulkInvoice(batchResult.batchId);
    setInvoiceLoading(false);
    if (res?.invoice_url) setInvoiceUrl(res.invoice_url);
    else setError(t('Failed to create invoice. Try again.', 'Gagal membuat invoice. Coba lagi.'));
  };

  const safeInvoiceHref = safeExternalUrl(invoiceUrl);
  const currentStepIdx = STEP_INDEX[step];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Unified 4-step progress bar */}
      <B2BGlass className="p-4">
        <div className="flex items-center justify-between gap-2">
          {STEP_LIST.map((st, idx) => {
            const done = currentStepIdx > idx;
            const active = currentStepIdx === idx;
            return (
              <React.Fragment key={st.id}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black flex-shrink-0 transition-all ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? 'bg-indigo-600 text-white ring-4 ring-indigo-500/20'
                        : 'bg-slate-200/80 text-slate-500'
                  }`}>
                    {done ? <Check size={13} strokeWidth={3} /> : idx + 1}
                  </span>
                  <span className={`text-xs font-bold truncate hidden sm:inline ${
                    done ? 'text-emerald-700' : active ? 'text-indigo-700' : 'text-slate-400'
                  }`}>
                    {lang === Language.EN ? st.en : st.id_}
                  </span>
                </div>
                {idx < STEP_LIST.length - 1 && (
                  <div className={`flex-1 h-0.5 rounded-full transition-colors duration-300 ${
                    currentStepIdx > idx ? 'bg-emerald-500' : 'bg-slate-200'
                  }`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </B2BGlass>

      <AnimatePresence mode="wait" initial={false}>
        {/* ─── Upload step ──────────────────────────────────────────────────── */}
        {step === 'upload' && (
          <motion.div
            key="step-upload"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={reduce ? { duration: 0 } : { duration: 0.22 }}
          >
            <B2BGlass className="p-6 lg:p-8 space-y-5">
              <div>
                <h2 className="font-black text-xl text-slate-900">{t('Bulk Import — Fleet TLO', 'Impor Massal — TLO Armada')}</h2>
                <p className="text-sm text-slate-500 mt-1">{t(
                  'Upload or drop a spreadsheet of financed vehicles (one row per nasabah). The engine rates every unit against OJK floor rates and flags anything that needs a quick check.',
                  'Unggah atau seret spreadsheet kendaraan yang dibiayai (satu baris per nasabah). Sistem menghitung premi TLO per unit sesuai tarif OJK dan menandai baris yang perlu diperiksa.',
                )}</p>
              </div>

              <label
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped && !parsing) void handleFile(dropped);
                }}
                className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed py-14 px-4 cursor-pointer transition-all duration-200 ${
                  dragOver
                    ? 'border-indigo-500 bg-indigo-50/70 scale-[1.01]'
                    : 'border-emerald-400/60 bg-emerald-500/5 hover:border-emerald-500 hover:bg-emerald-500/10'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 flex items-center justify-center">
                  {parsing
                    ? <Loader2 size={24} className="animate-spin text-emerald-700" />
                    : <Upload size={24} className="text-emerald-700" />}
                </div>
                <span className="text-sm font-black text-slate-900">
                  {parsing
                    ? t('Reading spreadsheet…', 'Membaca spreadsheet…')
                    : dragOver
                      ? t('Drop file to start mapping', 'Lepaskan file untuk mulai pemetaan')
                      : t('Drag & drop or click to choose a file', 'Seret & lepas atau klik untuk pilih file')}
                </span>
                <span className="text-2xs text-slate-500">.xlsx, .xls, .csv · {t('max 10 MB', 'maks. 10 MB')}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  className="hidden"
                  disabled={parsing}
                  onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleFile(f); }}
                />
              </label>

              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <B2BButton variant="ghost" icon={FileDown} onClick={() => downloadBulkTemplate()}>
                  {t('Download Official Template (.xlsx)', 'Unduh Template Excel Resmi')}
                </B2BButton>
                <span className="text-2xs text-slate-400">
                  {t('Official template headers auto-map 1:1 with zero manual setup.',
                     'Header template resmi otomatis terpetakan 1:1 tanpa pengaturan manual.')}
                </span>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
                </div>
              )}
            </B2BGlass>
          </motion.div>
        )}

        {/* ─── Column mapping step ──────────────────────────────────────────── */}
        {step === 'mapping' && sheet && mapping && (() => {
          const missing = missingRequiredFields(mapping);
          const notices = mappingNotices(mapping);
          const previewFields = (Object.keys(FIELD_LABELS) as Array<keyof typeof FIELD_LABELS>)
            .filter(f => mapping[f] != null && ['nasabahName', 'jenisBrg', 'make', 'typeName', 'financingValue', 'otr', 'tenorMonths', 'plateNo'].includes(f));
          return (
            <motion.div
              key="step-mapping"
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: 14 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: -10 }}
              transition={reduce ? { duration: 0 } : { duration: 0.22 }}
              className="space-y-4"
            >
              <B2BGlass className="p-6 space-y-4">
                <div>
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet size={18} className="text-emerald-600" />
                    <h2 className="font-black text-lg text-slate-900">{t('Column Mapping', 'Pemetaan Kolom')}</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {fileName} · {rawRows.length} {t('rows detected', 'baris terdeteksi')}
                    {sheet.sheetName ? ` · ${t('sheet', 'sheet')} "${sheet.sheetName}"` : ''}
                    {sheet.headerRowIndex != null ? ` · ${t('header on row', 'judul kolom di baris')} ${sheet.headerRowIndex + 1}` : ''}
                  </p>
                </div>

                {notices.length > 0 && (
                  <ul className="rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-1 text-xs text-sky-900">
                    {notices.map(n => <li key={n} className="flex items-start gap-2"><AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {n}</li>)}
                  </ul>
                )}

                {rawRows.length > 0 && previewFields.length > 0 && (
                  <div className="rounded-2xl border border-slate-200/70 overflow-x-auto b2b-scroll">
                    <table className="w-full text-xs">
                      <caption className="text-left px-4 pt-3 pb-1 text-2xs font-black uppercase tracking-widest text-slate-500">
                        {t('Preview — first rows as read', 'Pratinjau — baris pertama sebagaimana terbaca')}
                      </caption>
                      <thead>
                        <tr className="text-left text-slate-500 border-b border-slate-200/70">
                          {previewFields.map(f => <th key={f} className="px-4 py-2 font-bold whitespace-nowrap">{FIELD_LABELS[f]}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {rawRows.slice(0, 3).map(r => (
                          <tr key={r.rowNo} className="border-t border-slate-100/70">
                            {previewFields.map(f => {
                              const v = (r as unknown as Record<string, unknown>)[f];
                              const money = f === 'financingValue' || f === 'otr';
                              return (
                                <td key={f} className="px-4 py-2 whitespace-nowrap text-slate-700">
                                  {v == null || v === '' ? '—' : money ? fmtIDR(Number(v)) : String(v)}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {error && (
                  <div role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                    <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200/70 divide-y divide-slate-100/70">
                  {(Object.keys(FIELD_LABELS) as Array<keyof typeof FIELD_LABELS>).map(field => (
                    <div key={field} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="text-xs font-bold text-slate-700">
                        {FIELD_LABELS[field]}
                        {REQUIRED_FIELDS.includes(field) && <span className="text-rose-500 ml-0.5">*</span>}
                      </span>
                      <select
                        className="text-xs rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5"
                        value={mapping[field] ?? ''}
                        onChange={e => remapColumn(field, e.target.value === '' ? null : Number(e.target.value))}
                      >
                        <option value="">{t('— not mapped —', '— tidak dipetakan —')}</option>
                        {sheet.headers.map((h, i) => <option key={i} value={i}>{h || `Kolom ${i + 1}`}</option>)}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="flex gap-3 pt-2">
                  <B2BButton variant="ghost" icon={ChevronLeft} onClick={() => setStep('upload')}>
                    {t('Back', 'Kembali')}
                  </B2BButton>
                  <B2BButton
                    variant="success"
                    disabled={missing.length > 0 || rawRows.length === 0}
                    onClick={() => { setError(''); setStep('review'); }}
                    className="flex-1"
                  >
                    {t('Review & Compute', 'Tinjau & Hitung')} <ChevronRight size={15} />
                  </B2BButton>
                </div>
              </B2BGlass>
            </motion.div>
          );
        })()}

        {/* ─── Review grid ──────────────────────────────────────────────────── */}
        {step === 'review' && (
          <motion.div
            key="step-review"
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 14 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -10 }}
            transition={reduce ? { duration: 0 } : { duration: 0.22 }}
            className="space-y-4"
          >
            <B2BGlass className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-black text-lg text-slate-900">{t('Review Computed Premiums', 'Tinjau Premi Terhitung')}</h2>
                  <p className="text-xs text-slate-500">
                    {visibleReviewRows.length} {t('of', 'dari')} {items.length} {t('units shown', 'unit ditampilkan')}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <B2BSearchInput
                    value={reviewSearch}
                    onChange={setReviewSearch}
                    placeholder={t('Filter name or plate…', 'Cari nama atau plat…')}
                    className="w-44 sm:w-52"
                  />
                  {flaggedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnlyFlagged(v => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-2xs font-bold uppercase tracking-wider border transition-colors ${
                        onlyFlagged
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <Filter size={11} /> {t(`Flagged (${flaggedCount})`, `Perlu Cek (${flaggedCount})`)}
                    </button>
                  )}
                  <button type="button" onClick={() => setStep('mapping')} className="text-xs font-bold text-slate-500 hover:text-indigo-700 flex items-center gap-1">
                    <ChevronLeft size={12} /> {t('Mapping', 'Pemetaan')}
                  </button>
                </div>
              </div>

              {flaggedCount > 0 && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                  {t(
                    `${flaggedCount} of ${items.length} rows need a quick look (zone/vehicle type/premium reference) — use "Flagged" filter or scroll right to override if needed.`,
                    `${flaggedCount} dari ${items.length} baris perlu diperiksa sekilas (zona/jenis kendaraan/referensi premi) — gunakan filter "Perlu Cek" atau gulir ke kanan untuk mengubah bila perlu.`,
                  )}
                </div>
              )}

              <div className="overflow-x-auto b2b-scroll rounded-2xl border border-slate-200/70">
                <table className="w-full text-xs whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-2xs">
                    <tr>
                      <th className="px-2.5 py-2.5 text-left">#</th>
                      <th className="px-2.5 py-2.5 text-left">{t('Name', 'Nama')}</th>
                      <th className="px-2.5 py-2.5 text-left">{t('Vehicle', 'Kendaraan')}</th>
                      <th className="px-2.5 py-2.5 text-left">{t('Zone', 'Zona')}</th>
                      <th className="px-2.5 py-2.5 text-right">{t('Financing', 'Pembiayaan')}</th>
                      <th className="px-2.5 py-2.5 text-right">Rate</th>
                      <th className="px-2.5 py-2.5 text-right">{t('Gross', 'Gross')}</th>
                      <th className="px-2.5 py-2.5 text-right">{t('Discount', 'Diskon')}</th>
                      <th className="px-2.5 py-2.5 text-right">Admin</th>
                      <th className="px-2.5 py-2.5 text-right">{t('Total', 'Total')}</th>
                      <th className="px-2.5 py-2.5 text-left">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/70">
                    {visibleReviewRows.map(({ it, raw }) => (
                      <tr key={it.rowNo} className={it.flags.length > 0 ? 'bg-amber-50/40' : ''}>
                        <td className="px-2.5 py-2 text-slate-400 tabular-nums">{it.rowNo}</td>
                        <td className="px-2.5 py-2 font-bold text-slate-900 max-w-[160px] truncate">{raw.nasabahName}</td>
                        <td className="px-2.5 py-2">
                          <select
                            className="text-2xs rounded-lg border border-slate-200 bg-transparent px-1.5 py-1"
                            value={it.vehicleClass}
                            onChange={e => setOverride(it.rowNo, { vehicleClass: e.target.value as VehicleClass })}
                          >
                            {(['MOTORCYCLE', 'CAR', 'HEAVY_EQUIPMENT'] as VehicleClass[]).map(vc => (
                              <option key={vc} value={vc}>{VEHICLE_CLASS_LABEL[vc]}</option>
                            ))}
                          </select>
                          {it.vehicleClass === 'CAR' && (
                            <label className="flex items-center gap-1 mt-1 text-2xs text-slate-500">
                              <input
                                type="checkbox"
                                checked={it.commercialBody}
                                onChange={e => setOverride(it.rowNo, { commercialBody: e.target.checked })}
                              />
                              {t('pickup/truck', 'pickup/truk')}
                            </label>
                          )}
                        </td>
                        <td className="px-2.5 py-2">
                          <select
                            className="text-2xs rounded-lg border border-slate-200 bg-transparent px-1.5 py-1"
                            value={it.zone}
                            onChange={e => setOverride(it.rowNo, { zone: Number(e.target.value) as Zone })}
                          >
                            <option value={1}>1</option>
                            <option value={2}>2</option>
                            <option value={3}>3</option>
                          </select>
                          <div className="text-2xs text-slate-400">{it.zoneSource}</div>
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{fmtIDR(raw.financingValue)}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{(it.rate * 100).toFixed(2)}%</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{fmtIDR(it.premiumGross)}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{fmtIDR(it.discountAmount)}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{fmtIDR(it.adminFee)}</td>
                        <td className="px-2.5 py-2 text-right font-black text-emerald-700 tabular-nums">{fmtIDR(it.totalPremium)}</td>
                        <td className="px-2.5 py-2 max-w-[220px]">
                          {it.flags.length > 0 ? (
                            <span className="text-amber-700 text-2xs font-bold" title={it.flags.join(' | ')}>
                              ⚠ {it.flags.length}
                            </span>
                          ) : <CheckCircle2 size={13} className="text-emerald-600" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-4 space-y-1.5">
                <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Units', 'Jumlah Unit')}</span><span className="font-bold tabular-nums">{totals.itemCount}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Gross Premium', 'Premi Gross')}</span><span className="font-bold tabular-nums">{fmtIDR(totals.totalPremiumGross)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Discount', 'Diskon')}</span><span className="font-bold tabular-nums">-{fmtIDR(totals.totalDiscount)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Admin Fee', 'Biaya Admin')}</span><span className="font-bold tabular-nums">{fmtIDR(totals.totalAdminFee)}</span></div>
                <div className="flex justify-between text-base border-t border-slate-200/70 pt-2 mt-1">
                  <span className="font-black text-slate-900">{t('Total to Invoice', 'Total Ditagihkan')}</span>
                  <span className="font-black text-emerald-700 tabular-nums">{fmtIDR(totals.totalAmount)}</span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/70 p-4 space-y-2">
                <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider">{t('Preferred insurer', 'Penanggung pilihan')}</label>
                <select
                  value={preferredInsurerId}
                  onChange={e => setPreferredInsurerId(e.target.value)}
                  disabled={loadingInsurers || submitting}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">{loadingInsurers ? t('Loading insurers…', 'Memuat penanggung…') : t('Select an active insurer', 'Pilih penanggung aktif')}</option>
                  {insurers.map(insurer => <option key={insurer.id} value={insurer.id}>{insurer.name}</option>)}
                </select>
                {preferredInsurer && (
                  <div className="flex items-center gap-3">
                    {preferredInsurer.logo_url
                      ? <img src={preferredInsurer.logo_url} alt={preferredInsurer.name + ' logo'} className="h-8 max-w-24 object-contain" />
                      : <AlertTriangle size={14} className="text-amber-600" />}
                    <span className="text-xs text-slate-500">{preferredInsurer.logo_url ? preferredInsurer.name : t('Official insurer logo is missing; PDF generation is blocked.', 'Logo resmi penanggung belum tersedia; PDF tidak dapat dibuat.')}</span>
                  </div>
                )}
                <p className="text-2xs text-slate-500">{t('The PDF is an indicative fleet summary. The Excel file contains the detailed per-unit schedule; the server recalculates every unit when the batch is submitted.', 'PDF ini adalah ringkasan indikatif armada. File Excel berisi rincian per unit; server menghitung ulang setiap unit saat batch diajukan.')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <B2BButton variant="ghost" icon={FileDown} onClick={handleDownloadQuote} className="w-full">
                  {t('Download Detailed Quotation (Excel)', 'Unduh Rincian Penawaran (Excel)')}
                </B2BButton>
                <B2BButton
                  variant="ghost"
                  icon={FileDown}
                  loading={downloadingQuotePdf}
                  disabled={!preferredInsurer || !preferredInsurer.logo_url || loadingInsurers}
                  onClick={handleDownloadQuotePdf}
                  className="w-full"
                >
                  {t('Download Insurer-Branded PDF', 'Unduh PDF Berlogo Penanggung')}
                </B2BButton>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <B2BButton variant="ghost" icon={ChevronLeft} onClick={() => setStep('mapping')}>
                  {t('Back', 'Kembali')}
                </B2BButton>
                <B2BButton
                  variant="success"
                  loading={submitting}
                  disabled={items.length === 0}
                  onClick={handleSubmit}
                  className="flex-1"
                >
                  {t('Submit Batch', 'Ajukan Batch')}
                </B2BButton>
              </div>
            </B2BGlass>
          </motion.div>
        )}

        {/* ─── Done ─────────────────────────────────────────────────────────── */}
        {step === 'done' && batchResult && (
          <motion.div
            key="step-done"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 28 }}
            className="max-w-xl mx-auto"
          >
            <B2BGlass className="p-8 text-center space-y-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 flex items-center justify-center">
                <CheckCircle2 size={32} className="text-emerald-600" />
              </div>
              <h2 className="font-black text-xl text-slate-900">{t('Batch Submitted', 'Batch Terkirim')}</h2>
              <p className="text-sm text-slate-600">
                {t('Batch', 'Batch')} <span className="font-mono font-bold text-slate-900">{batchResult.batchNumber}</span> {t('has been created.', 'telah dibuat.')}
              </p>

              {!safeInvoiceHref ? (
                <B2BButton
                  variant="success"
                  loading={invoiceLoading}
                  onClick={handleCreateInvoice}
                  className="w-full"
                >
                  {t('Create Invoice', 'Buat Invoice')}
                </B2BButton>
              ) : (
                <a
                  href={safeInvoiceHref} target="_blank" rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-black uppercase tracking-widest text-white transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]"
                  style={{ background: 'linear-gradient(115deg, #059669 0%, #10b981 100%)' }}
                >
                  {t('Pay Now', 'Bayar Sekarang')} <ExternalLink size={14} />
                </a>
              )}

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 text-left">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
                </div>
              )}

              <B2BButton variant="ghost" icon={X} onClick={onDone} className="w-full">
                {t('Done — view batches', 'Selesai — lihat daftar batch')}
              </B2BButton>
            </B2BGlass>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default B2BBulkImport;
