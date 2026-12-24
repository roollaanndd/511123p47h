import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, HelpCircle, Search, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';
import { B2BGlass, B2BSectionHeader } from './dashboard/ui';

interface Props {
  lang: Language;
  onNavigate?: (section: string) => void;
}

interface B2BFaqItem {
  id: string;
  category: 'Order & Armada' | 'Penawaran & Polis' | 'Pembayaran & Laporan' | 'Akun & Keamanan';
  qId: string;
  aId: string;
  qEn: string;
  aEn: string;
}

const B2B_FAQS: B2BFaqItem[] = [
  {
    id: 'unit-order',
    category: 'Order & Armada',
    qId: 'Kendaraan apa saja yang bisa dihitung dan dipesan di Order Satuan?',
    aId: 'Menu Kalkulator & Order Satuan mendukung Mobil (Roda 4), Sepeda Motor (Roda 2), dan Alat Berat. Tersedia jaminan Comprehensive (Mobil & Motor) serta TLO (termasuk Alat Berat), dengan tarif OJK yang dikelola server, masa pertanggungan 1 tahun (khusus mobil baru bisa sampai 3 tahun dengan OONA atau Intra Asia, dan Zurich lewat menu Pengajuan; nilai pertanggungan turun 10% per tahun), pindai STNK OCR, dan survei foto AI.',
    qEn: 'Which vehicles are supported in Single-Unit Calculator & Order?',
    aEn: 'Single-Unit Calculator & Order supports Cars, Motorcycles, and Heavy Equipment. Comprehensive (Cars & Motorcycles) and TLO (all, including Heavy Equipment) are available with server-managed OJK rates, a 1-year term (brand-new cars only: up to 3 years with OONA or Intra Asia, and Zurich through a Submission; the sum insured drops 10% per year), STNK OCR, and AI photo survey.',
  },
  {
    id: 'bulk-import',
    category: 'Order & Armada',
    qId: 'Bagaimana cara mengimpor armada secara massal (Bulk Import)?',
    aId: 'Buka menu Aksi → Impor Armada Massal. Unduh template resmi .xlsx lalu unggah file .xlsx, .xls, atau .csv (maks 10 MB). Sistem akan memandu 4 langkah: Unggah → Pemetaan Kolom → Tinjau & Hitung Premi (server-authoritative) → Selesai. Anda juga dapat mengunduh rincian penawaran Excel sebelum submit.',
    qEn: 'How do I import a fleet in bulk?',
    aEn: 'Open Create → Bulk Fleet Import. Download the official .xlsx template and upload your .xlsx, .xls, or .csv file (max 10 MB). Follow the 4 steps: Upload → Column Mapping → Review & Calculate (server-authoritative) → Done. You can also download the detailed Excel quotation before submitting.',
  },
  {
    id: 'corporate-submission',
    category: 'Penawaran & Polis',
    qId: 'Bagaimana cara mengajukan asuransi korporat selain kendaraan (Bonding / Kesehatan)?',
    aId: 'Gunakan menu Aksi → Pengajuan Korporat Lainnya untuk mengajukan Fleet MV khusus, Surety Bond, atau Asuransi Kesehatan Grup. Anda dapat memilih hingga 3 perusahaan asuransi preferensi dan mengunggah dokumen pendukung. Penawaran dari asuransi akan masuk di menu Penawaran (Quotes) dan dapat dibandingkan hingga 4 penawaran berdampingan.',
    qEn: 'How do I submit non-motor corporate risks (Surety Bond / Group Health)?',
    aEn: 'Use Create → Other Corporate Submissions to request custom Fleet MV, Surety Bond, or Group Health policies. Select up to 3 preferred insurers and attach supporting documents. Returned quotes appear in Quotes where you can compare up to 4 offers side-by-side.',
  },
  {
    id: 'batch-lifecycle',
    category: 'Penawaran & Polis',
    qId: 'Apa arti status Submitted, Invoiced, Paid, dan Issued pada Batch Armada?',
    aId: 'Submitted berarti order telah dikirim dan menunggu invoice/review; Invoiced berarti tautan tagihan DOKU sudah terbit dan siap dibayar; Paid berarti pembayaran telah diterima dan asuransi sedang menerbitkan Polis Induk; Issued berarti Polis Induk & Jadwal Kendaraan PDF sudah terbit dan siap diunduh di menu Dokumen atau detail Batch.',
    qEn: 'What do Submitted, Invoiced, Paid, and Issued mean on Fleet Batches?',
    aEn: 'Submitted means the order is logged and awaiting invoice/review; Invoiced means a DOKU payment invoice is ready; Paid means payment is settled and the insurer is issuing the Master Policy; Issued means the Master Policy and Vehicle Schedule PDF are ready to download in Documents or the Batch detail view.',
  },
  {
    id: 'payments-doku',
    category: 'Pembayaran & Laporan',
    qId: 'Bagaimana proses pembayaran dan rekonsiliasi tagihan B2B?',
    aId: 'Semua tagihan batch maupun polis satuan diproses melalui payment gateway resmi DOKU. Buka menu Pembayaran untuk memantau status Lunas, Menunggu, atau Kedaluwarsa, membuka tautan pembayaran langsung, serta melihat bukti tagihan.',
    qEn: 'How do B2B payments and billing reconciliation work?',
    aEn: 'All batch and single-unit invoices are processed through the official DOKU payment gateway. Open Payments to track Paid, Pending, or Expired statuses, launch direct payment links, and inspect invoice records.',
  },
  {
    id: 'report-export',
    category: 'Pembayaran & Laporan',
    qId: 'Bagaimana cara mengunduh laporan polis korporat dalam Excel, CSV, atau PDF?',
    aId: 'Gunakan tombol "Unduh Laporan" di bagian atas Dasbor atau menu Batch & Order Armada. Pilih Excel (.xlsx dengan sheet ringkasan KPI & tabel detail), CSV (.csv aman dari formula injection), atau PDF (.pdf lanskap siap cetak). Untuk daftar kendaraan per batch, buka detail batch lalu unduh Jadwal Kendaraan PDF atau CSV.',
    qEn: 'How can I export corporate policy reports in Excel, CSV, or PDF?',
    aEn: 'Click "Download Report" at the top of Dashboard or Fleet Orders & Batches. Choose Excel (.xlsx with KPI summary & detail sheet), CSV (formula-injection safe), or print-ready landscape PDF. For vehicle-level lists inside a batch, open the batch detail to export Vehicle Schedule PDF or CSV.',
  },
  {
    id: 'documents-signed',
    category: 'Penawaran & Polis',
    qId: 'Mengapa tautan unduhan Polis Induk hanya berlaku 5 menit?',
    aId: 'Demi keamanan dokumen korporat Anda, seluruh file polis disimpan di penyimpanan privat terenkripsi dan diakses melalui signed URL berdurasi 5 menit. Jika tautan kedaluwarsa, cukup klik ulang tombol Unduh di menu Dokumen untuk membuat tautan baru secara instan.',
    qEn: 'Why do Master Policy download links expire after 5 minutes?',
    aEn: 'To protect your corporate documents, policy files live in encrypted private storage accessed via 5-minute signed URLs. If a link expires, simply click Download again in Documents to mint a fresh link instantly.',
  },
  {
    id: 'security-session',
    category: 'Akun & Keamanan',
    qId: 'Bagaimana keamanan akun B2B dan fitur auto-lock 30 menit bekerja?',
    aId: 'Setiap akun B2B hanya bisa membuka data perusahaannya sendiri, dan server memeriksanya di setiap permintaan. Portal otomatis mengunci sesi setelah 30 menit tanpa aktivitas (dengan peringatan 5 menit sebelumnya). Anda dapat mengganti kata sandi kapan saja di menu Profil.',
    qEn: 'How does B2B account security and 30-minute auto-lock work?',
    aEn: 'Every B2B account can only open its own company data, and the server checks this on every request. The portal automatically locks after 30 minutes of inactivity (with a 5-minute warning). You can update your password anytime from Profile.',
  },
];

