import React, { useEffect, useRef, useState } from 'react';
import '../../styles/site-kertas.css';

/* Komponen website marketing "kertas berlapis" (v2.75). Satu keluarga dengan
 * ilustrasi Apps Mitra (public/art/kertas). Semua gambar di public/art/situs
 * dibuat sendiri dengan scripts/art/kertas/situs.py; video latar lama dipotong
 * persegi dan diperingan di public/video. */

// ─── Muncul saat digulir ──────────────────────────────────────────────────────
export function useInView<T extends Element>(opts: IntersectionObserverInit = { rootMargin: '0px 0px -8% 0px' }) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, opts);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { ref, inView };
}

export const SkReveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'li' }> = ({ children, className = '', delay = 0, as = 'div' }) => {
  const { ref, inView } = useInView<HTMLDivElement>();
  const Tag = as as 'div';
  return (
    <Tag ref={ref} className={`sk-reveal ${inView ? 'is-in' : ''} ${className}`.trim()} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  );
};

// ─── Ikon kertas ──────────────────────────────────────────────────────────────
export type IkonName =
  | 'mobil' | 'perjalanan' | 'diri' | 'gadget' | 'kesehatan' | 'iklim'
  | 'rumah' | 'hewan' | 'kargo' | 'toko' | 'ai';

/** Produk → ikon. Slug produk baru (rumah, toko, kargo, hewan) langsung dapat ikon. */
export const PRODUCT_IKON: Record<string, IkonName> = {
  car: 'mobil', travel: 'perjalanan', pa: 'diri', property: 'gadget', gadget: 'gadget',
  health: 'kesehatan', climate: 'iklim', home: 'rumah', house: 'rumah', shop: 'toko', shops: 'toko',
  retail: 'toko', cargo: 'kargo', pet: 'hewan',
};

export const PaperIkon: React.FC<{ name: IkonName; size?: 'sm' | 'md' | 'lg'; alt?: string; className?: string }> = ({ name, size = 'md', alt = '', className = '' }) => (
  <span className={`sk-ikon ${size === 'lg' ? 'sk-ikon--lg' : size === 'sm' ? 'sk-ikon--sm' : ''} ${className}`.trim()}>
    <img
      src={`/art/situs/ikon-${name}-192.webp`}
      srcSet={`/art/situs/ikon-${name}-192.webp 192w, /art/situs/ikon-${name}-384.webp 384w`}
      sizes={size === 'lg' ? '112px' : size === 'sm' ? '56px' : '72px'}
      width={192} height={192} alt={alt} aria-hidden={alt ? undefined : true}
      loading="lazy" decoding="async" draggable={false}
    />
  </span>
);

// ─── Adegan kertas Apps Mitra (dipakai ulang di website) ──────────────────────
export type SceneName = 'jual' | 'stnk' | 'komisi' | 'penawaran' | 'pasang' | 'verifikasi' | 'klaim' | 'klien' | 'peringkat';
export const PaperStage: React.FC<{ name: SceneName; alt?: string; className?: string; eager?: boolean }> = ({ name, alt = '', className = '', eager }) => (
  <div className={`sk-stage ${className}`.trim()}>
    <img
      src={`/art/kertas/${name}-840.webp`}
      srcSet={`/art/kertas/${name}-840.webp 840w, /art/kertas/${name}-1680.webp 1680w`}
      sizes="(min-width: 1024px) 360px, 92vw"
      width={1680} height={1200} alt={alt} aria-hidden={alt ? undefined : true}
      loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
    />
  </div>
);

// ─── Video di dalam bingkai kertas berlapis ──────────────────────────────────
export type VideoName = 'bg1' | 'bg2' | 'bg3' | 'bg4' | 'hero';

const wantsMotion = () => {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData) return false;
  if (c?.effectiveType && /(^|-)2g$/.test(c.effectiveType)) return false;
  return true;
};

/**
 * Poster (WebP ringan) tampil langsung dan jadi gambar LCP. Videonya baru
 * diunduh setelah halaman tenang, hanya bila pengunjung tidak memilih kurangi
 * gerakan atau hemat data, dan berhenti saat bingkai keluar layar. HP dapat
 * versi 480 px, layar besar 720 px.
 */
