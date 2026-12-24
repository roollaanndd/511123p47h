// Penjaga keputusan di Antrean Kerja admin (v2.63.0, temuan audit admin 16 Des).
//
// 1. Foto survei yang DITOLAK skor deterministik (di bawah 80, lihat v2.26.0)
//    dulu tidak menghalangi tombol Setujui, jadi polis bisa disetujui dengan
//    foto bermasalah tanpa jejak. Sekarang Setujui terkunci, kecuali admin
//    menyatakan sudah memeriksa dan menulis alasannya.
// 2. Selisih nominal pembayaran dulu tidak tampil: kartu hanya menulis
//    "lunas". Sekarang selisihnya disebut.
//
// Murni (tanpa React, tanpa jaringan) supaya mudah diuji.

import { readSurveyPhotoVerification } from './surveyPhotoVerification';

export interface PhotoGuardOrder {
  vehicle_type?: string | null;
  vehicle_details?: unknown;
}

export interface PhotoGuard {
  blocked: boolean;
  /** Skor terakhir bila ada, untuk ditampilkan. */
  score: number | null;
}

/** Setujui terkunci bila hasil pemeriksaan foto survei terakhir DITOLAK. */
export function photoApprovalGuard(order: PhotoGuardOrder): PhotoGuard {
  if (String(order.vehicle_type ?? '').toUpperCase() === 'MOTORCYCLE') return { blocked: false, score: null };
  const v = readSurveyPhotoVerification(order.vehicle_details);
  if (!v) return { blocked: false, score: null };
  const score = Number.isFinite(v.score) ? v.score : null;
  return { blocked: v.status === 'DITOLAK', score };
}

export const PHOTO_OVERRIDE_PREFIX = '[Foto survei ditolak, tetap disetujui dengan alasan]';

/** Catatan reviewer untuk persetujuan yang melewati kunci foto. */
export function overrideNote(notes: string): string {
  const n = notes.trim();
  return n.startsWith(PHOTO_OVERRIDE_PREFIX) ? n : `${PHOTO_OVERRIDE_PREFIX} ${n}`;
}

export interface PaymentLike {
  status?: string | null;
  amount?: number | null;
  paid_amount?: number | null;
}

/**
 * Selisih antara yang dibayar dan total premi order, dalam rupiah bulat.
 * Positif = lebih bayar, negatif = kurang bayar, null = tidak ada selisih
 * atau belum bisa dihitung.
 */
export function paymentDifference(payment: PaymentLike | null | undefined, totalPremium: number | null | undefined): number | null {
  if (!payment || typeof totalPremium !== 'number' || !Number.isFinite(totalPremium) || totalPremium <= 0) return null;
  const paid = typeof payment.paid_amount === 'number' ? payment.paid_amount : null;
  if (paid === null || !Number.isFinite(paid)) return null;
  const diff = Math.round(paid - totalPremium);
  return Math.abs(diff) >= 1 ? diff : null;
}
