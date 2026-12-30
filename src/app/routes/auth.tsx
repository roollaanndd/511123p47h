import React, { lazy, startTransition, Suspense, useEffect, useState } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import type { AppRouteProps } from '../routeHelpers';
import { effectiveAppsFor } from '../routeHelpers';
import { InstallPrompt } from '../../../components/InstallPrompt';
import { AgentInstallBanner } from '../../../components/agent/AgentInstallBanner';
import { warmStagePhoto } from '../../../components/agent/auth/stagePhoto';
import { shouldShowCover, shouldShowWelcome } from '../../../components/agent/welcomeState';
import { Language, UserRole } from '../../../types';
import { isCustomerPortalOpen, isCustomerPortalPath } from '../../../services/customerPortal';
const CustomerPortalClosed = lazy(() => import('../../../components/customer/CustomerPortalClosed'));
const PublicAppChooser = lazy(() => import('../../../components/PublicAppChooser'));

const loadAuthGate = () => import('../../../components/AuthGate');
const AuthGate   = lazy(loadAuthGate);
const AppSelector = lazy(() => import('../../../components/AppSelector'));
const AgentWelcome = lazy(() => import('../../../components/agent/AgentWelcome'));
const AgentCover = lazy(() => import('../../../components/agent/AgentCover'));
const PartnerStageHost = lazy(() => import('../../../components/agent/auth/PartnerStage'));

// ─── Password recovery gate — claims EVERY path ─────────────────────────────
// ?reset=1 / a recovery hash renders the AuthGate reset form on ANY pathname,
// before the standalone pages get a say (App.tsx moved this before /payment,
// /review, /q for exactly that reason — recovery links judged by the URL
// params, not the route).
export const RecoveryGateRoutes: React.FC<AppRouteProps> = ({
  lang, isPasswordRecovery, onAuthSuccess, loginError, onDismissLoginError,
}) => {
  if (!isPasswordRecovery) return null;
  return (
    <Suspense fallback={<PortalLoader lang={lang} />}>
      <AuthGate
        initialLang={lang}
        initialMode="RESET_PASSWORD"
        onAuthSuccess={onAuthSuccess}
        externalError={loginError}
        onDismissExternalError={onDismissLoginError}
      />
    </Suspense>
  );
};

// ─── Apps Mitra saat belum masuk (/agapps) ──────────────────────────────────
// v2.101.0: di HP, layar depan berfoto (AgentCover) lebih dulu, lalu formulirnya
// naik di atas foto yang sama. HP baru bisa membuka tiga layar pengenalan
// (AgentWelcome) dari sana. Layar lebar, tautan email, dan pesan galat masuk
// langsung ke formulir.
type AgentStep = 'cover' | 'intro' | 'LOGIN' | 'REGISTER';
const AgentEntry: React.FC<Pick<AppRouteProps,
  'lang' | 'onAuthSuccess' | 'loginError' | 'onDismissLoginError' | 'onNeedsRoleSelection'>> = ({
  lang, onAuthSuccess, loginError, onDismissLoginError, onNeedsRoleSelection,
}) => {
  const [first] = useState<AgentStep>(() => (shouldShowCover() ? 'cover' : 'LOGIN'));
  const [isNew] = useState(shouldShowWelcome);
  const [step, setStep] = useState<AgentStep>(first);
  // Layar yang tampil bertahan sampai layar berikutnya siap, tanpa layar tunggu.
  const go = (next: AgentStep) => startTransition(() => setStep(next));

  useEffect(() => {
    if (loginError) setStep(prev => (prev === 'cover' || prev === 'intro' ? 'LOGIN' : prev));
  }, [loginError]);
  // Foto dan formulirnya mulai diunduh sekarang, bukan setelah kode layar depan sampai.
  useEffect(() => {
    warmStagePhoto();
    if (first === 'cover') void loadAuthGate().catch(() => { /* dicoba lagi saat ditekan */ });
  }, [first]);

  const shown = loginError && (step === 'cover' || step === 'intro') ? 'LOGIN' : step;
  const onForm = shown === 'LOGIN' || shown === 'REGISTER';
  return (
    <>
      {/* Apps Mitra asks to install only after login + agreement + tour
          (AgentInstallNudge). A sheet over the sign-in form on the first
          visit hid the very form the visitor came for. */}
      <InstallPrompt lang={lang} offerInstall={false} />
      {/* v2.70.0: kartu pasang kecil di bawah, tidak menutupi formulir.
          Di layar depan dan pengenalan ia menutupi tombolnya, jadi menunggu formulir. */}
      {onForm && <AgentInstallBanner lang={lang} />}
      <Suspense fallback={<PortalLoader />}>
        {shown === 'intro' ? (
          <AgentWelcome
            lang={lang === Language.EN ? 'EN' : 'ID'}
            onLogin={() => go('LOGIN')}
            onRegister={() => go('REGISTER')}
          />
        ) : (
          <PartnerStageHost start={shown === 'cover' ? 'cover' : 'sheet'}>
            {shown === 'cover' ? (
              <AgentCover
                lang={lang} isNew={isNew}
                onLogin={() => go('LOGIN')} onRegister={() => go('REGISTER')} onIntro={() => go('intro')}
              />
            ) : (
              <AuthGate
                onAuthSuccess={onAuthSuccess}
                initialLang={lang}
                initialMode={shown}
                externalError={loginError}
                onDismissExternalError={onDismissLoginError}
                onNeedsRoleSelection={onNeedsRoleSelection}
                intendedRole={UserRole.AGENT}
              />
            )}
          </PartnerStageHost>
        )}
      </Suspense>
    </>
  );
};

