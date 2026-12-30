// orderRevision.ts — perbaikan order oleh mitra setelah ditolak atau diminta
// melengkapi, dan permintaan terstruktur dari asuransi (foto tambahan, foto
// ulang, dokumen, catatan lain).
//
// Alurnya: asuransi (atau SurePath) menolak dengan alasan, atau meminta sesuatu
// → mitra memperbaiki order yang sama → order kembali PENDING untuk diputuskan
// ulang. Tidak ada kolom atau status baru di database: jejaknya disimpan di
// vehicle_details.revisions dan vehicle_details.insurer_request, dua-duanya
// hanya boleh ditulis server.
//
// Modul murni (tanpa Deno/Supabase): dipakai data-gateway, tampilan asuransi
// (_shared/insurerView.ts) dan layar web, jadi aturannya hanya ada di sini.

import { isValidEmail, isValidNik, isValidIsoDate, ageOn, jakartaTodayISO, type InsuredKyc } from './insuredKyc.ts';

export const MIN_REASON_LENGTH = 5;
export const MAX_REVISIONS = 10;
/** Kunci vehicle_details yang hanya boleh ditulis server. */
export const REVISION_SERVER_FIELDS = ['revisions', 'insurer_request', 'sppa_consent_history'] as const;

// ── Permintaan dari asuransi ─────────────────────────────────────────────

export type InsurerRequestKind = 'EXTRA_PHOTO' | 'RETAKE_PHOTO' | 'DOCUMENT' | 'NOTE';

export const REQUEST_KIND_LABEL: Record<InsurerRequestKind, string> = {
  EXTRA_PHOTO: 'Minta foto tambahan',
  RETAKE_PHOTO: 'Minta foto ulang',
  DOCUMENT: 'Minta dokumen',
  NOTE: 'Catatan lain',
};

/** Sudut foto yang dikenal wizard mitra (services/orderDocuments.ts SURVEY_SLOT_LABELS). */
export const REQUEST_PHOTO_SLOTS: ReadonlyArray<{ slot: string; label: string }> = [
  { slot: 'front', label: 'Depan' },
  { slot: 'back', label: 'Belakang' },
  { slot: 'right', label: 'Sisi kanan' },
  { slot: 'left', label: 'Sisi kiri' },
  { slot: 'interior', label: 'Dashboard' },
  { slot: 'chassis', label: 'Nomor rangka' },
  { slot: 'detail', label: 'Bagian lain' },
];
const SLOT_SET = new Set(REQUEST_PHOTO_SLOTS.map((s) => s.slot));
export const slotLabel = (slot: string): string => REQUEST_PHOTO_SLOTS.find((s) => s.slot === slot)?.label ?? slot;

