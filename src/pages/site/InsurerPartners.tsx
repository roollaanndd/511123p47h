// InsurerPartners.tsx — Live OJK-licensed insurer partner showcase.
// Fetches active rows (and uploaded logos) from `sp_insurers` with graceful
// fallback to the verified static list in `insurerPartners.ts`, using
// multiply-blended logo plates and OKLCH shimmer skeletons while loading.

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { Reveal, SectionLabel, SITE_ICON_STROKE, useT, useSiteTheme } from './siteKit';
import { INSURER_PARTNERS, type InsurerPartner } from './insurerPartners';
import { supabase } from '../../../services/supabaseService';
import { Language } from '../../../types';

interface Props {
  lang: Language;
  darkMode: boolean;
  /** Section background forwarded by the host page to keep rhythm intact. */
  background?: string;
  /** `false` on the homepage where the section acts as a compact trust strip. */
  showIntro?: boolean;
}

interface LivePartner extends InsurerPartner {
  featured?: boolean;
  accent?: string | null;
}

let cachedPartners: LivePartner[] | null = null;

function mergeLiveInsurers(rows: Array<{
  name?: string | null;
  logo_url?: string | null;
  featured?: boolean | null;
  accent_color?: string | null;
}>): LivePartner[] {
  const byKey = new Map<string, LivePartner>();
  for (const row of rows) {
    const rawName = String(row.name ?? '').trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    const existing = byKey.get(key);
    const logo = row.logo_url && /^https?:\/\//i.test(row.logo_url) ? row.logo_url : null;
    if (!existing) {
      byKey.set(key, {
        name: rawName,
        logo,
        featured: Boolean(row.featured),
        accent: row.accent_color ?? null,
      });
    } else {
      // Prefer whichever row carries a logo or featured flag
      if (!existing.logo && logo) existing.logo = logo;
      if (row.featured) existing.featured = true;
    }
  }
  const merged = Array.from(byKey.values());
  return merged.length > 0 ? merged : INSURER_PARTNERS;
}

const InsurerPartners: React.FC<Props> = ({ lang, darkMode, background, showIntro = true }) => {
  const t = useT(lang);
  const { cardBorder, textMain, textMuted, accent } = useSiteTheme(darkMode);
  const [partners, setPartners] = useState<LivePartner[]>(() => cachedPartners ?? INSURER_PARTNERS);
  const [loading, setLoading] = useState(!cachedPartners);

  useEffect(() => {
    if (cachedPartners) return;
    let alive = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('sp_insurers')
          .select('name, logo_url, featured, accent_color, sort_order')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true });
        if (!alive) return;
        if (!error && Array.isArray(data) && data.length > 0) {
          const merged = mergeLiveInsurers(data);
          cachedPartners = merged;
          setPartners(merged);
        }
      } catch {
        // Fallback silently to verified INSURER_PARTNERS
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  return (
    <section
      className={showIntro ? 'py-20 px-6' : 'py-14 px-6'}
      style={{ background, borderTop: `1px solid ${cardBorder}` }}
    >
      <div className="max-w-6xl mx-auto">
        <Reveal>
          <div className={showIntro ? 'mb-11 max-w-2xl' : 'mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4'}>
            <div>
              <SectionLabel darkMode={darkMode}>{t('Mitra Asuransi Resmi', 'Official Insurance Partners')}</SectionLabel>
              <h2
                className="font-bold leading-tight tracking-tight"
                style={{ fontSize: showIntro ? 'clamp(1.75rem,4vw,2.75rem)' : 'clamp(1.35rem,3vw,2.1rem)', color: textMain }}
              >
                {t('Polismu diterbitkan ', 'Your policy is issued by ')}
                <span style={{ color: accent }}>{t('perusahaan berizin OJK', 'OJK-licensed insurers')}</span>
              </h2>
            </div>
            {showIntro ? (
              <p className="text-sm leading-relaxed mt-3" style={{ color: textMuted }}>
                {t(
                  'SurePath bukan perusahaan asuransi. Kami memasarkan produk dari perusahaan asuransi berizin dan diawasi Otoritas Jasa Keuangan — dan inilah mitra yang menerbitkan polismu.',
                  'SurePath is not an insurance company. We market products from insurers licensed and supervised by Indonesia\'s Financial Services Authority — these are the partners that issue your policy.',
                )}
              </p>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full site-alpha-border self-start md:self-auto"
                style={{ background: 'var(--site-surface)', color: textMuted }}>
                <ShieldCheck size={14} strokeWidth={SITE_ICON_STROKE} style={{ color: accent }} />
                {t(`${partners.length} mitra aktif terverifikasi`, `${partners.length} verified active partners`)}
              </span>
            )}
          </div>
        </Reveal>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="site-card p-5 h-24 flex items-center justify-center">
                <div className="site-skel h-7 w-28 rounded-lg" />
              </div>
            ))}
          </div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 list-none p-0 m-0">
            {partners.map((p, i) => (
              <Reveal key={p.name} delay={i * 45}>
                <li
                  className="site-card px-4 py-4 h-full min-h-[96px] flex flex-col items-center justify-center text-center gap-2"
                  style={{ ['--spx-accent' as string]: p.accent || accent }}
                >
                  {p.featured && (
                    <span
                      className="inline-flex items-center gap-1 text-2xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--site-accent-soft)', color: accent }}
                    >
                      <Sparkles size={10} strokeWidth={SITE_ICON_STROKE} />
                      {t('Pilihan', 'Featured')}
                    </span>
                  )}
                  {p.logo ? (
                    <div className="site-logo-stage w-full px-3 py-2 flex items-center justify-center">
                      <img
                        src={p.logo}
                        alt={p.name}
                        loading="lazy"
                        className="site-blend-logo max-h-9 w-auto object-contain"
                        style={{ maxWidth: '100%' }}
                      />
                    </div>
                  ) : (
                    <span className="text-xs sm:text-sm font-bold leading-snug" style={{ color: textMain }}>
                      {p.name}
                    </span>
                  )}
                </li>
              </Reveal>
            ))}
          </ul>
        )}

        <Reveal delay={100}>
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed" style={{ color: textMuted }}>
            <ShieldCheck size={14} strokeWidth={SITE_ICON_STROKE} style={{ color: accent, flexShrink: 0, marginTop: 2 }} />
            <span>
              {t(
                'Setiap polis diterbitkan langsung oleh perusahaan asuransi mitra yang berizin dan diawasi Otoritas Jasa Keuangan (OJK).',
                'Every policy is issued directly by a partner insurer licensed and supervised by the Financial Services Authority (OJK).',
              )}
            </span>
          </p>
        </Reveal>
      </div>
    </section>
  );
};

export default InsurerPartners;
