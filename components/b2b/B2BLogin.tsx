// B2BLogin.tsx — dedicated sign-in screen for the B2B corporate portal
// (/b2bapps). B2B accounts are provisioned by SurePath admin (no self-signup
// toggle here, unlike the retail AuthGate's Nasabah/Mitra picker) — this is
// login + forgot-password only, email/password via Supabase Auth.
//
// Visual identity deliberately distinct from the sibling portal logins:
// Insurer uses an orange accent, this pairs emerald with indigo — B2B here
// means institutional/fleet finance (multifinance companies), not retail.
//
// v2.7.56 — premium split layout: desktop shows a brand panel on the left
// (ledger motif, feature list) and the glass card on the right; on login
// success an emerald panel WIPES the screen from left to right before the
// portal mounts underneath — the transition reads as the login handing the
// baton to the portal. All auth logic (must_change_password handoff, profile
// checks) is untouched by this redesign.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Spinner, AnimatedCheck, useShake } from '../ui';
import { ArrowRight, AlertCircle, Mail, Lock, CheckCircle2, Building2, Files, FileCheck, Activity, Sparkle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { supabase, callPublicGateway } from '../../services/db';
import { fetchMyProfileForLogin } from '../../services/users';
import { B2B_LOGIN_MAX_ATTEMPTS, getLoginCooldownRemaining } from '../../services/b2bSecurity';
import { UserRole } from '../../types';
import EmailCodeEntry from '../shared/EmailCodeEntry';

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
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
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
        setError('Kata sandi Anda disetel oleh admin. Kami mengirim link untuk membuat kata sandi baru — cek email Anda.');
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

  return (
    <div
      className="min-h-screen flex flex-col md:flex-row relative overflow-hidden"
      style={{ background: '#f5f7fa', fontFamily: "'Sora', sans-serif" }}
    >
      <style>{`
        @keyframes b2b-drift-a { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(3%,-4%) scale(1.08) } }
        @keyframes b2b-drift-b { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-4%,3%) scale(1.1) } }
        @keyframes b2b-rise-in { from { opacity: 0; transform: translateY(16px) scale(.985) } to { opacity: 1; transform: translateY(0) scale(1) } }
        @keyframes b2b-pop-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes b2b-ring-pulse { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(2.4); opacity: 0 } }
        @keyframes b2b-dot-pulse { 0%,100% { opacity: .35 } 50% { opacity: .8 } }
        @keyframes b2b-shimmer { 0% { transform: translateX(-100%) } 100% { transform: translateX(240%) } }
        @keyframes b2b-wipe-in { from { transform: translateX(-101%) } to { transform: translateX(0) } }
        @keyframes b2b-wipe-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        /* Motion pass — view continuity, press feedback, state morph. */
        @keyframes b2b-view-in { from { opacity: 0 } to { opacity: 1 } }
        @keyframes b2b-banner-in { from { opacity: 0; transform: translateY(-6px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes b2b-label-in { from { opacity: 0; transform: translateY(5px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes b2b-wipe-content { from { opacity: 0; transform: translateY(12px) scale(.98) } to { opacity: 1; transform: translateY(0) scale(1) } }
        .b2b-stagger-1 { animation: b2b-pop-in .5s cubic-bezier(.2,.8,.2,1) .05s both }
        .b2b-stagger-2 { animation: b2b-pop-in .5s cubic-bezier(.2,.8,.2,1) .15s both }
        .b2b-stagger-3 { animation: b2b-pop-in .5s cubic-bezier(.2,.8,.2,1) .25s both }
        .b2b-stagger-4 { animation: b2b-pop-in .5s cubic-bezier(.2,.8,.2,1) .35s both }
        .b2b-brand-stagger-1 { animation: b2b-pop-in .55s cubic-bezier(.2,.8,.2,1) .1s both }
        .b2b-brand-stagger-2 { animation: b2b-pop-in .55s cubic-bezier(.2,.8,.2,1) .22s both }
        .b2b-brand-stagger-3 { animation: b2b-pop-in .55s cubic-bezier(.2,.8,.2,1) .34s both }
        .b2b-brand-stagger-4 { animation: b2b-pop-in .55s cubic-bezier(.2,.8,.2,1) .46s both }
        /* LOGIN ↔ FORGOT ↔ FORGOT_SENT: new view fades up while the card
           resizes to meet it, so the state change stays legible. */
        .b2b-view-host { overflow: hidden; transition: height .28s cubic-bezier(.16,1,.3,1) }
        .b2b-view-enter { animation: b2b-view-in .26s cubic-bezier(.16,1,.3,1) both }
        .b2b-banner { animation: b2b-banner-in .22s cubic-bezier(.16,1,.3,1) both }
        .b2b-label { animation: b2b-label-in .2s cubic-bezier(.16,1,.3,1) both }
        /* One press language for every control on the screen: transform for
           touch, colour/shadow for pointer, keyboard ring preserved. */
        .b2b-press {
          -webkit-tap-highlight-color: transparent;
          transition: transform .16s cubic-bezier(.16,1,.3,1), box-shadow .24s cubic-bezier(.16,1,.3,1),
                      background-color .22s ease, border-color .22s ease, color .18s ease, opacity .18s ease;
        }
        .b2b-press:active:not(:disabled) { transform: scale(.972) }
        .b2b-press:focus-visible { outline: 2px solid rgba(24,112,56,.5); outline-offset: 3px }
        .b2b-field {
          background: rgba(255,255,255,0.9);
          border: 1px solid rgba(24,112,56,0.14);
          transition: border-color .2s ease, box-shadow .24s cubic-bezier(.16,1,.3,1), background-color .2s ease;
        }
        .b2b-field:hover:not(:focus) { border-color: rgba(24,112,56,0.24) }
        .b2b-field:focus { border-color: rgba(24,112,56,0.5); box-shadow: 0 0 0 4px rgba(24,112,56,.10); background: #fff }
        @media (prefers-reduced-motion: reduce) {
          .b2b-stagger-1, .b2b-stagger-2, .b2b-stagger-3, .b2b-stagger-4, .b2b-card-enter { animation: none !important; }
          .b2b-brand-stagger-1, .b2b-brand-stagger-2, .b2b-brand-stagger-3, .b2b-brand-stagger-4 { animation: none !important; }
          .b2b-blob { animation: none !important; }
          .b2b-wipe-panel { animation: none !important; }
          .b2b-wipe-bar { animation: none !important; transform: scaleX(1); }
          .b2b-view-enter, .b2b-banner, .b2b-label { animation: none !important; }
          .b2b-view-host { transition: none !important; height: auto !important; }
          /* Feedback survives: colour and opacity still confirm the press. */
          .b2b-press { transition: background-color .2s ease, border-color .2s ease, color .18s ease, opacity .18s ease !important; }
          .b2b-press:active:not(:disabled) { transform: none !important; }
          .b2b-field { transition: border-color .2s ease, background-color .2s ease !important; }
        }
      `}</style>

      {/* ── Panel brand (desktop) — ledger motif, identitas korporat ─────── */}
      <aside
        className="hidden md:flex md:w-[44%] lg:w-[42%] flex-col justify-between relative overflow-hidden p-10 xl:p-14"
        style={{
          background: 'linear-gradient(155deg, #0f4724 0%, #135a2d 48%, #0c3d39 135%)',
          color: '#fff',
        }}
      >
        {/* Motif buku besar: garis-garis tipis transulasi — institusional,
            bukan konsumen. Digambar CSS, tanpa aset eksternal. */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.13]" style={{
          backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.5) 0px, rgba(255,255,255,0.5) 1px, transparent 1px, transparent 44px)',
        }} />
        <div className="absolute -bottom-32 -right-24 w-[28rem] h-[28rem] rounded-full pointer-events-none" style={{
          background: 'radial-gradient(circle, rgba(255,255,255,0.10) 0%, transparent 70%)',
        }} />

        <div className="relative b2b-brand-stagger-1">
          <div className="flex items-center gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{
                background: 'rgba(255,255,255,0.12)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                border: '1px solid rgba(255,255,255,0.22)',
              }}
            >
              <Building2 size={24} color="#fff" strokeWidth={2} />
            </div>
            <div>
              <p className="font-extrabold text-lg leading-tight" style={{ letterSpacing: '-0.02em' }}>
                Sure<span style={{ color: '#9fcf78' }}>Path</span> Korporat
              </p>
              <p className="text-2xs font-bold uppercase tracking-[0.18em] text-white/55 mt-0.5">
                Portal Mitra B2B
              </p>
            </div>
          </div>

          <h2 className="mt-12 font-extrabold text-3xl xl:text-4xl leading-[1.15]" style={{ letterSpacing: '-0.03em' }}>
            Satu portal untuk
            <br />
            seluruh kebutuhan
            <br />
            <span style={{ color: '#9fcf78' }}>asuransi korporat.</span>
          </h2>
        </div>

        <div className="relative space-y-5 my-10">
          <div className="flex items-start gap-4 b2b-brand-stagger-2">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.16)' }}>
              <Files size={16} color="#9fcf78" />
            </div>
            <div>
              <p className="text-sm font-bold">Pengajuan satuan &amp; impor armada massal</p>
              <p className="text-xs text-white/60 mt-0.5 leading-relaxed">Isi Excel sekali — sistem memecah jadi polis per unit.</p>
            </div>
          </div>
          <div className="flex items-start gap-4 b2b-brand-stagger-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.16)' }}>
              <FileCheck size={16} color="#9fcf78" />
            </div>
            <div>
              <p className="text-sm font-bold">Penawaran &amp; PDF siap kirim</p>
              <p className="text-xs text-white/60 mt-0.5 leading-relaxed">Bandingkan, terima, unduh dokumen — dari satu layar.</p>
            </div>
          </div>
          <div className="flex items-start gap-4 b2b-brand-stagger-4">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.16)' }}>
              <Activity size={16} color="#9fcf78" />
            </div>
            <div>
              <p className="text-sm font-bold">Status transaksi transparan</p>
              <p className="text-xs text-white/60 mt-0.5 leading-relaxed">Pantau sampai polisi terbit, tanpa perlu bertanya.</p>
            </div>
          </div>
        </div>

        <div className="relative b2b-brand-stagger-4">
          <div className="h-px w-full mb-5" style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0.25), transparent)' }} />
          <p className="text-2xs font-bold text-white/45 uppercase tracking-[0.14em]">
            Dipercaya mitra multifinance · PT Ruang Proteksi Indonesia
          </p>
        </div>
      </aside>

      {/* ── Sisi kanan: ambient + kartu kaca ──────────────────────────────── */}
      <div className="flex-1 flex flex-col items-center justify-center relative overflow-hidden px-5 py-10">
        {/* Ambient background — slow-drifting emerald + indigo blobs, calmer
            pacing than a consumer screen (this is a B2B finance tool). */}
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: 'radial-gradient(rgba(24,112,56,0.08) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }} />
        <div className="b2b-blob absolute pointer-events-none" style={{
          top: '-18%', left: '-10%', width: '60%', height: '60%',
          background: 'radial-gradient(ellipse, rgba(5,150,105,0.16) 0%, transparent 68%)',
          animation: 'b2b-drift-a 16s ease-in-out infinite',
        }} />
        <div className="b2b-blob absolute pointer-events-none" style={{
          bottom: '-18%', right: '-10%', width: '55%', height: '55%',
          background: 'radial-gradient(ellipse, rgba(24,112,56,0.14) 0%, transparent 68%)',
          animation: 'b2b-drift-b 18s ease-in-out infinite',
        }} />

        {onBack && (
          <button
            onClick={onBack}
            className="b2b-press absolute top-6 left-6 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 z-20"
            style={{ fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase' }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6L8 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Kembali
          </button>
        )}

        <div className="absolute top-6 right-6 flex items-center gap-2 z-20">
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: '#187038', animation: 'b2b-dot-pulse 2.6s ease-in-out infinite' }} />
          <span style={{ fontSize: '0.6875rem', letterSpacing: '0.14em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: '#737373', fontWeight: 700 }}>
            B2B Session
          </span>
        </div>

        <div className="relative z-10 w-full max-w-sm">
          {/* Signature move: the whole card rises and sharpens into focus —
              the one orchestrated entrance this screen gets. */}
          <div className="b2b-card-enter" style={{ animation: 'b2b-rise-in .6s cubic-bezier(.2,.8,.2,1) both' }}>
            {/* Brand header — full di mobile, ringkas di desktop (versi lengkap
                ada di panel kiri). */}
            <div className="flex flex-col items-center mb-9 b2b-stagger-1 md:hidden">
              <div className="relative mb-5">
                <div className="absolute rounded-2xl" style={{
                  inset: -14, background: 'radial-gradient(circle, rgba(24,112,56,0.14) 0%, transparent 72%)',
                }} />
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center"
                  style={{
                    background: 'rgba(255,255,255,0.82)',
                    backdropFilter: 'blur(20px) saturate(140%)',
                    WebkitBackdropFilter: 'blur(20px) saturate(140%)',
                    border: '1px solid rgba(24,112,56,0.14)',
                    boxShadow: '0 8px 24px -16px rgba(24,112,56,0.35)',
                  }}
                >
                  <Building2 size={26} color="#187038" strokeWidth={2} />
                </div>
              </div>

              <h1 style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#171717', lineHeight: 1.1, marginBottom: '0.4rem' }}>
                Sure<span style={{ color: '#2B8040' }}>Path</span> Korporat
              </h1>
              <div className="flex items-center gap-2.5 mt-1">
                <div className="h-px w-7" style={{ background: 'linear-gradient(90deg, transparent, rgba(24,112,56,0.4))' }} />
                <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#a3a3a3', letterSpacing: '0.12em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                  Portal Mitra B2B
                </span>
                <div className="h-px w-7" style={{ background: 'linear-gradient(90deg, rgba(24,112,56,0.4), transparent)' }} />
              </div>
            </div>
            <div className="hidden md:flex items-center gap-2.5 mb-6 b2b-stagger-1">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{
                background: 'rgba(255,255,255,0.82)', border: '1px solid rgba(24,112,56,0.14)',
                backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
              }}>
                <Building2 size={15} color="#187038" strokeWidth={2} />
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#171717', letterSpacing: '-0.01em' }}>
                Sure<span style={{ color: '#2B8040' }}>Path</span> Korporat
              </span>
              <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#a3a3a3', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
                · Portal Mitra B2B
              </span>
            </div>

            <div
              className="b2b-view-host b2b-stagger-2"
              style={{
                height: viewHeight ?? 'auto',
                borderRadius: '1rem',
                // Shadow lives on the host so the clipping that the height
                // transition needs never cuts the card's elevation.
                boxShadow: '0 20px 48px -28px rgba(28, 28, 28,0.25)',
              }}
            >
              <div
                className="relative rounded-2xl"
                style={{
                  // Fills the animated host so the glass surface and its
                  // border resize with the card instead of snapping ahead of it.
                  height: '100%',
                  background: 'rgba(255,255,255,0.82)',
                  backdropFilter: 'blur(20px) saturate(140%)',
                  WebkitBackdropFilter: 'blur(20px) saturate(140%)',
                  border: '1px solid rgba(24,112,56,0.12)',
                }}
              >
                <div key={mode} ref={attachView} className="b2b-view-enter p-6 space-y-5">
                  {error && (
                    <div role="alert" className="b2b-banner p-3 rounded-xl flex items-start gap-2.5" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.15)' }}>
                      <AlertCircle className="shrink-0 mt-0.5" size={13} style={{ color: '#f87171' }} />
                      <p style={{ fontSize: '0.72rem', fontWeight: 600, color: '#dc2626', lineHeight: 1.5 }}>{error}</p>
                    </div>
                  )}

                  {mode === 'FORGOT_SENT' ? (
                    <div className="py-2 text-center space-y-3">
                      <CheckCircle2 size={32} color="#2B8040" className="mx-auto" />
                      <p style={{ fontSize: '0.85rem', fontWeight: 700, color: '#171717' }}>Cek email Anda</p>
                      <p style={{ fontSize: '0.78rem', color: '#737373', lineHeight: 1.5 }}>
                        Jika <strong>{email.trim()}</strong> terdaftar, kami kirim tautan dan kode untuk membuat kata sandi baru. Cek juga folder Spam atau Promosi.
                      </p>
                      {/* v2.22.0 — kode cadangan: email dibuka di perangkat lain */}
                      <div className="text-left">
                        <EmailCodeEntry
                          email={email.trim().toLowerCase()}
                          type="recovery"
                          onResend={resendForgot}
                          onChangeEmail={() => { setMode('FORGOT'); setError(null); }}
                          onVerified={() => { window.location.assign('/?reset=1'); }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => { setMode('LOGIN'); setError(null); }}
                        className="b2b-press"
                        style={{ fontSize: '0.72rem', fontWeight: 700, color: '#187038' }}
                      >
                        Kembali ke halaman masuk
                      </button>
                    </div>
                  ) : mode === 'FORGOT' ? (
                    <form onSubmit={handleForgotPassword} className="space-y-4">
                      <p style={{ fontSize: '0.78rem', color: '#737373', lineHeight: 1.5 }}>
                        Masukkan email akun B2B Anda — kami kirim tautan untuk membuat kata sandi baru.
                      </p>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737373', letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                          Email Korporat
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" size={13} style={{ color: '#187038' }} />
                          <input
                            type="email" value={email} onChange={e => setEmail(e.target.value)}
                            placeholder="nama@perusahaan.co.id"
                            className="b2b-field block w-full pl-10 pr-4 py-3 rounded-full text-slate-900 placeholder-slate-400 outline-none"
                            style={{ fontSize: '0.8rem' }}
                          />
                        </div>
                      </div>
                      <button
                        type="submit" disabled={loading}
                        className="b2b-press w-full flex justify-center items-center gap-2.5 py-3.5 rounded-xl font-bold text-xs uppercase tracking-widest disabled:opacity-40"
                        style={{ background: 'linear-gradient(115deg, #187038 0%, #1e7c40 100%)', color: '#fff' }}
                      >
                        {loading ? 'Mengirim…' : 'Kirim Link Reset'}
                      </button>
                      <button type="button" onClick={() => { setMode('LOGIN'); setError(null); }}
                        className="b2b-press w-full text-center" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#a3a3a3' }}>
                        Batal
                      </button>
                    </form>
                  ) : (
                    <form ref={loginShake.ref} onSubmit={handleLogin} className="space-y-4">
                      <div>
                        <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#737373', letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                          Email Korporat
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" size={13} style={{ color: '#187038' }} />
                          <input
                            type="email" value={email} onChange={e => setEmail(e.target.value)}
                            placeholder="nama@perusahaan.co.id" autoComplete="username"
                            className="b2b-field block w-full pl-10 pr-4 py-3 rounded-full text-slate-900 placeholder-slate-400 outline-none"
                            style={{ fontSize: '0.8rem' }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#737373', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
                            Kata Sandi
                          </label>
                          <button type="button" onClick={() => { setMode('FORGOT'); setError(null); }}
                            className="b2b-press"
                            style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#187038' }}>
                            Lupa?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" size={13} style={{ color: '#187038' }} />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            onKeyUp={e => setCapsLockOn(Boolean(e.getModifierState?.('CapsLock')))}
                            onKeyDown={e => setCapsLockOn(Boolean(e.getModifierState?.('CapsLock')))}
                            placeholder="••••••••"
                            autoComplete="current-password"
                            className="b2b-field block w-full pl-10 pr-11 py-3 rounded-full text-slate-900 placeholder-slate-400 outline-none"
                            style={{ fontSize: '0.8rem' }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(v => !v)}
                            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                            aria-pressed={showPassword}
                            className="b2b-press absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-slate-400 hover:text-[#187038]"
                          >
                            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        {capsLockOn && (
                          <p className="b2b-banner mt-2 flex items-center gap-1.5 text-amber-700 font-semibold" style={{ fontSize: '0.6875rem' }}>
                            <ShieldAlert size={12} className="shrink-0" />
                            Caps Lock aktif — periksa huruf besar/kecil kata sandi.
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading || success || cooldownMs > 0}
                        className="b2b-press relative w-full flex justify-center items-center py-3.5 rounded-xl font-bold text-xs uppercase tracking-widest disabled:opacity-70 overflow-hidden"
                        style={{
                          color: '#fff',
                          boxShadow: loading || cooldownMs > 0 ? 'none' : '0 10px 30px -12px rgba(24,112,56,0.5)',
                        }}
                      >
                        {/* Two stacked gradients: a CSS gradient is not
                            interpolable, so the forest → leaf swap on
                            success cross-fades opacity instead of hard-cutting. */}
                        <span aria-hidden className="absolute inset-0" style={{
                          background: 'linear-gradient(115deg, #187038 0%, #2f9a4f 120%)',
                          opacity: success ? 0 : 1,
                          transition: 'opacity .34s cubic-bezier(.16,1,.3,1)',
                        }} />
                        <span aria-hidden className="absolute inset-0" style={{
                          background: 'linear-gradient(115deg, #2B8040 0%, #187038 100%)',
                          opacity: success ? 1 : 0,
                          transition: 'opacity .34s cubic-bezier(.16,1,.3,1)',
                        }} />
                        {success && (
                          <span className="absolute inset-0 rounded-full" style={{
                            border: '2px solid rgba(255,255,255,0.7)',
                            animation: 'b2b-ring-pulse .65s ease-out',
                          }} />
                        )}
                        <span
                          key={success ? 'ok' : loading ? 'loading' : cooldownMs > 0 ? 'cooldown' : 'idle'}
                          className="b2b-label relative flex items-center gap-2.5"
                        >
                          {success
                            ? <><AnimatedCheck size={18} tone="white" /> Berhasil masuk</>
                            : loading
                              ? <><Spinner size={14} label="Memverifikasi" /> Memverifikasi…</>
                              : cooldownMs > 0
                                ? <>Tunggu {Math.ceil(cooldownMs / 1000)} dtk…</>
                                : <>Masuk ke Portal <ArrowRight size={14} /></>
                          }
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>

            {/* Login demo: mengisi kredensial akun contoh lalu mengirim form.
                Hanya tampil bila VITE_B2B_DEMO_EMAIL diisi saat build. */}
            {(import.meta.env.VITE_B2B_DEMO_EMAIL as string | undefined) && mode === 'LOGIN' && (
              <div className="mt-5 b2b-stagger-3">
                <button
                  type="button"
                  disabled={loading || success}
                  onClick={() => {
                    setEmail(import.meta.env.VITE_B2B_DEMO_EMAIL as string);
                    setPassword((import.meta.env.VITE_B2B_DEMO_PASSWORD as string | undefined) ?? '');
                    setTimeout(() => document.querySelector<HTMLFormElement>('form')?.requestSubmit(), 50);
                  }}
                  className="b2b-press w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs uppercase tracking-widest disabled:opacity-60"
                  style={{ background: 'rgba(24,112,56,0.08)', border: '1px dashed rgba(24,112,56,0.32)', color: '#187038' }}
                >
                  <Sparkle size={13} /> Masuk sebagai Demo
                </button>
              </div>
            )}

            <div className="mt-6 b2b-stagger-4">
              <p className="text-center flex items-center justify-center gap-2" style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#a3a3a3', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                Belum punya akun?
                <a href="mailto:partnership@myinsurepath.com" style={{ color: '#187038' }}>Hubungi tim SurePath</a>
              </p>
              <p className="text-center mt-5 flex items-center justify-center gap-2" style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#d4d4d4', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="rgba(24,112,56,0.35)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                </svg>
                PT Ruang Proteksi Indonesia · {new Date().getFullYear()}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Transisi sukses: panel menyapu kiri → kanan, menutup layar penuh.
          onLoginSuccess me-mount portal DI BAWAH panel (opaque), jadi sapuan
          ini terbaca sebagai "login menyerahkan ke portal". ───────────────── */}
      {success && (
        <div
          className="b2b-wipe-panel fixed inset-0 z-[400] flex flex-col items-center justify-center overflow-hidden"
          style={{
            background: 'linear-gradient(150deg, #135a2d 0%, #187038 55%, #0c3d39 140%)',
            animation: 'b2b-wipe-in .55s cubic-bezier(.65,0,.35,1) both',
            color: '#fff',
          }}
        >
          <div className="absolute inset-0 pointer-events-none opacity-[0.12]" style={{
            backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.5) 0px, rgba(255,255,255,0.5) 1px, transparent 1px, transparent 44px)',
          }} />
          <div
            className="relative flex flex-col items-center"
            style={{ animation: 'b2b-wipe-content .5s cubic-bezier(.16,1,.3,1) .16s both' }}
          >
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6"
              style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.22)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}
            >
              <Building2 size={30} color="#fff" strokeWidth={2} />
            </div>
            <p className="font-extrabold text-lg" style={{ letterSpacing: '-0.02em' }}>
              Selamat datang kembali
            </p>
            <p className="text-xs text-white/60 mt-1 mb-8">
              Menyiapkan portal korporat Anda…
            </p>
            <div className="relative w-44 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.15)' }}>
              <div
                className="absolute inset-0 origin-left rounded-full"
                style={{
                  background: 'linear-gradient(90deg, #9fcf78, rgba(255,255,255,0.9))',
                  animation: 'b2b-wipe-bar .7s cubic-bezier(.65,0,.35,1) both',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default B2BLogin;
