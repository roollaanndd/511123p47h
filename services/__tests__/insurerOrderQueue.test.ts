// Sumber order dan templat catatan keputusan di Portal Asuransi (v2.43.0).
// Saringan, urutan dan lama menunggu diuji di berkas.test.ts dan
// mejaMenu.test.tsx sejak v2.87.0.
import { describe, it, expect } from 'vitest';
import { ORDER_DECISION_TEMPLATES, appendTemplate, orderSourceOf } from '../insurerOrderQueue';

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
