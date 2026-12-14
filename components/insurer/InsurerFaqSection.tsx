import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, HelpCircle, Search } from 'lucide-react';

interface FaqItem {
  id: string;
  category: 'Underwriting' | 'e-Polis & B2B' | 'Laporan & Bayar' | 'Akun & Keamanan';
  q: string;
  a: string;
}

const INSURER_FAQS: FaqItem[] = [
  {
    id: 'login-otp',
    category: 'Akun & Keamanan',
    q: 'Bagaimana cara masuk dan berapa lama sesi portal insurer aktif?',
    a: 'Masuk menggunakan email kantor yang didaftarkan oleh admin SurePath lalu masukkan kode OTP 6 digit yang dikirim ke email tersebut (atau melalui tautan akses resmi). Sesi disimpan sementara di sessionStorage dengan masa berlaku rolling 7 hari. Saat Anda menekan Keluar, token langsung dicabut di server sehingga tidak dapat dipakai ulang.',
  },
  {
    id: 'review-decision',
    category: 'Underwriting',
    q: 'Bagaimana alur review dan keputusan underwriting polis individual?',
    a: 'Buka tab Polis → Polis Individual, pilih pengajuan berstatus Menunggu Review (SUBMITTED), lalu tinjau detail kendaraan, dokumen STNK/foto survei, Quotation Slip PDF, serta ringkasan analisis Pathy AI. Anda dapat memilih 3 keputusan: Setujui (geser konfirmasi), Minta Info (wajib isi catatan minimal 5 karakter), atau Tolak (tahan tombol konfirmasi + catatan minimal 5 karakter).',
  },
  {
    id: 'upload-epolis',
    category: 'e-Polis & B2B',
    q: 'Bagaimana cara menerbitkan e-Polis dan syarat file PDF-nya?',
    a: 'Setelah pengajuan berstatus Disetujui (APPROVED) dan dibayar, buka detail polis lalu pilih Unggah e-Polis. Masukkan nomor polis resmi dan unggah file PDF maksimal 15 MB. Begitu berhasil diunggah, status otomatis berubah menjadi Terbit (ISSUED) dan notifikasi email beserta akses polis langsung terkirim ke nasabah dan tim SurePath.',
  },
  {
    id: 'b2b-batch',
    category: 'e-Polis & B2B',
    q: 'Apa perbedaan tab Batch B2B dan Corporate B2B di menu Polis?',
    a: 'Batch B2B berisi kumpulan armada kendaraan korporat yang sudah berstatus Lunas (PAID) dan siap diunggah Polis Induk (PDF maks 15 MB + nomor polis induk). Sedangkan Corporate B2B berisi pengajuan risiko korporat khusus (Fleet MV, Surety Bond, Group Health) yang ditugaskan kepada perusahaan Anda untuk diberikan penawaran (Quote), permintaan info tambahan, atau penolakan.',
  },
  {
    id: 'export-report',
    category: 'Laporan & Bayar',
    q: 'Bagaimana cara mengunduh laporan polis dan pembayaran dalam Excel, CSV, atau PDF?',
    a: 'Gunakan tombol "Unduh Laporan" di bagian atas Beranda, Polis, atau Pembayaran. Anda dapat memilih format Excel (.xlsx dengan sheet ringkasan & detail), CSV (.csv UTF-8 aman dari formula injection), atau PDF (.pdf lanskap siap cetak & arsip). Data yang diekspor mengikuti daftar/filter aktif di layar.',
  },
  {
    id: 'sla-sync',
    category: 'Underwriting',
    q: 'Seberapa cepat data baru masuk dan apa arti penanda SLA merah?',
    a: 'Portal melakukan sinkronisasi otomatis setiap 5 menit saat tab aktif dan langsung menyegarkan data ketika Anda kembali membuka tab browser. Pengajuan yang menunggu review lebih dari 3 hari akan ditandai indikator SLA merah di papan alur kerja agar menjadi prioritas tim underwriting.',
  },
  {
    id: 'privacy-agent',
    category: 'Akun & Keamanan',
    q: 'Mengapa data nama atau komisi agen tidak tampil di portal insurer?',
    a: 'Sesuai kebijakan isolasi data SurePath, portal insurer hanya menampilkan informasi underwriting nasabah, objek pertanggungan, premi, dan status pembayaran. Identitas serta komisi mitra agen dipisahkan secara otomatis di level server.',
  },
  {
    id: 'pwa-install',
    category: 'Akun & Keamanan',
    q: 'Bisakah portal insurer dipasang seperti aplikasi di ponsel atau desktop?',
    a: 'Ya. Buka tab Profil → ketuk tombol Pasang Aplikasi (Install PWA) di browser Chrome/Edge atau gunakan fitur Add to Home Screen di Safari agar portal dapat dibuka langsung dari layar utama perangkat.',
  },
];

const CATEGORIES = ['Semua', 'Underwriting', 'e-Polis & B2B', 'Laporan & Bayar', 'Akun & Keamanan'] as const;

const InsurerFaqSection: React.FC = () => {
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Semua');
  const [openId, setOpenId] = useState<string | null>(INSURER_FAQS[0].id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSURER_FAQS.filter(item => {
      if (category !== 'Semua' && item.category !== category) return false;
      if (!q) return true;
      return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
    });
  }, [query, category]);

  return (
    <section
      id="insurer-faq"
      aria-label="Panduan dan FAQ Insurer"
      className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-ds-card p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
            <HelpCircle size={18} />
          </span>
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
              Panduan Penggunaan &amp; FAQ Insurer
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Jawaban singkat seputar alur underwriting, e-Polis, B2B, dan ekspor laporan.
            </p>
          </div>
        </div>
      </div>

      {/* Search + category pills */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cari topik (mis. e-Polis, B2B, Excel, OTP)…"
            className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 pl-9 pr-3 py-2 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter kategori FAQ">
          {CATEGORIES.map(cat => {
            const active = category === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                aria-pressed={active}
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 dark:bg-white/10 dark:text-neutral-300'
                }`}
              >
                {cat}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Accordion list */}
      <div className="divide-y divide-neutral-100 dark:divide-white/10 rounded-xl border border-neutral-200/70 dark:border-white/10 overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Tidak ada panduan yang cocok dengan pencarian Anda.
          </p>
        ) : (
          filtered.map(item => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="bg-white dark:bg-white/[0.02]">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-neutral-50/80 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                      {item.category}
                    </span>
                    <p className="text-xs font-semibold text-neutral-900 dark:text-white leading-snug">
                      {item.q}
                    </p>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-neutral-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-300' : ''}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="px-3.5 pb-3.5 pt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

export default InsurerFaqSection;
