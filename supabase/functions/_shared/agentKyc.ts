// ─────────────────────────────────────────────────────────────────────────────
// Foto verifikasi Mitra (v2.44.0).
//
// Pendaftaran Mitra cukup dengan data: nama, NIK, email yang terkonfirmasi.
// Foto KTP, selfie dengan KTP dan foto buku tabungan baru diminta saat Mitra
// sudah punya transaksi pertama, dan WAJIB sebelum komisi pertama dicairkan.
//
// Berkas disimpan di bucket privat `kyc-documents` dengan jalur
// {userId}/{doc_type}/{uuid}.{ext}, dan referensinya di sp_users.kyc_docs
// (kolom dan bucket yang sama dengan unggahan admin di AddUserWizard), jadi
// tidak perlu migrasi. Penghapusan akun sudah ikut membersihkan bucket ini.
//
// Fungsi di sini murni supaya bisa dites tanpa Deno atau jaringan.
// ─────────────────────────────────────────────────────────────────────────────

export type AgentKycDocType = 'ktp' | 'selfie_ktp' | 'buku_tabungan';

export const AGENT_KYC_DOCS: readonly AgentKycDocType[] = ['ktp', 'selfie_ktp', 'buku_tabungan'] as const;

export const AGENT_KYC_LABEL: Record<AgentKycDocType, string> = {
  ktp: 'Foto KTP',
  selfie_ktp: 'Selfie dengan KTP',
  buku_tabungan: 'Foto buku tabungan',
};

const AGENT_KYC_PHRASE: Record<AgentKycDocType, string> = {
  ktp: 'foto KTP',
  selfie_ktp: 'selfie dengan KTP',
  buku_tabungan: 'foto buku tabungan',
};

/** Batas berkas per foto. Klien memperkecil foto sebelum kirim, jadi 3 MB longgar. */
export const AGENT_KYC_MAX_BYTES = 3 * 1024 * 1024;

/** Hanya foto. PDF tidak diterima karena operator perlu melihat wajah dan KTP asli. */
export const AGENT_KYC_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type AgentKycDocStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface AgentKycDocEntry {
  path?: string;
  uploaded_at?: string;
  status?: string;
  reject_reason?: string | null;
}

export interface AgentKycDocView {
  type: AgentKycDocType;
  label: string;
  /** Ada berkas yang tersimpan dan belum ditolak. */
  present: boolean;
  status: AgentKycDocStatus | null;
  uploaded_at: string | null;
  reject_reason: string | null;
}

export interface AgentKycState {
  docs: AgentKycDocView[];
  missing: AgentKycDocType[];
  complete: boolean;
}

export function isAgentKycDocType(v: unknown): v is AgentKycDocType {
  return typeof v === 'string' && (AGENT_KYC_DOCS as readonly string[]).includes(v);
}

function normStatus(v: unknown): AgentKycDocStatus | null {
  const s = String(v ?? '').toUpperCase();
  return s === 'SUBMITTED' || s === 'APPROVED' || s === 'REJECTED' ? s : null;
}

/**
 * Hitung status foto verifikasi dari sp_users.kyc_docs.
 *
 * `legacyKtpUrl` adalah sp_users.ktp_document_url: foto KTP yang dulu
 * diunggah dari Profil. Itu tetap dihitung sebagai foto KTP supaya Mitra lama
 * tidak diminta mengunggah ulang. Entri yang ditolak operator dihitung kurang.
 */
export function agentKycState(
  kycDocs: unknown,
  legacyKtpUrl?: string | null,
): AgentKycState {
  const docs = (kycDocs && typeof kycDocs === 'object' && !Array.isArray(kycDocs)
    ? kycDocs : {}) as Record<string, AgentKycDocEntry | undefined>;

  const views: AgentKycDocView[] = AGENT_KYC_DOCS.map((type) => {
    const e = docs[type];
    const hasPath = typeof e?.path === 'string' && e.path.length > 0;
    // Unggahan admin lama tidak punya status: anggap sudah diajukan.
    const status = hasPath ? (normStatus(e?.status) ?? 'SUBMITTED') : null;
    let present = hasPath && status !== 'REJECTED';
    let uploaded = hasPath ? (e?.uploaded_at ?? null) : null;
    if (!hasPath && type === 'ktp' && typeof legacyKtpUrl === 'string' && legacyKtpUrl.trim()) {
      present = true;
      uploaded = null;
    }
    return {
      type,
      label: AGENT_KYC_LABEL[type],
      present,
      status: !hasPath && present ? 'SUBMITTED' : status,
      uploaded_at: uploaded,
      reject_reason: status === 'REJECTED' ? (e?.reject_reason ?? null) : null,
    };
  });

  const missing = views.filter(v => !v.present).map(v => v.type);
  return { docs: views, missing, complete: missing.length === 0 };
}

export type UploadCheck =
  | { ok: true; ext: 'jpg' | 'png' | 'webp' }
  | { ok: false; error: string };

/**
 * Periksa unggahan sebelum ditulis: jenis dokumen, tipe, ukuran, dan
 * tanda tangan berkas (byte awal) harus cocok dengan tipe yang diklaim.
 */
export function checkAgentKycUpload(input: {
  docType: unknown;
  mime: unknown;
  size: number;
  bytes: Uint8Array;
}): UploadCheck {
  if (!isAgentKycDocType(input.docType)) return { ok: false, error: 'Jenis dokumen tidak dikenal.' };
  const mime = String(input.mime ?? '');
  if (!(AGENT_KYC_MIME as readonly string[]).includes(mime)) {
    return { ok: false, error: 'Gunakan foto JPG, PNG atau WebP.' };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) return { ok: false, error: 'Foto kosong.' };
  if (input.size > AGENT_KYC_MAX_BYTES) return { ok: false, error: 'Foto terlalu besar. Maksimum 3 MB.' };
  if (input.bytes.length !== input.size) return { ok: false, error: 'Ukuran foto tidak cocok. Coba unggah lagi.' };

  const b = input.bytes;
  const isJpg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isPng = b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const isWebp = b.length > 12
    && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
    && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;

  if (mime === 'image/jpeg' && isJpg) return { ok: true, ext: 'jpg' };
  if (mime === 'image/png' && isPng) return { ok: true, ext: 'png' };
  if (mime === 'image/webp' && isWebp) return { ok: true, ext: 'webp' };
  return { ok: false, error: 'Berkas bukan foto yang valid.' };
}

/** Pesan untuk Mitra saat pencairan ditahan karena foto belum lengkap. */
export function kycWithdrawalMessage(missing: AgentKycDocType[]): string {
  const names = missing.map(t => AGENT_KYC_PHRASE[t]);
  const list = names.length <= 1 ? names.join('')
    : `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`;
  return `Sebelum komisi dicairkan, lengkapi dulu ${list}.`;
}
