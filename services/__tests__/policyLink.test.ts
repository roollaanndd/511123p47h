// @vitest-environment node
// Tautan khusus e-polis (v2.35.0): token HMAC stateless, 30 hari.
import { describe, it, expect } from 'vitest';
import {
  signPolicyLinkToken,
  verifyPolicyLinkToken,
  policyLinkUrl,
  resolveAppUrl,
  policyObjectPath,
  maskName,
  POLICY_LINK_TTL_SEC,
} from '../../supabase/functions/_shared/policyLink';

const SECRET = 'test-service-role-key';
const ORDER = '3f1c2a9e-8b7d-4c6e-9a1b-2c3d4e5f6a7b';
const NOW = Date.UTC(2026, 11, 16, 8, 0, 0);

describe('policy link token', () => {
  it('round-trips and expires after 30 days', async () => {
    const { token, expiresAt } = await signPolicyLinkToken(SECRET, ORDER, { nowMs: NOW });
    expect(Date.parse(expiresAt) - NOW).toBe(POLICY_LINK_TTL_SEC * 1000);
    expect(await verifyPolicyLinkToken(SECRET, token, NOW + 1000)).toEqual({ ok: true, orderId: ORDER, expiresAt });
    expect(await verifyPolicyLinkToken(SECRET, token, NOW + POLICY_LINK_TTL_SEC * 1000)).toEqual({ ok: false, reason: 'EXPIRED' });
  });

  it('is one URL-safe path segment that GA4 redaction already hides', async () => {
    const { token } = await signPolicyLinkToken(SECRET, ORDER, { nowMs: NOW });
    expect(token).toMatch(/^[A-Za-z0-9_-]{60,300}$/);
    // Same pattern as index.html spRedact and services/analytics.ts.
    expect(/^(?:[A-Za-z0-9_-]{20,})$/i.test(token)).toBe(true);
  });

  it('rejects a token signed with another secret', async () => {
    const { token } = await signPolicyLinkToken('other-secret', ORDER, { nowMs: NOW });
    expect(await verifyPolicyLinkToken(SECRET, token, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('rejects a payload swapped to another order', async () => {
    const a = await signPolicyLinkToken(SECRET, ORDER, { nowMs: NOW });
    const b = await signPolicyLinkToken(SECRET, '00000000-0000-4000-8000-000000000000', { nowMs: NOW });
    const forged = b.token.slice(0, -43) + a.token.slice(-43);
    expect(await verifyPolicyLinkToken(SECRET, forged, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('rejects a flipped character and garbage', async () => {
    const { token } = await signPolicyLinkToken(SECRET, ORDER, { nowMs: NOW });
    const flipped = token.slice(0, 5) + (token[5] === 'A' ? 'B' : 'A') + token.slice(6);
    expect((await verifyPolicyLinkToken(SECRET, flipped, NOW)).ok).toBe(false);
    expect(await verifyPolicyLinkToken(SECRET, '', NOW)).toEqual({ ok: false, reason: 'MALFORMED' });
    expect(await verifyPolicyLinkToken(SECRET, 'abc.def', NOW)).toEqual({ ok: false, reason: 'MALFORMED' });
    expect(await verifyPolicyLinkToken(SECRET, 'x'.repeat(301), NOW)).toEqual({ ok: false, reason: 'MALFORMED' });
  });

  it('refuses to sign a non-UUID order id or an empty secret', async () => {
    await expect(signPolicyLinkToken(SECRET, 'ORD-1')).rejects.toThrow();
    await expect(signPolicyLinkToken('', ORDER)).rejects.toThrow();
  });
});

describe('policy link helpers', () => {
  it('builds the /polis URL on an https origin only', () => {
    expect(policyLinkUrl('https://myinsurepath.com/', 'tok')).toBe('https://myinsurepath.com/polis/tok');
    expect(resolveAppUrl('http://evil.test')).toBe('https://myinsurepath.com');
    expect(resolveAppUrl('javascript:alert(1)')).toBe('https://myinsurepath.com');
    expect(resolveAppUrl(null)).toBe('https://myinsurepath.com');
  });

  it('extracts the object path only inside the order folder', () => {
    const base = 'https://x.supabase.co/storage/v1/object/public/policy-documents/';
    expect(policyObjectPath(`${base}SP-001/policy-1.pdf`, 'SP-001')).toBe('SP-001/policy-1.pdf');
    expect(policyObjectPath(`${base}SP-002/policy-1.pdf`, 'SP-001')).toBeNull();
    expect(policyObjectPath(`${base}SP-001/..%2FSP-002/p.pdf`, 'SP-001')).toBeNull();
    expect(policyObjectPath(null, 'SP-001')).toBeNull();
    expect(policyObjectPath('https://x.test/other-bucket/SP-001/p.pdf', 'SP-001')).toBeNull();
  });

  it('masks every word but the first', () => {
    expect(maskName('Budi Santoso')).toBe('Budi S*****o');
    expect(maskName('Siti Nur Aisyah')).toBe('Siti N*r A****h');
    expect(maskName('  ')).toBe('-');
    expect(maskName('Al Bo')).toBe('Al Bo');
  });
});
