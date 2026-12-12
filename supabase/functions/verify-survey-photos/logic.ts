// verify-survey-photos/logic.ts — aturan murni verifikasi foto survei.
//
// Tidak memakai API Deno/Node, jadi bisa diuji dengan vitest/bun dari
// services/__tests__/surveyPhotoVerification.test.ts dan dipakai apa adanya
// oleh edge function index.ts.
//
// Prinsip (arahan pemilik, 15 Des 2026):
//   - AI TIDAK PERNAH menolak nasabah. Hasilnya hanya "LOLOS" atau
//     "PERLU_CEK" (per foto) dan "LOLOS" atau "PERLU_CEK_UNDERWRITER"
//     (keseluruhan). Keputusan menolak selalu oleh manusia.
//   - Gagal baca AI tidak pernah dianggap lolos (fail-closed ke manusia).

export type SurveySlot = 'front' | 'back' | 'right' | 'left' | 'interior';

export const SURVEY_SLOTS: SurveySlot[] = ['front', 'back', 'right', 'left', 'interior'];

export const SLOT_LABEL: Record<SurveySlot, string> = {
  front: 'Depan Serong',
  back: 'Belakang Serong',
  right: 'Sisi Kanan',
  left: 'Sisi Kiri',
  interior: 'Dashboard',
};

/** Yang harus terlihat di tiap slot — dipakai prompt dan panel admin. */
export const SLOT_EXPECTATION: Record<SurveySlot, string> = {
  front: 'mobil dari depan serong (sudut depan kiri atau kanan), bumper depan, lampu depan dan plat nomor depan terlihat',
  back: 'mobil dari belakang serong (sudut belakang kiri atau kanan), bumper belakang, lampu belakang dan plat nomor belakang terlihat',
  right: 'sisi kanan mobil utuh dari depan sampai belakang (pintu kanan, spion kanan, velg kanan)',
  left: 'sisi kiri mobil utuh dari depan sampai belakang (pintu kiri, spion kiri, velg kiri)',
  interior: 'interior kabin dari kursi pengemudi: dashboard, setir, panel instrumen/odometer',
};

export type PhotoStatus = 'LOLOS' | 'PERLU_CEK';
export type OverallStatus = 'LOLOS' | 'PERLU_CEK_UNDERWRITER';
export type MatchResult = 'COCOK' | 'MIRIP' | 'BEDA' | 'TIDAK_TERBACA' | 'TIDAK_ADA_DATA';
export type DamageSeverity = 'RINGAN' | 'SEDANG' | 'BERAT';

export interface DamageItem {
  part: string;
  severity: DamageSeverity;
  description: string;
}

/** Hasil baca model vision untuk satu foto, sudah dinormalisasi. */
export interface PhotoAiRead {
  isVehiclePhoto: boolean;
  angleMatches: boolean;
  detectedAngle: string;
  blurry: boolean;
  tooDark: boolean;
  cropped: boolean;
  plateText: string | null;
  chassisText: string | null;
  damages: DamageItem[];
  isScreenPhoto: boolean;
  isEdited: boolean;
  isAiGenerated: boolean;
  isStockOrDownloaded: boolean;
  notes: string[];
}

export interface PhotoExif {
  /** Dilaporkan perangkat pengunggah (dibaca dari berkas asli sebelum kompresi). */
  takenAt: string | null;
  software: string | null;
  device: string | null;
  source: 'DEVICE_REPORTED' | 'NONE';
}

export interface PhotoDuplicate {
  isDuplicate: boolean;
  /** Order lain (sp_policy_orders.id) atau klaim yang memakai foto serupa. */
  matchedSourceType?: 'CLAIM' | 'SURVEY';
  matchedSourceId?: string;
  similarity?: number;
}

export interface PhotoVerification {
  slot: SurveySlot;
  label: string;
  path: string;
  status: PhotoStatus;
  reasons: string[];
  /** Catatan yang tidak membuat foto gagal (mis. baret ringan dicatat). */
  notes: string[];
  ai: PhotoAiRead | null;
  exif: PhotoExif;
  duplicate: PhotoDuplicate;
  plateMatch: MatchResult;
  chassisMatch: MatchResult;
}

