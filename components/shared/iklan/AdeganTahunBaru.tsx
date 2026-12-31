import React from 'react';

/* Adegan Tahun Baru 2027: lapisan kertas dari kartu ucapan yang sudah disetujui
 * pemilik (30 Des 2026), kali ini digerakkan CSS. Malam terakhir 2026, mobil
 * melaju, angka 6 berbalik menjadi 7, lalu tirai malam naik dan matahari terbit.
 * Yang bergerak hanya transform dan opacity; tanpa gerak, yang tampil adalah
 * keadaan akhirnya. Letak tiap lapisan dalam persen dari bidang 360 x 436. */

const A = '/art/popup/tb-';
type Letak = [src: string, left: number, top: number, width: number];
const L = {
  fajar: ['fajar', 0, 0, 100], surya: ['surya', 25.972, 21.445, 49.167], awan: ['awan', 0, 25, 100], malam: ['malam', 0, 0, 100],
  gunung: ['gunung', 0, 37.615, 100], dua: ['angka-2a', 3.056, 30.849, 28.472], nol: ['angka-0', 23.056, 30.734, 33.333], duaLagi: ['angka-2b', 47.917, 30.849, 28.333],
  enam: ['angka-6', 67.639, 31.193, 31.25], tujuh: ['angka-7', 67.778, 31.078, 29.722], tengah: ['tengah', 0, 47.362, 100], dekat: ['dekat', 0, 54.358, 100],
  jalan: ['jalan', 0, 72.821, 100], depan: ['depan', 0, 86.009, 100],
} satisfies Record<string, Letak>;

export const GAMBAR_TAHUN_BARU: string[] = [
  ...Object.values(L).map(l => `${A}${l[0]}.webp`), '/art/melaju/mobil.webp', '/art/melaju/roda.webp',
];

const Lapis: React.FC<{ l: Letak; kelas?: string; i?: number }> = ({ l: [src, left, top, width], kelas = '', i }) => (
  <img src={`${A}${src}.webp`} alt="" draggable={false} className={`tb-lapis ${kelas}`}
    style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, ...(i === undefined ? {} : { ['--i' as string]: i }) }} />
);

/** Kelopak kertas dua sisi, dua belas dalam satu lingkaran. */
const Kembang: React.FC<{ x: number; y: number; r: number; mulai: number; luar: string; dalam: string }> = ({ x, y, r, mulai, luar, dalam }) => (
  <span className="tb-kembang" style={{ left: `${x}%`, top: `${y}%`, width: `${r * 2}%`, ['--mulai' as string]: `${mulai}s` }}>
    {[{ c: luar, a: 0, s: 1 }, { c: dalam, a: 15, s: 0.58 }].map(({ c, a, s }) => (
      <svg key={s} viewBox="-50 -50 100 100">
        {Array.from({ length: 12 }, (_, n) => (
          <g key={n} transform={`rotate(${n * 30 + a}) scale(${s})`}>
            <path d="M15 0C24-5.4 38-5 48 0C38 5 24 5.4 15 0Z" fill={c} /><path d="M15 0C24 5.4 38 5 48 0Z" fill="#0B2A17" fillOpacity=".15" />
          </g>
        ))}
      </svg>
    ))}
  </span>
);

/** Bulannya dibalik ke kiri supaya tidak tertutup tombol tutup; letak bintang mengikutinya. */
const BINTANG: Array<[number, number, number]> = [[90, 9.2, 0], [74.4, 20.2, 1.1], [58.3, 6.9, .5], [42.8, 21.1, 1.7], [92.8, 23.9, 2.2], [6.7, 27.1, .8]];
/** x, tunda, lama, lebar (persen), putar awal, letak diam (persen), warna, daun atau pita. */
const DAUN: Array<[number, number, number, number, number, number, string, boolean]> = [
  [6, 0, 6.4, 4.4, 20, 13, '#A9D65C', true], [14, 2.1, 7.2, 3.4, 70, 28, '#FFD45C', false], [24, .7, 5.8, 4.8, -30, 8, '#2F9A4C', true], [33, 3, 6.9, 3.2, 40, 18, '#FFFDF2', false],
  [42, 1.4, 7.6, 4.4, 110, 33, '#F4785C', true], [51, 0.3, 6.2, 3.4, -50, 25, '#FFB52E', false], [59, 2.5, 7, 4.6, 15, 6, '#FFD45C', true], [67, 1, 6.1, 3.2, 80, 29, '#FFFDF2', false],
  [75, 3.3, 7.4, 4.8, -20, 14, '#2F9A4C', true], [84, .5, 6.6, 4.2, 60, 8, '#A9D65C', true], [91, 1.9, 5.9, 3.4, -70, 22, '#F4785C', false], [96, 2.8, 7.1, 4.6, 35, 37, '#FFB52E', true],
];

