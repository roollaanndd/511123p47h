// _shared/surveyPhotoForensics.ts — rincian forensik per foto survei.
//
// Murni (hanya mengimpor modul murni _shared/surveyPhotoC2pa.ts), dipakai edge function verify-survey-photos, data-gateway
// (redaksi untuk asuransi) dan aplikasi (panel temuan per foto, laporan PDF).
//
import { c2paForInsurer, c2paNoteText, sanitizeC2paSummary, type C2paSummary } from './surveyPhotoC2pa.ts';

// Isi berkas ini TIDAK memengaruhi skor. Skor hanya dari tabel RULES
// (_shared/surveyPhotoRules.ts). Yang ada di sini:
//   - catatan forensik 0 poin (informasi untuk underwriter), dan
//   - bentuk data per foto yang boleh dilihat pemilik order dan asuransi.

export type ForensicLevel = 'TIDAK' | 'MUNGKIN' | 'JELAS';

/** Bentuk longgar foto tersimpan di vehicle_details.photo_verification.photos. */
export interface ForensicPhotoInput {
  slot?: string | null;
  label?: string | null;
  path?: string | null;
  sha256?: string | null;
  /** Bacaan AI (PhotoRead) atau null bila belum terbaca. */
  read?: object | null;
  meta?: {
    fileName?: string | null;
    originalMime?: string | null;
    takenAt?: string | null;
    software?: string | null;
    device?: string | null;
    gps?: { lat: number; lng: number } | null;
    aiMarkers?: string[] | null;
    /** Ringkasan Content Credentials (C2PA), v2.62.0. */
    c2pa?: unknown;
    /** Hanya pada data yang sudah diredaksi. */
    hasGps?: boolean;
    hasDevice?: boolean;
  } | null;
  duplicate?: { kind?: string; similarity?: number } | null;
  same_as_slot?: string | null;
}

export type ForensicNoteCode =
  | 'NOTE_NO_CAMERA_INFO'
  | 'NOTE_NO_EXIF_DATE'
  | 'NOTE_NO_GPS'
  | 'NOTE_EDIT_SOFTWARE'
  | 'NOTE_AI_MARKER'
  | 'NOTE_NON_CAMERA_FORMAT'
  | 'NOTE_DUPLICATE'
  | 'NOTE_SAME_AS_SLOT'
  | 'NOTE_AI_UNREAD'
  | 'NOTE_C2PA';

export interface ForensicNote {
  code: ForensicNoteCode;
  /** Kalimat untuk layar dan PDF. */
  text: string;
  /** info = hanya catatan; warn = ikut memotong poin lewat aturan lain. */
  tone: 'info' | 'warn';
}

const LEVELS: ForensicLevel[] = ['TIDAK', 'MUNGKIN', 'JELAS'];
const levelOf = (v: unknown): ForensicLevel => (LEVELS.includes(v as ForensicLevel) ? (v as ForensicLevel) : 'TIDAK');
const s = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Catatan forensik per foto, urutan tetap. Catatan "info" bernilai 0 poin;
 * catatan "warn" sudah dipotong lewat kode aturan yang tercantum di rincian.
 */
