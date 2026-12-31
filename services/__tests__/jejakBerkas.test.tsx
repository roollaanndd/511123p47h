// Dari berkas order ke jejak lengkapnya (v2.108.0).
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { tabAdmin } from '../../components/admin/meja/IsiAdmin';
import { PenyediaAdmin } from '../../components/admin/meja/PanelAdmin';
import { ambilTitipan } from '../jejak';
import type { Berkas } from '../berkas';

const order = { id: '0a0a0a0a-0000-4000-8000-000000000001', order_number: 'ORD-7C41A9E2', client_name: 'Budi Contoh', status: 'SUBMITTED', created_at: '2026-12-30T03:00:00Z', vehicle_details: {} };
const isi = () => tabAdmin({ jenis: 'order', id: 'o1', sumber: order } as unknown as Berkas, { semua: [], onBuka: () => {}, muatUlang: () => {} }).find((t) => t.id === 'riwayat')!.isi;

describe('pintu ke jejak lengkap', () => {
  it('membuka menu Jejak dengan order yang sama, sekali saja', () => {
    const bukaMenu = vi.fn();
    render(<PenyediaAdmin value={{ peran: 'ADMIN', bukaMenu, bolehMenu: () => true }}>{isi()}</PenyediaAdmin>);
    fireEvent.click(screen.getByRole('button', { name: 'Lihat jejak lengkap' }));
    expect(bukaMenu).toHaveBeenCalledWith('activity_log');
    expect(ambilTitipan()).toMatchObject({ type: 'order', id: order.id, title: 'ORD-7C41A9E2' });
    expect(ambilTitipan()).toBeNull();
  });
  it('tidak tampil untuk peran yang tidak boleh membaca jejak', () => {
    render(<PenyediaAdmin value={{ peran: 'OPERATOR', bukaMenu: vi.fn(), bolehMenu: () => false }}>{isi()}</PenyediaAdmin>);
    expect(screen.queryByRole('button', { name: 'Lihat jejak lengkap' })).toBeNull();
  });
});
