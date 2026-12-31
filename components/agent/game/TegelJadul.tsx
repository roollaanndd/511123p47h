// Layar Tegel Jadul: gimbot kertas dengan tegel yang jatuh. Aturannya di
// tegel.ts. Bisa dimainkan dengan tombol, geser dan ketuk di papannya, atau
// keyboard. Permainan yang ditinggalkan disimpan dan dilanjutkan nanti.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../../src/styles/agent-game-ringan.css';
import '../../../src/styles/agent-game-jadul.css';
import { PATHY_OPEN_EVENT } from '../../shared/PathyChat';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameScreenProps } from './AgentGame';
import { RewardPanel } from './Lencana';
import type { Reward } from './naik';
import { earn, loadTegel, saveTegel } from './progress';
import { Line, NewsBar, type LineName } from './shared';
import { cellsOf, COLS, fallEvery, landing, levelOf, newBoard, ROWS, settle, SHAPES, shift, smash, spin, type TegelBoard } from './tegel';

/** Waktu untuk menggeser tegel yang sudah menyentuh dasar. */
const LOCK_MS = 420;
const CLEAR_MS = 300;
const CHEERS = ['', 'Satu baris!', 'Dua sekaligus!', 'Tiga sekaligus!'];
const id = (n: number) => n.toLocaleString('id-ID');

const Tile = React.memo<{ tile: number; full: boolean }>(({ tile, full }) => <i data-full={full || undefined} style={tile > 0 ? { backgroundImage: `url('/art/game/ubin-${tile}.webp')` } : undefined} />);
Tile.displayName = 'Tile';
const Preview: React.FC<{ shape: number }> = ({ shape }) => {
  const s = SHAPES[shape];
  return (
    <span className="agj-next" style={{ ['--s' as string]: s.size }}>
      {s.cells.map(([x, y]) => <i key={`${x}-${y}`} style={{ gridColumn: x + 1, gridRow: y + 1, backgroundImage: `url('/art/game/ubin-${s.tile}.webp')` }} />)}
    </span>
  );
};

