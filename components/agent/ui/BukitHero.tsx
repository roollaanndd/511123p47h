// Kepala layar "Bukit bertingkat" (v2.75.0): Beranda, Dompet, dan Profil.
//
// Langit hijau tua dengan bukit kertas berlapis yang turun sampai ke halaman,
// satu set dengan ilustrasi pengenalan (PaperScene). Tiap layar memakainya
// berbeda:
//   Beranda  mobil yang melaju di jalan (AgHeroScene), matahari atau bulan di
//            belakangnya. Bukit dan jalannya yang bergerak (v2.98.0).
//   Dompet   tiap lapisan bukit memuat satu angka (AgHeroStrata).
//   Profil   jendela perisai yang lapisannya bertambah mengikuti tier
//            (AgTierBadge).
//
// Murni tampilan. Gambarnya dibuat sendiri (scripts/art/kertas/bukit.py dan
// melaju.py), tepi halamannya SVG supaya warnanya ikut mode terang dan gelap.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useScrollChrome } from '../../shared/nav';

export type DayPart = 'pagi' | 'siang' | 'sore' | 'malam';

/** Bagian hari yang sama dipakai untuk sapaan dan langit di kepala layar. */
export function dayPartOf(hour: number): DayPart {
  if (hour < 4) return 'malam';
  if (hour < 11) return 'pagi';
  if (hour < 15) return 'siang';
  if (hour < 18) return 'sore';
  return 'malam';
}
const currentPart = () => dayPartOf(new Date().getHours());

/** Bagian hari sekarang; ikut berganti saat aplikasi dibuka lagi. */
export function useDayPart(): DayPart {
  const [part, setPart] = useState<DayPart>(currentPart);
  useEffect(() => {
    const sync = () => { if (!document.hidden) setPart(currentPart()); };
    document.addEventListener('visibilitychange', sync);
    const id = window.setInterval(sync, 10 * 60_000);
    return () => { document.removeEventListener('visibilitychange', sync); window.clearInterval(id); };
  }, []);
  return part;
}

/** Lapisan jalan dari yang terjauh; gambar dan kecepatannya di agent-bukit.css. */
const LANES = ['jauh', 'tengah', 'dekat', 'jalan'] as const;

/** Unduh gambar kepala layar lebih dulu supaya pindah layar tidak berkedip. */
export function warmHeroArt(tierLayers: number, part: DayPart = currentPart()): void {
  for (const src of [
    ...LANES.map(l => `/art/melaju/${l}.webp`),
    '/art/melaju/mobil.webp',
    '/art/melaju/roda.webp',
    `/art/bukit/${part === 'malam' ? 'bulan' : 'matahari'}.webp`,
    '/art/bukit/koin.webp',
    `/art/bukit/lencana-${tierLayers}.webp`,
  ]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  }
}

/* Tepi kertas: satu gelombang dan dua bayangan tipis di belakangnya. */
const EDGES = [
  'M0 16 C48 5 104 3 164 12 S292 31 390 13 V40 H0 Z',
  'M0 9 C70 22 132 27 202 18 S330 4 390 14 V40 H0 Z',
  'M0 19 C60 26 118 20 178 11 S306 5 390 20 V40 H0 Z',
  'M0 12 C56 3 126 8 196 19 S326 24 390 9 V40 H0 Z',
] as const;
export const AgPaperEdge: React.FC<{ shape?: 0 | 1 | 2 | 3 }> = ({ shape = 0 }) => (
  <svg className="agb-edge" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className="agb-edge__far" d={EDGES[shape]} transform="translate(0 -5)" />
    <path className="agb-edge__near" d={EDGES[shape]} transform="translate(0 -2)" />
    <path className="agb-edge__sheet" d={EDGES[shape]} />
  </svg>
);

/* Matahari terbit sekali. Saat kerangka muat diganti isinya, kepala layar yang
 * baru dipasang selagi yang lama masih ada; di situ tidak perlu terbit lagi. */
let orbsOnScreen = 0;
function useOrbStill(): true | undefined {
  const [still] = useState(() => orbsOnScreen > 0);
  useLayoutEffect(() => {
    orbsOnScreen += 1;
    return () => { orbsOnScreen -= 1; };
  }, []);
  return still || undefined;
}

/** Berhenti bergerak selama adegannya tidak terlihat, supaya baterai hemat. */
function usePauseOffscreen(ref: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const seen = new IntersectionObserver(([entry]) => { el.toggleAttribute('data-paused', !entry.isIntersecting); });
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref]);
}

/**
 * Kepala Beranda: mobilnya diam, dunianya yang lewat. Semua lapisan memakai jam
 * yang sama (`--agb-t`), jadi pergantian dari kerangka muat tidak melompat.
 */
export const AgHeroScene: React.FC<{ part: DayPart }> = ({ part }) => {
  const still = useOrbStill();
  const scene = useRef<HTMLDivElement>(null);
  usePauseOffscreen(scene);
  const [clock] = useState(() => `${-(performance.now() / 1000).toFixed(2)}s`);
  return (
    <div ref={scene} className="agb-scene" data-still={still} data-part={part} style={{ ['--agb-t' as string]: clock }} aria-hidden="true">
      <img
        className="agb-scene__orb" src={`/art/bukit/${part === 'malam' ? 'bulan' : 'matahari'}.webp`} alt=""
        width={320} height={320} decoding="async" draggable={false}
      />
      <div className="agb-land">
        {LANES.map(l => <span key={l} className="agb-lane" data-lane={l} />)}
        <span className="agb-car">
          <span className="agb-car__beam" />
          <span className="agb-car__body" />
          <span className="agb-car__wheel" />
          <span className="agb-car__wheel" data-front="true" />
        </span>
      </div>
    </div>
  );
};

