import React, { useState } from 'react';
import {
  Lock, Mail, ArrowRight, AlertCircle, Eye, EyeOff,
  ClipboardCheck, ShieldCheck, UserCheck, ShieldAlert,
} from 'lucide-react';
import { supabase } from '../../services/supabaseService';
import { checkRateLimit, recordFailedAttempt, clearRateLimit } from '../../services/authService';
import { UserRole } from '../../types';
import ModuleIcon from '../shared/ModuleIcon';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from '../shared/LoginSplitShell';
import { triggerAdminRipple } from '../admin/dashboard/ui';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

interface OperatorLoginProps {
  onLoginSuccess: (user: any) => void;
  onBack?: () => void;
}

/**
 * OperatorLogin — gate for /operatorapp.
 *
 * Same Supabase Auth + gateway lookup flow as AdminLogin, but checks that the
 * sp_users.role === 'OPERATOR'. Master admins can grant OPERATOR to internal
 * staff via admin_update_user (gateway already supports it since v1.18.0).
 *
 * Defence-in-depth: even if an admin or customer somehow lands on /operatorapp
 * and tries to log in here, the role check below rejects them.
 */
const OperatorLogin: React.FC<OperatorLoginProps> = ({ onLoginSuccess, onBack }) => {
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPass, setShowPass]         = useState(false);
  const [capsLockOn, setCapsLockOn]     = useState(false);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState<string | null>(null);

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
        const gwRes = await fetch(`${SUPABASE_URL}/functions/v1/data-gateway`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authData.session.access_token}`,
          },
          body: JSON.stringify({ action: 'get_my_profile' }),
        });
        const gwData: { data?: any; error?: string } = await gwRes.json();
        const spUser = gwData.data ?? null;

        if (!spUser) {
          await supabase.auth.signOut();
          recordFailedAttempt(normalEmail);
          setError('Akun tidak ditemukan di profil SurePath. Hubungi administrator.');
          setLoading(false);
          return;
        }

        // Multi-app access check: user can access operator app if either:
        // 1. role === 'OPERATOR' (legacy single-app operator)
        // 2. allowed_apps array includes 'OPERATOR' (multi-app user)
        const allowedApps: string[] = Array.isArray((spUser as any).allowed_apps) ? (spUser as any).allowed_apps : [];
        const canAccessOperator = spUser.role === UserRole.OPERATOR || allowedApps.includes('OPERATOR');
        if (!canAccessOperator) {
          await supabase.auth.signOut();
          recordFailedAttempt(normalEmail);
          setError('Akses ditolak. Akun ini tidak memiliki akses Operator. Gunakan portal yang sesuai.');
          setLoading(false);
          return;
        }

        clearRateLimit(normalEmail);
        onLoginSuccess({
          id:           spUser.id,
          name:         spUser.name,
          email:        spUser.email,
          role:         spUser.role,
          supabaseId:   authData.user.id,
          nodeId:       spUser.agent_code ?? `SP-OP-${authData.user.id.slice(0, 6).toUpperCase()}`,
          trustScore:   spUser.trust_score ?? 85,
          allowed_apps: allowedApps ?? null,
          token:        authData.session.access_token,
        });
        return;
      }

      // Supabase Auth is the only login path — the legacy IndexedDB fallback
      // has been removed rather than DEV-gated, since a gated insecure token
      // generator is still a liability if the gate is ever refactored away.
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
      eyebrow="Internal Staff Only"
      portalTitle="Operator App"
      portalSubtitle="Masuk dengan akun staf operasional SurePath untuk mengelola antrean harian."
      heroHeadline={
        <>
          Proses antrean polis
          <br />
          <span className="text-ds-admin-lime">&amp; klaim dengan presisi.</span>
        </>
      }
      heroDescription="Verifikasi pengajuan polis, tinjau dokumen KYC mitra, dan kawal SLA layanan SurePath secara real-time."
      features={[
        {
          icon: <ClipboardCheck size={17} />,
          title: 'Antrean polis & SLA 48 jam',
          desc: 'Tinjau data kendaraan, cetak slip penawaran, dan kirim tautan review ke insurer.',
        },
        {
          icon: <UserCheck size={17} />,
          title: 'Verifikasi KYC mitra',
          desc: 'Inspeksi KTP, perjanjian kemitraan, dan aktifkan agen resmi dalam hitungan detik.',
        },
        {
          icon: <ShieldCheck size={17} />,
          title: 'Kontrol klaim & penarikan',
          desc: 'Keputusan cepat dengan catatan audit jelas dan proteksi nominal sensitif.',
        },
      ]}
      sessionLabel="Operator Session"
      brandMark={<ModuleIcon id="security" size={32} />}
      onBack={onBack}
      cardFooter={
        <p className="inline-flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.14em] text-slate-400">
          <ShieldCheck size={12} className="text-ds-admin-forest" />
          PT Ruang Proteksi Indonesia · {new Date().getFullYear()}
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
              htmlFor="operator-login-email"
              className="block text-2xs font-black uppercase tracking-[0.16em] text-slate-500 mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-ds-admin-forest" size={15} />
              <input
                id="operator-login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="operator@surepath.id"
                className={`${LOGIN_INPUT_CLS} pl-10 pr-4 font-mono text-xs`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="operator-login-password"
              className="block text-2xs font-black uppercase tracking-[0.16em] text-slate-500 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-ds-admin-forest" size={15} />
              <input
                id="operator-login-password"
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyUp={handleCapsCheck}
                onKeyDown={handleCapsCheck}
                aria-label="Operator password"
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
              : <>Masuk ke Operator <ArrowRight size={15} /></>
            }
          </button>
        </form>
      </div>
    </LoginSplitShell>
  );
};

export default OperatorLogin;
