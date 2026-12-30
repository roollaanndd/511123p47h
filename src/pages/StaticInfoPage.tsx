import React, { useEffect, useState } from 'react';
import {
  Briefcase, Award, Handshake,
  Lock, ScrollText, Shield, ArrowRight,
  Download,
} from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero, PaperStage, AppPhone } from './site/kertas';
import { Mascot } from '../../components/ui/Mascot';
import { SitePageProps, useSiteTheme, useSiteChrome, Reveal3D } from './site/siteKit';
import { Language } from '../../types';
import { STATIC_CONTENT, Loc } from './staticPagesContent';

interface Props extends SitePageProps {
  pageId: string;
}

type Meta = { Icon: React.FC<{ size?: number; style?: React.CSSProperties }>; color: string; color2: string; label: Loc };

const META: Record<string, Meta> = {
  careers:     { Icon: Briefcase,  color: '#187038', color2: '#7DB843', label: ['Karir', 'Careers'] },
  agents:      { Icon: Award,      color: '#187038', color2: '#7DB843', label: ['Program Mitra', 'Partner Program'] },
  partnership: { Icon: Handshake,  color: '#187038', color2: '#7DB843', label: ['Kemitraan', 'Partnership'] },
  privacy:     { Icon: Lock,       color: '#187038', color2: '#7DB843', label: ['Legal', 'Legal'] },
  terms:       { Icon: ScrollText, color: '#187038', color2: '#7DB843', label: ['Legal', 'Legal'] },
  security:    { Icon: Shield,     color: '#187038', color2: '#7DB843', label: ['Keamanan', 'Security'] },
  cookie:      { Icon: Shield,     color: '#187038', color2: '#7DB843', label: ['Legal', 'Legal'] },
  refund:      { Icon: ScrollText, color: '#187038', color2: '#7DB843', label: ['Legal', 'Legal'] },
};

// ── Scroll progress bar — thin accent line that fills as you read ─────────────
const ScrollProgress: React.FC<{ color: string; color2: string }> = ({ color, color2 }) => {
  const [p, setP] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setP(max > 0 ? window.scrollY / max : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className="fixed top-0 left-0 right-0 h-[3px] z-[60] pointer-events-none">
      <div className="h-full transition-[width] duration-150 ease-out rounded-r-full"
        style={{ width: `${p * 100}%`, background: `linear-gradient(90deg, ${color}, ${color2})` }} />
    </div>
  );
};

// Dirender di dalam SiteLayout, jadi memakai jalur pasang yang sama dengan header.
const TombolPasang: React.FC<{ en: boolean }> = ({ en }) => {
  const { onInstall, installed } = useSiteChrome();
  if (installed) return null;
  return <button type="button" onClick={() => onInstall('agents')} className="sk-btn sk-btn--ghost"><Download size={18} /> {en ? 'Install the app' : 'Pasang aplikasinya'}</button>;
};

