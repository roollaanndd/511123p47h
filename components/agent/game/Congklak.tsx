// Layar Congklak lawan komputer. Papannya berdiri: sisi Anda di kanan, lumbung
// Anda di bawah. Biji disebar satu per satu searah jarum jam. Aturannya di
// congklakAturan.ts, tokoh lawannya di Tokoh.tsx.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../../src/styles/agent-game-jadul.css';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { chooseHole, canSow, finish, holesOf, isOver, marginOf, newTable, PITS, sow, storeOf, TOTAL, type Side, type Step, type Table } from './congklakAturan';
import { RewardPanel } from './Lencana';
import type { Level } from './link';
import type { Reward } from './naik';
import { earn, loadCongklak, saveCongklak } from './progress';
import { Art, GameHead, Line, NewsBar } from './shared';
import { RIVALS, Shout, Tokoh, useRival } from './Tokoh';

const LEVELS: readonly Level[] = ['santai', 'sedang', 'serius'];
/** Tengah dan jari-jari tiap tempat dalam persen papan (gambar 1000 x 1600). */
const SPOTS: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]> = Array.from({ length: PITS }, (_, p) => {
  if (p === 7) return [50, 90.94, 25, 3.1] as const;
  if (p === 15) return [50, 9.06, 25, 3.1] as const;
  return p < 7 ? [72, 20 + p * 10, 9.6, 1.9] as const : [28, 80 - (p - 8) * 10, 9.6, 1.9] as const;
});
/** Letak biji ke-k dari n di satu tempat: menyebar rata seperti spiral. */
function placeOf(pit: number, k: number, n: number, seed: number): readonly [number, number] {
  const [middle, y, rx, ry] = SPOTS[pit];
  // Bijinya sedikit ke tengah papan, supaya angka di tepi lubangnya terbaca.
  const x = middle === 72 ? 69 : middle === 28 ? 31 : middle;
  const a = k * 2.399 + pit, r = Math.sqrt((k + 0.5) / Math.max(n, 5));
  return [x + Math.cos(a) * r * rx + ((seed * 37) % 10) / 14, y + Math.sin(a) * r * ry + ((seed * 53) % 10) / 24];
}

/** Biji di papan: tempat tiap biji, urut sesuai kapan ia masuk. */
type Seeds = number[][];
function seedsOf(pits: readonly number[]): Seeds {
  let next = 0;
  return pits.map(n => Array.from({ length: n }, () => next++));
}

type Sheet = 'opponent' | 'how' | 'end' | 'result' | null;

