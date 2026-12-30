import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import { warmPortalPhoto } from '../../../components/shared/masuk/photos';
import { isInsurerAccount } from '../routeHelpers';
import { Language } from '../../../types';
import { alamatTanpaToken } from '../../../components/insurer/insurerRoutes';

const InsurerLogin = lazy(() => { warmPortalPhoto('meja'); return import('../../../components/insurer/InsurerLogin'); });
const InsurerPortal = lazy(() => import('../../../components/insurer/InsurerPortal'));

export interface InsurerRoutesProps {
  pathname: string;
  lang: Language;
  navigate: (path: string) => void;
  currentUser?: any;
  onLogout?: () => void;
}

export const InsurerRoutes: React.FC<InsurerRoutesProps> = ({ pathname, lang, navigate, currentUser, onLogout }) => {
  // Akun Admin Asuransi yang masuk lewat halaman lain (mis. /admin) dibawa ke sini.
  const insurerAccount = isInsurerAccount(currentUser);
  if (pathname === '/insurer-portal') {
    const t = new URLSearchParams(window.location.search).get('token');
    window.location.href = t ? `/insurerapp?token=${encodeURIComponent(t)}` : '/insurerapp';
    return null;
  }

  if (pathname === '/insurerapp') {
    const urlToken = new URLSearchParams(window.location.search).get('token');
    if (urlToken) {
      try { sessionStorage.setItem('SUREPATH_INSURER_TOKEN', urlToken); } catch { /* ignore */ }
    }
    const savedToken = sessionStorage.getItem('SUREPATH_INSURER_TOKEN');
    const token = urlToken ?? savedToken;
    // FIX v2.7.56 (audit): token bearer tidak boleh bertahan di address bar /
    // history / link yang ikut ter-copy. Sesudah ditangkap dan disimpan ke
    // sessionStorage, URL dibersihkan agar sesi tetap hidup saat re-render/refresh.
    // Menu dan berkas yang dituju ikut dipertahankan (v2.86.0).
    if (urlToken && window.history?.replaceState) {
      window.history.replaceState(null, '', alamatTanpaToken(window.location.search));
    }
    if (!token) {
      return (
        <Suspense fallback={<PortalLoader lang={lang} />}>
          <InsurerLogin
            onLoginSuccess={() => window.location.reload()}
            onBack={() => { if (insurerAccount && onLogout) onLogout(); else navigate('/'); }}
            initialEmail={insurerAccount ? String(currentUser.email ?? '') : undefined}
            notice={insurerAccount
              ? 'Akun Admin Asuransi bekerja di portal ini, bukan di Admin CMS. Kirim kode ke email kantor Anda untuk melanjutkan.'
              : undefined}
          />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={<PortalLoader />}>
        <InsurerPortal
          authToken={token}
          onLogout={() => {
            try {
              sessionStorage.removeItem('SUREPATH_INSURER_TOKEN');
              sessionStorage.removeItem('SUREPATH_INSURER_NAME');
            } catch { /* ignore */ }
            window.location.href = '/';
          }}
          lang={lang}
        />
      </Suspense>
    );
  }

  return null;
};
