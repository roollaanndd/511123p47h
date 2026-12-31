import { describe, expect, it } from 'vitest';
import { namaAksi, namaAplikasi, namaCaraBayar, namaPeran, namaStatusB2B, namaStatusDokumen } from '../../lib/namaAdmin';
import { UserRole } from '../../types';

describe('nama untuk kode database di Admin', () => {
  it('setiap peran punya nama, tidak ada kode yang tampil', () => {
    for (const peran of Object.values(UserRole)) expect(namaPeran(peran)).not.toMatch(/_|[A-Z]{4,}/);
    expect(namaPeran('FINANCE')).toBe('Staf keuangan');
    expect(namaPeran('PERAN_BARU')).toBe('Peran baru');
    expect(namaPeran(null)).toBe('-');
  });
  it('aplikasi yang boleh dibuka disebut dengan namanya', () => {
    expect(namaAplikasi('AGENT')).toBe('Agent App');
    expect(namaAplikasi('FINANCE_MANAGER')).toBe('Dashboard Admin');
    expect(namaAplikasi(null)).toBe('-');
  });
  it('cara bayar beserta kanalnya', () => {
    expect(namaCaraBayar('VIRTUAL_ACCOUNT', 'BCA')).toBe('virtual account BCA');
    expect(namaCaraBayar('QRIS', 'QRIS')).toBe('QRIS');
    expect(namaCaraBayar('CARA_BARU')).toBe('cara baru');
    expect(namaCaraBayar(null, null)).toBe('');
  });
  it('status klien korporat dan dokumen', () => {
    for (const s of ['SUBMITTED', 'REVIEWING', 'QUOTED', 'ACCEPTED', 'REJECTED', 'INVOICED', 'PAID', 'ISSUED', 'CANCELLED', 'UNDERWRITING']) expect(namaStatusB2B(s)).not.toMatch(/[A-Z]{3,}|_/);
    expect(namaStatusB2B('INVOICED')).toBe('Menunggu dibayar');
    expect(namaStatusDokumen('AGENT')).toBe('Mitra');
  });
  it('aksi di jejak aktivitas menjadi kalimat', () => {
    expect(namaAksi('admin_approve_withdrawal')).toBe('Menyetujui penarikan');
    expect(namaAksi('admin_list_users')).toBe('Melihat pengguna');
    expect(namaAksi('admin_backup_export')).toBe('Membuat salinan data');
    expect(namaAksi('get_my_orders')).toBe('Melihat order');
    expect(namaAksi('wacrm_webhook_event')).toBe('Wacrm webhook event');
  });
});
