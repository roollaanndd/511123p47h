// Audit portal Insurer (v2.28.2): unggah e-polis lewat signed URL, dokumen
// order bisa dibuka insurer, dan portal tidak bergantung pada Realtime.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const uploadToSignedUrl = vi.fn();
const upload = vi.fn();
const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/policy-documents/${path}` } }));

vi.mock('../db', () => ({
  supabase: {
    storage: { from: vi.fn(() => ({ uploadToSignedUrl, upload, getPublicUrl })) },
  },
}));

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('uploadInsurerPolicy (client)', () => {
  const calls: Array<{ action: string; params: Record<string, unknown> }> = [];

  beforeEach(() => {
    calls.length = 0;
    uploadToSignedUrl.mockReset().mockResolvedValue({ error: null });
    upload.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push(body);
      if (body.action === 'insurer_policy_request_upload_url') {
        return new Response(JSON.stringify({ data: { path: 'SP-001/policy-1.pdf', token: 'signed-tok' } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
    }));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('asks the gateway for a signed URL, uploads to it, then finalises with the object URL', async () => {
    const { uploadInsurerPolicy } = await import('../insurerService');
    const file = new File(['%PDF-1.4'], 'polis.pdf', { type: 'application/pdf' });
    await uploadInsurerPolicy('ins-token', 'order-1', file, 'POL-9');

    expect(calls.map(c => c.action)).toEqual(['insurer_policy_request_upload_url', 'insurer_upload_policy']);
    expect(calls[0].params).toMatchObject({ token: 'ins-token', order_id: 'order-1', file_name: 'polis.pdf' });
    expect(upload).not.toHaveBeenCalled();
    expect(uploadToSignedUrl).toHaveBeenCalledWith('SP-001/policy-1.pdf', 'signed-tok', file, { contentType: 'application/pdf' });
    expect(calls[1].params).toMatchObject({
      order_id: 'order-1',
      policy_number: 'POL-9',
      policy_document_url: 'https://x.supabase.co/storage/v1/object/public/policy-documents/SP-001/policy-1.pdf',
    });
  });

  it('stops before finalising when the storage upload fails', async () => {
    uploadToSignedUrl.mockResolvedValue({ error: { message: 'boom' } });
    const { uploadInsurerPolicy } = await import('../insurerService');
    const file = new File(['%PDF-1.4'], 'polis.pdf', { type: 'application/pdf' });
    await expect(uploadInsurerPolicy('t', 'o', file, 'P')).rejects.toThrow('Upload gagal: boom');
    expect(calls.map(c => c.action)).toEqual(['insurer_policy_request_upload_url']);
  });
});

describe('gateway contract (v2.28.2)', () => {
  const gw = read('supabase/functions/data-gateway/index.ts');
  const src = read('supabase/functions/data-gateway/actions/insurers.ts');

  it('exposes the token-authed insurer actions the portal calls', () => {
    const list = gw.match(/const PUBLIC_ACTIONS = new Set\(\[([^\]]+)\]\)/)![1];
    expect(list).toContain("'insurer_policy_request_upload_url'");
    expect(list).toContain("'insurer_list_order_documents'");
  });

  it('issues a signed upload URL only for this insurer’s approved order, in its order-number folder', () => {
    const slice = src.slice(src.indexOf("case 'insurer_policy_request_upload_url'"), src.indexOf("case 'insurer_upload_policy'"));
    expect(slice).toContain('findInsurerAuthToken(db, token)');
    expect(slice).toContain(".eq('insurer_id', authToken.insurer_id)");
    expect(slice).toContain("order.status !== 'APPROVED' && order.status !== 'ISSUED'");
    expect(slice).toContain('`${order.order_number}/policy-${crypto.randomUUID()}.${ext}`');
    expect(slice).toContain("createSignedUploadUrl(path)");
  });

  it('rejects a policy URL outside the order’s own folder', () => {
    const slice = src.slice(src.indexOf("case 'insurer_upload_policy'"));
    expect(slice).toContain('objectPath.startsWith(`${order.order_number}/`)');
  });

  it('signs the issued e-policy for the insurer document list', () => {
    const slice = src.slice(src.indexOf("case 'insurer_list_order_documents'"), src.indexOf("case 'insurer_policy_request_upload_url'"));
    expect(slice).toContain('policy_signed_url');
    expect(slice).toContain('policyPath.startsWith(`${order.order_number}/`)');
  });
});

describe('Insurer record document states', () => {
  const isi = read('components/insurer/meja/IsiAsuransi.tsx');
  const panel = read('components/insurer/meja/PanelAsuransi.tsx');

  it('separates a load failure from an empty list and offers a retry', () => {
    expect(isi).toContain('Dokumen belum bisa dimuat.');
    expect(isi).toContain('onClick={ulang}');
  });

  it('opens the e-policy through the gateway-signed URL, not the raw private-bucket URL', () => {
    for (const src of [isi, panel]) expect(src).not.toMatch(/safeExternalUrl\([^)]*policy_document_url/);
    expect(isi + panel).toContain('policySignedUrl');
  });
});
