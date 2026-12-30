import React, { useState, useEffect, useRef } from 'react';
import {
  Eye, EyeOff, Mail, KeyRound, User,
  AlertCircle, Smartphone, Briefcase,
  ArrowRight, Shield, CheckCircle2, Building2,
  FileText, ShieldCheck, Sparkles, ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SurePathLogo } from './Navbar';
import { Language, UserRole } from '../types';
import { supabase } from '../services/supabaseService';
import { displayNameFor, isGoogleOnly, loadSignInProfile } from '../services/signInProfile';
import { callGateway, callPublicGateway } from '../services/db';
import { initializeGoogleButton, isGoogleSignInConfigured } from '../services/googleAuth';
import { claimPortalViewportLock, isNativeShell } from '../services/appViewport';
import { isUntrustedEmail } from '../supabase/functions/_shared/trust';
import AgentOnboarding from './agent/AgentOnboarding';
import { PartnerEmailSent, PartnerForgot, PartnerLogin, PartnerReset } from './agent/auth/PartnerViews';
import { forgetPartner, heldSignup, holdSignup, readPartner, releaseSignup, rememberPartner, type PartnerSignInWay } from './agent/auth/partnerDevice';
import { OjkBadge, EncryptionBadge } from './ui';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from './shared/LoginSplitShell';
import { triggerAdminRipple } from './admin/dashboard/ui';
import EmailCodeEntry from './shared/EmailCodeEntry';
import {
  isPasswordAcceptable, linkProblemMessage, passwordRules, readRecoveryUrl, resetPasswordErrorMessage,
} from '../services/passwordRecovery';
import { signupConsentFields, MIN_ACCOUNT_AGE } from '../services/signupConsent';
import { isCustomerPortalOpen } from '../services/customerPortal';
import { CODE_REASON, noteSignup, reasonFrom, type SignupReason, type SignupStep, type SignupWay } from '../services/signupLog';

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
  /**
   * Hanya formulir masuk, tanpa jalan mendaftar: dipakai /hapus-akun selama
   * portal nasabah ditutup, supaya akun yang sudah ada tetap bisa dihapus.
   */
  signInOnly?: { title: string; subtitle: string; onBack: () => void };
}

