// Data pemegang polis (KYC) dan pernyataan SPPA order kendaraan — aturan yang
// sama dipakai wizard Apps Mitra dan create_policy_order.
import { describe, it, expect } from 'vitest';
import {
  isValidNik,
  birthDateFromNik,
  isValidEmail,
  oneYearAfterISO,
  jakartaTodayISO,
  isStartDateAllowed,
  validateInsuredKyc,
  sanitizeInsured,
  sanitizeDeclarations,
  allDeclared,
  SPPA_DECLARATIONS,
} from '../../supabase/functions/_shared/insuredKyc';

const NOW = new Date('2026-12-16T20:00:00Z'); // 17 Des 2026, 03:00 WIB

describe('NIK', () => {
  it('menerima 16 digit dengan kode provinsi dan tanggal lahir wajar', () => {
    expect(isValidNik('3171011508900001')).toBe(true);
    // Perempuan: tanggal + 40
    expect(isValidNik('3171015508900001')).toBe(true);
  });

  it('menolak panjang salah, kode provinsi atau tanggal tidak wajar', () => {
    expect(isValidNik('317101150890000')).toBe(false);
    expect(isValidNik('0071011508900001')).toBe(false);
    expect(isValidNik('3171013208900001')).toBe(false);
    expect(isValidNik('3171011513900001')).toBe(false);
  });

  it('membaca tanggal lahir dari NIK, termasuk perempuan', () => {
    expect(birthDateFromNik('3171011508900001', NOW)).toBe('1990-08-15');
    expect(birthDateFromNik('3171015503050001', NOW)).toBe('2005-03-15');
    expect(birthDateFromNik('123', NOW)).toBeNull();
  });
});

describe('email dan periode polis', () => {
  it('memeriksa format email', () => {
    expect(isValidEmail('budi@contoh.co.id')).toBe(true);
    expect(isValidEmail('budi@contoh')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  it('akhir periode tepat satu tahun, 29 Feb jadi 28 Feb', () => {
    expect(oneYearAfterISO('2026-12-17')).toBe('2027-12-17');
    expect(oneYearAfterISO('2028-02-29')).toBe('2029-02-28');
  });

  it('hari ini mengikuti WIB dan tanggal mulai dibatasi 0–60 hari', () => {
    expect(jakartaTodayISO(NOW)).toBe('2026-12-17');
    expect(isStartDateAllowed('2026-12-17', NOW)).toBe(true);
    expect(isStartDateAllowed('2026-12-16', NOW)).toBe(false);
    expect(isStartDateAllowed('2027-02-15', NOW)).toBe(true);
    expect(isStartDateAllowed('2027-02-16', NOW)).toBe(false);
    expect(isStartDateAllowed('2027-02-30', NOW)).toBe(false);
  });
});

describe('validateInsuredKyc', () => {
  const base = {
    name: 'Budi Santoso',
    phone: '081234567890',
    nik: '3171011508900001',
    email: 'budi@contoh.co.id',
    birth_date: '1990-08-15',
    occupation: 'Wiraswasta',
  };

  it('lolos untuk polis digital tanpa alamat', () => {
    expect(validateInsuredKyc(base, NOW).ok).toBe(true);
  });

  it('alamat wajib bila polis dikirim pos', () => {
    const r = validateInsuredKyc({ ...base, addressRequired: true }, NOW);
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors).sort()).toEqual(['address', 'city', 'postal_code']);
    const ok = validateInsuredKyc({
      ...base, addressRequired: true, address: 'Jl. Melati No. 5 RT 01/02', city: 'Jakarta Selatan', postal_code: '12345',
    }, NOW);
    expect(ok.ok).toBe(true);
  });

  it('menandai NIK, email dan usia yang salah', () => {
    const r = validateInsuredKyc({ ...base, nik: '123', email: 'x', birth_date: '2015-01-01' }, NOW);
    expect(r.errors.nik).toBeTruthy();
    expect(r.errors.email).toBeTruthy();
    expect(r.errors.birth_date).toBeTruthy();
  });
});

describe('sanitasi untuk server', () => {
  it('hanya kolom dikenal, kosong dibuang, NIK dan kode pos hanya angka', () => {
    expect(sanitizeInsured({
      name: '  Budi   Santoso ', nik: '3171 0115 0890 0001', email: 'budi@contoh.co.id',
      postal_code: '12-345', birth_date: 'kemarin', city: '', role: 'ADMIN',
    })).toEqual({
      name: 'Budi Santoso', nik: '3171011508900001', email: 'budi@contoh.co.id', postal_code: '12345',
    });
    expect(sanitizeInsured(null)).toBeNull();
  });

  it('pernyataan hanya true bila dikirim persis true', () => {
    const all = Object.fromEntries(SPPA_DECLARATIONS.map(d => [d.key, true]));
    const d = sanitizeDeclarations({ ...all, info_true: 'ya', extra: true }, '2026-12-17T00:00:00.000Z');
    expect(d?.info_true).toBe(false);
    expect((d as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(d?.accepted_at).toBe('2026-12-17T00:00:00.000Z');
    expect(allDeclared(d)).toBe(false);
    expect(allDeclared(sanitizeDeclarations(all))).toBe(true);
  });
});
