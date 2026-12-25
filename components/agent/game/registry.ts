// Daftar game Agent App.
//
// Satu tempat untuk semua game. Layar daftar (ikon "Game" di Beranda) dan kartu
// di layar Order terkirim membaca daftar ini. Menambah game berikutnya: satu
// baris di sini, satu layar di AgentGame.tsx, dan satu alamat di agentRoutes.ts.
export type AgentGameId = 'catur' | 'tameng';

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
    id: 'catur',
    name: 'Catur',
    hook: { id: 'Catur: lawan komputer, kapan saja', en: 'Chess: play the computer any time' },
    pitch: 'Lawan komputer, dari santai sampai serius',
    meta: 'Sendiri, atau berdua dengan rekan',
    art: [{ src: '/art/game/catur-putih-n.webp', width: 180, height: 180, box: 82 }],
  },
  {
    id: 'tameng',
    name: 'Tameng Jalan',
    hook: {
      id: 'Tameng Jalan: pilih jaminan sebelum bahaya sampai',
      en: 'Tameng Jalan: pick the cover before the hazard arrives',
    },
    pitch: 'Pilih jaminan sebelum bahaya sampai ke mobil klien',
    meta: 'Sendiri, sekitar 2 menit',
    art: [
      { src: '/art/game/tameng.webp', width: 264, height: 288, box: 50 },
      { src: '/art/game/mobil-putih.webp', width: 420, height: 240, box: 120 },
    ],
  },
];

/** Teks kartu: satu game menyebut cara mainnya, lebih dari satu menyebut namanya. */
export function gamesLine(games: readonly AgentGameInfo[], en = false): string {
  if (games.length === 1) return en ? games[0].hook.en : games[0].hook.id;
  const names = games.map(g => g.name);
  const last = names.pop();
  const and = en ? 'and' : 'dan';
  return names.length === 1 ? `${names[0]} ${and} ${last}` : `${names.join(', ')}, ${and} ${last}`;
}

/** Benda di kartu: semua milik satu game, atau satu benda per game. */
export function gamesArt(games: readonly AgentGameInfo[]) {
  return games.length === 1 ? games[0].art : games.map(g => g.art[0]);
}
