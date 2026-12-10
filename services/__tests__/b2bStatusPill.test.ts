import { describe, it, expect } from 'vitest';
import { humanizeStatus } from '../../components/b2b/dashboard/ui';

// v2.16.1 — pil status B2B tidak lagi meng-kapital-kan teks lewat CSS, jadi
// kode status yang belum diterjemahkan harus tetap terbaca (sentence case).
describe('humanizeStatus', () => {
  it('turns an enum code into sentence case', () => {
    expect(humanizeStatus('AWAITING_PAYMENT')).toBe('Awaiting payment');
    expect(humanizeStatus('SUBMITTED')).toBe('Submitted');
  });
  it('handles lowercase and dashed codes', () => {
    expect(humanizeStatus('open')).toBe('Open');
    expect(humanizeStatus('auto-expired')).toBe('Auto expired');
  });
  it('returns empty string for missing codes', () => {
    expect(humanizeStatus(undefined)).toBe('');
    expect(humanizeStatus(null)).toBe('');
    expect(humanizeStatus('')).toBe('');
  });
});
