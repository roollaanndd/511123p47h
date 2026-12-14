// quotationPayment.ts — server-side guard for the bank details shown on the
// public e-quotation page (/q/{code}).
//
// Audit 2026-12-13: any signed-in account (self-signup customers included)
// could publish a SurePath-branded e-quotation whose "transfer to" block held
// an arbitrary bank account — payment-redirection phishing on the official
// domain. Only staff, agents, B2B clients and insurer staff may set a custom
// account (agents choose "Rekening Bank Asuransi" for insurer billing). For
// every other role the server writes the official channels itself and drops
// whatever the client sent.

export const SUREPATH_BANK = {
  bankName: 'BANK BCA',
  bankNameShort: 'BCA',
  bankAccount: '5730 - 807 - 807',
  bankAccountName: 'PT. Ruang Proteksi Indonesia',
} as const;

const DOKU_PLACEHOLDER_ACCOUNT = 'Bayar via QR / Link E-Quotation';

// Roles accountable for the payment details they publish.
export const QUOTATION_BANK_EDITOR_ROLES = [
  'MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
  'INSURANCE_ADMIN', 'OPERATOR', 'AGENT', 'B2B_CLIENT',
];

const BANK_FIELDS = ['bankName', 'bankNameShort', 'bankAccount', 'bankAccountName'] as const;

function norm(v: unknown): string {
  return String(v ?? '').replace(/\s+/g, '').toLowerCase();
}

/**
 * Returns the payload to store. Roles outside QUOTATION_BANK_EDITOR_ROLES keep
 * the payment-gateway placeholder if that is what they chose; anything else is
 * replaced with the official SurePath account.
 */
export function enforceQuotationPayment(
  payload: Record<string, unknown>,
  role: string | null | undefined,
): Record<string, unknown> {
  if (role && QUOTATION_BANK_EDITOR_ROLES.includes(role)) return payload;
  const out: Record<string, unknown> = { ...payload };
  const isGateway = norm(out.bankAccount) === norm(DOKU_PLACEHOLDER_ACCOUNT);
  if (isGateway) return out;
  const matchesOfficial = norm(out.bankAccount) === norm(SUREPATH_BANK.bankAccount)
    && norm(out.bankAccountName) === norm(SUREPATH_BANK.bankAccountName);
  if (matchesOfficial) return out;
  for (const f of BANK_FIELDS) out[f] = SUREPATH_BANK[f];
  out.paymentMethod = 'SUREPATH_BANK';
  out.paymentMethodLabel = 'Transfer Rekening Resmi SurePath';
  return out;
}
