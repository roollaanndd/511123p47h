// berkas.ts — satu bentuk untuk semua pekerjaan di Portal B2B dan Portal Asuransi
// (v2.86.0, arah "Meja kerja" pilihan pemilik 25 Des 2026).
//
// Batch armada, pengajuan korporat, order individual dan klaim dulu punya layar,
// hitungan dan batas terlambat sendiri-sendiri, sehingga angka "menunggu" tidak
// sama antar layar. Di sini semuanya menjadi "berkas" dengan pertanyaan yang
// sama: sampai tahap mana, giliran siapa, dan apa yang harus dikerjakan.
//
// Murni (tanpa React, tanpa jaringan) supaya bisa diuji. Modul ini tidak pernah
// membaca nama atau kontak agen: asuransi hanya menerima kode agen.
import type { SpB2BSubmission, SpB2BQuote, SpNotification } from './dbTypes';
import type { SpB2BBatch } from './b2bBulk';
import type { InsurerB2BSubmissionAssignment, InsurerBulkBatch, InsurerOrder } from './insurerService';
import type { InsurerClaim } from './insurerClaims';
import { insurerStage } from './insurerWorkflow';
import { orderSourceOf } from './insurerOrderQueue';
import { agentCodeSearchText } from './insurerAgentCode';
import { B2B_CLAIM_TYPES, jawabanTerakhir, type B2BClaimView } from '../supabase/functions/_shared/b2bClaim';
import { isResubmitted, lastRevision } from '../supabase/functions/_shared/orderRevision';

export type JenisBerkas = 'batch' | 'pengajuan' | 'order' | 'klaim' | 'penarikan' | 'tier' | 'endorsemen' | 'mitra';
/** Pihak yang sedang memegang giliran. `admin` hanya ada di layar Operator (berkasAdmin.ts, untukOperator). */
export type PihakBerkas = 'b2b' | 'ins' | 'sp' | 'admin' | 'mitra' | 'nasabah' | 'bank';
/** Siapa yang melihat. `pantau` = Master Admin yang membuka Portal B2B; `sp` = Admin SurePath (v2.94.0). */
export type SisiMeja = 'b2b' | 'ins' | 'pantau' | 'sp';
/** Pekerjaan yang bisa diselesaikan di tempat oleh pihak yang melihat. */
export type PerluBerkas =
  | 'tagihan' | 'bayar' | 'jawab' | 'tawaran' | 'ajukan-ulang'
  | 'putus' | 'polis' | 'tawar' | 'polis-induk' | 'klaim' | 'jawab-klaim'
  // Admin (services/berkasAdmin.ts)
  | 'tinjau' | 'terbitkan' | 'tugaskan' | 'teruskan' | 'kejar' | 'bayar-klaim'
  | 'setujui-tarik' | 'cairkan' | 'tier' | 'endorsemen' | 'verifikasi';
export type KelompokBerkas = 'anda' | 'menunggu' | 'selesai';
export type SaringBerkas = 'semua' | KelompokBerkas;
export type LangBerkas = 'ID' | 'EN';

export interface Berkas<T = unknown> {
  /** `batch-<id>`, `pengajuan-<id>`, `order-<id>`, `klaim-<id>`: sekaligus alamatnya. */
  id: string;
  jenis: JenisBerkas;
  nomor: string;
  judul: string;
  ket: string;
  ikon: 'car' | 'document' | 'bank' | 'health' | 'policy' | 'claims' | 'box' | 'withdraw' | 'rank' | 'endorsements' | 'profile';
  nilai: number | null;
  unit: number | null;
  /** Posisi berkas sekarang di `tahapan`; sama dengan panjangnya bila sudah selesai. */
  tahap: number;
  tahapan: string[];
  giliran: PihakBerkas | null;
  perlu: PerluBerkas | null;
  /** Kalimat pendek di ujung baris, mis. "Bayar tagihan" atau "Menunggu asuransi". */
  status: string;
  batal: boolean;
  /** Sejak kapan giliran ini berjalan (ISO). */
  sejak: string;
  /** Batas jam untuk giliran SurePath; giliran asuransi selalu memakai BATAS_JAM. */
  batasJam?: number;
  /** Kabar baru di berkas ini, mis. "2 dokumen baru". */
  baru: string | null;
  /** Teks pencarian, huruf kecil. */
  cari: string;
  sumber: T;
}

/**
 * Satu batas terlambat untuk seluruh portal: 24 jam sejak giliran asuransi
 * dimulai. Dulu daftar polis memakai 24 jam dan papan alur memakai 72 jam.
 */
export const BATAS_JAM = 24;

const JAM = 3_600_000;
const HARI = 86_400_000;
const pilih = (lang: LangBerkas) => (id: string, en: string) => (lang === 'EN' ? en : id);
const low = (...v: Array<string | number | null | undefined>) =>
  v.filter((x) => x !== null && x !== undefined && x !== '').join(' ').toLowerCase();
