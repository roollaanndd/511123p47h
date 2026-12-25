// Layar Catur: lawan komputer (berpikir di worker), berdua di satu HP, atau
// bergantian lewat tautan. Aturannya di caturAturan.ts, tautannya di link.ts.
//
// Bidak bisa diketuk (asal lalu tujuan) atau diseret. Tiap petak tetap tombol
// dengan namanya sendiri, jadi papan bisa dimainkan dengan keyboard dan pembaca
// layar. Tidak ada waktu yang berjalan: kabar pekerjaan cukup tampil di atas.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHaptic } from '../../ui/useHaptic';
import { useFocusBar } from '../ui/focusBar';
import { useHeroStage } from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import {
  BISHOP, flags, from, GREEN, inCheck, KING, kindOf, KNIGHT, legalMoves, newGame, PAWN, play, promotion, QUEEN, replay, rewind, ROOK, sideOf,
  think, to, WHITE, type ChessEnd, type ChessGame, type ChessLevel, type Position, type Side,
} from './caturAturan';
import type { GameScreenProps } from './AgentGame';
import { newMatchId, openWhatsApp, REACTIONS, receiveTurn, turnMessage, type Match, type MatchMode, type Seat } from './link';
import { dropMatch, loadMatches, saveMatch } from './progress';
import { Art, Choices, GameHead, Line, NewsBar, QuietSheet, ReactionSheet, REFUSED, seatName, SendPanel, useNote } from './shared';

const LETTERS = ' pnbrqk';
const PIECE_NAMES = ['', 'pion', 'kuda', 'gajah', 'benteng', 'menteri', 'raja'];
const COLOURS = ['Putih', 'Hijau'] as const;
const LEVELS: ReadonlyArray<{ id: ChessLevel; title: string; hint: string; art: string }> = [
  { id: 'santai', title: 'Santai', hint: 'Buat pemula', art: 'catur-putih-p' },
  { id: 'sedang', title: 'Sedang', hint: 'Cukup seru', art: 'catur-putih-n' },
  { id: 'serius', title: 'Serius', hint: 'Menantang', art: 'catur-putih-q' },
];
/** Cara jalan tiap bidak, untuk yang baru belajar. */
const MOVES: ReadonlyArray<[letter: string, name: string, how: string]> = [
  ['p', 'Pion', 'Maju satu petak, atau dua di langkah pertamanya. Makannya miring.'],
  ['n', 'Kuda', 'Melompat membentuk huruf L, boleh melewati bidak lain.'],
  ['b', 'Gajah', 'Miring, sejauh yang kosong.'],
  ['r', 'Benteng', 'Lurus ke segala arah, sejauh yang kosong.'],
  ['q', 'Menteri', 'Lurus dan miring. Bidak terkuat Anda.'],
  ['k', 'Raja', 'Satu petak ke segala arah. Kalau terkepung, permainan selesai.'],
];
const DRAWS: Record<Exclude<ChessEnd['kind'], 'mat'>, string> = {
  pat: 'Pat, tidak ada langkah tersisa.',
  'lima-puluh': 'Lima puluh langkah tanpa makan atau pion maju.',
  'kurang-bidak': 'Bidak yang tersisa tidak cukup untuk skakmat.',
  'tiga-kali': 'Posisi yang sama terjadi tiga kali.',
};
const SQUARES = Array.from({ length: 64 }, (_, i) => (i >> 3) * 16 + (i & 7));
/** Bidak lengkap tiap sisi, untuk menghitung yang sudah dimakan. */
const FULL_SET: ReadonlyArray<[kind: number, count: number]> = [[QUEEN, 1], [ROOK, 2], [BISHOP, 2], [KNIGHT, 2], [PAWN, 8]];
const THINK_AT_LEAST_MS = 480;

const seatOf = (side: Side): Seat => (side === WHITE ? 0 : 1);
const sideOfSeat = (seat: Seat): Side => (seat === 0 ? WHITE : GREEN);
const artOf = (piece: number) => `catur-${sideOf(piece) === WHITE ? 'putih' : 'hijau'}-${LETTERS[kindOf(piece)]}`;
const squareName = (q: number) => 'abcdefgh'[q & 7] + (8 - (q >> 4));

