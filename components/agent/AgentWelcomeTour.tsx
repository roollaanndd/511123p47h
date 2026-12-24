import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, Download, Share2, Smartphone, Maximize2 } from 'lucide-react';
import { onboardingKey } from '../onboardingState';
import { fetchWebsiteSection } from '../../services/supabaseService';
import { usePwaInstall, promptInstall, snoozeInstallOffer } from '../../services/pwaInstall';
import { isAppMode } from '../../services/appViewport';
import InstallAppSheet from '../shared/InstallAppSheet';
import AgArt, { AgArtName } from './ui/art';
import { hasSeenPhotoWelcome } from './photoWelcomeState';

/* Pengenalan Apps Mitra (v2.17.0).
 *
 * Tampil sekali, setelah mitra baru menyetujui perjanjian (AgentPortal), dan
 * menggantikan empat slide AGENT lama di OnboardingFlow. Urutannya:
 *
 *   1. Sambutan            — nama mitra, satu kalimat apa aplikasi ini
 *   2. Yang bisa dilakukan — tiga manfaat nyata, masing-masing fitur yang ada
 *   3. Pasang di HP        — hanya bila browser bisa memasang dan aplikasi
 *                            belum terpasang (bukan APK / mode standalone)
 *   4. Langkah pertama     — "Buat penawaran"; bila akun masih diverifikasi,
 *                            "Tambah klien" (Buat terkunci server-side)
 *
 * v2.73.0: mitra yang sudah melihat sambutan berfoto sebelum mendaftar
 * (AgentPhotoWelcome) melewati langkah 1 dan 2, karena isinya sama.
 *
 * Sengaja TIDAK ada langkah izin notifikasi: aplikasi belum punya web push,
 * jadi meminta izin OS hanya menghasilkan izin yang tidak dipakai (dan
 * menghabiskan satu-satunya kesempatan bertanya di iOS/Chrome).
 *
 * Kunci selesai tetap `SP_ONBOARDED_AGENT` (onboardingKey('AGENT')). Selama kunci
 * itu belum ada, tawaran pasang otomatis InstallPrompt di /agapps ditahan
 * (`deferOffer` di src/app/routes/agent.tsx) supaya mitra tidak ditanya dua kali.
 */

type StepId = 'welcome' | 'value' | 'install' | 'start';

export interface AgentWelcomeTourProps {
  lang: 'ID' | 'EN';
  /** Nama lengkap mitra; hanya kata pertama yang dipakai di sapaan. */
  agentName?: string | null;
  /** Akun belum diverifikasi operator: langkah terakhir menawarkan aksi yang tidak terkunci. */
  pendingVerification?: boolean;
  /** v2.60.0 — data KYC lengkap: order terbuka walau masih menunggu operator. */
  canOrder?: boolean;
  /** Dipanggil saat selesai/dilewati. `target` = tab tujuan (format handleTabChange) bila mitra memilih aksi. */
  onComplete: (target?: string) => void;
}

const SWIPE_THRESHOLD = 48;

