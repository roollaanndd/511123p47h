import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowLeft, KeyRound, Loader2, Lock, LogOut, MailCheck, ShieldCheck, Unlock } from 'lucide-react';
import {
  AgentPinError, PIN_LENGTH, cachePinConfigured, requestPinReset,
  resetAgentPin, setAgentPin, verifyAgentPin,
} from '../../services/agentPin';
import { isWeakPin } from '../../services/agentSecurity';
import CodeDigits, { CodeDigitsHandle } from '../shared/CodeDigits';
import PinKeypad from '../shared/PinKeypad';
import { Mascot } from '../ui/Mascot';
import { applyDarkMode } from '../shared/theme';
import { useHaptic, useTapHaptics } from '../ui/useHaptic';
import { eyebrowFor, initialsOf, stepOf, type PinPhase } from './pinGateCopy';

interface Props {
  /** 'setup' = PIN belum ada; 'unlock' = PIN sudah dibuat / layar idle. */
  mode: 'setup' | 'unlock';
  userId: string;
  email?: string;
  name?: string;
  onUnlocked: () => void;
  onLogout: () => void;
}

/**
 * Fase layar. Setiap fase punya satu kolom 6 digit; begitu 6 digit terisi,
 * langkah berikutnya jalan sendiri tanpa tombol (v2.25.0).
 *   setup  : enter → confirm → simpan
 *   unlock : pin → verifikasi
 *   lupa   : forgot → code → newPin → confirmNew → simpan
 */
type Phase = PinPhase;

const WEAK_PIN_MSG = 'PIN ini terlalu mudah ditebak (angka sama, berurutan atau berulang). Pilih kombinasi lain.';

const errMessage = (e: unknown): string =>
  e instanceof AgentPinError ? e.message : 'Koneksi bermasalah. Coba lagi.';

const fmtCountdown = (ms: number): string => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const COPY: Record<Phase, { title: string; subtitle: string; label: string; masked: boolean }> = {
  enter: { title: 'Buat PIN Agen', subtitle: '6 digit angka untuk mengunci portal agen kamu.', label: 'PIN baru 6 digit', masked: true },
  confirm: { title: 'Ulangi PIN', subtitle: 'Masukkan PIN yang sama sekali lagi.', label: 'Ulangi PIN 6 digit', masked: true },
  pin: { title: 'Masukkan PIN', subtitle: 'Portal terbuka otomatis begitu PIN benar.', label: 'PIN 6 digit', masked: true },
  forgot: { title: 'Lupa PIN', subtitle: 'Kami kirim kode reset ke email akun kamu.', label: '', masked: false },
  code: { title: 'Kode dari Email', subtitle: 'Masukkan 6 digit kode reset yang kami kirim.', label: 'Kode reset 6 digit', masked: false },
  newPin: { title: 'PIN Baru', subtitle: 'Buat 6 digit PIN baru.', label: 'PIN baru 6 digit', masked: true },
  confirmNew: { title: 'Ulangi PIN Baru', subtitle: 'Masukkan PIN baru sekali lagi.', label: 'Ulangi PIN baru 6 digit', masked: true },
};

/**
 * Tata letak v2.41.0: lembar penuh tanpa kartu bertumpuk. Baris atas berisi
 * status kunci dan Keluar; kepala menyapa Mitra dengan inisialnya; kolom digit
 * di tengah; papan angka di zona jempol bawah. Saat terkunci, papan angka
 * diganti panel hitung mundur dan tombol reset lewat email.
 *
 * Full-screen blocking gate untuk portal agen. PIN mentah hanya hidup di memori
 * komponen dan dikirim langsung ke data-gateway — tidak ditulis ke storage/audit.
 * Batas percobaan dijaga server (5 salah → kunci 15 menit); layar ini menampilkan
 * pesan sisa percobaan dan hitung mundurnya.
 */
