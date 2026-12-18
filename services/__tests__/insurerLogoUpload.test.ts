// v2.34.1: unggah logo di portal Insurer selalu gagal 401 karena dua aksi
// profil tidak ada di PUBLIC_ACTIONS gateway, padahal portal Insurer tidak
// membawa JWT (token insurer dikirim di params).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const uploadToSignedUrl = vi.fn();
const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/insurer-logos/${path}` } }));

vi.mock('../db', () => ({
  supabase: { storage: { from: vi.fn(() => ({ uploadToSignedUrl, getPublicUrl })) } },
}));

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

function publicActions(): Set<string> {
  const src = read('supabase/functions/data-gateway/index.ts');
  const m = src.match(/const PUBLIC_ACTIONS = new Set\(\[([\s\S]*?)\]\);/);
  if (!m) throw new Error('PUBLIC_ACTIONS tidak ditemukan');
  return new Set([...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]));
}

describe('gateway: semua aksi portal Insurer bisa dipanggil tanpa JWT', () => {
  it('setiap callGatewayToken di insurerService terdaftar di PUBLIC_ACTIONS', () => {
    const svc = read('services/insurerService.ts');
    const actions = [...svc.matchAll(/callGatewayToken(?:<[^(]*?>)?\(\s*'([a-z0-9_]+)'/g)].map((x) => x[1]);
    expect(actions).toContain('insurer_logo_request_upload_url');
    expect(actions).toContain('insurer_update_profile');
    const pub = publicActions();
    const missing = [...new Set(actions)].filter((a) => !pub.has(a));
    expect(missing).toEqual([]);
  });

  it('aksi logo menolak SVG dan logo_url wajib di penyimpanan SurePath sendiri', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(src).toMatch(/\.match\(\/\\\.\(png\|jpe\?g\|webp\)\$\/\)/);
    expect(src).toContain("/storage/v1/object/public/insurer-logos/");
    expect(src).toContain('parsedUrl.host !== storageHost');
  });
});

describe('uploadInsurerProfileLogo (klien)', () => {
  const calls: Array<{ action: string; params: Record<string, unknown> }> = [];

  beforeEach(() => {
    calls.length = 0;
    uploadToSignedUrl.mockReset().mockResolvedValue({ error: null });
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push(body);
      if (body.action === 'insurer_logo_request_upload_url') {
        return new Response(JSON.stringify({ data: { path: 'oona/logo-1.png', token: 'signed-tok' } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: {
        id: 'ins-1',
        logo_url: 'https://x.supabase.co/storage/v1/object/public/insurer-logos/oona/verified-logo-01234567-89ab-cdef-0123-456789abcdef.png?v=1760000000000',
      } }), { status: 200 });
    }));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('minta signed URL, unggah, lalu simpan URL publik ke profil', async () => {
    const { uploadInsurerProfileLogo } = await import('../insurerService');
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' });
    const url = await uploadInsurerProfileLogo('ins-token', file);
    expect(calls.map((c) => c.action)).toEqual(['insurer_logo_request_upload_url', 'insurer_update_profile']);
    expect(uploadToSignedUrl).toHaveBeenCalledWith('oona/logo-1.png', 'signed-tok', file, expect.objectContaining({ contentType: 'image/png' }));
    expect(url).toMatch(/^https:\/\/x\.supabase\.co\/storage\/v1\/object\/public\/insurer-logos\/oona\/verified-logo-[0-9a-f-]+\.png\?v=\d+$/);
    expect(calls[1].params).toMatchObject({ token: 'ins-token', logo_url: 'staging:oona/logo-1.png' });
  });

  it('SVG ditolak sebelum menyentuh jaringan', async () => {
    const { uploadInsurerProfileLogo } = await import('../insurerService');
    const file = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    await expect(uploadInsurerProfileLogo('ins-token', file)).rejects.toThrow(/PNG, JPG, atau WebP/);
    expect(calls).toHaveLength(0);
  });

  it('file besar yang tidak bisa diperkecil ditolak dengan pesan batas ukuran', async () => {
    const { uploadInsurerProfileLogo } = await import('../insurerService');
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 10)], 'foto.jpg', { type: 'image/jpeg' });
    await expect(uploadInsurerProfileLogo('ins-token', big)).rejects.toThrow(/maksimal 2 MB/);
    expect(calls).toHaveLength(0);
  });
});
