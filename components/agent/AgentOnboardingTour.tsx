import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Download, Smartphone } from 'lucide-react';
import { AgArt, type AgArtName } from './ui/art';
import { onboardingKey } from '../OnboardingFlow';
import { fetchWebsiteSection } from '../../services/supabaseService';
import { usePwaInstall, promptInstall, isStandalone, isAndroid, type InstallMethod } from '../../services/pwaInstall';
import { isAppMode } from '../../services/appViewport';
import InstallAppSheet from '../shared/InstallAppSheet';
import '../../src/styles/agent-onboarding.css';

/* Onboarding mitra baru (Apps Mitra, /agapps) — gaya "Terrace" v2.15.
 *
 * Empat layar pengenalan + satu layar ajakan memasang aplikasi ke HP. Layar
 * pasang dilewati bila aplikasi sudah terpasang / dibuka sebagai aplikasi
 * (PWA standalone atau build Capacitor). Ilustrasi dari
 * scripts/art/build-agent-art.mjs (onboard-*). Tanpa angka karangan (audit A6).
 *
 * Status selesai disimpan di localStorage `SP_ONBOARDED_AGENT` (kunci yang
 * sama dengan OnboardingFlow lama), dan saklar CMS `onboarding.is_visible`
 * tetap dihormati. */

type Lang = 'ID' | 'EN';
type Tone = 'forest' | 'jade' | 'sun' | 'leaf';

interface Slide {
  key: string;
  art: AgArtName;
  tone: Tone;
  eyebrow: [string, string];
  title: [string, string];
  body: [string, string];
}

const INTRO: Slide[] = [
  {
    key: 'welcome', art: 'onboard-welcome', tone: 'forest',
    eyebrow: ['Selamat datang, Mitra', 'Welcome, Partner'],
    title: ['Kantor asuransi Anda, di dalam HP', 'Your insurance office, in your phone'],
    body: [
      'Klien, penawaran, polis, dan komisi tersusun rapi di satu aplikasi. Mari lihat cara kerjanya.',
      'Clients, quotes, policies and commission, organised in one app. Here is how it works.',
    ],
  },
  {
    key: 'quote', art: 'onboard-quote', tone: 'jade',
    eyebrow: ['Buat penawaran', 'Create quotes'],
    title: ['Hitung premi, kirim ke klien', 'Price it, send it to your client'],
    body: [
      'Premi dihitung dari tarif resmi OJK. Simpan sebagai PDF atau bagikan tautan pembayaran langsung dari aplikasi.',
      'Premiums use the official OJK rates. Save a PDF or share a payment link straight from the app.',
    ],
  },
  {
    key: 'wallet', art: 'onboard-wallet', tone: 'sun',
    eyebrow: ['Komisi & dompet', 'Commission & wallet'],
    title: ['Komisi masuk ke dompet Anda', 'Commission lands in your wallet'],
    body: [
      'Setelah klien membayar, komisi tercatat per polis di Dompet. Ajukan penarikan ke rekening bank Anda dari sana.',
      'Once the client pays, commission is recorded per policy in your Wallet. Request a withdrawal to your bank from there.',
    ],
  },
  {
    key: 'network', art: 'onboard-network', tone: 'leaf',
    eyebrow: ['Jaringan & tier', 'Network & tiers'],
    title: ['Tumbuh bersama jaringan Anda', 'Grow with your network'],
    body: [
      'Ajak rekan menjadi mitra, pantau peringkat Anda, dan naikkan tier seiring polis yang Anda jual.',
      'Invite colleagues to join, follow your ranking, and move up tiers as you sell more policies.',
    ],
  },
];

const INSTALL: Slide = {
  key: 'install', art: 'onboard-install', tone: 'forest',
  eyebrow: ['Langkah terakhir', 'One last step'],
  title: ['Pasang Apps Mitra di HP Anda', 'Install Apps Mitra on your phone'],
  body: [
    'Buka langsung dari layar utama seperti aplikasi biasa, tanpa mengetik alamat situs.',
    'Open it straight from your home screen like any other app, no typing the web address.',
  ],
};

const BENEFITS: [string, string][] = [
  ['Sekali ketuk dari layar utama', 'One tap from your home screen'],
  ['Layar penuh, tanpa bilah browser', 'Full screen, no browser bar'],
];

/** Petunjuk singkat per platform bila browser tidak memberi prompt pasang. */
function methodHint(method: InstallMethod, isID: boolean): string | null {
  const t = (id: string, en: string) => (isID ? id : en);
  switch (method) {
    case 'ios-safari':
      return t('Di iPhone: ketuk Bagikan, lalu "Tambahkan ke Layar Utama".', 'On iPhone: tap Share, then “Add to Home Screen”.');
    case 'ios-in-app':
      return t('Buka halaman ini di Safari atau Chrome dulu, lalu pasang dari sana.', 'Open this page in Safari or Chrome first, then install from there.');
    case 'browser-menu':
      return isAndroid()
        ? t('Di Chrome: ketuk menu ⋮, lalu "Instal aplikasi".', 'In Chrome: tap the ⋮ menu, then “Install app”.')
        : t('Klik ikon pasang di ujung kanan bilah alamat.', 'Click the install icon at the right of the address bar.');
    case 'unsupported':
      return t('Buka di Chrome, Edge, atau Safari untuk memasang.', 'Open in Chrome, Edge or Safari to install.');
    default:
      return null;
  }
}

