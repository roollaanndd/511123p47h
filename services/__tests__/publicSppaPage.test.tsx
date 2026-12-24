// Halaman /sppa/:token: nasabah baru bisa "Saya setuju dan lanjut bayar"
// setelah semua persetujuan dicentang dan nama diketik sama persis.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const getPublicSppa = vi.fn();
const confirmPublicSppa = vi.fn();

vi.mock('../sppaConsent', async () => {
  const actual = await vi.importActual<typeof import('../sppaConsent')>('../sppaConsent');
  return { ...actual, getPublicSppa: (...a: unknown[]) => getPublicSppa(...a), confirmPublicSppa: (...a: unknown[]) => confirmPublicSppa(...a) };
});
vi.mock('../db', () => ({ callGateway: vi.fn(), callPublicGateway: vi.fn(), supabase: {} }));

import PublicSppaPage from '../../components/public/PublicSppaPage';
import { CUSTOMER_CONSENT_ITEMS } from '../../supabase/functions/_shared/sppaConsent';

const TOKEN = 'a'.repeat(80);
const SPPA = {
  order: {
    order_number: 'SP-ORD-0002',
    product_name: 'Auto Comprehensive',
    insurer_name: 'Asuransi Contoh',
    coverage_type: 'COMPREHENSIVE',
    sum_insured: 250_000_000,
    start_date: '2026-12-20',
    end_date: '2027-12-20',
    base_premium: 6_000_000,
    admin_fee: 50_000,
    stamp_duty: 10_000,
    total_premium: 6_060_000,
    client_name: 'Siti Rahma',
    vehicle_details: {
      make: 'Honda', model: 'HR-V', plate: 'B 9 ABC',
      insured: { name: 'Siti Rahma', nik: '3171********0002', phone: '0812*****999' },
      declarations: { private_use: true, info_true: true },
    },
    photo_assessment: { status: 'LOLOS', score: 88, threshold: 70 },
  },
  content_hash: 'f'.repeat(64),
  terms_version: '2026-12-draft-1',
  consent: null,
  payment_state: 'OPEN',
  online_payment: true,
  agent_contact: { name: 'Andi', phone: '081200000001' },
  link_expires_at: '2026-12-23T08:00:00Z',
};

describe('PublicSppaPage', () => {
  beforeEach(() => {
    getPublicSppa.mockReset();
    confirmPublicSppa.mockReset();
  });

  it('gates payment behind every consent and the typed name', async () => {
    getPublicSppa.mockResolvedValue({ ok: true, sppa: SPPA });
    confirmPublicSppa.mockResolvedValue({ ok: true, invoiceUrl: null, paymentState: 'WAITING_REVIEW', consent: { method: 'CUSTOMER_LINK' }, error: null, code: null });
    render(<PublicSppaPage token={TOKEN} />);

    const button = await screen.findByRole('button', { name: /Saya setuju dan lanjut bayar/i });
    expect(screen.getByText('Apa itu SPPA?')).toBeTruthy();
    expect(screen.getAllByText(/Syarat & Ketentuan Pembelian/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/indikatif dan bisa keliru/i).length).toBeGreaterThan(0);
    expect((button as HTMLButtonElement).disabled).toBe(true);

    for (const item of CUSTOMER_CONSENT_ITEMS) fireEvent.click(screen.getByText(item.label));
    expect((button as HTMLButtonElement).disabled).toBe(true);

    const name = screen.getByLabelText(/Ketik nama lengkap Anda/i);
    fireEvent.change(name, { target: { value: 'Siti' } });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(name, { target: { value: 'siti rahma' } });
    expect((button as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(button);
    await waitFor(() => expect(confirmPublicSppa).toHaveBeenCalledTimes(1));
    const arg = confirmPublicSppa.mock.calls[0][0];
    expect(arg.token).toBe(TOKEN);
    expect(arg.contentHash).toBe(SPPA.content_hash);
    expect(arg.typedName).toBe('siti rahma');
    expect(Object.values(arg.consent).every(Boolean)).toBe(true);
    expect(await screen.findByText(/Pembayaran dibuka setelah perusahaan asuransi selesai meninjau/i)).toBeTruthy();
  });

  it('lets a customer who already agreed continue straight to payment', async () => {
    getPublicSppa.mockResolvedValue({
      ok: true,
      sppa: { ...SPPA, consent: { method: 'CUSTOMER_LINK', consented_at: '2026-12-16T09:00:00Z', terms_version: '2026-12-draft-1', matches_current: true } },
    });
    render(<PublicSppaPage token={TOKEN} />);
    const button = await screen.findByRole('button', { name: /^Lanjut bayar/i });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByLabelText(/Ketik nama lengkap Anda/i)).toBeNull();
  });

  it('tanpa pembayaran online: menyetujui tetap bisa, tanpa janji halaman bayar', async () => {
    getPublicSppa.mockResolvedValue({ ok: true, sppa: { ...SPPA, online_payment: undefined } });
    confirmPublicSppa.mockResolvedValue({ ok: true, invoiceUrl: null, paymentState: 'OPEN', consent: { method: 'CUSTOMER_LINK' }, error: null, code: null });
    render(<PublicSppaPage token={TOKEN} />);
    const button = await screen.findByRole('button', { name: 'Saya setuju dengan SPPA ini' });
    expect(document.body.textContent).not.toMatch(/diproses oleh Xendit|setuju dan lanjut bayar/i);
    for (const item of CUSTOMER_CONSENT_ITEMS) fireEvent.click(screen.getByText(item.label));
    fireEvent.change(screen.getByLabelText(/Ketik nama lengkap Anda/i), { target: { value: 'Siti Rahma' } });
    fireEvent.click(button);
    expect(await screen.findByText(/Persetujuan Anda tersimpan\..*petunjuk pembayaran resmi/i)).toBeTruthy();
  });

  it('sudah setuju dan pembayaran online mati: tidak ada tombol yang tidak berguna', async () => {
    getPublicSppa.mockResolvedValue({
      ok: true,
      sppa: { ...SPPA, online_payment: false, consent: { method: 'CUSTOMER_LINK', consented_at: '2026-12-16T09:00:00Z', terms_version: '2026-12-draft-1', matches_current: true } },
    });
    render(<PublicSppaPage token={TOKEN} />);
    expect(await screen.findByText('Anda sudah menyetujui SPPA ini.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /bayar|setuju/i })).toBeNull();
  });

  it('shows a clear message for an invalid link', async () => {
    getPublicSppa.mockResolvedValue({ ok: false, reason: 'INVALID', message: 'Tautan SPPA tidak valid atau sudah kedaluwarsa.' });
    render(<PublicSppaPage token={TOKEN} />);
    expect(await screen.findByText('Tautan SPPA tidak berlaku')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Saya setuju/i })).toBeNull();
  });
});
