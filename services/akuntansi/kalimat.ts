// Nama dan kalimat pembukuan untuk layar, Excel, dan PDF. Satu tempat supaya
// istilahnya sama di mana-mana.
import type { HasilCek, JenisPermintaan, Kejadian, Permintaan } from './tipe';
import type { Kelompok } from '../../supabase/functions/_shared/accounting/cocok';

export const NAMA_PERMINTAAN: Record<JenisPermintaan, string> = {
  JURNAL: 'Jurnal manual', SALDO_AWAL: 'Saldo awal', BEBAN: 'Beban', BAYAR: 'Bayar utang atau pajak', PENDAPATAN_LAIN: 'Pemasukan lain', SETORAN: 'Setoran premi ke asuransi',
  KOMISI_MASUK: 'Komisi dari asuransi', PEMBALIK: 'Jurnal pembalik', BUKA_PERIODE: 'Buka bulan yang sudah ditutup', SETELAN: 'Ubah pengaturan', ATURAN_ASURANSI: 'Ubah aturan asuransi', KEJADIAN: 'Transaksi yang perlu diputuskan', BATAL_MUTASI: 'Batalkan mutasi salah unggah',
};
export const NAMA_KELOMPOK: Record<Kelompok, string> = {
  PREMI: 'Premi nasabah', PENYEDIA: 'Penyedia pembayaran', ASURANSI: 'Asuransi', MITRA: 'Pencairan mitra', PINDAH: 'Pindah rekening sendiri', BIAYA_BANK: 'Biaya bank', BUNGA: 'Bunga', PAJAK_BUNGA: 'Pajak bunga',
  PAJAK: 'Pajak', GAJI: 'Gaji', OPERASIONAL: 'Operasional', LAIN: 'Belum dikelompokkan',
};
export const NAMA_JURNAL: Record<string, string> = { OTOMATIS: 'Otomatis', MANUAL: 'Dicatat orang', PEMBALIK: 'Pembalik', SALDO_AWAL: 'Saldo awal', BANK: 'Mutasi bank' };
export const NAMA_PERAN: Record<string, string> = { MASTER_ADMIN: 'Master Admin', ADMIN: 'Admin', FINANCE: 'Staf keuangan', FINANCE_MANAGER: 'Manajer keuangan', FINANCE_DIRECTOR: 'Direktur keuangan' };

