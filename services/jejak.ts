// jejak.ts — kalimat dan susunan layar Jejak aktivitas (Admin).
//
// Murni: tanpa jaringan dan tanpa layar, supaya bisa diuji. Kejadiannya dicatat
// database dan server (tabel sp_trail), dibaca lewat aksi gateway `admin_trail`.
// Setiap kejadian punya nama tetap; di sini nama itu menjadi kalimat.
import { namaPeran } from '../lib/namaAdmin';

export type JenisJejak = 'EMAIL' | 'PENGAJUAN' | 'UANG' | 'AKSES' | 'PENGATURAN' | 'EKSPOR' | 'BACA' | 'SISTEM';

export interface KejadianJejak {
  id: number;
  at: string;
  kind: JenisJejak;
  event: string;
  actor: { id: string | null; role: string | null; name: string | null };
  order_id: string | null;
  order_number: string | null;
  batch_id: string | null;
  agent_id: string | null;
  insurer_id: string | null;
  email: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  detail: string | null;
  source: string;
  sealed: boolean;
}

export type JenisSasaran = 'order' | 'b2b' | 'mitra' | 'asuransi' | 'email' | 'pengguna';
/** Satu hal yang ditelusuri: order, mitra, asuransi, atau alamat email. */
export interface SasaranJejak { type: JenisSasaran; id: string; title: string; note: string | null }

export interface SegelJejak {
  /** Hasil pemeriksaan terakhir: isi catatan sama dengan segelnya. */
  intact: boolean;
  sealed_to: number;
  sealed_at: string | null;
  checked_at: string | null;
}
export interface RingkasanJejak { today: number; email_failed: number; denied: number; seal: SegelJejak }
export interface HalamanJejak {
  rows: KejadianJejak[];
  more: boolean;
  focus: SasaranJejak | null;
  choices: SasaranJejak[];
  summary: RingkasanJejak | null;
}

export type SaringJejak = 'SEMUA' | JenisJejak;
export const SARING_JEJAK: Array<{ id: SaringJejak; label: string }> = [
  { id: 'SEMUA', label: 'Semua' }, { id: 'EMAIL', label: 'Email' }, { id: 'PENGAJUAN', label: 'Pengajuan' }, { id: 'UANG', label: 'Uang' },
  { id: 'AKSES', label: 'Masuk dan peran' }, { id: 'PENGATURAN', label: 'Pengaturan' }, { id: 'BACA', label: 'Data dibuka' }, { id: 'EKSPOR', label: 'Data diunduh' }, { id: 'SISTEM', label: 'Sistem' },
];

export const SASARAN: Record<JenisSasaran, string> = {
  order: 'Order', b2b: 'Order korporat', mitra: 'Mitra', asuransi: 'Asuransi', email: 'Alamat email', pengguna: 'Pengguna',
};

/* ── Kalimat ─────────────────────────────────────────────────────────────── */

