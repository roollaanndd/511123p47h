// ─── WACRM Collection — impor data debitur dari Excel ────────────────────────
//
// Dipakai halaman /wacrm (demo untuk multifinance, mis. Mutiara Finance).
// Semua fungsi di sini murni (tanpa jaringan), supaya pemetaan kolom dan
// validasi bisa diuji dan hasilnya selalu sama untuk file yang sama.
//
// Alur:
//   1. readWorkbook()        — baca .xlsx/.xls/.csv di browser (SheetJS).
//   2. guessColumnMapping()  — cocokkan judul kolom ke skema lewat sinonim.
//   3. (opsional) AI         — kolom yang belum yakin dikirim ke AI HANYA
//                              sebagai judul + "bentuk nilai" (columnShape),
//                              tidak pernah isi data debitur. Lihat
//                              services/wacrmAiMapper.ts.
//   4. validateRows()        — kode, bukan AI, yang memutuskan baris valid:
//                              nomor HP ke +62, tanggal, nominal, duplikat,
//                              DPD dihitung dari jatuh tempo.

import * as XLSX from 'xlsx';

export type CollectionField =
  | 'contractNo'
  | 'debtorName'
  | 'phone'
  | 'dueDate'
  | 'installmentAmount'
  | 'penaltyAmount'
  | 'outstanding'
  | 'dpd'
  | 'installmentNo'
  | 'tenor'
  | 'branch'
  | 'plateNo'
  | 'vehicle'
  | 'collector';

export interface FieldSpec {
  field: CollectionField;
  label: string;
  required: boolean;
  kind: 'text' | 'phone' | 'date' | 'amount' | 'integer';
  synonyms: string[];
}

/** Skema kolom yang dibangun untuk penagihan multifinance. */
export const COLLECTION_FIELDS: FieldSpec[] = [
  { field: 'contractNo', label: 'No. Kontrak', required: true, kind: 'text',
    synonyms: ['no kontrak', 'nomor kontrak', 'kontrak', 'no perjanjian', 'nomor perjanjian', 'no pk', 'agreement no', 'agreement number', 'contract no', 'contract number', 'no akad', 'loan id', 'no aplikasi', 'account no', 'no rekening pinjaman'] },
  { field: 'debtorName', label: 'Nama Debitur', required: true, kind: 'text',
    synonyms: ['nama debitur', 'nama konsumen', 'nama nasabah', 'nama customer', 'nama pelanggan', 'debitur', 'konsumen', 'nasabah', 'customer name', 'name', 'nama'] },
  { field: 'phone', label: 'No. WhatsApp', required: true, kind: 'phone',
    synonyms: ['no hp', 'nomor hp', 'no wa', 'nomor wa', 'whatsapp', 'no whatsapp', 'hp', 'handphone', 'no telp', 'telepon', 'phone', 'mobile', 'no ponsel', 'ponsel', 'msisdn'] },
  { field: 'dueDate', label: 'Tgl Jatuh Tempo', required: true, kind: 'date',
    synonyms: ['jatuh tempo', 'tgl jatuh tempo', 'tanggal jatuh tempo', 'tgl jt', 'jt tempo', 'due date', 'due', 'tgl tagih', 'tanggal tagihan'] },
  { field: 'installmentAmount', label: 'Angsuran', required: true, kind: 'amount',
    synonyms: ['angsuran', 'nilai angsuran', 'besar angsuran', 'cicilan', 'installment', 'installment amount', 'tagihan', 'jumlah tagihan', 'amount due'] },
  { field: 'penaltyAmount', label: 'Denda', required: false, kind: 'amount',
    synonyms: ['denda', 'denda keterlambatan', 'penalty', 'late fee', 'late charge'] },
  { field: 'outstanding', label: 'Sisa Pokok / Outstanding', required: false, kind: 'amount',
    synonyms: ['outstanding', 'os', 'sisa pokok', 'sisa hutang', 'sisa pinjaman', 'outstanding principal', 'os pokok', 'saldo'] },
  { field: 'dpd', label: 'DPD / Hari Telat', required: false, kind: 'integer',
    synonyms: ['dpd', 'ovd', 'overdue', 'hari telat', 'hari keterlambatan', 'days past due', 'umur tunggakan'] },
  { field: 'installmentNo', label: 'Angsuran Ke', required: false, kind: 'integer',
    synonyms: ['angsuran ke', 'cicilan ke', 'installment no', 'periode ke', 'ke'] },
  { field: 'tenor', label: 'Tenor', required: false, kind: 'integer',
    synonyms: ['tenor', 'jangka waktu', 'lama pinjaman', 'term'] },
  { field: 'branch', label: 'Cabang', required: false, kind: 'text',
    synonyms: ['cabang', 'kantor cabang', 'branch', 'pos', 'area', 'wilayah'] },
  { field: 'plateNo', label: 'No. Polisi', required: false, kind: 'text',
    synonyms: ['no polisi', 'nopol', 'plat', 'plat nomor', 'no plat', 'plate no', 'license plate'] },
  { field: 'vehicle', label: 'Kendaraan / Objek', required: false, kind: 'text',
    synonyms: ['kendaraan', 'merk', 'merek', 'tipe kendaraan', 'objek', 'unit', 'jaminan', 'vehicle', 'merk type'] },
  { field: 'collector', label: 'Kolektor / PIC', required: false, kind: 'text',
    synonyms: ['kolektor', 'collector', 'pic', 'petugas', 'desk collector', 'dc'] },
];

