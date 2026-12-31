// v2.111.0 — layar Polis di Apps Mitra: daftarnya menurut giliran, satu
// tindakan per baris, dan kata sehari-hari.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Language } from '../../types';

const { getAgentOrders, getPaymentsByOrderIds } = vi.hoisted(() => ({ getAgentOrders: vi.fn(), getPaymentsByOrderIds: vi.fn() }));
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()), getAgentOrders, getPaymentsByOrderIds,
}));

import AgentOrderStatus from '../../components/agent/AgentOrderStatus';
import { ledgerNote } from '../../lib/dompet';

const lalu = (hari: number) => new Date(Date.now() - hari * 86_400_000).toISOString();
const order = (id: string, nama: string, isi: Record<string, unknown> = {}) => ({
  id, agent_id: 'a1', order_number: `SP-UJI-${id}`, product_name: 'Mobil', vehicle_type: 'CAR', status: 'SUBMITTED', client_name: nama,
  total_premium: 5_000_000, created_at: lalu(1), vehicle_details: { make: 'Toyota', model: 'Avanza', plate: `B ${id} UJI` }, ...isi,
});
const buka = async (orders: unknown[], bayar: unknown[] = []) => {
  getAgentOrders.mockResolvedValue(orders);
  getPaymentsByOrderIds.mockResolvedValue(bayar);
  const onCreate = vi.fn();
  render(<AgentOrderStatus agentId="a1" lang={Language.ID} onCreate={onCreate} />);
  await waitFor(() => expect(getAgentOrders).toHaveBeenCalled());
  return onCreate;
};
const baris = (judul: RegExp) => within(screen.getByRole('region', { name: judul })).getAllByRole('button').map((b) => b.textContent ?? '');

beforeEach(() => { getAgentOrders.mockReset(); getPaymentsByOrderIds.mockReset(); });
afterEach(cleanup);

describe('Layar Polis', () => {
  it('Giliran Anda di atas, dengan satu tindakan per baris dan alasan yang harus diperbaiki', async () => {
    await buka([
      order('1', 'Andi Contoh'), order('2', 'Beni Contoh', { status: 'APPROVED' }),
      order('3', 'Citra Contoh', { status: 'REJECTED', insurer_decision: 'DECLINED', insurer_decision_notes: 'Foto depan buram' }),
      order('4', 'Dina Contoh', { status: 'ISSUED', policy_number: 'P-4' }),
    ], [{ order_id: '4', status: 'PAID', paid_at: lalu(1) }]);
    await screen.findByRole('heading', { name: 'Giliran Anda 2' });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Giliran Anda 2', 'Menunggu pihak lain 1', 'Selesai 1']);
    const anda = baris(/^Giliran Anda/);
    expect(anda[0]).toMatch(/Citra Contoh.*Foto depan buram.*Perbaiki$/);
    expect(anda[1]).toMatch(/Beni Contoh.*Bayar tagihan$/);
    expect(baris(/^Menunggu pihak lain/)[0]).toMatch(/Andi Contoh.*Diperiksa SurePath$/);
    expect(baris(/^Selesai/)[0]).toMatch(/Dina Contoh.*Polis terbit$/);
  });

  it('tagihan hanya dihitung dari order yang disetujui atau terbit, dan yang lewat batas disebut', async () => {
    await buka([
      order('1', 'Andi Contoh', { total_premium: 9_000_000 }), order('2', 'Beni Contoh', { status: 'APPROVED', total_premium: 4_000_000 }),
      order('3', 'Citra Contoh', { status: 'ISSUED', policy_number: 'P-3', total_premium: 1_000_000, created_at: lalu(32) }),
      order('4', 'Dina Contoh', { status: 'CANCELLED', total_premium: 7_000_000 }),
    ]);
    const tagihan = await screen.findByRole('region', { name: 'Tagihan belum dibayar' });
    expect(tagihan.textContent).toMatch(/5\.000\.000/);
    expect(tagihan.textContent).toContain('2 tagihan belum dibayar');
    expect(tagihan.textContent).toContain('1 sudah lewat batas bayar');
    expect(document.body.textContent).not.toMatch(/Outstanding|Termin|H-\d|Invoice/);
  });

  it('yang selesai dilipat sampai lima, dan pencarian menampilkan semuanya', async () => {
    await buka(Array.from({ length: 8 }, (_, i) => order(String(i), i === 7 ? 'Zaki Contoh' : `Klien ${i}`, { status: 'CANCELLED' })));
    await screen.findByRole('heading', { name: 'Selesai 8' });
    expect(baris(/^Selesai/).filter((x) => x.includes('Dibatalkan'))).toHaveLength(5);
    fireEvent.change(screen.getByPlaceholderText('Cari nama, plat, atau nomor'), { target: { value: 'zaki' } });
    expect(baris(/^Selesai/)).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText('Cari nama, plat, atau nomor'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan semua 8' }));
    expect(baris(/^Selesai/)).toHaveLength(8);
    fireEvent.change(screen.getByPlaceholderText('Cari nama, plat, atau nomor'), { target: { value: 'tidak ada' } });
    expect(screen.getByText('Order tidak ditemukan')).toBeTruthy();
  });

  it('membuka order menampilkan rincian dengan kata yang sama', async () => {
    await buka([order('2', 'Beni Contoh', { status: 'APPROVED', coverage_type: 'COMPREHENSIVE' })]);
    fireEvent.click(await screen.findByRole('button', { name: /Beni Contoh/ }));
    const lembar = await screen.findByRole('dialog');
    expect(within(lembar).getByText('All Risk')).toBeTruthy();
    expect(within(lembar).getByText('Tagihan premi')).toBeTruthy();
    expect(within(lembar).getByRole('button', { name: 'Bayar tagihan' })).toBeTruthy();
    expect(within(lembar).getByText('Bayar dalam 29 hari')).toBeTruthy();
  });

  it('menjual dimulai dari pintu Jual, dan yang gagal dimuat tidak tampil sebagai kosong', async () => {
    const onCreate = await buka([order('1', 'Andi Contoh')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Jual polis' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    cleanup();
    getAgentOrders.mockReset().mockRejectedValue(new Error('offline'));
    render(<AgentOrderStatus agentId="a1" lang={Language.ID} />);
    expect(await screen.findByText('Daftar order belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum ada order')).toBeNull();
  });
});

describe('Riwayat dompet', () => {
  it('tulisan server lama untuk komisi tim diterjemahkan', () => {
    const tx = (description: string) => ({ type: 'COMMISSION_CREDIT', description }) as never;
    expect(ledgerNote(tx('Override L1 dari downline – order SP-9'))).toBe('Dari mitra yang Anda ajak, SP-9');
    expect(ledgerNote(tx('Override L2 dari downline – order '))).toBe('Dari mitra yang mereka ajak');
  });
});
