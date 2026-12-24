// renewalModal.test.tsx: agen harus mengonfirmasi ulang sebelum perpanjangan dikirim (F8).
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ createPolicyOrder: vi.fn(), listPurchasableInsurerProducts: vi.fn(), upsertRenewal: vi.fn() }));
vi.mock('../supabaseService', () => api);
import RenewalModal from '../../components/agent/RenewalModal';
import { SPPA_DECLARATIONS } from '../../supabase/functions/_shared/insuredKyc';
import { Language } from '../../types';

const order = {
  id: 'o1', client_name: 'Nasabah Contoh', client_phone: '081200000001', client_ktp: '3171010101900001', product_name: 'Motor', product_code: 'M',
  vehicle_type: 'MOTORCYCLE', coverage_type: 'TLO', sum_insured: 1, total_premium: 1, base_premium: 1, end_date: '2027-01-01',
  vehicle_details: { declarations: Object.fromEntries(SPPA_DECLARATIONS.map(d => [d.key, true])) },
} as any;
beforeEach(() => { api.createPolicyOrder.mockReset().mockResolvedValue({ id: 'n' }); api.upsertRenewal.mockResolvedValue(undefined); });

it('centang mulai kosong, order baru dikirim setelah semuanya dikonfirmasi, galat server ditampilkan', async () => {
  const onSuccess = vi.fn();
  render(<RenewalModal order={order} agentId="a1" lang={Language.ID} onClose={vi.fn()} onSuccess={onSuccess} />);
  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(boxes).toHaveLength(SPPA_DECLARATIONS.length);
  expect(boxes.some(b => b.checked)).toBe(false);

  const submit = () => fireEvent.click(screen.getByText('Buat order perpanjangan'));
  submit();
  expect(screen.getByRole('alert').textContent).toMatch(/email/i);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nasabah@contoh.id' } });
  submit();
  expect(screen.getByRole('alert').textContent).toMatch(/pernyataan/);
  expect(api.createPolicyOrder).not.toHaveBeenCalled();

  boxes.forEach(b => fireEvent.click(b));
  api.createPolicyOrder.mockRejectedValueOnce(new Error('Nomor HP nasabah tidak boleh nomor HP Anda sendiri.'));
  submit();
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Nomor HP nasabah'));
  submit();
  await screen.findByText(/kirim tautan SPPA/);
  expect(api.createPolicyOrder.mock.lastCall![0]).toMatchObject({ client_email: 'nasabah@contoh.id' });
  fireEvent.click(screen.getByText('Selesai'));
  expect(onSuccess).toHaveBeenCalled();
});
