import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn(() => Promise.resolve({ error: null }));
vi.mock('../db', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../db');
  return { ...actual, supabase: { from: vi.fn(() => ({ insert })) } };
});

import { redactPath } from '../analytics';
import { recordPageView } from '../website';

const UUID = '3f2b8c1a-5d4e-4f6a-9b7c-1a2b3c4d5e6f';

describe('statistik kunjungan hanya menyimpan bentuk halaman', () => {
  beforeEach(() => insert.mockClear());

  it.each([
    [`/review/${UUID}`, '/review/:id'],
    ['/polis/NGEyYjNjNGQ1ZTZm-kunci_panjang', '/polis/:id'],
    ['/sppa/NGEyYjNjNGQ1ZTZm-kunci_panjang/', '/sppa/:id'],
    ['/q/QT7K2M9X', '/q/:id'],
    [`/adminapps/orders/${UUID}`, '/adminapps/orders/:id'],
  ])('%s disimpan sebagai %s', async (dari, jadi) => {
    expect(redactPath(dari)).toBe(jadi);
    await recordPageView(dari);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ page: jadi }));
  });

  it('halaman biasa dan artikel tetap terbaca di statistik', () => {
    for (const p of ['/', '/tentang', '/product/health', '/insurerapp/orders', '/blog/cara-klaim-asuransi-mobil-tanpa-ribet']) {
      expect(redactPath(p)).toBe(p);
    }
  });

  it('isi setelah tanda tanya dan pagar tidak ikut disimpan', async () => {
    await recordPageView('/insurerapp?token=rahasia#kode');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ page: '/insurerapp' }));
  });
});
