// quotationPayment.ts: rekening yang tampil di halaman penawaran resmi (/q/{code}).
//
// SEC-06: halaman itu memakai domain SurePath, jadi rekening di sana dipercaya
// nasabah. Rekening hanya boleh berasal dari admin atau finance. Kiriman agen,
// klien B2B dan peran lain diabaikan: server menulis sendiri rekening resmi
// SurePath atau kanal gateway, dan untuk "bank asuransi" tidak menampilkan
// rekening sama sekali (belum ada rekening asuransi yang dikelola admin).
//
// Fungsi ini dipakai dua kali, saat menyimpan dan saat halaman publik dibaca,
// supaya penawaran lama yang memuat ketikan agen ikut aman.

export const SUREPATH_BANK = {
  bankName: 'BANK BCA',
  bankNameShort: 'BCA',
  bankAccount: '5730 - 807 - 807',
  bankAccountName: 'PT. Ruang Proteksi Indonesia',
} as const;

/** Teks kanal gateway, sama dengan services/quotationPayment.ts. */
const GATEWAY_CHANNEL = {
  bankName: 'DOKU Payment Gateway',
  bankNameShort: 'DOKU',
  bankAccount: 'Bayar via QR / Link E-Quotation',
  bankAccountName: 'Verifikasi Otomatis Instan — PT. Ruang Proteksi Indonesia',
} as const;

/** Peran yang bertanggung jawab atas rekening yang mereka tulis. */
export const QUOTATION_BANK_EDITOR_ROLES: readonly string[] = [
  'MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
];

const norm = (v: unknown): string => String(v ?? '').replace(/\s+/g, '').toLowerCase();

/**
 * Payload dengan blok pembayaran yang aman untuk `role` (peran pembuat
 * penawaran). `paymentAccountPending: true` berarti tidak ada rekening untuk
 * ditampilkan dan nasabah menunggu instruksi pembayaran resmi.
 */
export function enforceQuotationPayment(
  payload: Record<string, unknown>,
  role: string | null | undefined,
): Record<string, unknown> {
  if (role && QUOTATION_BANK_EDITOR_ROLES.includes(role)) return payload;

  const out: Record<string, unknown> = { ...payload };
  // Keduanya teks bebas yang tampil tepat di bawah rekening.
  delete out.paymentNote;
  if (out.transferMemo !== undefined) out.transferMemo = String(out.quotationNumber ?? '').slice(0, 40);

  if (out.paymentMethod === 'INSURER_BANK') {
    return { ...out, bankName: null, bankNameShort: null, bankAccount: null, bankAccountName: null, paymentAccountPending: true };
  }
  const gateway = out.paymentMethod === 'PAYMENT_GATEWAY' || norm(out.bankAccount) === norm(GATEWAY_CHANNEL.bankAccount);
  return {
    ...out,
    ...(gateway ? GATEWAY_CHANNEL : SUREPATH_BANK),
    paymentMethod: gateway ? 'PAYMENT_GATEWAY' : 'SUREPATH_BANK',
    paymentMethodLabel: gateway ? 'Payment Gateway Online (DOKU)' : 'Transfer Rekening Resmi SurePath',
    paymentAccountPending: false,
  };
}
