// InsurerPortal.tsx — tuan rumah /insurerapp (v2.85.0: rangka Meja kerja).
//
// Sesi memakai token bergulir 7 hari di sessionStorage (bukan localStorage).
// Data order, pengajuan korporat, batch dan klaim dimuat sekali di sini, lalu
// disusun menjadi "berkas" (services/berkas.ts) untuk Beranda, pencarian,
// hitungan di menu dan notifikasi, supaya angkanya sama di semua tempat.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { LayoutGrid, Moon, RefreshCw, Sun } from 'lucide-react';
import { Language } from '../../types';
import { scrollPortalToTop } from '../shared/scrollReset';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import {
  getInsurerDashboard, listInsurerB2BSubmissions, listInsurerBulkBatches,
  type InsurerB2BSubmissionAssignment, type InsurerBulkBatch, type InsurerOrder,
} from '../../services/insurerService';
import { listInsurerClaims, type InsurerClaim } from '../../services/insurerClaims';
import { kelompokBerkas, susunBerkasAsuransi, urutkanBerkas, type BerkasAsuransi } from '../../services/berkas';
import { useToast } from '../ui';
import { AdminStyles } from '../admin/dashboard/ui';
import OnboardingFlow, { needsOnboarding } from '../OnboardingFlow';
import InsurerDashboard from './InsurerDashboard';
import InsurerOrders from './InsurerOrders';
import InsurerClaims from './InsurerClaims';
import InsurerPayments from './InsurerPayments';
import InsurerProfile from './InsurerProfile';
import { useDarkMode } from '../shared/theme';
import ScreenWatermark, { sessionMarker } from '../shared/dna/ScreenWatermark';
import PortalFrame, { type LabelRangka } from '../shared/meja/PortalFrame';
import LembarCari, { usePintasanCari, type AksiCari, type MenuCari } from '../shared/meja/LembarCari';
import LembarKabar, { type Kabar } from '../shared/meja/LembarKabar';
import { PaperIcon, ikonKertas } from '../shared/meja/ikon';
import { Tombol } from '../shared/meja/Meja';
import { kapan } from '../shared/meja/format';
import type { B2BNavItem } from '../b2b/dashboard/ui';
import type { B2BMobileNavLabels, B2BMobileTab } from '../b2b/dashboard/mobileNav';
import { bacaAlamatAsuransi, tulisAlamatAsuransi, type AlamatAsuransi, type HalAsuransi } from './insurerRoutes';
import '../../src/styles/portal-modernization.css';
import '../../src/styles/portal-clear.css';

interface Props {
  authToken: string;
  onLogout: () => void;
  lang: Language;
}

interface DataAsuransi {
  orders: InsurerOrder[];
  tugas: InsurerB2BSubmissionAssignment[];
  batches: InsurerBulkBatch[];
  klaim: InsurerClaim[];
}
const KOSONG: DataAsuransi = { orders: [], tugas: [], batches: [], klaim: [] };

/** Berkas yang kabarnya sudah dibuka: hanya id dan waktunya, tanpa data nasabah. */
const KUNCI_DIBACA = 'SUREPATH_INSURER_KABAR';
const bacaDibaca = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KUNCI_DIBACA) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
};
const tandaKabar = (b: Pick<BerkasAsuransi, 'id' | 'sejak' | 'perlu'>) => `${b.id}@${b.perlu ?? ''}@${b.sejak}`;

const JEDA = 5 * 60_000;
/** Jawaban server bila token masuk sudah lewat 7 hari atau dicabut. */
const sesiBerakhir = (e: unknown) => /^(invalid token|token expired)$/i.test(e instanceof Error ? e.message.trim() : '');

const LABEL: LabelRangka = {
  menu: 'Navigasi portal asuransi', beranda: 'SurePath, ke Beranda', cari: 'Cari pelat, nomor order, nama, atau menu', cariPendek: 'Cari',
  kabar: (n) => (n ? `Notifikasi, ${n} belum dibaca` : 'Notifikasi'), temaTerang: 'Ganti ke mode terang', temaGelap: 'Ganti ke mode gelap',
  akun: 'Profil', tanya: 'Tanya Pathy', keluar: 'Keluar',
};
const LABEL_TAB: B2BMobileNavLabels = {
  nav: 'Menu bawah portal asuransi', menuTitle: 'Semua menu', close: 'Tutup', search: 'Cari menu', searchPlaceholder: 'Cari menu',
  empty: 'Tidak ada menu yang cocok.', hint: 'Tips: tahan tab untuk pintasan.', openPalette: 'Buka pencarian', shortcutsTitle: (l) => `Pintasan ${l}`,
};

