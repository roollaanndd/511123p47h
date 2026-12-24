// ─── Analytics Service ───────────────────────────────────────────────────────
//
// Single entry point for all conversion + product analytics events.
// Currently sends to GA4 (gtag) and Sentry breadcrumbs. Can be extended to
// PostHog / Mixpanel / Amplitude by adding their SDK init + a third track
// call below.
//
// Usage:
//   import { track, setUserId } from '../services/analytics';
//
//   // On signup/login:
//   setUserId(user.id);
//   track('signup', { role: 'CUSTOMER', method: 'google' });
//
//   // On quote creation:
//   track('quote_created', { product_type: 'CAR_INSURANCE', sum_insured: 150000000 });
//
//   // On payment success:
//   track('payment_success', { order_id, premium: 2350000, payment_method: 'QRIS' });
//
// Events tracked (defined as a union for type safety):
//   - signup (role, method)
//   - login (role, method)
//   - quote_created (product_type, sum_insured)
//   - quote_saved (product_type)
//   - payment_initiated (order_id, premium, payment_method)
//   - payment_success (order_id, premium, payment_method)
//   - payment_failed (order_id, reason)
//   - claim_submitted (claim_type, vehicle_type)
//   - withdrawal_requested (amount)
//   - withdrawal_approved (amount, tier)
//   - policy_issued (order_id, insurer_name)
//   - stnk_ocr_scanned (confidence, source)
//   - referral_shared (channel: 'whatsapp' | 'copy' | 'link')
//   - referral_applied (source: 'url' | 'manual')
//   - wizard_step_completed (step_name, step_index)
//   - wizard_abandoned (step_name, step_index)
//   - pwa_install_prompt_shown
//   - pwa_install_accepted
//   - search_performed (query, source)

declare global {
  interface Window {
    gtag?: (
      command: 'event' | 'config' | 'consent',
      targetOrEvent: string,
      params?: Record<string, unknown>,
    ) => void;
    // gtag 'set' takes a single object payload (no target string)
    gtagSet?: (params: Record<string, unknown>) => void;
  }
}

export type AnalyticsEvent =
  | 'signup' | 'login'
  | 'quote_created' | 'quote_saved'
  | 'payment_initiated' | 'payment_success' | 'payment_failed'
  | 'claim_submitted'
  | 'withdrawal_requested' | 'withdrawal_approved'
  | 'policy_issued'
  | 'stnk_ocr_scanned'
  | 'referral_shared' | 'referral_applied'
  | 'wizard_step_completed' | 'wizard_abandoned'
  | 'pwa_install_prompt_shown' | 'pwa_install_accepted'
  | 'search_performed';

/**
 * Track a product/conversion event. Safely no-ops if gtag isn't loaded.
 *
 * Always called from the client (browser). For edge-function-side tracking
 * (e.g., xendit-webhook payment_success), replicate the same event name +
 * params into the GA4 Measurement Protocol via a server-side fetch — see
 * the `trackServerSide()` helper below.
 */
export function track(event: AnalyticsEvent, params?: Record<string, unknown>): void {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('event', event, params);
    }
  } catch (e) {
    // Never let analytics break the actual product flow
    console.warn('[analytics] track failed:', e);
  }

  // Mirror to Sentry as a breadcrumb for better error context
  try {
    const Sentry = (window as any).__SENTRY__;
    if (Sentry?.addBreadcrumb) {
      Sentry.addBreadcrumb({
        category: 'analytics',
        message: event,
        level: 'info',
        data: params,
      });
    }
  } catch {
    // no-op
  }
}

/**
 * Set the user ID for all subsequent events. Call once on login/signup.
 * Also sets Sentry user context so errors are attributable.
 */
/**
 * Send a GA4 page_view for an SPA route change.
 *
 * index.html configures gtag with `send_page_view: true`, which fires exactly
 * once — on the initial document load. The app is a client-rendered SPA on a
 * pathname router, so every later navigation changed the URL and the title
 * without GA4 ever hearing about it: all traffic was attributed to the landing
 * URL and no marketing page had its own pageviews. Called from App.tsx on the
 * same route-change effect that applies the document head, so the title it
 * reports is the one the route actually set.
 */
