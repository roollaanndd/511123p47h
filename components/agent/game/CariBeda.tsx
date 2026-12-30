// Layar Cari Beda: dua gambar, lima sampai tujuh perbedaan. Gambarnya disusun
// beda.ts dari benda kertas, jadi tidak pernah sama dan tidak pernah habis. Ketuk di gambar mana pun.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import { PATHY_OPEN_EVENT } from '../../shared/PathyChat';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { drawPicture, HINTS, placesAfter, secondsAt, spotAt, THEMES, type Item, type Picture } from './beda';
import { RewardPanel } from './Lencana';
import type { Reward } from './naik';
import { earn, loadSpot, saveSpot } from './progress';
import { Line, NewsBar } from './shared';

const WRONG_COST = 5;
const TICK = 200;

const Scene: React.FC<Pick<Picture, 'theme' | 'light' | 'mirror'> & { items: readonly Item[] }> = React.memo(({ theme, light, mirror, items }) => (
  <div className="agr-beda__art" data-light={light} aria-hidden="true">
    <span data-mirror={mirror || undefined} style={{ backgroundImage: `url('/art/game/beda-latar-${theme}.webp')` }} />
    {items.map(i => (
      <img
        key={i.key} src={`/art/game/beda-${i.art}.webp`} alt="" draggable={false} decoding="async"
        style={{ left: `${i.x}%`, top: `${i.y}%`, width: `${i.w}%`, aspectRatio: String(i.ratio), transform: `translate(-50%, -100%)${i.flip ? ' scaleX(-1)' : ''}` }}
      />
    ))}
  </div>
));
Scene.displayName = 'Scene';

