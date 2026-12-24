// Hitung cepat (Apps Mitra).
//
// Nasabah minta harga premi: mitra memindai STNK, Pathy membaca dan mencocokkan
// kendaraan ke database harga, mitra memilih jaminan, lalu kartu setiap
// asuransi aktif muncul lengkap dengan premi, komisi dan koin. Kartu dibuka
// untuk rincian per baris, disimpan atas nama nasabah, dikirim lewat WhatsApp,
// dan kapan pun nasabah setuju dilanjutkan ke wizard pembelian yang sudah
// terisi. Semua angka berasal dari services/quickQuote.ts, yang memakai rumus
// yang sama dengan wizard pembelian dan server.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Language } from '../../../types';
import type { SpClient, SpInsurerProduct, SpQuote } from '../../../services/dbTypes';
import { formatIDR } from '../../../src/i18n';
import { extractStnkOcr, type StnkOcrResult } from '../../../services/stnkOcr';
import { listPurchasableInsurerProducts } from '../../../services/insurers';
import { getAgentQuotes, saveQuote } from '../../../services/commissions';
import { PROVINCES, TPL_OPTIONS, getZone, type AddOns, type CoverageType } from '../../../services/ojkRates';
import { useMyTierCoinRate } from '../../../hooks/useMyTierCoinRate';
import { PremiumLinesList } from '../../shared/PremiumLinesList';
import { useToast } from '../../ui';
import VehicleUnderwritingWizard from '../VehicleUnderwritingWizard';
import {
  AgBottomSheet, AgButton, AgCountUp, AgEmpty, AgIcon, AgPageHeader, AgSegmentedTabs, AgSkeleton,
  type AgIconName,
} from '../ui/kit';
import {
  EMPTY_ADDONS,
  MATCH_CONFIDENT,
  VEHICLE_BRANDS,
  addonSummary,
  addonsForCoverage,
  buildQuickQuoteData,
  buildQuickQuoteShareText,
  cheapestEligibleId,
  coverageLabel,
  getModelsForBrand,
  isQuickQuoteExpired,
  marketRange,
  matchVehicleFromStnk,
  parseQuickQuote,
  priceAllProducts,
  priceQuickQuote,
  productDiscountCap,
  provinceFromPlate,
  quickQuoteTitle,
  toWizardPrefill,
  waNumber,
  whatsappUrl,
  type QuickQuoteData,
  type QuickQuotePrice,
  type QuickQuoteSort,
  type QuickQuoteVehicle,
  type VehicleMatchCandidate,
  type WizardPrefill,
} from '../../../services/quickQuote';
import '../../../src/styles/agent-quick.css';

type View = 'start' | 'vehicle' | 'coverage' | 'insurers' | 'saved';

const STEPS: Array<{ id: View; label: string }> = [
  { id: 'start', label: 'Pindai' },
  { id: 'vehicle', label: 'Kendaraan' },
  { id: 'coverage', label: 'Jaminan' },
  { id: 'insurers', label: 'Asuransi' },
];
const VIEW_ORDER: View[] = ['start', 'vehicle', 'coverage', 'insurers', 'saved'];
const VIEW_TITLE: Record<View, { title: string; subtitle: string }> = {
  start: { title: 'Pindai STNK', subtitle: 'Harga premi mobil dalam satu menit' },
  vehicle: { title: 'Cocokkan kendaraan', subtitle: 'Periksa hasil bacaan sebelum menghitung' },
  coverage: { title: 'Pilih jaminan', subtitle: 'All Risk atau TLO, plus perluasan' },
  insurers: { title: 'Bandingkan asuransi', subtitle: 'Buka kartu untuk melihat rinciannya' },
  saved: { title: 'Hitungan tersimpan', subtitle: 'Kirim ke nasabah atau lanjutkan pembelian' },
};
const EASE = [0.22, 1, 0.36, 1] as const;
const CURRENT_YEAR = new Date().getFullYear();

/** Foto STNK per hitungan tersimpan, hanya selama aplikasi terbuka. */
const stnkPhotoCache = new Map<string, File>();

