// verify-survey-photos/logic.ts — pembacaan dan normalisasi murni.
//
// Tidak memakai API Deno/Node, jadi bisa diuji dengan bun/vitest dari
// services/__tests__/ dan dipakai apa adanya oleh edge function index.ts.
//
// Skor dan keputusan ada di scoring.ts (tabel potongan tetap). Panduan dan
// skema jawaban model ada di pathyPhotoPrompt.ts. Berkas ini hanya berisi:
// slot, pembacaan plat/rangka, tanggal dari nama berkas, warna, merek, GPS,
// dan normalisasi data perangkat (meta) yang dikirim klien.

import { sanitizeC2paSummary, type C2paSummary } from '../_shared/surveyPhotoC2pa.ts';

export type SurveySlot = 'front' | 'back' | 'right' | 'left' | 'interior' | 'chassis';

/** Lima slot survei standar mobil (wizard agen, car-wizard). */
export const SURVEY_SLOTS: SurveySlot[] = ['front', 'back', 'right', 'left', 'interior'];
/** Slot minimum unit B2B (depan, belakang, nomor rangka). */
export const B2B_REQUIRED_SLOTS: SurveySlot[] = ['front', 'back', 'chassis'];
export const ALL_SLOTS: SurveySlot[] = ['front', 'back', 'right', 'left', 'interior', 'chassis'];

export const SLOT_LABEL: Record<SurveySlot, string> = {
  front: 'Depan Serong',
  back: 'Belakang Serong',
  right: 'Sisi Kanan',
  left: 'Sisi Kiri',
  interior: 'Dashboard',
  chassis: 'Nomor Rangka',
};

/** Yang harus terlihat di tiap slot — dipakai prompt dan panel admin. */
export const SLOT_EXPECTATION: Record<SurveySlot, string> = {
  front: 'kendaraan dari depan serong (sudut depan kiri atau kanan), bumper depan, lampu depan dan plat nomor depan terlihat',
  back: 'kendaraan dari belakang serong (sudut belakang kiri atau kanan), bumper belakang, lampu belakang dan plat nomor belakang terlihat',
  right: 'sisi kanan kendaraan utuh dari depan sampai belakang (pintu kanan, spion kanan, velg kanan)',
  left: 'sisi kiri kendaraan utuh dari depan sampai belakang (pintu kiri, spion kiri, velg kiri)',
  interior: 'interior kabin dari kursi pengemudi: dashboard, setir, panel instrumen/odometer',
  chassis: 'nomor rangka (VIN) yang tercetak di rangka atau pelat VIN, terbaca jelas',
};

/** Slot yang memperlihatkan bodi luar (warna, merek, plat). */
export const EXTERIOR_SLOTS: SurveySlot[] = ['front', 'back', 'right', 'left'];

/**
 * Id slot dari berbagai wizard → slot baku.
 * Wizard agen: dashboard. B2B: depan, belakang, samping-kiri, samping-kanan, rangka.
 */
export function normalizeSlot(raw: unknown): SurveySlot | null {
  const s = String(raw ?? '').toLowerCase().trim();
  if ((ALL_SLOTS as string[]).includes(s)) return s as SurveySlot;
  if (s === 'dashboard' || s === 'kabin') return 'interior';
  if (s.startsWith('depan')) return 'front';
  if (s.startsWith('belakang')) return 'back';
  if (s.startsWith('samping-kanan') || s === 'kanan') return 'right';
  if (s.startsWith('samping-kiri') || s === 'kiri') return 'left';
  if (s.startsWith('rangka') || s === 'vin') return 'chassis';
  return null;
}

/** Slot dari meta dokumen atau nama berkas survey-{slot}.jpg. */
export function slotFromDoc(meta: unknown, path: string): SurveySlot | null {
  const m = meta && typeof meta === 'object' ? (meta as Record<string, unknown>).slot : null;
  const fromMeta = normalizeSlot(m);
  if (fromMeta) return fromMeta;
  const f = path.match(/survey-([a-z-]+)\.[a-z]+$/);
  return f ? normalizeSlot(f[1]) : null;
}

// ── Plat dan nomor rangka ────────────────────────────────────────────────────

export type MatchResult = 'COCOK' | 'MIRIP' | 'BEDA' | 'TIDAK_TERBACA' | 'TIDAK_ADA_DATA';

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
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Plat terbaca vs STNK. Beda satu karakter (salah baca 8/B, 0/D) = MIRIP. */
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
 * Nomor rangka: dibandingkan bila terbaca minimal 6 karakter. Potongan yang
 * cocok dengan bagian mana pun dari nomor di STNK = COCOK, selisih kecil = MIRIP.
 */
