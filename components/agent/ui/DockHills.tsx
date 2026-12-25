// Punggung bukit nav bar Agent App (v2.81.0), dipilih pemilik: "nav bar A".
//
// Dua lembar kertas di belakang tombol: bukit hijau muda dan bukit putih.
// Puncaknya berada tepat di bawah menu yang aktif dan meluncur ke sana dengan
// pegas saat menu diganti. Digambar dalam piksel layar, jadi bentuknya tidak
// melar di layar lebar. Hanya hiasan: semua nama dan tombolnya milik AgDock.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/** Lebar rancangan awal; ukuran bukit mengikuti lebar layar, dengan batas. */
const DESIGN_WIDTH = 390;
/** Tinggi garis putih dari atas bar, sama dengan --dock-crest di agent-nav.css. */
const SHOULDER = 33;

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
  const next = speed + (target - at) * 0.17 - speed * 0.42;
  return [at + next, next];
}

const DockHills: React.FC<{
  /** Bar tempat tombol berada; tombol aktifnya bertanda data-dock-active="true". */
  barRef: React.RefObject<HTMLElement | null>;
  activeId?: string;
}> = ({ barRef, activeId }) => {
  const calm = Boolean(useReducedMotion());
  const svgRef = useRef<SVGSVGElement>(null);
  const backRef = useRef<SVGPathElement>(null);
  const shadeRef = useRef<SVGPathElement>(null);
  const frontRef = useRef<SVGPathElement>(null);
  const spring = useRef({ at: 0, speed: 0, target: 0, raf: 0, last: 0, placed: false });

  const paint = useRef(() => {
    const svg = svgRef.current;
    const bar = barRef.current;
    if (!svg || !bar) return;
    const width = bar.clientWidth || DESIGN_WIDTH;
    const bottom = (bar.clientHeight || 118) + 1;
    const scale = Math.min(1.15, Math.max(0.84, width / DESIGN_WIDTH));
    const { at } = spring.current;
    const front: Ridge = { peak: at, height: 21, spread: 70 * scale, shoulder: SHOULDER };
    // Bukit belakang sedikit tertinggal ke arah tengah, supaya hijaunya mengintip.
    const back: Ridge = { peak: at + (width / 2 - at) * 0.07, height: 25, spread: 86 * scale, shoulder: SHOULDER - 3 };
    svg.setAttribute('viewBox', `0 0 ${width} ${bottom}`);
    backRef.current?.setAttribute('d', ridgePath(back, width, bottom));
    shadeRef.current?.setAttribute('d', ridgePath({ ...front, shoulder: SHOULDER - 1.5 }, width, bottom));
    frontRef.current?.setAttribute('d', ridgePath(front, width, bottom));
  });

  const aim = (): boolean => {
    const bar = barRef.current;
    const button = bar?.querySelector<HTMLElement>('[data-dock-active="true"]');
    if (!bar || !button) return false;
    const frame = bar.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    spring.current.target = box.left - frame.left + box.width / 2;
    return true;
  };

  const settle = () => {
    const s = spring.current;
    if (s.raf) window.cancelAnimationFrame(s.raf);
    Object.assign(s, { at: s.target, speed: 0, raf: 0, last: 0, placed: true });
    paint.current();
  };

  // Menu berganti: meluncur. Gambar pertama dan gerak yang dikurangi: langsung di tempat.
  useLayoutEffect(() => {
    const s = spring.current;
    if (!aim() || !s.placed || calm) { settle(); return; }
    if (s.raf) return; // sudah bergerak; cukup ganti tujuannya
    const tick = (now: number) => {
      // Langkah tetap 1/60 detik, jadi kecepatannya sama di layar 60 dan 120 Hz.
      let steps = s.last ? Math.min(4, Math.round((now - s.last) / (1000 / 60) + 0.25)) : 1;
      if (steps > 0) s.last = now;
      while (steps-- > 0) [s.at, s.speed] = springStep(s.at, s.speed, s.target);
      if (Math.abs(s.target - s.at) < 0.2 && Math.abs(s.speed) < 0.2) { settle(); return; }
      paint.current();
      s.raf = window.requestAnimationFrame(tick);
    };
    s.raf = window.requestAnimationFrame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, calm]);

  // Layar diputar atau lebarnya berubah: gambar ulang tanpa gerak.
  useEffect(() => {
    const bar = barRef.current;
    const redraw = () => { aim(); settle(); };
    const watch = bar && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redraw) : null;
    if (bar) watch?.observe(bar);
    const s = spring.current;
    return () => { watch?.disconnect(); if (s.raf) window.cancelAnimationFrame(s.raf); s.raf = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <svg ref={svgRef} className="ag-dock__hills" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path ref={backRef} className="ag-dock__hill ag-dock__hill--back" />
      <path ref={shadeRef} className="ag-dock__hill ag-dock__hill--shade" />
      <path ref={frontRef} className="ag-dock__hill ag-dock__hill--front" />
    </svg>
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
