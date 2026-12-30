// Data-driven motor underwriting engine.
//
// ONE source of truth, shared by the browser (Agent App purchase wizard,
// admin rule editor) and the data-gateway (create_policy_order re-checks the
// decision so it can't be bypassed by calling the gateway directly). The
// frontend imports this file as `../supabase/functions/_shared/underwriting`,
// Deno imports it as `../_shared/underwriting.ts` — so it must stay free of
// imports and runtime-specific APIs.
//
// Rules live per insurer product in `sp_insurer_products.uw_rules` (jsonb) and
// are edited from Admin → Asuransi → Produk. Nothing insurer-specific is
// hardcoded in the purchase flow: the OONA binder preset below is only a
// starting point that the admin can load and then change.

export type UwVehicleClass = 'PASSENGER' | 'COMMERCIAL_VEHICLE';
export type UwUseCategory =
  | 'PRIVATE'
  | 'CORPORATE'
  | 'SOCIAL'
  | 'RENTAL'
  | 'RIDE_HAILING'
  | 'PUBLIC_TRANSPORT'
  | 'AMBULANCE'
  | 'COMMERCIAL';

export const UW_VEHICLE_CLASSES: { value: UwVehicleClass; label: string; hint: string }[] = [
  { value: 'PASSENGER', label: 'Mobil penumpang', hint: 'Sedan, MPV, SUV, hatchback' },
  { value: 'COMMERCIAL_VEHICLE', label: 'Pickup / Truk / Bus', hint: 'Kendaraan barang atau angkut' },
];

export const UW_USE_CATEGORIES: { value: UwUseCategory; label: string }[] = [
  { value: 'PRIVATE', label: 'Pribadi / keluarga' },
  { value: 'CORPORATE', label: 'Operasional perusahaan' },
  { value: 'SOCIAL', label: 'Sosial & keagamaan' },
  { value: 'RENTAL', label: 'Rental / sewa' },
  { value: 'RIDE_HAILING', label: 'Taksi online (ride hailing)' },
  { value: 'PUBLIC_TRANSPORT', label: 'Angkutan umum' },
  { value: 'AMBULANCE', label: 'Ambulans' },
  { value: 'COMMERCIAL', label: 'Niaga / angkut barang berbayar' },
];

export interface UwAgeLoading {
  vehicle_class: UwVehicleClass | 'ALL';
  /** First vehicle age (years) the loading applies to, inclusive. */
  from_age: number;
  /** Last vehicle age (years) the loading applies to, inclusive. */
  to_age: number;
  /** Loading in percent of the base premium. */
  rate_pct: number;
  /** true: rate_pct for every year from from_age (OJK style, cumulative). false: flat. */
  per_year: boolean;
}

export interface UwMakeAgeLimit {
  make: string;
  max_age_years: number;
}

export interface UwTermItem {
  label: string;
  value: string;
}

export interface UwRules {
  version: 1;
  /** Short source note shown to admins, e.g. "Binder OONA 7 Des 2026". */
  source?: string | null;
  max_sum_insured?: number | null;
  /** Sum insured above this goes to the insurer's underwriter (REFER). */
  refer_sum_insured_above?: number | null;
  max_age?: { PASSENGER?: number | null; COMMERCIAL_VEHICLE?: number | null };
  age_loadings?: UwAgeLoading[];
  excluded_makes?: string[];
  make_age_limits?: UwMakeAgeLimit[];
  excluded_use_categories?: UwUseCategory[];
  exclude_sport_car?: boolean;
  allow_ev?: boolean;
  excluded_leasing_companies?: string[];
  /** Brand-new car may skip the photo survey when BSTK is at most this many working days old. */
  brand_new_bstk_max_working_days?: number | null;
  /** Minimum vehicle photos for a used car (or a brand-new car outside the BSTK window). */
  min_photos?: number | null;
  max_pa_passenger_seats?: number | null;
  deductibles?: UwTermItem[];
  clauses?: string[];
  exclusions?: string[];
  subjectivities?: string[];
  /**
   * v2.49.0 — copy polis sebelumnya pengganti foto survei. Tidak ada = bawaan
   * (OONA saja). Logika lengkapnya di _shared/priorPolicyWaiver.ts.
   */
  prior_policy_waiver?: UwPriorPolicyWaiver;
}

