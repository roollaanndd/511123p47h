// Layar Tebak Kata: satu kata tiap hari, lalu latihan tanpa batas. Huruf
// pertamanya sudah terlihat. Aturannya di kata.ts.
import React, { useCallback, useEffect, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { dayNumber, judge, keyMarks, LENGTH, practiceWord, refusal, shareText, TRIES, wordOfDay } from './kata';
import { openWhatsApp } from './link';
import { loadWord, saveWord } from './progress';
import { Line, NewsBar } from './shared';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const MARK_NAMES = { pas: 'tepat', ada: 'ada, tempatnya lain', tidak: 'tidak ada' } as const;

const TebakKata: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [day] = useState(() => dayNumber(Date.now()));
  const [kept, setKept] = useState(() => {
    const p = loadWord(agentId);
    return p.day === day ? p : { ...p, day, guesses: [], hinted: false };
  });
  /** Kata latihan; kosong = kata hari ini. */
  const [practice, setPractice] = useState<{ word: string; guesses: string[]; hinted: boolean } | null>(null);
  const word = practice?.word ?? wordOfDay(day);
  const { guesses, hinted } = practice ?? kept;
  const [typed, setTyped] = useState(word[0]);
  const [note, setNote] = useState('');
  const [shake, setShake] = useState(0);

  const won = guesses[guesses.length - 1] === word;
  const over = won || guesses.length >= TRIES;
  const marks = keyMarks(guesses, word);
  /** Satu huruf bantuan: yang pertama belum ketemu tempatnya. */
  const known = new Set(guesses.flatMap(g => judge(g, word).flatMap((m, i) => (m === 'pas' ? [i] : []))));
  const [hintAt, setHintAt] = useState<number | null>(null);

  useHeroStage('siang');
  useFocusBar({ title: 'Tebak Kata', eyebrow: practice ? 'Latihan' : `Kata hari ke-${day}`, hero: true, onBack: onExit });

  const update = useCallback((next: { guesses: string[]; hinted: boolean }) => {
    if (practice) { setPractice({ ...practice, ...next }); return; }
    const win = next.guesses[next.guesses.length - 1] === word && kept.lastWin !== day;
    const p = { ...kept, ...next, lastWin: win ? day : kept.lastWin, streak: win ? (kept.lastWin === day - 1 ? kept.streak + 1 : 1) : kept.streak };
    setKept(p);
    saveWord(agentId, p);
  }, [practice, kept, word, day, agentId]);

  const press = useCallback((key: string) => {
    if (over) return;
    setNote('');
    if (key === 'HAPUS') { setTyped(t => (t.length > 1 ? t.slice(0, -1) : t)); return; }
    if (key !== 'TEBAK') { setTyped(t => (t.length < LENGTH ? t + key : t)); return; }
    const why = refusal(typed, word, guesses);
    if (why) { setNote(why); setShake(s => s + 1); haptic.error(); return; }
    if (typed === word) haptic.success(); else haptic.tap();
    update({ guesses: [...guesses, typed], hinted });
    setHintAt(null);
    setTyped(word[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, typed, word, guesses, hinted, update]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) press('TEBAK');
      else if (e.key === 'Backspace') press('HAPUS');
      else if (/^[a-z]$/i.test(e.key)) press(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const askHint = () => {
    if (hinted || over) return;
    const at = [1, 2, 3, 4].find(i => !known.has(i));
    if (at === undefined) return;
    setHintAt(at);
    update({ guesses, hinted: true });
  };
  const startPractice = () => { const next = practiceWord(day); setPractice({ word: next, guesses: [], hinted: false }); setTyped(next[0]); setNote(''); setHintAt(null); };

  return (
    <section className="agg agm agr agr-kata" aria-label="Tebak Kata">
      <div className="agm-hills" aria-hidden="true"><i /><i /></div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agr-kata__legend">
        {note ? <b role="alert">{note}</b> : over ? <b>{won ? 'Ketemu!' : `Katanya ${word}`}</b> : guesses.length === 0
          ? <b>Tebak kata 5 huruf, diawali {word[0]}</b>
          : <span><i data-mark="pas" />tepat <i data-mark="ada" />ada, tempatnya lain</span>}
      </div>

      <div className="agr-kata__grid" role="group" aria-label="Tebakan">
        {Array.from({ length: TRIES }, (_, r) => {
          const guess = guesses[r];
          const current = !over && r === guesses.length;
          const result = guess ? judge(guess, word) : null;
          return (
            <div key={current ? `${r}-${shake}` : r} data-current={current || undefined} data-shake={(current && shake > 0 && note !== '') || undefined} data-win={(won && r === guesses.length - 1) || undefined}>
              {Array.from({ length: LENGTH }, (_, i) => {
                const letter = guess ? guess[i] : current ? typed[i] ?? '' : '';
                const ghost = current && !letter && hintAt === i ? word[i] : '';
                return (
                  <span key={i} data-mark={result?.[i]} data-full={letter ? true : undefined} data-ghost={ghost ? true : undefined} style={{ ['--i' as string]: i }} aria-label={result ? `${letter}, ${MARK_NAMES[result[i]]}` : letter || 'kosong'} role="img">
                    {letter || ghost}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>

      {over ? (
        <div className="agr-kata__done">
          <p>{won ? `Tebakan ke-${guesses.length} dari ${TRIES}.` : 'Belum ketemu kali ini.'} {practice ? '' : `${kept.streak > 1 && won ? `${kept.streak} hari beruntun. ` : ''}Kata baru datang besok.`}</p>
          {!practice && <AgButton onClick={() => openWhatsApp(shareText(day, guesses, won))}>Tantang rekan lewat WhatsApp</AgButton>}
          <AgButton variant={practice ? 'primary' : 'spark'} onClick={startPractice}>{practice ? 'Kata berikutnya' : 'Latihan kata lain'}</AgButton>
        </div>
      ) : (
        <div className="agr-kata__keys" role="group" aria-label="Papan ketik">
          {ROWS.map((row, r) => (
            <div key={row}>
              {r === 2 && <button type="button" className="ag-press" data-wide="true" onClick={() => press('TEBAK')}>Tebak</button>}
              {[...row].map(k => <button key={k} type="button" className="ag-press" data-mark={marks[k]} onClick={() => press(k)}>{k}</button>)}
              {r === 2 && <button type="button" className="ag-press" data-wide="true" aria-label="Hapus" onClick={() => press('HAPUS')}><Line name="erase" size={24} /></button>}
            </div>
          ))}
          <button type="button" className="agr-kata__hint ag-press" disabled={hinted} onClick={askHint}><Line name="hint" size={20} />{hinted ? 'Petunjuk sudah dipakai' : 'Beri satu huruf'}</button>
        </div>
      )}
    </section>
  );
};

export default TebakKata;