export function compareChassis(read: string | null | undefined, expected: string | null | undefined): MatchResult {
  const e = normalizeIdText(expected);
  if (!e) return 'TIDAK_ADA_DATA';
  const r = normalizeIdText(read);
  if (r.length < 6) return 'TIDAK_TERBACA';
  if (r === e || e.includes(r)) return 'COCOK';
  if (levenshtein(r, e) <= 2) return 'MIRIP';
  if (r.length < e.length) {
    for (let i = 0; i + r.length <= e.length; i++) {
      if (levenshtein(r, e.slice(i, i + r.length)) <= 1) return 'MIRIP';
    }
  }
  return 'BEDA';
}

// ── Warna dan merek ──────────────────────────────────────────────────────────

/** Kelompok warna. Abu-abu dan silver satu kelompok (sering tertukar di STNK). */
export type ColorGroup = 'PUTIH' | 'HITAM' | 'ABU_SILVER' | 'MERAH' | 'BIRU' | 'HIJAU' | 'KUNING_EMAS' | 'COKLAT' | 'ORANYE' | 'UNGU';

export const COLOR_GROUPS: ColorGroup[] = ['PUTIH', 'HITAM', 'ABU_SILVER', 'MERAH', 'BIRU', 'HIJAU', 'KUNING_EMAS', 'COKLAT', 'ORANYE', 'UNGU'];

const COLOR_WORDS: Array<[ColorGroup, RegExp]> = [
  ['PUTIH', /putih|white|mutiara|pearl/],
  ['HITAM', /hitam|black/],
  ['ABU_SILVER', /abu|grey|gray|silver|perak|titanium|graphite|grafit/],
  ['MERAH', /merah|red|maroon|marun/],
  ['BIRU', /biru|blue|navy/],
  ['HIJAU', /hijau|green|tosca/],
  ['KUNING_EMAS', /kuning|yellow|emas|gold|champagne|krem|cream|beige/],
  ['COKLAT', /coklat|cokelat|brown|bronze|perunggu/],
  ['ORANYE', /oranye|orange|jingga/],
  ['UNGU', /ungu|purple|violet/],
];

/** Teks warna STNK / jawaban model → kelompok, atau null bila tidak jelas/dua warna. */
export function colorGroupOf(raw: string | null | undefined): ColorGroup | null {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return null;
  if ((COLOR_GROUPS as string[]).includes(s.toUpperCase())) return s.toUpperCase() as ColorGroup;
  const hits = [...new Set(COLOR_WORDS.filter(([, re]) => re.test(s)).map(([g]) => g))];
  return hits.length === 1 ? hits[0] : null;
}

/** Merek kembar (badge engineering) dianggap sama. */
const MAKE_TWINS: string[][] = [['TOYOTA', 'DAIHATSU'], ['NISSAN', 'DATSUN']];

export function normalizeMake(raw: string | null | undefined): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z]/g, '').replace(/^MERCEDES(BENZ)?$/, 'MERCEDESBENZ');
}

/** Merek terbaca vs STNK: 'COCOK' | 'BEDA' | null (tidak bisa dinilai). */
export function compareMake(read: string | null | undefined, expected: string | null | undefined): 'COCOK' | 'BEDA' | null {
  const r = normalizeMake(read);
  const e = normalizeMake(expected);
  if (r.length < 3 || e.length < 3) return null;
  if (r === e || r.startsWith(e) || e.startsWith(r)) return 'COCOK';
  if (MAKE_TWINS.some((g) => g.includes(r) && g.includes(e))) return 'COCOK';
  return 'BEDA';
}

// ── Tanggal dari nama berkas ─────────────────────────────────────────────────

