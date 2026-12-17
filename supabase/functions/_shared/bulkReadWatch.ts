// bulkReadWatch.ts — pengawas pembacaan/ekspor data pribadi dalam jumlah besar.
//
// KENAPA ADA
// Antisipasi kebocoran: satu akun admin/insurer yang disusupi bisa menyedot
// ribuan baris data nasabah lewat aksi list/ekspor yang sah. Tiap aksi sudah
// tercatat pasif di sp_activity_log, tetapi catatan pasif tidak memberi tahu
// siapa pun saat itu terjadi. Modul ini mengubah catatan menjadi SINYAL: bila
// satu pemanggil menarik baris di atas ambang dalam sekali tarik, atau
// menembakkan terlalu banyak aksi baca-massal dalam satu jam (pola scraping),
// atau menjalankan ekspor cadangan penuh, ia menulis peristiwa keamanan dan
// mengirim satu peringatan Telegram.
//
// Hanya menambah pengamatan + peringatan. TIDAK mengubah hasil aksi, tidak
// memblokir, tidak pernah menggagalkan permintaan yang diawasinya
// (fire-and-forget). Penahanan aktif (kunci/rate-limit) adalah pekerjaan
// watchdog terpisah yang hanya memicu pada sinyal berkeyakinan tinggi.
//
// Tanpa ketergantungan baru: memakai tabel sp_rate_limits dan RPC
// increment_rate_limit yang SUDAH ADA — jadi aktif begitu fungsi edge
// ter-deploy, tanpa perlu migrasi database diterapkan lebih dulu.
//
// Bebas impor npm supaya fungsi murninya bisa diuji di vitest; efek samping
// lewat `db` dan `sendTelegram` yang disambungkan dispatcher.

// deno-lint-ignore no-explicit-any
type SupabaseLike = any;

/** Ambang baris dalam SATU respons yang memicu peringatan (notice). */
export const BULK_SINGLE_ROWS = 300;
/** Ambang baris dalam satu respons yang dianggap berat (high). */
export const BULK_SINGLE_ROWS_HIGH = 2000;
/** Ambang jumlah AKSI baca-massal per pemanggil per jam (pola scraping). */
export const BULK_HOUR_REQUESTS = 40;

/**
 * Aksi baca/list/ekspor yang mengembalikan data pribadi (nasabah, agen,
 * order, klaim, pembayaran, komisi, token). Nama diambil dari dispatcher,
 * bukan dikarang. Aksi list bernilai rendah (produk, tier, bengkel) sengaja
 * TIDAK diawasi supaya peringatan tetap bermakna.
 */
export const BULK_READ_ACTIONS: ReadonlySet<string> = new Set([
  'admin_list_users',
  'admin_list_agents',
  'admin_list_clients',
  'admin_list_orders',
  'admin_list_policies',
  'admin_list_claims',
  'admin_list_payments',
  'admin_list_withdrawals',
  'admin_list_commissions',
  'admin_list_manual_commission_requests',
  'admin_list_deletion_requests',
  'admin_list_insurer_tokens',
  'admin_list_review_tokens',
  'admin_list_wa_logs',
  'admin_activity_log',
  'admin_financial_reports',
  'insurer_list_claims',
  'insurer_list_payments',
  'insurer_list_order_documents',
  'list_my_clients',
  'list_contact_leads',
  'marketing_list_activities',
  'marketing_list_agents',
  'marketing_list_unassigned',
]);

/**
 * Aksi yang SELALU diperingatkan sekali per pemanggil per jam, berapa pun
 * barisnya — ekspor cadangan penuh adalah peristiwa yang harus selalu terlihat.
 */
export const ALWAYS_ALERT_ACTIONS: ReadonlySet<string> = new Set([
  'admin_backup_export',
]);

/**
 * Hitung baris data dalam body hasil. Bentuk yang dipakai dispatcher:
 *   { data: [...] }                       -> panjang array
 *   { data: { orders:[], claims:[], … } } -> jumlah semua properti array
 *   { data: <skalar/null> } / bentuk lain -> 0
 * Defensif: tidak pernah melempar; bentuk tak dikenal menghasilkan 0.
 */
export function countResultRows(body: unknown): number {
  const data = (body as { data?: unknown })?.data;
  if (Array.isArray(data)) return data.length;
  if (data && typeof data === 'object') {
    let total = 0;
    for (const v of Object.values(data as Record<string, unknown>)) {
      if (Array.isArray(v)) total += v.length;
    }
    return total;
  }
  return 0;
}

export type BulkSeverity = 'notice' | 'high';

export interface BulkVerdict {
  alert: boolean;
  severity: BulkSeverity;
  /** Alasan singkat untuk log/peringatan (tanpa data pribadi). */
  reason: string;
}

/**
 * Putuskan apakah satu pembacaan layak diperingatkan. Murni — tanpa efek
 * samping — supaya ambang bisa diuji. `hourRequests` adalah jumlah aksi
 * baca-massal pemanggil pada jam berjalan SETELAH tarikan ini (dihitung
 * pemanggil modul). Mengembalikan null bila tidak perlu diperingatkan.
 */
