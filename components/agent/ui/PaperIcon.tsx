// Ikon kertas berlapis Agent App (v2.80.0).
//
// Satu keluarga dengan bukit di Beranda: tiap ikon dipotong dari empat lembar.
//   1 lembar belakang (terang)   2 lembar utama (tengah)
//   3 lembar depan (gelap)       4 potongan aksen (putih atau emas)
// Saat ditekan lembarnya merenggang, lalu tiap ikon memainkan geraknya sendiri:
// payung berayun, mobil melaju, panah perpanjangan berputar. Geraknya hanya
// transform dan mati pada prefers-reduced-motion. Gaya: agent-icons.css.
//
// Dipakai lewat <AgIcon paper />, jadi gambar unggahan admin tetap menang.
// Ikon kecil di dalam teks dan tombol tetap memakai garis satu warna.
import React, { useEffect } from 'react';

type Tone = readonly [light: string, mid: string, dark: string, darkOnNight: string];
const HUTAN: Tone = ['#A9D672', '#3E9A52', '#0F4A2A', '#1F7044'];
const SURYA: Tone = ['#FFDC93', '#F2A93B', '#B0600A', '#D98A1E'];
const BATA: Tone = ['#FFCBB8', '#EE7B57', '#A23A1E', '#C9522F'];
const JADE: Tone = ['#A9E4D6', '#2FA58C', '#0B5748', '#167C68'];
const UNGU: Tone = ['#DACBF4', '#8B66CA', '#47297F', '#6A45B0'];
const LANGIT: Tone = ['#B8DEF8', '#4393D3', '#14497A', '#2368A8'];

const EMAS = '#F0B53C';
const PUTIH = '#FFFFFF';
const P1 = 'var(--p1)';
const P2 = 'var(--p2)';
const P3 = 'var(--p3)';

/** Gerak khas saat diketuk. */
export type PaperMove = 'lompat' | 'putar' | 'melaju' | 'ayun' | 'naik' | 'turun' | 'denyut' | 'coret';

interface PaperDrawing {
  tone: Tone;
  move: PaperMove;
  /** Empat lembar, dari belakang ke depan. */
  sheets: readonly [React.ReactNode, React.ReactNode, React.ReactNode, React.ReactNode];
}

const line = (d: string, stroke = PUTIH, width = 2.6) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
const sheet = 'M10 2.5h10.5L27 9v17a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V5.5a3 3 0 0 1 3-3z';
const sheetBack = <rect x="4.5" y="4.5" width="19" height="24.5" rx="3" transform="rotate(-8 14 17)" fill={P1} />;
const sheetFold = <path d="M20.5 2.5 27 9h-4.5a2 2 0 0 1-2-2z" fill={P3} />;
const disc = (r = 14.5) => <circle cx="16" cy="16" r={r} fill={P1} />;
const heart = 'M16 28.5S3 21.5 3 12.3A6.8 6.8 0 0 1 16 8.6a6.8 6.8 0 0 1 13 3.7c0 9.2-13 16.2-13 16.2z';
const noteAndPocket: readonly [React.ReactNode, React.ReactNode, React.ReactNode] = [
  <rect key="1" x="7" y="3" width="18" height="16" rx="2.5" fill={P1} />,
  <path key="2" d="M3 16h26v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill={P2} />,
  <path key="3" d="M3 16h8.5a4.5 4.5 0 0 0 9 0H29v3.5H3z" fill={P3} />,
];

