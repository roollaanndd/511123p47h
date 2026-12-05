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
  Info, ClipboardList, CalendarDays, TrendingDown, ShieldCheck, ShieldAlert,
  Camera, Upload, X, Package, Download, Droplets, Mountain, Flame, Users, Wrench, Sparkles, Building2, Check,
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
  createB2BBulkBatch, createB2BBulkInvoice,
  listActiveB2BPlans, type SpB2BPlan,
  listActiveInsurers, type SpInsurer,
} from '../../services/supabaseService';
import { uploadB2BUnitDocument, uploadB2BVehiclePhoto } from '../../services/storage';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { validateVehiclePhoto, type SurveyAnalysisResult } from '../../services/geminiService';
import { pathyAnalyzeVehiclePhotos } from '../../services/pathyVision';
import {
  fromB2BUnitOrder, hasEnoughUsedVehiclePhotos, hasNewVehicleDocument,
  isPolicyCopyStillValid, validateB2BUnitOrder,
  type B2BAttachment, type VehicleCondition,
} from '../../services/b2bUnitOrder';
import { normalizeAccent, normalizeBullets, normalizeIcon } from '../../services/clayTheme';
import { safeExternalUrl } from '../../services/b2bSecurity';
import { B2BInvoiceButton } from './B2BInvoiceButton';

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

interface Props {
  clientId: string;
  client: any;
  onDone: () => void;
  lang: Language;
}

const fmtIDR = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtPct = (n: number) => `${(n * 100).toFixed(3).replace(/\.?0+$/, '')}%`;

