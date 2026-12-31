import React from 'react';
import { LAMA_TAMPIL } from '../../../services/popupIklan';
import AdeganGame from './AdeganGame';
import PopupIklan, { type CaraTutup } from './PopupIklan';

export { GAMBAR_GAME as GAMBAR } from './AdeganGame';

/** Ajakan main, hanya di Apps Mitra. Tidak menjanjikan hadiah: gamenya untuk mengisi waktu. */
const PopupGame: React.FC<{ en: boolean; onMain: () => void; onTutup: (cara: CaraTutup) => void }> = ({ en, onMain, onTutup }) => (
  <PopupIklan judulId="pi-game" detik={LAMA_TAMPIL.game} en={en} tempat="app" onTutup={onTutup} adegan={<AdeganGame judulId="pi-game" en={en} />}>
    {tutup => (
      <>
        <p className="pi-kalimat">
          {en ? 'Waiting for news from a client? There are 8 quick games in the Game menu, from chess to congklak.' : 'Sambil menunggu kabar klien, ada 8 game singkat di menu Game, dari catur sampai congklak.'}
        </p>
        <button type="button" className="pi-aksi" onClick={() => tutup(onMain)}>{en ? 'Open Game' : 'Buka Game'}</button>
      </>
    )}
  </PopupIklan>
);

export default PopupGame;