export const FIELD_BY_KEY: Record<CollectionField, FieldSpec> =
  Object.fromEntries(COLLECTION_FIELDS.map((f) => [f.field, f])) as Record<CollectionField, FieldSpec>;

export type MappingSource = 'rule' | 'ai' | 'manual';

export interface ColumnMatch {
  header: string;
  confidence: number; // 0..1
  source: MappingSource;
}

export type ColumnMapping = Partial<Record<CollectionField, ColumnMatch>>;

/** "No. HP (WA)*" → "no hp wa" */
export function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scoreHeader(header: string, spec: FieldSpec): number {
  const h = normalizeHeader(header);
  if (!h) return 0;
  let best = 0;
  for (const syn of spec.synonyms) {
    if (h === syn) return 1;
    // Sinonim pendek ("hp", "os", "ke", "dc") hanya cocok sebagai kata utuh.
    const words = h.split(' ');
    if (syn.length <= 3) {
      if (words.includes(syn)) best = Math.max(best, 0.8);
      continue;
    }
    if (h.startsWith(syn) || h.endsWith(syn)) best = Math.max(best, 0.9);
    else if (h.includes(syn)) best = Math.max(best, 0.8);
  }
  return best;
}

/**
 * Cocokkan judul kolom ke skema. Satu judul hanya dipakai satu field; field
 * wajib dipilih lebih dulu supaya "Nama" tidak dicuri field opsional.
 */
export function guessColumnMapping(headers: string[]): ColumnMapping {
  const candidates: Array<{ field: CollectionField; header: string; score: number; required: boolean }> = [];
  for (const spec of COLLECTION_FIELDS) {
    for (const header of headers) {
      const score = scoreHeader(header, spec);
      if (score > 0) candidates.push({ field: spec.field, header, score, required: spec.required });
    }
  }
  candidates.sort((a, b) => b.score - a.score || Number(b.required) - Number(a.required));
  const mapping: ColumnMapping = {};
  const usedHeaders = new Set<string>();
  for (const c of candidates) {
    if (mapping[c.field] || usedHeaders.has(c.header)) continue;
    mapping[c.field] = { header: c.header, confidence: c.score, source: 'rule' };
    usedHeaders.add(c.header);
  }
  return mapping;
}

export function unmappedRequired(mapping: ColumnMapping): CollectionField[] {
  return COLLECTION_FIELDS.filter((f) => f.required && !mapping[f.field]).map((f) => f.field);
}

// ─── Bentuk nilai (untuk AI, tanpa PII) ─────────────────────────────────────

/**
 * Ringkas satu nilai menjadi bentuknya saja, misal "digits:12 prefix:08",
 * "date", "amount", "words:3", "code:AB-9". Huruf dan angka diganti pola, jadi
 * nama, nomor HP dan nomor kontrak debitur tidak ikut terkirim.
 */
