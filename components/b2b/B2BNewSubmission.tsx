import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, CheckCircle2, Upload, Check, Shield, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import {
  createB2BSubmission,
  updateB2BDraftSubmission,
  uploadB2BDocument,
  getLastB2BUploadError,
  listActiveInsurers,
  B2B_DOC_ACCEPT,
  type SpB2BSubmission,
  type SpInsurer,
} from '../../services/supabaseService';
import { moduleIcon } from '../shared/ModuleIcon';
import { B2BGlass, B2BButton, B2BPill, B2B_ICON_STROKE, B2BSkeleton } from './dashboard/ui';

/** Max preferred insurers a client can request — more than this and the
 *  routing loses focus; fewer means SurePath has room to route by capacity. */
const MAX_PREFERRED_INSURERS = 3;

interface Props {
  clientId: string;
  client: any;
  onDone: () => void;
  lang: Language;
}

type ProductType = 'FLEET_MV' | 'BONDING' | 'GROUP_HEALTH';

const INPUT = 'w-full rounded-xl border border-neutral-200 bg-white/80 px-4 py-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-400 transition-all';
const LABEL = 'block text-2xs font-bold text-neutral-500 mb-1.5 uppercase tracking-wider';

const PRODUCT_LABEL: Record<string, string> = {
  FLEET_MV:     'Armada Kendaraan',
  BONDING:      'Surety Bond',
  GROUP_HEALTH: 'Kesehatan Kumpulan',
};

interface DocReq { key: string; en: string; id: string; }
const DOC_REQS: Record<ProductType, DocReq[]> = {
  FLEET_MV: [
    { key: 'vehicle_schedule', en: 'Vehicle Schedule (Excel/CSV)',      id: 'Daftar Kendaraan (Excel/CSV)' },
    { key: 'stnk_copies',      en: 'STNK Copies (PDF/ZIP)',             id: 'Salinan STNK (PDF/ZIP)' },
    { key: 'company_reg',      en: 'Company Registration (SIUP/NIB)',   id: 'Dokumen Perusahaan (SIUP/NIB)' },
    { key: 'npwp',             en: 'NPWP',                              id: 'NPWP' },
  ],
  BONDING: [
    { key: 'financial_statement', en: 'Financial Statement (2 years)',  id: 'Laporan Keuangan (2 tahun)' },
    { key: 'company_profile',     en: 'Company Profile',                id: 'Profil Perusahaan' },
    { key: 'contract_doc',        en: 'Project Contract / Tender Doc',  id: 'Kontrak Proyek / Dokumen Tender' },
    { key: 'company_reg',         en: 'Company Registration',           id: 'Dokumen Perusahaan' },
  ],
  GROUP_HEALTH: [
    { key: 'employee_census', en: 'Employee Census (Excel)',            id: 'Data Karyawan (Excel)' },
    { key: 'company_reg',     en: 'Company Registration',               id: 'Dokumen Perusahaan' },
    { key: 'npwp',            en: 'NPWP',                               id: 'NPWP' },
  ],
};

const STEPS: Array<{ en: string; id: string }> = [
  { en: 'Product',   id: 'Produk' },
  { en: 'Company',   id: 'Perusahaan' },
  { en: 'Details',   id: 'Detail' },
  { en: 'Documents', id: 'Dokumen' },
  { en: 'Insurers',  id: 'Penanggung' },
  { en: 'Review',    id: 'Konfirmasi' },
];

