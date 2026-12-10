import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { AgArt } from './ui/art';
import InstallAppSheet from '../shared/InstallAppSheet';
import { usePwaInstall, promptInstall, isStandalone, isMobileView } from '../../services/pwaInstall';
import { isAppMode } from '../../services/appViewport';

/* Kartu "Pasang Apps Mitra" di Beranda (v2.17.0).
 *
 * Mitra yang sudah terdaftar tetapi masih membuka /agapps lewat browser
 * diajak memasang aplikasi ke HP. Tidak memblokir: memaksa pemasangan akan
 * mengunci mitra yang memakai browser dalam aplikasi (WhatsApp, Instagram)
 * atau laptop. Sebagai gantinya kartu ini tetap muncul sampai aplikasi
 * terpasang, dan "Nanti" hanya menyembunyikannya selama SNOOZE_DAYS.
 *
 * Begitu mitra membuka versi terpasang, AgentPortal melapor sekali lewat
 * `mark_app_downloaded`, sehingga admin bisa melihat siapa yang sudah pasang. */

const SNOOZE_KEY = 'sp_agent_install_card_snooze_until';
const SNOOZE_DAYS = 3;

const snoozedNow = (): boolean => {
  try {
    const until = Number(localStorage.getItem(SNOOZE_KEY) ?? 0);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
};

export const shouldOfferAgentInstall = (installed: boolean): boolean =>
  !installed && !isStandalone() && !isAppMode() && isMobileView() && !snoozedNow();

interface Props {
  lang: 'ID' | 'EN';
}

const AgentInstallCard: React.FC<Props> = ({ lang }) => {
  const isID = lang !== 'EN';
  const t = (id: string, en: string) => (isID ? id : en);
  const { installed, method } = usePwaInstall();
  const [hidden, setHidden] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (hidden || !shouldOfferAgentInstall(installed)) return null;

  const snooze = () => {
    try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000)); } catch { /* mode privat */ }
    setHidden(true);
  };

  const install = async () => {
    if (method !== 'native') { setSheetOpen(true); return; }
    setBusy(true);
    const outcome = await promptInstall();
    setBusy(false);
    if (outcome === 'accepted') setHidden(true);
    else if (outcome === 'unavailable') setSheetOpen(true);
  };

  return (
    <section className="ag-install-card mx-4" aria-label={t('Pasang Apps Mitra', 'Install Apps Mitra')} data-testid="agent-install-card">
      <AgArt name="onboard-install" width={112} className="ag-install-card__art" />
      <div className="ag-install-card__body">
        <h2 className="ag-install-card__title">{t('Pasang Apps Mitra di HP', 'Install Apps Mitra on your phone')}</h2>
        <p className="ag-install-card__text">
          {t('Buka dengan sekali ketuk dari layar utama, tampil layar penuh tanpa bilah browser.', 'One tap from your home screen, full screen without the browser bar.')}
        </p>
        <button type="button" className="ag-btn ag-btn--primary ag-btn--sm ag-press mt-3" onClick={install} disabled={busy}>
          <Download size={16} aria-hidden="true" />
          {busy ? t('Memasang…', 'Installing…') : method === 'native' ? t('Pasang sekarang', 'Install now') : t('Lihat cara pasang', 'See how')}
        </button>
      </div>
      <button type="button" className="ag-install-card__close ag-press" onClick={snooze} aria-label={t('Sembunyikan selama 3 hari', 'Hide for 3 days')}>
        <X size={16} aria-hidden="true" />
      </button>
      {sheetOpen && (
        <InstallAppSheet lang={lang} onClose={() => setSheetOpen(false)} onInstalled={() => setHidden(true)} />
      )}
    </section>
  );
};

export default AgentInstallCard;