export function forensicNotes(photo: ForensicPhotoInput): ForensicNote[] {
  const notes: ForensicNote[] = [];
  const m = photo.meta ?? {};
  const hasDevice = m.hasDevice ?? Boolean(s(m.device));
  const hasGps = m.hasGps ?? Boolean(m.gps && Number.isFinite(m.gps.lat) && Number.isFinite(m.gps.lng));
  const markers = Array.isArray(m.aiMarkers) ? m.aiMarkers.filter((x) => typeof x === 'string') : [];

  if (markers.length > 0) {
    notes.push({ code: 'NOTE_AI_MARKER', tone: 'warn', text: `Penanda AI di data berkas: ${markers.slice(0, 3).join(', ')}.` });
  }
  const c2pa = c2paNoteText(sanitizeC2paSummary(m.c2pa));
  if (c2pa) notes.push({ code: 'NOTE_C2PA', ...c2pa });
  if (s(m.software)) {
    notes.push({ code: 'NOTE_EDIT_SOFTWARE', tone: 'info', text: `Aplikasi pembuat tercatat: ${s(m.software, 80)}.` });
  }
  if (s(m.originalMime) && /png|webp|gif|bmp/i.test(s(m.originalMime))) {
    notes.push({ code: 'NOTE_NON_CAMERA_FORMAT', tone: 'warn', text: `Format berkas asli ${s(m.originalMime, 40)}, bukan format foto kamera.` });
  }
  if (!hasDevice) {
    notes.push({ code: 'NOTE_NO_CAMERA_INFO', tone: 'info', text: 'Data kamera (merek dan model perangkat) tidak ada. Bisa karena dikirim lewat WhatsApp, diedit, atau bukan foto kamera.' });
  }
  if (!s(m.takenAt)) {
    notes.push({ code: 'NOTE_NO_EXIF_DATE', tone: 'info', text: 'Tanggal ambil di data berkas tidak ada; tanggal dicari dari nama berkas dan cap di foto.' });
  }
  if (!hasGps) {
    notes.push({ code: 'NOTE_NO_GPS', tone: 'info', text: 'Lokasi GPS tidak tercatat, jadi jarak antar foto tidak bisa diperiksa.' });
  }
  const dup = photo.duplicate;
  if (dup && dup.kind && dup.kind !== 'NONE') {
    const kind = dup.kind === 'CLAIM' ? 'foto klaim' : dup.kind === 'SAME_VEHICLE' ? 'foto kendaraan yang sama di order lain' : 'foto kendaraan lain';
    notes.push({ code: 'NOTE_DUPLICATE', tone: dup.kind === 'SAME_VEHICLE' ? 'info' : 'warn', text: `Mirip ${typeof dup.similarity === 'number' ? `${dup.similarity}% ` : ''}dengan ${kind}.` });
  }
  if (s(photo.same_as_slot)) {
    notes.push({ code: 'NOTE_SAME_AS_SLOT', tone: 'warn', text: `Foto ini sama dengan foto slot ${s(photo.same_as_slot, 20)}.` });
  }
  if (!photo.read) {
    notes.push({ code: 'NOTE_AI_UNREAD', tone: 'warn', text: 'Foto ini belum terbaca AI, jadi temuan visualnya belum ada.' });
  }
  return notes;
}

export interface ForensicSignal {
  key: 'edited' | 'aiGenerated' | 'screenPhoto' | 'downloaded' | 'unusable';
  label: string;
  level: ForensicLevel;
  evidence: string;
}

const SIGNALS: Array<{ key: ForensicSignal['key']; label: string; evidence: string }> = [
  { key: 'aiGenerated', label: 'Gambar buatan AI', evidence: 'aiGeneratedEvidence' },
  { key: 'edited', label: 'Diedit atau dimanipulasi', evidence: 'editedEvidence' },
  { key: 'screenPhoto', label: 'Foto dari layar', evidence: 'screenPhotoEvidence' },
  { key: 'downloaded', label: 'Foto unduhan internet', evidence: 'downloadedEvidence' },
  { key: 'unusable', label: 'Buram, gelap, terpotong', evidence: 'unusableReason' },
];

/** Tingkat tiap tanda forensik visual dari bacaan AI. Urutan tetap. */
export function forensicSignals(input: object | null | undefined): ForensicSignal[] {
  if (!input) return [];
  const read = input as Record<string, unknown>;
  return SIGNALS.map((x) => ({
    key: x.key,
    label: x.label,
    level: levelOf(read[x.key]),
    evidence: s(read[x.evidence], 240),
  }));
}

/** Label tingkat untuk tampilan. */
export const FORENSIC_LEVEL_LABEL: Record<ForensicLevel, string> = { TIDAK: 'Tidak', MUNGKIN: 'Mungkin', JELAS: 'Jelas' };

// ── Bentuk data per foto untuk pihak non-admin ──────────────────────────────

export interface SharedPhotoMeta {
  fileName?: string | null;
  originalMime: string | null;
  takenAt: string | null;
  software: string | null;
  aiMarkers: string[];
  hasGps: boolean;
  hasDevice: boolean;
  c2pa: C2paSummary | null;
}

export interface SharedPhotoDetail {
  slot: string;
  label: string;
  sha256: string | null;
  read: Record<string, unknown> | null;
  meta: SharedPhotoMeta;
  duplicate: { kind: string; similarity?: number } | null;
  same_as_slot: string | null;
}

function sharedMeta(m: ForensicPhotoInput['meta'], keepFileName: boolean): SharedPhotoMeta {
  const c2pa = sanitizeC2paSummary(m?.c2pa);
  const meta = m ?? {};
  const out: SharedPhotoMeta = {
    originalMime: s(meta.originalMime, 40) || null,
    takenAt: s(meta.takenAt, 40) || null,
    software: s(meta.software, 80) || null,
    aiMarkers: Array.isArray(meta.aiMarkers) ? meta.aiMarkers.filter((x) => typeof x === 'string').slice(0, 5).map((x) => x.slice(0, 60)) : [],
    hasGps: meta.hasGps ?? Boolean(meta.gps && Number.isFinite(meta.gps.lat) && Number.isFinite(meta.gps.lng)),
    hasDevice: meta.hasDevice ?? Boolean(s(meta.device)),
    c2pa: keepFileName ? c2pa : c2paForInsurer(c2pa),
  };
  if (keepFileName) out.fileName = s(meta.fileName, 120) || null;
  return out;
}

