// _shared/surveyPhotoRules.ts — tabel aturan skor foto survei (satu sumber).
//
// Dipakai bersama oleh edge function verify-survey-photos (scoring.ts, yang
// menghitung skor) dan oleh aplikasi (panel "Aturan penilaian" di wizard agen,
// admin, portal asuransi, dan laporan PDF). Dengan begitu daftar yang dilihat
// agen, admin dan asuransi sama persis dengan tabel yang dipakai server.
//
// Murni: tanpa impor, aman untuk Deno dan Vite.
//
// PENTING: mengubah poin, ambang 80, batas 5 hari, atau menambah kode yang
// memotong poin butuh persetujuan pemilik, menaikkan SCORING_VERSION, dan
// memperbarui docs/SURVEY_PHOTO_SCORING.md (tes memastikan dokumen sama).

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

// ── Tampilan (tidak memengaruhi skor) ────────────────────────────────────────

/** Urutan kelompok di panel "Aturan penilaian" dan di laporan PDF. */
export const RULE_GROUP_ORDER: RuleGroup[] = [
  'TOLAK', 'SLOT_KUALITAS', 'IDENTITAS', 'AI', 'EDIT', 'SUMBER', 'TANGGAL', 'LOKASI', 'DUPLIKAT', 'KERUSAKAN',
];

export const RULE_GROUP_LABEL: Record<RuleGroup, string> = {
  TOLAK: 'Tolak langsung',
  SLOT_KUALITAS: 'Kelengkapan dan kualitas foto',
  IDENTITAS: 'Identitas kendaraan (dicocokkan dengan STNK)',
  KERUSAKAN: 'Kerusakan terlihat',
  EDIT: 'Tanda foto diedit',
  AI: 'Tanda gambar buatan AI',
  SUMBER: 'Sumber foto (layar, unduhan, format)',
  TANGGAL: `Tanggal foto (maks. ${MAX_PHOTO_AGE_DAYS} hari)`,
  LOKASI: 'Lokasi dan waktu antar foto',
  DUPLIKAT: 'Foto ganda',
};

/** Apa yang diperiksa di tiap kelompok, dalam bahasa sehari-hari. */
export const RULE_GROUP_HOW: Record<RuleGroup, string> = {
  TOLAK: 'Satu temuan di kelompok ini membuat skor 0 dan pengajuan ditolak, apa pun hasil lainnya.',
  SLOT_KUALITAS: 'Setiap slot wajib terisi, sudutnya sesuai, dan fotonya cukup terang dan tajam.',
  IDENTITAS: 'Plat, nomor rangka, warna dan merek yang terlihat di foto dibandingkan dengan data STNK oleh kode, bukan oleh AI.',
  KERUSAKAN: 'Kerusakan yang jelas terlihat. Satu bagian dengan tingkat yang sama dihitung sekali walau terlihat di beberapa foto.',
  EDIT: 'Aplikasi edit yang tercatat di data berkas (EXIF Software) dan tanda manipulasi di gambar: tepi atau bayangan tidak wajar, pola klon berulang, blur atau tajam setempat, plat ditempel, bagian dihapus.',
  AI: 'Penanda AI di data berkas (IPTC trainedAlgorithmicMedia, Midjourney, DALL-E, Stable Diffusion, Adobe Firefly) dan ciri gambar sintetis: huruf plat atau logo acak, velg atau lampu meleleh, tekstur seperti render, pantulan atau bayangan tidak masuk akal.',
  SUMBER: 'Foto dari layar (moire, bingkai, pantulan), tangkapan layar, foto unduhan internet, dan format berkas asli bukan kamera.',
  TANGGAL: 'Tanggal ambil dari data berkas, nama berkas, atau cap tanggal di foto dibandingkan dengan waktu foto diunggah.',
  LOKASI: 'Jarak GPS antar foto dan latar belakang antar foto (lokasi atau waktu berbeda).',
  DUPLIKAT: 'Sidik foto (SHA-256 dan hash visual) dibandingkan antar slot, dengan foto order lain, dan dengan foto klaim.',
};

export const PER_LABEL: Record<Rule['per'], string> = {
  pengajuan: 'per pengajuan',
  slot: 'per slot',
  foto: 'per foto',
  kerusakan: 'per kerusakan',
};

/** Poin aturan untuk tampilan: "Tolak", "0 (catatan)", atau "−25". */
export function formatRulePoints(rule: Pick<Rule, 'points'>): string {
  if (rule.points === 'TOLAK') return 'Tolak';
  if (rule.points === 0) return '0 (catatan)';
  return String(rule.points).replace('-', '−');
}

export interface RuleRow {
  code: RuleCode;
  label: string;
  per: string;
  points: string;
}

export interface RuleGroupView {
  group: RuleGroup;
  title: string;
  how: string;
  cap: number | null;
  rules: RuleRow[];
}

/** Tabel aturan dikelompokkan untuk panel dan PDF. Urutan tetap. */
export function ruleGroupsForDisplay(): RuleGroupView[] {
  const codes = Object.keys(RULES) as RuleCode[];
  return RULE_GROUP_ORDER.map((group) => ({
    group,
    title: RULE_GROUP_LABEL[group],
    how: RULE_GROUP_HOW[group],
    cap: GROUP_CAPS[group] ?? null,
    rules: codes
      .filter((c) => RULES[c].group === group)
      .map((c) => ({ code: c, label: RULES[c].label, per: PER_LABEL[RULES[c].per], points: formatRulePoints(RULES[c]) })),
  }));
}

