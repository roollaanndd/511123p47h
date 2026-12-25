// E-polis terbit (v2.28.3): unduhan e-polis lewat gateway (cek kedua id akun)
// dan notifikasi "Polis Diterbitkan" membawa tautan ke order-nya.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const callGateway = vi.fn();
const createSignedUrl = vi.fn();

vi.mock('../db', () => ({
  callGateway: (...args: unknown[]) => callGateway(...args),
  supabase: { storage: { from: vi.fn(() => ({ createSignedUrl })) } },
}));
vi.mock('../r2Upload', () => ({
  uploadToR2: vi.fn(), getR2DownloadUrl: vi.fn(), isR2Ref: () => false, r2Accepts: () => false,
}));

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
const PUBLIC_URL = 'https://x.supabase.co/storage/v1/object/public/policy-documents/SP-001/policy-1.pdf';
const PRIVATE_URL = 'https://x.supabase.co/storage/v1/object/policy-documents/SP-001/policy-1.pdf';

describe('resolveDocumentUrl for e-policies', () => {
  beforeEach(() => {
    callGateway.mockReset();
    createSignedUrl.mockReset().mockResolvedValue({ data: { signedUrl: 'https://direct-signed' }, error: null });
  });

  it.each([PUBLIC_URL, PRIVATE_URL])('signs through the gateway first (%s)', async (url) => {
    callGateway.mockResolvedValue({ data: { signed_url: 'https://gw-signed' } });
    const { resolveDocumentUrl } = await import('../storage');
    await expect(resolveDocumentUrl(url)).resolves.toBe('https://gw-signed');
    expect(callGateway).toHaveBeenCalledWith('documents_signed_url', {
      bucket: 'policy-documents', path: 'SP-001/policy-1.pdf', expires_in: 300,
    });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('falls back to direct signing when the gateway refuses, never to the raw URL', async () => {
    callGateway.mockResolvedValue({ error: 'forbidden' });
    const { resolveDocumentUrl } = await import('../storage');
    await expect(resolveDocumentUrl(PUBLIC_URL)).resolves.toBe('https://direct-signed');
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'denied' } });
    await expect(resolveDocumentUrl(PUBLIC_URL)).resolves.toBeNull();
  });

  it('leaves other buckets on their existing path', async () => {
    const { resolveDocumentUrl } = await import('../storage');
    await resolveDocumentUrl('https://x.supabase.co/storage/v1/object/agent-docs/u1/ktp.jpg');
    expect(callGateway).not.toHaveBeenCalled();
    expect(createSignedUrl).toHaveBeenCalled();
  });
});

describe('policy-issued notifications link to the order', () => {
  it('insurer upload gives the agent and the customer their own portal link', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(src).toContain('`policy:order:${orderId}`');
    expect(src).toContain('`history:order:${orderId}`');
  });

  it('admin issue and admin status changes open the order in the agent portal', () => {
    // v2.91.0: penerbitan dari Meja kerja dan layar lama memakai satu fungsi.
    expect(read('services/adminBerkas.ts')).toContain("link: `policy:order:${o.id}`");
    expect(read('components/admin/PolicyOrdersAdmin.tsx')).toContain('terbitkanOrder(order, file');
    expect(read('supabase/functions/data-gateway/actions/orders.ts')).toContain('link: `policy:order:${cur.id}`');
  });

  it('both portals understand the order deep links', () => {
    expect(read('components/agent/AgentPortal.tsx')).toContain("rawTarget.startsWith('policy:order:')");
    expect(read('components/agent/AgentOrderStatus.tsx')).toContain('focusOrderId');
    expect(read('components/customer/CustomerPortal.tsx')).toContain("page.startsWith('history:order:')");
  });

  it('the gateway lets order owners sign policy-documents by either account id', () => {
    const src = read('supabase/functions/data-gateway/actions/documents.ts');
    expect(src).toMatch(/SIGNABLE_BUCKETS = new Set\(\[[^\]]*'policy-documents'/);
    expect(src).toContain("bucket === 'policy-documents'");
  });
});
