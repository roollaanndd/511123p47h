// listLoadFailure.test.tsx: daftar yang gagal dimuat tidak boleh berkata "tidak ada".
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Language } from '../../types';

const h = vi.hoisted(() => ({ fail: true, rows: false, calls: 0, toast: { success: () => {}, error: () => {}, info: () => {}, warning: () => {} } }));
const list = (empty: unknown, filled: unknown = empty) => async () => { h.calls += 1; if (h.fail) throw new Error('Gateway error 500'); return h.rows ? filled : empty; };

const ROW = vi.hoisted(() => {
  const at = '2026-12-20T03:00:00.000Z';
  return {
    id: 'uji-0001', status: 'SUBMITTED', created_at: at, updated_at: at, name: 'BARIS UJI', client_name: 'BARIS UJI', agent_name: 'BARIS UJI',
    company_name: 'BARIS UJI', claim_type: 'BARIS UJI', order_number: 'SP-1', batch_number: 'BLK-1', product_name: 'Mobil', coverage_type: 'TLO',
    total_premium: 1, amount: 1, net_amount: 1, amount_estimated: 1, item_count: 1, verified: false,
  };
});

vi.mock('../db', async (orig) => ({ ...(await orig<object>()), callGateway: vi.fn(async () => { h.calls += 1; return h.fail ? { error: 'Gateway error 500' } : { data: { leads: [] } }; }) }));
vi.mock('../insurerService', async (orig) => ({
  ...(await orig<object>()),
  getInsurerDashboard: list({ orders: [], insurer: { name: 'A' } }, { orders: [ROW], insurer: { name: 'A' } }),
  listInsurerPayments: list([]), listInsurerBulkBatches: list([], [ROW]),
}));
vi.mock('../operatorService', async (orig) => ({
  ...(await orig<object>()),
  listOrders: list([], [ROW]), listOperatorB2BBatches: list([], [ROW]), listActiveInsurersForOperator: list([]),
  listClaims: list([], [ROW]), listWithdrawals: list([], [ROW]), listAgents: list([], [ROW]), listNotifications: list([]),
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

afterEach(() => { cleanup(); h.fail = true; h.rows = false; h.calls = 0; vi.restoreAllMocks(); });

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

describe('muat ulang gagal saat daftar sudah tampil', () => {
  const LISTS = SCREENS.filter(([name]) => /^(InsurerOrders|InsurerBulkBatches|OperatorOrders|OperatorClaims|OperatorWithdrawals|OperatorAgents)/.test(name));

  it.each(LISTS)('%s: daftar tetap tampil dengan keterangan kecil', async (_name, load, extra) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.fail = false; h.rows = true;
    const Screen = (await load()).default;
    const view = render(<Screen {...base} {...extra} />);
    await screen.findAllByText('BARIS UJI', {}, { timeout: 4000 });
    expect(screen.queryByRole('alert')).toBeNull();

    h.fail = true;
    view.rerender(<Screen {...base} {...extra} refreshTick={1} />);
    await screen.findByText(/terbaru gagal dimuat/i, {}, { timeout: 4000 });
    expect(screen.getAllByText('BARIS UJI').length).toBeGreaterThan(0);

    h.fail = false;
    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    await vi.waitFor(() => expect(document.body.textContent).not.toMatch(/gagal dimuat/i));
    await screen.findAllByText('BARIS UJI', {}, { timeout: 4000 });
  }, 15000);

  it('pindah status lalu gagal: daftar status sebelumnya tidak dipakai sebagai pengganti', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.fail = false; h.rows = true;
    const { default: OperatorAgents } = await import('../../components/operator/OperatorAgents');
    render(<OperatorAgents {...(base as any)} />);
    await screen.findAllByText('BARIS UJI', {}, { timeout: 4000 });
    h.fail = true;
    fireEvent.click(screen.getByText('Diverifikasi', { selector: '[role="radio"], [role="tab"], button, button *' }));
    await screen.findByText('Agen gagal dimuat', {}, { timeout: 4000 });
    expect(screen.queryByText('BARIS UJI')).toBeNull();
  }, 15000);
});
