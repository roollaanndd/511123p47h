// Pendaftaran mitra, langkah 1 dan 2 dari 3 (v2.81.0).
//
//   1  Akun        nama sesuai KTP, WhatsApp, email, kata sandi satu kali ketik
//   2  Kode        8 angka dari email, diperiksa sendiri begitu lengkap
//   3  Perjanjian  AgentSignupAgreement, setelah akunnya aktif (App.tsx)
//
// Yang dulu ditanya dua kali tidak ada lagi: konfirmasi kata sandi diganti
// tombol lihat dan tanda syarat; nomor KTP cukup sekali di perjanjian; alamat
// diminta saat pencairan komisi pertama (AgentKycSheet). Yang tidak berubah:
// kalimat persetujuan, akun dibuat lewat gateway, dan jawabannya selalu sama
// entah emailnya sudah terdaftar atau belum.
import React, { useState } from 'react';
import { Language } from '../../types';
import { callPublicGateway } from '../../services/db';
import { isUntrustedEmail } from '../../supabase/functions/_shared/trust';
import { isPasswordAcceptable, passwordRules } from '../../services/passwordRecovery';
import { signupConsentFields, MIN_ACCOUNT_AGE } from '../../services/signupConsent';
import EmailCodeEntry from '../shared/EmailCodeEntry';
import { heldSignup, holdSignup, partnerPhone, releaseSignup } from './auth/partnerDevice';
import { InboxButton } from './auth/PartnerViews';
import { PartnerAlert, PartnerButton, PartnerField, PartnerPassword, PartnerRules, PartnerShell } from './auth/PartnerShell';

