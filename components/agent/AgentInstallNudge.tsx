import React, { useEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import { usePwaInstall, isMobileView, promptInstall } from '../../services/pwaInstall';
import { accountHasApp, readAskRecord, recordAsk, shouldAutoAsk, shouldShowHomeCard } from '../../services/agentInstall';
import InstallAppSheet from '../shared/InstallAppSheet';
import InstallArt from '../shared/InstallArt';
import { AgButton, AgGlass } from './ui/kit';

// ─── Ajakan pasang Apps Mitra ────────────────────────────────────────────────
//
// Dua permukaan, satu kebijakan (lihat services/agentInstall.ts):
//   • <AgentInstallNudge>  — lembar yang terbuka sendiri setelah onboarding
//     selesai, lalu diulang 1 → 3 → 7 hari sampai aplikasi terpasang.
//   • <AgentInstallCard>   — kartu tetap di Beranda selama belum terpasang.
// Keduanya diam di desktop, di aplikasi yang sudah terpasang, dan selama
// onboarding agen masih terbuka (agar tidak ada dua ajakan sekaligus).

const langStr = (lang: Language) => (lang === Language.EN ? 'EN' : 'ID');

export const AgentInstallNudge: React.FC<{ userId: string | undefined; lang: Language }> = ({ userId, lang }) => {
  const { installed, method } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const askedRef = useRef(false);

  useEffect(() => {
    if (!userId || askedRef.current || open) return;
    const ask = shouldAutoAsk({
      installed,
      method,
      // AgentPortal memasang komponen ini hanya bila perjanjian dan onboarding
      // sudah selesai (termasuk onboarding yang disembunyikan admin, yang tidak
      // menulis flag localStorage) — jadi itulah sumber kebenarannya.
      onboarded: true,
      mobile: isMobileView(),
      accountHasApp: accountHasApp(userId),
      last: readAskRecord(userId),
      now: Date.now(),
    });
    if (!ask) return;
    // Beri Beranda waktu tampil dulu: lembar yang menutupi layar kosong terasa seperti iklan.
    // askedRef diset DI DALAM timer: StrictMode (dan perubahan state pemasangan)
    // menjalankan cleanup lalu efek lagi — tanda yang diset lebih awal akan
    // membatalkan timer tanpa pernah menjadwalkannya ulang.
    const id = window.setTimeout(() => {
      askedRef.current = true;
      recordAsk(userId);
      setOpen(true);
    }, 1200);
    return () => window.clearTimeout(id);
  }, [userId, installed, method, open]);

  if (!open || installed) return null;
  return <InstallAppSheet lang={langStr(lang)} audience="agent" onClose={() => setOpen(false)} />;
};

export const AgentInstallCard: React.FC<{ userId: string | undefined; lang: Language }> = ({ userId, lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const { installed, method, canPrompt } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const [mobile] = useState(() => isMobileView());

  if (!shouldShowHomeCard({ installed, method, mobile })) return null;
  const hasAppElsewhere = !!userId && accountHasApp(userId);

  const onInstall = async () => {
    // Satu ketukan bila browser sudah menyerahkan prompt; selain itu panduan bergambar.
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome !== 'unavailable') return;
    }
    setOpen(true);
  };

  return (
    <div className="ag-rise px-4" style={{ ['--i' as string]: 2 }}>
      <AgGlass strong className="ag-install-card relative overflow-hidden p-4">
        <div className="flex items-center gap-3">
          <InstallArt name="home" appName="SurePath Mitra" className="h-[4.5rem] w-[6.75rem] shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-bold leading-tight" style={{ color: 'var(--spc-text)' }}>
              {hasAppElsewhere
                ? t('Open from your home screen', 'Buka dari layar utama')
                : t('Install Apps Mitra on your phone', 'Pasang Apps Mitra di HP')}
            </p>
            <p className="mt-1 text-[0.8125rem] leading-snug" style={{ color: 'var(--spc-text-2)' }}>
              {hasAppElsewhere
                ? t('You already installed it — the app is faster than this browser tab.', 'Aplikasinya sudah terpasang — lebih cepat daripada tab browser ini.')
                : t('One-tap access, full screen, and commission notifications.', 'Sekali ketuk, layar penuh, dan notifikasi komisi.')}
            </p>
          </div>
        </div>
        <div className="mt-3">
          <AgButton variant="primary" size="sm" icon="download" onClick={onInstall} className="w-full">
            {hasAppElsewhere
              ? t('How to open it', 'Cara membukanya')
              : canPrompt ? t('Install now', 'Pasang sekarang') : t('See how (1 minute)', 'Lihat caranya (1 menit)')}
          </AgButton>
        </div>
      </AgGlass>
      {open && <InstallAppSheet lang={langStr(lang)} audience="agent" onClose={() => setOpen(false)} />}
    </div>
  );
};

export default AgentInstallNudge;
