// Panggung foto untuk layar depan, masuk, dan daftar mitra (v2.102.0).
//
// Satu foto asli (jalan pegunungan saat senja) dipasang sekali di belakang semua
// layar sebelum masuk. Pindah layar hanya menggeser kameranya, jadi fotonya tidak
// pernah berkedip atau diunduh ulang. Lampu mobilnya bagian dari antarmuka:
//   hello   dibuka: cahaya berjalan di pagar jalan sampai lampunya menyala
//   unlock  Masuk ditekan atau mobilnya disentuh: berkedip dua kali
//   busy    sedang menunggu server
//   bad     ditolak: lampu hazard kuning
//
// Hiasan saja: semua pesan tetap tertulis di lembarnya, dan geraknya mati bila HP
// meminta gerak dikurangi. Posisi lampu dan pagar dalam persen dari fotonya
// (agent-foto.css); ganti fotonya berarti ukur ulang di sana.
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../../../src/styles/agent-foto.css';
import { useDayPart } from '../ui/BukitHero';
import { vibrate } from '../../ui/haptics';
import { STAGE_PHOTO } from './stagePhoto';

export type StagePose = 'cover' | 'sheet';
export type StageLamp = 'idle' | 'hello' | 'unlock' | 'busy' | 'bad';

/** Dua puluh piksel fotonya: tampil sebelum berkas aslinya sampai. */
const FIRST_GLIMPSE = 'data:image/webp;base64,UklGRowAAABXRUJQVlA4IIAAAACwBACdASoUABkAPuVepk2pJSOiN/VYASAciUAVgAIeGeBL/OWEQnTeqFVMCdogAP7FXrBbaO0CFFMRJe/X+eXL28ek4+oPh3rTK1wEuW8+BxBz4z73X4mU2AGXJ02f/hx/1He4OUsr6+j7byZNzax9PJl6ppozGOUApLU8EAAAAA==';

/** Cahaya yang selesai sendiri, lalu kembali diam. */
const ONE_SHOT = new Set(['pa-lamp-hello', 'pa-lamp-unlock', 'pa-lamp-bad']);

/** Bilah status HP menyambung dengan langit di fotonya. */
const STATUS_BAR = { day: '#BCAE95', night: '#0A1D10' };

/* Ukuran di fotonya, sebagai bagian dari lebar atau tingginya. */
const PHOTO = { ratio: STAGE_PHOTO.width / STAGE_PHOTO.height, focusX: 0.55, carY: 0.488, carHeight: 0.175 };
/** Baris logo dan tombol kembali di atas foto. */
const TOP_BAR = 56;

/**
 * Letak kamera saat lembar formulir terbuka: seluruh mobil terlihat di antara
 * baris logo dan tepi lembar, sebesar yang muat, dan tepi fotonya tidak pernah
 * tampak. Fotonya menutup layar seperti `.pa-stage__cam` di agent-foto.css.
 */
export function cameraFor(band: number, width: number, height: number): { zoom: number; x: number; y: number } {
  const photoH = Math.max(height, width / PHOTO.ratio);
  const photoW = photoH * PHOTO.ratio;
  const room = Math.max(band - TOP_BAR, 40);
  const zoom = Math.max((width * 1.04) / photoW, Math.min(1.2, Math.max(0.8, (room * 0.92) / (photoH * PHOTO.carHeight))));
  const left = Math.min(0, Math.max(width - photoW, width / 2 - PHOTO.focusX * photoW)) - PHOTO.focusX * photoW * (zoom - 1);
  // Mobil kecil digeser ke kanan, menjauh dari logonya; mobil besar ke tengah.
  const wish = width * (0.05 - 0.14 * Math.min(1, Math.max(0, (zoom - 0.85) / 0.35)));
  const x = Math.min(-left, Math.max(width - left - photoW * zoom, wish));
  const y = Math.min(0, TOP_BAR + room * 0.52 - photoH * PHOTO.carY * zoom);
  return { zoom, x, y };
}

interface Stage {
  pose: (pose: StagePose) => void;
  lamp: (kind: StageLamp) => void;
  /** Tinggi foto yang terlihat di atas lembar; kameranya mengarah ke sana. */
  band: (px: number) => void;
  /** Benar sampai lembar pertama tampil; lembar berikutnya hanya berganti isi. */
  isFirstSheet: () => boolean;
  sheetShown: () => void;
  /** Geser pandangan; 0 kembali ke tengah. */
  look: (px: number | null) => void;
  /** Sentuhan di mobil menyalakan lampunya. */
  touch: (x: number, y: number) => void;
}
const StageContext = createContext<Stage | null>(null);
export const useStage = (): Stage | null => useContext(StageContext);

