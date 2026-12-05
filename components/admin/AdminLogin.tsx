import React, { useState, useEffect, useRef } from 'react';
import {
  Lock, Mail, ArrowRight, AlertCircle, Eye, EyeOff,
  BarChart3, ShieldCheck, SlidersHorizontal, ShieldAlert,
} from 'lucide-react';
import { supabase } from '../../services/supabaseService';
import { googleAuthErrorMessage, initializeGoogleButton } from '../../services/googleAuth';
import { checkRateLimit, recordFailedAttempt, clearRateLimit } from '../../services/authService';
import { UserRole } from '../../types';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from '../shared/LoginSplitShell';
import { triggerAdminRipple } from './dashboard/ui';

const ADMIN_ROLES = [
  UserRole.MASTER_ADMIN,
  UserRole.ADMIN,
  UserRole.FINANCE,
  UserRole.FINANCE_MANAGER,
  UserRole.FINANCE_DIRECTOR,
  UserRole.INSURANCE_ADMIN,
];
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

interface AdminLoginProps {
  onLoginSuccess: (user: any) => void;
  onBack?: () => void;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess, onBack }) => {
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPass, setShowPass]         = useState(false);
  const [capsLockOn, setCapsLockOn]     = useState(false);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState<string | null>(null);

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
      const canAccessAdmin = ADMIN_ROLES.includes(spUser.role as UserRole) || allowedApps.includes('ADMIN');
      if (!canAccessAdmin) {
        await supabase.auth.signOut();
        recordFailedAttempt(normalEmail);
        setError('Akses ditolak. Akun ini tidak memiliki izin admin.');
        return false;
      }

      clearRateLimit(normalEmail);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const handleCapsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(Boolean(e.getModifierState?.('CapsLock')));
  };

  return (
    <LoginSplitShell
      eyebrow="Authorized Access Only"
      portalTitle="Admin Portal"
      portalSubtitle="Masuk dengan akun administrator terdaftar untuk mengakses CMS & pusat komando."
      heroHeadline={
        <>
          Pusat komando
          <br />
          <span className="text-ds-admin-lime">operasional &amp; keuangan.</span>
        </>
      }
      heroDescription="Pantau premi, kelola produk & tarif OJK, audit aktivitas, dan kendalikan seluruh kanal distribusi SurePath dari satu layar."
      features={[
        {
          icon: <BarChart3 size={17} />,
          title: 'Analitik & rekonsiliasi real-time',
          desc: 'Visibilitas penuh premi, pencairan komisi, dan performa mitra secara langsung.',
        },
        {
          icon: <SlidersHorizontal size={17} />,
          title: 'Kontrol produk & tarif OJK',
          desc: 'Konfigurasi rate, promo tier, dan aturan underwriting terpusat.',
        },
        {
          icon: <ShieldCheck size={17} />,
          title: 'RBAC berlapis & jejak audit',
          desc: 'Setiap perubahan sensitif diverifikasi server-side dan tercatat otomatis.',
        },
      ]}
      sessionLabel="Admin Session"
      brandMark={<img loading="lazy" src="/logo-sm.png" alt="SurePath" className="w-8 h-9 object-contain" />}
      brandFooter={`SurePath Admin CMS · PT Ruang Proteksi Indonesia · ${new Date().getFullYear()}`}
      onBack={onBack}
      cardFooter={
        <p className="inline-flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.14em] text-slate-400">
          <ShieldCheck size={12} className="text-ds-admin-forest" />
          SurePath Admin · {new Date().getFullYear()}
        </p>
      }
    >
      <div className="space-y-5">
        {error && (
          <div
            key={error}
            role="alert"
            className="adm-shake p-3.5 rounded-2xl flex items-start gap-2.5 bg-rose-50 border border-rose-200/80"
          >
            <AlertCircle className="shrink-0 mt-0.5 text-rose-500" size={15} />
            <p className="text-xs font-semibold text-rose-700 leading-relaxed">{error}</p>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleLogin}>
          <div>
            <label
              htmlFor="admin-login-email"
              className="block text-2xs font-black uppercase tracking-[0.16em] text-slate-500 mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-ds-admin-forest" size={15} />
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="admin@surepath.id"
                className={`${LOGIN_INPUT_CLS} pl-10 pr-4 font-mono text-xs`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-login-password"
              className="block text-2xs font-black uppercase tracking-[0.16em] text-slate-500 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-ds-admin-forest" size={15} />
              <input
                id="admin-login-password"
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyUp={handleCapsCheck}
                onKeyDown={handleCapsCheck}
                placeholder="••••••••••••"
                className={`${LOGIN_INPUT_CLS} pl-10 pr-11 font-mono text-xs`}
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                aria-pressed={showPass}
                className="adm-press absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-ds-admin-forest transition-colors"
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {capsLockOn && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-2xs font-bold text-amber-700">
                <ShieldAlert size={12} /> Caps Lock sedang aktif
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            onClick={(e) => triggerAdminRipple(e)}
            className="adm-ripple adm-press w-full h-12 flex justify-center items-center gap-2.5 rounded-2xl font-bold text-xs uppercase tracking-[0.16em] disabled:opacity-45 hover:brightness-110"
            style={{
              ...LOGIN_CTA_STYLE,
              boxShadow: loading ? 'none' : LOGIN_CTA_STYLE.boxShadow,
              ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)',
            }}
          >
            {loading
              ? <><div className="w-4 h-4 rounded-full border-2 border-white/25 border-t-white animate-spin" /> Memverifikasi…</>
              : <>Masuk ke Dashboard <ArrowRight size={15} /></>
            }
          </button>
        </form>

        <div className="flex items-center gap-3 pt-1">
          <div className="h-px flex-1 bg-emerald-950/10" />
          <span className="text-2xs font-bold uppercase tracking-[0.16em] text-slate-400 whitespace-nowrap">
            Atau lanjutkan dengan
          </span>
          <div className="h-px flex-1 bg-emerald-950/10" />
        </div>

        {/* v2.9.28 — tombol Google resmi (GIS renderButton) langsung di halaman */}
        <div
          ref={googleButtonRef}
          className="w-full h-12 flex items-center justify-center"
          aria-label="Lanjutkan dengan Google"
        />
      </div>
    </LoginSplitShell>
  );
};

export default AdminLogin;
