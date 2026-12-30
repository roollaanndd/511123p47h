// Pendaftaran mitra (v2.93.0 "Masuk dulu").
//
//   mulai   Google (langsung ke Beranda) atau email
//   email   email dan kata sandi, satu persetujuan
//   kode    8 angka dari email, diperiksa sendiri begitu lengkap
//
// Setelah itu mitra langsung di Beranda. Yang lain diminta saat dipakai:
// nama dan WhatsApp saat penawaran pertama dikirim, perjanjian dan NIK sebelum
// order pertama (components/agent/ready), PIN saat Dompet pertama dibuka, foto
// KTP dan alamat saat komisi pertama dicairkan (AgentKycSheet).
//
// Yang tidak berubah: kalimat persetujuan, akun dibuat lewat gateway, dan
// jawabannya selalu sama entah emailnya sudah terdaftar atau belum.
import React, { useEffect, useState } from 'react';
import { Language } from '../../types';
import { callPublicGateway } from '../../services/db';
import { isUntrustedEmail } from '../../supabase/functions/_shared/trust';
import { EMAIL_CODE_LENGTH } from '../../services/emailCode';
import { isPasswordAcceptable, passwordRules } from '../../services/passwordRecovery';
import { signupConsentFields, MIN_ACCOUNT_AGE } from '../../services/signupConsent';
import { CODE_REASON, noteSignup, reasonFrom } from '../../services/signupLog';
import EmailCodeEntry from '../shared/EmailCodeEntry';
import { heldSignup, holdSignup, releaseSignup } from './auth/partnerDevice';
import { InboxButton } from './auth/PartnerViews';
import { PartnerAlert, PartnerButton, PartnerField, PartnerPassword, PartnerRules, PartnerShell } from './auth/PartnerShell';