interface Piece { key: string; at: number; code: number; gone?: boolean }
let generation = 0;
function piecesOf(p: Position): Piece[] {
  generation += 1;
  return SQUARES.filter(q => p.board[q]).map(q => ({ key: `${generation}-${q}`, at: q, code: p.board[q] }));
}
/** Bidak sesudah satu langkah. Yang termakan memudar di tempatnya, dibuang di langkah berikutnya. */
function movePieces(pieces: Piece[], move: number, turn: Side): Piece[] {
  const f = from(move), t = to(move), flag = flags(move);
  const taken = flag === 3 ? t + (turn === WHITE ? 16 : -16) : t;
  const [rookFrom, rookTo] = flag === 4 ? (t > f ? [t + 1, t - 1] : [t - 2, t + 1]) : [-1, -1];
  return pieces.filter(p => !p.gone).map(p => {
    if (p.at === f) return { ...p, at: t, code: promotion(move) ? promotion(move) | turn : p.code };
    if (p.at === taken && sideOf(p.code) !== turn) return { ...p, gone: true };
    if (p.at === rookFrom) return { ...p, at: rookTo };
    return p;
  });
}

/** Meminta langkah komputer. Bila HP menolak worker, dihitung di sini. */
function useComputer() {
  const worker = useRef<Worker | null>(null);
  const ticket = useRef(0);
  // Petunjuk dan giliran komputer bisa menunggu bersamaan; worker menjawabnya berurutan.
  const waiting = useRef(new Map<number, { done: (move: number | null) => void; failed: () => void }>());
  const stop = useCallback(() => { worker.current?.terminate(); worker.current = null; waiting.current.clear(); }, []);
  useEffect(() => stop, [stop]);
  return useCallback(async (game: ChessGame, level: ChessLevel): Promise<number | null> => {
    const id = ++ticket.current;
    let late = 0;
    try {
      return await new Promise<number | null>((done, reject) => {
        if (!worker.current) {
          const w = new Worker(new URL('./catur.worker.ts', import.meta.url), { type: 'module' });
          w.onmessage = (e: MessageEvent<{ id: number; move: number | null }>) => waiting.current.get(e.data.id)?.done(e.data.move);
          w.onerror = () => waiting.current.forEach(x => x.failed());
          worker.current = w;
        }
        const failed = () => reject(new Error('worker'));
        late = window.setTimeout(failed, 9000);
        waiting.current.set(id, { done, failed });
        worker.current.postMessage({ id, text: game.text, level });
      });
    } catch {
      stop();
      return think(game, level);
    } finally {
      window.clearTimeout(late);
      waiting.current.delete(id);
    }
  }, [stop]);
}

type Sheet = 'opponent' | 'moves' | 'resign' | 'reaction' | 'quiet' | 'result' | 'refused' | null;

