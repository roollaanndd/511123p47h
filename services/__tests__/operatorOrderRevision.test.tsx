// Aplikasi Operator: penolakan order selalu beralasan, order yang sudah
// diperbaiki mitra tampil Pending, dan selama asuransi meminta tambahan
// gilirannya terbaca di mitra.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Language } from '../../types';

const layanan = vi.hoisted(() => ({ listOrders: vi.fn(), updateOrderStatus: vi.fn(), sendInsurerReviewLink: vi.fn(), listNotifications: vi.fn(), markNotificationRead: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock('../../components/ui', async () => ({
  ...(await vi.importActual<typeof import('../../components/ui')>('../../components/ui')),
  useToast: () => toast,
  useConfirmDialog: () => vi.fn().mockResolvedValue(true),
}));
vi.mock('../operatorService', () => ({
  ...layanan, listOperatorB2BBatches: vi.fn(), assignB2BBatchInsurer: vi.fn(), listActiveInsurersForOperator: vi.fn(), markAllNotificationsRead: vi.fn(),
}));
vi.mock('../quotationService', () => ({ publishAndDownloadQuotation: vi.fn() }));

import OperatorOrders from '../../components/operator/OperatorOrders';
import OperatorNotifications from '../../components/operator/OperatorNotifications';
import { ALASAN_TOLAK_ORDER } from '../berkasAdmin';

const lalu = (jam: number) => new Date(Date.now() - jam * 3_600_000).toISOString();
const order = (p = {}) => ({
  id: 'o1', order_number: 'SP-0001', agent_id: 'a1', client_id: null, client_name: 'Budi Santoso', product_name: 'Asuransi Mobil', coverage_type: 'COMPREHENSIVE',
  total_premium: 5_000_000, status: 'SUBMITTED', vehicle_details: { make: 'Toyota', plate: 'B 1234 KXA' }, insurer_name: 'OONA', created_at: lalu(3), ...p,
});
const perbaikan = { no: 1, at: lalu(2), after: 'DECLINED', reason: 'Foto depan buram', decided_at: lalu(90), request: null, changed: ['Nomor rangka'], documents: 1, note: 'Sudah difoto ulang' };
const tampil = () => render(<OperatorOrders operator={{ name: 'Rina' }} lang={Language.ID} refreshTick={0} />);

beforeEach(() => { vi.clearAllMocks(); });

describe('menolak order di Operator', () => {
  it('tombolnya baru bekerja setelah ada alasan, dan kalimat yang sama dikirim ke mitra', async () => {
    layanan.listOrders.mockResolvedValue([order()]);
    layanan.updateOrderStatus.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    const lembar = screen.getByRole('dialog', { name: 'Tolak order ini?' });
    expect(lembar.textContent).toContain('Mitra membaca kalimat yang sama, lalu bisa memperbaiki order ini dan mengirimnya lagi.');
    const kirim = within(lembar).getByRole('button', { name: 'Tolak order' }) as HTMLButtonElement;
    const kolom = within(lembar).getByLabelText('Alasan penolakan');
    expect(kirim.disabled).toBe(true);
    fireEvent.change(kolom, { target: { value: '  ya  ' } });
    expect(kirim.disabled).toBe(true);
    fireEvent.change(kolom, { target: { value: '' } });
    fireEvent.click(within(lembar).getByRole('button', { name: ALASAN_TOLAK_ORDER[1] }));
    fireEvent.click(kirim);
    await waitFor(() => expect(layanan.updateOrderStatus).toHaveBeenCalledWith('o1', 'REJECTED', ALASAN_TOLAK_ORDER[1]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tolak order ini?' })).toBeNull());
  });

  it('alasan yang sudah ditulis tidak hilang bila server menolak', async () => {
    layanan.listOrders.mockResolvedValue([order()]);
    layanan.updateOrderStatus.mockRejectedValue(new Error('Koneksi terputus'));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    fireEvent.change(screen.getByLabelText('Alasan penolakan'), { target: { value: 'STNK tidak terbaca' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tolak order' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect((screen.getByLabelText('Alasan penolakan') as HTMLTextAreaElement).value).toBe('STNK tidak terbaca');
  });
});

describe('order yang diperbaiki atau menunggu mitra', () => {
  it('kiriman ulang tampil Pending dengan riwayat perbaikannya', async () => {
    layanan.listOrders.mockResolvedValue([order({ created_at: lalu(120), vehicle_details: { make: 'Toyota', revisions: [perbaikan] } })]);
    tampil();
    expect(await screen.findByText('Pending')).toBeTruthy();
    expect(screen.getByText(/^Sudah diperbaiki mitra/)).toBeTruthy();
    // Umur antreannya 2 jam sejak dikirim ulang, bukan 120 jam sejak dibuat.
    expect(screen.getByText(/2 j \/ 48j/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Detail' }));
    const riwayat = screen.getByRole('region', { name: 'Riwayat perbaikan' });
    for (const isi of ['Perbaikan ke-1', 'OONA menolak karena', 'Foto depan buram', 'Diperbaiki: Nomor rangka. 1 foto atau dokumen baru.', 'Sudah difoto ulang']) expect(riwayat.textContent).toContain(isi);
  });

  it('selama asuransi meminta tambahan, gilirannya di mitra dan order tidak bisa diputuskan', async () => {
    layanan.listOrders.mockResolvedValue([order({
      status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'Pelat belum terbaca', insurer_decision_at: lalu(1),
      vehicle_details: { insurer_request: { kind: 'RETAKE_PHOTO', slots: ['front'], at: lalu(1) } },
    })]);
    tampil();
    expect((await screen.findByText(/^Menunggu mitra/)).parentElement?.textContent).toContain('Foto ulang: Depan. Pelat belum terbaca');
    expect(screen.queryByRole('button', { name: 'Setujui' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Detail' }));
    expect(screen.getByRole('region', { name: 'Giliran sekarang' }).textContent).toContain('Sekarang giliran mitra');
    expect(screen.queryByRole('button', { name: 'Tolak' })).toBeNull();
  });
});

it('notifikasi order diperbaiki membuka tab tempat ordernya berada', async () => {
  layanan.listNotifications.mockResolvedValue([{
    id: 'n1', type: 'ORDER_RESUBMITTED', title: 'Order diperbaiki, menunggu keputusan', body: 'SP-0001', order_id: 'o1', read: true, metadata: { status: 'UNDER_REVIEW' }, created_at: lalu(1),
  }]);
  const onNavigate = vi.fn();
  render(<OperatorNotifications lang={Language.ID} onClose={vi.fn()} onNavigate={onNavigate} />);
  fireEvent.click(await screen.findByText('Order diperbaiki, menunggu keputusan'));
  await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('orders:UNDER_REVIEW'));
});
