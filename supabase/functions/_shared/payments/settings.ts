// payments/settings.ts — sakelar pembayaran di server. Semua bawaannya MATI.
//
//   PAYMENT_PROVIDER         kode gateway untuk tagihan (mis. "doku"); kosong/off = mati
//   MANUAL_TRANSFER_ENABLED  "on" = Finance boleh mencatat transfer manual
//   PAYOUT_PROVIDER          kode gateway untuk pencairan komisi; kosong/off = mati
//
// Dibaca dari secret edge function dulu, lalu Vault (get_app_secret). Mengubah
// secret langsung berlaku tanpa deploy, jadi "off" adalah tombol rollback.

import { LIVE_PAYOUT_PROVIDERS, LIVE_PROVIDERS } from './registry.ts';
import type { PaymentProvider, ProviderRegistry, SettingReader } from './types.ts';

export const PAYMENT_NOT_AVAILABLE = {
  error: 'Pembayaran online belum tersedia. Tim SurePath atau agen Anda akan mengirim petunjuk pembayaran resmi.',
  code: 'PAYMENT_NOT_AVAILABLE',
} as const;

export const PAYOUT_NOT_AVAILABLE = {
  error: 'Pencairan otomatis belum tersedia. Penarikan tetap berstatus disetujui dan tidak ada uang yang bergerak.',
  code: 'PAYOUT_NOT_AVAILABLE',
} as const;

// deno-lint-ignore no-explicit-any
export function settingReader(db: any): SettingReader {
  return async (name) => {
    const env = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(name);
    if (env) return env.trim();
    const { data } = await db.rpc('get_app_secret', { secret_name: name });
    return typeof data === 'string' ? data.trim() : '';
  };
}

const OFF = new Set(['', 'off', 'none', 'false', '0', 'no']);
const ON = new Set(['on', 'true', '1', 'yes']);

async function readChoice(read: SettingReader, name: string): Promise<string | null> {
  const v = (await read(name).catch(() => '')).toLowerCase();
  return OFF.has(v) ? null : v;
}

export async function manualTransferEnabled(read: SettingReader): Promise<boolean> {
  return ON.has((await read('MANUAL_TRANSFER_ENABLED').catch(() => '')).toLowerCase());
}

export async function payoutAvailable(read: SettingReader, code: string, live: readonly string[] = LIVE_PAYOUT_PROVIDERS): Promise<boolean> {
  return (await readChoice(read, 'PAYOUT_PROVIDER')) === code && live.includes(code);
}

export type SettlementReadiness = { ready: true } | { ready: false; detail: string };

/**
 * Komisi, override dan koin dicairkan trigger database
 * sp_orders_payment_lifecycle, bukan oleh kode aplikasi. Tanpa trigger itu
 * order bisa lunas tetapi agen tidak dibayar, jadi keberadaannya dipastikan
 * sebelum tagihan dibuka. RPC-nya ada di migrasi 20261224120000.
 */
// deno-lint-ignore no-explicit-any
export async function checkSettlementReadiness(db: any): Promise<SettlementReadiness> {
  const { data, error } = await db.rpc('sp_payment_readiness');
  if (error) return { ready: false, detail: `sp_payment_readiness gagal (${error.code ?? 'tidak diketahui'})` };
  if (data?.settlement_trigger === true) return { ready: true };
  return { ready: false, detail: 'trigger sp_orders_payment_lifecycle tidak aktif' };
}

/**
 * Adapter untuk tagihan yang SUDAH terbit, menurut penyedia tagihan itu.
 * Sakelar PAYMENT_PROVIDER sengaja tidak diperiksa: tagihan yang terlanjur
 * dibuka tetap harus bisa dicatat setelah pembayaran online dimatikan.
 */
export async function loadBillProvider(
  // deno-lint-ignore no-explicit-any
  db: any, code: string, registry: ProviderRegistry = LIVE_PROVIDERS,
): Promise<PaymentProvider | null> {
  const factory = Object.hasOwn(registry, code) ? registry[code] : undefined;
  return (await factory?.load(settingReader(db))) ?? null;
}

export type OnlinePayment =
  | { online: true; provider: PaymentProvider }
  | { online: false; reason: 'OFF' | 'NOT_REGISTERED' | 'NOT_CONFIGURED' | 'SETTLEMENT_NOT_READY' };

export async function resolveOnlinePayment(
  // deno-lint-ignore no-explicit-any
  db: any,
  read: SettingReader = settingReader(db),
  registry: ProviderRegistry = LIVE_PROVIDERS,
): Promise<OnlinePayment> {
  const code = await readChoice(read, 'PAYMENT_PROVIDER');
  if (!code) return { online: false, reason: 'OFF' };
  const factory = Object.hasOwn(registry, code) ? registry[code] : undefined;
  if (!factory) {
    console.error(`[payments] PAYMENT_PROVIDER="${code}" tidak terdaftar di registry.ts; pembayaran online tetap mati`);
    return { online: false, reason: 'NOT_REGISTERED' };
  }
  const provider = await factory.load(read);
  if (!provider) {
    console.error(`[payments] kunci gateway "${code}" belum lengkap; pembayaran online tetap mati`);
    return { online: false, reason: 'NOT_CONFIGURED' };
  }
  const settlement = await checkSettlementReadiness(db);
  if (settlement.ready === false) {
    console.error(`[payments] pencairan komisi tidak siap: ${settlement.detail}; pembayaran online tetap mati`);
    return { online: false, reason: 'SETTLEMENT_NOT_READY' };
  }
  return { online: true, provider };
}
