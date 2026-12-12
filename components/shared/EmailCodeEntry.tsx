// EmailCodeEntry — kolom kode cadangan dari email + kirim ulang + ganti email
// (v2.22.0). Dipakai di layar "Cek email" Nasabah, Mitra, tautan masuk, dan
// lupa kata sandi (AuthGate, AgentOnboarding, AdminLogin), supaya akun tetap
// bisa aktif walau email dibuka di perangkat lain.
//
// Kirim ulang dikunci 60 detik di layar ini; batas per email dan per IP tetap
// dijaga server (data-gateway). Hasil verifikasi diteruskan lewat
// onAuthStateChange milik halaman induk (SIGNED_IN / PASSWORD_RECOVERY);
// `onVerified` hanya untuk induk yang perlu langkah tambahan.
import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, KeyRound, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from './LoginSplitShell';
import {
  isEmailCodeShape, normalizeEmailCode, verifyEmailCode, type EmailCodeType,
} from '../../services/emailCode';

export const RESEND_COOLDOWN_SECONDS = 60;

interface Props {
  email: string;
  type: EmailCodeType;
  lang?: Language;
  /** Kirim ulang email; kembalikan pesan galat bila gagal. */
  onResend: () => Promise<string | null>;
  onChangeEmail?: () => void;
  onVerified?: () => void;
  /** Detik terkunci saat layar dibuka (email baru saja dikirim). */
  initialCooldown?: number;
}

const EmailCodeEntry: React.FC<Props> = ({
  email, type, lang = Language.ID, onResend, onChangeEmail, onVerified,
  initialCooldown = RESEND_COOLDOWN_SECONDS,
}) => {
  const en = lang === Language.EN;
  const t = (e: string, id: string) => (en ? e : id);
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const mounted = useRef(true);

  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || !isEmailCodeShape(code)) return;
    setVerifying(true);
    setError(null);
    setNotice(null);
    const res = await verifyEmailCode(email, code, type, en);
    if (!mounted.current) return;
    setVerifying(false);
    if ('error' in res) { setError(res.error); return; }
    setNotice(t('Verified. Signing you in…', 'Berhasil. Sedang masuk…'));
    onVerified?.();
  };

  const resend = async () => {
    if (sending || cooldown > 0) return;
    setSending(true);
    setError(null);
    setNotice(null);
    const err = await onResend().catch(() => t('Could not send. Try again.', 'Gagal mengirim. Coba lagi.'));
    if (!mounted.current) return;
    setSending(false);
    if (err) { setError(err); return; }
    setCode('');
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setNotice(t(
      'New email sent. Only the code in the newest email works.',
      'Email baru terkirim. Hanya kode di email terbaru yang berlaku.',
    ));
  };

  return (
    <div className="space-y-3 text-left">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <label htmlFor={inputId} className="block text-2xs font-black uppercase tracking-[0.16em] text-neutral-500">
          {t('Code from the email', 'Kode dari email')}
        </label>
        <div className="relative">
          <KeyRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" aria-hidden />
          <input
            id={inputId}
            value={code}
            onChange={(e) => { setCode(normalizeEmailCode(e.target.value)); if (error) setError(null); }}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            placeholder="••••••"
            aria-describedby={hintId}
            aria-invalid={error ? true : undefined}
            className={`${LOGIN_INPUT_CLS} pl-11 pr-4 font-mono tracking-[0.4em]`}
          />
        </div>
        <p id={hintId} className="text-xs text-neutral-500 leading-relaxed">
          {t(
            'Opened the email on another device? Type the code here. The button in the email works too.',
            'Email dibuka di perangkat lain? Ketik kodenya di sini. Tombol di email juga tetap bisa dipakai.',
          )}
        </p>
        {error && <p role="alert" className="adm-shake text-rose-600 text-xs font-bold">{error}</p>}
        {notice && !error && <p role="status" className="text-xs font-semibold text-ds-admin-forest">{notice}</p>}
        <button
          type="submit"
          disabled={verifying || !isEmailCodeShape(code)}
          className="adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.14em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
          style={LOGIN_CTA_STYLE}
        >
          {verifying
            ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-label={t('Verifying', 'Memeriksa')} />
            : <>{t('Verify code', 'Verifikasi kode')}<ArrowRight size={14} /></>}
        </button>
      </form>
      <button
        type="button"
        onClick={() => void resend()}
        disabled={sending || cooldown > 0}
        className="adm-press w-full h-11 rounded-2xl border border-neutral-200 text-xs font-bold text-neutral-600 flex items-center justify-center gap-2 hover:border-ds-admin-forest hover:text-ds-admin-forest disabled:opacity-50 disabled:hover:border-neutral-200 disabled:hover:text-neutral-600"
      >
        <RefreshCw size={13} className={sending ? 'animate-spin' : ''} aria-hidden />
        {cooldown > 0
          ? t(`Resend in ${cooldown}s`, `Kirim ulang dalam ${cooldown} detik`)
          : t('Resend email', 'Kirim ulang email')}
      </button>
      {onChangeEmail && (
        <button
          type="button"
          onClick={onChangeEmail}
          className="w-full text-xs font-bold text-neutral-500 hover:text-ds-admin-forest"
        >
          {t('Wrong email? Change it', 'Salah email? Ganti email')}
        </button>
      )}
    </div>
  );
};

export default EmailCodeEntry;
