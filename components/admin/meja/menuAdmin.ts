// Menu Admin untuk rangka Meja kerja (v2.94.0): rel kiri, menu bawah di HP, dan
// pencarian. Izin dan alamat tetap dari navigation.ts dan adminRoutes.ts; file
// ini hanya menata ulang tampilannya dengan nama yang dipakai sehari-hari.
import { LayoutGrid } from 'lucide-react';
import { bottomNavFor } from '../navigation';
import { ikonKertas, type PaperIconName } from '../../shared/meja/ikon';
import type { B2BNavItem } from '../../b2b/dashboard/ui';
import type { B2BMobileTab } from '../../b2b/dashboard/mobileNav';
import type { MenuCari } from '../../shared/meja/LembarCari';

export interface RincianMenu { label: string; ket: string; ikon: PaperIconName; kata?: string; /** Nama di dalam folder menu, bila nama lengkapnya mengulang nama foldernya. */ pendek?: string }
/** Nama, penjelasan satu baris, dan ikon tiap menu. Kunci = id di navigation.ts. */
export const MENU: Record<string, RincianMenu> = {
  dashboard: { label: 'Beranda', ket: 'Semua yang menunggu keputusan SurePath.', ikon: 'home', kata: 'dashboard ringkasan' },
  policy_orders: { label: 'Order polis', ket: 'Tinjau, putuskan, dan terbitkan polis.', ikon: 'policy', kata: 'pesanan review antrean sppa' },
  approvals: { label: 'Order polis', ket: 'Tinjau, putuskan, dan terbitkan polis.', ikon: 'policy', kata: 'pesanan review antrean sppa' },
  claims_admin: { label: 'Klaim', ket: 'Klaim nasabah dan klien armada.', ikon: 'claims' },
  endorsements: { label: 'Perubahan polis', ket: 'Permintaan ganti alamat, pelat, atau nilai pertanggungan.', ikon: 'endorsements', kata: 'endorsement endorsemen' },
  documents: { label: 'Dokumen', ket: 'Dokumen nasabah dan polis yang tersimpan.', ikon: 'document' },
  contact_leads: { label: 'Prospek kontak', ket: 'Pesan yang masuk dari formulir kontak website.', ikon: 'chat', kata: 'leads calon pelanggan' },
  analytics: { label: 'Angka bisnis', ket: 'Premi, perjalanan order, tagihan, dan perpanjangan.', ikon: 'target', kata: 'analitik statistik grafik laporan' },
  ops_console: { label: 'Konsol operasi', ket: 'Perjalanan order, siaran, dan kendali aplikasi.', ikon: 'calendar' },
  payments: { label: 'Pembayaran premi', ket: 'Pembayaran premi yang masuk lewat Xendit.', ikon: 'wallet', kata: 'invoice tagihan' },
  withdrawals: { label: 'Penarikan mitra', ket: 'Penarikan saldo mitra, dari persetujuan sampai cair.', ikon: 'withdraw', kata: 'tarik saldo cair komisi' },
  commission_ledger: { label: 'Buku komisi', ket: 'Komisi mitra per polis.', ikon: 'commission' },
  manual_credit: { label: 'Tambah komisi manual', ket: 'Catat komisi dan koin untuk polis yang dibuat di luar aplikasi.', ikon: 'coin', kata: 'kredit manual' },
  credit_approvals: { label: 'Setujui komisi manual', ket: 'Permintaan komisi manual yang menunggu Master Admin.', ikon: 'check', kata: 'approval kredit manual' },
  financial: { label: 'Laporan keuangan', ket: 'Pemasukan, komisi, dan laporan per periode.', ikon: 'trend' },
  acc_home: { label: 'Ringkasan keuangan', pendek: 'Ringkasan', ket: 'Uang yang ada, uang siapa, laba berjalan, dan yang perlu diputuskan.', ikon: 'wallet', kata: 'pembukuan akuntansi accounting kas laba dashboard finance' },
  acc_requests: { label: 'Catat dan setujui', ket: 'Beban, pemasukan, dan jurnal. Yang mencatat tidak bisa menyetujui sendiri.', ikon: 'check', kata: 'beban biaya pengeluaran expense approval persetujuan jurnal manual' },
  acc_bank: { label: 'Mutasi bank', ket: 'Unggah mutasi, lalu Pathy mencarikan pasangan tiap transaksinya.', ikon: 'bank', kata: 'rekening koran statement rekonsiliasi pdf csv pathy bukti bayar' },
  acc_insurer: { label: 'Setoran dan komisi', ket: 'Premi yang harus sampai ke asuransi, dan komisi yang harus dibayar mereka.', ikon: 'commission', kata: 'remittance premi asuransi piutang utang tenggat' },
  acc_journal: { label: 'Jurnal', ket: 'Semua yang pernah dibukukan. Tidak bisa diubah, hanya bisa dibalik.', ikon: 'document', kata: 'journal ledger debit kredit' },
  acc_reports: { label: 'Laba rugi dan neraca', pendek: 'Laporan', ket: 'Laporan akuntansi per bulan, kuartal, atau tahun, dengan unduhan Excel dan PDF.', ikon: 'trend', kata: 'profit loss balance sheet arus kas buku besar neraca saldo laporan excel pdf' },
  acc_settings: { label: 'Pengaturan pembukuan', pendek: 'Pengaturan', ket: 'Rekening, aturan tiap asuransi, tutup bulan, dan jejak.', ikon: 'settings', kata: 'chart of accounts rekening tutup buku pajak pph ppn' },
  agents: { label: 'Daftar mitra', ket: 'Kelola mitra, tier, dan akses akunnya.', ikon: 'network', kata: 'manajemen mitra agen' },
  agent_agreements: { label: 'Perjanjian mitra', ket: 'Perjanjian yang sudah ditandatangani mitra.', ikon: 'endorsements' },
  tnc_admin: { label: 'Syarat dan ketentuan', ket: 'Isi perjanjian yang ditandatangani mitra saat bergabung.', ikon: 'document', kata: 'tnc' },
  b2b: { label: 'Klien korporat', ket: 'Order armada dan pengajuan klien B2B.', ikon: 'bag', kata: 'b2b pengajuan batch armada' },
  workshops: { label: 'Bengkel rekanan', ket: 'Daftar bengkel rekanan tiap asuransi.', ikon: 'car' },
  user_mgmt: { label: 'Pengguna dan akses', ket: 'Akun, peran, dan akses ke tiap aplikasi.', ikon: 'profile', kata: 'user akun' },
  account_deletions: { label: 'Permintaan hapus akun', ket: 'Diproses paling lama 30 hari.', ikon: 'lock' },
  product_config: { label: 'Produk', ket: 'Produk, komisi, dan koin.', ikon: 'box' },
  tier_promo: { label: 'Tier dan promo', ket: 'Syarat tier mitra, permintaan naik tier, dan kode promo.', ikon: 'rank' },
  insurers: { label: 'Perusahaan asuransi', ket: 'Asuransi rekanan, kontak, dan produknya.', ikon: 'bank', kata: 'insurer penanggung' },
  ojk_rates: { label: 'Tarif OJK', ket: 'Tarif acuan resmi OJK (SEOJK).', ikon: 'calculator', kata: 'rate' },
  b2b_fleet_rates: { label: 'Tarif armada', ket: 'Tarif pickup, truk, alat berat, diskon, dan biaya admin untuk order armada.', ikon: 'motor', kata: 'rate fleet b2b' },
  b2b_plans: { label: 'Paket B2B', ket: 'Paket yang bisa dipilih klien korporat saat memesan.', ikon: 'gift' },
  vehicle_pricelist: { label: 'Harga kendaraan', ket: 'Harga acuan mobil dan motor.', ikon: 'car', kata: 'database kendaraan pricelist' },
  website_editor: { label: 'Isi website', ket: 'Teks dan gambar di website publik.', ikon: 'spark', kata: 'editor website' },
  portal_icons: { label: 'Ikon portal', ket: 'Ikon yang dipakai di semua portal.', ikon: 'medal', kata: 'icon manager' },
  wa_crm: { label: 'WhatsApp', ket: 'Kabar otomatis lewat WhatsApp dan kotak masuk bersama.', ikon: 'phone', kata: 'wa crm otomasi' },
  email_crm: { label: 'Email', ket: 'Isi email otomatis, pengumuman, dan riwayat kirim.', ikon: 'share', kata: 'crm resend' },
  ai_admin: { label: 'Asisten admin', ket: 'Tanya jawab untuk pekerjaan admin.', ikon: 'chat', kata: 'ai' },
  ai_finance: { label: 'Asisten keuangan', ket: 'Tanya jawab tentang angka keuangan.', ikon: 'calculator', kata: 'ai' },
  pathy_ai: { label: 'Tanya Pathy', ket: 'Coba dan atur asisten Pathy.', ikon: 'help', kata: 'ai' },
  pathy_logs: { label: 'Percakapan Pathy', ket: 'Rekaman percakapan pengguna dengan Pathy.', ikon: 'history' },
  activity_log: { label: 'Jejak aktivitas', ket: 'Siapa melakukan apa, untuk keperluan audit.', ikon: 'history', kata: 'log' },
  signup_log: { label: 'Log pendaftaran', ket: 'Sampai langkah mana calon mitra mendaftar, dan kenapa ditolak.', ikon: 'clients', kata: 'log daftar masuk login signup gagal' },
  security: { label: 'Keamanan', ket: 'Siapa yang sedang aktif, dan kapan orang terakhir aktif.', ikon: 'lock' },
  settings: { label: 'Pengaturan', ket: 'Salinan data dan menu tiap peran.', ikon: 'settings', kata: 'backup izin akses role' },
};

