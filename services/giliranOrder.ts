// Giliran satu order di Apps Mitra (v2.111.0): siapa yang harus bergerak, apa
// kata statusnya, dan apa satu tindakan yang ditawarkan. Aturannya sama dengan
// berkas di Meja kerja (services/berkas.ts): Giliran Anda, Menunggu pihak lain,
// Selesai. Murni, tanpa jaringan, supaya layar tidak menghitung sendiri.
import { getStatusMeta } from '../lib/statusMeta';
import { isResubmitted, revisionNeeded } from '../supabase/functions/_shared/orderRevision';
import { computeOrderBillingState, type BillingPaymentLike, type OrderBillingState } from './billingCycle';
import type { SpPolicyOrder } from './dbTypes';
import { readConsentRecord, requiresSppaConsent } from './sppaConsent';

export type KelompokOrder = 'anda' | 'menunggu' | 'selesai';
/** Dua bahasa: Inggris dulu, seperti `t(en, id)` di Apps Mitra. */
export type DuaKata = readonly [en: string, id: string];

export interface GiliranOrder {
  kelompok: KelompokOrder;
  /** Kata di ujung baris: tindakan untuk giliran mitra, keadaan untuk yang lain. */
  kata: DuaKata;
  /** Keterangan waktu yang perlu diketahui sekarang; null bila tidak mendesak. */
  waktu: DuaKata | null;
  nada: 'tindak' | 'telat' | 'tunggu' | 'beres' | 'batal';
}

export const JUDUL_KELOMPOK: Record<KelompokOrder, DuaKata> = {
  anda: ['Your turn', 'Giliran Anda'],
  menunggu: ['Waiting for others', 'Menunggu pihak lain'],
  selesai: ['Done', 'Selesai'],
};

/** Order dari wizard SPPA yang belum disetujui nasabah maupun dinyatakan oleh mitra. */
export function menungguSppa(order: { vehicle_details?: unknown }): boolean {
  const vd = order.vehicle_details as Record<string, unknown> | null | undefined;
  return requiresSppaConsent(vd) && !readConsentRecord(vd?.sppa_consent);
}

/** Batas bayar dalam kata sehari-hari, bukan "H-30". */
export function batasBayar(b: Pick<OrderBillingState, 'isPaid' | 'isPayable' | 'daysRemaining' | 'daysOverdue'>): DuaKata | null {
  if (b.isPaid || !b.isPayable || b.daysRemaining === null) return null;
  if (b.daysOverdue > 0) return [`${b.daysOverdue} days late`, `Lewat ${b.daysOverdue} hari`];
  if (b.daysRemaining === 0) return ['Due today', 'Batas bayar hari ini'];
  return [`${b.daysRemaining} days left to pay`, `Bayar dalam ${b.daysRemaining} hari`];
}

export function giliranOrder(order: SpPolicyOrder, payment?: BillingPaymentLike | null, now: number = Date.now()): GiliranOrder {
  const status = String(order.status ?? '').toUpperCase();
  const perbaiki = revisionNeeded(order);
  if (perbaiki) {
    return { kelompok: 'anda', kata: perbaiki === 'REQUEST_INFO' ? ['Complete it', 'Lengkapi'] : ['Fix it', 'Perbaiki'], waktu: null, nada: 'tindak' };
  }
  if (status === 'CANCELLED') return { kelompok: 'selesai', kata: ['Cancelled', 'Dibatalkan'], waktu: null, nada: 'batal' };
  if (status === 'REJECTED' || status === 'DECLINED') return { kelompok: 'selesai', kata: ['Rejected', 'Ditolak'], waktu: null, nada: 'batal' };

  const tagihan = computeOrderBillingState(order, payment, now);
  const terbit = status === 'ISSUED';
  if (terbit || status === 'APPROVED') {
    if (tagihan.isPayable && tagihan.amountDue > 0) {
      const kata: DuaKata = menungguSppa(order) ? ['Ask for approval', 'Minta persetujuan'] : ['Pay the bill', 'Bayar tagihan'];
      return { kelompok: 'anda', kata, waktu: tagihan.isOverdue || tagihan.isDueSoon ? batasBayar(tagihan) : null, nada: tagihan.isOverdue ? 'telat' : 'tindak' };
    }
    return terbit
      ? { kelompok: 'selesai', kata: ['Policy issued', 'Polis terbit'], waktu: null, nada: 'beres' }
      : { kelompok: 'menunggu', kata: ['Insurer is issuing the policy', 'Asuransi menerbitkan polis'], waktu: null, nada: 'tunggu' };
  }
  const tunggu = (kata: DuaKata): GiliranOrder => ({ kelompok: 'menunggu', kata, waktu: null, nada: 'tunggu' });
  if (isResubmitted(order)) return tunggu(['Being checked again', 'Diperiksa ulang']);
  if (menungguSppa(order)) return tunggu(['Client has not approved', 'Nasabah belum setuju']);
  if (status === 'UNDER_REVIEW') return tunggu(['Insurer is checking', 'Diperiksa asuransi']);
  if (status === 'SUBMITTED') return tunggu(['SurePath is checking', 'Diperiksa SurePath']);
  // Status baru dari server yang belum dikenal: sebut apa adanya, jangan menebak gilirannya.
  const meta = getStatusMeta(order.status);
  return tunggu([meta.labelEn, meta.label]);
}

/** Urutan di Giliran Anda: perbaikan dulu, lalu tagihan yang batasnya paling dekat. */
export function urutGiliran(orders: SpPolicyOrder[], payments: Record<string, BillingPaymentLike>, now: number = Date.now()): SpPolicyOrder[] {
  const nilai = (o: SpPolicyOrder) => {
    if (revisionNeeded(o)) return -1;
    const jatuh = computeOrderBillingState(o, payments[o.id], now).dueDate?.getTime();
    return jatuh ?? Number.MAX_SAFE_INTEGER;
  };
  return [...orders].sort((a, b) => nilai(a) - nilai(b));
}
