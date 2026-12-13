import { describe, it, expect } from 'vitest';
import { humanizeStatus } from '../../components/b2b/dashboard/ui';

// v2.16.1 — pil status B2B tidak lagi meng-kapital-kan teks lewat CSS, jadi
// kode status yang belum diterjemahkan harus tetap terbaca (sentence case).
// v2.29.1 — kode yang dikenal kini diterjemahkan ke Bahasa Indonesia.
describe('humanizeStatus', () => {
  it('translates known status codes to Indonesian', () => {
    expect(humanizeStatus('AWAITING_PAYMENT')).toBe('Menunggu pembayaran');
    expect(humanizeStatus('SUBMITTED')).toBe('Diajukan');
    expect(humanizeStatus('awaiting-payment')).toBe('Menunggu pembayaran');
  });
  it('turns an unknown enum code into sentence case', () => {
    expect(humanizeStatus('SOME_NEW_STATE')).toBe('Some new state');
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
