// Level dan lencana di layar: kartu di daftar game, lembar semua lencana, dan
// panel hasil sesudah bermain. Aturannya di naik.ts.
import React, { useEffect, useState } from 'react';
import '../../../src/styles/agent-game-naik.css';
import { AgBottomSheet } from '../ui/kit';
import { BADGES, rankOf, type BadgeId, type Climbed, type Reward } from './naik';
import { Art } from './shared';

const NAME = new Map(BADGES.map(b => [b.id, b]));
const Bar: React.FC<{ from: number; to: number; label: string }> = ({ from, to, label }) => {
  const [at, setAt] = useState(from);
  useEffect(() => { const t = window.setTimeout(() => setAt(to), 420); return () => window.clearTimeout(t); }, [to]);
  return <span className="agn-bar" role="img" aria-label={label}><i style={{ transform: `scaleX(${Math.max(0.03, at)})` }} /></span>;
};
const Medal: React.FC<{ id: BadgeId; locked?: boolean }> = ({ id, locked }) => <span className="agn-medal" data-locked={locked || undefined}><Art name={`lencana-${id}`} width={240} height={240} /></span>;

/** Hasil sesudah bermain: bintang yang didapat, level, dan lencana baru. */
export const RewardPanel: React.FC<{ reward: Reward }> = ({ reward }) => {
  const { gained, before, after, badges } = reward;
  const up = after.level > before.level;
  if (gained === 0 && badges.length === 0) return null;
  return (
    <div className="agn-reward" data-up={up || undefined}>
      {badges.map((id, i) => (
        <div key={id} className="agn-reward__badge" style={{ ['--i' as string]: i }}>
          <Medal id={id} />
          <span><small>Lencana baru</small><b>{NAME.get(id)?.name}</b></span>
        </div>
      ))}
      <div className="agn-reward__stars">
        <Art name="bintang" width={120} height={120} />
        <span>
          <b>{gained > 0 ? `+${gained} bintang` : 'Bintang tetap'}{up && <em>Naik ke level {after.level}</em>}</b>
          <Bar from={up ? 0 : before.have / before.need} to={after.have / after.need} label={`${after.have} dari ${after.need} bintang`} />
          <small>{after.title}, {after.need - after.have} bintang lagi ke level {after.level + 1}</small>
        </span>
      </div>
    </div>
  );
};

/** Kartu di daftar game: level sekarang dan jalan ke semua lencana. */
export const RankCard: React.FC<{ climbed: Climbed }> = ({ climbed }) => {
  const [open, setOpen] = useState(false);
  const rank = rankOf(climbed.stars);
  const last = climbed.badges.slice(-3).reverse();
  return (
    <>
      <button type="button" className="agn-rank ag-press" onClick={() => setOpen(true)}>
        <span className="agn-rank__level"><Art name="bintang" width={120} height={120} /><b>{rank.level}</b></span>
        <span className="agn-rank__text">
          <b>{rank.title}</b>
          <Bar from={0} to={rank.have / rank.need} label={`${rank.have} dari ${rank.need} bintang`} />
          <small>{rank.need - rank.have} bintang lagi</small>
        </span>
        <span className="agn-rank__medals">
          {last.length > 0
            ? <span>{last.map(id => <Medal key={id} id={id} />)}</span>
            : <span><Medal id="puncak" locked /></span>}
          <small>{climbed.badges.length} dari {BADGES.length} lencana</small>
        </span>
      </button>
      <AgBottomSheet open={open} onClose={() => setOpen(false)} title="Lencana Anda" subtitle={`Level ${rank.level}, ${rank.title}. ${climbed.stars.toLocaleString('id-ID')} bintang terkumpul.`}>
        <ul className="agn-shelf">
          {BADGES.map(b => {
            const got = climbed.badges.includes(b.id);
            return (
              <li key={b.id} data-got={got || undefined}>
                <Medal id={b.id} locked={!got} />
                <b>{b.name}</b>
                <small>{got ? 'Sudah didapat' : b.how}</small>
              </li>
            );
          })}
        </ul>
        <p className="agn-shelf__note">Bintang dan lencana hanya untuk kesenangan: tidak bisa ditukar uang atau koin, dan tersimpan di HP ini saja.</p>
      </AgBottomSheet>
    </>
  );
};
