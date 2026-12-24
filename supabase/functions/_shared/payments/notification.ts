// payments/notification.ts — satu penangan untuk notifikasi semua gateway.
//
// 2xx  = sudah ditangani, gateway berhenti mengirim ulang.
// 5xx  = belum tercatat, gateway mengirim ulang; applyVerifiedPayment aman diulang.
//
// Sakelar PAYMENT_PROVIDER sengaja tidak diperiksa di sini: tagihan yang
// terlanjur dibuka tetap harus tercatat setelah pembayaran online dimatikan.

import { LIVE_PROVIDERS } from './registry.ts';
import { settingReader } from './settings.ts';
import { applyVerifiedPayment, type ApplyDeps } from './apply.ts';
import type { ProviderRegistry, RawNotification } from './types.ts';

export interface NotificationReply { status: number; body: string }

export interface NotificationDeps extends ApplyDeps {
  onExpired?: (payment: { order_id: string | null; batch_id: string | null }) => Promise<void>;
  registry?: ProviderRegistry;
}

export async function handleProviderNotification(
  providerCode: string,
  raw: RawNotification,
  deps: NotificationDeps,
): Promise<NotificationReply> {
  const { db } = deps;
  const registry = deps.registry ?? LIVE_PROVIDERS;
  const factory = Object.hasOwn(registry, providerCode) ? registry[providerCode] : undefined;
  const provider = await factory?.load(settingReader(db));
  if (!provider) {
    console.error(`[payments] notifikasi ${providerCode} ditolak: gateway belum aktif`);
    return { status: 503, body: 'Payment provider not available' };
  }

  try {
    const verdict = await provider.readNotification(raw);
    if (verdict.ok === false) {
      console.warn(`[payments] notifikasi ${providerCode} ditolak: ${verdict.reason}`);
      return verdict.reason === 'BAD_SIGNATURE'
        ? { status: 401, body: 'Unauthorized' }
        : { status: 400, body: 'Malformed notification' };
    }
    const { report } = verdict;
    // Tanpa data pembayar: hanya nomor tagihan dan keadaannya.
    console.log(`[payments] notifikasi ${providerCode}: ${report.externalId} ${report.state}`);

    if (report.state === 'PAID') {
      const result = await applyVerifiedPayment(deps, { ...report, provider: provider.code });
      console.log(`[payments] ${report.externalId}: ${result.outcome}`);
    } else if (report.state === 'EXPIRED') {
      const { data, error } = await db.from('sp_payments')
        .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
        .eq('external_id', report.externalId).eq('provider', provider.code)
        .in('status', ['PENDING', 'INVOICED'])
        .select('order_id, batch_id').maybeSingle();
      if (error) throw new Error(`Gagal menutup tagihan (${error.code ?? 'tidak diketahui'})`);
      if (data) await deps.onExpired?.(data);
    }
    // PENDING dan FAILED diabaikan: nasabah masih bisa memakai cara bayar lain
    // di halaman yang sama.
    return { status: 200, body: 'ok' };
  } catch (e) {
    console.error(`[payments] notifikasi ${providerCode} gagal diproses:`, e instanceof Error ? e.message : String(e));
    return { status: 500, body: 'Retry later' };
  }
}
