// Aturan perbaikan order: apa yang boleh diubah mitra, kapan order kembali
// Pending, dan apa yang boleh dilihat asuransi dari perbaikannya.
import { describe, expect, it } from 'vitest';
import {
  applyChanges, currentValues, isResubmitted, maskContacts, maskName, normalizePlate, readChanges, readInsurerRequest, reasonOf, reasonOk,
  revisableFields, revisionNeeded, revisionsForInsurer, sanitizeInsurerRequest,
} from '../../supabase/functions/_shared/orderRevision';

const NOW = new Date('2026-12-30T03:00:00Z');
const order = (p: Record<string, unknown> = {}) => ({
  status: 'REJECTED', insurer_decision: 'DECLINED', insurer_decision_notes: 'Nomor rangka tidak cocok',
  client_name: 'Budi Santoso', client_ktp: '3174010101900001', client_phone: '081200000001', client_email: 'budi@contoh.id', vehicle_type: 'CAR',
  vehicle_details: {
    make: 'Toyota', model: 'Avanza', year: 2021, plate: 'B 1234 XYZ', plateCode: 'B', plateNum: '1234', plateSuffix: 'XYZ', chassis: 'MHF123', chassis_number: 'MHF123',
    insured: { name: 'Budi Santoso', nik: '3174010101900001', phone: '081200000001', email: 'budi@contoh.id', birth_date: '1990-01-01', occupation: 'Wiraswasta' },
  },
  ...p,
});

