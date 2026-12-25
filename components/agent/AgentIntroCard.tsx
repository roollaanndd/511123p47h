// Kartu "Kenali aplikasi" di Beranda (v2.81.0). Pengenalan aplikasi tidak lagi
// terbuka sendiri setelah mendaftar: mitra baru langsung sampai di Beranda, dan
// membukanya kalau mau. Setelah kartunya ditutup, jalannya tetap ada di Profil.
import React, { useEffect, useState } from 'react';
import { Language } from '../../types';
import { fetchWebsiteSection } from '../../services/supabaseService';
import AgIcon from './ui/AgIcon';
import PaperScene from './ui/PaperScene';

const AgentIntroCard: React.FC<{ lang: Language; onOpen: () => void; onDismiss: () => void }> = ({ lang, onOpen, onDismiss }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  // Admin bisa mematikan pengenalan dari CMS (sp_website_config 'onboarding').
  // Kartunya menunggu jawaban itu supaya tidak muncul lalu hilang.
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchWebsiteSection('onboarding')
      .then(cfg => { if (alive) setAllowed(cfg?.is_visible !== false); })
      .catch(() => { if (alive) setAllowed(true); });
    return () => { alive = false; };
  }, []);
  if (!allowed) return null;
  return (
    <section className="ag-rise px-4 pt-3" aria-label={t('Get to know the app', 'Kenali aplikasi')}>
      <div className="ag-glass agb-intro">
        <button type="button" className="agb-intro__open ag-press" onClick={onOpen}>
          <span className="agb-intro__art" aria-hidden="true"><PaperScene name="komisi" /></span>
          <span className="min-w-0">
            <span className="agb-intro__title">{t('Get to know the app', 'Kenali aplikasi')}</span>
            <span className="agb-intro__body">{t('What you can do here, how to install it, and a first step.', 'Yang bisa Anda lakukan, cara memasangnya di HP, dan langkah pertama.')}</span>
          </span>
        </button>
        <button type="button" className="agb-intro__close ag-press" onClick={onDismiss} aria-label={t('Hide this card', 'Tutup kartu ini')}>
          <AgIcon name="close" size={18} strokeWidth={2.2} managedId={false} />
        </button>
      </div>
    </section>
  );
};

export default AgentIntroCard;
