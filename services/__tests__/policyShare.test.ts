// Berbagi e-polis via WhatsApp / tautan (v2.35.0).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { callPublicGateway } = vi.hoisted(() => ({ callPublicGateway: vi.fn() }));
vi.mock('../db', () => ({ supabase: {}, callGateway: vi.fn(), callPublicGateway }));

import { buildPolicyShareMessage, buildPolicyWhatsAppUrl, getPublicPolicy, looksLikePolicyToken } from '../policyShare';

const TOKEN = 'A'.repeat(64) + 'b'.repeat(43);

describe('WhatsApp share', () => {
  it('normalizes Indonesian numbers to 62…', () => {
    expect(buildPolicyWhatsAppUrl('0812-3456-7890', 'hi')).toBe('https://wa.me/6281234567890?text=hi');
    expect(buildPolicyWhatsAppUrl('+62 812 3456 7890', 'hi')).toBe('https://wa.me/6281234567890?text=hi');
    expect(buildPolicyWhatsAppUrl('812345678', 'hi')).toBe('https://wa.me/62812345678?text=hi');
    expect(buildPolicyWhatsAppUrl('123', 'hi')).toBeNull();
    expect(buildPolicyWhatsAppUrl(null, 'hi')).toBeNull();
  });

  it('message carries order, policy number and the link', () => {
    const msg = buildPolicyShareMessage({ clientName: 'Budi', orderNumber: 'SP-001', policyNumber: 'POL-9', url: 'https://myinsurepath.com/polis/x' });
    expect(msg).toContain('Halo Budi');
    expect(msg).toContain('SP-001');
    expect(msg).toContain('POL-9');
    expect(msg).toContain('https://myinsurepath.com/polis/x');
    expect(buildPolicyShareMessage({ orderNumber: 'SP-1', url: 'u' })).toContain('Halo Bapak/Ibu');
  });
});

describe('getPublicPolicy', () => {
  beforeEach(() => callPublicGateway.mockReset());

  it('skips the network for an obviously bad token', async () => {
    expect(looksLikePolicyToken('short')).toBe(false);
    expect(looksLikePolicyToken('a.b'.repeat(30))).toBe(false);
    expect(await getPublicPolicy('short')).toMatchObject({ ok: false, reason: 'INVALID' });
    expect(callPublicGateway).not.toHaveBeenCalled();
  });

  it('maps server answers', async () => {
    callPublicGateway.mockResolvedValueOnce({ data: { order_number: 'SP-1' } });
    expect(await getPublicPolicy(TOKEN)).toMatchObject({ ok: true, policy: { order_number: 'SP-1' } });
    expect(callPublicGateway).toHaveBeenCalledWith('get_public_policy', { token: TOKEN });
    callPublicGateway.mockResolvedValueOnce({ error: 'x', code: 'EXPIRED' });
    expect(await getPublicPolicy(TOKEN)).toMatchObject({ ok: false, reason: 'EXPIRED' });
    callPublicGateway.mockResolvedValueOnce({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' });
    expect(await getPublicPolicy(TOKEN)).toMatchObject({ ok: false, reason: 'RATE_LIMITED' });
    callPublicGateway.mockResolvedValueOnce({ error: 'Failed to fetch' });
    expect(await getPublicPolicy(TOKEN)).toMatchObject({ ok: false, reason: 'NETWORK' });
  });
});
