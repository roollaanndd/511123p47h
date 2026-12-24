import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { Language } from '../../types';
import {
  normalizeE164Phone,
  verifyWacrmKey,
  listWacrmContacts,
  sendWacrmMessage,
} from '../wacrmService';
import { supabase } from '../db';
import B2BWaCrm from '../../components/b2b/B2BWaCrm';
import { B2BToastProvider } from '../../components/b2b/dashboard/ui';

const ROOT = path.resolve(__dirname, '..', '..');
const readRepo = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('SurePath B2B ↔ ArnasDon/wacrm integration & security', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('enforces server-side JWT auth, RBAC, rate limit, SSRF & path allowlist in wacrm-proxy', () => {
    const proxySrc = readRepo('supabase/functions/wacrm-proxy/index.ts');
    const configToml = readRepo('supabase/config.toml');

    expect(configToml).toMatch(/\[functions\.wacrm-proxy\]\s+verify_jwt = true/);
    expect(proxySrc).toContain('authClient.auth.getUser()');
    // v2.30.1: kotak masuk WA bersama tidak boleh dibuka klien korporat
    // atau staf asuransi yang ditautkan.
    const allowed = proxySrc.match(/const ALLOWED_ROLES = new Set\(\[([^\]]+)\]\)/)?.[1] ?? '';
    expect(allowed).not.toContain("'B2B_CLIENT'");
    expect(allowed).not.toContain("'INSURANCE_ADMIN'");
    expect(allowed).toContain("'MASTER_ADMIN'");
    expect(proxySrc).toContain('insurerIdFromAppMetadata(userData.user.app_metadata)');
    expect(proxySrc).not.toContain("'CUSTOMER'");
    expect(proxySrc).not.toContain("'AGENT'");
    expect(proxySrc).toContain("checkRateLimit(db, userData.user.id, 'wacrm_proxy'");
    expect(proxySrc).toContain('isSafeHttpsBaseUrl');
    expect(proxySrc).toContain('validateAndNormalizePath');
    expect(proxySrc).toContain('corsHeaders(origin)');
    expect(proxySrc).not.toContain('VITE_WACRM_API_KEY');
  });

  it('normalizes Indonesian & international phone numbers cleanly to E.164', () => {
    expect(normalizeE164Phone('0812-3456-7890')).toBe('+6281234567890');
    expect(normalizeE164Phone('6281234567890')).toBe('+6281234567890');
    expect(normalizeE164Phone('+62 (812) 345-678')).toBe('+62812345678');
    expect(normalizeE164Phone('')).toBe('');
  });

  it('routes authenticated wacrmService calls to wacrm-proxy with Bearer JWT', async () => {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'jwt-b2b-test' } as never },
      error: null,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          configured: true,
          data: {
            account: { id: 'acc-1', name: 'SurePath B2B Desk' },
            key: { id: 'key-1', scopes: ['contacts:read', 'messages:send'] },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const status = await verifyWacrmKey();
    expect(status.ok).toBe(true);
    expect(status.account?.name).toBe('SurePath B2B Desk');
    expect(status.scopes).toEqual(['contacts:read', 'messages:send']);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain('/functions/v1/wacrm-proxy');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer jwt-b2b-test');
    expect(JSON.parse(String(init?.body))).toEqual({ path: '/me', method: 'GET' });
  });

  it('normalizes phone number before forwarding sendWacrmMessage through wacrm-proxy', async () => {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'jwt-b2b-test' } as never },
      error: null,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          configured: true,
          data: {
            message_id: 'm-1',
            whatsapp_message_id: 'wamid.123',
            conversation_id: 'c-1',
            contact_id: 'ct-1',
            contact_created: false,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await sendWacrmMessage({ to: '0812-8888-9999', text: 'Halo Pak Budi' });
    expect(res.error).toBeUndefined();
    expect(res.result?.whatsapp_message_id).toBe('wamid.123');
    const sentPayload = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(sentPayload).toEqual({
      path: '/messages',
      method: 'POST',
      body: { to: '+6281288889999', type: 'text', text: 'Halo Pak Budi' },
    });
  });

  it('renders graceful setup readiness checklist in B2BWaCrm when wacrm secrets are not yet configured', async () => {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'jwt-b2b-test' } as never },
      error: null,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          configured: false,
          error: 'WA CRM belum dikonfigurasi di Supabase Secrets (WACRM_BASE_URL & WACRM_API_KEY).',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <B2BToastProvider>
        <B2BWaCrm
          client={{ id: 'c1', name: 'Budi', company_name: 'PT Armada Jaya', phone: '08123456789' }}
          submissions={[]}
          lang={Language.ID}
        />
      </B2BToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Perlu Konfigurasi/i)).toBeTruthy();
    });
    expect(screen.getByText(/Hubungkan Server wacrm Self-Hosted Anda/i)).toBeTruthy();
    expect(screen.getByText(/WACRM_BASE_URL=/)).toBeTruthy();
  });

  it('renders live Connected state, Shared Inbox thread, and Contacts tab when wacrm-proxy succeeds', async () => {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'jwt-b2b-test' } as never },
      error: null,
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as { path?: string };
      if (payload.path === '/me') {
        return new Response(
          JSON.stringify({
            configured: true,
            data: {
              account: { id: 'acc-1', name: 'SurePath Fleet Desk' },
              key: { id: 'k-1', scopes: ['contacts:read', 'messages:send', 'conversations:read'] },
            },
          }),
          { status: 200 },
        );
      }
      if (payload.path?.startsWith('/conversations/conv-1/messages')) {
        return new Response(
          JSON.stringify({
            configured: true,
            data: [
              {
                id: 'msg-1',
                direction: 'inbound',
                content_text: 'Halo SurePath, mohon penawaran perpanjangan 12 unit armada.',
                created_at: '2026-12-06T09:00:00Z',
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (payload.path?.startsWith('/conversations')) {
        return new Response(
          JSON.stringify({
            configured: true,
            data: [
              {
                id: 'conv-1',
                contact_id: 'ct-1',
                status: 'open',
                last_message_text: 'Halo SurePath, mohon penawaran perpanjangan 12 unit armada.',
                unread_count: 1,
                created_at: '2026-12-06T09:00:00Z',
                contact: { id: 'ct-1', name: 'Andi Fleet', phone: '+6281122334455', company: 'PT Logistik Nusantara', created_at: '', updated_at: '' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (payload.path?.startsWith('/contacts')) {
        return new Response(
          JSON.stringify({
            configured: true,
            data: [
              {
                id: 'ct-1',
                name: 'Andi Fleet',
                phone: '+6281122334455',
                company: 'PT Logistik Nusantara',
                tags: [{ id: 't-1', name: 'SurePath-B2B', color: '#10b981' }],
                created_at: '',
                updated_at: '',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ configured: true, data: [] }), { status: 200 });
    });

    // Also verify listWacrmContacts helper directly
    const contactRes = await listWacrmContacts();
    expect(contactRes.contacts).toHaveLength(1);
    expect(contactRes.contacts[0].phone).toBe('+6281122334455');

    render(
      <B2BToastProvider>
        <B2BWaCrm
          client={{ id: 'c1', name: 'Budi', company_name: 'PT Armada Jaya', phone: '08123456789' }}
          submissions={[]}
          lang={Language.ID}
        />
      </B2BToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Terhubung · SurePath Fleet Desk/i)).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getAllByText(/Andi Fleet/i).length).toBeGreaterThan(0);
    });

    // Switch to Contacts tab and verify synced contact is shown
    fireEvent.click(screen.getByRole('tab', { name: /Kontak/i }));
    await waitFor(() => {
      expect(screen.getByText('PT Logistik Nusantara')).toBeTruthy();
    });
  });

  it('upgrades send-whatsapp to dual-transport (wacrm primary + Fonnte fallback) with rule gate and wires lifecycle triggers', () => {
    const sendWaSrc = readRepo('supabase/functions/send-whatsapp/index.ts');
    const ordersSrc = readRepo('supabase/functions/data-gateway/actions/orders.ts');
    const agentsSrc = readRepo('supabase/functions/data-gateway/actions/agents.ts');
    const walletSrc = readRepo('supabase/functions/data-gateway/actions/wallet.ts');
    const adminSrc = readRepo('supabase/functions/data-gateway/actions/admin.ts');

    expect(sendWaSrc).toContain('timingSafeEqualStr(token, SUPABASE_SERVICE_KEY)');
    expect(sendWaSrc).toContain("Deno.env.get('WACRM_BASE_URL')");
    expect(sendWaSrc).toContain("Deno.env.get('WACRM_API_KEY')");
    expect(sendWaSrc).toContain('wacrm_automation_rules');
    expect(sendWaSrc).toContain("api.fonnte.com/send");
    expect(sendWaSrc).toContain('corsHeaders(req.headers.get(\'origin\'))');

    expect(ordersSrc).toContain("event_type: 'POLICY_ISSUED'");
    expect(agentsSrc).toContain("event_type: 'AGENT_VERIFIED'");
    expect(walletSrc).toContain("event_type: 'WITHDRAWAL_APPROVED'");
    expect(adminSrc).toContain("case 'admin_list_wa_logs':");
  });
});
