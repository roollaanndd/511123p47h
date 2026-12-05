import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronRight, ChevronDown, Menu, X, Globe, Lock, Mail, Building2,
  Sun, Moon, Calculator, Users, LayoutGrid,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../../types';
import { SurePathLogo } from '../../../components/Navbar';
import {
  SitePageProps, useT, useSiteTheme,
  SectionBackground, SiteChromeContext, ACCENT, SITE_ICON_STROKE, SiteIconSwap,
} from './siteKit';
import { FloatingWhatsApp } from '../../../components/ui';
import PlatformBroadcastBanner from '../../../components/shared/PlatformBroadcastBanner';
import { usePwaInstall, promptInstall, isMobileView, isInstallOfferSnoozed, snoozeInstallOffer } from '../../../services/pwaInstall';
import '../../styles/site-craft.css';

// ─── PWA install state hook ───────────────────────────────────────────────────
//
// This used to keep its own `beforeinstallprompt` listener. SiteLayout ships in
// a lazy chunk, so that listener attached seconds after the browser had already
// fired the event — the prompt was always missed here, and the Install button
// fell through to a how-to modal that only creates a browser shortcut. The
// prompt is now captured in index.html and read from services/pwaInstall.ts.
const usePwa = () => {
  const { installed, canPrompt, method } = usePwaInstall();
  const [pwaVisible, setPwaVisible] = useState(false);
  const [installSheet, setInstallSheet] = useState(false);
  const teasedRef = useRef(false);

  useEffect(() => {
    // Soft bottom banner on mobile once a real one-tap install is available.
    // The shared snooze: InstallPrompt's sheet renders on this same homepage,
    // so "later" there must silence this banner too.
    if (teasedRef.current || installed || !canPrompt || !isMobileView() || isInstallOfferSnoozed()) return;
    teasedRef.current = true;
    const id = setTimeout(() => setPwaVisible(true), 4000);
    return () => clearTimeout(id);
  }, [installed, canPrompt]);

  const installPwa = async () => {
    const outcome = await promptInstall();
    setPwaVisible(false);
    if (outcome === 'unavailable') setInstallSheet(true);
  };

  const dismissBanner = () => { snoozeInstallOffer(); setPwaVisible(false); };

  return {
    pwaVisible,
    // Hide the navbar Install button once it is installed — and on browsers
    // that cannot install at all, where the button could only ever apologise.
    pwaInstalled: installed || method === 'unsupported',
    installSheet, setInstallSheet, dismissBanner, installPwa,
    handleInstallClick: installPwa,
  };
};

// ─── Navbar ───────────────────────────────────────────────────────────────────
const NAV_LINKS = [
  { path: '/',             id: 'home',         label: ['Home', 'Home'] as const },
  { path: '/products',     id: 'products',     label: ['Produk', 'Products'] as const },
  { path: '/ai',           id: 'ai',           label: ['Teknologi AI', 'AI Technology'] as const },
  { path: '/how-it-works', id: 'how-it-works', label: ['Cara Kerja', 'How It Works'] as const },
  { path: '/about',        id: 'about',        label: ['Tentang', 'About'] as const },
  { path: '/blog',         id: 'blog',         label: ['Blog', 'Blog'] as const },
];

