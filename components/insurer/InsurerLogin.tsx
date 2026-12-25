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
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, AlertCircle, ShieldCheck, Clock, Mail, FileCheck2, KeyRound, ChevronLeft, Building2, User, CheckCircle2 } from 'lucide-react';
import { submitContactLead } from '../../services/website';
import { getInsurerDashboard, requestInsurerLoginCode, verifyInsurerLoginCode } from '../../services/insurerService';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from '../shared/LoginSplitShell';
import CodeDigits, { CodeDigitsHandle } from '../shared/CodeDigits';
import { SurePathLogo } from '../Navbar';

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
      await finish(sessionToken);
    } catch (err) {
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

  const goEmail = () => { setStep('email'); setError(null); };

  const title = step === 'code' ? 'Cek email Anda'
    : step === 'token' ? 'Masuk dengan link'
    : step === 'access' ? 'Minta akses'
    : step === 'access_sent' ? 'Permintaan terkirim'
    : 'Insurer Portal';
  const subtitle = step === 'access' ? 'Belum terdaftar? Kirim data Anda, tim SurePath yang mendaftarkan.'
    : step === 'access_sent' ? 'Kami akan mengabari lewat email kantor Anda.'
    : step === 'code' ? 'Kode sekali pakai sudah kami kirim ke email Anda.'
    : 'Masuk dengan email kantor yang terdaftar di SurePath.';

  return (
    <LoginSplitShell
      eyebrow="Mitra asuransi SurePath"
      portalTitle={title}
      portalSubtitle={subtitle}
      heroHeadline={<>Pintu masuk<br /><span style={{ color: '#8DC63F' }}>mitra asuransi.</span></>}
      heroDescription="Tinjau pengajuan polis individual dan armada B2B dari mitra SurePath, putuskan, lalu unggah polisnya. Klaim dan pembayaran premi ada di portal yang sama."
      features={[
        { icon: <ShieldCheck size={17} />, title: 'Pengajuan ter-triase', desc: 'Dokumen dan foto survei dinilai lebih dulu sebelum masuk antrean underwriting.' },
        { icon: <FileCheck2 size={17} />, title: 'Individual & armada B2B', desc: 'Putuskan, unggah polis PDF, dan terbitkan polis induk dari satu portal.' },
        { icon: <Clock size={17} />, title: 'Tanpa password', desc: 'Masuk dengan kode sekali pakai yang dikirim ke email terdaftar.' },
      ]}
      brandMark={<SurePathLogo className="w-7 h-7 object-contain" />}
      onBack={step === 'email' ? onBack : goEmail}
    >
      <div className="space-y-4">
        {notice && step === 'email' && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#187038]/20 bg-[#187038]/5 px-3.5 py-3">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#187038]" />
            <p className="text-sm font-medium leading-snug text-neutral-800">{notice}</p>
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3">
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-600" />
            <p className="text-sm font-medium leading-snug text-red-700">{error}</p>
          </div>
        )}

        {step === 'email' && (
          <form onSubmit={e => { e.preventDefault(); void sendCode(); }} className="space-y-4" noValidate>
            <div>
              <label htmlFor="insurer-email" className="mb-1.5 block text-[13px] font-semibold text-neutral-700">Email kantor</label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  id="insurer-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="nama@asuransi.co.id"
                  className={`${LOGIN_INPUT_CLS} pl-11 pr-4`}
                  disabled={loading}
                  autoFocus
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || !email.trim()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold disabled:opacity-50"
              style={LOGIN_CTA_STYLE}
            >
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <>Kirim kode <ArrowRight size={16} /></>}
            </button>
            <p className="text-[13px] leading-relaxed text-neutral-500">
              Pakai email PIC atau admin yang terdaftar untuk perusahaan Anda, atau email akun Admin Perusahaan Asuransi dari tim SurePath.
            </p>
            <div className="flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={() => { setStep('token'); setError(null); }}
                className="rounded-lg py-2 font-medium text-neutral-500 hover:text-neutral-900"
              >
                Punya link undangan?
              </button>
              <button
                type="button"
                onClick={() => { setStep('access'); setError(null); }}
                className="rounded-lg py-2 font-semibold text-[#187038] hover:text-[#0B5E2E]"
              >
                Belum punya akses?
              </button>
            </div>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={e => { e.preventDefault(); void verifyCode(); }} className="space-y-4" noValidate>
            <p className="text-[15px] leading-relaxed text-neutral-600">
              Kode 6 digit dikirim ke <span className="font-semibold text-neutral-900 break-all">{email}</span> bila email ini terdaftar.
            </p>
            <p className="text-[13px] leading-relaxed text-neutral-500">
              Belum masuk dalam 2 menit? Cek folder Spam. Kalau tetap tidak ada, email ini mungkin belum terdaftar.{' '}
              <button type="button" onClick={() => { setStep('access'); setError(null); }} className="font-semibold text-[#187038] underline-offset-2 hover:underline">
                Minta akses
              </button>
            </p>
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
              oneTimeCode
              tone="login"
            />
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold disabled:opacity-50"
              style={LOGIN_CTA_STYLE}
            >
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <>Masuk <ArrowRight size={16} /></>}
            </button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => { setStep('email'); setError(null); }} className="inline-flex items-center gap-1 rounded-lg py-2 font-medium text-neutral-500 hover:text-neutral-900">
                <ChevronLeft size={15} /> Ganti email
              </button>
              <button
                type="button"
                onClick={() => void sendCode()}
                disabled={loading || cooldown > 0}
                className="rounded-lg py-2 font-semibold text-[#187038] disabled:text-neutral-400"
              >
                {cooldown > 0 ? `Kirim ulang (${cooldown})` : 'Kirim ulang kode'}
              </button>
            </div>
          </form>
        )}

        {step === 'token' && (
          <form onSubmit={e => { e.preventDefault(); void loginWithToken(); }} className="space-y-4" noValidate>
            <div className="relative">
              <KeyRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                id="insurer-login-token"
                aria-label="Link atau token undangan"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={token}
                onChange={e => setToken(e.target.value)}
                placeholder="Tempel link dari email undangan"
                className={`${LOGIN_INPUT_CLS} pl-11 pr-4 font-mono text-sm`}
                disabled={loading}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !token.trim()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold disabled:opacity-50"
              style={LOGIN_CTA_STYLE}
            >
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <>Masuk <ArrowRight size={16} /></>}
            </button>
            <button type="button" onClick={goEmail} className="w-full rounded-xl py-2.5 text-sm font-medium text-neutral-500 hover:text-neutral-900">
              Masuk dengan email
            </button>
          </form>
        )}

        {step === 'access' && (
          <form onSubmit={e => { e.preventDefault(); void requestAccess(); }} className="space-y-3.5" noValidate>
            <p className="text-[15px] leading-relaxed text-neutral-600">
              Tim SurePath akan mendaftarkan email Anda untuk perusahaan asuransi Anda, lalu mengabari lewat email.
            </p>
            <div className="relative">
              <Building2 size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                aria-label="Nama perusahaan asuransi"
                value={access.company}
                onChange={e => setAccess(a => ({ ...a, company: e.target.value }))}
                placeholder="Nama perusahaan asuransi"
                maxLength={120}
                className={`${LOGIN_INPUT_CLS} pl-11 pr-4`}
                disabled={loading}
              />
            </div>
            <div className="relative">
              <User size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                aria-label="Nama Anda"
                autoComplete="name"
                value={access.name}
                onChange={e => setAccess(a => ({ ...a, name: e.target.value }))}
                placeholder="Nama Anda"
                maxLength={120}
                className={`${LOGIN_INPUT_CLS} pl-11 pr-4`}
                disabled={loading}
              />
            </div>
            <div className="relative">
              <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                aria-label="Email kantor untuk akses"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="nama@asuransi.co.id"
                className={`${LOGIN_INPUT_CLS} pl-11 pr-4`}
                disabled={loading}
              />
            </div>
            <input
              aria-label="Nomor telepon (opsional)"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={access.phone}
              onChange={e => setAccess(a => ({ ...a, phone: e.target.value }))}
              placeholder="Nomor telepon (opsional)"
              maxLength={32}
              className={`${LOGIN_INPUT_CLS} px-4`}
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold disabled:opacity-50"
              style={LOGIN_CTA_STYLE}
            >
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <>Kirim permintaan <ArrowRight size={16} /></>}
            </button>
            <button type="button" onClick={goEmail} className="w-full rounded-xl py-2.5 text-sm font-medium text-neutral-500 hover:text-neutral-900">
              Kembali ke masuk
            </button>
          </form>
        )}

        {step === 'access_sent' && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#8CC63F]/15 text-[#187038]">
              <CheckCircle2 size={28} />
            </div>
            <p className="text-[15px] leading-relaxed text-neutral-600">
              Terima kasih. Tim SurePath akan memeriksa dan mengabari <span className="font-semibold text-neutral-900 break-all">{email}</span> setelah akses aktif.
            </p>
            <button
              type="button"
              onClick={goEmail}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold"
              style={LOGIN_CTA_STYLE}
            >
              Kembali ke masuk
            </button>
          </div>
        )}
      </div>
    </LoginSplitShell>
  );
};

export default InsurerLogin;
