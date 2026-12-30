import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X, CheckCircle2, Copy, Check, MoreVertical, Plus, MonitorDown, ChevronLeft, ChevronRight, Smartphone } from 'lucide-react';
import { APP_VERSION } from '../../src/version';
import { usePwaInstall, promptInstall, isAndroid } from '../../services/pwaInstall';
import { iosShareIsInMoreMenu } from '../../services/agentInstall';
import { alamatBukaChrome } from '../../services/ajakanPasang';
import InstallArt, { type InstallArtName } from './InstallArt';

// ─── Install sheet ───────────────────────────────────────────────────────────
//
// One install surface for the whole app — the marketing site, the portal
// navbar and the first-visit popup all render this.
//
// The rule it enforces: **never show instructions when the browser can just
// install.** When a prompt is available the sheet is a single button that runs
// the real install flow. Step-by-step "open the ⋮ menu" text only appears on
// browsers that genuinely have no install API (iOS) or that have withheld the
// prompt — and even then it points at the browser's own *Install* item, not at
// "Add to Home screen", which merely drops a bookmark icon on the launcher.

// The iOS Share glyph. Nobody recognises the word "Share" on an iPhone; they
// recognise this square-with-an-arrow, so draw it inline in the step text.
const IosShareIcon: React.FC<{ size?: number; className?: string }> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 15V3" />
    <path d="m8 7 4-4 4 4" />
    <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
  </svg>
);

interface Props {
  lang: string;
  onClose: () => void;
  /** Called after a successful install so the host can hide its install button. */
  onInstalled?: () => void;
  /**
   * 'agent' = Apps Mitra: manfaat untuk mitra, nama aplikasi "SurePath Mitra",
   * dan langkah terakhir yang mengingatkan untuk masuk sekali lagi di aplikasi.
   * Default 'general' mempertahankan perilaku lama untuk situs dan portal lain
   * (daftar langkah ringkas tanpa ilustrasi).
   */
  audience?: 'general' | 'agent';
}

type Step = { icon: React.ReactNode; text: string; art?: InstallArtName; hint?: string; final?: boolean };

