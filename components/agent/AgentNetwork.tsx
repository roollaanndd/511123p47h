import React, { useState, useEffect } from 'react';
import { Copy, Check, Share2, ChevronDown, ChevronUp, ChevronRight } from 'lucide-react';
import AgIcon from './ui/AgIcon';
import { Language } from '../../types';
import {
  getAgentDownlineTree,
  getOverrideTransactions,
  getAgentOrders,
  getAgentReferralCode,
  type WalletTransaction,
  type SpPolicyOrder,
  type DownlineNode,
  type SpAgentTier,
} from '../../services/supabaseService';
import { jakartaMonthStart } from '../../supabase/functions/_shared/agentFigures';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero } from './AgentArt';
import { AgArt } from './ui/art';
import { AgEmpty, AgGlass, AgLoadError, AgRow, AgScreenSkeleton } from './ui/kit';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import ModuleIcon from '../shared/ModuleIcon';
import QRCode from 'qrcode';

interface Props {
  agentId: string;
  lang: Language;
  agent: any;
}


function getInitials(name: string): string {
  return name.split(' ').map(w => w[0] ?? '').slice(0, 2).join('').toUpperCase();
}

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function TierBadge({ tier, tiers }: { tier?: string | null; tiers: SpAgentTier[] }) {
  const cfg = getTierByCode(tiers, tier);
  if (!cfg || cfg.is_default) return null;
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-2xs font-semibold"
      style={{ background: 'var(--ag-surface2)', color: 'var(--ag-ink2)', border: '1px solid var(--ag-hairline)' }}
    >
      <AgIcon name="medal" size={12} style={{ color: cfg.color }} aria-hidden="true" />
      {cfg.name}
    </span>
  );
}

