import { describe, expect, it, vi } from 'vitest';
vi.mock('../supabaseService', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('../geminiService', () => ({ extractStnkData: vi.fn(), compressImageBase64: async (x: string) => x }));

import { carBrandFrom, motoBrandFrom, readYear, tidyPlate, vehicleKindFrom } from '../stnkFields';
import { listWords, missingVehicleFields, vehicleFromStnk, vehicleValue } from '../stnkVehicle';
import { confidentMatch, matchVehicleFromStnk, marketRange } from '../quickQuote';
import { normaliseStnk } from '../stnkOcr';
import { PROVINCES } from '../ojkRates';

const read = (fields: Record<string, string>, status: 'OK' | 'PARTIAL' = 'OK') => normaliseStnk({ status, confidence: 0.9, fields });

describe('Isian STNK: yang tidak terbaca tetap kosong', () => {
  it('tidak menebak merek', () => {
    // Dulu merek kosong menjadi merek pertama di daftar (Aion), tanpa peringatan.
    const r = read({ plate: 'B 1234 SPT', model: 'AVANZA' }, 'PARTIAL');
    expect(r.brand).toBeNull();
    expect(r.validation.brand).toBe(false);
    expect(carBrandFrom('')).toBeNull();
    expect(carBrandFrom('A')).toBeNull();
    expect(carBrandFrom('TOYOTA ASTRA')).toBe('Toyota');
    expect(motoBrandFrom('YAMAHA')).toBe('Yamaha');
  });

  it('tidak mengisi tahun ini saat tahunnya tidak terbaca', () => {
    expect(read({ brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT' }).year).toBeNull();
    const v = vehicleFromStnk(read({ brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT', plate: 'B 1234 SPT' }), 'CAR', PROVINCES);
    expect(v.year).toBe(0);
    expect(vehicleValue('CAR', v.make, v.model, v.year)).toBeNull();
    expect(missingVehicleFields({ ...v, sumInsured: 0 })).toEqual(['tahun', 'nilai mobil']);
  });

  it('membaca tahun dan plat dengan tulisan yang lazim di STNK', () => {
    expect(readYear('2019 / 2019')).toBe(2019);
    expect(readYear('2O19')).toBe(2019);
    expect(readYear('19')).toBeNull();
    expect(readYear('1899')).toBeNull();
    expect(readYear(undefined)).toBeNull();
    expect(tidyPlate('b1234spt')).toBe('B 1234 SPT');
    expect(tidyPlate('AB-12-C')).toBe('AB 12 C');
    expect(tidyPlate('RI 1')).toBeNull();
    expect(read({ plate: 'B1234SPT' }).validation.plate).toBe(true);
  });
});

describe('Nilai kendaraan mengikuti tahun', () => {
  it('mobil yang sama mendapat nilai yang sama di Jual polis dan Hitung cepat', () => {
    const v = vehicleFromStnk(read({ brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT', year: '2019', plate: 'B 1234 SPT' }), 'CAR', PROVINCES);
    const value = vehicleValue('CAR', v.make, v.model, v.year)!;
    expect(value).toBe(marketRange(v.make, v.model, 2019)!.mid);
    // Mobil 2019 tidak boleh dinilai seperti mobil baru.
    expect(value).toBeLessThan(vehicleValue('CAR', v.make, v.model, 2024)! * 0.8);
  });

  it('tanpa tahun, merek, atau tipe tidak ada nilainya', () => {
    expect(vehicleValue('CAR', 'Toyota', 'ALL NEW AVANZA 1.3 E CVT', 0)).toBeNull();
    expect(vehicleValue('CAR', '', '', 2020)).toBeNull();
    expect(vehicleValue('MOTORCYCLE', 'Yamaha', 'NMAX 155', 2022)).toBeGreaterThan(0);
  });
});

describe('Tipe kendaraan', () => {
  it('tidak menebak tipe bila STNK hanya menulis nama umumnya', () => {
    const m = matchVehicleFromStnk({ brand: 'TOYOTA', model: 'AVANZA', year: 2019 });
    expect(m.candidates.length).toBe(3);
    expect(confidentMatch(m)).toBeNull();
    const v = vehicleFromStnk(read({ brand: 'TOYOTA', model: 'AVANZA', year: '2019' }), 'CAR', PROVINCES);
    expect(v.model).toBe('');
    expect(v.candidates.length).toBeGreaterThan(1);
  });

  it('mengisi tipe yang jelas paling cocok', () => {
    expect(confidentMatch(matchVehicleFromStnk({ brand: 'TOYOTA', model: 'AVANZA 1.3 E CVT', year: 2023 }))?.model).toBe('ALL NEW AVANZA 1.3 E CVT');
  });

  it('menulis tipe apa adanya bila tidak ada di daftar harga', () => {
    const v = vehicleFromStnk(read({ brand: 'TOYOTA', model: 'KIJANG LGX', year: '2003' }), 'CAR', PROVINCES);
    expect(v.model).toBe('KIJANG LGX');
    expect(vehicleValue('CAR', v.make, v.model, v.year)).toBeNull();
  });
});

describe('STNK mobil atau motor', () => {
  it('mengenali motor dari jenis, merek, tipe, atau isi silinder', () => {
    expect(vehicleKindFrom({ brand: 'HONDA', model: 'X', chassisType: 'SEPEDA MOTOR' })).toBe('MOTORCYCLE');
    expect(vehicleKindFrom({ brand: 'YAMAHA' })).toBe('MOTORCYCLE');
    expect(vehicleKindFrom({ brand: 'HONDA', model: 'BEAT CBS' })).toBe('MOTORCYCLE');
    expect(vehicleKindFrom({ brand: 'HONDA', model: 'H1B02N42L0', cylinderCc: 109 })).toBe('MOTORCYCLE');
    expect(vehicleKindFrom({ brand: 'HONDA', model: 'BRIO SATYA' })).toBe('CAR');
    expect(vehicleKindFrom({ brand: 'SUZUKI', model: 'CARRY', chassisType: 'PICK UP' })).toBe('CAR');
    expect(vehicleKindFrom({ brand: 'HONDA' })).toBeNull();
  });

  it('STNK motor dari menu Mobil dipindah ke Motor, dan nilainya nilai motor', () => {
    const v = vehicleFromStnk(read({ brand: 'YAMAHA', model: 'NMAX 155', year: '2022', plate: 'D 2345 ABC' }), 'CAR', PROVINCES);
    expect(v).toMatchObject({ kind: 'MOTORCYCLE', kindSwitched: true, make: 'Yamaha', model: 'NMAX 155', province: 'Jawa Barat' });
    expect(vehicleValue(v.kind, v.make, v.model, v.year)).toBeLessThan(40_000_000);
  });

  it('merek motor yang terbaca benar tidak lagi diminta diperiksa', () => {
    expect(read({ brand: 'YAMAHA', model: 'NMAX 155', year: '2022', plate: 'D 2345 ABC' }).ok).toBe(true);
  });
});

it('menyebut isian yang kurang dengan kata biasa', () => {
  expect(listWords(['tahun'])).toBe('tahun');
  expect(listWords(['tahun', 'wilayah'])).toBe('tahun dan wilayah');
  expect(listWords(missingVehicleFields({ make: '', model: '', year: 0, province: '', sumInsured: 0 }))).toBe('merek, tipe, tahun, wilayah, dan nilai mobil');
});
