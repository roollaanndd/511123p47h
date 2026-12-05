import React from 'react';
import {
  ArrowRight, ChevronRight, ChevronDown,
  Zap, Users, Search, BarChart2,
  ScanLine, ImageOff, Calculator, UserCheck,
  Building2, ShieldCheck, User,
} from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { trackEvent } from '../analytics';
import PremiumCalcWidget from './site/PremiumCalcWidget';
import InsurerPartners from './site/InsurerPartners';
import {
  SitePageProps, useT, useSiteTheme, Reveal,
  HeroVideo, getProducts, SectionLabel, useWebsiteConfig, SITE_ICON_STROKE,
} from './site/siteKit';
import { Language } from '../../types';

const HomePage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, navigate, lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBorder, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  const heroConfig     = useWebsiteConfig('hero');
  const productsConfig = useWebsiteConfig('products');
  const products       = getProducts(lang);

  const heroHeadline  = heroConfig?.headline    || t('Kami Ada,\nBuat Kamu Tenang.', 'We\'re here\nto protect.');
  const heroCta       = heroConfig?.cta_text    || t('Hitung Premi 30 Detik', '30-Sec Premium Calc');
  const heroCtaSec    = heroConfig?.cta_secondary_text || t('Masuk / Konsultasi', 'Sign In / Consult');
  const productsLabel = productsConfig?.headline || t('Produk Kami', 'Our Products');

  const scrollToCalculator = () => {
    trackEvent('hero_cta_click', { label: 'calculator_jump' });
    const el = document.getElementById('kalkulator-premi');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/kalkulator');
    }
  };

  const WHY = [
    { color: '#2563eb', Icon: Search,    title: t('Analisis Kebutuhan Cerdas', 'Smart Needs Analysis'),   desc: t('Sebelum rekomendasiin produk apapun, kita pahami dulu konteks hidupmu. Bukan yang paling menguntungkan komisi.', 'Before recommending any product, we deeply understand your life context — not just the most commission-profitable ones.') },
    { color: '#7c3aed', Icon: Users,     title: t('Mitra Berlisensi', 'Licensed Partners'),               desc: t('Semua mitra udah lulus sertifikasi resmi dan terus update ilmunya — jadi kamu dapat saran yang beneran valid.', 'All our partners hold official certifications and continuously update their knowledge.') },
    { color: '#d97706', Icon: BarChart2, title: t('Perbandingan Transparan', 'Transparent Comparison'),   desc: t('Bandingkan produk dari mitra perusahaan asuransi berizin OJK dalam satu platform — tarif jelas, tanpa biaya tersembunyi.', 'Compare products from OJK-licensed partner insurers in one platform — clear rates, zero hidden fees.') },
    { color: accent,    Icon: Zap,       title: 'Digital-First, Human Touch',                              desc: t('Teknologi bikin semuanya gampang, tapi di baliknya ada manusia nyata yang peduli dan siap bantu.', 'Technology makes everything easy, but behind it are real humans who care and are ready to help.') },
  ];

  const ECOSYSTEMS = [
    {
      badge: t('Personal & Keluarga', 'Personal & Family'),
      title: t('Proteksi Harian Tanpa Ribet', 'Effortless Everyday Coverage'),
      desc: t('Hitung premi, bandingkan polis, dan ajukan klaim 100% digital dengan pendampingan agen bersertifikat.', 'Estimate premiums, compare policies, and file claims 100% digitally with certified human guidance.'),
      cta: t('Masuk Portal Nasabah', 'Open Customer Portal'),
      Icon: User,
      color: '#16a34a',
      onClick: () => { trackEvent('ecosystem_click', { segment: 'customer' }); onSignIn(); },
    },
    {
      badge: t('Mitra Agen', 'Agent Partners'),
      title: t('Bangun Bisnis Asuransi Modern', 'Grow Your Modern Agency'),
      desc: t('Akses kalkulator OJK instan, e-quotation PDF dalam hitungan detik, smart scan STNK, dan dompet komisi transparan.', 'Instant OJK calculators, 1-tap e-quotation PDFs, smart STNK OCR, and a transparent commission wallet.'),
      cta: t('Pelajari Program Mitra', 'Explore Partner Program'),
      Icon: Users,
      color: '#2563eb',
      onClick: () => { trackEvent('ecosystem_click', { segment: 'agent' }); navigate('/agents'); },
    },
    {
      badge: t('Korporasi & Armada B2B', 'Corporate & B2B Fleet'),
      title: t('Kelola Ratusan Unit Sekaligus', 'Manage Entire Fleets in One Hub'),
      desc: t('Unggah data armada massal via Excel/CSV, bandingkan tarif insurer, pantau penerbitan polis & penagihan kolektif.', 'Upload bulk fleet schedules via Excel/CSV, compare insurer quotes, and track policies & collective billing.'),
      cta: t('Buka Portal B2B', 'Open B2B Portal'),
      Icon: Building2,
      color: '#7c3aed',
      onClick: () => { trackEvent('ecosystem_click', { segment: 'b2b' }); navigate('/b2bapps'); },
    },
  ];

  return (
    <SiteLayout {...props} active="home" bgVideo="/promo.mp4">

      {/* ═══════════════ HERO ═══════════════ */}
      <section className="relative site-dvh-full flex items-end overflow-hidden"
        style={{ background: 'linear-gradient(135deg, hsl(130 60% 4%) 0%, hsl(0 0% 5%) 50%, hsl(220 30% 6%) 100%)' }}>
        <div className="absolute inset-0 pointer-events-none overflow-hidden"><HeroVideo desktopPosition="78% center" /></div>
        <div className="absolute inset-0 pointer-events-none hidden lg:block" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.38) 32%, rgba(0,0,0,0.10) 56%, transparent 72%)', zIndex: 1 }} />
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.14) 55%, rgba(0,0,0,0.52) 100%)', zIndex: 1 }} />

        <div className="relative w-full max-w-[92%] sm:max-w-lg lg:max-w-2xl px-6 md:px-12 pb-12 md:pb-16 pt-32 pointer-events-none" style={{ zIndex: 2 }}>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-5 opacity-0 animate-fade-up"
            style={{ animationDelay: '0.1s', background: 'rgba(1,235,2,0.12)', border: '1px solid rgba(1,235,2,0.32)' }}>
            <ShieldCheck size={13} strokeWidth={SITE_ICON_STROKE} style={{ color: 'hsl(119 99% 54%)' }} />
            <span className="text-2xs font-bold uppercase tracking-[0.2em]" style={{ color: 'rgba(240,253,244,0.92)' }}>
              {t('Mitra Perusahaan Asuransi Berizin OJK', 'OJK-Licensed Insurer Partners')}
            </span>
          </div>

          <h1 className="font-bold uppercase leading-[1.03] tracking-[-0.05em] mb-3 md:mb-5 opacity-0 animate-fade-up"
            style={{ fontSize: 'clamp(3rem,8vw,5.8rem)', animationDelay: '0.2s', color: 'hsl(0 0% 97%)' }}>
            Sure<span style={{ color: 'hsl(119 99% 46%)', textShadow: '0 0 40px rgba(1,235,2,0.4)' }}>Path</span>
          </h1>
          <p className="font-light mb-3 md:mb-5 opacity-0 animate-fade-up" style={{ fontSize: 'clamp(1.125rem,2.5vw,1.875rem)', animationDelay: '0.36s', color: 'rgba(245,245,245,0.88)' }}>
            {heroHeadline.split('\n')[0]}
            {heroHeadline.includes('\n') && <><br />{heroHeadline.split('\n').slice(1).join('\n')}</>}
          </p>
          <p className="font-light mb-6 md:mb-8 max-w-lg opacity-0 animate-fade-up" style={{ fontSize: 'clamp(0.875rem,1.5vw,1.1rem)', animationDelay: '0.5s', color: 'rgba(255,255,255,0.82)', lineHeight: '1.7', textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}>
            {heroConfig?.subtitle || t('Asuransi yang beneran ngerti kebutuhanmu — transparan, manusiawi, dan nggak ribet. Satu platform, semua perlindungan yang kamu butuhkan.', 'A transparent, human-centered digital insurance platform built around your real needs — not just numbers on paper.')}
          </p>
          <div className="opacity-0 animate-fade-up mb-6 md:mb-7 max-w-lg" style={{ animationDelay: '0.58s' }}>
            <div style={{ height: '1px', background: 'rgba(1,235,2,0.32)' }} />
          </div>
          <div className="flex flex-wrap gap-3 opacity-0 animate-fade-up" style={{ animationDelay: '0.66s' }}>
            <button type="button" data-pressable onClick={scrollToCalculator}
              className="pointer-events-auto inline-flex items-center gap-2 px-6 py-3.5 md:px-8 md:py-4 text-sm cursor-pointer transition-all hover:brightness-110"
              style={{ background: 'hsl(119 99% 46%)', color: 'hsl(0 0% 4%)', borderRadius: '14px', fontWeight: 800, letterSpacing: '0.02em', boxShadow: '0 0 28px rgba(1,235,2,0.38)' }}>
              <Calculator size={16} strokeWidth={SITE_ICON_STROKE} />
              {heroCta}
            </button>
            <button type="button" data-pressable onClick={() => { trackEvent('hero_cta_click', { label: 'secondary' }); onSignIn(); }}
              className="pointer-events-auto inline-flex items-center gap-2 px-6 py-3.5 md:px-8 md:py-4 text-sm cursor-pointer transition-all hover:bg-white/15"
              style={{ background: 'rgba(255,255,255,0.10)', border: '1.5px solid rgba(255,255,255,0.28)', color: 'white', borderRadius: '14px', fontWeight: 700, letterSpacing: '0.02em', backdropFilter: 'blur(10px)' }}>
              {heroCtaSec}
              <ArrowRight size={15} strokeWidth={SITE_ICON_STROKE} />
            </button>
          </div>
          <div className="mt-5 md:mt-7 flex items-center gap-2 opacity-0 animate-fade-up" style={{ animationDelay: '0.8s' }}>
            <span className="inline-block w-2 h-2 rounded-full flex-shrink-0 animate-trust-pulse" style={{ background: 'rgba(1,235,2,0.85)' }} />
            <p className="text-xs font-light" style={{ color: 'rgba(226,232,240,0.72)' }}>
              {t('Platform asuransi digital terpercaya', 'Trusted digital insurance platform')}
              <span className="mx-1.5" style={{ color: 'rgba(1,235,2,0.5)' }}>·</span>
              Jakarta, Indonesia
              <span className="mx-1.5" style={{ color: 'rgba(1,235,2,0.5)' }}>·</span>
              {t('Tarif Resmi OJK', 'Official OJK Rates')}
            </p>
          </div>
        </div>
        <div className="absolute bottom-8 right-8 z-10 flex flex-col items-center pointer-events-none" style={{ gap: '2px' }}>
          <ChevronDown size={20} strokeWidth={SITE_ICON_STROKE} className="animate-chevron-1" style={{ color: 'hsl(119 99% 46%)' }} />
          <ChevronDown size={20} strokeWidth={SITE_ICON_STROKE} className="animate-chevron-2" style={{ color: 'hsl(119 99% 46%)', marginTop: '-8px' }} />
        </div>
      </section>

      {/* ═══════════════ INTERACTIVE STATS COUNTER (BILINGUAL) ═══════════════ */}
      <InteractiveStats darkMode={props.darkMode} lang={lang} />

      {/* ═══════════════ LIVE OJK INSURER PARTNERS STRIP ═══════════════ */}
      <InsurerPartners lang={lang} darkMode={props.darkMode} background={videoBg2} showIntro={false} />

      {/* ═══════════════ LIVE PREMIUM CALCULATOR ═══════════════ */}
      <section id="kalkulator-premi" className="py-20 px-6 scroll-mt-20" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-5xl mx-auto">
          <Reveal>
            <div className="text-center mb-10 max-w-2xl mx-auto">
              <SectionLabel darkMode={props.darkMode}>{t('Kalkulator Premi Instan', 'Instant Premium Calculator')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                {t('Cek premi mobilmu', 'Check your premium')}{' '}
                <span style={{ color: accent }}>{t('langsung di sini', 'right here')}</span>
              </h2>
              <p className="text-base mt-3" style={{ color: textMuted }}>
                {t('Tanpa daftar, tanpa ribet — lengkap dengan simulasi perluasan jaminan sesuai tarif resmi OJK.',
                   'No sign-up, no hassle — live estimates with optional riders powered by official OJK rates.')}
              </p>
            </div>
          </Reveal>
          <Reveal delay={70}>
            <PremiumCalcWidget
              lang={lang}
              darkMode={props.darkMode}
              onSignIn={onSignIn}
              onDetail={() => navigate('/kalkulator')}
            />
          </Reveal>
        </div>
      </section>

      {/* ═══════════════ PRODUCTS — concentric craft cards ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="flex items-end justify-between mb-12 flex-wrap gap-6">
              <div>
                <SectionLabel darkMode={props.darkMode}>{productsLabel}</SectionLabel>
                <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                  {t('Perlindungan untuk setiap', 'Protection for every')}{' '}
                  <span style={{ color: accent }}>{t('aspek hidupmu', 'aspect of life')}</span>
                </h2>
              </div>
              <button type="button" data-pressable onClick={() => navigate('/products')} className="flex items-center gap-2 text-sm font-bold transition-colors hover:opacity-80" style={{ color: accent }}>
                {t('Lihat Semua Produk', 'View All Products')} <ChevronRight size={16} strokeWidth={SITE_ICON_STROKE} />
              </button>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {products.map((p, i) => (
              <Reveal key={p.slug} delay={i * 55}>
                <a href={`/product/${p.slug}`} data-pressable className="site-card spx-sheen group cursor-pointer w-full text-left flex flex-col h-full overflow-hidden"
                  style={{ ['--spx-accent' as string]: p.color, textDecoration: 'none', color: 'inherit' }}
                  onClick={e => { e.preventDefault(); trackEvent('product_card_click', { slug: p.slug }); navigate(`/product/${p.slug}`); }} aria-label={p.name}>
                  <div className="flex items-center justify-between px-5" style={{ height: 74, background: `linear-gradient(135deg, ${p.color}20 0%, ${p.color}06 100%)` }}>
                    <div className="w-12 h-12 site-card-inner flex items-center justify-center" style={{ background: `${p.color}16`, borderColor: `${p.color}30` }}>
                      <p.Icon color={p.color} size={28} className="transition-transform duration-300 group-hover:scale-110" />
                    </div>
                    <span className="text-2xs font-black uppercase tracking-[0.16em] px-2.5 py-1 rounded-full"
                      style={{
                        background: p.comingSoon ? `${p.color}16` : 'var(--site-accent-soft)',
                        color: p.comingSoon ? p.color : accent,
                        border: `1px solid ${p.comingSoon ? `${p.color}35` : 'var(--site-border-alpha-strong)'}`,
                      }}>
                      {p.comingSoon ? t('Segera Hadir', 'Coming Soon') : t('Tersedia', 'Available')}
                    </span>
                  </div>
                  <div style={{ height: 2, background: p.color, flexShrink: 0 }} />
                  <div className="p-5 flex flex-col flex-1">
                    <h3 className="font-bold text-base leading-tight mb-1" style={{ color: textMain }}>{p.name}</h3>
                    <p className="text-2xs font-bold uppercase tracking-wider mb-2.5" style={{ color: p.color }}>{p.sub}</p>
                    <p className="text-xs leading-relaxed mb-4 flex-1" style={{ color: textMuted }}>{p.desc}</p>
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: p.color }}>
                      {p.comingSoon ? t('Pelajari & Daftar Minat', 'Learn & Waitlist') : t('Pelajari & Hitung', 'Learn & Estimate')}
                      <ArrowRight size={12} strokeWidth={SITE_ICON_STROKE} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ WHY — concentric cards with ordinal watermark ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="mb-14 max-w-xl">
              <SectionLabel darkMode={props.darkMode}>{t('Kenapa SurePath?', 'Why SurePath?')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,3rem)', color: textMain }}>
                {t('Asuransi yang benar-benar', 'Insurance that truly')}{' '}
                <span style={{ color: accent }}>{t('bekerja untukmu', 'works for you')}</span>
              </h2>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {WHY.map((c, i) => (
              <Reveal key={c.title} delay={i * 55}>
                <div className="site-card spx-sheen p-7 h-full overflow-hidden"
                  style={{ borderLeft: `4px solid ${c.color}`, ['--spx-accent' as string]: c.color }}>
                  <div style={{ position: 'absolute', top: -4, right: 14, fontSize: '5.5rem', fontWeight: 900, lineHeight: 1, color: c.color, opacity: 0.07, pointerEvents: 'none', userSelect: 'none' }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <div className="relative">
                    <div className="flex items-center gap-3 mb-4">
                      <span className="w-10 h-10 site-card-inner flex items-center justify-center" style={{ background: `${c.color}14`, borderColor: `${c.color}2e` }}>
                        <c.Icon size={19} strokeWidth={SITE_ICON_STROKE} style={{ color: c.color }} />
                      </span>
                      <p style={{ fontSize: '0.6875rem', fontWeight: 800, color: c.color, letterSpacing: '0.28em' }}>
                        {String(i + 1).padStart(2, '0')}
                      </p>
                    </div>
                    <h3 className="font-bold text-base mb-2" style={{ color: textMain }}>{c.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: textMuted }}>{c.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ AI TECHNOLOGY ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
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
              <button type="button" data-pressable onClick={() => navigate('/ai')} className="flex items-center gap-2 text-sm font-bold transition-colors hover:opacity-80" style={{ color: accent }}>
                {t('Pelajari Teknologinya', 'Explore the Technology')} <ChevronRight size={16} strokeWidth={SITE_ICON_STROKE} />
              </button>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { Icon: ScanLine,   title: t('Isi data dari satu foto', 'Data from one photo'),   desc: t('Foto STNK dibaca jadi data kendaraan, lalu dicocokkan ke daftar wilayah dan kendaraan kami. Semua kolom tetap bisa Anda koreksi.', 'A registration photo becomes vehicle data, cross-checked against our region and vehicle lists. Every field stays editable.') },
              { Icon: ImageOff,   title: t('Foto klaim diperiksa', 'Claim photos verified'),     desc: t('Metadata foto, sidik gambar, dan tanda manipulasi diperiksa — foto yang pernah dipakai di klaim lain akan tertandai.', 'Photo metadata, image fingerprints, and manipulation signs are checked — photos reused from other claims get flagged.') },
              { Icon: Calculator, title: t('Estimasi biaya lebih awal', 'Cost estimates earlier'), desc: t('Perkiraan biaya perbaikan disusun dari tabel harga suku cadang yang kami kelola. Sifatnya indikatif untuk membantu Anda bersiap.', 'Repair estimates are built from parts price tables we maintain. Indicative, to help you prepare.') },
              { Icon: UserCheck,  title: t('Manusia yang memutuskan', 'Humans decide'),           desc: t('AI tidak pernah membuat keputusan finansial final. Penerbitan polis dan persetujuan klaim selalu melewati manusia.', 'AI never makes a final financial decision. Policy issuance and claim approval always pass through a person.') },
            ].map((item, i) => (
              <Reveal key={item.title} delay={i * 55}>
                <div className="site-card p-6 h-full">
                  <div className="w-10 h-10 site-card-inner flex items-center justify-center mb-4"
                    style={{ background: 'var(--site-accent-soft)', borderColor: 'var(--site-border-alpha-strong)' }}>
                    <item.Icon size={18} strokeWidth={SITE_ICON_STROKE} style={{ color: accent }} />
                  </div>
                  <h3 className="font-bold text-sm mb-2 leading-tight" style={{ color: textMain }}>{item.title}</h3>
                  <p className="text-xs leading-relaxed" style={{ color: textMuted }}>{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ ECOSYSTEM BENTO (Personal · Mitra · B2B) ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-7xl mx-auto">
          <Reveal>
            <div className="text-center mb-12 max-w-2xl mx-auto">
              <SectionLabel darkMode={props.darkMode}>{t('Ekosistem SurePath', 'The SurePath Ecosystem')}</SectionLabel>
              <h2 className="font-bold leading-tight tracking-tight" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
                {t('Satu platform untuk ', 'One platform built for ')}
                <span style={{ color: accent }}>{t('nasabah, mitra & korporasi', 'individuals, agents & fleets')}</span>
              </h2>
            </div>
          </Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {ECOSYSTEMS.map((eco, i) => (
              <Reveal key={eco.badge} delay={i * 65}>
                <div className="site-card p-7 h-full flex flex-col" style={{ ['--spx-accent' as string]: eco.color }}>
                  <div className="flex items-center justify-between mb-5">
                    <span className="w-11 h-11 site-card-inner flex items-center justify-center" style={{ background: `${eco.color}16`, borderColor: `${eco.color}32` }}>
                      <eco.Icon size={20} strokeWidth={SITE_ICON_STROKE} style={{ color: eco.color }} />
                    </span>
                    <span className="text-2xs font-black uppercase tracking-[0.18em] px-2.5 py-1 rounded-full"
                      style={{ background: `${eco.color}14`, color: eco.color }}>
                      {eco.badge}
                    </span>
                  </div>
                  <h3 className="font-bold text-lg mb-2 leading-snug" style={{ color: textMain }}>{eco.title}</h3>
                  <p className="text-sm leading-relaxed mb-6 flex-1" style={{ color: textMuted }}>{eco.desc}</p>
                  <button type="button" data-pressable onClick={eco.onClick}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-bold transition-all hover:opacity-90 site-alpha-border"
                    style={{ background: `${eco.color}14`, color: eco.color }}>
                    {eco.cta} <ArrowRight size={14} strokeWidth={SITE_ICON_STROKE} />
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ FINAL CTA ═══════════════ */}
      <section className="py-24 px-6" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <Reveal>
          <div className="max-w-3xl mx-auto text-center">
            <SectionLabel darkMode={props.darkMode}>{t('Mulai Hari Ini', 'Start Today')}</SectionLabel>
            <h2 className="font-bold leading-tight tracking-tight mb-5" style={{ fontSize: 'clamp(2rem,4.5vw,3.4rem)', color: textMain }}>
              {t('Siap memulai', 'Ready to begin')}{' '}
              <span style={{ color: accent }}>{t('perjalanan proteksimu?', 'your protection journey?')}</span>
            </h2>
            <p className="text-base max-w-xl mx-auto mb-10 leading-relaxed" style={{ color: textMuted }}>
              {t('Mulai lindungi yang paling berharga dalam hidupmu — transparan, manusiawi, dan nggak ribet.', 'Start protecting what matters most — transparent, human-centered, and hassle-free.')}
            </p>
            <div className="flex flex-col sm:flex-row gap-3.5 justify-center">
              <button type="button" data-pressable onClick={() => { trackEvent('final_cta_click'); onSignIn(); }}
                className="group flex items-center justify-center gap-2.5 px-9 py-4 rounded-xl text-base font-bold text-white transition-all hover:brightness-110"
                style={{ background: accent, boxShadow: `0 12px 30px -12px ${accent}` }}>
                {t('Mulai Sekarang', 'Start Now')} <ArrowRight size={18} strokeWidth={SITE_ICON_STROKE} className="group-hover:translate-x-1 transition-transform" />
              </button>
              <button type="button" data-pressable onClick={() => navigate('/kalkulator')}
                className="group flex items-center justify-center gap-2.5 px-9 py-4 rounded-xl text-base font-semibold transition-all site-alpha-border"
                style={{ background: 'var(--site-surface)', color: textMain }}>
                <Calculator size={17} strokeWidth={SITE_ICON_STROKE} style={{ color: accent }} />
                {t('Hitung Premi Gratis', 'Free Premium Calc')}
              </button>
            </div>
          </div>
        </Reveal>
      </section>

    </SiteLayout>
  );
};