const AgentNetwork: React.FC<Props> = ({ agentId, lang, agent }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);

  const { tiers } = useTierDefinitions();
  const agentTierCode = agent?.tier as string | undefined;
  const tierCfg = getTierByCode(tiers, agentTierCode) ?? tiers.find(x => x.is_default) ?? null;
  const isDefaultTier = !tierCfg || tierCfg.is_default;

  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [downlines, setDownlines] = useState<DownlineNode[]>([]);
  const [overrideTxns, setOverrideTxns] = useState<WalletTransaction[]>([]);
  const [allOrders, setAllOrders] = useState<SpPolicyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!agentId) return;
    setLoading(true);
    // Kode dan jaringan dibaca terpisah: kalau daftar jaringan gagal, kode
    // referral tetap bisa dibagikan.
    // v2.8.9 — kode yang dibagikan HARUS sama dengan yang dicocokkan server.
    // Salinan sesi (nodeId) bisa berbeda dari sp_users: fallback lokal yang
    // difabrikasi saat profil belum memuat agent_code, atau kode yang
    // diganti admin di sisi server. Jadi kode dibaca dulu dari database
    // (referral_code kanonik, dibackfill migration v2.8.9), fallback ke
    // agent_code sesi hanya kalau DB gagal dijangkau.
    const code = getAgentReferralCode(agentId).catch(() => null)
      .then(fromDb => setReferralCode(fromDb ?? agent?.agent_code ?? null));
    const tree = Promise.all([
      getAgentDownlineTree(agentId, true),
      getOverrideTransactions(agentId, true),
    ]).then(([dl, txns]) => {
      setDownlines(dl);
      setOverrideTxns(txns);
      setLoadError(false);
    }).catch(() => setLoadError(true));
    Promise.all([code, tree]).finally(() => setLoading(false));
  }, [agentId, agent?.agent_code, reloadTick]);

  // Fetch issued orders (gateway scopes to the caller's own orders — downline
  // order details are private; downline stats come from override transactions)
  useEffect(() => {
    if (downlines.length === 0) return;
    getAgentOrders(agentId).then(setAllOrders);
  }, [downlines, agentId]);

  // v2.50.0: tautan langsung ke Apps Mitra (/agapps), bukan halaman depan
  // situs, supaya calon mitra mendarat di layar daftar Mitra. App.tsx tetap
  // menyimpan ?ref ke SUREPATH_REF dan mengikatnya saat mendaftar.
  const referralLink = referralCode
    ? `https://myinsurepath.com/agapps?ref=${encodeURIComponent(referralCode)}`
    : '';
  const [shareNote, setShareNote] = useState<string | null>(null);

  // Roadmap #6 — the QR a prospect can SCAN off the agent's phone screen.
  // Same canonical link as the WhatsApp share; scan → ?ref= lands on the
  // public site, App.tsx parks it in SUREPATH_REF, RoleSelectionScreen binds
  // it at signup. Generated locally (qrcode pkg), no backend call.
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!referralCode) { setQrDataUrl(null); return; }
    QRCode.toDataURL(referralLink, { width: 512, margin: 2, color: { dark: '#12161C', light: '#FFFFFF' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [referralCode, referralLink]);

  const totalOverride = overrideTxns.reduce((s, tx) => s + tx.amount, 0);
  const l1Count = downlines.length;
  const l2Count = downlines.reduce((s, d) => s + d.l2.length, 0);

  function agentOrders(id: string) {
    return allOrders.filter(o => o.agent_id === id && o.status === 'ISSUED');
  }
  // Bulan terbit menurut WIB, sama dengan Beranda dan dashboard admin.
  const monthStart = jakartaMonthStart().getTime();
  function agentGWPMonth(id: string) {
    return allOrders
      .filter(o => o.agent_id === id && o.status === 'ISSUED' && Date.parse(o.issued_at ?? o.created_at ?? '') >= monthStart)
      .reduce((s, o) => s + (o.total_premium ?? 0), 0);
  }

  function flashNote(msg: string) {
    setShareNote(msg);
    setTimeout(() => setShareNote(null), 3200);
  }

  /** Salin teks; fallback textarea untuk WebView yang menolak Clipboard API. */
  async function copyText(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* jatuh ke fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function copyCode() {
    if (!referralCode) return;
    const ok = await copyText(referralLink);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      flashNote(t('Copy failed. Hold the link above to copy it.', 'Gagal menyalin. Tekan lama tautan di atas untuk menyalin.'));
    }
  }

  async function shareWhatsApp() {
    if (!referralCode) return;
    const text = `Halo! Bergabunglah bersama saya di SurePath Insurance sebagai mitra.\n\nKode referral saya: *${referralCode}*\n\nDaftar di sini: ${referralLink}`;
    // Lembar bagikan bawaan ponsel dulu (WhatsApp, Telegram, dll.).
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Gabung SurePath', text, url: referralLink });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    // Tanpa lembar bagikan: buka WhatsApp lewat tautan biasa. window.open
    // ditolak di WebView aplikasi, jadi pakai navigasi langsung.
    const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;
    // Aplikasi native (Capacitor) menyerahkan tautan luar ke WhatsApp lewat
    // navigasi biasa; di browser buka tab baru tanpa akses ke jendela ini.
    const isNativeApp = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor?.isNativePlatform?.();
    if (isNativeApp) window.location.href = wa;
    else window.open(wa, '_blank', 'noopener,noreferrer');
  }

  // Belum pernah terbaca: angka nol akan menyesatkan.
  const unknown = loadError && downlines.length === 0 && overrideTxns.length === 0;

  if (loading) {
    return (
      <AgScreenSkeleton label={t('Loading your network…', 'Memuat jaringan Anda…')} hero={176} rows={4} />
    );
  }

  return (
    <div className="px-4 pt-4 pb-6 space-y-6 max-w-lg mx-auto font-sora">

      {/* ── Hero banner ─────────────────────────────────────────────────── */}
      <AgentArtKeyframes />
      <AgentHero
        title={t('Partner Network', 'Jaringan Mitra')}
        subtitle={t('Invite new partners and track the override from their sales.', 'Undang mitra baru dan pantau override dari penjualan mereka.')}
        art={<AgArt name="hero-network" width={156} className="ag-herocard__art" />}
        tone="forest"
      />

      {/* ── My Tier Card ─────────────────────────────────────────────────── */}
      {tierCfg && !isDefaultTier ? (
        <AgGlass strong className="p-4">
          <div className="flex items-center gap-3 mb-4">
            <span className="ag-tile h-11 w-11 shrink-0" aria-hidden="true">
              <AgIcon name="medal" size={22} style={{ color: tierCfg.color }} />
            </span>
            <div>
              <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--ag-ink3)' }}>
                {t('Your tier', 'Tier Anda')}
              </p>
              <p className="font-bold text-lg" style={{ color: 'var(--ag-ink)' }}>{tierCfg.name}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: t('Coins', 'Koin'), value: `${(tierCfg.coin_bonus_rate * 100).toFixed(0)}% premi` },
              { label: t('L1 Override', 'Override L1'), value: `${(tierCfg.l1_override_rate * 100).toFixed(0)}%` },
              { label: t('L2 Override', 'Override L2'), value: tierCfg.l2_override_rate > 0 ? `${(tierCfg.l2_override_rate * 100).toFixed(0)}%` : '—' },
            ].map(({ label, value }) => (
              <div
                key={label}
                className="rounded-xl p-2.5 text-left"
                style={{ background: 'var(--ag-surface2)', border: '1px solid var(--ag-hairline)' }}
              >
                <p className="ag-num font-bold text-sm" style={{ color: 'var(--ag-ink)' }}>{value}</p>
                <p className="text-2xs font-semibold mt-0.5" style={{ color: 'var(--ag-ink3)' }}>{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs mt-3 leading-snug" style={{ color: 'var(--ag-ink3)' }}>
            {t(
              'Override is % of downline\'s commission. Coins are a % of premium set by your tier.',
              'Override dihitung dari komisi downline. Koin dihitung dari premi sesuai tier Anda.',
            )}
          </p>
        </AgGlass>
      ) : (
        <AgGlass strong className="p-4 flex items-center gap-3">
          <span className="shrink-0" aria-hidden="true">
            <ModuleIcon id="network" glyph="network" size={40} />
          </span>
          <div>
            <p className="text-sm font-bold" style={{ color: 'var(--ag-ink)' }}>{tierCfg?.name ?? 'Standard'}</p>
            <p className="text-xs" style={{ color: 'var(--ag-ink3)' }}>
              {t(
                `${((tierCfg?.l1_override_rate ?? 0.02) * 100).toFixed(0)}% override on L1 downline commission.`,
                `${((tierCfg?.l1_override_rate ?? 0.02) * 100).toFixed(0)}% override dari komisi downline L1.`,
              )}
            </p>
          </div>
        </AgGlass>
      )}

      {/* ── Referral Code Card ──────────────────────────────────────────── */}
      <div className="ag-dna-vault ag-dna-vault--referral">
        <span className="ag-dna-vault__sheen" aria-hidden />
        <p className="ag-dna-vault__eyebrow mb-1">
          {t('Your referral code', 'Kode referral Anda')}
        </p>
        <div className="ag-num text-3xl font-bold tracking-wide my-3 bg-white/10 rounded-2xl py-3 px-4 text-center">
          {referralCode ?? '—'}
        </div>

        {qrDataUrl && referralCode && (
          <div className="mt-3 flex items-center gap-3 bg-white/5 rounded-2xl p-3">
            <img src={qrDataUrl} alt={t('Referral QR code', 'Kode QR referral')} width={92} height={92}
              className="rounded-xl bg-white p-1.5 shrink-0" draggable={false} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold m-0">
                {t('Scan to register', 'Scan untuk daftar')}
              </p>
              <p className="ag-dna-vault__meta m-0 break-all leading-snug">{referralLink}</p>
              <a href={qrDataUrl} download={`SurePath-QR-${referralCode}.png`}
                className="ag-press inline-flex items-center gap-1.5 mt-2 min-h-[40px] px-3 bg-white/20 hover:bg-white/30 rounded-xl font-semibold text-xs transition">
                {t('Save QR', 'Simpan QR')}
              </a>
            </div>
          </div>
        )}

        <div className="flex gap-2 mt-3">
          <button
            onClick={copyCode}
            disabled={!referralCode}
            className="ag-dna-vault__ghost ag-press flex-1"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? t('Copied', 'Tersalin') : t('Copy link', 'Salin tautan')}
          </button>
          <button
            onClick={shareWhatsApp}
            disabled={!referralCode}
            className="ag-dna-vault__ghost ag-press flex-1"
          >
            <Share2 size={14} />
            {t('Share', 'Bagikan')}
          </button>
        </div>
        {shareNote && (
          <p role="status" className="text-xs font-bold mt-2 m-0 opacity-90">{shareNote}</p>
        )}
        {!referralCode && (
          <p className="text-xs mt-2 m-0 opacity-80">
            {t('Your referral code is not ready yet. Pull to refresh in a moment.', 'Kode referral Anda belum siap. Coba buka ulang layar ini sebentar lagi.')}
          </p>
        )}

        <div className="flex justify-between mt-4 pt-4 border-t border-white/20">
          <div className="text-center">
            <p className="ag-num text-2xl font-bold">{unknown ? '–' : l1Count}</p>
            <p className="ag-dna-vault__label">{t('L1 downlines', 'Downline L1')}</p>
          </div>
          <div className="text-center">
            <p className="ag-num text-2xl font-bold">{unknown ? '–' : l2Count}</p>
            <p className="ag-dna-vault__label">{t('L2 downlines', 'Downline L2')}</p>
          </div>
          <div className="text-center">
            <p className="ag-num text-lg font-bold">{unknown ? '–' : formatIDR(totalOverride)}</p>
            <p className="ag-dna-vault__label">{t('Total override', 'Total override')}</p>
          </div>
        </div>
      </div>

      {loadError && (
        <AgLoadError
          title={t('Your network could not be loaded', 'Jaringan Anda belum bisa dimuat')}
          body={t('Your code above still works. Check your connection, then try again.', 'Kode di atas tetap bisa dibagikan. Periksa koneksi, lalu coba lagi.')}
          retryLabel={t('Try again', 'Coba lagi')}
          onRetry={() => setReloadTick(n => n + 1)}
        />
      )}

      {/* ── Downline Tree (2 levels) ────────────────────────────────────── */}
      {!unknown && <div>
        <h3 className="text-base font-bold mb-3" style={{ color: 'var(--ag-ink)' }}>
          {t('My network', 'Jaringan saya')} ({l1Count + l2Count} {t('agents', 'agen')})
        </h3>

        {downlines.length === 0 ? (
          <AgGlass strong className="overflow-hidden">
            <AgEmpty
              icon="network"
              title={t('No partners in your network yet', 'Belum ada mitra di jaringan Anda')}
              body={t(
                'Partners who register with your link appear here, and you earn an override when their policies are issued.',
                'Mitra yang mendaftar lewat tautan Anda tampil di sini. Anda mendapat override saat polis mereka terbit.',
              )}
              action={referralCode ? { label: t('Share link', 'Bagikan tautan'), onClick: shareWhatsApp } : undefined}
            />
          </AgGlass>
        ) : (
          <div className="ag-stagger space-y-2">
            {downlines.map(dl => {
              const l1Orders  = agentOrders(dl.id);
              const l1GWP     = agentGWPMonth(dl.id);
              const isOpen    = expanded[dl.id] ?? false;
              const dl2Count  = dl.l2.length;

              return (
                <div key={dl.id}>
                  {/* L1 row */}
                  <AgGlass strong className="p-4">
                    <div className="flex items-center gap-3">
                      {/* Avatar */}
                      <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0" style={{ background: 'var(--ag-surface2)', color: 'var(--ag-ink)' }} aria-hidden="true">
                        {getInitials(dl.name)}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-sm text-ds-ink truncate">{dl.name}</p>
                          <TierBadge tier={dl.tier} tiers={tiers} />
                        </div>
                        <p className="text-2xs font-semibold text-ds-ink3">{dl.agent_code ?? '—'}</p>
                        <p className="text-2xs text-ds-ink3">
                          {t('Joined', 'Bergabung')} {fmtDate(dl.created_at)}
                        </p>
                      </div>

                      {/* Stats */}
                      <div className="text-right flex-shrink-0">
                        <p className="text-xs font-bold text-ds-ink">{l1Orders.length} {t('policies', 'polis')}</p>
                        <p className="text-2xs text-ds-ink font-bold ag-num">{formatIDR(l1GWP)}</p>
                        <p className="text-2xs text-ds-ink3">{t('GWP this month', 'GWP bulan ini')}</p>
                      </div>

                      {/* Expand toggle (only if has L2) */}
                      {dl2Count > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpanded(prev => ({ ...prev, [dl.id]: !isOpen }))}
                          aria-expanded={isOpen}
                          aria-label={isOpen
                            ? t(`Hide ${dl.name}'s downlines`, `Tutup downline ${dl.name}`)
                            : t(`Show ${dl.name}'s downlines`, `Lihat downline ${dl.name}`)}
                          className="ag-iconbtn ag-press !w-11 !h-11 shrink-0"
                        >
                          {isOpen
                            ? <ChevronUp size={16} className="text-ds-ink3" aria-hidden="true" />
                            : <ChevronDown size={16} className="text-ds-ink3" aria-hidden="true" />
                          }
                        </button>
                      )}
                    </div>

                    {/* L2 sub-list */}
                    {isOpen && dl.l2.length > 0 && (
                      <div className="mt-3 ml-8 space-y-2 border-l-2 border-dashed border-ds-border pl-3">
                        {dl.l2.map(l2 => {
                          const l2Orders = agentOrders(l2.id);
                          const l2GWP    = agentGWPMonth(l2.id);
                          return (
                            <div key={l2.id} className="flex items-center gap-2">
                              <ChevronRight size={12} className="text-ds-ink3 flex-shrink-0" aria-hidden="true" />
                              <div className="flex-1 flex items-center gap-2.5 bg-ds-card2 rounded-xl p-2.5">
                                <div className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-2xs flex-shrink-0" style={{ background: 'var(--ag-glass-strong)', color: 'var(--ag-ink)' }} aria-hidden="true">
                                  {getInitials(l2.name)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <p className="font-bold text-xs text-ds-ink truncate">{l2.name}</p>
                                    <TierBadge tier={l2.tier} tiers={tiers} />
                                  </div>
                                  <p className="text-2xs text-ds-ink3">{l2.agent_code ?? '—'} · {t('Joined', 'Bergabung')} {fmtDate(l2.created_at)}</p>
                                </div>
                                <div className="text-right flex-shrink-0">
                                  <p className="text-2xs font-bold text-ds-ink">{l2Orders.length} {t('polis', 'polis')}</p>
                                  <p className="text-2xs text-ds-ink font-bold ag-num">{formatIDR(l2GWP)}</p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* L2 count hint */}
                    {dl2Count > 0 && !isOpen && (
                      <p className="mt-2 ml-13 text-2xs text-ds-ink3 pl-1">
                        +{dl2Count} {t('indirect downline', 'downline tidak langsung')}
                      </p>
                    )}
                  </AgGlass>
                </div>
              );
            })}
          </div>
        )}
      </div>}

      {/* ── Override Commission History ─────────────────────────────────── */}
      {(downlines.length > 0 || overrideTxns.length > 0) && <div>
        <h3 className="text-base font-bold mb-3" style={{ color: 'var(--ag-ink)' }}>
          {t('Override commission history', 'Riwayat komisi override')}
        </h3>

        {overrideTxns.length === 0 ? (
          <AgGlass strong>
            <AgEmpty
              icon="commission"
              title={t('No override commissions yet', 'Belum ada komisi override')}
              body={t(
                'Override is credited when a downline\'s policy is issued.',
                'Override masuk saat polis dari downline Anda terbit.',
              )}
            />
          </AgGlass>
        ) : (
          <AgGlass strong className="ag-stagger overflow-hidden">
            {overrideTxns.slice(0, 15).map(tx => (
              <AgRow
                key={tx.id}
                title={tx.description ?? t('Override commission', 'Komisi override')}
                subtitle={fmtDate(tx.created_at)}
                trailing={<span className="ag-num text-sm font-bold shrink-0" style={{ color: 'var(--ag-green-ink)' }}>+{formatIDR(tx.amount)}</span>}
              />
            ))}
          </AgGlass>
        )}
      </div>}

      {/* ── How It Works ────────────────────────────────────────────────── */}
      <AgGlass strong className="overflow-hidden">
        <button
          type="button"
          onClick={() => setHowOpen(!howOpen)}
          aria-expanded={howOpen}
          className="w-full min-h-[52px] flex items-center justify-between px-4 py-3 ag-press"
        >
          <span className="text-base font-bold" style={{ color: 'var(--ag-ink)' }}>
            {t('How override works', 'Cara kerja override')}
          </span>
          {howOpen ? <ChevronUp size={16} className="text-ds-ink3" aria-hidden="true" /> : <ChevronDown size={16} className="text-ds-ink3" aria-hidden="true" />}
        </button>

        {howOpen && (
          <div className="px-4 pb-4 space-y-4 border-t border-ds-border pt-4">
            {/* Tier comparison table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="text-left text-ds-ink3 font-bold pb-2 pr-3">{t('Tier', 'Tier')}</th>
                    <th className="text-center text-ds-ink3 font-bold pb-2 px-2">{t('Coins', 'Koin')}</th>
                    <th className="text-center text-ds-ink3 font-bold pb-2 px-2">{t('L1 Override', 'Override L1')}</th>
                    <th className="text-center text-ds-ink3 font-bold pb-2 px-2">{t('L2 Override', 'Override L2')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ds-border">
                  {/* v2.7.12 — default tier (Standard) tidak masuk tabel
                      perbandingan: ikut aturan ringkasan admin (AdminViews
                      tierCounts), jadi jumlah tier di apps & admin identik. */}
                  {tiers.filter(row => !row.is_default).map(row => (
                    <tr key={row.code}>
                      <td className="py-2 pr-3 font-bold text-ds-ink">
                        <span className="inline-flex items-center gap-1.5">
                          <AgIcon name="medal" size={14} style={{ color: row.color }} aria-hidden="true" />
                          {row.name}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center font-bold text-ds-ink2">{row.coin_bonus_rate > 0 ? `${(row.coin_bonus_rate * 100).toFixed(0)}%` : '—'}</td>
                      <td className="py-2 px-2 text-center font-bold text-ds-ink2">{row.l1_override_rate > 0 ? `${(row.l1_override_rate * 100).toFixed(0)}%` : '—'}</td>
                      <td className="py-2 px-2 text-center font-bold text-ds-ink2">{row.l2_override_rate > 0 ? `${(row.l2_override_rate * 100).toFixed(0)}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-xs text-ds-ink3 space-y-1.5 pt-1">
              <p>• {t('Override is calculated from downline\'s commission amount (not from premium).', 'Override dihitung dari jumlah komisi downline (bukan dari premi).')}</p>
              <p>• {t('Max 2 downline layers. L3 and beyond receive no override.', 'Maksimal 2 lapisan downline. L3 ke bawah tidak mendapat override.')}</p>
              <p>• {t('Coins per sale are a % of premium set by your tier (1 coin = Rp1,000).', 'Koin per penjualan = % dari premi sesuai tier Anda (1 koin = Rp1.000).')}</p>
              <p>• {t('Tiers are assigned by SurePath business managers.', 'Tier ditetapkan oleh manajer bisnis SurePath.')}</p>
            </div>
          </div>
        )}
      </AgGlass>
    </div>
  );
};

export default AgentNetwork;
