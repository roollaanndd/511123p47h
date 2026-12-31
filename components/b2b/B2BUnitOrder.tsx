// B2BUnitOrder — order asuransi TLO SATUAN (mobil / motor / alat berat) langsung
// dari portal B2B, memakai rate & skema fleet yang sedang aktif
// (sp_b2b_fleet_rate_sets — dikelola admin di CMS: Katalog & Harga → Rate Fleet
// B2B). Satu order = satu batch dengan 1 item, sehingga seluruh pipeline yang
// sudah teruji terpakai tanpa jalur baru: recompute otoritatif server
// (actions/b2bBulk.ts → b2b_bulk_create_batch), invoice Xendit per batch
// (create-b2b-bulk-invoice), sampai penerbitan polis induk (admin_b2b_bulk_issue).
//
// Angka di layar hanya PREVIEW — matematika premi tidak pernah dipercaya dari
// klien; server menghitung ulang dari kelas/zona/TSI yang disubmit. Mesin rating
// dan kebijakan flag identik dengan impor massal (buildLineItem), jadi hasil
// order satuan dan baris spreadsheet untuk unit yang sama pasti identik.
//
// v2.8.23 — tiga hal yang hanya ada di order unit:
//   • Tanggal efektif pertanggungan (hari ini s/d 60 hari ke depan).
//   • Multi-tahun sampai 6 tahun: begitu jangka waktu lewat 12 bulan, nilai
//     pertanggungan menyusut 10% per tahun dan jadwal per tahunnya tampil.
//   • Diskon bisa diturunkan dari plafon rate set, dan klien memilih apakah
//     diskon itu tertera di polis.
// Ketiganya tetap dihitung/divalidasi ulang oleh server.
//
// v2.8.24 — dua hal yang dilaporkan owner hilang dibanding apps mitra:
//   • Pilihan pertanggungan Comprehensive (mobil & motor) di samping TLO.
//     Alat berat tetap TLO — tidak ada tarif comprehensive OJK untuknya.
//   • Merk dan tipe dipilih dari database kendaraan yang sama dengan apps
//     mitra (services/vehicleDatabase.ts + harga kelolaan admin). Memilih
//     merk, tipe, dan tahun mengisi harga pasar referensi ke OTR dan nilai
//     pertanggungan; keduanya tetap bisa disunting, dan kendaraan yang tidak
//     ada di daftar bisa diketik manual.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Car, Bike, Construction, Loader2, CheckCircle2, AlertTriangle, ExternalLink,
  Info, CalendarDays, TrendingDown, ShieldCheck, ShieldAlert,
  Camera, Upload, X, Download, Droplets, Mountain, Flame, Users, Wrench, Sparkles, Building2, Check,
  ScanLine, FileText, Shield, Landmark, Umbrella, Star, Award, Zap, CircleDot,
} from 'lucide-react';
import { Language } from '../../types';
import {
  buildLineItem, getActiveBulkRateConfig, addMonthsToIsoDate, isValidIsoDate, isLikelyCommercialBody,
  MULTI_YEAR_DEPRECIATION_RATE, TPL_OPTIONS,
  type VehicleClass, type Zone, type BuiltLineItem, type FleetCoverage, type FleetAddOns,
} from '../../services/b2bFleetRating';
import {
  VEHICLE_BRANDS, MOTO_BRANDS, getModelsForBrand, getModelsForMotoBrand,
  getMarketValueForYear, getMarketValueForMotoYear,
} from '../../services/vehicleDatabase';
import {
  createB2BBulkBatch, createB2BBulkInvoice, b2bFriendlyError,
  listActiveB2BPlans, type SpB2BPlan,
  listActiveInsurers, type SpInsurer,
} from '../../services/supabaseService';
import { uploadB2BUnitDocument, uploadB2BVehiclePhoto } from '../../services/storage';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { validateVehiclePhoto, type SurveyAnalysisResult } from '../../services/geminiService';
import { pathyAnalyzeVehiclePhotos } from '../../services/pathyVision';
import { readSurveyPhotoFile } from '../../services/surveyPhotoMeta';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import {
  fromB2BUnitOrder, hasEnoughUsedVehiclePhotos, hasNewVehicleDocument,
  isPolicyCopyStillValid, validateB2BUnitOrder,
  type B2BAttachment, type VehicleCondition,
} from '../../services/b2bUnitOrder';
import { normalizeAccent, normalizeIcon } from '../../services/clayTheme';
import { safeExternalUrl } from '../../services/b2bSecurity';
import { formatIDR } from '../../src/i18n';
import { B2BInsurerPicker } from './B2BInsurerPicker';
import { assessInsurerProduct } from '../../services/purchaseEligibility';
import { listPurchasableInsurerProducts } from '../../services/supabaseService';
import { maxTermMonths, needsMultiYearSubmission } from '../../supabase/functions/_shared/policyTerm';
import type { SpInsurerProduct } from '../../services/dbTypes';
import StepFlowShell, { StepInfoDrawer } from '../shared/StepFlowShell';
import {
  DEFAULT_PAYMENT_SELECTION,
  type QuotationPaymentSelection,
} from '../../services/quotationPayment';
import QuotationPaymentSelector from '../shared/QuotationPaymentSelector';
import { clearB2BOrderDraft, saveB2BOrderDraft } from '../../services/b2bOrderDraft';

// v2.9.15 — ikon kustom admin. Kuncinya identik dengan CLAY_ICON_OPTIONS dan
// validasi gateway; fallback Building2 bila data lama belum punya ikon.
const CLAY_ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  building: Building2,
  shield: Shield,
  'shield-check': ShieldCheck,
  landmark: Landmark,
  umbrella: Umbrella,
  star: Star,
  award: Award,
  sparkles: Sparkles,
  zap: Zap,
  'circle-dot': CircleDot,
};
const ClayIcon: React.FC<{ icon?: string | null; size?: number; className?: string }> = ({ icon, size = 18, className }) => {
  const Icon = CLAY_ICON_MAP[normalizeIcon(icon)] ?? Building2;
  return <Icon size={size} className={className} />;
};

export interface B2BUnitDraft {
  vehicleClass: VehicleClass;
  vehicleCondition: VehicleCondition;
  coverage: FleetCoverage;
  make: string;
  model: string;
  modelYear: string;
  plateNo: string;
  regionText: string;
  zoneOverride: Zone | '';
  financingValue: string;
  otr: string;
  commercialBody: boolean;
  startDate: string;
  tenorMonths: number;
  discountPct: string;
  discountShown: boolean;
  planId: string;
  preferredInsurerId: string;
  addons: FleetAddOns;
  nasabahName: string;
}

interface Props {
  clientId: string;
  client: any;
  onDone: () => void;
  lang: Language;
  /** 'order' = 5-step single-screen official unit order (default); 'quote' = 2-step quick calculator & quotation. */
  mode?: 'order' | 'quote';
  /** Tombol kembali di langkah pertama; tanpa ini dipakai `onDone`. */
  onBack?: () => void;
  /** Optional draft carried over from Hitung premi, or resumed from this device (services/b2bOrderDraft.ts). */
  initialDraft?: Partial<B2BUnitDraft> | null;
  /** 1-tap upgrade from Quote mode into Order Unit carrying all entered state. */
  onUpgradeToOrder?: (draft: B2BUnitDraft) => void;
  /** Melapor apakah ada isian yang belum dikirim, agar portal bisa meminta konfirmasi sebelum keluar. */
  onDirtyChange?: (dirty: boolean) => void;
}

const fmtPct = (n: number) => `${(n * 100).toFixed(3).replace(/\.?0+$/, '')}%`;

// Jangka waktu: tenor pendek multifinance (6 bulan) dan 1 tahun. v2.53.0 —
// lebih dari 12 bulan hanya untuk mobil baru dengan asuransi OONA, maks. 36
// bulan (aturan owner 18 Des 2026, _shared/policyTerm.ts; server menolak
// selebihnya).
const DURATION_OPTIONS: Array<{ months: number; en: string; id: string }> = [
  { months: 6,  en: '6 mo',  id: '6 bln' },
  { months: 12, en: '1 yr',  id: '1 thn' },
  { months: 18, en: '18 mo', id: '18 bln' },
  { months: 24, en: '2 yr',  id: '2 thn' },
  { months: 36, en: '3 yr',  id: '3 thn' },
];
const START_DATE_MAX_DAYS_AHEAD = 60;
// Nilai <option> untuk "tidak ada di daftar" — tidak mungkin bentrok dengan nama merk/tipe.
const OTHER = '__lainnya__';
const THIS_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 22 }, (_, i) => THIS_YEAR + 1 - i);

const pad2 = (n: number) => String(n).padStart(2, '0');
const localIsoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDaysIso = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localIsoDate(d);
};
const fmtDate = (iso: string, lang: Language) =>
  isValidIsoDate(iso)
    ? new Date(`${iso}T00:00:00`).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

const fmtMonthYear = (iso: string, lang: Language) =>
  isValidIsoDate(iso)
    ? new Date(`${iso}T00:00:00`).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { month: 'short', year: 'numeric' })
    : '—';

const CLASS_OPTIONS: Array<{ id: VehicleClass; label: string; icon: React.FC<{ size?: number; className?: string }> }> = [
  { id: 'CAR', label: 'Mobil', icon: Car },
  { id: 'MOTORCYCLE', label: 'Motor', icon: Bike },
  { id: 'HEAVY_EQUIPMENT', label: 'Alat Berat', icon: Construction },
];

const inputCls =
  'bg-white dark:bg-ds-card2 border border-ds-border rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30 focus:border-brand-600 transition-colors w-full text-ds-ink dark:text-white placeholder:text-ds-ink3 placeholder:font-normal';

const labelCls = 'text-xs font-bold text-ds-ink2 dark:text-neutral-300 mb-1.5 block';

