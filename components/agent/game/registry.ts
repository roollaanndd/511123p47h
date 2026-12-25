// Daftar game Agent App.
//
// Satu tempat untuk semua game. Kartu "Sambil menunggu" di Beranda dan di layar
// Order terkirim membaca daftar ini, jadi menambah game berikutnya cukup satu
// baris di sini dan satu layar di AgentGame.tsx. Kartunya sendiri tidak diubah.
export type AgentGameId = 'tameng';

export interface AgentGameInfo {
  id: AgentGameId;
  name: string;
  /** Satu kalimat tentang permainannya, dipakai kartu selama gamenya baru satu. */
  hook: { id: string; en: string };
  /** Benda kertas di kartu, dari kiri ke kanan. Game kedua dan seterusnya memakai yang pertama saja. */
  art: ReadonlyArray<{ src: string; width: number; height: number; box: number }>;
}

export const AGENT_GAMES: readonly AgentGameInfo[] = [
  {
    id: 'tameng',
    name: 'Tameng Jalan',
    hook: {
      id: 'Tameng Jalan: pilih jaminan sebelum bahaya sampai',
      en: 'Tameng Jalan: pick the cover before the hazard arrives',
    },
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