/** Rumus dan status, ditampilkan di atas tabel aturan. */
export const SCORING_FORMULA_LINES: string[] = [
  'Skor mulai dari 100, setiap temuan memotong poin sesuai tabel. Skor paling rendah 0.',
  'Satu temuan "Tolak" membuat skor 0.',
  `Skor ${PASS_THRESHOLD} atau lebih tanpa temuan Tolak dan semua foto terbaca = LOLOS. Di bawah ${PASS_THRESHOLD} atau ada temuan Tolak = DITOLAK.`,
  'Bila sebagian foto belum terbaca AI dan skor sementara masih lolos = BELUM DAPAT DINILAI, diperiksa underwriter.',
  `Batas potongan: kerusakan paling banyak ${GROUP_CAPS.KERUSAKAN} poin; "tidak ada tanggal" paling banyak ${GROUP_CAPS.NO_TIMESTAMP} poin.`,
  'AI hanya melaporkan temuan berupa pilihan tetap (Tidak / Mungkin / Jelas). Angka dihitung kode dari tabel ini, bukan oleh AI.',
  'Hasil baca AI disimpan per sidik SHA-256 foto dan versi panduan, jadi foto yang sama selalu mendapat temuan dan skor yang sama.',
];

// ── Catatan wajib di setiap tampilan dan cetakan ─────────────────────────────

/** Judul singkat catatan AI. */
export const SURVEY_AI_DISCLAIMER_TITLE = 'Hasil analisa AI, bisa keliru';

/**
 * Catatan wajib (arahan pemilik 16 Des 2026): hasil diperiksa AI sehingga bisa
 * keliru; keputusan akhir di underwriter asuransi.
 */
export const SURVEY_AI_DISCLAIMER =
  'Analisa foto ini dibuat otomatis dengan bantuan AI (Pathy) dan bisa saja keliru: '
  + 'temuan bisa terlewat dan foto asli bisa terbaca mencurigakan. Skor bukan keputusan '
  + 'underwriting. Keputusan akhir ada pada underwriter perusahaan asuransi setelah '
  + 'pemeriksaan oleh manusia. Data berkas (EXIF) berasal dari perangkat pengguna dan '
  + 'bisa dihapus atau dipalsukan.';

// ── v2.105.0 — peringkat foto survei (A sampai E) ─────────────────────────────
//
// Peringkat hanya membaca skor dan status yang sudah dihitung dari tabel poin;
// ia tidak mengubah poin, batas lulus, atau keputusan. Jadi foto yang sama
// selalu mendapat peringkat yang sama, dan peringkat bisa dihitung di layar
// untuk hasil lama sekalipun.

export const RATING_VERSION = 'peringkat-foto-v1';

export type SurveyRating = 'A' | 'B' | 'C' | 'D' | 'E';

export interface SurveyRatingBand {
  rating: SurveyRating;
  label: string;
  /** Rentang skor, untuk tabel aturan. */
  range: string;
  meaning: string;
}

export const RATING_BANDS: readonly SurveyRatingBand[] = [
  { rating: 'A', label: 'Sangat baik', range: '95–100', meaning: 'Lolos. Foto lengkap, asli, tanpa temuan berarti.' },
  { rating: 'B', label: 'Baik', range: '88–94', meaning: 'Lolos dengan catatan kecil, mis. lecet ringan atau tanpa cap tanggal.' },
  { rating: 'C', label: 'Cukup', range: '80–87', meaning: 'Lolos di batas bawah. Underwriter sebaiknya melihat catatannya.' },
  { rating: 'D', label: 'Ditolak', range: 'di bawah 80', meaning: 'Ditolak otomatis. Ganti foto yang dipotong poinnya lalu nilai ulang.' },
  { rating: 'E', label: 'Ditolak langsung', range: 'temuan tolak', meaning: 'Plat/rangka beda, kendaraan beda, foto dipakai ulang, atau penanda AI.' },
];

/** Peringkat dari status dan skor; null bila foto belum dapat dinilai. */
export function ratingFor(status: string, score: number, hasHardReject = false): SurveyRatingBand | null {
  if (status === 'BELUM_DAPAT_DINILAI') return null;
  const band = (r: SurveyRating) => RATING_BANDS.find((b) => b.rating === r)!;
  if (hasHardReject) return band('E');
  if (status === 'DITOLAK' || score < PASS_THRESHOLD) return band('D');
  if (score >= 95) return band('A');
  if (score >= 88) return band('B');
  return band('C');
}

/** Kode kerusakan; temuannya dicatat sebagai kondisi awal kendaraan. */
export const DAMAGE_CODES: readonly RuleCode[] = ['DAMAGE_LIGHT', 'DAMAGE_MEDIUM', 'DAMAGE_HEAVY'];

export interface DamageNote {
  slot: string | null;
  severity: 'RINGAN' | 'SEDANG' | 'BERAT';
  detail: string;
}

/**
 * Kondisi awal kendaraan dari potongan kerusakan: penyok, baret, lecet yang
 * terlihat di foto survei. Binder OONA mengecualikan kerusakan yang sudah ada
 * sebelum polis, jadi daftar ini disimpan dan ditunjukkan ke asuransi.
 */
export function damageNotesFrom(deductions: ReadonlyArray<{ code: string; slot: string | null; detail: string }>): DamageNote[] {
  const sev: Record<string, DamageNote['severity']> = { DAMAGE_LIGHT: 'RINGAN', DAMAGE_MEDIUM: 'SEDANG', DAMAGE_HEAVY: 'BERAT' };
  return deductions
    .filter((d) => d.code in sev)
    .map((d) => ({ slot: d.slot, severity: sev[d.code], detail: d.detail }));
}
