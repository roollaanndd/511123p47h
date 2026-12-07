import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight, X, ShieldCheck, Sparkles, MoveHorizontal } from 'lucide-react';
import { ArtKeyframes, ArtProtection, ArtClaim, ArtSupport } from './OnboardingArt';
import {
  AgentArtKeyframes, ObWelcome, ObQuote, ObWallet, ObGrowth,
  ObOpsQueue, ObOpsReview, ObOpsPayout, ObOpsVerify, ObInsIssue,
} from './agent/AgentArt';
import { fetchWebsiteSection } from '../services/supabaseService';

/* Role-aware onboarding — AVG-inspired Polished White UI + interactive
   touch/pointer swipe left & right + keyboard navigation (v2.10).
   Slide copy, role access, CMS visibility switch, and completion persistence
   remain compatible with every role and automated test. */

type Role = 'CUSTOMER' | 'AGENT' | 'OPERATOR' | 'INSURER';

const ACCENT: Record<Role, { dot: string; dotDim: string }> = {
  CUSTOMER: { dot: '#00C16A', dotDim: 'rgba(15,23,42,0.14)' },
  AGENT:    { dot: '#00C16A', dotDim: 'rgba(15,23,42,0.14)' },
  OPERATOR: { dot: '#00C16A', dotDim: 'rgba(15,23,42,0.14)' },
  INSURER:  { dot: '#00C16A', dotDim: 'rgba(15,23,42,0.14)' },
};

interface OnboardingFlowProps {
  role: Role;
  onComplete: () => void;
  lang: 'ID' | 'EN';
}

export const onboardingKey = (role: Role) => `SP_ONBOARDED_${role}`;
export const needsOnboarding = (role: Role) =>
  typeof window !== 'undefined' && localStorage.getItem(onboardingKey(role)) !== '1';

type ToneKey = 'dawn' | 'teal' | 'gold' | 'moss';

type OnboardingSlide = {
  Art: React.ElementType;
  id: [string, string];
  en: [string, string];
  /** Distinct airy polished-white backdrop tint per slide. */
  tone: ToneKey;
  badgeId: string;
  badgeEn: string;
};

/* Polished White AVG-inspired luminous backdrop tones — each slide has its own
   soft pastel pearl-gradient identity so advancing feels crisp and tactile,
   with zero dark hero slabs and zero external host dependencies. */
const TONE: Record<ToneKey, { scene: string; glow: string; halo: string; chipBg: string; chipText: string }> = {
  dawn: {
    scene: 'radial-gradient(ellipse at 50% 0%, #E7FBF1 0%, #F5FCF8 56%, #FFFFFF 100%)',
    glow: 'rgba(0,193,106,0.16)',
    halo: 'rgba(16,185,129,0.12)',
    chipBg: 'rgba(0,193,106,0.10)',
    chipText: '#047857',
  },
  teal: {
    scene: 'radial-gradient(ellipse at 65% 8%, #E6F7FB 0%, #F4FBFC 56%, #FFFFFF 100%)',
    glow: 'rgba(14,165,233,0.15)',
    halo: 'rgba(20,184,166,0.12)',
    chipBg: 'rgba(14,165,233,0.10)',
    chipText: '#0369A1',
  },
  gold: {
    scene: 'radial-gradient(ellipse at 35% 8%, #FEF7E6 0%, #FFFDF5 56%, #FFFFFF 100%)',
    glow: 'rgba(245,158,11,0.14)',
    halo: 'rgba(0,193,106,0.11)',
    chipBg: 'rgba(245,158,11,0.12)',
    chipText: '#B45309',
  },
  moss: {
    scene: 'radial-gradient(ellipse at 50% 92%, #ECFDF3 0%, #F6FBF8 56%, #FFFFFF 100%)',
    glow: 'rgba(34,197,94,0.15)',
    halo: 'rgba(5,150,105,0.12)',
    chipBg: 'rgba(5,150,105,0.10)',
    chipText: '#065F46',
  },
};

