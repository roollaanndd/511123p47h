// Perjalanan tier (v2.78.0): tier sekarang, jarak ke tier berikutnya, dan yang
// bertambah di sana. Satu sumber untuk Peringkat (lengkap) dan Profil (ringkas).
//
// Hanya menampilkan. Angka polis dan premi dari server (get_my_tier_progress),
// syaratnya dari admin (Tier & Promo), dan kenaikannya disahkan tim SurePath.
import React, { useCallback, useEffect, useState } from 'react';
import { Language } from '../../types';
import { getMyTierProgress } from '../../services/supabaseService';
import type { SpAgentTier, TierProgress } from '../../services/dbTypes';
import { useTierDefinitions } from '../../hooks/useTierDefinitions';
import { formatIDRCompact } from '../../src/i18n';
import { tierGains, tierNeeds, tierPath, type TierGain, type TierNeed } from '../../lib/peringkat';
import { AgButton, AgSkeleton } from './ui/kit';
import { AgTierBadge, tierLayers } from './ui/BukitHero';
import AgIcon from './ui/AgIcon';

interface Props {
  lang: Language;
  agentTier?: string | null;
  /** Profil: tanpa daftar semua tier, dengan jalan ke Peringkat. */
  compact?: boolean;
  onOpenAll?: () => void;
}

const Shield: React.FC<{ tier: SpAgentTier | null }> = ({ tier }) => (
  <AgTierBadge layers={tierLayers(tier)} size="s">
    <span className="agb-badge__initials"><AgIcon name="medal" size={17} managedId={false} /></span>
  </AgTierBadge>
);