export const NAMA_KEJADIAN: Record<string, string> = {
  PREMIUM_RECEIVED: 'Premi diterima', PREMIUM_REFUNDED: 'Premi dikembalikan', PREMIUM_VOIDED: 'Pembayaran salah catat', POLICY_EARNED: 'Polis terbit dan lunas', COMMISSION_DUE: 'Komisi dari asuransi', POLICY_CANCELLED: 'Polis dibatalkan',
  AGENT_WALLET: 'Dompet mitra', COIN: 'Koin mitra', AGENT_PAID_OUT: 'Pencairan mitra', PAYOUT_FAILED: 'Pencairan mitra ditolak bank', PROVIDER_EVENT: 'Biaya penyedia', DEFERRED_COST: 'Komisi dari polis batal',
};
const SEBAB: Record<string, string> = {
  TARIF_KOMISI_KOSONG: 'Tarif komisi asuransinya belum ada saat polis ini dibuat. Isi komisinya sesuai perhitungan dari asuransi.',
  KOMISI_ARMADA: 'Komisi pengajuan armada belum dihitung otomatis. Isi sesuai perhitungan dari asuransi.',
  ASURANSI_KOSONG: 'Perusahaan asuransinya belum dipilih di order ini.',
  RINCIAN_TIDAK_COCOK: 'Rincian premi di order tidak sama dengan totalnya.',
  BAYAR_CAMPURAN: 'Sebagian dibayar ke SurePath, sebagian ke asuransi.',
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
  JURNAL_TIDAK_BERKURANG: { baik: 'Tidak ada jurnal yang hilang', masalah: () => 'Ada jurnal atau jejak yang hilang dibanding pemeriksaan sebelumnya' },
  DOMPET_MITRA: { baik: 'Dompet mitra sama dengan buku', masalah: (c, u) => `Dompet mitra dan buku berselisih ${u(Math.abs(c.diff ?? 0))}` },
  RINCIAN_DOMPET: { baik: 'Saldo tiap dompet sesuai riwayatnya', masalah: (c) => `${c.count} dompet mitra tidak sesuai riwayatnya` },
  KOIN_MITRA: { baik: 'Koin mitra sama dengan buku', masalah: (c, u) => `Koin mitra dan buku berselisih ${u(Math.abs(c.diff ?? 0))}` },
  SALDO_BANK: { baik: 'Saldo bank sama dengan mutasi', masalah: (c, u) => `Saldo bank dan mutasi berselisih ${u(Math.abs(c.diff ?? 0))}` },
  TITIPAN_TERTUTUP: { baik: 'Uang titipan nasabah utuh', masalah: (c, u) => `Uang titipan nasabah kurang ${u(Math.abs(c.diff ?? 0))}` },
  TITIPAN_TERPISAH: { baik: 'Uang titipan ada di rekening titipan', masalah: (c, u) => `${u(Math.abs(c.diff ?? 0))} uang titipan ada di luar rekening titipan` },
  PEMINDAHAN_TUNTAS: { baik: 'Pemindahan antar rekening tuntas', masalah: (c, u) => `Pemindahan antar rekening belum lengkap, ${u(Math.abs(c.diff ?? 0))}` },
  KOMISI_TERTAHAN: { baik: 'Komisi dari polis batal sudah dibereskan', masalah: (c, u) => `${u(Math.abs(c.diff ?? 0))} komisi dari ${c.count} polis batal masih tertahan` },
  KELEBIHAN_BAYAR: { baik: 'Tidak ada uang nasabah yang perlu dikembalikan', masalah: (c, u) => `${u(Math.abs(c.diff ?? 0))} dari ${c.count} order perlu dikembalikan ke nasabah` },
  MUTASI_DIPASTIKAN: { baik: 'Semua berkas mutasi sudah dipastikan', masalah: (c) => `${c.count} berkas mutasi belum dipastikan orang kedua` },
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
  MUTASI_DIBUKA: 'Membuka berkas mutasi', MUTASI_DIPASTIKAN: 'Memastikan isi mutasi', MUTASI_DIBATALKAN: 'Membatalkan mutasi salah unggah', ORANG_DIATUR: 'Mengatur akses pembukuan',
  LAPORAN_DIUNDUH: 'Mengunduh laporan', BERKAS_DIBUKA: 'Membuka bukti', BERKAS_DIUNGGAH: 'Mengunggah bukti',
};

/** Apa yang masih kurang sebelum sebuah permintaan dibukukan. */
export function kurangSetuju(p: Permintaan): string {
  // Persetujuan orang yang aksesnya sudah dicabut tidak dihitung lagi oleh server.
  const setuju = p.approvals.filter((a) => a.decision === 'SETUJU' && a.counts !== false);
  const kurang = Math.max(0, p.need_approvals - setuju.length);
  const senior = p.need_senior && !setuju.some((a) => a.senior ?? (a.role === 'MASTER_ADMIN' || a.role === 'FINANCE_DIRECTOR'));
  if (kurang > 1) return `Butuh ${kurang} persetujuan${senior ? ', salah satunya Master Admin' : ''}`;
  return senior ? 'Butuh persetujuan Master Admin' : 'Butuh 1 persetujuan';
}

export const NAMA_TINGKAT: Record<'LIHAT' | 'BUAT' | 'SETUJU' | 'SENIOR', string> = { LIHAT: 'Melihat', BUAT: 'Mencatat', SETUJU: 'Mencatat dan menyetujui', SENIOR: 'Penyetuju senior' };
/** Tingkat tertinggi yang bisa diberikan untuk sebuah peran. Server menerapkan batas yang sama. */
export const TINGKAT_PERAN: Record<string, Array<keyof typeof NAMA_TINGKAT>> = { FINANCE: ['LIHAT', 'BUAT'], ADMIN: ['LIHAT', 'BUAT', 'SETUJU'], FINANCE_MANAGER: ['LIHAT', 'BUAT', 'SETUJU'], FINANCE_DIRECTOR: ['LIHAT', 'BUAT', 'SETUJU', 'SENIOR'] };
export const bolehCatat = (tingkat: number) => tingkat >= 2;
export const bolehSetuju = (tingkat: number) => tingkat >= 3;
export const bolehAtur = (tingkat: number) => tingkat >= 4;