const SiteNav: React.FC<SitePageProps & { active?: string }> = ({
  onSignIn, navigate, lang, setLang, darkMode, setDarkMode, active,
}) => {
  const t = useT(lang);
  const th = useSiteTheme(darkMode);
  const reduce = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [portalMenuOpen, setPortalMenuOpen] = useState(false);
  const portalMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 40);
    fn();
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  useEffect(() => {
    if (!portalMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (portalMenuRef.current && !portalMenuRef.current.contains(e.target as Node)) {
        setPortalMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPortalMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [portalMenuOpen]);

  const go = (path: string) => {
    setMenuOpen(false);
    setPortalMenuOpen(false);
    navigate(path);
  };
  const isActive = (id: string) => active === id;
  const toggleLanguage = () => {
    const next = lang === Language.EN ? Language.ID : Language.EN;
    setLang(next);
    try {
      localStorage.setItem('SUREPATH_LANG', next === Language.EN ? 'EN' : 'ID');
    } catch {
      // ignore storage errors
    }
  };

  // Hero on HomePage has a dark full-bleed backdrop before scrolling:
  // keep nav foreground light until scrolled so Daylight-mode users get sharp contrast.
  const overDarkHero = active === 'home' && !scrolled;
  const navTextMain = overDarkHero ? '#f8fafc' : th.textMain;
  const navTextMuted = overDarkHero ? 'rgba(241,245,249,0.78)' : th.textMuted;
  const navPillBg = overDarkHero ? 'rgba(255,255,255,0.10)' : th.navBtnBg;
  const navPillColor = overDarkHero ? '#f8fafc' : th.navBtnColor;
  const navActiveAccent = overDarkHero ? '#4ade80' : th.accent;

  const PORTAL_ITEMS = [
    {
      path: '/b2bapps',
      icon: Building2,
      label: t('Portal B2B', 'B2B Portal'),
      desc: t('Korporasi & asuransi armada', 'Corporate & fleet insurance'),
      color: '#16a34a',
    },
    {
      path: '/agents',
      icon: Users,
      label: t('Program Mitra', 'Partner Program'),
      desc: t('Portal agen berlisensi', 'Licensed agent partners'),
      color: '#2563eb',
    },
    {
      path: '/admin',
      icon: Lock,
      label: 'Admin Console',
      desc: t('Manajemen internal SurePath', 'Internal SurePath operations'),
      color: '#7c3aed',
    },
  ];

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-5 lg:px-12 py-3.5 transition-all duration-300 ${scrolled ? 'backdrop-blur-xl shadow-xs' : ''}`}
      style={{
        background: scrolled
          ? 'var(--site-nav-bg)'
          : overDarkHero
            ? 'linear-gradient(to bottom, rgba(4,10,8,0.62) 0%, rgba(4,10,8,0) 100%)'
            : 'var(--site-nav-bg)',
        borderBottom: scrolled || !overDarkHero ? '1px solid var(--site-border-alpha)' : '1px solid transparent',
      }}
    >
      {/* Logo */}
      <a href="/" onClick={e => { e.preventDefault(); go('/'); }} className="flex items-center gap-2.5 group flex-shrink-0">
        <img loading="lazy" src="/surepath-logo-sm.png" alt="SurePath" className="h-7 w-auto object-contain"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        <span className="text-xl font-bold tracking-tight transition-colors" style={{ color: navTextMain }}>
          Sure<span style={{ color: overDarkHero ? '#4ade80' : ACCENT }}>Path</span>
        </span>
      </a>

      {/* Desktop links + dedicated Portal taskbar menu */}
      <div className="hidden lg:flex items-center gap-6">
        {NAV_LINKS.map(l => (
          <a key={l.id} href={l.path} onClick={e => { e.preventDefault(); go(l.path); }}
            className="text-[0.8125rem] font-semibold transition-colors hover:opacity-90"
            style={{ color: isActive(l.id) ? navActiveAccent : navTextMuted }}>
            {t(l.label[0], l.label[1])}
          </a>
        ))}

        {/* Dedicated Portal taskbar dropdown */}
        <div ref={portalMenuRef} className="relative">
          <button
            type="button"
            data-pressable
            aria-haspopup="menu"
            aria-expanded={portalMenuOpen}
            onClick={() => setPortalMenuOpen(o => !o)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[0.8125rem] font-semibold transition-all hover:opacity-90"
            style={{
              background: portalMenuOpen ? 'var(--site-accent-soft)' : 'transparent',
              color: portalMenuOpen ? navActiveAccent : navTextMuted,
            }}
          >
            <LayoutGrid size={13} strokeWidth={SITE_ICON_STROKE} />
            {t('Portal', 'Portals')}
            <ChevronDown
              size={13}
              strokeWidth={SITE_ICON_STROKE}
              className={`transition-transform duration-200 ${portalMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence>
            {portalMenuOpen && (
              <motion.div
                role="menu"
                aria-label={t('Menu Portal SurePath', 'SurePath Portal Menu')}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96, filter: 'blur(4px)' }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                transition={reduce ? { duration: 0.01 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="site-shell absolute right-0 top-full mt-2.5 w-72 p-2 z-50"
              >
                <p className="px-3 pt-1.5 pb-1 text-2xs font-black uppercase tracking-[0.22em]" style={{ color: 'var(--site-ink-subtle)' }}>
                  {t('Akses Ekosistem', 'Ecosystem Access')}
                </p>
                <div className="space-y-1">
                  {PORTAL_ITEMS.map(item => (
                    <button
                      key={item.path}
                      type="button"
                      role="menuitem"
                      data-pressable
                      onClick={() => go(item.path)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderRadius: 'var(--site-r-shell-inner)' }}
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: `${item.color}16`, color: item.color }}
                      >
                        <item.icon size={16} strokeWidth={SITE_ICON_STROKE} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold leading-tight" style={{ color: 'var(--site-ink)' }}>
                          {item.label}
                        </span>
                        <span className="block text-2xs leading-tight mt-0.5 truncate" style={{ color: 'var(--site-ink-muted)' }}>
                          {item.desc}
                        </span>
                      </span>
                      <ChevronRight size={13} strokeWidth={SITE_ICON_STROKE} style={{ color: 'var(--site-ink-subtle)' }} />
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right actions: Theme toggle, Language, Hitung Premi, Masuk */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-pressable
          onClick={() => setDarkMode(!darkMode)}
          aria-label={darkMode ? t('Beralih ke mode terang', 'Switch to daylight mode') : t('Beralih ke mode gelap', 'Switch to dark mode')}
          title={darkMode ? t('Mode Terang', 'Daylight Mode') : t('Mode Gelap', 'Dark Mode')}
          className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:opacity-85 site-alpha-border"
          style={{ background: navPillBg, color: navPillColor }}
        >
          <SiteIconSwap swapKey={darkMode ? 'night' : 'day'}>
            {darkMode
              ? <Sun size={15} strokeWidth={SITE_ICON_STROKE} />
              : <Moon size={15} strokeWidth={SITE_ICON_STROKE} />}
          </SiteIconSwap>
        </button>

        <button
          type="button"
          data-pressable
          onClick={toggleLanguage}
          aria-label="Switch language"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-bold transition-all hover:opacity-85 site-alpha-border"
          style={{ background: navPillBg, color: navPillColor }}
        >
          <Globe size={13} strokeWidth={SITE_ICON_STROKE} /> {lang}
        </button>

        <button
          type="button"
          data-pressable
          onClick={() => go('/kalkulator')}
          className="hidden md:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-bold transition-all hover:opacity-90 site-alpha-border"
          style={{
            background: overDarkHero ? 'rgba(255,255,255,0.12)' : 'var(--site-accent-soft)',
            color: overDarkHero ? '#ffffff' : 'var(--site-accent)',
          }}
        >
          <Calculator size={13} strokeWidth={SITE_ICON_STROKE} />
          {t('Hitung Premi', 'Calc Premium')}
        </button>

        <button
          type="button"
          data-pressable
          onClick={onSignIn}
          className="hidden md:inline-flex items-center gap-2 px-4 h-9 rounded-xl text-xs font-bold transition-all hover:opacity-90"
          style={{
            background: overDarkHero ? 'hsl(119 99% 46%)' : 'var(--site-accent)',
            color: overDarkHero ? '#05150a' : '#ffffff',
          }}
        >
          {t('Masuk', 'Get Started')}
        </button>

        <button
          type="button"
          data-pressable
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          className="lg:hidden p-2.5 rounded-xl transition-all min-h-[42px] min-w-[42px] flex items-center justify-center site-alpha-border"
          style={{ background: navPillBg, color: navPillColor }}
        >
          <SiteIconSwap swapKey={menuOpen ? 'close' : 'open'}>
            {menuOpen
              ? <X size={16} strokeWidth={SITE_ICON_STROKE} />
              : <Menu size={16} strokeWidth={SITE_ICON_STROKE} />}
          </SiteIconSwap>
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
            transition={reduce ? { duration: 0.01 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="lg:hidden site-shell absolute top-full left-4 right-4 mt-2 p-4 z-50"
          >
            {NAV_LINKS.map(l => (
              <a key={l.id} href={l.path} onClick={e => { e.preventDefault(); go(l.path); }}
                className="flex items-center justify-between w-full py-3 border-b site-alpha-divider text-sm font-semibold"
                style={{ color: isActive(l.id) ? th.accent : th.textMain, textDecoration: 'none' }}>
                <span>{t(l.label[0], l.label[1])}</span>
                <ChevronRight size={14} strokeWidth={SITE_ICON_STROKE} style={{ color: th.textMuted }} />
              </a>
            ))}

            {/* Portal group in mobile taskbar */}
            <div className="pt-3 pb-2">
              <p className="text-2xs font-black uppercase tracking-[0.22em] mb-2" style={{ color: th.textSubtle }}>
                {t('Portal Ekosistem', 'Ecosystem Portals')}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PORTAL_ITEMS.map(item => (
                  <button
                    key={item.path}
                    type="button"
                    data-pressable
                    onClick={() => go(item.path)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl text-2xs font-bold site-alpha-border"
                    style={{ background: th.navBtnBg, color: th.textMain }}
                  >
                    <item.icon size={14} strokeWidth={SITE_ICON_STROKE} style={{ color: item.color }} />
                    <span className="truncate max-w-full">{item.label.replace(' Console', '')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-2">
              <button type="button" data-pressable onClick={() => go('/kalkulator')}
                className="py-2.5 rounded-xl text-xs font-bold site-alpha-border"
                style={{ background: 'var(--site-accent-soft)', color: 'var(--site-accent)' }}>
                {t('Hitung Premi', 'Calc Premium')}
              </button>
              <button type="button" data-pressable onClick={() => { setMenuOpen(false); onSignIn(); }}
                className="py-2.5 rounded-xl text-xs font-bold text-white"
                style={{ background: 'var(--site-accent)' }}>
                {t('Masuk', 'Get Started')}
              </button>
            </div>

            <button
              type="button"
              data-pressable
              onClick={toggleLanguage}
              className="flex items-center justify-center gap-2 w-full mt-2 py-2.5 rounded-xl text-xs font-bold site-alpha-border transition-all"
              style={{ color: th.textMuted }}
            >
              <Globe size={12} strokeWidth={SITE_ICON_STROKE} /> {lang === Language.EN ? 'Switch to Bahasa Indonesia' : 'Switch to English'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

// ─── Footer ───────────────────────────────────────────────────────────────────
type GooglePreferredSourceApi = {
  init: (options: { theme: 'dark' | 'light'; lang: string }) => void;
  addPreferredSource: () => void;
};
type PreferredSourceWindow = Window & {
  __spPreferredSource?: GooglePreferredSourceApi;
  PREFERRED_SOURCE?: Array<(api: GooglePreferredSourceApi) => void>;
};

const SiteFooter: React.FC<SitePageProps> = ({ navigate, lang }) => {
  const t = useT(lang);

  // The public site is an SPA: the footer mounts after the head script may have
  // already loaded. Initialize the Google SDK explicitly instead of relying on
  // its one-time scan for static HTML placeholders.
  useEffect(() => {
    let active = true;
    const host = window as PreferredSourceWindow;
    const initialize = (api: GooglePreferredSourceApi) => {
      if (!active) return;
      host.__spPreferredSource = api;
      api.init({ theme: 'dark', lang: lang === Language.EN ? 'en' : 'id' });
      const button = document.getElementById('sp-preferred-source-btn');
      if (button) button.onclick = () => api.addPreferredSource();
    };

    if (host.__spPreferredSource) {
      initialize(host.__spPreferredSource);
    } else {
      host.PREFERRED_SOURCE = host.PREFERRED_SOURCE || [];
      host.PREFERRED_SOURCE.push(initialize);
    }

    return () => {
      active = false;
      const button = document.getElementById('sp-preferred-source-btn');
      if (button) button.onclick = null;
    };
  }, [lang]);
  const columns = [
    { title: t('Produk', 'Products'), links: [
      { label: t('Asuransi Kendaraan', 'Car Insurance'),    path: '/product/car' },
      { label: t('Asuransi Perjalanan', 'Travel Insurance'), path: '/product/travel' },
      { label: t('Kecelakaan Diri', 'Personal Accident'),    path: '/product/pa' },
      { label: t('Proteksi Barang', 'Property Protection'),  path: '/product/property' },
      { label: t('Kesehatan', 'Health'),                     path: '/product/health' },
      { label: t('Proteksi Iklim', 'Climate Shield'),        path: '/product/climate' },
    ]},
    { title: t('Perusahaan', 'Company'), links: [
      { label: t('Tentang Kami', 'About Us'),      path: '/about' },
      { label: t('Cara Kerja', 'How It Works'),    path: '/how-it-works' },
      { label: t('Teknologi AI', 'AI Technology'), path: '/ai' },
      { label: t('Hubungi Kami', 'Contact Us'),    path: '/contact' },
      { label: t('Karir', 'Careers'),              path: '/careers' },
      { label: t('Blog', 'Blog'),                  path: '/blog' },
      { label: t('Program Mitra', 'Partner Program'), path: '/agents' },
      { label: t('Portal Mitra B2B', 'B2B Partner Portal'), path: '/b2bapps' },
    ]},
    { title: t('Legal', 'Legal'), links: [
      { label: t('Kebijakan Privasi', 'Privacy Policy'),       path: '/privacy' },
      { label: t('Syarat & Ketentuan', 'Terms & Conditions'),  path: '/terms' },
      { label: t('Keamanan Data', 'Data Security'),            path: '/security' },
      { label: t('Kebijakan Cookie', 'Cookie Policy'),         path: '/cookie' },
      { label: t('Kemitraan', 'Partnership'),                  path: '/partnership' },
    ]},
  ];

  const contacts = [
    { Icon: Mail,  label: 'halo@myinsurepath.com', href: 'mailto:halo@myinsurepath.com' },
  ];

  return (
    <footer style={{ background: '#0f172a', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
      <div className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-10">
          {/* Brand column */}
          <div className="col-span-2 flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <img loading="lazy" src="/surepath-logo-sm.png" alt="SurePath" className="h-8 w-auto object-contain"
                onError={(e) => {
                  const tg = e.target as HTMLImageElement; tg.style.display = 'none';
                  const n = tg.nextElementSibling as HTMLElement | null; if (n) n.style.display = 'flex';
                }} />
              <div className="hidden w-8 h-8 rounded-xl items-center justify-center" style={{ background: 'rgba(22,163,74,0.1)' }}>
                <SurePathLogo className="w-5 h-5" />
              </div>
              <span className="font-bold text-xl tracking-tight text-white">
                Sure<span style={{ color: ACCENT }}>Path</span>
              </span>
            </div>
            <p className="text-sm leading-relaxed max-w-xs" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {t('Platform asuransi digital yang transparan, manusiawi, dan beneran berpihak ke kamu.', 'A transparent, human-centered digital insurance platform built around your real needs.')}
            </p>
            <p className="text-xs font-light italic" style={{ color: 'rgba(255,255,255,0.75)' }}>"Your Path to Protection."</p>

            {/* Contact details */}
            <div className="flex flex-col gap-2.5 mt-1">
              {contacts.map((c, i) => {
                const inner = (
                  <span className="flex items-center gap-2.5 text-sm transition-colors" style={{ color: 'rgba(255,255,255,0.85)' }}>
                    <c.Icon size={14} style={{ color: ACCENT, flexShrink: 0 }} />
                    {c.label}
                  </span>
                );
                return c.href
                  ? <a key={i} href={c.href} className="hover:opacity-80 transition-opacity w-fit">{inner}</a>
                  : <div key={i} className="w-fit">{inner}</div>;
              })}
            </div>

            <div className="mt-3 rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <p className="text-xs font-semibold text-white mb-1">{t('Ikuti SurePath di Google', 'Follow SurePath on Google')}</p>
              <p className="text-xs mb-2" style={{ color: 'rgba(255,255,255,0.85)' }}>{t('Pilih SurePath sebagai sumber pilihan agar artikel kami lebih mudah ditemukan di Google.', 'Choose SurePath as a preferred source to find our articles more easily on Google.')}</p>
              <button
                id="sp-preferred-source-btn"
                type="button"
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-white/15 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-opacity hover:opacity-90"
                aria-label={t('Tambahkan SurePath ke sumber pilihan Google', 'Add SurePath as a Google preferred source')}
                onClick={() => {
                  const api = (window as PreferredSourceWindow).__spPreferredSource;
                  if (api) api.addPreferredSource();
                  else window.open('https://www.google.com/preferences/source?q=myinsurepath.com', '_blank', 'noopener,noreferrer');
                }}
              >
                {t('☆ Tambahkan SurePath di Google', '☆ Add SurePath on Google')}
              </button>
              <a href="https://www.google.com/preferences/source?q=myinsurepath.com" target="_blank" rel="noopener noreferrer"
                className="inline-block mt-2 text-xs font-semibold transition-opacity hover:opacity-80"
                style={{ color: ACCENT }}>
                {t('Tambahkan sebagai sumber pilihan', 'Add as preferred source')} →
              </a>
            </div>

            <div className="flex gap-3 mt-1">
              {[
                { key: 'ig', label: 'Instagram',  href: 'https://instagram.com/myinsurepath' },
                { key: 'in', label: 'LinkedIn',    href: 'https://linkedin.com/company/myinsurepath' },
                { key: 'tw', label: 'Twitter / X', href: 'https://x.com/myinsurepath' },
              ].map(s => (
                <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label}
                  className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:scale-110"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <span className="text-2xs font-black uppercase tracking-wide" style={{ color: 'rgba(255,255,255,0.75)' }}>{s.key}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          {columns.map(col => (
            <div key={col.title}>
              <p className="text-2xs font-black uppercase tracking-[0.25em] mb-5" style={{ color: 'rgba(255,255,255,0.75)' }}>{col.title}</p>
              <ul className="space-y-3">
                {col.links.map(l => (
                  <li key={l.path}>
                    <a href={l.path} onClick={e => { e.preventDefault(); navigate(l.path); }} className="text-sm transition-colors hover:text-white" style={{ color: 'rgba(255,255,255,0.78)', textDecoration: 'none' }}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Regulatory disclosure */}
        <div className="mt-12 rounded-2xl px-5 py-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-2xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.80)' }}>
            {t(
              'SurePath adalah platform teknologi yang memasarkan produk asuransi dari perusahaan asuransi berizin dan diawasi oleh Otoritas Jasa Keuangan (OJK). Seluruh produk asuransi diterbitkan oleh perusahaan asuransi mitra sesuai ketentuan yang berlaku. SurePath bukan perusahaan asuransi.',
              'SurePath is a technology platform marketing insurance products from licensed insurers supervised by the Indonesian Financial Services Authority (OJK). All insurance products are issued by partner insurers under applicable regulations. SurePath is not an insurance company.'
            )}
          </p>
        </div>

        <div className="mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <p className="text-2xs" style={{ color: 'rgba(255,255,255,0.65)' }}>© {new Date().getFullYear()} PT Ruang Proteksi Indonesia. {t('Seluruh hak dilindungi.', 'All rights reserved.')}</p>
          <div className="flex items-center gap-6">
            {[
              { label: t('Privasi', 'Privacy'), path: '/privacy' },
              { label: t('Ketentuan', 'Terms'), path: '/terms' },
              { label: t('Cookie', 'Cookie'),   path: '/cookie' },
            ].map(l => (
              <a key={l.path} href={l.path} onClick={e => { e.preventDefault(); navigate(l.path); }} className="text-2xs transition-colors hover:text-white" style={{ color: 'rgba(255,255,255,0.65)', textDecoration: 'none' }}>{l.label}</a>
            ))}
            <button onClick={() => navigate('/b2bapps')} aria-label="Portal B2B"
              className="flex items-center gap-1 text-2xs transition-colors hover:text-white"
              style={{ color: 'rgba(255,255,255,0.65)' }}>
              <Building2 size={9} /> B2B
            </button>
            <button onClick={() => navigate('/admin')} aria-label="Admin"
              className="flex items-center gap-1 text-2xs transition-colors hover:text-white"
              style={{ color: 'rgba(255,255,255,0.65)' }}>
              <Lock size={9} /> Admin
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

// ─── Layout shell ─────────────────────────────────────────────────────────────
interface LayoutProps extends SitePageProps {
  children: React.ReactNode;
  active?: string;
  bgVideo?: string;
}

const SiteLayout: React.FC<LayoutProps> = (props) => {
  const { children, active, bgVideo, ...page } = props;
  const th = useSiteTheme(page.darkMode);
  const pwa = usePwa();

  // Keep the shared background video mounted as soon as a page requests it.
  // Delaying attachment until browser idle made autoplay unreliable on mobile
  // and left some screens showing only a static/empty background.
  const [bgReady, setBgReady] = useState(Boolean(bgVideo));
  useEffect(() => {
    setBgReady(Boolean(bgVideo));
  }, [bgVideo]);

  const bgVideoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!bgVideo || !bgReady) return;
    const video = bgVideoRef.current;
    if (!video) return;
    const attemptPlay = () => {
      if (video.paused) video.play()?.catch?.(() => {});
    };
    attemptPlay();
    document.addEventListener('visibilitychange', attemptPlay);
    return () => document.removeEventListener('visibilitychange', attemptPlay);
  }, [bgVideo, bgReady]);

  return (
    <SiteChromeContext.Provider value={{ onInstall: pwa.handleInstallClick, installed: pwa.pwaInstalled }}>
      <div className={`sp-site-root site-dvh-full font-sora ${page.darkMode ? 'is-dark' : ''}`}
        style={{ background: bgVideo ? 'transparent' : th.sectionBg1, color: th.textMain }}>

        {/* Fixed looping video background — preserved across all marketing pages */}
        {bgVideo && bgReady && (
          <video ref={bgVideoRef} autoPlay muted loop playsInline preload="auto"
            style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', userSelect: 'none', zIndex: -1 }}>
            <source src={bgVideo} type="video/mp4" />
          </video>
        )}

        {/* SurePath badge — covers the Gemini watermark in the bottom-right corner */}
        {bgVideo && (
          <div style={{ position: 'fixed', bottom: 12, right: 12, zIndex: 49, display: 'flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 10, background: 'rgba(5,8,13,0.82)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(12px)', pointerEvents: 'none', userSelect: 'none' }}>
            <img loading="lazy" src="/surepath-logo-sm.png" alt="SurePath" style={{ height: 13, width: 'auto', objectFit: 'contain' }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '-0.01em', color: '#fff' }}>
              Sure<span style={{ color: 'hsl(119 99% 46%)' }}>Path</span>
            </span>
          </div>
        )}

        <SectionBackground darkMode={page.darkMode} />
        <SiteNav {...page} active={active} />
        <PlatformBroadcastBanner target="website" wrapperClassName="max-w-6xl mx-auto px-4 pt-20 relative z-20" />
        <main className="site-page-enter">
          {children}
        </main>
        <SiteFooter {...page} />


        {/* Floating WhatsApp — Indonesian users expect to ask pre-purchase
            questions via WhatsApp. Its absence is the #1 conversion friction. */}
        <FloatingWhatsApp />
      </div>
    </SiteChromeContext.Provider>
  );
};

export default SiteLayout;