export function classifyBulkRead(
  action: string,
  rows: number,
  hourRequests: number,
): BulkVerdict | null {
  if (ALWAYS_ALERT_ACTIONS.has(action)) {
    return { alert: true, severity: 'high', reason: 'ekspor cadangan penuh' };
  }
  if (!BULK_READ_ACTIONS.has(action)) return null;
  if (rows >= BULK_SINGLE_ROWS_HIGH) {
    return { alert: true, severity: 'high', reason: `${rows} baris sekali tarik` };
  }
  if (hourRequests >= BULK_HOUR_REQUESTS) {
    return { alert: true, severity: 'high', reason: `${hourRequests} aksi baca-massal dalam 1 jam` };
  }
  if (rows >= BULK_SINGLE_ROWS) {
    return { alert: true, severity: 'notice', reason: `${rows} baris sekali tarik` };
  }
  return null;
}

/** Potongan konteks yang dibutuhkan pengawas dari dispatcher. */
export interface BulkWatchCtx {
  db: SupabaseLike;
  sendTelegram: (text: string) => void;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  ip: string | null;
}

/** Jam-bucket UTC yang sama dengan rateLimit.ts, untuk hitungan & dedup. */
function hourBucket(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}-${String(now.getUTCHours()).padStart(2, '0')}`;
}

/** Naikkan satu penghitung per-jam di sp_rate_limits dan kembalikan nilainya. */
async function bump(db: SupabaseLike, identifier: string, action: string, bucket: string): Promise<number> {
  const { error: insErr } = await db.from('sp_rate_limits').insert({
    identifier, action, hour_bucket: bucket, request_count: 1, last_request: new Date().toISOString(),
  });
  if (!insErr) return 1; // baris pertama jam ini
  const { data } = await db.rpc('increment_rate_limit', {
    p_identifier: identifier, p_action: action, p_hour_bucket: bucket,
  });
  return typeof data === 'number' ? data : 2;
}

/**
 * Amati satu pembacaan. Fire-and-forget: panggil tanpa await di dispatcher.
 * Menaikkan penghitung aksi-baca-massal per pemanggil pada jam ini, menilai,
 * dan bila layak menulis peristiwa ke sp_activity_log + mengirim SATU Telegram
 * per pemanggil per jam (dedup lewat penghitung terpisah). Tidak pernah melempar.
 */
export async function watchBulkRead(
  ctx: BulkWatchCtx,
  action: string,
  body: unknown,
): Promise<void> {
  try {
    const watched = BULK_READ_ACTIONS.has(action) || ALWAYS_ALERT_ACTIONS.has(action);
    if (!watched) return;

    const rows = countResultRows(body);
    const bucket = hourBucket();
    const who = ctx.actorId ?? ctx.actorEmail ?? ctx.ip ?? 'unknown';

    // Hitung berapa kali pemanggil ini menjalankan aksi baca-massal jam ini
    // (semua aksi digabung) supaya pola scraping lintas-aksi tertangkap.
    let hourRequests = 1;
    try {
      hourRequests = await bump(ctx.db, `bulkreq:${who}`, 'bulk_read', bucket);
    } catch { /* penghitung opsional — jatuh ke tarikan ini saja */ }

    const verdict = classifyBulkRead(action, rows, hourRequests);
    if (!verdict?.alert) return;

    // Catat peristiwa keamanan. Kolom `detail` bertipe text → ringkas sebagai
    // string metrik (tanpa menyalin data pribadi — hanya angka & nama aksi).
    ctx.db.from('sp_activity_log').insert({
      actor_id: ctx.actorId,
      actor_email: ctx.actorEmail,
      actor_role: ctx.actorRole,
      action: 'bulk_read_alert',
      status: 'OK',
      http_status: 200,
      detail: `watched=${action} rows=${rows} hour_reqs=${hourRequests} sev=${verdict.severity} reason=${verdict.reason}`,
      ip: ctx.ip,
    }).then(() => {}, () => {});

    // Dedup Telegram: satu peringatan per pemanggil per jam. Insert baris
    // penanda; bila sudah ada (unique constraint), berarti sudah terkirim.
    let first = false;
    try {
      const { error: insErr } = await ctx.db.from('sp_rate_limits').insert({
        identifier: `bulkalert:${who}`, action: 'bulk_read_alert', hour_bucket: bucket,
        request_count: 1, last_request: new Date().toISOString(),
      });
      first = !insErr;
    } catch { first = false; }
    if (!first) return;

    const tag = verdict.severity === 'high' ? '🔴' : '🟠';
    ctx.sendTelegram(
      `${tag} Pembacaan data besar\n` +
      `Aksi: ${action}\n` +
      `Baris: ${rows}\n` +
      `Aksi baca-massal jam ini: ${hourRequests}\n` +
      `Oleh: ${ctx.actorEmail ?? ctx.actorId ?? 'tak dikenal'} (${ctx.actorRole ?? '-'})\n` +
      `IP: ${ctx.ip ?? '-'}\n` +
      `Sebab: ${verdict.reason}`,
    );
  } catch { /* pengawasan tidak boleh menggagalkan permintaan yang diawasi */ }
}
