// v2.71.0 — backup hanya manual, wajib kata sandi, isi hanya terenkripsi.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const insert = vi.fn();
const callGateway = vi.fn();

vi.mock('../supabaseService', () => ({
  supabase: { from: () => ({ insert }) },
}));
vi.mock('../db', () => ({ callGateway }));

import { performBackup, decryptBackup, MIN_BACKUP_PASSPHRASE } from '../backupService';

beforeEach(() => {
  insert.mockReset().mockResolvedValue({ error: null });
  callGateway.mockReset();
});

describe('performBackup (v2.71.0)', () => {
  it('menolak kata sandi pendek tanpa memanggil server', async () => {
    const r = await performBackup('pendek');
    expect(r.success).toBe(false);
    expect(r.error).toContain(String(MIN_BACKUP_PASSPHRASE));
    expect(callGateway).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('tidak menyimpan apa pun bila ekspor server ditolak', async () => {
    callGateway.mockResolvedValue({ data: null, error: 'Forbidden: backup export hanya MASTER_ADMIN' });
    const r = await performBackup('kata-sandi-yang-panjang');
    expect(r.success).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it('menyimpan isi hanya dalam bentuk terenkripsi yang bisa dibuka lagi', async () => {
    callGateway.mockResolvedValue({ data: { tables: { sp_clients: [{ id: 1, name: 'Budi', ktp: '3171000000000001' }] } }, error: null });
    const r = await performBackup('kata-sandi-yang-panjang');
    expect(r.success).toBe(true);
    const row = insert.mock.calls[0][0];
    expect(row.backup_type).toBe('MANUAL');
    expect(JSON.stringify(row.payload)).not.toContain('Budi');
    expect(row.payload.encrypted).toBe(true);
    expect(typeof row.encrypted_data).toBe('string');
    const plain = await decryptBackup(row.encrypted_data, 'kata-sandi-yang-panjang');
    expect(plain).toContain('3171000000000001');
  });

  it('portal admin tidak lagi menjalankan backup otomatis', () => {
    const src = readFileSync('components/admin/AdminPortal.tsx', 'utf8');
    expect(src).not.toMatch(/shouldAutoBackup|performBackup\(/);
    const pengaturan = readFileSync('components/admin/meja/PengaturanAdmin.tsx', 'utf8');
    expect(pengaturan).toMatch(/peran === UserRole\.MASTER_ADMIN\s*\? <><SalinanData \/>/);
  });
});