const AgentPinGate: React.FC<Props> = ({ mode, userId, email, name, onUnlocked, onLogout }) => {
  const reduce = useReducedMotion();
  const [effectiveMode, setEffectiveMode] = useState<'setup' | 'unlock'>(mode);
  const [phase, setPhase] = useState<Phase>(mode === 'setup' ? 'enter' : 'pin');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const digitsRef = useRef<CodeDigitsHandle>(null);
  const haptic = useHaptic();
  // Tombol di lembar PIN (Lupa PIN, Keluar, Kirim kode) ikut bergetar ringan.
  useTapHaptics();
  const busy = useRef(false);
  // PIN pertama dan kode reset dari fase sebelumnya — hanya di memori.
  const firstPin = useRef('');
  const resetCode = useRef('');

  // v2.44.0: Agent App selalu terang, termasuk gerbang PIN yang dirender di luar .ag-app.
  useEffect(() => { applyDarkMode(false); }, []);

  useEffect(() => {
    setEffectiveMode(mode);
    setPhase(mode === 'setup' ? 'enter' : 'pin');
    setValue('');
    setError(null);
    firstPin.current = '';
    resetCode.current = '';
  }, [mode, userId]);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const remainingLock = useMemo(() => {
    if (!lockedUntil) return 0;
    const until = Date.parse(lockedUntil);
    return Number.isFinite(until) ? Math.max(0, until - now) : 0;
  }, [lockedUntil, now]);
  const isLocked = remainingLock > 0;

  // Hitung mundur selesai: buka lagi kolomnya.
  useEffect(() => {
    if (lockedUntil && !isLocked) { setLockedUntil(null); setError(null); }
  }, [lockedUntil, isLocked]);

  const go = (next: Phase) => {
    setValue('');
    setError(null);
    setPhase(next);
    window.setTimeout(() => digitsRef.current?.focus(), 30);
  };

  const fail = (message: string, back?: Phase) => {
    setError(message);
    setErrorKey(k => k + 1);
    haptic.error();
    // Kotak merah + getar terlihat sebentar, lalu kolom dikosongkan.
    window.setTimeout(() => {
      setValue('');
      if (back) setPhase(back);
      digitsRef.current?.focus();
    }, 380);
  };

  const finish = () => {
    cachePinConfigured(userId, true);
    firstPin.current = '';
    resetCode.current = '';
    setSuccess(true);
    haptic.success();
    // Beri waktu centang + kilau kotak selesai sebelum portal terbuka.
    window.setTimeout(onUnlocked, reduce ? 0 : 650);
  };

  const complete = useCallback(async (v: string) => {
    if (busy.current || isLocked || success) return;
    busy.current = true;
    try {
      if (phase === 'enter' || phase === 'newPin') {
        if (isWeakPin(v)) { fail(WEAK_PIN_MSG); return; }
        firstPin.current = v;
        go(phase === 'enter' ? 'confirm' : 'confirmNew');
        return;
      }

      if (phase === 'confirm' || phase === 'confirmNew') {
        if (v !== firstPin.current) {
          firstPin.current = '';
          fail('PIN tidak sama. Ulangi dari awal.', phase === 'confirm' ? 'enter' : 'newPin');
          return;
        }
        setLoading(true);
        if (phase === 'confirm') await setAgentPin(v);
        else await resetAgentPin(resetCode.current, v);
        finish();
        return;
      }

      if (phase === 'code') {
        resetCode.current = v;
        go('newPin');
        return;
      }

      // phase === 'pin'
      setLoading(true);
      await verifyAgentPin(v);
      finish();
    } catch (e) {
      if (e instanceof AgentPinError && e.status === 409) {
        if (phase === 'pin') {
          // Akun existing belum pernah membuat PIN: alihkan langsung ke pembuatan PIN.
          cachePinConfigured(userId, false);
          firstPin.current = '';
          resetCode.current = '';
          setEffectiveMode('setup');
          setNotice('Akun kamu belum memiliki PIN. Silakan buat PIN 6 digit sekarang.');
          go('enter');
          return;
        }
        if (phase === 'confirm') {
          // Akun ternyata sudah punya PIN di server: alihkan ke layar masukkan PIN.
          cachePinConfigured(userId, true);
          firstPin.current = '';
          resetCode.current = '';
          setEffectiveMode('unlock');
          setNotice('Akun ini sudah memiliki PIN. Masukkan PIN kamu untuk masuk.');
          go('pin');
          return;
        }
      }
      if (e instanceof AgentPinError && e.lockedUntil) setLockedUntil(e.lockedUntil);
      // Kode reset yang salah/kedaluwarsa baru ketahuan saat disimpan: kembali ke kolom kode.
      const back: Phase | undefined =
        phase === 'confirmNew' ? 'code' : phase === 'confirm' ? 'enter' : undefined;
      if (back) { firstPin.current = ''; resetCode.current = ''; }
      fail(errMessage(e), back);
    } finally {
      setLoading(false);
      busy.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isLocked, success, userId]);

  const update = (next: string) => {
    if (busy.current || isLocked || success) return;
    const clean = next.replace(/\D/g, '').slice(0, PIN_LENGTH);
    if (error && clean.length > 0) setError(null);
    setValue(clean);
    if (clean.length === PIN_LENGTH) void complete(clean);
  };

  const sendResetCode = async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await requestPinReset();
      setNotice(`Kode reset dikirim ke ${res.email}. Berlaku 10 menit.`);
      setLockedUntil(null);
      go('code');
    } catch (e) {
      setError(errMessage(e));
      setErrorKey(k => k + 1);
    } finally {
      setLoading(false);
      busy.current = false;
    }
  };

  const backToPin = () => {
    firstPin.current = '';
    resetCode.current = '';
    setNotice(null);
    go('pin');
  };

  const copy = COPY[phase];
  const inputDisabled = loading || isLocked || success;
  const step = stepOf(effectiveMode, phase);
  const savedPin = effectiveMode === 'setup' || phase === 'confirmNew';
  const eyebrow = eyebrowFor(effectiveMode, phase, name, email);
  const showGreetingAvatar = effectiveMode === 'unlock' && (phase === 'pin' || phase === 'forgot');
  const lockedOnPin = isLocked && phase === 'pin';

  return (
    <motion.div
      animate={success && !reduce ? { y: -24, opacity: 0, scale: 1.02 } : { y: 0, opacity: 1, scale: 1 }}
      transition={success ? { duration: 0.34, delay: 0.38, ease: [0.22, 1, 0.36, 1] } : { duration: 0.2 }}
      className="fixed inset-0 z-[5000] flex flex-col bg-[var(--spc-canvas)] transition-colors overflow-y-auto overscroll-contain"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-pin-title"
    >
      {/* Latar: dua cahaya lembut di balik kaca buram (jade + amber, tanpa biru).
          Bergerak pelan; diam bila pengguna memilih kurangi gerak. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.span
          animate={reduce ? undefined : { x: [0, 22, -12, 0], y: [0, -16, 18, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-brand-500/25 dark:bg-brand-500/20 blur-3xl"
        />
        <motion.span
          animate={reduce ? undefined : { x: [0, -18, 14, 0], y: [0, 16, -12, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-amber-400/20 dark:bg-emerald-500/15 blur-3xl"
        />
        <div className="absolute inset-0 backdrop-blur-3xl bg-white/50 dark:bg-neutral-950/70" />
      </div>

      {/* Baris atas: status kunci di kiri, keluar di kanan — tidak lagi di dalam kartu. */}
      <div className="relative z-10 mx-auto flex w-full max-w-md items-center justify-between px-4">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 dark:border-white/15 bg-white/60 dark:bg-white/10 backdrop-blur-xl px-3 py-1 text-2xs font-semibold text-ds-ink3">
          {success
            ? <Unlock size={12} className="text-emerald-600 dark:text-emerald-400" />
            : <Lock size={12} className="text-brand-700 dark:text-brand-400" />}
          <span>{success ? 'Akses terbuka' : 'Portal Mitra terkunci'}</span>
        </span>
        <button
          type="button"
          onClick={onLogout}
          className="ag-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-xs font-bold text-ds-ink3 hover:text-rose-600"
        >
          <LogOut size={14} /> Keluar
        </button>
      </div>

      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-5"
      >
        {/* Kepala: avatar/ikon, sapaan, judul, langkah */}
        <div className="flex flex-col items-center pt-6 [@media(max-height:680px)]:pt-2 text-center">
          <motion.div
            animate={success && !reduce ? { scale: [1, 1.1, 1] } : { scale: 1 }}
            transition={{ duration: 0.4 }}
            className={`relative mb-3 flex h-16 w-16 [@media(max-height:680px)]:h-14 [@media(max-height:680px)]:w-14 items-center justify-center rounded-full ring-4 transition-colors duration-300 ${
              success
                ? 'bg-[#E4F1DA] text-[#0E3B22] ring-[#8DC63F]/50'
                : showGreetingAvatar
                  ? 'bg-gradient-to-br from-[#B5DE7A] to-[#8DC63F] text-[#0E3B22] ring-white/70'
                  : 'bg-white/70 text-brand-700 ring-white/70 backdrop-blur-xl dark:bg-white/10 dark:text-brand-300 dark:ring-white/10'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {success ? (
                <motion.span key="ok" initial={false} className="flex items-center justify-center">
                  <Mascot pose="celebrate" size={56} eager />
                </motion.span>
              ) : (
                <motion.span
                  key={showGreetingAvatar ? 'avatar' : phase}
                  className="flex items-center justify-center"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.16 }}
                >
                  {showGreetingAvatar
                    ? <span className="text-lg font-bold tracking-wide">{initialsOf(name, email)}</span>
                    : phase === 'code' || phase === 'forgot'
                      ? <MailCheck size={26} />
                      : <KeyRound size={26} />}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={success ? 'success' : phase}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={reduce ? { duration: 0 } : { duration: 0.18 }}
              className="min-h-[4.5rem]"
            >
              <p className="text-2xs font-bold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">
                {success ? 'Selamat datang kembali' : eyebrow}
              </p>
              <h1 id="agent-pin-title" className="mt-1 text-xl font-bold tracking-tight text-ds-ink">
                {success ? (savedPin ? 'PIN tersimpan' : 'PIN benar') : copy.title}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-ds-ink3">
                {success ? 'Membuka portal Mitra…' : copy.subtitle}
              </p>
            </motion.div>
          </AnimatePresence>

          {step && !success && (
            <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
              {step.phases.map(p => (
                <span
                  key={p}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    p === phase ? 'w-6 bg-brand-600 dark:bg-brand-400' : 'w-1.5 bg-neutral-300 dark:bg-white/20'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {notice && !error && (
          <div className="mx-auto mt-3 flex max-w-sm items-start gap-2 rounded-2xl border border-white/70 bg-white/65 px-3 py-2.5 text-brand-800 backdrop-blur-xl dark:border-white/10 dark:bg-white/10 dark:text-brand-200">
            <MailCheck size={15} className="mt-0.5 shrink-0" />
            <p className="text-2xs leading-relaxed">{notice}</p>
          </div>
        )}

        {/* Isi fase: kolom digit di tengah, papan angka di zona jempol bawah */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase === 'forgot' ? 'forgot' : lockedOnPin ? 'locked' : 'digits'}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-1 flex-col"
          >
            {phase === 'forgot' ? (
              <div className="mx-auto mt-6 w-full max-w-sm space-y-4">
                <div className="rounded-2xl border border-white/70 bg-white/65 px-4 py-3 backdrop-blur-xl dark:border-white/15 dark:bg-white/10">
                  <p className="text-2xs font-bold text-ds-ink3">Kode dikirim ke email akun</p>
                  <p className="mt-1 break-all text-sm font-bold text-ds-ink">{email || 'Akun ini'}</p>
                </div>
                {error && <ErrorLine id="pin-error" message={error} />}
                <PrimaryButton loading={loading} onClick={() => void sendResetCode()}>Kirim kode reset</PrimaryButton>
              </div>
            ) : lockedOnPin ? (
              <div className="mx-auto mt-6 w-full max-w-sm space-y-4" role="alert">
                <div className="rounded-3xl border border-amber-300/50 bg-amber-50/80 px-5 py-5 text-center backdrop-blur-xl dark:border-amber-400/20 dark:bg-amber-500/10">
                  <Lock size={22} className="mx-auto text-amber-700 dark:text-amber-300" />
                  <p className="mt-2 text-xs font-bold text-amber-800 dark:text-amber-200">Terlalu banyak PIN salah. Coba lagi dalam</p>
                  <p className="mt-1 font-mono text-3xl font-black tracking-widest text-amber-900 tabular-nums dark:text-amber-100">{fmtCountdown(remainingLock)}</p>
                  <p className="mt-1 text-2xs text-amber-800/80 dark:text-amber-200/80">Kolom PIN terbuka lagi setelah hitungan ini selesai.</p>
                </div>
                <PrimaryButton onClick={() => go('forgot')}>Reset PIN lewat email</PrimaryButton>
              </div>
            ) : (
              <>
                <div className="mt-6 [@media(max-height:680px)]:mt-3">
                  <CodeDigits
                    ref={digitsRef}
                    id="agent-pin-digits"
                    value={value}
                    onChange={update}
                    length={PIN_LENGTH}
                    masked={copy.masked}
                    variant={copy.masked ? 'dots' : 'boxes'}
                    disabled={inputDisabled}
                    invalid={!!error}
                    errorKey={errorKey}
                    checking={loading}
                    success={success}
                    autoFocus
                    label={copy.label}
                    describedBy={error ? 'pin-error' : undefined}
                    oneTimeCode={phase === 'code'}
                  />
                </div>

                <div className="flex min-h-[2.5rem] items-center justify-center" aria-live="polite">
                  {loading ? (
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-ds-ink3">
                      <Loader2 size={15} className="animate-spin" /> Memeriksa…
                    </span>
                  ) : isLocked ? (
                    <p role="alert" className="text-center text-xs font-bold text-amber-800 dark:text-amber-300">
                      Terlalu banyak percobaan. Coba lagi dalam <span className="font-mono tabular-nums">{fmtCountdown(remainingLock)}</span>
                    </p>
                  ) : error ? (
                    <ErrorLine id="pin-error" message={error} />
                  ) : null}
                </div>

                <div className="mt-auto pt-2">
                  <PinKeypad
                    surface="frosted"
                    disabled={inputDisabled}
                    onDigit={d => update(value + d)}
                    onBackspace={() => update(value.slice(0, -1))}
                    extra={phase === 'pin' ? (
                      <button
                        type="button"
                        onClick={() => go('forgot')}
                        className="ag-press min-h-[44px] px-1 text-2xs font-bold leading-tight text-brand-700 hover:underline dark:text-brand-300"
                      >
                        Lupa PIN?
                      </button>
                    ) : undefined}
                  />
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {effectiveMode === 'unlock' && phase !== 'pin' && (
          <button
            type="button"
            onClick={backToPin}
            className="ag-press mx-auto mt-3 inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-xs font-bold text-ds-ink3 hover:text-ds-ink"
          >
            <ArrowLeft size={14} /> Kembali ke PIN
          </button>
        )}

        <p className="mx-auto mt-3 max-w-xs text-center text-2xs leading-relaxed text-ds-ink3">
          <ShieldCheck size={12} className="-mt-0.5 mr-1 inline text-brand-700 dark:text-brand-300" aria-hidden />
          SurePath tidak pernah meminta PIN lewat email, telepon atau pesan.
        </p>
      </motion.div>
    </motion.div>
  );
};

const PrimaryButton: React.FC<{ onClick: () => void; loading?: boolean; children: React.ReactNode }> = ({ onClick, loading, children }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading}
    className="ag-press w-full min-h-[48px] rounded-2xl bg-[#8DC63F] py-3.5 text-sm font-bold tracking-wide text-[#0E3B22] transition hover:bg-[#9FD155] disabled:opacity-50"
  >
    {loading ? <Loader2 size={18} className="mx-auto animate-spin" /> : children}
  </button>
);

const ErrorLine: React.FC<{ id: string; message: string }> = ({ id, message }) => (
  <p id={id} role="alert" className="flex items-start justify-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
    <AlertCircle size={14} className="mt-0.5 shrink-0" />
    <span>{message}</span>
  </p>
);

export default AgentPinGate;