const AdeganTahunBaru: React.FC<{ judulId: string; en: boolean }> = ({ judulId, en }) => (
  <div className="tb">
    <Lapis l={L.fajar} />
    <Lapis l={L.surya} kelas="tb-surya" />
    <Lapis l={L.awan} kelas="tb-awan" />
    <div className="tb-tirai">
      <Lapis l={L.malam} kelas="tb-malam" />
      {BINTANG.map(([x, y, t]) => (
        <svg key={x} className="tb-kelip" viewBox="-10 -10 20 20" style={{ left: `${x}%`, top: `${y / .7225}%`, animationDelay: `${t}s` }} aria-hidden="true">
          <path d="M0-10 2-2 10 0 2 2 0 10-2 2-10 0-2-2Z" fill="#FFF6D6" />
        </svg>
      ))}
    </div>
    <div aria-hidden="true">
      <Kembang x={76} y={20} r={14} mulai={.45} luar="#FFD45C" dalam="#FFF6E0" />
      <Kembang x={44} y={23} r={11} mulai={.95} luar="#A9D65C" dalam="#FFF6E0" />
      <Kembang x={58} y={11} r={10} mulai={1.5} luar="#F4785C" dalam="#FFD45C" />
      <Kembang x={50} y={20} r={18} mulai={2.05} luar="#FFB52E" dalam="#F4785C" />
      <Kembang x={11} y={29} r={9} mulai={2.45} luar="#F4785C" dalam="#FFF6E0" />
    </div>
    <h2 id={judulId} className="tb-judul">
      <span>{en ? 'Happy' : 'Selamat'}</span>{' '}<span>{en ? 'New Year' : 'Tahun Baru'}</span>{' '}<span className="pi-tersembunyi">2027</span>
    </h2>
    <Lapis l={L.gunung} />
    <Lapis l={L.dua} kelas="tb-angka" i={0} />
    <Lapis l={L.nol} kelas="tb-angka" i={1} />
    <Lapis l={L.duaLagi} kelas="tb-angka" i={2} />
    <Lapis l={L.enam} kelas="tb-enam" />
    <Lapis l={L.tujuh} kelas="tb-tujuh" />
    <Lapis l={L.tengah} />
    <Lapis l={L.dekat} />
    <Lapis l={L.jalan} />
    <div className="tb-gelap" />
    <i className="tb-lampu" style={{ left: '17.7%', top: '54.2%', width: '1.3%', height: '1.6%' }} />
    <i className="tb-lampu" style={{ left: '78.9%', top: '54.4%', width: '1.1%', height: '1.4%' }} />
    <i className="tb-lampu" style={{ left: '71.9%', top: '68.2%', width: '1.7%', height: '2.1%' }} />
    <div className="tb-mobil">
      <div className="tb-mobil__badan">
        <i className="tb-sorot" />
        <img src="/art/melaju/mobil.webp" alt="" draggable={false} />
        <img src="/art/melaju/roda.webp" alt="" draggable={false} className="tb-roda" style={{ left: '16.84%' }} />
        <img src="/art/melaju/roda.webp" alt="" draggable={false} className="tb-roda" style={{ left: '59.16%' }} />
      </div>
    </div>
    <Lapis l={L.depan} />
    <div className="tb-hujan" aria-hidden="true">
      {DAUN.map(([x, tunda, lama, lebar, putar, diam, warna, daun]) => (
        <span key={x} style={{ left: `${x}%`, width: `${lebar}%`, ['--tunda' as string]: `${4.1 + tunda}s`, ['--lama' as string]: `${lama}s`, ['--diam' as string]: `${diam}%`, ['--putar' as string]: `${putar}deg` }}>
          <svg viewBox="-12 -12 24 24">
            {daun
              ? <><path d="M-11 0C-5-6.6 5-6.6 11 0C5 6.6-5 6.6-11 0Z" fill={warna} /><path d="M-11 0C-5 6.6 5 6.6 11 0Z" fill="#0B2A17" fillOpacity=".15" /></>
              : <path d="M-10-3.4H10V3.4H-10Z" fill={warna} />}
          </svg>
        </span>
      ))}
    </div>
  </div>
);

export default AdeganTahunBaru;
