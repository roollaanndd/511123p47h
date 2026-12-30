// EmailCodeEntry — kolom kode cadangan dari email + kirim ulang + ganti email
// (v2.22.0). Dipakai di layar "Cek email" Nasabah, Mitra, tautan masuk, dan
// lupa kata sandi (AuthGate, AgentOnboarding, AdminLogin), supaya akun tetap
// bisa aktif walau email dibuka di perangkat lain.
//
// Kirim ulang dikunci 60 detik di layar ini; batas per email dan per IP tetap
// dijaga server (data-gateway). Hasil verifikasi diteruskan lewat
// onAuthStateChange milik halaman induk (SIGNED_IN / PASSWORD_RECOVERY);
// `onVerified` hanya untuk induk yang perlu langkah tambahan.
//
// v2.25.0: kotak digit, kode dikirim otomatis begitu lengkap (tombol tetap
// ada sebagai cadangan), dan setelah 5 kode salah layar meminta email baru.
import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { LOGIN_CTA_STYLE } from './LoginSplitShell';
import CodeDigits, { CodeDigitsHandle } from './CodeDigits';
import {
  EMAIL_CODE_LENGTH, MAX_WRONG_EMAIL_CODES, isEmailCodeShape, normalizeEmailCode,
  verifyEmailCode, type EmailCodeFailure, type EmailCodeType,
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
  /** Kode ditolak, dan jenis kegagalannya. */
  onRefused?: (kind: EmailCodeFailure) => void;
  /** Detik terkunci saat layar dibuka (email baru saja dikirim). */
  initialCooldown?: number;
  /** 'paper' = layar mitra (agent-auth.css), 'portal' = B2B dan admin (portal-masuk.css). Aturannya sama. */
  look?: 'paper' | 'portal';
}

const EmailCodeEntry: React.FC<Props> = ({
  email, type, lang = Language.ID, onResend, onChangeEmail, onVerified, onRefused,
  initialCooldown = RESEND_COOLDOWN_SECONDS, look,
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
  const [wrong, setWrong] = useState(0);
  const [errorKey, setErrorKey] = useState(0);
  const [done, setDone] = useState(false);
  const mounted = useRef(true);
  const busy = useRef(false);
  const digitsRef = useRef<CodeDigitsHandle>(null);
  const tooManyWrong = wrong >= MAX_WRONG_EMAIL_CODES;

  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const verify = async (value: string) => {
    if (busy.current || done || tooManyWrong || !isEmailCodeShape(value)) return;
    busy.current = true;
    setVerifying(true);
    setError(null);
    setNotice(null);
    const res = await verifyEmailCode(email, value, type, en);
    busy.current = false;
    if (!mounted.current) return;
    setVerifying(false);
    if ('error' in res) {
      onRefused?.(res.kind);
      const nextWrong = res.kind === 'wrong' ? wrong + 1 : wrong;
      setWrong(nextWrong);
      setError(nextWrong >= MAX_WRONG_EMAIL_CODES
        ? t(
          'Too many wrong codes. Send a new email to get a new code.',
          'Terlalu banyak kode salah. Kirim ulang email untuk mendapat kode baru.',
        )
        : res.kind === 'wrong'
          ? `${res.error} ${t(
            `${MAX_WRONG_EMAIL_CODES - nextWrong} tries left.`,
            `Sisa ${MAX_WRONG_EMAIL_CODES - nextWrong} percobaan.`,
          )}`
          : res.error);
      setErrorKey((k) => k + 1);
      window.setTimeout(() => {
        if (!mounted.current) return;
        setCode('');
        digitsRef.current?.focus();
      }, 380);
      return;
    }
    setDone(true);
    setNotice(t('Verified. Signing you in…', 'Berhasil. Sedang masuk…'));
    onVerified?.();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void verify(code);
  };

  const change = (value: string) => {
    const clean = normalizeEmailCode(value).slice(0, EMAIL_CODE_LENGTH);
    setCode(clean);
    if (error && clean.length > 0 && !tooManyWrong) setError(null);
    if (clean.length === EMAIL_CODE_LENGTH) void verify(clean);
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
    setWrong(0);
    setCooldown(RESEND_COOLDOWN_SECONDS);
    window.setTimeout(() => digitsRef.current?.focus(), 30);
    setNotice(t(
      'New email sent. Only the code in the newest email works.',
      'Email baru terkirim. Hanya kode di email terbaru yang berlaku.',
    ));
  };

  const digits = (
    <CodeDigits
      ref={digitsRef}
      id={inputId}
      value={code}
      onChange={change}
      length={EMAIL_CODE_LENGTH}
      disabled={verifying || done || tooManyWrong}
      invalid={!!error}
      errorKey={errorKey}
      checking={verifying}
      success={done}
      label={t(`${EMAIL_CODE_LENGTH}-digit code from the email`, `Kode ${EMAIL_CODE_LENGTH} digit dari email`)}
      describedBy={hintId}
      oneTimeCode
      tone={look === 'paper' ? 'adaptive' : 'login'}
    />
  );

  // Mitra (v2.81.0), B2B dan admin (v2.105.0): kodenya diperiksa sendiri begitu
  // lengkap, jadi tidak ada tombol verifikasi yang terlihat; Enter tetap mengirim.
  if (look) {
    const link = look === 'paper' ? 'pa__link' : 'pm-link';
    return (
      <div className={look === 'paper' ? 'pa__code' : 'pm__code'}>
        <form onSubmit={submit} noValidate>
          <label htmlFor={inputId} className="sr-only">{t('Code from the email', 'Kode dari email')}</label>
          {digits}
          <button type="submit" className="sr-only" tabIndex={-1} disabled={verifying || done || tooManyWrong || !isEmailCodeShape(code)}>{t('Verify code', 'Verifikasi kode')}</button>
        </form>
        {error && <p role="alert">{error}</p>}
        {notice && !error && <p role="status">{notice}</p>}
        <p id={hintId}>
          {t('Not there? Check Spam or Promotions, then', 'Belum masuk? Cek Spam atau Promosi, lalu')}{' '}
          <button type="button" className={link} onClick={() => void resend()} disabled={sending || cooldown > 0 || done}>
            {sending ? t('sending…', 'sedang mengirim…') : cooldown > 0 ? t(`resend in ${cooldown}s`, `kirim ulang dalam ${cooldown} detik`) : t('resend it', 'kirim ulang')}
          </button>
        </p>
        {onChangeEmail && !done && (
          <p><button type="button" className={link} onClick={onChangeEmail}>{t('Wrong address? Change the email', 'Salah alamat? Ubah email')}</button></p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 text-left">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <label htmlFor={inputId} className="block text-2xs font-black uppercase tracking-[0.16em] text-neutral-500">
          {t('Code from the email', 'Kode dari email')}
        </label>
        {digits}
        <p id={hintId} className="text-xs text-neutral-500 leading-relaxed">
          {t(
            `Type the ${EMAIL_CODE_LENGTH} digits and we check it right away. Opened the email on another device? The code works here, and the button in the email works too.`,
            `Ketik ${EMAIL_CODE_LENGTH} angkanya, langsung kami periksa. Email dibuka di perangkat lain? Kodenya bisa dipakai di sini, tombol di email juga tetap bisa.`,
          )}
        </p>
        {error && <p role="alert" className="text-rose-600 text-xs font-bold">{error}</p>}
        {notice && !error && <p role="status" className="text-xs font-semibold text-ds-admin-forest">{notice}</p>}
        <button
          type="submit"
          disabled={verifying || done || tooManyWrong || !isEmailCodeShape(code)}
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
