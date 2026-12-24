import React, { useEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import { Mascot } from '../../components/ui/Mascot';

import '../styles/sp-welcome.css';

const COPY = {
  ID: {
    welcome: 'Halo, selamat datang!',
    tagline: 'Perlindungan kamu, dibuat mudah.',
    loading: ['Menyiapkan pengalamanmu', 'Memuat ruang SurePath', 'Hampir selesai'],
    ready: 'Aman, simpel, pasti',
    skip: 'Lewati',
    langLabel: 'Bahasa',
    back: 'Selamat datang kembali',
    verified: 'Akun siap digunakan',
  },
  EN: {
    welcome: 'Hello, welcome!',
    tagline: 'Your protection, made simple.',
    loading: ['Preparing your experience', 'Loading your SurePath space', 'Almost there'],
    ready: 'Safe, simple, sure',
    skip: 'Skip',
    langLabel: 'Language',
    back: 'Welcome back',
    verified: 'Your account is ready',
  },
} as const;

type Props = { lang: Language; setLang: (lang: Language) => void; darkMode: boolean; onFinish: () => void };

/** Lama layar sambutan. Gerak selesai di 2,6 detik; tanpa gerak cukup 1,2 detik. */
export const WELCOME_DURATION_MS = 2600;
const WELCOME_REDUCED_MS = 1200;
const LEAF = 'M0 0 C0.4 -3.4 2.8 -5.6 6.4 -5.8 C6.2 -2.2 3.8 0.2 0 0 Z';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Apps Mitra memakai versi terang (v2.73.0); portal lain tetap hutan. */
const isAgentApp = () =>
  typeof window !== 'undefined' && /^\/(agapps|agentapp)(\/|$)/.test(window.location.pathname);

/** Garis kontur dan Garis Jalur yang melintasi layar sambutan. */
const WelcomeArt: React.FC = () => (
  <svg className="sp-welcome__art" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <g className="sp-welcome__contours" fill="none" strokeWidth="1">
      <path d="M-20 150 C60 120 120 170 200 144 C270 122 320 100 410 124" />
      <path d="M-20 196 C70 166 130 216 210 190 C280 168 330 146 410 170" />
      <path d="M-20 242 C80 212 140 262 220 236 C290 214 340 192 410 216" />
      <path d="M-20 600 C80 570 140 620 220 594 C290 572 340 550 410 574" />
      <path d="M-20 646 C90 616 150 666 230 640 C300 618 350 596 410 620" />
      <path d="M-20 692 C90 662 150 712 230 686 C300 664 350 642 410 666" />
    </g>
    <path
      className="sp-welcome__path"
      d="M-10 760 C60 740 96 660 150 600 C210 534 250 560 292 480 C324 418 344 330 400 290"
      fill="none" stroke="#8DC63F" strokeWidth="2.6" strokeLinecap="round" pathLength={1}
    />
    <path className="sp-welcome__leaf" transform="translate(386 294) rotate(-52) scale(2.4)" d={LEAF} fill="#8DC63F" />
  </svg>
);

export const RevampedSplashScreen: React.FC<Props> = ({ lang, setLang, onFinish }) => {
  const [step, setStep] = useState(0);
  const finishRef = useRef(onFinish);
  const doneRef = useRef(false);
  useEffect(() => { finishRef.current = onFinish; }, [onFinish]);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    finishRef.current();
  };

  useEffect(() => {
    const total = prefersReducedMotion() ? WELCOME_REDUCED_MS : WELCOME_DURATION_MS;
    const steps = COPY[lang].loading.length;
    const stepTimers = Array.from({ length: steps - 1 }, (_, i) =>
      window.setTimeout(() => setStep(i + 1), Math.round((total / steps) * (i + 1))));
    const done = window.setTimeout(finish, total);
    return () => { stepTimers.forEach(t => window.clearTimeout(t)); window.clearTimeout(done); };
  }, [lang]);

  const copy = COPY[lang];

  return (
    <main role="status" aria-live="polite" aria-label={copy.loading[step]} data-light={isAgentApp() || undefined} className="sp-dna sp-welcome sp-splash">
      <WelcomeArt />
      <div aria-hidden="true" className="sp-welcome__glow" />
      <div className="sp-welcome__stack">
        <div className="sp-welcome__tile">
          <img src="/logo-sm.png" width={76} height={76} alt="SurePath" className="sp-welcome__logo" />
          <span aria-hidden="true" className="sp-welcome__sheen" />
        </div>
        <h1 className="sp-welcome__name">SurePath</h1>
        <p className="sp-welcome__tagline">{copy.tagline}</p>
        <div className="sp-welcome__progress">
          <div className="sp-welcome__track"><div className="sp-welcome__bar" /></div>
          <p className="sp-welcome__status">{copy.loading[step]}</p>
        </div>
      </div>
      <div className="sp-welcome__foot">
        <div className="sp-welcome__pill" role="group" aria-label={copy.langLabel}>
          {([Language.ID, Language.EN] as const).map(l => (
            <button key={l} type="button" className="sp-welcome__lang" aria-pressed={lang === l} onClick={() => setLang(l)}>{l}</button>
          ))}
        </div>
        <button type="button" className="sp-welcome__skip" onClick={finish}>{copy.skip}</button>
      </div>
    </main>
  );
};

