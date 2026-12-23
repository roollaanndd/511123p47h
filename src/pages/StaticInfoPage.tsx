import React, { useEffect, useState } from 'react';
import {
  Briefcase, Award, Handshake,
  Lock, ScrollText, Shield, ArrowRight,
} from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { Mascot } from '../../components/ui/Mascot';
import { SitePageProps, useSiteTheme, Reveal3D, use3DTilt, SectionLabel } from './site/siteKit';
import { Language } from '../../types';
import { STATIC_CONTENT, Loc } from './staticPagesContent';

interface Props extends SitePageProps {
  pageId: string;
}

type Meta = { Icon: React.FC<{ size?: number; style?: React.CSSProperties }>; color: string; color2: string; label: Loc };

const META: Record<string, Meta> = {
  careers:     { Icon: Briefcase,  color: '#14776b', color2: '#187038', label: ['Karir', 'Careers'] },
  agents:      { Icon: Award,      color: '#d97706', color2: '#b45309', label: ['Program Mitra', 'Partner Program'] },
  partnership: { Icon: Handshake,  color: '#14776b', color2: '#3fa898', label: ['Kemitraan', 'Partnership'] },
  privacy:     { Icon: Lock,       color: '#525252', color2: '#14776b', label: ['Legal', 'Legal'] },
  terms:       { Icon: ScrollText, color: '#525252', color2: '#187038', label: ['Legal', 'Legal'] },
  security:    { Icon: Shield,     color: '#187038', color2: '#14776b', label: ['Keamanan', 'Security'] },
  cookie:      { Icon: Shield,     color: '#525252', color2: '#d97706', label: ['Legal', 'Legal'] },
  refund:      { Icon: ScrollText, color: '#525252', color2: '#187038', label: ['Legal', 'Legal'] },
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

// ── Tilt card — 3D mouse-tracking wrapper (one hook instance per card) ────────
const TiltCard: React.FC<{ children: React.ReactNode; className?: string; style?: React.CSSProperties }> = ({ children, className = '', style }) => {
  const { ref, onMove, onLeave } = use3DTilt();
  return (
    <div ref={ref} onMouseMove={onMove} onMouseLeave={onLeave} className={`card-3d ${className}`} style={style}>
      {children}
    </div>
  );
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
      <SiteLayout {...props} bgVideo="/bg1.mp4">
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

  const { Icon, color, color2 } = meta;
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
    <SiteLayout {...props} bgVideo="/bg1.mp4">
      <ScrollProgress color={color} color2={color2} />

      {/* ═══ Hero ═══ */}
      <section className="relative pt-32 pb-20 px-6 overflow-hidden" style={{ background: th.videoBg2 }}>
        <Reveal3D className="relative max-w-3xl mx-auto text-center">
          <div className="inline-flex w-16 h-16 rounded-2xl items-center justify-center mb-6"
            style={{ background: `${color}14`, border: `1px solid ${color}30` }}>
            <Icon size={28} style={{ color }} />
          </div>
          <div><SectionLabel darkMode={darkMode}>{L(meta.label)}</SectionLabel></div>
          <h1 className="font-bold tracking-tight mb-5 leading-[1.08]" style={{ fontSize: 'clamp(2.2rem,5.5vw,3.4rem)', color: th.textMain }}>
            {L(content.title)}
          </h1>
          <p className="text-base leading-relaxed max-w-xl mx-auto" style={{ color: th.textMuted }}>{L(content.subtitle)}</p>
        </Reveal3D>
      </section>

      {/* ═══ Sections ═══ */}
      <section className="pb-24 px-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {content.sections.map((s, i) => (
            <Reveal3D key={i} delay={i * 70} from={i % 2 === 0 ? 'left' : 'right'}>
              <TiltCard className="spx-card relative p-7 sm:p-8 rounded-3xl overflow-hidden"
                style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}`, boxShadow: th.cardShadow, ['--spx-accent' as string]: color }}>
                <div className="relative flex items-center gap-4 mb-5">
                  {/* Numbered chip */}
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center font-semibold text-sm tabular-nums flex-shrink-0"
                    style={{ background: `${color}12`, border: `1px solid ${color}28`, color }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <h2 className="text-lg font-bold tracking-tight" style={{ color: th.textMain }}>{L(s.heading)}</h2>
                </div>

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
              </TiltCard>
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
                <button onClick={handleCta}
                  className="group relative inline-flex items-center gap-2.5 px-8 py-3.5 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.98]"
                  style={{ background: color }}>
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
