// services/uploadGuard.ts — client-side file upload validation
//
// Audit #18 (upload limits): the `accept="image/*"` attribute pada <input
// type=file> adalah petunjuk UX, bukan penjaga keamanan. Browser modern
// akan tetap mengizinkan user memilih file apapun via "All files" picker,
// dan path mobile Capacitor sering bypass accept sepenuhnya. Supabase
// Storage juga mengizinkan unggahan sampai 50 MB per file secara default,
// yang terlalu longgar untuk foto profil atau KTP.
//
// Helper ini menolak file secara DI KLIEN sebelum fetch — ini mengurangi
// bandwidth terbuang dan memberi pesan kesalahan yang segera. Server-side,
// Supabase Storage bucket seharusnya juga punya policy size limit sebagai
// defense-in-depth; helper ini bukan satu-satunya garis.
//
// Dipakai di: components/agent/AgentProfile.tsx (avatar + KTP),
// components/ClaimManager.tsx (foto klaim), dan upload admin.

export interface UploadRule {
  /** Maksimum ukuran file dalam bytes. */
  maxBytes: number;
  /** MIME types yang diperbolehkan (exact match atau prefix eksplisit; SVG selalu ditolak). */
  allowedMimePrefixes: string[];
  /** Ekstensi file yang diperbolehkan (dipakai juga saat browser mengirim file.type kosong). */
  allowedExtensions?: string[];
  /** Pesan kesalahan ramah pengguna. Diisi otomatis bila kosong. */
  label?: string;
}

export interface UploadValidationResult {
  ok: boolean;
  reason?: string;
}

const KB = 1024;
const MB = 1024 * KB;

const SAFE_RASTER_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const SAFE_RASTER_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];

/** Preset umum. Nilai dipilih konservatif tetapi cukup untuk kasus nyata. */
export const UPLOAD_RULES = {
  avatar: {
    maxBytes: 2 * MB,
    allowedMimePrefixes: SAFE_RASTER_MIMES,
    allowedExtensions: SAFE_RASTER_EXTS,
    label: 'Foto profil',
  } satisfies UploadRule,

  ktp: {
    maxBytes: 5 * MB,
    allowedMimePrefixes: [...SAFE_RASTER_MIMES, 'application/pdf'],
    allowedExtensions: [...SAFE_RASTER_EXTS, '.pdf'],
    label: 'Dokumen KTP',
  } satisfies UploadRule,

  claimPhoto: {
    maxBytes: 8 * MB,
    allowedMimePrefixes: SAFE_RASTER_MIMES,
    allowedExtensions: SAFE_RASTER_EXTS,
    label: 'Foto klaim',
  } satisfies UploadRule,

  vehicleImage: {
    maxBytes: 8 * MB,
    allowedMimePrefixes: SAFE_RASTER_MIMES,
    allowedExtensions: SAFE_RASTER_EXTS,
    label: 'Foto kendaraan',
  } satisfies UploadRule,

  siteLogo: {
    maxBytes: 2 * MB,
    allowedMimePrefixes: ['image/png', 'image/jpeg', 'image/webp'],
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    label: 'Logo situs',
  } satisfies UploadRule,

  policyDocument: {
    maxBytes: 10 * MB,
    allowedMimePrefixes: ['application/pdf', ...SAFE_RASTER_MIMES],
    allowedExtensions: ['.pdf', ...SAFE_RASTER_EXTS],
    label: 'Dokumen polis',
  } satisfies UploadRule,

  bulkImportExcel: {
    maxBytes: 15 * MB,
    allowedMimePrefixes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
    ],
    allowedExtensions: ['.xlsx', '.xls', '.csv'],
    label: 'File Excel impor massal',
  } satisfies UploadRule,
} as const;

/**
 * Validate a file against a rule. Returns `{ ok: true }` to upload,
 * or `{ ok: false, reason }` with a human-readable error to display.
 */
export function validateUpload(file: File | null | undefined, rule: UploadRule): UploadValidationResult {
  if (!file) {
    return { ok: false, reason: 'Tidak ada file dipilih.' };
  }

  if (file.size <= 0) {
    return { ok: false, reason: `${rule.label ?? 'File'} tampak kosong (0 bytes).` };
  }

  if (file.size > rule.maxBytes) {
    const maxMb = (rule.maxBytes / MB).toFixed(rule.maxBytes < MB ? 1 : 0);
    const gotMb = (file.size / MB).toFixed(2);
    return {
      ok: false,
      reason: `${rule.label ?? 'File'} terlalu besar (${gotMb} MB). Maksimum ${maxMb} MB.`,
    };
  }

  const lowerType = (file.type ?? '').toLowerCase().trim();
  const lowerName = (file.name ?? '').toLowerCase().trim();

  // Explicitly block SVG and HTML to prevent stored XSS on public storage buckets
  if (lowerType.includes('svg') || lowerType.includes('html') || lowerName.endsWith('.svg') || lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
    return {
      ok: false,
      reason: `${rule.label ?? 'File'} berformat SVG/HTML tidak diizinkan demi keamanan.`,
    };
  }

  if (lowerType) {
    const allowed = rule.allowedMimePrefixes.some(prefix =>
      prefix.endsWith('/') ? lowerType.startsWith(prefix) : lowerType === prefix,
    );
    if (!allowed) {
      return {
        ok: false,
        reason: `${rule.label ?? 'File'} tipe "${file.type}" tidak didukung.`,
      };
    }
  } else if (rule.allowedExtensions?.length) {
    const extOk = rule.allowedExtensions.some(ext => lowerName.endsWith(ext));
    if (!extOk) {
      return {
        ok: false,
        reason: `${rule.label ?? 'File'} ekstensi tidak didukung. Gunakan ${rule.allowedExtensions.join(', ')}.`,
      };
    }
  }

  return { ok: true };
}
