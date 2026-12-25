import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, ChevronDown, Menu, X, Globe, Mail, Building2, MessageCircle, Download } from 'lucide-react';
import { Language } from '../../../types';
import {
  SitePageProps, useT, useSiteTheme,
  SectionBackground, SiteChromeContext,
} from './siteKit';
import '../../styles/site-kertas.css';
import { PaperHills } from './kertas';
import { trackEvent } from '../../analytics';
import { SUREPATH_WHATSAPP } from '../../../constants';
import { openCookieSettings } from '../../../services/cookieConsent';
import PlatformBroadcastBanner from '../../../components/shared/PlatformBroadcastBanner';
import { usePwaInstall, promptInstall, isMobileView, isInstallOfferSnoozed, snoozeInstallOffer } from '../../../services/pwaInstall';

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

const SiteNav: React.FC<SitePageProps & { active?: string; onInstall: () => void; installed: boolean }> = ({ onSignIn, navigate, lang, setLang, active, onInstall, installed }) => {
  const t = useT(lang);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 8);
    fn();
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const go = (path: string) => { setMenuOpen(false); navigate(path); };
  const switchLang = () => {
    const next = lang === Language.EN ? Language.ID : Language.EN;
    setLang(next);
    try { localStorage.setItem('SUREPATH_LANG', next === Language.EN ? 'EN' : 'ID'); } catch { /* mode privat */ }
  };

  return (
    <nav className={`sk-nav ${scrolled || menuOpen ? 'sk-nav--solid' : ''}`} aria-label={t('Navigasi utama', 'Main navigation')}>
      <div className="sk-wrap sk-nav__in">
        <a href="/" onClick={e => { e.preventDefault(); go('/'); }} className="flex items-center gap-2.5 flex-shrink-0" style={{ textDecoration: 'none' }}>
          <img src="/logo.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
          <span className="text-[1.25rem] font-semibold tracking-tight font-sora" style={{ color: '#141816' }}>
            Sure<span style={{ color: '#187038' }}>Path</span>
          </span>
        </a>

        <div className="sk-nav__links hidden lg:flex items-center gap-7">
          {NAV_LINKS.map(l => (
            <a key={l.id} href={l.path} aria-current={active === l.id ? 'page' : undefined}
              onClick={e => { e.preventDefault(); go(l.path); }}>
              {t(l.label[0], l.label[1])}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:contents">
            <button onClick={switchLang} aria-label={t('Ganti bahasa', 'Switch language')}
              className="sk-btn sk-btn--ghost sk-btn--sm" style={{ color: '#2E3430' }}>
              <Globe size={14} /> {lang}
            </button>
            <button onClick={() => go('/agents')} className="sk-btn sk-btn--ghost sk-btn--sm whitespace-nowrap">
              {t('Jadi mitra', 'Become a partner')}
            </button>
            <button onClick={onSignIn} className="sk-btn sk-btn--primary sk-btn--sm">
              {t('Masuk', 'Sign in')}
            </button>
          </span>
          <span className="contents md:hidden">
            <button onClick={onSignIn} className="sk-btn sk-btn--primary sk-btn--sm">
              {t('Masuk', 'Sign in')}
            </button>
          </span>
          <span className="contents lg:hidden">
            <button onClick={() => setMenuOpen(o => !o)} aria-label={t('Buka menu', 'Open menu')} aria-expanded={menuOpen}
              className="sk-btn sk-btn--ghost sk-btn--sm" style={{ width: 44, minHeight: 44, padding: 0, color: '#141816' }}>
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </span>
        </div>
      </div>

      {menuOpen && (
        <div className="sk-menu lg:hidden" role="menu">
          {NAV_LINKS.map(l => (
            <a key={l.id} href={l.path} role="menuitem" aria-current={active === l.id ? 'page' : undefined}
              onClick={e => { e.preventDefault(); go(l.path); }}
              style={active === l.id ? { color: '#187038', fontWeight: 600 } : undefined}>
              <span>{t(l.label[0], l.label[1])}</span><ChevronRight size={16} color="#9AA19C" />
            </a>
          ))}
          <a href="/agents" role="menuitem" onClick={e => { e.preventDefault(); go('/agents'); }}>
            <span>{t('Jadi mitra agen', 'Become an agent')}</span><ChevronRight size={16} color="#9AA19C" />
          </a>
          <a href="/b2bapps" role="menuitem" onClick={e => { e.preventDefault(); go('/b2bapps'); }}>
            <span className="inline-flex items-center gap-2"><Building2 size={16} /> {t('Portal perusahaan (B2B)', 'Company portal (B2B)')}</span><ChevronRight size={16} color="#9AA19C" />
          </a>
          <div className="grid grid-cols-2 gap-2 p-2 pt-3">
            {!installed && (
              <button onClick={() => { setMenuOpen(false); onInstall(); }} className="sk-btn sk-btn--ghost">
                <Download size={16} /> {t('Pasang', 'Install')}
              </button>
            )}
            <button onClick={() => { setMenuOpen(false); switchLang(); }} className="sk-btn sk-btn--ghost" style={{ color: '#2E3430' }}>
              <Globe size={16} /> {lang === Language.EN ? 'Bahasa' : 'English'}
            </button>
            <button onClick={() => { setMenuOpen(false); onSignIn(); }} className={`sk-btn sk-btn--primary ${installed ? '' : 'col-span-2'}`}>
              {t('Masuk', 'Sign in')}
            </button>
          </div>
        </div>
      )}
    </nav>
  );
};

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
      { label: t('Pembatalan & Refund', 'Cancellation & Refunds'), path: '/refund' },
      { label: t('Kemitraan', 'Partnership'),                  path: '/partnership' },
    ]},
  ];

  return (
    <footer className="sk-footer">
      <PaperHills tone="footer" top />
      <div className="sk-wrap py-14 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_2fr]">
          <div className="flex flex-col gap-5 max-w-sm">
            <div className="flex items-center gap-2.5">
              <img loading="lazy" src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
              <span className="font-semibold text-xl tracking-tight font-sora" style={{ color: '#fff' }}>
                Sure<span style={{ color: '#C6E69A' }}>Path</span>
              </span>
            </div>
            <p className="sk-body" style={{ margin: 0 }}>
              {t('Beli asuransi nggak ribet. Platform teknologi yang membantu Anda membandingkan dan membeli asuransi dari perusahaan asuransi mitra berizin OJK.', 'Buying insurance, minus the hassle. A technology platform that helps you compare and buy insurance from OJK-licensed partner insurers.')}
            </p>
            <a href="mailto:halo@myinsurepath.com" className="inline-flex items-center gap-2 text-[15px] font-medium w-fit" style={{ color: '#C6E69A' }}>
              <Mail size={16} /> halo@myinsurepath.com
            </a>
            <div className="flex gap-2">
              {[
                { key: 'Instagram', label: 'IG', href: 'https://instagram.com/myinsurepath' },
                { key: 'LinkedIn', label: 'in', href: 'https://linkedin.com/company/myinsurepath' },
                { key: 'X', label: 'X', href: 'https://x.com/myinsurepath' },
              ].map(sl => (
                <a key={sl.key} href={sl.href} target="_blank" rel="noopener noreferrer" aria-label={sl.key}
                  className="sk-btn sk-btn--ghost sk-btn--sm" style={{ width: 40, padding: 0, fontSize: 13 }}>
                  {sl.label}
                </a>
              ))}
            </div>
          </div>

          <div className="grid gap-0 sm:gap-8 sm:grid-cols-3">
            {columns.map(col => {
              const list = (
                <ul className="space-y-3 pb-4 sm:pb-0">
                  {col.links.map(l => (
                    <li key={l.path}>
                      <a href={l.path} onClick={e => { e.preventDefault(); navigate(l.path); }} className="text-[15px]">{l.label}</a>
                    </li>
                  ))}
                </ul>
              );
              return (
                <div key={col.title}>
                  <div className="hidden sm:block">
                    <p className="text-sm font-semibold mb-4" style={{ color: '#fff' }}>{col.title}</p>
                    {list}
                  </div>
                  <details className="group sm:hidden border-b" style={{ borderColor: 'rgba(255,255,255,.16)' }}>
                    <summary className="flex items-center justify-between min-h-[52px]">
                      <span className="text-[15px] font-semibold" style={{ color: '#fff' }}>{col.title}</span>
                      <ChevronDown size={18} className="transition-transform group-open:rotate-180" color="rgba(255,255,255,.7)" />
                    </summary>
                    {list}
                  </details>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-10 rounded-2xl p-5" style={{ background: 'rgba(255,255,255,.07)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.14)' }}>
          <p className="sk-small" style={{ margin: 0 }}>
            {t(
              'SurePath adalah platform teknologi yang memasarkan produk asuransi dari perusahaan asuransi berizin dan diawasi oleh Otoritas Jasa Keuangan (OJK). Seluruh produk asuransi diterbitkan oleh perusahaan asuransi mitra sesuai ketentuan yang berlaku. SurePath bukan perusahaan asuransi.',
              'SurePath is a technology platform marketing insurance products from licensed insurers supervised by the Indonesian Financial Services Authority (OJK). All insurance products are issued by partner insurers under applicable regulations. SurePath is not an insurance company.'
            )}
          </p>
        </div>

        <div className="mt-8 flex flex-col-reverse lg:flex-row lg:items-center justify-between gap-5">
          <p className="sk-small" style={{ margin: 0 }}>© {new Date().getFullYear()} PT Ruang Proteksi Indonesia. {t('Seluruh hak dilindungi.', 'All rights reserved.')}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={openCookieSettings} className="sk-small" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
              {t('Pengaturan cookie', 'Cookie settings')}
            </button>
            <button id="sp-preferred-source-btn" type="button" className="sk-small"
              style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
              aria-label={t('Tambahkan SurePath ke sumber pilihan Google', 'Add SurePath as a Google preferred source')}
              onClick={() => {
                const api = (window as PreferredSourceWindow).__spPreferredSource;
                if (api) api.addPreferredSource();
                else window.open('https://www.google.com/preferences/source?q=myinsurepath.com', '_blank', 'noopener,noreferrer');
              }}>
              {t('Ikuti SurePath di Google', 'Follow SurePath on Google')}
            </button>
            <a href="/b2bapps" onClick={e => { e.preventDefault(); navigate('/b2bapps'); }} className="sk-small inline-flex items-center gap-1">
              <Building2 size={12} /> B2B
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

/* Tombol WhatsApp tenang: muncul setelah layar pertama, tanpa popup yang menutupi isi. */
const QuietWhatsApp: React.FC<{ lang: Language }> = ({ lang }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const fn = () => setShow(window.scrollY > window.innerHeight * 0.6);
    fn();
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);
  const msg = 'Halo SurePath, saya mau tanya tentang asuransi mobil.';
  return (
    <a className="sk-wa" data-hidden={show ? 'false' : 'true'} aria-hidden={show ? undefined : true} tabIndex={show ? 0 : -1}
      href={`https://wa.me/${SUREPATH_WHATSAPP}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
      aria-label={lang === Language.EN ? 'Chat with SurePath on WhatsApp' : 'Chat SurePath di WhatsApp'}
      onClick={() => trackEvent('whatsapp_click', { source_path: window.location.pathname })}>
      <MessageCircle size={22} />
    </a>
  );
};

interface LayoutProps extends SitePageProps {
  children: React.ReactNode;
  active?: string;
  bgVideo?: string;
}

const SiteLayout: React.FC<LayoutProps> = (props) => {
  // bgVideo dulu memutar video layar penuh di balik semua isi. Video kini tampil
  // di dalam bingkai kertas di hero tiap halaman (kertas.tsx), jadi prop ini diabaikan.
  const { children, active, bgVideo: _bgVideo, ...page } = props;
  const th = useSiteTheme(page.darkMode);
  const pwa = usePwa();

  return (
    <SiteChromeContext.Provider value={{ onInstall: pwa.handleInstallClick, installed: pwa.pwaInstalled }}>
      <div className="sk-root relative isolate min-h-screen" style={{ background: page.darkMode ? th.sectionBg1 : '#ffffff', color: th.textMain }}>
        <SectionBackground darkMode={page.darkMode} />
        <SiteNav {...page} active={active} onInstall={pwa.handleInstallClick} installed={pwa.pwaInstalled} />
        <main className="relative z-10">
          <PlatformBroadcastBanner target="website" wrapperClassName="max-w-6xl mx-auto px-4 pt-20 relative z-20" />
          {children}
        </main>
        <SiteFooter {...page} />
        <QuietWhatsApp lang={page.lang} />
      </div>
    </SiteChromeContext.Provider>
  );
};

export default SiteLayout;