/**
 * Satu foto dalam bentuk yang boleh dikirim ke luar admin.
 *  - Pemilik order (wizard, pemeriksaan awal): nama berkas aslinya sendiri ikut.
 *  - Asuransi: TANPA nama berkas asli, model perangkat, dan koordinat GPS,
 *    karena ketiganya bisa mengidentifikasi agen yang memotret (aturan
 *    v2.35.0: asuransi hanya boleh tahu kode agen). Yang tersisa: ada/tidaknya
 *    data itu, hash, tanggal, aplikasi pembuat, penanda AI, bacaan AI.
 * Path penyimpanan tidak ikut: foto dibuka lewat daftar dokumen bertanda tangan.
 */
export function sharePhotoDetail(photo: ForensicPhotoInput, audience: 'OWNER' | 'INSURER'): SharedPhotoDetail {
  const dup = photo.duplicate && typeof photo.duplicate === 'object' && typeof photo.duplicate.kind === 'string'
    ? { kind: photo.duplicate.kind, ...(typeof photo.duplicate.similarity === 'number' ? { similarity: photo.duplicate.similarity } : {}) }
    : null;
  return {
    slot: s(photo.slot, 20),
    label: s(photo.label, 60) || s(photo.slot, 20),
    sha256: /^[a-f0-9]{64}$/i.test(s(photo.sha256, 64)) ? s(photo.sha256, 64).toLowerCase() : null,
    read: photo.read && typeof photo.read === 'object' ? (photo.read as Record<string, unknown>) : null,
    meta: sharedMeta(photo.meta, audience === 'OWNER'),
    duplicate: dup,
    same_as_slot: s(photo.same_as_slot, 20) || null,
  };
}

/** Kunci di vehicle_details.photo_verification yang tidak dikirim ke asuransi. */
const INSURER_DROP_KEYS = ['checked_by', 'checked_by_id', 'checked_by_name', 'agent_id', 'agent_name'];

/**
 * Hasil verifikasi foto untuk portal asuransi: skor, potongan, aturan, dan
 * temuan per foto tetap utuh; data yang bisa mengidentifikasi agen dibuang.
 */
export function redactPhotoVerificationForInsurer(pv: unknown): unknown {
  if (!pv || typeof pv !== 'object' || Array.isArray(pv)) return pv;
  const out: Record<string, unknown> = { ...(pv as Record<string, unknown>) };
  for (const k of INSURER_DROP_KEYS) delete out[k];
  if (Array.isArray(out.deductions)) {
    // SCREENSHOT_NAME menuliskan nama berkas asli; asuransi cukup tahu polanya.
    out.deductions = (out.deductions as unknown[]).map((d) => {
      if (!d || typeof d !== 'object') return d;
      const row = d as Record<string, unknown>;
      return typeof row.detail === 'string'
        ? { ...row, detail: row.detail.replace(/nama berkas "[^"]*"/g, 'nama berkas pola tangkapan layar') }
        : row;
    });
  }
  if (Array.isArray(out.photos)) {
    out.photos = (out.photos as unknown[])
      .filter((p) => p && typeof p === 'object')
      .map((p) => sharePhotoDetail(p as ForensicPhotoInput, 'INSURER'));
  }
  return out;
}

/** Meta dokumen survei (sp_documents.meta) untuk asuransi: tanpa data perangkat dan nama berkas asli. */
export function redactDocMetaForInsurer(meta: unknown): unknown {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return meta;
  const out: Record<string, unknown> = { ...(meta as Record<string, unknown>) };
  if (out.photo && typeof out.photo === 'object') {
    const p = out.photo as Record<string, unknown>;
    const { device: _d, gps: _g, fileName: _f, file_name: _fn, ...rest } = p;
    out.photo = { ...rest, hasDevice: Boolean(s(_d)), hasGps: Boolean(_g) };
  }
  if (out.exif && typeof out.exif === 'object') {
    const { device: _d, gps: _g, ...rest } = out.exif as Record<string, unknown>;
    out.exif = rest;
  }
  return out;
}
