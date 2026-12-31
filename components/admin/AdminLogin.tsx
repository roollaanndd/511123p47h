// AdminLogin.tsx — layar masuk Admin CMS (/admin).
//
// v2.106.0: hutan berkabut dan jam besar, seperti layar kunci komputer
// (MistArt.tsx, portal-masuk.css). Layar ini terbuka untuk umum, jadi sengaja
// tidak menyebut isi portalnya: jangan menambah daftar fitur di sini. Aturan
// masuk, batas percobaan, dan pemeriksaan peran tidak berubah.
import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../services/supabaseService';
import { callPublicGateway } from '../../services/db';
import { googleAuthErrorMessage, initializeGoogleButton, isGoogleSignInConfigured } from '../../services/googleAuth';
import { checkRateLimit, recordFailedAttempt, clearRateLimit } from '../../services/authService';
import { UserRole } from '../../types';
import EmailCodeEntry from '../shared/EmailCodeEntry';
import { PortalStage, PortalTop, type SceneMood } from '../shared/masuk/PortalStage';
import { EMAIL_INPUT, PortalButton, PortalError, PortalField, PortalPassword } from '../shared/masuk/fields';
import { JakartaClock, MistArt } from '../shared/masuk/MistArt';

const ADMIN_ROLES = [
  UserRole.MASTER_ADMIN,
  UserRole.ADMIN,
  UserRole.FINANCE,
  UserRole.FINANCE_MANAGER,
  UserRole.FINANCE_DIRECTOR,
  UserRole.OPERATOR,
];
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

