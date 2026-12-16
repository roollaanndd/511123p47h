import { describe, expect, it } from 'vitest';
import type { SpPolicyOrder } from '../dbTypes';
import {
  authenticityScore, claimableOrders, composeChronology, formatDateId, formatRupiahInput,
  matchesOrderQuery, needsPhotos, parseRupiah, plateOf, productGroupOf, timeAgoId, validateIncident,
  MIN_CHRONOLOGY,
} from '../../lib/agentClaimFlow';

// v2.35.0 — Lapor Klaim Apps Mitra: aturan alur pengajuan klaim.

const order = (o: Partial<SpPolicyOrder>): SpPolicyOrder => ({
  id: 'o1', order_number: 'ORD-1', client_name: 'Budi', product_code: 'MRKBB4-COMP', product_name: 'Mobil Komprehensif',
  start_date: '2026-01-01', end_date: '2026-12-31', status: 'ISSUED', policy_number: 'POL-1',
  created_at: '2026-01-01T00:00:00Z', ...o,
} as SpPolicyOrder);

const goodChrono = 'Mobil ditabrak dari belakang saat berhenti di lampu merah.';

describe('claimableOrders', () => {
  it('hanya polis terbit yang bernomor polis, terbaru di atas', () => {
    const list = claimableOrders([
      order({ id: 'a', issued_at: '2026-03-01T00:00:00Z' }),
      order({ id: 'b', status: 'REJECTED' as SpPolicyOrder['status'] }),
      order({ id: 'c', policy_number: undefined }),
      order({ id: 'd', issued_at: '2026-05-01T00:00:00Z' }),
    ]);
    expect(list.map(o => o.id)).toEqual(['d', 'a']);
  });
});

describe('productGroupOf / needsPhotos', () => {
  it('kendaraan minta foto, produk lain tidak', () => {
    expect(productGroupOf(order({ vehicle_type: 'CAR' }))).toBe('VEHICLE');
    expect(productGroupOf(order({ vehicle_type: undefined, coverage_type: 'TLO' }))).toBe('VEHICLE');
    expect(productGroupOf(order({ vehicle_type: undefined, coverage_type: 'TRAVEL' }))).toBe('TRAVEL');
    expect(productGroupOf(order({ vehicle_type: undefined, coverage_type: undefined, product_code: 'PA-UMUM' }))).toBe('PA');
    expect(productGroupOf(order({ vehicle_type: undefined, coverage_type: undefined, product_code: 'X' }))).toBe('OTHER');
    expect(needsPhotos('VEHICLE')).toBe(true);
    expect(needsPhotos('TRAVEL')).toBe(false);
  });
});

describe('plateOf / matchesOrderQuery', () => {
  it('mencari lewat nama, nomor polis dan pelat', () => {
    const o = order({ vehicle_details: { plateNumber: 'B 1234 XYZ' } });
    expect(plateOf(o)).toBe('B 1234 XYZ');
    expect(matchesOrderQuery(o, 'b 1234')).toBe(true);
    expect(matchesOrderQuery(o, 'pol-1')).toBe(true);
    expect(matchesOrderQuery(o, 'budi')).toBe(true);
    expect(matchesOrderQuery(o, 'siti')).toBe(false);
  });
});

describe('validateIncident', () => {
  const base = { claimType: 'TABRAKAN', date: '2026-06-10', location: 'Jl. Sudirman', chronology: goodChrono, estimate: '' };
  const pol = { start_date: '2026-01-01', end_date: '2026-12-31' };

  it('lolos untuk data lengkap di dalam masa polis', () => {
    expect(validateIncident(base, pol, '2026-12-16')).toEqual({});
  });

  it('menolak tanggal di masa depan, sebelum atau sesudah masa polis', () => {
    expect(validateIncident({ ...base, date: '2026-12-20' }, pol, '2026-12-16').date).toMatch(/setelah hari ini/);
    expect(validateIncident({ ...base, date: '2025-12-31' }, pol, '2026-12-16').date).toMatch(/sebelum polis berlaku/);
    expect(validateIncident({ ...base, date: '2026-06-10' }, { start_date: '2026-01-01', end_date: '2026-05-01' }, '2026-12-16').date)
      .toMatch(/setelah polis berakhir/);
  });

  it('meminta jenis, lokasi, kronologi minimal dan estimasi valid', () => {
    const e = validateIncident({ claimType: '', date: '2026-06-10', location: 'a', chronology: 'pendek', estimate: '99.999.999.999' }, pol, '2026-12-16');
    expect(e.claimType).toBeTruthy();
    expect(e.location).toBeTruthy();
    expect(e.chronology).toContain(String(MIN_CHRONOLOGY));
    expect(e.estimate).toBeTruthy();
  });
});

describe('format & teks', () => {
  it('rupiah dan tanggal', () => {
    expect(parseRupiah('Rp 1.500.000')).toBe(1_500_000);
    expect(parseRupiah('')).toBeNull();
    expect(formatRupiahInput('1500000')).toBe('1.500.000');
    expect(formatDateId('2026-12-16T10:00:00Z')).toBe('16 Des 2026');
    expect(formatDateId(null)).toBe('-');
  });

  it('waktu relatif berbahasa Indonesia', () => {
    const now = Date.parse('2026-12-16T12:00:00Z');
    expect(timeAgoId('2026-12-16T11:59:30Z', now)).toBe('Baru saja');
    expect(timeAgoId('2026-12-16T11:15:00Z', now)).toBe('45 menit lalu');
    expect(timeAgoId('2026-12-16T09:00:00Z', now)).toBe('3 jam lalu');
    expect(timeAgoId('2026-12-15T10:00:00Z', now)).toBe('Kemarin');
    expect(timeAgoId('2026-12-10T12:00:00Z', now)).toBe('6 hari lalu');
  });

  it('jam kejadian masuk ke baris pertama kronologi', () => {
    expect(composeChronology(`  ${goodChrono} `, '')).toBe(goodChrono);
    expect(composeChronology(goodChrono, '14:30')).toBe(`Jam kejadian sekitar 14:30 (waktu setempat).\n${goodChrono}`);
  });

  it('skor keaslian = 100 − skor risiko, dibatasi 0–100', () => {
    expect(authenticityScore(12)).toBe(88);
    expect(authenticityScore(140)).toBe(0);
    expect(authenticityScore(undefined)).toBeNull();
  });
});
