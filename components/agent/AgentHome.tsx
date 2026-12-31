import React, { useState, useEffect } from 'react';
import { markCoachEligible } from './coach/coachState';
import { HeartPop, GrowToScreen, originFromElement, type GrowOrigin } from '../ui';
import { Eye, EyeOff, ArrowRight, Wallet, Clock3 } from 'lucide-react';
import AgentPromoBanner from './AgentPromoBanner';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import AgentToday from './AgentToday';
import { AgentInstallCard } from './AgentInstallNudge';
import PathyOrb from '../shared/PathyOrb';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import {
  AgGlass, AgSection, AgChip, AgRow, AgEmpty, AgAmount, AgIcon, AgSegmentedTabs, heroAmountSize, triggerAgRipple,
  type AgIconName, type AgChipTone, type AgTone,
} from './ui/kit';
import { AgArt } from './ui/art';
import { useHideBalance } from './ui/hideBalance';
import BukitHero, { AgHeroScene, AgPaperEdge, useDayPart } from './ui/BukitHero';
import { SpGlyph } from './ui/SpGlyph';
import { useProductAvailability } from '../shared/ProductComingSoon';
import { loadQuoteDraft } from '../../services/quoteDraft';
import { isProductComingSoon } from '../../services/productAvailability';

interface Props {
  agent: any;
  agentId: string;
  stats: any;
  recentCommissions: any[];
  onNavigate: (tab: string) => void;
  lang: Language;
  agentTier?: string | null;
  /** Saldo dompet komisi; null selama dimuat atau bila gagal dibaca. */
  walletBalance: number | null;
  /** Pengumuman, gagal muat, dan langkah mitra baru: tampil di bawah aksi. */
  notices?: React.ReactNode;
  /** Data belum lengkap dimuat: angka nol belum tentu benar, jadi jangan dianggap mitra baru. */
  loadFailed?: boolean;
  /** Akunnya belum lengkap: ajakan pertamanya menghitung premi, bukan menjual polis. */
  orderLocked?: boolean;
}

/* ─── Beranda Mitra: "Bukit bertingkat" (v2.75.0), dua wajah (v2.76.0) ───────
 *
 * Mitra yang belum pernah menjual: saldo, SATU langkah berikutnya (hitung premi
 * pertama, atau jual polis pertama), produk yang bisa dijual, lalu cara kerja komisi.
 * Angka nol, kinerja, promo, dan daftar kosong tidak ditampilkan.
 *
 * Mitra aktif: saldo, empat aksi dengan satu yang utama, "Hari ini, N hal",
 * angka bulan ini, produk dan menu cepat, lalu sisanya. Bukit kertasnya
 * (ui/BukitHero) satu set dengan ilustrasi pengenalan. Emas hanya untuk uang
 * yang menunggu dan level Mitra. Gaya: src/styles/agent-bukit.css.
 */

