// Layar Tebak Kata: kata hari ini, atau Tantangan yang katanya makin panjang.
// Temanya terlihat, dan huruf yang sudah pasti langsung duduk di tempatnya.
// Aturannya di kata.ts, katanya di kataDaftar.ts.
import React, { useCallback, useEffect, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { challengeWord, dayNumber, fillRow, hintsFor, judge, keyMarks, lengthAt, refusal, settledAt, shareText, themeOf, TRIES, wordOfDay } from './kata';
import { RewardPanel } from './Lencana';
import { openWhatsApp } from './link';
import type { Reward } from './naik';
import { earn, loadWord, saveWord, type WordProgress, type WordRun } from './progress';
import { Line, NewsBar } from './shared';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const MARK_NAMES = { pas: 'tepat', ada: 'ada, tempatnya lain', tidak: 'tidak ada' } as const;
const isOver = (r: WordRun) => r.guesses.length >= TRIES || r.guesses.includes(r.word);
/** Kata Tantangan berikutnya; disimpan supaya bisa dilanjutkan dan tidak bisa dikocok ulang. */
function newRun(p: WordProgress, today: string): WordProgress {
  const word = challengeWord(p.level, [...p.seen, today]);
  return { ...p, seen: [...p.seen.filter(w => w !== word), word].slice(-400), run: { word, guesses: [], hints: [] } };
}
const ready = (p: WordProgress, today: string): WordProgress => (p.run && !isOver(p.run) ? p : newRun(p, today));

const TebakKata: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [day] = useState(() => dayNumber(Date.now()));
  const today = wordOfDay(day);
  const [kept, setKept] = useState<WordProgress>(() => {
    const p = loadWord(agentId);
    return ready(p.day === day ? p : { ...p, day, guesses: [], hints: [] }, today);
  });
  // Kata hari ini lebih dulu; bila sudah selesai langsung ke Tantangan.
  const [mode, setMode] = useState<'hari' | 'tantangan'>(() => (isOver({ word: today, guesses: kept.guesses, hints: [] }) ? 'tantangan' : 'hari'));
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const [shake, setShake] = useState(0);
  const [reward, setReward] = useState<Reward | null>(null);

  const daily: WordRun = { word: today, guesses: kept.guesses, hints: kept.hints };
  const run = mode === 'hari' ? daily : kept.run ?? daily;
  const { word, guesses, hints } = run;
  const over = isOver(run);
  const won = guesses[guesses.length - 1] === word;
  const settled = settledAt(word, guesses, hints);
  const row = fillRow(word, settled, typed);
  const free = word.length - settled.size;
  const marks = keyMarks(guesses, word, hints);
  const hintsLeft = hintsFor(word) - hints.length;

  useHeroStage('siang');
  useFocusBar({ title: 'Tebak Kata', eyebrow: mode === 'hari' ? `Kata hari ke-${day}` : `Tantangan level ${kept.level}`, hero: true, onBack: onExit });

  const update = useCallback((next: WordRun) => {
    const done = isOver(next);
    const win = next.guesses.includes(next.word);
    let p: WordProgress;
    if (mode === 'hari') {
      const first = win && kept.lastWin !== day;
      p = { ...kept, guesses: next.guesses, hints: next.hints, lastWin: first ? day : kept.lastWin, streak: first ? (kept.lastWin === day - 1 ? kept.streak + 1 : 1) : kept.streak };
    } else p = { ...kept, run: next, level: win ? kept.level + 1 : kept.level };
    setKept(p); saveWord(agentId, p);
    if (done) setReward(earn(agentId, { game: 'kata', won: win, tries: next.guesses.length, length: next.word.length, daily: mode === 'hari', streak: p.streak, level: p.level }));
  }, [mode, kept, day, agentId]);

  const press = useCallback((key: string) => {
    if (over) return;
    setNote('');
    if (key === 'HAPUS') { setTyped(t => t.slice(0, -1)); return; }
    if (key !== 'TEBAK') { setTyped(t => (t.length < free ? t + key : t)); return; }
    const guess = row.join('');
    const why = refusal(guess, word, guesses);
    if (why) { setNote(why); setShake(s => s + 1); haptic.error(); return; }
    if (guess === word) haptic.success(); else haptic.tap();
    update({ word, guesses: [...guesses, guess], hints });
    setTyped('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, free, row.join(''), word, guesses, hints, update]);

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
    if (hintsLeft <= 0 || over) return;
    const at = Array.from(word).findIndex((_, i) => !settled.has(i));
    if (at < 0) return;
    setTyped(''); setNote('');
    update({ word, guesses, hints: [...hints, at] });
  };
  const goTo = (next: 'hari' | 'tantangan') => {
    if (next === 'tantangan') { const p = ready(kept, today); if (p !== kept) { setKept(p); saveWord(agentId, p); } }
    setMode(next); setTyped(''); setNote(''); setReward(null);
  };

  return (
    <section className="agg agm agr agr-kata" aria-label="Tebak Kata" data-over={over || undefined} style={{ ['--n' as string]: word.length }}>
      <div className="agm-hills" aria-hidden="true"><i /><i /></div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agr-kata__clue">
        <span><small>Tema</small><b>{themeOf(word)}, {word.length} huruf</b></span>
        <button type="button" className="ag-press" onClick={() => goTo(mode === 'hari' ? 'tantangan' : 'hari')}>{mode === 'hari' ? 'Tantangan' : 'Kata hari ini'}</button>
      </div>
      <div className="agr-kata__legend">
        {note ? <b role="alert">{note}</b> : over ? <b>{won ? 'Ketemu!' : `Katanya ${word}`}</b> : guesses.length === 0
          ? <span>Huruf hijau sudah di tempatnya, isi sisanya</span>
          : <span><i data-mark="pas" />tepat <i data-mark="ada" />ada, tempatnya lain</span>}
      </div>

      <div key={word} className="agr-kata__grid" role="group" aria-label="Tebakan" data-tall={(over && guesses.length > 4) || undefined}>
        {/* Sesudah selesai baris kosongnya hilang, supaya hasilnya muat di bawahnya. */}
        {Array.from({ length: over ? guesses.length : TRIES }, (_, r) => {
          const guess = guesses[r];
          const current = !over && r === guesses.length;
          const result = guess ? judge(guess, word) : null;
          return (
            <div key={current ? `${r}-${shake}` : r} data-current={current || undefined} data-shake={(current && shake > 0 && note !== '') || undefined}>
              {Array.from({ length: word.length }, (_, i) => {
                const letter = guess ? guess[i] : current ? row[i] : '';
                const fixed = current && settled.has(i);
                return (
                  <span key={i} data-mark={result?.[i]} data-full={(letter && !fixed) || undefined} data-fixed={fixed || undefined} style={{ ['--i' as string]: i }} aria-label={result ? `${letter}, ${MARK_NAMES[result[i]]}` : fixed ? `${letter}, sudah pasti` : letter || 'kosong'} role="img">
                    {letter}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>

      {over ? (
        <div className="agr-kata__done">
          <p>{won ? `Tebakan ke-${guesses.length} dari ${TRIES}.` : mode === 'hari' ? 'Belum ketemu kali ini.' : 'Belum ketemu. Levelnya tetap, coba kata lain.'}{mode === 'hari' && `${kept.streak > 1 && won ? ` ${kept.streak} hari beruntun.` : ''} Kata baru datang besok.`}</p>
          {reward && <RewardPanel reward={reward} />}
          {mode === 'hari' && <AgButton onClick={() => openWhatsApp(shareText(day, guesses, won))}>Tantang rekan lewat WhatsApp</AgButton>}
          <AgButton variant={mode === 'hari' ? 'spark' : 'primary'} onClick={() => goTo('tantangan')}>
            {mode === 'hari' ? 'Main Tantangan' : `${won ? `Level ${kept.level}` : 'Kata lain'}, ${lengthAt(kept.level)} huruf`}
          </AgButton>
        </div>
      ) : (
        <div className="agr-kata__keys" role="group" aria-label="Papan ketik">
          {ROWS.map((keys, r) => (
            <div key={keys}>
              {r === 2 && <button type="button" className="ag-press" data-wide="true" onClick={() => press('TEBAK')}>Tebak</button>}
              {[...keys].map(k => <button key={k} type="button" className="ag-press" data-mark={marks[k]} onClick={() => press(k)}>{k}</button>)}
              {r === 2 && <button type="button" className="ag-press" data-wide="true" aria-label="Hapus" onClick={() => press('HAPUS')}><Line name="erase" size={24} /></button>}
            </div>
          ))}
          <button type="button" className="agr-kata__hint ag-press" disabled={hintsLeft <= 0} onClick={askHint}><Line name="hint" size={20} />{hintsLeft <= 0 ? 'Petunjuk sudah dipakai' : hintsLeft > 1 ? `Beri satu huruf (${hintsLeft})` : 'Beri satu huruf'}</button>
        </div>
      )}
    </section>
  );
};

export default TebakKata;
