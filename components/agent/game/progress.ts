// Kemajuan game di HP ini, per akun. Isinya hanya angka permainan: tidak ada
// nama, nomor, atau data klien. Bila HP menolak menyimpan (mode privat), game
// tetap bisa dimainkan, hanya tidak bisa dilanjutkan nanti.
import { MATCH_ID, MATCH_TEXT, readMatch, type Level, type LinkGameId, type Match, type MatchMode } from './link';
import { QUESTIONS } from './soalKuis';
import { TRIES, wordOfDay, WORDS, hintsFor, SHORTEST, LONGEST } from './kata';
import { BADGE_IDS, climb, NOTHING, type BadgeId, type Climbed, type GameEvent, type Reward } from './naik';
import { AGENT_GAMES, type AgentGameId } from './registry';
import { readBoard, type TegelBoard } from './tegel';
import { readTable, type Table } from './congklakAturan';
import { readGarden, type Garden } from './ularAturan';

/* ── Catur: permainan yang masih jalan ──────────────────────────────────── */

const matchKey = (game: LinkGameId, agentId: string) => `surepath:agent-game:${game}:${agentId}`;
const MODES: readonly MatchMode[] = ['bot', 'two', 'link'];
const LEVELS: readonly Level[] = ['santai', 'sedang', 'serius'];
/** Satu permainan di HP ini (komputer atau berdua) dan lima dengan rekan. */
const MAX_LINK = 5;

function readSaved(raw: unknown): Match | null {
  const m = raw as Partial<Match> | null;
  if (!m || typeof m !== 'object') return null;
  if (typeof m.id !== 'string' || !MATCH_ID.test(m.id) || typeof m.text !== 'string' || !MATCH_TEXT.test(m.text)) return null;
  if (!MODES.includes(m.mode as MatchMode) || !LEVELS.includes(m.level as Level) || (m.me !== 0 && m.me !== 1)) return null;
  return readMatch(m.text) ? { id: m.id, mode: m.mode as MatchMode, level: m.level as Level, me: m.me, text: m.text, sent: m.sent === true } : null;
}

/** Permainan di HP ini, yang terakhir dibuka lebih dulu. Yang rusak diabaikan. */
export function loadMatches(agentId: string, game: LinkGameId): Match[] {
  try {
    const raw = JSON.parse(localStorage.getItem(matchKey(game, agentId)) ?? 'null') as { version?: unknown; matches?: unknown } | null;
    if (raw?.version !== 1 || !Array.isArray(raw.matches)) return [];
    return raw.matches.slice(0, MAX_LINK + 1).map(m => readSaved(m)).filter((m): m is Match => m !== null);
  } catch {
    return [];
  }
}

function writeMatches(agentId: string, game: LinkGameId, matches: Match[]): void {
  try {
    localStorage.setItem(matchKey(game, agentId), JSON.stringify({ version: 1, matches }));
  } catch { /* mode privat atau penyimpanan penuh */ }
}

/** Menyimpan di urutan pertama. Permainan lokal yang lama diganti, yang dengan rekan dibatasi lima. */
export function saveMatch(agentId: string, game: LinkGameId, match: Match): void {
  const rest = loadMatches(agentId, game).filter(m => m.id !== match.id && (match.mode === 'link' || m.mode === 'link'));
  const local = [match, ...rest].filter(m => m.mode !== 'link').slice(0, 1);
  const linked = [match, ...rest].filter(m => m.mode === 'link').slice(0, MAX_LINK);
  writeMatches(agentId, game, match.mode === 'link' ? [...linked.slice(0, 1), ...local, ...linked.slice(1)] : [...local, ...linked]);
}

export function dropMatch(agentId: string, game: LinkGameId, id: string): void {
  writeMatches(agentId, game, loadMatches(agentId, game).filter(m => m.id !== id));
}

/* ── Game ringan: hanya skor terbaik dan yang perlu untuk melanjutkan ───── */

