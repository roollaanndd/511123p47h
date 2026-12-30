// Layar masuk mitra (v2.81.0): masuk, akun yang diingat, lupa kata sandi, cek
// email, dan kata sandi baru. Semua nilai dan tindakan datang dari AuthGate;
// berkas ini tidak memanggil server.
import React from 'react';
import EmailCodeEntry from '../../shared/EmailCodeEntry';
import { Language } from '../../../types';
import { isPasswordAcceptable, passwordRules } from '../../../services/passwordRecovery';
import type { EmailCodeType } from '../../../services/emailCode';
import { inboxLink, maskEmail, type PartnerAccount } from './partnerDevice';
import { PartnerAlert, PartnerButton, PartnerField, PartnerPassword, PartnerRules, PartnerShell } from './PartnerShell';

type T = (en: string, id: string) => string;
interface Base { lang: Language; t: T; loading: boolean; error: string | null }
/** Lampu mobil di foto ikut bercerita: menunggu, ditolak, atau diam. */
const lampOf = ({ loading, error }: Pick<Base, 'loading' | 'error'>) => (loading ? 'busy' : error ? 'bad' : 'idle');

export const PartnerLogin: React.FC<Base & {
  email: string;
  password: string;
  account: PartnerAccount | null;
  /** Kata sandinya baru saja ditolak: tawarkan cara masuk yang lain. */
  rejected?: boolean;
  onEmail: (v: string) => void;
  onPassword: (v: string) => void;
  onSwitch: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onForgot: () => void;
  onEmailCode: () => void;
  onRegister: () => void;
  /** Tombol Google resmi, hanya bila sudah diatur. */
  google?: React.ReactNode;
  /** Portal perusahaan hanya ada di web. */
  corporate: boolean;
}> = ({ lang, t, loading, error, email, password, account, rejected, onEmail, onPassword, onSwitch, onSubmit, onForgot, onEmailCode, onRegister, google, corporate }) => {
  const en = lang === Language.EN;
  const hello = account?.name ? t(`Hello again, ${account.name}`, `Halo lagi, ${account.name}`) : t('Hello again', 'Halo lagi');
  const card = account && (
    <div className="pa__account">
      <span className="pa__initial" aria-hidden="true">{(account.name || account.email)[0].toUpperCase()}</span>
      <p><strong>{account.name || t('Your account', 'Akun Anda')}</strong><span>{maskEmail(account.email)}</span></p>
      {account.via !== 'google' && <button type="button" className="pa__link" onClick={onSwitch}>{t('Switch account', 'Ganti akun')}</button>}
    </div>
  );

  // Akun Google tidak punya kata sandi di sini, jadi kolomnya tidak ditampilkan.
  // Di aplikasi toko tombol Google tidak tersedia; kode email menggantikannya.
  if (account?.via === 'google') {
    return (
      <PartnerShell screen="kembali-google" lamp={lampOf({ loading, error })} title={hello} lead={t('Your account signs in with Google, so there is no password.', 'Akun Anda masuk lewat Google, jadi tidak perlu kata sandi.')}>
        <div className="pa__form">
          {card}
          {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
          {!google && <PartnerButton onClick={onEmailCode} busy={loading} busyLabel={t('Sending the code…', 'Sedang mengirim kode…')}>{t('Send a code to my email', 'Kirim kode ke email')}</PartnerButton>}
        </div>
        {google}
        <div className="pa__foot">
          {google && <p><button type="button" className="pa__link" onClick={onEmailCode} disabled={loading}>{t('Just send a code to my email', 'Kirim kode ke email saja')}</button></p>}
          <p><button type="button" className="pa__link" onClick={onSwitch}>{t('Use another account', 'Pakai akun lain')}</button></p>
        </div>
      </PartnerShell>
    );
  }

  const codeButton = (
    <PartnerButton second onClick={onEmailCode} disabled={loading}>
      {account || rejected ? t('Send a code to my email', 'Kirim kode ke email') : t('Sign in with an email code', 'Masuk dengan kode email')}
    </PartnerButton>
  );
  return (
    <PartnerShell
      screen={account ? 'kembali' : 'masuk'} lamp={lampOf({ loading, error })}
      title={account ? hello : t('Sign in', 'Masuk')}
      lead={account ? t('Just your password, then back to selling.', 'Tinggal kata sandi, lalu lanjut jualan.') : t('Good to see you again. Your clients are waiting.', 'Senang bertemu lagi. Klien Anda menunggu.')}
    >
      <form className="pa__form" onSubmit={onSubmit}>
        {account ? (
          <>
            {/* Pengelola kata sandi di HP mengisi sandi untuk akun yang benar. */}
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            {card}
          </>
        ) : (
          <PartnerField
            label="Email" aria-label={t('Email address', 'Alamat email')} type="email" name="username" autoComplete="username"
            inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next"
            required placeholder="nama@email.com" value={email} onChange={e => onEmail(e.target.value)}
          />
        )}
        <PartnerPassword
          en={en} label={t('Password', 'Kata sandi')} name="password" autoComplete="current-password" enterKeyHint="go"
          required value={password} onChange={e => onPassword(e.target.value)}
        />
        <p className="pa__right"><button type="button" className="pa__link" onClick={onForgot}>{t('Forgot password?', 'Lupa kata sandi?')}</button></p>
        {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
        <PartnerButton type="submit" busy={loading} busyLabel={t('Signing in…', 'Sedang masuk…')}>{t('Sign in', 'Masuk')}</PartnerButton>
        {!rejected && codeButton}
      </form>
      {rejected ? (
        <section className="pa__help" aria-labelledby="pa-help-title">
          <h2 id="pa-help-title">{t('Did you sign up with Google?', 'Dulu daftar lewat Google?')}</h2>
          <p>{google
            ? t('Google accounts have no password here. Pick one:', 'Akun Google tidak punya kata sandi di sini. Pilih salah satu:')
            : t('Google accounts have no password here. Sign in with a code instead:', 'Akun Google tidak punya kata sandi di sini. Masuk dengan kode saja:')}</p>
          {google}
          {codeButton}
        </section>
      ) : google}
      <div className="pa__foot">
        {!account && (
          <p>{t('No account yet?', 'Belum punya akun?')} <button type="button" className="pa__link" onClick={onRegister}>{t('Become a partner', 'Daftar jadi mitra')}</button></p>
        )}
        {corporate && <p>{t('For a company?', 'Untuk perusahaan?')} <a className="pa__link" href="/b2bapps">{t('Corporate Portal', 'Portal Korporat')}</a></p>}
      </div>
    </PartnerShell>
  );
};

export const PartnerForgot: React.FC<Base & {
  email: string; onEmail: (v: string) => void; onSubmit: (e: React.FormEvent) => void; onBack: () => void;
}> = ({ t, loading, error, email, onEmail, onSubmit, onBack }) => (
  <PartnerShell
    screen="lupa" lamp={lampOf({ loading, error })} onBack={onBack} backLabel={t('Back to sign in', 'Kembali ke halaman masuk')}
    title={t('Reset your password', 'Atur ulang kata sandi')}
    lead={t('Enter your account email. We send a link and a code to it.', 'Isi email akun Anda. Kami kirim tautan dan kodenya ke sana.')}
  >
    <form className="pa__form" onSubmit={onSubmit}>
      <PartnerField
        label="Email" aria-label={t('Email address', 'Alamat email')} type="email" name="username" autoComplete="username"
        inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send"
        required placeholder="nama@email.com" value={email} onChange={e => onEmail(e.target.value)}
      />
      {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
      <PartnerButton type="submit" busy={loading} busyLabel={t('Sending…', 'Sedang mengirim…')}>{t('Send the email', 'Kirim email')}</PartnerButton>
    </form>
  </PartnerShell>
);

/** Tombol ke kotak masuk, hanya untuk layanan email yang dikenal. */
export const InboxButton: React.FC<{ email: string; t: T }> = ({ email, t }) => {
  const inbox = inboxLink(email);
  if (!inbox) return null;
  return <a className="pa__btn" href={inbox.href} target="_blank" rel="noopener noreferrer">{t(`Open ${inbox.name}`, `Buka ${inbox.name}`)}</a>;
};

export const PartnerEmailSent: React.FC<Pick<Base, 'lang' | 't'> & {
  kind: 'login' | 'recovery';
  email: string;
  onResend: () => Promise<string | null>;
  onChangeEmail: () => void;
  onVerified?: () => void;
  onRefused?: React.ComponentProps<typeof EmailCodeEntry>['onRefused'];
  onBack: () => void;
}> = ({ lang, t, kind, email, onResend, onChangeEmail, onVerified, onRefused, onBack }) => {
  const type: EmailCodeType = kind === 'recovery' ? 'recovery' : 'magiclink';
  const to = <strong>{email}</strong>;
  return (
    <PartnerShell
      screen={`kode-${kind}`} onBack={onBack} backLabel={t('Back to sign in', 'Kembali ke halaman masuk')}
      title={t('Check your email', 'Cek email Anda')}
      lead={kind === 'recovery'
        ? <>{t('If this address is registered, a reset link and code are on their way to ', 'Kalau email ini terdaftar, tautan dan kode atur ulang sedang menuju ')}{to}.</>
        : <>{t('A sign-in link and code are on their way to ', 'Tautan dan kode masuk sedang menuju ')}{to}. {t('Valid for 60 minutes.', 'Berlaku 60 menit.')}</>}
    >
      <EmailCodeEntry look="paper" email={email} type={type} lang={lang} onResend={onResend} onChangeEmail={onChangeEmail} onVerified={onVerified} onRefused={onRefused} />
      <InboxButton email={email} t={t} />
    </PartnerShell>
  );
};

export const PartnerReset: React.FC<Base & {
  account: string | null;
  saved: boolean;
  password: string;
  confirm: string;
  onPassword: (v: string) => void;
  onConfirm: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}> = ({ lang, t, loading, error, account, saved, password, confirm, onPassword, onConfirm, onSubmit }) => {
  const en = lang === Language.EN;
  const rules = passwordRules(password);
  if (saved) {
    return (
      <PartnerShell screen="sandi-tersimpan" title={t('Password saved', 'Kata sandi tersimpan')} lead={t('Other devices were signed out. Opening your app…', 'Perangkat lain sudah dikeluarkan dari akun ini. Aplikasi sedang dibuka…')}>
        <p role="status" className="pa__wait"><span className="pa__spin" aria-hidden="true" />{t('One moment', 'Sebentar')}</p>
      </PartnerShell>
    );
  }
  return (
    <PartnerShell
      screen="sandi-baru" lamp={lampOf({ loading, error })} title={t('Create a new password', 'Buat kata sandi baru')}
      lead={account ? <>{t('For account ', 'Untuk akun ')}<strong>{account}</strong></> : undefined}
    >
      <form className="pa__form" onSubmit={onSubmit} noValidate>
        {account && <input type="email" name="username" autoComplete="username" value={account} readOnly hidden />}
        <PartnerPassword
          en={en} label={t('New password', 'Kata sandi baru')} autoComplete="new-password" required value={password} onChange={e => onPassword(e.target.value)}
          hint={<PartnerRules en={en} items={[[rules.length, t('8 characters', '8 karakter')], [rules.letter && rules.number, t('Letters and numbers', 'Huruf dan angka')]]} />}
        />
        <PartnerPassword
          en={en} label={t('Repeat new password', 'Ulangi kata sandi baru')} autoComplete="new-password" required value={confirm} onChange={e => onConfirm(e.target.value)}
          hint={<PartnerRules en={en} items={[[confirm.length > 0 && confirm === password, t('Both passwords match', 'Kedua kata sandi sama')]]} />}
        />
        {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
        <PartnerButton type="submit" busy={loading} busyLabel={t('Saving…', 'Sedang menyimpan…')} disabled={!isPasswordAcceptable(password) || password !== confirm}>
          {t('Save password', 'Simpan kata sandi')}
        </PartnerButton>
      </form>
    </PartnerShell>
  );
};
