import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import { warmPortalPhoto } from '../../../components/shared/masuk/photos';
import PortalErrorBoundary from '../../routes/PortalErrorBoundary';
import { ADMIN_ROLES } from '../routeHelpers';
import type { AppRouteProps } from '../routeHelpers';
import { UserRole } from '../../../types';
import { InstallPrompt } from '../../../components/InstallPrompt';

const AdminLogin  = lazy(() => { warmPortalPhoto('kabut'); return import('../../../components/admin/AdminLogin'); });
const AdminPortal = lazy(() => import('../../../components/admin/AdminPortal'));

// ─── Admin CMS: login gate + the portal catch-all ───────────────────────────
// Order-sensitive. This module sits BEFORE the operator module and BEFORE the
// AuthGate entry gate, because App.tsx handled:
//   1. signed-out visitors on /admin and /admin/** → AdminLogin (line 628)
//   2. a signed-in admin on ANY pathname → AdminPortal (line 636, catch-all)
// an admin hitting /operatorapp or /select-app therefore lands in the CMS —
// that odd-but-intentional behavior is preserved, not "fixed" here. Admins
// hitting the public marketing pages get those pages instead, because the
// public module runs earlier in the chain (App.tsx 567–613 precede 636).
export const AdminRoutes: React.FC<AppRouteProps> = ({
  pathname, lang, navigate, currentUser, onAuthSuccess, onLogout,
}) => {
  if (!currentUser) {
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return (
        <>
          <InstallPrompt lang={lang} />
          <Suspense fallback={<PortalLoader lang={lang} />}>
            <AdminLogin
              onLoginSuccess={user => {
                // v2.23.0 — deep link (/admin/keuangan, dst.) dipertahankan
                // setelah login; hanya alamat lain yang dibawa ke /admin.
                const here = window.location.pathname;
                onAuthSuccess(user);
                if (!here.startsWith('/admin/')) navigate('/admin');
              }}
              onBack={() => navigate('/')}
            />
          </Suspense>
        </>
      );
    }
    return null;
  }

  if (ADMIN_ROLES.includes(currentUser.role)) {
    // v2.8.0 — MASTER_ADMIN kini boleh masuk SEMUA app (hasAppAccess
    // superuser), jadi CMS hanya mengklaim wilayah /admin-nya sendiri;
    // pathname lain jatuh ke modul app di bawahnya (guard isolasi memang
    // sudah mengecualikan ADMIN_ROLES). Role admin lain mempertahankan
    // perilaku catch-all legacy yang disengaja.
    if (currentUser.role === UserRole.MASTER_ADMIN &&
        !(pathname === '/admin' || pathname.startsWith('/admin/'))) {
      return null;
    }
    return (
      <>
        <InstallPrompt lang={lang} />
        <PortalErrorBoundary onReset={onLogout}>
          <Suspense fallback={<PortalLoader />}>
            <AdminPortal
              onLogout={onLogout}
              userRole={currentUser.role}
              currentUser={currentUser}
              navigate={navigate}
            />
          </Suspense>
        </PortalErrorBoundary>
      </>
    );
  }
  return null;
};
