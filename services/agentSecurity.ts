// agentSecurity.ts — client-side security & validation helpers for the Agent App.
//
// Centralizes protocol validation for external links (DOKU/Xendit payment
// invoices, CMS promo banner CTAs & images), safe WhatsApp deep links,
// CWE-1236 CSV formula-injection neutralization, bank account masking for
// shoulder-surfing protection during in-person client demos, withdrawal input
// validation, and weak-PIN advisories.

export const ALLOWED_AGENT_BANKS = new Set([
  'BCA', 'MANDIRI', 'BNI', 'BRI', 'CIMB', 'PERMATA', 'DANAMON', 'BSI',
]);

export const MIN_WITHDRAWAL_IDR = 10_000;
export const MAX_WITHDRAWAL_IDR = 500_000_000;

/**
 * Validates an external URL before placing it in `<a href>`, `<img src>`, or
 * `window.open`. Allows `https:` URLs (and `http://localhost` / `127.0.0.1`
 * for local dev). Rejects `javascript:`, `data:`, `vbscript:`, protocol-
 * relative URLs (`//evil.example`), and arbitrary non-URL strings.
 */
export function safeAgentUrl(raw: string | null | undefined): string | null {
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
 * Builds a sanitized `https://wa.me/...` link from an Indonesian phone number
 * and message text. Returns null when the phone has fewer than 8 digits.
 */
export function safeWhatsAppUrl(phone: string | null | undefined, text?: string): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 16) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${normalized}${query}`;
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and applies RFC-4180
 * quoting. Any cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is
 * prefixed with `'` so Excel/Sheets treats it as literal text.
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
 * Masks all but the last 4 digits of a bank account number so agents can show
 * their phone screen to clients during quotes without exposing full bank PII.
 */
export function maskAccountNumber(accountNumber: string | null | undefined): string {
  const digits = String(accountNumber ?? '').replace(/\s+/g, '');
  if (digits.length <= 4) return digits ? '••••' : '—';
  return `•••• ${digits.slice(-4)}`;
}

/**
 * Detects trivially guessable 6-digit PINs (all identical digits or simple
 * ascending/descending sequences like 123456 / 654321) for advisory warnings
 * during PIN setup or reset.
 */
export function isWeakPin(pin: string): boolean {
  if (!/^\d{6}$/.test(pin)) return false;
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const asc = '012345678901234';
  const desc = '987654321098765';
  if (asc.includes(pin) || desc.includes(pin)) return true;
  if (/^(\d\d)\1\1$/.test(pin)) return true;
  return false;
}

export function validateWithdrawalInput(params: {
  amount: number;
  balance: number;
  bankCode: string;
  accountNumber: string;
  accountHolderName: string;
}): { ok: true } | { ok: false; error: string } {
  const { amount, balance, bankCode, accountNumber, accountHolderName } = params;
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < MIN_WITHDRAWAL_IDR) {
    return { ok: false, error: 'Minimum penarikan Rp 10.000' };
  }
  if (amount > MAX_WITHDRAWAL_IDR) {
    return { ok: false, error: 'Maksimum penarikan Rp 500.000.000 per transaksi' };
  }
  if (amount > balance) {
    return { ok: false, error: 'Saldo tidak mencukupi' };
  }
  if (!ALLOWED_AGENT_BANKS.has(bankCode.trim().toUpperCase())) {
    return { ok: false, error: 'Pilih bank yang didukung' };
  }
  const cleanAcc = accountNumber.trim();
  if (!/^\d{6,25}$/.test(cleanAcc)) {
    return { ok: false, error: 'Nomor rekening harus 6–25 digit angka' };
  }
  if (accountHolderName.trim().length < 2) {
    return { ok: false, error: 'Masukkan nama pemegang rekening' };
  }
  return { ok: true };
}
