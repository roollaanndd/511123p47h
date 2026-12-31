import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { User, Upload, CheckCircle, AlertTriangle, XCircle, Loader2, FileText, Mail, Package, Smartphone, ShieldCheck, Car, Bike, Info, Eye, EyeOff, Percent, X, Camera, ClipboardList, ImagePlus, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import SearchableSelect from '../car-wizard/SearchableSelect';
import { Language } from '../../types';
import { validateVehiclePhoto, SurveyAnalysisResult } from '../../services/geminiService';
import { pathyAnalyzeVehiclePhotos } from '../../services/pathyVision';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { StnkCaptureCard, StnkOcrNotice } from '../shared/StnkScanCard';
import { listWords, missingVehicleFields, vehicleFromStnk, vehicleValue } from '../../services/stnkVehicle';
import type { VehicleMatchCandidate } from '../../services/quickQuote';
import {
  calcPremium, getZone, getVehicleCategory, PROVINCES,
  VEHICLE_USAGES, TPL_OPTIONS, ZONE_LABELS,
  type VehicleType, type CoverageType, type Zone, type AddOns,
} from '../../services/ojkRates';
import {
  CAR_BRANDS, getModelsForBrand,
  MOTO_BRANDS, getModelsForMotoBrand,
} from '../../services/vehicleDatabase';
import {
  createPolicyOrder, addNotification, getProductConfig,
  listPurchasableInsurerProducts, addClient,
  type SpClient, type SpProductConfig, type SpInsurerProduct,
} from '../../services/supabaseService';
import { createXenditInvoice } from '../../services/paymentService';
import { attachOrderDocuments } from '../../services/orderDocuments';
import { getOrderCapabilities } from '../../services/orders';
import { effectivePriorInsurer, priorPolicySkipsPhotos, resolvePriorPolicyWaiver } from '../../services/priorPolicyWaiver';
import type { KtpOcrResult } from '../../services/ktpOcr';
import { restartCoach } from './coach/coachState';
import PolicyholderKycFields, { EMPTY_KYC_FORM, HolderTypeSwitch, type KycFormState } from './purchase/PolicyholderKycFields';
import PolicyTermsCard, { EMPTY_DECLARATIONS, formatDateId, type DeclarationState } from './purchase/PolicyTermsCard';
import SppaHandoffPanel from './purchase/SppaHandoffPanel';
import {
  addDaysISO, allDeclared, birthDateFromNik, isStartDateAllowed, isValidNik,
  jakartaTodayISO, looksLikeCompanyName, startDateBounds, validateInsuredKyc,
  SPPA_DECLARATIONS, type HolderType,
} from '../../supabase/functions/_shared/insuredKyc';
import { allowedTermYears, policyEndISO, termSchedule } from '../../supabase/functions/_shared/policyTerm';
import { combineTermBreakdowns } from '../../services/policyTermPricing';
import { safeAgentUrl } from '../../services/agentSecurity';
import { stripAgentContactFromClient } from '../../supabase/functions/_shared/clientContact';
import { formatIDR } from '../car-wizard/WizardUI';
import { PremiumLinesList } from '../shared/PremiumLinesList';
import { buildPremiumLines } from '../../services/premiumLines';
import StepFlowShell, { StepInfoDrawer, FlowCardSkeleton } from '../shared/StepFlowShell';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import SurveyPhotoFindings from '../shared/SurveyPhotoFindings';
import SurveySlotGuide from './purchase/SurveySlotGuide';
import UnderwritingProfileCard, {
  DEFAULT_UW_PROFILE, isUwProfileComplete, legacyUsageFor, type UwProfile,
} from './purchase/UnderwritingProfileCard';
import InsurerChoiceList, { estimatedRowTotal, type InsurerChoiceRow } from './purchase/InsurerChoiceList';
import BukitHero, { AgHeroScene, useDayPart } from './ui/BukitHero';
import WaitCard from './game/WaitCard';
import AgStepHeader from './ui/AgStepHeader';
import StnkScanHero from './ui/StnkScanHero';
import StnkReadCard from './ui/StnkReadCard';
import { useFocusBar } from './ui/focusBar';
import { AgBottomSheet } from './ui/kit';
import { usePartnerReady } from './ready/partnerReady';
import AgIcon, { type AgIconName } from './ui/AgIcon';
import { assessInsurerProduct, applyUwLoading, sortByEligibility } from '../../services/purchaseEligibility';
import { applyInsurerFees } from '../../services/insurerFees';
import { useMyTierCoinRate } from '../../hooks/useMyTierCoinRate';
import { premiumBase } from '../../supabase/functions/_shared/agentEarnings';
import { AGENT_APPLICATION_FEE } from '../../services/agentFees';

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
    /** v2.35.0 — asuransi yang dipilih di Penawaran (dipilih ulang otomatis). */
    insurerId?: string;
    insurerProductId?: string;
    /** Foto STNK dari Hitung cepat, ikut diarsipkan ke order tanpa memindai ulang. */
    stnkFile?: File | null;
  };
  onBack: () => void;
  onOrderCreated?: (orderNumber: string) => void;
  /** Tombol "Selesai" setelah order terkirim; tanpa ini sama dengan onBack. */
  onDone?: () => void;
  /** Membuka game "Sambil menunggu" setelah order terkirim. Kosong = kartunya tidak tampil. */
  onPlay?: () => void;
  /**
   * Dibuka dari layar lain di alur yang sama (Hitung cepat, Penawaran): panah di
   * langkah pertama kembali ke sana. Tanpa ini tombol kiri menutup alurnya.
   */
  nested?: boolean;
  /** Jalan lain di layar pertama saat dibuka dari pintu Jual (PintuJual.tsx). */
  jalanLain?: (jenis: VehicleType) => React.ReactNode;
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

// v2.36 — urutan dan nama sisi mengikuti permintaan pemilik: depan, kiri,
// kanan, belakang, interior. Id 'dashboard' dipertahankan (server memetakannya
// ke slot interior) supaya order lama dan arsip foto tetap terbaca.
const PHOTO_SLOTS = [
  { id: 'front',     label: 'Depan',      desc: 'Bagian depan kendaraan',         hint: 'Seluruh muka mobil dan plat depan terbaca' },
  { id: 'left',      label: 'Sisi Kiri',  desc: 'Samping kiri kendaraan',         hint: 'Dari samping kiri, ujung depan sampai belakang masuk' },
  { id: 'right',     label: 'Sisi Kanan', desc: 'Samping kanan kendaraan',        hint: 'Dari samping kanan, ujung depan sampai belakang masuk' },
  { id: 'back',      label: 'Belakang',   desc: 'Bagian belakang kendaraan',      hint: 'Seluruh bagian belakang dan plat belakang terbaca' },
  { id: 'dashboard', label: 'Interior',   desc: 'Bagian dalam / kabin kendaraan', hint: 'Dashboard, setir, dan panel instrumen dari kursi belakang' },
] as const;
/** Slot server (front/left/right/back/interior) ke id kotak foto di wizard. */
const WIZARD_SLOT_FOR_SERVER: Record<string, string> = { interior: 'dashboard' };

