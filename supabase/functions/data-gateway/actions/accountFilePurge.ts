// accountFilePurge.ts — hapus file pribadi pengguna saat permintaan hapus akun
// disetujui (v2.30.2).
//
// Halaman /hapus-akun menjanjikan bahwa foto dan dokumen ikut dihapus. Sejak
// v2.28.0 baru tautannya yang dikosongkan; berkasnya sendiri masih tersimpan.
// Modul ini menghapus berkasnya.
//
// Yang dihapus (semua tempat yang menyimpan file milik akun itu sendiri):
//   - Supabase Storage, folder `{userId}/` di:
//       agent-profiles  → foto profil (random JPEG object per upload)
//       agent-docs      → foto KTP mitra (ktp.*)
//       kyc-documents   → dokumen KYC yang diunggah admin ({userId}/{doc_type}/{uuid}.*)
//   - Cloudflare R2: objek dengan sp_documents.entity_type = 'agent' dan
//     entity_id = userId (KTP / perjanjian mitra), beserta baris registrinya.
//
// Yang TIDAK dihapus: dokumen order, polis dan klaim. Itu catatan transaksi
// yang wajib disimpan, dan halaman /hapus-akun mengungkapkannya.
//
// Bila satu langkah gagal, fungsi ini melempar galat dan pemanggil berhenti
// sebelum menganonimkan profil: permintaan tetap PENDING dan admin bisa
// mencoba lagi. Menghapus objek yang sudah tidak ada aman diulang.

import { presignR2Url, type R2Config } from '../../_shared/r2.ts';

/** Bucket Supabase Storage yang berisi berkas pribadi, dikunci per `{userId}/`. */
export const PERSONAL_FILE_BUCKETS = ['agent-profiles', 'agent-docs', 'kyc-documents'] as const;

/** Kedalaman folder terdalam yang kita tulis: {userId}/{doc_type}/{file}. */
const MAX_DEPTH = 3;
const PAGE = 1000;

// Segmen pertama path harus persis id pengguna; tolak apa pun yang bisa
// melebarkan prefix (garis miring, titik dua, spasi, wildcard).
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export interface FilePurgeResult {
  /** Jumlah objek yang dihapus per bucket Supabase. */
  storage: Record<string, number>;
  /** Jumlah objek R2 yang dihapus (termasuk yang ternyata sudah tidak ada). */
  r2: number;
  /** Jumlah baris sp_documents yang dihapus. */
  registryRows: number;
}

/** Semua path objek di bawah `{prefix}/`, menelusuri sub-folder. */
export async function listObjectPaths(db: any, bucket: string, prefix: string, depth = 1): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message ?? error}`);
    const entries: Array<{ name: string; id: string | null }> = data ?? [];
    for (const e of entries) {
      if (!e?.name || e.name.includes('/') || e.name === '.' || e.name === '..') continue;
      const path = `${prefix}/${e.name}`;
      // Supabase menandai folder dengan id null.
      if (e.id == null) {
        if (depth < MAX_DEPTH) out.push(...await listObjectPaths(db, bucket, path, depth + 1));
      } else {
        out.push(path);
      }
    }
    if (entries.length < PAGE) break;
  }
  return out;
}

export async function purgeUserFiles(
  db: any,
  userId: string,
  r2Cfg: R2Config | null,
  fetchImpl: typeof fetch = fetch,
): Promise<FilePurgeResult> {
  if (!SAFE_ID.test(userId)) throw new Error('user id tidak valid untuk penghapusan berkas');

  const result: FilePurgeResult = { storage: {}, r2: 0, registryRows: 0 };

  // 1) Supabase Storage: folder milik pengguna.
  for (const bucket of PERSONAL_FILE_BUCKETS) {
    const paths = await listObjectPaths(db, bucket, userId);
    for (let i = 0; i < paths.length; i += PAGE) {
      const batch = paths.slice(i, i + PAGE);
      const { error } = await db.storage.from(bucket).remove(batch);
      if (error) throw new Error(`remove ${bucket}: ${error.message ?? error}`);
    }
    result.storage[bucket] = paths.length;
  }

  // 2) R2 dan registri sp_documents untuk entitas 'agent' milik pengguna.
  const { data: docs, error: docErr } = await db
    .from('sp_documents')
    .select('id, bucket, path')
    .eq('entity_type', 'agent')
    .eq('entity_id', userId);
  if (docErr) throw new Error(`sp_documents: ${docErr.message ?? docErr}`);

  const rows: Array<{ id: string; bucket: string; path: string }> = docs ?? [];
  const r2Rows = rows.filter((r) => r.bucket === 'r2');
  if (r2Rows.length > 0 && !r2Cfg) {
    throw new Error('R2 belum dikonfigurasi, padahal ada dokumen R2 milik pengguna');
  }
  for (const row of r2Rows) {
    // Kunci yang kita terbitkan: agent/{userId}/{docType}/{file}. Jangan pernah
    // menghapus kunci di luar folder pengguna itu, apa pun isi registrinya.
    if (!row.path.startsWith(`agent/${userId}/`) || row.path.includes('..')) {
      throw new Error(`kunci R2 di luar folder pengguna: ${row.id}`);
    }
    const url = await presignR2Url(r2Cfg as R2Config, { method: 'DELETE', key: row.path, expiresIn: 60 });
    const res = await fetchImpl(url, { method: 'DELETE' });
    // S3/R2 menjawab 204 untuk hapus, termasuk objek yang tidak ada; 404 juga aman.
    if (!(res.ok || res.status === 404)) throw new Error(`R2 DELETE ${row.id}: HTTP ${res.status}`);
    result.r2 += 1;
  }

  // Berkas Supabase yang tercatat di registri untuk entitas ini sudah ikut
  // terhapus di langkah 1 bila berada di bucket pribadi; sisanya (bucket lain)
  // dihapus satu per satu supaya registri tidak menunjuk ke berkas yang hilang.
  const otherRows = rows.filter((r) => r.bucket !== 'r2' && !(PERSONAL_FILE_BUCKETS as readonly string[]).includes(r.bucket));
  for (const row of otherRows) {
    if (!row.path.startsWith(`${userId}/`) || row.path.includes('..')) {
      throw new Error(`berkas registri di luar folder pengguna: ${row.id}`);
    }
    const { error } = await db.storage.from(row.bucket).remove([row.path]);
    if (error) throw new Error(`remove ${row.bucket}: ${error.message ?? error}`);
  }

  if (rows.length > 0) {
    const { error: delErr } = await db.from('sp_documents').delete().in('id', rows.map((r) => r.id));
    if (delErr) throw new Error(`hapus sp_documents: ${delErr.message ?? delErr}`);
    result.registryRows = rows.length;
  }

  return result;
}