const lightKey = (game: string, agentId: string) => `surepath:agent-game:${game}:${agentId}`;
function readLight(game: string, agentId: string): Record<string, unknown> {
  try {
    const raw = JSON.parse(localStorage.getItem(lightKey(game, agentId)) ?? 'null') as Record<string, unknown> | null;
    return raw && typeof raw === 'object' && raw.version === 1 ? raw : {};
  } catch { return {}; }
}
function writeLight(game: string, agentId: string, value: object): void {
  try { localStorage.setItem(lightKey(game, agentId), JSON.stringify({ version: 1, ...value })); } catch { /* mode privat atau penyimpanan penuh */ }
}
const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e7 ? v : 0);

export interface QuizProgress { best: number; /** Soal yang sudah muncul, terbaru di belakang. */ seen: string[] }
const QUESTION_IDS = new Set(QUESTIONS.map(q => q.id));
export function loadQuiz(agentId: string): QuizProgress {
  const raw = readLight('kuis', agentId);
  const seen = Array.isArray(raw.seen) ? raw.seen.filter((x): x is string => typeof x === 'string' && QUESTION_IDS.has(x)) : [];
  return { best: count(raw.best), seen: [...new Set(seen)] };
}
export const saveQuiz = (agentId: string, p: QuizProgress) => writeLight('kuis', agentId, p);

export interface SpotProgress { best: number; calm: boolean }
export function loadSpot(agentId: string): SpotProgress {
  const raw = readLight('beda', agentId);
  return { best: count(raw.best), calm: raw.calm === true };
}
export const saveSpot = (agentId: string, p: SpotProgress) => writeLight('beda', agentId, p);

/** Satu kata yang sedang ditebak: tebakannya dan tempat huruf yang dibantu. */
export interface WordRun { word: string; guesses: string[]; hints: number[] }
export interface WordProgress {
  day: number; guesses: string[]; hints: number[];
  /** Hari terakhir yang berhasil ditebak, dan berapa hari beruntun. */
  lastWin: number; streak: number;
  /** Tantangan: level sekarang, kata yang sudah keluar (terbaru di belakang), dan kata yang belum selesai. */
  level: number; seen: string[]; run: WordRun | null;
}
const KNOWN_WORDS = new Set(WORDS);
const readGuesses = (raw: unknown, word: string): string[] => (Array.isArray(raw)
  ? raw.filter((x): x is string => typeof x === 'string' && x.length === word.length && /^[A-Z]+$/.test(x)).slice(0, TRIES) : []);
const readHints = (raw: unknown, word: string): number[] => (Array.isArray(raw)
  ? raw.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < word.length).slice(0, hintsFor(word)) : []);
export function loadWord(agentId: string): WordProgress {
  const raw = readLight('kata', agentId);
  const day = count(raw.day);
  const today = day > 0 ? wordOfDay(day) : '';
  const r = raw.run as Partial<WordRun> | null | undefined;
  const word = r && typeof r.word === 'string' && KNOWN_WORDS.has(r.word) && r.word.length >= SHORTEST && r.word.length <= LONGEST ? r.word : null;
  return {
    day, guesses: readGuesses(raw.guesses, today), hints: readHints(raw.hints, today), lastWin: count(raw.lastWin), streak: count(raw.streak),
    level: Math.max(1, count(raw.level)),
    seen: Array.isArray(raw.seen) ? raw.seen.filter((x): x is string => typeof x === 'string' && KNOWN_WORDS.has(x)).slice(-400) : [],
    run: word ? { word, guesses: readGuesses(r!.guesses, word), hints: readHints(r!.hints, word) } : null,
  };
}
export const saveWord = (agentId: string, p: WordProgress) => writeLight('kata', agentId, p);

export const loadTower = (agentId: string): number => count(readLight('tumpuk', agentId).best);
export const saveTower = (agentId: string, best: number) => writeLight('tumpuk', agentId, { best });