const teks = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const uang = (v: unknown): string => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? '' : `Rp ${Math.round(n).toLocaleString('id-ID')}`;
};
const jumlah = (v: unknown): string => (Number(v) || 0).toLocaleString('id-ID');
const kecil = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const STATUS: Record<string, string> = {
  DRAFT: 'Draf', PENDING: 'Menunggu diperiksa', SUBMITTED: 'Diajukan', UNDER_REVIEW: 'Sedang diperiksa', NEED_INFO: 'Perlu dilengkapi',
  APPROVED: 'Disetujui', REJECTED: 'Ditolak', DECLINED: 'Ditolak', ISSUED: 'Polis terbit', PAID: 'Dibayar', UNPAID: 'Belum dibayar', CANCELLED: 'Dibatalkan',
  REVIEWING: 'Sedang ditinjau', QUOTED: 'Ada penawaran', ACCEPTED: 'Diterima', INVOICED: 'Ditagih', EXPIRED: 'Kedaluwarsa',
  PENDING_L1: 'Menunggu persetujuan 1', PENDING_L2: 'Menunggu persetujuan 2', PENDING_L3: 'Menunggu persetujuan 3', PROCESSING: 'Diproses',
  SETTLED: 'Dibayar', SUCCEEDED: 'Dibayar', COMPLETED: 'Selesai', REFUNDED: 'Dikembalikan', PARTIALLY_REFUNDED: 'Dikembalikan sebagian', VOID: 'Dibatalkan', REVERSED: 'Dibalik', ADJUSTED: 'Disesuaikan',
  DISBURSED: 'Sudah cair', FAILED: 'Gagal', APPLIED: 'Sudah masuk saldo', ACTIVE: 'Aktif', SUSPENDED: 'Dibekukan',
};
export const namaStatus = (kode: unknown, jenis?: JenisJejak): string => {
  const k = teks(kode);
  // Uang yang PENDING menunggu waktunya, bukan menunggu diperiksa.
  if (k === 'PENDING' && jenis === 'UANG') return 'Menunggu';
  return STATUS[k] ?? (k ? k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ') : '');
};

const EMAIL_JENIS: Record<string, string> = {
  polis: 'Email polis', sambutan: 'Email sambutan', pengajuan: 'Email pengajuan', perbaikan: 'Email minta perbaikan', pembayaran: 'Email pembayaran',
  pengingat: 'Email pengingat', klaim: 'Email klaim', keamanan: 'Email keamanan', kabar: 'Email kabar', laporan: 'Laporan harian',
};
const namaEmail = (k: KejadianJejak) => EMAIL_JENIS[teks(k.after?.design)] ?? 'Email';

const DOKUMEN: Record<string, string> = {
  KTP: 'KTP', NPWP: 'NPWP', STNK: 'STNK', SURVEY: 'foto kendaraan', BAST: 'BAST', POLICY: 'e-polis', SPPA: 'SPPA', PROOF: 'bukti bayar', CLAIM: 'dokumen klaim',
};
const namaDokumen = (v: unknown) => DOKUMEN[teks(v).toUpperCase()] ?? 'dokumen';

/** Berkas yang punya status: satu nama, lima kejadian (dibuat, status, isi, nominal, dihapus). */
const BERKAS: Record<string, { nama: string; buat: string }> = {
  b2b: { nama: 'order korporat', buat: 'Membuat order korporat' },
  submission: { nama: 'pengajuan B2B', buat: 'Mengirim pengajuan B2B' },
  submission_insurer: { nama: 'permintaan penawaran', buat: 'Meminta penawaran ke asuransi' },
  quote: { nama: 'penawaran', buat: 'Penawaran masuk' },
  claim: { nama: 'klaim', buat: 'Mengajukan klaim' },
  endorsement: { nama: 'perubahan polis', buat: 'Meminta perubahan polis' },
  life: { nama: 'pengajuan asuransi jiwa', buat: 'Mengirim pengajuan asuransi jiwa' },
  tier_request: { nama: 'permintaan naik tier', buat: 'Meminta naik tier' },
  deletion_request: { nama: 'permintaan hapus akun', buat: 'Meminta akunnya dihapus' },
};
const besar = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

type Kalimat = string | ((k: KejadianJejak) => string);
const kalimatBerkas = (): Record<string, Kalimat> => Object.fromEntries(Object.entries(BERKAS).flatMap(([j, b]): Array<[string, Kalimat]> => [
  [`${j}_created`, b.buat],
  [`${j}_status`, (k) => `${besar(b.nama)} ${kecil(namaStatus(k.after?.status))}`],
  [`${j}_changed`, `Mengubah ${b.nama}`],
  [`${j}_amount_changed`, `Mengubah nominal ${b.nama}`],
  [`${j}_deleted`, `Menghapus ${b.nama}`],
]));

/** Nama kejadian menjadi kalimat. Nama uang mengikuti kontrak data keuangan. */
const KALIMAT: Record<string, Kalimat> = {
  ...kalimatBerkas(),
  email_requested: (k) => `${namaEmail(k)} diserahkan ke pengirim`,
  email_sent: (k) => `${namaEmail(k)} dikirim`,
  email_delivered: (k) => `${namaEmail(k)} sampai`,
  email_delayed: (k) => `${namaEmail(k)} tertunda di server penerima`,
  email_bounced: (k) => `${namaEmail(k)} ditolak server penerima`,
  email_complained: (k) => `${namaEmail(k)} ditandai spam`,
  email_failed: (k) => `${namaEmail(k)} gagal dikirim`,
  email_suppressed: (k) => `${namaEmail(k)} tidak dikirim, alamatnya pernah menolak`,
  email_scheduled: (k) => `${namaEmail(k)} dijadwalkan`,
  email_skipped: (k) => `${namaEmail(k)} tidak dikirim`,

  order_created: 'Membuat order',
  order_status: (k) => {
    const s = teks(k.after?.status);
    if (s === 'SUBMITTED' || s === 'PENDING') return /REJECT|DECLIN|NEED_INFO/.test(teks(k.before?.status)) ? 'Mengajukan lagi setelah diperbaiki' : 'Mengajukan order';
    if (s === 'UNDER_REVIEW') return 'Mulai memeriksa order';
    if (s === 'APPROVED') return 'Menyetujui order';
    if (s === 'REJECTED' || s === 'DECLINED') return 'Menolak order';
    if (s === 'ISSUED') return 'Menerbitkan polis';
    if (s === 'CANCELLED') return 'Membatalkan order';
    return `Status menjadi ${kecil(namaStatus(s))}`;
  },
  order_changed: 'Mengubah data order',
  order_corrected: 'Memperbaiki data order',
  order_restored: 'Mengembalikan order yang dihapus',
  insurer_decided: (k) => `Keputusan asuransi: ${kecil(namaStatus(k.after?.status))}`,
  order_deleted: 'Menghapus order',
  order_sent_to_insurer: 'Meneruskan ke asuransi',
  info_requested: 'Meminta mitra melengkapi',
  document_added: (k) => `Mengunggah ${namaDokumen(k.after?.type)}`,
  document_removed: (k) => `Menghapus ${namaDokumen(k.before?.type)}`,
  b2b_units_added: (k) => `Menambah ${jumlah(k.after?.rows)} unit`,
  b2b_units_changed: (k) => `Mengubah ${jumlah(k.after?.rows)} unit`,
  b2b_units_removed: (k) => `Menghapus ${jumlah(k.after?.rows)} unit`,
  agreement_signed: 'Menyetujui perjanjian mitra',

  policy_issued: 'Polis terbit',
  order_priced: (k) => `Premi dihitung ${uang(k.after?.total_premium)}`.trim(),
  order_price_changed: 'Harga order berubah',
  order_payment_status: (k) => `Pembayaran order ${kecil(namaStatus(k.after?.status, 'UANG'))}`,
  premium_billed: (k) => `Tagihan premi ${uang(k.after?.amount)}`.trim(),
  premium_received: (k) => `Premi diterima ${uang(k.after?.amount)}`.trim(),
  payment_status: (k) => (k.after?.status ? `Pembayaran ${kecil(namaStatus(k.after.status, 'UANG'))}` : 'Data pembayaran diubah'),
  premium_refunded: (k) => `Premi dikembalikan ${uang(k.after?.amount)}`.trim(),
  commission_created: (k) => `Komisi dicatat ${uang(k.after?.amount)}`.trim(),
  commission_changed: (k) => (k.after && 'commission_amount' in k.after ? `Komisi diubah menjadi ${uang(k.after.commission_amount)}` : k.after?.status ? `Komisi ${kecil(namaStatus(k.after.status, 'UANG'))}` : 'Data komisi diubah'),
  wallet_tx: (k) => `Saldo mitra ${Number(k.after?.amount) < 0 ? 'berkurang' : 'bertambah'} ${uang(Math.abs(Number(k.after?.amount) || 0))}`,
  coin_tx: (k) => `Koin mitra ${Number(k.after?.coins) < 0 ? 'berkurang' : 'bertambah'} ${jumlah(Math.abs(Number(k.after?.coins) || 0))}`,
  wallet_tx_changed: 'Catatan saldo mitra diubah',
  coin_tx_changed: 'Catatan koin mitra diubah',
  balance_changed: 'Saldo mitra berubah',
  money_row_deleted: (k) => `Menghapus ${namaCatatanUang(teks(k.before?.object))}`,
  withdrawal_created: (k) => `Meminta penarikan ${uang(k.after?.amount)}`.trim(),
  withdrawal_changed: 'Data penarikan diubah',
  withdrawal_status: (k) => `Penarikan ${kecil(namaStatus(k.after?.status))}`,
  payout: (k) => `Penarikan cair ${uang(k.after?.amount)}`.trim(),
  manual_credit_requested: 'Meminta komisi manual',
  manual_credit_status: (k) => `Komisi manual ${kecil(namaStatus(k.after?.status))}`,

  login: 'Masuk ke akun',
  login_failed: 'Percobaan masuk gagal',
  login_code_sent: 'Kode masuk dikirim',
  login_blocked: (k) => (k.after?.suspended ? 'Akun dilarang masuk' : 'Akun boleh masuk lagi'),
  login_email_changed: 'Email untuk masuk diubah',
  password_changed: 'Sandi diganti',
  pin_changed: 'PIN diganti',
  pin_locked: 'PIN terkunci karena salah berulang',
  profile_changed: 'Data akun diubah',
  account_reviewed: 'Hasil pemeriksaan akun berubah',
  account_terms_changed: 'Komisi, koin, atau target akun diubah',
  account_deletion_requested: 'Meminta akunnya dihapus',
  account_created: 'Akun baru dibuat',
  account_deleted: 'Akun dihapus',
  role_changed: (k) => `Peran diubah dari ${namaPeran(teks(k.before?.role))} ke ${namaPeran(teks(k.after?.role))}`,
  access_changed: 'Akses akun diubah',
  account_status: (k) => (k.after?.suspended ? 'Akun dibekukan' : 'Akun dibuka lagi'),
  request_denied: 'Permintaan ditolak server',

  setting_changed: (k) => `Mengubah ${namaPengaturan(teks(k.after?.object) || teks(k.before?.object))}`,
  setting_created: (k) => `Menambah ${namaPengaturan(teks(k.after?.object))}`,
  setting_deleted: (k) => `Menghapus ${namaPengaturan(teks(k.before?.object))}`,

  data_exported: (k) => `Mengunduh ${teks(k.after?.what) || 'data'}${k.after?.rows ? `, ${Number(k.after.rows).toLocaleString('id-ID')} baris` : ''}`,
  data_viewed: (k) => `Membuka ${teks(k.after?.what) || 'data'}`,
  document_viewed: (k) => `Membuka ${namaDokumen(k.after?.type)}`,

  trail_sealed: 'Catatan disegel',
  trail_checked: 'Isi catatan cocok dengan segelnya',
  trail_gap: 'Satu kejadian tidak tercatat lengkap',
  trail_check_failed: 'Isi catatan tidak sama dengan segelnya',
  trail_pruned: 'Catatan lama dihapus sesuai batas simpan',
  server_error: 'Permintaan gagal di server',
};

const CATATAN_UANG: Record<string, string> = {
  sp_payments: 'catatan pembayaran', sp_commissions: 'catatan komisi', sp_withdrawals: 'catatan penarikan', sp_wallet_transactions: 'catatan saldo', sp_coin_ledger: 'catatan koin',
  sp_agent_wallets: 'saldo mitra', sp_manual_commission_requests: 'komisi manual',
};
const namaCatatanUang = (tabel: string) => CATATAN_UANG[tabel] ?? 'catatan uang';

const PENGATURAN: Record<string, string> = {
  sp_insurers: 'perusahaan asuransi', sp_insurer_products: 'produk asuransi', sp_product_configs: 'pengaturan produk', sp_ojk_rate_sets: 'tarif OJK',
  sp_b2b_fleet_rate_sets: 'tarif armada', sp_b2b_plans: 'paket B2B', sp_promo_codes: 'kode promo', sp_agent_tiers: 'tier mitra', sp_vehicle_overrides: 'harga kendaraan',
  sp_website_config: 'isi website', site_settings: 'pengaturan aplikasi', sp_bot_config: 'pengaturan asisten', sp_tnc_documents: 'syarat dan ketentuan',
  sp_insurer_api_configs: 'sambungan server asuransi', sp_insurer_finance_terms: 'ketentuan keuangan asuransi', sp_api_keys: 'kunci API',
};
export const namaPengaturan = (tabel: string): string => PENGATURAN[tabel] ?? 'pengaturan';

export function kalimatJejak(k: KejadianJejak): string {
  const isi = KALIMAT[k.event];
  if (typeof isi === 'function') return isi(k);
  return isi ?? (k.event.charAt(0).toUpperCase() + k.event.slice(1).replace(/_/g, ' '));
}
export const KEJADIAN_DIKENAL = Object.keys(KALIMAT);

const LEWAT: Array<[RegExp, string]> = [
  [/^resend/, 'Laporan pengirim email'], [/^app:agent/, 'Agent App'], [/^app:admin/, 'Dashboard Admin'], [/^app:insurer/, 'Portal Asuransi'], [/^app:b2b/, 'Dashboard B2B'],
  [/^app:customer/, 'Portal nasabah'], [/^app:(operator|marketing)/, 'Dashboard Admin'], [/^app:langsung/, 'Aplikasi, langsung ke database'], [/^api:insurer/, 'Server asuransi'],
  [/^fn:(doku|xendit)-webhook/, 'Laporan penyedia pembayaran'], [/^fn:(doku|xendit)-disburse/, 'Pencairan'], [/^salinan/, 'Catatan lama yang disalin'],
  [/^gateway/, 'Server aplikasi'], [/^(fn|function):/, 'Server aplikasi'], [/^auth/, 'Halaman masuk'], [/^cron/, 'Tugas terjadwal'], [/^db/, 'Langsung di database'],
];
/** Lewat mana kejadian itu masuk. Perubahan langsung di database sengaja disebut. */
export const lewatMana = (source: string): string => LEWAT.find(([p]) => p.test(source))?.[1] ?? 'Server aplikasi';

export function pelaku(k: KejadianJejak): string {
  if (k.actor.name) return k.actor.name;
  if (k.actor.role && k.actor.role !== 'SYSTEM') return namaPeran(k.actor.role);
  if (/^db/.test(k.source)) return 'Pemilik database';
  return k.kind === 'EMAIL' ? 'Pengirim email' : 'Sistem';
}

/** Baris kedua di daftar: untuk email dan percobaan masuk, alamatnya; selain itu pelakunya. */
export const keteranganBaris = (k: KejadianJejak): string => (k.email && (k.kind === 'EMAIL' || k.event === 'login_failed') ? `${k.kind === 'EMAIL' ? 'Ke ' : ''}${k.email}` : pelaku(k));

/**
 * Satu email melewati beberapa kejadian: diserahkan, dikirim, sampai. Di daftar
 * cukup satu baris dengan keadaan terakhirnya; langkah sebelumnya ada di rincian.
 */
export interface BarisJejak { k: KejadianJejak; langkah: KejadianJejak[] }
export function gabungEmail(rows: KejadianJejak[]): BarisJejak[] {
  // Email ke dua alamat tetap dua baris: yang satu bisa sampai, yang lain ditolak.
  const kunci = (k: KejadianJejak) => (k.kind === 'EMAIL' && k.after?.resend_id ? `${teks(k.after.resend_id)}|${(k.email ?? '').toLowerCase()}` : '');
  const semua = new Map<string, KejadianJejak[]>();
  for (const k of rows) { const x = kunci(k); if (x) semua.set(x, [...(semua.get(x) ?? []), k]); }
  const lama = (a: KejadianJejak, b: KejadianJejak) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id;
  return rows.flatMap((k): BarisJejak[] => {
    const x = kunci(k);
    if (!x) return [{ k, langkah: [] }];
    const langkah = [...semua.get(x)!].sort(lama);
    // Judul email dan alamatnya hanya ada di sebagian kejadian, jadi disatukan.
    const akhir = langkah[langkah.length - 1];
    if (akhir.id !== k.id) return [];
    return [{ k: { ...k, email: k.email ?? langkah[0].email, order_number: k.order_number ?? langkah[0].order_number, after: Object.assign({}, ...langkah.map((l) => l.after ?? {})) }, langkah }];
  });
}

/* ── Tanda dan ikon ──────────────────────────────────────────────────────── */

export type NadaJejak = 'ok' | 'emas' | 'merah' | undefined;
const MERAH = new Set(['email_bounced', 'email_failed', 'email_complained', 'email_suppressed', 'login_failed', 'request_denied', 'trail_check_failed', 'order_deleted', 'account_deleted', 'server_error', 'document_removed', 'trail_gap', 'pin_locked', 'money_row_deleted']);
const HIJAU = new Set(['email_delivered', 'policy_issued', 'premium_received', 'payout', 'trail_checked']);
export function nadaJejak(k: KejadianJejak): NadaJejak {
  if (MERAH.has(k.event)) return 'merah';
  if (HIJAU.has(k.event)) return 'ok';
  const s = teks(k.after?.status);
  if (/REJECT|DECLIN|FAILED|CANCEL/.test(s)) return 'merah';
  if (/APPROVED|ISSUED|PAID|DISBURSED/.test(s)) return 'ok';
  if (k.event === 'info_requested' || k.event === 'email_delayed' || /^db/.test(k.source)) return 'emas';
  return undefined;
}

/* ── Yang berubah ────────────────────────────────────────────────────────── */

const KOLOM: Record<string, string> = {
  status: 'Status', payment_status: 'Pembayaran', premium: 'Premi', amount: 'Nominal', discount: 'Diskon', commission_amount: 'Komisi', insurer: 'Asuransi', insurer_name: 'Asuransi',
  policy_number: 'Nomor polis', master_policy_number: 'Nomor polis induk', role: 'Peran', name: 'Nama', suspended: 'Dibekukan', allowed_apps: 'Aplikasi', type: 'Jenis', design: 'Desain email', subject: 'Judul email',
  fields: 'Yang diubah', documents: 'Berkas baru', slots: 'Yang diminta', method: 'Cara bayar', payer: 'Yang membayar', payee: 'Dibayar ke', bank: 'Bank', recorded_by: 'Dicatat oleh', approved_by: 'Disetujui oleh',
  object_name: 'Nama', is_active: 'Aktif', reason_code: 'Sebab', what: 'Data', rows: 'Jumlah', units: 'Unit', item_count: 'Jumlah unit', product: 'Produk', product_type: 'Produk', tier: 'Tier', version: 'Versi', for: 'Untuk',
  total_premium: 'Premi', net_premium: 'Premi bersih', total_premium_net: 'Premi bersih', premium_amount: 'Premi', total_amount: 'Total', total_discount: 'Diskon', discount_amount: 'Diskon', agent_discount_amount: 'Diskon mitra',
  paid_amount: 'Dibayar', amount_approved: 'Disetujui', admin_fee: 'Biaya admin', fee: 'Biaya', rate: 'Komisi (%)', commission_rate: 'Komisi (%)', coins: 'Koin', coins_balance: 'Saldo koin', coin_reward: 'Koin',
  balance: 'Saldo', balance_after: 'Saldo', total_earned: 'Total diterima', total_withdrawn: 'Total ditarik', rp_value: 'Nilai koin', monthly_target: 'Target bulanan', verified: 'Terverifikasi', identity_status: 'Pemeriksaan identitas',
  ai_fraud_verdict: 'Hasil periksa foto', event: 'Kejadian', sebab: 'Sebab', action: 'Permintaan', template: 'Jenis email', count: 'Kejadian yang sama', commission_eligible: 'Dapat komisi',
};
const UANG_KOLOM = new Set(['premium', 'amount', 'discount', 'commission_amount', 'total_premium', 'net_premium', 'total_premium_net', 'premium_amount', 'total_amount', 'total_discount', 'discount_amount', 'agent_discount_amount',
  'paid_amount', 'amount_approved', 'admin_fee', 'fee', 'balance', 'balance_after', 'total_earned', 'total_withdrawn', 'rp_value', 'monthly_target']);
const PERSEN_KOLOM = new Set(['rate', 'commission_rate']);
const STATUS_KOLOM = new Set(['status', 'payment_status', 'identity_status']);
const LEWATI = new Set(['object', 'resend_id', 'insurer_id', 'agent_id', 'order_id', 'batch_id', 'reference_id', 'seal']);
/** Nama kolom data order dan akun, supaya "Yang diubah" bisa dibaca orang. */
const DATA: Record<string, string> = {
  agent_id: 'mitra', client_id: 'nasabah', client_name: 'nama nasabah', client_phone: 'nomor HP nasabah', client_ktp: 'KTP nasabah', client_email: 'email nasabah', product_code: 'produk', coverage_type: 'jenis perlindungan',
  sum_insured: 'nilai pertanggungan', zone: 'wilayah', start_date: 'mulai berlaku', end_date: 'berakhir', addons: 'perluasan', delivery_method: 'cara kirim polis', email: 'email', name: 'nama', phone: 'nomor HP', ktp: 'KTP',
  address: 'alamat', company_name: 'nama perusahaan', company_reg_no: 'NIB', company_npwp: 'NPWP perusahaan', company_address: 'alamat perusahaan', pic_ktp: 'KTP penanggung jawab', upline_id: 'upline', handler_id: 'penanggung jawab',
  marketing_parent_id: 'induk marketing', agent_code: 'kode mitra', referral_code: 'kode referal', ktp_document_url: 'foto KTP', kyc_docs: 'dokumen identitas', amount: 'nominal', net_amount: 'nominal bersih', bank_code: 'bank',
  account_number: 'nomor rekening', account_holder_name: 'nama pemilik rekening', plate: 'pelat', plate_number: 'pelat', license_plate: 'pelat', brand: 'merek', model: 'model', year: 'tahun', chassis_number: 'nomor rangka', engine_number: 'nomor mesin',
  color: 'warna', photos: 'foto kendaraan', survey_photos: 'foto kendaraan', stnk: 'STNK', stnk_url: 'foto STNK', ktp_url: 'foto KTP',
};
const namaData = (v: unknown): string => { const x = teks(v).replace(/^vehicle\./, ''); return DATA[x] ?? x.replace(/_/g, ' '); };
const isiKolom = (kunci: string, v: unknown, jenis?: JenisJejak): string => {
  if (v === null || v === undefined || v === '') return 'Kosong';
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak';
  if (UANG_KOLOM.has(kunci)) return uang(v) || teks(v);
  if (PERSEN_KOLOM.has(kunci)) return Number.isFinite(Number(v)) ? `${(Number(v) * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%` : teks(v);
  if (STATUS_KOLOM.has(kunci)) return namaStatus(v, jenis);
  if (kunci === 'role') return namaPeran(teks(v));
  if (Array.isArray(v)) return [...new Set(v.map(kunci === 'fields' ? namaData : teks).filter(Boolean))].join(', ') || 'Kosong';
  if (typeof v === 'object') return 'Berubah';
  if (typeof v === 'number') return kunci === 'version' ? String(v) : v.toLocaleString('id-ID', { maximumFractionDigits: 4 });
  // Kode dari server ("BANK_TRANSFER") dibaca sebagai kata biasa.
  return /^[A-Z][A-Z0-9_]{3,}$/.test(teks(v)) && kunci !== 'object_name' ? namaStatus(v) : teks(v);
};
export interface Perubahan { kunci: string; nama: string; dari: string | null; ke: string }
export function perubahan(k: KejadianJejak): Perubahan[] {
  const semua = [...new Set([...Object.keys(k.before ?? {}), ...Object.keys(k.after ?? {})])].filter((x) => !LEWATI.has(x));
  return semua.map((x) => ({
    kunci: x,
    nama: KOLOM[x] ?? x.charAt(0).toUpperCase() + x.slice(1).replace(/_/g, ' '),
    dari: k.before && x in k.before ? isiKolom(x, k.before[x], k.kind) : null,
    ke: k.after && x in k.after ? isiKolom(x, k.after[x], k.kind) : 'Dihapus',
  }));
}

/* ── Susunan per hari ────────────────────────────────────────────────────── */

const ZONA = 'Asia/Jakarta';
const hari = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: ZONA });
export const jam = (iso: string): string => new Date(iso).toLocaleTimeString('id-ID', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' });
export const jamLengkap = (iso: string): string => `${new Date(iso).toLocaleDateString('id-ID', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(iso).toLocaleTimeString('id-ID', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB`;

export function perHari(rows: BarisJejak[], now = Date.now()): Array<{ hari: string; isi: BarisJejak[] }> {
  const ini = hari(now); const kemarin = hari(now - 86_400_000);
  const peta = new Map<string, BarisJejak[]>();
  for (const r of rows) {
    const h = hari(Date.parse(r.k.at));
    peta.set(h, [...(peta.get(h) ?? []), r]);
  }
  return [...peta].map(([h, isi]) => ({
    hari: h === ini ? 'Hari ini' : h === kemarin ? 'Kemarin' : new Date(`${h}T12:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' }),
    isi,
  }));
}

/** Titipan dari berkas order: layar Jejak langsung membuka jejaknya. Dibaca sekali. */
let titipan: SasaranJejak | null = null;
export const titipSasaran = (s: SasaranJejak): void => { titipan = s; };
export const ambilTitipan = (): SasaranJejak | null => { const s = titipan; titipan = null; return s; };

/** Sasaran yang bisa ditelusuri dari satu kejadian, untuk tombol di rinciannya. */
export function sasaranDari(k: KejadianJejak): SasaranJejak | null {
  if (k.order_id) return { type: 'order', id: k.order_id, title: k.order_number ?? 'Order ini', note: null };
  if (k.batch_id) return { type: 'b2b', id: k.batch_id, title: k.order_number ?? 'Order korporat ini', note: null };
  if (k.email) return { type: 'email', id: k.email, title: k.email, note: null };
  if (k.agent_id) return { type: 'mitra', id: k.agent_id, title: 'Mitra ini', note: null };
  return null;
}
