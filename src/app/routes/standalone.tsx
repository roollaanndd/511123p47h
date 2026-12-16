import React, { lazy, Suspense } from 'react';
import { RevampedPortalLoader as PortalLoader } from '../../routes/RevampedPortalLoader';

const PaymentRedirect = lazy(() => import('../../../components/PaymentRedirect'));
const InsuranceReviewPage = lazy(() => import('../../../components/InsuranceReviewPage'));
const EQuotationPage = lazy(() => import('../../../components/public/EQuotationPage'));
const PublicPolicyPage = lazy(() => import('../../../components/public/PublicPolicyPage'));
const PublicSppaPage = lazy(() => import('../../../components/public/PublicSppaPage'));

export interface StandaloneRoutesProps {
  pathname: string;
}

export const StandaloneRoutes: React.FC<StandaloneRoutesProps> = ({ pathname }) => {
  if (pathname === '/payment/success' || pathname === '/payment/failed') {
    return (
      <Suspense fallback={<PortalLoader />}>
        <PaymentRedirect status={pathname === '/payment/success' ? 'success' : 'failed'} />
      </Suspense>
    );
  }

  const reviewMatch = pathname.match(/^\/review\/([0-9a-f-]{36})$/i);
  if (reviewMatch) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <InsuranceReviewPage token={reviewMatch[1]} />
      </Suspense>
    );
  }

  const eQuoteMatch = pathname.match(/^\/q\/([A-Za-z0-9_-]{8,40})$/);
  if (eQuoteMatch) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <EQuotationPage code={eQuoteMatch[1]} />
      </Suspense>
    );
  }

  // v2.35.0: tautan khusus e-polis (token HMAC base64url, satu segmen).
  const policyMatch = pathname.match(/^\/polis\/([A-Za-z0-9_-]{60,300})\/?$/);
  if (policyMatch) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <PublicPolicyPage token={policyMatch[1]} />
      </Suspense>
    );
  }

  // Konfirmasi SPPA oleh nasabah sebelum bayar (token HMAC, label sppa-link-v1).
  const sppaMatch = pathname.match(/^\/sppa\/([A-Za-z0-9_-]{60,300})\/?$/);
  if (sppaMatch) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <PublicSppaPage token={sppaMatch[1]} />
      </Suspense>
    );
  }

  return null;
};
