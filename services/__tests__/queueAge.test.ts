// v2.68.0 — umur antrean dan urutan paling lama dulu di Antrean Kerja.
import { describe, expect, it } from 'vitest';
import { queueAge, waitingSince, sortOldestWaitingFirst, summarizeQueue } from '../queueAge';

const NOW = Date.parse('2026-12-24T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('waitingSince', () => {
  it('order yang menunggu review dihitung dari masuknya', () => {
    expect(waitingSince({ status: 'SUBMITTED', created_at: hoursAgo(5) })).toBe(hoursAgo(5));
    expect(waitingSince({ status: 'UNDER_REVIEW', created_at: hoursAgo(5) })).toBe(hoursAgo(5));
  });
  it('order disetujui dihitung dari waktu disetujui', () => {
    expect(waitingSince({ status: 'APPROVED', created_at: hoursAgo(50), reviewed_at: hoursAgo(3) })).toBe(hoursAgo(3));
  });
  it('order selesai tidak menunggu', () => {
    for (const status of ['ISSUED', 'REJECTED', 'CANCELLED']) {
      expect(waitingSince({ status, created_at: hoursAgo(5) })).toBeNull();
    }
  });
});

describe('queueAge', () => {
  it('memberi label dan nada sesuai batas 12 dan 24 jam', () => {
    expect(queueAge(hoursAgo(0.5), NOW)).toMatchObject({ label: 'kurang dari 1 jam', tone: 'fresh' });
    expect(queueAge(hoursAgo(13), NOW)).toMatchObject({ label: '13 jam', tone: 'warn' });
    expect(queueAge(hoursAgo(30), NOW)).toMatchObject({ label: '30 jam', tone: 'late' });
    expect(queueAge(hoursAgo(80), NOW)).toMatchObject({ label: '3 hari', tone: 'late' });
  });
  it('tanggal kosong atau rusak tidak menampilkan apa pun', () => {
    expect(queueAge(null, NOW)).toBeNull();
    expect(queueAge('bukan tanggal', NOW)).toBeNull();
  });
});

describe('urutan dan ringkasan antrean', () => {
  const orders = [
    { id: 'baru', status: 'SUBMITTED', created_at: hoursAgo(2) },
    { id: 'selesai', status: 'ISSUED', created_at: hoursAgo(100) },
    { id: 'lama', status: 'UNDER_REVIEW', created_at: hoursAgo(30) },
    { id: 'terbit', status: 'APPROVED', created_at: hoursAgo(60), reviewed_at: hoursAgo(14) },
  ];
  it('paling lama menunggu di atas, yang tidak menunggu di bawah', () => {
    expect(sortOldestWaitingFirst(orders).map(o => o.id)).toEqual(['lama', 'terbit', 'baru', 'selesai']);
  });
  it('menghitung yang menunggu, yang lewat 24 jam, dan yang paling lama', () => {
    const s = summarizeQueue(orders, NOW);
    expect(s.waiting).toBe(3);
    expect(s.late).toBe(1);
    expect(s.oldest?.label).toBe('30 jam');
  });
});
