// Nama dan kalimat pembukuan untuk layar, Excel, dan PDF. Satu tempat supaya
// istilahnya sama di mana-mana.
import type { HasilCek, JenisPermintaan, Kejadian, Permintaan } from './tipe';
import type { Kelompok } from '../../supabase/functions/_shared/accounting/cocok';

export const NAMA_PERMINTAAN: Record<JenisPermintaan, string> = {
  JURNAL: 'Jurnal manual', SALDO_AWAL: 'Saldo awal', BEBAN: 'Beban', BAYAR: 'Bayar utang atau pajak', PENDAPATAN_LAIN: 'Pemasukan lain', SETORAN: 'Setoran premi ke asuransi',
  KOMISI_MASUK: 'Komisi dari asuransi', PEMBALIK: 'Jurnal pembalik', BUKA_PERIODE: 'Buka bulan yang sudah ditutup', SETELAN: 'Ubah pengaturan',
};
export const NAMA_KELOMPOK: Record<Kelompok, string> = {
  PREMI: 'Premi nasabah', PENYEDIA: 'Penyedia pembayaran', ASURANSI: 'Asuransi', MITRA: 'Pencairan mitra', PINDAH: 'Pindah rekening sendiri', BIAYA_BANK: 'Biaya bank', BUNGA: 'Bunga', PAJAK_BUNGA: 'Pajak bunga',
  PAJAK: 'Pajak', GAJI: 'Gaji', OPERASIONAL: 'Operasional', LAIN: 'Belum dikelompokkan',
};
export const NAMA_JURNAL: Record<string, string> = { OTOMATIS: 'Otomatis', MANUAL: 'Dicatat orang', PEMBALIK: 'Pembalik', SALDO_AWAL: 'Saldo awal', BANK: 'Mutasi bank' };
export const NAMA_PERAN: Record<string, string> = { MASTER_ADMIN: 'Master Admin', ADMIN: 'Admin', FINANCE: 'Staf keuangan', FINANCE_MANAGER: 'Manajer keuangan', FINANCE_DIRECTOR: 'Direktur keuangan' };

export const NAMA_KEJADIAN: Record<string, string> = {
  PREMIUM_RECEIVED: 'Premi diterima', PREMIUM_REFUNDED: 'Premi dikembalikan', PREMIUM_VOIDED: 'Pembayaran salah catat', POLICY_EARNED: 'Polis terbit dan lunas', COMMISSION_DUE: 'Komisi dari asuransi', POLICY_CANCELLED: 'Polis dibatalkan',
  AGENT_WALLET: 'Dompet mitra', COIN: 'Koin mitra', AGENT_PAID_OUT: 'Pencairan mitra', PROVIDER_EVENT: 'Biaya penyedia',
};
const SEBAB: Record<string, string> = {
  TARIF_KOMISI_KOSONG: 'Tarif komisi asuransinya belum diisi. Isi di Perusahaan asuransi, lalu komisinya dibukukan sendiri.',
  ASURANSI_KOSONG: 'Perusahaan asuransinya belum dipilih di order ini.',
  RINCIAN_TIDAK_COCOK: 'Rincian premi di order tidak sama dengan totalnya.',
  BAYAR_CAMPURAN: 'Sebagian dibayar ke SurePath, sebagian ke asuransi.',
  BAYAR_LANGSUNG_ADA_BIAYA: 'Dibayar langsung ke asuransi, tetapi ordernya punya diskon atau biaya layanan.',
  POLIS_DIBATALKAN: 'Polis dibatalkan setelah dibukukan. Balik jurnalnya bila premi dan komisinya memang batal.',
  PREMI_BELUM_DIBUKUKAN: 'Premi ini dikembalikan, tetapi penerimaannya belum dibukukan.',
  SUDAH_ADA_DI_BANK: 'Pembayaran ini ditandai salah catat, tetapi uangnya sudah dicocokkan dengan mutasi bank. Batalkan pencocokannya dulu bila memang keliru.',
  SUDAH_DISETOR: 'Polis ini ditandai salah catat, tetapi preminya sudah disetor atau komisinya sudah diterima.',
  TIDAK_LAGI_LUNAS: 'Pembayaran polis ini berubah sebelum sempat dibukukan.',
  JENIS_TIDAK_DIKENAL: 'Jenis transaksinya belum dikenal pembukuan.',
};
export const sebabKejadian = (k: Pick<Kejadian, 'issue' | 'status'>) => SEBAB[k.issue ?? ''] ?? (k.status === 'GAGAL' ? 'Belum bisa dibukukan otomatis. Akan dicoba lagi sendiri.' : 'Perlu dilihat orang.');

