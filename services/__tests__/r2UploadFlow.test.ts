import { describe, it, expect, vi, beforeEach } from 'vitest';

const { gw } = vi.hoisted(() => ({ gw: vi.fn() }));
vi.mock('../db', () => ({ callGateway: gw, supabase: {} }));

import { uploadToR2, getR2DownloadUrl } from '../r2Upload';

const pdf = () => new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });

describe('uploadToR2', () => {
  beforeEach(() => { gw.mockReset(); vi.unstubAllGlobals(); });

  it('R2 belum dikonfigurasi → unavailable (pemanggil jatuh ke Supabase)', async () => {
    gw.mockResolvedValueOnce({ error: 'Penyimpanan objek belum dikonfigurasi' });
    const r = await uploadToR2({ purpose: 'order-document', entityId: 'o1', docType: 'STNK', file: pdf() });
    expect(r).toEqual({ ok: false, unavailable: true });
  });

  it('alur sukses: presign → PUT → confirm', async () => {
    gw.mockResolvedValueOnce({ data: { key: 'policy_order/o1/STNK/k.pdf', upload_url: 'https://r2.example/put' } })
      .mockResolvedValueOnce({ data: { registered: true } });
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', f);
    const r = await uploadToR2({ purpose: 'order-document', entityId: 'o1', docType: 'STNK', file: pdf() });
    expect(r).toMatchObject({ ok: true, ref: 'r2:policy_order/o1/STNK/k.pdf' });
    expect(f.mock.calls[0][1].method).toBe('PUT');
    expect(gw.mock.calls[1][0]).toBe('r2_confirm_upload');
  });

  it('PUT ditolak → gagal tanpa konfirmasi', async () => {
    gw.mockResolvedValueOnce({ data: { key: 'k', upload_url: 'https://r2.example/put' } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    const r = await uploadToR2({ purpose: 'order-document', entityId: 'o1', docType: 'STNK', file: pdf() });
    expect(r).toMatchObject({ ok: false, unavailable: false });
    expect(gw).toHaveBeenCalledTimes(1);
  });

  it('getR2DownloadUrl mengambil signed_url', async () => {
    gw.mockResolvedValueOnce({ data: { signed_url: 'https://r2.example/get' } });
    expect(await getR2DownloadUrl('r2:agent/a/KTP/x.jpg')).toBe('https://r2.example/get');
    expect(gw).toHaveBeenCalledWith('r2_download_url', { key: 'agent/a/KTP/x.jpg' });
  });
});
