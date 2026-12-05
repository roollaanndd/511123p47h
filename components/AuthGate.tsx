import React, { useState, useEffect, useRef } from 'react';
import {
  Eye, EyeOff, Mail, KeyRound, User,
  AlertCircle, Smartphone, Briefcase,
  ArrowRight, Shield, CheckCircle2, RefreshCw, Building2,
  FileText, Wallet, ShieldCheck, Sparkles, ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SurePathLogo } from './Navbar';
import { Language, UserRole } from '../types';
import { supabase, ensureProfile, fetchMyProfileForLogin } from '../services/supabaseService';
import { callGateway } from '../services/db';
import { initializeGoogleButton } from '../services/googleAuth';
import { isUntrustedEmail } from '../supabase/functions/_shared/trust';
import AgentOnboarding from './agent/AgentOnboarding';
import { OjkBadge, EncryptionBadge } from './ui';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from './shared/LoginSplitShell';
import { triggerAdminRipple } from './admin/dashboard/ui';

interface AuthGateProps {
  onAuthSuccess: (user: any) => void;
  initialLang?: Language;
  initialMode?: 'LOGIN' | 'REGISTER' | 'RESET_PASSWORD';
  // Surface an error the parent produced (e.g. profile-fetch failed transiently
  // during OAuth callback so we sent the user back here instead of the role
  // picker). We display it in the same error slot as our own login errors.
  externalError?: string | null;
  onDismissExternalError?: () => void;
  // Called when an authenticated user has NO profile yet and we cannot tell
  // which kind of account they meant to open (Google OAuth, email OTP — no
  // role travels with those). The parent shows the role picker.
  // Without this, AuthGate used to create the profile itself with no role,
  // which the gateway defaulted to CUSTOMER — so every such signup silently
  // landed in the customer app and the picker never ran.
  onNeedsRoleSelection?: (user: { id: string; name: string; email: string }) => void;
  /** Role selected by the public app entry point; it is a UX default, never an authorization decision. */
  intendedRole?: UserRole.CUSTOMER | UserRole.AGENT;
}

