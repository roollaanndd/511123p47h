import React, { useState, useEffect } from 'react';
import { HeartPop, GrowToScreen, originFromElement, type GrowOrigin } from '../ui';
import { Eye, EyeOff, ArrowRight, Check, Clock } from 'lucide-react';
import AgentPromoBanner from './AgentPromoBanner';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import RenewalAlerts from './RenewalAlerts';
import { AgentInstallCard } from './AgentInstallNudge';
import PathyOrb from '../shared/PathyOrb';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import {
  AgGlass, AgSection, AgChip, AgRow, AgEmpty, AgAmount, AgIcon, AgSegmentedTabs, triggerAgRipple,
  type AgIconName, type AgChipTone, type AgTone,
} from './ui/kit';
import { AgArt } from './ui/art';
import { SpGlyph, SpManagedGlyph, SpShieldTile, SpHeaderArt, type SpGlyphName } from './ui/SpGlyph';
import { ComingSoonPill, useProductAvailability } from '../shared/ProductComingSoon';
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
  /** Akun belum lolos verifikasi: sebagian menu terkunci. */
  pendingVerification?: boolean;
}

/* ─── Beranda Mitra — DNA "Jalur Perlindungan" (tahap 2) ────────────────────
 *
 * Kepala hutan dengan Garis Jalur daun, kartu saldo kaca dengan empat aksi
 * (Jual, Tarik, Komisi, Bagikan), kartu tindakan emas, lalu ubin perisai
 * dalam dua tab (Produk / Layanan). Bentuk perisai dan tunas daun diambil dari
 * logo; emas hanya untuk uang dan level Mitra. Lihat agent-dna.css.
 */

const HIDE_BALANCE_KEY = 'sp_agent_hide_balance';

