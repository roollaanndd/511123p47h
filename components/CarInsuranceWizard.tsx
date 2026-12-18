
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Car, ChevronLeft, ChevronRight, ShieldCheck, CheckCircle2, ArrowRight, Clock, AlertTriangle, ExternalLink } from 'lucide-react';
import { InsuranceType, Language } from '../types';
import { DamageIssue, PhotoFlag } from '../services/geminiService';
import {
  createPolicyOrder,
  listPurchasableInsurerProducts,
  getVehicleMarketValue,
  type SpInsurerProduct,
} from '../services/supabaseService';
import { assessInsurerProduct, sortByEligibility, applyUwLoading } from '../services/purchaseEligibility';
import { combineTermBreakdowns } from '../services/policyTermPricing';
import { allowedTermYears, localTodayISO, policyEndISO, termSchedule } from '../supabase/functions/_shared/policyTerm';
import CoveragePeriodCard from './shared/CoveragePeriodCard';
import { priceCustomerCarProduct, type CustomerCarPricing } from '../services/customerCarPricing';
import { buildPremiumLines } from '../services/premiumLines';
import { useMyTierCoinRate } from '../hooks/useMyTierCoinRate';
import type { UwEvaluation, UwInput } from '../supabase/functions/_shared/underwriting';
import UnderwritingProfileCard, {
  DEFAULT_UW_PROFILE,
  isUwProfileComplete,
  legacyUsageFor,
  type UwProfile,
} from './agent/purchase/UnderwritingProfileCard';
import {
  calcPremium,
  getZone,
  type Zone,
} from '../services/ojkRates';
import { lookupPlate } from '../services/plateCodes';
import { createXenditInvoice } from '../services/paymentService';
import { attachOrderDocuments } from '../services/orderDocuments';
import { consumeRenewalPrefill } from '../services/renewalHandoff';

// Import Steps
import StepVehicle from './car-wizard/StepVehicle';
import StepCoverage from './car-wizard/StepCoverage';
import StepProviders from './car-wizard/StepProviders';
import StepKYC from './car-wizard/StepKYC';
import StepPreSummary from './car-wizard/StepPreSummary';
import StepSurvey from './car-wizard/StepSurvey';
import StepFinal from './car-wizard/StepFinal';
import StepPayment from './car-wizard/StepPayment';
import SuccessBurst from './shared/SuccessBurst';

const STEPS = [
  { id: 'VEHICLE', label: 'Data Mobil' },
  { id: 'COVERAGE', label: 'Pilih Proteksi' },
  { id: 'PROVIDERS', label: 'Pilih Perusahaan' },
  { id: 'KYC', label: 'Data Diri' },
  { id: 'PRESUMMARY', label: 'Cek Pesanan' },
  { id: 'SURVEY', label: 'Cek Kondisi' },
  { id: 'REVIEW', label: 'Ringkasan' },
  { id: 'PAYMENT', label: 'Bayar' }
];

// SurePath platform application fee — flat per transaction, kept in sync with
// the agent VehicleUnderwritingWizard (which also adds Rp 5,000). Not sourced
// from the per-insurer CMS product config because it's a platform-level fee,
// not an insurer-level commercial term.
const APPLICATION_FEE = 6000;
const POLICY_DELIVERY_FEE = 20000;