const SWIPE_THRESHOLD = 56;

const prefersReducedMotion = () => {
  if (typeof window === 'undefined') return false;
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export interface AgentOnboardingTourProps {
  lang: Lang;
  onComplete: () => void;
}

const AgentOnboardingTour: React.FC<AgentOnboardingTourProps> = ({ lang, onComplete }) => {
  const isID = lang !== 'EN';
  const t = (pair: [string, string]) => (isID ? pair[0] : pair[1]);

  const { installed, method } = usePwaInstall();
  // Diputuskan sekali saat dibuka: slide tidak boleh hilang di tengah tur saat
  // pengguna baru saja menerima prompt pasang.
  const [offerInstall] = useState(() => !(installed || isStandalone() || isAppMode()));
  const slides = useMemo(() => (offerInstall ? [...INTRO, INSTALL] : INTRO), [offerInstall]);

  const [step, setStep] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const liveId = useId();
  const reduced = useRef(prefersReducedMotion()).current;

  const start = useRef<{ x: number; y: number; locked: boolean } | null>(null);
  const done = useRef(false);
  const primaryRef = useRef<HTMLButtonElement>(null);

  const last = step === slides.length - 1;
  const slide = slides[step];
  const onInstallSlide = slide.key === 'install';

  // onComplete lewat ref: induk biasanya mengirim arrow function baru tiap
  // render, dan itu tidak boleh memicu ulang pemeriksaan CMS di bawah.
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    try { localStorage.setItem(onboardingKey('AGENT'), '1'); } catch { /* mode privat */ }
    if (reduced) { onCompleteRef.current(); return; }
    setLeaving(true);
    window.setTimeout(() => onCompleteRef.current(), 260);
  }, [reduced]);

  // Saklar CMS yang sama dengan OnboardingFlow lama. Sekali saat dibuka.
  useEffect(() => {
    fetchWebsiteSection('onboarding')
      .then(cfg => { if (cfg && cfg.is_visible === false) finish(); })
      .catch(() => { /* gagal jaringan: tetap tampilkan tur */ });
  }, [finish]);

  const go = useCallback((next: number) => {
    setStep(Math.max(0, Math.min(slides.length - 1, next)));
  }, [slides.length]);

  // Fokus berpindah ke tombol utama agar pembaca layar mengikuti slide.
  // Tidak saat pertama dibuka: fokus otomatis di awal hanya memunculkan cincin fokus.
  // Tur adalah dialog modal: fokus masuk ke wadahnya saat dibuka (tanpa cincin
  // fokus di tombol). Pergantian langkah diumumkan lewat wilayah aria-live, jadi
  // fokus tidak perlu dipindah lagi; tombol "Lanjut" tetap elemen yang sama.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);
  // Di langkah pasang, tombol "Lanjut" diganti tombol lain: jangan biarkan
  // fokus jatuh ke <body>.
  useEffect(() => {
    if (onInstallSlide && document.activeElement === document.body) primaryRef.current?.focus({ preventScroll: true });
  }, [onInstallSlide]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpen) return; // Escape milik InstallAppSheet
      if (e.key === 'ArrowRight') go(step + 1);
      else if (e.key === 'ArrowLeft') go(step - 1);
      else if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, go, finish, sheetOpen]);

  /* ── Geser (sentuh + mouse lewat Pointer Events) ─────────────────────── */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, a')) return;
    start.current = { x: e.clientX, y: e.clientY, locked: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { start.current = null; return; }
      s.locked = true;
      setDragging(true);
      try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* jsdom */ }
    }
    const edge = (step === 0 && dx > 0) || (last && dx < 0);
    setDragX(edge ? dx * 0.3 : dx);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    setDragging(false);
    setDragX(0);
    if (!s.locked) return;
    if (dx <= -SWIPE_THRESHOLD) go(step + 1);
    else if (dx >= SWIPE_THRESHOLD) go(step - 1);
  };

  const handleInstall = async () => {
    if (method !== 'native') { setSheetOpen(true); return; }
    setInstalling(true);
    const outcome = await promptInstall();
    setInstalling(false);
    if (outcome === 'accepted') finish();
    else if (outcome === 'unavailable') setSheetOpen(true);
  };

  const hint = onInstallSlide && method !== 'native' ? methodHint(method, isID) : null;
  const total = slides.length;
  const trackStyle: React.CSSProperties = {
    transform: `translate3d(calc(${-step * 100}% + ${dragX}px), 0, 0)`,
    transition: dragging || reduced ? 'none' : undefined,
  };

  const tour = (
    <div
      className={`ag-onb${leaving ? ' is-leaving' : ''}${reduced ? ' is-reduced' : ''}`}
      data-tone={slide.tone}
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isID ? 'Pengenalan Apps Mitra' : 'Apps Mitra introduction'}
      aria-describedby={liveId}
      data-testid="agent-onboarding-tour"
    >
      <p id={liveId} className="ag-onb__sr" aria-live="polite">
        {isID ? `Langkah ${step + 1} dari ${total}: ${t(slide.title)}` : `Step ${step + 1} of ${total}: ${t(slide.title)}`}
      </p>
      <header className="ag-onb__top">
        <span className="ag-onb__brand">
          <img src="/logo-sm.png" alt="" aria-hidden="true" width={20} height={22} />
          Apps Mitra
        </span>
        {!last && (
          <button type="button" className="ag-onb__skip" onClick={finish}>
            {isID ? 'Lewati' : 'Skip'}
          </button>
        )}
      </header>

      <div
        className="ag-onb__viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className="ag-onb__track" style={trackStyle} aria-roledescription={isID ? 'korsel' : 'carousel'}>
          {slides.map((s, i) => {
            const active = i === step;
            return (
              <section
                key={s.key}
                className={`ag-onb__slide ag-onb__slide--${s.key}`}
                data-tone={s.tone}
                role="group"
                aria-roledescription={isID ? 'langkah' : 'step'}
                aria-label={isID ? `${i + 1} dari ${total}` : `${i + 1} of ${total}`}
                aria-hidden={!active}
                inert={!active}
              >
                <div className="ag-onb__stage">
                  <AgArt name={s.art} width={280} className="ag-onb__art" />
                </div>
                <div className="ag-onb__copy">
                  <span className="ag-onb__eyebrow">{t(s.eyebrow)}</span>
                  <h2 className="ag-onb__title">{t(s.title)}</h2>
                  <p className="ag-onb__body">{t(s.body)}</p>
                  {s.key === 'install' && (
                    <ul className="ag-onb__benefits">
                      {BENEFITS.map(b => (
                        <li key={b[0]}>
                          <span className="ag-onb__tick" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
                          {t(b)}
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.key === 'install' && hint && (
                    <p className="ag-onb__hint">
                      <Smartphone size={15} aria-hidden="true" />
                      <span>{hint}</span>
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <footer className="ag-onb__foot">
        <div className="ag-onb__dots" role="group" aria-label={isID ? 'Pilih langkah' : 'Choose step'}>
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              aria-current={i === step ? 'step' : undefined}
              aria-label={isID ? `Langkah ${i + 1} dari ${total}` : `Step ${i + 1} of ${total}`}
              className={`ag-onb__dot${i === step ? ' is-active' : ''}`}
              onClick={() => go(i)}
            />
          ))}
        </div>

        {onInstallSlide ? (
          <div className="ag-onb__actions is-stacked">
            <button ref={primaryRef} type="button" className="ag-onb__primary" onClick={handleInstall} disabled={installing}>
              <Download size={18} aria-hidden="true" />
              {installing
                ? (isID ? 'Memasang…' : 'Installing…')
                : method === 'native'
                  ? (isID ? 'Pasang aplikasi' : 'Install the app')
                  : (isID ? 'Lihat cara pasang' : 'See how to install')}
            </button>
            <button type="button" className="ag-onb__ghost" onClick={finish}>
              {isID ? 'Nanti saja' : 'Maybe later'}
            </button>
          </div>
        ) : (
          <div className="ag-onb__actions">
            {step > 0 && (
              <button type="button" className="ag-onb__back" onClick={() => go(step - 1)} aria-label={isID ? 'Sebelumnya' : 'Previous'}>
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            <button ref={primaryRef} type="button" className="ag-onb__primary" onClick={last ? finish : () => go(step + 1)}>
              {last ? (isID ? 'Mulai' : 'Get started') : (isID ? 'Lanjut' : 'Next')}
              {!last && <ArrowRight size={18} aria-hidden="true" />}
            </button>
          </div>
        )}
      </footer>

      {sheetOpen && (
        <InstallAppSheet
          lang={lang}
          onClose={() => setSheetOpen(false)}
          onInstalled={finish}
        />
      )}
    </div>
  );

  // Dirender ke <body> agar berada di luar .ag-app, yang dibuat inert oleh
  // AgentPortal selama tur terbuka (Tab dan pembaca layar tidak bisa bocor ke
  // portal di belakang lapisan ini).
  return typeof document !== 'undefined' ? createPortal(tour, document.body) : tour;
};

export { AgentOnboardingTour };
export default AgentOnboardingTour;