/** "TABRAKAN" atau "RUSAK_SEBAGIAN" menjadi "Tabrakan", "Rusak sebagian". */
const kalimat = (v: string | null | undefined): string => {
  const s = String(v ?? '').replace(/_/g, ' ').trim();
  return s && s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
};
const waktu = (iso?: string | null) => (iso ? Date.parse(iso) || 0 : 0);
const angka = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function namaPihak(p: PihakBerkas | null, sisi: SisiMeja, lang: LangBerkas = 'ID'): string {
  const t = pilih(lang);
  if (!p) return '';
  if (sisi === p) return t('Anda', 'you');
  return {
    b2b: sisi === 'pantau' || sisi === 'sp' ? t('klien', 'the client') : t('klien korporat', 'the corporate client'),
    ins: t('asuransi', 'the insurer'),
    sp: 'SurePath',
    admin: 'Admin',
    mitra: t('mitra', 'the partner'),
    nasabah: t('nasabah', 'the customer'),
    bank: 'bank',
  }[p];
}

/** Berapa jam giliran ini sudah berjalan. */
export function jamBerkas(b: Pick<Berkas, 'sejak'>, now = Date.now()): number {
  const t = waktu(b.sejak);
  return t ? Math.max(0, Math.floor((now - t) / JAM)) : 0;
}

export function lamaBerkas(jam: number, lang: LangBerkas = 'ID'): string {
  const t = pilih(lang);
  if (jam < 1) return t('Baru saja', 'Just now');
  if (jam < 24) return t(`${jam} jam`, `${jam}h`);
  const hari = Math.floor(jam / 24);
  return t(`${hari} hari`, `${hari}d`);
}

export const berjalan = (b: Pick<Berkas, 'giliran' | 'batal'>): boolean => b.giliran !== null && !b.batal;

/**
 * Terlambat ada pada giliran asuransi, dan pada giliran SurePath bila berkasnya
 * membawa `batasJam` (hanya di Admin: portal lain tidak menghitung SurePath telat).
 */
export function telatBerkas(b: Pick<Berkas, 'giliran' | 'batal' | 'sejak' | 'batasJam'>, now = Date.now()): boolean {
  const batas = b.giliran === 'ins' ? BATAS_JAM : b.giliran === 'sp' ? b.batasJam : undefined;
  return batas !== undefined && !b.batal && jamBerkas(b, now) >= batas;
}

export function kelompokBerkas(b: Pick<Berkas, 'giliran' | 'batal' | 'sejak' | 'batasJam'>, sisi: SisiMeja, now = Date.now()): KelompokBerkas {
  if (!berjalan(b)) return 'selesai';
  // Asuransi yang lewat batas menjadi pekerjaan Admin: menindaklanjutinya.
  if (sisi === 'sp') return b.giliran === 'sp' || telatBerkas(b, now) ? 'anda' : 'menunggu';
  if (sisi === 'pantau') return b.giliran === 'sp' ? 'anda' : 'menunggu';
  return b.giliran === sisi ? 'anda' : 'menunggu';
}

/** Yang paling lama menunggu di atas; yang sudah selesai dari yang terbaru. */
export function urutkanBerkas<T extends Berkas>(list: T[], kelompok: KelompokBerkas): T[] {
  return [...list].sort((a, b) => (kelompok === 'selesai'
    ? waktu(b.sejak) - waktu(a.sejak)
    : waktu(a.sejak) - waktu(b.sejak)));
}

export function kelompokkan<T extends Berkas>(list: T[], sisi: SisiMeja): Record<KelompokBerkas, T[]> {
  const out: Record<KelompokBerkas, T[]> = { anda: [], menunggu: [], selesai: [] };
  for (const b of list) out[kelompokBerkas(b, sisi)].push(b);
  return {
    anda: urutkanBerkas(out.anda, 'anda'),
    menunggu: urutkanBerkas(out.menunggu, 'menunggu'),
    selesai: urutkanBerkas(out.selesai, 'selesai'),
  };
}

/** Semua kata harus cocok, jadi "b 9123 truk" menemukan berkas yang memuat ketiganya. */
export function cariBerkas<T extends Berkas>(list: T[], query: string): T[] {
  const kata = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!kata.length) return list;
  return list.filter((b) => {
    const isi = `${b.cari} ${b.cari.replace(/[\s.-]+/g, '')}`;
    return kata.every((k) => isi.includes(k) || isi.includes(k.replace(/[\s.-]+/g, '')));
  });
}

const POLA_ID = /^(batch|pengajuan|order|klaim|penarikan|tier|endorsemen|mitra)-[a-z0-9][a-z0-9-]{0,63}$/;
/** Alamat berkas dari URL; bentuk yang tidak dikenal ditolak. */
export function bacaIdBerkas(raw: string | null | undefined): string | null {
  const v = String(raw ?? '').trim().toLowerCase();
  return POLA_ID.test(v) ? v : null;
}
export const idBerkas = (jenis: JenisBerkas, id: string) => `${jenis}-${String(id).toLowerCase()}`;

