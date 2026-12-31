// v2.27.0 — Rincian premi per baris.
//
// Permintaan pemilik: "pada rincian jangan di kelompokan, basic rate, banjir,
// huru hara, bengkel authorized dsbnya harus muncul secara transparan."
// Semua layar rincian premi kendaraan memakai fungsi ini supaya setiap
// komponen tampil sebagai baris sendiri dan jumlah baris selalu sama dengan
// total yang ditagih.

import {
  calcPremium,
  getActiveAddonRates,
  type CoverageType,
  type PremiumBreakdown,
  type Zone,
} from './ojkRates';
import { termSchedule, toIsoDate } from '../supabase/functions/_shared/policyTerm';

export type PremiumLineGroup = 'premium' | 'extension' | 'fee' | 'discount';

export interface PremiumLine {
  key: string;
  label: string;
  /** Dasar hitungan, misalnya "0,15% × harga kendaraan". */
  note?: string;
  amount: number;
  group: PremiumLineGroup;
}

export type AddonsDetail = PremiumBreakdown['addonsDetail'];

export interface PremiumLinesInput {
  sumInsured: number;
  coverage: CoverageType;
  /** Tarif dasar OJK dalam desimal, misalnya 0.0261. */
  baseRate?: number;
  /** Premi dasar sebelum loading. */
  basePremium: number;
  loadingPct?: number;
  loadingAmount?: number;
  /** Rincian perluasan. Kosong bila tidak bisa dipastikan (order lama). */
  addonsDetail?: Partial<AddonsDetail> | null;
  /** Dipakai sebagai satu baris jujur bila rincian perluasan tidak ada. */
  addonPremiumTotal?: number;
  tplLimit?: number;
  paPassengerSeats?: number;
  authorizedWorkshop?: boolean;
  authorizedWorkshopAmount?: number;
  adminFee: number;
  stampDuty: number;
  applicationFee?: number;
  deliveryFee?: number;
  discountAmount?: number;
  discountRate?: number;
  /** v2.53.0 — masa pertanggungan (tahun). >1 = jumlah premi seluruh tahun. */
  termYears?: number;
}

export interface PremiumLinesResult {
  lines: PremiumLine[];
  total: number;
}

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

export const formatRatePct = (rate: number): string =>
  `${(rate * 100).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 3 })}%`;

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