const CarInsuranceWizard = ({ onComplete, currentUser, lang }: { onComplete: () => void, currentUser?: any, lang: Language }) => {
  const [step, setStep] = useState(0);
  // v2.53.0 — tanggal efektif dan masa pertanggungan dipilih di langkah Ringkasan.
  const [policyStart, setPolicyStart] = useState<string>(() => localTodayISO());
  const [policyTermYears, setPolicyTermYears] = useState<number>(1);
  const isAgentVerified = currentUser?.verified === true;
  const tierCoinRate = useMyTierCoinRate(Boolean(currentUser?.id));
  const [loading, setLoading] = useState(false);
  const [loadingType, setLoadingType] = useState<'KTP' | 'STNK' | 'SURVEY' | null>(null);
  const [entryMode, setEntryMode] = useState<'DATABASE' | 'MANUAL'>('DATABASE');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showProviderBreakdown, setShowProviderBreakdown] = useState(false);
  const [sortBy, setSortBy] = useState<'RATING' | 'PRICE'>('RATING');
  const [isSuccess, setIsSuccess] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [isPayLater, setIsPayLater] = useState(false);
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  // Set when the order saved but the payment invoice could not be created.
  // Before this existed the wizard celebrated anyway and the customer walked
  // away believing they had bought a policy they had never been billed for.
  const [invoiceFailed, setInvoiceFailed] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // One-tap renewal (v2.8.12): the customer portal's RenewalCard parks the
  // expiring order's vehicle snapshot; consuming it here ONCE at mount
  // pre-fills the vehicle step so renewal doesn't start from scratch.
  const [renewalPrefill] = useState(consumeRenewalPrefill);
  const [vehicle, setVehicle] = useState(() => {
    const p = renewalPrefill?.vehicle;
    return {
      brand: p?.brand ?? '', model: p?.model ?? '', year: p?.year ?? new Date().getFullYear(), isOther: false,
      price: 0, basePrice: 0, manualPrice: false, plate: p?.plate ?? '',
      vin: '', engine: '', color: '',
      region: (p?.region ?? '3') as '1'|'2'|'3', regionName: 'Region Lainnya', usage: p?.usage ?? 'PRIVATE', condition: p?.condition ?? 'NEW',
      province: (p?.province ?? '') as string, // CMS-backed province name (drives zone via getZone)
    };
  });

  // Auto-populate price from admin vehicle DB when brand/model/year change.
  // Vehicle brand/model list comes from services/vehicleDatabase.ts (synced
  // with the agent app in PR #47); market value comes from sp_vehicle_overrides
  // (CMS) via getVehicleMarketValue().
  useEffect(() => {
    if (!vehicle.brand || !vehicle.model || vehicle.manualPrice) return;
    let cancelled = false;
    getVehicleMarketValue(vehicle.brand, vehicle.model, vehicle.year)
      .then(val => {
        if (!cancelled && val && val > 0) {
          setVehicle(prev => prev.manualPrice ? prev : { ...prev, price: val, basePrice: val });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [vehicle.brand, vehicle.model, vehicle.year, vehicle.manualPrice]);

  const [coverage, setCoverage] = useState({
    type: InsuranceType.COMPREHENSIVE as InsuranceType,
    flood: false, earthquake: false, srcc: false,
    terrorism: false, authorized: false,
    tpl: 0,
    paDriver: 0,
    paPassenger: 0,
    promo: '', promoCode: '', discount: 0, discountType: 'PERCENT' as 'NOMINAL' | 'PERCENT'
  });

  // ── CMS-backed insurer products ────────────────────────────────────────────
  // Loaded fresh whenever vehicle age or coverage type changes. Replaces the
  // old hardcoded INSURANCE_PROVIDERS list — insurer commercial terms now come
  // from sp_insurer_products joined with sp_insurers (logos, names).
  const [availableProducts, setAvailableProducts] = useState<SpInsurerProduct[]>([]);
  const [productsLoadError, setProductsLoadError] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  // v2.19.1 — profil risiko yang dibaca aturan underwriting tiap asuransi,
  // sama dengan wizard Agen. Diisi di langkah Data Mobil.
  const [uwProfile, setUwProfile] = useState<UwProfile>(DEFAULT_UW_PROFILE);

  const [kycData, setKycData] = useState({
    name: currentUser?.name || '',
    ktp: currentUser?.ktp || '',
    address: currentUser?.address || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    photo: null as string | null,
  });
  const [verifiedFields, setVerifiedFields] = useState<Set<string>>(new Set());

  const [stnkResult, setStnkResult] = useState({
    ownerName: '',
    plate: '',
    vin: '',
    engine: '',
    color: '',
    year: '',
    status: '',
  });

  const [survey, setSurvey] = useState({
    stnk: null as string | null,
    photos: {} as Record<string, string>,
    score: 0,
    summary: '',
    underwritingReport: '',
    detailedIssues: [] as DamageIssue[],
    photoFlags: [] as PhotoFlag[],
    verdict: '' as 'CLEAN' | 'REVIEW_REQUIRED' | 'REJECTED' | 'MANUAL_REQUIRED' | '',
    rejectionReason: '',
    manualVerif: false,
    manualRequestStatus: 'NONE' as 'NONE' | 'REQUESTED',
    manualDate: '',
    manualType: 'VIDEO' as 'VIDEO' | 'PHYSICAL',
    accessories: '',
  });

  const [photoValidation, setPhotoValidation] = useState<Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>>({});

  // Arsip dokumen (audit 28 Okt 2026): STNK + foto survey + laporan audit foto
  // diunggah ke bucket privat order-documents setelah order dibuat. Catatan
  // kegagalan parsial ditampilkan lembut di layar sukses — order tetap sah.
  const [docArchiveNote, setDocArchiveNote] = useState<string | null>(null);

  const archiveOrderDocuments = async (num: string) => {
    try {
      const res = await attachOrderDocuments({
        orderNumber: num,
        clientName: kycData.name,
        productName: `Asuransi Kendaraan ${coverage.type === InsuranceType.COMPREHENSIVE ? 'Komprehensif' : 'TLO'} - ${selectedProduct?.insurer_name ?? 'Insurer'}`,
        vehicle: {
          make: vehicle.brand, model: vehicle.model, year: vehicle.year,
          plate: vehicle.plate, color: vehicle.color,
        },
        stnkDataUrl: survey.stnk,
        stnkResult: stnkResult,
        surveyPhotos: survey.photos,
        survey: survey,
      });
      if (res.failed.length > 0) {
        setDocArchiveNote(`Sebagian dokumen gagal diarsipkan (${res.failed.join(', ')}). Tim kami akan menghubungimu bila diperlukan.`);
      }
    } catch (e) {
      console.warn('[CarInsuranceWizard] arsip dokumen gagal:', e);
    }
  };

  // ── Wizard progress auto-save ─────────────────────────────────────────────
  // Persists vehicle + coverage + step to localStorage on every change so
  // users who close the tab or lose connectivity mid-wizard can resume.
  // Cleared on successful order completion (existing removeItem calls at
  // lines 331 + 459 already do this).
  const WIZARD_PROGRESS_KEY = 'SUREPATH_CAR_WIZARD_PROGRESS';
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);

  useEffect(() => {
    // Restore on mount
    try {
      const saved = localStorage.getItem(WIZARD_PROGRESS_KEY);
      if (saved) {
        const draft = JSON.parse(saved);
        // Only restore if the draft is recent (< 7 days old)
        if (draft.savedAt && (Date.now() - draft.savedAt) < 7 * 24 * 60 * 60 * 1000) {
          if (draft.vehicle) setVehicle(draft.vehicle);
          if (draft.coverage) setCoverage(draft.coverage);
          if (typeof draft.step === 'number' && draft.step > 0) {
            // Restore to the step they were on, but not past the survey step
            // (5) — re-doing the survey is safer than resuming mid-photo.
            setStep(Math.min(draft.step, 4));
            setRestoredFromDraft(true);
          }
        } else {
          localStorage.removeItem(WIZARD_PROGRESS_KEY);
        }
      }
    } catch { /* ignore parse errors */ }
     
  }, []);

  useEffect(() => {
    // Save on every change (debounced via React's natural render batching)
    if (restoredFromDraft) {
      // Don't re-save immediately after restoring — would create a loop
      setRestoredFromDraft(false);
      return;
    }
    try {
      localStorage.setItem(WIZARD_PROGRESS_KEY, JSON.stringify({
        vehicle,
        coverage,
        step,
        savedAt: Date.now(),
      }));
    } catch { /* quota exceeded — non-blocking */ }
  }, [vehicle, coverage, step, restoredFromDraft]);

  // v2.19.1 — semua produk aktif dimuat tanpa saringan usia; kelayakan tiap
  // produk (batas usia + aturan underwriting) dinilai di bawah dan produk yang
  // tidak memenuhi syarat tetap tampil, terkunci, dengan alasannya.
  useEffect(() => {
    if (!vehicle.price || vehicle.price <= 0) return;
    let cancelled = false;
    const coverageType = coverage.type === InsuranceType.COMPREHENSIVE ? 'COMPREHENSIVE' : 'TLO';
    setProductsLoadError(false);
    listPurchasableInsurerProducts('CAR', coverageType)
      .then((products) => {
        if (cancelled) return;
        setAvailableProducts(products);
        // If the currently-selected product is no longer in the list (e.g.
        // coverage type changed), clear the selection.
        if (selectedProductId && !products.some(p => p.id === selectedProductId)) {
          setSelectedProductId(null);
        }
      })
      .catch(() => {
        if (!cancelled) { setAvailableProducts([]); setProductsLoadError(true); }
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle.price, coverage.type]);

  const uwInput = useMemo<UwInput>(() => ({
    make: vehicle.brand,
    year: vehicle.year,
    sumInsured: vehicle.price,
    vehicleClass: uwProfile.vehicleClass,
    useCategory: uwProfile.useCategory,
    isBrandNew: uwProfile.isBrandNew,
    bstkDate: uwProfile.isBrandNew ? uwProfile.bstkDate || null : null,
    isEv: uwProfile.isEv,
    isSportCar: uwProfile.isSportCar,
    leasingCompany: uwProfile.onLeasing ? uwProfile.leasingCompany : null,
    paPassengerSeats: coverage.paPassenger > 0 ? 4 : 0,
  }), [vehicle.brand, vehicle.year, vehicle.price, uwProfile, coverage.paPassenger]);

  const assessments = useMemo<Record<string, UwEvaluation>>(() => {
    const out: Record<string, UwEvaluation> = {};
    for (const p of availableProducts) out[p.id] = assessInsurerProduct(p, uwInput);
    return out;
  }, [availableProducts, uwInput]);

  // Layak dulu, lalu perlu review, lalu yang ditolak (urutan admin dipertahankan).
  const orderedProducts = useMemo(
    () => sortByEligibility(availableProducts.map(product => ({ product, evaluation: assessments[product.id] })))
      .map(r => r.product),
    [availableProducts, assessments],
  );

  const selectedProduct = useMemo<SpInsurerProduct | null>(
    () => availableProducts.find(p => p.id === selectedProductId) ?? null,
    [availableProducts, selectedProductId],
  );
  const selectedEvaluation = selectedProduct ? assessments[selectedProduct.id] ?? null : null;
  // v2.53.0 — >1 tahun hanya mobil baru + OONA (aturan yang sama di server).
  const termChoices = allowedTermYears({
    insurerCode: selectedProduct?.insurer_code,
    insurerName: selectedProduct?.insurer_name,
    vehicleType: 'CAR',
    isBrandNew: uwProfile.isBrandNew,
  });
  const termYears = termChoices.includes(policyTermYears) ? policyTermYears : 1;
  const policyEnd = policyEndISO(policyStart, termYears);

  // Produk yang terpilih lalu menjadi tidak memenuhi syarat (mis. profil risiko
  // diubah) dilepas, supaya tidak ada pembelian atas produk yang ditolak.
  useEffect(() => {
    if (selectedEvaluation?.decision === 'DECLINE') setSelectedProductId(null);
  }, [selectedEvaluation?.decision]);

  // ── Premium calculation — CMS-backed via calcPremium() ─────────────────────
  // calcPremium pulls the active OJK rate set (province zones, category bands,
  // base rates, addon rates) from sp_ojk_rate_sets via applyOjkRateSet() at
  // app startup. The selected insurer product contributes stamp_duty and
  // policy_cost; commission, discount cap, and coin rate also come from the
  // selected product (with fallback to defaults).
  // Hitungan tarif OJK (sama untuk semua asuransi), dipakai kartu tiap produk
  // dan rincian produk yang dipilih.
  const calcForSumInsured = useCallback((si: number) => {
    const coverageType: 'COMPREHENSIVE' | 'TLO' =
      coverage.type === InsuranceType.COMPREHENSIVE ? 'COMPREHENSIVE' : 'TLO';
    const zone: Zone = (parseInt(vehicle.region) as Zone) || 3;
    return calcPremium('CAR', coverageType, si, zone, {
      flood: coverage.flood,
      earthquake: coverage.earthquake,
      riot: coverage.srcc,
      terrorism: coverage.terrorism,
      tplLimit: coverage.tpl,
      paDriver: coverage.paDriver > 0,            // customer UI: 0 = off, >0 = on
      paPassengerSeats: coverage.paPassenger > 0 ? 4 : 0,
    });
  }, [vehicle.region, coverage]);
  const ojkCalc = useMemo(
    () => (vehicle.price ? calcForSumInsured(vehicle.price) : null),
    [vehicle.price, calcForSumInsured],
  );
  // v2.53.0 — polis multi-tahun: premi tiap tahun atas nilai pertanggungan
  // yang menyusut, dijumlahkan; biaya polis & materai tetap sekali.
  const termCalc = useMemo(() => {
    if (!ojkCalc || termYears <= 1) return ojkCalc;
    return combineTermBreakdowns(
      termSchedule(policyStart, termYears, vehicle.price).map(y => applyUwLoading(calcForSumInsured(y.sumInsured), 0)),
    );
  }, [ojkCalc, termYears, policyStart, vehicle.price, calcForSumInsured]);

  // Harga lengkap tiap produk dengan biaya, diskon & loading-nya sendiri, jadi
  // angka di kartu sama dengan angka yang ditagih bila produk itu dipilih.
  const productPrices = useMemo<Record<string, CustomerCarPricing>>(() => {
    const out: Record<string, CustomerCarPricing> = {};
    if (!ojkCalc) return out;
    for (const p of availableProducts) {
      out[p.id] = priceCustomerCarProduct(
        ojkCalc, p, coverage.discount || 0, assessments[p.id]?.loadingPct ?? 0,
        APPLICATION_FEE, POLICY_DELIVERY_FEE,
      );
    }
    return out;
  }, [ojkCalc, availableProducts, assessments, coverage.discount]);

  const premiumBreakdown = useMemo(() => {
    if (!vehicle.price || !ojkCalc) return null;
    const calc = termCalc ?? ojkCalc;

    // Biaya admin & materai dari produk yang dipilih, loading usia dari aturan
    // underwriting produk itu. Rumus yang sama dipakai kartu tiap asuransi
    // (services/customerCarPricing), jadi angka di kartu = angka yang ditagih.
    const priced = priceCustomerCarProduct(
      calc,
      selectedProduct,
      coverage.discount || 0,
      selectedEvaluation?.loadingPct ?? 0,
      APPLICATION_FEE,
      POLICY_DELIVERY_FEE,
    );
    const { adminFee, stampDuty, discountAmount, netPremium, totalPayable } = priced;
    const discountRateApplied = priced.discountRateApplied;
    const maxDiscountRate = priced.maxDiscountRate;

    // Build the expansions array for downstream UI (StepPreSummary/StepFinal).
    // calc.addonsDetail already breaks out every add-on line.
    const expansions: { name: string; val: number; rate: number }[] = [];
    if (coverage.authorized) {
      expansions.push({
        name: 'Bengkel Resmi (Authorized)',
        val: 0, // Authorized workshop is a network feature, not a per-% premium line in the OJK table
        rate: 0,
      });
    }
    if (coverage.flood)      expansions.push({ name: 'Banjir & Angin Ribut',  val: calc.addonsDetail.flood,      rate: 0 });
    if (coverage.earthquake) expansions.push({ name: 'Gempa & Tsunami',       val: calc.addonsDetail.earthquake, rate: 0 });
    if (coverage.srcc)       expansions.push({ name: 'SRCC (Kerusuhan)',      val: calc.addonsDetail.riot,       rate: 0 });
    if (coverage.terrorism)  expansions.push({ name: 'Terorisme & Sabotase',  val: calc.addonsDetail.terrorism,  rate: 0 });

    const expansionTotal = priced.expansionTotal;

    // v2.27.0 — rincian per baris (tidak digabung); jumlahnya = totalPayable.
    const premiumLines = buildPremiumLines({
      sumInsured: vehicle.price,
      coverage: calc.coverageType,
      baseRate: calc.rate,
      basePremium: priced.basicPremiumBeforeLoading,
      loadingPct: priced.loadingPct,
      loadingAmount: priced.loadingAmount,
      addonsDetail: calc.addonsDetail,
      tplLimit: coverage.tpl,
      paPassengerSeats: coverage.paPassenger > 0 ? 4 : 0,
      authorizedWorkshop: coverage.authorized,
      adminFee,
      stampDuty,
      applicationFee: APPLICATION_FEE,
      deliveryFee: POLICY_DELIVERY_FEE,
      discountAmount,
      discountRate: discountRateApplied,
      termYears,
    }).lines;

    return {
      premiumLines,
      baseRate: calc.rate * 100,           // percent (matches old getOJKRate output)
      // basicPremium sudah termasuk loading usia; nilai sebelum loading dan
      // besar loading-nya ikut dikirim supaya rincian bisa memisahkannya.
      basicPremium: priced.basicPremium,
      basicPremiumBeforeLoading: priced.basicPremiumBeforeLoading,
      loadingPct: priced.loadingPct,
      loadingAmount: priced.loadingAmount,
      expansions,
      expansionTotal,
      tplPremium: calc.addonsDetail.tpl,
      paDriverPremium: calc.addonsDetail.paDriver,
      paPassengerPremium: calc.addonsDetail.paPassenger,
      grossPremium: priced.basicPremium + expansionTotal,
      discountPercent: discountRateApplied * 100,
      discountAmount,
      adminFee,
      stampDuty,
      netPremium,
      applicationFee: APPLICATION_FEE,
      policyDeliveryFee: POLICY_DELIVERY_FEE,
      totalPayable,
      // CMS-backed metadata for transparency in the order payload
      vehicleCategory: calc.category,
      ojkRateDecimal: calc.rate,
      commissionRate: priced.commissionRate,
      maxDiscountPercent: maxDiscountRate * 100,
    };
  }, [vehicle.price, ojkCalc, termCalc, termYears, coverage, selectedProduct, selectedEvaluation?.loadingPct]);

  const handleNext = () => setStep(s => Math.min(s + 1, STEPS.length - 1));
  const handleBack = () => setStep(s => Math.max(s - 1, 0));

  // v2.19.1 — kolom penggunaan lama di order nasabah tetap memakai kosakata
  // PRIVATE / COMMERCIAL / SOCIAL (dibaca renewal & dokumen), sementara rincian
  // profil risiko lengkap dikirim di vehicle_details.uw untuk dicek ulang server.
  const customerUsage = (() => {
    const legacy = legacyUsageFor(uwProfile.useCategory);
    return legacy === 'PERSONAL' ? 'PRIVATE' : legacy;
  })();
  const uwPayload = {
    vehicle_class: uwProfile.vehicleClass,
    use_category: uwProfile.useCategory,
    is_brand_new: uwProfile.isBrandNew,
    bstk_date: uwProfile.isBrandNew ? uwProfile.bstkDate || null : null,
    is_ev: uwProfile.isEv,
    is_sport_car: uwProfile.isSportCar,
    leasing_company: uwProfile.onLeasing ? uwProfile.leasingCompany.trim() : null,
    loading_pct: selectedEvaluation?.loadingPct ?? 0,
    decision: selectedEvaluation?.decision ?? null,
  };
  const orderErrorMessage = (e: unknown) => {
    const msg = e instanceof Error ? e.message : '';
    return msg.startsWith('Tidak memenuhi syarat underwriting')
      ? msg
      : 'Gagal memproses pesanan. Silakan coba lagi.';
  };

  // Pending-approval checkout: create order with SUBMITTED status, skip Xendit invoice
  const handlePendingApprovalCheckout = async () => {
    if (!premiumBreakdown || !selectedProduct) return;
    setLoading(true);
    setSubmitError(null);
    try {
      const commissionAmount = Math.round(
        (premiumBreakdown.basicPremium + premiumBreakdown.expansionTotal) *
        premiumBreakdown.commissionRate,
      );
      // v2.22.1 — koin dihitung server dari tarif tier agen; angka klien diabaikan.
      const coinReward = Math.floor(
        (premiumBreakdown.basicPremium + premiumBreakdown.expansionTotal) * tierCoinRate / 1000,
      );
      const order = await createPolicyOrder({
        agent_id: currentUser?.id ?? '',

        client_name: kycData.name,
        client_phone: kycData.phone,
        client_ktp: kycData.ktp,
        product_code: 'CAR_INSURANCE',
        product_name: `Asuransi Kendaraan ${coverage.type === InsuranceType.COMPREHENSIVE ? 'Komprehensif' : 'TLO'} - ${selectedProduct.insurer_name ?? 'Insurer'}`,
        vehicle_type: 'CAR',
        vehicle_details: {
          make: vehicle.brand, model: vehicle.model, year: vehicle.year,
          color: vehicle.color, plate: vehicle.plate, chassis: vehicle.vin,
          engine: vehicle.engine, usage: customerUsage, province: vehicle.province || vehicle.regionName,
          uw: uwPayload,
        },
        coverage_type: coverage.type,
        zone: parseInt(vehicle.region),
        vehicle_category: premiumBreakdown.vehicleCategory,
        addons: {
          flood: coverage.flood, earthquake: coverage.earthquake, srcc: coverage.srcc,
          terrorism: coverage.terrorism, authorized: coverage.authorized,
          tpl: coverage.tpl, paDriver: coverage.paDriver, paPassenger: coverage.paPassenger,
          // jumlah kursi PA penumpang yang dibaca aturan underwriting di server
          paPassengerSeats: coverage.paPassenger > 0 ? 4 : 0,
        },
        sum_insured: vehicle.price,
        base_premium: Math.round(premiumBreakdown.basicPremium),
        addon_premium: Math.round(premiumBreakdown.expansionTotal),
        admin_fee: premiumBreakdown.adminFee,
        stamp_duty: premiumBreakdown.stampDuty,
        // v2.27.0 — biaya aplikasi & ongkos kirim ikut dikirim supaya total
        // hitungan server (dan tagihan Xendit) sama dengan total di layar.
        application_fee: premiumBreakdown.applicationFee,
        delivery_fee: premiumBreakdown.policyDeliveryFee,
        total_premium: Math.round(premiumBreakdown.totalPayable),
        ojk_rate: premiumBreakdown.ojkRateDecimal,
        discount_rate: (premiumBreakdown.discountPercent || 0) / 100,
        discount_amount: Math.round(premiumBreakdown.discountAmount || 0),
        promo_code: coverage.promoCode || undefined,
        net_premium: Math.round(premiumBreakdown.netPremium),
        commission_rate: premiumBreakdown.commissionRate,
        commission_amount: commissionAmount,
        coin_reward: coinReward,
        ai_score: survey.score,
        ai_verdict: survey.verdict || undefined,
        ai_findings: survey.detailedIssues,
        insurer_id: selectedProduct.insurer_id,
        insurer_name: selectedProduct.insurer_name ?? 'Insurer',
        status: 'SUBMITTED',
        start_date: policyStart,
        end_date: policyEnd,
        policy_term_years: termYears,
      });
      if (!order) throw new Error('Gagal membuat order di server');
      const num = order.order_number ?? order.id;
      setOrderNumber(num);
      setInvoiceUrl(null);
      setIsPendingApproval(true);
      // Arsip dokumen pengajuan (STNK + foto survey + laporan audit) —
      // setelah order sah tersimpan; kegagalan tidak menghentikan alur.
      await archiveOrderDocuments(num);
      localStorage.removeItem('SUREPATH_CAR_WIZARD_PROGRESS');
      setIsSuccess(true);
    } catch (e) {
      console.error('handlePendingApprovalCheckout:', e);
      setSubmitError(orderErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // Produk yang hasil underwriting-nya REFER (perlu review asuransi) selalu
  // lewat jalur persetujuan, walau survey bersih.
  const needsUnderwriterReview = selectedEvaluation?.decision === 'REFER';
  const handleCheckout = () => {
    if (survey.verdict === 'CLEAN' && !needsUnderwriterReview) {
      handleNext(); // go to payment step
    } else {
      handlePendingApprovalCheckout();
    }
  };

  const handlePlateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputVal = e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, "");
    const entry = lookupPlate(inputVal);
    const province = entry?.province ?? '';
    const zone = province ? getZone(province) : 3;
    const region = String(zone) as '1' | '2' | '3';
    const regionName = entry
      ? `${entry.region} (Region ${region})`
      : 'Luar Kota';

    setVehicle({
      ...vehicle,
      plate: inputVal,
      region,
      regionName,
      province,
    });
  };

  const handlePaymentResult = async (_method: string, resultStatus: 'SUCCESS' | 'PENDING_PAYMENT') => {
    if (!premiumBreakdown || !selectedProduct) return;
    setLoading(true);
    setSubmitError(null);
    try {
      const payLaterMode = resultStatus === 'PENDING_PAYMENT';
      setIsPayLater(payLaterMode);

      const commissionAmount = Math.round(
        (premiumBreakdown.basicPremium + premiumBreakdown.expansionTotal) *
        premiumBreakdown.commissionRate,
      );
      // v2.22.1 — koin dihitung server dari tarif tier agen; angka klien diabaikan.
      const coinReward = Math.floor(
        (premiumBreakdown.basicPremium + premiumBreakdown.expansionTotal) * tierCoinRate / 1000,
      );

      const order = await createPolicyOrder({
        agent_id: currentUser?.id ?? '',

        client_name: kycData.name,
        client_phone: kycData.phone,
        client_ktp: kycData.ktp,
        product_code: 'CAR_INSURANCE',
        product_name: `Asuransi Kendaraan ${coverage.type === InsuranceType.COMPREHENSIVE ? 'Komprehensif' : 'TLO'} - ${selectedProduct.insurer_name ?? 'Insurer'}`,
        vehicle_type: 'CAR',
        vehicle_details: {
          make: vehicle.brand,
          model: vehicle.model,
          year: vehicle.year,
          color: vehicle.color,
          plate: vehicle.plate,
          chassis: vehicle.vin,
          engine: vehicle.engine,
          usage: customerUsage,
          province: vehicle.province || vehicle.regionName,
          uw: uwPayload,
        },
        coverage_type: coverage.type,
        zone: parseInt(vehicle.region),
        vehicle_category: premiumBreakdown.vehicleCategory,
        addons: {
          flood: coverage.flood, earthquake: coverage.earthquake,
          srcc: coverage.srcc, terrorism: coverage.terrorism,
          authorized: coverage.authorized, tpl: coverage.tpl,
          paDriver: coverage.paDriver, paPassenger: coverage.paPassenger,
          paPassengerSeats: coverage.paPassenger > 0 ? 4 : 0,
        },
        sum_insured: vehicle.price,
        base_premium: Math.round(premiumBreakdown.basicPremium),
        addon_premium: Math.round(premiumBreakdown.expansionTotal),
        admin_fee: premiumBreakdown.adminFee,
        stamp_duty: premiumBreakdown.stampDuty,
        // v2.27.0 — biaya aplikasi & ongkos kirim ikut dikirim supaya total
        // hitungan server (dan tagihan Xendit) sama dengan total di layar.
        application_fee: premiumBreakdown.applicationFee,
        delivery_fee: premiumBreakdown.policyDeliveryFee,
        total_premium: Math.round(premiumBreakdown.totalPayable),
        ojk_rate: premiumBreakdown.ojkRateDecimal,
        discount_rate: (premiumBreakdown.discountPercent || 0) / 100,
        discount_amount: Math.round(premiumBreakdown.discountAmount || 0),
        promo_code: coverage.promoCode || undefined,
        net_premium: Math.round(premiumBreakdown.netPremium),
        commission_rate: premiumBreakdown.commissionRate,
        commission_amount: commissionAmount,
        coin_reward: coinReward,
        ai_score: survey.score,
        ai_verdict: survey.verdict || undefined,
        ai_findings: survey.detailedIssues,
        insurer_id: selectedProduct.insurer_id,
        insurer_name: selectedProduct.insurer_name ?? 'Insurer',
        status: 'SUBMITTED',
        start_date: policyStart,
        end_date: policyEnd,
        policy_term_years: termYears,
      });

      if (!order) throw new Error('Gagal membuat order di server');

      setOrderNumber(order.order_number ?? order.id);

      // Create Xendit invoice for immediate payment
      let link: string | null = null;
      let failed = false;
      if (!payLaterMode) {
        const invoice = await createXenditInvoice({
          order_id: order.id,
          order_number: order.order_number ?? order.id,
          client_name: kycData.name,
          client_email: kycData.email || undefined,
          client_phone: kycData.phone || undefined,
          product_name: order.product_name,
          total_premium: order.total_premium,
        });
        if (invoice?.invoice_url) {
          link = invoice.invoice_url;
          window.open(link, '_blank', 'noopener,noreferrer');
        } else {
          // The order is real and saved — throwing here would be a lie and would
          // tempt the customer into re-submitting a duplicate. Say plainly that
          // billing failed and send them somewhere they can still pay.
          failed = true;
        }
      }

      setInvoiceUrl(link);
      setInvoiceFailed(failed);

      // Arsip dokumen pengajuan (STNK + foto survey + laporan audit) —
      // berjalan setelah invoice agar window.open tetap dalam gesture pengguna.
      await archiveOrderDocuments(order.order_number ?? order.id);

      localStorage.removeItem('SUREPATH_CAR_WIZARD_PROGRESS');
      setIsSuccess(true);
      // No confetti over a purchase nobody was billed for.
      if (!failed) setShowBurst(true);
    } catch (e) {
      console.error('handlePaymentResult:', e);
      setSubmitError(orderErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  if (isSuccess) {
     const iconBg = isPendingApproval ? 'bg-amber-500' : isPayLater ? 'bg-amber-400' : 'bg-emerald-500';
     const burstTitle = isPendingApproval ? 'Pengajuan Terkirim!' : isPayLater ? 'Pesanan Dibuat!' : 'Pembayaran Berhasil!';
     const burstSub = isPendingApproval
       ? 'Pengajuan kamu sedang direview tim kami.'
       : isPayLater ? 'Selesaikan pembayaran lewat link tagihan.' : 'Polis kamu segera diproses. Terima kasih!';
     const statusLabel = isPendingApproval ? 'Menunggu Persetujuan' : isPayLater ? 'Menunggu Pembayaran' : 'Diproses';
     const statusBadgeCls = isPendingApproval ? 'bg-amber-50 text-amber-600 border-amber-200' : isPayLater ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-blue-50 text-blue-600 border-blue-200';
     return (
        <div className="bg-white min-h-screen pb-28 flex flex-col items-center justify-center p-8 text-center animate-fade-in">
           {showBurst && <SuccessBurst title={burstTitle} subtitle={burstSub} onDone={() => setShowBurst(false)} />}
           <div className={`w-24 h-24 ${iconBg} rounded-2xl flex items-center justify-center text-white shadow-2xl mb-8`}>
              {isPendingApproval ? <Clock size={56} strokeWidth={2.5}/> : isPayLater ? <Clock size={56} strokeWidth={2.5}/> : <ShieldCheck size={56} strokeWidth={2.5}/>}
           </div>

           <div className="space-y-4 mb-12">
              <h2 className="text-2xl font-bold text-gray-900">
                 Pesanan <span className={isPendingApproval || isPayLater ? "text-amber-500" : "text-emerald-500"}>{isPendingApproval ? "Diajukan" : isPayLater ? "Tersimpan" : "Diterima"}</span>
              </h2>
              <p className="text-sm text-gray-500 max-w-sm mx-auto leading-relaxed">
                 {isPendingApproval
                   ? "Pesanan diajukan untuk ditinjau oleh admin/tim asuransi. Halaman pembayaran akan terbuka setelah foto disetujui. Pantau status melalui email atau aplikasi."
                   : isPayLater
                   ? "Pesanan tersimpan. Selesaikan pembayaran di menu Pesanan Saya untuk mengaktifkan perlindungan."
                   : "Pesanan berhasil dikirim ke penanggung. Tim kami akan memproses polis Anda setelah pembayaran dikonfirmasi."}
              </p>
           </div>

           {isPendingApproval && (
              <div className="mx-5 rounded-2xl bg-amber-50 border border-amber-200 p-4 w-full max-w-sm mb-6 text-left space-y-2">
                 <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle size={16} className="text-amber-500 shrink-0"/>
                    <span className="text-xs font-black text-amber-700 uppercase tracking-widest">Perlu Persetujuan Foto</span>
                 </div>
                 <p className="text-xs text-amber-700/80 leading-relaxed">
                    Foto kendaraan kamu sedang dalam proses review manual. Setelah disetujui, kamu akan mendapat notifikasi dan dapat melanjutkan ke pembayaran.
                 </p>
              </div>
           )}

           <div className="mx-5 rounded-2xl bg-gray-50 border border-gray-100 p-4 w-full max-w-sm mb-10">
              <div className="flex justify-between py-2 border-b border-gray-100">
                 <span className="text-sm text-gray-500">No. Pesanan</span>
                 <span className="text-sm font-semibold text-gray-900 font-mono">{orderNumber ?? '—'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                 <span className="text-sm text-gray-500">Status</span>
                 <span className={`px-3 py-1 rounded-lg border text-xs font-semibold ${statusBadgeCls}`}>
                    {statusLabel}
                 </span>
              </div>
              <div className="flex justify-between py-2">
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center text-gray-500"><Car size={16}/></div>
                    <div className="text-left">
                       <p className="text-sm font-semibold text-gray-900">{vehicle.brand} {vehicle.model}</p>
                       <p className="text-xs text-gray-400">{vehicle.plate}</p>
                    </div>
                 </div>
                 {isPendingApproval ? <AlertTriangle size={18} className="text-amber-500"/> : isPayLater ? <AlertTriangle size={18} className="text-amber-500"/> : <CheckCircle2 size={18} className="text-emerald-500"/>}
              </div>
           </div>

           <div className="w-full max-w-sm space-y-4">
              {invoiceFailed && (
                 <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-2">
                    <p className="text-xs font-black uppercase tracking-widest text-amber-700 flex items-center gap-2">
                       <AlertTriangle size={14}/> Pesanan tersimpan, tagihan belum terbit
                    </p>
                    <p className="text-[0.7rem] text-amber-800 leading-relaxed">
                       Pesanan <span className="font-bold">{orderNumber}</span> sudah tercatat, tapi halaman pembayaran
                       gagal dibuat. <span className="font-bold">Polis kamu belum aktif sampai premi dibayar.</span>{' '}
                       Buka menu Polis untuk mencoba membayar lagi, atau hubungi tim SurePath dengan menyebut nomor pesanan di atas.
                    </p>
                 </div>
              )}
              {!docArchiveNote && (
                 <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 text-left">
                    <p className="text-xs font-black uppercase tracking-widest text-emerald-700 mb-1">
                       Dokumen Tersimpan
                    </p>
                    <p className="text-[0.7rem] text-emerald-800/80 leading-relaxed">
                       Foto STNK, foto survey, dan laporan hasil audit foto sudah terarsip pada dokumen pesanan{' '}
                       <span className="font-bold font-mono">{orderNumber}</span> dan dapat ditelusuri tim kami.
                    </p>
                 </div>
              )}
              {docArchiveNote && (
                 <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-2">
                    <p className="text-xs font-black uppercase tracking-widest text-amber-700 flex items-center gap-2">
                       <AlertTriangle size={14}/> Arsip dokumen parsial
                    </p>
                    <p className="text-[0.7rem] text-amber-800 leading-relaxed">{docArchiveNote}</p>
                 </div>
              )}
              {invoiceUrl && (
                 <a
                   href={invoiceUrl}
                   target="_blank"
                   rel="noopener noreferrer"
                   className="w-full h-12 rounded-xl bg-emerald-500 text-white font-semibold text-sm active:bg-emerald-600 transition-all flex items-center justify-center gap-3"
                 >
                   Buka Halaman Pembayaran <ExternalLink size={18}/>
                 </a>
              )}
              <button
                onClick={onComplete}
                className="w-full h-12 rounded-xl bg-gray-900 text-white font-semibold text-sm active:bg-gray-800 transition-all flex items-center justify-center gap-3"
              >
                Kembali ke Beranda <ArrowRight size={18}/>
              </button>
           </div>
        </div>
     );
  }

  return (
    <div className="bg-white min-h-screen pb-28">
       {/* HEADER SECTION */}
       <div className="bg-white px-5 pt-12 pb-4 border-b border-gray-100 flex items-center gap-3">
          <button onClick={step > 0 ? handleBack : onComplete} className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 active:bg-gray-200 transition-colors flex-shrink-0">
            <ChevronLeft size={20}/>
          </button>
          <h3 className="text-base font-semibold text-gray-900">{STEPS[step].label}</h3>
       </div>

       {/* STEP PROGRESS BAR — premium segmented track */}
       <div className="px-5 pt-3 pb-4">
         {/* Segmented pill track */}
         <div className="flex gap-1 mb-3">
           {STEPS.map((_s, i) => (
             <div
               key={i}
               className={`flex-1 h-1.5 rounded-full transition-all duration-500 ${
                 i < step
                   ? 'bg-gradient-to-r from-emerald-400 to-emerald-500'
                   : i === step
                   ? 'bg-emerald-500 shadow-[0_0_8px_rgba(0,193,106,0.5)]'
                   : 'bg-gray-100'
               }`}
             />
           ))}
         </div>
         {/* Step label + counter */}
         <div className="flex items-baseline justify-between">
           <span className="text-sm font-bold text-gray-900">{STEPS[step].label}</span>
           <span className="text-[0.6rem] font-bold text-gray-400 uppercase tracking-widest">Langkah {step + 1}/{STEPS.length}</span>
         </div>
       </div>

       {/* MAIN CONTENT AREA */}
       <div className="px-5 py-4">
          {renewalPrefill && step === 0 && (
            <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-3">
              <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
              <p className="text-xs text-ds-ink2 m-0">
                Perpanjangan polis <strong>{renewalPrefill.orderNumber}</strong>
                {renewalPrefill.productName ? ` · ${renewalPrefill.productName}` : ''} — data kendaraan dari polis sebelumnya sudah dimuat. Periksa dan lanjutkan.
              </p>
            </div>
          )}
          {step === 0 && (
            <div className="mb-4">
              <UnderwritingProfileCard value={uwProfile} onChange={setUwProfile} todayIso={new Date().toISOString().slice(0, 10)} />
            </div>
          )}
          {step === 0 && <StepVehicle vehicle={vehicle} setVehicle={setVehicle} entryMode={entryMode} setEntryMode={setEntryMode} handlePlateChange={handlePlateChange} formatInputCurrency={(val) => new Intl.NumberFormat('id-ID').format(parseInt(val || "0"))} loading={loading} setLoading={setLoading} loadingType={loadingType} setLoadingType={setLoadingType} setStnkResult={setStnkResult} />}
          {step === 1 && <StepCoverage coverage={coverage} setCoverage={setCoverage} premiumBreakdown={premiumBreakdown} maxDiscountPercent={premiumBreakdown?.maxDiscountPercent ?? 25} />}
          {step === 2 && <StepProviders sortBy={sortBy} setSortBy={setSortBy} sortedProviders={orderedProducts} assessments={assessments} prices={productPrices} loadError={productsLoadError} selectedProviderId={selectedProductId} setSelectedProviderId={setSelectedProductId} premiumBreakdown={premiumBreakdown} isAgentVerified={isAgentVerified} tierCoinRate={tierCoinRate} showProviderBreakdown={showProviderBreakdown} setShowProviderBreakdown={setShowProviderBreakdown} />}
          {step === 3 && <StepKYC kycData={kycData} setKycData={setKycData} loading={loading} setLoading={setLoading} loadingType={loadingType} setLoadingType={setLoadingType} verifiedFields={verifiedFields} setVerifiedFields={setVerifiedFields} />}
          {step === 4 && (
            <CoveragePeriodCard
              className="mb-4"
              startDate={policyStart}
              onStartDateChange={setPolicyStart}
              termYears={termYears}
              termChoices={termChoices}
              onTermYearsChange={setPolicyTermYears}
              lang={lang === Language.EN ? 'EN' : 'ID'}
            />
          )}
          {step === 4 && <StepPreSummary vehicle={vehicle} coverage={coverage} premiumBreakdown={premiumBreakdown} showBreakdown={showBreakdown} setShowBreakdown={setShowBreakdown} stnkResult={stnkResult} kycData={kycData} />}
          {step === 5 && <StepSurvey survey={survey} setSurvey={setSurvey} stnkResult={stnkResult} setStnkResult={setStnkResult} loading={loading} setLoading={setLoading} loadingType={loadingType} setLoadingType={setLoadingType} photoValidation={photoValidation} setPhotoValidation={setPhotoValidation} vehicle={vehicle} />}
          {step === 6 && <StepFinal vehicle={vehicle} stnkResult={stnkResult} coverage={coverage} survey={survey} premiumBreakdown={premiumBreakdown} handleFinalPayment={handleNext} setStep={setStep} lang={lang} />}
          {step === 7 && <StepPayment premiumBreakdown={premiumBreakdown} onPaymentSuccess={handlePaymentResult} loading={loading} />}

          {submitError && (
            <div className="mt-4 bg-rose-50 p-4 rounded-xl border border-rose-200 flex gap-3 items-center">
              <p className="text-xs text-rose-700 leading-relaxed">{submitError}</p>
            </div>
          )}
       </div>

       {/* FOOTER */}
       {step < 7 && (
         <div className="fixed bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-white border-t border-gray-100">
            <div className="flex items-center justify-between gap-4 mb-3">
               <div className="flex flex-col min-w-0">
                  <span className="text-xs text-gray-500">Premi Kamu</span>
                  <p className="text-base font-bold text-emerald-600 font-mono">
                     {premiumBreakdown ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(premiumBreakdown.totalPayable) : 'Rp 0'}
                  </p>
               </div>

               <div className="flex items-center gap-3">
                  {step > 0 && (
                     <button
                       onClick={handleBack}
                       aria-label="Kembali"
                       className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 active:bg-gray-200 transition-colors flex-shrink-0"
                     >
                        <ChevronLeft size={20} />
                     </button>
                  )}

                  <button
                     onClick={step === 6 ? handleCheckout : handleNext}
                     disabled={
                       (step === 0 && !isUwProfileComplete(uwProfile)) ||
                       (step === 2 && (!isAgentVerified || !selectedProduct || selectedEvaluation?.decision === 'DECLINE')) ||
                       // v2.26.0 — skor foto di bawah 80 (DITOLAK) memblokir:
                       // ganti foto yang bermasalah lalu nilai ulang.
                       (step === 5 && (survey.verdict === '' || survey.verdict === 'REJECTED' || (loading && loadingType === 'SURVEY')))
                     }
                     className="w-full h-12 rounded-xl bg-emerald-500 text-white font-semibold text-sm active:bg-emerald-600 transition-all disabled:opacity-40 flex items-center justify-center gap-2 px-6"
                  >
                     {step === 6 ? (
                        survey.verdict === 'CLEAN' && !needsUnderwriterReview
                          ? <>Lanjut ke Pembayaran <ArrowRight size={16}/></>
                          : <>Ajukan untuk Persetujuan <ArrowRight size={16}/></>
                     ) : (
                        <>Lanjut <ChevronRight size={16}/></>
                     )}
                  </button>
               </div>
            </div>
         </div>
       )}
    </div>
  );
};

export default CarInsuranceWizard;
