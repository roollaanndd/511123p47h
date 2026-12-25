// b2bClaim.ts — aturan klaim unit armada B2B (v2.90.0).
//
// Klien korporat melaporkan klaim untuk satu unit di dalam order yang polisnya
// sudah terbit. Klaimnya masuk ke tabel yang sama dengan klaim nasabah, jadi
// Portal Asuransi dan CMS membacanya tanpa jalur baru. Yang TIDAK pernah
// dikirim ke klien: analisis foto internal (ai_*), catatan internal SurePath
// (admin_notes), id akun, dan alamat mentah foto.
//
// Permintaan dokumen dari asuransi dan jawaban klien dicatat berurutan di
// kronologi klaim, dengan baris penanda yang bisa dibaca orang maupun layar.
// Dengan begitu semua pihak membaca percakapan yang sama.
//
// Modul ini murni (tanpa Deno/Supabase): dipakai data-gateway dan web, dan
// diuji di vitest (services/__tests__/b2bClaim.test.ts).
import { claimPhotoPath, claimPhotoUrls } from './insurerClaimView.ts';

export const B2B_CLAIM_TYPES = [
  { code: 'TABRAKAN', id: 'Tabrakan', en: 'Collision' },
  { code: 'PENCURIAN', id: 'Pencurian', en: 'Theft' },
  { code: 'BENCANA', id: 'Banjir atau bencana', en: 'Flood or disaster' },
  { code: 'KERUSAKAN_LAIN', id: 'Kerusakan lain', en: 'Other damage' },
] as const;
export type B2BClaimType = typeof B2B_CLAIM_TYPES[number]['code'];

export const BATAS_KLAIM_B2B = {
  ceritaMin: 30, ceritaMaks: 2000,
  lokasiMin: 3, lokasiMaks: 300,
  /** Foto saat melapor. */
  fotoMaks: 5,
  /** Semua foto di satu klaim, termasuk jawaban atas permintaan asuransi. */
  fotoTotal: 12,
  nilaiMaks: 10_000_000_000,
  jawabMin: 5, jawabMaks: 1000,
  /** Panjang seluruh kronologi beserta tanya jawabnya. */
  kronologiTotal: 12_000,
} as const;

/** Kendaraan yang dicuri tidak ada untuk difoto; jenis lain wajib berfoto. */
export const fotoWajib = (jenis: string): boolean => jenis !== 'PENCURIAN';

