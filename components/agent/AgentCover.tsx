// Layar depan Apps Mitra (v2.102.0): foto jalan senja sepenuh layar, satu
// kalimat, dan dua tombol. Panggung fotonya (auth/PartnerStage) sama dengan layar
// masuk, jadi menekan Masuk mendekatkan kameranya dan lembar formulirnya naik.
//
// Foto bisa digeser untuk melihat sekeliling, dan mobilnya berkedip bila
// disentuh. Tidak satu pun dari itu perlu ditemukan untuk masuk.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import { noteSignup } from '../../services/signupLog';
import { useDayPart, type DayPart } from './ui/BukitHero';
import { readPartner } from './auth/partnerDevice';
import { PartnerBrand } from './auth/PartnerShell';
import { useStage } from './auth/PartnerStage';

/** Lampunya sempat berkedip sekali sebelum lembarnya naik. */
const BLINK_MS = 170;
/** Sejauh apa pandangan bisa digeser, dalam piksel layar. */
const LOOK_MAX = 54;

const GREETING: Record<DayPart, [en: string, id: string]> = {
  pagi: ['Good morning', 'Selamat pagi'],
  siang: ['Good afternoon', 'Selamat siang'],
  sore: ['Good afternoon', 'Selamat sore'],
  malam: ['Good evening', 'Selamat malam'],
};

export interface AgentCoverProps {
  lang: Language;
  /** HP yang belum pernah dipakai mitra: ajakan daftar didahulukan. */
  isNew: boolean;
  onLogin: () => void;
  onRegister: () => void;
  onIntro: () => void;
}

const AgentCover: React.FC<AgentCoverProps> = ({ lang, isNew, onLogin, onRegister, onIntro }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const stage = useStage();
  const [partner] = useState(readPartner);
  const greeting = GREETING[useDayPart()];
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => { stage?.pose('cover'); }, [stage]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Log pendaftaran (v2.99.0) tetap menghitung seperti sebelum ada layar depan:
  // HP baru dihitung setelah memilih Masuk atau Daftar, yang lain saat dibuka.
  useEffect(() => { if (!isNew) noteSignup('open'); }, [isNew]);

  const leave = (next: () => void) => {
    if (leaving) return;
    setLeaving(true);
    stage?.look(null);
    stage?.lamp('unlock');
    timer.current = window.setTimeout(next, BLINK_MS);
  };

  // Geser mendatar menggerakkan kameranya, dengan tahanan di ujung.
  const from = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('button, a')) return;
    from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const start = from.current;
    if (!start || start.id !== e.pointerId || leaving) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 6) start.moved = true;
    if (start.moved) stage?.look(LOOK_MAX * Math.tanh(dx / 150));
  };
  const onEnd = (e: React.PointerEvent) => {
    const start = from.current;
    from.current = null;
    if (!start || start.id !== e.pointerId) return;
    stage?.look(null);
    if (e.type === 'pointerup' && !start.moved) stage?.touch(e.clientX, e.clientY);
  };

  const login = <button key="masuk" type="button" className={isNew ? 'pac__btn pac__btn--second' : 'pac__btn'} onClick={() => leave(onLogin)}>{t('Sign in', 'Masuk')}</button>;
  const register = !partner && (
    <button key="daftar" type="button" className={isNew ? 'pac__btn' : 'pac__btn pac__btn--second'} onClick={() => leave(onRegister)}>{t('Become a partner', 'Daftar jadi mitra')}</button>
  );
  return (
    <main
      className="pac" data-testid="agent-cover" data-leaving={leaving || undefined}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}
    >
      <div className="pac__top">
        <PartnerBrand />
        {isNew && <button type="button" className="pac__how" onClick={onIntro}>{t('How it works', 'Cara kerjanya')}</button>}
      </div>
      <div className="pac__copy">
        <h1 className="pac__title">
          {partner
            ? partner.name ? <>{t(...greeting)}, <span>{partner.name}</span></> : t(...greeting)
            : t('Sell insurance, all from your phone', 'Jualan asuransi, cukup dari HP')}
        </h1>
        <p className="pac__lead">
          {partner
            ? t('Your quotes, orders and commission are waiting inside.', 'Penawaran, order, dan komisi Anda ada di dalam.')
            : t('Photograph the STNK and see the premium. Commission is recorded on every policy.', 'Foto STNK, premi langsung terhitung. Komisi tercatat di setiap polis.')}
        </p>
      </div>
      <div className="pac__acts">{isNew ? [register, login] : [login, register]}</div>
    </main>
  );
};

export default AgentCover;
