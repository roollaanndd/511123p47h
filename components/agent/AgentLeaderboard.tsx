import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { Language } from '../../types';
import { getLeaderboard, getAgentStats, type AgentStats } from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero } from './AgentArt';
import { AgArt } from './ui/art';
import AgIcon from './ui/AgIcon';
import { AgChip, AgCountUp, AgEmpty, AgGlass, AgListSkeleton, AgLoadError, AgSkeleton } from './ui/kit';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import type { SpAgentTier } from '../../services/dbTypes';
import ModuleIcon from '../shared/ModuleIcon';

interface Props {
  agentId: string;
  agentName: string;
  lang: Language;
  agentTier?: string | null;
}

interface LeaderEntry {
  agent_id: string;
  agent_name: string;
  agent_code: string;
  tier: string | null;
  total_commission: number;
}

// Tint helpers — tiers only carry a single brand hex color now, so
// backgrounds/borders are derived with alpha suffixes instead of fixed
// Tailwind classes (which assumed a fixed set of tier names).
const tint = (hex: string, alpha: string) => `${hex}${alpha}`;

const thresholdLabel = (tier: SpAgentTier, lang: Language): string => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const parts: string[] = [];
  if (tier.min_premium_amount) parts.push(`≥ ${formatIDR(tier.min_premium_amount)}`);
  if (tier.min_policies_count) parts.push(`≥ ${tier.min_policies_count} ${t('policies', 'polis')}`);
  return parts.length > 0 ? parts.join(' · ') : t('Starting tier', 'Tier awal');
};

const initials = (name: string) => name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);


// Circular SVG Progress
const CircularProgress: React.FC<{ value: number; size?: number; color?: string }> = ({
  value, size = 110, color = 'var(--spc-accent)',
}) => {
  const strokeWidth = 10;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(Math.max(value, 0), 100) / 100;
  const offset = circ * (1 - pct);
  const cx = size / 2;
  const cy = size / 2;

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={cx} cy={cy} r={r} fill="none" style={{ stroke: 'var(--spc-surface-2)' }}
        strokeWidth={strokeWidth} />
      <circle
        cx={cx} cy={cy} r={r} fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="ag-ring-progress"
        style={{ ['--ring-circ' as string]: circ }}
      />
    </svg>
  );
};

