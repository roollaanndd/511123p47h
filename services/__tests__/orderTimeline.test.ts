// Linimasa status order agen (v2.35.0).
import { describe, it, expect, vi } from 'vitest';

vi.mock('../db', () => ({ supabase: {}, callGateway: vi.fn() }));

import { buildOrderTimeline, isFinalOrder, statusLabelId, type OrderTimelineFacts } from '../orderTimeline';

const base: OrderTimelineFacts = {
  order_id: 'o1',
  order_number: 'SP-001',
  status: 'SUBMITTED',
  created_at: '2026-12-01T02:00:00Z',
  reviewed_at: null,
  insurer_decision: null,
  insurer_decision_at: null,
  payment_status: 'UNPAID',
  paid_at: null,
  issued_at: null,
  policy_number: null,
  cancel_reason: null,
  events: [],
};

const states = (f: OrderTimelineFacts) => buildOrderTimeline(f).steps.map((s) => `${s.key}:${s.state}`);

describe('buildOrderTimeline', () => {
  it('a new order is submitted and waiting for review', () => {
    expect(states(base)).toEqual(['SUBMITTED:done', 'REVIEWED:current', 'INSURER:pending', 'PAID:pending', 'ISSUED:pending']);
    expect(buildOrderTimeline(base).isFinal).toBe(false);
  });

  it('uses audit events when a timestamp column is empty', () => {
    const t = buildOrderTimeline({
      ...base,
      status: 'APPROVED',
      events: [
        { at: '2026-12-02T03:00:00Z', from: 'UNDER_REVIEW', to: 'APPROVED' },
        { at: '2026-12-01T05:00:00Z', from: 'SUBMITTED', to: 'UNDER_REVIEW' },
      ],
    });
    expect(t.steps.find((s) => s.key === 'REVIEWED')?.at).toBe('2026-12-01T05:00:00Z');
    expect(t.steps.find((s) => s.key === 'INSURER')).toMatchObject({ state: 'done', detail: 'Disetujui', at: '2026-12-02T03:00:00Z' });
    expect(t.steps.find((s) => s.key === 'PAID')?.state).toBe('current');
    expect(t.events.map((e) => e.label)).toEqual(['Sedang ditinjau', 'Disetujui']);
  });

  it('issued before payment keeps "Dibayar" as the current step and keeps polling', () => {
    const f = { ...base, status: 'ISSUED', reviewed_at: '2026-12-01T05:00:00Z', insurer_decision: 'APPROVED', issued_at: '2026-12-03T01:00:00Z', policy_number: 'POL-9' };
    expect(states(f)).toEqual(['SUBMITTED:done', 'REVIEWED:done', 'INSURER:done', 'PAID:current', 'ISSUED:done']);
    const t = buildOrderTimeline(f);
    expect(t.steps.find((s) => s.key === 'PAID')?.detail).toBe('Menunggu pembayaran');
    expect(t.steps.find((s) => s.key === 'ISSUED')?.detail).toBe('No. POL-9');
    expect(t.progress).toBeCloseTo(0.8);
    expect(t.isFinal).toBe(false);
  });

  it('issued and paid is final with full progress', () => {
    const t = buildOrderTimeline({ ...base, status: 'ISSUED', reviewed_at: 'x', insurer_decision: 'APPROVED', paid_at: '2026-12-04T00:00:00Z', issued_at: '2026-12-03T00:00:00Z' });
    expect(t.progress).toBe(1);
    expect(t.isFinal).toBe(true);
    expect(t.steps.some((s) => s.state === 'current')).toBe(false);
  });

  it.each(['DECLINED', 'REJECTED'])('an order the insurer rejected (%s) stays open so the partner can fix it', (insurer_decision) => {
    const t = buildOrderTimeline({
      ...base,
      status: 'REJECTED',
      insurer_decision,
      insurer_decision_at: '2026-12-02T00:00:00Z',
      events: [{ at: '2026-12-02T00:00:01Z', from: 'UNDER_REVIEW', to: 'REJECTED' }],
    });
    expect(t.steps.map((s) => `${s.key}:${s.state}`)).toEqual([
      'SUBMITTED:done', 'REVIEWED:done', 'INSURER:failed', 'PAID:pending', 'ISSUED:pending',
    ]);
    expect(t.steps.find((s) => s.key === 'INSURER')).toMatchObject({ detail: 'Ditolak, perlu diperbaiki', at: '2026-12-02T00:00:00Z' });
    expect(t.isFinal).toBe(false);
  });

  it('an order SurePath rejected marks the SurePath step, not the insurer', () => {
    const t = buildOrderTimeline({
      ...base, status: 'REJECTED', reviewed_at: '2026-12-02T00:00:00Z',
      events: [{ at: '2026-12-02T00:00:01Z', from: 'SUBMITTED', to: 'REJECTED' }],
    });
    expect(t.steps.find((s) => s.key === 'REVIEWED')).toMatchObject({ state: 'failed', detail: 'Ditolak, perlu diperbaiki' });
    expect(t.steps.find((s) => s.key === 'INSURER')?.state).toBe('pending');
  });

  it('an insurer request shows on the insurer step while the order waits', () => {
    const t = buildOrderTimeline({ ...base, status: 'UNDER_REVIEW', reviewed_at: 'x', insurer_decision: 'REQUEST_INFO', insurer_decision_at: '2026-12-02T00:00:00Z' });
    expect(t.steps.find((s) => s.key === 'INSURER')).toMatchObject({ state: 'current', detail: 'Meminta tambahan' });
  });

  it('an order fixed after the insurer declined it goes straight back to the insurer', () => {
    const t = buildOrderTimeline({ ...base, status: 'SUBMITTED', back_to_insurer: true });
    expect(t.steps.find((s) => s.key === 'REVIEWED')?.state).toBe('done');
    expect(t.steps.find((s) => s.key === 'INSURER')?.state).toBe('current');
  });

  it('a cancelled order shows the reason', () => {
    const t = buildOrderTimeline({ ...base, status: 'CANCELLED', cancel_reason: 'Nasabah membatalkan' });
    expect(t.steps.at(-1)).toMatchObject({ key: 'CLOSED', label: 'Dibatalkan', detail: 'Nasabah membatalkan' });
  });
});

describe('helpers', () => {
  it('isFinalOrder', () => {
    expect(isFinalOrder({ status: 'ISSUED', payment_status: 'PAID' })).toBe(true);
    expect(isFinalOrder({ status: 'ISSUED', payment_status: 'WAIVED' })).toBe(true);
    expect(isFinalOrder({ status: 'ISSUED', payment_status: 'UNPAID' })).toBe(false);
    expect(isFinalOrder({ status: 'CANCELLED' })).toBe(true);
    expect(isFinalOrder({ status: 'REJECTED' })).toBe(false);
    expect(isFinalOrder({ status: 'APPROVED', paid_at: '2026-12-01' })).toBe(false);
  });

  it('statusLabelId', () => {
    expect(statusLabelId('UNDER_REVIEW')).toBe('Sedang ditinjau');
    expect(statusLabelId('SOMETHING_NEW')).toBe('something new');
    expect(statusLabelId(null)).toBe('-');
  });
});
