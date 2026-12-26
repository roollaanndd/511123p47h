// v2.95.0 — halaman Admin yang dibuat ulang: Angka bisnis, Pembayaran, Keamanan,
// dan Pengaturan. Yang dijaga: kegagalan tidak pernah tampil sebagai angka nol
// atau daftar kosong, dan salinan data selalu butuh kata sandi yang cocok.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const server = vi.hoisted(() => ({
  mintaKeamanan: vi.fn(), mintaStatistik: vi.fn(), mintaTimMarketing: vi.fn(), profilMitra: vi.fn(),
  getOnlineUsers: vi.fn(), getAdminPayments: vi.fn(), listBackups: vi.fn(), performBackup: vi.fn(), downloadBackup: vi.fn(),
}));
vi.mock('../adminBerkas', async (asli) => ({
  ...(await asli<typeof import('../adminBerkas')>()),
  mintaKeamanan: server.mintaKeamanan, mintaStatistik: server.mintaStatistik, mintaTimMarketing: server.mintaTimMarketing, profilMitra: server.profilMitra,
}));
vi.mock('../supabaseService', async (asli) => ({
  ...(await asli<typeof import('../supabaseService')>()), getOnlineUsers: server.getOnlineUsers, getAdminPayments: server.getAdminPayments,
}));
vi.mock('../backupService', async (asli) => ({
  ...(await asli<typeof import('../backupService')>()), listBackups: server.listBackups, performBackup: server.performBackup, downloadBackup: server.downloadBackup,
}));

import { ToastProvider } from '../../components/ui/Toast';
import AngkaBisnis from '../../components/admin/meja/AngkaBisnis';
import KeamananAdmin from '../../components/admin/meja/KeamananAdmin';
import PembayaranAdmin from '../../components/admin/meja/PembayaranAdmin';
import PengaturanAdmin from '../../components/admin/meja/PengaturanAdmin';
import { PenyediaAdmin } from '../../components/admin/meja/PanelAdmin';
import { SP_ROLE_PERMISSIONS_KEY } from '../../components/admin/navigation';
import type { SumberAdmin } from '../berkasAdmin';

const lalu = (hari: number) => new Date(Date.now() - hari * 86_400_000).toISOString();
const bukaMenu = vi.fn();
const tampil = (isi: React.ReactNode) => render(
  <ToastProvider><PenyediaAdmin value={{ peran: 'MASTER_ADMIN', bukaMenu, bolehMenu: (id) => id !== 'account_deletions' }}>{isi}</PenyediaAdmin></ToastProvider>,
);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear(); sessionStorage.clear();
  server.mintaStatistik.mockResolvedValue({ totalPremiumIssued: 9_000_000, totalPremiumPaid: 8_000_000, pendingCommissions: 1_000_000, topAgents: [] });
  server.mintaTimMarketing.mockResolvedValue([]);
  server.profilMitra.mockResolvedValue(null);
  server.getOnlineUsers.mockResolvedValue({ total: 2, byRole: { AGENT: 2 } });
  server.listBackups.mockResolvedValue([]);
});

describe('Angka bisnis', () => {
  const order = { id: 'o1', order_number: 'SP-1', agent_id: 'm1', client_id: 'n1', client_name: 'Budi Santoso', product_name: 'Mobil All Risk', insurer_name: 'OONA', vehicle_details: {}, status: 'ISSUED', payment_status: 'PAID', total_premium: 5_000_000, created_at: lalu(3), issued_at: lalu(2), end_date: lalu(-300) };
  const isi = { berkas: [], memuat: false, menyegarkan: false, gagal: null, diperbarui: null, onUlang: () => {} };

  it('premi terbit dari order, dan setiap polis membuka berkasnya', async () => {
    const onBerkas = vi.fn();
    tampil(<AngkaBisnis {...isi} peran="MASTER_ADMIN" data={{ orders: [order] } as unknown as SumberAdmin} belum={new Set()} onBerkas={onBerkas} />);
    const ringkas = screen.getByRole('group', { name: 'Ringkasan' });
    expect(ringkas.textContent).toContain('Rp 5 jt');
    fireEvent.click(await screen.findByRole('button', { name: /Budi Santoso/ }));
    expect(onBerkas).toHaveBeenCalledWith('order-o1');
  });

  it('peran keuangan melihat ringkasan server, dan kegagalan disebut gagal', async () => {
    const { unmount } = tampil(<AngkaBisnis {...isi} peran="FINANCE" data={{} as SumberAdmin} belum={new Set()} onBerkas={() => {}} />);
    expect(await screen.findByText('Premi dibayar nasabah')).toBeTruthy();
    unmount();
    server.mintaStatistik.mockRejectedValue(new Error('x'));
    tampil(<AngkaBisnis {...isi} peran="FINANCE" data={{} as SumberAdmin} belum={new Set()} onBerkas={() => {}} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Angka belum bisa dimuat');
  });
});

describe('Pembayaran premi', () => {
  const bayar = (p = {}) => ({ id: 'p1', order_id: 'o1', external_id: 'x', amount: 4_000_000, currency: 'IDR', status: 'PENDING', created_at: lalu(1), sp_policy_orders: { order_number: 'SP-0001', client_name: 'Budi Santoso', product_name: 'Mobil' }, ...p });

  it('yang menunggu di atas, angkanya menyaring, dan tautan asing tidak dibuka', async () => {
    server.getAdminPayments.mockResolvedValue([
      bayar({ invoice_url: 'https://checkout.xendit.co/web/abc' }),
      bayar({ id: 'p2', status: 'PAID', paid_amount: 6_000_000, paid_at: lalu(2), payment_method: 'VIRTUAL_ACCOUNT', payment_channel: 'BCA', sp_policy_orders: { order_number: 'SP-0002', client_name: 'Sari Dewi' } }),
      bayar({ id: 'p3', invoice_url: 'javascript:alert(1)', sp_policy_orders: { order_number: 'SP-0003', client_name: 'Joko' } }),
    ]);
    const onBerkas = vi.fn();
    const { container } = tampil(<PembayaranAdmin onBerkas={onBerkas} />);
    await screen.findByText('Budi Santoso');
    expect(container.textContent).toContain('virtual account BCA');
    expect(container.textContent).not.toMatch(/PENDING|PAID|VIRTUAL_ACCOUNT/);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Ringkasan pembayaran' })).getByRole('button', { name: /Sudah dibayar/ }));
    expect(screen.queryByText('Budi Santoso')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sari Dewi/ }));
    expect(onBerkas).toHaveBeenCalledWith('order-o1');
  });

  it('gagal memuat tidak terlihat sebagai belum ada pembayaran', async () => {
    server.getAdminPayments.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValueOnce([]);
    tampil(<PembayaranAdmin />);
    expect((await screen.findByRole('alert')).textContent).toContain('belum bisa dimuat');
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Belum ada pembayaran')).toBeTruthy();
  });
});