type Susunan = Array<string | { id: string; label: string; ikon: PaperIconName; anak: string[] }>;
/** Urutan rel. Setiap id di navigation.ts muncul tepat sekali (dijaga test). */
export const SUSUNAN: Array<{ grup: string; isi: Susunan }> = [
  { grup: '', isi: ['dashboard'] },
  { grup: 'Pekerjaan', isi: ['policy_orders', 'approvals', 'claims_admin', 'endorsements', 'b2b', 'contact_leads', 'documents'] },
  {
    grup: 'Keuangan',
    isi: ['payments', 'withdrawals', { id: 'komisi', label: 'Komisi', ikon: 'commission', anak: ['commission_ledger', 'manual_credit', 'credit_approvals'] },
      { id: 'pembukuan', label: 'Pembukuan', ikon: 'calculator', anak: ['acc_home', 'acc_requests', 'acc_bank', 'acc_insurer', 'acc_journal', 'acc_reports', 'acc_settings'] }, 'financial'],
  },
  {
    grup: 'Mitra dan pengguna',
    isi: [
      { id: 'mitra', label: 'Mitra', ikon: 'network', anak: ['agents', 'agent_agreements', 'tnc_admin'] },
      { id: 'pengguna', label: 'Pengguna', ikon: 'profile', anak: ['user_mgmt', 'account_deletions'] },
      'workshops',
    ],
  },
  {
    grup: 'Produk dan harga',
    isi: [
      'product_config', 'tier_promo', 'insurers',
      { id: 'tarif', label: 'Tarif dan paket', ikon: 'calculator', anak: ['ojk_rates', 'b2b_fleet_rates', 'b2b_plans'] }, 'vehicle_pricelist',
    ],
  },
  {
    grup: 'Aplikasi',
    isi: [
      { id: 'pantauan', label: 'Pantauan', ikon: 'trend', anak: ['analytics', 'ops_console'] },
      { id: 'website', label: 'Website', ikon: 'spark', anak: ['website_editor', 'portal_icons'] },
      { id: 'pesan', label: 'Pesan', ikon: 'phone', anak: ['wa_crm', 'email_crm'] },
      { id: 'asisten', label: 'Asisten', ikon: 'help', anak: ['pathy_ai', 'ai_admin', 'ai_finance', 'pathy_logs'] },
      { id: 'jejak', label: 'Jejak dan keamanan', ikon: 'lock', anak: ['activity_log', 'signup_log', 'security'] },
      'settings',
    ],
  },
];
/** Grup yang jarang dibuka terlipat dulu, supaya rel tidak penuh. */
export const GRUP_TERLIPAT: Record<string, boolean> = { 'Produk dan harga': true, Aplikasi: true };

