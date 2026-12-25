// Layar game Agent App (#game). Alur fokus: tanpa dock, tombol tutup di bar atas.
//
// Kabar pekerjaan yang masuk selagi main (order, klaim, komisi) tidak menumpuk
// di atas layar: gamenya berhenti dan kabarnya tampil di panel bawah, jadi
// pekerjaan selalu lebih dulu dan permainannya bisa dilanjutkan.
import React from 'react';
import type { AgentGameId } from './registry';
import TamengJalan from './TamengJalan';

export interface GameNews {
  id: string;
  title: string;
  body?: string;
}

export interface GameScreenProps {
  agentId: string;
  onExit: () => void;
  news: GameNews | null;
  onOpenNews: () => void;
  onDismissNews: () => void;
}

const SCREENS: Record<AgentGameId, React.FC<GameScreenProps>> = { tameng: TamengJalan };

const AgentGame: React.FC<GameScreenProps & { game?: AgentGameId }> = ({ game = 'tameng', ...rest }) => {
  const Screen = SCREENS[game];
  return <Screen {...rest} />;
};

export default AgentGame;
