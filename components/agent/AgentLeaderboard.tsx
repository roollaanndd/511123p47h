// Peringkat (v2.78.0): posisi Anda dan jarak ke posisi berikutnya di langit,
// tiga teratas berdiri di puncak bukit kertas, lalu daftar dan perjalanan tier.
//
// Semua angka dari server: papan bulan ini (get_leaderboard, komisi yang sudah
// cair) dan statistik mitra. Aturannya di lib/peringkat.ts.
import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { getLeaderboard, getAgentStats, type AgentStats } from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import AgIcon from './ui/AgIcon';
import { AgAmount, AgEmpty, AgListSkeleton, AgLoadError, AgSkeleton } from './ui/kit';
import BukitHero, { AgHeroStrata, useDayPart } from './ui/BukitHero';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import { climbOf, type Climb, type LeaderEntry } from '../../lib/peringkat';
import TierJourney from './TierJourney';

interface Props {
  agentId: string;
  agentName: string;
  lang: Language;
  agentTier?: string | null;
  /** Kabar dari portal, tampil di bawah kepala layar. */
  notices?: React.ReactNode;
}

/** Sasaran yang sama untuk semua mitra, seperti di versi sebelumnya. */
const MONTHLY_TARGET = 10_000_000;

const initials = (name: string) => name.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2);

/* Tiga puncak kertas: kiri untuk peringkat 2, tengah 1, kanan 3. */
const Peaks: React.FC = () => (
  <svg className="agb-peaks" viewBox="0 0 390 170" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className="agb-peaks__shade" d="M96 172C116 96 142 5 195 5s79 91 99 167Z" />
    <path className="agb-peaks__one agb-peaks__sheet" d="M98 172C118 98 144 8 195 8s77 90 97 164Z" />
    <path className="agb-peaks__shade" d="M-24 172C-6 104 22 45 66 45s70 62 92 127Z" />
    <path className="agb-peaks__two agb-peaks__sheet" d="M-24 172C-6 107 22 48 66 48s70 61 92 124Z" />
    <path className="agb-peaks__shade" d="M236 172C256 118 282 67 326 67s72 50 92 105Z" />
    <path className="agb-peaks__three agb-peaks__sheet" d="M236 172C256 120 282 70 326 70s72 49 92 102Z" />
  </svg>
);