const HARI_ISO = /^\d{4}-\d{2}-\d{2}$/;
const hariValid = (v: string): boolean => {
  if (!HARI_ISO.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const teks = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strAtau = (v: unknown): string | null => teks(v) || null;
const angka = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export interface IsianKlaim {
  jenis: string;
  tanggal: string;
  /** "HH:MM", boleh kosong. */
  jam?: string;
  lokasi: string;
  cerita: string;
  perkiraan: number | null;
}
export interface MasaUnit { mulai: string | null; akhir: string | null }
export type GalatKlaim = Partial<Record<'jenis' | 'tanggal' | 'jam' | 'lokasi' | 'cerita' | 'perkiraan' | 'foto', { id: string; en: string }>>;

/** Pemeriksaan isian yang sama untuk formulir dan server. `hariIni` = yyyy-mm-dd. */
export function periksaKejadian(isian: IsianKlaim, masa: MasaUnit | null, hariIni: string): GalatKlaim {
  const g: GalatKlaim = {};
  const B = BATAS_KLAIM_B2B;
  if (!B2B_CLAIM_TYPES.some((t) => t.code === isian.jenis)) g.jenis = { id: 'Pilih jenis kejadiannya.', en: 'Choose what happened.' };
  if (!isian.tanggal) g.tanggal = { id: 'Isi tanggal kejadian.', en: 'Enter the date it happened.' };
  else if (!hariValid(isian.tanggal)) g.tanggal = { id: 'Tanggalnya tidak dikenal.', en: 'That date is not valid.' };
  else if (isian.tanggal > hariIni) g.tanggal = { id: 'Tanggal kejadian tidak boleh setelah hari ini.', en: 'The date cannot be in the future.' };
  else if (masa?.mulai && isian.tanggal < masa.mulai.slice(0, 10)) g.tanggal = { id: 'Kejadiannya sebelum polis unit ini mulai berlaku.', en: 'This happened before the unit was covered.' };
  else if (masa?.akhir && isian.tanggal > masa.akhir.slice(0, 10)) g.tanggal = { id: 'Kejadiannya setelah polis unit ini berakhir.', en: 'This happened after the cover ended.' };
  if (teks(isian.jam) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(teks(isian.jam))) g.jam = { id: 'Jamnya tidak dikenal.', en: 'That time is not valid.' };
  const lokasi = teks(isian.lokasi).length;
  if (lokasi < B.lokasiMin) g.lokasi = { id: 'Isi lokasi kejadian.', en: 'Enter where it happened.' };
  else if (lokasi > B.lokasiMaks) g.lokasi = { id: `Lokasi paling panjang ${B.lokasiMaks} huruf.`, en: `Keep the location under ${B.lokasiMaks} characters.` };
  const cerita = teks(isian.cerita).length;
  if (cerita < B.ceritaMin) g.cerita = { id: `Ceritakan kejadiannya, paling sedikit ${B.ceritaMin} huruf.`, en: `Describe what happened in at least ${B.ceritaMin} characters.` };
  else if (cerita > B.ceritaMaks) g.cerita = { id: `Cerita paling panjang ${B.ceritaMaks} huruf.`, en: `Keep the description under ${B.ceritaMaks} characters.` };
  if (isian.perkiraan !== null && (!Number.isFinite(isian.perkiraan) || isian.perkiraan < 0 || isian.perkiraan > B.nilaiMaks)) {
    g.perkiraan = { id: 'Perkiraan kerugiannya tidak dikenal.', en: 'The estimated loss is not valid.' };
  }
  return g;
}

/**
 * Path foto di bucket claim-photos yang benar-benar milik akun ini. Alamat yang
 * menunjuk host, bucket, atau folder akun lain ditolak, bukan dilewati diam-diam.
 */
export function fotoMilikPemohon(urls: unknown, storageHost: string, pemilik: readonly string[], maks: number): { ok: true; paths: string[] } | { ok: false } {
  if (urls === undefined || urls === null) return { ok: true, paths: [] };
  if (!Array.isArray(urls) || urls.length > maks) return { ok: false };
  const paths: string[] = [];
  for (const u of urls) {
    const p = typeof u === 'string' && u.length <= 2048 ? claimPhotoPath(u, storageHost) : null;
    if (!p || !pemilik.includes(p.split('/')[0])) return { ok: false };
    if (!paths.includes(p)) paths.push(p);
  }
  return { ok: true, paths };
}

// ── Kronologi dan tanya jawab ───────────────────────────────────────────────

const PENANDA = /^\[(Permintaan asuransi|Permintaan SurePath|Jawaban klien), (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) WIB\]$/;
/** Teks ketikan orang tidak boleh meniru baris penanda. */
const amankan = (v: string): string => v.replace(/\r\n?/g, '\n').replace(/^([ \t]*)\[(?=(?:Permintaan|Jawaban)\b)/gmi, '$1(').trim();

const wib = (iso: string): string => {
  const t = Date.parse(iso);
  const d = new Date((Number.isFinite(t) ? t : Date.now()) + 7 * 3_600_000).toISOString();
  return `${d.slice(0, 10)} ${d.slice(11, 16)}`;
};

export function susunKronologi(cerita: string, jam?: string): string {
  const isi = amankan(cerita);
  return teks(jam) ? `Jam kejadian sekitar ${teks(jam)} (waktu setempat).\n${isi}` : isi;
}

export function tambahJawaban(
  kronologi: string | null | undefined,
  tanya: { teks: string; pada: string; asuransi: boolean },
  jawab: { teks: string; foto: number; pada: string },
): string {
  const foto = jawab.foto > 0 ? `${jawab.foto} foto ditambahkan.` : '';
  return [
    String(kronologi ?? '').trim(),
    `[Permintaan ${tanya.asuransi ? 'asuransi' : 'SurePath'}, ${wib(tanya.pada)} WIB]\n${amankan(tanya.teks)}`,
    `[Jawaban klien, ${wib(jawab.pada)} WIB]\n${[amankan(jawab.teks), foto].filter(Boolean).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

export interface UcapanKlaim { siapa: 'asuransi' | 'surepath' | 'klien'; pada: string; teks: string }
/** Cerita kejadian di awal, lalu permintaan dan jawaban menurut urutannya. */
export function pecahKronologi(kronologi: string | null | undefined): { cerita: string; ucapan: UcapanKlaim[] } {
  const cerita: string[] = [];
  const ucapan: Array<Omit<UcapanKlaim, 'teks'> & { baris: string[] }> = [];
  for (const baris of String(kronologi ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const m = PENANDA.exec(baris.trim());
    if (m) {
      ucapan.push({ siapa: m[1] === 'Jawaban klien' ? 'klien' : m[1] === 'Permintaan SurePath' ? 'surepath' : 'asuransi', pada: `${m[2]}T${m[3]}:00+07:00`, baris: [] });
    } else (ucapan.at(-1)?.baris ?? cerita).push(baris);
  }
  return {
    cerita: cerita.join('\n').trim(),
    ucapan: ucapan.map(({ baris, ...u }) => ({ ...u, teks: baris.join('\n').trim() })),
  };
}

/** Kapan klien terakhir menjawab; null bila belum pernah. */
export function jawabanTerakhir(kronologi: string | null | undefined): string | null {
  return pecahKronologi(kronologi).ucapan.filter((u) => u.siapa === 'klien').at(-1)?.pada ?? null;
}

/** Catatan pemeriksa yang ditujukan ke pelapor. Catatan mesin bukan permintaan. */
export function catatanPemeriksa(v: unknown): string | null {
  const s = teks(v);
  return s && !/^AI Admin\b/i.test(s) ? s : null;
}

// ── Bentuk yang dikirim ke klien ────────────────────────────────────────────

export const B2B_CLAIM_SELECT = [
  'id', 'claim_number', 'claim_type', 'status', 'client_name', 'policy_number', 'insurer_id',
  'incident_date', 'location', 'chronology', 'amount_estimated', 'amount_approved', 'adjuster_notes',
  'photo_urls', 'b2b_batch_id', 'b2b_item_id', 'created_at', 'updated_at',
].join(', ');

export const B2B_CLAIM_UNIT_SELECT =
  'id, batch_id, row_no, nasabah_name, plate_no, make, model, model_year, vehicle_class, coverage_type, coverage_start_date, coverage_end_date, policy_number';

export const B2B_CLAIM_BATCH_SELECT = 'id, batch_number, company_name, client_id, status, insurer_id, insurer_name, master_policy_number, issued_at';

/** Unit di order yang polisnya sudah terbit. */
export interface B2BClaimUnit {
  id: string;
  batch_id: string;
  batch_number: string;
  insurer_name: string | null;
  policy_number: string | null;
  row_no: number | null;
  nama: string | null;
  pelat: string | null;
  kendaraan: string;
  mulai: string | null;
  akhir: string | null;
}

export interface B2BClaimView {
  id: string;
  claim_number: string | null;
  claim_type: string | null;
  status: string;
  incident_date: string | null;
  location: string | null;
  chronology: string | null;
  amount_estimated: number | null;
  amount_approved: number | null;
  adjuster_notes: string | null;
  photo_count: number;
  created_at: string | null;
  updated_at: string | null;
  batch_id: string | null;
  batch_number: string | null;
  company_name: string | null;
  insurer_name: string | null;
  /** Klaim sudah ada di asuransi, atau masih dipegang SurePath. */
  di_asuransi: boolean;
  policy_number: string | null;
  unit: B2BClaimUnit | null;
}

type Baris = Record<string, unknown>;

export function toB2BClaimUnit(item: Baris, batch: Baris | null | undefined): B2BClaimUnit {
  return {
    id: String(item.id ?? ''),
    batch_id: String(item.batch_id ?? ''),
    batch_number: String(batch?.batch_number ?? ''),
    insurer_name: strAtau(batch?.insurer_name),
    policy_number: strAtau(item.policy_number) ?? strAtau(batch?.master_policy_number),
    row_no: angka(item.row_no),
    nama: strAtau(item.nasabah_name),
    pelat: strAtau(item.plate_no),
    kendaraan: [item.make, item.model, item.model_year].map((x) => String(x ?? '').trim()).filter(Boolean).join(' '),
    mulai: strAtau(item.coverage_start_date)?.slice(0, 10) ?? null,
    akhir: strAtau(item.coverage_end_date)?.slice(0, 10) ?? null,
  };
}

export function toB2BClaim(row: Baris, item: Baris | null | undefined, batch: Baris | null | undefined): B2BClaimView {
  const unit = item ? toB2BClaimUnit(item, batch) : null;
  return {
    id: String(row.id ?? ''),
    claim_number: strAtau(row.claim_number),
    claim_type: strAtau(row.claim_type),
    status: String(row.status ?? 'SUBMITTED'),
    incident_date: strAtau(row.incident_date),
    location: strAtau(row.location),
    chronology: strAtau(row.chronology),
    amount_estimated: angka(row.amount_estimated),
    amount_approved: angka(row.amount_approved),
    adjuster_notes: catatanPemeriksa(row.adjuster_notes),
    photo_count: claimPhotoUrls(row).length,
    created_at: strAtau(row.created_at),
    updated_at: strAtau(row.updated_at),
    batch_id: strAtau(row.b2b_batch_id),
    batch_number: strAtau(batch?.batch_number),
    company_name: strAtau(batch?.company_name),
    insurer_name: strAtau(batch?.insurer_name),
    di_asuransi: Boolean(row.insurer_id),
    policy_number: strAtau(row.policy_number) ?? unit?.policy_number ?? null,
    unit,
  };
}

/** Status yang masih menerima jawaban klien. */
export const KLAIM_TERBUKA = ['SUBMITTED', 'UNDER_REVIEW'] as const;

/**
 * Pola pencarian unit untuk PostgREST `ilike`: hanya huruf dan angka, dipisah di
 * batas huruf dan angka, jadi "b9123kxa" menemukan "B 9123 KXA".
 */
export function polaCariUnit(q: unknown): string | null {
  const potong = String(q ?? '').slice(0, 60).match(/[A-Za-z]+|\d+/g);
  return potong && potong.join('').length >= 2 ? `%${potong.join('%')}%` : null;
}