/* ── Tegel Jadul, Ular Kebun, dan Congklak: yang terbaik dan permainan yang belum selesai ─ */

export interface TegelProgress { best: number; calm: boolean; board: TegelBoard | null }
export function loadTegel(agentId: string): TegelProgress {
  const raw = readLight('tegel', agentId);
  return { best: count(raw.best), calm: raw.calm === true, board: readBoard(raw.board) };
}
export const saveTegel = (agentId: string, p: TegelProgress) => writeLight('tegel', agentId, p);

export interface SnakeProgress { best: number; calm: boolean; garden: Garden | null }
export function loadSnake(agentId: string): SnakeProgress {
  const raw = readLight('ular', agentId);
  return { best: count(raw.best), calm: raw.calm === true, garden: readGarden(raw.garden) };
}
export const saveSnake = (agentId: string, p: SnakeProgress) => writeLight('ular', agentId, p);

export interface CongklakProgress { wins: number; level: Level; table: Table | null }
export function loadCongklak(agentId: string): CongklakProgress {
  const raw = readLight('congklak', agentId);
  return { wins: count(raw.wins), level: LEVELS.includes(raw.level as Level) ? raw.level as Level : 'santai', table: readTable(raw.table) };
}
export const saveCongklak = (agentId: string, p: CongklakProgress) => writeLight('congklak', agentId, p);

/* ── Catur: waktu tiap langkah ──────────────────────────────────────────── */

/** Detik untuk tiap langkah; 0 = tanpa waktu. */
export const CLOCKS = [30, 60, 0] as const;
export type Clock = (typeof CLOCKS)[number];
export function loadClock(agentId: string): Clock {
  const raw = readLight('catur-waktu', agentId);
  return CLOCKS.includes(raw.seconds as Clock) ? raw.seconds as Clock : 60;
}
export const saveClock = (agentId: string, seconds: Clock) => writeLight('catur-waktu', agentId, { seconds });

/* ── Level dan lencana ──────────────────────────────────────────────────── */

const GAME_IDS = new Set<string>(AGENT_GAMES.map(g => g.id));
/** Yang sudah bermain sebelum ada level tidak mulai dari nol: rekor lamanya dihitung sekali. */
function fromRecords(agentId: string): Climbed {
  const quiz = loadQuiz(agentId).best, spot = loadSpot(agentId).best, tower = loadTower(agentId), word = loadWord(agentId);
  const past: GameEvent[] = [];
  if (quiz > 0) past.push({ game: 'kuis', right: Math.min(12, Math.floor(quiz / 250)), top: false, chances: 0 });
  for (let round = 1; round <= Math.min(spot, 30); round += 1) past.push({ game: 'beda', round });
  if (word.lastWin > 0) past.push({ game: 'kata', won: true, tries: 6, length: 5, daily: true, streak: word.streak, level: 1 });
  if (tower > 0) past.push({ game: 'tumpuk', height: Math.min(tower, 200) });
  return past.reduce((c, e) => climb(c, e, AGENT_GAMES.length).next, NOTHING);
}
export function loadClimbed(agentId: string): Climbed {
  const raw = readLight('naik', agentId);
  if (raw.version !== 1) return fromRecords(agentId);
  return {
    stars: count(raw.stars),
    played: Array.isArray(raw.played) ? [...new Set(raw.played.filter((x): x is AgentGameId => typeof x === 'string' && GAME_IDS.has(x)))] : [],
    badges: Array.isArray(raw.badges) ? [...new Set(raw.badges.filter((x): x is BadgeId => typeof x === 'string' && BADGE_IDS.has(x)))] : [],
  };
}
/** Mencatat satu kejadian dan mengembalikan yang didapat, untuk ditampilkan. */
export function earn(agentId: string, event: GameEvent): Reward {
  const { next, reward } = climb(loadClimbed(agentId), event, AGENT_GAMES.length);
  writeLight('naik', agentId, next);
  return reward;
}