const Podium: React.FC<{
  rows: LeaderEntry[]; agentId: string; lang: Language; loading?: boolean;
}> = ({ rows, agentId, lang, loading }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  return (
    <div className="agb-podium">
      <Peaks />
      <ol aria-label={t('Top three this month', 'Tiga teratas bulan ini')}>
        {[0, 1, 2].map(i => {
          const row = rows[i];
          const isMe = !!row && row.agent_id === agentId;
          return (
            <li key={i} data-place={i + 1} data-me={isMe || undefined} data-open={(!row && !loading) || undefined}>
              <span className="agb-podium__face" aria-hidden="true">
                {row ? initials(row.agent_name) : loading ? '' : '?'}
                <span className="agb-podium__no">{i + 1}</span>
              </span>
              {loading ? <AgSkeleton className="agb-skel mt-2 h-3.5 w-16 rounded-full" /> : (
                <>
                  <span className="agb-podium__name">{row ? (isMe ? t('You', 'Anda') : row.agent_name) : t('Still open', 'Masih terbuka')}</span>
                  {row && <span className="agb-podium__sum ag-num" title={formatIDR(row.total_commission)}>{formatIDRCompact(row.total_commission, lang)}</span>}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

const AgentLeaderboard: React.FC<Props> = ({ agentId, lang, agentTier, notices }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const dayPart = useDayPart();

  const [leaderboard, setLeaderboard] = useState<LeaderEntry[]>([]);
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { tiers } = useTierDefinitions();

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

  const first = loading && leaderboard.length === 0 && !stats;
  const onBoard = leaderboard.find(e => e.agent_id === agentId);
  // Di papan memakai angka papannya, supaya selisihnya cocok dengan yang terlihat.
  const mine = onBoard?.total_commission ?? stats?.totalCommissionMonth ?? 0;
  const climb: Climb = climbOf(leaderboard, agentId, mine);
  const targetPct = Math.min(100, Math.floor((mine / MONTHLY_TARGET) * 100));
  // Spasi tetap di dalam nominal, supaya "Rp 10 jt" tidak terbelah di HP kecil.
  const target = formatIDRCompact(MONTHLY_TARGET, lang).replace(/ /g, '\u00A0');
  const rest = leaderboard.slice(3);
  const hasBoard = first || leaderboard.length > 0;

  const gapLine = (): string => {
    if (climb.kind === 'lead') {
      return climb.lead === null || climb.lead === 0
        ? t('You lead this month.', 'Anda memimpin bulan ini.')
        : t(`${formatIDR(climb.lead)} ahead of rank 2.`, `Unggul ${formatIDR(climb.lead)} dari peringkat 2.`);
    }
    if (climb.kind === 'chase') {
      return climb.gap === 0
        ? t(`Level with rank ${climb.target}.`, `Angkanya sama dengan peringkat ${climb.target}.`)
        : t(`${formatIDR(climb.gap)} more matches rank ${climb.target}.`, `${formatIDR(climb.gap)} lagi untuk menyamai peringkat ${climb.target}.`);
    }
    return climb.gap === null
      ? t('One paid commission this month puts you on the board.', 'Satu komisi yang cair bulan ini langsung memasukkan nama Anda.')
      : climb.gap === 0
        ? t('Your total already matches rank 10.', 'Angka Anda sudah menyamai peringkat 10.')
        : t(`${formatIDR(climb.gap)} more matches rank 10.`, `${formatIDR(climb.gap)} lagi untuk menyamai peringkat 10.`);
  };

  return (
    <div className="min-h-screen pb-28">
      {hasBoard ? (
        <BukitHero
          part={dayPart}
          edge={1}
          className="agb-hero--wallet agb-hero--rank"
          label={t('Your ranking', 'Peringkat Anda')}
          scene={(
            <>
              <Podium rows={leaderboard} agentId={agentId} lang={lang} loading={first} />
              <AgHeroStrata
                coin={false}
                label={t('This month', 'Bulan ini')}
                items={[{
                  id: 'mine',
                  tone: 3,
                  label: t('Your paid commission this month', 'Komisi cair Anda bulan ini'),
                  hint: first ? '\u00A0' : targetPct >= 100
                    ? t(`${target} target reached`, `Target ${target} tercapai`)
                    : t(`${targetPct}% of the ${target} target`, `${targetPct}% dari target ${target}`),
                  value: first ? <AgSkeleton className="h-4 w-24 rounded-full" /> : <AgAmount value={mine} size="md" showDecimals={false} />,
                }]}
              />
            </>
          )}
        >
          <div className="flex items-center gap-1">
            <p className="agb-eyebrow">{t('Your rank this month', 'Peringkat Anda bulan ini')}</p>
            <button type="button" onClick={() => void loadData()} disabled={loading} aria-label={t('Refresh ranking', 'Perbarui peringkat')} className="agb-eye ag-press">
              <RefreshCw size={16} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
            </button>
          </div>
          {first ? (
            <div role="status" aria-label={t('Loading ranking', 'Memuat peringkat')}>
              <AgSkeleton className="agb-skel mt-2 h-10 w-24 rounded-xl" />
              <AgSkeleton className="agb-skel mt-3 h-4 w-60 rounded-full" />
            </div>
          ) : (
            <>
              <h2 className="agb-amount" data-size={climb.rank ? 'l' : 's'}>
                {climb.rank ? `#${climb.rank}` : t('Not in the top 10 yet', 'Belum masuk 10 besar')}
              </h2>
              <p className="agb-note agb-rank__gap">{gapLine()}</p>
            </>
          )}
        </BukitHero>
      ) : null}

      <div className="agb-wallet" data-plain={!hasBoard || undefined}>
        {notices}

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

        <TierJourney lang={lang} agentTier={agentTier} />

        {first ? (
          <div className="ag-glass"><AgListSkeleton rows={4} label={t('Loading leaderboard', 'Memuat papan peringkat')} /></div>
        ) : rest.length > 0 && (
          <section aria-labelledby="rank-rest">
            <h2 id="rank-rest" className="ag-title mb-3 px-1">{t(`Rank 4 to ${leaderboard.length}`, rest.length === 1 ? 'Peringkat 4' : `Peringkat 4 sampai ${leaderboard.length}`)}</h2>
            <ol className="ag-glass agb-board" start={4}>
              {rest.map((entry, i) => {
                const isMe = entry.agent_id === agentId;
                const tier = getTierByCode(tiers, entry.tier);
                return (
                  <li key={entry.agent_id} data-me={isMe || undefined}>
                    <span className="agb-board__no ag-num">{i + 4}</span>
                    <span className="agb-board__face" aria-hidden="true">{initials(entry.agent_name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="agb-board__name">{isMe ? t('You', 'Anda') : entry.agent_name}</span>
                      <span className="agb-board__meta">
                        {tier && !tier.is_default && <><AgIcon name="medal" size={13} managedId={false} />{tier.name}</>}
                        {(!tier || tier.is_default) && entry.agent_code}
                      </span>
                    </span>
                    <span className="agb-sum">{formatIDR(entry.total_commission)}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {hasBoard && !first && (
          <p className="ag-caption px-1">{t('Counted from commission already paid out this month.', 'Dihitung dari komisi yang sudah cair bulan ini.')}</p>
        )}
      </div>
    </div>
  );
};

export default AgentLeaderboard;
