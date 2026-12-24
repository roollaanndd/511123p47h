// DSK-12: metrik tidak boleh menyesatkan.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { monthToDateGrowth } from '../periodGrowth';
import { withdrawalStepLabel } from '../../components/admin/dashboardData';
import { adminNotifTimeAgo } from '../../components/admin/notifMeta';

const h = vi.hoisted(() => ({ res: { data: { activeSessionsCount: 3, lastLoginAt: null } } as Record<string, unknown> }));
vi.mock('../db', () => ({ supabase: { from: vi.fn() }, callGateway: vi.fn(async () => h.res), callPublicGateway: vi.fn(), SUPABASE_URL: '', SUPABASE_ANON_KEY: '' }));

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const row = (date: string, amount: number) => ({ date, amount });

describe('pertumbuhan bulan berjalan', () => {
  it('membandingkan tanggal 1 sampai hari ini dengan periode sama panjang', () => {
    const g = monthToDateGrowth([row('2026-12-05T03:00:00', 150), row('2026-11-05T03:00:00', 100), row('2026-11-28T03:00:00', 900)], new Date(2026, 11, 10, 12));
    expect(g).toMatchObject({ current: 150, previous: 100, pct: 50 });
  });
  it('tanggal 1 tidak lagi otomatis -100%, dan tanpa pembanding hasilnya null', () => {
    const now = new Date(2026, 11, 1, 9);
    expect(monthToDateGrowth([row('2026-11-20T03:00:00', 900)], now).pct).toBeNull();
    expect(monthToDateGrowth([row('2026-12-01T03:00:00', 900)], now).pct).toBeNull();
  });
  it('31 Maret dibandingkan sampai akhir Februari, Januari dengan Desember', () => {
    const g = monthToDateGrowth([row('2026-02-28T10:00:00', 10), row('2026-03-31T01:00:00', 20)], new Date(2026, 2, 31, 12));
    expect(g).toMatchObject({ previous: 10, pct: 100 });
    expect(monthToDateGrowth([row('2025-12-03T10:00:00', 10)], new Date(2026, 0, 5)).previous).toBe(10);
  });
});

describe('label dan metrik admin', () => {
  afterEach(() => { h.res = { data: { activeSessionsCount: 3, lastLoginAt: null } }; });
  it('tahap penarikan tidak lagi "LL3"', () => {
    expect(withdrawalStepLabel('PENDING_L3')).toBe('Menunggu persetujuan L3');
    expect(withdrawalStepLabel('PENDING')).toBe('Menunggu persetujuan');
  });
  it('"hari lalu" ditulis lengkap di semua daftar notifikasi', () => {
    expect(adminNotifTimeAgo(new Date(Date.now() - 26 * 3600e3).toISOString())).toBe('1 hari lalu');
    for (const f of ['components/admin/notifMeta.ts', 'components/shared/NotificationDrawer.tsx', 'components/b2b/B2BPortal.tsx', 'components/b2b/B2BQuotes.tsx']) {
      expect(read(f), f).not.toMatch(/ hr (lalu|lagi)/);
    }
  });
  it('login gagal tidak dihitung dari browser admin, dan kegagalan server tidak menjadi 0', async () => {
    localStorage.setItem('sp_rate_limit_x@example.com', JSON.stringify({ count: 9, resetAt: Date.now() + 1000 }));
    const { getSecurityStats } = await import('../website');
    expect(await getSecurityStats()).toEqual({ activeSessionsCount: 3, lastLoginAt: null });
    h.res = { error: 'Gateway error 500' };
    await expect(getSecurityStats()).rejects.toThrow();
    for (const f of ['components/admin/AdminViews.tsx', 'components/admin/workspaces/command/CommandDashboard.tsx']) {
      expect(read(f), f).not.toMatch(/Login gagal|Real Data|failedLogins/i);
    }
  });
});