export function buildPremiumLines(input: PremiumLinesInput): PremiumLinesResult {
  const rates = getActiveAddonRates();
  const srccRate = input.coverage === 'COMPREHENSIVE' ? rates.srccComp : rates.srccTlo;
  const lines: PremiumLine[] = [];
  const years = Math.max(1, Math.round(n(input.termYears) || 1));
  // Polis multi-tahun: setiap baris premi adalah jumlah seluruh tahun.
  const term = (note?: string) => (years > 1 && note ? `${note}, jumlah ${years} tahun` : note);

  lines.push({
    key: 'base',
    label: 'Premi dasar',
    note: input.baseRate && input.sumInsured > 0
      ? years > 1
        ? `Tarif OJK ${formatRatePct(input.baseRate)} × harga kendaraan ${rupiah(input.sumInsured)} di tahun 1, turun 10% per tahun, jumlah ${years} tahun`
        : `Tarif OJK ${formatRatePct(input.baseRate)} × harga kendaraan ${rupiah(input.sumInsured)}`
      : undefined,
    amount: Math.round(n(input.basePremium)),
    group: 'premium',
  });

  const loading = Math.round(n(input.loadingAmount));
  if (loading > 0) {
    lines.push({
      key: 'loading',
      label: 'Tambahan premi usia mobil',
      note: term(input.loadingPct ? `${input.loadingPct}% dari premi dasar` : undefined),
      amount: loading,
      group: 'premium',
    });
  }

  const d = input.addonsDetail;
  const authFromDetail = d ? Math.round(n(d.authorizedWorkshop)) : 0;
  if (input.authorizedWorkshop || authFromDetail > 0) {
    const amount = input.authorizedWorkshop
      ? Math.round(n(input.authorizedWorkshopAmount ?? authFromDetail))
      : authFromDetail;
    lines.push({
      key: 'authorized',
      label: 'Bengkel resmi (authorized)',
      note: amount > 0
        ? term(`${formatRatePct(rates.authorizedWorkshop ?? 0.002)} × harga kendaraan`)
        : 'Sudah termasuk, tanpa biaya tambahan',
      amount,
      group: 'extension',
    });
  }

  if (d) {
    const add = (key: keyof AddonsDetail, label: string, note?: string) => {
      const amount = Math.round(n(d[key]));
      if (amount > 0) lines.push({ key, label, note: term(note), amount, group: 'extension' });
    };
    add('flood', 'Banjir & angin topan', `${formatRatePct(rates.flood)} × harga kendaraan`);
    add('earthquake', 'Gempa bumi & tsunami', `${formatRatePct(rates.earthquake)} × harga kendaraan`);
    add('riot', 'Huru-hara & kerusuhan (SRCC)', `${formatRatePct(srccRate)} × harga kendaraan`);
    add('terrorism', 'Terorisme & sabotase', `${formatRatePct(srccRate)} × harga kendaraan`);
    add('tpl', 'Tanggung jawab pihak ketiga (TPL)',
      input.tplLimit ? `Batas ganti rugi ${rupiah(input.tplLimit)}` : undefined);
    add('paDriver', 'Kecelakaan diri pengemudi', `${rupiah(rates.paDriver)} per tahun`);
    const seats = Math.max(0, Math.round(n(input.paPassengerSeats)));
    add('paPassenger', 'Kecelakaan diri penumpang',
      seats > 0 ? `${seats} kursi × ${rupiah(rates.paPassengerPerSeat)}` : undefined);
  } else if (n(input.addonPremiumTotal) > 0) {
    lines.push({
      key: 'addons',
      label: 'Perluasan jaminan',
      note: 'Rincian per perluasan tidak tersimpan pada pesanan ini',
      amount: Math.round(n(input.addonPremiumTotal)),
      group: 'extension',
    });
  }

  lines.push({ key: 'admin', label: 'Biaya polis', amount: Math.round(n(input.adminFee)), group: 'fee' });
  lines.push({ key: 'stamp', label: 'Bea materai', amount: Math.round(n(input.stampDuty)), group: 'fee' });
  const app = Math.round(n(input.applicationFee));
  if (app > 0) lines.push({ key: 'application', label: 'Biaya layanan aplikasi', amount: app, group: 'fee' });
  const delivery = Math.round(n(input.deliveryFee));
  if (delivery > 0) lines.push({ key: 'delivery', label: 'Ongkos kirim polis cetak', amount: delivery, group: 'fee' });

  const discount = Math.round(n(input.discountAmount));
  if (discount > 0) {
    lines.push({
      key: 'discount',
      label: 'Diskon',
      note: input.discountRate ? `${formatRatePct(input.discountRate)}, mengurangi komisi agen` : undefined,
      amount: -discount,
      group: 'discount',
    });
  }

  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  return { lines, total };
}

/** Bentuk kolom `addons` yang disimpan wizard agen maupun wizard nasabah. */
export interface StoredAddons {
  flood?: boolean;
  earthquake?: boolean;
  riot?: boolean;
  srcc?: boolean;
  terrorism?: boolean;
  authorized?: boolean;
  tplLimit?: number;
  tpl?: number;
  paDriver?: boolean | number;
  paPassenger?: boolean | number;
  paPassengerSeats?: number;
}

export interface StoredOrderAddonSplit {
  detail: AddonsDetail;
  tplLimit: number;
  paPassengerSeats: number;
  authorized: boolean;
}

/** Nilai pertanggungan tiap tahun polis yang tersimpan (v2.53.0: maks. 3 tahun, menyusut per tahun). */
function storedYears(order: { start_date?: string | null; end_date?: string | null }, si: number): number[] {
  const [start, end] = [toIsoDate(order.start_date), toIsoDate(order.end_date)];
  const years = start && end ? Math.round((Date.parse(end) - Date.parse(start)) / (365.25 * 86_400_000)) : 1;
  return start && years > 1 && years <= 5 ? termSchedule(start, years, si).map(y => y.sumInsured) : [si];
}

/**
 * Hitung ulang rincian perluasan untuk pesanan yang sudah tersimpan. Rincian
 * hanya dipakai bila jumlahnya sama (selisih ≤ Rp 2) dengan addon_premium
 * yang tersimpan; kalau tarif sudah berubah sejak pesanan dibuat, layar
 * menampilkan satu baris "Perluasan jaminan" yang jujur.
 */
