import React, { useState, useEffect } from 'react';
import HeroArt from '../shared/HeroArt';
import { HeartPop, GrowToScreen, originFromElement, AnimatedIcon, type GrowOrigin } from '../ui';
import { Eye, EyeOff, ArrowRight, Wallet, Sparkles } from 'lucide-react';
import AgentPromoBanner from './AgentPromoBanner';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import RenewalAlerts from './RenewalAlerts';
import PathyOrb from '../shared/PathyOrb';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import {
  AgGlass, AgSection, AgButton, AgChip, AgTile, AgRow, AgEmpty, AgCountUp, AgIcon, triggerAgRipple,
  type AgIconName, type AgChipTone,
} from './ui/kit';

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

/* ─── Beranda Mitra — SurePath Clear (design system v3, v2.10.0) ────────────
 *
 * Satu kartu angka (saldo + komisi bulan ini) dengan dua aksi, empat pintasan
 * bundar, kartu Pathy berorb Prism, rel produk, dua ubin kinerja, kisi fitur
 * monokrom, lalu promo, perpanjangan, dan komisi terbaru. Netral dulu: warna
 * hanya untuk status (naik/turun, lunas/menunggu) dan aksen fokus.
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
    TRAVEL: t('Travel', 'Perjalanan'),
    PA: t('Personal Acc.', 'Kecelakaan Diri'),
    MPAR: t('Gadget', 'Gadget'),
  };
  const productIcon: Record<string, AgIconName> = { CAR: 'car', TRAVEL: 'travel', PA: 'health', MPAR: 'gadget' };

  const salesTips = [
    t('Clients who buy Travel insurance are 3× more likely to add a PA policy within 6 months.', 'Klien Travel 3× lebih mungkin menambah polis PA dalam 6 bulan. Follow up sekarang.'),
    t('Follow up with a prospect within 24 hours to increase conversion by 60%.', 'Follow-up dalam 24 jam menaikkan konversi 60%. Hubungi 3 prospek hari ini.'),
    t('Referrals close 4× faster than cold leads. Ask every happy client for one.', 'Referral 4× lebih cepat closing. Minta referensi dari setiap klien yang puas.'),
    t('Cross-selling MPAR to car insurance clients adds avg Rp 90k commission per deal.', 'Cross-sell MPAR ke klien asuransi mobil menambah komisi rata-rata Rp 90rb per deal.'),
  ];
  const dailyTip = salesTips[new Date().getDate() % salesTips.length];
  const dailyContactGoal = 3;

  const openPathy = () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT));

  const shortcuts: Array<{ id: string; label: string; icon: AgIconName; managedId: string; target: string }> = [
    { id: 'calc',       label: t('OJK calculator', 'Kalkulator'), icon: 'calculator', managedId: 'ojk_rates',   target: 'quotes:calc' },
    { id: 'quote',      label: t('PDF quote', 'Kutipan PDF'),     icon: 'quote',      managedId: 'quotes',      target: 'quotes:quote' },
    { id: 'commission', label: t('Commission', 'Komisi'),         icon: 'commission', managedId: 'commission',  target: 'commission' },
    { id: 'rank',       label: t('Ranking', 'Peringkat'),         icon: 'rank',       managedId: 'leaderboard', target: 'leaderboard' },
  ];

  const products: Array<{ id: string; productCode: string; icon: AgIconName; managedId: string; title: string; note: string }> = [
    { id: 'car',    productCode: 'CAR',        icon: 'car',    managedId: 'car_protection',  title: t('Car', 'Mobil'),               note: t('Comprehensive & TLO', 'Comprehensive & TLO') },
    { id: 'motor',  productCode: 'MOTORCYCLE', icon: 'motor',  managedId: 'moto_protection', title: t('Motorcycle', 'Motor'),        note: t('Official OJK rates', 'Tarif resmi OJK') },
    { id: 'travel', productCode: 'TRAVEL',     icon: 'travel', managedId: 'travel_safe',     title: t('Travel', 'Perjalanan'),       note: t('Global medical cover', 'Proteksi medis global') },
    { id: 'pa',     productCode: 'PA',         icon: 'health', managedId: 'personal_safety', title: t('Accident', 'Kecelakaan Diri'), note: t('60-second signup', 'Daftar 60 detik') },
    { id: 'gadget', productCode: 'MPAR',       icon: 'gadget', managedId: 'item_shield',     title: t('Gadgets', 'Gadget'),          note: t('Devices & valuables', 'Gawai & barang berharga') },
  ];

  const features: Array<{ id: string; label: string; icon: AgIconName }> = [
    { id: 'policy',       label: t('Policies', 'Polis'),          icon: 'policy' },
    { id: 'clients',      label: t('Clients', 'Klien'),           icon: 'clients' },
    { id: 'claims',       label: t('Claims', 'Klaim'),            icon: 'claims' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),   icon: 'renewals' },
    { id: 'network',      label: t('Network', 'Jaringan'),        icon: 'network' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), icon: 'endorsements' },
    { id: 'wallet',       label: t('Withdraw', 'Tarik dana'),     icon: 'withdraw' },
    { id: 'quotes',       label: t('Quote', 'Penawaran'),         icon: 'quote' },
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

  return (
    <div className="space-y-7 pb-6 pt-2">
      {/* ── Kartu angka: saldo dompet + komisi bulan ini ─────────────────── */}
      <div className="ag-rise px-4">
        <div className="ag-hero p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="ag-eyebrow">{t('Wallet balance', 'Saldo dompet')}</p>
            <button
              type="button"
              onClick={toggleHideBalance}
              aria-label={hideBalance ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
              aria-pressed={hideBalance}
              className="ag-press -mr-1 grid h-9 w-9 place-items-center rounded-full"
              style={{ color: 'var(--spc-text-2)' }}
            >
              {hideBalance ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onNavigate('wallet'); }}
            aria-label={t('Open wallet', 'Buka dompet')}
            className="ag-press mt-1 flex items-center gap-1 rounded-xl text-left"
          >
            <span className="ag-display text-[clamp(2rem,9vw,2.25rem)]" style={{ color: 'var(--spc-text)' }}>
              {walletBalance === null
                ? '—'
                : hideBalance
                  ? 'Rp •••••••'
                  : <AgCountUp value={walletBalance} format={formatIDR} />}
            </span>
            <AgIcon name="chevron" size={18} strokeWidth={2} style={{ color: 'var(--spc-text-3)' }} />
          </button>

          <p className="mt-2 text-[0.8125rem] leading-snug" style={{ color: 'var(--spc-text-2)' }}>
            {t('This month', 'Komisi bulan ini')}{' '}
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

      {/* ── Jual sekarang: rel produk ─────────────────────────────────────── */}
      <AgSection title={t('Sell now', 'Jual sekarang')} action={{ label: t('All products', 'Semua produk'), onClick: () => onNavigate('quotes') }} index={3}>
        <div className="flex gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ scrollSnapType: 'x proximity' }}>
          {products.map(p => (
            <AgGlass
              key={p.id}
              strong
              onClick={() => onNavigate(`quotes:${p.productCode}`)}
              ariaLabel={`${t('Create a quote for', 'Buat penawaran')} ${p.title}`}
              className="!w-[8.5rem] shrink-0 p-3.5"
              style={{ scrollSnapAlign: 'start' }}
            >
              <AgTile icon={p.icon} size={40} iconSize={20} managedId={p.managedId} />
              <span className="mt-3 block text-[0.9375rem] font-semibold" style={{ color: 'var(--spc-text)' }}>{p.title}</span>
              <span className="ag-caption mt-0.5 block leading-snug">{p.note}</span>
              {ownRateByProduct[p.productCode] !== undefined && (
                <AgChip tone="spark" className="mt-2">{t('Your avg', 'Rata-rata Anda')} {ownRateByProduct[p.productCode]}%</AgChip>
              )}
            </AgGlass>
          ))}
        </div>
      </AgSection>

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
            <span className="ag-glass grid h-14 w-14 place-items-center !rounded-full" style={{ color: 'var(--spc-text)' }}>
              <AgIcon name={s.icon} size={22} strokeWidth={1.75} managedId={s.managedId} />
            </span>
            <span className="w-full truncate text-center text-xs font-medium" style={{ color: 'var(--spc-text-2)' }}>{s.label}</span>
          </button>
        ))}
      </div>

      <div className="ag-rise px-4">
        <HeroArt variant="agent" eyebrow={t('Your day', 'Hari ini')} title={t('Sell protection, grow your income', 'Jual perlindungan, tumbuhkan penghasilan')} subtitle={t('Every policy you close pays you commission.', 'Setiap polis yang Anda tutup menambah komisi.')} />
        <button
          type="button"
          onClick={(e) => { setGuideOrigin(originFromElement(e.currentTarget)); setGuideOpen(true); }}
          className="ag-press mt-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold"
          style={{ background: 'var(--spc-surface)', border: '1px solid var(--spc-border-strong)', color: 'var(--spc-text)' }}
        >
          <AnimatedIcon icon={Sparkles} size={14} motionType="wiggle" idle /> {t('How commission works', 'Cara kerja komisi')}
        </button>
      </div>
      <GrowToScreen open={guideOpen} onClose={() => setGuideOpen(false)} origin={guideOrigin} title={t('How commission works', 'Cara kerja komisi')}>
        <ol className="space-y-4 p-5 text-[0.9375rem]" style={{ color: 'var(--spc-text)' }}>
          <li>1. {t('Create a quote and send the payment link to your client.', 'Buat penawaran lalu kirim tautan pembayaran ke klien Anda.')}</li>
          <li>2. {t('Your client pays through Xendit.', 'Klien membayar lewat Xendit.')}</li>
          <li>3. {t('Once payment is confirmed, your commission is credited to your wallet automatically.', 'Setelah pembayaran terkonfirmasi, komisi Anda otomatis masuk ke dompet.')}</li>
          <li className="flex items-start gap-2"><Wallet size={18} className="mt-0.5 shrink-0" /> {t('Withdraw from the wallet. Amounts of Rp 10 million and above need extra approval.', 'Tarik dana dari dompet. Penarikan mulai Rp 10 juta memerlukan persetujuan tambahan.')}</li>
        </ol>
      </GrowToScreen>
      {/* ── Pathy ────────────────────────────────────────────────────────── */}
      <div className="ag-rise px-4" style={{ ['--i' as string]: 2 }}>
        <AgGlass className="p-4" >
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
              {t(`Today's goal: contact ${dailyContactGoal} clients — ask me how`, `Target: hubungi ${dailyContactGoal} klien hari ini — tanya caranya`)}
            </span>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: 'var(--spc-primary)', color: 'var(--spc-on-primary)' }}>
              <ArrowRight size={15} />
            </span>
          </button>
        </AgGlass>
      </div>

      {/* ── Kinerja bulan ini: dua ubin ──────────────────────────────────── */}
      <AgSection title={t('This month', 'Kinerja bulan ini')} index={4}>
        <div className="grid grid-cols-2 gap-2.5 px-4">
          <AgGlass className="p-4">
            <p className="ag-eyebrow">{t('Estimated GWP', 'Estimasi GWP')}</p>
            <p className="ag-display mt-2 truncate text-2xl" style={{ color: 'var(--spc-text)' }} title={formatIDR(monthCommission * 8)}>
              {formatIDRCompact(monthCommission * 8, lang)}
            </p>
            <p className="ag-caption mt-1">{t('from this month’s commission', 'dari komisi bulan ini')}</p>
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
                  <AgTile icon={f.icon} size={44} iconSize={21} managedId={f.id} />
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
                title={t('No commissions yet', 'Belum ada komisi')}
                body={t('Close your first policy to start earning.', 'Tutup polis pertamamu untuk mulai dapat komisi.')}
                action={{ label: t('Create a quote', 'Buat penawaran'), onClick: () => onNavigate('quotes') }}
              />
            ) : (
              recentCommissions.slice(0, 3).map(c => (
                <AgRow
                  key={c.id}
                  icon={productIcon[c.product_type] ?? 'commission'}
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
