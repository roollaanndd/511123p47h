// Level dan lencana untuk semua game: aturan. Tiap permainan memberi bintang,
// bintang menaikkan level, dan pencapaian tertentu membuka lencana. Bintang bukan
// koin: tidak bisa ditukar, tidak bernilai uang, dan hanya tersimpan di HP ini.
import type { AgentGameId } from './registry';

/** Yang baru saja terjadi di sebuah permainan. */
export type GameEvent =
  | { game: 'kuis'; right: number; top: boolean; chances: number }
  /** Satu gambar selesai; `round` nomor gambarnya dalam sekali main. */
  | { game: 'beda'; round: number }
  | { game: 'kata'; won: boolean; tries: number; length: number; daily: boolean; streak: number; level: number }
  | { game: 'tumpuk'; height: number }
  | { game: 'catur'; result: 'menang' | 'remis' | 'kalah'; level: 'santai' | 'sedang' | 'serius' | null }
  | { game: 'tegel'; rows: number; most: number }
  | { game: 'ular'; eaten: number; length: number; level: number }
  | { game: 'congklak'; result: 'menang' | 'remis' | 'kalah'; level: 'santai' | 'sedang' | 'serius' | null; margin: number };

export type BadgeId =
  | 'puncak' | 'tegak' | 'jeli' | 'elang' | 'sekali' | 'panjang' | 'pekan' | 'tangga' | 'menara' | 'bintang'
  | 'kura' | 'kancil' | 'hantu' | 'lantai' | 'tiga' | 'istana' | 'lumbung' | 'raja' | 'meliuk' | 'kebun' | 'semua' | 'seratus';
export interface Badge { id: BadgeId; game: AgentGameId | null; name: string; how: string }

/** Urutan di lembar lencana. Gambarnya /art/game/lencana-<id>.webp. */
export const BADGES: readonly Badge[] = [
  { id: 'puncak', game: 'kuis', name: 'Sampai Puncak', how: 'Capai bendera di Kuis Puncak' },
  { id: 'tegak', game: 'kuis', name: 'Tanpa Terpeleset', how: 'Capai bendera tanpa salah' },
  { id: 'jeli', game: 'beda', name: 'Mata Jeli', how: '5 gambar Cari Beda sekali main' },
  { id: 'elang', game: 'beda', name: 'Mata Elang', how: '12 gambar Cari Beda sekali main' },
  { id: 'sekali', game: 'kata', name: 'Tebakan Jitu', how: 'Ketemu di tebakan ke-1 atau ke-2' },
  { id: 'panjang', game: 'kata', name: 'Kata Raksasa', how: 'Tebak kata 10 huruf' },
  { id: 'pekan', game: 'kata', name: 'Tujuh Hari', how: 'Kata hari ini ketemu 7 hari beruntun' },
  { id: 'tangga', game: 'kata', name: 'Pendaki Kata', how: 'Capai level 15 di Tantangan' },
  { id: 'menara', game: 'tumpuk', name: 'Menara Kota', how: 'Tumpuk Balok 25 lantai' },
  { id: 'bintang', game: 'tumpuk', name: 'Menyentuh Bintang', how: 'Tumpuk Balok 60 lantai' },
  { id: 'kura', game: 'catur', name: 'Kalahkan Kura-kura', how: 'Menang Catur tingkat santai' },
  { id: 'kancil', game: 'catur', name: 'Kalahkan Kancil', how: 'Menang Catur tingkat sedang' },
  { id: 'hantu', game: 'catur', name: 'Kalahkan Burung Hantu', how: 'Menang Catur tingkat serius' },
  { id: 'lantai', game: 'tegel', name: 'Tukang Tegel', how: '20 baris Tegel Jadul sekali main' },
  { id: 'tiga', game: 'tegel', name: 'Tiga Sekaligus', how: 'Penuhi 3 baris dengan satu tegel' },
  { id: 'istana', game: 'tegel', name: 'Lantai Istana', how: '75 baris Tegel Jadul sekali main' },
  { id: 'lumbung', game: 'congklak', name: 'Lumbung Penuh', how: 'Menang Congklak' },
  { id: 'raja', game: 'congklak', name: 'Raja Congklak', how: 'Menang Congklak tingkat serius' },
  { id: 'meliuk', game: 'ular', name: 'Ular Panjang', how: 'Ular sepanjang 30 petak' },
  { id: 'kebun', game: 'ular', name: 'Panen Raya', how: 'Capai tingkat 10 di Ular Kebun' },
  { id: 'semua', game: null, name: 'Coba Semua', how: 'Mainkan semua game' },
  { id: 'seratus', game: null, name: 'Seratus Bintang', how: 'Kumpulkan 100 bintang' },
];
export const BADGE_IDS: ReadonlySet<string> = new Set(BADGES.map(b => b.id));