// ─── Interactive Animated Stats Counter (Fully Bilingual) ────────────────────
const InteractiveStats: React.FC<{ darkMode: boolean; lang: Language }> = ({ darkMode, lang }) => {
  const t = useT(lang);
  const [visible, setVisible] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0.3 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const STATS = [
    { target: 5,   suffix: '+',                        label: t('Kategori Proteksi', 'Protection Lines'),  color: '#00C16A' },
    { target: 24,  suffix: '/7',                       label: t('Support Online', 'Online Support'),       color: '#3B82F6' },
    { target: 30,  suffix: t(' detik', ' sec'),        label: t('Estimasi Premi', 'Instant Estimate'),     color: '#F59E0B' },
    { target: 100, suffix: '%',                        label: t('Tarif Resmi OJK', 'Official OJK Rates'),  color: '#7C3AED' },
  ];

  const bg = darkMode
    ? 'linear-gradient(to bottom, hsl(220 30% 6%) 0%, hsl(222 28% 8%) 60%, var(--site-video-wash-2) 100%)'
    : 'linear-gradient(to bottom, rgba(248,246,241,0.97) 0%, var(--site-video-wash-2) 100%)';

  return (
    <section ref={ref} className="py-14 px-6 relative" style={{ background: bg }}>
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {STATS.map((stat, i) => (
            <div key={stat.label} className="text-center" style={{
              opacity: visible ? 1 : 0,
              transform: visible ? 'translateY(0)' : 'translateY(20px)',
              transition: `all 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.12}s`,
            }}>
              <div className="text-3xl md:text-5xl font-black tracking-tight" style={{ color: stat.color }}>
                <CountUp target={stat.target} start={visible} />
                <span style={{ fontSize: '0.58em' }}>{stat.suffix}</span>
              </div>
              <p className="text-xs md:text-sm font-bold uppercase tracking-widest mt-2" style={{
                color: darkMode ? '#94A3B8' : '#575d59',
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

const CountUp: React.FC<{ target: number; start: boolean }> = ({ target, start }) => {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!start) return;
    const duration = 1200;
    const steps = 48;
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
