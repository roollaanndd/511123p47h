// Pembacaan mutasi bank: semua nama, nomor, dan nilai di sini karangan.
import { describe, expect, it } from 'vitest';
import { angkaUang, bacaCsv, bacaMutasi, GalatMutasi, periodeMutasi, tabelDariPdf, tanggalMutasi, type KataPdf } from '../../supabase/functions/_shared/accounting/mutasi';
import { samarkan } from '../../supabase/functions/_shared/accounting/samar';

const kode = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof GalatMutasi ? e.kode : String(e); } return 'lolos'; };

describe('angka uang', () => {
  it.each([['1.234.567,89', 1234567.89], ['1,234,567.89', 1234567.89], ['1234567', 1234567], ['5.000', 5000], ['5,000', 5000], ['0,50', 0.5], ['(5.000,00)', -5000], ['-5,000.00', -5000], ['Rp 12.500', 12500], ['1.234.567', 1234567], ['', null], ['0000', 0], ['12/01', null], ['1.23.4', null], ['ABC', null]])('%s', (t, n) => expect(angkaUang(t)).toBe(n));
});

describe('tanggal dan periode', () => {
  it('membaca bentuk yang dipakai bank di Indonesia', () => {
    expect(tanggalMutasi('05/01/2027')).toBe('2027-01-05');
    expect(tanggalMutasi('05 Jan 2027')).toBe('2027-01-05');
    expect(tanggalMutasi('05-Agu-27')).toBe('2027-08-05');
    expect(tanggalMutasi('2027-01-05 10:22:01')).toBe('2027-01-05');
    expect(tanggalMutasi('31/02/2027')).toBeNull();
    expect(tanggalMutasi('Saldo')).toBeNull();
  });
  it('mengisi tahun dari periode, termasuk yang melewati tahun baru', () => {
    const p = { from: '2026-12-15', to: '2027-01-14' };
    expect(tanggalMutasi('28/12', p)).toBe('2026-12-28');
    expect(tanggalMutasi('03/01', p)).toBe('2027-01-03');
    expect(kode(() => tanggalMutasi('03/01'))).toBe('TAHUN_TIDAK_ADA');
  });
  it('membaca periode', () => {
    expect(periodeMutasi('PERIODE : FEBRUARI 2028')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodeMutasi('Periode 01/01/2027 - 31/01/2027')).toEqual({ from: '2027-01-01', to: '2027-01-31' });
  });
});

const BCA = `Informasi Rekening - Mutasi Rekening KlikBCA Bisnis
No. rekening : 000-123-4567
Nama : PT CONTOH SAJA
Periode : 01/01/2027 - 05/01/2027
Tanggal Transaksi,Keterangan,Cabang,Jumlah,Saldo
02/01/2027,"TRSF E-BANKING CR 0201 BUDI CONTOH","0000","3,485,000.00 CR","13,485,000.00"
02/01/2027,"BIAYA ADM","0000","15,000.00 DB","13,470,000.00"
05/01/2027,"TRSF E-BANKING DB
ASURANSI CONTOH","0000","3,000,000.00 DB","10,470,000.00"
Saldo Awal,=,"10,000,000.00"
Saldo Akhir,=,"10,470,000.00"
`;

describe('CSV bank', () => {
  it('membaca gaya BCA dengan penanda DB dan CR', () => {
    const h = bacaMutasi(bacaCsv(BCA));
    expect(h).toMatchObject({ bank: 'BCA', accountDigits: '0001234567', from: '2027-01-01', to: '2027-01-05', opening: 10_000_000, closing: 10_470_000 });
    expect(h.lines.map((l) => l.amount)).toEqual([3_485_000, -15_000, -3_000_000]);
    expect(h.lines[2].desc).toContain('ASURANSI CONTOH');
  });
  it('membaca kolom debet dan kredit terpisah, terbaru di atas', () => {
    const h = bacaMutasi(bacaCsv('Bank Mandiri;;;;\nTanggal;Keterangan;Debit;Kredit;Saldo\n03/01/2027;Biaya admin;5.000,00;;1.095.000,00\n03/01/2027;Setoran;;100.000,00;1.100.000,00\n02/01/2027;Awal;;1.000.000,00;1.000.000,00\n'));
    expect(h.bank).toBe('MANDIRI');
    expect(h.lines.map((l) => l.amount)).toEqual([1_000_000, 100_000, -5000]);
    expect(h.opening).toBe(0); expect(h.closing).toBe(1_095_000);
  });
  it('menolak bila satu angka saja berubah', () => {
    expect(kode(() => bacaMutasi(bacaCsv(BCA.replace('3,000,000.00 DB', '3,100,000.00 DB'))))).toBe('TIDAK_SEIMBANG');
    expect(kode(() => bacaMutasi(bacaCsv(BCA.replace('=,"10,470,000.00"', '=,"10,480,000.00"'))))).toBe('TIDAK_SEIMBANG');
  });
  it('menolak bila satu baris dihapus', () => {
    expect(kode(() => bacaMutasi(bacaCsv(BCA.replace(/02\/01\/2027,"BIAYA ADM".*\n/, ''))))).toBe('TIDAK_SEIMBANG');
  });
  it('menolak nilai tanpa tanggal, tabel tanpa kolom, dan berkas kosong', () => {
    expect(kode(() => bacaMutasi(bacaCsv(BCA.replace('02/01/2027,"BIAYA', '99/01/2027,"BIAYA'))))).toBe('TANGGAL_TIDAK_TERBACA');
    expect(kode(() => bacaMutasi([['Halo', 'dunia']]))).toBe('KOLOM_TIDAK_DIKENAL');
    expect(kode(() => bacaMutasi([]))).toBe('KOSONG');
    expect(kode(() => bacaMutasi(bacaCsv('Tanggal,Keterangan,Debit,Kredit\n01/01/2027,A,,5\n')))).toBe('SALDO_TIDAK_ADA');
  });
  it('rumus lembar kerja di keterangan tetap teks biasa', () => {
    const h = bacaMutasi(bacaCsv('Tanggal,Keterangan,Debit,Kredit,Saldo\n01/01/2027,"=HYPERLINK(""x"")",,5000,5000\n'));
    expect(h.lines[0].desc).toBe('=HYPERLINK("x")');
  });
});

