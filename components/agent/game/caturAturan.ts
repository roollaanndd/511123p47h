// Aturan catur dan lawan komputer, ditulis sendiri untuk SurePath: tanpa pustaka,
// tanpa jaringan. Dipakai di layar, di worker, dan untuk memeriksa langkah yang
// datang lewat tautan.
//
// Papan 0x88: petak = baris * 16 + kolom, baris 0 = baris 8 (atas, sisi hijau).
// Langkah = asal | tujuan << 7 | promosi << 14 | tanda << 17, dengan tanda
// 1 makan, 3 en passant, 4 rokade, 8 pion maju dua petak.

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export type Side = 0 | 8;
export const WHITE: Side = 0;
export const GREEN: Side = 8;
export type ChessLevel = 'santai' | 'sedang' | 'serius';

export interface Position {
  board: Uint8Array;
  turn: Side;
  /** Hak rokade: 1 K, 2 Q, 4 k, 8 q. */
  castling: number;
  /** Petak en passant, -1 bila tidak ada. */
  ep: number;
  /** Setengah langkah sejak makan atau pion maju. */
  clock: number;
  /** Petak raja putih dan hijau. */
  kings: [number, number];
}

export type ChessEnd =
  | { kind: 'mat'; winner: Side }
  | { kind: 'pat' | 'lima-puluh' | 'kurang-bidak' | 'tiga-kali' };

const OFF = 0x88;
const RAYS: Record<number, number[]> = {
  [KNIGHT]: [-33, -31, -18, -14, 14, 18, 31, 33],
  [BISHOP]: [-17, -15, 15, 17],
  [ROOK]: [-16, -1, 1, 16],
  [QUEEN]: [-17, -16, -15, -1, 1, 15, 16, 17],
  [KING]: [-17, -16, -15, -1, 1, 15, 16, 17],
};
const LETTERS = ' pnbrqk';
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const kindOf = (piece: number) => piece & 7;
export const sideOf = (piece: number) => (piece & 8) as Side;
export const from = (m: number) => m & 127;
export const to = (m: number) => (m >> 7) & 127;
export const promotion = (m: number) => (m >> 14) & 7;
export const flags = (m: number) => m >> 17;
const pack = (f: number, t: number, promo = 0, flag = 0) => f | (t << 7) | (promo << 14) | (flag << 17);
const other = (s: Side) => (s ^ 8) as Side;

export function parseFen(fen = START): Position {
  const [rows, turn, castling, ep, clock] = fen.split(' ');
  const p: Position = { board: new Uint8Array(128), turn: turn === 'w' ? WHITE : GREEN, castling: 0, ep: -1, clock: Number(clock) || 0, kings: [0, 0] };
  rows.split('/').forEach((row, y) => {
    let x = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') { x += Number(c); continue; }
      const kind = LETTERS.indexOf(c.toLowerCase());
      const side = c === c.toLowerCase() ? GREEN : WHITE;
      p.board[y * 16 + x] = kind | side;
      if (kind === KING) p.kings[side >> 3] = y * 16 + x;
      x += 1;
    }
  });
  'KQkq'.split('').forEach((c, i) => { if (castling.includes(c)) p.castling |= 1 << i; });
  if (ep && ep !== '-') p.ep = (8 - Number(ep[1])) * 16 + ep.charCodeAt(0) - 97;
  return p;
}

export const clonePosition = (p: Position): Position => ({ ...p, board: p.board.slice(), kings: [p.kings[0], p.kings[1]] });

/** Sidik posisi: papan, giliran, hak rokade, dan en passant. */
export function keyOf(p: Position): string {
  let k = '';
  for (let i = 0; i < 128; i += 1) {
    if (i & OFF) { i += 7; continue; }
    k += p.board[i].toString(16);
  }
  return `${k}${p.turn}${p.castling}${p.ep}`;
}

