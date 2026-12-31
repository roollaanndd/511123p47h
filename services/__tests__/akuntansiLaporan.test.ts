// Laba rugi, neraca, arus kas, dan umur utang dari saldo akun. Angka karangan.
import { describe, expect, it } from 'vitest';
import { labaRugi, laporanKas, neraca, neracaSaldo, umurPerAsuransi } from '../akuntansi/laporan';
import { geserBulan, hariIniWib, rentangBulan, rentangKuartal, rentangTahun } from '../akuntansi/periode';
import type { Bagian, JenisAkun, SaldoAkun } from '../akuntansi/tipe';

const akun = (code: string, kind: JenisAkun, section: Bagian, opening: number, debit: number, credit: number): SaldoAkun => ({ code, name: `Akun ${code}`, kind, section, opening, debit, credit, active: true, allow_manual: true });
/** Premi 1.000 masuk, 200 komisi diakui, 100 untuk mitra, sewa 30, bunga 5, pajak bunga 1. Saldo awal: kas 500 dan modal 480, laba lama 20. */
const buku = [
  akun('1111', 'ASET', 'KAS', 500, 1005, 31), akun('1210', 'ASET', 'PIUTANG', 0, 200, 0), akun('1590', 'ASET', 'ASET_TETAP', 0, 0, 0),
  akun('2120', 'KEWAJIBAN', 'TITIPAN', 0, 0, 1000), akun('2130', 'KEWAJIBAN', 'UTANG_MITRA', 0, 0, 100), akun('3110', 'EKUITAS', 'EKUITAS', -480, 0, 0),
  akun('4110', 'PENDAPATAN', 'PENDAPATAN_USAHA', -20, 0, 210), akun('4190', 'PENDAPATAN', 'PENDAPATAN_USAHA', 0, 10, 0), akun('5110', 'BEBAN', 'BEBAN_LANGSUNG', 0, 100, 0),
  akun('6210', 'BEBAN', 'BEBAN_OPERASIONAL', 0, 30, 0), akun('4910', 'PENDAPATAN', 'PENDAPATAN_LAIN', 0, 0, 5), akun('8120', 'BEBAN', 'PAJAK', 0, 1, 0),
];

describe('laba rugi', () => {
  it('memakai gerakan periodenya saja, dan potongan mengurangi pendapatan', () => {
    const l = labaRugi(buku);
    expect(l.pendapatan.jumlah).toBe(200);
    expect(l.pendapatan.baris.find((b) => b.kode === '4190')?.nilai).toBe(-10);
    expect([l.kotor, l.usaha, l.bersih]).toEqual([100, 70, 74]);
  });
  it('membandingkan dengan periode lalu tanpa menghilangkan akun yang kini nol', () => {
    const l = labaRugi([akun('4110', 'PENDAPATAN', 'PENDAPATAN_USAHA', 0, 0, 0)], [akun('4110', 'PENDAPATAN', 'PENDAPATAN_USAHA', 0, 0, 50)]);
    expect(l.pendapatan.baris).toEqual([{ kode: '4110', nama: 'Akun 4110', nilai: 0, lalu: 50 }]);
    expect(l.bersihLalu).toBe(50);
  });
  it('tidak menyisakan pecahan sen', () => {
    const l = labaRugi([akun('4110', 'PENDAPATAN', 'PENDAPATAN_USAHA', 0, 0, 0.1), akun('4120', 'PENDAPATAN', 'PENDAPATAN_USAHA', 0, 0, 0.2)]);
    expect(l.pendapatan.jumlah).toBe(0.3);
  });
});

describe('neraca', () => {
  it('seimbang tanpa jurnal penutup, dengan laba lama dan laba berjalan terpisah', () => {
    const n = neraca(buku);
    expect(n.totalAset).toBe(1674);
    expect(n.ekuitas.baris.slice(-2)).toEqual([{ nama: 'Laba tahun-tahun lalu', nilai: 20 }, { nama: 'Laba tahun berjalan', nilai: 74 }]);
    expect(n.totalKewajiban + n.totalEkuitas).toBe(n.totalAset);
    expect(n.seimbang).toBe(true);
  });
  it('mengaku tidak seimbang bila satu baris hilang', () => {
    expect(neraca(buku.filter((a) => a.code !== '6210')).seimbang).toBe(false);
  });
  it('neraca saldo menaruh tiap akun di satu sisi', () => {
    const n = neracaSaldo(buku);
    expect(n.seimbang).toBe(true);
    expect(n.baris.every((b) => (b.debit === 0) !== (b.kredit === 0))).toBe(true);
    expect(n.baris.some((b) => b.kode === '1590')).toBe(false);
  });
});

describe('arus kas', () => {
  it('memisahkan uang titipan dari uang usaha sendiri', () => {
    const k = laporanKas({ opening: 500, closing: 1474, rows: [
      { code: '2120', name: 'Utang premi', section: 'TITIPAN', kind: 'KEWAJIBAN', in: 1000, out: 0 },
      { code: '6210', name: 'Sewa', section: 'BEBAN_OPERASIONAL', kind: 'BEBAN', in: 0, out: 31 },
      { code: '4910', name: 'Bunga', section: 'PENDAPATAN_LAIN', kind: 'PENDAPATAN', in: 5, out: 0 }] });
    expect(k.titipan.jumlah).toBe(1000);
    expect(k.operasi.jumlah).toBe(-26);
    expect(k.cocok).toBe(true);
  });
});

describe('umur per asuransi', () => {
  it('mendahulukan yang paling banyak terlambat', () => {
    const u = (insurer_id: string, amount: number, days: number, overdue: boolean) => ({ insurer_id, insurer_name: insurer_id, amount, days, overdue });
    const g = umurPerAsuransi([u('A', 900, 3, false), u('B', 100, 45, true), u('B', 50, 61, true)]);
    expect(g.map((x) => x.nama)).toEqual(['B', 'A']);
    expect(g[0].ember).toEqual([0, 0, 100, 50]);
  });
});

describe('periode', () => {
  it('berhenti di hari ini dan tahu periode sebelumnya', () => {
    expect(rentangBulan('2027-01', '2027-01-09')).toMatchObject({ from: '2027-01-01', to: '2027-01-09', lalu: { from: '2026-12-01', to: '2026-12-31' } });
    expect(rentangKuartal(2027, 1, '2027-12-31')).toMatchObject({ to: '2027-03-31', lalu: { from: '2026-10-01', to: '2026-12-31' } });
    expect(rentangTahun(2028, '2028-02-29').to).toBe('2028-02-29');
    expect(rentangBulan('2028-02', '2028-12-31').to).toBe('2028-02-29');
    expect(geserBulan('2027-01', -13)).toBe('2025-12');
  });
  it('hari ini menurut WIB, bukan UTC', () => { expect(hariIniWib(Date.UTC(2026, 11, 31, 17, 30))).toBe('2027-01-01'); });
});
