import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Penjaga kode produk wizard kendaraan Mitra.
 *
 * `productInfo()` di VehicleUnderwritingWizard dulu merangkai
 * `MRKB` + `B4` → "MRKBB4-COMP". Tidak satu pun baris `sp_product_configs`
 * memakai kode itu (yang ada: MRKB4-COMP, MRKB4-TLO, MRKB2-COMP, MRKB2-TLO),
 * sehingga `getProductConfig()` selalu mengembalikan null dan SEMUA order
 * Mitra di produksi tersimpan dengan kode produk yang tidak dikenali laporan.
 *
 * Komponennya tidak dapat diimpor di lingkungan tes Node (rantai impornya
 * menarik Supabase + aset Vite), jadi penjaga ini membaca sumbernya langsung
 * — cukup untuk mengunci bentuk kode yang benar.
 */

const SOURCE = readFileSync(
  resolve(__dirname, '../../components/agent/VehicleUnderwritingWizard.tsx'),
  'utf8',
);

const VALID_CODES = ['MRKB4-COMP', 'MRKB4-TLO', 'MRKB2-COMP', 'MRKB2-TLO'];

/** Reimplementasi 1:1 dari productInfo() agar nilainya dapat diuji. */
function productCode(vehicleType: 'CAR' | 'MOTORCYCLE', coverageType: 'COMPREHENSIVE' | 'TLO') {
  const covCode = coverageType === 'COMPREHENSIVE' ? 'COMP' : 'TLO';
  const typeCode = vehicleType === 'CAR' ? '4' : '2';
  return `MRKB${typeCode}-${covCode}`;
}

describe('kode produk wizard kendaraan Mitra', () => {
  it('menghasilkan tepat empat kode yang dikenali sp_product_configs', () => {
    const produced = [
      productCode('CAR', 'COMPREHENSIVE'),
      productCode('CAR', 'TLO'),
      productCode('MOTORCYCLE', 'COMPREHENSIVE'),
      productCode('MOTORCYCLE', 'TLO'),
    ];
    expect(produced.sort()).toEqual([...VALID_CODES].sort());
  });

  it('tidak pernah menghasilkan kode ganda "MRKBB"', () => {
    expect(productCode('CAR', 'COMPREHENSIVE')).not.toContain('MRKBB');
  });

  it('sumber wizard memakai typeCode tanpa huruf B ganda', () => {
    expect(SOURCE).toContain("const typeCode = vehicleType === 'CAR' ? '4' : '2';");
    expect(SOURCE).not.toContain("? 'B4' : 'B2'");
  });

  it('kontrol diskon Mitra dibatasi ketat sesuai batas komisi dan diverifikasi server (v2.29.0)', () => {
    // Sejak v2.20.0/v2.29.0, create_policy_order mendukung diskon agen
    // (resolveAgentFundedDiscount: maks. min(max_discount_rate, komisi, 25%))
    // dan menimpa 0 untuk non-AGENT tanpa promo. Wizard wajib membatasi input
    // diskon ke [0, maxDiscPct] agar angka di layar selalu sinkron dengan server.
    expect(SOURCE).toContain('Math.max(0, Math.min(maxDiscPct, rawPct))');
    expect(SOURCE).toContain('discount_rate: cappedDiscountRate');
    const ordersAction = readFileSync(
      resolve(__dirname, '../../supabase/functions/data-gateway/actions/orders.ts'),
      'utf8',
    );
    expect(ordersAction).toContain('resolveAgentFundedDiscount');
  });
});
