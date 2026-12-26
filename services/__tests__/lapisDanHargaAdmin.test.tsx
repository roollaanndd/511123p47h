// v2.96.0 — dialog menu Admin terpasang di atas halaman, dan Harga kendaraan
// tidak pernah menulis harga hanya karena halamannya dibuka.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const db = vi.hoisted(() => ({ baris: { data: [] as unknown[] | null, error: null as { message: string } | null }, insert: vi.fn(), upsert: vi.fn() }));
vi.mock('../supabaseService', async (asli) => {
  const baca = () => { const q: any = { order: () => q, then: (ok: any, no: any) => Promise.resolve(db.baris).then(ok, no) }; return q; };
  return {
    ...(await asli<typeof import('../supabaseService')>()),
    supabase: { from: () => ({ select: baca, insert: db.insert, upsert: db.upsert }) },
  };
});

import { ConfirmDialogProvider } from '../../components/ui/ConfirmDialog';
import { ToastProvider } from '../../components/ui/Toast';
import AdminModal from '../../components/admin/shared/AdminModal';
import VehiclePricelistAdmin from '../../components/admin/VehiclePricelistAdmin';

const tampil = (isi: React.ReactNode) => render(<ToastProvider><ConfirmDialogProvider>{isi}</ConfirmDialogProvider></ToastProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  db.baris = { data: [], error: null };
  db.insert.mockResolvedValue({ error: null });
  db.upsert.mockResolvedValue({ error: null });
});

describe('dialog menu Admin', () => {
  it('dirender di luar halaman, memakai kelas Admin, dan Esc menutupnya', () => {
    const onClose = vi.fn();
    tampil(<main data-testid="halaman"><AdminModal title="Ubah profil" onClose={onClose}>isi</AdminModal></main>);
    const dialog = screen.getByRole('dialog', { name: 'Ubah profil' });
    expect(screen.getByTestId('halaman').contains(dialog)).toBe(false);
    expect(dialog.closest('.adm4')).toBeTruthy();
    expect(document.documentElement.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Harga kendaraan', () => {
  it('daftar kosong tidak diisi sendiri', async () => {
    tampil(<VehiclePricelistAdmin />);
    expect(await screen.findByText(/Belum ada harga khusus/)).toBeTruthy();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('gagal memuat bukan daftar kosong, dan tidak menulis apa pun', async () => {
    db.baris = { data: null, error: { message: 'timeout' } };
    tampil(<VehiclePricelistAdmin />);
    expect(await screen.findByText('Daftar harga belum bisa dimuat.')).toBeTruthy();
    expect(screen.queryByText(/Belum ada harga khusus/)).toBeNull();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('harga bawaan ditulis setelah disetujui saja', async () => {
    tampil(<VehiclePricelistAdmin />);
    await screen.findByText(/Belum ada harga khusus/);
    fireEvent.click(screen.getByRole('button', { name: 'Ambil harga bawaan' }));
    expect(await screen.findByText(/^Tambahkan \d+ harga bawaan\?$/)).toBeTruthy();
    expect(db.insert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tambahkan' }));
    await waitFor(() => expect(db.insert).toHaveBeenCalled());
  });
});