const AuthGate: React.FC<AuthGateProps> = ({
  onAuthSuccess,
  initialLang = Language.ID,
  initialMode = 'LOGIN',
  externalError = null,
  onDismissExternalError,
  onNeedsRoleSelection,
  intendedRole,
  signInOnly,
}) => {
  type AuthMode = 'LOGIN' | 'REGISTER' | 'CHECK_EMAIL' | 'FORGOT_PASSWORD' | 'FORGOT_SENT' | 'EMAIL_OTP_VERIFY' | 'RESET_PASSWORD';
  const reduceMotion = useReducedMotion();
  // v2.81.0: Apps Mitra punya tampilan sendiri (agent/auth). Aturan masuk,
  // daftar, dan atur ulang di berkas ini tetap satu untuk semua aplikasi.
  const isAgentPortal = intendedRole === UserRole.AGENT;
  const isCustomerPortal = intendedRole === UserRole.CUSTOMER;
  // Mitra yang kembali dari aplikasi email melanjutkan pendaftarannya.
  const [resumeSignup] = useState(() => isAgentPortal && heldSignup() !== null);
  const firstMode = (resumeSignup && initialMode === 'LOGIN' ? 'REGISTER' : initialMode) as AuthMode;
  const [mode, setMode] = useState<AuthMode>(firstMode);
  const [showPass, setShowPass]     = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [lang]                      = useState<Language>(initialLang);
  const [regRole, setRegRole]       = useState<UserRole | null>(intendedRole ?? null);
  // Nama depan dan email mitra yang terakhir masuk di HP ini (tanpa kata sandi).
  const [partner, setPartner]       = useState(() => (isAgentPortal ? readPartner() : null));
  const [formData, setFormData]     = useState({ name: '', email: partner?.email ?? '', password: '' });
  const [showAgentOnboarding, setShowAgentOnboarding] = useState(false);
  const [signupAgreed, setSignupAgreed] = useState(false);
  const [newPassword, setNewPass]   = useState('');
  const [confirmPassword, setConfirmPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  // v2.25.0 — akun yang sedang diatur ulang (dari sesi pemulihan) dan tanda sukses.
  const [resetEmail, setResetEmail] = useState<string | null>(null);
  const [resetSaved, setResetSaved] = useState(false);
  // v2.93.0 — kata sandi mitra ditolak: tawarkan Google dan kode email di
  // tempat yang sama, untuk semua orang, tanpa menyebut akun mana yang terdaftar.
  const [rejected, setRejected] = useState(false);
  // Akun mitra yang emailnya belum diverifikasi, ditemukan saat masuk.
  const [verify, setVerify] = useState<{ email: string; problem: string | null } | null>(null);
  // Cara masuk yang baru saja dipakai, untuk layar "Halo lagi" berikutnya.
  const wayRef = useRef<PartnerSignInWay | null>(null);

  // Prevents double-resolution when both direct call and onAuthStateChange fire
  const resolvedRef = useRef(false);
  // v2.22.0 — mode terkini untuk listener auth (closure-nya dibuat sekali).
  // Kode atur-ulang di layar FORGOT_SENT harus berakhir di formulir kata
  // sandi baru, tidak pernah langsung masuk aplikasi.
  const modeRef = useRef<AuthMode>(firstMode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  // Layar masuk tidak bisa di-zoom, juga saat dibuka dari tautan reset di alamat situs.
  useEffect(() => claimPortalViewportLock(), []);
  // v2.99.0 — log pendaftaran Apps Mitra: langkah dan alasannya saja, tanpa yang diketik.
  const note = (step: SignupStep, way?: SignupWay, reason?: SignupReason) => { if (isAgentPortal) noteSignup(step, { way, reason }); };
  useEffect(() => { note('open'); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // v2.9.28 — host untuk tombol Google resmi (GIS renderButton). Dipakai
  // hanya pada mode LOGIN/REGISTER — mode CHECK_EMAIL / RESET / dsb. tidak
  // menampilkan slot Google. Disimpan sebagai state (v2.81.0): slotnya bisa
  // hilang dan muncul lagi di mode yang sama (pendaftaran mitra langkah 1 dan 2).
  const [googleHost, setGoogleHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => { setMode(firstMode); }, [firstMode]);
  useEffect(() => { if (intendedRole) setRegRole(intendedRole); }, [intendedRole]);

  // v2.9.28 — mount/unmount Google button sesuai mode. Re-mount saat mode
  // berubah ke LOGIN/REGISTER (slot muncul kembali di DOM) sehingga GIS
  // mengenali container-nya. Teks tombol ikut berganti "signin_with" ↔
  // "signup_with" menyesuaikan konteks.
  useEffect(() => {
    if (mode !== 'LOGIN' && mode !== 'REGISTER') return;
    const host = googleHost;
    if (!host) return;
    // Reset host sebelum mount ulang (GIS menambahkan child; re-mount tanpa
    // reset akan menumpuk tombol).
    host.innerHTML = '';
    const cleanup = initializeGoogleButton(host, {
      onCredential: async (result) => {
        if (result.error || !result.data?.user) {
          note('refused', 'google', 'google_failed');
          setError(t('Login Google gagal. Coba lagi.', 'Google login failed. Please try again.'));
          return;
        }
        setLoading(true);
        setError(null);
        // Tanpa mengulang dari awal: pendengar sesi mungkin sudah memprosesnya.
        await resolveAndLogin(result.data.user);
      },
      onChosen: () => { wayRef.current = 'google'; note('choose', 'google'); },
      onError: (err) => {
        note('refused', 'google', 'google_failed');
        setError(err.message || t('Login Google gagal. Coba lagi.', 'Google login failed. Please try again.'));
      },
    }, {
      text: mode === 'REGISTER' && !isAgentPortal ? 'signup' : 'continue_with',
    });
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, googleHost]);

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
  // The lookup and, for a brand-new account, the profile creation live in
  // services/signInProfile.ts, shared with App.tsx. The role comes from the
  // signup metadata (it survives the email round trip) or, for Google and
  // email codes, from the app that was opened. Without either, nothing is
  // guessed: the parent shows the role picker.
  const buildUserObj = async (
    user: any,
  ): Promise<{ user: any } | { needsRoleSelection: true } | { customerClosed: true } | { transientError: string }> => {
    const entry = isAgentPortal ? 'AGENT' : isCustomerPortal ? 'CUSTOMER' : null;
    const res = await loadSignInProfile(user, entry);
    if (res.kind === 'choose-role') return { needsRoleSelection: true };
    if (res.kind === 'customer-closed') return { customerClosed: true };
    if (res.kind === 'unavailable') return { transientError: res.reason };
    return { user: { ...shapeUser(res.profile, user), isNew: res.created } };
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
      setResetEmail(user?.email ?? null);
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
        if (isAgentPortal && outcome.user.role === UserRole.AGENT) {
          rememberPartner({ ...outcome.user, via: wayRef.current ?? (isGoogleOnly(user) ? 'google' : 'email') });
        }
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
            name: displayNameFor(user),
            email: user.email ?? '',
          });
        } else {
          setError(t('Could not finish sign-up. Please try again.', 'Pendaftaran belum selesai. Coba lagi ya.'));
        }
        return;
      }

      if ('customerClosed' in outcome) {
        // Email ini belum punya akun, dan portal nasabah sedang ditutup.
        resolvedRef.current = false;
        setLoading(false);
        setError(t(
          'This email has no SurePath account, and customer sign-up is closed for now.',
          'Email ini belum punya akun SurePath, dan pendaftaran nasabah sedang ditutup sementara.',
        ));
        await supabase.auth.signOut().catch(() => {});
        return;
      }

      // Transient failure. Never sign the user in under a guessed role —
      // a wrong role here writes the wrong row and is not self-correcting.
      console.error('resolveAndLogin: profile unavailable:', outcome.transientError);
      note('refused', undefined, reasonFrom(outcome.transientError));
      resolvedRef.current = false;
      setLoading(false);
      setError(t(
        'Could not load your profile. Check your connection and try again.',
        'Profil tidak bisa dimuat. Cek koneksi, lalu coba lagi.',
      ));
    } catch (e: any) {
      resolvedRef.current = false;
      setLoading(false);
      console.error('resolveAndLogin error:', e);
      setError(t(
        'Could not load your profile. Check your connection and try again.',
        'Profil tidak bisa dimuat. Cek koneksi, lalu coba lagi.',
      ));
    }
  };

  // ── Handle email confirmation redirect + auth state changes ───────────────
  useEffect(() => {
    // Password recovery must stay on the reset form instead of resolving the
    // recovery session as a normal app login.
    const { isRecovery: isPasswordRecovery, problem: linkProblem } =
      readRecoveryUrl(window.location.search, window.location.hash);

    // v2.25.0 — tautan reset yang sudah dipakai/kedaluwarsa kembali dengan
    // #error=...&error_code=otp_expired. Dulu formulir tetap tampil lalu gagal
    // dengan "Auth session missing"; kini langsung ke "minta tautan baru".
    const showLinkProblem = (problem: 'expired' | 'invalid') => {
      window.history.replaceState({}, '', `${window.location.pathname}?reset=1`);
      setMode('FORGOT_PASSWORD');
      setError(linkProblemMessage(problem, lang === Language.EN));
    };

    if (linkProblem) showLinkProblem(linkProblem);
    else if (isPasswordRecovery) setMode('RESET_PASSWORD');

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user && !isPasswordRecovery) resolveAndLogin(session.user);
      if (isPasswordRecovery && !linkProblem) {
        // Sesi pemulihan hanya ada bila tautan unik akun itu sah.
        if (session?.user) setResetEmail(session.user.email ?? null);
        else if (modeRef.current === 'RESET_PASSWORD') showLinkProblem('expired');
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setResetEmail(session?.user?.email ?? null);
        setError(null);
        setMode('RESET_PASSWORD');
        return;
      }
      if (event === 'SIGNED_IN' && modeRef.current === 'FORGOT_SENT') {
        setResetEmail(session?.user?.email ?? null);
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
    setRejected(false);
    onDismissExternalError?.(); // clear stale banner once user retries
    resolvedRef.current = false; // reset for new attempt
    wayRef.current = 'email';
    note('choose', 'password');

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
        // Kata sandinya benar, emailnya belum diverifikasi: tuntaskan di sini
        // dengan kode baru, tanpa mendaftar ulang.
        if (isAgentPortal && msg.includes('Email not confirmed')) {
          note('refused', 'password', 'unverified');
          const address = formData.email.trim().toLowerCase();
          const problem = await handleResend().catch(() => t('Could not send the code. Check your connection.', 'Kode gagal dikirim. Cek koneksi Anda.'));
          holdSignup(address);
          setVerify({ email: address, problem });
          setMode('CHECK_EMAIL');
          setLoading(false);
          return;
        }
        if (isAgentPortal && msg.includes('Invalid login credentials')) {
          // HP yang terakhir masuk lewat Google: kemungkinan besar akunnya tidak punya kata sandi.
          note('refused', 'password', readPartner()?.via === 'google' ? 'password_google' : 'password');
          setRejected(true);
          setError(t('The email or password does not match.', 'Email atau kata sandi tidak cocok.'));
          setLoading(false);
          return;
        }
        note('refused', 'password', reasonFrom(msg));
        const friendlyError = msg.includes('Email not confirmed')
          ? t('Please confirm your email first. Check your inbox.', 'Emailnya belum dikonfirmasi. Cek kotak masuk dulu.')
          : msg.includes('Invalid login credentials')
          ? t('Email or password is incorrect.', 'Email atau kata sandi salah.')
          : msg || t('Login failed. Please try again.', 'Login gagal. Coba lagi.');
        setError(friendlyError);
        setLoading(false);
        return;
      }

      // Resolve directly — onAuthStateChange may also fire but resolvedRef prevents double-call
      await resolveAndLogin(data.user);
    } catch (e: any) {
      note('refused', 'password', reasonFrom(e?.message));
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
    if (!isCustomerPortalOpen()) {
      setError(t('Customer sign-up is closed for now.', 'Pendaftaran nasabah sedang ditutup sementara.'));
      return;
    }
    // Tolak domain yang tidak dapat menerima email SEBELUM akun dibuat, supaya
    // tidak meninggalkan akun auth yatim. 11 Sep 2026 sebuah akun mendaftar
    // dengan @example.com dan langsung berstatus terkonfirmasi, karena
    // auto-confirm menyala di Supabase Auth.
    if (!isPasswordAcceptable(formData.password)) {
      setError(t(
        'Use at least 8 characters with letters and numbers.',
        'Gunakan minimal 8 karakter dengan huruf dan angka.',
      ));
      return;
    }
    if (!signupAgreed) {
      setError(t(
        `Tick the box to confirm you are at least ${MIN_ACCOUNT_AGE} and agree to the Terms and Privacy Policy.`,
        `Centang kotak untuk menyatakan usia minimal ${MIN_ACCOUNT_AGE} tahun dan menyetujui S&K serta Kebijakan Privasi.`,
      ));
      return;
    }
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

      // v2.18.6 — lewat gateway (Resend), bukan supabase.auth.signUp: surat
      // konfirmasi bawaan Supabase dikirim lewat SMTP bawaan tanpa SMTP
      // kustom dan tidak sampai ke pendaftar. Gateway membuat akun dan
      // tautan aktivasi, lalu mengirim email `signup-verify` lewat Resend.
      // Jawaban selalu generik (email terdaftar → tautan masuk dikirim),
      // supaya formulir ini tidak bisa dipakai menebak email terdaftar.
      const { error: regErr } = await callPublicGateway('register_with_email', {
        email: formData.email.trim(),
        password: formData.password,
        data: { name: formData.name, role: regRole, referral_code: refCode, ...signupConsentFields() },
      });
      if (regErr) {
        setError(regErr);
        setLoading(false);
        return;
      }
      setMode('CHECK_EMAIL');
      setLoading(false);
    } catch (e: any) {
      setError(e?.message || t('Registration failed. Please try again.', 'Registrasi gagal. Coba lagi.'));
      setLoading(false);
    }
  };

  // ── Resend confirmation email ─────────────────────────────────────────────
  // v2.18.6 — kirim ulang lewat gateway (Resend), bukan supabase.auth.resend.
  // v2.22.0 — jeda 60 detik di EmailCodeEntry; galat (mis. batas per jam)
  // dikembalikan supaya tampil di layar, bukan ditelan.
  const handleResend = async (): Promise<string | null> => {
    if (!formData.email) return t('Enter your email first.', 'Masukkan email dulu.');
    const { error: e } = await callPublicGateway('resend_signup_verification', { email: formData.email.trim(), role: regRole });
    return e ?? null;
  };

  const resendLoginLink = async (): Promise<string | null> => {
    const { error: e } = await callPublicGateway('request_email_login_link', { email: formData.email.trim() });
    return e ?? null;
  };

  const resendResetLink = async (): Promise<string | null> => {
    const { error: e } = await callPublicGateway('request_password_reset', { email: formData.email.trim() });
    return e ?? null;
  };

  // ── Google Identity Services ─────────────────────────────────────────────
  // Sejak v2.9.28 tombol Google dirender oleh GIS langsung ke <div ref>. Callback
  // GIS memanggil resolveAndLogin via effect di atas; handler onClick terpisah
  // tidak lagi diperlukan. `signInWithGoogleIdToken` masih ada di service untuk
  // jalur mobile Capacitor legacy, tidak dipakai di sini.

  // ── Forgot password ───────────────────────────────────────────────────────
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError(null);
    // v2.18.3 — lewat gateway (Resend), bukan resetPasswordForEmail: SMTP
    // bawaan Supabase Auth tidak mengirimkan surat reset dengan andal.
    const { error: e2 } = await callPublicGateway('request_password_reset', { email: formData.email.trim() });
    if (e2) { setError(e2); setLoading(false); return; }
    setMode('FORGOT_SENT'); setLoading(false);
  };

  // ── Email login — tautan sekali pakai lewat Resend (v2.18.5) ────────────
  // Dulu memakai `supabase.auth.signInWithOtp`, yang mengirim lewat SMTP
  // bawaan Supabase Auth — tidak andal (audit email 11 Des 2026 menemukan
  // surat tidak sampai). Kini gateway membuat tautan magic-link dan
  // mengirimnya lewat Resend; tidak ada kode 6 digit untuk dimasukkan.
  const handleSendEmailOtp = async () => {
    if (!formData.email) { setError(t('Enter your email first.', 'Masukkan email dulu.')); return; }
    setLoading(true); setError(null);
    note('choose', 'code');
    const { error: e } = await callPublicGateway('request_email_login_link', { email: formData.email.trim() });
    if (e) { note('refused', 'code', reasonFrom(e)); setError(e); setLoading(false); return; }
    note('code', 'code');
    // Respons seragam supaya tidak membocorkan apakah email terdaftar.
    setMode('EMAIL_OTP_VERIFY'); setLoading(false);
  };

  // ── Email OTP — verify ───────────────────────────────────────────────────
    // ── Reset password (after email link) ────────────────────────────────────
  const handleResetPassword = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (loading || resetSaved) return;
    const en = lang === Language.EN;
    if (!isPasswordAcceptable(newPassword)) {
      setError(t(
        'Use at least 8 characters with letters and numbers.',
        'Pakai minimal 8 karakter berisi huruf dan angka.',
      ));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('The two passwords do not match.', 'Kedua kata sandi belum sama.'));
      return;
    }
    setLoading(true); setError(null);
    // Bendera must_change_password dibersihkan dalam panggilan yang sama.
    // Kalau dipisah, kegagalan di antaranya meninggalkan akun yang sandinya
    // sudah baru tapi tetap terkunci di formulir ini.
    const { data: updated, error: e } = await supabase.auth.updateUser({
      password: newPassword,
      data: { must_change_password: false },
    });
    if (e) { setError(resetPasswordErrorMessage(e, en)); setLoading(false); return; }
    // v2.25.0 — sandi lama mungkin diketahui orang lain (itulah alasan
    // reset): keluarkan sesi akun ini di perangkat lain. Sesi di perangkat ini
    // tetap. Gagal di sini tidak membatalkan sandi yang sudah tersimpan.
    try { await supabase.auth.signOut({ scope: 'others' }); } catch { /* best-effort */ }
    // Leave recovery mode before resolving the authenticated user, otherwise
    // the reset route would keep rendering this form after the password saves.
    window.history.replaceState({}, '', window.location.pathname);
    setNewPass(''); setConfirmPass('');
    setResetSaved(true);
    // Pengguna dari updateUser dipakai lebih dulu: metadatanya sudah yang
    // terbaru, sementara sesi yang di-cache masih bisa membawa bendera lama
    // dan langsung memantulkan login kembali ke formulir ini.
    const refreshed = updated?.user ?? (await supabase.auth.getSession()).data.session?.user;
    if (refreshed) await resolveAndLogin(refreshed);
    setLoading(false);
  };

  // Halaman umum tanpa peran: yang sudah diketik ikut dibawa ke pendaftaran mitra.
  if (showAgentOnboarding) {
    return (
      <AgentOnboarding
        lang={lang}
        initial={formData}
        onBack={(email) => {
          setShowAgentOnboarding(false);
          setMode('LOGIN');
          if (email) setFormData(f => ({ ...f, email }));
        }}
      />
    );
  }

  // ── Apps Mitra: tampilan kertas (v2.81.0) ─────────────────────────────────
  if (isAgentPortal) {
    const go = (next: AuthMode) => { setError(null); setRejected(false); setVerify(null); setMode(next); };
    const base = { lang, t, loading, error };
    const setEmail = (email: string) => setFormData(f => ({ ...f, email }));
    // Tombolnya digambar Google sendiri ke dalam <div> ini (efek di atas). Akun
    // Google bisa baru dari layar mana pun, jadi catatannya selalu ikut.
    const google = isGoogleSignInConfigured() ? (
      <div className="pa__withgoogle">
        <div ref={setGoogleHost} className="pa__google" />
        <p className="pa__note">
          {t(
            `By continuing with Google you confirm you are at least ${MIN_ACCOUNT_AGE} and agree to the `,
            `Dengan melanjutkan lewat Google, Anda berusia minimal ${MIN_ACCOUNT_AGE} tahun dan menyetujui `,
          )}
          <a href="/terms" target="_blank" rel="noopener noreferrer">{t('Terms & Conditions', 'Syarat & Ketentuan')}</a>
          {t(' and ', ' serta ')}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">{t('Privacy Policy', 'Kebijakan Privasi')}</a>.
        </p>
      </div>
    ) : undefined;

    if (mode === 'REGISTER' || mode === 'CHECK_EMAIL') {
      return (
        <AgentOnboarding
          key={verify ? 'verify' : 'signup'}
          lang={lang}
          initial={{ email: partner ? '' : formData.email }}
          google={google}
          verify={verify ?? undefined}
          onBack={(email) => {
            releaseSignup();
            if (email) { setPartner(null); setEmail(email); }
            go('LOGIN');
          }}
        />
      );
    }
    if (mode === 'FORGOT_PASSWORD') {
      return <PartnerForgot {...base} email={formData.email} onEmail={setEmail} onSubmit={handleForgotPassword} onBack={() => go('LOGIN')} />;
    }
    if (mode === 'FORGOT_SENT') {
      return (
        <PartnerEmailSent
          kind="recovery" lang={lang} t={t} email={formData.email.trim()} onResend={resendResetLink}
          onChangeEmail={() => go('FORGOT_PASSWORD')} onVerified={() => go('RESET_PASSWORD')} onBack={() => go('LOGIN')}
        />
      );
    }
    if (mode === 'EMAIL_OTP_VERIFY') {
      return (
        <PartnerEmailSent
          kind="login" lang={lang} t={t} email={formData.email.trim()} onResend={resendLoginLink}
          onChangeEmail={() => { setPartner(null); go('LOGIN'); }} onBack={() => go('LOGIN')}
          onVerified={() => note('verified', 'code')} onRefused={(kind) => note('refused', 'code', CODE_REASON[kind])}
        />
      );
    }
    if (mode === 'RESET_PASSWORD') {
      const edit = (set: (v: string) => void) => (v: string) => { set(v); if (error) setError(null); };
      return (
        <PartnerReset
          {...base} account={resetEmail} saved={resetSaved} password={newPassword} confirm={confirmPassword}
          onPassword={edit(setNewPass)} onConfirm={edit(setConfirmPass)} onSubmit={handleResetPassword}
        />
      );
    }
    return (
      <PartnerLogin
        {...base} error={error ?? externalError} rejected={rejected} email={formData.email} password={formData.password} account={partner}
        onEmail={setEmail} onPassword={(password) => setFormData(f => ({ ...f, password }))}
        onSwitch={() => { forgetPartner(); setPartner(null); setError(null); setRejected(false); setFormData({ name: '', email: '', password: '' }); }}
        onSubmit={handleLogin} onForgot={() => go('FORGOT_PASSWORD')} onEmailCode={() => void handleSendEmailOtp()}
        onRegister={() => go('REGISTER')} google={google} corporate={!isNativeShell()}
      />
    );
  }

  // ── Tampilan Nasabah (/custapp) dan halaman masuk umum ──
  const eyebrow = isCustomerPortal
    ? t('SurePath Customer Portal', 'Portal Nasabah SurePath')
    : t('SurePath Digital Insurance', 'Asuransi Digital SurePath');

  const portalTitle = signInOnly && mode === 'LOGIN'
    ? signInOnly.title
    : mode === 'REGISTER'
    ? t('Create your account', 'Buat akun kamu')
    : mode === 'FORGOT_PASSWORD' || mode === 'FORGOT_SENT'
    ? t('Reset Password', 'Atur Ulang Password')
    : mode === 'RESET_PASSWORD'
    ? t('Create New Password', 'Buat Password Baru')
    : isCustomerPortal
    ? t('Customer Sign In', 'Masuk sebagai Nasabah')
    : t('Welcome back', 'Selamat datang kembali');

  const portalSubtitle = signInOnly && mode === 'LOGIN'
    ? signInOnly.subtitle
    : mode === 'REGISTER'
    ? t('Join SurePath and protect what matters, in a few easy steps.', 'Gabung dengan SurePath, lindungi yang penting dalam beberapa langkah mudah.')
    : t('Sign in to keep your protection moving forward.', 'Masuk untuk melanjutkan perlindungan dan pantau polis Anda.');

  const heroHeadline = (
    <>
      {t('Smart protection', 'Perlindungan cerdas')}
      <br />
      <span className="text-ds-admin-lime">
        {t('without the paperwork.', 'tanpa proses rumit.')}
      </span>
    </>
  );

  const heroDescription = t(
    'Compare OJK-compliant rates, issue digital policies, and track claims in real time — all from your phone or desktop.',
    'Bandingkan tarif resmi OJK, terbitkan polis digital, dan pantau klaim real-time dari satu aplikasi terpadu.',
  );

  const features = [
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

  const sessionLabel = isCustomerPortal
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
                  {t(' Click it to activate your account, or enter the code below.', ' Klik tautannya untuk mengaktifkan akun, atau masukkan kodenya di bawah.')}
                </p>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  {t(
                    'Not there after a few minutes? Check Spam or Promotions. If this email already has an account, we sent a sign-in link instead.',
                    'Belum masuk dalam beberapa menit? Cek folder Spam atau Promosi. Kalau email ini sudah punya akun, kami kirim tautan masuk.',
                  )}
                </p>
              </div>
              <EmailCodeEntry
                email={formData.email}
                type="signup"
                lang={lang}
                onResend={handleResend}
                onChangeEmail={() => { setError(null); setMode('REGISTER'); }}
              />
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
                  {t('If this email is registered, we sent a reset link to ', 'Jika email ini terdaftar, link reset dikirim ke ')}
                  <span className="text-ds-admin-forest font-bold">{formData.email}</span>.
                  {t(' Open the link, or enter the code below.', ' Buka tautannya, atau masukkan kodenya di bawah.')}
                </p>
              </div>
              <EmailCodeEntry
                email={formData.email}
                type="recovery"
                lang={lang}
                onResend={resendResetLink}
                onChangeEmail={() => { setError(null); setMode('FORGOT_PASSWORD'); }}
                onVerified={() => { setError(null); setMode('RESET_PASSWORD'); }}
              />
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
                  {t('We sent a sign-in link to ', 'Kami mengirim tautan masuk ke ')}
                  <span className="text-ds-admin-forest font-bold">{formData.email}</span>.<br />
                  {t('Click the link in the email, or enter its code below. Valid for 60 minutes.', 'Klik tautan di email, atau masukkan kodenya di bawah. Berlaku 60 menit.')}
                </p>
              </div>
              <EmailCodeEntry
                email={formData.email}
                type="magiclink"
                lang={lang}
                onResend={resendLoginLink}
                onChangeEmail={() => { setError(null); setMode('LOGIN'); }}
              />
              <button
                type="button"
                onClick={() => { setMode('LOGIN'); setError(null); }}
                className="adm-press w-full h-10 rounded-xl text-slate-500 font-semibold text-sm hover:text-ds-admin-forest transition-colors"
              >
                {t('Back to Login', 'Kembali ke Login')}
              </button>
            </div>
          )}

          {/* Reset password (from email link) — v2.25.0 */}
          {mode === 'RESET_PASSWORD' && (
            <div className="space-y-5">
              {resetSaved ? (
                <div role="status" className="flex flex-col items-center text-center gap-3 py-4">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-ds-admin-forest flex items-center justify-center">
                    <CheckCircle2 size={28} />
                  </div>
                  <p className="text-sm font-bold text-neutral-900">{t('Password saved', 'Kata sandi tersimpan')}</p>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {t(
                      'Other devices were signed out. Opening your app…',
                      'Perangkat lain sudah dikeluarkan dari akun ini. Membuka aplikasi kamu…',
                    )}
                  </p>
                  <div className="w-5 h-5 border-2 border-neutral-200 border-t-ds-admin-forest rounded-full animate-spin" aria-hidden />
                </div>
              ) : (
                <>
                  <div className="text-center space-y-1.5">
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                      {t('Choose a new password for your SurePath account.', 'Buat kata sandi baru untuk akun SurePath kamu.')}
                    </p>
                    {resetEmail && (
                      <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-2xs font-bold text-ds-admin-forest break-all">
                        <ShieldCheck size={12} className="shrink-0" aria-hidden />
                        {t('For account', 'Untuk akun')} {resetEmail}
                      </p>
                    )}
                  </div>
                  <form onSubmit={handleResetPassword} className="space-y-3.5" noValidate>
                    {/* Pengelola kata sandi menyimpan sandi baru untuk akun yang benar. */}
                    {resetEmail && (
                      <input type="email" name="username" autoComplete="username" value={resetEmail} readOnly hidden />
                    )}
                    <div className="relative">
                      <KeyRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                      <input
                        required
                        autoFocus
                        type={showNewPass ? 'text' : 'password'}
                        placeholder={t('New password', 'Kata sandi baru')}
                        aria-label={t('New password', 'Kata sandi baru')}
                        aria-describedby="reset-rules"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={e => { setNewPass(e.target.value); if (error) setError(null); }}
                        className={`${LOGIN_INPUT_CLS} pl-11 pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass(!showNewPass)}
                        aria-label={showNewPass ? t('Hide password', 'Sembunyikan kata sandi') : t('Show password', 'Tampilkan kata sandi')}
                        className="adm-press absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-neutral-400 hover:text-ds-admin-forest transition-colors"
                      >
                        {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ds-admin-forest/70 pointer-events-none" />
                      <input
                        required
                        type={showNewPass ? 'text' : 'password'}
                        placeholder={t('Repeat new password', 'Ulangi kata sandi baru')}
                        aria-label={t('Repeat new password', 'Ulangi kata sandi baru')}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={e => { setConfirmPass(e.target.value); if (error) setError(null); }}
                        className={`${LOGIN_INPUT_CLS} pl-11 pr-4`}
                      />
                    </div>
                    <ul id="reset-rules" className="grid grid-cols-1 gap-1.5 text-xs">
                      {(() => {
                        const r = passwordRules(newPassword);
                        const match = confirmPassword.length > 0 && confirmPassword === newPassword;
                        return [
                          [r.length, t('At least 8 characters', 'Minimal 8 karakter')],
                          [r.letter && r.number, t('Letters and numbers', 'Ada huruf dan angka')],
                          [match, t('Both passwords match', 'Kedua kata sandi sama')],
                        ] as const;
                      })().map(([ok, label]) => (
                        <li key={label} className={`flex items-center gap-2 font-semibold transition-colors ${ok ? 'text-ds-admin-forest' : 'text-neutral-400'}`}>
                          <CheckCircle2 size={14} className={ok ? '' : 'opacity-50'} aria-hidden />
                          <span>{label}</span>
                          <span className="sr-only">{ok ? t('done', 'terpenuhi') : t('not yet', 'belum')}</span>
                        </li>
                      ))}
                    </ul>
                    {error && (
                      <p role="alert" className="adm-shake text-rose-600 text-xs font-bold">
                        {error}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={loading || !isPasswordAcceptable(newPassword) || newPassword !== confirmPassword}
                      onClick={(e) => triggerAdminRipple(e)}
                      className="adm-ripple adm-press w-full h-12 rounded-2xl text-white font-bold text-xs uppercase tracking-[0.14em] disabled:opacity-45 flex items-center justify-center gap-2 hover:brightness-110"
                      style={{ ...LOGIN_CTA_STYLE, ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)' }}
                    >
                      {loading
                        ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        : <>{t('Save password', 'Simpan kata sandi')}<ArrowRight size={14} /></>}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* Main LOGIN / REGISTER view */}
          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div className="space-y-5">
              {/* Sliding-pill tab switcher — aligned with Admin forest emerald */}
              {!signInOnly && <div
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
                  onClick={(e) => { triggerAdminRipple(e); setMode('REGISTER'); setRegRole(intendedRole ?? (isCustomerPortalOpen() ? null : UserRole.AGENT)); setError(null); }}
                  className={`adm-ripple relative flex-1 py-2.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-colors duration-200 ${
                    mode === 'REGISTER' ? 'text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t('Register', 'Daftar')}
                </button>
              </div>}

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
                        Akun ini akan dibuat sebagai Nasabah sesuai aplikasi yang kamu pilih.
                      </p>
                    ) : !isCustomerPortalOpen() ? (
                      <p className="rounded-xl border border-ds-admin-forest/15 bg-ds-admin-lime-tint/50 px-3.5 py-2.5 text-xs font-semibold text-ds-admin-forest">
                        {t(
                          'This account will be a partner account. Customer sign-up is closed for now.',
                          'Akun ini akan dibuat sebagai Mitra. Pendaftaran nasabah sedang ditutup sementara.',
                        )}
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
                      minLength={mode === 'REGISTER' ? 8 : 1}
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
                {mode === 'REGISTER' && formData.password.length > 0 && !isPasswordAcceptable(formData.password) && (
                  <p className="text-xs text-amber-700 font-semibold px-1" role="status">
                    {t('At least 8 characters with letters and numbers', 'Minimal 8 karakter dengan huruf dan angka')}
                  </p>
                )}

                {/* v2.31.0 — persetujuan saat daftar (UU PDP). Mitra punya kotak
                    sendiri di AgentOnboarding, jadi hanya tampil untuk Nasabah. */}
                {mode === 'REGISTER' && regRole !== UserRole.AGENT && (
                  <label className="flex items-start gap-2.5 px-1 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={signupAgreed}
                      onChange={(e) => setSignupAgreed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 flex-shrink-0 accent-ds-admin-forest"
                    />
                    <span className="text-xs font-medium leading-relaxed text-slate-600">
                      {t(`I am at least ${MIN_ACCOUNT_AGE} years old and agree to the `, `Saya berusia minimal ${MIN_ACCOUNT_AGE} tahun dan menyetujui `)}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-bold underline text-ds-admin-forest">{t('Terms & Conditions', 'Syarat & Ketentuan')}</a>
                      {t(' and the ', ' serta ')}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-bold underline text-ds-admin-forest">{t('Privacy Policy', 'Kebijakan Privasi')}</a>
                      {t(' of SurePath.', ' SurePath.')}
                    </span>
                  </label>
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
                <div className="sp-login-divider"><span>{t('or', 'atau')}</span></div>

                {/* v2.9.28: tombol resmi Google (GIS renderButton) langsung di halaman.
                    v2.10.2: hanya bila client id ada — tanpa ruang kosong. */}
                {isGoogleSignInConfigured() && (
                  <div
                    ref={setGoogleHost}
                    className="w-full h-12 flex items-center justify-center"
                    aria-label={mode === 'REGISTER' ? t('Sign up with Google', 'Daftar dengan Google') : t('Continue with Google', 'Lanjut dengan Google')}
                  />
                )}
                {isGoogleSignInConfigured() && mode === 'REGISTER' && (
                  <p className="text-2xs text-slate-500 leading-relaxed text-center px-2">
                    {t(
                      `By signing up with Google you confirm you are at least ${MIN_ACCOUNT_AGE} and agree to the Terms & Conditions and Privacy Policy.`,
                      `Dengan daftar lewat Google, kamu menyatakan berusia minimal ${MIN_ACCOUNT_AGE} tahun dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi.`,
                    )}
                  </p>
                )}

                {mode === 'LOGIN' && (
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); void handleSendEmailOtp(); }}
                    disabled={loading}
                    className="adm-ripple adm-press w-full py-3 rounded-2xl flex items-center justify-center gap-2.5 text-ds-admin-forest bg-ds-admin-lime-tint/55 border border-ds-admin-forest/15 hover:bg-ds-admin-lime-tint/85 disabled:opacity-50 transition-colors"
                  >
                    <Mail size={15} />
                    <span className="text-2xs font-black uppercase tracking-widest">{t('Sign in with an email code', 'Masuk dengan kode email')}</span>
                  </button>
                )}

                {mode === 'LOGIN' && signInOnly && (
                  <button
                    type="button"
                    onClick={signInOnly.onBack}
                    className="adm-press w-full py-3 rounded-2xl text-sm font-bold text-slate-600 hover:text-ds-admin-forest transition-colors"
                  >
                    {t('Back', 'Kembali')}
                  </button>
                )}

                {/* v2.28.0 — the store app carries no B2B portal (web only). */}
                {mode === 'LOGIN' && !signInOnly && !isNativeShell() && (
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
