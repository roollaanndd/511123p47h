import { describe, it, expect } from 'vitest';
import { normalizeInsurerDashboard } from '../insurerService';

describe('normalizeInsurerDashboard', () => {
  it('turns a malformed payload into a safe empty dashboard', () => {
    for (const raw of [null, undefined, [], 'x', {}, { orders: null, kpi: 'bad' }]) {
      const d = normalizeInsurerDashboard(raw);
      expect(d.orders).toEqual([]);
      expect(d.kpi).toEqual({ total: 0, pending: 0, approved: 0, request_info: 0, declined: 0, issued: 0 });
      expect(d.insurer).toBeTruthy();
    }
  });

  it('keeps a valid payload intact', () => {
    const raw = { insurer: { id: 'i1', name: 'Asuransi A' }, orders: [{ id: 'o1' }], kpi: { total: 3, pending: 1, approved: 1, request_info: 0, declined: 1, issued: 0 }, b2b: { pendingBatches: 2, pendingSubmissions: 0 } };
    const d = normalizeInsurerDashboard(raw);
    expect(d.orders).toHaveLength(1);
    expect(d.kpi.total).toBe(3);
    expect(d.b2b?.pendingBatches).toBe(2);
    expect((d.insurer as { name?: string }).name).toBe('Asuransi A');
  });
});
