// Gateway domain modules — shared types and helpers.
// Each module receives GatewayContext and returns ActionResult | null.

export interface GatewayContext {
  db: any;
  params: Record<string, any>;
  caller: {
    authId: string;
    email: string;
    spUser: Record<string, any> | null;
    role: string | null;
    isAdmin: boolean;
    // v2.9.17 (audit 2026-11-19): peran inti (MASTER_ADMIN/ADMIN). OPERATOR
    // tetap `isAdmin` untuk antrean, tetapi tidak untuk kredensial mitra.
    isCoreAdmin: boolean;
    // Rate OJK menyentuh harga seluruh produk, jadi dipisah dari isCoreAdmin:
    // INSURANCE_ADMIN memang mengelola rate (menu "Rate OJK" memberinya akses).
    isRateAdmin: boolean;
    isFinanceAdmin: boolean;  // FIX v1.44.0: excludes OPERATOR — for commission/wallet actions
    // v2.28.2: insurer yang ditautkan lewat app_metadata.insurer_id (staf
    // perusahaan asuransi). Null untuk staf SurePath dan pengguna biasa.
    // Lihat _shared/b2bAccess.ts.
    insurerId?: string | null;
    userMetadata: Record<string, any> | null;
    // FIX v1.50.0: canonical owner id — sp_users.id when the profile exists,
    // else auth.users.id. Legacy accounts (pre-ensure_profile) have
    // sp_users.id ≠ auth.users.id; rows are written with sp_users.id, so all
    // "my data" reads must use this, never authId directly.
    ownerId: string;
    // Both ids, deduped — for reads that must also match legacy rows written
    // with authId (e.g. sp_claims.user_id, sp_notifications.agent_id).
    ownerIds: string[];
    // `email_confirmed_at` dari sesi yang sudah diverifikasi. Dipakai gerbang
    // kepercayaan di index.ts dan dikembalikan apa adanya oleh get_my_profile
    // sebagai tier, supaya klien tidak menyalin aturan tier (lihat _shared/trust.ts).
    emailConfirmedAt: string | null;
  };
  // Diambil dari header permintaan di index.ts, BUKAN dari params. Aksi publik
  // menyimpan jejak asal kiriman (mis. prospek formulir kontak), dan sebuah
  // nilai yang bisa dikirim klien di params bukan jejak — ia bisa dipalsukan.
  reqIp: string | null;
  reqUserAgent: string | null;
  sendTelegram: (text: string) => void;
  logActivity: (insurerId: string | null, orderId: string | null, action: string, details?: Record<string, unknown>) => void;
  checkRateLimit: (identifier: string, limit: number) => Promise<boolean>;
  RESEND_KEY: string;
  /**
   * Kirim email dari katalog Email CRM lewat Resend (v2.18.3). Opsional supaya
   * modul aksi yang diuji di vitest tidak perlu mengimpor `npm:` — dispatcher
   * (index.ts) yang menyambungkannya ke `_shared/emailNotify.ts`.
   */
  sendCatalogEmail?: (o: {
    key: string;
    to: string;
    vars: Record<string, string>;
    idempotencyKey?: string;
  }) => Promise<{ ok: boolean; skipped?: string; error?: string }>;
}

export interface ActionResult {
  status: number;
  body: unknown;
}

export const ok = (data: unknown): ActionResult => ({ status: 200, body: { data } });
export const err = (message: string, status = 400): ActionResult => ({ status, body: { error: message } });
