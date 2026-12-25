/**
 * insurerBatchView.test.ts: daftar unit armada dan hasil penawaran di Portal
 * Asuransi (v2.89.0). Mengunci kolom yang keluar, kepemilikan batch, dan bahwa
 * layar tidak menyebut gangguan saat server belum mengenal aksinya.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  INSURER_BATCH_SELECT, INSURER_BATCH_UNIT_SELECT, ownQuoteByAssignment, pickBatchAddons, toInsurerBatchUnit,
} from '../../supabase/functions/_shared/insurerBatchView.ts';
import { listInsurerBatchUnits, type InsurerBatchUnit } from '../insurerService';
import { csvUnitAsuransi } from '../../components/insurer/meja/UnitAsuransi';

const TERTUTUP = ['nasabah_ktp', 'nasabah_phone', 'nasabah_address', 'contract_no', 'bpkb_no', 'discount_rate', 'discount_amount', 'premium_gross', 'vehicle_photos', 'notes', 'source_file_path', 'client_id', 'total_discount'];
const kolom = (s: string) => s.split(',').map((k) => k.trim());
const src = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const baris: Record<string, unknown> = {
  id: 'u1', row_no: 1, nasabah_name: 'Budi Contoh', nasabah_ktp: '317', nasabah_phone: '0812', nasabah_address: 'Jl. Contoh', contract_no: 'K-1', bpkb_no: 'B-1',
  vehicle_class: 'CAR', vehicle_condition: 'BARU', make: 'Isuzu', model: 'Traga', model_year: 2026, plate_no: 'B 1 CTH', chassis_no: 'MHC1', engine_no: 'E1',
  region_text: 'Jakarta', zone: 2, coverage_type: 'COMPREHENSIVE', financing_value: 250_000_000, total_premium: 6_000_000, premium_gross: 7_000_000,
  discount_rate: 0.1, discount_amount: 700_000, tenor_months: 12, depreciation_rate: 0, status: 'PENDING', policy_number: null,
  addons: { flood: true, earthquake: false, tplLimit: 50_000_000, paPassengerSeats: 0, lain: 'x' }, vehicle_photos: [{ url: 'https://contoh' }],
};

afterEach(() => vi.unstubAllGlobals());

describe('kolom yang keluar ke asuransi', () => {
  it('daftar batch dan unit tidak meminta kolom di luar kebutuhan penerbitan polis', () => {
    for (const k of TERTUTUP) {
      expect(kolom(INSURER_BATCH_SELECT)).not.toContain(k);
      expect(kolom(INSURER_BATCH_UNIT_SELECT)).not.toContain(k);
    }
    expect(kolom(INSURER_BATCH_UNIT_SELECT)).toEqual(expect.arrayContaining(['chassis_no', 'engine_no', 'coverage_start_date', 'total_premium']));
  });
  it('unit adalah salinan berisi kolom yang dikenal saja', () => {
    const u = toInsurerBatchUnit(baris);
    for (const k of TERTUTUP) expect(u).not.toHaveProperty(k);
    expect(u).toMatchObject({ nasabah_name: 'Budi Contoh', chassis_no: 'MHC1', sum_insured: 250_000_000, coverage_end_date: null });
    expect(u.addons).toEqual({ flood: true, tplLimit: 50_000_000 });
  });
  it('perluasan dengan bentuk asing diabaikan', () => {
    expect(pickBatchAddons(null)).toEqual({});
    expect(pickBatchAddons(['flood'])).toEqual({});
    expect(pickBatchAddons({ flood: 'true', tplLimit: 'abc' })).toEqual({});
  });
});

describe('gateway', () => {
  const b2b = src('supabase/functions/data-gateway/actions/b2bBulk.ts');
  const unit = b2b.slice(b2b.indexOf("case 'insurer_list_batch_units'"), b2b.indexOf("case 'insurer_bulk_request_upload_url'"));
  it('unit hanya untuk asuransi pemilik batch, setelah dibayar, dengan batas permintaan', () => {
    expect(unit).toContain('findInsurerAuthToken(db, token)');
    expect(unit).toContain('batch.insurer_id !== authToken.insurer_id');
    expect(unit).toContain("['PAID', 'ISSUED'].includes(batch.status)");
    expect(unit).toContain('checkRateLimit(`insurer:');
    expect(unit).not.toContain("select('*')");
  });
  it('klien diberi tahu saat asuransi ditugaskan', () => {
    const tugas = b2b.slice(b2b.indexOf("case 'admin_b2b_bulk_assign_insurer'"), b2b.indexOf("case 'insurer_list_bulk_batches'"));
    expect(tugas).toContain("from('sp_notifications').insert");
    expect(tugas).toContain('agent_id: data.client_id');
    expect(tugas).not.toContain('commercial_body');
  });
  it('menolak satu penawaran tidak menutup pengajuan yang masih punya penawaran lain', () => {
    const putus = b2b.slice(b2b.indexOf("case 'b2b_decide_quote'"), b2b.indexOf("case 'admin_b2b_bulk_request_upload_url'"));
    expect(putus).toContain("if ((menunggu ?? 0) > 0) submissionStatus = 'QUOTED'");
    expect(putus).toContain('.update({ status: submissionStatus');
  });
});

describe('hasil penawaran asuransi sendiri', () => {
  it('hanya penugasan miliknya, dan yang terbaru bila lebih dari satu', () => {
    const hasil = ownQuoteByAssignment([
      { assignment_id: 'a1', status: 'ACCEPTED', premium_amount: 20, created_at: '2026-12-02T00:00:00Z' },
      { assignment_id: 'a1', status: 'REJECTED', premium_amount: 10, created_at: '2026-12-01T00:00:00Z' },
      { assignment_id: 'milik-lain', status: 'PENDING', premium_amount: 5 },
      { assignment_id: null, status: 'PENDING', premium_amount: 5 },
    ], ['a1']);
    expect([...hasil.keys()]).toEqual(['a1']);
    expect(hasil.get('a1')).toMatchObject({ status: 'ACCEPTED', premium_amount: 20, valid_until: null });
  });
});

describe('portal', () => {
  const jawab = (status: number, isi: unknown) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => isi }));
  it('server lama terbaca sebagai belum tersedia, gangguan tetap gangguan', async () => {
    jawab(401, { error: 'Unauthorized: missing bearer token' });
    await expect(listInsurerBatchUnits('t', 'b')).resolves.toBeNull();
    jawab(400, { error: 'Unknown action: insurer_list_batch_units' });
    await expect(listInsurerBatchUnits('t', 'b')).resolves.toBeNull();
    jawab(410, { error: 'Token expired' });
    await expect(listInsurerBatchUnits('t', 'b')).rejects.toThrow('Token expired');
    jawab(200, { data: [toInsurerBatchUnit(baris)] });
    await expect(listInsurerBatchUnits('t', 'b')).resolves.toHaveLength(1);
  });
  it('file unduhan aman dari rumus Excel', () => {
    const u = { ...toInsurerBatchUnit(baris), nasabah_name: '=HYPERLINK("x")' } as unknown as InsurerBatchUnit;
    const [kepala, isi] = csvUnitAsuransi([u]).split('\n');
    expect(kepala.split(',')).toContain('Nomor rangka');
    expect(isi).toContain(`"'=HYPERLINK(""x"")"`);
    expect(isi).toContain('Banjir, Tanggung jawab pihak ketiga Rp 50.000.000');
  });
});
