import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, CheckCircle2, Upload, Check } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import {
  createB2BSubmission,
  uploadB2BDocument,
  getLastB2BUploadError,
  B2B_DOC_ACCEPT,
  type SpB2BSubmission,
} from '../../services/supabaseService';
import { moduleIcon } from '../shared/ModuleIcon';
import { B2BGlass, B2BButton } from './dashboard/ui';

interface Props {
  clientId: string;
  client: any;
  onDone: () => void;
  lang: Language;
}

type ProductType = 'FLEET_MV' | 'BONDING' | 'GROUP_HEALTH';

const INPUT = 'w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-400 transition-all';
const LABEL = 'block text-2xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider';

const PRODUCT_LABEL: Record<string, string> = {
  FLEET_MV:     'Armada Kendaraan',
  BONDING:      'Surety Bond',
  GROUP_HEALTH: 'Kesehatan Kumpulan',
};

const DOC_REQS: Record<ProductType, Array<{ key: string; label: string }>> = {
  FLEET_MV: [
    { key: 'vehicle_schedule', label: 'Vehicle Schedule (Excel/CSV)' },
    { key: 'stnk_copies',      label: 'STNK Copies (PDF/ZIP)' },
    { key: 'company_reg',      label: 'Company Registration (SIUP/NIB)' },
    { key: 'npwp',             label: 'NPWP' },
  ],
  BONDING: [
    { key: 'financial_statement', label: 'Financial Statement (2 years)' },
    { key: 'company_profile',     label: 'Company Profile' },
    { key: 'contract_doc',        label: 'Project Contract / Tender Doc' },
    { key: 'company_reg',         label: 'Company Registration' },
  ],
  GROUP_HEALTH: [
    { key: 'employee_census', label: 'Employee Census (Excel)' },
    { key: 'company_reg',     label: 'Company Registration' },
    { key: 'npwp',            label: 'NPWP' },
  ],
};