const StaticInfoPage: React.FC<Props> = (props) => {
  const { pageId, lang, navigate, onSignIn, darkMode } = props;
  const content = STATIC_CONTENT[pageId];
  const meta = META[pageId];
  const isEN = lang === Language.EN;
  const L = (loc: Loc) => (isEN ? loc[1] : loc[0]);
  const th = useSiteTheme(darkMode);

  if (!content || !meta) {
    return (
      <SiteLayout {...props}>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center flex flex-col items-center">
            <Mascot pose="search" size={120} className="mb-3" />
            <p className="mb-4 font-semibold" style={{ color: th.textMain }}>{isEN ? 'Page not found.' : 'Halaman tidak ditemukan.'}</p>
            <button onClick={() => navigate('/')} className="text-sm font-bold whitespace-nowrap" style={{ color: th.accent }}>
              ← {isEN ? 'Back to Home' : 'Kembali ke Beranda'}
            </button>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const { color, color2 } = meta;
  const cta = content.ctaLabel;
  // careers/partnership use mailto; everything else opens the app sign-in.
  const mailtoFor: Record<string, string> = {
    careers:     'mailto:halo@myinsurepath.com',
    partnership: 'mailto:halo@myinsurepath.com',
  };
  const handleCta = () => {
    const mail = mailtoFor[pageId];
    if (mail) { window.location.href = mail; return; }
    onSignIn();
  };

  return (
    <SiteLayout {...props}>
      <ScrollProgress color={color} color2={color2} />

      {/* ═══ Hero ═══ */}
      {pageId === 'agents' ? (
        <PageHero
          eyebrow={L(meta.label)}
          title={L(content.title)}
          lead={L(content.subtitle)}
          actions={cta ? <><button onClick={handleCta} className="sk-btn sk-btn--primary">{L(cta)} <ArrowRight size={18} /></button><TombolPasang en={isEN} /></> : undefined}
          art={
            <div className="relative flex justify-center lg:justify-end">
              <PaperStage name="komisi" className="absolute inset-x-0 top-[12%] bottom-[12%] hidden sm:block" />
              <AppPhone src="/art/situs/app-mitra-pengenalan.webp" alt={isEN ? 'SurePath Mitra app welcome screen' : 'Layar pengenalan aplikasi SurePath Mitra'} className="relative w-[230px] sm:w-[260px] lg:mr-16" />
            </div>
          }
        />
      ) : pageId === 'partnership' || pageId === 'careers' ? (
        <PageHero
          eyebrow={L(meta.label)}
          title={L(content.title)}
          lead={L(content.subtitle)}
          actions={cta ? <button onClick={handleCta} className="sk-btn sk-btn--primary">{L(cta)} <ArrowRight size={18} /></button> : undefined}
          video="bg3"
          videoLabel={isEN ? 'The SurePath office' : 'Ruang kantor SurePath'}
        />
      ) : (
        <PageHero compact eyebrow={L(meta.label)} title={L(content.title)} lead={L(content.subtitle)} />
      )}

      {/* ═══ Sections ═══ */}
      <section className="pb-24 px-5 pt-4">
        <div className="max-w-3xl mx-auto space-y-6">
          {content.sections.map((s, i) => (
            <Reveal3D key={i} delay={i * 50}>
              <div className="sk-card sk-card__pad">
                <h2 className="sk-h3 mb-4" style={{ fontSize: 20 }}>{L(s.heading)}</h2>

                {/* Loc is itself a tuple (array), so check the first element to tell
                    a list of Locs apart from a single paragraph Loc. */}
                {Array.isArray(s.body[0]) ? (
                  <ul className="relative space-y-1">
                    {(s.body as Loc[]).map((item, j) => (
                      <li key={j}
                        className="group flex items-start gap-3 text-sm leading-relaxed py-2 px-3 -mx-3 rounded-xl transition-[background-color,transform] duration-200 hover:translate-x-1"
                        style={{ color: th.textMuted }}
                        onMouseEnter={e => { e.currentTarget.style.background = `${color}0c`; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                        <span className="mt-2 w-1.5 h-1.5 rounded-full flex-shrink-0"
                          style={{ background: color }} />
                        <span className="transition-colors duration-200" style={{ color: 'inherit' }}>{L(item)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="relative text-sm leading-[1.8]" style={{ color: th.textMuted }}>{L(s.body as Loc)}</p>
                )}
              </div>
            </Reveal3D>
          ))}

          {/* ═══ CTA ═══ */}
          {cta && (
            <Reveal3D delay={content.sections.length * 70}>
              <div className="relative mt-12 text-center py-12 px-8 rounded-3xl overflow-hidden"
                style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
                <p className="relative text-sm font-semibold mb-5" style={{ color: th.textMuted }}>
                  {isEN ? 'Ready to take the next step?' : 'Siap melangkah lebih jauh?'}
                </p>
                <button onClick={handleCta} className="sk-btn sk-btn--primary">
                  {L(cta)}
                  <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            </Reveal3D>
          )}
        </div>
      </section>
    </SiteLayout>
  );
};

export default StaticInfoPage;