export interface UwPriorPolicyWaiver {
  enabled: boolean;
  /** Polis sebelumnya boleh dari asuransi mana pun (daftar diabaikan). */
  any_insurer?: boolean;
  /** Asuransi asal polis sebelumnya yang diterima, mis. "OONA Insurance". */
  accepted_insurers: string[];
}

export interface UwInput {
  make: string;
  year: number;
  sumInsured: number;
  vehicleClass: UwVehicleClass;
  useCategory: UwUseCategory;
  isBrandNew: boolean;
  /** ISO date (YYYY-MM-DD) of the BSTK, brand-new cars only. */
  bstkDate?: string | null;
  /**
   * v2.103.0 — apakah kendaraan sudah punya STNK. Mobil baru yang sudah ber-STNK
   * tetap wajib foto survei (aturan pemilik, 30 Des 2026); hanya mobil baru
   * yang belum punya STNK yang cukup dengan BAST/BSTK. `undefined` = perilaku
   * lama (tidak diketahui).
   */
  hasStnk?: boolean;
  isEv: boolean;
  isSportCar: boolean;
  leasingCompany?: string | null;
  paPassengerSeats?: number;
  asOf?: Date;
}

export type UwSeverity = 'DECLINE' | 'REFER' | 'INFO';
export type UwDecision = 'ACCEPT' | 'REFER' | 'DECLINE';

export interface UwFinding {
  code: string;
  severity: UwSeverity;
  message: string;
}

export interface UwEvaluation {
  decision: UwDecision;
  findings: UwFinding[];
  /** Loading in percent of the base premium (0 when none). */
  loadingPct: number;
  vehicleAge: number;
  /** PHOTOS: vehicle photos required. NON_SURVEY: brand new within BSTK window. */
  survey: 'PHOTOS' | 'NON_SURVEY';
  minPhotos: number | null;
  /** true when the product has no underwriting rules configured. */
  unconfigured: boolean;
}

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Company names: ignore legal-form words so "PT X Finance Tbk" matches "X Finance". */
const normCompany = (s: string | null | undefined) =>
  norm(String(s ?? '').toLowerCase().replace(/\b(pt|tbk|persero)\b\.?/g, ' '));

export function companyMatches(input: string | null | undefined, rule: string): boolean {
  const a = normCompany(input);
  const b = normCompany(rule);
  if (!a || !b) return false;
  return a.includes(b);
}

const fmtRp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

