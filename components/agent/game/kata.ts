// Tebak Kata: aturan. Panjang katanya 3 sampai 10 huruf dan temanya terlihat.
// Kata hari ini sama untuk semua mitra karena dihitung dari tanggal WIB, tanpa
// server. Tantangan memberi kata tanpa habis, makin panjang tiap level.
import { THEMES } from './kataDaftar';

export const TRIES = 6;
export const SHORTEST = 3;
export const LONGEST = 10;

const THEME_OF = new Map<string, string>(THEMES.flatMap(([theme, words]) => words.split(/\s+/).map(w => [w, theme] as const)));
export const WORDS: readonly string[] = [...THEME_OF.keys()];
const BY_LENGTH: readonly (readonly string[])[] = Array.from({ length: LONGEST + 1 }, (_, n) => WORDS.filter(w => w.length === n));
export const wordsOf = (length: number): readonly string[] => BY_LENGTH[length] ?? [];
export const themeOf = (word: string): string => THEME_OF.get(word) ?? '';

export type Mark = 'pas' | 'ada' | 'tidak';

/** Menilai satu tebakan. Huruf yang muncul dua kali hanya dihitung sebanyak di katanya. */
export function judge(guess: string, word: string): Mark[] {
  const marks: Mark[] = Array.from({ length: word.length }, () => 'tidak');
  const left: string[] = [];
  for (let i = 0; i < word.length; i += 1) if (guess[i] === word[i]) marks[i] = 'pas'; else left.push(word[i]);
  for (let i = 0; i < word.length; i += 1) {
    if (marks[i] === 'pas') continue;
    const at = left.indexOf(guess[i]);
    if (at >= 0) { marks[i] = 'ada'; left.splice(at, 1); }
  }
  return marks;
}

/** Huruf yang sudah terbuka sejak awal: makin panjang katanya, makin banyak. */
export function openAt(word: string): number[] {
  const n = word.length;
  if (n <= 5) return [0];
  return n <= 7 ? [0, Math.floor(n / 2)] : [0, Math.floor(n / 3), Math.floor((n * 2) / 3)];
}
export const hintsFor = (word: string): number => (word.length >= 8 ? 2 : 1);

/** Tempat yang hurufnya sudah pasti: terbuka sejak awal, dibantu, atau sudah tepat ditebak. */
export function settledAt(word: string, guesses: readonly string[], hints: readonly number[]): Set<number> {
  const at = new Set([...openAt(word), ...hints]);
  for (const g of guesses) for (let i = 0; i < word.length; i += 1) if (g[i] === word[i]) at.add(i);
  return at;
}
/** Satu baris tebakan: huruf yang sudah pasti di tempatnya, sisanya diisi ketikan dari kiri. */
export function fillRow(word: string, settled: ReadonlySet<number>, typed: string): string[] {
  let next = 0;
  return Array.from(word, (letter, i) => { if (settled.has(i)) return letter; const t = typed[next] ?? ''; next += 1; return t; });
}

/** Penanda terbaik tiap huruf, untuk warna papan ketik. */
export function keyMarks(guesses: readonly string[], word: string, hints: readonly number[] = []): Record<string, Mark> {
  const rank: Record<Mark, number> = { tidak: 0, ada: 1, pas: 2 };
  const best: Record<string, Mark> = {};
  for (const i of [...openAt(word), ...hints]) best[word[i]] = 'pas';
  for (const g of guesses) judge(g, word).forEach((m, i) => { if (!best[g[i]] || rank[m] > rank[best[g[i]]]) best[g[i]] = m; });
  return best;
}

/** Tidak ada daftar kata yang harus dihafal: asal terbaca sebagai kata, boleh ditebak. */
export function refusal(guess: string, word: string, guesses: readonly string[]): string | null {
  if (guess.length < word.length) return `Lengkapi ${word.length} hurufnya`;
  if (!/[AIUEO]/.test(guess)) return 'Kata butuh huruf hidup';
  if (guesses.includes(guess)) return 'Kata itu sudah dicoba';
  return null;
}

/* ── Kata hari ini ──────────────────────────────────────────────────────── */

const DAY = 86_400_000;
/** Nomor hari menurut WIB. Hari ke-1 = 25 Desember 2026. */
export const dayNumber = (now: number): number => Math.floor((now + 7 * 3_600_000) / DAY) - Math.floor(Date.UTC(2026, 11, 25) / DAY) + 1;

/** Hari-hari pertama katanya selalu lima huruf; hasil yang sudah tersimpan harus tetap cocok. */
export const FIRST_DAYS: readonly string[] = ['DOMBA', 'GAJAH'];
/** Panjang kata bergantian, tidak pernah sama dua hari berturut-turut. */
const DAILY_LENGTHS = [6, 4, 7, 5, 8, 3, 9, 5, 6, 10, 4, 7] as const;
/** Urutan tetap yang sama di semua HP, per panjang kata; tiap kata muncul sekali sebelum berulang. */
const ORDER: readonly (readonly string[])[] = BY_LENGTH.map((words, n) => {
  let s = 20261225 + n * 7919;
  const o = words.filter(w => !FIRST_DAYS.includes(w));
  for (let i = o.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
});
export function wordOfDay(day: number): string {
  if (day <= FIRST_DAYS.length) return FIRST_DAYS[Math.max(0, day - 1)];
  const at = day - FIRST_DAYS.length - 1;
  const turn = at % DAILY_LENGTHS.length;
  const length = DAILY_LENGTHS[turn];
  // Panjang yang sama muncul beberapa kali dalam satu putaran, jadi dihitung pemakaiannya.
  const uses = DAILY_LENGTHS.filter(n => n === length).length;
  const before = DAILY_LENGTHS.slice(0, turn).filter(n => n === length).length;
  const words = ORDER[length];
  return words[(Math.floor(at / DAILY_LENGTHS.length) * uses + before) % words.length];
}

/* ── Tantangan ──────────────────────────────────────────────────────────── */

const LADDER = [3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10] as const;
const BEYOND = [6, 9, 5, 8, 7, 10] as const;
/** Panjang kata di satu level; sesudah level 14 panjangnya bergantian, tanpa akhir. */
export const lengthAt = (level: number): number => (level <= LADDER.length ? LADDER[Math.max(1, level) - 1] : BEYOND[(level - LADDER.length - 1) % BEYOND.length]);
/** Kata yang belum pernah keluar lebih dulu; bila sepanjang itu habis, yang paling lama keluar dipakai lagi. */
export function challengeWord(level: number, seen: readonly string[], random: () => number = Math.random): string {
  const pool = wordsOf(lengthAt(level));
  const fresh = pool.filter(w => !seen.includes(w));
  if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)];
  return pool.reduce((a, b) => (seen.indexOf(a) <= seen.indexOf(b) ? a : b));
}

/** Hasil untuk dibagikan: tanpa membocorkan katanya. */
export function shareText(day: number, guesses: readonly string[], won: boolean): string {
  const word = wordOfDay(day);
  return `Tebak Kata SurePath hari ke-${day} (${themeOf(word)}, ${word.length} huruf): ${won ? `ketemu di tebakan ke-${guesses.length}` : `belum ketemu setelah ${TRIES} tebakan`}. Kata hari ini sama untuk semua mitra. Berapa tebakan Anda?`;
}