export function valueShape(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'empty';
  if (value instanceof Date) return 'date';
  if (typeof value === 'number') {
    if (Number.isInteger(value) && value > 20000 && value < 80000) return 'number:excel-date-like';
    if (value >= 1000) return `number:${String(Math.round(value)).length}-digit`;
    return 'number:small';
  }
  const s = String(value).trim();
  if (/^(\+?62|0)8\d{7,12}$/.test(s.replace(/[\s.-]/g, ''))) {
    return `phone-like:${s.replace(/[\s.-]/g, '').length}-digit`;
  }
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s)) return 'date';
  if (/^(rp\.?\s*)?[\d.,]+$/i.test(s) && /\d{4,}|\d{1,3}[.,]\d{3}/.test(s)) return 'amount';
  if (/^\d+$/.test(s)) return `digits:${s.length}`;
  if (/^[a-z]{1,2}\s?\d{1,4}\s?[a-z]{0,3}$/i.test(s)) return 'plate-like';
  if (/\d/.test(s) && /[a-z]/i.test(s)) {
    return `code:${s.replace(/[a-z]/gi, 'A').replace(/\d/g, '9').slice(0, 16)}`;
  }
  const words = s.split(/\s+/).length;
  return `words:${Math.min(words, 6)}`;
}

/** Bentuk nilai terbanyak per kolom dari beberapa baris contoh. */
export function columnShapes(headers: string[], rows: Array<Record<string, unknown>>, sample = 8): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const h of headers) {
    const shapes = rows.slice(0, sample).map((r) => valueShape(r[h]));
    out[h] = Array.from(new Set(shapes)).slice(0, 3);
  }
  return out;
}

// ─── Parser nilai ───────────────────────────────────────────────────────────

/** 0812-3456-789 / 62812… / +62 812… → +62812…; null bila tidak masuk akal. */
export function normalizeIdPhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let s = String(typeof raw === 'number' ? Math.round(raw) : raw).replace(/[^\d+]/g, '');
  if (!s) return null;
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('0')) s = `62${s.slice(1)}`;
  else if (s.startsWith('8')) s = `62${s}`;
  if (!s.startsWith('628')) return null;
  const national = s.slice(2);
  if (national.length < 9 || national.length > 13) return null;
  return `+${s}`;
}

const ID_MONTHS: Record<string, number> = {
  jan: 0, januari: 0, january: 0, feb: 1, februari: 1, february: 1, mar: 2, maret: 2, march: 2,
  apr: 3, april: 3, mei: 4, may: 4, jun: 5, juni: 5, june: 5, jul: 6, juli: 6, july: 6,
  agu: 7, agt: 7, agustus: 7, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  okt: 9, oktober: 9, oct: 9, october: 9, nov: 10, november: 10, des: 11, desember: 11, dec: 11, december: 11,
};

function validDate(y: number, m: number, d: number): Date | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  if (y < 2000 || y > 2100) return null;
  return dt;
}

/** Tanggal dari Excel serial, Date, "15/01/2027", "2027-01-15", "15 Jan 2027". Hasil UTC tengah malam. */
export function parseDueDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return validDate(raw.getFullYear(), raw.getMonth(), raw.getDate());
  }
  if (typeof raw === 'number') {
    if (raw < 20000 || raw > 80000) return null;
    const parsed = XLSX.SSF.parse_date_code(raw);
    return parsed ? validDate(parsed.y, parsed.m - 1, parsed.d) : null;
  }
  const s = String(raw).trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validDate(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) return validDate(+m[3], +m[2] - 1, +m[1]); // format Indonesia: hari dulu
  m = s.match(/^(\d{1,2})[\s-]+([a-z]+)[\s-]+(\d{2,4})$/);
  if (m && m[2] in ID_MONTHS) return validDate(+m[3], ID_MONTHS[m[2]], +m[1]);
  if (/^\d{5}$/.test(s)) return parseDueDate(Number(s));
  return null;
}

/** "Rp 1.250.000", "1,250,000.00", "1.250.000,50", 1250000 → 1250000 */
export function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  let s = String(raw).trim().replace(/^rp\.?\s*/i, '').replace(/\s/g, '');
  if (!/^[\d.,]+$/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const decimalIdx = Math.max(lastDot, lastComma);
  // Pemisah terakhir dianggap desimal hanya bila diikuti 1–2 digit.
  if (decimalIdx >= 0 && s.length - decimalIdx - 1 <= 2) {
    const intPart = s.slice(0, decimalIdx).replace(/[.,]/g, '');
    const frac = s.slice(decimalIdx + 1);
    s = `${intPart}.${frac}`;
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function parseInteger(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^\d-]/g, ''));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

