// Peringkat (v2.78.0): posisi Anda dan jarak ke posisi berikutnya di langit,
// tiga teratas berdiri di puncak bukit kertas, lalu daftar dan perjalanan tier.
//
// v2.79.0: nama dan pencapaian mitra lain disamarkan (Roland, 25 Des 2026).
// Layar ini hanya menerima posisi dan angka Anda sendiri; sebutan tiap posisi
// adalah nama gunung, bukan nama orang. Aturannya di lib/peringkat.ts dan
// supabase/functions/_shared/agentFigures.ts.
import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { getPartnerBoard, getAgentStats, type AgentStats } from '../../services/supabaseService';
import { formatIDRCompact } from '../../src/i18n';
import { AgAmount, AgEmpty, AgIcon, AgLoadError, AgSkeleton } from './ui/kit';
import BukitHero, { AgHeroStrata, useDayPart } from './ui/BukitHero';
import { climbLine, PLACE_NAMES } from '../../lib/peringkat';
import type { PartnerBoard } from '../../supabase/functions/_shared/agentFigures';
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

const NO_BOARD: PartnerBoard = { size: 0, mine: null };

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

/* Puncak kecil di dalam lingkaran, pengganti inisial nama. */
const Summit: React.FC = () => (
  <svg viewBox="0 0 24 24" className="agb-summit" aria-hidden="true" focusable="false">
    <path d="M2.5 19.5 9 7.6c.5-.9 1.7-.9 2.2 0l2.4 4.4 1-1.7c.5-.8 1.6-.8 2.1 0l4.8 9.2Z" />
    <path className="agb-summit__snow" d="M8 9.5 9 7.6c.5-.9 1.7-.9 2.2 0l1 1.9-1.3 1-1-.9-1 .9Z" />
  </svg>
);