const Catur: React.FC<GameScreenProps> = ({ agentId, onExit, news, onOpenNews, onDismissNews, opening, onOpened }) => {
  const haptic = useHaptic();
  const compute = useComputer();
  const [match, setMatch] = useState<Match | null>(null);
  const [game, setGame] = useState<ChessGame>(newGame);
  const [pieces, setPieces] = useState<Piece[]>(() => piecesOf(newGame().position));
  const [picked, setPicked] = useState(-1);
  const [flipped, setFlipped] = useState(false);
  const [resigned, setResigned] = useState<Seat | null>(null);
  const [promoting, setPromoting] = useState<{ from: number; to: number } | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [refusal, setRefusal] = useState<keyof typeof REFUSED>('broken');
  const [reaction, setReaction] = useState(-1);
  const [bubble, setBubble] = useState('');
  const [arriving, setArriving] = useState(false);
  /** Langkah yang disarankan; `null` selagi dicari. */
  const [hint, setHint] = useState<{ from: number; to: number } | null | undefined>(undefined);
  const [note, say] = useNote();

  const { position } = game;
  const seat = seatOf(position.turn);
  const over = game.end !== null || resigned !== null;
  const mine = Boolean(match) && !over && !arriving && (match!.mode === 'two' || seat === match!.me);
  const legal = useMemo(() => (over ? [] : legalMoves(position)), [position, over]);
  const check = !over && inCheck(position);
  const levelName = LEVELS.find(l => l.id === match?.level)?.title.toLowerCase();

  useHeroStage('siang');
  useFocusBar({
    title: 'Catur', hero: true, onBack: onExit,
    eyebrow: match?.mode === 'bot' ? `Komputer ${levelName}` : match?.mode === 'two' ? 'Berdua di satu HP' : match ? 'Bergantian dengan rekan' : 'Pilih lawan',
  });

  /* ── Membuka permainan ────────────────────────────────────────────────── */
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const show = useCallback((next: Match, g: ChessGame) => {
    setMatch(next); setGame(g); setPieces(piecesOf(g.position));
    setPicked(-1); setPromoting(null); setResigned(null); setReaction(-1); setBubble(''); setArriving(false); setHint(undefined); setSheet(null);
    setFlipped(next.mode !== 'two' && next.me === 1);
  }, []);
  const start = useCallback((mode: MatchMode, level: ChessLevel, me: Seat = 0) => {
    const next: Match = { id: newMatchId(), mode, level, me, text: '' };
    saveMatch(agentId, 'catur', next);
    show(next, newGame());
  }, [agentId, show]);

  /** Menggerakkan bidak dan mencatatnya. `text` tautan yang datang sudah disimpan pemanggil. */
  const advance = useCallback((current: Match, g: ChessGame, move: number, save = true) => {
    const next = play(g, move);
    if (!next) return;
    const captured = flags(move) & 1;
    if (captured) haptic.tap(); else haptic.selection();
    setGame(next);
    setPieces(ps => movePieces(ps, move, g.position.turn));
    setPicked(-1);
    setHint(undefined);
    if (save) {
      const kept: Match = { ...current, text: next.text, sent: false };
      setMatch(kept);
      saveMatch(agentId, 'catur', kept);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  const openMatch = useCallback((m: Match) => { const g = replay(m.text); if (g) show(m, g); else setSheet('opponent'); }, [show]);
  const opened = useRef(false);
  useEffect(() => {
    const matches = loadMatches(agentId, 'catur');
    if (!opening) {
      if (opened.current) return;
      opened.current = true;
      if (matches[0]) openMatch(matches[0]); else setSheet('opponent');
      return;
    }
    opened.current = true;
    onOpened();
    if (opening === 'baru') { setSheet('opponent'); return; }
    const arrival = receiveTurn(matches, opening);
    if (arrival.kind === 'refused') {
      if (matches[0]) openMatch(matches[0]);
      setRefusal(arrival.reason); setSheet('refused');
      return;
    }
    if (arrival.kind === 'known') {
      saveMatch(agentId, 'catur', arrival.match);
      openMatch(arrival.match);
      if (arrival.older) say('Tautan itu giliran lama. Papan di HP ini sudah lebih baru.');
      return;
    }
    const full = replay(arrival.match.text);
    if (!full) return;
    if (arrival.resigned) { show(arrival.match, full); setResigned(arrival.match.me === 0 ? 1 : 0); dropMatch(agentId, 'catur', arrival.match.id); return; }
    saveMatch(agentId, 'catur', arrival.match);
    // Langkah rekan digerakkan di depan mata, supaya jelas apa yang berubah.
    const before = rewind(full, 1);
    show(arrival.match, before);
    setArriving(true);
    window.setTimeout(() => {
      if (!alive.current) return;
      advance(arrival.match, before, full.moves[full.moves.length - 1], false);
      setArriving(false);
      if (arrival.reaction >= 0) setBubble(REACTIONS[arrival.reaction]);
    }, 650);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening, agentId]);

  /* ── Komputer ─────────────────────────────────────────────────────────── */
  const botTurn = match?.mode === 'bot' && !over && !arriving && seat !== match.me;
  useEffect(() => {
    if (!botTurn || !match) return undefined;
    let wanted = true;
    let timer = 0;
    const began = performance.now();
    void compute(game, match.level).then(move => {
      if (!wanted || move === null) return;
      timer = window.setTimeout(() => { if (wanted) advance(match, game, move); }, Math.max(0, THINK_AT_LEAST_MS - (performance.now() - began)));
    });
    return () => { wanted = false; window.clearTimeout(timer); };
  }, [botTurn, game, match, compute, advance]);

  /** Menyarankan satu langkah untuk giliran ini. */
  const latest = useRef(game);
  useEffect(() => { latest.current = game; }, [game]);
  const askHint = () => {
    if (!mine || hint === null) return;
    setPicked(-1);
    setHint(null);
    void compute(game, 'serius').then(move => {
      if (alive.current && latest.current === game) setHint(move === null ? undefined : { from: from(move), to: to(move) });
    });
  };

  /* ── Selesai ──────────────────────────────────────────────────────────── */
  const winner: Seat | null = resigned !== null ? (resigned === 0 ? 1 : 0) : game.end?.kind === 'mat' ? seatOf(game.end.winner) : null;
  useEffect(() => {
    if (!over || !match) return undefined;
    if (winner !== null && (match.mode === 'two' || winner === match.me)) haptic.success();
    const timer = window.setTimeout(() => setSheet('result'), 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, match?.id]);
  useEffect(() => {
    if (!bubble) return undefined;
    const timer = window.setTimeout(() => setBubble(''), 3200);
    return () => window.clearTimeout(timer);
  }, [bubble]);

  // Langkah terakhir milik rekan: hasilnya sudah ia ketahui, tidak perlu dikirim balik.
  const lastByMe = Boolean(match) && (resigned !== null ? resigned === match!.me : game.moves.length > 0 && seat !== match!.me);
  const send = (kind: 'turn' | 'remind' | 'resign' | 'over') => {
    if (!match) return;
    openWhatsApp(turnMessage({ game: 'catur', id: match.id, text: match.text, reaction: kind === 'turn' ? reaction : -1, resigned: kind === 'resign' }, game.moves.length, kind));
    const kept = { ...match, sent: true };
    setMatch(kept);
    if (kind === 'turn' || kind === 'remind') saveMatch(agentId, 'catur', kept);
    setReaction(-1);
  };
  const giveUp = () => {
    if (!match) return;
    setSheet(null);
    setResigned(match.mode === 'two' ? seat : match.me);
    dropMatch(agentId, 'catur', match.id);
  };
  const again = () => {
    if (!match) return;
    dropMatch(agentId, 'catur', match.id);
    start(match.mode, match.level, match.mode === 'bot' ? (match.me === 0 ? 1 : 0) : 0);
  };
  const undo = () => {
    if (!match || game.moves.length === 0) return;
    // Lawan komputer: mundur sampai giliran Anda lagi.
    const count = match.mode === 'bot' && seat === match.me ? 2 : 1;
    if (game.moves.length < count) return;
    const g = rewind(game, count);
    const kept = { ...match, text: g.text };
    saveMatch(agentId, 'catur', kept);
    show(kept, g);
  };
  const canUndo = match?.mode !== 'link' && !over && !arriving && game.moves.length >= (match?.mode === 'bot' ? (seat === match.me ? 2 : 1) : 1);

  /* ── Memilih dan menggerakkan bidak ───────────────────────────────────── */
  const targets = useMemo(() => new Set(picked < 0 ? [] : legal.filter(m => from(m) === picked).map(to)), [legal, picked]);
  const attempt = (f: number, t: number): boolean => {
    const options = legal.filter(m => from(m) === f && to(m) === t);
    if (options.length === 0 || !match) return false;
    if (options.length > 1) setPromoting({ from: f, to: t }); else advance(match, game, options[0]);
    return true;
  };
  const touch = (q: number) => {
    if (!mine) return;
    if (picked >= 0 && picked !== q && attempt(picked, q)) return;
    const c = position.board[q];
    setPicked(c && sideOf(c) === position.turn && q !== picked ? q : -1);
  };

  const board = useRef<HTMLDivElement>(null);
  const spot = (q: number): [number, number] => (flipped ? [7 - (q & 7), 7 - (q >> 4)] : [q & 7, q >> 4]);
  const at = (q: number, dx = 0, dy = 0) => { const [x, y] = spot(q); return `translate(calc(${x * 100}% + ${dx}px), calc(${y * 100}% + ${dy}px))`; };
  const drag = useRef<{ square: number; el: HTMLElement; x: number; y: number; fresh: boolean; moved: boolean } | null>(null);
  const squareAt = (e: React.PointerEvent): number => {
    const r = board.current?.getBoundingClientRect();
    if (!r || r.width === 0) return -1;
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return -1;
    return flipped ? (7 - y) * 16 + 7 - x : y * 16 + x;
  };
  const onDown = (e: React.PointerEvent) => {
    if (!mine || e.button > 0 || drag.current) return;
    const q = squareAt(e);
    if (q < 0) return;
    const c = position.board[q];
    if (!c || sideOf(c) !== position.turn) { touch(q); return; }
    const el = board.current?.querySelector<HTMLElement>(`[data-piece="${q}"]`);
    if (!el) return;
    drag.current = { square: q, el, x: e.clientX, y: e.clientY, fresh: picked !== q, moved: false };
    if (picked !== q) setPicked(q);
    board.current?.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 7) return;
    d.moved = true;
    d.el.dataset.lifted = 'true';
    d.el.style.transform = at(d.square, dx, dy);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    delete d.el.dataset.lifted;
    if (!d.moved) { if (!d.fresh) setPicked(-1); return; }
    const q = e.type === 'pointerup' ? squareAt(e) : -1;
    if (q < 0 || q === d.square || !attempt(d.square, q)) d.el.style.transform = at(d.square);
  };

  /* ── Tampilan ─────────────────────────────────────────────────────────── */
  const last = game.moves[game.moves.length - 1];
  const top: Seat = match && match.mode !== 'two' ? (match.me === 0 ? 1 : 0) : 1;
  const bottom: Seat = top === 0 ? 1 : 0;
  const status = (s: Seat): string => {
    if (!match || over || seat !== s) return match?.mode === 'bot' && match.me !== s ? `Tingkat ${levelName}` : `Bidak ${COLOURS[s].toLowerCase()}`;
    const warn = check ? 'Raja terancam. ' : '';
    if (match.mode === 'two' || s === match.me) {
      if (hint === null) return 'Mencari langkah yang bagus';
      if (hint) return 'Coba langkah yang menyala';
      if (picked >= 0) return targets.size > 0 ? 'Ketuk salah satu titik untuk jalan' : 'Bidak itu belum bisa jalan';
      if (game.moves.length < 2) return `Ketuk satu bidak ${COLOURS[s].toLowerCase()} untuk mulai`;
      return warn + (match.mode === 'two' ? 'Giliran jalan' : 'Giliran Anda');
    }
    return match.mode === 'bot' ? 'Sedang berpikir' : arriving ? 'Baru saja jalan' : 'Menunggu balasan';
  };
  const captured = (by: Seat) => {
    const foe = sideOfSeat(by === 0 ? 1 : 0);
    return FULL_SET.flatMap(([kind, full]) => {
      const left = pieces.filter(p => !p.gone && p.code === (kind | foe)).length;
      return Array.from({ length: Math.max(0, full - left) }, (_, i) => ({ key: `${kind}-${i}`, code: kind | foe }));
    });
  };
  const person = (s: Seat) => (
    <div className="agm-person" data-turn={(Boolean(match) && !over && seat === s) || undefined}>
      <span className="agm-person__face"><Art name={`catur-${s === 0 ? 'putih' : 'hijau'}-${s === 0 ? 'k' : 'n'}`} width={180} height={180} /></span>
      <span className="min-w-0"><b>{seatName(match, s, COLOURS)}</b><small>{status(s)}</small></span>
      <span className="agm-person__taken" aria-hidden="true">{captured(s).map(c => <Art key={c.key} name={artOf(c.code)} width={180} height={180} />)}</span>
      {bubble && s === top && <span className="agm-bubble">{bubble}</span>}
    </div>
  );
  const waiting = match?.mode === 'link' && !over && !arriving && seat !== match.me && game.moves.length > 0;
  const resultTitle = winner === null ? 'Remis' : match?.mode === 'two' ? `${COLOURS[winner]} menang` : winner === match?.me ? 'Anda menang' : match?.mode === 'bot' ? 'Komputer menang kali ini' : 'Rekan menang';
  const resultWhy = resigned !== null
    ? match?.mode === 'two' ? `${COLOURS[resigned]} menyerah.` : resigned === match?.me ? 'Anda menutup permainan ini.' : 'Rekan Anda menyerah.'
    : game.end && game.end.kind !== 'mat' ? DRAWS[game.end.kind] : `Skakmat dalam ${Math.ceil(game.moves.length / 2)} langkah.`;

  return (
    <section className="agg agm" data-waiting={waiting || undefined} aria-label="Catur">
      <GameHead>{person(top)}</GameHead>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />
      {note}

      <div className="agm-boardwrap">
        <div
          ref={board} className="agm-board" role="group" aria-label="Papan catur" data-mine={mine || undefined}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        >
          {SQUARES.map(q => {
            const c = position.board[q];
            const [x, y] = spot(q);
            const canGo = targets.has(q);
            return (
              <button
                key={q} type="button" className="agm-square" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}
                data-light={((q >> 4) + (q & 7)) % 2 === 0 || undefined}
                data-last={(last !== undefined && (from(last) === q || to(last) === q)) || undefined}
                data-picked={picked === q || undefined}
                data-hint={(hint && (hint.from === q || hint.to === q)) || undefined}
                data-go={canGo ? (c ? 'take' : 'free') : undefined}
                data-check={(kindOf(c) === KING && sideOf(c) === position.turn && inCheck(position)) || undefined}
                aria-label={`${squareName(q)}${c ? `, ${PIECE_NAMES[kindOf(c)]} ${COLOURS[seatOf(sideOf(c))].toLowerCase()}` : ''}${canGo ? ', bisa dituju' : ''}`}
                // Sentuhan sudah ditangani papan; klik tanpa penunjuk datang dari keyboard atau pembaca layar.
                onClick={e => { if (e.detail === 0) touch(q); }}
              />
            );
          })}
          {pieces.map(p => (
            <span key={p.key} className="agm-piece" data-piece={p.gone ? undefined : p.at} data-gone={p.gone || undefined} data-picked={(!p.gone && p.at === picked) || undefined} style={{ transform: at(p.at) }} aria-hidden="true">
              <Art name={artOf(p.code)} width={180} height={180} />
            </span>
          ))}
        </div>
      </div>

      {person(bottom)}
      {waiting && <SendPanel sent={match.sent === true} what="langkah" onSend={() => send('turn')} onQuiet={() => setSheet('quiet')} />}

      <div className="agm-tools">
        {match?.mode === 'link'
          ? <button type="button" className="ag-press" disabled={over} data-on={reaction >= 0 || undefined} onClick={() => setSheet('reaction')}><Line name="smile" />Reaksi</button>
          : <button type="button" className="ag-press" disabled={!canUndo} onClick={undo}><Line name="undo" />Urungkan</button>}
        {match?.mode === 'two'
          ? <button type="button" className="ag-press" onClick={() => setFlipped(f => !f)}><Line name="flip" />Putar papan</button>
          : <button type="button" className="ag-press" disabled={!mine || hint === null} data-on={Boolean(hint) || undefined} onClick={askHint}><Line name="hint" />Petunjuk</button>}
        {!match || over
          ? <button type="button" className="ag-press" onClick={() => setSheet(over ? 'result' : 'opponent')}><Line name="star" />{over ? 'Hasil' : 'Pilih lawan'}</button>
          : <button type="button" className="ag-press" onClick={() => setSheet('resign')}><Line name="flag" />Akhiri</button>}
      </div>

      <AgBottomSheet open={sheet === 'opponent'} onClose={() => { setSheet(null); if (!match) onExit(); }} title="Lawan komputer">
        <div className="agm-levels">
          {LEVELS.map(l => (
            <button key={l.id} type="button" className="ag-press" onClick={() => start('bot', l.id)}>
              <Art name={l.art} width={180} height={180} /><b>{l.title}</b><small>{l.hint}</small>
            </button>
          ))}
        </div>
        <p className="agm-sheet__label">Atau dengan rekan</p>
        <Choices<'two' | 'link'>
          items={[
            { id: 'two', icon: 'two', title: 'Berdua di satu HP' },
            { id: 'link', icon: 'send', title: 'Bergantian lewat WhatsApp', hint: 'Balas kapan sempat' },
          ]}
          onPick={mode => { start(mode, 'sedang'); if (mode === 'link') say('Jalan dulu, lalu kirim langkahnya ke rekan.'); }}
        />
        <AgButton variant="quiet" className="mt-2 w-full" onClick={() => setSheet('moves')}>Cara jalan tiap bidak</AgButton>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'moves'} onClose={() => setSheet('opponent')} title="Cara jalan bidak">
        <p className="agm-sheet__text">Kepung raja lawan sampai tidak bisa lari.</p>
        <ul className="agm-moves">
          {MOVES.map(([letter, name, how]) => <li key={letter}><Art name={`catur-putih-${letter}`} width={180} height={180} /><span><b>{name}</b>{how}</span></li>)}
        </ul>
        <div className="agm-sheet__actions"><AgButton onClick={() => setSheet('opponent')}>Mengerti</AgButton></div>
      </AgBottomSheet>
      <ReactionSheet open={sheet === 'reaction'} onClose={() => setSheet(null)} onPick={i => { setReaction(i); setSheet(null); say(`"${REACTIONS[i]}" ikut di kiriman berikutnya.`); }} />
      <QuietSheet
        open={sheet === 'quiet'} onClose={() => setSheet(null)}
        onPick={choice => {
          setSheet(null);
          if (!match) return;
          if (choice === 'remind') send('remind');
          if (choice === 'close') { dropMatch(agentId, 'catur', match.id); onExit(); }
          if (choice === 'bot') {
            dropMatch(agentId, 'catur', match.id);
            const kept: Match = { ...match, id: newMatchId(), mode: 'bot', level: 'sedang', sent: false };
            saveMatch(agentId, 'catur', kept);
            setMatch(kept);
          }
        }}
      />
      <AgBottomSheet open={sheet === 'resign'} onClose={() => setSheet(null)} title="Akhiri permainan ini?">
        <p className="agm-sheet__text">{match?.mode === 'two' ? `${COLOURS[seat]} dianggap menyerah.` : 'Lawan yang menang bila Anda menyerah. Keluar dari layar ini tidak menghapus permainan.'}</p>
        <div className="agm-sheet__actions">
          <AgButton onClick={() => setSheet(null)}>Lanjut main</AgButton>
          <AgButton variant="spark" onClick={giveUp}>Menyerah</AgButton>
        </div>
      </AgBottomSheet>
      <AgBottomSheet open={promoting !== null} onClose={() => { setPromoting(null); setPicked(-1); }} title="Pion jadi apa?">
        <div className="agm-promote">
          {[QUEEN, ROOK, BISHOP, KNIGHT].map(kind => (
            <button
              key={kind} type="button" className="ag-press" aria-label={PIECE_NAMES[kind]}
              onClick={() => {
                const move = promoting && legal.find(m => from(m) === promoting.from && to(m) === promoting.to && promotion(m) === kind);
                setPromoting(null);
                if (move && match) advance(match, game, move);
              }}
            >
              <Art name={artOf(kind | position.turn)} width={180} height={180} />
            </button>
          ))}
        </div>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'refused'} onClose={() => { setSheet(match ? null : 'opponent'); }} title={REFUSED[refusal].title}>
        <p className="agm-sheet__text">{REFUSED[refusal].body}</p>
        <div className="agm-sheet__actions"><AgButton onClick={() => setSheet(match ? null : 'opponent')}>{match ? 'Kembali ke papan' : 'Mulai permainan baru'}</AgButton></div>
      </AgBottomSheet>
      <AgBottomSheet open={sheet === 'result'} onClose={() => setSheet(null)} title={resultTitle}>
        <p className="agm-sheet__text">{resultWhy}</p>
        <div className="agm-sheet__actions">
          {match?.mode === 'link' && lastByMe && !match.sent && <AgButton onClick={() => send(resigned !== null ? 'resign' : 'over')}>Kirim hasilnya ke rekan</AgButton>}
          <AgButton variant={match?.mode === 'link' && lastByMe && !match.sent ? 'spark' : 'primary'} onClick={again}>{match?.mode === 'bot' ? 'Main lagi, tukar warna' : 'Main lagi'}</AgButton>
          <AgButton variant="quiet" onClick={() => { if (match) dropMatch(agentId, 'catur', match.id); setSheet('opponent'); }}>Ganti lawan</AgButton>
        </div>
      </AgBottomSheet>
    </section>
  );
};

export default Catur;
