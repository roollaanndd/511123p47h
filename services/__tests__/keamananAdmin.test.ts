import { describe, expect, it } from 'vitest';
import { bacaAkses, kalimatOnline, kelompokAktif, samaIsi } from '../keamananAdmin';

const KINI = new Date(2026, 11, 26, 9, 37).getTime();
const jam = (h: number) => ({ last_seen: new Date(KINI - h * 3_600_000).toISOString() });

describe('orang menurut jam terakhir aktif', () => {
  it('dua belas jendela dua jam, yang terakhir berisi saat ini', () => {
    const j = kelompokAktif([jam(0), jam(1), jam(1.7), jam(23)], KINI);
    expect(j).toHaveLength(12);
    expect(j[11]).toMatchObject({ pendek: '08', panjang: 'Hari ini, 08.00 sampai 10.00', nilai: 2 });
    expect(j[10]).toMatchObject({ pendek: '06', nilai: 1 });
    expect(j[0]).toMatchObject({ pendek: '10', panjang: 'Kemarin, 10.00 sampai 12.00', nilai: 1 });
  });
  it('tepat jam genap dan jam ganjil tetap masuk jendela yang berjalan', () => {
    const genap = new Date(2026, 11, 26, 10, 0).getTime();
    expect(kelompokAktif([{ last_seen: new Date(genap).toISOString() }], genap)[11]).toMatchObject({ pendek: '10', nilai: 1 });
    const malam = new Date(2026, 11, 26, 23, 30).getTime();
    expect(kelompokAktif([], malam)[11].panjang).toBe('Hari ini, 22.00 sampai 00.00');
  });
  it('baris lama atau tanpa waktu tidak dihitung', () => {
    expect(kelompokAktif([jam(30), { last_seen: null }, { last_seen: 'rusak' }], KINI).every((x) => x.nilai === 0)).toBe(true);
  });
});

describe('siapa yang sedang membuka aplikasi', () => {
  it('peran yang sama digabung, terbanyak dulu', () => {
    expect(kalimatOnline({ total: 6, byRole: { ADMIN: 1, MASTER_ADMIN: 1, AGENT: 4 } })).toBe('6 orang sedang membuka aplikasi: 4 mitra, 2 admin.');
  });
  it('diam bila tidak ada data', () => {
    expect(kalimatOnline(null)).toBe('');
    expect(kalimatOnline({ total: 0, byRole: {} })).toBe('');
  });
});

describe('akses menu per peran', () => {
  const bawaan = { ADMIN: ['dashboard', 'b2b'], FINANCE: ['dashboard', 'payments'] };
  it('memakai pilihan yang tersimpan, sisanya bawaan', () => {
    expect(bacaAkses(JSON.stringify({ ADMIN: ['dashboard'] }), bawaan)).toEqual({ ADMIN: ['dashboard'], FINANCE: ['dashboard', 'payments'] });
  });
  it('pilihan rusak atau kosong kembali ke bawaan, supaya tidak ada peran yang terkunci', () => {
    expect(bacaAkses('{rusak', bawaan)).toEqual(bawaan);
    expect(bacaAkses(JSON.stringify({ ADMIN: [], FINANCE: 'x' }), bawaan)).toEqual(bawaan);
    expect(bacaAkses('null', bawaan)).toEqual(bawaan);
  });
  it('urutan tidak dianggap perubahan', () => {
    expect(samaIsi(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(samaIsi(['a', 'b'], ['a'])).toBe(false);
    expect(samaIsi(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});