type EntryProps = { name: string; onDone: () => void; lang: Language; darkMode: boolean };

export const RevampedAppEntryScreen: React.FC<EntryProps> = ({ name, onDone, lang, darkMode }) => {
  const doneRef = useRef(onDone);
  const [dashing, setDashing] = useState(false);
  useEffect(() => { doneRef.current = onDone; }, [onDone]);
  useEffect(() => {
    // Sesaat sebelum masuk portal, Pathy berlari ngebut ke kiri.
    const dashTimer = window.setTimeout(() => setDashing(true), 1180);
    const doneTimer = window.setTimeout(() => doneRef.current(), 1700);
    return () => {
      window.clearTimeout(dashTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);
  const copy = COPY[lang === Language.EN ? 'EN' : 'ID'];
  const bg = darkMode ? '#071a13' : '#ffffff';
  const fg = darkMode ? '#e8fff3' : '#0f4724';
  return (
    <main className="fixed inset-0 z-[4999] flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden px-5 text-center"
      style={{ background:bg, color:fg, fontFamily:"'Sora',sans-serif" }}>
      <style>{`
        @keyframes sp-entry-arrive { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        @media (prefers-reduced-motion:reduce) { .sp-entry-motion,.sp-entry-motion * { animation:none !important; transition:none !important; } }
      `}</style>
      <div className="absolute inset-0 pointer-events-none" style={{ background:'radial-gradient(ellipse at 50% 40%,rgba(0,193,106,.07),transparent 54%)' }} />
      <div className="sp-entry-motion relative z-10 flex flex-col items-center" style={{ animation:'sp-entry-arrive .45s ease-out both' }}>
        <Mascot
          pose={dashing ? 'wave' : 'celebrate'}
          motionStyle={dashing ? 'dash' : 'celebrate'}
          size={104}
          shadow
          eager
          label="Pathy SurePath"
        />
        <p className="mt-4 text-sm font-semibold" style={{ color:'#078451' }}>{copy.back}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{name}</h1>
        <p className="mt-3 rounded-full px-4 py-2 text-xs font-semibold" style={{ background:darkMode?'#123b2b':'#f1f8f3', color:darkMode?'#c3e2ac':'#08764d', border:'1px solid rgba(0,168,91,.12)' }}>✓ {copy.verified}</p>
        <div className="mt-7 h-1.5 w-36 overflow-hidden rounded-full" style={{ background:darkMode?'#17392c':'#edf4ef' }}>
          <div className="h-full w-2/3 rounded-full" style={{ background:'linear-gradient(90deg,#00A85B,#B7D84B,#F28C28)', animation:'sp-entry-arrive 1s ease-out both' }} />
        </div>
      </div>
    </main>
  );
};

export default RevampedSplashScreen;
