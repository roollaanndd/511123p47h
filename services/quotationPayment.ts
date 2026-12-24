// services/quotationPayment.ts
// Selectable payment routing options for SurePath quotation PDFs & e-Quotations.
// Supports three official settlement channels:
//   1. SUREPATH_BANK   — Direct transfer to SurePath corporate account (BCA)
//   2. PAYMENT_GATEWAY — Tautan pembayaran online. Belum aktif: penawaran lama yang
//      menyimpan pilihan ini tampil sebagai petunjuk resmi dari tim SurePath.
//   3. INSURER_BANK    — Manual transfer directly to the selected insurer's bank account

/**
 * Rekening di penawaran hanya untuk dikenali. Kendaraan dan data belum
 * diperiksa saat penawaran dibaca, jadi nominalnya belum final. Kalimat ini
 * sama artinya dengan halaman SPPA (OFFICIAL_INSTRUCTIONS).
 */
export const TRANSFER_AFTER_BILL =
  'Belum perlu transfer sekarang. Transfer hanya setelah Anda menerima tagihan resmi dari SurePath dengan nominal akhir.';

export type QuotationPaymentMethod = 'SUREPATH_BANK' | 'PAYMENT_GATEWAY' | 'INSURER_BANK';

export interface QuotationPaymentSelection {
  method: QuotationPaymentMethod;
  /** Used when method === 'INSURER_BANK' (or custom override). */
  bankName?: string;
  bankAccount?: string;
  bankAccountName?: string;
  paymentNote?: string;
}

export const SUREPATH_DEFAULT_BANK = {
  bankName: 'BANK BCA',
  bankNameShort: 'BCA',
  bankAccount: '5730 - 807 - 807',
  bankAccountName: 'PT. Ruang Proteksi Indonesia',
} as const;

export const ONLINE_PAYMENT_DEFAULT = {
  label: 'Petunjuk pembayaran resmi',
  channels: 'Dikirim tim SurePath atau agen Anda',
} as const;

export const DEFAULT_PAYMENT_SELECTION: QuotationPaymentSelection = {
  method: 'SUREPATH_BANK',
};

export interface ResolvedPaymentDetails {
  paymentMethod: QuotationPaymentMethod;
  paymentMethodLabel: string;
  bankName: string;
  bankNameShort: string;
  bankAccount: string;
  bankAccountName: string;
  paymentGatewayLabel: string;
  paymentGatewayChannels: string;
  paymentNote: string;
}

const deriveBankShort = (bankName: string): string => {
  const cleaned = bankName.replace(/^BANK\s+/i, '').trim();
  return cleaned || bankName.trim() || 'BANK';
};

/**
 * Resolves a user's payment selection into concrete, display-ready fields for
 * both the 3-page Quotation PDF and the public E-Quotation page.
 */
export function resolveQuotationPayment(
  selection?: QuotationPaymentSelection | null,
  insurerName?: string | null,
  fallback?: {
    bankName?: string;
    bankNameShort?: string;
    bankAccount?: string;
    bankAccountName?: string;
  },
): ResolvedPaymentDetails {
  const method: QuotationPaymentMethod = selection?.method ?? 'SUREPATH_BANK';

  if (method === 'PAYMENT_GATEWAY') {
    return {
      paymentMethod: 'PAYMENT_GATEWAY',
      paymentMethodLabel: 'Petunjuk Pembayaran Resmi',
      bankName: ONLINE_PAYMENT_DEFAULT.label,
      bankNameShort: 'Petunjuk resmi',
      bankAccount: 'Dikirim terpisah',
      bankAccountName: 'PT. Ruang Proteksi Indonesia',
      paymentGatewayLabel: ONLINE_PAYMENT_DEFAULT.label,
      paymentGatewayChannels: ONLINE_PAYMENT_DEFAULT.channels,
      paymentNote:
        selection?.paymentNote?.trim() ||
        'Tim SurePath atau agen Anda akan mengirim petunjuk pembayaran resmi. Jangan transfer sebelum menerimanya.',
    };
  }

  if (method === 'INSURER_BANK') {
    const bankName = (selection?.bankName ?? '').trim() || 'Bank Rekening Resmi Penanggung';
    const bankAccount = (selection?.bankAccount ?? '').trim() || 'Sesuai Billing Resmi Penanggung';
    const bankAccountName =
      (selection?.bankAccountName ?? '').trim() ||
      (insurerName ?? '').trim() ||
      'Perusahaan Asuransi (Penanggung)';

    return {
      paymentMethod: 'INSURER_BANK',
      paymentMethodLabel: 'Transfer Manual — Rekening Bank Asuransi',
      bankName,
      bankNameShort: deriveBankShort(bankName),
      bankAccount,
      bankAccountName,
      paymentGatewayLabel: ONLINE_PAYMENT_DEFAULT.label,
      paymentGatewayChannels: ONLINE_PAYMENT_DEFAULT.channels,
      paymentNote:
        selection?.paymentNote?.trim() ||
        (!selection?.bankAccount?.trim()
          ? 'Nomor rekening dikirim terpisah dalam instruksi pembayaran resmi dari agen atau tim SurePath. Jangan transfer sebelum menerimanya.'
          : '') ||
        TRANSFER_AFTER_BILL,
    };
  }

  // Default: SUREPATH_BANK
  const bankName = (selection?.bankName ?? fallback?.bankName ?? SUREPATH_DEFAULT_BANK.bankName).trim();
  const bankAccount = (selection?.bankAccount ?? fallback?.bankAccount ?? SUREPATH_DEFAULT_BANK.bankAccount).trim();
  const bankAccountName = (selection?.bankAccountName ?? fallback?.bankAccountName ?? SUREPATH_DEFAULT_BANK.bankAccountName).trim();
  return {
    paymentMethod: 'SUREPATH_BANK',
    paymentMethodLabel: 'Transfer Rekening Resmi SurePath',
    bankName,
    bankNameShort: fallback?.bankNameShort ?? deriveBankShort(bankName),
    bankAccount,
    bankAccountName,
    paymentGatewayLabel: ONLINE_PAYMENT_DEFAULT.label,
    paymentGatewayChannels: ONLINE_PAYMENT_DEFAULT.channels,
    paymentNote:
      selection?.paymentNote?.trim() ||
      TRANSFER_AFTER_BILL,
  };
}