const CariBeda: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [saved, setSaved] = useState(() => loadSpot(agentId));
  const [round, setRound] = useState(1);
  /** Tempat untuk ronde berikutnya, sudah dikocok. */
  const places = useRef(placesAfter(null));
  const nextPicture = useCallback((n: number, last: Picture['theme'] | null) => {
    if (places.current.length === 0) places.current = placesAfter(last);
    return drawPicture(n, places.current.shift()!);
  }, []);
  const [picture, setPicture] = useState<Picture>(() => nextPicture(1, null));
  /** Yang didapat sekali main ini, dijumlahkan sampai waktunya habis. */
  const [reward, setReward] = useState<Reward | null>(null);
  const [found, setFound] = useState<number[]>([]);
  const [left, setLeft] = useState(secondsAt(1));
  const [hints, setHints] = useState(HINTS);
  const [hinted, setHinted] = useState<number | null>(null);
  const [misses, setMisses] = useState<Array<{ id: number; side: 'top' | 'bottom'; x: number; y: number }>>([]);
  const [stage, setStage] = useState<'play' | 'cleared' | 'over'>('play');
  const [sheet, setSheet] = useState(false);
  const total = secondsAt(round);
  const wanted = picture.spots.length;
  const finished = round - 1;

  useHeroStage('siang');
  useFocusBar({ title: 'Cari Beda', eyebrow: `${THEMES[picture.theme]}, gambar ${round}`, hero: true, onBack: onExit });

  /* Waktu berhenti saat ada kabar pekerjaan, aplikasi ditinggalkan, atau dimainkan tanpa waktu. */
  // Pathy dibuka dari bar atas: waktunya berhenti sampai layar ini disentuh lagi.
  const [away, setAway] = useState(false);
  useEffect(() => {
    const leave = () => setAway(true);
    window.addEventListener(PATHY_OPEN_EVENT, leave);
    return () => window.removeEventListener(PATHY_OPEN_EVENT, leave);
  }, []);
  const running = stage === 'play' && !saved.calm && !news && !away;
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const step = document.hidden ? 0 : Math.min(1, (now - last) / 1000);
      last = now;
      setLeft(s => Math.max(0, s - step));
    }, TICK);
    return () => window.clearInterval(timer);
  }, [running]);

  const finish = useCallback(() => {
    setStage('over');
    haptic.error();
    if (finished > saved.best) { const next = { ...saved, best: finished }; setSaved(next); saveSpot(agentId, next); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, saved, agentId]);
  useEffect(() => { if (stage === 'play' && !saved.calm && left <= 0) finish(); }, [left, stage, saved.calm, finish]);
  // Yang belum ketemu diperlihatkan dulu, baru hasilnya.
  useEffect(() => {
    if (stage !== 'over') return undefined;
    const timer = window.setTimeout(() => setSheet(true), 2400);
    return () => window.clearTimeout(timer);
  }, [stage]);

  const open = useCallback((n: number) => {
    setRound(n); setPicture(p => nextPicture(n, p.theme)); setFound([]); setLeft(secondsAt(n)); setHinted(null); setMisses([]); setStage('play'); setSheet(false);
  }, [nextPicture]);
  useEffect(() => {
    if (stage !== 'cleared') return undefined;
    const timer = window.setTimeout(() => open(round + 1), 1500);
    return () => window.clearTimeout(timer);
  }, [stage, round, open]);
  useEffect(() => {
    if (hinted === null) return undefined;
    const timer = window.setTimeout(() => setHinted(null), 2600);
    return () => window.clearTimeout(timer);
  }, [hinted]);

  const tap = (side: 'top' | 'bottom') => (e: React.PointerEvent<HTMLDivElement>) => {
    if (stage !== 'play') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100, y = ((e.clientY - r.top) / r.height) * 100;
    const spot = spotAt(picture.spots, found, x, y);
    if (spot) {
      haptic.success();
      setHinted(null);
      const next = [...found, spot.key];
      setFound(next);
      if (next.length === wanted) {
        setStage('cleared');
        const got = earn(agentId, { game: 'beda', round });
        setReward(r => (r ? { gained: r.gained + got.gained, before: r.before, after: got.after, badges: [...r.badges, ...got.badges] } : got));
        if (round > saved.best) { const kept = { ...saved, best: round }; setSaved(kept); saveSpot(agentId, kept); }
      }
      return;
    }
    // Mengetuk yang sudah ketemu tidak dihukum.
    if (spotAt(picture.spots, picture.spots.filter(s => !found.includes(s.key)).map(s => s.key), x, y)) return;
    haptic.error();
    const id = Date.now() + Math.random();
    setMisses(m => [...m, { id, side, x, y }]);
    window.setTimeout(() => setMisses(m => m.filter(k => k.id !== id)), 900);
    if (!saved.calm) setLeft(s => Math.max(0, s - WRONG_COST));
  };
  const hint = () => {
    const rest = picture.spots.filter(s => !found.includes(s.key));
    if (hints === 0 || rest.length === 0 || stage !== 'play') return;
    setHints(h => h - 1);
    setHinted(rest[0].key);
  };
  const toggleCalm = () => { const next = { ...saved, calm: !saved.calm }; setSaved(next); saveSpot(agentId, next); setLeft(secondsAt(round)); };
  const again = () => { setHints(HINTS); setReward(null); open(1); };

  const view = (side: 'top' | 'bottom') => (
    <div className="agr-beda__pic" role="img" aria-label={side === 'top' ? 'Gambar atas' : 'Gambar bawah'} onPointerDown={tap(side)}>
      <Scene theme={picture.theme} light={picture.light} mirror={picture.mirror} items={picture[side]} />
      {picture.spots.map(s => {
        const state = found.includes(s.key) ? 'found' : stage === 'over' ? 'missed' : hinted === s.key ? 'hint' : null;
        return state && <span key={s.key} className="agr-beda__ring" data-state={state} style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.rx * 2}%`, height: `${s.ry * 2}%` }} />;
      })}
      {misses.filter(m => m.side === side).map(m => <span key={m.id} className="agr-beda__miss" style={{ left: `${m.x}%`, top: `${m.y}%` }}>{saved.calm ? <Line name="close" size={20} /> : `-${WRONG_COST} detik`}</span>)}
    </div>
  );

  return (
    <section className="agg agm agr agr-beda" aria-label="Cari Beda" onPointerDownCapture={() => setAway(false)} onClickCapture={() => setAway(false)}>
      <div className="agm-hills" aria-hidden="true"><i /><i /></div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agr-beda__status">
        <b>{stage === 'over' ? 'Waktunya habis' : stage === 'cleared' ? 'Semua ketemu!' : `Temukan ${wanted} perbedaan`}</b>
        <span role="img" aria-label={`${found.length} dari ${wanted} ketemu`}>{Array.from({ length: wanted }, (_, i) => <i key={i} data-on={i < found.length || undefined} />)}</span>
        {!saved.calm && <em aria-label={`Sisa waktu ${Math.ceil(left)} detik`} data-low={left <= 10 || undefined}><i style={{ transform: `scaleX(${left / total})` }} /></em>}
      </div>
      <div key={round} className="agr-beda__pair" data-stage={stage}>
        {view('top')}
        {view('bottom')}
      </div>
      <div className="agm-tools agr-tools">
        <button type="button" className="ag-press" disabled={hints === 0 || stage !== 'play'} onClick={hint}><Line name="hint" />Petunjuk ({hints})</button>
        <button type="button" className="ag-press" aria-pressed={saved.calm} data-on={saved.calm || undefined} disabled={stage !== 'play'} onClick={toggleCalm}><Line name="clock" />Tanpa waktu</button>
      </div>

      <AgBottomSheet open={sheet} onClose={again} title="Waktunya habis">
        <div className="agr-result">
          <strong>{finished}</strong>
          <p>gambar selesai. {finished > 0 && finished >= saved.best ? 'Ini yang terbaik sejauh ini.' : `Terbaik Anda ${saved.best} gambar.`}</p>
        </div>
        {reward && <RewardPanel reward={reward} />}
        <div className="agm-sheet__actions">
          <AgButton onClick={again}>Main lagi</AgButton>
          <AgButton variant="quiet" onClick={onExit}>Pilih game lain</AgButton>
        </div>
      </AgBottomSheet>
    </section>
  );
};

export default CariBeda;
