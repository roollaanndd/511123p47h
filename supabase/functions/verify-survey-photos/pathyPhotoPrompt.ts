// pathyPhotoPrompt.ts — panduan Pathy untuk membaca foto survei (berversi).
//
// ATURAN PERUBAHAN (lihat docs/SURVEY_PHOTO_SCORING.md):
//   - Setiap perubahan teks prompt atau skema WAJIB menaikkan PROMPT_VERSION.
//     Versi ikut kunci cache, jadi foto yang sudah dinilai dengan versi lama
//     tetap memberi hasil yang sama; foto baru dibaca dengan versi baru.
//   - Model TIDAK PERNAH memberi skor. Model hanya mengisi temuan yang
//     berupa pilihan tetap (TIDAK / MUNGKIN / JELAS, RINGAN / SEDANG / BERAT,
//     kelompok warna). Skor dihitung kode di scoring.ts dari tabel tetap.
//   - Model tidak diberi data STNK (plat, warna, merek). Pembandingan dengan
//     STNK dilakukan kode, supaya model tidak "menyesuaikan" bacaannya dan
//     supaya hasil baca satu foto sama untuk order mana pun (bisa di-cache).
//   - Suhu 0 dan jawaban JSON saja.

import { COLOR_GROUPS, SLOT_EXPECTATION, SLOT_LABEL, type SurveySlot } from './logic.ts';

export const PROMPT_VERSION = 'pathy-photo-v1';

/** Tingkat temuan. TIDAK = tidak ada atau ragu. Ragu SELALU dijawab TIDAK. */
export type Level = 'TIDAK' | 'MUNGKIN' | 'JELAS';
export type DamageSeverity = 'RINGAN' | 'SEDANG' | 'BERAT';

export interface DamageFinding {
  part: string;
  severity: DamageSeverity;
  description: string;
}

/** Hasil baca satu foto, sudah dinormalisasi. */
export interface PhotoRead {
  isVehiclePhoto: boolean;
  angleMatches: boolean;
  detectedAngle: string;
  unusable: Level;
  unusableReason: string;
  plateText: string | null;
  chassisText: string | null;
  bodyColor: string | null;
  make: string | null;
  damages: DamageFinding[];
  edited: Level;
  editedEvidence: string;
  aiGenerated: Level;
  aiGeneratedEvidence: string;
  screenPhoto: Level;
  screenPhotoEvidence: string;
  downloaded: Level;
  downloadedEvidence: string;
  /** Tanggal yang tercetak di foto (aplikasi kamera timestamp), YYYY-MM-DD. */
  stampDate: string | null;
}

/** Hasil baca beberapa foto sekaligus (konsistensi antar foto). */
export interface SetRead {
  differentVehicle: Level;
  differentVehicleEvidence: string;
  differentLocation: Level;
  differentLocationEvidence: string;
}

const GUIDELINE = `PANDUAN PATHY — PEMBACAAN FOTO SURVEI ASURANSI KENDARAAN (${PROMPT_VERSION})

Peranmu: surveyor kendaraan dan auditor forensik foto. Kamu TIDAK memberi nilai,
TIDAK memutuskan diterima atau ditolak, dan TIDAK menebak. Kamu hanya melaporkan
apa yang TERLIHAT, dengan pilihan jawaban yang sudah ditentukan.

Aturan menjawab tingkat (TIDAK / MUNGKIN / JELAS):
- JELAS: tanda itu terlihat nyata dan kamu bisa menunjuk buktinya di foto.
- MUNGKIN: ada tanda yang cukup kuat tetapi bisa juga dijelaskan hal lain.
- TIDAK: tidak ada tanda, ATAU kamu ragu. Ragu selalu TIDAK.
- Setiap MUNGKIN atau JELAS wajib disertai bukti singkat yang bisa dilihat orang lain
  (bagian foto dan apa yang aneh). Tanpa bukti, jawab TIDAK.

Ciri foto diedit: tepi atau bayangan tidak wajar di sekitar plat/panel, pola klon
berulang, blur atau tajam setempat, pencahayaan panel tidak konsisten, plat
ditempel atau angka plat berbeda jenis huruf, bagian dihapus.
Ciri gambar buatan AI: huruf/angka plat atau logo acak/terdistorsi, emblem tidak
bermakna, velg/lampu/jeruji meleleh atau tidak simetris, tekstur terlalu halus
seperti render, pantulan atau bayangan tidak masuk akal, latar bengkok.
Ciri foto layar: pola moire, piksel layar, bingkai/ikon aplikasi, pantulan kaca
layar, tepi monitor/HP terlihat.
Ciri foto unduhan: watermark situs, latar studio/brosur, sudut iklan, teks promosi.

Kerusakan: laporkan HANYA yang jelas terlihat di bodi, kaca, lampu, velg, atau
interior. RINGAN = baret/lecet atau penyok kecil. SEDANG = penyok jelas, retak,
cat mengelupas lebar. BERAT = panel rusak parah, kaca pecah, bagian hilang,
airbag mengembang, bekas tabrakan. Jangan laporkan debu, kotoran, pantulan,
atau stiker sebagai kerusakan. Satu bagian cukup satu baris.

Plat dan nomor rangka: tulis persis seperti terbaca, hanya bila SEMUA karakter
terbaca jelas. Bila sebagian tertutup atau buram, tulis null.
Warna bodi: pilih satu dari ${COLOR_GROUPS.join(', ')}, atau null bila tidak jelas
atau dua warna. Abu-abu dan silver = ABU_SILVER.
Merek: tulis merek hanya bila emblem/tulisan merek terlihat jelas; selain itu null.
Tanggal tercetak: bila ada cap tanggal di foto (aplikasi kamera timestamp), tulis
dalam format YYYY-MM-DD; selain itu null. Jangan menebak dari cahaya atau cuaca.`;

