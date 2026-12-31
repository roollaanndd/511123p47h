// B2BLogin.tsx — layar masuk portal B2B (/b2bapps). Akun B2B dibuat admin
// SurePath, jadi di sini hanya ada masuk dan lupa kata sandi (Supabase Auth).
//
// v2.106.0: foto udara armada di belakang, formulirnya di petak parkir yang
// kosong (FleetArt.tsx, portal-masuk.css). Seluruh aturan masuk tidak berubah:
// jeda setelah gagal berulang, kata sandi dari admin wajib diganti, dan hanya
// akun B2B atau MASTER_ADMIN yang diteruskan. Setelah berhasil, panel hijau
// menutup layar sebelum portalnya dipasang di bawahnya.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatedCheck, useShake } from '../ui';
import { supabase, callPublicGateway } from '../../services/db';
import { fetchMyProfileForLogin } from '../../services/users';
import { B2B_LOGIN_MAX_ATTEMPTS, getLoginCooldownRemaining } from '../../services/b2bSecurity';
import { UserRole } from '../../types';
import EmailCodeEntry from '../shared/EmailCodeEntry';
import { PortalStage, PortalTop, type SceneMood } from '../shared/masuk/PortalStage';
import { EMAIL_INPUT, PortalButton, PortalError, PortalField, PortalPassword } from '../shared/masuk/fields';
import FleetArt from '../shared/masuk/FleetArt';

interface B2BLoginProps {
  onLoginSuccess: (user: any) => void;
  onBack?: () => void;
}

type Mode = 'LOGIN' | 'FORGOT' | 'FORGOT_SENT';

const shapeUser = (profile: any) => ({
  id: profile.id,
  name: profile.name,
  email: profile.email,
  role: profile.role as UserRole,
  supabaseId: profile.id,
  allowed_apps: profile.allowed_apps ?? null,
});

