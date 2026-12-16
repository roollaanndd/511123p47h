import { describe, it, expect, vi } from 'vitest';

vi.mock('../db', () => ({ callGateway: vi.fn(), supabase: {} }));

import { buildSppaModel, readInsured, readVehicle, readDeclarations, SPPA_DECLARATIONS } from '../sppaPdf';
import {
  buildFullOrderColumns,
  buildFullOrderReportSpec,
  buildSummaryOrderReportSpec,
  orderDocumentUrl,
  type ExportableOrder,
} from '../orderExport';
import { buildPolicyReportCsv, sanitizeSpreadsheetCell } from '../policyReportExport';

const legacyOrder: ExportableOrder = {
  order_number: 'SP-ORD-0001',
  client_name: 'Budi Santoso',
  client_ktp: '3171000000000001',
  client_phone: '081200000001',
  client_email: 'budi@example.com',
  product_name: 'Auto Comprehensive',
  insurer_name: 'Asuransi Contoh',
  vehicle_type: 'CAR',
  coverage_type: 'COMPREHENSIVE',
  sum_insured: 200_000_000,
  ojk_rate: 0.0282,
  base_premium: 5_640_000,
  admin_fee: 50_000,
  stamp_duty: 10_000,
  total_premium: 5_700_000,
  vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2022, plate: 'B 1234 XYZ', chassis: 'MHF123', engine: '1NR456', usage: 'PRIVATE' },
  created_at: '2026-12-01T03:00:00Z',
};

const newOrder: ExportableOrder = {
  ...legacyOrder,
  order_number: 'SP-ORD-0002',
  start_date: '2026-12-20',
  end_date: '2027-12-20',
  discount_amount: 100_000,
  discount_rate: 0.05,
  total_premium: 5_600_000,
  vehicle_details: {
    make: 'Honda', model: 'HR-V', year: 2025, color: 'Hitam', plate: 'B 9 ABC',
    chassis_number: 'MRHNEW1', engine_number: 'L15NEW1',
    chassis: 'OLDCH', engine: 'OLDEN',
    uw: { use_category: 'PRIVATE', is_brand_new: true, bstk_date: '2026-11-30', leasing_company: 'BCA Finance' },
    insured: {
      name: 'Siti Rahma', nik: '3171000000000002', phone: '081299999999', email: 'siti@example.com',
      birth_date: '1990-05-01', occupation: 'Karyawan swasta', address: 'Jl. Melati 1', city: 'Jakarta Selatan', postal_code: '12345',
    },
    declarations: {
      private_use: true, not_ride_hailing_or_rental: true, no_existing_damage: true,
      no_running_claims: false, info_true: true, accepted_at: '2026-12-16T08:00:00Z',
    },
  },
};

describe('buildSppaModel', () => {
  it('falls back to order columns for old orders without insured or declarations', () => {
    const ins = readInsured(legacyOrder);
    expect(ins.name).toBe('Budi Santoso');
    expect(ins.nik).toBe('3171000000000001');
    expect(ins.email).toBe('budi@example.com');
    expect(ins.address).toBe('-');
    const v = readVehicle(legacyOrder);
    expect(v.chassis).toBe('MHF123');
    expect(v.engine).toBe('1NR456');
    const dec = readDeclarations(legacyOrder);
    expect(dec.acceptedAt).toBeNull();
    expect(dec.items.every(d => !d.accepted)).toBe(true);
  });

  it('prefers insured KYC and chassis_number/engine_number on new orders', () => {
    const ins = readInsured(newOrder);
    expect(ins.name).toBe('Siti Rahma');
    expect(ins.nik).toBe('3171000000000002');
    expect(ins.city).toBe('Jakarta Selatan');
    const v = readVehicle(newOrder);
    expect(v.chassis).toBe('MRHNEW1');
    expect(v.engine).toBe('L15NEW1');
    expect(v.use).toBe('Pribadi / keluarga');
    expect(v.leasing).toBe('BCA Finance');
    expect(v.brandNew.startsWith('Ya')).toBe(true);
  });

  it('builds all sections, the five declarations and a safe filename', () => {
    const m = buildSppaModel(newOrder);
    expect(m.title).toBe('SURAT PERMINTAAN PENUTUPAN ASURANSI (SPPA)');
    expect(m.filename).toBe('SPPA-SP-ORD-0002.pdf');
    expect(m.sections.map(s => s.title)).toEqual([
      'Pemegang polis / tertanggung', 'Kendaraan', 'Pertanggungan', 'Order & mitra',
    ]);
    expect(m.declarations).toHaveLength(SPPA_DECLARATIONS.length);
    expect(m.declarations.find(d => d.key === 'no_running_claims')?.accepted).toBe(false);
    expect(m.declarationsAcceptedAt).toBe('2026-12-16T08:00:00Z');
    const periode = m.sections[2].fields.find(f => f.label === 'Periode')?.value ?? '';
    expect(periode).toContain('2026');
    expect(periode).toContain('2027');
    // Catatan diskon internal (komisi agen) tidak masuk ke SPPA.
    expect(m.premiumLines.some(l => /komisi/i.test(l.label))).toBe(false);
    expect(m.premiumLines.some(l => l.value.startsWith('- Rp'))).toBe(true);
  });

  it('strips unsafe characters from the order number in the filename', () => {
    const m = buildSppaModel({ ...legacyOrder, order_number: '../SP/1 2' });
    expect(m.filename).toBe('SPPA-SP12.pdf');
  });
});

