import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, ShieldCheck, ShoppingBag, ArrowRight } from 'lucide-react';
import AgentPromoBanner from './AgentPromoBanner';
import { Language } from '../../types';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import RenewalAlerts from './RenewalAlerts';
import { PathyMascot } from '../shared/cards';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import {
  AgGlass, AgSection, AgButton, AgChip, AgTile, AgRow, AgEmpty, AgCountUp, AgIcon,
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

/* ─── Beranda Mitra — AVG-Style Polished White (v2.10) ──────────────────────
 *
 * Bahasa visual terang, bersih, dan terpercaya: kanvas alabaster #F7F9FB,
 * kartu putih murni (#FFFFFF) melayang tipis, cincin status perisai hijau
 * SurePath, tombol pil utama di tengah, dan ubin 2×2 yang ringkas.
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

  const toggleHideBalance = () => {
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

  const heroActions: Array<{ id: string; label: string; icon: AgIconName; managedId: string; target: string }> = [
    { id: 'withdraw',   label: t('Withdraw', 'Tarik dana'), icon: 'withdraw',   managedId: 'withdraw',    target: 'wallet' },
    { id: 'commission', label: t('Commission', 'Komisi'),   icon: 'commission', managedId: 'commission',  target: 'commission' },
    { id: 'rank',       label: t('Ranking', 'Peringkat'),   icon: 'rank',       managedId: 'leaderboard', target: 'leaderboard' },
  ];

  const products: Array<{ id: string; productCode: string; icon: AgIconName; managedId: string; title: string; note: string }> = [
    { id: 'car',    productCode: 'CAR',        icon: 'car',    managedId: 'car_protection',  title: t('Car', 'Mobil'),               note: t('Comprehensive & TLO', 'Comprehensive & TLO') },
    { id: 'motor',  productCode: 'MOTORCYCLE', icon: 'motor',  managedId: 'moto_protection', title: t('Motorcycle', 'Motor'),        note: t('Official OJK rates', 'Tarif resmi OJK') },
    { id: 'travel', productCode: 'TRAVEL',     icon: 'travel', managedId: 'travel_safe',     title: t('Travel', 'Perjalanan'),       note: t('Global medical cover', 'Proteksi medis global') },
    { id: 'pa',     productCode: 'PA',         icon: 'health', managedId: 'personal_safety', title: t('Accident', 'Kecelakaan Diri'), note: t('60-second signup', 'Daftar 60 detik') },
    { id: 'gadget', productCode: 'MPAR',       icon: 'gadget', managedId: 'item_shield',     title: t('Gadgets', 'Gadget'),          note: t('Devices & valuables', 'Gawai & barang berharga') },
  ];

  const features: Array<{ id: string; label: string; icon: AgIconName }> = [
    { id: 'quotes',       label: t('Quote', 'Penawaran'),         icon: 'quote' },
    { id: 'policy',       label: t('Policies', 'Polis'),          icon: 'policy' },
    { id: 'clients',      label: t('Clients', 'Klien'),           icon: 'clients' },
    { id: 'claims',       label: t('Claims', 'Klaim'),            icon: 'claims' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),   icon: 'renewals' },
    { id: 'network',      label: t('Network', 'Jaringan'),        icon: 'network' },
    { id: 'leaderboard',  label: t('Ranking', 'Peringkat'),       icon: 'rank' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), icon: 'endorsements' },
  ];

  const RING = 2 * Math.PI * 26;
  const SHIELD_RING = 2 * Math.PI * 25;
  const shieldProgress = Math.max(0.25, Math.min(1, conversion > 0 ? conversion / 100 : 0.82));

  return (
    <div className="space-y-6 pb-6 pt-3">
      {/* ── AVG-Style Polished White Protection & Earnings Hub ───────────── */}
      <div className="ag-rise px-5">
        <div className="ag-hero p-5">
          <span className="ag-hero__sheen" aria-hidden="true" />

          {/* Status row: crisp green shield status + privacy pill */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
              <span>{t('Active Partner', 'Mitra Aktif')} · {agent?.agent_code ?? 'SP-AGT'}</span>
            </span>
            <button
              type="button"
              onClick={toggleHideBalance}
              aria-label={hideBalance ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
              aria-pressed={hideBalance}
              className="ag-hero__glass ag-press inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              {hideBalance ? <Eye size={13} /> : <EyeOff size={13} />}
              <span>{hideBalance ? t('Show', 'Tampil') : t('Hide', 'Privasi')}</span>
            </button>
          </div>

          {/* Centerpiece: AVG-style circular protection shield ring + wallet balance */}
          <div className="mt-4 flex items-center gap-4">
            <div className="relative grid h-[64px] w-[64px] shrink-0 place-items-center" aria-hidden="true">
              <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90">
                <circle cx="30" cy="30" r="25" fill="none" stroke="rgba(0, 193, 106, 0.14)" strokeWidth="4.5" />
                <circle
                  cx="30" cy="30" r="25" fill="none" stroke="#00c16a" strokeWidth="4.5" strokeLinecap="round"
                  strokeDasharray={SHIELD_RING} strokeDashoffset={SHIELD_RING * (1 - shieldProgress)}
                  style={{ transition: 'stroke-dashoffset 900ms var(--ag-ease)' }}
                />
              </svg>
              <span className="grid h-11 w-11 place-items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck size={22} />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('Wallet balance', 'Saldo dompet komisi')}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                aria-label={t('Open wallet', 'Buka dompet')}
                className="ag-press mt-0.5 flex items-center gap-1.5 text-left"
              >
                <span className="ag-display text-[clamp(1.55rem,7.2vw,2.1rem)] text-slate-900 dark:text-white">
                  {walletBalance === null
                    ? '—'
                    : hideBalance
                      ? 'Rp •••••••'
                      : <AgCountUp value={walletBalance} format={formatIDR} />}
                </span>
                <AgIcon name="chevron" size={16} strokeWidth={2.2} className="text-slate-400" />
              </button>
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {walletBalance === null
                  ? t('Balance not available right now', 'Saldo belum bisa dibaca saat ini')
                  : t('Ready to withdraw anytime', 'Siap ditarik kapan saja')}
              </p>
            </div>
          </div>

          {/* AVG Signature Centered Full-Pill Primary CTA */}
          <button
            type="button"
            onClick={() => onNavigate('quotes:buy')}
            className="ag-hero__pill-cta ag-press mt-4"
          >
            <ShoppingBag size={16} />
            <span>{t('Start Fast Policy Purchase', 'Mulai Beli Polis Cepat')}</span>
            <ArrowRight size={15} />
          </button>

          {/* 3 Clean Light Action Tiles */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {heroActions.map(a => (
              <button
                key={a.id}
                type="button"
                onClick={() => onNavigate(a.target)}
                className="ag-hero__glass ag-press flex flex-col items-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="text-emerald-600 dark:text-emerald-400">
                  <AgIcon name={a.icon} size={20} managedId={a.managedId} />
                </span>
                {a.label}
              </button>
            ))}
          </div>

          {/* Crisp 3-Column KPI Strip */}
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 dark:border-white/10 pt-3.5">
            {[
              { k: t('This month', 'Bulan ini'), v: hideBalance ? '••••' : formatIDRCompact(stats.totalCommissionMonth ?? 0, lang) },
              { k: t('Policies', 'Polis'),       v: String(stats.policiesCount ?? 0) },
              { k: t('Clients', 'Klien'),        v: String(stats.clientsCount ?? 0) },
            ].map(s => (
              <div key={s.k} className="min-w-0">
                <dt className="truncate text-[11px] font-medium text-slate-400">{s.k}</dt>
                <dd className="ag-num mt-0.5 truncate text-[0.9375rem] font-bold text-slate-900 dark:text-white">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {savedDraftProduct && (
        <div className="ag-rise px-5" style={{ ['--i' as string]: 1 }} role="status">
          <AgGlass strong className="flex items-center gap-3 p-3.5">
            <AgTile icon="quote" size={42} managedId="quotes" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold" style={{ color: 'var(--ag-ink)' }}>{t('Continue your saved quote', 'Lanjutkan draf penawaran')}</p>
              <p className="ag-caption mt-0.5">{t('Your progress is saved for this session.', 'Progres tersimpan untuk sesi ini.')}</p>
            </div>
            <AgButton variant="spark" size="sm" onClick={() => onNavigate('quotes')}>{t('Resume', 'Lanjutkan')}</AgButton>
          </AgGlass>
        </div>
      )}

      {/* ── AVG-Style 2×2 Quick Launch Tiles + Product Rail ──────────────── */}
      <AgSection title={t('Sell now', 'Jual sekarang')} action={{ label: t('All products', 'Semua produk'), onClick: () => onNavigate('quotes') }} index={1}>
        <div className="grid grid-cols-2 gap-2.5 px-5 mb-3.5">
          {[
            { id: 'calc',   target: 'quotes:calc',  label: t('OJK Calculator', 'Kalkulator OJK'), sub: t('Instant 1-screen rate', 'Hitung premi 1 layar'), icon: 'calculator' as AgIconName, managedId: 'ojk_rates',     bg: 'bg-emerald-50 dark:bg-emerald-500/15', fg: 'text-emerald-600 dark:text-emerald-400' },
            { id: 'quote',  target: 'quotes:quote', label: t('Quick Quote', 'Penawaran PDF'),     sub: t('3-page PDF & WA', 'PDF 3 hal. & WhatsApp'),    icon: 'quote' as AgIconName,      managedId: 'quotes',        bg: 'bg-sky-50 dark:bg-sky-500/15',         fg: 'text-sky-600 dark:text-sky-400' },
            { id: 'buy',    target: 'quotes:buy',   label: t('Buy Policy', 'Beli Polis'),         sub: t('5-step vehicle-first', '5 langkah cepat'),     icon: 'bag' as AgIconName,        managedId: 'policy_orders', bg: 'bg-teal-50 dark:bg-teal-500/15',       fg: 'text-teal-600 dark:text-teal-400' },
            { id: 'claims', target: 'claims',       label: t('Claims Desk', 'Bantuan Klaim'),     sub: t('AI photo & status', 'Foto AI & pantau klaim'), icon: 'claims' as AgIconName,     managedId: 'claims',        bg: 'bg-amber-50 dark:bg-amber-500/15',     fg: 'text-amber-600 dark:text-amber-400' },
          ].map(tile => (
            <button
              key={tile.id}
              type="button"
              onClick={() => onNavigate(tile.target)}
              className="ag-glass ag-glass--strong ag-glass--press rounded-2xl p-3.5 text-left flex items-start gap-3"
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tile.bg} ${tile.fg}`}>
                <AgIcon name={tile.icon} size={20} managedId={tile.managedId} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{tile.label}</span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{tile.sub}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ scrollSnapType: 'x proximity' }}>
          {products.map(p => (
            <AgGlass
              key={p.id}
              strong
              onClick={() => onNavigate(`quotes:${p.productCode}`)}
              ariaLabel={`${t('Create a quote for', 'Buat penawaran')} ${p.title}`}
              className="!w-[8.5rem] shrink-0 p-3.5"
              style={{ scrollSnapAlign: 'start' }}
            >
              <AgTile icon={p.icon} size={46} managedId={p.managedId} />
              <span className="mt-3 block text-sm font-semibold" style={{ color: 'var(--ag-ink)' }}>{p.title}</span>
              <span className="ag-caption mt-0.5 block leading-snug">{p.note}</span>
            </AgGlass>
          ))}
        </div>
      </AgSection>

      {/* ── Promo ────────────────────────────────────────────────────────── */}
      <div className="ag-rise px-5" style={{ ['--i' as string]: 2 }}>
        <AgentPromoBanner lang={lang} onNavigate={onNavigate} onCta={() => onNavigate('quotes')} />
      </div>

      {/* ── Fitur mitra ──────────────────────────────────────────────────── */}
      <AgSection title={t('Partner features', 'Fitur mitra')} index={3}>
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 px-5">
          {features.map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => onNavigate(f.id)}
              className="ag-press flex flex-col items-center gap-2 rounded-2xl py-1"
            >
              <AgTile icon={f.icon} size={56} iconSize={26} managedId={f.id} />
              <span className="w-full truncate text-center text-[0.6875rem] font-medium" style={{ color: 'var(--ag-ink2)' }}>{f.label}</span>
            </button>
          ))}
        </div>
      </AgSection>

      {/* ── Kinerja ──────────────────────────────────────────────────────── */}
      <AgSection title={t('This month', 'Kinerja bulan ini')} index={4}>
        <div className="px-5">
          <AgGlass className="flex items-center gap-4 p-5">
            <div className="min-w-0 flex-1">
              <p className="ag-caption flex items-center gap-1.5"><AgIcon name="trend" size={14} /> {t('Estimated GWP', 'Estimasi GWP')}</p>
              <p className="ag-display mt-1.5 truncate text-[1.625rem]" style={{ color: 'var(--ag-ink)' }} title={formatIDR(stats.totalCommissionMonth * 8)}>
                {formatIDRCompact(stats.totalCommissionMonth * 8, lang)}
              </p>
              <p className="ag-caption mt-1">{t('from commission earned this month', 'dari komisi bulan ini')}</p>
            </div>
            <div className="relative grid h-[76px] w-[76px] shrink-0 place-items-center" role="img" aria-label={`${t('Conversion', 'Konversi')} ${conversion}%`}>
              <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle cx="32" cy="32" r="26" fill="none" stroke="var(--ag-hairline)" strokeWidth="6" />
                <circle
                  cx="32" cy="32" r="26" fill="none" stroke="var(--ag-green)" strokeWidth="6" strokeLinecap="round"
                  strokeDasharray={RING} strokeDashoffset={RING * (1 - conversion / 100)}
                  style={{ transition: 'stroke-dashoffset 900ms var(--ag-ease)' }}
                />
              </svg>
              <span className="text-center leading-none">
                <span className="ag-num block text-base font-bold" style={{ color: 'var(--ag-ink)' }}>{conversion}%</span>
                <span className="ag-caption mt-0.5 block text-[0.625rem]">{t('conversion', 'konversi')}</span>
              </span>
            </div>
          </AgGlass>
        </div>
      </AgSection>

      {/* ── Pathy ────────────────────────────────────────────────────────── */}
      <div className="ag-rise px-5" style={{ ['--i' as string]: 5 }}>
        <AgGlass className="p-5">
          <div className="flex items-start gap-3.5">
            <span className="ag-tile h-12 w-12 shrink-0">
              {pathyCustomIcon
                ? <img src={pathyCustomIcon} alt="" aria-hidden="true" className="h-8 w-8 object-contain" />
                : <PathyMascot size={30} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold" style={{ color: 'var(--ag-green-ink)' }}>{t("Pathy's tip for today", 'Tip Pathy hari ini')}</p>
              <p className="mt-1 text-[0.9375rem] font-semibold leading-snug" style={{ color: 'var(--ag-ink)' }}>{dailyTip}</p>
            </div>
          </div>
          <div className="ag-divider my-4" />
          <div className="flex items-center justify-between gap-3">
            <p className="ag-caption flex min-w-0 items-center gap-2">
              <AgIcon name="target" size={18} className="shrink-0" style={{ color: 'var(--ag-green-ink)' }} />
              <span className="truncate">{t(`Today's goal: contact ${dailyContactGoal} clients`, `Target hari ini: hubungi ${dailyContactGoal} klien`)}</span>
            </p>
            <AgButton variant="glass" size="sm" icon="chat" onClick={openPathy} ariaLabel={t('Ask Pathy', 'Tanya Pathy')}>
              {t('Ask', 'Tanya')}
            </AgButton>
          </div>
        </AgGlass>
      </div>

      {/* ── Perpanjangan ─────────────────────────────────────────────────── */}
      <div className="ag-rise" style={{ ['--i' as string]: 6 }}>
        <RenewalAlerts agentId={agentId} lang={lang} onNavigate={onNavigate} />
      </div>

      {/* ── Komisi terbaru ───────────────────────────────────────────────── */}
      <AgSection title={t('Recent commissions', 'Komisi terbaru')} action={{ label: t('All', 'Semua'), onClick: () => onNavigate('commission') }} index={7}>
        <div className="px-5">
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
                      <span className="ag-num block text-sm font-bold" style={{ color: 'var(--ag-green-ink)' }}>+{formatIDR(c.amount ?? c.commission_amount ?? 0)}</span>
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