const TierJourney: React.FC<Props> = ({ lang, agentTier, compact, onOpenAll }) => {
  const en = lang === Language.EN;
  const t = (enText: string, idText: string) => (en ? enText : idText);
  const { tiers, loading: tiersLoading } = useTierDefinitions();
  const [progress, setProgress] = useState<TierProgress | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading');

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      setProgress(await getMyTierProgress(true));
      setPhase('ready');
    } catch {
      setPhase('failed');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const code = agentTier ?? progress?.currentTier?.code;
  const { current, next, ladder } = tierPath(tiers, code);

  if (!current) {
    // Tanpa daftar tier tidak ada yang bisa dijanjikan: jangan tampilkan apa pun.
    return tiersLoading ? <AgSkeleton className="h-[220px] w-full" style={{ borderRadius: 22 }} /> : null;
  }

  const needs = next && progress ? tierNeeds(next, progress) : [];
  const gains = next ? tierGains(current, next) : [];
  const ready = needs.length > 0 && needs.every(n => n.done);
  const amount = (n: TierNeed, value: number) => (n.id === 'premium' ? formatIDRCompact(value, lang) : value.toLocaleString(en ? 'en-GB' : 'id-ID'));
  const needLabel = (n: TierNeed) => (n.id === 'premium' ? t('Premium', 'Premi') : t('Policies issued', 'Polis terbit'));
  const gainLabel = (g: TierGain) => ({
    coin: t('Coins from premium', 'Koin dari premi'),
    l1: t('Commission from partners you invited', 'Komisi dari mitra yang Anda ajak'),
    l2: t('Commission from partners they invited', 'Komisi dari mitra yang mereka ajak'),
  }[g.id]);
  const pct = (v: number) => `${v.toLocaleString(en ? 'en-GB' : 'id-ID')}%`;
  const rule = (tier: SpAgentTier) => {
    const parts = [
      Number(tier.min_policies_count) > 0 && t(`${tier.min_policies_count} policies`, `${tier.min_policies_count} polis`),
      Number(tier.min_premium_amount) > 0 && t(`premium ${formatIDRCompact(Number(tier.min_premium_amount), lang)}`, `premi ${formatIDRCompact(Number(tier.min_premium_amount), lang)}`),
    ].filter(Boolean) as string[];
    return parts.length ? parts.join(t(' and ', ' dan ')) : t('Chosen by the SurePath team', 'Dipilih oleh tim SurePath');
  };

  return (
    <section className="agb-tier" aria-label={t('Partner tier', 'Perjalanan tier')}>
      <div className="agb-tier__head">
        <Shield tier={current} />
        <div className="min-w-0 flex-1">
          <p className="agb-tier__eyebrow">{t('Your tier', 'Tier Anda')}</p>
          <h2 className="agb-tier__name">{current.name}</h2>
        </div>
        {compact && onOpenAll && (
          <button type="button" className="agb-tier__all ag-press" onClick={onOpenAll}>
            {t('Ranking', 'Peringkat')}<AgIcon name="chevron" size={15} strokeWidth={2.2} managedId={false} />
          </button>
        )}
      </div>

      {next ? (
        <div className="agb-tier__next">
          <h3 className="agb-tier__goal">
            {ready
              ? t(`You meet everything for ${next.name}`, `Syarat ${next.name} sudah lengkap`)
              : t(`Towards ${next.name}`, `Menuju ${next.name}`)}
          </h3>

          {phase === 'loading' && !progress && (
            <div role="status" aria-label={t('Loading your progress', 'Memuat kemajuan Anda')} className="grid gap-4 pt-3">
              <AgSkeleton className="h-9 w-full rounded-lg" />
              <AgSkeleton className="h-9 w-full rounded-lg" />
            </div>
          )}

          {phase === 'failed' && (
            <div role="alert" className="agb-tier__off">
              <p>{t('Your progress could not be loaded.', 'Kemajuan Anda belum bisa dimuat.')}</p>
              <AgButton size="sm" variant="glass" onClick={() => void load()}>{t('Try again', 'Coba lagi')}</AgButton>
            </div>
          )}

          {needs.map(n => (
            <div key={n.id} className="agb-need" data-done={n.done || undefined}>
              <p className="agb-need__row">
                <span>{needLabel(n)}</span>
                <b className="ag-num">{t(`${amount(n, n.have)} of ${amount(n, n.need)}`, `${amount(n, n.have)} dari ${amount(n, n.need)}`)}</b>
              </p>
              <span
                className="agb-need__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n.pct}
                aria-label={t(`${needLabel(n)} towards ${next.name}`, `${needLabel(n)} menuju ${next.name}`)}
              >
                <i style={{ transform: `scaleX(${n.pct / 100})` }} />
              </span>
              <p className="agb-need__left">{n.done ? t('Reached', 'Sudah tercapai') : t(`${amount(n, n.left)} to go`, `${amount(n, n.left)} lagi`)}</p>
            </div>
          ))}

          {phase === 'ready' && needs.length === 0 && (
            <p className="agb-tier__hint">{t('This tier is chosen by the SurePath team.', 'Tier ini dipilih oleh tim SurePath.')}</p>
          )}
          {ready && <p className="agb-tier__hint">{t('The SurePath team confirms every move up.', 'Kenaikannya disahkan tim SurePath.')}</p>}

          {gains.length > 0 && (
            <dl className="agb-gain" aria-label={t(`What ${next.name} adds`, `Yang bertambah di ${next.name}`)}>
              {gains.map(g => (
                <div key={g.id}>
                  <dt>{gainLabel(g)}</dt>
                  <dd className="ag-num"><span>{pct(g.from)}</span><AgIcon name="arrow" size={14} managedId={false} /><b>{pct(g.to)}</b></dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : ladder.length > 0 && (
        <p className="agb-tier__hint agb-tier__top">{t('You are at the highest tier.', 'Anda sudah di tier tertinggi.')}</p>
      )}

      {!compact && ladder.length > 1 && (
        <ol className="agb-ladder" aria-label={t('All tiers', 'Semua tier')}>
          {ladder.map(tier => {
            const state = tier.code === current.code ? 'now' : tier.rank < current.rank ? 'done' : 'todo';
            return (
              <li key={tier.code} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
                <Shield tier={tier} />
                <span className="min-w-0 flex-1">
                  <span className="agb-ladder__name">{tier.name}</span>
                  <span className="agb-ladder__rule">{rule(tier)}</span>
                </span>
                {state !== 'todo' && (
                  <span className="agb-ladder__state">{state === 'now' ? t('You', 'Anda') : t('Reached', 'Tercapai')}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

export default TierJourney;
