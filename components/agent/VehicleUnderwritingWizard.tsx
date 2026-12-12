import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { User, Upload, CheckCircle, AlertTriangle, XCircle, Loader2, FileText, Mail, Package, Smartphone, ShieldCheck, Send, Sparkles, Car, Bike, Info } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import SearchableSelect from '../car-wizard/SearchableSelect';
import { Language } from '../../types';
import { validateVehiclePhoto, SurveyAnalysisResult } from '../../services/geminiService';
import { pathyAnalyzeVehiclePhotos } from '../../services/pathyVision';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { StnkCaptureCard, StnkOcrNotice } from '../shared/StnkScanCard';
import { lookupPlate } from '../../services/plateCodes';
import {
  calcPremium, getZone, getVehicleCategory, PROVINCES,
  VEHICLE_USAGES, TPL_OPTIONS, ZONE_LABELS,
  type VehicleType, type CoverageType, type Zone, type AddOns,
} from '../../services/ojkRates';
import {
  CAR_BRANDS, getModelsForBrand, getMarketValue,
  MOTO_BRANDS, getModelsForMotoBrand, getMarketValueForMoto,
} from '../../services/vehicleDatabase';
import {
  createPolicyOrder, addNotification, getProductConfig,
  listPurchasableInsurerProducts, addClient,
  type SpClient, type SpProductConfig, type SpInsurerProduct,
} from '../../services/supabaseService';
import { createXenditInvoice } from '../../services/paymentService';
import { attachOrderDocuments } from '../../services/orderDocuments';
import { safeAgentUrl } from '../../services/agentSecurity';
import { formatIDR } from '../car-wizard/WizardUI';
import StepFlowShell, { StepInfoDrawer, FlowCardSkeleton } from '../shared/StepFlowShell';
import UnderwritingProfileCard, {
  DEFAULT_UW_PROFILE, isUwProfileComplete, legacyUsageFor, type UwProfile,
} from './purchase/UnderwritingProfileCard';
import InsurerChoiceList, { type InsurerChoiceRow } from './purchase/InsurerChoiceList';
import { assessInsurerProduct, applyUwLoading, sortByEligibility } from '../../services/purchaseEligibility';
import { applyInsurerFees } from '../../services/insurerFees';
import { useMyTierCoinRate } from '../../hooks/useMyTierCoinRate';

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  agentId: string;
  agent: any;
  clients: SpClient[];
  lang: Language;
  initialVehicleType?: VehicleType;
  initialQuote?: {
    clientId?: string;
    clientName?: string;
    clientPhone?: string;
    province?: string;
    brand?: string;
    model?: string;
    year?: number;
    price?: number;
    coverage?: 'COMPREHENSIVE' | 'TLO';
    addons?: Partial<AddOns>;
    discountRate?: number;
    /** v2.7.50 — hasil pindai STNK dari Penawaran, supaya tidak ditanyakan ulang. */
    plate?: string;
    chassis?: string;
    engine?: string;
    color?: string;
  };
  onBack: () => void;
  onOrderCreated?: (orderNumber: string) => void;
}

// ─── Plate Codes (Indonesian regional plate → OJK province) ──────────────────

interface PlateCodeEntry { code: string; region: string; province: string; }

const PLATE_CODES: PlateCodeEntry[] = [
  // Zone 2 — DKI Jakarta, Jawa Barat, Banten
  { code: 'B',  region: 'DKI Jakarta / Bekasi / Depok / Tangerang', province: 'DKI Jakarta' },
  { code: 'D',  region: 'Bandung & sekitarnya', province: 'Jawa Barat' },
  { code: 'E',  region: 'Cirebon', province: 'Jawa Barat' },
  { code: 'F',  region: 'Bogor / Sukabumi / Cianjur', province: 'Jawa Barat' },
  { code: 'T',  region: 'Purwakarta / Karawang / Subang', province: 'Jawa Barat' },
  { code: 'Z',  region: 'Tasikmalaya / Garut / Ciamis', province: 'Jawa Barat' },
  { code: 'A',  region: 'Banten / Serang / Tangerang', province: 'Banten' },
  // Zone 3 — Jawa Tengah & DIY
  { code: 'H',  region: 'Semarang & sekitarnya', province: 'Jawa Tengah' },
  { code: 'G',  region: 'Pekalongan / Tegal', province: 'Jawa Tengah' },
  { code: 'K',  region: 'Pati / Kudus / Blora / Jepara', province: 'Jawa Tengah' },
  { code: 'R',  region: 'Banyumas / Cilacap / Purbalingga', province: 'Jawa Tengah' },
  { code: 'AA', region: 'Magelang / Temanggung / Kedu', province: 'Jawa Tengah' },
  { code: 'AD', region: 'Surakarta / Solo', province: 'Jawa Tengah' },
  { code: 'AB', region: 'DI Yogyakarta', province: 'DI Yogyakarta' },
  // Zone 3 — Jawa Timur
  { code: 'AE', region: 'Madiun', province: 'Jawa Timur' },
  { code: 'AG', region: 'Kediri / Blitar / Tulungagung', province: 'Jawa Timur' },
  { code: 'L',  region: 'Surabaya', province: 'Jawa Timur' },
  { code: 'M',  region: 'Madura', province: 'Jawa Timur' },
  { code: 'N',  region: 'Malang & sekitarnya', province: 'Jawa Timur' },
  { code: 'P',  region: 'Besuki / Banyuwangi', province: 'Jawa Timur' },
  { code: 'S',  region: 'Bojonegoro / Tuban / Lamongan', province: 'Jawa Timur' },
  { code: 'W',  region: 'Sidoarjo / Mojokerto / Gresik', province: 'Jawa Timur' },
  // Zone 3 — Bali & Nusa Tenggara
  { code: 'DK', region: 'Bali', province: 'Bali' },
  { code: 'DR', region: 'Lombok / NTB', province: 'Nusa Tenggara Barat' },
  { code: 'EA', region: 'Sumbawa', province: 'Nusa Tenggara Barat' },
  { code: 'DH', region: 'Kupang / NTT', province: 'Nusa Tenggara Timur' },
  { code: 'EB', region: 'Flores / Ende', province: 'Nusa Tenggara Timur' },
  { code: 'ED', region: 'Sumba', province: 'Nusa Tenggara Timur' },
  // Zone 1 — Sumatera
  { code: 'BL', region: 'Aceh', province: 'Aceh' },
  { code: 'BK', region: 'Medan & Sumatera Utara', province: 'Sumatera Utara' },
  { code: 'BB', region: 'Tapanuli / Sumatera Utara', province: 'Sumatera Utara' },
  { code: 'BA', region: 'Padang / Sumatera Barat', province: 'Sumatera Barat' },
  { code: 'BM', region: 'Pekanbaru / Riau', province: 'Riau' },
  { code: 'BP', region: 'Batam / Kepulauan Riau', province: 'Kepulauan Riau' },
  { code: 'BN', region: 'Bangka Belitung', province: 'Kepulauan Bangka Belitung' },
  { code: 'BH', region: 'Jambi', province: 'Jambi' },
  { code: 'BD', region: 'Bengkulu', province: 'Bengkulu' },
  { code: 'BE', region: 'Lampung', province: 'Lampung' },
  { code: 'BG', region: 'Palembang / Sumatera Selatan', province: 'Sumatera Selatan' },
  // Zone 3 — Kalimantan
  { code: 'DA', region: 'Banjarmasin / Kalimantan Selatan', province: 'Kalimantan Selatan' },
  { code: 'KB', region: 'Pontianak / Kalimantan Barat', province: 'Kalimantan Barat' },
  { code: 'KH', region: 'Palangkaraya / Kalimantan Tengah', province: 'Kalimantan Tengah' },
  { code: 'KT', region: 'Samarinda / Kalimantan Timur', province: 'Kalimantan Timur' },
  { code: 'KU', region: 'Tarakan / Kalimantan Utara', province: 'Kalimantan Utara' },
  // Zone 3 — Sulawesi
  { code: 'DB', region: 'Manado / Sulawesi Utara', province: 'Sulawesi Utara' },
  { code: 'DM', region: 'Gorontalo', province: 'Gorontalo' },
  { code: 'DN', region: 'Palu / Sulawesi Tengah', province: 'Sulawesi Tengah' },
  { code: 'DC', region: 'Mamuju / Sulawesi Barat', province: 'Sulawesi Barat' },
  { code: 'DD', region: 'Makassar / Sulawesi Selatan', province: 'Sulawesi Selatan' },
  { code: 'DW', region: 'Gowa / Takalar (Sulsel)', province: 'Sulawesi Selatan' },
  { code: 'DP', region: 'Kendari / Sulawesi Tenggara', province: 'Sulawesi Tenggara' },
  { code: 'DT', region: 'Bau-Bau / Sulawesi Tenggara', province: 'Sulawesi Tenggara' },
  // Zone 3 — Maluku & Papua
  { code: 'DE', region: 'Ambon / Maluku', province: 'Maluku' },
  { code: 'DG', region: 'Ternate / Maluku Utara', province: 'Maluku Utara' },
  { code: 'DS', region: 'Jayapura / Papua', province: 'Papua' },
  { code: 'PB', region: 'Manokwari / Papua Barat', province: 'Papua Barat' },
];

const PHOTO_SLOTS = [
  { id: 'front',     label: 'Depan',      desc: 'Bagian depan kendaraan' },
  { id: 'back',      label: 'Belakang',   desc: 'Bagian belakang kendaraan' },
  { id: 'left',      label: 'Sisi Kiri',  desc: 'Samping kiri kendaraan' },
  { id: 'right',     label: 'Sisi Kanan', desc: 'Samping kanan kendaraan' },
  { id: 'dashboard', label: 'Dashboard',  desc: 'Bagian dalam / kabin kendaraan' },
] as const;

