// Kemajuan game di HP ini, per akun. Isinya hanya angka permainan: tidak ada
// nama, nomor, atau data klien. Bila HP menolak menyimpan (mode privat), game
// tetap bisa dimainkan, hanya tidak bisa dilanjutkan nanti.
import { MATCH_ID, MATCH_TEXT, readMatch, type Level, type LinkGameId, type Match, type MatchMode } from './link';
import { readTrip, type Trip } from './tameng';

const PREFIX = 'surepath:agent-game:tameng:';

export interface TamengProgress {
  best: number;
  /** Main tanpa batas waktu. */
  calm: boolean;
  trip: Trip | null;
}

const EMPTY: TamengProgress = { best: 0, calm: false, trip: null };

export function loadTameng(agentId: string): TamengProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFIX + agentId) ?? 'null') as Record<string, unknown> | null;
    if (!raw || raw.version !== 1) return { ...EMPTY };
    const best = typeof raw.best === 'number' && Number.isFinite(raw.best) && raw.best > 0 ? Math.floor(raw.best) : 0;
    return { best, calm: raw.calm === true, trip: readTrip(raw.trip) };
  } catch {
    return { ...EMPTY };
  }
}

export function saveTameng(agentId: string, progress: TamengProgress): void {
  try {
    localStorage.setItem(PREFIX + agentId, JSON.stringify({ version: 1, ...progress }));
  } catch { /* mode privat atau penyimpanan penuh */ }
}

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