/** Sisa hari berlaku penawaran; negatif berarti sudah lewat. Null = tanpa batas. */
export function sisaHari(validUntil: string | null | undefined, now = Date.now()): number | null {
  const t = waktu(validUntil);
  return t ? Math.ceil((t - now) / HARI) : null;
}
export const penawaranBisaDiterima = (q: Pick<SpB2BQuote, 'status' | 'valid_until'>, now = Date.now()): boolean => {
  const sisa = sisaHari(q.valid_until, now);
  return q.status === 'PENDING' && (sisa === null || sisa >= 0);
};

// ── Portal B2B ─────────────────────────────────────────────────────────────

export interface DokumenBerkas {
  id: string;
  submission_id: string;
  doc_type: string;
  file_name: string;
  file_path?: string;
  file_size?: number | null;
  mime_type?: string | null;
  uploaded_at: string;
}

/** Permintaan dokumen dari asuransi yang belum dijawab klien. */
export interface PermintaanInfo {
  asuransi: string;
  catatan: string;
  pada: string;
}

/**
 * Permintaan informasi yang masih terbuka untuk satu pengajuan.
 *
 * Klien tidak punya akses ke baris penugasan asuransi, tetapi server mengirim
 * notifikasi B2B_UPDATE berisi submission_id, assignment_id dan keputusannya.
 * Keputusan terakhir per asuransi yang berlaku; dokumen yang diunggah sesudah
 * permintaan dianggap menjawabnya.
 */
export function permintaanTerbuka(
  submissionId: string,
  notifikasi: Array<Pick<SpNotification, 'type' | 'body' | 'metadata' | 'created_at'>>,
  dokumen: DokumenBerkas[],
): { terbuka: PermintaanInfo[]; semuaMenolak: boolean } {
  const terakhir = new Map<string, { decision: string; pada: string; body: string }>();
  for (const n of notifikasi) {
    if (String(n.type) !== 'B2B_UPDATE' || String(n.metadata?.submission_id ?? '') !== submissionId) continue;
    const kunci = String(n.metadata?.assignment_id ?? n.metadata?.insurer_id ?? '-');
    const pada = n.created_at ?? '';
    const lama = terakhir.get(kunci);
    if (!lama || waktu(pada) > waktu(lama.pada)) {
      terakhir.set(kunci, { decision: String(n.metadata?.decision ?? ''), pada, body: n.body ?? '' });
    }
  }
  const dokTerbaru = Math.max(0, ...dokumen.filter((d) => d.submission_id === submissionId).map((d) => waktu(d.uploaded_at)));
  const semua = [...terakhir.values()];
  const terbuka = semua
    .filter((k) => k.decision === 'REQUEST_INFO' && waktu(k.pada) > dokTerbaru)
    .map((k) => {
      const i = k.body.indexOf(': ');
      return i > 0 && i < 80
        ? { asuransi: k.body.slice(0, i), catatan: k.body.slice(i + 2), pada: k.pada }
        : { asuransi: '', catatan: k.body, pada: k.pada };
    })
    .sort((a, b) => waktu(b.pada) - waktu(a.pada));
  return { terbuka, semuaMenolak: semua.length > 0 && semua.every((k) => /^DECLINE/.test(k.decision)) };
}

export function berkasBatch(b: SpB2BBatch, sisi: SisiMeja, lang: LangBerkas = 'ID'): Berkas<SpB2BBatch> {
  const t = pilih(lang);
  const asuransi = b.insurer_name?.trim() || '';
  const n = Number(b.item_count) || 0;
  const dasar = {
    id: idBerkas('batch', b.id), jenis: 'batch' as const, nomor: b.batch_number,
    judul: n > 1 ? t(`Armada ${n} unit`, `Fleet of ${n} units`) : t('Order 1 unit', '1-unit order'),
    ket: low(b.company_name) && sisi === 'pantau' ? `${b.company_name} · ${b.batch_number}` : b.batch_number,
    ikon: (n > 1 ? 'box' : 'car') as Berkas['ikon'],
    nilai: angka(b.total_amount), unit: n,
    tahapan: [t('Diajukan', 'Submitted'), t('Tagihan', 'Invoice'), t('Dibayar', 'Paid'), t('Polis terbit', 'Policy issued')],
    batal: false, baru: null,
    cari: low(b.batch_number, b.company_name, b.master_policy_number, asuransi, 'armada batch order unit fleet'),
    sumber: b,
  };
  switch (b.status) {
    case 'INVOICED':
      return { ...dasar, tahap: 1, giliran: 'b2b', perlu: 'bayar', status: t('Bayar tagihan', 'Pay invoice'), sejak: b.updated_at };
    case 'PAID':
      return asuransi || b.insurer_id
        ? { ...dasar, tahap: 2, giliran: 'ins', perlu: null, status: t(`${asuransi || 'Asuransi'} menerbitkan polis`, `${asuransi || 'Insurer'} issuing policy`), sejak: b.updated_at }
        : { ...dasar, tahap: 2, giliran: 'sp', perlu: null, status: t('SurePath menugaskan asuransi', 'SurePath assigning insurer'), sejak: b.updated_at };
    case 'ISSUED':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: t('Polis terbit', 'Policy issued'), sejak: b.issued_at ?? b.updated_at };
    case 'CANCELLED':
      return { ...dasar, tahap: 0, giliran: null, perlu: null, status: t('Dibatalkan', 'Cancelled'), batal: true, sejak: b.updated_at };
    default:
      return { ...dasar, tahap: 0, giliran: 'b2b', perlu: 'tagihan', status: t('Buat tagihan', 'Create invoice'), sejak: b.created_at };
  }
}