/** Yang diminta, dalam kalimat, supaya penyetuju tidak menyetujui sesuatu yang tidak terlihat. */
export function rincianPermintaan(p: Permintaan, uang: (n: number) => string, tanggal: (d: string) => string, bulan: (ym: string) => string): Array<[string, string]> {
  const isi = p.payload, lama = p.current ?? {}, teks = (v: unknown) => (typeof v === 'string' ? v : '');
  const banding = (nama: string, baru: string, dulu: string): [string, string] => [nama, dulu && dulu !== baru ? `${baru}, sebelumnya ${dulu}` : baru];
  if (p.kind === 'SETELAN') {
    const nilai = (k: string, v: unknown) => (v === undefined || v === null ? '' : k === 'ai_grouping' ? (v ? 'Ya' : 'Tidak') : k === 'books_start' ? tanggal(teks(v)) : k === 'clearing_alert_days' ? `${String(v)} hari` : uang(Number(v)));
    const nama: Record<string, string> = { books_start: 'Pembukuan dimulai', second_approval_from: 'Dua penyetuju mulai dari', direct_bank_limit: 'Biaya bank satu orang, per baris', direct_bank_monthly: 'Biaya bank satu orang, per bulan', clearing_alert_days: 'Ingatkan catatan tanpa mutasi setelah', ai_grouping: 'Bantuan AI untuk mengelompokkan' };
    return Object.keys(isi).map((k) => banding(nama[k] ?? k, nilai(k, isi[k]), nilai(k, lama[k])));
  }
  if (p.kind === 'ATURAN_ASURANSI') {
    const ke = (v: unknown) => (v === 'INSURER' ? 'Langsung ke asuransi' : v === 'SUREPATH' ? 'Rekening SurePath' : ''), cara = (v: unknown) => (v === 'DIPOTONG' ? 'Dipotong dari setoran' : v === 'TERPISAH' ? 'Dibayar terpisah' : ''), hari = (v: unknown) => (v ? `${String(v)} hari` : 'Belum diisi'), persen = (v: unknown) => `${(Number(v ?? 0) * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
    const ada = !!p.current;
    return [['Asuransi', p.insurer_name ?? ''], banding('Premi dibayar ke', ke(isi.premium_to), ke(lama.premium_to)), banding('Komisi SurePath', cara(isi.commission_mode), cara(lama.commission_mode)), banding('Tenggat setor premi', hari(isi.remit_days), ada ? hari(lama.remit_days) : ''),
      banding('Tenggat bayar komisi', hari(isi.commission_days), ada ? hari(lama.commission_days) : ''), banding('PPh 23 atas komisi', persen(isi.pph23_rate), ada ? persen(lama.pph23_rate) : ''), banding('PPN atas komisi', persen(isi.vat_rate), ada ? persen(lama.vat_rate) : '')];
  }
  if (p.kind === 'BUKA_PERIODE') return [['Bulan yang dibuka', `${bulan(teks(isi.month))} dan semua bulan setelahnya`]];
  if (p.kind === 'BATAL_MUTASI') return [['Berkas', teks(lama.file_name)], ['Rekening', teks(lama.bank)], ['Periode', `${tanggal(teks(lama.period_from))} sampai ${tanggal(teks(lama.period_to))}`], ['Transaksi yang dibuang', String(lama.lines ?? '')]].filter((x): x is [string, string] => !!x[1] && !x[1].includes('undefined'));
  if (p.kind === 'KEJADIAN') return [['Transaksi', NAMA_KEJADIAN[teks(lama.event_type)] ?? ''], ['Yang dilakukan', ({ TANPA_JURNAL: 'Ditandai selesai tanpa jurnal', BALIK_POLIS: 'Jurnal polis ini dibalik', ISI_KOMISI: 'Komisinya diisi sendiri', JURNAL_KHUSUS: 'Dibukukan dengan jurnal ini' } as Record<string, string>)[teks(isi.action)] ?? '']].filter((x): x is [string, string] => !!x[1]);
  return ([['Asuransi', p.insurer_name], ['Polis', p.order_count ? String(p.order_count) : ''], ['Dibayar ke', teks(isi.vendor)]] as Array<[string, string | null | undefined]>).filter((x): x is [string, string] => !!x[1]);
}
