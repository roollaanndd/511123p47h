// scoring.ts — skor foto survei dari tabel potongan tetap (murni, tanpa I/O).
//
// Arahan pemilik (13 Des 2026): skor harus terukur, tidak berubah-ubah, ada
// dasar setiap nilai, dan di bawah 80 ditolak otomatis.
//
// Cara kerja:
//   1. Model (Pathy) hanya mengisi TEMUAN berupa pilihan tetap
//      (pathyPhotoPrompt.ts). Model tidak pernah memberi angka.
//   2. Kode ini mulai dari 100 dan mengurangi poin menurut RULES di bawah.
//      Temuan "TOLAK" membuat skor 0 apa pun sisanya.
//   3. Skor >= 80 dan tanpa temuan TOLAK = LOLOS. Selain itu DITOLAK.
//      Bila sebagian foto belum bisa dibaca AI dan skor sementara masih >= 80,
//      hasilnya BELUM_DAPAT_DINILAI (bukan lolos).
//
// Input yang sama selalu menghasilkan skor yang sama: tidak ada acak, tidak
// ada jam sistem (waktu input dikirim sebagai referenceTime), urutan tetap.
// Tabel ini juga ditulis di docs/SURVEY_PHOTO_SCORING.md; tes memastikan
// keduanya sama.

import {
  ALL_SLOTS, EXTERIOR_SLOTS, SLOT_LABEL,
  colorGroupOf, compareChassis, compareMake, comparePlate, dateFromFileName, dateFromStampText,
  isEditorSoftware, isScreenshotFileName, maxSpreadKm, normalizeIdText,
  type GeoPoint, type MatchResult, type PhotoMeta, type SurveySlot,
} from './logic.ts';
import type { Level, PhotoRead, SetRead } from './pathyPhotoPrompt.ts';

export const SCORING_VERSION = 'skor-foto-v1';
export const PASS_THRESHOLD = 80;
/** Foto paling lama 5 hari kalender (WIB) sebelum diinput ke SurePath. */
export const MAX_PHOTO_AGE_DAYS = 5;
export const MAX_FUTURE_DAYS = 1;
export const GPS_MAX_SPREAD_KM = 1;

export type RuleCode =
  | 'DUP_OTHER_VEHICLE' | 'DUP_CLAIM' | 'PLATE_MISMATCH' | 'CHASSIS_MISMATCH' | 'DIFFERENT_VEHICLE_CLEAR' | 'AI_METADATA'
  | 'SLOT_MISSING' | 'WRONG_PHOTO' | 'UNUSABLE_CLEAR' | 'UNUSABLE_POSSIBLE'
  | 'PLATE_NEAR' | 'PLATE_UNREADABLE' | 'CHASSIS_UNREADABLE' | 'COLOR_MISMATCH' | 'MAKE_MISMATCH' | 'DIFFERENT_VEHICLE_POSSIBLE'
  | 'DAMAGE_LIGHT' | 'DAMAGE_MEDIUM' | 'DAMAGE_HEAVY'
  | 'EDIT_SOFTWARE' | 'EDITED_CLEAR' | 'EDITED_POSSIBLE'
  | 'AI_IMAGE_CLEAR' | 'AI_IMAGE_POSSIBLE'
  | 'SCREEN_CLEAR' | 'SCREEN_POSSIBLE' | 'SCREENSHOT_NAME' | 'DOWNLOADED_CLEAR' | 'DOWNLOADED_POSSIBLE' | 'NON_CAMERA_FORMAT'
  | 'PHOTO_TOO_OLD' | 'PHOTO_FUTURE_DATE' | 'NO_TIMESTAMP'
  | 'GPS_SPREAD' | 'LOCATION_CLEAR' | 'LOCATION_POSSIBLE'
  | 'DUP_IN_SET' | 'DUP_SAME_VEHICLE';

export type RuleGroup = 'TOLAK' | 'SLOT_KUALITAS' | 'IDENTITAS' | 'KERUSAKAN' | 'EDIT' | 'AI' | 'SUMBER' | 'TANGGAL' | 'LOKASI' | 'DUPLIKAT';