const AgentLeaderboard: React.FC<Props> = ({ agentId, lang, agentTier }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [leaderboard, setLeaderboard] = useState<LeaderEntry[]>([]);
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { tiers } = useTierDefinitions();

  const MONTHLY_TARGET = 10000000;

  const loadData = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [lb, st] = await Promise.all([
        getLeaderboard(true),
        getAgentStats(agentId, true),
      ]);
      setLeaderboard(lb);
      setStats(st);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { loadData(); }, [loadData]);

  const myCommission = stats?.totalCommissionMonth ?? 0;
  // v2.7.12 — tier yang ditampilkan di daftar mengikuti aturan dashboard
  // admin: ringkasan tier tidak memasukkan tier default (Standard = garis
  // dasar tempat semua mitra mulai). Sebelum ini apps memunculkan semua
  // baris aktif — "3 syarat tier di apps vs 2 kartu di admin" (laporan
  // pemilik). Deteksi tier milik mitra tetap memakai daftar penuh.
  const upgradeTiers = tiers.filter(tr => !tr.is_default);
  const myTier = getTierByCode(tiers, agentTier) ?? tiers.find(t2 => t2.is_default) ?? tiers[0] ?? null;
  const nextTier = myTier ? tiers.find(t2 => t2.rank === myTier.rank + 1) ?? null : null;
  const progress = Math.min((myCommission / MONTHLY_TARGET) * 100, 100);

  const myEntry = leaderboard.find(e => e.agent_id === agentId);
  const myRank = myEntry ? leaderboard.indexOf(myEntry) + 1 : null;

  const color = myTier?.color ?? '#6b7280';

  return (
    <div className="min-h-screen pb-28">

      {/* Kepala bergambar, hanya saat ada isinya: layar kosong punya gambar sendiri. */}
      {(loading || leaderboard.length > 0) && <div className="px-4 pt-4">
        <AgentArtKeyframes />
        <AgentHero
          title={t('Leaderboard', 'Papan Peringkat')}
          subtitle={t('The 10 partners with the most paid commission this month.', '10 mitra dengan komisi cair terbanyak bulan ini.')}
          art={<AgArt name="hero-rank" width={152} className="ag-herocard__art" />}
          tone="night"
        >
          <button
            type="button"
            onClick={loadData}
            className="ag-btn ag-btn--glass ag-btn--sm ag-press ag-ripple mt-3"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
            {t('Refresh', 'Perbarui')}
          </button>
        </AgentHero>
      </div>}

      <div className="px-4 pt-5 pb-5 max-w-lg mx-auto space-y-5">

        {loadError && !loading && (
          <AgLoadError
            title={t('Latest figures could not be loaded', 'Angka terbaru belum bisa dimuat')}
            body={t('Check your connection, then try again.', 'Periksa koneksi internet, lalu coba lagi.')}
            retryLabel={t('Try again', 'Coba lagi')}
            onRetry={() => void loadData()}
          />
        )}

        {!loading && !loadError && leaderboard.length === 0 && (
          <div className="ag-glass overflow-hidden">
            <AgEmpty
              scene="peringkat"
              title={t('The top spot is still open', 'Puncak bulan ini masih kosong')}
              body={t(
                'Your name can be first here, once a commission this month is paid out.',
                'Nama Anda bisa jadi yang pertama, begitu ada komisi yang cair bulan ini.',
              )}
            />
          </div>
        )}

        {/* Target bulanan disembunyikan selama angkanya belum terbaca, supaya
            gagal muat tidak terlihat sebagai Rp 0. */}
        {(stats || !loadError) && (
        <AgGlass strong className="p-4">
          <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ag-ink)' }}>
            {t('My monthly target', 'Target bulanan saya')}
          </h2>
          <div className="flex items-center gap-5">
            <div className="relative flex-shrink-0">
              <CircularProgress value={progress} size={110} color={color} />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="ag-num font-bold text-xl leading-none" style={{ color: 'var(--ag-ink)' }}><AgCountUp value={Math.round(progress)} format={n => `${n}%`} /></span>
                <span className="text-2xs font-semibold mt-0.5" style={{ color: 'var(--ag-ink3)' }}>
                  {t('done', 'tercapai')}
                </span>
              </div>
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-xs font-semibold" style={{ color: 'var(--ag-ink3)' }}>{t('Paid commission this month', 'Komisi cair bulan ini')}</p>
                <p className="ag-num font-bold text-xl tracking-tight" style={{ color: 'var(--ag-ink)' }}><AgCountUp value={myCommission} format={formatIDR} /></p>
              </div>
              <div>
                <p className="text-xs font-semibold" style={{ color: 'var(--ag-ink3)' }}>{t('Target', 'Target')}</p>
                <p className="ag-num font-bold text-sm" style={{ color: 'var(--ag-ink2)' }}>{formatIDR(MONTHLY_TARGET)}</p>
              </div>
              {myTier && (
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border"
                  style={{ background: tint(color, '14'), borderColor: tint(color, '33') }}
                >
                  <AgIcon name="medal" size={14} style={{ color }} />
                  <span className="text-xs font-bold" style={{ color }}>
                    {myTier.name}
                  </span>
                </div>
              )}
            </div>
          </div>
        </AgGlass>
        )}

        {/* My Rank Card */}
        {(loading || leaderboard.length > 0) && (
        <AgGlass strong className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold mb-1" style={{ color: 'var(--ag-ink)' }}>
                {t('My rank', 'Peringkat saya')}
              </h2>
              {loading ? (
                <AgSkeleton className="h-10 w-24 rounded-xl" />
              ) : myRank ? (
                <div className="flex items-baseline gap-2">
                  <span className="ag-num font-bold text-[40px] leading-none tracking-tight" style={{ color: 'var(--ag-ink)' }}>#{myRank}</span>
                  <span className="text-sm font-semibold" style={{ color: 'var(--ag-ink3)' }}>{t(`of ${leaderboard.length}`, `dari ${leaderboard.length}`)}</span>
                </div>
              ) : (
                <p className="font-bold text-xl" style={{ color: 'var(--ag-ink)' }}>
                  {t('Not in the top 10 yet', 'Belum masuk 10 besar')}
                </p>
              )}
              <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--ag-ink2)' }}>
                {nextTier
                  ? t(
                      `Next tier: ${nextTier.name} (${thresholdLabel(nextTier, lang)}).`,
                      `Tier berikutnya: ${nextTier.name} (${thresholdLabel(nextTier, lang)}).`,
                    )
                  : myTier ? t('You are in the highest tier.', 'Anda sudah di tier tertinggi.') : ''}
              </p>
            </div>
            <span className="shrink-0" aria-hidden="true">
              <ModuleIcon id="tier_promo" glyph="trophy" size={48} />
            </span>
          </div>
        </AgGlass>
        )}

        {/* Tier legend — dynamic, admin-configured; default tier excluded so
            apps match the admin Agents summary (AdminViews) one-for-one. */}
        {upgradeTiers.length > 0 && (
          <AgGlass strong className="p-4">
            <h2 className="text-base font-bold mb-3" style={{ color: 'var(--ag-ink)' }}>
              {t('Tier requirements', 'Syarat tier')}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {upgradeTiers.map(tierDef => {
                const active = myTier?.code === tierDef.code;
                return (
                  <div
                    key={tierDef.code}
                    className={`rounded-xl px-3 py-2 border transition ${active ? 'ring-2 ring-offset-1' : ''}`}
                    style={{
                      background: tint(tierDef.color, '0d'),
                      borderColor: tint(tierDef.color, '33'),
                      ...(active ? ({ '--tw-ring-color': tierDef.color } as React.CSSProperties) : {}),
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <AgIcon name="medal" size={14} style={{ color: tierDef.color }} />
                      <span className="text-xs font-bold" style={{ color: 'var(--ag-ink)' }}>{tierDef.name}</span>
                      {active && (
                        <span className="ml-auto inline-flex items-center gap-1 text-2xs font-semibold" style={{ color: 'var(--ag-ink2)' }}>
                          <Star size={12} style={{ color: tierDef.color }} fill="currentColor" aria-hidden="true" />
                          {t('Yours', 'Tier Anda')}
                        </span>
                      )}
                    </div>
                    <p className="text-2xs font-semibold mt-0.5" style={{ color: 'var(--ag-ink2)' }}>{thresholdLabel(tierDef, lang)}</p>
                  </div>
                );
              })}
            </div>
          </AgGlass>
        )}

        {/* Top Agents Leaderboard List */}
        {(loading || leaderboard.length > 0) && (
        <AgGlass strong className="overflow-hidden">
          <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold" style={{ color: 'var(--ag-ink)' }}>
              {t('Top 10 partners', '10 mitra teratas')}
            </h2>
            <AgChip tone="mute">{t('This month', 'Bulan ini')}</AgChip>
          </div>

          {loading ? (
            <div className="pb-2"><AgListSkeleton rows={5} label={t('Loading leaderboard', 'Memuat papan peringkat')} /></div>
          ) : (
            <div className="ag-stagger divide-y divide-ds-border">
              {leaderboard.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = entry.agent_id === agentId;
                const entryTier = getTierByCode(tiers, entry.tier);

                return (
                  <div
                    key={entry.agent_id}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                      rank === 1 ? 'bg-ds-navy' : isMe ? 'bg-brand-50 dark:bg-brand-500/15' : 'bg-ds-card'
                    }`}
                  >
                    {/* Rank badge */}
                    <div className={`w-6 flex justify-center text-xs font-bold ${rank === 1 ? 'text-white' : 'text-ds-ink3'}`}>
                      {rank <= 3
                        ? <span className={`ag-medal ag-medal--${rank}`} role="img" aria-label={t(`Rank ${rank}`, `Peringkat ${rank}`)}><AgIcon name="medal" size={20} /></span>
                        : rank}
                    </div>

                    {/* Avatar */}
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                      rank === 1 ? 'bg-white text-slate-900' : 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white'
                    }`}>
                      {initials(entry.agent_name)}
                    </div>

                    {/* Name & code */}
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold truncate ${
                        rank === 1 ? 'text-white' : isMe ? 'text-brand-700 dark:text-brand-300' : 'text-ds-ink'
                      }`}>
                        {entry.agent_name}
                        {isMe && (
                          <span className="ml-1 text-2xs font-bold opacity-70">
                            {t('(You)', '(Anda)')}
                          </span>
                        )}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {entry.agent_code && (
                          <span className={`text-2xs font-bold ${rank === 1 ? 'text-white/50' : 'text-ds-ink3'}`}>{entry.agent_code}</span>
                        )}
                        {entryTier && <span className="inline-flex" title={entryTier.name}><AgIcon name="medal" size={12} style={{ color: entryTier.color }} /></span>}
                      </div>
                    </div>

                    {/* Commission */}
                    <div className="text-right flex-shrink-0">
                      <p className={`text-sm font-bold ag-num ${rank === 1 ? 'text-white' : 'text-ds-ink'}`}>
                        {formatIDR(entry.total_commission)}
                      </p>
                      <p className={`text-2xs font-bold ${rank === 1 ? 'text-white/50' : 'text-ds-ink3'}`}>{t('commission', 'komisi')}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AgGlass>
        )}

        <div className="h-4" />
      </div>
    </div>
  );
};

export default AgentLeaderboard;