const DRAWINGS = {
  home: { tone: HUTAN, move: 'lompat', sheets: [
    <circle cx="23.5" cy="8.5" r="5" fill={EMAS} />,
    <><path d="M1 28c4-6 9-8.5 15-8.5S27 22 31 28z" fill={P1} /><path d="M6.5 14 16 6.5 25.5 14v11.5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" fill={P2} /></>,
    <path d="M16 3.2 3 13.8a1.7 1.7 0 0 0 2.1 2.6L16 7.7l10.9 8.7a1.7 1.7 0 0 0 2.1-2.6z" fill={P3} />,
    <path d="M12.7 28v-6a3.3 3.3 0 0 1 6.6 0v6z" fill={PUTIH} />,
  ] },
  policy: { tone: HUTAN, move: 'coret', sheets: [
    <path d="M16 1.5 28.5 6v9c0 8-5.2 13-12.5 15.5C8.7 28 3.5 23 3.5 15V6z" fill={P1} />,
    <path d="M16 4.5 25.8 8v7.2c0 6.3-4 10.2-9.8 12.3-5.8-2.1-9.8-6-9.8-12.3V8z" fill={P2} />,
    <path d="M16 4.5 25.8 8v7.2c0 6.3-4 10.2-9.8 12.3z" fill={P3} />,
    line('m11 15.6 3.6 3.6 6.8-7', PUTIH, 3),
  ] },
  wallet: { tone: HUTAN, move: 'lompat', sheets: [
    <path d="M6.5 10 22.7 3.8a2.2 2.2 0 0 1 2.9 1.4L27.5 11z" fill={P1} />,
    <rect x="2.5" y="8.5" width="27" height="20" rx="4.5" fill={P2} />,
    <path d="M29.5 14.5v8H21a4 4 0 0 1 0-8z" fill={P3} />,
    <circle cx="21.8" cy="18.5" r="2" fill={EMAS} />,
  ] },
  profile: { tone: JADE, move: 'lompat', sheets: [
    disc(),
    <path d="M5.2 25.6C6.6 21 10.8 18.5 16 18.5s9.4 2.5 10.8 7.1A14.5 14.5 0 0 1 16 30.5a14.5 14.5 0 0 1-10.8-4.9z" fill={P2} />,
    <circle cx="16" cy="12" r="5.6" fill={P3} />,
    <circle cx="26" cy="7" r="3.4" fill={EMAS} />,
  ] },
  quote: { tone: HUTAN, move: 'lompat', sheets: [
    sheetBack,
    <path d={sheet} fill={P2} />,
    sheetFold,
    <>{line('M11.5 14h11M11.5 18.5h11M11.5 23h4', PUTIH, 2.2)}<circle cx="22" cy="24" r="3.8" fill={EMAS} /></>,
  ] },
  document: { tone: JADE, move: 'coret', sheets: [
    sheetBack,
    <path d={sheet} fill={P2} />,
    sheetFold,
    line('M11.5 14h11M11.5 18.5h11M11.5 23h6.5', PUTIH, 2.2),
  ] },
  endorsements: { tone: UNGU, move: 'coret', sheets: [
    sheetBack,
    <path d={sheet} fill={P2} />,
    <><path d="M20.5 2.5 27 9h-4.5a2 2 0 0 1-2-2z" fill={P3} />{line('M11.5 13h6', PUTIH, 2.2)}</>,
    <><path d="M13.5 25.5l1.3-5L25.3 10a2.6 2.6 0 0 1 3.7 3.7L18.5 24.2z" fill={EMAS} /><path d="M13.5 25.5l1.3-5 3.7 3.7z" fill={P3} /></>,
  ] },
  clients: { tone: JADE, move: 'lompat', sheets: [
    <><circle cx="22.5" cy="11" r="4.5" fill={P1} /><path d="M14 26c.5-5 3.8-8 8.5-8s7.5 3 8 8z" fill={P1} /></>,
    <path d="M2 28c.6-6 4.6-9.5 10-9.5S21.4 22 22 28z" fill={P2} />,
    <circle cx="12" cy="11.5" r="5.8" fill={P3} />,
    <><circle cx="25" cy="25" r="4.5" fill={EMAS} />{line('M25 22.8v4.4M22.8 25h4.4', PUTIH, 1.7)}</>,
  ] },
  claims: { tone: BATA, move: 'ayun', sheets: [
    <path d="M3.5 17C3.5 9.5 9 3.8 16 3.8S28.5 9.5 28.5 17z" fill={P1} />,
    <><path d="M3.5 17C3.5 9.5 9 3.8 16 3.8c-3.5 2.8-5.2 7.6-5.2 13.2z" fill={P2} /><path d="M28.5 17C28.5 9.5 23 3.8 16 3.8c3.5 2.8 5.2 7.6 5.2 13.2z" fill={P2} /></>,
    line('M16 2.3v23.2a3 3 0 0 0 6 0', P3, 2.8),
    <circle cx="27" cy="25" r="3" fill={EMAS} />,
  ] },
  renewals: { tone: JADE, move: 'putar', sheets: [
    disc(),
    <>{line('M7.3 15.5a8.7 8.7 0 0 1 15.6-4.8', P2, 3.4)}<path d="M25.8 5.3v8.2h-8.2z" fill={P2} /></>,
    <>{line('M24.7 16.5a8.7 8.7 0 0 1-15.6 4.8', P3, 3.4)}<path d="M6.2 26.7v-8.2h8.2z" fill={P3} /></>,
    <circle cx="16" cy="16" r="3" fill={EMAS} />,
  ] },
  network: { tone: LANGIT, move: 'denyut', sheets: [
    line('M16 9 7 23.5M16 9l9 14.5M7 23.5h18', P1, 3.4),
    <><circle cx="7" cy="23.5" r="5" fill={P2} /><circle cx="25" cy="23.5" r="5" fill={P2} /></>,
    <circle cx="16" cy="9" r="6.5" fill={P3} />,
    <circle cx="16" cy="9" r="2.6" fill={EMAS} />,
  ] },
  rank: { tone: SURYA, move: 'lompat', sheets: [
    <path d="M4.5 6h23v3.5a7 7 0 0 1-7 7h-9a7 7 0 0 1-7-7z" fill={P1} />,
    <path d="M9 3h14v10a7 7 0 0 1-14 0z" fill={P2} />,
    <path d="M14 19.5h4V24h3.5a2 2 0 0 1 2 2v3h-15v-3a2 2 0 0 1 2-2H14z" fill={P3} />,
    <path d="m16 6.2 1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill={PUTIH} />,
  ] },
  medal: { tone: SURYA, move: 'ayun', sheets: [
    <><path d="M7.5 2h6.2l3.8 9.5-5.5 2.5z" fill="#EE7B57" /><path d="M24.5 2h-6.2l-3.8 9.5 5.5 2.5z" fill="#A23A1E" /></>,
    <circle cx="16" cy="20" r="10" fill={P2} />,
    <circle cx="16" cy="20" r="6.8" fill={P3} />,
    <path d="m16 15.6 1.4 2.8 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z" fill={PUTIH} />,
  ] },
  commission: { tone: SURYA, move: 'lompat', sheets: [
    <path d="M3 17.5v7.2C3 27.3 7 29.5 12 29.5s9-2.2 9-4.8v-7.2z" fill={P3} />,
    <><ellipse cx="12" cy="21" rx="9" ry="4.6" fill={P2} /><ellipse cx="12" cy="17.5" rx="9" ry="4.6" fill={P1} /></>,
    <circle cx="21.5" cy="10" r="8" fill={P2} />,
    <><circle cx="21.5" cy="10" r="5.4" fill={P1} />{line('M21.5 7.6v4.8', '#B0600A', 2.3)}</>,
  ] },
  coin: { tone: SURYA, move: 'putar', sheets: [
    <circle cx="13" cy="18" r="11" fill={P1} />,
    <circle cx="18" cy="14" r="12" fill={P2} />,
    <circle cx="18" cy="14" r="8.2" fill={P3} />,
    <path d="m18 8.6 1.7 3.3 3.7.5-2.7 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.7-2.6 3.7-.5z" fill={PUTIH} />,
  ] },
  calculator: { tone: LANGIT, move: 'lompat', sheets: [
    <rect x="3" y="7" width="20" height="22" rx="4" fill={P1} />,
    <rect x="7" y="3" width="21" height="25.5" rx="4" fill={P2} />,
    <rect x="11" y="7" width="13" height="6" rx="2" fill={P3} />,
    <><circle cx="13" cy="18" r="1.9" fill={PUTIH} /><circle cx="19" cy="18" r="1.9" fill={PUTIH} /><circle cx="13" cy="23.5" r="1.9" fill={PUTIH} /><circle cx="21.5" cy="22.8" r="3.2" fill={EMAS} /></>,
  ] },
  bag: { tone: HUTAN, move: 'coret', sheets: [
    line('M11 12.5V9a5 5 0 0 1 10 0v3.5', P1, 2.8),
    <path d="M6.5 10h19L27 26a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill={P2} />,
    <path d="M16 10h9.5L27 26a3 3 0 0 1-3 3h-8z" fill={P3} />,
    line('m11.5 19.3 3.3 3.3 6-6.2', PUTIH, 2.8),
  ] },
  bell: { tone: SURYA, move: 'ayun', sheets: [
    disc(),
    <path d="M16 4.5a8 8 0 0 1 8 8V18l2.5 4.5h-21L8 18v-5.5a8 8 0 0 1 8-8z" fill={P2} />,
    <path d="M16 4.5a8 8 0 0 1 8 8V18l2.5 4.5H16z" fill={P3} />,
    <path d="M12.3 24h7.4a3.7 3.7 0 0 1-7.4 0z" fill={PUTIH} />,
  ] },
  car: { tone: HUTAN, move: 'melaju', sheets: [
    <path d="M.5 28c5-5 10-7 15.5-7s10.5 2 15.5 7z" fill={P1} />,
    <path d="M2.5 19.5c0-2.5 1-3.6 3.5-4.1l3.2-.6 3.3-5a3.5 3.5 0 0 1 2.9-1.6h5.2a3.5 3.5 0 0 1 3 1.7l2.7 4.6 1.5.5a2.5 2.5 0 0 1 1.7 2.4V21a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 21z" fill={P2} />,
    <path d="m12.2 14.6 2.2-3.4a1.5 1.5 0 0 1 1.3-.7h1.5v4.1zM19 10.5h1.4a1.5 1.5 0 0 1 1.3.7l2 3.4H19z" fill={P3} />,
    <><circle cx="9.5" cy="22.5" r="3.7" fill="#16201A" /><circle cx="9.5" cy="22.5" r="1.5" fill={PUTIH} /><circle cx="22.5" cy="22.5" r="3.7" fill="#16201A" /><circle cx="22.5" cy="22.5" r="1.5" fill={PUTIH} /></>,
  ] },
  motor: { tone: SURYA, move: 'melaju', sheets: [
    <path d="M.5 29c5-3 10-4.2 15.5-4.2S26.5 26 31.5 29z" fill={P1} />,
    <path d="M3 21c0-3.6 2.6-6 6-6h5.5a2.5 2.5 0 0 1 2.5 2.5V19h3L18.7 8.5h3.6a2.5 2.5 0 0 1 2.3 1.7l3.2 9.6a1 1 0 0 1-1 1.3h-1.5a4.5 4.5 0 0 0-4.3 3H11a4.5 4.5 0 0 0-8-3.1z" fill={P2} />,
    <><path d="M6.5 11.5h8.3a1.9 1.9 0 0 1 0 3.8H6.2a1.9 1.9 0 0 1 .3-3.8z" fill={P3} />{line('M17 7.5h5', P3, 2.6)}</>,
    <><circle cx="7" cy="23.5" r="3.9" fill="#16201A" /><circle cx="7" cy="23.5" r="1.6" fill={PUTIH} /><circle cx="25" cy="23.5" r="3.9" fill="#16201A" /><circle cx="25" cy="23.5" r="1.6" fill={PUTIH} /></>,
  ] },
  travel: { tone: BATA, move: 'melaju', sheets: [
    line('M11.5 11V7A2.5 2.5 0 0 1 14 4.5h4A2.5 2.5 0 0 1 20.5 7v4', P1, 3),
    <rect x="3.5" y="9.5" width="25" height="18.5" rx="4.5" fill={P2} />,
    <path d="M9 9.5h4.5V28H9zM18.5 9.5H23V28h-4.5z" fill={P3} />,
    <circle cx="16" cy="18.8" r="2.6" fill={EMAS} />,
  ] },
  health: { tone: BATA, move: 'denyut', sheets: [
    <path d={heart} fill={P1} />,
    <path d={heart} transform="translate(3.2 3.3) scale(.8)" fill={P2} />,
    <path d="M16 26.1V10.2a5.44 5.44 0 0 1 10.4 2.94c0 7.36-10.4 12.96-10.4 12.96z" fill={P3} />,
    line('M16 13.2v7.6M12.2 17h7.6', PUTIH, 2.8),
  ] },
  gadget: { tone: UNGU, move: 'denyut', sheets: [
    <rect x="5" y="5" width="13" height="23" rx="3.5" transform="rotate(-10 11 16)" fill={P1} />,
    <rect x="9.5" y="2" width="16" height="28" rx="4" fill={P2} />,
    <rect x="12" y="6" width="11" height="17" rx="2" fill={P3} />,
    <>{line('m14.7 14.8 2 2 3.7-3.9', PUTIH, 2.2)}<circle cx="17.5" cy="26.5" r="1.5" fill={EMAS} /></>,
  ] },
  box: { tone: JADE, move: 'lompat', sheets: [
    <path d="M16 2.5 28.5 9 16 15.5 3.5 9z" fill={P1} />,
    <path d="M3.5 9 16 15.5v14L5.1 23.8a3 3 0 0 1-1.6-2.7z" fill={P2} />,
    <path d="M28.5 9 16 15.5v14l10.9-5.7a3 3 0 0 0 1.6-2.7z" fill={P3} />,
    <path d="m8.5 6.4 12.5 6.5v4.3l3-1.6v-4.3L11.5 4.8z" fill={EMAS} />,
  ] },
  withdraw: { tone: HUTAN, move: 'naik', sheets: [
    ...noteAndPocket,
    <><circle cx="16" cy="9.5" r="5" fill={EMAS} />{line('M16 12.2V7.2M13.7 9.2 16 6.9l2.3 2.3', PUTIH, 1.9)}</>,
  ] },
  download: { tone: HUTAN, move: 'turun', sheets: [
    ...noteAndPocket,
    <><circle cx="16" cy="9.5" r="5" fill={EMAS} />{line('M16 6.8v5M13.7 9.8l2.3 2.3 2.3-2.3', PUTIH, 1.9)}</>,
  ] },
  history: { tone: LANGIT, move: 'putar', sheets: [
    disc(),
    <circle cx="16" cy="16" r="10.5" fill={P2} />,
    <path d="M16 5.5a10.5 10.5 0 0 1 0 21z" fill={P3} />,
    line('M16 10v6l4 2.6', PUTIH, 2.6),
  ] },
  calendar: { tone: BATA, move: 'lompat', sheets: [
    <rect x="3" y="8" width="24" height="21" rx="4" transform="rotate(-5 15 18)" fill={P1} />,
    <rect x="4.5" y="5" width="24" height="23" rx="4" fill={P2} />,
    <path d="M8.5 5h16a4 4 0 0 1 4 4v3.5h-24V9a4 4 0 0 1 4-4z" fill={P3} />,
    <>{line('M11 3v4M22 3v4', PUTIH, 2.4)}<circle cx="11" cy="18" r="1.7" fill={PUTIH} /><circle cx="16.5" cy="18" r="1.7" fill={PUTIH} /><circle cx="11" cy="23.2" r="1.7" fill={PUTIH} /><circle cx="21.5" cy="21.5" r="3.4" fill={EMAS} /></>,
  ] },
  settings: { tone: JADE, move: 'putar', sheets: [
    disc(),
    <><circle cx="16" cy="16" r="9.8" fill="none" stroke={P2} strokeWidth="5" strokeDasharray="3.85 3.85" /><circle cx="16" cy="16" r="8.8" fill={P2} /></>,
    <circle cx="16" cy="16" r="5.2" fill={P3} />,
    <circle cx="16" cy="16" r="2.2" fill={EMAS} />,
  ] },
  help: { tone: UNGU, move: 'denyut', sheets: [
    disc(),
    <path d="M16 4a11.5 11.5 0 1 1-6.5 21L4.5 27l1.7-5A11.5 11.5 0 0 1 16 4z" fill={P2} />,
    <path d="M16 4a11.5 11.5 0 0 1 0 23z" fill={P3} />,
    <>{line('M12.6 12.6a3.5 3.5 0 1 1 5.5 2.9c-1.4.9-2.1 1.7-2.1 3', PUTIH, 2.6)}<circle cx="16" cy="22" r="1.6" fill={PUTIH} /></>,
  ] },
  chat: { tone: LANGIT, move: 'denyut', sheets: [
    <path d="M13 3h12a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z" fill={P1} />,
    <path d="M7 9h14a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-8l-6 5v-5a5 5 0 0 1-5-5v-6a5 5 0 0 1 5-5z" fill={P2} />,
    <path d="M7 25h6l-6 5z" fill={P3} />,
    <><circle cx="8.5" cy="17" r="1.9" fill={PUTIH} /><circle cx="14" cy="17" r="1.9" fill={PUTIH} /><circle cx="19.5" cy="17" r="1.9" fill={EMAS} /></>,
  ] },
  bank: { tone: JADE, move: 'lompat', sheets: [
    <path d="M5 12h22v14H5z" fill={P1} />,
    <path d="M7 13h4v12H7zM14 13h4v12h-4zM21 13h4v12h-4z" fill={P2} />,
    <path d="M16 2.5 29 10v3H3v-3zM3 25h26v4H3z" fill={P3} />,
    <circle cx="16" cy="8.2" r="2.1" fill={EMAS} />,
  ] },
  share: { tone: LANGIT, move: 'melaju', sheets: [
    <path d="M29.5 3 2.5 13.5l8.7 4.3z" fill={P1} />,
    <path d="M29.5 3 14.5 19.5l8.3 6z" fill={P2} />,
    <path d="M29.5 3 11.2 17.8l1.3 10.7 3.7-7.8z" fill={P3} />,
    <><circle cx="6.5" cy="22.5" r="1.9" fill={EMAS} /><circle cx="4" cy="27.5" r="1.3" fill={EMAS} /></>,
  ] },
  camera: { tone: HUTAN, move: 'denyut', sheets: [
    <path d="m9.5 10 2.4-5a2 2 0 0 1 1.8-1h4.6a2 2 0 0 1 1.8 1l2.4 5z" fill={P1} />,
    <rect x="2.5" y="8" width="27" height="20" rx="5.5" fill={P2} />,
    <circle cx="16" cy="18" r="6.8" fill={P3} />,
    <><circle cx="16" cy="18" r="3" fill={PUTIH} /><circle cx="25" cy="12.8" r="1.7" fill={EMAS} /></>,
  ] },
  lock: { tone: JADE, move: 'denyut', sheets: [
    line('M10 15v-4.5a6 6 0 0 1 12 0V15', P1, 3.6),
    <rect x="5" y="13" width="22" height="16.5" rx="4.5" fill={P2} />,
    <path d="M16 13h6.5a4.5 4.5 0 0 1 4.5 4.5V25a4.5 4.5 0 0 1-4.5 4.5H16z" fill={P3} />,
    <><circle cx="16" cy="19.8" r="2.5" fill={EMAS} />{line('M16 20.5v4', EMAS, 2.2)}</>,
  ] },
  gift: { tone: BATA, move: 'ayun', sheets: [
    <path d="M16 10C13 3 6 3 6 6.5S11.5 10 16 10zm0 0c3-7 10-7 10-3.5S20.5 10 16 10z" fill={EMAS} />,
    <path d="M5 14.5h22v11a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill={P2} />,
    <rect x="3" y="9.5" width="26" height="6.5" rx="2" fill={P3} />,
    <path d="M13.8 9.5h4.4v20h-4.4z" fill={EMAS} />,
  ] },
  promo: { tone: SURYA, move: 'ayun', sheets: [
    <path d="M22 5c4.5 2 7.5 6 7.5 11S26.5 25 22 27z" fill={P1} />,
    <path d="M4 11.8h6L23 4.3v23.2L10 20.2H4a2.2 2.2 0 0 1-2.2-2.2v-4A2.2 2.2 0 0 1 4 11.8z" fill={P2} />,
    <path d="M7 20.2h5l2.1 7.3a2 2 0 0 1-1.9 2.5h-1.7a2 2 0 0 1-1.9-1.5z" fill={P3} />,
    <path d="M10 13.8v4.4" fill="none" stroke={PUTIH} strokeWidth="2.4" strokeLinecap="round" />,
  ] },
  spark: { tone: SURYA, move: 'denyut', sheets: [
    disc(),
    <path d="M19 2.5 7.5 18h7L12.5 29.5 25 13.5h-7.5z" fill={P2} />,
    <path d="M14.5 18 12.5 29.5 25 13.5h-7.5l-1.2 4.5z" fill={P3} />,
    <><circle cx="27" cy="6" r="3" fill={EMAS} /><circle cx="8.6" cy="22.5" r="1.7" fill={PUTIH} /></>,
  ] },
  target: { tone: BATA, move: 'denyut', sheets: [
    <circle cx="15" cy="17" r="13" fill={P1} />,
    <circle cx="15" cy="17" r="8.6" fill={P2} />,
    <circle cx="15" cy="17" r="4.2" fill={P3} />,
    <>{line('M15 17 25.5 6.5', EMAS, 2.6)}<path d="m24 3 .6 4.4L29 8l-3.5 3.5-4-1-1-4z" fill={EMAS} /></>,
  ] },
  trend: { tone: HUTAN, move: 'naik', sheets: [
    <rect x="3" y="19" width="7" height="10.5" rx="2" fill={P1} />,
    <rect x="12.5" y="14" width="7" height="15.5" rx="2" fill={P2} />,
    <rect x="22" y="9" width="7" height="20.5" rx="2" fill={P3} />,
    <>{line('m4 12.5 7-6 4.5 2.5L21 3', EMAS, 2.6)}{line('M17 2.5h4.5V7', EMAS, 2.6)}</>,
  ] },
  sun: { tone: SURYA, move: 'putar', sheets: [
    disc(),
    <circle cx="16" cy="16" r="9.8" fill="none" stroke={P2} strokeWidth="4" strokeDasharray="3.85 3.85" />,
    <circle cx="16" cy="16" r="7" fill={P2} />,
    <circle cx="13.8" cy="13.8" r="2" fill={PUTIH} />,
  ] },
  moon: { tone: UNGU, move: 'ayun', sheets: [
    disc(),
    <path d="M25.5 19.5A10.5 10.5 0 1 1 13 6a8.5 8.5 0 0 0 12.5 13.5z" fill={P2} />,
    <path d="M25.5 19.5A10.5 10.5 0 0 1 10 25a13 13 0 0 0 15.5-5.5z" fill={P3} />,
    <><circle cx="22" cy="9" r="1.9" fill={EMAS} /><circle cx="26" cy="13.5" r="1.2" fill={PUTIH} /></>,
  ] },
  game: { tone: UNGU, move: 'denyut', sheets: [
    disc(),
    <path d="M11 8.500h10a7.500 7.500 0 0 1 7.400 8.700l-.9 5.600a3.600 3.600 0 0 1-6.400 1.500L19 21.500h-6l-2.100 2.800a3.600 3.600 0 0 1-6.400-1.500l-.9-5.600A7.500 7.500 0 0 1 11 8.500z" fill={P2} />,
    <path d="M16 8.500h5a7.500 7.500 0 0 1 7.400 8.700l-.9 5.600a3.600 3.600 0 0 1-6.400 1.500L19 21.500h-3z" fill={P3} />,
    <>{line('M10.500 12.200v5M8 14.700h5', PUTIH, 2.200)}<circle cx="20.300" cy="16.400" r="1.500" fill={EMAS} /><circle cx="23.300" cy="13.200" r="1.500" fill={EMAS} /></>,
  ] },
  phone: { tone: JADE, move: 'ayun', sheets: [
    disc(),
    <rect x="10" y="4.5" width="12.5" height="23" rx="3.2" fill={P2} />,
    <rect x="12" y="8" width="8.5" height="13.5" rx="1.3" fill={P3} />,
    <>{line('M6.5 12v8M26 12v8', EMAS, 2.2)}<circle cx="16.2" cy="24.5" r="1.3" fill={PUTIH} /></>,
  ] },
  check: { tone: HUTAN, move: 'coret', sheets: [
    disc(),
    <circle cx="16" cy="16" r="10.5" fill={P2} />,
    <path d="M16 5.5a10.5 10.5 0 0 1 0 21z" fill={P3} />,
    line('m11 16.4 3.5 3.5 6.7-7', PUTIH, 3),
  ] },
} satisfies Record<string, PaperDrawing>;