export interface Rule {
  group: RuleGroup;
  /** Potongan (negatif), 0 = hanya catatan, 'TOLAK' = skor 0. */
  points: number | 'TOLAK';
  /** Dihitung per apa. */
  per: 'pengajuan' | 'slot' | 'foto' | 'kerusakan';
  label: string;
}

export const RULES: Record<RuleCode, Rule> = {
  DUP_OTHER_VEHICLE: { group: 'TOLAK', points: 'TOLAK', per: 'foto', label: 'Foto sama dengan foto kendaraan lain (plat berbeda) yang pernah diunggah ke SurePath' },
  DUP_CLAIM: { group: 'TOLAK', points: 'TOLAK', per: 'foto', label: 'Foto sama dengan foto klaim di SurePath' },
  PLATE_MISMATCH: { group: 'TOLAK', points: 'TOLAK', per: 'pengajuan', label: 'Plat nomor di foto berbeda dengan STNK' },
  CHASSIS_MISMATCH: { group: 'TOLAK', points: 'TOLAK', per: 'pengajuan', label: 'Nomor rangka di foto berbeda dengan STNK' },
  DIFFERENT_VEHICLE_CLEAR: { group: 'TOLAK', points: 'TOLAK', per: 'pengajuan', label: 'Foto jelas memperlihatkan kendaraan yang berbeda' },
  AI_METADATA: { group: 'TOLAK', points: 'TOLAK', per: 'foto', label: 'Data berkas menandai gambar dibuat atau diubah AI' },

  SLOT_MISSING: { group: 'SLOT_KUALITAS', points: -20, per: 'slot', label: 'Foto wajib tidak ada' },
  WRONG_PHOTO: { group: 'SLOT_KUALITAS', points: -20, per: 'foto', label: 'Bukan foto kendaraan atau sudut tidak sesuai slot' },
  UNUSABLE_CLEAR: { group: 'SLOT_KUALITAS', points: -10, per: 'foto', label: 'Foto tidak layak (buram, gelap, terpotong): jelas' },
  UNUSABLE_POSSIBLE: { group: 'SLOT_KUALITAS', points: -3, per: 'foto', label: 'Foto kurang layak (buram, gelap, terpotong): mungkin' },

  PLATE_NEAR: { group: 'IDENTITAS', points: -10, per: 'pengajuan', label: 'Plat terbaca beda satu karakter dengan STNK' },
  PLATE_UNREADABLE: { group: 'IDENTITAS', points: -15, per: 'pengajuan', label: 'Plat tidak terbaca di foto depan maupun belakang' },
  CHASSIS_UNREADABLE: { group: 'IDENTITAS', points: -5, per: 'pengajuan', label: 'Nomor rangka tidak terbaca di foto nomor rangka' },
  COLOR_MISMATCH: { group: 'IDENTITAS', points: -40, per: 'pengajuan', label: 'Warna bodi di foto berbeda dengan STNK' },
  MAKE_MISMATCH: { group: 'IDENTITAS', points: -40, per: 'pengajuan', label: 'Merek di foto berbeda dengan STNK' },
  DIFFERENT_VEHICLE_POSSIBLE: { group: 'IDENTITAS', points: -30, per: 'pengajuan', label: 'Foto mungkin memperlihatkan kendaraan yang berbeda' },

  DAMAGE_LIGHT: { group: 'KERUSAKAN', points: -2, per: 'kerusakan', label: 'Kerusakan ringan (baret, lecet, penyok kecil)' },
  DAMAGE_MEDIUM: { group: 'KERUSAKAN', points: -5, per: 'kerusakan', label: 'Kerusakan sedang (penyok jelas, retak)' },
  DAMAGE_HEAVY: { group: 'KERUSAKAN', points: -15, per: 'kerusakan', label: 'Kerusakan berat (panel rusak parah, kaca pecah, bagian hilang)' },

  EDIT_SOFTWARE: { group: 'EDIT', points: -30, per: 'foto', label: 'Data berkas mencatat aplikasi edit foto' },
  EDITED_CLEAR: { group: 'EDIT', points: -40, per: 'foto', label: 'Tanda foto diedit: jelas' },
  EDITED_POSSIBLE: { group: 'EDIT', points: -15, per: 'foto', label: 'Tanda foto diedit: mungkin' },

  AI_IMAGE_CLEAR: { group: 'AI', points: -60, per: 'foto', label: 'Tanda gambar buatan AI: jelas' },
  AI_IMAGE_POSSIBLE: { group: 'AI', points: -25, per: 'foto', label: 'Tanda gambar buatan AI: mungkin' },

  SCREEN_CLEAR: { group: 'SUMBER', points: -60, per: 'foto', label: 'Foto dari layar atau tangkapan layar: jelas' },
  SCREEN_POSSIBLE: { group: 'SUMBER', points: -25, per: 'foto', label: 'Foto dari layar atau tangkapan layar: mungkin' },
  SCREENSHOT_NAME: { group: 'SUMBER', points: -60, per: 'foto', label: 'Nama berkas menunjukkan tangkapan layar' },
  DOWNLOADED_CLEAR: { group: 'SUMBER', points: -60, per: 'foto', label: 'Foto unduhan internet (watermark, brosur): jelas' },
  DOWNLOADED_POSSIBLE: { group: 'SUMBER', points: -25, per: 'foto', label: 'Foto unduhan internet: mungkin' },
  NON_CAMERA_FORMAT: { group: 'SUMBER', points: -20, per: 'foto', label: 'Format berkas asli bukan foto kamera (PNG, WEBP, GIF)' },

  PHOTO_TOO_OLD: { group: 'TANGGAL', points: -25, per: 'foto', label: `Tanggal foto lebih dari ${MAX_PHOTO_AGE_DAYS} hari sebelum diinput (data berkas, nama berkas, atau cap tanggal)` },
  PHOTO_FUTURE_DATE: { group: 'TANGGAL', points: -25, per: 'foto', label: 'Tanggal foto lebih dari 1 hari sesudah diinput' },
  NO_TIMESTAMP: { group: 'TANGGAL', points: -5, per: 'foto', label: 'Tidak ada tanggal foto sama sekali (data berkas, nama berkas, cap tanggal)' },

  GPS_SPREAD: { group: 'LOKASI', points: -30, per: 'pengajuan', label: `Lokasi GPS antar foto berjauhan lebih dari ${GPS_MAX_SPREAD_KM} km` },
  LOCATION_CLEAR: { group: 'LOKASI', points: -20, per: 'pengajuan', label: 'Latar antar foto jelas berbeda lokasi atau waktu' },
  LOCATION_POSSIBLE: { group: 'LOKASI', points: -10, per: 'pengajuan', label: 'Latar antar foto mungkin berbeda lokasi atau waktu' },

  DUP_IN_SET: { group: 'DUPLIKAT', points: -30, per: 'foto', label: 'Foto yang sama dipakai untuk dua slot' },
  DUP_SAME_VEHICLE: { group: 'DUPLIKAT', points: 0, per: 'foto', label: 'Foto sama dengan foto kendaraan yang sama di order lain (dicatat saja)' },
};