const PRODUK: Record<string, { ikon: Berkas['ikon']; id: string; en: string }> = {
  FLEET_MV: { ikon: 'car', id: 'Penawaran armada', en: 'Fleet quote' },
  BONDING: { ikon: 'bank', id: 'Jaminan proyek', en: 'Project bond' },
  GROUP_HEALTH: { ikon: 'health', id: 'Kesehatan karyawan', en: 'Employee health' },
};

/** Nama produk pengajuan korporat dalam bahasa sehari-hari. */
export const namaProdukB2B = (produk: string, lang: LangBerkas = 'ID') => { const p = PRODUK[produk]; return pilih(lang)(p?.id ?? 'Pengajuan', p?.en ?? 'Request'); };

function judulPengajuan(produk: string, data: Record<string, unknown> | null | undefined, lang: LangBerkas): { judul: string; unit: number | null; ikon: Berkas['ikon'] } {
  const t = pilih(lang);
  const p = PRODUK[produk] ?? { ikon: 'document' as const, id: 'Pengajuan', en: 'Request' };
  const unit = angka(data?.num_vehicles);
  const orang = angka(data?.num_employees);
  const proyek = String(data?.project_name ?? '').trim();
  const nama = t(p.id, p.en);
  const judul = produk === 'FLEET_MV' && unit ? `${nama} ${t(`${unit} unit`, `(${unit} units)`)}`
    : produk === 'GROUP_HEALTH' && orang ? t(`Kesehatan ${orang} karyawan`, `Health cover, ${orang} employees`)
      : produk === 'BONDING' && proyek ? `${nama}: ${proyek}` : nama;
  return { judul, unit: produk === 'FLEET_MV' ? unit : null, ikon: p.ikon };
}