/** Antrean Review dan Pesanan Polis satu layar yang sama; cukup satu yang tampil. */
export const tampilDiRel = (izin: ReadonlySet<string>) => (id: string) =>
  id === 'dashboard' || (izin.has(id) && !(id === 'approvals' && izin.has('policy_orders')));

export function susunRel(izin: ReadonlySet<string>, hitung: (id: string) => number): B2BNavItem[] {
  const boleh = tampilDiRel(izin);
  const badge = (id: string) => hitung(id) || undefined;
  return SUSUNAN.flatMap(({ grup, isi }) => isi.flatMap((x): B2BNavItem[] => {
    const groupLabel = grup || undefined;
    if (typeof x === 'string') return boleh(x) ? [{ id: x, label: MENU[x].label, icon: ikonKertas(MENU[x].ikon), badge: badge(x), groupLabel }] : [];
    const anak = x.anak.filter(boleh);
    if (!anak.length) return [];
    // Satu anak saja tidak perlu dilipat di bawah nama lain.
    if (anak.length === 1) return [{ id: anak[0], label: MENU[anak[0]].label, icon: ikonKertas(MENU[anak[0]].ikon), badge: badge(anak[0]), groupLabel }];
    return [{
      id: x.id, label: x.label, icon: ikonKertas(x.ikon), groupLabel, badge: anak.reduce((n, id) => n + hitung(id), 0) || undefined,
      children: anak.map((id) => ({ id, label: MENU[id].pendek ?? MENU[id].label, icon: ikonKertas(MENU[id].ikon), badge: badge(id) })),
    }];
  }));
}