export interface Climbed { stars: number; played: AgentGameId[]; badges: BadgeId[] }
export const NOTHING: Climbed = { stars: 0, played: [], badges: [] };

/** Bintang yang dibutuhkan untuk naik dari satu level: makin tinggi makin banyak, lalu tetap 100. */
const stepAt = (level: number) => Math.min(100, 5 + level * 5);
const TITLES = ['Kaki Bukit', 'Jalan Setapak', 'Pos Satu', 'Pos Dua', 'Hutan Pinus', 'Padang Bunga', 'Tepi Kawah', 'Punggung Bukit', 'Di Atas Awan', 'Puncak'] as const;
export interface Rank { level: number; title: string; /** Bintang di level ini dan yang dibutuhkan. */ have: number; need: number }
export function rankOf(stars: number): Rank {
  let level = 1, left = stars;
  while (left >= stepAt(level)) { left -= stepAt(level); level += 1; }
  const past = level - TITLES.length;
  return { level, title: past <= 0 ? TITLES[level - 1] : `Puncak ke-${past + 1}`, have: left, need: stepAt(level) };
}

const VERSUS = { santai: 5, sedang: 10, serius: 20 } as const;
const versus = (result: 'menang' | 'remis' | 'kalah', level: keyof typeof VERSUS | null): number => {
  if (level === null) return 2;
  return result === 'menang' ? VERSUS[level] : result === 'remis' ? Math.ceil(VERSUS[level] / 2) : 1;
};
/** Bintang untuk satu kejadian. */
export function starsFor(e: GameEvent): number {
  switch (e.game) {
    case 'kuis': return Math.floor(e.right / 2) + (e.top ? 4 : 0);
    case 'beda': return e.round >= 7 ? 3 : e.round >= 4 ? 2 : 1;
    case 'kata': return e.won ? (e.tries <= 2 ? 3 : e.tries <= 4 ? 2 : 1) + (e.length >= 8 ? 1 : 0) + (e.daily ? 2 : 0) : 0;
    case 'tumpuk': return Math.floor(e.height / 5);
    case 'tegel': return Math.floor(e.rows / 4);
    case 'ular': return Math.floor(e.eaten / 4);
    default: return versus(e.result, e.level);
  }
}

const when = (yes: boolean, id: BadgeId): BadgeId[] => (yes ? [id] : []);
function earned(e: GameEvent): BadgeId[] {
  switch (e.game) {
    case 'kuis': return [...when(e.top, 'puncak'), ...when(e.top && e.chances === 3, 'tegak')];
    case 'beda': return [...when(e.round >= 5, 'jeli'), ...when(e.round >= 12, 'elang')];
    case 'kata': return [...when(e.won && e.tries <= 2, 'sekali'), ...when(e.won && e.length === 10, 'panjang'), ...when(e.streak >= 7, 'pekan'), ...when(e.level >= 15, 'tangga')];
    case 'tumpuk': return [...when(e.height >= 25, 'menara'), ...when(e.height >= 60, 'bintang')];
    case 'tegel': return [...when(e.rows >= 20, 'lantai'), ...when(e.most >= 3, 'tiga'), ...when(e.rows >= 75, 'istana')];
    case 'ular': return [...when(e.length >= 30, 'meliuk'), ...when(e.level >= 10, 'kebun')];
    case 'catur': return e.result === 'menang' && e.level !== null ? [({ santai: 'kura', sedang: 'kancil', serius: 'hantu' } as const)[e.level]] : [];
    default: return e.result === 'menang' && e.level !== null ? ['lumbung', ...when(e.level === 'serius', 'raja')] : [];
  }
}

export interface Reward { gained: number; before: Rank; after: Rank; badges: BadgeId[] }
/** Menghitung hasil satu kejadian. Semua game yang ada harus dicoba untuk lencana "Coba Semua". */
export function climb(c: Climbed, e: GameEvent, games: number): { next: Climbed; reward: Reward } {
  const gained = starsFor(e);
  const stars = c.stars + gained;
  const played = c.played.includes(e.game) ? c.played : [...c.played, e.game];
  const badges = [...earned(e), ...(played.length >= games ? ['semua' as const] : []), ...(stars >= 100 ? ['seratus' as const] : [])].filter(b => !c.badges.includes(b));
  return { next: { stars, played, badges: [...c.badges, ...badges] }, reward: { gained, before: rankOf(c.stars), after: rankOf(stars), badges } };
}