const Podium: React.FC<{ board: PartnerBoard; lang: Language; loading?: boolean }> = ({ board, lang, loading }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  return (
    <div className="agb-podium">
      <Peaks />
      <ol aria-label={t('Top three this month', 'Tiga teratas bulan ini')}>
        {[1, 2, 3].map(place => {
          const isMe = board.mine?.place === place;
          const open = !loading && place > board.size;
          return (
            <li key={place} data-place={place} data-me={isMe || undefined} data-open={open || undefined}>
              <span className="agb-podium__face" aria-hidden="true">
                {loading ? null : open ? '?' : isMe ? <AgIcon name="profile" size={24} strokeWidth={2} managedId={false} /> : <Summit />}
                <span className="agb-podium__no">{place}</span>
              </span>
              {loading ? <AgSkeleton className="agb-skel mt-2 h-3.5 w-16 rounded-full" /> : (
                <span className="agb-podium__name">
                  {open ? t('Still open', 'Masih terbuka') : isMe ? t('You', 'Anda') : PLACE_NAMES[place - 1]}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/* Jalur dari peringkat terbawah ke puncak. Posisinya saja, tanpa siapa dan berapa. */
const TRAIL = { w: 340, h: 148, left: 30, right: 312, low: 112, high: 34 };
const trailPoint = (place: number, size: number) => {
  const k = size > 1 ? (size - place) / (size - 1) : 1;
  return {
    x: TRAIL.left + (TRAIL.right - TRAIL.left) * k,
    y: TRAIL.low - (TRAIL.low - TRAIL.high) * (k * k * 0.45 + k * 0.55) + (place % 2 ? 5 : -5) * Math.sin(k * Math.PI),
  };
};

const Trail: React.FC<{ board: PartnerBoard; lang: Language }> = ({ board, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const places = Array.from({ length: board.size }, (_, i) => board.size - i);
  const points = places.map(place => ({ place, ...trailPoint(place, board.size) }));
  const me = points.find(p => p.place === board.mine?.place) ?? null;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  return (
    <section aria-labelledby="rank-trail">
      <h2 id="rank-trail" className="ag-title mb-3 px-1">{t('The trail to the top', 'Jalur ke puncak')}</h2>
      <div className="agb-trail">
        <svg viewBox={`0 0 ${TRAIL.w} ${TRAIL.h}`} aria-hidden="true" focusable="false">
          <path className="agb-trail__far" d="M0 96C52 78 92 88 138 66s86-30 128-46c30-12 54-12 74-6v134H0Z" />
          <path className="agb-trail__mid" d="M0 122c46-12 88-4 134-24s90-26 134-46c30-13 52-12 72-6v102H0Z" />
          <path className="agb-trail__near" d="M0 140c60-10 118 2 176-14s112-30 164-34v56H0Z" />
          <path className="agb-trail__line" d={line} />
          {points.filter(p => p !== me).map(p => (
            <g key={p.place}>
              <circle className="agb-trail__stop" cx={p.x} cy={p.y} r="10.5" />
              <text className="agb-trail__no" x={p.x} y={p.y + 4}>{p.place}</text>
            </g>
          ))}
          {me && (
            <g>
              <circle className="agb-trail__halo" cx={me.x} cy={me.y} r="20" />
              <circle className="agb-trail__me" cx={me.x} cy={me.y} r="14" />
              <text className="agb-trail__meno" x={me.x} y={me.y + 5}>{me.place}</text>
            </g>
          )}
        </svg>
        <ol className="sr-only">
          {[...places].reverse().map(place => (
            <li key={place}>{`${t('Rank', 'Peringkat')} ${place}: ${place === board.mine?.place ? t('You', 'Anda') : PLACE_NAMES[place - 1]}`}</li>
          ))}
        </ol>
      </div>
    </section>
  );
};

const AgentLeaderboard: React.FC<Props> = ({ agentId, lang, agentTier, notices }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const dayPart = useDayPart();

  const [board, setBoard] = useState<PartnerBoard>(NO_BOARD);
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [lb, st] = await Promise.all([
        getPartnerBoard(agentId, true),
        getAgentStats(agentId, true),
      ]);
      setBoard(lb);
      setStats(st);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { loadData(); }, [loadData]);

  const first = loading && board.size === 0 && !stats;
  const place = board.mine?.place ?? null;
  // Di papan memakai angka papannya, supaya cocok dengan posisinya.
  const mine = board.mine?.amount ?? stats?.totalCommissionMonth ?? 0;
  const targetPct = Math.min(100, Math.floor((mine / MONTHLY_TARGET) * 100));
  // Spasi tetap di dalam nominal, supaya "Rp 10 jt" tidak terbelah di HP kecil.
  const target = formatIDRCompact(MONTHLY_TARGET, lang).replace(/ /g, '\u00A0');
  const hasBoard = first || board.size > 0;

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
              <Podium board={board} lang={lang} loading={first} />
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
              <h2 className="agb-amount" data-size={place ? 'l' : 's'}>
                {place ? `#${place}` : t('Not in the top 10 yet', 'Belum masuk 10 besar')}
              </h2>
              <p className="agb-note agb-rank__gap">{climbLine(board, lang === Language.EN)}</p>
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

        {!loading && !loadError && board.size === 0 && (
          <div className="ag-glass overflow-hidden">
            <AgEmpty
              scene="peringkat"
              title={t('The top spot is still open', 'Puncak bulan ini masih kosong')}
              body={t(
                'You can be the first here, once a commission is paid out this month.',
                'Anda bisa jadi yang pertama, begitu ada komisi yang cair bulan ini.',
              )}
            />
          </div>
        )}

        {/* Tiga ke bawah sudah terlihat di puncak; jalurnya berguna mulai empat. */}
        {!first && board.size > 3 && <Trail board={board} lang={lang} />}

        <TierJourney lang={lang} agentTier={agentTier} />

        {hasBoard && !first && (
          <p className="agb-private">
            <AgIcon name="lock" size={18} strokeWidth={1.9} managedId={false} className="shrink-0" />
            <span>{t(
              'Other partners appear as mountain names, without their earnings. They see you the same way. Counted from commission paid out this month.',
              'Mitra lain tampil sebagai nama gunung, tanpa angkanya. Anda pun tampil begitu di layar mereka. Dihitung dari komisi yang cair bulan ini.',
            )}</span>
          </p>
        )}
      </div>
    </div>
  );
};

export default AgentLeaderboard;