/** Prompt untuk satu foto pada satu slot. */
export function buildPhotoPrompt(slot: SurveySlot): string {
  return `${GUIDELINE}

FOTO INI: slot "${SLOT_LABEL[slot]}". Yang seharusnya terlihat: ${SLOT_EXPECTATION[slot]}.

Balas HANYA JSON valid dengan bentuk persis ini:
{
  "is_vehicle_photo": true | false,
  "angle_matches": true | false,
  "detected_angle": "sudut yang terlihat, singkat",
  "unusable": "TIDAK" | "MUNGKIN" | "JELAS",
  "unusable_reason": "buram / terlalu gelap / terpotong / tertutup, atau kosong",
  "plate_text": "plat persis atau null",
  "chassis_text": "nomor rangka persis atau null",
  "body_color": "${COLOR_GROUPS.join('" | "')}" | null,
  "make": "merek atau null",
  "damages": [{ "part": "bagian", "severity": "RINGAN" | "SEDANG" | "BERAT", "description": "singkat" }],
  "edited": "TIDAK" | "MUNGKIN" | "JELAS",
  "edited_evidence": "bukti singkat atau kosong",
  "ai_generated": "TIDAK" | "MUNGKIN" | "JELAS",
  "ai_generated_evidence": "bukti singkat atau kosong",
  "screen_photo": "TIDAK" | "MUNGKIN" | "JELAS",
  "screen_photo_evidence": "bukti singkat atau kosong",
  "downloaded": "TIDAK" | "MUNGKIN" | "JELAS",
  "downloaded_evidence": "bukti singkat atau kosong",
  "stamp_date": "YYYY-MM-DD atau null"
}`;
}

/** Prompt konsistensi antar foto (maks 3 foto luar per permintaan). */
export function buildSetPrompt(slots: SurveySlot[]): string {
  const list = slots.map((s, i) => `Foto ${i + 1}: ${SLOT_LABEL[s]}`).join('; ');
  return `${GUIDELINE}

KAMU MENERIMA ${slots.length} FOTO DARI SATU PENGAJUAN (${list}).
Bandingkan antar foto, bukan isi masing-masing:
1. Apakah semua foto memperlihatkan KENDARAAN YANG SAMA? Bandingkan bentuk bodi,
   warna, velg, aksesori, stiker, plat, dan kerusakan yang tampak. Sudut berbeda
   wajar; bentuk/warna/velg yang tidak mungkin sama berarti kendaraan berbeda.
2. Apakah semua foto diambil di LOKASI DAN WAKTU YANG SAMA? Bandingkan latar,
   permukaan tanah, cuaca, cahaya siang/malam, dan bayangan. Pindah sudut di
   tempat yang sama wajar.

Balas HANYA JSON valid:
{
  "different_vehicle": "TIDAK" | "MUNGKIN" | "JELAS",
  "different_vehicle_evidence": "bukti singkat atau kosong",
  "different_location": "TIDAK" | "MUNGKIN" | "JELAS",
  "different_location_evidence": "bukti singkat atau kosong"
}`;
}

// ── Normalisasi jawaban model ────────────────────────────────────────────────

const text = (v: unknown, max = 160): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isNullish = (s: string) => !s || /^(null|none|tidak ada|tidak terbaca|-|n\/a)$/i.test(s);

