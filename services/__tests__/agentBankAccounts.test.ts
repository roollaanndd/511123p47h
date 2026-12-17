import { describe, it, expect, beforeEach } from 'vitest';
import {
  matchHolderName, normalizeBankCode, mergeAccounts, loadDeviceAccounts, saveDeviceAccounts,
  accountKey, SAVED_BANKS_KEY,
} from '../agentBankAccounts';

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}

describe('matchHolderName', () => {
  it('cocok walau beda huruf besar, gelar dan urutan', () => {
    expect(matchHolderName('BUDI SANTOSO', 'Budi Santoso')).toBe('match');
    expect(matchHolderName('Ir. H. Budi Santoso, S.E.', 'budi santoso')).toBe('match');
    expect(matchHolderName('Santoso Budi', 'Budi Santoso')).toBe('match');
  });
  it('mirip saat salah satu nama lebih pendek atau pakai inisial', () => {
    expect(matchHolderName('Budi Santoso', 'Budi Santoso Wijaya')).toBe('partial');
    expect(matchHolderName('M Rizki Pratama', 'Muhammad Rizki Pratama')).toBe('partial');
  });
  it('beda saat nama orang lain', () => {
    expect(matchHolderName('Siti Aminah', 'Budi Santoso')).toBe('mismatch');
    expect(matchHolderName('M S', 'Muhammad Santoso')).toBe('mismatch');
  });
  it('tidak diketahui saat salah satu kosong', () => {
    expect(matchHolderName('', 'Budi')).toBe('unknown');
    expect(matchHolderName('Budi', '')).toBe('unknown');
  });
});

describe('normalizeBankCode', () => {
  it('mengubah nama bank lama Profil ke kode server', () => {
    expect(normalizeBankCode('Mandiri')).toBe('MANDIRI');
    expect(normalizeBankCode('CIMB Niaga')).toBe('CIMB');
    expect(normalizeBankCode('bca')).toBe('BCA');
  });
});

describe('mergeAccounts', () => {
  it('rekening dari riwayat penarikan ikut tampil, terbaru dulu, tanpa duplikat', () => {
    const device = [{ bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Budi', label: 'Utama' }];
    const wd = [
      { bank_code: 'BNI', account_number: '5555555555', account_holder_name: 'Budi', created_at: '2026-12-01T00:00:00Z' },
      { bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Budi', created_at: '2026-12-10T00:00:00Z' },
      { bank_code: 'BNI', account_number: '5555555555', account_holder_name: 'Budi', created_at: '2026-11-01T00:00:00Z' },
    ];
    const out = mergeAccounts(device, wd);
    expect(out.map(a => a.bank_code)).toEqual(['BCA', 'BNI']);
    expect(out[0].label).toBe('Utama');
    expect(out[0].source).toBe('device');
    expect(out[1].source).toBe('history');
  });
  it('rekening riwayat yang disembunyikan tidak ikut', () => {
    const wd = [{ bank_code: 'BNI', account_number: '5555555555', account_holder_name: 'Budi', created_at: '2026-12-01T00:00:00Z' }];
    const hidden = new Set([accountKey({ bank_code: 'BNI', account_number: '5555555555' })]);
    expect(mergeAccounts([], wd, hidden)).toEqual([]);
  });
});

describe('penyimpanan di HP', () => {
  beforeEach(() => {
    (globalThis as any).sessionStorage = new MemStorage();
  });
  it('membaca format lama Profil dan menyimpan hanya rekening HP', () => {
    sessionStorage.setItem('SUREPATH_SAVED_BANK', JSON.stringify({ bank_code: 'Mandiri', account_number: '1112223334', account_holder_name: 'Budi' }));
    const list = loadDeviceAccounts();
    expect(list).toHaveLength(1);
    expect(list[0].bank_code).toBe('MANDIRI');
    saveDeviceAccounts([...list, { bank_code: 'BNI', account_number: '5555555555', account_holder_name: 'Budi', source: 'history' }]);
    const raw = JSON.parse(sessionStorage.getItem(SAVED_BANKS_KEY)!);
    expect(raw).toHaveLength(1);
    expect(raw[0].source).toBeUndefined();
  });
});