function isoNoonWib(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00+07:00`;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  if (new Date(t + 7 * 3_600_000).getUTCDate() !== d) return null; // 31 Feb dsb.
  return new Date(t).toISOString();
}

/**
 * Nama berkas kamera/aplikasi sering memuat tanggal ambil. Pola yang dikenal:
 *   IMG_20261210_140322.jpg, PXL_20261210_070322123.jpg, 20261210_140322.jpg,
 *   IMG-20261210-WA0001.jpg (WhatsApp), "WhatsApp Image 2026-12-10 at 14.03.22.jpeg",
 *   Screenshot_2026-12-10-14-03-22.png, photo_2026-12-10_14-03-22.jpg (Telegram),
 *   1765353802123.jpg (epoch milidetik).
 * Mengembalikan tanggal itu (pukul 12.00 WIB, ISO) atau null.
 */
export function dateFromFileName(name: string | null | undefined): string | null {
  const n = String(name ?? '').trim();
  if (!n) return null;
  let m = /(?:^|[^0-9])(20\d{2})[-_.](\d{2})[-_.](\d{2})(?:[^0-9]|$)/.exec(n);
  if (m) return isoNoonWib(+m[1], +m[2], +m[3]);
  m = /(?:^|[^0-9])(20\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/.exec(n);
  if (m) return isoNoonWib(+m[1], +m[2], +m[3]);
  m = /(?:^|[^0-9])(1\d{12})(?:[^0-9]|$)/.exec(n);
  if (m) {
    const d = new Date(Number(m[1]) + 7 * 3_600_000);
    return isoNoonWib(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  return null;
}

/** "2026-12-10" atau "10/12/2026" (tanggal tercetak di foto) → ISO, atau null. */
export function dateFromStampText(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  let m = /^(20\d{2})-(\d{2})-(\d{2})/.exec(s);
  if (m) return isoNoonWib(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})/.exec(s);
  if (m) return isoNoonWib(+m[3], +m[2], +m[1]);
  return null;
}

/** Nama berkas tangkapan layar. */
export function isScreenshotFileName(name: string | null | undefined): boolean {
  return /screenshot|screen[ _-]?shot|tangkapan[ _-]?layar|scr_|screencap/i.test(String(name ?? ''));
}

// ── Lokasi ───────────────────────────────────────────────────────────────────

export interface GeoPoint { lat: number; lng: number }

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Jarak terjauh antar titik GPS (km, 2 desimal), atau null bila kurang dari 2 titik. */
export function maxSpreadKm(points: GeoPoint[]): number | null {
  if (points.length < 2) return null;
  let max = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) max = Math.max(max, haversineKm(points[i], points[j]));
  }
  return Math.round(max * 100) / 100;
}

// ── Aplikasi edit ────────────────────────────────────────────────────────────

const EDITOR_PATTERN = /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|pixlr|affinity|meitu|remini|vsco|fotor|airbrush|polarr|photoroom|inshot|capcut|beautyplus|lensa|photo ?director|picmonkey|befunky/i;

export function isEditorSoftware(software: string | null | undefined): boolean {
  return Boolean(software) && EDITOR_PATTERN.test(String(software));
}

// ── Meta berkas dari klien ───────────────────────────────────────────────────

/**
 * Data berkas asli yang dibaca KLIEN sebelum kompresi (kompresi membuang EXIF).
 * Semuanya "dilaporkan perangkat": hanya bisa MENAMBAH potongan, tidak pernah
 * menaikkan skor. Pengirim curang bisa menghapusnya, tidak bisa memakainya
 * untuk menutup temuan lain.
 */
export interface PhotoMeta {
  fileName: string | null;
  originalMime: string | null;
  takenAt: string | null;
  software: string | null;
  device: string | null;
  gps: GeoPoint | null;
  aiMarkers: string[];
  /** v2.62.0: ringkasan Content Credentials (C2PA). Catatan saja; AI-nya sudah masuk aiMarkers. */
  c2pa?: C2paSummary | null;
}

export const EMPTY_META: PhotoMeta = {
  fileName: null, originalMime: null, takenAt: null, software: null, device: null, gps: null, aiMarkers: [],
};

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Normalisasi meta dari klien atau sp_documents.meta. Menerima bentuk lama
 * v2.24 ({ exif: { taken_at, software, device } }) dan bentuk baru
 * ({ photo: { file_name, original_mime, taken_at, software, device, gps, ai_markers } }).
 */
export function sanitizePhotoMeta(raw: unknown): PhotoMeta {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_META, aiMarkers: [] };
  const o = raw as Record<string, any>;
  const src = (o.photo && typeof o.photo === 'object' ? o.photo : o.exif && typeof o.exif === 'object' ? o.exif : o) as Record<string, any>;
  const takenRaw = src.taken_at ?? src.takenAt;
  const takenAt = typeof takenRaw === 'string' && Number.isFinite(Date.parse(takenRaw)) ? new Date(takenRaw).toISOString() : null;
  const lat = Number(src.gps?.lat);
  const lng = Number(src.gps?.lng);
  const gps = src.gps && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
    ? { lat, lng } : null;
  const markersRaw = src.ai_markers ?? src.aiMarkers;
  const markers: unknown[] = Array.isArray(markersRaw) ? markersRaw : [];
  return {
    fileName: str(src.file_name ?? src.fileName, 160) || null,
    originalMime: str(src.original_mime ?? src.originalMime, 40).toLowerCase() || null,
    takenAt,
    software: str(src.software, 80) || null,
    device: str(src.device, 80) || null,
    gps,
    aiMarkers: markers.slice(0, 6).map((m) => str(m, 60)).filter(Boolean),
    c2pa: sanitizeC2paSummary(src.c2pa),
  };
}

// ── Kunci cache baca AI (determinisme) ───────────────────────────────────────
//
// Hasil baca model disimpan per isi foto (SHA-256) + slot + versi panduan.
// Foto dengan byte yang sama selalu memakai kunci yang sama, jadi selalu
// mendapat temuan yang sama; mengganti panduan (PROMPT_VERSION) memakai folder
// baru. Bentuk kunci ini TIDAK boleh diubah tanpa alasan: mengubahnya membuat
// semua foto lama dibaca ulang oleh model.

/** Folder cache untuk satu versi panduan. */
export function cacheFolder(promptVersion: string): string {
  return `_pathy-cache/${promptVersion}`;
}

/** Kunci baca satu foto. */
export function photoReadCacheKey(slot: SurveySlot, sha256: string): string {
  return `foto-${slot}-${sha256}`;
}

/** Bahan kunci baca antar foto (urutan slot tetap dari pemanggil). */
export function setReadCacheMaterial(photos: Array<{ slot: SurveySlot; sha: string }>): string {
  return photos.map((p) => `${p.slot}:${p.sha}`).join('|');
}

// ── v2.100.0 — cakupan baca antar foto dan duplikat berkas persis ─────────────

/**
 * Kelompok foto luar untuk baca konsistensi (maks. 3 gambar per permintaan
 * model). Kelompok pertama tetap depan, belakang, kanan (kunci cache lama tidak
 * berubah); bila foto kiri ada, kelompok kedua kiri + depan + belakang supaya
 * keempat sisi ikut dibandingkan lokasi dan kendaraannya.
 */
export function setReadGroups<T extends { slot: SurveySlot }>(photos: T[]): T[][] {
  const ext = EXTERIOR_SLOTS
    .map((s) => photos.find((p) => p.slot === s))
    .filter((p): p is T => Boolean(p));
  if (ext.length < 2) return [];
  const groups: T[][] = [ext.slice(0, 3)];
  if (ext.length > 3) groups.push([ext[3], ext[0], ext[1]]);
  return groups;
}

type SetLevel = 'TIDAK' | 'MUNGKIN' | 'JELAS';
const LEVEL_RANK: Record<SetLevel, number> = { TIDAK: 0, MUNGKIN: 1, JELAS: 2 };

/** Gabung dua baca antar foto: ambil temuan terberat per pertanyaan beserta buktinya. */
export function mergeSetReads<R extends {
  differentVehicle: SetLevel; differentVehicleEvidence: string;
  differentLocation: SetLevel; differentLocationEvidence: string;
}>(reads: Array<R | null>): R | null {
  const ok = reads.filter((r): r is R => Boolean(r));
  if (ok.length === 0) return null;
  const pick = (lvl: 'differentVehicle' | 'differentLocation', ev: 'differentVehicleEvidence' | 'differentLocationEvidence') =>
    ok.reduce((best, r) => (LEVEL_RANK[r[lvl]] > LEVEL_RANK[best[lvl]] ? r : best), ok[0]);
  const v = pick('differentVehicle', 'differentVehicleEvidence');
  const l = pick('differentLocation', 'differentLocationEvidence');
  return {
    ...ok[0],
    differentVehicle: v.differentVehicle,
    differentVehicleEvidence: v.differentVehicleEvidence,
    differentLocation: l.differentLocation,
    differentLocationEvidence: l.differentLocationEvidence,
  };
}

/** Jenis baris sp_photo_hashes untuk sidik berkas persis (SHA-256, 64 bit pertama). */
export const EXACT_HASH_SOURCE = 'SURVEY_SHA';

/**
 * 64 bit pertama SHA-256 sebagai bigint bertanda (kolom bigint Postgres).
 * Tidak butuh pustaka gambar, jadi tetap jalan saat hash visual gagal dimuat.
 */
export function exactHashFromSha(shaHex: string): bigint | null {
  if (!/^[0-9a-f]{16}/i.test(shaHex)) return null;
  return BigInt.asIntN(64, BigInt(`0x${shaHex.slice(0, 16)}`));
}
