import React, { lazy, Suspense, useEffect } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import type { AppRouteProps } from '../routeHelpers';
import { isNativeShell } from '../../../services/appViewport';
import Button from '../../../components/ui/Button';
import { isCustomerPortalOpen } from '../../../services/customerPortal';

const PublicAppChooser = lazy(() => import('../../../components/PublicAppChooser'));

// ─── Store app (Capacitor build) entry rules — v2.28.0 ──────────────────────
// The Android/iOS app carries only the two consumer apps, Nasabah and Mitra.
// Admin, Operator, Marketing, B2B, Insurer and the marketing website stay on
// the web: store review rejects an app that opens on a marketing site or
// exposes staff tools to the public, and those portals are not built for a
// phone store listing anyway. Payment, QR quote and review links are claimed
// earlier by StandaloneRoutes and keep working.
//
// The decision is a pure function so it can be tested without a WebView.

/** Pages that must stay reachable inside the app (store policy links). */
export const NATIVE_LEGAL_PATHS = ['/privacy', '/terms', '/security', '/cookie', '/refund', '/hapus-akun', '/berhenti-langganan'];

/** Roles the store app serves. Everyone else is sent to the web. */
export const NATIVE_APP_ROLES = ['CUSTOMER', 'AGENT'];

const CONSUMER_LOGIN_PATHS = ['/custapp', '/agapps'];

export type NativeRouteDecision =
  | { kind: 'pass' }
  | { kind: 'chooser' }
  | { kind: 'redirect'; to: string }
  | { kind: 'webOnly' };

const isConsumerPortalPath = (pathname: string): boolean =>
  pathname === '/custapp'
  || pathname.startsWith('/custapp/')
  || pathname === '/agapps'
  || pathname === '/agentapp'
  || pathname === '/select-app'
  || pathname === '/'
  || pathname === '/index.html';

export function nativeRouteDecision(
  pathname: string,
  user: { role?: string | null } | null | undefined,
  portalPath: string,
  customerOpen: boolean = isCustomerPortalOpen(),
): NativeRouteDecision {
  if (NATIVE_LEGAL_PATHS.includes(pathname)) return { kind: 'pass' };

  if (!user) {
    if (CONSUMER_LOGIN_PATHS.includes(pathname)) return { kind: 'pass' };
    // Portal nasabah ditutup sementara: tinggal satu aplikasi, jadi tidak ada
    // yang perlu dipilih. /custapp sendiri menampilkan keterangannya.
    if (!customerOpen) return { kind: 'redirect', to: '/agapps' };
    if (pathname === '/choose-app' || pathname === '/login') return { kind: 'chooser' };
    return { kind: 'redirect', to: '/choose-app' };
  }

  if (!NATIVE_APP_ROLES.includes(String(user.role ?? ''))) return { kind: 'webOnly' };
  if (isConsumerPortalPath(pathname)) return { kind: 'pass' };
  return { kind: 'redirect', to: portalPath };
}

const Redirect: React.FC<{ to: string; navigate: (path: string) => void }> = ({ to, navigate }) => {
  useEffect(() => { navigate(to); }, [to, navigate]);
  return <PortalLoader />;
};

const WebOnlyNotice: React.FC<{ onLogout: () => void }> = ({ onLogout }) => (
  <main className="min-h-[100svh] flex items-center justify-center px-6 py-10 bg-ds-card2 font-sora">
    <div className="w-full max-w-sm rounded-3xl border border-ds-border bg-ds-card p-6 text-center shadow-ds-sm">
      <img src="/logo-sm.png" width={40} height={40} alt="SurePath" className="mx-auto object-contain" />
      <h1 className="mt-4 text-lg font-black text-ds-ink">Akun ini memakai SurePath versi web</h1>
      <p className="mt-2 text-sm leading-relaxed text-ds-ink2">
        Aplikasi ini untuk nasabah dan mitra. Untuk akun tim, korporat atau asuransi, buka SurePath lewat browser di komputer atau ponsel.
      </p>
      <div className="mt-6">
        <Button type="button" variant="primary" fullWidth onClick={onLogout}>
          Keluar
        </Button>
      </div>
    </div>
  </main>
);

export const NativeAppRoutes: React.FC<AppRouteProps> = ({ pathname, currentUser, navigate, onLogout, resolvePortalPath }) => {
  if (!isNativeShell()) return null;

  const decision = nativeRouteDecision(
    pathname,
    currentUser as { role?: string | null } | null,
    currentUser ? resolvePortalPath(currentUser) : '/choose-app',
  );

  if (decision.kind === 'chooser') {
    return (
      <Suspense fallback={<PortalLoader />}>
        <PublicAppChooser native />
      </Suspense>
    );
  }
  if (decision.kind === 'redirect') return <Redirect to={decision.to} navigate={navigate} />;
  if (decision.kind === 'webOnly') return <WebOnlyNotice onLogout={onLogout} />;
  return null;
};
