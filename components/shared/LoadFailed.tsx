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

/**
 * Muat ulang gagal, tetapi daftar dari pemuatan sebelumnya masih ada: daftar itu
 * tetap tampil dan keterangan ini berdiri di atasnya.
 */
export const ListOutdated: React.FC<{ what: string; onRetry: () => void }> = ({ what, onRetry }) => (
  <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
    <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">{what} terbaru gagal dimuat. Daftar ini mungkin belum yang terakhir.</p>
    <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">Coba lagi</Button>
  </div>
);

export default LoadFailed;
