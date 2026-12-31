import { describe, expect, it } from 'vitest';
import { cocokkan, kelompokkan, SKOR_YAKIN, type BarisBank, type Butir } from '../../supabase/functions/_shared/accounting/cocok';

const opsi = { batasBiaya: 500_000, asuransi: ['Asuransi Contoh Raya'], rekeningLain: [{ last4: '5678' }] };
const b = (id: string, amount: number, desc: string, date = '2027-01-10'): BarisBank => ({ id, amount, desc, date });
const x = (id: string, nilai: number, p: Partial<Butir> = {}): Butir => ({ id, akun: '1140', arah: 'MASUK', nilai, tanggal: '2027-01-10', ...p });
const satu = (l: BarisBank, i: Butir[]) => cocokkan([l], i, opsi)[0];

describe('pengelompokan', () => {
  it.each([['BIAYA ADM BULANAN', -15000, 'BIAYA_BANK'], ['BUNGA', 1200, 'BUNGA'], ['PAJAK BUNGA', -240, 'PAJAK_BUNGA'], ['XENDIT SETTLEMENT', 5e6, 'PENYEDIA'], ['TRSF KE ASURANSI CONTOH RAYA', -5e6, 'ASURANSI'], ['MPN G3 KODE BILLING', -1e6, 'PAJAK'], ['GAJI JANUARI', -1e7, 'GAJI'], ['PB PINDAH DANA 0005678', -1e6, 'PINDAH'], ['ORD-AB12CD34 LUNAS', 1e6, 'PREMI'], ['TRSF SITI', 1e6, 'LAIN']] as const)('%s', (d, n, k) => expect(kelompokkan(b('1', n, d), opsi)).toBe(k));
});

describe('pencocokan', () => {
  it('nilai, tanggal, dan nama yang sama dianggap yakin, dengan alasannya', () => {
    const s = satu(b('1', 3_485_000, 'TRSF CR BUDI SANTOSO'), [x('p', 3_485_000, { nama: ['Budi Santoso'] })]).suggestion!;
    expect(s.skor).toBeGreaterThanOrEqual(SKOR_YAKIN);
    expect(s.butir).toEqual([{ id: 'p', amount: 3_485_000 }]);
    expect(s.alasan).toContain('Nilainya sama persis'); expect(s.alasan).toContain('Namanya tertulis di keterangan');
  });
  it('nilai sama saja tidak pernah cukup untuk disebut yakin', () => {
    const s = satu(b('1', 3_485_000, 'TRSF CR'), [x('p', 3_485_000)]).suggestion;
    expect(s === null || s.skor < SKOR_YAKIN).toBe(true);
  });
  it('dua calon yang sama kuat tidak ditebak', () => {
    const s = satu(b('1', 1_000_000, 'TRSF CR BUDI'), [x('p', 1_000_000, { nama: ['Budi'] }), x('q', 1_000_000, { nama: ['Budi'] })]).suggestion!;
    expect(s.skor).toBeLessThanOrEqual(70); expect(s.alasan.join()).toContain('kemungkinan lain');
  });
  it('uang masuk tidak pernah dipasangkan ke catatan uang keluar', () => {
    expect(satu(b('1', 1_000_000, 'TRSF BUDI'), [x('p', 1_000_000, { arah: 'KELUAR', akun: '1190', nama: ['Budi'] })]).suggestion).toBeNull();
  });
  it('kurang bayar tidak dianggap cocok', () => {
    expect(satu(b('1', 3_000_000, 'TRSF BUDI'), [x('p', 3_485_000, { nama: ['Budi'] })]).suggestion).toBeNull();
    expect(satu(b('1', 3_490_000, 'TRSF BUDI'), [x('p', 3_485_000, { nama: ['Budi'] })]).suggestion).toBeNull();
  });
  it('pencairan gabungan penyedia dipecah ke pembayarannya, selisihnya biaya', () => {
    const s = satu(b('1', 8_991_000, 'XENDIT SETTLEMENT', '2027-01-12'), [x('a', 4_000_000, { akun: '1130' }), x('c', 5_000_000, { akun: '1130', tanggal: '2027-01-11' }), x('d', 700_000, { akun: '1130', tanggal: '2027-01-12' })]).suggestion!;
    expect(s.butir.map((i) => i.id)).toEqual(['a', 'c']); expect(s.selisih).toBe(9000);
  });
  it('satu setoran untuk beberapa polis asuransi yang sama', () => {
    const k = { arah: 'KELUAR' as const, akun: '1190', asuransi: 'Asuransi Contoh Raya' };
    const s = satu(b('1', -7_000_000, 'TRSF KE ASURANSI CONTOH RAYA'), [x('a', 3_000_000, k), x('c', 4_000_000, k)]).suggestion!;
    expect(s.butir).toHaveLength(2); expect(s.skor).toBeGreaterThanOrEqual(SKOR_YAKIN);
  });
  it('satu catatan hanya dipakai satu mutasi', () => {
    const h = cocokkan([b('1', 1_000_000, 'BUDI SANTOSO'), b('2', 1_000_000, 'TRSF')], [x('p', 1_000_000, { nama: ['Budi Santoso'] })], opsi);
    expect(h.filter((s) => s.suggestion?.butir.some((i) => i.id === 'p'))).toHaveLength(1);
    expect(h[0].suggestion?.butir[0].id).toBe('p');
  });
  it('biaya bank yang besar tidak dibukukan sebagai biaya kecil', () => {
    expect(satu(b('1', -5_000_000, 'BIAYA ADM'), []).suggestion).toBeNull();
    expect(satu(b('1', -15_000, 'BIAYA ADM'), []).suggestion?.aksi).toBe('BIAYA_BANK');
  });
  it('catatan yang lama atau dari masa depan tidak diambil', () => {
    expect(satu(b('1', 1_000_000, 'BUDI', '2027-06-10'), [x('p', 1_000_000, { nama: ['Budi'] })]).suggestion).toBeNull();
    expect(satu(b('1', 1_000_000, 'BUDI', '2027-01-01'), [x('p', 1_000_000, { nama: ['Budi'] })]).suggestion).toBeNull();
  });
  it('seribu mutasi terhadap dua ribu catatan tetap selesai dalam hitungan detik', () => {
    const catatan = Array.from({ length: 2000 }, (_, i) => x(`p${i}`, 1_000_000 + i * 1000, { nama: [`Nasabah Contoh ${i}`] }));
    const mulai = performance.now();
    const h = cocokkan(Array.from({ length: 1000 }, (_, i) => b(`${i}`, 1_000_000 + i * 1000, `TRSF NASABAH CONTOH ${i}`)), catatan, opsi);
    expect(h).toHaveLength(1000); expect(performance.now() - mulai).toBeLessThan(8000);
  }, 20_000);
});
