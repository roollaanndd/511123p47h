// Sumber order dan templat catatan keputusan di Portal Asuransi (v2.43.0).
// Saringan, urutan dan lama menunggu diuji di berkas.test.ts dan
// mejaMenu.test.tsx sejak v2.87.0.
import { describe, it, expect } from 'vitest';
import {
  ORDER_DECISION_TEMPLATES, REQUEST_EXAMPLE, REQUEST_KINDS, REQUEST_TEMPLATES, appendTemplate, buildInsurerRequest, describeRequest, describeRevision,
  isPhotoRequest, orderSourceOf, removeTemplates, requestKindName, revisionCause,
} from '../insurerOrderQueue';
import { MIN_REASON_LENGTH, REQUEST_KIND_LABEL, sanitizeInsurerRequest } from '../../supabase/functions/_shared/orderRevision';

describe('orderSourceOf', () => {
  it('kode agen tanpa order_source tetap terhitung Mitra', () => {
    expect(orderSourceOf({ agent_code: 'SP-1', order_source: undefined })).toBe('MITRA');
    expect(orderSourceOf({ agent_code: ' ', order_source: 'LANGSUNG' })).toBe('LANGSUNG');
  });
});

describe('templat catatan keputusan', () => {
  it('setiap templat cukup panjang untuk syarat minimal catatan', () => {
    for (const t of [...ORDER_DECISION_TEMPLATES.REQUEST_INFO, ...ORDER_DECISION_TEMPLATES.DECLINED]) {
      expect(t.length).toBeGreaterThan(10);
    }
  });
  it('menambah tanpa menggandakan kalimat yang sama', () => {
    const t = ORDER_DECISION_TEMPLATES.REQUEST_INFO[0];
    expect(appendTemplate('', t)).toBe(t);
    expect(appendTemplate(t, t)).toBe(t);
    expect(appendTemplate('Halo.', t)).toBe(`Halo. ${t}`);
  });
});

describe('permintaan tambahan per jenis', () => {
  it('jenisnya sama dengan daftar server, dengan nama pendek untuk layar', () => {
    expect(REQUEST_KINDS).toEqual(Object.keys(REQUEST_KIND_LABEL));
    expect(REQUEST_KINDS.map(requestKindName)).toEqual(['Foto tambahan', 'Foto ulang', 'Dokumen', 'Catatan lain']);
  });

  it('setiap jenis punya templat dan contoh sendiri, dan semuanya ada di daftar lama', () => {
    for (const k of REQUEST_KINDS) {
      expect(REQUEST_TEMPLATES[k].length).toBeGreaterThan(0);
      expect(REQUEST_EXAMPLE[k]).toMatch(/^Contoh: /);
      for (const t of REQUEST_TEMPLATES[k]) {
        expect(t.length).toBeGreaterThanOrEqual(MIN_REASON_LENGTH);
        expect(ORDER_DECISION_TEMPLATES.REQUEST_INFO).toContain(t);
      }
    }
    expect(new Set(ORDER_DECISION_TEMPLATES.REQUEST_INFO).size).toBe(ORDER_DECISION_TEMPLATES.REQUEST_INFO.length);
  });

  it('sudut foto hanya ikut pada permintaan foto, urut seperti di layar, dan diterima server apa adanya', () => {
    expect(REQUEST_KINDS.filter(isPhotoRequest)).toEqual(['EXTRA_PHOTO', 'RETAKE_PHOTO']);
    const foto = buildInsurerRequest('RETAKE_PHOTO', ['chassis', 'front', 'tidak-dikenal']);
    expect(foto).toEqual({ kind: 'RETAKE_PHOTO', slots: ['front', 'chassis'] });
    expect(sanitizeInsurerRequest(foto, 'x')).toEqual({ ...foto, at: 'x' });
    expect(buildInsurerRequest('DOCUMENT', ['front'])).toEqual({ kind: 'DOCUMENT', slots: [] });
  });

  it('dibaca sebagai kalimat pendek', () => {
    expect(describeRequest({ kind: 'RETAKE_PHOTO', slots: ['front', 'chassis'] })).toBe('Foto ulang: Depan, Nomor rangka');
    expect(describeRequest({ kind: 'EXTRA_PHOTO', slots: [] })).toBe('Foto tambahan');
  });

  it('mengganti jenis membuang kalimat siap pakai, bukan tulisan sendiri', () => {
    const t = REQUEST_TEMPLATES.RETAKE_PHOTO[0];
    expect(removeTemplates(appendTemplate('Pelat buram.', t), REQUEST_TEMPLATES.RETAKE_PHOTO)).toBe('Pelat buram.');
    expect(removeTemplates(t, REQUEST_TEMPLATES.RETAKE_PHOTO)).toBe('');
    expect(removeTemplates('Baris satu\nbaris dua', REQUEST_TEMPLATES.NOTE)).toBe('Baris satu\nbaris dua');
  });
});

describe('order yang sudah diperbaiki', () => {
  it('menyebut siapa yang memutuskan sebelumnya', () => {
    expect(revisionCause({ after: 'DECLINED' })).toMatchObject({ oleh: 'Anda', judul: 'Alasan Anda menolak' });
    expect(revisionCause({ after: 'REQUEST_INFO' })).toMatchObject({ oleh: 'Anda', judul: 'Permintaan Anda' });
    expect(revisionCause({ after: 'REJECTED_BY_SUREPATH' })).toMatchObject({ oleh: 'SurePath' });
  });
  it('meringkas data yang diubah dan jumlah kiriman baru', () => {
    expect(describeRevision({ changed: ['Nomor rangka', 'Alamat'], documents: 2 })).toEqual({ data: 'Nomor rangka, Alamat', dokumen: '2 foto atau dokumen' });
    expect(describeRevision({ changed: [], documents: 0 })).toEqual({ data: 'Tidak ada yang diubah', dokumen: 'Tidak ada' });
  });
});
