// Nama yang dibaca tim SurePath untuk kode yang disimpan database (v2.96.0).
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

const APLIKASI: Record<string, string> = { AGENT: 'Agent App', CUSTOMER: 'Aplikasi Nasabah', OPERATOR: 'Portal Operator', ADMIN: 'Dashboard Admin', B2B_CLIENT: 'Dashboard B2B', INSURANCE_ADMIN: 'Portal Asuransi' };
/** Aplikasi yang boleh dibuka satu akun; peran internal semuanya masuk lewat Dashboard Admin. */
export const namaAplikasi = (kode: string | null | undefined): string => (kode ? APLIKASI[kode] ?? (PERAN[kode] ? APLIKASI.ADMIN : rapi(kode)) : '-');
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

/** Status dokumen, order, klaim, dan mitra di daftar dokumen. */
const STATUS_DOKUMEN: Record<string, string> = {
  ...STATUS_B2B, SUBMITTED: 'Diajukan', UNDER_REVIEW: 'Ditinjau', ACCEPTED: 'Ditandatangani', PAID: 'Dibayar', PENDING_PAYMENT: 'Menunggu dibayar', USER: 'Pengguna',
};
export const namaStatusDokumen = (kode: string | null | undefined): string => (kode ? STATUS_DOKUMEN[kode] ?? PERAN[kode] ?? rapi(kode) : '-');

const PRODUK: Record<string, string> = { CAR: 'Mobil', MOTOR: 'Motor', MOTORCYCLE: 'Motor', TRAVEL: 'Perjalanan', PA: 'Kecelakaan diri', MPAR: 'Barang bergerak', LIFE: 'Jiwa', HEALTH: 'Kesehatan', ALL: 'Semua' };
export const namaProduk = (kode: string | null | undefined): string => (kode ? PRODUK[kode] ?? rapi(kode) : '-');
const JAMINAN: Record<string, string> = { COMPREHENSIVE: 'All risk', TLO: 'TLO', ALL: 'Semua' };
export const namaJaminan = (kode: string | null | undefined): string => (kode ? JAMINAN[kode] ?? rapi(kode) : '-');

/* ── Nama aksi di Jejak aktivitas ────────────────────────────────────────── */