const InsurerPortal: React.FC<Props> = ({ authToken, onLogout, lang }) => {
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [alamat, setAlamat] = useState<AlamatAsuransi>(() => bacaAlamatAsuransi(window.location.search));
  const [ordersFilter, setOrdersFilter] = useState<string | undefined>(undefined);
  const [showOnboarding, setShowOnboarding] = useState(() => needsOnboarding('INSURER'));
  const [darkMode, setDarkMode] = useDarkMode();
  const [kabarBuka, setKabarBuka] = useState(false);
  const [cariBuka, setCariBuka] = useState(false);
  const [dibaca, setDibaca] = useState<string[]>(bacaDibaca);
  const [refreshTick, setRefreshTick] = useState(0);
  const [insurerName, setInsurerName] = useState(() => sessionStorage.getItem('SUREPATH_INSURER_NAME') ?? 'Asuransi');
  const [insurerLogo, setInsurerLogo] = useState<string | null>(null);
  const [data, setData] = useState<DataAsuransi>(KOSONG);
  const [memuat, setMemuat] = useState(true);
  const [menyegarkan, setMenyegarkan] = useState(false);
  const [gagal, setGagal] = useState<string | null>(null);
  const [diperbarui, setDiperbarui] = useState<number | null>(null);
  const [habis, setHabis] = useState(false);
  // Penanda sesi untuk watermark: potongan hash token, bukan token atau email.
  const [sessionMark, setSessionMark] = useState('');
  usePintasanCari(() => setCariBuka(true));

  useEffect(() => {
    let alive = true;
    void sessionMarker(authToken).then(m => { if (alive) setSessionMark(m ?? ''); });
    return () => { alive = false; };
  }, [authToken]);

  // ── Data ────────────────────────────────────────────────────────────────
  // Asuransi tidak punya sesi Supabase, jadi tidak ada event realtime. Portal
  // memeriksa lewat gateway setiap 5 menit selama tab terlihat, saat tab
  // dibuka kembali, dan sesudah setiap aksi. Jauh di bawah batas 60 per jam.
  const sedang = useRef(false);
  const terakhir = useRef(0);
  const dikenal = useRef<Set<string> | null>(null);
  const hidup = useRef(true);
  useEffect(() => { hidup.current = true; return () => { hidup.current = false; }; }, []);

  const muat = useCallback(async () => {
    if (sedang.current) return;
    sedang.current = true;
    terakhir.current = Date.now();
    setMenyegarkan(true);
    try {
      const [dash, tugas, batches, klaim] = await Promise.allSettled([
        getInsurerDashboard(authToken), listInsurerB2BSubmissions(authToken), listInsurerBulkBatches(authToken), listInsurerClaims(authToken),
      ]);
      if (!hidup.current) return;
      if (dash.status === 'fulfilled') {
        const profil = dash.value.insurer;
        if (profil?.name) {
          setInsurerName(profil.name);
          try { sessionStorage.setItem('SUREPATH_INSURER_NAME', profil.name); } catch { /* mode privat browser */ }
        }
        setInsurerLogo(profil?.logo_url ?? null);
      }
      // Bagian yang gagal memakai data terakhir, supaya berkas lain tetap bisa dikerjakan.
      setData(lama => ({
        orders: dash.status === 'fulfilled' ? dash.value.orders : lama.orders,
        tugas: tugas.status === 'fulfilled' ? tugas.value : lama.tugas,
        batches: batches.status === 'fulfilled' ? batches.value : lama.batches,
        klaim: klaim.status === 'fulfilled' ? klaim.value : lama.klaim,
      }));
      const adaGagal = [dash, tugas, batches, klaim].find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (adaGagal) console.error('InsurerPortal muat:', adaGagal.reason);
      setHabis(sesiBerakhir(adaGagal?.reason));
      setGagal(adaGagal ? 'Periksa koneksi internet Anda, lalu coba lagi.' : null);
      if (!adaGagal) setDiperbarui(Date.now());
    } finally {
      sedang.current = false;
      if (hidup.current) { setMemuat(false); setMenyegarkan(false); }
    }
  }, [authToken]);

  useEffect(() => {
    if (habis) return;
    void muat();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void muat(); }, JEDA);
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() - terakhir.current > 60_000) void muat(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [muat, habis]);

  // Alamatnya tetap, jadi menu atau berkas yang sama terbuka lagi setelah masuk.
  const masukLagi = () => {
    try { sessionStorage.removeItem('SUREPATH_INSURER_TOKEN'); } catch { /* mode privat browser */ }
    window.location.reload();
  };

  const berkas = useMemo(() => susunBerkasAsuransi(data), [data]);
  const giliranAnda = useMemo(() => berkas.filter(b => kelompokBerkas(b, 'ins') === 'anda'), [berkas]);

  // ── Alamat ──────────────────────────────────────────────────────────────
  const pertama = useRef(true);
  useEffect(() => {
    const tuju = tulisAlamatAsuransi(alamat);
    const sini = window.location.pathname + window.location.search;
    const awal = pertama.current;
    pertama.current = false;
    if (sini === tuju) return;
    if (awal) window.history.replaceState(window.history.state, '', tuju);
    else window.history.pushState(null, '', tuju);
  }, [alamat]);
  useEffect(() => {
    const onPop = () => setAlamat(bacaAlamatAsuransi(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const tandaiDibaca = useCallback((tanda: string[]) => {
    setDibaca(lama => {
      const baru = [...new Set([...tanda, ...lama])].slice(0, 300);
      try { localStorage.setItem(KUNCI_DIBACA, JSON.stringify(baru)); } catch { /* mode privat browser */ }
      return baru;
    });
  }, []);
  const bukaBerkas = useCallback((id: string | null) => {
    setAlamat({ hal: 'home', berkas: id });
    const b = id ? berkas.find(x => x.id === id) : null;
    if (b) tandaiDibaca([tandaKabar(b)]);
  }, [berkas, tandaiDibaca]);

  // Berkas baru di giliran asuransi: satu pemberitahuan singkat, bisa langsung dibuka.
  useEffect(() => {
    if (memuat) return;
    const kini = new Set(giliranAnda.map(b => b.id));
    const lama = dikenal.current;
    dikenal.current = kini;
    if (!lama) return;
    const baru = giliranAnda.filter(b => !lama.has(b.id));
    if (baru.length === 1) toast.info(`Berkas baru menunggu Anda: ${baru[0].judul}`, { duration: 6000, action: { label: 'Buka', onClick: () => bukaBerkas(baru[0].id) } });
    else if (baru.length > 1) toast.info(`${baru.length} berkas baru menunggu Anda.`, { duration: 6000 });
    if (baru.length) setRefreshTick(t => t + 1);
  }, [giliranAnda, memuat, toast, bukaBerkas]);

  // Target lama ("orders:SUBMITTED", "orders:bulk") tetap dikenali.
  const pilihMenu = useCallback((rawTarget: string) => {
    const [tab, filter] = rawTarget.split(':');
    const hal: HalAsuransi = tab === 'orders' && filter === 'bulk' ? 'batch' : tab === 'orders' && filter === 'corporate' ? 'tawaran' : tab as HalAsuransi;
    setOrdersFilter(hal === 'batch' ? 'bulk' : hal === 'tawaran' ? 'corporate' : hal === 'orders' ? filter || 'individual' : undefined);
    setAlamat({ hal, berkas: null });
    scrollPortalToTop();
  }, []);
  const gantiMode = useCallback((mode: 'individual' | 'bulk' | 'corporate') => {
    setAlamat(a => {
      const hal: HalAsuransi = mode === 'bulk' ? 'batch' : mode === 'corporate' ? 'tawaran' : 'orders';
      return a.hal === hal ? a : { hal, berkas: null };
    });
  }, []);

  const hitung = (cocok: (b: BerkasAsuransi) => boolean) => giliranAnda.filter(cocok).length || undefined;
  const nav: B2BNavItem[] = useMemo(() => [
    { id: 'home', label: 'Beranda', icon: ikonKertas('home'), badge: giliranAnda.length || undefined },
    { id: 'orders', label: 'Polis', icon: ikonKertas('policy'), badge: hitung(b => b.jenis === 'order'), groupLabel: 'Berkas' },
    { id: 'batch', label: 'Batch B2B', icon: ikonKertas('box'), badge: hitung(b => b.jenis === 'batch'), groupLabel: 'Berkas' },
    { id: 'tawaran', label: 'Penawaran B2B', icon: ikonKertas('quote'), badge: hitung(b => b.jenis === 'pengajuan'), groupLabel: 'Berkas' },
    { id: 'claims', label: 'Klaim', icon: ikonKertas('claims'), badge: hitung(b => b.jenis === 'klaim'), groupLabel: 'Berkas' },
    { id: 'payments', label: 'Pembayaran', icon: ikonKertas('wallet'), groupLabel: 'Akun' },
    { id: 'profile', label: 'Profil', icon: ikonKertas('profile'), groupLabel: 'Akun' },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [giliranAnda]);
  const tabs: B2BMobileTab[] = useMemo(() => [
    { id: 'home', label: 'Beranda', icon: ikonKertas('home'), matches: ['home'], badge: giliranAnda.length },
    {
      id: 'orders', label: 'Polis', icon: ikonKertas('policy'), matches: ['orders', 'batch', 'tawaran'],
      shortcuts: [
        { id: 'orders', label: 'Polis', icon: ikonKertas('policy') }, { id: 'batch', label: 'Batch B2B', icon: ikonKertas('box') },
        { id: 'tawaran', label: 'Penawaran B2B', icon: ikonKertas('quote') },
      ],
    },
    { id: 'claims', label: 'Klaim', icon: ikonKertas('claims'), matches: ['claims'] },
    { id: 'payments', label: 'Bayar', icon: ikonKertas('wallet'), matches: ['payments'] },
    { id: 'more', label: 'Lainnya', icon: LayoutGrid, matches: [], opensMenu: true },
  ], [giliranAnda.length]);

  const menuCari: MenuCari[] = useMemo(() => nav.map(m => ({ id: m.id, label: m.label, grup: m.groupLabel ?? '', ikon: m.icon })), [nav]);
  const aksiCari: AksiCari[] = useMemo(() => [
    { id: 'segarkan', label: 'Perbarui data', ikon: RefreshCw, onPilih: () => void muat() },
    { id: 'tema', label: darkMode ? LABEL.temaTerang : LABEL.temaGelap, ikon: darkMode ? Sun : Moon, onPilih: () => setDarkMode(!darkMode) },
  ], [darkMode, muat, setDarkMode]);

  const kabar: Kabar[] = useMemo(() => {
    const sudah = new Set(dibaca);
    return urutkanBerkas(berkas, 'selesai').slice(0, 30).map(b => ({
      id: b.id, judul: b.baru ?? b.status, isi: [b.judul, b.ket].filter(Boolean).join(' · '), kapan: kapan(b.sejak), ikon: b.ikon,
      baru: b.giliran === 'ins' && !b.batal && !sudah.has(tandaKabar(b)),
      onBuka: () => { setKabarBuka(false); bukaBerkas(b.id); },
    }));
  }, [berkas, dibaca, bukaBerkas]);
  const kabarBaru = giliranAnda.filter(b => !dibaca.includes(tandaKabar(b))).length;

  const tutupKabar = useCallback(() => setKabarBuka(false), []);
  const tutupCari = useCallback(() => setCariBuka(false), []);

  const renderHal = () => {
    if (habis) {
      return (
        <div className="mj-meja" style={{ display: 'block' }}>
          <div className="mj-kosong" role="alert">
            <PaperIcon name="lock" size={76} />
            <h2>Sesi Anda sudah berakhir</h2>
            <p>Masuk lagi dengan kode ke email kantor Anda. Halaman ini terbuka kembali setelah Anda masuk.</p>
            <div className="mj-aksi"><Tombol jenis="utama" onClick={masukLagi}>Masuk lagi</Tombol></div>
          </div>
        </div>
      );
    }
    switch (alamat.hal) {
      case 'orders': case 'batch': case 'tawaran':
        return (
          <InsurerOrders
            authToken={authToken} lang={lang} refreshTick={refreshTick} onViewModeChange={gantiMode}
            initialFilter={alamat.hal === 'batch' ? 'bulk' : alamat.hal === 'tawaran' ? 'corporate' : ordersFilter ?? 'individual'}
          />
        );
      case 'claims':
        return <InsurerClaims authToken={authToken} lang={lang} refreshTick={refreshTick} />;
      case 'payments':
        return <InsurerPayments authToken={authToken} lang={lang} refreshTick={refreshTick} />;
      case 'profile':
        return <InsurerProfile authToken={authToken} lang={lang} onLogout={onLogout} insurerName={insurerName}
                 darkMode={darkMode} onToggleDark={() => setDarkMode(!darkMode)} />;
      default:
        return (
          <InsurerDashboard
            authToken={authToken} nama={insurerName} berkas={berkas} orders={data.orders} batches={data.batches}
            buka={alamat.berkas} onBuka={bukaBerkas} memuat={memuat} menyegarkan={menyegarkan} gagal={gagal} diperbarui={diperbarui}
            onUlang={() => void muat()}
          />
        );
    }
  };
  const kunciHal = alamat.hal === 'batch' || alamat.hal === 'tawaran' ? 'orders' : alamat.hal;

  return (
    <div className="sp-modern-app sp-insurer-premium sp-icy-glass min-h-[100dvh] bg-ds-bg dark:bg-ds-dk-bg text-ds-ink dark:text-ds-dk-ink transition-colors duration-300 font-sans">
      <AdminStyles />
      {showOnboarding && (
        <OnboardingFlow role="INSURER" lang={lang === Language.EN ? 'EN' : 'ID'} onComplete={() => setShowOnboarding(false)} />
      )}

      <PortalFrame
        portal="Portal Asuransi" menu={nav} aktif={alamat.hal} onPilih={pilihMenu} tabs={tabs} labelTab={LABEL_TAB} label={LABEL}
        akun={{ nama: insurerName, ket: 'Portal Asuransi', inisial: insurerName.charAt(0).toUpperCase() || 'A', logo: insurerLogo, pihak: 'ins' }}
        onAkun={() => pilihMenu('profile')} onKeluar={onLogout} onCari={() => setCariBuka(true)} onKabar={() => setKabarBuka(true)} kabarBaru={kabarBaru}
        gelap={darkMode} onTema={() => setDarkMode(!darkMode)} tanpaGeser={['profile']}
        onKembali={alamat.hal === 'home' && alamat.berkas ? () => bukaBerkas(null) : null}
      >
        <PlatformBroadcastBanner target="insurer" wrapperClassName="pb-3" />
        {/* Sesi berakhir tampil seketika, tanpa menunggu halaman lama menghilang. */}
        {habis ? renderHal() : <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={kunciHal}
            className={kunciHal === 'home' ? undefined : 'mj-lama'}
            // Geser + skala halus tanpa `filter` (filter memutus blur kaca anak).
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.995 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.997 }}
            transition={reduceMotion ? { duration: 0.01 } : { duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {renderHal()}
          </motion.div>
        </AnimatePresence>}
      </PortalFrame>

      {/* Watermark tipis: logo + identitas tersamar, agar tangkapan layar bisa dilacak */}
      <ScreenWatermark identity={sessionMark ? `${insurerName} · sesi ${sessionMark}` : insurerName} />

      <LembarCari
        buka={cariBuka} onTutup={tutupCari} sisi="ins" lang="ID" berkas={berkas} menu={menuCari} aksi={aksiCari}
        onBerkas={bukaBerkas} onMenu={pilihMenu}
      />
      <LembarKabar
        buka={kabarBuka} onTutup={tutupKabar} kabar={kabar} memuat={memuat} gagal={!!gagal} onUlang={() => void muat()}
        onBacaSemua={() => tandaiDibaca(giliranAnda.map(tandaKabar))}
      />
    </div>
  );
};

export default InsurerPortal;