const rp = (n: number) => formatIDR(Math.round(n));
const idDate = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
const initials = (name: string) => name.split(/\s+/).filter(w => w && !/^(PT|ASURANSI|TBK)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'A';

const EMPTY_VEHICLE: QuickQuoteVehicle = {
  brand: '', model: '', year: CURRENT_YEAR - 3, plate: '', province: '', sumInsured: 0,
};

interface SavedEntry { row: SpQuote; data: QuickQuoteData }

interface Props {
  agentId: string;
  agent: any;
  clients: SpClient[];
  lang: Language;
  /** Data KYC belum lengkap (v2.60.0): hitung dan simpan boleh, beli belum. */
  pendingVerification?: boolean;
  onBack: () => void;
  /** Order dibuat dari wizard pembelian. */
  onOrderCreated?: () => void;
}

const AgentQuickQuote: React.FC<Props> = ({
  agentId, agent, clients, lang, pendingVerification = false, onBack, onOrderCreated,
}) => {
  const reduce = useReducedMotion();
  const toast = useToast();
  const tierCoinRate = useMyTierCoinRate();

  const [view, setView] = useState<View>('start');
  const [dir, setDir] = useState<1 | -1>(1);
  const go = useCallback((next: View) => {
    setDir(VIEW_ORDER.indexOf(next) >= VIEW_ORDER.indexOf(view) ? 1 : -1);
    setView(next);
    if (typeof window !== 'undefined') {
      const main = document.querySelector('.ag-screen') as HTMLElement | null;
      (main ?? document.scrollingElement)?.scrollTo?.({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    }
  }, [view, reduce]);

  // ── Pindai STNK ──
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [stnkFile, setStnkFile] = useState<File | null>(null);
  const [stnkPreview, setStnkPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [ocr, setOcr] = useState<StnkOcrResult | null>(null);
  const [scanError, setScanError] = useState('');
  useEffect(() => () => { if (stnkPreview) URL.revokeObjectURL(stnkPreview); }, [stnkPreview]);

  // ── Kendaraan & jaminan ──
  const [vehicle, setVehicle] = useState<QuickQuoteVehicle>(EMPTY_VEHICLE);
  const [priceTouched, setPriceTouched] = useState(false);
  const [match, setMatch] = useState<QuickQuoteData['match']>({ source: 'MANUAL', score: null });
  const [candidates, setCandidates] = useState<VehicleMatchCandidate[]>([]);
  const [coverage, setCoverage] = useState<CoverageType>('COMPREHENSIVE');
  const [addons, setAddons] = useState<AddOns>({ ...EMPTY_ADDONS });
  const effectiveAddons = useMemo(() => addonsForCoverage(coverage, addons), [coverage, addons]);

  // ── Produk asuransi (per jaminan) ──
  const [products, setProducts] = useState<Partial<Record<CoverageType, SpInsurerProduct[]>>>({});
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState('');
  const [productsReload, setProductsReload] = useState(0);
  const needProducts = view !== 'start';
  useEffect(() => {
    if (!needProducts || products[coverage]) return undefined;
    let alive = true;
    setProductsLoading(true);
    setProductsError('');
    listPurchasableInsurerProducts('CAR', coverage)
      .then(list => { if (alive) setProducts(prev => ({ ...prev, [coverage]: list })); })
      .catch(() => { if (alive) setProductsError('Daftar asuransi gagal dimuat. Periksa koneksi lalu coba lagi.'); })
      .finally(() => { if (alive) setProductsLoading(false); });
    return () => { alive = false; };
  }, [needProducts, coverage, products, productsReload]);
  const currentProducts = products[coverage];

  const [sort, setSort] = useState<QuickQuoteSort>('recommended');
  const priceArgs = useMemo(() => ({ vehicle, coverage, addons: effectiveAddons, tierCoinRate }), [vehicle, coverage, effectiveAddons, tierCoinRate]);
  const rows = useMemo(() => (currentProducts ? priceAllProducts(currentProducts, priceArgs, sort) : []), [currentProducts, priceArgs, sort]);
  const cheapestId = useMemo(() => cheapestEligibleId(rows), [rows]);
  const cheapest = rows.find(r => r.product.id === cheapestId) ?? null;

  // ── Rincian ──
  const [detailId, setDetailId] = useState<string | null>(null);
  const [discountRate, setDiscountRate] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const detailProduct = currentProducts?.find(p => p.id === detailId) ?? null;
  const detailPrice = useMemo(
    () => (detailProduct ? priceQuickQuote({ ...priceArgs, product: detailProduct, discountRate }) : null),
    [detailProduct, priceArgs, discountRate],
  );

  // ── Simpanan ──
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string | null; data: QuickQuoteData } | null>(null);
  const [recheck, setRecheck] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'warn' | 'danger'; text: string } | null>(null);
  const [savedList, setSavedList] = useState<SavedEntry[] | null>(null);
  const [listError, setListError] = useState(false);
  const [listReload, setListReload] = useState(0);
  useEffect(() => {
    if (!agentId) return undefined;
    let alive = true;
    setListError(false);
    getAgentQuotes(agentId)
      .then(list => {
        if (!alive) return;
        setSavedList(list.flatMap(row => {
          const data = parseQuickQuote(row);
          return data ? [{ row, data }] : [];
        }));
      })
      .catch(() => { if (alive) { setListError(true); setSavedList([]); } });
    return () => { alive = false; };
  }, [agentId, listReload]);

  const [buying, setBuying] = useState<WizardPrefill | null>(null);

  const matchedClient = useMemo(() => {
    const phone = waNumber(customerPhone);
    const name = customerName.trim().toLowerCase();
    return clients.find(c => (phone && waNumber(c.phone ?? '') === phone) || (name && c.name?.trim().toLowerCase() === name)) ?? null;
  }, [clients, customerName, customerPhone]);

  // ── Pindai ──
  const applyScan = useCallback((result: StnkOcrResult) => {
    const m = matchVehicleFromStnk({
      brand: result.brand, model: result.model, variant: result.variant, cylinderCc: result.cylinderCc, year: result.year,
    });
    const year = result.year ?? CURRENT_YEAR - 3;
    const plate = (result.plate ?? '').toUpperCase();
    const regionOk = result.region && PROVINCES.includes(result.region) ? result.region : null;
    const best = m.best && m.best.score >= MATCH_CONFIDENT ? m.best : null;
    setCandidates(m.candidates);
    setMatch({ source: 'STNK', score: m.best?.score ?? null });
    setPriceTouched(false);
    setVehicle({
      brand: m.brand ?? '',
      model: best?.model ?? '',
      year,
      plate,
      province: provinceFromPlate(plate, regionOk),
      sumInsured: best?.marketValue ?? 0,
      color: result.color ?? undefined,
      chassis: result.vin ?? undefined,
      engine: result.engineNo ?? undefined,
      ownerName: result.ownerName ?? undefined,
    });
    if (result.ownerName) setCustomerName(prev => prev || titleCase(result.ownerName ?? ''));
  }, []);

  const handlePick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setScanError('Pilih foto STNK (JPG atau PNG).'); return; }
    setScanError('');
    setOcr(null);
    setStnkFile(file);
    // Pratinjau dibuat dari salinan byte dengan tipe tetap, bukan dari objek
    // berkas input, supaya src gambar tidak pernah berasal dari teks DOM.
    const previewMime = file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    void file.arrayBuffer()
      .then((buf) => setStnkPreview(URL.createObjectURL(new Blob([buf], { type: previewMime }))))
      .catch(() => setStnkPreview(null));
    setScanning(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await extractStnkOcr(reader.result as string, file.type || 'image/jpeg');
        setOcr(result);
        if (result.status === 'ERROR' || (!result.brand && !result.plate && !result.model)) {
          setScanError('Pathy belum bisa membaca STNK ini. Foto ulang di tempat terang, atau isi data kendaraan sendiri.');
          return;
        }
        applyScan(result);
        go('vehicle');
      } catch {
        setScanError('Pemindaian gagal. Periksa koneksi lalu coba lagi, atau isi data kendaraan sendiri.');
      } finally {
        setScanning(false);
      }
    };
    reader.onerror = () => { setScanning(false); setScanError('Foto tidak bisa dibaca. Coba foto lain.'); };
    reader.readAsDataURL(file);
  };

  const startManual = () => {
    setOcr(null);
    setStnkFile(null);
    setStnkPreview(null);
    setCandidates([]);
    setMatch({ source: 'MANUAL', score: null });
    setPriceTouched(false);
    setVehicle(EMPTY_VEHICLE);
    go('vehicle');
  };

  const resetAll = () => {
    startManual();
    setCustomerName('');
    setCustomerPhone('');
    setCoverage('COMPREHENSIVE');
    setAddons({ ...EMPTY_ADDONS });
    setSaved(null);
    setNotice(null);
    setDetailId(null);
    setDiscountRate(0);
    go('start');
  };

  // ── Kendaraan: ubah model/tahun → isi harga pasar bila belum diubah sendiri ──
  const updateVehicle = (patch: Partial<QuickQuoteVehicle>) => {
    setVehicle(prev => {
      const next = { ...prev, ...patch };
      if (patch.plate !== undefined) {
        const prov = provinceFromPlate(patch.plate);
        if (prov) next.province = prov;
      }
      if ((patch.brand !== undefined || patch.model !== undefined || patch.year !== undefined) && !priceTouched) {
        const range = marketRange(next.brand, next.model, next.year);
        next.sumInsured = range?.mid ?? 0;
      }
      return next;
    });
  };
  const range = marketRange(vehicle.brand, vehicle.model, vehicle.year);
  const vehicleReady = Boolean(vehicle.brand && vehicle.model && vehicle.year >= 1980 && vehicle.province && vehicle.sumInsured >= 10_000_000);

  // ── Simpan ──
  const currentData = useCallback((price: QuickQuotePrice): QuickQuoteData => buildQuickQuoteData({
    vehicle, coverage, addons: effectiveAddons, price, customerName, customerPhone, match,
  }), [vehicle, coverage, effectiveAddons, customerName, customerPhone, match]);

  const handleSave = async () => {
    if (!detailPrice || saving) return;
    const data = currentData(detailPrice);
    setSaving(true);
    try {
      const row = await saveQuote({
        agent_id: agentId,
        client_id: matchedClient?.id ?? null,
        client_name: quickQuoteTitle(customerName, vehicle).slice(0, 120),
        product_type: 'CAR',
        status: 'DRAFT',
        premium_estimate: data.pricing.payable,
        quote_data: data,
      });
      if (!row) { toast.error('Hitungan belum tersimpan. Coba lagi sebentar.'); return; }
      if (stnkFile && match.source === 'STNK') stnkPhotoCache.set(row.id, stnkFile);
      setSaved({ id: row.id, data });
      setNotice(null);
      setDetailId(null);
      setListReload(k => k + 1);
      go('saved');
    } catch {
      toast.error('Hitungan belum tersimpan. Coba lagi sebentar.');
    } finally {
      setSaving(false);
    }
  };

  // ── Buka hitungan tersimpan ──
  const openSaved = (entry: SavedEntry) => {
    const d = entry.data;
    setVehicle(d.vehicle);
    setPriceTouched(true);
    setCoverage(d.coverage);
    setAddons({ ...EMPTY_ADDONS, ...d.addons });
    setCustomerName(d.customer_name);
    setCustomerPhone(d.customer_phone);
    setMatch(d.match);
    setCandidates([]);
    setOcr(null);
    setStnkFile(stnkPhotoCache.get(entry.row.id) ?? null);
    setStnkPreview(null);
    setDiscountRate(d.discount_rate);
    setDetailId(null);
    setSaved({ id: entry.row.id, data: d });
    setNotice(null);
    setRecheck(true);
    go('saved');
  };
  // Harga dihitung ulang dengan tarif dan produk hari ini.
  const liveSaved = useMemo(() => {
    if (!saved || !currentProducts) return null;
    const product = currentProducts.find(p => p.id === saved.data.insurer_product_id);
    return product ? priceQuickQuote({ ...priceArgs, product, discountRate: saved.data.discount_rate }) : null;
  }, [saved, currentProducts, priceArgs]);
  useEffect(() => {
    if (!recheck || !saved || !currentProducts) return;
    setRecheck(false);
    if (!liveSaved) {
      setNotice({ tone: 'danger', text: 'Asuransi di hitungan ini sudah tidak tersedia. Pilih asuransi lain lalu simpan ulang.' });
    } else if (liveSaved.payable !== saved.data.pricing.payable) {
      setNotice({ tone: 'warn', text: `Harga berubah sejak disimpan: ${rp(saved.data.pricing.payable)} menjadi ${rp(liveSaved.payable)}. Simpan ulang supaya nasabah menerima angka terbaru.` });
    } else if (isQuickQuoteExpired(saved.data)) {
      setNotice({ tone: 'warn', text: 'Masa berlaku hitungan ini sudah lewat, tetapi harganya masih sama. Simpan ulang untuk memperpanjang 14 hari.' });
    }
  }, [recheck, saved, currentProducts, liveSaved]);

  const resaveFromSaved = () => {
    if (!saved) return;
    setDiscountRate(saved.data.discount_rate);
    setDetailId(liveSaved ? saved.data.insurer_product_id : null);
    go('insurers');
  };

  // ── Lanjut beli ──
  const startPurchase = (data: QuickQuoteData, savedId: string | null) => {
    if (pendingVerification) {
      toast.info('Pembelian terbuka setelah data KYC lengkap: perjanjian mitra, NIK dan nomor HP. Hitungan tetap tersimpan.');
      return;
    }
    const photo = (savedId ? stnkPhotoCache.get(savedId) : null) ?? (match.source === 'STNK' ? stnkFile : null);
    setBuying(toWizardPrefill(data, {
      clientId: matchedClient?.id,
      clientName: data.customer_name || matchedClient?.name,
      stnkFile: photo,
    }));
  };

  if (buying) {
    return (
      <VehicleUnderwritingWizard
        agentId={agentId}
        agent={agent}
        clients={clients}
        lang={lang}
        initialVehicleType="CAR"
        initialQuote={buying}
        onBack={() => setBuying(null)}
        onOrderCreated={() => { setBuying(null); onOrderCreated?.(); }}
      />
    );
  }

  const stepIndex = Math.min(STEPS.length - 1, STEPS.findIndex(s => s.id === view) === -1 ? STEPS.length - 1 : STEPS.findIndex(s => s.id === view));
  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 28 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * -20 }),
  };
  const back = () => {
    if (view === 'start') onBack();
    else if (view === 'saved') resetAll();
    else go(VIEW_ORDER[VIEW_ORDER.indexOf(view) - 1]);
  };

  return (
    <div className="aqq pb-40">
      <AgPageHeader
        title={VIEW_TITLE[view].title}
        subtitle={VIEW_TITLE[view].subtitle}
        onBack={back}
        backLabel={view === 'start' ? 'Kembali' : 'Langkah sebelumnya'}
      />
      {view !== 'saved' && (
        <ol className="aqq-steps" aria-label="Langkah hitung cepat">
          {STEPS.map((s, i) => (
            <li key={s.id} className="aqq-steps__item" data-state={i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'todo'} aria-current={i === stepIndex ? 'step' : undefined}>
              <div className="aqq-steps__bar"><span /></div>
              <span className="aqq-steps__label">{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={view}
          custom={dir}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={reduce ? { duration: 0.12 } : { duration: 0.26, ease: EASE }}
        >
          {view === 'start' && (
            <StartView
              scanning={scanning}
              preview={stnkPreview}
              error={scanError}
              onCamera={() => cameraRef.current?.click()}
              onGallery={() => galleryRef.current?.click()}
              onManual={startManual}
              savedList={savedList}
              listError={listError}
              onRetryList={() => setListReload(k => k + 1)}
              onOpenSaved={openSaved}
            />
          )}
          {view === 'vehicle' && (
            <VehicleView
              ocr={ocr}
              preview={stnkPreview}
              match={match}
              candidates={candidates}
              vehicle={vehicle}
              range={range}
              customerName={customerName}
              onCustomerName={setCustomerName}
              onChange={updateVehicle}
              onPrice={(n) => { setPriceTouched(true); setVehicle(v => ({ ...v, sumInsured: n })); }}
              onPickCandidate={(c) => { setPriceTouched(false); updateVehicle({ model: c.model }); }}
              onRescan={() => { go('start'); }}
              ready={vehicleReady}
              onNext={() => go('coverage')}
            />
          )}
          {view === 'coverage' && (
            <CoverageView
              coverage={coverage}
              onCoverage={setCoverage}
              addons={addons}
              onAddons={setAddons}
              vehicle={vehicle}
              loading={productsLoading && !currentProducts}
              cheapest={cheapest}
              count={rows.filter(r => r.evaluation.decision !== 'DECLINE').length}
              onNext={() => go('insurers')}
            />
          )}
          {view === 'insurers' && (
            <InsurersView
              rows={rows}
              loading={productsLoading && !currentProducts}
              error={productsError}
              onRetry={() => { setProducts(p => ({ ...p, [coverage]: undefined })); setProductsReload(k => k + 1); }}
              sort={sort}
              onSort={setSort}
              cheapestId={cheapestId}
              summary={`${coverageLabel(coverage)} · ${vehicle.brand} ${vehicle.model} ${vehicle.year}`}
              onOpen={(id) => { setDiscountRate(0); setDetailId(id); }}
              onChangeCoverage={() => go('coverage')}
            />
          )}
          {view === 'saved' && saved && (
            <SavedView
              data={saved.data}
              livePayable={liveSaved?.payable ?? null}
              notice={notice}
              agentName={agent?.name ?? ''}
              agentCode={agent?.agent_code ?? ''}
              pendingVerification={pendingVerification}
              onBuy={() => startPurchase(saved.data, saved.id)}
              onEdit={resaveFromSaved}
              onNew={resetAll}
              onCopied={() => toast.success('Teks hitungan disalin.')}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { handlePick(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { handlePick(e.target.files?.[0]); e.target.value = ''; }} />

      <DetailSheet
        open={Boolean(detailProduct && detailPrice)}
        price={detailPrice}
        discountRate={discountRate}
        onDiscount={setDiscountRate}
        customerName={customerName}
        onCustomerName={setCustomerName}
        customerPhone={customerPhone}
        onCustomerPhone={setCustomerPhone}
        matchedClientName={matchedClient?.name ?? null}
        saving={saving}
        pendingVerification={pendingVerification}
        onSave={handleSave}
        onBuy={() => { if (detailPrice) { startPurchase(currentData(detailPrice), null); setDetailId(null); } }}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
};

export default AgentQuickQuote;

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase()).trim();
}

/* ══ Mulai: pindai STNK + hitungan tersimpan ═══════════════════════════════ */

const StartView: React.FC<{
  scanning: boolean;
  preview: string | null;
  error: string;
  onCamera: () => void;
  onGallery: () => void;
  onManual: () => void;
  savedList: SavedEntry[] | null;
  listError: boolean;
  onRetryList: () => void;
  onOpenSaved: (e: SavedEntry) => void;
}> = ({ scanning, preview, error, onCamera, onGallery, onManual, savedList, listError, onRetryList, onOpenSaved }) => {
  const reduce = useReducedMotion();
  return (
    <div className="space-y-5 px-4">
      <section className="aqq-hero" aria-label="Pindai STNK">
        <p className="aqq-hero__eyebrow">Hitung premi mobil</p>
        <h2 className="aqq-hero__title">Foto STNK, harga langsung muncul</h2>
        <p className="aqq-hero__body">Pathy membaca merek, tipe, tahun dan nomor polisi, lalu mencocokkan harga kendaraan.</p>
        <div className="mt-4" aria-live="polite">
          {scanning || preview ? (
            <div className="aqq-scan">
              {preview && <img src={preview} alt="Foto STNK yang dipindai" />}
              <div className="aqq-scan__frame" aria-hidden="true"><i /><i /><i /><i /></div>
              {scanning && <div className="aqq-scan__laser" aria-hidden="true" />}
              {scanning && (
                <div className="aqq-scan__status" role="status"><span className="aqq-scan__dot" aria-hidden="true" />Pathy sedang membaca STNK…</div>
              )}
            </div>
          ) : (
            // Seluruh bingkai membuka kamera: satu ketukan, tanpa mencari tombol.
            <button type="button" onClick={onCamera} aria-label="Buka kamera untuk memotret STNK" className="aqq-scan aqq-scan--tap ag-press">
              <span className="aqq-scan__frame" aria-hidden="true"><i /><i /><i /><i /></span>
              <span className="aqq-scan__hint">
                <span className="aqq-scan__cam" aria-hidden="true"><AgIcon name="camera" size={30} strokeWidth={1.9} /></span>
                Ketuk untuk memotret STNK
              </span>
            </button>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <AgButton variant="spark" icon="camera" onClick={onCamera} loading={scanning}>Foto STNK</AgButton>
          <AgButton variant="glass" onClick={onGallery} disabled={scanning}>Pilih dari galeri</AgButton>
        </div>
        <button type="button" onClick={onManual} disabled={scanning} className="ag-press aqq-hero__link">
          Tanpa STNK, isi data kendaraan sendiri
        </button>
      </section>
      {error && (
        <div className="aqq-note" data-tone="warn" role="alert">
          <AgIcon name="warning" size={18} strokeWidth={2} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section aria-label="Hitungan tersimpan">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="ag-title">Hitungan tersimpan</h2>
          {savedList && savedList.length > 0 && <span className="ag-caption">{savedList.length} hitungan</span>}
        </div>
        {savedList === null ? (
          <div className="space-y-3" role="status" aria-label="Memuat hitungan tersimpan">
            <AgSkeleton className="h-[76px] w-full" style={{ borderRadius: 16 }} />
            <AgSkeleton className="h-[76px] w-full" style={{ borderRadius: 16 }} />
          </div>
        ) : listError ? (
          <div className="aqq-card"><AgEmpty icon="warning" title="Hitungan tersimpan gagal dimuat" body="Periksa koneksi lalu coba lagi." action={{ label: 'Coba lagi', onClick: onRetryList }} /></div>
        ) : savedList.length === 0 ? (
          <div className="aqq-card"><AgEmpty icon="calculator" title="Belum ada hitungan" body="Hitungan yang Anda simpan muncul di sini, siap dilanjutkan saat nasabah setuju." /></div>
        ) : (
          <ul className="space-y-3">
            {savedList.slice(0, 20).map((e, i) => {
              const expired = isQuickQuoteExpired(e.data);
              return (
                <motion.li key={e.row.id}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.24, ease: EASE, delay: Math.min(i, 8) * 0.035 }}
                >
                  <motion.button type="button" onClick={() => onOpenSaved(e)} whileTap={reduce ? undefined : { scale: 0.98 }}
                    className="aqq-card flex w-full items-center gap-3 text-left">
                    <span className="aqq-insurer__logo" aria-hidden="true"><AgIcon name="car" size={20} strokeWidth={1.9} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{e.row.client_name}</span>
                      <span className="ag-caption block truncate">{e.data.vehicle.brand} {e.data.vehicle.model} · {e.data.insurer.name ?? '-'}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="aqq-num block text-[14px] font-bold">{rp(e.data.pricing.payable)}</span>
                      <span className={expired ? 'aqq-badge aqq-badge--refer mt-1' : 'ag-caption mt-1 block'}>
                        {expired ? 'Lewat masa berlaku' : `s.d. ${idDate(e.data.valid_until)}`}
                      </span>
                    </span>
                  </motion.button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

/* ══ Kendaraan ═════════════════════════════════════════════════════════════ */

const MatchRing: React.FC<{ score: number }> = ({ score }) => {
  const pct = Math.round(Math.max(0, Math.min(1, score)) * 100);
  const c = 2 * Math.PI * 22;
  return (
    <div className="aqq-ring" data-low={score < MATCH_CONFIDENT} role="img" aria-label={`Kecocokan ${pct} persen`}>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle className="aqq-ring__track" cx="26" cy="26" r="22" />
        <circle className="aqq-ring__value" cx="26" cy="26" r="22" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <span>{pct}%</span>
    </div>
  );
};

const Field: React.FC<{ label: string; htmlFor: string; children: React.ReactNode; hint?: React.ReactNode }> = ({ label, htmlFor, children, hint }) => (
  <div>
    <label className="aqq-label" htmlFor={htmlFor}>{label}</label>
    {children}
    {hint && <p className="ag-caption mt-1.5">{hint}</p>}
  </div>
);

const VehicleView: React.FC<{
  ocr: StnkOcrResult | null;
  preview: string | null;
  match: QuickQuoteData['match'];
  candidates: VehicleMatchCandidate[];
  vehicle: QuickQuoteVehicle;
  range: { min: number; max: number; mid: number } | null;
  customerName: string;
  onCustomerName: (v: string) => void;
  onChange: (patch: Partial<QuickQuoteVehicle>) => void;
  onPrice: (n: number) => void;
  onPickCandidate: (c: VehicleMatchCandidate) => void;
  onRescan: () => void;
  ready: boolean;
  onNext: () => void;
}> = ({ ocr, preview, match, candidates, vehicle, range, customerName, onCustomerName, onChange, onPrice, onPickCandidate, onRescan, ready, onNext }) => {
  const models = useMemo(() => (vehicle.brand ? getModelsForBrand(vehicle.brand) : []), [vehicle.brand]);
  const zone = vehicle.province ? getZone(vehicle.province) : null;
  const priceOutOfRange = range && vehicle.sumInsured > 0 && (vehicle.sumInsured < range.min * 0.8 || vehicle.sumInsured > range.max * 1.2);
  const warnings: string[] = [];
  if (ocr) {
    if (!ocr.validation.plate) warnings.push('nomor polisi');
    if (!ocr.validation.year) warnings.push('tahun');
    if (!ocr.validation.brand) warnings.push('merek');
  }
  return (
    <div className="space-y-4 px-4">
      {match.source === 'STNK' && ocr && (
        <section className="aqq-card" aria-label="Hasil pindai STNK">
          <div className="flex items-start gap-3">
            {preview
              ? <img src={preview} alt="" className="h-[52px] w-[80px] shrink-0 rounded-[10px] object-cover" />
              : <span className="aqq-insurer__logo"><AgIcon name="document" size={20} /></span>}
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">STNK terbaca</p>
              <p className="ag-caption">{match.score !== null && match.score >= MATCH_CONFIDENT ? 'Kendaraan cocok dengan database harga.' : 'Tipe belum pasti. Pilih tipe yang sesuai di bawah.'}</p>
            </div>
            {match.score !== null && <MatchRing score={match.score} />}
          </div>
          <dl className="aqq-readout mt-4">
            <div><dt>Nomor polisi</dt><dd>{ocr.plate ?? '-'}</dd></div>
            <div><dt>Pemilik</dt><dd>{ocr.ownerName ?? '-'}</dd></div>
            <div><dt>Merek / tipe di STNK</dt><dd>{[ocr.brand, ocr.model, ocr.variant].filter(Boolean).join(' ') || '-'}</dd></div>
            <div><dt>Tahun · warna</dt><dd>{[ocr.year, ocr.color].filter(Boolean).join(' · ') || '-'}</dd></div>
          </dl>
          {warnings.length > 0 && (
            <div className="aqq-note mt-3" data-tone="warn">
              <AgIcon name="info" size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
              <span>Periksa lagi {warnings.join(', ')}: Pathy kurang yakin dengan bacaannya.</span>
            </div>
          )}
          {candidates.length > 1 && (
            <div className="mt-4">
              <p className="aqq-label">Tipe yang paling mirip</p>
              <div className="space-y-2" role="radiogroup" aria-label="Pilih tipe kendaraan">
                {candidates.map(c => (
                  <button key={c.model} type="button" role="radio" aria-checked={vehicle.model === c.model}
                    onClick={() => onPickCandidate(c)} className="aqq-option ag-press items-center">
                    <span className="aqq-option__check" aria-hidden="true">{vehicle.model === c.model && <AgIcon name="check" size={13} strokeWidth={3} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold">{c.model}</span>
                      <span className="ag-caption">{c.marketValue ? `Harga pasar ${rp(c.marketValue)}` : 'Harga pasar belum ada'}</span>
                    </span>
                    <span className="ag-caption shrink-0 font-bold">{Math.round(c.score * 100)}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" onClick={onRescan} className="ag-btn ag-btn--quiet ag-btn--sm ag-press mt-3 -ml-2">
            <AgIcon name="camera" size={16} strokeWidth={2} />Pindai ulang
          </button>
        </section>
      )}

      <section className="aqq-card space-y-4" aria-label="Data kendaraan">
        <h2 className="text-[16px] font-bold">Data kendaraan</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Merek" htmlFor="aqq-brand">
            <select id="aqq-brand" className="aqq-input" value={vehicle.brand} onChange={e => onChange({ brand: e.target.value, model: '' })}>
              <option value="">Pilih merek</option>
              {VEHICLE_BRANDS.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field label="Tahun" htmlFor="aqq-year">
            <input id="aqq-year" className="aqq-input aqq-num" inputMode="numeric" value={vehicle.year || ''} maxLength={4}
              aria-invalid={vehicle.year > 0 && (vehicle.year < 1980 || vehicle.year > CURRENT_YEAR + 1)}
              onChange={e => onChange({ year: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0 })} />
          </Field>
        </div>
        <Field label="Tipe" htmlFor="aqq-model">
          <select id="aqq-model" className="aqq-input" value={vehicle.model} disabled={!vehicle.brand} onChange={e => onChange({ model: e.target.value })}>
            <option value="">{vehicle.brand ? 'Pilih tipe' : 'Pilih merek dulu'}</option>
            {models.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nomor polisi" htmlFor="aqq-plate">
            <input id="aqq-plate" className="aqq-input uppercase" value={vehicle.plate} placeholder="B 1234 ABC" maxLength={12}
              onChange={e => onChange({ plate: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Wilayah" htmlFor="aqq-prov" hint={zone ? `Zona tarif ${zone}` : 'Mengikuti nomor polisi'}>
            <select id="aqq-prov" className="aqq-input" value={vehicle.province} onChange={e => onChange({ province: e.target.value })}>
              <option value="">Pilih provinsi</option>
              {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Harga pertanggungan" htmlFor="aqq-price"
          hint={range ? <>Harga pasar {rp(range.min)} sampai {rp(range.max)}</> : 'Isi harga pasar kendaraan saat ini.'}>
          <input id="aqq-price" className="aqq-input aqq-num" inputMode="numeric"
            value={vehicle.sumInsured ? `Rp ${vehicle.sumInsured.toLocaleString('id-ID')}` : ''}
            placeholder="Rp 0"
            onChange={e => onPrice(Number(e.target.value.replace(/\D/g, '').slice(0, 13)) || 0)} />
        </Field>
        {priceOutOfRange && (
          <div className="aqq-note" data-tone="warn"><AgIcon name="info" size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
            <span>Harga jauh dari harga pasar. Asuransi bisa menyesuaikan saat survei.</span></div>
        )}
        <Field label="Nama nasabah (opsional)" htmlFor="aqq-name" hint="Dipakai untuk nama hitungan yang disimpan.">
          <input id="aqq-name" className="aqq-input" value={customerName} maxLength={80} autoComplete="off"
            onChange={e => onCustomerName(e.target.value)} />
        </Field>
      </section>

      <div className="aqq-bar">
        <div className="min-w-0 flex-1">
          <p className="ag-caption truncate">{vehicle.brand && vehicle.model ? `${vehicle.brand} ${vehicle.model} ${vehicle.year}` : 'Lengkapi data kendaraan'}</p>
          <p className="aqq-num truncate text-[15px] font-bold">{vehicle.sumInsured ? rp(vehicle.sumInsured) : '-'}</p>
        </div>
        <AgButton onClick={onNext} disabled={!ready} iconRight="chevron">Pilih jaminan</AgButton>
      </div>
    </div>
  );
};

/* ══ Jaminan ═══════════════════════════════════════════════════════════════ */

const ADDON_TOGGLES: Array<{ key: 'flood' | 'earthquake' | 'riot' | 'terrorism' | 'authorizedWorkshop' | 'paDriver'; label: string }> = [
  { key: 'flood', label: 'Banjir' },
  { key: 'earthquake', label: 'Gempa' },
  { key: 'riot', label: 'Huru-hara (SRCC)' },
  { key: 'terrorism', label: 'Terorisme' },
  { key: 'authorizedWorkshop', label: 'Bengkel resmi' },
  { key: 'paDriver', label: 'PA pengemudi' },
];

const CoverageView: React.FC<{
  coverage: CoverageType;
  onCoverage: (c: CoverageType) => void;
  addons: AddOns;
  onAddons: (a: AddOns) => void;
  vehicle: QuickQuoteVehicle;
  loading: boolean;
  cheapest: QuickQuotePrice | null;
  count: number;
  onNext: () => void;
}> = ({ coverage, onCoverage, addons, onAddons, vehicle, loading, cheapest, count, onNext }) => {
  const reduce = useReducedMotion();
  const options: Array<{ id: CoverageType; title: string; body: string; icon: AgIconName }> = [
    { id: 'COMPREHENSIVE', title: 'All Risk (Komprehensif)', body: 'Kerusakan ringan sampai berat dan kehilangan. Bisa ditambah perluasan.', icon: 'policy' },
    { id: 'TLO', title: 'TLO (Total Loss Only)', body: 'Hanya kerusakan di atas 75% harga atau kehilangan. Premi lebih ringan.', icon: 'car' },
  ];
  return (
    <div className="space-y-4 px-4">
      <section className="space-y-3" aria-label="Jenis jaminan">
        <h2 className="ag-title">Jenis jaminan</h2>
        <div role="radiogroup" aria-label="Jenis jaminan" className="space-y-3">
          {options.map(o => (
            <motion.button key={o.id} type="button" role="radio" aria-checked={coverage === o.id}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              onClick={() => onCoverage(o.id)} className="aqq-option">
              <span className="aqq-option__check mt-0.5" aria-hidden="true">{coverage === o.id && <AgIcon name="check" size={13} strokeWidth={3} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">{o.title}</span>
                <span className="ag-body mt-0.5 block">{o.body}</span>
              </span>
              <AgIcon name={o.icon} size={22} strokeWidth={1.8} className="shrink-0 opacity-70" />
            </motion.button>
          ))}
        </div>
      </section>

      <AnimatePresence initial={false}>
        {coverage === 'COMPREHENSIVE' && (
          <motion.section key="addons" aria-label="Perluasan jaminan" className="aqq-card overflow-hidden"
            initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduce ? 0 : 0.26, ease: EASE }}>
            <h2 className="text-[16px] font-bold">Perluasan</h2>
            <p className="ag-caption mt-0.5">Pilih yang diminta nasabah. Harga di bawah langsung menyesuaikan.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {ADDON_TOGGLES.map(a => (
                <motion.button key={a.key} type="button" aria-pressed={Boolean(addons[a.key])}
                  whileTap={reduce ? undefined : { scale: 0.96 }}
                  onClick={() => onAddons({ ...addons, [a.key]: !addons[a.key] })} className="aqq-chip">
                  {addons[a.key] && <AgIcon name="check" size={14} strokeWidth={3} />}{a.label}
                </motion.button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Field label="Tanggung jawab pihak ketiga" htmlFor="aqq-tpl">
                <select id="aqq-tpl" className="aqq-input" value={addons.tplLimit} onChange={e => onAddons({ ...addons, tplLimit: Number(e.target.value) })}>
                  {TPL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="PA penumpang" htmlFor="aqq-pax">
                <select id="aqq-pax" className="aqq-input" value={addons.paPassengerSeats} onChange={e => onAddons({ ...addons, paPassengerSeats: Number(e.target.value) })}>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n === 0 ? 'Tidak ada' : `${n} kursi`}</option>)}
                </select>
              </Field>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <div className="aqq-bar">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="ag-caption truncate">{loading ? 'Menghitung…' : cheapest ? `Mulai dari · ${count} asuransi` : 'Belum ada asuransi untuk pilihan ini'}</p>
          {loading
            ? <AgSkeleton className="mt-1 h-5 w-32" />
            : <p className="aqq-num truncate text-[18px] font-bold">{cheapest ? <AgCountUp value={cheapest.payable} format={rp} durationMs={300} /> : '-'}</p>}
        </div>
        <AgButton onClick={onNext} disabled={loading || !vehicle.province} iconRight="chevron">Lihat asuransi</AgButton>
      </div>
    </div>
  );
};

/* ══ Kartu asuransi ════════════════════════════════════════════════════════ */

const InsurerLogo: React.FC<{ product: SpInsurerProduct }> = ({ product }) => {
  const [failed, setFailed] = useState(false);
  const name = product.insurer_name ?? 'Asuransi';
  return (
    <span className="aqq-insurer__logo" aria-hidden="true">
      {product.insurer_logo_url && !failed
        ? <img src={product.insurer_logo_url} alt="" onError={() => setFailed(true)} />
        : initials(name)}
    </span>
  );
};

const DecisionBadge: React.FC<{ p: QuickQuotePrice }> = ({ p }) => {
  if (p.evaluation.decision === 'DECLINE') return <span className="aqq-badge aqq-badge--decline">Tidak memenuhi syarat</span>;
  if (p.evaluation.decision === 'REFER') return <span className="aqq-badge aqq-badge--refer">Perlu review</span>;
  return null;
};

const InsurersView: React.FC<{
  rows: QuickQuotePrice[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  sort: QuickQuoteSort;
  onSort: (s: QuickQuoteSort) => void;
  cheapestId: string | null;
  summary: string;
  onOpen: (productId: string) => void;
  onChangeCoverage: () => void;
}> = ({ rows, loading, error, onRetry, sort, onSort, cheapestId, summary, onOpen, onChangeCoverage }) => {
  const reduce = useReducedMotion();
  return (
    <div className="space-y-4 px-4">
      <div className="flex items-center justify-between gap-3">
        <p className="ag-caption min-w-0 truncate">{summary}</p>
        <button type="button" onClick={onChangeCoverage} className="ag-btn ag-btn--quiet ag-btn--sm ag-press shrink-0">Ubah jaminan</button>
      </div>
      <AgSegmentedTabs<QuickQuoteSort>
        layoutId="aqq-sort"
        options={[
          { id: 'recommended', label: 'Rekomendasi' },
          { id: 'cheapest', label: 'Termurah' },
          { id: 'commission', label: 'Komisi' },
        ]}
        value={sort}
        onChange={onSort}
      />
      {loading ? (
        <div className="space-y-3" role="status" aria-label="Menghitung premi tiap asuransi">
          {[0, 1, 2].map(i => <AgSkeleton key={i} className="h-[148px] w-full" style={{ borderRadius: 18 }} />)}
        </div>
      ) : error ? (
        <div className="aqq-card"><AgEmpty icon="warning" title="Asuransi gagal dimuat" body={error} action={{ label: 'Coba lagi', onClick: onRetry }} /></div>
      ) : rows.length === 0 ? (
        <div className="aqq-card"><AgEmpty icon="policy" title="Belum ada asuransi aktif" body="Belum ada produk asuransi mobil aktif untuk jaminan ini. Coba jaminan lain." action={{ label: 'Ubah jaminan', onClick: onChangeCoverage }} /></div>
      ) : (
        <ul className="space-y-3">
          {rows.map((p, i) => {
            const declined = p.evaluation.decision === 'DECLINE';
            const reason = p.evaluation.findings.find(f => f.severity === p.evaluation.decision)?.message;
            return (
              <motion.li key={p.product.id} layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={reduce ? { duration: 0 } : { duration: 0.28, ease: EASE, delay: Math.min(i, 8) * 0.045 }}>
                <motion.button type="button" className="aqq-insurer" disabled={declined}
                  data-decision={p.evaluation.decision} data-best={p.product.id === cheapestId}
                  whileTap={reduce || declined ? undefined : { scale: 0.98 }}
                  onClick={() => onOpen(p.product.id)}
                  aria-label={`${p.product.insurer_name ?? 'Asuransi'}, total ${rp(p.payable)}${declined ? ', tidak memenuhi syarat' : ''}. Buka rincian.`}>
                  <div className="flex items-start gap-3">
                    <InsurerLogo product={p.product} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[15px] font-bold">{p.product.insurer_name ?? 'Asuransi'}</span>
                        {p.product.id === cheapestId && <span className="aqq-badge aqq-badge--best">Termurah</span>}
                        <DecisionBadge p={p} />
                      </div>
                      <p className="ag-caption mt-0.5">
                        {p.breakdown.loadingPct > 0 ? `Termasuk loading usia ${p.breakdown.loadingPct}%` : 'Total bayar per tahun'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="aqq-num text-[18px] font-bold leading-tight"><AgCountUp value={p.payable} format={rp} durationMs={300} /></p>
                      {!declined && <p className="ag-caption mt-0.5 inline-flex items-center gap-0.5">Rincian <AgIcon name="chevron" size={12} strokeWidth={2.2} /></p>}
                    </div>
                  </div>
                  {declined && reason && <p className="ag-caption mt-2">{reason}</p>}
                  {!declined && (
                    <div className="aqq-earn">
                      <span className="aqq-earn__label">Komisi Anda</span>
                      <span className="flex items-center gap-2">
                        <span className="aqq-money aqq-num text-[14px] font-bold">{rp(p.commissionAmount)}</span>
                        {p.coins > 0 && <span className="aqq-money aqq-num inline-flex items-center gap-1 text-[13px] font-bold"><AgIcon name="coin" size={14} strokeWidth={2} />+{p.coins.toLocaleString('id-ID')} koin</span>}
                      </span>
                    </div>
                  )}
                </motion.button>
              </motion.li>
            );
          })}
        </ul>
      )}
      <p className="ag-caption px-1">
        Estimasi dengan asumsi mobil penumpang pemakaian pribadi. Komisi dan koin hanya terlihat oleh Anda; angka akhir ditetapkan saat polis terbit.
      </p>
    </div>
  );
};

/* ══ Rincian (lembar bawah) ════════════════════════════════════════════════ */

const DetailSheet: React.FC<{
  open: boolean;
  price: QuickQuotePrice | null;
  discountRate: number;
  onDiscount: (r: number) => void;
  customerName: string;
  onCustomerName: (v: string) => void;
  customerPhone: string;
  onCustomerPhone: (v: string) => void;
  matchedClientName: string | null;
  saving: boolean;
  pendingVerification: boolean;
  onSave: () => void;
  onBuy: () => void;
  onClose: () => void;
}> = ({ open, price, discountRate, onDiscount, customerName, onCustomerName, customerPhone, onCustomerPhone, matchedClientName, saving, pendingVerification, onSave, onBuy, onClose }) => {
  const cap = price ? productDiscountCap(price.product) : 0;
  const steps = useMemo(() => {
    if (cap <= 0) return [];
    const base = [0, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25].filter(s => s < cap - 1e-9);
    return [...base, cap];
  }, [cap]);
  const notes = price?.evaluation.findings.filter(f => f.severity !== 'DECLINE').map(f => f.message) ?? [];
  return (
    <AgBottomSheet open={open} onClose={onClose}
      title={price?.product.insurer_name ?? 'Rincian premi'}
      subtitle={price ? `${coverageLabel(price.breakdown.coverageType)} · harga pertanggungan ${rp(price.breakdown.sumInsured)}` : undefined}>
      {price && (
        <div className="aqq space-y-4">
          <div className="aqq-card !p-0">
            <div className="px-4 pt-4">
              <p className="ag-caption">Total bayar nasabah</p>
              <p className="aqq-num text-[28px] font-extrabold leading-tight tracking-[-0.02em]"><AgCountUp value={price.payable} format={rp} durationMs={280} /></p>
            </div>
            <PremiumLinesList lines={price.lines} total={price.payable} totalLabel="Total bayar" className="px-4 pb-4 pt-2" />
          </div>

          {steps.length > 0 && (
            <section aria-label="Diskon untuk nasabah">
              <p className="aqq-label">Diskon untuk nasabah (mengurangi komisi Anda)</p>
              <div className="flex flex-wrap gap-2">
                {steps.map(s => (
                  <button key={s} type="button" aria-pressed={Math.abs(discountRate - s) < 1e-9 || (s === 0 && discountRate === 0)}
                    onClick={() => onDiscount(s)} className="aqq-chip ag-press">
                    {s === 0 ? 'Tanpa diskon' : `${(Math.round(s * 1000) / 10).toLocaleString('id-ID')}%`}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="aqq-earn !mt-0 flex-col !items-stretch gap-2" aria-label="Pendapatan Anda">
            <div className="flex items-center justify-between">
              <span className="aqq-earn__label">Komisi Anda ({(Math.round(price.effectiveCommRate * 1000) / 10).toLocaleString('id-ID')}%)</span>
              <span className="aqq-money aqq-num text-[16px] font-bold"><AgCountUp value={price.commissionAmount} format={rp} durationMs={260} /></span>
            </div>
            {price.coins > 0 && (
              <div className="flex items-center justify-between">
                <span className="aqq-earn__label">Koin</span>
                <span className="aqq-money aqq-num text-[14px] font-bold">+{price.coins.toLocaleString('id-ID')} koin</span>
              </div>
            )}
            <p className="ag-caption">Hanya terlihat oleh Anda. Tidak ikut terkirim ke nasabah.</p>
          </section>

          {(notes.length > 0 || price.evaluation.decision === 'REFER') && (
            <div className="aqq-note" data-tone="warn">
              <AgIcon name="info" size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
              <span>{price.evaluation.decision === 'REFER' ? 'Perlu persetujuan underwriter asuransi. ' : ''}{notes.join(' ')}</span>
            </div>
          )}

          <section className="space-y-3" aria-label="Data nasabah">
            <Field label="Nama nasabah" htmlFor="aqq-d-name" hint={matchedClientName ? `Cocok dengan klien ${matchedClientName}.` : undefined}>
              <input id="aqq-d-name" className="aqq-input" value={customerName} maxLength={80} autoComplete="off" onChange={e => onCustomerName(e.target.value)} />
            </Field>
            <Field label="Nomor WhatsApp (opsional)" htmlFor="aqq-d-phone">
              <input id="aqq-d-phone" className="aqq-input aqq-num" inputMode="tel" value={customerPhone} maxLength={20} placeholder="08xx" autoComplete="off"
                onChange={e => onCustomerPhone(e.target.value.replace(/[^\d+\s-]/g, ''))} />
            </Field>
          </section>

          <div className="flex flex-col gap-2 pt-1">
            <AgButton onClick={onSave} loading={saving} icon="download">Simpan hitungan</AgButton>
            <AgButton variant="glass" onClick={onBuy} disabled={pendingVerification} iconRight="chevron">Lanjutkan ke pembelian</AgButton>
            {pendingVerification && <p className="ag-caption">Pembelian terbuka setelah data KYC lengkap: perjanjian mitra, NIK dan nomor HP.</p>}
          </div>
        </div>
      )}
    </AgBottomSheet>
  );
};

/* ══ Tersimpan ═════════════════════════════════════════════════════════════ */

const SavedView: React.FC<{
  data: QuickQuoteData;
  livePayable: number | null;
  notice: { tone: 'warn' | 'danger'; text: string } | null;
  agentName: string;
  agentCode: string;
  pendingVerification: boolean;
  onBuy: () => void;
  onEdit: () => void;
  onNew: () => void;
  onCopied: () => void;
}> = ({ data, livePayable, notice, agentName, agentCode, pendingVerification, onBuy, onEdit, onNew, onCopied }) => {
  const reduce = useReducedMotion();
  const text = useMemo(() => buildQuickQuoteShareText(data, { customerName: data.customer_name, agentName, agentCode }), [data, agentName, agentCode]);
  const waHref = whatsappUrl(data.customer_phone, text);
  const extras = addonSummary(data.addons);
  const unavailable = notice?.tone === 'danger';
  const copy = async () => {
    try { await navigator.clipboard?.writeText(text); onCopied(); } catch { /* clipboard ditolak: tidak apa-apa */ }
  };
  return (
    <div className="space-y-4 px-4">
      <motion.div className="flex flex-col items-start gap-3"
        initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}>
        <motion.span className="aqq-saved__tick" aria-hidden="true"
          initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 22, delay: 0.05 }}>
          <AgIcon name="check" size={28} strokeWidth={3} />
        </motion.span>
        <div>
          <h2 className="text-[20px] font-bold leading-tight">{data.customer_name || data.vehicle.plate || 'Hitungan'}</h2>
          <p className="ag-caption mt-0.5">Berlaku sampai {idDate(data.valid_until)}</p>
        </div>
      </motion.div>

      {notice && (
        <div className="aqq-note" data-tone={notice.tone} role="status">
          <AgIcon name="info" size={16} strokeWidth={2} className="mt-0.5 shrink-0" /><span>{notice.text}</span>
        </div>
      )}

      <section className="aqq-card" aria-label="Ringkasan hitungan">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold">{data.insurer.name ?? 'Asuransi'}</p>
            <p className="ag-caption">{coverageLabel(data.coverage)}{extras.length ? ` + ${extras.join(', ')}` : ''}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="aqq-num text-[20px] font-bold"><AgCountUp value={livePayable ?? data.pricing.payable} format={rp} /></p>
            <p className="ag-caption">per tahun</p>
          </div>
        </div>
        <dl className="aqq-readout mt-4">
          <div><dt>Kendaraan</dt><dd>{data.vehicle.brand} {data.vehicle.model} {data.vehicle.year}</dd></div>
          <div><dt>Nomor polisi</dt><dd>{data.vehicle.plate || '-'}</dd></div>
          <div><dt>Harga pertanggungan</dt><dd className="aqq-num">{rp(data.vehicle.sumInsured)}</dd></div>
          <div><dt>Komisi Anda</dt><dd className="aqq-money">{rp(data.pricing.commission_estimate)}</dd></div>
        </dl>
      </section>

      <div className="flex flex-col gap-2">
        <AgButton onClick={onBuy} disabled={pendingVerification || unavailable} iconRight="chevron">Lanjutkan ke pembelian</AgButton>
        {pendingVerification && <p className="ag-caption">Pembelian terbuka setelah data KYC lengkap: perjanjian mitra, NIK dan nomor HP.</p>}
        <div className="grid grid-cols-2 gap-2">
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="ag-btn ag-btn--glass ag-press">
            <AgIcon name="chat" size={18} strokeWidth={2} />Kirim ke WhatsApp
          </a>
          <AgButton variant="glass" icon="copy" onClick={copy}>Salin teks</AgButton>
        </div>
        <p className="ag-caption">Pesan untuk nasabah berisi rincian harga saja, tanpa komisi dan koin.{waNumber(data.customer_phone) ? '' : ' Nomor nasabah belum diisi, jadi pilih kontaknya di WhatsApp.'}</p>
        <div className="grid grid-cols-2 gap-2 pt-2">
          <AgButton variant="quiet" icon="edit" onClick={onEdit}>{unavailable || notice ? 'Hitung ulang' : 'Ubah hitungan'}</AgButton>
          <AgButton variant="quiet" icon="plus" onClick={onNew}>Hitung baru</AgButton>
        </div>
      </div>
    </div>
  );
};
