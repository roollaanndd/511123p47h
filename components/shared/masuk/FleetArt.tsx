// Armada di belakang layar masuk B2B (v2.105.0): foto udara lahan parkir.
//
// Petak kosong di kanannya menjadi tempat formulir. Letak ke-119 kendaraannya
// diukur dari fotonya, jadi garis hijaunya pas di tiap mobil. Menyorot mobil
// menunjukkan nomor unitnya, menekannya menandai dan mengirim gelombang ke
// seluruh armada. Gelombang yang sama bercerita saat masuk: berjalan selama
// menunggu server, kuning dua kali bila ditolak, menyala semua bila berhasil.
import React, { useEffect, useRef, useState } from 'react';
import { PortalPhotoLayer, type SceneMood } from './PortalStage';

/** Baris parkir: tinggi tengahnya, lalu kiri dan lebar tiap kendaraan (per seribu foto). */
const ROWS: number[][] = [
  [15, 109, 52, 165, 51, 219, 51],
  [62, 108, 51, 164, 51, 218, 55, 275, 44],
  [108, 106, 47, 153, 51, 214, 57, 276, 44],
  [156, 106, 56, 161, 55, 222, 52, 276, 49],
  [251, 105, 63, 170, 68],
  [298, 110, 49, 160, 55, 217, 49],
  [346, 107, 52, 160, 45, 208, 48],
  [392, 107, 52, 163, 54, 223, 48, 275, 51],
  [440, 107, 51, 163, 41, 207, 48, 258, 49],
  [491, 109, 57, 169, 52, 224, 57, 283, 52],
  [536, 101, 50, 152, 59, 217, 59],
  [632, 103, 51, 158, 49, 215, 49, 267, 58],
  [679, 104, 51, 156, 49, 207, 51, 260, 49],
  [728, 102, 53, 154, 52, 209, 49],
  [872, 102, 50, 154, 50, 206, 49, 255, 56],
  [922, 102, 50, 155, 49, 209, 48, 255, 58],
  [62, 379, 54, 437, 56],
  [109, 376, 63, 442, 67, 516, 77],
  [157, 376, 63, 442, 62, 508, 62],
  [205, 379, 45],
  [253, 375, 55, 434, 54, 489, 47, 537, 56],
  [302, 389, 47, 438, 54, 496, 54, 553, 44],
  [349, 394, 51, 450, 52, 503, 51, 555, 52],
  [396, 393, 53, 454, 39, 496, 47, 548, 54],
  [441, 380, 53, 434, 51, 487, 51, 544, 49],
  [489, 385, 49, 439, 49, 492, 56, 548, 49],
  [536, 381, 49, 432, 44, 479, 51, 531, 48],
  [583, 435, 43, 483, 49, 536, 50],
  [632, 390, 55, 446, 43, 490, 48, 541, 53],
  [679, 393, 45, 444, 50, 498, 38, 537, 48],
  [726, 387, 44, 432, 53, 487, 51, 542, 55],
  [776, 383, 51, 435, 58, 493, 47, 541, 48],
  [825, 381, 50, 433, 51, 482, 50],
  [924, 381, 51],
  [971, 379, 56, 434, 47],
];
const HALF = 22.5;
const W = 1344;
const H = 756;

interface Unit { x: number; y: number; w: number }
const UNITS: Unit[] = ROWS.flatMap(([y, ...cars]) =>
  Array.from({ length: cars.length / 2 }, (_, i) => ({ x: cars[i * 2], y, w: cars[i * 2 + 1] })));

type Wave = 'hello' | 'tap' | 'rest' | Exclude<SceneMood, 'idle'>;
/** Titik tepi formulir: gelombangnya berangkat dari sana. */
const FORM_EDGE: [number, number] = [655, 480];
const PACE: Record<Wave, number> = { hello: 1.5, tap: 0.9, rest: 0, busy: 1.3, bad: 0, done: 0.55 };

function unitAt(photo: HTMLElement, clientX: number, clientY: number): number {
  const box = photo.getBoundingClientRect();
  if (!box.width) return -1;
  const x = ((clientX - box.left) / box.width) * 1000;
  const y = ((clientY - box.top) / box.height) * 1000;
  return UNITS.findIndex(u => x >= u.x && x <= u.x + u.w && Math.abs(y - u.y) <= HALF);
}

export const FleetArt: React.FC<{ mood: SceneMood }> = ({ mood }) => {
  const photo = useRef<HTMLDivElement>(null);
  const [wave, setWave] = useState<{ kind: Wave; from: [number, number]; n: number }>({ kind: 'hello', from: FORM_EDGE, n: 0 });
  const [near, setNear] = useState(-1);
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    if (mood !== 'idle') setWave(now => ({ kind: mood, from: FORM_EDGE, n: now.n + 1 }));
    else setWave(now => (now.kind === 'busy' ? { ...now, kind: 'rest' } : now));
  }, [mood]);

  const tap = (e: React.PointerEvent) => {
    const i = photo.current ? unitAt(photo.current, e.clientX, e.clientY) : -1;
    if (i < 0) return;
    setPicked(now => (now.includes(i) ? now.filter(n => n !== i) : [...now, i]));
    // Selagi menunggu server, gelombangnya tetap bercerita tentang itu.
    if (mood !== 'busy' && mood !== 'done') {
      setWave(now => ({ kind: 'tap', from: [UNITS[i].x + UNITS[i].w / 2, UNITS[i].y], n: now.n + 1 }));
    }
  };
  const look = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !photo.current) return;
    const i = unitAt(photo.current, e.clientX, e.clientY);
    setNear(now => (now === i ? now : i));
  };
  const u = UNITS[near];

  return (
    <PortalPhotoLayer ref={photo} scene="armada" onPointerMove={look} onPointerLeave={() => setNear(-1)} onPointerDown={tap}>
      <svg className="pm-fleet" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <g key={wave.n} data-wave={wave.kind}>
          {UNITS.map((unit, i) => {
            const far = Math.hypot(unit.x + unit.w / 2 - wave.from[0], (unit.y - wave.from[1]) * (H / W));
            return (
              <rect
                key={i} x={(unit.x * W) / 1000} y={((unit.y - HALF) * H) / 1000}
                width={(unit.w * W) / 1000} height={(HALF * 2 * H) / 1000} rx="7"
                style={{ '--d': `${Math.round(far * PACE[wave.kind])}ms` } as React.CSSProperties}
              />
            );
          })}
        </g>
        {picked.map(i => (
          <g key={i} className="pm-fleet__pick" transform={`translate(${((UNITS[i].x + UNITS[i].w / 2) * W) / 1000} ${(UNITS[i].y * H) / 1000})`}>
            <g><circle r="9.5" /><path d="M-4 0.4 -1.2 3.2 4.2 -3" /></g>
          </g>
        ))}
      </svg>
      <span
        className="pm-unit" data-on={near >= 0 || undefined}
        style={u && { left: `${u.x / 10}%`, top: `${(u.y - HALF) / 10}%`, width: `${u.w / 10}%`, height: `${HALF / 5}%` }}
      >
        {u && <b>Unit {near + 1}</b>}
      </span>
    </PortalPhotoLayer>
  );
};

export default FleetArt;
