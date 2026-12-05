/**
 * Client-side security, privacy, and safe-export helpers for the Admin CMS.
 *
 * Mirroring services/b2bSecurity.ts and services/agentSecurity.ts:
 *  - Strict HTTPS URL validation (blocks javascript:, data:, vbscript:, //evil, plain http://)
 *  - RFC-4180 + CWE-1236 CSV formula neutralization (=, +, -, @, \t, \r)
 *  - Email validation & privacy amount masking for screen-sharing sessions
 *  - Scoped dashboard snapshot CSV builder
 */

export const ADMIN_HIDE_AMOUNTS_KEY = 'sp_admin_hide_amounts';

/**
 * Validates that an external URL is safe to open from the Admin CMS.
 * Allows https: (and http://localhost / http://127.0.0.1 for local dev).
 * Rejects javascript:, data:, vbscript:, protocol-relative //, and plain http:.
 */
export function safeAdminUrl(raw: unknown): string | null {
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
 * Escapes a single CSV cell for RFC-4180 compliance and neutralizes
 * spreadsheet formula injection (CWE-1236) for leading =, +, -, @, tab, or CR.
 */
export function sanitizeAdminCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Basic RFC-safe email validation for admin invite / registration forms.
 */
export function isValidAdminEmail(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (s.length < 5 || s.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

/**
 * Masks currency strings when the operator enables screen-share privacy mode.
 */
export function maskCurrencyDisplay(formatted: string, hidden: boolean): string {
  return hidden ? 'Rp ••••••••' : formatted;
}

export interface DashboardExportOrder {
  order_number?: string | null;
  id: string;
  client_name?: string | null;
  product_name?: string | null;
  product_code?: string | null;
  status?: string | null;
  total_premium?: number | null;
  created_at?: string | null;
  end_date?: string | null;
}

/**
 * Builds a formula-safe UTF-8 CSV snapshot for AdminDashboard scoped orders.
 */
export function buildDashboardSnapshotCsv(orders: DashboardExportOrder[]): string {
  const headers = [
    'Nomor Pesanan',
    'Nasabah',
    'Produk',
    'Status',
    'Premi (IDR)',
    'Tanggal Dibuat',
    'Berakhir',
  ];
  const lines = [
    headers.map(sanitizeAdminCsvCell).join(','),
    ...orders.map(o =>
      [
        o.order_number ?? o.id,
        o.client_name ?? '',
        o.product_name ?? o.product_code ?? '',
        o.status ?? '',
        Math.round(Number(o.total_premium ?? 0)),
        o.created_at ?? '',
        o.end_date ?? '',
      ]
        .map(sanitizeAdminCsvCell)
        .join(','),
    ),
  ];
  return lines.join('\r\n');
}