const SLIDES: Record<Role, OnboardingSlide[]> = {
  CUSTOMER: [
    {
      Art: ArtProtection, tone: 'dawn',
      badgeId: 'Proteksi Menyeluruh', badgeEn: 'All-in-One Shield',
      id: ['Semua perlindungan, satu aplikasi', 'Mobil, jiwa, perjalanan, sampai gadget — bandingkan dan beli dalam hitungan menit dengan tarif resmi OJK.'],
      en: ['All protection, one app', 'Car, life, travel, gadgets — compare and buy in minutes with official OJK rates.'],
    },
    {
      Art: ArtClaim, tone: 'teal',
      badgeId: 'Klaim AI Instan', badgeEn: 'Instant AI Claims',
      id: ['Klaim cukup lewat foto', 'Foto kerusakan dari HP kamu, AI kami langsung menilai. Tanpa formulir ribet, tanpa antre.'],
      en: ['Claim with just a photo', 'Snap the damage from your phone — our AI assesses it instantly. No forms, no queues.'],
    },
    {
      Art: ArtSupport, tone: 'moss',
      badgeId: 'Pendampingan 24/7', badgeEn: '24/7 Live Support',
      id: ['Ada manusia di balik teknologi', 'Mitra berlisensi dan asisten Pathy siap bantu 24/7 — dari pilih polis sampai proses klaim.'],
      en: ['Real humans behind the tech', 'Licensed agents and Pathy assistant, ready 24/7 — from choosing a policy to settling a claim.'],
    },
  ],
  AGENT: [
    {
      Art: ObWelcome, tone: 'dawn',
      badgeId: 'Mitra SurePath', badgeEn: 'SurePath Partner',
      id: ['Kantor asuransi di genggaman', 'Selamat datang, Mitra SurePath. Dashboard bisnis, polis, dan klien Anda — rapi dalam satu aplikasi berstandar perbankan.'],
      en: ['Your insurance office, in hand', 'Welcome, SurePath Partner. Your business dashboard, policies, and clients — organized in one bank-grade app.'],
    },
    {
      Art: ObQuote, tone: 'teal',
      badgeId: 'Quotation 5 Detik', badgeEn: 'Instant Quotation',
      id: ['Buat penawaran dalam hitungan detik', 'Hitung premi tarif resmi OJK, terbitkan quotation slip PDF profesional, dan kirim ke klien langsung dari aplikasi.'],
      en: ['Quotes in seconds', 'Calculate official OJK rates, generate a professional PDF quotation slip, and send it to clients straight from the app.'],
    },
    {
      Art: ObWallet, tone: 'gold',
      badgeId: 'Dompet Real-Time', badgeEn: 'Real-Time Wallet',
      id: ['Komisi transparan, cair cepat', 'Pantau komisi per polis secara real-time di dompet Anda dan tarik dana langsung ke rekening bank.'],
      en: ['Transparent commission, fast payout', 'Track commission per policy in real time and withdraw straight to your bank account.'],
    },
    {
      Art: ObGrowth, tone: 'moss',
      badgeId: 'Jaringan & Tier Elite', badgeEn: 'Network & Elite Tier',
      id: ['Naik level bersama tim Anda', 'Kelola klien, kembangkan jaringan mitra, kejar peringkat leaderboard, dan raih tier Elite dengan benefit eksklusif.'],
      en: ['Level up with your team', 'Manage clients, grow your partner network, climb the leaderboard, and reach Elite tier with exclusive benefits.'],
    },
  ],
  OPERATOR: [
    {
      Art: ObOpsQueue, tone: 'dawn',
      badgeId: 'Pusat Operasi', badgeEn: 'Ops Command',
      id: ['Pusat kendali operasional', 'Semua antrean — polis, klaim, penarikan, verifikasi — masuk real-time ke satu dashboard. Notifikasi pop-up otomatis setiap ada pengajuan baru.'],
      en: ['Your operations command center', 'Every queue — policies, claims, withdrawals, verifications — flows in real time to one dashboard, with automatic pop-up alerts.'],
    },
    {
      Art: ObOpsReview, tone: 'teal',
      badgeId: 'Review Underwriting', badgeEn: 'Underwriting Review',
      id: ['Review cepat, keputusan tepat', 'Periksa dokumen, foto kendaraan, dan skor AI survey dalam satu layar — lalu setujui, minta info, atau tolak dengan satu ketukan.'],
      en: ['Fast review, right decision', 'Check documents, vehicle photos, and AI survey scores on one screen — then approve, request info, or decline in one tap.'],
    },
    {
      Art: ObOpsPayout, tone: 'gold',
      badgeId: 'Keamanan Pencairan', badgeEn: 'Guarded Payouts',
      id: ['Pencairan dana yang aman', 'Proses penarikan komisi agen dengan persetujuan berlapis L1/L2/L3 — setiap rupiah tercatat dan terjaga.'],
      en: ['Payouts, guarded', 'Process agent withdrawals with layered L1/L2/L3 approvals — every rupiah logged and protected.'],
    },
    {
      Art: ObOpsVerify, tone: 'moss',
      badgeId: 'Verifikasi Mitra', badgeEn: 'Partner Verification',
      id: ['Jaga kualitas jaringan mitra', 'Verifikasi agen baru, tinjau kelengkapan dokumen, dan pastikan hanya mitra terpercaya yang mewakili SurePath.'],
      en: ['Keep the partner network strong', 'Verify new agents, review their documents, and make sure only trusted partners represent SurePath.'],
    },
  ],
  INSURER: [
    {
      Art: ObOpsQueue, tone: 'dawn',
      badgeId: 'Penempatan Real-Time', badgeEn: 'Live Placements',
      id: ['Pengajuan masuk secara real-time', 'Setiap penutupan yang ditempatkan SurePath ke perusahaan Anda langsung muncul di dashboard — lengkap dengan notifikasi pop-up.'],
      en: ['Submissions arrive in real time', 'Every placement SurePath routes to your company appears instantly on your dashboard, with pop-up alerts.'],
    },
    {
      Art: ObOpsReview, tone: 'teal',
      badgeId: 'Analitik AI Survey', badgeEn: 'AI Survey Review',
      id: ['Review lengkap dalam satu layar', 'Data nasabah, detail kendaraan, foto, dan skor AI survey — lalu setujui, minta info tambahan, atau tolak dengan satu ketukan.'],
      en: ['Full review on one screen', 'Customer data, vehicle details, photos, and AI survey scores — approve, request info, or decline in one tap.'],
    },
    {
      Art: ObInsIssue, tone: 'gold',
      badgeId: 'Penerbitan e-Polis', badgeEn: 'e-Policy Issuance',
      id: ['Terbitkan polis tanpa hambatan', 'Upload PDF polis beserta nomornya — nasabah dan tim SurePath langsung menerima notifikasi penerbitan.'],
      en: ['Issue policies without friction', 'Upload the policy PDF with its number — the customer and SurePath team are notified instantly.'],
    },
    {
      Art: ObWallet, tone: 'moss',
      badgeId: 'Rekonsiliasi Premi', badgeEn: 'Premium Tracking',
      id: ['Pantau premi & pembayaran', 'Lacak pembayaran premi setiap polis yang Anda terbitkan — transparan, tercatat, dan real-time.'],
      en: ['Track premiums & payments', 'Follow premium payments for every policy you issue — transparent, logged, and real-time.'],
    },
  ],
};