const CATEGORIES = ['Semua', 'Order & Armada', 'Penawaran & Polis', 'Pembayaran & Laporan', 'Akun & Keamanan'] as const;

const B2BFaq: React.FC<Props> = ({ lang, onNavigate }) => {
  const isEn = lang === Language.EN;
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Semua');
  const [openId, setOpenId] = useState<string | null>(B2B_FAQS[0].id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return B2B_FAQS.filter(item => {
      if (category !== 'Semua' && item.category !== category) return false;
      if (!q) return true;
      const text = `${item.qId} ${item.aId} ${item.qEn} ${item.aEn}`.toLowerCase();
      return text.includes(q);
    });
  }, [query, category]);

  return (
    <div className="space-y-5">
      <B2BSectionHeader
        title={isEn ? 'Help Center & B2B FAQ' : 'Pusat Bantuan & FAQ B2B'}
        subtitle={
          isEn
            ? 'Accurate usage guide for fleet orders, bulk imports, DOKU billing, documents, and reporting.'
            : 'Panduan lengkap order armada, impor massal, pembayaran DOKU, dokumen polis, dan ekspor laporan.'
        }
      />

      <B2BGlass className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={isEn ? 'Search topics (bulk import, DOKU, Excel, PDF, security)…' : 'Cari topik (impor massal, DOKU, Excel, PDF, keamanan)…'}
              className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 pl-10 pr-3.5 py-2.5 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          {onNavigate && (
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              onClick={() => onNavigate('batches')}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              <ShieldCheck size={14} />
              {isEn ? 'View Fleet Policies' : 'Lihat Polis Armada'}
            </motion.button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter kategori FAQ B2B">
          {CATEGORIES.map(cat => {
            const active = category === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                aria-pressed={active}
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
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

        <div className="divide-y divide-neutral-100 dark:divide-white/10 rounded-2xl border border-neutral-200/80 dark:border-white/10 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <HelpCircle size={24} className="mx-auto text-neutral-400" />
              <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                {isEn ? 'No matching guide found' : 'Tidak ada panduan yang cocok'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isEn ? 'Try another keyword or reset the category filter.' : 'Coba kata kunci lain atau pilih kategori Semua.'}
              </p>
            </div>
          ) : (
            filtered.map(item => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className="bg-white dark:bg-white/[0.02]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-neutral-50/80 dark:hover:bg-white/5 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="inline-block rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                        {item.category}
                      </span>
                      <p className="text-sm font-semibold text-neutral-900 dark:text-white leading-snug">
                        {isEn ? item.qEn : item.qId}
                      </p>
                    </div>
                    <ChevronDown
                      size={17}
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
                        <p className="px-4 pb-4 pt-0.5 text-xs sm:text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                          {isEn ? item.aEn : item.aId}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      </B2BGlass>
    </div>
  );
};

export default B2BFaq;