describe('giliran siapa', () => {
  it('ditolak asuransi, ditolak SurePath, dan diminta tambahan sama-sama kembali ke mitra', () => {
    expect(revisionNeeded(order())).toBe('DECLINED');
    expect(revisionNeeded(order({ insurer_decision: 'REJECTED' }))).toBe('DECLINED');
    expect(revisionNeeded(order({ insurer_decision: null }))).toBe('REJECTED_BY_SUREPATH');
    expect(revisionNeeded(order({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO' }))).toBe('REQUEST_INFO');
    for (const status of ['SUBMITTED', 'APPROVED', 'ISSUED', 'CANCELLED']) expect(revisionNeeded(order({ status, insurer_decision: null }))).toBeNull();
  });

  it('Pending berarti sudah dikirim ulang dan belum diputuskan lagi', () => {
    const revisions = [{ no: 1, at: '2026-12-30T01:00:00Z', after: 'DECLINED', reason: 'x', decided_at: null, request: null, changed: [], documents: 1, note: '' }];
    expect(isResubmitted({ status: 'SUBMITTED', insurer_decision: null, vehicle_details: { revisions } })).toBe(true);
    expect(isResubmitted({ status: 'SUBMITTED', insurer_decision: null, vehicle_details: {} })).toBe(false);
    expect(isResubmitted({ status: 'APPROVED', insurer_decision: 'APPROVED', vehicle_details: { revisions } })).toBe(false);
  });

  it('alasannya dibaca tanpa awalan sistem, dan alasan SurePath tidak tertukar dengan catatan asuransi lama', () => {
    expect(reasonOf(order({ insurer_decision_notes: null, reviewer_notes: 'Insurer DECLINED: Foto buram' }))).toBe('Foto buram');
    expect(reasonOf(order({ insurer_decision: 'APPROVED', insurer_decision_notes: 'Oke', reviewer_notes: 'Dokumen palsu' }))).toBe('Dokumen palsu');
    expect(reasonOk('  ya  ')).toBe(false);
    expect(reasonOk('buram')).toBe(true);
  });
});

describe('yang boleh diperbaiki', () => {
  it('penentu premi tidak pernah masuk, walau dikirim', () => {
    const { changes, errors } = readChanges(order(), { make: 'BMW', year: 2026, sum_insured: 1, status: 'APPROVED', chassis: 'mhf 999 abc' }, NOW);
    expect(changes).toEqual({ chassis: 'MHF999ABC' });
    expect(errors).toEqual({});
  });

  it('huruf depan pelat menentukan wilayah, jadi tidak bisa diganti', () => {
    expect(normalizePlate('b1234xyz')).toBe('B 1234 XYZ');
    expect(readChanges(order(), { plate: 'b 1234 abc' }, NOW).changes).toEqual({ plate: 'B 1234 ABC' });
    expect(readChanges(order(), { plate: 'D 1234 XYZ' }, NOW).errors.plate).toMatch(/buat order baru/);
    expect(readChanges(order(), { plate: 'bukan pelat' }, NOW).errors.plate).toBeTruthy();
  });

  it('pelat yang baru terbit mengikuti wilayah yang dipilih saat order dibuat', () => {
    const baru = (vd: Record<string, unknown>) => order({ vehicle_details: { make: 'Toyota', chassis: 'MHF123', ...vd } });
    expect(readChanges(baru({ plate: '', plateCode: 'B' }), { plate: 'B 1 ABC' }, NOW).changes).toEqual({ plate: 'B 1 ABC' });
    expect(readChanges(baru({ plate: 'B' }), { plate: 'B 1 ABC' }, NOW).changes).toEqual({ plate: 'B 1 ABC' });
    expect(readChanges(baru({ plate: '', plateCode: 'B' }), { plate: 'D 1 ABC' }, NOW).errors.plate).toMatch(/buat order baru/);
    expect(readChanges(baru({ plate: '' }), { plate: 'D 1 ABC' }, NOW).errors.plate).toMatch(/belum tercatat/);
  });

  it('satu nomor HP saja, dan isian bebas tidak membawa kontak', () => {
    expect(readChanges(order(), { phone: '0812 0000 0002' }, NOW).errors).toEqual({});
    expect(readChanges(order(), { phone: '081200000002 / 081200000003' }, NOW).errors.phone).toBeTruthy();
    expect(readChanges(order(), { color: 'Hitam 0812-0000-0003', occupation: 'Dokter a@b.id' }, NOW).errors).toMatchObject({ color: expect.any(String), occupation: expect.any(String) });
    expect(readChanges(order(), { color: 'Hitam metalik' }, NOW).changes).toEqual({ color: 'Hitam metalik' });
  });

  it('order yang polisnya pernah terbit tidak dibuka lagi', () => {
    expect(revisionNeeded(order({ policy_number: 'P-1' }))).toBeNull();
    expect(revisionNeeded(order({ issued_at: '2026-12-01T00:00:00Z' }))).toBeNull();
  });

  it('isian yang sama atau dikosongkan bukan perubahan', () => {
    expect(readChanges(order(), { name: 'Budi  Santoso ', nik: '', email: 'budi@contoh.id' }, NOW)).toEqual({ changes: {}, errors: {} });
  });

  it('memberi pesan per kolom', () => {
    const { changes, errors } = readChanges(order(), { nik: '123', email: 'salah', birth_date: '2020-01-01', phone: '12' }, NOW);
    expect(changes).toEqual({});
    expect(Object.keys(errors).sort()).toEqual(['birth_date', 'email', 'nik', 'phone']);
  });

  it('kolom kendaraan tidak ditawarkan untuk produk tanpa kendaraan', () => {
    expect(revisableFields({ vehicle_details: {} })).toEqual(['name', 'nik', 'phone', 'email']);
    expect(revisableFields(order())).toContain('chassis');
  });

  it('perubahan ditulis ke semua tempat yang dibaca portal, tanpa mengubah order aslinya', () => {
    const asli = order();
    const { columns, vehicleDetails } = applyChanges(asli, { name: 'Budi S', plate: 'B 9 ABC', chassis: 'ABC12' });
    expect(columns).toEqual({ client_name: 'Budi S' });
    expect(vehicleDetails).toMatchObject({ plate: 'B 9 ABC', plateCode: 'B', plateNum: '9', plateSuffix: 'ABC', chassis: 'ABC12', chassis_number: 'ABC12', insured: { name: 'Budi S', nik: '3174010101900001' } });
    expect(currentValues(asli).plate).toBe('B 1234 XYZ');
  });
});

describe('permintaan dan jejak untuk asuransi', () => {
  it('hanya jenis dan sudut foto yang dikenal', () => {
    expect(sanitizeInsurerRequest({ kind: 'RETAKE_PHOTO', slots: ['front', 'front', 'atap', 7] }, 't')).toEqual({ kind: 'RETAKE_PHOTO', slots: ['front'], at: 't' });
    expect(sanitizeInsurerRequest({ kind: 'DOCUMENT', slots: ['front'] }, 't').slots).toEqual([]);
    expect(sanitizeInsurerRequest('apa saja', 't').kind).toBe('NOTE');
    expect(readInsurerRequest({ insurer_request: { kind: 'NOTE' } })).toBeNull();
  });

  it('kontak di catatan mitra disamarkan, nomor rangka tidak', () => {
    expect(maskContacts('Hubungi saya di 0812-3456-7890 atau rina@contoh.id')).toBe('Hubungi saya di [kontak disamarkan] atau [kontak disamarkan]');
    expect(maskContacts('+62 812 3456 7890')).toBe('[kontak disamarkan]');
    expect(maskContacts('WA (0812) 3456 / 7890')).toBe('WA ([kontak disamarkan]');
    expect(maskContacts('0 8 1 2 3 4 5 6 7 8 9 0')).toBe('[kontak disamarkan]');
    expect(maskContacts('Rangka MHFM1BA3J8K012345, tahun 2021')).toBe('Rangka MHFM1BA3J8K012345, tahun 2021');
  });

  it('nama mitra di catatannya disamarkan, kata lain tidak', () => {
    expect(maskName('Foto baru. Salam, RINA  wati', 'Rina Wati')).toBe('Foto baru. Salam, [nama mitra]');
    expect(maskName('Rinawati sudah tanda tangan', 'Rina Wati')).toBe('Rinawati sudah tanda tangan');
    expect(maskName('Ali datang', 'Al')).toBe('Ali datang');
    expect(maskName('a.b (c)', 'A.B (C)')).toBe('[nama mitra]');
  });

  it('alasan yang ditulis SurePath tidak ikut ke asuransi', () => {
    const baris = (after: string) => ({ no: 1, at: 'a', after, reason: 'Catatan internal', decided_at: null, request: null, changed: ['NIK'], documents: 0, note: 'ok', rahasia: 1 });
    const [surepath, asuransi] = revisionsForInsurer({ revisions: [baris('REJECTED_BY_SUREPATH'), baris('DECLINED')] });
    expect(surepath.reason).toBe('');
    expect(asuransi.reason).toBe('Catatan internal');
    expect(asuransi).not.toHaveProperty('rahasia');
  });
});