export interface OverallVerification {
  status: OverallStatus;
  reasons: string[];
  missingSlots: SurveySlot[];
  plate: { expected: string | null; read: string | null; result: MatchResult };
  chassis: { expected: string | null; read: string | null; result: MatchResult };
  damages: Array<DamageItem & { slot: SurveySlot }>;
  counts: { total: number; lolos: number; perluCek: number };
}

// ── Pembacaan teks ───────────────────────────────────────────────────────────

/** "B 1234 ABC" / "b-1234-abc" → "B1234ABC". */
export function normalizeIdText(s: string | null | undefined): string {
  return String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Plat yang terbaca vs plat di STNK. Satu karakter beda (salah baca 8/B, 0/D)
 * dianggap MIRIP, bukan BEDA — tetap dicatat, tetapi tidak membuat foto gagal.
 */
export function comparePlate(read: string | null | undefined, expected: string | null | undefined): MatchResult {
  const e = normalizeIdText(expected);
  if (!e) return 'TIDAK_ADA_DATA';
  const r = normalizeIdText(read);
  if (r.length < 3) return 'TIDAK_TERBACA';
  if (r === e) return 'COCOK';
  if (levenshtein(r, e) <= 1) return 'MIRIP';
  return 'BEDA';
}

/**
 * Nomor rangka jarang terlihat utuh di foto. Hanya dibandingkan bila terbaca
 * minimal 6 karakter; potongan yang cocok dengan bagian mana pun dari nomor
 * di STNK dianggap COCOK, selisih ≤ 2 karakter MIRIP.
 */
export function compareChassis(read: string | null | undefined, expected: string | null | undefined): MatchResult {
  const e = normalizeIdText(expected);
  if (!e) return 'TIDAK_ADA_DATA';
  const r = normalizeIdText(read);
  if (r.length < 6) return 'TIDAK_TERBACA';
  if (r === e || e.includes(r)) return 'COCOK';
  if (levenshtein(r, e) <= 2) return 'MIRIP';
  // Potongan: bandingkan dengan jendela sepanjang r di nomor STNK.
  if (r.length < e.length) {
    for (let i = 0; i + r.length <= e.length; i++) {
      if (levenshtein(r, e.slice(i, i + r.length)) <= 1) return 'MIRIP';
    }
  }
  return 'BEDA';
}

// ── Tanggal foto ─────────────────────────────────────────────────────────────

export const EXIF_MAX_AGE_DAYS = 14;

/**
 * Tanggal ambil foto (dilaporkan perangkat) dibanding tanggal order. Lebih
 * dari 14 hari sebelum order, atau lebih dari 1 hari sesudahnya, ditandai.
 * Tanpa EXIF tidak ditandai: banyak HP dan aplikasi chat membuang EXIF.
 */
export function checkExifDate(takenAt: string | null | undefined, orderCreatedAt: string | null | undefined): string | null {
  if (!takenAt || !orderCreatedAt) return null;
  const t = Date.parse(takenAt);
  const o = Date.parse(orderCreatedAt);
  if (!Number.isFinite(t) || !Number.isFinite(o)) return null;
  const days = (o - t) / 86_400_000;
  if (days > EXIF_MAX_AGE_DAYS) {
    return `Foto diambil ${Math.floor(days)} hari sebelum order (menurut data perangkat).`;
  }
  if (days < -1) {
    return 'Tanggal foto di data perangkat lebih baru dari tanggal order; jam perangkat mungkin salah atau data diubah.';
  }
  return null;
}

const EDITOR_PATTERN = /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|pixlr|affinity|meitu|remini|vsco|fotor|airbrush/i;

export function editingSoftwareFlag(software: string | null | undefined): string | null {
  if (!software) return null;
  return EDITOR_PATTERN.test(software) ? `Data foto mencatat aplikasi edit (${software.slice(0, 60)}).` : null;
}

// ── Keputusan per foto ───────────────────────────────────────────────────────

export interface PhotoVerdictInput {
  slot: SurveySlot;
  ai: PhotoAiRead | null;
  exif: PhotoExif;
  duplicate: PhotoDuplicate;
  orderCreatedAt: string | null;
  expectedPlate: string | null;
  expectedChassis: string | null;
}

export function buildPhotoVerdict(input: PhotoVerdictInput): Pick<PhotoVerification, 'status' | 'reasons' | 'notes' | 'plateMatch' | 'chassisMatch'> {
  const { slot, ai, exif, duplicate } = input;
  const reasons: string[] = [];
  const notes: string[] = [];

  if (duplicate.isDuplicate) {
    reasons.push(duplicate.matchedSourceType === 'CLAIM'
      ? 'Foto sangat mirip dengan foto di klaim lain.'
      : 'Foto sangat mirip dengan foto survei order lain.');
  }

  const exifDate = checkExifDate(exif.takenAt, input.orderCreatedAt);
  if (exifDate) reasons.push(exifDate);
  const editor = editingSoftwareFlag(exif.software);
  if (editor) reasons.push(editor);

  if (!ai) {
    reasons.push('AI tidak dapat membaca foto ini; perlu dicek manual.');
    return { status: 'PERLU_CEK', reasons, notes, plateMatch: 'TIDAK_TERBACA', chassisMatch: 'TIDAK_TERBACA' };
  }

  if (!ai.isVehiclePhoto) reasons.push('Foto tidak menampilkan kendaraan.');
  else if (!ai.angleMatches) {
    reasons.push(`Sudut foto tidak sesuai: diminta ${SLOT_LABEL[slot]}, terlihat ${ai.detectedAngle || 'sudut lain'}.`);
  }
  if (ai.blurry) reasons.push('Foto buram.');
  if (ai.tooDark) reasons.push('Foto terlalu gelap.');
  if (ai.cropped) reasons.push('Kendaraan terpotong, bagian yang diminta tidak utuh.');
  if (ai.isScreenPhoto) reasons.push('Terlihat seperti foto dari layar atau tangkapan layar.');
  if (ai.isEdited) reasons.push('Ada tanda foto diedit.');
  if (ai.isAiGenerated) reasons.push('Ada tanda gambar buatan AI.');
  if (ai.isStockOrDownloaded) reasons.push('Terlihat seperti foto unduhan internet, bukan foto langsung.');

  for (const d of ai.damages) {
    const text = `${d.part}: ${d.description}`.slice(0, 160);
    if (d.severity === 'BERAT') reasons.push(`Kerusakan berat terlihat (${text}).`);
    else notes.push(`Kerusakan ${d.severity === 'SEDANG' ? 'sedang' : 'ringan'} dicatat (${text}).`);
  }

  const plateMatch = comparePlate(ai.plateText, input.expectedPlate);
  const chassisMatch = compareChassis(ai.chassisText, input.expectedChassis);
  if (plateMatch === 'BEDA') {
    reasons.push(`Plat terbaca ${normalizeIdText(ai.plateText)}, berbeda dengan STNK ${normalizeIdText(input.expectedPlate)}.`);
  } else if (plateMatch === 'MIRIP') {
    notes.push(`Plat terbaca ${normalizeIdText(ai.plateText)}, hampir sama dengan STNK (beda 1 karakter).`);
  }
  if (chassisMatch === 'BEDA') {
    reasons.push(`Nomor rangka terbaca ${normalizeIdText(ai.chassisText)}, berbeda dengan STNK.`);
  } else if (chassisMatch === 'MIRIP') {
    notes.push('Nomor rangka terbaca hampir sama dengan STNK.');
  }

  return { status: reasons.length > 0 ? 'PERLU_CEK' : 'LOLOS', reasons, notes, plateMatch, chassisMatch };
}

// ── Keputusan keseluruhan ────────────────────────────────────────────────────

const MATCH_RANK: Record<MatchResult, number> = { TIDAK_ADA_DATA: 0, TIDAK_TERBACA: 1, MIRIP: 2, COCOK: 3, BEDA: 4 };

/** Hasil plat/rangka terkuat di semua foto: satu BEDA menang; lalu COCOK. */
function strongestMatch(results: MatchResult[]): MatchResult {
  return results.reduce<MatchResult>((acc, r) => (MATCH_RANK[r] > MATCH_RANK[acc] ? r : acc), 'TIDAK_ADA_DATA');
}

export interface OverallInput {
  photos: PhotoVerification[];
  requiredSlots: SurveySlot[];
  expectedPlate: string | null;
  expectedChassis: string | null;
}

export function buildOverall(input: OverallInput): OverallVerification {
  const { photos } = input;
  const present = new Set(photos.map((p) => p.slot));
  const missingSlots = input.requiredSlots.filter((s) => !present.has(s));
  const reasons: string[] = [];

  if (missingSlots.length > 0) {
    reasons.push(`Foto wajib belum ada: ${missingSlots.map((s) => SLOT_LABEL[s]).join(', ')}.`);
  }
  for (const p of photos) {
    if (p.status === 'PERLU_CEK') reasons.push(`${p.label}: ${p.reasons[0] ?? 'perlu dicek'}`);
  }

  const plateResult = strongestMatch(photos.map((p) => p.plateMatch));
  const chassisResult = strongestMatch(photos.map((p) => p.chassisMatch));
  const plateRead = photos.find((p) => p.plateMatch === plateResult && p.ai?.plateText)?.ai?.plateText ?? null;
  const chassisRead = photos.find((p) => p.chassisMatch === chassisResult && p.ai?.chassisText)?.ai?.chassisText ?? null;

  // Plat wajib terbaca di setidaknya satu foto depan/belakang bila STNK punya plat.
  const hasPlateSlot = photos.some((p) => (p.slot === 'front' || p.slot === 'back') && p.ai);
  if (normalizeIdText(input.expectedPlate) && hasPlateSlot
      && (plateResult === 'TIDAK_TERBACA' || plateResult === 'TIDAK_ADA_DATA')) {
    reasons.push('Plat nomor tidak terbaca di foto depan maupun belakang.');
  }

  const damages = photos.flatMap((p) => (p.ai?.damages ?? []).map((d) => ({ ...d, slot: p.slot })));
  const lolos = photos.filter((p) => p.status === 'LOLOS').length;

  return {
    status: reasons.length === 0 && photos.length > 0 ? 'LOLOS' : 'PERLU_CEK_UNDERWRITER',
    reasons: photos.length === 0 && reasons.length === 0 ? ['Belum ada foto survei.'] : reasons,
    missingSlots,
    plate: { expected: input.expectedPlate ? normalizeIdText(input.expectedPlate) : null, read: plateRead ? normalizeIdText(plateRead) : null, result: plateResult },
    chassis: { expected: input.expectedChassis ? normalizeIdText(input.expectedChassis) : null, read: chassisRead ? normalizeIdText(chassisRead) : null, result: chassisResult },
    damages,
    counts: { total: photos.length, lolos, perluCek: photos.length - lolos },
  };
}

// ── Normalisasi keluaran model ───────────────────────────────────────────────

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '');
const bool = (v: unknown): boolean => v === true || v === 'true';