describe('Keamanan', () => {
  it('menampilkan hitungan server dan membuka menu yang boleh dibuka saja', async () => {
    server.mintaKeamanan.mockResolvedValue({ aktif: 2, terakhir: lalu(0), sesi: [{ last_seen: lalu(0) }, { last_seen: lalu(0.01) }] });
    const { container } = tampil(<KeamananAdmin />);
    expect(await screen.findByText(/2 orang sedang membuka aplikasi: 2 mitra/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/Login gagal/i);
    expect(screen.queryByText('Permintaan hapus akun')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Jejak aktivitas/ }));
    expect(bukaMenu).toHaveBeenCalledWith('activity_log');
  });

  it('gagal memuat bukan nol orang aktif', async () => {
    server.mintaKeamanan.mockRejectedValue(new Error('x'));
    const { container } = tampil(<KeamananAdmin />);
    expect((await screen.findByRole('alert')).textContent).toContain('Data keamanan belum bisa dimuat');
    expect(container.textContent).not.toContain('Sedang aktif');
  });
});

describe('Pengaturan', () => {
  it('salinan data hanya dibuat bila kedua kata sandi cocok dan cukup panjang', async () => {
    server.performBackup.mockResolvedValue({ success: true, label: 'x', rowCounts: {}, sizeBytes: 2048 });
    tampil(<PengaturanAdmin peran="MASTER_ADMIN" />);
    expect(await screen.findByText('Belum ada salinan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Buat salinan' }));
    const lembar = await screen.findByRole('dialog', { name: 'Buat salinan data' });
    const tombol = () => within(lembar).getByRole('button', { name: 'Buat salinan' }) as HTMLButtonElement;
    fireEvent.change(within(lembar).getByLabelText(/Kata sandi salinan/), { target: { value: 'kalimat-panjang-1' } });
    fireEvent.change(within(lembar).getByLabelText(/Tulis sekali lagi/), { target: { value: 'kalimat-panjang-2' } });
    expect(tombol().disabled).toBe(true);
    expect(lembar.textContent).toContain('Kedua kata sandi belum sama.');
    fireEvent.change(within(lembar).getByLabelText(/Tulis sekali lagi/), { target: { value: 'kalimat-panjang-1' } });
    fireEvent.submit(lembar.querySelector('form')!);
    await waitFor(() => expect(server.performBackup).toHaveBeenCalledWith('kalimat-panjang-1'));
    await waitFor(() => expect(server.listBackups).toHaveBeenCalledTimes(2));
  });

  it('gagal memuat daftar salinan bukan daftar kosong', async () => {
    server.listBackups.mockRejectedValue(new Error('permission denied'));
    tampil(<PengaturanAdmin peran="MASTER_ADMIN" />);
    expect(await screen.findByText('Daftar salinan belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum ada salinan')).toBeNull();
  });

  it('menu tiap peran: Beranda tidak bisa dimatikan, dan hanya peran yang diubah disimpan', async () => {
    tampil(<PengaturanAdmin peran="MASTER_ADMIN" />);
    await screen.findByText('Belum ada salinan');
    expect((screen.getByLabelText(/Beranda/) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Klaim'));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan pilihan' }));
    const simpan = JSON.parse(localStorage.getItem(SP_ROLE_PERMISSIONS_KEY)!);
    expect(Object.keys(simpan)).toEqual(['ADMIN']);
    expect(simpan.ADMIN).not.toContain('claims_admin');
    fireEvent.click(screen.getByRole('button', { name: 'Kembalikan Admin ke bawaan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan pilihan' }));
    expect(localStorage.getItem(SP_ROLE_PERMISSIONS_KEY)).toBeNull();
  });

  it('peran lain tidak melihat isinya', () => {
    tampil(<PengaturanAdmin peran="ADMIN" />);
    expect(screen.getByText('Hanya untuk Master Admin')).toBeTruthy();
    expect(server.listBackups).not.toHaveBeenCalled();
  });
});