export type PaperIconName = keyof typeof DRAWINGS;

export const hasPaperIcon = (name: string): name is PaperIconName => Object.prototype.hasOwnProperty.call(DRAWINGS, name);

export const PAPER_ICON_NAMES = Object.keys(DRAWINGS) as PaperIconName[];

const PaperIcon: React.FC<{ name: PaperIconName; size?: number; className?: string; style?: React.CSSProperties }> = ({ name, size = 32, className = '', style }) => {
  const { tone, move, sheets } = DRAWINGS[name] as PaperDrawing;
  return (
    <svg
      viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false"
      className={`agi ${className}`} data-paper={name} data-move={move}
      style={{
        ['--p1' as string]: tone[0], ['--p2' as string]: tone[1],
        ['--p3-day' as string]: tone[2], ['--p3-night' as string]: tone[3],
        flexShrink: 0, ...style,
      }}
    >
      {sheets.map((node, i) => <g key={i} className={`agi__${i + 1}`}>{node}</g>)}
    </svg>
  );
};

/**
 * Memainkan gerak khas ikon pada setiap sentuhan. Satu pendengar untuk seluruh
 * apps; `:active` saja terlalu singkat untuk ketukan jari.
 */
export function usePaperIconPlay(): void {
  useEffect(() => {
    const play = (e: Event) => {
      const target = e.target as Element | null;
      const press = target?.closest?.('button, a, [role="button"], [role="tab"]');
      if (!press || (press as HTMLButtonElement).disabled) return;
      press.querySelectorAll<SVGElement>('svg.agi').forEach(svg => {
        svg.removeAttribute('data-play');
        void svg.getBoundingClientRect();
        svg.setAttribute('data-play', '');
      });
    };
    const done = (e: AnimationEvent) => {
      const svg = (e.target as Element | null)?.closest?.('svg.agi[data-play]');
      if (svg && e.animationName.startsWith('agi-') && e.animationName !== 'agi-muncul') svg.removeAttribute('data-play');
    };
    document.addEventListener('pointerdown', play, { passive: true });
    document.addEventListener('animationend', done);
    return () => {
      document.removeEventListener('pointerdown', play);
      document.removeEventListener('animationend', done);
    };
  }, []);
}

export default PaperIcon;