/**
 * Audit 2026-12-13: review/dashboard links carry one-time tokens in the path
 * (/review/<uuid>) or the query (?token=…). Those were sent to GA4 verbatim.
 * Keep the route shape and marketing params, drop anything that is a token.
 */
const SENSITIVE_PARAMS = /^(token|t|code|key|access_token|refresh_token|review_token|otp|sig|signature)$/i;
const TOKEN_SEGMENT = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9_-]{20,})$/i;

/** Halaman publik yang segmen keduanya adalah kunci akses, berapa pun panjangnya. */
const TOKEN_ROUTE = /^\/(sppa|polis|review|q|payment)\/(?!(?:success|failed)\/?$)[^/]+/i;
/** Slug artikel: huruf kecil dan angka dipisah tanda hubung, bukan token. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const UUID_SEGMENT = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Jalur halaman tanpa token, kode, query dan hash. Aman untuk statistik. */
export function redactPath(path: string): string {
  return path.split(/[?#]/)[0]
    .replace(TOKEN_ROUTE, (_m, route: string) => `/${route.toLowerCase()}/:token`)
    .split('/')
    .map((seg) => (TOKEN_SEGMENT.test(seg) && (UUID_SEGMENT.test(seg) || !SLUG.test(seg)) ? ':token' : seg))
    .join('/');
}

export function redactLocation(href: string): string {
  try {
    const url = new URL(href);
    url.pathname = redactPath(url.pathname);
    for (const k of Array.from(url.searchParams.keys())) {
      if (SENSITIVE_PARAMS.test(k)) url.searchParams.delete(k);
    }
    url.hash = '';
    return url.toString();
  } catch {
    return '';
  }
}

export function trackPageView(path: string): void {
  try {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
    window.gtag('event', 'page_view', {
      page_path: redactPath(path),
      page_location: redactLocation(window.location.href),
      page_title: document.title,
    });
  } catch (e) {
    console.warn('[analytics] trackPageView failed:', e);
  }
}

export function setUserId(userId: string, extra?: Record<string, unknown>): void {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      // gtag('set', { user_id, ... }) — the 'set' command takes a single
      // object payload. We cast to any here because the overloaded gtag
      // type signature in this app only models 'event'/'config'/'consent'.
      // Audit 2026-12-13: never forward contact details (email/phone/name)
      // to Google Analytics — only the opaque id and non-identifying traits.
      const payload: Record<string, unknown> = { user_id: userId };
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (!/^(email|phone|name|full_name)$/i.test(k)) payload[k] = v;
        }
      }
      (window.gtag as any)('set', payload);
    }
  } catch (e) {
    console.warn('[analytics] setUserId failed:', e);
  }

  try {
    const Sentry = (window as any).__SENTRY__;
    if (Sentry?.setUser) {
      // v2.58.0: same rule for Sentry — opaque id and non-identifying traits only.
      const sentryUser: Record<string, unknown> = { id: userId };
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (!/^(email|phone|name|full_name)$/i.test(k)) sentryUser[k] = v;
        }
      }
      Sentry.setUser(sentryUser);
    }
  } catch {
    // no-op
  }
}

/**
 * Clear the user ID on logout.
 */
export function clearUserId(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      (window.gtag as any)('set', { user_id: null });
    }
  } catch {
    // no-op
  }

  try {
    const Sentry = (window as any).__SENTRY__;
    if (Sentry?.setUser) {
      Sentry.setUser(null);
    }
  } catch {
    // no-op
  }
}

/**
 * Server-side tracking via GA4 Measurement Protocol.
 * Used by edge functions (xendit-webhook, data-gateway) to fire events that
 * originate server-side (e.g., payment_success when the webhook receives PAID
 * status from Xendit).
 *
 * Requires GA4_MEASUREMENT_ID + GA4_API_SECRET in the edge function env.
 *
 * This is a type reference only — the actual server-side implementation lives
 * in `supabase/functions/_shared/analytics.ts` (Deno-only).
 */
export async function trackServerSide(
  _event: AnalyticsEvent,
  _params: Record<string, unknown>,
  _userId?: string,
): Promise<void> {
  // No-op on the client. See the Deno implementation in
  // supabase/functions/_shared/analytics.ts for the actual server-side fetch.
  return;
}
