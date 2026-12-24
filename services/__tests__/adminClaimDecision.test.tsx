// DSK-04: keputusan klaim di admin tidak boleh terkirim dengan sekali pilih.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const h = vi.hoisted(() => ({ sent: [] as Array<Record<string, unknown>>, error: null as string | null, status: 'SUBMITTED' }));
vi.mock('../supabaseService', async () => {
  const real = await vi.importActual<Record<string, unknown>>('../supabaseService');
  return {
    ...real,
    getAllClaims: vi.fn(async () => [{ id: 'k1', claim_number: 'CLM-1', client_name: 'Rina Uji', policy_number: 'POL-1', amount_estimated: 5_000_000, status: h.status }]),
    updateClaimStatus: vi.fn(async (id: string, status: string) => { h.sent.push({ claim_id: id, status }); return true; }),
    callGateway: vi.fn(async (action: string, params: Record<string, unknown>) => {
      if (action !== 'admin_update_claim') return { data: [] };
      if (h.error) return { error: h.error };
      h.sent.push(params);
      return { data: {} };
    }),
  };
});
import { ClaimsAdminView } from '../../components/admin/AdminViews';
import { ToastProvider } from '../../components/ui';

const open = async (button: RegExp) => {
  render(<ToastProvider><ClaimsAdminView /></ToastProvider>);
  fireEvent.click(await screen.findByRole('button', { name: button }));
  return within(await screen.findByRole('dialog'));
};

describe('keputusan klaim admin', () => {
  beforeEach(() => { h.sent = []; h.error = null; h.status = 'SUBMITTED'; });
  afterEach(cleanup);

  it('setujui: menampilkan klaim, pengaju dan nominal, lalu wajib isi nominal', async () => {
    const d = await open(/^(Setujui|Approve)$/);
    expect(h.sent).toEqual([]);
    expect(d.getByText('CLM-1')).toBeTruthy();
    expect(d.getByText('Rina Uji')).toBeTruthy();
    expect(d.getByText(/5\.000\.000/)).toBeTruthy();
    fireEvent.click(d.getByRole('button', { name: /Simpan/ }));
    expect(d.getByRole('alert').textContent).toMatch(/nominal/);
    expect(h.sent).toEqual([]);
    fireEvent.change(d.getByLabelText('Nominal disetujui'), { target: { value: '4500000' } });
    fireEvent.change(d.getByLabelText(/referensi/), { target: { value: 'SK-9' } });
    fireEvent.click(d.getByRole('button', { name: /Simpan/ }));
    await waitFor(() => expect(h.sent).toEqual([
      { claim_id: 'k1', status: 'APPROVED', adjuster_notes: 'Nominal disetujui: Rp 4.500.000. Referensi: SK-9' },
    ]));
  });

  it('tolak: wajib alasan, dan batal tidak mengirim apa pun', async () => {
    const d = await open(/^(Tolak|Reject)$/);
    fireEvent.click(d.getByRole('button', { name: /Simpan/ }));
    expect(d.getByRole('alert').textContent).toMatch(/alasan/i);
    fireEvent.click(d.getByRole('button', { name: 'Batal' }));
    expect(h.sent).toEqual([]);
  });

  it('dibayar: wajib nominal dan referensi, penolakan server tampil di dialog', async () => {
    h.status = 'APPROVED';
    h.error = 'Hanya tim keuangan yang dapat menandai klaim sebagai Dibayarkan.';
    const d = await open(/^Tandai dibayar$/i);
    fireEvent.change(d.getByLabelText('Nominal dibayarkan'), { target: { value: '4500000' } });
    fireEvent.click(d.getByRole('button', { name: /Simpan/ }));
    expect(d.getByRole('alert').textContent).toMatch(/referensi/);
    fireEvent.change(d.getByLabelText('Nomor referensi pembayaran'), { target: { value: 'TRF-1' } });
    fireEvent.click(d.getByRole('button', { name: /Simpan/ }));
    await waitFor(() => expect(d.getByRole('alert').textContent).toMatch(/tim keuangan/));
  });
});
