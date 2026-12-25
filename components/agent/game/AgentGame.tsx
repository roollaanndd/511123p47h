// Layar game Agent App: daftar (#game) dan tiap permainannya (#game-catur,
// #game-tameng). Alur fokus: tanpa dock, tombol tutup di bar atas.
//
// Kabar pekerjaan yang masuk selagi main (order, klaim, komisi) selalu lebih
// dulu: Tameng Jalan berhenti, dan di papan kabarnya tampil di atas.
import React from 'react';
import type { AgentGameId } from './registry';
import type { IncomingLink } from './link';
import GameHub from './GameHub';
import Catur from './Catur';
import TamengJalan from './TamengJalan';

/** Yang harus dibuka layar game: giliran dari tautan, atau pilihan lawan untuk permainan baru. */
export type GameOpening = IncomingLink | 'baru';

export interface GameNews {
  id: string;
  title: string;
  body?: string;
}

export interface GameScreenProps {
  agentId: string;
  /** Kembali ke daftar game. */
  onExit: () => void;
  news: GameNews | null;
  onOpenNews: () => void;
  onDismissNews: () => void;
  /** Menunggu sampai layarnya mengambil. Kosong = lanjut permainan terakhir. */
  opening: GameOpening | null;
  onOpened: () => void;
}

const SCREENS: Record<AgentGameId, React.FC<GameScreenProps>> = { tameng: TamengJalan, catur: Catur };

const AgentGame: React.FC<GameScreenProps & {
  /** Kosong = daftar game. */
  game: AgentGameId | null;
  onOpenGame: (game: AgentGameId, opening?: GameOpening) => void;
}> = ({ game, onOpenGame, ...rest }) => {
  if (!game) return <GameHub agentId={rest.agentId} news={rest.news} onOpenNews={rest.onOpenNews} onDismissNews={rest.onDismissNews} onOpenGame={onOpenGame} />;
  const Screen = SCREENS[game];
  return <Screen {...rest} />;
};

export default AgentGame;