export function makeMatches(inputMake: string, ruleMake: string): boolean {
  const a = norm(inputMake);
  const b = norm(ruleMake);
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

/**
 * Working days (Mon–Fri) after `from` up to and including `to`. Negative when `to` is before `from`.
 * v2.103.0 — "hari ini" dihitung menurut tanggal Jakarta (UTC+7), sama dengan
 * pemilih tanggal di aplikasi. Sebelumnya tanggal UTC dipakai, jadi BSTK hari ini
 * yang diisi antara 00.00 dan 07.00 WIB terbaca "di masa depan".
 */
export function workingDaysBetween(fromIso: string, to: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  if (!m) return NaN;
  const start = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const jkt = new Date(to.getTime() + 7 * 3_600_000);
  const end = Date.UTC(jkt.getUTCFullYear(), jkt.getUTCMonth(), jkt.getUTCDate());
  if (end < start) return -1;
  let days = 0;
  for (let t = start + 86400000; t <= end; t += 86400000) {
    const dow = new Date(t).getUTCDay();
    if (dow !== 0 && dow !== 6) days += 1;
  }
  return days;
}

export function computeAgeLoadingPct(rules: UwRules | null | undefined, vehicleClass: UwVehicleClass, age: number): number {
  if (!rules?.age_loadings?.length) return 0;
  let total = 0;
  for (const l of rules.age_loadings) {
    if (l.vehicle_class !== 'ALL' && l.vehicle_class !== vehicleClass) continue;
    if (age < l.from_age) continue;
    const effectiveAge = Math.min(age, l.to_age);
    if (l.per_year) total += (effectiveAge - l.from_age + 1) * l.rate_pct;
    else if (age <= l.to_age) total += l.rate_pct;
  }
  return Math.round(total * 100) / 100;
}

export function hasUwRules(rules: unknown): rules is UwRules {
  return Boolean(rules && typeof rules === 'object' && (rules as UwRules).version === 1);
}

export function evaluateUnderwriting(rules: UwRules | null | undefined, input: UwInput): UwEvaluation {
  const asOf = input.asOf ?? new Date();
  const vehicleAge = Math.max(0, asOf.getFullYear() - Number(input.year || asOf.getFullYear()));
  const findings: UwFinding[] = [];

  if (!hasUwRules(rules)) {
    return {
      decision: 'ACCEPT', findings, loadingPct: 0, vehicleAge,
      survey: 'PHOTOS', minPhotos: null, unconfigured: true,
    };
  }

  const decline = (code: string, message: string) => findings.push({ code, severity: 'DECLINE', message });
  const refer = (code: string, message: string) => findings.push({ code, severity: 'REFER', message });
  const info = (code: string, message: string) => findings.push({ code, severity: 'INFO', message });

  // Sum insured
  if (rules.max_sum_insured && input.sumInsured > rules.max_sum_insured) {
    decline('SUM_INSURED_MAX', `Harga pertanggungan melebihi batas ${fmtRp(rules.max_sum_insured)} per unit.`);
  } else if (rules.refer_sum_insured_above && input.sumInsured > rules.refer_sum_insured_above) {
    refer('SUM_INSURED_REFER', `Harga pertanggungan di atas ${fmtRp(rules.refer_sum_insured_above)} perlu persetujuan underwriter.`);
  }

  // Vehicle age by class
  const maxAge = rules.max_age?.[input.vehicleClass];
  if (maxAge != null && vehicleAge > maxAge) {
    const cls = input.vehicleClass === 'PASSENGER' ? 'mobil penumpang' : 'pickup/truk/bus';
    decline('AGE_MAX', `Usia kendaraan ${vehicleAge} tahun melebihi batas ${maxAge} tahun untuk ${cls}.`);
  }

  // Makes
  if ((rules.excluded_makes ?? []).some(m => makeMatches(input.make, m))) {
    decline('MAKE_EXCLUDED', `Merek ${input.make} tidak dijamin oleh produk ini.`);
  }
  for (const lim of rules.make_age_limits ?? []) {
    if (makeMatches(input.make, lim.make) && vehicleAge > lim.max_age_years) {
      decline('MAKE_AGE', `${lim.make} hanya diterima sampai usia ${lim.max_age_years} tahun.`);
    }
  }

  // Usage
  if ((rules.excluded_use_categories ?? []).includes(input.useCategory)) {
    const label = UW_USE_CATEGORIES.find(u => u.value === input.useCategory)?.label ?? input.useCategory;
    decline('USE_EXCLUDED', `Penggunaan "${label}" tidak dijamin.`);
  }
  if (rules.exclude_sport_car && input.isSportCar) {
    decline('SPORT_CAR', 'Mobil sport tidak dijamin.');
  }
  if (input.isEv) {
    if (rules.allow_ev === false) decline('EV_EXCLUDED', 'Kendaraan listrik tidak dijamin.');
    else info('EV_CLAUSES', 'Berlaku klausul wajib kendaraan listrik (korsleting, baterai, keausan).');
  }

  // Leasing
  if (input.leasingCompany && (rules.excluded_leasing_companies ?? []).some(l => companyMatches(input.leasingCompany, l))) {
    decline('LEASING_EXCLUDED', `Nasabah ${input.leasingCompany} dikecualikan oleh asuransi ini.`);
  }

  // PA passenger seats
  if (rules.max_pa_passenger_seats && (input.paPassengerSeats ?? 0) > rules.max_pa_passenger_seats) {
    info('PA_SEATS', `PA penumpang dijamin maksimal ${rules.max_pa_passenger_seats} orang.`);
  }

  // Survey: brand new within BSTK window → non-survey, otherwise photos.
  let survey: UwEvaluation['survey'] = 'PHOTOS';
  if (input.isBrandNew) {
    if (vehicleAge > 1) {
      refer('BRAND_NEW_AGE', 'Ditandai kendaraan baru tetapi tahun pembuatan lebih dari 1 tahun.');
    }
    const maxDays = rules.brand_new_bstk_max_working_days;
    if (maxDays != null && input.bstkDate) {
      const days = workingDaysBetween(input.bstkDate, asOf);
      if (Number.isNaN(days)) {
        refer('BSTK_INVALID', 'Tanggal BSTK tidak valid.');
      } else if (days < 0) {
        refer('BSTK_FUTURE', 'Tanggal BSTK di masa depan. Polis tidak boleh mundur atau maju tanggal.');
      } else if (days <= maxDays && input.hasStnk === true) {
        info('BRAND_NEW_HAS_STNK', 'Mobil baru ini sudah punya STNK: foto kendaraan tetap wajib.');
      } else if (days <= maxDays) {
        survey = 'NON_SURVEY';
        info('NON_SURVEY', `BSTK ${days} hari kerja, masih dalam batas ${maxDays} hari: cukup BAST/BSTK, tanpa foto.`);
      } else {
        info('BSTK_LATE', `BSTK sudah ${days} hari kerja (batas ${maxDays}): wajib foto kendaraan.`);
      }
    } else if (maxDays != null) {
      info('BSTK_MISSING', 'Isi tanggal BSTK untuk proses tanpa survei. Tanpa BSTK, foto kendaraan wajib.');
    }
  }

  const loadingPct = computeAgeLoadingPct(rules, input.vehicleClass, vehicleAge);
  if (loadingPct > 0) {
    info('AGE_LOADING', `Tambahan premi (loading) ${loadingPct}% karena usia kendaraan ${vehicleAge} tahun.`);
  }

  const decision: UwDecision = findings.some(f => f.severity === 'DECLINE')
    ? 'DECLINE'
    : findings.some(f => f.severity === 'REFER') ? 'REFER' : 'ACCEPT';

  return {
    decision,
    findings,
    loadingPct,
    vehicleAge,
    survey,
    minPhotos: survey === 'PHOTOS' ? (rules.min_photos ?? null) : null,
    unconfigured: false,
  };
}

// ─── Validation (admin editor + gateway) ────────────────────────────────────

const clampNum = (v: unknown, min: number, max: number): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
};

