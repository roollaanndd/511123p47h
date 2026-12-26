import { describe, expect, it } from 'vitest';
import { namaCaraBayar, namaPeran } from '../../lib/namaAdmin';
import { UserRole } from '../../types';

describe('nama untuk kode database di Admin', () => {
  it('setiap peran punya nama, tidak ada kode yang tampil', () => {
    for (const peran of Object.values(UserRole)) expect(namaPeran(peran)).not.toMatch(/_|[A-Z]{4,}/);
    expect(namaPeran('FINANCE')).toBe('Staf keuangan');
    expect(namaPeran('PERAN_BARU')).toBe('Peran baru');
    expect(namaPeran(null)).toBe('-');
  });
  it('cara bayar beserta kanalnya', () => {
    expect(namaCaraBayar('VIRTUAL_ACCOUNT', 'BCA')).toBe('virtual account BCA');
    expect(namaCaraBayar('QRIS', 'QRIS')).toBe('QRIS');
    expect(namaCaraBayar('CARA_BARU')).toBe('cara baru');
    expect(namaCaraBayar(null, null)).toBe('');
  });
});
