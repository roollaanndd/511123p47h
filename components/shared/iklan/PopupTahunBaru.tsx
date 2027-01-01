import React from 'react';
import { LAMA_TAMPIL, type TempatPopup } from '../../../services/popupIklan';
import AdeganTahunBaru from './AdeganTahunBaru';
import PopupIklan, { type CaraTutup } from './PopupIklan';

export { GAMBAR_TAHUN_BARU as GAMBAR } from './AdeganTahunBaru';

/** Ucapan Tahun Baru 2027. Kalimatnya sama dengan kartu yang dikirim ke mitra. */
const PopupTahunBaru: React.FC<{
  en: boolean;
  tempat: TempatPopup;
  /** Di website HP yang belum memasang aplikasi: tombolnya membuka pemasangan. */
  onPasang?: () => void;
  onTutup: (cara: CaraTutup) => void;
}> = ({ en, tempat, onPasang, onTutup }) => (
  <PopupIklan judulId="pi-tahun-baru" detik={LAMA_TAMPIL['tahun-baru']} en={en} tempat={tempat} onTutup={onTutup} adegan={<AdeganTahunBaru judulId="pi-tahun-baru" en={en} />}>
    {tutup => (
      <>
        <p className="pi-dari"><img src="/logo-sm.png" alt="" width={20} height={23} />SurePath</p>
        <p className="pi-kalimat">
          {tempat === 'app'
            ? en ? 'The road ahead is wide open. May every step you take in 2027 bring good news.' : 'Jalan di depan terbuka lebar. Semoga setiap langkah Anda di 2027 membawa rezeki dan kabar baik.'
            : en ? 'The road ahead is wide open. May 2027 bring good news to you and your family.' : 'Jalan di depan terbuka lebar. Semoga 2027 membawa kabar baik untuk Anda dan keluarga.'}
        </p>
        <button type="button" className="pi-aksi" onClick={() => tutup(onPasang)}>
          {tempat === 'app' ? (en ? 'Start 2027' : 'Mulai 2027') : onPasang ? (en ? 'Install SurePath Apps' : 'Pasang SurePath Apps') : (en ? 'Continue to the website' : 'Lanjut ke website')}
        </button>
      </>
    )}
  </PopupIklan>
);

export default PopupTahunBaru;
