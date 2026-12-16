import React, { useState, useEffect } from 'react';
import { HeartPop, GrowToScreen, originFromElement, type GrowOrigin } from '../ui';
import { Eye, EyeOff, ArrowRight, Wallet } from 'lucide-react';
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
  AgGlass, AgSection, AgButton, AgChip, AgTile, AgRow, AgEmpty, AgAmount, AgIcon, triggerAgRipple,
  type AgIconName, type AgChipTone, type AgTone,
} from './ui/kit';
import { AgArt, type AgArtName } from './ui/art';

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
}

/* ─── Beranda Mitra — lapisan Terrace (v2.15.0) ─────────────────────────────
 *
 * Pola DANA/Gojek: pita hutan di kepala, kartu saldo putih menumpang di
 * atasnya, rel produk berilustrasi dengan nada per produk, pintasan dan fitur
 * berwarna, banner hangat untuk edukasi komisi. Urutan blok mengikuti
 * docs/design/AGENT_APP_STANDARD.md §3.
 */

const HIDE_BALANCE_KEY = 'sp_agent_hide_balance';

const AgentHome: React.FC<Props> = ({
  agent, agentId, stats, recentCommissions, onNavigate, lang, walletBalance,
}) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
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

  const shortcuts: Array<{ id: string; label: string; icon: AgIconName; managedId: string; target: string; tone: AgTone }> = [
    { id: 'calc',       label: t('OJK calculator', 'Kalkulator'), icon: 'calculator', managedId: 'ojk_rates',   target: 'quotes:calc',  tone: 'jade' },
    { id: 'quote',      label: t('PDF quote', 'Kutipan PDF'),     icon: 'quote',      managedId: 'quotes',      target: 'quotes:quote', tone: 'clay' },
    { id: 'commission', label: t('Commission', 'Komisi'),         icon: 'commission', managedId: 'commission',  target: 'commission',   tone: 'forest' },
    { id: 'rank',       label: t('Ranking', 'Peringkat'),         icon: 'rank',       managedId: 'leaderboard', target: 'leaderboard',  tone: 'sun' },
  ];

  const products: Array<{ id: string; productCode: string; art: AgArtName; managedId: string; tone: AgTone; title: string; note: string }> = [
    { id: 'car',    productCode: 'CAR',        art: 'product-car', managedId: 'car_protection',    tone: 'forest', title: t('Car', 'Mobil'),               note: t('Comprehensive & TLO', 'Comprehensive & TLO') },
    { id: 'motor',  productCode: 'MOTORCYCLE', art: 'product-motor', managedId: 'moto_protection',  tone: 'sun',    title: t('Motorcycle', 'Motor'),        note: t('Official OJK rates', 'Tarif resmi OJK') },
    { id: 'travel', productCode: 'TRAVEL',     art: 'product-travel', managedId: 'travel_safe', tone: 'jade',   title: t('Travel', 'Perjalanan'),       note: t('Global medical cover', 'Proteksi medis global') },
    { id: 'pa',     productCode: 'PA',         art: 'product-pa', managedId: 'personal_safety',     tone: 'clay',   title: t('Accident', 'Kecelakaan Diri'), note: t('60-second signup', 'Daftar 60 detik') },
    { id: 'gadget', productCode: 'MPAR',       art: 'product-gadget', managedId: 'item_shield', tone: 'plum',   title: t('Gadgets', 'Gadget'),          note: t('Devices & valuables', 'Gawai & barang berharga') },
  ];

  const features: Array<{ id: string; label: string; icon: AgIconName; tone: AgTone }> = [
    { id: 'policy',       label: t('Policies', 'Polis'),          icon: 'policy',       tone: 'forest' },
    { id: 'clients',      label: t('Clients', 'Klien'),           icon: 'clients',      tone: 'jade' },
    { id: 'claims',       label: t('Claims', 'Klaim'),            icon: 'claims',       tone: 'clay' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),   icon: 'renewals',     tone: 'sun' },
    { id: 'network',      label: t('Network', 'Jaringan'),        icon: 'network',      tone: 'leaf' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), icon: 'endorsements', tone: 'plum' },
    { id: 'wallet',       label: t('Withdraw', 'Tarik dana'),     icon: 'withdraw',     tone: 'forest' },
    { id: 'quotes',       label: t('Quote', 'Penawaran'),         icon: 'quote',        tone: 'jade' },
  ];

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
    <div className="space-y-6 pb-6 pt-1">
      {/* ── Kartu angka: saldo dompet + komisi bulan ini ─────────────────── */}
      <div className="ag-rise px-4">
        <div className="ag-hero p-5">
          {/* Foto hero tinggal DI DALAM kartu (.ag-hero: relative + isolation +
              overflow hidden). Dulu ada di pembungkus tanpa posisi, sehingga
              menempel ke layar penuh di belakang konten. */}
          <img
            src="/art/heroes/agent-hero.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 -z-10 h-full w-full object-cover object-right opacity-90 dark:opacity-35"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/92 to-white/20 dark:from-neutral-900 dark:via-neutral-900/90 dark:to-neutral-900/35"
          />
          <span aria-hidden="true" className="ag-hero__deco" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="ag-eyebrow">{t('Wallet balance', 'Saldo dompet')}</p>
                <button
                  type="button"
                  onClick={toggleHideBalance}
                  aria-label={hideBalance ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
                  aria-pressed={hideBalance}
                  className="ag-press grid h-7 w-7 place-items-center rounded-full"
                  style={{ color: 'var(--spc-text-2)' }}
                >
                  {hideBalance ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>

              <button
                type="button"
                onClick={(e) => { triggerAgRipple(e); onNavigate('wallet'); }}
                aria-label={t('Open wallet', 'Buka dompet')}
                className="ag-press mt-1 flex items-center gap-1 rounded-xl text-left"
              >
                <span className="ag-display" style={{ color: 'var(--spc-text)' }}>
                  {walletBalance === null
                    ? '—'
                    : hideBalance
                      ? 'Rp •••••••'
                      : <AgAmount value={walletBalance} size="xl" />}
                </span>
                <AgIcon name="chevron" size={18} strokeWidth={2} style={{ color: 'var(--spc-text-3)' }} />
              </button>

              <p className="mt-2 text-[0.8125rem] leading-snug" style={{ color: 'var(--spc-text-2)' }}>
                {t('Commission this month', 'Komisi bulan ini')}{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('commission')}
                  className="ag-num font-semibold underline-offset-2 hover:underline"
                  style={{ color: 'var(--spc-text)' }}
                >
                  {hideBalance ? '••••' : formatIDRCompact(monthCommission, lang)}
                </button>
                <span className="ag-num"> · {stats.policiesCount ?? 0} {t('policies', 'polis')} · {stats.clientsCount ?? 0} {t('clients', 'klien')}</span>
              </p>

              <div className="mt-3 flex items-center gap-1.5">
                <AgChip tone="mute" icon="check">{t('Active partner', 'Mitra aktif')} · {agent?.agent_code ?? 'SP-AGT'}</AgChip>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={(e) => { triggerAgRipple(e); onNavigate('quotes:buy'); }}
              className="ag-hero__pill-cta ag-press ag-ripple"
              style={{ ['--ag-ripple-color' as string]: 'rgba(255, 255, 255, 0.28)' }}
            >
              <span>{t('Sell a policy', 'Jual polis')}</span>
              <ArrowRight size={16} />
            </button>
            <AgButton variant="glass" icon="withdraw" onClick={() => onNavigate('wallet')}>
              {t('Withdraw', 'Tarik dana')}
            </AgButton>
          </div>
        </div>
      </div>

      {/* ── Perlu ditindak hari ini ──────────────────────────────────────── */}
      {(savedDraftProduct || pendingCommissionCount > 0) && (
        <AgSection title={t('Needs your attention', 'Perlu ditindak hari ini')} index={2}>
          <div className="px-4">
            <AgGlass strong className="overflow-hidden">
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
                  subtitle={t('Remind the client to pay so it is credited.', 'Ingatkan klien membayar agar komisi masuk dompet.')}
                  onClick={() => onNavigate('commission')}
                />
              )}
            </AgGlass>
          </div>
        </AgSection>
      )}

      {/* ── Jual sekarang: rel produk ─────────────────────────────────────── */}
      <AgSection title={t('Sell now', 'Jual sekarang')} action={{ label: t('All products', 'Semua produk'), onClick: () => onNavigate('quotes') }} index={3}>
        <div className="flex gap-3 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ scrollSnapType: 'x proximity', scrollPaddingInline: '1rem' }}>
          {products.map(p => (
            <button
              key={p.id}
              type="button"
              data-tone={p.tone}
              onClick={(e) => {
                triggerAgRipple(e);
                const target = p.productCode === 'CAR' || p.productCode === 'MOTORCYCLE'
                  ? `quotes:buy:${p.productCode}`
                  : `quotes:${p.productCode}`;
                onNavigate(target);
              }}
              aria-label={`${p.productCode === 'CAR' || p.productCode === 'MOTORCYCLE' ? t('Buy policy for', 'Beli polis') : t('Create a quote for', 'Buat penawaran')} ${p.title}`}
              className="ag-prod ag-press ag-ripple"
            >
              <AgArt name={p.art} width={76} managedId={p.managedId} className="ag-prod__art" />
              <span className="ag-prod__title">{p.title}</span>
              <span className="ag-prod__note">{p.note}</span>
              {ownRateByProduct[p.productCode] !== undefined && (
                <AgChip tone="spark" className="mt-2">{t('Your avg', 'Rata-rata Anda')} {ownRateByProduct[p.productCode]}%</AgChip>
              )}
            </button>
          ))}
        </div>
      </AgSection>

      {/* ── Pasang Apps Mitra (hanya ponsel, hilang setelah terpasang) ───── */}
      <AgentInstallCard userId={agentId} lang={lang} />

      {/* ── Perpanjangan ─────────────────────────────────────────────────── */}
      <div className="ag-rise" style={{ ['--i' as string]: 3 }}>
        <RenewalAlerts agentId={agentId} lang={lang} onNavigate={onNavigate} />
      </div>

      {/* ── Pintasan bundar ───────────────────────────────────────────────── */}
      <div className="ag-rise grid grid-cols-4 gap-2 px-4" style={{ ['--i' as string]: 1 }}>
        {shortcuts.map(s => (
          <button
            key={s.id}
            type="button"
            onClick={(e) => { triggerAgRipple(e); onNavigate(s.target); }}
            className="ag-press flex flex-col items-center gap-2 rounded-2xl py-1"
          >
            <AgTile icon={s.icon} size={56} iconSize={24} managedId={s.managedId} tone={s.tone} solid />
            <span className="w-full truncate text-center text-xs font-semibold" style={{ color: 'var(--spc-text)' }}>{s.label}</span>
          </button>
        ))}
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
              {t('Commission lands in your wallet once the client pays', 'Komisi masuk dompet setelah klien membayar')}
            </span>
            <span className="mt-2 inline-flex items-center gap-1 text-[0.8125rem] font-semibold" style={{ color: 'var(--agt-sun-ink)' }}>
              {t('See the 4 steps', 'Lihat 4 langkahnya')} <ArrowRight size={14} />
            </span>
          </span>
        </button>
      </div>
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

      {/* ── Fitur mitra ──────────────────────────────────────────────────── */}
      <AgSection title={t('Partner features', 'Fitur mitra')} index={5}>
        <div className="px-4">
          <div className="ag-ovo-grid-card">
            <div className="grid grid-cols-4 gap-x-1 gap-y-4">
              {features.map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={(e) => { triggerAgRipple(e); onNavigate(f.id); }}
                  className="ag-press ag-ripple flex flex-col items-center gap-2 rounded-2xl px-1 py-1"
                >
                  <AgTile icon={f.icon} size={48} iconSize={22} managedId={f.id} tone={f.tone} />
                  <span className="w-full truncate text-center text-xs font-medium" style={{ color: 'var(--spc-text-2)' }}>{f.label}</span>
                </button>
              ))}
            </div>
          </div>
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
  );
};

export default AgentHome;
