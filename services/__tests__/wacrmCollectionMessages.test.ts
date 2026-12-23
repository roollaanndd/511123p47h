import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEMPLATES,
  classifyReply,
  isWithinCollectionHours,
  lintCollectionMessage,
  planTodaysReminders,
  renderTemplate,
  stageForToday,
} from '../wacrmCollectionMessages';
import type { DebtorRecord } from '../wacrmCollectionImport';

const debtor = (over: Partial<DebtorRecord> = {}): DebtorRecord => ({
  contractNo: 'MF-1', debtorName: 'Budi Contoh', phone: '+6281200000001', dueDate: '2027-01-20',
  installmentAmount: 1250000, penaltyAmount: 50000, outstanding: null, dpd: 3, installmentNo: 7,
  tenor: 36, branch: 'Bekasi', plateNo: 'B 1 XX', vehicle: '', collector: '', ...over,
});

describe('renderTemplate', () => {
  it('fills variables and keeps unknown ones', () => {
    const out = renderTemplate('{nama} {no_kontrak} {angsuran} {jatuh_tempo} {total_tagihan} {zzz}', debtor());
    expect(out).toBe('Bapak/Ibu Budi MF-1 Rp1.250.000 20 Jan 2027 Rp1.300.000 {zzz}');
  });
  it('default templates pass the lint', () => {
    for (const t of DEFAULT_TEMPLATES) expect(lintCollectionMessage(t.body)).toEqual([]);
  });
  it('lint flags threats', () => {
    expect(lintCollectionMessage('Bayar atau kami lapor polisi')).toHaveLength(1);
  });
});

describe('reminder stages', () => {
  const today = new Date(Date.UTC(2027, 0, 17));
  it('picks the stage relative to due date', () => {
    expect(stageForToday('2027-01-20', today)).toBe('H-3');
    expect(stageForToday('2027-01-17', today)).toBe('H0');
    expect(stageForToday('2027-01-10', today)).toBe('H+7');
    expect(stageForToday('2027-01-12', today)).toBeNull();
  });
  it('groups records', () => {
    const plan = planTodaysReminders([debtor(), debtor({ contractNo: 'X', dueDate: '2027-01-16' })], today);
    expect(plan['H-3']).toHaveLength(1);
    expect(plan['H+1']).toHaveLength(1);
  });
});

describe('collection hours', () => {
  it('Mon–Sat 08–20 only, never on holidays', () => {
    expect(isWithinCollectionHours(8, 1)).toBe(true);
    expect(isWithinCollectionHours(19, 6)).toBe(true);
    expect(isWithinCollectionHours(20, 3)).toBe(false);
    expect(isWithinCollectionHours(10, 0)).toBe(false);
    expect(isWithinCollectionHours(10, 2, true)).toBe(false);
  });
});

describe('classifyReply', () => {
  it('tags typical replies', () => {
    expect(classifyReply('sudah transfer tadi pagi kak')).toBe('sudah_bayar');
    expect(classifyReply('saya bayar tanggal 25 ya pas gajian')).toBe('janji_bayar');
    expect(classifyReply('maaf belum bisa bayar, baru di PHK')).toBe('minta_keringanan');
    expect(classifyReply('salah sambung, saya bukan Budi')).toBe('salah_nomor');
    expect(classifyReply('STOP')).toBe('berhenti');
    expect(classifyReply('nomor VA nya berapa?')).toBe('tanya');
    expect(classifyReply('ok')).toBe('lainnya');
  });
});
