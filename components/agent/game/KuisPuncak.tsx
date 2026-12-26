// Layar Kuis Puncak: soal langsung tampil, jawaban benar menaikkan pendaki.
// Aturannya di kuis.ts, soalnya di soalKuis.ts. Tidak ada waktu yang berjalan.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import {
  answerQuestion, applyHelp, CAMPS, CHANCES, nextQuestion, questionOf, remember, stageOf, startClimb, TOP, type Climb, type Help, type Verdict,
} from './kuis';
import { RewardPanel } from './Lencana';
import type { Reward } from './naik';
import { earn, loadQuiz, saveQuiz } from './progress';
import { Art, Line, NewsBar, type LineName } from './shared';

const HELP_BUTTONS: ReadonlyArray<{ id: Help; icon: LineName; label: string; note: string }> = [
  { id: 'buang', icon: 'half', label: 'Buang dua', note: 'Dua jawaban salah dibuang' },
  { id: 'ganti', icon: 'flip', label: 'Ganti soal', note: 'Soal diganti dengan yang setingkat' },
  { id: 'ulang', icon: 'heart', label: 'Boleh salah', note: 'Satu jawaban salah tidak dihitung di soal ini' },
];
/** Punggung bukit dalam persen: langkah 0 di kaki, 12 di puncak. */
const ridge = (i: number): [number, number] => {
  const t = i / TOP;
  return [10 + 78 * t, 88 - 56 * t - 5 * Math.sin(3 * Math.PI * t)];
};
const HILL = `M0 100 L0 ${ridge(0)[1] + 1} ${Array.from({ length: 49 }, (_, i) => ridge(i / 4).map(n => n.toFixed(1)).join(' ')).map(p => `L${p}`).join(' ')} L100 ${ridge(TOP)[1] + 5} L100 100 Z`;
const LETTERS = ['A', 'B', 'C', 'D'];
const id = (n: number) => n.toLocaleString('id-ID');

