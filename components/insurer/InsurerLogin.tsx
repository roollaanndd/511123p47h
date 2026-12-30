// InsurerLogin.tsx — pintu masuk /insurerapp (v2.10.2).
//
// Cara utama: email kantor yang terdaftar di SurePath (pic_email/admin_email
// insurer) → kode 6 digit dikirim ke email itu → masuk. Tidak perlu token.
// Token undangan lama tetap jalan: lewat link ?token=… (otomatis) atau opsi
// "Punya link undangan?" di bawah form.
//
// Sesi yang diterbitkan sama dengan token undangan (7 hari, diperpanjang tiap
// login) dan disimpan di sessionStorage seperti sebelumnya.
//
// v2.18.6: akun Admin Perusahaan Asuransi yang dibuat di Admin CMS dan
// ditautkan ke insurer juga bisa memakai email-nya di sini. Ada juga jalan
// "Minta akses" untuk tim asuransi yang emailnya belum terdaftar, supaya
// mereka tidak berhenti di layar "cek email" tanpa pernah menerima kode.
//
// v2.105.0: berkas pengajuan di atas meja kayu, dan formulirnya selembar kertas
// di sampingnya (DeskArt.tsx, portal-masuk.css). Cara masuknya tidak berubah.
import React, { useEffect, useRef, useState } from 'react';
import { submitContactLead } from '../../services/website';
import { getInsurerDashboard, requestInsurerLoginCode, verifyInsurerLoginCode } from '../../services/insurerService';
import CodeDigits, { CodeDigitsHandle } from '../shared/CodeDigits';
import { PortalStage, PortalTop, type SceneMood } from '../shared/masuk/PortalStage';
import { EMAIL_INPUT, PortalButton, PortalError, PortalField } from '../shared/masuk/fields';
import DeskArt from '../shared/masuk/DeskArt';

interface InsurerLoginProps {
  initialToken?: string;
  /** Email akun Admin Asuransi yang sudah masuk, supaya tidak diketik ulang. */
  initialEmail?: string;
  /** Penjelasan kenapa pengguna dibawa ke sini. */
  notice?: string;
  onLoginSuccess: (token: string) => void;
  onBack?: () => void;
}

type Step = 'email' | 'code' | 'token' | 'access' | 'access_sent';
const RESEND_COOLDOWN_S = 45;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function friendlyTokenError(msg: string): string {
  if (/Invalid token|not found/i.test(msg)) return 'Link tidak valid. Minta link baru atau masuk dengan email.';
  if (/Token expired/i.test(msg)) return 'Link sudah kedaluwarsa. Masuk dengan email terdaftar.';
  return msg || 'Gagal masuk. Coba lagi.';
}

