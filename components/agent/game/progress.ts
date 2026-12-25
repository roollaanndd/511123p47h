// Kemajuan game di HP ini, per akun. Isinya hanya angka permainan: tidak ada
// nama, nomor, atau data klien. Bila HP menolak menyimpan (mode privat), game
// tetap bisa dimainkan, hanya tidak bisa dilanjutkan nanti.
import { MATCH_ID, MATCH_TEXT, readMatch, type Level, type LinkGameId, type Match, type MatchMode } from './link';
import { QUESTIONS } from './soalKuis';
import { LENGTH, TRIES } from './kata';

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

export interface WordProgress { day: number; guesses: string[]; hinted: boolean; /** Hari terakhir yang berhasil ditebak, dan berapa hari beruntun. */ lastWin: number; streak: number }
export function loadWord(agentId: string): WordProgress {
  const raw = readLight('kata', agentId);
  const word = new RegExp(`^[A-Z]{${LENGTH}}$`);
  const guesses = Array.isArray(raw.guesses) ? raw.guesses.filter((x): x is string => typeof x === 'string' && word.test(x)).slice(0, TRIES) : [];
  return { day: count(raw.day), guesses, hinted: raw.hinted === true, lastWin: count(raw.lastWin), streak: count(raw.streak) };
}
export const saveWord = (agentId: string, p: WordProgress) => writeLight('kata', agentId, p);

export const loadTower = (agentId: string): number => count(readLight('tumpuk', agentId).best);
export const saveTower = (agentId: string, best: number) => writeLight('tumpuk', agentId, { best });
