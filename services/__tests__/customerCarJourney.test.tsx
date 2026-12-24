// Pembelian mobil nasabah dari layar pertama sampai terkirim.
//
// Payload create_policy_order: // fixtures/customerCarPayload.golden.json direkam dari wizard sebelum desain
// ulang (v2.73.0) dengan skenario yang sama. Tampilan boleh berubah; yang
// dikirim ke server tidak.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ gateway: vi.fn(), override: {} as Record<string, unknown>, verdict: { current: 'CLEAN' as string }, attach: vi.fn() }));
vi.mock('../db', async (orig) => ({
  ...(await orig() as object),
  callGateway: h.gateway,
  callPublicGateway: vi.fn().mockResolvedValue({ data: { online_payment: false } }),
}));
vi.mock('../promoCodeService', async (orig) => ({
  ...(await orig() as object),
  validatePromoCode: async (code: string) => ({ valid: true, code, discountType: 'PERCENT', discountValue: 10 }),
}));
vi.mock('../geminiService', async (orig) => ({
  ...(await orig() as object),
  validateVehiclePhoto: async () => ({ valid: true, issue: '' }),
  compressImageBase64: async (s: string) => s,
}));
vi.mock('../surveyPhotoMeta', async (orig) => ({
  ...(await orig() as object),
  readSurveyPhotoFile: async (f: File) => ({ dataUrl: `data:image/png;base64,${btoa(f.name)}`, meta: {} }),
}));
vi.mock('../pathyVision', () => ({
  pathyAnalyzeVehiclePhotos: async () => ({
    success: true, score: h.verdict.current === 'CLEAN' ? 96 : 0, auditVerdict: h.verdict.current === 'CLEAN' ? 'APPROVED' : 'REVIEW_REQUIRED',
    summary: 'Foto diperiksa', detailedIssues: [{ part: 'Bumper', description: 'Lecet', severity: 'Minor' }],
  }),
}));
vi.mock('../stnkOcr', () => ({
  extractStnkOcr: async () => ({
    ok: true, status: 'OK', confidence: 0.9, ownerName: 'BUDI', plate: 'B 1234 SPT', brand: 'Toyota', model: 'ALL NEW AVANZA 1.3 E CVT', color: 'PUTIH',
    year: 2024, vin: 'MHFAB8GS0M0123456', engineNo: '1NRF123456', validation: { plate: true, vin: true, year: true, brand: true, model: true }, source: 'stnk-ocr-edge',
  }),
}));
vi.mock('../orderDocuments', () => ({ attachOrderDocuments: h.attach }));

import CarInsuranceWizard from '../../components/CarInsuranceWizard';
import { Language } from '../../types';
import { ui } from './helpers/customerCarUi';

const GOLDEN = join(__dirname, 'fixtures/customerCarPayload.golden.json');
const ADMIN_PRICE = 250_000_000;
const insurer = (id: string, name: string, code: string, sort: number, x: Record<string, unknown> = {}) => ({
  id: `prod-${id}`, insurer_id: `ins-${id}`, product_type: 'CAR', vehicle_coverage: 'ALL', max_vehicle_age_years: 15,
  base_commission_rate: 0.25, max_discount_rate: 0.25, coin_rate: 0, stamp_duty: 10000, policy_cost: 50000,
  authorized_garage_rate: 0, authorized_garage_max_age_years: 5, is_active: true, uw_rules: null,
  sp_insurers: { id: `ins-${id}`, name, code, logo_url: null, is_active: true, sort_order: sort }, ...x,
});
const products = [
  insurer('oona', 'OONA Insurance', 'OONA', 1),
  insurer('tugu', 'Asuransi Tugu Pratama', 'TUGU', 2, {
    policy_cost: 35000, stamp_duty: 20000, base_commission_rate: 0.2, max_discount_rate: 0.08,
    uw_rules: { age_loadings: [{ vehicle_class: 'ALL', from_age: 1, to_age: 15, rate_pct: 5, per_year: false }] },
  }),
  insurer('zai', 'Zurich Asuransi Indonesia', 'ZAI', 3, { uw_rules: { refer_sum_insured_above: 200_000_000 } }),
];
const tier = { id: 't', code: 'STANDARD', name: 'Standard', rank: 0, coin_bonus_rate: 0.05, is_default: true, is_active: true, benefits: {} };

