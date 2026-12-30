// Kirim ulang order dari Apps Mitra: berkas dulu, baru ordernya, dan pesan yang
// bisa dibaca saat gagal.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ callGateway: vi.fn(), upload: vi.fn(), verify: vi.fn() }));
vi.mock('../db', () => ({ supabase: {}, callGateway: api.callGateway }));
vi.mock('../storage', () => ({ uploadOrderDocumentObject: api.upload, orderDocCanonicalUrl: (p: string) => `https://s/${p}` }));
vi.mock('../geminiService', () => ({ compressImageBase64: vi.fn(async (x: string) => x) }));
vi.mock('../surveyPhotoMeta', () => ({ prepareSurveyPhoto: vi.fn(async () => ({ dataUrl: 'data:image/jpeg;base64,/9j/', meta: { name: 'a.jpg' } })) }));
vi.mock('../surveyPhotoVerification', () => ({ requestSurveyPhotoVerification: api.verify }));
vi.mock('../surveyReportPdf', () => ({ buildSurveyAuditReportPdf: vi.fn() }));

import { attachFixFiles, fixFileLabel, fixFileProblem, resubmitOrder } from '../orderFix';

const foto = () => new File([new Uint8Array([1])], 'a.jpg', { type: 'image/jpeg' });
const pdf = () => new File([new Uint8Array([1])], 'a.pdf', { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
  api.upload.mockImplementation(async (_b: Blob, no: string, nama: string) => ({ path: `${no}/${nama}`, size: 1, mime: 'image/jpeg' }));
  api.callGateway.mockResolvedValue({ data: {} });
});

describe('attachFixFiles', () => {
  it('mendaftarkan foto per sudut dan dokumen dengan jenisnya, lalu meminta penilaian ulang', async () => {
    const r = await attachFixFiles('ORD-1', { 'photo:front': foto(), 'doc:STNK': pdf(), 'doc:BSTK': pdf() });
    expect(r).toEqual({ done: ['photo:front', 'doc:STNK', 'doc:BSTK'], failed: [] });
    const [action, params] = api.callGateway.mock.calls[0];
    expect(action).toBe('orders_attach_documents');
    expect(params.order_number).toBe('ORD-1');
    expect(params.docs.map((d: { doc_type: string; meta: Record<string, unknown> }) => [d.doc_type, d.meta.slot, d.meta.kind])).toEqual([
      ['SURVEY_PHOTO', 'front', undefined], ['STNK', null, undefined], ['OTHER', null, 'BSTK'],
    ]);
    expect(api.verify).toHaveBeenCalledWith('ORD-1');
  });

  it('yang gagal diunggah kembali sebagai gagal, sisanya tetap terdaftar', async () => {
    api.upload.mockResolvedValueOnce(null);
    expect(await attachFixFiles('ORD-1', { 'photo:front': foto(), 'doc:KTP': pdf() })).toEqual({ done: ['doc:KTP'], failed: ['photo:front'] });
    expect(api.verify).not.toHaveBeenCalled();
  });

  it('bila pendaftarannya ditolak server, tidak ada berkas yang dianggap terkirim', async () => {
    api.callGateway.mockResolvedValue({ error: 'x' });
    expect(await attachFixFiles('ORD-1', { 'doc:KTP': pdf() })).toEqual({ done: [], failed: ['doc:KTP'] });
  });
});

describe('fixFileProblem', () => {
  it('menolak yang tidak bisa dipakai sebelum diunggah', () => {
    expect(fixFileProblem('photo:front', { type: 'image/jpeg', size: 10 })).toBeNull();
    expect(fixFileProblem('photo:front', { type: 'application/pdf', size: 10 })).toMatch(/bukan PDF/);
    expect(fixFileProblem('doc:STNK', { type: 'application/pdf', size: 10 })).toBeNull();
    expect(fixFileProblem('doc:STNK', { type: 'application/pdf', size: 5 * 1024 * 1024 })).toMatch(/4 MB/);
    expect(fixFileProblem('doc:STNK', { type: 'text/plain', size: 10 })).toMatch(/foto atau PDF/);
    expect(fixFileLabel('photo:chassis')).toBe('Foto nomor rangka');
    expect(fixFileLabel('doc:PRIOR_POLICY')).toBe('Polis sebelumnya');
  });
});

describe('resubmitOrder', () => {
  it('mengirim perubahan dan catatan, lalu memberi tahu bila SPPA perlu disetujui lagi', async () => {
    api.callGateway.mockResolvedValue({ data: { order: { id: 'o1' }, sppa_needed: true } });
    expect(await resubmitOrder('o1', { chassis: 'ABC12' }, 'sudah')).toEqual({ ok: true, order: { id: 'o1' }, sppaNeeded: true });
    expect(api.callGateway).toHaveBeenCalledWith('resubmit_order', { order_id: 'o1', changes: { chassis: 'ABC12' }, note: 'sudah' });
  });

  it('pesan server yang jelas diteruskan, pesan teknis tidak', async () => {
    const pesan = async (res: Record<string, unknown>) => { api.callGateway.mockResolvedValue(res); const r = await resubmitOrder('o1', {}, ''); return r.ok ? '' : r.error; };
    expect(await pesan({ error: 'NIK harus 16 digit sesuai KTP.', code: 'INVALID_CHANGES', fields: { nik: 'x' } })).toBe('NIK harus 16 digit sesuai KTP.');
    expect(await pesan({ error: 'Unknown action: resubmit_order', status: 400 })).toMatch(/belum aktif di server/);
    for (const error of ['Gateway error 502: {}', 'Failed to fetch', 'Load failed', 'Request timeout (15s). Server mungkin sedang sibuk. Coba lagi.', '']) {
      expect(await pesan({ error })).toBe('Perbaikan belum terkirim. Periksa koneksi internet, lalu coba lagi.');
    }
  });
});
