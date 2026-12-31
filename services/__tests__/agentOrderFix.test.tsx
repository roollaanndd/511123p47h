// Apps Mitra: order yang ditolak atau diminta melengkapi bisa diperbaiki dari
// lembar ordernya, lalu tampil Pending.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';
import type { SpPolicyOrder } from '../dbTypes';

const api = vi.hoisted(() => ({ attachFixFiles: vi.fn(), resubmitOrder: vi.fn() }));
vi.mock('../orderFix', async () => ({ ...(await vi.importActual<typeof import('../orderFix')>('../orderFix')), ...api }));

import { OrderAddFiles, OrderFixPanel, orderFixState } from '../../components/agent/AgentOrderFix';

const order = (p: Record<string, unknown> = {}) => ({
  id: 'o1', order_number: 'ORD-1', agent_id: 'a1', client_name: 'Budi Santoso', client_ktp: '3174010101900001', client_phone: '081200000001', client_email: 'budi@contoh.id',
  insurer_name: 'OONA', status: 'REJECTED', insurer_decision: 'DECLINED', insurer_decision_notes: 'Nomor rangka tidak cocok dengan STNK', insurer_decision_at: '2026-12-30T03:00:00Z',
  vehicle_type: 'CAR', vehicle_details: { make: 'Toyota', plate: 'B 1234 XYZ', chassis: 'MHF123' }, ...p,
} as unknown as SpPolicyOrder);
const tampil = (p: Record<string, unknown> = {}, props = {}) => {
  const onRefresh = vi.fn();
  render(<OrderFixPanel order={order(p)} lang={Language.ID} onRefresh={onRefresh} {...props} />);
  return onRefresh;
};
const foto = () => new File([new Uint8Array([1])], 'a.jpg', { type: 'image/jpeg' });
const kirim = () => screen.getByRole('button', { name: 'Kirim ulang order' }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  api.attachFixFiles.mockImplementation(async (_no: string, files: object) => ({ done: Object.keys(files), failed: [] }));
  api.resubmitOrder.mockResolvedValue({ ok: true, order: order({ status: 'SUBMITTED' }), sppaNeeded: false, error: '', code: null, fields: {}, slots: [] });
});

describe('order yang ditolak', () => {
  it('menyebut siapa dan alasannya, lalu data yang diperbaiki dikirim ulang', async () => {
    const onRefresh = tampil();
    expect(screen.getByText('OONA menolak order ini')).toBeTruthy();
    expect(screen.getByText('Nomor rangka tidak cocok dengan STNK')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki order' }));
    expect(kirim().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Data nasabah dan kendaraan/ }));
    fireEvent.change(screen.getByLabelText('Nomor rangka'), { target: { value: 'MHF999' } });
    fireEvent.click(kirim());
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
    expect(api.resubmitOrder).toHaveBeenCalledWith('o1', { chassis: 'MHF999' }, '');
  });

  it('isian yang salah menahan pengiriman dengan alasannya', () => {
    tampil();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki order' }));
    fireEvent.click(screen.getByRole('button', { name: /Data nasabah dan kendaraan/ }));
    fireEvent.change(screen.getByLabelText('Nomor pelat'), { target: { value: 'D 1234 XYZ' } });
    expect(screen.getByText(/^Huruf depan pelat menentukan wilayah/)).toBeTruthy();
    expect(kirim().disabled).toBe(true);
  });

  it('berkas yang gagal terkirim menahan order, supaya asuransi tidak menerima perbaikan setengah jadi', async () => {
    api.attachFixFiles.mockResolvedValue({ done: [], failed: ['photo:front'] });
    tampil();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki order' }));
    fireEvent.click(screen.getByRole('button', { name: /Foto kendaraan/ }));
    fireEvent.change(screen.getByLabelText('Foto Depan'), { target: { files: [foto()] } });
    fireEvent.click(kirim());
    expect(await screen.findByText('Ada berkas yang belum terkirim, jadi order belum dikirim ulang.')).toBeTruthy();
    expect(api.resubmitOrder).not.toHaveBeenCalled();
  });

  it('ditolak SurePath menyebut SurePath, bukan asuransinya', () => {
    tampil({ insurer_decision: null, insurer_decision_notes: null, reviewer_notes: 'STNK tidak terbaca' });
    expect(screen.getByText('SurePath menolak order ini')).toBeTruthy();
    expect(screen.getByText('STNK tidak terbaca')).toBeTruthy();
  });
});