const InsurerLogin: React.FC<InsurerLoginProps> = ({ initialToken, initialEmail, notice, onLoginSuccess, onBack }) => {
  const [step, setStep] = useState<Step>(initialToken ? 'token' : 'email');
  // Email sengaja tidak disimpan di browser (perangkat kantor bisa dipakai bersama).
  const [email, setEmail] = useState(initialEmail ?? '');
  const [code, setCode] = useState('');
  const [token, setToken] = useState(initialToken ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<CodeDigitsHandle>(null);
  const [codeErrorKey, setCodeErrorKey] = useState(0);
  // Formulir "Minta akses" (v2.18.6).
  const [access, setAccess] = useState({ company: '', name: '', phone: '' });

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);

  const finish = async (sessionToken: string) => {
    const dashboard = await getInsurerDashboard(sessionToken);
    sessionStorage.setItem('SUREPATH_INSURER_TOKEN', sessionToken);
    sessionStorage.setItem('SUREPATH_INSURER_NAME', dashboard.insurer?.name ?? 'Insurer');
    onLoginSuccess(sessionToken);
  };

  const loginWithToken = async (value?: string) => {
    const t = (value ?? token).trim();
    if (!t) { setError('Tempel link atau token dari email undangan.'); return; }
    // Terima link utuh "…/insurerapp?token=…" maupun token saja.
    const fromLink = /[?&]token=([0-9a-f-]{36})/i.exec(t)?.[1];
    setLoading(true); setError(null);
    try { await finish(fromLink ?? t); }
    catch (e) { setError(friendlyTokenError((e as Error)?.message ?? '')); }
    finally { setLoading(false); }
  };

  // Link ?token=… → masuk otomatis.
  useEffect(() => {
    if (initialToken) void loginWithToken(initialToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  const sendCode = async () => {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) { setError('Masukkan email kantor yang valid.'); return; }
    setLoading(true); setError(null);
    try {
      await requestInsurerLoginCode(e);
      setEmail(e);
      setCode('');
      setStep('code');
      setCooldown(RESEND_COOLDOWN_S);
    } catch (err) {
      setError((err as Error)?.message || 'Kode belum terkirim. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (value = code) => {
    const c = value.replace(/\D/g, '');
    if (c.length !== 6) { setError('Masukkan 6 digit kode dari email.'); return; }
    setLoading(true); setError(null);
    try {
      const { token: sessionToken } = await verifyInsurerLoginCode(email, c);
      setAccepted(true);
      await finish(sessionToken);
    } catch (err) {
      setAccepted(false);
      setError((err as Error)?.message || 'Kode salah atau sudah kedaluwarsa.');
      setCodeErrorKey(k => k + 1);
      window.setTimeout(() => { setCode(''); codeRef.current?.focus(); }, 380);
    } finally {
      setLoading(false);
    }
  };

  const requestAccess = async () => {
    const e = email.trim().toLowerCase();
    if (!access.company.trim()) { setError('Isi nama perusahaan asuransi.'); return; }
    if (!access.name.trim()) { setError('Isi nama Anda.'); return; }
    if (!EMAIL_RE.test(e)) { setError('Masukkan email kantor yang valid.'); return; }
    setLoading(true); setError(null);
    const err = await submitContactLead({
      name: access.name.trim(),
      email: e,
      phone: access.phone.trim(),
      message: `Permintaan akses Insurer App untuk ${access.company.trim()}. Mohon daftarkan email ${e} sebagai email login perusahaan ini.`,
      source_path: '/insurerapp',
    });
    setLoading(false);
    if (err) { setError(err); return; }
    setStep('access_sent');
  };

  const go = (next: Step) => { setStep(next); setError(null); };
  const goEmail = () => go('email');

  const title = step === 'code' ? 'Cek email Anda'
    : step === 'token' ? 'Masuk dengan link'
    : step === 'access' ? 'Minta akses'
    : step === 'access_sent' ? 'Permintaan terkirim'
    : 'Insurer Portal';
  const mood: SceneMood = accepted ? 'done' : loading ? 'busy' : error ? 'bad' : 'idle';

  return (
    <PortalStage scene="meja" mood={mood} art={<DeskArt mood={mood} />}>
      <PortalTop name="SurePath Asuransi" onBack={step === 'email' ? onBack : goEmail} />

      <main className="pm__paper">
        <div key={step} className="pm__sheet">
          <h1 className="pm__title">{title}</h1>
          {/* Di HP kolom keputusannya tertutup formulir, jadi capnya turun di sini. */}
          {accepted && <span className="pm__stamp" aria-hidden="true">DISETUJUI</span>}
          {notice && step === 'email' && <p role="status" className="pm-notice">{notice}</p>}
          {error && <PortalError>{error}</PortalError>}

          {step === 'email' && (
            <form onSubmit={e => { e.preventDefault(); void sendCode(); }} className="pm__form" noValidate>
              <p className="pm__text">Kami kirim kode 6 angka ke email yang terdaftar di SurePath. Tidak perlu kata sandi.</p>
              <PortalField
                id="insurer-email" label="Email kantor" {...EMAIL_INPUT} autoComplete="email" autoFocus
                value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@asuransi.co.id" disabled={loading}
              />
              <PortalButton busy={loading} busyLabel="Mengirim…" disabled={loading || !email.trim()}>Kirim kode</PortalButton>
              <div className="pm__links">
                <button type="button" className="pm-link" onClick={() => go('token')}>Punya link undangan?</button>
                <button type="button" className="pm-link" onClick={() => go('access')}>Belum punya akses?</button>
              </div>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={e => { e.preventDefault(); void verifyCode(); }} className="pm__form" noValidate>
              <p className="pm__text">Kode 6 digit dikirim ke <strong>{email}</strong> bila email ini terdaftar.</p>
              <CodeDigits
                ref={codeRef}
                id="insurer-code"
                label="Kode 6 digit"
                value={code}
                onChange={v => {
                  setCode(v);
                  if (error && v.length > 0) setError(null);
                  if (v.length === 6 && !loading) void verifyCode(v);
                }}
                length={6}
                invalid={!!error}
                errorKey={codeErrorKey}
                disabled={loading}
                checking={loading && code.length === 6}
                success={accepted}
                oneTimeCode
                tone="login"
              />
              <PortalButton busy={loading} busyLabel={accepted ? 'Membuka portal…' : 'Memeriksa…'} disabled={loading || code.length !== 6}>Masuk</PortalButton>
              <div className="pm__links">
                <button type="button" className="pm-link" onClick={goEmail}>Ganti email</button>
                <button type="button" className="pm-link" onClick={() => void sendCode()} disabled={loading || cooldown > 0}>
                  {cooldown > 0 ? `Kirim ulang (${cooldown})` : 'Kirim ulang kode'}
                </button>
              </div>
              <p className="pm__hint">
                Belum masuk dalam 2 menit? Cek folder Spam. Kalau tetap tidak ada, email ini mungkin belum terdaftar.{' '}
                <button type="button" className="pm-link" onClick={() => go('access')}>Minta akses</button>
              </p>
            </form>
          )}

          {step === 'token' && (
            <form onSubmit={e => { e.preventDefault(); void loginWithToken(); }} className="pm__form" noValidate>
              <PortalField
                id="insurer-login-token" label="Link atau token undangan" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
                value={token} onChange={e => setToken(e.target.value)} placeholder="Tempel link dari email undangan" disabled={loading}
              />
              <PortalButton busy={loading} busyLabel="Memeriksa…" disabled={loading || !token.trim()}>Masuk</PortalButton>
              <button type="button" className="pm-link" onClick={goEmail}>Masuk dengan email</button>
            </form>
          )}

          {step === 'access' && (
            <form onSubmit={e => { e.preventDefault(); void requestAccess(); }} className="pm__form" noValidate>
              <p className="pm__text">Tim SurePath mendaftarkan email Anda untuk perusahaan asuransi Anda, lalu mengabari lewat email.</p>
              <PortalField
                id="insurer-access-company" label="Nama perusahaan asuransi" autoComplete="organization" maxLength={120} disabled={loading}
                value={access.company} onChange={e => setAccess(a => ({ ...a, company: e.target.value }))}
              />
              <PortalField
                id="insurer-access-name" label="Nama Anda" autoComplete="name" maxLength={120} disabled={loading}
                value={access.name} onChange={e => setAccess(a => ({ ...a, name: e.target.value }))}
              />
              <PortalField
                id="insurer-access-email" label="Email kantor" {...EMAIL_INPUT} autoComplete="email" disabled={loading}
                value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@asuransi.co.id"
              />
              <PortalField
                id="insurer-access-phone" label="Nomor telepon (opsional)" type="tel" inputMode="tel" autoComplete="tel" maxLength={32} disabled={loading}
                value={access.phone} onChange={e => setAccess(a => ({ ...a, phone: e.target.value }))}
              />
              <PortalButton busy={loading} busyLabel="Mengirim…" disabled={loading}>Kirim permintaan</PortalButton>
              <button type="button" className="pm-link" onClick={goEmail}>Kembali ke masuk</button>
            </form>
          )}

          {step === 'access_sent' && (
            <div className="pm__form">
              <p className="pm__text">Terima kasih. Tim SurePath memeriksa dan mengabari <strong>{email}</strong> setelah aksesnya aktif.</p>
              <PortalButton type="button" onClick={goEmail}>Kembali ke masuk</PortalButton>
            </div>
          )}
        </div>
      </main>

      <p className="pm__promise pm__promise--desk">Berkas diperiksa dulu sebelum sampai di meja Anda.</p>
    </PortalStage>
  );
};

export default InsurerLogin;
