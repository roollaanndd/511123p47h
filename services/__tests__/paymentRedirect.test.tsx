// M-07: halaman kembali dari pembayaran hanya boleh bilang "diterima" bila
// server menyatakan PAID, dan tidak menebak untuk pengunjung yang belum masuk.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({
  session: null as unknown, orders: [] as unknown[], payments: [] as unknown[], error: null as string | null, calls: [] as string[],
}));
vi.mock('../supabaseService', () => ({
  supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: h.session } })) } },
  callGateway: vi.fn(async (action: string) => {
    h.calls.push(action);
    if (h.error) return { error: h.error };
    return { data: action === 'get_my_orders' ? h.orders : h.payments };
  }),
}));
vi.mock('../../components/shared/SuccessBurst', () => ({ default: () => <div>BURST</div> }));

import PaymentRedirect from '../../components/PaymentRedirect';

const text = () => document.body.textContent ?? '';
const open = async (status: 'success' | 'failed', search: string) => {
  window.history.replaceState({}, '', `/payment/${status}${search}`);
  render(<PaymentRedirect status={status} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(40_000); });
};
const noFalseSuccess = () => {
  expect(text()).not.toMatch(/Pembayaran Berhasil|telah kami terima|sudah kami terima|BURST/i);
};

describe('PaymentRedirect', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(h, { session: { access_token: 'x' }, orders: [], payments: [], error: null, calls: [] });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('tanpa nomor pesanan: tidak menyatakan premi diterima', async () => {
    await open('success', '');
    noFalseSuccess();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Status pembayaran belum bisa kami tampilkan');
  });

  it('belum masuk (dari tautan SPPA): netral, dan tidak memanggil gateway', async () => {
    h.session = null;
    await open('success', '?order=o1');
    noFalseSuccess();
    expect(text()).toContain('SPPA');
    expect(text()).not.toMatch(/gagal/i);
    expect(h.calls).toEqual([]);
  });

  it.each(['APPROVED', 'ISSUED'])('order %s yang masih UNPAID bukan lunas', async (status) => {
    h.orders = [{ id: 'o1', order_number: 'SP-1', status, payment_status: 'UNPAID' }];
    await open('success', '?order=o1');
    noFalseSuccess();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pembayaran belum kami terima');
    expect(/perlindungan belum berlaku/.test(text())).toBe(status !== 'ISSUED');
  });

  it('PAID dari order: baru dinyatakan diterima', async () => {
    h.orders = [{ id: 'o1', order_number: 'SP-1', status: 'SUBMITTED', payment_status: 'PAID' }];
    await open('success', '?order=o1');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pembayaran sudah kami terima');
    expect(text()).not.toMatch(/WhatsApp|Pesanan Saya/);
  });

  it('PAID dari catatan pembayaran juga sah, walau alamatnya /payment/failed', async () => {
    h.orders = [{ id: 'o1', order_number: 'SP-1', status: 'SUBMITTED', payment_status: 'UNPAID' }];
    h.payments = [{ order_id: 'o1', status: 'PAID' }];
    await open('failed', '?order=SP-1');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pembayaran sudah kami terima');
  });

  it('gateway gagal: bilang belum bisa memeriksa, bukan berhasil atau gagal bayar', async () => {
    h.error = 'Gateway error 500';
    await open('success', '?order=o1');
    noFalseSuccess();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Status pembayaran belum bisa kami tampilkan');
  });
});