export interface AgStratum {
  id: string;
  label: string;
  hint?: string;
  value: React.ReactNode;
  /** Emas hanya untuk uang yang masih menunggu. */
  waiting?: boolean;
  /** Lapisan yang bisa diketuk membuka daftarnya (v2.77.0). */
  onOpen?: () => void;
  openLabel?: string;
  /** Warna lapisan bila bukan urutannya: 1 paling gelap, 3 daun muda. */
  tone?: 1 | 2 | 3;
}

/** Lapisan bukit yang masing-masing memuat satu angka (Dompet, Peringkat). */
export const AgHeroStrata: React.FC<{ items: AgStratum[]; label: string; coin?: boolean }> = ({ items, label, coin = true }) => {
  const still = useOrbStill();
  return (
    <div className="agb-strata" data-still={still}>
      {coin && <img className="agb-strata__coin" src="/art/bukit/koin.webp" alt="" aria-hidden="true" width={320} height={320} decoding="async" draggable={false} />}
      <dl aria-label={label}>
        {items.map((s, i) => (
          <div key={s.id} className="agb-layer" data-layer={s.tone ?? i + 1} style={{ ['--i' as string]: i }}>
            <AgPaperEdge shape={(i % 4) as 0 | 1 | 2 | 3} />
            <dt className="agb-layer__label">{s.label}{s.hint && <span className="agb-layer__hint">{s.hint}</span>}</dt>
            <dd className="agb-layer__value" data-waiting={s.waiting || undefined}>
              {s.value}
              {s.onOpen && (
                <>
                  <svg className="agb-layer__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 5.500 6.500 6.500L9 18.500" /></svg>
                  <button type="button" className="agb-layer__hit" onClick={s.onOpen} aria-label={s.openLabel ?? s.label} />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

/** Dua punggung bukit tanpa angka, untuk kepala layar yang isinya di langit. */
export const AgHeroRidge: React.FC = () => (
  <div className="agb-ridge" aria-hidden="true">
    <div className="agb-ridge__layer"><AgPaperEdge shape={3} /></div>
    <div className="agb-ridge__layer"><AgPaperEdge shape={1} /></div>
  </div>
);

/** Lapisan perisai: 1 untuk tier awal, 2 untuk tier pertama di atasnya, lalu 3.
 *  Urutan dari admin mulai dari 0 (tier awal), jadi Mitra Bintang ada di 1. */
export const tierLayers = (tier: { rank: number; is_default: boolean } | null | undefined): 1 | 2 | 3 => {
  if (!tier || tier.is_default) return 1;
  return tier.rank > 1 ? 3 : 2;
};

/** Jendela perisai berisi foto atau inisial mitra. */
export const AgTierBadge: React.FC<{ layers: 1 | 2 | 3; children: React.ReactNode; size?: 's' }> = ({ layers, children, size }) => (
  <span className="agb-badge" data-layers={layers} data-size={size}>
    <span className="agb-badge__window">{children}</span>
    <img className="agb-badge__rim" src={`/art/bukit/lencana-${layers}.webp`} alt="" aria-hidden="true" width={450} height={450} decoding="async" draggable={false} />
  </span>
);

/** Warna langit paling atas per bagian hari; sama dengan --agb-sky-1 di CSS. */
const SKY_TOP: Record<DayPart, string> = { pagi: '#0F4728', siang: '#0F4A2B', sore: '#1B4327', malam: '#0A2B1D' };

/**
 * Selama kepala bukit ada di layar, akar aplikasi memakai data-hero: bar atas
 * memakai teks putih dan pita di belakangnya ikut hijau. Dipasang dari sini,
 * bukan dari nama layar, supaya formulir atau pesan gagal muat di layar yang
 * sama tetap memakai bar biasa. Bilah status HP ikut berganti warna.
 */
export function useHeroStage(part: DayPart) {
  const { atTop } = useScrollChrome({ topThreshold: 10 });
  useLayoutEffect(() => {
    const app = document.querySelector<HTMLElement>('.ag-app[data-screen]');
    if (!app) return undefined;
    app.dataset.hero = part;
    return () => { delete app.dataset.hero; };
  }, [part]);
  useEffect(() => {
    if (!atTop) return undefined;
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map(m => m.content);
    metas.forEach(m => { m.content = SKY_TOP[part]; });
    return () => { metas.forEach((m, i) => { m.content = before[i]; }); };
  }, [atTop, part]);
}

/** Rangka kepala layar: isi di langit, adegan di bawahnya, lalu tepi halaman. */
const BukitHero: React.FC<{
  part: DayPart;
  children: React.ReactNode;
  scene?: React.ReactNode;
  edge?: 0 | 1 | 2 | 3;
  className?: string;
  label?: string;
}> = ({ part, children, scene, edge = 0, className = '', label }) => {
  useHeroStage(part);
  return (
    <section className={`agb-hero ${className}`.trim()} data-part={part} aria-label={label}>
      <div className="agb-hero__sky">{children}</div>
      {scene}
      <AgPaperEdge shape={edge} />
    </section>
  );
};

export default BukitHero;
