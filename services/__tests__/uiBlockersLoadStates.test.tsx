// M-06 dan F15: memuat, gagal dan kosong adalah tiga keadaan yang berbeda.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

type Reply = { data: unknown; error: string | null };
const gw = vi.hoisted(() => ({ reply: (_a: string): Promise<{ data: unknown; error: string | null }> => Promise.resolve({ data: null, error: null }) }));

vi.mock('../db', async importOriginal => {
  const actual = await importOriginal<Record<string, unknown>>();
  const channel: Record<string, unknown> = {};
  channel.on = () => channel;
  channel.subscribe = () => channel;
  return {
    ...actual,
    callGateway: (action: string) => gw.reply(action),
    supabase: { ...(actual.supabase as object), channel: () => channel, removeChannel: () => {} },
  };
});

import { ToastProvider } from '../../components/ui';
import OperatorDashboard from '../../components/operator/OperatorDashboard';
import AgentOrderStatus from '../../components/agent/AgentOrderStatus';
import { getAgentOrders } from '../orders';
import { Language } from '../../types';

const FAIL: Reply = { data: null, error: 'Gateway error 500' };
const ok = (data: unknown): Reply => ({ data, error: null });
const order = (id: string, status: string) => ({
  id, order_number: `SP-UJI-${id}`, client_name: `Klien ${id}`, status, payment_status: 'UNPAID',
  vehicle_type: 'CAR', vehicle_details: { make: 'Toyota', model: 'Avanza' }, total_premium: 1_000_000,
  created_at: new Date().toISOString(),
});
const agentScreen = () => render(<ToastProvider><AgentOrderStatus agentId="ag" lang={Language.ID} /></ToastProvider>);
const operatorScreen = () => render(
  <ToastProvider><OperatorDashboard operator={{ id: 'op', name: 'Uji' }} lang={Language.ID} onNavigate={() => {}} refreshTick={0} /></ToastProvider>,
);

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('beranda operator', () => {
  it('gagal: tidak pernah menyebut antrean bersih, dan Coba lagi memuat ulang', async () => {
    let failing = true;
    gw.reply = async a => (failing ? FAIL : ok(a === 'admin_queue_summary' ? { pendingOrders: 0, pendingClaims: 0, pendingWithdrawals: 0, pendingAgents: 0 } : []));
    operatorScreen();
    await screen.findByText('Antrean gagal dimuat');
    expect(screen.queryByText(/Semua antrean bersih/)).toBeNull();
    failing = false;
    fireEvent.click(screen.getByText('Coba lagi'));
    await screen.findByText(/Semua antrean bersih/);
    expect(screen.queryByText('Antrean gagal dimuat')).toBeNull();
  });

  it('memuat: bukan gagal dan bukan bersih', () => {
    gw.reply = () => new Promise(() => {});
    operatorScreen();
    expect(screen.queryByText('Antrean gagal dimuat')).toBeNull();
    expect(screen.queryByText(/Semua antrean bersih/)).toBeNull();
  });
});

describe('daftar order agen', () => {
  it('getAgentOrders melempar galat, bukan daftar kosong', async () => {
    gw.reply = async () => FAIL;
    await expect(getAgentOrders('ag')).rejects.toThrow('Gateway error 500');
  });

  it('gagal: pesan gagal dengan Coba lagi, bukan "Belum ada order"', async () => {
    let failing = true;
    gw.reply = async a => (failing ? FAIL : ok(a === 'get_my_orders' ? [order('1', 'SUBMITTED')] : []));
    agentScreen();
    await screen.findByText('Order gagal dimuat');
    expect(screen.queryByText('Belum ada order')).toBeNull();
    failing = false;
    fireEvent.click(screen.getByText('Coba lagi'));
    await screen.findByText('Klien 1');
  });

  it('muat ulang gagal: daftar lama tetap ada dengan peringatan', async () => {
    let failing = false;
    gw.reply = async a => (failing ? FAIL : ok(a === 'get_my_orders' ? [order('1', 'SUBMITTED')] : []));
    agentScreen();
    await screen.findByText('Klien 1');
    failing = true;
    fireEvent.click(screen.getByLabelText('Muat ulang order'));
    await screen.findByText(/Order terbaru gagal dimuat/);
    expect(screen.getByText('Klien 1')).toBeTruthy();
  });

  it('kosong: "Belum ada order"', async () => {
    gw.reply = async () => ok([]);
    agentScreen();
    await screen.findByText('Belum ada order');
  });

  it('saringan Disetujui hanya menampilkan order disetujui (F15)', async () => {
    gw.reply = async a => ok(a === 'get_my_orders' ? [order('1', 'SUBMITTED'), order('2', 'APPROVED')] : []);
    agentScreen();
    await screen.findByText('Klien 1');
    fireEvent.click(screen.getByRole('tab', { name: /Disetujui/ }));
    await waitFor(() => expect(screen.queryByText('Klien 1')).toBeNull());
    expect(screen.getByText('Klien 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Ditolak/ }));
    await screen.findByText('Tidak ada order dengan status ini');
  });
});
