import React, { useEffect } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';
import { OLD_OPERATOR_PATH } from '../routeHelpers';
import type { AppRouteProps } from '../routeHelpers';

// Aplikasi Operator sudah dilebur ke Admin. Bookmark, email undangan, dan
// aplikasi yang terpasang di HP masih memakai alamat lamanya, jadi alamat itu
// diteruskan ke /admin: yang belum masuk melihat layar masuk Admin, yang sudah
// masuk melihat menunya sendiri.
const TeruskanKeAdmin: React.FC<Pick<AppRouteProps, 'navigate' | 'lang'>> = ({ navigate, lang }) => {
  useEffect(() => { navigate('/admin'); }, [navigate]);
  return <PortalLoader lang={lang} />;
};

export const OperatorRoutes: React.FC<AppRouteProps> = ({ pathname, lang, navigate }) =>
  (pathname === OLD_OPERATOR_PATH || pathname.startsWith(`${OLD_OPERATOR_PATH}/`) ? <TeruskanKeAdmin navigate={navigate} lang={lang} /> : null);
