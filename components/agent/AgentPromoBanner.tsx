// Bagian "Promosi" di Beranda Mitra (v2.80.0, kartu berfoto sejak v2.98.0).
//
// Dua isi dalam satu rel geser:
//   1. Promosi dari admin: `sp_website_config` pada `promo_banner_agent` (diatur
//      di Admin, Banner Promo, pilihan Apps Mitra), lalu `promo_banner` sebagai
//      cadangan. Bisa ditutup, diingat per isi.
//   2. Poster siap bagikan dengan nama dan kode mitra (services/promoPoster.ts),
//      hanya untuk mitra yang sudah boleh menjual. Urutan kartu, foto, dan
//      gayanya diacak tiap kali Beranda dibuka; kartu pertama tampil lebar.
//
// Tidak ada yang bergeser sendiri: relnya hanya bergerak bila digeser jari.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { fetchWebsiteSection, type SpWebsiteConfig } from '../../services/supabaseService';
import { safeAgentUrl } from '../../services/agentSecurity';
import { cardFocus, drawVersion, posterPhoto, POSTERS, shuffled, type PosterOwner } from '../../services/promoPoster';
import { Language } from '../../types';
import { AgIcon, AgSection, triggerAgRipple } from './ui/kit';
import PosterSheet, { type PosterChoice } from './promosi/PosterSheet';

/** Kunci memuat waktu ubahnya, jadi promosi baru dari admin tampil lagi. */
const dismissKey = (c: SpWebsiteConfig) => `sp_banner_agent_dismissed_${c.id ?? c.section_key}_${c.updated_at ?? ''}`;

interface AdminPromo {
  key: string;
  headline: string;
  body: string;
  cta: string;
  imageUrl?: string;
  ctaUrl?: string;
}

interface Props {
  lang: Language;
  /** Dipakai Beranda untuk membuka layar yang ditunjuk kartu. */
  onNavigate?: (tab: string) => void;
  /** Nama dan kode untuk poster. Kosong = poster tidak ditawarkan. */
  owner?: PosterOwner;
  index?: number;
}

const AgentPromoBanner: React.FC<Props> = ({ lang, onNavigate, owner, index = 3 }) => {
  const en = lang === Language.EN;
  const t = (eng: string, id: string) => (en ? eng : id);
  const [promo, setPromo] = useState<AdminPromo | null>(null);
  const [poster, setPoster] = useState<PosterChoice | null>(null);
  const [cards] = useState<PosterChoice[]>(() => shuffled(POSTERS).map(spec => ({ spec, version: drawVersion(spec) })));
  const rail = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let cancelled = false;
    const adopt = (data: SpWebsiteConfig | null): boolean => {
      if (cancelled || !data || !data.is_visible || !data.headline) return false;
      const key = dismissKey(data);
      let closed = false;
      try { closed = localStorage.getItem(key) === 'true'; } catch { /* penyimpanan dimatikan: anggap belum ditutup */ }
      if (!closed) {
        setPromo({
          key,
          headline: data.headline,
          body: data.subtitle ?? '',
          cta: data.cta_text || t('See products', 'Lihat produk'),
          imageUrl: safeAgentUrl(data.extra_json?.image_url as string | undefined) ?? undefined,
          ctaUrl: safeAgentUrl(data.extra_json?.cta_url as string | undefined) ?? undefined,
        });
      }
      return true;
    };
    fetchWebsiteSection('promo_banner_agent')
      .then(data => (adopt(data) ? null : fetchWebsiteSection('promo_banner')))
      .then(fallback => { if (fallback) adopt(fallback); })
      .catch(() => { /* promosi bersifat opsional: diam saja bila gagal */ });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Promosi admin datang belakangan dan disisipkan di depan poster; tanpa ini
  // peramban menahan poster di tempatnya dan promosinya tidak terlihat.
  useLayoutEffect(() => { if (promo && rail.current) rail.current.scrollLeft = 0; }, [promo]);

  const dismiss = () => {
    if (!promo) return;
    try { localStorage.setItem(promo.key, 'true'); } catch { /* abaikan */ }
    setPromo(null);
  };
  const openPromo = () => {
    if (promo?.ctaUrl) window.open(promo.ctaUrl, '_blank', 'noopener,noreferrer');
    else onNavigate?.('quotes');
  };

  if (!promo && !owner) return null;

  return (
    <AgSection title={t('Promotion', 'Promosi')} index={index}>
      <ul ref={rail} className="agb-promo" data-single={!owner || undefined}>
        {promo && (
          <li className="agb-promo__item agb-promo__item--wide">
            <button type="button" onClick={(e) => { triggerAgRipple(e); openPromo(); }} aria-label={`${promo.headline}. ${promo.cta}`} className="agb-promo__card ag-press ag-ripple" data-kind="admin" data-photo={promo.imageUrl ? 'true' : undefined}>
              {promo.imageUrl
                ? <img src={promo.imageUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="agb-promo__photo" />
                : <span className="agb-promo__icon" aria-hidden="true"><AgIcon name="promo" paper size={84} managedId={false} /></span>}
              <span className="agb-promo__text">
                <span className="agb-promo__title">{promo.headline}</span>
                {promo.body && <span className="agb-promo__body">{promo.body}</span>}
                <span className="agb-promo__cta">{promo.cta}</span>
              </span>
            </button>
            <button type="button" onClick={dismiss} aria-label={t('Dismiss promo', 'Tutup promosi')} className="agb-promo__close"><X size={15} /></button>
          </li>
        )}
        {owner && cards.map(({ spec, version }, i) => {
          const lead = i === 0;
          return (
            <li key={spec.id} className={`agb-promo__item${lead ? ' agb-promo__item--wide' : ''}`}>
              <button type="button" onClick={(e) => { triggerAgRipple(e); setPoster({ spec, version }); }} aria-haspopup="dialog" className="agb-promo__card ag-press ag-ripple" data-poster={spec.id}>
                <img
                  src={posterPhoto(version.photo, !lead)} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false}
                  className="agb-promo__photo" style={{ objectPosition: `50% ${cardFocus(version.photo)}%` }}
                />
                <span className="agb-promo__text">
                  {lead && !en && <span className="agb-promo__tag">{spec.title}</span>}
                  <span className="agb-promo__title">{en ? spec.titleEn : lead ? version.copy.headline : spec.title}</span>
                  <span className="agb-promo__cta">{t('Share poster', 'Bagikan poster')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {owner && <PosterSheet choice={poster} onClose={() => setPoster(null)} owner={owner} en={en} />}
    </AgSection>
  );
};

export default AgentPromoBanner;