describe('asuransi meminta tambahan', () => {
  it('foto yang diminta langsung terbuka dan wajib ada', async () => {
    tampil({
      status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_notes: 'Foto depan buram',
      vehicle_details: { make: 'Toyota', insurer_request: { kind: 'RETAKE_PHOTO', slots: ['front', 'chassis'], at: '2026-12-30T03:00:00Z' } },
    });
    expect(screen.getByText('Foto ulang: Depan, Nomor rangka')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lengkapi order' }));
    fireEvent.change(screen.getByLabelText('Foto Depan'), { target: { files: [foto()] } });
    expect(screen.getByText('Foto yang masih kurang: Nomor rangka.')).toBeTruthy();
    expect(kirim().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Foto Nomor rangka'), { target: { files: [foto()] } });
    fireEvent.click(kirim());
    await waitFor(() => expect(api.resubmitOrder).toHaveBeenCalledWith('o1', {}, ''));
    expect(Object.keys(api.attachFixFiles.mock.calls[0][1])).toEqual(['photo:front', 'photo:chassis']);
  });
});

describe('setelah dikirim ulang', () => {
  const revisions = [{ no: 1, at: '2026-12-30T04:00:00Z', after: 'DECLINED', reason: 'x', decided_at: null, request: null, changed: ['Nomor rangka'], documents: 2, note: '' }];
  const pending = { status: 'SUBMITTED', insurer_decision: null, insurer_decision_notes: null, vehicle_details: { make: 'Toyota', revisions } };

  it('statusnya Pending, dan tidak bisa dikirim dua kali', () => {
    expect(orderFixState(order(pending)).label?.id).toBe('Pending');
    tampil(pending);
    expect(screen.getByText('Pending, menunggu keputusan OONA')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Perbaiki|Lengkapi|Kirim/ })).toBeNull();
  });

  it('SPPA yang isinya berubah diminta lagi ke nasabah', () => {
    const onSendSppa = vi.fn();
    tampil(pending, { onSendSppa });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim SPPA via WhatsApp' }));
    expect(onSendSppa).toHaveBeenCalled();
  });
});

describe('menyusulkan berkas', () => {
  it('hanya selama order masih diperiksa', async () => {
    const { rerender } = render(<OrderAddFiles order={order({ status: 'ISSUED', insurer_decision: 'APPROVED' })} lang={Language.ID} onRefresh={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Tambah foto atau dokumen/ })).toBeNull();
    rerender(<OrderAddFiles order={order({ status: 'SUBMITTED', insurer_decision: null })} lang={Language.ID} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Tambah foto atau dokumen/ }));
    fireEvent.change(screen.getByLabelText('Dokumen STNK'), { target: { files: [foto()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim' }));
    expect(await screen.findByText('Sudah masuk ke order: STNK.')).toBeTruthy();
  });
});

describe('daftar order', () => {
  it('memakai status perbaikan dan mengarahkan ke order yang perlu dikerjakan', () => {
    const src = readFileSync(join(__dirname, '../../components/agent/AgentOrderStatus.tsx'), 'utf8');
    expect(src).toContain('orderView(order)');
    // v2.111.0: yang perlu diperbaiki paling atas di Giliran Anda, dengan alasannya (layarPolis.test.tsx).
    expect(src).toContain('orderFixState(order).needed ? reasonOf(order)');
    expect(src).toContain('<OrderFixPanel');
  });
});
