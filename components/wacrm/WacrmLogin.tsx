// Layar masuk Pathy Coll (/wacrm). Logika autentikasi sama dengan login
// portal B2B (Supabase Auth, jeda percobaan gagal, kata sandi dari admin
// wajib diganti), tetapi hanya menerima peran yang ada di WACRM_ROLES.
import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, FileSpreadsheet, Lock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button, Mascot, useHaptic } from '../ui';
import { supabase, callPublicGateway } from '../../services/db';
import { fetchMyProfileForLogin } from '../../services/users';
import { B2B_LOGIN_MAX_ATTEMPTS, getLoginCooldownRemaining } from '../../services/b2bSecurity';
import { WACRM_ROLES } from '../../src/app/routeHelpers';
import type { UserRole } from '../../types';

interface Props {
  onLoginSuccess: (user: any) => void;
  onBack?: () => void;
}

const friendlyAuthError = (msg: string): string => {
  if (msg.includes('Invalid login credentials')) return 'Email atau kata sandi salah. Periksa kembali.';
  if (msg.includes('Email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masuk Anda.';
  if (/timeout|timed out|aborted/i.test(msg)) return 'Server terlalu lama merespons. Silakan coba lagi.';
  if (/failed to fetch|network|load failed|offline/i.test(msg)) return 'Periksa koneksi internet Anda, lalu coba lagi.';
  if (/too many|rate limit|\b429\b/i.test(msg)) return 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.';
  return 'Gagal masuk karena kendala sistem. Silakan coba lagi.';
};

const FEATURES = [
  { icon: FileSpreadsheet, title: 'Impor Excel dengan AI', text: 'Kolom file Anda dipetakan dan dicek otomatis sebelum masuk.' },
  { icon: MessageCircle, title: 'Pengingat WhatsApp terjadwal', text: 'H-7 sampai H+7, pada jam penagihan yang diizinkan.' },
  { icon: ShieldCheck, title: 'Bahasa sopan dan tercatat', text: 'Kata bernada ancaman ditolak, setiap kiriman punya jejak.' },
];

const WacrmLogin: React.FC<Props> = ({ onLoginSuccess, onBack }) => {
  const haptic = useHaptic();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lastFailedAt, setLastFailedAt] = useState(0);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const fail = (message: string) => {
    haptic.error();
    setError(message);
    setLoading(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const remaining = getLoginCooldownRemaining(failedAttempts, lastFailedAt);
    if (remaining > 0) { fail(`Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(remaining / 1000)} detik.`); return; }
    if (!email.trim() || !password) { fail('Email dan kata sandi wajib diisi.'); return; }
    setLoading(true);
    setError(null);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authErr || !data.user) {
        const next = failedAttempts + 1;
        const now = Date.now();
        setFailedAttempts(next);
        setLastFailedAt(now);
        const lockMs = getLoginCooldownRemaining(next, now, now);
        fail(lockMs > 0
          ? `Terlalu banyak percobaan gagal (${B2B_LOGIN_MAX_ATTEMPTS}x). Tunggu ${Math.ceil(lockMs / 1000)} detik.`
          : friendlyAuthError(authErr?.message ?? ''));
        return;
      }
      if (data.user.user_metadata?.must_change_password === true) {
        await callPublicGateway('request_password_reset', { email: email.trim() });
        await supabase.auth.signOut();
        fail('Kata sandi Anda disetel oleh admin. Kami mengirim tautan untuk membuat kata sandi baru, cek email Anda.');
        return;
      }
      const res = await fetchMyProfileForLogin();
      if (!res.profile) {
        await supabase.auth.signOut();
        fail(res.noProfile ? 'Akun ini belum terdaftar. Hubungi admin SurePath.' : 'Profil tidak bisa dimuat. Periksa koneksi lalu coba lagi.');
        return;
      }
      if (!WACRM_ROLES.includes(res.profile.role as UserRole)) {
        await supabase.auth.signOut();
        fail('Akun ini belum punya akses Pathy Coll. Hubungi admin SurePath untuk mendapatkan akses.');
        return;
      }
      setFailedAttempts(0);
      setLastFailedAt(0);
      haptic.success();
      setSuccess(true);
      const p = res.profile;
      setTimeout(() => onLoginSuccess({
        id: p.id, name: p.name, email: p.email, role: p.role, supabaseId: p.id,
        allowed_apps: (p as any).allowed_apps ?? null,
      }), 500);
    } catch (err: any) {
      fail(friendlyAuthError(String(err?.message ?? '')));
    }
  };

  const handleForgot = async () => {
    setError(null);
    if (!email.trim()) { setNotice(null); setError('Isi email Anda dulu, lalu pilih Lupa kata sandi.'); return; }
    setLoading(true);
    const { error: e2 } = await callPublicGateway('request_password_reset', { email: email.trim() });
    setLoading(false);
    if (e2) { setError('Tautan belum terkirim. Periksa koneksi Anda, lalu coba lagi.'); return; }
    setNotice(`Jika ${email.trim()} terdaftar, tautan untuk membuat kata sandi baru sudah kami kirim.`);
  };

  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <aside className="hidden md:flex md:w-[44%] flex-col justify-between bg-brand-700 p-10 xl:p-14 text-white">
        <div>
          <p className="text-2xs font-bold uppercase tracking-[0.18em] text-white/60">SurePath</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight">Pathy Coll</h1>
          <p className="mt-2 max-w-sm text-sm text-white/80">
            Pengingat tagihan lewat WhatsApp untuk perusahaan pembiayaan.
          </p>
        </div>
        <ul className="space-y-5">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/10">
                <Icon size={17} />
              </span>
              <span>
                <span className="block text-sm font-bold">{title}</span>
                <span className="block text-xs text-white/70">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-2xs text-white/50">PT Ruang Proteksi Indonesia</p>
      </aside>

      <main className="flex flex-1 flex-col items-center justify-center px-5 py-10">
        {onBack && (
          <button type="button" onClick={onBack} className="self-start mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-ds-ink3 hover:text-ds-ink">
            <ArrowLeft size={14} /> Kembali
          </button>
        )}
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <Mascot pose={success ? 'celebrate' : 'wave'} size={96} eager />
            <h2 className="mt-3 text-xl font-extrabold text-ds-ink">{success ? 'Berhasil masuk' : 'Masuk ke Pathy Coll'}</h2>
            <p className="mt-1 text-sm text-ds-ink3">{success ? 'Menyiapkan dasbor penagihan…' : 'Gunakan akun SurePath Anda.'}</p>
          </div>

          {!success && (
            <form onSubmit={handleLogin} className="space-y-4 rounded-2xl border border-ds-border bg-ds-card p-5 shadow-ds-card">
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-ds-red-lt p-3 text-xs font-semibold text-ds-red">
                  <AlertCircle size={14} className="mt-0.5 flex-shrink-0" /> <span>{error}</span>
                </div>
              )}
              {notice && (
                <div role="status" className="rounded-xl bg-ds-green-tint p-3 text-xs font-semibold text-ds-green">{notice}</div>
              )}
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-ds-ink2">Email</span>
                <span className="relative block">
                  <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
                  <input
                    type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@perusahaan.co.id"
                    className="w-full rounded-xl border border-ds-border bg-white py-3 pl-9 pr-3 text-sm text-ds-ink outline-none focus:border-brand-700 focus:ring-4 focus:ring-brand-700/10"
                  />
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-ds-ink2">Kata sandi</span>
                <span className="relative block">
                  <Lock size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
                  <input
                    type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-ds-border bg-white py-3 pl-9 pr-11 text-sm text-ds-ink outline-none focus:border-brand-700 focus:ring-4 focus:ring-brand-700/10"
                  />
                  <button
                    type="button" onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ds-ink3 hover:text-ds-ink"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
              <Button type="submit" fullWidth loading={loading} disabled={cooldownMs > 0}>
                {cooldownMs > 0 ? `Tunggu ${Math.ceil(cooldownMs / 1000)} detik` : 'Masuk'}
              </Button>
              <button type="button" onClick={handleForgot} disabled={loading} className="block w-full text-center text-xs font-bold text-ds-green">
                Lupa kata sandi
              </button>
            </form>
          )}
          <p className="mt-6 text-center text-2xs text-ds-ink3">
            Akses hanya untuk tim yang diberi izin. Aktivitas masuk tercatat.
          </p>
        </div>
      </main>
    </div>
  );
};

export default WacrmLogin;
