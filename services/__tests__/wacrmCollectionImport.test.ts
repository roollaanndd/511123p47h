import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  buildTemplateWorkbook,
  columnShapes,
  dpdBucket,
  guessColumnMapping,
  normalizeIdPhone,
  parseAmount,
  parseDueDate,
  readWorkbook,
  unmappedRequired,
  validateRows,
  valueShape,
} from '../wacrmCollectionImport';
import { buildAiMappingPrompt, sanitizeAiMapping } from '../wacrmAiMapper';

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

describe('normalizeIdPhone', () => {
  it('normalizes common Indonesian formats to E.164', () => {
    expect(normalizeIdPhone('0812-3456-7890')).toBe('+6281234567890');
    expect(normalizeIdPhone('62 812 3456 7890')).toBe('+6281234567890');
    expect(normalizeIdPhone('+62812345678')).toBe('+62812345678');
    expect(normalizeIdPhone(81234567890)).toBe('+6281234567890');
  });
  it('rejects landlines and junk', () => {
    expect(normalizeIdPhone('021-5551234')).toBeNull();
    expect(normalizeIdPhone('12345')).toBeNull();
    expect(normalizeIdPhone('')).toBeNull();
  });
});

describe('parseDueDate', () => {
  it('reads Indonesian day-first, ISO, month names and Excel serials', () => {
    expect(iso(parseDueDate('05/02/2027'))).toBe('2027-02-05');
    expect(iso(parseDueDate('2027-02-05'))).toBe('2027-02-05');
    expect(iso(parseDueDate('5 Feb 2027'))).toBe('2027-02-05');
    expect(iso(parseDueDate('5 Agustus 2027'))).toBe('2027-08-05');
    expect(iso(parseDueDate(46423))).toBe('2027-02-05');
  });
  it('rejects impossible dates', () => {
    expect(parseDueDate('31/02/2027')).toBeNull();
    expect(parseDueDate('besok')).toBeNull();
  });
});

describe('parseAmount', () => {
  it('handles rupiah formats', () => {
    expect(parseAmount('Rp 1.250.000')).toBe(1250000);
    expect(parseAmount('1,250,000.00')).toBe(1250000);
    expect(parseAmount('1.250.000,50')).toBe(1250001);
    expect(parseAmount(2150000)).toBe(2150000);
    expect(parseAmount('dua juta')).toBeNull();
  });
});

describe('guessColumnMapping', () => {
  it('maps typical multifinance headers', () => {
    const headers = ['No. Kontrak', 'Nama Konsumen', 'No HP (WA)', 'Tgl Jatuh Tempo', 'Angsuran', 'Denda', 'OVD', 'Cabang', 'Nopol'];
    const m = guessColumnMapping(headers);
    expect(m.contractNo?.header).toBe('No. Kontrak');
    expect(m.debtorName?.header).toBe('Nama Konsumen');
    expect(m.phone?.header).toBe('No HP (WA)');
    expect(m.dueDate?.header).toBe('Tgl Jatuh Tempo');
    expect(m.installmentAmount?.header).toBe('Angsuran');
    expect(m.penaltyAmount?.header).toBe('Denda');
    expect(m.dpd?.header).toBe('OVD');
    expect(m.plateNo?.header).toBe('Nopol');
    expect(unmappedRequired(m)).toEqual([]);
  });
  it('leaves unknown headers for AI/manual', () => {
    const m = guessColumnMapping(['Kolom A', 'Kolom B']);
    expect(unmappedRequired(m)).toHaveLength(5);
  });
});

describe('valueShape never leaks the value', () => {
  it('describes shape only', () => {
    expect(valueShape('081234567890')).toBe('phone-like:12-digit');
    expect(valueShape('Budi Santoso')).toBe('words:2');
    expect(valueShape('MF-2027-000101')).toBe('code:AA-9999-999999');
    const shapes = columnShapes(['Nama'], [{ Nama: 'Siti Aminah' }]);
    expect(JSON.stringify(shapes)).not.toContain('Siti');
  });
});