function normalizeSeverity(v: unknown): DamageSeverity {
  const s = String(v ?? '').toUpperCase();
  if (s.includes('BERAT') || s.includes('SEVERE') || s.includes('HEAVY')) return 'BERAT';
  if (s.includes('SEDANG') || s.includes('MODERATE') || s.includes('MEDIUM')) return 'SEDANG';
  return 'RINGAN';
}

/** JSON model → PhotoAiRead. Nilai yang hilang diisi dengan yang aman. */
export function normalizeAiRead(raw: Record<string, unknown> | null): PhotoAiRead | null {
  if (!raw) return null;
  const damages = Array.isArray(raw.damages)
    ? raw.damages.slice(0, 12).flatMap((d) => {
        if (!d || typeof d !== 'object') return [];
        const o = d as Record<string, unknown>;
        const part = str(o.part, 80);
        if (!part) return [];
        return [{ part, severity: normalizeSeverity(o.severity), description: str(o.description, 160) }];
      })
    : [];
  const plate = str(raw.plate_text, 20).trim();
  const chassis = str(raw.chassis_text, 30).trim();
  return {
    // Default isVehiclePhoto true hanya bila model diam: jangan menandai
    // berdasarkan field yang tidak dikirim.
    isVehiclePhoto: raw.is_vehicle_photo === undefined ? true : bool(raw.is_vehicle_photo),
    angleMatches: raw.angle_matches === undefined ? true : bool(raw.angle_matches),
    detectedAngle: str(raw.detected_angle, 60),
    blurry: bool(raw.blurry),
    tooDark: bool(raw.too_dark),
    cropped: bool(raw.cropped),
    plateText: plate && !/^(null|none|tidak)/i.test(plate) ? plate : null,
    chassisText: chassis && !/^(null|none|tidak)/i.test(chassis) ? chassis : null,
    damages,
    isScreenPhoto: bool(raw.is_screen_photo),
    isEdited: bool(raw.is_edited),
    isAiGenerated: bool(raw.is_ai_generated),
    isStockOrDownloaded: bool(raw.is_stock_or_downloaded),
    notes: Array.isArray(raw.notes) ? raw.notes.slice(0, 5).map((n) => str(n, 160)).filter(Boolean) : [],
  };
}

