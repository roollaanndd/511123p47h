// v2.43.0 — antrean pengajuan portal Insurer: saringan, urutan, halaman,
// lama menunggu dan templat catatan keputusan.
import { describe, it, expect } from 'vitest';
import {
  ORDER_DECISION_TEMPLATES, appendTemplate, filterInsurerOrders, orderSourceOf, pageOf, waitingLabel,
} from '../insurerOrderQueue';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const O = (id: string, extra: Record<string, unknown> = {}) => ({
  id, status: 'SUBMITTED', order_number: `ORD-${id}`, client_name: `Nasabah ${id}`, product_name: 'Mobil Komprehensif',
  policy_number: null, total_premium: 1_000_000, created_at: '2026-12-15T12:00:00Z', agent_code: null, order_source: 'LANGSUNG' as const,
  ...extra,
});

describe('filterInsurerOrders', () => {
  const list = [
    O('1', { created_at: '2026-12-10T00:00:00Z', total_premium: 500_000 }),
    O('2', { created_at: '2026-12-14T00:00:00Z', agent_code: 'SP-7KQ2', order_source: 'MITRA', total_premium: 3_000_000 }),
    O('3', { created_at: '2026-12-12T00:00:00Z', status: 'ISSUED', policy_number: 'POL-998' }),
  ];

  it('menyaring status, sumber dan kata kunci termasuk kode agen dan no. polis', () => {
    const base = { status: 'ALL', query: '', source: 'ALL' as const, sort: 'newest' as const };
    expect(filterInsurerOrders(list, { ...base, status: 'SUBMITTED' }).map((o) => o.id)).toEqual(['2', '1']);
    expect(filterInsurerOrders(list, { ...base, source: 'MITRA' }).map((o) => o.id)).toEqual(['2']);
    expect(filterInsurerOrders(list, { ...base, source: 'LANGSUNG' }).map((o) => o.id)).toEqual(['3', '1']);
    expect(filterInsurerOrders(list, { ...base, query: 'sp-7kq' }).map((o) => o.id)).toEqual(['2']);
    expect(filterInsurerOrders(list, { ...base, query: 'pol-998' }).map((o) => o.id)).toEqual(['3']);
  });

  it('mengurutkan terbaru, terlama dan premi terbesar tanpa mengubah array asli', () => {
    const base = { status: 'ALL', query: '', source: 'ALL' as const };
    expect(filterInsurerOrders(list, { ...base, sort: 'oldest' }).map((o) => o.id)).toEqual(['1', '3', '2']);
    expect(filterInsurerOrders(list, { ...base, sort: 'premium' }).map((o) => o.id)).toEqual(['2', '3', '1']);
    expect(list.map((o) => o.id)).toEqual(['1', '2', '3']);
  });

  it('kode agen tanpa order_source tetap terhitung Mitra', () => {
    expect(orderSourceOf({ agent_code: 'SP-1', order_source: undefined })).toBe('MITRA');
    expect(orderSourceOf({ agent_code: ' ', order_source: 'LANGSUNG' })).toBe('LANGSUNG');
  });
});

describe('pageOf', () => {
  const xs = Array.from({ length: 45 }, (_, i) => i);
  it('menampilkan 20, lalu 40, lalu semua', () => {
    expect(pageOf(xs, 1)).toEqual({ items: xs.slice(0, 20), hasMore: true, remaining: 25 });
    expect(pageOf(xs, 2).items).toHaveLength(40);
    expect(pageOf(xs, 3)).toEqual({ items: xs, hasMore: false, remaining: 0 });
    expect(pageOf(xs, 0).items).toHaveLength(20);
  });
});

describe('waitingLabel', () => {
  it('hanya untuk status yang menunggu keputusan', () => {
    expect(waitingLabel({ status: 'ISSUED', created_at: '2026-12-16T11:00:00Z' }, NOW)).toBeNull();
    expect(waitingLabel({ status: 'SUBMITTED', created_at: 'bukan tanggal' }, NOW)).toBeNull();
  });
  it('menit, jam, lalu hari, dengan tanda lewat 24 jam', () => {
    expect(waitingLabel({ status: 'SUBMITTED', created_at: '2026-12-16T11:45:00Z' }, NOW)).toEqual({ text: 'Menunggu 15 mnt', late: false });
    expect(waitingLabel({ status: 'UNDER_REVIEW', created_at: '2026-12-16T02:00:00Z' }, NOW)).toEqual({ text: 'Menunggu 10 jam', late: false });
    expect(waitingLabel({ status: 'REQUEST_INFO', created_at: '2026-12-13T12:00:00Z' }, NOW)).toEqual({ text: 'Menunggu 3 hari', late: true });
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
