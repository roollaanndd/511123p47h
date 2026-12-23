/**
 * v2.53.0 — tanggal efektif dan masa pertanggungan polis (satu sumber untuk
 * semua alur beli: wizard agen, wizard nasabah, perpanjangan, order unit B2B
 * dan impor massal B2B; dipakai klien DAN server).
 *
 * Aturan owner (18 Des 2026):
 * - Masa pertanggungan normal 1 tahun.
 * - Mobil baru boleh multi-tahun, maksimal 3 tahun, KHUSUS OONA.
 * - Asuransi lain dan produk lain hanya 1 tahun.
 *
 * Premi multi-tahun: binder OONA hanya menyebut "Period 1 yr (3 yrs for brand
 * new). Rate per OJK" tanpa dasar premi tahun ke-2 dan ke-3. Bawaan di sini
 * memakai aturan yang sudah dipakai order unit B2B: premi tiap tahun dihitung
 * dengan tarif OJK atas nilai pertanggungan yang menyusut 10% per tahun
 * (majemuk). Ubah MULTI_YEAR_SI_DEPRECIATION bila OONA memberi dasar lain.
 *
 * File ini tidak boleh mengimpor apa pun (dipakai Deno dan Vite).
 */

export const DEFAULT_TERM_YEARS = 1;
export const MULTI_YEAR_MAX_YEARS = 3;
export const MULTI_YEAR_MAX_MONTHS = MULTI_YEAR_MAX_YEARS * 12;
/** Kode asuransi (sp_insurers.code) yang boleh multi-tahun di Agent App dan wizard nasabah. */
export const MULTI_YEAR_INSURER_CODES: readonly string[] = ['OONA'];
/**
 * v2.54.0 — B2B (order unit & impor massal), arahan owner 18 Des 2026:
 * OONA dan Intra Asia sudah konfirmasi multi-tahun; Zurich harus lewat
 * Pengajuan B2B dulu (tidak bisa dipesan langsung).
 */
export const B2B_MULTI_YEAR_INSURER_CODES: readonly string[] = ['OONA', 'INTRA'];
export const B2B_MULTI_YEAR_SUBMISSION_CODES: readonly string[] = ['ZAI', 'ZURICH'];
/** Penyusutan nilai pertanggungan per tahun untuk polis multi-tahun. */
export const MULTI_YEAR_SI_DEPRECIATION = 0.10;
/** Batas umum polis non multi-tahun: 1 tahun. */
export const SINGLE_TERM_MAX_MONTHS = 12;

export interface TermContext {
  /** sp_insurers.code. Nama dipakai bila kode tidak tersedia. */
  insurerCode?: string | null;
  insurerName?: string | null;
  /** CAR / MOTORCYCLE / undefined untuk produk non kendaraan. */
  vehicleType?: string | null;
  /** Mobil baru (BSTK/faktur, kondisi BARU). */
  isBrandNew?: boolean | null;
  /** 'B2B' memakai daftar asuransi B2B; bawaan = Agent App & nasabah. */
  channel?: 'RETAIL' | 'B2B';
}

function insurerIn(ctx: TermContext, codes: readonly string[]): boolean {
  const code = String(ctx.insurerCode ?? '').trim().toUpperCase();
  if (code && codes.includes(code)) return true;
  const name = String(ctx.insurerName ?? '').trim().toUpperCase();
  return Boolean(name) && codes.some((c) => name === c || name.startsWith(`${c} `));
}

function isMultiYearInsurer(ctx: TermContext): boolean {
  return insurerIn(ctx, ctx.channel === 'B2B' ? B2B_MULTI_YEAR_INSURER_CODES : MULTI_YEAR_INSURER_CODES);
}

function isNewCar(ctx: TermContext): boolean {
  return String(ctx.vehicleType ?? '').toUpperCase() === 'CAR' && ctx.isBrandNew === true;
}

/** Boleh multi-tahun: mobil baru + asuransi yang diizinkan untuk kanalnya. */
export function isMultiYearEligible(ctx: TermContext): boolean {
  return isNewCar(ctx) && isMultiYearInsurer(ctx);
}

/** B2B: multi-tahun asuransi ini harus lewat Pengajuan dulu (Zurich). */
export function needsMultiYearSubmission(ctx: TermContext): boolean {
  return ctx.channel === 'B2B' && isNewCar(ctx) && insurerIn(ctx, B2B_MULTI_YEAR_SUBMISSION_CODES);
}

