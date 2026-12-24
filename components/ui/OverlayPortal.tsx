// OverlayPortal — satu-satunya tempat sheet, laci dan modal dipasang.
//
// `position: fixed` + z-index tinggi TIDAK cukup. Leluhur dengan z-index,
// `transform`, `filter` atau `backdrop-filter` mengurung lapisan di dalamnya:
// menu samping menutupi tombol "Setujui" (DSK-01), laci terdorong keluar layar
// (DSK-03), menu bawah mencuri tap (M-04). Karena itu lapisan ini dirender
// langsung ke <body>.
//
// Gaya portal ditulis di bawah kelas akar (`.sp-insurer-premium …`,
// `.adm4 …`), jadi kelas itu dibawa lewat <OverlayScope> dan dipasang pada
// pembungkus `display: contents`: aturan dan variabelnya berlaku, tetapi
// pembungkusnya sendiri tidak menggambar kotak apa pun.
import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

const ScopeContext = createContext('');

/** Dipasang sekali di akar portal; `className` = kelas akar portal itu. */
export const OverlayScope: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
  <ScopeContext.Provider value={className}>{children}</ScopeContext.Provider>
);

/**
 * Urutan antar lapisan. Di dalam satu lapisan, yang dibuka belakangan ada di
 * atas. Tombol mengambang (AppSwitcher 70, Pathy 60) ada di bawah sheet supaya
 * tidak menutupi tombol keputusan; toast admin (90), toast (5000) dan dialog konfirmasi (5100) tetap paling atas.
 */
const LAYER = {
  /** Sheet, laci, modal, pratinjau foto. */
  sheet: 72,
  /** Tanda air pelacak: di atas sheet, karena data pribadi justru ada di sana. */
  watermark: 76,
  /** Palet perintah dan bantuan pintasan. */
  palette: 80,
  /** Penutup layar saat PrintScreen. */
  shield: 85,
} as const;

const CONTENTS: React.CSSProperties = { display: 'contents' };

export interface OverlayPortalProps {
  layer?: keyof typeof LAYER;
  children: React.ReactNode;
}

export const OverlayPortal: React.FC<OverlayPortalProps> = ({ layer = 'sheet', children }) => {
  const scope = useContext(ScopeContext);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div data-overlay-layer={layer} style={{ position: 'relative', zIndex: LAYER[layer] }}>
      <div className={scope} style={CONTENTS}>
        {/* Elemen bernama khusus agar CSS lama `.adm4 main …` bisa ditulis
            `.adm4 :is(main, sp-overlay) …` tanpa mengubah spesifisitasnya. */}
        {React.createElement('sp-overlay', { style: CONTENTS }, children)}
      </div>
    </div>,
    document.body,
  );
};

export default OverlayPortal;
