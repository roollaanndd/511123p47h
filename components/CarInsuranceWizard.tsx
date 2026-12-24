import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { InsuranceType, Language } from '../types';
import { DamageIssue, PhotoFlag } from '../services/geminiService';
import {
  createPolicyOrder,
  getMyAccountTrust,
  listPurchasableInsurerProducts,
  getVehicleMarketValue,
  type SpInsurerProduct,
} from '../services/supabaseService';
import { assessInsurerProduct, sortByEligibility, applyUwLoading } from '../services/purchaseEligibility';
import { combineTermBreakdowns } from '../services/policyTermPricing';
import { allowedTermYears, localTodayISO, policyEndISO, termSchedule } from '../supabase/functions/_shared/policyTerm';
import { formatIDR } from './car-wizard/WizardUI';
import CoveragePeriodCard from './shared/CoveragePeriodCard';
import { priceCustomerCarProduct, type CustomerCarPricing } from '../services/customerCarPricing';
import { buildPremiumLines, type PremiumLine } from '../services/premiumLines';
import { useMyTierCoinRate } from '../hooks/useMyTierCoinRate';
import type { UwEvaluation, UwInput } from '../supabase/functions/_shared/underwriting';
import {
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
import { createPaymentBill } from '../services/paymentService';
import { useOnlinePayment } from '../hooks/useOnlinePayment';
import { attachOrderDocuments } from '../services/orderDocuments';
import { consumeRenewalPrefill } from '../services/renewalHandoff';

import StepVehicle from './car-wizard/StepVehicle';
import VehicleUseFields from './car-wizard/VehicleUseFields';
import StepCoverage from './car-wizard/StepCoverage';
import StepProviders from './car-wizard/StepProviders';
import StepKYC from './car-wizard/StepKYC';
import StepPreSummary from './car-wizard/StepPreSummary';
import StepSurvey from './car-wizard/StepSurvey';
import StepFinal from './car-wizard/StepFinal';
import StepPayment from './car-wizard/StepPayment';
import OrderSubmitted from './car-wizard/OrderSubmitted';
import QuotationButton from './car-wizard/QuotationButton';
import WizardShell from './car-wizard/WizardShell';
import { CoverageFacts, PeriodFact, VehicleFacts } from './car-wizard/orderFacts';
import { Fact, Notice, Section } from './car-wizard/parts';
import { MIN_SURVEY_PHOTOS, useSurveyAnalysis } from './car-wizard/useSurveyAnalysis';
import PremiumLinesList from './shared/PremiumLinesList';
import SuccessBurst from './shared/SuccessBurst';

const STEPS = [
  { id: 'VEHICLE', label: 'Data mobil', title: 'Mobil apa yang dilindungi?', subtitle: 'Foto STNK supaya terisi sendiri, atau isi datanya di bawah.' },
  { id: 'COVERAGE', label: 'Perlindungan', title: 'Pilih perlindungan', subtitle: 'Totalnya di bagian bawah berubah mengikuti pilihan Anda.' },
  { id: 'PROVIDERS', label: 'Asuransi', title: 'Pilih asuransi', subtitle: 'Harga sudah termasuk semua biaya. Buka panah untuk melihat rinciannya.' },
  { id: 'KYC', label: 'Data diri', title: 'Polis atas nama siapa?', subtitle: 'Foto KTP supaya terisi sendiri, atau isi datanya di bawah.' },
  { id: 'PRESUMMARY', label: 'Biaya', title: 'Tanggal mulai dan biaya', subtitle: 'Pilih kapan perlindungan mulai, lalu periksa rincian biayanya.' },
  { id: 'SURVEY', label: 'Foto mobil', title: 'Foto kondisi mobil', subtitle: 'Asuransi perlu melihat keadaan mobil sebelum menerbitkan polis.' },
  { id: 'REVIEW', label: 'Periksa', title: 'Periksa lagi', subtitle: 'Pastikan semuanya benar. Pilih Ubah bila ada yang salah.' },
  { id: 'PAYMENT', label: 'Kirim', title: 'Kirim pengajuan', subtitle: 'Belum ada yang perlu dibayar sekarang.' },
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
  const tierCoinRate = useMyTierCoinRate(Boolean(currentUser?.id));
  const [loading, setLoading] = useState(false);
  const [loadingType, setLoadingType] = useState<'KTP' | 'STNK' | 'SURVEY' | null>(null);
  const [entryMode, setEntryMode] = useState<'DATABASE' | 'MANUAL'>('DATABASE');
  const [isSuccess, setIsSuccess] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const onlinePayment = useOnlinePayment();
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  // Set when the order saved but the payment invoice could not be created.
  // Before this existed the wizard celebrated anyway and the customer walked
  // away believing they had bought a policy they had never been billed for.
  const [invoiceFailed, setInvoiceFailed] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Server yang memutuskan akun mana yang boleh mengirim pesanan (_shared/trust.ts).
  // Di sini hanya diberitahukan lebih awal; memilih dan menghitung premi tetap terbuka.
  const [accountBlock, setAccountBlock] = useState<string | null>(null);
  useEffect(() => {
    if (!currentUser?.id) return;
    let cancelled = false;
    getMyAccountTrust()
      .then((trust) => { if (!cancelled && trust && !trust.canOrder) setAccountBlock(trust.reasons[0] ?? 'Akun belum terverifikasi.'); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentUser?.id]);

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
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsAttempt, setProductsAttempt] = useState(0);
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
        setDocArchiveNote(`Belum tersimpan: ${res.failed.join(', ')}. Tim kami menghubungi Anda bila diperlukan.`);
      }
    } catch (e) {
      console.warn('[CarInsuranceWizard] arsip dokumen gagal:', e);
      setDocArchiveNote('Foto dan dokumen belum tersimpan. Pesanan tetap tercatat, dan tim kami menghubungi Anda untuk memintanya lagi.');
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
    // Perpanjangan memakai data polis lama, bukan pembelian yang belum selesai.
    if (renewalPrefill) return;
    try {
      const saved = localStorage.getItem(WIZARD_PROGRESS_KEY);
      if (saved) {
        const draft = JSON.parse(saved);
        // Only restore if the draft is recent (< 7 days old)
        if (draft.savedAt && (Date.now() - draft.savedAt) < 7 * 24 * 60 * 60 * 1000) {
          if (draft.vehicle) setVehicle(draft.vehicle);
          if (draft.coverage) setCoverage(draft.coverage);
          if (draft.uwProfile) setUwProfile({ ...DEFAULT_UW_PROFILE, ...draft.uwProfile });
          if (typeof draft.step === 'number' && draft.step > 0) {
            // Paling jauh ke langkah pilih asuransi: asuransi, data diri dan
            // foto tidak disimpan, jadi langkah sesudahnya akan kosong.
            setStep(Math.min(draft.step, 2));
            setRestoredFromDraft(true);
          }
        } else {
          localStorage.removeItem(WIZARD_PROGRESS_KEY);
        }
      }
    } catch { /* ignore parse errors */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        uwProfile,
        step,
        savedAt: Date.now(),
      }));
    } catch { /* quota exceeded — non-blocking */ }
  }, [vehicle, coverage, uwProfile, step, restoredFromDraft]);

  // v2.19.1 — semua produk aktif dimuat tanpa saringan usia; kelayakan tiap
  // produk (batas usia + aturan underwriting) dinilai di bawah dan produk yang
  // tidak memenuhi syarat tetap tampil, terkunci, dengan alasannya.
  const hasPrice = vehicle.price > 0;
  useEffect(() => {
    if (!hasPrice) return;
    let cancelled = false;
    const coverageType = coverage.type === InsuranceType.COMPREHENSIVE ? 'COMPREHENSIVE' : 'TLO';
    setProductsLoadError(false);
    setProductsLoading(true);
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
      })
      .finally(() => { if (!cancelled) setProductsLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPrice, coverage.type, productsAttempt]);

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

  // v2.27.0 — rincian per baris (tidak digabung); jumlahnya = totalPayable.
  const linesFor = useCallback((
    calc: NonNullable<typeof ojkCalc>, priced: CustomerCarPricing, years: number,
  ): PremiumLine[] => buildPremiumLines({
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
    adminFee: priced.adminFee,
    stampDuty: priced.stampDuty,
    applicationFee: APPLICATION_FEE,
    deliveryFee: POLICY_DELIVERY_FEE,
    discountAmount: priced.discountAmount,
    discountRate: priced.discountRateApplied,
    termYears: years,
    // Nasabah membeli sendiri, jadi dasar potongannya kode promo, bukan komisi agen.
  }).lines.map((line) => (line.group === 'discount' ? { ...line, label: 'Diskon kode promo', note: coverage.promoCode || undefined } : line)),
  [vehicle.price, coverage]);

  // Harga tiap perluasan, supaya nasabah tahu tambahannya sebelum memilih.
  const extraPrices = useMemo(() => {
    if (!hasPrice) return null;
    const { flood, earthquake, riot, terrorism } = calcPremium(
      'CAR', coverage.type === InsuranceType.COMPREHENSIVE ? 'COMPREHENSIVE' : 'TLO', vehicle.price, (parseInt(vehicle.region) as Zone) || 3,
      { flood: true, earthquake: true, riot: true, terrorism: true, tplLimit: 0, paDriver: false, paPassengerSeats: 0 },
    ).addonsDetail;
    return { flood, earthquake, srcc: riot, terrorism };
  }, [hasPrice, coverage.type, vehicle.price, vehicle.region]);
  const tplPrice = useCallback((limit: number) => calcPremium(
    'CAR', 'COMPREHENSIVE', vehicle.price, 3,
    { flood: false, earthquake: false, riot: false, terrorism: false, tplLimit: limit, paDriver: false, paPassengerSeats: 0 },
  ).addonsDetail.tpl, [vehicle.price]);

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

    const premiumLines = linesFor(calc, priced, termYears);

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
  }, [vehicle.price, ojkCalc, termCalc, termYears, coverage, selectedProduct, selectedEvaluation?.loadingPct, linesFor]);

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
    // Penolakan aturan dari server sudah berupa kalimat untuk nasabah.
    return /^(Tidak memenuhi syarat underwriting|Kode promo|Kuota kode promo|Minimum pembelian|Masa pertanggungan|Kendaraan berusia)|Selesaikan verifikasi akun/.test(msg)
      ? msg
      : 'Pengajuan belum terkirim. Periksa koneksi internet, lalu coba lagi.';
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
  const needsReview = survey.verdict !== 'CLEAN' || needsUnderwriterReview;
  const handleCheckout = () => {
    if (!needsReview) {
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

  // Pesanan selalu dikirim; tautan bayar menyusul hanya bila server mengaktifkannya.
  const handleSubmitOrder = async () => {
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

      let link: string | null = null;
      let failed = false;
      if (onlinePayment) {
        const result = await createPaymentBill(order.id);
        if (result.ok === true) {
          link = result.bill.invoice_url;
          window.open(link, '_blank', 'noopener,noreferrer');
        } else {
          // Pesanan sudah tersimpan. Melempar di sini membuat nasabah mengirim
          // ulang pesanan yang sama; cukup katakan tautannya belum ada.
          failed = result.code !== 'PAYMENT_NOT_AVAILABLE';
        }
      }

      setInvoiceUrl(link);
      setInvoiceFailed(failed);

      // Arsip dokumen pengajuan (STNK + foto survey + laporan audit) —
      // berjalan setelah invoice agar window.open tetap dalam gesture pengguna.
      await archiveOrderDocuments(order.order_number ?? order.id);

      localStorage.removeItem('SUREPATH_CAR_WIZARD_PROGRESS');
      setIsSuccess(true);
      setShowBurst(true);
    } catch (e) {
      console.error('handlePaymentResult:', e);
      setSubmitError(orderErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const analysis = useSurveyAnalysis({ survey, setSurvey, stnkResult, vehicle, photoValidation, setLoading, setLoadingType });

  if (isSuccess) {
    return (
      <>
        {showBurst && <SuccessBurst title="Pengajuan terkirim" subtitle="Nomor pesanan sudah tercatat." onDone={() => setShowBurst(false)} />}
        <OrderSubmitted
          orderNumber={orderNumber}
          vehicle={vehicle}
          pendingApproval={isPendingApproval}
          invoiceUrl={invoiceUrl}
          invoiceFailed={invoiceFailed}
          documentNote={docArchiveNote}
          onDone={onComplete}
        />
      </>
    );
  }

  const photoCount = Object.keys(survey.photos).length;
  const analyzing = loading && loadingType === 'SURVEY';
  const goNext = { label: 'Lanjut', onClick: handleNext };
  // Satu tombol utama per langkah, dengan alasan bila belum bisa dipakai.
  const { hint = null, ...action }: { label: string; onClick: () => void; disabled?: boolean; loading?: boolean; hint?: string | null } = (() => {
    switch (step) {
      case 0:
        return isUwProfileComplete(uwProfile) ? goNext : {
          ...goNext, disabled: true,
          hint: uwProfile.isBrandNew && !uwProfile.bstkDate ? 'Isi tanggal serah terima mobil dulu.' : 'Isi nama perusahaan pembiayaan dulu.',
        };
      case 2:
        return selectedProduct && selectedEvaluation?.decision !== 'DECLINE' ? goNext : { ...goNext, disabled: true, hint: 'Pilih satu asuransi untuk lanjut.' };
      case 5:
        // v2.26.0 — nilai foto di bawah batas (REJECTED) memblokir: ganti foto
        // yang bermasalah lalu nilai lagi.
        if (analyzing) return { label: 'Menilai foto', onClick: () => {}, loading: true };
        if (survey.verdict === '') {
          return photoCount >= MIN_SURVEY_PHOTOS
            ? { label: 'Nilai foto', onClick: () => void analysis.run() }
            : { label: 'Nilai foto', onClick: () => {}, disabled: true, hint: `Tambahkan minimal ${MIN_SURVEY_PHOTOS} foto mobil dulu.` };
        }
        return survey.verdict === 'REJECTED' ? { ...goNext, disabled: true, hint: 'Ganti foto yang bermasalah dulu.' } : goNext;
      case 6:
        return needsReview ? { label: 'Kirim pengajuan', onClick: handleCheckout, loading } : { ...goNext, onClick: handleCheckout };
      case 7:
        return { label: onlinePayment ? 'Kirim dan lanjut bayar' : 'Kirim pengajuan', onClick: () => void handleSubmitOrder(), loading };
      default:
        return goNext;
    }
  })();

  const lines = premiumBreakdown?.premiumLines ?? [];
  const total = premiumBreakdown?.totalPayable ?? 0;
  const current = STEPS[step];
  const aside = step >= 6 ? (
    <Section title="Rincian biaya">
      <PremiumLinesList size="md" lines={lines} total={total} className="border-t border-ds-border" />
    </Section>
  ) : (
    <Section title="Pilihan Anda">
      <dl className="divide-y divide-ds-border">
        <VehicleFacts vehicle={vehicle} />
        {step >= 1 && <CoverageFacts coverage={coverage} insurerName={selectedProduct?.insurer_name} />}
        {step >= 4 && <Fact label="Pemegang polis">{kycData.name || 'Belum diisi'}</Fact>}
        {step >= 5 && <PeriodFact start={policyStart} end={policyEnd} />}
      </dl>
    </Section>
  );

  return (
    <WizardShell
      steps={STEPS.map((s) => s.label)}
      step={step}
      title={current.title}
      subtitle={step === 7 && onlinePayment ? 'Setelah dikirim, Anda dibawa ke halaman pembayaran resmi.' : current.subtitle}
      onBack={step > 0 ? handleBack : onComplete}
      total={hasPrice && premiumBreakdown ? {
        label: `${selectedProduct ? 'Total' : 'Perkiraan'} ${termYears > 1 ? `${termYears} tahun` : 'per tahun'}`,
        value: formatIDR(total),
      } : null}
      action={action}
      hint={hint}
      aside={aside}
    >
      {accountBlock && (step === 0 || step >= 6) && (
        <Notice tone="warn" title="Akun belum bisa mengirim pengajuan">
          {accountBlock} Anda tetap bisa memilih asuransi dan melihat harganya.
        </Notice>
      )}
      {step === 0 && (
        <>
          {renewalPrefill && (
            <Notice title={`Perpanjangan polis ${renewalPrefill.orderNumber}`}>
              Data mobil diambil dari polis sebelumnya. Periksa lagi, lalu lanjut.
            </Notice>
          )}
          <StepVehicle
            vehicle={vehicle}
            setVehicle={setVehicle}
            entryMode={entryMode}
            setEntryMode={setEntryMode}
            handlePlateChange={handlePlateChange}
            formatInputCurrency={(val) => new Intl.NumberFormat('id-ID').format(parseInt(val || '0'))}
            loading={loading}
            setLoading={setLoading}
            loadingType={loadingType}
            setLoadingType={setLoadingType}
            setStnkResult={setStnkResult}
            stnkPhoto={survey.stnk}
            onStnkPhoto={(stnk) => setSurvey((prev) => ({ ...prev, stnk }))}
          />
          <VehicleUseFields value={uwProfile} onChange={setUwProfile} todayIso={localTodayISO()} />
        </>
      )}
      {step === 1 && (
        <StepCoverage
          coverage={coverage}
          setCoverage={setCoverage}
          premiumBreakdown={premiumBreakdown}
          maxDiscountPercent={premiumBreakdown?.maxDiscountPercent ?? 25}
          extraPrices={extraPrices}
          tplPrice={tplPrice}
        />
      )}
      {step === 2 && (
        <StepProviders
          products={orderedProducts}
          assessments={assessments}
          prices={productPrices}
          linesFor={(p) => (ojkCalc && productPrices[p.id] ? linesFor(ojkCalc, productPrices[p.id], 1) : [])}
          loading={productsLoading}
          loadError={productsLoadError}
          onRetry={() => setProductsAttempt((n) => n + 1)}
          hasPrice={hasPrice}
          onEditVehicle={() => setStep(0)}
          selectedId={selectedProductId}
          onSelect={setSelectedProductId}
        />
      )}
      {step === 3 && <StepKYC kycData={kycData} setKycData={setKycData} loading={loading} setLoading={setLoading} loadingType={loadingType} setLoadingType={setLoadingType} />}
      {step === 4 && (
        <StepPreSummary
          lines={lines}
          total={total}
          termYears={termYears}
          period={(
            <CoveragePeriodCard
              startDate={policyStart}
              onStartDateChange={setPolicyStart}
              termYears={termYears}
              termChoices={termChoices}
              onTermYearsChange={setPolicyTermYears}
              lang={lang === Language.EN ? 'EN' : 'ID'}
            />
          )}
          quotation={<QuotationButton vehicle={vehicle} coverage={coverage} premiumBreakdown={premiumBreakdown} clientName={kycData.name || stnkResult.ownerName} />}
        />
      )}
      {step === 5 && (
        <StepSurvey
          survey={survey}
          setSurvey={setSurvey}
          setStnkResult={setStnkResult}
          loading={loading}
          setLoading={setLoading}
          loadingType={loadingType}
          setLoadingType={setLoadingType}
          photoValidation={photoValidation}
          setPhotoValidation={setPhotoValidation}
          vehicle={vehicle}
          analysisError={analysis.error}
          onPhotosChange={analysis.clearError}
          onAnalyze={() => void analysis.run()}
        />
      )}
      {step === 6 && (
        <StepFinal
          vehicle={vehicle}
          coverage={coverage}
          kycData={kycData}
          survey={survey}
          insurerName={selectedProduct?.insurer_name}
          policyStart={policyStart}
          policyEnd={policyEnd}
          lines={lines}
          total={total}
          needsReview={needsReview}
          onEdit={setStep}
        />
      )}
      {step === 7 && <StepPayment totalPayable={total} onlinePayment={onlinePayment} />}

      {submitError && step >= 6 && <Notice tone="error" title="Pengajuan belum terkirim">{submitError.replace(/^Pengajuan belum terkirim\. /, '')}</Notice>}
    </WizardShell>
  );
};

export default CarInsuranceWizard;