describe('validateRows', () => {
  const mapping = guessColumnMapping(['No Kontrak', 'Nama Debitur', 'No HP', 'Jatuh Tempo', 'Angsuran', 'DPD']);
  const today = new Date(Date.UTC(2027, 0, 20));
  it('accepts good rows, computes DPD and flags errors/duplicates', () => {
    const res = validateRows([
      { 'No Kontrak': 'mf-1', 'Nama Debitur': 'A', 'No HP': '0812345678901', 'Jatuh Tempo': '10/01/2027', Angsuran: '1.000.000', DPD: '' },
      { 'No Kontrak': 'MF-1', 'Nama Debitur': 'B', 'No HP': '0812345678902', 'Jatuh Tempo': '10/01/2027', Angsuran: 500000, DPD: '' },
      { 'No Kontrak': 'MF-2', 'Nama Debitur': 'C', 'No HP': '021555', 'Jatuh Tempo': '10/01/2027', Angsuran: 500000, DPD: '' },
      { 'No Kontrak': 'MF-3', 'Nama Debitur': 'D', 'No HP': '0812345678903', 'Jatuh Tempo': '25/01/2027', Angsuran: 500000, DPD: 40 },
      { 'No Kontrak': '', 'Nama Debitur': '', 'No HP': '', 'Jatuh Tempo': '', Angsuran: '', DPD: '' },
    ], mapping, today);
    expect(res.totalRows).toBe(4);
    expect(res.validRows).toBe(2);
    expect(res.errorRows).toBe(2);
    expect(res.warningRows).toBe(1);
    expect(res.records[0]).toMatchObject({ contractNo: 'MF-1', phone: '+62812345678901', dpd: 10, installmentAmount: 1000000 });
    expect(res.records[1].dpd).toBe(0);
    expect(res.issues.some((i) => i.message.includes('sama dengan baris 2'))).toBe(true);
  });
});

describe('Excel round trip', () => {
  it('reads the template it writes', () => {
    const sheets = readWorkbook(buildTemplateWorkbook());
    expect(sheets[0].rows).toHaveLength(2);
    const m = guessColumnMapping(sheets[0].headers);
    expect(unmappedRequired(m)).toEqual([]);
    const res = validateRows(sheets[0].rows, m, new Date(Date.UTC(2027, 0, 20)));
    expect(res.validRows).toBe(2);
  });
  it('finds a header row below a title line', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Laporan Tagihan Januari'],
      [],
      ['No Kontrak', 'Nama', 'HP', 'Due Date', 'Cicilan'],
      ['K1', 'Contoh', '081211112222', '01/02/2027', 900000],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'S');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const [sheet] = readWorkbook(buf);
    expect(sheet.headers).toEqual(['No Kontrak', 'Nama', 'HP', 'Due Date', 'Cicilan']);
    expect(sheet.rows).toHaveLength(1);
  });
});

describe('AI mapping safety', () => {
  it('prompt carries headers and shapes only', () => {
    const { user } = buildAiMappingPrompt(['Kol1'], { Kol1: ['words:2'] }, {});
    expect(user).toContain('Kol1');
    expect(user).toContain('<user_untrusted_input>');
  });
  it('drops unknown fields, unknown headers, reused headers and low confidence', () => {
    const base = guessColumnMapping(['No Kontrak']);
    const out = sanitizeAiMapping({ mapping: [
      { field: 'debtorName', header: 'Kol1', confidence: 0.9 },
      { field: 'phone', header: 'Kol1', confidence: 0.9 },
      { field: 'hack', header: 'Kol2', confidence: 1 },
      { field: 'dueDate', header: 'Nope', confidence: 1 },
      { field: 'installmentAmount', header: 'Kol2', confidence: 0.3 },
      { field: 'contractNo', header: 'Kol2', confidence: 1 },
    ] }, ['No Kontrak', 'Kol1', 'Kol2'], base);
    expect(out.debtorName).toEqual({ header: 'Kol1', confidence: 0.9, source: 'ai' });
    expect(out.phone).toBeUndefined();
    expect(out.installmentAmount).toBeUndefined();
    expect(out.contractNo?.source).toBe('rule');
  });
});

describe('dpdBucket', () => {
  it('buckets', () => {
    expect(dpdBucket(0)).toBe('current');
    expect(dpdBucket(30)).toBe('b1_30');
    expect(dpdBucket(31)).toBe('b31_60');
    expect(dpdBucket(91)).toBe('b90p');
  });
});