// Jangka waktu: tenor pendek multifinance (6/18 bulan) tetap ada, lalu tahun
// penuh sampai 6 tahun.
const DURATION_OPTIONS: Array<{ months: number; en: string; id: string }> = [
  { months: 6,  en: '6 mo',  id: '6 bln' },
  { months: 12, en: '1 yr',  id: '1 thn' },
  { months: 18, en: '18 mo', id: '18 bln' },
  { months: 24, en: '2 yr',  id: '2 thn' },
  { months: 36, en: '3 yr',  id: '3 thn' },
  { months: 48, en: '4 yr',  id: '4 thn' },
  { months: 60, en: '5 yr',  id: '5 thn' },
  { months: 72, en: '6 yr',  id: '6 thn' },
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
  'bg-white dark:bg-ds-card2 border border-ds-border rounded-xl px-3 py-2.5 text-sm font-bold outline-none focus:border-emerald-500/50 w-full text-ds-ink dark:text-white placeholder:text-ds-ink3 placeholder:font-normal';

const labelCls = 'text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1 block';

const B2BUnitOrder: React.FC<Props> = ({ clientId, client, onDone, lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  void clientId; // dipakai bila file pendukung per-unit ditambahkan nanti

  // Snapshot skema rate aktif — dibaca sekali saat form dibuka. Kalau admin
  // mengubah rate di CMS, portal berikutnya memuat versi baru (App memasang
  // config aktif saat startup, getActiveBulkRateConfig di bawah membacanya).
  const [rateConfig] = useState(() => getActiveBulkRateConfig());

  const [vehicleClass, setVehicleClass] = useState<VehicleClass>('CAR');
  const [coverage, setCoverage] = useState<FleetCoverage>('COMPREHENSIVE');
  // true = merk/tipe diketik manual (kendaraan tidak ada di database).
  const [manualBrand, setManualBrand] = useState(false);
  const [manualModel, setManualModel] = useState(false);
  const [nasabahName, setNasabahName] = useState('');
  const [nasabahPhone, setNasabahPhone] = useState('');
  const [nasabahAddress, setNasabahAddress] = useState('');
  const [contractNo, setContractNo] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [modelYear, setModelYear] = useState(String(THIS_YEAR));
  const [plateNo, setPlateNo] = useState('');
  const [regionText, setRegionText] = useState('');
  const [zoneOverride, setZoneOverride] = useState<Zone | ''>('');
  const [financingValue, setFinancingValue] = useState('');
  const [otr, setOtr] = useState('');
  const [commercialBody, setCommercialBody] = useState(false);
  const [tenorMonths, setTenorMonths] = useState(12);
  const [today] = useState(() => localIsoDate(new Date()));
  const maxStartDate = addDaysIso(today, START_DATE_MAX_DAYS_AHEAD);
  const [startDate, setStartDate] = useState(today);
  // '' = pakai plafon diskon rate set untuk kelas unit ini.
  const [discountPct, setDiscountPct] = useState('');
  const [discountShown, setDiscountShown] = useState(true);

  // v2.9.1 — perluasan, paket, foto kendaraan.
  const [addons, setAddons] = useState<FleetAddOns>({
    flood: false, earthquake: false, srcc: false, terrorism: false,
    tplLimit: 0, authorizedWorkshop: false, paDriver: false, paPassengerSeats: 0,
  });
  const [plans, setPlans] = useState<SpB2BPlan[]>([]);
  const [planId, setPlanId] = useState<string>('');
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
  const [vehicleCondition, setVehicleCondition] = useState<VehicleCondition>('BEKAS');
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
  const [preferredInsurerId, setPreferredInsurerId] = useState<string>('');

  useEffect(() => {
    let alive = true;
    listActiveB2BPlans().then(ps => { if (alive) setPlans(ps); });
    listActiveInsurers().then(ins => { if (alive) setInsurers(ins); });
    return () => { alive = false; };
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<{ batchId: string; batchNumber: string; total: number; period: string } | null>(null);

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
        : t('Zone 3 (default — verify)', 'Zona 3 (default — perlu verifikasi)');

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

  const handleSubmit = async () => {
    const v = validate();
    if (v) { setError(v); return; }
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
    if ('error' in result) { setError(result.error); return; }
    setBatchResult({
      batchId: result.batch.id,
      batchNumber: result.batch.batch_number,
      total: result.totals?.totalAmount ?? built.totalPremium,
      period: `${fmtDate(startDate, lang)} – ${fmtDate(endDate, lang)}`,
    });
  };

  // ── Foto kendaraan + Analisa Survei AI (Pathy) ──────────────────────────
  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
      reader.readAsDataURL(file);
    });

  const handlePhotoUpload = async (slot: string, label: string, file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    setUploadingSlot(slot);
    const [res, dataUrl] = await Promise.all([
      uploadB2BVehiclePhoto(clientId, slot, file),
      readFileAsDataUrl(file).catch(() => ''),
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
            }
          : undefined,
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
            `STNK read: ${brand || '-'} ${knownModel} ${yearInt || ''}. Vehicle fields filled automatically — check them before submitting.`,
            `STNK terbaca: ${brand || '-'} ${knownModel} ${yearInt || ''}. Data kendaraan terisi otomatis — periksa kembali sebelum kirim.`,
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
    const v = validate();
    if (v) { setError(v); return null; }
    setError('');
    const companyName = String(client?.company_name ?? client?.companyName ?? client?.name ?? 'Klien B2B').trim() || 'Klien B2B';
    
      return fromB2BUnitOrder({
        companyName,
        nasabahName: nasabahName.trim(),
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
      });
  };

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
    try {
      await publishAndDownloadQuotation(data, {
        sourceApp: 'B2B',
        totalPremiumNumeric: built.totalPremium,
        orderId: batchResult?.batchId,
      });
    } catch (e) {
      setError(t('Failed to download quotation.', 'Gagal mengunduh penawaran.'));
      console.error('[B2B] publishAndDownloadQuotation:', e);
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

  // v2.9.2 Phase 2 — Progress mini-stepper: tanda centang hijau untuk tiap
  // bagian yang sudah terisi, abu untuk yang kosong. Membantu klien tahu
  // berapa langkah lagi dan tidak lupa mengisi (mis. foto kendaraan wajib).
  // Dihitung sebelum early return 'batchResult' agar jumlah hook tetap sama
  // di semua render.
  const steps: Array<{ id: string; label: string; done: boolean }> = useMemo(() => [
    { id: 'coverage', label: t('Coverage', 'Pertanggungan'), done: !!vehicleClass && (isHeavy || !!coverage) },
    { id: 'vehicle',  label: t('Vehicle', 'Kendaraan'),       done: isHeavy ? Number(financingValue) > 0 : (!!make.trim() && !!model.trim() && Number(financingValue) > 0) },
    { id: 'customer', label: t('Customer', 'Nasabah'),        done: !!nasabahName.trim() },
    { id: 'plan',     label: t('Plan',     'Paket'),          done: true /* opsional */ },
    { id: 'docs',     label: t('Documents', 'Lampiran'),      done: isHeavy || (
      vehicleCondition === 'BARU'
        ? hasNewVehicleDocument(photos)
        : hasEnoughUsedVehiclePhotos(photos)
    ) },
  ], [vehicleClass, coverage, isHeavy, make, model, financingValue, nasabahName, photos, vehicleCondition, t]);
  const doneCount = steps.filter(s => s.done).length;

  // ── Panel sukses ────────────────────────────────────────────────────────────
  if (batchResult) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30 p-6 text-center space-y-3">
          <CheckCircle2 size={36} className="mx-auto text-emerald-600 dark:text-emerald-400" />
          <p className="text-base font-black text-ds-ink dark:text-white">{t('Unit order submitted', 'Order unit terkirim')}</p>
          <p className="text-sm text-ds-ink2">
            {t('Batch', 'Batch')} <span className="font-mono font-bold">{batchResult.batchNumber}</span>
            {' · '}{fmtIDR(batchResult.total)}
          </p>
          <p className="text-xs font-bold text-ds-ink2">
            {t('Coverage period', 'Periode pertanggungan')}: {batchResult.period}
          </p>
          <p className="text-2xs text-ds-ink3 leading-relaxed">
            {t(
              'The server has re-priced this order against the active fleet rate set. Next: pay the invoice — the policy is issued after payment is confirmed.',
              'Server sudah menghitung ulang order ini terhadap rate set yang aktif. Selanjutnya: bayar invoice — polis terbit setelah pembayaran dikonfirmasi.',
            )}
          </p>
          {(() => {
            const safeInvoice = safeExternalUrl(invoiceUrl);
            return safeInvoice ? (
              <a
                href={safeInvoice}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black uppercase tracking-widest text-white hover:bg-emerald-500 transition-all active:scale-95"
              >
                <ExternalLink size={13} /> {t('Open payment invoice', 'Buka invoice pembayaran')}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleCreateInvoice}
                disabled={invoiceLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black uppercase tracking-widest text-white hover:bg-emerald-500 transition-all active:scale-95 disabled:opacity-50"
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

  // ── Form ────────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h2 className="font-black text-lg text-ds-ink dark:text-white">{t('Unit Order', 'Order Unit')}</h2>
        <p className="text-sm text-ds-ink3 mt-0.5">{t(
          'Insure one vehicle (car, motorcycle, or heavy equipment) — Comprehensive or TLO — at the fleet scheme your admin maintains. No spreadsheet needed.',
          'Asuransikan satu unit (mobil, motor, atau alat berat) — Comprehensive atau TLO — dengan skema fleet yang dikelola admin. Tanpa spreadsheet.',
        )}</p>
        {/* Mini-stepper progress */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {steps.map((s, i) => (
            <React.Fragment key={s.id}>
              <div className={`flex items-center gap-1.5 shrink-0 rounded-full px-2.5 py-1 text-2xs font-black uppercase tracking-widest transition-colors ${s.done ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : 'bg-slate-100 text-ds-ink3 dark:bg-slate-800/50'}`}>
                {s.done ? <CheckCircle2 size={11} /> : <span className="inline-block w-1.5 h-1.5 rounded-full bg-current opacity-50" />}
                {s.label}
              </div>
              {i < steps.length - 1 && <span className={`w-2 h-px shrink-0 ${steps[i].done && steps[i + 1].done ? 'bg-emerald-400' : 'bg-ds-border'}`} />}
            </React.Fragment>
          ))}
          <span className="ml-auto shrink-0 text-2xs font-black text-ds-ink3 whitespace-nowrap">{doneCount}/{steps.length}</span>
        </div>
      </div>

      {/* Skema rate aktif — transparan untuk klien, sumbernya dikelola admin */}
      <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
          <Info size={16} className="text-emerald-600 dark:text-emerald-400" />
        </div>
        <div className="text-xs leading-relaxed text-ds-ink2">
          <p className="font-black text-ds-ink dark:text-white mb-1">{t('Active scheme (managed by SurePath admin)', 'Skema aktif (dikelola admin SurePath)')}</p>
          <p>
            {isHeavy
              ? <>Rate alat berat (TLO) <b>{fmtPct(rateConfig.heavyEquipmentRate)}</b> · </>
              : <>{t('This unit', 'Unit ini')}: {effectiveCoverage === 'COMPREHENSIVE' ? 'Comprehensive' : 'TLO'}, rate <b>{fmtPct(built.rate)}</b> ({t('OJK floor rate, zone', 'tarif batas bawah OJK, zona')} {built.zone}) · </>}
            {t('discount', 'diskon')} <b>{t('up to', 's/d')} {fmtPct(discountCap)}</b> · {t('admin fee', 'biaya admin')} <b>{fmtIDR(adminFeeForClass)}</b> · {t('minimum', 'minimum')} <b>{fmtIDR(rateConfig.minPremiumGross)}</b>
          </p>
        </div>
      </div>

      {/* Kelas kendaraan */}
      <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-4">
        <p className={labelCls}>{t('Vehicle class', 'Kelas kendaraan')}</p>
        <div className="grid grid-cols-3 gap-2">
          {CLASS_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => changeClass(opt.id)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 transition-all ${
                vehicleClass === opt.id
                  ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10'
                  : 'border-ds-border bg-white dark:bg-ds-card2 hover:border-emerald-400'
              }`}
            >
              <opt.icon size={18} className={vehicleClass === opt.id ? 'text-emerald-600 dark:text-emerald-400' : 'text-ds-ink3'} />
              <span className={`text-xs font-black ${vehicleClass === opt.id ? 'text-emerald-700 dark:text-emerald-300' : 'text-ds-ink2'}`}>{opt.label}</span>
            </button>
          ))}
        </div>

        {/* v2.9.13 — kondisi unit menentukan lampiran: BARU cukup BSTK/faktur,
            BEKAS wajib minimal 3 foto. Alat berat dikecualikan. */}
        {!isHeavy && (
          <div>
            <span className={labelCls}>{t('Vehicle condition', 'Kondisi kendaraan')} *</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Vehicle condition', 'Kondisi kendaraan')}>
              {([
                { id: 'BARU' as const, icon: Sparkles, title: t('New', 'Baru'), note: t('BSTK or vehicle invoice is enough — no photos.', 'Cukup BSTK atau faktur kendaraan — tanpa foto.') },
                { id: 'BEKAS' as const, icon: Car, title: t('Used', 'Bekas'), note: t('At least 3 photos (front, back, chassis).', 'Minimal 3 foto (depan, belakang, rangka).') },
              ]).map(opt => {
                const active = vehicleCondition === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setVehicleCondition(opt.id)}
                    className={`flex items-start gap-3 rounded-xl border-2 px-3.5 py-3 text-left transition-all active:scale-[0.98] ${
                      active
                        ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10'
                        : 'border-ds-border bg-white dark:bg-ds-card2 hover:border-emerald-400'
                    }`}
                  >
                    <opt.icon size={18} className={`mt-0.5 flex-shrink-0 ${active ? 'text-emerald-600 dark:text-emerald-400' : 'text-ds-ink3'}`} />
                    <span>
                      <span className={`block text-sm font-black ${active ? 'text-emerald-700 dark:text-emerald-300' : 'text-ds-ink dark:text-white'}`}>{opt.title}</span>
                      <span className="block text-2xs text-ds-ink3 leading-relaxed mt-0.5">{opt.note}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isCar && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={commercialBody}
              onChange={e => setCommercialBody(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
            <span className="text-xs font-bold text-ds-ink2">
              {t('Commercial body (pickup / truck / van)', 'Bodi komersial (pickup / truk / van)')}
            </span>
          </label>
        )}

        {/* Pertanggungan */}
        <div>
          <span className={labelCls}>{t('Coverage', 'Jenis pertanggungan')}</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={t('Coverage', 'Jenis pertanggungan')}>
            {([
              { id: 'COMPREHENSIVE' as const, icon: ShieldCheck, title: 'Comprehensive', note: t('Partial damage, total loss and theft.', 'Kerusakan sebagian, kerugian total, dan kehilangan.') },
              { id: 'TLO' as const, icon: ShieldAlert, title: 'TLO (Total Loss Only)', note: t('Theft and damage of 75% or more only.', 'Hanya kehilangan dan kerusakan 75% ke atas.') },
            ]).map(opt => {
              const disabled = isHeavy && opt.id === 'COMPREHENSIVE';
              const active = effectiveCoverage === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => setCoverage(opt.id)}
                  className={`flex items-start gap-3 rounded-xl border-2 px-3.5 py-3 text-left transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed ${
                    active
                      ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10'
                      : 'border-ds-border bg-white dark:bg-ds-card2 hover:border-emerald-400'
                  }`}
                >
                  <opt.icon size={18} className={`mt-0.5 flex-shrink-0 ${active ? 'text-emerald-600 dark:text-emerald-400' : 'text-ds-ink3'}`} />
                  <span>
                    <span className={`block text-sm font-black ${active ? 'text-emerald-700 dark:text-emerald-300' : 'text-ds-ink dark:text-white'}`}>{opt.title}</span>
                    <span className="block text-2xs text-ds-ink3 leading-relaxed mt-0.5">{opt.note}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {isHeavy && (
            <p className="text-2xs text-ds-ink3 mt-1.5">{t('Heavy equipment is available with TLO cover only.', 'Alat berat hanya tersedia dengan pertanggungan TLO.')}</p>
          )}
        </div>

        {/* Merk · tipe · tahun — dari database kendaraan (sama dengan apps mitra) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <option value="">{t('Choose a brand', 'Pilih merk')}</option>
                  {brandList.map(b => <option key={b} value={b}>{b}</option>)}
                  <option value={OTHER}>{t('Other — type it in', 'Lainnya — ketik manual')}</option>
                </select>
                {manualBrand && (
                  <input
                    className={`${inputCls} mt-2`}
                    value={make}
                    onChange={e => setMake(e.target.value)}
                    placeholder={t('Type the brand', 'Ketik merk')}
                    aria-label={t('Brand (manual)', 'Merk (manual)')}
                  />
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
                    <option value="">{brandInList ? t('Choose a type', 'Pilih tipe') : t('Choose the brand first', 'Pilih merk dulu')}</option>
                    {modelList.map(m => <option key={m} value={m}>{m}</option>)}
                    {brandInList && <option value={OTHER}>{t('Other — type it in', 'Lainnya — ketik manual')}</option>}
                  </select>
                )}
                {manualModel && (
                  <input
                    id={manualBrand ? 'unit-model' : undefined}
                    className={`${inputCls} ${manualBrand ? '' : 'mt-2'}`}
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    placeholder={t('Type the model', 'Ketik tipe')}
                    aria-label={t('Type / model (manual)', 'Tipe / model (manual)')}
                  />
                )}
              </>
            )}
          </div>
          <div>
            <label className={labelCls} htmlFor="unit-year">{t('Year', 'Tahun')}</label>
            <select id="unit-year" className={inputCls} value={modelYear} onChange={e => changeYear(e.target.value)}>
              {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        {!isHeavy && marketValue != null && marketValue > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
            <span className="font-black">{t('Reference market price', 'Harga pasar referensi')}: {fmtIDR(marketValue)}</span>
            {' · '}{t('recommended range', 'rentang rekomendasi')} {fmtIDR(marketValue * 0.95)} – {fmtIDR(marketValue * 1.05)}.
            {' '}{t('Filled into OTR and sum insured below; you can still adjust both.', 'Sudah diisikan ke OTR dan nilai pertanggungan di bawah; keduanya tetap bisa disesuaikan.')}
          </div>
        )}
        {!isHeavy && (manualBrand || manualModel) && (
          <p className="text-2xs text-ds-ink3">{t(
            'This vehicle is not in the price list, so enter the OTR price and sum insured yourself.',
            'Kendaraan ini tidak ada di daftar harga, jadi isi harga OTR dan nilai pertanggungan sendiri.',
          )}</p>
        )}

        {/* v2.9.13 — Scan STNK (edge function yang sama dengan agent app). */}
        {!isHeavy && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/25 p-4 space-y-2">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center flex-shrink-0">
                <ScanLine size={17} className="text-sky-700 dark:text-sky-300" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-sky-900 dark:text-sky-100">
                  {t('Scan STNK to fill this form', 'Pindai STNK untuk mengisi form ini')}
                </p>
                <p className="text-2xs text-sky-800/80 dark:text-sky-200/70 leading-relaxed mt-0.5">
                  {t(
                    'Brand, model, year, plate, region, zone, engine/chassis number, and colour are filled automatically. Always check the result.',
                    'Merk, tipe, tahun, plat, wilayah, zona, no. mesin/rangka, dan warna diisi otomatis. Tetap periksa kembali hasilnya.',
                  )}
                </p>
                <label className={`mt-2 inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white/80 dark:bg-sky-950/40 px-2.5 py-1.5 text-2xs font-black uppercase tracking-widest text-sky-800 dark:text-sky-200 cursor-pointer hover:bg-sky-100 dark:hover:bg-sky-900/50 ${ocrBusy ? 'opacity-60 cursor-wait' : ''}`}>
                  {ocrBusy ? <Loader2 size={13} className="animate-spin" /> : <ScanLine size={13} />}
                  {ocrBusy ? t('Scanning…', 'Memindai…') : t('Choose STNK photo', 'Pilih foto STNK')}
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
              </div>
            </div>
            {ocrMessage && (
              <p role="status" className="text-2xs font-bold text-sky-900 dark:text-sky-100 leading-relaxed">{ocrMessage}</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t('Plate number (for zone detection)', 'No. plat (untuk deteksi zona)')}</label>
            <input className={inputCls} value={plateNo} onChange={e => setPlateNo(e.target.value.toUpperCase())} placeholder="B 1234 XYZ" />
          </div>
          <div>
            <label className={labelCls}>{t('Region / city', 'Wilayah / kota')}</label>
            <input className={inputCls} value={regionText} onChange={e => setRegionText(e.target.value)} placeholder={t('e.g. Jakarta', 'mis. Jakarta')} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>{t('Zone', 'Zona')}</label>
            <select className={inputCls} value={zoneOverride} onChange={e => setZoneOverride(e.target.value === '' ? '' : (Number(e.target.value) as Zone))}>
              <option value="">{zoneLabel}</option>
              <option value={1}>{t('Zone 1 — Sumatera', 'Zona 1 — Sumatera')}</option>
              <option value={2}>{t('Zone 2 — Jabodetabek & Banten', 'Zona 2 — Jabodetabek & Banten')}</option>
              <option value={3}>{t('Zone 3 — other regions', 'Zona 3 — wilayah lain')}</option>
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
        </div>
      </div>

      {/* Periode pertanggungan */}
      <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-4">
        <p className={labelCls}>{t('Coverage period', 'Periode pertanggungan')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls} htmlFor="unit-start-date">{t('Effective date', 'Tanggal efektif')} *</label>
            <input
              id="unit-start-date"
              type="date"
              className={inputCls}
              value={startDate}
              min={today}
              max={maxStartDate}
              onChange={e => setStartDate(e.target.value)}
            />
            <p className="text-2xs text-ds-ink3 mt-1">
              {t(`Today up to ${START_DATE_MAX_DAYS_AHEAD} days ahead.`, `Hari ini sampai ${START_DATE_MAX_DAYS_AHEAD} hari ke depan.`)}
            </p>
          </div>
          <div>
            <span className={labelCls}>{t('Ends', 'Berakhir')}</span>
            <div className="rounded-xl border border-dashed border-ds-border px-3 py-2.5 text-sm font-bold text-ds-ink dark:text-white flex items-center gap-2">
              <CalendarDays size={14} className="text-ds-ink3" /> {fmtDate(endDate, lang)}
            </div>
          </div>
        </div>

        <div>
          <span className={labelCls}>{t('Duration', 'Jangka waktu')}</span>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2" role="radiogroup" aria-label={t('Duration', 'Jangka waktu')}>
            {DURATION_OPTIONS.map(opt => {
              const active = tenorMonths === opt.months;
              return (
                <button
                  key={opt.months}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTenorMonths(opt.months)}
                  className={`rounded-xl border-2 px-1 py-2 text-xs font-black transition-all active:scale-95 ${
                    active
                      ? 'border-emerald-500 bg-emerald-50/60 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                      : 'border-ds-border bg-white text-ds-ink2 hover:border-emerald-400 dark:bg-ds-card2'
                  }`}
                >
                  {lang === Language.EN ? opt.en : opt.id}
                </button>
              );
            })}
          </div>
        </div>

        {isMultiYear && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <TrendingDown size={15} className="mt-0.5 flex-shrink-0 text-sky-700 dark:text-sky-300" />
              <div className="text-xs leading-relaxed text-sky-900 dark:text-sky-100">
                <p className="font-black mb-0.5">{t('Multi-year policy', 'Polis multi-tahun')}</p>
                <p>{t(
                  `The sum insured decreases ${MULTI_YEAR_DEPRECIATION_RATE * 100}% each policy year from the previous year's value, following the vehicle's depreciation. A claim is paid against the value of the year it happens in. The rate is locked from year one, the admin fee is charged once, and the whole premium is paid upfront.`,
                  `Nilai pertanggungan turun ${MULTI_YEAR_DEPRECIATION_RATE * 100}% setiap tahun polis dari nilai tahun sebelumnya, mengikuti penyusutan kendaraan. Klaim dibayar berdasarkan nilai pada tahun kejadian. Rate dikunci dari tahun pertama, biaya admin dikenakan sekali, dan seluruh premi dibayar di muka.`,
                )}</p>
              </div>
            </div>
            {built.schedule.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-2xs font-black uppercase tracking-widest text-sky-800/70 dark:text-sky-200/70">
                      <th className="py-1.5 pr-3">{t('Year', 'Tahun')}</th>
                      <th className="py-1.5 pr-3 hidden sm:table-cell">{t('Period', 'Periode')}</th>
                      <th className="py-1.5 pr-3 text-right">{t('Sum insured', 'Nilai pertanggungan')}</th>
                      <th className="py-1.5 text-right">{t('Gross premium', 'Premi gross')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {built.schedule.map(row => {
                      const from = addMonthsToIsoDate(startDate, 12 * (row.year - 1));
                      const to = addMonthsToIsoDate(startDate, 12 * (row.year - 1) + row.months);
                      return (
                        <tr key={row.year} className="border-t border-sky-200/70 dark:border-sky-900 text-sky-950 dark:text-sky-50">
                          <td className="py-1.5 pr-3 font-black whitespace-nowrap">
                            {row.year}
                            {row.months < 12 && <span className="font-bold text-sky-800/70 dark:text-sky-200/70"> ({row.months} {t('mo', 'bln')})</span>}
                            {/* Di layar sempit kolom Periode disembunyikan — tahun mulainya cukup. */}
                            <span className="sm:hidden block text-2xs font-bold text-sky-800/70 dark:text-sky-200/70">{fmtMonthYear(from, lang)}</span>
                          </td>
                          <td className="py-1.5 pr-3 whitespace-nowrap hidden sm:table-cell">
                            {fmtDate(from, lang)} – {fmtDate(to, lang)}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-bold tabular-nums whitespace-nowrap">{fmtIDR(row.sumInsured)}</td>
                          <td className="py-1.5 text-right font-bold tabular-nums whitespace-nowrap">{fmtIDR(row.premiumGross)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Diskon */}
      <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-3">
        <p className={labelCls}>{t('Discount', 'Diskon')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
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
            <p className="text-2xs text-ds-ink3 mt-1">
              {t('Leave empty to use the maximum.', 'Kosongkan untuk memakai diskon maksimum.')}
            </p>
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer sm:pt-6">
            <input
              type="checkbox"
              checked={discountShown}
              onChange={e => setDiscountShown(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-emerald-600"
            />
            <span className="text-xs leading-relaxed text-ds-ink2">
              <span className="font-black text-ds-ink dark:text-white block">{t('Show the discount on the policy', 'Diskon tertera di polis')}</span>
              {discountShown
                ? t('The policy prints the gross premium, the discount, and the net premium.', 'Polis mencetak premi gross, diskon, dan premi setelah diskon.')
                : t('The policy prints the gross premium only. Your invoice is still reduced by the discount.', 'Polis hanya mencetak premi gross. Tagihan Anda tetap dipotong diskon.')}
            </span>
          </label>
        </div>
      </div>

      {/* Nasabah / kontrak */}
      <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-4">
        <p className={labelCls}>{t('Customer & contract', 'Nasabah & kontrak')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t('Customer name', 'Nama nasabah')} *</label>
            <input className={inputCls} value={nasabahName} onChange={e => setNasabahName(e.target.value)} placeholder={t('Debtor name', 'Nama debitur')} />
          </div>
          <div>
            <label className={labelCls}>{t('Phone', 'No. HP')}</label>
            <input className={inputCls} value={nasabahPhone} onChange={e => setNasabahPhone(e.target.value)} placeholder="0812…" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>{t('Address', 'Alamat')}</label>
            <input className={inputCls} value={nasabahAddress} onChange={e => setNasabahAddress(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>{t('Financing contract no.', 'No. kontrak pembiayaan')}</label>
            <input className={inputCls} value={contractNo} onChange={e => setContractNo(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Paket asuransi B2B — clay tier cards. Aksen & ikon dari admin, bukan
          gradasi hijau. Loading tetap dihitung dari rate set aktif. */}
      {plans.length > 0 && (
        <div className="clay-panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={labelCls + ' flex items-center gap-1.5'}><Package size={11} /> {t('Insurance plan', 'Paket asuransi')}</p>
              <p className="text-2xs text-ds-ink3 mt-0.5">{t('Pick a plan — details are set by admin', 'Pilih paket — detail dikelola admin')}</p>
            </div>
            {selectedPlan && (
              <button
                type="button"
                onClick={() => setPlanId('')}
                className="text-2xs font-black uppercase tracking-widest text-ds-ink3 hover:text-ds-ink2 underline underline-offset-2"
              >
                {t('Clear', 'Hapus pilihan')}
              </button>
            )}
          </div>
          <div className="clay-grid">
            {/* Tanpa paket — kartu polos tanpa loading */}
            <PlanCard
              label={t('No plan', 'Tanpa paket')}
              description={t('Standard price, no plan loading', 'Harga standar, tanpa loading paket')}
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
        </div>
      )}

      {/* Pilihan perusahaan asuransi — v2.9.15. Preferensi klien disimpan di
          `notes` batch; premi tidak berubah (tarif OJK sama di seluruh
          insurer). Warna, ikon, urutan, poin detail, dan flag unggulan berasal
          dari admin — tidak ada data yang dikarang di klien. */}
      {insurers.length > 0 && (
        <div className="clay-panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={labelCls + ' flex items-center gap-1.5'}>
                <Building2 size={11} /> {t('Preferred insurer', 'Pilihan perusahaan asuransi')}
              </p>
              <p className="text-2xs text-ds-ink3 mt-0.5">
                {t(
                  'Choose your preferred insurer for placement. The B2B fleet rating engine calculates the indicative premium; final acceptance remains with the insurer.',
                  'Pilih penanggung yang diinginkan untuk penempatan. Mesin rating armada B2B menghitung premi indikatif; akseptasi akhir tetap menjadi kewenangan penanggung.',
                )}
              </p>
            </div>
            {preferredInsurerId && (
              <button
                type="button"
                onClick={() => setPreferredInsurerId('')}
                className="shrink-0 text-2xs font-black uppercase tracking-widest text-ds-ink3 hover:text-ds-ink2 underline underline-offset-2"
              >
                {t('Clear', 'Hapus pilihan')}
              </button>
            )}
          </div>
          <div className="clay-grid">
            {insurers.map(ins => {
              const selected = preferredInsurerId === ins.id;
              const accent = normalizeAccent(ins.accent_color);
              const bullets = normalizeBullets(ins.highlight_bullets);
              return (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => setPreferredInsurerId(selected ? '' : ins.id)}
                  aria-pressed={selected}
                  data-pressable
                  className="clay-tile"
                  style={{ '--clay-accent': accent } as React.CSSProperties}
                >
                  <span className="clay-accent-bar" aria-hidden />
                  {ins.featured === true && (
                    <span className="clay-featured">{t('Recommended', 'Unggulan')}</span>
                  )}
                  <div className="flex items-center gap-3 pr-16">
                    <div className="clay-icon-well">
                      {ins.logo_url ? (
                        <img src={ins.logo_url} alt={`Logo ${ins.name ?? 'perusahaan asuransi'}`} className="h-full w-full object-contain p-1" loading="lazy" />
                      ) : (
                        <ClayIcon icon={ins.icon} size={19} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black text-slate-900 dark:text-white truncate">{ins.name}</p>
                      {ins.code && (
                        <p className="text-2xs font-mono font-bold text-ds-ink3 uppercase tracking-widest truncate">{ins.code}</p>
                      )}
                    </div>
                  </div>
                  {ins.description && (
                    <p className="mt-2 text-2xs text-ds-ink3 leading-snug line-clamp-2">{ins.description}</p>
                  )}
                  <div className="clay-detail">
                    <div className="clay-detail-inner">
                      <p className="text-2xs font-black uppercase tracking-widest text-ds-ink2">
                        {t('Why this insurer', 'Kenapa asuransi ini')}
                      </p>
                      {bullets.length > 0 ? (
                        bullets.map((b, i) => <p key={i} className="clay-bullet">{b}</p>)
                      ) : (
                        <p className="clay-bullet">
                          {ins.description || t('No specific details from admin yet.', 'Belum ada detail khusus dari admin.')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="clay-select-row">
                    <span className="clay-check"><Check size={11} strokeWidth={3} /></span>
                    <span>{selected ? t('Selected', 'Terpilih') : t('Select insurer', 'Pilih asuransi')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Perluasan pertanggungan */}
      {!isHeavy && (
        <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={labelCls + ' flex items-center gap-1.5'}><Sparkles size={11} /> {t('Coverage extensions', 'Perluasan pertanggungan')}</p>
              <p className="text-2xs text-ds-ink3 mt-0.5">{t('Optional riders based on OJK rates', 'Tambahan opsional sesuai tarif OJK')}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <AddonToggle icon={Droplets} label={t('Flood', 'Banjir')} checked={!!addons.flood}
              onChange={v => setAddons(a => ({ ...a, flood: v }))} tint="sky" />
            <AddonToggle icon={Mountain} label={t('Earthquake', 'Gempa Bumi')} checked={!!addons.earthquake}
              onChange={v => setAddons(a => ({ ...a, earthquake: v }))} tint="amber" />
            <AddonToggle icon={Flame} label={t('Riots (SRCC)', 'Huru-hara (SRCC)')} checked={!!addons.srcc}
              onChange={v => setAddons(a => ({ ...a, srcc: v }))} tint="orange" />
            <AddonToggle icon={ShieldAlert} label={t('Terrorism & sabotage', 'Terorisme & sabotase')} checked={!!addons.terrorism}
              onChange={v => setAddons(a => ({ ...a, terrorism: v }))} tint="rose" />
            {effectiveCoverage === 'COMPREHENSIVE' && (
              <AddonToggle icon={Wrench} label={t('Authorized workshop (ATPM)', 'Bengkel resmi (ATPM)')} checked={!!addons.authorizedWorkshop}
                onChange={v => setAddons(a => ({ ...a, authorizedWorkshop: v }))} tint="emerald" />
            )}
            <AddonToggle icon={Users} label={t('PA Driver', 'PA Pengemudi')} checked={!!addons.paDriver}
              onChange={v => setAddons(a => ({ ...a, paDriver: v }))} tint="emerald" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className={labelCls}>{t('TPL (third party liability)', 'TPL (tanggung jawab pihak ketiga)')}</label>
              <select
                className={inputCls}
                value={addons.tplLimit ?? 0}
                onChange={e => setAddons(a => ({ ...a, tplLimit: Number(e.target.value) }))}
              >
                {TPL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>{t('PA Passenger (seats)', 'PA Penumpang (kursi)')}</label>
              <select
                className={inputCls}
                value={addons.paPassengerSeats ?? 0}
                onChange={e => setAddons(a => ({ ...a, paPassengerSeats: Number(e.target.value) }))}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n === 0 ? t('None', 'Tidak Ada') : `${n} ${t('seats', 'kursi')}`}</option>)}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* v2.9.13 — Lampiran mengikuti kondisi unit. BARU = BSTK/faktur,
          BEKAS = minimal 3 foto. Copy polis adalah opsi terpisah. */}
      {!isHeavy && (
        <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={labelCls + ' flex items-center gap-1.5'}>
                {vehicleCondition === 'BARU' ? <FileText size={11} /> : <Camera size={11} />}
                {vehicleCondition === 'BARU'
                  ? t('New vehicle documents', 'Dokumen kendaraan baru') + ' *'
                  : t('Vehicle photos', 'Foto kendaraan') + ' *'}
              </p>
              <p className="text-2xs text-ds-ink3 mt-0.5">
                {vehicleCondition === 'BARU'
                  ? t('Upload a BSTK or vehicle invoice (PDF/JPG/PNG, max 10 MB). Vehicle photos are not required.', 'Unggah BSTK atau faktur kendaraan (PDF/JPG/PNG, maks 10 MB). Foto kendaraan tidak diperlukan.')
                  : t('Minimum 3 photos (front, back, chassis), JPG/PNG up to 10 MB', 'Minimal 3 foto (depan, belakang, rangka), JPG/PNG maks 10 MB')}
              </p>
            </div>
            <span className={`text-2xs font-black px-2 py-0.5 rounded-full ${vehicleCondition === 'BARU'
              ? (hasNewVehicleDocument(photos) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200')
              : (hasEnoughUsedVehiclePhotos(photos) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200')}`}>
              {vehicleCondition === 'BARU'
                ? (hasNewVehicleDocument(photos) ? t('Complete', 'Lengkap') : t('Required', 'Wajib'))
                : `${photos.filter(p => /^(depan|belakang|rangka|samping-)/.test(p.slot)).length}/3+`}
            </span>
          </div>

          {vehicleCondition === 'BARU' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {NEW_DOC_SLOTS.map(ds => {
                const existing = photos.find(p => p.slot === ds.slot);
                const uploading = uploadingSlot === ds.slot;
                return (
                  <label key={ds.slot} className="relative min-h-[92px] rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-slate-50/60 dark:bg-ds-card/60 cursor-pointer overflow-hidden transition-colors group flex items-center gap-3 p-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center flex-shrink-0">
                      {uploading ? <Loader2 size={17} className="animate-spin text-emerald-600" /> : <FileText size={17} className="text-emerald-600 dark:text-emerald-300" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-ds-ink dark:text-white">{t(ds.labelEn, ds.label)}</p>
                      <p className="text-2xs text-ds-ink3 truncate">{existing ? existing.label ?? t('Uploaded', 'Terunggah') : t('PDF / JPG / PNG · click to upload', 'PDF / JPG / PNG · klik untuk unggah')}</p>
                    </div>
                    {existing && (
                      <button
                        type="button"
                        onClick={e => { e.preventDefault(); removePhoto(ds.slot); }}
                        className="rounded-full bg-rose-600 p-1 text-white shadow-md"
                        aria-label={t('Remove document', 'Hapus dokumen')}
                      >
                        <X size={12} />
                      </button>
                    )}
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      className="sr-only"
                      disabled={uploading}
                      onChange={e => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handleDocumentUpload(ds.slot, t(ds.labelEn, ds.label), f);
                      }}
                    />
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PHOTO_SLOTS.map(ps => {
                const existing = photos.find(p => p.slot === ps.slot);
                const uploading = uploadingSlot === ps.slot;
                const val = photoValidation[ps.slot];
                return (
                  <label key={ps.slot} className="relative aspect-[4/3] rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-slate-50/60 dark:bg-ds-card/60 cursor-pointer overflow-hidden transition-colors group">
                    {existing ? (
                      <>
                        <img src={existing.url} className="absolute inset-0 w-full h-full object-cover" alt={ps.label} />
                        {val?.status === 'LOADING' && (
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Loader2 size={10} className="animate-spin" /> AI
                          </span>
                        )}
                        {val?.status === 'VALID' && (
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
                            <CheckCircle2 size={10} /> OK
                          </span>
                        )}
                        {val?.status === 'INVALID' && (
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2 py-0.5 text-[10px] font-bold text-white max-w-[80%] truncate" title={val.msg}>
                            <AlertTriangle size={10} className="shrink-0" /> {val.msg || t('Check photo', 'Cek foto')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={e => { e.preventDefault(); removePhoto(ps.slot); }}
                          className="absolute top-1.5 right-1.5 rounded-full bg-rose-600 p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                          aria-label={t('Remove photo', 'Hapus foto')}
                        >
                          <X size={12} />
                        </button>
                        <p className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-2xs font-black text-white">{t(ps.labelEn, ps.label)}</p>
                      </>
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center p-2">
                        {uploading
                          ? <Loader2 size={20} className="animate-spin text-emerald-500" />
                          : <Upload size={20} className="text-ds-ink3 group-hover:text-emerald-500 transition-colors" />}
                        <p className="text-2xs font-black text-ds-ink2">{t(ps.labelEn, ps.label)}</p>
                        <p className="text-2xs text-ds-ink3">{uploading ? t('Uploading…', 'Mengunggah…') : t('Click to upload', 'Klik untuk unggah')}</p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      className="sr-only"
                      disabled={uploading}
                      onChange={e => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handlePhotoUpload(ps.slot, ps.label, f);
                      }}
                    />
                  </label>
                );
              })}
            </div>
          )}

          {/* Pathy AI Vehicle Photo Survey Analysis for BEKAS vehicles */}
          {vehicleCondition === 'BEKAS' && (
            <div className="pt-2 border-t border-ds-border/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-ds-ink dark:text-white flex items-center gap-1.5">
                    <Sparkles size={13} className="text-emerald-600 dark:text-emerald-400" />
                    {t('Pathy AI Photo Survey Analysis', 'Analisa Survei Foto AI (Pathy)')}
                  </p>
                  <p className="text-2xs text-ds-ink3">
                    {surveyPhotoEntries.length >= 3
                      ? t(`Ready to analyze ${surveyPhotoEntries.length} uploaded vehicle photos.`, `Siap menganalisa ${surveyPhotoEntries.length} foto kendaraan terunggah.`)
                      : t('Upload at least 3 vehicle photos to run AI survey pre-check.', 'Unggah minimal 3 foto kendaraan untuk menjalankan pra-analisa survei AI.')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={surveyPhotoEntries.length < 3 || surveyAiLoading}
                  onClick={runB2BSurveyAi}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed px-3.5 py-2 text-2xs font-black uppercase tracking-wider text-white transition-colors"
                >
                  {surveyAiLoading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      {t('Analyzing…', 'Menganalisa…')}
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} />
                      {surveyAiResult ? t('Re-run AI Analysis', 'Analisa Ulang AI') : t('Run AI Survey', 'Analisa Survei AI')}
                    </>
                  )}
                </button>
              </div>

              {surveyAiResult && surveyAiResult.success && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={`text-3xl font-black ${(surveyAiResult.score ?? 0) >= 80 ? 'text-emerald-700 dark:text-emerald-300' : (surveyAiResult.score ?? 0) >= 65 ? 'text-amber-600 dark:text-amber-300' : 'text-rose-600 dark:text-rose-400'}`}>
                        {surveyAiResult.score ?? 0}
                      </span>
                      <div>
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-2xs font-black uppercase ${
                          surveyAiResult.auditVerdict === 'CLEAN'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                            : surveyAiResult.auditVerdict === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                        }`}>
                          {surveyAiResult.auditVerdict === 'CLEAN'
                            ? t('Clean / Eligible', 'Lolos / Layak')
                            : surveyAiResult.auditVerdict === 'REJECTED'
                              ? t('Rejected', 'Ditolak AI')
                              : t('Review Required', 'Perlu Review')}
                        </span>
                        <p className="text-2xs text-ds-ink3 mt-0.5">{t('AI Vehicle Condition Score', 'Skor Kondisi Kendaraan AI')}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-2xs font-bold">
                      {surveyAiResult.bodyConditionScore !== undefined && (
                        <span className="rounded-lg bg-white/80 dark:bg-ds-card px-2 py-1 text-ds-ink2">Bodi: {surveyAiResult.bodyConditionScore}</span>
                      )}
                      {surveyAiResult.paintConditionScore !== undefined && (
                        <span className="rounded-lg bg-white/80 dark:bg-ds-card px-2 py-1 text-ds-ink2">Cat: {surveyAiResult.paintConditionScore}</span>
                      )}
                      {surveyAiResult.identityMatchScore !== undefined && (
                        <span className="rounded-lg bg-white/80 dark:bg-ds-card px-2 py-1 text-ds-ink2">Identitas: {surveyAiResult.identityMatchScore}</span>
                      )}
                      {surveyAiResult.fraudRiskScore !== undefined && (
                        <span className="rounded-lg bg-white/80 dark:bg-ds-card px-2 py-1 text-ds-ink2">Risiko Fraud: {surveyAiResult.fraudRiskScore}</span>
                      )}
                    </div>
                  </div>
                  {surveyAiResult.summary && (
                    <p className="text-xs text-ds-ink dark:text-slate-200 leading-relaxed">{surveyAiResult.summary}</p>
                  )}
                  {surveyAiResult.detailedIssues && surveyAiResult.detailedIssues.length > 0 && (
                    <ul className="space-y-1">
                      {surveyAiResult.detailedIssues.map((iss, idx) => (
                        <li key={idx} className="text-2xs text-ds-ink2 flex items-start gap-1.5">
                          <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-600" />
                          <span><strong className="text-ds-ink dark:text-white">{iss.part}:</strong> {iss.description}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {surveyAiResult && !surveyAiResult.success && (
                <div role="alert" className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-1.5">
                  <p className="text-xs font-black text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle size={14} />
                    {t('AI Photo Survey Unavailable', 'Analisa Foto AI Belum Tersedia')}
                  </p>
                  {surveyAiResult.error && (
                    <p className="text-2xs font-semibold text-amber-900 dark:text-amber-300 leading-relaxed">{surveyAiResult.error}</p>
                  )}
                  <p className="text-2xs text-amber-700 dark:text-amber-400">
                    {t('You can retry or still submit this unit order for manual underwriter review.', 'Anda dapat mencoba analisa ulang atau tetap mengirim order unit ini untuk review manual underwriter.')}
                  </p>
                </div>
              )}
            </div>
          )}
          {photoError && <p className="text-xs font-bold text-rose-600" role="alert">{photoError}</p>}
        </div>
      )}

      {/* v2.9.13 — Copy polis hanya boleh dilampirkan bila masih berlaku. */}
      {!isHeavy && (
        <div className="rounded-2xl border border-ds-border bg-white dark:bg-ds-card2 p-5 space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer">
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
              className="w-4 h-4 mt-0.5 accent-emerald-600"
            />
            <span>
              <span className="block text-xs font-black text-ds-ink dark:text-white">
                {t('Attach a copy of the current policy (optional)', 'Lampirkan copy polis yang masih berlaku (opsional)')}
              </span>
              <span className="block text-2xs text-ds-ink3 leading-relaxed mt-0.5">
                {t('Only allowed if the policy has not expired. Enter its expiry date and upload the file.', 'Hanya boleh bila polis belum kedaluwarsa. Isi tanggal berlakunya dan unggah filenya.')}
              </span>
            </span>
          </label>
          {policyCopyEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="policy-copy-expiry">{t('Valid until', 'Masih berlaku sampai')} *</label>
                <input
                  id="policy-copy-expiry"
                  type="date"
                  className={inputCls}
                  value={policyCopyExpiry}
                  min={today}
                  onChange={e => setPolicyCopyExpiry(e.target.value)}
                />
                {policyCopyExpiry && !isPolicyCopyStillValid(policyCopyExpiry, today) && (
                  <p className="text-2xs font-bold text-rose-600 mt-1" role="alert">
                    {t('That policy copy is no longer valid.', 'Copy polis tersebut sudah tidak berlaku.')}
                  </p>
                )}
              </div>
              <label className="relative min-h-[62px] rounded-xl border-2 border-dashed border-ds-border hover:border-emerald-400 bg-slate-50/60 dark:bg-ds-card/60 cursor-pointer overflow-hidden transition-colors flex items-center gap-3 p-3">
                <FileText size={17} className="text-emerald-600 dark:text-emerald-300 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-ds-ink dark:text-white">{t('Policy copy', 'Copy polis')}</p>
                  <p className="text-2xs text-ds-ink3 truncate">
                    {photos.find(p => p.slot === POLICY_COPY_SLOT)
                      ? t('Uploaded — click to replace', 'Terunggah — klik untuk ganti')
                      : t('PDF / JPG / PNG · click to upload', 'PDF / JPG / PNG · klik untuk unggah')}
                  </p>
                </div>
                {uploadingSlot === POLICY_COPY_SLOT && <Loader2 size={16} className="animate-spin text-emerald-500" />}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="sr-only"
                  disabled={uploadingSlot === POLICY_COPY_SLOT}
                  onChange={e => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleDocumentUpload(POLICY_COPY_SLOT, t('Policy copy', 'Copy polis'), f);
                  }}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Preview premi */}
      <div className="rounded-2xl border-2 border-emerald-400/60 bg-gradient-to-br from-emerald-50/80 via-white to-indigo-50/40 dark:from-emerald-950/30 dark:via-ds-card2 dark:to-indigo-950/20 p-5 space-y-2">
        <p className="text-2xs font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
          <Info size={11} className="inline" /> {t('Premium preview (server re-computes on submit)', 'Preview premi (server hitung ulang saat submit)')}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs">
          <PreviewRow label={t('Zone', 'Zona')} value={String(built.zone)} />
          <PreviewRow label={t('Coverage', 'Pertanggungan')} value={built.coverage === 'COMPREHENSIVE' ? 'Comprehensive' : 'TLO'} />
          <PreviewRow label="Rate" value={fmtPct(built.rate)} />
          <PreviewRow label={t('Period', 'Periode')} value={`${fmtDate(startDate, lang)} – ${fmtDate(endDate, lang)}`} />
          <PreviewRow label={t('Gross premium', 'Premi gross')} value={fmtIDR(built.premiumGross)} />
          <PreviewRow
            label={`${t('Discount', 'Diskon')} (${fmtPct(built.discountRate)}${discountShown ? '' : t(', not on policy', ', tidak tertera')})`}
            value={`−${fmtIDR(built.discountAmount)}`}
          />
          {selectedPlan && built.planLoading !== 0 && (
            <PreviewRow
              label={`${t('Plan', 'Paket')} ${selectedPlan.name}`}
              value={`${built.planLoading > 0 ? '+' : ''}${fmtIDR(built.planLoading)}`}
            />
          )}
          {built.addonPremium > 0 && (
            <PreviewRow label={t('Extensions', 'Perluasan')} value={`+${fmtIDR(built.addonPremium)}`} />
          )}
          <PreviewRow label={t('Admin fee', 'Biaya admin')} value={fmtIDR(built.adminFee)} />
        </div>
        {built.addonPremium > 0 && Object.keys(built.addonsDetail).length > 0 && (
          <div className="rounded-xl bg-white/60 dark:bg-ds-card/60 border border-emerald-200/60 dark:border-emerald-900/40 px-3 py-2">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1">{t('Extension breakdown', 'Rincian perluasan')}</p>
            <div className="grid grid-cols-2 gap-x-3 text-2xs">
              {Object.entries(built.addonsDetail).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between">
                  <span className="text-ds-ink2">{ADDON_LABELS[k] ?? k}</span>
                  <span className="font-black text-ds-ink">{fmtIDR(v)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="pt-2 border-t border-emerald-400/30 flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-ds-ink3">{t('Total premium', 'Total premi')}</span>
          <span className="text-lg font-black text-emerald-700 dark:text-emerald-300">{fmtIDR(built.totalPremium)}</span>
        </div>
        {built.flags.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 space-y-1">
            {built.flags.map((f, i) => (
              <p key={i} className="text-2xs font-bold text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                <AlertTriangle size={11} className="mt-0.5 flex-shrink-0" /> {f}
              </p>
            ))}
          </div>
        )}
      </div>

      {error && <p role="alert" className="text-xs font-bold text-rose-600">{error}</p>}

      {/* v2.9.2 Phase 2 — Sticky action bar: total premi + CTA selalu
          terlihat sehingga pengguna tak perlu gulir balik ke atas untuk
          melihat angka atau turun ke bawah untuk submit. Tersembunyi di
          layar sukses karena order sudah selesai di sana. */}
      <div className="h-24" aria-hidden /> {/* spacer agar konten di atas tidak tertutup */}
      <div className="fixed bottom-0 inset-x-0 z-30 border-t border-ds-border bg-white/95 dark:bg-ds-card2/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-ds-ink3">{t('Total premium', 'Total premi')}</p>
            <div className="flex items-baseline gap-2">
              <p className="text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-300 tabular-nums truncate">{fmtIDR(built.totalPremium)}</p>
              {selectedPlan && (
                <span className="hidden sm:inline text-2xs font-bold text-ds-ink3 truncate">· {selectedPlan.name}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadProposal}
            title={t('Download quotation PDF (same format as the agent app)', 'Unduh PDF penawaran (format sama dengan aplikasi agent)')}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-indigo-400/70 bg-white dark:bg-ds-card2 px-3 py-2 text-xs font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
          >
            <Download size={14} /><span className="hidden sm:inline">{t('Quotation PDF', 'PDF Penawaran')}</span>
          </button>
       <B2BInvoiceButton getData={buildUnitOrderSlipData} lang={lang === Language.EN ? 'en' : 'id'} className="shrink-0" />
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-500 px-4 sm:px-5 py-2.5 text-xs font-black uppercase tracking-widest text-white shadow-md shadow-emerald-500/30 hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <ClipboardList size={14} />}
            <span>{t('Submit', 'Kirim order')}</span>
          </button>
        </div>
      </div>
    </div>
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
  tint: 'sky' | 'amber' | 'orange' | 'rose' | 'emerald';
}
const ADDON_TINT: Record<AddonToggleProps['tint'], { bg: string; text: string; border: string }> = {
  sky:     { bg: 'bg-sky-50 dark:bg-sky-950/30',     text: 'text-sky-700 dark:text-sky-300',         border: 'border-sky-400' },
  amber:   { bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-700 dark:text-amber-300',     border: 'border-amber-400' },
  orange:  { bg: 'bg-orange-50 dark:bg-orange-950/30', text: 'text-orange-700 dark:text-orange-300', border: 'border-orange-400' },
  rose:    { bg: 'bg-rose-50 dark:bg-rose-950/30',   text: 'text-rose-700 dark:text-rose-300',       border: 'border-rose-400' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-400' },
};
const AddonToggle: React.FC<AddonToggleProps> = ({ icon: Icon, label, checked, onChange, tint }) => {
  const c = ADDON_TINT[tint];
  return (
    <label className={`flex items-center gap-2.5 rounded-xl border-2 p-3 cursor-pointer transition-all ${checked ? `${c.border} ${c.bg}` : 'border-ds-border bg-white dark:bg-ds-card2 hover:border-emerald-300'}`}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
      <Icon size={16} className={checked ? c.text : 'text-ds-ink3'} />
      <span className={`text-xs font-bold flex-1 ${checked ? 'text-ds-ink dark:text-white' : 'text-ds-ink2'}`}>{label}</span>
    </label>
  );
};

const PreviewRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex flex-col">
    <span className="text-2xs text-ds-ink3">{label}</span>
    <span className="font-bold text-ds-ink dark:text-white">{value}</span>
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
      ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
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
            <p className="text-[9px] font-black uppercase tracking-widest text-ds-ink2 mb-1 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full" style={{ background: accent }} /> Plus
            </p>
            {(pros ?? []).slice(0, 5).map((it, i) => (
              <p key={i} className="text-[11px] leading-snug text-ds-ink2 flex items-start gap-1 mb-0.5">
                <span className="shrink-0 font-black" style={{ color: accent }}>+</span>{it}
              </p>
            ))}
            {!pros?.length && <p className="text-[11px] text-ds-ink3 italic">—</p>}
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-rose-700 dark:text-rose-400 mb-1 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full bg-rose-500" /> Minus
            </p>
            {(cons ?? []).slice(0, 5).map((it, i) => (
              <p key={i} className="text-[11px] leading-snug text-ds-ink2 flex items-start gap-1 mb-0.5">
                <span className="text-rose-500 shrink-0 font-black">−</span>{it}
              </p>
            ))}
            {!cons?.length && <p className="text-[11px] text-ds-ink3 italic">—</p>}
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
