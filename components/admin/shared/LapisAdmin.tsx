// LapisAdmin — tempat semua dialog dan laci menu Admin dipasang (v2.96.0).
//
// Halaman menu muncul dengan animasi, dan animasi itu mengurung lapisan
// `position: fixed` di dalamnya: bilah atas dan daftar menu tetap berada di atas
// dialog. Karena itu dialog dirender langsung ke <body> lewat OverlayPortal,
// dengan kelas akar Admin dan kelas menu supaya gayanya tetap sama.
import React from 'react';
import { OverlayPortal, OverlayScope } from '../../ui/OverlayPortal';
import { useKunciGulir } from '../../shared/meja/Lembar';

const AKAR_ADMIN = 'sp-modern-app sp-admin-root adm4 font-sans text-ds-ink';
const TANPA_KOTAK: React.CSSProperties = { display: 'contents' };

const LapisAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useKunciGulir(true);
  return (
    <OverlayScope className={AKAR_ADMIN}>
      <OverlayPortal>
        <div className="mj mj-form mj-menu" style={TANPA_KOTAK}>{children}</div>
      </OverlayPortal>
    </OverlayScope>
  );
};

export default LapisAdmin;
