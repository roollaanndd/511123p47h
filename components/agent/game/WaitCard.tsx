// Kartu "Sambil menunggu": satu-satunya pintu ke game, di Beranda di bawah kisi
// Produk dan Menu cepat, dan di layar Order terkirim. Letaknya selalu sama,
// tidak pernah muncul sendiri, dan tidak pernah menutupi pekerjaan.
import React from 'react';
import '../../../src/styles/agent-game.css';
import { Language } from '../../../types';
import { AGENT_GAMES, gamesArt, gamesLine, type AgentGameInfo } from './registry';

const WaitCard: React.FC<{
  lang: Language;
  onOpen: () => void;
  games?: readonly AgentGameInfo[];
}> = ({ lang, onOpen, games = AGENT_GAMES }) => {
  const en = lang === Language.EN;
  if (games.length === 0) return null;
  return (
    <button type="button" className="agg-card ag-press" onClick={onOpen}>
      <span className="agg-card__text">
        <span className="agg-card__title">{en ? 'While you wait' : 'Sambil menunggu'}</span>
        <span className="agg-card__line">{gamesLine(games, en)}</span>
      </span>
      <span className="agg-card__art" aria-hidden="true">
        <i /><i />
        <span className="agg-card__row">
          {gamesArt(games).map(a => (
            <img
              key={a.src} src={a.src} alt="" width={a.width} height={a.height} loading="lazy" decoding="async" draggable={false}
              style={{ width: a.box }}
            />
          ))}
        </span>
      </span>
    </button>
  );
};

export default WaitCard;