const tanggal = (iso: string | null | undefined, lang: LangBerkas) => {
  const w = waktu(iso);
  return w ? new Date(w).toLocaleDateString(lang === 'EN' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};

export interface SumberPengajuan {
  pengajuan: SpB2BSubmission;
  penawaran: SpB2BQuote[];
  dokumen: DokumenBerkas[];
  permintaan: PermintaanInfo[];
}

export function berkasPengajuan(
  s: SpB2BSubmission,
  ctx: { quotes: SpB2BQuote[]; dokumen: DokumenBerkas[]; notifikasi: SpNotification[] },
  sisi: SisiMeja,
  lang: LangBerkas = 'ID',
  now = Date.now(),
): Berkas<SumberPengajuan> {
  const t = pilih(lang);
  const penawaran = ctx.quotes.filter((q) => q.submission_id === s.id).sort((a, b) => waktu(b.created_at) - waktu(a.created_at));
  const dokumen = ctx.dokumen.filter((d) => d.submission_id === s.id).sort((a, b) => waktu(b.uploaded_at) - waktu(a.uploaded_at));
  const { terbuka, semuaMenolak } = permintaanTerbuka(s.id, ctx.notifikasi, dokumen);
  const { judul, unit, ikon } = judulPengajuan(s.product_type, s.submission_data, lang);
  const aktif = penawaran.filter((q) => penawaranBisaDiterima(q, now));
  const diterima = penawaran.find((q) => q.status === 'ACCEPTED');
  // Beberapa pilihan: angkanya premi termurah, sama dengan "mulai" di menu Penawaran.
  const termurah = [...aktif].sort((a, b) => (a.premium_amount ?? Infinity) - (b.premium_amount ?? Infinity))[0];
  const tgl = tanggal(s.created_at, lang);
  const dasar = {
    id: idBerkas('pengajuan', s.id), jenis: 'pengajuan' as const, nomor: tgl,
    judul, ket: sisi === 'pantau' ? `${s.company_name} · ${tgl}` : t(`Diajukan ${tgl}`, `Submitted ${tgl}`),
    ikon, unit, batal: false, baru: null,
    nilai: angka((diterima ?? termurah ?? penawaran[0])?.premium_amount),
    tahapan: [t('Diajukan', 'Submitted'), t('Ditinjau', 'Under review'), t('Penawaran', 'Quote'), t('Diterima', 'Accepted'), t('Polis', 'Policy')],
    cari: low(judul, s.company_name, tgl, s.pic_name, ...penawaran.map((q) => q.insurer_name), 'pengajuan penawaran request quote',
      String(s.submission_data?.project_name ?? ''), String(s.submission_data?.locations ?? '')),
    sumber: { pengajuan: s, penawaran, dokumen, permintaan: terbuka },
  };
  if (s.status === 'ACCEPTED' || diterima) {
    // Setelah diterima, SurePath yang melanjutkan ke penerbitan. Belum ada
    // status terbit untuk pengajuan, jadi berkasnya tidak ditampilkan sebagai polis.
    return { ...dasar, tahap: 3, giliran: 'sp', perlu: null, status: t('SurePath menyiapkan penerbitan', 'SurePath preparing issuance'), sejak: diterima?.updated_at ?? s.updated_at };
  }
  if (s.status === 'REJECTED') {
    return { ...dasar, tahap: 2, giliran: null, perlu: null, status: t('Tidak dilanjutkan', 'Not continued'), batal: true, sejak: s.updated_at };
  }
  if (aktif.length) {
    return {
      ...dasar, tahap: 2, giliran: 'b2b', perlu: 'tawaran',
      status: aktif.length > 1 ? t(`Pilih dari ${aktif.length} penawaran`, `Choose from ${aktif.length} quotes`) : t('Putuskan penawaran', 'Decide on quote'),
      sejak: aktif[aktif.length - 1].created_at,
    };
  }
  if (terbuka.length) {
    return { ...dasar, tahap: 1, giliran: 'b2b', perlu: 'jawab', status: t('Kirim dokumen', 'Send documents'), sejak: terbuka[0].pada };
  }
  if (penawaran.some((q) => q.status === 'PENDING')) {
    return { ...dasar, tahap: 2, giliran: 'b2b', perlu: 'ajukan-ulang', status: t('Penawaran kedaluwarsa', 'Quote expired'), sejak: penawaran[0].valid_until ?? penawaran[0].updated_at };
  }
  if (s.status === 'SUBMITTED') {
    return { ...dasar, tahap: 0, giliran: 'sp', perlu: null, status: t('SurePath menugaskan asuransi', 'SurePath assigning insurer'), sejak: s.created_at };
  }
  if (semuaMenolak || penawaran.length > 0) {
    return { ...dasar, tahap: 1, giliran: 'sp', perlu: null, status: t('SurePath mencari pilihan lain', 'SurePath finding other options'), sejak: s.updated_at };
  }
  const dijawab = dokumen[0] && waktu(dokumen[0].uploaded_at) > waktu(s.updated_at) ? dokumen[0].uploaded_at : null;
  return { ...dasar, tahap: 1, giliran: 'ins', perlu: null, status: t('Asuransi meninjau', 'Insurer reviewing'), sejak: dijawab ?? s.updated_at };
}

/** Jenis klaim dalam bahasa sehari-hari; kode lama yang tidak dikenal dirapikan saja. */
export function namaJenisKlaim(kode: string | null | undefined, lang: LangBerkas = 'ID'): string {
  const j = B2B_CLAIM_TYPES.find((x) => x.code === String(kode ?? '').toUpperCase());
  return j ? (lang === 'EN' ? j.en : j.id) : kalimat(kode) || pilih(lang)('Klaim', 'Claim');
}

/** v2.90.0 — klaim satu unit armada, dilihat dari Portal B2B. */
export function berkasKlaimB2B(c: B2BClaimView, sisi: SisiMeja, lang: LangBerkas = 'ID'): Berkas<B2BClaimView> {
  const t = pilih(lang);
  const jenis = namaJenisKlaim(c.claim_type, lang);
  const unit = c.unit?.pelat || c.unit?.kendaraan || c.unit?.nama || '';
  const nomor = c.claim_number ?? c.id.slice(0, 8);
  const pemeriksa: PihakBerkas = c.di_asuransi ? 'ins' : 'sp';
  const dibuat = c.created_at ?? c.updated_at ?? '';
  const diubah = c.updated_at ?? dibuat;
  const dasar = {
    id: idBerkas('klaim', c.id), jenis: 'klaim' as const, nomor,
    judul: unit ? `${jenis}, ${unit}` : jenis,
    ket: [sisi === 'pantau' ? c.company_name : c.unit?.pelat ? c.unit.kendaraan : '', nomor].filter(Boolean).join(' · '),
    ikon: 'claims' as const, nilai: angka(c.amount_approved ?? c.amount_estimated), unit: null, batal: false, baru: null,
    tahapan: [t('Dilaporkan', 'Reported'), t('Diperiksa', 'Under review'), t('Disetujui', 'Approved'), t('Dibayar', 'Paid')],
    cari: low(nomor, jenis, c.claim_type, unit, c.unit?.kendaraan, c.unit?.nama, c.batch_number, c.policy_number, c.company_name, c.insurer_name, c.location, 'klaim claim'),
    sumber: c,
  };
  const diperiksa = c.di_asuransi ? t('Asuransi memeriksa', 'Insurer reviewing') : t('SurePath memeriksa', 'SurePath reviewing');
  switch (c.status) {
    case 'APPROVED':
      return { ...dasar, tahap: 2, giliran: 'sp', perlu: null, status: t('Menunggu dibayar', 'Awaiting payment'), sejak: diubah };
    case 'PAID':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: t('Sudah dibayar', 'Paid'), sejak: diubah };
    case 'REJECTED':
      return { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: t('Tidak disetujui', 'Not approved'), sejak: diubah };
    case 'UNDER_REVIEW':
    case 'SUBMITTED':
      if (c.adjuster_notes) return { ...dasar, tahap: 1, giliran: 'b2b', perlu: 'jawab-klaim', status: t('Jawab permintaan', 'Answer request'), sejak: diubah };
      return c.status === 'SUBMITTED'
        ? { ...dasar, tahap: 0, giliran: pemeriksa, perlu: null, status: diperiksa, sejak: dibuat }
        : { ...dasar, tahap: 1, giliran: pemeriksa, perlu: null, status: diperiksa, sejak: jawabanTerakhir(c.chronology) ?? diubah };
    default:
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: t('Selesai', 'Closed'), sejak: diubah };
  }
}