interface Props {
  /** Kembali ke halaman masuk, dengan email yang sudah diketik. */
  onBack: (email?: string) => void;
  lang: Language;
  /** Yang sudah diketik di formulir umum tidak ditanya lagi. */
  initial?: { email?: string; password?: string };
  /** Tombol Google resmi, hanya bila sudah diatur. */
  google?: React.ReactNode;
  /**
   * Akunnya sudah ada tetapi emailnya belum diverifikasi (ditemukan saat
   * masuk): langsung ke kode. `problem` terisi bila kode barunya gagal dikirim.
   */
  verify?: { email: string; problem?: string | null };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type FieldId = 'email' | 'password' | 'agreed';
type Step = 'mulai' | 'email' | 'kode';

const AgentOnboarding: React.FC<Props> = ({ onBack, lang, initial, google, verify }) => {
  const en = lang === Language.EN;
  const t = (e: string, id: string) => (en ? e : id);

  // HP yang menutup aplikasi selagi kodenya diambil: lanjut di layar kode.
  const [step, setStep] = useState<Step>(() => (verify || heldSignup() ? 'kode' : google && !initial?.email ? 'mulai' : 'email'));
  const [email, setEmail] = useState(() => verify?.email ?? heldSignup() ?? initial?.email ?? '');
  const [password, setPassword] = useState(initial?.password ?? '');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [left, setLeft] = useState<Partial<Record<FieldId, true>>>({});

  // Log pendaftaran: sampai langkah mana, tanpa email atau kata sandinya.
  useEffect(() => { if (step === 'email') noteSignup('choose', { way: 'email' }); }, [step]);

  const address = email.trim().toLowerCase();
  const rules = passwordRules(password);
  const problems: Record<FieldId, string | null> = {
    email: !EMAIL.test(address) ? t('Check the email address, for example nama@email.com.', 'Periksa alamat emailnya, misalnya nama@email.com.')
      : isUntrustedEmail(address) ? t('Use a real email address. That domain cannot receive email.', 'Gunakan alamat email sungguhan. Domain itu tidak bisa menerima email.')
      : null,
    password: isPasswordAcceptable(password) ? null : t('Use at least 8 characters with letters and numbers.', 'Gunakan minimal 8 karakter dengan huruf dan angka.'),
    agreed: agreed ? null : t('Tick this box to continue.', 'Centang kotak ini untuk melanjutkan.'),
  };
  /** Pesan baru muncul setelah kolomnya ditinggalkan atau tombolnya ditekan. */
  const shown = (id: FieldId) => (tried || left[id] ? problems[id] : null);
  const leave = (id: FieldId, value: string) => () => { if (value) setLeft(prev => ({ ...prev, [id]: true })); };

  const resend = async (): Promise<string | null> => {
    const { error: e } = await callPublicGateway('resend_signup_verification', { email: address, role: 'AGENT' })
      .catch(() => ({ error: t('Could not resend. Check your connection.', 'Gagal mengirim ulang. Cek koneksi Anda.') }));
    return e ?? null;
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setTried(true);
    setError(null);
    if (Object.values(problems).some(Boolean)) {
      // Bawa mitra ke kolom pertama yang perlu dibetulkan.
      const form = e.currentTarget;
      window.requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setLoading(true);
    // Akun dibuat gateway dan emailnya dikirim lewat Resend (v2.18.6). Profil
    // Mitra dibuat saat pertama masuk (services/signInProfile.ts). Kode rujukan
    // dari tautan ?ref= ikut, jadi jaringannya tetap tersambung.
    const refCode = localStorage.getItem('SUREPATH_REF') || undefined;
    const { error: regErr } = await callPublicGateway('register_with_email', {
      email: address,
      password,
      data: { role: 'AGENT', referral_code: refCode, ...signupConsentFields() },
    }).catch(() => ({ error: t('Could not reach the server. Check your connection.', 'Server tidak terjangkau. Cek koneksi Anda.') }));
    setLoading(false);
    if (regErr) { noteSignup('refused', { way: 'email', reason: reasonFrom(regErr) }); setError(regErr); return; }
    noteSignup('code', { way: 'email' });
    holdSignup(address);
    setStep('kode');
  };

  const toLogin = (
    <p>{t('Already have an account?', 'Sudah punya akun?')} <button type="button" className="pa__link" onClick={() => { releaseSignup(); onBack(address); }}>{t('Sign in', 'Masuk')}</button></p>
  );
  const docs = (
    <p className="pa__docs">
      <a className="pa__link" href="/terms" target="_blank" rel="noopener noreferrer">{t('Terms', 'Syarat & Ketentuan')}</a>
      <a className="pa__link" href="/privacy" target="_blank" rel="noopener noreferrer">{t('Privacy Policy', 'Kebijakan Privasi')}</a>
    </p>
  );

  if (step === 'kode') {
    const to = <strong>{address}</strong>;
    return (
      <PartnerShell
        screen="daftar-kode" compact
        title={verify ? t('Just verify your email', 'Tinggal verifikasi email') : t('Check your email first', 'Cek email Anda dulu')}
        lead={verify
          ? verify.problem
            ? <>{t('Your account already exists. Enter the latest code we sent to ', 'Akun Anda sudah ada. Masukkan kode terakhir yang kami kirim ke ')}{to}.</>
            : <>{t('Your account already exists. Enter the code we just sent to ', 'Akun Anda sudah ada. Masukkan kode yang baru kami kirim ke ')}{to}.</>
          : <>{t(`Enter the ${EMAIL_CODE_LENGTH} digits we sent to `, `Masukkan ${EMAIL_CODE_LENGTH} angka yang kami kirim ke `)}{to}. {t('Then you are in.', 'Setelah itu Anda langsung masuk.')}</>}
      >
        {verify?.problem && <PartnerAlert>{verify.problem}</PartnerAlert>}
        <EmailCodeEntry
          look="paper" email={address} type="signup" lang={lang} onResend={resend}
          onChangeEmail={() => { releaseSignup(); setTried(false); setLeft({}); setStep('email'); }}
          onVerified={() => noteSignup('verified', { way: 'email' })}
          onRefused={(kind) => noteSignup('refused', { way: 'email', reason: CODE_REASON[kind] })}
        />
        <img className="pa__art" src="/art/kertas/penawaran-840.webp" alt="" width={840} height={600} decoding="async" draggable={false} />
        <InboxButton email={address} t={t} />
        {/* Email yang sudah punya akun menerima tautan masuk, bukan kode daftar. */}
        <div className="pa__foot">{toLogin}</div>
      </PartnerShell>
    );
  }

  if (step === 'mulai') {
    return (
      <PartnerShell
        screen="daftar-mulai" title={t('Start selling', 'Mulai jualan')}
        lead={t('Get in first. The rest you fill in later, when you need it.', 'Masuk dulu. Data lain diisi nanti, saat Anda butuh.')}
      >
        {google}
        <div className="pa__form"><PartnerButton onClick={() => setStep('email')}>{t('Continue with email', 'Lanjut dengan email')}</PartnerButton></div>
        <div className="pa__foot">{toLogin}</div>
      </PartnerShell>
    );
  }

  return (
    <PartnerShell
      screen="daftar-email" compact
      onBack={() => (google ? setStep('mulai') : onBack(address))}
      backLabel={google ? t('Back', 'Kembali') : t('Back to sign in', 'Kembali ke halaman masuk')}
      title={t('Sign up with email', 'Daftar dengan email')} lead={t('Just an email and a password.', 'Cukup email dan kata sandi.')}
    >
      <form className="pa__form" onSubmit={submit} noValidate>
        <PartnerField
          label="Email" type="email" name="username" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" placeholder="nama@email.com"
          required value={email} onChange={e => setEmail(e.target.value)} onBlur={leave('email', email)} bad={!!shown('email')} hint={shown('email')}
        />
        <PartnerPassword
          en={en} label={t('Password', 'Kata sandi')} name="new-password" autoComplete="new-password" enterKeyHint="done"
          required value={password} onChange={e => setPassword(e.target.value)} bad={tried && !!problems.password}
          hint={<PartnerRules en={en} items={[[rules.length, t('8 characters', '8 karakter')], [rules.letter && rules.number, t('Letters and numbers', 'Huruf dan angka')]]} />}
        />
        <p className="pa__tip">
          {t('We send a code to this email. ', 'Kami kirim kode ke email ini. ')}
          <strong>{t('Your email has to be verified before you can sign in.', 'Email harus diverifikasi dulu sebelum bisa masuk.')}</strong>
        </p>
        <div>
          <label className="pa__check">
            <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} aria-invalid={(tried && !agreed) || undefined} />
            <span>
              {t(
                `I am at least ${MIN_ACCOUNT_AGE} years old, agree to the SurePath partner (Mitra) terms and Privacy Policy. My personal data is not shared with insurance companies; insurers only receive my agent code.`,
                `Saya berusia minimal ${MIN_ACCOUNT_AGE} tahun, menyetujui syarat dan ketentuan Mitra serta Kebijakan Privasi SurePath. Data pribadi saya tidak dibagikan ke perusahaan asuransi; asuransi hanya menerima kode agen saya.`,
              )}
            </span>
          </label>
          {docs}
        </div>
        {tried && !agreed && <PartnerAlert>{problems.agreed}</PartnerAlert>}
        {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
        <PartnerButton type="submit" busy={loading} busyLabel={t('Sending the code…', 'Sedang mengirim kode…')}>{t('Send the code', 'Kirim kode')}</PartnerButton>
      </form>
      {!google && <div className="pa__foot">{toLogin}</div>}
    </PartnerShell>
  );
};

export default AgentOnboarding;
