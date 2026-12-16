// insuredKyc.ts — data pemegang polis (KYC) dan pernyataan SPPA untuk order
// kendaraan. Dipakai bersama oleh wizard Apps Mitra (validasi di layar) dan
// data-gateway create_policy_order (validasi otoritatif), jadi aturan yang
// dilihat agen sama persis dengan yang ditegakkan server.
//
// Murni: tanpa impor, aman untuk Deno dan Vite.

export interface InsuredKyc {
  name?: string;
  nik?: string;
  phone?: string;
  email?: string;
  /** YYYY-MM-DD */
  birth_date?: string;
  occupation?: string;
  address?: string;
  city?: string;
  postal_code?: string;
}

export type SppaDeclarationKey =
  | 'private_use'
  | 'not_ride_hailing_or_rental'
  | 'no_existing_damage'
  | 'no_running_claims'
  | 'info_true';

export interface SppaDeclarations extends Record<SppaDeclarationKey, boolean> {
  accepted_at?: string;
}

/** Urutan dan teks pernyataan SPPA yang dikonfirmasi agen kepada nasabah. */
export const SPPA_DECLARATIONS: ReadonlyArray<{ key: SppaDeclarationKey; label: string }> = [
  { key: 'private_use', label: 'Kendaraan dipakai untuk keperluan pribadi' },
  { key: 'not_ride_hailing_or_rental', label: 'Bukan taksi online, ojek online, atau mobil rental' },
  { key: 'no_existing_damage', label: 'Tidak ada kerusakan yang belum diperbaiki' },
  { key: 'no_running_claims', label: 'Tidak ada klaim yang sedang berjalan' },
  { key: 'info_true', label: 'Data yang diisi benar dan sesuai dokumen asli' },
];

export const OCCUPATION_OPTIONS: readonly string[] = [
  'Karyawan swasta',
  'Pegawai negeri / TNI / Polri',
  'Wiraswasta',
  'Profesional (dokter, pengacara, dll.)',
  'Pelajar / mahasiswa',
  'Ibu rumah tangga',
  'Pensiunan',
  'Lainnya',
];

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidEmail(v: unknown): boolean {
  return typeof v === 'string' && v.length <= 200 && EMAIL_RE.test(v.trim());
}

/**
 * NIK: 16 digit, dua digit pertama kode provinsi (11–94), digit 7–12 tanggal
 * lahir DDMMYY (perempuan: tanggal + 40).
 */
export function isValidNik(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{16}$/.test(v)) return false;
  const prov = Number(v.slice(0, 2));
  if (prov < 11 || prov > 94) return false;
  let dd = Number(v.slice(6, 8));
  const mm = Number(v.slice(8, 10));
  if (dd > 40) dd -= 40;
  return dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
}

