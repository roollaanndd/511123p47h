import React from 'react';
import {
  ArrowRight, ChevronRight,
  Zap, Users, Search, BarChart2,
  ScanLine, ImageOff, Calculator, UserCheck,
} from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { trackEvent } from '../analytics';
import PremiumCalcWidget from './site/PremiumCalcWidget';
import {
  SitePageProps, useT, useSiteTheme, Reveal,
  HeroVideo, PRODUCTS, SectionLabel, useWebsiteConfig,
} from './site/siteKit';

const HomePage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, navigate, lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBg, cardBorder, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  const heroConfig     = useWebsiteConfig('hero');
  // const statsConfig = useWebsiteConfig('stats'); // re-enable with STATS section
  const productsConfig = useWebsiteConfig('products');

  const heroHeadline  = heroConfig?.headline    || t('Asuransi yang jelas,\nperlindungan yang tenang.', 'Insurance made clear,\nprotection made calm.');
  const heroCta       = heroConfig?.cta_text    || t('Hitung Premi', 'Get a Quote');
  const heroCtaSec    = heroConfig?.cta_secondary_text || t('Lihat Produk', 'Our Products');
  const productsLabel = productsConfig?.headline || t('Produk Kami', 'Our Products');

  // STATS section temporarily hidden — data kept for re-enable:
  // const STATS = [
  //     { target: 12400, suffix: '+', label: statsConfig?.headline || t('Nasabah Aktif', 'Active Clients') },
  //     { target: 98,    suffix: '%', label: t('Tingkat Kepuasan', 'Satisfaction Rate') },
  //     { target: 18,    suffix: '+', label: t('Mitra Insurer', 'Insurer Partners') },
  //     { target: 40,    suffix: '+', label: t('Produk Tersedia', 'Products Available') },
  //   ];

  const WHY = [
    { color: '#14776b', Icon: Search,    title: t('Analisis Kebutuhan Cerdas', 'Smart Needs Analysis'),   desc: t('Sebelum menawarkan produk, kami memahami kebutuhan dan kondisi Anda lebih dulu, bukan sekadar produk dengan komisi tertinggi.', 'Before recommending any product, we deeply understand your life context — not just the most commission-profitable ones.') },
    { color: '#187038', Icon: Users,     title: t('Mitra Berlisensi', 'Licensed Partners'),               desc: t('Agen kami bersertifikat dan terus memperbarui pengetahuannya, sehingga saran yang Anda terima dapat diandalkan.', 'All our partners hold official certifications and continuously update their knowledge.') },
    { color: '#d97706', Icon: BarChart2, title: t('Pilihan Terlengkap', 'Widest Selection'),               desc: t('Kendaraan, perjalanan, kecelakaan diri, hingga gadget, dari perusahaan asuransi berizin OJK dalam satu platform.', 'A wide range of products from trusted insurers in one platform.') },
    { color: accent,    Icon: Zap,       title: 'Digital-First, Human Touch',                              desc: t('Proses berjalan digital, dan tim kami tetap siap membantu setiap kali Anda membutuhkan.', 'Technology makes everything easy, but behind it are real humans who care and are ready to help.') },
  ];

  return (
    <SiteLayout {...props} active="home" bgVideo="/promo.mp4">

      {/* ═══════════════ HERO — full-bleed background video + live calculator ═══════════════ */}
      <section className="relative min-h-[100dvh] flex items-center overflow-hidden pt-28 md:pt-32 pb-16 md:pb-24 px-6"
        style={{ background: 'linear-gradient(135deg, hsl(130 60% 4%) 0%, hsl(0 0% 5%) 50%, hsl(140 28% 7%) 100%)' }}>
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <HeroVideo desktopPosition="78% center" />
        </div>
        {/* Desktop left scrim + top/bottom legibility gradient over the video */}
        <div className="absolute inset-0 pointer-events-none hidden lg:block"
          style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0.74) 0%, rgba(0,0,0,0.52) 45%, rgba(0,0,0,0.28) 100%)', zIndex: 1 }} />
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.22) 25%, rgba(0,0,0,0.34) 65%, rgba(0,0,0,0.68) 100%)', zIndex: 1 }} />

        <div className="relative max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center" style={{ zIndex: 2 }}>
          <div className="lg:col-span-6">
            <span className="inline-block text-2xs font-black uppercase tracking-[0.26em] px-3 py-1.5 rounded-full mb-5"
              style={{ background: 'rgba(125,184,67,0.16)', border: '1px solid rgba(125,184,67,0.38)', color: 'var(--sp-logo-leaf)' }}>
              {t('Asuransi digital berizin OJK', 'OJK-licensed digital insurance')}
            </span>
            <h1 className="font-bold leading-[1.05] tracking-[-0.03em] mb-5 opacity-0 animate-fade-up"
              style={{ fontSize: 'clamp(2.25rem,5.5vw,4rem)', color: 'hsl(0 0% 96%)', animationDelay: '0.1s' }}>
              {heroHeadline.split('\n')[0]}
              {heroHeadline.includes('\n') && (
                <>
                  <br />
                  <span style={{ color: 'var(--sp-logo-leaf)', textShadow: '0 2px 18px rgba(0,0,0,0.35)' }}>
                    {heroHeadline.split('\n').slice(1).join('\n')}
                  </span>
                </>
              )}
            </h1>
            <p className="mb-8 max-w-lg opacity-0 animate-fade-up"
              style={{ fontSize: 'clamp(1rem,1.6vw,1.1875rem)', color: 'rgba(255,255,255,0.84)', lineHeight: 1.7, textShadow: '0 1px 3px rgba(0,0,0,0.55)', animationDelay: '0.25s' }}>
              {heroConfig?.subtitle || t('Bandingkan penawaran dari perusahaan asuransi berizin OJK, hitung premi tanpa daftar, dan beli dengan pendampingan agen. Semua biaya ditampilkan di muka.', 'Compare offers from OJK-licensed insurers, calculate a premium without signing up, and buy with an agent beside you. Every cost is shown upfront.')}
            </p>
            <div className="flex flex-wrap gap-3 mb-8 opacity-0 animate-fade-up" style={{ animationDelay: '0.4s' }}>
              <button onClick={() => { trackEvent('hero_cta_click', { label: 'primary' }); onSignIn(); }}
                className="px-7 py-3.5 text-sm font-semibold cursor-pointer transition-[filter,transform] duration-150 active:scale-[0.98] hover:brightness-105"
                style={{ background: 'var(--sp-logo-leaf)', color: 'hsl(0 0% 4%)', borderRadius: 12 }}>
                {heroCta}
              </button>
              <button onClick={() => { trackEvent('hero_cta_click', { label: 'secondary' }); navigate('/products'); }}
                className="px-7 py-3.5 text-sm font-semibold text-white cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.98] hover:bg-white/15"
                style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 12 }}>
                {heroCtaSec}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl opacity-0 animate-fade-up" style={{ animationDelay: '0.55s' }}>
              {[
                { href: '/app', Icon: UserCheck, title: t('Untuk Nasabah', 'For customers'), sub: t('Beli dan kelola polis', 'Buy and manage policies') },
                { href: '/agapps', Icon: Users, title: t('Untuk Agen', 'For agents'), sub: t('Jual dan pantau komisi', 'Sell and track commission') },
                { href: '/b2bapps', Icon: BarChart2, title: t('Untuk Perusahaan', 'For companies'), sub: t('Kelola armada', 'Manage fleets') },
              ].map(a => (
                <a key={a.href} href={a.href} onClick={e => { e.preventDefault(); navigate(a.href); }}
                  className="rounded-xl p-3.5 transition-colors hover:bg-black/65"
                  style={{ background: 'rgba(10,20,14,0.56)', border: '1px solid rgba(255,255,255,0.18)', backdropFilter: 'blur(12px)', textDecoration: 'none' }}>
                  <a.Icon size={16} style={{ color: 'var(--sp-logo-leaf)', marginBottom: 6 }} />
                  <p className="text-xs font-bold text-white">{a.title}</p>
                  <p className="text-2xs mt-0.5" style={{ color: 'rgba(255,255,255,0.74)' }}>{a.sub}</p>
                </a>
              ))}
            </div>
          </div>
          <div className="lg:col-span-6 opacity-0 animate-fade-up" style={{ animationDelay: '0.35s' }}>
            <PremiumCalcWidget lang={lang} darkMode={props.darkMode} onSignIn={onSignIn} onDetail={() => navigate('/kalkulator')} />
          </div>
        </div>
      </section>

      {/* ═══════════════ INTERACTIVE STATS COUNTER ═══════════════ */}
      <InteractiveStats darkMode={props.darkMode} lang={lang} />

      {/* ═══════════════ WHY — left-border cards, ordinal bg ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg3 }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="mb-14 max-w-xl">
              <SectionLabel darkMode={props.darkMode}>{t('Kenapa SurePath?', 'Why SurePath?')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,3rem)', color: textMain }}>
                {t('Asuransi yang berpihak', 'Insurance that is on')}{' '}
                <span style={{ color: accent }}>{t('pada kebutuhan Anda', 'your side')}</span>
              </h2>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {WHY.map((c, i) => (
              <Reveal key={c.title} delay={i * 60}>
                <div className="spx-card spx-sheen p-7 rounded-2xl h-full"
                  style={{ background: cardBg, borderLeft: `4px solid ${c.color}`, ['--spx-accent' as string]: c.color }}>
                  {/* Faded ordinal watermark */}
                  <div style={{ position: 'absolute', top: -4, right: 14, fontSize: '5.5rem', fontWeight: 900, lineHeight: 1, color: c.color, opacity: 0.07, pointerEvents: 'none', userSelect: 'none' }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <div className="relative">
                    <p style={{ fontSize: '0.6875rem', fontWeight: 800, color: c.color, letterSpacing: '0.3em', marginBottom: 14 }}>
                      {String(i + 1).padStart(2, '0')}
                    </p>
                    <c.Icon size={26} style={{ color: c.color, marginBottom: 14 }} />
                    <h3 className="font-bold text-base mb-2" style={{ color: textMain }}>{c.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: textMuted }}>{c.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ PRODUCTS — color-header cards ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg2 }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="flex items-end justify-between mb-12 flex-wrap gap-6">
              <div>
                <SectionLabel darkMode={props.darkMode}>{productsLabel}</SectionLabel>
                <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                  {t('Perlindungan untuk setiap', 'Protection for every')}{' '}
                  <span style={{ color: accent }}>{t('aspek hidup Anda', 'aspect of life')}</span>
                </h2>
              </div>
              <button onClick={() => navigate('/products')} className="flex items-center gap-2 text-sm font-semibold transition-colors" style={{ color: accent }}>
                {t('Lihat Semua', 'View All')} <ChevronRight size={16} />
              </button>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRODUCTS.map((p, i) => (
              <Reveal key={p.name} delay={i * 60}>
                <a href={`/product/${p.slug}`} className="spx-card spx-sheen group rounded-2xl cursor-pointer w-full text-left flex flex-col h-full"
                  style={{ background: cardBg, ['--spx-accent' as string]: p.color, textDecoration: 'none', color: 'inherit' }}
                  onClick={e => { e.preventDefault(); trackEvent('product_card_click', { slug: p.slug }); navigate(`/product/${p.slug}`); }} aria-label={p.name}>
                  {/* Coloured header */}
                  <div className="flex items-center justify-center" style={{ height: 72, background: `linear-gradient(135deg, ${p.color}20 0%, ${p.color}08 100%)` }}>
                    <p.Icon color={p.color} size={34} />
                  </div>
                  {/* Colour accent rule */}
                  <div style={{ height: 2, background: p.color, flexShrink: 0 }} />
                  {/* Content */}
                  <div className="p-5 flex flex-col flex-1">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <h3 className="font-bold text-sm leading-tight" style={{ color: textMain }}>{p.name}</h3>
                      {p.comingSoon && (
                        <span className="shrink-0 text-2xs font-semibold px-2.5 py-0.5 rounded-full"
                          style={{ background: `${p.color}18`, color: p.color, border: `1px solid ${p.color}35` }}>
                          {t('Segera Hadir', 'Coming Soon')}
                        </span>
                      )}
                    </div>
                    <p className="text-2xs font-semibold mb-2" style={{ color: p.color }}>{p.sub}</p>
                    <p className="text-xs leading-relaxed mb-4 flex-1" style={{ color: textMuted }}>{p.desc}</p>
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: p.color }}>
                      {t('Pelajari', 'Learn more')} <ArrowRight size={11} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ AI TECHNOLOGY ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <div className="flex items-end justify-between mb-10 flex-wrap gap-6">
              <div className="max-w-2xl">
                <SectionLabel darkMode={props.darkMode}>{t('Teknologi AI', 'AI Technology')}</SectionLabel>
                <h2 className="font-bold leading-tight tracking-tight mb-4" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                  {t('AI yang bekerja di ', 'AI that works in the ')}
                  <span style={{ color: accent }}>{t('balik layar', 'background')}</span>
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: textMuted }}>
                  {t(
                    'Kami memakai AI untuk menghapus pekerjaan yang membosankan dan mudah salah — mengetik ulang dokumen, menunggu survei, menebak biaya perbaikan. Keputusan atas polis dan klaim tetap di tangan manusia.',
                    'We use AI to remove tedious, error-prone work — retyping documents, waiting for surveys, guessing at repair costs. Decisions on policies and claims stay with people.',
                  )}
                </p>
              </div>
              <button onClick={() => navigate('/ai')} className="flex items-center gap-2 text-sm font-semibold transition-colors" style={{ color: accent }}>
                {t('Pelajari Teknologinya', 'Explore the Technology')} <ChevronRight size={16} />
              </button>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { Icon: ScanLine, title: t('Isi data dari satu foto', 'Data from one photo'), desc: t('Foto STNK dibaca jadi data kendaraan, lalu dicocokkan ke daftar wilayah dan kendaraan kami. Semua kolom tetap bisa Anda koreksi.', 'A registration photo becomes vehicle data, cross-checked against our region and vehicle lists. Every field stays editable.') },
              { Icon: ImageOff, title: t('Foto klaim diperiksa', 'Claim photos verified'), desc: t('Metadata foto, sidik gambar, dan tanda manipulasi diperiksa — foto yang pernah dipakai di klaim lain akan tertandai.', 'Photo metadata, image fingerprints, and manipulation signs are checked — photos reused from other claims get flagged.') },
              { Icon: Calculator, title: t('Estimasi biaya lebih awal', 'Cost estimates earlier'), desc: t('Perkiraan biaya perbaikan disusun dari tabel harga suku cadang yang kami kelola. Sifatnya indikatif untuk membantu Anda bersiap.', 'Repair estimates are built from parts price tables we maintain. Indicative, to help you prepare.') },
              { Icon: UserCheck, title: t('Manusia yang memutuskan', 'Humans decide'), desc: t('AI tidak pernah membuat keputusan finansial final. Penerbitan polis dan persetujuan klaim selalu melewati manusia.', 'AI never makes a final financial decision. Policy issuance and claim approval always pass through a person.') },
            ].map((item, i) => (
              <Reveal key={item.title} delay={i * 60}>
                <div className="rounded-2xl p-6 h-full" style={{ background: cardBg, border: `1px solid ${cardBorder}` }}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                    style={{ background: `${accent}14`, border: `1px solid ${accent}28` }}>
                    <item.Icon size={18} style={{ color: accent }} />
                  </div>
                  <h3 className="font-bold text-sm mb-2 leading-tight" style={{ color: textMain }}>{item.title}</h3>
                  <p className="text-xs leading-relaxed" style={{ color: textMuted }}>{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ FINAL CTA ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg2 }}>
        <Reveal>
          <div className="max-w-3xl mx-auto text-center">
            <SectionLabel darkMode={props.darkMode}>{t('Mulai Hari Ini', 'Start Today')}</SectionLabel>
            <h2 className="font-bold leading-tight tracking-tight mb-5" style={{ fontSize: 'clamp(2rem,4.5vw,3.5rem)', color: textMain }}>
              {t('Siap memulai', 'Ready to start')}{' '}
              <span style={{ color: accent }}>{t('perlindungan Anda?', 'your protection journey?')}</span>
            </h2>
            <p className="text-base max-w-xl mx-auto mb-10 leading-relaxed" style={{ color: textMuted }}>
              {t('Mulai dari hitung premi, lalu lanjutkan sendiri atau bersama agen. Anda yang memutuskan.', 'Start protecting what matters most — transparent, human-centered, and hassle-free.')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button onClick={() => { trackEvent('final_cta_click'); onSignIn(); }}
                className="group flex items-center justify-center gap-3 px-10 py-4 rounded-xl text-base font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: accent }}>
                {t('Mulai Sekarang', 'Start Now')} <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </button>
              <button onClick={() => navigate('/products')}
                className="group flex items-center justify-center gap-3 px-10 py-4 rounded-xl text-base font-semibold transition-colors"
                style={{ background: cardBg, border: `1px solid ${cardBorder}`, color: textMain }}>
                {t('Lihat Semua Produk', 'View All Products')}
              </button>
            </div>
          </div>
        </Reveal>
      </section>

    </SiteLayout>
  );
};

