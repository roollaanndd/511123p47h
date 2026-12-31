// Panggung layar masuk portal (v2.106.0): B2B, asuransi, dan admin.
//
// Tiap portal punya foto, susunan, dan geraknya sendiri supaya tidak tertukar;
// yang sama hanya kerangkanya. Panggung ini memasang fotonya, meneruskan letak
// kursor ke CSS (--mx dan --my, -1 sampai 1), dan mewarnai bilah status HP.
//
// Hiasan saja: semua keadaan (menunggu, ditolak, berhasil) tetap tertulis di
// formulirnya, dan geraknya mati bila perangkat meminta gerak dikurangi.
import React, { forwardRef, useEffect, useLayoutEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import '../../../src/styles/portal-masuk.css';
import { PORTAL_PHOTOS, type PortalScene } from './photos';

export type SceneMood = 'idle' | 'busy' | 'bad' | 'done';

const STATUS_BAR: Record<PortalScene, string> = { armada: '#262B28', meja: '#3A2A17', kabut: '#1B2B22' };

type PhotoLayerProps = { scene: PortalScene; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>;

/** Fotonya, dan apa pun yang harus menempel tepat di atasnya (letak dalam persen). */
export const PortalPhotoLayer = forwardRef<HTMLDivElement, PhotoLayerProps>(({ scene, children, ...rest }, ref) => {
  const photo = PORTAL_PHOTOS[scene];
  return (
    <div ref={ref} className="pm-photo" style={{ backgroundImage: `url("${photo.glimpse}")` }} {...rest}>
      <picture>
        <source type="image/avif" srcSet={photo.avif} sizes={photo.sizes} />
        <img src={photo.webp} width={photo.width} height={photo.height} alt="" decoding="async" fetchPriority="high" draggable={false} />
      </picture>
      {children}
    </div>
  );
});
PortalPhotoLayer.displayName = 'PortalPhotoLayer';

interface StageProps {
  scene: PortalScene;
  mood: SceneMood;
  art: React.ReactNode;
  children: React.ReactNode;
}

export const PortalStage: React.FC<StageProps> = ({ scene, mood, art, children }) => {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map(m => m.content);
    metas.forEach(m => { m.content = STATUS_BAR[scene]; });
    return () => { metas.forEach((m, i) => { m.content = before[i]; }); };
  }, [scene]);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        el.style.setProperty('--mx', ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
        el.style.setProperty('--my', ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(frame); };
  }, []);

  return (
    <div ref={root} className="pm" data-portal={scene} data-mood={mood}>
      <div className="pm__scene" aria-hidden="true">{art}</div>
      {children}
    </div>
  );
};

/** Tombol kembali dan nama portalnya. */
export const PortalTop: React.FC<{ name: string; onBack?: () => void }> = ({ name, onBack }) => (
  <header className="pm__top">
    {onBack && (
      <button type="button" className="pm__back" onClick={onBack} aria-label="Kembali"><ChevronLeft size={21} aria-hidden /></button>
    )}
    <p className="pm__brand"><img src="/logo-sm.png" alt="" width={34} height={34} />{name}</p>
  </header>
);

export default PortalStage;