const cleanStr = (v: unknown, max = 300) => String(v ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, max);

const cleanList = (v: unknown, maxItems = 40, maxLen = 300): string[] =>
  Array.isArray(v) ? v.map(x => cleanStr(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

const VEHICLE_CLASS_SET = new Set<string>(['PASSENGER', 'COMMERCIAL_VEHICLE', 'ALL']);
const USE_SET = new Set<string>(UW_USE_CATEGORIES.map(u => u.value));

/**
 * Normalise untrusted rule JSON (admin form or gateway payload). Returns null
 * for "no rules". Unknown keys are dropped, numbers clamped, strings trimmed.
 */
export function sanitizeUwRules(raw: unknown): UwRules | null {
  if (raw === null || raw === undefined || raw === '') return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return null; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const r = obj as Record<string, any>;

  const maxAgeRaw = (r.max_age && typeof r.max_age === 'object') ? r.max_age : {};
  const out: UwRules = {
    version: 1,
    source: cleanStr(r.source, 120) || null,
    max_sum_insured: clampNum(r.max_sum_insured, 0, 1e12),
    refer_sum_insured_above: clampNum(r.refer_sum_insured_above, 0, 1e12),
    max_age: {
      PASSENGER: clampNum(maxAgeRaw.PASSENGER, 0, 60),
      COMMERCIAL_VEHICLE: clampNum(maxAgeRaw.COMMERCIAL_VEHICLE, 0, 60),
    },
    age_loadings: (Array.isArray(r.age_loadings) ? r.age_loadings : [])
      .slice(0, 10)
      .map((l: any): UwAgeLoading | null => {
        const from = clampNum(l?.from_age, 0, 60);
        const to = clampNum(l?.to_age, 0, 60);
        const rate = clampNum(l?.rate_pct, 0, 100);
        if (from === null || to === null || rate === null || to < from) return null;
        const cls = VEHICLE_CLASS_SET.has(String(l?.vehicle_class)) ? l.vehicle_class : 'ALL';
        return { vehicle_class: cls, from_age: from, to_age: to, rate_pct: rate, per_year: Boolean(l?.per_year) };
      })
      .filter((l: UwAgeLoading | null): l is UwAgeLoading => l !== null),
    excluded_makes: cleanList(r.excluded_makes, 60, 60),
    make_age_limits: (Array.isArray(r.make_age_limits) ? r.make_age_limits : [])
      .slice(0, 30)
      .map((m: any) => ({ make: cleanStr(m?.make, 60), max_age_years: clampNum(m?.max_age_years, 0, 60) }))
      .filter((m: { make: string; max_age_years: number | null }): m is UwMakeAgeLimit => Boolean(m.make) && m.max_age_years !== null),
    excluded_use_categories: cleanList(r.excluded_use_categories, 10, 30).filter(u => USE_SET.has(u)) as UwUseCategory[],
    exclude_sport_car: Boolean(r.exclude_sport_car),
    allow_ev: r.allow_ev === undefined ? true : Boolean(r.allow_ev),
    excluded_leasing_companies: cleanList(r.excluded_leasing_companies, 30, 120),
    brand_new_bstk_max_working_days: clampNum(r.brand_new_bstk_max_working_days, 0, 60),
    min_photos: clampNum(r.min_photos, 0, 20),
    max_pa_passenger_seats: clampNum(r.max_pa_passenger_seats, 0, 60),
    deductibles: (Array.isArray(r.deductibles) ? r.deductibles : [])
      .slice(0, 40)
      .map((d: any) => ({ label: cleanStr(d?.label, 120), value: cleanStr(d?.value, 200) }))
      .filter((d: UwTermItem) => d.label && d.value),
    clauses: cleanList(r.clauses, 60, 300),
    exclusions: cleanList(r.exclusions, 60, 300),
    subjectivities: cleanList(r.subjectivities, 40, 300),
  };
  // Hanya disertakan bila sudah diatur admin, supaya aturan lama (dan preset
  // binder) tetap sama persis setelah dinormalisasi.
  const ppw = r.prior_policy_waiver;
  if (ppw && typeof ppw === 'object' && !Array.isArray(ppw)) {
    const seen = new Set<string>();
    const accepted = cleanList(ppw.accepted_insurers, 30, 120)
      .map(x => x.replace(/\s+/g, ' '))
      .filter(x => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    out.prior_policy_waiver = { enabled: ppw.enabled === true, any_insurer: ppw.any_insurer === true, accepted_insurers: accepted };
  }
  return out;
}

// ─── Binder preset: OONA (PT Asuransi Bina Dana Arta Tbk) ───────────────────
//
// Transcribed from "Binder MV OONA - SUREPATH" (Jakarta, 7 Desember 2026).
// Loaded into the admin form with one click; the admin can change anything
// before saving. The migration seeds the same JSON (parity-tested).

const OONA_COMMON: Omit<UwRules, 'max_age' | 'age_loadings'> = {
  version: 1,
  source: 'Binder MV OONA - SurePath, 7 Des 2026',
  max_sum_insured: 3000000000,
  refer_sum_insured_above: null,
  excluded_makes: ['Mazda'],
  make_age_limits: [
    { make: 'Mercedes-Benz', max_age_years: 3 },
    { make: 'BMW', max_age_years: 3 },
  ],
  excluded_use_categories: ['RENTAL', 'RIDE_HAILING', 'PUBLIC_TRANSPORT', 'AMBULANCE', 'COMMERCIAL'],
  exclude_sport_car: true,
  allow_ev: true,
  excluded_leasing_companies: ['PT Mutiara Multi Finance'],
  brand_new_bstk_max_working_days: 7,
  min_photos: 4,
  max_pa_passenger_seats: 6,
  deductibles: [
    { label: 'Kerugian sebagian', value: 'Rp 300.000 per kejadian' },
    { label: 'Kerugian total / CTL', value: 'Rp 300.000' },
    { label: 'Pencurian', value: '5% dari klaim' },
    { label: 'Kerusuhan (SRCC)', value: '10% dari klaim, min. Rp 500.000' },
    { label: 'Terorisme & sabotase', value: '10% dari klaim, min. Rp 500.000' },
    { label: 'Banjir, angin topan, kerusakan air', value: '10% dari klaim, min. Rp 500.000' },
    { label: 'Gempa bumi & tsunami', value: '10% dari klaim, min. Rp 500.000' },
    { label: 'Tanggung jawab pihak ketiga (TPL)', value: 'Nihil' },
    { label: 'PA pengemudi, PA penumpang, biaya medis', value: 'Nihil (penumpang maks. 6 orang)' },
    { label: 'Pencurian oleh pengemudi sendiri', value: '10% dari klaim' },
    { label: 'Water hammer', value: '20% dari klaim' },
    { label: 'Kerusakan baterai EV (tabrakan/pengisian)', value: '10% dari klaim' },
  ],
  clauses: [
    'Polis Standar Asuransi Kendaraan Bermotor Indonesia (PSAKBI), wilayah Indonesia',
    'Periode 1 tahun, atau 3 tahun untuk kendaraan baru',
    'Tarif sesuai ketentuan OJK kecuali disebutkan lain',
    'Nilai disepakati (agreed value) untuk CTL/TLO; kerugian total konstruktif 75%',
    'Bengkel resmi maks. 10 tahun mobil penumpang: gratis tahun 1–2 (baru), +0,1% tahun 3–5, +0,2% tahun 6–10',
    'Pemberitahuan klaim paling lambat 30 hari',
    'Derek (towing) maks. 0,5% dari harga pertanggungan',
    'Aksesori non-standar sampai 10% harga pertanggungan tanpa deklarasi',
    'TPL maks. Rp 100 juta; PA pengemudi & penumpang Rp 100 juta per orang; medis 10% dari limit PA',
    'Ambulans maks. Rp 1 juta per kejadian',
    'New for old 6 bulan sejak pembelian (kendaraan baru)',
    'Pencurian oleh pengemudi sendiri: tambahan rate 0,1%, khusus mobil penumpang perusahaan (pengemudi bekerja min. 6 bulan)',
    'Water hammer dijamin bila perluasan banjir/angin topan dibeli',
    'Waiver laporan polisi untuk TPL maks. Rp 5 juta; waiver surat Kaditserse dengan risiko sendiri 5%',
    'Pengembalian premi prorata (tanpa klaim); sister car; transit antar pulau sesuai PSAKBI',
    'Kendaraan listrik: klausul wajib korsleting, kerusakan baterai, pengecualian keausan',
    'Klausul wajib: LMA 5394 penyakit menular, sanction limitation, sengketa, extra contractual obligation',
  ],
  exclusions: [
    'Kerusakan yang sudah ada sebelum polis (pre-existing damage)',
    'Stiker, PPF, airbrush dan coating',
    'Penggunaan komersial: rental, taksi online, angkutan umum, ambulans',
    'Mobil sport',
    'Merek Mazda; Mercedes-Benz dan BMW di atas 3 tahun',
    'Nasabah PT Mutiara Multi Finance',
  ],
  subjectivities: [
    'Tidak ada klaim sampai tanggal penutupan',
    'Polis tidak boleh berlaku mundur (backdate)',
    'Mobil bekas: min. 4 foto jelas tanpa crop, tiap sisi, di lokasi yang sama',
    'Mobil baru tanpa survei: BSTK maks. 7 hari kerja dari permintaan; lewat dari itu wajib foto',
    'Salinan polis berjalan (maks. H-1) boleh dipakai bila jaminannya tidak lebih luas',
    'Binder ditinjau ulang bila loss ratio di atas 30%',
  ],
};

export const OONA_BINDER_PRESETS: Record<'COMPREHENSIVE' | 'TLO', UwRules> = {
  COMPREHENSIVE: {
    ...OONA_COMMON,
    max_age: { PASSENGER: 12, COMMERCIAL_VEHICLE: 10 },
    age_loadings: [
      { vehicle_class: 'PASSENGER', from_age: 6, to_age: 12, rate_pct: 5, per_year: true },
      { vehicle_class: 'COMMERCIAL_VEHICLE', from_age: 6, to_age: 10, rate_pct: 5, per_year: true },
    ],
  },
  TLO: {
    ...OONA_COMMON,
    max_age: { PASSENGER: 15, COMMERCIAL_VEHICLE: 15 },
    age_loadings: [],
  },
};
