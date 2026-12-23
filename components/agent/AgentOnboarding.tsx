import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, RefreshCw, User, Globe, Phone, Lock, MapPin, CreditCard, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';
import { callPublicGateway } from '../../services/db';
import { isUntrustedEmail } from '../../supabase/functions/_shared/trust';
import { isPasswordAcceptable } from '../../services/passwordRecovery';
import { signupConsentFields, MIN_ACCOUNT_AGE } from '../../services/signupConsent';
import ModuleIcon from '../shared/ModuleIcon';
import EmailCodeEntry from '../shared/EmailCodeEntry';
import { PromoArtKeyframes, PromoArtSignup } from './AgentPromoArt';

interface Props {
  onSuccess: (agent: any) => void;
  onBack: () => void;
  lang: Language;
}

const AgentOnboarding: React.FC<Props> = ({ onBack, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [step, setStep] = useState(1);
  const [checkEmail, setCheckEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Step 1 fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 2 fields
  const [ktp, setKtp] = useState('');
  const [address, setAddress] = useState('');
  const [agreed, setAgreed] = useState(false);

  const inputClass =
    'w-full h-12 pl-12 pr-4 rounded-full border border-slate-200 bg-white text-slate-900 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60 transition';

  const canProceedStep1 =
    name.trim() && email.trim() && phone.trim() && password === confirmPassword;

  const canSubmit = agreed;

  const handleStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError(t('Passwords do not match.', 'Kata sandi tidak cocok.'));
      return;
    }
    if (!isPasswordAcceptable(password)) {
      setError(t('Use at least 8 characters with letters and numbers.', 'Gunakan minimal 8 karakter dengan huruf dan angka.'));
      return;
    }
    setStep(2);
  };

  // Without a resend path, an agent whose confirmation mail lands in spam
  // is stuck: they cannot sign in and cannot re-register the same address.
  // v2.18.6 — kirim ulang lewat gateway (Resend), bukan supabase.auth.resend.
  // v2.22.0 — jeda 60 detik ada di EmailCodeEntry; batas per email/IP di server.
  const handleResend = async (): Promise<string | null> => {
    if (!email) return null;
    const { error: resendErr } = await callPublicGateway('resend_signup_verification', { email: email.trim(), role: 'AGENT' })
      .catch(() => ({ error: t('Could not resend. Check your connection.', 'Gagal mengirim ulang. Cek koneksi Anda.') }));
    return resendErr ?? null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) return;

    // Sama seperti pendaftaran nasabah: tolak domain yang tidak dapat menerima
    // email sebelum akun auth dibuat.
    if (isUntrustedEmail(email)) {
      setError('Gunakan alamat email sungguhan — domain tersebut tidak bisa menerima email.');
      return;
    }

    setLoading(true);
    setError(null);

    // v2.18.6 — akun dibuat lewat gateway, dan tautan aktivasi dikirim lewat
    // Resend (email `signup-verify`). Dulu `supabase.auth.signUp` mengirim
    // surat konfirmasi lewat SMTP bawaan Supabase yang tidak sampai. Data
    // profil ikut di metadata akun, jadi gateway (`ensure_profile`)
    // membangun profil Mitra saat pertama kali masuk dari tautan email.
    // Referral code from a shared ?ref= link — travels in the signup metadata
    // so the gateway links the upline even after email confirmation.
    const refCode = localStorage.getItem('SUREPATH_REF') || undefined;
    const { error: regErr } = await callPublicGateway('register_with_email', {
      email: email.trim(),
      password,
      data: {
        name,
        phone,
        role: 'AGENT',
        ktp: ktp || null,
        address: address || null,
        referral_code: refCode,
        ...signupConsentFields(),
      },
    });
    if (regErr) {
      setError(regErr);
      setLoading(false);
      return;
    }
    setCheckEmail(true);
    setLoading(false);
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center overflow-y-auto px-4 pb-12"
      style={{
        fontFamily: "'Sora', sans-serif",
        background: 'linear-gradient(160deg, #fbfdf9 0%, #f3fbf6 48%, #fef9f0 100%)',
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
      }}
    >
      <PromoArtKeyframes />
      <style>{`
        @keyframes sp-ob-step { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .sp-ob-step { animation: sp-ob-step .42s cubic-bezier(.22,1,.36,1) both; }
        @media (prefers-reduced-motion: reduce) { .sp-ob-step { animation: none !important; } }
      `}</style>

      <div className="w-full max-w-md flex flex-col gap-5">

        {/* Header */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={step === 1 ? onBack : () => setStep(1)}
            aria-label={t('Back', 'Kembali')}
            className="w-10 h-10 shrink-0 rounded-xl border border-slate-900/10 bg-white flex items-center justify-center text-slate-900 shadow-sm transition active:scale-95 motion-reduce:active:scale-100"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              {t('Partner Registration', 'Daftar Mitra')}
            </h1>
            <p className="text-sm font-medium text-slate-600">
              {checkEmail
                ? t('Confirm your email', 'Konfirmasi email Anda')
                : t(`Step ${step} of 2`, `Langkah ${step} dari 2`)}
            </p>
          </div>
        </div>

        {/* Illustrated hero band */}
        <div className="relative h-[150px] w-full overflow-hidden rounded-[1.75rem] shadow-[0_18px_44px_-26px_rgba(4,53,36,0.55)]">
          <PromoArtSignup />
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(100deg, rgba(4,32,24,.92) 0%, rgba(4,32,24,.68) 46%, rgba(4,32,24,.04) 82%)' }}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full max-w-[60%] flex-col justify-center gap-1.5 px-5">
            <span className="text-2xs font-black uppercase tracking-[.16em] text-white/70">
              {t('SurePath Partner', 'Mitra SurePath')}
            </span>
            <p className="text-[15px] font-black leading-tight text-white">
              {t('Your insurance business, in hand', 'Bisnis asuransi dalam genggaman')}
            </p>
            <p className="text-2xs font-medium leading-snug text-white/75">
              {t('Official OJK rates, transparent commission, instant payout.', 'Tarif resmi OJK, komisi transparan, pencairan cepat.')}
            </p>
          </div>
        </div>

        {/* Progress indicator */}
        {!checkEmail && (
          <div className="flex gap-2" aria-hidden="true">
            {[1, 2].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-all duration-500 motion-reduce:transition-none ${
                  s <= step ? 'bg-brand-500' : 'bg-slate-900/10'
                }`}
              />
            ))}
          </div>
        )}

        {step === 2 && !checkEmail && (
          <div className="sp-ob-step rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-2 text-2xs font-black uppercase tracking-wider text-brand-700">
              {t('What happens next', 'Langkah berikutnya')}
            </p>
            <div className="space-y-2 text-xs leading-relaxed text-slate-700">
              <p className="flex gap-2"><span className="font-black text-brand-700">1.</span>{t('Finish your registration details.', 'Selesaikan data pendaftaran.')}</p>
              <p className="flex gap-2"><span className="font-black text-brand-700">2.</span>{t('Confirm your email if prompted, then sign in.', 'Konfirmasi email jika diminta, lalu masuk.')}</p>
              <p className="flex gap-2"><span className="font-black text-brand-700">3.</span>{t('Review and accept the partner agreement; your agreement number will be saved to your account.', 'Baca dan setujui perjanjian mitra; nomor agreement akan disimpan ke akun Anda.')}</p>
              <p className="flex gap-2"><span className="font-black text-brand-700">4.</span>{t('Complete the app introduction and check your verification status in Profile.', 'Selesaikan pengenalan aplikasi dan cek status verifikasi di Profil.')}</p>
            </div>
          </div>
        )}

        {/* Card */}
        <div className="rounded-[2rem] border border-slate-900/5 bg-white p-7 shadow-[0_24px_70px_-30px_rgba(18,22,28,0.22)]">

          {/* ─── Email confirmation required ─── */}
          {checkEmail && (
            <div className="sp-ob-step space-y-4 text-center" key="ob-check-email">
              <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-100 text-slate-900">
                <ModuleIcon id="security" size={46} />
              </div>
              <p className="text-xl font-black text-slate-900">
                {t('Check Your Email', 'Cek Email Kamu')}
              </p>
              <p className="mx-auto mb-2 max-w-xs text-sm leading-relaxed text-neutral-600">
                {t('We sent a confirmation link and code to ', 'Kami kirim tautan dan kode konfirmasi ke ')}
                <span className="font-bold text-slate-900">{email}</span>
                {t('. Click the link, or enter the code below to activate your partner account.', '. Klik tautannya, atau masukkan kodenya di bawah untuk mengaktifkan akun mitra Anda.')}
              </p>
              {/* v2.22.0 — kode cadangan: email dibuka di perangkat lain.
                  Sesi baru ditangani onAuthStateChange di AuthGate (SIGNED_IN). */}
              <div className="text-left">
                <EmailCodeEntry
                  email={email.trim().toLowerCase()}
                  type="signup"
                  lang={lang}
                  onResend={handleResend}
                  onChangeEmail={() => { setCheckEmail(false); setStep(1); setError(null); }}
                />
              </div>
              <button
                type="button"
                onClick={onBack}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 text-xs font-bold text-neutral-600 transition hover:bg-neutral-50 motion-reduce:transition-none"
              >
                {t('Back to Login', 'Kembali ke Login')}
              </button>
            </div>
          )}

          {/* ─── STEP 1: Personal Info ─── */}
          {!checkEmail && step === 1 && (
            <form onSubmit={handleStep1} className="sp-ob-step space-y-4" key="ob-step-1">
              <div className="mb-6">
                <p className="mb-1 text-xl font-black text-slate-900">
                  {t('Personal Information', 'Informasi Pribadi')}
                </p>
                <p className="text-sm text-slate-600">
                  {t('Fill in your personal details to get started.', 'Isi data pribadi Anda untuk memulai.')}
                </p>
              </div>

              {/* Name */}
              <div className="relative">
                <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="text"
                  placeholder={t('Full Name*', 'Nama Lengkap*')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>

              {/* Email */}
              <div className="relative">
                <Globe size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="email"
                  placeholder={t('Email*', 'Email*')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </div>

              {/* Phone */}
              <div className="relative">
                <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="tel"
                  placeholder={t('Phone Number*', 'Nomor Telepon*')}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputClass}
                />
              </div>

              {/* Password */}
              <div className="relative">
                <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  placeholder={t('Password* (min 8, letters and numbers)', 'Kata Sandi* (min 8, huruf dan angka)')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass + ' pr-12'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? t('Hide password', 'Sembunyikan kata sandi') : t('Show password', 'Tampilkan kata sandi')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {/* Confirm Password */}
              <div className="relative">
                <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type={showConfirm ? 'text' : 'password'}
                  placeholder={t('Confirm Password*', 'Konfirmasi Kata Sandi*')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputClass + ' pr-12'}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  aria-label={showConfirm ? t('Hide password', 'Sembunyikan kata sandi') : t('Show password', 'Tampilkan kata sandi')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!canProceedStep1}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-bold text-white transition hover:bg-brand-800 active:scale-[.99] disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                {t('Next', 'Lanjut')} <ChevronRight size={16} />
              </button>
            </form>
          )}

          {/* ─── STEP 2: Professional Info ─── */}
          {!checkEmail && step === 2 && (
            <form onSubmit={handleSubmit} className="sp-ob-step space-y-4" key="ob-step-2">
              <div className="mb-6">
                <p className="mb-1 text-xl font-black text-slate-900">
                  {t('Professional Information', 'Informasi Profesional')}
                </p>
                <p className="text-sm text-slate-600">
                  {t('Optional details to complete your partner profile.', 'Detail opsional untuk melengkapi profil mitra Anda.')}
                </p>
              </div>

              {/* KTP */}
              <div className="relative">
                <CreditCard size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  maxLength={16}
                  placeholder={t('KTP Number (optional)', 'Nomor KTP (opsional)')}
                  value={ktp}
                  onChange={(e) => setKtp(e.target.value.replace(/\D/g, ''))}
                  className={inputClass}
                />
              </div>

              {/* Address */}
              <div className="relative">
                <MapPin size={18} className="absolute left-4 top-4 text-slate-400" />
                <textarea
                  rows={3}
                  placeholder={t('Address (optional)', 'Alamat (opsional)')}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full resize-none rounded-3xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm text-slate-900 placeholder:text-slate-500 transition focus:border-brand-500/60 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
              </div>

              {/* Terms agreement */}
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 flex-shrink-0 accent-brand-500"
                />
                <span className="text-xs font-medium leading-relaxed text-slate-600">
                  {t(
                    `I am at least ${MIN_ACCOUNT_AGE} years old, agree to the SurePath partner (Mitra) terms and Privacy Policy, and voluntarily consent that the data I provide will be forwarded to the relevant insurance company.`,
                    `Saya berusia minimal ${MIN_ACCOUNT_AGE} tahun, menyetujui syarat dan ketentuan Mitra serta Kebijakan Privasi SurePath, dan secara sukarela menyetujui bahwa data yang saya berikan diteruskan kepada perusahaan asuransi terkait.`,
                  )}
                </span>
              </label>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!canSubmit || loading}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-bold text-white transition hover:bg-brand-800 active:scale-[.99] disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                {loading ? (
                  <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <>
                    <ShieldCheck size={16} />
                    {t('Create Partner Account', 'Buat Akun Mitra')}
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-2xs font-bold uppercase tracking-widest text-slate-500">
          {t('Secured by SurePath Smart Security', 'Diamankan oleh SurePath Smart Security')}
        </p>
      </div>
    </div>
  );
};

export default AgentOnboarding;
