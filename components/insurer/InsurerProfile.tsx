// InsurerProfile.tsx — Profil tab. Insurer info + PWA install + logout.

import React, { useState, useEffect } from 'react';
import { LogOut, Moon, Sun, Download, Shield, Smartphone, Info, ChevronRight, AlertTriangle, Mail, Phone, User } from 'lucide-react';
import { Language } from '../../types';
import { SectionLabel } from '../shared/cards';
import { SkeletonCard, useToast, useConfirmDialog } from '../ui';
import { useT } from '../../src/i18n';
import { APP_VERSION } from '../../src/version';
import { getInsurerDashboard, insurerLogout, type InsurerProfile as InsurerProfileData } from '../../services/insurerService';
import ModuleIcon from '../shared/ModuleIcon';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import InsurerFaqSection from './InsurerFaqSection';

interface Props {
  authToken: string;
  lang: Language;
  onLogout: () => void;
  insurerName: string;
  darkMode: boolean;
  onToggleDark: () => void;
}

function usePwaInstall() {
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
  );
  useEffect(() => {
    const handler = (e: any) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstallEvent(null); setIsStandalone(true); };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const promptInstall = async () => {
    if (!installEvent) return { ok: false, reason: 'not-available' };
    installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    return { ok: choice?.outcome === 'accepted', reason: choice?.outcome };
  };
  return { canInstall: !!installEvent, isStandalone, promptInstall };
}

