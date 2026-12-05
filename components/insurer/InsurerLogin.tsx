// InsurerLogin.tsx — token-based auth gate for /insurerapp (v2.7.59 redesign).
//
// Insurers tidak punya akun Supabase Auth; mereka masuk lewat rolling 7-day
// token yang diterima lewat email undangan (URL ?token=xxx) atau input manual.
// Pada success token disimpan di sessionStorage dan dashboard dimuat.
//
// Visual DNA: emerald bank-grade (konsisten dengan InsurerHero di Dashboard).
// Login screen adalah "first impression" — jadi kita beri branded gradient
// panel kiri (desktop) + card login clean di kanan. Di mobile tumpuk vertikal.
import React, { useState, useEffect } from 'react';
import { ArrowRight, AlertCircle, KeyRound, ShieldCheck, Clock, Mail, FileCheck2, X } from 'lucide-react';
import { getInsurerDashboard } from '../../services/insurerService';
import LoginSplitShell, { LOGIN_CTA_STYLE, LOGIN_INPUT_CLS } from '../shared/LoginSplitShell';
import { triggerAdminRipple } from '../admin/dashboard/ui';

interface InsurerLoginProps {
  initialToken?: string;
  onLoginSuccess: (token: string) => void;
  onBack?: () => void;
}

const InsurerLogin: React.FC<InsurerLoginProps> = ({ initialToken, onLoginSuccess, onBack }) => {
  const [token, setToken] = useState(initialToken ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // URL ?token=xxx → auto-validate on mount.
  useEffect(() => {
    if (initialToken) handleLogin(initialToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  const handleLogin = async (tokenToValidate?: string) => {
    const t = (tokenToValidate ?? token).trim();
    if (!t) { setError('Token wajib diisi'); return; }
    setLoading(true);
    setError(null);
    try {
      const dashboard = await getInsurerDashboard(t);
      sessionStorage.setItem('SUREPATH_INSURER_TOKEN', t);
      sessionStorage.setItem('SUREPATH_INSURER_NAME', dashboard.insurer.name);
      onLoginSuccess(t);
    } catch (e: any) {
      console.error('InsurerLogin error:', e);
      const msg = e?.message ?? '';
      const friendly = msg.includes('Invalid token') || msg.includes('not found')
        ? 'Token tidak valid. Periksa kembali link dari email atau hubungi tim SurePath.'
        : msg.includes('Token expired')
        ? 'Token sudah kedaluwarsa. Minta link baru dari tim SurePath.'
        : `Gagal masuk: ${msg}`;
      setError(friendly);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LoginSplitShell
      eyebrow="Mitra Asuransi SurePath"
      portalTitle="Insurer Portal"
      portalSubtitle="Masukkan token akses dari email undangan SurePath untuk meninjau penempatan polis."
      heroHeadline={
        <>
          Pintu masuk
          <br />
          <span className="text-ds-admin-lime">mitra asuransi.</span>
        </>
      }
      heroDescription="Pusat kontrol pengajuan polis individual, armada B2B, klaim, dan rekonsiliasi premi dari jaringan SurePath — real-time, satu layar."
      features={[
        {
          icon: <ShieldCheck size={17} />,
          title: 'Pengajuan ter-triase otomatis',
          desc: 'AI pre-score dokumen dan foto survey sebelum masuk antrean underwriting Anda.',
        },
        {
          icon: <FileCheck2 size={17} />,
          title: 'Individual & Corporate B2B',
          desc: 'Keputusan cepat, unggah polis PDF, dan terbitkan polis induk armada dalam satu portal.',
        },
        {
          icon: <Clock size={17} />,
          title: 'Token aktif 7 hari',
          desc: 'Auto-renew setiap kali masuk; sesi aman tanpa perlu mengelola password terpisah.',
        },
      ]}
      sessionLabel="Insurer Session"
      brandMark={<ShieldCheck size={26} className="text-ds-admin-lime" />}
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

        <div>
          <label
            htmlFor="insurer-login-token"
            className="block text-2xs font-black uppercase tracking-[0.16em] text-slate-500 mb-1.5"
          >
            Token Akses
          </label>
          <div className="relative">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-ds-admin-forest" size={15} />
            <input
              id="insurer-login-token"
              type="text"
              value={token}
              onChange={e => setToken(e.target.value)}
              placeholder="Paste token dari email…"
              onKeyDown={e => { if (e.key === 'Enter' && !loading && token.trim()) handleLogin(); }}
              className={`${LOGIN_INPUT_CLS} pl-10 pr-10 font-mono text-xs`}
            />
            {token && (
              <button
                type="button"
                onClick={() => { setToken(''); setError(null); }}
                aria-label="Hapus token"
                className="adm-press absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); void handleLogin(); }}
          disabled={loading || !token.trim()}
          className="adm-ripple adm-press w-full h-12 flex justify-center items-center gap-2.5 rounded-2xl font-bold text-xs uppercase tracking-[0.16em] disabled:opacity-45 disabled:cursor-not-allowed hover:brightness-110"
          style={{
            ...LOGIN_CTA_STYLE,
            boxShadow: loading ? 'none' : LOGIN_CTA_STYLE.boxShadow,
            ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.30)',
          }}
        >
          {loading ? (
            <>
              <div className="w-4 h-4 rounded-full border-2 border-white/25 border-t-white animate-spin" />
              Memverifikasi…
            </>
          ) : (
            <>Masuk ke Dashboard <ArrowRight size={15} /></>
          )}
        </button>

        <div className="pt-4 border-t border-emerald-950/10 flex items-start gap-2.5 text-2xs text-slate-500 leading-relaxed">
          <Mail size={13} className="shrink-0 mt-0.5 text-ds-admin-forest" />
          <span>
            Belum terima token? Hubungi tim SurePath untuk minta link akses baru. Token berlaku 7 hari dan diperpanjang otomatis setiap login.
          </span>
        </div>
      </div>
    </LoginSplitShell>
  );
};

export default InsurerLogin;