/** Tanggal lahir dari NIK (YYYY-MM-DD), atau null bila NIK tidak valid. */
export function birthDateFromNik(nik: string, now: Date = new Date()): string | null {
  if (!isValidNik(nik)) return null;
  let dd = Number(nik.slice(6, 8));
  if (dd > 40) dd -= 40;
  const mm = Number(nik.slice(8, 10));
  const yy = Number(nik.slice(10, 12));
  const century = yy <= now.getFullYear() % 100 ? 2000 : 1900;
  const iso = `${century + yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

export function isValidIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO_DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Tanggal hari ini di Asia/Jakarta (UTC+7, tanpa DST), YYYY-MM-DD. */
export function jakartaTodayISO(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Akhir periode 1 tahun. 29 Feb menjadi 28 Feb tahun berikutnya. */
export function oneYearAfterISO(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y + 1, m - 1, d));
  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}

/** Polis boleh mulai hari ini sampai 60 hari ke depan. */
export const MAX_START_DAYS_AHEAD = 60;

export function startDateBounds(now: Date = new Date()): { min: string; max: string } {
  const min = jakartaTodayISO(now);
  return { min, max: addDaysISO(min, MAX_START_DAYS_AHEAD) };
}

export function isStartDateAllowed(v: unknown, now: Date = new Date()): v is string {
  if (!isValidIsoDate(v)) return false;
  const { min, max } = startDateBounds(now);
  return v >= min && v <= max;
}

/** Umur (tahun penuh) pada tanggal acuan. */
export function ageOn(birthISO: string, refISO: string): number {
  const [by, bm, bd] = birthISO.split('-').map(Number);
  const [ry, rm, rd] = refISO.split('-').map(Number);
  return ry - by - (rm < bm || (rm === bm && rd < bd) ? 1 : 0);
}

export interface KycValidationInput extends InsuredKyc {
  /** Pos membutuhkan alamat lengkap. */
  addressRequired?: boolean;
}

export type KycErrors = Partial<Record<keyof InsuredKyc, string>>;

/** Validasi data pemegang polis; pesan dalam bahasa Indonesia per kolom. */
export function validateInsuredKyc(input: KycValidationInput, now: Date = new Date()): { ok: boolean; errors: KycErrors } {
  const errors: KycErrors = {};
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (s(input.name).length < 2) errors.name = 'Isi nama lengkap sesuai KTP.';
  if (s(input.phone).replace(/\D/g, '').length < 9) errors.phone = 'Isi nomor HP yang aktif.';
  if (!isValidNik(s(input.nik))) errors.nik = 'NIK harus 16 digit sesuai KTP.';
  if (!isValidEmail(s(input.email))) errors.email = 'Isi email yang valid untuk kiriman e-polis.';
  const bd = s(input.birth_date);
  if (!bd) {
    errors.birth_date = 'Isi tanggal lahir.';
  } else if (!isValidIsoDate(bd) || ageOn(bd, jakartaTodayISO(now)) < 17 || ageOn(bd, jakartaTodayISO(now)) > 100) {
    errors.birth_date = 'Tanggal lahir tidak wajar (usia 17–100 tahun).';
  }
  if (!s(input.occupation)) errors.occupation = 'Pilih pekerjaan.';
  if (input.addressRequired) {
    if (s(input.address).length < 8) errors.address = 'Isi alamat lengkap untuk pengiriman polis.';
    if (s(input.city).length < 2) errors.city = 'Isi kota.';
    if (!/^\d{5}$/.test(s(input.postal_code))) errors.postal_code = 'Kode pos 5 digit.';
  } else if (s(input.postal_code) && !/^\d{5}$/.test(s(input.postal_code))) {
    errors.postal_code = 'Kode pos 5 digit.';
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

const INSURED_LIMITS: Record<keyof InsuredKyc, number> = {
  name: 200, nik: 16, phone: 30, email: 200, birth_date: 10,
  occupation: 80, address: 300, city: 80, postal_code: 5,
};

/** Bersihkan data pemegang polis: hanya kolom dikenal, string terpangkas, kosong dibuang. */
export function sanitizeInsured(raw: unknown): InsuredKyc | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const out: InsuredKyc = {};
  for (const key of Object.keys(INSURED_LIMITS) as Array<keyof InsuredKyc>) {
    const v = src[key];
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    let str = String(v).replace(/\s+/g, ' ').trim();
    if (key === 'nik' || key === 'postal_code') str = str.replace(/\D/g, '');
    str = str.slice(0, INSURED_LIMITS[key]);
    if (key === 'birth_date' && !isValidIsoDate(str)) continue;
    if (str) out[key] = str;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Bersihkan pernyataan SPPA: hanya kunci dikenal sebagai boolean. */
export function sanitizeDeclarations(raw: unknown, nowIso: string = new Date().toISOString()): SppaDeclarations | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const out = {} as SppaDeclarations;
  for (const { key } of SPPA_DECLARATIONS) out[key] = src[key] === true;
  const at = typeof src.accepted_at === 'string' && !Number.isNaN(Date.parse(src.accepted_at))
    ? new Date(src.accepted_at).toISOString()
    : nowIso;
  out.accepted_at = at;
  return out;
}

export function allDeclared(d: Partial<Record<SppaDeclarationKey, boolean>> | null | undefined): boolean {
  return Boolean(d) && SPPA_DECLARATIONS.every(({ key }) => d![key] === true);
}
