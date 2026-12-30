// Halaman tautan review sekali pakai (/review/<token>): alasan wajib, permintaan
// tambahan yang berjenis, dan order yang kembali setelah diperbaiki.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const ambil = vi.fn();
const kirim = vi.fn();
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()),
  getOrderByToken: (...a: unknown[]) => ambil(...a),
}));
vi.mock('../insurerService', async (asli) => ({
  ...(await asli<typeof import('../insurerService')>()),
  submitInsurerReviewDecision: (...a: unknown[]) => kirim(...a),
}));

import InsuranceReviewPage from '../../components/InsuranceReviewPage';

const jamLalu = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
const buka = async (order: Record<string, unknown> = {}) => {
  ambil.mockResolvedValue({
    order: {
      id: 'o1', order_number: 'SP-1', client_name: 'Budi', product_name: 'Mobil', product_code: 'CAR', coverage_type: 'COMPREHENSIVE', status: 'UNDER_REVIEW',
      sum_insured: 200_000_000, zone: 2, base_premium: 1, addon_premium: 0, admin_fee: 0, stamp_duty: 0, total_premium: 5_000_000,
      agent_code: 'SP-7KQ2', order_source: 'MITRA', vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024 }, ...order,
    },
    tokenRecord: { id: 't1', token: 'tok', order_id: 'o1', expires_at: new Date(Date.now() + 5 * 86_400_000).toISOString(), insurer_action: null },
  });
  render(<InsuranceReviewPage token="tok" />);
  await screen.findByText('Keputusan Anda');
};

beforeEach(() => { vi.clearAllMocks(); });

describe('Halaman tautan review asuransi', () => {
  it('meminta foto ulang membawa jenis, bagian dan catatannya', async () => {
    kirim.mockResolvedValue(undefined);
    await buka();
    fireEvent.click(screen.getByRole('button', { name: 'Minta tambahan' }));
    const tombol = screen.getByRole('button', { name: 'Konfirmasi Permintaan' }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText(/^Catatan/), { target: { value: 'Pelatnya belum terbaca' } });
    expect(tombol.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Foto ulang' }));
    fireEvent.click(screen.getByRole('button', { name: 'Depan' }));
    expect(tombol.disabled).toBe(false);
    fireEvent.click(tombol);
    await screen.findByText('Permintaan terkirim');
    expect(kirim).toHaveBeenCalledWith('tok', 'REQUEST_INFO', 'Pelatnya belum terbaca', { kind: 'RETAKE_PHOTO', slots: ['front'] });
    expect(screen.getByText(/Hanya mitra dan SurePath/)).toBeTruthy();
  });

  it('menolak wajib beralasan, dan galat server tampil tanpa menghapus isian', async () => {
    kirim.mockRejectedValue(new Error('Token already acted on'));
    await buka();
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    const tombol = screen.getByRole('button', { name: 'Konfirmasi Penolakan' }) as HTMLButtonElement;
    expect(tombol.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Alasan penolakan/), { target: { value: 'Umur kendaraan di atas batas' } });
    fireEvent.click(tombol);
    expect((await screen.findByRole('alert')).textContent).toContain('sudah pernah dikirim');
    expect(kirim).toHaveBeenCalledWith('tok', 'DECLINED', 'Umur kendaraan di atas batas');
    expect((screen.getByLabelText(/^Alasan penolakan/) as HTMLTextAreaElement).value).toBe('Umur kendaraan di atas batas');
  });

  it('order yang diperbaiki menunjukkan alasan lama dan apa yang berubah', async () => {
    await buka({
      vehicle_details: {
        make: 'Toyota', model: 'Avanza', year: 2024,
        revisions: [{ no: 1, at: jamLalu(2), after: 'REQUEST_INFO', reason: 'Foto depan buram', decided_at: jamLalu(20), changed: ['Nomor rangka'], documents: 2, note: 'Sudah difoto ulang' }],
      },
    });
    for (const isi of ['Sudah diperbaiki', 'Permintaan Anda', 'Foto depan buram', 'Nomor rangka', '2 foto atau dokumen', 'Catatan mitra', 'Sudah difoto ulang']) {
      expect(screen.getByText(isi)).toBeTruthy();
    }
  });
});