const InstallAppSheet: React.FC<Props> = ({ lang, onClose, onInstalled, audience = 'general' }) => {
  const isAgent = audience === 'agent';
  const appName = isAgent ? 'SurePath Mitra' : 'SurePath';
  const en = String(lang).toUpperCase() === 'EN';
  const t = (id: string, enStr: string) => (en ? enStr : id);

  const { method: liveMethod } = usePwaInstall();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  // promptInstall() releases the event the instant it is used, which flips
  // liveMethod from 'native' to 'browser-menu' while the browser's own dialog
  // is still on screen. Latch it, or the sheet visibly rewrites itself into
  // "open the ⋮ menu" underneath a dialog that is already installing.
  const [sawNative, setSawNative] = useState(liveMethod === 'native');
  useEffect(() => { if (liveMethod === 'native') setSawNative(true); }, [liveMethod]);
  const method = sawNative ? 'native' : liveMethod;

  const handleInstall = async () => {
    setBusy(true);
    const outcome = await promptInstall();
    setBusy(false);
    if (outcome === 'accepted') onInstalled?.();
    // Accepted or declined, the browser has had its say — there is nothing
    // useful left on this sheet, and instructions for something the user just
    // turned down would be nagging.
    onClose();
  };

  // Fokus masuk ke lembar saat terbuka (lembar Apps Mitra bisa muncul sendiri),
  // dan kembali ke pemicunya saat ditutup.
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => { try { prev?.focus?.({ preventScroll: true }); } catch { /* elemen sudah hilang */ } };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + (isAgent ? '/agapps' : ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch { /* clipboard blocked — the URL is on screen anyway */ }
  };

  const benefits = isAgent ? [
    t('Buka Apps Mitra langsung, tanpa mencari tautan', 'Open the partner app in one tap, no link hunting'),
    t('Layar penuh, lebih cepat & hemat kuota', 'Full screen, faster & lighter on data'),
    t('Notifikasi komisi dan status polis nasabah', 'Commission & client policy notifications'),
  ] : [
    t('Buka langsung dari layar utama', 'One-tap access from your home screen'),
    t('Lebih cepat & hemat kuota — bisa offline', 'Faster & lighter — works offline'),
    t('Notifikasi status klaim & polis', 'Claim & policy status notifications'),
  ];

  // Langkah penutup yang sama untuk semua cara pasang: cari ikonnya. Untuk
  // mitra di iOS juga jujur soal login ulang — aplikasi dari Safari punya
  // penyimpanan sendiri, jadi sesi di tab ini tidak ikut terbawa.
  const finalStep = (iosLogin: boolean): Step => ({
    final: true,
    icon: <Smartphone size={15} />,
    art: 'home',
    text: t(`Buka ${appName} dari layar utama HP Anda`, `Open ${appName} from your home screen`),
    hint: iosLogin && isAgent ? t('Masuk sekali lagi di aplikasinya — setelah itu tidak perlu lagi.', 'Sign in once more inside the app — only this once.') : undefined,
  });
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';

  // ─── Per-method guidance ───────────────────────────────────────────────────
  let steps: Step[] = [];
  let heading = '';

  if (method === 'ios-safari') {
    heading = t('Pasang di iPhone / iPad', 'Install on iPhone / iPad');
    const safari26 = iosShareIsInMoreMenu(ua);
    steps = [
      safari26
        ? { icon: <MoreVertical size={15} />, art: 'ios-more', text: t('Buka menu ⋯ di kanan bawah Safari, lalu pilih Bagikan', 'Tap ⋯ at the bottom right of Safari, then Share') }
        : { icon: <IosShareIcon />, art: 'ios-share', text: t('Pilih tombol Bagikan di bar bawah Safari', 'Tap the Share button in Safari’s bottom bar') },
      { icon: <Plus size={15} />, art: 'ios-add', text: t('Gulir, lalu pilih "Tambahkan ke Layar Utama"', 'Scroll and choose “Add to Home Screen”'),
        hint: safari26 ? t('Tidak terlihat? Pilih "Lainnya" di lembar Bagikan.', 'Not there? Tap “More” in the Share sheet.') : undefined },
      { icon: <Check size={15} />, art: safari26 ? 'ios-confirm' : 'ios-confirm-legacy',
        text: safari26
          ? t('Biarkan "Buka sebagai Apl Web" menyala, lalu pilih Tambah', 'Keep “Open as Web App” on, then tap Add')
          : t('Pilih "Tambah" di pojok kanan atas', 'Tap “Add” at the top right') },
      finalStep(true),
    ];
  } else if (method === 'ios-in-app') {
    heading = t('Buka dulu di browser', 'Open in a browser first');
    steps = [
      { icon: <MoreVertical size={15} />, art: 'in-app', text: t('Buka menu ⋯ di pojok, pilih "Buka di browser"', 'Tap the ⋯ menu, choose “Open in browser”'),
        hint: t('Atau salin tautan di bawah dan tempel di Chrome / Safari.', 'Or copy the link below and paste it into Chrome / Safari.') },
      { icon: <Download size={15} />, art: isAndroid() ? 'android-dialog' : 'ios-add', text: t('Dari browser itu, pilih Pasang lagi', 'From that browser, tap Install again') },
    ];
  } else if (method === 'browser-menu' && isAndroid()) {
    heading = t('Pasang di Android', 'Install on Android');
    steps = [
      { icon: <MoreVertical size={15} />, art: 'android-menu', text: t('Buka menu ⋮ di kanan atas Chrome, pilih "Instal aplikasi"', 'Tap ⋮ at the top right of Chrome, choose “Install app”'),
        hint: t('Bukan "Tambahkan ke layar utama" — itu hanya pintasan.', 'Not “Add to Home screen” — that is only a shortcut.') },
      { icon: <Check size={15} />, art: 'android-dialog', text: t('Pilih "Instal" di jendela yang muncul', 'Tap “Install” in the dialog') },
      finalStep(false),
    ];
  } else if (method === 'browser-menu') {
    heading = t('Pasang di komputer', 'Install on desktop');
    steps = [
      { icon: <MonitorDown size={15} />, text: t('Pilih ikon pasang di ujung kanan bilah alamat', 'Click the install icon at the right of the address bar') },
      { icon: <MoreVertical size={15} />, text: t('Atau buka menu browser → "Instal SurePath"', 'Or open the browser menu → “Install SurePath”') },
      { icon: <Check size={15} />, text: t('Pilih "Instal", selesai', 'Click “Install” — done') },
    ];
  } else if (method === 'unsupported') {
    heading = t('Browser ini belum bisa memasang aplikasi', 'This browser can’t install apps yet');
    steps = [
      { icon: <MonitorDown size={15} />, text: t('Buka myinsurepath.com di Chrome, Edge atau Safari', 'Open myinsurepath.com in Chrome, Edge or Safari') },
      { icon: <Download size={15} />, text: t('Tombol Pasang akan muncul di sana', 'The Install button will appear there') },
    ];
  }

  // Langkah bergambar saat ini khusus Apps Mitra. Audiens umum (situs,
  // navbar portal) mempertahankan daftar ringkas lama: tanpa gambar, tanpa
  // langkah penutup, dan tombol "Salin Tautan" tetap utama.
  if (!isAgent) steps = steps.filter(s => !s.final).map(({ art: _art, hint: _hint, ...rest }) => rest);

  // Langkah bergambar (ponsel): satu langkah per layar. Desktop/unsupported
  // tetap daftar ringkas — tidak ada ilustrasi yang cocok untuk semua browser.
  const illustrated = steps.length > 0 && steps.every(s => !!s.art);
  const safeIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const current = steps[safeIdx] ?? steps[0];
  const lastStep = safeIdx >= steps.length - 1;

  // Portalled to <body>: the portal navbar sets `backdrop-blur`, and any
  // backdrop-filter makes its element a containing block for position:fixed
  // descendants — the sheet would otherwise be clipped to the 96px navbar.
  return createPortal(
    <div
      className="sp-scrim fixed inset-0 z-[9500] flex items-end justify-center p-4 sm:items-center"
      style={{ background: 'rgba(6,25,18,0.6)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t(`Pasang aplikasi ${appName}`, `Install the ${appName} app`)}
    >
      <style>{`@keyframes sp-ias-up { from { opacity: 0; transform: translateY(36px); } to { opacity: 1; transform: translateY(0); } }`}</style>
      <div
        className="w-full max-w-sm rounded-[2.2rem] overflow-hidden sp-glass-strong"
        style={{ animation: 'sp-ias-up 0.35s cubic-bezier(.22,1,.36,1)' }}
        onClick={e => e.stopPropagation()}
      >
        {isAgent ? (
          /* Kepala Apps Mitra: putih ke abu netral (v2.73.0), logo SurePath di
             ubin putih. Gaya di styles.css (.sp-luxe-*). */
          <div className="sp-luxe-head px-6 pt-8 pb-6 text-center">
            <button
              ref={closeRef}
              onClick={onClose}
              className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-ds-card2 hover:bg-ds-border flex items-center justify-center active:scale-95 transition"
              aria-label={t('Tutup', 'Close')}
            >
              <X size={16} className="text-ds-ink2" />
            </button>
            <div className="relative mx-auto mb-4 h-[5.25rem] w-[5.25rem]">
              <span className="sp-luxe-logo-glow" aria-hidden="true" />
              <div className="sp-luxe-logo relative flex h-full w-full items-center justify-center rounded-[1.6rem]">
                <img src="/logo-sm.png" alt="SurePath" className="h-[3.6rem] w-auto object-contain" />
              </div>
            </div>
            <p className="text-xs font-bold tracking-[0.06em] text-ds-green">{appName}</p>
            <h3 className="mt-1.5 text-[1.6rem] font-black leading-tight tracking-tight text-ds-ink font-sora">
              {method === 'native' ? t('Pasang aplikasinya', 'Install the app') : heading}
            </h3>
            <p className="mx-auto mt-1.5 max-w-[17rem] text-[0.8125rem] leading-snug text-ds-ink2">
              {t('Kantor asuransi Anda, satu ketukan dari layar utama.', 'Your insurance office, one tap from your home screen.')}
            </p>
            <div className="mt-4 flex items-center justify-center gap-1.5 text-2xs font-semibold text-ds-ink2">
              <span className="rounded-full bg-ds-card px-2.5 py-1 ring-1 ring-ds-border">{t('Gratis', 'Free')}</span>
              <span className="rounded-full bg-ds-card px-2.5 py-1 ring-1 ring-ds-border">{t('Tanpa Play Store', 'No app store')}</span>
              <span className="rounded-full bg-ds-card px-2.5 py-1 ring-1 ring-ds-border">v{APP_VERSION}</span>
            </div>
            <div className="sp-luxe-hairline absolute inset-x-0 bottom-0" aria-hidden="true" />
          </div>
        ) : (
        <div className="relative px-6 pt-7 pb-4 text-center">
          <button
            ref={closeRef}
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-emerald-900/10 flex items-center justify-center active:scale-95 transition-transform"
            aria-label={t('Tutup', 'Close')}
          >
            <X size={15} className="text-slate-500" />
          </button>
          <div className="w-16 h-16 mx-auto rounded-[1.4rem] bg-white shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-500/20 flex items-center justify-center mb-3">
            <img loading="lazy" src="/logo-sm.png" alt="SurePath" className="w-11 h-12 object-contain" />
          </div>
          <p className="text-xs font-semibold text-ds-green mb-1">{appName}</p>
          <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
            {method === 'native' ? t('Pasang aplikasinya', 'Install the app') : heading}
          </h3>
          <p className="text-2xs text-neutral-500 mt-1">v{APP_VERSION}</p>
        </div>
        )}

        {method === 'native' ? (
          <>
            <div className={`px-6 pb-2 space-y-2${isAgent ? ' pt-5' : ''}`}>
              {benefits.map(b => (
                <div key={b} className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/[0.07] border border-emerald-500/15">
                  <span className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 size={11} className="text-white" strokeWidth={3} />
                  </span>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 leading-snug">{b}</p>
                </div>
              ))}
            </div>
            <div className="p-6 pt-4 flex gap-2.5">
              <button
                onClick={handleInstall}
                disabled={busy}
                className={`flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm text-white active:scale-[0.98] transition-transform disabled:opacity-60${isAgent ? ' sp-luxe-cta' : ''}`}
                style={isAgent ? undefined : { background: 'linear-gradient(135deg, #2B8040, #187038)', boxShadow: '0 14px 30px -12px rgba(5,150,105,0.6)' }}
              >
                <Download size={16} />
                {busy ? t('Memasang…', 'Installing…') : t('Pasang sekarang', 'Install now')}
              </button>
              <button
                onClick={onClose}
                className="flex items-center justify-center px-5 py-3.5 rounded-2xl font-semibold text-sm text-neutral-600 dark:text-neutral-300 bg-emerald-900/[0.06] dark:bg-white/5 active:scale-[0.98] transition-transform"
              >
                {t('Nanti', 'Later')}
              </button>
            </div>
          </>
        ) : illustrated ? (
          <>
            {/* Satu langkah per layar, dengan gambar bagian layar yang diketuk. */}
            <div className={`px-6 pb-1${isAgent ? ' pt-5' : ''}`}>
              <div className="rounded-2xl overflow-hidden bg-emerald-500/[0.06] border border-emerald-500/15">
                <InstallArt key={current.art} appName={appName} name={current.art as InstallArtName} className="block w-full h-auto max-h-[11rem]" />
              </div>
              <div className="mt-3 flex items-start gap-3 min-h-[3.75rem]" aria-live="polite">
                <span className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 text-xs font-black">
                  {safeIdx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug">{current.text}</p>
                  {current.hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">{current.hint}</p>}
                </div>
              </div>
              <div className="mt-1 flex justify-center">
                {steps.map((s, i) => (
                  <button
                    key={s.text}
                    type="button"
                    aria-current={i === safeIdx ? 'step' : undefined}
                    aria-label={`${t('Langkah', 'Step')} ${i + 1} ${t('dari', 'of')} ${steps.length}`}
                    onClick={() => setStepIdx(i)}
                    className="grid h-7 place-items-center px-1"
                  >
                    <span className={`block h-2 rounded-full transition-all ${i === safeIdx ? 'w-6 bg-emerald-600' : 'w-2 bg-emerald-900/15 dark:bg-white/20'}`} />
                  </button>
                ))}
              </div>
            </div>
            <div className="p-6 pt-4 flex gap-2.5">
              {safeIdx > 0 ? (
                <button
                  type="button"
                  onClick={() => setStepIdx(i => Math.max(0, i - 1))}
                  aria-label={t('Langkah sebelumnya', 'Previous step')}
                  className="flex items-center justify-center w-12 rounded-2xl text-slate-500 bg-emerald-900/[0.06] dark:bg-white/5 active:scale-[0.98] transition-transform"
                >
                  <ChevronLeft size={18} />
                </button>
              ) : (method === 'ios-in-app') ? (
                <button
                  type="button"
                  onClick={copyLink}
                  className="flex items-center justify-center gap-1.5 px-4 rounded-2xl font-bold text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 active:scale-[0.98] transition-transform"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? t('Tersalin', 'Copied') : t('Salin tautan', 'Copy link')}
                </button>
              ) : null}
              {method === 'ios-in-app' && isAndroid() ? (
                /* Di Android browser di dalam aplikasi bisa langsung diserahkan ke Chrome. */
                <a
                  href={alamatBukaChrome(window.location.host, isAgent ? '/agapps' : '/')}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm text-white bg-ds-green active:scale-[0.98] transition-transform"
                >
                  {t('Buka di Chrome', 'Open in Chrome')} <ChevronRight size={16} />
                </a>
              ) : lastStep ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-sm text-white tracking-wide active:scale-[0.98] transition-transform"
                  style={{ background: 'linear-gradient(135deg, #187038, #0F4724)' }}
                >
                  <Check size={16} /> {t('Mengerti', 'Got it')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx(i => Math.min(steps.length - 1, i + 1))}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-sm text-white tracking-wide active:scale-[0.98] transition-transform"
                  style={{ background: 'linear-gradient(135deg, #187038, #0F4724)' }}
                >
                  {t('Lanjut', 'Next')} <ChevronRight size={16} />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="px-6 pb-2 space-y-2">
              {steps.map((s, i) => (
                <div key={s.text} className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-emerald-500/[0.07] border border-emerald-500/15">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center flex-shrink-0 text-[0.6rem] font-black">
                    {i + 1}
                  </span>
                  <span className="text-ds-green dark:text-emerald-400 flex-shrink-0">{s.icon}</span>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 leading-snug">{s.text}</p>
                </div>
              ))}
            </div>
            <div className="p-6 pt-4 flex gap-2.5">
              {(method === 'ios-in-app' || method === 'unsupported') && (
                <button
                  onClick={copyLink}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm text-white active:scale-[0.98] transition-transform"
                  style={{ background: 'linear-gradient(135deg, #2B8040, #187038)' }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? t('Tersalin', 'Copied') : t('Salin tautan', 'Copy link')}
                </button>
              )}
              <button
                onClick={onClose}
                className={`${method === 'ios-in-app' || method === 'unsupported' ? '' : 'flex-1 '}flex items-center justify-center px-5 py-3.5 rounded-2xl font-semibold text-sm text-neutral-600 dark:text-neutral-300 bg-emerald-900/[0.06] dark:bg-white/5 active:scale-[0.98] transition-transform`}
              >
                {t('Mengerti', 'Got it')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};

export { InstallAppSheet };
export default InstallAppSheet;
