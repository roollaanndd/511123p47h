import { describe, expect, it } from 'vitest';
import {
  buildMessySampleWorkbook, guessColumnMapping, readWorkbook, validateRows,
} from '../wacrmCollectionImport';
import { DEFAULT_TEMPLATES } from '../wacrmCollectionMessages';
import { buildPlan, jakartaClock, skipReason } from '../../components/wacrm/logic';
import { buildDemoDebtors, toIsoDate, type DemoDebtor } from '../../components/wacrm/demoData';

const today = new Date(2027, 0, 13); // Rabu

describe('Pathy Coll: file contoh berantakan', () => {
  const [sheet] = readWorkbook(buildMessySampleWorkbook(today));

  it('menemukan baris judul di bawah judul laporan', () => {
    expect(sheet.headerRow).toBe(3);
    expect(sheet.headers).toContain('NO PK');
  });

  it('memetakan kolom tidak baku dan menandai baris salah dengan nomor baris Excel', () => {
    const mapping = guessColumnMapping(sheet.headers);
    // Kolom yang namanya jauh dari baku dipetakan manual di tes (di aplikasi: AI).
    mapping.dueDate ??= { header: 'Tgl JT', confidence: 1, source: 'manual' };
    mapping.installmentAmount ??= { header: 'Angs', confidence: 1, source: 'manual' };
    const res = validateRows(sheet.rows, mapping, today, sheet.headerRow + 1);
    expect(res.errorRows).toBeGreaterThanOrEqual(3); // nomor pendek, kontrak kosong, tanggal "besok", kontrak ganda
    expect(res.issues.every((i) => i.row >= 4)).toBe(true);
    expect(res.records.every((r) => r.phone.startsWith('+62812000'))).toBe(true);
  });
});

describe('Pathy Coll: aturan sebelum kirim', () => {
  const debtors = buildDemoDebtors(today);
  const todayIso = toIsoDate(today);

  it('melewati debitur yang sudah bayar, berhenti, atau punya janji bayar', () => {
    const base = debtors[0];
    const mk = (p: Partial<DemoDebtor>): DemoDebtor => ({ ...base, ...p });
    expect(skipReason(mk({ status: 'paid' }), todayIso, new Set())).toBe('paid');
    expect(skipReason(mk({ status: 'optout' }), todayIso, new Set())).toBe('optout');
    expect(skipReason(mk({ status: 'promise', promiseDate: '2027-01-15' }), todayIso, new Set())).toBe('promise');
    expect(skipReason(mk({ status: 'promise', promiseDate: '2027-01-10' }), todayIso, new Set())).toBeNull();
    expect(skipReason(mk({ status: 'open' }), todayIso, new Set([base.id]))).toBe('sent_today');
  });

  it('menyusun pesan hanya untuk tahap yang jatuh hari ini, dengan isi sudah terisi', () => {
    const plan = buildPlan(debtors, DEFAULT_TEMPLATES, today, todayIso, new Set());
    expect(plan.length).toBeGreaterThan(0);
    for (const p of plan) {
      expect(p.body).not.toMatch(/\{[a-z_]+\}/);
      expect(p.body).toContain(p.debtor.contractNo);
    }
  });

  it('membaca jam Jakarta', () => {
    const c = jakartaClock(new Date('2027-01-13T02:30:00Z'));
    expect(c.hour).toBe(9);
    expect(c.weekday).toBe(3);
    expect(c.label).toBe('09.30 WIB');
  });
});