const InsurerProfile: React.FC<Props> = ({ authToken, lang, onLogout, insurerName, darkMode, onToggleDark }) => {
  const t = useT(lang);
  const toast = useToast();
  const confirm = useConfirmDialog();
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();
  const [profile, setProfile] = useState<InsurerProfileData | null>(null);
  const [tokenExpiry, setTokenExpiry] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingProfile(true);
    getInsurerDashboard(authToken)
      .then(d => {
        if (!active) return;
        setProfile(d.insurer);
        setTokenExpiry(d.token_expires_at ?? null);
      })
      .catch(e => { if (active) toast.error(`Gagal memuat profil: ${e.message}`); })
      .finally(() => { if (active) setLoadingProfile(false); });
    return () => { active = false; };
  }, [authToken, toast]);

  const handleInstall = async () => {
    const res = await promptInstall();
    if (res.ok) toast.success('Aplikasi insurer berhasil dipasang');
    else if (res.reason === 'not-available') toast.info('PWA install belum tersedia. Gunakan menu browser → Add to Home Screen.', { duration: 6000 });
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: t('Exit Insurer Portal', 'Keluar dari Insurer Portal'),
      description: 'Sesi aktif Anda akan diakhiri dan token akses langsung dicabut di server. Anda perlu masuk kembali dengan OTP atau tautan baru untuk mengakses portal.',
      confirmLabel: 'Keluar',
      variant: 'danger',
    });
    if (!ok) return;
    // FIX v2.7.56 (audit): token dihapus juga di server — logout tanpa
    // invalidasi sisi server menyisakan bearer yang masih hidup. Fire-and-forget
    // dengan catch: sesi lokal tetap berakhir walau panggilan gagal.
    insurerLogout(authToken).catch(() => {});
    sessionStorage.removeItem('SUREPATH_INSURER_TOKEN');
    sessionStorage.removeItem('SUREPATH_INSURER_NAME');
    onLogout();
  };

  if (loadingProfile && !profile) {
    return (
      <div className="px-5 pt-5 space-y-4 pb-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-6 pb-4">
      {/* Profile card — AVG Polished White hero with dark-mode twin */}
      <div
        className="relative overflow-hidden rounded-[1.75rem] border border-neutral-200/80 dark:border-emerald-900/60 p-6 text-neutral-900 dark:text-white shadow-ds-sm"
        style={{ background: 'var(--ds-admin-hero, #ffffff)' }}
      >
        <div
          aria-hidden
          className="absolute -top-12 -right-12 w-48 h-48 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(0,196,108,0.14) 0%, transparent 70%)' }}
        />
        <svg aria-hidden className="absolute right-0 bottom-0 h-4/5 opacity-40 dark:opacity-20 pointer-events-none" viewBox="0 0 200 140" fill="none">
          <circle cx="185" cy="130" r="76" stroke="#00C46C" strokeWidth="1.2" />
          <circle cx="185" cy="130" r="50" stroke="#00C46C" strokeWidth="1.2" />
        </svg>
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center ring-4 ring-emerald-500/15 bg-emerald-50 dark:bg-white/10 backdrop-blur-sm">
            <ModuleIcon id="insurers" size={44} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.2em] text-emerald-700 dark:text-ds-admin-lime">Mitra Asuransi</p>
            <p className="text-lg font-black tracking-tight truncate mt-0.5 text-neutral-900 dark:text-white">{profile?.name ?? insurerName}</p>
            {profile?.pic_name && (
              <p className="text-xs text-neutral-600 dark:text-white/80 truncate mt-0.5">PIC: {profile.pic_name}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-ds-admin-lime/20 dark:border-ds-admin-lime/30 dark:text-ds-admin-lime px-2.5 py-0.5 rounded-full text-2xs font-bold">
                Active
              </span>
              {tokenExpiry && (
                <span className="bg-neutral-100 border border-neutral-200 text-neutral-700 dark:bg-white/15 dark:border-white/15 dark:text-white px-2.5 py-0.5 rounded-full text-2xs font-bold">
                  Token: {new Date(tokenExpiry).toLocaleDateString('id-ID')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* PIC info */}
      {profile && (
        <div>
          <SectionLabel>Kontak PIC</SectionLabel>
          <div className="bg-ds-card border border-ds-border rounded-[1.5rem] shadow-ds-sm divide-y divide-ds-border overflow-hidden">
            {profile.pic_name && (
              <div className="flex items-center gap-3 p-4">
                <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center"><User size={16} /></div>
                <div className="flex-1"><p className="text-sm font-bold text-ds-ink">{profile.pic_name}</p><p className="text-xs text-ds-ink3">Nama PIC</p></div>
              </div>
            )}
            {profile.pic_email && (
              <div className="flex items-center gap-3 p-4">
                <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center"><Mail size={16} /></div>
                <div className="flex-1"><p className="text-sm font-bold text-ds-ink break-all">{profile.pic_email}</p><p className="text-xs text-ds-ink3">Email PIC</p></div>
              </div>
            )}
            {profile.pic_phone && (
              <div className="flex items-center gap-3 p-4">
                <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest flex items-center justify-center"><Phone size={16} /></div>
                <div className="flex-1"><p className="text-sm font-bold text-ds-ink">{profile.pic_phone}</p><p className="text-xs text-ds-ink3">Telepon PIC</p></div>
              </div>
            )}
            {!profile.pic_name && !profile.pic_email && !profile.pic_phone && (
              <div className="p-4 text-center text-xs text-ds-ink3">Data PIC belum diisi oleh admin SurePath.</div>
            )}
          </div>
        </div>
      )}

      {/* Pengaturan */}
      <div>
        <SectionLabel>Pengaturan</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-[1.5rem] shadow-ds-sm divide-y divide-ds-border overflow-hidden">
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onToggleDark(); }}
            className="adm-ripple adm-press w-full flex items-center gap-3 p-4 hover:bg-ds-card2 transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-ds-card2 flex items-center justify-center">
              {darkMode ? <Sun size={16} className="text-ds-amber" /> : <Moon size={16} className="text-ds-ink2" />}
            </div>
            <span className="flex-1 text-left text-sm font-bold text-ds-ink">{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
            <ChevronRight size={16} className="text-ds-ink3" />
          </button>
        </div>
      </div>

      {/* PWA Install */}
      <div>
        <SectionLabel>Pasang Aplikasi (PWA)</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-[1.5rem] shadow-ds-sm p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center shrink-0">
              <Smartphone size={18} className="text-ds-admin-forest" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">{isStandalone ? 'Aplikasi sudah terpasang' : 'Pasang Insurer Portal di perangkat'}</p>
              <p className="text-xs text-ds-ink3 mt-0.5 leading-relaxed">
                {isStandalone ? 'Notifikasi aktif. Buka dari layar utama.' : 'Pasang sebagai PWA untuk notifikasi pengajuan baru real-time.'}
              </p>
              {!isStandalone && (
                <button
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); void handleInstall(); }}
                  disabled={!canInstall}
                  className="adm-ripple adm-press mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-ds-admin-forest text-white disabled:opacity-60"
                >
                  <Download size={13} />{canInstall ? 'Pasang Sekarang' : 'Tambahkan ke Layar Utama'}
                </button>
              )}
              {!canInstall && !isStandalone && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <p className="text-2xs text-amber-700 dark:text-amber-400 leading-relaxed flex items-start gap-1.5">
                    <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                    <span>iOS Safari: tap Share → Add to Home Screen. Chrome Android: menu ⋮ → Add to Home screen.</span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Panduan & FAQ Insurer */}
      <InsurerFaqSection />

      {/* Info */}
      <div>
        <SectionLabel>Keamanan & Info</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-[1.5rem] shadow-ds-sm divide-y divide-ds-border overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center"><Shield size={16} className="text-ds-admin-forest" /></div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Sesi Aman</p>
              <p className="text-xs text-ds-ink3">Token-based auth · rolling 7-day</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-xl bg-ds-card2 flex items-center justify-center"><Info size={16} className="text-ds-ink2" /></div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Versi Aplikasi</p>
              <p className="text-xs text-ds-ink3">v{APP_VERSION} · PT Ruang Proteksi Indonesia</p>
            </div>
          </div>
        </div>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={(e) => { triggerAdminRipple(e); void handleLogout(); }}
        className="adm-ripple adm-press w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold bg-rose-500 text-white"
      >
        <LogOut size={16} /> Keluar
      </button>

      <p className="text-center text-2xs text-ds-ink3 font-bold uppercase tracking-wider pt-2">
        SurePath Insurer Portal · v{APP_VERSION}
      </p>
    </div>
  );
};

export default InsurerProfile;
