import React from 'react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';

/**
 * Pengganti daftar yang gagal dimuat. Keadaan kosong ("Tidak ada order") hanya
 * boleh tampil bila server memang menjawab kosong.
 */
const LoadFailed: React.FC<{ what: string; onRetry: () => void }> = ({ what, onRetry }) => (
  <EmptyState
    pose="oops"
    size="sm"
    title={`${what} gagal dimuat`}
    description="Datanya belum diketahui. Periksa koneksi internet, lalu coba lagi."
    action={<Button variant="secondary" onClick={onRetry}>Coba lagi</Button>}
  />
);

export default LoadFailed;
