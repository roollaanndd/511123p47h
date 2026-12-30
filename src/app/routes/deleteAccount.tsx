import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import type { AppRouteProps } from '../routeHelpers';

const DeleteAccountPage = lazy(() => import('../../../src/pages/DeleteAccountPage'));
const UnsubscribePage = lazy(() => import('../../../src/pages/UnsubscribePage'));

// v2.28.0 — public account-deletion page. Claimed before the insurer, public
// and portal modules so it renders for every visitor, signed in or not, on
// the website and inside the store app (the store listings link to it).
export const DeleteAccountRoutes: React.FC<AppRouteProps> = ({
  pathname, lang, currentUser, navigate, onLogout, onAuthSuccess, loginError, onDismissLoginError,
}) => {
  // v2.31.0 — /berhenti-langganan ikut di sini: halaman publik yang sama-sama
  // harus terbuka untuk semua pengunjung, termasuk dari dalam app toko.
  if (pathname === '/berhenti-langganan') {
    return (
      <Suspense fallback={<PortalLoader />}>
        <UnsubscribePage lang={lang} navigate={navigate} />
      </Suspense>
    );
  }
  if (pathname !== '/hapus-akun') return null;
  return (
    <Suspense fallback={<PortalLoader />}>
      <DeleteAccountPage
        lang={lang}
        currentUser={currentUser}
        navigate={navigate}
        onLogout={onLogout}
        onAuthSuccess={onAuthSuccess}
        loginError={loginError}
        onDismissLoginError={onDismissLoginError}
      />
    </Suspense>
  );
};