const KuisPuncak: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const saved = useRef(loadQuiz(agentId));
  const [best, setBest] = useState(saved.current.best);
  const [climb, setClimb] = useState<Climb>(() => startClimb(saved.current.seen));
  /** Jawaban yang baru ditekan, selama hasilnya ditampilkan. */
  const [shown, setShown] = useState<{ option: number; verdict: Verdict; from: Climb } | null>(null);
  const [done, setDone] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const question = questionOf(shown?.from ?? climb);
  const view = shown?.from ?? climb;
  const stage = stageOf(climb);

  useHeroStage('siang');
  useFocusBar({ title: 'Kuis Puncak', eyebrow: `Soal ${Math.min(view.step + 1, TOP)} dari ${TOP}`, hero: true, onBack: onExit });

  const keepSeen = useCallback((next: Climb) => {
    saved.current = { ...saved.current, seen: remember(saved.current.seen, next.id) };
    saveQuiz(agentId, saved.current);
  }, [agentId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { keepSeen(climb); }, []);

  const choose = (option: number) => {
    if (shown || stage !== 'ask') return;
    const result = answerQuestion(climb, option);
    if (!result) return;
    if (result.verdict === 'right') haptic.success(); else haptic.error();
    if (result.verdict === 'spared') { setClimb(result.climb); return; }
    setShown({ option, verdict: result.verdict, from: climb });
    setClimb(result.climb);
  };
  // Jawabannya terlihat sebentar, lalu soal berikutnya datang sendiri.
  useEffect(() => {
    if (!shown) return undefined;
    const timer = window.setTimeout(() => {
      setShown(null);
      if (stageOf(climb) === 'ask') { const next = nextQuestion(climb, saved.current.seen); setClimb(next); keepSeen(next); return; }
      if (climb.score > saved.current.best) { saved.current = { ...saved.current, best: climb.score }; saveQuiz(agentId, saved.current); setBest(climb.score); }
      setReward(earn(agentId, { game: 'kuis', right: climb.right, top: stageOf(climb) === 'top', chances: climb.chances }));
      setDone(true);
    }, shown.verdict === 'right' ? 1000 : 2200);
    return () => window.clearTimeout(timer);
  }, [shown, climb, agentId, keepSeen]);

  const help = (h: Help) => {
    if (shown || stage !== 'ask' || climb.used.includes(h)) return;
    haptic.tap();
    const next = applyHelp(climb, h, saved.current.seen);
    setClimb(next);
    if (next.id !== climb.id) keepSeen(next);
  };
  const again = () => { const next = startClimb(saved.current.seen); setClimb(next); keepSeen(next); setShown(null); setDone(false); };

  const [hx, hy] = ridge(climb.step);
  const [fx, fy] = ridge(TOP);
  const newBest = done && climb.score > 0 && climb.score === best;

  return (
    <section className="agg agm agr agr-kuis" aria-label="Kuis Puncak">
      <div className="agr-kuis__scene">
        <div className="agm-hills" aria-hidden="true"><span className="agm-orb" /><i /><i /></div>
        <div className="agr-kuis__stats">
          <span role="img" aria-label={`Sisa ${climb.chances} kesempatan`}>{Array.from({ length: CHANCES }, (_, i) => <b key={i} data-lost={i >= climb.chances || undefined}><Line name="heart" size={20} /></b>)}</span>
          <strong aria-label={`Skor ${climb.score}`}>{id(climb.score)}</strong>
        </div>
        <div className="agr-kuis__hill" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={HILL} /></svg>
          {Array.from({ length: TOP }, (_, i) => { const [x, y] = ridge(i); return <i key={i} data-passed={i < climb.step || undefined} style={{ left: `${x}%`, top: `${y}%` }} />; })}
          {CAMPS.map(c => { const [x, y] = ridge(c); return <Art key={c} name="beda-tenda" width={188} height={146} className="agr-kuis__camp" style={{ left: `${x}%`, top: `${y}%` }} />; })}
          <Art name="beda-bendera" width={113} height={187} className="agr-kuis__flag" style={{ left: `${fx}%`, top: `${fy}%` }} />
          <span className="agr-kuis__hiker" data-mood={shown?.verdict} style={{ left: `${hx}%`, top: `${hy}%` }}><Art name="beda-pendaki" width={101} height={183} /></span>
        </div>
      </div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />

      <div className="agr-kuis__desk">
        <div key={question.id} className="agr-kuis__ask">
          <span>{question.topic}</span>
          <h2 aria-live="polite">{question.ask}</h2>
        </div>
        <div className="agr-kuis__answers">
          {view.order.map((option, i) => {
            const gone = view.gone.includes(option);
            const mark = !shown ? undefined : option === 0 ? 'right' : option === shown.option ? 'wrong' : 'rest';
            return (
              <button key={`${question.id}-${option}`} type="button" className="ag-press" disabled={gone || stage !== 'ask' || shown !== null} data-gone={gone || undefined} data-mark={mark} onClick={() => choose(option)}>
                <i aria-hidden="true">{LETTERS[i]}</i><span>{question.options[option]}</span>
              </button>
            );
          })}
        </div>
        <p className="agr-kuis__line" role="status">
          {shown?.verdict === 'right' ? 'Benar, naik satu langkah'
            : shown ? (climb.chances > 0 ? (climb.step > 0 ? 'Belum tepat, turun ke tenda' : 'Belum tepat, mulai lagi dari bawah') : 'Belum tepat, kesempatannya habis')
              : climb.safe ? 'Boleh salah sekali di soal ini'
                : climb.gone.length === 1 ? 'Belum tepat, coba sekali lagi'
                  : climb.right === 0 && climb.chances === CHANCES ? 'Jawab benar untuk naik sampai ke bendera' : 'Bantuan, masing-masing sekali'}
        </p>
        <div className="agr-kuis__helps">
          {HELP_BUTTONS.map(h => (
            <button key={h.id} type="button" className="ag-press" disabled={climb.used.includes(h.id) || shown !== null || stage !== 'ask'} aria-label={`${h.label}. ${h.note}`} data-on={(h.id === 'ulang' && climb.safe) || undefined} onClick={() => help(h.id)}>
              <Line name={h.icon} size={22} />{h.label}
            </button>
          ))}
        </div>
      </div>

      <AgBottomSheet open={done} onClose={again} title={stage === 'top' ? 'Anda sampai di puncak!' : 'Pendakian selesai'}>
        <div className="agr-result">
          <strong>{id(climb.score)}</strong>
          <p>{newBest ? 'Skor terbaik baru!' : best > 0 ? `Skor terbaik Anda ${id(best)}.` : 'Soalnya berganti tiap kali main.'} {climb.right > 0 && `${climb.right} jawaban benar, sampai langkah ke-${climb.highest}.`}</p>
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

export default KuisPuncak;