function useStatusBar(color: string) {
  useLayoutEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map(m => m.content);
    metas.forEach(m => { m.content = color; });
    return () => { metas.forEach((m, i) => { m.content = before[i]; }); };
  }, [color]);
}

/** Tinggi layar tanpa papan ketik, supaya fotonya tidak mengecil saat mengetik. */
function useLockedHeight(root: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    let width = 0;
    let height = 0;
    const measure = () => {
      const turned = window.innerWidth !== width;
      if (!turned && window.innerHeight <= height) return;
      width = window.innerWidth;
      height = window.innerHeight;
      root.current?.style.setProperty('--pa-h', `${height}px`);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [root]);
}

export const PartnerStageHost: React.FC<{ start?: StagePose; children: React.ReactNode }> = ({ start = 'sheet', children }) => {
  const root = useRef<HTMLDivElement>(null);
  const car = useRef<HTMLSpanElement>(null);
  const firstSheet = useRef(true);
  const night = useDayPart() === 'malam';
  const [pose, setPose] = useState<StagePose>(start);
  const [lamp, setLamp] = useState<{ kind: StageLamp; n: number }>({ kind: 'hello', n: 0 });
  // Kamera baru bergerak setelah gambar pertama tampil di tempatnya.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(true), 60);
    return () => window.clearTimeout(id);
  }, []);
  useStatusBar(night ? STATUS_BAR.night : STATUS_BAR.day);
  useLockedHeight(root);

  const stage = useMemo<Stage>(() => {
    const light = (kind: StageLamp) => setLamp(now => {
      if (now.kind === kind && kind === 'idle') return now;
      // Kedipan yang sedang berjalan selesai dulu.
      if (kind === 'idle' && (now.kind === 'hello' || now.kind === 'unlock')) return now;
      return { kind, n: now.n + 1 };
    });
    return {
      pose: setPose,
      lamp: light,
      band: (px) => {
        const el = root.current;
        if (!el || !px) return;
        const { zoom, x, y } = cameraFor(px, el.clientWidth, parseFloat(el.style.getPropertyValue('--pa-h')) || window.innerHeight);
        el.style.setProperty('--pa-zoom', zoom.toFixed(3));
        el.style.setProperty('--pa-x', `${Math.round(x)}px`);
        el.style.setProperty('--pa-y', `${Math.round(y)}px`);
      },
      isFirstSheet: () => firstSheet.current,
      sheetShown: () => { firstSheet.current = false; },
      look: (px) => {
        const el = root.current;
        if (!el) return;
        el.toggleAttribute('data-looking', px !== null);
        el.style.setProperty('--pa-look', `${px ?? 0}px`);
      },
      touch: (x, y) => {
        const box = car.current?.getBoundingClientRect();
        if (!box?.width || x < box.left || x > box.right || y < box.top || y > box.bottom) return;
        vibrate('tap');
        // Selagi menunggu server, lampunya tetap bercerita tentang itu.
        setLamp(now => (now.kind === 'busy' ? now : { kind: 'unlock', n: now.n + 1 }));
      },
    };
  }, []);

  return (
    <StageContext.Provider value={stage}>
      <div ref={root} className="pa-host" data-pose={pose} data-night={night || undefined} data-settled={settled || undefined}>
        <div className="pa-stage" aria-hidden="true">
          <div className="pa-stage__cam" style={{ backgroundImage: `url("${FIRST_GLIMPSE}")` }}>
            <img
              src={STAGE_PHOTO.src} srcSet={STAGE_PHOTO.srcSet} sizes={STAGE_PHOTO.sizes}
              width={STAGE_PHOTO.width} height={STAGE_PHOTO.height}
              alt="" decoding="async" fetchPriority="high" draggable={false}
            />
            <span className="pa-stage__night" />
            <span key={`path-${lamp.n}`} className="pa-stage__path" data-lamp={lamp.kind}>
              <span className="pa-stage__rail"><i /></span>
              <span className="pa-stage__rail pa-stage__rail--far"><i /></span>
            </span>
            <span
              key={`light-${lamp.n}`} className="pa-stage__light" data-lamp={lamp.kind}
              onAnimationEnd={e => { if (ONE_SHOT.has(e.animationName)) setLamp(now => ({ kind: 'idle', n: now.n })); }}
            >
              <span className="pa-stage__lamp" />
              <span className="pa-stage__lamp pa-stage__lamp--right" />
            </span>
            <span ref={car} className="pa-stage__car" />
          </div>
          <div className="pa-stage__shade" />
        </div>
        {children}
      </div>
    </StageContext.Provider>
  );
};

export default PartnerStageHost;
