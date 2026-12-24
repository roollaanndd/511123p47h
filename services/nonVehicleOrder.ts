// Hitungan total dan teks tagihan untuk wizard Travel, PA, MPAR dan produk
// kustom. Server (create_policy_order) menagih base_premium + stamp_duty, jadi
// layar menampilkan bea materai sebagai baris sendiri dan memasukkannya ke
// total (CLAUDE.md, "Rincian premi dan total bayar").

import type { PremiumLine } from './premiumLines';

/** Bea materai per polis (rupiah), sama dengan yang dikirim di order. */
export const NON_VEHICLE_STAMP_DUTY = 10_000;

export interface NonVehiclePricing {
  premium: number;
  stampDuty: number;
  total: number;
  lines: PremiumLine[];
}

export function nonVehiclePricing(rawPremium: number): NonVehiclePricing {
  const premium = Math.max(0, Math.round(Number(rawPremium) || 0));
  const stampDuty = premium > 0 ? NON_VEHICLE_STAMP_DUTY : 0;
  return {
    premium,
    stampDuty,
    total: premium + stampDuty,
    lines: premium > 0
      ? [
          { key: 'base', label: 'Premi', amount: premium, group: 'premium' },
          { key: 'stamp', label: 'Bea materai', amount: stampDuty, group: 'fee' },
        ]
      : [],
  };
}

/** Kolom uang di payload order: total di layar = yang ditagih server. */
export function nonVehicleOrderAmounts(rawPremium: number) {
  const p = nonVehiclePricing(rawPremium);
  return {
    base_premium: p.premium,
    addon_premium: 0,
    admin_fee: 0,
    stamp_duty: p.stampDuty,
    total_premium: p.total,
    net_premium: p.total,
  };
}

/** "7.5 Juta" menjadi 7.500.000. Titik atau koma di sini adalah desimal. */
export function benefitToRupiah(benefit: string | undefined): number {
  const juta = parseFloat(String(benefit ?? '').replace(',', '.'));
  return Number.isFinite(juta) ? Math.round(juta * 1_000_000) : 0;
}

/** Dipakai saat pesanan tersimpan tetapi tidak ada halaman pembayaran. */
export const NO_INVOICE_NOTICE =
  'Pesanan sudah tersimpan, tetapi belum ada tagihannya. Tim SurePath akan mengabari cara pembayarannya. Perlindungan belum berlaku sampai polis terbit.';