describe('orderExport', () => {
  it('fills KYC and vehicle columns with fallbacks for old orders', () => {
    const cols = buildFullOrderColumns({ audience: 'insurer' });
    const get = (h: string, o: ExportableOrder) => cols.find(c => c.header === h)!.value(o, 0);
    expect(get('Nama Tertanggung', legacyOrder)).toBe('Budi Santoso');
    expect(get('No. Rangka', legacyOrder)).toBe('MHF123');
    expect(get('No. Rangka', newOrder)).toBe('MRHNEW1');
    expect(get('Alamat', legacyOrder)).toBe('');
    expect(get('Periode Mulai', newOrder)).toBe('2026-12-20');
    expect(get('Pernyataan 4', newOrder)).toBe('Tidak');
    expect(get('Pernyataan 1', newOrder)).toBe('Ya');
  });

  it('keeps commission and agent columns out of the insurer export', () => {
    const insurer = buildFullOrderColumns({ audience: 'insurer' }).map(c => c.header);
    const admin = buildFullOrderColumns({ audience: 'admin' }).map(c => c.header);
    expect(insurer).not.toContain('Komisi');
    expect(insurer).not.toContain('Agen / Mitra');
    expect(admin).toContain('Komisi');
  });

  it('neutralises formula injection in exported rows', () => {
    const evil: ExportableOrder = {
      ...newOrder,
      vehicle_details: { ...newOrder.vehicle_details, insured: { ...(newOrder.vehicle_details as any).insured, name: '=HYPERLINK("http://x")' } },
    };
    const spec = buildFullOrderReportSpec([evil], { audience: 'admin', filenameBase: 'x', title: 'x' });
    const csv = buildPolicyReportCsv(spec);
    expect(csv).not.toMatch(/,=HYPERLINK/);
    const cell = spec.columns.find(c => c.header === 'Nama Tertanggung')!.value(evil, 0);
    expect(String(sanitizeSpreadsheetCell(cell)).startsWith("'")).toBe(true);
  });

  it('summary spec uses fewer columns for PDF', () => {
    const opts = { audience: 'admin' as const, filenameBase: 'x', title: 'x' };
    expect(buildSummaryOrderReportSpec([newOrder], opts).columns.length)
      .toBeLessThan(buildFullOrderReportSpec([newOrder], opts).columns.length);
  });

  it('builds a storage path the document resolver understands', () => {
    expect(orderDocumentUrl({ id: '1', doc_type: 'KTP', bucket: 'order-docs', path: 'SP-1/ktp.jpg' }))
      .toBe('/storage/v1/object/order-docs/SP-1/ktp.jpg');
    expect(orderDocumentUrl({ id: '2', doc_type: 'STNK', url: 'https://x/y' })).toBe('https://x/y');
  });
});