/** PDF tiruan: kata dengan letaknya, seperti yang diberikan pembaca PDF. */
const kata = (hal: number, y: number, ...isi: Array<[number, string, number?]>): KataPdf[] => isi.map(([x, teks, w]) => ({ hal, x, y, w: w ?? teks.length * 5, teks }));
const kananke = (kanan: number, teks: string): [number, string] => [kanan - teks.length * 5, teks];
const PDF: KataPdf[] = [
  ...kata(1, 20, [40, 'BANK CENTRAL ASIA']), ...kata(1, 30, [40, 'NO. REKENING : 0001234567']), ...kata(1, 40, [40, 'PERIODE : JANUARI 2027']),
  ...kata(1, 60, [40, 'TANGGAL'], [100, 'KETERANGAN'], [300, 'CBG'], [370, 'MUTASI'], [500, 'SALDO']),
  ...kata(1, 75, [40, '01/01'], [100, 'SALDO'], [127, 'AWAL'], kananke(530, '10,000,000.00')),
  ...kata(1, 90, [40, '02/01'], [100, 'TRSF E-BANKING CR'], [300, '0000'], kananke(420, '3,485,000.00')), ...kata(1, 100, [100, 'BUDI CONTOH']),
  ...kata(1, 115, [40, '02/01'], [100, 'BIAYA ADM'], [300, '0000'], kananke(420, '15,000.00'), [424, 'DB'], kananke(530, '13,470,000.00')),
  ...kata(2, 20, [40, 'TANGGAL'], [100, 'KETERANGAN'], [300, 'CBG'], [370, 'MUTASI'], [500, 'SALDO']),
  ...kata(2, 35, [40, '05/01'], [100, 'TRSF E-BANKING DB'], [300, '0000'], kananke(420, '3,000,000.00'), [424, 'DB'], kananke(530, '10,470,000.00')),
  ...kata(2, 60, [40, 'SALDO AWAL :'], kananke(420, '10,000,000.00')), ...kata(2, 70, [40, 'MUTASI CR :'], kananke(420, '3,485,000.00')), ...kata(2, 80, [40, 'MUTASI DB :'], kananke(420, '3,015,000.00')), ...kata(2, 90, [40, 'SALDO AKHIR :'], kananke(420, '10,470,000.00')),
];

describe('PDF', () => {
  it('menyusun kata berposisi menjadi mutasi, lintas halaman', () => {
    const h = bacaMutasi(tabelDariPdf(PDF), { format: 'BCA_PDF' });
    expect(h).toMatchObject({ bank: 'BCA', format: 'BCA_PDF', accountDigits: '0001234567', from: '2027-01-01', to: '2027-01-31', opening: 10_000_000, closing: 10_470_000 });
    expect(h.lines).toHaveLength(3);
    expect(h.lines[0]).toMatchObject({ date: '2027-01-02', amount: 3_485_000 });
    expect(h.lines[0].desc).toContain('BUDI CONTOH');
    expect(h.lines[1].amount).toBe(-15_000);
  });
  it('kata yang hilang dari PDF membuat berkas ditolak, bukan salah baca', () => {
    expect(kode(() => bacaMutasi(tabelDariPdf(PDF.filter((k) => k.teks !== '15,000.00'))))).not.toBe('lolos');
    // Penanda DB hilang: saldo berjalan tetap menunjukkan uangnya keluar.
    expect(bacaMutasi(tabelDariPdf(PDF.filter((k) => !(k.teks === 'DB' && k.hal === 2)))).lines[2].amount).toBe(-3_000_000);
    // Penanda dan saldonya hilang bersama: tidak ada yang bisa memastikan arahnya.
    expect(kode(() => bacaMutasi(tabelDariPdf(PDF.filter((k) => !(k.hal === 2 && k.y === 35 && (k.teks === 'DB' || k.teks === '10,470,000.00'))))))).toBe('TIDAK_SEIMBANG');
  });
});

describe('penyamaran', () => {
  it('nama dan nomor tidak pernah lolos', () => {
    const s = samarkan('TRSF E-BANKING CR 0201/FTSCY/WS95031 BUDI SANTOSO 0812345678 PREMI');
    expect(s).not.toMatch(/BUDI|SANTOSO|\d/);
    expect(s).toContain('TRSF'); expect(s).toContain('PREMI');
  });
});
