// M-03: beranda nasabah tidak boleh menyebut perlindungan yang tidak ada.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { Language } from '../../types';
import { customerProtection, customerOrderStatusLabel } from '../customerProtection';

const h = vi.hoisted(() => ({ orders: [] as unknown[], fail: false }));
vi.mock('../supabaseService', () => ({
  getCustomerOrders: vi.fn(async () => { if (h.fail) throw new Error('gateway'); return h.orders; }),
  getAgentOrders: vi.fn(async () => []),
  getCustomerClaims: vi.fn(async () => []),
  getNotifications: vi.fn(async () => []),
  getLeaderboard: vi.fn(async () => []),
  getTncRecord: vi.fn(async () => null),
  fetchWebsiteSection: vi.fn(async () => null),
}));
vi.mock('../../components/PromoBanner', () => ({ default: () => null }));
vi.mock('../../components/shared/PathyChat', () => ({ default: () => null, PATHY_OPEN_EVENT: 'pathy' }));
vi.mock('../../components/shared/PlatformBroadcastBanner', () => ({ default: () => null }));
vi.mock('../../components/OnboardingFlow', () => ({ default: () => null, needsOnboarding: () => false }));

const day = (n: number) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const order = (status: string, x: Record<string, unknown> = {}) => ({
  id: `o-${status}`, order_number: 'SP-1', product_code: 'CAR', product_name: 'Asuransi Mobil', vehicle_type: 'CAR',
  status, total_premium: 4_000_000, start_date: day(-30), end_date: day(300), created_at: new Date().toISOString(), ...x,
}) as never;

describe('customerProtection', () => {
  it('order dibatalkan atau ditolak bukan perlindungan', () => {
    expect(customerProtection([order('CANCELLED'), order('REJECTED')])).toEqual({ kind: 'NONE', endedOn: null });
  });
  it('aktif hanya untuk ISSUED yang masih dalam masa berlaku, hari terakhir ikut dihitung', () => {
    expect(customerProtection([order('ISSUED', { end_date: day(0) })])).toMatchObject({ kind: 'ACTIVE', until: day(0) });
    expect(customerProtection([order('ISSUED', { end_date: day(-1) })])).toEqual({ kind: 'NONE', endedOn: day(-1) });
    expect(customerProtection([order('ISSUED', { start_date: day(5) })])).toMatchObject({ kind: 'ISSUED', startsOn: day(5) });
    expect(customerProtection([order('ISSUED', { end_date: null })])).toMatchObject({ kind: 'ISSUED', startsOn: null });
  });
  it('polis aktif tidak tertutup oleh order baru yang dibatalkan atau diproses', () => {
    const r = customerProtection([order('CANCELLED'), order('SUBMITTED'), order('ISSUED')]);
    expect(r.kind).toBe('ACTIVE');
  });
  it('sedang diproses sampai polis terbit', () => {
    for (const s of ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED']) {
      expect(customerProtection([order(s)]).kind).toBe('PROCESSING');
    }
  });
  it('label "aktif" hanya untuk polis yang berlaku', () => {
    expect(customerOrderStatusLabel(order('ISSUED')).id).toBe('Polis aktif');
    expect(customerOrderStatusLabel(order('ISSUED', { end_date: day(-2) })).id).toBe('Polis berakhir');
    expect(customerOrderStatusLabel(order('APPROVED')).id).not.toMatch(/aktif/i);
  });
});

describe('Beranda nasabah', () => {
  beforeEach(() => { h.orders = []; h.fail = false; localStorage.clear(); });
  afterEach(cleanup);

  const open = async () => {
    const { default: CustomerPortal } = await import('../../components/customer/CustomerPortal');
    return render(
      <CustomerPortal currentUser={{ id: 'u1', name: 'Rina Uji', role: 'CUSTOMER', trustScore: 85 }}
        onLogout={() => {}} lang={Language.ID} products={[]} />,
    );
  };
  const text = () => document.body.textContent ?? '';

  it('nasabah baru: belum punya polis, tanpa skor dan tanpa kata aktif', async () => {
    await open();
    await screen.findByText('Belum ada polis');
    expect(text()).not.toMatch(/terlindungi dengan baik|Proteksi Aktif|polis aktif|\/ ?100/i);
    expect(text()).not.toContain('85');
  });

  it('order dibatalkan: tidak ada klaim perlindungan, termasuk di kartu Pathy', async () => {
    h.orders = [order('CANCELLED')];
    await open();
    await screen.findByText('Belum ada polis');
    expect(text()).not.toMatch(/Proteksi Aktif|1 polis aktif|kamu aktif/i);
  });

  it('sedang diproses: menampilkan statusnya', async () => {
    h.orders = [order('UNDER_REVIEW')];
    await open();
    await screen.findByText('Pengajuan sedang diproses');
    expect(text()).toContain('Sedang diperiksa');
    expect(text()).toContain('belum berlaku');
    expect(text()).not.toMatch(/kamu aktif|Perlindungan aktif/i);
  });

  it('polis berlaku: aktif sampai tanggal berakhir', async () => {
    h.orders = [order('ISSUED')];
    await open();
    await screen.findByText(/^Aktif sampai /);
  });

  it('gagal memuat: tidak menyimpulkan apa pun', async () => {
    h.fail = true;
    await open();
    await screen.findByText('Status polis belum bisa dimuat');
    expect(text()).not.toContain('Belum ada polis');
  });

  it('riwayat dan profil tidak lagi menampilkan skor karangan', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
    for (const f of ['components/customer/CustomerPortal.tsx', 'components/UserProfile.tsx']) {
      expect(read(f), f).not.toMatch(/trustScore|pencairan instan|instant payouts/i);
    }
    expect(read('App.tsx')).not.toMatch(/trust_score \?\? 85/);
  });
});

describe('Pathy Insights', () => {
  beforeEach(() => { h.orders = []; h.fail = false; });
  afterEach(cleanup);
  const open = async () => {
    const { default: PathyInsights } = await import('../../components/shared/pathy/PathyInsights');
    render(<PathyInsights en={false} isAgent={false} userId="u1" salutation="Halo" actions={[]} onAsk={() => {}} />);
  };

  it('tidak bilang semua beres saat data gagal dimuat', async () => {
    h.fail = true;
    await open();
    await screen.findByText(/belum bisa dimuat/i);
    expect(document.body.textContent).not.toMatch(/Semua beres/);
    expect(document.body.textContent).toContain('—');
  });

  it('polis yang sudah berakhir tidak dihitung aktif', async () => {
    h.orders = [order('ISSUED', { end_date: day(-3) })];
    await open();
    await waitFor(() => expect(document.body.textContent).toMatch(/0Polis aktif/));
  });
});
