// Data Dompet untuk dua layarnya: Dompet dan Tarik dana (v2.77.0).
//
// Angka terakhir disimpan hanya di memori aplikasi, tidak pernah ke
// penyimpanan HP, dan hanya untuk akun yang sama. Gunanya dua: pindah layar
// tidak memuat kerangka lagi, dan saat sinyal hilang saldo terakhir tetap
// terlihat lengkap dengan jamnya. Penarikan hanya dibuka oleh angka yang baru
// saja dibaca dari server (`phase === 'fresh'`).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAgentCoinBalance, getAgentCommissions, getMyWallet, getMyWalletTransactions, getMyWithdrawals, supabase,
  type AgentWallet, type SpCommission, type WalletTransaction, type Withdrawal,
} from '../../../services/supabaseService';

export interface DompetData {
  wallet: AgentWallet | null;
  txns: WalletTransaction[];
  withdrawals: Withdrawal[];
  coins: number;
  /** null = daftar komisi gagal dibaca; saldo dan penarikan tetap berlaku. */
  commissions: SpCommission[] | null;
}
interface Snapshot { agentId: string; at: number; data: DompetData }
export type DompetPhase = 'loading' | 'fresh' | 'failed';

let last: Snapshot | null = null;
/** Dipanggil saat portal ditutup (mis. keluar akun). */
export const forgetDompet = () => { last = null; };

export function useDompet(agentId: string) {
  const [snap, setSnap] = useState<Snapshot | null>(() => (last && last.agentId === agentId ? last : null));
  const [phase, setPhase] = useState<DompetPhase>('loading');
  const run = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++run.current;
    setPhase('loading');
    try {
      // Tanpa sesi, server hanya menjawab "kosong"; itu bukan saldo nol.
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) throw new Error('Sesi pengguna tidak tersedia. Silakan masuk kembali.');
      const [wallet, txns, withdrawals, coins, commissions] = await Promise.all([
        getMyWallet(true),
        getMyWalletTransactions(50, true),
        getMyWithdrawals(50, true),
        getAgentCoinBalance(uid, true),
        getAgentCommissions(agentId || uid, true).catch(() => null),
      ]);
      if (mine !== run.current) return;
      const next: Snapshot = { agentId, at: Date.now(), data: { wallet, txns, withdrawals, coins, commissions } };
      last = next;
      setSnap(next);
      setPhase('fresh');
    } catch (err) {
      if (mine !== run.current) return;
      console.error('Error loading agent wallet:', err);
      setPhase('failed');
    }
  }, [agentId]);

  useEffect(() => {
    void reload();
    return () => { run.current += 1; };
  }, [reload]);

  // Sinyal kembali: baca ulang sendiri, tanpa menunggu tombol ditekan.
  useEffect(() => {
    if (phase !== 'failed') return;
    const again = () => { void reload(); };
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [phase, reload]);

  return { data: snap?.data ?? null, at: snap?.at ?? null, phase, reload };
}