const orders = () => h.gateway.mock.calls.filter(([a]) => a === 'create_policy_order').map(([, p]) => JSON.parse(JSON.stringify(p)));

const kyc = async () => {
  ui.kyc({ name: 'budi contoh', ktp: '3174011203900001', phone: '081200000000', email: 'budi@contoh.co.id', address: 'jalan contoh 1' });
};
const photos = async () => {
  await ui.photos(['front', 'back', 'right', 'left', 'interior']);
  await ui.analyze();
};
const start = async (user: Record<string, unknown> = { verified: true }) => {
  render(<CarInsuranceWizard onComplete={() => {}} currentUser={{ id: 'u-1', name: 'Budi', email: 'budi@contoh.co.id', role: 'CUSTOMER', ...user }} lang={Language.ID} />);
  await act(async () => { await Promise.resolve(); });
};

beforeEach(() => {
  // Tanggal tetap: harga, tahun, dan tanggal mulai tidak ikut berubah dengan hari uji.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T03:00:00Z') });
  localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  window.scrollTo = (() => {}) as never;
  h.verdict.current = 'CLEAN';
  h.attach.mockReset().mockResolvedValue({ failed: [] });
  h.override = {};
  h.gateway.mockReset().mockImplementation(async (action: string, p: any) => {
    if (action in h.override) { const o = h.override[action]; return typeof o === 'function' ? o(p) : o; }
    if (action === 'list_purchasable_insurer_products') return { data: products };
    if (action === 'get_tier_definitions') return { data: [tier] };
    if (action === 'get_my_tier_progress') return { data: { currentTier: tier, nextTier: null, policiesCount: 0, totalPremium: 0 } };
    if (action === 'create_policy_order') return { data: { ...p, id: 'o-1', order_number: 'SP-2026-00001' } };
    return { data: null };
  });
  vi.stubGlobal('Image', class { width = 1200; height = 900; onload?: () => void; set src(_: string) { setTimeout(() => this.onload?.(), 0); } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, unknown>;
const check = (name: string) => {
  const sent = orders();
  expect(sent).toHaveLength(1);
  expect(golden[name]).toBeTruthy();
  expect(sent[0]).toEqual(golden[name]);
};

describe('payload pesanan mobil nasabah sama dengan sebelum desain ulang', () => {
  it('pilihan bawaan, harga dari daftar', async () => {
    await start();
    ui.vehicle({ brand: 'Toyota', model: /AVANZA/i, plate: 'B 1234 SPT', vin: 'MHFAB8GS0M0123456', engine: '1NRF123456' });
    await ui.next(); await ui.next();
    await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.next(); await ui.submit();
    check('bawaan');
  }, 60_000);

  it('TLO dengan semua perluasan, loading usia, leasing, listrik, promo', async () => {
    await start();
    ui.use('CORPORATE'); ui.toggle('ev'); ui.toggle('leasing'); ui.leasing('BCA Finance');
    ui.vehicle({ brand: 'Toyota', model: /AVANZA/i, year: 2022, price: String(ADMIN_PRICE), plate: 'L 77 AB', vin: 'MHFAB8GS0M0123456', engine: '1NR-F9' });
    await ui.next();
    ui.coverage('TLO'); ui.tpl(25_000_000);
    for (const id of ['authorized', 'flood', 'earthquake', 'srcc', 'terrorism'] as const) ui.extra(id);
    await ui.next(); await ui.insurer('Asuransi Tugu Pratama');
    await ui.back(); await ui.promo('HEMAT10'); await ui.next(); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.next(); await ui.submit();
    check('tlo-lengkap');
  }, 60_000);

  it('mobil baru OONA tiga tahun, mulai minggu depan, foto perlu ditinjau', async () => {
    h.verdict.current = 'REVIEW';
    await start();
    ui.toggle('new'); ui.bstk('2026-12-20');
    ui.vehicle({ brand: 'Toyota', model: /AVANZA/i, price: '1250000000', plate: 'D 9 ZZZ', vin: 'MHFAB8GS0M0123456', engine: 'ABC1' });
    await ui.next(); ui.tpl(50_000_000); ui.extra('flood'); await ui.next();
    await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next();
    ui.period('2026-12-31', 3); await ui.next();
    await photos(); await ui.next(); await ui.submit();
    check('mobil-baru-tinjau');
  }, 60_000);

  it('asuransi yang perlu persetujuan tetap lewat jalur persetujuan', async () => {
    await start();
    ui.use('CORPORATE');
    ui.vehicle({ brand: 'Toyota', model: /AVANZA/i, year: 2024, price: '300000000', plate: 'BK 1 A', vin: '', engine: '' });
    await ui.next(); ui.extra('srcc'); await ui.next();
    await ui.insurer('Zurich Asuransi Indonesia'); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.submit();
    check('asuransi-refer');
  }, 60_000);
});

const avanza = { brand: 'Toyota', model: /AVANZA/i, plate: 'B 1234 SPT', vin: 'MHFAB8GS0M0123456', engine: '1NRF123456' };
const page = () => document.body.textContent ?? '';
const toInsurers = async () => { ui.vehicle(avanza); await ui.next(); await ui.next(); };

describe('syarat akun mengikuti server, bukan aturan verifikasi agen', () => {
  // Setelah login baru, sesi lama tidak punya `verified`; dulu nasabah tertahan di sini.
  it.each([[{}], [{ verified: false }], [{ verified: null }]])('nasabah dengan sesi %o bisa memilih asuransi dan mengirim', async (session) => {
    await start(session);
    await toInsurers();
    expect(page()).not.toMatch(/verifikasi agen/i);
    await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.next(); await ui.submit();
    expect(orders()).toHaveLength(1);
  }, 60_000);

  it('akun yang memang ditolak server diberi tahu sejak awal, dan alasan server tampil saat dikirim', async () => {
    h.override.get_my_profile = { data: { trust_tier: 0, trust_can_order: false, trust_reasons: ['Email belum dikonfirmasi.'] } };
    h.override.create_policy_order = { error: 'Email belum dikonfirmasi. Selesaikan verifikasi akun dulu untuk memakai fitur ini. Fitur lain tetap bisa dipakai.' };
    await start();
    expect(await screen.findByText('Akun belum bisa mengirim pengajuan')).toBeTruthy();
    await toInsurers(); await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.next(); await ui.submit();
    expect((await screen.findByRole('alert')).textContent).toContain('Selesaikan verifikasi akun');
  }, 60_000);
});

describe('yang dilihat nasabah', () => {
  it('daftar asuransi: tanpa koin, komisi, atau rating karangan', async () => {
    await start(); await toInsurers();
    await screen.findByText('OONA Insurance');
    expect(page()).not.toMatch(/koin|komisi|rating|maks\. diskon|bandingkan/i);
    for (const name of ['OONA Insurance', 'Asuransi Tugu Pratama', 'Zurich Asuransi Indonesia']) expect(page()).toContain(name);
    fireEvent.click(screen.getByRole('button', { name: 'Lihat rincian OONA Insurance' }));
    expect(page()).toContain('Tarif OJK 2,19%');
  });

  it('potongan promo disebut kode promo, bukan komisi agen', async () => {
    await start(); await toInsurers(); await ui.insurer('OONA Insurance');
    await ui.back(); await ui.promo('HEMAT10'); await ui.next();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat rincian OONA Insurance' }));
    expect(page()).toContain('Diskon kode promo');
    expect(page()).not.toMatch(/komisi/i);
  });

  it('kode promo sebelum memilih asuransi: total di layar, payload dan tagihan sama', async () => {
    await start(); ui.vehicle(avanza); await ui.next();
    await ui.promo('HEMAT10');
    expect(page()).toContain('tergantung asuransi yang Anda pilih');
    await ui.next(); await ui.insurer('Asuransi Tugu Pratama'); await ui.next();
    await kyc(); await ui.next(); await ui.next();
    await photos(); await ui.next(); await ui.next(); await ui.submit();
    const [sent] = orders();
    const gross = ['base_premium', 'addon_premium', 'admin_fee', 'stamp_duty', 'application_fee', 'delivery_fee'].reduce((n, k) => n + (sent[k] ?? 0), 0);
    // Kode 10%, batas produk ini 8%. Rumus server: jumlah semua komponen x tarif.
    expect(sent.discount_amount).toBe(Math.round(gross * 0.08));
    expect(sent.total_premium).toBe(gross - sent.discount_amount);
  }, 60_000);

  it('gagal memuat, coba lagi, lalu kosong', async () => {
    h.override.list_purchasable_insurer_products = { error: 'putus' };
    await start(); await toInsurers();
    await screen.findByText('Daftar asuransi belum bisa dimuat');
    h.override.list_purchasable_insurer_products = { data: [] };
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    await screen.findByText('Belum ada asuransi untuk pilihan ini');
  });

  it('harga mobil kosong: diarahkan mengisi, bukan disebut tidak ada asuransi', async () => {
    await start(); await ui.next(); await ui.next();
    expect(page()).toContain('Harga mobil belum diisi');
    expect(page()).not.toContain('Belum ada asuransi');
  });

  it('selalu satu tombol Lanjut, dan langkah terakhir menyebut petunjuk pembayaran', async () => {
    await start(); await toInsurers(); await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next(); await ui.next(); await photos(); await ui.next();
    expect(screen.getAllByRole('button', { name: /lanjut/i })).toHaveLength(1);
    await ui.next();
    expect(page()).toContain('Petunjuk pembayaran dikirim terpisah');
    expect(page()).toContain('Perlindungan berlaku setelah polis terbit');
    expect(orders()).toHaveLength(0);
  }, 60_000);

  it('dokumen gagal diarsipkan: layar tidak menyebutnya tersimpan', async () => {
    h.attach.mockRejectedValue(new Error('putus'));
    await start(); await toInsurers(); await ui.insurer('OONA Insurance'); await ui.next();
    await kyc(); await ui.next(); await ui.next(); await photos(); await ui.next(); await ui.next(); await ui.submit();
    await waitFor(() => expect(page()).toContain('Foto dan dokumen belum tersimpan'));
  }, 60_000);
});

it('STNK yang dibaca di langkah pertama tidak diminta lagi di langkah foto', async () => {
  await start();
  fireEvent.change(screen.getByLabelText('Foto STNK'), { target: { files: [new File(['stnk'], 'stnk.jpg', { type: 'image/jpeg' })] } });
  await screen.findByText('STNK terbaca');
  expect((screen.getByLabelText('Plat nomor') as HTMLInputElement).value).toBe('B 1234 SPT');
  await ui.next(); await ui.next(); await ui.insurer('OONA Insurance'); await ui.next();
  await kyc(); await ui.next(); await ui.next();
  expect(screen.getByRole('button', { name: 'Ganti foto STNK' })).toBeTruthy();
  await photos(); await ui.next(); await ui.next(); await ui.submit();
  await waitFor(() => expect(h.attach).toHaveBeenCalledTimes(1));
  expect(h.attach.mock.calls[0][0].stnkDataUrl).toMatch(/^data:image/);
}, 60_000);

describe('melanjutkan pembelian yang belum selesai', () => {
  const draft = (step: number) => localStorage.setItem('SUREPATH_CAR_WIZARD_PROGRESS', JSON.stringify({
    savedAt: Date.now(), step,
    vehicle: { brand: 'Toyota', model: 'ALL NEW AVANZA 1.3 E CVT', year: 2024, price: 250_000_000, manualPrice: true, plate: 'B 1 A', vin: '', engine: '', region: '2' },
    uwProfile: { useCategory: 'RENTAL' },
  }));

  it('kembali paling jauh ke pilih asuransi, karena asuransi dan data diri tidak disimpan', async () => {
    draft(4);
    await start();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pilih asuransi');
    await ui.insurer('OONA Insurance'); await ui.back(); await ui.back();
    expect((screen.getByLabelText('Dipakai untuk apa') as HTMLSelectElement).value).toBe('RENTAL');
  });
});
