import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronRight, CheckCircle2, Send, RefreshCw, FileCheck, User, Download, ClipboardList, FileText, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
import {
  saveQuote, addClient, listActiveInsurers, getActiveInsurerIdsForProduct, getActiveOjkRateSet,
  type SpClient, type SpQuote, type SpInsurer, type SpInsurerProduct
} from '../../services/supabaseService';
import { calculateInsurerQuotePricing, getInsurerQuoteDiscountCapPercent } from '../../services/agentQuotePricing';
import { assessInsurerProduct, applyUwLoading } from '../../services/purchaseEligibility';
import { listPurchasableInsurerProducts } from '../../services/supabaseService';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromAgentQuote } from '../../services/quotationSlipAdapter';
import {
  DEFAULT_PAYMENT_SELECTION,
  type QuotationPaymentSelection,
} from '../../services/quotationPayment';
import QuotationPaymentSelector from '../shared/QuotationPaymentSelector';
// v2.7.50 — pintu masuk STNK memakai kartu pindai yang sama dengan portal
// Nasabah (StnkScanCard) dan layanan OCR yang sama (stnk-ocr). Pipeline stub
// `extractSTNKAndRecommend` (aiGateway) dihapus: ia hanya mengirim 100 karakter
// pertama dataURL dan mengarang nilai pasar — bukan data.
import { StnkCaptureCard, StnkOcrNotice } from '../shared/StnkScanCard';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { useToast } from '../ui';
import { calcPremium as calcOjkPremium, getZone, getBaseRateByBand, getVehicleCategory, PROVINCES } from '../../services/ojkRates';
import VehicleUnderwritingWizard from './VehicleUnderwritingWizard';
import AgentOrderStatus from './AgentOrderStatus';
import LifeInsuranceWizard from './LifeInsuranceWizard';
import AgentPremiumCalculator, { type AgentCalculatorPrefill } from './AgentPremiumCalculator';
import StepFlowShell, { StepInfoDrawer, FlowCardSkeleton } from '../shared/StepFlowShell';
import AgStepHeader from './ui/AgStepHeader';
import { useFocusBar } from './ui/focusBar';
import { PremiumLinesList } from '../shared/PremiumLinesList';
import { buildPremiumLines } from '../../services/premiumLines';
import TravelInsuranceWizard from '../TravelInsuranceWizard';
import PAInsuranceWizard from '../PAInsuranceWizard';
import MPARInsuranceWizard from '../MPARInsuranceWizard';
import { ComingSoonPanel, ComingSoonPill, UpcomingProductsList, useProductAvailability } from '../shared/ProductComingSoon';
import { comingSoonNote, isProductComingSoon } from '../../services/productAvailability';
import {
  VEHICLE_BRANDS, getModelsForBrand, getMarketValue, getMarketValueForYear,
  MOTO_BRANDS, getModelsForMotoBrand, getMarketValueForMoto, getMarketValueForMotoYear,
} from '../../services/vehicleDatabase';
import { moduleIcon } from '../shared/ModuleIcon';
import { AgArt, type AgArtName } from './ui/art';
import type { AgTone } from './ui/kit';

export type AgentJourneyIntent = 'calculator' | 'quote' | 'buy';

interface Props {
  agentId: string;
  clients: SpClient[];
  lang: Language;
  onBack: () => void;
  agent?: any;
  quoteOnly?: boolean;
  /** Optional intent lane deep-link (calculator, quote, buy). */
  initialIntent?: AgentJourneyIntent | null;
  /** Optional product deep-link from Home "Jual sekarang" cards. */
  initialProduct?: 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR' | null;
  /** Optional client deep-link from CRM "Buat Penawaran untuk Klien Ini". */
  initialClientId?: string | null;
}

type ProductType = 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR';
// UX v1.50.0: product-first flow — pilih produk dulu, data klien belakangan
// (step 'client' pindah ke setelah 'inputs', dengan quick-add klien inline).
type Step = 'product' | 'insurer' | 'inputs' | 'client' | 'quote_summary' | 'summary' | 'success';
type QuoteTab = 'new' | 'orders';
type QuoteMode = 'penawaran' | 'beli' | null;

interface CarInputs { province: string; brand: string; model: string; year: number; price: number; coverage: 'COMPREHENSIVE' | 'TLO'; }

// Addon coverage options for quote builder
interface AddonState {
  flood: boolean;
  earthquake: boolean;
  riot: boolean;
  terrorism?: boolean;
  tplLimit: number; // 0 = none, else IDR amount
  paDriver: boolean;
  paPassengerSeats: number;
  authorizedWorkshop?: boolean;
}
interface TravelInputs { destination: string; startDate: string; endDate: string; adults: number; plan: 'PLATINUM' | 'GOLD'; }
interface PAInputs { category: 'GENERAL' | 'STUDENT'; plan: 'BASIC' | 'PREMIUM' | 'ELITE'; }
interface MPARInputs { category: 'ELECTRONIC' | 'GADGET'; itemName: string; price: number; period: 6 | 12; }

// managedId: id Icon Manager admin, gambar unggahan admin menggantikan ilustrasi.
const PRODUCT_MANAGED_ID: Record<ProductType, string> = { CAR: 'car_protection', MOTORCYCLE: 'moto_protection', TRAVEL: 'travel_safe', PA: 'personal_safety', MPAR: 'item_shield' };

