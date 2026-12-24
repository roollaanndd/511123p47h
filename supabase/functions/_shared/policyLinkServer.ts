// policyLinkServer.ts — sisi Deno dari tautan e-polis (v2.35.0).
// Logika token murni ada di policyLink.ts (teruji di vitest); berkas ini hanya
// mengambil secret dan alamat aplikasi dari lingkungan edge function.

import {
  signPolicyLinkToken,
  verifyPolicyLinkToken,
  policyLinkUrl,
  sppaLinkUrl,
  resolveAppUrl,
  type PolicyLinkVerdict,
} from './policyLink.ts';
import { SPPA_LINK_LABEL, SPPA_LINK_TTL_SEC } from './sppaConsent.ts';

function linkSecret(): string {
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

/** APP_URL dari env, lalu vault (get_app_secret), lalu bawaan https://myinsurepath.com. */
// deno-lint-ignore no-explicit-any
export async function getAppUrl(db: any): Promise<string> {
  const fromEnv = Deno.env.get('APP_URL');
  if (fromEnv) return resolveAppUrl(fromEnv);
  try {
    const { data } = await db.rpc('get_app_secret', { secret_name: 'APP_URL' });
    return resolveAppUrl(typeof data === 'string' ? data : null);
  } catch {
    return resolveAppUrl(null);
  }
}

// deno-lint-ignore no-explicit-any
export async function issuePolicyLink(db: any, orderId: string): Promise<{ url: string; expires_at: string }> {
  const { token, expiresAt } = await signPolicyLinkToken(linkSecret(), orderId);
  return { url: policyLinkUrl(await getAppUrl(db), token), expires_at: expiresAt };
}

export function checkPolicyLink(token: string): Promise<PolicyLinkVerdict> {
  return verifyPolicyLinkToken(linkSecret(), token);
}

// ── Tautan konfirmasi SPPA (persetujuan nasabah sebelum bayar) ─────────────
// Token sama bentuknya dengan e-polis, tetapi kuncinya diturunkan dengan label
// lain, jadi tautan e-polis tidak bisa dipakai membuka SPPA dan sebaliknya.

// deno-lint-ignore no-explicit-any
export async function issueSppaLink(db: any, orderId: string): Promise<{ url: string; expires_at: string }> {
  const { token, expiresAt } = await signPolicyLinkToken(linkSecret(), orderId, {
    ttlSec: SPPA_LINK_TTL_SEC,
    label: SPPA_LINK_LABEL,
  });
  return { url: sppaLinkUrl(await getAppUrl(db), token), expires_at: expiresAt };
}

export function checkSppaLink(token: string): Promise<PolicyLinkVerdict> {
  return verifyPolicyLinkToken(linkSecret(), token, Date.now(), SPPA_LINK_LABEL);
}

/** Secret untuk HMAC sidik perangkat persetujuan SPPA (bukan kunci itu sendiri). */
export function consentFingerprintSecret(): string {
  return linkSecret();
}