const B2BUnitOrder: React.FC<Props> = ({
  clientId,
  client,
  onDone,
  onBack,
  lang,
  mode = 'order',
  initialDraft = null,
  onUpgradeToOrder,
  onDirtyChange,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const isQuoteMode = mode === 'quote';
  const [wizardStep, setWizardStep] = useState(0);

  // Snapshot skema rate aktif — dibaca sekali saat form dibuka. Kalau admin
  // mengubah rate di CMS, portal berikutnya memuat versi baru (App memasang
  // config aktif saat startup, getActiveBulkRateConfig di bawah membacanya).
  const [rateConfig] = useState(() => getActiveBulkRateConfig());

  const [vehicleClass, setVehicleClass] = useState<VehicleClass>(initialDraft?.vehicleClass ?? 'CAR');
  const [coverage, setCoverage] = useState<FleetCoverage>(initialDraft?.coverage ?? 'COMPREHENSIVE');
  // true = merk/tipe diketik manual (kendaraan tidak ada di database).
  const [manualBrand, setManualBrand] = useState(false);
  const [manualModel, setManualModel] = useState(false);
  const [nasabahName, setNasabahName] = useState(initialDraft?.nasabahName ?? '');
  const [nasabahPhone, setNasabahPhone] = useState('');
  const [nasabahAddress, setNasabahAddress] = useState('');
  const [contractNo, setContractNo] = useState('');
  const [make, setMake] = useState(initialDraft?.make ?? '');
  const [model, setModel] = useState(initialDraft?.model ?? '');
  const [modelYear, setModelYear] = useState(initialDraft?.modelYear ?? String(THIS_YEAR));
  const [plateNo, setPlateNo] = useState(initialDraft?.plateNo ?? '');
  const [regionText, setRegionText] = useState(initialDraft?.regionText ?? '');
  const [zoneOverride, setZoneOverride] = useState<Zone | ''>(initialDraft?.zoneOverride ?? '');
  const [financingValue, setFinancingValue] = useState(initialDraft?.financingValue ?? '');
  const [otr, setOtr] = useState(initialDraft?.otr ?? '');
  const [commercialBody, setCommercialBody] = useState(initialDraft?.commercialBody ?? false);
  const [tenorMonths, setTenorMonths] = useState(initialDraft?.tenorMonths ?? 12);
  const [today] = useState(() => localIsoDate(new Date()));
  const maxStartDate = addDaysIso(today, START_DATE_MAX_DAYS_AHEAD);
  const [startDate, setStartDate] = useState(initialDraft?.startDate ?? today);
  // '' = pakai plafon diskon rate set untuk kelas unit ini.
  const [discountPct, setDiscountPct] = useState(initialDraft?.discountPct ?? '');
  const [discountShown, setDiscountShown] = useState(initialDraft?.discountShown ?? true);

  // v2.9.1 — perluasan, paket, foto kendaraan.
  const [addons, setAddons] = useState<FleetAddOns>(initialDraft?.addons ?? {
    flood: false, earthquake: false, srcc: false, terrorism: false,
    tplLimit: 0, authorizedWorkshop: false, paDriver: false, paPassengerSeats: 0,
  });
  const [plans, setPlans] = useState<SpB2BPlan[]>([]);
  const [planId, setPlanId] = useState<string>(initialDraft?.planId ?? '');
  // Satu array untuk SEMUA lampiran: foto (BEKAS), BSTK/faktur (BARU),
  // copy polis, dan STNK hasil pemindaian. Slot menentukan kewajibannya.
  const [photos, setPhotos] = useState<B2BAttachment[]>([]);
  const [photoDataUrls, setPhotoDataUrls] = useState<Record<string, string>>({});
  const [photoValidation, setPhotoValidation] = useState<Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>>({});
  const [surveyAiLoading, setSurveyAiLoading] = useState(false);
  const [surveyAiResult, setSurveyAiResult] = useState<SurveyAnalysisResult | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<string>('');
  const [photoError, setPhotoError] = useState('');
  // v2.9.13 — kondisi unit & data pendukung dari STNK/copy polis.
  const [vehicleCondition, setVehicleCondition] = useState<VehicleCondition>(initialDraft?.vehicleCondition ?? 'BEKAS');
  const [engineNo, setEngineNo] = useState('');
  const [chassisNo, setChassisNo] = useState('');
  const [color, setColor] = useState('');
  const [policyCopyEnabled, setPolicyCopyEnabled] = useState(false);
  const [policyCopyExpiry, setPolicyCopyExpiry] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrMessage, setOcrMessage] = useState('');
  // v2.9.7 — pilihan asuransi (opsional). Server memverifikasi ulang; nama
  // insurer tersimpan di `notes` batch sebagai catatan admin.
  const [insurers, setInsurers] = useState<SpInsurer[]>([]);
  const [loadingInsurers, setLoadingInsurers] = useState(true);
  const [paymentSelection, setPaymentSelection] = useState<QuotationPaymentSelection>(DEFAULT_PAYMENT_SELECTION);
  const [preferredInsurerId, setPreferredInsurerId] = useState<string>(initialDraft?.preferredInsurerId ?? '');
  // v2.20.0 — produk mobil asuransi pilihan, untuk menilai unit dengan aturan
  // underwriting yang sama dengan Agent App. Server menilai ulang saat batch
  // dibuat; di sini hanya agar klien melihat alasannya sebelum mengirim.
  const [preferredProduct, setPreferredProduct] = useState<SpInsurerProduct | null>(null);

  useEffect(() => {
    let alive = true;
    listActiveB2BPlans().then(ps => { if (alive) setPlans(ps); });
    listActiveInsurers()
      .then(ins => { if (alive) setInsurers(ins); })
      .finally(() => { if (alive) setLoadingInsurers(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!preferredInsurerId || vehicleClass !== 'CAR') { setPreferredProduct(null); return; }
    listPurchasableInsurerProducts('CAR', coverage)
      .then(products => { if (alive) setPreferredProduct(products.find(p => p.insurer_id === preferredInsurerId) ?? null); })
      .catch(() => { if (alive) setPreferredProduct(null); });
    return () => { alive = false; };
  }, [preferredInsurerId, vehicleClass, coverage]);

  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState('');
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<{ batchId: string; batchNumber: string; total: number; period: string } | null>(null);

  // Isian yang belum dikirim: keluar dari wizard (menu lain, tombol kembali,
  // muat ulang/tutup tab) tidak boleh membuangnya diam-diam (audit B2B).
  const isDirty = !batchResult && (
    wizardStep > 0 || !!initialDraft ||
    [nasabahName, nasabahPhone, nasabahAddress, contractNo, make, model, plateNo,
      regionText, financingValue, otr, engineNo, chassisNo, color].some(v => String(v ?? '').trim() !== '') ||
    photos.length > 0
  );
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  useEffect(() => () => { onDirtyChange?.(false); }, [onDirtyChange]);
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Browser lama butuh returnValue terisi agar dialog muncul.
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const isCar = vehicleClass === 'CAR';
  const isHeavy = vehicleClass === 'HEAVY_EQUIPMENT';
  const isMoto = vehicleClass === 'MOTORCYCLE';
  // Alat berat hanya TLO; pilihan pengguna untuk kelas lain diingat.
  const effectiveCoverage: FleetCoverage = isHeavy ? 'TLO' : coverage;

  // ── Database kendaraan (sama dengan apps mitra) ───────────────────────────
  const brandList = isHeavy ? [] : isMoto ? MOTO_BRANDS : VEHICLE_BRANDS;
  const brandInList = brandList.includes(make);
  const modelList = useMemo(
    () => (!brandInList ? [] : isMoto ? getModelsForMotoBrand(make) : getModelsForBrand(make)),
    [brandInList, isMoto, make],
  );
  const modelInList = modelList.includes(model);
  const yearNum = Number(modelYear) || 0;
  const marketValue = useMemo(() => {
    if (isHeavy || !brandInList || !modelInList || !yearNum) return null;
    return isMoto ? getMarketValueForMotoYear(make, model, yearNum) : getMarketValueForYear(make, model, yearNum);
  }, [isHeavy, isMoto, brandInList, modelInList, make, model, yearNum]);

  // Harga pasar referensi mengisi OTR dan nilai pertanggungan. Angka yang
  // sudah diketik sendiri oleh pengguna tidak ditimpa: hanya diisi bila masih
  // kosong atau masih sama dengan isian otomatis sebelumnya. Dilakukan di
  // handler (bukan effect) supaya urutannya pasti.
  const [autoPrice, setAutoPrice] = useState('');
  const lookupPrice = (cls: VehicleClass, brand: string, mdl: string, year: number): number | null => {
    if (cls === 'HEAVY_EQUIPMENT' || !brand || !mdl || !year) return null;
    return cls === 'MOTORCYCLE' ? getMarketValueForMotoYear(brand, mdl, year) : getMarketValueForYear(brand, mdl, year);
  };
  const applyPrice = (price: number | null) => {
    const untouched = (current: string) => current === '' || current === autoPrice;
    if (price == null || price <= 0) {
      // Tidak ada harga referensi: buang isian otomatis lama, biarkan ketikan pengguna.
      if (autoPrice !== '') {
        if (otr === autoPrice) setOtr('');
        if (financingValue === autoPrice) setFinancingValue('');
        setAutoPrice('');
      }
      return;
    }
    const next = String(Math.round(price));
    if (untouched(otr)) setOtr(next);
    if (untouched(financingValue)) setFinancingValue(next);
    setAutoPrice(next);
  };

  const changeClass = (next: VehicleClass) => {
    if (next === vehicleClass) return;
    setVehicleClass(next);
    setMake(''); setModel(''); setManualBrand(false); setManualModel(false);
    setCommercialBody(false);
    applyPrice(null); // angka dari kendaraan sebelumnya tidak berlaku untuk kelas lain
  };
  const changeBrand = (value: string) => {
    if (value === OTHER) { setManualBrand(true); setManualModel(true); setMake(''); setModel(''); applyPrice(null); return; }
    setManualBrand(false); setManualModel(false); setMake(value); setModel('');
    applyPrice(null);
  };
  const changeModel = (value: string) => {
    if (value === OTHER) { setManualModel(true); setModel(''); applyPrice(null); return; }
    setManualModel(false); setModel(value);
    // Pickup/truk/van punya tarif sendiri — tebak dari nama tipe, tetap bisa diubah.
    if (isCar && value) setCommercialBody(isLikelyCommercialBody(`${make} ${value}`));
    applyPrice(lookupPrice(vehicleClass, make, value, yearNum));
  };
  const changeYear = (value: string) => {
    setModelYear(value);
    if (brandInList && modelInList) applyPrice(lookupPrice(vehicleClass, make, model, Number(value) || 0));
  };
  const isMultiYear = tenorMonths > 12;
  // v2.53.0 — tenor > 12 bulan hanya mobil baru + asuransi pilihan OONA.
  const termInsurer = insurers.find(i => i.id === preferredInsurerId) ?? null;
  const termCtx = {
    insurerCode: termInsurer?.code,
    insurerName: termInsurer?.name,
    vehicleType: vehicleClass,
    isBrandNew: vehicleCondition === 'BARU',
    channel: 'B2B' as const,
  };
  const maxTenorMonths = maxTermMonths(termCtx);
  const multiYearViaSubmission = needsMultiYearSubmission(termCtx);
  const durationOptions = DURATION_OPTIONS.filter(o => o.months <= maxTenorMonths);
  useEffect(() => {
    if (tenorMonths > maxTenorMonths) setTenorMonths(12);
  }, [tenorMonths, maxTenorMonths]);
  const discountCap = isHeavy ? rateConfig.discountRateHeavy : rateConfig.discountRateStandard;
  const discountCapPct = Math.round(discountCap * 10000) / 100;
  // Diskon yang diminta: kosong → plafon; selain itu dijepit 0..plafon (server
  // menjepit ulang dengan aturan yang sama).
  const requestedDiscount = discountPct.trim() === ''
    ? discountCap
    : Math.min(Math.max((Number(discountPct.replace(',', '.')) || 0) / 100, 0), discountCap);
  const endDate = addMonthsToIsoDate(startDate, tenorMonths);

  // Paket yang sedang dipilih (null = tidak ada).
  const selectedPlan = useMemo(() => plans.find(p => p.id === planId) ?? null, [plans, planId]);

  // Preview live — mesin rating yang sama persis dengan impor massal.
  const built: BuiltLineItem = useMemo(() => buildLineItem({
    rowNo: 1,
    nasabahName,
    nasabahPhone: nasabahPhone || undefined,
    nasabahAddress: nasabahAddress || undefined,
    contractNo: contractNo || undefined,
    tenorMonths,
    financingValue: Number(financingValue) || 0,
    jenisBrg: vehicleClass === 'HEAVY_EQUIPMENT' ? 'ALAT BERAT' : vehicleClass === 'MOTORCYCLE' ? 'MOTOR' : 'MOBIL',
    make: make || undefined,
    typeName: model || undefined,
    modelYear: Number(modelYear) || undefined,
    otr: Number(otr) || 0,
    plateNo: plateNo || undefined,
    regionText: regionText || undefined,
    vehicleClassOverride: vehicleClass,
    commercialBodyOverride: isCar ? commercialBody : undefined,
    zoneOverride: zoneOverride === '' ? undefined : zoneOverride,
    depreciationRate: isMultiYear ? MULTI_YEAR_DEPRECIATION_RATE : 0,
    discountRateOverride: requestedDiscount,
    coverage: effectiveCoverage,
    addons,
    planLoadingRate: selectedPlan ? Number(selectedPlan.loading_rate) : 0,
  }), [vehicleClass, nasabahName, nasabahPhone, nasabahAddress, contractNo, make, model, modelYear, otr, plateNo, regionText, zoneOverride, financingValue, commercialBody, tenorMonths, isCar, isMultiYear, requestedDiscount, effectiveCoverage, addons, selectedPlan]);

  const adminFeeForClass = vehicleClass === 'MOTORCYCLE' ? rateConfig.adminFeeMotorcycle : isHeavy ? rateConfig.adminFeeHeavy : rateConfig.adminFeeCar;
  const zoneLabel = built.zoneSource === 'override'
    ? t(`Zone ${built.zone} (manual)`, `Zona ${built.zone} (manual)`)
    : built.zoneSource === 'plate'
      ? t(`Zone ${built.zone} (from plate)`, `Zona ${built.zone} (dari plat)`)
      : built.zoneSource === 'region'
        ? t(`Zone ${built.zone} (from region)`, `Zona ${built.zone} (dari wilayah)`)
        : t('Zone 3 (please check)', 'Zona 3 (perlu dicek)');

  // Validasi klien mengikuti aturan gateway (server tetap memeriksa ulang).
  const validate = (): string | null => validateB2BUnitOrder({
    t,
    isCar,
    isHeavy,
    nasabahName,
    make,
    model,
    modelYear,
    financingValue,
    otr,
    commercialBody,
    startDate,
    discountPct,
    discountCapPct,
    vehicleCondition,
    attachments: photos,
    policyCopyEnabled,
    policyCopyExpiry,
    today,
  });

  const unitUw = useMemo(() => {
    if (!preferredProduct || !isCar || !make.trim()) return null;
    const sumInsured = Number(otr) > 0 ? Number(otr) : Number(financingValue) || 0;
    if (sumInsured <= 0) return null;
    return assessInsurerProduct(preferredProduct, {
      make: make.trim(),
      year: Number(modelYear) || THIS_YEAR,
      sumInsured,
      vehicleClass: commercialBody ? 'COMMERCIAL_VEHICLE' : 'PASSENGER',
      useCategory: commercialBody ? 'COMMERCIAL' : 'CORPORATE',
      isBrandNew: vehicleCondition === 'BARU',
      isEv: false,
      isSportCar: false,
      paPassengerSeats: addons.paPassengerSeats,
    });
  }, [preferredProduct, isCar, make, otr, financingValue, modelYear, commercialBody, vehicleCondition, addons.paPassengerSeats]);
  const unitDeclined = unitUw?.decision === 'DECLINE';

  const handleSubmit = async () => {
    if (unitDeclined) {
      setError(t('This unit does not meet the selected insurer\'s underwriting rules. Choose another insurer or leave it empty.', 'Unit ini tidak memenuhi syarat underwriting asuransi pilihan. Pilih asuransi lain atau kosongkan pilihan.'));
      return;
    }
    const v = validate();
    if (v) { setError(v); return; }
    // v2.26.0 — foto survei yang skornya di bawah 80 tidak bisa dikirim.
    if (surveyAiResult?.success && surveyAiResult.auditVerdict === 'REJECTED') {
      setError(t('The survey photos were rejected (score below 80). Replace the photos with issues and run the check again.', 'Foto survei ditolak (skor di bawah 80). Ganti foto yang bermasalah lalu nilai ulang.'));
      return;
    }
    setError('');
    setSubmitting(true);
    // Nama perusahaan: pakai apa pun yang ada di profil klien; server akan
    // mengambil alih dari sp_users bila kosong (fallback name → 'Klien B2B').
    const companyName = String(
      client?.company_name ?? client?.companyName ?? client?.name ?? '',
    ).trim();
    const result = await createB2BBulkBatch({
      companyName,
      sourceFileName: t('unit-order', 'order-satuan'),
      preferredInsurerId: preferredInsurerId || null,
      items: [{
        rowNo: 1,
        nasabahName: nasabahName.trim(),
        nasabahPhone: nasabahPhone.trim() || undefined,
        nasabahAddress: nasabahAddress.trim() || undefined,
        contractNo: contractNo.trim() || undefined,
        tenorMonths,
        financingValue: Number(financingValue),
        vehicleClass,
        commercialBody: isCar ? commercialBody : undefined,
        make: make.trim() || undefined,
        model: model.trim() || undefined,
        modelYear: Number(modelYear) || undefined,
        otr: isCar ? (Number(otr) || undefined) : undefined,
        plateNo: plateNo.trim() || undefined,
        regionText: regionText.trim() || undefined,
        zone: built.zone,
        flags: built.flags,
        coverageStartDate: startDate,
        multiYearDepreciation: isMultiYear,
        discountRate: requestedDiscount,
        discountShownOnPolicy: discountShown,
        coverage: effectiveCoverage,
        addons: isHeavy ? undefined : addons,
        planId: planId || null,
        vehiclePhotos: photos.map(p => ({ slot: p.slot, url: p.url, size_bytes: p.size_bytes })),
        // v2.9.13 — kondisi unit & copy polis divalidasi ulang server.
        vehicleCondition,
        policyCopyExpiry: policyCopyEnabled ? policyCopyExpiry : undefined,
        engineNo: engineNo.trim() || undefined,
        chassisNo: chassisNo.trim() || undefined,
      }],
    });
    setSubmitting(false);
    if ('error' in result) { setError(b2bFriendlyError(result.error, lang === Language.EN)); return; }
    setBatchResult({
      batchId: result.batch.id,
      batchNumber: result.batch.batch_number,
      total: result.totals?.totalAmount ?? built.totalPremium,
      period: `${fmtDate(startDate, lang)} – ${fmtDate(endDate, lang)}`,
    });
  };

  // ── Foto kendaraan + Analisa Survei AI (Pathy) ──────────────────────────
  const handlePhotoUpload = async (slot: string, label: string, file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    setUploadingSlot(slot);
    const [res, dataUrl] = await Promise.all([
      uploadB2BVehiclePhoto(clientId, slot, file),
      // v2.26.0 — baca berkas asli sekali (nama berkas, tanggal ambil, GPS,
      // penanda AI) sebelum dikompres untuk penilaian foto.
      readSurveyPhotoFile(file).then(r => r.dataUrl).catch(() => ''),
    ]);
    setUploadingSlot('');
    if ('error' in res) { setPhotoError(res.error); return; }
    setPhotos(prev => {
      const without = prev.filter(p => p.slot !== slot);
      return [...without, { slot, label, url: res.url, size_bytes: res.size_bytes }];
    });
    if (dataUrl) {
      setPhotoDataUrls(prev => ({ ...prev, [slot]: dataUrl }));
      setSurveyAiResult(null);
      setPhotoValidation(prev => ({ ...prev, [slot]: { status: 'LOADING' } }));
      void validateVehiclePhoto(dataUrl, label)
        .then(v => {
          setPhotoValidation(prev => ({
            ...prev,
            [slot]: { status: v.valid ? 'VALID' : 'INVALID', msg: v.issue },
          }));
        })
        .catch(() => {
          setPhotoValidation(prev => ({ ...prev, [slot]: { status: 'VALID' } }));
        });
    }
  };

  const removePhoto = (slot: string) => {
    setPhotos(prev => prev.filter(p => p.slot !== slot));
    setPhotoDataUrls(prev => {
      if (!(slot in prev)) return prev;
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setPhotoValidation(prev => {
      if (!(slot in prev)) return prev;
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setSurveyAiResult(null);
  };

  const surveyPhotoEntries = useMemo(
    () =>
      Object.entries(photoDataUrls)
        .filter(([slot, data]) => /^(depan|belakang|rangka|samping-|dashboard)/.test(slot) && Boolean(data))
        .map(([id, data]) => ({ id, data })),
    [photoDataUrls],
  );

  const runB2BSurveyAi = async () => {
    if (surveyPhotoEntries.length < 3 || surveyAiLoading) return;
    setSurveyAiLoading(true);
    setSurveyAiResult(null);
    try {
      const result = await pathyAnalyzeVehiclePhotos(
        surveyPhotoEntries,
        make.trim()
          ? {
              brand: make.trim(),
              model: model.trim() || '-',
              color: color.trim() || 'N/A',
              plate: plateNo.trim() || '-',
              chassis: chassisNo.trim() || undefined,
            }
          : undefined,
        'B2B',
      );
      setSurveyAiResult(result);
    } catch (e: any) {
      setSurveyAiResult({
        success: false,
        error: `Analisa Pathy gagal: ${String(e?.message ?? e).slice(0, 200)}`,
      });
    } finally {
      setSurveyAiLoading(false);
    }
  };

  /** BSTK / faktur / copy polis — sama seperti foto, tapi menerima PDF. */
  const handleDocumentUpload = async (slot: string, label: string, file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    setUploadingSlot(slot);
    const res = await uploadB2BUnitDocument(clientId, slot, file);
    setUploadingSlot('');
    if ('error' in res) { setPhotoError(res.error); return; }
    setPhotos(prev => [
      ...prev.filter(p => p.slot !== slot),
      { slot, label, url: res.url, size_bytes: res.size_bytes },
    ]);
  };

  // ── Scan STNK ────────────────────────────────────────────────────────────
  // Memakai edge function `stnk-ocr` yang sama dengan aplikasi agent. Field
  // yang lolos validasi mengisi form otomatis; yang gagal tetap bisa diketik
  // manual, dan pesan statusnya jujur (tidak mengklaim sukses saat ERROR).
  const handleStnkPick = (file: File) => {
    setOcrMessage('');
    setOcrBusy(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result: StnkOcrResult = await extractStnkOcr(reader.result as string);
        const readable = result.ok || result.status === 'PARTIAL';
        if (readable) {
          const brand = result.brand ?? '';
          const knownBrand = !isHeavy && brandList.includes(brand);
          if (brand) {
            setMake(brand);
            setManualBrand(!isHeavy && !knownBrand);
            setManualModel(!isHeavy && !knownBrand);
          }
          const models = !isHeavy && knownBrand
            ? (isMoto ? getModelsForMotoBrand(brand) : getModelsForBrand(brand))
            : [];
          const modelName = result.model ?? '';
          const knownModel = models.find(m => modelName && m.toUpperCase() === modelName.toUpperCase()) ?? modelName;
          if (modelName) {
            setModel(knownModel);
            setManualModel(!knownBrand);
          }
          const yearInt = result.year ?? (Number(modelYear) || 0);
          if (yearInt) setModelYear(String(yearInt));
          if (result.plate) setPlateNo(result.plate.toUpperCase());
          if (result.region) setRegionText(result.region);
          if (result.zone) setZoneOverride(result.zone);
          if (result.engineNo) setEngineNo(result.engineNo);
          if (result.vin) setChassisNo(result.vin);
          if (result.color) setColor(result.color);
          const price = !isHeavy && brand && knownModel && yearInt
            ? (isMoto ? getMarketValueForMotoYear(brand, knownModel, yearInt) : getMarketValueForYear(brand, knownModel, yearInt))
            : null;
          applyPrice(price);
          setOcrMessage(t(
            `STNK read: ${brand || '-'} ${knownModel} ${yearInt || ''}. Vehicle fields filled in. Please check them before submitting.`,
            `STNK terbaca: ${brand || '-'} ${knownModel} ${yearInt || ''}. Data kendaraan sudah terisi, periksa lagi sebelum mengirim.`,
          ));
          // Foto STNK ikut tersimpan sebagai lampiran (tidak dihitung sebagai
          // foto wajib BEKAS — slot 'stnk' sengaja dikecualikan gateway).
          const up = await uploadB2BVehiclePhoto(clientId, 'stnk', file);
          if (!('error' in up)) {
            setPhotos(prev => [
              ...prev.filter(p => p.slot !== 'stnk'),
              { slot: 'stnk', label: 'STNK', url: up.url, size_bytes: up.size_bytes },
            ]);
          }
        } else {
          setOcrMessage(t(
            'The STNK could not be read reliably. Fill the vehicle fields manually below.',
            'STNK tidak terbaca dengan pasti. Isi data kendaraan secara manual di bawah.',
          ));
        }
      } catch (e) {
        console.error('[B2B] STNK OCR:', e);
        setOcrMessage(t('Failed to scan the STNK. Try a sharper photo.', 'Gagal memindai STNK. Coba foto yang lebih jelas.'));
      } finally {
        setOcrBusy(false);
      }
    };
    reader.onerror = () => {
      setOcrBusy(false);
      setOcrMessage(t('Could not read that file.', 'Gagal membaca berkas.'));
    };
    reader.readAsDataURL(file);
  };

  // ── Unduh penawaran ──────────────────────────────────────────────────────
  // v2.9.13 — B2B tidak punya generator sendiri lagi. Data order dipetakan
  // ke QuotationSlipData lalu memakai publishAndDownloadQuotation, jadi PDF,
  // QR e-quotation, kop, dan 4 halaman US Letter SAMA PERSIS dengan agent.
  const preferredInsurer = insurers.find(i => i.id === preferredInsurerId) ?? null;
  const buildUnitOrderSlipData = () => {
    if (!isQuoteMode) {
      const v = validate();
      if (v) { setError(v); return null; }
    } else if (!Number(financingValue)) {
      setError(t('Enter sum insured (TSI) before generating a quotation.', 'Isi nilai pertanggungan (TSI) sebelum membuat penawaran.'));
      return null;
    }
    setError('');
    const companyName = String(client?.company_name ?? client?.companyName ?? client?.name ?? 'Klien B2B').trim() || 'Klien B2B';

    return fromB2BUnitOrder({
      companyName,
      nasabahName: nasabahName.trim() || t('Prospective customer', 'Calon nasabah'),
      nasabahPhone: nasabahPhone.trim() || undefined,
      nasabahAddress: nasabahAddress.trim() || undefined,
      contractNo: contractNo.trim() || undefined,
      vehicleClass,
      vehicleCondition,
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      modelYear: Number(modelYear) || undefined,
      plateNo: plateNo.trim() || undefined,
      engineNo: engineNo.trim() || undefined,
      chassisNo: chassisNo.trim() || undefined,
      color: color.trim() || undefined,
      financingValue: Number(financingValue) || 0,
      otr: isCar ? (Number(otr) || undefined) : undefined,
      tenorMonths,
      coverageStartDate: startDate,
      coverageEndDate: endDate,
      insurerName: preferredInsurer?.name,
      insurerLogoUrl: preferredInsurer?.logo_url ?? undefined,
      addons: isHeavy ? undefined : addons,
      planName: selectedPlan?.name,
      planLoading: built.planLoading, // rupiah, bukan loading_rate
      discountShown,
      line: built,
      attachments: photos,
      payment: paymentSelection,
    });
  };

  const buildCurrentDraft = (): B2BUnitDraft => ({
    vehicleClass,
    vehicleCondition,
    coverage: effectiveCoverage,
    make,
    model,
    modelYear,
    plateNo,
    regionText,
    zoneOverride,
    financingValue,
    otr,
    commercialBody,
    startDate,
    tenorMonths,
    discountPct,
    discountShown,
    planId,
    preferredInsurerId,
    addons,
    nasabahName,
  });

  // Order yang belum dikirim tersimpan di perangkat ini, tanpa data pribadi.
  const draftKey = isQuoteMode ? '' : JSON.stringify([
    vehicleClass, vehicleCondition, effectiveCoverage, make, model, modelYear, zoneOverride, financingValue, otr, commercialBody,
    startDate, tenorMonths, discountPct, discountShown, planId, preferredInsurerId, addons,
  ]);
  useEffect(() => {
    if (!draftKey) return;
    if (batchResult) { clearB2BOrderDraft(clientId); return; }
    const timer = window.setTimeout(() => { saveB2BOrderDraft(clientId, buildCurrentDraft()); }, 400);
    return () => window.clearTimeout(timer);
    // `draftKey` sudah mewakili semua isian yang disimpan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, batchResult, clientId]);

  const handleDownloadProposal = async () => {
    if (!preferredInsurer) {
      setError(t('Select an insurer before generating an insurer-branded quotation.', 'Pilih penanggung sebelum membuat penawaran dengan identitas logo penanggung.'));
      return;
    }
    if (!preferredInsurer.logo_url) {
      setError(t('The selected insurer has no approved logo configured. Ask an admin to update the insurer profile before downloading.', 'Logo resmi penanggung terpilih belum dikonfigurasi. Minta admin memperbarui profil penanggung sebelum mengunduh.'));
      return;
    }
    const data = buildUnitOrderSlipData();
    if (!data) return;
    setDownloadingPdf(true);
    try {
      await publishAndDownloadQuotation(data, {
        sourceApp: 'B2B',
        totalPremiumNumeric: built.totalPremium,
        orderId: batchResult?.batchId,
      });
    } catch (e) {
      setError(t('Failed to download quotation.', 'Gagal mengunduh penawaran.'));
      console.error('[B2B] publishAndDownloadQuotation:', e);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCreateInvoice = async () => {
    if (!batchResult) return;
    setInvoiceLoading(true);
    const res = await createB2BBulkInvoice(batchResult.batchId);
    setInvoiceLoading(false);
    if (res?.invoice_url) setInvoiceUrl(res.invoice_url);
    else setError(t('Failed to create invoice. Try again.', 'Gagal membuat invoice. Coba lagi.'));
  };

  // Ordered single-screen step lists for Quote (2 steps) and Order (5 steps, or 4 for Heavy Equipment)
  const activeStepDefs = useMemo(() => {
    if (isQuoteMode) {
      return [
        { id: 'quote-unit', label: t('Unit & Rate', 'Unit & Tarif'), title: t('Unit & Fleet Rate Simulation', 'Simulasi Unit & Tarif Fleet'), subtitle: t('Enter vehicle specs, TSI, and tenor; the fleet rate updates as you type.', 'Isi spesifikasi unit, TSI, dan tenor; tarif fleet dihitung saat Anda mengisi.') },
        { id: 'quote-offer', label: t('Plan & Quote', 'Paket & Penawaran'), title: t('Plan, Extensions & Quotation Export', 'Paket, Perluasan & Cetak Penawaran'), subtitle: t('Choose insurer, plan, and riders, then export a PDF or continue to an official order.', 'Pilih asuransi, paket, dan perluasan, lalu cetak PDF atau lanjutkan jadi order resmi.') },
      ] as const;
    }
    const base = [
      { id: 'unit', label: t('Unit', 'Unit'), title: t('Unit & Vehicle Value', 'Data Unit & Nilai Pertanggungan'), subtitle: t('Choose vehicle class, condition, coverage, and TSI.', 'Pilih kelas kendaraan, kondisi, jaminan, dan nilai pertanggungan.') },
      { id: 'period', label: t('Period & Plan', 'Periode & Paket'), title: t('Coverage Period, Discount & Plan', 'Periode, Diskon & Paket Asuransi'), subtitle: t('Set effective date, tenor, discount ceiling, plan, insurer, and riders.', 'Atur tanggal efektif, tenor, diskon, paket, asuransi, dan perluasan.') },
      { id: 'customer', label: t('Customer', 'Nasabah'), title: t('Customer, Contract & Vehicle IDs', 'Nasabah, Kontrak & Identitas Unit'), subtitle: t('Enter debtor details, financing contract, engine/VIN, and colour.', 'Isi nama debitur, no. kontrak, no. mesin/rangka, dan warna.') },
      ...(!isHeavy ? [{ id: 'docs', label: t('Docs & AI', 'Lampiran'), title: t('Documents & AI Photo Survey', 'Lampiran & Survei Foto AI'), subtitle: vehicleCondition === 'BARU' ? t('Upload BSTK or vehicle invoice (no photos required).', 'Unggah BSTK atau faktur kendaraan (tanpa foto).') : t('Upload min. 3 vehicle photos and run Pathy AI survey pre-check.', 'Unggah min. 3 foto kendaraan lalu jalankan analisa survei AI.') }] : []),
      { id: 'review', label: t('Review', 'Periksa'), title: t('Review & Submit Unit Order', 'Tinjau & Kirim Order Unit'), subtitle: t('Verify fleet rating breakdown, then submit or download quotation PDF.', 'Periksa rincian tarif fleet, lalu kirim order atau unduh PDF penawaran.') },
    ];
    return base;
  }, [isQuoteMode, isHeavy, vehicleCondition, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const clampedStep = Math.min(wizardStep, activeStepDefs.length - 1);
  const currentStepDef = activeStepDefs[clampedStep];

  // ── Panel sukses ────────────────────────────────────────────────────────────
  if (batchResult) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30 p-6 text-center space-y-3">
          <CheckCircle2 size={36} className="mx-auto text-emerald-600 dark:text-emerald-400" />
          <p className="text-base font-black text-ds-ink dark:text-white">{t('Unit order submitted', 'Order unit terkirim')}</p>
          <p className="text-sm text-ds-ink2">
            {t('Batch', 'Batch')} <span className="font-mono font-bold">{batchResult.batchNumber}</span>
            {' · '}{formatIDR(batchResult.total)}
          </p>
          <p className="text-xs font-bold text-ds-ink2">
            {t('Coverage period', 'Periode pertanggungan')}: {batchResult.period}
          </p>
          <p className="text-2xs text-ds-ink3 leading-relaxed">
            {t(
              'The price has been checked against the current fleet rates. Next, pay the invoice. The policy is issued once the payment is received.',
              'Harganya sudah dicek ulang dengan tarif armada yang berlaku. Berikutnya, bayar tagihannya. Polis terbit setelah pembayaran diterima.',
            )}
          </p>
          {(() => {
            const safeInvoice = safeExternalUrl(invoiceUrl);
            return safeInvoice ? (
              <a
                href={safeInvoice}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-500 transition-all active:scale-95"
              >
                <ExternalLink size={13} /> {t('Open payment invoice', 'Buka invoice pembayaran')}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleCreateInvoice}
                disabled={invoiceLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-500 transition-all active:scale-95 disabled:opacity-50"
              >
                {invoiceLoading ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
                {t('Create payment invoice', 'Buat invoice pembayaran')}
              </button>
            );
          })()}
          <div>
            <button onClick={onDone} className="text-xs font-bold text-ds-ink3 hover:text-ds-ink2 underline underline-offset-2">
              {t('View in Batch Fleet list', 'Lihat di daftar Armada Massal')} →
            </button>
          </div>
        </div>
        {error && <p role="alert" className="text-xs font-bold text-rose-600 text-center">{error}</p>}
      </div>
    );
  }

  // ── Reusable Compact Section Renderers ──────────────────────────────────────

  const renderRateSchemeDrawer = () => (
    <StepInfoDrawer
      title={t('Active fleet rate scheme', 'Skema tarif fleet aktif')}
      summary={`${fmtPct(built.rate)} · ${t('disc up to', 'diskon s/d')} ${fmtPct(discountCap)} · ${t('admin', 'admin')} ${formatIDR(adminFeeForClass)}`}
    >
      <p className="text-xs leading-relaxed">
        {isHeavy
          ? <>Rate alat berat (TLO) <b>{fmtPct(rateConfig.heavyEquipmentRate)}</b> · </>
          : <>{t('This unit', 'Unit ini')}: {effectiveCoverage === 'COMPREHENSIVE' ? 'Comprehensive' : 'TLO'}, rate <b>{fmtPct(built.rate)}</b> ({t('OJK floor rate, zone', 'tarif batas bawah OJK, zona')} {built.zone}) · </>}
        {t('discount', 'diskon')} <b>{t('up to', 's/d')} {fmtPct(discountCap)}</b> · {t('admin fee', 'biaya admin')} <b>{formatIDR(adminFeeForClass)}</b> · {t('minimum', 'minimum')} <b>{formatIDR(rateConfig.minPremiumGross)}</b>
      </p>
    </StepInfoDrawer>
  );

  const renderUnitInputsCard = (includeStnk: boolean) => (
    <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 space-y-3">
      {/* Row 1: Class + Coverage/Condition compact pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <span className={labelCls}>{t('Vehicle class', 'Kelas kendaraan')}</span>
          <div className="grid grid-cols-3 gap-1.5">
            {CLASS_OPTIONS.map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => changeClass(opt.id)}
                className={`flex items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-2xs font-black transition-all ${
                  vehicleClass === opt.id
                    ? 'border-emerald-500 bg-emerald-50/70 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-ds-border bg-white dark:bg-ds-card2 text-ds-ink2 hover:border-emerald-400'
                }`}
              >
                <opt.icon size={14} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className={labelCls}>{t('Coverage', 'Jaminan')}</span>
            <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-white/5 p-1 rounded-xl" role="radiogroup" aria-label={t('Coverage', 'Jenis pertanggungan')}>
              {(['COMPREHENSIVE', 'TLO'] as const).map(cov => {
                const disabled = isHeavy && cov === 'COMPREHENSIVE';
                const active = effectiveCoverage === cov;
                return (
                  <button
                    key={cov}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => setCoverage(cov)}
                    className={`py-1.5 rounded-lg text-[11px] font-black transition-all disabled:opacity-40 ${
                      active ? 'bg-emerald-700 text-white shadow-xs' : 'text-ds-ink2'
                    }`}
                  >
                    {cov === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}
                  </button>
                );
              })}
            </div>
          </div>

          {!isHeavy && (
            <div>
              <span className={labelCls}>{t('Condition', 'Kondisi')} *</span>
              <div className="grid grid-cols-2 gap-1 bg-neutral-100 dark:bg-white/5 p-1 rounded-xl" role="radiogroup" aria-label={t('Vehicle condition', 'Kondisi kendaraan')}>
                {([
                  { id: 'BARU' as const, label: t('New', 'Baru') },
                  { id: 'BEKAS' as const, label: t('Used', 'Bekas') },
                ]).map(opt => {
                  const active = vehicleCondition === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setVehicleCondition(opt.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-black transition-all ${
                        active ? 'bg-emerald-700 text-white shadow-xs' : 'text-ds-ink2'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact 1-line STNK Scan Strip + Commercial Body checkbox */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isCar && (
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={commercialBody}
              onChange={e => setCommercialBody(e.target.checked)}
              className="w-3.5 h-3.5 accent-emerald-600"
            />
            <span className="text-2xs font-bold text-ds-ink2">
              {t('Commercial body (pickup / truck / van)', 'Bodi komersial (pickup / truk / van)')}
            </span>
          </label>
        )}

        {includeStnk && !isHeavy && (
          <label className={`inline-flex items-center gap-1.5 rounded-lg border border-jade-300 bg-jade-50 dark:bg-jade-950/40 px-2.5 py-1 text-2xs font-black text-jade-800 dark:text-jade-200 cursor-pointer hover:bg-jade-100 ${ocrBusy ? 'opacity-60 cursor-wait' : ''}`}>
            {ocrBusy ? <Loader2 size={12} className="animate-spin" /> : <ScanLine size={12} />}
            {ocrBusy ? t('Scanning STNK…', 'Memindai STNK…') : t('Scan STNK to fill in', 'Pindai STNK, langsung terisi')}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={ocrBusy}
              onChange={e => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) handleStnkPick(f);
              }}
            />
          </label>
        )}
      </div>

      {ocrMessage && (
        <p role="status" className="text-2xs font-bold text-jade-800 dark:text-jade-200 bg-jade-50 dark:bg-jade-950/30 rounded-lg px-3 py-1.5">{ocrMessage}</p>
      )}

      {/* Brand · Model · Year */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div>
          <label className={labelCls} htmlFor="unit-brand">{t('Brand', 'Merk')}{!isHeavy && ' *'}</label>
          {isHeavy ? (
            <input id="unit-brand" className={inputCls} value={make} onChange={e => setMake(e.target.value)} placeholder="Komatsu" />
          ) : (
            <>
              <select
                id="unit-brand"
                className={inputCls}
                value={manualBrand ? OTHER : (brandInList ? make : '')}
                onChange={e => changeBrand(e.target.value)}
              >
                <option value="">{t('Choose brand', 'Pilih merk')}</option>
                {brandList.map(b => <option key={b} value={b}>{b}</option>)}
                <option value={OTHER}>{t('Not listed, type it in', 'Tidak ada di daftar, ketik sendiri')}</option>
              </select>
              {manualBrand && (
                <input className={`${inputCls} mt-1.5`} value={make} onChange={e => setMake(e.target.value)} placeholder={t('Type brand', 'Ketik merk')} aria-label={t('Brand (manual)', 'Merk (manual)')} />
              )}
            </>
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="unit-model">{t('Type / model', 'Tipe / model')}{!isHeavy && ' *'}</label>
          {isHeavy ? (
            <input id="unit-model" className={inputCls} value={model} onChange={e => setModel(e.target.value)} placeholder="PC200-8" />
          ) : (
            <>
              {!manualBrand && (
                <select
                  id="unit-model"
                  className={inputCls}
                  value={manualModel ? OTHER : (modelInList ? model : '')}
                  onChange={e => changeModel(e.target.value)}
                  disabled={!brandInList}
                >
                  <option value="">{brandInList ? t('Choose type', 'Pilih tipe') : t('Brand first', 'Pilih merk dulu')}</option>
                  {modelList.map(m => <option key={m} value={m}>{m}</option>)}
                  {brandInList && <option value={OTHER}>{t('Not listed, type it in', 'Tidak ada di daftar, ketik sendiri')}</option>}
                </select>
              )}
              {manualModel && (
                <input id={manualBrand ? 'unit-model' : undefined} className={`${inputCls} ${manualBrand ? '' : 'mt-1.5'}`} value={model} onChange={e => setModel(e.target.value)} placeholder={t('Type model', 'Ketik tipe')} aria-label={t('Type / model (manual)', 'Tipe / model (manual)')} />
              )}
            </>
          )}
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className={labelCls} htmlFor="unit-year">{t('Year', 'Tahun')}</label>
          <select id="unit-year" className={inputCls} value={modelYear} onChange={e => changeYear(e.target.value)}>
            {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {!isHeavy && marketValue != null && marketValue > 0 && (
        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-lg px-3 py-1.5">
          {t('Market ref', 'Harga pasar')}: {formatIDR(marketValue)} ({formatIDR(marketValue * 0.95)} – {formatIDR(marketValue * 1.05)})
        </p>
      )}

      {/* Plate / Region (Order) + Zone / TSI / OTR */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {!isQuoteMode && (
          <div>
            <label className={labelCls}>{t('Plate number', 'No. plat')}</label>
            <input className={inputCls} value={plateNo} onChange={e => setPlateNo(e.target.value.toUpperCase())} placeholder="B 1234 XYZ" />
          </div>
        )}
        <div>
          <label className={labelCls}>{t('Zone', 'Zona')}</label>
          <select className={inputCls} value={zoneOverride} onChange={e => setZoneOverride(e.target.value === '' ? '' : (Number(e.target.value) as Zone))}>
            <option value="">{zoneLabel}</option>
            <option value={1}>{t('Zone 1, Sumatera', 'Zona 1, Sumatera')}</option>
            <option value={2}>{t('Zone 2, Jabodetabek', 'Zona 2, Jabodetabek')}</option>
            <option value={3}>{t('Zone 3, other areas', 'Zona 3, wilayah lain')}</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>{t('Sum insured (TSI)', 'Nilai pertanggungan (TSI)')} *</label>
          <input className={inputCls} inputMode="numeric" value={financingValue} onChange={e => setFinancingValue(e.target.value.replace(/\D/g, ''))} placeholder="250000000" />
        </div>
        {isCar && !commercialBody && (
          <div>
            <label className={labelCls}>{t('OTR price', 'Harga OTR')} *</label>
            <input className={inputCls} inputMode="numeric" value={otr} onChange={e => setOtr(e.target.value.replace(/\D/g, ''))} placeholder="280000000" />
          </div>
        )}
        {!isQuoteMode && (
          <div>
            <label className={labelCls}>{t('Region / city', 'Wilayah / kota')}</label>
            <input className={inputCls} value={regionText} onChange={e => setRegionText(e.target.value)} placeholder="Jakarta" />
          </div>
        )}
      </div>
    </div>
  );

  const renderPeriodAndDiscountCard = (compactForQuote: boolean) => (
    <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 space-y-3">
      {!compactForQuote && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className={labelCls} htmlFor="unit-start-date">{t('Effective date', 'Tanggal efektif')} *</label>
            <input id="unit-start-date" type="date" className={inputCls} value={startDate} min={today} max={maxStartDate} onChange={e => setStartDate(e.target.value)} />
          </div>
          <div>
            <span className={labelCls}>{t('Ends', 'Berakhir')}</span>
            <div className="rounded-xl border border-dashed border-ds-border px-3 py-2 text-xs sm:text-sm font-bold text-ds-ink dark:text-white flex items-center gap-1.5">
              <CalendarDays size={13} className="text-ds-ink3" /> {fmtDate(endDate, lang)}
              <span className="ml-auto text-2xs font-semibold text-ds-ink3 tabular-nums">
                {tenorMonths % 12 === 0
                  ? t(`${tenorMonths / 12} yr`, `${tenorMonths / 12} thn`)
                  : t(`${tenorMonths} mo`, `${tenorMonths} bln`)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Duration pills */}
      <div>
        <span className={labelCls}>{t('Duration', 'Jangka waktu')}</span>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${durationOptions.length}, minmax(0, 1fr))` }}
          role="radiogroup"
          aria-label={t('Duration', 'Jangka waktu')}
        >
          {durationOptions.map(opt => {
            const active = tenorMonths === opt.months;
            return (
              <button
                key={opt.months}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTenorMonths(opt.months)}
                className={`rounded-lg border-2 py-1.5 text-2xs font-black transition-all active:scale-95 ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/70 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-ds-border bg-white text-ds-ink2 hover:border-emerald-400 dark:bg-ds-card2'
                }`}
              >
                {lang === Language.EN ? opt.en : opt.id}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-2xs text-ds-ink3 leading-snug">
          {maxTenorMonths > 12
            ? t(`New car with ${termInsurer?.name ?? 'this insurer'}: up to 3 years. Sum insured reduces 10% each year.`, `Mobil baru dengan ${termInsurer?.name ?? 'asuransi ini'}: bisa sampai 3 tahun. Nilai pertanggungan turun 10% per tahun.`)
            : multiYearViaSubmission
              ? t('Up to 1 year here. For a Zurich policy longer than 1 year, send it first through the Requests menu.', 'Di sini paling lama 1 tahun. Untuk polis Zurich lebih dari 1 tahun, ajukan dulu lewat menu Pengajuan.')
              : t('Up to 1 year. Multi-year (max 3 years) is only for new cars insured with OONA or Intra Asia.', 'Paling lama 1 tahun. Multi-tahun (maks. 3 tahun) hanya untuk mobil baru dengan asuransi OONA atau Intra Asia.')}
        </p>
      </div>

      {/* Discount row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center pt-1">
        <div>
          <label className={labelCls} htmlFor="unit-discount">{t(`Discount % (max ${discountCapPct}%)`, `Diskon % (maks. ${discountCapPct}%)`)}</label>
          <input
            id="unit-discount"
            className={inputCls}
            inputMode="decimal"
            value={discountPct}
            onChange={e => setDiscountPct(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
            placeholder={String(discountCapPct)}
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer sm:pt-4">
          <input type="checkbox" checked={discountShown} onChange={e => setDiscountShown(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
          <span className="text-xs font-bold text-ds-ink dark:text-white">{t('Show discount on policy', 'Diskon tertera di polis')}</span>
        </label>
      </div>

      {/* Multi-year depreciation collapsed into StepInfoDrawer so step stays 1 screen */}
      {isMultiYear && (
        <StepInfoDrawer
          title={tenorMonths % 12 === 0
            ? t(`Year-by-year schedule (${tenorMonths / 12} years)`, `Jadwal per tahun (${tenorMonths / 12} tahun)`)
            : t(`Year-by-year schedule (${tenorMonths} months)`, `Jadwal per tahun (${tenorMonths} bulan)`)}
          summary={`-${MULTI_YEAR_DEPRECIATION_RATE * 100}% / ${t('yr', 'thn')}`}
        >
          <div className="space-y-2 pt-1">
            <p className="text-2xs flex items-start gap-1.5">
              <TrendingDown size={13} className="shrink-0 mt-0.5 text-jade-600" />
              {t(`Sum insured reduces ${MULTI_YEAR_DEPRECIATION_RATE * 100}% each year. Rate locked from year 1.`, `Nilai pertanggungan turun ${MULTI_YEAR_DEPRECIATION_RATE * 100}% per tahun. Rate dikunci dari tahun ke-1.`)}
            </p>
            {built.schedule.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-2xs">
                  <thead>
                    <tr className="text-left text-neutral-500">
                      <th className="py-1 pr-2">{t('Yr', 'Thn')}</th>
                      <th className="py-1 pr-2 hidden sm:table-cell">{t('Period', 'Periode')}</th>
                      <th className="py-1 pr-2 text-right">TSI</th>
                      <th className="py-1 text-right">{t('Gross', 'Gross')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {built.schedule.map(row => {
                      const from = addMonthsToIsoDate(startDate, 12 * (row.year - 1));
                      const to = addMonthsToIsoDate(startDate, 12 * (row.year - 1) + row.months);
                      return (
                        <tr key={row.year} className="border-t border-neutral-100 dark:border-white/10">
                          <td className="py-1 pr-2 font-black">{row.year} <span className="sm:hidden text-neutral-400">({fmtMonthYear(from, lang)})</span></td>
                          <td className="py-1 pr-2 hidden sm:table-cell">{fmtDate(from, lang)} – {fmtDate(to, lang)}</td>
                          <td className="py-1 pr-2 text-right tabular-nums font-semibold">{formatIDR(row.sumInsured)}</td>
                          <td className="py-1 text-right tabular-nums font-bold">{formatIDR(row.premiumGross)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </StepInfoDrawer>
      )}
    </div>
  );

  const renderPlanInsurerAddonsSection = () => (
    <div className="space-y-2.5">
      {plans.length > 0 && (
        <StepInfoDrawer
          title={t('Insurance plan (optional)', 'Paket asuransi (opsional)')}
          summary={selectedPlan ? selectedPlan.name : t('Standard (no plan)', 'Standar (tanpa paket)')}
          defaultOpen={plans.length <= 3}
        >
          <div className="clay-grid pt-1">
            <PlanCard
              label={t('No plan', 'Tanpa paket')}
              description={t('Standard price', 'Harga standar')}
              active={!planId}
              icon="shield"
              loadingPct={null}
              lang={lang}
              onClick={() => setPlanId('')}
            />
            {plans.map(p => (
              <PlanCard
                key={p.id}
                label={p.name}
                description={p.description}
                active={planId === p.id}
                accentColor={p.accent_color}
                icon={p.icon}
                loadingPct={p.loading_rate}
                benefits={p.benefits}
                pros={p.pros}
                cons={p.cons}
                featured={p.featured === true}
                lang={lang}
                onClick={() => setPlanId(p.id)}
              />
            ))}
          </div>
        </StepInfoDrawer>
      )}

      {(loadingInsurers || insurers.length > 0) && (
        <StepInfoDrawer
          title={t('Preferred insurance company', 'Pilihan perusahaan asuransi')}
          summary={
            loadingInsurers
              ? t('Loading active insurers…', 'Memuat penanggung aktif…')
              : preferredInsurer
                ? preferredInsurer.name
                : t('Optional (required for branded PDF)', 'Opsional (wajib untuk PDF berlogo)')
          }
          defaultOpen
        >
          <div className="pt-1.5">
            <B2BInsurerPicker
              insurers={insurers}
              selectedId={preferredInsurerId}
              onSelect={setPreferredInsurerId}
              lang={lang}
              loading={loadingInsurers}
              disabled={submitting}
              compact
            />
            {unitUw && (unitUw.decision !== 'ACCEPT' || unitUw.loadingPct > 0) && (
              <div
                role={unitDeclined ? 'alert' : 'status'}
                className={`mt-3 rounded-xl border p-3 text-xs ${unitDeclined
                  ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100'}`}
              >
                <p className="font-black">
                  {unitDeclined
                    ? t(`${preferredInsurer?.name ?? 'This insurer'} cannot cover this unit`, `${preferredInsurer?.name ?? 'Asuransi ini'} tidak dapat menjamin unit ini`)
                    : unitUw.decision === 'REFER'
                      ? t('Needs insurer approval', 'Perlu persetujuan asuransi')
                      : t(`Vehicle age loading +${unitUw.loadingPct}% applies`, `Berlaku loading usia kendaraan +${unitUw.loadingPct}%`)}
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {unitUw.findings.filter(f => f.severity !== 'INFO').map(f => <li key={f.code + f.message}>{f.message}</li>)}
                </ul>
                <p className="mt-1 opacity-80">
                  {t('Assumes corporate use (commercial body: commercial vehicle). Final pricing comes from the insurer quote.', 'Diasumsikan pemakaian korporat (bodi komersial: kendaraan niaga). Harga akhir mengikuti penawaran asuransi.')}
                </p>
              </div>
            )}
          </div>
        </StepInfoDrawer>
      )}

      {!isHeavy && (
        <StepInfoDrawer
          title={t('Coverage extensions (Flood, EQ, SRCC, TPL, PA)', 'Perluasan pertanggungan (Banjir, Gempa, SRCC, TPL, PA)')}
          summary={built.addonPremium > 0 ? `+${formatIDR(built.addonPremium)}` : t('Optional OJK riders', 'Tambahan opsional OJK')}
        >
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <AddonToggle icon={Droplets} label={t('Flood', 'Banjir')} checked={!!addons.flood} onChange={v => setAddons(a => ({ ...a, flood: v }))} tint="jade" />
              <AddonToggle icon={Mountain} label={t('Earthquake', 'Gempa')} checked={!!addons.earthquake} onChange={v => setAddons(a => ({ ...a, earthquake: v }))} tint="amber" />
              <AddonToggle icon={Flame} label={t('SRCC', 'Huru-hara')} checked={!!addons.srcc} onChange={v => setAddons(a => ({ ...a, srcc: v }))} tint="orange" />
              <AddonToggle icon={ShieldAlert} label={t('Terrorism', 'Terorisme')} checked={!!addons.terrorism} onChange={v => setAddons(a => ({ ...a, terrorism: v }))} tint="rose" />
              {effectiveCoverage === 'COMPREHENSIVE' && (
                <AddonToggle icon={Wrench} label={t('ATPM Workshop', 'Bengkel Resmi')} checked={!!addons.authorizedWorkshop} onChange={v => setAddons(a => ({ ...a, authorizedWorkshop: v }))} tint="emerald" />
              )}
              <AddonToggle icon={Users} label={t('PA Driver', 'PA Supir')} checked={!!addons.paDriver} onChange={v => setAddons(a => ({ ...a, paDriver: v }))} tint="emerald" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>TPL</label>
                <select className={inputCls} value={addons.tplLimit ?? 0} onChange={e => setAddons(a => ({ ...a, tplLimit: Number(e.target.value) }))}>
                  {TPL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('PA Passenger', 'PA Penumpang')}</label>
                <select className={inputCls} value={addons.paPassengerSeats ?? 0} onChange={e => setAddons(a => ({ ...a, paPassengerSeats: Number(e.target.value) }))}>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n === 0 ? t('None', 'Tidak Ada') : `${n} ${t('seats', 'kursi')}`}</option>)}
                </select>
              </div>
            </div>
          </div>
        </StepInfoDrawer>
      )}
    </div>
  );

  const renderPremiumPreviewCard = () => (
    <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 sm:p-5 space-y-4 shadow-[0_6px_18px_-12px_rgba(28,28,28,0.14)]">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-white/10">
        <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
          <Info size={14} className="text-brand-700 dark:text-emerald-400" /> {t('Premium summary', 'Ringkasan premi')}
        </p>
        <span className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-white tabular-nums tracking-tight">
          {formatIDR(built.totalPremium)}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
        <PreviewRow label={t('Zone / Cover', 'Zona / Jaminan')} value={`Z${built.zone} · ${built.coverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}`} />
        <PreviewRow label="Rate" value={fmtPct(built.rate)} />
        <PreviewRow label={t('Gross', 'Premi gross')} value={formatIDR(built.premiumGross)} />
        <PreviewRow label={`${t('Discount', 'Diskon')} (${fmtPct(built.discountRate)})`} value={`−${formatIDR(built.discountAmount)}`} />
        {built.addonPremium > 0 && <PreviewRow label={t('Extensions', 'Perluasan')} value={`+${formatIDR(built.addonPremium)}`} />}
        <PreviewRow label={t('Admin fee', 'Biaya admin')} value={formatIDR(built.adminFee)} />
      </div>
      {built.addonPremium > 0 && Object.keys(built.addonsDetail).length > 0 && (
        <div className="rounded-xl bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/10 px-3 py-2 text-xs grid grid-cols-2 gap-x-4 gap-y-1">
          {Object.entries(built.addonsDetail).map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2">
              <span className="text-neutral-600 dark:text-neutral-400">{ADDON_LABELS[k] ?? k}</span>
              <span className="font-bold text-neutral-900 dark:text-white tabular-nums">{formatIDR(v)}</span>
            </div>
          ))}
        </div>
      )}
      {built.flags.length > 0 && (
        <div className="rounded-xl border border-amber-300/80 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 space-y-1">
          {built.flags.map((f, i) => (
            <p key={i} className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" /> {f}
            </p>
          ))}
        </div>
      )}
    </div>
  );

  // ── Step Bodies ─────────────────────────────────────────────────────────────

  const renderCurrentStepBody = () => {
    const id = currentStepDef.id;

    // Quote Mode Step 1: Unit & Tarif
    if (id === 'quote-unit') {
      return (
        <div className="space-y-3">
          {renderRateSchemeDrawer()}
          {renderUnitInputsCard(false)}
          {renderPeriodAndDiscountCard(true)}
        </div>
      );
    }

    // Quote Mode Step 2: Paket, Penawaran & 1-Tap Upgrade
    if (id === 'quote-offer') {
      return (
        <div className="space-y-3">
          {renderPlanInsurerAddonsSection()}
          <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-3.5">
            <label className={labelCls}>{t('Customer name for quotation header (optional)', 'Nama nasabah pada kop penawaran (opsional)')}</label>
            <input
              className={inputCls}
              value={nasabahName}
              onChange={e => setNasabahName(e.target.value)}
              placeholder={t('Leave blank for generic estimate', 'Kosongkan bila hanya simulasi')}
            />
          </div>
          <QuotationPaymentSelector
            value={paymentSelection}
            onChange={setPaymentSelection}
            insurerName={preferredInsurer?.name}
            lang={lang === Language.EN ? 'EN' : 'ID'}
            compact
          />
          {renderPremiumPreviewCard()}
          {error && <p role="alert" className="text-xs font-bold text-rose-600">{error}</p>}
        </div>
      );
    }

    // Order Mode Step 1: Unit & Harga
    if (id === 'unit') {
      return (
        <div className="space-y-3">
          {renderRateSchemeDrawer()}
          {renderUnitInputsCard(true)}
        </div>
      );
    }

    // Order Mode Step 2: Periode, Diskon, Paket & Perluasan
    if (id === 'period') {
      return (
        <div className="space-y-3">
          {renderPeriodAndDiscountCard(false)}
          {renderPlanInsurerAddonsSection()}
        </div>
      );
    }

    // Order Mode Step 3: Nasabah, Kontrak & Identitas Unit
    if (id === 'customer') {
      return (
        <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelCls}>{t('Customer name', 'Nama nasabah')} *</label>
              <input className={inputCls} value={nasabahName} onChange={e => setNasabahName(e.target.value)} placeholder={t('Debtor name', 'Nama debitur')} />
            </div>
            <div>
              <label className={labelCls}>{t('Phone', 'No. HP')}</label>
              <input className={inputCls} value={nasabahPhone} onChange={e => setNasabahPhone(e.target.value)} placeholder="0812…" />
            </div>
            <div>
              <label className={labelCls}>{t('Financing contract no.', 'No. kontrak pembiayaan')}</label>
              <input className={inputCls} value={contractNo} onChange={e => setContractNo(e.target.value)} placeholder="CTR-..." />
            </div>
            <div>
              <label className={labelCls}>{t('Address', 'Alamat')}</label>
              <input className={inputCls} value={nasabahAddress} onChange={e => setNasabahAddress(e.target.value)} placeholder={t('Address', 'Alamat lengkap')} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-ds-border/60">
            <div>
              <label className={labelCls}>{t('Engine number', 'No. mesin')}</label>
              <input className={inputCls} value={engineNo} onChange={e => setEngineNo(e.target.value.toUpperCase())} placeholder="4A92-1234567" />
            </div>
            <div>
              <label className={labelCls}>{t('Chassis / VIN', 'No. rangka / VIN')}</label>
              <input className={inputCls} value={chassisNo} onChange={e => setChassisNo(e.target.value.toUpperCase())} placeholder="MHKFS4…" />
            </div>
            <div>
              <label className={labelCls}>{t('Colour', 'Warna')}</label>
              <input className={inputCls} value={color} onChange={e => setColor(e.target.value)} placeholder={t('e.g. Silver', 'mis. Silver')} />
            </div>
          </div>
        </div>
      );
    }

    // Order Mode Step 4: Lampiran & Pathy AI Survei (auto-skipped for Heavy Equipment)
    if (id === 'docs') {
      return (
        <div className="space-y-3">
          <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className={labelCls + ' flex items-center gap-1.5 !mb-0'}>
                {vehicleCondition === 'BARU' ? <FileText size={12} /> : <Camera size={12} />}
                {vehicleCondition === 'BARU'
                  ? t('New vehicle documents (BSTK / Invoice) *', 'Dokumen kendaraan baru (BSTK / Faktur) *')
                  : t('Vehicle photos (min. 3: front, back, chassis) *', 'Foto kendaraan (min. 3: depan, belakang, rangka) *')}
              </p>
              <span className={`text-2xs font-black px-2 py-0.5 rounded-full ${vehicleCondition === 'BARU'
                ? (hasNewVehicleDocument(photos) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')
                : (hasEnoughUsedVehiclePhotos(photos) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}`}>
                {vehicleCondition === 'BARU'
                  ? (hasNewVehicleDocument(photos) ? t('Complete', 'Lengkap') : t('Required', 'Wajib'))
                  : `${photos.filter(p => /^(depan|belakang|rangka|samping-)/.test(p.slot)).length}/3+`}
              </span>
            </div>

            {vehicleCondition === 'BARU' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {NEW_DOC_SLOTS.map(ds => {
                  const existing = photos.find(p => p.slot === ds.slot);
                  const uploading = uploadingSlot === ds.slot;
                  return (
                    <label key={ds.slot} className="relative min-h-[78px] rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-neutral-50/60 dark:bg-ds-card/60 cursor-pointer flex items-center gap-3 p-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                        {uploading ? <Loader2 size={15} className="animate-spin text-emerald-600" /> : <FileText size={15} className="text-emerald-600" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-ds-ink dark:text-white">{t(ds.labelEn, ds.label)}</p>
                        <p className="text-2xs text-ds-ink3 truncate">{existing ? existing.label ?? t('Uploaded', 'Terunggah') : 'PDF / JPG / PNG'}</p>
                      </div>
                      {existing && (
                        <button type="button" onClick={e => { e.preventDefault(); removePhoto(ds.slot); }} className="rounded-full bg-rose-600 p-1 text-white" aria-label={t('Remove document', 'Hapus dokumen')}>
                          <X size={11} />
                        </button>
                      )}
                      <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={uploading}
                        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleDocumentUpload(ds.slot, t(ds.labelEn, ds.label), f); }} />
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PHOTO_SLOTS.map(ps => {
                  const existing = photos.find(p => p.slot === ps.slot);
                  const uploading = uploadingSlot === ps.slot;
                  const val = photoValidation[ps.slot];
                  return (
                    <label key={ps.slot} className="relative aspect-[4/3] rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-neutral-50/60 dark:bg-ds-card/60 cursor-pointer overflow-hidden group">
                      {existing ? (
                        <>
                          <img src={existing.url} className="absolute inset-0 w-full h-full object-cover" alt={ps.label} />
                          {val?.status === 'LOADING' && (
                            <span className="absolute top-1 left-1 inline-flex items-center gap-1 rounded-full bg-black/65 px-1.5 py-0.5 text-2xs font-bold text-white"><Loader2 size={9} className="animate-spin" /> AI</span>
                          )}
                          {val?.status === 'VALID' && (
                            <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded-full bg-emerald-600/90 px-1.5 py-0.5 text-2xs font-bold text-white"><CheckCircle2 size={9} /> OK</span>
                          )}
                          {val?.status === 'INVALID' && (
                            <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded-full bg-rose-600/95 px-1.5 py-0.5 text-2xs font-bold text-white max-w-[80%] truncate" title={val.msg}><AlertTriangle size={9} /> {val.msg || 'Cek'}</span>
                          )}
                          <button type="button" onClick={e => { e.preventDefault(); removePhoto(ps.slot); }} className="absolute top-1 right-1 rounded-full bg-rose-600 p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity" aria-label={t('Remove photo', 'Hapus foto')}>
                            <X size={11} />
                          </button>
                          <p className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-2xs font-black text-white">{t(ps.labelEn, ps.label)}</p>
                        </>
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center p-1.5">
                          {uploading ? <Loader2 size={16} className="animate-spin text-emerald-500" /> : <Upload size={16} className="text-ds-ink3 group-hover:text-emerald-500" />}
                          <p className="text-2xs font-black text-ds-ink2">{t(ps.labelEn, ps.label)}</p>
                        </div>
                      )}
                      <input type="file" accept="image/jpeg,image/png" className="sr-only" disabled={uploading}
                        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handlePhotoUpload(ps.slot, ps.label, f); }} />
                    </label>
                  );
                })}
              </div>
            )}

            {/* Pathy AI Vehicle Photo Survey Analysis for BEKAS vehicles */}
            {vehicleCondition === 'BEKAS' && (
              <div className="pt-2.5 border-t border-ds-border/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-ds-ink dark:text-white flex items-center gap-1.5">
                      <Sparkles size={13} className="text-emerald-600" />
                      {t('Pathy AI Photo Survey', 'Analisa Survei Foto AI (Pathy)')}
                    </p>
                    <p className="text-2xs text-ds-ink3">
                      {surveyPhotoEntries.length >= 3
                        ? t(`Ready (${surveyPhotoEntries.length} photos).`, `Siap analisa ${surveyPhotoEntries.length} foto terunggah.`)
                        : t('Upload min. 3 photos to run AI check.', 'Unggah min. 3 foto untuk pra-analisa survei AI.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={surveyPhotoEntries.length < 3 || surveyAiLoading}
                    onClick={runB2BSurveyAi}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 px-3 py-1.5 text-2xs font-black text-white transition-colors"
                  >
                    {surveyAiLoading ? (
                      <><Loader2 size={12} className="animate-spin" /> {t('Analyzing…', 'Menganalisa…')}</>
                    ) : (
                      <><Sparkles size={12} /> {surveyAiResult ? t('Re-run AI Analysis', 'Analisa Ulang AI') : t('Run AI Survey', 'Analisa Survei AI')}</>
                    )}
                  </button>
                </div>

                {surveyAiResult && surveyAiResult.success && surveyAiResult.scoreDetail && (
                  <SurveyScoreBreakdown score={surveyAiResult.scoreDetail} compact />
                )}

                {surveyAiResult && !surveyAiResult.success && (
                  <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1">
                    <p className="text-xs font-black text-amber-800 flex items-center gap-1.5"><AlertTriangle size={13} /> {t('Photo check did not run', 'Penilaian foto belum berhasil')}</p>
                    {surveyAiResult.error && <p className="text-2xs font-semibold text-amber-900">{surveyAiResult.error}</p>}
                  </div>
                )}
              </div>
            )}

            {photoError && <p className="text-xs font-bold text-rose-600" role="alert">{photoError}</p>}
          </div>

          {/* Optional Copy Polis inside collapsible drawer */}
          <StepInfoDrawer
            title={t('Attach current policy copy (optional)', 'Lampirkan copy polis masih berlaku (opsional)')}
            summary={policyCopyEnabled ? t('Enabled', 'Aktif') : t('Only if unexpired', 'Hanya bila belum kedaluwarsa')}
          >
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyCopyEnabled}
                  onChange={e => {
                    setPolicyCopyEnabled(e.target.checked);
                    if (!e.target.checked) {
                      removePhoto(POLICY_COPY_SLOT);
                      setPolicyCopyExpiry('');
                    }
                  }}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span className="text-xs font-bold">{t('Include copy of active policy', 'Sertakan copy polis aktif')}</span>
              </label>
              {policyCopyEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls} htmlFor="policy-copy-expiry">{t('Valid until', 'Berlaku sampai')} *</label>
                    <input id="policy-copy-expiry" type="date" className={inputCls} value={policyCopyExpiry} min={today} onChange={e => setPolicyCopyExpiry(e.target.value)} />
                    {policyCopyExpiry && !isPolicyCopyStillValid(policyCopyExpiry, today) && (
                      <p className="text-2xs font-bold text-rose-600 mt-1" role="alert">{t('Policy copy expired.', 'Copy polis sudah kedaluwarsa.')}</p>
                    )}
                  </div>
                  <label className="rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-neutral-50/60 cursor-pointer flex items-center gap-2.5 p-2.5">
                    <FileText size={15} className="text-emerald-600 shrink-0" />
                    <span className="text-2xs font-bold truncate">
                      {photos.find(p => p.slot === POLICY_COPY_SLOT) ? t('Replace file', 'Ganti file') : t('Upload PDF/JPG/PNG', 'Unggah PDF/JPG/PNG')}
                    </span>
                    <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={uploadingSlot === POLICY_COPY_SLOT}
                      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleDocumentUpload(POLICY_COPY_SLOT, t('Policy copy', 'Copy polis'), f); }} />
                  </label>
                </div>
              )}
            </div>
          </StepInfoDrawer>
        </div>
      );
    }

    // Order Mode Step 5: Review & Submit
    return (
      <div className="space-y-3">
        <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <PreviewRow label={t('Unit', 'Unit')} value={`${make || vehicleClass} ${model} ${modelYear}`.trim()} />
          <PreviewRow label={t('Customer', 'Nasabah')} value={nasabahName || '-'} />
          <PreviewRow label={t('Period', 'Periode')} value={`${fmtDate(startDate, lang)} – ${fmtDate(endDate, lang)}`} />
          <PreviewRow label={t('Condition', 'Kondisi')} value={isHeavy ? 'Alat Berat' : vehicleCondition} />
          <PreviewRow label={t('Insurer', 'Penanggung')} value={preferredInsurer?.name ?? t('Auto / Admin', 'Otomatis / Admin')} />
          <PreviewRow label={t('Attachments', 'Lampiran')} value={isHeavy ? t('Not required', 'Tidak wajib') : `${photos.length} ${t('files', 'berkas')}`} />
        </div>
        <QuotationPaymentSelector
          value={paymentSelection}
          onChange={setPaymentSelection}
          insurerName={preferredInsurer?.name}
          lang={lang === Language.EN ? 'EN' : 'ID'}
          compact
        />
        {renderPremiumPreviewCard()}
        {error && <p role="alert" className="text-xs font-bold text-rose-600">{error}</p>}
      </div>
    );
  };

  const isLastStep = clampedStep === activeStepDefs.length - 1;

  const secondaryFooterActions = isLastStep ? (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={handleDownloadProposal}
        disabled={downloadingPdf}
        title={t('Download full quotation PDF (3 pages with QR)', 'Unduh PDF penawaran lengkap (3 halaman dengan QR)')}
        className="inline-flex items-center gap-2 rounded-full border border-neutral-300 dark:border-white/15 bg-white dark:bg-ds-card2 px-4 h-12 text-xs font-bold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-white/10 active:scale-[0.97] disabled:opacity-50 transition-[background-color,opacity,transform] duration-200"
      >
        {downloadingPdf ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <Download size={14} />
        )}
        <span className="hidden sm:inline">
          {downloadingPdf ? t('Preparing PDF…', 'Menyiapkan PDF…') : t('Download PDF', 'Unduh PDF')}
        </span>
      </button>
    </div>
  ) : undefined;

  const handlePrimaryNext = () => {
    setError('');
    if (!isLastStep) {
      setWizardStep(s => Math.min(s + 1, activeStepDefs.length - 1));
      return;
    }
    if (isQuoteMode) {
      onUpgradeToOrder?.(buildCurrentDraft());
      return;
    }
    void handleSubmit();
  };

  return (
    <StepFlowShell
      intentLabel={isQuoteMode ? t('Work out the premium', 'Hitung premi') : t('One vehicle', 'Satu kendaraan')}
      intentTone={isQuoteMode ? 'amber' : 'emerald'}
      title={currentStepDef.title}
      subtitle={currentStepDef.subtitle}
      steps={activeStepDefs.map(s => s.label)}
      currentStep={clampedStep}
      onBack={() => (clampedStep === 0 ? (onBack ?? onDone)() : setWizardStep(s => Math.max(0, s - 1)))}
      onStepSelect={idx => setWizardStep(idx)}
      onNext={handlePrimaryNext}
      nextLabel={
        !isLastStep
          ? t('Continue', 'Lanjut')
          : isQuoteMode
            ? t('Proceed to Official Order', 'Lanjut Jadi Order Resmi')
            : t('Submit Order', 'Kirim Order')
      }
      nextLoading={!isQuoteMode && isLastStep && submitting}
      secondaryActions={secondaryFooterActions}
      livePremiumLabel={t('Total premium', 'Total premi')}
      // Sebelum harga diisi, totalnya hanya biaya admin; jangan tampil seperti premi.
      livePremiumValue={built.premiumGross > 0 ? formatIDR(built.totalPremium) : t('Not calculated yet', 'Belum dihitung')}
      livePremiumSub={built.premiumGross > 0 ? selectedPlan?.name ?? (effectiveCoverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO') : t('Enter the vehicle value', 'Isi harga kendaraan dulu')}
      lang={lang === Language.EN ? 'EN' : 'ID'}
      maxWidthClass="max-w-3xl"
      appearance="glass"
    >
      {renderCurrentStepBody()}
    </StepFlowShell>
  );
};

const PHOTO_SLOTS: Array<{ slot: string; label: string; labelEn: string }> = [
  { slot: 'depan', label: 'Depan', labelEn: 'Front' },
  { slot: 'belakang', label: 'Belakang', labelEn: 'Back' },
  { slot: 'samping-kiri', label: 'Samping Kiri', labelEn: 'Left' },
  { slot: 'samping-kanan', label: 'Samping Kanan', labelEn: 'Right' },
  { slot: 'rangka', label: 'No. Rangka', labelEn: 'Chassis no.' },
  { slot: 'stnk', label: 'STNK', labelEn: 'STNK' },
];

// v2.9.13 — dokumen wajib untuk unit BARU, dan opsi copy polis.
const NEW_DOC_SLOTS: Array<{ slot: string; label: string; labelEn: string }> = [
  { slot: 'bstk', label: 'BSTK', labelEn: 'BSTK' },
  { slot: 'faktur', label: 'Faktur kendaraan', labelEn: 'Vehicle invoice' },
];
const POLICY_COPY_SLOT = 'copy-polis';

const ADDON_LABELS: Record<string, string> = {
  flood: 'Banjir',
  earthquake: 'Gempa Bumi',
  srcc: 'Huru-hara (SRCC)',
  terrorism: 'Terorisme & Sabotase',
  tpl: 'TPL (Pihak Ketiga)',
  authorizedWorkshop: 'Bengkel Resmi',
  paDriver: 'PA Pengemudi',
  paPassenger: 'PA Penumpang',
};

interface AddonToggleProps {
  icon: React.FC<{ size?: number; className?: string }>;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  tint: 'jade' | 'amber' | 'orange' | 'rose' | 'emerald';
}
const ADDON_TINT: Record<AddonToggleProps['tint'], { bg: string; text: string; border: string }> = {
  jade:    { bg: 'bg-jade-50 dark:bg-jade-950/30',   text: 'text-jade-700 dark:text-jade-300',       border: 'border-jade-400' },
  amber:   { bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-700 dark:text-amber-300',     border: 'border-amber-400' },
  orange:  { bg: 'bg-orange-50 dark:bg-orange-950/30', text: 'text-orange-700 dark:text-orange-300', border: 'border-orange-400' },
  rose:    { bg: 'bg-rose-50 dark:bg-rose-950/30',   text: 'text-rose-700 dark:text-rose-300',       border: 'border-rose-400' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-400' },
};
const AddonToggle: React.FC<AddonToggleProps> = ({ icon: Icon, label, checked, onChange, tint }) => {
  const c = ADDON_TINT[tint];
  return (
    <label className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors duration-200 ${checked ? `${c.border} ${c.bg}` : 'border-ds-border bg-white dark:bg-ds-card2 hover:border-neutral-300 dark:hover:border-white/20'}`}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="w-4 h-4 accent-brand-700" />
      <Icon size={16} className={checked ? c.text : 'text-ds-ink3'} />
      <span className={`text-xs font-bold flex-1 ${checked ? 'text-ds-ink dark:text-white' : 'text-ds-ink2'}`}>{label}</span>
    </label>
  );
};

const PreviewRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex flex-col gap-0.5">
    <span className="text-xs text-neutral-500 dark:text-neutral-400">{label}</span>
    <span className="font-bold text-neutral-900 dark:text-white tabular-nums">{value}</span>
  </div>
);

/* ─── Kartu paket asuransi clay (v2.9.15) ───────────────────────────────────
 * Tier card dengan aksen/ikon dari admin (sp_b2b_plans). Loading ditampilkan
 * netral/amber — tidak ada gradasi hijau. Pros/cons tetap jujur dari admin.
 */
interface PlanCardProps {
  label: string;
  description?: string | null;
  active: boolean;
  accentColor?: string | null;
  icon?: string | null;
  /** null untuk "Tanpa paket", 0/+n/−n untuk paket dengan/sans loading. */
  loadingPct: number | null;
  benefits?: string[];
  pros?: string[];
  cons?: string[];
  featured?: boolean;
  lang: Language;
  onClick: () => void;
}
const PlanCard: React.FC<PlanCardProps> = ({
  label, description, active, accentColor, icon, loadingPct, benefits, pros, cons, featured, lang, onClick,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const accent = normalizeAccent(accentColor, '#475569');
  const loadingLabel =
    loadingPct == null ? null :
    loadingPct > 0 ? `+${(loadingPct * 100).toFixed(1).replace(/\.0$/, '')}%` :
    loadingPct < 0 ? `${(loadingPct * 100).toFixed(1).replace(/\.0$/, '')}%` :
    '0%';
  const loadingTone =
    loadingPct == null || loadingPct <= 0
      ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-pressable
      className="clay-tile p-4"
      style={{ '--clay-accent': accent } as React.CSSProperties}
    >
      <span className="clay-accent-bar" aria-hidden />
      {featured && (
        <span className="clay-featured">{t('Recommended', 'Rekomendasi')}</span>
      )}
      <div className={`flex items-center gap-2 mb-1 ${featured ? 'pr-20' : ''}`}>
        <span className="clay-icon-well" style={{ width: 28, height: 28, borderRadius: 9 }}>
          <ClayIcon icon={icon} size={13} />
        </span>
        <p className={`text-sm font-black ${active ? 'text-ds-ink' : 'text-ds-ink dark:text-white'}`}>{label}</p>
      </div>
      <div className="flex items-start justify-between gap-2 mb-2">
        {description ? (
          <p className="text-2xs text-ds-ink3 line-clamp-2 flex-1">{description}</p>
        ) : <span />}
        {loadingLabel !== null && (
          <span className={`text-2xs font-black px-2 py-0.5 rounded-full shrink-0 ${loadingTone}`}>
            {loadingLabel}
          </span>
        )}
      </div>
      {benefits && benefits.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {benefits.slice(0, 3).map((b, i) => (
            <li key={i} className="text-2xs font-bold text-ds-ink2 flex items-start gap-1">
              <Check size={10} className="mt-0.5 flex-shrink-0" style={{ color: accent }} /> {b}
            </li>
          ))}
        </ul>
      )}
      {((pros && pros.length) || (cons && cons.length)) && (
        <div className="mt-3 pt-3 border-t border-ds-border/60 grid grid-cols-2 gap-x-3 gap-y-1">
          <div>
            <p className="text-2xs font-black text-ds-ink2 mb-1 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full" style={{ background: accent }} /> Plus
            </p>
            {(pros ?? []).slice(0, 5).map((it, i) => (
              <p key={i} className="text-[11px] leading-snug text-ds-ink2 flex items-start gap-1 mb-0.5">
                <span className="shrink-0 font-black" style={{ color: accent }}>+</span>{it}
              </p>
            ))}
            {!pros?.length && <p className="text-[11px] text-ds-ink3 ">-</p>}
          </div>
          <div>
            <p className="text-2xs font-black text-rose-700 dark:text-rose-400 mb-1 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full bg-rose-500" /> Minus
            </p>
            {(cons ?? []).slice(0, 5).map((it, i) => (
              <p key={i} className="text-[11px] leading-snug text-ds-ink2 flex items-start gap-1 mb-0.5">
                <span className="text-rose-500 shrink-0 font-black">−</span>{it}
              </p>
            ))}
            {!cons?.length && <p className="text-[11px] text-ds-ink3 ">-</p>}
          </div>
        </div>
      )}
      {active && (
        <div className="clay-select-row">
          <span className="clay-check"><Check size={11} strokeWidth={3} /></span>
          <span>{t('Selected', 'Terpilih')}</span>
        </div>
      )}
    </button>
  );
};

export default B2BUnitOrder;