const PRODUCTS: { type: ProductType; icon: React.ElementType; art: AgArtName; tone: AgTone; color: string; bgColor: string; enLabel: string; idLabel: string; enDesc: string; idDesc: string; ojk?: boolean }[] = [
  { type: 'CAR',        icon: moduleIcon('car_protection'), art: 'product-car', tone: 'forest',        color: 'text-slate-900 dark:text-white', bgColor: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',    enLabel: 'Auto (Roda 4)',       idLabel: 'Kendaraan Roda 4',     enDesc: 'OJK Regulated Full Underwriting', idDesc: 'Underwriting Penuh OJK', ojk: true },
  { type: 'MOTORCYCLE', icon: moduleIcon('car_protection'), art: 'product-motor', tone: 'sun',       color: 'text-slate-900 dark:text-white', bgColor: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',    enLabel: 'Motorcycle (Roda 2)', idLabel: 'Kendaraan Roda 2',     enDesc: 'OJK Regulated Full Underwriting', idDesc: 'Underwriting Penuh OJK', ojk: true },
  { type: 'TRAVEL',     icon: moduleIcon('travel_safe'), art: 'product-travel', tone: 'jade',      color: 'text-slate-900 dark:text-white', bgColor: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white', enLabel: 'Travel Insurance',    idLabel: 'Asuransi Perjalanan',  enDesc: 'Domestic & International',        idDesc: 'Domestik & Internasional' },
  { type: 'PA',         icon: moduleIcon('personal_safety'), art: 'product-pa', tone: 'clay',     color: 'text-slate-900 dark:text-white', bgColor: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',  enLabel: 'Personal Accident',   idLabel: 'Kecelakaan Diri',      enDesc: 'General & Student Plans',         idDesc: 'Umum & Pelajar' },
  { type: 'MPAR',       icon: moduleIcon('item_shield'), art: 'product-gadget', tone: 'plum', color: 'text-slate-900 dark:text-white', bgColor: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',   enLabel: 'Gadget / MPAR',       idLabel: 'Gadget / MPAR',        enDesc: 'Electronics & Gadgets',           idDesc: 'Elektronik & Gadget' },
];

const calcPremium = (product: ProductType, inputs: any, addonState?: AddonState): number => {
  if (product === 'CAR' || product === 'MOTORCYCLE') {
    const zone = getZone(inputs.province ?? '');
    // Use OJK calc with addons if provided
    if (addonState) {
      const breakdown = calcOjkPremium(
        product === 'MOTORCYCLE' ? 'MOTORCYCLE' : 'CAR',
        inputs.coverage, inputs.price ?? 0, zone,
        {
          flood: addonState.flood,
          earthquake: addonState.earthquake,
          riot: addonState.riot,
          tplLimit: addonState.tplLimit,
          paDriver: addonState.paDriver,
          paPassengerSeats: addonState.paPassengerSeats,
        }
      );
      return breakdown.total;
    }
    // Fallback: base rate only
    const rate = getBaseRateByBand(
      product === 'MOTORCYCLE' ? 'MOTORCYCLE' : 'CAR',
      inputs.coverage, zone, getVehicleCategory(inputs.price ?? 0), 'MID',
    );
    return Math.round((inputs.price ?? 0) * rate);
  }
  if (product === 'TRAVEL') {
    const start = new Date(inputs.startDate ?? Date.now());
    const end = new Date(inputs.endDate ?? Date.now());
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
    return Math.round((inputs.adults ?? 1) * days * 50000);
  }
  if (product === 'PA') {
    const map: Record<string, number> = { BASIC: 200000, PREMIUM: 500000, ELITE: 1200000 };
    return map[inputs.plan ?? 'BASIC'] ?? 200000;
  }
  if (product === 'MPAR') {
    return Math.round((inputs.price ?? 0) * 0.04 * ((inputs.period ?? 12) / 12));
  }
  return 0;
};

const AgentQuoteBuilder: React.FC<Props> = ({
  agentId, clients, lang, onBack, agent, initialIntent = null, initialProduct = null, initialClientId = null,
}) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  // Admin can mark Travel / PA / Gadget / Life "Segera hadir" (Ops Console).
  const { config: productAvailability } = useProductAvailability();
  const isSoon = (code: string | null | undefined) => isProductComingSoon(productAvailability, code);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
  }, []);

  // All hooks must come before any conditional return (Rules of Hooks)
  const [quoteTab, setQuoteTab] = useState<QuoteTab>('new');
  const [journeyIntent, setJourneyIntent] = useState<AgentJourneyIntent>(
    initialIntent ?? (initialProduct ? 'quote' : 'quote')
  );
  const [vehicleWizardType, setVehicleWizardType] = useState<'CAR' | 'MOTORCYCLE' | null>(
    initialIntent === 'buy' && (initialProduct === 'CAR' || initialProduct === 'MOTORCYCLE')
      ? initialProduct
      : null,
  );
  const [activeProduct, setActiveProduct] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('product');
  // Unified customer input — no 3-tab split between existing/new/one-time clients.
  const [localClients, setLocalClients] = useState<SpClient[]>(clients);
  const initialMatchedClient = useMemo(
    () => clients.find(c => c.id === initialClientId) ?? null,
    [clients, initialClientId],
  );
  const [selectedClientId, setSelectedClientId] = useState<string>(initialClientId ?? '');
  const [customerName, setCustomerName] = useState<string>(initialMatchedClient?.name ?? '');
  const [customerPhone, setCustomerPhone] = useState<string>(initialMatchedClient?.phone ?? '');
  const [createdClientId, setCreatedClientId] = useState<string>('');
  const [addingClient, setAddingClient] = useState(false);
  const [product, setProduct] = useState<ProductType | null>(initialProduct ?? null);
  const [quoteMode, setQuoteMode] = useState<QuoteMode>(initialProduct ? 'penawaran' : null);
  const [discountRate, setDiscountRate] = useState(0); // percent, capped by the selected insurer's allowance
  const [insurerOptions, setInsurerOptions] = useState<SpInsurer[]>([]);
  const [selectedInsurerId, setSelectedInsurerId] = useState('');
  const [selectedInsurerProduct, setSelectedInsurerProduct] = useState<SpInsurerProduct | null>(null);
  const [loadingInsurers, setLoadingInsurers] = useState(false);
  const [loadingInsurerProduct, setLoadingInsurerProduct] = useState(false);
  const [insurerLoadError, setInsurerLoadError] = useState('');
  const [convertQuoteToPurchase, setConvertQuoteToPurchase] = useState(false);
  const [paymentSelection, setPaymentSelection] = useState<QuotationPaymentSelection>(DEFAULT_PAYMENT_SELECTION);

  // v2.7.50 — STNK OCR memakai layanan yang sama dengan portal Nasabah.
  // Hasilnya otomatis mengisi brand/model/tahun/harga di form langkah ini.
  const [stnkScanning, setStnkScanning] = useState(false);
  const [stnkOcrResult, setStnkOcrResult] = useState<StnkOcrResult | null>(null);

  // v2.7.50 — STNK dipindai dengan layanan yang sama dengan portal Nasabah
  // (stnk-ocr edge + validasi per-field). Data yang terbaca mengisi form di
  // bawah kartu; field yang gagal validasi ditandai StnkOcrNotice supaya mitra
  // tahu apa yang harus dicek sebelum menawarkan.
  const handleStnkPick = (file: File) => {
    setStnkScanning(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await extractStnkOcr(reader.result as string);
        setStnkOcrResult(result);
        if (result.ok || result.status === 'PARTIAL') {
          const matchedBrand = result.brand && VEHICLE_BRANDS.includes(result.brand) ? result.brand : '';
          const modelList = product === 'MOTORCYCLE'
            ? (matchedBrand ? getModelsForMotoBrand(matchedBrand) : [])
            : (matchedBrand ? getModelsForBrand(matchedBrand) : []);
          const matchedModel = matchedBrand
            ? (modelList.find(m => result.model && m.toUpperCase() === result.model.toUpperCase()) ?? result.model)
            : result.model;
          const yearInt = result.year ?? new Date().getFullYear();
          const price = matchedBrand && matchedModel
            ? (product === 'MOTORCYCLE'
                ? getMarketValueForMotoYear(matchedBrand, matchedModel, yearInt)
                : getMarketValueForYear(matchedBrand, matchedModel, yearInt))
            : null;
          setCarInputs(v => ({
            ...v,
            brand: matchedBrand || result.brand || v.brand,
            model: matchedModel || result.model || v.model,
            year: yearInt || v.year,
            price: price ?? v.price,
          }));
          toast.success(t(
            `STNK read: ${result.brand ?? '-'} ${result.model ?? ''} ${yearInt}. Vehicle data filled automatically.`,
            `STNK terbaca: ${result.brand ?? '-'} ${result.model ?? ''} ${yearInt}. Data kendaraan terisi otomatis.`,
          ));
        } else {
          toast.error(t(
            'The STNK could not be read. Fill the vehicle data manually below.',
            'STNK tidak terbaca. Isi data kendaraan secara manual di bawah.',
          ));
        }
      } catch {
        toast.error(t('Failed to scan the STNK. Please try again.', 'Gagal memindai STNK. Coba lagi ya.'));
      } finally {
        setStnkScanning(false);
      }
    };
    reader.onerror = () => {
      setStnkScanning(false);
      toast.error(t('Could not read the file.', 'Gagal membaca berkas.'));
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => { setLocalClients(clients); }, [clients]);

  // Insurer-first Quick Quote: show only active partners with an active product
  // for this vehicle type. Official insurer assets come from sp_insurers.logo_url.
  useEffect(() => {
    if (step !== 'insurer' || quoteMode !== 'penawaran' || (product !== 'CAR' && product !== 'MOTORCYCLE')) return;
    let cancelled = false;
    setLoadingInsurers(true);
    setInsurerLoadError('');
    setInsurerOptions([]);
    Promise.all([listActiveInsurers(), getActiveInsurerIdsForProduct(product)])
      .then(([insurers, supportedProductInsurerIds]) => {
        if (cancelled) return;
        const activeInsurers = insurers ?? [];
        const activeIds = new Set(activeInsurers.map(insurer => insurer.id));
        const supportedIds = new Set((supportedProductInsurerIds ?? []).filter(id => activeIds.has(id)));
        const options = activeInsurers.filter(insurer => supportedIds.has(insurer.id));
        setInsurerOptions(options);
        setSelectedInsurerId(current => current && !supportedIds.has(current) ? '' : current);
        if (options.length === 0) setInsurerLoadError(t('No active insurer product is configured for this vehicle type yet.', 'Belum ada produk asuransi aktif yang dikonfigurasi untuk jenis kendaraan ini.'));
      })
      .catch(error => {
        console.error('Unable to load insurers for quick quote:', error);
        if (!cancelled) setInsurerLoadError(t('Insurer list could not be loaded. Please try again.', 'Daftar perusahaan asuransi gagal dimuat. Silakan coba lagi.'));
      })
      .finally(() => { if (!cancelled) setLoadingInsurers(false); });
    return () => { cancelled = true; };
  }, [step, quoteMode, product]);

  useEffect(() => {
    if (!selectedInsurerProduct) {
      setDiscountRate(0);
      return;
    }
    const cap = getInsurerQuoteDiscountCapPercent(selectedInsurerProduct);
    setDiscountRate(current => Math.min(current, cap));
  }, [selectedInsurerProduct]);

  const [carInputs, setCarInputs] = useState<CarInputs>({ province: '', brand: '', model: '', year: new Date().getFullYear(), price: 0, coverage: 'COMPREHENSIVE' });
  const [addons, setAddons] = useState<AddonState>({ flood: false, earthquake: false, riot: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0 });
  const [travelInputs, setTravelInputs] = useState<TravelInputs>({ destination: '', startDate: '', endDate: '', adults: 1, plan: 'GOLD' });
  const [paInputs, setPAInputs] = useState<PAInputs>({ category: 'GENERAL', plan: 'BASIC' });
  const [mparInputs, setMPARInputs] = useState<MPARInputs>({ category: 'GADGET', itemName: '', price: 0, period: 12 });

  // Re-check the chosen insurer against product, coverage and maximum vehicle age.
  useEffect(() => {
    if (step !== 'quote_summary' || quoteMode !== 'penawaran' || (product !== 'CAR' && product !== 'MOTORCYCLE') || !selectedInsurerId) {
      setSelectedInsurerProduct(null);
      return;
    }
    let cancelled = false;
    setLoadingInsurerProduct(true);
    setSelectedInsurerProduct(null);
    // v2.20.0 — produk diambil tanpa saring usia; kelayakan (batas usia lama +
    // aturan underwriting binder) dinilai di quoteUw di bawah, sama seperti
    // wizard pembelian, supaya agen melihat alasan bila tidak memenuhi syarat.
    listPurchasableInsurerProducts(product, carInputs.coverage)
      .then(products => {
        if (cancelled) return;
        setSelectedInsurerProduct(products.find(row => row.insurer_id === selectedInsurerId) ?? null);
      })
      .catch(error => {
        console.error('Unable to verify selected insurer product:', error);
        if (!cancelled) setSelectedInsurerProduct(null);
      })
      .finally(() => { if (!cancelled) setLoadingInsurerProduct(false); });
    return () => { cancelled = true; };
  }, [step, quoteMode, product, selectedInsurerId, carInputs.coverage]);


  // Rentang harga pasar ±5% — rumus yang sama dengan StepVehicle Nasabah,
  // supaya nasabah dan mitra melihat angka yang sama untuk kendaraan yang sama.
  // (Di sini setelah carInputs dideklarasikan — IIFE dieksekusi saat render.)
  const marketPriceRange = (() => {
    if (!carInputs.brand || !carInputs.model) return null;
    const base = product === 'MOTORCYCLE'
      ? getMarketValueForMotoYear(carInputs.brand, carInputs.model, carInputs.year)
      : getMarketValueForYear(carInputs.brand, carInputs.model, carInputs.year);
    if (!base) return null;
    return { min: Math.round(base * 0.95), max: Math.round(base * 1.05) };
  })();

  const [saving, setSaving] = useState(false);
  const [printingQuote, setPrintingQuote] = useState(false);
  const [savedQuote, setSavedQuote] = useState<SpQuote | null>(null);
  const [draftRestoredForAgent, setDraftRestoredForAgent] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const draftStorageKey = 'surepath:agent-quote-draft:' + agentId;

  // Resume the last non-sensitive draft for this signed-in agent. Customer
  // names and phone numbers are intentionally excluded from browser storage.
  useEffect(() => {
    if (!agentId) { setDraftRestoredForAgent(null); return; }
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (raw && !initialProduct) {
        const draft = JSON.parse(raw);
        if (draft && draft.version === 1 && draft.agentId === agentId) {
          if (draft.step && draft.step !== 'success') setStep(draft.step as Step);
          if (draft.product) setProduct(draft.product as ProductType);
          if (draft.quoteMode) setQuoteMode(draft.quoteMode as QuoteMode);
          if (draft.selectedClientId && !initialClientId) {
            setSelectedClientId(draft.selectedClientId);
            const matched = clients.find(c => c.id === draft.selectedClientId);
            if (matched) {
              setCustomerName(matched.name ?? '');
              setCustomerPhone(matched.phone ?? '');
            }
          }
          if (draft.carInputs) setCarInputs(draft.carInputs);
          if (draft.addons) setAddons(draft.addons);
          if (draft.travelInputs) setTravelInputs(draft.travelInputs);
          if (draft.paInputs) setPAInputs(draft.paInputs);
          if (draft.mparInputs) setMPARInputs(draft.mparInputs);
          setDraftSavedAt(draft.updatedAt ?? null);
        }
      }
      if (initialIntent) {
        setJourneyIntent(initialIntent);
        setQuoteTab('new');
      }
      if (initialProduct) {
        if (initialIntent === 'buy' && (initialProduct === 'CAR' || initialProduct === 'MOTORCYCLE')) {
          setProduct(initialProduct);
          setJourneyIntent('buy');
          setQuoteMode('beli');
          setConvertQuoteToPurchase(false);
          setVehicleWizardType(initialProduct);
        } else {
          setProduct(initialProduct);
          setJourneyIntent('quote');
          setQuoteMode('penawaran');
          setStep(initialProduct === 'CAR' || initialProduct === 'MOTORCYCLE' ? 'insurer' : 'inputs');
        }
      }
      if (initialClientId) {
        setSelectedClientId(initialClientId);
        const matched = clients.find(c => c.id === initialClientId);
        if (matched) {
          setCustomerName(matched.name ?? '');
          setCustomerPhone(matched.phone ?? '');
        }
      }
    } catch (error) {
      console.warn('Could not restore agent quote draft:', error);
    } finally {
      setDraftRestoredForAgent(agentId);
    }
  }, [agentId, draftStorageKey, initialIntent, initialProduct, initialClientId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!agentId || draftRestoredForAgent !== agentId) return;
    try {
      if (step === 'success') {
        window.sessionStorage.removeItem(draftStorageKey);
        setDraftSavedAt(null);
        return;
      }
      if (!product && step === 'product') {
        window.sessionStorage.removeItem(draftStorageKey);
        setDraftSavedAt(null);
        return;
      }
      const updatedAt = new Date().toISOString();
      window.sessionStorage.setItem(draftStorageKey, JSON.stringify({
        version: 1,
        agentId,
        step,
        product,
        quoteMode,
        selectedClientId,
        carInputs,
        addons,
        travelInputs,
        paInputs,
        mparInputs,
        updatedAt,
      }));
      setDraftSavedAt(updatedAt);
    } catch (error) {
      // Private browsing / storage quota must never block quote creation.
      console.warn('Could not save agent quote draft:', error);
    }
  }, [draftRestoredForAgent, agentId, draftStorageKey, step, product, quoteMode, selectedClientId, carInputs, addons, travelInputs, paInputs, mparInputs]);

  const handleCalculatorToQuote = (prefill: AgentCalculatorPrefill) => {
    setProduct(prefill.vehicleType);
    setCarInputs({
      province: prefill.province,
      brand: prefill.brand,
      model: prefill.model,
      year: prefill.year,
      price: prefill.price,
      coverage: prefill.coverage,
    });
    setAddons(prefill.addons);
    setQuoteMode('penawaran');
    setSelectedInsurerId('');
    setSelectedInsurerProduct(null);
    setSavedQuote(null);
    setJourneyIntent('quote');
    setStep('insurer');
  };

  const handleCalculatorToPurchase = (prefill: AgentCalculatorPrefill) => {
    setProduct(prefill.vehicleType);
    setCarInputs({
      province: prefill.province,
      brand: prefill.brand,
      model: prefill.model,
      year: prefill.year,
      price: prefill.price,
      coverage: prefill.coverage,
    });
    setAddons(prefill.addons);
    setQuoteMode('beli');
    setConvertQuoteToPurchase(true);
    setVehicleWizardType(prefill.vehicleType);
  };

  const handleSelectInsurerQuickQuote = (insurer: SpInsurer) => {
    if (!insurer.logo_url) return;
    setSelectedInsurerId(insurer.id);
    setSelectedInsurerProduct(null);
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      setStep('inputs');
    }, reduceMotion ? 0 : 160);
  };

  const suggestedClients = useMemo(() => {
    const q = (customerName || customerPhone).trim().toLowerCase();
    const list = !q
      ? localClients
      : localClients.filter(c => c.name.toLowerCase().includes(q) || (c.phone ?? '').includes(q));
    return list.slice(0, 6);
  }, [localClients, customerName, customerPhone]);

  const clientName = customerName;
  const clientPhone = customerPhone;
  const selectedInsurer = insurerOptions.find(insurer => insurer.id === selectedInsurerId) ?? null;

  const clientId = selectedClientId || createdClientId || undefined;

  // Judul dan tombol mundur ada di bar atas aplikasi. Wizard pembelian mengisi
  // bar itu sendiri; alur produk lain masih memakai kepalanya sendiri.
  const openedToBuy = initialIntent === 'buy' && (initialProduct === 'CAR' || initialProduct === 'MOTORCYCLE');
  const quoting = quoteTab === 'new' && journeyIntent === 'quote' && step !== 'product';
  const flowTitle: Record<Step, string> = {
    product: t('New quote', 'Buat penawaran'),
    insurer: t('Choose an insurer', 'Pilih asuransi'),
    inputs: product === 'CAR' || product === 'MOTORCYCLE' ? t('Vehicle details', 'Data kendaraan') : t('Coverage details', 'Detail perlindungan'),
    client: t('Who is it for?', 'Untuk siapa?'),
    quote_summary: t('Quote ready', 'Penawaran siap'),
    summary: t('Quote ready', 'Penawaran siap'),
    success: t('Quote saved', 'Penawaran tersimpan'),
  };
  const laneTitle = quoteTab === 'orders' ? t('My orders', 'Order saya')
    : journeyIntent === 'calculator' ? t('Premium calculator', 'Kalkulator premi')
    : journeyIntent === 'buy' ? t('Buy a policy', 'Beli polis')
    : flowTitle.product;
  const inBar = useFocusBar(vehicleWizardType || activeProduct ? null : {
    title: quoting ? flowTitle[step] : laneTitle,
    eyebrow: quoting ? t('New quote', 'Buat penawaran') : undefined,
    onBack: quoting ? () => handleQuoteBack() : undefined,
  });

  // Route OJK products to full underwriting wizard
  if (vehicleWizardType) {
    return (
      <VehicleUnderwritingWizard
        agentId={agentId}
        agent={agent}
        clients={localClients}
        lang={lang}
        initialVehicleType={vehicleWizardType}
        initialQuote={convertQuoteToPurchase ? {
          clientId,
          clientName,
          clientPhone,
          province: carInputs.province,
          brand: carInputs.brand,
          model: carInputs.model,
          year: carInputs.year,
          price: carInputs.price,
          coverage: carInputs.coverage,
          addons,
          discountRate: discountRate / 100,
          // v2.7.50 — hasil pindai STNK ikut dibawa supaya mitra tidak perlu
          // memindai ulang atau mengetik ulang plat/rangka/mesin di wizard.
          plate: stnkOcrResult?.plate ?? '',
          chassis: stnkOcrResult?.vin ?? '',
          engine: stnkOcrResult?.engineNo ?? '',
          color: stnkOcrResult?.color ?? '',
          // v2.35.0 — asuransi yang dipilih di Penawaran langsung terpilih di
          // wizard bila masih tersedia dan memenuhi syarat underwriting.
          insurerId: selectedInsurerId || undefined,
          insurerProductId: selectedInsurerProduct?.id,
        } : undefined}
        nested={!openedToBuy || convertQuoteToPurchase}
        onBack={() => setVehicleWizardType(null)}
        onDone={onBack}
        onOrderCreated={() => { setVehicleWizardType(null); setQuoteTab('orders'); }}
      />
    );
  }

  // A product marked "Segera hadir" stops here: no estimate, no quote to share.
  if (product && isSoon(product) && step !== 'product') {
    return (
      <ComingSoonPanel
        code={product as 'TRAVEL' | 'PA' | 'MPAR'}
        note={comingSoonNote(productAvailability, product)}
        onBack={() => { setStep('product'); setProduct(null); setQuoteMode(null); }}
      />
    );
  }

  // Route direct purchases for non-vehicle products to their dedicated purchase flows.
  if (activeProduct === 'buy_TRAVEL') {
    return <TravelInsuranceWizard currentUser={agent} lang={lang} onComplete={() => { setActiveProduct(null); setStep('product'); }} />;
  }
  if (activeProduct === 'buy_PA') {
    return <PAInsuranceWizard currentUser={agent} lang={lang} onComplete={() => { setActiveProduct(null); setStep('product'); }} />;
  }
  if (activeProduct === 'buy_MPAR') {
    return <MPARInsuranceWizard currentUser={agent} lang={lang} onComplete={() => { setActiveProduct(null); setStep('product'); }} />;
  }

  // Route life insurance to life wizard
  if (activeProduct === 'life') {
    return (
      <LifeInsuranceWizard
        agentId={agentId}
        agent={agent}
        lang={lang}
        onBack={() => setActiveProduct(null)}
      />
    );
  }

  const currentInputs = (): any => {
    if (product === 'CAR' || product === 'MOTORCYCLE') return carInputs;
    if (product === 'TRAVEL') return travelInputs;
    if (product === 'PA') return paInputs;
    if (product === 'MPAR') return mparInputs;
    return {};
  };

  const isVehicleQuickQuote = quoteMode === 'penawaran' && (product === 'CAR' || product === 'MOTORCYCLE');
  // v2.20.0 — penawaran cepat memakai aturan underwriting yang sama dengan
  // pembelian. Data yang belum ditanyakan di penawaran diasumsikan: mobil
  // penumpang, pemakaian pribadi, bukan mobil baru/listrik/sport. Asumsi ini
  // ditulis di layar; pembelian tetap menilai ulang dengan data lengkap.
  const quoteUw = isVehicleQuickQuote && selectedInsurerProduct && carInputs.brand && carInputs.price > 0
    ? assessInsurerProduct(selectedInsurerProduct, {
        make: carInputs.brand,
        year: carInputs.year,
        sumInsured: carInputs.price,
        vehicleClass: 'PASSENGER',
        useCategory: 'PRIVATE',
        isBrandNew: false,
        isEv: false,
        isSportCar: false,
        paPassengerSeats: addons.paPassengerSeats,
      })
    : null;
  const quoteDeclined = quoteUw?.decision === 'DECLINE';
  const vehiclePremiumBreakdown = isVehicleQuickQuote && carInputs.province && carInputs.price > 0
    ? applyUwLoading(calcOjkPremium(product === 'MOTORCYCLE' ? 'MOTORCYCLE' : 'CAR', carInputs.coverage, carInputs.price, getZone(carInputs.province), {
        flood: addons.flood, earthquake: addons.earthquake, riot: addons.riot,
        tplLimit: addons.tplLimit, paDriver: addons.paDriver, paPassengerSeats: addons.paPassengerSeats,
      }), quoteUw?.loadingPct ?? 0)
    : null;
  const insurerQuotePricing = vehiclePremiumBreakdown && selectedInsurerProduct && !quoteDeclined
    ? calculateInsurerQuotePricing(vehiclePremiumBreakdown, selectedInsurerProduct, discountRate)
    : null;
  const discountCapPercent = selectedInsurerProduct ? getInsurerQuoteDiscountCapPercent(selectedInsurerProduct) : 0;
  const basePremium = isVehicleQuickQuote
    ? (insurerQuotePricing?.grossPremium ?? 0)
    : (product ? calcPremium(product, currentInputs(), (product === 'CAR' || product === 'MOTORCYCLE') ? addons : undefined) : 0);
  const discountAmount = isVehicleQuickQuote
    ? (insurerQuotePricing?.discountAmount ?? 0)
    : Math.round(basePremium * Math.min(15, Math.max(0, discountRate)) / 100);
  const premium = isVehicleQuickQuote
    ? (insurerQuotePricing?.totalPremium ?? 0)
    : Math.max(0, basePremium - discountAmount);

  const canProceedClient = customerName.trim().length > 0;

  // Lanjut dari step client → ringkasan. Jika nama + HP belum tersimpan di CRM,
  // otomatis simpan ke sp_clients tanpa memisahkan flow klien lama/baru.
  const proceedAfterClient = () => {
    if ((product === 'CAR' || product === 'MOTORCYCLE') && quoteMode === 'penawaran') {
      setStep('quote_summary');
    } else {
      setStep('summary');
    }
  };

  const handleClientNext = async () => {
    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();
    if (!selectedClientId && !createdClientId && trimmedName && trimmedPhone) {
      const normalize = (s: string) => s.replace(/\D/g, '');
      const existing = localClients.find(c => normalize(c.phone ?? '') === normalize(trimmedPhone));
      if (existing) {
        setSelectedClientId(existing.id);
      } else {
        setAddingClient(true);
        const c = await addClient({
          agent_id: agentId,
          name: trimmedName,
          phone: trimmedPhone,
          status: 'PROSPECT',
        });
        setAddingClient(false);
        if (c) {
          setLocalClients(prev => [c, ...prev]);
          setCreatedClientId(c.id);
          toast.success(t('Client saved to your CRM', 'Nasabah otomatis tersimpan di CRM Anda'));
        }
      }
    }
    proceedAfterClient();
  };
  const canProceedInputs = (): boolean => {
    if (product === 'CAR' || product === 'MOTORCYCLE') return !!carInputs.province && !!carInputs.brand && !!carInputs.model && carInputs.price > 0;
    if (product === 'TRAVEL') return !!travelInputs.destination && !!travelInputs.startDate && !!travelInputs.endDate;
    if (product === 'PA') return true;
    if (product === 'MPAR') return !!mparInputs.itemName && mparInputs.price > 0;
    return false;
  };

  const buildWAText = () => {
    const lines: string[] = [
      `*SUREPATH — Penawaran Asuransi*`,
      `━━━━━━━━━━━━━━━━━━━━━━━━`,
      `Nama: ${clientName || 'Calon nasabah'}`,
      ``,
      `*Produk:* ${product}`,
    ];

    // Add product-specific details
    if (product === 'CAR' || product === 'MOTORCYCLE') {
      lines.push(`*Kendaraan:* ${carInputs.brand} ${carInputs.model} (${carInputs.year})`);
      lines.push(`*Coverage:* ${carInputs.coverage}`);
      lines.push(`*Nilai Pertanggungan:* ${formatIDR(carInputs.price)}`);
      if (addons.flood) lines.push(`✓ Perluasan Banjir`);
      if (addons.earthquake) lines.push(`✓ Perluasan Gempa`);
      if (addons.riot) lines.push(`✓ Perluasan Huru-Hara`);
      if (addons.tplLimit > 0) lines.push(`✓ TPL: ${formatIDR(addons.tplLimit)}`);
      if (addons.paDriver) lines.push(`✓ PA Pengemudi`);
      if (addons.paPassengerSeats > 0) lines.push(`✓ PA Penumpang: ${addons.paPassengerSeats} kursi`);
    } else if (product === 'PA') {
      lines.push(`*Kategori:* ${paInputs.category}`);
      lines.push(`*Plan:* ${paInputs.plan}`);
    } else if (product === 'TRAVEL') {
      lines.push(`*Tujuan:* ${travelInputs.destination}`);
      lines.push(`*Peserta:* ${travelInputs.adults} dewasa`);
      lines.push(`*Periode:* ${travelInputs.startDate} - ${travelInputs.endDate}`);
    } else if (product === 'MPAR') {
      lines.push(`*Barang:* ${mparInputs.itemName}`);
      lines.push(`*Nilai:* ${formatIDR(mparInputs.price)}`);
      lines.push(`*Periode:* ${mparInputs.period} bulan`);
    }

    lines.push(``);
    lines.push(`*PREMI: ${formatIDR(premium)}/tahun*`);
    lines.push(``);
    lines.push(`Penawaran berlaku 30 hari.`);
    lines.push(`Hubungi agen SurePath untuk konfirmasi.`);
    lines.push(``);
    lines.push(`_SurePath — Your Path to Protection_`);
    lines.push(`myinsurepath.com`);

    return encodeURIComponent(lines.join('\n'));
  };

  const handleSaveQuote = async () => {
    if (!product) return;
    if (isVehicleQuickQuote && (!selectedInsurerProduct || !selectedInsurer?.logo_url || !insurerQuotePricing)) {
      toast.error(t('Select an eligible insurer with an official logo before saving this quotation.', 'Pilih perusahaan asuransi yang memenuhi syarat dan memiliki logo resmi sebelum menyimpan penawaran.'));
      return;
    }
    setSaving(true);
    const activeRateSet = isVehicleQuickQuote ? await getActiveOjkRateSet() : null;
    const q = await saveQuote({
      agent_id: agentId,
      client_id: clientId,
      client_name: clientName.trim(),
      product_type: product,
      status: 'DRAFT',
      premium_estimate: premium,
      quote_data: {
        ...currentInputs(),
        ...(product === 'CAR' || product === 'MOTORCYCLE' ? { addons } : {}),
        customer_phone: clientPhone,
        insurer: selectedInsurer ? { id: selectedInsurer.id, code: selectedInsurer.code, name: selectedInsurer.name, logo_url: selectedInsurer.logo_url ?? null } : null,
        insurer_product: selectedInsurerProduct ? {
          id: selectedInsurerProduct.id,
          insurer_id: selectedInsurerProduct.insurer_id,
          product_type: selectedInsurerProduct.product_type,
          vehicle_coverage: selectedInsurerProduct.vehicle_coverage,
          max_vehicle_age_years: selectedInsurerProduct.max_vehicle_age_years ?? null,
          base_commission_rate: selectedInsurerProduct.base_commission_rate,
          max_discount_rate: selectedInsurerProduct.max_discount_rate,
          policy_cost: selectedInsurerProduct.policy_cost,
          stamp_duty: selectedInsurerProduct.stamp_duty,
        } : null,
        pricing_snapshot: vehiclePremiumBreakdown && insurerQuotePricing ? {
          source: 'OJK rate engine + active insurer product configuration',
          rate_set: activeRateSet ? { id: activeRateSet.id, version: activeRateSet.version, source_reference: activeRateSet.source_reference, effective_date: activeRateSet.effective_date } : { version: 'compiled-default', source_reference: 'SEOJK No. 6/SEOJK.05/2017' },
          zone: vehiclePremiumBreakdown.zone,
          category: vehiclePremiumBreakdown.category,
          rate: vehiclePremiumBreakdown.rate,
          base_premium: vehiclePremiumBreakdown.basePremium,
          addon_premium: vehiclePremiumBreakdown.addonPremium,
          addon_details: vehiclePremiumBreakdown.addonsDetail,
          admin_fee: vehiclePremiumBreakdown.adminFee,
          tariff_stamp_duty: vehiclePremiumBreakdown.stampDuty,
          insurer_policy_cost: insurerQuotePricing.policyCost,
          insurer_stamp_duty: insurerQuotePricing.insurerStampDuty,
          gross_premium: insurerQuotePricing.grossPremium,
          discount_rate: insurerQuotePricing.discountRate,
          discount_amount: insurerQuotePricing.discountAmount,
          total_premium: insurerQuotePricing.totalPremium,
          calculated_at: new Date().toISOString(),
        } : null,
        discount_rate: isVehicleQuickQuote ? (insurerQuotePricing?.discountRate ?? 0) : discountRate / 100,
        discount_amount: discountAmount,
        base_premium: basePremium,
      },
    });
    setSaving(false);
    if (q) {
      setSavedQuote(q);
      toast.success(t('Quote saved!', 'Penawaran tersimpan!'));
    } else {
      toast.error(t('Failed to save the quote. Please check your connection and try again.',
              'Gagal menyimpan penawaran. Periksa koneksi dan coba lagi.'));
    }
  };

  const handlePrintQuote = async () => {
    if (!product) return;
    if (isVehicleQuickQuote && (!selectedInsurerProduct || !selectedInsurer?.logo_url || !insurerQuotePricing || !vehiclePremiumBreakdown)) {
      toast.error(t('An eligible insurer product and its official logo are required before PDF generation.', 'Produk asuransi yang memenuhi syarat dan logo resminya wajib tersedia sebelum membuat PDF.'));
      return;
    }
    setPrintingQuote(true);
    try {
      // Build rows based on product type
      let quoteRows: Array<{ label: string; amount: number }> = [];
      let vehicleBrand = 'N/A';
      let vehicleModel = '';
      let vehicleYear = new Date().getFullYear();
      let vehiclePrice = 0;
      let coverageType: 'COMPREHENSIVE' | 'TLO' = 'COMPREHENSIVE';

      if (product === 'CAR' || product === 'MOTORCYCLE') {
        const zone = getZone(carInputs.province);
        const breakdown = vehiclePremiumBreakdown ?? calcOjkPremium(product === 'MOTORCYCLE' ? 'MOTORCYCLE' : 'CAR', carInputs.coverage, carInputs.price, zone, {
          flood: addons.flood, earthquake: addons.earthquake, riot: addons.riot,
          tplLimit: addons.tplLimit, paDriver: addons.paDriver, paPassengerSeats: addons.paPassengerSeats,
        });
        quoteRows = [
          { label: 'Premi Dasar', amount: breakdown.basePremium - (vehiclePremiumBreakdown?.loadingAmount ?? 0) },
          ...((vehiclePremiumBreakdown?.loadingAmount ?? 0) > 0
            ? [{ label: `Loading Usia Kendaraan +${vehiclePremiumBreakdown?.loadingPct}%`, amount: vehiclePremiumBreakdown?.loadingAmount ?? 0 }]
            : []),
          ...(breakdown.addonsDetail.flood > 0      ? [{ label: 'Perluasan Banjir',     amount: breakdown.addonsDetail.flood }]      : []),
          ...(breakdown.addonsDetail.earthquake > 0 ? [{ label: 'Perluasan Gempa Bumi', amount: breakdown.addonsDetail.earthquake }] : []),
          ...(breakdown.addonsDetail.riot > 0       ? [{ label: 'Perluasan Huru-Hara',  amount: breakdown.addonsDetail.riot }]       : []),
          ...(breakdown.addonsDetail.tpl > 0        ? [{ label: 'TPL',                  amount: breakdown.addonsDetail.tpl }]        : []),
          ...(breakdown.addonsDetail.paDriver > 0   ? [{ label: 'PA Pengemudi',         amount: breakdown.addonsDetail.paDriver }]   : []),
          ...(breakdown.addonsDetail.paPassenger > 0? [{ label: 'PA Penumpang',         amount: breakdown.addonsDetail.paPassenger }]: []),
          // v2.20.0 — biaya polis & materai produk asuransi menggantikan
          // bawaan OJK (sama dengan saat polis dibeli), jadi hanya satu baris.
          { label: 'Biaya Polis', amount: insurerQuotePricing ? insurerQuotePricing.policyCost : breakdown.adminFee },
          { label: 'Materai', amount: insurerQuotePricing ? insurerQuotePricing.insurerStampDuty : breakdown.stampDuty },
        ];
        vehicleBrand = carInputs.brand;
        vehicleModel = carInputs.model;
        vehicleYear = carInputs.year;
        vehiclePrice = carInputs.price;
        coverageType = carInputs.coverage;
      } else {
        // PA, TRAVEL, MPAR — simple premium
        quoteRows = [{ label: `Premi ${product}`, amount: premium }];
        vehicleBrand = product;
        vehicleModel = product === 'PA' ? `Plan: ${paInputs.plan}` : product === 'TRAVEL' ? `${travelInputs.adults} adult(s)` : mparInputs.itemName;
        vehicleYear = new Date().getFullYear();
        vehiclePrice = premium;
      }

      const quoteNumber = `QS/SP/${new Date().getFullYear()}/${['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][new Date().getMonth()]}/${Math.floor(Math.random() * 9000 + 1000)}`;
      await publishAndDownloadQuotation(fromAgentQuote({
        quoteNumber,
        validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        clientName: clientName || t('Prospective customer', 'Calon nasabah'),
        clientPhone,
        agentName: agent?.name ?? 'Mitra SurePath',
        agentCode: agent?.agent_code ?? '',
        agentPhone: agent?.phone ?? agent?.whatsapp ?? '',
        product,
        vehicleBrand,
        vehicleModel,
        vehicleYear,
        vehiclePrice,
        coverageType,
        zone: product === 'CAR' || product === 'MOTORCYCLE' ? getZone(carInputs.province) : 3,
        ojkRate: product === 'CAR' || product === 'MOTORCYCLE' ? (vehiclePremiumBreakdown?.rate ?? 0) : 0,
        rateBand: 'MID',
        providerName: isVehicleQuickQuote ? (selectedInsurer?.name ?? '') : 'Penanggung belum dipilih',
        insurerLogoUrl: isVehicleQuickQuote ? (selectedInsurer?.logo_url ?? undefined) : undefined,
        brandMode: isVehicleQuickQuote ? 'INSURER' : 'SUREPATH',
        rows: quoteRows,
        discountAmount,
        totalPremium: premium,
        payment: paymentSelection,
      }), { sourceApp: 'AGENT', totalPremiumNumeric: premium });
      toast.success(t('Quotation slip generated!', 'Slip penawaran berhasil dibuat!'));
    } catch (e: any) {
      console.error('Print quote error:', e);
      toast.error(t('Failed to generate PDF: ', 'Gagal membuat PDF: ') + (e?.message ?? ''));
    } finally {
      setPrintingQuote(false);
    }
  };

  const vehicleQuoteSteps: Step[] = ['product', 'insurer', 'inputs', 'client', 'quote_summary'];
  const otherQuoteSteps: Step[] = ['product', 'inputs', 'summary'];
  const activeSteps: Step[] = isVehicleQuickQuote || product === 'CAR' || product === 'MOTORCYCLE'
    ? vehicleQuoteSteps
    : otherQuoteSteps;
  const activeStepLabels = activeSteps === vehicleQuoteSteps
    ? [t('Product', 'Produk'), t('Insurer', 'Asuransi'), t('Vehicle', 'Kendaraan'), t('Client', 'Nasabah'), t('Quote', 'Penawaran')]
    : [t('Product', 'Produk'), t('Details', 'Detail'), t('Quote', 'Penawaran')];
  const shellStepIdx = Math.max(0, activeSteps.indexOf(step));

  const quoteStepMeta: Record<Step, { title: string; subtitle: string; nextLabel?: string; canNext?: boolean; onNext?: () => void }> = {
    product: {
      title: t('Choose Product for Quotation', 'Pilih Produk untuk Penawaran'),
      subtitle: t('Pick a product for a PDF or WhatsApp quote.', 'Pilih produk untuk penawaran PDF atau WhatsApp.'),
    },
    insurer: {
      title: t('Select Insurance Partner', 'Pilih Perusahaan Asuransi'),
      subtitle: t('Tap an insurer to continue.', 'Ketuk satu asuransi untuk lanjut.'),
      nextLabel: t('Vehicle Details', 'Data Kendaraan'),
      canNext: Boolean(selectedInsurerId && selectedInsurer?.logo_url),
      onNext: () => setStep('inputs'),
    },
    inputs: {
      title: (product === 'CAR' || product === 'MOTORCYCLE')
        ? t('Vehicle & Sum Insured', 'Data Kendaraan & Harga')
        : t('Coverage Details', 'Detail Perlindungan'),
      subtitle: (product === 'CAR' || product === 'MOTORCYCLE')
        ? t('Scan the STNK, or type the details.', 'Pindai STNK, atau isi datanya sendiri.')
        : t('Fill key parameters for instant quotation estimate.', 'Lengkapi parameter untuk estimasi penawaran.'),
      nextLabel: (product === 'CAR' || product === 'MOTORCYCLE') ? t('Customer Info', 'Data Nasabah') : t('View Quote', 'Lihat Penawaran'),
      canNext: canProceedInputs(),
      onNext: () => setStep((product === 'CAR' || product === 'MOTORCYCLE') ? 'client' : 'summary'),
    },
    client: {
      title: t('Who Is This Quote For?', 'Penawaran Ini Untuk Siapa?'),
      subtitle: t('Type a name and phone, or pick a client. New clients are saved automatically.', 'Ketik nama dan HP, atau pilih dari daftar klien. Nasabah baru tersimpan otomatis.'),
      nextLabel: t('Review & Export', 'Lihat Penawaran'),
      canNext: canProceedClient && !addingClient,
      onNext: handleClientNext,
    },
    quote_summary: {
      title: t('Vehicle Quotation Summary', 'Ringkasan Penawaran Kendaraan'),
      subtitle: t('Adjust coverage, extensions, or discount, then share it or buy.', 'Atur jaminan, perluasan, atau diskon, lalu kirim atau lanjut beli.'),
    },
    summary: {
      title: t('Quotation Summary', 'Ringkasan Penawaran'),
      subtitle: t('Review estimate, apply discount, and share or continue to purchase.', 'Tinjau estimasi, atur diskon, lalu bagikan atau lanjut pembelian.'),
    },
    success: {
      title: t('Quote Saved', 'Penawaran Tersimpan'),
      subtitle: '',
    },
  };

  const handleQuoteBack = () => {
    if (step === 'product') {
      onBack();
    } else if (step === 'insurer') {
      setStep('product');
      setQuoteMode(null);
    } else if (step === 'inputs') {
      setStep(isVehicleQuickQuote ? 'insurer' : 'product');
      if (!isVehicleQuickQuote) setQuoteMode(null);
    } else if (step === 'client') {
      setStep('inputs');
    } else if (step === 'quote_summary' || step === 'summary') {
      setStep(isVehicleQuickQuote ? 'client' : 'inputs');
    }
  };

  const handleQuoteStepSelect = (idx: number) => {
    const target = activeSteps[idx];
    if (target) setStep(target);
  };

  const inputClass = "w-full bg-white dark:bg-ds-card border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500/60 transition-all";
  const labelClass = "block text-2xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1";

  const liveEstPremium = (() => {
    if (step === 'product' || step === 'insurer') return undefined;
    if (product === 'CAR' || product === 'MOTORCYCLE') {
      if (premium > 0) return formatIDR(premium);
      if (vehiclePremiumBreakdown) return formatIDR(vehiclePremiumBreakdown.total);
      return undefined;
    }
    return premium > 0 ? formatIDR(premium) : undefined;
  })();

  const activeQuoteMeta = quoteStepMeta[step];

  return (
    <div className="sp-agent-quote bg-gray-50 dark:bg-ds-dk-bg min-h-screen px-3 sm:px-4 pt-3 pb-24 max-w-2xl mx-auto space-y-3 font-sora">
      {/* Top 3-Lane Intent Switcher + Compact Orders Pill */}
      {!quoting && (
      <div className="flex items-center gap-2">
        <div role="tablist" aria-label={t('Choose journey', 'Pilih alur kerja')} className="ag-segbar min-w-0 flex-1">
          {([
            { id: 'calculator', label: t('Calculator', 'Kalkulator') },
            { id: 'quote', label: t('Quote', 'Penawaran') },
            { id: 'buy', label: t('Buy Policy', 'Beli Polis') },
          ] as const).map(lane => {
            const active = quoteTab === 'new' && journeyIntent === lane.id;
            return (
              <button
                key={lane.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setQuoteTab('new');
                  setJourneyIntent(lane.id);
                  if (lane.id === 'quote' && !product) {
                    setStep('product');
                  }
                }}
                className="ag-segbar__item ag-press"
              >
                {active && <motion.span layoutId="ag-quote-lane" className="ag-segbar__thumb" transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }} aria-hidden="true" />}
                <span className="relative truncate">{lane.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setQuoteTab(quoteTab === 'orders' ? 'new' : 'orders')}
          aria-pressed={quoteTab === 'orders'}
          aria-label={t('My orders', 'Order saya')}
          className="ag-iconbtn ag-press shrink-0"
          data-on={quoteTab === 'orders' || undefined}
        >
          <ClipboardList size={18} aria-hidden="true" />
        </button>
      </div>
      )}

      {draftSavedAt && quoteTab === 'new' && journeyIntent === 'quote' && step !== 'product' && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-2xs font-semibold text-brand-700 dark:border-white/10 dark:bg-white/5 dark:text-brand-300" role="status">
          <CheckCircle2 size={13} />
          <span>{t('Draft saved automatically for this session.', 'Draf tersimpan otomatis untuk sesi ini.')}</span>
        </div>
      )}

      {/* ─── ORDERS VIEW ─── */}
      {quoteTab === 'orders' && (
        <AgentOrderStatus agentId={agentId} lang={lang} />
      )}

      {/* ─── LANE 1: KALKULATOR PREMI (1-SCREEN INSTANT ESTIMATE) ─── */}
      {quoteTab === 'new' && journeyIntent === 'calculator' && (
        <AgentPremiumCalculator
          lang={lang}
          onStartQuote={handleCalculatorToQuote}
          onStartPurchase={handleCalculatorToPurchase}
        />
      )}

      {/* ─── LANE 3: BELI POLIS (1-SCREEN DIRECT PURCHASE LAUNCHER) ─── */}
      {quoteTab === 'new' && journeyIntent === 'buy' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3 shadow-xs">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-50 dark:bg-brand-500/15 border border-brand-200 dark:border-brand-500/30 px-2.5 py-0.5 text-2xs font-black uppercase tracking-wider text-brand-700 dark:text-brand-300">
              {t('Direct Policy Purchase', 'Beli Polis Langsung')}
            </span>
            <h2 className="text-base font-black text-slate-900 dark:text-white mt-1">
              {t('Select a product to start full underwriting', 'Pilih produk untuk langsung ajukan polis')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Vehicle-first 5-step flow: specs & premium → insurer → AI survey → client → pay.', 'Alur 5 langkah cepat: kendaraan & premi → asuransi → foto AI → nasabah → bayar.')}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {PRODUCTS.map(p => {
              return (
                <motion.button
                  key={p.type}
                  type="button"
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => {
                    setQuoteMode('beli');
                    setConvertQuoteToPurchase(false);
                    if (p.type === 'CAR' || p.type === 'MOTORCYCLE') {
                      setVehicleWizardType(p.type);
                    } else if (p.type === 'TRAVEL') {
                      setActiveProduct('buy_TRAVEL');
                    } else if (p.type === 'PA') {
                      setActiveProduct('buy_PA');
                    } else if (p.type === 'MPAR') {
                      setActiveProduct('buy_MPAR');
                    }
                  }}
                  className="p-3.5 rounded-[20px] border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-brand-500 hover:bg-white dark:hover:bg-white/5 text-left transition-all"
                >
                  <span className="ag-qb-art mb-2" data-tone={p.tone}>
                    <AgArt name={p.art} width={48} managedId={PRODUCT_MANAGED_ID[p.type]} />
                  </span>
                  <p className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                    {lang === Language.EN ? p.enLabel : p.idLabel}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {lang === Language.EN ? p.enDesc : p.idDesc}
                  </p>
                  {isSoon(p.type) && <ComingSoonPill className="mt-1.5" />}
                </motion.button>
              );
            })}
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              onClick={() => { setProduct(null); setActiveProduct('life'); }}
              className="p-3.5 rounded-[20px] border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] hover:border-brand-500 hover:bg-white dark:hover:bg-white/5 text-left transition-all"
            >
              <span className="ag-qb-art mb-2" data-tone="leaf">
                <AgArt name="product-life" width={48} managedId="family_health" />
              </span>
              <p className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                {lang === Language.EN ? 'Life Insurance' : 'Asuransi Jiwa'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {lang === Language.EN ? 'Term, Whole Life & Unit Link' : 'Jiwa, Seumur Hidup & Unit Link'}
              </p>
              {isSoon('LIFE') && <ComingSoonPill className="mt-1.5" />}
            </motion.button>
          </div>
          <UpcomingProductsList config={productAvailability} title={t('Coming soon', 'Produk lain segera hadir')} className="pt-1" />
        </div>
      )}

      {/* ─── LANE 2: BUAT PENAWARAN (SINGLE-SCREEN STEPPER) ─── */}
      {quoteTab === 'new' && journeyIntent === 'quote' && (
        <StepFlowShell
          intentLabel={t('Quick Quote', 'Buat Penawaran')}
          intentTone="emerald"
          title={activeQuoteMeta.title}
          header={(
            <AgStepHeader
              title={activeQuoteMeta.title}
              steps={activeStepLabels}
              current={shellStepIdx}
              onBack={handleQuoteBack}
              onStepSelect={handleQuoteStepSelect}
              note={activeQuoteMeta.subtitle}
              inBar={inBar}
              en={lang === Language.EN}
            />
          )}
          steps={activeStepLabels}
          currentStep={shellStepIdx}
          onBack={handleQuoteBack}
          onStepSelect={handleQuoteStepSelect}
          onNext={activeQuoteMeta.onNext}
          nextLabel={activeQuoteMeta.nextLabel}
          nextDisabled={activeQuoteMeta.canNext === false}
          nextLoading={step === 'client' && addingClient}
          hideFooter={step === 'product' || step === 'quote_summary' || step === 'summary'}
          livePremiumLabel={t('Est. premium', 'Est. premi')}
          livePremiumValue={liveEstPremium}
          livePremiumSub={selectedInsurer?.name ?? product ?? undefined}
          lang={lang === Language.EN ? 'EN' : 'ID'}
        >
          {/* ─── STEP 1: SELECT PRODUCT ─── */}
          {step === 'product' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PRODUCTS.map(p => {
                const active = product === p.type;
                return (
                  <motion.button
                    key={p.type}
                    type="button"
                    whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                    onClick={() => {
                      setProduct(p.type);
                      setActiveProduct(null);
                      setConvertQuoteToPurchase(false);
                      setQuoteMode('penawaran');
                      setSavedQuote(null);
                      if (p.type === 'CAR' || p.type === 'MOTORCYCLE') {
                        setSelectedInsurerId('');
                        setSelectedInsurerProduct(null);
                        setStep('insurer');
                      } else {
                        setStep('inputs');
                      }
                    }}
                    className={`p-3.5 rounded-[20px] border text-left transition-all ${
                      active
                        ? 'border-2 border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 hover:border-brand-300'
                    }`}
                  >
                    <span className="ag-qb-art mb-2" data-tone={p.tone}>
                      <AgArt name={p.art} width={48} managedId={PRODUCT_MANAGED_ID[p.type]} />
                    </span>
                    <p className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                      {lang === Language.EN ? p.enLabel : p.idLabel}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {lang === Language.EN ? p.enDesc : p.idDesc}
                    </p>
                    {isSoon(p.type) && <ComingSoonPill className="mt-1.5" />}
                    {p.ojk && (
                      <span className="mt-1.5 inline-block text-[10px] font-black uppercase tracking-wider bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 px-2 py-0.5 rounded-full">OJK</span>
                    )}
                  </motion.button>
                );
              })}
              {/* v2.50.0: sama dengan jalur Beli Polis, Asuransi Jiwa dan produk
                  lain yang segera hadir juga tampil di Buat Penawaran. */}
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                onClick={() => { setProduct(null); setActiveProduct('life'); }}
                className="p-3.5 rounded-[20px] border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 hover:border-brand-300 text-left transition-all"
              >
                <span className="ag-qb-art mb-2" data-tone="leaf">
                  <AgArt name="product-life" width={48} managedId="family_health" />
                </span>
                <p className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                  {lang === Language.EN ? 'Life Insurance' : 'Asuransi Jiwa'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {lang === Language.EN ? 'Term, Whole Life & Unit Link' : 'Jiwa, Seumur Hidup & Unit Link'}
                </p>
                {isSoon('LIFE') && <ComingSoonPill className="mt-1.5" />}
              </motion.button>
            </div>
          )}
          {step === 'product' && (
            <UpcomingProductsList config={productAvailability} title={t('Coming soon', 'Produk lain segera hadir')} className="pt-3" />
          )}

          {/* ─── STEP 2: INSURER SELECTION (1-Tap Auto-Advance + Shimmer Skeleton) ─── */}
          {step === 'insurer' && (product === 'CAR' || product === 'MOTORCYCLE') && (
            <div className="space-y-2.5">
              {loadingInsurers && (
                <div className="space-y-2">
                  <p className="text-2xs font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-1.5">
                    <Sparkles size={13} className="animate-pulse" />
                    {t('Loading active insurer partners…', 'Memuat mitra perusahaan asuransi aktif…')}
                  </p>
                  <FlowCardSkeleton count={4} columns={2} />
                </div>
              )}
              {!loadingInsurers && insurerLoadError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">{insurerLoadError}</div>
              )}
              {!loadingInsurers && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {insurerOptions.map(insurer => {
                    const selected = selectedInsurerId === insurer.id;
                    const hasOfficialLogo = !!insurer.logo_url;
                    const bullets = Array.isArray(insurer.highlight_bullets)
                      ? insurer.highlight_bullets.map(b => String(b || '').trim()).filter(Boolean).slice(0, 2)
                      : [];
                    return (
                      <motion.button
                        key={insurer.id}
                        type="button"
                        disabled={!hasOfficialLogo}
                        whileTap={reduceMotion || !hasOfficialLogo ? undefined : { scale: 0.97 }}
                        onClick={() => handleSelectInsurerQuickQuote(insurer)}
                        className={`flex flex-col gap-3 rounded-2xl border p-4 text-left transition-[border-color,box-shadow,background-color] duration-200 ${
                          selected
                            ? 'border-brand-700 bg-white dark:bg-ds-card ring-2 ring-brand-700/20 shadow-[0_8px_20px_-14px_rgba(28,28,28,0.18)]'
                            : 'border-neutral-200 dark:border-white/10 bg-white dark:bg-ds-card2 shadow-[0_4px_12px_-10px_rgba(28,28,28,0.10)]'
                        } ${!hasOfficialLogo ? 'opacity-60 cursor-not-allowed' : 'hover:border-neutral-300 dark:hover:border-white/25 hover:shadow-[0_8px_20px_-14px_rgba(28,28,28,0.16)]'}`}
                      >
                        <div className="flex items-start gap-3 w-full">
                          <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-neutral-50 p-1.5">
                            {hasOfficialLogo ? (
                              <img src={insurer.logo_url} alt={insurer.name + ' official logo'} className="max-h-full max-w-full object-contain" />
                            ) : (
                              <FileText size={18} className="text-neutral-300" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-neutral-900 dark:text-white truncate">{insurer.name}</span>
                              {insurer.featured && (
                                <span className="shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-2xs font-semibold text-brand-700 dark:text-emerald-300">
                                  {t('Featured', 'Unggulan')}
                                </span>
                              )}
                            </span>
                            {insurer.description ? (
                              <span className="block text-xs text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2 leading-relaxed">
                                {insurer.description}
                              </span>
                            ) : (
                              <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                                {hasOfficialLogo ? t('Tap to continue →', 'Pilih untuk lanjut →') : t('Logo missing', 'Logo belum siap')}
                              </span>
                            )}
                          </span>
                          {selected && <CheckCircle2 size={18} className="text-brand-700 dark:text-emerald-400 shrink-0 mt-0.5" />}
                        </div>
                        {bullets.length > 0 && (
                          <div className="w-full pt-2.5 border-t border-neutral-100 dark:border-white/10 space-y-1">
                            {bullets.map((b, idx) => (
                              <span key={idx} className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                                <CheckCircle2 size={12} className="text-brand-700 dark:text-emerald-400 shrink-0" />
                                <span className="truncate">{b}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 3: PRODUCT INPUTS ─── */}
          {step === 'inputs' && (
            <div className="space-y-3">
              {/* STNK OCR collapsed into 1-line drawer so vehicle form stays in 1 screen */}
              {(product === 'CAR' || product === 'MOTORCYCLE') && (
                <StepInfoDrawer
                  title={stnkScanning ? t('Scanning STNK…', 'Memindai STNK…') : t('Scan STNK (Optional Auto-Fill)', 'Pindai STNK (Isi Otomatis Opsional)')}
                  summary={t('AI reads brand, model & year from STNK photo', 'AI baca merek, model & tahun dari foto STNK')}
                >
                  <div className="pt-1 space-y-2">
                    <StnkCaptureCard
                      onPick={handleStnkPick}
                      scanning={stnkScanning}
                      heading={{
                        title: t('Scan the STNK', 'Pindai STNK'),
                        subtitle: t('The AI reads the registration and fills the vehicle data below.', 'AI membaca STNK dan mengisi data kendaraan di bawah otomatis.'),
                      }}
                    />
                    <StnkOcrNotice result={stnkOcrResult} />
                  </div>
                </StepInfoDrawer>
              )}

              {/* CAR / MOTORCYCLE — compact 2-column grid */}
              {(product === 'CAR' || product === 'MOTORCYCLE') && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={labelClass}>{t('Registration Province', 'Provinsi Plat')} *</label>
                      <select value={carInputs.province} onChange={e => setCarInputs(v => ({ ...v, province: e.target.value }))} className={inputClass}>
                        <option value="">{t('Select province', 'Pilih provinsi')}</option>
                        {PROVINCES.map(province => <option key={province} value={province}>{province}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>{t('Coverage', 'Jaminan')}</label>
                      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
                        {(['COMPREHENSIVE', 'TLO'] as const).map(cov => (
                          <button
                            key={cov}
                            type="button"
                            onClick={() => setCarInputs(v => ({ ...v, coverage: cov }))}
                            className={`py-1.5 rounded-lg text-2xs font-black transition-all ${
                              carInputs.coverage === cov ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {cov === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>{t('Brand', 'Merek')} *</label>
                      <select
                        value={carInputs.brand}
                        onChange={e => setCarInputs(v => ({ ...v, brand: e.target.value, model: '', price: 0 }))}
                        className={inputClass}
                      >
                        <option value="">— Pilih Merek —</option>
                        {(product === 'CAR' ? VEHICLE_BRANDS : MOTO_BRANDS).map(b => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>{t('Model', 'Model')} *</label>
                      <select
                        value={carInputs.model}
                        disabled={!carInputs.brand}
                        onChange={e => {
                          const model = e.target.value;
                          const mv = product === 'CAR'
                            ? getMarketValue(carInputs.brand, model)
                            : getMarketValueForMoto(carInputs.brand, model);
                          setCarInputs(v => ({ ...v, model, price: mv ?? v.price }));
                        }}
                        className={`${inputClass} disabled:opacity-50`}
                      >
                        <option value="">— Pilih Model —</option>
                        {(carInputs.brand ? (product === 'CAR' ? getModelsForBrand(carInputs.brand) : getModelsForMotoBrand(carInputs.brand)) : []).map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>{t('Year', 'Tahun')}</label>
                      <input
                        type="number"
                        value={carInputs.year}
                        onChange={e => {
                          const yr = parseInt(e.target.value) || new Date().getFullYear();
                          const yearPrice = carInputs.model
                            ? (product === 'CAR'
                                ? getMarketValueForYear(carInputs.brand, carInputs.model, yr)
                                : getMarketValueForMotoYear(carInputs.brand, carInputs.model, yr))
                            : null;
                          setCarInputs(v => ({ ...v, year: yr, price: yearPrice ?? v.price }));
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>{t('Vehicle Price (Rp)', 'Harga Kendaraan (Rp)')} *</label>
                      <input
                        type="number"
                        value={carInputs.price || ''}
                        onChange={e => setCarInputs(v => ({ ...v, price: parseInt(e.target.value) || 0 }))}
                        className={inputClass}
                        placeholder="250000000"
                      />
                    </div>
                  </div>
                  {carInputs.brand && carInputs.model && marketPriceRange && (
                    <p className="text-[11px] font-bold text-brand-700 dark:text-brand-300">
                      {t('Recommended price range', 'Rentang harga rekomendasi')} {carInputs.year}: {formatIDR(marketPriceRange.min)} – {formatIDR(marketPriceRange.max)}
                    </p>
                  )}
                </div>
              )}

              {/* TRAVEL */}
              {product === 'TRAVEL' && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3">
                  <div>
                    <label className={labelClass}>{t('Destination', 'Tujuan')}</label>
                    <input type="text" value={travelInputs.destination} onChange={e => setTravelInputs(v => ({ ...v, destination: e.target.value }))} className={inputClass} placeholder="Bali, Singapore, Tokyo…" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div><label className={labelClass}>{t('Start Date', 'Tgl Berangkat')}</label>
                      <input type="date" value={travelInputs.startDate} onChange={e => setTravelInputs(v => ({ ...v, startDate: e.target.value }))} className={inputClass} /></div>
                    <div><label className={labelClass}>{t('End Date', 'Tgl Pulang')}</label>
                      <input type="date" value={travelInputs.endDate} onChange={e => setTravelInputs(v => ({ ...v, endDate: e.target.value }))} className={inputClass} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div><label className={labelClass}>{t('Adults', 'Peserta Dewasa')}</label>
                      <input type="number" min={1} value={travelInputs.adults} onChange={e => setTravelInputs(v => ({ ...v, adults: parseInt(e.target.value) || 1 }))} className={inputClass} /></div>
                    <div>
                      <label className={labelClass}>{t('Plan', 'Paket')}</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['GOLD', 'PLATINUM'] as const).map(p => (
                          <button key={p} type="button" onClick={() => setTravelInputs(v => ({ ...v, plan: p }))}
                            className={`py-2 rounded-xl text-xs font-bold transition-all ${travelInputs.plan === p ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PA */}
              {product === 'PA' && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3">
                  <div>
                    <label className={labelClass}>{t('Category', 'Kategori')}</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['GENERAL', 'STUDENT'] as const).map(c => (
                        <button key={c} type="button" onClick={() => setPAInputs(v => ({ ...v, category: c }))}
                          className={`py-2.5 rounded-xl text-xs font-bold transition-all ${paInputs.category === c ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                          {c === 'GENERAL' ? t('General', 'Umum') : t('Student', 'Pelajar')}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>{t('Plan', 'Paket')}</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['BASIC', 'PREMIUM', 'ELITE'] as const).map(p => (
                        <button key={p} type="button" onClick={() => setPAInputs(v => ({ ...v, plan: p }))}
                          className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${paInputs.plan === p ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                          <div>{p}</div>
                          <div className={`text-[10px] mt-0.5 ${paInputs.plan === p ? 'text-white/80' : 'text-slate-400'}`}>
                            {formatIDR({ BASIC: 200000, PREMIUM: 500000, ELITE: 1200000 }[p])}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* MPAR */}
              {product === 'MPAR' && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(['ELECTRONIC', 'GADGET'] as const).map(c => (
                      <button key={c} type="button" onClick={() => setMPARInputs(v => ({ ...v, category: c }))}
                        className={`py-2 rounded-xl text-xs font-bold transition-all ${mparInputs.category === c ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                        {c === 'ELECTRONIC' ? t('Electronic', 'Elektronik') : t('Gadget', 'Gadget')}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div><label className={labelClass}>{t('Item Name', 'Nama Barang')}</label>
                      <input type="text" value={mparInputs.itemName} onChange={e => setMPARInputs(v => ({ ...v, itemName: e.target.value }))} className={inputClass} placeholder="iPhone 15, Samsung TV…" /></div>
                    <div><label className={labelClass}>{t('Item Price (Rp)', 'Harga Barang (Rp)')}</label>
                      <input type="number" value={mparInputs.price || ''} onChange={e => setMPARInputs(v => ({ ...v, price: parseInt(e.target.value) || 0 }))} className={inputClass} placeholder="15000000" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([6, 12] as const).map(p => (
                      <button key={p} type="button" onClick={() => setMPARInputs(v => ({ ...v, period: p }))}
                        className={`py-2 rounded-xl text-xs font-bold transition-all ${mparInputs.period === p ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600'}`}>
                        {p} {t('Months', 'Bulan')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 4: UNIFIED CLIENT INPUT (No Old/New/One-time Tab Split) ─── */}
          {step === 'client' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <User size={15} className="text-slate-500 dark:text-slate-400" />
                  <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {t('Customer Details', 'Data Calon Nasabah')}
                  </p>
                </div>
                {selectedClientId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClientId('');
                      setCreatedClientId('');
                      setCustomerName('');
                      setCustomerPhone('');
                    }}
                    className="text-[11px] font-bold text-brand-700 dark:text-brand-300 hover:underline"
                  >
                    {t('CRM client selected · Change', 'Klien CRM terpilih · Ganti')}
                  </button>
                )}
              </div>

              {/* 1-Tap CRM Suggestion Pills (filtered live as agent types) */}
              {suggestedClients.length > 0 && !selectedClientId && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-400">
                    {t('Quick-fill from your CRM (or type below):', 'Isi cepat dari kontak CRM Anda (atau ketik di bawah):')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedClients.map(c => (
                      <motion.button
                        key={c.id}
                        type="button"
                        whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                        onClick={() => {
                          setSelectedClientId(c.id);
                          setCreatedClientId('');
                          setCustomerName(c.name ?? '');
                          setCustomerPhone(c.phone ?? '');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/15 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center text-[10px] font-black">
                          {c.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="truncate max-w-[130px]">{c.name}</span>
                        {c.phone && <span className="text-slate-400 font-medium hidden sm:inline">· {c.phone}</span>}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={labelClass}>{t('Customer Name', 'Nama Nasabah')} *</label>
                  <input
                    type="text"
                    placeholder={t('Enter customer name…', 'Masukkan nama nasabah…')}
                    value={customerName}
                    onChange={e => {
                      const val = e.target.value;
                      setCustomerName(val);
                      setSelectedClientId('');
                      setCreatedClientId('');
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t('Phone / WhatsApp (optional)', 'No. HP / WhatsApp (opsional)')}</label>
                  <input
                    type="tel"
                    placeholder="08xxxxxxxxxx"
                    value={customerPhone}
                    onChange={e => {
                      const val = e.target.value;
                      setCustomerPhone(val);
                      setSelectedClientId('');
                      setCreatedClientId('');
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <p className="text-2xs text-green-600 dark:text-green-400 font-medium flex items-center gap-1.5">
                <CheckCircle2 size={12} className="shrink-0" />
                {selectedClientId
                  ? t('Linked to your CRM contact.', 'Terhubung dengan kontak CRM Anda.')
                  : customerPhone.trim()
                    ? t('New contacts with phone number save automatically to CRM.', 'Kontak baru dengan nomor HP otomatis tersimpan ke CRM Anda.')
                    : t('Add phone number to auto-save to CRM, or continue with name only.', 'Isi nomor HP agar otomatis tersimpan ke CRM, atau lanjut dengan nama saja.')}
              </p>
            </div>
          )}

          {/* ─── STEP QUOTE_SUMMARY: Penawaran-only for CAR/MOTORCYCLE (compact 1-screen) ─── */}
          {step === 'quote_summary' && (product === 'CAR' || product === 'MOTORCYCLE') && (
            <div className="space-y-2.5">
              {/* Compact Insurer & Coverage Strip */}
              <div className="rounded-xl border border-slate-200 bg-white dark:bg-ds-card2 p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-white p-1">
                    {selectedInsurer?.logo_url && <img src={selectedInsurer.logo_url} alt={selectedInsurer.name + ' official logo'} className="max-h-full max-w-full object-contain" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-slate-900 dark:text-white">{selectedInsurer?.name ?? '—'}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {loadingInsurerProduct
                        ? t('Verifying…', 'Memeriksa…')
                        : !selectedInsurerProduct
                          ? t('No active product for this coverage', 'Tidak ada produk aktif untuk jaminan ini')
                          : quoteDeclined
                            ? t('Not eligible — see reasons below', 'Tidak memenuhi syarat — lihat alasan di bawah')
                            : quoteUw?.decision === 'REFER'
                              ? t('Needs insurer approval', 'Perlu persetujuan asuransi')
                              : t('Eligible product verified', 'Produk terverifikasi')}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl shrink-0">
                  {(['COMPREHENSIVE', 'TLO'] as const).map(coverage => (
                    <button key={coverage} type="button" onClick={() => setCarInputs(v => ({ ...v, coverage }))}
                      className={`px-2.5 py-1 rounded-lg text-2xs font-black transition-all ${carInputs.coverage === coverage ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950' : 'text-slate-600'}`}>
                      {coverage === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}
                    </button>
                  ))}
                </div>
              </div>

              {loadingInsurerProduct && <FlowCardSkeleton count={1} columns={1} />}

              {!loadingInsurerProduct && quoteUw && (quoteUw.decision !== 'ACCEPT' || quoteUw.loadingPct > 0) && (
                <div
                  role={quoteDeclined ? 'alert' : 'status'}
                  className={`rounded-xl border p-3 text-xs ${quoteDeclined
                    ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200'
                    : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100'}`}
                >
                  <p className="font-black">
                    {quoteDeclined
                      ? t(`${selectedInsurer?.name ?? 'This insurer'} cannot cover this vehicle`, `${selectedInsurer?.name ?? 'Asuransi ini'} tidak dapat menjamin kendaraan ini`)
                      : quoteUw.decision === 'REFER'
                        ? t('Needs insurer approval at purchase', 'Perlu persetujuan asuransi saat pembelian')
                        : t(`Vehicle age loading +${quoteUw.loadingPct}% included`, `Termasuk loading usia kendaraan +${quoteUw.loadingPct}%`)}
                  </p>
                  {quoteUw.findings.filter(f => f.severity !== 'INFO').length > 0 && (
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {quoteUw.findings.filter(f => f.severity !== 'INFO').map(f => <li key={f.code + f.message}>{f.message}</li>)}
                    </ul>
                  )}
                  <p className="mt-1 opacity-80">
                    {t('Assumes a private passenger car. The purchase re-checks with the full vehicle data.', 'Diasumsikan mobil penumpang pemakaian pribadi. Saat pembelian dicek ulang dengan data kendaraan lengkap.')}
                  </p>
                </div>
              )}

              {/* Collapsible Extensions so Quote Summary stays in 1 screen */}
              <StepInfoDrawer
                title={t('Coverage Extensions (Flood, EQ, SRCC, Authorized Garage, TPL, PA)', 'Perluasan Jaminan (Banjir, Gempa, SRCC, Bengkel Resmi, TPL, PA)')}
                summary={
                  [addons.flood && 'Banjir', addons.earthquake && 'Gempa', addons.riot && 'SRCC', addons.authorizedWorkshop && 'Bengkel Resmi', addons.paDriver && 'PA Supir', addons.tplLimit > 0 && `TPL ${addons.tplLimit / 1e6}jt`, addons.paPassengerSeats > 0 && `PA ${addons.paPassengerSeats}k`].filter(Boolean).join(', ') || t('None selected', 'Belum ada')
                }
              >
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {([
                      ['flood', 'Banjir'],
                      ['earthquake', 'Gempa'],
                      ['riot', 'Huru-Hara'],
                      ['terrorism', 'Terorisme'],
                      ['authorizedWorkshop', 'Bengkel Resmi'],
                      ['paDriver', 'PA Supir'],
                    ] as const).map(([key, lbl]) => (
                      <button key={key} type="button" onClick={() => setAddons(v => ({ ...v, [key]: !v[key] }))}
                        className={`py-1.5 px-2 rounded-lg text-2xs font-bold border transition-colors ${addons[key] ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950' : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200'}`}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[11px] font-bold text-neutral-500 mb-1">TPL</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 10000000, 25000000, 50000000].map(limit => (
                          <button key={limit} type="button" onClick={() => setAddons(v => ({ ...v, tplLimit: v.tplLimit === limit ? 0 : limit }))}
                            className={`py-1 rounded-lg text-[11px] font-bold ${addons.tplLimit === limit ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950' : 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300'}`}>
                            {limit === 0 ? '—' : `${limit / 1000000}jt`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[11px] font-bold text-neutral-500 mb-1">PA Penumpang</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 1, 2, 4].map(seats => (
                          <button key={seats} type="button" onClick={() => setAddons(v => ({ ...v, paPassengerSeats: v.paPassengerSeats === seats ? 0 : seats }))}
                            className={`py-1 rounded-lg text-[11px] font-bold ${addons.paPassengerSeats === seats ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950' : 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300'}`}>
                            {seats === 0 ? '—' : `${seats}k`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </StepInfoDrawer>

              {/* Compact Hero Premium & Discount Card */}
              <div
                className="rounded-2xl p-4 text-white bg-slate-900 dark:bg-white/10 dark:border dark:border-white/10 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-2xs font-black uppercase tracking-widest text-brand-300">
                      {carInputs.brand} {carInputs.model} ({carInputs.year})
                    </p>
                    <p className="text-xs text-white/80">
                      {clientName || t('Prospective customer', 'Calon nasabah')} · {formatIDR(carInputs.price)} · Rate {((vehiclePremiumBreakdown?.rate ?? getBaseRateByBand(product === 'MOTORCYCLE' ? 'MOTORCYCLE' : 'CAR', carInputs.coverage, getZone(carInputs.province), getVehicleCategory(carInputs.price), 'MID')) * 100).toFixed(2)}%
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label htmlFor="agent-quote-discount-quote" className="text-2xs font-bold text-white/75">
                      {t('Disc %', 'Diskon %')}
                    </label>
                    <input
                      id="agent-quote-discount-quote"
                      type="number"
                      min="0"
                      max={isVehicleQuickQuote ? discountCapPercent : 15}
                      step="0.5"
                      inputMode="decimal"
                      value={discountRate}
                      onChange={event => setDiscountRate(Math.min(isVehicleQuickQuote ? discountCapPercent : 15, Math.max(0, Number(event.target.value) || 0)))}
                      className="w-16 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-right text-xs font-black text-white focus:outline-none focus:ring-2 focus:ring-brand-400/50"
                      aria-describedby="agent-quote-discount-quote-note"
                    />
                  </div>
                </div>

                <div className="flex items-end justify-between gap-2 pt-2 border-t border-white/10">
                  <div>
                    <p className="text-2xs font-bold uppercase tracking-wider text-white/70">{t('Est. Annual Premium', 'Est. Premi Tahunan')}</p>
                    <p className="text-2xl font-black tracking-tight tabular-nums">{formatIDR(premium)}</p>
                  </div>
                  <div className="text-right text-2xs text-white/75 space-y-0.5">
                    <p>{t('Base premium', 'Premi dasar')}: {formatIDR(basePremium)}</p>
                    {discountAmount > 0 && <p className="text-brand-300">Diskon {discountRate}%: −{formatIDR(discountAmount)}</p>}
                    <p id="agent-quote-discount-quote-note" className="text-[10px] text-white/55">
                      Maks {discountCapPercent.toFixed(1)}% · indikatif
                    </p>
                  </div>
                </div>
              </div>

              {vehiclePremiumBreakdown && insurerQuotePricing && (
                <StepInfoDrawer title={t('Detailed premium breakdown', 'Rincian premi lengkap')} summary={`${t('Gross', 'Bruto')} ${formatIDR(insurerQuotePricing.grossPremium)}`}>
                  {/* v2.27.0 — setiap komponen premi tampil sebagai baris sendiri. */}
                  <PremiumLinesList
                    lines={buildPremiumLines({
                      sumInsured: carInputs.price,
                      coverage: carInputs.coverage,
                      baseRate: vehiclePremiumBreakdown.rate,
                      basePremium: vehiclePremiumBreakdown.basePremium - vehiclePremiumBreakdown.loadingAmount,
                      loadingPct: vehiclePremiumBreakdown.loadingPct,
                      loadingAmount: vehiclePremiumBreakdown.loadingAmount,
                      addonsDetail: vehiclePremiumBreakdown.addonsDetail,
                      tplLimit: addons.tplLimit,
                      paPassengerSeats: addons.paPassengerSeats,
                      adminFee: insurerQuotePricing.policyCost,
                      stampDuty: insurerQuotePricing.insurerStampDuty,
                      discountAmount: insurerQuotePricing.discountAmount,
                      discountRate: insurerQuotePricing.discountRate,
                    }).lines}
                    total={insurerQuotePricing.totalPremium}
                    totalLabel={t('Total premium', 'Total premi')}
                  />
                </StepInfoDrawer>
              )}

              <QuotationPaymentSelector
                value={paymentSelection}
                onChange={setPaymentSelection}
                insurerName={selectedInsurer?.name}
                lang={lang === Language.EN ? 'EN' : 'ID'}
                compact
              />

              {/* Compact 2×2 Action Grid — all exports + 1-tap Buy handoff visible without scroll */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrintQuote}
                  disabled={printingQuote || loadingInsurerProduct || !selectedInsurerProduct || !selectedInsurer?.logo_url || !insurerQuotePricing || !carInputs.province || !carInputs.brand || !carInputs.model || carInputs.price <= 0}
                  className="h-11 px-3 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 hover:bg-brand-800 dark:hover:bg-brand-300 font-bold text-xs active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
                >
                  {printingQuote ? <RefreshCw size={13} className="animate-spin" /> : <Download size={13} />}
                  Cetak PDF (3 hal.)
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuote}
                  disabled={saving || !!savedQuote || loadingInsurerProduct || !selectedInsurerProduct || !selectedInsurer?.logo_url || !insurerQuotePricing}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white dark:bg-ds-card2 text-slate-700 dark:text-slate-200 font-bold text-xs active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
                >
                  {saving ? <RefreshCw size={13} className="animate-spin" /> : <FileCheck size={13} />}
                  {savedQuote ? 'Tersimpan!' : 'Simpan Draf'}
                </button>
                <a
                  href={`https://wa.me/?text=${buildWAText()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 font-bold text-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <Send size={13} /> Kirim WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => { setQuoteMode('beli'); setConvertQuoteToPurchase(true); setVehicleWizardType(product as 'CAR' | 'MOTORCYCLE'); }}
                  className="h-11 px-3 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 hover:bg-brand-800 dark:hover:bg-brand-300 font-black text-xs active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  Lanjut Beli Polis <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP SUMMARY: Non-vehicle Quick Quote (Travel / PA / MPAR) ─── */}
          {step === 'summary' && product && (
            <div className="space-y-3">
              <div
                className="rounded-2xl p-4 text-white bg-slate-900 dark:bg-white/10 dark:border dark:border-white/10 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-2xs font-black uppercase tracking-widest text-brand-300">{t('Quote Summary', 'Ringkasan Penawaran')} · {product}</p>
                    <p className="text-2xl font-black tabular-nums mt-0.5">{formatIDR(premium)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="agent-quote-discount" className="text-2xs font-bold text-white/75">{t('Disc %', 'Diskon %')}</label>
                    <input
                      id="agent-quote-discount"
                      type="number"
                      min="0"
                      max="15"
                      step="0.5"
                      inputMode="decimal"
                      value={discountRate}
                      onChange={event => setDiscountRate(Math.min(15, Math.max(0, Number(event.target.value) || 0)))}
                      className="w-16 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-right text-xs font-black text-white focus:outline-none focus:ring-2 focus:ring-brand-400/50"
                      aria-describedby="agent-quote-discount-note"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/10">
                  <input
                    type="text"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    placeholder={t('Customer name (optional)', 'Nama calon nasabah (opsional)')}
                    className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-white/50 focus:outline-none"
                  />
                  <div className="text-right text-2xs text-white/75 self-center">
                    <span>{t('Base premium', 'Premi dasar')}: {formatIDR(basePremium)}</span>
                    {discountAmount > 0 && <span className="ml-2 text-brand-300">−{formatIDR(discountAmount)}</span>}
                    <p id="agent-quote-discount-note" className="text-[10px] text-white/55">{t('Max 15% indicative estimate', 'Maks 15% estimasi indikatif')}</p>
                  </div>
                </div>
              </div>

              <QuotationPaymentSelector
                value={paymentSelection}
                onChange={setPaymentSelection}
                lang={lang === Language.EN ? 'EN' : 'ID'}
                compact
              />

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handlePrintQuote} disabled={printingQuote}
                  className="h-11 px-3 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 hover:bg-brand-800 dark:hover:bg-brand-300 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40">
                  {printingQuote ? <RefreshCw size={13} className="animate-spin" /> : <FileText size={13} />}
                  {t('Print PDF', 'Cetak PDF')}
                </button>
                <button type="button" onClick={handleSaveQuote} disabled={saving || !!savedQuote}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40">
                  {saving ? <RefreshCw size={13} className="animate-spin" /> : <FileCheck size={13} />}
                  {savedQuote ? t('Saved!', 'Tersimpan!') : t('Save Quote', 'Simpan')}
                </button>
                <a href={`https://wa.me/?text=${buildWAText()}`} target="_blank" rel="noopener noreferrer"
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ds-card2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 font-bold text-xs flex items-center justify-center gap-1.5">
                  <Send size={13} /> {t('WhatsApp', 'WhatsApp')}
                </a>
                <button type="button" onClick={() => {
                  if (product === 'TRAVEL') setActiveProduct('buy_TRAVEL');
                  else if (product === 'PA') setActiveProduct('buy_PA');
                  else if (product === 'MPAR') setActiveProduct('buy_MPAR');
                }} className="h-11 px-3 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 hover:bg-brand-800 dark:hover:bg-brand-300 font-black text-xs flex items-center justify-center gap-1.5">
                  {t('Buy Policy', 'Beli Polis')} <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </StepFlowShell>
      )}
    </div>
  );
};

export default AgentQuoteBuilder;