/** Pilihan masa pertanggungan (tahun) untuk konteks ini. */
export function allowedTermYears(ctx: TermContext): number[] {
  if (!isMultiYearEligible(ctx)) return [DEFAULT_TERM_YEARS];
  return Array.from({ length: MULTI_YEAR_MAX_YEARS }, (_, i) => i + 1);
}

/** Bulan maksimum (dipakai B2B yang memakai tenor dalam bulan). */
export function maxTermMonths(ctx: TermContext): number {
  return isMultiYearEligible(ctx) ? MULTI_YEAR_MAX_MONTHS : SINGLE_TERM_MAX_MONTHS;
}

/** Bilangan bulat 1..MULTI_YEAR_MAX_YEARS, atau null bila tidak valid. */
export function normalizeTermYears(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return DEFAULT_TERM_YEARS;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > MULTI_YEAR_MAX_YEARS) return null;
  return n;
}

/** Pesan galat bila masa pertanggungan tidak diizinkan, null bila boleh. */
export function termYearsError(years: number, ctx: TermContext): string | null {
  if (years === DEFAULT_TERM_YEARS) return null;
  if (!isMultiYearEligible(ctx)) {
    return 'Masa pertanggungan lebih dari 1 tahun hanya untuk mobil baru dengan asuransi OONA. Asuransi dan produk lain hanya 1 tahun.';
  }
  if (years > MULTI_YEAR_MAX_YEARS) return `Masa pertanggungan paling lama ${MULTI_YEAR_MAX_YEARS} tahun.`;
  return null;
}

/** Pesan galat untuk tenor B2B (bulan), null bila boleh. */
export function termMonthsError(months: number, ctx: TermContext): string | null {
  const max = maxTermMonths(ctx);
  if (months <= max) return null;
  if (max === SINGLE_TERM_MAX_MONTHS && months <= MULTI_YEAR_MAX_MONTHS && needsMultiYearSubmission(ctx)) {
    return 'Polis multi-tahun Zurich harus diajukan dulu lewat menu Pengajuan. Order langsung paling lama 12 bulan.';
  }
  if (max === SINGLE_TERM_MAX_MONTHS) {
    return ctx.channel === 'B2B'
      ? 'Jangka waktu lebih dari 12 bulan hanya untuk mobil baru dengan asuransi OONA atau Intra Asia (maks. 36 bulan). Selain itu paling lama 12 bulan.'
      : 'Jangka waktu lebih dari 12 bulan hanya untuk mobil baru dengan asuransi OONA (maks. 36 bulan). Selain itu paling lama 12 bulan.';
  }
  return `Jangka waktu paling lama ${MULTI_YEAR_MAX_MONTHS} bulan.`;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function isIso(v: string): boolean {
  if (!ISO_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Tambah bulan kalender. 31 Jan + 1 bln = 28/29 Feb; 29 Feb + 12 bln = 28 Feb. */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, d));
  if (target.getUTCMonth() !== ((m - 1 + months) % 12 + 12) % 12) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}

/**
 * Akhir periode polis (tanggal yang sama N tahun kemudian, sama seperti
 * oneYearAfterISO untuk N = 1).
 */
export function policyEndISO(startISO: string, years: number = DEFAULT_TERM_YEARS): string {
  return addMonthsISO(startISO, 12 * years);
}

/** Ambil tanggal YYYY-MM-DD dari string tanggal/timestamp, atau null. */
export function toIsoDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const head = v.trim().slice(0, 10);
  return isIso(head) ? head : null;
}

/** Tanggal lokal perangkat sebagai YYYY-MM-DD (untuk nilai awal input tanggal). */
export function localTodayISO(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export interface TermYearSlice {
  year: number;
  start: string;
  end: string;
  sumInsured: number;
}

/** Jadwal per tahun: periode dan nilai pertanggungan yang menyusut. */
export function termSchedule(startISO: string, years: number, sumInsured: number): TermYearSlice[] {
  return Array.from({ length: Math.max(1, years) }, (_, i) => ({
    year: i + 1,
    start: addMonthsISO(startISO, 12 * i),
    end: addMonthsISO(startISO, 12 * (i + 1)),
    sumInsured: Math.round(sumInsured * Math.pow(1 - MULTI_YEAR_SI_DEPRECIATION, i)),
  }));
}

export function termLabel(years: number): string {
  return `${years} tahun`;
}