export function susunBerkasB2B(
  data: { batches: SpB2BBatch[]; submissions: SpB2BSubmission[]; quotes: SpB2BQuote[]; dokumen: DokumenBerkas[]; notifikasi: SpNotification[]; klaim?: B2BClaimView[] },
  sisi: SisiMeja,
  lang: LangBerkas = 'ID',
  now = Date.now(),
): Array<Berkas<SpB2BBatch> | Berkas<SumberPengajuan> | Berkas<B2BClaimView>> {
  return [
    ...data.batches.filter((b) => b.status !== 'DRAFT').map((b) => berkasBatch(b, sisi, lang)),
    ...data.submissions.map((s) => berkasPengajuan(s, { quotes: data.quotes, dokumen: data.dokumen, notifikasi: data.notifikasi }, sisi, lang, now)),
    ...(data.klaim ?? []).map((c) => berkasKlaimB2B(c, sisi, lang)),
  ];
}

/** Berkas yang dimaksud sebuah notifikasi; null bila isinya tidak menyebut berkas. */
export function berkasDariNotifikasi(n: Pick<SpNotification, 'metadata'>): string | null {
  const m = (n.metadata ?? {}) as Record<string, unknown>;
  if (m.claim_id) return bacaIdBerkas(idBerkas('klaim', String(m.claim_id)));
  if (m.batch_id) return bacaIdBerkas(idBerkas('batch', String(m.batch_id)));
  if (m.submission_id) return bacaIdBerkas(idBerkas('pengajuan', String(m.submission_id)));
  return null;
}

// ── Portal Asuransi ────────────────────────────────────────────────────────

const teksKendaraan = (vd: Record<string, any> | null | undefined): { nama: string; pelat: string } => ({
  nama: [vd?.make ?? vd?.brand, vd?.model, vd?.year].filter(Boolean).join(' '),
  pelat: String(vd?.plate_number ?? vd?.plate ?? `${vd?.plateCode ?? ''} ${vd?.plateNum ?? ''} ${vd?.plateSuffix ?? ''}`).trim(),
});

export function berkasOrder(o: InsurerOrder): Berkas<InsurerOrder> {
  const { nama, pelat } = teksKendaraan(o.vehicle_details);
  const tahap = insurerStage(o);
  const pengirim: PihakBerkas = orderSourceOf(o) === 'MITRA' ? 'mitra' : 'nasabah';
  const dasar = {
    id: idBerkas('order', o.id), jenis: 'order' as const, nomor: o.order_number ?? o.id.slice(0, 8),
    judul: nama || o.product_name || 'Order polis',
    ket: [o.client_name, pelat].filter(Boolean).join(' · ') || (o.order_number ?? ''),
    ikon: (nama || pelat ? 'car' : 'policy') as Berkas['ikon'],
    nilai: angka(o.total_premium), unit: null,
    tahapan: ['Diajukan', 'Keputusan', 'E-polis', 'Terbit'],
    batal: false, baru: null,
    cari: low(o.order_number, o.client_name, o.product_name, o.policy_number, nama, pelat, agentCodeSearchText(o), 'order polis'),
    sumber: o,
  };
  switch (tahap) {
    case 'ISSUED':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: 'Polis terbit', sejak: o.issued_at ?? o.insurer_decision_at ?? o.created_at };
    case 'EPOLICY':
      return { ...dasar, tahap: 2, giliran: 'ins', perlu: 'polis', status: 'Unggah e-polis', sejak: o.insurer_decision_at ?? o.created_at };
    case 'CLOSED':
      return { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: o.status === 'CANCELLED' ? 'Dibatalkan' : 'Ditolak', sejak: o.insurer_decision_at ?? o.created_at };
    case 'INFO':
      return { ...dasar, tahap: 1, giliran: pengirim, perlu: null, status: `Menunggu ${pengirim}`, sejak: o.insurer_decision_at ?? o.created_at };
    default: {
      // Kembali setelah diperbaiki: lama menunggu dihitung dari kiriman ulangnya.
      const ulang = isResubmitted(o) ? lastRevision(o.vehicle_details) : null;
      return ulang
        ? { ...dasar, tahap: 1, giliran: 'ins', perlu: 'putus', status: 'Putuskan ulang', baru: 'Sudah diperbaiki', sejak: ulang.at }
        : { ...dasar, tahap: 1, giliran: 'ins', perlu: 'putus', status: 'Putuskan', sejak: o.created_at };
    }
  }
}