const KERJA: Record<string, string> = {
  list: 'Melihat', get: 'Melihat', create: 'Membuat', register: 'Mendaftarkan', invite: 'Mengundang', update: 'Mengubah', set: 'Mengatur', save: 'Menyimpan',
  upsert: 'Menyimpan', delete: 'Menghapus', approve: 'Menyetujui', reject: 'Menolak', assign: 'Menugaskan', activate: 'Mengaktifkan', publish: 'Menerbitkan',
  send: 'Mengirim', upload: 'Mengunggah', verify: 'Memeriksa', process: 'Memproses', evaluate: 'Menilai', mark: 'Menandai', link: 'Menghubungkan',
  submit: 'Mengajukan', request: 'Meminta', cancel: 'Membatalkan', generate: 'Membuat', revoke: 'Mencabut', rotate: 'Mengganti', answer: 'Menjawab',
  confirm: 'Mengonfirmasi', review: 'Meninjau', accept: 'Menyetujui', decide: 'Memutuskan', reset: 'Mengatur ulang', redeem: 'Menukar', capture: 'Mencatat', record: 'Mencatat', reorder: 'Mengurutkan',
};
/** Yang lebih panjang dulu, supaya "tier_request" tidak terbaca sebagai "tier". */
const BENDA: Array<[string, string]> = [
  ['manual_commission_requests', 'permintaan komisi manual'], ['manual_commission', 'komisi manual'], ['deletion_requests', 'permintaan hapus akun'], ['deletion_request', 'permintaan hapus akun'],
  ['tier_requests', 'permintaan naik tier'], ['tier_request', 'permintaan naik tier'], ['agent_tier', 'tier mitra'], ['pending_agents', 'mitra yang menunggu'], ['agent_detail', 'rincian mitra'],
  ['mitra_temp_password', 'kata sandi sementara mitra'], ['mitra_reset', 'tautan ganti kata sandi mitra'], ['user_suspended', 'status akun pengguna'], ['b2b_user_active', 'status akun klien B2B'],
  ['commission_rate', 'tarif komisi'], ['product_configs', 'produk'], ['product_config', 'produk'], ['insurer_products', 'produk asuransi'], ['insurer_product', 'produk asuransi'],
  ['insurer_finance_terms', 'ketentuan keuangan asuransi'], ['insurer_api_config', 'sambungan sistem asuransi'], ['insurer_partner_key', 'kunci sambungan asuransi'], ['insurer_tokens', 'akses asuransi'], ['insurer_token', 'akses asuransi'],
  ['insurer_review_link', 'tautan tinjau ke asuransi'], ['insurance_admin', 'admin asuransi'], ['b2b_fleet_rate_sets', 'tarif armada'], ['b2b_fleet_rate_set', 'tarif armada'], ['ojk_rate_set', 'tarif OJK'],
  ['b2b_plans', 'paket B2B'], ['b2b_plan', 'paket B2B'], ['b2b_users', 'klien B2B'], ['b2b_user', 'klien B2B'], ['b2b_submission', 'pengajuan B2B'], ['b2b_quote', 'penawaran B2B'], ['life_application', 'pengajuan asuransi jiwa'],
  ['tnc_documents', 'syarat dan ketentuan'], ['tnc_document', 'syarat dan ketentuan'], ['kyc_doc_url', 'dokumen KTP'], ['kyc_file', 'dokumen KTP'], ['wa_logs', 'riwayat WhatsApp'], ['review_tokens', 'tautan tinjau'],
  ['notifications', 'notifikasi'], ['notification', 'notifikasi'], ['internal_user', 'akun tim'], ['policies', 'polis'], ['commissions', 'komisi'], ['commission', 'komisi'], ['withdrawals', 'penarikan'], ['withdrawal', 'penarikan'],
  ['payments', 'pembayaran'], ['orders', 'order'], ['order', 'order'], ['claims', 'klaim'], ['claim', 'klaim'], ['clients', 'nasabah'], ['users', 'pengguna'], ['user', 'pengguna'], ['agents', 'mitra'], ['agent', 'mitra'], ['mitra', 'mitra'],
  ['insurers', 'perusahaan asuransi'], ['insurer', 'perusahaan asuransi'], ['tiers', 'tier'], ['tier', 'tier'],
];
const AKSI: Record<string, string> = {
  admin_stats: 'Melihat ringkasan', admin_backup_export: 'Membuat salinan data', admin_security_stats: 'Melihat data keamanan', admin_activity_log: 'Melihat jejak aktivitas',
  admin_activity_summary: 'Melihat jejak aktivitas', admin_queue_summary: 'Melihat antrean', admin_analytics_data: 'Melihat angka bisnis', admin_traffic_stats: 'Melihat kunjungan', admin_marketing_overview: 'Melihat tim marketing',
  admin_financial_reports: 'Melihat laporan keuangan', admin_financial_detail: 'Melihat laporan keuangan', admin_policy_revenue_report: 'Melihat pendapatan polis', admin_evaluate_all_agents: 'Menilai tier semua mitra',
  admin_email_send_campaign: 'Mengirim pengumuman email', admin_email_send_test: 'Mengirim email percobaan', admin_email_save_template: 'Mengubah isi email', admin_email_set_global: 'Mengatur email otomatis', admin_email_reset_template: 'Mengembalikan isi email',
  admin_b2b_bulk_assign_insurer: 'Menugaskan asuransi ke order armada', admin_b2b_bulk_cancel_batch: 'Membatalkan order armada', admin_b2b_bulk_issue: 'Menerbitkan polis armada', admin_b2b_bulk_list_batches: 'Melihat order armada',
  admin_b2b_assign_submission_insurer: 'Meneruskan pengajuan ke asuransi', admin_b2b_expire_stale_batches: 'Menutup order armada lama', admin_b2b_activity_log: 'Melihat jejak order B2B', bulk_read_alert: 'Peringatan: data dibaca dalam jumlah besar',
};
/** "admin_approve_withdrawal" menjadi "Menyetujui penarikan". Yang tidak dikenal tetap terbaca apa adanya. */
export function namaAksi(kode: string | null | undefined): string {
  if (!kode) return '-';
  if (AKSI[kode]) return AKSI[kode];
  const isi = kode.replace(/^(admin|staff|master|finance)_/, '');
  const kerja = KERJA[isi.split('_')[0]];
  const sisa = isi.slice(isi.indexOf('_') + 1);
  const benda = BENDA.find(([k]) => sisa === k || sisa === `my_${k}`);
  return kerja && benda ? `${kerja} ${benda[1]}` : rapi(isi);
}