/** Menu yang satu keluarga dengan menu ini, untuk pindah cepat di HP. */
export function menuSerumpun(id: string, izin: ReadonlySet<string>): string[] {
  const boleh = tampilDiRel(izin);
  for (const { isi } of SUSUNAN) for (const x of isi) if (typeof x !== 'string' && x.anak.includes(id)) return x.anak.filter(boleh);
  return [];
}

const LABEL_BAWAH: Record<string, string> = {
  dashboard: 'Beranda', policy_orders: 'Order', approvals: 'Order', claims_admin: 'Klaim', withdrawals: 'Penarikan', payments: 'Bayar',
  commission_ledger: 'Komisi', financial: 'Laporan', agents: 'Mitra', ops_console: 'Operasi', b2b: 'Korporat', endorsements: 'Perubahan', documents: 'Dokumen',
};
/** Pengisi menu bawah bagi peran yang pilihan utamanya kurang dari empat. */
const CADANGAN_BAWAH = ['policy_orders', 'claims_admin', 'withdrawals', 'b2b', 'endorsements', 'payments', 'documents'];
export function tabBawah(peran: string, izin: ReadonlySet<string>, hitung: (id: string) => number): B2BMobileTab[] {
  const id = bottomNavFor(peran, izin).map((x) => (x.id === 'approvals' && izin.has('policy_orders') ? 'policy_orders' : x.id));
  const dipakai = [...new Set(['dashboard', ...id, ...CADANGAN_BAWAH.filter((x) => izin.has(x))])].slice(0, 4);
  return [
    ...dipakai.map((x): B2BMobileTab => ({
      id: x, label: LABEL_BAWAH[x] ?? MENU[x].label, icon: ikonKertas(MENU[x].ikon), badge: x === 'dashboard' ? hitung(x) : undefined,
      matches: x === 'policy_orders' ? ['policy_orders', 'approvals'] : [x],
    })),
    { id: 'more', label: 'Lainnya', icon: LayoutGrid, matches: [], opensMenu: true },
  ];
}

export function menuUntukCari(izin: ReadonlySet<string>): MenuCari[] {
  const boleh = tampilDiRel(izin);
  return SUSUNAN.flatMap(({ grup, isi }) => isi.flatMap((x) => (typeof x === 'string' ? [x] : x.anak)).filter(boleh)
    .map((id) => ({ id, label: MENU[id].label, grup, ikon: ikonKertas(MENU[id].ikon), kata: `${MENU[id].kata ?? ''} ${MENU[id].ket}` })));
}