// Stricter than the shape-only regex: requires at least one dot in the
// domain and 2+ char TLD. Keeps obvious typos (e.g. `a@b`) from passing.
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const B2BNewSubmission: React.FC<Props> = ({ clientId, client, onDone, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const reduce = useReducedMotion();

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [productType, setProductType] = useState<ProductType | null>(null);
  const [company, setCompany] = useState({
    company_name: client?.company_name ?? '',
    pic_name: client?.name ?? '',
    pic_phone: client?.phone ?? '',
    pic_email: client?.email ?? '',
    npwp: '',
    industry: client?.company_industry ?? '',
  });
  const [details, setDetails] = useState<Record<string, any>>({});
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // v2.9.31 — the pre-created draft must track what the user edited. Without
  // this dirty flag, backtracking to step 2, changing PIC/company, then
  // moving forward would silently leave the server-side row on its earlier
  // snapshot (audit 2026-12-09).
  const [draftDirty, setDraftDirty] = useState(true);

  // Insurer preference — optional; empty = SurePath routes for the client.
  const [insurers, setInsurers] = useState<SpInsurer[]>([]);
  const [insurersLoading, setInsurersLoading] = useState(false);
  const [insurersError, setInsurersError] = useState<string | null>(null);
  const [preferredInsurerIds, setPreferredInsurerIds] = useState<string[]>([]);
  const [insurerQuery, setInsurerQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setInsurersLoading(true);
      setInsurersError(null);
      try {
        const rows = await listActiveInsurers();
        if (!cancelled) {
          setInsurers(
            rows
              .filter((i) => i.is_active !== false)
              .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999)),
          );
        }
      } catch {
        if (!cancelled) {
          setInsurersError(
            t(
              'Could not load insurer list. You can still submit — SurePath will route the quote.',
              'Daftar penanggung tidak dapat dimuat. Anda tetap bisa mengirim pengajuan — SurePath yang akan merutekan.',
            ),
          );
        }
      } finally {
        if (!cancelled) setInsurersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is stable per-render
  }, []);

  const filteredInsurers = useMemo(() => {
    const needle = insurerQuery.trim().toLowerCase();
    if (!needle) return insurers;
    return insurers.filter((i) => {
      const hay = `${i.name ?? ''} ${i.code ?? ''}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [insurerQuery, insurers]);

  const togglePreferredInsurer = (id: string) => {
    setDraftDirty(true);
    setPreferredInsurerIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_PREFERRED_INSURERS) return prev;
      return [...prev, id];
    });
  };

  const emailValid = EMAIL_RE.test(company.pic_email.trim());

  const markDirty = () => setDraftDirty(true);

  const field = (label: string, key: string, placeholder = '', hint?: string) => (
    <div>
      <label className={LABEL}>{label}</label>
      <input
        className={INPUT}
        placeholder={placeholder}
        value={company[key as keyof typeof company] ?? ''}
        onChange={e => { markDirty(); setCompany(prev => ({ ...prev, [key]: e.target.value })); }}
      />
      {hint && <p className="text-2xs text-rose-600 font-bold mt-1">{hint}</p>}
    </div>
  );

  const detailField = (label: string, key: string, type = 'text', placeholder = '') => (
    <div>
      <label className={LABEL}>{label}</label>
      <input
        type={type}
        className={INPUT}
        placeholder={placeholder}
        value={details[key] ?? ''}
        onChange={e => { markDirty(); setDetails(prev => ({ ...prev, [key]: e.target.value })); }}
      />
    </div>
  );

  const detailSelect = (label: string, key: string, options: string[]) => (
    <div>
      <label className={LABEL}>{label}</label>
      <select
        className={INPUT}
        value={details[key] ?? ''}
        onChange={e => { markDirty(); setDetails(prev => ({ ...prev, [key]: e.target.value })); }}
      >
        <option value="">{t('Select…', 'Pilih…')}</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );

  const canProceedStep1 = productType !== null;
  const canProceedStep2 = Boolean(company.company_name.trim() && company.pic_name.trim() && emailValid);

  const ensureSubmission = async (): Promise<string | null> => {
    const basePayload = {
      company_name: company.company_name.trim(),
      pic_name:     company.pic_name.trim(),
      pic_phone:    company.pic_phone.trim(),
      pic_email:    company.pic_email.trim(),
      submission_data: {
        ...details,
        npwp:                   company.npwp.trim(),
        industry:               company.industry.trim(),
        preferred_insurer_ids:  preferredInsurerIds,
      },
    };

    if (submissionId) {
      if (!draftDirty) return submissionId;
      // v2.9.31 — patch the server-side draft after the user backtracked
      // and edited earlier steps. Previously these edits were silently lost.
      const updated = await updateB2BDraftSubmission(submissionId, basePayload);
      if (!updated) {
        setSubmitError(t(
          'Could not save the latest changes. Check your connection and try again.',
          'Perubahan terbaru belum tersimpan. Periksa koneksi lalu coba lagi.',
        ));
        return null;
      }
      setDraftDirty(false);
      return submissionId;
    }

    const payload: Omit<SpB2BSubmission, 'id' | 'created_at' | 'updated_at'> = {
      client_id:    clientId,
      product_type: productType!,
      status:       'SUBMITTED',
      ...basePayload,
    };
    const result = await createB2BSubmission(payload);
    if (result?.id) {
      setSubmissionId(result.id);
      setDraftDirty(false);
      setSubmitError(null);
      return result.id;
    }
    setSubmitError(t(
      'Could not save the submission. Check your connection and try again.',
      'Pengajuan belum tersimpan. Periksa koneksi lalu coba lagi.',
    ));
    return null;
  };

  const handleNext = async () => {
    setSubmitError(null);
    if (step === 2) {
      const sid = await ensureSubmission();
      if (!sid) return; // error already surfaced via submitError
    }
    setDirection(1);
    setStep(s => s + 1);
  };

  const handleBack = () => {
    setSubmitError(null);
    setDirection(-1);
    setStep(s => s - 1);
  };

  const handleUpload = async (key: string, file: File) => {
    setUploadErrors(prev => ({ ...prev, [key]: '' }));
    setUploadingKey(key);
    const sid = submissionId ?? await ensureSubmission();
    if (!sid) {
      setUploadErrors(prev => ({ ...prev, [key]: t('Could not save the submission, so the document was not uploaded. Check your connection and try again.', 'Pengajuan belum bisa disimpan, jadi dokumen tidak terunggah. Periksa koneksi lalu coba lagi.') }));
      setUploadingKey(null);
      return;
    }
    const url = await uploadB2BDocument(sid, clientId, file, key);
    if (url) setUploadedDocs(prev => ({ ...prev, [key]: url }));
    else setUploadErrors(prev => ({ ...prev, [key]: getLastB2BUploadError() || t('Upload failed. Try again.', 'Unggah gagal. Coba lagi.') }));
    setUploadingKey(null);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    const sid = await ensureSubmission();
    setSubmitting(false);
    // v2.9.31 — the old flow called onDone() unconditionally, so users saw
    // "submission received" even when the gateway write failed silently.
    if (!sid) return; // submitError is already set by ensureSubmission
    onDone();
  };

  const renderStep1 = () => (
    <div className="space-y-3">
      <h2 className="font-black text-lg text-neutral-900">{t('Choose Product Type', 'Pilih Jenis Produk')}</h2>
      {[
        { type: 'FLEET_MV' as ProductType, Icon: moduleIcon('car_protection'), title: t('Fleet MV', 'Armada Kendaraan'), desc: t('Vehicle fleet insurance, 50+ vehicles', 'Asuransi kendaraan armada, 50+ unit') },
        { type: 'BONDING' as ProductType, Icon: moduleIcon('documents'), title: t('Bonding', 'Surety Bond'), desc: t('Contract bonds, bid bonds, performance bonds', 'Jaminan kontrak, penawaran, dan pelaksanaan') },
        { type: 'GROUP_HEALTH' as ProductType, Icon: moduleIcon('family_health'), title: t('Group Health', 'Kesehatan Kumpulan'), desc: t('Employee group health insurance', 'Asuransi kesehatan karyawan kumpulan') },
      ].map(({ type, Icon, title, desc }) => {
        const active = productType === type;
        return (
          <motion.button
            key={type}
            type="button"
            whileHover={reduce ? undefined : { y: -1.5 }}
            whileTap={reduce ? undefined : { scale: 0.985 }}
            onClick={() => { markDirty(); setProductType(type); }}
            className={`w-full flex items-start gap-4 rounded-2xl border-2 p-4 text-left transition-all ${
              active
                ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                : 'border-neutral-200/80 bg-white/70 hover:border-emerald-300'
            }`}
          >
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${active ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-500'}`}>
              <Icon size={28} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-black text-sm text-neutral-900">{title}</div>
              <div className="text-xs text-neutral-500 mt-0.5">{desc}</div>
            </div>
            {active && <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0 mt-1" />}
          </motion.button>
        );
      })}
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-4">
      <h2 className="font-black text-lg text-neutral-900">{t('Company & Contact', 'Perusahaan & Kontak')}</h2>
      {field(t('Company Name *', 'Nama Perusahaan *'), 'company_name')}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {field(t('PIC Name *', 'Nama PIC *'), 'pic_name')}
        {field(t('PIC Phone', 'Telepon PIC'), 'pic_phone', '0812…')}
      </div>
      {field(
        t('PIC Email *', 'Email PIC *'),
        'pic_email',
        'pic@perusahaan.co.id',
        company.pic_email && !emailValid ? t('Enter a valid email address.', 'Masukkan alamat email yang valid.') : undefined,
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {field(t('NPWP / Company Reg No', 'NPWP / No. Perusahaan'), 'npwp')}
        {field(t('Industry', 'Industri'), 'industry')}
      </div>
    </div>
  );

  const renderStep3Fleet = () => (
    <div className="space-y-4">
      {detailField(t('Number of Vehicles', 'Jumlah Kendaraan'), 'num_vehicles', 'number', '50')}
      {detailSelect(t('Vehicle Types', 'Jenis Kendaraan'), 'vehicle_types', ['Sedan', 'SUV', 'Truck', 'Motorcycle', 'Mixed'])}
      {detailField(t('Estimated Fleet Value (IDR)', 'Nilai Armada (IDR)'), 'fleet_value', 'number')}
      {detailSelect(t('Coverage Type', 'Jenis Pertanggungan'), 'coverage_type', ['Comprehensive', 'TLO'])}
      {detailField(t('Locations of Use', 'Lokasi Operasional'), 'locations', 'text', 'Jakarta, Surabaya…')}
      {/* v2.55.0 — periode pertanggungan yang diminta. Multi-tahun (maks. 3
          tahun) untuk mobil baru; Zurich multi-tahun hanya lewat pengajuan ini. */}
      <div className="rounded-2xl border border-neutral-200 p-4 space-y-4">
        <p className="text-sm font-semibold text-neutral-900">{t('Coverage period', 'Periode pertanggungan')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {detailField(t('Effective date', 'Tanggal efektif'), 'coverage_start', 'date')}
          {detailSelect(t('Coverage length', 'Masa pertanggungan'), 'policy_term', ['1 tahun', '2 tahun', '3 tahun'])}
        </div>
        {detailSelect(t('Vehicle condition', 'Kondisi kendaraan'), 'vehicle_condition', ['Baru', 'Bekas', 'Campuran'])}
        <p className="text-xs text-neutral-500 leading-snug">
          {t(
            'More than 1 year (up to 3 years) is for new cars. Zurich multi-year cover is only available through this request; the insurer confirms it before you order.',
            'Lebih dari 1 tahun (maks. 3 tahun) untuk mobil baru. Polis multi-tahun Zurich hanya bisa lewat pengajuan ini, dan asuransi mengonfirmasinya sebelum Anda memesan.',
          )}
        </p>
      </div>
    </div>
  );

  const renderStep3Bonding = () => (
    <div className="space-y-4">
      {detailSelect(t('Bond Type', 'Jenis Jaminan'), 'bond_type', ['Bid Bond', 'Performance Bond', 'Advance Payment Bond', 'Maintenance Bond'])}
      {detailField(t('Project Name', 'Nama Proyek'), 'project_name')}
      {detailField(t('Project Owner', 'Pemilik Proyek'), 'project_owner')}
      {detailField(t('Contract Value (IDR)', 'Nilai Kontrak (IDR)'), 'contract_value', 'number')}
      {detailField(t('Bond Amount (IDR)', 'Nilai Jaminan (IDR)'), 'bond_amount', 'number')}
      {detailField(t('Bond Period (days)', 'Periode Jaminan (hari)'), 'bond_period', 'number')}
    </div>
  );

  const renderStep3Health = () => (
    <div className="space-y-4">
      {detailField(t('Number of Employees', 'Jumlah Karyawan'), 'num_employees', 'number')}
      <div className="grid grid-cols-2 gap-3">
        {detailField(t('Min Age', 'Usia Min'), 'age_min', 'number', '21')}
        {detailField(t('Max Age', 'Usia Maks'), 'age_max', 'number', '55')}
      </div>
      {detailSelect(t('Dependants Included?', 'Termasuk Tanggungan?'), 'dependants', ['Yes', 'No'])}
      {detailSelect(t('Benefit Plan', 'Paket Manfaat'), 'benefit_plan', ['Inpatient Only', 'Inpatient + Outpatient', 'Comprehensive'])}
      {detailField(t('Annual Claim Limit / Person (IDR)', 'Limit Klaim/Orang (IDR)'), 'claim_limit', 'number')}
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-4">
      <h2 className="font-black text-lg text-neutral-900">{t('Product Details', 'Detail Produk')}</h2>
      {productType === 'FLEET_MV'     && renderStep3Fleet()}
      {productType === 'BONDING'      && renderStep3Bonding()}
      {productType === 'GROUP_HEALTH' && renderStep3Health()}
    </div>
  );

  const renderStep4 = () => {
    const docs = productType ? DOC_REQS[productType] : [];
    return (
      <div className="space-y-4">
        <h2 className="font-black text-lg text-neutral-900">{t('Document Upload', 'Unggah Dokumen')}</h2>
        <p className="text-xs text-neutral-500">{t('Upload required documents. You can skip and upload later.', 'Unggah dokumen yang diperlukan. Bisa dilengkapi nanti.')}</p>
        {docs.map(({ key, en, id }) => (
          <div key={key} className="rounded-2xl border border-neutral-200/80 bg-white/70 p-4 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-neutral-800 truncate">{t(en, id)}</div>
              {uploadedDocs[key] && !uploadErrors[key] && (
                <div className="flex items-center gap-1 mt-1 text-emerald-700 text-2xs font-bold">
                  <CheckCircle2 size={12} /> {t('Uploaded', 'Terunggah')}
                </div>
              )}
              {uploadErrors[key] && (
                <p role="alert" className="mt-1 text-2xs font-bold text-rose-600 leading-snug">{uploadErrors[key]}</p>
              )}
            </div>
            <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 ${
              uploadedDocs[key]
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}>
              {uploadingKey === key
                ? <Loader2 size={13} className="animate-spin" />
                : <Upload size={13} />
              }
              {uploadedDocs[key] ? t('Replace', 'Ganti') : t('Upload', 'Unggah')}
              <input
                type="file"
                className="hidden"
                accept={B2B_DOC_ACCEPT}
                disabled={uploadingKey !== null}
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleUpload(key, f); }}
              />
            </label>
          </div>
        ))}
      </div>
    );
  };

  const renderStep5 = () => {
    const selectedCount = preferredInsurerIds.length;
    const limitReached = selectedCount >= MAX_PREFERRED_INSURERS;
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-black text-lg text-neutral-900">
            {t('Choose Preferred Insurers', 'Pilih Perusahaan Asuransi')}
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            {t(
              `Optional. Pick up to ${MAX_PREFERRED_INSURERS} insurers you'd like to receive quotes from. Leave empty to let SurePath route the best match for your profile.`,
              `Opsional. Pilih hingga ${MAX_PREFERRED_INSURERS} perusahaan asuransi yang Anda inginkan untuk menerima penawaran. Kosongkan jika ingin SurePath memilihkan yang paling sesuai.`,
            )}
          </p>
        </div>

        {/* Routing hint banner — surfaces the fallback when none picked */}
        {selectedCount === 0 && (
          <div
            className="flex items-start gap-3 rounded-2xl p-3.5"
            style={{
              background: 'var(--sp-brand-mint, #F2F8EE)',
              border: '1px solid rgba(5,150,105,0.2)',
            }}
          >
            <Sparkles size={15} strokeWidth={B2B_ICON_STROKE} className="text-emerald-700 flex-shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-2xs font-black text-emerald-900 uppercase tracking-widest">
                {t('SurePath will route for you', 'SurePath akan merutekan untuk Anda')}
              </p>
              <p className="text-xs text-emerald-900/80 mt-1 leading-snug">
                {t(
                  'We will match this submission with the insurers whose appetite best fits your product, size, and industry.',
                  'Kami akan mencocokkan pengajuan ini dengan penanggung yang paling sesuai dengan produk, skala, dan industri Anda.',
                )}
              </p>
            </div>
          </div>
        )}

        {/* Selected chips — fast remove */}
        {selectedCount > 0 && (
          <div
            className="flex items-center gap-2 rounded-2xl p-3"
            style={{
              background: 'var(--b2b-glass, rgba(255,255,255,0.78))',
              border: '1px solid var(--b2b-border-alpha, rgba(67,56,202,0.12))',
            }}
          >
            <B2BPill tone="success">{selectedCount}/{MAX_PREFERRED_INSURERS}</B2BPill>
            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
              {preferredInsurerIds.map((id) => {
                const ins = insurers.find((i) => i.id === id);
                if (!ins) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => togglePreferredInsurer(id)}
                    aria-label={t(`Remove ${ins.name ?? ins.code ?? ''}`, `Hapus ${ins.name ?? ins.code ?? ''}`)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                  >
                    <span className="truncate max-w-[12ch]">{ins.name ?? ins.code}</span>
                    <X size={10} strokeWidth={B2B_ICON_STROKE} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Search input, shown once there are enough insurers to need it */}
        {!insurersLoading && insurers.length >= 6 && (
          <div
            className="relative"
            style={{ borderRadius: 14 }}
          >
            <input
              type="search"
              value={insurerQuery}
              onChange={(e) => setInsurerQuery(e.target.value)}
              placeholder={t('Search insurer or code…', 'Cari asuransi atau kode…')}
              aria-label={t('Search insurer', 'Cari perusahaan asuransi')}
              className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all"
              style={{
                background: 'var(--b2b-input-bg, rgba(255,255,255,0.85))',
                border: '1px solid var(--b2b-border-alpha, rgba(67,56,202,0.14))',
              }}
            />
          </div>
        )}

        {/* Insurer grid */}
        {insurersError && (
          <div
            role="alert"
            className="text-xs text-rose-700 font-bold rounded-xl px-3 py-2 bg-rose-50 border border-rose-200"
          >
            {insurersError}
          </div>
        )}

        {insurersLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <B2BSkeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
        ) : filteredInsurers.length === 0 ? (
          <div className="text-center py-8 text-sm text-neutral-500">
            {insurerQuery
              ? t('No insurer matched your search.', 'Tidak ada penanggung yang cocok dengan pencarian.')
              : t('No active insurer available right now.', 'Belum ada penanggung aktif saat ini.')}
          </div>
        ) : (
          <div
            role="listbox"
            aria-multiselectable="true"
            aria-label={t('Preferred insurers', 'Penanggung yang dipilih')}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {filteredInsurers.map((ins) => {
              const selected = preferredInsurerIds.includes(ins.id);
              const disableOthers = !selected && limitReached;
              return (
                <motion.button
                  key={ins.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-disabled={disableOthers}
                  whileHover={reduce || disableOthers ? undefined : { y: -1.5 }}
                  whileTap={reduce || disableOthers ? undefined : { scale: 0.985 }}
                  onClick={() => !disableOthers && togglePreferredInsurer(ins.id)}
                  className={`relative text-left rounded-2xl p-4 transition-all flex items-start gap-3 ${
                    selected
                      ? 'border-2 border-emerald-500 bg-emerald-50/60 shadow-sm'
                      : disableOthers
                        ? 'border border-neutral-200/80 bg-white/40 opacity-50 cursor-not-allowed'
                        : 'border border-neutral-200/80 bg-white/70 hover:border-emerald-300'
                  }`}
                >
                  <div
                    aria-hidden
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      selected ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    <Shield size={18} strokeWidth={B2B_ICON_STROKE} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-black text-sm text-neutral-900 truncate">
                      {ins.name ?? ins.code ?? t('Insurer', 'Penanggung')}
                    </div>
                    {ins.description && (
                      <div className="text-2xs text-neutral-500 mt-0.5 line-clamp-2">
                        {ins.description}
                      </div>
                    )}
                    {Array.isArray(ins.highlight_bullets) && ins.highlight_bullets.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {ins.highlight_bullets.slice(0, 2).map((b, i) => (
                          <span key={i} className="inline-flex items-center px-1.5 py-0.5 rounded-md text-2xs font-bold bg-neutral-100 text-neutral-700">
                            {b}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {selected && <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />}
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderStep6 = () => {
    const selectedInsurerNames = preferredInsurerIds
      .map((id) => insurers.find((i) => i.id === id)?.name ?? insurers.find((i) => i.id === id)?.code)
      .filter(Boolean) as string[];
    return (
      <div className="space-y-4">
        <h2 className="font-black text-lg text-neutral-900">{t('Review & Confirm', 'Periksa & Konfirmasi')}</h2>
        <div className="rounded-2xl bg-neutral-50/80 border border-neutral-200/70 p-4 space-y-2">
          <div className="flex justify-between text-sm"><span className="text-neutral-500">{t('Product', 'Produk')}</span><span className="font-bold text-neutral-900">{productType ? (PRODUCT_LABEL[productType] ?? productType) : '—'}</span></div>
          <div className="flex justify-between text-sm"><span className="text-neutral-500">{t('Company', 'Perusahaan')}</span><span className="font-bold text-neutral-900">{company.company_name}</span></div>
          <div className="flex justify-between text-sm"><span className="text-neutral-500">PIC</span><span className="font-bold text-neutral-900">{company.pic_name}</span></div>
          <div className="flex justify-between text-sm"><span className="text-neutral-500">Email</span><span className="font-bold text-neutral-900 truncate ml-2">{company.pic_email}</span></div>
          {Object.entries(details).map(([k, v]) => (
            v ? <div key={k} className="flex justify-between text-sm"><span className="text-neutral-500 capitalize">{k.replace(/_/g, ' ')}</span><span className="font-bold text-neutral-900 truncate ml-2">{String(v)}</span></div> : null
          ))}
          <div className="flex justify-between text-sm">
            <span className="text-neutral-500">{t('Docs uploaded', 'Dok. terunggah')}</span>
            <span className="font-bold text-neutral-900">{Object.keys(uploadedDocs).length}</span>
          </div>
          <div className="flex justify-between text-sm items-start gap-2">
            <span className="text-neutral-500 flex-shrink-0">{t('Preferred insurers', 'Penanggung dipilih')}</span>
            <span className="font-bold text-neutral-900 text-right min-w-0">
              {selectedInsurerNames.length > 0
                ? selectedInsurerNames.join(', ')
                : t('SurePath will route', 'Dirutekan SurePath')}
            </span>
          </div>
        </div>
        <B2BButton
          variant="success"
          loading={submitting}
          onClick={handleSubmit}
          className="w-full py-3.5"
        >
          {t('Submit Submission', 'Kirim Pengajuan')}
        </B2BButton>
      </div>
    );
  };

  const steps = [renderStep1, renderStep2, renderStep3, renderStep4, renderStep5, renderStep6];
  const canNext = [canProceedStep1, canProceedStep2, true, true, true, false];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-5">
        <h1 className="text-2xl font-black text-neutral-900" style={{ letterSpacing: '-0.025em' }}>
          {t('New B2B Submission', 'Pengajuan Baru')}
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          {t('Submit a single corporate insurance request.',
             'Ajukan permintaan asuransi korporat satuan (Armada, Surety Bond, atau Kesehatan Kumpulan).')}
        </p>
      </div>
      <B2BGlass className="p-6 lg:p-8">
        {/* Step indicator */}
        <div className="flex items-center gap-1.5 mb-6">
          {STEPS.map((st, i) => (
            <React.Fragment key={st.en}>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-black transition-all ${
                  i < step
                    ? 'bg-emerald-600 text-white'
                    : i === step
                      ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/20'
                      : 'bg-neutral-200/80 text-neutral-500'
                }`}>
                  {i < step ? <Check size={13} strokeWidth={3} /> : i + 1}
                </div>
                <span className={`text-2xs font-bold hidden sm:inline ${
                  i < step ? 'text-emerald-700' : i === step ? 'text-emerald-700' : 'text-neutral-400'
                }`}>
                  {lang === Language.EN ? st.en : st.id}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 rounded-full transition-colors duration-300 ${i < step ? 'bg-emerald-500' : 'bg-neutral-200'}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 18 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -14 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {steps[step]?.()}
          </motion.div>
        </AnimatePresence>

        {submitError && (
          <div
            role="alert"
            className="mt-5 rounded-xl px-3 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 flex items-start gap-2"
          >
            <span className="flex-1 leading-snug">{submitError}</span>
            <button
              type="button"
              onClick={() => setSubmitError(null)}
              aria-label={t('Dismiss', 'Tutup')}
              className="p-0.5 text-rose-400 hover:text-rose-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 rounded"
            >
              <X size={12} strokeWidth={B2B_ICON_STROKE} />
            </button>
          </div>
        )}

        <div className="flex gap-3 mt-6 pt-5 border-t border-neutral-200/70">
          {step > 0 && (
            <B2BButton variant="ghost" icon={ChevronLeft} onClick={handleBack}>
              {t('Back', 'Kembali')}
            </B2BButton>
          )}
          {step < STEPS.length - 1 && (
            <B2BButton
              variant="success"
              disabled={!canNext[step]}
              onClick={handleNext}
              className="flex-1"
            >
              {t('Next', 'Lanjut')} <ChevronRight size={15} />
            </B2BButton>
          )}
        </div>
      </B2BGlass>
    </div>
  );
};

export default B2BNewSubmission;
