// Nama yang dibaca tim SurePath untuk kode yang disimpan database (v2.95.0).
// Satu tempat, supaya peran dan cara bayar disebut sama di setiap menu Admin.

const PERAN: Record<string, string> = {
  MASTER_ADMIN: 'Master Admin', ADMIN: 'Admin', FINANCE: 'Staf keuangan', FINANCE_MANAGER: 'Manajer keuangan', FINANCE_DIRECTOR: 'Direktur keuangan',
  INSURANCE_ADMIN: 'Admin asuransi', OPERATOR: 'Operator', MARKETING: 'Marketing', AGENT: 'Mitra', CUSTOMER: 'Nasabah', B2B_CLIENT: 'Klien B2B',
};
const CARA: Record<string, string> = {
  VIRTUAL_ACCOUNT: 'virtual account', EWALLET: 'dompet digital', QR_CODE: 'QRIS', QRIS: 'QRIS', CREDIT_CARD: 'kartu kredit',
  BANK_TRANSFER: 'transfer bank', RETAIL_OUTLET: 'gerai ritel',
};
/** Kode yang belum dikenal tetap terbaca: "SOME_CODE" menjadi "Some code". */
const rapi = (kode: string) => { const s = kode.toLowerCase().replace(/_/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

export const namaPeran = (kode: string | null | undefined): string => (kode ? PERAN[kode] ?? rapi(kode) : '-');
/** "virtual account BCA", atau kosong bila caranya belum tercatat. */
export const namaCaraBayar = (cara?: string | null, kanal?: string | null): string => {
  const c = cara ? CARA[cara] ?? cara.toLowerCase().replace(/_/g, ' ') : '';
  return [c, kanal && kanal.toUpperCase() !== c.toUpperCase() ? kanal : ''].filter(Boolean).join(' ');
};

const STATUS_B2B: Record<string, string> = {
  DRAFT: 'Draf', SUBMITTED: 'Baru masuk', REVIEWING: 'Sedang ditinjau', PENDING: 'Menunggu', ASSIGNED: 'Diteruskan', QUOTED: 'Ada penawaran',
  ACCEPTED: 'Diterima klien', REJECTED: 'Ditolak', DECLINED: 'Ditolak', EXPIRED: 'Kedaluwarsa', INVOICED: 'Menunggu dibayar', PAID: 'Sudah dibayar',
  ISSUED: 'Polis terbit', CANCELLED: 'Dibatalkan', UNDERWRITING: 'Diperiksa asuransi', APPROVED: 'Disetujui', SENT: 'Terkirim',
};
/** Status order armada, pengajuan, penawaran, dan asuransi jiwa klien korporat. */
export const namaStatusB2B = (kode: string | null | undefined): string => (kode ? STATUS_B2B[kode] ?? rapi(kode) : '-');
const JENIS_B2B: Record<string, string> = { FLEET_MV: 'Armada kendaraan', BONDING: 'Surety bond', GROUP_HEALTH: 'Kesehatan kumpulan' };
export const namaJenisB2B = (kode: string | null | undefined): string => (kode ? JENIS_B2B[kode] ?? rapi(kode) : '-');
/** Nama kolom di jejak aktivitas: "invoice_number" menjadi "Invoice number". */
export const namaKolom = (kode: string): string => rapi(kode);