const AgentHome: React.FC<Props> = ({
  agent, agentId, stats, recentCommissions, onNavigate, lang, walletBalance, notices, loadFailed = false, orderLocked = false,
}) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const dayPart = useDayPart();
  const [savedDraftProduct, setSavedDraftProduct] = useState<string | null>(null);
  const [pathyCustomIcon, setPathyCustomIcon] = useState<string | undefined>(undefined);
  const [hideBalance, toggleHide] = useHideBalance();

  useEffect(() => {
    const unsub = subscribePortalIcons(map => setPathyCustomIcon(map.pathy));
    getPortalIconMap().catch(() => {});
    return () => { unsub(); };
  }, []);

  const toggleHideBalance = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAgRipple(e);
    toggleHide();
  };

  useEffect(() => {
    setSavedDraftProduct(loadQuoteDraft(agentId)?.product ?? null);
  }, [agentId]);

  const TIP_KEY = 'surepath:agent-tip-liked:' + new Date().toDateString();
  const [tipLiked, setTipLiked] = useState<boolean>(() => { try { return localStorage.getItem(TIP_KEY) === '1'; } catch { return false; } });
  const likeTip = (next: boolean) => {
    setTipLiked(next);
    try { localStorage.setItem(TIP_KEY, next ? '1' : '0'); } catch { /* ignore */ }
  };
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideOrigin, setGuideOrigin] = useState<GrowOrigin | undefined>(undefined);

  const conversion = stats.clientsCount ? Math.min(100, Math.round((stats.policiesCount / stats.clientsCount) * 100)) : 0;

  const statusTone: Record<string, AgChipTone> = { PAID: 'green', PENDING: 'spark', CANCELLED: 'danger' };
  const statusLabel: Record<string, string> = {
    PAID: t('Paid', 'Dibayar'), PENDING: t('Pending', 'Menunggu'), CANCELLED: t('Cancelled', 'Batal'),
  };
  const productLabel: Record<string, string> = {
    CAR: t('Auto', 'Mobil'),
    MOTORCYCLE: t('Motorcycle', 'Motor'),
    TRAVEL: t('Travel', 'Perjalanan'),
    PA: t('Personal Acc.', 'Kecelakaan Diri'),
    MPAR: t('Gadget', 'Gadget'),
  };
  const productIcon: Record<string, AgIconName> = { CAR: 'car', MOTORCYCLE: 'motor', TRAVEL: 'travel', PA: 'health', MPAR: 'gadget' };
  const productTone: Record<string, AgTone> = { CAR: 'forest', MOTORCYCLE: 'sun', TRAVEL: 'jade', PA: 'clay', MPAR: 'plum' };

  // Tanpa angka statistik: tip ini tampil sebagai saran, bukan klaim riset.
  const salesTips = [
    t('Travel clients often need personal accident cover too. Offer it at your next follow-up.', 'Klien Perjalanan sering butuh proteksi Kecelakaan Diri juga. Tawarkan saat follow-up berikutnya.'),
    t('Contact new prospects within 24 hours, while your quote is still fresh.', 'Hubungi prospek baru dalam 24 jam, selagi penawaran Anda masih mereka ingat.'),
    t('Ask every satisfied client for a referral. Their friends trust them more than an ad.', 'Minta referensi dari klien yang puas. Kenalan mereka lebih percaya pada rekomendasi teman.'),
    t('Offer gadget cover to your car insurance clients as an add-on.', 'Tawarkan proteksi Gadget ke klien asuransi mobil sebagai tambahan.'),
  ];
  const dailyTip = salesTips[new Date().getDate() % salesTips.length];
  const dailyContactGoal = 3;

  const openPathy = () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT));

  // Empat aksi di kartu saldo. Jual = aksi utama (daun); uang = emas.
  const walletActions: Array<{ id: string; label: string; aria?: string; icon: AgIconName; target: string; primary?: boolean }> = [
    { id: 'sell',       label: t('Sell', 'Jual polis'), icon: 'policy', target: 'quotes:buy:CAR', primary: true },
    { id: 'withdraw',   label: t('Withdraw', 'Tarik'),  icon: 'withdraw', target: 'wallet' },
    { id: 'commission', label: t('Commission', 'Komisi'), icon: 'commission', target: 'commission' },
    { id: 'share',      label: t('Share', 'Bagikan'),   aria: t('Share a quote', 'Bagikan penawaran'), icon: 'share', target: 'quotes:quote' },
  ];

  // Tab Produk: produk yang bisa dijual sekarang tampil sebagai kartu, alat jual
  // sebagai ubin. managedId menjaga ikon unggahan admin.
  const products: Array<{ id: string; productCode: string; icon: AgIconName; managedId: string; title: string }> = [
    { id: 'car',    productCode: 'CAR',        icon: 'car',    managedId: 'car_protection',  title: t('Car', 'Mobil') },
    { id: 'motor',  productCode: 'MOTORCYCLE', icon: 'motor',  managedId: 'moto_protection', title: t('Motorcycle', 'Motor') },
    { id: 'travel', productCode: 'TRAVEL',     icon: 'travel', managedId: 'travel_safe',     title: t('Travel', 'Perjalanan') },
    { id: 'pa',     productCode: 'PA',         icon: 'health', managedId: 'personal_safety', title: t('Accident', 'Kecelakaan') },
    { id: 'gadget', productCode: 'MPAR',       icon: 'gadget', managedId: 'item_shield',     title: t('Gadgets', 'Gadget') },
  ];
  const tools: Array<{ id: string; target: string; icon: AgIconName; managedId?: string; title: string }> = [
    { id: 'quick',  target: 'quick',        icon: 'spark',      title: t('Quick quote', 'Hitung cepat') },
    { id: 'calc',   target: 'quotes:calc',  icon: 'calculator', managedId: 'ojk_rates', title: t('OJK calculator', 'Kalkulator') },
    { id: 'quote',  target: 'quotes:quote', icon: 'quote',      managedId: 'quotes',    title: t('PDF quote', 'Kutipan PDF') },
    // Klien ada di angka bulan ini dan di Menu cepat, jadi tempatnya dipakai semua game.
    { id: 'game',   target: 'game',         icon: 'game',       title: t('Games', 'Game') },
  ];

  // Tab Menu cepat: fitur mitra. Peringkat = level Mitra, jadi ubin emas.
  const features: Array<{ id: string; label: string; icon: AgIconName }> = [
    { id: 'policy',       label: t('Policies', 'Polis'),          icon: 'policy' },
    { id: 'clients',      label: t('Clients', 'Klien'),           icon: 'clients' },
    { id: 'claims',       label: t('Claims', 'Klaim'),            icon: 'claims' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),   icon: 'renewals' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), icon: 'endorsements' },
    { id: 'network',      label: t('Network', 'Jaringan'),        icon: 'network' },
    { id: 'quotes',       label: t('Quotes', 'Penawaran'),        icon: 'quote' },
    { id: 'leaderboard',  label: t('Ranking', 'Peringkat'),       icon: 'rank' },
  ];
  const [gridTab, setGridTab] = useState<'produk' | 'layanan'>('produk');
  // Produk yang ditandai admin "Segera hadir" cukup disebut dalam satu baris.
  const { config: productAvailability } = useProductAvailability();
  const sellable = products.filter(p => !isProductComingSoon(productAvailability, p.productCode));
  const comingSoon = products.filter(p => isProductComingSoon(productAvailability, p.productCode));

  // Lencana komisi di kartu produk memakai rata-rata riil mitra sendiri (komisi ÷ premi
  // dari riwayat). Tidak ada riwayat → tidak ada lencana: angka tarif tidak dikarang.
  const ownRateByProduct = React.useMemo(() => {
    const acc: Record<string, { c: number; p: number }> = {};
    for (const r of recentCommissions) {
      const type = r.product_type as string | undefined;
      const c = Number(r.commission_amount ?? r.amount);
      const prem = Number(r.premium_amount);
      if (!type || !(prem > 0) || !(c >= 0) || r.status === 'CANCELLED') continue;
      (acc[type] ??= { c: 0, p: 0 }).c += c;
      acc[type].p += prem;
    }
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(acc)) out[k] = Math.round((v.c / v.p) * 1000) / 10;
    return out;
  }, [recentCommissions]);
  const pendingCommissionCount = recentCommissions.filter(c => c.status === 'PENDING').length;

  // Poster promosi hanya untuk mitra yang sudah boleh menjual.
  const posterOwner = !orderLocked && agent?.name
    ? { name: String(agent.name), code: agent.agent_code ?? undefined, phone: agent.phone ?? undefined }
    : undefined;

  const RING = 2 * Math.PI * 22;
  const monthCommission = stats.totalCommissionMonth ?? 0;
  const pendingCommission = stats.pendingCommission ?? 0;
  // Belum pernah menjual: tidak ada polis, komisi, atau saldo.
  const isNew = !loadFailed && !(stats.policiesCount > 0) && recentCommissions.length === 0
    && !(pendingCommission > 0) && !((walletBalance ?? 0) > 0);
  // v2.107.0 — mitra baru boleh melihat panduan penunjuk jual mobil (sekali per akun).
  useEffect(() => { if (isNew && agentId) markCoachEligible(agentId); }, [isNew, agentId]);

  return (
    <div className="ag-home">
      {/* ── Langit: satu angka utama ────────────────────────────────────── */}
      <BukitHero part={dayPart} scene={<AgHeroScene part={dayPart} />} className="agb-hero--home" label={t('Commission balance', 'Saldo komisi')}>
        <div className="flex items-center gap-1">
          <p className="agb-eyebrow">{t('Commission balance', 'Saldo komisi')}</p>
          <button
            type="button"
            onClick={toggleHideBalance}
            aria-label={hideBalance ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
            aria-pressed={hideBalance}
            className="agb-eye ag-press"
          >
            {hideBalance ? <Eye size={17} /> : <EyeOff size={17} />}
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => { triggerAgRipple(e); onNavigate('commission'); }}
          aria-label={t('Open wallet', 'Buka dompet')}
          className="agb-amount ag-press"
          data-size={heroAmountSize(walletBalance ?? 0)}
        >
          {walletBalance === null
            ? <span>Rp —</span>
            : hideBalance
              ? <span>Rp •••••••</span>
              : <AgAmount value={walletBalance} size="xl" showDecimals={walletBalance % 1 !== 0} />}
          <AgIcon name="chevron" size={20} strokeWidth={2.2} className="agb-amount__chev" />
        </button>
        {pendingCommission > 0 ? (
          <button type="button" onClick={() => onNavigate('commission')} className="agb-pending ag-press ag-num">
            <Clock3 size={14} aria-hidden="true" />
            {hideBalance ? 'Rp ••••' : formatIDR(pendingCommission)} {t('waiting to be paid out', 'menunggu cair')}
          </button>
        ) : (
          <p className="agb-note">{t('Commission arrives once your client pays', 'Komisi masuk setelah klien membayar')}</p>
        )}
      </BukitHero>

      <div className="ag-home-sheet">
      {/* ── Empat aksi: Jual polis satu-satunya tombol hijau penuh ───────── */}
      {!isNew && (
      <div className="agb-actions ag-rise">
        {walletActions.map(a => (
          <button
            key={a.id}
            type="button"
            onClick={(e) => { triggerAgRipple(e); onNavigate(a.target); }}
            aria-label={a.aria}
            data-primary={a.primary ? 'true' : undefined}
            className="agb-action ag-press"
          >
            <span className="agb-action__icon ag-ripple" aria-hidden="true">
              {a.primary ? <SpGlyph name="jual" size={30} /> : <AgIcon name={a.icon} paper size={36} />}
            </span>
            <span className="agb-action__label">{a.label}</span>
          </button>
        ))}
      </div>
      )}

      {/* ── Mitra baru: satu ajakan di atas kabar ─────────────────────────── */}
      {isNew && (
        <section className="ag-rise px-4" aria-labelledby="agb-start-title">
          <div className="agb-start">
            {/* Foto jalan asli dengan STNK yang sedang dibaca: hiasan, tanpa data siapa pun. */}
            <div className="agb-start__view" aria-hidden="true">
              <img src="/art/promo/jalan-bukit.webp" alt="" width={1000} height={588} decoding="async" draggable={false} />
              <div className="agb-start__stnk">
                <b>STNK</b>
                <i /><i /><i /><i /><i />
                <span className="agb-start__car"><AgIcon name="car" paper size={46} managedId={false} /></span>
                <span className="agb-start__frame"><i /><i /><i /><i /></span>
                <span className="agb-start__laser" />
              </div>
              <span className="agb-start__chip"><AgIcon name="check" size={16} strokeWidth={2.6} />{t('Vehicle data filled in', 'Data kendaraan terisi')}</span>
            </div>
            <div className="agb-start__body">
              <h2 id="agb-start-title" className="agb-start__title">
                {orderLocked ? t('Calculate your first premium', 'Hitung premi pertama Anda') : t('Sell your first policy', 'Jual polis pertama Anda')}
              </h2>
              <ol className="agb-start__steps">
                {(orderLocked
                  ? [t('Photograph the STNK', 'Foto STNK'), t('Compare prices', 'Bandingkan harga'), t('Save the result', 'Simpan hitungan')]
                  : [t('Photograph the STNK', 'Foto STNK'), t('Pick an insurer', 'Pilih asuransi'), t('Send to the client', 'Kirim ke klien')]
                ).map((step, i) => <li key={step}><span aria-hidden="true">{i + 1}</span>{step}</li>)}
              </ol>
              <button type="button" data-primary="true" data-coach="home-start" className="agb-cta agb-start__cta ag-press ag-ripple" onClick={(e) => { triggerAgRipple(e); onNavigate(orderLocked ? 'quick' : 'quotes:buy:CAR'); }}>
                <AgIcon name="camera" size={22} strokeWidth={2} />
                {orderLocked ? t('Start calculating', 'Mulai hitung') : t('Start with the STNK', 'Mulai dari foto STNK')}
              </button>
            </div>
          </div>
        </section>
      )}

      {notices}

      {/* ── Hari ini: semua yang menunggu tindakan, satu tombol per baris ── */}
      <AgentToday agentId={agentId} lang={lang} onNavigate={onNavigate} draftProduct={savedDraftProduct} pendingCount={pendingCommissionCount} />

      {/* ── Angka bulan ini ──────────────────────────────────────────────── */}
      {!isNew && (
      <div className="ag-rise px-4" style={{ ['--i' as string]: 1 }}>
        <div className="agb-stats">
          {([
            ['commission', t('Commission this month', 'Komisi bulan ini'), hideBalance ? '••••' : formatIDRCompact(monthCommission, lang)],
            ['policy', t('Policies', 'Polis'), String(stats.policiesCount ?? 0)],
            ['clients', t('Clients', 'Klien'), String(stats.clientsCount ?? 0)],
          ] as const).map(([id, label, value]) => (
            <button key={id} type="button" onClick={() => onNavigate(id)} className="agb-stat ag-press">
              <span className="agb-stat__value ag-num">{value}</span>
              <span className="agb-stat__label">{label}</span>
            </button>
          ))}
        </div>
      </div>
      )}

      {/* ── Jual & menu cepat: langsung di bawah kartu saldo (v2.44.0) ──── */}
      {/* Menu cepat dulu berupa deret pil di atas kepala Beranda; kini jadi tab
          kedua kisi ini, jadi Beranda punya satu tempat untuk semua pintasan. */}
      <div className="ag-rise px-4" style={{ ['--i' as string]: 2 }}>
        <div className="ag-ovo-grid-card ag-dna-grid">
          <AgSegmentedTabs
            variant="bar"
            className="ag-home-tabs"
            layoutId="ag-dna-tab"
            options={[
              { id: 'produk', label: t('Products', 'Produk') },
              { id: 'layanan', label: t('Quick menu', 'Menu cepat') },
            ]}
            value={gridTab}
            onChange={setGridTab}
          />
          <div role="tabpanel" aria-label={gridTab === 'produk' ? t('Products', 'Produk') : t('Quick menu', 'Menu cepat')} className="mt-4" key={gridTab}>
            {gridTab === 'produk' && (
              <>
                <div className="agb-sell">
                  {sellable.map((p, i) => {
                    const buys = p.productCode === 'CAR' || p.productCode === 'MOTORCYCLE';
                    const rate = ownRateByProduct[p.productCode];
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={(e) => { triggerAgRipple(e); onNavigate(buys ? `quotes:buy:${p.productCode}` : `quotes:${p.productCode}`); }}
                        aria-label={`${buys ? t('Buy policy for', 'Beli polis') : t('Create a quote for', 'Buat penawaran')} ${p.title}`}
                        className="agb-sell__card ag-press ag-ripple"
                        style={{ ['--i' as string]: i }}
                      >
                        <AgIcon name={p.icon} paper size={52} managedId={p.managedId} />
                        <span className="min-w-0">
                          <span className="agb-sell__title">{p.title}</span>
                          <span className="agb-sell__hint">
                            {rate !== undefined && !hideBalance ? t(`Your avg ${rate}%`, `Rata-rata Anda ${rate}%`)
                              : buys ? t('Start with the STNK', 'Mulai dari foto STNK') : t('Create a quote', 'Buat penawaran')}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {comingSoon.length > 0 && (
                  <p className="agb-sell__soon">{t('Coming soon', 'Segera hadir')}: {comingSoon.map(p => p.title).join(', ')}</p>
                )}
              </>
            )}
            <div className="grid grid-cols-4 gap-x-2 gap-y-6">
            {gridTab === 'produk'
              ? tools.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => { triggerAgRipple(e); onNavigate(p.target); }}
                  className="ag-dna-tile ag-press"
                  style={{ ['--i' as string]: i }}
                >
                  <AgIcon name={p.icon} paper size={44} managedId={p.managedId ?? false} />
                  <span className="ag-dna-tile__label">{p.title}</span>
                </button>
              ))
              : features.map((f, i) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={(e) => { triggerAgRipple(e); onNavigate(f.id); }}
                  className="ag-dna-tile ag-press"
                  style={{ ['--i' as string]: i }}
                >
                  <AgIcon name={f.icon} paper size={44} managedId={f.id} />
                  <span className="ag-dna-tile__label">{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Promosi: dari admin, dan poster dengan nama mitra ─────────────── */}
      <AgentPromoBanner lang={lang} onNavigate={onNavigate} owner={posterOwner} />

      {/* ── Pasang Apps Mitra (hanya ponsel, hilang setelah terpasang) ───── */}
      <AgentInstallCard userId={agentId} lang={lang} />

      {/* Mitra aktif membukanya lewat tautan di bawah Komisi terbaru. */}
      {isNew && (
      <div className="ag-rise px-4">
        <button
          type="button"
          onClick={(e) => { setGuideOrigin(originFromElement(e.currentTarget)); setGuideOpen(true); }}
          className="ag-sunbanner ag-press"
        >
          <AgArt name="banner-sell" width={248} className="ag-sunbanner__art" />
          <span className="ag-sunbanner__body block">
            <span className="ag-chip ag-chip--spark">{t('How commission works', 'Cara kerja komisi')}</span>
            <span className="mt-2 block text-[1.0625rem] font-bold leading-tight tracking-[-0.02em]">
              {t('Commission lands in your wallet once the client pays', 'Komisi masuk dompet setelah klien membayar')}
            </span>
            <span className="mt-2 inline-flex items-center gap-1 text-[0.8125rem] font-semibold" style={{ color: 'var(--agt-sun-ink)' }}>
              {t('See the 4 steps', 'Lihat 4 langkahnya')} <ArrowRight size={14} />
            </span>
          </span>
        </button>
      </div>
      )}
      <GrowToScreen open={guideOpen} onClose={() => setGuideOpen(false)} origin={guideOrigin} title={t('How commission works', 'Cara kerja komisi')}>
        <ol className="space-y-4 p-5 text-[0.9375rem]" style={{ color: 'var(--spc-text)' }}>
          <li>1. {t('Create a quote and send the payment link to your client.', 'Buat penawaran lalu kirim tautan pembayaran ke klien Anda.')}</li>
          <li>2. {t('Your client pays through DOKU.', 'Klien membayar lewat DOKU.')}</li>
          <li>3. {t('Once payment is confirmed, your commission is credited to your wallet automatically.', 'Setelah pembayaran terkonfirmasi, komisi Anda otomatis masuk ke dompet.')}</li>
          <li className="flex items-start gap-2"><Wallet size={18} className="mt-0.5 shrink-0" /> {t('Withdraw from the wallet. Amounts of Rp 10 million and above need extra approval.', 'Tarik dana dari dompet. Penarikan mulai Rp 10 juta memerlukan persetujuan tambahan.')}</li>
        </ol>
      </GrowToScreen>
      {/* ── Pathy ────────────────────────────────────────────────────────── */}
      <div className="ag-rise px-4" style={{ ['--i' as string]: 2 }}>
        <AgGlass className="ag-pathycard p-4">
          <div className="flex items-start gap-3">
            {pathyCustomIcon
              ? <img src={pathyCustomIcon} alt="" aria-hidden="true" className="h-9 w-9 shrink-0 rounded-full object-contain" />
              : <PathyOrb size={36} />}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="ag-eyebrow">{t("Pathy's tip for today", 'Tip Pathy hari ini')}</p>
                <HeartPop active={tipLiked} onChange={likeTip} size={18} label={t('Like this tip', 'Suka tip ini')} />
              </div>
              <p className="mt-1 text-[0.9375rem] font-medium leading-snug" style={{ color: 'var(--spc-text)' }}>{dailyTip}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={openPathy}
            aria-label={t('Ask Pathy', 'Tanya Pathy')}
            className="ag-press mt-4 flex w-full items-center justify-between gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-left"
            style={{ background: 'var(--spc-surface)', border: '1px solid var(--spc-border-strong)' }}
          >
            <span className="truncate text-sm" style={{ color: 'var(--spc-text-3)' }}>
              {t(`Goal today: contact ${dailyContactGoal} clients. Ask me how`, `Target hari ini: hubungi ${dailyContactGoal} klien. Tanya caranya`)}
            </span>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: 'var(--spc-primary)', color: 'var(--spc-on-primary)' }}>
              <ArrowRight size={15} />
            </span>
          </button>
        </AgGlass>
      </div>

      {!isNew && (
      <>
      {/* ── Kinerja: dari klien ke polis ─────────────────────────────────── */}
      {/* Komisi yang menunggu sudah tampil di kepala layar, jadi tidak diulang. */}
      <AgSection title={t('Your performance', 'Kinerja Anda')} index={4}>
        <div className="px-4">
          <AgGlass className="flex items-center gap-4 p-4">
            <svg viewBox="0 0 52 52" className="h-16 w-16 shrink-0 -rotate-90" role="img" aria-label={`${t('Conversion', 'Konversi')} ${conversion}%`}>
              <circle cx="26" cy="26" r="22" fill="none" stroke="var(--spc-border-strong)" strokeWidth="5" />
              <circle
                cx="26" cy="26" r="22" fill="none" stroke="var(--spc-accent)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={RING} strokeDashoffset={RING * (1 - conversion / 100)}
                style={{ transition: 'stroke-dashoffset 900ms var(--spc-ease)' }}
              />
            </svg>
            <div className="min-w-0 flex-1">
              <p className="ag-display text-2xl" style={{ color: 'var(--spc-text)' }}>{conversion}%</p>
              <p className="ag-caption mt-0.5">
                {stats.clientsCount
                  ? t(`${stats.policiesCount ?? 0} policies from ${stats.clientsCount} clients`, `${stats.policiesCount ?? 0} polis dari ${stats.clientsCount} klien`)
                  : t('Add your first client to see your conversion', 'Tambah klien pertama untuk melihat konversi')}
              </p>
            </div>
          </AgGlass>
        </div>
      </AgSection>

      {/* ── Komisi terbaru ───────────────────────────────────────────────── */}
      <AgSection title={t('Recent commissions', 'Komisi terbaru')} action={{ label: t('All', 'Semua'), onClick: () => onNavigate('commission') }} index={8}>
        <div className="px-4">
          <AgGlass strong className="overflow-hidden">
            {recentCommissions.length === 0 ? (
              <AgEmpty
                icon="commission"
                title={t('No commissions yet', 'Belum ada komisi')}
                body={t('Close your first policy to start earning.', 'Tutup polis pertama Anda untuk mulai mendapat komisi.')}
                action={{ label: t('Create a quote', 'Buat penawaran'), onClick: () => onNavigate('quotes') }}
              />
            ) : (
              recentCommissions.slice(0, 3).map(c => (
                <AgRow
                  key={c.id}
                  icon={productIcon[c.product_type] ?? 'commission'}
                  tone={productTone[c.product_type] ?? 'forest'}
                  title={productLabel[c.product_type] ?? c.product_type ?? t('Commission', 'Komisi')}
                  subtitle={new Date(c.created_at).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short' })}
                  trailing={(
                    <span className="shrink-0 text-right">
                      <span className="ag-num block text-sm font-semibold" style={{ color: 'var(--spc-text)' }}>+{formatIDR(c.amount ?? c.commission_amount ?? 0)}</span>
                      <AgChip tone={statusTone[c.status] ?? 'mute'} className="mt-1">{statusLabel[c.status] ?? c.status}</AgChip>
                    </span>
                  )}
                />
              ))
            )}
          </AgGlass>
          <button type="button" onClick={(e) => { setGuideOrigin(originFromElement(e.currentTarget)); setGuideOpen(true); }} className="ag-btn ag-btn--quiet ag-press -ml-2 mt-1">
            {t('How commission works', 'Cara kerja komisi')}
          </button>
        </div>
      </AgSection>
      </>
      )}
      </div>

      {/* ── Ujung halaman: bukit kertas yang menyatu dengan nav bar ───────── */}
      <footer className="agb-end">
        <span className="agb-end__hill"><AgPaperEdge shape={1} /></span>
        <AgPaperEdge shape={2} />
        <p className="agb-end__brand"><img src="/logo-sm.png" alt="" aria-hidden="true" width={18} height={21} loading="lazy" decoding="async" />SurePath Mitra</p>
        <p>{t('Policies are issued by partner insurers licensed and supervised by OJK.', 'Polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK.')}</p>
        <p>© {new Date().getFullYear()} PT Ruang Proteksi Indonesia</p>
      </footer>
    </div>
  );
};

export default AgentHome;