export const PaperVideo: React.FC<{
  name: VideoName;
  priority?: boolean;
  label?: string;
  children?: React.ReactNode;
  className?: string;
}> = ({ name, priority, label, children, className = '' }) => {
  const box = useRef<HTMLDivElement | null>(null);
  const vid = useRef<HTMLVideoElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!wantsMotion()) return;
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    const pick = () => {
      const px = el.clientWidth * Math.min(window.devicePixelRatio || 1, 2);
      return `/video/${name}-${px > 900 ? 720 : 480}.mp4`;
    };
    const start = () => { if (!cancelled) setSrc(pick()); };
    const idle = (cb: () => void) => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout: 2500 });
      else setTimeout(cb, 1200);
    };
    let io: IntersectionObserver | null = null;
    const arm = () => {
      if (typeof IntersectionObserver === 'undefined') { start(); return; }
      io = new IntersectionObserver(([e]) => {
        const v = vid.current;
        if (e.isIntersecting) {
          if (!v) start();
          else v.play().catch(() => {});
        } else if (v) v.pause();
      }, { rootMargin: '120px' });
      io.observe(el);
    };
    if (document.readyState === 'complete') idle(arm);
    else window.addEventListener('load', () => idle(arm), { once: true });
    return () => { cancelled = true; io?.disconnect(); };
  }, [name]);

  useEffect(() => {
    const v = vid.current;
    if (!v || !src) return;
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.play().catch(() => {});
  }, [src]);

  const poster = `/video/${name}-poster.webp`;
  return (
    <div ref={box} className={`sk-frame ${className}`.trim()} role={label ? 'img' : undefined} aria-label={label}>
      <div className="sk-frame__win">
      <div className="sk-frame__video" style={{ backgroundImage: `url(${poster})` }}>
        <img src={poster} alt="" aria-hidden width={720} height={720}
          fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} decoding="async" />
        {src && (
          <video ref={vid} src={src} muted loop playsInline autoPlay preload="auto" aria-hidden="true"
            poster={poster} style={{ position: 'absolute', inset: 0 }} />
        )}
      </div>
      </div>
      <img className="sk-frame__art" src="/art/situs/bingkai-kertas-700.webp"
        srcSet="/art/situs/bingkai-kertas-700.webp 700w, /art/situs/bingkai-kertas-1000.webp 1000w, /art/situs/bingkai-kertas-1400.webp 1400w"
        sizes="(min-width: 1024px) 560px, 66vw" width={1400} height={1400} alt="" aria-hidden
        fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} decoding="async" draggable={false} />
      {children}
    </div>
  );
};

// ─── Hero halaman ─────────────────────────────────────────────────────────────
export const PageHero: React.FC<{
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lead?: React.ReactNode;
  actions?: React.ReactNode;
  note?: React.ReactNode;
  video?: VideoName;
  videoLabel?: string;
  art?: React.ReactNode;
  compact?: boolean;
}> = ({ eyebrow, title, lead, actions, note, video, videoLabel, art, compact }) => (
  <section className="sk-hero sk-sky" style={{ paddingTop: compact ? 112 : 96, paddingBottom: compact ? 'clamp(64px, 9vw, 110px)' : 'clamp(90px, 12vw, 150px)' }}>
    <PaperLeaves set="hero" />
    {!compact && <PaperSun className="hidden lg:block" style={{ width: 220, right: '4%', top: 70 }} />}
    <div className={`sk-wrap grid items-center gap-8 lg:gap-16 ${video || art ? 'lg:grid-cols-[1.05fr_1fr]' : ''}`}>
      <div className={video || art ? '' : 'max-w-3xl'}>
        {eyebrow && <span className="sk-eyebrow">{eyebrow}</span>}
        <h1 className="sk-h1">{title}</h1>
        {lead && <p className="sk-lead mt-5 max-w-xl">{lead}</p>}
        {actions && <div className="mt-8 flex flex-wrap gap-3">{actions}</div>}
        {note && <div className="mt-6">{note}</div>}
      </div>
      {video && <PaperVideo name={video} priority label={videoLabel} className="max-w-[560px] w-full mx-auto lg:mx-0 lg:ml-auto" />}
      {!video && art}
    </div>
    <PaperHills tone="sky" />
  </section>
);


// ─── Hiasan warna (v2.91): bukit kertas, matahari, daun melayang ─────────────
type HillTone = 'sky' | 'forest' | 'footer' | 'sun';
const HILL_COLORS: Record<HillTone, [string, string, string]> = {
  sky: ['#D6EEB4', '#A8D56A', '#FFFFFF'],       // hero → halaman putih di bawahnya
  forest: ['#C6E69A', '#7DB843', '#187038'],    // tepi pita hutan
  footer: ['#C6E69A', '#5FA33A', '#0F4724'],    // atas footer
  sun: ['#D6EEB4', '#A8D56A', '#FFF6DA'],       // pita hutan → pita matahari
};
/** Tiga lapis bukit kertas di tepi bawah (atau atas, dengan flip) sebuah pita. */
export const PaperHills: React.FC<{ tone?: HillTone; top?: boolean; className?: string }> = ({ tone = 'sky', top = false, className = '' }) => {
  const [a, b, c] = HILL_COLORS[tone];
  return (
    <svg className={`sk-hills ${top ? 'sk-hills--top' : ''} ${className}`.trim()} viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden focusable="false">
      <path fill={a} d="M0 70 C 160 30, 300 34, 430 58 S 720 108, 900 64 S 1220 10, 1440 48 L1440 150 L0 150 Z" />
      <path fill={b} d="M0 104 C 200 70, 360 82, 520 100 S 820 128, 1010 96 S 1300 66, 1440 88 L1440 150 L0 150 Z" />
      <path fill={c} d="M0 130 C 240 112, 420 120, 640 132 S 1020 146, 1200 128 S 1380 118, 1440 124 L1440 150 L0 150 Z" />
    </svg>
  );
};

