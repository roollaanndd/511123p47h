// Punggung bukit nav bar Agent App (v2.81.0), dipilih pemilik: "nav bar A".
//
// Dua lembar kertas di belakang tombol: bukit hijau muda dan bukit putih.
// Puncaknya berada tepat di bawah menu yang aktif. Saat menu diganti, bukitnya
// meluncur ke sana dan ikon yang dilewatinya ikut terangkat lalu turun lagi,
// jadi perpindahannya satu gerakan utuh (v2.98.0).
//
// Bentuknya digambar sekali dalam piksel layar; yang bergerak hanya transform,
// lewat Web Animations. Geraknya dikerjakan pengolah gambar HP, jadi tetap
// mulus walau layar barunya sedang disusun. Hanya hiasan: semua nama dan
// tombolnya milik AgDock.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/** Lebar rancangan awal; ukuran bukit mengikuti lebar layar, dengan batas. */
const DESIGN_WIDTH = 390;
/** Tinggi garis putih dari atas bar, sama dengan --dock-crest di agent-nav.css. */
const SHOULDER = 33;
/** Naiknya ikon di puncak; sama dengan `[aria-current] .ag-dock__icon` di agent-nav.css. */
const ICON_RISE = 16;
const ICON_GROW = 0.22;
const ICON_REST = 0.74;
const STEP = 1000 / 60;

export interface Ridge {
  /** Titik puncak, piksel dari kiri. */
  peak: number;
  height: number;
  /** Setengah lebar kaki bukit. */
  spread: number;
  /** Garis datar di kiri dan kanan bukit, piksel dari atas. */
  shoulder: number;
}

const n = (v: number) => Math.round(v * 100) / 100;

/** Garis punggung bukit, ditutup sampai ke dasar bar. */
export function ridgePath({ peak, height, spread, shoulder }: Ridge, width: number, bottom: number): string {
  const top = shoulder - height;
  return `M${n(Math.min(0, peak - spread))} ${n(shoulder)}L${n(peak - spread)} ${n(shoulder)}`
    + `C${n(peak - spread * 0.5)} ${n(shoulder)} ${n(peak - spread * 0.52)} ${n(top)} ${n(peak)} ${n(top)}`
    + `S${n(peak + spread * 0.5)} ${n(shoulder)} ${n(peak + spread)} ${n(shoulder)}`
    + `L${n(Math.max(width, peak + spread))} ${n(shoulder)}V${n(bottom)}H${n(Math.min(0, peak - spread))}Z`;
}

/** Satu langkah pegas (1/60 detik): posisi dan kecepatan berikutnya. */
export function springStep(at: number, speed: number, target: number): [number, number] {
  const next = speed + (target - at) * 0.05 - speed * 0.33;
  return [at + next, next];
}

/** Seluruh perjalanan puncak dari `from` sampai diam di `target`, satu titik tiap 1/60 detik. */
export function glidePath(from: number, speed: number, target: number): number[] {
  const path = [from];
  let [at, v] = [from, speed];
  while (path.length < 120) {
    [at, v] = springStep(at, v, target);
    if (Math.abs(target - at) < 0.3 && Math.abs(v) < 0.3) break;
    path.push(at);
  }
  path.push(target);
  return path;
}

/** Seberapa tinggi bukit mengangkat ikon yang berjarak `distance` dari puncak (0 sampai 1). */
export const liftAt = (distance: number, spread: number): number => (
  Math.abs(distance) >= spread ? 0 : (1 + Math.cos((Math.PI * distance) / spread)) / 2
);