export function splitStoredOrderAddons(order: {
  addons?: unknown;
  sum_insured?: number | null;
  coverage_type?: string | null;
  zone?: number | null;
  addon_premium?: number | null;
  start_date?: string | null;
  end_date?: string | null;
}): StoredOrderAddonSplit | null {
  const a = (order.addons && typeof order.addons === 'object' ? order.addons : null) as StoredAddons | null;
  const si = n(order.sum_insured);
  if (!a || si <= 0) return null;
  const coverage: CoverageType = order.coverage_type === 'TLO' ? 'TLO' : 'COMPREHENSIVE';
  const tplLimit = Math.max(0, n(a.tplLimit ?? a.tpl));
  const seats = Math.max(0, Math.round(n(a.paPassengerSeats ?? (a.paPassenger ? 4 : 0))));
  const hasAuthWorkshop = !!(a as Record<string, unknown>).authorizedWorkshop;
  const chosen = {
    flood: !!a.flood,
    earthquake: !!a.earthquake,
    riot: !!(a.riot ?? a.srcc),
    terrorism: !!a.terrorism,
    tplLimit,
    paDriver: typeof a.paDriver === 'number' ? a.paDriver > 0 : !!a.paDriver,
    paPassengerSeats: seats,
    authorizedWorkshop: hasAuthWorkshop,
  };
  const calcs = storedYears(order, si).map(sumInsured => calcPremium('CAR', coverage, sumInsured, ((order.zone as Zone) || 3), chosen));
  const stored = Math.round(n(order.addon_premium));
  if (Math.abs(calcs.reduce((sum, c) => sum + c.addonPremium, 0) - stored) > 2 * calcs.length) return null;
  const detail = { ...calcs[0].addonsDetail };
  for (const key of Object.keys(detail) as Array<keyof AddonsDetail>) {
    if (calcs.length > 1) detail[key] = calcs.reduce((sum, c) => sum + n(c.addonsDetail[key]), 0);
  }
  return { detail, tplLimit, paPassengerSeats: seats, authorized: !!(a.authorized || hasAuthWorkshop) };
}

export interface StoredOrderForLines {
  addons?: unknown;
  sum_insured?: number | null;
  coverage_type?: string | null;
  zone?: number | null;
  ojk_rate?: number | null;
  base_premium?: number | null;
  addon_premium?: number | null;
  admin_fee?: number | null;
  stamp_duty?: number | null;
  application_fee?: number | null;
  delivery_fee?: number | null;
  discount_amount?: number | null;
  discount_rate?: number | null;
  total_premium?: number | null;
  vehicle_type?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

/**
 * Rincian per baris untuk pesanan yang sudah tersimpan. Premi dasar dipisah
 * dari tambahan premi usia bila tarif OJK tersimpan, perluasan dipisah bila
 * hitungan ulangnya cocok, dan bila jumlah baris tetap berbeda dari total
 * yang tersimpan, selisihnya tampil sebagai baris sendiri agar tidak ada
 * angka yang hilang.
 */
export function buildStoredOrderLines(order: StoredOrderForLines): PremiumLinesResult {
  const si = n(order.sum_insured);
  const rate = n(order.ojk_rate);
  const base = Math.round(n(order.base_premium));
  let basePremium = base;
  let loadingAmount = 0;
  let baseRate: number | undefined;
  const isVehicle = order.vehicle_type === 'CAR' || order.vehicle_type === 'MOTORCYCLE'
    || order.coverage_type === 'COMPREHENSIVE' || order.coverage_type === 'TLO';
  const yearly = storedYears(order, si);
  if (isVehicle && yearly.length > 1) {
    // Premi beberapa tahun lebih besar dari tarif satu tahun; itu bukan tambahan usia mobil.
    if (rate > 0) baseRate = rate;
  } else if (isVehicle && rate > 0 && si > 0) {
    const expected = Math.round(si * rate);
    if (Math.abs(base - expected) <= 2) baseRate = rate;
    else if (base > expected) {
      baseRate = rate;
      basePremium = expected;
      loadingAmount = base - expected;
    }
  }
  const split = isVehicle ? splitStoredOrderAddons(order) : null;
  const result = buildPremiumLines({
    sumInsured: si,
    coverage: order.coverage_type === 'TLO' ? 'TLO' : 'COMPREHENSIVE',
    baseRate,
    basePremium,
    loadingAmount,
    addonsDetail: split?.detail ?? null,
    addonPremiumTotal: n(order.addon_premium),
    tplLimit: split?.tplLimit,
    paPassengerSeats: split?.paPassengerSeats,
    authorizedWorkshop: split?.authorized,
    adminFee: n(order.admin_fee),
    stampDuty: n(order.stamp_duty),
    applicationFee: n(order.application_fee),
    deliveryFee: n(order.delivery_fee),
    discountAmount: n(order.discount_amount),
    discountRate: n(order.discount_rate) || undefined,
    termYears: isVehicle ? yearly.length : 1,
  });
  const stored = Math.round(n(order.total_premium));
  const diff = stored - result.total;
  if (stored > 0 && Math.abs(diff) > 2) {
    result.lines.push({
      key: 'adjustment',
      label: 'Penyesuaian hitungan sistem',
      note: 'Selisih antara rincian dan total yang tersimpan',
      amount: diff,
      group: 'fee',
    });
    result.total = stored;
  }
  return result;
}