const STEPS: Array<{ en: string; id: string }> = [
  { en: 'Product',   id: 'Produk' },
  { en: 'Company',   id: 'Perusahaan' },
  { en: 'Details',   id: 'Detail' },
  { en: 'Documents', id: 'Dokumen' },
  { en: 'Review',    id: 'Konfirmasi' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  const emailValid = EMAIL_RE.test(company.pic_email.trim());

  const field = (label: string, key: string, placeholder = '', hint?: string) => (
    <div>
      <label className={LABEL}>{label}</label>
      <input
        className={INPUT}
        placeholder={placeholder}
        value={company[key as keyof typeof company] ?? ''}
        onChange={e => setCompany(prev => ({ ...prev, [key]: e.target.value }))}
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
        onChange={e => setDetails(prev => ({ ...prev, [key]: e.target.value }))}
      />
    </div>
  );

  const detailSelect = (label: string, key: string, options: string[]) => (
    <div>
      <label className={LABEL}>{label}</label>
      <select
        className={INPUT}
        value={details[key] ?? ''}
        onChange={e => setDetails(prev => ({ ...prev, [key]: e.target.value }))}
      >
        <option value="">{t('Select…', 'Pilih…')}</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );

  const canProceedStep1 = productType !== null;
  const canProceedStep2 = Boolean(company.company_name.trim() && company.pic_name.trim() && emailValid);

  const ensureSubmission = async (): Promise<string | null> => {
    if (submissionId) return submissionId;
    const payload: Omit<SpB2BSubmission, 'id' | 'created_at' | 'updated_at'> = {
      client_id: clientId,
      product_type: productType!,
      company_name: company.company_name.trim(),
      pic_name: company.pic_name.trim(),
      pic_phone: company.pic_phone.trim(),
      pic_email: company.pic_email.trim(),
      submission_data: { ...details, npwp: company.npwp.trim(), industry: company.industry.trim() },
      status: 'SUBMITTED',
    };
    const result = await createB2BSubmission(payload);
    if (result?.id) { setSubmissionId(result.id); return result.id; }
    return null;
  };

  const handleNext = async () => {
    if (step === 2) {
      await ensureSubmission();
    }
    setDirection(1);
    setStep(s => s + 1);
  };

  const handleBack = () => {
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
    await ensureSubmission();
    setSubmitting(false);
    onDone();
  };

  const renderStep1 = () => (
    <div className="space-y-3">
      <h2 className="font-black text-lg text-slate-900">{t('Choose Product Type', 'Pilih Jenis Produk')}</h2>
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
            onClick={() => setProductType(type)}
            className={`w-full flex items-start gap-4 rounded-2xl border-2 p-4 text-left transition-all ${
              active
                ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                : 'border-slate-200/80 bg-white/70 hover:border-indigo-300'
            }`}
          >
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
              <Icon size={28} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-black text-sm text-slate-900">{title}</div>
              <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
            </div>
            {active && <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0 mt-1" />}
          </motion.button>
        );
      })}
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-4">
      <h2 className="font-black text-lg text-slate-900">{t('Company & Contact', 'Perusahaan & Kontak')}</h2>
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
      <h2 className="font-black text-lg text-slate-900">{t('Product Details', 'Detail Produk')}</h2>
      {productType === 'FLEET_MV'     && renderStep3Fleet()}
      {productType === 'BONDING'      && renderStep3Bonding()}
      {productType === 'GROUP_HEALTH' && renderStep3Health()}
    </div>
  );

  const renderStep4 = () => {
    const docs = productType ? DOC_REQS[productType] : [];
    return (
      <div className="space-y-4">
        <h2 className="font-black text-lg text-slate-900">{t('Document Upload', 'Unggah Dokumen')}</h2>
        <p className="text-xs text-slate-500">{t('Upload required documents. You can skip and upload later.', 'Unggah dokumen yang diperlukan. Bisa dilengkapi nanti.')}</p>
        {docs.map(({ key, label }) => (
          <div key={key} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-slate-800 truncate">{label}</div>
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

  const renderStep5 = () => (
    <div className="space-y-4">
      <h2 className="font-black text-lg text-slate-900">{t('Review & Confirm', 'Periksa & Konfirmasi')}</h2>
      <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-4 space-y-2">
        <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Product', 'Produk')}</span><span className="font-bold text-slate-900">{productType ? (PRODUCT_LABEL[productType] ?? productType) : '—'}</span></div>
        <div className="flex justify-between text-sm"><span className="text-slate-500">{t('Company', 'Perusahaan')}</span><span className="font-bold text-slate-900">{company.company_name}</span></div>
        <div className="flex justify-between text-sm"><span className="text-slate-500">PIC</span><span className="font-bold text-slate-900">{company.pic_name}</span></div>
        <div className="flex justify-between text-sm"><span className="text-slate-500">Email</span><span className="font-bold text-slate-900 truncate ml-2">{company.pic_email}</span></div>
        {Object.entries(details).map(([k, v]) => (
          v ? <div key={k} className="flex justify-between text-sm"><span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span><span className="font-bold text-slate-900 truncate ml-2">{String(v)}</span></div> : null
        ))}
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">{t('Docs uploaded', 'Dok. terunggah')}</span>
          <span className="font-bold text-slate-900">{Object.keys(uploadedDocs).length}</span>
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

  const steps = [renderStep1, renderStep2, renderStep3, renderStep4, renderStep5];
  const canNext = [canProceedStep1, canProceedStep2, true, true, false];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-5">
        <h1 className="text-2xl font-black text-slate-900" style={{ letterSpacing: '-0.025em' }}>
          {t('New B2B Submission', 'Pengajuan Baru')}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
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
                      ? 'bg-indigo-600 text-white ring-4 ring-indigo-500/20'
                      : 'bg-slate-200/80 text-slate-500'
                }`}>
                  {i < step ? <Check size={13} strokeWidth={3} /> : i + 1}
                </div>
                <span className={`text-2xs font-bold hidden sm:inline ${
                  i < step ? 'text-emerald-700' : i === step ? 'text-indigo-700' : 'text-slate-400'
                }`}>
                  {lang === Language.EN ? st.en : st.id}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 rounded-full transition-colors duration-300 ${i < step ? 'bg-emerald-500' : 'bg-slate-200'}`} />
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

        <div className="flex gap-3 mt-6 pt-5 border-t border-slate-200/70">
          {step > 0 && (
            <B2BButton variant="ghost" icon={ChevronLeft} onClick={handleBack}>
              {t('Back', 'Kembali')}
            </B2BButton>
          )}
          {step < 4 && (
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