const AuthGate: React.FC<AuthGateProps> = ({
  onAuthSuccess,
  initialLang = Language.ID,
  initialMode = 'LOGIN',
  externalError = null,
  onDismissExternalError,
  onNeedsRoleSelection,
  intendedRole,
}) => {
  type AuthMode = 'LOGIN' | 'REGISTER' | 'CHECK_EMAIL' | 'FORGOT_PASSWORD' | 'FORGOT_SENT' | 'EMAIL_OTP_VERIFY' | 'RESET_PASSWORD';
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<AuthMode>(initialMode as AuthMode);
  const [showPass, setShowPass]     = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading]       = useState(false);
  const [resending, setResending]   = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [lang]                      = useState<Language>(initialLang);
  const [regRole, setRegRole]       = useState<UserRole | null>(intendedRole ?? null);
  const [formData, setFormData]     = useState({ name: '', email: '', password: '' });
  const [showAgentOnboarding, setShowAgentOnboarding] = useState(false);
  const [otpCode, setOtpCode]       = useState('');
  const [newPassword, setNewPass]   = useState('');
  const [showNewPass, setShowNewPass] = useState(false);

  // Prevents double-resolution when both direct call and onAuthStateChange fire
  const resolvedRef = useRef(false);

  // v2.9.28 — host untuk tombol Google resmi (GIS renderButton). Dipakai
  // hanya pada mode LOGIN/REGISTER — mode CHECK_EMAIL / RESET / dsb. tidak
  // menampilkan slot Google, jadi ref bisa null di render-render tersebut.
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setMode(initialMode as AuthMode); }, [initialMode]);
  useEffect(() => { if (intendedRole) setRegRole(intendedRole); }, [intendedRole]);

  // v2.9.28 — mount/unmount Google button sesuai mode. Re-mount saat mode
  // berubah ke LOGIN/REGISTER (slot muncul kembali di DOM) sehingga GIS
  // mengenali container-nya. Teks tombol ikut berganti "signin_with" ↔
  // "signup_with" menyesuaikan konteks.
  useEffect(() => {
    if (mode !== 'LOGIN' && mode !== 'REGISTER') return;
    const host = googleButtonRef.current;
    if (!host) return;
    // Reset host sebelum mount ulang (GIS menambahkan child; re-mount tanpa
    // reset akan menumpuk tombol).
    host.innerHTML = '';
    const cleanup = initializeGoogleButton(host, {
      onCredential: async (result) => {
        if (result.error) {
          setError(t('Login Google gagal. Coba lagi.', 'Google login failed. Please try again.'));
          return;
        }
        if (!result.data?.user) {
          setError(t('Google login failed. Please try again.', 'Login Google gagal. Coba lagi.'));
          return;
        }
        setLoading(true);
        setError(null);
        resolvedRef.current = false;
        await resolveAndLogin(result.data.user);
      },
      onError: (err) => {
        setError(err.message || t('Google login failed. Please try again.', 'Login Google gagal. Coba lagi.'));
      },
    }, {
      text: mode === 'REGISTER' ? 'signup' : 'continue_with',
    });
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // The account type the signup flow already established for this user, if any.
  // Email/password registration puts it in the Supabase Auth metadata, so it
  // survives the email-confirmation round trip (possibly on another device).
  // Google OAuth and email OTP carry no role — those users must pick one.
  // v2.9.28: URL-derived intendedRole prop ikut dipertimbangkan sebagai
  // fallback. Email-signup menyimpan role di user_metadata; Google OAuth
  // tidak — pengguna yang masuk via Google dari /custapp atau /agapps dulu
  // selalu diminta memilih role di layar terpisah, meski URL-nya sudah
  // mengatakan "nasabah" atau "mitra". Sekarang prop yang berasal dari URL
  // dipakai agar flow Google = satu klik.
  const intendedRoleOf = (user: any): 'CUSTOMER' | 'AGENT' | null => {
    const meta = String(user?.user_metadata?.role ?? '').toUpperCase();
    if (meta === 'AGENT') return 'AGENT';
    if (meta === 'CUSTOMER') return 'CUSTOMER';
    if (intendedRole === UserRole.AGENT) return 'AGENT';
    if (intendedRole === UserRole.CUSTOMER) return 'CUSTOMER';
    return null;
  };

  const shapeUser = (profile: any, user: any) => ({
    id:           profile.id,
    name:         profile.name,
    email:        profile.email,
    role:         profile.role as UserRole,
    supabaseId:   profile.id,
    nodeId:       profile.agent_code ?? `SP-${user.id.slice(0, 8).toUpperCase()}`,
    trustScore:   profile.trust_score ?? 85,
    allowed_apps: (profile as any).allowed_apps ?? null,
  });

  // ── Build user object from Supabase user ──────────────────────────────────
  // FIX: this used to call ensureProfile() with no arguments, which CREATES a
  // profile — and with no role supplied the gateway defaulted it to CUSTOMER.
  // Any brand-new user who reached AuthGate with a live session (Google OAuth
  // on the native app, email OTP, or the web OAuth return once the parent's
  // 10s loading guard expired) was therefore turned into a customer before the
  // role picker ever had a chance to run. Now the lookup is read-only, and we
  // only create a profile when the signup flow already told us which kind of
  // account this is.
  const buildUserObj = async (
    user: any,
  ): Promise<{ user: any } | { needsRoleSelection: true } | { transientError: string }> => {
    const res = await fetchMyProfileForLogin();
    if (res.profile) return { user: shapeUser(res.profile, user) };
    if (res.transientError) {
      return { transientError: res.lastError ?? 'profile lookup failed' };
    }

    // Server confirmed there is no profile for this account yet.
    const intended = intendedRoleOf(user);
    if (!intended) return { needsRoleSelection: true };

    const refCode = localStorage.getItem('SUREPATH_REF') || null;
    const profile = await ensureProfile({
      name: user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'Pengguna',
      role: intended,
      referral_code: refCode,
    }).catch(() => null);
    if (!profile) return { transientError: 'profile creation failed' };
    if (refCode) localStorage.removeItem('SUREPATH_REF');
    return { user: shapeUser(profile, user) };
  };

  // ── Resolve and login — deduplicated via ref ──────────────────────────────
  const resolveAndLogin = async (user: any) => {
    if (resolvedRef.current) return;
    // ── Kata sandi sementara yang disetel admin ────────────────────────────
    //
    // MASTER_ADMIN bisa menyetel kata sandi sementara untuk mitra yang
    // terkunci (data-gateway: admin_set_mitra_temp_password). Sandi itu
    // diketahui orang lain, jadi akunnya belum boleh masuk aplikasi sebelum
    // penggunanya mengganti sendiri. Dipasang di sini, bukan di satu jalur
    // login saja: signInWithPassword, OTP, dan sesi yang dipulihkan semuanya
    // melewati titik ini.
    if (user?.user_metadata?.must_change_password === true) {
      setMode('RESET_PASSWORD');
      setLoading(false);
      setError(t(
        'Your password was set by an administrator. Choose a new one to continue.',
        'Kata sandimu disetel oleh admin. Buat kata sandi baru untuk melanjutkan.',
      ));
      return;
    }
    resolvedRef.current = true; // claim immediately — JS is single-threaded
    try {
      const outcome = await buildUserObj(user);

      if ('user' in outcome) {
        // Email selamat datang: sekali per akun, diputuskan server
        // (actions/welcome.ts memakai sp_activity_log). Sengaja tidak ditunggu —
        // kegagalan email tidak boleh menahan atau menggagalkan login.
        void callGateway('send_welcome_email').catch(() => {});
        onAuthSuccess(outcome.user);
        return;
      }

      if ('needsRoleSelection' in outcome) {
        // Brand-new account with no role attached. Hand it to the parent's
        // role picker rather than guessing — guessing is what produced the
        // "everyone becomes a customer" bug.
        resolvedRef.current = false;
        setLoading(false);
        if (onNeedsRoleSelection) {
          onNeedsRoleSelection({
            id: user.id,
            name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'Pengguna',
            email: user.email ?? '',
          });
        } else {
          setError(t('Could not finish sign-up. Please try again.', 'Pendaftaran belum selesai. Coba lagi ya.'));
        }
        return;
      }

      // Transient failure. Never sign the user in under a guessed role —
      // a wrong role here writes the wrong row and is not self-correcting.
      console.error('resolveAndLogin: profile unavailable:', outcome.transientError);
      resolvedRef.current = false;
      setLoading(false);
      setError(t(
        'Could not load your profile. Check your connection and try again.',
        'Tidak bisa memuat profilmu. Cek koneksi lalu coba lagi.',
      ));
    } catch (e: any) {
      resolvedRef.current = false;
      setLoading(false);
      console.error('resolveAndLogin error:', e);
      setError(t(
        'Could not load your profile. Check your connection and try again.',
        'Tidak bisa memuat profilmu. Cek koneksi lalu coba lagi.',
      ));
    }
  };

  // ── Handle email confirmation redirect + auth state changes ───────────────
  useEffect(() => {
    // Password recovery must stay on the reset form instead of resolving the
    // recovery session as a normal app login.
    const isPasswordRecovery =
      new URLSearchParams(window.location.search).get('reset') === '1' ||
      new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';

    if (isPasswordRecovery) setMode('RESET_PASSWORD');

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user && !isPasswordRecovery) resolveAndLogin(session.user);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('RESET_PASSWORD');
        return;
      }
      if (event === 'SIGNED_IN' && session?.user && !isPasswordRecovery) {
        resolveAndLogin(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  // ── Supabase login ───────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    onDismissExternalError?.(); // clear stale banner once user retries
    resolvedRef.current = false; // reset for new attempt

    try {
      // FIX: Add timeout to prevent infinite loading
      const loginPromise = supabase.auth.signInWithPassword({
        email:    formData.email,
        password: formData.password,
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Timeout: server tidak merespons dalam 15 detik. Coba lagi.')), 15000)
      );

      const { data, error: authErr } = await Promise.race([loginPromise, timeoutPromise]);

      if (authErr || !data.user) {
        const msg = authErr?.message ?? '';
        const friendlyError = msg.includes('Email not confirmed')
          ? t('Please confirm your email first. Check your inbox.', 'Konfirmasi email kamu dulu. Cek kotak masuk.')
          : msg.includes('Invalid login credentials')
          ? t('Email or password is incorrect.', 'Email atau password salah.')
          : msg || t('Login failed. Please try again.', 'Login gagal. Coba lagi.');
        setError(friendlyError);
        setLoading(false);
        return;
      }

      // Resolve directly — onAuthStateChange may also fire but resolvedRef prevents double-call
      await resolveAndLogin(data.user);
    } catch (e: any) {
      setError(e?.message || t('Login failed. Please try again.', 'Login gagal. Coba lagi.'));
      setLoading(false);
    }
  };

  // ── Supabase register ────────────────────────────────────────────────────────
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regRole !== UserRole.AGENT && regRole !== UserRole.CUSTOMER) {
      setError(t('Choose an account type before continuing.', 'Pilih tipe akun terlebih dahulu sebelum melanjutkan.'));
      return;
    }
    if (regRole === UserRole.AGENT) {
      setShowAgentOnboarding(true);
      return;
    }
    // Tolak domain yang tidak dapat menerima email SEBELUM akun dibuat, supaya
    // tidak meninggalkan akun auth yatim. 11 Sep 2026 sebuah akun mendaftar
    // dengan @example.com dan langsung berstatus terkonfirmasi, karena
    // auto-confirm menyala di Supabase Auth.
    if (isUntrustedEmail(formData.email)) {
      setError(t(
        'Please use a real email address — that domain cannot receive email.',
        'Gunakan alamat email sungguhan — domain tersebut tidak bisa menerima email.',
      ));
      return;
    }

    setLoading(true);
    setError(null);
    resolvedRef.current = false;

    try {
      // Referral code from a shared ?ref= link — travels in the signup metadata
      // so the gateway links the upline even after email confirmation.
      const refCode = localStorage.getItem('SUREPATH_REF') || undefined;

      // FIX: Add timeout to prevent infinite loading
      const signupPromise = supabase.auth.signUp({
        email:    formData.email,
        password: formData.password,
        // FIX: this hardcoded CUSTOMER regardless of the Nasabah/Mitra toggle.
        // The AGENT branch above diverts to AgentOnboarding today, so it was
        // latent — but it meant the chosen role was not what actually travelled
        // with the signup, which is the one thing that must survive the
        // email-confirmation round trip.
        options:  {
          data: { name: formData.name, role: regRole, referral_code: refCode },
          // Where Supabase's confirmation link sends them back to. Without it
          // the link uses the dashboard Site URL, which silently breaks the
          // round trip if that is ever wrong. App.tsx already consumes the
          // returning `#access_token=` / `?code=` and resolves the profile.
          emailRedirectTo: window.location.origin,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Timeout: server tidak merespons dalam 15 detik. Coba lagi.')), 15000)
      );

      const { data, error: authErr } = await Promise.race([signupPromise, timeoutPromise]);

      if (authErr || !data.user) {
        const msg = authErr?.message ?? '';
        const friendlyError = msg.includes('already registered') || msg.includes('already been registered')
          ? t('This email is already registered. Try signing in.', 'Email ini sudah terdaftar. Coba masuk.')
          : msg.includes('Password should be')
          ? t('Password must be at least 6 characters.', 'Password minimal 6 karakter.')
          : msg || t('Registration failed. Please try again.', 'Registrasi gagal. Coba lagi.');
        setError(friendlyError);
        setLoading(false);
        return;
      }

      if (!data.session) {
        // Email confirmation required
        setMode('CHECK_EMAIL');
        setLoading(false);
        return;
      }

      // Immediate session (email confirmation disabled) — resolve directly
      await resolveAndLogin(data.user);
    } catch (e: any) {
      setError(e?.message || t('Registration failed. Please try again.', 'Registrasi gagal. Coba lagi.'));
      setLoading(false);
    }
  };

  // ── Resend confirmation email ─────────────────────────────────────────────
  const handleResend = async () => {
    if (!formData.email || resending) return;
    setResending(true);
    await supabase.auth.resend({ type: 'signup', email: formData.email }).catch(() => {});
    setTimeout(() => setResending(false), 5000);
  };

  // ── Google Identity Services ─────────────────────────────────────────────
  // Sejak v2.9.28 tombol Google dirender oleh GIS langsung ke <div ref>. Callback
  // GIS memanggil resolveAndLogin via effect di atas; handler onClick terpisah
  // tidak lagi diperlukan. `signInWithGoogleIdToken` masih ada di service untuk
  // jalur mobile Capacitor legacy, tidak dipakai di sini.

  // ── Forgot password ───────────────────────────────────────────────────────
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError(null);
    const { error: e2 } = await supabase.auth.resetPasswordForEmail(formData.email, {
      redirectTo: `${window.location.origin}?reset=1`,
    });
    if (e2) { setError(e2.message); setLoading(false); return; }
    setMode('FORGOT_SENT'); setLoading(false);
  };

  // ── Email OTP — send (passwordless via Supabase built-in) ───────────────
  const handleSendEmailOtp = async () => {
    if (!formData.email) { setError(t('Enter your email first.', 'Masukkan email dulu.')); return; }
    setLoading(true); setError(null);
    await supabase.auth.signInWithOtp({
      email: formData.email,
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    });
    // Always move to verify screen — avoids email enumeration
    setMode('EMAIL_OTP_VERIFY'); setLoading(false);
  };

  // ── Email OTP — verify ───────────────────────────────────────────────────
  const handleVerifyEmailOtp = async (ev: React.FormEvent) => {
    ev.preventDefault(); setLoading(true); setError(null);
    resolvedRef.current = false;
    const { data, error: e } = await supabase.auth.verifyOtp({
      email: formData.email,
      token: otpCode,
      type: 'email',
    });
    if (e || !data.session?.user) {
      setError(e?.message ?? t('Invalid code. Try again.', 'Kode salah. Coba lagi.'));
      setLoading(false); return;
    }
    await resolveAndLogin(data.session.user);
  };

  // ── Reset password (after email link) ────────────────────────────────────
  const handleResetPassword = async (ev: React.FormEvent) => {
    ev.preventDefault(); setLoading(true); setError(null);
    // Bendera must_change_password dibersihkan dalam panggilan yang sama.
    // Kalau dipisah, kegagalan di antaranya meninggalkan akun yang sandinya
    // sudah baru tapi tetap terkunci di formulir ini.
    const { data: updated, error: e } = await supabase.auth.updateUser({
      password: newPassword,
      data: { must_change_password: false },
    });
    if (e) { setError(e.message); setLoading(false); return; }
    // Leave recovery mode before resolving the authenticated user, otherwise
    // the reset route would keep rendering this form after the password saves.
    window.history.replaceState({}, '', window.location.pathname);
    setError(null);
    // Pengguna dari updateUser dipakai lebih dulu: metadatanya sudah yang
    // terbaru, sementara sesi yang di-cache masih bisa membawa bendera lama
    // dan langsung memantulkan login kembali ke formulir ini.
    const refreshed = updated?.user ?? (await supabase.auth.getSession()).data.session?.user;
    if (refreshed) await resolveAndLogin(refreshed);
    setLoading(false);
  };

  if (showAgentOnboarding) {
    return (
      <AgentOnboarding
        lang={lang}
        onBack={() => setShowAgentOnboarding(false)}
        onSuccess={(agent) => onAuthSuccess({ ...agent, supabaseId: agent.id })}
      />
    );
  }

  // ── Role-aware brand configuration (Agent Apps /agapps vs Customer /custapp) ──
  const isAgentPortal = intendedRole === UserRole.AGENT;
  const isCustomerPortal = intendedRole === UserRole.CUSTOMER;

  const eyebrow = isAgentPortal
    ? t('SurePath Partner Portal', 'Portal Mitra & Agen Resmi')
    : isCustomerPortal
    ? t('SurePath Customer Portal', 'Portal Nasabah SurePath')
    : t('SurePath Digital Insurance', 'Asuransi Digital SurePath');

  const portalTitle = mode === 'REGISTER'
    ? (isAgentPortal
      ? t('Join as a SurePath Partner', 'Daftar sebagai Mitra SurePath')
      : t('Create your account', 'Buat akun kamu'))
    : mode === 'FORGOT_PASSWORD' || mode === 'FORGOT_SENT'
    ? t('Reset Password', 'Atur Ulang Password')
    : mode === 'RESET_PASSWORD'
    ? t('Create New Password', 'Buat Password Baru')
    : isAgentPortal
    ? t('Agent App Sign In', 'Masuk ke Agent App')
    : isCustomerPortal
    ? t('Customer Sign In', 'Masuk sebagai Nasabah')
    : t('Welcome back', 'Selamat datang kembali');

  const portalSubtitle = mode === 'REGISTER'
    ? t('Join SurePath and protect what matters, in a few easy steps.', 'Gabung dengan SurePath, lindungi yang penting dalam beberapa langkah mudah.')
    : isAgentPortal
    ? t('Manage quotes, policies, and real-time commissions from one place.', 'Kelola penawaran, terbit polis, dan pantau komisi secara real-time.')
    : t('Sign in to keep your protection moving forward.', 'Masuk untuk melanjutkan perlindungan dan pantau polis Anda.');

  const heroHeadline = isAgentPortal ? (
    <>
      {t('Grow your insurance', 'Tumbuhkan bisnis')}
      <br />
      <span className="text-ds-admin-lime">
        {t('business, faster.', 'asuransi Anda, lebih cepat.')}
      </span>
    </>
  ) : (
    <>
      {t('Smart protection', 'Perlindungan cerdas')}
      <br />
      <span className="text-ds-admin-lime">
        {t('without the paperwork.', 'tanpa proses rumit.')}
      </span>
    </>
  );

  const heroDescription = isAgentPortal
    ? t(
        'Issue 4-page quotation slips in seconds, track underwriting status, and withdraw commissions with complete transparency.',
        'Buat slip penawaran 4 halaman dalam hitungan detik, pantau underwriting, dan cairkan komisi secara transparan.',
      )
    : t(
        'Compare OJK-compliant rates, issue digital policies, and track claims in real time — all from your phone or desktop.',
        'Bandingkan tarif resmi OJK, terbitkan polis digital, dan pantau klaim real-time dari satu aplikasi terpadu.',
      );

  const features = isAgentPortal
    ? [
        {
          icon: <FileText size={17} />,
          title: t('Instant 4-page Quotation Slips', 'Slip Penawaran PDF instan'),
          desc: t('Calculate OJK rates, apply promo tiers, and share PDFs directly to clients.', 'Hitung tarif OJK, terapkan promo tier, dan kirim PDF langsung ke nasabah.'),
        },
        {
          icon: <Wallet size={17} />,
          title: t('Transparent Wallet & Commissions', 'Dompet & komisi transparan'),
          desc: t('Monitor every policy commission, override tier, and withdrawal status live.', 'Pantau komisi setiap polis, override jaringan, dan status pencairan secara live.'),
        },
        {
          icon: <ShieldCheck size={17} />,
          title: t('Real-time Policy & Claim Tracking', 'Pantau polis & klaim real-time'),
          desc: t('Follow every submission from survey photos to issued policy PDF.', 'Ikuti status pengajuan dari foto survey hingga polis PDF diterbitkan.'),
        },
      ]
    : [
        {
          icon: <Sparkles size={17} />,
          title: t('Instant OJK-compliant Quotes', 'Simulasi premi resmi OJK'),
          desc: t('Transparent coverage comparison across trusted Indonesian insurers.', 'Perbandingan perlindungan transparan dari mitra asuransi tepercaya.'),
        },
        {
          icon: <ShieldCheck size={17} />,
          title: t('Digital Policy Vault 24/7', 'Polis digital siap akses 24/7'),
          desc: t('Download certificates, endorsements, and renewal reminders anytime.', 'Unduh e-polis, endorsemen, dan pengingat perpanjangan kapan saja.'),
        },
        {
          icon: <FileText size={17} />,
          title: t('Guided Claims & Live Status', 'Pengajuan klaim terpandu'),
          desc: t('Submit incident photos and monitor every step directly in the app.', 'Unggah bukti kejadian dan pantau progres klaim langsung dari aplikasi.'),
        },
      ];

  const sessionLabel = isAgentPortal
    ? 'Agent Session'
    : isCustomerPortal
    ? 'Customer Session'
    : 'SurePath Session';

  const inputCls = `${LOGIN_INPUT_CLS} pl-11 pr-4`;
  const handleCapsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(Boolean(e.getModifierState?.('CapsLock')));
  };

  const viewKey = mode === 'LOGIN' || mode === 'REGISTER' ? 'AUTH_MAIN' : mode;

  return (
    <LoginSplitShell
      eyebrow={eyebrow}
      portalTitle={portalTitle}
      portalSubtitle={portalSubtitle}
      heroHeadline={heroHeadline}
      heroDescription={heroDescription}
      features={features}
      sessionLabel={sessionLabel}
      brandMark={<SurePathLogo className="w-8 h-8 object-contain" />}
      maxWidthClass="max-w-[440px]"
      cardFooter={
        <>
          <p className="inline-flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.22em] text-slate-400">
            <Shield size={11} className="text-ds-admin-forest" />
            {t('SurePath · Secure connection', 'SurePath · Koneksi aman')}
          </p>
          <div className="flex flex-wrap gap-1.5 justify-center">
            <OjkBadge />
            <EncryptionBadge />
          </div>
        </>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={viewKey}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={reduceMotion ? { duration: 0.01 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Check-email screen */}
          {mode === 'CHECK_EMAIL' && (
            <div className="text-center space-y-5 py-2">
              <div className="w-16 h-16 rounded-2xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center mx-auto">
                <CheckCircle2 size={30} />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 mb-1">{t('Check Your Email', 'Cek Email Kamu')}</h3>
                <p className="text-sm text-slate-500">
                  {t('We sent a confirmation link to ', 'Kami kirim link konfirmasi ke ')}
                  <span className="text-ds-admin-forest font-bold">{formData.email}</span>.
                  {t(' Click it to activate your account.', ' Klik untuk mengaktifkan akunmu.')}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => { triggerAdminRipple(e); void handleResend(); }}
                disabled={resending}
                className="adm-ripple adm-press w-full py-3.5 rounded-2xl font-bold text-xs uppercase tracking-widest text-ds-admin-forest bg-ds-admin-lime-tint/70 border border-ds-admin-forest/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RefreshCw size={13} className={resending ? 'animate-spin' : ''} />
                {resending ? t('Sent!', 'Terkirim!') : t('Resend Email', 'Kirim Ulang Email')}
              </button>
              <button
                type="button"
                onClick={() => setMode('LOGIN')}
                className="adm-press w-full h-10 rounded-xl text-slate-500 font-semibold text-sm hover:text-ds-admin-forest transition-colors"
              >
                {t('Back to Login', 'Kembali ke Login')}
              </button>
            </div>
          )}

          {/* Forgot password — enter email */}
          {mode === 'FORGOT_PASSWORD' && (
            <div className="space-y-5">
              <p className="text-xs sm:text-sm text-slate-600 text-center leading-relaxed">
                {t('Enter your email and we will send a reset link.', 'Masukkan email kamu, kami kirim link reset.')}
              </p>
              <form onSubmit={handleForgotPassword} className="space-y-3.5">
                <div className="relative">
                  <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                  <input
                    required
                    type="email"
                    aria-label={t('Email address', 'Alamat email')}
                    placeholder="email@contoh.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className={inputCls}
                  />
                </div>
                {error && (
                  <p role="alert" className="adm-shake text-rose-600 text-xs font-bold">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  onClick={(e) => triggerAdminRipple(e)}
                  className="adm-ripple adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.14em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
                  style={{ ...LOGIN_CTA_STYLE, ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)' }}
                >
                  {loading
                    ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <>{t('Send Reset Link', 'Kirim Link Reset')}<ArrowRight size={14} /></>}
                </button>
              </form>
              <button
                type="button"
                onClick={() => { setMode('LOGIN'); setError(null); }}
                className="adm-press w-full h-10 rounded-xl text-slate-500 font-semibold text-sm hover:text-ds-admin-forest transition-colors"
              >
                {t('Back', 'Kembali')}
              </button>
            </div>
          )}

          {/* Forgot password — sent */}
          {mode === 'FORGOT_SENT' && (
            <div className="text-center space-y-5 py-2">
              <div className="w-16 h-16 rounded-2xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center mx-auto">
                <CheckCircle2 size={30} />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 mb-1">{t('Check Your Email', 'Cek Email Kamu')}</h3>
                <p className="text-sm text-slate-500">
                  {t('Password reset link sent to ', 'Link reset dikirim ke ')}
                  <span className="text-ds-admin-forest font-bold">{formData.email}</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setMode('LOGIN'); setError(null); }}
                className="adm-press w-full h-10 rounded-xl text-slate-500 font-semibold text-sm hover:text-ds-admin-forest transition-colors"
              >
                {t('Back to Login', 'Kembali ke Login')}
              </button>
            </div>
          )}

          {/* Email OTP — verify */}
          {mode === 'EMAIL_OTP_VERIFY' && (
            <div className="space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center mx-auto">
                <Mail size={26} />
              </div>
              <div className="text-center">
                <h3 className="text-xl font-black text-slate-900 mb-1">{t('Check Your Email', 'Cek Email Kamu')}</h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  {t('Enter the 6-digit code sent to ', 'Masukkan kode 6 digit yang dikirim ke ')}
                  <span className="text-ds-admin-forest font-bold">{formData.email}</span>.<br />
                  {t('Or click the link in the email.', 'Atau klik link di email.')}
                </p>
              </div>
              <form onSubmit={handleVerifyEmailOtp} className="space-y-3.5">
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label={t('6-digit code', 'Kode 6 digit')}
                  maxLength={6}
                  placeholder="· · · · · ·"
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  className="sp-login-field w-full text-center py-4 rounded-2xl outline-none text-2xl font-black tracking-[0.5em] text-slate-900 placeholder:text-slate-300"
                />
                {error && (
                  <p role="alert" className="adm-shake text-rose-600 text-xs font-bold text-center">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading || otpCode.length < 6}
                  onClick={(e) => triggerAdminRipple(e)}
                  className="adm-ripple adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.14em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
                  style={{ ...LOGIN_CTA_STYLE, ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)' }}
                >
                  {loading
                    ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <>{t('Verify & Sign In', 'Verifikasi & Masuk')}<ArrowRight size={14} /></>}
                </button>
              </form>
              <button
                type="button"
                onClick={(e) => { triggerAdminRipple(e); void handleSendEmailOtp(); setOtpCode(''); }}
                disabled={loading}
                className="adm-ripple adm-press w-full py-3 bg-emerald-950/5 border border-emerald-950/10 rounded-2xl font-bold text-2xs uppercase tracking-widest text-slate-600 hover:bg-emerald-950/10 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                {t('Resend Code', 'Kirim Ulang Kode')}
              </button>
              <button
                type="button"
                onClick={() => { setMode('LOGIN'); setError(null); setOtpCode(''); }}
                className="adm-press w-full h-10 rounded-xl text-slate-500 font-semibold text-sm hover:text-ds-admin-forest transition-colors"
              >
                {t('Back to Login', 'Kembali ke Login')}
              </button>
            </div>
          )}

          {/* Reset password (from email link) */}
          {mode === 'RESET_PASSWORD' && (
            <div className="space-y-5">
              <p className="text-xs sm:text-sm text-slate-600 text-center leading-relaxed">
                {t('Choose a strong new password (min 6 characters).', 'Masukkan password baru yang kuat (minimal 6 karakter).')}
              </p>
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                <div className="relative">
                  <KeyRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                  <input
                    required
                    type={showNewPass ? 'text' : 'password'}
                    placeholder={t('New password (min 6 chars)', 'Password baru (min 6 karakter)')}
                    aria-label={t('New password', 'Password baru')}
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={e => setNewPass(e.target.value)}
                    className={`${LOGIN_INPUT_CLS} pl-11 pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    aria-label={showNewPass ? t('Hide password', 'Sembunyikan kata sandi') : t('Show password', 'Tampilkan kata sandi')}
                    className="adm-press absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-ds-admin-forest transition-colors"
                  >
                    {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {error && (
                  <p role="alert" className="adm-shake text-rose-600 text-xs font-bold">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  onClick={(e) => triggerAdminRipple(e)}
                  className="adm-ripple adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.14em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
                  style={{ ...LOGIN_CTA_STYLE, ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)' }}
                >
                  {loading
                    ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <>{t('Save Password', 'Simpan Password')}<ArrowRight size={14} /></>}
                </button>
              </form>
            </div>
          )}

          {/* Main LOGIN / REGISTER view */}
          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div className="space-y-5">
              {/* Sliding-pill tab switcher — aligned with Admin forest emerald */}
              <div
                role="tablist"
                aria-label={t('Sign in or register', 'Masuk atau daftar')}
                className="relative flex bg-slate-100/90 p-1 rounded-2xl border border-emerald-950/10"
              >
                <div
                  aria-hidden
                  className="absolute top-1 bottom-1 rounded-xl transition-all duration-300 ease-out pointer-events-none bg-ds-admin-forest shadow-sm"
                  style={{
                    left: mode === 'LOGIN' ? '4px' : '50%',
                    right: mode === 'LOGIN' ? '50%' : '4px',
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'LOGIN'}
                  onClick={(e) => { triggerAdminRipple(e); setMode('LOGIN'); setError(null); }}
                  className={`adm-ripple relative flex-1 py-2.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-colors duration-200 ${
                    mode === 'LOGIN' ? 'text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t('Sign In', 'Masuk')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'REGISTER'}
                  onClick={(e) => { triggerAdminRipple(e); setMode('REGISTER'); setRegRole(intendedRole ?? null); setError(null); }}
                  className={`adm-ripple relative flex-1 py-2.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-colors duration-200 ${
                    mode === 'REGISTER' ? 'text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t('Register', 'Daftar')}
                </button>
              </div>

              <form onSubmit={mode === 'LOGIN' ? handleLogin : handleRegister} className="space-y-3.5">
                {mode === 'REGISTER' && (
                  <>
                    <div className="relative">
                      <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                      <input
                        required
                        placeholder={t('Full Name', 'Nama Lengkap')}
                        aria-label={t('Full name', 'Nama lengkap')}
                        autoComplete="name"
                        className={inputCls}
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      />
                    </div>
                    {intendedRole ? (
                      <p className="rounded-xl border border-ds-admin-forest/15 bg-ds-admin-lime-tint/50 px-3.5 py-2.5 text-xs font-semibold text-ds-admin-forest">
                        Akun ini akan dibuat sebagai {intendedRole === UserRole.AGENT ? 'Mitra' : 'Nasabah'} sesuai aplikasi yang kamu pilih.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={(e) => { triggerAdminRipple(e); setRegRole(UserRole.CUSTOMER); }}
                          aria-pressed={regRole === UserRole.CUSTOMER}
                          className={`adm-ripple adm-press py-3 rounded-2xl text-2xs font-black uppercase tracking-wider border transition-all flex items-center justify-center gap-2 ${
                            regRole === UserRole.CUSTOMER
                              ? 'border-ds-admin-forest bg-ds-admin-lime-tint/60 text-ds-admin-forest'
                              : 'border-emerald-950/10 bg-white text-slate-600 hover:border-ds-admin-forest/40 hover:text-ds-admin-forest'
                          }`}
                        >
                          <Smartphone size={14} /> {t('Customer', 'Nasabah')}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { triggerAdminRipple(e); setRegRole(UserRole.AGENT); }}
                          aria-pressed={regRole === UserRole.AGENT}
                          className={`adm-ripple adm-press py-3 rounded-2xl text-2xs font-black uppercase tracking-wider border transition-all flex items-center justify-center gap-2 ${
                            regRole === UserRole.AGENT
                              ? 'border-ds-admin-forest bg-ds-admin-lime-tint/60 text-ds-admin-forest'
                              : 'border-emerald-950/10 bg-white text-slate-600 hover:border-ds-admin-forest/40 hover:text-ds-admin-forest'
                          }`}
                        >
                          <Briefcase size={14} /> {t('Partner', 'Mitra')}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* Email */}
                <div className="relative">
                  <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                  <input
                    required
                    type="email"
                    aria-label={t('Email address', 'Alamat email')}
                    autoComplete="email"
                    placeholder="email@contoh.com"
                    className={inputCls}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>

                {/* Password */}
                <div>
                  <div className="relative">
                    <KeyRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                    <input
                      required
                      type={showPass ? 'text' : 'password'}
                      aria-label={t('Password', 'Kata sandi')}
                      autoComplete={mode === 'LOGIN' ? 'current-password' : 'new-password'}
                      placeholder="Password"
                      minLength={mode === 'REGISTER' ? 6 : 1}
                      className={`${LOGIN_INPUT_CLS} pl-11 pr-11`}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      onKeyUp={handleCapsCheck}
                      onKeyDown={handleCapsCheck}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      aria-label={showPass ? t('Hide password', 'Sembunyikan kata sandi') : t('Show password', 'Tampilkan kata sandi')}
                      aria-pressed={showPass}
                      className="adm-press absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-ds-admin-forest transition-colors"
                    >
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {capsLockOn && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-2xs font-bold text-amber-700 px-1">
                      <ShieldAlert size={12} /> {t('Caps Lock is on', 'Caps Lock sedang aktif')}
                    </p>
                  )}
                </div>

                {mode === 'REGISTER' && !regRole && (
                  <p className="text-xs text-amber-700 font-semibold px-1" role="status">
                    {t('Select Nasabah or Mitra to continue.', 'Pilih Nasabah atau Mitra untuk melanjutkan.')}
                  </p>
                )}
                {mode === 'REGISTER' && formData.password.length > 0 && formData.password.length < 6 && (
                  <p className="text-xs text-amber-700 font-semibold px-1" role="status">
                    {t('Password must be at least 6 characters', 'Password minimal 6 karakter')}
                  </p>
                )}

                {mode === 'LOGIN' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => { setMode('FORGOT_PASSWORD'); setError(null); }}
                      className="py-1 text-2xs font-bold text-slate-500 hover:text-ds-admin-forest transition-colors uppercase tracking-wider"
                    >
                      {t('Forgot password?', 'Lupa password?')}
                    </button>
                  </div>
                )}

                {(error || externalError) && (
                  <div
                    key={error ?? externalError}
                    role="alert"
                    className="adm-shake flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-semibold"
                  >
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-500" />
                    <span className="leading-relaxed">{error ?? externalError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || (mode === 'REGISTER' && !regRole)}
                  onClick={(e) => triggerAdminRipple(e)}
                  className="adm-ripple adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.16em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
                  style={{ ...LOGIN_CTA_STYLE, ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)' }}
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      {mode === 'LOGIN'
                        ? t('Sign In', 'Masuk')
                        : regRole === UserRole.AGENT
                          ? t('Continue to Partner Setup', 'Lanjut ke Setup Mitra')
                          : regRole === UserRole.CUSTOMER
                            ? t('Create Account', 'Buat Akun')
                            : t('Choose Account Type', 'Pilih Tipe Akun')}
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>

              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-emerald-950/10" />
                  <span className="text-2xs font-bold text-slate-400 uppercase tracking-[0.16em] whitespace-nowrap">
                    {mode === 'REGISTER' ? t('Or register with', 'Atau daftar dengan') : t('Or continue with', 'Atau lanjutkan dengan')}
                  </span>
                  <div className="flex-1 h-px bg-emerald-950/10" />
                </div>

                {/* v2.9.28: tombol resmi Google (GIS renderButton) langsung di halaman */}
                <div
                  ref={googleButtonRef}
                  className="w-full h-12 flex items-center justify-center"
                  aria-label={mode === 'REGISTER' ? t('Sign up with Google', 'Daftar dengan Google') : t('Continue with Google', 'Lanjut dengan Google')}
                />

                {mode === 'LOGIN' && (
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); void handleSendEmailOtp(); }}
                    disabled={loading}
                    className="adm-ripple adm-press w-full py-3 rounded-2xl flex items-center justify-center gap-2.5 text-ds-admin-forest bg-ds-admin-lime-tint/55 border border-ds-admin-forest/15 hover:bg-ds-admin-lime-tint/85 disabled:opacity-50 transition-colors"
                  >
                    <Mail size={15} />
                    <span className="text-2xs font-black uppercase tracking-widest">{t('Email OTP / Magic Link', 'OTP Email / Magic Link')}</span>
                  </button>
                )}

                {mode === 'LOGIN' && (
                  <a
                    href="/b2bapps"
                    className="adm-press w-full py-3 rounded-2xl flex items-center justify-center gap-2 text-slate-500 hover:text-ds-admin-forest border border-dashed border-emerald-950/15 hover:border-ds-admin-forest/40 transition-colors"
                  >
                    <Building2 size={14} />
                    <span className="text-2xs font-bold uppercase tracking-widest">{t('Corporate / B2B Portal', 'Portal Korporat (B2B)')}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </LoginSplitShell>
  );
};

export default AuthGate;