const Congklak: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const rival = useRival();
  const [saved, setSaved] = useState(() => loadCongklak(agentId));
  const [table, setTable] = useState<Table>(() => saved.table ?? newTable());
  const [seeds, setSeeds] = useState<Seeds>(() => seedsOf(table.pits));
  /** Biji yang sedang dipegang dan tempat tangannya. */
  const [hand, setHand] = useState<{ at: number; held: number[] }>({ at: 0, held: [] });
  const [walking, setWalking] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(saved.table ? null : 'opponent');
  const [started, setStarted] = useState(saved.table !== null);
  const [result, setResult] = useState<number | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [again, setAgain] = useState(false);
  const [hint, setHint] = useState<number | null>(null);
  const first = useRef<Side>(0);
  const hurry = useRef(false);
  const alive = useRef(true);
  const timer = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; window.clearTimeout(timer.current); }; }, []);

  const foe = RIVALS[saved.level];
  const over = result !== null;
  const myTurn = started && !over && !walking && table.turn === 0;
  useHeroStage('siang');
  useFocusBar({ title: 'Congklak', eyebrow: started ? `Lawan ${foe.name}` : 'Pilih lawan', hero: true, onBack: onExit });

  const keep = useCallback((next: { wins?: number; level?: Level; table: Table | null }) => {
    setSaved(s => { const k = { ...s, ...next }; saveCongklak(agentId, k); return k; });
  }, [agentId]);

  const start = (level: Level) => {
    window.clearTimeout(timer.current);
    const t = newTable(first.current);
    setTable(t); setSeeds(seedsOf(t.pits)); setHand({ at: 0, held: [] }); setWalking(false); setStarted(true); setResult(null); setReward(null); setAgain(false); setHint(null); setSheet(null);
    keep({ level, table: t });
    rival.say(RIVALS[level].hello);
  };

  /** Permainan selesai: sisa biji masuk lumbung pemiliknya. */
  const close = useCallback((t: Table) => {
    const pits = finish(t);
    const margin = marginOf(pits);
    setSeeds(s => s.map((list, p) => (p === 7 ? [...list, ...holesOf(0).flatMap(h => s[h])] : p === 15 ? [...list, ...holesOf(1).flatMap(h => s[h])] : [])));
    setTable({ ...t, pits });
    setResult(margin);
    const won = margin > 0;
    rival.react(won ? 'kalah' : margin < 0 ? 'menang' : 'remis');
    if (won) haptic.success();
    setReward(earn(agentId, { game: 'congklak', result: won ? 'menang' : margin < 0 ? 'kalah' : 'remis', level: saved.level, margin }));
    keep({ wins: saved.wins + (won ? 1 : 0), table: null });
    first.current = first.current === 0 ? 1 : 0;
    window.setTimeout(() => { if (alive.current) setSheet('result'); }, 2300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId, keep, saved.level, saved.wins]);

  /** Menjalankan satu lubang, gerak demi gerak. */
  const run = useCallback((pit: number) => {
    const sown = sow(table, pit);
    if (!sown) return;
    const by = table.turn;
    setWalking(true); setAgain(false); setHint(null);
    hurry.current = false;
    keep({ table: sown.table });
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Salinan kerja: tiap gerak mengubahnya, lalu layar mengikuti.
    const now: Seeds = seeds.map(list => [...list]);
    let held: number[] = [];
    const play = (i: number) => {
      if (!alive.current) return;
      const step: Step | undefined = sown.steps[i];
      if (!step) {
        setWalking(false); setHand(h => ({ ...h, held: [] })); setTable(sown.table); setAgain(sown.again);
        if (by === 1) { if (sown.shot >= 5 || sown.stored >= 8) rival.react('untung'); else if (sown.again && Math.random() < 0.5) rival.react('lagi'); }
        else if (sown.shot >= 5) rival.react('rugi');
        if (sown.shot > 0 || sown.again) haptic.success();
        return;
      }
      if (step.kind === 'ambil') { held = now[step.at]; now[step.at] = []; }
      else if (step.kind === 'isi') { now[step.at].push(held.pop()!); haptic.selection(); }
      else { now[step.store].push(...now[step.at], ...now[step.foe]); now[step.at] = []; now[step.foe] = []; }
      setSeeds(now.map(list => [...list]));
      setHand({ at: step.at, held: [...held] });
      const pace = still || hurry.current ? 26 : step.kind === 'ambil' ? 300 : step.kind === 'tembak' ? 620 : i < 14 ? 170 : i < 40 ? 95 : 55;
      timer.current = window.setTimeout(() => play(i + 1), pace);
    };
    play(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, seeds, keep]);

  // Selesai, atau giliran komputer: ia berpikir sebentar lalu jalan.
  const paused = news !== null || sheet !== null;
  useEffect(() => {
    if (!started || over || walking) return undefined;
    if (isOver(table)) { const t = window.setTimeout(() => close(table), 700); return () => window.clearTimeout(t); }
    if (table.turn !== 1 || paused) return undefined;
    const t = window.setTimeout(() => run(chooseHole(table, saved.level)), 1100 + Math.random() * 1300);
    return () => window.clearTimeout(t);
  }, [started, over, walking, table, paused, run, close, saved.level]);

  const tap = (pit: number) => {
    if (walking) { hurry.current = true; return; }
    if (!myTurn || !canSow(table, pit)) return;
    haptic.tap();
    run(pit);
  };
  const askHint = () => { if (!myTurn) return; setHint(chooseHole(table, 'serius')); rival.react('bocoran'); };

  /** Tempat tiap biji di layar. */
  const spots = useMemo(() => {
    const at = new Map<number, { x: number; y: number; held: boolean }>();
    seeds.forEach((list, pit) => list.forEach((seed, k) => { const [x, y] = placeOf(pit, k, list.length, seed); at.set(seed, { x, y, held: false }); }));
    hand.held.forEach((seed, k) => { const [x, y] = SPOTS[hand.at]; at.set(seed, { x: x + Math.cos(k * 2.4) * Math.sqrt(k) * 1.5, y: y - 2.2 + Math.sin(k * 2.4) * Math.sqrt(k) * 0.8, held: true }); });
    return at;
  }, [seeds, hand]);

  const status = over ? 'Permainan selesai' : table.turn === 0 ? (walking ? 'Ketuk papan untuk mempercepat' : again ? 'Masuk lumbung, Anda jalan lagi' : 'Pilih satu lubang di sisi kanan') : 'Menunggu lawan';
  const label = (pit: number) => { const n = seeds[pit].length; return pit === 7 ? `Lumbung Anda, ${n} biji` : pit === 15 ? `Lumbung ${foe.name}, ${n} biji` : pit < 7 ? `Lubang Anda ke-${pit + 1}, ${n} biji` : `Lubang lawan ke-${pit - 7}, ${n} biji`; };

  return (
    <section className="agg agm agj-congklak" aria-label="Congklak">
      <GameHead>
        <div className="agt-seat">
          <button type="button" className="agt-seat__face" aria-label={`Colek ${foe.name}`} onClick={() => rival.react('colek')}>
            <Tokoh who={foe.who} mood={rival.mood ?? (started && !over && table.turn === 1 && !walking ? 'mikir' : 'tenang')} gaze={[hand.held.length > 0 ? (SPOTS[hand.at][0] - 50) / 25 : 0, 0.8]} />
          </button>
          <span className="agt-seat__text">
            <b>{foe.name}</b><small>{started && !over && table.turn === 1 ? (walking ? 'Sedang jalan' : 'Sedang berpikir') : `Tingkat ${saved.level}`}</small>
            {rival.line && <span key={rival.line} className="agt-say" role="status">{rival.line}</span>}
          </span>
          <span className="agj-count" aria-hidden="true"><b>{seeds[15].length}</b><small>biji</small></span>
        </div>
      </GameHead>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />

      <div className="agj-board" role="group" aria-label="Papan congklak" onPointerDown={() => { if (walking) hurry.current = true; }}>
        <Art name="papan-congklak" width={1000} height={1600} />
        {SPOTS.map(([x, y], pit) => (pit === 7 || pit === 15 ? (
          <span key={pit} className="agj-store" role="img" aria-label={label(pit)} style={{ left: `${x}%`, top: `${y}%` }} />
        ) : (
          <button
            key={pit} type="button" className="agj-hole" style={{ left: `${x}%`, top: `${y}%` }} aria-label={label(pit)}
            data-can={(myTurn && canSow(table, pit)) || undefined} data-hint={hint === pit || undefined} data-side={pit < 7 ? 'kanan' : 'kiri'}
            disabled={!walking && !(myTurn && canSow(table, pit))} onClick={() => tap(pit)}
          >
            <b>{seeds[pit].length}</b>
          </button>
        )))}
        {Array.from({ length: TOTAL }, (_, seed) => {
          const s = spots.get(seed);
          if (!s) return null;
          return <span key={seed} className="agj-seed" data-held={s.held || undefined} style={{ left: `${s.x}%`, top: `${s.y}%`, ['--r' as string]: `${(seed * 47) % 180}deg` }} aria-hidden="true"><Art name={`biji-${seed % 4}`} width={72} height={54} /></span>;
        })}
        {rival.shout && <Shout key={rival.shout.key} text={rival.shout.text} />}
      </div>

      <div className="agj-me">
        <span><b>Anda</b><small role="status">{status}</small></span>
        <span className="agj-count"><b>{seeds[storeOf(0)].length}</b><small>biji</small></span>
      </div>
      <div className="agm-tools">
        <button type="button" className="ag-press" onClick={() => setSheet('how')}><Line name="star" />Cara main</button>
        <button type="button" className="ag-press" disabled={!myTurn} data-on={hint !== null || undefined} onClick={askHint}><Line name="hint" />Petunjuk</button>
        <button type="button" className="ag-press" onClick={() => setSheet(over ? 'result' : started ? 'end' : 'opponent')}><Line name="flag" />{over ? 'Hasil' : started ? 'Akhiri' : 'Pilih lawan'}</button>
      </div>

      <AgBottomSheet open={sheet === 'opponent'} onClose={() => { if (started) setSheet(null); else onExit(); }} title="Pilih lawan">
        <div className="agt-pick">
          {LEVELS.map(l => (
            <button key={l} type="button" className="ag-press" onClick={() => start(l)}>
              <Tokoh who={RIVALS[l].who} /><b>{RIVALS[l].name}</b><small>{RIVALS[l].hint}</small>
            </button>
          ))}
        </div>
        <AgButton variant="quiet" className="mt-3 w-full" onClick={() => setSheet('how')}>Belum pernah main? Lihat caranya</AgButton>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'how'} onClose={() => setSheet(started ? null : 'opponent')} title="Cara main Congklak">
        <ol className="agj-how">
          <li><b>Pilih satu lubang Anda.</b> Isinya disebar satu per satu searah jarum jam, termasuk ke lumbung Anda.</li>
          <li><b>Masuk lumbung, jalan lagi.</b> Kalau biji terakhir jatuh di lumbung Anda, giliran tetap milik Anda.</li>
          <li><b>Jatuh di lubang berisi, lanjut.</b> Isinya diambil lalu disebar lagi.</li>
          <li><b>Jatuh di lubang Anda yang kosong, tembak!</b> Biji lawan di seberangnya masuk lumbung Anda.</li>
        </ol>
        <p className="agm-sheet__text mt-3">Lumbung terbanyak yang menang.</p>
        <div className="agm-sheet__actions"><AgButton onClick={() => setSheet(started ? null : 'opponent')}>Mengerti</AgButton></div>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'end'} onClose={() => setSheet(null)} title="Akhiri permainan ini?">
        <p className="agm-sheet__text">Bijinya dikumpulkan dan permainan baru dimulai. Kalau hanya mau berhenti sebentar, keluar saja: papannya tersimpan.</p>
        <div className="agm-sheet__actions">
          <AgButton onClick={() => setSheet(null)}>Lanjut main</AgButton>
          <AgButton variant="spark" onClick={() => { keep({ table: null }); setSheet('opponent'); }}>Mulai baru</AgButton>
        </div>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'result'} onClose={() => setSheet(null)} title={result === null || result === 0 ? 'Seri' : result > 0 ? 'Anda menang' : `${foe.name} menang kali ini`}>
        <div className="agr-result">
          <strong>{table.pits[7]} : {table.pits[15]}</strong>
          <p>{result === 0 ? 'Lumbungnya sama penuh.' : `Selisih ${Math.abs(result ?? 0)} biji.`}{saved.wins > 0 && ` Anda sudah menang ${saved.wins} kali.`}</p>
        </div>
        {reward && <RewardPanel reward={reward} />}
        <div className="agm-sheet__actions">
          <AgButton onClick={() => start(saved.level)}>Main lagi</AgButton>
          <AgButton variant="quiet" onClick={() => setSheet('opponent')}>Ganti lawan</AgButton>
        </div>
      </AgBottomSheet>
    </section>
  );
};

export default Congklak;
