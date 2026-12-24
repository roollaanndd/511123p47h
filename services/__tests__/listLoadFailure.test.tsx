// listLoadFailure.test.tsx: daftar yang gagal dimuat tidak boleh berkata "tidak ada".
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Language } from '../../types';

const h = vi.hoisted(() => ({ fail: true, calls: 0, toast: { success: () => {}, error: () => {}, info: () => {}, warning: () => {} } }));
const list = (empty: unknown) => async () => { h.calls += 1; if (h.fail) throw new Error('Gateway error 500'); return empty; };

vi.mock('../db', async (orig) => ({ ...(await orig<object>()), callGateway: vi.fn(async () => { h.calls += 1; return h.fail ? { error: 'Gateway error 500' } : { data: { leads: [] } }; }) }));
vi.mock('../insurerService', async (orig) => ({
  ...(await orig<object>()),
  getInsurerDashboard: list({ orders: [], insurer: { name: 'A' } }), listInsurerPayments: list([]), listInsurerBulkBatches: list([]),
}));
vi.mock('../operatorService', async (orig) => ({
  ...(await orig<object>()),
  listOrders: list([]), listOperatorB2BBatches: list([]), listActiveInsurersForOperator: list([]),
  listClaims: list([]), listWithdrawals: list([]), listAgents: list([]), listNotifications: list([]),
}));
vi.mock('../../components/ui', async (orig) => ({ ...(await orig<object>()), useToast: () => h.toast, useConfirmDialog: () => async () => true }));

const base = { authToken: 't', operator: {}, lang: Language.ID, refreshTick: 0, onClose: () => {}, onNavigate: () => {}, open: true };
const SCREENS: Array<[string, () => Promise<{ default: React.ComponentType<any> }>, object?]> = [
  ['InsurerOrders', () => import('../../components/insurer/InsurerOrders')],
  ['InsurerBulkBatches', () => import('../../components/insurer/InsurerBulkBatches')],
  ['InsurerPayments', () => import('../../components/insurer/InsurerPayments')],
  ['InsurerNotifications', () => import('../../components/insurer/InsurerNotifications')],
  ['OperatorOrders', () => import('../../components/operator/OperatorOrders')],
  ['OperatorOrders (batch B2B)', () => import('../../components/operator/OperatorOrders'), { initialFilter: 'b2b' }],
  ['OperatorClaims', () => import('../../components/operator/OperatorClaims')],
  ['OperatorWithdrawals', () => import('../../components/operator/OperatorWithdrawals')],
  ['OperatorAgents', () => import('../../components/operator/OperatorAgents')],
  ['OperatorNotifications', () => import('../../components/operator/OperatorNotifications')],
  ['OperatorContactLeads', () => import('../../components/operator/OperatorContactLeads')],
  ['ContactLeadsAdmin', () => import('../../components/admin/ContactLeadsAdmin')],
];
const EMPTY = /Tidak ada (order|pembayaran|klaim|penarikan|agen|prospek)|Belum ada (batch|aktivitas|notifikasi)/;

afterEach(() => { cleanup(); h.fail = true; h.calls = 0; vi.restoreAllMocks(); });

describe('daftar gagal dimuat', () => {
  it.each(SCREENS)('%s: berkata gagal dan bisa dicoba lagi', async (_name, load, extra) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Screen = (await load()).default;
    render(<Screen {...base} {...extra} />);
    await screen.findByText(/gagal dimuat/i, {}, { timeout: 4000 });
    expect(document.body.textContent).not.toMatch(EMPTY);

    h.fail = false;
    const before = h.calls;
    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    expect(h.calls).toBeGreaterThan(before);
    await screen.findAllByText(EMPTY, {}, { timeout: 4000 });
    expect(document.body.textContent).not.toMatch(/gagal dimuat/i);
  }, 15000);
});