const AgentWelcomeTour: React.FC<AgentWelcomeTourProps> = ({ lang, agentName, pendingVerification = false, canOrder = false, onComplete }) => {
  const en = lang === 'EN';
  const t = (enStr: string, id: string) => (en ? enStr : id);

  const { installed, method: liveMethod } = usePwaInstall();
  // promptInstall() melepas event (method berubah dari 'native') sebelum dialog
  // browser ditutup. Kunci 'native' begitu terlihat, seperti InstallAppSheet,
  // supaya label dan petunjuk tidak berganti di bawah dialog browser.
  const sawNativeRef = useRef(false);
  if (liveMethod === 'native') sawNativeRef.current = true;
  const method = sawNativeRef.current ? 'native' : liveMethod;
  // Daftar langkah dibekukan saat dibuka: bila pemasangan berhasil di tengah
  // jalan, langkah "Pasang" tidak boleh hilang dan menggeser indeks.
  const [steps] = useState<StepId[]>(() => {
    const canInstallHere = !isAppMode() && !installed && method !== 'unsupported';
    const intro: StepId[] = hasSeenPhotoWelcome() ? [] : ['welcome', 'value'];
    return canInstallHere ? [...intro, 'install', 'start'] : [...intro, 'start'];
  });
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [leaving, setLeaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [installNote, setInstallNote] = useState<null | 'accepted' | 'dismissed'>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const touchX = useRef<number | null>(null);
  const touchY = useRef<number | null>(null);

  const step = steps[index];
  const last = index === steps.length - 1;
  const firstName = (agentName ?? '').trim().split(/\s+/)[0] || t('Partner', 'Mitra');

  // Admin dapat mematikan pengenalan dari CMS (sp_website_config 'onboarding').
  useEffect(() => {
    fetchWebsiteSection('onboarding')
      .then(cfg => { if (cfg && cfg.is_visible === false) onComplete(); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fokus ke judul tiap ganti langkah supaya pembaca layar mengumumkannya.
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, [index]);

  const go = useCallback((next: number) => {
    setIndex(prev => {
      const clamped = Math.max(0, Math.min(steps.length - 1, next));
      if (clamped !== prev) setDir(clamped > prev ? 1 : -1);
      return clamped;
    });
  }, [steps.length]);

  const doneRef = useRef(false);
  const finish = useCallback((target?: string) => {
    // Ketukan ganda / Escape saat memudar tidak boleh memanggil onComplete dua kali.
    if (doneRef.current) return;
    doneRef.current = true;
    try { localStorage.setItem(onboardingKey('AGENT'), '1'); } catch { /* mode privat */ }
    setLeaving(true);
    window.setTimeout(() => onComplete(target), 220);
  }, [onComplete]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpen) return;
      if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, go, finish, sheetOpen]);

  const onTouchStart = (e: React.TouchEvent) => {
    const p = e.changedTouches[0];
    if (!p) return;
    touchX.current = p.clientX;
    touchY.current = p.clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const p = e.changedTouches[0];
    if (!p || touchX.current == null || touchY.current == null) return;
    const dx = p.clientX - touchX.current;
    const dy = p.clientY - touchY.current;
    touchX.current = touchY.current = null;
    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dy) > Math.abs(dx)) return;
    go(index + (dx < 0 ? 1 : -1));
  };

  // Maju dari langkah Pasang hanya bila mitra masih di sana (bisa sudah menekan Kembali).
  const advanceFromInstall = () => window.setTimeout(() => {
    setIndex(prev => {
      if (steps[prev] !== 'install') return prev;
      setDir(1);
      return prev + 1;
    });
  }, 700);

  const handleInstall = async () => {
    if (method !== 'native') { setSheetOpen(true); return; }
    const outcome = await promptInstall();
    if (outcome === 'unavailable') { setSheetOpen(true); return; }
    setInstallNote(outcome);
    if (outcome === 'accepted') advanceFromInstall();
  };

  const skipInstall = () => {
    // "Nanti saja" berlaku sama untuk semua tawaran pemasangan (7 hari, per rilis).
    snoozeInstallOffer();
    go(index + 1);
  };

  type Content = {
    /** Nama file di public/art/agent (tanpa .svg). */
    art: string;
    eyebrow: string;
    title: string;
    body: string;
    extra?: React.ReactNode;
    primary: { label: string; icon?: React.ReactNode; onClick: () => void };
    secondary?: { label: string; onClick: () => void };
  };

  // Dibangun ulang tiap render (murah) supaya handler selalu memakai finish/go terbaru.
  const content: Content = (() => {
    switch (step) {
      case 'welcome':
        return {
          art: 'onb-welcome',
          eyebrow: t('SurePath Partner', 'Mitra SurePath'),
          title: t(`Welcome, ${firstName}`, `Selamat datang, ${firstName}`),
          body: t(
            'Your insurance office now lives on your phone: sell policies, send quotes, and track commission from one app.',
            'Kantor asuransi Anda kini ada di HP: jual polis, kirim penawaran, dan pantau komisi dari satu aplikasi.',
          ),
          primary: { label: t('Continue', 'Lanjut'), icon: <ChevronRight size={18} aria-hidden />, onClick: () => go(index + 1) },
        };
      case 'value':
        return {
          art: 'onb-value',
          eyebrow: t('What you can do', 'Yang bisa Anda lakukan'),
          title: t('Everything for selling, in one place', 'Semua untuk berjualan, di satu tempat'),
          body: t('Three things you will use every day:', 'Tiga hal yang akan Anda pakai setiap hari:'),
          extra: (
            <ul className="agw-list" role="list">
              {([
                ['hero-quote', t('Quotes on official OJK rates', 'Penawaran tarif resmi OJK'), t('Calculate the premium and share a PDF quote with your client.', 'Hitung premi lalu bagikan penawaran PDF ke klien.')],
                ['hero-wallet', t('Commission per policy', 'Komisi tercatat per polis'), t('Follow it in Wallet and withdraw to your bank account.', 'Pantau di Dompet, tarik ke rekening bank Anda.')],
                ['hero-renewals', t('Renewal reminders', 'Pengingat perpanjangan'), t('Clients whose policy is about to end appear on Home.', 'Klien yang polisnya hampir habis muncul di Beranda.')],
              ] as [AgArtName, string, string][]).map(([art, head, desc]) => (
                <li key={art} className="agw-row">
                  <span className="agw-row-art"><AgArt name={art} width={44} /></span>
                  <span className="min-w-0">
                    <span className="agw-row-title">{head}</span>
                    <span className="agw-row-desc">{desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          ),
          primary: { label: t('Continue', 'Lanjut'), icon: <ChevronRight size={18} aria-hidden />, onClick: () => go(index + 1) },
        };
      case 'install': {
        const native = method === 'native';
        const hint =
          method === 'ios-safari' ? t('On iPhone: tap Share, then "Add to Home Screen".', 'Di iPhone: pilih Bagikan, lalu "Tambah ke Layar Utama".')
          : method === 'ios-in-app' ? t('You opened this inside another app. Open it in Chrome or Safari to install.', 'Anda membukanya dari aplikasi lain. Buka di Chrome atau Safari untuk memasang.')
          : method === 'browser-menu' ? t('Use the browser menu (⋮), then "Install app".', 'Lewat menu browser (⋮), lalu "Instal aplikasi".')
          : null;
        return {
          art: 'onb-install',
          eyebrow: t('Recommended', 'Disarankan'),
          title: t('Install SurePath on your phone', 'Pasang SurePath di HP Anda'),
          body: t(
            'Open it from your home screen like any other app. It takes a few seconds and needs no app store.',
            'Buka dari layar utama seperti aplikasi lain. Hanya beberapa detik, tanpa Play Store.',
          ),
          extra: (
            <>
              <ul className="agw-list agw-list--compact" role="list">
                <li className="agw-tick"><Smartphone size={18} aria-hidden /> {t('One tap from the home screen', 'Langsung buka dari layar utama')}</li>
                <li className="agw-tick"><Maximize2 size={18} aria-hidden /> {t('Full screen, no browser bar', 'Layar penuh, tanpa bilah browser')}</li>
              </ul>
              {installNote === 'accepted' && (
                <p className="agw-note agw-note--ok" role="status"><Check size={16} aria-hidden /> {t('Installed. Find SurePath on your home screen.', 'Terpasang. Cari SurePath di layar utama Anda.')}</p>
              )}
              {installNote === 'dismissed' && (
                <p className="agw-note" role="status">{t('No problem, you can install it later from Profile.', 'Tidak apa-apa, Anda bisa memasangnya nanti dari Profil.')}</p>
              )}
              {!native && hint && <p className="agw-hint">{hint}</p>}
            </>
          ),
          primary: native
            ? { label: t('Install app', 'Pasang aplikasi'), icon: <Download size={18} aria-hidden />, onClick: handleInstall }
            : { label: t('Show me how', 'Lihat caranya'), icon: <Share2 size={18} aria-hidden />, onClick: handleInstall },
          secondary: { label: t('Not now', 'Nanti saja'), onClick: skipInstall },
        };
      }
      case 'start':
      default:
        return pendingVerification && !canOrder
          ? {
              art: 'onb-verify',
              eyebrow: t('Account check', 'Verifikasi akun'),
              title: t('Your account is being verified', 'Akun Anda sedang diverifikasi'),
              body: t(
                'Sign the agreement with your ID number and add your mobile number, and orders open right away. Withdrawing funds opens once you are verified.',
                'Tanda tangani perjanjian dengan NIK dan isi nomor HP, lalu order langsung terbuka. Penarikan dana terbuka setelah verifikasi.',
              ),
              primary: { label: t('Add a client', 'Tambah klien'), icon: <ChevronRight size={18} aria-hidden />, onClick: () => finish('clients') },
              secondary: { label: t('Check status in Profile', 'Cek status di Profil'), onClick: () => finish('profile') },
            }
          : {
              art: 'onb-start',
              eyebrow: t('First step', 'Langkah pertama'),
              title: t('Send your first quote', 'Kirim penawaran pertama Anda'),
              body: t(
                'Pick a product, fill in your client’s details, then share the PDF quote. Your commission is recorded as soon as the policy is paid.',
                'Pilih produk, isi data klien, lalu bagikan penawaran PDF. Komisi Anda tercatat begitu polis dibayar.',
              ),
              primary: { label: t('Create a quote', 'Buat penawaran'), icon: <ChevronRight size={18} aria-hidden />, onClick: () => finish('quotes:quote') },
              secondary: { label: t('Explore Home first', 'Lihat Beranda dulu'), onClick: () => finish() },
            };
    }
  })();

  return (
    <div
      className={`agw ${leaving ? 'agw--leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="agw-title"
      data-step={step}
    >
      <style>{AGW_CSS}</style>

      {/* Garis Jalur: bergeser sedikit tiap langkah (paralaks), tergambar sekali saat dibuka. */}
      <svg className="agw-path" viewBox="0 0 390 520" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
        <g className="agw-path__shift" style={{ transform: `translateX(${-index * 28}px)` }}>
          <g className="agw-path__contours" fill="none" strokeWidth="1">
            <path d="M-40 120 C60 90 140 140 230 112 C300 90 360 70 480 96" />
            <path d="M-40 168 C70 138 150 188 240 160 C310 138 370 118 480 144" />
            <path d="M-40 216 C80 186 160 236 250 208 C320 186 380 166 480 192" />
          </g>
          <path className="agw-path__line" d="M-20 470 C60 460 110 390 170 340 C236 286 280 300 330 230 C366 180 392 120 480 96"
            fill="none" stroke="#8DC63F" strokeWidth="2.4" strokeLinecap="round" pathLength={1} />
        </g>
      </svg>

      {/* Ilustrasi di ubin kaca */}
      <div className="agw-band" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="agw-top">
          {index > 0 ? (
            <button type="button" className="agw-icon-btn" onClick={() => go(index - 1)} aria-label={t('Back', 'Kembali')}>
              <ChevronLeft size={20} aria-hidden />
            </button>
          ) : <span className="agw-icon-spacer" aria-hidden />}
          <div className="agw-progress" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1}
            aria-label={t(`Step ${index + 1} of ${steps.length}`, `Langkah ${index + 1} dari ${steps.length}`)}>
            {steps.map((s, i) => <span key={s} className={i < index ? 'is-on' : i === index ? 'is-on is-current' : ''} />)}
          </div>
          {!last ? (
            <button type="button" className="agw-skip" onClick={() => finish()}>{t('Skip', 'Lewati')}</button>
          ) : <span className="agw-icon-spacer" aria-hidden />}
        </div>
        <div className={`agw-art ${dir === 1 ? 'agw-in-fwd' : 'agw-in-back'}`} key={`art-${step}`}>
          <div className="agw-glass">
            <img src={`/art/agent/${content.art}.svg`} alt="" aria-hidden="true" draggable={false} width={320} height={240} />
            <span className="agw-glass__sheen" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Isi di lembar bawah */}
      <div className="agw-sheet">
      <div className="agw-body">
        <div className={`agw-copy ${dir === 1 ? 'agw-in-fwd' : 'agw-in-back'}`} key={`copy-${step}`}>
          <span className="agw-eyebrow">{content.eyebrow}</span>
          <h1 id="agw-title" ref={headingRef} tabIndex={-1} className="agw-title">{content.title}</h1>
          <p className="agw-text">{content.body}</p>
          {content.extra}
        </div>
      </div>

      <div className="agw-actions">
        <button type="button" className="agw-primary" onClick={content.primary.onClick}>
          <span>{content.primary.label}</span>{content.primary.icon}
        </button>
        {content.secondary ? (
          <button type="button" className="agw-secondary" onClick={content.secondary.onClick}>{content.secondary.label}</button>
        ) : <span className="agw-secondary-spacer" aria-hidden />}
      </div>
      </div>

      {sheetOpen && (
        <InstallAppSheet
          lang={lang}
          audience="agent"
          onClose={() => setSheetOpen(false)}
          onInstalled={() => { setSheetOpen(false); setInstallNote('accepted'); advanceFromInstall(); }}
        />
      )}
    </div>
  );
};

/* Gaya terlingkup `agw-*` (DNA "Jalur Perlindungan", v2.48.0; latar putih dan abu
 * sejak v2.73.0): Garis Jalur, ilustrasi di ubin putih, isi di lembar bawah. Lepas dari
 * aturan global portal (.text-white dsb.) yang menimpa kelas utilitas. Ukuran memakai rem supaya ikut ukuran teks
 * sistem; isi tengah menggulir bila teks diperbesar, tombol tetap terlihat. */
const AGW_CSS = `
.agw {
  --agw-ink: #171918; --agw-ink-2: #4A4E4C; --agw-ink-3: #666A68;
  --agw-card: #FFFFFF; --agw-sheet: #FFFFFF; --agw-line: rgba(23,25,24,.09); --agw-forest: #187038; --agw-forest-ink: #187038;
  --agw-tint: #EDF6E1; --agw-ease: cubic-bezier(.22,1,.36,1);
  --agw-bg: linear-gradient(180deg, #FFFFFF 0%, #F6F6F6 46%, #EAEAEA 100%);
  --agw-on: #171918; --agw-glass: #FFFFFF; --agw-glass-line: rgba(23,25,24,.09); --agw-contour: rgba(23,25,24,.055);
  --agw-track: rgba(23,25,24,.13); --agw-track-on: #187038; --agw-tile-shadow: 0 24px 48px -30px rgba(23,25,24,.35);
  position: fixed; inset: 0; z-index: 3000; display: flex; flex-direction: column; isolation: isolate;
  background: var(--agw-bg); color: var(--agw-ink);
  font-family: inherit; -webkit-tap-highlight-color: transparent;
  transition: opacity .22s var(--agw-ease); opacity: 1; overscroll-behavior: contain;
}
.dark .agw {
  --agw-ink: #ECF2EE; --agw-ink-2: #A6B5AC; --agw-ink-3: #93A49A;
  --agw-card: #1E2521; --agw-sheet: #161B18; --agw-line: rgba(255,255,255,.07); --agw-forest: #2B8040; --agw-forest-ink: #9FCF78;
  --agw-tint: rgba(141,198,63,.14);
  --agw-bg: radial-gradient(70% 40% at 50% 22%, rgba(141,198,63,.14), transparent 70%), linear-gradient(170deg, #07210F 0%, #0A2E1B 48%, #0E3B22 100%);
  --agw-on: #FFFFFF; --agw-glass: rgba(255,255,255,.12); --agw-glass-line: rgba(255,255,255,.18); --agw-contour: rgba(255,255,255,.06);
  --agw-track: rgba(255,255,255,.22); --agw-track-on: #FFFFFF; --agw-tile-shadow: inset 0 1px 0 rgba(255,255,255,.28), 0 24px 48px -24px rgba(4,24,12,.6);
}
.agw--leaving { opacity: 0; }

/* Garis Jalur di belakang, paralaks per langkah. */
.agw-path { position: absolute; inset: 0 0 auto 0; z-index: -1; width: 100%; height: 70%; pointer-events: none; }
.agw-path__contours { stroke: var(--agw-contour); }
.agw-path__shift { transition: transform .5s var(--agw-ease); }
.agw-path__line {
  stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: agw-draw 1.4s var(--agw-ease) .15s forwards;
}

.agw-band {
  position: relative; flex: 1 1 auto; display: flex; flex-direction: column; min-height: 11rem;
  padding: max(.75rem, env(safe-area-inset-top)) 1rem 0; touch-action: pan-y;
}
.agw-top { display: flex; align-items: center; gap: .75rem; min-height: 2.75rem; }
.agw-icon-btn, .agw-icon-spacer { flex: 0 0 2.75rem; width: 2.75rem; height: 2.75rem; }
.agw-icon-btn {
  display: grid; place-items: center; border-radius: 999px; border: 1px solid var(--agw-glass-line);
  background: var(--agw-glass); color: var(--agw-on); cursor: pointer;
}
.agw-progress { flex: 1; display: flex; gap: .5rem; }
.agw-progress span { position: relative; flex: 1; height: .25rem; overflow: hidden; border-radius: 999px; background: var(--agw-track); }
.agw-progress span::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--agw-track-on);
  transform: scaleX(0); transform-origin: left center; transition: transform .3s var(--agw-ease);
}
.agw-progress span.is-on::after { transform: scaleX(1); }
.agw-progress span.is-current::after { background: #8DC63F; animation: agw-fill .6s var(--agw-ease) both; }
.agw-skip {
  flex: 0 0 auto; min-width: 2.75rem; height: 2.75rem; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--agw-glass-line);
  background: var(--agw-glass); color: var(--agw-on); font-weight: 700; font-size: .875rem; cursor: pointer;
}
.agw-icon-btn:active, .agw-skip:active, .agw-primary:active, .agw-secondary:active { transform: scale(.97); }
.agw-icon-btn:focus-visible, .agw-skip:focus-visible { outline: 2px solid var(--agw-track-on); outline-offset: 2px; }
.agw-art { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 1rem 0 1.5rem; }

/* Ubin kaca dengan kilau saat langkah berganti. */
.agw-glass {
  position: relative; display: grid; place-items: center; height: 100%; max-height: 15rem; aspect-ratio: 4 / 3;
  padding: 1rem; overflow: hidden; border-radius: 2rem;
  background: var(--agw-glass);
  border: 1px solid var(--agw-glass-line);
  box-shadow: var(--agw-tile-shadow);
}
.agw-glass img { width: auto; height: 100%; max-width: 100%; object-fit: contain; user-select: none; -webkit-user-drag: none; }
.agw-glass__sheen {
  position: absolute; inset: -20%; pointer-events: none;
  background: linear-gradient(110deg, transparent 38%, rgba(255,255,255,.4) 50%, transparent 62%);
  transform: translateX(-120%); animation: agw-sheen .9s var(--agw-ease) .25s forwards;
}

/* Lembar bawah: isi dan tombol. */
.agw-sheet {
  position: relative; flex: 0 1 auto; display: flex; flex-direction: column; min-height: 0; max-height: 66svh;
  background: var(--agw-sheet); border-radius: 1.75rem 1.75rem 0 0;
  box-shadow: 0 -18px 40px -30px rgba(23,25,24,.4);
}
.agw-sheet::before {
  content: ""; position: absolute; top: .5rem; left: 50%; width: 2.5rem; height: .25rem; margin-left: -1.25rem;
  border-radius: 999px; background: var(--agw-line);
}
.agw[data-step="value"] .agw-sheet { max-height: 74svh; }
.agw-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 1.5rem 1.5rem .5rem; }
.agw-copy { max-width: 30rem; margin: 0 auto; text-align: left; }
.agw-eyebrow {
  display: inline-flex; align-items: center; min-height: 1.75rem; padding: .25rem .75rem; border-radius: 999px; line-height: 1.25;
  background: var(--agw-tint); color: var(--agw-forest-ink); font-size: .75rem; font-weight: 700;
}
.agw-title { margin: .5rem 0 .5rem; font-size: 1.75rem; line-height: 1.15; font-weight: 700; letter-spacing: -.02em; color: var(--agw-ink); outline: none; }
.agw-text { margin: 0; font-size: 1rem; line-height: 1.5; color: var(--agw-ink-2); }

.agw-list { list-style: none; margin: 1rem 0 0; padding: 0; display: flex; flex-direction: column; gap: .5rem; }
.agw-row {
  display: flex; align-items: center; gap: 1rem; padding: .5rem 1rem .5rem .5rem; border-radius: 1rem;
  background: var(--agw-card); border: 1px solid var(--agw-line); box-shadow: 0 2px 10px rgba(15,31,23,.04);
}
.agw-row-art { flex: 0 0 3rem; width: 3rem; height: 3rem; border-radius: .75rem; background: var(--agw-tint); display: grid; place-items: center; overflow: hidden; }
.agw-row-art img { width: 2.75rem; height: auto; }
.agw-row-title { display: block; font-size: 1rem; font-weight: 700; color: var(--agw-ink); line-height: 1.3; }
.agw-row-desc { display: block; margin-top: .125rem; font-size: .875rem; color: var(--agw-ink-3); line-height: 1.45; }
.agw-list--compact { gap: .5rem; }
.agw-tick { display: flex; align-items: center; gap: .5rem; font-size: 1rem; font-weight: 400; color: var(--agw-ink); }
.agw-tick svg { flex: 0 0 auto; color: var(--agw-forest-ink); }
.agw-hint { margin: 1rem 0 0; padding: .75rem 1rem; border-radius: 1rem; background: var(--agw-card); border: 1px solid var(--agw-line); font-size: .875rem; line-height: 1.5; color: var(--agw-ink-2); }
.agw-note { display: flex; align-items: center; gap: .5rem; margin: 1rem 0 0; font-size: .875rem; font-weight: 700; color: var(--agw-ink-2); }
.agw-note--ok { color: var(--agw-forest-ink); }

.agw-actions {
  flex: 0 0 auto; display: flex; flex-direction: column; gap: .5rem;
  padding: .5rem 1.5rem max(1rem, env(safe-area-inset-bottom));
  max-width: 33rem; width: 100%; margin: 0 auto; position: relative;
}
/* Isi yang menggulir di bawah tombol memudar, jadi jelas masih ada lanjutan. */
.agw-actions::before {
  content: ""; position: absolute; left: 0; right: 0; top: -1.5rem; height: 1.5rem;
  background: linear-gradient(to bottom, transparent, var(--agw-sheet)); pointer-events: none;
}
.agw-primary {
  display: flex; align-items: center; justify-content: center; gap: .5rem; min-height: 3rem; width: 100%; white-space: nowrap;
  border: 0; border-radius: .75rem; background: var(--agw-forest); color: #fff;
  font-size: 1rem; font-weight: 700; cursor: pointer;
  box-shadow: 0 1px 0 rgba(255,255,255,.18) inset, 0 12px 24px -14px rgba(24,112,56,.7);
  transition: transform .18s var(--agw-ease), filter .2s var(--agw-ease);
}
.agw-primary:hover { filter: brightness(1.06); }
.agw-primary:focus-visible, .agw-secondary:focus-visible { outline: 2px solid var(--agw-forest-ink); outline-offset: 3px; }
.agw-secondary, .agw-secondary-spacer { min-height: 3rem; }
.agw-secondary {
  width: 100%; border: 0; background: transparent; color: var(--agw-forest-ink); font-size: 1rem; font-weight: 700;
  border-radius: .75rem; cursor: pointer; transition: transform .18s var(--agw-ease);
}

@keyframes agw-in-fwd { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
@keyframes agw-in-back { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: none; } }
@keyframes agw-draw { to { stroke-dashoffset: 0; } }
@keyframes agw-sheen { to { transform: translateX(120%); } }
@keyframes agw-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.agw-in-fwd { animation: agw-in-fwd .3s var(--agw-ease) both; }
.agw-in-back { animation: agw-in-back .3s var(--agw-ease) both; }
.agw-copy.agw-in-fwd, .agw-copy.agw-in-back { animation-delay: .04s; }
@media (prefers-reduced-motion: reduce) {
  .agw, .agw *, .agw *::after { animation: none !important; transition: none !important; }
  .agw-path__line { stroke-dashoffset: 0; }
  .agw-glass__sheen { display: none; }
  .agw-progress span.is-current::after { transform: scaleX(1); }
}
@media (max-height: 640px) { .agw-glass { max-height: 9rem; } }
@media (min-height: 760px) { .agw-body { padding-top: 2rem; } }
`;

export default AgentWelcomeTour;