interface Props {
  /** Kembali ke halaman masuk, dengan email yang sudah diketik. */
  onBack: (email?: string) => void;
  lang: Language;
  /** Yang sudah diketik di formulir umum tidak ditanya lagi. */
  initial?: { name?: string; email?: string; password?: string };
  /** Tombol Google resmi, hanya bila sudah diatur. */
  google?: React.ReactNode;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type FieldId = 'name' | 'phone' | 'email' | 'password' | 'agreed';

const AgentOnboarding: React.FC<Props> = ({ onBack, lang, initial, google }) => {
  const en = lang === Language.EN;
  const t = (e: string, id: string) => (en ? e : id);

  // HP yang menutup aplikasi selagi kodenya diambil: lanjut di langkah 2.
  const [step, setStep] = useState<1 | 2>(() => (heldSignup() ? 2 : 1));
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(() => heldSignup() ?? initial?.email ?? '');
  const [password, setPassword] = useState(initial?.password ?? '');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [left, setLeft] = useState<Partial<Record<FieldId, true>>>({});

  const address = email.trim().toLowerCase();
  const rules = passwordRules(password);
  const problems: Record<FieldId, string | null> = {
    name: name.trim().length >= 3 ? null : t('Write your full name as on your KTP.', 'Tulis nama lengkap sesuai KTP.'),
    phone: partnerPhone(phone) ? null : t('Use an Indonesian mobile number, for example 0812 3456 7890.', 'Pakai nomor HP Indonesia, misalnya 0812 3456 7890.'),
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
    // Akun dibuat gateway dan emailnya dikirim lewat Resend (v2.18.6). Data
    // profil ikut di metadata akun; profil Mitra dibuat saat pertama masuk.
    // Kode rujukan dari tautan ?ref= ikut, jadi jaringannya tetap tersambung.
    const refCode = localStorage.getItem('SUREPATH_REF') || undefined;
    const { error: regErr } = await callPublicGateway('register_with_email', {
      email: address,
      password,
      data: {
        name: name.trim(),
        phone: partnerPhone(phone),
        role: 'AGENT',
        referral_code: refCode,
        ...signupConsentFields(),
      },
    }).catch(() => ({ error: t('Could not reach the server. Check your connection.', 'Server tidak terjangkau. Cek koneksi Anda.') }));
    setLoading(false);
    if (regErr) { setError(regErr); return; }
    holdSignup(address);
    setStep(2);
    window.scrollTo?.({ top: 0 });
  };

  if (step === 2) {
    const toLogin = () => { releaseSignup(); onBack(address); };
    return (
      <PartnerShell
        screen="daftar-2" compact step={2} stepLabel={t('Step 2 of 3', 'Langkah 2 dari 3')}
        title={t('Enter the code from your email', 'Masukkan kode dari email')}
        lead={<>{t('Step 2 of 3. Sent to ', 'Langkah 2 dari 3. Dikirim ke ')}<strong>{address}</strong>.</>}
      >
        <EmailCodeEntry
          look="paper" email={address} type="signup" lang={lang} onResend={resend}
          onChangeEmail={() => { releaseSignup(); setTried(false); setLeft({}); setStep(1); }}
        />
        <img className="pa__art" src="/art/kertas/penawaran-840.webp" alt="" width={840} height={600} decoding="async" draggable={false} />
        <InboxButton email={address} t={t} />
        <div className="pa__foot">
          {/* Email yang sudah punya akun menerima tautan masuk, bukan kode daftar. */}
          <p>{t('Already have an account?', 'Sudah punya akun?')} <button type="button" className="pa__link" onClick={toLogin}>{t('Sign in', 'Masuk')}</button></p>
        </div>
      </PartnerShell>
    );
  }

  return (
    <PartnerShell
      screen="daftar-1" compact step={1} stepLabel={t('Step 1 of 3', 'Langkah 1 dari 3')}
      onBack={() => onBack(address)} backLabel={t('Back to sign in', 'Kembali ke halaman masuk')}
      title={t('Create your partner account', 'Buat akun mitra')} lead={t('Step 1 of 3, about a minute.', 'Langkah 1 dari 3, sekitar satu menit.')}
    >
      <form className="pa__form" onSubmit={submit} noValidate>
        <PartnerField
          label={t('Full name as on your KTP', 'Nama lengkap sesuai KTP')} name="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next"
          required value={name} onChange={e => setName(e.target.value)} onBlur={leave('name', name)} bad={!!shown('name')} hint={shown('name')}
        />
        <PartnerField
          label={t('WhatsApp number', 'Nomor WhatsApp')} type="tel" name="tel" autoComplete="tel" inputMode="tel" enterKeyHint="next" placeholder="0812 3456 7890"
          required value={phone} onChange={e => setPhone(e.target.value)} onBlur={leave('phone', phone)} bad={!!shown('phone')} hint={shown('phone')}
        />
        <PartnerField
          label="Email" type="email" name="username" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" placeholder="nama@email.com"
          required value={email} onChange={e => setEmail(e.target.value)} onBlur={leave('email', email)} bad={!!shown('email')} hint={shown('email')}
        />
        <PartnerPassword
          en={en} label={t('Password', 'Kata sandi')} name="new-password" autoComplete="new-password" enterKeyHint="done"
          required value={password} onChange={e => setPassword(e.target.value)} bad={tried && !!problems.password}
          hint={<PartnerRules en={en} items={[[rules.length, t('8 characters', '8 karakter')], [rules.letter && rules.number, t('Letters and numbers', 'Huruf dan angka')]]} />}
        />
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
          <p className="pa__docs">
            <a className="pa__link" href="/terms" target="_blank" rel="noopener noreferrer">{t('Terms', 'Syarat & Ketentuan')}</a>
            <a className="pa__link" href="/privacy" target="_blank" rel="noopener noreferrer">{t('Privacy Policy', 'Kebijakan Privasi')}</a>
          </p>
        </div>
        {tried && !agreed && <PartnerAlert>{problems.agreed}</PartnerAlert>}
        {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
        <PartnerButton type="submit" busy={loading} busyLabel={t('Creating your account…', 'Sedang membuat akun…')}>{t('Continue', 'Lanjut')}</PartnerButton>
      </form>
      {google}
    </PartnerShell>
  );
};

export default AgentOnboarding;
