// payments/registry.ts — gateway yang BOLEH dipakai di produksi.
//
// Sengaja kosong. Belum ada gateway yang terintegrasi, dan adapter di
// adapters/ belum diuji ke sandbox penyedianya. Karena daftar ini kosong,
// setelan PAYMENT_PROVIDER saja tidak bisa menyalakan pembayaran online.
//
// Hari integrasi, setelah semua kasus sandbox di docs/PAYMENT_READINESS.md
// lulus, daftarkan SATU adapter:
//
//   import { dokuFactory } from './adapters/doku.ts';
//   export const LIVE_PROVIDERS: ProviderRegistry = { doku: dokuFactory };

import type { ProviderRegistry } from './types.ts';

export const LIVE_PROVIDERS: ProviderRegistry = {};

/**
 * Penyedia pencairan komisi (uang keluar) yang boleh dipakai. Terpisah dari
 * tagihan: menyalakan pembayaran premi tidak ikut menyalakan pencairan.
 */
export const LIVE_PAYOUT_PROVIDERS: readonly string[] = [];
