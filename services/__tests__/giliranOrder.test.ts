// v2.111.0 — giliran order di Apps Mitra: siapa yang bergerak dan apa katanya.
import { describe, expect, it } from 'vitest';
import { batasBayar, giliranOrder, urutGiliran } from '../giliranOrder';
import { computeOrderBillingState } from '../billingCycle';
import type { SpPolicyOrder } from '../dbTypes';

const KINI = Date.parse('2026-12-31T03:00:00.000Z');
const hari = (n: number) => new Date(KINI + n * 86_400_000).toISOString();
const order = (isi: Record<string, unknown> = {}) => ({
  id: 'o1', order_number: 'SP-UJI-1', status: 'SUBMITTED', client_name: 'Budi Contoh', total_premium: 5_000_000,
  created_at: hari(-2), vehicle_details: {}, ...isi,
}) as unknown as SpPolicyOrder;
const kata = (isi: Record<string, unknown>, bayar?: Record<string, unknown>) => {
  const g = giliranOrder(order(isi), bayar as never, KINI);
  return [g.kelompok, g.kata[1], g.waktu?.[1] ?? null, g.nada];
};

describe('Giliran order', () => {
  it('yang ditolak atau diminta melengkapi selalu giliran mitra', () => {
    expect(kata({ status: 'REJECTED' })).toEqual(['anda', 'Perbaiki', null, 'tindak']);
    expect(kata({ status: 'REJECTED', insurer_decision: 'DECLINED' })).toEqual(['anda', 'Perbaiki', null, 'tindak']);
    expect(kata({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO' })).toEqual(['anda', 'Lengkapi', null, 'tindak']);
  });

  it('tagihan baru jadi giliran mitra setelah ordernya disetujui atau terbit', () => {
    expect(kata({ status: 'SUBMITTED' })).toEqual(['menunggu', 'Diperiksa SurePath', null, 'tunggu']);
    expect(kata({ status: 'UNDER_REVIEW' })).toEqual(['menunggu', 'Diperiksa asuransi', null, 'tunggu']);
    expect(kata({ status: 'APPROVED' })).toEqual(['anda', 'Bayar tagihan', null, 'tindak']);
    expect(kata({ status: 'ISSUED', policy_number: 'P-1', created_at: hari(-26) })).toEqual(['anda', 'Bayar tagihan', 'Bayar dalam 4 hari', 'tindak']);
    expect(kata({ status: 'ISSUED', policy_number: 'P-1', created_at: hari(-33) })).toEqual(['anda', 'Bayar tagihan', 'Lewat 3 hari', 'telat']);
  });

  it('yang sudah dibayar menunggu asuransi, lalu selesai saat terbit', () => {
    expect(kata({ status: 'APPROVED' }, { status: 'PAID' })).toEqual(['menunggu', 'Asuransi menerbitkan polis', null, 'tunggu']);
    expect(kata({ status: 'ISSUED', policy_number: 'P-1' }, { status: 'PAID' })).toEqual(['selesai', 'Polis terbit', null, 'beres']);
    expect(kata({ status: 'ISSUED', policy_number: 'P-1', payment_status: 'WAIVED' })).toEqual(['selesai', 'Polis terbit', null, 'beres']);
  });

  it('order batal tidak pernah menagih, dan yang dikirim ulang diperiksa lagi', () => {
    expect(kata({ status: 'CANCELLED', created_at: hari(-60) })).toEqual(['selesai', 'Dibatalkan', null, 'batal']);
    expect(kata({ status: 'UNDER_REVIEW', vehicle_details: { revisions: [{ no: 1, at: hari(-1), after: 'DECLINED', reason: 'Foto buram', changed: [] }] } })[1]).toBe('Diperiksa ulang');
  });

  it('persetujuan nasabah disebut sebelum dan sesudah order disetujui', () => {
    const vehicle_details = { declarations: { benar: true } };
    expect(kata({ status: 'SUBMITTED', vehicle_details })).toEqual(['menunggu', 'Nasabah belum setuju', null, 'tunggu']);
    expect(kata({ status: 'APPROVED', vehicle_details })).toEqual(['anda', 'Minta persetujuan', null, 'tindak']);
  });

  it('status baru dari server tidak ditebak gilirannya', () => {
    expect(kata({ status: 'STATUS_BARU' })).toEqual(['menunggu', 'STATUS_BARU', null, 'tunggu']);
  });

  it('batas bayar memakai kata sehari-hari, tanpa kode H-', () => {
    const b = (umur: number) => batasBayar(computeOrderBillingState({ status: 'ISSUED', created_at: hari(-umur), total_premium: 1 }, null, KINI))?.[1];
    expect([b(2), b(30), b(31)]).toEqual(['Bayar dalam 28 hari', 'Batas bayar hari ini', 'Lewat 1 hari']);
    expect(batasBayar(computeOrderBillingState({ status: 'ISSUED', created_at: hari(-2) }, { status: 'PAID' }, KINI))).toBeNull();
  });

  it('Giliran Anda: perbaikan dulu, lalu batas bayar yang paling dekat', () => {
    const isi = [
      order({ id: 'baru', status: 'APPROVED', created_at: hari(-1) }), order({ id: 'telat', status: 'ISSUED', created_at: hari(-40) }),
      order({ id: 'perbaiki', status: 'REJECTED', created_at: hari(-3) }), order({ id: 'dekat', status: 'APPROVED', created_at: hari(-25) }),
    ];
    expect(urutGiliran(isi, {}, KINI).map((o) => o.id)).toEqual(['perbaiki', 'telat', 'dekat', 'baru']);
    expect(isi[0].id).toBe('baru');
  });
});