// ─── Login gate for the AuthGate-based apps ─────────────────────────────────
// /login, /custapp, /agapps when signed out (App.tsx line 615). Signed-in
// visitors of these paths are NOT claimed here — they flow on to the portals'
// catch-alls, matching the original tree.
export const AuthEntryRoutes: React.FC<AppRouteProps> = ({
  pathname, lang, currentUser, navigate, onAuthSuccess, loginError, onDismissLoginError, onNeedsRoleSelection,
}) => {
  if (currentUser) return null;
  const customerClosed = isCustomerPortalPath(pathname) && !isCustomerPortalOpen();
  // Aplikasi yang dipasang dari website membuka /custapp?source=pwa. Selama
  // portal nasabah ditutup, pemakainya ditawari aplikasi yang masih terbuka.
  const fromSiteApp = customerClosed && new URLSearchParams(window.location.search).get('source') === 'pwa';
  if (customerClosed && !fromSiteApp) {
    return (
      <Suspense fallback={<PortalLoader lang={lang} />}>
        <CustomerPortalClosed lang={lang} navigate={navigate} />
      </Suspense>
    );
  }
  if (pathname === '/choose-app' || pathname === '/login' || fromSiteApp) {
    return (
      <Suspense fallback={<PortalLoader lang={lang} />}>
        <PublicAppChooser />
      </Suspense>
    );
  }
  if (pathname === '/agapps') {
    return (
      <AgentEntry
        lang={lang}
        onAuthSuccess={onAuthSuccess}
        loginError={loginError}
        onDismissLoginError={onDismissLoginError}
        onNeedsRoleSelection={onNeedsRoleSelection}
      />
    );
  }
  if (!['/login', '/custapp'].includes(pathname)) return null;
  const intendedRole: UserRole.CUSTOMER | undefined = pathname === '/custapp' ? UserRole.CUSTOMER : undefined;
  return (
    <>
      <InstallPrompt lang={lang} />
      <Suspense fallback={<PortalLoader />}>
        <AuthGate
          onAuthSuccess={onAuthSuccess}
          initialLang={lang}
          externalError={loginError}
          onDismissExternalError={onDismissLoginError}
          onNeedsRoleSelection={onNeedsRoleSelection}
          intendedRole={intendedRole}
        />
      </Suspense>
    </>
  );
};

// ─── Multi-app selector (/select-app) ───────────────────────────────────────
// Shown when a signed-in user holds 2+ entries in allowed_apps. Deliberately
// placed AFTER the admin module in the chain: an ADMIN lands in the CMS on
// any pathname — the selector never reached an admin in the original tree
// (App.tsx line 636 precedes 647), and that stays true here. routing itself
// goes through `resolvePortalPath`, i.e. App.tsx's own tested rolePath.
export const SelectAppRoutes: React.FC<AppRouteProps> = ({
  pathname, navigate, currentUser, onLogout, resolvePortalPath,
}) => {
  if (pathname !== '/select-app' || !currentUser) return null;
  // v2.8.9 — normalisasi lewat effectiveAppsFor, bukan allowed_apps mentah:
  // entri raw-role nama lama tidak menjadi kartu hantu, agen tidak pernah
  // melihat kartu Customer App (territory /custapp tertutup untuk agen), dan
  // guard/selector memakai aturan yang sama persis dengan routing.
  const allowed: string[] = effectiveAppsFor(currentUser);
  if (allowed.length <= 1) {
    // Single app or no allowed_apps — redirect to the right place
    navigate(resolvePortalPath(currentUser));
    return null;
  }
  const handleAppSelect = (app: 'CUSTOMER' | 'AGENT' | 'OPERATOR' | 'ADMIN' | 'MARKETING') => {
    const target = app === 'ADMIN' ? '/admin'
      : app === 'OPERATOR' ? '/operatorapp'
      : app === 'MARKETING' ? '/marketingapp'
      : app === 'AGENT' ? '/agapps' : '/custapp';
    navigate(target);
  };
  return (
    <Suspense fallback={<PortalLoader />}>
      <AppSelector user={currentUser} apps={allowed} onSelect={handleAppSelect} onLogout={onLogout} />
    </Suspense>
  );
};

// ─── Final fallback: the terminal signed-out AuthGate (App.tsx line 774) ─────
// Only reached when every portal, every public page and the HomePage claim
// declined — i.e. a signed-out visitor in app (standalone/display) mode on an
// unclaimed path.
export const DefaultAuthGateRoutes: React.FC<AppRouteProps> = ({
  lang, currentUser, onAuthSuccess, loginError, onDismissLoginError, onNeedsRoleSelection,
}) => {
  if (currentUser) return null;
  return (
    <Suspense fallback={<PortalLoader />}>
      <AuthGate
        onAuthSuccess={onAuthSuccess}
        initialLang={lang}
        externalError={loginError}
        onDismissExternalError={onDismissLoginError}
        onNeedsRoleSelection={onNeedsRoleSelection}
      />
    </Suspense>
  );
};
