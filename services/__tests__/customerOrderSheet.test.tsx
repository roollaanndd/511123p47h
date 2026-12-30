// Detail pengajuan di aplikasi nasabah: order lewat mitra yang ditolak atau
// diminta tambahan tampil tenang, karena mitranya yang memperbaiki. Order
// sendiri menyebut alasannya.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Language } from '../../types';
import type { SpPolicyOrder } from '../dbTypes';

vi.mock('../supabaseService', () => ({ cancelMyOrder: vi.fn() }));
vi.mock('../quotationService', () => ({ publishAndDownloadQuotation: vi.fn() }));

import OrderDetailSheet from '../../components/customer/OrderDetailSheet';

const tampil = (p: Record<string, unknown>) => render(
  <OrderDetailSheet
    order={{
      id: 'o1', order_number: 'SP-0001', agent_id: 'mitra-1', client_id: 'nasabah-1', client_name: 'Budi Santoso', product_code: 'X', product_name: 'Asuransi Mobil', vehicle_type: 'CAR',
      vehicle_details: { make: 'Toyota' }, coverage_type: 'COMPREHENSIVE', total_premium: 5_000_000, created_at: '2026-12-01T03:00:00Z', ...p,
    } as unknown as SpPolicyOrder}
    lang={Language.ID} onClose={vi.fn()} onCancelled={vi.fn()} onResubmit={vi.fn()}
  />,
);

describe('OrderDetailSheet', () => {
  it.each([
    ['ditolak', { status: 'REJECTED', reviewer_notes: 'STNK tidak terbaca' }],
    ['diminta tambahan', { status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'STNK tidak terbaca', reviewer_notes: 'Insurer REQUEST_INFO: STNK tidak terbaca' }],
  ])('lewat mitra dan %s: mitranya yang memperbaiki', (_nama, p) => {
    const { container } = tampil(p);
    expect(screen.getByText(/Mitra Anda sedang memperbaiki pengajuan ini/)).toBeTruthy();
    expect(screen.getAllByText('Sedang diperbaiki').length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/Ditolak|STNK tidak terbaca/);
    // Mengajukan sendiri lagi hanya membuat order kembar.
    expect(screen.queryByRole('button', { name: /Ajukan Ulang/ })).toBeNull();
  });

  it('order sendiri yang ditolak menyebut alasannya tanpa kode sistem', () => {
    const { container } = tampil({ status: 'REJECTED', agent_id: 'nasabah-1', insurer_decision: 'DECLINED', insurer_decision_notes: 'Usia mobil lewat batas', reviewer_notes: 'Insurer DECLINED: Usia mobil lewat batas' });
    expect(screen.getByText('Alasan penolakan')).toBeTruthy();
    expect(screen.getByText('Usia mobil lewat batas')).toBeTruthy();
    expect(container.textContent).not.toContain('Insurer DECLINED');
    expect(screen.getByRole('button', { name: 'Ajukan Ulang' })).toBeTruthy();
  });
});