/** Batas total potongan per kelompok. */
export const GROUP_CAPS: Partial<Record<RuleGroup | 'NO_TIMESTAMP', number>> = {
  KERUSAKAN: 45,
  NO_TIMESTAMP: 20,
};

export type DuplicateKind = 'NONE' | 'OTHER_VEHICLE' | 'CLAIM' | 'SAME_VEHICLE';

export interface ScoringPhoto {
  slot: SurveySlot;
  /** null = AI belum/gagal membaca foto ini. */
  read: PhotoRead | null;
  meta: PhotoMeta;
  duplicate: { kind: DuplicateKind; similarity?: number };
  /** Slot lain di pengajuan yang sama yang fotonya identik. */
  sameAsSlot?: SurveySlot | null;
}

export interface ScoringInput {
  photos: ScoringPhoto[];
  requiredSlots: SurveySlot[];
  expected: { plate: string | null; chassis: string | null; color: string | null; make: string | null };
  /** null = tidak dibaca (kurang dari 2 foto luar) atau AI gagal. */
  setRead: SetRead | null;
  /** Waktu foto diinput ke SurePath (ISO). Patokan aturan 5 hari. */
  referenceTime: string;
}

export interface Deduction {
  code: RuleCode;
  label: string;
  /** Poin yang benar-benar dipotong (negatif atau 0). TOLAK = null. */
  points: number | null;
  hard: boolean;
  slot: SurveySlot | null;
  detail: string;
}