export function sanitizeExif(raw: unknown): PhotoExif {
  if (!raw || typeof raw !== 'object') return { takenAt: null, software: null, device: null, source: 'NONE' };
  const o = raw as Record<string, unknown>;
  const takenAt = typeof o.taken_at === 'string' && Number.isFinite(Date.parse(o.taken_at)) ? new Date(o.taken_at).toISOString() : null;
  const software = str(o.software, 80) || null;
  const device = str(o.device, 80) || null;
  return { takenAt, software, device, source: takenAt || software || device ? 'DEVICE_REPORTED' : 'NONE' };
}

export function buildPrompt(slot: SurveySlot): string {
  return `Kamu adalah surveyor kendaraan dan auditor anti-fraud untuk asuransi mobil SurePath.
Ini SATU foto survei untuk slot "${SLOT_LABEL[slot]}". Yang seharusnya terlihat: ${SLOT_EXPECTATION[slot]}.

Periksa dengan teliti dan jujur. Jangan menebak: bila tidak yakin, isi false atau null.
1. Apakah ini foto kendaraan roda empat (atau interiornya untuk slot Dashboard)?
2. Apakah sudutnya sesuai slot di atas? Sebutkan sudut yang terlihat.
3. Kualitas: buram, terlalu gelap, atau kendaraan terpotong sehingga bagian yang diminta tidak utuh?
4. Baca plat nomor bila terlihat jelas (huruf dan angka persis). Baca nomor rangka/VIN hanya bila benar-benar terlihat (biasanya di kaca depan bawah atau pilar pintu).
5. Kerusakan yang terlihat: bagian, tingkat (RINGAN = baret/penyok kecil, SEDANG = penyok/retak jelas, BERAT = panel rusak parah, kaca pecah, airbag mengembang, bagian hilang), deskripsi singkat.
6. Tanda kecurangan: foto dari layar monitor/HP atau tangkapan layar (moire, piksel, bingkai UI, pantulan layar), foto diedit (bayangan/tepi tidak wajar, plat ditempel), gambar buatan AI (huruf plat/logo terdistorsi, tekstur terlalu halus), foto stok/unduhan (watermark, latar studio).

Balas HANYA JSON valid:
{
  "is_vehicle_photo": boolean,
  "angle_matches": boolean,
  "detected_angle": "string singkat",
  "blurry": boolean,
  "too_dark": boolean,
  "cropped": boolean,
  "plate_text": "string atau null",
  "chassis_text": "string atau null",
  "damages": [{ "part": "string", "severity": "RINGAN|SEDANG|BERAT", "description": "string" }],
  "is_screen_photo": boolean,
  "is_edited": boolean,
  "is_ai_generated": boolean,
  "is_stock_or_downloaded": boolean,
  "notes": ["string"]
}`;
}

/** Slot dari meta dokumen atau nama berkas survey-{slot}.jpg. */
export function slotFromDoc(meta: unknown, path: string): SurveySlot | null {
  const m = meta && typeof meta === 'object' ? String((meta as Record<string, unknown>).slot ?? '') : '';
  if ((SURVEY_SLOTS as string[]).includes(m)) return m as SurveySlot;
  const f = path.match(/survey-([a-z]+)\.[a-z]+$/);
  if (f && (SURVEY_SLOTS as string[]).includes(f[1])) return f[1] as SurveySlot;
  return null;
}
