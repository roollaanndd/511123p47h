// Daftar game Agent App.
//
// Satu tempat untuk semua game. Layar daftar (ikon "Game" di Beranda) dan kartu
// di layar Order terkirim membaca daftar ini. Menambah game berikutnya: satu
// baris di sini, satu layar di AgentGame.tsx, dan satu alamat di agentRoutes.ts.
export type AgentGameId = 'kuis' | 'beda' | 'kata' | 'tumpuk' | 'catur';

export interface AgentGameInfo {
  id: AgentGameId;
  name: string;
  /** Satu baris di daftar game. */
  pitch: string;
  /** Satu kalimat tentang permainannya, dipakai kartu selama gamenya baru satu. */
  hook: { id: string; en: string };
  /** Baris kedua di daftar game: dengan siapa dan berapa lama. */
  meta: string;
  /** Benda kertas di kartu, dari kiri ke kanan. Game kedua dan seterusnya memakai yang pertama saja. */
  art: ReadonlyArray<{ src: string; width: number; height: number; box: number }>;
}

export const AGENT_GAMES: readonly AgentGameInfo[] = [
  {
    id: 'kuis',
    name: 'Kuis Puncak',
    hook: { id: 'Kuis Puncak: 12 soal sampai ke bendera', en: 'Kuis Puncak: 12 questions to the flag' },
    pitch: 'Jawab 12 soal untuk sampai ke bendera',
    meta: 'Tanpa batas waktu',
    art: [{ src: '/art/game/beda-pendaki.webp', width: 101, height: 183, box: 42 }],
  },
  {
    id: 'beda',
    name: 'Cari Beda',
    hook: { id: 'Cari Beda: temukan 5 perbedaan', en: 'Cari Beda: spot 5 differences' },
    pitch: 'Temukan 5 perbedaan di dua gambar',
    meta: 'Selalu baru',
    art: [{ src: '/art/game/beda-rumah-a.webp', width: 211, height: 189, box: 74 }],
  },
  {
    id: 'kata',
    name: 'Tebak Kata',
    hook: { id: 'Tebak Kata: satu kata tiap hari', en: 'Tebak Kata: one word a day' },
    pitch: 'Tebak satu kata 5 huruf tiap hari',
    meta: 'Kata baru tiap hari',
    art: [{ src: '/art/game/beda-layang-a.webp', width: 103, height: 186, box: 40 }],
  },
  {
    id: 'tumpuk',
    name: 'Tumpuk Balok',
    hook: { id: 'Tumpuk Balok: satu ketukan, setinggi mungkin', en: 'Tumpuk Balok: one tap, as high as you can' },
    pitch: 'Satu ketukan, setinggi mungkin',
    meta: 'Sebentar saja',
    art: [{ src: '/art/game/beda-gedung-a.webp', width: 148, height: 307, box: 40 }],
  },
  {
    id: 'catur',
    name: 'Catur',
    hook: { id: 'Catur: lawan komputer, kapan saja', en: 'Chess: play the computer any time' },
    pitch: 'Lawan komputer, dari santai sampai serius',
    meta: 'Bisa dengan rekan',
    art: [{ src: '/art/game/catur-putih-n.webp', width: 180, height: 180, box: 82 }],
  },
];

/** Teks kartu: satu game menyebut cara mainnya, beberapa menyebut namanya, banyak cukup dua nama. */
export function gamesLine(games: readonly AgentGameInfo[], en = false): string {
  if (games.length === 1) return en ? games[0].hook.en : games[0].hook.id;
  const and = en ? 'and' : 'dan';
  const names = games.map(g => g.name);
  if (names.length > 3) return `${names[0]}, ${names[1]}, ${and} ${names.length - 2} ${en ? 'more games' : 'game lain'}`;
  const last = names.pop();
  return names.length === 1 ? `${names[0]} ${and} ${last}` : `${names.join(', ')}, ${and} ${last}`;
}

/** Benda di kartu: semua milik satu game, atau satu benda per game, paling banyak tiga. */
export function gamesArt(games: readonly AgentGameInfo[]) {
  return games.length === 1 ? games[0].art : games.slice(0, 3).map(g => g.art[0]);
}