export interface InsurerRequest {
  kind: InsurerRequestKind;
  /** Sudut foto yang diminta; kosong berarti mitra memilih sendiri sesuai catatan. */
  slots: string[];
  at: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Hanya jenis dan sudut yang dikenal; selain itu dianggap catatan biasa. */
export function sanitizeInsurerRequest(raw: unknown, at: string): InsurerRequest {
  const src = isObj(raw) ? raw : {};
  const kind = (Object.keys(REQUEST_KIND_LABEL) as InsurerRequestKind[]).find((k) => k === src.kind) ?? 'NOTE';
  const photo = kind === 'EXTRA_PHOTO' || kind === 'RETAKE_PHOTO';
  const slots = photo && Array.isArray(src.slots)
    ? [...new Set(src.slots.map(String).filter((s) => SLOT_SET.has(s)))]
    : [];
  return { kind, slots, at };
}

export function readInsurerRequest(vd: unknown): InsurerRequest | null {
  const r = isObj(vd) && isObj(vd.insurer_request) ? vd.insurer_request : null;
  if (!r || typeof r.at !== 'string') return null;
  return sanitizeInsurerRequest(r, r.at);
}

// ── Alasan ───────────────────────────────────────────────────────────────

export const REASON_REQUIRED = {
  DECLINED: 'Tulis alasan penolakannya, minimal 5 huruf. Mitra memakai alasan ini untuk memperbaiki order.',
  REQUEST_INFO: 'Tulis apa yang diminta, minimal 5 huruf. Mitra membaca kalimat yang sama.',
} as const;

export const cleanReason = (raw: unknown, max = 2000): string => String(raw ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
export const reasonOk = (raw: unknown): boolean => cleanReason(raw).length >= MIN_REASON_LENGTH;

/**
 * Catatan mitra diteruskan ke asuransi, yang hanya boleh tahu kode mitra. Email
 * dan nomor HP di dalamnya disamarkan supaya kontak mitra tidak ikut terkirim,
 * juga bila angkanya dipisah spasi, titik, garis, atau tanda kurung.
 */
export function maskContacts(text: string): string {
  return text
    .replace(/[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}/g, '[kontak disamarkan]')
    .replace(/(^|\D)(?:\+?62|0)[\s().\/_-]{0,4}8(?:[\s().\/_-]{0,4}\d){7,11}/g, '$1[kontak disamarkan]');
}
/** Isian bebas yang tidak boleh dipakai menitipkan nomor HP atau email. */
export const hasContact = (text: string): boolean => maskContacts(text) !== text;

/** Nama mitra pengaju di dalam catatannya sendiri ikut disamarkan. */
export function maskName(text: string, name: unknown): string {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.join('').length < 4) return text;
  const pattern = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return text.replace(new RegExp(`(^|[^\\p{L}])${pattern}(?![\\p{L}])`, 'giu'), '$1[nama mitra]');
}

// ── Kolom yang boleh diperbaiki ──────────────────────────────────────────
//
// Yang menentukan premi (merek, tipe, tahun, nilai, wilayah, jaminan, masa
// polis) sengaja tidak ada: mengubahnya berarti menghitung ulang premi, jadi
// mitra membuat order baru.

export type RevisionField =
  | 'name' | 'nik' | 'phone' | 'email' | 'birth_date' | 'occupation' | 'address' | 'city' | 'postal_code'
  | 'plate' | 'chassis' | 'engine' | 'color';

export const REVISION_LABEL: Record<RevisionField, string> = {
  name: 'Nama pemegang polis', nik: 'NIK', phone: 'Nomor HP', email: 'Email', birth_date: 'Tanggal lahir',
  occupation: 'Pekerjaan', address: 'Alamat', city: 'Kota', postal_code: 'Kode pos',
  plate: 'Nomor pelat', chassis: 'Nomor rangka', engine: 'Nomor mesin', color: 'Warna',
};
const PERSON: RevisionField[] = ['name', 'nik', 'phone', 'email', 'birth_date', 'occupation', 'address', 'city', 'postal_code'];
const VEHICLE: RevisionField[] = ['plate', 'chassis', 'engine', 'color'];
const ALL_FIELDS = [...PERSON, ...VEHICLE];

export interface RevisableOrder {
  status?: string | null;
  insurer_decision?: string | null;
  insurer_decision_notes?: string | null;
  insurer_decision_at?: string | null;
  reviewer_notes?: string | null;
  reviewed_at?: string | null;
  updated_at?: string | null;
  policy_number?: string | null;
  issued_at?: string | null;
  vehicle_type?: string | null;
  client_name?: string | null;
  client_phone?: string | null;
  client_email?: string | null;
  client_ktp?: string | null;
  vehicle_details?: unknown;
}

const str = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const vdOf = (o: RevisableOrder): Record<string, unknown> => (isObj(o.vehicle_details) ? o.vehicle_details : {});

export const isVehicleOrder = (o: RevisableOrder): boolean => Boolean(str(vdOf(o).make) || str(vdOf(o).plate) || o.vehicle_type === 'CAR' || o.vehicle_type === 'MOTORCYCLE');

export function revisableFields(o: RevisableOrder): RevisionField[] {
  const person = isObj(vdOf(o).insured) ? PERSON : (['name', 'nik', 'phone', 'email'] as RevisionField[]);
  return isVehicleOrder(o) ? [...person, ...VEHICLE] : person;
}

/** Nilai sekarang, dari data pemegang polis lalu kolom order. */
export function currentValues(o: RevisableOrder): Record<RevisionField, string> {
  const vd = vdOf(o);
  const ins = isObj(vd.insured) ? vd.insured as InsuredKyc : {};
  return {
    name: str(ins.name) || str(o.client_name),
    nik: str(ins.nik) || str(o.client_ktp),
    phone: str(ins.phone) || str(o.client_phone),
    email: str(ins.email) || str(o.client_email),
    birth_date: str(ins.birth_date), occupation: str(ins.occupation), address: str(ins.address),
    city: str(ins.city), postal_code: str(ins.postal_code),
    plate: str(vd.plate) || [vd.plateCode, vd.plateNum, vd.plateSuffix].map(str).filter(Boolean).join(' '),
    chassis: str(vd.chassis_number) || str(vd.chassis),
    engine: str(vd.engine_number) || str(vd.engine),
    color: str(vd.color),
  };
}

const LIMIT: Record<RevisionField, number> = {
  name: 200, nik: 16, phone: 30, email: 200, birth_date: 10, occupation: 80, address: 300, city: 80, postal_code: 5,
  plate: 12, chassis: 25, engine: 25, color: 30,
};

/** "b1234xyz" menjadi "B 1234 XYZ"; kosong bila bukan pelat Indonesia. */
export function normalizePlate(raw: unknown): string {
  const m = /^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/.exec(str(raw).toUpperCase().replace(/[\s.-]+/g, ''));
  return m ? [m[1], m[2], m[3]].filter(Boolean).join(' ') : '';
}

function normalizeField(field: RevisionField, raw: unknown): string {
  const v = str(raw).replace(/\s+/g, ' ');
  switch (field) {
    case 'nik':
    case 'postal_code': return v.replace(/\D/g, '');
    case 'plate': return normalizePlate(v) || v.toUpperCase().slice(0, LIMIT.plate);
    case 'chassis':
    case 'engine': return v.toUpperCase().replace(/\s+/g, '').slice(0, LIMIT[field]);
    default: return v.slice(0, LIMIT[field]);
  }
}

export type RevisionErrors = Partial<Record<RevisionField, string>>;

/**
 * Pisahkan kiriman menjadi kolom yang benar-benar berubah, dengan pesan salah
 * per kolom. Kolom yang tidak dikenal atau tidak berlaku untuk order ini
 * dibuang. Mengosongkan isian yang sudah ada dianggap tidak berubah.
 */
export function readChanges(order: RevisableOrder, raw: unknown, now: Date = new Date()): { changes: Partial<Record<RevisionField, string>>; errors: RevisionErrors } {
  const src = isObj(raw) ? raw : {};
  const before = currentValues(order);
  const allowed = new Set(revisableFields(order));
  const changes: Partial<Record<RevisionField, string>> = {};
  const errors: RevisionErrors = {};
  for (const f of ALL_FIELDS) {
    if (!allowed.has(f) || !(f in src)) continue;
    const next = normalizeField(f, src[f]);
    if (!next || next === normalizeField(f, before[f])) continue;
    const bad = fieldError(f, next, before[f], now, regionOf(vdOf(order).plateCode));
    if (bad) errors[f] = bad; else changes[f] = next;
  }
  return { changes, errors };
}

const regionOf = (raw: unknown): string => (/^[A-Z]{1,2}$/.test(str(raw).toUpperCase()) ? str(raw).toUpperCase() : '');

function fieldError(f: RevisionField, v: string, before: string, now: Date, plateCode: string): string | null {
  switch (f) {
    case 'name': return v.length < 2 ? 'Isi nama lengkap sesuai KTP.' : null;
    case 'nik': return isValidNik(v) ? null : 'NIK harus 16 digit sesuai KTP.';
    case 'phone': return /^\+?[\d\s().-]+$/.test(v) && /^\d{9,15}$/.test(v.replace(/\D/g, '')) ? null : 'Isi satu nomor HP yang aktif.';
    case 'occupation':
    case 'address':
    case 'city':
    case 'color': return hasContact(v) ? 'Isi tanpa nomor HP atau email.' : null;
    case 'email': return isValidEmail(v) ? null : 'Isi email yang valid.';
    case 'birth_date': {
      const today = jakartaTodayISO(now);
      return isValidIsoDate(v) && ageOn(v, today) >= 17 && ageOn(v, today) <= 100 ? null : 'Tanggal lahir tidak wajar (usia 17 sampai 100 tahun).';
    }
    case 'postal_code': return /^\d{5}$/.test(v) ? null : 'Kode pos 5 digit.';
    case 'plate': {
      if (!normalizePlate(v)) return 'Tulis pelat seperti B 1234 XYZ.';
      // Wilayah lama dari pelatnya, atau dari huruf depan yang dipilih saat pelatnya belum ada.
      const region = normalizePlate(before).split(' ')[0] || regionOf(before) || plateCode;
      if (!region) return 'Wilayah pelat order ini belum tercatat. Untuk mengisinya, buat order baru.';
      return region !== v.split(' ')[0]
        ? 'Huruf depan pelat menentukan wilayah dan premi. Untuk mengubahnya, buat order baru.' : null;
    }
    case 'chassis': return /^[A-Z0-9*-]{5,25}$/.test(v) ? null : 'Nomor rangka 5 sampai 25 huruf dan angka.';
    case 'engine': return /^[A-Z0-9*./-]{4,25}$/.test(v) ? null : 'Nomor mesin 4 sampai 25 huruf dan angka.';
    default: return null;
  }
}

/** Kolom order dan vehicle_details setelah perbaikan. Selalu salinan. */
export function applyChanges(order: RevisableOrder, changes: Partial<Record<RevisionField, string>>): { columns: Record<string, unknown>; vehicleDetails: Record<string, unknown> } {
  const vd: Record<string, unknown> = { ...vdOf(order) };
  const columns: Record<string, unknown> = {};
  if (changes.name) columns.client_name = changes.name;
  if (changes.nik) columns.client_ktp = changes.nik;
  if (changes.phone) columns.client_phone = changes.phone;
  if (changes.email) columns.client_email = changes.email;
  if (isObj(vd.insured)) {
    const person = Object.fromEntries(PERSON.filter((f) => changes[f]).map((f) => [f, changes[f]]));
    if (Object.keys(person).length > 0) vd.insured = { ...vd.insured, ...person };
  }
  if (changes.plate) {
    const [code = '', num = '', suffix = ''] = changes.plate.split(' ');
    Object.assign(vd, { plate: changes.plate, plateCode: code, plateNum: num, plateSuffix: suffix });
    if ('plate_number' in vd) vd.plate_number = changes.plate;
  }
  if (changes.chassis) Object.assign(vd, { chassis: changes.chassis, chassis_number: changes.chassis });
  if (changes.engine) Object.assign(vd, { engine: changes.engine, engine_number: changes.engine });
  if (changes.color) vd.color = changes.color;
  return { columns, vehicleDetails: vd };
}

// ── Jejak perbaikan ──────────────────────────────────────────────────────

export type RevisionTrigger = 'DECLINED' | 'REJECTED_BY_SUREPATH' | 'REQUEST_INFO';

export interface OrderRevision {
  no: number;
  /** Kapan mitra mengirim ulang. */
  at: string;
  after: RevisionTrigger;
  /** Alasan atau permintaan yang dijawab. */
  reason: string;
  decided_at: string | null;
  request: InsurerRequest | null;
  /** Label kolom yang diperbaiki (tanpa nilainya). */
  changed: string[];
  /** Jumlah foto dan dokumen baru sejak keputusan. */
  documents: number;
  note: string;
}

export function readRevisions(vd: unknown): OrderRevision[] {
  const list = isObj(vd) && Array.isArray(vd.revisions) ? vd.revisions : [];
  return list.filter((r): r is OrderRevision => isObj(r) && typeof r.at === 'string');
}
export const lastRevision = (vd: unknown): OrderRevision | null => readRevisions(vd).slice(-1)[0] ?? null;

/**
 * Yang harus dilakukan mitra pada order ini sekarang, atau null.
 *   DECLINED / REJECTED_BY_SUREPATH: ditolak dengan alasan, perbaiki lalu kirim ulang.
 *   REQUEST_INFO: asuransi meminta foto, dokumen atau penjelasan.
 */
export function revisionNeeded(o: RevisableOrder): RevisionTrigger | null {
  // Polis yang pernah terbit tidak dibuka lagi lewat perbaikan.
  if (str(o.policy_number) || o.issued_at) return null;
  const status = String(o.status ?? '').toUpperCase();
  const decision = String(o.insurer_decision ?? '').toUpperCase();
  if (status === 'REJECTED') return decision === 'DECLINED' || decision === 'REJECTED' ? 'DECLINED' : 'REJECTED_BY_SUREPATH';
  if (status === 'UNDER_REVIEW' && decision === 'REQUEST_INFO') return 'REQUEST_INFO';
  return null;
}

/** Sudah dikirim ulang dan menunggu keputusan baru: inilah "Pending". */
export function isResubmitted(o: RevisableOrder): boolean {
  const status = String(o.status ?? '').toUpperCase();
  return (status === 'SUBMITTED' || status === 'UNDER_REVIEW') && !o.insurer_decision && readRevisions(o.vehicle_details).length > 0;
}

/** Alasan yang dibaca mitra, tanpa awalan "Insurer DECLINED:" dari catatan lama. */
export function reasonOf(o: RevisableOrder): string {
  const own = cleanReason(o.insurer_decision_notes);
  if (own && revisionNeeded(o) !== 'REJECTED_BY_SUREPATH') return own;
  return cleanReason(o.reviewer_notes).replace(/^Insurer (APPROVED|REQUEST_INFO|DECLINED):\s*/, '');
}

/**
 * Jejak perbaikan untuk asuransi: tanpa kontak dan tanpa kunci lain. Alasan
 * yang ditulis SurePath tidak ikut, karena itu catatan internal.
 */
export function revisionsForInsurer(vd: unknown): Array<Record<string, unknown>> {
  return readRevisions(vd).map((r) => ({
    no: r.no, at: r.at, after: r.after, decided_at: r.decided_at ?? null,
    reason: r.after === 'REJECTED_BY_SUREPATH' ? '' : maskContacts(cleanReason(r.reason)),
    request: isObj(r.request) ? sanitizeInsurerRequest(r.request, String(r.request.at ?? r.decided_at ?? '')) : null,
    changed: Array.isArray(r.changed) ? r.changed.map(String) : [], documents: Number(r.documents) || 0,
    note: maskContacts(cleanReason(r.note)),
  }));
}
