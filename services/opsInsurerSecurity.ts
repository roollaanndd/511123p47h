/**
 * Shared client-side security, privacy masking, file validation, and
 * formula-safe CSV helpers for the Operator and Insurer portals.
 *
 * Aligns security posture across B2B, Agent, Admin, Operator, and Insurer apps.
 */

export const OPERATOR_HIDE_AMOUNTS_KEY = 'sp_operator_hide_amounts';
export const INSURER_HIDE_AMOUNTS_KEY = 'sp_insurer_hide_amounts';
export const MAX_POLICY_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * Validates that an external URL is safe to open (https: or localhost dev).
 * Rejects javascript:, data:, vbscript:, protocol-relative //, and plain http:.
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Builds a normalized Indonesian WhatsApp URL (`https://wa.me/62...`),
 * returning null if the phone number has too few digits.
 */
export function safeWhatsAppLink(phone: unknown, text?: string): string | null {
  if (typeof phone !== 'string') return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  if (digits.length < 8 || digits.length > 16) return null;
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * Escapes a single CSV cell for RFC-4180 compliance and neutralizes
 * spreadsheet formula injection (CWE-1236) for leading =, +, -, @, tab, or CR.
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Masks bank account numbers for list previews (`•••• 7890`).
 */
export function maskBankAccount(accountNumber: unknown): string {
  if (typeof accountNumber !== 'string') return '-';
  const clean = accountNumber.trim();
  if (!clean) return '-';
  if (clean.length <= 4) return '••••';
  return `•••• ${clean.slice(-4)}`;
}

/**
 * Masks formatted currency values when presentation privacy mode is enabled.
 */
export function maskAmount(formatted: string, hidden: boolean): string {
  return hidden ? 'Rp ••••••••' : formatted;
}

/**
 * Client-side preflight check for insurer policy PDF uploads.
 */
export function validatePolicyPdfFile(
  file: Pick<File, 'name' | 'size' | 'type'> | null | undefined,
): { ok: true } | { ok: false; error: string } {
  if (!file) return { ok: false, error: 'File PDF polis wajib dipilih.' };
  const nameLower = String(file.name ?? '').toLowerCase();
  const typeLower = String(file.type ?? '').toLowerCase();
  const isPdf = nameLower.endsWith('.pdf') || typeLower === 'application/pdf';
  if (!isPdf) {
    return { ok: false, error: 'Dokumen polis harus berformat PDF (.pdf).' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'File PDF tidak boleh kosong.' };
  }
  if (file.size > MAX_POLICY_PDF_BYTES) {
    return { ok: false, error: 'Ukuran file PDF melebihi batas maksimum 15 MB.' };
  }
  return { ok: true };
}