const TegelJadul: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews }) => {
  const haptic = useHaptic();
  const [saved, setSaved] = useState(() => loadTegel(agentId));
  const [board, setBoard] = useState<TegelBoard>(() => saved.board ?? newBoard());
  /** Baris yang baru penuh, ditampilkan sebentar sebelum hilang. */
  const [clearing, setClearing] = useState<{ grid: number[]; rows: number[]; next: TegelBoard } | null>(null);
  // Dibuka dalam keadaan dijeda, supaya tegelnya tidak langsung jatuh.
  const [resting, setResting] = useState(true);
  const [over, setOver] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const [cheer, setCheer] = useState<{ text: string; key: number } | null>(null);
  const [fast, setFast] = useState(false);
  const level = levelOf(board);
  const playing = !resting && !over && !news && clearing === null;

  useHeroStage('siang');
  useFocusBar({ title: 'Tegel Jadul', eyebrow: saved.calm ? 'Tanpa waktu' : `Tingkat ${level}`, hero: true, onBack: onExit });

  const latest = useRef({ board, saved, over });
  useEffect(() => { latest.current = { board, saved, over }; });
  useEffect(() => {
    const rest = () => setResting(true);
    const hide = () => { if (document.hidden) rest(); };
    window.addEventListener(PATHY_OPEN_EVENT, rest);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener(PATHY_OPEN_EVENT, rest);
      document.removeEventListener('visibilitychange', hide);
      const { board: b, saved: s, over: done } = latest.current;
      if (!done && (b.rows > 0 || b.grid.some(c => c > 0))) saveTegel(agentId, { ...s, board: b });
    };
  }, [agentId]);
  // Kabar datang atau ditutup: dijeda, dan baru jalan lagi saat disentuh.
  const noticed = news !== null;
  useEffect(() => { setResting(true); }, [noticed]);
  // Disimpan tiap tegel terpasang, supaya aman bila aplikasinya ditutup.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!over && board.grid.some(c => c > 0)) saveTegel(agentId, { ...latest.current.saved, board }); }, [board.grid]);

  /** Menempelkan tegel, lalu menghitung baris yang penuh. */
  const lay = useCallback((b: TegelBoard) => {
    const done = settle(b);
    setFast(false);
    if (done.over) {
      setBoard({ ...b, grid: done.filled });
      setOver(true);
      haptic.error();
      const best = Math.max(latest.current.saved.best, b.score);
      const kept = { ...latest.current.saved, best, board: null };
      setSaved(kept); saveTegel(agentId, kept);
      setReward(earn(agentId, { game: 'tegel', rows: b.rows, most: b.most }));
      window.setTimeout(() => setSheet(true), 900);
      return;
    }
    if (done.full.length === 0) { haptic.selection(); setBoard(done.board); return; }
    haptic.success();
    setCheer(c => ({ text: done.hammer ? 'Dapat palu!' : CHEERS[done.full.length] ?? 'Hebat!', key: (c?.key ?? 0) + 1 }));
    setClearing({ grid: done.filled, rows: done.full, next: done.board });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);
  useEffect(() => {
    if (!clearing) return undefined;
    const timer = window.setTimeout(() => { setBoard(clearing.next); setClearing(null); }, CLEAR_MS);
    return () => window.clearTimeout(timer);
  }, [clearing]);

  // Tegel turun sendiri; yang sudah di dasar masih bisa digeser sebentar.
  useEffect(() => {
    if (!playing) return undefined;
    const down = shift(board, 0, 1);
    if (saved.calm && !fast) return undefined;
    const timer = window.setTimeout(() => { if (down) setBoard(down); else lay(board); }, down ? (fast ? 45 : fallEvery(level)) : fast ? 160 : LOCK_MS);
    return () => window.clearTimeout(timer);
  }, [playing, board, saved.calm, fast, level, lay]);

  type Act = 'kiri' | 'kanan' | 'turun' | 'putar' | 'jatuh' | 'palu';
  const act = useCallback((a: Act) => {
    if (over || clearing) return;
    if (resting) { setResting(false); return; }
    if (a === 'jatuh') { haptic.tap(); lay({ ...board, piece: landing(board) }); return; }
    const next = a === 'kiri' ? shift(board, -1, 0) : a === 'kanan' ? shift(board, 1, 0) : a === 'turun' ? shift(board, 0, 1) : a === 'putar' ? spin(board) : smash(board);
    if (!next) { if (a === 'turun') lay(board); return; }
    if (a === 'palu') { haptic.warning(); setCheer(c => ({ text: 'Dua baris dibongkar', key: (c?.key ?? 0) + 1 })); }
    setBoard(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, clearing, resting, board, lay]);
  const acting = useRef(act);
  useEffect(() => { acting.current = act; });
  useEffect(() => {
    const KEYS: Record<string, Act> = { ArrowLeft: 'kiri', ArrowRight: 'kanan', ArrowDown: 'turun', ArrowUp: 'putar', ' ': 'jatuh' };
    const onKey = (e: KeyboardEvent) => {
      const a = KEYS[e.key];
      if (!a || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return;
      e.preventDefault();
      acting.current(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Tombol geser: ditahan berarti jalan terus. */
  const repeat = useRef(0);
  const hold = (a: Act) => { act(a); window.clearInterval(repeat.current); if (a === 'kiri' || a === 'kanan') repeat.current = window.setInterval(() => acting.current(a), 130); if (a === 'turun') setFast(true); };
  const release = () => { window.clearInterval(repeat.current); setFast(false); };
  useEffect(() => () => window.clearInterval(repeat.current), []);

  /* Di papan: geser untuk memindah, ketuk untuk memutar, sapu ke bawah untuk menjatuhkan. */
  const drag = useRef<{ x: number; y: number; steps: number; t: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => { drag.current = { x: e.clientX, y: e.clientY, steps: 0, t: performance.now(), moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const cell = e.currentTarget.getBoundingClientRect().width / COLS;
    const want = Math.round((e.clientX - d.x) / cell);
    if (want !== d.steps) { d.moved = true; act(want > d.steps ? 'kanan' : 'kiri'); d.steps += want > d.steps ? 1 : -1; }
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || e.type !== 'pointerup') return;
    const dy = e.clientY - d.y;
    if (dy > 46 && dy > Math.abs(e.clientX - d.x) * 1.3 && performance.now() - d.t < 420) act('jatuh');
    else if (!d.moved && Math.abs(dy) < 14) act('putar');
  };

  const again = () => { setBoard(newBoard()); setOver(false); setSheet(false); setReward(null); setCheer(null); setResting(false); };
  const toggleCalm = () => { const next = { ...saved, calm: !saved.calm }; setSaved(next); saveTegel(agentId, { ...next, board: over ? null : board }); };

  const shown = clearing?.grid ?? board.grid;
  const piece = clearing || over ? null : board.piece;
  const cells = useMemo(() => {
    const now = new Map<number, number>();
    if (piece) for (const [x, y] of cellsOf(piece)) if (y >= 0) now.set(y * COLS + x, SHAPES[piece.shape].tile);
    return now;
  }, [piece]);
  /** Jalur di bawah tegel menyala, supaya terlihat ia akan jatuh di mana. */
  const lanes = useMemo(() => {
    if (!piece) return [];
    const deep = new Map<number, number>();
    for (const [x, y] of cellsOf(piece)) deep.set(x, Math.max(deep.get(x) ?? -1, y));
    return [...deep].map(([x, y]) => { let end = ROWS; for (let r = Math.max(0, y + 1); r < ROWS; r += 1) if (board.grid[r * COLS + x] > 0) { end = r; break; } return { x, from: Math.max(0, y + 1), to: end }; });
  }, [piece, board.grid]);

  const button = (a: Act, icon: LineName, label: string, extra?: React.ReactNode) => (
    <button
      type="button" className="agj-key ag-press" data-act={a} aria-label={label} disabled={over || (a === 'palu' && board.hammers === 0)}
      onPointerDown={() => hold(a)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={e => e.preventDefault()}
      onClick={e => { if (e.detail === 0) act(a); }}
    >
      <Line name={icon} size={a === 'putar' ? 34 : 28} />{extra}
    </button>
  );

  return (
    <section className="agg agm agr agj agj-tegel" aria-label="Tegel Jadul">
      <div className="agm-hills" aria-hidden="true"><i /><i /></div>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      <div className="agj-box">
        <div className="agj-tegel__body">
          <div className="agj-screen" data-over={over || undefined} role="img" aria-label={`Papan tegel, ${board.rows} baris selesai`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            {lanes.map(l => <b key={l.x} style={{ left: `${(l.x / COLS) * 100}%`, top: `${(l.from / ROWS) * 100}%`, height: `${((l.to - l.from) / ROWS) * 100}%` }} />)}
            {shown.map((c, i) => <Tile key={i} tile={cells.get(i) ?? c} full={clearing?.rows.includes(Math.floor(i / COLS)) ?? false} />)}
            {cheer && !over && <span key={cheer.key} className="agj-cheer">{cheer.text}</span>}
            {resting && !over && <span className="agj-rest"><Line name="play" size={22} />{board.rows > 0 || board.grid.some(c => c > 0) ? 'Ketuk untuk lanjut' : 'Ketuk untuk mulai'}</span>}
          </div>
          <div className="agj-side">
            <p><small>Skor</small><b>{id(board.score)}</b></p>
            <p><small>Baris</small><b>{board.rows}</b></p>
            <div><small>Berikutnya</small>{board.bag.slice(0, 2).map((s, i) => <Preview key={i} shape={s} />)}</div>
            <button type="button" className="agj-calm ag-press" aria-pressed={saved.calm} aria-label="Tanpa waktu" onClick={toggleCalm}><Line name="clock" size={20} /><small>Tanpa waktu</small></button>
          </div>
        </div>
      </div>
      <div className="agj-keys agj-keys--tegel">
        {button('kiri', 'left', 'Geser ke kiri')}
        {button('kanan', 'right', 'Geser ke kanan')}
        {button('jatuh', 'drop', 'Jatuhkan', <small>Jatuhkan</small>)}
        {button('putar', 'spin', 'Putar', <small>Putar</small>)}
        {button('turun', 'down', 'Turunkan lebih cepat')}
        {button('palu', 'hammer', `Palu, bongkar dua baris terbawah. Sisa ${board.hammers}`, <small>Palu {board.hammers}</small>)}
      </div>

      <AgBottomSheet open={sheet} onClose={again} title="Papannya penuh">
        <div className="agr-result">
          <strong>{id(board.score)}</strong>
          <p>{board.rows} baris selesai. {board.score > 0 && board.score >= saved.best ? 'Skor terbaik baru!' : `Skor terbaik Anda ${id(saved.best)}.`}</p>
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

export default TegelJadul;