/**
 * Batas waktu dokumen order yang disebut baru: keputusan yang dijawab oleh
 * perbaikan terakhir, atau permintaan yang masih terbuka. Null = tidak ada yang
 * ditandai, mis. order pertama kali masuk atau sudah diputuskan.
 */
export function batasDokumenBaru(o: InsurerOrder): string | null {
  if (isResubmitted(o)) return lastRevision(o.vehicle_details)?.decided_at ?? null;
  return insurerStage(o) === 'INFO' ? o.insurer_decision_at ?? null : null;
}
export const dokumenBaru = (dibuat: string | null | undefined, batas: string | null): boolean =>
  waktu(batas) > 0 && waktu(dibuat) > waktu(batas);

export function berkasTugas(a: InsurerB2BSubmissionAssignment): Berkas<InsurerB2BSubmissionAssignment> {
  const s = a.submission;
  const { judul, unit, ikon } = judulPengajuan(s.product_type, s.submission_data, 'ID');
  const dok = s.documents ?? [];
  const jawaban = dok.filter((d) => waktu(d.uploaded_at) > waktu(a.updated_at));
  const dasar = {
    id: idBerkas('pengajuan', a.id), jenis: 'pengajuan' as const, nomor: tanggal(s.created_at, 'ID'),
    judul, ket: s.company_name, ikon, nilai: null, unit,
    tahapan: ['Ditugaskan', 'Penawaran', 'Keputusan klien'],
    batal: false, baru: null as string | null,
    cari: low(judul, s.company_name, s.pic_name, String(s.submission_data?.project_name ?? ''), 'pengajuan korporat b2b penawaran'),
    sumber: a,
  };
  if (a.status === 'DECLINED') {
    return { ...dasar, tahap: 0, giliran: null, perlu: null, batal: true, status: 'Anda menolak', sejak: a.updated_at };
  }
  if (a.status === 'QUOTED' && a.quote) {
    // v2.89.0: server mengirim hasil penawaran asuransi ini sendiri.
    const q = a.quote;
    const isi = { ...dasar, nilai: q.premium_amount === null ? null : angka(q.premium_amount) };
    if (q.status === 'ACCEPTED') return { ...isi, tahap: 3, giliran: null, perlu: null, status: 'Penawaran Anda diterima', sejak: q.updated_at ?? s.updated_at };
    if (q.status === 'REJECTED') return { ...isi, tahap: 2, giliran: null, perlu: null, batal: true, status: 'Tidak dipilih', sejak: q.updated_at ?? s.updated_at };
    if (s.status === 'ACCEPTED') return { ...isi, tahap: 2, giliran: null, perlu: null, batal: true, status: 'Tidak dipilih', sejak: s.updated_at };
    return { ...isi, tahap: 2, giliran: 'b2b', perlu: null, status: 'Menunggu klien', sejak: a.quoted_at ?? a.updated_at };
  }
  if (a.status === 'QUOTED') {
    // Asuransi tidak diberi tahu penawaran siapa yang dipilih bila lebih dari
    // satu asuransi menawar, jadi kalimatnya tidak mengaku "penawaran Anda diterima".
    if (s.status === 'ACCEPTED') return { ...dasar, tahap: 3, giliran: null, perlu: null, status: 'Klien sudah memilih', sejak: s.updated_at };
    if (s.status === 'REJECTED') return { ...dasar, tahap: 2, giliran: null, perlu: null, batal: true, status: 'Klien tidak melanjutkan', sejak: s.updated_at };
    return { ...dasar, tahap: 2, giliran: 'b2b', perlu: null, status: 'Menunggu klien', sejak: a.quoted_at ?? a.updated_at };
  }
  if (a.status === 'REQUEST_INFO') {
    return jawaban.length
      ? {
        ...dasar, tahap: 0, giliran: 'ins', perlu: 'tawar', status: 'Jawaban baru', baru: `${jawaban.length} dokumen baru dari klien`,
        sejak: jawaban.map((d) => d.uploaded_at).sort().at(-1)!,
      }
      : { ...dasar, tahap: 0, giliran: 'b2b', perlu: null, status: 'Menunggu klien', sejak: a.updated_at };
  }
  return { ...dasar, tahap: 0, giliran: 'ins', perlu: 'tawar', status: 'Buat penawaran', sejak: a.created_at };
}

