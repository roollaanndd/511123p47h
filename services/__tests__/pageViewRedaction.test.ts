// pageViewRedaction.test.ts: token di alamat halaman tidak boleh ikut dicatat.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn().mockResolvedValue({ error: null });
vi.mock('../db', () => ({
  supabase: { from: vi.fn(() => ({ insert })) },
  callGateway: vi.fn(),
  callPublicGateway: vi.fn(),
}));

import { redactLocation, redactPath } from '../analytics';
import { recordPageView } from '../website';

const HMAC = 'eyJvIjoiMTIzIn0'.repeat(6);
const UUID = '3f2c1b7a-9d4e-4c8b-8a51-0e6f7d9c2b11';
const CASES: Array<[string, string]> = [
  [`/sppa/${HMAC}`, '/sppa/:token'],
  [`/polis/${HMAC}`, '/polis/:token'],
  [`/polis/${HMAC}/`, '/polis/:token/'],
  [`/review/${UUID}`, '/review/:token'],
  [`/review/${UUID.toUpperCase()}`, '/review/:token'],
  ['/q/ab12cd34ef56', '/q/:token'],
  ['/q/AB12CD34', '/q/:token'],
  [`/payment/INV-2026-000123`, '/payment/:token'],
  [`/insurerapp?token=${UUID}`, '/insurerapp'],
  ['/custapp#access_token=abc', '/custapp'],
  [`/apa-saja/${UUID}`, '/apa-saja/:token'],
  ['/sppa/pendek', '/sppa/:token'],
  // Halaman biasa tidak berubah, supaya statistik admin tetap berguna.
  ['/', '/'],
  ['/admin/komisi', '/admin/komisi'],
  ['/payment/success', '/payment/success'],
  ['/payment/failed', '/payment/failed'],
  ['/blog/asuransi-mobil-all-risk-atau-tlo', '/blog/asuransi-mobil-all-risk-atau-tlo'],
  ['/product/car', '/product/car'],
];

afterEach(() => insert.mockClear());

describe('redactPath', () => {
  it.each(CASES)('%s menjadi %s', (raw, clean) => {
    expect(redactPath(raw)).toBe(clean);
  });
});

describe('pengiriman', () => {
  it.each(CASES)('recordPageView(%s) hanya mengirim jalur bersih', async (raw, clean) => {
    await recordPageView(raw);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ page: clean }));
  });

  it('alamat penuh untuk analitik juga bersih', () => {
    expect(redactLocation(`https://myinsurepath.com/polis/${HMAC}?utm_source=wa&token=x#t=1`))
      .toBe('https://myinsurepath.com/polis/:token?utm_source=wa');
  });

  it('analitik Vercel dan GA memakai penyamaran yang sama', () => {
    const app = readFileSync(join(process.cwd(), 'App.tsx'), 'utf8');
    expect(app).toMatch(/injectVercelAnalytics\(\{[^}]*beforeSend/);
    expect(app).toContain('redactLocation(event.url)');
  });

  it('statistik admin dibaca lewat gateway, bukan langsung dari tabel', () => {
    const src = readFileSync(join(process.cwd(), 'services/website.ts'), 'utf8');
    expect(src).toContain("callGateway('admin_traffic_stats'");
    expect(src).not.toMatch(/from\('sp_page_views'\)\s*\.select/);
  });
});