const AgentHome: React.FC<Props> = ({
  agent, agentId, stats, recentCommissions, onNavigate, lang, walletBalance, pendingVerification = false,
}) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const isActivePartner = !pendingVerification && agent?.verified !== false;
  const [savedDraftProduct, setSavedDraftProduct] = useState<string | null>(null);
  const [pathyCustomIcon, setPathyCustomIcon] = useState<string | undefined>(undefined);
  const [hideBalance, setHideBalance] = useState<boolean>(() => {
    try { return localStorage.getItem(HIDE_BALANCE_KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    const unsub = subscribePortalIcons(map => setPathyCustomIcon(map.pathy));
    getPortalIconMap().catch(() => {});
    return () => { unsub(); };
  }, []);

  const toggleHideBalance = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAgRipple(e);
    setHideBalance(prev => {
      const next = !prev;
      try { localStorage.setItem(HIDE_BALANCE_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    if (!agentId) return;
    try {
      const raw = window.sessionStorage.getItem('surepath:agent-quote-draft:' + agentId);
      const draft = raw ? JSON.parse(raw) : null;
      setSavedDraftProduct(draft?.product ?? null);
    } catch {
      setSavedDraftProduct(null);
    }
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
    t('Contact new prospects within 24 hours, while your quote is still fresh.', 'Hubungi prospek baru dalam 24 jam, selagi penawaranmu masih mereka ingat.'),
    t('Ask every satisfied client for a referral. Their friends trust them more than an ad.', 'Minta referensi dari klien yang puas. Kenalan mereka lebih percaya pada rekomendasi teman.'),
    t('Offer gadget cover to your car insurance clients as an add-on.', 'Tawarkan proteksi Gadget ke klien asuransi mobil sebagai tambahan.'),
  ];
  const dailyTip = salesTips[new Date().getDate() % salesTips.length];
  const dailyContactGoal = 3;

  const openPathy = () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT));

  // Empat aksi di kartu saldo. Jual = aksi utama (daun); uang = emas.
  const walletActions: Array<{ id: string; label: string; aria?: string; glyph: SpGlyphName; target: string; managedId?: string; primary?: boolean }> = [
    { id: 'sell',       label: t('Sell', 'Jual polis'), glyph: 'jual',  target: 'quotes:buy', primary: true },
    { id: 'withdraw',   label: t('Withdraw', 'Tarik'),  glyph: 'tarik', target: 'wallet',     managedId: 'withdraw' },
    { id: 'commission', label: t('Commission', 'Komisi'), glyph: 'komisi', target: 'commission', managedId: 'commission' },
    { id: 'share',      label: t('Share', 'Bagikan'),   aria: t('Share a quote', 'Bagikan penawaran'), glyph: 'bagi', target: 'quotes:quote' },
  ];

  // Tab Produk: lima produk + alat jual. managedId menjaga ikon unggahan admin.
  const products: Array<{ id: string; productCode?: string; target?: string; glyph: SpGlyphName; managedId?: string; title: string; isNew?: boolean }> = [
    { id: 'car',    productCode: 'CAR',        glyph: 'mobil',  managedId: 'car_protection',  title: t('Car', 'Mobil') },
    { id: 'motor',  productCode: 'MOTORCYCLE', glyph: 'motor',  managedId: 'moto_protection', title: t('Motorcycle', 'Motor') },
    { id: 'travel', productCode: 'TRAVEL',     glyph: 'jalan',  managedId: 'travel_safe',     title: t('Travel', 'Perjalanan') },
    { id: 'pa',     productCode: 'PA',         glyph: 'sehat',  managedId: 'personal_safety', title: t('Accident', 'Kecelakaan') },
    { id: 'gadget', productCode: 'MPAR',       glyph: 'gadget', managedId: 'item_shield',     title: t('Gadgets', 'Gadget') },
    // Hitung cepat menggantikan ubin "Semua" (tujuannya sama dengan tombol Buat di dock).
    { id: 'quick',  target: 'quick',           glyph: 'tinjau', title: t('Quick quote', 'Hitung cepat'), isNew: true },
    { id: 'calc',   target: 'quotes:calc',     glyph: 'hitung', managedId: 'ojk_rates',       title: t('OJK calculator', 'Kalkulator') },
    { id: 'quote',  target: 'quotes:quote',    glyph: 'pdf',    managedId: 'quotes',          title: t('PDF quote', 'Kutipan PDF') },
  ];

  // Tab Menu cepat: fitur mitra. Peringkat = level Mitra, jadi ubin emas.
  const features: Array<{ id: string; label: string; glyph: SpGlyphName }> = [
    { id: 'policy',       label: t('Policies', 'Polis'),          glyph: 'polis' },
    { id: 'clients',      label: t('Clients', 'Klien'),           glyph: 'klien' },
    { id: 'claims',       label: t('Claims', 'Klaim'),            glyph: 'klaim' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),   glyph: 'ulang' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), glyph: 'ubah' },
    { id: 'network',      label: t('Network', 'Jaringan'),        glyph: 'jaringan' },
    { id: 'quotes',       label: t('Quotes', 'Penawaran'),        glyph: 'penawaran' },
    { id: 'leaderboard',  label: t('Ranking', 'Peringkat'),       glyph: 'peringkat' },
  ];
  const [gridTab, setGridTab] = useState<'produk' | 'layanan'>('produk');
  // Produk yang ditandai admin "Segera hadir" tetap tampil, dengan label.
  const { config: productAvailability } = useProductAvailability();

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

  const RING = 2 * Math.PI * 22;
  const monthCommission = stats.totalCommissionMonth ?? 0;
  const pendingCommission = stats.pendingCommission ?? 0;

  return (
    <div className="ag-home pb-6 pt-1">
      {/* ── Kepala hutan DNA: kartu saldo kaca + 4 aksi ─────────────────── */}
      {/* Latar hutan memanjang ke atas di belakang bar atas (.ag-dna-head::before),
          jadi tingginya selalu mengikuti kartu, termasuk di teks besar. */}
      <div className="ag-dna-head ag-rise px-4">
        <SpHeaderArt />
        <div className="ag-hero ag-dna-wallet p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="ag-dna-wallet__eyebrow">{t('Commission balance', 'Saldo komisi')}</p>
              <button
                type="button"
                onClick={toggleHideBalance}
                aria-label={hideBalance ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
                aria-pressed={hideBalance}
                className="ag-press ag-dna-wallet__eye grid h-8 w-8 place-items-center rounded-full"
              >
                {hideBalance ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
            </div>
            <span className="ag-dna-chip">
              {isActivePartner
                ? <Check size={12} strokeWidth={3} aria-hidden="true" />
                : <Clock size={12} strokeWidth={3} aria-hidden="true" />}
              {isActivePartner ? t('Active partner', 'Mitra aktif') : t('Awaiting verification', 'Menunggu verifikasi')}
              {isActivePartner && agent?.agent_code ? ` · ${agent.agent_code}` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onNavigate('wallet'); }}
            aria-label={t('Open wallet', 'Buka dompet')}
            className="ag-press mt-1 flex items-center gap-1 rounded-xl text-left"
          >
            <span className="ag-display ag-dna-wallet__amount">
              {walletBalance === null
                ? '—'
                : hideBalance
                  ? 'Rp •••••••'
                  : <AgAmount value={walletBalance} size="xl" />}
            </span>
            <AgIcon name="chevron" size={18} strokeWidth={2} className="ag-dna-wallet__chev" />
          </button>

          <p className="ag-dna-wallet__meta">
            {t('This month', 'Bulan ini')}{' '}
            <button
              type="button"
              onClick={() => onNavigate('commission')}
              className="ag-num font-semibold underline-offset-2 hover:underline"
            >
              {hideBalance ? '••••' : formatIDRCompact(monthCommission, lang)}
            </button>
            <span className="ag-num"> · {stats.policiesCount ?? 0} {t('policies', 'polis')} · {stats.clientsCount ?? 0} {t('clients', 'klien')}</span>
          </p>
          {pendingCommission > 0 && (
            <p className="ag-dna-wallet__pending ag-num">
              +{hideBalance ? 'Rp ••••' : formatIDR(pendingCommission)} {t('waiting to be paid out', 'menunggu cair')}
            </p>
          )}

          <div className="ag-dna-actions mt-5 grid grid-cols-4 gap-2">
            {walletActions.map(a => (
              <button
                key={a.id}
                type="button"
                onClick={(e) => { triggerAgRipple(e); onNavigate(a.target); }}
                aria-label={a.aria}
                data-primary={a.primary ? 'true' : undefined}
                className="ag-dna-action ag-press ag-ripple"
              >
                <span className="ag-dna-action__icon" aria-hidden="true">
                  {a.managedId ? <SpManagedGlyph name={a.glyph} managedId={a.managedId} size={26} /> : <SpGlyph name={a.glyph} size={26} />}
                </span>
                <span className="ag-dna-action__label">{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Lembar Beranda (v2.46.0) ───────────────────────────────────── */}
      {/* Seperti aplikasi dompet: kartu saldo kaca di atas latar gradasi, lalu
          satu lembar bersudut bulat yang memuat kisi layanan dan bagian lain. */}
      <div className="ag-home-sheet">
      {/* ── Jual & menu cepat: langsung di bawah kartu saldo (v2.44.0) ──── */}
      {/* Menu cepat dulu berupa deret pil di atas kepala Beranda; kini jadi tab
          kedua kisi ini, jadi Beranda punya satu tempat untuk semua pintasan. */}
      <div className="ag-rise px-4" style={{ ['--i' as string]: 1 }}>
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
          <div role="tabpanel" aria-label={gridTab === 'produk' ? t('Products', 'Produk') : t('Quick menu', 'Menu cepat')} className="mt-5 grid grid-cols-4 gap-x-2 gap-y-6" key={gridTab}>
            {gridTab === 'produk'
              ? products.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => {
                    triggerAgRipple(e);
                    if (!p.productCode) { onNavigate(p.target ?? 'quotes'); return; }
                    const target = p.productCode === 'CAR' || p.productCode === 'MOTORCYCLE'
                      ? `quotes:buy:${p.productCode}`
                      : `quotes:${p.productCode}`;
                    onNavigate(target);
                  }}
                  aria-label={p.productCode
                    ? `${p.productCode === 'CAR' || p.productCode === 'MOTORCYCLE' ? t('Buy policy for', 'Beli polis') : t('Create a quote for', 'Buat penawaran')} ${p.title}${isProductComingSoon(productAvailability, p.productCode) ? ` (${t('coming soon', 'segera hadir')})` : ''}`
                    : undefined}
                  className="ag-dna-tile ag-press ag-ripple"
                  style={{ ['--i' as string]: i }}
                >
                  <SpShieldTile name={p.glyph} tint={p.productCode ? 'forest' : 'leaf'} size={56} managedId={p.managedId} />
                  <span className="ag-dna-tile__label">{p.title}</span>
                  {p.isNew && <span className="ag-dna-tile__new" aria-hidden="true">Baru</span>}
                  {p.productCode && isProductComingSoon(productAvailability, p.productCode) ? (
                    <ComingSoonPill className="mt-0.5" />
                  ) : p.productCode && ownRateByProduct[p.productCode] !== undefined && (
                    <span className="ag-dna-tile__rate" title={`${t('Your avg commission', 'Rata-rata komisi Anda')} ${ownRateByProduct[p.productCode]}%`}>
                      {ownRateByProduct[p.productCode]}%
                    </span>
                  )}
                </button>
              ))
              : features.map((f, i) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={(e) => { triggerAgRipple(e); onNavigate(f.id); }}
                  className="ag-dna-tile ag-press ag-ripple"
                  style={{ ['--i' as string]: i }}
                >
                  <SpShieldTile name={f.glyph} tint={f.id === 'leaderboard' ? 'gold' : 'leaf'} size={56} managedId={f.id} />
                  <span className="ag-dna-tile__label">{f.label}</span>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* ── Perlu ditindak hari ini ──────────────────────────────────────── */}
      {(savedDraftProduct || pendingCommissionCount > 0) && (
        <AgSection title={t('Needs your attention', 'Perlu ditindak hari ini')} index={2}>
          <div className="px-4">
            <AgGlass strong className="ag-dna-next overflow-hidden">
              {savedDraftProduct && (
                <AgRow
                  icon="quote"
                  title={t('Continue your saved quote', 'Lanjutkan draf penawaran')}
                  subtitle={t('Your progress is saved for this session.', 'Progres tersimpan untuk sesi ini.')}
                  onClick={() => onNavigate('quotes')}
                />
              )}
              {pendingCommissionCount > 0 && (
                <AgRow
                  icon="commission"
                  title={`${pendingCommissionCount} ${t('commissions waiting for payment', 'komisi menunggu pembayaran klien')}`}
                  subtitle={t('Credited once the premium is recorded and the policy is issued.', 'Masuk dompet setelah premi tercatat lunas dan polis terbit.')}
                  onClick={() => onNavigate('commission')}
                />
              )}
            </AgGlass>
          </div>
        </AgSection>
      )}

      {/* ── Pasang Apps Mitra (hanya ponsel, hilang setelah terpasang) ───── */}
      <AgentInstallCard userId={agentId} lang={lang} />

      {/* ── Perpanjangan ─────────────────────────────────────────────────── */}
      <div className="ag-rise" style={{ ['--i' as string]: 3 }}>
        <RenewalAlerts agentId={agentId} lang={lang} onNavigate={onNavigate} />
      </div>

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
              {t('Commission lands in your wallet once the premium is paid and the policy is issued', 'Komisi masuk dompet setelah premi lunas dan polis terbit')}
            </span>
            <span className="mt-2 inline-flex items-center gap-1 text-[0.8125rem] font-semibold" style={{ color: 'var(--agt-sun-ink)' }}>
              {t('See the 4 steps', 'Lihat 4 langkahnya')} <ArrowRight size={14} />
            </span>
          </span>
        </button>
      </div>
      <GrowToScreen open={guideOpen} onClose={() => setGuideOpen(false)} origin={guideOrigin} title={t('How commission works', 'Cara kerja komisi')}>
        <ol className="space-y-4 p-5 text-[0.9375rem]" style={{ color: 'var(--spc-text)' }}>
          <li>1. {t('Create a quote, then send the SPPA for your client to approve.', 'Buat penawaran, lalu kirim SPPA supaya disetujui klien Anda.')}</li>
          <li>2. {t('Your client pays the premium using the official instructions from SurePath.', 'Klien membayar premi sesuai petunjuk resmi dari SurePath.')}</li>
          <li>3. {t('Once the payment is recorded and the policy is issued, your commission is credited to your wallet.', 'Setelah pembayaran tercatat dan polis terbit, komisi Anda masuk ke dompet.')}</li>
          <li>4. {t('Withdraw from the wallet. Amounts of Rp 10 million and above need extra approval.', 'Tarik dana dari dompet. Penarikan mulai Rp 10 juta memerlukan persetujuan tambahan.')}</li>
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

      {/* ── Kinerja bulan ini: dua ubin ──────────────────────────────────── */}
      <AgSection title={t('Your performance', 'Kinerja Anda')} index={4}>
        <div className="grid grid-cols-2 gap-2.5 px-4">
          {/* Angka nyata dari getAgentStats. Ubin perkiraan GWP (komisi × 8) dihapus:
              itu tebakan, bukan data, dan bisa menyesatkan mitra. */}
          <AgGlass className="p-4">
            <p className="ag-eyebrow">{t('Pending commission', 'Komisi menunggu')}</p>
            <p className="ag-display mt-2 truncate text-2xl" style={{ color: 'var(--spc-text)' }} title={hideBalance ? undefined : formatIDR(pendingCommission)}>
              {hideBalance ? '••••' : formatIDRCompact(pendingCommission, lang)}
            </p>
            <p className="ag-caption mt-1">{t('not in your wallet yet', 'belum masuk dompet')}</p>
          </AgGlass>
          <AgGlass className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="ag-eyebrow">{t('Conversion', 'Konversi')}</p>
              <p className="ag-display mt-2 text-2xl" style={{ color: 'var(--spc-text)' }}>{conversion}%</p>
              <p className="ag-caption mt-1">{t('clients → policies', 'klien → polis')}</p>
            </div>
            <svg viewBox="0 0 52 52" className="h-12 w-12 shrink-0 -rotate-90" role="img" aria-label={`${t('Conversion', 'Konversi')} ${conversion}%`}>
              <circle cx="26" cy="26" r="22" fill="none" stroke="var(--spc-border-strong)" strokeWidth="5" />
              <circle
                cx="26" cy="26" r="22" fill="none" stroke="var(--spc-accent)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={RING} strokeDashoffset={RING * (1 - conversion / 100)}
                style={{ transition: 'stroke-dashoffset 900ms var(--spc-ease)' }}
              />
            </svg>
          </AgGlass>
        </div>
      </AgSection>

      {/* ── Promo ────────────────────────────────────────────────────────── */}
      <div className="ag-rise px-4" style={{ ['--i' as string]: 6 }}>
        <AgentPromoBanner lang={lang} onNavigate={onNavigate} onCta={() => onNavigate('quotes')} />
      </div>

      {/* ── Komisi terbaru ───────────────────────────────────────────────── */}
      <AgSection title={t('Recent commissions', 'Komisi terbaru')} action={{ label: t('All', 'Semua'), onClick: () => onNavigate('commission') }} index={8}>
        <div className="px-4">
          <AgGlass strong className="overflow-hidden">
            {recentCommissions.length === 0 ? (
              <AgEmpty
                icon="commission"
                art={<AgArt name="hero-wallet" width={136} className="ag-empty-art" />}
                title={t('No commissions yet', 'Belum ada komisi')}
                body={t('Close your first policy to start earning.', 'Tutup polis pertamamu untuk mulai dapat komisi.')}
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
        </div>
      </AgSection>
      </div>
    </div>
  );
};

export default AgentHome;
