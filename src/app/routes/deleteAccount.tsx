import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import type { AppRouteProps } from '../routeHelpers';

const DeleteAccountPage = lazy(() => import('../../../src/pages/DeleteAccountPage'));

// v2.28.0 — public account-deletion page. Claimed before the insurer, public
// and portal modules so it renders for every visitor, signed in or not, on
// the website and inside the store app (the store listings link to it).
export const DeleteAccountRoutes: React.FC<AppRouteProps> = ({ pathname, lang, currentUser, navigate, onLogout }) => {
  if (pathname !== '/hapus-akun') return null;
  return (
    <Suspense fallback={<PortalLoader />}>
      <DeleteAccountPage lang={lang} currentUser={currentUser} navigate={navigate} onLogout={onLogout} />
    </Suspense>
  );
};
