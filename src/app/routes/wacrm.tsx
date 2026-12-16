import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import PortalErrorBoundary from '../../routes/PortalErrorBoundary';
import { WACRM_ROLES, isWacrmPath } from '../routeHelpers';
import type { AppRouteProps } from '../routeHelpers';

const WacrmLogin = lazy(() => import('../../../components/wacrm/WacrmLogin'));
const WacrmPortal = lazy(() => import('../../../components/wacrm/WacrmPortal'));
const WacrmNoAccess = lazy(() => import('../../../components/wacrm/WacrmNoAccess'));

// ─── Pathy Coll — /wacrm (v2.40.0) ──────────────────────────────────────────
// Menu terpisah untuk pengingat penagihan lewat WhatsApp, dibangun di atas
// WACRM. Punya login sendiri, jadi ditempatkan SEBELUM modul publik dan
// sebelum catch-all Admin CMS (yang mengklaim path apa pun untuk admin).
//   • belum masuk            → layar login Pathy Coll
//   • masuk, peran diizinkan → portal Pathy Coll
//   • masuk, peran lain      → halaman "tidak punya akses" (bukan pantulan
//                               diam-diam ke portal lain)
// Data di portal ini adalah data contoh (demo); tidak ada pesan terkirim.
export const WacrmRoutes: React.FC<AppRouteProps> = ({
  pathname, currentUser, onAuthSuccess, onLogout, navigate, resolvePortalPath,
}) => {
  if (!isWacrmPath(pathname)) return null;
  if (!currentUser) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <WacrmLogin onLoginSuccess={onAuthSuccess} onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  if (!WACRM_ROLES.includes(currentUser.role)) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <WacrmNoAccess
          name={currentUser.name}
          onGoHome={() => navigate(resolvePortalPath(currentUser))}
          onLogout={onLogout}
        />
      </Suspense>
    );
  }
  return (
    <PortalErrorBoundary onReset={onLogout}>
      <Suspense fallback={<PortalLoader />}>
        <WacrmPortal user={currentUser} pathname={pathname} navigate={navigate} onLogout={onLogout} />
      </Suspense>
    </PortalErrorBoundary>
  );
};
