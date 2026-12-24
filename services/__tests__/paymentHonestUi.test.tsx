// Selama server tidak menyatakan pembayaran online aktif, tidak ada layar yang
// menawarkan, menjanjikan, atau menyatakan pembayaran.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const gateway = vi.hoisted(() => ({ callGateway: vi.fn(), callPublicGateway: vi.fn() }));
vi.mock('../db', async (orig) => ({ ...(await orig() as object), ...gateway }));

import StepPayment from '../../components/car-wizard/StepPayment';
import { createPaymentBill, createXenditInvoice, isOnlinePaymentAvailable, resetPaymentAvailability } from '../paymentService';
import { computeOrderBillingState } from '../billingCycle';

const read = (p: string) => readFileSync(p, 'utf8');
beforeEach(() => { resetPaymentAvailability(); gateway.callGateway.mockReset(); gateway.callPublicGateway.mockReset(); });

describe('ketersediaan dari server', () => {
  it('gagal, jawaban aneh, atau server lama = belum aktif, dan tidak ada permintaan tagihan', async () => {
    for (const reply of [{ error: 'Unknown action' }, {}, { data: {} }, { data: { online_payment: 'true' } }, undefined]) {
      resetPaymentAvailability();
      gateway.callPublicGateway.mockResolvedValue(reply);
      expect(await isOnlinePaymentAvailable()).toBe(false);
    }
    resetPaymentAvailability();
    gateway.callPublicGateway.mockRejectedValue(new Error('putus'));
    expect(await createPaymentBill('o')).toMatchObject({ ok: false, code: 'PAYMENT_NOT_AVAILABLE' });
    expect(await createXenditInvoice({ order_id: 'o', order_number: '', client_name: '', product_name: '', total_premium: 1 })).toBeNull();
    expect(gateway.callGateway).not.toHaveBeenCalled();
  });

  it('aktif: hanya order_id yang dikirim, nominal tidak pernah', async () => {
    gateway.callPublicGateway.mockResolvedValue({ data: { online_payment: true } });
    gateway.callGateway.mockResolvedValue({ data: { invoice_url: 'https://pay.example/x' } });
    await createXenditInvoice({ order_id: 'o', order_number: 'n', client_name: 'c', product_name: 'p', total_premium: 1 });
    expect(gateway.callGateway).toHaveBeenCalledWith('create_payment_bill', { order_id: 'o' });
  });
});

describe('langkah terakhir wizard mobil nasabah', () => {
  it('mengirim pengajuan dan menjelaskan petunjuk resmi, tanpa rekening atau metode palsu', () => {
    const onSubmit = vi.fn();
    render(<StepPayment totalPayable={5_360_000} onlinePayment={false} onSubmit={onSubmit} loading={false} />);
    expect(document.body.textContent).toContain('petunjuk pembayaran resmi');
    expect(document.body.textContent).not.toMatch(/BCA|5730|Nomor QS|Soon|E-Wallet|QRIS|Virtual Account|lunas|berhasil/i);
    expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('wizard tidak pernah menyebut pembayaran berhasil', () => {
    expect(read('components/CarInsuranceWizard.tsx')).not.toMatch(/Pembayaran Berhasil|Pesanan Saya|Bayar Nanti/i);
  });

  it('ringkasan memakai pintu yang sama dengan tombol bawah, jadi order yang perlu ditinjau tidak melompat', () => {
    expect(read('components/CarInsuranceWizard.tsx')).toContain('handleFinalPayment={handleCheckout}');
  });
});

describe('status tagihan', () => {
  const order = { created_at: '2026-12-01T00:00:00Z', status: 'ISSUED', payment_status: 'UNPAID', total_premium: 100 };
  const now = Date.parse('2026-12-10T00:00:00Z');

  it('jatuh tempo dari server menang atas hitungan 30 hari', () => {
    expect(computeOrderBillingState({ ...order, payment_due_at: '2026-12-15T00:00:00Z' }, null, now)).toMatchObject({ dueAt: '2026-12-15T00:00:00Z', daysRemaining: 5 });
  });

  it('order lunas tidak tertutup tagihan lama yang masih PENDING', () => {
    expect(computeOrderBillingState({ ...order, payment_status: 'PAID' }, { status: 'PENDING' }, now).status).toBe('PAID');
  });

  it('pembayaran yang nominalnya tidak cocok bukan pelunasan', () => {
    expect(computeOrderBillingState(order, { status: 'AMOUNT_MISMATCH', paid_at: '2026-12-09T00:00:00Z' }, now).isPaid).toBe(false);
  });
});