const PHOTO_GUIDELINES = [
  'Kendaraan dalam kondisi bersih sebelum difoto',
  'Tidak ada objek yang menghalangi kendaraan',
  'Pencahayaan terang dan merata (tidak di malam hari)',
  'Tidak di dalam basement atau tempat gelap',
  'Plat nomor kendaraan harus terlihat jelas',
  'Foto langsung dari kamera — bukan foto layar / foto dari internet',
  'Pastikan seluruh bodi kendaraan terlihat dari sudut yang diminta',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const currentYear = new Date().getFullYear();

const YEARS: number[] = [];
for (let y = currentYear; y >= 2000; y--) YEARS.push(y);

const todayISO = new Date().toISOString().slice(0, 10);
const oneYearLater = new Date(new Date().setFullYear(new Date().getFullYear() + 1))
  .toISOString()
  .slice(0, 10);

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // strip data:image/...;base64, prefix
      resolve(result.split(',')[1] ?? result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function productInfo(vehicleType: VehicleType, coverageType: CoverageType) {
  const typeLabel = vehicleType === 'CAR' ? 'Roda 4' : 'Roda 2';
  const covLabel = coverageType === 'COMPREHENSIVE' ? 'Komprehensif (All Risk)' : 'TLO';
  const covCode = coverageType === 'COMPREHENSIVE' ? 'COMP' : 'TLO';
  // FIX 2026-10-31: kode produk sebelumnya dirangkai `MRKB` + `B4` sehingga
  // menghasilkan MRKBB4-COMP — tidak cocok dengan satu pun baris
  // sp_product_configs (MRKB4-COMP / MRKB4-TLO / MRKB2-COMP / MRKB2-TLO).
  // Akibatnya getProductConfig() selalu null dan seluruh order Mitra di
  // produksi tersimpan dengan kode produk yang tidak dikenali laporan.
  const typeCode = vehicleType === 'CAR' ? '4' : '2';
  return {
    code: `MRKB${typeCode}-${covCode}`,
    name: `Kendaraan ${typeLabel} – ${covLabel}`,
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const ZoneBadge: React.FC<{ zone: Zone }> = ({ zone }) => {
  const colors: Record<Zone, string> = {
    1: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
    2: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
    3: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${colors[zone]}`}>
      {ZONE_LABELS[zone]}
    </span>
  );
};

const SectionCard: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-white/85 dark:bg-white/[0.04] backdrop-blur-xl rounded-[20px] border border-white/70 dark:border-white/10 p-4 sm:p-5 shadow-[0_10px_30px_-20px_rgb(var(--spc-brand-900)/0.35)] ${className}`}>
    {children}
  </div>
);

/** Label kolom (Footnote 13/18, berat 500). `inline` = tanpa jarak bawah, untuk baris label + aksi. */
const Label: React.FC<{ children: React.ReactNode; inline?: boolean }> = ({ children, inline }) => (
  <label className={`block text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300 ${inline ? '' : 'mb-1.5'}`}>
    {children}
  </label>
);

/** Judul seksi dalam kartu: nomor urut kecil + Headline 17/24 + petunjuk 13/18. */
const SectionHeading: React.FC<{ index?: number; title: string; hint?: string }> = ({ index, title, hint }) => (
  <div className="mb-4 flex items-start gap-3">
    {index !== undefined && (
      <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold tabular-nums text-neutral-700 dark:bg-white/10 dark:text-neutral-200">
        {index}
      </span>
    )}
    <div className="min-w-0">
      <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-neutral-900 dark:text-white">{title}</h3>
      {hint && <p className="mt-0.5 text-[13px] leading-[18px] font-medium text-neutral-500 dark:text-neutral-400">{hint}</p>}
    </div>
  </div>
);

const inputCls =
  'w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 py-3 text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 text-base transition';

const PrimaryBtn: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
}> = ({ children, onClick, disabled, type = 'button' }) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled}
    className="bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 hover:bg-brand-800 dark:hover:bg-brand-300 disabled:opacity-40 rounded-xl font-black px-5 py-2.5 transition text-xs"
  >
    {children}
  </button>
);

const SecondaryBtn: React.FC<{ children: React.ReactNode; onClick?: () => void }> = ({
  children,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 rounded-xl px-5 py-2.5 font-semibold text-xs transition"
  >
    {children}
  </button>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const VehicleUnderwritingWizard: React.FC<Props> = ({
  agentId,
  clients,
  initialVehicleType,
  initialQuote,
  onBack,
  onOrderCreated,
}) => {
  const reduceMotion = useReducedMotion();

  // ── 5-Step Vehicle-First Purchase Journey ──
  // Step 1: Kendaraan & Premi (Mobil/Motor toggle + STNK + specs + UP/jaminan + perluasan)
  // Step 2: Pilih Asuransi (1-tap auto-advance + shimmer loading)
  // Step 3: Foto & AI (5 sudut kendaraan + analisa Pathy AI)
  // Step 4: Nasabah & Ringkasan (unified customer input + 1-tap CRM quick-fill + delivery)
  // Step 5: Bayar (order dibuat + tombol bayar / kirim link WA)
  const [step, setStep] = useState(1);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
  }, []);

  // ── Step 1: Vehicle Type ──
  const [vehicleType, setVehicleType] = useState<VehicleType>(initialVehicleType ?? 'CAR');

  // ── Unified Customer State (no old/new customer split) ──
  const initialMatchedClient = useMemo(
    () => clients.find(client => client.id === initialQuote?.clientId) ?? null,
    [clients, initialQuote?.clientId],
  );
  const [selectedClient, setSelectedClient] = useState<SpClient | null>(initialMatchedClient);
  const [customerInput, setCustomerInput] = useState({
    name: initialQuote?.clientName ?? initialMatchedClient?.name ?? '',
    phone: initialQuote?.clientPhone ?? initialMatchedClient?.phone ?? '',
    ktp: initialMatchedClient?.ktp ?? '',
  });

  // ── Step 1: Vehicle Details ──
  // v2.7.50 — plat/rangka/mesin/warna ikut di-prefill dari hasil pindai STNK
  // di Penawaran (initialQuote), jadi mitra hanya melengkapi yang belum ada.
  const parsedPlate = initialQuote?.plate?.match(/^([A-Z]{1,2})\s+(\d{1,4})\s+([A-Z]{1,3})$/);
  const [vehicleDetails, setVehicleDetails] = useState({
    make: initialQuote?.brand ?? '',
    model: initialQuote?.model ?? '',
    year: initialQuote?.year ?? currentYear,
    variant: '',
    plate: initialQuote?.plate ?? '',
    plateCode: parsedPlate?.[1] ?? '',
    plateNum: parsedPlate?.[2] ?? '',
    plateSuffix: parsedPlate?.[3] ?? '',
    chassis: initialQuote?.chassis ?? '',
    engine: initialQuote?.engine ?? '',
    color: initialQuote?.color ?? '',
    usage: 'PERSONAL',
  });

  // v2.7.50 — identitas kendaraan sudah dibawa dari Penawaran (hasil pindai
  // STNK di sana): kartu pindai tidak ditampilkan lagi secara paksa; mitra
  // cukup memeriksa/melengkapi field di bawahnya. Bisa dibuka lagi bila perlu.
  const stnkPrefilled = Boolean(initialQuote?.brand && initialQuote?.model);
  const [showStnkCard, setShowStnkCard] = useState(!stnkPrefilled);

  // ── Step 1: Coverage & Sum Insured ──
  const [province, setProvince] = useState(initialQuote?.province ?? '');
  const [sumInsured, setSumInsured] = useState(initialQuote?.price ?? 0);
  // Keep a confirmed/manual TSI safe from later vehicle-field changes. When
  // the agent has not entered one, the vehicle database may fill it from the
  // matched market value and keep it in sync with the selected year/model.
  const [sumInsuredSource, setSumInsuredSource] = useState<'AUTO' | 'MANUAL'>(initialQuote?.price ? 'MANUAL' : 'AUTO');
  const [sumInsuredDisplay, setSumInsuredDisplay] = useState(
    initialQuote?.price ? initialQuote.price.toLocaleString('id-ID') : ''
  );
  const [coverageType, setCoverageType] = useState<CoverageType>(initialQuote?.coverage ?? 'COMPREHENSIVE');
  const [addons, setAddons] = useState<AddOns>({
    flood: initialQuote?.addons?.flood ?? false,
    earthquake: initialQuote?.addons?.earthquake ?? false,
    riot: initialQuote?.addons?.riot ?? false,
    tplLimit: initialQuote?.addons?.tplLimit ?? 0,
    paDriver: initialQuote?.addons?.paDriver ?? false,
    paPassengerSeats: initialQuote?.addons?.paPassengerSeats ?? 0,
  });

  // ── Step 2: Insurer Selection ──
  // v2.19.0 — semua produk aktif dimuat; kelayakan dihitung per produk dari
  // aturan underwriting (uw_rules) supaya agen melihat seluruh rekanan beserta
  // alasan bila satu asuransi tidak bisa dipilih.
  const [availableProducts, setAvailableProducts] = useState<SpInsurerProduct[]>([]);
  const [productsError, setProductsError] = useState(false);
  const [productsReloadKey, setProductsReloadKey] = useState(0);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [uwProfile, setUwProfile] = useState<UwProfile>(DEFAULT_UW_PROFILE);
  const [selectedInsurerProduct, setSelectedInsurerProduct] = useState<SpInsurerProduct | null>(null);

  // ── Step 3: Photo + AI ──
  const [photoFiles, setPhotoFiles] = useState<Record<string, File>>({});
  const [photoPreviews, setPhotoPreviews] = useState<Record<string, string>>({});
  const [photoValidation, setPhotoValidation] = useState<Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>>({});
  const [aiScoring, setAiScoring] = useState(false);
  const [aiResult, setAiResult] = useState<SurveyAnalysisResult | null>(null);

  // ── Step 4: Discount & Delivery ──
  const [productConfig, setProductConfig] = useState<SpProductConfig | null>(null);
  // Hanya dapat diisi dari konversi quotation; tidak ada kontrol di layar ini
  // (lihat catatan pada panel "Rincian Biaya & Kebijakan Diskon" di step 4).
  const [discountRate] = useState(initialQuote?.discountRate ?? 0); // 0.00 – max_discount_rate
  // v2.22.1 — koin hanya dari tarif tier agen (estimasi; server yang menentukan).
  const tierCoinRate = useMyTierCoinRate();
  const [deliveryMethod, setDeliveryMethod] = useState<'DIGITAL' | 'POS_STANDARD' | 'POS_OVERNIGHT'>('DIGITAL');
  const [deliveryRegion, setDeliveryRegion] = useState<'JABODETABEK' | 'OUTSIDE'>('JABODETABEK');

  // ── Step 5: Order & Payment ──
  const [submitting, setSubmitting] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [orderError, setOrderError] = useState('');
  const orderStarted = useRef(false);
  const [payLoading, setPayLoading] = useState(false);
  const [invoiceUrl, setInvoiceUrl] = useState('');
  const [payError, setPayError] = useState('');

  // ─── Derived ───────────────────────────────────────────────────────────────

  const zone: Zone = province ? getZone(province) : 3;

  const deliveryFee =
    deliveryMethod === 'DIGITAL'       ? 0
    : deliveryMethod === 'POS_STANDARD'
      ? (deliveryRegion === 'JABODETABEK' ? 10_000 : 15_000)
      : /* POS_OVERNIGHT */
        (deliveryRegion === 'JABODETABEK' ? 20_000 : 25_000);

  // Live-filtered CRM quick-pick chips for the unified customer input
  const suggestedClients = useMemo(() => {
    const q = (customerInput.name || customerInput.phone).trim().toLowerCase();
    const list = !q
      ? clients
      : clients.filter((c) => c.name.toLowerCase().includes(q) || (c.phone ?? '').includes(q));
    return list.slice(0, 6);
  }, [clients, customerInput.name, customerInput.phone]);

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleVehicleDetailChange = useCallback(
    (field: string, value: string | number) => {
      setVehicleDetails((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const handleSumInsuredChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    const num = parseInt(raw, 10) || 0;
    setSumInsured(num);
    setSumInsuredSource('MANUAL');
    setSumInsuredDisplay(num === 0 ? '' : num.toLocaleString('id-ID'));
  };

  const applyRecommendedSumInsured = useCallback((value: number | null | undefined) => {
    if (!value || value <= 0 || sumInsuredSource === 'MANUAL') return;
    setSumInsured(value);
    setSumInsuredDisplay(value.toLocaleString('id-ID'));
  }, [sumInsuredSource]);

  // ── STNK AI OCR — auto-fill vehicle details from a photographed STNK ──────
  // Calls the same extractStnkOcr service the customer wizard uses. Fills
  // every field it can read; surfaces a warning banner with the per-field
  // validation result so the agent knows what to double-check.
  const [stnkScanning, setStnkScanning] = useState(false);
  const [stnkOcrResult, setStnkOcrResult] = useState<StnkOcrResult | null>(null);
  // Target gulir untuk tautan "Isi Data Kendaraan Manual" di kartu pindai.
  const stnkFieldsRef = useRef<HTMLDivElement>(null);
  const [stnkIdentityNote, setStnkIdentityNote] = useState('');
  const [showIdentityScan, setShowIdentityScan] = useState(false);

  /**
   * Pindai STNK. Mode 'full' (langkah 1) mengisi semua data, termasuk yang
   * menentukan harga. Mode 'identity' (langkah 3, setelah asuransi dipilih)
   * hanya mengisi plat, rangka, mesin dan warna supaya premi dan kelayakan
   * yang sudah dilihat agen tidak berubah diam-diam; bila merek di STNK
   * berbeda, agen diberi tahu untuk memeriksa langkah 1.
   */
  const handleStnkScan = useCallback(async (file: File, mode: 'full' | 'identity' = 'full') => {
    setStnkScanning(true);
    setStnkOcrResult(null);
    setStnkIdentityNote('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const result = await extractStnkOcr(dataUrl, file.type);
      setStnkOcrResult(result);

      if (result.status === 'UNCLEAR' || result.status === 'ERROR') {
        // Don't fill anything — let the agent enter details manually.
        return;
      }

      // Brand — only fill if it matched the vehicle database for the current
      // vehicle type (CAR vs MOTORCYCLE). Avoids setting "HONDA" for a car
      // when the agent is processing a motorcycle, etc.
      const isCar = vehicleType === 'CAR';
      const brandList = isCar ? CAR_BRANDS : MOTO_BRANDS;
      const matchedBrand = result.brand && brandList.some(b => b.toUpperCase() === result.brand!.toUpperCase())
        ? result.brand
        : '';
      const identityOnly = mode === 'identity';

      if (identityOnly && result.brand && vehicleDetails.make
        && result.brand.toUpperCase() !== vehicleDetails.make.toUpperCase()) {
        setStnkIdentityNote(
          `Merek di STNK terbaca ${result.brand}, sedangkan di langkah 1 ${vehicleDetails.make}. Periksa langkah 1 supaya premi sesuai.`,
        );
      }

      if (matchedBrand && !identityOnly) {
        handleVehicleDetailChange('make', matchedBrand);
        // Model — match against the brand's known models for the vehicle type
        const knownModels = isCar
          ? getModelsForBrand(matchedBrand)
          : getModelsForMotoBrand(matchedBrand);
        const matchedModel = result.model && knownModels.some(m => m.toUpperCase() === result.model!.toUpperCase())
          ? result.model
          : (result.model ?? '');
        handleVehicleDetailChange('model', matchedModel);

        // Auto-fill sum insured from market value when both make + model matched
        if (matchedModel) {
          const mv = isCar
            ? getMarketValue(matchedBrand, matchedModel)
            : getMarketValueForMoto(matchedBrand, matchedModel);
          if (mv && mv > 0) {
            applyRecommendedSumInsured(mv);
          }
        }
      }

      // Year
      if (result.year && !identityOnly) handleVehicleDetailChange('year', result.year);

      // Color
      if (result.color) handleVehicleDetailChange('color', result.color);

      // Plate — split into code / number / suffix for the agent wizard's
      // 3-field plate input (e.g. "B 1234 ABC" → code=B, num=1234, suffix=ABC)
      if (result.plate) {
        const m = result.plate.match(/^([A-Z]{1,2})\s+(\d{1,4})\s+([A-Z]{1,3})$/);
        if (m) {
          handleVehicleDetailChange('plateCode', m[1]);
          handleVehicleDetailChange('plateNum', m[2]);
          handleVehicleDetailChange('plateSuffix', m[3]);
          handleVehicleDetailChange('plate', result.plate);
          // Resolve province from plate code for the zone calculation
          // (langkah 1 saja; di langkah 3 provinsi sudah menentukan premi).
          const entry = lookupPlate(result.plate);
          if (entry && !identityOnly) {
            setProvince(entry.province);
          }
        }
      }

      // Chassis + engine
      if (result.vin) handleVehicleDetailChange('chassis', result.vin);
      if (result.engineNo) handleVehicleDetailChange('engine', result.engineNo);
    } catch (e) {
      console.error('STNK OCR scan failed:', e);
    } finally {
      setStnkScanning(false);
    }
  }, [vehicleType, vehicleDetails.make, handleVehicleDetailChange, applyRecommendedSumInsured]);

  const handlePlatePartChange = useCallback((field: 'plateCode' | 'plateNum' | 'plateSuffix', value: string) => {
    setVehicleDetails(prev => {
      const updated = { ...prev, [field]: value };
      const combined = [updated.plateCode, updated.plateNum, updated.plateSuffix].filter(Boolean).join(' ');
      return { ...updated, plate: combined };
    });
  }, []);

  const handlePlateCodeChange = useCallback((code: string) => {
    setVehicleDetails(prev => {
      const combined = [code, prev.plateNum, prev.plateSuffix].filter(Boolean).join(' ');
      return { ...prev, plateCode: code, plate: combined };
    });
    const entry = PLATE_CODES.find(p => p.code === code);
    if (entry) setProvince(p => p || entry.province);
  }, []);

  const handlePhotoUpload = useCallback(async (file: File, slotId: string, slotLabel: string) => {
    const preview = URL.createObjectURL(file);
    setPhotoFiles(prev => ({ ...prev, [slotId]: file }));
    setPhotoPreviews(prev => ({ ...prev, [slotId]: preview }));
    setAiResult(null);

    if (file.size > 10 * 1024 * 1024) {
      setPhotoValidation(prev => ({ ...prev, [slotId]: { status: 'INVALID', msg: 'Ukuran file terlalu besar (maks 10MB)' } }));
      return;
    }
    setPhotoValidation(prev => ({ ...prev, [slotId]: { status: 'LOADING' } }));
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const b64 = ev.target?.result as string;
        const result = await validateVehiclePhoto(b64, slotLabel);
        setPhotoValidation(prev => ({
          ...prev,
          [slotId]: { status: result.valid ? 'VALID' : 'INVALID', msg: result.issue },
        }));
      };
      reader.readAsDataURL(file);
    } catch {
      setPhotoValidation(prev => ({ ...prev, [slotId]: { status: 'VALID' } }));
    }
  }, []);

  const handleRunAI = useCallback(async () => {
    const entries = Object.entries(photoFiles);
    if (entries.length < 3) return;
    setAiScoring(true);
    setAiResult(null);
    try {
      const images = await Promise.all(
        entries.map(async ([id, file]: [string, File]) => ({ id, data: await fileToBase64(file) }))
      );
      const result = await pathyAnalyzeVehiclePhotos(images, {
        brand: vehicleDetails.make,
        model: vehicleDetails.model,
        color: vehicleDetails.color,
        plate: vehicleDetails.plate,
      });
      setAiResult(result);
    } finally {
      setAiScoring(false);
    }
  }, [photoFiles, vehicleDetails.make, vehicleDetails.model, vehicleDetails.color, vehicleDetails.plate]);

  // ─── Auto-run AI when all 5 photos are uploaded ───────────────────────────

  const photoCount = Object.keys(photoFiles).length;
  // v2.23.1 — identitas kendaraan (plat, rangka, mesin, warna) kini diisi di
  // langkah 3 bersama foto. Pathy AI mencocokkan foto dengan warna dan plat,
  // jadi analisa otomatis menunggu identitas lengkap.
  const identityComplete = Boolean(
    vehicleDetails.plateCode &&
    vehicleDetails.plateNum &&
    vehicleDetails.plateSuffix &&
    vehicleDetails.chassis &&
    vehicleDetails.engine &&
    vehicleDetails.color,
  );
  useEffect(() => {
    if (photoCount === PHOTO_SLOTS.length && identityComplete && !aiScoring && !aiResult) {
      handleRunAI();
    }
  }, [photoCount, identityComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Fetch product config when step 4 (Nasabah & Ringkasan) is reached ────

  useEffect(() => {
    if (step !== 4) return;
    const { code } = productInfo(vehicleType, coverageType);
    getProductConfig(code).then(cfg => setProductConfig(cfg ?? null));
  }, [step, vehicleType, coverageType]);

  useEffect(() => {
    if (!province || !sumInsured || !coverageType) return;
    let cancelled = false;
    setLoadingProducts(true);
    setProductsError(false);
    listPurchasableInsurerProducts(vehicleType, coverageType)
      .then(products => {
        if (cancelled) return;
        setAvailableProducts(products);
        // Pilihan lama tetap dipertahankan bila produknya masih ada; kelayakan
        // dicek ulang di bawah (eligibilityRows) setiap data kendaraan berubah.
        setSelectedInsurerProduct(prev => (prev && products.some(p => p.id === prev.id) ? prev : null));
      })
      .catch(error => {
        if (cancelled) return;
        console.error('Unable to load insurer products:', error);
        setAvailableProducts([]);
        setSelectedInsurerProduct(null);
        setProductsError(true);
      })
      .finally(() => { if (!cancelled) setLoadingProducts(false); });
    return () => { cancelled = true; };
  }, [province, sumInsured, coverageType, vehicleType, productsReloadKey]);

  // ─── Step 5: Submit on mount ───────────────────────────────────────────────

  useEffect(() => {
    if (step !== 5 || orderStarted.current) return;
    orderStarted.current = true;

    const submit = async () => {
      setSubmitting(true);
      setOrderError('');
      try {
        const clientName = customerInput.name.trim();
        const clientPhone = customerInput.phone.trim();
        const clientKtp = customerInput.ktp.trim();

        // Unified CRM auto-save: jika nasabah belum ada di daftar CRM (berdasarkan
        // nomor HP), otomatis tersimpan ke sp_clients tanpa memisahkan flow lama/baru.
        // Non-blocking: kegagalan simpan tidak menghambat pembuatan order.
        if (!selectedClient && clientName && clientPhone) {
          const normalize = (s: string) => s.replace(/\D/g, '');
          const already = clients.some(c => normalize(c.phone ?? '') === normalize(clientPhone));
          if (!already) {
            addClient({
              agent_id: agentId,
              name: clientName,
              phone: clientPhone,
              ktp: clientKtp || undefined,
              status: 'PROSPECT',
            }).catch(() => {});
          }
        }

        const breakdown = pricedBreakdown();
        const { code: productCode, name: productName } = productInfo(vehicleType, coverageType);

        // Commission & coin calculations — insurer product rates take priority
        const baseCommRate = Math.min(0.25, selectedInsurerProduct?.base_commission_rate
          ?? productConfig?.base_commission_rate ?? 0.10);
        const configuredMaxDiscount = selectedInsurerProduct?.max_discount_rate
          ?? productConfig?.max_discount_rate ?? 0;
        const safeMaxDiscount = Math.max(0, Math.min(configuredMaxDiscount, baseCommRate));
        const cappedDiscountRate = Math.min(discountRate, safeMaxDiscount);
        const effectiveCommRate = Math.max(0, baseCommRate - cappedDiscountRate);
        const discountAmount = Math.round(breakdown.total * cappedDiscountRate);
        // The client discount is funded from commission; keep the premium breakdown intact
        // for insurer accounting, while the displayed client net is reduced by the same amount.
        const netPremium = breakdown.total - discountAmount;
        const commissionAmount = Math.round(breakdown.total * effectiveCommRate);
        const coinReward = Math.floor(breakdown.total * tierCoinRate / 1000);

        const uwDecision = selectedEvaluation;
        const vehicleDetailsWithAI = {
          ...vehicleDetails,
          ...(vehicleType === 'CAR' ? {
            usage: legacyUsageFor(uwProfile.useCategory),
            uw: {
              vehicle_class: uwProfile.vehicleClass,
              use_category: uwProfile.useCategory,
              is_brand_new: uwProfile.isBrandNew,
              bstk_date: uwProfile.isBrandNew ? uwProfile.bstkDate || null : null,
              is_ev: uwProfile.isEv,
              is_sport_car: uwProfile.isSportCar,
              leasing_company: uwProfile.onLeasing ? uwProfile.leasingCompany.trim() : null,
              decision: uwDecision?.decision ?? null,
              loading_pct: uwDecision?.loadingPct ?? 0,
              survey: uwDecision?.survey ?? 'PHOTOS',
              findings: uwDecision?.findings ?? [],
            },
            ...(uwDecision?.decision === 'REFER' ? { uw_manual_review: 'UNDERWRITING_REFER' } : {}),
          } : {}),
          ...(aiResult ? {
            ai_report: aiResult.underwritingReport,
            ai_fraud_analysis: aiResult.fraudAnalysis,
            ai_recommendations: aiResult.recommendations,
          } : {
            // v2.7.50 — penanda untuk admin: foto tidak dapat dianalisa AI,
            // order masuk antrean persetujuan manual (PolicyOrdersAdmin).
            // v2.19.0 — mobil baru non-survei (BSTK) juga lewat jalur ini.
            ai_manual_review: nonSurvey && photoCount === 0 ? 'NON_SURVEY_BSTK' : 'PHOTO_ANALYSIS_UNAVAILABLE',
          }),
        };

        const order = await createPolicyOrder({
          agent_id: agentId,
          client_id: selectedClient?.id,
          client_name: clientName,
          client_phone: clientPhone,
          client_ktp: clientKtp,
          product_code: productCode,
          product_name: productName,
          vehicle_type: vehicleType === 'CAR' ? 'CAR' : 'MOTORCYCLE',
          vehicle_details: vehicleDetailsWithAI,
          ai_score: aiResult?.score,
          ai_verdict: aiResult?.auditVerdict,
          ai_findings: aiResult?.detailedIssues,
          coverage_type: coverageType,
          sum_insured: sumInsured,
          zone: breakdown.zone,
          vehicle_category: breakdown.category,
          addons,
          base_premium: breakdown.basePremium,
          addon_premium: breakdown.addonPremium,
          admin_fee: breakdown.adminFee,
          stamp_duty: breakdown.stampDuty,
          total_premium: breakdown.total + 26000 + deliveryFee,
          delivery_method: deliveryMethod,
          delivery_region: deliveryMethod !== 'DIGITAL' ? deliveryRegion : undefined,
          delivery_fee: deliveryFee,
          ojk_rate: breakdown.rate,
          discount_rate: cappedDiscountRate,
          discount_amount: discountAmount,
          net_premium: netPremium,
          commission_rate: effectiveCommRate,
          commission_amount: commissionAmount,
          coin_reward: coinReward,
          insurer_id: selectedInsurerProduct?.insurer_id,
          insurer_name: selectedInsurerProduct?.insurer_name,
          start_date: todayISO,
          end_date: oneYearLater,
          status: 'SUBMITTED',
        });

        if (!order) throw new Error('Gagal membuat order.');

        const num = order.order_number ?? order.id;
        setOrderId(order.id);
        setOrderNumber(num);

        try {
          const res = await attachOrderDocuments({
            orderNumber: num,
            clientName: clientName,
            productName: productName,
            vehicle: {
              make: vehicleDetails.make, model: vehicleDetails.model,
              year: vehicleDetails.year, plate: vehicleDetails.plate,
              color: vehicleDetails.color,
            },
            photoFiles: photoFiles,
            aiResult: aiResult ?? undefined,
          });
          if (res.failed.length > 0) {
            console.warn(`[wizard] ${res.failed.length} dokumen gagal diarsipkan:`, res.failed);
          }
        } catch (archErr) {
          console.warn('[wizard] arsip dokumen gagal:', archErr);
        }

        await addNotification({
          agent_id: agentId,
          type: 'SYSTEM',
          title: 'Order Diajukan',
          body: needsManualReview
            ? `Order ${num} menunggu persetujuan manual admin${uwRefer ? ' karena perlu review underwriter' : nonSurvey && photoCount === 0 ? ' (mobil baru tanpa survei, cek BSTK)' : aiUnavailable ? ' karena foto kendaraan tidak dapat dianalisa AI' : aiFlaggedReject ? ' karena AI menemukan masalah pada foto' : ' karena skor AI di bawah ambang'}. Pembayaran akan dibuka setelah data kendaraan disetujui.`
            : `Order ${num} tersimpan dan masuk antrean persetujuan operator. Anda akan diberi tahu setiap perubahan status.`,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Terjadi kesalahan.';
        setOrderError(msg);
      } finally {
        setSubmitting(false);
      }
    };

    submit();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Step Validators (5-Step Vehicle-First) ────────────────────────────────

  // Step 1: Kendaraan & Premi (hanya data yang menentukan harga). Identitas
  // kendaraan (plat, rangka, mesin, warna) wajib di langkah 3.
  const canProceedStep1 = Boolean(
    vehicleDetails.make &&
    vehicleDetails.model &&
    province &&
    sumInsured > 0 &&
    coverageType &&
    (vehicleType !== 'CAR' || isUwProfileComplete(uwProfile)),
  );

  // ── v2.19.0 — kelayakan underwriting per asuransi ──
  const uwInput = useMemo(() => ({
    make: vehicleDetails.make,
    year: Number(vehicleDetails.year) || currentYear,
    sumInsured,
    vehicleClass: vehicleType === 'CAR' ? uwProfile.vehicleClass : 'PASSENGER' as const,
    useCategory: vehicleType === 'CAR'
      ? uwProfile.useCategory
      : (vehicleDetails.usage === 'COMMERCIAL' ? 'COMMERCIAL' as const : 'PRIVATE' as const),
    isBrandNew: vehicleType === 'CAR' && uwProfile.isBrandNew,
    bstkDate: vehicleType === 'CAR' && uwProfile.isBrandNew ? uwProfile.bstkDate || null : null,
    isEv: vehicleType === 'CAR' && uwProfile.isEv,
    isSportCar: vehicleType === 'CAR' && uwProfile.isSportCar,
    leasingCompany: vehicleType === 'CAR' && uwProfile.onLeasing ? uwProfile.leasingCompany : null,
    paPassengerSeats: addons.paPassengerSeats,
  }), [vehicleDetails.make, vehicleDetails.year, vehicleDetails.usage, sumInsured, vehicleType, uwProfile, addons.paPassengerSeats, currentYear]);

  const baseBreakdown = useMemo(
    () => (province && sumInsured > 0 ? calcPremium(vehicleType, coverageType, sumInsured, zone, addons) : null),
    [province, sumInsured, vehicleType, coverageType, zone, addons],
  );

  const eligibilityRows: InsurerChoiceRow[] = useMemo(() => sortByEligibility(
    availableProducts.map(product => {
      const evaluation = assessInsurerProduct(product, uwInput);
      return {
        product,
        evaluation,
        breakdown: baseBreakdown ? applyUwLoading(baseBreakdown, evaluation.loadingPct) : null,
      };
    }),
  ), [availableProducts, uwInput, baseBreakdown]);

  const selectedRow = eligibilityRows.find(r => r.product.id === selectedInsurerProduct?.id) ?? null;
  const selectedEvaluation = selectedRow?.evaluation ?? null;
  const selectedLoadingPct = selectedEvaluation?.loadingPct ?? 0;
  const uwRefer = selectedEvaluation?.decision === 'REFER';
  const nonSurvey = selectedEvaluation?.survey === 'NON_SURVEY';
  const selectedDeductibles = selectedInsurerProduct?.uw_rules?.deductibles ?? [];
  const selectedClauses = selectedInsurerProduct?.uw_rules?.clauses ?? [];
  const selectedSubjectivities = selectedInsurerProduct?.uw_rules?.subjectivities ?? [];

  // Data kendaraan berubah sehingga asuransi yang dipilih tidak lagi memenuhi
  // syarat: lepaskan pilihannya supaya agen memilih ulang.
  useEffect(() => {
    if (selectedEvaluation?.decision === 'DECLINE') setSelectedInsurerProduct(null);
  }, [selectedEvaluation?.decision]);

  /**
   * Rincian premi final: tarif OJK + loading usia dari asuransi terpilih, lalu
   * biaya polis & materai produk asuransi menggantikan bawaan OJK (v2.20.0) —
   * aturan yang sama dipakai server saat order dibuat, jadi nominal yang dilihat
   * agen sama dengan yang ditagihkan (OONA: Rp 45.000 + Rp 10.000).
   */
  const pricedBreakdown = () => applyInsurerFees(
    applyUwLoading(calcPremium(vehicleType, coverageType, sumInsured, zone, addons), selectedLoadingPct),
    selectedInsurerProduct,
  );

  // Step 2: Pilih Asuransi — must carry the exact insurer product that the agent selected.
  const canProceedStep2 = Boolean(
    !loadingProducts &&
    selectedRow &&
    selectedRow.evaluation.decision !== 'DECLINE',
  );

  const aiScore = aiResult?.score ?? 0;
  const aiVerdict = aiResult?.auditVerdict ?? '';
  // Allow proceeding if AI ran (verdict set) and not REJECTED
  // CLEAN (>=80): normal flow → payment in step 5
  // REVIEW_REQUIRED (score<80): proceed → order created with SUBMITTED, payment gated pending approval
  // v2.7.50 — AI TIDAK dapat menganalisa (analisa gagal / foto < 5 slot terisi)
  // bukan lagi jalan buntu: order tetap bisa diajukan dan otomatis masuk
  // proses persetujuan manual admin sebelum pembayaran dibuka.
  const aiUnavailable = aiResult === null && !aiScoring && photoCount >= 1;
  const aiFailed = Boolean(aiResult && !aiResult.success);
  // v2.19.0 — mobil baru dengan BSTK yang masih berlaku boleh tanpa survei
  // foto (sesuai binder); hasil REFER underwriting selalu lewat review manual.
  const nonSurveySkip = nonSurvey && photoCount === 0;
  // v2.24.0 — AI tidak pernah menolak sendiri. Verdict REJECTED dari AI
  // menjadi rujukan ke underwriter (review manual), bukan jalan buntu.
  const aiFlaggedReject = aiVerdict === 'REJECTED';
  const needsManualReview = (aiResult !== null && (aiScore < 80 || aiFlaggedReject)) || aiUnavailable || aiFailed || uwRefer || nonSurveySkip;
  const canProceedStep3 = identityComplete && (nonSurveySkip || aiResult !== null || aiUnavailable);
  const isPendingApprovalAgent = aiResult !== null && aiResult.success && (aiScore < 80 || aiFlaggedReject);

  // Step 4: Nasabah & Ringkasan — unified single form (no old/new customer split)
  const canProceedStep4 = customerInput.name.trim().length > 0 && customerInput.phone.trim().length > 0;

  const liveBreakdown = useMemo(
    () => (baseBreakdown ? applyUwLoading(baseBreakdown, selectedLoadingPct) : null),
    [baseBreakdown, selectedLoadingPct],
  );

  // ─── Helpers for Step 1..5 ─────────────────────────────────────────────────

  const handleSelectInsurer = useCallback((product: SpInsurerProduct) => {
    setSelectedInsurerProduct(product);
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      setStep(3);
    }, reduceMotion ? 0 : 160);
  }, [reduceMotion]);

  const handleSelectCrmClient = useCallback((client: SpClient) => {
    setSelectedClient(client);
    setCustomerInput({
      name: client.name ?? '',
      phone: client.phone ?? '',
      ktp: client.ktp ?? '',
    });
  }, []);

  const handleSwitchVehicleType = useCallback((nextType: VehicleType) => {
    if (nextType === vehicleType) return;
    setVehicleType(nextType);
    setVehicleDetails(prev => ({ ...prev, make: '', model: '' }));
    if (sumInsuredSource === 'AUTO') {
      setSumInsured(0);
      setSumInsuredDisplay('');
    }
  }, [vehicleType, sumInsuredSource]);

  // ─── Render Steps (5-Step Vehicle-First) ───────────────────────────────────

  // Step 1: Kendaraan & Premi (Mobil/Motor + STNK + Specs + UP/Jaminan + Perluasan)
  const renderStep1 = () => {
    const isCar = vehicleType === 'CAR';
    const brandList = isCar ? CAR_BRANDS : MOTO_BRANDS;
    const modelOptions = isCar
      ? getModelsForBrand(vehicleDetails.make)
      : getModelsForMotoBrand(vehicleDetails.make);
    const autoValue = isCar
      ? getMarketValue(vehicleDetails.make, vehicleDetails.model)
      : getMarketValueForMoto(vehicleDetails.make, vehicleDetails.model);

    const handleModelChange = (model: string) => {
      handleVehicleDetailChange('model', model);
      const mv = isCar
        ? getMarketValue(vehicleDetails.make, model)
        : getMarketValueForMoto(vehicleDetails.make, model);
      applyRecommendedSumInsured(mv);
    };

    const handleMakeChange = (make: string) => {
      handleVehicleDetailChange('make', make);
      handleVehicleDetailChange('model', '');
      if (sumInsuredSource === 'AUTO') {
        setSumInsured(0);
        setSumInsuredDisplay('');
      }
    };

    const activeAddonSummary = [
      addons.flood && 'Banjir',
      addons.earthquake && 'Gempa',
      addons.riot && 'SRCC',
      addons.paDriver && 'PA Supir',
      addons.tplLimit > 0 && `TPL ${addons.tplLimit / 1_000_000}jt`,
      addons.paPassengerSeats > 0 && `PA ${addons.paPassengerSeats}k`,
    ].filter(Boolean).join(', ');

    const coverageLabel = coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO';
    const ratePct = liveBreakdown ? `${(liveBreakdown.rate * 100).toFixed(2).replace('.', ',')}%` : '';
    const missingForQuote = [
      !vehicleDetails.make && 'merek',
      !vehicleDetails.model && 'model',
      !province && 'provinsi',
      !(sumInsured > 0) && 'nilai pertanggungan',
    ].filter(Boolean) as string[];

    return (
      <div className="space-y-6">
        {/* Jenis kendaraan + pindai STNK: cara tercepat mengisi semua data */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-white/5 p-1.5 shadow-xs">
            {([
              { type: 'CAR' as VehicleType, label: 'Mobil (Roda 4)', icon: Car },
              { type: 'MOTORCYCLE' as VehicleType, label: 'Motor (Roda 2)', icon: Bike },
            ]).map(({ type, label, icon: Icon }) => {
              const active = vehicleType === type;
              return (
                <motion.button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  onClick={() => handleSwitchVehicleType(type)}
                  className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl py-2.5 px-3 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-brand-700 text-white dark:bg-brand-400 dark:text-neutral-950 shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon size={16} strokeWidth={1.75} />
                  <span>{label}</span>
                </motion.button>
              );
            })}
          </div>

          {showStnkCard ? (
            <StepInfoDrawer
              title={stnkScanning ? 'Memindai STNK dengan AI…' : 'Pindai STNK untuk isi otomatis'}
              summary="Opsional. Merek, tahun, plat, rangka dan mesin terisi sendiri."
              defaultOpen={!stnkPrefilled && !vehicleDetails.make}
            >
              <div className="pt-1 space-y-2">
                <StnkCaptureCard
                  onPick={(file: File) => handleStnkScan(file, 'full')}
                  scanning={stnkScanning}
                  secondaryAction={stnkOcrResult || stnkScanning ? undefined : {
                    label: 'Isi Manual',
                    onClick: () => stnkFieldsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  }}
                />
                <StnkOcrNotice result={stnkOcrResult} />
              </div>
            </StepInfoDrawer>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/5">
              <div className="flex items-center gap-2 text-brand-700 dark:text-brand-300 min-w-0">
                <CheckCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <p className="text-[13px] leading-[18px] font-medium truncate">
                  Data kendaraan sudah terisi dari Penawaran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStnkCard(true)}
                className="shrink-0 whitespace-nowrap rounded-xl border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 dark:border-brand-500/40 dark:bg-transparent dark:text-brand-300"
              >
                Pindai STNK
              </button>
            </div>
          )}
        </div>

        {/* 1. Kendaraan */}
        <div ref={stnkFieldsRef} className="scroll-mt-4">
          <SectionCard>
            <SectionHeading index={1} title="Kendaraan" hint="Menentukan nilai pasar dan tarif." />
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              <div>
                <Label>Merek</Label>
                <SearchableSelect
                  value={vehicleDetails.make}
                  options={brandList}
                  onChange={handleMakeChange}
                  placeholder="Pilih merek..."
                />
              </div>
              <div>
                <Label>Model</Label>
                <SearchableSelect
                  value={vehicleDetails.model}
                  options={modelOptions}
                  onChange={handleModelChange}
                  placeholder={vehicleDetails.make ? 'Cari model...' : 'Pilih merek dulu'}
                  disabled={!vehicleDetails.make}
                  allowCustom
                />
              </div>
              <div>
                <Label>Tahun</Label>
                <select
                  value={vehicleDetails.year}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                    handleVehicleDetailChange('year', parseInt(e.target.value, 10))
                  }
                  className={inputCls}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Varian (opsional)</Label>
                <input
                  type="text"
                  value={vehicleDetails.variant}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleVehicleDetailChange('variant', e.target.value)
                  }
                  className={inputCls}
                  placeholder="1.5 G CVT"
                />
              </div>
              {!isCar && (
                <div className="col-span-2">
                  <Label>Penggunaan</Label>
                  <select
                    value={vehicleDetails.usage}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                      handleVehicleDetailChange('usage', e.target.value)
                    }
                    className={inputCls}
                  >
                    {VEHICLE_USAGES.map((u) => (
                      <option key={u.value} value={u.value}>{u.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {autoValue && autoValue > 0 ? (
              <p className="mt-3 flex items-center justify-between rounded-xl bg-neutral-50 px-3 py-2 text-[13px] leading-[18px] font-medium text-neutral-600 dark:bg-white/5 dark:text-neutral-300">
                <span>Nilai pasar</span>
                <span className="font-semibold tabular-nums text-neutral-900 dark:text-white">{formatIDR(autoValue)}</span>
              </p>
            ) : null}
          </SectionCard>
        </div>

        {isCar && (
          <SectionCard>
            <UnderwritingProfileCard value={uwProfile} onChange={setUwProfile} todayIso={todayISO} />
          </SectionCard>
        )}

        {/* 2. Wilayah & nilai pertanggungan */}
        <SectionCard>
          <SectionHeading index={2} title="Wilayah dan nilai" hint="Provinsi menentukan zona tarif OJK." />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <Label inline>Provinsi registrasi</Label>
                {province && <ZoneBadge zone={zone} />}
              </div>
              <select
                value={province}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setProvince(e.target.value)}
                className={inputCls}
              >
                <option value="">Pilih provinsi...</option>
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <Label inline>Uang pertanggungan</Label>
                {vehicleType === 'CAR' && vehicleDetails.make && vehicleDetails.model && (() => {
                  const dbVal = getMarketValue(vehicleDetails.make, vehicleDetails.model);
                  return dbVal && dbVal !== sumInsured ? (
                    <button
                      type="button"
                      onClick={() => { setSumInsured(dbVal); setSumInsuredSource('MANUAL'); setSumInsuredDisplay(dbVal.toLocaleString('id-ID')); }}
                      className="whitespace-nowrap text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline"
                    >
                      Pakai nilai pasar
                    </button>
                  ) : null;
                })()}
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm font-medium">Rp</span>
                <input
                  type="text"
                  value={sumInsuredDisplay}
                  onChange={handleSumInsuredChange}
                  className={`${inputCls} pl-10 tabular-nums`}
                  placeholder="0"
                  inputMode="numeric"
                  aria-label="Uang pertanggungan dalam rupiah"
                />
              </div>
              {vehicleType === 'CAR' && sumInsured > 0 && (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium mt-1.5">
                  Kategori OJK {getVehicleCategory(sumInsured)} · {['','sampai 125 jt','125 sampai 200 jt','200 sampai 400 jt','400 sampai 800 jt','di atas 800 jt'][getVehicleCategory(sumInsured)]}
                </p>
              )}
            </div>
          </div>
        </SectionCard>

        {/* 3. Jaminan + perluasan */}
        <SectionCard>
          <SectionHeading index={3} title="Jaminan" />
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Jenis jaminan">
            {(['COMPREHENSIVE', 'TLO'] as CoverageType[]).map((ct) => {
              const active = coverageType === ct;
              return (
                <motion.button
                  key={ct}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  onClick={() => setCoverageType(ct)}
                  className={`rounded-2xl border-2 px-3.5 py-3 text-left transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-500/15'
                      : 'border-neutral-200 dark:border-white/10 hover:border-brand-300'
                  }`}
                >
                  <p className={`text-[15px] leading-[22px] font-semibold ${active ? 'text-brand-800 dark:text-brand-200' : 'text-neutral-800 dark:text-neutral-100'}`}>
                    {ct === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'}
                  </p>
                  <p className="text-xs leading-4 font-medium text-neutral-500 dark:text-neutral-400 mt-1">
                    {ct === 'COMPREHENSIVE' ? 'Lecet, tabrakan, hingga hilang' : 'Rusak di atas 75% atau hilang'}
                  </p>
                </motion.button>
              );
            })}
          </div>

          {coverageType === 'COMPREHENSIVE' && (
            <div className="mt-4">
              <StepInfoDrawer
                title="Perluasan jaminan (opsional)"
                summary={activeAddonSummary || 'Banjir, gempa, huru-hara, TPL dan PA'}
              >
                <div className="space-y-4 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      ['flood', 'Banjir', '+0,15%'],
                      ['earthquake', 'Gempa/Tsunami', '+0,12%'],
                      ['riot', 'Huru-Hara (SRCC)', '+0,07%'],
                      ['paDriver', 'PA Pengemudi', 'Rp 50rb'],
                    ] as const).map(([key, label, hint]) => {
                      const active = addons[key];
                      return (
                        <motion.button
                          key={key}
                          type="button"
                          aria-pressed={active}
                          whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                          onClick={() => setAddons((p) => ({ ...p, [key]: !p[key] }))}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-brand-700 bg-brand-700 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-neutral-950'
                              : 'border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 text-neutral-700 dark:text-neutral-200 hover:border-neutral-300 dark:hover:border-white/20'
                          }`}
                        >
                          <p className="text-[13px] font-semibold leading-tight">{label}</p>
                          <p className={`text-xs font-medium mt-1 ${active ? 'text-white/80' : 'text-neutral-500'}`}>{hint}</p>
                        </motion.button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>TPL (pihak ketiga)</Label>
                      <select
                        value={addons.tplLimit}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                          setAddons((p) => ({ ...p, tplLimit: parseInt(e.target.value, 10) }))
                        }
                        className={inputCls}
                      >
                        {TPL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>PA penumpang (0–7 kursi)</Label>
                      <input
                        type="number"
                        min={0}
                        max={7}
                        value={addons.paPassengerSeats}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setAddons((p) => ({
                            ...p,
                            paPassengerSeats: Math.min(7, Math.max(0, parseInt(e.target.value, 10) || 0)),
                          }))
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              </StepInfoDrawer>
            </div>
          )}
        </SectionCard>

        {/* Hasil: estimasi premi, fungsi utama layar ini */}
        <section
          aria-live="polite"
          aria-label="Estimasi premi"
          className="rounded-[28px] border border-brand-200/80 bg-white p-5 shadow-lg dark:border-brand-500/25 dark:bg-white/[0.05]"
        >
          <p className="text-2xs font-semibold tracking-[0.02em] text-neutral-500 dark:text-neutral-400">
            Estimasi premi per tahun
          </p>
          {liveBreakdown ? (
            <>
              <p className="mt-1 text-[36px] leading-10 font-bold tracking-[-0.03em] tabular-nums text-neutral-900 dark:text-white">
                {formatIDR(liveBreakdown.total)}
              </p>
              <p className="mt-2 text-[13px] leading-[18px] font-medium text-neutral-500 dark:text-neutral-400">
                {coverageLabel} · tarif OJK {ratePct} · Zona {zone}
              </p>
              <p className="mt-3 border-t border-neutral-100 pt-3 text-xs leading-4 font-medium text-neutral-500 dark:border-white/10 dark:text-neutral-400">
                Sudah termasuk biaya polis dan materai. Harga akhir mengikuti asuransi yang Anda pilih berikutnya.
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-[36px] leading-10 font-bold tracking-[-0.03em] tabular-nums text-neutral-300 dark:text-neutral-600">
                Rp –
              </p>
              <p className="mt-2 text-[13px] leading-[18px] font-medium text-neutral-500 dark:text-neutral-400">
                Lengkapi {missingForQuote.join(', ') || 'data kendaraan'} untuk melihat premi.
              </p>
            </>
          )}
        </section>
      </div>
    );
  };

  // Step 2: Pilih Asuransi — semua rekanan aktif + kelayakan underwriting per produk
  const renderStep2 = () => (
    <SectionCard className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Ketuk asuransi yang memenuhi syarat untuk lanjut ke survei foto.
        </p>
        <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-brand-50 dark:bg-brand-500/15 px-2.5 py-1 text-2xs font-bold text-brand-700 dark:text-brand-300 shrink-0">
          <ShieldCheck size={12} /> Cek syarat otomatis
        </span>
      </div>
      <InsurerChoiceList
        rows={eligibilityRows}
        loading={loadingProducts}
        error={productsError}
        selectedId={selectedInsurerProduct?.id ?? null}
        onSelect={handleSelectInsurer}
        onRetry={() => setProductsReloadKey(k => k + 1)}
        tierCoinRate={tierCoinRate}
        contextLabel={`${coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'} ${vehicleDetails.make} ${vehicleDetails.model} ${vehicleDetails.year}`.trim()}
      />
    </SectionCard>
  );

  // Step 3: Foto & Survei AI (Guidelines collapsed into StepInfoDrawer + Shimmer AI Loader)
  const renderStep3 = () => {
    const score = aiResult?.score ?? 0;
    const scoreBadge =
      score >= 80
        ? { label: 'LAYAK', cls: 'bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-400' }
        : score >= 60
        ? { label: 'PERLU REVIEW', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
        : { label: 'TIDAK MEMENUHI SYARAT', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
    const scoreColor = score >= 80 ? 'text-green-600 dark:text-green-400' : score >= 60 ? 'text-ds-amber' : 'text-rose-500';
    const plateEntry = PLATE_CODES.find(p => p.code === vehicleDetails.plateCode);
    const plateZone = plateEntry ? getZone(plateEntry.province) : null;
    const plateZoneMismatch = plateZone !== null && Boolean(province) && plateZone !== zone;

    return (
      <div className="space-y-4">
        {selectedEvaluation && (nonSurvey || uwRefer) && (
          <div className={`rounded-[20px] border p-3.5 space-y-1 ${nonSurvey ? 'border-brand-200 bg-brand-50/80 dark:border-brand-500/30 dark:bg-brand-500/10' : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-900/20'}`}>
            <p className={`flex items-center gap-1.5 text-xs font-bold ${nonSurvey ? 'text-brand-800 dark:text-brand-200' : 'text-amber-800 dark:text-amber-300'}`}>
              <Info className="w-4 h-4 shrink-0" />
              {nonSurvey ? 'Mobil baru: survei foto boleh dilewati' : 'Order ini akan direview underwriter'}
            </p>
            <p className={`text-2xs leading-relaxed ${nonSurvey ? 'text-brand-800/80 dark:text-brand-200/80' : 'text-amber-700 dark:text-amber-300'}`}>
              {nonSurvey
                ? `BSTK masih dalam batas ${selectedInsurerProduct?.uw_rules?.brand_new_bstk_max_working_days ?? 7} hari kerja. Anda bisa langsung lanjut; order diperiksa admin bersama salinan BSTK sebelum pembayaran dibuka.`
                : 'Pembayaran dibuka setelah underwriter menyetujui. Unggah foto selengkapnya supaya proses lebih cepat.'}
            </p>
          </div>
        )}
        {/* Identitas kendaraan: data administrasi, diisi setelah agen melihat harga dan memilih asuransi */}
        <SectionCard>
          <div className="flex items-start justify-between gap-3">
            <SectionHeading
              title="Identitas kendaraan"
              hint={`${vehicleDetails.make} ${vehicleDetails.model} ${vehicleDetails.year}`.trim() + '. Sesuai STNK.'}
            />
            <button
              type="button"
              onClick={() => setShowIdentityScan(v => !v)}
              aria-expanded={showIdentityScan}
              className="shrink-0 whitespace-nowrap rounded-xl border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 dark:border-brand-500/40 dark:bg-transparent dark:text-brand-300"
            >
              {showIdentityScan ? 'Tutup' : 'Pindai STNK'}
            </button>
          </div>

          {showIdentityScan && (
            <div className="mb-4 space-y-2">
              <StnkCaptureCard
                onPick={(file: File) => handleStnkScan(file, 'identity')}
                scanning={stnkScanning}
              />
              <StnkOcrNotice result={stnkOcrResult} />
            </div>
          )}

          {stnkIdentityNote && (
            <p role="status" className="mb-4 flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-[18px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle size={16} strokeWidth={1.75} className="mt-px shrink-0" />
              {stnkIdentityNote}
            </p>
          )}

          <div className="space-y-4">
            <div>
              <Label>Nomor polisi</Label>
              {/* Grid, bukan flex: inputCls membawa w-full, yang mengalahkan w-20 dan membuat kolom nomor menyusut ke 0. */}
              <div className="grid grid-cols-[6rem_minmax(0,1fr)_5rem] items-center gap-2">
                <div className="min-w-0">
                  <SearchableSelect
                    value={vehicleDetails.plateCode}
                    options={PLATE_CODES.map(p => p.code)}
                    onChange={handlePlateCodeChange}
                    placeholder="Kode"
                  />
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={vehicleDetails.plateNum}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handlePlatePartChange('plateNum', e.target.value.replace(/\D/g, ''))
                  }
                  className={`${inputCls} text-center font-mono font-semibold tracking-widest`}
                  placeholder="1234"
                  aria-label="Nomor plat"
                />
                <input
                  type="text"
                  maxLength={3}
                  value={vehicleDetails.plateSuffix}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handlePlatePartChange('plateSuffix', e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                  }
                  className={`${inputCls} text-center font-mono font-semibold tracking-widest`}
                  placeholder="XYZ"
                  aria-label="Huruf akhir plat"
                />
              </div>
              {plateZoneMismatch && (
                <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                  Plat {vehicleDetails.plateCode} termasuk Zona {plateZone}, sedangkan premi dihitung dengan Zona {zone}. Periksa provinsi di langkah 1.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              {/* Nomor rangka 17 karakter: satu baris penuh agar terbaca utuh di ponsel. */}
              <div className="col-span-2">
                <Label>Nomor rangka</Label>
                <input
                  type="text"
                  value={vehicleDetails.chassis}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleVehicleDetailChange('chassis', e.target.value.toUpperCase())
                  }
                  className={`${inputCls} font-mono`}
                  placeholder="MHF..."
                />
              </div>
              <div>
                <Label>Nomor mesin</Label>
                <input
                  type="text"
                  data-field="engine"
                  value={vehicleDetails.engine}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleVehicleDetailChange('engine', e.target.value.toUpperCase())
                  }
                  className={`${inputCls} font-mono`}
                  placeholder="..."
                />
              </div>
              <div>
                <Label>Warna</Label>
                <input
                  type="text"
                  value={vehicleDetails.color}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleVehicleDetailChange('color', e.target.value)
                  }
                  className={inputCls}
                  placeholder="Hitam, Putih, dll"
                />
              </div>
            </div>
          </div>
        </SectionCard>

        <StepInfoDrawer
          title="Panduan Pengambilan Foto (7 poin)"
          summary="Bersih, terang, plat terlihat, langsung dari kamera"
        >
          <ul className="flex flex-col gap-1.5 pt-1">
            {PHOTO_GUIDELINES.map((g, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <CheckCircle className="w-3.5 h-3.5 text-brand-500 flex-shrink-0 mt-0.5" />
                {g}
              </li>
            ))}
          </ul>
        </StepInfoDrawer>

        <SectionCard>
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-2xs font-black text-slate-500">Foto Kendaraan</p>
            <span className={`text-2xs font-black px-2 py-0.5 rounded-full ${photoCount >= 5 ? 'bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-400' : 'bg-slate-100 text-slate-500'}`}>
              {photoCount}/5 foto
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PHOTO_SLOTS.map((slot) => {
              const preview = photoPreviews[slot.id];
              const validation = photoValidation[slot.id];
              const isLoading = validation?.status === 'LOADING';
              const isInvalid = validation?.status === 'INVALID';
              const isValid = validation?.status === 'VALID';

              return (
                <div
                  key={slot.id}
                  className={`group relative rounded-xl border-2 border-dashed transition-all overflow-hidden aspect-[4/3] ${
                    preview
                      ? isInvalid
                        ? 'border-rose-400 border-solid'
                        : 'border-brand-400 border-solid bg-brand-500/5'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] hover:border-brand-300'
                  }`}
                >
                  {preview ? (
                    <>
                      <img loading="lazy" src={preview} className="absolute inset-0 w-full h-full object-cover" alt={slot.label} />
                      {(isLoading || isInvalid) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-sm z-10">
                          {isLoading && <Loader2 className="w-5 h-5 text-white animate-spin" />}
                          {isInvalid && (
                            <div className="flex flex-col items-center gap-1 px-2 py-1 bg-rose-500/90 rounded-xl">
                              <AlertTriangle className="w-3.5 h-3.5 text-white" />
                              <span className="text-2xs font-black text-white text-center leading-tight">{validation.msg || 'Foto tidak sesuai'}</span>
                            </div>
                          )}
                        </div>
                      )}
                      {isValid && (
                        <div className="absolute top-1.5 right-1.5 bg-green-600 rounded-full p-0.5 z-10">
                          <CheckCircle className="w-3 h-3 text-white" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoFiles(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setPhotoPreviews(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setPhotoValidation(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setAiResult(null);
                        }}
                        className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center text-white z-20"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                      <div className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 bg-black/60 text-white rounded-full text-2xs font-black z-10">{slot.label}</div>
                    </>
                  ) : (
                    <label className="absolute inset-0 flex flex-col items-center justify-center gap-1 cursor-pointer p-2 text-center active:scale-95 transition-transform">
                      <Upload className="w-4 h-4 text-slate-400 group-hover:text-brand-500 transition-colors" />
                      <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 group-hover:text-brand-700 dark:group-hover:text-brand-300">{slot.label}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handlePhotoUpload(file, slot.id, slot.desc);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>

          {photoCount >= 3 && !aiResult && (
            <div className="mt-3">
              {aiScoring ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-center gap-2 text-brand-700 dark:text-brand-300">
                    <Sparkles className="w-4 h-4 animate-pulse" />
                    <p className="text-xs font-bold">Pathy AI sedang memeriksa kondisi bodi & keaslian foto…</p>
                  </div>
                  <FlowCardSkeleton count={1} columns={1} />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <PrimaryBtn onClick={handleRunAI} disabled={!identityComplete}>
                    <Upload className="inline w-3.5 h-3.5 mr-1.5" />
                    Analisa AI ({photoCount} foto)
                  </PrimaryBtn>
                  {!identityComplete && (
                    <p className="text-center text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      Lengkapi identitas kendaraan dulu. Pathy mencocokkan warna dan plat di foto.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          {photoCount < 3 && (
            <p className="mt-2.5 text-center text-2xs text-slate-400">
              Unggah min. 3 foto untuk analisa AI (5 foto memicu analisa otomatis).
            </p>
          )}
        </SectionCard>

        {aiResult && (
          <SectionCard className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className={`text-3xl font-black tabular-nums ${scoreColor}`}>{score}</span>
                <div>
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-2xs font-black ${scoreBadge.cls}`}>
                    {scoreBadge.label}
                  </span>
                  <p className="text-2xs text-slate-400 mt-0.5">Skor Kelayakan Kendaraan</p>
                </div>
              </div>
              {photoCount >= 3 && (
                <SecondaryBtn onClick={handleRunAI}>
                  Coba Analisa Ulang ({photoCount} foto)
                </SecondaryBtn>
              )}
            </div>

            {aiResult.summary && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{aiResult.summary}</p>
            )}

            {aiResult.underwritingReport && (
              <StepInfoDrawer title="Laporan Lengkap Surveyor AI" summary="Ketuk untuk melihat temuan detail">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-2">
                  {aiResult.underwritingReport}
                </p>
                {aiResult.detailedIssues && aiResult.detailedIssues.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {aiResult.detailedIssues.map((issue, i) => (
                      <div
                        key={i}
                        className={`flex items-start gap-2 rounded-xl p-2 text-xs ${
                          issue.severity === 'Severe' ? 'bg-rose-50 dark:bg-rose-900/20' :
                          issue.severity === 'Moderate' ? 'bg-amber-50 dark:bg-amber-900/20' :
                          'bg-slate-50 dark:bg-white/5'
                        }`}
                      >
                        <AlertTriangle className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${issue.severity === 'Severe' ? 'text-rose-500' : issue.severity === 'Moderate' ? 'text-ds-amber' : 'text-slate-400'}`} />
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{issue.part}</span>
                          <span className="text-slate-500 dark:text-slate-400 ml-1">— {issue.description}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </StepInfoDrawer>
            )}

            {aiFlaggedReject && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-500/30 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-black text-xs">
                  <AlertTriangle className="w-4 h-4" />
                  Perlu Dicek Underwriter
                </div>
                {aiResult.rejectionReason && (
                  <p className="text-xs text-amber-800 dark:text-amber-300">{aiResult.rejectionReason}</p>
                )}
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  AI menemukan masalah pada foto, tetapi AI tidak menolak. Order tetap bisa diajukan dan diperiksa underwriter sebelum pembayaran dibuka. Bila fotonya keliru, ganti foto lalu analisa ulang.
                </p>
                <SecondaryBtn onClick={() => setAiResult(null)}>
                  Ganti Foto & Analisa Ulang
                </SecondaryBtn>
              </div>
            )}

            {((isPendingApprovalAgent && !aiFlaggedReject) || aiUnavailable || aiFailed) && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-500/30 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-black text-xs">
                  <AlertTriangle className="w-4 h-4" />
                  {(aiUnavailable || aiFailed) ? 'Analisa AI Tidak Tersedia — Verifikasi Manual' : 'Perlu Persetujuan Manual Admin'}
                </div>
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {isPendingApprovalAgent
                    ? 'Skor AI di bawah 80. Order akan dibuat dengan status SUBMITTED untuk tinjauan admin sebelum pembayaran dibuka.'
                    : 'Analisa foto AI belum berhasil diproses. Anda dapat mencoba analisa ulang atau lanjut dengan verifikasi manual.'}
                </p>
                {(aiUnavailable || aiFailed) && aiResult.error && (
                  <p role="alert" className="rounded-xl bg-amber-100/80 dark:bg-amber-950/50 px-2.5 py-1.5 text-2xs font-semibold text-amber-900 dark:text-amber-200">
                    {aiResult.error}
                  </p>
                )}
              </div>
            )}
          </SectionCard>
        )}
      </div>
    );
  };

  // Step 4: Nasabah (Unified Input, No Old/New Split) + Ringkasan & Pengiriman
  const renderStep4 = () => {
    const breakdown = pricedBreakdown();
    const { code, name } = productInfo(vehicleType, coverageType);
    const cat = vehicleType === 'CAR' ? getVehicleCategory(sumInsured) : null;

    const addonRows: { label: string; amount: number }[] = [
      { label: 'Banjir / Bencana Alam', amount: breakdown.addonsDetail.flood },
      { label: 'Gempa Bumi / Tsunami', amount: breakdown.addonsDetail.earthquake },
      { label: 'Kerusuhan (SRCC)', amount: breakdown.addonsDetail.riot },
      { label: 'TPL', amount: breakdown.addonsDetail.tpl },
      { label: 'PA Pengemudi', amount: breakdown.addonsDetail.paDriver },
      { label: `PA Penumpang (${addons.paPassengerSeats} kursi)`, amount: breakdown.addonsDetail.paPassenger },
    ].filter((r) => r.amount > 0);

    const baseCommRate = Math.min(0.25, selectedInsurerProduct?.base_commission_rate
      ?? productConfig?.base_commission_rate ?? 0.10);
    const configuredMaxDisc = selectedInsurerProduct?.max_discount_rate
      ?? productConfig?.max_discount_rate ?? 0;
    const maxDisc = Math.max(0, Math.min(configuredMaxDisc, baseCommRate));
    const cappedDisc = Math.min(discountRate, maxDisc);
    const effectiveComm = Math.max(0, baseCommRate - cappedDisc);
    const discountAmt = Math.round(breakdown.total * cappedDisc);
    const netPrem = breakdown.total - discountAmt;
    const commAmt = Math.round(breakdown.total * effectiveComm);
    const coins = Math.floor(breakdown.total * tierCoinRate / 1000);
    const grandTotal = breakdown.total + 26000 + deliveryFee;

    return (
      <div className="space-y-4">
        {/* Unified Customer Input Card — NO old/new customer split */}
        <SectionCard className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <User size={18} strokeWidth={1.75} className="text-neutral-500 dark:text-neutral-400" />
              <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-neutral-900 dark:text-white">
                Data pemegang polis
              </h3>
            </div>
            {selectedClient && (
              <button
                type="button"
                onClick={() => {
                  setSelectedClient(null);
                  setCustomerInput({ name: '', phone: '', ktp: '' });
                }}
                className="text-[11px] font-bold text-brand-700 dark:text-brand-300 hover:underline"
              >
                Klien CRM terpilih · Ganti
              </button>
            )}
          </div>

          {/* Instant 1-Tap CRM Quick-Fill Pills (shown automatically when CRM has matching clients) */}
          {suggestedClients.length > 0 && !selectedClient && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Isi cepat dari kontak CRM Anda (atau ketik langsung di bawah):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestedClients.map((c) => (
                  <motion.button
                    key={c.id}
                    type="button"
                    whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                    onClick={() => handleSelectCrmClient(c)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/15 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center text-2xs font-black">
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate max-w-[130px]">{c.name}</span>
                    {c.phone && <span className="text-slate-400 font-medium hidden sm:inline">· {c.phone}</span>}
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label>Nama lengkap</Label>
              <input
                type="text"
                value={customerInput.name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const val = e.target.value;
                  setCustomerInput((p) => ({ ...p, name: val }));
                  if (selectedClient && val !== selectedClient.name) setSelectedClient(null);
                }}
                className={inputCls}
                placeholder="Nama sesuai KTP / STNK"
              />
            </div>
            <div>
              <Label>Nomor HP / WhatsApp</Label>
              <input
                type="tel"
                value={customerInput.phone}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const val = e.target.value;
                  setCustomerInput((p) => ({ ...p, phone: val }));
                  if (selectedClient && val !== selectedClient.phone) setSelectedClient(null);
                }}
                className={inputCls}
                placeholder="08xxxxxxxxxx"
              />
            </div>
            <div>
              <Label>Nomor KTP / NIK (opsional)</Label>
              <input
                type="text"
                value={customerInput.ktp}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setCustomerInput((p) => ({ ...p, ktp: e.target.value }))
                }
                className={inputCls}
                placeholder="16 digit NIK"
                maxLength={16}
              />
            </div>
          </div>

          <p className="text-2xs text-green-600 dark:text-green-400 font-semibold flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            {selectedClient
              ? 'Terhubung dengan data CRM Anda — siap terbitkan polis.'
              : 'Nasabah baru otomatis tersimpan ke CRM Anda tanpa perlu daftar terpisah.'}
          </p>
        </SectionCard>

        {/* Compact Total + Agent Earnings Hero */}
        <SectionCard className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200 font-bold text-2xs px-2.5 py-0.5 rounded-full">
              <FileText className="w-3 h-3" /> {code} — {name}
            </span>
            {selectedInsurerProduct && (
              <span className="inline-flex items-center bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 font-bold text-2xs px-2.5 py-0.5 rounded-full">
                {selectedInsurerProduct.insurer_name ?? selectedInsurerProduct.insurer_code}
              </span>
            )}
            <ZoneBadge zone={zone} />
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-white/5 px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-2xs font-bold text-slate-400">
                Total Premi ({todayISO} s/d {oneYearLater})
              </p>
              <p className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                {formatIDR(grandTotal)}
              </p>
              {discountRate > 0 && (
                <p className="text-2xs text-brand-700 dark:text-brand-300 font-bold">
                  Net Premi Klien: {formatIDR(netPrem)} (Diskon {(discountRate * 100).toFixed(1)}%)
                </p>
              )}
            </div>
            <div className="text-right text-2xs text-slate-400">
              <p>Tarif OJK <strong className="text-slate-700 dark:text-slate-200">{(breakdown.rate * 100).toFixed(2)}%</strong></p>
              {cat && <p>Kategori {cat}</p>}
            </div>
          </div>

          {breakdown.loadingAmount > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 flex items-center justify-between">
              <span className="text-2xs font-bold text-amber-800 dark:text-amber-200">
                Loading usia kendaraan {breakdown.loadingPct}% · sudah termasuk di total
              </span>
              <span className="text-xs font-black text-amber-800 dark:text-amber-200 ag-num">+{formatIDR(breakdown.loadingAmount)}</span>
            </div>
          )}

          {selectedEvaluation && selectedEvaluation.findings.length > 0 && (
            <ul className="space-y-1">
              {selectedEvaluation.findings.map(f => (
                <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-slate-600 dark:text-slate-300">
                  {f.severity === 'REFER'
                    ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-500" />
                    : <Info size={12} className="mt-0.5 shrink-0 text-brand-500" />}
                  {f.message}
                </li>
              ))}
            </ul>
          )}

          {(selectedDeductibles.length > 0 || selectedClauses.length > 0) && (
            <StepInfoDrawer
              title="Syarat & ketentuan polis"
              summary={`${selectedDeductibles.length} risiko sendiri · ${selectedClauses.length} klausula`}
            >
              <div className="space-y-3 pt-1">
                {selectedDeductibles.length > 0 && (
                  <dl className="divide-y divide-slate-100 dark:divide-white/5">
                    {selectedDeductibles.map(d => (
                      <div key={d.label} className="flex items-start justify-between gap-3 py-1.5">
                        <dt className="text-2xs text-slate-600 dark:text-slate-300">{d.label}</dt>
                        <dd className="text-right text-2xs font-semibold text-slate-800 dark:text-slate-100">{d.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {selectedClauses.length > 0 && (
                  <div>
                    <p className="text-2xs font-bold text-slate-500 mb-1">Klausula</p>
                    <p className="text-2xs leading-relaxed text-slate-600 dark:text-slate-300">{selectedClauses.join(' · ')}</p>
                  </div>
                )}
                {selectedSubjectivities.length > 0 && (
                  <div>
                    <p className="text-2xs font-bold text-slate-500 mb-1">Syarat penerimaan</p>
                    <ul className="space-y-1">
                      {selectedSubjectivities.map(x => (
                        <li key={x} className="text-2xs leading-snug text-slate-600 dark:text-slate-300">• {x}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </StepInfoDrawer>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {/* Label di atas, angka di bawah: di lebar ponsel nominal komisi tidak lagi terpotong dua baris. */}
            <div className="rounded-xl bg-neutral-50 px-3 py-2.5 dark:bg-white/5">
              <p className="text-[13px] leading-[18px] font-medium text-neutral-500 dark:text-neutral-400">
                Komisi {(Math.round(effectiveComm * 1000) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[15px] leading-[22px] font-semibold text-brand-700 dark:text-brand-300 tabular-nums">{formatIDR(commAmt)}</p>
            </div>
            <div className="rounded-xl bg-amber-50 px-3 py-2.5 dark:bg-amber-500/10">
              <p className="text-[13px] leading-[18px] font-medium text-ds-amber">Reward koin</p>
              <p className="mt-0.5 text-[15px] leading-[22px] font-semibold text-ds-amber dark:text-amber-400 tabular-nums">{coins.toLocaleString('id-ID')}</p>
            </div>
          </div>
        </SectionCard>

        {/* Compact Delivery Options */}
        <SectionCard className="space-y-3">
          <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-neutral-900 dark:text-white">Pengiriman polis</h3>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'DIGITAL', label: 'Polis Digital', sub: 'GRATIS', icon: Smartphone },
              { id: 'POS_STANDARD', label: 'Pos Reguler', sub: 'Rp 10–15rb', icon: Mail },
              { id: 'POS_OVERNIGHT', label: 'One Night', sub: 'Rp 20–25rb', icon: Package },
            ] as const).map(opt => {
              const Icon = opt.icon;
              const active = deliveryMethod === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => setDeliveryMethod(opt.id)}
                  className={`rounded-xl border-2 p-2.5 text-left transition ${
                    active ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15' : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  <Icon size={15} className={active ? 'text-brand-700 dark:text-brand-300' : 'text-slate-400'} />
                  <p className="text-xs font-black text-slate-800 dark:text-white mt-1 leading-tight">{opt.label}</p>
                  <p className="text-[11px] text-slate-400">{opt.sub}</p>
                </motion.button>
              );
            })}
          </div>

          {deliveryMethod !== 'DIGITAL' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {(['JABODETABEK', 'OUTSIDE'] as const).map(r => (
                <motion.button
                  key={r}
                  type="button"
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => setDeliveryRegion(r)}
                  className={`py-2 rounded-xl border text-2xs font-black transition ${
                    deliveryRegion === r
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-400'
                  }`}
                >
                  {r === 'JABODETABEK' ? 'Jabodetabek' : 'Luar Jabodetabek'}
                </motion.button>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Collapsible full fee breakdown & discount policy note */}
        <StepInfoDrawer
          title="Rincian Biaya & Kebijakan Diskon"
          summary={`Premi dasar ${formatIDR(breakdown.basePremium - breakdown.loadingAmount)}${breakdown.loadingAmount > 0 ? ` + loading ${breakdown.loadingPct}%` : ''} + biaya polis`}
        >
          <div className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
            {/* v2.19.0 — premi dasar tarif OJK dan loading usia ditampilkan terpisah
                supaya setiap baris tetap menjumlah ke Total Premi. */}
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Premi Dasar (tarif OJK)</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{formatIDR(breakdown.basePremium - breakdown.loadingAmount)}</span>
            </div>
            {breakdown.loadingAmount > 0 && (
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Loading usia kendaraan {breakdown.loadingPct}%</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{formatIDR(breakdown.loadingAmount)}</span>
              </div>
            )}
            {addonRows.map((row) => (
              <div key={row.label} className="flex justify-between py-1.5">
                <span className="text-slate-500">{row.label}</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{formatIDR(row.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Biaya Admin + Materai + Aplikasi</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {formatIDR(breakdown.adminFee + breakdown.stampDuty + 6000)}
              </span>
            </div>
            {deliveryFee > 0 && (
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Biaya Kirim Polis</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{formatIDR(deliveryFee)}</span>
              </div>
            )}
          </div>
          {/* Diskon klien: gateway menolak discount_rate tanpa kode promo tervalidasi */}
          <p className="mt-2 pt-2 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-500">
            {maxDisc > 0
              ? `Plafon diskon hingga ${(maxDisc * 100).toFixed(0)}% berlaku lewat kode promo resmi SurePath.`
              : 'Produk ini tidak mendukung diskon.'}
          </p>
        </StepInfoDrawer>
      </div>
    );
  };

  const handlePay = async () => {
    if (!orderId) return;
    setPayLoading(true);
    setPayError('');
    const clientName = customerInput.name.trim();
    const clientPhone = customerInput.phone.trim();
    const clientEmail = selectedClient?.email ?? undefined;
    const { name: productName } = productInfo(vehicleType, coverageType);
    const breakdown = pricedBreakdown();
    const result = await createXenditInvoice({
      order_id: orderId,
      order_number: orderNumber,
      client_name: clientName,
      client_email: clientEmail,
      client_phone: clientPhone || undefined,
      product_name: productName,
      total_premium: breakdown.total + 26000 + deliveryFee,
    });
    setPayLoading(false);
    const safeInvoice = safeAgentUrl(result?.invoice_url);
    if (!safeInvoice) {
      setPayError('Gagal membuat invoice pembayaran. Silakan coba lagi.');
      return;
    }
    setInvoiceUrl(safeInvoice);
    window.open(safeInvoice, '_blank', 'noopener,noreferrer');
  };

  const buildPaymentShareWaUrl = () => {
    const cleanPhone = customerInput.phone.replace(/\D/g, '').replace(/^0/, '62');
    const breakdown = liveBreakdown;
    const totalStr = breakdown ? formatIDR(breakdown.total + 26000 + deliveryFee) : '';
    const msg = encodeURIComponent(
      `Halo ${customerInput.name.trim() || 'Nasabah'},\n\nOrder asuransi ${vehicleDetails.make} ${vehicleDetails.model} (${orderNumber}) sudah tercatat di SurePath.\nTotal Premi: ${totalStr}\n\nSilakan selesaikan pembayaran melalui tautan resmi berikut:\n${invoiceUrl}\n\nTerima kasih.`
    );
    return cleanPhone ? `https://wa.me/${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
  };

  // Step 5: Order Confirmation & Payment (with Shimmer Loader + WA Payment Share)
  const renderStep5 = () => (
    <div className="flex flex-col items-center gap-4 py-2">
      {submitting && (
        <SectionCard className="w-full space-y-3">
          <div className="flex items-center gap-2 text-brand-700 dark:text-brand-300">
            <Sparkles className="w-4 h-4 animate-pulse" />
            <p className="text-xs font-bold">Mengajukan order & mengarsipkan foto survei…</p>
          </div>
          <FlowCardSkeleton count={2} columns={1} />
        </SectionCard>
      )}

      {!submitting && orderError && (
        <SectionCard className="w-full max-w-md text-center space-y-3">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <p className="font-bold text-rose-600 dark:text-rose-400">Gagal Mengajukan Order</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{orderError}</p>
          <SecondaryBtn onClick={onBack}>Kembali ke Beranda</SecondaryBtn>
        </SectionCard>
      )}

      {!submitting && orderNumber && (
        <SectionCard className="w-full max-w-md text-center space-y-4">
          <CheckCircle className="w-14 h-14 text-green-600 dark:text-green-400 mx-auto" />
          <div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white">Order Berhasil Diajukan!</h3>
            <p className="text-slate-400 text-xs mt-1">
              Order Anda sedang direview. Lakukan pembayaran premi untuk melanjutkan proses.
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-white/5 rounded-xl px-5 py-3">
            <p className="text-2xs text-slate-400">Nomor Order</p>
            <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{orderNumber}</p>
          </div>

          {needsManualReview ? (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-500/30 rounded-xl space-y-1.5 text-left">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-black text-xs">
                <AlertTriangle className="w-4 h-4" /> Menunggu Persetujuan
              </div>
              <p className="text-xs text-amber-700/80 dark:text-amber-300/70 leading-relaxed">
                Order diajukan untuk tinjauan manual. Pembayaran dibuka setelah foto dan data kendaraan disetujui admin/penanggung.
              </p>
            </div>
          ) : !invoiceUrl ? (
            <div className="flex flex-col gap-2">
              <PrimaryBtn onClick={handlePay} disabled={payLoading}>
                {payLoading ? (
                  <><Loader2 className="inline w-4 h-4 mr-2 animate-spin" />Membuat Invoice…</>
                ) : (
                  'Bayar Premi Sekarang'
                )}
              </PrimaryBtn>
              {payError && <p className="text-xs text-rose-500">{payError}</p>}
            </div>
          ) : (
            <div className="p-3.5 bg-white border border-slate-200 dark:bg-white/5 dark:border-white/10 rounded-xl text-center space-y-2.5">
              <CheckCircle className="w-7 h-7 text-green-600 dark:text-green-400 mx-auto" />
              <p className="text-xs font-bold text-green-600 dark:text-green-400">Invoice Pembayaran Siap</p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const safe = safeAgentUrl(invoiceUrl);
                    if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
                  }}
                  className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950 text-xs font-bold hover:bg-brand-800 dark:hover:bg-brand-300 transition"
                >
                  Buka Link Pembayaran
                </button>
                <a
                  href={buildPaymentShareWaUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-white text-xs font-bold hover:bg-slate-50 dark:hover:bg-white/10 transition"
                >
                  <Send size={13} /> Kirim Link via WA
                </a>
              </div>
            </div>
          )}

          <SecondaryBtn
            onClick={() => {
              onOrderCreated?.(orderNumber);
              onBack();
            }}
          >
            Kembali ke Beranda
          </SecondaryBtn>
        </SectionCard>
      )}
    </div>
  );

  // ─── StepFlowShell configuration (5 Crisp Vehicle-First Steps) ─────────────

  const visibleSteps = ['Kendaraan', 'Asuransi', 'STNK & Foto', 'Nasabah', 'Bayar'];

  const stepMeta: Record<number, { title: string; subtitle: string; nextLabel?: string; canNext?: boolean }> = {
    1: {
      title: 'Kendaraan & Hitung Premi',
      subtitle: 'Isi data yang menentukan harga. Premi langsung terlihat di bawah.',
      nextLabel: 'Pilih Asuransi',
      canNext: canProceedStep1,
    },
    2: {
      title: 'Pilih Perusahaan Asuransi',
      subtitle: 'Semua rekanan aktif tampil; syarat underwriting tiap asuransi dicek otomatis.',
      nextLabel: 'Lanjut ke Foto',
      canNext: canProceedStep2,
    },
    3: {
      title: 'STNK & Foto Kendaraan',
      subtitle: nonSurveySkip
        ? 'Isi identitas sesuai STNK. Mobil baru dengan BSTK: survei foto opsional.'
        : 'Isi identitas sesuai STNK, lalu unggah 5 sudut kendaraan untuk dinilai Pathy AI.',
      nextLabel: needsManualReview ? 'Lanjut (Review Manual)' : 'Isi Data Nasabah',
      canNext: canProceedStep3,
    },
    4: {
      title: 'Nasabah & Ringkasan',
      subtitle: 'Ketik data pemegang polis atau ketuk kontak CRM — nasabah baru tersimpan otomatis.',
      nextLabel: 'Ajukan & Lanjut Bayar',
      canNext: canProceedStep4 && identityComplete,
    },
    5: {
      title: 'Konfirmasi & Pembayaran',
      subtitle: 'Order polis kendaraan siap dibayar atau dibagikan ke nasabah.',
    },
  };

  const currentMeta = stepMeta[step] ?? stepMeta[1];
  const shellStepIndex = Math.min(Math.max(0, step - 1), visibleSteps.length - 1);

  const handleBack = () => {
    if (step === 5 || step <= 1) {
      onBack();
    } else {
      setStep((s) => s - 1);
    }
  };

  const handleStepSelect = (idx: number) => {
    if (step === 5) return;
    setStep(idx + 1);
  };

  const renderCurrentStep = () => {
    switch (step) {
      case 1: return renderStep1();
      case 2: return renderStep2();
      case 3: return renderStep3();
      case 4: return renderStep4();
      case 5: return renderStep5();
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-ds-card2 dark:bg-ds-card px-4 pt-3">
      <StepFlowShell
        intentLabel={vehicleType === 'CAR' ? 'Beli Polis · Mobil' : 'Beli Polis · Motor'}
        intentTone="emerald"
        title={currentMeta.title}
        subtitle={currentMeta.subtitle}
        steps={visibleSteps}
        currentStep={shellStepIndex}
        onBack={handleBack}
        onStepSelect={step < 5 ? handleStepSelect : undefined}
        onNext={step >= 1 && step <= 4 ? () => setStep((s) => s + 1) : undefined}
        nextLabel={currentMeta.nextLabel}
        nextDisabled={currentMeta.canNext === false}
        hideFooter={step === 5}
        livePremiumLabel={step >= 4 ? 'Total Bayar' : 'Est. Premi'}
        livePremiumValue={
          liveBreakdown
            ? formatIDR(step >= 4 ? liveBreakdown.total + 26000 + deliveryFee : liveBreakdown.total)
            : undefined
        }
        livePremiumSub={selectedInsurerProduct?.insurer_name ?? (coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO')}
      >
        {renderCurrentStep()}
      </StepFlowShell>
    </div>
  );
};

export default VehicleUnderwritingWizard;