interface AdminLoginProps {
  onLoginSuccess: (user: any) => void;
  onBack?: () => void;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess, onBack }) => {
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState<string | null>(null);
  // v2.18.3 — "Lupa kata sandi?" untuk staf internal. Dulu halaman ini tidak
  // punya jalan pemulihan sama sekali; tautannya kini dikirim lewat Resend.
  const [forgot, setForgot]             = useState<'off' | 'form' | 'sent'>('off');
  const [accepted, setAccepted]         = useState(false);

  const authorizeAdminSession = async (authUser: any, session: any, attemptedEmail?: string) => {
    const normalEmail = String(authUser?.email ?? attemptedEmail ?? '').trim().toLowerCase();
    if (!authUser || !session?.access_token || !normalEmail) {
      setError('Login Google tidak menghasilkan sesi yang valid. Silakan coba lagi.');
      return false;
    }

    try {
      const gwRes = await fetch(`${SUPABASE_URL}/functions/v1/data-gateway`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: 'get_my_profile' }),
      });
      const gwData: { data?: any; error?: string } = await gwRes.json();
      const spUser = gwRes.ok ? (gwData.data ?? null) : null;

      // Google OAuth may authenticate an identity, but it must never provision
      // an application profile or grant access by itself. Only an existing
      // sp_users record with an authorized admin role/apps may enter.
      if (!spUser) {
        await supabase.auth.signOut();
        recordFailedAttempt(normalEmail);
        setError('Akun Google ini belum terdaftar di database SurePath. Hubungi administrator.');
        return false;
      }

      const allowedApps: string[] = Array.isArray(spUser.allowed_apps) ? spUser.allowed_apps : [];
      // SEC-02: Admin Asuransi tidak masuk CMS. Sesinya diteruskan supaya
      // rolePath membawanya ke /insurerapp, dengan penjelasan di layar itu.
      const insurerAccount = spUser.role === UserRole.INSURANCE_ADMIN;
      const canAccessAdmin = insurerAccount || ADMIN_ROLES.includes(spUser.role as UserRole) || allowedApps.includes('ADMIN');
      if (!canAccessAdmin) {
        await supabase.auth.signOut();
        recordFailedAttempt(normalEmail);
        setError('Akses ditolak. Akun ini tidak memiliki izin admin.');
        return false;
      }

      clearRateLimit(normalEmail);
      setAccepted(true);
      // v2.18.3 — kata sandi yang disetel admin (mode manual / sandi
      // sementara) diketahui orang lain. Sebelumnya halaman ini melewatkan
      // bendera must_change_password; kini pengguna dibawa ke formulir ganti
      // sandi milik AuthGate dengan sesi yang sama, lalu masuk seperti biasa.
      if (authUser.user_metadata?.must_change_password === true) {
        window.location.assign('/?reset=1');
        return true;
      }
      onLoginSuccess({
        id: spUser.id,
        name: spUser.name,
        email: spUser.email,
        role: spUser.role,
        supabaseId: authUser.id,
        nodeId: spUser.agent_code ?? `SP-${authUser.id.slice(0, 8).toUpperCase()}`,
        allowed_apps: allowedApps,
        trustScore: spUser.trust_score ?? 85,
        token: session.access_token,
      });
      return true;
    } catch {
      await supabase.auth.signOut();
      setError('Gagal memverifikasi akses admin. Silakan coba lagi.');
      return false;
    }
  };

  // v2.9.28 — tombol Google admin kini menggunakan GIS renderButton langsung,
  // bukan popup One Tap + fallback overlay. Lihat services/googleAuth.ts untuk
  // alasan arsitekturnya; UI/UX admin sama persis dengan AuthGate portal lain.
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = googleButtonRef.current;
    if (!host) return;
    host.innerHTML = '';
    const cleanup = initializeGoogleButton(host, {
      onCredential: async (result) => {
        if (result.error) {
          setError(googleAuthErrorMessage(result.error));
          return;
        }
        if (!result.data?.user || !result.data?.session) {
          setError('Login Google tidak menghasilkan sesi yang valid. Silakan coba lagi.');
          return;
        }
        setLoading(true);
        setError(null);
        try {
          await authorizeAdminSession(result.data.user, result.data.session, result.data.user.email ?? undefined);
        } finally {
          setLoading(false);
        }
      },
      onError: (err) => setError(googleAuthErrorMessage(err)),
    });
    return cleanup;
    // Formulirnya dipasang ulang setelah "Lupa kata sandi?", jadi tombolnya juga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forgot === 'off']);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const normalEmail = email.trim().toLowerCase();
    const rl = checkRateLimit(normalEmail);
    if (!rl.allowed) {
      const mins = Math.ceil(((rl.lockedUntilMs ?? Date.now()) - Date.now()) / 60000);
      setError(`Terlalu banyak percobaan. Coba lagi dalam ${mins} menit.`);
      setLoading(false);
      return;
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalEmail,
        password,
      });

      if (!authError && authData.user && authData.session) {
        await authorizeAdminSession(authData.user, authData.session, normalEmail);
        return;
      }

      recordFailedAttempt(normalEmail);
      setError('Kredensial salah atau akun tidak ditemukan.');
    } catch {
      setError('Terjadi kesalahan sistem. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalEmail = email.trim().toLowerCase();
    if (!normalEmail) { setError('Masukkan email akun Anda dulu.'); return; }
    setLoading(true);
    setError(null);
    const { error: e2 } = await callPublicGateway('request_password_reset', { email: normalEmail });
    setLoading(false);
    if (e2) { setError(e2); return; }
    setForgot('sent');
  };

  /** Kirim ulang tautan + kode atur ulang (v2.22.0); batas per email tetap dijaga server. */
  const resendForgot = async (): Promise<string | null> => {
    const { error: e3 } = await callPublicGateway('request_password_reset', { email: email.trim().toLowerCase() });
    return e3 ?? null;
  };

  const show = (next: 'off' | 'form' | 'sent') => { setForgot(next); setError(null); };
  const mood: SceneMood = accepted ? 'done' : loading ? 'busy' : error ? 'bad' : 'idle';

  return (
    <PortalStage scene="kabut" mood={mood} art={<MistArt />}>
      <PortalTop name="SurePath" onBack={onBack} />
      <main className="pm__lock" data-view={forgot}>
        <JakartaClock />
        <div key={forgot} className="pm__view">
          <h1 className="pm__title">
            {forgot === 'off' ? 'Admin Portal' : forgot === 'form' ? 'Buat kata sandi baru' : 'Cek email Anda'}
          </h1>
          {error && <PortalError>{error}</PortalError>}

          {forgot === 'sent' ? (
            <div className="pm__form" role="status">
              <p className="pm__text">
                Jika <strong>{email.trim().toLowerCase()}</strong> terdaftar, tautan dan kode untuk membuat
                kata sandi baru sudah kami kirim dari security@myinsurepath.com. Cek juga folder Spam atau Promosi.
              </p>
              {/* v2.22.0 — kode cadangan: email dibuka di perangkat lain */}
              <EmailCodeEntry
                email={email.trim().toLowerCase()}
                type="recovery"
                look="portal"
                onResend={resendForgot}
                onChangeEmail={() => show('form')}
                onVerified={() => { window.location.assign('/?reset=1'); }}
              />
              <button type="button" className="pm-link" onClick={() => show('off')}>Kembali ke halaman masuk</button>
            </div>
          ) : forgot === 'form' ? (
            <form className="pm__form" onSubmit={handleForgot}>
              <p className="pm__text">Tulis email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
              <PortalField
                id="admin-forgot-email" label="Email" {...EMAIL_INPUT} required autoComplete="username"
                value={email} onChange={e => setEmail(e.target.value)}
              />
              <PortalButton busy={loading} busyLabel="Mengirim…" disabled={loading}>Kirim tautan</PortalButton>
              <button type="button" className="pm-link" onClick={() => show('off')}>Kembali ke halaman masuk</button>
            </form>
          ) : (
            <>
              <form className="pm__form" onSubmit={handleLogin}>
                <div className="pm__group">
                  <PortalField
                    id="admin-login-email" label="Email" {...EMAIL_INPUT} required autoComplete="username"
                    value={email} onChange={e => setEmail(e.target.value)}
                  />
                  <PortalPassword
                    id="admin-login-password" label="Kata sandi" required
                    value={password} onChange={e => setPassword(e.target.value)}
                  />
                </div>
                <PortalButton busy={loading} busyLabel="Memeriksa…" disabled={loading}>Masuk</PortalButton>
              </form>
              {/* v2.9.28 — tombol Google resmi (GIS renderButton) langsung di halaman */}
              {isGoogleSignInConfigured() && <div ref={googleButtonRef} className="pm__google" aria-label="Lanjutkan dengan Google" />}
              <button type="button" className="pm-link" onClick={() => show('form')}>Lupa kata sandi?</button>
            </>
          )}
        </div>
      </main>
    </PortalStage>
  );
};

export default AdminLogin;