const B2BLogin: React.FC<B2BLoginProps> = ({ onLoginSuccess, onBack }) => {
  const [mode, setMode] = useState<Mode>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lastFailedAt, setLastFailedAt] = useState(0);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const loginShake = useShake<HTMLFormElement>();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (error) loginShake.shake(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  useEffect(() => {
    const remaining = getLoginCooldownRemaining(failedAttempts, lastFailedAt);
    setCooldownMs(remaining);
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      const next = getLoginCooldownRemaining(failedAttempts, lastFailedAt);
      setCooldownMs(next);
      if (next <= 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [failedAttempts, lastFailedAt]);

  // Card continuity: LOGIN ↔ FORGOT ↔ FORGOT_SENT used to swap instantly, so
  // the card jumped to a new height with no explanation. The wrapper measures
  // the mounted view and transitions to the new height while the view itself
  // fades up — one legible state change instead of a snap.
  const [viewHeight, setViewHeight] = useState<number | null>(null);
  const resizeObserver = useRef<ResizeObserver | null>(null);
  const attachView = useCallback((node: HTMLDivElement | null) => {
    resizeObserver.current?.disconnect();
    if (!node) return;
    // offsetHeight, not getBoundingClientRect: the view enters with a
    // transform, and a scaled rect would feed a wrong height back in.
    // A zero measurement (jsdom, or a view not laid out yet) must not
    // collapse the card, so it keeps `auto` in that case.
    const measure = () => {
      const height = node.offsetHeight;
      if (height > 0) setViewHeight(height);
    };
    if (typeof ResizeObserver === 'undefined') { measure(); return; }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    resizeObserver.current = observer;
    measure();
  }, []);

  const friendlyAuthError = (msg: string): string => {
    if (msg.includes('Invalid login credentials')) return 'Email atau kata sandi salah. Periksa kembali.';
    if (msg.includes('Email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masuk Anda.';
    // Pesan mentah (Inggris/teknis) tidak ditampilkan ke pengguna.
    if (/timeout|timed out|aborted/i.test(msg)) return 'Gagal masuk. Server terlalu lama merespons, silakan coba lagi.';
    if (/failed to fetch|network|load failed|offline/i.test(msg)) return 'Gagal masuk. Periksa koneksi internet Anda, lalu coba lagi.';
    if (/too many|rate limit|\b429\b/i.test(msg)) return 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.';
    return 'Gagal masuk. Terjadi kendala di sistem, silakan coba lagi.';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const remaining = getLoginCooldownRemaining(failedAttempts, lastFailedAt);
    if (remaining > 0) {
      setCooldownMs(remaining);
      setError(`Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(remaining / 1000)} detik.`);
      return;
    }
    if (!email.trim() || !password) { setError('Email dan kata sandi wajib diisi.'); return; }
    setLoading(true);
    setError(null);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr || !data.user) {
        const nextAttempts = failedAttempts + 1;
        const now = Date.now();
        setFailedAttempts(nextAttempts);
        setLastFailedAt(now);
        const lockMs = getLoginCooldownRemaining(nextAttempts, now, now);
        setCooldownMs(lockMs);
        setError(
          lockMs > 0
            ? `Terlalu banyak percobaan gagal (${B2B_LOGIN_MAX_ATTEMPTS}x). Tunggu ${Math.ceil(lockMs / 1000)} detik sebelum mencoba lagi.`
            : friendlyAuthError(authErr?.message ?? 'unknown error'),
        );
        setLoading(false);
        return;
      }

      // Password set by admin (e.g. account just provisioned) — must be
      // changed before the account is usable. Point to the existing reset
      // flow rather than rebuilding it here.
      if (data.user.user_metadata?.must_change_password === true) {
        await callPublicGateway('request_password_reset', { email: email.trim() });
        setError('Kata sandi Anda disetel oleh admin. Kami mengirim tautan ke email Anda untuk membuat kata sandi baru.');
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      const res = await fetchMyProfileForLogin();
      if (!res.profile) {
        await supabase.auth.signOut();
        setError(res.noProfile
          ? 'Akun ini belum terdaftar sebagai klien B2B. Hubungi admin SurePath untuk aktivasi.'
          : 'Tidak bisa memuat profil. Periksa koneksi lalu coba lagi.');
        setLoading(false);
        return;
      }
      // v2.8.1 — MASTER_ADMIN juga diterima di sini: ia boleh masuk SEMUA app
      // (hasAppAccess superuser), termasuk portal B2B dalam mode pantau.
      // Role lain tetap ditolak dan di-signOut seperti sebelumnya.
      if (res.profile.role !== UserRole.B2B_CLIENT && res.profile.role !== UserRole.MASTER_ADMIN) {
        await supabase.auth.signOut();
        setError('Akun ini bukan akun korporat B2B. Masuk lewat portal yang sesuai dengan peran Anda.');
        setLoading(false);
        return;
      }

      setFailedAttempts(0);
      setLastFailedAt(0);
      setCooldownMs(0);
      setSuccess(true);
      // The wipe panel takes ~500ms to cover the screen; the remaining beat
      // lets the "Berhasil masuk" state register before the portal mounts
      // underneath the (fully opaque) panel.
      setTimeout(() => onLoginSuccess(shapeUser(res.profile)), 700);
    } catch (e: any) {
      setError(friendlyAuthError(String(e?.message ?? '')));
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setError('Masukkan email Anda dulu.'); return; }
    setLoading(true);
    setError(null);
    // v2.18.3 — lewat gateway (Resend); SMTP Supabase Auth tidak andal.
    const { error: e2 } = await callPublicGateway('request_password_reset', { email: email.trim() });
    setLoading(false);
    if (e2) {
      setError(/gateway error|timeout|timed out|failed to fetch|network|\b50\d\b/i.test(e2)
        ? 'Tautan belum terkirim. Periksa koneksi Anda, lalu coba lagi.'
        : e2);
      return;
    }
    setMode('FORGOT_SENT');
  };

  /** Kirim ulang tautan + kode atur ulang (v2.21.0); batas per email tetap dijaga server. */
  const resendForgot = async (): Promise<string | null> => {
    const { error: e3 } = await callPublicGateway('request_password_reset', { email: email.trim() });
    return e3 ?? null;
  };

  const mood: SceneMood = success ? 'done' : loading ? 'busy' : error ? 'bad' : 'idle';
  const waiting = cooldownMs > 0;
  const demoEmail = import.meta.env.VITE_B2B_DEMO_EMAIL as string | undefined;
  const show = (next: Mode) => { setMode(next); setError(null); };

  return (
    <PortalStage scene="armada" mood={mood} art={<FleetArt mood={mood} />}>
      <div className="pm__side" data-view={mode}>
        <PortalTop name="SurePath B2B" onBack={onBack} />
        <div className="pm__pitch">
          <p className="pm__promise">Seluruh armada dalam satu portal.</p>
          <p className="pm__lead">Ajukan polis per unit atau dari satu file Excel, lalu pantau sampai polisnya terbit.</p>
        </div>

        <main className="pm__card">
          {/* Tinggi kartunya mengikuti isinya, supaya ganti layar terbaca sebagai satu gerakan. */}
          <div className="b2b-view-host pm__host" style={{ height: viewHeight ?? 'auto' }}>
            <div key={mode} ref={attachView} className="pm__view">
              <h1 className="pm__title">
                {mode === 'LOGIN' ? 'Masuk' : mode === 'FORGOT' ? 'Buat kata sandi baru' : 'Cek email Anda'}
              </h1>
              {error && <PortalError>{error}</PortalError>}

              {mode === 'FORGOT_SENT' ? (
                <div className="pm__form">
                  <p className="pm__text">
                    Jika <strong>{email.trim()}</strong> terdaftar, kami kirim tautan dan kode untuk membuat kata sandi baru. Cek juga folder Spam atau Promosi.
                  </p>
                  {/* v2.22.0 — kode cadangan: email dibuka di perangkat lain */}
                  <EmailCodeEntry
                    email={email.trim().toLowerCase()}
                    type="recovery"
                    look="portal"
                    onResend={resendForgot}
                    onChangeEmail={() => show('FORGOT')}
                    onVerified={() => { window.location.assign('/?reset=1'); }}
                  />
                  <button type="button" className="pm-link" onClick={() => show('LOGIN')}>Kembali ke halaman masuk</button>
                </div>
              ) : mode === 'FORGOT' ? (
                <form onSubmit={handleForgotPassword} className="pm__form" noValidate>
                  <p className="pm__text">Tulis email akun B2B Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
                  <PortalField
                    id="b2b-forgot-email" label="Email perusahaan" {...EMAIL_INPUT} autoComplete="username"
                    value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@perusahaan.co.id"
                  />
                  <PortalButton busy={loading} busyLabel="Mengirim…" disabled={loading}>Kirim link reset</PortalButton>
                  <button type="button" className="pm-link" onClick={() => show('LOGIN')}>Batal</button>
                </form>
              ) : (
                <form ref={loginShake.ref} onSubmit={handleLogin} className="pm__form" noValidate>
                  <PortalField
                    id="b2b-email" label="Email perusahaan" {...EMAIL_INPUT} autoComplete="username"
                    value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@perusahaan.co.id"
                  />
                  <PortalPassword
                    id="b2b-password" label="Kata sandi" value={password} onChange={e => setPassword(e.target.value)}
                    aside={<button type="button" className="pm-link" onClick={() => show('FORGOT')}>Lupa?</button>}
                  />
                  <PortalButton busy={loading && !success} busyLabel="Memeriksa…" disabled={loading || success || waiting}>
                    {success
                      ? <><AnimatedCheck size={20} tone="white" /> Berhasil masuk</>
                      : waiting ? `Tunggu ${Math.ceil(cooldownMs / 1000)} detik` : 'Masuk ke portal'}
                  </PortalButton>
                  {/* Akun contoh: hanya tampil bila VITE_B2B_DEMO_EMAIL diisi saat build. */}
                  {demoEmail && (
                    <button
                      type="button" className="pm-btn pm-btn--second" disabled={loading || success}
                      onClick={() => {
                        setEmail(demoEmail);
                        setPassword((import.meta.env.VITE_B2B_DEMO_PASSWORD as string | undefined) ?? '');
                        setTimeout(() => loginShake.ref.current?.requestSubmit(), 50);
                      }}
                    >
                      Coba dengan akun contoh
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>
        </main>

        <p className="pm__foot">
          Belum punya akun? <a href="mailto:partnership@myinsurepath.com">Hubungi tim SurePath</a>
        </p>
      </div>

      {/* onLoginSuccess memasang portal di bawah panel ini, jadi pergantiannya tidak terlihat. */}
      {success && (
        <div className="pm__wipe" role="status">
          <img src="/logo-sm.png" alt="" width={64} height={64} />
          <p>Selamat datang kembali</p>
          <i aria-hidden />
        </div>
      )}
    </PortalStage>
  );
};

export default B2BLogin;