export function berkasBatchAsuransi(b: InsurerBulkBatch): Berkas<InsurerBulkBatch> {
  const n = Number(b.item_count) || 0;
  const terbit = b.status === 'ISSUED';
  return {
    id: idBerkas('batch', b.id), jenis: 'batch', nomor: b.batch_number,
    judul: n > 1 ? `Armada ${n} unit` : 'Order 1 unit', ket: b.company_name, ikon: n > 1 ? 'box' : 'car',
    nilai: angka(b.total_amount), unit: n,
    tahapan: ['Diajukan', 'Dibayar', 'Polis terbit'],
    tahap: terbit ? 3 : 1, giliran: terbit ? null : 'ins', perlu: terbit ? null : 'polis-induk',
    status: terbit ? 'Polis terbit' : 'Terbitkan polis induk', batal: false, baru: null,
    sejak: b.updated_at ?? b.created_at,
    cari: low(b.batch_number, b.company_name, b.master_policy_number, 'batch armada b2b polis induk'),
    sumber: b,
  };
}

export function berkasKlaim(c: InsurerClaim): Berkas<InsurerClaim> {
  // v2.90.0: klaim armada datang dari klien B2B, jadi yang ditunggu "klien".
  const armada = c.fleet ?? null;
  const pelapor: PihakBerkas = armada ? 'b2b' : 'nasabah';
  const dijawab = jawabanTerakhir(c.chronology);
  const dasar = {
    id: idBerkas('klaim', c.id), jenis: 'klaim' as const, nomor: c.claim_number ?? c.id.slice(0, 8),
    judul: armada
      ? [namaJenisKlaim(c.claim_type), armada.plate_no ?? armada.vehicle].filter(Boolean).join(', ')
      : kalimat(c.claim_type) || c.policy?.product_name || 'Klaim',
    ket: [armada?.company_name ?? c.client_name, c.policy?.policy_number].filter(Boolean).join(' · '), ikon: 'claims' as const,
    nilai: angka(c.amount_approved ?? c.amount_estimated), unit: null,
    tahapan: ['Dilaporkan', 'Diperiksa', 'Disetujui', 'Dibayar'],
    batal: false, baru: null as string | null,
    cari: low(c.claim_number, c.client_name, armada?.company_name, armada?.plate_no, armada?.vehicle, armada?.batch_number, c.claim_type, c.policy?.policy_number, c.policy?.order_number, c.location, agentCodeSearchText(c), 'klaim'),
    sumber: c,
  };
  const dibuat = c.created_at ?? c.updated_at ?? '';
  const diubah = c.updated_at ?? dibuat;
  switch (c.status) {
    case 'APPROVED':
      return { ...dasar, tahap: 2, giliran: 'sp', perlu: null, status: 'SurePath membayar', sejak: diubah };
    case 'PAID':
      return { ...dasar, tahap: 4, giliran: null, perlu: null, status: 'Dibayar', sejak: diubah };
    case 'REJECTED':
      return { ...dasar, tahap: 1, giliran: null, perlu: null, batal: true, status: 'Ditolak', sejak: diubah };
    case 'UNDER_REVIEW':
      // Catatan pada klaim yang ditinjau = permintaan dokumen yang sudah dikirim.
      return (c.adjuster_notes ?? '').trim()
        ? { ...dasar, tahap: 1, giliran: pelapor, perlu: null, status: `Menunggu ${armada ? 'klien' : 'nasabah'}`, sejak: diubah }
        : dijawab
          ? { ...dasar, tahap: 1, giliran: 'ins', perlu: 'klaim', status: 'Putuskan klaim', baru: 'Jawaban baru', sejak: dijawab }
          : { ...dasar, tahap: 1, giliran: 'ins', perlu: 'klaim', status: 'Putuskan klaim', sejak: dibuat };
    default:
      return { ...dasar, tahap: 0, giliran: 'ins', perlu: 'klaim', status: 'Periksa klaim', sejak: dibuat };
  }
}

export type BerkasAsuransi =
  | Berkas<InsurerOrder> | Berkas<InsurerB2BSubmissionAssignment> | Berkas<InsurerBulkBatch> | Berkas<InsurerClaim>;

export function susunBerkasAsuransi(data: {
  orders: InsurerOrder[];
  tugas: InsurerB2BSubmissionAssignment[];
  batches: InsurerBulkBatch[];
  klaim: InsurerClaim[];
}): BerkasAsuransi[] {
  return [
    ...data.orders.map(berkasOrder),
    ...data.tugas.filter((a) => a.submission).map(berkasTugas),
    ...data.batches.map(berkasBatchAsuransi),
    ...data.klaim.map(berkasKlaim),
  ];
}

/** Asuransi masih boleh memutuskan selagi menunggu jawaban (server mengizinkannya). */
export function bolehPutusLebihAwal(b: Berkas): PerluBerkas | null {
  if (b.batal || b.giliran === 'ins' || b.giliran === null) return null;
  if (b.jenis === 'order' && (b.giliran === 'mitra' || b.giliran === 'nasabah')) return 'putus';
  if (b.jenis === 'pengajuan' && (b.sumber as InsurerB2BSubmissionAssignment)?.status === 'REQUEST_INFO') return 'tawar';
  if (b.jenis === 'klaim' && (b.giliran === 'nasabah' || (b.giliran === 'b2b' && !!(b.sumber as InsurerClaim).fleet))) return 'klaim';
  return null;
}
