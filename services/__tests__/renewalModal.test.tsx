// renewalModal.test.tsx: agen harus mengonfirmasi ulang sebelum perpanjangan dikirim (F8).
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ createPolicyOrder: vi.fn(), listPurchasableInsurerProducts: vi.fn(), upsertRenewal: vi.fn(), getActiveOjkRateSet: vi.fn() }));
vi.mock('../supabaseService', () => api);
import RenewalModal from '../../components/agent/RenewalModal';
import { SPPA_DECLARATIONS } from '../../supabase/functions/_shared/insuredKyc';
import { getBaseRateByBand } from '../ojkRates';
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

const fillAndSubmit = async () => {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nasabah@contoh.id' } });
  screen.getAllByRole('checkbox').forEach(b => fireEvent.click(b));
  fireEvent.click(screen.getByText('Buat order perpanjangan'));
};
const moto = { ...order, sum_insured: 20_000_000, zone: 2, base_premium: 100_000, addon_premium: 0, total_premium: 160_000, net_premium: 160_000, commission_rate: 0.1, commission_amount: 10_000 };
const below = () => Object.assign(new Error('Premi di bawah tarif minimum OJK.'), { code: 'PREMIUM_BELOW_OJK' });

it('tarif OJK naik: premi dihitung ulang, harga baru ditampilkan, lalu bisa dikirim', async () => {
  api.getActiveOjkRateSet.mockResolvedValue(null);
  api.createPolicyOrder.mockRejectedValueOnce(below());
  render(<RenewalModal order={moto} agentId="a1" lang={Language.ID} onClose={vi.fn()} onSuccess={vi.fn()} />);
  await fillAndSubmit();
  expect((await screen.findByText(/Tarif OJK sudah berubah/)).textContent).toMatch(/sebelumnya/);
  expect(api.createPolicyOrder).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Buat order perpanjangan'));
  await screen.findByText(/kirim tautan SPPA/);
  const sent = api.createPolicyOrder.mock.lastCall![0];
  const expected = Math.round(20_000_000 * getBaseRateByBand('MOTORCYCLE', 'TLO', 2, 1, 'MID'));
  expect(sent.base_premium).toBe(expected);
  expect(sent.total_premium).toBe(160_000 + expected - 100_000);
});

it('tidak bisa dihitung ulang: diarahkan ke penawaran baru, bukan "muat ulang"', async () => {
  api.getActiveOjkRateSet.mockResolvedValue(null);
  api.createPolicyOrder.mockRejectedValueOnce(below());
  render(<RenewalModal order={{ ...moto, zone: null }} agentId="a1" lang={Language.ID} onClose={vi.fn()} onSuccess={vi.fn()} />);
  await fillAndSubmit();
  expect((await screen.findByRole('alert')).textContent).toContain('Buat penawaran baru');
});

it('polis multi-tahun tidak bisa disalin menjadi perpanjangan', () => {
  render(<RenewalModal order={{ ...moto, vehicle_details: { policy_term_years: 3 } }} agentId="a1" lang={Language.ID} onClose={vi.fn()} onSuccess={vi.fn()} />);
  expect(screen.getByRole('alert').textContent).toContain('lebih dari 1 tahun');
  expect((screen.getByText('Buat order perpanjangan') as HTMLButtonElement).disabled).toBe(true);
});
