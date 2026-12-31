// Aturan layar Dompet di Apps Mitra (v2.77.0), dipisah dari tampilan supaya
// bisa diuji tanpa DOM. Semua di sini hanya membaca: tidak ada yang mengubah
// saldo, dan syarat penarikan tetap di WithdrawForm serta server.

import type { SpCommission, WalletTransaction, Withdrawal } from '../services/dbTypes';

const pick = (en: boolean, enText: string, idText: string) => (en ? enText : idText);

/** Judul mutasi dengan kata sehari-hari; kode server tidak pernah tampil. */
export function ledgerTitle(tx: Pick<WalletTransaction, 'type' | 'amount'>, en = false): string {
  switch (tx.type) {
    case 'COMMISSION_CREDIT': return pick(en, 'Commission received', 'Komisi masuk');
    case 'COIN_CREDIT': return pick(en, 'Coins paid in', 'Koin masuk');
    case 'WITHDRAWAL_DEBIT': return pick(en, 'Withdrawal', 'Penarikan dana');
    case 'WITHDRAWAL_REVERSAL': return pick(en, 'Money returned', 'Dana kembali');
    default: return tx.amount >= 0 ? pick(en, 'Money in', 'Dana masuk') : pick(en, 'Money out', 'Dana keluar');
  }
}

/** Keterangan server tanpa mengulang judulnya: "Komisi order X telah dikreditkan" → "X". */
export function ledgerNote(tx: Pick<WalletTransaction, 'description' | 'type'>): string {
  const raw = String(tx.description ?? '').trim();
  if (!raw || tx.type === 'WITHDRAWAL_DEBIT') return '';
  // Pembalikan: alasan dari tim, atau kode mesin yang diganti kata biasa.
  if (tx.type === 'WITHDRAWAL_REVERSAL') {
    const reason = /^Penarikan ditolak:\s*(.+)$/i.exec(raw);
    if (reason) return reason[1].trim().replace(/\.$/, '');
    return /disbursement|provider|HTTP/i.test(raw) ? 'Transfer ke bank tidak berhasil' : raw;
  }
  const order = /^Komisi order\s+(\S+)\s+telah dikreditkan$/i.exec(raw);
  if (order) return order[1];
  if (/^Komisi order\s+telah dikreditkan$/i.test(raw)) return '';
  // Tulisan server lama untuk komisi tim: "Override L1 dari downline – order X".
  const tim = /^Override L([12]) dari downline\s*[–—-]\s*order\s*(\S*)$/i.exec(raw);
  if (tim) return [tim[1] === '1' ? 'Dari mitra yang Anda ajak' : 'Dari mitra yang mereka ajak', tim[2]].filter(Boolean).join(', ');
  return raw.replace(/^Komisi\s+[A-Z_]*\s*—\s*/i, '').replace(/\s*—\s*/g, ', ');
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export interface DayGroup<T> { key: string; label: string; items: T[] }

/** Kelompok per hari: "Hari ini", "Kemarin", lalu tanggalnya. Urutan asli dijaga. */
export function groupByDay<T extends { created_at?: string | null }>(rows: readonly T[], en = false, now: Date = new Date()): Array<DayGroup<T>> {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const groups: Array<DayGroup<T>> = [];
  for (const row of rows) {
    const at = new Date(row.created_at ?? NaN);
    const known = Number.isFinite(at.getTime());
    const key = known ? dayKey(at) : 'lain';
    let group = groups.find(g => g.key === key);
    if (!group) {
      const label = !known ? pick(en, 'No date', 'Tanpa tanggal')
        : key === dayKey(now) ? pick(en, 'Today', 'Hari ini')
          : key === dayKey(yesterday) ? pick(en, 'Yesterday', 'Kemarin')
            : at.toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
      group = { key, label, items: [] };
      groups.push(group);
    }
    group.items.push(row);
  }
  return groups;
}

export type WithdrawalTone = 'green' | 'spark' | 'mute' | 'danger';

/** Label dan warna status penarikan. Tahap persetujuan biasa memakai satu
 *  warna (menunggu), merah hanya untuk gagal atau ditolak. */
export const withdrawalStatus = (status: string): { label: string; tone: WithdrawalTone } => {
  const map: Record<string, { label: string; tone: WithdrawalTone }> = {
    PENDING_L1: { label: 'Menunggu persetujuan 1', tone: 'spark' },
    PENDING_L2: { label: 'Menunggu persetujuan 2', tone: 'spark' },
    PENDING_L3: { label: 'Menunggu persetujuan 3', tone: 'spark' },
    APPROVED:   { label: 'Disetujui', tone: 'green' },
    PROCESSING: { label: 'Sedang ditransfer', tone: 'green' },
    DISBURSED:  { label: 'Sudah cair', tone: 'green' },
    FAILED:     { label: 'Gagal', tone: 'danger' },
    REJECTED:   { label: 'Ditolak', tone: 'danger' },
    CANCELLED:  { label: 'Dibatalkan', tone: 'mute' },
  };
  return map[status] ?? { label: status, tone: 'mute' };
};

/** Posisi di rel Diajukan → Disetujui → Ditransfer → Cair. -1 = berhenti. */
export function withdrawalStage(status: string): number {
  if (status.startsWith('PENDING')) return 1;
  if (status === 'APPROVED' || status === 'PROCESSING') return 2;
  if (status === 'DISBURSED') return 4;
  return -1;
}
export const WITHDRAWAL_STEPS = ['Diajukan', 'Disetujui', 'Ditransfer', 'Cair'] as const;

/** Penarikan yang belum selesai: masih diperiksa atau sedang ditransfer. */
export const isWithdrawalOpen = (w: Pick<Withdrawal, 'status'>) => {
  const stage = withdrawalStage(String(w.status ?? ''));
  return stage >= 0 && stage < 4;
};

/** Dana benar-benar sudah kembali bila buku dompet mencatat pembalikannya. */
export const withdrawalReturned = (id: string, txns: readonly Pick<WalletTransaction, 'type' | 'reference_id'>[]) =>
  txns.some(tx => tx.type === 'WITHDRAWAL_REVERSAL' && tx.reference_id === id);

export interface ProductTotal { type: string; count: number; paid: number; pending: number }

/** Komisi per produk, dari produk yang benar-benar ada di riwayat. */
export function commissionByProduct(rows: readonly SpCommission[]): ProductTotal[] {
  const map = new Map<string, ProductTotal>();
  for (const c of rows) {
    if (c.status === 'CANCELLED') continue;
    const type = String(c.product_type ?? 'LAINNYA');
    const row = map.get(type) ?? { type, count: 0, paid: 0, pending: 0 };
    row.count += 1;
    const amount = Number(c.commission_amount) || 0;
    if (c.status === 'PAID') row.paid += amount; else row.pending += amount;
    map.set(type, row);
  }
  return [...map.values()].sort((a, b) => (b.paid + b.pending) - (a.paid + a.pending));
}

/** "14.05", atau "23 Des, 14.05" bila bukan hari ini. */
export function clockLabel(at: number, en = false, now: Date = new Date()): string {
  const d = new Date(at);
  const locale = en ? 'en-GB' : 'id-ID';
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (dayKey(d) === dayKey(now)) return time;
  return `${d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}, ${time}`;
}