// ─── Interactive Animated Stats Counter ──────────────────────────────────────
// Counts up from 0 to target when scrolled into view (IntersectionObserver).

const InteractiveStats: React.FC<{ darkMode: boolean; lang: SitePageProps['lang'] }> = ({ darkMode, lang }) => {
  const t = useT(lang);
  const [visible, setVisible] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0.3 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const statColor = darkMode ? '#4ADE80' : '#187038';
  const STATS = [
    { target: 5,    suffix: '',   label: t('Lini produk aktif', 'Active product lines') },
    { target: 3,    suffix: '',   label: t('Aplikasi: nasabah, agen, korporasi', 'Apps: customer, agent, corporate') },
    { target: 0,    suffix: '',   label: t('Biaya tersembunyi', 'Hidden fees') },
    { target: 100,  suffix: '%',  label: t('Harga dihitung server', 'Server-calculated pricing') },
  ];

  // v2.9.1 — latar penuh (bukan transparent) agar menyatu dengan hero dark di
  // atas dan section WHY di bawah. Latar transparan sebelumnya memperlihatkan
  // video promo di belakang → ada pita terang di antara dua section gelap.
  const bg = darkMode
    ? 'linear-gradient(to bottom, #121212 0%, #171717 100%)'
    : 'linear-gradient(to bottom, rgba(245,242,237,0.98) 0%, rgba(245,242,237,0.94) 100%)';

  return (
    <section ref={ref} className="py-16 px-6 relative" style={{ background: bg }}>
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {STATS.map((stat, i) => (
            <div key={i} className="text-center" style={{
              opacity: visible ? 1 : 0,
              transform: visible ? 'translateY(0)' : 'translateY(16px)',
              transition: `opacity 0.45s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.1}s, transform 0.45s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.1}s`,
            }}>
              <div className="text-4xl md:text-5xl font-bold tracking-tight tabular-nums" style={{ color: statColor }}>
                <CountUp target={stat.target} start={visible} />
                <span style={{ fontSize: '0.6em' }}>{stat.suffix}</span>
              </div>
              <p className="text-xs md:text-sm font-medium mt-2" style={{
                color: darkMode ? '#A3A3A3' : '#525252',
              }}>
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

// CountUp component — animates from 0 to target
const CountUp: React.FC<{ target: number; start: boolean }> = ({ target, start }) => {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!start) return;
    const duration = 1500;
    const steps = 60;
    const increment = target / steps;
    let current = 0;
    const interval = setInterval(() => {
      current += increment;
      if (current >= target) {
        setCount(target);
        clearInterval(interval);
      } else {
        setCount(Math.floor(current));
      }
    }, duration / steps);
    return () => clearInterval(interval);
  }, [start, target]);

  return <>{count}</>;
};

export default HomePage;