/** Bukti wajib: MUNGKIN/JELAS tanpa bukti diturunkan ke TIDAK. */
export function normalizeLevel(v: unknown, evidence?: unknown): Level {
  const s = String(v ?? '').toUpperCase().trim();
  let level: Level = 'TIDAK';
  if (s === 'JELAS' || s === 'TINGGI' || s === 'HIGH' || s === 'YES' || s === 'TRUE') level = 'JELAS';
  else if (s === 'MUNGKIN' || s === 'SEDANG' || s === 'MEDIUM' || s === 'POSSIBLE') level = 'MUNGKIN';
  if (level !== 'TIDAK' && evidence !== undefined && isNullish(text(evidence))) return 'TIDAK';
  return level;
}

function normalizeSeverity(v: unknown): DamageSeverity {
  const s = String(v ?? '').toUpperCase();
  if (s.includes('BERAT') || s.includes('SEVERE') || s.includes('HEAVY')) return 'BERAT';
  if (s.includes('SEDANG') || s.includes('MODERATE') || s.includes('MEDIUM')) return 'SEDANG';
  return 'RINGAN';
}

const bool = (v: unknown, dflt: boolean): boolean => (v === undefined || v === null ? dflt : v === true || v === 'true');

/** JSON model → PhotoRead. null bila model gagal (tidak pernah dianggap lolos). */
export function normalizePhotoRead(raw: Record<string, unknown> | null): PhotoRead | null {
  if (!raw || typeof raw !== 'object') return null;
  // v2.66.0 — jawaban tanpa is_vehicle_photo bukan hasil baca (mis. objek error
  // atau JSON terpotong). Dulu kolom yang hilang diisi bawaan "foto kendaraan,
  // sudut cocok, tidak ada tanda", sehingga foto yang tidak pernah benar-benar
  // dibaca bisa LOLOS. Sekarang dianggap belum terbaca (BELUM DAPAT DINILAI).
  // Ditemukan oleh evals/photo (promptfoo).
  const vehicleFlag = raw.is_vehicle_photo;
  if (typeof vehicleFlag !== 'boolean' && vehicleFlag !== 'true' && vehicleFlag !== 'false') return null;
  const damages = Array.isArray(raw.damages)
    ? raw.damages.slice(0, 12).flatMap((d) => {
        if (!d || typeof d !== 'object') return [];
        const o = d as Record<string, unknown>;
        const part = text(o.part, 80);
        if (isNullish(part)) return [];
        return [{ part, severity: normalizeSeverity(o.severity), description: text(o.description, 160) }];
      })
    : [];
  const plate = text(raw.plate_text, 20);
  const chassis = text(raw.chassis_text, 30);
  const color = text(raw.body_color, 20).toUpperCase();
  const make = text(raw.make, 30);
  const stamp = text(raw.stamp_date, 20);
  return {
    isVehiclePhoto: bool(raw.is_vehicle_photo, true),
    angleMatches: bool(raw.angle_matches, true),
    detectedAngle: text(raw.detected_angle, 60),
    unusable: normalizeLevel(raw.unusable, raw.unusable_reason),
    unusableReason: text(raw.unusable_reason, 120),
    plateText: isNullish(plate) ? null : plate,
    chassisText: isNullish(chassis) ? null : chassis,
    bodyColor: (COLOR_GROUPS as string[]).includes(color) ? color : null,
    make: isNullish(make) ? null : make,
    damages,
    edited: normalizeLevel(raw.edited, raw.edited_evidence),
    editedEvidence: text(raw.edited_evidence),
    aiGenerated: normalizeLevel(raw.ai_generated, raw.ai_generated_evidence),
    aiGeneratedEvidence: text(raw.ai_generated_evidence),
    screenPhoto: normalizeLevel(raw.screen_photo, raw.screen_photo_evidence),
    screenPhotoEvidence: text(raw.screen_photo_evidence),
    downloaded: normalizeLevel(raw.downloaded, raw.downloaded_evidence),
    downloadedEvidence: text(raw.downloaded_evidence),
    stampDate: isNullish(stamp) ? null : stamp,
  };
}

export function normalizeSetRead(raw: Record<string, unknown> | null): SetRead | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    differentVehicle: normalizeLevel(raw.different_vehicle, raw.different_vehicle_evidence),
    differentVehicleEvidence: text(raw.different_vehicle_evidence),
    differentLocation: normalizeLevel(raw.different_location, raw.different_location_evidence),
    differentLocationEvidence: text(raw.different_location_evidence),
  };
}
