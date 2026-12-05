import React, { useState, useEffect, useRef, useCallback, createContext, useContext } from 'react';
import {
  ArrowRight, MessageSquare, Gift, Smartphone, Award,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../../types';
import { fetchWebsiteSection, SpWebsiteConfig } from '../../../services/supabaseService';

/** Matched Lucide stroke weight across the marketing site craft system. */
export const SITE_ICON_STROKE = 1.75;

/** Blurred icon swap for theme toggles, menu buttons, and interactive affordances. */
export const SiteIconSwap: React.FC<{
  swapKey: string;
  children: React.ReactNode;
  className?: string;
}> = ({ swapKey, children, className = 'inline-flex items-center justify-center' }) => {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={swapKey}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.78, filter: 'blur(4px)' }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.78, filter: 'blur(4px)' }}
        transition={reduce ? { duration: 0.01 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
};

// ─── Shared page props (every marketing page receives these) ──────────────────
export interface SitePageProps {
  onSignIn: () => void;
  navigate: (path: string) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
}

// ─── Translation helper ───────────────────────────────────────────────────────
export const tx = (id: string, en: string, lang: Language) => (lang === Language.EN ? en : id);
export const useT = (lang: Language) => useCallback((id: string, en: string) => tx(id, en, lang), [lang]);

// ─── CMS hook — fetches a section from Supabase, returns null while loading ──
export const useWebsiteConfig = (sectionKey: string): SpWebsiteConfig | null => {
  const [config, setConfig] = useState<SpWebsiteConfig | null>(null);
  useEffect(() => {
    let active = true;
    setConfig(null);
    fetchWebsiteSection(sectionKey)
      .then(data => {
        if (active && data) setConfig(data);
      })
      .catch(() => {
        // The public site deliberately falls back to bundled defaults if CMS is unavailable.
        if (active) setConfig(null);
      });
    return () => { active = false; };
  }, [sectionKey]);
  return config;
};

// ─── Design tokens — unified green brand identity ────────────────────────────
//   NIGHT: signature green on dark navy (cinematic, brand hero).
//   DAY:   darker green for text/CTA use on warm ivory — same hue, lulus WCAG AA.
// FIX 31 Okt 2026: DAY_ACCENT dulu sama dengan ACCENT (#16a34a). Pada latar
// krem #faf8f5 kontrasnya 3,11:1 — gagal AA untuk teks kecil (ambang 4,5:1).
// Setiap "Lihat Semua / Pelajari / Pelajari Teknologinya" dan tiap kata
// beraksen di judul halaman marketing kena. #166534 memberi 6,73:1 pada hue
// hijau yang sama.
export const ACCENT = '#16a34a';            // signature green (hero/dark mode)
export const DAY_ACCENT = '#166534';        // dense green for text on cream, AA ✓
export const LP_GREEN = 'hsl(119 99% 46%)'; // kept for hero dark-bg neon glow only

// Mode-aware accent — use this everywhere a highlight/CTA must adapt to the mode.
export const accentFor = (darkMode: boolean) => (darkMode ? ACCENT : DAY_ACCENT);

export const useSiteTheme = (darkMode: boolean) => ({
  accent:      accentFor(darkMode),
  lpGreen:     LP_GREEN,

  // Text — warm stone tones in day, cool slate in night
  textMain:    darkMode ? '#f8fafc'                  : '#1c1917',
  textMuted:   darkMode ? '#94a3b8'                  : '#78716c',
  textSubtle:  darkMode ? '#475569'                  : '#a8a29e',

  // Cards — warm pearl surfaces with a soft warm shadow in day
  cardBg:      darkMode ? 'hsl(215 28% 17%)'         : '#ffffff',
  cardBorder:  darkMode ? 'hsl(215 28% 24%)'         : '#ece9e3',
  cardShadow:  darkMode ? 'none'                     : '0 1px 2px rgba(28,25,23,0.06), 0 8px 24px -16px rgba(28,25,23,0.18)',

  // Section backgrounds — warm ivory/cream layering in day (no cool slate)
  sectionBg1:  darkMode ? 'hsl(222 47% 11%)'         : '#faf8f5',
  sectionBg2:  darkMode ? 'hsl(215 28% 13%)'         : '#ffffff',
  sectionBg3:  darkMode ? 'hsl(215 28% 15%)'         : '#f5f2ed',
  sectionBg4:  darkMode ? 'hsl(215 28% 12%)'         : '#efebe4',
  sectionBg5:  darkMode ? 'hsl(215 28% 10%)'         : '#e6e0d6',

  // Semi-transparent section backgrounds for pages with a fixed video background
  // (allow ~12–18% of the underlying video to show through)
  videoBg1:    darkMode ? 'rgba(15,23,42,0.84)'       : 'rgba(250,248,245,0.90)',
  videoBg2:    darkMode ? 'rgba(18,26,44,0.82)'       : 'rgba(255,255,255,0.88)',
  videoBg3:    darkMode ? 'rgba(22,30,50,0.84)'       : 'rgba(245,242,237,0.90)',

  // Nav — warm translucent white in day
  navBg:          darkMode ? 'rgba(15,23,42,0.92)'   : 'rgba(250,248,245,0.92)',
  navBorder:      darkMode ? 'rgba(255,255,255,0.06)': 'rgba(28,25,23,0.07)',
  navBtnBg:       darkMode ? 'hsl(215 28% 20%)'      : '#f0ece4',
  navBtnColor:    darkMode ? '#f8fafc'                : '#44403c',
  mobilMenuBg:    darkMode ? 'hsl(222 47% 11%)'      : '#faf8f5',
  mobileMenuBorder: darkMode ? 'hsl(215 28% 24%)'    : '#ece9e3',

  // Footer always dark navy
  footerBg:    '#0f172a',
});

export type SiteTheme = ReturnType<typeof useSiteTheme>;

// ─── Keyframes + body background ─────────────────────────────────────────────
const SECTION_CSS = `
@keyframes ticker-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes float { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-8px); } }
@keyframes banner-in { from { opacity:0; transform:scale(0.96) translateY(8px); } to { opacity:1; transform:scale(1) translateY(0); } }
@keyframes fade-up { from { opacity:0; transform:translateY(28px); } to { opacity:1; transform:translateY(0); } }
@keyframes chevron-bounce { 0%,100% { transform: translateY(0); opacity: 0.9; } 50% { transform: translateY(5px); opacity: 0.4; } }
@keyframes chevron-bounce-delayed { 0%,100% { transform: translateY(0); opacity: 0.4; } 50% { transform: translateY(5px); opacity: 0.9; } }
@keyframes trust-pulse { 0%,100% { opacity: 1; box-shadow: 0 0 0 0 rgba(1,235,2,0.5); } 50% { opacity: 0.7; box-shadow: 0 0 0 4px rgba(1,235,2,0); } }
@keyframes glow-pulse {
  0%,100% { box-shadow: 0 0 20px rgba(1,235,2,0.2); }
  50%     { box-shadow: 0 0 40px rgba(1,235,2,0.45), 0 0 80px rgba(1,235,2,0.15); }
}
.animate-ticker      { animation: ticker-scroll 28s linear infinite; will-change: transform; }
.animate-float       { animation: float 4s ease-out infinite; will-change: transform; }
.animate-glow        { animation: glow-pulse 3s ease-in-out infinite; }
.animate-banner      { animation: banner-in 0.45s cubic-bezier(0.22,1,0.36,1) both; }
.animate-fade-up     { animation: fade-up 0.7s cubic-bezier(0.22,1,0.36,1) both; }
.animate-chevron-1   { animation: chevron-bounce 1.4s ease-in-out infinite; }
.animate-chevron-2   { animation: chevron-bounce-delayed 1.4s ease-in-out infinite 0.3s; }
.animate-trust-pulse { animation: trust-pulse 2s ease-in-out infinite; }
button:focus-visible, a:focus-visible { outline: 2px solid rgba(22,163,74,0.6); outline-offset: 3px; border-radius: 8px; }

/* ── Lively card system: per-card accent glow that breathes, lift + colored
   shadow on hover, and a one-pass light sheen sweep. Each card sets its own
   colour via the --spx-accent custom property so one class fits every box. ── */
@keyframes spx-drift { 0%,100% { transform: translate(0,0); } 50% { transform: translate(8%,-6%); } }
@keyframes calc-pop { 0% { opacity: 0.4; transform: translateY(4px) scale(0.99); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
.spx-card { position: relative; isolation: isolate; transition: transform .4s cubic-bezier(.22,1,.36,1), box-shadow .4s ease, border-color .4s ease; will-change: transform; }
.spx-card::before {
  content: ''; position: absolute; inset: -25% -25% auto auto; width: 78%; height: 78%; z-index: -1;
  background: radial-gradient(circle at 70% 30%, var(--spx-accent, #16a34a), transparent 70%);
  opacity: .10; pointer-events: none; animation: spx-drift 9s ease-in-out infinite;
}
.spx-card:hover { transform: translateY(-5px); box-shadow: 0 24px 50px -24px var(--spx-accent, rgba(0,0,0,.5)); }
.spx-card:hover::before { opacity: .22; }
.spx-sheen { overflow: hidden; }
.spx-sheen::after {
  content: ''; position: absolute; top: 0; left: -85%; width: 55%; height: 100%; z-index: 2;
  background: linear-gradient(105deg, transparent, rgba(255,255,255,.14) 50%, transparent);
  transform: skewX(-16deg); transition: left .8s cubic-bezier(.22,1,.36,1); pointer-events: none;
}
.spx-sheen:hover::after { left: 140%; }
/* Faint dot-grid texture for the larger feature/CTA cards */
.spx-grid > .spx-grid-tex {
  position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
  background-image: radial-gradient(var(--spx-accent, #16a34a) 1px, transparent 1px);
  background-size: 22px 22px; opacity: .05;
}
/* FAQ row: soft highlight + indent on hover */
.spx-faq { border-radius: 10px; padding-inline: 4px; transition: background-color .25s ease, padding-inline .25s ease; }
.spx-faq:hover { background-color: rgba(128,128,128,0.07); padding-inline: 12px; }

@media (prefers-reduced-motion: reduce) {
  .animate-ticker, .animate-float, .animate-glow, .animate-banner,
  .animate-fade-up, .animate-chevron-1, .animate-chevron-2, .animate-trust-pulse { animation: none; }
  .animate-fade-up { opacity: 1 !important; transform: none !important; }
  .spx-card::before { animation: none; }
  .spx-card:hover { transform: none; }
  .spx-sheen::after { display: none; }
  * { transition-duration: 0.01ms !important; }
}
/* ── 3D Reveal ── */
@keyframes float-z { 0%,100% { transform: translateY(0px) translateZ(0px); } 50% { transform: translateY(-10px) translateZ(16px); } }
@keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes spin-reverse { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
.animate-float-z    { animation: float-z 5s ease-in-out infinite; }
.animate-spin-slow  { animation: spin-slow 18s linear infinite; }
.animate-spin-rev   { animation: spin-reverse 12s linear infinite; }
.card-3d { transition: transform 0.35s cubic-bezier(0.22,1,0.36,1), box-shadow 0.35s ease; transform-style: preserve-3d; will-change: transform; }
`;

export const SectionBackground: React.FC<{ darkMode: boolean }> = ({ darkMode }) => {
  const BODY_BG_CSS = `body { background: ${darkMode ? 'hsl(222 47% 11%)' : '#faf8f5'} !important; }`;
  return (
    <>
      <style>{SECTION_CSS}</style>
      <style>{BODY_BG_CSS}</style>
    </>
  );
};

// ─── Reveal-on-scroll ─────────────────────────────────────────────────────────
export const useReveal = (threshold = 0.12) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
};

