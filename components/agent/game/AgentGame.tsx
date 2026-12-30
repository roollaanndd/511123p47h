// Layar game Agent App: daftar (#game) dan tiap permainannya (#game-kuis,
// #game-catur, …). Alur fokus: tanpa dock, tombol tutup di bar atas.
//
// Kabar pekerjaan yang masuk selagi main (order, klaim, komisi) selalu lebih
// dulu: kabarnya tampil di atas, dan semua waktu yang berjalan berhenti.
import React from 'react';
import type { AgentGameId } from './registry';
import type { IncomingLink } from './link';
import GameHub from './GameHub';
import Catur from './Catur';
import KuisPuncak from './KuisPuncak';
import CariBeda from './CariBeda';
import TebakKata from './TebakKata';
import TumpukBalok from './TumpukBalok';
import TegelJadul from './TegelJadul';
import UlarKebun from './UlarKebun';
import Congklak from './Congklak';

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

const SCREENS: Record<AgentGameId, React.FC<GameScreenProps>> = { kuis: KuisPuncak, beda: CariBeda, kata: TebakKata, tumpuk: TumpukBalok, catur: Catur, tegel: TegelJadul, ular: UlarKebun, congklak: Congklak };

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
