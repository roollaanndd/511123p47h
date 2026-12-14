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
import { useHaptic } from '../ui/useHaptic';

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
type Phase = 'enter' | 'confirm' | 'pin' | 'forgot' | 'code' | 'newPin' | 'confirmNew';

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
  const busy = useRef(false);
  // PIN pertama dan kode reset dari fase sebelumnya — hanya di memori.
  const firstPin = useRef('');
  const resetCode = useRef('');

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
  const stepDots: Phase[] = effectiveMode === 'setup'
    ? ['enter', 'confirm']
    : phase === 'code' || phase === 'newPin' || phase === 'confirmNew'
      ? ['code', 'newPin', 'confirmNew']
      : [];
  const savedPin = effectiveMode === 'setup' || phase === 'confirmNew';

  return (
    <motion.div
      animate={success && !reduce ? { y: -24, opacity: 0, scale: 1.02 } : { y: 0, opacity: 1, scale: 1 }}
      transition={success ? { duration: 0.34, delay: 0.38, ease: [0.22, 1, 0.36, 1] } : { duration: 0.2 }}
      className="fixed inset-0 z-[5000] flex items-center justify-center px-5 py-6 bg-[var(--spc-canvas)] transition-colors overflow-y-auto"
      style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))', paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
    >
      {/* Ambient vibrance orbs behind frosted glass veil (SurePath emerald + leaf + warm amber, zero blue) */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.span
          animate={reduce ? undefined : { x: [0, 26, -14, 0], y: [0, -18, 22, 0], scale: [1, 1.08, 0.96, 1] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-20 h-80 w-80 rounded-full bg-brand-500/25 dark:bg-brand-500/20 blur-3xl"
        />
        <motion.span
          animate={reduce ? undefined : { x: [0, -24, 18, 0], y: [0, 20, -16, 0], scale: [1, 0.94, 1.1, 1] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-24 -right-20 h-96 w-96 rounded-full bg-emerald-400/25 dark:bg-emerald-500/15 blur-3xl"
        />
        <motion.span
          animate={reduce ? undefined : { x: [0, 16, -20, 0], y: [0, 14, -14, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 right-1/4 h-56 w-56 rounded-full bg-amber-400/20 dark:bg-amber-500/10 blur-3xl"
        />
        <div className="absolute inset-0 backdrop-blur-3xl bg-white/45 dark:bg-neutral-950/65" />
      </div>

      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
        transition={reduce ? { duration: 0 } : { duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-sm"
      >
        {/* Visible security status pill */}
        <div className="flex justify-center mb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/70 dark:border-white/15 bg-white/60 dark:bg-white/10 backdrop-blur-xl px-3 py-1 text-2xs font-semibold text-ds-ink3 shadow-xs">
            {success ? (
              <Unlock size={11} className="text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Lock size={11} className="text-brand-700 dark:text-brand-400" />
            )}
            <span>{success ? 'Akses terbuka' : 'Terenkripsi · Kunci Sesi'}</span>
          </span>
        </div>

        <div className="text-center mb-4">
          <motion.div
            animate={success && !reduce ? { scale: [1, 1.12, 1] } : { scale: 1 }}
            transition={{ duration: 0.4 }}
            className={`w-16 h-16 mx-auto rounded-[22px] flex items-center justify-center mb-3.5 shadow-[0_14px_34px_-12px_rgba(18,22,28,0.28)] ring-1 transition-colors duration-300 ${
              success
                ? 'bg-emerald-500 text-white ring-emerald-400/40'
                : 'bg-gradient-to-br from-brand-600 to-brand-800 text-white ring-white/40 dark:from-brand-400 dark:to-brand-600'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {success ? (
                <motion.span key="ok" initial={false} className="flex items-center justify-center">
                  <Mascot pose="celebrate" size={58} eager />
                </motion.span>
              ) : (
                <motion.span
                  key="icon"
                  className="flex"
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: -20 }}
                  transition={{ duration: 0.15 }}
                >
                  {effectiveMode === 'setup' ? <KeyRound size={28} /> : <ShieldCheck size={28} />}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
          <AnimatePresence mode="wait">
            <motion.div
              key={success ? 'success' : phase}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={reduce ? { duration: 0 } : { duration: 0.18 }}
            >
              <h1 className="text-xl font-bold tracking-tight text-ds-ink">
                {success ? (savedPin ? 'PIN tersimpan' : 'PIN benar') : copy.title}
              </h1>
              <p className="text-xs text-ds-ink3 mt-1 leading-relaxed">
                {success ? 'Membuka portal agen…' : copy.subtitle}
              </p>
            </motion.div>
          </AnimatePresence>
          {(name || email) && (
            <p className="text-2xs font-bold text-brand-700 dark:text-brand-300 mt-2.5 truncate">{name || email}</p>
          )}
          {stepDots.length > 0 && (
            <div className="flex justify-center gap-1.5 mt-3" aria-hidden>
              {stepDots.map(p => (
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

        <div className="rounded-[28px] border border-white/75 dark:border-white/15 bg-white/55 dark:bg-neutral-900/55 backdrop-blur-2xl shadow-[0_24px_60px_-24px_rgba(18,22,28,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] p-5 sm:p-6 space-y-4">
          {notice && !error && (
            <div className="flex items-start gap-2 rounded-2xl bg-brand-50/90 text-brand-800 dark:bg-white/10 dark:text-brand-200 px-3 py-2.5">
              <MailCheck size={15} className="mt-0.5 shrink-0" />
              <p className="text-2xs leading-relaxed">{notice}</p>
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 28 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -28 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
          {phase === 'forgot' ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white/70 dark:bg-white/10 border border-white/70 dark:border-white/15 px-4 py-3">
                <p className="text-2xs font-bold text-ds-ink3">Email akun</p>
                <p className="text-sm font-bold text-ds-ink mt-1 break-all">{email || 'Akun ini'}</p>
              </div>
              {error && <ErrorLine id="pin-error" message={error} />}
              <button
                type="button"
                onClick={() => void sendResetCode()}
                disabled={loading}
                className="ag-press w-full py-3.5 rounded-2xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-neutral-950 text-sm font-bold tracking-wide disabled:opacity-50 transition"
              >
                {loading ? <Loader2 size={18} className="animate-spin mx-auto" /> : 'Kirim kode reset'}
              </button>
            </div>
          ) : (
            <>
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

              <div className="min-h-[2rem] flex items-center justify-center" aria-live="polite">
                {loading ? (
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-ds-ink3">
                    <Loader2 size={15} className="animate-spin" /> Memeriksa…
                  </span>
                ) : isLocked ? (
                  <div className="w-full rounded-2xl bg-amber-500/15 text-amber-800 dark:text-amber-300 px-3 py-2 text-center backdrop-blur-md" role="alert">
                    <p className="text-2xs font-bold">Terlalu banyak PIN salah. Coba lagi dalam</p>
                    <p className="font-mono text-lg font-black tracking-widest">{fmtCountdown(remainingLock)}</p>
                  </div>
                ) : error ? (
                  <ErrorLine id="pin-error" message={error} />
                ) : null}
              </div>

              <PinKeypad
                surface="frosted"
                disabled={inputDisabled}
                onDigit={d => update(value + d)}
                onBackspace={() => update(value.slice(0, -1))}
                extra={phase === 'pin' ? (
                  <button
                    type="button"
                    onClick={() => go('forgot')}
                    className="ag-press text-2xs font-bold text-brand-700 dark:text-brand-300 hover:underline px-1 leading-tight"
                  >
                    Lupa PIN?
                  </button>
                ) : undefined}
              />
            </>
          )}
          </motion.div>
          </AnimatePresence>

          {effectiveMode === 'unlock' && phase !== 'pin' && (
            <button
              type="button"
              onClick={backToPin}
              className="ag-press w-full flex items-center justify-center gap-1.5 text-xs font-bold text-ds-ink3 hover:text-ds-ink"
            >
              <ArrowLeft size={14} /> Kembali ke PIN
            </button>
          )}

          {isLocked && phase === 'pin' && (
            <button
              type="button"
              onClick={() => go('forgot')}
              className="ag-press w-full text-center text-xs font-bold text-brand-700 dark:text-brand-300 hover:underline"
            >
              Reset PIN lewat email
            </button>
          )}

          <div className="pt-3 border-t border-neutral-200/60 dark:border-white/10 text-center">
            <button
              type="button"
              onClick={onLogout}
              className="ag-press inline-flex items-center gap-1.5 text-xs font-bold text-ds-ink3 hover:text-rose-600"
            >
              <LogOut size={14} /> Keluar dari akun ini
            </button>
          </div>
        </div>

        <p className="text-center text-2xs text-ds-ink3 mt-4 leading-relaxed">
          PIN kamu hanya tersimpan sebagai hash di server. SurePath tidak pernah meminta PIN lewat email atau pesan.
        </p>
      </motion.div>
    </motion.div>
  );
};

const ErrorLine: React.FC<{ id: string; message: string }> = ({ id, message }) => (
  <p id={id} role="alert" className="flex items-start justify-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
    <AlertCircle size={14} className="mt-0.5 shrink-0" />
    <span>{message}</span>
  </p>
);

export default AgentPinGate;