const DockHills: React.FC<{
  /** Bar tempat tombol berada; tombol aktifnya bertanda data-dock-active="true". */
  barRef: React.RefObject<HTMLElement | null>;
  activeId?: string;
}> = ({ barRef, activeId }) => {
  const calm = Boolean(useReducedMotion());
  const backRef = useRef<SVGSVGElement>(null);
  const frontRef = useRef<SVGSVGElement>(null);
  const ride = useRef({ at: 0, width: DESIGN_WIDTH, tall: 0, spread: 70, placed: false, path: [] as number[], started: 0, running: [] as Animation[] });

  /** Letak bukit untuk satu titik puncak. Bukit belakang sedikit tertinggal ke tengah. */
  const place = (peak: number, back = false) => {
    const { width } = ride.current;
    const x = back ? peak + (width / 2 - peak) * 0.07 : peak;
    return `translate3d(${n(x - width)}px, 0, 0)`;
  };

  const rest = (peak: number) => {
    const r = ride.current;
    r.at = peak;
    r.placed = true;
    if (backRef.current) backRef.current.style.transform = place(peak, true);
    if (frontRef.current) frontRef.current.style.transform = place(peak);
  };

  const halt = () => {
    const r = ride.current;
    r.running.forEach(a => a.cancel());
    Object.assign(r, { running: [], path: [] });
  };

  const target = (): number | null => {
    const bar = barRef.current;
    const button = bar?.querySelector<HTMLElement>('[data-dock-active="true"]');
    if (!bar || !button) return null;
    const box = button.getBoundingClientRect();
    return box.left - bar.getBoundingClientRect().left + box.width / 2;
  };

  /** Gambar bentuknya sekali: dua kali lebar bar, puncaknya di tengah. */
  const draw = () => {
    const bar = barRef.current;
    if (!bar) return;
    const r = ride.current;
    r.width = bar.clientWidth || DESIGN_WIDTH;
    r.tall = bar.clientHeight;
    const bottom = (r.tall || 118) + 1;
    const scale = Math.min(1.15, Math.max(0.84, r.width / DESIGN_WIDTH));
    r.spread = 70 * scale;
    const wide = r.width * 2;
    const shape = (height: number, spread: number, shoulder: number) => ridgePath({ peak: r.width, height, spread, shoulder }, wide, bottom);
    for (const svg of [backRef.current, frontRef.current]) {
      svg?.setAttribute('viewBox', `0 0 ${wide} ${bottom}`);
      if (svg) Object.assign(svg.style, { width: `${wide}px`, height: `${bottom}px` });
    }
    backRef.current?.querySelector('path')?.setAttribute('d', shape(25, 86 * scale, SHOULDER - 3));
    const [shade, front] = frontRef.current?.querySelectorAll('path') ?? [];
    shade?.setAttribute('d', shape(21, r.spread, SHOULDER - 1.5));
    front?.setAttribute('d', shape(21, r.spread, SHOULDER));
  };

  // Menu berganti: meluncur. Gambar pertama dan gerak yang dikurangi: langsung di tempat.
  useLayoutEffect(() => {
    const r = ride.current;
    if (!r.placed) draw();
    const to = target();
    if (to === null) return;
    const bar = barRef.current;
    const front = frontRef.current;
    if (!r.placed || calm || !bar || typeof front?.animate !== 'function') { halt(); rest(to); return; }
    // Bila masih meluncur, lanjutkan dari titik dan kecepatan sekarang.
    const i = Math.min(r.path.length - 2, Math.floor((performance.now() - r.started) / STEP));
    const [from, speed] = i >= 0 ? [r.path[i], r.path[i + 1] - r.path[i]] : [r.at, 0];
    halt();
    const path = glidePath(from, speed, to);
    const timing = { duration: (path.length - 1) * STEP, easing: 'linear' };
    rest(to);
    Object.assign(r, { path, started: performance.now() });
    r.running = [
      front.animate(path.map(p => ({ transform: place(p) })), timing),
      backRef.current?.animate(path.map(p => ({ transform: place(p, true) })), timing),
    ].filter((a): a is Animation => Boolean(a));
    const left = bar.getBoundingClientRect().left;
    bar.querySelectorAll<HTMLElement>('.ag-dock__icon').forEach(icon => {
      const box = icon.parentElement?.getBoundingClientRect();
      if (!box) return;
      const center = box.left - left + box.width / 2;
      const lifts = path.map(p => liftAt(p - center, r.spread));
      if (!lifts.some(l => l > 0)) return;
      r.running.push(icon.animate(lifts.map(l => ({
        transform: `translateY(${n(-ICON_RISE * l)}px) scale(${n(1 + ICON_GROW * l)})`,
        opacity: n(ICON_REST + (1 - ICON_REST) * l),
      })), timing));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, calm]);

  // Layar diputar atau lebarnya berubah: gambar ulang tanpa gerak.
  useEffect(() => {
    const bar = barRef.current;
    const redraw = () => {
      const { width, tall, placed } = ride.current;
      if (placed && bar?.clientWidth === width && bar.clientHeight === tall) return;
      halt();
      draw();
      const to = target();
      if (to !== null) rest(to);
    };
    const watch = bar && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redraw) : null;
    if (bar) watch?.observe(bar);
    return () => { watch?.disconnect(); halt(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ag-dock__hills" aria-hidden="true">
      <svg ref={backRef} className="ag-dock__ridge" focusable="false">
        <path className="ag-dock__hill ag-dock__hill--back" />
      </svg>
      <svg ref={frontRef} className="ag-dock__ridge" focusable="false">
        <path className="ag-dock__hill ag-dock__hill--shade" />
        <path className="ag-dock__hill ag-dock__hill--front" />
      </svg>
    </div>
  );
};

/** Matahari di tengah bar: kamera dengan tanda tambah, tombol Jual. */
export const DockSun: React.FC = () => (
  <svg viewBox="0 0 32 32" width={32} height={32} aria-hidden="true" focusable="false">
    <path fill="#0F4A2A" d="M4 12a4 4 0 0 1 4-4h2.3l1.7-2.6a2 2 0 0 1 1.7-.9h4.6a2 2 0 0 1 1.7.9L21.7 8H24a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" />
    <path d="M16 12.2v9.6M11.2 17h9.6" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default DockHills;