// ─── Validasi ──────────────────────────────────────────────────────────────

export interface DebtorRecord {
  contractNo: string;
  debtorName: string;
  phone: string;           // E.164
  dueDate: string;         // YYYY-MM-DD
  installmentAmount: number;
  penaltyAmount: number;
  outstanding: number | null;
  dpd: number;             // dihitung dari jatuh tempo bila kolom DPD kosong
  installmentNo: number | null;
  tenor: number | null;
  branch: string;
  plateNo: string;
  vehicle: string;
  collector: string;
}

export type IssueLevel = 'error' | 'warning';

export interface RowIssue {
  row: number;             // nomor baris di Excel (judul = baris 1)
  field?: CollectionField;
  level: IssueLevel;
  message: string;
}

export interface ValidationResult {
  records: DebtorRecord[];         // baris yang lolos (boleh ada peringatan)
  issues: RowIssue[];
  totalRows: number;
  validRows: number;
  warningRows: number;
  errorRows: number;
}

const toIsoDate = (d: Date) => d.toISOString().slice(0, 10);

export function daysBetween(fromIso: string, to: Date): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  // Tanggal kalender to menurut zona perangkat (WIB untuk tim di Indonesia).
  const t = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((t - from) / 86_400_000);
}

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function validateRows(
  rows: Array<Record<string, unknown>>,
  mapping: ColumnMapping,
  today: Date = new Date(),
  /** Nomor baris Excel untuk data pertama (judul di baris 1 → 2). */
  firstDataRow = 2,
): ValidationResult {
  const get = (r: Record<string, unknown>, f: CollectionField) => {
    const m = mapping[f];
    return m ? r[m.header] : undefined;
  };
  const issues: RowIssue[] = [];
  const records: DebtorRecord[] = [];
  const seenContracts = new Map<string, number>();
  let warningRows = 0;
  let errorRows = 0;
  let totalRows = 0;

  rows.forEach((r, idx) => {
    const rowNo = idx + firstDataRow;
    const allEmpty = Object.values(r).every((v) => clean(v) === '');
    if (allEmpty) return;
    totalRows += 1;
    const rowIssues: RowIssue[] = [];
    const err = (field: CollectionField, message: string) => rowIssues.push({ row: rowNo, field, level: 'error', message });
    const warn = (field: CollectionField, message: string) => rowIssues.push({ row: rowNo, field, level: 'warning', message });

    const contractNo = clean(get(r, 'contractNo')).toUpperCase();
    if (!contractNo) err('contractNo', 'No. kontrak kosong');
    else if (seenContracts.has(contractNo)) err('contractNo', `No. kontrak sama dengan baris ${seenContracts.get(contractNo)}`);

    const debtorName = clean(get(r, 'debtorName'));
    if (!debtorName) err('debtorName', 'Nama debitur kosong');
    else if (/\d{5,}/.test(debtorName)) warn('debtorName', 'Nama berisi deretan angka, periksa kolomnya');

    const rawPhone = get(r, 'phone');
    const phone = normalizeIdPhone(rawPhone);
    if (!clean(rawPhone)) err('phone', 'No. WhatsApp kosong');
    else if (!phone) err('phone', 'No. WhatsApp tidak valid (harus nomor seluler Indonesia)');

    const due = parseDueDate(get(r, 'dueDate'));
    if (!clean(get(r, 'dueDate'))) err('dueDate', 'Tanggal jatuh tempo kosong');
    else if (!due) err('dueDate', 'Tanggal jatuh tempo tidak terbaca');

    const installment = parseAmount(get(r, 'installmentAmount'));
    if (installment === null) err('installmentAmount', 'Nilai angsuran kosong atau bukan angka');
    else if (installment <= 0) err('installmentAmount', 'Nilai angsuran harus lebih dari 0');
    else if (installment < 10_000) warn('installmentAmount', 'Angsuran di bawah Rp10.000, mungkin dalam ribuan');

    const penaltyRaw = get(r, 'penaltyAmount');
    const penalty = parseAmount(penaltyRaw);
    if (clean(penaltyRaw) && penalty === null) warn('penaltyAmount', 'Denda bukan angka, dianggap 0');

    const outstandingRaw = get(r, 'outstanding');
    const outstanding = parseAmount(outstandingRaw);
    if (clean(outstandingRaw) && outstanding === null) warn('outstanding', 'Outstanding bukan angka, dikosongkan');

    const dueIso = due ? toIsoDate(due) : '';
    const computedDpd = due ? Math.max(0, daysBetween(dueIso, today)) : 0;
    const dpdRaw = parseInteger(get(r, 'dpd'));
    let dpd = computedDpd;
    if (dpdRaw !== null && due && Math.abs(dpdRaw - computedDpd) > 3) {
      warn('dpd', `DPD di file ${dpdRaw}, dihitung dari jatuh tempo ${computedDpd}; dipakai hitungan sistem`);
    } else if (dpdRaw !== null && !due) {
      dpd = Math.max(0, dpdRaw);
    }

    const installmentNo = parseInteger(get(r, 'installmentNo'));
    const tenor = parseInteger(get(r, 'tenor'));
    if (installmentNo !== null && tenor !== null && installmentNo > tenor) {
      warn('installmentNo', 'Angsuran ke- melebihi tenor');
    }

    issues.push(...rowIssues);
    const hasError = rowIssues.some((i) => i.level === 'error');
    if (contractNo && !seenContracts.has(contractNo)) seenContracts.set(contractNo, rowNo);
    if (hasError) { errorRows += 1; return; }
    if (rowIssues.length) warningRows += 1;
    records.push({
      contractNo,
      debtorName,
      phone: phone as string,
      dueDate: dueIso,
      installmentAmount: installment as number,
      penaltyAmount: penalty ?? 0,
      outstanding,
      dpd,
      installmentNo,
      tenor,
      branch: clean(get(r, 'branch')),
      plateNo: clean(get(r, 'plateNo')).toUpperCase(),
      vehicle: clean(get(r, 'vehicle')),
      collector: clean(get(r, 'collector')),
    });
  });

  return {
    records,
    issues,
    totalRows,
    validRows: records.length,
    warningRows,
    errorRows,
  };
}

