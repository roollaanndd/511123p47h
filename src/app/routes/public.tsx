import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import { Language } from '../../../types';
import { SitePageSkeleton } from '../../../src/pages/site/SitePageSkeleton';
import { STATIC_PAGES } from '../sitePaths';
import { ADMIN_ROLES } from '../routeHelpers';

const ProductsPage = lazy(() => import('../../../src/pages/ProductsPage'));
const FinancingPage = lazy(() => import('../../../src/pages/FinancingPage'));
const AdminLogin = lazy(() => import('../../../components/admin/AdminLogin'));
const AITechPage = lazy(() => import('../../../src/pages/AITechPage'));
const HowItWorksPage = lazy(() => import('../../../src/pages/HowItWorksPage'));
const AboutPage = lazy(() => import('../../../src/pages/AboutPage'));
const ContactPage = lazy(() => import('../../../src/pages/ContactPage'));
const ProductInfoPage = lazy(() => import('../../../src/pages/ProductInfoPage'));
const StaticInfoPage = lazy(() => import('../../../src/pages/StaticInfoPage'));
const BlogPage = lazy(() => import('../../../src/pages/BlogPage'));
const PremiumCalculatorPage = lazy(() => import('../../../src/pages/PremiumCalculatorPage'));

export interface PublicRoutesProps {
  pathname: string;
  lang: Language;
  setLang: (l: Language) => void;
  /** Language setter that ALSO persists (App.tsx's handleSetLang). Only the financing workspace got the persisting variant in the pre-split tree. */
  persistLang?: (l: Language) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  navigate: (path: string) => void;
  onSignIn: () => void;
  /** Hanya untuk gerbang demo Financing Core (khusus peran admin). */
  currentUser?: { role?: string } | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onAuthSuccess?: (user: any) => void;
}

const MARKETING_PAGES: Record<string, React.FC<any>> = {
  '/products': ProductsPage,
  '/ai': AITechPage,
  '/how-it-works': HowItWorksPage,
  '/about': AboutPage,
  '/contact': ContactPage,
};


export const PublicRoutes: React.FC<PublicRoutesProps> = ({ pathname, lang, setLang, persistLang, darkMode, setDarkMode, navigate, onSignIn, currentUser, onAuthSuccess }) => {
  if (pathname === '/insurer-portal' || pathname === '/insurerapp') {
    return null;
  }

  const productMatch = pathname.match(/^\/product\/(car|travel|pa|property|health|climate)$/);
  if (productMatch) {
    return (
      <Suspense fallback={<SitePageSkeleton lang={lang} darkMode={darkMode} />}>
        <ProductInfoPage productId={productMatch[1]} lang={lang} onBack={() => navigate('/')} onSignIn={onSignIn} />
      </Suspense>
    );
  }

  if (pathname === '/kalkulator') {
    return (
      <Suspense fallback={<SitePageSkeleton lang={lang} darkMode={darkMode} />}>
        <PremiumCalculatorPage lang={lang} onBack={() => navigate('/')} onSignIn={onSignIn} />
      </Suspense>
    );
  }

  // Demo Financing Core: alat internal, bukan halaman publik (DSK-16). Gerbangnya
  // sama dengan /admin: belum masuk → login admin; masuk tetapi bukan peran
  // admin → bukan milik modul ini, jadi jatuh ke portal pengguna sendiri.
  if (pathname === '/financing' || pathname === '/financing/dashboard') {
    if (!currentUser) {
      return (
        <Suspense fallback={<PortalLoader lang={lang} />}>
          <AdminLogin onLoginSuccess={user => onAuthSuccess?.(user)} onBack={() => navigate('/')} />
        </Suspense>
      );
    }
    if (!(ADMIN_ROLES as string[]).includes(String(currentUser.role))) return null;
    return (
      <Suspense fallback={<PortalLoader lang={lang} />}>
        <FinancingPage onSignIn={onSignIn} navigate={navigate} lang={lang} setLang={persistLang ?? setLang} darkMode={darkMode} setDarkMode={setDarkMode} />
      </Suspense>
    );
  }

  const MarketingPage = MARKETING_PAGES[pathname];
  if (MarketingPage) {
    return (
      <Suspense fallback={<SitePageSkeleton lang={lang} darkMode={darkMode} />}>
        <MarketingPage onSignIn={onSignIn} navigate={navigate} lang={lang} setLang={setLang} darkMode={darkMode} setDarkMode={setDarkMode} />
      </Suspense>
    );
  }

  const blogSlugMatch = pathname.match(/^\/blog\/([a-z0-9-]+)$/);
  if (pathname === '/blog' || blogSlugMatch) {
    return (
      <Suspense fallback={<SitePageSkeleton lang={lang} darkMode={darkMode} variant="article" />}>
        <BlogPage slug={blogSlugMatch ? blogSlugMatch[1] : undefined} onBack={() => navigate('/')} onSignIn={onSignIn} navigate={navigate} />
      </Suspense>
    );
  }

  const staticPageId = STATIC_PAGES.find(p => pathname === `/${p}`);
  if (staticPageId) {
    return (
      <Suspense fallback={<SitePageSkeleton lang={lang} darkMode={darkMode} variant="article" />}>
        <StaticInfoPage pageId={staticPageId} lang={lang} setLang={setLang} darkMode={darkMode} setDarkMode={setDarkMode} navigate={navigate} onSignIn={onSignIn} />
      </Suspense>
    );
  }

  return null;
};