const SWIPE_THRESHOLD = 42;

const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ role, onComplete, lang }) => {
  const slides = SLIDES[role];
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [leaving, setLeaving] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedHorizontalRef = useRef(false);

  useEffect(() => {
    fetchWebsiteSection('onboarding')
      .then(cfg => { if (cfg && cfg.is_visible === false) onComplete(); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goStep = useCallback((nextStep: number) => {
    setStep((prev) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, nextStep));
      if (clamped !== prev) setDirection(clamped > prev ? 1 : -1);
      return clamped;
    });
  }, [slides.length]);

  const finish = useCallback(() => {
    setLeaving(true);
    setTimeout(() => {
      localStorage.setItem(onboardingKey(role), '1');
      onComplete();
    }, 320);
  }, [onComplete, role]);

  // Keyboard swipe support (ArrowLeft / ArrowRight / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && step < slides.length - 1) {
        goStep(step + 1);
      } else if (e.key === 'ArrowLeft' && step > 0) {
        goStep(step - 1);
      } else if (e.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, slides.length, goStep, finish]);

  // Unified drag helpers (Touch + Mouse/Pointer) with elastic edge damping
  const beginDrag = (clientX: number, clientY: number) => {
    startXRef.current = clientX;
    startYRef.current = clientY;
    lockedHorizontalRef.current = false;
    setIsDragging(true);
    setDragX(0);
  };

  const moveDrag = (clientX: number, clientY: number) => {
    if (startXRef.current == null || startYRef.current == null) return;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;
    if (!lockedHorizontalRef.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.2) {
        startXRef.current = null;
        startYRef.current = null;
        setIsDragging(false);
        setDragX(0);
        return;
      }
      lockedHorizontalRef.current = true;
    }
    const atStart = step === 0 && dx > 0;
    const atEnd = step === slides.length - 1 && dx < 0;
    const damped = (atStart || atEnd) ? dx * 0.28 : Math.max(-140, Math.min(140, dx));
    setDragX(damped);
  };

  const endDrag = (clientX: number | null) => {
    if (startXRef.current == null) {
      setIsDragging(false);
      setDragX(0);
      return;
    }
    const dx = clientX != null ? clientX - startXRef.current : dragX;
    startXRef.current = null;
    startYRef.current = null;
    lockedHorizontalRef.current = false;
    setIsDragging(false);
    setDragX(0);
    if (dx <= -SWIPE_THRESHOLD && step < slides.length - 1) goStep(step + 1);
    else if (dx >= SWIPE_THRESHOLD && step > 0) goStep(step - 1);
  };

  const handleTouchStart: React.TouchEventHandler = (e) => {
    const pt = e.changedTouches[0];
    if (pt) beginDrag(pt.clientX, pt.clientY);
  };
  const handleTouchMove: React.TouchEventHandler = (e) => {
    const pt = e.changedTouches[0];
    if (pt) moveDrag(pt.clientX, pt.clientY);
  };
  const handleTouchEnd: React.TouchEventHandler = (e) => {
    const pt = e.changedTouches[0];
    endDrag(pt ? pt.clientX : null);
  };

  const handlePointerDown: React.PointerEventHandler = (e) => {
    if (e.pointerType === 'touch') return; // handled by touch events to avoid double-fire
    if (e.button !== 0) return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    beginDrag(e.clientX, e.clientY);
  };
  const handlePointerMove: React.PointerEventHandler = (e) => {
    if (e.pointerType === 'touch' || startXRef.current == null) return;
    moveDrag(e.clientX, e.clientY);
  };
  const handlePointerUp: React.PointerEventHandler = (e) => {
    if (e.pointerType === 'touch') return;
    endDrag(e.clientX);
  };

  const isID = lang === 'ID';
  const first = step === 0;
  const last = step === slides.length - 1;
  const accent = ACCENT[role];
  const slide = slides[step];
  const tone = TONE[slide.tone];

  const dragStyle: React.CSSProperties = {
    transform: dragX !== 0 ? `translate3d(${dragX}px, 0, 0) rotate(${dragX * 0.015}deg)` : undefined,
    transition: isDragging ? 'none' : 'transform 340ms cubic-bezier(.22,1,.36,1)',
  };

  return (
    <div
      className={`fixed inset-0 z-[3000] flex flex-col overflow-hidden transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      style={{ background: '#F7F9FB', color: '#0F172A' }}
      role="region"
      aria-roledescription="carousel"
      aria-label={isID ? 'Pengenalan SurePath' : 'SurePath onboarding'}
    >
      <style>{`
        @keyframes ob-slide-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes ob-slide-in-right { from { opacity: 0; transform: translateX(34px) scale(.985); } to { opacity: 1; transform: translateX(0) scale(1); } }
        @keyframes ob-slide-in-left { from { opacity: 0; transform: translateX(-34px) scale(.985); } to { opacity: 1; transform: translateX(0) scale(1); } }
        @keyframes ob-scene-in-right { from { opacity: 0; transform: translateX(46px) scale(.97); } to { opacity: 1; transform: translateX(0) scale(1); } }
        @keyframes ob-scene-in-left { from { opacity: 0; transform: translateX(-46px) scale(.97); } to { opacity: 1; transform: translateX(0) scale(1); } }
        @keyframes ob-glow { 0%,100% { opacity: .45; transform: scale(.98); } 50% { opacity: .82; transform: scale(1.05); } }
        .ob-scene-grid { background-image: radial-gradient(rgba(15,23,42,.045) 1px, transparent 1px); background-size: 20px 20px; }
        .ob-anim { animation: ob-slide-in .42s cubic-bezier(.22,1,.36,1) both; }
        .ob-anim-copy-fwd { animation: ob-slide-in-right .45s cubic-bezier(.22,1,.36,1) both; }
        .ob-anim-copy-back { animation: ob-slide-in-left .45s cubic-bezier(.22,1,.36,1) both; }
        .ob-anim-scene-fwd { animation: ob-scene-in-right .48s cubic-bezier(.22,1,.36,1) both; }
        .ob-anim-scene-back { animation: ob-scene-in-left .48s cubic-bezier(.22,1,.36,1) both; }
        @media (prefers-reduced-motion: reduce) {
          .ob-anim, .ob-anim-copy-fwd, .ob-anim-copy-back, .ob-anim-scene-fwd, .ob-anim-scene-back, .ob-glow {
            animation: none !important; transition: none !important;
          }
        }
      `}</style>

      {/* Top polished-white bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-[540px] items-center justify-between gap-4 px-5 sm:px-7 pt-5 sm:pt-6" style={{ paddingTop: 'max(1.1rem, env(safe-area-inset-top))' }}>
        <img src="/logo-full.png" alt="SurePath" className="h-8 sm:h-9 w-auto max-w-[160px] object-contain" />
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex items-center rounded-full border border-slate-200/80 sp-keep-white px-2.5 py-1 text-[11px] font-bold tracking-wide shadow-2xs"
            style={{ background: '#ffffff', color: '#475569' }}
          >
            {step + 1} <span className="mx-0.5 text-slate-300">/</span> {slides.length}
          </span>
          <button
            type="button"
            onClick={finish}
            className="flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200/90 sp-keep-white px-4 py-2 text-[11px] font-bold shadow-2xs transition hover:border-emerald-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            style={{ background: '#ffffff', color: '#334155' }}
          >
            {isID ? 'Lewati' : 'Skip'} <X size={13} />
          </button>
        </div>
      </header>

      {/* Interactive swipe stage (touch + mouse drag) */}
      <main
        className="relative z-10 flex min-h-0 flex-1 select-none flex-col justify-between px-4 sm:px-7 pt-4 pb-5 cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'pan-y' }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => endDrag(null)}
      >
        <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center" style={dragStyle}>
          {/* AVG Polished White Illustration Stage */}
          <section
            className="relative flex min-h-[245px] w-full flex-1 items-center justify-center overflow-hidden rounded-[32px] border border-slate-200/80 shadow-[0_24px_56px_-30px_rgba(15,23,42,0.16)] sm:rounded-[36px]"
            style={{ maxHeight: 'min(44vh, 420px)', background: tone.scene, transition: 'background .5s ease' }}
            aria-label={isID ? 'Ilustrasi fitur SurePath' : 'SurePath feature illustration'}
          >
            {/* Signature 3px emerald top sheen */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
              style={{ background: 'linear-gradient(90deg, #00C46C 0%, #10B981 50%, #34D399 100%)' }}
              aria-hidden="true"
            />
            <div className="ob-scene-grid pointer-events-none absolute inset-0" aria-hidden="true" />
            <div
              className="ob-glow pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full blur-3xl"
              style={{ background: tone.glow, animation: 'ob-glow 6s ease-in-out infinite' }}
              aria-hidden="true"
            />
            <div
              className="ob-glow pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full blur-3xl"
              style={{ background: tone.halo, animation: 'ob-glow 7.5s ease-in-out .8s infinite' }}
              aria-hidden="true"
            />

            {/* Top-left floating feature pill */}
            <div
              className="absolute left-4 top-4 z-20 flex items-center gap-1.5 rounded-full border border-white/80 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.14em] shadow-2xs backdrop-blur-md sm:left-5 sm:top-5"
              style={{ background: tone.chipBg, color: tone.chipText }}
            >
              <ShieldCheck size={13} />
              <span>{isID ? slide.badgeId : slide.badgeEn}</span>
            </div>

            {/* Subtle left/right quick-swipe arrow buttons */}
            {!first && (
              <button
                type="button"
                onClick={() => goStep(step - 1)}
                aria-label={isID ? 'Slide sebelumnya' : 'Previous slide'}
                className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/80 shadow-sm backdrop-blur transition hover:border-emerald-300 active:scale-95"
                style={{ background: 'rgba(255,255,255,0.92)', color: '#334155' }}
              >
                <ChevronLeft size={17} />
              </button>
            )}
            {!last && (
              <button
                type="button"
                onClick={() => goStep(step + 1)}
                aria-label={isID ? 'Slide berikutnya' : 'Next slide'}
                className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/80 shadow-sm backdrop-blur transition hover:border-emerald-300 active:scale-95"
                style={{ background: 'rgba(255,255,255,0.92)', color: '#334155' }}
              >
                <ChevronRight size={17} />
              </button>
            )}

            {/* Layered SVG illustration scene */}
            <div
              className={`${direction === 1 ? 'ob-anim-scene-fwd' : 'ob-anim-scene-back'} relative z-10 flex w-full items-center justify-center px-6 pt-8 pb-4`}
              key={`scene-${role}-${step}`}
            >
              <ArtKeyframes />
              {role !== 'CUSTOMER' && <AgentArtKeyframes />}
              {React.createElement(slide.Art)}
            </div>

            {/* Bottom swipe hint & sparkle mark */}
            <div
              className="absolute bottom-3.5 left-4 z-20 flex items-center gap-1.5 rounded-full border border-slate-200/70 px-2.5 py-1 text-[10px] font-semibold backdrop-blur sm:left-5"
              style={{ background: 'rgba(255,255,255,0.90)', color: '#475569' }}
            >
              <MoveHorizontal size={12} style={{ color: '#059669' }} />
              <span>{isID ? 'Geser kiri / kanan' : 'Swipe left or right'}</span>
            </div>
            <div
              className="absolute bottom-3.5 right-4 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200/70"
              style={{ background: '#ECFDF5', color: '#059669' }}
              aria-hidden="true"
            >
              <Sparkles size={14} />
            </div>
          </section>

          {/* Polished White Copy & Controls Card */}
          <section
            className={`${direction === 1 ? 'ob-anim-copy-fwd' : 'ob-anim-copy-back'} mt-4 flex w-full flex-col rounded-[30px] border border-slate-200/80 sp-keep-white px-5 pb-5 pt-5 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.14)] sm:mt-5 sm:rounded-[34px] sm:px-8 sm:pb-6 sm:pt-6`}
            style={{ background: '#ffffff', color: '#0f172a' }}
            key={`copy-${step}`}
          >
            {/* Accessible slide dots (min 44px touch target preserved) */}
            <div className="-my-3 mb-1 flex items-center justify-center gap-1.5" aria-label={`${step + 1} / ${slides.length}`}>
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goStep(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={i === step ? 'step' : undefined}
                  className="flex h-11 items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <span
                    className="block h-2 rounded-full transition-all duration-400"
                    style={{ width: i === step ? 30 : 8, background: i === step ? accent.dot : accent.dotDim }}
                  />
                </button>
              ))}
            </div>

            <h1 className="mb-2 text-center text-[1.45rem] font-extrabold leading-[1.2] tracking-[-.03em] text-slate-900 sm:text-[1.75rem]">
              {isID ? slide.id[0] : slide.en[0]}
            </h1>
            <p className="mx-auto mb-5 max-w-[395px] text-center text-[13.5px] leading-[1.65] text-slate-500 sm:mb-6 sm:text-sm">
              {isID ? slide.id[1] : slide.en[1]}
            </p>

            {/* AVG full-pill emerald CTA + optional Back pill */}
            <div className="flex items-center gap-2.5">
              {!first && (
                <button
                  type="button"
                  onClick={() => goStep(step - 1)}
                  aria-label={isID ? 'Kembali' : 'Back'}
                  className="flex min-h-[52px] shrink-0 items-center justify-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <ChevronLeft size={16} />
                  <span className="hidden sm:inline">{isID ? 'Kembali' : 'Back'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (last ? finish() : goStep(step + 1))}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00C46C] to-[#059669] px-6 py-3.5 text-[13px] font-extrabold tracking-[.03em] text-white shadow-[0_14px_28px_-12px_rgba(0,193,106,0.58)] transition hover:brightness-105 active:scale-[.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
              >
                <span>{last ? (isID ? 'Mulai Sekarang' : 'Get Started') : (isID ? 'Lanjut' : 'Continue')}</span>
                <ChevronRight size={17} />
              </button>
            </div>

            <p className="mt-3 text-center text-[11px] font-medium tracking-wide text-slate-400">
              {isID ? 'Perlindungan yang lebih mudah, dimulai di sini.' : 'A simpler way to protect what matters.'}
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

export default OnboardingFlow;