export const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number; from?: 'bottom'|'left'|'right' }> = ({
  children, className = '', delay = 0, from = 'bottom',
}) => {
  const { ref, visible } = useReveal();
  const hidden = from === 'left' ? 'opacity-0 -translate-x-8' : from === 'right' ? 'opacity-0 translate-x-8' : 'opacity-0 translate-y-8';
  return (
    <div ref={ref} style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform] duration-700 ease-out ${visible ? 'opacity-100 translate-x-0 translate-y-0' : hidden} ${className}`}>
      {children}
    </div>
  );
};

// ─── Animated counter ─────────────────────────────────────────────────────────
export const AnimatedCounter: React.FC<{ target: number; suffix: string; duration?: number }> = ({
  target, suffix, duration = 1800,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const run = () => {
      if (started.current) return;
      started.current = true;
      const start = performance.now();
      // easeOutExpo — fast then settles, makes the count-up clearly visible
      const ease = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
      const tick = (now: number) => {
        const p = Math.min((now - start) / duration, 1);
        setCount(Math.round(target * ease(p)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { run(); obs.disconnect(); }
    }, { threshold: 0.25 });
    obs.observe(el);

    // Fallback: if already on screen at mount, kick it off after a beat
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) setTimeout(run, 200);

    return () => obs.disconnect();
  }, [target, duration]);

  return <span ref={ref}>{count.toLocaleString()}{suffix}</span>;
};

// ─── Hero video ───────────────────────────────────────────────────────────────
// Mounted ONCE per page. The poster paints immediately (LCP); the 1.1 MB mp4 is
// attached only after the element is on screen, so it never blocks first load —
// and never downloads twice for hidden desktop/mobile variants.
// `desktopPosition` applies object-position at ≥1024px without a second <video>.
export const HeroVideo: React.FC<{ position?: string; desktopPosition?: string }> = ({ position, desktopPosition }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [srcReady, setSrcReady] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const v = ref.current; if (!v) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSrcReady(true); obs.disconnect(); }
    }, { rootMargin: '200px' });
    obs.observe(v);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!srcReady) return;
    const v = ref.current; if (!v) return;
    // Some browsers silently block autoplay even with muted. Retry once on visibility.
    const tryPlay = () => { v.play().catch(() => {}); };
    tryPlay();
    document.addEventListener('visibilitychange', tryPlay);
    return () => document.removeEventListener('visibilitychange', tryPlay);
  }, [srcReady]);

  const objectPosition = (isDesktop && desktopPosition) ? desktopPosition : position;
  return (
    <video ref={ref} autoPlay muted loop playsInline preload="none"
      poster="/promo-poster.jpg"
      src={srcReady ? '/hero.mp4' : undefined}
      className="absolute inset-0 w-full h-full object-cover"
      style={objectPosition ? { objectPosition } : undefined}
    />
  );
};

// ─── Section label pill ───────────────────────────────────────────────────────
export const SectionLabel: React.FC<{ children: React.ReactNode; darkMode?: boolean }> = ({ children, darkMode }) => (
  <span className="inline-block text-2xs font-black uppercase tracking-[0.3em] px-3 py-1.5 rounded-full mb-5"
    style={
      darkMode
        ? { background: 'rgba(22,163,74,0.12)', border: '1px solid rgba(22,163,74,0.2)', color: '#86efac' }
        : { background: 'rgba(22,163,74,0.07)', border: '1px solid rgba(22,163,74,0.18)', color: '#15803d' }
    }>
    {children}
  </span>
);

// ─── Product icons ────────────────────────────────────────────────────────────
const IconVehicle: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#22c55e', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M5 24 L8 16 Q9 13 12 13 L28 13 Q31 13 32 16 L35 24 L35 29 Q35 31 33 31 L7 31 Q5 31 5 29 Z" stroke={color} strokeWidth="1.6" fill={`${color}15`} strokeLinejoin="round"/>
    <path d="M11 13 L13 8 Q14 6 16 6 L24 6 Q26 6 27 8 L29 13" stroke={color} strokeWidth="1.4" fill={`${color}10`}/>
    <circle cx="12" cy="31" r="3.5" stroke={color} strokeWidth="1.6" fill={`${color}20`}/>
    <circle cx="28" cy="31" r="3.5" stroke={color} strokeWidth="1.6" fill={`${color}20`}/>
    <path d="M30 17 L30 13 Q30 12 31 12 L36 12 Q37 12 37 13 L37 17 Q37 20 33.5 22 Q30 20 30 17 Z" fill={`${color}30`} stroke={color} strokeWidth="1.3"/>
    <path d="M33.5 14.5 L34 16 L35.5 16 L34.3 17 L34.8 18.5 L33.5 17.5 L32.2 18.5 L32.7 17 L31.5 16 L33 16 Z" fill={color}/>
  </svg>
);
const IconTravel: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#3b82f6', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="20" cy="21" r="13" stroke={color} strokeWidth="1.6" fill={`${color}10`}/>
    <path d="M14 21 Q20 13 26 21 Q20 29 14 21" stroke={color} strokeWidth="1.2" fill="none" opacity="0.6"/>
    <path d="M7 21 L33 21" stroke={color} strokeWidth="1.2" opacity="0.4"/>
    <path d="M9 29 Q18 6 35 9" stroke={color} strokeWidth="1.4" strokeDasharray="2.5 2" fill="none"/>
    <path d="M33 7 L37 9 L33 11 L34 9 Z" fill={color}/>
    <path d="M33 8 L31 7 L32 9 Z" fill={color} opacity="0.6"/>
    <path d="M33 10 L31 11 L32 9 Z" fill={color} opacity="0.6"/>
  </svg>
);
const IconPersonalAccident: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#a855f7', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="20" cy="22" rx="12" ry="13" fill={`${color}12`}/>
    <path d="M20 4 L33 9 L33 22 Q33 32 20 37 Q7 32 7 22 L7 9 Z" stroke={color} strokeWidth="1.6" fill={`${color}18`} strokeLinejoin="round"/>
    <circle cx="20" cy="15" r="3.2" stroke={color} strokeWidth="1.4" fill={`${color}20`}/>
    <path d="M14 29 Q14 22 20 21 Q26 22 26 29" stroke={color} strokeWidth="1.4" fill={`${color}15`} strokeLinejoin="round"/>
    <path d="M14 23 L11 26 M26 23 L29 26" stroke={color} strokeWidth="1.2" strokeLinecap="round"/>
  </svg>
);
const IconProperty: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#f59e0b', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="10" y="4" width="20" height="34" rx="4" stroke={color} strokeWidth="1.6" fill={`${color}12`}/>
    <rect x="12.5" y="8" width="15" height="22" rx="2" stroke={color} strokeWidth="1" fill={`${color}08`} opacity="0.8"/>
    <rect x="17" y="33" width="6" height="2" rx="1" fill={`${color}50`}/>
    <rect x="16" y="19" width="8" height="7" rx="1.5" stroke={color} strokeWidth="1.3" fill={`${color}22`}/>
    <path d="M17.5 19 L17.5 16.5 Q17.5 13.5 20 13.5 Q22.5 13.5 22.5 16.5 L22.5 19" stroke={color} strokeWidth="1.3" fill="none" strokeLinecap="round"/>
    <circle cx="20" cy="22" r="1" fill={color}/>
    <path d="M27 4 L25 8 L27.5 8 L24.5 13 L27 13 L24 18" stroke={color} strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" opacity="0.7"/>
  </svg>
);
const IconHealth: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#ef4444', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20 34 Q6 25 6 15 Q6 8 13 7 Q17 7 20 11 Q23 7 27 7 Q34 8 34 15 Q34 25 20 34 Z" stroke={color} strokeWidth="1.6" fill={`${color}20`} strokeLinejoin="round"/>
    <path d="M6 20 L12 20 L14 15 L16 25 L18 18 L20 23 L22 20 L28 20 L34 20" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
  </svg>
);

const IconClimate: React.FC<{ color?: string; size?: number; className?: string }> = ({ color = '#0891b2', size = 28, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11 20 Q6 20 6 15.5 Q6 11 10.5 11 Q11.5 6 16.5 6 Q21.5 6 22.5 10.5 Q27 9.5 29.5 12.5 Q34 13 34 17 Q34 20 30 20 Z" stroke={color} strokeWidth="1.5" fill={`${color}15`} strokeLinejoin="round"/>
    <path d="M13 24 L11 29 M20 24 L18 29 M27 24 L25 29" stroke={color} strokeWidth="1.5" strokeLinecap="round" opacity="0.75"/>
    <path d="M28.5 37 Q22 33 22 27.5 Q22 24.5 25 22.5 Q28.5 25 28.5 27.5 Q28.5 25 32 22.5 Q35 24.5 35 27.5 Q35 33 28.5 37 Z" stroke={color} strokeWidth="1.4" fill={`${color}22`} strokeLinejoin="round"/>
  </svg>
);

export interface SiteProduct {
  Icon: React.FC<{ color?: string; size?: number; className?: string }>;
  slug: string;
  name: string;
  sub: string;
  color: string;
  desc: string;
  /** Pre-launch products render a "Segera Hadir" badge and route to a waitlist CTA. */
  comingSoon?: boolean;
}

export const PRODUCTS: SiteProduct[] = [
  { Icon: IconVehicle,          slug: 'car',      name: 'Asuransi Kendaraan', sub: 'Komprehensif & TLO', color: '#16a34a', desc: 'Perlindungan menyeluruh dari tabrakan hingga pencurian' },
  { Icon: IconTravel,           slug: 'travel',   name: 'Asuransi Perjalanan', sub: 'Dalam & Luar Negeri', color: '#2563eb', desc: 'Terlindungi di setiap perjalanan, ke mana pun tujuanmu' },
  { Icon: IconPersonalAccident, slug: 'pa',       name: 'Kecelakaan Diri',    sub: 'Personal Accident',   color: '#7c3aed', desc: 'Santunan tepat untuk kejadian tak terduga dalam hidup' },
  { Icon: IconProperty,         slug: 'property', name: 'Proteksi Barang',    sub: 'Gadget & Elektronik', color: '#d97706', desc: 'Lindungi perangkat kerasmu dari kerusakan & kehilangan' },
  { Icon: IconHealth,           slug: 'health',   name: 'Kesehatan',          sub: 'Individu & Keluarga', color: '#dc2626', desc: 'Akses layanan kesehatan terbaik tanpa khawatir biaya' },
  { Icon: IconClimate,          slug: 'climate',  name: 'Proteksi Iklim',     sub: 'Climate Shield',      color: '#0891b2', desc: 'Perlindungan dari banjir dan cuaca ekstrem — segera hadir', comingSoon: true },
];

export function getProducts(lang: Language): SiteProduct[] {
  if (lang !== Language.EN) return PRODUCTS;
  return [
    { Icon: IconVehicle,          slug: 'car',      name: 'Car Insurance',       sub: 'Comprehensive & TLO',  color: '#16a34a', desc: 'All-round vehicle protection from collisions to theft' },
    { Icon: IconTravel,           slug: 'travel',   name: 'Travel Insurance',    sub: 'Domestic & Overseas',  color: '#2563eb', desc: 'Stay protected on every journey, wherever you fly' },
    { Icon: IconPersonalAccident, slug: 'pa',       name: 'Personal Accident',   sub: 'Individual & Family',  color: '#7c3aed', desc: 'Clear, timely benefits when unexpected accidents happen' },
    { Icon: IconProperty,         slug: 'property', name: 'Property Protection', sub: 'Gadget & Electronics', color: '#d97706', desc: 'Protect essential devices against accidental damage & loss' },
    { Icon: IconHealth,           slug: 'health',   name: 'Health Insurance',    sub: 'Individual & Family',  color: '#dc2626', desc: 'Access quality healthcare without financial surprises' },
    { Icon: IconClimate,          slug: 'climate',  name: 'Climate Shield',      sub: 'Parametric Weather',   color: '#0891b2', desc: 'Protection from flood and extreme weather — coming soon', comingSoon: true },
  ];
}

// ─── Promo banners ────────────────────────────────────────────────────────────
const BANNERS = [
  {
    badge: ['Gratis', 'Free'] as const,
    title: [['Konsultasi', 'dengan Mitra Kami'], ['Consult', 'with Our Partners']] as const,
    sub: [
      'Dapatkan saran perlindungan yang tepat, tanpa tekanan dan tanpa biaya.',
      'Get honest coverage guidance tailored to your needs — zero sales pressure.',
    ] as const,
    cta: ['Mulai Chat', 'Start Chat'] as const,
    icon: MessageSquare,
    grad: 'linear-gradient(135deg, #052e16 0%, #064e3b 100%)',
    accent: '#22c55e',
    badgeBg: 'rgba(34,197,94,0.15)',
    badgeColor: '#4ade80',
  },
  {
    badge: ['Program Referral', 'Referral Program'] as const,
    title: [['Ajak Teman,', 'Raih Keuntungan'], ['Invite Friends,', 'Earn Rewards']] as const,
    sub: [
      'Setiap referral yang bergabung memberikan keuntungan nyata untuk Anda berdua.',
      'Every verified referral unlocks mutual benefits for both you and your friends.',
    ] as const,
    cta: ['Lihat Syarat', 'View Terms'] as const,
    icon: Gift,
    grad: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
    accent: '#818cf8',
    badgeBg: 'rgba(129,140,248,0.15)',
    badgeColor: '#a5b4fc',
  },
  {
    badge: ['Produk Unggulan', 'Featured Product'] as const,
    title: [['Proteksi Gadget', '& Elektronik'], ['Gadget & Device', 'Protection']] as const,
    sub: [
      'Satu produk untuk semua perangkat berhargamu. Mudah, terjangkau, komprehensif.',
      'One simple plan for your everyday devices — clear terms, digital claims.',
    ] as const,
    cta: ['Cek Harga', 'Check Pricing'] as const,
    icon: Smartphone,
    grad: 'linear-gradient(135deg, #0c0a1e 0%, #1a0533 100%)',
    accent: '#c084fc',
    badgeBg: 'rgba(192,132,252,0.15)',
    badgeColor: '#e879f9',
  },
];

export const PromoBanners: React.FC<{ onSignIn: () => void; lang?: Language }> = ({ onSignIn, lang = Language.ID }) => {
  const [active, setActive] = useState(0);
  const idx = lang === Language.EN ? 1 : 0;
  useEffect(() => {
    const iv = setInterval(() => setActive(a => (a + 1) % BANNERS.length), 5000);
    return () => clearInterval(iv);
  }, []);
  const b = BANNERS[active];
  const Icon = b.icon;
  return (
    <div className="space-y-4">
      <div key={active} className="animate-banner relative overflow-hidden p-7 site-shell"
        style={{ background: b.grad, border: '1px solid rgba(255,255,255,0.10)' }}>
        <div className="absolute top-0 right-0 w-48 h-48 rounded-full opacity-10"
          style={{ background: `radial-gradient(circle, ${b.accent}, transparent)`, filter: 'blur(30px)', transform: 'translate(30%,-30%)' }} />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex-1">
            <span className="inline-block text-2xs font-black uppercase tracking-[0.28em] px-3 py-1 rounded-full mb-4"
              style={{ background: b.badgeBg, color: b.badgeColor, border: `1px solid ${b.accent}35` }}>{b.badge[idx]}</span>
            <h3 className="text-2xl font-black text-white leading-tight mb-2">
              {b.title[idx][0]}<br /><span style={{ color: b.accent }}>{b.title[idx][1]}</span>
            </h3>
            <p className="text-sm text-slate-300 mb-5 max-w-xs leading-relaxed">{b.sub[idx]}</p>
            <button type="button" data-pressable onClick={onSignIn}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black text-white transition-all hover:opacity-90"
              style={{ background: b.accent }}>{b.cta[idx]} <ArrowRight size={14} strokeWidth={SITE_ICON_STROKE} /></button>
          </div>
          <div className="w-16 h-16 site-card-inner flex items-center justify-center flex-shrink-0"
            style={{ background: `${b.accent}18`, borderColor: `${b.accent}35` }}>
            <Icon size={28} strokeWidth={SITE_ICON_STROKE} style={{ color: b.accent }} />
          </div>
        </div>
        <div className="flex gap-1.5 mt-5">
          {BANNERS.map((_, i) => (
            <button key={i} type="button" aria-label={`Slide ${i + 1}`} onClick={() => setActive(i)} className="h-1.5 rounded-full transition-all"
              style={{ width: i === active ? '26px' : '7px', background: i === active ? b.accent : 'rgba(255,255,255,0.22)' }} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <div className="site-card relative overflow-hidden p-4 flex items-center gap-3.5"
          style={{ background: 'linear-gradient(135deg, rgba(22,163,74,0.10), rgba(16,185,129,0.04))' }}>
          <div className="w-10 h-10 site-card-inner flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(22,163,74,0.14)', borderColor: 'rgba(22,163,74,0.28)' }}>
            <Award size={18} strokeWidth={SITE_ICON_STROKE} style={{ color: '#16a34a' }} />
          </div>
          <div>
            <p className="text-xs font-black leading-tight" style={{ color: 'var(--site-ink)' }}>
              {lang === Language.EN ? 'OJK-Licensed Insurer Partners' : 'Mitra Asuransi Berizin OJK'}
            </p>
            <p className="text-2xs mt-0.5" style={{ color: 'var(--site-ink-muted)' }}>
              {lang === Language.EN
                ? 'Every policy is issued directly by supervised partner insurers.'
                : 'Setiap polis diterbitkan langsung oleh perusahaan asuransi mitra resmi.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── PWA install components ───────────────────────────────────────────────────
export const PWAPopup: React.FC<{ onDismiss: () => void; onInstall: () => void }> = ({ onDismiss, onInstall }) => (
  <div className="fixed bottom-0 left-0 right-0 z-[200] p-4 animate-banner">
    <div className="max-w-md mx-auto rounded-3xl border border-white/10 backdrop-blur-xl overflow-hidden"
      style={{ background: 'rgba(15,23,42,0.97)', boxShadow: '0 -8px 60px rgba(22,163,74,0.15)' }}>
      <div className="relative p-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 animate-glow"
          style={{ background: 'rgba(22,163,74,0.1)', border: '1px solid rgba(22,163,74,0.3)' }}>
          <img loading="lazy" src="/surepath-logo-sm.png" alt="SurePath" className="w-10 h-10 object-contain" onError={(e)=>{(e.target as HTMLImageElement).style.display='none';}} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-black text-sm">Install SurePath</p>
          <p className="text-gray-400 text-xs mt-0.5 leading-relaxed">Akses lebih cepat langsung dari layar utama</p>
        </div>
        <div className="flex flex-col gap-2">
          <button onClick={onInstall} className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wide text-white transition-all"
            style={{ background: 'linear-gradient(135deg, #16a34a, #15803d)' }}>Install</button>
          <button onClick={onDismiss} className="px-4 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:text-gray-300 transition-colors">Nanti</button>
        </div>
      </div>
    </div>
  </div>
);

// ─── Chrome context — exposes the PWA install handler to nested sections ───────
export const SiteChromeContext = createContext<{ onInstall: () => void; installed: boolean }>({ onInstall: () => {}, installed: false });
export const useSiteChrome = () => useContext(SiteChromeContext);

// ─── 3D tilt hook — attach to any card for mouse-tracking perspective ─────────
export const use3DTilt = () => {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = useCallback((e: React.MouseEvent) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top)  / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 10}deg) scale(1.025)`;
  }, []);
  const onLeave = useCallback(() => {
    if (ref.current) ref.current.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg) scale(1)';
  }, []);
  return { ref, onMove, onLeave };
};

// ─── 3D scroll reveal — cards "come toward you" as they enter viewport ─────────
export const Reveal3D: React.FC<{ children: React.ReactNode; delay?: number; className?: string; from?: 'bottom'|'left'|'right' }> = ({
  children, delay = 0, className = '', from = 'bottom',
}) => {
  const { ref, visible } = useReveal(0.1);
  const hiddenTransform = from === 'left'
    ? 'perspective(1000px) rotateY(-20deg) translateX(-40px)'
    : from === 'right'
    ? 'perspective(1000px) rotateY(20deg) translateX(40px)'
    : 'perspective(1000px) rotateX(18deg) translateY(40px)';
  return (
    <div ref={ref} className={className} style={{
      transitionDelay: `${delay}ms`,
      opacity: visible ? 1 : 0,
      transform: visible ? 'perspective(1000px) rotateX(0deg) translateY(0px) translateX(0px)' : hiddenTransform,
      transition: 'opacity 0.85s cubic-bezier(0.22,1,0.36,1), transform 0.85s cubic-bezier(0.22,1,0.36,1)',
    }}>
      {children}
    </div>
  );
};