// ─── Excel ──────────────────────────────────────────────────────────────────

export interface ParsedSheet {
  sheetName: string;
  /** Nomor baris Excel (mulai 1) tempat judul kolom ditemukan. */
  headerRow: number;
  headers: string[];
  rows: Array<Record<string, unknown>>;
}

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

/** Cari baris judul: baris pertama (dari 10 teratas) dengan ≥3 sel teks. */
function findHeaderRow(matrix: unknown[][]): number {
  for (let i = 0; i < Math.min(matrix.length, 10); i += 1) {
    const textCells = (matrix[i] ?? []).filter((c) => typeof c === 'string' && c.trim() && !/^\d+$/.test(c.trim()));
    if (textCells.length >= 3) return i;
  }
  return 0;
}

export function readWorkbook(data: ArrayBuffer): ParsedSheet[] {
  const wb = XLSX.read(data, { type: 'array', cellDates: true });
  return wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' });
    const headerIdx = findHeaderRow(matrix);
    const rawHeaders = (matrix[headerIdx] ?? []).map((h, i) => clean(h) || `Kolom ${i + 1}`);
    // Judul ganda dibuat unik supaya tidak saling menimpa.
    const seen = new Map<string, number>();
    const headers = rawHeaders.map((h) => {
      const n = (seen.get(h) ?? 0) + 1;
      seen.set(h, n);
      return n === 1 ? h : `${h} (${n})`;
    });
    const rows = matrix.slice(headerIdx + 1, headerIdx + 1 + MAX_IMPORT_ROWS).map((line) => {
      const rec: Record<string, unknown> = {};
      headers.forEach((h, i) => { rec[h] = (line ?? [])[i] ?? ''; });
      return rec;
    });
    return { sheetName, headerRow: headerIdx + 1, headers, rows };
  });
}

