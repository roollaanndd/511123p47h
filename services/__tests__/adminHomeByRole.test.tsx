// v2.72.0 — Beranda admin per role: ubin hanya untuk layar yang boleh dibuka.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import AdminTodayActions, { buildTodayActions } from '../../components/admin/dashboard/AdminTodayActions';

const base = { pendingOrders: 2, pendingClaims: 1, pendingWithdrawals: 3, tierPending: 1 };

describe('Perlu tindakan hari ini per role', () => {
  it('menyembunyikan ubin untuk layar yang tidak boleh dibuka', () => {
    const allowed = new Set(['dashboard', 'withdrawals', 'payments', 'commission_ledger', 'financial']);
    const items = buildTodayActions({ ...base, allowedTabs: allowed, role: 'FINANCE' });
    expect(items.map(i => i.id)).toEqual(['withdrawals']);
  });

  it('Keuangan melihat penarikan lebih dulu bila sama-sama berisi', () => {
    const items = buildTodayActions({ ...base, role: 'FINANCE_MANAGER' });
    expect(items[0].id).toBe('withdrawals');
  });

  it('yang mendesak tetap paling atas apa pun rolenya', () => {
    const items = buildTodayActions({ ...base, lateOrders: 1, role: 'FINANCE' });
    expect(items[0].id).toBe('orders');
  });

  it('tanpa daftar izin semua ubin tampil seperti dulu', () => {
    render(<AdminTodayActions {...base} onNavigate={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });
});

describe('Beranda admin memakai izin menu', () => {
  it('AdminDashboard menyaring kartu dengan canOpen dan Portal mengirim allowedLeafIds', () => {
    const dash = readFileSync('components/admin/AdminDashboard.tsx', 'utf8');
    expect(dash).toMatch(/const canOpen = \(tab: string\) => !allowedTabs \|\| allowedTabs\.has\(tab\)/);
    expect(dash).toMatch(/\{canOpen\('withdrawals'\) && \(/);
    expect(dash).toMatch(/allQuickActions\.filter\(a => canOpen\(a\.id\)\)/);
    const portal = readFileSync('components/admin/AdminPortal.tsx', 'utf8');
    expect(portal).toMatch(/allowedTabs=\{userRole === UserRole\.MASTER_ADMIN \? undefined : allowedLeafIds\}/);
  });
});
