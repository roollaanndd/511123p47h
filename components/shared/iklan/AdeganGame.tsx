import React from 'react';
import '../../../src/styles/popup-game.css';

/* Adegan ajakan main: satu taman kertas dari gambar game yang sudah ada. Huruf
 * dibalik seperti Tebak Kata, balok ditumpuk, kuda catur melompat, ular makan
 * mangga, dan kancil tertawa. Delapan ubin di lantai, satu untuk tiap game.
 * Yang bergerak hanya transform dan opacity; tanpa gerak, yang tampil adalah
 * keadaan akhirnya. Letak dalam persen dari bidang 360 x 436. */

const A = '/art/game/';
const NAMA = ['latar-1', 'latar-2', 'latar-3', 'beda-awan-a', 'beda-layang-a', 'catur-putih-n', 'catur-hijau-p', 'ular-kepala', 'buah-mangga', 'tokoh-kancil',
  'ubin-1', 'ubin-2', 'ubin-3', 'ubin-4', 'ubin-5', 'ubin-6', 'ubin-7', 'ubin-8'] as const;
export const GAMBAR_GAME: string[] = NAMA.map(n => `${A}${n}.webp`);

const G: React.FC<{ n: (typeof NAMA)[number]; kelas: string; gaya?: React.CSSProperties }> = ({ n, kelas, gaya }) => (
  <img src={`${A}${n}.webp`} alt="" draggable={false} className={kelas} style={gaya} />
);
const v = (o: Record<string, string | number>) => o as React.CSSProperties;

/** Warna huruf setelah dibalik: hijau, putih, kuning. */
const HURUF = ['hijau', 'putih', 'kuning', 'hijau', 'putih', 'hijau', 'hijau', 'kuning'] as const;
const BALOK = ['#0E8A7D', '#E0A020', '#6FB52C', '#C9402A'];
/** Ubin kelima jatuh paling akhir dan menutup barisnya. */
const TERAKHIR = 4;
const RUAS = 9;

const Balok: React.FC<{ warna: string; kelas?: string; i: number }> = ({ warna, kelas = '', i }) => (
  <span className={`pg-balok ${kelas}`} style={v({ '--w': warna, '--i': i })}>{[0, 1, 2, 3, 4].map(n => <i key={n} />)}</span>
);

/** Muka kancil, satuan gambarnya 172 x 172 seperti di Tokoh.tsx. */
const MukaKancil: React.FC = () => (
  <svg viewBox="0 0 172 172" className="pg-muka" focusable="false">
    {[53, 113].map(x => <circle key={x} cx={x} cy="88" r="7" fill="#E5786A" opacity=".32" />)}
    <g className="pg-biasa">
      <g className="pg-kedip">{[63, 103].map(x => <g key={x}><circle cx={x} cy="71" r="9.5" fill="#23201C" /><circle cx={x - 3} cy="68" r="3.2" fill="#fff" /></g>)}</g>
      <path className="pg-garis" d="M73 104q10 9 20 0" />
    </g>
    <g className="pg-tawa">
      {[63, 103].map(x => <path key={x} className="pg-garis" d={`M${x - 9.5} 74q9.5-14 19 0`} />)}
      <path d="M69 100h28q-1 21-14 21t-14-21Z" fill="#7A2B22" /><path d="M75 116q8-8 16 0q-8 8-16 0Z" fill="#E58B8B" />
    </g>
  </svg>
);

const AdeganGame: React.FC<{ judulId: string; en: boolean }> = ({ judulId, en }) => {
  const kata = en ? 'PLAYTIME' : 'MAINDULU';
  return (
    <div className="pg">
      <h2 id={judulId} className="pi-tersembunyi">{en ? 'Play time' : 'Main dulu'}</h2>
      <div aria-hidden="true">
        <i className="pg-surya" />
        <G n="beda-awan-a" kelas="pg-awan" gaya={v({ left: '61%', top: '33%', width: '19%', '--t': '9s' })} />
        <span className="pg-layang">
          <svg viewBox="0 0 60 300"><path d="M30 0C56 60 4 130 22 200C32 240 24 270 20 300" fill="none" stroke="#fff" strokeWidth="1.6" /></svg>
          <G n="beda-layang-a" kelas="" />
        </span>

        <span className="pg-bukit pg-bukit--1"><G n="latar-1" kelas="" /></span>
        <span className="pg-menara">
          {BALOK.map((w, i) => <Balok key={w} warna={w} i={i} />)}
          <Balok warna="#F7F4EA" i={4} kelas="pg-balok--jatuh" />
        </span>
        <span className="pg-bukit pg-bukit--2"><G n="latar-2" kelas="" /></span>
        <G n="catur-hijau-p" kelas="pg-pion" />
        <span className="pg-kuda"><G n="catur-putih-n" kelas="" /></span>
        <span className="pg-bukit pg-bukit--3"><G n="latar-3" kelas="" /></span>

        <G n="buah-mangga" kelas="pg-mangga" />
        <span className="pg-ular">
          {Array.from({ length: RUAS }, (_, i) => <i key={i} className="pg-ruas" style={v({ '--i': RUAS - i })} />)}
          <span className="pg-ruas pg-kepala" style={v({ '--i': 0 })}><G n="ular-kepala" kelas="" /></span>
        </span>
        <span className="pg-kancil"><span><G n="tokoh-kancil" kelas="" /><MukaKancil /></span></span>

        <span className="pg-lantai">
          {Array.from({ length: 8 }, (_, i) => (
            <G key={i} n={`ubin-${i + 1}` as (typeof NAMA)[number]} kelas={`pg-ubin${i === TERAKHIR ? ' pg-ubin--akhir' : ''}`} gaya={v({ '--i': i })} />
          ))}
        </span>

        <span className="pg-huruf">
          {[...kata].map((h, i) => (
            <span key={i} className="pg-keping" style={v({ '--i': i })}><span><b>{h}</b><b data-warna={HURUF[i]}>{h}</b></span></span>
          ))}
        </span>
      </div>
    </div>
  );
};

export default AdeganGame;