const PHOTO_GUIDELINES = [
  'Kendaraan dalam kondisi bersih sebelum difoto',
  'Tidak ada objek yang menghalangi kendaraan',
  'Pencahayaan terang dan merata (tidak di malam hari)',
  'Tidak di dalam basement atau tempat gelap',
  'Plat nomor kendaraan harus terlihat jelas',
  'Foto asli dari kamera atau galeri, diambil dalam 5 hari terakhir. Bukan screenshot, foto layar, hasil edit, atau foto dari internet',
  'Pastikan seluruh bodi kendaraan terlihat dari sudut yang diminta',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const currentYear = new Date().getFullYear();

const YEARS: number[] = [];
for (let y = currentYear; y >= 2000; y--) YEARS.push(y);

// Tanggal hari ini menurut WIB (bukan UTC), sama dengan server.
const todayISO = jakartaTodayISO();
/** v2.27.0 — biaya layanan aplikasi, ditagih dan tampil sebagai baris sendiri.
 *  Nilainya di services/agentFees.ts supaya Hitung cepat memakai angka yang sama. */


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

const HIDE_COMM_STORAGE_KEY = 'sp_agent_hide_comm';

const ZoneBadge: React.FC<{ zone: Zone }> = ({ zone }) => (
  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-emerald-50 text-brand-700 border border-emerald-200/70 dark:bg-brand-500/15 dark:text-brand-300 dark:border-brand-500/25">
    {ZONE_LABELS[zone]}
  </span>
);

const SectionCard: React.FC<{ children: React.ReactNode; className?: string; coachDone?: string }> = ({ children, className = '', coachDone }) => (
  <div data-coach-done={coachDone} className={`bg-white dark:bg-white/[0.04] rounded-2xl border border-neutral-200/80 dark:border-white/10 p-4 sm:p-5 shadow-xs ${className}`}>
    {children}
  </div>
);

/** Label kolom (Footnote 13/18, berat 500). `inline` = tanpa jarak bawah, untuk baris label + aksi. */
const Label: React.FC<{ children: React.ReactNode; inline?: boolean }> = ({ children, inline }) => (
  <label className={`block text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300 ${inline ? '' : 'mb-1.5'}`}>
    {children}
  </label>
);

/** Judul seksi dalam kartu: ikon kertas + Headline 17/24 + petunjuk 13/18.
 *  v2.80.0: tanpa nomor, supaya tidak tertukar dengan nomor langkah di bar atas. */
const SectionHeading: React.FC<{ icon?: AgIconName; title: string; hint?: string }> = ({ icon, title, hint }) => (
  <div className={`mb-4 flex gap-2.5 ${hint ? 'items-start' : 'items-center'}`}>
    {icon && <AgIcon name={icon} paper size={30} managedId={false} />}
    <div className="min-w-0">
      <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-neutral-900 dark:text-white">{title}</h3>
      {hint && <p className="mt-0.5 text-[13px] leading-[18px] font-medium text-neutral-500 dark:text-neutral-400">{hint}</p>}
    </div>
  </div>
);

const inputCls =
  'w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 py-3 text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-brand-500 text-base transition-colors';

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
    className="bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950 hover:bg-emerald-800 dark:hover:bg-emerald-300 disabled:opacity-40 rounded-xl font-semibold px-5 py-2.5 transition-colors text-xs"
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
    className="bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/20 text-neutral-800 dark:text-neutral-200 rounded-xl px-5 py-2.5 font-semibold text-xs transition-colors"
  >
    {children}
  </button>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const VehicleUnderwritingWizard: React.FC<Props> = ({
  agentId,
  agent,
  clients,
  lang,
  initialVehicleType,
  initialQuote,
  onBack,
  onOrderCreated,
  onDone = onBack,
  onPlay,
  nested = false,
  jalanLain,
}) => {
  const reduceMotion = useReducedMotion();
  const dayPart = useDayPart();

  // ── 5-Step Vehicle-First Purchase Journey ──
  // Step 1: Kendaraan & Premi (Mobil/Motor + STNK + specs/plat/UP + jaminan/perluasan + profil risiko)
  // Step 2: Pilih Asuransi (sort + bandingkan premi/komisi/OR + pilih sadar tanpa loncat tak sengaja)
  // Step 3: STNK & Foto (identitas ringkas + 5 sudut kendaraan + analisa Pathy AI)
  // Step 4: Nasabah, Diskon & Ringkasan (CRM quick-fill + diskon agen + rekap pra-submit + pengiriman)
  // Step 5: Bayar (order dibuat + 1-tap buat & kirim link WA / bayar sekarang)
  const [step, setStep] = useState(1);
  // Mitra baru melengkapi akunnya di antara harga dan foto: penawarannya sudah
  // terlihat, dan nasabah belum difoto untuk order yang akan ditolak.
  const { beforeOrder } = usePartnerReady();
  const moveTo = (next: number) => {
    if (step < 3 && next >= 3) beforeOrder(() => setStep(next));
    else setStep(next);
  };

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

  // ── v2.35.0 — KYC pemegang polis, periode polis dan pernyataan SPPA ──
  const kycFromClient = (c: SpClient | null): KycFormState => ({
    ...EMPTY_KYC_FORM,
    email: c?.email ?? '',
    address: c?.address ?? '',
    occupation: c?.occupation ?? '',
    birthDate: c?.ktp && isValidNik(c.ktp) ? birthDateFromNik(c.ktp) ?? '' : '',
  });
  const [kycForm, setKycForm] = useState<KycFormState>(() => kycFromClient(initialMatchedClient));
  // v2.105.0 — pemegang polis perusahaan memakai NPWP sebagai pengganti KTP.
  // Pilihannya baru tampil bila server sudah mendukungnya (getOrderCapabilities).
  const [holderType, setHolderType] = useState<HolderType>('PERSONAL');
  const [npwp, setNpwp] = useState('');
  const [companyHolderSupported, setCompanyHolderSupported] = useState(false);
  useEffect(() => {
    let alive = true;
    getOrderCapabilities().then((c) => { if (alive) setCompanyHolderSupported(c.companyHolderNpwp); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const companyHolder = companyHolderSupported && holderType === 'COMPANY';
  // Dokumen yang gagal diarsipkan setelah order dibuat, ditampilkan di layar selesai.
  const [attachFailed, setAttachFailed] = useState<string[]>([]);
  const [ktpFile, setKtpFile] = useState<File | null>(null);
  const [ktpPreview, setKtpPreview] = useState<string | null>(null);
  const [policyStart, setPolicyStart] = useState<string>(todayISO);
  // v2.53.0 — masa pertanggungan (tahun). >1 hanya mobil baru + OONA.
  const [policyTermYears, setPolicyTermYears] = useState<number>(1);
  const [declarations, setDeclarations] = useState<DeclarationState>(EMPTY_DECLARATIONS);
  // Berkas asli STNK (dari pindai) dan BSTK mobil baru, ikut diarsipkan ke order.
  const [stnkFile, setStnkFile] = useState<File | null>(initialQuote?.stnkFile ?? null);
  const [bstkFile, setBstkFile] = useState<File | null>(null);
  // v2.105.0 — mobil baru yang belum punya STNK: cukup BAST/BSTK, tanpa plat dan
  // tanpa 5 foto (bila asuransinya menerima non-survei). Mobil baru yang sudah
  // punya STNK tetap wajib foto.
  const [noStnkYet, setNoStnkYet] = useState(false);
  const [optionalPhotosOpen, setOptionalPhotosOpen] = useState(false);
  // v2.49.0 — copy polis periode sebelumnya: foto survei jadi opsional. Produk
  // dan asal polis yang diterima diatur admin (bawaan: OONA saja).
  const [priorPolicyFile, setPriorPolicyFile] = useState<File | null>(null);
  const [priorPolicyInsurer, setPriorPolicyInsurer] = useState('');

  // ── Step 1: Vehicle Details ──
  // v2.7.50 — plat/rangka/mesin/warna ikut di-prefill dari hasil pindai STNK
  // di Penawaran (initialQuote), jadi mitra hanya melengkapi yang belum ada.
  const parsedPlate = initialQuote?.plate?.match(/^([A-Z]{1,2})\s+(\d{1,4})\s+([A-Z]{1,3})$/);
  const [vehicleDetails, setVehicleDetails] = useState({
    make: initialQuote?.brand ?? '',
    model: initialQuote?.model ?? '',
    // 0 = belum dipilih. Mengisi tahun ini diam-diam membuat mobil lama dihitung
    // sebagai mobil baru (v2.79.0).
    year: initialQuote?.year ?? 0,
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
  // STNK di sana), jadi mitra cukup memeriksa/melengkapi field di bawahnya.
  // v2.76.0 — tanpa bawaan itu, jual polis dibuka dengan kartu Foto STNK;
  // formulirnya baru tampil setelah STNK terbaca atau mitra memilih isi sendiri.
  const stnkPrefilled = Boolean(initialQuote?.brand && initialQuote?.model);
  const [entryView, setEntryView] = useState<'scan' | 'form'>(stnkPrefilled ? 'form' : 'scan');
  const [stnkPreview, setStnkPreview] = useState<string | null>(null);
  const [identityEditing, setIdentityEditing] = useState(false);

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
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [addons, setAddons] = useState<AddOns>({
    flood: initialQuote?.addons?.flood ?? false,
    earthquake: initialQuote?.addons?.earthquake ?? false,
    riot: initialQuote?.addons?.riot ?? false,
    terrorism: initialQuote?.addons?.terrorism ?? false,
    tplLimit: initialQuote?.addons?.tplLimit ?? 0,
    paDriver: initialQuote?.addons?.paDriver ?? false,
    paPassengerSeats: initialQuote?.addons?.paPassengerSeats ?? 0,
    authorizedWorkshop: initialQuote?.addons?.authorizedWorkshop ?? false,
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
  const quoteInsurerApplied = useRef(false);

  // ── Step 3: Photo + AI ──
  const [photoFiles, setPhotoFiles] = useState<Record<string, File>>({});
  const [photoPreviews, setPhotoPreviews] = useState<Record<string, string>>({});
  const [photoValidation, setPhotoValidation] = useState<Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>>({});
  const [aiScoring, setAiScoring] = useState(false);
  const [aiResult, setAiResult] = useState<SurveyAnalysisResult | null>(null);

  // ── Step 4: Discount & Delivery ──
  const [productConfig, setProductConfig] = useState<SpProductConfig | null>(null);
  // Diskon mitra (0.00 – maxDiscount), selalu dibatasi min(max_discount_rate produk,
  // komisi produk, 25%) di client dan diverifikasi ulang secara otoritatif oleh server.
  const [discountRate, setDiscountRate] = useState(initialQuote?.discountRate ?? 0);
  // v2.22.1 — koin hanya dari tarif tier agen (estimasi; server yang menentukan).
  const tierCoinRate = useMyTierCoinRate();
  const [deliveryMethod, setDeliveryMethod] = useState<'DIGITAL' | 'POS_STANDARD' | 'POS_OVERNIGHT'>('DIGITAL');
  const [deliveryRegion, setDeliveryRegion] = useState<'JABODETABEK' | 'OUTSIDE'>('JABODETABEK');
  const [hideComm, setHideComm] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(HIDE_COMM_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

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

  /** Isi nilai pertanggungan dari harga pasar, kecuali mitra sudah mengetiknya. */
  const followMarketValue = (type: VehicleType, make: string, model: string, year: number, force = false) => {
    if (sumInsuredSource === 'MANUAL' && !force) return;
    const value = vehicleValue(type, make, model, year) ?? 0;
    setSumInsuredSource('AUTO');
    setSumInsured(value);
    setSumInsuredDisplay(value > 0 ? value.toLocaleString('id-ID') : '');
  };

  /** Merek, tipe, dan tahun menentukan nilai pasar, jadi ketiganya lewat sini. */
  const changeVehicle = (patch: Partial<{ make: string; model: string; year: number }>) => {
    const next = { ...vehicleDetails, ...patch };
    setVehicleDetails((prev) => ({ ...prev, ...patch }));
    followMarketValue(vehicleType, next.make, next.model, Number(next.year) || 0);
  };

  // ── STNK AI OCR — auto-fill vehicle details from a photographed STNK ──────
  // Calls the same extractStnkOcr service the customer wizard uses. Fills
  // every field it can read; surfaces a warning banner with the per-field
  // validation result so the agent knows what to double-check.
  const [stnkScanning, setStnkScanning] = useState(false);
  const [stnkOcrResult, setStnkOcrResult] = useState<StnkOcrResult | null>(null);
  const [stnkIdentityNote, setStnkIdentityNote] = useState('');
  const [stnkScanError, setStnkScanError] = useState('');
  const [showIdentityScan, setShowIdentityScan] = useState(false);
  /** Tipe yang mirip dengan STNK, ditawarkan saat tipenya belum pasti. */
  const [stnkCandidates, setStnkCandidates] = useState<VehicleMatchCandidate[]>([]);
  const [stnkKindNote, setStnkKindNote] = useState('');

  const clearSurveyPhotos = () => {
    setPhotoFiles({});
    setPhotoPreviews({});
    setPhotoValidation({});
    setAiResult(null);
  };

  /**
   * Pindai STNK. Mode 'full' (langkah 1) mengisi semua data, termasuk yang
   * menentukan harga. Mode 'identity' (langkah 3, setelah asuransi dipilih)
   * hanya mengisi plat, rangka, mesin dan warna supaya premi dan kelayakan
   * yang sudah dilihat agen tidak berubah diam-diam; bila merek di STNK
   * berbeda, agen diberi tahu untuk memeriksa langkah 1.
   */
  const handleStnkScan = async (file: File, mode: 'full' | 'identity' = 'full') => {
    setStnkScanning(true);
    setStnkOcrResult(null);
    setStnkIdentityNote('');
    setStnkScanError('');
    setStnkFile(file);
    // Pratinjau dari salinan byte dengan tipe tetap, sama seperti Hitung cepat.
    const previewMime = file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    if (mode === 'full') {
      void file.arrayBuffer()
        .then((buf) => setStnkPreview(URL.createObjectURL(new Blob([buf], { type: previewMime }))))
        .catch(() => setStnkPreview(null));
    }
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
        setStnkPreview(null);
        return;
      }

      if (mode === 'identity') {
        // Langkah 3: premi sudah dipilih, jadi hanya identitas yang diisi. Bila
        // STNK-nya menyebut kendaraan lain, mitra diminta memeriksa langkah 1.
        const differs = [
          result.brand && vehicleDetails.make && result.brand.toUpperCase() !== vehicleDetails.make.toUpperCase()
            && `merek ${result.brand}, sedangkan di langkah 1 ${vehicleDetails.make}`,
          result.year && Number(vehicleDetails.year) && result.year !== Number(vehicleDetails.year)
            && `tahun ${result.year}, sedangkan di langkah 1 ${vehicleDetails.year}`,
        ].filter(Boolean);
        if (differs.length > 0) {
          setStnkIdentityNote(`STNK menyebut ${differs.join(', dan ')}. Periksa langkah 1 supaya premi sesuai.`);
        }
        const read = vehicleFromStnk(result, vehicleType, PROVINCES);
        setVehicleDetails((prev) => ({
          ...prev,
          color: read.color || prev.color,
          chassis: read.chassis || prev.chassis,
          engine: read.engine || prev.engine,
          ...(read.plate ? { plate: read.plate, plateCode: read.plateCode, plateNum: read.plateNum, plateSuffix: read.plateSuffix } : {}),
        }));
        return;
      }

      // Langkah 1: STNK ini menggantikan SEMUA isian kendaraan. Yang tidak
      // terbaca dikosongkan, supaya data kendaraan sebelumnya tidak tertinggal.
      const read = vehicleFromStnk(result, vehicleType, PROVINCES);
      if (read.kindSwitched) setVehicleType(read.kind);
      setStnkKindNote(read.kindSwitched
        ? `STNK ini milik ${read.kind === 'CAR' ? 'mobil' : 'motor'}, jadi jenisnya dipindah ke ${read.kind === 'CAR' ? 'Mobil' : 'Motor'}.`
        : '');
      setStnkCandidates(read.candidates);
      setVehicleDetails((prev) => ({
        ...prev,
        make: read.make, model: read.model, year: read.year, variant: '',
        plate: read.plate, plateCode: read.plateCode, plateNum: read.plateNum, plateSuffix: read.plateSuffix,
        chassis: read.chassis, engine: read.engine, color: read.color,
      }));
      setProvince(read.province);
      followMarketValue(read.kind, read.make, read.model, read.year, true);
      // v2.105.0 — STNK dipakai: kendaraan sudah ber-STNK, jadi foto survei
      // wajib walau mobil baru. Nama pemilik mengisi nama pemegang polis bila
      // masih kosong; pemilik berbadan usaha (PT/CV) memilih mode perusahaan.
      setNoStnkYet(false);
      const owner = (result.ownerName ?? '').trim();
      if (owner) {
        setCustomerInput((prev) => (prev.name.trim() ? prev : { ...prev, name: owner }));
        if (looksLikeCompanyName(owner)) setHolderType('COMPANY');
      }
      // Foto survei milik kendaraan sebelumnya tidak boleh ikut ke STNK baru.
      if (vehicleDetails.plate && read.plate !== vehicleDetails.plate) clearSurveyPhotos();
      if (mode === 'full') {
        setEntryView('form');
        window.scrollTo?.({ top: 0, behavior: 'auto' });
      }
    } catch (e) {
      console.error('STNK OCR scan failed:', e);
      if (mode === 'full') {
        setStnkPreview(null);
        setStnkScanError('Pemindaian gagal. Periksa koneksi lalu coba lagi, atau isi data kendaraan sendiri.');
      }
    } finally {
      setStnkScanning(false);
    }
  };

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

  /** Di Langkah 1, memilih kode plat langsung menyinkronkan Provinsi & Zona OJK. */
  const handleStep1PlateCodeChange = useCallback((code: string) => {
    setVehicleDetails(prev => {
      const combined = [code, prev.plateNum, prev.plateSuffix].filter(Boolean).join(' ');
      return { ...prev, plateCode: code, plate: combined };
    });
    const entry = PLATE_CODES.find(p => p.code === code);
    if (entry) setProvince(entry.province);
  }, []);

  const toggleHideComm = useCallback(() => {
    setHideComm(prev => {
      const next = !prev;
      try {
        window.sessionStorage.setItem(HIDE_COMM_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // private mode / restricted storage
      }
      return next;
    });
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
    const entries = Object.entries(photoFiles) as Array<[string, File]>;
    if (entries.length < 3) return;
    setAiScoring(true);
    setAiResult(null);
    try {
      // v2.26.0 — berkas asli dikirim apa adanya: nama berkas, tanggal ambil,
      // GPS dan penanda AI dibaca dari berkas itu sebelum dikompres.
      const images = entries.map(([id, file]) => ({ id, file }));
      const result = await pathyAnalyzeVehiclePhotos(images, {
        brand: vehicleDetails.make,
        model: vehicleDetails.model,
        color: vehicleDetails.color,
        plate: vehicleDetails.plate,
        chassis: vehicleDetails.chassis,
      });
      setAiResult(result);
    } finally {
      setAiScoring(false);
    }
  }, [photoFiles, vehicleDetails.make, vehicleDetails.model, vehicleDetails.color, vehicleDetails.plate, vehicleDetails.chassis]);

  // ─── Auto-run AI when all 5 photos are uploaded ───────────────────────────

  const photoCount = Object.keys(photoFiles).length;
  // v2.23.1 — identitas kendaraan (plat, rangka, mesin, warna) kini diisi di
  // langkah 3 bersama foto. Pathy AI mencocokkan foto dengan warna dan plat,
  // jadi analisa otomatis menunggu identitas lengkap.
  const brandNewNoStnk = vehicleType === 'CAR' && uwProfile.isBrandNew && noStnkYet;
  const identityComplete = Boolean(
    (brandNewNoStnk || (vehicleDetails.plateCode && vehicleDetails.plateNum && vehicleDetails.plateSuffix)) &&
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
        // v2.35.0 — asuransi dari Penawaran dipilih otomatis, sekali saja.
        // Bila ternyata tidak memenuhi syarat (DECLINE), efek di bawah
        // melepaskannya lagi dan agen memilih sendiri.
        if (!quoteInsurerApplied.current && (initialQuote?.insurerProductId || initialQuote?.insurerId)) {
          quoteInsurerApplied.current = true;
          const fromQuote = products.find(p => p.id === initialQuote?.insurerProductId)
            ?? products.find(p => p.insurer_id === initialQuote?.insurerId);
          if (fromQuote) {
            setSelectedInsurerProduct(prev => prev ?? fromQuote);
            const commCap = Math.min(0.25, fromQuote.base_commission_rate ?? 0);
            const prodCap = Math.max(0, Math.min(fromQuote.max_discount_rate ?? 0, commCap));
            setDiscountRate(prev => Math.max(0, Math.min(prev, prodCap)));
          }
        }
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
        const clientKtp = companyHolder ? '' : customerInput.ktp.trim();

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
              email: kycForm.email.trim() || undefined,
              address: kycForm.address.trim() || undefined,
              occupation: kycForm.occupation || undefined,
              status: 'PROSPECT',
            }).catch(() => {});
          }
        }

        const breakdown = pricedBreakdown();
        const { code: productCode, name: productName } = productInfo(vehicleType, coverageType);

        // Commission & coin calculations — insurer product rates take priority
        const priced = agentPricing(breakdown);
        const cappedDiscountRate = priced.discountRateApplied;
        const effectiveCommRate = priced.effectiveCommRate;
        const discountAmount = priced.discountAmount;
        // The client discount is funded from commission; keep the premium breakdown intact
        // for insurer accounting, while the displayed client net is reduced by the same amount.
        const netPremium = breakdown.total - discountAmount;
        // v2.29.0 — komisi & koin dari premi saja (premi pokok + perluasan).
        const commissionAmount = Math.round(priced.premiumBase * effectiveCommRate);
        const coinReward = Math.floor(priced.premiumBase * tierCoinRate / 1000);

        const uwDecision = selectedEvaluation;
        // v2.35.0 — data pemegang polis + pernyataan SPPA untuk cetak SPPA,
        // ekspor admin/asuransi dan pengiriman e-polis.
        const insured = {
          holder_type: companyHolder ? 'COMPANY' : 'PERSONAL',
          name: clientName,
          nik: clientKtp,
          npwp: companyHolder ? npwp : '',
          phone: clientPhone,
          email: kycForm.email.trim(),
          birth_date: kycForm.birthDate,
          occupation: kycForm.occupation,
          address: kycForm.address.trim(),
          city: kycForm.city.trim(),
          postal_code: kycForm.postalCode.trim(),
        };
        const insuredClean = Object.fromEntries(Object.entries(insured).filter(([, v]) => v));
        const vehicleDetailsWithAI = {
          ...vehicleDetails,
          chassis_number: vehicleDetails.chassis,
          engine_number: vehicleDetails.engine,
          insured: insuredClean,
          declarations: { ...declarations, accepted_at: new Date().toISOString() },
          ...(bstkFile ? { bstk_attached: true } : {}),
          ...(priorPolicyReady ? { prior_policy_attached: true, ...(priorInsurerName ? { prior_policy_insurer: priorInsurerName } : {}) } : {}),
          ...(vehicleType === 'CAR' ? {
            usage: legacyUsageFor(uwProfile.useCategory),
            uw: {
              vehicle_class: uwProfile.vehicleClass,
              use_category: uwProfile.useCategory,
              is_brand_new: uwProfile.isBrandNew,
              bstk_date: uwProfile.isBrandNew ? uwProfile.bstkDate || null : null,
              has_stnk: uwProfile.isBrandNew ? !noStnkYet : true,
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
            // v2.49.0 — copy polis lama OONA menggantikan survei foto.
            ai_manual_review: priorPolicySkip
              ? 'PRIOR_POLICY'
              : nonSurveySkip ? 'NON_SURVEY_BSTK' : 'PHOTO_ANALYSIS_UNAVAILABLE',
          }),
        };

        const order = await createPolicyOrder({
          agent_id: agentId,
          client_id: selectedClient?.id,
          client_name: clientName,
          client_phone: clientPhone,
          client_ktp: clientKtp || undefined,
          client_email: kycForm.email.trim() || null,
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
          // v2.27.0 — sama dengan total di layar; server menghitung ulang
          // dari komponen yang sama, termasuk biaya aplikasi.
          total_premium: priced.payable,
          application_fee: AGENT_APPLICATION_FEE,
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
          start_date: policyStart,
          end_date: policyEnd,
          policy_term_years: termYears,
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
            stnkFile,
            ktpFile,
            identityKind: companyHolder ? 'NPWP' : 'KTP',
            bstkFile,
            priorPolicyFile: priorPolicyReady ? priorPolicyFile : null,
          });
          if (res.failed.length > 0) {
            console.warn(`[wizard] ${res.failed.length} dokumen gagal diarsipkan:`, res.failed);
            setAttachFailed(res.failed);
          }
        } catch (archErr) {
          console.warn('[wizard] arsip dokumen gagal:', archErr);
          setAttachFailed(['Dokumen dan foto order']);
        }

        await addNotification({
          agent_id: agentId,
          type: 'SYSTEM',
          title: 'Order Diajukan',
          body: needsManualReview
            ? `Order ${num} menunggu persetujuan manual admin${uwRefer ? ' karena perlu review underwriter' : priorPolicySkip ? ` (tanpa foto survei, cek copy polis sebelumnya${priorInsurerName ? ` dari ${priorInsurerName}` : ''})` : nonSurveySkip ? ' (mobil baru tanpa STNK, cek BAST/BSTK)' : aiFailed ? ' karena penilaian foto belum berhasil' : ' karena sebagian foto belum terbaca AI'}. Pembayaran akan dibuka setelah data kendaraan disetujui.`
            : `Order ${num} tersimpan dan masuk antrean persetujuan operator. Anda akan diberi tahu setiap perubahan status.`,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        // Pesan teknis (jaringan, kode server) tidak berguna bagi mitra; pesan
        // dari aturan order tetap ditampilkan apa adanya.
        const technical = !msg || /gateway|fetch|network|timed? ?out|timeout|non-2xx|unexpected|json|\b5\d\d\b/i.test(msg);
        setOrderError(technical ? 'Server belum menjawab. Coba lagi sebentar lagi.' : msg);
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
    vehicleDetails.year &&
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
    hasStnk: vehicleType === 'CAR' && uwProfile.isBrandNew ? !noStnkYet : undefined,
    isEv: vehicleType === 'CAR' && uwProfile.isEv,
    isSportCar: vehicleType === 'CAR' && uwProfile.isSportCar,
    leasingCompany: vehicleType === 'CAR' && uwProfile.onLeasing ? uwProfile.leasingCompany : null,
    paPassengerSeats: addons.paPassengerSeats,
  }), [vehicleDetails.make, vehicleDetails.year, vehicleDetails.usage, sumInsured, vehicleType, uwProfile, noStnkYet, addons.paPassengerSeats]);

  // Premi baru tampil setelah semua data penentunya terisi (v2.79.0).
  const vehicleKnown = Boolean(vehicleDetails.make && vehicleDetails.model && vehicleDetails.year && province && sumInsured > 0);
  const baseBreakdown = useMemo(
    () => (vehicleKnown ? calcPremium(vehicleType, coverageType, sumInsured, zone, addons) : null),
    [vehicleKnown, sumInsured, vehicleType, coverageType, zone, addons],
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
  // v2.53.0 — pilihan masa pertanggungan (aturan yang sama dipakai server).
  const termChoices = allowedTermYears({
    insurerCode: selectedInsurerProduct?.insurer_code,
    insurerName: selectedInsurerProduct?.insurer_name,
    vehicleType,
    isBrandNew: vehicleType === 'CAR' && uwProfile.isBrandNew,
  });
  const termYears = termChoices.includes(policyTermYears) ? policyTermYears : 1;
  const policyEnd = policyEndISO(policyStart, termYears);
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
    termYears > 1
      // v2.53.0 — polis multi-tahun: premi tiap tahun atas nilai pertanggungan
      // yang menyusut, dijumlahkan; biaya polis & materai sekali.
      ? combineTermBreakdowns(termSchedule(policyStart, termYears, sumInsured).map(y =>
          applyUwLoading(calcPremium(vehicleType, coverageType, y.sumInsured, zone, addons), selectedLoadingPct)))
      : applyUwLoading(calcPremium(vehicleType, coverageType, sumInsured, zone, addons), selectedLoadingPct),
    selectedInsurerProduct,
  );

  /**
   * v2.27.0 — diskon, komisi dan total bayar dihitung di satu tempat dengan
   * rumus yang sama seperti server (data-gateway create_policy_order):
   * total = premi + perluasan + biaya polis + materai + biaya aplikasi +
   * ongkos kirim − diskon. Diskon maks. = komisi produk (maks. 25%) dan
   * mengurangi komisi agen.
   * v2.29.0 — diskon, komisi dan koin dihitung dari premi saja (premi pokok
   * + perluasan), sama dengan server; biaya tidak ikut.
   */
  const agentPricing = (breakdown: { total: number; basePremium: number; addonPremium: number }) => {
    const base = premiumBase(breakdown);
    const baseCommRate = Math.min(0.25, selectedInsurerProduct?.base_commission_rate
      ?? productConfig?.base_commission_rate ?? 0.10);
    const configuredMaxDiscount = selectedInsurerProduct?.max_discount_rate
      ?? productConfig?.max_discount_rate ?? 0;
    const maxDiscount = Math.max(0, Math.min(configuredMaxDiscount, baseCommRate));
    const discountRateApplied = Math.min(discountRate, maxDiscount);
    const discountAmount = Math.round(base * discountRateApplied);
    return {
      premiumBase: base,
      baseCommRate,
      maxDiscount,
      discountRateApplied,
      discountAmount,
      effectiveCommRate: Math.max(0, baseCommRate - discountRateApplied),
      payable: breakdown.total - discountAmount + AGENT_APPLICATION_FEE + deliveryFee,
    };
  };

  // Step 2: Pilih Asuransi — must carry the exact insurer product that the agent selected.
  const canProceedStep2 = Boolean(
    !loadingProducts &&
    selectedRow &&
    selectedRow.evaluation.decision !== 'DECLINE',
  );

  const aiVerdict = aiResult?.auditVerdict ?? '';
  // v2.26.0 — foto survei WAJIB dinilai sebelum lanjut. Sebelumnya order
  // boleh diajukan tanpa penilaian sama sekali (mis. foto dihapus setelah
  // ditolak), yang membuka celah melewati penolakan. Kini hanya kegagalan
  // teknis penilaian (layanan AI tidak bisa dihubungi) yang dirujuk ke admin.
  const aiFailed = Boolean(aiResult && !aiResult.success);
  // v2.19.0 — mobil baru dengan BSTK yang masih berlaku boleh tanpa survei
  // foto (sesuai binder); hasil REFER underwriting selalu lewat review manual.
  // v2.105.0 — hanya mobil baru yang BELUM punya STNK; yang sudah ber-STNK
  // tetap wajib foto (underwriting juga menjawab PHOTOS untuk kasus itu).
  const nonSurveySkip = nonSurvey && brandNewNoStnk && photoCount === 0;
  // v2.49.0 — agen yang masih punya copy polis periode sebelumnya boleh
  // melewati foto survei, bila produk menerimanya dan polis itu berasal dari
  // asuransi yang diizinkan admin (bawaan: OONA saja). Order dirujuk ke admin
  // bersama salinan polis. Bila ada foto yang diunggah, foto tetap dinilai.
  const priorPolicyConfig = resolvePriorPolicyWaiver(vehicleType === 'CAR' ? selectedInsurerProduct : null);
  const priorPolicyAllowed = priorPolicyConfig.enabled;
  const priorInsurerName = effectivePriorInsurer(priorPolicyConfig, priorPolicyInsurer);
  const priorPolicyReady = Boolean(priorPolicyAllowed && priorPolicyFile && priorInsurerName !== null);
  const priorPolicySkip = priorPolicySkipsPhotos({
    config: priorPolicyConfig,
    priorInsurer: priorPolicyInsurer,
    hasPriorPolicy: Boolean(priorPolicyFile),
    photoCount,
  });
  // v2.26.0 — skor foto dihitung server dari tabel poin tetap. Di bawah 80
  // (atau temuan tolak langsung) = DITOLAK: order tidak bisa diajukan sampai
  // foto diganti dan dinilai ulang. "Belum dapat dinilai" (AI tidak bisa
  // membaca sebagian foto) tetap dirujuk ke review manual seperti sebelumnya.
  const aiRejected = Boolean(aiResult?.success && aiVerdict === 'REJECTED');
  const aiNeedsReview = Boolean(aiResult?.success && aiVerdict === 'REVIEW_REQUIRED');
  const needsManualReview = aiNeedsReview || aiFailed || uwRefer || nonSurveySkip || priorPolicySkip;
  // v2.35.0 — mobil baru tanpa survei foto wajib melampirkan BSTK; itulah
  // dokumen yang diperiksa admin sebagai pengganti survei.
  const bstkRequired = nonSurveySkip && !priorPolicySkip;
  const canProceedStep3 = identityComplete && !aiScoring
    && (priorPolicySkip || (nonSurveySkip ? Boolean(bstkFile) : (aiResult !== null && !aiRejected)));

  // Hanya tampilkan kartu STNK ringkas bila data sudah lengkap SEBELUM masuk Langkah 3
  // (mis. dari OCR STNK atau Penawaran), supaya form tidak tiba-tiba melipat saat agen mengetik.
  useEffect(() => {
    if (step === 3) {
      setIdentityEditing(!identityComplete);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Step 4: Nasabah & Ringkasan — unified single form (no old/new customer split)
  // v2.35.0 — KYC lengkap, periode polis wajar dan kelima pernyataan SPPA
  // dikonfirmasi. Aturannya sama dengan validasi server (_shared/insuredKyc).
  const addressRequired = deliveryMethod !== 'DIGITAL';
  const kycCheck = validateInsuredKyc({
    holder_type: companyHolder ? 'COMPANY' : 'PERSONAL',
    name: customerInput.name,
    phone: customerInput.phone,
    nik: customerInput.ktp,
    npwp,
    email: kycForm.email,
    birth_date: kycForm.birthDate,
    occupation: kycForm.occupation,
    address: kycForm.address,
    city: kycForm.city,
    postal_code: kycForm.postalCode,
    addressRequired,
  });
  const startBounds = startDateBounds();
  const startOk = isStartDateAllowed(policyStart);
  const declarationsOk = allDeclared(declarations);
  // v2.35 — kontak nasabah tidak boleh kontak agen sendiri (server menolak
  // dengan CLIENT_CONTACT_IS_AGENT). Dicek di sini supaya agen tahu lebih awal.
  const ownContact = stripAgentContactFromClient({
    agent: { name: agent?.name, phone: agent?.phone, email: agent?.email, ktp: agent?.ktp },
    client: { name: customerInput.name, phone: customerInput.phone, email: kycForm.email, ktp: companyHolder ? '' : customerInput.ktp },
  }).dropped;
  const phoneIsAgent = ownContact.includes('phone');
  const emailIsAgent = ownContact.includes('email');
  const kycErrors = {
    ...kycCheck.errors,
    ...(phoneIsAgent ? { phone: 'Ini nomor HP Anda sendiri. Isi nomor HP/WhatsApp milik nasabah.' } : {}),
    ...(emailIsAgent ? { email: 'Ini email Anda sendiri. Isi email milik nasabah untuk pengiriman e-polis.' } : {}),
  };
  const canProceedStep4 = kycCheck.ok && !phoneIsAgent && !emailIsAgent && startOk && declarationsOk;
  const step4Missing: string[] = [
    ...(phoneIsAgent || emailIsAgent ? ['Kontak milik nasabah, bukan kontak Anda'] : []),
    ...(kycCheck.errors.name || kycCheck.errors.phone ? ['Nama dan nomor HP'] : []),
    ...(kycCheck.errors.nik ? ['NIK 16 digit'] : []),
    ...(kycCheck.errors.npwp ? ['NPWP perusahaan'] : []),
    ...(kycCheck.errors.email ? ['Email'] : []),
    ...(kycCheck.errors.birth_date ? ['Tanggal lahir'] : []),
    ...(kycCheck.errors.occupation ? ['Pekerjaan'] : []),
    ...(kycCheck.errors.address || kycCheck.errors.city || kycCheck.errors.postal_code ? ['Alamat pengiriman'] : []),
    ...(!startOk ? ['Tanggal mulai polis'] : []),
    ...(!declarationsOk
      ? [`Pernyataan SPPA (${SPPA_DECLARATIONS.filter(d => !declarations[d.key]).length} belum)`]
      : []),
  ];

  const liveBreakdown = useMemo(
    () => (baseBreakdown ? applyUwLoading(baseBreakdown, selectedLoadingPct) : null),
    [baseBreakdown, selectedLoadingPct],
  );
  /** Perkiraan total bayar sebelum asuransi dipilih, sudah dengan biaya aplikasi
   *  supaya sama dengan daftar asuransi dan tagihannya. */
  const estimateTotal = liveBreakdown ? liveBreakdown.total + AGENT_APPLICATION_FEE : null;

  // ─── Helpers for Step 1..5 ─────────────────────────────────────────────────

  const handleSelectInsurer = useCallback((product: SpInsurerProduct) => {
    setSelectedInsurerProduct(product);
    const commCap = Math.min(0.25, product.base_commission_rate ?? 0);
    const prodCap = Math.max(0, Math.min(product.max_discount_rate ?? 0, commCap));
    setDiscountRate(prev => Math.max(0, Math.min(prev, prodCap)));
  }, []);

  const handleSelectCrmClient = useCallback((client: SpClient) => {
    setSelectedClient(client);
    setCustomerInput({
      name: client.name ?? '',
      phone: client.phone ?? '',
      ktp: client.ktp ?? '',
    });
    // Data CRM mengisi kolom KYC yang masih kosong; yang sudah diketik agen tetap.
    const fromCrm = kycFromClient(client);
    setKycForm(prev => ({
      email: prev.email || fromCrm.email,
      address: prev.address || fromCrm.address,
      occupation: prev.occupation || fromCrm.occupation,
      birthDate: prev.birthDate || fromCrm.birthDate,
      city: prev.city,
      postalCode: prev.postalCode,
    }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** NIK berubah: tanggal lahir mengikuti NIK bila belum diisi atau berasal dari NIK lama. */
  const handleNikChange = useCallback((nik: string) => {
    const prevDerived = isValidNik(customerInput.ktp) ? birthDateFromNik(customerInput.ktp) : null;
    const nextDerived = isValidNik(nik) ? birthDateFromNik(nik) : null;
    setCustomerInput(prev => ({ ...prev, ktp: nik }));
    if (nextDerived) {
      setKycForm(k => (!k.birthDate || k.birthDate === prevDerived ? { ...k, birthDate: nextDerived } : k));
    }
  }, [customerInput.ktp]);

  /** Foto KTP dipilih: arsipkan berkasnya, isi kolom yang masih kosong dari hasil baca. */
  const handleKtpPicked = useCallback((file: File, ocr: KtpOcrResult | null) => {
    setKtpFile(file);
    setKtpPreview(prev => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    if (!ocr) return;
    if (ocr.nik) handleNikChange(ocr.nik);
    if (ocr.name) {
      const name = ocr.name;
      setCustomerInput(prev => (prev.name.trim() ? prev : { ...prev, name }));
    }
    if (ocr.address) {
      const address = ocr.address;
      setKycForm(prev => (prev.address.trim() ? prev : { ...prev, address }));
    }
  }, [handleNikChange]);

  const handleKtpRemove = useCallback(() => {
    setKtpFile(null);
    setKtpPreview(prev => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  // Lepas object URL pratinjau KTP saat wizard ditutup.
  const ktpPreviewRef = useRef<string | null>(null);
  ktpPreviewRef.current = ktpPreview;
  useEffect(() => () => {
    if (ktpPreviewRef.current) URL.revokeObjectURL(ktpPreviewRef.current);
  }, []);

  const handleSwitchVehicleType = useCallback((nextType: VehicleType) => {
    if (nextType === vehicleType) return;
    setVehicleType(nextType);
    setVehicleDetails(prev => ({ ...prev, make: '', model: '' }));
    setStnkCandidates([]);
    setStnkKindNote('');
    if (sumInsuredSource === 'AUTO') {
      setSumInsured(0);
      setSumInsuredDisplay('');
    }
  }, [vehicleType, sumInsuredSource]);

  // ─── Render Steps (5-Step Vehicle-First) ───────────────────────────────────

  // Step 1: Kendaraan & Premi (Mobil/Motor + STNK + Specs + UP/Jaminan + Perluasan)
  // v2.107.0 — ringkasan perlindungan tambahan untuk baris yang dilipat.
  const extrasSummary = (() => {
    if (coverageType !== 'COMPREHENSIVE') return '';
    const picked: string[] = [];
    if (addons.flood) picked.push('Banjir');
    if (addons.earthquake) picked.push('Gempa');
    if (addons.riot) picked.push('Huru-hara');
    if (addons.terrorism) picked.push('Terorisme');
    if (addons.authorizedWorkshop) picked.push('Bengkel resmi');
    if (addons.paDriver) picked.push('PA pengemudi');
    if (addons.tplLimit > 0) picked.push(`TPL ${TPL_OPTIONS.find((o) => o.value === addons.tplLimit)?.label ?? ''}`.trim());
    if (addons.paPassengerSeats > 0) picked.push(`PA ${addons.paPassengerSeats} penumpang`);
    return picked.join(', ');
  })();

  const renderStep1 = () => {
    const isCar = vehicleType === 'CAR';
    const brandList = isCar ? CAR_BRANDS : MOTO_BRANDS;
    const modelOptions = isCar
      ? getModelsForBrand(vehicleDetails.make)
      : getModelsForMotoBrand(vehicleDetails.make);
    const autoValue = vehicleValue(vehicleType, vehicleDetails.make, vehicleDetails.model, Number(vehicleDetails.year) || 0);

    const coverageLabel = coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO';
    const ratePct = liveBreakdown ? `${(liveBreakdown.rate * 100).toFixed(2).replace('.', ',')}%` : '';
    const missingForQuote = missingVehicleFields({
      make: vehicleDetails.make, model: vehicleDetails.model, year: Number(vehicleDetails.year) || 0, province, sumInsured,
    }, vehicleType);
    const marketRangeMin = autoValue && autoValue > 0 ? Math.round(autoValue * 0.95) : 0;
    const marketRangeMax = autoValue && autoValue > 0 ? Math.round(autoValue * 1.05) : 0;

    const typeToggle = (
      <div className="ag-segbar" role="group" aria-label="Jenis kendaraan">
        {([
          { type: 'CAR' as VehicleType, label: 'Mobil', aria: 'Mobil (Roda 4)', icon: Car },
          { type: 'MOTORCYCLE' as VehicleType, label: 'Motor', aria: 'Motor (Roda 2)', icon: Bike },
        ]).map(({ type, label, aria, icon: Icon }) => (
          <button
            key={type}
            type="button"
            aria-pressed={vehicleType === type}
            aria-label={aria}
            disabled={stnkScanning}
            onClick={() => handleSwitchVehicleType(type)}
            className="ag-segbar__item ag-press flex items-center justify-center gap-2"
          >
            <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    );

    // Layar pertama: satu ketukan ke kamera, sisanya terisi sendiri.
    if (entryView === 'scan') {
      const unreadable = stnkOcrResult && (stnkOcrResult.status === 'UNCLEAR' || stnkOcrResult.status === 'ERROR');
      const scanProblem = stnkScanError || (unreadable
        ? 'STNK ini belum terbaca. Foto ulang di tempat terang dengan seluruh lembar masuk bingkai, atau isi data kendaraan sendiri.'
        : '');
      return (
        <div className="aqq space-y-4">
          {typeToggle}
          <StnkScanHero
            eyebrow="Cara tercepat"
            title="Foto STNK klien"
            body="Merek, tahun, plat, dan wilayah terisi sendiri. Anda tinggal memeriksa."
            scanning={stnkScanning}
            preview={stnkPreview}
            onPick={(file) => {
              if (!file.type.startsWith('image/')) { setStnkScanError('Pilih foto STNK (JPG atau PNG).'); return; }
              void handleStnkScan(file, 'full');
            }}
            onManual={() => { setStnkPreview(null); setStnkScanError(''); setEntryView('form'); }}
          />
          {vehicleType === 'CAR' && !stnkScanning && (
            <div className="agb-source">
              <span className="agb-source__icon" aria-hidden="true"><FileText size={18} strokeWidth={1.9} /></span>
              <p className="min-w-0 flex-1">
                <span className="agb-source__title">Mobil baru, belum ada STNK?</span>
                <span className="agb-source__hint">Cukup BAST atau BSTK dari dealer, tanpa 5 foto mobil.</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setNoStnkYet(true);
                  setUwProfile((p) => ({ ...p, isBrandNew: true }));
                  setStnkPreview(null); setStnkScanError(''); setEntryView('form');
                }}
                className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0"
              >
                Pakai BAST
              </button>
            </div>
          )}
          {scanProblem && !stnkScanning && (
            <div className="aqq-note" data-tone="warn" role="alert">
              <AlertTriangle size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
              <span>{scanProblem}</span>
            </div>
          )}
          {!stnkScanning && jalanLain?.(vehicleType)}
          <p className="aqq-note">
            <ShieldCheck size={18} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
            <span>Foto STNK disimpan bersama order ini. Semua data yang terbaca tetap bisa Anda ubah.</span>
          </p>
        </div>
      );
    }

    const rescan = () => { setStnkPreview(null); setStnkOcrResult(null); setStnkScanError(''); setEntryView('scan'); };

    return (
      <div className="space-y-4">
        {!stnkOcrResult && !stnkPrefilled && typeToggle}

        {/* Yang terbaca dari STNK, atau jalan kembali ke kamera */}
        {stnkOcrResult ? (
          <StnkReadCard
            preview={stnkPreview}
            plate={vehicleDetails.plate}
            owner={stnkOcrResult.ownerName}
            typeOnStnk={[stnkOcrResult.brand, stnkOcrResult.modelRead ?? stnkOcrResult.model, stnkOcrResult.variant].filter(Boolean).join(' ')}
            year={stnkOcrResult.year}
            color={vehicleDetails.color}
            chassis={vehicleDetails.chassis}
            engine={vehicleDetails.engine}
            missing={listWords(missingForQuote)}
            note={stnkKindNote}
            candidates={stnkCandidates}
            selectedModel={vehicleDetails.model}
            onPickCandidate={(c) => changeVehicle({ model: c.model })}
            onRescan={rescan}
          />
        ) : (
          <div className="agb-source" data-done={stnkPrefilled || undefined}>
            <span className="agb-source__icon" aria-hidden="true">
              {stnkPrefilled ? <CheckCircle size={18} strokeWidth={2} /> : <Camera size={18} strokeWidth={1.9} />}
            </span>
            <p className="min-w-0 flex-1">
              <span className="agb-source__title">{stnkPrefilled ? 'Data kendaraan sudah terisi dari Penawaran.' : brandNewNoStnk ? 'Mobil baru tanpa STNK' : 'Punya STNK klien?'}</span>
              <span className="agb-source__hint">{stnkPrefilled ? 'Tinggal diperiksa.' : brandNewNoStnk ? 'Plat belum perlu. BAST atau BSTK diunggah di langkah Foto.' : 'Foto saja, datanya terisi sendiri.'}</span>
            </p>
            <button type="button" onClick={rescan} className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0">Pindai STNK</button>
          </div>
        )}

        {stnkKindNote && (stnkOcrResult || stnkPrefilled) && typeToggle}

        {/* 1. Kendaraan, Wilayah & Nilai Pertanggungan */}
        <div>
          <SectionCard>
            <SectionHeading icon={isCar ? 'car' : 'motor'} title="Kendaraan & wilayah" />
            <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
              <div>
                <Label>Merek</Label>
                <SearchableSelect
                  value={vehicleDetails.make}
                  options={brandList}
                  onChange={(make: string) => { setStnkCandidates([]); changeVehicle({ make, model: '' }); }}
                  placeholder="Pilih merek..."
                />
              </div>
              <div>
                <Label>Model</Label>
                <SearchableSelect
                  value={vehicleDetails.model}
                  options={modelOptions}
                  onChange={(model: string) => changeVehicle({ model })}
                  placeholder={vehicleDetails.make ? 'Cari model...' : 'Merek dulu'}
                  disabled={!vehicleDetails.make}
                  allowCustom
                />
              </div>
              <div>
                <Label>Tahun</Label>
                <select
                  value={vehicleDetails.year || ''}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => changeVehicle({ year: parseInt(e.target.value, 10) || 0 })}
                  aria-label="Tahun pembuatan"
                  className={inputCls}
                >
                  <option value="">Pilih tahun...</option>
                  {Number(vehicleDetails.year) > 0 && !YEARS.includes(Number(vehicleDetails.year)) && (
                    <option value={vehicleDetails.year}>{vehicleDetails.year}</option>
                  )}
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
              <div className="mt-3 rounded-xl bg-neutral-50 border border-neutral-200/70 px-3 py-2 text-xs dark:bg-white/5 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <span className="font-medium text-neutral-600 dark:text-neutral-300">Nilai pasar tahun {vehicleDetails.year}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-neutral-900 dark:text-white">{formatIDR(autoValue)}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  Rentang wajar ±5%: {formatIDR(marketRangeMin)} sampai {formatIDR(marketRangeMax)}
                </p>
              </div>
            ) : null}

            <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <Label inline>Kode plat / provinsi</Label>
                  {province && <ZoneBadge zone={zone} />}
                </div>
                <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-2">
                  <div className="min-w-0">
                    <SearchableSelect
                      value={vehicleDetails.plateCode}
                      options={PLATE_CODES.map(p => p.code)}
                      onChange={handleStep1PlateCodeChange}
                      placeholder="Plat"
                    />
                  </div>
                  <select
                    value={province}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setProvince(e.target.value)}
                    aria-label="Provinsi registrasi"
                    className={inputCls}
                  >
                    <option value="">Pilih provinsi...</option>
                    {PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <Label inline>Uang pertanggungan</Label>
                  {autoValue && autoValue !== sumInsured ? (
                    <button
                      type="button"
                      onClick={() => followMarketValue(vehicleType, vehicleDetails.make, vehicleDetails.model, Number(vehicleDetails.year) || 0, true)}
                      className="whitespace-nowrap text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline"
                    >
                      Pakai nilai pasar
                    </button>
                  ) : null}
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
        </div>

        {/* 2. Jaminan + perluasan OJK */}
        <SectionCard>
          <SectionHeading icon="policy" title="Jaminan & perluasan" />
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
                      : 'border-neutral-200 dark:border-white/10 hover:border-brand-400'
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
            // v2.107.0 — perlindungan tambahan dilipat ke satu baris; pilihannya di lembar.
            <button
              type="button"
              onClick={() => setExtrasOpen(true)}
              aria-haspopup="dialog"
              className="ag-press mt-3 flex w-full items-center gap-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] px-3.5 py-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-neutral-900 dark:text-white">Perlindungan tambahan</span>
                <span className="block text-xs leading-snug text-neutral-600 dark:text-neutral-300">
                  {extrasSummary || 'Opsional: banjir, gempa, huru-hara, bengkel resmi, TPL, kecelakaan diri'}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-brand-700 dark:text-brand-300">{extrasSummary ? 'Ubah' : 'Tambah'}</span>
              <ChevronRight size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
            </button>
          )}
          <AgBottomSheet open={extrasOpen && coverageType === 'COMPREHENSIVE'} onClose={() => setExtrasOpen(false)} title="Perlindungan tambahan" subtitle="Semua opsional. Total bayar ikut berubah.">
            <div className="space-y-3.5 pb-2">
              <div>
                <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300 mb-2">
                  Perluasan jaminan risiko (opsional)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ['flood', 'Banjir & Angin Topan', '+0,15%'],
                    ['earthquake', 'Gempa & Tsunami', '+0,12%'],
                    ['riot', 'Huru-Hara (SRCC)', '+0,05%'],
                    ['terrorism', 'Terorisme & Sabotase', '+0,05%'],
                  ] as const).map(([key, label, hint]) => {
                    const active = Boolean(addons[key]);
                    return (
                      <motion.button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                        onClick={() => setAddons((p) => ({ ...p, [key]: !p[key] }))}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950 shadow-xs'
                            : 'border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 text-neutral-800 dark:text-neutral-100 hover:border-emerald-400'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-tight">{label}</p>
                        <p className={`text-[11px] font-medium mt-0.5 tabular-nums ${active ? 'text-white/85 dark:text-neutral-900/80' : 'text-neutral-500 dark:text-neutral-400'}`}>{hint}</p>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Perluasan Bengkel Resmi (Authorized Garage / ATPM) */}
              <motion.button
                type="button"
                aria-pressed={Boolean(addons.authorizedWorkshop)}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                onClick={() => setAddons((p) => ({ ...p, authorizedWorkshop: !p.authorizedWorkshop }))}
                className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  addons.authorizedWorkshop
                    ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950 shadow-xs'
                    : 'border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 text-neutral-800 dark:text-neutral-100 hover:border-emerald-400'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">Bengkel Resmi (Authorized Garage / ATPM)</p>
                  <p className={`text-[11px] mt-0.5 leading-snug ${addons.authorizedWorkshop ? 'text-white/85 dark:text-neutral-900/80' : 'text-neutral-500 dark:text-neutral-400'}`}>
                    Perbaikan di bengkel resmi merek/dealer · mengikuti batas usia kendaraan asuransi
                  </p>
                </div>
                <span className={`shrink-0 text-xs font-bold tabular-nums ${addons.authorizedWorkshop ? 'text-white dark:text-neutral-950' : 'text-emerald-700 dark:text-emerald-300'}`}>
                  +0,20%
                </span>
              </motion.button>

              {/* TPL Pihak Ketiga & Kecelakaan Diri (selalu terlihat agar agen sadar opsi lengkap) */}
              <div className="space-y-3 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.02] p-3.5">
                <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                  TPL pihak ketiga &amp; kecelakaan diri (opsional)
                </p>
                <motion.button
                  type="button"
                  aria-pressed={addons.paDriver}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => setAddons((p) => ({ ...p, paDriver: !p.paDriver }))}
                  className={`w-full flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    addons.paDriver
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950 shadow-xs'
                      : 'border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 text-neutral-800 dark:text-neutral-100 hover:border-emerald-400'
                  }`}
                >
                  <span className="text-xs font-semibold">Kecelakaan Diri Pengemudi (PA Driver)</span>
                  <span className={`text-xs font-semibold tabular-nums ${addons.paDriver ? 'text-white/90 dark:text-neutral-900' : 'text-neutral-500 dark:text-neutral-400'}`}>Rp 50rb</span>
                </motion.button>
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
              {liveBreakdown && (
                <p className="flex items-baseline justify-between gap-3 text-sm text-neutral-600 dark:text-neutral-300" aria-live="polite">
                  <span>Total bayar sekarang</span>
                  <strong className="tabular-nums text-neutral-900 dark:text-white">
                    {formatIDR(stickyPricing ? stickyPricing.payable : lowestTotal ?? estimateTotal ?? 0)}
                  </strong>
                </p>
              )}
              <button
                type="button"
                onClick={() => setExtrasOpen(false)}
                className="ag-press w-full min-h-12 rounded-full bg-brand-700 text-sm font-bold text-white"
              >
                Selesai
              </button>
            </div>
          </AgBottomSheet>
        </SectionCard>

        {/* 3. Profil risiko underwriting — v2.107.0: ringkas (semua nilainya tetap tertulis),
            terbuka bila mobil baru karena tanggal BSTK menentukan perlu foto atau tidak. */}
        {isCar && (
          <SectionCard>
            <UnderwritingProfileCard
              value={uwProfile}
              onChange={(next) => { setUwProfile(next); if (!next.isBrandNew) setNoStnkYet(false); }}
              todayIso={todayISO}
              collapsible
              defaultExpanded={uwProfile.isBrandNew}
              noStnkYet={stnkOcrResult ? false : noStnkYet}
              onNoStnkYetChange={stnkOcrResult ? undefined : setNoStnkYet}
            />
          </SectionCard>
        )}

        {/* Transparansi tarif OJK ringkas (angka utama selalu terlihat di bilah bawah) */}
        <section
          aria-live="polite"
          aria-label="Estimasi premi"
          className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3.5 dark:border-brand-500/25 dark:bg-brand-500/10"
        >
          {liveBreakdown ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-brand-800 dark:text-brand-200">
                  Tarif referensi OJK · {coverageLabel}
                </p>
                <p className="text-sm font-bold tabular-nums text-neutral-900 dark:text-white">
                  {formatIDR(estimateTotal ?? 0)}
                  <span className="text-2xs font-medium text-neutral-500 dark:text-neutral-400"> / thn</span>
                </p>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 tabular-nums">
                Rate {ratePct} · Zona {zone}{vehicleType === 'CAR' ? ` · Kategori ${getVehicleCategory(sumInsured)}` : ''} · termasuk biaya polis, meterai, dan layanan aplikasi. Nilai akhir mengikuti asuransi pilihan di langkah berikutnya.
              </p>
            </div>
          ) : (
            <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              Lengkapi <strong className="font-semibold text-neutral-900 dark:text-white">{listWords(missingForQuote) || 'data kendaraan'}</strong> untuk menghitung premi tarif OJK.
            </p>
          )}
        </section>
      </div>
    );
  };

  // Step 2: Pilih Asuransi — semua rekanan aktif + kelayakan underwriting per produk
  const renderStep2 = () => (
    <InsurerChoiceList
      rows={eligibilityRows}
      loading={loadingProducts}
      error={productsError}
      selectedId={selectedInsurerProduct?.id ?? null}
      onSelect={handleSelectInsurer}
      onRetry={() => setProductsReloadKey(k => k + 1)}
      tierCoinRate={tierCoinRate}
      hideComm={hideComm}
      contextLabel={vehicleLine}
    />
  );

  // Step 3: STNK & Foto Kendaraan (Identitas ringkas bila lengkap + Foto mobile-first + AI scoring)
  const renderStep3 = () => {
    const plateEntry = PLATE_CODES.find(p => p.code === vehicleDetails.plateCode);
    const plateZone = plateEntry ? getZone(plateEntry.province) : null;
    const plateZoneMismatch = plateZone !== null && Boolean(province) && plateZone !== zone;
    const showCompactIdentity = identityComplete && !identityEditing && !showIdentityScan && !stnkIdentityNote && !plateZoneMismatch;

    return (
      <div className="space-y-4">
        {(() => {
          // v2.105.0 — tiga keadaan mobil baru: tanpa STNK dan BAST/BSTK masih
          // dalam batas asuransi (cukup BAST), tanpa STNK tetapi asuransi tetap
          // minta foto, dan sudah ber-STNK (foto wajib).
          const isCarNew = vehicleType === 'CAR' && uwProfile.isBrandNew;
          const maxDays = selectedInsurerProduct?.uw_rules?.brand_new_bstk_max_working_days;
          const banner = isCarNew && brandNewNoStnk && nonSurvey
            ? { tone: 'brand', title: 'Mobil baru tanpa STNK: cukup BAST atau BSTK', body: `BAST/BSTK masih dalam batas ${maxDays ?? 7} hari kerja asuransi ini, jadi 5 foto mobil tidak perlu. Order diperiksa admin bersama salinan BAST/BSTK sebelum pembayaran dibuka.` }
            : isCarNew && brandNewNoStnk
              ? (() => {
                  // Alasan diambil dari temuan underwriting, bukan ditebak.
                  const codes = new Set((selectedEvaluation?.findings ?? []).map((f) => f.code));
                  if (codes.has('BSTK_FUTURE') || codes.has('BSTK_INVALID')) {
                    return { tone: 'amber', title: 'Periksa tanggal BSTK', body: 'Tanggal BSTK tidak boleh setelah hari ini. Perbaiki tanggalnya di langkah 1 supaya BAST/BSTK saja cukup.' };
                  }
                  if (maxDays == null) {
                    return { tone: 'amber', title: 'Asuransi ini tetap minta 5 foto mobil', body: 'Asuransi ini belum menerima mobil baru tanpa survei. Unggah 5 foto mobil dan lampirkan BAST/BSTK.' };
                  }
                  return { tone: 'amber', title: 'Asuransi ini tetap minta 5 foto mobil', body: codes.has('BSTK_MISSING')
                    ? `Tanggal BSTK belum diisi. Isi di langkah 1 bila serah terima masih dalam ${maxDays} hari kerja, atau unggah 5 foto mobil.`
                    : `BAST/BSTK sudah lewat ${maxDays} hari kerja, jadi foto mobil wajib walau belum ada STNK.` };
                })()
              : isCarNew
                ? { tone: 'brand', title: 'Mobil baru yang sudah punya STNK', body: 'Karena STNK sudah ada, 5 foto mobil tetap wajib dan dinilai Pathy. BAST/BSTK boleh dilampirkan.' }
                : uwRefer
                  ? { tone: 'amber', title: 'Order ini akan direview underwriter', body: 'Pembayaran dibuka setelah underwriter menyetujui. Unggah foto selengkapnya supaya proses lebih cepat.' }
                  : null;
          if (!selectedEvaluation || !banner) return null;
          const brand = banner.tone === 'brand';
          return (
            <div className={`rounded-2xl border p-3.5 space-y-1 ${brand ? 'border-brand-200 bg-brand-50/80 dark:border-brand-500/30 dark:bg-brand-500/10' : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-900/20'}`}>
              <p className={`flex items-center gap-1.5 text-xs font-semibold ${brand ? 'text-brand-800 dark:text-brand-200' : 'text-amber-800 dark:text-amber-300'}`}>
                <Info className="w-4 h-4 shrink-0" />
                {banner.title}
              </p>
              <p className={`text-2xs leading-relaxed ${brand ? 'text-brand-800/80 dark:text-brand-200/80' : 'text-amber-700 dark:text-amber-300'}`}>
                {banner.body}
              </p>
            </div>
          );
        })()}

        {/* v2.35.0 — BSTK mobil baru: diarsipkan bersama order; wajib bila survei foto dilewati */}
        {vehicleType === 'CAR' && uwProfile.isBrandNew && (
          <SectionCard className="space-y-2" coachDone={brandNewNoStnk && nonSurvey ? 'vehicle-docs' : undefined}>
            <div
              className="flex items-center justify-between gap-3"
              data-coach={brandNewNoStnk && nonSurvey ? 'vehicle-docs' : undefined}
              data-coach-text="Unggah BAST atau BSTK dari dealer. Mobil baru tanpa STNK tidak perlu 5 foto bila masih dalam batas asuransinya."
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                  BAST / BSTK (berita acara serah terima) {bstkRequired ? '' : '· opsional'}
                </p>
                <p className="text-2xs text-neutral-500 dark:text-neutral-400 leading-snug">
                  {bstkRequired
                    ? 'Wajib untuk mobil baru tanpa STNK. Foto atau PDF dari dealer.'
                    : 'Lampirkan bila ada, supaya admin bisa mencocokkan tanggal serah terima.'}
                </p>
              </div>
              <motion.label
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                className="shrink-0 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:border-brand-400 transition-colors"
              >
                <Upload size={13} />
                {bstkFile ? 'Ganti' : 'Unggah'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setBstkFile(file);
                    e.target.value = '';
                  }}
                />
              </motion.label>
            </div>
            {bstkFile ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
                <span className="flex min-w-0 items-center gap-1.5 text-2xs font-semibold text-brand-700 dark:text-brand-300">
                  <CheckCircle size={13} className="shrink-0" />
                  <span className="truncate">{bstkFile.name}</span>
                </span>
                <button
                  type="button"
                  aria-label="Hapus BSTK"
                  onClick={() => setBstkFile(null)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-white/70 dark:hover:bg-white/10 transition-colors"
                >
                  <X size={13} />
                </button>
              </div>
            ) : bstkRequired ? (
              <p className="flex items-center gap-1.5 text-2xs font-medium text-amber-700 dark:text-amber-300">
                <AlertTriangle size={12} className="shrink-0" />
                Unggah BAST/BSTK untuk melanjutkan.
              </p>
            ) : null}
          </SectionCard>
        )}

        {/* Identitas kendaraan: tampil ringkas bila sudah lengkap agar 5 slot foto langsung terlihat di atas lipatan */}
        <SectionCard>
          {showCompactIdentity ? (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
                  <CheckCircle size={14} className="shrink-0" />
                  <span>{brandNewNoStnk ? 'Identitas kendaraan lengkap' : 'Identitas STNK lengkap'}</span>
                </div>
                <p className="text-sm font-bold text-neutral-900 dark:text-white font-mono">
                  {vehicleDetails.plate || (brandNewNoStnk ? 'Plat menyusul' : '')}
                  <span className="font-sora font-medium text-neutral-500 dark:text-neutral-400"> · {vehicleDetails.color}</span>
                </p>
                <p className="text-2xs text-neutral-500 dark:text-neutral-400 font-mono truncate">
                  Rangka: {vehicleDetails.chassis} · Mesin: {vehicleDetails.engine}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIdentityEditing(true)}
                className="shrink-0 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:border-brand-400 transition-colors"
              >
                Ubah
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-x-3 [&>div:first-child]:min-w-[9rem] [&>div:first-child]:flex-1">
                <SectionHeading
                  title="Identitas kendaraan"
                  hint={`${vehicleDetails.make} ${vehicleDetails.model} ${vehicleDetails.year}`.trim() + (brandNewNoStnk ? '. Sesuai BAST/BSTK.' : '. Sesuai STNK.')}
                />
                <div className="mb-3 flex shrink-0 items-center gap-1.5">
                  {identityComplete && identityEditing && (
                    <button
                      type="button"
                      onClick={() => setIdentityEditing(false)}
                      className="whitespace-nowrap rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200"
                    >
                      Selesai
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowIdentityScan(v => !v)}
                    aria-expanded={showIdentityScan}
                    className="whitespace-nowrap rounded-xl border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 dark:border-brand-500/40 dark:bg-transparent dark:text-brand-300"
                  >
                    {showIdentityScan ? 'Tutup' : 'Pindai STNK'}
                  </button>
                </div>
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
                  <Label>Nomor polisi{brandNewNoStnk ? ' (menyusul, boleh kosong)' : ''}</Label>
                  {/* Grid, bukan flex: inputCls membawa w-full, yang mengalahkan w-20 dan membuat kolom nomor menyusut ke 0. */}
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.75rem] items-center gap-2">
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
                      className={`${inputCls} !px-1.5 text-center font-mono font-semibold tracking-wider`}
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
                      className={`${inputCls} !px-1.5 text-center font-mono font-semibold tracking-wider`}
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
                  <div className="max-[359px]:col-span-2">
                    <Label>Nomor mesin</Label>
                    <input
                      type="text"
                      data-field="engine"
                      value={vehicleDetails.engine}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        handleVehicleDetailChange('engine', e.target.value.toUpperCase())
                      }
                      className={`${inputCls} font-mono`}
                      placeholder="1NRF567890"
                    />
                  </div>
                  <div className="max-[359px]:col-span-2">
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
            </>
          )}
        </SectionCard>

        <StepInfoDrawer
          title="Panduan Pengambilan Foto (7 poin)"
          summary="Bersih, terang, plat terlihat, foto asli maks. 5 hari"
        >
          <ul className="flex flex-col gap-1.5 pt-1">
            {PHOTO_GUIDELINES.map((g, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                <CheckCircle className="w-3.5 h-3.5 text-brand-600 flex-shrink-0 mt-0.5" />
                {g}
              </li>
            ))}
          </ul>
        </StepInfoDrawer>

        {/* v2.49.0 — copy polis periode sebelumnya menggantikan survei foto (diatur admin per produk) */}
        {/* v2.105.0 — mobil baru tanpa STNK belum punya polis sebelumnya. */}
        {priorPolicyAllowed && !brandNewNoStnk && (
          <SectionCard className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
                  <FileText size={14} className="shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
                  Masih punya copy polis sebelumnya?
                </p>
                <p className="text-2xs text-neutral-500 dark:text-neutral-400 leading-snug">
                  {priorPolicyConfig.anyInsurer
                    ? 'Polis sebelumnya boleh dari asuransi mana pun. '
                    : priorPolicyConfig.acceptedInsurers.length === 1
                    ? `Hanya polis sebelumnya dari ${priorPolicyConfig.acceptedInsurers[0]}. `
                    : 'Hanya polis sebelumnya dari asuransi di daftar. '}
                  Lampirkan copy polisnya (foto atau PDF), maka foto survei 5 sisi jadi opsional. Order diperiksa admin sebelum pembayaran dibuka.
                </p>
              </div>
              <motion.label
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                className="shrink-0 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:border-brand-400 transition-colors"
              >
                <Upload size={13} />
                {priorPolicyFile ? 'Ganti' : 'Unggah'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  aria-label="Unggah copy polis sebelumnya"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setPriorPolicyFile(file);
                    e.target.value = '';
                  }}
                />
              </motion.label>
            </div>
            {priorPolicyConfig.anyInsurer && (
              <div>
                <Label>Polis sebelumnya dari (opsional)</Label>
                <input
                  type="text"
                  value={priorPolicyInsurer}
                  maxLength={120}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPriorPolicyInsurer(e.target.value)}
                  placeholder="Nama asuransi di copy polis"
                  className={inputCls}
                  aria-label="Asuransi polis sebelumnya"
                />
              </div>
            )}
            {!priorPolicyConfig.anyInsurer && priorPolicyConfig.acceptedInsurers.length > 1 && (
              <div>
                <Label>Polis sebelumnya dari</Label>
                <select
                  value={priorInsurerName ?? ''}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPriorPolicyInsurer(e.target.value)}
                  className={inputCls}
                  aria-label="Asuransi polis sebelumnya"
                >
                  <option value="">Pilih asuransi</option>
                  {priorPolicyConfig.acceptedInsurers.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            )}
            {priorPolicyFile && (
              <>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
                  <span className="flex min-w-0 items-center gap-1.5 text-2xs font-semibold text-brand-700 dark:text-brand-300">
                    <CheckCircle size={13} className="shrink-0" />
                    <span className="truncate">{priorPolicyFile.name}</span>
                  </span>
                  <button
                    type="button"
                    aria-label="Hapus copy polis sebelumnya"
                    onClick={() => setPriorPolicyFile(null)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-white/70 dark:hover:bg-white/10 transition-colors"
                  >
                    <X size={13} />
                  </button>
                </div>
                <p className="text-2xs leading-snug text-neutral-500 dark:text-neutral-400">
                  {priorInsurerName === null
                    ? 'Pilih asuransi polis sebelumnya supaya foto survei jadi opsional.'
                    : photoCount === 0
                    ? 'Foto survei sekarang opsional. Anda bisa langsung lanjut ke data nasabah.'
                    : 'Foto yang sudah diunggah tetap dinilai. Hapus semua foto bila ingin lanjut hanya dengan copy polis.'}
                </p>
              </>
            )}
          </SectionCard>
        )}

        {brandNewNoStnk && nonSurvey && photoCount === 0 && !optionalPhotosOpen ? (
          <SectionCard>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-xs leading-snug text-neutral-600 dark:text-neutral-300">
                <span className="block font-semibold text-neutral-900 dark:text-white">Foto mobil tidak perlu</span>
                Mobil baru tanpa STNK cukup dengan BAST/BSTK di atas.
              </p>
              <button type="button" onClick={() => setOptionalPhotosOpen(true)} className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0">
                Tambah foto
              </button>
            </div>
          </SectionCard>
        ) : (
        <SectionCard coachDone="vehicle-docs">
          <div
            className="flex items-center justify-between mb-1"
            data-coach="vehicle-docs"
            data-coach-text="Unggah 5 foto mobil dari kamera: depan, kiri, kanan, belakang, dan interior. Pathy menilainya otomatis."
          >
            <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">Foto Survei Kendaraan (5 sisi)</p>
            <span className={`text-2xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full ${photoCount >= 5 ? 'bg-emerald-50 text-brand-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300'}`}>
              {photoCount}/5 foto
            </span>
          </div>
          <p className="mb-2 text-2xs leading-snug text-neutral-500 dark:text-neutral-400">
            {priorPolicySkip
              ? 'Opsional karena copy polis sebelumnya sudah dilampirkan. Bila diunggah, foto tetap dinilai seperti biasa.'
              : nonSurvey && brandNewNoStnk
              ? 'Tidak perlu untuk mobil baru tanpa STNK. Bila diunggah, kelima sisi tetap dinilai.'
              : brandNewNoStnk
              ? 'Wajib untuk mobil baru ini karena BAST/BSTK saja belum cukup: depan, kiri, kanan, belakang, dan interior.'
              : vehicleType === 'CAR' && uwProfile.isBrandNew
              ? 'Wajib untuk mobil baru yang sudah punya STNK: depan, kiri, kanan, belakang, dan interior.'
              : 'Wajib untuk mobil bekas: depan, kiri, kanan, belakang, dan interior. Ambil dengan kamera, atau pilih dari galeri bila foto diambil dalam 5 hari terakhir.'}
          </p>
          <div className="mb-3 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-200"
              style={{ width: `${Math.min(100, (photoCount / PHOTO_SLOTS.length) * 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {PHOTO_SLOTS.map((slot) => {
              const preview = photoPreviews[slot.id];
              const validation = photoValidation[slot.id];
              const isLoading = validation?.status === 'LOADING';
              const isInvalid = validation?.status === 'INVALID';
              const isValid = validation?.status === 'VALID';

              return (
                <div
                  key={slot.id}
                  className={`group relative rounded-xl border-2 border-dashed transition-[border-color,background-color] overflow-hidden aspect-[4/3] ${
                    preview
                      ? isInvalid
                        ? 'border-rose-400 border-solid'
                        : 'border-brand-500 border-solid bg-brand-500/5'
                      : 'border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.02] hover:border-brand-400'
                  }`}
                >
                  {preview ? (
                    <>
                      <img loading="lazy" src={preview} className="absolute inset-0 w-full h-full object-cover" alt={slot.label} />
                      {(isLoading || isInvalid) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-sm z-10 px-2">
                          {isLoading && <Loader2 className="w-5 h-5 text-white animate-spin" />}
                          {isInvalid && (
                            <div className="flex flex-col items-center gap-1 px-2 py-1 bg-rose-600/95 rounded-xl">
                              <AlertTriangle className="w-3.5 h-3.5 text-white" />
                              <span className="text-2xs font-semibold text-white text-center leading-tight">{validation.msg || 'Foto tidak sesuai'}</span>
                            </div>
                          )}
                        </div>
                      )}
                      {isValid && (
                        <div className="absolute top-1.5 left-1.5 bg-brand-700 rounded-full p-0.5 z-10 shadow-xs" aria-label={`Foto ${slot.label} valid`}>
                          <CheckCircle className="w-3.5 h-3.5 text-white" />
                        </div>
                      )}
                      {/* Mobile-first always-visible remove button (no hover-only trap on touchscreens) */}
                      <button
                        type="button"
                        aria-label={`Hapus foto ${slot.label}`}
                        onClick={() => {
                          setPhotoFiles(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setPhotoPreviews(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setPhotoValidation(prev => { const n = { ...prev }; delete n[slot.id]; return n; });
                          setAiResult(null);
                        }}
                        className="ag-press absolute right-1.5 top-1.5 z-20 flex h-8 !min-h-0 w-8 items-center justify-center rounded-full bg-black/70 text-white after:absolute after:-inset-1.5 after:content-['']"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 bg-black/65 text-white rounded-full text-[11px] font-semibold z-10">{slot.label}</div>
                    </>
                  ) : (
                    <>
                      {/* Ketuk kotak: buka kamera belakang di ponsel (di desktop jadi pemilih berkas). */}
                      <label className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 cursor-pointer px-2 pb-9 pt-2 text-center active:scale-95 transition-transform">
                        <SurveySlotGuide side={slot.id} className="w-14 h-8 text-neutral-400 group-hover:text-brand-600 transition-colors" />
                        <span className="flex items-center gap-1 text-xs font-semibold text-neutral-700 dark:text-neutral-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          {slot.label}
                        </span>
                        <span className="text-[11px] leading-tight text-neutral-500 dark:text-neutral-400">{slot.hint}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          aria-label={`Ambil foto ${slot.label} dengan kamera`}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handlePhotoUpload(file, slot.id, slot.desc);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {/* v2.49.0 — dua pilihan setara: kamera langsung atau galeri. Keduanya dinilai dengan aturan yang sama. */}
                      <div className="absolute bottom-1.5 inset-x-1.5 z-10 grid grid-cols-2 gap-1">
                        <label className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white/95 py-1 text-[11px] font-semibold text-brand-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/10 dark:text-brand-300 transition-colors">
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          Kamera
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            aria-label={`Foto ${slot.label} dengan kamera`}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handlePhotoUpload(file, slot.id, slot.desc);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white/95 py-1 text-[11px] font-semibold text-brand-700 hover:border-brand-400 dark:border-white/10 dark:bg-white/10 dark:text-brand-300 transition-colors">
                          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                          Galeri
                          <input
                            type="file"
                            accept="image/*"
                            aria-label={`Pilih foto ${slot.label} dari galeri`}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handlePhotoUpload(file, slot.id, slot.desc);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </>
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
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <p className="text-xs font-semibold">Pathy AI sedang memeriksa kondisi bodi & keaslian foto…</p>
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
            <p className="mt-2.5 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Unggah kelima sisi. Pathy menilai otomatis begitu 5 foto dan identitas STNK lengkap.
            </p>
          )}
        </SectionCard>
        )}

        {aiResult && (
          <SectionCard className="space-y-3">
            {aiResult.success && aiResult.scoreDetail ? (
              <SurveyScoreBreakdown score={aiResult.scoreDetail} />
            ) : null}
            {aiResult.success && aiResult.scoreDetail?.photos && aiResult.scoreDetail.photos.length > 0 ? (
              <SurveyPhotoFindings
                photos={aiResult.scoreDetail.photos}
                deductions={aiResult.scoreDetail.deductions}
                renderThumb={(p) => {
                  const src = photoPreviews[WIZARD_SLOT_FOR_SERVER[p.slot] ?? p.slot];
                  return src ? <img src={src} alt={`Foto ${p.label}`} className="w-full h-full object-cover" /> : null;
                }}
              />
            ) : null}

            {aiRejected && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-500/30 dark:bg-rose-900/20 flex flex-col gap-2">
                <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                  Order belum bisa diajukan dengan foto ini.
                  {aiResult.rejectionReason ? ` ${aiResult.rejectionReason}` : ''}
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  Ganti foto yang bermasalah dengan foto baru dari kamera, lalu nilai ulang.
                </p>
                <SecondaryBtn onClick={() => setAiResult(null)}>
                  Ganti foto dan nilai ulang
                </SecondaryBtn>
              </div>
            )}

            {(aiNeedsReview || aiFailed) && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-500/30 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4" />
                  {aiFailed ? 'Penilaian foto belum berhasil' : 'Sebagian foto belum terbaca'}
                </div>
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {aiNeedsReview
                    ? 'Pathy belum bisa membaca semua foto. Coba nilai ulang. Bila tetap belum terbaca, order diperiksa admin sebelum pembayaran dibuka.'
                    : 'Coba nilai ulang. Bila tetap gagal, order bisa diajukan dan diperiksa admin sebelum pembayaran dibuka.'}
                </p>
                {aiFailed && aiResult.error && (
                  <p role="alert" className="rounded-xl bg-amber-100/80 dark:bg-amber-950/50 px-2.5 py-1.5 text-2xs font-semibold text-amber-900 dark:text-amber-200">
                    {aiResult.error}
                  </p>
                )}
              </div>
            )}

            {photoCount >= 3 && !aiRejected && (
              <SecondaryBtn onClick={handleRunAI}>
                Nilai ulang ({photoCount} foto)
              </SecondaryBtn>
            )}
          </SectionCard>
        )}
      </div>
    );
  };

  // Step 4: Nasabah (Unified Input, No Old/New Split) + Diskon Agen + Rekap & Pengiriman
  const renderStep4 = () => {
    const breakdown = pricedBreakdown();
    const { code, name } = productInfo(vehicleType, coverageType);
    const cat = vehicleType === 'CAR' ? getVehicleCategory(sumInsured) : null;

    const priced = agentPricing(breakdown);
    const maxDisc = priced.maxDiscount;
    const maxDiscPct = Math.round(maxDisc * 1000) / 10;
    const currentDiscPct = Math.round(priced.discountRateApplied * 1000) / 10;
    const discountAmt = priced.discountAmount;
    const commAmt = Math.round(priced.premiumBase * priced.effectiveCommRate);
    const coins = Math.floor(priced.premiumBase * tierCoinRate / 1000);
    const grandTotal = priced.payable;
    const quickDiscountPcts = Array.from(
      new Set([0, 5, 10, 15, maxDiscPct].filter(p => p >= 0 && p <= maxDiscPct)),
    ).sort((a, b) => a - b);

    const handleSetDiscountPct = (rawPct: number) => {
      if (!Number.isFinite(rawPct)) {
        setDiscountRate(0);
        return;
      }
      const clampedPct = Math.max(0, Math.min(maxDiscPct, rawPct));
      setDiscountRate(clampedPct / 100);
    };

    const surveyStatusLabel = priorPolicySkip
      ? 'Tanpa survei foto (copy polis sebelumnya · dicek admin)'
      : nonSurveySkip
      ? 'Tanpa foto (mobil baru tanpa STNK, BAST/BSTK dicek admin)'
      : aiResult?.success && typeof aiResult.score === 'number'
        ? `Survei AI skor ${Math.round(aiResult.score)}/100${needsManualReview ? ' · Review manual' : ' · Lulus'}`
        : needsManualReview
          ? 'Review manual admin'
          : 'Foto terverifikasi';

    const premiumLines = buildPremiumLines({
      sumInsured,
      coverage: coverageType,
      baseRate: breakdown.rate,
      basePremium: breakdown.basePremium - breakdown.loadingAmount,
      loadingPct: breakdown.loadingPct,
      loadingAmount: breakdown.loadingAmount,
      addonsDetail: breakdown.addonsDetail,
      tplLimit: addons.tplLimit,
      paPassengerSeats: addons.paPassengerSeats,
      adminFee: breakdown.adminFee,
      stampDuty: breakdown.stampDuty,
      applicationFee: AGENT_APPLICATION_FEE,
      deliveryFee,
      discountAmount: discountAmt,
      discountRate: priced.discountRateApplied,
      termYears,
    }).lines;

    return (
      <div className="space-y-4" data-coach-done="holder">
        {/* Unified Customer Input Card — NO old/new customer split */}
        <SectionCard className="space-y-4">
          <div className="flex items-center justify-between gap-2" data-coach="holder">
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
                  setKycForm(EMPTY_KYC_FORM);
                  handleKtpRemove();
                }}
                className="text-[11px] font-semibold text-brand-700 dark:text-brand-300 hover:underline"
              >
                Klien CRM terpilih · Ganti
              </button>
            )}
          </div>

          {companyHolderSupported && (
            <HolderTypeSwitch value={holderType} onChange={(t) => { setHolderType(t); handleKtpRemove(); }} />
          )}

          {/* Instant 1-Tap CRM Quick-Fill Pills (shown automatically when CRM has matching clients) */}
          {suggestedClients.length > 0 && !selectedClient && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Isi cepat dari kontak CRM Anda (atau ketik langsung di bawah):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestedClients.map((c) => (
                  <motion.button
                    key={c.id}
                    type="button"
                    whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                    onClick={() => handleSelectCrmClient(c)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 hover:border-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/15 px-2.5 py-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 transition-colors"
                  >
                    <span className="w-4 h-4 rounded-full bg-neutral-200/80 text-neutral-900 dark:bg-white/10 dark:text-white flex items-center justify-center text-2xs font-bold">
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate max-w-[130px]">{c.name}</span>
                    {c.phone && <span className="text-neutral-400 font-medium hidden sm:inline">· {c.phone}</span>}
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label>{companyHolder ? 'Nama perusahaan' : 'Nama lengkap'}</Label>
              <input
                type="text"
                value={customerInput.name}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const val = e.target.value;
                  setCustomerInput((p) => ({ ...p, name: val }));
                  if (selectedClient && val !== selectedClient.name) setSelectedClient(null);
                }}
                className={inputCls}
                placeholder={companyHolder ? 'Nama sesuai NPWP, mis. PT Maju Jaya' : 'Nama sesuai KTP / STNK'}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Nomor HP / WhatsApp</Label>
              <input
                type="tel"
                value={customerInput.phone}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const val = e.target.value;
                  setCustomerInput((p) => ({ ...p, phone: val }));
                  if (selectedClient && val !== selectedClient.phone) setSelectedClient(null);
                }}
                className={`${inputCls}${phoneIsAgent ? ' border-rose-400 focus:ring-rose-400 dark:border-rose-500/60' : ''}`}
                aria-invalid={phoneIsAgent}
                placeholder="08xxxxxxxxxx"
              />
              {phoneIsAgent && (
                <p role="alert" className="mt-1 text-2xs font-medium text-rose-600 dark:text-rose-400">{kycErrors.phone}</p>
              )}
            </div>
          </div>

          <PolicyholderKycFields
            nik={customerInput.ktp}
            onNikChange={handleNikChange}
            form={kycForm}
            onChange={(patch) => setKycForm(prev => ({ ...prev, ...patch }))}
            addressRequired={addressRequired}
            errors={kycErrors}
            ktpPreview={ktpPreview}
            onKtpPicked={handleKtpPicked}
            onKtpRemove={handleKtpRemove}
            inputCls={inputCls}
            maxBirthDate={addDaysISO(todayISO, -17 * 365)}
            holderType={companyHolder ? 'COMPANY' : 'PERSONAL'}
            npwp={npwp}
            onNpwpChange={setNpwp}
          />

          <p className="text-2xs text-brand-700 dark:text-brand-300 font-medium flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            {selectedClient
              ? 'Terhubung dengan data CRM Anda — siap terbitkan polis.'
              : 'Nasabah baru otomatis tersimpan ke CRM Anda tanpa perlu daftar terpisah.'}
          </p>
        </SectionCard>

        {/* v2.35.0 — periode polis + pernyataan SPPA */}
        <SectionCard>
          <PolicyTermsCard
            startDate={policyStart}
            onStartDateChange={setPolicyStart}
            termYears={termYears}
            termChoices={termChoices}
            onTermYearsChange={setPolicyTermYears}
            sumInsured={sumInsured}
            minStart={startBounds.min}
            maxStart={startBounds.max}
            declarations={declarations}
            onToggleDeclaration={(key) => setDeclarations(prev => ({ ...prev, [key]: !prev[key] }))}
            inputCls={inputCls}
          />
        </SectionCard>

        {/* Diskon Nasabah (dibiayai dari komisi agen, diverifikasi otoritatif oleh server) */}
        {maxDisc > 0 && (
          <SectionCard className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Percent size={16} className="text-brand-700 dark:text-brand-300 shrink-0" />
                <h3 className="text-[15px] leading-6 font-semibold text-neutral-900 dark:text-white">
                  Diskon nasabah (opsional)
                </h3>
              </div>
              <span className="text-2xs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                Maks. {maxDiscPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {quickDiscountPcts.map(pct => {
                const active = Math.abs(currentDiscPct - pct) < 0.05;
                return (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSetDiscountPct(pct)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950'
                        : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/70 dark:bg-white/10 dark:text-neutral-200'
                    }`}
                  >
                    {pct === 0 ? 'Tanpa diskon' : pct === maxDiscPct ? `Maks (${pct}%)` : `${pct}%`}
                  </button>
                );
              })}
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={maxDiscPct}
                  step={0.5}
                  value={currentDiscPct}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleSetDiscountPct(parseFloat(e.target.value))
                  }
                  aria-label="Persentase diskon nasabah"
                  className="w-20 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 px-2.5 py-1.5 text-right text-sm font-semibold tabular-nums text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <span className="text-xs font-semibold text-neutral-500">%</span>
              </div>
            </div>

            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
              Diskon dipotong langsung dari komisi mitra dan diverifikasi ulang oleh server saat pengajuan.
            </p>
          </SectionCard>
        )}

        {/* Pre-Submit Recap + Total & Agent Earnings */}
        <SectionCard className="space-y-3">
          {/* Rekap kendaraan & status survei sebelum submit final */}
          <div className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.02] px-3.5 py-2.5 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-neutral-900 dark:text-white truncate">
                {vehicleDetails.make} {vehicleDetails.model} ({vehicleDetails.year})
              </span>
              <span className="font-mono text-2xs font-semibold text-neutral-600 dark:text-neutral-300 shrink-0">
                {vehicleDetails.plate || 'Plat belum diisi'}
              </span>
            </div>
            <p className="text-2xs text-neutral-500 dark:text-neutral-400">
              {surveyStatusLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 bg-neutral-100 text-neutral-700 dark:bg-white/10 dark:text-neutral-200 font-semibold text-2xs px-2.5 py-0.5 rounded-full">
              <FileText className="w-3 h-3" /> {code} — {name}
            </span>
            {selectedInsurerProduct && (
              <span className="inline-flex items-center bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 font-semibold text-2xs px-2.5 py-0.5 rounded-full">
                {selectedInsurerProduct.insurer_name ?? selectedInsurerProduct.insurer_code}
              </span>
            )}
            <ZoneBadge zone={zone} />
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-white/5 px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-2xs font-medium text-neutral-500 dark:text-neutral-400">
                Total bayar · polis {termYears > 1 ? `${termYears} tahun, ` : ''}{formatDateId(policyStart)} s/d {formatDateId(policyEnd)}
              </p>
              <p className="text-xl font-bold text-neutral-900 dark:text-white tabular-nums">
                {formatIDR(grandTotal)}
              </p>
              {discountAmt > 0 && (
                <p className="text-2xs text-brand-700 dark:text-brand-300 font-semibold tabular-nums">
                  Sudah dipotong diskon {currentDiscPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% (-{formatIDR(discountAmt)})
                </p>
              )}
            </div>
            <div className="text-right text-2xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              <p>Tarif OJK <strong className="text-neutral-800 dark:text-neutral-200">{(breakdown.rate * 100).toFixed(2)}%</strong></p>
              {cat && <p>Kategori {cat}</p>}
            </div>
          </div>

          {breakdown.loadingAmount > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2 flex items-center justify-between">
              <span className="text-2xs font-semibold text-amber-800 dark:text-amber-200">
                Loading usia kendaraan {breakdown.loadingPct}% · sudah termasuk di total
              </span>
              <span className="text-xs font-bold text-amber-800 dark:text-amber-200 ag-num tabular-nums">+{formatIDR(breakdown.loadingAmount)}</span>
            </div>
          )}

          {selectedEvaluation && selectedEvaluation.findings.length > 0 && (
            <ul className="space-y-1">
              {selectedEvaluation.findings.map(f => (
                <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-neutral-600 dark:text-neutral-300">
                  {f.severity === 'REFER'
                    ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-500" />
                    : <Info size={12} className="mt-0.5 shrink-0 text-brand-600" />}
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
                  <dl className="divide-y divide-neutral-100 dark:divide-white/5">
                    {selectedDeductibles.map(d => (
                      <div key={d.label} className="flex items-start justify-between gap-3 py-1.5">
                        <dt className="text-2xs text-neutral-600 dark:text-neutral-300">{d.label}</dt>
                        <dd className="text-right text-2xs font-semibold text-neutral-900 dark:text-neutral-100">{d.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {selectedClauses.length > 0 && (
                  <div>
                    <p className="text-2xs font-semibold text-neutral-600 dark:text-neutral-300 mb-1">Klausula</p>
                    <p className="text-2xs leading-relaxed text-neutral-600 dark:text-neutral-300">{selectedClauses.join(' · ')}</p>
                  </div>
                )}
                {selectedSubjectivities.length > 0 && (
                  <div>
                    <p className="text-2xs font-semibold text-neutral-600 dark:text-neutral-300 mb-1">Syarat penerimaan</p>
                    <ul className="space-y-1">
                      {selectedSubjectivities.map(x => (
                        <li key={x} className="text-2xs leading-snug text-neutral-600 dark:text-neutral-300">• {x}</li>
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
                Komisi{hideComm ? '' : ` ${(Math.round(priced.effectiveCommRate * 1000) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`}
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[15px] leading-[22px] font-semibold text-brand-700 dark:text-brand-300 tabular-nums">{hideComm ? 'Rp ••••' : formatIDR(commAmt)}</p>
            </div>
            <div className="rounded-xl bg-amber-50 px-3 py-2.5 dark:bg-amber-500/10">
              <p className="text-[13px] leading-[18px] font-medium text-ds-amber">Reward koin</p>
              <p className="mt-0.5 text-[15px] leading-[22px] font-semibold text-ds-amber dark:text-amber-400 tabular-nums">{hideComm ? '••••' : coins.toLocaleString('id-ID')}</p>
            </div>
          </div>
        </SectionCard>

        {/* Compact Delivery Options */}
        <SectionCard className="space-y-3">
          <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-neutral-900 dark:text-white">Pengiriman polis</h3>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'DIGITAL', label: 'Polis Digital', sub: 'Gratis', icon: Smartphone },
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
                  className={`rounded-xl border-2 p-2.5 text-left transition-colors ${
                    active ? 'border-brand-600 bg-brand-50 dark:bg-brand-500/15' : 'border-neutral-200 dark:border-white/10'
                  }`}
                >
                  <Icon size={15} className={active ? 'text-brand-700 dark:text-brand-300' : 'text-neutral-400'} />
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white mt-1 leading-tight">{opt.label}</p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{opt.sub}</p>
                </motion.button>
              );
            })}
          </div>

          <p className="text-2xs text-neutral-500 dark:text-neutral-400 leading-snug">
            E-polis selalu dikirim ke email dan WhatsApp nasabah.
            {addressRequired ? ' Polis cetak dikirim ke alamat di data pemegang polis.' : ''}
          </p>

          {deliveryMethod !== 'DIGITAL' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {(['JABODETABEK', 'OUTSIDE'] as const).map(r => (
                <motion.button
                  key={r}
                  type="button"
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => setDeliveryRegion(r)}
                  className={`py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    deliveryRegion === r
                      ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-neutral-200 dark:border-white/10 text-neutral-500'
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
          title="Rincian premi & diskon"
          summary={`${premiumLines.length} komponen, total ${formatIDR(grandTotal)}`}
        >
          {/* v2.27.0 — setiap komponen tampil sebagai baris sendiri (tidak digabung)
              dan jumlahnya sama dengan Total Premi di atas. */}
          <PremiumLinesList lines={premiumLines} total={grandTotal} />
          {/* v2.27.0 — diskon maks. = komisi produk (maks. 25%), dibiayai dari komisi agen. */}
          <p className="mt-2 pt-2 border-t border-neutral-100 dark:border-white/10 text-[11px] text-neutral-500 dark:text-neutral-400">
            {maxDisc > 0
              ? `Diskon maksimal ${(maxDisc * 100).toFixed(0)}%, sama dengan komisi produk ini. Setiap diskon yang Anda berikan mengurangi komisi Anda.`
              : 'Produk ini belum bisa diberi diskon.'}
          </p>
        </StepInfoDrawer>

        {/* v2.35.0 — yang masih kurang sebelum order bisa diajukan */}
        <AnimatePresence initial={false}>
          {step4Missing.length > 0 && (
            <motion.div
              key="step4-missing"
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 6 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-500/30 dark:bg-amber-900/20"
              role="status"
            >
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <ClipboardList className="w-4 h-4 shrink-0" />
                Lengkapi dulu sebelum mengajukan
              </p>
              <p className="mt-1 text-2xs leading-relaxed text-amber-700 dark:text-amber-300">
                {step4Missing.join(' · ')}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const ensureInvoiceUrl = async (): Promise<string | null> => {
    if (!orderId) return null;
    if (invoiceUrl) return invoiceUrl;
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
      total_premium: agentPricing(breakdown).payable,
    });
    const safeInvoice = safeAgentUrl(result?.invoice_url);
    if (!safeInvoice) {
      // Server menolak invoice tanpa persetujuan SPPA (409 SPPA_CONSENT_REQUIRED).
      setPayError('Gagal membuat invoice pembayaran. Pastikan SPPA sudah disetujui nasabah atau atestasi tersimpan, lalu coba lagi.');
      return null;
    }
    setInvoiceUrl(safeInvoice);
    return safeInvoice;
  };

  const handlePay = async () => {
    if (!orderId) return;
    setPayLoading(true);
    setPayError('');
    const safeInvoice = await ensureInvoiceUrl();
    setPayLoading(false);
    if (safeInvoice) {
      window.open(safeInvoice, '_blank', 'noopener,noreferrer');
    }
  };

  /** Gagal mengajukan: data tetap ada, mitra kembali ke langkah Nasabah. */
  const retryFromError = () => {
    orderStarted.current = false;
    setOrderError('');
    setStep(4);
  };

  // Langkah 5: mengirim order. Setelah nomornya keluar, layarnya diganti
  // renderOrderSent di bawah.
  const renderStep5 = () => (
    <div className="flex flex-col items-center gap-4 py-2">
      {submitting && (
        <SectionCard className="w-full space-y-3">
          <div role="status" className="flex items-center gap-2 text-brand-700 dark:text-brand-300">
            <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <p className="text-sm font-semibold">Mengirim order dan foto kendaraan…</p>
          </div>
          <FlowCardSkeleton count={2} columns={1} />
        </SectionCard>
      )}

      {!submitting && orderError && (
        <SectionCard className="w-full max-w-md space-y-3">
          <div role="alert" className="space-y-1.5">
            <p className="flex items-center gap-2 text-[17px] font-semibold text-neutral-900 dark:text-white">
              <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" /> Order belum terkirim
            </p>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">{orderError}</p>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              Data yang Anda isi masih ada. Bila koneksi sempat putus, cek menu Polis dulu supaya order tidak dobel.
            </p>
          </div>
          <button type="button" onClick={retryFromError} className="ag-btn ag-btn--primary ag-press w-full">Periksa dan kirim lagi</button>
          <button type="button" onClick={onDone} className="ag-btn ag-btn--quiet ag-press w-full">Kembali ke Beranda</button>
        </SectionCard>
      )}
    </div>
  );

  // Order terkirim: kepala bukit yang sama dengan Beranda, lalu tiga langkah
  // berikutnya dan satu tombol utama.
  const orderSent = step === 5 && !submitting && Boolean(orderNumber);
  const renderOrderSent = () => {
    const firstName = customerInput.name.trim().split(/\s+/)[0] || 'nasabah';
    const nextSteps = needsManualReview
      ? [
        [`${firstName} menyetujui SPPA`, 'Lewat tautan WhatsApp, berlaku 7 hari.'],
        ['Foto dan data kendaraan ditinjau', 'Pembayaran terbuka setelah disetujui.'],
        [`${firstName} membayar, polis terbit`, 'Komisi masuk ke Dompet setelah pembayaran diterima.'],
      ]
      : [
        [`${firstName} menyetujui SPPA`, 'Lewat tautan WhatsApp, berlaku 7 hari.'],
        [`${firstName} membayar premi`, 'Tagihan dibuat setelah SPPA disetujui.'],
        ['Polis terbit', 'Komisi masuk ke Dompet setelah pembayaran diterima.'],
      ];
    const handoff = {
      orderId,
      orderNumber,
      clientName: customerInput.name.trim(),
      clientPhone: customerInput.phone,
      vehicleLabel: `${vehicleDetails.make} ${vehicleDetails.model}`.trim(),
    };
    return (
      <div className="ag-home agb-sent">
        <BukitHero part={dayPart} scene={<AgHeroScene part={dayPart} />} className="agb-hero--sent" label="Order terkirim">
          <span className="agb-sent__tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} /></svg>
          </span>
          <h2 className="agb-sent__title" role="status">Order terkirim</h2>
          <p className="agb-note">{[vehicleDetails.model || vehicleDetails.make, selectedInsurerProduct?.insurer_name].filter(Boolean).join(', ')}</p>
          <p className="agb-sent__no">No. order <span className="ag-num">{orderNumber}</span></p>
          {stickyCommAmt !== null && (
            <button type="button" onClick={toggleHideComm} aria-pressed={hideComm} className="agb-pending ag-press ag-num"
              aria-label={hideComm ? 'Tampilkan komisi' : `Komisi ${formatIDR(stickyCommAmt)} bila polis aktif. Ketuk untuk menyembunyikan.`}>
              {hideComm ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
              {hideComm ? 'Komisi Rp ••••' : `Komisi ${formatIDR(stickyCommAmt)} bila polis aktif`}
            </button>
          )}
        </BukitHero>

        <div className="ag-home-sheet agb-sent__sheet">
          {attachFailed.length > 0 && (
            <div className="aqq-note" data-tone="warn" role="alert">
              <AlertTriangle size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
              <span>
                Order tersimpan, tetapi {attachFailed.length === 1 ? 'satu berkas' : `${attachFailed.length} berkas`} belum terunggah: {attachFailed.join(', ')}.
                {' '}Kirim berkas itu ke admin SurePath dengan nomor order di atas supaya order bisa diperiksa.
              </span>
            </div>
          )}
          <section aria-label="Langkah berikutnya" className="ag-glass p-4">
            <h3 className="ag-title">Tinggal tiga langkah</h3>
            <ol className="agb-next">
              {nextSteps.map(([title, hint], i) => (
                <li key={title} data-now={i === 0 || undefined}>
                  <span className="agb-next__no" aria-hidden="true">{i + 1}</span>
                  <span className="min-w-0"><span className="agb-next__title">{title}</span><span className="agb-next__hint">{hint}</span></span>
                </li>
              ))}
            </ol>
          </section>

          {needsManualReview ? (
            <SppaHandoffPanel {...handoff} waitingReview />
          ) : !invoiceUrl ? (
            <SppaHandoffPanel {...handoff} onPayOnDevice={handlePay} payLoading={payLoading} payError={payError} />
          ) : (
            <div className="space-y-3">
              <div className="agb-source" data-done="true">
                <span className="agb-source__icon" aria-hidden="true"><CheckCircle size={18} strokeWidth={2} /></span>
                <p className="min-w-0 flex-1"><span className="agb-source__title">Tagihan siap dibayar</span><span className="agb-source__hint">Buka halaman pembayaran di HP ini.</span></p>
                <button
                  type="button"
                  onClick={() => {
                    const safe = safeAgentUrl(invoiceUrl);
                    if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
                  }}
                  className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0"
                >
                  Buka
                </button>
              </div>
              <SppaHandoffPanel {...handoff} />
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            {onOrderCreated && (
              <button type="button" onClick={() => onOrderCreated(orderNumber)} className="ag-btn ag-btn--quiet ag-press">
                <ClipboardList size={16} aria-hidden="true" /> Lihat Status Order
              </button>
            )}
            <button type="button" onClick={onDone} className="ag-btn ag-btn--quiet ag-press">Selesai</button>
          </div>

          {onPlay && <WaitCard lang={lang} onOpen={onPlay} />}
        </div>
      </div>
    );
  };

  // ─── StepFlowShell configuration (5 Crisp Vehicle-First Steps) ─────────────

  const visibleSteps = ['Kendaraan', 'Asuransi', 'Foto', 'Nasabah', 'Kirim'];
  const sellTitle = vehicleType === 'CAR' ? 'Jual polis mobil' : 'Jual polis motor';
  const vehicleLine = `${coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO'} ${vehicleDetails.make} ${vehicleDetails.model} ${vehicleDetails.year}`.replace(/\s+/g, ' ').trim();

  const stepMeta: Record<number, { title: string; note?: string; nextLabel?: string; canNext?: boolean }> = {
    1: { title: sellTitle, nextLabel: 'Pilih Asuransi', canNext: canProceedStep1 },
    2: { title: 'Pilih asuransi', nextLabel: 'Lanjut ke Foto', canNext: canProceedStep2 },
    3: {
      title: 'STNK dan foto',
      note: priorPolicySkip
        ? 'Copy polis sebelumnya terlampir, jadi foto survei opsional.'
        : nonSurveySkip
        ? (bstkFile
          ? 'BSTK terlampir, jadi foto survei opsional.'
          : 'Mobil baru tanpa survei foto: unggah BSTK dari dealer untuk melanjutkan.')
        : brandNewNoStnk
        ? 'Lengkapi nomor rangka dan mesin dari BAST/BSTK, lalu foto 5 sisi kendaraan.'
        : 'Cocokkan data dengan STNK, lalu foto 5 sisi kendaraan untuk dinilai Pathy.',
      nextLabel: bstkRequired && !bstkFile
        ? 'Unggah BSTK dulu'
        : needsManualReview ? 'Lanjut (Review Manual)' : 'Isi Data Nasabah',
      canNext: canProceedStep3,
    },
    4: {
      title: 'Data nasabah',
      note: 'Nasabah membaca dan menyetujui SPPA sendiri sebelum membayar.',
      nextLabel: 'Ajukan SPPA',
      canNext: canProceedStep4 && identityComplete,
    },
    5: { title: 'Kirim order' },
  };

  const currentMeta = stepMeta[step] ?? stepMeta[1];
  const shellStepIndex = Math.min(Math.max(0, step - 1), visibleSteps.length - 1);

  const handleBack = () => {
    if (step === 1 && entryView === 'form' && !stnkPrefilled) {
      setStnkPreview(null);
      setEntryView('scan');
    } else if (step === 5 || step <= 1) {
      onBack();
    } else {
      setStep((s) => s - 1);
    }
  };

  const handleStepSelect = (idx: number) => {
    if (step === 5) return;
    moveTo(idx + 1);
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

  const stickyPricing = liveBreakdown && selectedInsurerProduct ? agentPricing(pricedBreakdown()) : null;
  // Sebelum asuransi dipilih, bilah bawah menulis harga yang sama dengan daftarnya:
  // satu angka bila semuanya sama, "Mulai dari" bila berbeda.
  const listTotals = step === 2 && !stickyPricing
    ? eligibilityRows.filter(r => r.evaluation.decision !== 'DECLINE' && r.breakdown).map(estimatedRowTotal)
    : [];
  const lowestTotal = listTotals.length > 0 ? Math.min(...listTotals) : null;
  const pricesDiffer = listTotals.some(v => v !== lowestTotal);
  const stickyCommAmt = stickyPricing ? Math.round(stickyPricing.premiumBase * stickyPricing.effectiveCommRate) : null;

  // Judul dan tombol mundur ada di bar atas aplikasi. Di layar pertama dan
  // setelah order terkirim, tombol kirinya menutup alur ini.
  const scanFirst = step === 1 && entryView === 'scan';
  const inBar = useFocusBar({
    title: orderSent ? sellTitle : currentMeta.title,
    eyebrow: orderSent ? 'Selesai' : step === 1 ? undefined : (vehicleDetails.model || vehicleDetails.make),
    onBack: step === 5 || (!nested && (scanFirst || (step === 1 && stnkPrefilled))) ? undefined : handleBack,
    hero: orderSent,
    steps: orderSent ? undefined : { labels: visibleSteps, current: shellStepIndex, onSelect: step < 5 ? handleStepSelect : undefined, onGuide: vehicleType === 'CAR' && agentId ? () => restartCoach(agentId) : undefined },
  });

  if (orderSent) return renderOrderSent();

  return (
    <div className="px-4 pt-3">
      <StepFlowShell
        intentLabel={vehicleType === 'CAR' ? 'Beli Polis · Mobil' : 'Beli Polis · Motor'}
        intentTone="emerald"
        title={currentMeta.title}
        header={(
          <AgStepHeader
            title={currentMeta.title}
            steps={visibleSteps}
            current={shellStepIndex}
            onBack={handleBack}
            onStepSelect={step < 5 ? handleStepSelect : undefined}
            note={currentMeta.note}
            inBar={inBar}
          />
        )}
        footerHint="Premi muncul di sini setelah data kendaraan lengkap."
        steps={visibleSteps}
        currentStep={shellStepIndex}
        onBack={handleBack}
        onStepSelect={step < 5 ? handleStepSelect : undefined}
        onNext={step >= 1 && step <= 4 ? () => moveTo(step + 1) : undefined}
        nextLabel={currentMeta.nextLabel}
        nextCoach={step === 1 ? 'to-insurer' : undefined}
        nextDisabled={currentMeta.canNext === false}
        hideFooter={step === 5 || scanFirst}
        livePremiumLabel={pricesDiffer ? 'Mulai dari' : 'Total bayar'}
        livePremiumValue={
          liveBreakdown
            ? formatIDR(step >= 4 ? agentPricing(pricedBreakdown()).payable : (stickyPricing ? stickyPricing.payable : lowestTotal ?? estimateTotal ?? 0))
            : undefined
        }
        livePremiumSub={selectedInsurerProduct?.insurer_name ?? (coverageType === 'COMPREHENSIVE' ? 'All Risk' : 'TLO')}
        livePremiumExtra={
          stickyCommAmt !== null && step < 5 ? (
            <button
              type="button"
              onClick={toggleHideComm}
              aria-pressed={hideComm}
              aria-label={hideComm ? 'Tampilkan estimasi komisi' : 'Sembunyikan estimasi komisi'}
              className="relative inline-flex max-w-full !min-h-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold leading-tight text-neutral-600 dark:text-neutral-300 transition-colors tabular-nums after:absolute after:-inset-x-2 after:-inset-y-3.5 after:content-['']"
            >
              {hideComm ? <Eye size={11} /> : <EyeOff size={11} />}
              <span>{hideComm ? 'Komisi ••••' : `Komisi ${formatIDR(stickyCommAmt)}`}</span>
            </button>
          ) : undefined
        }
      >
        {renderCurrentStep()}
      </StepFlowShell>
    </div>
  );
};

export default VehicleUnderwritingWizard;