export const CEK: Record<string, { baik: string; masalah: (c: HasilCek, uang: (n: number) => string) => string }> = {
  NERACA_SALDO: { baik: 'Debit dan kredit sama', masalah: (c, u) => `Debit dan kredit berselisih ${u(Math.abs(c.diff ?? 0))}` },
  JEJAK_UTUH: { baik: 'Tidak ada jurnal yang diubah', masalah: (c) => `Jurnal ${c.ref ?? ''} tidak lagi sama dengan saat dibukukan` },
  JURNAL_TIDAK_BERKURANG: { baik: 'Tidak ada jurnal yang hilang', masalah: () => 'Ada jurnal yang hilang sejak pemeriksaan terakhir' },
  DOMPET_MITRA: { baik: 'Dompet mitra sama dengan buku', masalah: (c, u) => `Dompet mitra dan buku berselisih ${u(Math.abs(c.diff ?? 0))}` },
  RINCIAN_DOMPET: { baik: 'Saldo tiap dompet sesuai riwayatnya', masalah: (c) => `${c.count} dompet mitra tidak sesuai riwayatnya` },
  KOIN_MITRA: { baik: 'Koin mitra sama dengan buku', masalah: (c, u) => `Koin mitra dan buku berselisih ${u(Math.abs(c.diff ?? 0))}` },
  SALDO_BANK: { baik: 'Saldo bank sama dengan mutasi', masalah: (c, u) => `Saldo bank dan mutasi berselisih ${u(Math.abs(c.diff ?? 0))}` },
  TITIPAN_TERTUTUP: { baik: 'Uang titipan nasabah utuh', masalah: (c, u) => `Uang titipan nasabah kurang ${u(Math.abs(c.diff ?? 0))}` },
  SUMBER_TIDAK_BERUBAH: { baik: 'Pembayaran tidak berubah setelah dibukukan', masalah: (c) => `${c.count} transaksi berubah setelah dibukukan` },
  PENCAIRAN_DISETUJUI: { baik: 'Semua pencairan disetujui lengkap', masalah: (c) => `${c.count} pencairan tanpa persetujuan lengkap` },
  REKENING_MITRA_UNIK: { baik: 'Tiap mitra memakai rekeningnya sendiri', masalah: (c) => `${c.count} rekening dipakai lebih dari satu mitra` },
  KEJADIAN_TUNTAS: { baik: 'Semua transaksi sudah dibukukan', masalah: (c) => `${c.count} transaksi belum bisa dibukukan` },
  SETORAN_TEPAT_WAKTU: { baik: 'Tidak ada setoran asuransi yang terlambat', masalah: (c, u) => `${c.count} premi lewat tenggat setor, ${u(c.diff ?? 0)}` },
  MENUNGGU_MUTASI: { baik: 'Tidak ada catatan yang lama menunggu bukti bank', masalah: (c) => `${c.count} catatan lama belum terlihat di mutasi bank` },
};

export const JEJAK: Record<string, string> = {
  PERMINTAAN_DIBUAT: 'Membuat permintaan', PERMINTAAN_DISETUJUI: 'Menyetujui permintaan', PERMINTAAN_DITOLAK: 'Menolak permintaan', PERMINTAAN_DIBATALKAN: 'Membatalkan permintaan', PERMINTAAN_SELESAI: 'Permintaan dibukukan',
  MUTASI_DIUNGGAH: 'Mengunggah mutasi', MUTASI_DITOLAK: 'Mutasi ditolak sistem', MUTASI_DICOCOKKAN: 'Mencocokkan mutasi', PENCOCOKAN_DIBATALKAN: 'Membatalkan pencocokan', REKENING_DITAMBAH: 'Menambah rekening',
  ATURAN_ASURANSI_DIUBAH: 'Mengubah aturan asuransi', SETELAN_DIUBAH: 'Mengubah pengaturan', PERIODE_DITUTUP: 'Menutup bulan', PERIODE_DIBUKA: 'Membuka bulan', KEJADIAN_DISELESAIKAN: 'Menyelesaikan transaksi',
  LAPORAN_DIUNDUH: 'Mengunduh laporan', BERKAS_DIBUKA: 'Membuka bukti', BERKAS_DIUNGGAH: 'Mengunggah bukti',
};

/** Apa yang masih kurang sebelum sebuah permintaan dibukukan. */
export function kurangSetuju(p: Permintaan): string {
  const setuju = p.approvals.filter((a) => a.decision === 'SETUJU');
  const kurang = Math.max(0, p.need_approvals - setuju.length);
  const senior = p.need_senior && !setuju.some((a) => a.role === 'MASTER_ADMIN' || a.role === 'FINANCE_DIRECTOR');
  if (kurang > 1) return `Butuh ${kurang} persetujuan${senior ? ', salah satunya Master Admin' : ''}`;
  return senior ? 'Butuh persetujuan Master Admin' : 'Butuh 1 persetujuan';
}