export type ScoreStatus = 'LOLOS' | 'DITOLAK' | 'BELUM_DAPAT_DINILAI';

export interface ScoreResult {
  version: string;
  threshold: number;
  score: number;
  status: ScoreStatus;
  deductions: Deduction[];
  missingSlots: SurveySlot[];
  unreadSlots: SurveySlot[];
  referenceTime: string;
  summary: string;
}

// ── Bantuan tanggal (hari kalender WIB) ──────────────────────────────────────

const WIB_MS = 7 * 3_600_000;
function wibDayNumber(iso: string): number | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.floor((t + WIB_MS) / 86_400_000);
}
function wibDateLabel(iso: string): string {
  const d = new Date(Date.parse(iso) + WIB_MS);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

const LEVEL_RANK: Record<Level, number> = { TIDAK: 0, MUNGKIN: 1, JELAS: 2 };
const slotOrder = (s: SurveySlot) => ALL_SLOTS.indexOf(s);
const damageKey = (part: string) => part.toLowerCase().replace(/[^a-z]/g, '');

// ── Hitung skor ──────────────────────────────────────────────────────────────

export function computeScore(input: ScoringInput): ScoreResult {
  const deductions: Deduction[] = [];
  const capUsed = new Map<string, number>();

  const add = (code: RuleCode, slot: SurveySlot | null, detail: string) => {
    const rule = RULES[code];
    if (rule.points === 'TOLAK') {
      deductions.push({ code, label: rule.label, points: null, hard: true, slot, detail });
      return;
    }
    let pts = rule.points;
    const capKey = code === 'NO_TIMESTAMP' ? 'NO_TIMESTAMP' : rule.group;
    const cap = GROUP_CAPS[capKey as keyof typeof GROUP_CAPS];
    if (cap !== undefined && pts < 0) {
      const used = capUsed.get(capKey) ?? 0;
      const allowed = Math.max(0, cap - used);
      const take = Math.min(allowed, -pts);
      capUsed.set(capKey, used + take);
      if (take < -pts) detail = `${detail}${detail ? ' ' : ''}(batas potongan ${cap} poin tercapai)`;
      pts = -take;
    }
    deductions.push({ code, label: rule.label, points: pts === 0 ? 0 : pts, hard: false, slot, detail });
  };

  const photos = [...input.photos].sort((a, b) => slotOrder(a.slot) - slotOrder(b.slot));
  const present = new Set(photos.map((p) => p.slot));
  const missingSlots = input.requiredSlots.filter((s) => !present.has(s)).sort((a, b) => slotOrder(a) - slotOrder(b));
  const unreadSlots = photos.filter((p) => !p.read).map((p) => p.slot);
  const refDay = wibDayNumber(input.referenceTime);

  // 1. Slot
  for (const s of missingSlots) add('SLOT_MISSING', s, `Slot ${SLOT_LABEL[s]} belum diisi.`);

  // 2. Per foto: berkas, tanggal, duplikat, temuan AI
  for (const p of photos) {
    const label = SLOT_LABEL[p.slot];
    const m = p.meta;

    if (m.aiMarkers.length > 0) add('AI_METADATA', p.slot, `${label}: penanda ${m.aiMarkers.slice(0, 3).join(', ')}.`);
    if (p.duplicate.kind === 'OTHER_VEHICLE') add('DUP_OTHER_VEHICLE', p.slot, `${label}: kemiripan ${p.duplicate.similarity ?? '-'}%.`);
    if (p.duplicate.kind === 'CLAIM') add('DUP_CLAIM', p.slot, `${label}: kemiripan ${p.duplicate.similarity ?? '-'}%.`);
    if (p.duplicate.kind === 'SAME_VEHICLE') add('DUP_SAME_VEHICLE', p.slot, `${label}: foto pernah dipakai untuk plat yang sama.`);
    if (p.sameAsSlot) add('DUP_IN_SET', p.slot, `${label} sama dengan foto ${SLOT_LABEL[p.sameAsSlot]}.`);

    if (isEditorSoftware(m.software)) add('EDIT_SOFTWARE', p.slot, `${label}: ${m.software}.`);
    if (isScreenshotFileName(m.fileName)) add('SCREENSHOT_NAME', p.slot, `${label}: nama berkas "${m.fileName}".`);
    if (m.originalMime && /png|webp|gif|bmp/.test(m.originalMime)) add('NON_CAMERA_FORMAT', p.slot, `${label}: ${m.originalMime}.`);

    // Tanggal: data berkas, nama berkas, cap tanggal di foto. Satu potongan per foto.
    const dates: Array<{ src: string; iso: string }> = [];
    if (m.takenAt) dates.push({ src: 'data berkas', iso: m.takenAt });
    const fromName = dateFromFileName(m.fileName);
    if (fromName) dates.push({ src: 'nama berkas', iso: fromName });
    const fromStamp = dateFromStampText(p.read?.stampDate ?? null);
    if (fromStamp) dates.push({ src: 'cap tanggal di foto', iso: fromStamp });
    if (dates.length === 0) {
      // Foto yang belum dibaca AI mungkin punya cap tanggal: jangan dipotong dulu.
      if (p.read) add('NO_TIMESTAMP', p.slot, `${label}: tidak ada tanggal di data berkas, nama berkas, maupun cap foto.`);
    } else if (refDay !== null) {
      const old = dates.find((d) => { const n = wibDayNumber(d.iso); return n !== null && refDay - n > MAX_PHOTO_AGE_DAYS; });
      const future = dates.find((d) => { const n = wibDayNumber(d.iso); return n !== null && n - refDay > MAX_FUTURE_DAYS; });
      if (old) add('PHOTO_TOO_OLD', p.slot, `${label}: ${old.src} ${wibDateLabel(old.iso)}, diinput ${wibDateLabel(input.referenceTime)}.`);
      else if (future) add('PHOTO_FUTURE_DATE', p.slot, `${label}: ${future.src} ${wibDateLabel(future.iso)}, diinput ${wibDateLabel(input.referenceTime)}.`);
    }

    const r = p.read;
    if (!r) continue;
    const wrong = p.slot === 'chassis' ? !r.angleMatches : (!r.isVehiclePhoto || !r.angleMatches);
    if (wrong) add('WRONG_PHOTO', p.slot, `${label}: terlihat ${r.detectedAngle || 'gambar lain'}.`);
    if (r.unusable === 'JELAS') add('UNUSABLE_CLEAR', p.slot, `${label}: ${r.unusableReason || 'tidak layak'}.`);
    else if (r.unusable === 'MUNGKIN') add('UNUSABLE_POSSIBLE', p.slot, `${label}: ${r.unusableReason || 'kurang layak'}.`);
    if (r.edited === 'JELAS') add('EDITED_CLEAR', p.slot, `${label}: ${r.editedEvidence}`);
    else if (r.edited === 'MUNGKIN') add('EDITED_POSSIBLE', p.slot, `${label}: ${r.editedEvidence}`);
    if (r.aiGenerated === 'JELAS') add('AI_IMAGE_CLEAR', p.slot, `${label}: ${r.aiGeneratedEvidence}`);
    else if (r.aiGenerated === 'MUNGKIN') add('AI_IMAGE_POSSIBLE', p.slot, `${label}: ${r.aiGeneratedEvidence}`);
    if (r.screenPhoto === 'JELAS') add('SCREEN_CLEAR', p.slot, `${label}: ${r.screenPhotoEvidence}`);
    else if (r.screenPhoto === 'MUNGKIN') add('SCREEN_POSSIBLE', p.slot, `${label}: ${r.screenPhotoEvidence}`);
    if (r.downloaded === 'JELAS') add('DOWNLOADED_CLEAR', p.slot, `${label}: ${r.downloadedEvidence}`);
    else if (r.downloaded === 'MUNGKIN') add('DOWNLOADED_POSSIBLE', p.slot, `${label}: ${r.downloadedEvidence}`);
  }

  // 3. Identitas: plat, rangka, warna, merek
  const read = photos.filter((p) => p.read) as Array<ScoringPhoto & { read: PhotoRead }>;
  const plateResults = read.filter((p) => p.read.plateText).map((p) => ({ p, res: comparePlate(p.read.plateText, input.expected.plate) }));
  const mismatchPlate = plateResults.find((x) => x.res === 'BEDA');
  if (mismatchPlate) {
    add('PLATE_MISMATCH', mismatchPlate.p.slot, `Terbaca ${normalizeIdText(mismatchPlate.p.read.plateText)}, STNK ${normalizeIdText(input.expected.plate)}.`);
  } else if (normalizeIdText(input.expected.plate)) {
    const has = (r: MatchResult) => plateResults.some((x) => x.res === r);
    const plateSlotsRead = read.some((p) => p.slot === 'front' || p.slot === 'back');
    if (!has('COCOK') && has('MIRIP')) {
      const near = plateResults.find((x) => x.res === 'MIRIP')!;
      add('PLATE_NEAR', near.p.slot, `Terbaca ${normalizeIdText(near.p.read.plateText)}, STNK ${normalizeIdText(input.expected.plate)}.`);
    } else if (!has('COCOK') && plateSlotsRead) {
      add('PLATE_UNREADABLE', null, 'Plat tidak terbaca utuh di foto mana pun.');
    }
  }

  const chassisResults = read.filter((p) => p.read.chassisText).map((p) => ({ p, res: compareChassis(p.read.chassisText, input.expected.chassis) }));
  const mismatchChassis = chassisResults.find((x) => x.res === 'BEDA');
  if (mismatchChassis) {
    add('CHASSIS_MISMATCH', mismatchChassis.p.slot, `Terbaca ${normalizeIdText(mismatchChassis.p.read.chassisText)}, STNK ${normalizeIdText(input.expected.chassis)}.`);
  } else if (normalizeIdText(input.expected.chassis) && read.some((p) => p.slot === 'chassis')
      && !chassisResults.some((x) => x.res === 'COCOK' || x.res === 'MIRIP')) {
    add('CHASSIS_UNREADABLE', 'chassis', 'Nomor rangka tidak terbaca utuh.');
  }

  const exterior = read.filter((p) => EXTERIOR_SLOTS.includes(p.slot));
  const expColor = colorGroupOf(input.expected.color);
  if (expColor) {
    const colored = exterior.filter((p) => p.read.bodyColor);
    const off = colored.filter((p) => p.read.bodyColor !== expColor);
    if (off.length >= 2 && off.length * 2 > colored.length) {
      add('COLOR_MISMATCH', null, `Terlihat ${off.map((p) => p.read.bodyColor).join('/')}, STNK ${input.expected.color} (${expColor}).`);
    }
  }
  if (input.expected.make) {
    const judged = exterior.map((p) => ({ p, res: compareMake(p.read.make, input.expected.make) })).filter((x) => x.res !== null);
    const off = judged.filter((x) => x.res === 'BEDA');
    if (off.length >= 2 && off.length * 2 > judged.length) {
      add('MAKE_MISMATCH', null, `Terlihat ${off.map((x) => x.p.read.make).join('/')}, STNK ${input.expected.make}.`);
    }
  }

  // 4. Konsistensi antar foto
  if (input.setRead) {
    if (input.setRead.differentVehicle === 'JELAS') add('DIFFERENT_VEHICLE_CLEAR', null, input.setRead.differentVehicleEvidence);
    else if (input.setRead.differentVehicle === 'MUNGKIN') add('DIFFERENT_VEHICLE_POSSIBLE', null, input.setRead.differentVehicleEvidence);
    if (input.setRead.differentLocation === 'JELAS') add('LOCATION_CLEAR', null, input.setRead.differentLocationEvidence);
    else if (input.setRead.differentLocation === 'MUNGKIN') add('LOCATION_POSSIBLE', null, input.setRead.differentLocationEvidence);
  }
  const gpsPoints: GeoPoint[] = photos.map((p) => p.meta.gps).filter((g): g is GeoPoint => g !== null);
  const spread = maxSpreadKm(gpsPoints);
  if (spread !== null && spread > GPS_MAX_SPREAD_KM) add('GPS_SPREAD', null, `Jarak terjauh ${spread} km.`);

  // 5. Kerusakan: satu bagian + tingkat dihitung sekali walau terlihat di beberapa foto.
  const seen = new Set<string>();
  const damages = read.flatMap((p) => p.read.damages.map((d) => ({ ...d, slot: p.slot })))
    .sort((a, b) => {
      const sev = { BERAT: 0, SEDANG: 1, RINGAN: 2 } as const;
      return sev[a.severity] - sev[b.severity] || damageKey(a.part).localeCompare(damageKey(b.part)) || slotOrder(a.slot) - slotOrder(b.slot);
    });
  for (const d of damages) {
    const key = `${damageKey(d.part)}|${d.severity}`;
    if (!damageKey(d.part) || seen.has(key)) continue;
    seen.add(key);
    const code: RuleCode = d.severity === 'BERAT' ? 'DAMAGE_HEAVY' : d.severity === 'SEDANG' ? 'DAMAGE_MEDIUM' : 'DAMAGE_LIGHT';
    add(code, d.slot, `${d.part}${d.description ? `: ${d.description}` : ''}`);
  }

  // 6. Skor dan status
  const hard = deductions.some((d) => d.hard);
  const total = deductions.reduce((s, d) => s + (d.points ?? 0), 0);
  const score = hard ? 0 : Math.max(0, 100 + total);
  const exteriorCount = photos.filter((p) => EXTERIOR_SLOTS.includes(p.slot)).length;
  const incomplete = unreadSlots.length > 0 || (input.setRead === null && exteriorCount >= 2);
  let status: ScoreStatus;
  if (hard || score < PASS_THRESHOLD) status = 'DITOLAK';
  else if (incomplete) status = 'BELUM_DAPAT_DINILAI';
  else status = 'LOLOS';

  const summary = status === 'LOLOS'
    ? `Skor ${score} dari 100. Lolos (batas ${PASS_THRESHOLD}).`
    : status === 'DITOLAK'
      ? hard
        ? `Ditolak: ${deductions.find((d) => d.hard)!.label.toLowerCase()}.`
        : `Skor ${score} dari 100, di bawah batas ${PASS_THRESHOLD}. Ditolak.`
      : `Skor sementara ${score}. Sebagian foto belum bisa dibaca AI, ulangi pemeriksaan.`;

  return {
    version: SCORING_VERSION,
    threshold: PASS_THRESHOLD,
    score,
    status,
    deductions,
    missingSlots,
    unreadSlots,
    referenceTime: input.referenceTime,
    summary,
  };
}

/** Bandingkan dua tingkat (untuk tes dan panel). */
export function levelAtLeast(a: Level, b: Level): boolean {
  return LEVEL_RANK[a] >= LEVEL_RANK[b];
}
