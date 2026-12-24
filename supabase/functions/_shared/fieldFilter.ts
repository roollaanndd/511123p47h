// fieldFilter.ts — penyaring kolom respons gateway (aturan API #2).
//
// Fungsi murni tanpa Deno/Supabase, supaya bisa diuji di vitest
// (services/__tests__/apiFieldFilter.test.ts) dan dipakai data-gateway.
//
// Dua aturan:
//  1. Penghasilan agen pada sebuah order (komisi + koin) hanya untuk agen
//     pemilik order itu. Nasabah yang ordernya dijual agen tidak boleh melihat
//     komisi agennya lewat get_my_orders.
//  2. Ekspor backup tidak membawa rahasia: hash/salt PIN dan kredensial API
//     insurer. Token yang bocor lewat arsip jauh lebih mahal daripada menerbitkan
//     ulang — alasan yang sama dengan dikeluarkannya tabel token dari backup.

import { USER_SECRET_COLUMNS } from './identity.ts';

/** Kolom order yang hanya boleh dilihat agen penjualnya (dan admin). */
export const ORDER_AGENT_EARNING_FIELDS = ['commission_amount', 'commission_rate', 'coin_reward'] as const;

/**
 * Buang kolom penghasilan agen dari setiap order yang agent_id-nya BUKAN salah
 * satu id pemanggil. Baris tidak diubah di tempat; selalu salinan.
 */
export function stripAgentEarnings<T extends Record<string, unknown>>(
  rows: T[] | null | undefined,
  viewerIds: readonly string[],
): T[] {
  const ids = new Set(viewerIds.filter(Boolean).map(String));
  return (rows ?? []).map((row) => {
    if (row && ids.has(String(row.agent_id ?? ''))) return row;
    const copy: Record<string, unknown> = { ...row };
    for (const k of ORDER_AGENT_EARNING_FIELDS) delete copy[k];
    return copy as T;
  });
}

/**
 * Kolom klaim yang hanya untuk staf (SEC-12): catatan internal dan laporan
 * analisis foto per butir, yang mengajari cara menghindari deteksi. Skor dan
 * status ringkasnya memang ditampilkan ke pemilik klaim.
 */
export const CLAIM_INTERNAL_FIELDS = ['admin_notes', 'ai_photo_reports', 'ai_analyzed_at', 'deleted_at'] as const;

/** Salinan klaim untuk pemiliknya, tanpa kolom internal. */
export function stripClaimInternals<T extends Record<string, unknown>>(row: T): T {
  const copy: Record<string, unknown> = { ...row };
  for (const k of CLAIM_INTERNAL_FIELDS) delete copy[k];
  return copy as T;
}

/** Kolom rahasia per tabel yang tidak boleh ikut ekspor backup. */
export const BACKUP_SECRET_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  sp_users: USER_SECRET_COLUMNS,
  sp_insurer_api_configs: ['api_key', 'webhook_secret', 'partner_key_hash'],
};

/** Salinan baris backup tanpa kolom rahasia tabel tersebut. */
export function redactBackupRows(
  table: string,
  rows: Record<string, unknown>[] | null | undefined,
): Record<string, unknown>[] {
  const secret = BACKUP_SECRET_COLUMNS[table];
  if (!secret) return rows ?? [];
  return (rows ?? []).map((row) => {
    const copy: Record<string, unknown> = { ...row };
    for (const k of secret) delete copy[k];
    return copy;
  });
}

/**
 * Escape teks bebas untuk pesan Telegram ber-parse_mode HTML. Nama/telepon dari
 * endpoint publik tidak boleh menyisipkan tag (mis. <a href>) ke chat admin.
 */
export function escapeTelegramHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
