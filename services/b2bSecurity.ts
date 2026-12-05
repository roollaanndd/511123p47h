// b2bSecurity.ts — client-side security utilities for the B2B corporate portal.
//
// Centralizes protocol validation for external links (payment invoices, signed
// storage URLs, vehicle photos), CSV formula-injection neutralization
// (CWE-1236), upfront upload validation before client-side Excel parsing, and
// progressive login-attempt cooldown tracking (complementing server-side auth
// rate limits).

export const B2B_BULK_MAX_BYTES = 10 * 1024 * 1024; // 10 MB — matches b2b-documents bucket limit
const ALLOWED_BULK_EXTENSIONS = new Set(['xlsx', 'xls', 'csv']);

/**
 * Validates an external URL before placing it in `<a href>` or `window.open`.
 * Only allows `https:` URLs (plus `http://localhost` / `http://127.0.0.1` for
 * local development). Rejects `javascript:`, `data:`, `vbscript:`, protocol-
 * relative URLs (`//evil.example`), and relative storage paths that haven't
 * been signed yet.
 */
export function safeExternalUrl(raw: string | null | undefined): string | null {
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
 * Neutralizes spreadsheet formula injection (CWE-1236) and wraps the cell in
 * RFC-4180 quotes when required. Any cell whose first character is `=`, `+`,
 * `-`, `@`, `\t`, or `\r` is prefixed with a single quote so Excel / Sheets
 * treats it as literal text rather than an executable formula.
 */
export function sanitizeCsvCell(value: unknown, alwaysQuote = false): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const needsQuotes = alwaysQuote || /[",\n\r]/.test(str);
  const escaped = str.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

/**
 * Validates a bulk-import spreadsheet before SheetJS parses it in the browser
 * so oversized or unsupported files fail immediately without hanging the tab.
 */
export function validateBulkUploadFile(
  file: Pick<File, 'name' | 'size'>,
): { ok: true } | { ok: false; error: string } {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!ALLOWED_BULK_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Format file .${ext || '?'} tidak didukung. Gunakan file Excel (.xlsx, .xls) atau .csv.`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'File kosong (0 byte). Pilih file spreadsheet yang berisi data kendaraan.' };
  }
  if (file.size > B2B_BULK_MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Ukuran file ${mb} MB melebihi batas maksimum 10 MB. Pecah data menjadi beberapa batch.`,
    };
  }
  return { ok: true };
}

export const B2B_LOGIN_MAX_ATTEMPTS = 5;
export const B2B_LOGIN_COOLDOWN_MS = 30_000;

/**
 * Returns remaining client-side cooldown milliseconds after repeated failed
 * login attempts. Purely UX/abuse friction — server-side auth rate limiting
 * remains the authoritative control.
 */
export function getLoginCooldownRemaining(
  failedAttempts: number,
  lastFailedAt: number,
  now = Date.now(),
): number {
  if (failedAttempts < B2B_LOGIN_MAX_ATTEMPTS || lastFailedAt <= 0) return 0;
  const elapsed = now - lastFailedAt;
  if (elapsed < 0) return B2B_LOGIN_COOLDOWN_MS;
  return Math.max(0, B2B_LOGIN_COOLDOWN_MS - elapsed);
}
