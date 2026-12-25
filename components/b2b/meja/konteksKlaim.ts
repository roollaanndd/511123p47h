// Siapa pun di dalam portal bisa membuka formulir lapor klaim: menu Klaim,
// order yang polisnya sudah terbit, atau satu unit di daftarnya.
import { createContext, useContext } from 'react';

export interface TujuanLapor { batchId?: string; itemId?: string; nomor?: string }
/** Null bila klaim belum bisa dilaporkan di sini (server lama, atau mode pantau). */
export const KonteksLapor = createContext<((t: TujuanLapor) => void) | null>(null);
export const useLaporKlaim = () => useContext(KonteksLapor);