const LEAF_D = 'M0 18 C1 7 9 0 22 0 C21 11 13 18 0 18 Z';
type LeafSpot = { x: string; y: string; s: number; r: number; c: string; wide?: boolean };
const LEAF_SETS: Record<'hero' | 'band' | 'dark', LeafSpot[]> = {
  hero: [
    { x: '6%', y: '18%', s: 26, r: -20, c: '#8DC63F', wide: true },
    { x: '44%', y: '9%', s: 18, r: 30, c: '#C6E69A', wide: true },
    { x: '92%', y: '58%', s: 22, r: 140, c: '#7DB843' },
    { x: '52%', y: '74%', s: 16, r: 200, c: '#F6C343', wide: true },
  ],
  band: [
    { x: '3%', y: '14%', s: 22, r: -30, c: '#A8D56A', wide: true },
    { x: '95%', y: '22%', s: 18, r: 120, c: '#F6C343' },
    { x: '90%', y: '82%', s: 24, r: 210, c: '#7DB843' },
  ],
  dark: [
    { x: '4%', y: '20%', s: 22, r: -25, c: '#7DB843', wide: true },
    { x: '94%', y: '16%', s: 18, r: 130, c: '#F6C343' },
    { x: '88%', y: '84%', s: 26, r: 200, c: '#C6E69A' },
  ],
};
/** Beberapa daun kertas sebagai hiasan pita. Disembunyikan dari pembaca layar. */
export const PaperLeaves: React.FC<{ set?: keyof typeof LEAF_SETS }> = ({ set = 'band' }) => (
  <div className="sk-leaves" aria-hidden>
    {LEAF_SETS[set].map((l, i) => (
      <svg key={i} className={l.wide ? 'sk-leaf--wide' : undefined} width={l.s} height={l.s * 0.82} viewBox="0 0 22 18" style={{ left: l.x, top: l.y, ['--r' as string]: `${l.r}deg` } as React.CSSProperties}>
        <path d={LEAF_D} fill={l.c} />
        <path d="M1 17 C7 11 13 7 20 1.5" stroke="rgba(255,255,255,.55)" strokeWidth="1" fill="none" />
      </svg>
    ))}
  </div>
);

/** Matahari kertas bertingkat di pojok hero. */
export const PaperSun: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <svg className={className} style={{ position: 'absolute', zIndex: 0, pointerEvents: 'none', ...style }} viewBox="0 0 200 200" aria-hidden focusable="false">
    <circle cx="100" cy="100" r="96" fill="#FFF1C4" />
    <circle cx="100" cy="100" r="74" fill="#FBDC80" style={{ filter: 'drop-shadow(0 4px 8px rgba(180,120,0,.18))' }} />
    <circle cx="100" cy="100" r="52" fill="#F6C343" style={{ filter: 'drop-shadow(0 4px 8px rgba(180,120,0,.22))' }} />
  </svg>
);

// ─── Garis hijau yang tergambar saat digulir ─────────────────────────────────
export const JalurLine: React.FC<{ className?: string; d?: string; viewBox?: string }> = ({
  className = '', d = 'M0 40 C 180 10, 320 70, 520 38 S 860 8, 1200 40', viewBox = '0 0 1200 80',
}) => {
  const { ref, inView } = useInView<SVGSVGElement>();
  return (
    <svg ref={ref} className={`sk-jalur ${inView ? 'is-in' : ''} ${className}`.trim()} viewBox={viewBox} preserveAspectRatio="none" aria-hidden fill="none">
      <path d={d} pathLength={1} stroke="#7DB534" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

// ─── Ponsel dengan tangkapan layar aplikasi ──────────────────────────────────
export const AppPhone: React.FC<{ src: string; alt: string; className?: string }> = ({ src, alt, className = '' }) => (
  <div className={`sk-phone ${className}`.trim()}>
    <img src={src} alt={alt} width={390} height={844} loading="lazy" decoding="async" />
  </div>
);