function attacked(p: Position, square: number, by: Side): boolean {
  const { board } = p;
  for (const d of by === WHITE ? [15, 17] : [-15, -17]) if (!((square + d) & OFF) && board[square + d] === (PAWN | by)) return true;
  for (const d of RAYS[KNIGHT]) if (!((square + d) & OFF) && board[square + d] === (KNIGHT | by)) return true;
  for (const d of RAYS[KING]) if (!((square + d) & OFF) && board[square + d] === (KING | by)) return true;
  for (const [rays, slider] of [[RAYS[BISHOP], BISHOP], [RAYS[ROOK], ROOK]] as const) {
    for (const d of rays) {
      for (let t = square + d; !(t & OFF); t += d) {
        const c = board[t];
        if (!c) continue;
        if (c === (slider | by) || c === (QUEEN | by)) return true;
        break;
      }
    }
  }
  return false;
}
export const inCheck = (p: Position, side: Side = p.turn) => attacked(p, p.kings[side >> 3], other(side));

/** Langkah yang mungkin, belum memeriksa apakah raja sendiri terancam. */
function pseudoMoves(p: Position, capturesOnly = false): number[] {
  const out: number[] = [];
  const { board, turn } = p;
  for (let f = 0; f < 128; f += 1) {
    if (f & OFF) { f += 7; continue; }
    const c = board[f];
    if (!c || sideOf(c) !== turn) continue;
    const kind = kindOf(c);
    if (kind === PAWN) {
      const step = turn === WHITE ? -16 : 16;
      const last = turn === WHITE ? 0 : 7;
      const home = turn === WHITE ? 6 : 1;
      for (const t of [f + step - 1, f + step + 1]) {
        if (t & OFF) continue;
        if (board[t] && sideOf(board[t]) !== turn) {
          if (t >> 4 === last) for (const q of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push(pack(f, t, q, 1));
          else out.push(pack(f, t, 0, 1));
        } else if (t === p.ep) out.push(pack(f, t, 0, 3));
      }
      const t = f + step;
      if (!board[t]) {
        if (t >> 4 === last) for (const q of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push(pack(f, t, q));
        else if (!capturesOnly) {
          out.push(pack(f, t));
          if (f >> 4 === home && !board[t + step]) out.push(pack(f, t + step, 0, 8));
        }
      }
      continue;
    }
    for (const d of RAYS[kind]) {
      for (let t = f + d; !(t & OFF); t += d) {
        const hit = board[t];
        if (hit) { if (sideOf(hit) !== turn) out.push(pack(f, t, 0, 1)); break; }
        if (!capturesOnly) out.push(pack(f, t));
        if (kind === KNIGHT || kind === KING) break;
      }
    }
  }
  if (!capturesOnly) {
    const y = turn === WHITE ? 112 : 0;
    const foe = other(turn);
    const [short, long] = turn === WHITE ? [1, 2] : [4, 8];
    const safe = (...squares: number[]) => squares.every(x => !attacked(p, y + x, foe));
    if (p.castling & short && !board[y + 5] && !board[y + 6] && safe(4, 5, 6)) out.push(pack(y + 4, y + 6, 0, 4));
    if (p.castling & long && !board[y + 1] && !board[y + 2] && !board[y + 3] && safe(4, 3, 2)) out.push(pack(y + 4, y + 2, 0, 4));
  }
  return out;
}

/** Hak rokade yang tersisa setelah petak ini disentuh. */
const RIGHTS = new Uint8Array(128).fill(15);
RIGHTS[0] = 7; RIGHTS[4] = 3; RIGHTS[7] = 11; RIGHTS[112] = 13; RIGHTS[116] = 12; RIGHTS[119] = 14;

interface Undo { move: number; captured: number; piece: number; castling: number; ep: number; clock: number }
const rookHop = (f: number, t: number) => (t > f ? [t + 1, t - 1] : [t - 2, t + 1]);

/** Menjalankan langkah di tempat. Kembaliannya dipakai `unmake`. */
export function make(p: Position, move: number): Undo {
  const { board, turn } = p;
  const f = from(move), t = to(move), flag = flags(move), piece = board[f];
  const undo: Undo = { move, captured: board[t], piece, castling: p.castling, ep: p.ep, clock: p.clock };
  board[f] = 0;
  board[t] = promotion(move) ? promotion(move) | turn : piece;
  if (flag === 3) board[t + (turn === WHITE ? 16 : -16)] = 0;
  if (flag === 4) { const [a, z] = rookHop(f, t); board[z] = board[a]; board[a] = 0; }
  if (kindOf(piece) === KING) p.kings[turn >> 3] = t;
  p.castling &= RIGHTS[f] & RIGHTS[t];
  p.ep = flag === 8 ? (f + t) >> 1 : -1;
  p.clock = kindOf(piece) === PAWN || undo.captured || flag === 3 ? 0 : p.clock + 1;
  p.turn = other(turn);
  return undo;
}

function unmake(p: Position, u: Undo): void {
  const { board } = p;
  const f = from(u.move), t = to(u.move), flag = flags(u.move);
  const turn = other(p.turn);
  board[f] = u.piece;
  board[t] = u.captured;
  if (flag === 3) board[t + (turn === WHITE ? 16 : -16)] = PAWN | other(turn);
  if (flag === 4) { const [a, z] = rookHop(f, t); board[a] = board[z]; board[z] = 0; }
  if (kindOf(u.piece) === KING) p.kings[turn >> 3] = f;
  p.castling = u.castling; p.ep = u.ep; p.clock = u.clock; p.turn = turn;
}

/** Langkah sah, urutannya selalu sama: dipakai juga untuk menulis tautan. */
export function legalMoves(p: Position): number[] {
  const side = p.turn;
  return pseudoMoves(p).filter(m => {
    const u = make(p, m);
    const ok = !inCheck(p, side);
    unmake(p, u);
    return ok;
  }).sort((a, b) => a - b);
}

/** Jumlah posisi sampai kedalaman tertentu, untuk menguji aturan dengan angka baku. */
export function perft(p: Position, depth: number): number {
  if (depth === 0) return 1;
  const side = p.turn;
  let n = 0;
  for (const m of pseudoMoves(p)) {
    const u = make(p, m);
    if (!inCheck(p, side)) n += perft(p, depth - 1);
    unmake(p, u);
  }
  return n;
}

function tooFewPieces(p: Position): boolean {
  const left: Array<[kind: number, colour: number]> = [];
  for (let i = 0; i < 128; i += 1) {
    if (i & OFF) { i += 7; continue; }
    const kind = kindOf(p.board[i]);
    if (kind && kind !== KING) left.push([kind, (i + (i >> 4)) & 1]);
  }
  if (left.length === 0) return true;
  if (left.length === 1) return left[0][0] === KNIGHT || left[0][0] === BISHOP;
  return left.every(([kind, colour]) => kind === BISHOP && colour === left[0][1]);
}

/** `null` selama permainan masih jalan. `history` memuat posisi sekarang juga. */
export function endOf(p: Position, history: readonly string[] = [], moves = legalMoves(p)): ChessEnd | null {
  if (moves.length === 0) return inCheck(p) ? { kind: 'mat', winner: other(p.turn) } : { kind: 'pat' };
  if (p.clock >= 100) return { kind: 'lima-puluh' };
  if (tooFewPieces(p)) return { kind: 'kurang-bidak' };
  const now = keyOf(p);
  if (history.filter(k => k === now).length >= 3) return { kind: 'tiga-kali' };
  return null;
}

/* ── Permainan dan bentuk teksnya ───────────────────────────────────────── */

export interface ChessGame {
  position: Position;
  moves: number[];
  history: string[];
  /** Isi tautan: urutan nomor langkah sah, hanya huruf dan angka. */
  text: string;
  end: ChessEnd | null;
}

export function newGame(): ChessGame {
  const position = parseFen();
  return { position, moves: [], history: [keyOf(position)], text: '', end: null };
}

// Satu langkah = nomornya di daftar langkah sah. Di bawah 58 cukup satu huruf,
// selebihnya dua huruf. Tanpa tanda baca, jadi tautannya tidak terpotong di pesan.
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ONE = 58;
const encode = (i: number) => (i < ONE ? DIGITS[i] : DIGITS[ONE + Math.floor((i - ONE) / 62)] + DIGITS[(i - ONE) % 62]);

/** Permainan baru sesudah satu langkah sah; langkah yang tidak sah menghasilkan `null`. */
export function play(game: ChessGame, move: number): ChessGame | null {
  if (game.end) return null;
  const index = legalMoves(game.position).indexOf(move);
  if (index < 0) return null;
  const position = clonePosition(game.position);
  make(position, move);
  const history = [...game.history, keyOf(position)];
  return { position, moves: [...game.moves, move], history, text: game.text + encode(index), end: endOf(position, history) };
}

/** Permainan yang sama tanpa beberapa langkah terakhir. */
export function rewind(game: ChessGame, count: number): ChessGame {
  return game.moves.slice(0, Math.max(0, game.moves.length - count)).reduce((g, m) => play(g, m) ?? g, newGame());
}

/** Memutar ulang dari awal; `null` bila ada satu saja langkah yang tidak sah. */
export function replay(text: string): ChessGame | null {
  let game = newGame();
  for (let i = 0; i < text.length;) {
    let index = DIGITS.indexOf(text[i]);
    if (index < 0) return null;
    i += 1;
    if (index >= ONE) {
      const low = i < text.length ? DIGITS.indexOf(text[i]) : -1;
      if (low < 0) return null;
      index = ONE + (index - ONE) * 62 + low;
      i += 1;
    }
    const move = game.end ? undefined : legalMoves(game.position)[index];
    const next = move === undefined ? null : play(game, move);
    if (!next) return null;
    game = next;
  }
  return game;
}

/* ── Lawan komputer: alpha-beta, quiescence, tabel transposisi ──────────── */

const VALUE = [0, 100, 320, 335, 500, 950, 0];
const table = (s: string) => s.trim().split(/\s+/).map(Number);
const PLACE: Record<number, number[]> = {
  [PAWN]: table('0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 12 14 22 32 32 22 14 12 5 6 12 27 27 12 6 5 0 0 4 24 24 -6 0 0 5 -4 -8 2 2 -12 -4 5 4 10 10 -22 -22 12 10 4 0 0 0 0 0 0 0 0'),
  [KNIGHT]: table('-50 -38 -30 -30 -30 -30 -38 -50 -38 -18 0 4 4 0 -18 -38 -30 4 12 16 16 12 4 -30 -30 4 16 22 22 16 4 -30 -30 2 16 20 20 16 2 -30 -30 6 12 14 14 12 6 -30 -38 -18 0 6 6 0 -18 -38 -50 -36 -28 -28 -28 -28 -36 -50'),
  [BISHOP]: table('-18 -10 -10 -10 -10 -10 -10 -18 -10 2 0 0 0 0 2 -10 -10 0 6 10 10 6 0 -10 -10 6 6 12 12 6 6 -10 -10 2 12 12 12 12 2 -10 -10 10 10 8 8 10 10 -10 -10 12 2 4 4 2 12 -10 -18 -10 -14 -10 -10 -14 -10 -18'),
  [ROOK]: table('4 4 6 8 8 6 4 4 10 14 16 16 16 16 14 10 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -4 0 2 4 4 2 0 -4 -6 0 2 6 6 2 0 -6 -4 -4 4 12 12 6 -4 -4'),
  [QUEEN]: table('-18 -8 -8 -4 -4 -8 -8 -18 -8 0 0 2 2 0 0 -8 -8 0 5 6 6 5 0 -8 -4 0 6 7 7 6 0 -4 -4 0 6 7 7 6 0 -4 -8 4 5 5 5 5 2 -8 -8 0 4 3 3 0 0 -8 -18 -8 -8 -2 -4 -8 -8 -18'),
  [KING]: table('-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -22 -22 -20 -20 -10 16 16 -4 -8 -8 -6 18 18 18 32 12 -4 2 8 36 22'),
};
const KING_LATE = table('-50 -36 -28 -20 -20 -28 -36 -50 -28 -16 -6 2 2 -6 -16 -28 -26 -4 22 30 30 22 -4 -26 -26 -4 30 38 38 30 -4 -26 -26 -6 28 36 36 28 -6 -26 -26 -8 18 26 26 18 -8 -26 -28 -24 0 2 2 0 -24 -28 -50 -30 -26 -24 -24 -26 -30 -50');

function evaluate(p: Position): number {
  let score = 0, weight = 0, kingEarly = 0, kingLate = 0;
  const bishops = [0, 0];
  const pawns = [new Int8Array(8), new Int8Array(8)];
  for (let i = 0; i < 128; i += 1) {
    if (i & OFF) { i += 7; continue; }
    const c = p.board[i];
    if (!c) continue;
    const kind = kindOf(c), side = c >> 3, y = i >> 4, x = i & 7;
    const at = side ? (7 - y) * 8 + x : y * 8 + x;
    const sign = side ? -1 : 1;
    if (kind === KING) { kingLate += sign * KING_LATE[at]; kingEarly += sign * PLACE[KING][at]; continue; }
    score += sign * (VALUE[kind] + PLACE[kind][at]);
    if (kind === PAWN) pawns[side][x] += 1; else weight += VALUE[kind];
    if (kind === BISHOP) bishops[side] += 1;
  }
  const early = Math.min(1, weight / 5200);
  score += kingEarly * early + kingLate * (1 - early);
  if (bishops[0] > 1) score += 28;
  if (bishops[1] > 1) score -= 28;
  for (let x = 0; x < 8; x += 1) {
    for (const side of [0, 1]) {
      const n = pawns[side][x];
      const bad = side ? 1 : -1;
      if (n > 1) score += bad * 14 * (n - 1);
      if (n && !pawns[side][x - 1] && !pawns[side][x + 1]) score += bad * 11;
    }
  }
  return Math.round(p.turn === WHITE ? score : -score) + 8;
}

function ordered(p: Position, moves: number[], first?: number): number[] {
  const rank = (m: number) => {
    if (m === first) return 1e6;
    const captured = flags(m) & 1 ? 1e4 + 10 * VALUE[kindOf(p.board[to(m)]) || PAWN] - VALUE[kindOf(p.board[from(m)])] / 10 : 0;
    return captured + (promotion(m) ? 9e3 + promotion(m) : 0);
  };
  return moves.map(m => [rank(m), m]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

const LEVELS: Record<ChessLevel, { depth: number; ms: number; noise: number }> = {
  santai: { depth: 1, ms: 250, noise: 130 },
  sedang: { depth: 3, ms: 900, noise: 28 },
  serius: { depth: 12, ms: 1100, noise: 0 },
};
const MATE = 1e5;
const FAR = 1e9;
/** 0 = nilai pasti, 1 = batas bawah, 2 = batas atas. */
interface Stored { depth: number; value: number; move: number; bound: 0 | 1 | 2 }

/** Langkah terbaik menurut komputer; `null` bila tidak ada langkah sah. */
export function think(game: ChessGame, level: ChessLevel, random: () => number = Math.random, now: () => number = Date.now): number | null {
  const p = clonePosition(game.position);
  const legal = legalMoves(p);
  if (legal.length <= 1) return legal[0] ?? null;
  const { depth: maxDepth, ms, noise } = LEVELS[level];
  const deadline = now() + ms;
  const seen = new Map<string, Stored>();
  const trail = game.history.slice(-12);
  let nodes = 0;
  let out = false;

  const quiet = (alpha: number, beta: number): number => {
    let v = evaluate(p);
    if (v >= beta) return beta;
    let a = Math.max(alpha, v);
    const side = p.turn;
    for (const m of ordered(p, pseudoMoves(p, true))) {
      const u = make(p, m);
      if (inCheck(p, side)) { unmake(p, u); continue; }
      v = -quiet(-beta, -a);
      unmake(p, u);
      if (v >= beta) return beta;
      if (v > a) a = v;
    }
    return a;
  };

  const search = (wanted: number, alpha: number, beta: number, ply: number): number => {
    nodes += 1;
    if (!(nodes & 1023) && now() > deadline) out = true;
    if (out) return 0;
    const key = keyOf(p);
    if (trail.includes(key) || p.clock >= 100) return 0;
    const check = inCheck(p);
    const depth = check ? wanted + 1 : wanted;
    if (depth <= 0) return quiet(alpha, beta);
    const hit = seen.get(key);
    if (hit && hit.depth >= depth) {
      if (hit.bound === 0 || (hit.bound === 1 && hit.value >= beta) || (hit.bound === 2 && hit.value <= alpha)) return hit.value;
    }
    const side = p.turn;
    let a = alpha, best = -FAR, bestMove = 0, tried = 0;
    trail.push(key);
    for (const m of ordered(p, pseudoMoves(p), hit?.move)) {
      const u = make(p, m);
      if (inCheck(p, side)) { unmake(p, u); continue; }
      tried += 1;
      let v: number;
      if (tried === 1) v = -search(depth - 1, -beta, -a, ply + 1);
      else {
        const less = tried > 6 && depth > 2 && !check && !(flags(m) & 1) ? 1 : 0;
        v = -search(depth - 1 - less, -a - 1, -a, ply + 1);
        if (v > a && (less || v < beta)) v = -search(depth - 1, -beta, -a, ply + 1);
      }
      unmake(p, u);
      if (out) break;
      if (v > best) { best = v; bestMove = m; }
      if (v > a) a = v;
      if (a >= beta) break;
    }
    trail.pop();
    if (out) return 0;
    if (!tried) return check ? -MATE + ply : 0;
    if (seen.size > 2e5) seen.clear();
    seen.set(key, { depth, value: best, move: bestMove, bound: best <= alpha ? 2 : best >= beta ? 1 : 0 });
    return best;
  };

  let ranked: Array<[value: number, move: number]> = ordered(p, legal).map(m => [0, m]);
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const round: typeof ranked = [];
    let a = -FAR;
    for (const [, m] of ranked) {
      const u = make(p, m);
      // Tingkat yang memakai acak butuh nilai pasti untuk semua langkah.
      const v = -search(depth - 1, -FAR, noise ? FAR : -a, 1);
      unmake(p, u);
      if (out) break;
      round.push([v, m]);
      if (v > a) a = v;
    }
    if (out) {
      // Putaran terpotong tetap berguna bila langkah pertamanya masih yang terbaik atau ada yang lebih baik.
      if (!noise && round.length > 0) {
        round.sort((x, y) => y[0] - x[0]);
        const done = new Set(round.map(r => r[1]));
        ranked = [...round, ...ranked.filter(r => !done.has(r[1]))];
      }
      break;
    }
    ranked = round.sort((x, y) => y[0] - x[0]);
    if (ranked[0][0] > MATE - 1e4) return ranked[0][1];
  }
  if (!noise) return ranked[0][1];
  return ranked.map(([v, m]) => [v + random() * noise, m]).sort((x, y) => y[0] - x[0])[0][1];
}
