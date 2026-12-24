// OperatorProfile.tsx — Profil tab. Operator info + PWA install menu in footer.
import React, { useState, useEffect } from 'react';
import { LogOut, Moon, Sun, Download, Shield, Smartphone, Info, ChevronRight, AlertTriangle } from 'lucide-react';
import { Language } from '../../types';
import { SectionLabel } from '../shared/cards';
import { useToast, useConfirmDialog } from '../ui';
import { useT } from '../../src/i18n';
import { APP_VERSION } from '../../src/version';

interface Props {
  operator: any;
  lang: Language;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
}

// ── Tiny PWA install hook (re-implemented here to keep operator app self-contained) ──
function usePwaInstall() {
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
  );

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', () => {
      setInstallEvent(null);
      setIsStandalone(true);
    });
    return () => window.removeEventListener('beforeinstallprompt', handler);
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

const OperatorProfile: React.FC<Props> = ({ operator, lang, onLogout, darkMode, onToggleDark }) => {
  const t = useT(lang);
  const toast = useToast();
  const confirm = useConfirmDialog();
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();

  const handleInstall = async () => {
    const res = await promptInstall();
    if (res.ok) {
      toast.success('Aplikasi operator berhasil dipasang');
    } else if (res.reason === 'not-available') {
      toast.info('PWA install belum tersedia. Gunakan menu browser → Add to Home Screen.', { duration: 6000 });
    } else if (res.reason === 'dismissed') {
      toast.info('Instalasi dibatalkan');
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: t('Exit Operator App', 'Keluar dari Operator App'),
      description: 'Anda akan keluar dari sesi operator. Notifikasi pop-up tidak akan aktif sampai Anda masuk kembali.',
      confirmLabel: 'Keluar',
      variant: 'danger',
    });
    if (!ok) return;
    onLogout();
  };

  return (
    <div className="px-5 pt-5 space-y-6 pb-4">
      {/* Profile card — AVG Polished White hero with dark-mode twin */}
      <div
        className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 dark:border-emerald-900/60 p-6 text-slate-900 dark:text-white shadow-ds-sm"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(180deg, #ffffff 0%, #f8fcfa 100%))' }}
      >
        <div aria-hidden className="absolute -right-14 -top-16 h-48 w-48 rounded-full border border-emerald-500/15 dark:border-white/10 pointer-events-none" />
        <div aria-hidden className="absolute -right-24 top-10 h-56 w-56 rounded-full border border-emerald-500/10 dark:border-white/5 pointer-events-none" />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black text-white sp-keep-white-text ring-4 ring-emerald-500/20 shrink-0"
            style={{ background: 'linear-gradient(135deg, #00C46C, #187038)' }}>
            {operator?.name?.charAt(0)?.toUpperCase() ?? 'O'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-emerald-700 dark:text-ds-admin-lime">Operator Internal</p>
            <p className="text-lg font-black tracking-tight truncate mt-0.5 text-slate-900 dark:text-white">{operator?.name ?? 'Operator'}</p>
            <p className="text-xs text-slate-600 dark:text-white/80 truncate">{operator?.email ?? '-'}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="bg-slate-100 border border-slate-200 text-slate-700 dark:bg-white/15 dark:border-white/15 dark:text-white px-2.5 py-0.5 rounded-full text-2xs font-bold">
                {operator?.nodeId ?? 'SP-OP'}
              </span>
              <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-ds-admin-lime dark:text-emerald-950 px-2.5 py-0.5 rounded-full text-2xs font-black">Active</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pengaturan */}
      <div>
        <SectionLabel>Pengaturan</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-2xl divide-y divide-ds-border overflow-hidden">
          <button
            onClick={onToggleDark}
            className="w-full flex items-center gap-3 p-4 hover:bg-ds-card2 active:scale-[0.99] transition-all"
          >
            <div className="w-9 h-9 rounded-full bg-ds-card2 flex items-center justify-center">
              {darkMode ? <Sun size={16} className="text-ds-amber" /> : <Moon size={16} className="text-ds-ink2" />}
            </div>
            <span className="flex-1 text-left text-sm font-bold text-ds-ink">
              {darkMode ? 'Mode Terang' : 'Mode Gelap'}
            </span>
            <ChevronRight size={16} className="text-ds-ink3" />
          </button>
        </div>
      </div>

      {/* PWA Install — footer menu */}
      <div>
        <SectionLabel>Pasang Aplikasi (PWA)</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-ds-green-tint flex items-center justify-center shrink-0">
              <Smartphone size={18} className="text-ds-green" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">
                {isStandalone ? 'Aplikasi sudah terpasang' : 'Pasang Operator App di perangkat Anda'}
              </p>
              <p className="text-xs text-ds-ink3 mt-0.5 leading-relaxed">
                {isStandalone
                  ? 'Notifikasi pop-up aktif. Buka dari layar utama untuk pengalaman terbaik.'
                  : 'Pasang sebagai PWA agar notifikasi pop-up pengajuan baru tetap aktif bahkan saat aplikasi ditutup.'}
              </p>
              {!isStandalone && (
                <button
                  onClick={handleInstall}
                  disabled={!canInstall}
                  className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-ds-green text-ds-on-green active:scale-95 transition-transform disabled:opacity-60"
                >
                  <Download size={13} />
                  {canInstall ? 'Pasang Sekarang' : 'Tambahkan ke Layar Utama'}
                </button>
              )}
              {!canInstall && !isStandalone && (
                <div className="mt-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed flex items-start gap-1.5">
                    <AlertTriangle size={10} className="shrink-0 mt-0.5" />
                    <span>
                      iOS Safari: tap tombol Share → Add to Home Screen. Chrome Android: tap menu ⋮ → Add to Home screen.
                    </span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Keamanan & Info */}
      <div>
        <SectionLabel>Keamanan & Info</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-2xl divide-y divide-ds-border overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-full bg-ds-card2 flex items-center justify-center">
              <Shield size={16} className="text-ds-green" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Sesi Aman</p>
              <p className="text-xs text-ds-ink3">Masuk dengan email dan kata sandi</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-full bg-ds-card2 flex items-center justify-center">
              <Info size={16} className="text-ds-ink2" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Versi Aplikasi</p>
              <p className="text-xs text-ds-ink3">v{APP_VERSION} · PT Ruang Proteksi Indonesia</p>
            </div>
          </div>
        </div>
      </div>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold bg-rose-500 text-white active:scale-[0.98] transition-transform"
      >
        <LogOut size={16} /> Keluar
      </button>

      <p className="text-center text-[10px] text-ds-ink3 font-bold uppercase tracking-widest pt-2">
        SurePath Operator · v{APP_VERSION}
      </p>
    </div>
  );
};

export default OperatorProfile;