/** Template Excel kosong dengan kolom skema + 2 baris contoh fiktif. */
export function buildTemplateWorkbook(): ArrayBuffer {
  const headers = COLLECTION_FIELDS.map((f) => f.label);
  const sample = [
    ['MF-2027-000101', 'Contoh Debitur Satu', '081200000001', '25/01/2027', 1250000, 0, 18500000, '', 7, 36, 'Jakarta Timur', 'B 1234 XYZ', 'Honda Vario 125', 'Desk A'],
    ['MF-2027-000102', 'Contoh Debitur Dua', '081200000002', '10/01/2027', 2150000, 64500, 41000000, '', 12, 48, 'Bekasi', 'B 5678 ABC', 'Toyota Avanza', 'Desk B'],
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, ...sample]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Debitur');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

/**
 * File contoh "berantakan" untuk demo: judul laporan di atas tabel, nama kolom
 * tidak baku, format tanggal dan angka campur, plus beberapa baris salah.
 * Semua data fiktif; nomor memakai rentang +62812000xxxxx.
 */
export function buildMessySampleWorkbook(today: Date = new Date()): ArrayBuffer {
  const day = (offset: number) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  };
  const rows: unknown[][] = [
    ['LAPORAN TAGIHAN CABANG (DATA CONTOH FIKTIF)'],
    [],
    ['NO PK', 'Nama Konsumen', 'HP / WA', 'Tgl JT', 'Angs', 'Denda', 'Sisa Pokok', 'Cbg', 'NOPOL', 'Merk Type', 'Ket'],
    ['XL-77001', 'Contoh Andika Saputra', '0812-0009-1001', day(3), 'Rp 1.250.000', 0, '18.500.000', 'Depok', 'B 4411 KZA', 'Honda Beat', ''],
    ['XL-77002', 'Contoh Rini Lestari', '62812 0009 1002', day(1), 875000, 0, 9800000, 'Bogor', 'F 2210 AB', 'Yamaha NMAX', 'pindah alamat'],
    ['XL-77003', 'Contoh Budi Hartono', '+6281200091003', day(0), 2150000, 0, 41000000, 'Bekasi', 'B 1903 PQR', 'Toyota Avanza', ''],
    ['XL-77004', 'Contoh Sari Wulandari', '081200091004', day(-2), 1400000, 28000, 15200000, 'Tangerang', 'B 6650 TT', 'Honda Vario', ''],
    ['XL-77005', 'Contoh Joko Prasetyo', '8120009', day(-12), 990000, 59400, 7300000, 'Depok', 'B 3021 JK', 'Suzuki Nex', 'nomor kurang digit'],
    ['', 'Contoh Tanpa Kontrak', '081200091006', day(-5), 1100000, 0, 8000000, 'Bogor', 'F 1188 CC', 'Honda Scoopy', 'kontrak kosong'],
    ['XL-77003', 'Contoh Budi Hartono', '081200091003', day(0), 2150000, 0, 41000000, 'Bekasi', 'B 1903 PQR', 'Toyota Avanza', 'baris ganda'],
    ['XL-77008', 'Contoh Maya Anggraini', '081200091008', 'besok', 1600000, 0, 22000000, 'Tangerang', 'B 7012 MM', 'Daihatsu Sigra', 'tanggal tidak terbaca'],
    ['XL-77009', 'Contoh Hendra Gunawan', '081200091009', day(-35), 1750000, 175000, 26000000, 'Bekasi', 'B 8823 HG', 'Mitsubishi Xpander', ''],
    ['XL-77010', 'Contoh Dewi Kartika', '081200091010', day(7), 650000, 0, 5100000, 'Depok', 'B 5590 DK', 'Honda Genio', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tagihan');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

// ─── Segmen penagihan ───────────────────────────────────────────────────────

export type DpdBucket = 'current' | 'b1_30' | 'b31_60' | 'b61_90' | 'b90p';

export function dpdBucket(dpd: number): DpdBucket {
  if (dpd <= 0) return 'current';
  if (dpd <= 30) return 'b1_30';
  if (dpd <= 60) return 'b31_60';
  if (dpd <= 90) return 'b61_90';
  return 'b90p';
}

export const BUCKET_LABEL: Record<DpdBucket, string> = {
  current: 'Belum jatuh tempo',
  b1_30: 'DPD 1–30',
  b31_60: 'DPD 31–60',
  b61_90: 'DPD 61–90',
  b90p: 'DPD > 90',
};
